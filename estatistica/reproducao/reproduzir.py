#!/usr/bin/env python3
"""Refaz, fora do Agracta, a análise estatística deste pacote e compara com o relatório.

Uso, na pasta extraída do ZIP (ou de qualquer lugar):
    python3 reproduzir/reproduzir.py

Precisa de Python 3 com numpy, scipy, pandas, patsy e statsmodels. O motor que
roda é a cópia em reproduzir/bioengine, a mesma que calculou no app (o script
confere o SHA-256 de cada arquivo antes). As versões das bibliotecas usadas no
app estão em sistema/versoes.json; versões diferentes podem mudar as últimas
casas decimais, e por isso a comparação aceita diferença relativa de 1e-6.

Saída: as tabelas refeitas em resultado_reproduzido_python/ e, no fim,
"MESMA TABELA" ou as linhas que diferiram. Código de saída 0 quando bate.
"""
import csv
import hashlib
import json
import math
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
TOL_REL = 1e-6
TOL_ABS = 1e-12


def caminho(*partes):
    return os.path.join(RAIZ, *partes)


def ler_csv(nome):
    arq = caminho(*nome.split('/'))
    if not os.path.exists(arq):
        return None
    with open(arq, encoding='utf-8-sig', newline='') as fh:
        return list(csv.DictReader(fh))


def conferir_manifesto():
    arq = caminho('manifesto-sha256.txt')
    if not os.path.exists(arq):
        print('Sem manifesto-sha256.txt; integridade dos arquivos não conferida.')
        return True
    ok = True
    with open(arq, encoding='utf-8') as fh:
        for linha in fh:
            linha = linha.rstrip('\n')
            if not linha.strip():
                continue
            esperado, nome = linha.split('  ', 1)
            alvo = caminho(*nome.split('/'))
            if not os.path.exists(alvo):
                print('  FALTA      ' + nome)
                ok = False
                continue
            with open(alvo, 'rb') as f:
                obtido = hashlib.sha256(f.read()).hexdigest()
            if obtido != esperado:
                print('  ALTERADO   ' + nome)
                ok = False
    print('Integridade dos arquivos: ' + ('confere com o manifesto.' if ok else 'NÃO confere (veja acima).'))
    return ok


def _clean(o):
    import numpy as np
    if o is None or isinstance(o, (bool, int, str)):
        return o
    if isinstance(o, np.bool_):
        return bool(o)
    if isinstance(o, np.integer):
        return int(o)
    if isinstance(o, (np.floating, float)):
        f = float(o)
        return f if math.isfinite(f) else None
    if isinstance(o, np.str_):
        return str(o)
    if isinstance(o, np.ndarray):
        return [_clean(x) for x in o.tolist()]
    if isinstance(o, (set, frozenset)):
        return [_clean(x) for x in o]
    if isinstance(o, dict):
        return {(k if isinstance(k, str) else str(_clean(k))): _clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_clean(x) for x in o]
    return str(o)


def rodar_motor(pacote):
    """O mesmo caminho da ponte do app (_run_web/_run_tempo/...), com os mesmos dados."""
    sys.path.insert(0, AQUI)
    modo = (pacote.get('metadata') or {}).get('modo') or 'analise'
    dados = json.loads(json.dumps(pacote.get('dados') or {}))
    papeis = {k: v for k, v in (pacote.get('papeis') or {}).items() if v not in (None, '', [])}
    if 'fatores' in papeis and not papeis['fatores']:
        del papeis['fatores']
    opcoes = json.loads(json.dumps(pacote.get('opcoes') or {}))
    if modo == 'tempo':
        from bioengine import tempo as T
        rel = T.analisar_tempo(dados, papeis, opcoes)
    elif modo == 'validacao':
        from bioengine import validacao as V
        rel = V.analisar_validacao(dados, papeis, opcoes)
    elif modo == 'forense':
        from bioengine import forense as F
        rel = F.analisar_forense(dados, papeis, opcoes)
    else:
        from bioengine import analisar
        rel = analisar(dados, papeis, opcoes)
    return json.loads(json.dumps(_clean(rel)))


# A MESMA regra de pacote-reproducao.js (tabelasDoResultado): mudar uma, mudar a outra.
ORDEM_COMPARACAO = ['tukey', 'ajustadas', 'misto', 'controle', 'equivalencia', 'dunn']


def escolher_comparacao(rel, opcoes):
    cm = rel.get('comparacao_medias') or {}
    pt = str(rel.get('posteste') or (opcoes or {}).get('posteste') or '').lower()
    ordem = [pt] + ORDEM_COMPARACAO if pt in ('snk', 'scott_knott') else ORDEM_COMPARACAO
    for k in ordem:
        if isinstance(cm.get(k), dict):
            return k, cm[k]
    a = rel.get('analise') or {}
    est = a.get('medias_estimadas') or a.get('proporcoes_estimadas')
    if isinstance(est, dict):
        return 'glm', {'medias': est, 'ordem': a.get('ordem'), 'letras': a.get('letras')}
    return '', None


def tabelas(rel, papeis, opcoes):
    a = rel.get('analise') or {}
    anova = None
    if isinstance(a.get('tabela_anova'), list):
        anova = {}
        for l in a['tabela_anova']:
            termo = 'covariavel' if str(l.get('fonte')).startswith('Covari') else str(l.get('fonte'))
            anova[termo] = {k: l.get(k) for k in ('gl', 'sq', 'qm', 'F', 'p')}
    chave, b = escolher_comparacao(rel, opcoes)
    medias = None
    if b is not None:
        vals = b.get('medias_exibicao') or b.get('medias') or b.get('medianas') or {}
        ordem = b.get('ordem') or sorted(vals)
        letras = b.get('letras') or {}
        ep = b.get('erros_padrao') or {}
        medias = [{'tratamento': t, 'media': vals.get(t), 'letra': letras.get(t) or '',
                   'erro_padrao': ep.get(t)} for t in ordem]
    return anova, medias, chave


def num(v):
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v) if math.isfinite(float(v)) else None
    s = str(v).strip()
    if s == '':
        return None
    try:
        f = float(s)
        return f if math.isfinite(f) else None
    except ValueError:
        return None


def igual(a, b):
    a, b = num(a), num(b)
    if a is None or b is None:
        return a is None and b is None
    return abs(a - b) <= max(TOL_ABS, TOL_REL * max(abs(a), abs(b)))


def comparar(anova_rel, medias_rel, anova_novo, medias_novo):
    difs = []
    if anova_rel is not None:
        if anova_novo is None:
            difs.append('a ANOVA não foi refeita')
        else:
            for l in anova_rel:
                t = l['termo']
                n = anova_novo.get(t)
                if n is None:
                    difs.append('ANOVA: fonte ' + t + ' não aparece na análise refeita')
                    continue
                for k in ('gl', 'sq', 'qm', 'F', 'p'):
                    if not igual(l.get(k), n.get(k)):
                        difs.append('ANOVA %s %s: relatório %s, refeito %s' % (t, k, l.get(k), n.get(k)))
    if medias_rel is not None:
        if medias_novo is None:
            difs.append('as médias não foram refeitas')
        else:
            novo = {m['tratamento']: m for m in medias_novo}
            ordem_nova = [m['tratamento'] for m in medias_novo]
            ordem_rel = [m['tratamento'] for m in medias_rel]
            if ordem_nova != ordem_rel:
                difs.append('ordem dos tratamentos: relatório %s, refeito %s' % (ordem_rel, ordem_nova))
            for m in medias_rel:
                n = novo.get(m['tratamento'])
                if n is None:
                    difs.append('médias: tratamento ' + m['tratamento'] + ' não aparece')
                    continue
                if not igual(m.get('media'), n.get('media')):
                    difs.append('média de %s: relatório %s, refeito %s' % (m['tratamento'], m.get('media'), n.get('media')))
                if (m.get('letra') or '') != (n.get('letra') or ''):
                    difs.append('letra de %s: relatório "%s", refeito "%s"' % (m['tratamento'], m.get('letra'), n.get('letra')))
                if m.get('erro_padrao') not in (None, '') and not igual(m.get('erro_padrao'), n.get('erro_padrao')):
                    difs.append('erro padrão de %s: relatório %s, refeito %s' % (m['tratamento'], m.get('erro_padrao'), n.get('erro_padrao')))
    return difs


def diferencas_json(a, b, caminho_='', saida=None, limite=12):
    """Folhas numéricas ou de texto que mudaram entre o resultado guardado e o refeito."""
    saida = [] if saida is None else saida
    if len(saida) >= limite:
        return saida
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(set(a) | set(b)):
            if k in ('trace',):
                continue
            if k not in a or k not in b:
                saida.append(caminho_ + '/' + k + ' (só de um lado)')
                continue
            diferencas_json(a[k], b[k], caminho_ + '/' + k, saida, limite)
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            saida.append(caminho_ + ' (tamanho %d x %d)' % (len(a), len(b)))
        for i, (x, y) in enumerate(zip(a, b)):
            diferencas_json(x, y, '%s[%d]' % (caminho_, i), saida, limite)
    elif isinstance(a, (int, float)) and not isinstance(a, bool) and isinstance(b, (int, float)) and not isinstance(b, bool):
        if not igual(a, b):
            saida.append('%s: %r x %r' % (caminho_, a, b))
    elif a != b:
        saida.append('%s: %r x %r' % (caminho_, str(a)[:60], str(b)[:60]))
    return saida


def escrever(anova, medias):
    pasta = caminho('resultado_reproduzido_python')
    os.makedirs(pasta, exist_ok=True)
    if anova is not None:
        with open(os.path.join(pasta, 'anova.csv'), 'w', encoding='utf-8-sig', newline='') as fh:
            w = csv.writer(fh)
            w.writerow(['termo', 'gl', 'sq', 'qm', 'F', 'p'])
            for t, l in anova.items():
                w.writerow([t] + [('' if l.get(k) is None else repr(float(l[k]))) for k in ('gl', 'sq', 'qm', 'F', 'p')])
    if medias is not None:
        with open(os.path.join(pasta, 'medias.csv'), 'w', encoding='utf-8-sig', newline='') as fh:
            w = csv.writer(fh)
            w.writerow(['tratamento', 'media', 'letra', 'erro_padrao'])
            for m in medias:
                w.writerow([m['tratamento'], '' if m['media'] is None else repr(float(m['media'])), m['letra'],
                            '' if m['erro_padrao'] is None else repr(float(m['erro_padrao']))])


def main():
    print('Agracta · reprodução da análise fora do app (Python)')
    print('Pasta: ' + RAIZ)
    integro = conferir_manifesto()
    with open(caminho('pacote_auditoria.json'), encoding='utf-8') as fh:
        pacote = json.load(fh)
    try:
        import numpy, scipy, pandas, patsy, statsmodels  # noqa: F401
    except ImportError as e:
        print('Falta biblioteca para rodar o motor: %s. Instale com: pip install numpy scipy pandas patsy statsmodels' % e)
        return 2
    import numpy, scipy, pandas, patsy, statsmodels  # noqa: F811
    print('Bibliotecas aqui: numpy %s, scipy %s, pandas %s, patsy %s, statsmodels %s' % (
        numpy.__version__, scipy.__version__, pandas.__version__, patsy.__version__, statsmodels.__version__))
    rel_guardado = pacote.get('resultado') or {}
    rel_novo = rodar_motor(pacote)
    if rel_novo.get('ok') is False:
        print('O motor recusou os dados: ' + str(rel_novo.get('erro')))
    anova_rel = ler_csv('resultado/anova.csv')
    medias_rel = ler_csv('resultado/medias.csv')
    anova_novo, medias_novo, chave = tabelas(rel_novo, pacote.get('papeis'), pacote.get('opcoes'))
    escrever(anova_novo, medias_novo)
    if anova_novo:
        print('\nANOVA refeita (fonte, GL, SQ, QM, F, p):')
        for t, l in anova_novo.items():
            print('  %-24s %s' % (t, '  '.join('' if l.get(k) is None else '%.6g' % l[k] for k in ('gl', 'sq', 'qm', 'F', 'p'))))
    if medias_novo:
        print('\nMédias refeitas (%s):' % (chave or '-'))
        for m in medias_novo:
            print('  %-24s %-14s %s' % (m['tratamento'], '' if m['media'] is None else '%.6g' % m['media'], m['letra']))
    difs = comparar(anova_rel, medias_rel, anova_novo, medias_novo)
    resto = diferencas_json(rel_guardado, rel_novo)
    print('')
    if anova_rel is None and medias_rel is None:
        print('Este pacote não tem tabela de ANOVA nem de médias; comparado só o resultado completo.')
        difs = resto
    if difs:
        print('DIFERENTE do relatório:')
        for d in difs:
            print('  - ' + d)
    else:
        print('MESMA TABELA: a ANOVA e as médias refeitas batem com o relatório.')
    if resto and difs is not resto:
        print('\nNo resultado completo, %s campo(s) diferiram além das tabelas (os primeiros):' % len(resto))
        for d in resto[:12]:
            print('  - ' + d)
    elif not resto:
        print('O resultado completo também bate, campo a campo.')
    return 0 if (not difs and integro) else 1


if __name__ == '__main__':
    sys.exit(main())
