# Tukey é o teste de médias padrão (é o que o MAPA pede); Scott-Knott é a
# alternativa escolhida por nome (versão 4.7.2).
#
# Antes: a análise geral devolvia Tukey e Scott-Knott sempre, e o relatório
# punha as duas colunas de letras lado a lado; a aba Tempo trocava sozinha para
# Scott-Knott acima de 6 tratamentos.
import warnings
warnings.filterwarnings("ignore")
import numpy as np
from bioengine.decide import analisar
import bioengine.tempo as tempo

# ---------- análise geral (ANOVA em blocos, 4 tratamentos × 4 blocos) ----------
rng = np.random.default_rng(3)
medias = {'T1': 40., 'T2': 32., 'T3': 26., 'T4': 41.}
trat, bloco, y = [], [], []
for t, m in medias.items():
    for b in range(4):
        trat.append(t); bloco.append(f'B{b}'); y.append(round(m + b * 0.7 + rng.normal(0, 1.2), 3))
dados = {'trat': trat, 'bloco': bloco, 'y': y}
papeis = {'resposta': 'y', 'fatores': ['trat'], 'bloco': 'bloco'}

r = analisar(dados, papeis, {'alfa': 0.05, 'tipo_resposta': 'continua'})
assert r['ok'], r
cm = r['comparacao_medias']
assert r['posteste'] == 'tukey', r.get('posteste')
assert 'tukey' in cm and 'scott_knott' not in cm, list(cm)
assert not any('Scott-Knott' in a for a in r['avisos']), r['avisos']

# Scott-Knott escolhido: vem primeiro, e o Tukey fica junto como referência.
rs = analisar(dados, papeis, {'alfa': 0.05, 'tipo_resposta': 'continua', 'posteste': 'scott_knott'})
assert rs['ok'] and rs['posteste'] == 'scott_knott', rs
cms = rs['comparacao_medias']
assert list(cms)[0] == 'scott_knott' and cms['scott_knott']['escolhido'] is True, list(cms)
assert 'tukey' in cms, list(cms)
# o Tukey não muda por ter escolhido Scott-Knott
assert cms['tukey']['letras'] == cm['tukey']['letras'], (cms['tukey']['letras'], cm['tukey']['letras'])
# nomes alternativos do mesmo teste
assert analisar(dados, papeis, {'tipo_resposta': 'continua', 'posteste': 'Scott-Knott'})['posteste'] == 'scott_knott'
# teste desconhecido é recusado, não trocado em silêncio
ruim = analisar(dados, papeis, {'tipo_resposta': 'continua', 'posteste': 'duncan'})
assert ruim['ok'] is False and 'Pós-teste desconhecido' in ruim['erro'], ruim

# Desbalanceado: Scott-Knott não se aplica; ficam os contrastes ajustados e o aviso diz por quê.
d2 = {k: v[:-1] for k, v in dados.items()}
rd = analisar(d2, papeis, {'tipo_resposta': 'continua', 'posteste': 'scott_knott'})
assert rd['ok'] and 'scott_knott' not in rd['comparacao_medias'], list(rd['comparacao_medias'])
assert any('Scott-Knott não calculado' in a and 'balanceados' in a for a in rd['avisos']), rd['avisos']

# Comparação contra a testemunha não muda: Dunnett, sem Tukey nem Scott-Knott.
rc = analisar(dados, papeis, {'tipo_resposta': 'continua', 'comparacao': 'controle', 'controle': 'T1'})
assert list(rc['comparacao_medias']) == ['controle'], list(rc['comparacao_medias'])

# ---------- aba Tempo: 8 tratamentos (antes caía no Scott-Knott, > 6) ----------
rng = np.random.default_rng(11)
T, R, P, NT, NV = [], [], [], [], []
for i in range(8):
    tr = 'C' if i == 0 else f'A{i}'
    for rep in range(4):
        for tp in (0, 3, 7):
            morte = 0 if (tp == 0 or tr == 'C') else (6 * i + 2 * tp + rng.normal(0, 3))
            vivos = int(round(min(200, max(0, 200 - morte))))
            T.append(tr); R.append(str(rep)); P.append(tp); NT.append(200); NV.append(vivos)
dt = {'t': T, 'r': R, 'p': P, 'nt': NT, 'nv': NV}
pt = {'tratamento': 't', 'repeticao': 'r', 'tempo': 'p', 'n_total': 'nt', 'n_vivos': 'nv'}

def metodos(res):
    return {l['metodo'] for l in res['letras_mortalidade'] + res['letras_eficacia']}

rt = tempo.analisar_tempo(dt, pt, {'controle_neg': 'C'})
assert rt['ok'] and rt['posteste'] == 'tukey', rt.get('posteste')
assert not any('Scott-Knott' in m for m in metodos(rt)), metodos(rt)
assert any('Tukey' in m for m in metodos(rt)), metodos(rt)

rts = tempo.analisar_tempo(dt, pt, {'controle_neg': 'C', 'posteste': 'scott_knott'})
assert rts['posteste'] == 'scott_knott'
assert not any('Tukey' in m for m in metodos(rts)), metodos(rts)
assert any('Scott-Knott' in m for m in metodos(rts)), metodos(rts)

# Pedido antigo (pacote de auditoria refeito) com sk_threshold: mesmo resultado de antes.
rl = tempo.analisar_tempo(dt, pt, {'controle_neg': 'C', 'sk_threshold': 6})
assert rl['posteste'] == 'limiar' and any('Scott-Knott' in m for m in metodos(rl)), metodos(rl)
assert tempo.analisar_tempo(dt, pt, {'controle_neg': 'C', 'sk_threshold': 999})['posteste'] == 'tukey'
assert tempo.analisar_tempo(dt, pt, {'controle_neg': 'C', 'posteste': 'duncan'})['ok'] is False

print('ok — Tukey padrão, Scott-Knott só quando escolhido, pedido antigo reproduzível')
