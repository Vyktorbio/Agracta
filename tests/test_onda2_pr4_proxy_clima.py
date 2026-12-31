# -*- coding: utf-8 -*-
"""Regressão Onda 2 / PR 4 (AE-15 e AE-16): validação estrita de data/hora em clima."""
import importlib.util
import os
import sys

spec = importlib.util.spec_from_file_location(
    "proxy", os.path.join(os.path.dirname(__file__), "..", "ndvi-proxy.py")
)
proxy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(proxy)

chamadas = []
def _ecowitt_proibido(*args, **kwargs):
    chamadas.append((args, kwargs))
    raise AssertionError("ecowitt_get não deve ser chamado com data/hora inválida")

proxy.ecowitt_get = _ecowitt_proibido

# AE-15: _epoch_de e do_clima_pos recusam hora/data inválidas com prefixo CLIMA: (HTTP 400)
for data, hora in [
    ("2026-01-01", "abc"),
    ("2026-01-01", "99:99"),
    ("2026-01-01", "24:00"),
    ("2026-01-01", "12:60"),
    ("data-invalida", "09:30"),
    ("2026-02-31", "09:30"),
]:
    for fn, nome in [
        (lambda d=data, h=hora: proxy._epoch_de(d, h), "_epoch_de"),
        (lambda d=data, h=hora: proxy.do_clima_pos("AA:BB:CC", d, h, 24), "do_clima_pos"),
        (lambda d=data, h=hora: proxy.do_clima_history("AA:BB:CC", d, h), "do_clima_history"),
    ]:
        try:
            fn()
        except RuntimeError as e:
            assert str(e).startswith("CLIMA:"), f"{nome}({data!r},{hora!r}): esperado prefixo CLIMA:, obteve {e!r}"
        else:
            raise AssertionError(f"{nome}({data!r},{hora!r}) deveria ter recusado")

assert not chamadas, f"ecowitt_get foi chamado indevidamente: {chamadas}"

# Sem hora (None ou '') continua permitido e marca hora_conhecida=False
proxy._chuva_serie_dia = lambda mac, dia: []
proxy._pos_cache.clear()
r_none = proxy.do_clima_pos("AA:BB:CC", "2026-01-01", None, 24)
assert r_none["hora"] is None and r_none["hora_conhecida"] is False
r_vazio = proxy.do_clima_pos("AA:BB:CC", "2026-01-01", "   ", 24)
assert r_vazio["hora"] is None and r_vazio["hora_conhecida"] is False

# Hora válida funciona sem erro
assert proxy._epoch_de("2026-01-01", "09:30") > proxy._epoch_de("2026-01-01", None)

print("OK: AE-15 e AE-16 validam data/hora estritamente antes de chamar Ecowitt")
