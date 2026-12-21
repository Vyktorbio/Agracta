#!/usr/bin/env node
/* Agracta MCP — servidor de leitura para o agente de IA do administrador.
 *
 * Rodar:  node mcp/servidor.cjs   (da raiz do repositório)
 * Passo a passo da publicação no Render: mcp/LEIA-ME.md.
 *
 * Variáveis de ambiente:
 *   MCP_SEGREDO   obrigatória, 32+ caracteres; fecha as permissões dos agentes.
 *   MCP_CONTAS    e-mails que podem conectar, separados por vírgula. Vazia = ninguém.
 *   MCP_ENDERECO  endereço público (https://...). No Render vem de RENDER_EXTERNAL_URL.
 *   MCP_TETO_LEITURAS  leituras do banco por conta por dia (padrão 2000).
 *   PORT          porta (o Render define).
 *
 * Só leitura: nenhuma rota e nenhuma ferramenta grava no banco do Agracta.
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

const RAIZ = path.join(__dirname, '..');
const VERSAO = '1.0.0';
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
    description: 'Notas de uma avaliação por parcela e variável (o valor derivado que a análise usa), com parcelas perdidas, situação, assinatura e a lista dos campos pendentes com o motivo de cada um.',
    inputSchema: { type: 'object', properties: {
      estudo: { type: 'string', description: 'Código ou id do estudo.' },
      avaliacao: { type: 'string', description: 'Id da avaliação ou data AAAA-MM-DD (ver_estudo lista as duas).' },
      variavel: { type: 'string', description: 'Opcional: só esta variável.' }
    }, required: ['estudo'], additionalProperties: false }
  },
  {
    name: 'resumo_resultados',
    title: 'Resumo dos resultados',
    description: 'Média de cada tratamento e % de controle contra a testemunha, por avaliação e variável, com as mesmas fórmulas da tela do app (Abbott, Henderson & Tilton, diferença sobre a testemunha). Não é a análise estatística nem o relatório assinado.',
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

const INSTRUCOES = 'Servidor do Agracta (ensaios de campo BPL), só leitura. Use listar_estudos para achar o código, ' +
  'depois ver_estudo, ver_avaliacao e resumo_resultados. Os números são os mesmos da tela do app; o resultado oficial ' +
  'de um estudo é o relatório assinado. Notas de avaliação não assinada podem mudar.';

function paginaLogin(op) {
  const e = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="referrer" content="no-referrer"><title>Conectar ao Agracta</title><style>' +
    'body{font:16px system-ui,sans-serif;max-width:420px;margin:40px auto;padding:0 16px;color:#1f2a1f}' +
    'h1{font-size:22px}button,input{font:inherit;width:100%;box-sizing:border-box;padding:10px;margin:6px 0;border-radius:8px;border:1px solid #9ab09a}' +
    'button{background:#2f6b2f;color:#fff;border:0;cursor:pointer}button.sec{background:#fff;color:#2f6b2f;border:1px solid #2f6b2f}' +
    '.erro{color:#a12;margin:10px 0}.nota{color:#556;font-size:14px}</style></head><body>' +
    '<h1>Conectar ' + e(op.agente || 'o agente') + ' ao Agracta</h1>' +
    '<p>O agente vai poder <b>só ler</b> estudos, avaliações, resultados, agenda e estoque, com a sua conta. Ele não grava nada.</p>' +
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
    req.on('data', (c) => { n += c.length; if (n > limite) { reject(new Error('grande')); req.destroy(); } else partes.push(c); });
    req.on('end', () => resolve(Buffer.concat(partes).toString('utf8')));
    req.on('error', reject);
  });
}

function criarServidor(op) {
  op = op || {};
  const env = op.env || process.env;
  const cfg = op.firebaseConfig || configFirebase();
  const fb = op.fb || criarFirebase({ projectId: cfg.projectId, apiKey: cfg.apiKey, fetch: op.fetch, agora: op.agora,
    tetoLeituras: Number(env.MCP_TETO_LEITURAS) || 2000, firestoreBase: op.firestoreBase, chavesPublicas: op.chavesPublicas });
  const oauth = criarOAuth({ segredo: env.MCP_SEGREDO, contas: () => env.MCP_CONTAS || '', fb, agora: op.agora });
  const app = op.app || require('./app-agracta.cjs').carregar();
  const ag = criarAgracta({ fb, app });
  const log = op.log || ((o) => console.log(JSON.stringify(o)));
  const arqFb = {
    '/fb/app.js': path.join(RAIZ, 'vendor/firebase-app-compat.js'),
    '/fb/auth.js': path.join(RAIZ, 'vendor/firebase-auth-compat.js')
  };
  const porNome = {
    listar_estudos: ag.listarEstudos, ver_estudo: ag.verEstudo, ver_avaliacao: ag.verAvaliacao,
    resumo_resultados: ag.resumoResultados, agenda: ag.agenda, estoque: ag.estoque
  };

  function baseDe(req) {
    const b = env.MCP_ENDERECO || env.RENDER_EXTERNAL_URL;
    if (b) return String(b).replace(/\/+$/, '');
    return 'http://' + (req.headers.host || 'localhost');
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

  async function chamarFerramenta(sessao, nome, args) {
    const fn = porNome[nome];
    if (!fn) throw new ErroAgracta('Ferramenta desconhecida: ' + nome, 'pedido');
    return fn(sessao, args || {});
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
          capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'agracta', title: 'Agracta (só leitura)', version: VERSAO },
          instructions: INSTRUCOES });
      }
      case 'ping': return ok({});
      case 'tools/list': return ok({ tools: FERRAMENTAS });
      case 'tools/call': {
        const p = msg.params || {};
        const t0 = Date.now();
        let r, erro = null;
        try { r = await chamarFerramenta(sessao, p.name, p.arguments); } catch (e) { erro = e; }
        log({ quando: new Date().toISOString(), conta: sessao.email, ferramenta: p.name,
          estudo: p.arguments && p.arguments.estudo ? String(p.arguments.estudo).slice(0, 60) : undefined,
          ms: Date.now() - t0, leiturasHoje: fb.gastoHoje(sessao.email), erro: erro ? (erro.codigo || 'erro') : undefined });
        if (erro) {
          const interno = !(erro instanceof ErroAgracta);
          if (interno) console.error(erro);
          return ok({ isError: true, content: [{ type: 'text', text: interno ? 'Erro interno do servidor do Agracta.' : erro.message }] });
        }
        return ok({ content: [{ type: 'text', text: JSON.stringify(r, null, 1) }] });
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

    if (rota === '/' && req.method === 'GET') return enviar(res, 200, '<!doctype html><meta charset="utf-8"><title>Agracta MCP</title><p>Agracta MCP — só leitura. Endereço do conector: <code>' + base + '/mcp</code></p>');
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
      return enviar(res, 200, paginaLogin({ pedido: r.pedido, agente: r.agente, nonce, fb: cfg }), {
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
    if (rota === '/mcp') {
      const sessao = oauth.sessaoDe(req.headers.authorization);
      if (!sessao) {
        return enviar(res, 401, { error: 'invalid_token', error_description: 'Conecte o agente ao Agracta.' }, Object.assign({
          'www-authenticate': 'Bearer resource_metadata="' + base + '/.well-known/oauth-protected-resource", scope="agracta.leitura"' }, CORS));
      }
      if (req.method !== 'POST') return enviar(res, 405, { error: 'Só POST.' }, Object.assign({ allow: 'POST' }, CORS));
      let msg;
      try { msg = JSON.parse(await lerCorpo(req, 200000)); } catch (e) {
        return enviar(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido' } }, CORS);
      }
      const lote = Array.isArray(msg);
      const respostas = (await Promise.all((lote ? msg : [msg]).map((m) => rpc(sessao, m)))).filter(Boolean);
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
