# Triagem forense 2.1: não acusa dado honesto que a 2.0 acusava, e pega as cópias
# que ela deixava passar. Roda no Python/WASM entregue ao aparelho.
import numpy as np
from bioengine import forense as F

BLOCO = {"resposta": "y", "tratamento": "t", "repeticao": "b", "estrato": ["d"]}
DIC = {"resposta": "y", "tratamento": "t", "parcela": "b", "estrato": ["d"]}
PCT = {"tipo": "cont", "escala": "pct", "reamostras": 1000}

def triar(Y, op=PCT, papeis=BLOCO):
    d = {"y": [], "t": [], "b": [], "d": []}
    for k in range(Y.shape[0]):
        for t in range(Y.shape[1]):
            for r in range(Y.shape[2]):
                d["y"].append(float(Y[k, t, r])); d["t"].append("T%d" % (t + 1))
                d["b"].append(str(r + 1)); d["d"].append("AV%d" % (k + 1))
    rel = F.analisar_forense(d, papeis, op)
    assert rel["ok"], rel
    return rel, {a["chave"]: a for a in rel["achados"]}

def severidade(rng, nd=3, nt=8, nr=4, rho=0.8, linear=0.0):
    m = np.concatenate([[80], np.sort(rng.uniform(5, 48, nt - 1))])
    e = np.sqrt(rho) * rng.normal(size=(1, nt, nr)) + np.sqrt(1 - rho) * rng.normal(size=(nd, nt, nr))
    e = e + linear * (np.arange(nr) - (nr - 1) / 2)
    f = np.linspace(0.35, 1, nd) if nd > 1 else np.array([1.0])
    M = (m[None] * f[:, None])[..., None]
    return np.round(np.clip(M + 0.25 * np.sqrt(np.clip(M * (100 - M), 4, None)) * e, 0, 100))

# 1. fitotoxicidade: só dois tratamentos com sintoma, o resto zero
fito = np.zeros((1, 8, 4)); fito[0, 2] = [8, 10, 7, 9]; fito[0, 5] = [5, 6, 4, 5]
rel, a = triar(fito)
assert rel["veredito"]["flags"] == 0 and a["duplicatas"]["severidade"] in ("na", "clear"), a["duplicatas"]
# ... e bioensaio com tratamentos em 100% em todas as repetições
rng = np.random.default_rng(3)
mort = np.concatenate([rng.binomial(20, 0.1, (3, 1, 4)) * 5.0, rng.binomial(20, 0.6, (3, 3, 4)) * 5.0,
                       np.full((3, 4, 4), 100.0)], axis=1)
rel, a = triar(mort, {"tipo": "cont", "reamostras": 1000}, DIC)
assert a["duplicatas"]["severidade"] != "flag" and "não informam sobre cópia" in a["duplicatas"]["leitura"], a["duplicatas"]

# 2. cinco datas da mesma parcela e gradiente que cresce com o nível
acusados = sum(triar(severidade(np.random.default_rng(100 + i), nd=5, rho=0.95))[0]["veredito"]["flags"] > 0
               for i in range(12))
assert acusados <= 1, "%d de 12 estudos honestos com 5 datas acusados" % acusados
acusados = sum(triar(severidade(np.random.default_rng(200 + i), nd=1, linear=1.8))[0]["veredito"]["flags"] > 0
               for i in range(12))
assert acusados <= 1, "%d de 12 estudos com gradiente acusados" % acusados
g = np.array([80, 50, 30, 10, 5, 60, 20, 40.])[None, :, None] * np.array([.85, .95, 1.05, 1.15])[None, None, :]
assert triar(np.round(g))[1]["ordem"]["severidade"] != "flag", "gradiente proporcional ao nível virou ordenação"
# a mesma permutação vale para todas as datas: repetir a data não cria evidência
y1 = severidade(np.random.default_rng(9), nd=1)
p1 = triar(y1)[1]; p4 = triar(np.repeat(y1, 4, axis=0))[1]
assert abs(p1["bloco"]["p"] - p4["bloco"]["p"]) < 1e-9, (p1["bloco"], p4["bloco"])
assert abs(p1["ordem"]["p"] - p4["ordem"]["p"]) < 0.06, (p1["ordem"], p4["ordem"])

# 3. cópias
for i in range(4):
    base = severidade(np.random.default_rng(300 + i))
    y = base.copy(); y[2] = y[1]
    rel, a = triar(y)
    assert rel["veredito"]["nivel"] == "INVESTIGAR" and a["copia_datas"]["severidade"] == "flag", a["copia_datas"]
    assert "AV2 e AV3" in a["copia_datas"]["leitura"]
    y = base.copy(); y[:, :, 3] = y[:, :, 1]
    rel, a = triar(y)
    assert a["copia_rep"]["severidade"] == "flag" and "repetições 2 e 4" in a["copia_rep"]["leitura"], a["copia_rep"]
    y[:, :, 3] = np.clip(y[:, :, 1] + np.random.default_rng(i).integers(-1, 2, (3, 8)), 0, 100)
    assert triar(y)[1]["copia_rep"]["severidade"] in ("flag", "watch")
    # DIC: a repetição não é bloco, mas a cópia também aparece
    y = base.copy(); y[2] = y[1]
    a = triar(y, PCT, DIC)[1]
    assert a["copia_datas"]["severidade"] == "flag" and "bloco" not in a, a["copia_datas"]
# estande não muda de uma data para outra: no máximo atenção
est = np.repeat(np.round(np.random.default_rng(5).normal(12, 1.5, (1, 8, 4))), 2, axis=0)
a = triar(est, {"tipo": "cont", "estavel": True, "reamostras": 1000})[1]
assert a["copia_datas"]["severidade"] == "watch", a["copia_datas"]
# zero repetido entre datas não conta como cópia
assert triar(np.concatenate([fito, fito * 0]))[1].get("copia_datas", {"severidade": "na"})["severidade"] in ("na", "clear")
# uma data só: não há o que comparar
assert "copia_datas" not in triar(severidade(np.random.default_rng(1), nd=1))[1]

# 4. o texto não promete mais do que o teste sustenta
r = triar(severidade(np.random.default_rng(1)))[0]
txt = r["veredito"]["resumo"] + " ".join(x["leitura"] for x in r["achados"])
for proibido in ("campo real", "dados reais", "gerados sem referência", "mesmo molde"):
    assert proibido not in txt, proibido
print("Forense 2.1: fitotoxicidade, 100%, datas repetidas e gradiente sem acusação; cópia de data e de repetição detectada: OK")
