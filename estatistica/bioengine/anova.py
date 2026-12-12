"""
ANOVA (uma via e fatorial) com diagnóstico e alternativas.

Fluxo:
  1. ajusta o modelo (OLS) na escala original
  2. testa normalidade dos resíduos e homogeneidade de variância
  3. se violar, tenta transformação adequada e reavalia
  4. se ainda violar (ou poucos dados), indica via não-paramétrica (Kruskal-Wallis)

Devolve QME (mse) e g.l. do erro para alimentar Scott-Knott/Tukey.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import statsmodels.api as sm
import statsmodels.formula.api as smf
from scipy import stats

from . import diagnostics as diag
from . import efeito


def _pl(n, um, varios):
    """Concordância de número no texto: 1 grupo, 2 grupos — nunca o plural entre parênteses."""
    return um if n == 1 else varios


def _df(resp, fatores, bloco=None):
    dados = {"y": np.asarray(resp, float)}
    if np.any(np.isinf(dados['y'])):
        raise ValueError('A resposta contém valor infinito. Confira a entrada.')
    for f in list(fatores) + ([bloco] if bloco is not None else []):
        if len(f) != len(resp):
            raise ValueError('Resposta, fatores e blocos precisam ter o mesmo número de linhas.')
        if any(np.isfinite(y) and (pd.isna(v) or not str(v).strip()) for y,v in zip(dados['y'],f)):
            raise ValueError('Há resposta observada sem identificação de tratamento ou bloco. Complete o delineamento.')
    nomes_fatores = []
    for i, f in enumerate(fatores):
        col = f"F{i+1}"
        dados[col] = [str(v) for v in f]
        nomes_fatores.append(col)
    if bloco is not None:
        dados["bloco"] = [str(v) for v in bloco]
    return pd.DataFrame(dados), nomes_fatores


def _formula(nomes_fatores, bloco, com_interacao):
    termos = nomes_fatores[:]
    if com_interacao and len(nomes_fatores) >= 2:
        termos = ["*".join(nomes_fatores)] if len(nomes_fatores) == 2 else nomes_fatores
        if len(nomes_fatores) == 2:
            termos = [f"{nomes_fatores[0]}*{nomes_fatores[1]}"]
    rhs = " + ".join([f"C({t})" if "*" not in t else
                      "*".join(f"C({x})" for x in t.split("*")) for t in termos])
    if bloco:
        rhs += " + C(bloco)"
    return f"y ~ {rhs}"


def _ajustar(df, nomes_fatores, tem_bloco, com_interacao=True):
    formula = _formula(nomes_fatores, "bloco" if tem_bloco else None, com_interacao)
    modelo = smf.ols(formula, data=df).fit()
    if modelo.df_resid < 1 or np.linalg.matrix_rank(modelo.model.exog) < modelo.model.exog.shape[1]:
        raise ValueError('Delineamento sem erro residual ou com efeitos confundidos. Confira repetições, blocos e combinações de fatores.')
    aov = sm.stats.anova_lm(modelo, typ=2)
    return modelo, aov, formula


def anova(resp, fatores, bloco=None, alfa=0.05, transformar_auto=True,
          tipo_resposta="continua", escala_proporcao=None):
    try:
        df, nomes_fatores = _df(resp, fatores, bloco)
    except ValueError as e:
        return {'ok': False, 'erro': str(e)}
    df = df.dropna(subset=["y"])
    tem_bloco = bloco is not None

    # Sem repetição não existe resíduo, e sem resíduo não existe teste F: não há
    # com que comparar a variação entre tratamentos. Um ensaio de 11 tratamentos
    # com 1 repetição gasta todos os graus de liberdade no próprio modelo.
    #
    # Antes daqui a conta seguia e o statsmodels estourava lá dentro com
    # "r_matrix performs f_test for using dimensions that are asymptotically
    # non-normal" — mensagem que não diz nada a quem está no campo. Melhor
    # recusar antes, explicando o que falta.
    n_obs = int(len(df))
    n_par = 1  # intercepto
    for nome in nomes_fatores:
        n_par += max(int(df[nome].nunique()) - 1, 0)
    if tem_bloco:
        n_par += max(int(df["bloco"].nunique()) - 1, 0)
    if n_obs - n_par < 1:
        combin = df.groupby(nomes_fatores).size() if nomes_fatores else None
        max_rep = int(combin.max()) if combin is not None and len(combin) else 0
        return {
            "ok": False,
            "erro": ("Sem repetição não há como calcular o resíduo: com "
                     f"{n_obs} {_pl(n_obs, 'observação', 'observações')} e {n_par} {_pl(n_par, 'parâmetro', 'parâmetros')} no modelo, "
                     "sobram 0 graus de liberdade para o erro."
                     + (f" O tratamento mais repetido aparece {max_rep} {_pl(max_rep, 'vez', 'vezes')}."
                        if max_rep else "")
                     + " Um ensaio precisa de ao menos 2 repetições por tratamento"
                       " para ter ANOVA; com 1, os dados só permitem descrição"
                       " (médias e gráficos), não teste de significância."),
            "df_erro": 0,
            "n_obs": n_obs,
            "avisos": ["Ensaio sem repetição — resultado apenas descritivo."],
        }

    transformacao = None
    inversa = None
    usada = "original"

    try:
        modelo, aov, formula = _ajustar(df, nomes_fatores, tem_bloco)
    except ValueError as e:
        return {'ok': False, 'erro': str(e)}
    if modelo.ssr <= max(float(np.sum((df['y']-df['y'].mean())**2)), 1e-30)*1e-12:
        return {'ok': False, 'erro': 'Sem variação residual estimável. Apresente médias e dados individuais; não há base para teste F ou letras.'}
    resid = modelo.resid.values
    norm = diag.normalidade(resid)

    # grupos para homogeneidade (combinação dos fatores)
    df["_grp"] = df[nomes_fatores].astype(str).agg("|".join, axis=1)
    grupos = [g["y"].values for _, g in df.groupby("_grp")]
    homog = diag.homogeneidade(grupos)

    pressupostos_ok = bool(norm.get("normal")) and bool(homog.get("homogenea"))

    if not pressupostos_ok and transformar_auto:
        # tenta VÁRIAS transformações e adota a que melhor atende os pressupostos
        # (antes de cair para o não-paramétrico). Score = (nº de pressupostos
        # atendidos, p da normalidade) — só adota se MELHORAR vs. a escala original.
        def _score(nrm, hmg):
            return (int(bool(nrm.get("normal"))) + int(bool(hmg.get("homogenea"))),
                    float(nrm.get("p") or 0.0))
        base = _score(norm, homog)
        melhor = None  # (score, nome, modelo, aov, formula, norm, homog, df, inv)
        for nome_t, ft, inv in diag.candidatos_transformacao(grupos, tipo_resposta, escala_proporcao):
            try:
                df2 = df.copy()
                df2["y"] = ft(df2["y"].values)
                if not np.all(np.isfinite(df2["y"].values)):
                    continue
                modelo_t, aov_t, formula_t = _ajustar(df2, nomes_fatores, tem_bloco)
                norm_t = diag.normalidade(modelo_t.resid.values)
                grupos_t = [g["y"].values for _, g in df2.groupby("_grp")]
                homog_t = diag.homogeneidade(grupos_t)
                sc = _score(norm_t, homog_t)
                if sc > base and (melhor is None or sc > melhor[0]):
                    melhor = (sc, nome_t, modelo_t, aov_t, formula_t,
                              norm_t, homog_t, df2, inv)
            except Exception:
                continue
        if melhor is not None:
            (_, nome_t, modelo, aov, formula, norm, homog, df, inversa) = melhor
            transformacao, usada = nome_t, nome_t
            pressupostos_ok = bool(norm.get("normal")) and bool(homog.get("homogenea"))

    # extrai QME e g.l. do erro
    mse = float(modelo.mse_resid)
    df_erro = int(modelo.df_resid)

    # tabela ANOVA -> dict
    # Ao lado do p, o TAMANHO: ômega² parcial (fração da variação que o termo
    # explica, sem o viés do eta²). Bloco é desenho, não efeito em estudo.
    n_modelo = int(modelo.nobs)
    sq_res = float(aov.loc["Residual", "sum_sq"]) if "Residual" in aov.index else None
    tabela = []
    for termo in aov.index:
        linha = aov.loc[termo]
        F = float(linha.get("F", np.nan)) if not pd.isna(linha.get("F", np.nan)) else None
        gl = float(linha.get("df", np.nan))
        efeito_termo = termo != "Residual" and "bloco" not in termo
        tabela.append({
            "fonte": termo.replace("C(", "").replace(")", ""),
            "gl": gl,
            "sq": float(linha.get("sum_sq", np.nan)),
            "qm": float(linha.get("sum_sq", np.nan) / linha.get("df", np.nan))
                  if linha.get("df", 0) else None,
            "F": F,
            "p": float(linha.get("PR(>F)", np.nan)) if not pd.isna(linha.get("PR(>F)", np.nan)) else None,
            "omega2_parcial": efeito.omega2_parcial(F, gl, n_modelo) if efeito_termo else None,
            "eta2_parcial": efeito.eta2_parcial(float(linha.get("sum_sq", np.nan)), sq_res) if efeito_termo else None,
        })
    # CV% do ensaio: a precisão experimental que o agrônomo lê primeiro. Só na
    # escala original — na transformada o número não teria a unidade da variável.
    media_geral = float(df["y"].mean())
    cv_percent = (100.0 * float(np.sqrt(modelo.mse_resid)) / media_geral
                  if usada == "original" and media_geral > 0 else None)

    # significância de cada fator
    fatores_signif = {}
    for i, _ in enumerate(nomes_fatores):
        chave = f"C(F{i+1})"
        if chave in aov.index:
            p = aov.loc[chave, "PR(>F)"]
            fatores_signif[f"F{i+1}"] = {"p": float(p), "significativo": bool(p < alfa)}

    # alternativa não-paramétrica (Kruskal) quando pressupostos seguem violados
    kruskal = None
    if not pressupostos_ok and len(nomes_fatores) == 1 and not tem_bloco:
        try:
            H, pk = stats.kruskal(*grupos)
            kruskal = {"H": float(H), "p": float(pk), "significativo": bool(pk < alfa)}
        except Exception:
            pass

    resp_modelo = np.full(len(resp), np.nan, dtype=float)
    resp_modelo[df.index.to_numpy(dtype=int)] = df["y"].to_numpy(dtype=float)

    return {
        "tipo_analise": "ANOVA" + (" fatorial" if len(nomes_fatores) > 1 else " (uma via)")
                        + (" em blocos" if tem_bloco else ""),
        "formula": formula,
        "transformacao": transformacao,
        "escala_usada": usada,
        "normalidade": norm,
        "homogeneidade": homog,
        "pressupostos_ok": pressupostos_ok,
        "tabela_anova": tabela,
        "fatores_significativos": fatores_signif,
        "mse": mse,
        "df_erro": df_erro,
        "cv_percent": cv_percent,
        "n_observacoes": n_modelo,
        "kruskal": kruskal,
        "_modelo": modelo,
        "_df": df,
        "_nomes_fatores": nomes_fatores,
        "_inversa": inversa,
        "_resp_modelo": resp_modelo,
    }
