# Agracta MCP — o agente de IA lendo o Agracta

Um servidor pequeno que liga o seu agente de IA (Claude, ChatGPT e outros que aceitam
conectores MCP) ao banco do Agracta. Ele lê; e, para a conta liberada em `MCP_ESCRITA`,
também lança e corrige notas, registra aplicação, avaliação, parcela perdida e desvio,
sempre com prévia e confirmação.
Nesta fase só a conta do administrador conecta.

## O que o agente consegue fazer

| Ferramenta | O que devolve |
| --- | --- |
| `listar_estudos` | Estudos com código, cultura, alvo, local, patrocinador e situação; filtros e busca |
| `ver_estudo` | Tratamentos, doses, testemunha usada, aplicações (data, BBCH, clima), avaliações, parcelas perdidas e próximos eventos |
| `ver_avaliacao` | Notas por parcela e variável, parcelas perdidas, situação e assinatura |
| `resumo_resultados` | Média por tratamento e % de controle com as mesmas fórmulas da tela |
| `agenda` | Aplicações e avaliações previstas e atrasadas nos estudos em andamento |
| `estoque` | Itens, lotes e saldo de cada lote |

Nenhuma dessas grava. Os números saem do próprio código do app (`mcp/app-agracta.cjs`
carrega os mesmos arquivos do `index.html`), então batem com a tela. O resultado
oficial de um estudo continua sendo o relatório assinado.

## Gravação (só com `MCP_ESCRITA`)

| Ferramenta | O que faz | Recusa quando |
| --- | --- | --- |
| `criar_estudo` | Estudo novo numa quadra: tratamentos com dose e papel, repetições, DBC ou DIC, sorteio pela semente do estudo, aplicações e avaliações programadas, variáveis. Protocolo em rascunho | código repetido, menos de 2 tratamentos, escala sem legenda, delineamento que não seja DBC ou DIC |
| `lancar_notas` | Notas em células vazias: valor, sub-amostras ou n/N | célula já lançada, avaliação assinada, estudo finalizado, parcela perdida, valor fora da faixa |
| `corrigir_nota` | Troca nota já lançada, com motivo | sem motivo, avaliação assinada, estudo finalizado |
| `registrar_desvio` | Desvio de protocolo ou observação, no estudo e na trilha | sem texto, data futura, repetido, estudo finalizado |
| `declarar_parcela_perdida` | Parcela perdida a partir de uma data, com motivo | sem motivo, leitura da parcela a partir da data, estudo finalizado |
| `nova_avaliacao` | Avaliação vazia numa data, com as variáveis da anterior ou as informadas | data futura, já existe avaliação na data (sem `mesmoDia`), estudo finalizado |
| `registrar_aplicacao` | Aplicação feita: data, hora, BBCH, clima, observação; memória de cálculo como o app | data ou hora futura, outro dia sem motivo, repetida, estudo finalizado |
| `baixar_estoque` | Baixa nos lotes do que a memória de cálculo de uma aplicação manda e ainda não saiu (como "conferir baixa em lote") | sem memória de cálculo, nada pendente, estudo finalizado |

Na aplicação, o clima que a pessoa disser vale como medição manual; o que faltar vem do
modelo meteorológico (Open-Meteo) na **data e hora da aplicação**. A estação, o GPS e a
baixa de estoque dos lotes ficam para quando a aplicação for salva no app.

- **Prévia e confirmação:** a primeira chamada só mostra o que muda (parcela, variável,
  de → para) e devolve um código de conferência. Grava só com `confirmar: true` e esse
  código; se o estudo mudou no meio, volta uma prévia nova.
- **Igual ao app:** a mudança é feita pelas funções do app (carimbo por célula, trilha
  com origem "agente MCP") e gravada na mesma transação que o app usa: documento,
  registro em `historico` e raiz com a revisão seguinte. As regras do banco conferem
  tudo. Se outro aparelho gravou depois da leitura, o banco recusa e nada muda.
- **Fora:** assinar, aprovar protocolo, finalizar, reabrir e apagar. Em BPL a
  assinatura eletrônica é ato da própria pessoa.
- **Ligar:** ponha o seu e-mail em `MCP_ESCRITA` no Render e **conecte o agente de
  novo** (desconectar e conectar): permissão emitida antes continua só lendo.
- **Teto:** 500 células ou registros gravados por dia (`MCP_TETO_GRAVACOES`).

## Como a segurança funciona

- **Login do Agracta:** o agente abre a página de login do servidor; você entra com a
  mesma conta do app (Google ou e-mail e senha).
- **Lista de contas:** só os e-mails em `MCP_CONTAS` conectam. Qualquer outra conta é
  recusada, mesmo de membro ativo.
- **Regras do banco:** o servidor não tem conta própria no Firebase. Ele lê com a sua
  credencial, então o `firestore.rules` decide tudo, como no app: membro ativo, janela
  de horário, conta vinculada ao cadastro.
- **Nada guardado no servidor:** a permissão do agente é uma caixa fechada com a senha
  `MCP_SEGREDO`. Trocar essa senha desliga todos os agentes na hora. Trocar a senha da
  sua conta do Agracta também desliga.
- **Cota:** no máximo 2 000 leituras do banco por dia pelo agente (`MCP_TETO_LEITURAS`),
  para não gastar a cota de 50 mil da equipe. Respostas ficam guardadas por 5 minutos.
- **Registro:** cada consulta (conta, ferramenta, estudo, hora) vai para o log do Render.

## Publicar no Render (passos seus)

1. **Conta:** entre em render.com e crie a conta, se ainda não tiver (pode ser a mesma
   do proxy do NDVI).
2. **Serviço novo:** New → Web Service → escolha o repositório `Vyktorbio/Agracta`.
   - Name: `agracta-mcp`
   - Branch: `main`
   - Runtime: Node
   - Build Command: `echo ok` (o servidor não tem dependências para instalar)
   - Start Command: `node mcp/servidor.cjs`
   - Plan: Free
3. **Variáveis** (Environment):
   - `MCP_CONTAS`: o seu e-mail de administrador do Agracta.
   - `MCP_ESCRITA` (opcional): o mesmo e-mail, para o agente poder gravar.
   - `MCP_SEGREDO`: uma senha longa e aleatória, com 40 caracteres ou mais. Não use uma
     senha que você já usa em outro lugar. Não precisa anotar: se perder, gere outra e
     conecte o agente de novo.
4. **Firebase (para o botão do Google):** no console do Firebase, Authentication →
   Settings → Authorized domains → Add domain → o endereço que o Render deu, sem
   `https://` (por exemplo `agracta-mcp.onrender.com`). Sem isso, só o login com e-mail
   e senha funciona.
5. **Conferir:** abra `https://<endereço do Render>/saude`. Deve aparecer `{"ok":true,...}`.

## Conectar o Claude

No Claude: Configurações → Conectores → Adicionar conector personalizado → endereço
`https://<endereço do Render>/mcp`. O Claude abre a página de login do Agracta; entre
com a sua conta. Pronto.

No plano gratuito do Render, o serviço dorme depois de 15 minutos sem uso. A primeira
pergunta depois disso demora perto de um minuto.

## Desligar

- Um agente: remova o conector no próprio agente.
- Todos de uma vez: troque `MCP_SEGREDO` no Render.
- O servidor inteiro: suspenda o serviço no Render.

## Testes

- `node tests/test_mcp_servidor.js`: login, PKCE, lista de contas, ferramentas e só leitura,
  com o Google e o banco de mentira. Roda no `conferir.sh`.
- `tests/mcp-rules.cjs`: as leituras do servidor contra o emulador com as regras de verdade
  (membro ativo lê; fora do horário, inativo, não membro e conta de outro uid são recusados).
  Roda no `npm run test:regras`.

## Depois (não feito agora)

Uma conexão por empresa (por exemplo, o agente da Plantec com a conta comercial do Google
dela): basta pôr a conta institucional em `MCP_CONTAS`. Pessoas da equipe continuam sem
conexão própria.
