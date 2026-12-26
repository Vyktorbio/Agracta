# Notas todas iguais não têm teste; e as letras não mudam de uma abertura para
# outra do motor (lista da estatística de 26/12/2026, itens 4, 13 e 23).
import os, subprocess, sys, warnings
warnings.filterwarnings("ignore")
import numpy as np
from bioengine.decide import analisar
from bioengine.anova import sem_residuo
from bioengine.posthoc import compact_letters


def rodar(grupos, tipo, bloco=False, n=None, dois=False):
    d = {'t': [], 'b': [], 'y': [], 'n': [], 'a': [], 's': []}
    for k, vs in grupos.items():
        for i, v in enumerate(vs):
            d['t'].append(k); d['b'].append('B%d' % (i+1)); d['y'].append(v); d['n'].append(n)
            d['a'].append(k[0]); d['s'].append(k[1:])
    papeis = {'resposta': 'y', 'fatores': ['a', 's'] if dois else ['t']}
    if bloco: papeis['bloco'] = 'b'
    if n: papeis['n_total'] = 'n'
    if dois: papeis['fator_parcela'] = 'a'
    return analisar(d, papeis, {'alfa': .05, 'tipo_resposta': tipo, 'maior_melhor': False})


# ---- notas iguais, qualquer valor, desenho e tipo
casos = 0
for v in (7, 3.3, 0.1, 12.7, 33.3, 100, 99.9, 1234.5, 0, 2.2):
    for k in (3, 5, 8):
        for bloco in (False, True):
            r = rodar({'T%d' % i: [v]*4 for i in range(k)}, 'continua', bloco)
            assert not r['ok'] and 'Sem variação residual estimável' in r['erro'], (v, k, bloco, r)
            casos += 1
for v, n in ((0, None), (7, None), (0, 20), (20, 20), (5, 20)):
    r = rodar({'T%d' % i: [v]*4 for i in range(4)}, 'binomial' if n else 'contagem', True, n)
    assert not r['ok'] and 'Sem variação residual estimável' in r['erro'], (v, n, r)
    casos += 1
r = rodar({a+s: [7.]*4 for a in 'XY' for s in '123'}, 'continua', True, dois=True)
assert not r['ok'] and 'Sem variação' in r['erro'], r

# ---- o piso não recusa ensaio de verdade, mesmo com notas grandes e variação mínima
rng = np.random.default_rng(1)
for escala, dp in ((100, 1e-3), (1e4, 1e-2), (1, 1e-5), (1e-3, 1e-7)):
    y = escala + rng.normal(0, dp, 32)
    assert not sem_residuo(float(np.sum((y-y.mean())**2)), y), (escala, dp)
    r = rodar({'T%d' % i: list(y[4*i:4*i+4]) for i in range(8)}, 'continua')
    assert r['ok'], (escala, dp, r)

# ---- letras: mesma resposta qualquer que seja a ordem dos pares
ordem = list('ABCDE')
pares = [frozenset(p) for p in ('AB', 'AD', 'BC', 'CE')]
alvo = compact_letters(ordem, set(pares))
for s in range(50):
    assert compact_letters(ordem, [pares[i] for i in np.random.default_rng(s).permutation(4)]) == alvo
for i, a in enumerate(ordem):
    for b in ordem[i+1:]:
        assert bool(set(alvo[a]) & set(alvo[b])) != (frozenset((a, b)) in pares), (a, b, alvo)
prog = ("from bioengine.posthoc import compact_letters as c;"
        "print(sorted(c(list('ABCDE'),{frozenset(p) for p in ('AB','AD','BC','CE')}).items()))")
if sys.platform != 'emscripten':  # no Pyodide não há outro processo; a ordem dos pares já foi provada acima
    saidas = {subprocess.run([sys.executable, '-c', prog], capture_output=True, text=True,
                             env={**os.environ, 'PYTHONHASHSEED': str(h)}).stdout for h in range(6)}
    assert len(saidas) == 1 and saidas.pop().strip(), 'as letras mudam com a abertura do motor'
print(f'ok — {casos} conjuntos de notas iguais sem teste; letras iguais em toda abertura')
