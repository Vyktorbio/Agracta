# Auditoria geral — 01/12/2026

Feita sobre o `main` em `62bf0ed` (onda 1, 24/11/2026), antes de começar a onda 2.
Objetivo: saber o que está sólido, o que está quebrado sem ninguém ver e em que
ordem atacar.

## O que foi rodado

| Conferência | Resultado |
|---|---|
| `bash conferir.sh --pull-request` (sintaxe + todos os `tests/test_*.js`) | **PODE SUBIR** — nada quebrado |
| `tests/test_*.py` (proxy, solo, clima, relevo, satélites, EPPO, AgroAPI) | todos OK |
| `tests/motor_*.py` com as versões que o app embarca no Pyodide (numpy 1.26.4, scipy 1.12, pandas 2.2.0, statsmodels 0.14.2, Python 3.12) | **10/10 OK** |
| `tests/motor_*.py` com as versões atuais do PyPI (statsmodels 0.15, pandas 3) | **5/10 FALHAM** — ver A1 |
| `npm run test:regras` (Firestore no emulador: acesso, papéis, portal, histórico, eventos, sync, P2P, mídia) | todos OK — inclusive as mudanças de sync da onda 1, que entraram sem PR |
| Versões `?v=` do `index.html` × `ASSETS` do `sw.js` | iguais; o que só está no `sw.js` é módulo sob demanda |
| `tools/css-mortas.cjs` / `tools/css-sobrepostas.cjs` | 0 regras mortas; 1 declaração sempre vencida |
| Varredura de segredos no código e no histórico | só a chave pública do Firebase (pública por desenho) |
| Abrir o app num navegador headless | **não rodou** — permissão recusada nesta sessão |

---

## ALTA

### A1. O CI dos motores estatísticos vai ficar vermelho no próximo PR

`conferir-integracoes.yml` instala `numpy scipy pandas statsmodels` **sem versão**.
Hoje isso traz statsmodels 0.15, que removeu `model.data.design_info`. Cinco testes
caem em `estatistica/bioengine/posthoc.py:107`:

```
AttributeError: 'PandasData' object has no attribute 'design_info'
```

(`motor_blocos`, `motor_efeito_ambiente`, `motor_equivalencia`, `motor_mistos`,
`motor_rotas_novas`).

O app **não** está quebrado: ele roda statsmodels 0.14.2 do Pyodide embarcado, e com
essas versões os 10 testes passam. O problema é o portão testar contra outra
biblioteca. Desde a onda 1 o `conferir.sh` roda os `motor_*.py` quando encontra as
bibliotecas, e falha vira `NÃO SUBA` — então o primeiro PR depois desta auditoria
reprova sem ter mexido em nada.

(Uma primeira versão desta auditoria dizia que o laço `for t in tests/motor_*.py`
do workflow escondia falhas do meio. Não esconde: o Actions roda `bash -e`, que
para no primeiro erro.)

**Corrigido nesta mesma branch:**
- `tests/requirements-motor.txt` fixa as versões do `estatistica/pyodide/`. O CI
  instala a partir dele, e o aviso de "pulado" do `conferir.sh` também aponta
  para ele.
- `posthoc.especificacao()` lê `design_info` (0.14) ou `model_spec` (0.15), e os
  quatro motores que usavam o atributo direto (`posthoc`, `glmcount`,
  `contrastes`, `mistos`) passaram a usá-la. Os 10 `motor_*.py` passam nas duas
  versões. No Pyodide 0.14.2 o comportamento é o mesmo de antes, então nenhum
  aparelho precisa da versão nova com urgência.

### A2. A senha do Painel Admin é uma chave-mestra no código público

`app.js` (`ensureConfig`, `confirmAdminAuth`, `saveAdminSettings`):

- O hash SHA-256 `21ecaab5…` está fixo no código e é aceito **sempre**, mesmo depois
  de trocar a senha. Sem sal: quem lê o repositório pode tentar quebrar offline.
- As senhas antigas `admin123`, `mPskeYv` e `mPsk3Yv` estão em texto no código.
  Se alguma delas é usada em outro lugar, deve ser trocada lá.
- `__config.adminPassword` sincroniza com o workspace e qualquer membro ativo lê.
- O campo de senha aceita colar o próprio hash de 64 caracteres (passa sem saber a
  senha).
- Destravar com a senha regrava `__config.adminEmail` com o e-mail logado e sincroniza.
  A mescla de `__config` dá prioridade a quem bate com o `adminEmail` da nuvem — que
  qualquer membro pode gravar.

**Limite do estrago:** as regras do Firestore não usam essa senha. `members`,
`politica` e portais só aceitam o e-mail do administrador no token. O impacto fica no
que o próprio app decide no aparelho (`allowedUsers`, `delUsers`, telas do painel).

**Corrigido em 02/12/2026 (app.js v244, agracta-app-v401):** o painel abre só para
a conta do administrador, sem senha. Saíram o hash fixo, as senhas antigas, o
atalho do hash, o bloco de configuração da senha e a função `sha256`. A senha
legada que ainda chegar da nuvem é apagada, o `adminEmail` ficou fixo e a mescla
de `__config` decide pela conta logada. O teste é `tests/test_admin_sem_senha.js`.
Como a senha antiga continua no histórico do git, se ela for usada em outro lugar,
deve ser trocada lá.

### A3. Publicação direta no `main`, sem passar pelo CI

A onda 1 (`62bf0ed`) e três "Add files via upload" foram direto para o `main`. Um
desses uploads (`d43fe4b`, 03/11) trocou o `firestore.rules` por uma versão de 56
linhas: **sem** janela de horário, papéis, histórico só-de-acréscimo nem eventos
imutáveis. A versão completa voltou três dias depois (`01acaf9`). Os testes de regra
pegariam isso num PR. (A publicação das regras depende de aprovação manual, e a
conferência semanal diz que o que está no ar hoje é igual ao repositório.)

**Correção:** proteger o `main` no GitHub, com o check "Conferir Agracta e
permissões" obrigatório antes do merge.

---

## MÉDIA

### M1. O catálogo Agrofit não atualiza desde setembro

`atualizar-agrofit.yml` falhou em todas as execuções semanais desde 14/09 (12
seguidas): `GitHub Actions is not permitted to create or approve pull requests`. A
cada semana sobra uma branch `automation/agrofit-*` (12 hoje) e o `data/agrofit.json`
não muda.

**Correção:** em Settings → Actions → General, ligar "Allow GitHub Actions to create
and approve pull requests". Ou o workflow só empurra a branch e avisa, sem abrir PR.
Depois disso, apagar as branches órfãs.

**Revisto em 03/12/2026 (agracta-app-v403).** A contagem estava errada: das 12
branches, 10 são `automation/agrofit-*` e 2 são `automation/eppo-*`. O workflow do
EPPO tem o mesmo passo e o mesmo defeito. Nenhum dos dois chegou a abrir um PR.
- *Catálogo:* atualizado neste PR com os dados abertos do MAPA de 03/12. São 4.434
  produtos (antes 4.397, de 03/09): entraram 46 registros e saíram 9.
- *Workflows:* os dois usam `tools/abrir-revisao.sh`. A branch é fixa e reescrita a
  cada execução. Um PR já aberto é atualizado. Se o GitHub recusar o PR, o resumo da
  execução traz o link para abrir à mão e diz qual chave ligar. Depois de abrir o PR,
  o workflow pede o CI, porque um PR aberto pelo token do Actions não dispara o CI
  sozinho e ficaria travado com o A3. Teste: `tests/test_abrir_revisao.js`.
- *Fica com o dono do repositório:* ligar a chave acima (as configurações de Actions
  não são alcançáveis desta sessão) e apagar as 12 branches antigas.

### M2. A abertura carrega 3,8 MB de JavaScript, todo bloqueante

`index.html` tem 83 `<script>` sem `defer`/`async`, somando ~3,8 MB (o `app.js`
sozinho tem 1,6 MB, 518 KB comprimido, 25,7 mil linhas). Depois da primeira visita o
Service Worker serve do aparelho, mas o custo de interpretar continua em toda
abertura, e pesa em celular de entrada no campo. O padrão de módulo sob demanda já
existe (3D, probit, galeria, relatório, estatística). Falta aplicá-lo ao que não é
necessário na primeira tela.

**Primeiro passo:** medir no aparelho (Chrome remoto → Performance) quanto tempo leva
até o mapa responder, para decidir o que vale adiar.

**Medido e atacado em 03/12/2026 (app.js v245, firebase-sync.js v36, agracta-app-v402).**
A medição rodou num Chromium headless com a CPU 4× mais lenta, servindo os arquivos
do disco, com um workspace sintético de 40 quadras e 120 estudos (6 tratamentos × 4
repetições, 8 avaliações completas cada). Foi medida a segunda abertura, como no
aparelho do técnico.

O tamanho dos arquivos pesa menos do que parecia. Com o Service Worker, o Chrome já
guarda o código compilado. O que travava a tela era trabalho repetido ao abrir:

| Causa | Custo na abertura | Correção |
|---|---|---|
| `todayISO()` criava um `Intl.DateTimeFormat` por chamada, e o mapa chama milhares de vezes | ~85 ms | um formatador por idioma + opções + fuso (`_agFormatador`) |
| backup "ao abrir" serializava e gravava tudo com o mapa travado | ~100 ms | o retrato sai na hora; a gravação, no primeiro momento ocioso |
| selos de Hoje e Agenda recalculavam os eventos de todos os estudos | ~70 ms | logo depois do primeiro quadro |
| conferência do cofre offline: `stable(clean())` do estado inteiro, dos dois lados | ~280 ms | JSON nativo primeiro (`mesmoEstado`) |

Resultado, mediana de 5 rodadas: `init()` 432 → 277 ms; conferência do cofre 283 →
60 ms; maior trava contínua 538 → 306 ms. Teste: `tests/test_abertura_leve.js`.

**O que sobra:** desenhar o mapa (Leaflet + máscara de andamento por quadra, ~150 ms)
e o progresso de cada avaliação, que é calculado de novo para a cor da quadra. Adiar
módulos inteiros só valeria depois de medir no aparelho, com o Service Worker ativo.

### M3. Arrumação do repositório

- Mais de 125 branches (40 `claude/`, 25 `codex/`, 16 `feat/`, 12 `automation/`…),
  a maioria já mesclada.
- `LEIA-ME.txt` tem 154 KB e 3.378 linhas de notas de publicação; o que importa agora
  fica enterrado.

**Revisto em 04/12/2026:**
- *LEIA-ME:* as notas de 03/09 a 19/10/2026 foram para `docs/LEIA-ME-HISTORICO.txt`, sem
  mudar o texto. O `LEIA-ME.txt` ficou com as publicações de novembro em diante (14 KB)
  e aponta para o histórico no fim. Nenhum script lê o arquivo.
- *Branches:* apagar branch alheia é bloqueado nesta sessão. Fica com o dono do
  repositório. As 12 `automation/*` antigas já não se repetem desde o M1.

### M4. Detalhes nas regras do Firestore

- `memberPath()` usa o e-mail do token sem `.lower()`, mas P2P e portal usam
  `.lower()`. Um e-mail com maiúscula no token não acharia o próprio cadastro.
- `clientPortals/{p}/reports/{r}`: qualquer membro ativo pode **apagar** relatório
  publicado.

**Revisto em 03/12/2026:**
- *E-mail:* corrigido. `memberPath()` e a leitura do próprio cadastro usam
  `.lower()`. Os campos de autor (`por`, `enviadoPor`, `atualizadoPor`) passam por
  `ehDaSessao()`, que compara sem diferenciar maiúsculas. Isso foi necessário
  porque o app grava o histórico com o e-mail como veio e os eventos em
  minúsculas. Teste no emulador: `tests/email-maiusculas-rules.cjs`.
- *Relatório do portal:* mantido como está, de propósito. A atualização automática
  (`integracoes-clientes.js`, `atualizarAutomaticamente`) roda no aparelho de
  qualquer membro e apaga o relatório de um estudo que deixou de existir. Restringir
  a exclusão ao administrador travaria essa atualização nos aparelhos dos técnicos.
  Além disso, quem pode apagar já pode reescrever o conteúdo (`create, update`).

---

## BAIXA

- `P2p Sync.js` tem espaço e maiúscula no nome, fora do padrão do resto. Funciona,
  mas precisa de aspas em todo script e de `%20` em URL.
- Os workflows usam `actions/*@v4` em Node 20, que o GitHub já marca como obsoleto.
- 81 `TODO`/`FIXME`/`XXX` no código próprio.

**Revisto em 04/12/2026 (agracta-app-v408):**
- *Nome com espaço:* `P2p Sync.js` virou `p2p-sync.js` no HTML, no pré-cache, no teste e
  na validação. `tests/test_nomes_arquivos.js` impede outro nome com espaço no que o app
  carrega.
- *Actions:* todas em Node 24. São checkout v7, setup-node v7, setup-python v7,
  setup-java v6 e upload-artifact v7, as versões atuais nos repositórios oficiais. A
  partir da v5, o setup-node liga cache sozinho. Ele ficou desligado
  (`package-manager-cache: false`), como o próprio README recomenda para workflows com
  permissão de escrita. O CI do PR exercita checkout, node, java e python. O
  upload-artifact só roda nos workflows de regras.
- *TODOs:* a contagem estava errada. Os 81 eram "TODO" no sentido de "todo/toda" em
  português e "MÉTODO". Não há nenhum `TODO`/`FIXME` de verdade no código próprio.

---

## O que está sólido

- 300+ arquivos de teste passando. O portão distingue "pulado" de "ok" e confere as
  versões de cache.
- Regras do Firestore bem desenhadas: histórico e eventos são só-de-acréscimo, com hora
  e autor do servidor, e o id do evento é o SHA-256 conferido no servidor. Papéis e
  janela de horário ficam no banco. Uma conferência semanal compara o que está no ar
  com o repositório.
- O HTML dinâmico escapa de forma consistente. A varredura não achou nenhum dado do
  usuário entrando sem escape.
- O proxy confere o token do Firebase (RS256, emissor, validade) e o cadastro ativo,
  e restringe CORS a uma lista de origens. Tem 69 testes de login.
- O CSS não tem regra morta.

---

## Ordem proposta — onda 2

1. **A1**: fixar as versões no CI, consertar o laço e deixar `posthoc.py` compatível com
   statsmodels 0.15. Antes de qualquer outro PR, senão tudo reprova.
2. **A2**: tirar a senha-mestra e fazer o admin depender só do e-mail.
3. **A3 + M1**: proteger o `main` e destravar o Agrofit. São ajustes nas configurações
   do GitHub, que só o dono do repositório faz.
4. **M4**: ajustes nas regras, com teste no emulador.
5. **M2**: medir e tirar da abertura o trabalho repetido (feito em 03/12; ver M2).
6. **M3** e itens baixos: arrumação (feito em 04/12, menos apagar branches; ver M3 e BAIXA).
