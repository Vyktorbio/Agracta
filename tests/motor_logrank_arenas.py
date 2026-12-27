"""Log-rank com a variação entre arenas no erro, ordem natural das doses, letras
além da 26ª e mensagens da dose-resposta (lista da estatística, 40 e 41)."""
import warnings
import numpy as np, pandas as pd
from bioengine import tempo, decide, posthoc, doseresponse
warnings.filterwarnings('ignore')

def ok(c, m):
    assert c, m
    print('  ok   ', m)

def ensaio(rng, k=3, R=4, n=20, arena=0.0, efeito=0.0):
    L = []
    for g in range(k):
        for r in range(R):
            h = 1 - np.exp(-np.exp(np.log(.35) + rng.normal(0, arena) + (efeito if g == k - 1 else 0)))
            vivos = n
            L.append(('T%d' % (g + 1), str(r + 1), 0, n, n))
            for t in (24, 48, 72, 96):
                vivos -= rng.binomial(vivos, h)
                L.append(('T%d' % (g + 1), str(r + 1), t, n, vivos))
    return pd.DataFrame(L, columns=['Tratamento', 'Repeticao', 'Tempo', 'N_total', 'N_vivos'])

rng = np.random.default_rng(41)
S = 120
sem = [tempo._kaplan_meier(ensaio(rng, arena=.6))['logrank'] for _ in range(S)]
comum = np.mean([l['p_sem_arena'] < .05 for l in sem]); novo = np.mean([l['significativo'] for l in sem])
ok(comum > .25, 'com diferença entre arenas, o log-rank comum acusa tratamentos iguais (%.0f%%)' % (100 * comum))
ok(novo <= .10, 'com a arena no erro, o falso positivo fica perto de 5%% (%.1f%%)' % (100 * novo))
com = [tempo._kaplan_meier(ensaio(rng, efeito=1.0))['logrank'] for _ in range(40)]
ok(np.mean([l['significativo'] for l in com]) > .85, 'efeito de verdade continua detectado')
ok(all(l['por_arena'] and l['gl_erro'] == 9 and l['gl'] == 2 and l['dispersao_arenas'] >= 1 for l in com), 'F(2; 9) com 3 tratamentos e 4 arenas')
um = tempo._kaplan_meier(ensaio(rng, R=1))['logrank']
ok(um['por_arena'] is False and 'F' not in um and 0 <= um['p'] <= 1, 'uma arena por tratamento: log-rank comum, e diz que é')

d = decide._descritiva([1, 2, 3, 4, 5], ['100', '25', '50', 'Testemunha', '200'])
ok([x['tratamento'] for x in d] == ['Testemunha', '25', '50', '100', '200'], 'doses em ordem de número, testemunha primeiro')
d = decide._descritiva([1, 2, 3], ['T10', 'T2', 'T1'])
ok([x['tratamento'] for x in d] == ['T1', 'T2', 'T10'], 'T2 antes de T10')

nomes = ['t%02d' % i for i in range(30)]
L = posthoc.compact_letters(nomes, {frozenset((a, b)) for i, a in enumerate(nomes) for b in nomes[i + 1:]})
ok(L['t25'] == 'z' and L['t26'] == 'A' and L['t29'] == 'D', 'depois do z vem A')

def erro(y, n):
    try:
        doseresponse.analisar_dose_resposta([0, 10, 20, 40, 80], y, n)
    except ValueError as e:
        return str(e)
    return ''
n = [20] * 5
ok('Testemunha com 100%' in erro([20, 20, 20, 20, 20], n), 'testemunha toda morta: a causa é dita')
ok('Nenhuma resposta' in erro([0, 0, 0, 0, 0], n), 'nenhuma morte: a causa é dita')
ok('100% de resposta em todas as doses' in erro([0, 20, 20, 20, 20], n), 'todas mortas: a causa é dita')
ok(erro([0, 2, 8, 15, 19], n) == '', 'dose-resposta normal segue')
