"""
Módulo "Mortalidade no tempo" — bioensaios de sobrevivência/eficácia ao longo
do tempo (espelha o pipeline R de Victor Chaves Machado).

Entrada (papéis das colunas):
    tratamento, tempo, n_total, n_vivos  (obrigatórios)
    repeticao, item_teste                (recomendados)
Opções:
    alfa (0.05), posteste ("tukey" | "scott_knott"; padrão Tukey),
    controle_neg (rótulo do controle negativo), ctrl_mort_max (20),
    ctrl_estab_min (80). sk_threshold (Scott-Knott acima de N tratamentos) só
    vale quando posteste não vem: é como as análises antigas foram pedidas.

Entrega: mortalidade %, correção de controle (Abbott/Schneider-Orelli quando a
base inicial é uniforme; Henderson-Tilton quando não é), eficácia, letras de
comparação por tempo (Tukey por padrão; Scott-Knott quando escolhido;
Kruskal-Wallis se violar pressupostos), rankings, Kaplan-Meier (LT50/LT90
interpolados + log-rank), QA/QC e modelos (GLM binomial Trat×Tempo com erro
robusto por cluster; beta-regressão da eficácia).
"""

from __future__ import annotations

import re
import numpy as np
import pandas as pd
from scipy import stats

from . import posthoc, diagnostics as diag


# --------------------------------------------------------------------------- #
def _num(v):
    try:
        s = str(v).strip().replace(",", ".")
        if s == "" or s.lower() in ("na", "nan", "none", "null"):
            return np.nan
        return float(s)
    except Exception:
        return np.nan


def _ordem_tratamentos(trats):
    """Ordena tratamentos por número embutido (T1, T2, …) e depois alfabético."""
    def chave(t):
        m = re.search(r"\d+", str(t))
        return (int(m.group()) if m else 1e9, str(t))
    return sorted(set(trats), key=chave)


def _label_tempo(v, u):
    u = (u or "dia")
    return f"{u} {v:g}"


# --------------------------------------------------------------------------- #
# Decisão estatística por tempo: letras de comparação
# --------------------------------------------------------------------------- #
# Tukey é o padrão (é o que o MAPA pede). Antes, acima de 6 tratamentos o
# motor trocava sozinho para Scott-Knott. Agora Scott-Knott só entra quando é
# escolhido. Um pedido antigo que traga sk_threshold (pacote de auditoria
# refeito) continua dando o mesmo resultado de antes.
SEMPRE_TUKEY = 10 ** 9


def _limiar_sk(opcoes):
    opcoes = opcoes or {}
    pt = opcoes.get("posteste")
    if pt not in (None, ""):
        v = str(pt).strip().lower().replace("-", "_")
        if v in ("sk", "scottknott"):
            v = "scott_knott"
        if v == "scott_knott":
            return 0, "scott_knott"
        if v == "tukey":
            return SEMPRE_TUKEY, "tukey"
        raise ValueError("Pós-teste desconhecido: " + str(pt) + ". Use Tukey (padrão) ou Scott-Knott.")
    if opcoes.get("sk_threshold") not in (None, ""):
        lim = int(opcoes["sk_threshold"])
        return lim, ("scott_knott" if lim <= 0 else "tukey" if lim >= 999 else "limiar")
    return SEMPRE_TUKEY, "tukey"


def _decisao_letras(valores, grupos, alfa=0.05, sk_threshold=SEMPRE_TUKEY):
    valores = np.asarray(valores, float)
    grupos = np.asarray([str(g) for g in grupos])
    m = ~np.isnan(valores)
    valores, grupos = valores[m], grupos[m]
    niveis = list(dict.fromkeys(grupos))
    out = {"metodo": "—", "p_shapiro": None, "p_levene": None,
           "letras": {g: "" for g in niveis},
           "medias": {g: float(np.mean(valores[grupos == g])) for g in niveis
                      if np.any(grupos == g)}}
    if len(niveis) < 2 or valores.size < 3:
        out["metodo"] = "Sem teste (dados insuficientes)"
        return out
    # variância nula
    if np.nanstd(valores) == 0:
        out["metodo"] = "Sem teste (sem variância)"
        out["letras"] = {g: "a" for g in niveis}
        return out
    # repetição mínima: isola tratamentos com < 2 repetições sem cancelar os demais
    reps = {g: int(np.sum(grupos == g)) for g in niveis}
    niveis_validos = [g for g in niveis if reps[g] >= 2]
    if len(niveis_validos) < 2:
        out["metodo"] = "Sem teste (sem repetição)"
        return out
    if len(niveis_validos) < len(niveis):
        mask_v = np.isin(grupos, niveis_validos)
        valores = valores[mask_v]
        grupos = grupos[mask_v]
        niveis = niveis_validos
        reps = {g: reps[g] for g in niveis}
        out["omitidos_sem_repeticao"] = [g for g in out["medias"] if g not in niveis]

    gs = [valores[grupos == g] for g in niveis]
    # homogeneidade (Levene) e normalidade dos resíduos (Shapiro)
    if max(g.size for g in gs) < 3:
        out["p_levene"] = None
        out["p_shapiro"] = None
    else:
        try:
            pl = float(stats.levene(*gs, center="median")[1])
            out["p_levene"] = pl if np.isfinite(pl) else None
        except Exception:
            out["p_levene"] = None
        grand = np.concatenate([g - g.mean() for g in gs])
        try:
            ps = float(stats.shapiro(grand)[1]) if grand.size >= 3 else None
            out["p_shapiro"] = ps if (ps is not None and np.isfinite(ps)) else None
        except Exception:
            out["p_shapiro"] = None

    normal = ((out["p_shapiro"] is None or out["p_shapiro"] >= alfa) and
              (out["p_levene"] is None or out["p_levene"] >= alfa))

    if normal:
        # MSE e gl do erro de uma ANOVA de uma via
        N = valores.size; k = len(niveis)
        sse = float(sum(np.sum((g - g.mean()) ** 2) for g in gs))
        df_err = N - k
        mse = sse / df_err if df_err > 0 else np.nan
        medias = {g: float(valores[grupos == g].mean()) for g in niveis}
        if k > sk_threshold:
            out["metodo"] = "ANOVA + Scott-Knott"
            try:
                sk = posthoc.scott_knott(medias, reps, mse, df_err, alfa)
                out["letras"] = sk["letras"]
            except Exception as e:
                out["metodo"] += f" (falhou: {e})"
        else:
            out["metodo"] = "ANOVA + Tukey (HSD)"
            try:
                tk = posthoc.tukey(valores, grupos, alfa)
                out["letras"] = tk["letras"]
            except Exception as e:
                out["metodo"] += f" (falhou: {e})"
    else:
        out["metodo"] = "Kruskal-Wallis + Dunn"
        try:
            dn = posthoc.dunn(valores, grupos, alfa)
            out["letras"] = dn["letras"]
        except Exception as e:
            out["metodo"] += f" (falhou: {e})"
    return out


# --------------------------------------------------------------------------- #
# Kaplan-Meier: LT50/LT90 (interpolado) e log-rank
# --------------------------------------------------------------------------- #
def _lt_interpolado(times, surv, target):
    t = np.concatenate([[0.0], np.asarray(times, float)])
    s = np.concatenate([[1.0], np.asarray(surv, float)])
    for i in range(1, len(s)):
        if s[i] <= target:
            if s[i - 1] == s[i]:
                return float(t[i])
            frac = (s[i - 1] - target) / (s[i - 1] - s[i])
            return float(t[i - 1] + frac * (t[i] - t[i - 1]))
    return None  # não atingiu o alvo no período observado


def _logrank_arenas(ev, alfa=0.05):
    """Log-rank de Mantel (1966) com a variação entre arenas (repetições) no erro.

    Os insetos da mesma arena não são independentes: com diferença entre arenas,
    o log-rank comum acusava tratamentos iguais em 28 a 80% das simulações.
    Dentro de cada tratamento, compara as mortes de cada arena com as esperadas
    pela curva do próprio tratamento; a razão média entre a variação vista e a
    do acaso (nunca menor que 1) divide o qui-quadrado, e o teste vira
    F(k-1; arenas-k). Com uma arena por tratamento não há como medir isso.
    """
    from statsmodels.duration.survfunc import survdiff
    trat = ev["Tratamento"].astype("category").cat.codes.values
    chi2, p = survdiff(ev["time"].values, ev["status"].values, trat)
    k = len(np.unique(trat))
    out = {"qui2": float(chi2), "gl": int(k - 1), "p": float(p), "por_arena": False,
           "significativo": bool(p < alfa)}
    t = ev["time"].values.astype(float); morto = ev["status"].values == 1
    arena = (ev["Tratamento"] + "\x00" + ev["Repeticao"].astype(str)).astype("category").cat.codes.values
    nomes = np.unique(arena)
    dif, var = np.zeros(len(nomes)), np.zeros(len(nomes))
    grupo = np.array([trat[arena == c][0] for c in nomes])
    for tj in np.unique(t[morto]):
        risco, mortes = t >= tj, morto & (t == tj)
        for g in range(k):
            ng = int(np.sum(risco & (trat == g))); dg = int(np.sum(mortes & (trat == g)))
            if ng < 2:
                continue
            h = dg / ng
            for i in np.where(grupo == g)[0]:
                yc = int(np.sum(risco & (arena == nomes[i])))
                dif[i] += np.sum(mortes & (arena == nomes[i])) - yc * h
                var[i] += yc * h * (1 - h) * (ng - yc) / (ng - 1)
    usa = var > 1e-12
    gl_erro = int(usa.sum() - len(np.unique(grupo[usa])))
    if gl_erro >= 1:
        disp = max(1.0, float(np.mean(dif[usa] ** 2 / var[usa])))
        F = float(chi2) / (k - 1) / disp
        pf = float(stats.f.sf(F, k - 1, gl_erro))
        out.update({"F": F, "gl_erro": gl_erro, "dispersao_arenas": disp, "p": pf,
                    "p_sem_arena": float(p), "por_arena": True, "significativo": bool(pf < alfa)})
    return out


def _kaplan_meier(df, alfa=0.05):
    """df com colunas: Tratamento, Repeticao, Tempo, N_total, N_vivos."""
    from statsmodels.duration.survfunc import SurvfuncRight

    eventos = []   # (trat, repetição, time, status)
    for (trat, rep), g in df.groupby(["Tratamento", "Repeticao"]):
        g = g.sort_values("Tempo")
        n_total0 = g["N_total"].iloc[0]
        vivos = g["N_vivos"].values
        tempos = g["Tempo"].values
        n_ant = n_total0
        for i, tv in enumerate(tempos):
            if tv <= 0:
                if not np.isnan(vivos[i]):
                    n_ant = float(vivos[i])
                continue
            cur = vivos[i]
            if np.isnan(cur):
                continue
            base_ant = float(n_ant) if not np.isnan(n_ant) else float(cur)
            cur_ef = min(float(cur), base_ant)
            mortes = int(round(max(base_ant - cur_ef, 0.0)))
            for _ in range(mortes):
                eventos.append((str(trat), str(rep), float(tv), 1))
            n_ant = cur_ef
        # sobreviventes no último tempo -> censurados (monotonicamente consistente com as mortes)
        if not np.isnan(n_ant) and n_ant > 0:
            for _ in range(int(round(n_ant))):
                eventos.append((str(trat), str(rep), float(tempos.max()), 0))

    if not eventos:
        return None
    ev = pd.DataFrame(eventos, columns=["Tratamento", "Repeticao", "time", "status"])

    curvas = []
    for trat, g in ev.groupby("Tratamento"):
        try:
            sf = SurvfuncRight(g["time"].values, g["status"].values)
            lt50 = _lt_interpolado(sf.surv_times, sf.surv_prob, 0.5)
            lt90 = _lt_interpolado(sf.surv_times, sf.surv_prob, 0.1)
            curvas.append({"tratamento": trat,
                           "tempos": [float(x) for x in sf.surv_times],
                           "surv": [float(x) for x in sf.surv_prob],
                           "LT50": lt50, "LT90": lt90,
                           "n": int(g.shape[0]),
                           "mortes": int(g["status"].sum())})
        except Exception:
            pass

    logrank = None
    try:
        if ev["Tratamento"].nunique() >= 2:
            logrank = _logrank_arenas(ev, alfa)
    except Exception:
        pass

    return {"curvas": curvas, "logrank": logrank}


# --------------------------------------------------------------------------- #
# QA/QC
# --------------------------------------------------------------------------- #
def _qa_qc(df, controle, ctrl_mort_max=20.0, ctrl_estab_min=80.0):
    qa = {}
    imposs = df[(df["N_total"] < 0) | (df["N_vivos"] < 0) |
                (df["N_vivos"] > df["N_total"]) |
                df["N_total"].isna() | df["N_vivos"].isna() |
                df["Tempo"].isna()]
    qa["impossiveis"] = int(imposs.shape[0])

    dup = df.groupby(["Item_teste", "Tratamento", "Repeticao", "Tempo",
                      "N_total", "N_vivos"]).size()
    qa["duplicatas"] = int((dup > 1).sum())

    mono = 0
    for _, g in df.groupby(["Tratamento", "Repeticao"]):
        g = g.sort_values("Tempo")
        d = np.diff(g["N_vivos"].values)
        mono += int(np.nansum(d > 0))
    qa["monotonicidade"] = int(mono)

    # controle por tempo
    ctrl = df[df["Tratamento"] == controle]
    ctab = []
    for tv, g in ctrl[ctrl["Tempo"] > 0].groupby("Tempo"):
        mort = g["Mort_pct"].mean()
        est = 100 - mort
        ctab.append({"tempo": float(tv), "mort_media": float(mort),
                     "estabilidade": float(est),
                     "ok_mort": bool(mort <= ctrl_mort_max),
                     "ok_estab": bool(est >= ctrl_estab_min)})
    qa["controle"] = ctab
    qa["controle_ok"] = all(c["ok_mort"] and c["ok_estab"] for c in ctab) if ctab else None
    return qa


# --------------------------------------------------------------------------- #
# Modelos (GLM binomial robusto; beta-regressão) — guardados
# --------------------------------------------------------------------------- #
def _modelos(df, controle):
    import statsmodels.api as sm
    import statsmodels.formula.api as smf
    res = {}
    d = df[df["Tempo"] > 0].copy()
    d["mortos"] = np.clip(np.round(d["N_total"] - d["N_vivos"]), 0, None)
    d["vivos"] = np.clip(np.round(d["N_vivos"]), 0, None)
    d["TempoF"] = d["Tempo"].astype(str)
    d["RepID"] = d["Tratamento"].astype(str) + ":" + d["Repeticao"].astype(str)

    # GLM binomial Trat*Tempo, erro-padrão por cluster (RepID)
    try:
        if d["Tratamento"].nunique() >= 2:
            endog = d[["mortos", "vivos"]].values
            import patsy
            X = patsy.dmatrix("C(Tratamento) * C(TempoF)", d, return_type="dataframe")
            mod = sm.GLM(endog, X, family=sm.families.Binomial())
            fit = mod.fit(cov_type="cluster", cov_kwds={"groups": d["RepID"].values})
            wt = fit.wald_test_terms(skip_single=False)
            tab = wt.table
            def _p(term):
                for idx in tab.index:
                    if term in str(idx):
                        return float(tab.loc[idx, "pvalue"])
                return None
            res["glm_robusto"] = {
                "convergiu": True,
                "p_tratamento": _p("C(Tratamento)") ,
                "p_tempo": _p("C(TempoF)") if "TempoF" in " ".join(map(str, tab.index)) else None,
                "nota": "GLM binomial Trat×Tempo com erro-padrão robusto por cluster (RepID)",
            }
    except Exception as e:
        res["glm_robusto"] = {"convergiu": False, "erro": str(e)}

    # Beta-regressão da eficácia (no tempo final), se houver eficácia
    try:
        from statsmodels.othermod.betareg import BetaModel
        if "Efic_pct" in d.columns:
            tf = d["Tempo"].max()
            b = d[(d["Tempo"] == tf) & d["Efic_pct"].notna() &
                  (d["Tratamento"] != controle)].copy()
            if b["Tratamento"].nunique() >= 2 and b.shape[0] >= 6:
                n = b.shape[0]
                y = np.clip(b["Efic_pct"].values / 100.0, 1e-6, 1 - 1e-6)
                b["y_adj"] = (y * (n - 1) + 0.5) / n
                bm = BetaModel.from_formula("y_adj ~ C(Tratamento)", b).fit()
                wt = bm.wald_test_terms(skip_single=False)
                ptrat = None
                for idx in wt.table.index:
                    if "Tratamento" in str(idx):
                        ptrat = float(wt.table.loc[idx, "pvalue"])
                res["beta_eficacia"] = {"convergiu": True, "tempo": float(tf),
                                        "p_tratamento": ptrat,
                                        "nota": "Beta-regressão da eficácia no tempo final"}
    except Exception as e:
        res["beta_eficacia"] = {"convergiu": False, "erro": str(e)}
    return res


# --------------------------------------------------------------------------- #
# Função principal
# --------------------------------------------------------------------------- #
def analisar_tempo(dados, papeis, opcoes=None):
    opcoes = opcoes or {}
    alfa = float(opcoes.get("alfa", 0.05))
    try:
        sk_threshold, posteste = _limiar_sk(opcoes)
    except ValueError as e:
        return {"ok": False, "erro": str(e)}
    ctrl_mort_max = float(opcoes.get("ctrl_mort_max", 20))
    ctrl_estab_min = float(opcoes.get("ctrl_estab_min", 80))
    avisos = []

    req = ["tratamento", "tempo", "n_total", "n_vivos"]
    falta = [r for r in req if not papeis.get(r) or papeis[r] not in dados]
    if falta:
        return {"ok": False, "erro": "Faltam colunas: " + ", ".join(falta) +
                ". Necessário: tratamento, tempo, n_total, n_vivos."}

    n = len(dados[papeis["tratamento"]])
    df = pd.DataFrame({
        "Tratamento": [str(v) for v in dados[papeis["tratamento"]]],
        "Tempo": [_num(v) for v in dados[papeis["tempo"]]],
        "N_total": [_num(v) for v in dados[papeis["n_total"]]],
        "N_vivos": [_num(v) for v in dados[papeis["n_vivos"]]],
    })
    df["Repeticao"] = ([str(v) for v in dados[papeis["repeticao"]]]
                       if papeis.get("repeticao") in dados else ["1"] * n)
    df["Item_teste"] = ([str(v) for v in dados[papeis["item_teste"]]]
                        if papeis.get("item_teste") in dados else df["Tratamento"])

    df = df.dropna(subset=["Tempo", "N_total", "N_vivos"], how="all")
    df["Mort_pct"] = np.where(df["N_total"] > 0,
                              (df["N_total"] - df["N_vivos"]) / df["N_total"] * 100, np.nan)

    trat_levels = _ordem_tratamentos(df["Tratamento"])
    controle = opcoes.get("controle_neg") or trat_levels[0]
    if controle not in trat_levels:
        avisos.append(f"Controle '{controle}' não encontrado; usando '{trat_levels[0]}'.")
        controle = trat_levels[0]

    tem_t0 = bool(np.any(df["Tempo"] == 0))
    tempos = sorted(t for t in df["Tempo"].dropna().unique() if t > 0)
    if not tempos:
        return {"ok": False, "erro": "Não há avaliações com tempo > 0."}

    # ---------- correção de controle: Abbott/SO (uniforme ou sem t=0) ou Henderson-Tilton ----------
    correcao = "—"
    df["Efic_pct"] = np.nan
    base0 = df[df["Tempo"] == 0].groupby(["Tratamento", "Repeticao"])["N_total"].first()
    uniforme = (base0.nunique() == 1) if len(base0) else (df["N_total"].dropna().nunique() == 1)

    if uniforme or not tem_t0:
        correcao = "Abbott / Schneider-Orelli"
        mc = df[df["Tratamento"] == controle].groupby("Tempo")["Mort_pct"].mean()
        def efic_row(r):
            if r["Tratamento"] == controle or r["Tempo"] <= 0:
                return np.nan
            MC = mc.get(r["Tempo"], np.nan)
            if np.isnan(MC) or MC >= 100:
                return np.nan
            return min(max((r["Mort_pct"] - MC) / (100 - MC) * 100, 0), 100)
        df["Efic_pct"] = df.apply(efic_row, axis=1)
        if not tem_t0 and not uniforme:
            avisos.append("Sem tempo 0 e com N inicial variável: eficácia estimada por Abbott sobre % de mortalidade; "
                          "inclua a avaliação inicial para Henderson-Tilton.")
        elif not tem_t0:
            avisos.append("Sem tempo 0: N inicial uniforme — eficácia calculada por Abbott / Schneider-Orelli.")
    else:
        correcao = "Henderson-Tilton"
        # T0 da PRÓPRIA parcela (tratamento × repetição). Com a média de T0 do
        # tratamento, a repetição que começou com mais insetos saía com eficácia
        # baixa e a de menos, alta (T0 10/30/10/30 e redução real de 50% em
        # todas davam 75/25/75/25): a média certa, o erro inflado e as letras
        # sem sentido. A média do tratamento só entra quando falta o T0 da
        # parcela, e isso é avisado.
        T0p = df[df["Tempo"] == 0].groupby(["Tratamento", "Repeticao"])["N_vivos"].mean()
        T0 = df[df["Tempo"] == 0].groupby("Tratamento")["N_vivos"].mean()
        Ct = df[df["Tratamento"] == controle].groupby("Tempo")["N_vivos"].mean()
        C0v = df[(df["Tratamento"] == controle) & (df["Tempo"] == 0)]["N_vivos"].mean()
        sem_t0_parcela = set()
        def efic_ht(r):
            if r["Tratamento"] == controle or r["Tempo"] <= 0:
                return np.nan
            t0 = T0p.get((r["Tratamento"], r["Repeticao"]), np.nan)
            if np.isnan(t0):
                t0 = T0.get(r["Tratamento"], np.nan)
                if not np.isnan(t0):
                    sem_t0_parcela.add((r["Tratamento"], r["Repeticao"]))
            ct = Ct.get(r["Tempo"], np.nan)
            if np.isnan(t0) or t0 <= 0 or np.isnan(ct) or ct <= 0 or np.isnan(C0v) or C0v <= 0:
                return np.nan
            return min(max((1 - (r["N_vivos"] / t0) / (ct / C0v)) * 100, 0), 100)
        df["Efic_pct"] = df.apply(efic_ht, axis=1)
        if sem_t0_parcela:
            quais = ", ".join(f"{t} rep {rp}" for t, rp in sorted(sem_t0_parcela, key=str)[:6])
            avisos.append(f"Henderson-Tilton: {len(sem_t0_parcela)} parcela(s) sem contagem inicial própria "
                          f"({quais}{'…' if len(sem_t0_parcela) > 6 else ''}); usada a média do tratamento no tempo 0.")
        if not tem_t0:
            avisos.append("Sem tempo 0: Henderson-Tilton fica limitado; "
                          "inclua a avaliação inicial para correção completa.")

    # ---------- letras por tempo (mortalidade e eficácia) ----------
    def letras_por_tempo(coluna, excluir_controle=False):
        linhas = []
        for tv in tempos:
            sub = df[df["Tempo"] == tv]
            if excluir_controle:
                sub = sub[sub["Tratamento"] != controle]
            sub = sub.dropna(subset=[coluna])
            dec = _decisao_letras(sub[coluna].values, sub["Tratamento"].values,
                                  alfa, sk_threshold)
            linhas.append({"tempo": float(tv), **dec})
        return linhas

    letras_mort = letras_por_tempo("Mort_pct")
    letras_efic = letras_por_tempo("Efic_pct", excluir_controle=True)

    # ---------- rankings ----------
    item_de = df.drop_duplicates("Tratamento").set_index("Tratamento")["Item_teste"].to_dict()
    mort_series = df[df["Tempo"] > 0].groupby(["Tratamento", "Tempo"])["Mort_pct"].mean()
    efic_series = df[df["Tempo"] > 0].groupby(["Tratamento", "Tempo"])["Efic_pct"].mean()
    t_final = max(tempos)

    def ranking(series, ascending, no_tempo=None):
        if no_tempo is not None:
            s = series[series.index.get_level_values("Tempo") == no_tempo]
            g = s.groupby("Tratamento").mean()
        else:
            g = series.groupby("Tratamento").mean()
        g = g.dropna().sort_values(ascending=ascending)
        return [{"tratamento": t, "item": item_de.get(t, t), "valor": float(v)}
                for t, v in g.items()]

    rankings = {
        "mort_global": ranking(mort_series, ascending=False),
        "mort_final": ranking(mort_series, ascending=False, no_tempo=t_final),
        "efic_global": ranking(efic_series, ascending=False),
        "efic_final": ranking(efic_series, ascending=False, no_tempo=t_final),
    }

    # ---------- Kaplan-Meier ----------
    km = None
    try:
        km = _kaplan_meier(df, alfa)
    except Exception as e:
        avisos.append(f"Kaplan-Meier falhou: {e}")

    # ---------- QA/QC ----------
    qa = _qa_qc(df, controle, ctrl_mort_max, ctrl_estab_min)

    # ---------- modelos ----------
    modelos = {}
    try:
        modelos = _modelos(df, controle)
    except Exception as e:
        avisos.append(f"Modelos falharam: {e}")

    return {
        "ok": True,
        "tipo_analise": "Mortalidade / sobrevivência no tempo",
        "controle": controle,
        "correcao": correcao,
        "tem_tempo0": tem_t0,
        "n_tratamentos": len(trat_levels),
        "tempos": [float(t) for t in tempos],
        "tratamentos": trat_levels,
        "posteste": posteste,
        "letras_mortalidade": letras_mort,
        "letras_eficacia": letras_efic,
        "rankings": rankings,
        "kaplan_meier": km,
        "qa_qc": qa,
        "modelos": modelos,
        "avisos": avisos,
    }
