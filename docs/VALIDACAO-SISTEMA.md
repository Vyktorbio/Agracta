# Agracta — Validação do Sistema Computadorizado (CSV)

| | |
|---|---|
| **Documento** | Plano e protocolo de validação do Agracta |
| **Versão** | 2.8 — 22/12/2026 (candidata, não aprovada) |
| **Base** | OECD GLP Nº 1 (NIT-Dicla-035) · OECD Advisory Document Nº 17 (2016) — sistemas computadorizados (NIT-Dicla-038) · OECD Advisory Document Nº 22 (2021) — integridade de dados · GAMP 5 (abordagem baseada em risco) |
| **Substitui** | versão 1.0 (14/06/2026, arquitetura anterior) e `docs/conformidade/validacao-sistema.md`, que deixa de existir |

> **Este arquivo é o MODELO controlado e é público** (o repositório é público e o
> site sai dele). As cópias preenchidas e assinadas, e os registros de execução,
> ficam no arquivo controlado da Garantia da Qualidade — nunca aqui. Campos a
> preencher aparecem como `[ PREENCHER ]`.
>
> A tela "Conformidade & ISMS" do app cita este arquivo pelo caminho. Quem mover
> ou renomear precisa trocar a citação no `app.js`.
>
> A matriz da §6 e a lista da §11.2 são conferidas por um teste
> (`tests/test_validacao_rastreabilidade.js`): todo requisito precisa ter teste,
> todo teste citado precisa existir e rodar no portão, e todo arquivo crítico
> citado precisa existir. Se o documento e o código se separarem, o portão reprova.

---

## Estado da revisão de 06/11/2026

A candidata `agracta-app-v392` ainda não foi publicada nem liberada para uso BPL. A restauração das regras de acesso, janela, papéis, histórico e eventos foi testada em emulador; isso não comprova o estado do banco de produção. O aplicativo deixa de tentar reenviar dados sem histórico quando o servidor recusa a trilha. A lacuna L2 continua aberta: as regras ainda não exigem um registro de histórico correspondente para cada documento alterado por um cliente adulterado.

O código passa a identificar a versão, registrar falhas locais e indicar uma possível interrupção anormal. Foram corrigidos caminhos de acúmulo e limpeza de conexões P2P; a causa das quedas nos aparelhos reais ainda requer ensaio de permanência e diagnóstico. A fila da consulta dos patrocinadores mantém só a cópia mais recente pendente, sem aviso automático sobre o mapa. Croquis livres mostram as formas realmente marcadas, sem moldura retangular fictícia.

A cor de andamento é derivada das aplicações e avaliações sincronizadas; não é aprovação de qualidade científica nem finalização formal.

Pré-condições para publicar as regras: conferir os cadastros `members`, horários e papéis da equipe; inventariar clientes antigos e pendências offline; validar o P2P e o portal; preservar backups; executar a aprovação controlada existente. Não aplicar regras diretamente a produção durante um ensaio.

As novas assinaturas de finalização (v2) também vinculam aplicações, protocolo e plano experimental. Assinaturas v1 continuam verificáveis no escopo original, explicitado na tela; não passam retroativamente a cobrir campos adicionais. O fluxo de assinatura e os cadastros existentes permanecem.

O POP [Incidentes e contingência](conformidade/POP-incidentes-e-contingencia.md) acompanha esta versão como proposta. IQ de produção, OQ manual, PQ, responsáveis, treinamento, decisões das lacunas e assinaturas continuam pendentes. Testes de desenvolvimento não autorizam marcar essas etapas como aprovadas.

## 0. Identificação

| Campo | Valor |
|---|---|
| Sistema | **Agracta** — registro eletrônico de ensaios de campo (mapa, protocolo, aplicações, avaliações, estatística, relatório) |
| Endereço | https://agracta.com.br (espelho: vyktorbio.github.io/Agracta) |
| Repositório | github.com/Vyktorbio/Agracta |
| Classificação GAMP 5 | **Categoria 5** (software customizado) sobre infraestrutura de Categoria 1 |
| Versão validada (commit) | `[ PREENCHER: hash completo ]` |
| Etiqueta da versão validada | `[ PREENCHER: ex.: validado-1.0 ]` — ver §11.4 |
| Versão do pacote no ar | `[ PREENCHER: agracta-app-vNNN, do sw.js ]` |
| Dono do sistema (System Owner) | `[ PREENCHER ]` |
| Responsável pela validação | `[ PREENCHER ]` |
| Garantia da Qualidade | `[ PREENCHER ]` |
| Período da validação | `[ PREENCHER ]` |

---

## 1. Escopo e uso pretendido

O Agracta registra **dados brutos eletrônicos** de estudos de campo: protocolo,
tratamentos, randomização, aplicações (calda, equipamento, calibração, clima no
ato), avaliações por parcela × variável, assinaturas, finalização e relatório.

| Dentro do escopo (crítico para BPL) | Fora do escopo (apoio, informativo) |
|---|---|
| Acesso, cadastro de pessoas e janela de horário | Satélites, NDVI, solo, relevo e clima consultados de fontes externas |
| Protocolo: aprovação, emendas, desvios | Aba "Conhecimento" e cruzamentos entre estudos |
| Registro de aplicações e avaliações | Vista 3D, croqui ilustrativo, slides de fotos |
| Assinatura, finalização, reabertura | Calculadora de drone (planejamento) |
| Histórico de versões e eventos formais no servidor | Portal do patrocinador (cópia selecionada, só leitura) |
| Gravação pelo agente MCP: notas, correções, desvios, parcela perdida, avaliação nova e aplicação | Leitura pelo agente MCP (consultas de estudo, avaliação, resultados, agenda e estoque) |
| Estatística congelada na finalização e relatório | |
| Cálculos de dose, calda e preparo | |

O que está fora do escopo pode ser usado, mas **não gera dado bruto**. Quando um
valor externo vira registro do estudo (o clima carimbado na aplicação, por
exemplo), o registro guarda a origem, e a conferência é de quem registra.

---

## 2. Descrição do sistema

```
 aparelho de campo (Android / iPhone / computador)
 ├── PWA servido por GitHub Pages (HTTPS)       ← código: este repositório
 ├── armazenamento local: localStorage + cofre IndexedDB (trabalho offline)
 └── firebase-sync.js ──► Firebase (Google), projeto agracta-vyktorbio
                          ├── Authentication: e-mail/senha e Google
                          └── Firestore: workspaces/agracta
                              ├── members/{email}   cadastro: ativo + janela
                              ├── <dados>           locais, quadras, estudos,
                              │                      aplicações, avaliações…
                              ├── historico/        versão ANTERIOR de cada
                              │                      gravação (só acréscimo)
                              └── eventos/          ações críticas (só acréscimo,
                                                     id = SHA-256 do conteúdo)
 proxy Python (Render: ndvi-iracemapolis) ──► NDVI, satélites, clima  (fora do escopo)
 servidor MCP (Render: agracta-mcp) ──► Firestore com a sessão de quem conecta
                                       (leitura; gravação só para conta liberada)
```

**Como uma gravação acontece.** O aparelho grava primeiro localmente. Depois, numa
única transação do Firestore, sobem: os documentos que mudaram, um registro em
`historico/` com o conteúdo **anterior** de cada um, e a nova revisão do workspace.
As regras do banco recusam a transação inteira se a revisão não for a seguinte à
atual (sem "último aparelho vence"), e recusam registro de histórico com hora
diferente da do servidor ou autor diferente da sessão.

**Quem decide o acesso é o banco**, não a tela. As `firestore.rules` exigem, a cada
leitura e escrita: sessão autenticada, cadastro em `members/{email}` com
`active: true`, e hora do servidor dentro da janela daquela pessoa. O
administrador fixo nas regras é `machadovictorchaves@gmail.com`.

**Agente MCP.** O servidor `mcp/` deixa um agente de IA (o Claude de quem o
conecta) ler e, para contas liberadas no servidor (`MCP_ESCRITA`), gravar.
Ele entra com o login do app e usa as mesmas regras do banco: não tem acesso
que a pessoa não tenha. Cada gravação mostra antes uma prévia com código de
conferência e só acontece com o OK da pessoa; passa pelo código do app
(carimbo por célula, trilha do estudo, histórico na mesma transação) e fica
marcada com a origem "agente MCP". O agente não assina, não aprova, não
finaliza, não reabre e não apaga.

**Fornecedores (infraestrutura, Categoria 1).** Google Firebase (autenticação e
banco), GitHub (código, CI e hospedagem), Render (proxy informativo). A
qualificação deles é documental: plano, região, termos — ver IQ-07.

---

## 3. Avaliação de risco

Base: OECD Nº 17 §1 e Nº 22 — o esforço de validação acompanha o impacto no dado.
Impacto e probabilidade: A (alto), M (médio), B (baixo). A detectabilidade diz se
uma falha apareceria antes de virar dado errado no relatório.

| # | Função | Impacto no dado | Prob. de falha | Detectabilidade | Risco | Controle principal | Verificado por |
|---|---|---|---|---|---|---|---|
| R1 | Controle de acesso | A | B | baixa | **M** | regras do banco; cadastro só do administrador | URS-01, URS-02 |
| R11 | Ação crítica por quem não tem papel para ela | A | M | média | **A** | papel no cadastro; tabela do administrador conferida pelo banco; a tela barra antes | URS-17 |
| R2 | Gravação e sincronização entre aparelhos | A | M | média | **A** | transação com revisão atômica; histórico na mesma transação | URS-07, URS-11 |
| R3 | Registro da avaliação | A | B | alta | M | grade por parcela; pendências antes de finalizar | URS-03 |
| R4 | Correção de dado assinado | A | M | média | **A** | motivo obrigatório; evento `observacao.corrigida`; assinatura deixa de conferir | URS-05, URS-06, URS-08 |
| R5 | Assinatura e finalização | A | B | alta | M | SHA-256 do conteúdo; senha na finalização | URS-06, URS-10 |
| R6 | Protocolo após aprovação | A | M | média | **A** | emenda com motivo e versão; desvio registrado | URS-09 |
| R7 | Cálculos (estatística, dose, calda) | A | B | **baixa** | **A** | oráculos independentes nos testes; dois motores de estatística comparados | URS-14 |
| R8 | Perda de dado (aparelho, falha, exclusão) | A | M | média | **A** | cofre local; histórico no servidor; lápides; restauração | URS-12, URS-13 |
| R9 | Versão errada no aparelho | M | M | média | M | número de cache conferido pelo portão | URS-16 |
| R10 | Relatório diferente do dado | A | B | média | M | relatório montado do dado gravado; estatística congelada | URS-15 |
| R12 | Gravação pelo agente MCP com valor mal entendido ou sem autoria clara | A | M | média | **A** | prévia com código de conferência e gravação só com o OK da pessoa; conta liberada no servidor; regras, histórico e trilha do app com origem "agente MCP"; correção pede motivo | URS-19 |

O que os controles **não** fecham está na §10 (lacunas), com ação proposta.

---

## 4. Requisitos do usuário (URS)

| ID | Requisito | Crítico |
|---|---|---|
| URS-01 | Cada pessoa entra com login próprio. Só o administrador cadastra quem pode usar; conta sem cadastro não lê nem grava nada. | Sim |
| URS-02 | Revogar o acesso vale na operação seguinte, e a janela de horário de cada pessoa é imposta pelo servidor, pela hora do servidor. | Sim |
| URS-03 | Registrar avaliações por parcela × variável, com a data do ensaio escolhida por quem registra (não a data da digitação). | Sim |
| URS-04 | Toda gravação é **atribuível** (autor da sessão) e tem a hora do **servidor** registrada fora do alcance do aparelho. | Sim |
| URS-05 | Alterar dado assinado exige **motivo** e preserva o valor anterior (de → para). | Sim |
| URS-06 | Assinatura eletrônica com nome, significado e data/hora, ligada ao conteúdo assinado: alterar o conteúdo depois faz a assinatura deixar de conferir. | Sim |
| URS-07 | O servidor guarda a versão anterior de cada gravação, e ninguém — nem o administrador pelo app — edita ou apaga esse histórico. | Sim |
| URS-08 | Ações críticas (finalizar, reabrir, aprovar, emendar, corrigir dado assinado) viram eventos imutáveis e verificáveis. | Sim |
| URS-09 | Protocolo aprovado não muda em silêncio: mudança planejada é emenda (com motivo e nova versão); execução fora do protocolo é desvio. | Sim |
| URS-10 | Estudo finalizado fica somente leitura, com a estatística congelada; reabrir exige senha e motivo. | Sim |
| URS-11 | Funcionar offline no campo e sincronizar ao reconectar, sem que um aparelho apague o trabalho de outro. | Sim |
| URS-12 | Exclusão é rastreável (quem, quando, o que havia) e recuperável. | Sim |
| URS-13 | Cópia de segurança e restauração de um estado anterior. | Sim |
| URS-14 | Cálculos corretos: ANOVA/Tukey, eficácia, AACPD, dose, calda e preparo de bancada. | Sim |
| URS-15 | Relatório do estudo e exportação montados a partir do dado gravado. | Sim |
| URS-16 | A versão publicada é íntegra (todo arquivo existe) e identificável, o aparelho instalado recebe a versão nova, e as regras do banco no ar são as do repositório — publicadas só depois dos testes e de aprovação, com registro. | Sim |
| URS-17 | Cada pessoa tem um papel (técnico, supervisor, diretor). Finalizar, reabrir, aprovar protocolo, emendar e excluir exigem o papel mínimo da tabela que o administrador define, e o **banco** recusa quem não tem. Corrigir avaliação assinada e restaurar versão também exigem papel, conferido pela tela e registrado no evento. | Sim |
| URS-18 | `[ PREENCHER: requisitos próprios do laboratório ]` | |
| URS-19 | O agente MCP só grava pela conta de quem o conecta, liberada para escrita no servidor, e só depois de mostrar a prévia e receber o OK da pessoa. A gravação passa pelas mesmas regras do banco, histórico e trilha do app, com o autor da sessão e a origem "agente MCP"; correção exige motivo; avaliação assinada e estudo finalizado recusam mudança; o agente não assina, aprova, finaliza, reabre nem apaga. | Sim |

---

## 5. Estratégia de teste

A OQ tem **duas metades**, e as duas são necessárias:

1. **OQ automática** — os testes do repositório, rodados pelo portão
   (`conferir.sh`) e pelas regras no emulador (`npm run test:regras`). Rodam em
   todo pull request no CI do GitHub. Provam a lógica e as regras do banco com
   entradas controladas, inclusive casos que à mão seriam impossíveis (dois
   aparelhos gravando no mesmo instante, confirmação perdida na rede).
   **Evidência:** o registro gerado por `bash tools/registro-oq.sh --com-regras`
   (cabeçalho com commit, data, quem rodou e ambiente; SHA-256 num arquivo ao
   lado), anexado ao dossiê. Teste **pulado** não é teste aprovado: a OQ
   automática só vale com 0 pulados.
2. **OQ manual** — o que só o ambiente real prova: o projeto Firebase de
   produção com as regras publicadas, os aparelhos da equipe, a interface.
   Feita com um **estudo de teste** identificado como tal (ex.: código
   `VAL-AAAA-01`), que é finalizado e mantido como evidência — nunca apagado.

A IQ confere que o que está no ar é exatamente o que foi testado. A PQ confere o
uso real, com registro em papel em paralelo.

---

## 6. Matriz de rastreabilidade

Cada requisito com os testes automáticos que o cobrem e os testes manuais que o
completam.

<!-- matriz:inicio -->
| URS | Testes automáticos | OQ / PQ manuais |
|---|---|---|
| URS-01 | `tests/acesso-rules.cjs` · `tests/test_login_laco.js` · `tests/test_admin_apagar_conta.js` · `tests/test_offline_local.js` | OQ-01, OQ-04 |
| URS-02 | `tests/acesso-rules.cjs` · `tests/test_acesso_horario.js` | OQ-02, OQ-03 |
| URS-03 | `tests/test_avaliacao_tipos.js` · `tests/test_avaliacao_n_parcela.js` · `tests/test_carimbo_data_evento.js` · `tests/test_avaliacao_sem_travar.js` | OQ-05, PQ-01 |
| URS-04 | `tests/historico-rules.cjs` · `tests/eventos-rules.cjs` · `tests/test_identidade_bpl.js` | OQ-06 |
| URS-05 | `tests/test_eventos_app.js` · `tests/test_observacao_eventos.js` · `tests/test_trilha_formal.js` | OQ-07 |
| URS-06 | `tests/test_assinatura.js` | OQ-08 |
| URS-07 | `tests/historico-rules.cjs` · `tests/test_versoes.js` · `tests/test_sync_parcial.js` | OQ-06, OQ-09 |
| URS-08 | `tests/eventos-rules.cjs` · `tests/test_eventos_nuvem.js` · `tests/test_observacao_eventos.js` · `tests/test_trilha_formal.js` | OQ-07, OQ-11 |
| URS-09 | `tests/test_protocolo_vivo.js` | OQ-10 |
| URS-10 | `tests/test_finalizacao.js` · `tests/test_trilha_finalizacao.js` · `tests/test_reabertura_sync.js` | OQ-11 |
| URS-11 | `tests/test_offline_local.js` · `tests/test_sync_edicao_aberta.js` · `tests/test_sync_envio_pendente.js` · `tests/test_sync_falha_visivel.js` · `tests/test_envio_perdido.js` · `tests/test_sw_shell_offline.js` · `tests/sync-firestore.cjs` · `tests/p2p-rules.cjs` · `tests/test_mapa_sync_andamento.js` · `tests/test_fim_janela_campo.js` | OQ-12, OQ-18, OQ-19, OQ-20, PQ-01, PQ-02 |
| URS-12 | `tests/test_lapides_merge.js` · `tests/test_versoes.js` | OQ-13 |
| URS-13 | `tests/test_backup_local.js` · `tests/test_backup_restauracao.js` · `tests/test_cofre_falha.js` · `tests/test_versoes.js` | OQ-09, OQ-14, PQ-04 |
| URS-14 | `tests/test_estatistica.js` · `tests/test_prancha_uma_repeticao.js` · `tests/test_prancha_faixas.js` · `tests/test_motores_estatistica.js` · `tests/test_dose_core.js` · `tests/test_biocalc_mistura.js` · `tests/test_biocalc_lab.js` · `tests/test_aplicacao_core.js` | OQ-15 |
| URS-15 | `tests/test_relatorio.js` · `tests/test_relatorio_fluxo.js` | OQ-16, PQ-03 |
| URS-16 | `tests/check-assets.cjs` · `tests/test_cache_modulos.js` · `tests/test_regras_banco.js` · `tests/test_runtime_status.js` · `tests/test_p2p_lifecycle.js` | IQ-02, IQ-03, IQ-04 |
| URS-17 | `tests/papeis-rules.cjs` · `tests/test_papeis.js` · `tests/test_papeis_app.js` | OQ-17, IQ-09 |
| URS-19 | `tests/test_mcp_servidor.js` · `tests/mcp-escrita-rules.cjs` | OQ-21 |
<!-- matriz:fim -->

---

## 7. IQ — Qualificação de Instalação

O que está no ar é o que foi testado, no ambiente especificado.

| ID | Verificação | Critério | Resultado | Evidência | Exec. / data |
|---|---|---|---|---|---|
| IQ-01 | Endereço publicado | https://agracta.com.br abre com certificado válido; o app instala como PWA | `[ ]` | captura | `[ ]` |
| IQ-02 | Versão no ar = versão validada | O `sw.js` publicado traz o mesmo `agracta-app-vNNN` do commit validado, e o `main` do GitHub está nesse commit | `[ ]` | captura do `sw.js` + commit | `[ ]` |
| IQ-03 | OQ automática no commit validado | Registro de `tools/registro-oq.sh --com-regras`: portão APROVADO, regras APROVADO, **0 pulados**; o `.sha256` confere | `[ ]` | registro anexado | `[ ]` |
| IQ-04 | Regras do banco publicadas = repositório | Rodar Actions → "Regras do banco — conferir" com o `main` no commit validado: resultado **IGUAIS**. O SHA-256 do registro da conferência é o mesmo do registro da última publicação ("Regras do banco — publicar"), que traz quem aprovou e quando | `[ ]` | `conferencia-regras.json` + `registro-regras.json` | `[ ]` |
| IQ-05 | Autenticação | Provedores ativos = e-mail/senha e Google (como no `firebase.json`). O auto-cadastro do Firebase fica ligado porque o Painel Admin cria contas por ele; isso não dá acesso a dado nenhum (URS-01) | `[ ]` | captura | `[ ]` |
| IQ-06 | Pessoas com acesso | Cadastros ativos = equipe atual, uma pessoa por e-mail, sem conta compartilhada; o administrador fixo é machadovictorchaves@gmail.com e os cadastros estão conferidos | `[ ]` | lista assinada | `[ ]` |
| IQ-07 | Fornecedores | Plano do Firebase `[ PREENCHER: Spark/Blaze ]` · região do banco `[ PREENCHER ]` · backup agendado do Firestore `[ PREENCHER: sim/não ]` · termos de serviço arquivados | `[ ]` | capturas | `[ ]` |
| IQ-08 | Aparelhos de campo | Para cada aparelho: modelo, sistema, navegador e versão; **data e hora automáticas ligadas**; app instalado | `[ ]` | lista | `[ ]` |
| IQ-09 | Papéis e tabela | Cada cadastro ativo tem o papel que a pessoa exerce no laboratório; a tabela "quem pode o quê" do Painel Admin é a aprovada pela GQ (anotar a data de "Salvar tabela") | `[ ]` | captura do Painel Admin | `[ ]` |

---

## 8. OQ manual — Qualificação de Operação

Executar com o estudo de teste `VAL-AAAA-01` e duas contas de teste (técnico A,
técnico B) cadastradas só para isso.

| ID | Teste | Passos | Esperado | Resultado | Exec. / data |
|---|---|---|---|---|---|
| OQ-01 | Entrada | Entrar com senha certa; com senha errada; com conta Google que não está cadastrada | Certa entra; errada é recusada com mensagem; conta sem cadastro não vê dado nenhum | `[ ]` | `[ ]` |
| OQ-02 | Revogação | Com o técnico A logado no aparelho dele, desativá-lo no Painel Admin; ele tenta gravar | A gravação não chega ao servidor e o app mostra a falha (não finge que salvou); o que estava no aparelho não se perde | `[ ]` | `[ ]` |
| OQ-03 | Janela de horário | Dar ao técnico B uma janela que termina em 15 min. Repetir com o relógio do aparelho adiantado 1 h | Aviso 10 min antes, sincroniza e trava no horário do **servidor**, nos dois casos | `[ ]` | `[ ]` |
| OQ-04 | Cadastro é do administrador | Técnico A tenta alterar um cadastro de pessoa | O banco recusa, mesmo que o painel abra | `[ ]` | `[ ]` |
| OQ-05 | Registro de avaliação | Técnico A lança uma avaliação completa com data do ensaio de ontem | Grava com o autor certo e a data de ontem; nenhuma pendência na finalização | `[ ]` | `[ ]` |
| OQ-06 | Hora e autor no servidor | Com o relógio do aparelho errado, gravar. Abrir Menu → Histórico da nuvem | A gravação aparece com o nome de quem gravou e a hora certa (do servidor) | `[ ]` | `[ ]` |
| OQ-07 | Correção de dado assinado | Assinar a avaliação. Reabrir para editar sem motivo; depois com motivo, trocando uma nota | Sem motivo, não reabre. Com motivo, a trilha formal mostra de → para, autor, hora e motivo, e o selo da trilha diz que o registro confere | `[ ]` | `[ ]` |
| OQ-08 | Assinatura ligada ao conteúdo | Ver a assinatura da avaliação antes e depois da correção do OQ-07 | Antes confere; depois, a assinatura antiga deixa de conferir e o app pede nova | `[ ]` | `[ ]` |
| OQ-09 | Restauração de versão | Menu → Histórico da nuvem → voltar para antes da correção | Pede senha; o estado volta; a própria restauração aparece como nova gravação no histórico | `[ ]` | `[ ]` |
| OQ-10 | Protocolo | Aprovar o protocolo (senha e rubrica). Mudar o número de repetições. Registrar um desvio | Aprovado vira versão 1; a mudança pede motivo e vira emenda (versão 2); o desvio fica registrado sem mudar o protocolo | `[ ]` | `[ ]` |
| OQ-11 | Finalização e reabertura | Finalizar (senha, rubrica). Tentar editar. Reabrir com senha e motivo | Estudo somente leitura, estatística congelada, fora da agenda; finalização e reabertura aparecem como eventos, a reabertura com motivo | `[ ]` | `[ ]` |
| OQ-12 | Offline e sincronização | Aparelho A em modo avião: lançar notas, fechar o app, reabrir sem rede, religar a rede. Ver no aparelho B | Notas preservadas offline; sobem ao reconectar; aparecem no B | `[ ]` | `[ ]` |
| OQ-13 | Exclusão rastreável | Excluir uma avaliação do estudo de teste (pede senha) | Some da tela; o Histórico da nuvem mostra quem excluiu, quando e o conteúdo anterior; é restaurável | `[ ]` | `[ ]` |
| OQ-14 | Cópia de segurança | Menu → Backup (arquivo) | Arquivo JSON gerado e legível, com estudos, avaliações e trilhas | `[ ]` | `[ ]` |
| OQ-15 | Cálculos contra referência | Lançar um conjunto de dados com resultado conhecido (calculado no R ou em tabela publicada) e conferir ANOVA, Tukey e eficácia. Conferir uma calda contra cálculo à mão | Valores iguais dentro do arredondamento declarado | `[ ]` | `[ ]` |
| OQ-17 | Papéis | Técnico A tenta finalizar, reabrir, aprovar e excluir; corrige uma avaliação que ele assinou e uma assinada pelo técnico B. Promover A a diretor no Painel Admin e repetir a finalização | A tela recusa cada ação dizendo o papel que ela pede; a correção da própria passa (com motivo) e a do colega não; promovido, A finaliza sem reabrir o app; a trilha formal mostra o papel de quem fez | `[ ]` | `[ ]` |
| OQ-16 | Relatório | Gerar o relatório do estudo de teste (Word/PDF) | Tratamentos, doses, aplicações, avaliações e estatística batem com o dado gravado | `[ ]` | `[ ]` |
| OQ-18 | Última hora e horário | Registrar perto do fim da janela, retirar a rede e deixar a janela encerrar. O gestor amplia o horário e o técnico retorna | O rascunho é preservado quando a cópia local confirma; envio pendente é explícito; retoma com autor, valor e histórico; não afirma sincronização sem confirmação | `[ ]` | `[ ]` |
| OQ-19 | Mapa entre aparelhos | Dois técnicos lançam em parcelas diferentes; gestor acompanha sem comando manual | Valores e cores de andamento convergem; parcial não aparece como concluído; nenhuma alteração perde autoria | `[ ]` | `[ ]` |
| OQ-20 | Permanência e contingência | Manter aberto por toda a duração de sessão definida, em iPhone, Android e computador. Suspender/retomar e simular encerramento da aba | Sem crescimento continuado de conexões, travamento ou perda; versão identificável; conferir recuperação do último registro; registrar cada falha e repetir após correção | `[ ]` | `[ ]` |
| OQ-21 | Gravação pelo agente MCP | Com o agente conectado por uma conta liberada para escrita, no estudo de teste: pedir o lançamento de uma nota, primeiro sem confirmar e depois confirmando; pedir uma correção sem motivo e com motivo; pedir mudança numa avaliação assinada; repetir o lançamento com uma conta não liberada | Sem confirmação nada é gravado; com o OK grava exatamente o valor da prévia, e o Histórico da nuvem e a trilha mostram o autor certo, a hora do servidor e a origem "agente MCP"; correção sem motivo, avaliação assinada e conta não liberada são recusadas | `[ ]` | `[ ]` |

---

## 9. PQ — Qualificação de Desempenho

Uso real, nas condições reais. O registro em papel em paralelo existe só durante
a PQ, e é ele que permite afirmar que o eletrônico está certo.

| ID | Cenário | URS | Critério | Resultado | Exec. / data |
|---|---|---|---|---|---|
| PQ-01 | Um estudo real conduzido inteiro no Agracta, com registro em papel em paralelo | 03, 11 | 100% dos valores do relatório batem com o papel; toda divergência explicada | `[ ]` | `[ ]` |
| PQ-02 | Dois técnicos, dois aparelhos, mesmo estudo, parcelas diferentes, ao mesmo tempo, com sinal ruim | 11 | Nenhum valor perdido nem sobrescrito; cada valor com o autor certo | `[ ]` | `[ ]` |
| PQ-03 | Reconstrução para inspeção: a GQ reconstrói o estado do estudo numa data passada pelo histórico e pelos eventos | 07, 08, 15 | A reconstrução bate com o registro em papel daquela data | `[ ]` | `[ ]` |
| PQ-04 | Aparelho perdido (simulado: apagar os dados do site no navegador) | 13 | Tudo que foi sincronizado volta ao entrar de novo | `[ ]` | `[ ]` |

---

## 10. Lacunas conhecidas e ações

Validar é também dizer o que o sistema **não** garante. Cada lacuna tem uma
decisão: corrigir, mitigar por procedimento, ou aceitar com justificativa.

| # | Lacuna | Risco | Mitigação atual | Ação proposta | Decisão / prazo |
|---|---|---|---|---|---|
| L1 | **Papéis: parte fica só na tela.** Desde a 36ª publicação o banco confere finalizar, reabrir, aprovar, emendar e excluir. Corrigir avaliação assinada e restaurar versão são conferidos só pela tela: uma nota lançada offline por um colega pode chegar ao servidor depois da assinatura sem que ninguém esteja corrigindo nada, e o banco não distingue os dois casos — recusar travaria a sincronização daquele aparelho. Um app antigo ou adulterado conseguiria corrigir sem o papel. E papel rebaixado com o aparelho sem rede: a tela usa o último papel lido, o banco recusa, e a sincronização daquele aparelho para até o papel voltar (ver LEIA-ME, 36ª) | M | a correção exige motivo e vira evento `observacao.corrigida` com o papel do autor e o exigido; a assinatura antiga deixa de conferir | Separar no banco a nota lançada da nota corrigida (exige a observação canônica gravada por célula) | `[ PREENCHER ]` |
| L2 | ~~O registro em `historico/` é escrito pelo app; um cliente fora do app conseguiria gravar sem deixar o anterior~~ **Fechada na 473ª publicação.** O banco recusa gravar ou apagar estudo, arquivo de estudo, aplicação ou avaliação sem, na mesma transação, o registro em `historico/` com a ação certa (`criar`, `alterar`, `apagar`) e o anterior (inteiro, parcial ou marcado como grande demais). Teste no emulador: `tests/test_trilha_obrigatoria.js`. Resta: as demais coleções (locais, quadras, itens) seguem com o registro escrito só pelo app | B | regra no banco; revisão atômica; conferência do histórico a cada backup (apêndice B) | Estender às demais coleções quando houver motivo | `[ PREENCHER ]` |
| L3 | Só cinco tipos de ação viram evento formal. As demais ficam na trilha do estudo (escrita pelo aparelho) e no histórico | M | o histórico guarda o anterior de tudo | Ampliar os tipos de evento conforme o uso | `[ PREENCHER ]` |
| L4 | Assinar avaliação é um toque, sem senha (escolha do laboratório). Finalizar, aprovar, reabrir, excluir e restaurar pedem senha | M | login individual; janela de horário; sessão por pessoa | Decidir se a assinatura da avaliação também pede senha | `[ PREENCHER ]` |
| L5 | Carimbos por célula (`_ts`) usam o relógio do aparelho. A hora oficial é a do servidor, no histórico e nos eventos | B | IQ-08 (hora automática); hora do servidor no histórico | Dizer no POP que a hora oficial é a do histórico | `[ PREENCHER ]` |
| L6 | ~~Backup do banco depende do plano do Firebase~~ **Mitigada na 473ª publicação.** Uma rotina diária no GitHub Actions lê o banco inteiro (só leitura, conta de serviço própria), cifra com senha (AES-256-GCM) e guarda o arquivo por 90 dias fora do Firebase, sem plano pago. A cada cópia confere se o histórico explica todas as mudanças desde a anterior. Resta: o arquivo fica no GitHub (repositório público: o arquivo cifrado pode ser baixado por qualquer pessoa, só a senha abre); a senha é de uma pessoa; a rotina para se o repositório ficar 60 dias sem atividade | M | backup diário cifrado; conferência do histórico; export à mão continua | Configurar o apêndice B; arquivar cópias mensais em local da GQ; teste de restauração | `[ PREENCHER ]` |
| L7 | O administrador fixo usa conta pessoal (machadovictorchaves@gmail.com) | M | — | Conta institucional; trocar exige publicar as regras | `[ PREENCHER ]` |
| L8 | ~~As regras do banco são publicadas à mão; nada confere que o publicado é o do repositório~~ **Fechada na 38ª publicação.** Merge que muda o `firestore.rules` roda os testes no emulador, espera aprovação no ambiente `regras-producao` e publica pela API, conferindo a leitura de volta e guardando registro. Conferência semanal só de leitura avisa se o que está no ar desviar. Resta: o registro do CI expira em 90 dias (baixar e arquivar) e a aprovação é de uma pessoa | B | aprovação obrigatória; conferência semanal; IQ-04 | Arquivar cada `registro-regras.json` no dossiê da GQ | `[ PREENCHER ]` |
| L9 | Fotos de parcela ficam no aparelho que fotografou, por decisão de produto reafirmada em 06/11/2026 e em 14/12/2026 (não sobrecarregar o servidor). **Desde a 473ª publicação** cada pessoa pode ligar, no próprio aparelho, uma cópia das fotos para o seu Google Drive (desligada por padrão; o servidor do Agracta não recebe as fotos). Os metadados seguem sincronizando | A, se foto for dado bruto | slides e originais exportáveis; cópia opcional no Google Drive (apêndice C) | Definir no POP se foto é dado bruto e, se for, se a cópia no Drive é obrigatória | `[ PREENCHER ]` |
| L10 | Validação ainda não executada | A | — | Executar IQ/OQ/PQ deste documento | `[ PREENCHER ]` |

---

## 11. Controle de mudanças e revalidação

### 11.1 Como uma mudança entra

1. Toda mudança entra no `main` por commit. O site publica o `main`.
2. Mudança por pull request passa pelo CI (`conferir.sh --pull-request` e
   `npm run test:regras`). Mudança enviada direto pela web passa antes pelo
   portão no computador (duplo clique em "Conferir antes de publicar").
3. Cada publicação do app ganha uma entrada numerada no `LEIA-ME.txt`: o que
   mudou, por quê, o que conferir depois de subir e quais testes.
4. As regras do Firestore são publicadas **pelo CI** ("Regras do banco —
   publicar"), nunca à mão: o merge que muda o `firestore.rules` roda os testes
   no emulador e espera aprovação; a aprovação vem **depois** de o app novo
   entrar nos aparelhos. O registro (`registro-regras.json`: commit, quem
   aprovou, versão antes e depois, SHA-256) vai para o dossiê. Publicar pelo
   Console ou pelo `firebase-tools` é desvio, e a conferência semanal acusa
   (apêndice A).

### 11.2 Classificação

| Classe | O que toca | O que se repete |
|---|---|---|
| **Crítica** | qualquer arquivo da lista abaixo | OQ automática (registro novo) + os OQ manuais do requisito afetado + nova versão validada |
| **Normal** | interface, textos, funções fora do escopo (§1) | OQ automática (registro novo); anotar no histórico deste documento |
| **Documentação** | só `docs/`, `README`, `LEIA-ME` | nada |

Arquivos de classe crítica (conferidos pelo teste de rastreabilidade — se um for
renomeado, esta lista acompanha):

<!-- criticos:inicio -->
- `firestore.rules` — URS-01, 02, 04, 07, 08, 17
- `firebase-sync.js` — URS-04, 07, 11, 13
- `acesso-horario.js` — URS-02
- `eventos-app.js` · `trilha-formal.js` — URS-05, 08
- `vendor/eventos-core.js` · `vendor/observacao-core.js` — URS-05, 08
- `vendor/versoes-core.js` — URS-07, 12, 13
- `vendor/assinatura-core.js` — URS-06
- `vendor/protocolo-vivo-core.js` — URS-09
- `vendor/papeis-core.js` · `papeis-app.js` — URS-17
- `vendor/avaliacao-core.js` · `vendor/pendencias-core.js` — URS-03, 10
- `estatistica.js` — URS-14
- `vendor/dose-core.js` · `vendor/biocalc-campo-core.js` · `vendor/biocalc-lab-core.js` · `vendor/aplicacao-core.js` — URS-14
- `vendor/relatorio-core.js` · `relatorio-estudo.js` — URS-15
- `sw.js` · `runtime-status.js` · `pwa-update.js` — URS-16
- `p2p-sync.js` — URS-11, 16
- `vendor/mascara-core.js` — visualização de andamento, OQ-19
- `tools/regras-banco.cjs` · `.github/workflows/regras-publicar.yml` — URS-16
- `app.js` — **crítico quando a mudança toca** gravação, avaliação, assinatura, finalização, protocolo, exclusão ou restauração
- `mcp/escrita.cjs` · `mcp/firebase.cjs` · `mcp/oauth.cjs` · `mcp/app-agracta.cjs` — URS-19
<!-- criticos:fim -->

### 11.3 Revalidação periódica

Mesmo sem mudança crítica: a cada `[ PREENCHER: 12 ]` meses, refazer IQ-02 a
IQ-08 e um registro novo da OQ automática.

### 11.4 Etiqueta da versão validada

Depois da validação aprovada e assinada, o commit validado recebe uma etiqueta
no GitHub, para qualquer pessoa achar exatamente aquele código depois:
**Releases → Draft a new release → Choose a tag** → `validado-1.0` →
*Target*: o commit validado → título "Versão validada 1.0" → publicar. Cada
revalidação aprovada ganha a seguinte (`validado-1.1`, `validado-2.0`).

---

## 12. Conclusão e liberação

| | |
|---|---|
| Resultado | `[ PREENCHER: Aprovado / Aprovado com ressalvas / Reprovado ]` |
| Ressalvas (lacunas aceitas e por quê) | `[ PREENCHER ]` |
| Validado por | `[ PREENCHER: nome, função, assinatura, data ]` |
| Revisado pela Garantia da Qualidade | `[ PREENCHER: nome, assinatura, data ]` |
| Liberado para uso em estudos BPL por | `[ PREENCHER: nome, função, assinatura, data ]` |

---

## Apêndice A — Publicação das regras pelo CI: configuração

Feito uma vez, por quem administra o projeto Firebase e o repositório. Sem os
passos 1 a 4 o CI não publica nada (o job falha dizendo que falta credencial) e
a conferência semanal só avisa que não está configurada.

1. **Duas contas de serviço** no Google Cloud do projeto `agracta-vyktorbio`
   (Console do Google Cloud → IAM e administrador → Contas de serviço):
   - `agracta-regras-publicar`, papel **Administrador de regras do Firebase**
     (`roles/firebaserules.admin`);
   - `agracta-regras-leitura`, papel **Leitor de regras do Firebase**
     (`roles/firebaserules.viewer`).

   Nenhuma das duas lê ou grava dado do banco: só as regras. Para cada uma,
   Chaves → Adicionar chave → JSON. O arquivo baixado é a credencial: não vai
   para o repositório nem para e-mail, e é apagado do computador depois do
   passo 3.
2. **Ambiente de aprovação** no GitHub (repositório → Settings → Environments →
   New environment) com o nome `regras-producao`: marcar **Required reviewers**
   com quem pode aprovar a publicação, e em **Deployment branches** limitar a
   `main`.
3. **Segredos**:
   - dentro do ambiente `regras-producao` → Environment secrets →
     `FIREBASE_REGRAS_PUBLICAR` = conteúdo do JSON da conta de publicar;
   - no repositório (Settings → Secrets and variables → Actions → Repository
     secrets) → `FIREBASE_REGRAS_LEITURA` = conteúdo do JSON da conta de leitura.
4. **Primeira conferência**: Actions → "Regras do banco — conferir" → Run
   workflow. Se der DIFERENTES, a página mostra a diferença; publicar o `main`
   por Actions → "Regras do banco — publicar" → Run workflow → `publicar`.

**Como fica cada mudança de regra:** PR (CI testa) → merge → o job "publicar"
espera → abrir o app duas vezes em cada aparelho → dar papéis no Painel Admin,
se a mudança pedir → **Review deployments → Approve** → baixar o artefato
`registro-regras` e arquivar.

**Se uma regra travar a sincronização de algum aparelho:** Run workflow →
`voltar`, com `versao_anterior` = o valor de `antes.ruleset` do registro da
publicação. A conferência semanal fica vermelha até a correção subir — é o
esperado, e a volta fica registrada.

**Uso local** (emergência, com o CI fora): `FIREBASE_TOKEN_ACESSO=$(gcloud auth
print-access-token) node tools/regras-banco.cjs conferir` lê sem mudar nada; o
mesmo com `publicar` publica e confere. Publicação local é desvio: registrar o
motivo e arquivar o `--registro` gerado.

---

## Apêndice B — Backup automático do banco: configuração

Feito uma vez, por quem administra o projeto Firebase e o repositório. Sem os
passos 1 e 2 a rotina "Backup do banco" roda, avisa que não está configurada e
não faz nada.

1. **Conta de serviço só de leitura** (Console do Google Cloud do projeto
   `agracta-vyktorbio` → IAM e administrador → Contas de serviço → Criar):
   nome `agracta-backup-leitura`, papel **Leitor do Cloud Datastore**
   (`roles/datastore.viewer`). Ela lê o banco e não grava nada. Chaves →
   Adicionar chave → JSON; o arquivo baixado é a credencial: não vai para o
   repositório nem para e-mail, e é apagado do computador depois do passo 2.
2. **Segredos do repositório** (Settings → Secrets and variables → Actions →
   Repository secrets):
   - `FIREBASE_BACKUP_LEITURA` = conteúdo do JSON do passo 1;
   - `AGRACTA_BACKUP_SENHA` = uma senha de 16 caracteres ou mais, guardada fora
     do computador (cofre de senhas ou envelope lacrado na GQ). **Sem ela o
     backup não abre: perder a senha é perder as cópias.**
3. **Primeira cópia**: Actions → "Backup do banco" → Run workflow →
   `completo`. Ao terminar, o resumo mostra quantos documentos de cada coleção
   foram copiados e se o histórico conferiu; o arquivo fica no artefato
   `backup-banco`.

**Como funciona:** todo dia às 03h41 (horário de Brasília) a rotina conta os
documentos antes de ler (para nunca passar da cota grátis de 50 mil leituras por
dia; o limite padrão é 15 mil), lê tudo, cifra com a senha (PBKDF2 + AES-256-GCM)
e guarda por 90 dias. O histórico é lido inteiro no dia 1º de cada mês e, nos
outros dias, só o que é novo desde a cópia anterior. Se o histórico inteiro não
couber no limite, a primeira cópia leva todos os documentos e os registros mais
recentes que cabem, e o resumo avisa quantos ficaram só no banco. A cada cópia, a rotina
reconstrói o estado anterior a partir do histórico e confere com a cópia de
ontem: se alguma mudança não estiver no histórico, a rotina fica vermelha (o
arquivo é guardado mesmo assim).

**O resumo público mostra só totais.** O conteúdo só existe cifrado. Como o
repositório é público, qualquer pessoa com conta no GitHub consegue baixar o
arquivo cifrado; sem a senha ele não abre.

**Restaurar:** baixar o artefato, abrir o app como quem tem o papel de
restaurar → Menu ☰ → **Importar** → escolher o `agracta-banco-AAAA-MM-DD.json` →
digitar a senha. O app recria os dados (locais, estudos, avaliações e o resto).
Histórico, membros, eventos e política não são recriados pela tela: ficam no
arquivo e podem ser lidos com
`AGRACTA_BACKUP_SENHA=… node tools/backup-banco.cjs abrir arquivo.json --saida legivel.json`.

**Atenção:** o GitHub desliga rotinas agendadas de repositórios sem atividade há
60 dias. Se isso acontecer, Actions → "Backup do banco" → Enable workflow.

**Arquivo da GQ:** baixar a cópia do dia 1º de cada mês e guardar em local
segregado, porque o GitHub apaga cada artefato após 90 dias.

---

## Apêndice C — Cópia das fotos no Google Drive: configuração

A cópia é opcional e cada pessoa liga no próprio aparelho (Menu ☰ → **Fotos no
Google Drive**). As fotos vão do aparelho direto para o Google Drive da própria
pessoa, na pasta `Agracta - fotos/<código do estudo>`; o servidor do Agracta não
recebe nenhuma foto. O app só enxerga os arquivos que ele mesmo criou no Drive
(permissão `drive.file`).

Feito uma vez, por quem administra o projeto do Google Cloud:

1. Console do Google Cloud do projeto `agracta-vyktorbio` → APIs e serviços →
   Biblioteca → **Google Drive API** → Ativar.
2. APIs e serviços → Tela de permissão OAuth: tipo **Externo**, nome "Agracta",
   adicionar o escopo `.../auth/drive.file` (não sensível) e **Publicar o app**
   (sem isso só contas de teste conseguem ligar).
3. APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth →
   **Aplicativo da Web**, com origem JavaScript autorizada
   `https://agracta.com.br`.
4. Colocar o ID do cliente em `firebase-config.js`
   (`window.AGRACTA_GOOGLE_DRIVE_CLIENT_ID`) e publicar. Sem o ID a tela mostra
   que o recurso ainda não foi configurado e o interruptor fica desligado.

O envio é manual (botão "Enviar fotos pendentes"), lembra quais fotos já subiram
e não apaga nada do aparelho nem do Drive.

---

## Histórico deste documento

| Versão | Data | Alteração |
|---|---|---|
| 2.8 | 22/12/2026 | Gravação pelo agente MCP entra no escopo crítico (decisão de Victor em 22/12/2026): §1, §2, R12, URS-19, OQ-21 e arquivos do servidor `mcp/` na lista de mudança crítica |
| 2.7 | 14/12/2026 | 473ª publicação: L2 fechada (o banco exige o registro do histórico para estudos, arquivo, aplicações e avaliações), L6 mitigada (backup diário cifrado com conferência do histórico, apêndice B), L9 com cópia opcional das fotos no Google Drive de cada pessoa (apêndice C) |
| 1.0 | 14/06/2026 | Emissão inicial (Supabase) |
| 2.5 | 18/10/2026 | Mudança normal de interface: download direto de PNG/SVG dos gráficos de barras, evolução e ranking (`tests/test_estudo_figuras.js`, `tests/test_estudo_pagina.js`). Exporta a projeção cegada, incluindo a área fora da rolagem, sem alterar dados ou cálculos. Preserva a prancha em faixas da 39ª publicação. OQ automática registrada por `tools/registro-oq.sh`. |
| 2.4 | 18/10/2026 | URS-14: `tests/test_prancha_faixas.js` na matriz. Ensaio em faixas passa a ter folha de gráficos, descritiva: cada tratamento entra com a média dos trechos lidos (subamostras), nunca com os trechos como blocos; sem ANOVA, letras nem barra de erro. Mudança normal (`app.js` na montagem da folha, `prancha.html`): OQ automática |
| 2.3 | 18/10/2026 | L8 fechada: regras do banco publicadas pelo CI depois dos testes no emulador e de aprovação no ambiente `regras-producao`, com registro e leitura de volta; conferência semanal só de leitura; caminho de volta para a versão anterior. URS-16 passa a cobrir as regras (`tests/test_regras_banco.js`), IQ-04 reescrita, §11.1 e apêndice A |
| 2.6 | 06/11/2026 | Candidata v392: administrador único, restauração das proteções, fim de janela sem promessa falsa de envio, versão e diagnóstico, P2P e mapa de andamento. OQ-18/19/20 e POP de contingência. Validação formal pendente |
| 2.2 | 17/10/2026 | URS-14: `tests/test_prancha_uma_repeticao.js` na matriz. A folha de gráficos com uma repetição sai descritiva (`Est.descrever`: médias, AACPD e Abbott, sem ANOVA, letras nem barra de erro) e não imprime p quando não há resíduo. Mudança crítica em `estatistica.js` (§11.2): registro novo da OQ automática e OQ-15 |
| 2.1 | 16/10/2026 | Papéis (URS-17, R11, OQ-17, IQ-09): papel no cadastro, tabela "quem pode o quê" no Painel Admin, conferida pelo banco para finalizar, reabrir, aprovar, emendar e excluir. L1 passa a cobrir só o que fica na tela |
| 2.0 | 11/10/2026 | Reescrita para o Firebase: arquitetura atual, histórico e eventos no servidor, protocolo vivo, assinatura por SHA-256; matriz de rastreabilidade conferida por teste; OQ automática com registro; lacunas L1–L10; controle de mudanças por classe. Junta e substitui `docs/conformidade/validacao-sistema.md` |

### Fontes
- OECD — *Application of GLP Principles to Computerised Systems*, Advisory Document Nº 17 (2016). No Brasil: NIT-Dicla-038.
- OECD — *GLP Data Integrity*, Advisory Document Nº 22 (2021).
- OECD — *Principles of Good Laboratory Practice*, Nº 1. No Brasil: NIT-Dicla-035.
- ISPE — GAMP 5, 2ª edição (2022): categorias de software e abordagem baseada em risco.
