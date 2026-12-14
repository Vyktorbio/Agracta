"""Quadrado latino e parcelas subdivididas contra referências publicadas.

Referências (Montgomery, Design and Analysis of Experiments):
- DQL 5x5 do propelente de foguete (lotes nas linhas, operadores nas colunas):
  SQ trat 330, linhas 68, colunas 150, erro 128; F = 7,73.
- Subdividida da resistência do papel (3 dias = blocos, 3 polpas na parcela,
  4 temperaturas na subparcela): SQ blocos 77,55, polpa 128,39, erro a 36,28,
  temperatura 434,08, polpa x temperatura 75,17, erro b 71,50.
E, além dos números do livro, o mesmo cálculo refeito pelo statsmodels.
"""
import itertools
import numpy as np
import pandas as pd
import statsmodels.formula.api as smf
from statsmodels.stats.anova import anova_lm
from scipy.stats import studentized_range
from bioengine import analisar
from bioengine.anova import anova

def perto(a, b, tol=1e-6):
    assert abs(a - b) <= tol, (a, b)

def linha(tab, fonte):
    return next(r for r in tab if r['fonte'] == fonte)

# ------------------------------------------------------------ quadrado latino
Q = [["A24","B20","C19","D24","E24"],["B17","C24","D30","E27","A36"],
     ["C18","D38","E26","A27","B21"],["D26","E31","A26","B23","C22"],
     ["E22","A30","B20","C29","D31"]]
y=[];t=[];li=[];co=[]
for i, r in enumerate(Q):
    for j, c in enumerate(r):
        y.append(float(c[1:])); t.append(c[0]); li.append('L%d' % (i+1)); co.append('C%d' % (j+1))
dados = {'y': y, 't': t, 'l': li, 'c': co}
pap = {'resposta': 'y', 'fatores': ['t'], 'linha': 'l', 'coluna': 'c'}
op = {'tipo_resposta': 'continua', 'transformar_auto': False}
rel = analisar(dados, pap, op)
assert rel['ok'], rel
a = rel['analise']
assert a['delineamento'] == 'dql' and 'quadrado latino' in a['tipo_analise']
tab = a['tabela_anova']
perto(linha(tab,'F1')['sq'], 330); perto(linha(tab,'linha')['sq'], 68)
perto(linha(tab,'coluna')['sq'], 150); perto(linha(tab,'Residual')['sq'], 128)
assert linha(tab,'Residual')['gl'] == 12
perto(linha(tab,'F1')['F'], 82.5/(128/12))
df = pd.DataFrame(dados)
ref = anova_lm(smf.ols('y ~ C(t) + C(l) + C(c)', df).fit(), typ=2)
perto(linha(tab,'F1')['p'], ref.loc['C(t)','PR(>F)'], 1e-9)
# Tukey com o QM do erro do quadrado (gl 12), conferido à mão pelo HSD.
tk = rel['comparacao_medias']['tukey']
perto(tk['mse'], 128/12)
hsd = studentized_range.ppf(.95, 5, 12) * np.sqrt((128/12)/5)
med = df.groupby('t')['y'].mean()
for g1, g2 in itertools.combinations(sorted(med.index), 2):
    juntos = bool(set(tk['letras'][g1]) & set(tk['letras'][g2]))
    assert juntos == (abs(med[g1]-med[g2]) < hsd), (g1, g2)
assert tk['letras']['D'] == 'a' and tk['letras']['B'] == 'c'
# Quadrado que não é quadrado: recusa em vez de calcular errado.
ruim = dict(dados); ruim['t'] = list(t); ruim['t'][0], ruim['t'][1] = ruim['t'][1], ruim['t'][0]
assert anova(ruim['y'], [ruim['t']], linha=li, coluna=co)['ok'] is False
assert anova(y, [t], linha=li)['ok'] is False
assert analisar(dados, dict(pap, bloco='l'), op)['ok'] is False

# ------------------------------------------------------ parcelas subdivididas
P = {1:{1:[30,35,37,36],2:[34,41,38,42],3:[29,26,33,36]},
     2:{1:[28,32,40,41],2:[31,36,42,40],3:[31,30,32,40]},
     3:{1:[31,37,41,40],2:[35,40,39,44],3:[32,34,39,45]}}
T = ['200','225','250','275']
y=[];b=[];A=[];B=[]
for bl, d in P.items():
    for p, v in d.items():
        for k, x in enumerate(v):
            y.append(float(x)); b.append('D%d' % bl); A.append('P%d' % p); B.append(T[k])
sd = {'y': y, 'b': b, 'pol': A, 'temp': B}
sp = {'resposta': 'y', 'fatores': ['temp'], 'fator_parcela': 'pol', 'bloco': 'b'}
rel = analisar(sd, sp, op)
assert rel['ok'], rel
a = rel['analise']; tab = a['tabela_anova']
assert a['delineamento'] == 'subdividida'
assert a['fatores_nomes'] == {'F1': 'pol', 'F2': 'temp'}
livro = {'bloco': 77.5556, 'F1': 128.3889, 'Erro a': 36.2778, 'F2': 434.0833, 'F1:F2': 75.1667, 'Erro b': 71.5}
for f, v in livro.items():
    perto(linha(tab, f)['sq'], v, 1e-3)
gl = {'bloco': 2, 'F1': 2, 'Erro a': 4, 'F2': 3, 'F1:F2': 6, 'Erro b': 18}
for f, v in gl.items():
    assert linha(tab, f)['gl'] == v, f
qa = 36.2778/4; qb = 71.5/18
perto(linha(tab,'F1')['F'], (128.3889/2)/qa, 1e-3)    # parcela contra o erro a
perto(linha(tab,'F2')['F'], (434.0833/3)/qb, 1e-3)    # subparcela contra o erro b
assert linha(tab,'F1')['testado_contra'] == 'Erro a'
assert linha(tab,'F1:F2')['testado_contra'] == 'Erro b'
# statsmodels: modelo sequencial com bloco:parcela como erro a.
df = pd.DataFrame(sd)
sm = anova_lm(smf.ols('y ~ C(b) + C(pol) + C(b):C(pol) + C(temp) + C(pol):C(temp)', df).fit(), typ=1)
perto(linha(tab,'F1')['sq'], sm.loc['C(pol)','sum_sq'])
perto(linha(tab,'Erro a')['sq'], sm.loc['C(b):C(pol)','sum_sq'])
perto(linha(tab,'F2')['sq'], sm.loc['C(temp)','sum_sq'])
perto(linha(tab,'F1:F2')['sq'], sm.loc['C(pol):C(temp)','sum_sq'])
perto(linha(tab,'Erro b')['sq'], sm.loc['Residual','sum_sq'])
perto(linha(tab,'F2')['p'], sm.loc['C(temp)','PR(>F)'], 1e-9)
# CVs: erro a sobre a média, erro b sobre a média.
m = np.mean(y)
perto(a['cv_a_percent'], 100*np.sqrt(qa)/m, 1e-3)
perto(a['cv_b_percent'], 100*np.sqrt(qb)/m, 1e-3)
# Desdobramento (interação significativa a 5%).
det = rel['comparacao_medias']['subdividida']
assert det['interacao_significativa'] is True
ef = det['efeito_parcela']; assert ef['df_erro'] == 4 and ef['n'] == 12
perto(ef['dms'], studentized_range.ppf(.95, 3, 4)*np.sqrt(qa/12), 1e-3)
sb = det['subparcela_dentro_parcela']['P1']; assert sb['df_erro'] == 18 and sb['n'] == 3
perto(sb['dms'], studentized_range.ppf(.95, 4, 18)*np.sqrt(qb/3), 1e-3)
# Parcela dentro da subparcela: erro combinado e gl de Satterthwaite.
pd_ = det['parcela_dentro_subparcela']['200']
qc = (qa + 3*qb)/4
glc = (qa + 3*qb)**2 / (qa**2/4 + (3*qb)**2/18)
perto(pd_['mse'], qc, 1e-3); perto(pd_['df_erro'], glc, 1e-2)
perto(pd_['dms'], studentized_range.ppf(.95, 3, glc)*np.sqrt(qc/3), 1e-2)
# Letras do plano: minúscula (subparcela) + MAIÚSCULA (parcela) por célula.
plano = rel['comparacao_medias']['tukey']
assert plano['subdividida'] is True
assert all(' ' in v or v for v in plano['letras'].values())
# Com o rótulo do estudo (T1..T12), letras e descritiva usam o nome do tratamento.
rot = ['T%d' % (int(a_[1:])*4 - 3 + T.index(b_)) for a_, b_ in zip(A, B)]
rel2 = analisar(dict(sd, trat=rot), dict(sp, rotulo='trat'), op)
pl2 = rel2['comparacao_medias']['tukey']
assert set(pl2['letras']) == set('T%d' % i for i in range(1, 13)), pl2['letras']
assert pl2['letras']['T1'] == plano['letras']['P1 × 200']
assert {d['tratamento'] for d in rel2['descritiva']} == set(pl2['letras'])
# Rótulo que não identifica a combinação: fica o nome "A × B".
rel3 = analisar(dict(sd, trat=['X']*len(y)), dict(sp, rotulo='trat'), op)
assert 'P1 × 200' in rel3['comparacao_medias']['tukey']['letras']
# Recusas: sem bloco, dado faltando, comparação com controle.
assert analisar(sd, {k: v for k, v in sp.items() if k != 'bloco'}, op)['ok'] is False
falta = dict(sd); falta['y'] = list(y); falta['y'][5] = None
assert analisar(falta, sp, op)['ok'] is False
assert analisar(sd, sp, dict(op, comparacao='controle', controle='P1 × 200'))['ok'] is False
print('ok delineamentos: DQL e subdividida conferem com Montgomery e statsmodels')
