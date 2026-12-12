# Escala de porcentagem (revisão de código, itens 19 e 34).
# 19: severidade em % com todas as leituras <= 1 virava proporção 0–1 e o
#     arcsen tratava 1% como 100%. A escala declarada (o Agracta manda 100 para
#     variável 'pct') vale; sem ela, deduz e AVISA quando o nome diz %.
# 34: severidade em % lida em inteiros (0, 5, 10, 25) virava contagem.
import warnings
warnings.filterwarnings("ignore")
import numpy as np
from bioengine import diagnostics as diag, detect
from bioengine.decide import analisar

baixos = [np.array([0.2, 0.3, 0.25]), np.array([0.5, 0.6, 0.55]), np.array([1.0, 0.9, 0.8])]

# sem escala declarada: deduz 0–1 (o comportamento de sempre)
nome, f, inv = diag.candidatos_transformacao(baixos, 'proporcao')[0]
assert '0–1' in nome, nome
# com a escala declarada em %, 1,0 é 1%, não 100%
nome, f, inv = diag.candidatos_transformacao(baixos, 'proporcao', 100)[0]
assert '0–100' in nome, nome
assert abs(f(np.array([1.0]))[0] - np.arcsin(np.sqrt(0.01))) < 1e-12
assert abs(inv(f(np.array([0.5])))[0] - 0.5) < 1e-12
n2, f2, _ = diag.sugerir_transformacao(baixos, 'proporcao', 100)
assert '0–100' in n2 and abs(f2(np.array([1.0]))[0] - np.arcsin(0.1)) < 1e-12
# fração declarada com valor > 1 não é proporção válida
assert diag.sugerir_transformacao([np.array([0.5, 2.0])], 'proporcao', 1)[0] is None

# 34: inteiros 0–100 com nome de porcentagem
r = detect.detectar_resposta([0, 5, 10, 25, 5, 10], nome='Severidade (%)')
assert r['tipo'] == 'proporcao' and r['escala'] == '0-100', r
# sem nome de %, inteiros continuam contagem
assert detect.detectar_resposta([0, 5, 10, 25, 5, 10], nome='Percevejos')['tipo'] == 'contagem'
# nome de medida contínua tem prioridade
assert detect.detectar_resposta([0, 5, 10, 25], nome='Altura sever cm')['tipo'] != 'proporcao'

# 19 no fluxo inteiro: aviso quando nada declara a escala
trat = ['A'] * 3 + ['B'] * 3 + ['C'] * 3
bloco = ['1', '2', '3'] * 3
sev = [0.2, 0.3, 0.25, 0.5, 0.6, 0.55, 1.0, 0.9, 0.8]
dados = {'Tratamento': trat, 'Bloco': bloco, 'Severidade (%)': sev}
papeis = {'resposta': 'Severidade (%)', 'fatores': ['Tratamento'], 'bloco': 'Bloco'}
rel = analisar(dados, papeis, {})
assert any('indica porcentagem' in a for a in rel.get('avisos', [])), rel.get('avisos')
rel = analisar(dados, papeis, {'escala_proporcao': 100})
assert not any('indica porcentagem' in a for a in rel.get('avisos', [])), rel.get('avisos')

print('Escala %: declarada vale (1% não vira 100%), aviso sem escala, inteiros com nome de % OK.')
