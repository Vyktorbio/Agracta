# Insetos, mortalidade x de n e DIC: Tukey no dado transformado, com o tratamento
# que não varia fora do erro (escolha do Victor, 26/12/2026; lista da estatística,
# itens 1, 2, 3 e 5). Valores de referência calculados no R.
import warnings
warnings.filterwarnings("ignore")
import numpy as np
from bioengine.decide import analisar


def rodar(grupos, tipo, bloco=False, n=None, **op):
    d = {'t': [], 'b': [], 'y': [], 'n': []}
    for k, vs in grupos.items():
        for i, v in enumerate(vs):
            d['t'].append(k); d['b'].append('B%d' % (i+1)); d['y'].append(v); d['n'].append(n)
    papeis = {'resposta': 'y', 'fatores': ['t']}
    if bloco: papeis['bloco'] = 'b'
    if n: papeis['n_total'] = 'n'
    return analisar(d, papeis, {'alfa': .05, 'tipo_resposta': tipo, 'maior_melhor': False, **op})


def difere(r, a, b, chave='tukey'):
    L = r['comparacao_medias'][chave]['letras']
    return not set(L[a]) & set(L[b])


# 1. produto que zera a praga não recebe a letra da testemunha
r = rodar({'T1': [52, 47, 61, 55], 'T2': [0]*4, 'T3': [12, 15, 9, 11], 'T4': [30, 26, 33, 28]}, 'contagem', True)
assert r['ok'] and r['analise']['fora_do_erro'] == ['T2'] and r['analise']['transformacao'] == '√(x + 0,5)'
assert r['comparacao_medias']['tukey']['letras'] == {'T2': 'a', 'T3': 'b', 'T4': 'c', 'T1': 'd'}, r['comparacao_medias']
# QM do erro = resíduo do DBC só com T1, T3 e T4, na escala √(x + 0,5)
x = np.sqrt(np.array([[52, 47, 61, 55], [12, 15, 9, 11], [30, 26, 33, 28]]) + .5)
res = x - x.mean(1, keepdims=True) - x.mean(0) + x.mean()
assert abs(r['analise']['mse'] - (res**2).sum()/6) < 1e-10 and r['analise']['df_erro'] == 6
assert any('T2: mesma nota' in a for a in r['avisos'])
# só a testemunha varia: diferença clara, sem erro inventado
r = rodar({'T1': [52, 47, 61, 55], 'T2': [0]*4, 'T3': [0]*4}, 'contagem', True)
assert difere(r, 'T1', 'T2') and not difere(r, 'T2', 'T3') and r['analise']['df_erro'] == 3
# mortalidade: 100% em todas as repetições difere da testemunha
r = rodar({'T1': [1, 0, 2, 1], 'T2': [20]*4, 'T3': [12, 14, 11, 15]}, 'binomial', False, 20)
assert r['ok'] and difere(r, 'T1', 'T2') and difere(r, 'T1', 'T3') and r['analise']['fora_do_erro'] == ['T2']
assert r['comparacao_medias']['tukey']['medias_exibicao']['T2'] == 100

# 3. DIC com 2 repetições (R: só T2 × T4 não difere, p = 0,082)
r = rodar({'T1': [80, 84], 'T2': [12, 10], 'T3': [41, 45], 'T4': [3, 4], 'T5': [60, 57]}, 'proporcao')
assert r['comparacao_medias']['tukey']['letras'] == {'T4': 'a', 'T2': 'a', 'T3': 'b', 'T5': 'c', 'T1': 'd'}
p24 = next(c['p'] for c in r['comparacao_medias']['tukey']['comparacoes'] if (c['g1'], c['g2']) == ('T2', 'T4'))
assert abs(p24 - 8.199065e-02) < 1e-5
assert r['analise']['homogeneidade']['homogenea'] is None and 'não é testável' in r['decisao']

# 5. DIC com produto que zera a doença
r = rodar({'T1': [60, 72, 55, 80], 'T2': [0]*4, 'T3': [0]*4, 'T4': [5, 8, 2, 10]}, 'proporcao')
assert difere(r, 'T1', 'T4') and 'dunn' not in r['comparacao_medias'] and r['analise']['kruskal'] is None

# o teste escolhido no protocolo vale também em contagem e x de n (item 15)
for pt in ('snk', 'scott_knott'):
    r = rodar({'T1': [52, 47, 61, 55], 'T2': [2, 1, 0, 3], 'T3': [12, 15, 9, 11]}, 'contagem', True, posteste=pt)
    assert r['comparacao_medias'][pt]['escolhido'], (pt, r)
# Dunnett contra a testemunha usa o mesmo erro
r = rodar({'T1': [52, 47, 61, 55], 'T2': [0]*4, 'T3': [12, 15, 9, 11]}, 'contagem', True, comparacao='controle', controle='T1')
assert r['ok'] and all(c['significativo'] for c in r['comparacao_medias']['controle']['comparacoes'])
# DBC em % continua como era: o tratamento zerado segue no erro
r = rodar({'T1': [60, 72, 55, 80], 'T2': [0]*4, 'T3': [5, 8, 2, 10]}, 'proporcao', True)
assert r['analise']['fora_do_erro'] == [] and r['analise']['df_erro'] == 6

# 2. insetos sem efeito nenhum: perto de 5%, não 21 a 38%
g, falsos, N = np.random.default_rng(20261226), 0, 150
for _ in range(N):
    m = 10*np.exp(g.normal(0, .15, 4))
    r = rodar({'T%d' % i: [int(v) for v in g.negative_binomial(3, 3/(3+m))] for i in range(6)}, 'contagem', True)
    falsos += len({frozenset(v) for v in r['comparacao_medias']['tukey']['letras'].values()}) > 1 and any(
        c['significativo'] for c in r['comparacao_medias']['tukey']['comparacoes'])
assert falsos/N < .12, falsos/N
print(f'ok — Tukey em contagem, x de n e DIC; insetos sem efeito: {falsos} de {N} com letras diferentes')
