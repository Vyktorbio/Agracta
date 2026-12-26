# Pacote de reprodução (ZIP no jeito do RO-Crate) — o teste é o da tarefa:
# abrir FORA do Agracta e obter a mesma tabela do relatório.
#
# Para cada cenário: roda o motor como o app roda, monta o ZIP com o mesmo
# código do aparelho (estatistica/pacote-reproducao.js, via Node), extrai numa
# pasta nova e roda lá dentro:
#   - reproduzir/reproduzir.py (o motor guardado no ZIP)  -> tem de dizer MESMA TABELA
#   - reproduzir/reproduzir.R  (R puro, quando há Rscript) -> idem, nas rotas que cobre
# E confere o ZIP: o manifesto bate, o RO-Crate lista cada arquivo com o SHA-256,
# a ordem das linhas e o croqui vão nos dados.
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import warnings
import zipfile

warnings.filterwarnings("ignore")
from bioengine import analisar

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEM_R = shutil.which("Rscript") is not None
TEM_NODE = shutil.which("node") is not None


def limpo(o):
    import math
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
    if isinstance(o, np.ndarray):
        return [limpo(x) for x in o.tolist()]
    if isinstance(o, dict):
        return {str(k): limpo(v) for k, v in o.items()}
    if isinstance(o, (list, tuple, set)):
        return [limpo(x) for x in o]
    return str(o)


def pacote_de(colunas, papeis, opcoes, nome):
    dados = {k: list(v) for k, v in colunas.items()}
    rel = json.loads(json.dumps(limpo(analisar(json.loads(json.dumps(dados)), dict(papeis), dict(opcoes)))))
    assert rel.get("ok") is not False, (nome, rel.get("erro"))
    return {
        "metadata": {"record_id": "TESTE-" + nome, "modo": "analise", "engine_version": "teste",
                     "formato": "BioEnsaio audit package v2", "identificacao": {"estudo": nome, "responsavel": "Teste"},
                     "dados": {"nomes_colunas": list(colunas.keys())}},
        "dados": dados, "papeis": papeis, "opcoes": opcoes, "resultado": rel,
    }, rel


def montar_e_rodar(nome, pacote, parcelas=None, espera_r=True):
    pasta = tempfile.mkdtemp(prefix="reproducao-")
    entrada = os.path.join(pasta, "entrada.json")
    with open(entrada, "w", encoding="utf-8") as fh:
        json.dump({"pacote": pacote, "parcelas": parcelas}, fh)
    zarq = os.path.join(pasta, "pacote.zip")
    subprocess.run(["node", os.path.join(RAIZ, "tests", "_montar_pacote_reproducao.cjs"), entrada, zarq],
                   check=True, capture_output=True)
    destino = os.path.join(pasta, "extraido")
    os.makedirs(destino)
    with zipfile.ZipFile(zarq) as z:
        assert z.testzip() is None, "ZIP corrompido"
        nomes = z.namelist()
        z.extractall(destino)
    raiz = os.path.join(destino, nomes[0].split("/")[0])
    # o ZIP: manifesto e RO-Crate
    crate = json.load(open(os.path.join(raiz, "ro-crate-metadata.json"), encoding="utf-8"))
    assert crate["@context"] == "https://w3id.org/ro/crate/1.1/context"
    grafo = {e["@id"]: e for e in crate["@graph"]}
    assert grafo["ro-crate-metadata.json"]["about"] == {"@id": "./"}
    partes = [p["@id"] for p in grafo["./"]["hasPart"]]
    for p in ("pacote_auditoria.json", "dados/dados_brutos.csv", "reproduzir/reproduzir.R",
              "reproduzir/reproduzir.py", "reproduzir/bioengine/decide.py", "sistema/versoes.json"):
        assert p in partes, (nome, p)
        with open(os.path.join(raiz, p), "rb") as fh:
            assert grafo[p]["sha256"] == hashlib.sha256(fh.read()).hexdigest(), (nome, p)
    assert grafo["#agracta"]["version"] == "9.9.9"
    with open(os.path.join(raiz, "reproduzir", "bioengine", "anova.py"), "rb") as a, \
            open(os.path.join(RAIZ, "estatistica", "bioengine", "anova.py"), "rb") as b:
        assert a.read() == b.read(), "motor no ZIP difere do motor do app"
    # FORA do app: a cópia do motor no ZIP, com o diretório atual na pasta extraída
    py = subprocess.run([sys.executable, os.path.join(raiz, "reproduzir", "reproduzir.py")],
                        cwd=raiz, capture_output=True, text=True, env={k: v for k, v in os.environ.items() if k != "PYTHONPATH"})
    assert py.returncode == 0 and "MESMA TABELA" in py.stdout, (nome, py.stdout[-1500:], py.stderr[-1500:])
    saida_r = None
    if TEM_R:
        r = subprocess.run(["Rscript", os.path.join("reproduzir", "reproduzir.R")], cwd=raiz,
                           capture_output=True, text=True)
        saida_r = r.stdout + r.stderr
        assert r.returncode == 0, (nome, saida_r[-2000:])
        if espera_r:
            assert "MESMA TABELA" in r.stdout, (nome, saida_r[-2000:])
        else:
            assert "fora do alcance" in r.stdout, (nome, saida_r[-2000:])
    shutil.rmtree(pasta, ignore_errors=True)
    return raiz, saida_r


if not TEM_NODE:
    print("PULADO: sem node para montar o ZIP")
    sys.exit(0)

# 1. DBC balanceado (exemplo de severidade do app) + croqui do Agracta
trats = ["Testemunha"] * 4 + ["T1"] * 4 + ["T2"] * 4 + ["T3"] * 4
blocos = [1, 2, 3, 4] * 4
sev = [78.5, 82.1, 80.0, 79.3, 45.2, 48.1, 44.0, 46.7, 12.3, 14.0, 11.8, 13.1, 9.5, 8.2, 10.1, 7.9]
pac, rel = pacote_de({"tratamento": trats, "bloco": [str(b) for b in blocos], "severidade": sev},
                     {"resposta": "severidade", "fatores": ["tratamento"], "bloco": "bloco"},
                     {"tipo_resposta": "proporcao", "maior_melhor": False}, "dbc")
assert rel["comparacao_medias"]["tukey"]["ordem"][0] == "T3"
parcelas = [{"tratamento": t, "repeticao": str(r), "posicao": p, "campo": str(100 * r + p)}
            for r in range(1, 5) for p, t in enumerate(["T2", "Testemunha", "T3", "T1"][r - 1:] + ["T2", "Testemunha", "T3", "T1"][:r - 1], start=1)]
montar_e_rodar("dbc", pac, parcelas)

# conferência do CSV de dados: ordem e código de campo
pasta = tempfile.mkdtemp()
ent = os.path.join(pasta, "e.json")
json.dump({"pacote": pac, "parcelas": parcelas}, open(ent, "w"))
subprocess.run(["node", os.path.join(RAIZ, "tests", "_montar_pacote_reproducao.cjs"), ent, os.path.join(pasta, "z.zip")], check=True, capture_output=True)
with zipfile.ZipFile(os.path.join(pasta, "z.zip")) as z:
    csvtxt = z.read("TESTE-dbc/dados/dados_brutos.csv").decode("utf-8-sig").splitlines()
    assert csvtxt[0] == "ordem,parcela_campo,parcela_posicao,tratamento,bloco,severidade", csvtxt[0]
    assert csvtxt[1].startswith("1,102,2,Testemunha,1,78.5"), csvtxt[1]
    assert csvtxt[16].startswith("16,"), csvtxt[16]
    croqui = z.read("TESTE-dbc/dados/ordem_parcelas.csv").decode("utf-8-sig").splitlines()
    assert croqui[1] == "1,1,101,T2,", croqui[1]
    anova = z.read("TESTE-dbc/resultado/anova.csv").decode("utf-8-sig").splitlines()
    assert anova[1].startswith("F1,tratamento,3,"), anova[1]
shutil.rmtree(pasta)

# 2. DIC desbalanceado (falta uma parcela): Tukey-Kramer
pac, rel = pacote_de({"isolado": ["C"] * 4 + ["A"] * 3 + ["B"] * 4 + ["D"] * 4,
                      "diametro": [85.2, 84.1, 86.0, 85.5, 42.1, 40.5, 43.0, 38.5, 39.1, 37.8, 38.9, 15.2, 16.1, 14.8, 15.9]},
                     {"resposta": "diametro", "fatores": ["isolado"]}, {"tipo_resposta": "continua"}, "dic")
assert "ajustadas" in rel["comparacao_medias"], rel["comparacao_medias"].keys()
montar_e_rodar("dic", pac)

# 3. Fatorial 2 x 3 em blocos (interação, tipo II)
import random
random.seed(7)
fa, fb, bl, yy = [], [], [], []
for b in range(1, 4):
    for a in ("A1", "A2"):
        for c in ("B1", "B2", "B3"):
            fa.append(a); fb.append(c); bl.append(str(b))
            yy.append(round(10 + (3 if a == "A2" else 0) + {"B1": 0, "B2": 2, "B3": 5}[c] + (1.5 if a == "A2" and c == "B3" else 0) + random.gauss(0, 0.8) + b * 0.3, 2))
pac, rel = pacote_de({"cultivar": fa, "dose": fb, "bloco": bl, "prod": yy},
                     {"resposta": "prod", "fatores": ["cultivar", "dose"], "bloco": "bloco"},
                     {"tipo_resposta": "continua", "transformar_auto": False}, "fatorial")
montar_e_rodar("fatorial", pac)

# 4. Contagem com transformação adotada pelo app
cont = {"T0": [120, 95, 140, 160, 101], "T1": [30, 44, 25, 39, 52], "T2": [5, 9, 3, 12, 6], "T3": [1, 2, 0, 3, 1]}
pac, rel = pacote_de({"trat": [k for k in cont for _ in cont[k]], "rep": [str(i + 1) for _ in cont for i in range(5)],
                      "insetos": [v for k in cont for v in cont[k]]},
                     {"resposta": "insetos", "fatores": ["trat"], "bloco": "rep"},
                     {"tipo_resposta": "continua", "maior_melhor": False}, "transformada")
assert rel["analise"].get("transformacao"), rel["analise"].get("transformacao")
montar_e_rodar("transformada", pac)

# 5. SNK escolhido: R confere ANOVA e médias; letras ficam com o Python
pac, rel = pacote_de({"tratamento": trats, "bloco": [str(b) for b in blocos], "severidade": sev},
                     {"resposta": "severidade", "fatores": ["tratamento"], "bloco": "bloco"},
                     {"tipo_resposta": "proporcao", "posteste": "snk"}, "snk")
assert "snk" in rel["comparacao_medias"]
montar_e_rodar("snk", pac)

# 6. ANCOVA (Montgomery, fibra)
y = {'M1': [36, 41, 39, 42, 49], 'M2': [40, 48, 39, 45, 44], 'M3': [35, 37, 42, 34, 32]}
x = {'M1': [20, 25, 24, 25, 32], 'M2': [22, 28, 22, 30, 28], 'M3': [21, 23, 26, 21, 15]}
pac, rel = pacote_de({"maq": [k for k in y for _ in y[k]], "y": [a for k in y for a in y[k]], "diam": [a for k in x for a in x[k]]},
                     {"resposta": "y", "fatores": ["maq"], "covariavel": "diam"},
                     {"tipo_resposta": "continua", "transformar_auto": False}, "ancova")
montar_e_rodar("ancova", pac)

# 7. Proporção x de n (GLM binomial): fora do R, o Python reproduz
pac, rel = pacote_de({"produto": ["Testemunha"] * 3 + ["Fung_A"] * 3 + ["Fung_B"] * 3, "n": [25] * 9,
                      "afetados": [3, 4, 2, 20, 22, 19, 12, 14, 11]},
                     {"resposta": "afetados", "n_total": "n", "fatores": ["produto"]}, {}, "x_de_n")
montar_e_rodar("x_de_n", pac)

# contagem em DBC com produto que zera a praga: o erro vem dos que variam, e o R refaz
tz = [t for t in ("T1", "T2", "T3", "T4") for _ in range(4)]
pac, rel = pacote_de({"t": tz, "b": ["1", "2", "3", "4"] * 4,
                      "insetos": [52, 47, 61, 55, 0, 0, 0, 0, 12, 15, 9, 11, 30, 26, 33, 28]},
                     {"resposta": "insetos", "fatores": ["t"], "bloco": "b"},
                     {"tipo_resposta": "contagem", "maior_melhor": False}, "zerado")
assert rel["analise"]["fora_do_erro"] == ["T2"]
montar_e_rodar("zerado", pac)
# só a testemunha varia: erro de dentro do tratamento
pac, rel = pacote_de({"t": tz[:12], "b": ["1", "2", "3", "4"] * 3, "insetos": [52, 47, 61, 55] + [0] * 8},
                     {"resposta": "insetos", "fatores": ["t"], "bloco": "b"},
                     {"tipo_resposta": "contagem", "maior_melhor": False}, "um_varia")
assert rel["analise"]["modo_erro"] == "dentro"
montar_e_rodar("um_varia", pac)

print("ok: pacote de reprodução refeito fora do app" + ("" if TEM_R else " (sem Rscript: só o Python conferido)"))
