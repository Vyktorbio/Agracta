# Triagem forense v2 — calibração e poder no Python/WASM entregue ao aparelho.
# Cada cenário honesto abaixo marcava INVESTIGAR com frequência na versão 1
# (limiares fixos): subdispersão de Poisson em contagem honesta, gradiente de
# campo lido como anomalia, severidade estimada a olho lida como fraude de dígito.
import numpy as np
from bioengine import forense as F
from bioengine.decide import analisar

PAP = {"resposta": "y", "tratamento": "trat", "repeticao": "rep", "estrato": ["est"]}

def estudo(rng, modo="honesto", grad=0.0, perda=False, nt=5, nrep=4, nd=3):
    d = {"trat": [], "rep": [], "y": [], "est": []}
    efb = rng.normal(0, 1, nrep)
    for k in range(nd):
        for i in range(nt):
            lam = 8 + i * 4 + k * 3
            s = np.sqrt(lam)
            for r in range(nrep):
                if modo == "visual":
                    real = np.clip(12 + i * 12 + k * 6 + efb[r] * 4 + rng.normal(0, 6), 0, 100)
                    v = round(real / 5) * 5
                elif modo == "apertado":          # inventado: repetições apertadas demais
                    v = round(lam + rng.normal(0, s * 0.3))
                elif modo == "copia":
                    v = rng.poisson(lam)
                else:
                    v = rng.poisson(max(lam + grad * s * (r - (nrep - 1) / 2), 0.2))
                d["trat"].append("T%d" % (i + 1)); d["rep"].append(str(r + 1))
                d["y"].append(float(max(0, v))); d["est"].append("D%d" % k)
    if modo == "copia":                            # T4 repete o conjunto de T1 em cada data
        n = nrep
        for k in range(nd):
            base = k * nt * n
            d["y"][base + 3 * n:base + 4 * n] = d["y"][base:base + n][::-1]
    if perda:
        d["y"][7] = float("nan")
    return d

def investigar(modo, tipo="count", it=20, **kw):
    rng = np.random.default_rng(11)
    n = 0
    for _ in range(it):
        rel = F.analisar_forense(estudo(rng, modo, **kw), PAP, {"tipo": tipo, "reamostras": 400})
        assert rel["ok"], rel
        n += rel["veredito"]["nivel"] == "INVESTIGAR"
    return n / it

# honestos: não podem virar INVESTIGAR (1 em 20 tolerado por acaso; o esperado é <1%)
for rot, kw in [("contagem", {}), ("gradiente forte", {"grad": 2.2}), ("parcela perdida", {"perda": True})]:
    t = investigar("honesto", **kw)
    assert t <= 1 / 20, ("honesto %s marcado INVESTIGAR em %.0f%%" % (rot, t * 100))
t = investigar("visual", tipo="cont")
assert t <= 1 / 20, "severidade visual honesta (passo de 5%%) marcada em %.0f%%" % (t * 100)

# fabricados: precisam ser pegos
assert investigar("apertado") >= 0.9, "contagem com repetições apertadas não foi detectada"
assert investigar("copia") >= 0.9, "bloco copiado entre tratamentos não foi detectado"

# reprodutibilidade: mesma entrada e mesma seed -> mesmos p-valores
d = estudo(np.random.default_rng(5))
a = F.analisar_forense(d, PAP, {"tipo": "count"})
b = F.analisar_forense(d, PAP, {"tipo": "count"})
assert [x["p"] for x in a["achados"]] == [x["p"] for x in b["achados"]]

# proporção com 0% e 100%: arco-seno, nunca logit (indefinido na fronteira)
sev = [0, 0, 0, 5, 5, 5, 10, 15, 30, 35, 40, 45, 55, 60, 65, 70, 85, 90, 95, 95, 95, 100, 100, 100]
rel = analisar({"tratamento": ["A"] * 8 + ["B"] * 8 + ["C"] * 8, "severidade": sev},
               {"resposta": "severidade", "fatores": ["tratamento"], "tipo_resposta": "proporcao"},
               {"alfa": 0.05, "tipo_resposta": "proporcao"})
assert rel["analise"]["transformacao"] == "arcsen√ (proporção 0–100)", rel["analise"]["transformacao"]

# Dossiê 4.7.2 (F02): leitura basal T0 toda em zero não é duplicidade. Num estrato
# sem variação, todo grupo repete o conjunto de todo outro por construção.
def com_t0(rng, copia=False, nt=8, nrep=4, nd=6):
    d = estudo(rng, "copia" if copia else "honesto", nt=nt, nrep=nrep, nd=nd)
    for t in range(nt):
        for r in range(nrep):
            d["trat"].append("T%d" % (t + 1)); d["rep"].append(str(r + 1))
            d["y"].append(0.0); d["est"].append("T0")
    return d

def dup(rel):
    return [a for a in rel["achados"] if a["chave"] == "duplicatas"][0]

n_alarme = 0
for _ in range(10):
    rel = F.analisar_forense(com_t0(np.random.default_rng(31 + _)), PAP, {"tipo": "count", "reamostras": 1000})
    a = dup(rel)
    assert a["executado"], a
    assert "T0" in a["leitura"] and "não foram alterados" in a["leitura"], a["leitura"]
    n_alarme += a["severidade"] in ("watch", "flag")
    assert rel["parametros"]["n_valores"] == 6 * 8 * 4 + 8 * 4, "o T0 continua nos dados"
assert n_alarme <= 1, "T0 sem variação ainda acusa duplicidade em %d de 10" % n_alarme

# medida contínua (o caso do dossiê, q ≈ 0,0025 antes): o nulo sorteia valores
# diferentes de zero no T0, então sem a exclusão os 28 pares iguais "destoavam"
def continuo_com_t0(rng, nt=8, nrep=4, nd=6):
    d = {"trat": [], "rep": [], "y": [], "est": []}
    for k in range(nd + 1):
        for t in range(nt):
            for r in range(nrep):
                v = 0.0 if k == 0 else round(float(np.clip(5 + t * 2 + k * 6 + rng.normal(0, 4), 0, 100)), 1)
                d["trat"].append("T%d" % (t + 1)); d["rep"].append(str(r + 1))
                d["y"].append(v); d["est"].append("T0" if k == 0 else "D%d" % k)
    return d
for sd in (3, 4, 5):
    a = dup(F.analisar_forense(continuo_com_t0(np.random.default_rng(sd)), PAP, {"tipo": "cont", "reamostras": 1000}))
    assert a["severidade"] == "clear", ("T0 contínuo acusado como duplicidade", a)

# ...e uma cópia de verdade em estrato informativo continua aparecendo
pegos = 0
for _ in range(10):
    rel = F.analisar_forense(com_t0(np.random.default_rng(71 + _), copia=True), PAP, {"tipo": "count", "reamostras": 1000})
    pegos += dup(rel)["severidade"] in ("watch", "flag")
assert pegos >= 9, "cópia entre tratamentos com T0 junto não foi detectada (%d de 10)" % pegos

# só T0: não há o que comparar, e o motivo é dito
d0 = {"trat": [], "rep": [], "y": [], "est": []}
for t in range(5):
    for r in range(4):
        d0["trat"].append("T%d" % (t + 1)); d0["rep"].append(str(r + 1)); d0["y"].append(0.0); d0["est"].append("T0")
a = dup(F.analisar_forense(d0, PAP, {"tipo": "count", "reamostras": 1000}))
assert not a["executado"] and "sem variação" in a["leitura"], a

# Rodada da 4.7.8 (F02): subdividida 4x4, AV 1 "Prévia" com 16 zeros e AV 2 com
# notas honestas. Os zeros davam dígito final 0, múltiplos de 5 e variâncias
# iguais como SINAL FORTE. Agora o estrato sem variação fica fora desses testes.
def previa_zerada(rng):
    d = {"trat": [], "rep": [], "y": [], "est": []}
    medias = [40, 22, 30, 12]
    for k, est in enumerate(["AV1 Prévia", "AV2"]):
        for t in range(4):
            for r in range(4):
                v = 0.0 if k == 0 else float(np.clip(round(medias[t] + rng.normal(0, 6)), 0, 100))
                d["trat"].append("T%d" % (t + 1)); d["rep"].append(str(r + 1)); d["y"].append(v); d["est"].append(est)
    return d
for sd in range(6):
    rel = F.analisar_forense(previa_zerada(np.random.default_rng(sd)), PAP, {"tipo": "cont", "reamostras": 1000})
    por = {a["chave"]: a for a in rel["achados"]}
    for k in ("digito", "heaping", "homog_var"):
        assert por[k]["severidade"] in ("clear", "na"), ("prévia zerada ainda acusa " + k, por[k])
    assert any("Prévia" in str(x) and "não foram alterados" in str(x) for x in rel.get("avisos", [])), rel.get("avisos")
# só a prévia zerada: os testes dizem por que não rodaram
rel = F.analisar_forense(d0, PAP, {"tipo": "cont", "reamostras": 1000})
por = {a["chave"]: a for a in rel["achados"]}
assert not por["homog_var"]["executado"] and "sem variação" in por["homog_var"]["leitura"], por["homog_var"]

# o resumo não diz mais que o padrão "não se explica por acaso"
import inspect
assert "não se explica por acaso" not in inspect.getsource(F)
print("T0 sem variação fora da duplicidade, cópia real detectada, motivo explícito: OK")
