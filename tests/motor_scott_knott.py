# Scott-Knott: sigma0^2 é recalculado em CADA subgrupo (Scott & Knott 1974;
# é o que o SISVAR, o ExpDes.pt e o pacote ScottKnott fazem). Calculado uma
# vez com todas as médias, ficava inflado pela distância entre os grupos de
# cima, os subgrupos quase não se dividiam e tratamentos diferentes saíam com a
# mesma letra (revisão de código, item 3).
import numpy as np
from scipy import stats
from bioengine.posthoc import scott_knott

# Caso da revisão: médias 10, 11, 30, 33, 36, 60, 61, 62; QME 4, r 4, gl 21.
# Correto: cinco grupos. O antigo dava dois e punha 10 junto de 36.
r = scott_knott({'A': 10, 'B': 11, 'C': 30, 'D': 33, 'E': 36, 'F': 60, 'G': 61, 'H': 62}, 4, 4., 21)
assert r['n_grupos'] == 5, r
L = r['letras']
assert L['A'] == L['B'] and L['F'] == L['G'] == L['H'], L
assert len({L['A'], L['C'], L['D'], L['E'], L['F']}) == 5, L
assert L['A'] != L['E'], 'tratamentos 10 e 36 não podem dividir a letra'

# Caso do relatório rodando (Duet): médias 10; 10,5; 16; 16,5; 60; 61, QMRes 2,
# r 4, DBC com 6 tratamentos (gl 15). O antigo dava 2 grupos e juntava T1 a T4.
r = scott_knott({'T1': 10, 'T2': 10.5, 'T3': 16, 'T4': 16.5, 'T5': 60, 'T6': 61}, 4, 2., 15)
assert r['n_grupos'] == 3, r
L = r['letras']
assert L['T1'] == L['T2'] != L['T3'] == L['T4'] != L['T5'] == L['T6'], L

# Fixture de tests/test_estatistica_efeito.js: o SK juntava T2 e T3, que o
# Tukey do mesmo relatório separa com p = 0,007.
r = scott_knott({'T2': 32.5494, 'T3': 26.0048, 'T4': 39.8176, 'Test': 42.1593}, 4, 4.31967, 9, maior_melhor=False)
assert r['letras'] == {'T3': 'a', 'T2': 'b', 'T4': 'c', 'Test': 'c'}, r['letras']


# Oráculo independente: o algoritmo escrito direto da definição, por grupos
# de médias (não por índices), comparado em cenários aleatórios.
def sk_ref(vals, qme, r, nu, alfa=.05):
    v = sorted(vals)
    out = []

    def rec(g):
        k = len(g)
        if k == 1:
            out.append(g); return
        tot = sum(g)
        best, cut = -1., None
        for i in range(1, k):
            t1 = sum(g[:i]); t2 = tot - t1
            b0 = t1 * t1 / i + t2 * t2 / (k - i) - tot * tot / k
            if b0 > best:
                best, cut = b0, i
        m = tot / k
        s0 = (sum((x - m) ** 2 for x in g) + nu * qme / r) / (k + nu)
        lam = np.pi / (2 * (np.pi - 2)) * best / s0
        if lam > stats.chi2.ppf(1 - alfa, k / (np.pi - 2)):
            rec(g[:cut]); rec(g[cut:])
        else:
            out.append(g)
    rec(v)
    return [len(g) for g in out]

rng = np.random.default_rng(7)
for _ in range(300):
    k = int(rng.integers(3, 12))
    meds = sorted(float(x) for x in rng.normal(50, 15, k).round(3))
    if len(set(meds)) < k:
        continue
    qme, rr, nu = float(rng.uniform(1, 40)), int(rng.integers(2, 6)), int(rng.integers(6, 40))
    res = scott_knott({f'T{i}': m for i, m in enumerate(meds)}, rr, qme, nu)
    # tamanhos dos grupos na ordem crescente das médias
    grupos = {}
    for i, m in enumerate(meds):
        grupos.setdefault(res['letras'][f'T{i}'], []).append(m)
    tam = [len(g) for g in sorted(grupos.values(), key=min)]
    assert tam == sk_ref(meds, qme, rr, nu), (meds, qme, rr, nu, tam)

print('Scott-Knott: sigma0 por subgrupo, caso da revisão, fixture e 300 cenários contra o oráculo OK.')
