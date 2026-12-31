"""Regressão Onda 1 / PR 3 (ES-05): separadores de milhar PT-BR/EN no motor Python."""
from bioengine import analisar
from bioengine.anova import _numeros
from bioengine.detect import _numerico

arr, frac = _numerico(["1.234,5", "-1.250,0", "1,234.5", "1.234.567", "1.234"])
assert arr.tolist() == [1234.5, -1250.0, 1234.5, 1234567.0, 1.234], arr.tolist()
assert frac == 1.0, frac

cov = _numeros(["1.234,5", "2,5", "1,234.5", "1.234.567"])
assert cov.tolist() == [1234.5, 2.5, 1234.5, 1234567.0], cov.tolist()

dados = {
    "tratamento": ["Test", "Test", "Test", "ProdA", "ProdA", "ProdA", "ProdB", "ProdB", "ProdB"],
    "bloco": ["1", "2", "3", "1", "2", "3", "1", "2", "3"],
    "severidade": ["1.234,5", "1.250,0", "1.210,5", "450,2", "460,8", "440,0", "800,0", "815,5", "795,2"],
}
papeis = {"resposta": "severidade", "fatores": ["tratamento"], "bloco": "bloco"}
rel = analisar(dados, papeis, {"alfa": 0.05})
assert rel["ok"] is True, rel
medias = rel["comparacao_medias"]["tukey"]["medias_exibicao"]
assert abs(medias["Test"] - (1234.5 + 1250.0 + 1210.5) / 3) < 1e-6, medias
assert abs(medias["ProdA"] - (450.2 + 460.8 + 440.0) / 3) < 1e-6, medias
assert abs(medias["ProdB"] - (800.0 + 815.5 + 795.2) / 3) < 1e-6, medias

print("OK: detect._numerico, anova._numeros e analisar() DBC com milhar PT-BR/EN")
