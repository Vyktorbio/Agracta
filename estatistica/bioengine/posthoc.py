"""
Comparação múltipla de médias com letras (compact letter display).

  - Tukey HSD          (paramétrico clássico)
  - Scott-Knott        (agrupamento por razão de verossimilhança; sem ambiguidade)
  - Dunn               (não-paramétrico, pós Kruskal-Wallis)
  - Duncan / LSD       (opcionais)

As letras seguem a convenção: tratamentos que compartilham ao menos uma
letra NÃO diferem significativamente.

CONVENÇÃO DA LETRA 'a': o MELHOR tratamento.

    maior_melhor=True   -> 'a' vai para a MAIOR média (mortalidade, eficácia,
                           produtividade: quanto mais, melhor)
    maior_melhor=False  -> 'a' vai para a MENOR média (severidade, incidência,
                           dano: quanto menos, melhor)

Antes era cravado em "maior média recebe 'a'", sem olhar a variável. Numa folha
de severidade isso dava a letra 'a' para a TESTEMUNHA — o pior tratamento — e
contradizia a prancha, que já ordenava pelo melhor. O mesmo ensaio saía com
letras diferentes em duas telas do app, o que é indefensável num relatório.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import patsy
from scipy import stats
from statsmodels.stats.multicomp import pairwise_tukeyhsd


def especificacao(modelo):
    """DesignInfo do patsy de um modelo ajustado por fórmula.

    Aceita o modelo (``res.model``) ou os dados (``res.model.data``). O
    statsmodels 0.14 (o do Pyodide embarcado) guarda em ``data.design_info``;
    o 0.15 trocou o nome para ``data.model_spec``. Sem isto, o motor quebra no
    dia em que o Pyodide subir de versão, e o CI quebrava já.
    """
    data = getattr(modelo, 'data', modelo)
    for nome in ('design_info', 'model_spec'):
        info = getattr(data, nome, None)
        if info is not None:
            return info
    raise AttributeError('O modelo não guarda a especificação da fórmula (design_info/model_spec).')


def erro_do_modelo(a):
    """(beta, covariância, GL do erro, QM do erro) da ANOVA `a`.

    Quando há tratamento sem variação, o erro vem dos que variam (`a['_erro']`): a
    covariância do modelo é QM × (X'X)^-1, então basta trocar o QM."""
    modelo, e = a['_modelo'], a.get('_erro')
    beta, cov = np.asarray(modelo.params), np.asarray(modelo.cov_params())
    if not e:
        return beta, cov, float(modelo.df_resid), float(modelo.mse_resid)
    return beta, cov*(e['mse']/float(modelo.mse_resid)), float(e['gl']), float(e['mse'])


def grade_media(df):
    """Pontos sobre os quais se tira a média marginal de cada tratamento.

    Todos os níveis de cada controle local (bloco; linha e coluna no quadrado
    latino) e, com covariável, o valor MÉDIO dela: a média ajustada da ANCOVA é
    a média que cada tratamento teria se todas as parcelas tivessem a mesma
    covariável (a média geral)."""
    grade = [{}]
    for c in ('bloco', 'linha', 'coluna'):
        if c in df:
            grade = [{**g, c: v} for g in grade for v in sorted(df[c].unique())]
    if 'covariavel' in df:
        m = float(df['covariavel'].astype(float).mean())
        grade = [{**g, 'covariavel': m} for g in grade]
    return grade


# --------------------------------------------------------------------------- #
# Compact Letter Display (algoritmo insere-e-absorve, Piepho 2004)
# --------------------------------------------------------------------------- #
def compact_letters(ordem, difere):
    """
    ordem  : lista de tratamentos já ordenada (ex.: por média decrescente)
    difere : conjunto de frozenset({a,b}) dos pares que DIFEREM significativamente
    Retorna dict tratamento -> string de letras.
    """
    colunas = [set(ordem)]  # cada coluna = um grupo que compartilha uma letra

    def absorver(cols):
        cols = [c for c in cols if c]
        final = []
        for c in cols:
            if any(c < o for o in cols if o is not c and c != o):
                # c é subconjunto próprio de outra coluna -> absorvido
                if any(c < o for o in cols if o is not c):
                    continue
            final.append(c)
        # remove duplicatas
        unicas = []
        for c in final:
            if not any(c == u for u in unicas):
                unicas.append(c)
        return unicas

    # `difere` é um conjunto: a ordem de percurso muda a cada abertura do Python.
    # Sem ordenar os pares e desempatar pela coluna inteira, o mesmo dado saía
    # com as letras trocadas de lugar de uma abertura para outra (26/12/2026).
    idx = {t: i for i, t in enumerate(ordem)}
    pares = sorted(tuple(sorted(idx[t] for t in par)) for par in difere)
    for ia, ib in pares:
        a, b = ordem[ia], ordem[ib]
        novas = []
        for col in colunas:
            if a in col and b in col:
                novas.append(col - {a})
                novas.append(col - {b})
            else:
                novas.append(col)
        colunas = absorver(novas)

    # ordena colunas para que 'a' fique no topo (maior média = primeiro em 'ordem')
    colunas.sort(key=lambda c: sorted(idx[t] for t in c))

    letras_de = {t: "" for t in ordem}
    abc = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    for j, col in enumerate(colunas):
        letra = abc[j] if j < 52 else f"({j+1})"
        for t in ordem:
            if t in col:
                letras_de[t] += letra
    return letras_de


def _ordenar_por_media(medias, maior_melhor=True):
    """Ordena do MELHOR para o pior — é essa ordem que define quem recebe 'a'."""
    # Médias iguais (dois produtos zerados) diferem no 16º dígito, e a ordem dependia
    # dele. Empate sai na ordem do nome.
    escala = max([abs(v) for v in medias.values() if np.isfinite(v)] or [0.0]) or 1.0
    return sorted(sorted(medias), key=lambda t: round(medias[t]/escala, 10), reverse=bool(maior_melhor))


def comparar_modelo(a, alfa=0.05, maior_melhor=True, com_vetores=False):
    """Médias marginais e contrastes do MESMO modelo da ANOVA.

    DBC completo/equilibrado: Tukey com QME e GL residuais do modelo.
    Dados desbalanceados (parcela perdida, covariável): Tukey-Kramer, a mesma
    amplitude studentizada com o erro exato de cada par. Até a 5.8.6 era t com
    Holm, e o estudo trocava de família de teste só porque faltou uma parcela.
    Nunca refaz uma ANOVA de uma via descartando os blocos.
    """
    modelo, df, fatores = a['_modelo'], a['_df'], a['_nomes_fatores']
    celulas = df[fatores].drop_duplicates().sort_values(fatores)
    # Controles locais (bloco; linha e coluna no quadrado latino): a média
    # marginal do tratamento é a média sobre TODOS os níveis de cada controle.
    controles = [c for c in ('bloco', 'linha', 'coluna') if c in df]
    grade = grade_media(df)
    vetores, medias, erros = {}, {}, {}
    beta, cov, gl, qme = erro_do_modelo(a)
    for _, cel in celulas.iterrows():
        nome = ' × '.join(str(cel[f]) for f in fatores)
        linhas = [{**cel.to_dict(), **g} for g in grade]
        design = patsy.build_design_matrices([especificacao(modelo.model)], pd.DataFrame(linhas))[0]
        v = np.asarray(design).mean(axis=0)
        vetores[nome], medias[nome] = v, float(v @ beta)
        erros[nome] = float(np.sqrt(max(0, v @ cov @ v)))
    nomes = sorted(medias)
    if len(nomes) < 2:
        raise ValueError('São necessários ao menos dois tratamentos estimáveis.')
    if controles:
        balanceado = True
        for c in controles:
            contagens = df.groupby(fatores + [c]).size()
            balanceado = balanceado and len(contagens) == len(nomes)*int(df[c].nunique()) and contagens.nunique() == 1
    else:
        contagens = df.groupby(fatores).size()
        balanceado = len(contagens) == len(nomes) and contagens.nunique() == 1
    k = len(nomes)
    crit = float(stats.studentized_range.ppf(1-alfa, k, gl))
    detalhes, pvals = [], []
    for i, g1 in enumerate(nomes):
        for g2 in nomes[i+1:]:
            c = vetores[g2]-vetores[g1]
            dif = float(c @ beta)
            se = float(np.sqrt(max(0, c @ cov @ c)))
            if not se > 0:
                raise ValueError('Não há erro residual estimável para comparar tratamentos.')
            p = float(stats.studentized_range.sf(abs(dif)/(se/np.sqrt(2)), k, gl))
            pvals.append(p)
            d = {'g1': g1, 'g2': g2, 'diferenca': dif, 'ep_diferenca': se, 'p_bruto': p}
            d.update(ic_inf=dif-crit*se/np.sqrt(2), ic_sup=dif+crit*se/np.sqrt(2))
            detalhes.append(d)
    ajustados = pvals
    difere = set()
    for d, p in zip(detalhes, ajustados):
        d.update(p=float(p), significativo=bool(p < alfa))
        if p < alfa:
            difere.add(frozenset((d['g1'],d['g2'])))
    ordem = _ordenar_por_media(medias, maior_melhor)
    cov = 'covariavel' in df
    metodo = 'Tukey HSD — erro do modelo' if balanceado else 'Tukey-Kramer — médias ajustadas'
    if cov:
        metodo = 'Tukey — médias ajustadas pela covariável' if balanceado else 'Tukey-Kramer — médias ajustadas pela covariável'
    out = {'metodo': metodo,
           'alfa': alfa, 'medias': medias, 'erros_padrao': erros, 'ajustadas': True,
           'ajustadas_covariavel': cov,
           'balanceado': balanceado, 'letras': compact_letters(ordem,difere), 'ordem': ordem,
           'comparacoes': detalhes, 'df_erro': gl, 'mse': qme}
    if com_vetores:
        out['_vetores'] = vetores   # só para o SNK; não vai para a tela
    return out


# --------------------------------------------------------------------------- #
# SNK — Student-Newman-Keuls
# --------------------------------------------------------------------------- #
def snk_modelo(a, alfa=0.05, maior_melhor=True):
    """Student-Newman-Keuls sobre as médias do MESMO modelo da ANOVA.

    As médias são ordenadas; um par que abrange p médias (ele e as que ficam
    entre os dois) é comparado com a amplitude studentizada q(1-α; p; gl do
    erro), e não com q(1-α; k; gl) como no Tukey. Por isso o SNK separa mais
    que o Tukey nos pares vizinhos e igual a ele no par dos extremos.

    Fechamento passo a passo (Newman 1939; Keuls 1952): se uma amplitude não é
    significativa, nenhum par dentro dela é declarado diferente, mesmo que o
    q dele passe do seu valor crítico. Sem isso o teste contradiz a si mesmo.

    O erro de cada contraste vem da matriz de covariância do modelo: no ensaio
    balanceado é sqrt(2·QME/r), a fórmula do livro; com parcela perdida ou
    covariável é o erro exato daquele par (a adaptação de Kramer).
    """
    base = comparar_modelo(a, alfa, maior_melhor, com_vetores=True)
    vetores = base.pop('_vetores')
    beta, cov, gl, qme = erro_do_modelo(a)
    medias = base['medias']
    nomes = sorted(medias, key=lambda t: medias[t])   # crescente
    k = len(nomes)
    if k < 2:
        raise ValueError('São necessários ao menos dois tratamentos estimáveis.')
    pares = {}
    for span in range(k, 1, -1):
        for i in range(0, k - span + 1):
            j = i + span - 1
            g1, g2 = nomes[i], nomes[j]
            c = vetores[g2] - vetores[g1]
            dif = float(c @ beta)
            se = float(np.sqrt(max(0, c @ cov @ c)))
            if not se > 0:
                raise ValueError('Não há erro residual estimável para comparar tratamentos.')
            q = abs(dif) / (se / np.sqrt(2))
            crit = float(stats.studentized_range.ppf(1 - alfa, span, gl))
            p = float(stats.studentized_range.sf(q, span, gl))
            # dentro de uma amplitude já declarada igual?
            protegido = any(not pares[(i2, j2)]['significativo']
                            for (i2, j2) in pares if i2 <= i and j2 >= j and (i2, j2) != (i, j))
            sig = bool(q > crit) and not protegido
            pares[(i, j)] = {'g1': g1, 'g2': g2, 'diferenca': dif, 'ep_diferenca': se,
                             'amplitude': span, 'q': float(q), 'q_critico': crit,
                             'dms': float(crit * se / np.sqrt(2)),
                             'p': p, 'significativo': sig,
                             'parado_pela_amplitude_maior': bool(protegido and q > crit)}
    detalhes = sorted(pares.values(), key=lambda d: (d['g1'], d['g2']))
    difere = {frozenset((d['g1'], d['g2'])) for d in detalhes if d['significativo']}
    ordem = _ordenar_por_media(medias, maior_melhor)
    cov_ = base.get('ajustadas_covariavel')
    metodo = 'SNK (Student-Newman-Keuls)'
    if cov_:
        metodo += ' — médias ajustadas pela covariável'
    elif not base.get('balanceado'):
        metodo += ' — médias ajustadas, erro de cada par'
    return {'metodo': metodo, 'alfa': alfa, 'medias': medias,
            'erros_padrao': base.get('erros_padrao'), 'ajustadas': True,
            'ajustadas_covariavel': cov_, 'balanceado': base.get('balanceado'),
            'letras': compact_letters(ordem, difere), 'ordem': ordem,
            'comparacoes': detalhes, 'df_erro': gl, 'mse': qme}


# --------------------------------------------------------------------------- #
# Tukey HSD
# --------------------------------------------------------------------------- #
def tukey(valores, grupos, alfa=0.05, maior_melhor=True):
    """
    valores : array 1d de todas as observações
    grupos  : array 1d (mesmo tamanho) com o rótulo do tratamento de cada obs
    """
    valores = np.asarray(valores, float)
    grupos = np.asarray([str(g) for g in grupos])
    m = ~np.isnan(valores)
    valores, grupos = valores[m], grupos[m]

    res = pairwise_tukeyhsd(valores, grupos, alpha=alfa)
    nomes = list(res.groupsunique)
    difere = set()
    detalhes = []
    for i, rej in enumerate(res.reject):
        g1 = str(res._results_table.data[i + 1][0])
        g2 = str(res._results_table.data[i + 1][1])
        diff = float(res.meandiffs[i])
        p = float(res.pvalues[i])
        detalhes.append({"g1": g1, "g2": g2, "diferenca": diff, "p": p,
                         "significativo": bool(rej)})
        if rej:
            difere.add(frozenset({g1, g2}))

    medias = {g: float(np.mean(valores[grupos == g])) for g in nomes}
    ordem = _ordenar_por_media(medias, maior_melhor)
    letras = compact_letters(ordem, difere)
    return {"metodo": "Tukey HSD", "alfa": alfa, "medias": medias,
            "letras": letras, "comparacoes": detalhes, "ordem": ordem}


# --------------------------------------------------------------------------- #
# Scott-Knott
# --------------------------------------------------------------------------- #
def _b0_max(med_ordenadas):
    """Melhor partição em dois grupos -> maior soma de quadrados entre grupos."""
    k = len(med_ordenadas)
    total = np.sum(med_ordenadas)
    melhor_b0, melhor_i = -np.inf, None
    for i in range(1, k):
        t1 = np.sum(med_ordenadas[:i]); t2 = total - t1
        b0 = (t1 ** 2) / i + (t2 ** 2) / (k - i) - (total ** 2) / k
        if b0 > melhor_b0:
            melhor_b0, melhor_i = b0, i
    return melhor_b0, melhor_i


def scott_knott(medias, reps, mse, df_erro, alfa=0.05, maior_melhor=True):
    """
    medias  : dict tratamento -> média
    reps    : repetições por tratamento (escalar; usa média se desbalanceado)
    mse     : quadrado médio do erro (QME) da ANOVA
    df_erro : graus de liberdade do erro
    """
    # r entra como QME/r, a variância de UMA média. Com repetições desiguais
    # (parcela perdida, que é rotina em campo) a média que preserva essa
    # variância é a HARMÔNICA, não a aritmética.
    #
    # A aritmética superestima r, subestima QME/r, infla λ e o teste passa a
    # partir grupos que o dado não sustenta. Varredura de 4.000 cenários
    # desbalanceados: 75 casos separando MAIS que o correto, 0 separando menos —
    # o erro é sempre na direção de declarar diferença inexistente, que num
    # relatório de registro é afirmar eficácia que não se provou.
    if isinstance(reps, dict):
        vals_r = [float(v) for v in reps.values() if float(v) > 0]
        r = (len(vals_r) / sum(1.0 / v for v in vals_r)) if vals_r else 1.0
    else:
        r = float(reps)
    itens = sorted(medias.items(), key=lambda kv: kv[1])  # crescente
    nomes = [t for t, _ in itens]
    vals = np.array([v for _, v in itens], float)
    k = len(vals)

    # sigma0^2 = [ Σ(ȳ_i - ȳ)^2 + ν·(QME/r) ] / (k + ν), recalculado em CADA
    # subgrupo, com as médias e o k do subgrupo (Scott & Knott 1974; SISVAR,
    # ExpDes.pt, pacote ScottKnott). Calculado uma vez só, com todas as médias,
    # ficava inflado pela distância entre os grupos de cima: os subgrupos quase
    # não se dividiam e tratamentos diferentes saíam com a mesma letra.
    var_media = mse / r
    fator = np.pi / (2 * (np.pi - 2))

    grupos = []  # lista de listas de índices (em 'nomes')

    def dividir(idxs):
        sub = vals[idxs]
        if len(sub) == 1:
            grupos.append(idxs); return
        b0, i = _b0_max(sub)
        sigma0 = (np.sum((sub - sub.mean()) ** 2) + df_erro * var_media) / (len(sub) + df_erro)
        lam = fator * (b0 / sigma0) if sigma0 > 0 else 0.0
        gl = len(sub) / (np.pi - 2)
        crit = stats.chi2.ppf(1 - alfa, gl)
        if lam > crit:  # diferença significativa -> divide
            dividir(idxs[:i]); dividir(idxs[i:])
        else:
            grupos.append(idxs)

    dividir(list(range(k)))

    # 'a' para o grupo do MELHOR tratamento — o lado depende da variável
    grupos.sort(key=lambda g: (-1 if maior_melhor else 1) * np.mean([vals[j] for j in g]))
    abc = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    letras = {}
    for j, g in enumerate(grupos):
        L = abc[j] if j < 52 else f"({j+1})"
        for idx in g:
            letras[nomes[idx]] = L

    medias_ord = {t: float(medias[t]) for t in
                  sorted(medias, key=lambda t: medias[t], reverse=bool(maior_melhor))}
    return {"metodo": "Scott-Knott", "alfa": alfa, "medias": medias_ord,
            "letras": letras, "n_grupos": len(grupos),
            "ordem": list(medias_ord.keys())}


# --------------------------------------------------------------------------- #
# Dunn (não-paramétrico)
# --------------------------------------------------------------------------- #
def dunn(valores, grupos, alfa=0.05, ajuste="holm", maior_melhor=True):
    """Teste de Dunn com correção de múltiplas comparações (Holm por padrão)."""
    valores = np.asarray(valores, float)
    grupos = np.asarray([str(g) for g in grupos])
    m = ~np.isnan(valores)
    valores, grupos = valores[m], grupos[m]

    nomes = sorted(set(grupos))
    N = len(valores)
    ranks = stats.rankdata(valores)
    # correção de empates
    _, counts = np.unique(valores, return_counts=True)
    tie = np.sum(counts ** 3 - counts)
    sigma2 = (N * (N + 1) / 12.0) - tie / (12.0 * (N - 1))

    rbar, ni = {}, {}
    for g in nomes:
        sel = grupos == g
        rbar[g] = ranks[sel].mean()
        ni[g] = int(np.sum(sel))

    pares, pvals = [], []
    for a in range(len(nomes)):
        for b in range(a + 1, len(nomes)):
            ga, gb = nomes[a], nomes[b]
            se = np.sqrt(sigma2 * (1.0 / ni[ga] + 1.0 / ni[gb]))
            z = (rbar[ga] - rbar[gb]) / se if se > 0 else 0.0
            p = 2 * (1 - stats.norm.cdf(abs(z)))
            pares.append((ga, gb)); pvals.append(p)

    # ajuste de múltiplas comparações
    pvals_aj = _ajuste_p(pvals, ajuste)
    difere, detalhes = set(), []
    for (ga, gb), p, paj in zip(pares, pvals, pvals_aj):
        sig = paj < alfa
        detalhes.append({"g1": ga, "g2": gb, "p": float(p), "p_ajustado": float(paj),
                         "significativo": bool(sig)})
        if sig:
            difere.add(frozenset({ga, gb}))

    medianas = {g: float(np.median(valores[grupos == g])) for g in nomes}
    ordem = [t for t, _ in sorted(medianas.items(), key=lambda kv: kv[1], reverse=bool(maior_melhor))]
    letras = compact_letters(ordem, difere)
    return {"metodo": f"Dunn ({ajuste})", "alfa": alfa, "medianas": medianas,
            "letras": letras, "comparacoes": detalhes, "ordem": ordem}


def _ajuste_p(pvals, metodo):
    p = np.asarray(pvals, float)
    n = len(p)
    if metodo == "bonferroni":
        return np.minimum(p * n, 1.0)
    # Holm
    ordem = np.argsort(p)
    aj = np.empty(n)
    corr_max = 0.0
    for rank, idx in enumerate(ordem):
        val = (n - rank) * p[idx]
        corr_max = max(corr_max, val)
        aj[idx] = min(corr_max, 1.0)
    return aj
