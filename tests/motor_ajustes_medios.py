# Itens médios da rodada de 26/12: SNK na subdividida, CL fora das doses testadas
# e teste tratamento × local quando a interação é forte.
import numpy as np
from bioengine.decide import analisar
from bioengine import subdividida

# 1. SNK do protocolo valia Tukey na subdividida. Referência: q(1-α; amplitude; gl).
med = {"A": 10.0, "B": 12.0, "C": 14.2, "D": 20.0}
t = subdividida.comparar(med, 4.0, 20, 6, .05, True, "tukey")
s = subdividida.comparar(med, 4.0, 20, 6, .05, True, "snk")
assert "SNK" in s["metodo"] and s["medias"] == med
sig = lambda r: {frozenset((c["g1"], c["g2"])) for c in r["comparacoes"] if c["significativo"]}
assert sig(t) <= sig(s), "o SNK nunca separa menos que o Tukey"
assert {c["amplitude"] for c in s["comparacoes"] if {c["g1"], c["g2"]} == {"A", "D"}} == {4}
rng = np.random.default_rng(2)
d = {"p": [], "s": [], "b": [], "y": []}
for b in range(4):
    for i in range(2):
        e = rng.normal(0, 1)
        for j in range(4):
            d["p"].append("P%d" % i); d["s"].append("S%d" % j); d["b"].append(str(b + 1))
            d["y"].append(30 + 2.2 * j + b + e + rng.normal(0, 1))
r = analisar(d, {"resposta": "y", "fatores": ["p", "s"], "fator_parcela": "p", "bloco": "b"},
             {"delineamento": "subdividida", "posteste": "snk", "tipo_resposta": "continua"})
assert r["ok"], r.get("erro")
assert "SNK" in str([v.get("metodo") for v in r["comparacao_medias"].values()]), r["comparacao_medias"].keys()

# 2. CL99 além da maior dose é extrapolação, e o resultado diz
dose = {"dose": ["1", "2", "4", "8"], "m": ["4", "9", "13", "17"], "n": ["20"] * 4}
r = analisar(dose, {"resposta": "m", "dose": "dose", "n_total": "n", "fatores": []},
             {"tipo_resposta": "binomial", "modelo": "auto"})
assert r["ok"], r.get("erro")
letais = {round(l["p"], 2): l for l in r["analise"]["doses_letais"]}
assert letais[.5]["extrapolada"] is False and letais[.99]["extrapolada"] is True, letais
assert any("CL99" in a and "fora das doses testadas" in a for a in r["avisos"] + r["analise"].get("avisos", [])), r["avisos"]

# 3. interação tratamento × local forte: o teste saía "indisponível" em ~10% dos ajustes
for semente in range(6):
    g = np.random.default_rng(40 + semente)
    d = {"t": [], "b": [], "l": [], "y": []}
    for l in range(5):
        ql, tl = g.normal(0, 3), g.normal(0, 4, 5)
        for b in range(4):
            qb = g.normal(0, 1)
            for k in range(5):
                d["t"].append("T%d" % k); d["b"].append(str(b + 1)); d["l"].append("L%d" % l)
                d["y"].append(50 + 3 * k + ql + tl[k] + qb + g.normal(0, 2))
    r = analisar(d, {"resposta": "y", "fatores": ["t"], "bloco": "b", "local": "l"},
                 {"modelo": "misto", "tipo_resposta": "continua"})
    assert r["ok"], r.get("erro")
    assert r["analise"]["interacao_local"]["p"] is not None and r["analise"]["interacao_local"]["p"] < .001, semente
print("Ajustes médios: SNK na subdividida, CL extrapolada avisada, tratamento × local sempre testado: OK")
