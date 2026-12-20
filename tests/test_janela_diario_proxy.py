# -*- coding: utf-8 -*-
"""Janela ambiental pelo caminho REAL do historico, e o dia a dia dos graus-dia.

O QUE ESTE TESTE PROTEGE

O teste antigo da janela (test_janela_proxy.py) troca do_clima_history por uma
funcao falsa que ja devolve o bloco "dia". O historico de verdade nao devolvia
esse bloco: a janela achava todo dia vazio e se declarava sem leitura nenhuma,
com a estacao funcionando. Aqui so a Ecowitt e falsa: do_clima_history roda
inteiro, no formato que a Ecowitt entrega (epoch -> valor).

E a janela passa a devolver o dia a dia ("diario"), que o app usa para contar
graus-dia com a base da cultura de cada estudo. Dia sem leitura nao entra no
dia a dia: ele fica nomeado em dias_sem_leitura e nunca vira zero.

Rodar: python3 tests/test_janela_diario_proxy.py
"""
import importlib.util, sys, os

spec = importlib.util.spec_from_file_location("proxy_diario", os.path.join(os.path.dirname(__file__), "..", "ndvi-proxy.py"))
proxy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(proxy)

falhas = [0]
passou = [0]


def ck(ok, nome):
    if ok:
        passou[0] += 1
        print("  ok    " + nome)
    else:
        falhas[0] += 1
        print("  FALHA " + nome)


def eq(a, b, nome):
    ck(a == b, nome + ("" if a == b else "  (obtido %r, esperado %r)" % (a, b)))


def perto(a, b, tol, nome):
    ok = a is not None and abs(a - b) <= tol
    ck(ok, nome + ("" if ok else "  (obtido %r, esperado ~%r)" % (a, b)))


# Tres dias. O do meio a estacao nao respondeu.
#   01/12: temperaturas 18, 24, 30 -> media 24, min 18, max 30; UR 60 e 80; chuva acumulada 0 -> 3,4
#   02/12: sem dados
#   03/12: temperaturas 20 e 26; UR 70; chuva 0
SERIES = {
    "2026-12-01": {
        "outdoor": {"temperature": {"unit": "\u2103", "list": {"1764558000": "18", "1764579600": "24", "1764601200": "30"}},
                    "humidity": {"unit": "%", "list": {"1764558000": "60", "1764601200": "80"}}},
        "rainfall": {"daily": {"unit": "mm", "list": {"1764558000": "0", "1764601200": "3.4"}}},
        "wind": {"wind_speed": {"unit": "km/h", "list": {"1764558000": "4"}},
                 "wind_gust": {"unit": "km/h", "list": {"1764558000": "12"}}},
        "solar_and_uvi": {"solar": {"unit": "W/m\u00b2", "list": {"1764558000": "300"}}},
    },
    "2026-12-03": {
        "outdoor": {"temperature": {"unit": "\u2103", "list": {"1764730800": "20", "1764752400": "26"}},
                    "humidity": {"unit": "%", "list": {"1764730800": "70"}}},
        "rainfall": {"daily": {"unit": "mm", "list": {"1764730800": "0"}}},
    },
}


def ecowitt_falso(caminho, params):
    dia = str(params.get("start_date", ""))[:10]
    if dia not in SERIES:
        raise RuntimeError("ECOWITT:sem dados")
    return SERIES[dia]


proxy.ecowitt_get = ecowitt_falso
proxy._janela_cache.clear()

print("\n--- O historico do dia, sem hora, traz o resumo que a janela le ---")
h = proxy.do_clima_history("AA:BB", "2026-12-01")
dia = h.get("dia") or {}
perto(dia.get("temp"), 24.0, 1e-9, "media do dia 24")
perto(dia.get("temp_max"), 30.0, 1e-9, "maxima 30")
perto(dia.get("temp_min"), 18.0, 1e-9, "minima 18")
perto(dia.get("humidity"), 70.0, 1e-9, "UR media 70")
perto(dia.get("rain_day"), 3.4, 1e-9, "chuva do dia 3,4 mm (o maior acumulado)")
perto(h["temp"]["value"], 24.0, 1e-9, "e o formato antigo continua igual (temp.value)")

print("\n--- A janela pelo caminho real: 3 dias, 1 sem leitura ---")
j = proxy.do_clima_janela("AA:BB", "2026-12-01", "2026-12-03")
eq(j["dias"], 3, "tres dias")
eq(j["dias_com_leitura"], 2, "dois com leitura (antes do conserto: zero)")
eq(j["dias_sem_leitura"], ["2026-12-02"], "o dia mudo vai nomeado")
perto(j["chuva_mm"], 3.4, 1e-9, "chuva 3,4 mm")
perto(j["temp_max"], 30.0, 1e-9, "maior pico 30")
perto(j["temp_min"], 18.0, 1e-9, "menor minima 18")

print("\n--- O dia a dia vem junto, so com os dias lidos ---")
d = j.get("diario")
ck(isinstance(d, list), "diario e uma lista")
eq([x["data"] for x in d], ["2026-12-01", "2026-12-03"], "so os dois dias com leitura, em ordem")
eq((d[0]["temp_max"], d[0]["temp_min"], d[0]["ur"], d[0]["chuva"]), (30.0, 18.0, 70.0, 3.4), "01/12 completo")
eq((d[1]["temp_max"], d[1]["temp_min"], d[1]["chuva"]), (26.0, 20.0, 0.0), "03/12 com chuva zero lida (zero de verdade)")
ck(all(x["data"] != "2026-12-02" for x in d), "o dia sem leitura NAO entra como zero")

print("\n--- Dia que a estacao devolve vazio continua sem leitura ---")
SERIES["2026-12-04"] = {}
proxy._janela_cache.clear()
j2 = proxy.do_clima_janela("AA:BB", "2026-12-03", "2026-12-04")
eq(j2["dias_sem_leitura"], ["2026-12-04"], "resposta vazia da Ecowitt nao vira dia lido")
eq(len(j2["diario"]), 1, "e nao aparece no dia a dia")

print("")
if falhas[0]:
    print("FALHA: %d de %d checagens" % (falhas[0], falhas[0] + passou[0]))
    sys.exit(1)
print("todas as %d checagens passaram" % passou[0])
