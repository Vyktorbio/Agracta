"""Análise conjunta (vendor/conjunta-core.js + modulos/analise-conjunta.js) no motor.

A tela junta os ensaios do mesmo protocolo e manda a tabela com as colunas que a
estatística monta (tratamento, bloco, a variável e local). Aqui a mesma forma
entra no motor e se confere:

  1. O bloco vem numerado 1..4 em TODOS os locais. O motor tem de aninhar o
     bloco no local: o resultado é idêntico ao de blocos com nome único
     ("Iracemápolis-1"...). Sem isso, o bloco 1 de um local e o bloco 1 do
     outro seriam o mesmo bloco, e o erro ficaria errado.
  2. Saem a interação tratamento × local e as médias de cada local, com os
     nomes dos locais como chegaram.
  3. Porcentagem (tipo proporcao) passa pelo modelo misto gaussiano;
     contagem é recusada com o motivo.
"""
import numpy as np
from bioengine import analisar

rng = np.random.default_rng(193)
locais = ['Iracemápolis', 'Rio Verde', 'Cascavel', 'Jataí']
trats = ['T1', 'T2', 'T3', 'T4']
efeito = {'T1': 0.0, 'T2': -12.0, 'T3': -8.0, 'T4': -15.0}
linhas = []
for li, lc in enumerate(locais):
    base = 40 + 6 * li
    for b in range(1, 5):
        eb = rng.normal(0, 1.2)
        for t in trats:
            inter = rng.normal(0, 1.5)
            linhas.append({'tratamento': t, 'bloco': str(b), 'local': lc,
                           'Severidade (%)': round(base + efeito[t] + eb + inter + rng.normal(0, 1.0), 2)})

def tabela(campo_bloco=None):
    d = {k: [r[k] for r in linhas] for k in ('tratamento', 'bloco', 'local', 'Severidade (%)')}
    if campo_bloco:
        d['bloco'] = [r['local'] + '-' + r['bloco'] for r in linhas]
    return d

pap = {'resposta': 'Severidade (%)', 'fatores': ['tratamento'], 'bloco': 'bloco', 'local': 'local', 'tipo_resposta': 'proporcao'}
op = {'modelo': 'misto', 'comparacao': 'todos', 'controle': 'T1', 'maior_melhor': False}

r = analisar(tabela(), pap, op)
assert r['ok'], r
a = r['analise']
it = a['interacao_local']
print('  ok    modelo misto de vários locais roda com a tabela da análise conjunta')

# 1. bloco aninhado no local
r2 = analisar(tabela(campo_bloco=True), pap, op)
assert r2['ok'], r2
vc1, vc2 = a['componentes_variancia'], r2['analise']['componentes_variancia']
for k in vc1:
    assert abs(vc1[k] - vc2[k]) <= 1e-6 * max(1.0, abs(vc2[k])), (k, vc1, vc2)
m1 = r['comparacao_medias']['misto']['medias']; m2 = r2['comparacao_medias']['misto']['medias']
assert all(abs(m1[t] - m2[t]) < 1e-8 for t in trats), (m1, m2)
print('  ok    bloco 1..4 em cada local = bloco com nome único: o motor aninha o bloco no local')

# 2. interação e médias de cada local
assert it['n_locais'] == 4 and sorted(it['locais']) == sorted(locais), it
assert set(it['medias_por_local']['T2'].keys()) == set(locais), it['medias_por_local']
for lc in locais:
    esperado = np.mean([x['Severidade (%)'] for x in linhas if x['local'] == lc and x['tratamento'] == 'T2'])
    assert abs(it['medias_por_local']['T2'][lc] - esperado) < 1e-9
assert 'p' in it and it['p'] is not None
print('  ok    interação tratamento × local e médias de cada local, com os nomes dos locais')

# 3. contagem recusada
pc = dict(pap, tipo_resposta='contagem')
rc = analisar(tabela(), pc, op)
assert not rc['ok'] and 'gaussiano' in rc['erro'], rc
print('  ok    contagem: recusada com o motivo')
print('motor_conjunta: tudo certo')
