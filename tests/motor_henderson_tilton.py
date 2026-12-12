# Henderson-Tilton com o T0 da PRÓPRIA parcela (revisão de código, item 17).
# Com a média de T0 do tratamento, repetições com T0 10, 30, 10 e 30 e redução
# real de 50% em todas saíam 75, 25, 75 e 25: média certa, erro inflado.
import warnings
warnings.filterwarnings("ignore")
import numpy as np
import bioengine.tempo as tempo

capturados = []
_orig = tempo._decisao_letras
def _espia(valores, grupos, *a, **k):
    capturados.append((list(map(float, valores)), list(grupos)))
    return _orig(valores, grupos, *a, **k)
tempo._decisao_letras = _espia

def roda(t0_parcelas, sem_t0=()):
    T, R, P, NT, NV = [], [], [], [], []
    for rep, n0 in t0_parcelas.items():
        for tr in ('C', 'A'):
            for tp in (0, 7):
                if tp == 0 and (tr, rep) in sem_t0:
                    continue
                vivos = n0 if (tp == 0 or tr == 'C') else n0 * 0.5
                T.append(tr); R.append(rep); P.append(tp); NT.append(n0); NV.append(vivos)
    capturados.clear()
    r = tempo.analisar_tempo({'t': T, 'r': R, 'p': P, 'nt': NT, 'nv': NV},
                             {'tratamento': 't', 'repeticao': 'r', 'tempo': 'p', 'n_total': 'nt', 'n_vivos': 'nv'},
                             {'controle_neg': 'C'})
    # a 2ª chamada é a da eficácia (a 1ª é a da mortalidade)
    efic = [v for v, g in zip(*capturados[1]) if g == 'A']
    return r, efic

r, efic = roda({'1': 10, '2': 30, '3': 10, '4': 30})
assert r['correcao'] == 'Henderson-Tilton', r['correcao']
assert np.allclose(efic, [50, 50, 50, 50]), efic          # antes: 75, 25, 75, 25
assert not any('sem contagem inicial' in a for a in r['avisos']), r['avisos']

# Parcela sem T0 própria: usa a média do tratamento e AVISA.
r, efic = roda({'1': 10, '2': 30, '3': 10, '4': 30}, sem_t0={('A', '2')})
assert any('1 parcela(s) sem contagem inicial' in a and 'A rep 2' in a for a in r['avisos']), r['avisos']
assert len(efic) == 4 and np.allclose(sorted(efic)[1:], [50, 50, 50]), efic

print('Henderson-Tilton: T0 por parcela (50/50/50/50, não 75/25/75/25) e aviso sem T0 próprio OK.')
