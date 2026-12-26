"""
Parcelas subdivididas em blocos casualizados (split-plot em DBC).

Fator A na parcela principal, sorteado dentro de cada bloco; fator B na
subparcela, sorteado dentro de cada parcela principal. Por isso há DOIS erros:

  Erro (a) = bloco × A   -> testa bloco e A          (gl (r-1)(a-1))
  Erro (b) = resíduo     -> testa B e A × B          (gl a(r-1)(b-1))

Testar A contra o resíduo (como num fatorial comum) dá F inflado e letras a
mais; é o erro mais comum ao analisar esse ensaio. Médias e desdobramentos
seguem Banzatto & Kronka (2013) e o ExpDes.pt (split2.rbd):

  médias de A        : QM(a), gl(a), n = r·b
  médias de B        : QM(b), gl(b), n = r·a
  B dentro de cada A : QM(b), gl(b), n = r
  A dentro de cada B : QM combinado = [QM(a) + (b-1)·QM(b)]/b, gl de
                       Satterthwaite, n = r

Só dados completos e equilibrados: com parcela perdida o desdobramento exige
modelo misto, e preferimos recusar a dar número errado.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import statsmodels.formula.api as smf
from scipy import stats

from . import anova as anova_mod
from . import diagnostics as diag
from . import posthoc


def _montar(resp, fatores_vals, bloco):
    if len(fatores_vals) != 2:
        raise ValueError('A parcela subdividida precisa de dois fatores: o da parcela principal e o da subparcela.')
    df = pd.DataFrame({
        'y': np.asarray(resp, float),
        'A': [str(v) for v in fatores_vals[0]],
        'B': [str(v) for v in fatores_vals[1]],
        'bloco': [str(v) for v in bloco],
    })
    if np.any(np.isinf(df['y'])):
        raise ValueError('A resposta contém valor infinito. Confira a entrada.')
    return df


def _conferir(df):
    a, b, r = df['A'].nunique(), df['B'].nunique(), df['bloco'].nunique()
    if a < 2 or b < 2:
        return 'Cada fator da parcela subdividida precisa de ao menos 2 níveis.'
    if r < 2:
        return 'A parcela subdividida precisa de ao menos 2 blocos.'
    cont = df.groupby(['bloco', 'A', 'B']).size()
    if len(cont) != a * b * r or int(cont.max()) != 1:
        return ('Cada bloco precisa ter cada combinação dos dois fatores uma única vez '
                f'({a}×{b} por bloco). Confira o sorteio e os rótulos de bloco.')
    if df['y'].isna().any():
        n = int(df['y'].isna().sum())
        return (f'Há {n} parcela(s) sem valor. Com parcela perdida a parcela subdividida '
                'não é analisada aqui; o desdobramento exigiria modelo misto.')
    return None


def _somas(df):
    """Somas de quadrados do split-plot equilibrado, pelas fórmulas de totais."""
    y = df['y'].to_numpy(float)
    a, b, r = df['A'].nunique(), df['B'].nunique(), df['bloco'].nunique()
    N = len(y)
    C = y.sum() ** 2 / N
    t = lambda chaves, n: float((df.groupby(chaves)['y'].sum() ** 2).sum() / n)
    sq_tot = float((y ** 2).sum() - C)
    sq_bl = t(['bloco'], a * b) - C
    sq_a = t(['A'], r * b) - C
    sq_parc = t(['bloco', 'A'], b) - C
    sq_ea = sq_parc - sq_bl - sq_a
    sq_b = t(['B'], r * a) - C
    sq_ab = t(['A', 'B'], r) - C - sq_a - sq_b
    sq_eb = sq_tot - sq_parc - sq_b - sq_ab
    gl = dict(bloco=r - 1, A=a - 1, ea=(r - 1) * (a - 1), B=b - 1, AB=(a - 1) * (b - 1),
              eb=a * (r - 1) * (b - 1), total=N - 1)
    sq = dict(bloco=sq_bl, A=sq_a, ea=sq_ea, B=sq_b, AB=sq_ab, eb=sq_eb, total=sq_tot)
    return sq, gl, (a, b, r)


def _residuos(df):
    m = smf.ols('y ~ C(bloco) + C(A) + C(bloco):C(A) + C(B) + C(A):C(B)', data=df).fit()
    return m.resid.to_numpy(float)


def _pressupostos(df):
    norm = diag.normalidade(_residuos(df))
    grupos = [g['y'].to_numpy(float) for _, g in df.groupby(['A', 'B'])]
    homog = diag.homogeneidade(grupos)
    return norm, homog, grupos


def tabela(sq, gl):
    qm = {k: sq[k] / gl[k] for k in sq if gl[k] > 0}

    def linha(fonte, k, erro=None):
        F = p = None
        if erro is not None and qm.get(erro, 0) > 0:
            F = qm[k] / qm[erro]
            p = float(stats.f.sf(F, gl[k], gl[erro]))
        return {'fonte': fonte, 'gl': float(gl[k]), 'sq': float(sq[k]), 'qm': float(qm[k]),
                'F': None if F is None else float(F), 'p': p,
                'testado_contra': {'ea': 'Erro a', 'eb': 'Erro b'}.get(erro)}

    return [linha('bloco', 'bloco', 'ea'), linha('F1', 'A', 'ea'), linha('Erro a', 'ea'),
            linha('F2', 'B', 'eb'), linha('F1:F2', 'AB', 'eb'), linha('Erro b', 'eb')], qm


def satterthwaite(qm_a, gl_a, qm_b, gl_b, b):
    """QM combinado e gl de Satterthwaite para comparar A dentro de cada B."""
    num = qm_a + (b - 1) * qm_b
    gl = num ** 2 / (qm_a ** 2 / gl_a + ((b - 1) * qm_b) ** 2 / gl_b)
    return num / b, float(gl)


def comparar(medias, mse, gl, n, alfa, maior_melhor, posteste='tukey'):
    """Tukey, SNK ou Scott-Knott de médias equilibradas com o erro indicado."""
    nomes = sorted(medias)
    k = len(nomes)
    ep = float(np.sqrt(mse / n))
    ordem = posthoc._ordenar_por_media(medias, maior_melhor)
    if posteste == 'scott_knott':
        sk = posthoc.scott_knott(medias, n, mse, gl, alfa, maior_melhor)
        sk.update(mse=float(mse), df_erro=float(gl), n=int(n), ep_media=ep)
        return sk
    if posteste == 'snk':
        # amplitude do par (quantas médias ele abrange) no lugar de k, parando
        # dentro de amplitude já declarada igual: a mesma regra de posthoc.snk_modelo
        cresc = sorted(nomes, key=lambda t: medias[t])
        iguais, difere, detalhes = [], set(), []
        for span in range(k, 1, -1):
            for i in range(0, k - span + 1):
                j = i + span - 1
                d = medias[cresc[j]] - medias[cresc[i]]
                p = float(stats.studentized_range.sf(abs(d) / ep, span, gl))
                sig = p < alfa and not any(i2 <= i and j2 >= j for i2, j2 in iguais)
                if sig:
                    difere.add(frozenset((cresc[i], cresc[j])))
                else:
                    iguais.append((i, j))
                detalhes.append({'g1': cresc[i], 'g2': cresc[j], 'diferenca': float(d), 'p': p,
                                 'amplitude': span, 'significativo': bool(sig)})
        return {'metodo': 'SNK (Student-Newman-Keuls)', 'alfa': alfa, 'medias': medias, 'ordem': ordem,
                'letras': posthoc.compact_letters(ordem, difere), 'comparacoes': detalhes,
                'mse': float(mse), 'df_erro': float(gl), 'n': int(n), 'ep_media': ep}
    crit = float(stats.studentized_range.ppf(1 - alfa, k, gl))
    difere, detalhes = set(), []
    for i, g1 in enumerate(nomes):
        for g2 in nomes[i + 1:]:
            d = medias[g2] - medias[g1]
            p = float(stats.studentized_range.sf(abs(d) / ep, k, gl))
            detalhes.append({'g1': g1, 'g2': g2, 'diferenca': float(d), 'p': p,
                             'significativo': bool(p < alfa)})
            if p < alfa:
                difere.add(frozenset((g1, g2)))
    return {'metodo': 'Tukey HSD', 'alfa': alfa, 'medias': medias, 'ordem': ordem,
            'letras': posthoc.compact_letters(ordem, difere), 'comparacoes': detalhes,
            'mse': float(mse), 'df_erro': float(gl), 'n': int(n), 'ep_media': ep,
            'dms': float(crit * ep)}


def analisar(resp, fatores_vals, bloco, alfa=0.05, maior_melhor=True, posteste='tukey',
             tipo_resposta='continua', escala_proporcao=None, transformar_auto=True):
    df = _montar(resp, fatores_vals, bloco)
    erro = _conferir(df)
    if erro:
        return {'ok': False, 'erro': erro}
    norm, homog, grupos = _pressupostos(df)
    pressupostos_ok = bool(norm.get('normal')) and bool(homog.get('homogenea'))
    df_modelo, transformacao, usada = df, None, 'original'
    if not pressupostos_ok and transformar_auto:
        def _score(n_, h_):
            return (int(bool(n_.get('normal'))) + int(bool(h_.get('homogenea'))), float(n_.get('p') or 0.0))
        base, melhor = _score(norm, homog), None
        for nome_t, ft, _inv in diag.candidatos_transformacao(grupos, tipo_resposta, escala_proporcao):
            try:
                d2 = df.copy()
                d2['y'] = ft(d2['y'].to_numpy(float))
                if not np.all(np.isfinite(d2['y'])):
                    continue
                n2, h2, _ = _pressupostos(d2)
                sc = _score(n2, h2)
                if sc > base and (melhor is None or sc > melhor[0]):
                    melhor = (sc, nome_t, d2, n2, h2)
            except Exception:
                continue
        if melhor is not None:
            _, transformacao, df_modelo, norm, homog = melhor
            usada = transformacao
            pressupostos_ok = bool(norm.get('normal')) and bool(homog.get('homogenea'))

    sq, gl, (a, b, r) = _somas(df_modelo)
    linhas, qm = tabela(sq, gl)
    y_m = df_modelo['y']
    if any(anova_mod.sem_residuo(qm.get(e, 0) * gl.get(e, 0), y_m) for e in ('ea', 'eb')):
        return {'ok': False, 'erro': 'Sem variação em um dos erros (a ou b). Não há base para teste F ou letras.'}
    media = float(df['y'].mean())
    cv = (lambda q: 100.0 * np.sqrt(q) / media if usada == 'original' and media > 0 else None)
    p_ab = next(l['p'] for l in linhas if l['fonte'] == 'F1:F2')
    interacao = bool(p_ab is not None and p_ab < alfa)

    m_teste = df_modelo  # médias na escala da análise
    medA = {k: float(v) for k, v in m_teste.groupby('A')['y'].mean().items()}
    medB = {k: float(v) for k, v in m_teste.groupby('B')['y'].mean().items()}
    medAB = m_teste.groupby(['A', 'B'])['y'].mean()
    exibA = {k: float(v) for k, v in df.groupby('A')['y'].mean().items()}
    exibB = {k: float(v) for k, v in df.groupby('B')['y'].mean().items()}
    exibAB = df.groupby(['A', 'B'])['y'].mean()

    efA = comparar(medA, qm['ea'], gl['ea'], r * b, alfa, maior_melhor, posteste)
    efB = comparar(medB, qm['eb'], gl['eb'], r * a, alfa, maior_melhor, posteste)
    efA['medias_exibicao'], efB['medias_exibicao'] = exibA, exibB
    qmc, glc = satterthwaite(qm['ea'], gl['ea'], qm['eb'], gl['eb'], b)
    b_em_a = {ai: comparar({bj: float(medAB[(ai, bj)]) for bj in medB}, qm['eb'], gl['eb'], r,
                           alfa, maior_melhor, posteste) for ai in medA}
    a_em_b = {bj: comparar({ai: float(medAB[(ai, bj)]) for ai in medA}, qmc, glc, r,
                           alfa, maior_melhor, posteste) for bj in medB}

    # Quadro de dupla entrada: minúscula compara B na mesma parcela principal;
    # MAIÚSCULA compara A no mesmo nível de B. Sem interação, as letras ficam
    # nos efeitos principais e as células vão sem letra.
    celulas, medias_comb, exib_comb, letras_comb = [], {}, {}, {}
    for ai in sorted(medA):
        for bj in sorted(medB):
            nome = f'{ai} × {bj}'
            lb = b_em_a[ai]['letras'].get(bj, '') if interacao else ''
            la = a_em_b[bj]['letras'].get(ai, '').upper() if interacao else ''
            medias_comb[nome] = float(medAB[(ai, bj)])
            exib_comb[nome] = float(exibAB[(ai, bj)])
            letras_comb[nome] = (lb + ' ' + la).strip()
            celulas.append({'a': ai, 'b': bj, 'tratamento': nome, 'media': exib_comb[nome],
                            'letra_b_dentro_a': lb, 'letra_a_dentro_b': la})
    ordem_comb = posthoc._ordenar_por_media(medias_comb, maior_melhor)

    nota = ('Interação significativa: as letras minúsculas comparam os níveis da subparcela dentro de '
            'cada parcela principal (erro b); as MAIÚSCULAS comparam os níveis da parcela principal '
            'dentro de cada nível da subparcela (erro combinado, gl de Satterthwaite).'
            if interacao else
            'Interação não significativa: compare os efeitos principais. A parcela principal usa o '
            'erro a; a subparcela, o erro b.')
    nome_pt = {'scott_knott': 'Scott-Knott', 'snk': 'SNK (Student-Newman-Keuls)'}.get(posteste, 'Tukey HSD')
    plano = {
        'metodo': nome_pt + ' — parcelas subdivididas', 'alfa': alfa, 'balanceado': True,
        'ajustadas': False, 'medias': medias_comb, 'medias_exibicao': exib_comb,
        'letras': letras_comb, 'ordem': ordem_comb, 'escala_teste': usada,
        'df_erro': float(gl['eb']), 'mse': float(qm['eb']), 'nota': nota,
        'subdividida': True,
    }
    detalhe = {
        'interacao_significativa': interacao, 'p_interacao': p_ab, 'nota': nota,
        'efeito_parcela': efA, 'efeito_subparcela': efB,
        'subparcela_dentro_parcela': b_em_a, 'parcela_dentro_subparcela': a_em_b,
        'erro_combinado': {'qm': float(qmc), 'gl': glc},
        'celulas': celulas, 'escala_teste': usada,
    }
    analise = {
        'tipo_analise': 'ANOVA em parcelas subdivididas (DBC)',
        'delineamento': 'subdividida',
        'transformacao': transformacao, 'escala_usada': usada,
        'normalidade': norm, 'homogeneidade': homog, 'pressupostos_ok': pressupostos_ok,
        'tabela_anova': linhas,
        'cv_percent': cv(qm['eb']),
        'cv_a_percent': cv(qm['ea']), 'cv_b_percent': cv(qm['eb']),
        'mse': float(qm['eb']), 'df_erro': float(gl['eb']),
        'mse_a': float(qm['ea']), 'df_erro_a': float(gl['ea']),
        'n_observacoes': int(len(df)), 'kruskal': None,
        'niveis': {'parcela': sorted(medA), 'subparcela': sorted(medB), 'blocos': int(r)},
        'fatores_significativos': {
            'F1': {'p': linhas[1]['p'], 'significativo': bool(linhas[1]['p'] < alfa)},
            'F2': {'p': linhas[3]['p'], 'significativo': bool(linhas[3]['p'] < alfa)},
        },
    }
    return {'ok': True, 'analise': analise, 'plano': plano, 'detalhe': detalhe}


def _renomear(relatorio, fatores_vals, rotulos):
    """Troca 'A × B' pelo rótulo do tratamento quando cada combinação tem um só."""
    if rotulos is None:
        return
    mapa = {}
    for a, b, r in zip(fatores_vals[0], fatores_vals[1], rotulos):
        r = '' if r is None else str(r).strip()
        if not r or r.lower() == 'nan':
            return
        k = f'{a} × {b}'
        if mapa.get(k, r) != r:
            return
        mapa[k] = r
    if len(set(mapa.values())) != len(mapa):
        return
    novo = lambda k: mapa.get(k, k)
    for cm in relatorio.get('comparacao_medias', {}).values():
        for campo in ('medias', 'medias_exibicao', 'letras'):
            if isinstance(cm.get(campo), dict):
                cm[campo] = {novo(k): v for k, v in cm[campo].items()}
        if isinstance(cm.get('ordem'), list):
            cm['ordem'] = [novo(k) for k in cm['ordem']]
        for c in cm.get('celulas') or []:
            c['tratamento'] = novo(c.get('tratamento'))
    for d in relatorio.get('descritiva') or []:
        if isinstance(d, dict) and 'tratamento' in d:
            d['tratamento'] = novo(d['tratamento'])


def rodar(relatorio, valores, fatores_cols, fatores_vals, bloco, tipo, alfa, opcoes, avisos,
          rotulos=None):
    """Ponte com decide.analisar: preenche analise, decisao e comparacao_medias."""
    from .decide import _posteste
    posteste = _posteste(opcoes)
    if opcoes.get('comparacao') in ('controle', 'equivalencia', 'nao_inferioridade'):
        return {'ok': False, 'erro': 'Na parcela subdividida a comparação é entre todos os níveis '
                                     '(Tukey ou Scott-Knott). Comparação só com a testemunha e '
                                     'equivalência ainda não estão disponíveis neste delineamento.'}
    res = analisar(valores, fatores_vals, bloco, alfa=alfa,
                   maior_melhor=bool(opcoes.get('maior_melhor', True)), posteste=posteste,
                   tipo_resposta=tipo, escala_proporcao=opcoes.get('escala_proporcao'),
                   transformar_auto=bool(opcoes.get('transformar_auto', True)))
    if not res.get('ok'):
        relatorio['ok'] = False
        relatorio['erro'] = res['erro']
        return relatorio
    a = res['analise']
    a['fatores_nomes'] = {'F1': str(fatores_cols[0]), 'F2': str(fatores_cols[1])}
    dec = ('Parcelas subdivididas em blocos: ' + str(fatores_cols[0]) + ' na parcela principal, '
           + str(fatores_cols[1]) + ' na subparcela. A parcela principal é testada contra o erro a '
           '(bloco × parcela) e a subparcela e a interação contra o erro b. ')
    if a['transformacao']:
        dec += ('Pressupostos violados na escala original → aplicada transformação '
                + a['transformacao'] + '; testes na escala transformada, médias exibidas na original. ')
    dec += 'Pressupostos atendidos.' if a['pressupostos_ok'] else 'Pressupostos não confirmados; interprete com cautela.'
    relatorio['decisao'] = dec
    relatorio['analise'] = a
    relatorio['posteste'] = posteste
    relatorio['comparacao_medias'] = {posteste: res['plano'], 'subdividida': res['detalhe']}
    _renomear(relatorio, fatores_vals, rotulos)
    return relatorio
