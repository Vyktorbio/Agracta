"""Os atualizadores automáticos (Agrofit, EPPO) sobem a versão em todos os lugares.

A execução semanal do Agrofit subia só o CACHE do sw.js; a conferência exige o
mesmo número no runtime-status.js, no index.html e no pwa-update.js, e parava no
npm test. Este teste sobe a versão numa cópia e confere as mesmas regras.
"""
import pathlib
import re
import shutil
import sys
import tempfile

RAIZ = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / 'tools'))
import versao_app  # noqa: E402


def numeros(d):
    sw = (d / 'sw.js').read_text()
    return {
        'CACHE': int(re.search(r"agracta-app-v(\d+)", sw)[1]),
        'sw runtime-status': int(re.search(r"runtime-status\.js\?v=(\d+)", sw)[1]),
        'VERSION': int(re.search(r"VERSION='(\d+)'", (d / 'runtime-status.js').read_text())[1]),
        'index runtime-status': int(re.search(r'runtime-status\.js\?v=(\d+)', (d / 'index.html').read_text())[1]),
        'pwa sw.js': int(re.search(r"sw\.js\?v=(\d+)", (d / 'pwa-update.js').read_text())[1]),
    }


with tempfile.TemporaryDirectory() as tmp:
    d = pathlib.Path(tmp)
    for nome in versao_app.ARQUIVOS:
        shutil.copy(RAIZ / nome, d / nome)
    antes = numeros(d)
    assert len(set(antes.values())) == 1, ('o repositório já começa com versões diferentes', antes)
    nova = versao_app.subir(d)
    depois = numeros(d)
    assert nova == list(antes.values())[0] + 1, nova
    assert set(depois.values()) == {nova}, depois
    # O resto dos arquivos não muda: só o número, nos lugares da versão.
    # (Mascarar só esses lugares: o sw.js tem outros números, como as fontes
    # "-500", que uma troca às cegas confundiria com a versão 500.)
    def mascarar(nome, texto):
        for arq, padrao in versao_app.LUGARES:
            if arq == nome:
                texto = re.sub(padrao, lambda m: m.group(1) + 'N' + m.group(3), texto)
        # A impressão digital dos arquivos que levam o número muda junto com ele.
        return re.sub(r"^var CONFERENCIA = .*$", 'var CONFERENCIA', texto, flags=re.M)
    for nome in versao_app.ARQUIVOS:
        a = mascarar(nome, (RAIZ / nome).read_text())
        b = mascarar(nome, (d / nome).read_text())
        assert a == b, nome + ' mudou além do número da versão'

    # Versões que já não concordam: recusa e não grava nada.
    rs = d / 'runtime-status.js'
    rs.write_text(rs.read_text().replace(f"VERSION='{nova}'", "VERSION='1'"))
    fotos = {n: (d / n).read_text() for n in versao_app.ARQUIVOS}
    try:
        versao_app.subir(d)
        raise AssertionError('subiu com versões diferentes')
    except ValueError:
        pass
    assert fotos == {n: (d / n).read_text() for n in versao_app.ARQUIVOS}, 'gravou algo ao recusar'

# Os dois workflows levam para a revisão todos os arquivos que a versão toca.
for wf in ('atualizar-agrofit.yml', 'atualizar-eppo.yml'):
    texto = (RAIZ / '.github/workflows' / wf).read_text()
    linha = next(l for l in texto.splitlines() if 'abrir-revisao.sh' in l)
    for nome in versao_app.ARQUIVOS:
        assert re.search(r'(^|\s)' + re.escape(nome) + r'(\s|$)', linha), (wf, nome)
    for script in ('agrofit-atualiza.py', 'eppo-atualiza.py'):
        s = (RAIZ / 'tools' / script).read_text()
        assert 'versao_app.subir(ROOT)' in s and "var CACHE = 'agracta-app-v" not in s, script

print('Versão dos atualizadores: sobe em todos os lugares juntos, recusa versões desencontradas, workflows levam os arquivos.')
