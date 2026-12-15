#!/usr/bin/env python3
"""Sobe a versão do aplicativo em todos os lugares de uma vez.

Os atualizadores automáticos (Agrofit, EPPO) mudam dados que o aplicativo guarda
no aparelho, então precisam de um pacote novo. Antes eles subiam só o CACHE do
sw.js, e a conferência recusava: o número também está no runtime-status.js (o que
aparece no menu), no endereço dele no index.html e no sw.js, e no endereço do
sw.js no pwa-update.js. Com um só lugar mudado, a execução semanal parava no
"npm test" e o catálogo nunca chegava à revisão.

Uso: python3 tools/versao_app.py  (sobe um número e lista os arquivos mudados)
"""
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
    return nova


if __name__ == '__main__':
    print('Versão do aplicativo agora:', subir())
    print(' '.join(ARQUIVOS))
    sys.exit(0)
