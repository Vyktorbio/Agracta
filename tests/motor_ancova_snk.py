# Covariável na ANOVA (ANCOVA) e teste SNK (versão 5.5.4).
#
# Referências publicadas, conferidas número a número:
#   - ANCOVA: Montgomery, Design and Analysis of Experiments, exemplo da
#     resistência da fibra (3 máquinas, diâmetro como covariável):
#     b = 0,954; QME = 2,544 com 11 gl; F das máquinas ajustado = 2,61 (p = 0,118);
#     médias ajustadas 40,38 / 41,42 / 38,80.
#   - SNK: exemplo sweetpotato do pacote agricolae (R), SNK.test e HSD.test:
#     QME = 22,489 com 8 gl; SNK oo a, ff a, cc b, fc c; Tukey oo a, ff ab, cc bc, fc c.
# E a ANCOVA em blocos conferida contra as fórmulas clássicas (Steel & Torrie):
# b = Exy/Exx, média ajustada = ȳi − b(x̄i − x̄), SQ de tratamento ajustada pelos
# totais (T + E).
import json
import warnings
warnings.filterwarnings("ignore")
import numpy as np
from scipy import stats
from bioengine.decide import analisar


def perto(a, b, tol=1e-6):
    return abs(float(a) - float(b)) <= tol * max(1.0, abs(float(b)))


# ---------------------------------------------------------------- Montgomery
y = {'M1': [36, 41, 39, 42, 49], 'M2': [40, 48, 39, 45, 44], 'M3': [35, 37, 42, 34, 32]}
x = {'M1': [20, 25, 24, 25, 32], 'M2': [22, 28, 22, 30, 28], 'M3': [21, 23, 26, 21, 15]}
tr = [k for k in y for _ in y[k]]
dm = {'maq': tr, 'y': [a for k in y for a in y[k]], 'diam': [str(a).replace('.', ',') for k in x for a in x[k]]}
r = analisar(dm, {'resposta': 'y', 'fatores': ['maq'], 'covariavel': 'diam'},
             {'tipo_resposta': 'continua', 'transformar_auto': False})
assert r['ok'], r
a = r['analise']
assert a['tipo_analise'] == 'ANCOVA (uma via)', a['tipo_analise']
maq = next(t for t in a['tabela_anova'] if t['fonte'] == 'F1')
assert round(maq['F'], 2) == 2.61 and round(maq['p'], 3) == 0.118, maq
assert round(a['covariavel']['inclinacao'], 3) == 0.954, a['covariavel']
assert round(a['mse'], 3) == 2.544 and a['df_erro'] == 11, (a['mse'], a['df_erro'])
med = r['comparacao_medias']['tukey']['medias']
assert {k: round(v, 2) for k, v in med.items()} == {'M1': 40.38, 'M2': 41.42, 'M3': 38.80}, med
assert r['comparacao_medias']['tukey']['ajustadas_covariavel'] is True
assert 'ajustadas pela covariável' in r['comparacao_medias']['tukey']['metodo']
# a linha da covariável na tabela não tem tamanho de efeito (não é efeito em estudo)
lcov = next(t for t in a['tabela_anova'] if t['fonte'].startswith('Covariável'))
assert lcov['omega2_parcial'] is None and lcov['fonte'] == 'Covariável (diam)', lcov
json.dumps(r)  # vai para a tela: nada de numpy no resultado

# ---------------------------------------------------------------- agricolae SNK
v = {'cc': [28.5, 21.7, 23.0], 'fc': [14.9, 10.6, 13.1], 'ff': [41.8, 39.2, 28.0], 'oo': [38.2, 40.4, 32.1]}
dv = {'virus': [k for k in v for _ in v[k]], 'y': [a for k in v for a in v[k]]}
pv = {'resposta': 'y', 'fatores': ['virus']}
rs = analisar(dv, pv, {'tipo_resposta': 'continua', 'posteste': 'snk', 'transformar_auto': False})
assert rs['ok'] and rs['posteste'] == 'snk', rs
cms = rs['comparacao_medias']
assert list(cms)[0] == 'snk' and cms['snk']['escolhido'] is True, list(cms)
assert perto(cms['snk']['mse'], 22.48917, 1e-5), cms['snk']['mse']
assert cms['snk']['letras'] == {'oo': 'a', 'ff': 'a', 'cc': 'b', 'fc': 'c'}, cms['snk']['letras']
assert cms['tukey']['letras'] == {'oo': 'a', 'ff': 'ab', 'cc': 'bc', 'fc': 'c'}, cms['tukey']['letras']
assert cms['snk']['metodo'] == 'SNK (Student-Newman-Keuls)', cms['snk']['metodo']
json.dumps(rs)
# nomes alternativos
for nome in ('SNK', 'Student-Newman-Keuls', 'newman-keuls', 's-n-k'):
    assert analisar(dv, pv, {'tipo_resposta': 'continua', 'posteste': nome})['posteste'] == 'snk', nome
assert 'SNK' in analisar(dv, pv, {'tipo_resposta': 'continua', 'posteste': 'duncan'})['erro']

# DMS do livro no balanceado: W_p = q(α; p; gl)·sqrt(QME/r)
for c in cms['snk']['comparacoes']:
    W = stats.studentized_range.ppf(0.95, c['amplitude'], 8) * np.sqrt(22.48917 / 3)
    assert perto(c['dms'], W, 1e-5), (c, W)

# ---------------------------------------------------------------- SNK: propriedades
rng = np.random.default_rng(21)
for rep in range(40):
    k = int(rng.integers(3, 9)); nb = int(rng.integers(3, 6))
    mu = rng.normal(50, 6, k)
    T, B, Y = [], [], []
    for i in range(k):
        for b in range(nb):
            T.append(f'T{i+1}'); B.append(f'B{b}'); Y.append(mu[i] + b * 0.5 + rng.normal(0, 3))
    rr = analisar({'t': T, 'b': B, 'y': Y}, {'resposta': 'y', 'fatores': ['t'], 'bloco': 'b'},
                  {'tipo_resposta': 'continua', 'posteste': 'snk', 'transformar_auto': False})
    cs, ct = rr['comparacao_medias']['snk'], rr['comparacao_medias']['tukey']
    sig_s = {frozenset((c['g1'], c['g2'])) for c in cs['comparacoes'] if c['significativo']}
    sig_t = {frozenset((c['g1'], c['g2'])) for c in ct['comparacoes'] if c['significativo']}
    # o SNK nunca separa menos que o Tukey; no par dos extremos usa o mesmo q
    assert sig_t <= sig_s, (rep, sig_t - sig_s)
    ordem = sorted(cs['medias'], key=lambda t: cs['medias'][t])
    pos = {t: i for i, t in enumerate(ordem)}
    ext = next(c for c in cs['comparacoes'] if {c['g1'], c['g2']} == {ordem[0], ordem[-1]})
    assert ext['amplitude'] == k and perto(ext['q_critico'], stats.studentized_range.ppf(0.95, k, rr['analise']['df_erro']), 1e-6)
    # fechamento: par dentro de amplitude não significativa nunca é diferente
    for c in cs['comparacoes']:
        i, j = sorted((pos[c['g1']], pos[c['g2']]))
        for c2 in cs['comparacoes']:
            i2, j2 = sorted((pos[c2['g1']], pos[c2['g2']]))
            if i2 <= i and j2 >= j and (i2, j2) != (i, j) and not c2['significativo']:
                assert not c['significativo'], (rep, c, c2)
    # as letras contam a mesma história que os pares
    for c in cs['comparacoes']:
        comum = set(cs['letras'][c['g1']]) & set(cs['letras'][c['g2']])
        assert bool(comum) != c['significativo'], (rep, c, cs['letras'])

# ---------------------------------------------------------------- ANCOVA em blocos x fórmulas clássicas
rng = np.random.default_rng(5)
efe = {'T1': 0, 'T2': -8, 'T3': -12, 'T4': -3, 'T5': -15}
T, B, Y, X = [], [], [], []
for t, e in efe.items():
    for b in range(4):
        xx = rng.uniform(10, 40)
        T.append(t); B.append(f'B{b}'); X.append(round(xx, 1))
        Y.append(round(30 + e + 0.8 * (xx - 25) + b + rng.normal(0, 1.5), 2))
db = {'trat': T, 'bloco': B, 'sev': Y, 'previa': X}
pb = {'resposta': 'sev', 'fatores': ['trat'], 'bloco': 'bloco', 'covariavel': 'previa'}
rb = analisar(db, pb, {'tipo_resposta': 'continua', 'transformar_auto': False, 'maior_melhor': False})
assert rb['ok'], rb
Ya, Xa = np.array(Y), np.array(X)
tl, bl = np.array(T), np.array(B)
nt, nb = 5, 4


def resid(z):
    m = z.mean()
    mt = {t: z[tl == t].mean() for t in efe}
    mb = {b: z[bl == b].mean() for b in set(B)}
    return np.array([z[i] - mt[tl[i]] - mb[bl[i]] + m for i in range(len(z))])


ex, ey = resid(Xa), resid(Ya)
Exx, Exy, Eyy = (ex * ex).sum(), (ex * ey).sum(), (ey * ey).sum()
b = Exy / Exx
mx = {t: Xa[tl == t].mean() for t in efe}
my = {t: Ya[tl == t].mean() for t in efe}
Txx = nb * sum((mx[t] - Xa.mean()) ** 2 for t in efe)
Tyy = nb * sum((my[t] - Ya.mean()) ** 2 for t in efe)
Txy = nb * sum((mx[t] - Xa.mean()) * (my[t] - Ya.mean()) for t in efe)
SQE = Eyy - Exy ** 2 / Exx
gle = (nt - 1) * (nb - 1) - 1
SQT = (Tyy + Eyy) - (Txy + Exy) ** 2 / (Txx + Exx) - SQE
F = (SQT / (nt - 1)) / (SQE / gle)
a = rb['analise']
assert perto(a['covariavel']['inclinacao'], b), (a['covariavel']['inclinacao'], b)
assert perto(a['mse'], SQE / gle) and a['df_erro'] == gle
ftr = next(t for t in a['tabela_anova'] if t['fonte'] == 'F1')
assert perto(ftr['F'], F), (ftr['F'], F)
aj = {t: my[t] - b * (mx[t] - Xa.mean()) for t in efe}
for t, m in rb['comparacao_medias']['tukey']['medias'].items():
    assert perto(m, aj[t]), (t, m, aj[t])
# o CV cai e os números de antes e depois vêm juntos
cv = a['covariavel']
assert cv['cv_com'] < cv['cv_sem'] and perto(cv['cv_com'], a['cv_percent'])
assert cv['eficiencia_relativa'] > 1 and cv['gl_erro_com'] == cv['gl_erro_sem'] - 1
assert 'CV de' in rb['decisao'] and 'ANCOVA' in rb['decisao'] and 'com ela.' in rb['decisao'], rb['decisao']
assert not rb['avisos'], rb['avisos']
# SNK com covariável: médias ajustadas, mesmo erro do modelo
rbs = analisar(db, pb, {'tipo_resposta': 'continua', 'transformar_auto': False, 'posteste': 'snk', 'maior_melhor': False})
assert list(rbs['comparacao_medias'])[0] == 'snk'
assert 'covariável' in rbs['comparacao_medias']['snk']['metodo']
assert rbs['comparacao_medias']['snk']['medias'] == rb['comparacao_medias']['tukey']['medias']
# Scott-Knott com covariável: recusado com o motivo, fica o Tukey das ajustadas
rsk = analisar(db, pb, {'tipo_resposta': 'continua', 'transformar_auto': False, 'posteste': 'scott_knott'})
assert 'scott_knott' not in rsk['comparacao_medias'] and 'tukey' in rsk['comparacao_medias']
assert any('Scott-Knott não calculado' in w and 'covariável' in w for w in rsk['avisos']), rsk['avisos']
# Contra a testemunha (Dunnett) e % da testemunha usam as médias ajustadas
rc = analisar(db, pb, {'tipo_resposta': 'continua', 'transformar_auto': False,
                       'comparacao': 'controle', 'controle': 'T1'})
assert rc['ok'] and list(rc['comparacao_medias']) == ['controle'], rc
dif = {c['g2']: c['diferenca'] for c in rc['comparacao_medias']['controle']['comparacoes']}
for t in ('T2', 'T3', 'T4', 'T5'):
    assert perto(dif[t], aj[t] - aj['T1'], 1e-6), (t, dif[t], aj[t] - aj['T1'])
rt = analisar(db, pb, {'tipo_resposta': 'continua', 'transformar_auto': False, 'testemunha': 'T1'})
et = rt['comparacao_medias']['tukey']['efeito_testemunha']['tratamentos']
assert perto(et['T5']['relativo_pct'], 100 * (aj['T5'] / aj['T1'] - 1), 1e-6), et['T5']
json.dumps(rb); json.dumps(rc); json.dumps(rt)

# ---------------------------------------------------------------- avisos que protegem o laudo
# 1. covariável que o tratamento alterou (estande que o produto reduziu)
rng = np.random.default_rng(8)
T, B, Y, X = [], [], [], []
for i, t in enumerate(['A', 'B', 'C', 'D']):
    for b in range(4):
        est = 100 - 12 * i + rng.normal(0, 2)
        T.append(t); B.append(f'B{b}'); X.append(est); Y.append(0.5 * est + rng.normal(0, 1.5))
ra = analisar({'t': T, 'b': B, 'y': Y, 'estande': X},
              {'resposta': 'y', 'fatores': ['t'], 'bloco': 'b', 'covariavel': 'estande'},
              {'tipo_resposta': 'continua', 'transformar_auto': False})
assert ra['ok'] and ra['analise']['covariavel']['p_tratamento_na_covariavel'] < 0.05
assert any('difere entre os tratamentos' in w and 'antes da aplicação' in w for w in ra['avisos']), ra['avisos']
# 2. inclinações diferentes por tratamento
rng = np.random.default_rng(9)
T, Y, X = [], [], []
for t, inc in (('A', 2.0), ('B', -1.5), ('C', 0.0)):
    for _ in range(8):
        xx = rng.uniform(0, 10); T.append(t); X.append(xx); Y.append(20 + inc * xx + rng.normal(0, 0.5))
rp = analisar({'t': T, 'y': Y, 'x': X}, {'resposta': 'y', 'fatores': ['t'], 'covariavel': 'x'},
              {'tipo_resposta': 'continua', 'transformar_auto': False})
assert rp['ok'] and rp['analise']['covariavel']['paralelismo']['p'] < 0.05
assert any('muda de um tratamento para outro' in w for w in rp['avisos']), rp['avisos']
# 3. covariável que não explica nada
rng = np.random.default_rng(10)
xx = list(rng.normal(0, 1, 16))
rn = analisar({'t': T[:16], 'y': list(rng.normal(10, 1, 16)), 'x': xx},
              {'resposta': 'y', 'fatores': ['t'], 'covariavel': 'x'}, {'tipo_resposta': 'continua'})
if not rn['analise']['covariavel']['significativa']:
    assert any('não explicou variação significativa' in w for w in rn['avisos']), rn['avisos']

# ---------------------------------------------------------------- recusas, com mensagem de campo
base = {'trat': ['A', 'A', 'B', 'B', 'C', 'C'], 'y': [1, 2, 3, 4, 5, 6.5], 'x': [1, 2, 1, 3, 2, 2]}
pp = {'resposta': 'y', 'fatores': ['trat'], 'covariavel': 'x'}
falta = dict(base, x=[1, '', 1, 3, 2, 2])
e = analisar(falta, pp, {'tipo_resposta': 'continua'})
assert e['ok'] is False and 'sem o valor da covariável' in e['erro'], e
e = analisar(dict(base, x=[2] * 6), pp, {'tipo_resposta': 'continua'})
assert e['ok'] is False and 'mesmo valor em todas' in e['erro'], e
e = analisar(dict(base, x=[1, 'abc', 1, 3, 2, 2]), pp, {'tipo_resposta': 'continua'})
assert e['ok'] is False and 'não é número' in e['erro'], e
e = analisar(base, {**pp, 'covariavel': 'y'}, {'tipo_resposta': 'continua'})
assert e['ok'] is False and 'própria resposta' in e['erro'], e
e = analisar(base, {**pp, 'covariavel': 'z'}, {'tipo_resposta': 'continua'})
assert e['ok'] is False and 'covariável' in e['erro'], e
e = analisar(dict(base, n=[10] * 6), {**pp, 'n_total': 'n'}, {'tipo_resposta': 'binomial'})
assert e['ok'] is False and 'x de n' in e['erro'], e
e = analisar(base, pp, {'tipo_resposta': 'continua', 'modelo': 'misto'})
assert e['ok'] is False and 'modelo misto' in e['erro'], e
# quadrado latino 3×3
q = {'t': ['A', 'B', 'C', 'B', 'C', 'A', 'C', 'A', 'B'], 'l': ['1'] * 3 + ['2'] * 3 + ['3'] * 3,
     'c': ['1', '2', '3'] * 3, 'y': [5, 6, 7, 6, 8, 5, 7, 5, 6.5], 'x': [1, 2, 3, 2, 1, 3, 3, 2, 1]}
e = analisar(q, {'resposta': 'y', 'fatores': ['t'], 'linha': 'l', 'coluna': 'c', 'covariavel': 'x'}, {'tipo_resposta': 'continua'})
assert e['ok'] is False and 'quadrado latino' in e['erro'], e
# contagem com covariável vai para a ANCOVA, com aviso
cont = analisar({'t': T[:16], 'y': [int(abs(v)) for v in rng.normal(8, 3, 16)], 'x': xx},
                {'resposta': 'y', 'fatores': ['t'], 'covariavel': 'x'}, {'tipo_resposta': 'contagem'})
assert cont['ok'] and cont['analise']['tipo_analise'].startswith('ANCOVA'), cont
assert any('GLM de contagem não leva covariável' in w for w in cont['avisos'])

# sem covariável nada muda: mesma ANOVA, mesmo Tukey
r0 = analisar(db, {'resposta': 'sev', 'fatores': ['trat'], 'bloco': 'bloco'}, {'tipo_resposta': 'continua'})
assert r0['analise']['covariavel'] is None and r0['analise']['tipo_analise'] == 'ANOVA (uma via) em blocos'
assert r0['comparacao_medias']['tukey']['metodo'] == 'Tukey HSD — erro do modelo'

print('ok — ANCOVA (Montgomery, fórmulas clássicas) e SNK (agricolae) conferidos')

# o nome que o Agracta manda ("Severidade (prévia)") aparece no resultado
rn2 = analisar(db, {**pb, 'covariavel': 'previa'}, {'tipo_resposta': 'continua', 'nome_covariavel': 'Severidade (prévia)'})
assert rn2['analise']['covariavel']['nome'] == 'Severidade (prévia)'
assert any(t['fonte'] == 'Covariável (Severidade (prévia))' for t in rn2['analise']['tabela_anova'])
assert 'Covariável Severidade (prévia) no modelo' in rn2['decisao'], rn2['decisao']
print('ok — nome da covariável vindo do Agracta')
