"""Motor (estatistica/bioengine/doseresponse.py): o probit sem resposta natural
usava a covariância pela informação ESPERADA (IRLS do statsmodels). O PoloPlus e a
tela probit do laboratório usam a OBSERVADA. Com os dados do Schaefer (Robertson
et al., 2007, fig. 4.7) o EP da inclinação saía 0,281 em vez de 0,273 e os limites
de Fieller mudavam. Rodar: PYTHONPATH=estatistica python3 tests/motor_probit_ep.py"""
import warnings
warnings.filterwarnings("ignore")
from bioengine.doseresponse import analisar_dose_resposta as A

n = 0
def ok(c, m):
    global n
    assert c, m
    n += 1
    print("  ok    " + m)

dose = [0, 2, 3, 5, 10, 50]; mortos = [0, 15, 41, 39, 110, 119]; testados = [60, 60, 120, 60, 120, 120]
p = A(dose, mortos, testados, link="probit", probs=[0.1, 0.5, 0.9])
ok(abs(p["slope"] - 2.812) < 6e-4 and abs(p["intercepto"] + 1.622) < 6e-4, "Schaefer probit: intercepto e inclinação do PoloPlus")
ok(abs(p["slope_se"] - 0.273) < 6e-4, "Schaefer probit: EP da inclinação 0,273 (PoloPlus), não 0,281")
ref = [(1.321, .207, 2.247), (3.773, 2.198, 5.717), (10.777, 6.747, 50.379)]  # fig. 4.7, limites de 95%
for l, (d, li, ls) in zip(p["doses_letais"], ref):
    ok(abs(l["dose"] - d) < 1e-3 * d and abs(l["ic_inf"] - li) < 1.5e-3 * max(li, 1) and abs(l["ic_sup"] - ls) < 1.5e-3 * ls,
       "Schaefer probit DL%d: %.3f (%.3f–%.3f) como no PoloPlus" % (round(l["p"] * 100), d, li, ls))
g = A(dose, mortos, testados, link="logit", probs=[0.5])
ok(g["link"] == "logit" and g["slope"] > 0, "logit continua ajustando (ligação canônica, covariância igual nas duas formas)")
print("\n%d verificações ok" % n)
