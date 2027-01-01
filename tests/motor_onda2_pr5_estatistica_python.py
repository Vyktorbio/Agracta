"""Testes de regressão da Onda 2 / PR 5 (EP-01 a EP-11)."""
import json
import os
import subprocess
import sys
import tempfile
import warnings

warnings.filterwarnings("ignore")

import numpy as np
import statsmodels.formula.api as smf

from bioengine import anova as anova_mod
from bioengine import decide, detect, doseresponse, forense, glmcount, tempo, validacao

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, "estatistica", "reproducao"))
import reproduzir


def test_ep01_hauck_donner():
    r_bin = decide.analisar(
        {"y": [0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 0, 1], "t": ["Zero"] * 4 + ["Cem"] * 4 + ["Meio"] * 4},
        {"resposta": "y", "fatores": ["t"]},
        {},
    )
    assert r_bin["ok"], r_bin
    ab = r_bin["analise"]
    assert ab["separacao"] is True, ab
    assert ab["letras"]["Zero"] != ab["letras"]["Cem"], ab["letras"]
    assert any(a for a in r_bin["avisos"] if "Hauck-Donner" in a or "separação" in a.lower()), r_bin["avisos"]

    rp = glmcount.glm_proporcao([0, 0, 10, 10, 20, 20], [20] * 6, ["A", "A", "B", "B", "C", "C"])
    assert rp["separacao"] is True, rp
    assert rp["letras"]["A"] != rp["letras"]["C"], rp["letras"]
    par_ac = next(c for c in rp["comparacoes"] if {c["g1"], c["g2"]} == {"A", "C"})
    assert par_ac["significativo"] is True and par_ac["metodo"] == "razao_verossimilhanca", par_ac

    rc = glmcount.glm_contagem(
        [50, 48, 55, 52, 45, 0, 0, 0, 0, 0, 20, 22, 18, 25, 19],
        ["Ctrl"] * 5 + ["Zero"] * 5 + ["Mid"] * 5,
    )
    assert rc["separacao"] is True, rc
    assert rc["letras"]["Ctrl"] != rc["letras"]["Zero"], rc["letras"]
    par_cz = next(c for c in rc["comparacoes"] if {c["g1"], c["g2"]} == {"Ctrl", "Zero"})
    assert par_cz["significativo"] is True and par_cz["ep_link"] is None, par_cz


def test_ep02_ancova_fatorial_paralelismo():
    rng = np.random.default_rng(42)
    f1 = np.repeat(["A1", "A2"], 10)
    f2 = np.tile(np.repeat(["B1", "B2"], 5), 2)
    cov = rng.normal(10.0, 3.0, 20)
    y = 5.0 + (f1 == "A2") * 3.0 + (f2 == "B2") * 4.0 + ((f1 == "A2") & (f2 == "B2")) * 20.0 + 1.0 * cov + rng.normal(0, 1.0, 20)
    r = anova_mod.anova(y, [f1, f2], covariavel=cov, transformar_auto=False)
    assert r.get("ok") is not False, r
    par = r["covariavel"]["paralelismo"]
    assert par["gl"] == 3.0, par
    assert par["F"] >= 0.0, par
    df = r["_df"]
    m_red = r["_modelo"]
    m_full = smf.ols("y ~ C(F1)*C(F2)*covariavel", data=df).fit()
    F_ref, p_ref, gl_ref = m_full.compare_f_test(m_red)
    assert abs(par["F"] - float(F_ref)) < 1e-9, (par, F_ref)
    assert abs(par["p"] - float(p_ref)) < 1e-9, (par, p_ref)
    assert abs(par["gl"] - float(gl_ref)) < 1e-9, (par, gl_ref)


def test_ep03_isolar_sem_residuo():
    r = anova_mod.anova(
        [0, 0, 0, 1, 2, 3, 1, 2, 3],
        [["T1"] * 3 + ["T2"] * 3 + ["T3"] * 3],
        bloco=["B1", "B2", "B3"] * 3,
        isolar_sem_variacao=True,
        transformar_auto=False,
    )
    assert r["ok"] is False and "variação residual" in r["erro"].lower(), r


def test_ep04_dose_resposta_binaria_link_auto():
    try:
        doseresponse._link_obj("auto")
        raise AssertionError("deveria rejeitar ligação inválida 'auto'")
    except ValueError:
        pass
    doses = [0.5, 1, 2, 4, 8, 16]
    dados = {"dose": [], "y": [], "g": []}
    for grp, mult in [("G1", 0.0), ("G2", 1.2)]:
        for d in doses:
            for i in range(10):
                p = 1.0 / (1.0 + np.exp(-(-2.0 + mult + 2.0 * np.log10(d))))
                dados["dose"].append(d)
                dados["y"].append(1 if (i + 0.5) / 10.0 < p else 0)
                dados["g"].append(grp)
    r = decide.analisar(dados, {"resposta": "y", "dose": "dose", "fatores": ["g"]}, {"link": "auto"})
    assert r["ok"], r
    curvas = r["analise"]["curvas"]
    assert len(curvas) == 2
    assert curvas[0]["link"] == curvas[1]["link"] and curvas[0]["link"] in ("probit", "logit"), curvas
    assert "comparacao" in r["analise"], r.get("avisos")


def test_ep05_detect_decimais_grandes():
    d = detect.detectar_resposta([100000.4, 100000.2, 100000.8, 100001.3])
    assert d["tipo"] == "continua", d


def test_ep06_validacao_reprodutibilidade_por_nivel():
    conc = [10, 10, 10, 10, 10, 10, 50, 50, 50, 50, 50, 50, 100, 100, 100, 100, 100, 100]
    analista = (["A"] * 3 + ["B"] * 3) * 3
    y = [
        10.0, 10.04, 9.96, 10.02, 10.05, 9.98,
        50.0, 50.2, 49.8, 50.1, 50.3, 49.9,
        100.0, 100.4, 99.6, 100.2, 100.5, 99.7,
    ]
    r = validacao.analisar_validacao(
        {"y": y, "conc": conc, "analista": analista},
        {"resposta": "y", "concentracao": "conc", "analista": "analista"},
        {"horwitz_c": 1e-6},
    )
    assert r["ok"], r
    rep = r["precisao"]["reprodutibilidade"]
    assert rep["aplicavel"] is True and rep["cv_R"] < 2.0, rep
    assert r["horwitz"]["HorRat"] < 0.5, r["horwitz"]


def test_ep07_tempo_2_repeticoes():
    dados = {
        "trat": ["Ctrl", "Ctrl", "T1", "T1", "T2", "T2"],
        "rep": ["1", "2", "1", "2", "1", "2"],
        "t": [3, 3, 3, 3, 3, 3],
        "nt": [100] * 6,
        "nv": [98, 96, 50, 52, 5, 3],
    }
    r = tempo.analisar_tempo(
        dados,
        {"tratamento": "trat", "repeticao": "rep", "tempo": "t", "n_total": "nt", "n_vivos": "nv"},
        {"controle_neg": "Ctrl"},
    )
    assert r["ok"], r
    lm = r["letras_mortalidade"][0]
    assert lm["metodo"].startswith("ANOVA + Tukey"), lm
    assert lm["p_levene"] is None, lm
    assert lm["letras"]["Ctrl"] != lm["letras"]["T2"], lm["letras"]


def test_ep08_covariavel_inf():
    r = decide.analisar(
        {"y": [10.1, 11.5, 12.2, 20.3, 21.1, 22.5], "t": ["A"] * 3 + ["B"] * 3, "cov": [1, 2, "inf", 4, 5, 6]},
        {"resposta": "y", "fatores": ["t"], "covariavel": "cov"},
        {"transformar_auto": False},
    )
    assert r["ok"] is False and "infinito" in r["erro"].lower(), r


def test_ep09_contagem_negativa_e_escala_fixa():
    r_neg = decide.analisar(
        {"y": [-2, -1, 0, 5, 6, 7], "t": ["A"] * 3 + ["B"] * 3},
        {"resposta": "y", "fatores": ["t"], "tipo_resposta": "contagem"},
        {"transformar_auto": False},
    )
    assert r_neg["ok"] is False and "negativ" in r_neg["erro"].lower(), r_neg

    r_const = anova_mod.anova(
        [100, 101, 102, 100, 105, 110],
        [["A"] * 3 + ["B"] * 3],
        escala_fixa=decide.ESCALA_X_DE_N,
        transformar_auto=False,
    )
    assert r_const["ok"] is False and "variação residual" in r_const["erro"].lower(), r_const


def test_ep10_forense_ordem_estratos():
    ruido = np.array([
        [1.2, -0.5, 0.3, -1.0],
        [-0.8, 1.4, -0.2, -0.4],
        [0.4, -0.9, 1.1, -0.6],
        [-0.7, 0.2, -1.3, 1.8],
    ])
    trats = ["T1", "T2", "T3", "T4"]
    blocos = ["B1", "B2", "B3", "B4"]
    e1 = {"grupos": {trats[i]: list(10.0 + i * 2.0 + ruido[i]) for i in range(4)},
          "blocos": {trats[i]: list(blocos) for i in range(4)}}
    e2 = {"grupos": {trats[i]: list(12.0 + i * 2.0 + ruido[i]) for i in reversed(range(4))},
          "blocos": {trats[i]: list(blocos) for i in reversed(range(4))}}
    mats = forense._desenho_bidirecional([e1, e2])
    assert mats is not None
    assert mats[0]["trats"] == mats[1]["trats"] == trats
    amostras = forense._ruido_correlato(mats, np.random.default_rng(7), 5000)
    corrs = [np.corrcoef(amostras[0][:, c], amostras[1][:, c])[0, 1] for c in range(amostras[0].shape[1])]
    assert float(np.mean(corrs)) > 0.9, float(np.mean(corrs))


def test_ep11_reproduzir_misto():
    rel = {
        "comparacao_medias": {
            "misto": {"medias": {"A": 10.0, "B": 15.0}, "ordem": ["B", "A"], "letras": {"B": "a", "A": "b"}}
        }
    }
    chave, _ = reproduzir.escolher_comparacao(rel, {"modelo": "misto"})
    assert chave == "misto", chave

    dados = {
        "trat": ["A", "B", "C"] * 4,
        "bloco": ["B1"] * 3 + ["B2"] * 3 + ["B3"] * 3 + ["B4"] * 3,
        "y": [10.2, 20.1, 30.4, 11.5, 21.8, 31.0, 9.8, 19.7, 29.5, 10.9, 20.9, 30.8],
    }
    papeis = {"resposta": "y", "fatores": ["trat"], "bloco": "bloco"}
    opcoes = {"modelo": "misto", "tipo_resposta": "continua", "maior_melhor": True}
    rel_m = reproduzir.rodar_motor({"metadata": {"modo": "analise"}, "dados": dados, "papeis": papeis, "opcoes": opcoes})
    assert rel_m.get("ok") is not False, rel_m.get("erro")
    _, medias, chave_m = reproduzir.tabelas(rel_m, papeis, opcoes)
    assert chave_m == "misto" and medias, (chave_m, medias)

    with tempfile.TemporaryDirectory() as tmp:
        import shutil
        os.makedirs(os.path.join(tmp, "reproduzir"))
        os.makedirs(os.path.join(tmp, "resultado"))
        script_tmp = os.path.join(tmp, "reproduzir", "reproduzir.py")
        shutil.copy2(os.path.join(RAIZ, "estatistica", "reproducao", "reproduzir.py"), script_tmp)
        pac = {"metadata": {"modo": "analise"}, "dados": dados, "papeis": papeis, "opcoes": opcoes, "resultado": rel_m}
        with open(os.path.join(tmp, "pacote_auditoria.json"), "w", encoding="utf-8") as fh:
            json.dump(pac, fh)
        with open(os.path.join(tmp, "resultado", "medias.csv"), "w", encoding="utf-8") as fh:
            fh.write("tratamento,media,letra,erro_padrao\n")
            for m in medias:
                ep = "" if m["erro_padrao"] is None else m["erro_padrao"]
                fh.write(f"{m['tratamento']},{m['media']},{m['letra']},{ep}\n")
        env = dict(os.environ)
        env["PYTHONPATH"] = os.path.join(RAIZ, "estatistica")
        proc = subprocess.run(
            [sys.executable, script_tmp],
            cwd=tmp, env=env, capture_output=True, text=True,
        )
        assert proc.returncode == 0 and "MESMA TABELA" in proc.stdout, (proc.returncode, proc.stdout, proc.stderr)


if __name__ == "__main__":
    testes = [
        test_ep01_hauck_donner,
        test_ep02_ancova_fatorial_paralelismo,
        test_ep03_isolar_sem_residuo,
        test_ep04_dose_resposta_binaria_link_auto,
        test_ep05_detect_decimais_grandes,
        test_ep06_validacao_reprodutibilidade_por_nivel,
        test_ep07_tempo_2_repeticoes,
        test_ep08_covariavel_inf,
        test_ep09_contagem_negativa_e_escala_fixa,
        test_ep10_forense_ordem_estratos,
        test_ep11_reproduzir_misto,
    ]
    for fn in testes:
        fn()
        print("  ok   ", fn.__name__)
    print(f"{len(testes)} ok, 0 falha(s)")
