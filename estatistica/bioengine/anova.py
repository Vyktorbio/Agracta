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


def _df(resp, fatores, bloco=None, linha=None, coluna=None, covariavel=None):
    dados = {"y": np.asarray(resp, float)}
    if np.any(np.isinf(dados['y'])):
        raise ValueError('A resposta contém valor infinito. Confira a entrada.')
    extras = [v for v in (bloco, linha, coluna) if v is not None]
    for f in list(fatores) + extras:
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
    # Quadrado latino: linha e coluna são os dois controles locais (como dois
    # blocos cruzados). Entram no modelo, mas não são efeito em estudo.
    if linha is not None:
        dados["linha"] = [str(v) for v in linha]
    if coluna is not None:
        dados["coluna"] = [str(v) for v in coluna]
    # Covariável (ANCOVA): número medido em cada parcela que explica parte da
    # variação da resposta e não é efeito do tratamento (nota prévia, estande).
    # Entra como termo numérico, com uma inclinação comum a todos os tratamentos.
    if covariavel is not None:
        if len(covariavel) != len(resp):
            raise ValueError('Resposta e covariável precisam ter o mesmo número de linhas.')
        dados["covariavel"] = _numeros(covariavel)
    return pd.DataFrame(dados), nomes_fatores


def _numeros(valores):
    import re
    out = []
    for v in valores:
        if v is None or (isinstance(v, float) and np.isnan(v)):
            out.append(np.nan); continue
        raw = str(v).strip()
        if re.match(r"^[+-]?\d{1,3}(?:\.\d{3})+,\d+$", raw):
            t = raw.replace('.', '').replace(',', '.')
        elif re.match(r"^[+-]?\d{1,3}(?:,\d{3})+\.\d+$", raw):
            t = raw.replace(',', '')
        elif re.match(r"^[+-]?[1-9]\d{0,2}(?:\.\d{3}){2,}$", raw):
            t = raw.replace('.', '')
        else:
            t = raw.replace(',', '.')
        if t.lower() in ('', 'na', 'nan', 'null', 'none'):
            out.append(np.nan); continue
        try:
            fval = float(t)
        except ValueError:
            raise ValueError(f'A covariável tem valor que não é número: "{v}". Corrija a coluna.')
        if not np.isfinite(fval):
            raise ValueError(f'A covariável contém valor infinito ("{v}"). Corrija a coluna.')
        out.append(fval)
    return np.asarray(out, float)


def _controles(df):
    """Fatores de controle local presentes (bloco, linha, coluna), na ordem do modelo."""
    return [c for c in ("bloco", "linha", "coluna") if c in df.columns]


def _formula(nomes_fatores, bloco, com_interacao, controles=None, covariavel=False):
    termos = nomes_fatores[:]
    if com_interacao and len(nomes_fatores) >= 2:
        termos = ["*".join(nomes_fatores)] if len(nomes_fatores) == 2 else nomes_fatores
        if len(nomes_fatores) == 2:
            termos = [f"{nomes_fatores[0]}*{nomes_fatores[1]}"]
    rhs = " + ".join([f"C({t})" if "*" not in t else
                      "*".join(f"C({x})" for x in t.split("*")) for t in termos])
    if controles is None:
        controles = ["bloco"] if bloco else []
    for c in controles:
        rhs += f" + C({c})"
    if covariavel:
        rhs += " + covariavel"
    return f"y ~ {rhs}"


def _conferir_quadrado(df, nomes_fatores):
    """Recusa, com mensagem de campo, o que não é um quadrado latino completo.

    Quadrado latino: t tratamentos, t linhas, t colunas, cada tratamento uma vez
    em cada linha e em cada coluna. Parcela perdida quebra a ortogonalidade e a
    análise exigiria estimar a parcela; preferimos recusar a dar número errado.
    """
    if len(nomes_fatores) != 1:
        return 'O quadrado latino aqui analisa um fator de tratamentos por vez.'
    trat = df[nomes_fatores[0]]
    t = int(trat.nunique())
    if t < 3:
        return 'Quadrado latino precisa de ao menos 3 tratamentos (com 2 não sobra grau de liberdade para o erro).'
    if int(df["linha"].nunique()) != t or int(df["coluna"].nunique()) != t:
        return (f'Quadrado latino com {t} tratamentos precisa de {t} linhas e {t} colunas; '
                f'os dados têm {int(df["linha"].nunique())} linhas e {int(df["coluna"].nunique())} colunas.')
    if len(df) != t * t:
        return (f'O quadrado latino {t}×{t} precisa das {t*t} parcelas com valor; há {len(df)}. '
                'Com parcela perdida a análise do quadrado latino não é feita aqui.')
    for eixo, nome in (("linha", "linha"), ("coluna", "coluna")):
        cont = df.groupby([eixo, nomes_fatores[0]]).size()
        if len(cont) != t * t or int(cont.max()) != 1:
            return (f'Cada tratamento precisa aparecer uma vez em cada {nome}. '
                    'Confira o sorteio do quadrado latino.')
    return None


def _ajustar(df, nomes_fatores, tem_bloco, com_interacao=True, usar_covariavel=True):
    formula = _formula(nomes_fatores, "bloco" if tem_bloco else None, com_interacao,
                       controles=_controles(df),
                       covariavel=usar_covariavel and "covariavel" in df.columns)
    modelo = smf.ols(formula, data=df).fit()
    if modelo.df_resid < 1 or np.linalg.matrix_rank(modelo.model.exog) < modelo.model.exog.shape[1]:
        raise ValueError('Delineamento sem erro residual ou com efeitos confundidos. Confira repetições, blocos e combinações de fatores.')
    aov = sm.stats.anova_lm(modelo, typ=2)
    return modelo, aov, formula


def sem_residuo(ssr, y):
    """O que sobrou no erro é só ruído de arredondamento do computador?

    Com 100 em todas as parcelas a SQ total também é ruído (1e-28), e comparar o
    erro só com ela deixava passar: o F saía de ruído ÷ ruído, com p = 0,02 e
    letras diferentes para notas iguais (26/12/2026). O piso acompanha o tamanho
    das notas."""
    y = np.asarray(y, float)
    sq_total = float(np.sum((y - y.mean())**2))
    return float(ssr) <= max(sq_total*1e-12, float(np.sum(y**2))*1e-20, 1e-42)


def _erro_dos_que_variam(df, nomes_fatores, tem_bloco):
    """Erro experimental sem os tratamentos que não variam.

    Produto que zera a praga (0 em todas as parcelas) tem variância zero. Dentro
    do erro ele encolhe o QM do resíduo e os outros tratamentos passam a "diferir"
    sem diferir: simulado em 26/12/2026 (6 tratamentos, 3 zerados, os outros 3
    iguais), o Tukey comum dava 9 a 11% de letras diferentes no lugar de 5%. O
    tratamento continua na tabela e nas letras; só não informa quanto a parcela
    varia.

    Devolve None quando todos variam. Com um só tratamento variando (ou sem grau
    de liberdade no DBC), o erro é a variação dentro dos tratamentos, que inclui a
    dos blocos: é o lado conservador."""
    f = nomes_fatores[0]
    faixa = df.groupby(f)["y"].agg(lambda v: float(v.max() - v.min()) if len(v) > 1 else np.nan)
    piso = 1e-9 * max(1.0, float(df["y"].abs().max()))
    fixos = [str(t) for t, d in faixa.items() if d <= piso]
    if not fixos:
        return None
    dv = df[~df[f].astype(str).isin(fixos)]
    if dv.empty:
        return {"sem_residuo": True, "fixos": fixos, "residuos": np.asarray([], float), "modo": "dentro"}
    if dv[f].nunique() >= 2:
        try:
            m, _, _ = _ajustar(dv, nomes_fatores, tem_bloco)
            if sem_residuo(m.ssr, dv["y"]):
                return {"sem_residuo": True, "fixos": fixos, "residuos": np.asarray(m.resid.values, float), "modo": "modelo"}
            return {"mse": float(m.mse_resid), "gl": float(m.df_resid), "fixos": fixos,
                    "residuos": np.asarray(m.resid.values, float), "modo": "modelo"}
        except ValueError:
            pass
    r = dv["y"] - dv.groupby(f)["y"].transform("mean")
    gl = len(dv) - dv[f].nunique()
    if gl < 1:
        return None
    ssr_d = float((r**2).sum())
    if sem_residuo(ssr_d, dv["y"]):
        return {"sem_residuo": True, "fixos": fixos, "residuos": r.to_numpy(float), "modo": "dentro"}
    return {"mse": ssr_d / gl, "gl": float(gl), "fixos": fixos,
            "residuos": r.to_numpy(float), "modo": "dentro"}


def _pressupostos(df, modelo, erro):
    """Normalidade e homogeneidade de quem entra no erro."""
    residuos = erro["residuos"] if erro else modelo.resid.values
    fixos = set(erro["fixos"]) if erro else set()
    grupos = [g["y"].values for k, g in df.groupby("_grp") if str(k) not in fixos]
    norm, homog = diag.normalidade(residuos), diag.homogeneidade(grupos)
    # Não testado não é reprovado: com 2 repetições não há como testar.
    ok = norm.get("normal") is not False and homog.get("homogenea") is not False
    return norm, homog, ok


def anova(resp, fatores, bloco=None, alfa=0.05, transformar_auto=True,
          tipo_resposta="continua", escala_proporcao=None, linha=None, coluna=None,
          covariavel=None, nome_covariavel=None, escala_fixa=None, isolar_sem_variacao=False):
    if (linha is None) != (coluna is None):
        return {'ok': False, 'erro': 'Quadrado latino precisa das duas identificações: linha e coluna.'}
    quadrado = linha is not None
    if quadrado and bloco is not None:
        return {'ok': False, 'erro': 'No quadrado latino, linha e coluna já fazem o papel do bloco. Informe só linha e coluna.'}
    if quadrado and covariavel is not None:
        return {'ok': False, 'erro': 'A covariável ainda não entra no quadrado latino. Analise sem ela, ou em DBC/DIC.'}
    try:
        df, nomes_fatores = _df(resp, fatores, bloco, linha, coluna, covariavel)
    except ValueError as e:
        return {'ok': False, 'erro': str(e)}
    df = df.dropna(subset=["y"])
    tem_bloco = bloco is not None
    tem_cov = "covariavel" in df.columns
    if tem_cov:
        faltam = int(df["covariavel"].isna().sum())
        if faltam:
            return {'ok': False, 'erro': (f'{faltam} {_pl(faltam, "parcela tem", "parcelas têm")} resposta sem o valor da covariável. '
                                          'Complete a covariável ou tire a covariável da análise; nenhuma parcela foi excluída.')}
        if np.any(np.isinf(df["covariavel"])):
            return {'ok': False, 'erro': 'A covariável contém valor infinito. Confira a entrada.'}
        if float(df["covariavel"].std(ddof=0)) <= 1e-12 * max(1.0, abs(float(df["covariavel"].mean()))):
            return {'ok': False, 'erro': 'A covariável tem o mesmo valor em todas as parcelas: ela não explica nada. Tire-a da análise.'}
    if quadrado:
        erro_q = _conferir_quadrado(df, nomes_fatores)
        if erro_q:
            return {'ok': False, 'erro': erro_q}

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
    for c in _controles(df):
        n_par += max(int(df[c].nunique()) - 1, 0)
    if tem_cov:
        n_par += 1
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
    if sem_residuo(modelo.ssr, df['y']):
        return {'ok': False, 'erro': 'Sem variação residual estimável. Apresente médias e dados individuais; não há base para teste F ou letras.'}
    # só na ANOVA de um fator em DIC ou DBC
    isolar = bool(isolar_sem_variacao) and len(nomes_fatores) == 1 and not quadrado and not tem_cov

    def _erro(d):
        return _erro_dos_que_variam(d, nomes_fatores, tem_bloco) if isolar else None

    # grupos para homogeneidade (combinação dos fatores)
    df["_grp"] = df[nomes_fatores].astype(str).agg("|".join, axis=1)
    if escala_fixa is not None:
        # Contagem e x de n: a escala é escolhida pelo tipo do dado, não pela amostra.
        transformacao, f_escala, inversa = escala_fixa
        usada = transformacao
        df = df.copy()
        y_tr = np.asarray(f_escala(df["y"].to_numpy(float)), float)
        if not np.all(np.isfinite(y_tr)):
            return {'ok': False, 'erro': f'A transformação fixa ({transformacao}) gerou valores inválidos (fora do domínio dos dados). Confira os valores da resposta.'}
        df["y"] = y_tr
        try:
            modelo, aov, formula = _ajustar(df, nomes_fatores, tem_bloco)
        except ValueError as e:
            return {'ok': False, 'erro': str(e)}
        if sem_residuo(modelo.ssr, df["y"]):
            return {'ok': False, 'erro': 'Sem variação residual estimável na escala transformada. Apresente médias e dados individuais; não há base para teste F ou letras.'}
        transformar_auto = False
    grupos = [g["y"].values for _, g in df.groupby("_grp")]
    erro = _erro(df)
    norm, homog, pressupostos_ok = _pressupostos(df, modelo, erro)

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
                erro_t = _erro(df2)
                if erro_t and erro_t.get("sem_residuo"):
                    continue
                norm_t, homog_t, ok_t = _pressupostos(df2, modelo_t, erro_t)
                sc = _score(norm_t, homog_t)
                if sc > base and (melhor is None or sc > melhor[0]):
                    melhor = (sc, nome_t, modelo_t, aov_t, formula_t,
                              norm_t, homog_t, df2, inv, erro_t, ok_t)
            except Exception:
                continue
        if melhor is not None:
            (_, nome_t, modelo, aov, formula, norm, homog, df, inversa, erro, pressupostos_ok) = melhor
            transformacao, usada = nome_t, nome_t

    if erro and erro.get("sem_residuo"):
        return {'ok': False, 'erro': 'Sem variação residual estimável nos tratamentos que variam. Apresente médias e dados individuais; não há base para teste F ou letras.'}

    # extrai QME e g.l. do erro
    mse = float(modelo.mse_resid)
    df_erro = int(modelo.df_resid)
    if erro:
        mse, df_erro = erro["mse"], int(erro["gl"])
        aov = aov.copy()
        aov.loc["Residual", "sum_sq"], aov.loc["Residual", "df"] = mse*df_erro, float(df_erro)
        for termo in aov.index:
            if termo != "Residual":
                Ft = float(aov.loc[termo, "sum_sq"] / aov.loc[termo, "df"] / mse)
                aov.loc[termo, "F"] = Ft
                aov.loc[termo, "PR(>F)"] = float(stats.f.sf(Ft, aov.loc[termo, "df"], df_erro))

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
        efeito_termo = (termo != "Residual" and termo != "covariavel"
                        and not any(c in termo for c in ("bloco", "linha", "coluna")))
        tabela.append({
            "fonte": (("Covariável (" + str(nome_covariavel) + ")" if nome_covariavel else "Covariável")
                      if termo == "covariavel" else termo.replace("C(", "").replace(")", "")),
            "gl": gl,
            "sq": float(linha.get("sum_sq", np.nan)),
            "qm": float(linha.get("sum_sq", np.nan) / linha.get("df", np.nan))
                  if linha.get("df", 0) else None,
            "F": F,
            "p": float(linha.get("PR(>F)", np.nan)) if not pd.isna(linha.get("PR(>F)", np.nan)) else None,
            "omega2_parcial": efeito.omega2_parcial(F, gl, n_modelo) if efeito_termo else None,
            "eta2_parcial": efeito.eta2_parcial(float(linha.get("sum_sq", np.nan)), sq_res) if efeito_termo else None,
        })
    # Blocos que quase não diferem: só AVISO. O delineamento é o desenho do
    # campo, decidido antes da colheita; juntar os g.l. do bloco ao resíduo
    # (analisar como DIC) porque o F do bloco saiu baixo aumenta o F dos
    # tratamentos e pode mudar a conclusão. A análise fica em DBC (Frey,
    # Hartung, Ogutu e Piepho, Agronomy Journal, 2024). F < 1 = contribuição
    # estimada dos blocos nula ou negativa.
    avisos_anova = []
    if tem_bloco and not quadrado:
        f_bloco = next((t["F"] for t in tabela if t["fonte"] == "bloco"), None)
        if f_bloco is not None and np.isfinite(f_bloco) and f_bloco < 1:
            avisos_anova.append("A contribuição estimada dos blocos foi baixa neste ensaio "
                                f"(F dos blocos = {f_bloco:.2f}). A análise em DBC foi mantida "
                                "conforme o delineamento.")
    # CV% do ensaio: a precisão experimental que o agrônomo lê primeiro. Só na
    # escala original — na transformada o número não teria a unidade da variável.
    media_geral = float(df["y"].mean())
    cv_percent = (100.0 * float(np.sqrt(mse)) / media_geral
                  if usada == "original" and media_geral > 0 else None)

    # significância de cada fator
    fatores_signif = {}
    for i, _ in enumerate(nomes_fatores):
        chave = f"C(F{i+1})"
        if chave in aov.index:
            p = aov.loc[chave, "PR(>F)"]
            fatores_signif[f"F{i+1}"] = {"p": float(p), "significativo": bool(p < alfa)}

    # Até a 6.3 o DIC com pressuposto reprovado trocava o Tukey pelo Dunn. Com 2 a 4
    # repetições o Dunn quase não separa (com 2, nunca), e 82% × 3,5% saíam com a mesma
    # letra. O Victor escolheu Tukey também no DIC (26/12/2026): fica a ANOVA, com aviso.
    kruskal = None
    if erro:
        n_f = len(erro["fixos"])
        avisos_anova.append(", ".join(erro["fixos"]) + (": mesma nota em todas as parcelas. Fica fora do cálculo do erro e continua na comparação."
                                                        if n_f == 1 else ": sem variação entre as parcelas. Ficam fora do cálculo do erro e continuam na comparação."))

    info_cov = _resumo_covariavel(df, nomes_fatores, tem_bloco, modelo, alfa, usada,
                                  media_geral, nome_covariavel) if tem_cov else None

    resp_modelo = np.full(len(resp), np.nan, dtype=float)
    resp_modelo[df.index.to_numpy(dtype=int)] = df["y"].to_numpy(dtype=float)

    return {
        "tipo_analise": ("ANOVA em quadrado latino" if quadrado else
                         ("ANCOVA" if tem_cov else "ANOVA")
                         + (" fatorial" if len(nomes_fatores) > 1 else " (uma via)")
                         + (" em blocos" if tem_bloco else "")),
        "covariavel": info_cov,
        "delineamento": "dql" if quadrado else ("dbc" if tem_bloco else "dic"),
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
        "fora_do_erro": list(erro["fixos"]) if erro else [],
        "modo_erro": erro["modo"] if erro else "modelo",
        "_erro": {"mse": mse, "gl": float(df_erro)} if erro else None,
        "_df": df,
        "avisos": avisos_anova,
        "_nomes_fatores": nomes_fatores,
        "_inversa": inversa,
        "_resp_modelo": resp_modelo,
    }


def _resumo_covariavel(df, nomes_fatores, tem_bloco, modelo, alfa, escala, media_geral, nome):
    """O que a pessoa precisa saber para confiar no ajuste pela covariável.

    1. Inclinação (b): quanto a resposta muda por unidade da covariável, com o p.
    2. CV sem e com a covariável: é o ganho que motivou usá-la.
    3. Inclinação comum: a ANCOVA usa UMA reta para todos os tratamentos. Se a
       interação tratamento × covariável é significativa, as retas não são
       paralelas e a média ajustada depende de onde se ajusta.
    4. Covariável afetada pelo tratamento: se a covariável difere entre os
       tratamentos (estande que o produto reduziu, nota tomada depois da
       aplicação), o ajuste tira do tratamento parte do próprio efeito dele.
    """
    avisos = []
    nome_txt = str(nome) if nome else 'a covariável'
    b = float(modelo.params.get("covariavel", np.nan))
    ep = float(modelo.bse.get("covariavel", np.nan))
    p_b = float(modelo.pvalues.get("covariavel", np.nan))
    x = df["covariavel"].astype(float)
    info = {
        "nome": str(nome) if nome else None,
        "media": float(x.mean()),
        "inclinacao": b, "ep_inclinacao": ep, "p_inclinacao": p_b,
        "significativa": bool(np.isfinite(p_b) and p_b < alfa),
        "escala": escala,
    }
    # CV e QME sem a covariável, no mesmo modelo e na mesma escala.
    try:
        sem = smf.ols(_formula(nomes_fatores, "bloco" if tem_bloco else None, True,
                               controles=_controles(df), covariavel=False), data=df).fit()
        info["qme_sem"] = float(sem.mse_resid)
        info["qme_com"] = float(modelo.mse_resid)
        info["gl_erro_sem"] = int(sem.df_resid)
        info["gl_erro_com"] = int(modelo.df_resid)
        # Eficiência relativa: quantas repetições "a mais" o ajuste valeu.
        info["eficiencia_relativa"] = (float(sem.mse_resid) / float(modelo.mse_resid)
                                       if modelo.mse_resid > 0 else None)
        if escala == "original" and media_geral > 0:
            info["cv_sem"] = 100.0 * float(np.sqrt(sem.mse_resid)) / media_geral
            info["cv_com"] = 100.0 * float(np.sqrt(modelo.mse_resid)) / media_geral
    except Exception:
        pass
    if not info["significativa"]:
        avisos.append(f"{nome_txt[:1].upper() + nome_txt[1:]} não explicou variação significativa da resposta "
                      f"(p = {p_b:.3g}). O ajuste quase não muda o resultado e custa um grau de liberdade do erro; "
                      "a ANOVA sem covariável é a mais simples de defender.")
    # Inclinação comum (paralelismo das retas)
    try:
        ctrl = "".join(f" + C({c})" for c in _controles(df))
        if len(nomes_fatores) == 2:
            trat_cov = f"C({nomes_fatores[0]})*C({nomes_fatores[1]})*covariavel"
        else:
            trat_cov = " + ".join(f"C({f})*covariavel" for f in nomes_fatores)
        cheio = smf.ols(f"y ~ {trat_cov}{ctrl}", data=df).fit()
        if cheio.df_resid >= 1 and cheio.df_model > modelo.df_model:
            F, p_int, gl_int = cheio.compare_f_test(modelo)
            info["paralelismo"] = {"F": float(F), "p": float(p_int), "gl": float(gl_int)}
            if p_int < alfa:
                avisos.append("A relação entre a resposta e a covariável muda de um tratamento para outro "
                              f"(interação tratamento × covariável, p = {p_int:.3g}). A ANCOVA supõe a mesma "
                              "inclinação em todos; com inclinações diferentes as médias ajustadas dependem do "
                              "ponto de ajuste. Confira os dados antes de usar o ajuste.")
    except Exception:
        pass
    # Covariável afetada pelo tratamento
    try:
        dfx = df.assign(y=df["covariavel"])
        fx = smf.ols(_formula(nomes_fatores, "bloco" if tem_bloco else None, True,
                              controles=_controles(df), covariavel=False), data=dfx).fit()
        tab = sm.stats.anova_lm(fx, typ=2)
        ps = [float(tab.loc[t, "PR(>F)"]) for t in tab.index
              if t.startswith("C(F") and np.isfinite(tab.loc[t, "PR(>F)"])]
        if ps:
            p_t = min(ps)
            info["p_tratamento_na_covariavel"] = p_t
            if p_t < alfa:
                avisos.append(f"{nome_txt[:1].upper() + nome_txt[1:]} difere entre os tratamentos (p = {p_t:.3g}). "
                              "Se ela foi medida depois da aplicação, ou o produto pode alterá-la (estande, "
                              "fitotoxicidade), o ajuste tira do tratamento parte do próprio efeito dele. "
                              "Use covariável medida antes da aplicação, como a nota prévia.")
    except Exception:
        pass
    info["avisos"] = avisos
    return info
