"""
Orquestrador de decisão — o "cérebro" do app.

Recebe os dados e os papéis das colunas (resposta, dose, fator(es),
bloco, n_total), DECIDE qual análise é adequada e devolve um relatório
unificado com: detecção, justificativa da decisão, descritiva,
diagnósticos, modelo escolhido e comparação de médias (Tukey por padrão;
Scott-Knott só quando escolhido em opcoes["posteste"]).

Contrato de entrada
-------------------
analisar(dados, papeis, opcoes)

dados  : dict  coluna -> lista de valores (cru)
papeis : dict  com chaves possíveis:
           "resposta" : nome da coluna (obrigatório)
           "n_total"  : nome da coluna (opcional; dados x de n)
           "dose"     : nome da coluna (opcional)
           "fatores"  : lista de nomes de colunas categóricas (opcional)
           "bloco"    : nome da coluna (opcional)
           "linha", "coluna" : nomes das colunas do quadrado latino (opcional,
                        sempre os dois juntos e sem bloco)
           "fator_parcela" : coluna do fator da parcela principal na parcela
                        subdividida (exige bloco e um segundo fator, o da
                        subparcela, em "fatores")
opcoes : dict  {"alfa":0.05, "log_dose":True, "controle_mort":None,
                "posteste":"tukey" | "scott_knott"}
"""

from __future__ import annotations

import re

import numpy as np

from statsmodels.tools.sm_exceptions import MissingDataError

from . import detect, diagnostics as diag, doseresponse, anova as anova_mod, glmcount
from . import posthoc, contrastes, mistos, equivalencia, dosecontinua, efeito, subdividida


# Pós-teste da comparação de todos entre si. Tukey é o padrão porque é o que o
# MAPA pede nos laudos de eficácia; Scott-Knott fica como alternativa que a
# pessoa escolhe por nome, e nunca entra sozinho no resultado. Antes o motor
# devolvia os dois sempre, e o relatório punha as duas colunas de letras lado a
# lado, deixando para quem lia escolher qual valia.
# SNK (Student-Newman-Keuls) é o que alguns patrocinadores pedem no laudo,
# porque é o padrão de saída do ARM; entra pelo nome, como o Scott-Knott.
POSTESTES = ("tukey", "scott_knott", "snk")


def _posteste(opcoes):
    v = str((opcoes or {}).get("posteste") or "tukey").strip().lower().replace("-", "_").replace(" ", "_")
    if v in ("sk", "scottknott"):
        v = "scott_knott"
    if v in ("s_n_k", "newman_keuls", "student_newman_keuls", "studentnewmankeuls"):
        v = "snk"
    if v not in POSTESTES:
        raise ValueError("Pós-teste desconhecido: " + str((opcoes or {}).get("posteste"))
                         + ". Use Tukey (padrão), SNK ou Scott-Knott.")
    return v


def _col(dados, nome):
    return dados[nome] if nome and nome in dados else None


def _ordem_natural(c):
    """25, 50, 100 e T2, T10 na ordem de quem lê, e não de texto (100, 25, 50)."""
    s = str(c)
    try:
        return (1, [(0, float(s.replace(",", ".")), "")])
    except ValueError:
        return (0, [(0, float(x), "") if x.isdigit() else (1, 0.0, x) for x in re.split(r"(\d+)", s) if x])


def _descritiva(valores, chaves):
    """Estatística descritiva por tratamento."""
    valores = np.asarray(valores, float)
    out = []
    for grp in sorted(set(chaves), key=_ordem_natural):
        v = valores[np.array([c == grp for c in chaves])]
        v = v[~np.isnan(v)]
        if v.size == 0:
            continue
        out.append({
            "tratamento": grp, "n": int(v.size),
            "media": float(np.mean(v)), "dp": float(np.std(v, ddof=1)) if v.size > 1 else 0.0,
            "ep": float(np.std(v, ddof=1) / np.sqrt(v.size)) if v.size > 1 else 0.0,
            "mediana": float(np.median(v)),
            "min": float(np.min(v)), "max": float(np.max(v)),
            "cv": float(100 * np.std(v, ddof=1) / np.mean(v)) if v.size > 1 and np.mean(v) != 0 else None,
        })
    return out


def _dispersao_intra(valores, chaves):
    """Razão variância/média intra-grupo agrupada (índice de dispersão de Poisson).
    ~1 = compatível com contagem; <<1 = subdisperso (medida contínua)."""
    valores = np.asarray(valores, float)
    var_pool, gl, medias = 0.0, 0, []
    for grp in set(chaves):
        v = valores[np.array([c == grp for c in chaves])]
        v = v[~np.isnan(v)]
        if v.size >= 2:
            var_pool += np.sum((v - v.mean()) ** 2)
            gl += v.size - 1
            medias.append(v.mean())
    if gl == 0 or not medias:
        return None
    var_intra = var_pool / gl
    media_ref = float(np.mean(medias))
    return var_intra / media_ref if media_ref > 0 else None


def _chaves_tratamento(dados, fatores):
    """Constrói o rótulo do tratamento (combinação dos fatores)."""
    if not fatores:
        return None
    cols = [[str(v) for v in dados[f]] for f in fatores]
    n = len(cols[0])
    return [" × ".join(c[i] for c in cols) for i in range(n)]


# --------------------------------------------------------------------------- #
def _analisar(dados, papeis, opcoes=None):
    opcoes = opcoes or {}
    alfa = float(opcoes.get("alfa", 0.05))
    avisos = []

    resp_col = papeis.get("resposta")
    if not resp_col or resp_col not in dados:
        return {"ok": False, "erro": "Selecione a coluna de resposta."}

    resp = dados[resp_col]
    def ausente(v):
        return v is None or str(v).strip().lower() in ('', 'na', 'nan', 'null', 'none')

    # Identificadores pertencem ao desenho. Não podem virar uma categoria
    # "None" nem fazer uma resposta observada desaparecer no dropna do GLM.
    obrigatorias=list(papeis.get('fatores') or [])+[papeis[k] for k in
                   ('bloco','local','unidade','tempo','dose','n_total','linha','coluna','fator_parcela') if papeis.get(k)]
    cov_col = papeis.get('covariavel') or None
    if cov_col and (cov_col not in dados or len(dados[cov_col]) != len(resp)):
        raise ValueError('Resposta e covariável '+str(cov_col)+' precisam existir e ter o mesmo número de linhas.')
    if cov_col and cov_col == resp_col:
        raise ValueError('A covariável não pode ser a própria resposta. Escolha outra coluna (nota prévia, estande).')
    for col in obrigatorias:
        if col not in dados or len(dados[col])!=len(resp):
            raise ValueError('Resposta e coluna '+str(col)+' precisam existir e ter o mesmo número de linhas.')
        if any(not ausente(y) and ausente(v) for y,v in zip(resp,dados[col])):
            raise ValueError('Há resposta observada sem '+str(col)+'. Complete o delineamento/denominador; a linha não foi excluída.')

    faltantes=sum(ausente(v) for v in resp)
    if faltantes:
        avisos.append(str(faltantes)+' respostas ausentes foram excluídas; nenhuma foi imputada.')
        resp=[None if ausente(v) else v for v in resp]
        dados={**dados,resp_col:resp}
    n_total = _col(dados, papeis.get("n_total"))
    dose = _col(dados, papeis.get("dose"))
    fatores_cols = list(papeis.get("fatores") or [])
    bloco = _col(dados, papeis.get("bloco"))
    linha = _col(dados, papeis.get("linha"))
    coluna = _col(dados, papeis.get("coluna"))
    quadrado = linha is not None or coluna is not None
    if quadrado and (linha is None or coluna is None):
        raise ValueError('Quadrado latino precisa das duas colunas: linha e coluna.')
    if quadrado and bloco is not None:
        raise ValueError('No quadrado latino, linha e coluna já fazem o papel do bloco. Tire a marcação de bloco.')
    fator_parcela = papeis.get("fator_parcela")
    if fator_parcela:
        if quadrado:
            raise ValueError('Escolha um delineamento: quadrado latino ou parcela subdividida.')
        outros = [f for f in fatores_cols if f != fator_parcela]
        if len(outros) != 1:
            raise ValueError('A parcela subdividida precisa de dois fatores: o da parcela principal e um da subparcela.')
        if bloco is None:
            raise ValueError('A parcela subdividida aqui é em blocos: marque a coluna do bloco.')
        fatores_cols = [fator_parcela] + outros
    # Rótulo do tratamento (ex.: T1..T8 do Agracta) para devolver as letras da
    # parcela subdividida com o nome que o estudo usa para cada combinação.
    rotulo = _col(dados, papeis.get("rotulo")) if fator_parcela else None

    # 1) detecção
    rinfo = detect.detectar_resposta(resp, n_total=n_total, nome=resp_col)
    invalidas=[str(i+1) for i,(raw,v) in enumerate(zip(resp,rinfo['valores']))
               if not ausente(raw) and not np.isfinite(v)]
    if invalidas:
        raise ValueError('Resposta inválida nas linhas '+', '.join(invalidas[:8])+'. Corrija o texto ou valor não finito; somente ausências podem ser excluídas.')
    for papel in ('dose','n_total'):
        if papeis.get(papel):
            valores,_=detect._numerico(dados[papeis[papel]])
            if any(not ausente(y) and not np.isfinite(v) for y,v in zip(resp,valores)):
                raise ValueError('Há valor não numérico ou não finito na coluna '+str(papeis[papel])+'. Corrija a entrada; nenhuma resposta observada foi excluída.')
    fatores_vals = [dados[f] for f in fatores_cols]
    dinfo = detect.detectar_desenho(dose=dose, fatores=fatores_vals, bloco=bloco)

    chaves = _chaves_tratamento(dados, fatores_cols)

    # 1b) override manual do tipo de resposta (usuário confirma/corrige na interface)
    forcado = papeis.get("tipo_resposta") or opcoes.get("tipo_resposta")
    if n_total is not None and forcado and forcado!='binomial':
        raise ValueError('Há um total de indivíduos declarado. Use o tipo binomial (x de n) para preservar o denominador.')
    if forcado and forcado != rinfo["tipo"]:
        avisos.append(f"Tipo de resposta definido manualmente como '{forcado}' "
                      f"(detecção automática sugeria '{rinfo['tipo']}').")
        rinfo["tipo"] = forcado
    elif not forcado and rinfo["tipo"] == "contagem" and chaves is not None:
        # refino: contagem subdispersa intra-grupo é, na prática, medida contínua
        razao = _dispersao_intra(rinfo["valores"], chaves)
        if razao is not None and razao < 0.4:
            avisos.append("Valores inteiros, mas com variância intra-grupo muito "
                          "menor que a média (subdispersão) → tratados como medida "
                          "CONTÍNUA (ANOVA), não como contagem de Poisson.")
            rinfo["tipo"] = "continua"

    relatorio = {
        "ok": True,
        "deteccao": {
            "resposta": resp_col, "tipo_resposta": rinfo["tipo"],
            "detalhe_resposta": rinfo["detalhe"], "desenho": dinfo,
        },
        "avisos": avisos,
    }

    tipo = rinfo["tipo"]
    # Variável em % com todas as leituras <= 1 (severidades baixas: 0,2; 0,5;
    # 1,0%): sem a escala declarada o motor a trata como fração 0–1 e aplica
    # arcsen/logit como se 1 fosse 100%. Quem vem do Agracta declara a escala;
    # na importação direta, avisa.
    if tipo == 'proporcao' and not opcoes.get('escala_proporcao'):
        _v = [v for v in rinfo['valores'] if np.isfinite(v)]
        if _v and max(_v) <= 1 and detect._nome_sugere(resp_col, detect._NOME_PERCENTUAL):
            avisos.append("Todos os valores são ≤ 1 e o nome da variável indica porcentagem: "
                          "foram tratados como proporção 0–1. Se estão em % (0–100), "
                          "as transformações arcsen/logit ficam erradas — confira a escala.")
    if tipo=='proporcao' and any(np.isfinite(v) and (v<0 or v>100) for v in rinfo['valores']):
        raise ValueError('Uma proporção/porcentagem deve estar entre 0 e 1 ou entre 0 e 100. Confira a escala e os valores.')
    relatorio["deteccao"]["tipo_resposta"] = tipo

    modelo=opcoes.get('modelo','auto')
    if cov_col:
        # A covariável entra na ANOVA de resposta contínua ou % em DIC ou DBC.
        # Nos outros caminhos o modelo é outro e o ajuste não foi validado:
        # recusar é melhor que ignorar a covariável em silêncio.
        onde = None
        if quadrado: onde = 'no quadrado latino'
        elif fator_parcela: onde = 'na parcela subdividida'
        elif modelo in ('misto', 'repetidas'): onde = 'no modelo misto ou de medidas repetidas'
        elif modelo == 'curva': onde = 'na curva de dose'
        elif papeis.get('unidade') or papeis.get('tempo') or papeis.get('local'): onde = 'com unidade, tempo ou local no delineamento'
        elif tipo in ('binario', 'binomial'): onde = 'em resposta x de n ou sim/não'
        if onde:
            return {'ok': False, 'erro': 'A covariável ainda não entra ' + onde + '. Ela vale para a ANOVA de '
                                          'uma avaliação, com resposta contínua ou em %, em DIC ou DBC.'}
        if tipo == 'contagem':
            avisos.append('Contagem com covariável: analisada pela ANCOVA (resposta tratada como contínua, com '
                          'busca de transformação se os pressupostos falharem).')
            tipo = 'continua'
            relatorio['deteccao']['tipo_resposta'] = tipo
    if (quadrado or fator_parcela) and modelo not in (None, '', 'auto'):
        return {'ok':False,'erro':'Quadrado latino e parcela subdividida usam a ANOVA do próprio delineamento. '
                                  'Deixe o modelo em automático.'}
    if quadrado or fator_parcela:
        nome_d = 'quadrado latino' if quadrado else 'parcela subdividida'
        if papeis.get('unidade') or papeis.get('tempo') or papeis.get('local'):
            return {'ok':False,'erro':'Unidade, tempo ou local ainda não entram no '+nome_d+'. Analise uma avaliação e um local por vez.'}
        if tipo in ('binario', 'binomial'):
            return {'ok':False,'erro':'Resposta x de n ou sim/não em '+nome_d+' ainda não é analisada aqui. '
                                      'Use a porcentagem por parcela como medida contínua.'}
        if dinfo['tem_dose'] or papeis.get('dose'):
            return {'ok':False,'erro':'Em '+nome_d+' a dose entra como tratamento (fator), não como curva. '
                                      'Marque a coluna como fator.'}
        if tipo == 'contagem':
            avisos.append('Contagem em '+nome_d+': analisada pela ANOVA do delineamento, com busca '
                          'de transformação quando os pressupostos falham.')
            tipo = 'continua'
            relatorio['deteccao']['tipo_resposta'] = tipo
        if fator_parcela:
            relatorio['descritiva'] = _descritiva(rinfo['valores'], chaves)
            return subdividida.rodar(relatorio, rinfo['valores'], fatores_cols, fatores_vals, bloco,
                                     tipo, alfa, opcoes, avisos, rotulos=rotulo)
        return _rodar_anova(relatorio, dados, rinfo, fatores_cols, fatores_vals,
                            None, chaves, tipo, alfa, opcoes, avisos, linha=linha, coluna=coluna)
    if modelo in ('misto','repetidas'):
        if tipo not in ('continua','proporcao'):
            return {'ok':False,'erro':'Este modelo misto é gaussiano. Declare uma medida contínua/proporção contínua; contagens e x de n exigem outro modelo.'}
        return mistos.analisar_misto(dados,{**papeis,'tipo_resposta':tipo},opcoes)
    if modelo=='curva':
        if not dinfo['tem_dose']:
            return {'ok':False,'erro':'A curva de dose exige uma coluna marcada como Dose/concentração.'}
        if tipo in ('binario','binomial'):
            return {'ok':False,'erro':'Para mortalidade x de n a rota é a dose-resposta binomial (CL50 por Fieller), '
                                      'que já é escolhida automaticamente. A curva contínua é para severidade, '
                                      'controle % ou produtividade.'}
        dose_v = np.asarray([float(str(v).replace(',','.')) for v in dados[papeis['dose']]], float)
        relatorio['descritiva'] = _descritiva(rinfo['valores'], [str(v) for v in dose_v])
        relatorio['decisao'] = ('Resposta contínua com preditor de DOSE: ajustada curva log-logística de quatro '
                                'parâmetros. As doses efetivas saem com intervalo pelo logaritmo da dose, e a '
                                'testemunha entra como o patamar da dose zero.')
        relatorio['analise'] = dosecontinua.analisar_dose_continua(
            dose_v, np.asarray(rinfo['valores'], float),
            niveis=opcoes.get('niveis_de') or (10, 50, 90), alfa=alfa,
            unidade=opcoes.get('unidade_dose','') or '',
            maior_melhor=bool(opcoes.get('maior_melhor', True)))
        relatorio['avisos'] = avisos + list(relatorio['analise'].get('avisos') or [])
        return relatorio
    if papeis.get('unidade') or papeis.get('tempo') or papeis.get('local'):
        return {'ok':False,'erro':'Há unidade, tempo ou local no delineamento. Selecione Modelo misto ou Medidas repetidas para preservar essa estrutura.'}

    # ----------------------------------------------------------------- #
    # ROTA A — DOSE-RESPOSTA (resposta binária/binomial + preditor de dose)
    # ----------------------------------------------------------------- #
    if dinfo["tem_dose"] and tipo in ("binario", "binomial"):
        relatorio["decisao"] = _texto_decisao_dose(tipo, dinfo)
        relatorio["analise"] = _rodar_dose_resposta(
            dados, papeis, rinfo, chaves, fatores_cols, opcoes, alfa, avisos)
        return relatorio

    # dose com resposta contínua -> regressão (informativo)
    if dinfo["tem_dose"] and tipo in ("continua", "proporcao", "contagem"):
        avisos.append("Há preditor de dose com resposta não-binária: a curva "
                      "de mortalidade (probit/logit) não se aplica; use comparação "
                      "de médias por dose ou regressão. Comparando as doses como "
                      "tratamentos.")
        # cai para comparação de médias tratando dose como fator
        if chaves is None:
            chaves = [str(v) for v in dose]
            fatores_cols = ["dose"]
            dados = {**dados, "dose": [str(v) for v in dose]}
            fatores_vals = [dados["dose"]]

    # ----------------------------------------------------------------- #
    # ROTA B — CONTAGEM (sem dose) -> ANOVA + Tukey em √(x + 0,5)
    # ----------------------------------------------------------------- #
    if tipo == "contagem" and chaves is not None and not dinfo["tem_dose"]:
        if opcoes.get('comparacao') in ('equivalencia', 'nao_inferioridade'):
            return {'ok': False, 'erro': EQUIVALENCIA_SEM_ESCALA}
        y_cnt = np.asarray(rinfo["valores"], float)
        ha_cnt = np.isfinite(y_cnt)
        if np.any(y_cnt[ha_cnt] < 0):
            raise ValueError('Uma contagem não pode ter valores negativos. Confira os dados ou mude o tipo da resposta para contínua.')
        return _rodar_anova(relatorio, dados, rinfo, fatores_cols, fatores_vals, bloco, chaves, tipo, alfa,
                            opcoes, avisos, escala_fixa=ESCALA_CONTAGEM)

    # ----------------------------------------------------------------- #
    # ROTA C — PROPORÇÃO x de n (sem dose) -> ANOVA + Tukey em arcsen√(x/n)
    # ----------------------------------------------------------------- #
    if tipo == "binomial" and chaves is not None and not dinfo["tem_dose"]:
        if opcoes.get('comparacao') in ('equivalencia', 'nao_inferioridade'):
            return {'ok': False, 'erro': EQUIVALENCIA_SEM_ESCALA}
        y_ev, n_ev = np.asarray(rinfo["valores"], float), np.asarray(rinfo["n_total"], float)
        ha = np.isfinite(y_ev)
        if np.any(~np.isfinite(n_ev[ha])) or np.any(n_ev[ha] <= 0) or np.any(y_ev[ha] < 0) or np.any(y_ev[ha] > n_ev[ha]) \
                or np.any(y_ev[ha] != np.floor(y_ev[ha])) or np.any(n_ev[ha] != np.floor(n_ev[ha])):
            raise ValueError('Confira eventos e total: inteiros finitos com 0 ≤ eventos ≤ total e total positivo.')
        return _rodar_anova(relatorio, dados, {**rinfo, "valores": 100.0*y_ev/n_ev}, fatores_cols, fatores_vals,
                            bloco, chaves, tipo, alfa, opcoes, avisos, escala_fixa=ESCALA_X_DE_N)

    # ----------------------------------------------------------------- #
    # ROTA D — BINÁRIO individual (sem dose) -> agrega para x de n e GLM Binomial
    # ----------------------------------------------------------------- #
    if tipo == "binario" and chaves is not None and not dinfo["tem_dose"]:
        # Mantém a unidade de cada linha e o bloco no modelo; agregar só por
        # tratamento apagava o delineamento e deixava o modelo saturado.
        relatorio['decisao'] = 'Resposta binária analisada por GLM Binomial, preservando os blocos informados.'
        relatorio['analise'] = glmcount.glm_proporcao(rinfo['valores'], np.ones(len(resp)), chaves, alfa, bloco=bloco, maior_melhor=bool(opcoes.get('maior_melhor', True)))
        if relatorio['analise'].get('separacao'):
            avisos.append('Separação completa/quase-separação detectada na resposta binária (efeito Hauck-Donner); pares afetados comparados por razão de verossimilhança.')
        return relatorio

    # ----------------------------------------------------------------- #
    # ROTA E — CONTÍNUA / PROPORÇÃO contínua (severidade %) -> ANOVA + posthoc
    # ----------------------------------------------------------------- #
    if tipo in ("continua", "proporcao") and chaves is not None:
        return _rodar_anova(relatorio, dados, rinfo, fatores_cols, fatores_vals,
                            bloco, chaves, tipo, alfa, opcoes, avisos)

    # ----------------------------------------------------------------- #
    # Sem fatores: só descritiva + normalidade
    # ----------------------------------------------------------------- #
    if chaves is None:
        relatorio["decisao"] = ("Nenhum fator/tratamento informado: apresentando "
                                "estatística descritiva e teste de normalidade.")
        relatorio["descritiva"] = _descritiva(rinfo.get("valores", resp),
                                              ["amostra"] * len(resp))
        relatorio["analise"] = {"tipo_analise": "Descritiva",
                                "normalidade": diag.normalidade(rinfo.get("valores", []))}
        return relatorio

    relatorio["ok"] = False
    relatorio["erro"] = ("Não foi possível decidir a análise para esta combinação "
                         f"de tipo de resposta ('{tipo}') e desenho.")
    return relatorio


def _equivalencia(base, opcoes, alfa, maior_melhor):
    """Aplica a margem declarada aos contrastes que a análise já estimou,
       preservando erro e graus de liberdade daquele modelo."""
    cmp = equivalencia.testar(
        base, opcoes.get('controle'),
        margem=opcoes.get('margem'), margem_pct=opcoes.get('margem_pct'),
        alfa=alfa, maior_melhor=maior_melhor,
        sentido=('equivalencia' if opcoes.get('comparacao')=='equivalencia' else 'nao_inferioridade'),
        ajuste=opcoes.get('ajuste_equivalencia','nenhum'))
    for k in ('medias','medias_exibicao','erros_padrao','ordem','ajustadas','balanceado','escala_teste','df_erro'):
        if k in base:
            cmp.setdefault(k, base[k])
    return cmp


# --------------------------------------------------------------------------- #
def _texto_decisao_dose(tipo, dinfo):
    return (f"Resposta {'binária' if tipo == 'binario' else 'binomial (x de n)'} "
            f"com preditor quantitativo de DOSE ({dinfo.get('n_doses','?')} níveis). "
            "Escolhida análise de DOSE-RESPOSTA (Robertson et al., 2007): ajuste probit e "
            "logit por máxima verossimilhança, com a ligação de menor AIC; resposta natural "
            "estimada como parâmetro, com a testemunha no modelo; CL/DL50 e CL/DL90 com "
            "intervalo de Fieller e o g de cada uma; qui-quadrado de aderência e fator de "
            "heterogeneidade aplicado quando significativo (Finney, 1971).")


def _rodar_dose_resposta(dados, papeis, rinfo, chaves, fatores_cols, opcoes, alfa, avisos):
    dose = np.asarray([float(str(v).replace(",", ".")) for v in dados[papeis["dose"]]], float)
    vals = np.asarray(rinfo["valores"], float)
    log_dose = bool(opcoes.get("log_dose", True))
    controle = opcoes.get("controle_mort", None)
    unidade = opcoes.get("unidade_dose", "") or ""
    probs = opcoes.get("probs") or None
    if probs:  # garante CL50 (necessária p/ gráfico e potência)
        probs = sorted(set([float(p) for p in probs] + [0.5]))

    grupos = sorted(set(chaves)) if chaves is not None else ["(único)"]

    # ligação comum entre curvas (consistência na comparação)
    link_op = opcoes.get("link", "auto")
    if len(grupos) > 1 and link_op == "auto":
        try:
            sel_all = dose > 0
            if rinfo["tipo"] == "binomial":
                d_all = dose[sel_all]
                y_all = vals[sel_all]; n_all = np.asarray(rinfo["n_total"], float)[sel_all]
            else:
                ud_all = np.unique(dose[sel_all])
                dd_a, yy_a, nn_a = [], [], []
                for u in ud_all:
                    su = sel_all & (dose == u)
                    dd_a.append(u); yy_a.append(float(np.nansum(vals[su])))
                    nn_a.append(int(np.sum(su & ~np.isnan(vals))))
                d_all, y_all, n_all = np.array(dd_a), np.array(yy_a), np.array(nn_a)
            pool = doseresponse.analisar_dose_resposta(
                d_all, y_all, n_all, controle_mort=controle,
                log_dose=log_dose, link="auto", alfa=alfa)
            link_op = pool["link"]
        except Exception:
            link_op = "logit"
        if link_op not in ("probit", "logit"):
            link_op = "logit"

    curvas, dados_grupos = [], []
    for grp in grupos:
        sel = np.ones(len(dose), bool) if chaves is None else np.array([c == grp for c in chaves])
        d = dose[sel]
        if rinfo["tipo"] == "binomial":
            y = vals[sel]; n = np.asarray(rinfo["n_total"], float)[sel]
        else:
            # binário individual -> agrega por dose
            ud = np.unique(d)
            dd, yy, nn = [], [], []
            for u in ud:
                s2 = sel & (dose == u)
                dd.append(u); yy.append(float(np.nansum(vals[s2])))
                nn.append(int(np.sum(s2 & ~np.isnan(vals))))
            d, y, n = np.array(dd), np.array(yy), np.array(nn)
        try:
            r = doseresponse.analisar_dose_resposta(
                d, y, n, controle_mort=controle, log_dose=log_dose,
                link=link_op, probs=probs, alfa=alfa,
                natural=opcoes.get("natural", "auto"))
            r["grupo"] = grp
            r["unidade"] = unidade
            curvas.append(r)
            # os avisos da curva (desenho, g, heterogeneidade) vão para o log de
            # decisão — é lá que a tela e o laudo os leem
            for a in (r.get("avisos") or []):
                avisos.append(a if len(grupos) == 1 else f"{grp}: {a}")
            # dados tratados (dose>0) para o teste de paralelismo
            mt = d > 0
            x_log = np.log10(d[mt]) if log_dose else d[mt]
            dados_grupos.append((grp, x_log, y[mt], n[mt]))
        except Exception as e:
            avisos.append(f"Falha na curva '{grp}': {e}")

    if len(curvas) == 1:
        return curvas[0]
    if not curvas:
        raise ValueError("Não foi possível ajustar nenhuma curva de dose-resposta." + (" " + avisos[-1] if avisos else ""))

    resultado = {"tipo_analise": "Dose-resposta (múltiplas curvas)", "curvas": curvas}
    if len(curvas) > 1:
        try:
            resultado["comparacao"] = doseresponse.comparar_curvas(
                curvas, dados_grupos, link_op, alfa=alfa, unidade=unidade)
        except Exception as e:
            avisos.append(f"Comparação de curvas falhou: {e}")
    return resultado


# Contagem e x de n: até a 6.3 iam para GLM com teste de Wald. O tratamento com 0 em
# todas as parcelas (ou 100% de mortalidade) recebia a letra da testemunha, e insetos sem
# efeito nenhum saíam com letras diferentes em 21 a 38% dos ensaios simulados. O Victor
# escolheu Tukey no dado transformado (26/12/2026).
ESCALA_CONTAGEM = ('√(x + 0,5)', lambda x: np.sqrt(np.asarray(x, float) + 0.5), lambda z: np.asarray(z)**2 - 0.5)
ESCALA_X_DE_N = ('arcsen√ (proporção 0–100)',
                 lambda x: np.arcsin(np.sqrt(np.clip(np.asarray(x, float)/100.0, 0, 1))),
                 lambda z: 100.0*np.sin(z)**2)
EQUIVALENCIA_SEM_ESCALA = ('Equivalência ainda não é oferecida para contagem ou x de n: a comparação é feita na escala '
                           'transformada, e uma margem declarada em unidade da variável não vale lá. Declare a '
                           'resposta como contínua.')


def _rodar_anova(relatorio, dados, rinfo, fatores_cols, fatores_vals,
                 bloco, chaves, tipo, alfa, opcoes, avisos, linha=None, coluna=None, escala_fixa=None):
    valores = np.asarray(rinfo["valores"], float)
    # 'a' vai para o MELHOR tratamento; qual lado é o melhor depende da variável
    # (severidade: quanto menos, melhor / mortalidade: quanto mais, melhor).
    # Precisa ser lido AQUI: é nesta função que os pós-testes rodam.
    maior_melhor = bool((opcoes or {}).get("maior_melhor", True))

    relatorio["descritiva"] = _descritiva(valores, chaves)

    cov_col = (opcoes.get('_papeis') or {}).get('covariavel') or None
    res_anova = anova_mod.anova(
        valores, fatores_vals, bloco=bloco, alfa=alfa, tipo_resposta=tipo,
        transformar_auto=bool(opcoes.get('transformar_auto', True)),
        escala_proporcao=opcoes.get('escala_proporcao'), linha=linha, coluna=coluna,
        covariavel=(dados[cov_col] if cov_col else None),
        nome_covariavel=(str(opcoes.get('nome_covariavel') or '').strip() or cov_col) if cov_col else None,
        escala_fixa=escala_fixa,
        # DBC contínuo e em % segue como era; o Victor decidiu para insetos, mortalidade e DIC
        isolar_sem_variacao=escala_fixa is not None or (bloco is None and linha is None))

    # A ANOVA pode recusar antes de calcular — ensaio sem repetição, por exemplo,
    # onde não sobra grau de liberdade para o erro. Sem esta guarda o código
    # seguia direto para res_anova["transformacao"], que não existe na recusa, e
    # a mensagem clara virava um KeyError.
    if res_anova.get("ok") is False:
        relatorio["ok"] = False
        relatorio["erro"] = res_anova.get(
            "erro", "Não foi possível calcular a ANOVA para este conjunto.")
        if res_anova.get("avisos"):
            relatorio.setdefault("avisos", []).extend(res_anova["avisos"])
        return relatorio

    testou_h = res_anova["homogeneidade"].get("homogenea") is not None
    decisao = {"continua": "Resposta CONTÍNUA", "contagem": "Resposta de CONTAGEM", "binomial": "Resposta x DE n (% por parcela)"
               }.get(tipo, "Resposta de PROPORÇÃO/SEVERIDADE contínua")
    if escala_fixa is not None:
        decisao += (f". ANOVA e comparação de médias na escala {res_anova['transformacao']}; "
                    "a descritiva permanece na escala original. ")
    decisao += ("" if escala_fixa is not None else ". ") + "Verificadas normalidade dos resíduos (Shapiro-Wilk)"
    decisao += " e homogeneidade de variância (Levene). " if testou_h else "; com 2 repetições a homogeneidade não é testável. "
    if res_anova["transformacao"] and escala_fixa is None:
        decisao += (f"Pressupostos violados na escala original → aplicada "
                    f"transformação {res_anova['transformacao']}. "
                    "ANOVA e pós-testes paramétricos usam a mesma escala "
                    "transformada; a descritiva permanece na escala original. ")
    if res_anova["pressupostos_ok"]:
        decisao += "Pressupostos atendidos → ANOVA paramétrica." if testou_h else "ANOVA paramétrica."
    elif linha is not None:
        decisao += ('Pressupostos não confirmados. O modelo mantém linhas e colunas do quadrado '
                    'latino; interprete a análise paramétrica com cautela.')
    elif bloco is None:
        decisao += 'Pressupostos não confirmados. Interprete a ANOVA e a comparação de médias com cautela.'
    else:
        decisao += ('Pressupostos não confirmados. O modelo mantém os blocos; '
                    'Kruskal-Wallis/Dunn não substitui um ensaio em blocos. '
                    'Interprete a análise paramétrica com cautela e revise o modelo.')
    info_cov = res_anova.get("covariavel")
    if info_cov:
        decisao += (" Covariável " + str(info_cov.get("nome") or cov_col) + " no modelo (ANCOVA): uma inclinação comum a todos os "
                    "tratamentos, e as médias comparadas são as ajustadas para o valor médio da covariável.")
        if info_cov.get("cv_sem") is not None and info_cov.get("cv_com") is not None:
            decisao += (" CV de {:.1f}% sem a covariável para {:.1f}% com ela.".format(
                info_cov["cv_sem"], info_cov["cv_com"]).replace(".", ",").rstrip(",") + ".")
        avisos.extend(info_cov.get("avisos") or [])
        if res_anova["transformacao"]:
            avisos.append("Com transformação, as letras comparam as médias ajustadas na escala "
                          + str(res_anova["escala_usada"]) + "; as médias mostradas são as observadas, "
                          "sem o ajuste pela covariável.")
    # Avisos do próprio ajuste (ex.: blocos que quase não diferem, DBC mantido).
    avisos.extend(res_anova.get("avisos") or [])
    relatorio["decisao"] = decisao
    relatorio["analise"] = {k: v for k, v in res_anova.items() if not k.startswith("_")}

    if opcoes.get('comparacao') in ('equivalencia','nao_inferioridade'):
        relatorio['comparacao_medias'] = {'equivalencia': _equivalencia(
            posthoc.comparar_modelo(res_anova, alfa, maior_melhor), opcoes, alfa, maior_melhor)}
        if res_anova['transformacao']:
            avisos.append('A margem foi julgada na escala ' + str(res_anova['escala_usada']) + ', que é a do '
                          'modelo. Uma margem declarada em unidade original não vale nessa escala; declare-a '
                          'na escala transformada ou analise sem transformação.')
        return relatorio

    if opcoes.get('comparacao')=='controle':
        if res_anova['kruskal'] is not None:
            cmp=contrastes.restringir_controle(posthoc.dunn(valores,chaves,alfa,maior_melhor=maior_melhor),opcoes.get('controle'))
            cmp['metodo']='Dunn — controle / Holm'
        else:
            cmp=contrastes.dunnett_modelo(res_anova,opcoes.get('controle'),alfa)
            cmp['escala_teste']=res_anova['escala_usada']
            if res_anova['transformacao']:
                # Razão de médias na escala transformada não é "% da testemunha" na variável.
                for c in cmp['comparacoes']:
                    c.update(efeito.relativo_ausente('O modelo está na escala ' + str(res_anova['escala_usada'])
                                                     + '; o efeito relativo só é dado na escala original.'))
            cmp['medias_exibicao']={d['tratamento']:d['media'] for d in relatorio['descritiva']} if res_anova['transformacao'] else cmp['medias']
        relatorio['comparacao_medias']={'controle':cmp}
        return relatorio

    # comparação de médias: Tukey (padrão) ou Scott-Knott, quando escolhido;
    # Dunn quando não-paramétrico for indicado.
    posteste = _posteste(opcoes)
    relatorio["posteste"] = posteste
    medias = {d["tratamento"]: d["media"] for d in relatorio["descritiva"]}
    reps = {d["tratamento"]: d["n"] for d in relatorio["descritiva"]}
    valores_modelo = np.asarray(res_anova["_resp_modelo"], float)
    medias_modelo = {}
    for grp in sorted(set(chaves)):
        grupo_modelo = valores_modelo[np.array([c == grp for c in chaves])]
        grupo_modelo = grupo_modelo[np.isfinite(grupo_modelo)]
        if grupo_modelo.size:
            medias_modelo[grp] = float(np.mean(grupo_modelo))
    comparacoes = {}

    if res_anova["pressupostos_ok"] or res_anova["kruskal"] is None:
        try:
            tukey = posthoc.comparar_modelo(res_anova, alfa, maior_melhor)
            # Na escala original, exibe a média ajustada que foi comparada.
            # Sob transformação, distingue a descritiva original do modelo.
            tukey["medias_exibicao"] = medias if res_anova['transformacao'] else tukey['medias']
            tukey["escala_teste"] = res_anova["escala_usada"]
            if str(opcoes.get('testemunha') or '').strip():
                tukey['efeito_testemunha'] = (
                    contrastes._sem_testemunha(opcoes['testemunha'], 'O modelo está na escala ' + str(res_anova['escala_usada'])
                                               + '; o efeito relativo só é dado na escala original.')
                    if res_anova['transformacao'] else contrastes.efeito_testemunha_anova(res_anova, tukey, opcoes['testemunha']))
            comparacoes['tukey' if tukey['balanceado'] else 'ajustadas'] = tukey
        except Exception as e:
            avisos.append(f"Tukey falhou: {e}")
        if posteste == "snk":
            try:
                snk = posthoc.snk_modelo(res_anova, alfa, maior_melhor)
                snk["medias_exibicao"] = medias if res_anova['transformacao'] else snk['medias']
                snk["escala_teste"] = res_anova["escala_usada"]
                snk["escolhido"] = True
                comparacoes = {"snk": snk, **comparacoes}
            except Exception as e:
                avisos.append(f"SNK não calculado: {e}")
        if posteste == "scott_knott":
            try:
                if info_cov:
                    raise ValueError('com covariável as médias ajustadas não têm a mesma precisão, e o '
                                     'Scott-Knott supõe que tenham; ficou o Tukey das médias ajustadas.')
                if not comparacoes.get('tukey', {}).get('balanceado'):
                    raise ValueError('Scott-Knott pede dados balanceados; ficou o Tukey-Kramer '
                                     'das médias ajustadas.')
                sk = posthoc.scott_knott(
                    medias_modelo, reps, res_anova["mse"], res_anova["df_erro"], alfa,
                    maior_melhor)
                sk["medias_exibicao"] = medias
                sk["escala_teste"] = res_anova["escala_usada"]
                sk["escolhido"] = True
                # O escolhido vem primeiro: quem lê o resultado pega a primeira
                # comparação. O Tukey continua junto, como referência.
                comparacoes = {"scott_knott": sk, **comparacoes}
            except Exception as e:
                avisos.append(f"Scott-Knott não calculado: {e}")

    if res_anova["kruskal"] is not None:
        try:
            comparacoes["dunn"] = posthoc.dunn(valores, chaves, alfa, maior_melhor=maior_melhor)
        except Exception as e:
            avisos.append(f"Dunn falhou: {e}")

    relatorio["comparacao_medias"] = comparacoes
    return relatorio


def analisar(dados,papeis,opcoes=None):
    opcoes=opcoes or {}
    try:
        if not 0<float(opcoes.get('alfa',.05))<1:
            raise ValueError('O nível de significância deve estar entre zero e um.')
        _posteste(opcoes)
        if opcoes.get('comparacao')=='controle' and not str(opcoes.get('controle') or '').strip():
            raise ValueError('Escolha a testemunha/controle antes de analisar.')
        equiv = opcoes.get('comparacao') in ('equivalencia','nao_inferioridade')
        if equiv and not str(opcoes.get('controle') or '').strip():
            raise ValueError('Escolha a referência — a testemunha ou o padrão — contra a qual julgar a equivalência.')
        if equiv and opcoes.get('margem') in (None,'') and opcoes.get('margem_pct') in (None,''):
            raise ValueError('Declare a margem de equivalência antes de analisar: a maior perda que ainda não '
                             'mudaria sua decisão. Sem ela não há pergunta de equivalência.')
        rel=_analisar(dados,papeis,{**opcoes,'_papeis':papeis})
        a=rel.get('analise',{})
        if opcoes.get('comparacao')=='controle' and (a.get('medias_estimadas') or a.get('proporcoes_estimadas')):
            rel['analise']=contrastes.restringir_controle(a,opcoes['controle'])
        elif (str(opcoes.get('testemunha') or '').strip() and opcoes.get('comparacao') in (None,'','todos')
              and (a.get('medias_estimadas') or a.get('proporcoes_estimadas'))):
            a['efeito_testemunha']=contrastes.efeito_testemunha_glm(a,opcoes['testemunha'])
        if equiv and rel.get('ok'):
            cm = rel.get('comparacao_medias') or {}
            if a.get('medias_estimadas') or a.get('proporcoes_estimadas'):
                # O contraste do GLM vive na escala de ligação. Uma margem de "5 sacas"
                # ou "10 pontos de severidade" não é 5 nem 10 ali dentro, e converter
                # pelas costas entregaria um veredito de equivalência sobre outra
                # pergunta. Recusar é a resposta certa.
                return {'ok':False,'erro':'Equivalência ainda não é oferecida para resposta sim/não: '
                                          'os contrastes ficam na escala de ligação, e uma margem declarada em '
                                          'unidade da variável não vale lá. Declare a resposta como contínua, '
                                          'ou compare as estimativas com o intervalo mostrado.'}
            if 'misto' in cm:
                if not (rel.get('analise') or {}).get('inferencias', True):
                    return {'ok':False,'erro':'O modelo misto suspendeu a inferência (componente na fronteira ou '
                                              'curvatura insuficiente). Sem erro confiável não há julgamento de '
                                              'equivalência.'}
                rel['comparacao_medias'] = {'equivalencia': _equivalencia(
                    cm['misto'], opcoes, float(opcoes.get('alfa',.05)), bool(opcoes.get('maior_melhor',True)))}
        return rel
    except (ValueError, RuntimeError, np.linalg.LinAlgError, MissingDataError) as e:
        return {'ok':False,'erro':str(e)}
