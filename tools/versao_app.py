#!/usr/bin/env python3
"""Sobe a versão do aplicativo em todos os lugares de uma vez.

Os atualizadores automáticos (Agrofit, EPPO) mudam dados que o aplicativo guarda
no aparelho, então precisam de um pacote novo. Antes eles subiam só o CACHE do
sw.js, e a conferência recusava: o número também está no runtime-status.js (o que
aparece no menu), no endereço dele no index.html e no sw.js, e no endereço do
sw.js no pwa-update.js. Com um só lugar mudado, a execução semanal parava no
"npm test" e o catálogo nunca chegava à revisão.

Uso: python3 tools/versao_app.py                (sobe um número e lista os arquivos mudados)
     python3 tools/versao_app.py --conferencia  (só refaz a lista CONFERENCIA do sw.js)

A lista CONFERENCIA guarda a impressão digital de cada arquivo que o aparelho
guarda, para a versão nova reaproveitar o que não mudou. Rode por último, depois
de mudar os arquivos. Subir a versão já refaz a lista.
"""
import hashlib
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

# (arquivo, padrão com o número no grupo 2). Cada um precisa aparecer uma vez só.
LUGARES = (
    ('sw.js', r"(var CACHE = 'agracta-app-v)(\d+)(';)"),
    ('sw.js', r"('\./runtime-status\.js\?v=)(\d+)(')"),
    ('runtime-status.js', r"(VERSION=')(\d+)(')"),
    ('index.html', r'(src="runtime-status\.js\?v=)(\d+)(")'),
    ('pwa-update.js', r"(swUrl='sw\.js\?v=)(\d+)(')"),
)

ARQUIVOS = tuple(dict.fromkeys(nome for nome, _ in LUGARES))


def conferencia(raiz=ROOT):
    """Refaz no sw.js a impressão digital (SHA-256, 16 primeiros dígitos) de cada arquivo guardado."""
    raiz = pathlib.Path(raiz)
    sw = (raiz / 'sw.js').read_text()
    lista = re.search(r'var ASSETS\s*=\s*\[(.*?)\];', sw, re.S)
    if not lista:
        return 0
    velha = re.search(r'^var CONFERENCIA = (\{.*\});$', sw, re.M)
    velha = json.loads(velha[1]) if velha else {}
    tabela = {}
    for url in re.findall(r"'([^']+)'", re.sub(r'/\*.*?\*/', '', lista[1], flags=re.S)):
        arquivo = raiz / re.sub(r'[?#].*$', '', url)
        if arquivo.is_file():
            tabela[url] = hashlib.sha256(arquivo.read_bytes()).hexdigest()[:16]
        elif url in velha:  # cópia parcial do repositório: não esquece o que já sabia
            tabela[url] = velha[url]
    linha = 'var CONFERENCIA = ' + json.dumps(tabela, separators=(',', ':')) + ';'
    novo, n = re.subn(r'^var CONFERENCIA = \{.*\};$', lambda _: linha, sw, count=1, flags=re.M)
    if n:
        (raiz / 'sw.js').write_text(novo)
    return len(tabela) if n else 0


def subir(raiz=ROOT):
    """Sobe a versão em um. Recusa sem gravar nada se os lugares não concordam."""
    raiz = pathlib.Path(raiz)
    textos = {nome: (raiz / nome).read_text() for nome in ARQUIVOS}
    atuais = set()
    for nome, padrao in LUGARES:
        achados = re.findall(padrao, textos[nome])
        if len(achados) != 1:
            raise ValueError(f'{nome}: a versão aparece {len(achados)} vezes, esperava 1.')
        atuais.add(int(achados[0][1]))
    if len(atuais) != 1:
        raise ValueError('As versões não concordam entre si: ' + ', '.join(map(str, sorted(atuais))) + '. Nada foi mudado.')
    nova = atuais.pop() + 1
    for nome, padrao in LUGARES:
        textos[nome] = re.sub(padrao, lambda m: m[1] + str(nova) + m[3], textos[nome], count=1)
    for nome in ARQUIVOS:
        (raiz / nome).write_text(textos[nome])
    conferencia(raiz)
    return nova


if __name__ == '__main__':
    if '--conferencia' in sys.argv[1:]:
        print('Arquivos conferidos no sw.js:', conferencia())
        sys.exit(0)
    print('Versão do aplicativo agora:', subir())
    print(' '.join(ARQUIVOS))
    sys.exit(0)
