# Blocos que quase não diferem (decisão do Victor, 20/12/2026): o motor NUNCA
# troca DBC por DIC nem junta os g.l. do bloco ao resíduo. Mantém a análise em
# DBC e só avisa quando o F dos blocos fica abaixo de 1. Base: Frey, Hartung,
# Ogutu e Piepho, Agronomy Journal, 2024.
import warnings
warnings.filterwarnings("ignore")
from bioengine.decide import analisar

medias = {'T1': 10.0, 'T2': 12.0, 'T3': 14.0, 'T4': 16.0}
# Resíduos que somam zero em cada bloco: a SQ de blocos é zero (F = 0).
res = {'T1': [1, -1, 0.5, -0.5], 'T2': [-1, 1, -0.5, 0.5],
       'T3': [0.5, -0.5, 1, -1], 'T4': [-0.5, 0.5, -1, 1]}


def dados(efeito_bloco):
    d = {'trat': [], 'bloco': [], 'y': []}
    for t in medias:
        for b in range(4):
            d['trat'].append(t)
            d['bloco'].append('B' + str(b + 1))
            d['y'].append(medias[t] + res[t][b] + efeito_bloco[b])
    return d


papeis = {'resposta': 'y', 'fatores': ['trat'], 'bloco': 'bloco'}
opc = {'tipo_resposta': 'continua', 'transformar_auto': False}

r = analisar(dados([0, 0, 0, 0]), papeis, opc)
assert r['ok'], r
a = r['analise']
assert a['delineamento'] == 'dbc', a['delineamento']
fontes = [t['fonte'] for t in a['tabela_anova']]
assert 'bloco' in fontes, fontes
bl = next(t for t in a['tabela_anova'] if t['fonte'] == 'bloco')
assert bl['F'] is not None and bl['F'] < 1, bl
assert a['df_erro'] == 9, a['df_erro']  # 15 - 3 (trat) - 3 (bloco): o bloco continua no modelo
txt = ' '.join(r.get('avisos') or [])
assert 'contribuição estimada dos blocos foi baixa' in txt and 'mantida' in txt, r.get('avisos')

r2 = analisar(dados([0, 3, 6, 9]), papeis, opc)
assert r2['ok'], r2
assert r2['analise']['delineamento'] == 'dbc'
assert r2['analise']['df_erro'] == 9
assert not any('blocos foi baixa' in x for x in (r2.get('avisos') or [])), r2.get('avisos')
print('ok - blocos baixos só avisam; DBC mantido')
