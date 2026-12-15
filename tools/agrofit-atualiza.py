#!/usr/bin/env python3
"""Atualiza a cópia aberta do Agrofit, preservando-a se a fonte vier incompleta.

Não toca nos itens nem nos protocolos do usuário. O workflow abre uma PR;
a atualização do catálogo só chega ao aplicativo após revisão e publicação.
"""
import json
import pathlib
import subprocess
import sys
import tempfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import versao_app  # noqa: E402  (tools/versao_app.py, mesmo quando carregado de outra pasta)

ROOT = pathlib.Path(__file__).resolve().parent.parent


def atualizar():
    names = ('agrofit.json', 'agrofit-culturas.json')
    with tempfile.TemporaryDirectory(prefix='agracta-agrofit-') as tmp:
        subprocess.run([sys.executable, str(ROOT / 'tools/agrofit-destila.py'), '--saida', tmp], check=True)
        antigos = [json.loads((ROOT / 'data' / name).read_text()) for name in names]
        novos = [json.loads((pathlib.Path(tmp) / name).read_text()) for name in names]
        if len(novos[0]['p']) < .8 * len(antigos[0]['p']):
            raise ValueError('O catálogo perdeu mais de 20% dos produtos. Revisar a fonte antes de substituir.')
        registros = {str(r[0]) for r in novos[0]['p']}
        if not registros or registros != set(novos[1]['p']):
            raise ValueError('Produtos e culturas não correspondem. Nada foi substituído.')
        def conteudo(x):
            return {k: v for k, v in x.items() if k != 'gerado'}
        if all(conteudo(a) == conteudo(n) for a, n in zip(antigos, novos)):
            print('O conteúdo do catálogo permanece igual.'); return
        for name in names:
            (ROOT / 'data' / name).write_bytes((pathlib.Path(tmp) / name).read_bytes())
        # O pacote novo leva a versão em todos os lugares (sw.js, runtime-status.js,
        # index.html, pwa-update.js): só o CACHE do sw.js fazia a conferência recusar.
        versao_app.subir(ROOT)
        print('Catálogo e cache preparados para revisão.')


if __name__ == '__main__':
    atualizar()
