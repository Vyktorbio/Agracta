#!/usr/bin/env node
/* Agracta MCP — servidor de leitura para o agente de IA do administrador.
 *
 * Rodar:  node mcp/servidor.cjs   (da raiz do repositório)
 * Passo a passo da publicação no Render: mcp/LEIA-ME.md.
 *
 * Variáveis de ambiente:
 *   MCP_SEGREDO   obrigatória, 32+ caracteres; fecha as permissões dos agentes.
 *   MCP_CONTAS    e-mails que podem conectar, separados por vírgula. Vazia = ninguém.
 *   MCP_ESCRITA   e-mails (dentre MCP_CONTAS) que podem GRAVAR pelo agente. Vazia = ninguém grava.
 *   MCP_TETO_GRAVACOES  células/registros gravados por conta por dia (padrão 500).
 *   MCP_ENDERECO  endereço público (https://...). No Render vem de RENDER_EXTERNAL_URL.
 *   MCP_TETO_LEITURAS  leituras do banco por conta por dia (padrão 2000).
 *   PORT          porta (o Render define).
 *
 * Leitura para quem está em MCP_CONTAS. Gravação (mcp/escrita.cjs) só para quem
 * está também em MCP_ESCRITA e conectou com o consentimento que fala de gravação;
 * toda gravação passa por prévia e confirmação e entra na trilha do estudo.
 * Assinar, aprovar, finalizar, reabrir e apagar ficam fora.
 */
'use strict';
process.env.TZ = 'America/Sao_Paulo';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { criarFirebase, ErroAgracta } = require('./firebase.cjs');
const { criarOAuth } = require('./oauth.cjs');
const { criarAgracta } = require('./agracta.cjs');
const { criarEscrita } = require('./escrita.cjs');

const RAIZ = path.join(__dirname, '..');
const VERSAO = '1.2.21';
const LOTE_MAX = 20;
const PROTOCOLOS = ['2025-06-18', '2025-03-26', '2024-11-05'];

function configFirebase() {
  const t = fs.readFileSync(path.join(RAIZ, 'firebase-config.js'), 'utf8');
  const pega = (k) => { const m = new RegExp(k + '\\s*:\\s*"([^"]+)"').exec(t); return m ? m[1] : ''; };
  return { apiKey: pega('apiKey'), authDomain: pega('authDomain'), projectId: pega('projectId') };
}

const FERRAMENTAS = [
  {
    name: 'listar_estudos',
    title: 'Listar estudos',
    description: 'Lista os estudos do Agracta com código, descrição, tipo, cultura, alvo, local, quadra, patrocinador, início e situação. Filtros opcionais. Comece por aqui para achar o código de um estudo.',
    inputSchema: { type: 'object', properties: {
      busca: { type: 'string', description: 'Texto livre: código, descrição, cultura, alvo, local, patrocinador.' },
      cultura: { type: 'string' }, alvo: { type: 'string' }, local: { type: 'string' }, patrocinador: { type: 'string' },
      situacao: { type: 'string', enum: ['em_andamento', 'finalizado', 'todos'] },
      limite: { type: 'integer', minimum: 1, maximum: 200, description: 'Padrão 50.' }
    }, additionalProperties: false }
  },
  {
    name: 'ver_estudo',
    title: 'Ver estudo',
    description: 'Mostra um estudo: tratamentos e doses, delineamento, testemunha usada no % de controle, aplicações feitas (data, BBCH, clima), avaliações (situação e assinatura), parcelas perdidas e os próximos eventos previstos pelo protocolo.',
    inputSchema: { type: 'object', properties: {
      estudo: { type: 'string', description: 'Código do estudo (ex.: EST-2026-0847) ou id.' }
    }, required: ['estudo'], additionalProperties: false }
  },
  {
    name: 'ver_avaliacao',
    title: 'Ver notas de uma avaliação',
    description: 'Notas de uma avaliação por parcela e variável (o valor derivado que a análise usa), com parcelas perdidas, situação, assinatura e a lista dos campos pendentes com o motivo de cada um. Durante o cegamento as notas ficam ocultas.',
    inputSchema: { type: 'object', properties: {
      estudo: { type: 'string', description: 'Código ou id do estudo.' },
      avaliacao: { type: 'string', description: 'Id da avaliação ou data AAAA-MM-DD (ver_estudo lista as duas).' },
      variavel: { type: 'string', description: 'Opcional: só esta variável.' }
    }, required: ['estudo'], additionalProperties: false }
  },
  {
    name: 'resumo_resultados',
    title: 'Resumo dos resultados',
    description: 'Média de cada tratamento e % de controle contra a testemunha, por avaliação e variável, com as mesmas fórmulas da tela do app (Abbott, Henderson & Tilton, diferença sobre a testemunha). Resultados incompletos são provisórios. Durante o cegamento a lista de tratamentos fica vazia. Não é a análise estatística nem o relatório assinado.',
    inputSchema: { type: 'object', properties: {
      estudo: { type: 'string', description: 'Código ou id do estudo.' },
      avaliacao: { type: 'string', description: 'Opcional: id ou data AAAA-MM-DD. Sem ela, todas.' },
      variavel: { type: 'string', description: 'Opcional: só esta variável.' }
    }, required: ['estudo'], additionalProperties: false }
  },
  {
    name: 'agenda',
    title: 'Agenda',
    description: 'Aplicações e avaliações previstas nos próximos dias que ainda não foram concluídas, incluindo as atrasadas, em todos os estudos em andamento. Avaliação lançada pela metade aparece com situacao parcial e os campos pendentes.',
    inputSchema: { type: 'object', properties: {
      dias: { type: 'integer', minimum: 1, maximum: 90, description: 'Quantos dias à frente (padrão 14).' }
    }, additionalProperties: false }
  },
  {
    name: 'estoque',
    title: 'Estoque de itens',
    description: 'Itens do banco de itens com os lotes e o saldo de cada lote, calculado pelo histórico como no app.',
    inputSchema: { type: 'object', properties: {
      busca: { type: 'string', description: 'Opcional: nome ou código cego.' }
    }, additionalProperties: false }
  }
].map((f) => Object.assign(f, { annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }));

/* Escrita: prévia sem `confirmar`; grava com confirmar: true e a conferência da prévia. */
const CONFIRMA = {
  confirmar: { type: 'boolean', description: 'false ou ausente: só prévia, nada é gravado. true: grava (exige a conferência da prévia).' },
  conferencia: { type: 'string', description: 'Código que a prévia devolveu. Se o estudo mudou desde a prévia, volta prévia nova.' }
};
const NOTA = { type: 'object', properties: {
  parcela: { type: 'string', description: 'Rótulo da parcela como no app (ex.: T2R3, 203) ou a chave.' },
  variavel: { type: 'string', description: 'Nome da variável da avaliação (basta o começo, se não for ambíguo).' },
  valor: { type: ['number', 'string'], description: 'Nota de variável simples (%, número, contagem).' },
  subamostras: { type: 'array', items: { type: ['number', 'string', 'null'] }, description: 'Valores das sub-amostras, na ordem.' },
  n: { type: ['integer', 'string'], description: 'Razão n/N: afetados.' },
  N: { type: ['integer', 'string'], description: 'Razão n/N: avaliados (se não for o padrão da variável).' },
  avaliados: { type: ['integer', 'string'], description: 'O mesmo que N, para o cliente que não aceita n e N juntos.' }
}, required: ['parcela', 'variavel'], additionalProperties: false };
const TRAT = { type: 'object', properties: {
  produto: { type: 'string', description: 'Nome do produto (na testemunha, "Testemunha").' },
  dose: { type: 'string', description: 'Dose como no app (ex.: 0,5 ou 500 mL/ha). Vazia na testemunha.' },
  ingredienteAtivo: { type: 'string' },
  papel: { type: 'string', enum: ['experimental', 'testemunha', 'positivo', 'sem_alvo'], description: 'Padrão: experimental.' },
  obs: { type: 'string' }
}, required: ['produto'], additionalProperties: false };
const VARIAVEL = { type: 'object', properties: {
  nome: { type: 'string', description: 'Ex.: Severidade (%), Pústulas/cm², Fitotoxicidade (nota 0-5).' },
  tipo: { type: 'string', enum: ['pct', 'numero', 'contagem', 'razao', 'escala'], description: 'Sem ele, sai do nome como no editor do protocolo.' },
  escalaMin: { type: 'number' }, escalaMax: { type: 'number' },
  escalaModo: { type: 'string', enum: ['nota', 'indice'], description: 'nota: guarda a nota; indice: McKinney (%).' },
  legenda: { type: 'string', description: 'Escala: uma nota e o significado por linha.' },
  N: { type: 'integer', description: 'Razão n/N: N padrão.' },
  sub: { type: 'integer', description: 'Sub-amostras por parcela.' },
  sentido: { type: 'string', enum: ['menor', 'maior'], description: 'maior: quanto maior, melhor (mortalidade).' },
  calculoControle: { type: 'string', enum: ['auto', 'nenhum'], description: 'Padrão: auto contra a testemunha (nenhum em escala de nota).' },
  referencia: { type: 'string', description: 'Tratamento base do controle (padrão: a testemunha).' },
  datas: { type: 'array', items: { type: 'string' }, description: 'Só nestas datas (AAAA-MM-DD); vazio = todas.' }
}, required: ['nome'], additionalProperties: false };
const ESCRITA = [
  {
    name: 'criar_estudo',
    title: 'Criar estudo (protocolo em rascunho)',
    description: 'Cria um estudo novo numa quadra, como o cadastro do app: tratamentos com dose e papel, repetições, delineamento DBC ou DIC, ' +
      'sorteio das parcelas pela semente do estudo, calendário de aplicações, avaliações programadas e regras de avaliação (variáveis). ' +
      'O protocolo fica em RASCUNHO: aprovar, assinar e finalizar são no app. Recusa código repetido. Prévia antes de gravar: mostre o resumo ' +
      'inteiro (tratamentos, doses, croqui e datas) e grave só com o OK da pessoa.',
    inputSchema: { type: 'object', properties: Object.assign({
      quadra: { type: 'string', description: 'Nome ou id da quadra (sem ele, a resposta lista as quadras).' },
      codigo: { type: 'string', description: 'Código do estudo, único.' },
      descricao: { type: 'string' },
      tipoEstudo: { type: 'string', description: 'Eficácia, Mortalidade, Seletividade/Fitotoxicidade, Produtividade, Outro…' },
      cultura: { type: 'string' }, variedade: { type: 'string' }, alvo: { type: 'string' }, alvoCientifico: { type: 'string' },
      plantio: { type: 'string', description: 'AAAA-MM-DD.' },
      volumeCalda: { type: ['number', 'string'], description: 'Volume de calda em L/ha (sem ele, a memória de cálculo e a baixa não saem).' },
      dataInicio: { type: 'string', description: '1ª aplicação programada, AAAA-MM-DD.' },
      numAplicacoes: { type: 'integer' }, intervaloAplicacoes: { type: 'integer', description: 'Dias entre aplicações.' },
      repeticoes: { type: 'integer', description: 'Padrão 4.' },
      delineamento: { type: 'string', enum: ['dbc', 'dic'], description: 'Padrão dbc.' },
      randomizado: { type: 'boolean', description: 'Padrão true (sorteio pela semente do estudo).' },
      doseUnidade: { type: 'string', description: 'L/ha, mL/ha, g/ha, kg/ha ou mg/ha.' },
      metodoAplicacao: { type: 'string' },
      tamanhoParcela: { type: 'object', properties: { comprimento: { type: 'number' }, largura: { type: 'number' } }, additionalProperties: false, description: 'Metros.' },
      tratamentos: { type: 'array', items: TRAT, minItems: 2, maxItems: 30 },
      avaliacoes: { type: 'object', properties: {
        inicio: { type: 'string', description: '1ª avaliação, AAAA-MM-DD.' },
        intervaloDias: { type: 'integer' }, numero: { type: 'integer', description: 'Quantas avaliações programar.' }
      }, additionalProperties: false },
      variaveis: { type: 'array', items: VARIAVEL, maxItems: 20 }
    }, CONFIRMA), required: ['quadra', 'codigo', 'tratamentos'], additionalProperties: false }
  },
  {
    name: 'lancar_notas',
    title: 'Lançar notas',
    description: 'Lança notas em células VAZIAS de uma avaliação (valor, sub-amostras ou n/N), com o carimbo por célula e a trilha do app. ' +
      'Recusa célula já lançada, avaliação assinada, estudo finalizado, parcela perdida e valor fora da faixa. ' +
      'Primeiro chame sem confirmar (prévia), repita para a pessoa o que entendeu e só então chame com confirmar: true.',
    inputSchema: { type: 'object', properties: Object.assign({
      estudo: { type: 'string', description: 'Código ou id do estudo.' },
      avaliacao: { type: 'string', description: 'Id da avaliação ou data AAAA-MM-DD.' },
      leitor: { type: 'string', enum: ['A', 'B'], description: 'Só em leitura dupla: de quem é a leitura.' },
      notas: { type: 'array', items: NOTA, minItems: 1, maxItems: 200 }
    }, CONFIRMA), required: ['estudo', 'avaliacao', 'notas'], additionalProperties: false }
  },
  {
    name: 'corrigir_nota',
    title: 'Corrigir nota',
    description: 'Troca notas já lançadas, com motivo obrigatório; a trilha guarda de → para e o motivo. Recusa avaliação assinada (reabrir é no app) e estudo finalizado. Prévia antes de gravar, como lancar_notas.',
    inputSchema: { type: 'object', properties: Object.assign({
      estudo: { type: 'string' }, avaliacao: { type: 'string' },
      leitor: { type: 'string', enum: ['A', 'B'] },
      motivo: { type: 'string', description: 'Por que a nota muda (BPL).' },
      notas: { type: 'array', items: NOTA, minItems: 1, maxItems: 200 }
    }, CONFIRMA), required: ['estudo', 'avaliacao', 'motivo', 'notas'], additionalProperties: false }
  },
  {
    name: 'registrar_desvio',
    title: 'Registrar desvio ou observação',
    description: 'Registra um desvio de protocolo ou observação de campo no estudo e na trilha (como "Registrar desvio" no app). Prévia antes de gravar.',
    inputSchema: { type: 'object', properties: Object.assign({
      estudo: { type: 'string' },
      descricao: { type: 'string', description: 'O que aconteceu.' },
      data: { type: 'string', description: 'Quando (AAAA-MM-DD). Padrão: hoje.' },
      impacto: { type: 'string', description: 'Impacto no estudo, se conhecido.' },
      acao: { type: 'string', description: 'O que foi feito.' }
    }, CONFIRMA), required: ['estudo', 'descricao'], additionalProperties: false }
  },
  {
    name: 'declarar_parcela_perdida',
    title: 'Declarar parcela perdida',
    description: 'Marca uma parcela como perdida a partir de uma data, com motivo (como no app): ela sai das pendências e entra na análise como dado ausente; as leituras de antes continuam. Recusa se houver leitura dela a partir da data. Prévia antes de gravar.',
    inputSchema: { type: 'object', properties: Object.assign({
      estudo: { type: 'string' }, parcela: { type: 'string', description: 'Rótulo da parcela (ex.: T4R4).' },
      desde: { type: 'string', description: 'AAAA-MM-DD, normalmente a data da avaliação em que foi perdida.' },
      motivo: { type: 'string', description: 'Ex.: pisoteada pelo trator, alagamento.' }
    }, CONFIRMA), required: ['estudo', 'parcela', 'desde', 'motivo'], additionalProperties: false }
  },
  {
    name: 'nova_avaliacao',
    title: 'Nova avaliação',
    description: 'Cria uma avaliação vazia numa data (já passada ou hoje), com as variáveis da avaliação anterior ou as informadas. Se já houver avaliação na data (por exemplo a da agenda), use lancar_notas nela. Nome de variável repetido (sem olhar maiúscula, acento e espaços) é recusado, e parecido com um que o estudo já tem pede o mesmo nome. Prévia antes de gravar.',
    inputSchema: { type: 'object', properties: Object.assign({
      estudo: { type: 'string' }, data: { type: 'string', description: 'AAAA-MM-DD.' }, hora: { type: 'string', description: 'HH:MM.' },
      tipo: { type: 'string', description: 'Ex.: Eficácia, Severidade, Prévia.' }, bbch: { type: 'string' }, obs: { type: 'string' },
      variaveis: { type: 'array', items: { type: 'string' }, description: 'Opcional: sem ela, herda as da avaliação anterior.' },
      mesmoDia: { type: 'boolean', description: 'true para criar mesmo havendo avaliação nessa data.' }
    }, CONFIRMA), required: ['estudo', 'data'], additionalProperties: false }
  },
  {
    name: 'registrar_aplicacao',
    title: 'Registrar aplicação',
    description: 'Registra uma aplicação feita (data, hora, BBCH, clima e observação) como o app: memória de cálculo derivada do estudo e linha na trilha. Sem data, é hoje; hoje, a hora vem dita (HH:MM). Aplicação de outro dia pede motivo. Clima: o que a pessoa disser vale como medição manual; o que faltar vem do modelo meteorológico na data e hora da aplicação. A baixa de estoque não sai aqui: use baixar_estoque depois. Avaliação marcada Prévia que fica depois da nova 1ª aplicação deixa de ser prévia (deixaDeSerPrevia na prévia): repita isso para a pessoa antes do OK. Prévia antes de gravar.',
    inputSchema: { type: 'object', properties: Object.assign({
      estudo: { type: 'string' }, data: { type: 'string', description: 'AAAA-MM-DD. Padrão: hoje.' }, hora: { type: 'string', description: 'HH:MM. Obrigatória quando a aplicação é de hoje.' },
      bbch: { type: 'string' }, obs: { type: 'string' },
      temperatura: { type: ['number', 'string'], description: '°C' }, umidade: { type: ['number', 'string'], description: '% UR' },
      vento: { type: ['number', 'string'], description: 'km/h' }, ventoDir: { type: 'string', enum: ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'] },
      ceu: { type: 'string', enum: ['limpo', 'poucas', 'parcial', 'nublado', 'garoa'] },
      aplicador: { type: 'string' }, equipamento: { type: 'string' },
      motivo: { type: 'string', description: 'Obrigatório para aplicação de outro dia (registro tardio).' }
    }, CONFIRMA), required: ['estudo'], additionalProperties: false }
  }
  ,{
    name: 'baixar_estoque',
    title: 'Baixar estoque de uma aplicação',
    description: 'Dá a baixa nos lotes do que a memória de cálculo de uma aplicação já registrada manda e ainda não saiu, como o botão "conferir baixa em lote" do app, com linha na trilha. Não refaz baixa já feita, não estorna nem ajusta lote (ajuste é no app, com motivo). Memória antiga com produto do banco de "+" no nome lido como mistura sem dose é refeita só nesse tratamento (memoriaRefeita na prévia). Cada baixa traz a validade do lote e, se ele venceu antes da aplicação, um aviso (lotesVencidos lista quais); repita isso para a pessoa antes do OK. Prévia antes de gravar.',
    inputSchema: { type: 'object', properties: Object.assign({
      estudo: { type: 'string' }, aplicacao: { type: 'string', description: 'Número da aplicação (1, 2…), id ou data AAAA-MM-DD.' }
    }, CONFIRMA), required: ['estudo', 'aplicacao'], additionalProperties: false }
  }
].map((f) => Object.assign(f, { annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } }));

const INSTRUCOES = 'Servidor do Agracta (ensaios de campo BPL). Use listar_estudos para achar o código, ' +
  'depois ver_estudo, ver_avaliacao e resumo_resultados. Os números são os mesmos da tela do app; o resultado oficial ' +
  'de um estudo é o relatório assinado. Notas de avaliação não assinada podem mudar. ' +
  'Ferramentas de gravação (criar_estudo, lancar_notas, corrigir_nota, registrar_desvio, declarar_parcela_perdida, nova_avaliacao, registrar_aplicacao, baixar_estoque): chame primeiro sem confirmar, repita para a ' +
  'pessoa exatamente o que vai mudar (parcela, variável, valor) e só grave com o OK dela, mandando confirmar: true e a ' +
  'conferência da prévia. Em ditado por voz, confira números parecidos (ex.: 15 e 50). O agente não assina, não aprova, ' +
  'não finaliza e não apaga.';

function paginaLogin(op) {
  const e = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="referrer" content="no-referrer"><title>Conectar ao Agracta</title><style>' +
    'body{font:16px system-ui,sans-serif;max-width:420px;margin:40px auto;padding:0 16px;color:#1f2a1f}' +
    'h1{font-size:22px}button,input{font:inherit;width:100%;box-sizing:border-box;padding:10px;margin:6px 0;border-radius:8px;border:1px solid #9ab09a}' +
    'button{background:#2f6b2f;color:#fff;border:0;cursor:pointer}button.sec{background:#fff;color:#2f6b2f;border:1px solid #2f6b2f}' +
    '.erro{color:#a12;margin:10px 0}.nota{color:#556;font-size:14px}</style></head><body>' +
    '<h1>Conectar ' + e(op.agente || 'o agente') + ' ao Agracta</h1>' +
    /* Para onde a permissão vai: qualquer um registra um agente com o nome
       "Claude" e outro endereço (testadores, 26/12). */
    '<p class="destino">A permissão vai para <b>' + e(op.destino || 'endereço desconhecido') + '</b>.' +
    (/(^|\.)claude\.(ai|com)$/i.test(String(op.destino || '')) ? '' : ' <span class="erro">Não é um endereço do Claude: só continue se você reconhece esse endereço.</span>') + '</p>' +
    (op.escrita === false
      ? '<p>O agente pediu <b>somente leitura</b>: vai poder ler estudos, avaliações, resultados, agenda e estoque, com a sua conta, sem gravar nada.</p>'
      : '<p>O agente vai poder ler estudos, avaliações, resultados, agenda e estoque, com a sua conta. Se a sua conta estiver liberada para escrita, ' +
        'ele também cria estudos em rascunho, lança e corrige notas e registra desvios, sempre mostrando antes e gravando só com a sua confirmação, com a trilha do estudo. ' +
        'Ele <b>não</b> assina, não aprova protocolo, não finaliza, não reabre e não apaga.</p>') +
    (op.erro ? '<p class="erro">' + e(op.erro) + '</p>' : '') +
    '<button id="google" type="button">Entrar com Google</button>' +
    '<p class="nota">ou com e-mail e senha do Agracta:</p>' +
    '<input id="email" type="email" autocomplete="username" placeholder="e-mail">' +
    '<input id="senha" type="password" autocomplete="current-password" placeholder="senha">' +
    '<button id="entrar" class="sec" type="button">Entrar</button>' +
    '<p id="msg" class="erro" role="alert"></p>' +
    '<form id="f" method="post" action="/autorizar/concluir"><input type="hidden" name="pedido" value="' + e(op.pedido) + '">' +
    '<input type="hidden" name="idToken"><input type="hidden" name="refreshToken"></form>' +
    '<script src="/fb/app.js"></script><script src="/fb/auth.js"></script>' +
    '<script nonce="' + op.nonce + '">(function(){' +
    'firebase.initializeApp(' + JSON.stringify(op.fb) + ');var auth=firebase.auth();' +
    'var msg=document.getElementById("msg");' +
    'function fim(u){return u.getIdToken(true).then(function(t){var f=document.getElementById("f");f.idToken.value=t;f.refreshToken.value=u.refreshToken;' +
    'var s=document.getElementById("senha");if(s)s.value="";return auth.signOut().catch(function(){}).then(function(){f.submit();});});}' +
    'function falhou(x){msg.textContent="Não entrou: "+((x&&x.message)||x);}' +
    'auth.setPersistence(firebase.auth.Auth.Persistence.NONE).then(function(){' +
    'document.getElementById("google").onclick=function(){msg.textContent="";auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).then(function(r){return fim(r.user);}).catch(falhou);};' +
    'document.getElementById("entrar").onclick=function(){msg.textContent="";auth.signInWithEmailAndPassword(document.getElementById("email").value.trim(),document.getElementById("senha").value).then(function(r){return fim(r.user);}).catch(falhou);};' +
    '});})();</script></body></html>';
}

function paginaErro(msg) {
  const e = String(msg).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Agracta</title>' +
    '<style>body{font:16px system-ui,sans-serif;max-width:420px;margin:40px auto;padding:0 16px}</style></head><body><h1>Não conectou</h1><p>' + e + '</p></body></html>';
}

function lerCorpo(req, limite) {
  return new Promise((resolve, reject) => {
    const partes = []; let n = 0;
    /* Pedido grande demais: lê até o fim sem guardar e responde com mensagem
       (antes a conexão caía sem resposta). */
    req.on('data', (c) => { n += c.length; if (n <= limite) partes.push(c); });
    req.on('end', () => (n > limite ? reject(new Error('grande')) : resolve(Buffer.concat(partes).toString('utf8'))));
    req.on('error', reject);
  });
}

/* Conferência mínima do JSON Schema que as ferramentas anunciam: tipo, lista
   (enum), mínimo e máximo, obrigatórios, campos que não existem, itens de lista. */
function tipoJson(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}
function conferirEsquema(esq, v, onde) {
  if (!esq) return '';
  const nome = onde || 'argumentos';
  if (esq.type) {
    const tipos = [].concat(esq.type), t = tipoJson(v);
    const ok = tipos.some((x) => x === t || (x === 'number' && t === 'integer'));
    if (!ok) {
      const dito = tipos.map((x) => ({ string: 'texto', number: 'número', integer: 'número inteiro', boolean: 'true ou false (sem aspas)', array: 'lista', object: 'objeto', null: 'vazio' })[x] || x).join(' ou ');
      return nome + ' deve ser ' + dito + '.';
    }
  }
  if (esq.enum && esq.enum.indexOf(v) < 0) return nome + ': use ' + esq.enum.join(', ') + '.';
  if (typeof v === 'number') {
    if (esq.minimum != null && v < esq.minimum) return nome + ' deve ser no mínimo ' + esq.minimum + '.';
    if (esq.maximum != null && v > esq.maximum) return nome + ' deve ser no máximo ' + esq.maximum + '.';
  }
  if (typeof v === 'string' && v.length > 20000) return nome + ': texto longo demais (máximo 20.000 caracteres).';
  if (Array.isArray(v)) {
    if (v.length > 500) return nome + ': lista longa demais.';
    for (let i = 0; i < v.length; i++) { const e = conferirEsquema(esq.items, v[i], nome + '[' + (i + 1) + ']'); if (e) return e; }
  }
  if (v && typeof v === 'object' && !Array.isArray(v) && esq.properties) {
    const props = esq.properties;
    for (const k of Object.keys(v)) {
      if (!Object.prototype.hasOwnProperty.call(props, k)) {
        if (esq.additionalProperties === false) return 'Argumento desconhecido: ' + (onde ? onde + '.' : '') + k + '. Aceitos: ' + Object.keys(props).join(', ') + '.';
        continue;
      }
      if (v[k] === undefined) continue;
      const e = conferirEsquema(props[k], v[k], (onde ? onde + '.' : '') + k);
      if (e) return e;
    }
    /* Obrigatórios: a ferramenta diz o que falta com a lista certa (quadras,
       avaliações do estudo), melhor que "Falta X". */
  }
  return '';
}

function criarServidor(op) {
  op = op || {};
  const env = op.env || process.env;
  const cfg = op.firebaseConfig || configFirebase();
  const fb = op.fb || criarFirebase({ projectId: cfg.projectId, apiKey: cfg.apiKey, fetch: op.fetch, agora: op.agora,
    tetoLeituras: Number(env.MCP_TETO_LEITURAS) || 2000, firestoreBase: op.firestoreBase, chavesPublicas: op.chavesPublicas });
  const oauth = criarOAuth({ segredo: env.MCP_SEGREDO, contas: () => env.MCP_CONTAS || '', escrita: () => env.MCP_ESCRITA || '', fb, agora: op.agora,
    arquivoEstado: op.arquivoEstado !== undefined ? op.arquivoEstado : env.MCP_ESTADO_ARQUIVO });
  const app = op.app || require('./app-agracta.cjs').carregar();
  const ag = criarAgracta({ fb, app });
  const esc = criarEscrita({ fb, app, interno: ag.interno, agora: op.agora, fetch: op.fetchClima || op.fetch, teto: Number(env.MCP_TETO_GRAVACOES) || 500 });
  const log = op.log || ((o) => console.log(JSON.stringify(o)));
  const arqFb = {
    '/fb/app.js': path.join(RAIZ, 'vendor/firebase-app-compat.js'),
    '/fb/auth.js': path.join(RAIZ, 'vendor/firebase-auth-compat.js')
  };
  /* Só nomes próprios: objeto sem protótipo, e a busca confere o próprio nome.
     Num objeto comum, "constructor" achava Object e Object(sessao) devolvia a
     sessão com o refresh token (achado dos testadores, 26/12). */
  const porNome = Object.freeze(Object.assign(Object.create(null), {
    listar_estudos: ag.listarEstudos, ver_estudo: ag.verEstudo, ver_avaliacao: ag.verAvaliacao,
    resumo_resultados: ag.resumoResultados, agenda: ag.agenda, estoque: ag.estoque,
    criar_estudo: esc.criarEstudo,
    lancar_notas: esc.lancarNotas, corrigir_nota: esc.corrigirNota, registrar_desvio: esc.registrarDesvio,
    declarar_parcela_perdida: esc.declararParcelaPerdida, nova_avaliacao: esc.novaAvaliacao, registrar_aplicacao: esc.registrarAplicacao, baixar_estoque: esc.baixarEstoque
  }));

  function escHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  function baseDe(req) {
    const b = env.MCP_ENDERECO || env.RENDER_EXTERNAL_URL;
    if (b) return String(b).replace(/\/+$/, '');
    const raw = String((req && req.headers && req.headers.host) || '').trim();
    const ok = /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(raw) || /^\[[0-9a-f:]+\](?::\d{1,5})?$/i.test(raw);
    return 'http://' + (ok ? raw : 'localhost');
  }
  function enviar(res, status, corpo, cab) {
    const json = typeof corpo !== 'string';
    res.writeHead(status, Object.assign({
      'content-type': json ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8',
      'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer'
    }, cab || {}));
    res.end(json ? JSON.stringify(corpo) : corpo);
  }
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id',
    'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-expose-headers': 'www-authenticate, mcp-session-id' };

  const esquemas = Object.create(null);
  FERRAMENTAS.concat(ESCRITA).forEach((t) => { esquemas[t.name] = t.inputSchema; });
  async function chamarFerramenta(sessao, nome, args) {
    const n = typeof nome === 'string' ? nome : '';
    const fn = n && Object.prototype.hasOwnProperty.call(porNome, n) ? porNome[n] : null;
    if (typeof fn !== 'function') throw new ErroAgracta('Ferramenta desconhecida: ' + String(n).slice(0, 60), 'pedido');
    if (args != null && (typeof args !== 'object' || Array.isArray(args))) throw new ErroAgracta('Os argumentos vão num objeto.', 'pedido');
    const a = args || {};
    /* O esquema anunciado vale aqui também: argumento desconhecido, tipo errado
       ou fora da lista era ignorado calado, e confirmar: "false" (texto) gravava
       (testadores, 26/12). */
    const erroEsq = conferirEsquema(esquemas[n], a, '');
    if (erroEsq) throw new ErroAgracta(erroEsq, 'pedido');
    const r = await fn(sessao, a);
    if (r === sessao) throw new Error('resposta igual à sessão');
    return r;
  }
  /* Última trava: nenhuma resposta sai com o token de renovação da sessão. */
  function semSegredo(sessao, texto) {
    const rt = sessao && typeof sessao.rt === 'string' ? sessao.rt : '';
    if (rt && rt.length >= 8 && texto.indexOf(rt) >= 0) {
      console.error(JSON.stringify({ bloqueado: 'resposta com credencial', conta: sessao.email }));
      return null;
    }
    return texto;
  }

  async function rpc(sessao, msg) {
    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return { jsonrpc: '2.0', id: msg && msg.id != null ? msg.id : null, error: { code: -32600, message: 'Pedido inválido' } };
    }
    const notificacao = msg.id === undefined;
    const ok = (result) => (notificacao ? null : { jsonrpc: '2.0', id: msg.id, result });
    switch (msg.method) {
      case 'initialize': {
        const pedida = msg.params && msg.params.protocolVersion;
        return ok({ protocolVersion: PROTOCOLOS.indexOf(pedida) >= 0 ? pedida : PROTOCOLOS[0],
          capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'agracta', title: 'Agracta', version: VERSAO },
          instructions: INSTRUCOES });
      }
      case 'ping': return ok({});
      case 'tools/list': return ok({ tools: sessao.escrita ? FERRAMENTAS.concat(ESCRITA) : FERRAMENTAS });
      case 'tools/call': {
        const p = msg.params || {};
        const t0 = Date.now();
        let r, erro = null;
        try { r = await chamarFerramenta(sessao, p.name, p.arguments); } catch (e) { erro = e; }
        log({ quando: new Date().toISOString(), conta: sessao.email, ferramenta: typeof p.name === 'string' ? p.name.slice(0, 60) : typeof p.name,
          estudo: p.arguments && p.arguments.estudo ? String(p.arguments.estudo).slice(0, 60) : undefined,
          ms: Date.now() - t0, leiturasHoje: fb.gastoHoje(sessao.email), erro: erro ? (erro.codigo || 'erro') : undefined });
        if (erro) {
          const interno = !(erro instanceof ErroAgracta);
          if (interno) console.error(erro);
          return ok({ isError: true, content: [{ type: 'text', text: interno ? 'Erro interno do servidor do Agracta.' : erro.message }] });
        }
        const texto = semSegredo(sessao, JSON.stringify(r, null, 1) || 'null');
        if (texto === null) return ok({ isError: true, content: [{ type: 'text', text: 'Erro interno do servidor do Agracta.' }] });
        return ok({ content: [{ type: 'text', text: texto }] });
      }
      default:
        if (msg.method.indexOf('notifications/') === 0) return null;
        return notificacao ? null : { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'Método não existe: ' + msg.method } };
    }
  }

  async function tratar(req, res) {
    const url = new URL(req.url, 'http://x');
    const base = baseDe(req);
    const rota = url.pathname.replace(/\/+$/, '') || '/';
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }

    if (rota === '/' && req.method === 'GET') return enviar(res, 200, '<!doctype html><meta charset="utf-8"><title>Agracta MCP</title><p>Agracta MCP. Endereço do conector: <code>' + escHtml(base) + '/mcp</code></p>', { 'content-security-policy': "default-src 'none'" });
    if (rota === '/saude') return enviar(res, 200, { ok: true, versao: VERSAO });
    if (rota.indexOf('/.well-known/oauth-protected-resource') === 0) return enviar(res, 200, oauth.recurso(base), CORS);
    if (rota.indexOf('/.well-known/oauth-authorization-server') === 0 || rota.indexOf('/.well-known/openid-configuration') === 0) {
      return enviar(res, 200, oauth.metadados(base), CORS);
    }
    if (arqFb[rota] && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' });
      return fs.createReadStream(arqFb[rota]).pipe(res);
    }
    if (rota === '/registrar' && req.method === 'POST') {
      let corpo = {};
      try { corpo = JSON.parse(await lerCorpo(req, 20000) || '{}'); } catch (e) { return enviar(res, 400, { error: 'invalid_client_metadata' }, CORS); }
      const r = oauth.registrar(corpo);
      return enviar(res, r.status, r.json, CORS);
    }
    if (rota === '/autorizar' && req.method === 'GET') {
      const q = Object.fromEntries(url.searchParams);
      const r = oauth.iniciar(q);
      if (r.erro) return enviar(res, 400, paginaErro(r.erro));
      if (r.redirecionar) { res.writeHead(302, { location: r.redirecionar, 'cache-control': 'no-store' }); return res.end(); }
      const nonce = crypto.randomBytes(16).toString('base64');
      return enviar(res, 200, paginaLogin({ pedido: r.pedido, agente: r.agente, destino: r.destino, escrita: r.escrita, nonce, fb: cfg }), {
        'content-security-policy': "default-src 'self'; script-src 'self' 'nonce-" + nonce + "' https://apis.google.com https://www.gstatic.com; " +
          "connect-src https://*.googleapis.com; frame-src https://" + cfg.authDomain + " https://accounts.google.com; img-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; object-src 'none'",
        'x-frame-options': 'DENY'
      });
    }
    if (rota === '/autorizar/concluir' && req.method === 'POST') {
      let f;
      try { f = Object.fromEntries(new URLSearchParams(await lerCorpo(req, 20000))); } catch (e) { return enviar(res, 400, paginaErro('Pedido grande demais.')); }
      const r = await oauth.concluir(f);
      if (r.erro) {
        log({ quando: new Date().toISOString(), evento: 'login recusado', motivo: r.erro.slice(0, 120) });
        return enviar(res, 403, paginaErro(r.erro));
      }
      log({ quando: new Date().toISOString(), evento: 'agente conectado' });
      res.writeHead(302, { location: r.redirecionar, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
      return res.end();
    }
    if (rota === '/token' && req.method === 'POST') {
      let f;
      try {
        const txt = await lerCorpo(req, 20000);
        f = /json/.test(req.headers['content-type'] || '') ? JSON.parse(txt || '{}') : Object.fromEntries(new URLSearchParams(txt));
      } catch (e) { return enviar(res, 400, { error: 'invalid_request' }, CORS); }
      const r = oauth.token(f);
      return enviar(res, r.status, r.json, Object.assign({ pragma: 'no-cache' }, CORS));
    }
    if (rota === '/revogar' && req.method === 'POST') {
      let f;
      try {
        const txt = await lerCorpo(req, 20000);
        f = /json/.test(req.headers['content-type'] || '') ? JSON.parse(txt || '{}') : Object.fromEntries(new URLSearchParams(txt));
      } catch (e) { return enviar(res, 400, { error: 'invalid_request' }, CORS); }
      const r = oauth.revogar(f);
      return enviar(res, r.status, r.json, Object.assign({ pragma: 'no-cache' }, CORS));
    }
    if (rota === '/mcp') {
      const sessao = oauth.sessaoDe(req.headers.authorization);
      if (!sessao) {
        const escopo401 = String(env.MCP_ESCRITA || '').trim() ? 'agracta.leitura agracta.escrita' : 'agracta.leitura';
        return enviar(res, 401, { error: 'invalid_token', error_description: 'Conecte o agente ao Agracta.' }, Object.assign({
          'www-authenticate': 'Bearer resource_metadata="' + base + '/.well-known/oauth-protected-resource", scope="' + escopo401 + '"' }, CORS));
      }
      if (req.method !== 'POST') return enviar(res, 405, { error: 'Só POST.' }, Object.assign({ allow: 'POST' }, CORS));
      let msg;
      try { msg = JSON.parse(await lerCorpo(req, 200000)); } catch (e) {
        if (e && e.message === 'grande') return enviar(res, 413, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Pedido grande demais (máximo 200 KB). Divida em partes.' } }, CORS);
        return enviar(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido' } }, CORS);
      }
      const lote = Array.isArray(msg);
      /* Lote do JSON-RPC: no máximo 20 pedidos, um de cada vez (1.500 juntos
         passavam do teto e liam o banco em paralelo). */
      if (lote && msg.length > LOTE_MAX) {
        return enviar(res, 200, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Lote com mais de ' + LOTE_MAX + ' pedidos.' } }, CORS);
      }
      const respostas = [];
      for (const m of (lote ? msg : [msg])) { const r1 = await rpc(sessao, m); if (r1) respostas.push(r1); }
      if (!respostas.length) { res.writeHead(202, CORS); return res.end(); }
      return enviar(res, 200, lote ? respostas : respostas[0], CORS);
    }
    return enviar(res, 404, { error: 'não encontrado' });
  }

  const servidor = http.createServer((req, res) => {
    tratar(req, res).catch((e) => {
      console.error(e);
      if (!res.headersSent) enviar(res, 500, { error: 'erro interno' });
      else res.end();
    });
  });
  return { servidor, oauth, fb, ag, FERRAMENTAS };
}

if (require.main === module) {
  if (!process.env.MCP_SEGREDO) { console.error('Falta MCP_SEGREDO (32+ caracteres). Ver mcp/LEIA-ME.md.'); process.exit(1); }
  if (!process.env.MCP_CONTAS) console.warn('MCP_CONTAS vazia: nenhuma conta consegue conectar.');
  const { servidor } = criarServidor();
  const porta = Number(process.env.PORT) || 8790;
  servidor.listen(porta, () => console.log('Agracta MCP ' + VERSAO + ' ouvindo na porta ' + porta));
}

module.exports = { criarServidor, FERRAMENTAS, paginaLogin };
