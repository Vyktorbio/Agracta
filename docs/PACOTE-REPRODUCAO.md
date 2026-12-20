# ZIP de reprodução da estatística

Acesso: Estatística (tela completa) → Resultados → **Baixar ZIP de reprodução**.
No modo motor (cartão automático do estudo) o botão fica escondido, como o do pacote de auditoria.

O pacote de auditoria (JSON) prova o que foi calculado. O ZIP leva junto o que é
preciso para calcular de novo **fora do Agracta** e chegar à mesma tabela do relatório.
A estrutura segue o [RO-Crate 1.1](https://w3id.org/ro/crate/1.1): um
`ro-crate-metadata.json` descreve cada arquivo (com SHA-256), o Agracta e o motor como
`SoftwareApplication`, a análise e a reprodução como `CreateAction`.

| Arquivo | O que é |
|---|---|
| `pacote_auditoria.json` | o pacote de auditoria de sempre, sem mudança de formato (continua verificável em **Verificar pacote JSON**) |
| `dados/dados_brutos.csv` | a tabela exata que entrou no motor; `ordem` é a ordem das linhas; com dados vindos do estudo, `parcela_campo` e `parcela_posicao` saem do croqui |
| `dados/ordem_parcelas.csv` | o croqui do estudo (repetição, posição, código de campo, tratamento), só quando os dados vieram do Agracta e não é análise conjunta |
| `resultado/anova.csv`, `resultado/medias.csv` | a tabela da ANOVA e a de médias/letras/erro padrão do relatório |
| `resultado/resultado_completo.json` | tudo o que o motor devolveu |
| `reproduzir/parametros.csv` | papéis das colunas e opções em texto simples (para o R) |
| `reproduzir/reproduzir.R` | R base, sem pacote: refaz ANOVA tipo II, médias ajustadas, Tukey (ou t com Holm, desbalanceado) e letras insere-e-absorve, e compara |
| `reproduzir/reproduzir.py` | roda a cópia do motor (`reproduzir/bioengine/`) com os mesmos dados e opções e compara tabelas e resultado completo |
| `sistema/versoes.json` | versão do Agracta (`AgractaRuntime.version`, ou o `CACHE` do `sw.js`), do motor e das bibliotecas do Pyodide (do `pyodide-lock.json`) |
| `manifesto-sha256.txt` | SHA-256 de cada arquivo; o `reproduzir.py` confere |

Os dois scripts terminam com **MESMA TABELA** ou com a linha que diferiu. A comparação
aceita diferença relativa de 1e-6 (outras versões de numpy/scipy mudam as últimas casas).

## Alcance do script R

ANOVA de um ou dois fatores (com interação), com ou sem blocos, quadrado latino e
covariável, com a transformação que o app adotou; Tukey com o erro do modelo ou médias
ajustadas com Holm. Com SNK ou Scott-Knott ele confere ANOVA e médias e deixa as letras
para o `reproduzir.py`. GLM, dose-resposta, parcela subdividida, modelos mistos e os
modos Tempo, Validação e Forense ficam com o `reproduzir.py`, que roda o mesmo motor.

## Peças

- `estatistica/pacote-reproducao.js` — montagem pura do ZIP (sem biblioteca: "store", nomes UTF-8), CSV, tabelas do relatório e RO-Crate.
- `estatistica/app.js` — `montarZipReproducao`: busca o motor (recusa se o SHA-256 não for o da análise), os scripts, as versões e o croqui.
- `modulos/estatistica-estudo.js` — manda o croqui (`payload.parcelas`, só leitura de `s.randomizacao`) e a versão do Agracta.
- A regra de qual comparação é "a tabela do relatório" está em dois lugares que andam juntos: `tabelasDoResultado` (JS) e `tabelas` (`reproduzir.py`).

## Testes

- `tests/motor_pacote_reproducao.py` — monta o ZIP com o código do aparelho, extrai numa pasta nova e roda `reproduzir.py` e, havendo `Rscript`, `reproduzir.R`: DBC, DIC desbalanceado, fatorial com interação, contagem transformada, SNK, ANCOVA e GLM binomial.
- `tests/test_pacote_reproducao.js` — ZIP, CRC-32, CSV, RO-Crate, ligação com a tela e os dois caches; o R só com R base e em ASCII.
- `tests/test_pacote_reproducao_app.js` — a cola do `app.js`: motor exato, recusa com motor mudado, versões e croqui só de dados do Agracta.
