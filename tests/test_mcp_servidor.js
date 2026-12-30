/* Servidor MCP do Agracta (mcp/): login do agente e ferramentas de leitura.
 *
 * O contrato que este teste protege:
 *   - só conecta conta que está em MCP_CONTAS E é membro ativo com a conta
 *     vinculada; outra conta, mesmo de membro ativo, é recusada;
 *   - o login segue o OAuth com PKCE: código de uso único, verificador certo,
 *     permissão adulterada ou ausente recusada (401 com o endereço dos metadados);
 *   - o servidor só LÊ: nenhuma chamada ao banco que não seja GET de documento,
 *     listagem ou runQuery, e nenhum texto de escrita do Firestore em mcp/;
 *   - os números saem do código do app: o % de controle do resumo é o mesmo que a
 *     tela calcula para o mesmo estudo;
 *   - recusa das regras do banco e o teto diário de leituras viram mensagem clara.
 *
 * Sem rede: o Google (chaves do login, securetoken) e o Firestore são de mentira,
 * dentro deste arquivo. O banco de mentira imita as regras na leitura: só membro
 * ativo lê.
 *
 * Rodar: node tests/test_mcp_servidor.js
 */
'use strict';
process.env.TZ = 'America/Sao_Paulo';
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const { criarServidor } = require(path.join(RAIZ, 'mcp/servidor.cjs'));
const app = require(path.join(RAIZ, 'mcp/app-agracta.cjs')).carregar();

let passes = 0, falhas = 0;
function check(ok, nome) { if (ok) { passes++; console.log('  ok   ' + nome); } else { falhas++; console.log('  FALHA ' + nome); } }

/* ---------- Google de mentira: chave do login ---------- */
const PROJ = 'proj-teste';
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = Object.assign(publicKey.export({ format: 'jwk' }), { kid: 'k1', alg: 'RS256', use: 'sig' });
function assinar(dados, kid) {
  const s = Math.floor(Date.now() / 1000);
  const cab = Buffer.from(JSON.stringify({ alg: 'RS256', kid: kid || 'k1', typ: 'JWT' })).toString('base64url');
  const corpo = Buffer.from(JSON.stringify(Object.assign({ iss: 'https://securetoken.google.com/' + PROJ, aud: PROJ,
    iat: s, auth_time: s, exp: s + 3600 }, dados))).toString('base64url');
  const sig = crypto.sign('RSA-SHA256', Buffer.from(cab + '.' + corpo), privateKey).toString('base64url');
  return cab + '.' + corpo + '.' + sig;
}
const CONTAS = {
  'rt-victor': { email: 'victor@exemplo.com', uid: 'uid-victor' },
  'rt-admin': { email: 'admin@exemplo.com', uid: 'uid-admin' },
  'rt-maria': { email: 'maria@exemplo.com', uid: 'uid-maria' },
  'rt-fora': { email: 'fora@exemplo.com', uid: 'uid-fora' }
};
const idTok = (rt) => assinar({ sub: CONTAS[rt].uid, user_id: CONTAS[rt].uid, email: CONTAS[rt].email, email_verified: true });

/* ---------- estudo de exemplo, gravado como o app grava ---------- */
const VAR = 'Severidade (%)';
const notas = {};
const sev = { T1: [40, 44, 38, 42], T2: [10, 12, 8, 14], T3: [20, 22, 18, 99] };
Object.keys(sev).forEach((t) => sev[t].forEach((v, i) => { notas[t + 'R' + (i + 1)] = { [VAR]: String(v) }; }));
function dupla(k) {
  const o = {};
  Object.keys(sev).forEach((t) => sev[t].forEach((v, i) => { if (!(k === 'B' && t === 'T1' && i === 0)) o[t + 'R' + (i + 1)] = { [VAR]: String(v) }; }));
  return o;
}
const estudo = {
  id: 's-mcp-1', codigo: 'DEMO-MCP-01', descricao: 'Estudo de teste do servidor MCP', tipoEstudo: 'Eficácia',
  cultura: 'Soja', alvo: 'Phakopsora pachyrhizi', dataInicio: '2026-12-04', intervaloDias: 7, numAplicacoes: 3,
  numRepeticoes: 4, desenho: 'dbc', testemunha: 'T1',
  tratamentos: [
    { id: 'T1', produto: 'Testemunha', testemunha: true },
    { id: 'T2', produto: 'Fungicida DEMO A', dose: '500' },
    { id: 'T3', produto: 'Fungicida DEMO B', dose: '750' }
  ],
  aplicacoes: [{ id: 'ap1', data: '2026-12-04', bbch: '61', condicoes: { temp: 24.5, umidade: 72, vento: 6 } }],
  avaliacoes: [{ id: 'av1', data: '2026-12-11', tipo: 'Severidade', bbch: '65', variaveis: [VAR], tipos: { [VAR]: 'pct' }, notas },
    /* lançada pela metade e assinada (o app hoje deixa) */
    { id: 'av2', data: '2026-12-18', tipo: 'Eficácia', variaveis: [VAR], tipos: { [VAR]: 'pct' },
      notas: { T1R1: { [VAR]: '8' }, T2R1: { [VAR]: 13.5 } }, carimbo: { rubrica: 'assinatura-teste' } },
    /* leitura dupla: o avaliador B não leu o T1R1 */
    { id: 'av3', data: '2026-12-20', tipo: 'Eficácia', variaveis: [VAR], tipos: { [VAR]: 'pct' }, duplaLeitura: true,
      notas: dupla('A'), avaliadores: { A: { notas: dupla('A') }, B: { notas: dupla('B') } } }],
  parcelasPerdidas: [{ key: 'T3R4', desde: '2026-12-11', motivo: 'pisoteada pelo trator' }]
};
const outro = { id: 's-mcp-2', codigo: 'LAB-02', descricao: 'Outro', cultura: 'Milho', dataInicio: '2026-01-10',
  numRepeticoes: 4, tratamentos: [{ id: 'T1', produto: 'X', testemunha: true }], finalizacao: { em: '2026-03-01T10:00:00Z', por: 'victor@exemplo.com' } };
// A mesma variável, agora sem esquema próprio, e uma avaliação sem fonte.
estudo.avaliacoes.push({ id: 'herda', data: '2026-12-22', variaveis: [] });
outro.avaliacaoProtocolo = { variaveis: [{ nome: VAR, tipo: 'pct' }] };
const pares = (v) => Object.fromEntries([1,2,3,4].map(i => ['T1R' + i, { [VAR]: v }]));
outro.avaliacoes = [
  { id: 'vazia', data: '2026-02-01', variaveis: [], protocoloIgnorar: true },
  { id: 'protocolo', data: '2026-02-02', variaveis: [] },
  { id: 'fechada', data: '2026-02-03', variaveis: [VAR], duplaLeitura: true,
    notas: pares(12), avaliadores: { A: { notas: pares(10) }, B: { notas: pares(14) } } }
];
const estado = {
  data: { q1: { cultura: 'Soja', estudos: [JSON.parse(JSON.stringify(estudo))] }, q2: { estudos: [outro] } },
  qlocal: { q1: 'loc1', q2: 'loc1' }, qlocalts: {}, qnome: { q1: 'V1 Drone', q2: 'Bancada' }, qnomets: {},
  locais: { loc1: { nome: 'Agracta Vitrine' } }, locaists: { loc1: 1 },
  itens: { it1: { id: 'it1', nome: 'Fungicida DEMO A', codigoCego: 'DEMO-A', unidade: 'mL',
    lotes: [{ id: 'l1', codigo: 'LOTE-1', eventos: [{ tipo: 'recebimento', quantidade: 2000 }, { tipo: 'consumo', quantidade: 500 }] }] } },
  itensts: { it1: 1 }
};
const flat = app.AgractaFirebase.splitState(estado);

function estavelJ(v) { return JSON.stringify(v); }
function encodeAgracta(v) { // firestoreEncode do app
  if (Array.isArray(v)) { const items = {}; v.forEach((x, i) => { items[String(i)] = encodeAgracta(x); }); return { _agractaArray: true, _agractaLength: v.length, _agractaItems: items }; }
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach((k) => { o[k] = encodeAgracta(v[k]); }); return o; }
  return v;
}
function valorRest(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(valorRest) } };
  const f = {}; Object.keys(v).forEach((k) => { f[k] = valorRest(v[k]); });
  return { mapValue: { fields: f } };
}
const BASE_FS = 'https://fs.teste/v1/projects/' + PROJ + '/databases/(default)/documents';
const banco = {}; // caminho relativo ao workspace -> {fields}
Object.keys(flat).forEach((col) => Object.keys(flat[col]).forEach((id) => {
  banco[col + '/' + id] = valorRest(encodeAgracta(flat[col][id])).mapValue.fields;
}));
const membros = {
  'victor@exemplo.com': { active: true, uid: 'uid-victor' },
  'maria@exemplo.com': { active: true, uid: 'uid-maria' }
};
Object.keys(membros).forEach((e) => { banco['members/' + e] = valorRest(membros[e]).mapValue.fields; });

/* ---------- fetch de mentira ---------- */
const chamadas = [];
let recusarTudo = false;
function resposta(status, corpo) {
  return { ok: status >= 200 && status < 300, status, json: async () => corpo, headers: { get: () => '' } };
}
function emailDoBearer(h) {
  const t = String(h || '').replace(/^Bearer /, '');
  try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()).email; } catch (e) { return null; }
}
/* Como canUseAgracta: o administrador fixo passa sem cadastro em members. */
function podeLer(email) { const m = membros[email]; return !recusarTudo && (email === 'admin@exemplo.com' || (m && m.active === true)); }
function docRest(caminho) { return { name: 'projects/' + PROJ + '/databases/(default)/documents/workspaces/agracta/' + caminho, fields: banco[caminho] }; }
function decodeSimples(v) { return require(path.join(RAIZ, 'mcp/firebase.cjs')).decodificar(v); }
async function fetchFalso(url, op) {
  op = op || {};
  chamadas.push({ url: String(url), metodo: op.method || 'GET' });
  if (String(url).indexOf('https://securetoken.googleapis.com/v1/token') === 0) {
    const rt = new URLSearchParams(op.body).get('refresh_token');
    if (!CONTAS[rt]) return resposta(400, { error: { message: 'INVALID_REFRESH_TOKEN' } });
    return resposta(200, { id_token: idTok(rt), refresh_token: rt, expires_in: '3600', user_id: CONTAS[rt].uid });
  }
  if (String(url).indexOf(BASE_FS) === 0) {
    const email = emailDoBearer(op.headers && op.headers.authorization);
    const resto = decodeURIComponent(String(url).slice(BASE_FS.length + '/workspaces/agracta'.length));
    if (resto.indexOf('/members/') === 0) {
      const alvo = resto.slice('/members/'.length);
      if (alvo !== email && !podeLer(email)) return resposta(403, {});
      return banco['members/' + alvo] ? resposta(200, docRest('members/' + alvo)) : resposta(404, {});
    }
    if (!podeLer(email)) return resposta(403, { error: { status: 'PERMISSION_DENIED' } });
    if (resto === '') return resposta(200, { name: 'projects/' + PROJ + '/databases/(default)/documents/workspaces/agracta', fields: { rev: { integerValue: '1' } } });
    if (resto === ':runQuery') {
      const q = JSON.parse(op.body).structuredQuery;
      const col = q.from[0].collectionId;
      const filtros = q.where.compositeFilter ? q.where.compositeFilter.filters : [q.where];
      const passa = (campos) => filtros.every((f) => {
        const ff = f.fieldFilter, v = decodeSimples(campos[ff.field.fieldPath] || { nullValue: null }), alvo = decodeSimples(ff.value);
        if (ff.op === 'EQUAL') return v === alvo;
        if (ff.op === 'IN') return alvo.indexOf(v) >= 0;
        if (ff.op === 'GREATER_THAN_OR_EQUAL') return v != null && v >= alvo;
        if (ff.op === 'LESS_THAN') return v != null && v < alvo;
        return false;
      });
      const docs = Object.keys(banco).filter((k) => k.indexOf(col + '/') === 0 && passa(banco[k])).map((k) => ({ document: docRest(k) }));
      return resposta(200, docs.length ? docs : [{ readTime: 'x' }]);
    }
    const m = /^\/([a-z_]+)(?:\/([^?]+))?(?:\?.*)?$/.exec(resto);
    if (m && !m[2]) {
      const docs = Object.keys(banco).filter((k) => k.indexOf(m[1] + '/') === 0).map(docRest);
      return resposta(200, { documents: docs });
    }
    if (m) return banco[m[1] + '/' + m[2]] ? resposta(200, docRest(m[1] + '/' + m[2])) : resposta(404, {});
    return resposta(400, {});
  }
  return resposta(404, {});
}

function iniciar(env) {
  const registros = [];
  const s = criarServidor({
    env: Object.assign({ MCP_SEGREDO: 'segredo-de-teste-com-mais-de-32-caracteres!!' }, env),
    firebaseConfig: { projectId: PROJ, apiKey: 'chave-publica', authDomain: PROJ + '.firebaseapp.com' },
    fetch: fetchFalso, chavesPublicas: [jwk], firestoreBase: BASE_FS, app, log: (o) => registros.push(o)
  });
  return new Promise((resolve) => s.servidor.listen(0, '127.0.0.1', () => {
    const base = 'http://127.0.0.1:' + s.servidor.address().port;
    resolve(Object.assign(s, { base, registros }));
  }));
}

const VOLTA = 'https://claude.ai/api/mcp/auth_callback';
async function conectar(srv, rt, opcoes) {
  opcoes = opcoes || {};
  const reg = await (await fetch(srv.base + '/registrar', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: 'Claude', redirect_uris: [VOLTA] }) })).json();
  const verificador = crypto.randomBytes(32).toString('base64url');
  const desafio = crypto.createHash('sha256').update(verificador).digest('base64url');
  const params = { response_type: 'code', client_id: reg.client_id, redirect_uri: VOLTA, code_challenge: desafio,
    code_challenge_method: 'S256', state: 'st-123' };
  const escopoPedido = opcoes.scope !== undefined ? opcoes.scope : 'agracta.leitura';
  if (escopoPedido !== null) params.scope = escopoPedido;
  const q = new URLSearchParams(params);
  const pag = await fetch(srv.base + '/autorizar?' + q);
  const html = await pag.text();
  const pedido = /name="pedido" value="([^"]+)"/.exec(html);
  if (!pedido) return { reg, html, status: pag.status };
  const fim = await fetch(srv.base + '/autorizar/concluir', { method: 'POST', redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ pedido: pedido[1], idToken: opcoes.idToken || idTok(rt), refreshToken: rt }).toString() });
  const loc = fim.headers.get('location');
  if (!loc) return { reg, status: fim.status, html: await fim.text(), pagina: html };
  const u = new URL(loc);
  const codigo = u.searchParams.get('code');
  const tok = async (verif) => fetch(srv.base + '/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: codigo, redirect_uri: VOLTA, client_id: reg.client_id, code_verifier: verif }).toString() });
  return { reg, loc: u, codigo, verificador, tok, pagina: html };
}
async function mcp(srv, acesso, corpo) {
  const r = await fetch(srv.base + '/mcp', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    acesso ? { authorization: 'Bearer ' + acesso } : {}), body: JSON.stringify(corpo) });
  const txt = await r.text();
  return { status: r.status, headers: r.headers, corpo: txt ? JSON.parse(txt) : null };
}
async function ferramenta(srv, acesso, nome, args) {
  const r = await mcp(srv, acesso, { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: nome, arguments: args || {} } });
  const res = r.corpo.result;
  return { erro: !!res.isError, texto: res.content[0].text, dados: res.isError ? null : JSON.parse(res.content[0].text) };
}

(async function () {
  const srv = await iniciar({ MCP_CONTAS: 'Victor@Exemplo.com' });

  console.log('\n[1] metadados e recusa sem login');
  const meta = await (await fetch(srv.base + '/.well-known/oauth-authorization-server')).json();
  check(meta.code_challenge_methods_supported.join() === 'S256' && /\/token$/.test(meta.token_endpoint), 'metadados do OAuth com PKCE S256');
  const prot = await (await fetch(srv.base + '/.well-known/oauth-protected-resource')).json();
  check(/\/mcp$/.test(prot.resource) && prot.authorization_servers.length === 1, 'metadados do recurso apontam para o próprio servidor');
  const sem = await mcp(srv, null, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  check(sem.status === 401 && /resource_metadata=/.test(sem.headers.get('www-authenticate') || ''), 'sem permissão: 401 com o endereço dos metadados');
  const falsa = await mcp(srv, 'abc.def', { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  check(falsa.status === 401, 'permissão inventada: 401');
  const regRuim = await fetch(srv.base + '/registrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ redirect_uris: ['http://malicioso.com/cb'] }) });
  check(regRuim.status === 400, 'registro recusa endereço de volta sem https');

  console.log('\n[2] login: só a conta liberada');
  const c = await conectar(srv, 'rt-victor');
  check(c.loc && c.loc.origin + c.loc.pathname === VOLTA && c.loc.searchParams.get('state') === 'st-123', 'Victor conecta e volta ao agente com o state');
  check(!/rt-victor/.test(c.pagina), 'a página de login não leva o refresh token');
  const errado = await c.tok('verificador-errado');
  check(errado.status === 400 && (await errado.json()).error === 'invalid_grant', 'PKCE errado é recusado');
  const tr = await c.tok(c.verificador);
  const tokens = await tr.json();
  check(tr.status === 200 && tokens.token_type === 'Bearer' && tokens.refresh_token, 'código troca por permissão e renovação');
  check(tokens.scope === 'agracta.leitura', 'conta só de leitura recebe apenas escopo agracta.leitura');
  check(!/rt-victor|victor@/.test(tokens.access_token + tokens.refresh_token), 'a permissão é fechada (não mostra e-mail nem refresh token)');
  const reuso = await c.tok(c.verificador);
  check(reuso.status === 400, 'código de uso único: a segunda troca é recusada');

  const maria = await conectar(srv, 'rt-maria');
  check(!maria.codigo && maria.status === 403 && /não está liberada/.test(maria.html), 'Maria, membro ativo mas fora de MCP_CONTAS, é recusada');
  /* Troca um caractere do MEIO da assinatura: o último carrega bits de
     enchimento do base64url, e trocar A por B ali às vezes não muda nada. */
  const adulterar = (t) => { const p = t.split('.'); const i = Math.floor(p[2].length / 2); p[2] = p[2].slice(0, i) + (p[2][i] === 'A' ? 'B' : 'A') + p[2].slice(i + 1); return p.join('.'); };
  const assinaturaRuim = await conectar(srv, 'rt-victor', { idToken: adulterar(idTok('rt-victor')) });
  check(!assinaturaRuim.codigo && assinaturaRuim.status === 403, 'token de login com assinatura adulterada é recusado');
  const outraChave = await conectar(srv, 'rt-victor', { idToken: assinar({ sub: 'uid-victor', email: 'victor@exemplo.com' }, 'k-desconhecida') });
  check(!outraChave.codigo, 'token de login de chave desconhecida é recusado');
  membros['victor@exemplo.com'].active = false;
  banco['members/victor@exemplo.com'] = valorRest(membros['victor@exemplo.com']).mapValue.fields;
  const inativo = await conectar(srv, 'rt-victor');
  check(!inativo.codigo && /não deixaram/.test(inativo.html), 'cadastro inativo não conecta (as regras recusam)');
  membros['victor@exemplo.com'].active = true;
  membros['victor@exemplo.com'].uid = 'uid-de-outra-conta';
  banco['members/victor@exemplo.com'] = valorRest(membros['victor@exemplo.com']).mapValue.fields;
  const vinc = await conectar(srv, 'rt-victor');
  check(!vinc.codigo && /vinculado a outra conta/.test(vinc.html), 'cadastro vinculado a outra conta de login não conecta');
  membros['victor@exemplo.com'].uid = 'uid-victor';
  banco['members/victor@exemplo.com'] = valorRest(membros['victor@exemplo.com']).mapValue.fields;

  const srvAdmin = await iniciar({ MCP_CONTAS: 'admin@exemplo.com' });
  const adm = await conectar(srvAdmin, 'rt-admin');
  check(!!adm.codigo, 'administrador sem cadastro em members conecta (as regras deixam)');
  srvAdmin.servidor.close();

  console.log('\n[3] protocolo MCP');
  const A = tokens.access_token;
  const ini = await mcp(srv, A, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
  check(ini.corpo.result.protocolVersion === '2025-06-18' && ini.corpo.result.capabilities.tools, 'initialize responde com ferramentas');
  const notif = await mcp(srv, A, { jsonrpc: '2.0', method: 'notifications/initialized' });
  check(notif.status === 202, 'notificação recebe 202 sem corpo');
  const lst = await mcp(srv, A, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
  const nomes = lst.corpo.result.tools.map((t) => t.name).sort().join(',');
  check(nomes === 'agenda,estoque,listar_estudos,resumo_resultados,ver_avaliacao,ver_estudo', 'as seis ferramentas de leitura');
  check(lst.corpo.result.tools.every((t) => t.annotations.readOnlyHint === true && t.annotations.destructiveHint === false), 'todas marcadas como só leitura');
  const desconhecido = await mcp(srv, A, { jsonrpc: '2.0', id: 3, method: 'resources/list' });
  check(desconhecido.corpo.error && desconhecido.corpo.error.code === -32601, 'método que não existe: erro -32601');

  /* Nome herdado de objeto não acha nada (26/12: "constructor" devolvia a sessão). */
  const herdados = [];
  for (const n of ['constructor', 'valueOf', 'toString', 'hasOwnProperty', '__proto__', '__defineGetter__', 'isPrototypeOf']) {
    const r = await mcp(srv, A, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: n, arguments: {} } });
    herdados.push({ n, erro: !!r.corpo.result.isError, texto: r.corpo.result.content[0].text });
  }
  check(herdados.every((h) => h.erro && h.texto === 'Ferramenta desconhecida: ' + h.n), 'nome herdado de objeto (constructor, __proto__...) é ferramenta desconhecida');
  check(herdados.every((h) => !/rt-victor|uid-victor/.test(h.texto)), 'nenhuma resposta leva a sessão nem o refresh token');
  const nomeObj = await mcp(srv, A, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: { toString: 'x' }, arguments: [] } });
  check(nomeObj.corpo.result.isError && /^Ferramenta desconhecida/.test(nomeObj.corpo.result.content[0].text), 'nome que não é texto é recusado');

  console.log('\n[4] ferramentas');
  const le = await ferramenta(srv, A, 'listar_estudos');
  check(le.dados.total === 2, 'listar_estudos traz os dois estudos');
  const demo = le.dados.estudos.find((x) => x.codigo === 'DEMO-MCP-01');
  check(demo && demo.local === 'Agracta Vitrine' && demo.quadra === 'V1 Drone' && demo.situacao === 'em andamento' && demo.cultura === 'Soja' && demo.tratamentos === 3, 'resumo com local, quadra, cultura, situação e tratamentos');
  const fin = await ferramenta(srv, A, 'listar_estudos', { situacao: 'finalizado' });
  check(fin.dados.total === 1 && fin.dados.estudos[0].codigo === 'LAB-02', 'filtro por situação');
  const busca = await ferramenta(srv, A, 'listar_estudos', { busca: 'phakopsora' });
  check(busca.dados.total === 1, 'busca por alvo, sem acento nem maiúscula');

  const ve = await ferramenta(srv, A, 'ver_estudo', { estudo: 'demo-mcp-01' });
  check(!ve.erro && ve.dados.tratamentos.length === 3 && ve.dados.testemunhaBase === 'T1', 'ver_estudo: tratamentos e testemunha usada');
  check(ve.dados.aplicacoes.length === 1 && ve.dados.aplicacoes[0].temperatura === 24.5, 'ver_estudo: aplicação com clima');
  check(ve.dados.avaliacoes.length === 4 && ve.dados.avaliacoes[0].assinada === false && !ve.dados.avaliacoes[0].alerta, 'ver_estudo: avaliação e assinatura');
  const v2 = ve.dados.avaliacoes.find((x) => x.id === 'av2');
  check(v2 && v2.assinada && v2.situacao === 'parcial' && v2.camposPendentes === 9 && /Assinada com 9 campos pendentes/.test(v2.alerta || ''),
    'ver_estudo: avaliação assinada com campos pendentes vem com alerta');
  check(ve.dados.proximosEventos.some((e) => e.avaliacao === 'av2' && e.situacao === 'parcial' && e.camposPendentes === 9),
    'ver_estudo: avaliação parcial nos próximos eventos diz que é parcial, com os pendentes');
  check(ve.dados.parcelasPerdidas.length === 1 && ve.dados.parcelasPerdidas[0].motivo === 'pisoteada pelo trator', 'ver_estudo: parcela perdida com motivo');
  check(ve.dados.proximosEventos.some((e) => e.tipo === 'aplicação'), 'ver_estudo: próximos eventos do protocolo');
  const nao = await ferramenta(srv, A, 'ver_estudo', { estudo: 'NAO-EXISTE' });
  check(nao.erro && /Não achei/.test(nao.texto), 'estudo inexistente: mensagem clara');

  const va = await ferramenta(srv, A, 'ver_avaliacao', { estudo: 'DEMO-MCP-01', avaliacao: '2026-12-11' });
  const t2a = va.dados.parcelas.find((p) => p.chave === 'T2R1');
  const t3d = va.dados.parcelas.find((p) => p.chave === 'T3R4');
  check(t2a && t2a.notas[VAR] === 10, 'ver_avaliacao: nota da parcela, como número');
  check(Array.isArray(va.dados.pendentes) && va.dados.pendentes.length === 0, 'ver_avaliacao: concluída sem campos pendentes');
  const va2 = await ferramenta(srv, A, 'ver_avaliacao', { estudo: 'DEMO-MCP-01', avaliacao: 'av2' });
  check(va2.dados.parcelas.find((p) => p.chave === 'T1R1').notas[VAR] === 8 && va2.dados.parcelas.find((p) => p.chave === 'T2R1').notas[VAR] === 13.5,
    'ver_avaliacao: nota gravada como texto ou número sai igual (número)');
  check(va2.dados.pendentes.length === 9 && va2.dados.pendentes.every((x) => x.motivo === 'vazio'), 'ver_avaliacao: lista os 9 campos pendentes com o motivo');
  const va3 = await ferramenta(srv, A, 'ver_avaliacao', { estudo: 'DEMO-MCP-01', avaliacao: 'av3' });
  check(va3.dados.leituraDupla && va3.dados.camposPendentes === 1 && va3.dados.pendentes.length === 1 &&
    va3.dados.pendentes[0].variavel === VAR && /avaliador B/.test(va3.dados.pendentes[0].motivo),
    'leitura dupla: o campo pendente é a leitura do avaliador B, dito no motivo');
  check(t3d && t3d.perdida && t3d.notas[VAR] === null, 'ver_avaliacao: parcela perdida sai sem nota, com motivo');

  /* A conta de referência é a da tela, feita sobre o estudo original. */
  const sOrig = app.normalizeStudy(JSON.parse(JSON.stringify(estudo)));
  const avOrig = sOrig.avaliacoes[0];
  const medias = app._avMeans(sOrig, avOrig);
  const metodo = app._avMetodoEficacia(sOrig, avOrig, VAR);
  const ctrlT2 = app._avEficacia(sOrig, avOrig, VAR, 'T2', medias.T1[VAR], medias.T2[VAR], metodo);
  const rr = await ferramenta(srv, A, 'resumo_resultados', { estudo: 'DEMO-MCP-01' });
  const linha = rr.dados.resultados[0];
  check(rr.dados.resultados[1].tratamentos.find(t => t.tratamento === 'T2').controle === -68.8, 'Abbott com 8 e 13,5 retorna -68,75% arredondado para -68,8% como número');
  const r2 = linha.tratamentos.find((t) => t.tratamento === 'T2');
  const r3 = linha.tratamentos.find((t) => t.tratamento === 'T3');
  check(Math.abs(r2.controle - Math.round(ctrlT2 * 10) / 10) < 1e-9, '% de controle do T2 igual ao da tela (' + r2.controle + '%)');
  check(Math.abs(r2.controle - 73.2) < 0.05, 'Abbott conferido à mão: médias T1 = 41 e T2 = 11, (41 − 11) ÷ 41 = 73,2%');
  check(r3.n === 3 && r3.media === 20, 'parcela perdida fica fora da média (T3 com 3 parcelas, média 20)');
  check(linha.baseDoControle === 'T1' && /Abbott/.test(linha.metodo), 'base e método do controle informados');

  check(va3.dados.emCegamento && va3.dados.provisorio &&
    va3.dados.parcelas.every(p => p.notas[VAR] === null && !p.leitores && !p.leituras),
    'detalhe cego não entrega notas, brutos ou leitores de nenhum par');
  const filtrado = await ferramenta(srv, A, 'resumo_resultados',
    { estudo: estudo.codigo, avaliacao: '2026-12-20', variavel: VAR });
  for (const resposta of [rr, filtrado]) {
    const cego = resposta.dados.resultados.find(x => x.avaliacao === 'av3');
    check(cego.emCegamento && cego.provisorio && cego.tratamentos.length === 0,
      'resumo inteiro e filtrado ocultam médias, n e controle durante o cegamento');
  }
  check(!linha.provisorio && rr.dados.resultados.find(x => x.avaliacao === 'av2').provisorio,
    'somente resultados incompletos são provisórios');
  for (const [codigo, id, nomes] of [[estudo.codigo, 'av1', [VAR]], [estudo.codigo, 'herda', [VAR]], [outro.codigo, 'protocolo', [VAR]], [outro.codigo, 'vazia', []]]) {
    const ficha = await ferramenta(srv, A, 'ver_estudo', { estudo: codigo });
    const args = { estudo: codigo, avaliacao: id };
    const detalhe = await ferramenta(srv, A, 'ver_avaliacao', args);
    const resumo = await ferramenta(srv, A, 'resumo_resultados', args);
    const item = ficha.dados.avaliacoes.find(x => x.id === id);
    check([item.variaveis, detalhe.dados.variaveis, resumo.dados.resultados.map(x => x.variavel)]
      .every(xs => JSON.stringify(xs) === JSON.stringify(nomes)) &&
      item.camposPendentes === detalhe.dados.pendentes.length, 'mesmo esquema e pendências: ' + id);
  }

  const fechada = { estudo: outro.codigo, avaliacao: 'fechada' };
  const fim = (await ferramenta(srv, A, 'resumo_resultados', fechada)).dados.resultados[0];
  const par = (await ferramenta(srv, A, 'ver_avaliacao', fechada)).dados.parcelas[0];
  check(!fim.emCegamento && !fim.provisorio && fim.tratamentos[0].media === 12 &&
    par.leitores.A[VAR] === 10 && par.leitores.B[VAR] === 14, 'MCP libera médias e pares completos após o cegamento');

  // Exercita os geradores HTML reais com dados locais, sem gravar na bancada.
  const duplaUI = sOrig.avaliacoes.find(a => a.id === 'av3');
  const estudoAnterior = app._avStudy;
  app._avStudy = () => sOrig;
  try {
    const antes = JSON.stringify([duplaUI.notas, duplaUI.avaliadores]);
    const html = app.avResultHtml(sOrig, duplaUI);
    check(/provisório/.test(html) && !html.includes('<table') && !app.avGridHtml(duplaUI) &&
      !Object.keys(app._avMeans(sOrig, duplaUI)).length &&
      app._avNota(duplaUI, {key:'T1R1',tratId:'T1',rep:1}, VAR, sOrig) === '',
      'interface oculta grade de consulta, médias e controle');
    check(antes === JSON.stringify([duplaUI.notas, duplaUI.avaliadores]), 'consultas preservam as leituras');
    duplaUI.avaliadores.B.notas.T1R1 = { [VAR]: 44 };
    app.avConsolidar(duplaUI);
    check(duplaUI.notas.T1R1[VAR] === 42 && app.avResultHtml(sOrig, duplaUI).includes('<table') &&
      app.avGridHtml(duplaUI).includes('<table'), 'par completo libera resultado e mantém a média de A e B');
    delete duplaUI.avaliadores.B.notas.T1R1;
    app.avConsolidar(duplaUI);
    check(duplaUI.notas.T1R1[VAR] === 40 && !app.avGridHtml(duplaUI),
      'uma leitura continua consolidada, mas fica oculta');
  } finally { app._avStudy = estudoAnterior; }

  const caso = { duplaLeitura: true, variaveis: ['V'], avaliadores: {
    A: { notas: { T1R1: { V: 0 } } }, B: { notas: {} }
  } };
  const pequeno = { tratamentos: [{id:'T1'}], numRepeticoes: 1, avaliacoes: [caso] };
  const cego = (extra) => app.AvaliacaoCore.emCegamento(pequeno, { ...caso, ...extra });
  check(cego({}) && !cego({tipos:{V:'numero'}}) && !cego({varcfg:{V:{leituraUnica:true}}}) &&
    !cego({varcfg:{V:{naTratamentos:['T1']}}}), 'zero conta e só pares obrigatórios mantêm cegamento');
  pequeno.parcelasPerdidas = [{ key: 'T1R1' }];
  check(!cego({}), 'parcela perdida não impede liberação');
  check(/provisório/.test(app.avResultHtml(sOrig, sOrig.avaliacoes[1])),
    'interface sinaliza resultado parcial de leitura simples');

  const ag = await ferramenta(srv, A, 'agenda', { dias: 30 });
  check(!ag.erro && ag.dados.eventos.every((e) => e.estudo === 'DEMO-MCP-01'), 'agenda só com estudos em andamento');
  check(ag.dados.eventos.filter((e) => e.tipo === 'avaliação').every((e) => e.avaliacao === 'herda' ? e.situacao === 'sem registro' : e.situacao === 'parcial' && e.camposPendentes > 0),
    'agenda: distingue a avaliação herdada vazia das parciais');
  check(!ag.dados.eventos.some((e) => e.avaliacao === 'av1'), 'agenda: avaliação concluída não aparece');
  const es = await ferramenta(srv, A, 'estoque');
  check(es.dados.itens[0].lotes[0].saldo === 1500, 'estoque: saldo do lote pelo histórico (2000 − 500)');

  console.log('\n[5] só leitura');
  const metodosBanco = chamadas.filter((x) => x.url.indexOf(BASE_FS) === 0);
  check(metodosBanco.length > 0 && metodosBanco.every((x) => x.metodo === 'GET' || (x.metodo === 'POST' && /:runQuery$/.test(x.url))), 'ao banco só GET e runQuery');
  /* A gravação existe num lugar só (firebase.cjs, gravar), e só as ferramentas
     de escrita (escrita.cjs) a chamam. As de leitura não tocam nela. */
  const ler = (f) => fs.readFileSync(path.join(RAIZ, 'mcp', f), 'utf8');
  const fbSrc = ler('firebase.cjs'), corpoGravar = fbSrc.slice(fbSrc.indexOf('async function gravar('), fbSrc.indexOf('return { conferirToken'));
  check(!/:commit|:batchWrite|:beginTransaction|method:\s*'(PATCH|DELETE|PUT)'/.test(fbSrc.replace(corpoGravar, '')) &&
    !/:commit|:batchWrite|:beginTransaction|method:\s*'(PATCH|DELETE|PUT)'/.test(ler('agracta.cjs') + ler('oauth.cjs') + ler('servidor.cjs')) &&
    !/\.gravar\(/.test(ler('agracta.cjs') + ler('servidor.cjs')) && /fb\.gravar\(/.test(ler('escrita.cjs')),
    'escrita do Firestore só em firebase.cjs (gravar), chamada só pelas ferramentas de escrita');
  check(!/:beginTransaction|transaction:/.test(corpoGravar) && /currentDocument: raizAtualizada \? \{ updateTime: raizAtualizada \}/.test(corpoGravar),
    'gravar sem beginTransaction (403 em produção): commit com precondição no updateTime da raiz, como o SDK do app');
  const srvSrc = ler('servidor.cjs');
  check(/porNome = Object\.freeze\(Object\.assign\(Object\.create\(null\)/.test(srvSrc) && /hasOwnProperty\.call\(porNome/.test(srvSrc) && /semSegredo\(sessao/.test(srvSrc),
    'busca de ferramenta só em nomes próprios, e trava que barra resposta com o refresh token');
  check(!/private_key|FIREBASE_CHAVE_SA|service_account\.json/.test(['firebase.cjs', 'agracta.cjs', 'oauth.cjs', 'servidor.cjs', 'escrita.cjs'].map(ler).join('\n')), 'o servidor não usa conta de serviço');

  console.log('\n[6] regras do banco e teto');
  const srvSemCache = await iniciar({ MCP_CONTAS: 'victor@exemplo.com', MCP_TETO_LEITURAS: '3' });
  const c2 = await conectar(srvSemCache, 'rt-victor');
  const t2 = await (await c2.tok(c2.verificador)).json();
  const teto = await ferramenta(srvSemCache, t2.access_token, 'listar_estudos');
  check(teto.erro && /teto de 3 leituras/.test(teto.texto), 'teto diário de leituras vira mensagem clara');
  recusarTudo = true;
  const srv3 = await iniciar({ MCP_CONTAS: 'victor@exemplo.com' });
  recusarTudo = false;
  const c3 = await conectar(srv3, 'rt-victor');
  const t3 = await (await c3.tok(c3.verificador)).json();
  recusarTudo = true;
  const rec = await ferramenta(srv3, t3.access_token, 'listar_estudos');
  recusarTudo = false;
  check(rec.erro && /recusou a leitura/.test(rec.texto), 'fora do horário ou inativo: as regras recusam e o agente diz por quê');

  console.log('\n[7] renovação e lista de contas');
  const ren = await fetch(srv.base + '/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: c.reg.client_id }).toString() });
  const novo = await ren.json();
  check(ren.status === 200 && novo.access_token && novo.access_token !== A, 'renovação dá permissão nova');
  const renOutro = await fetch(srv.base + '/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: maria.reg.client_id }).toString() });
  check(renOutro.status === 400, 'renovação de um agente não serve para outro');
  const srvSemVictor = await iniciar({ MCP_CONTAS: 'outra@exemplo.com' });
  const depois = await mcp(srvSemVictor, A, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  check(depois.status === 401, 'tirar a conta de MCP_CONTAS desliga a permissão já emitida');
  check(srv.registros.some((r) => r.ferramenta === 'ver_estudo' && r.conta === 'victor@exemplo.com'), 'cada consulta fica no log do servidor');

  console.log('\n[8] escrita: lista própria, consentimento novo, prévia');
  const nomesDe = async (s, tok) => (await mcp(s, tok, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).corpo.result.tools.map((t) => t.name);
  check((await nomesDe(srv, A)).indexOf('lancar_notas') < 0, 'sem MCP_ESCRITA o agente não vê ferramenta de gravação');
  const semEsc = await ferramenta(srv, A, 'lancar_notas', { estudo: 'DEMO-MCP-01', avaliacao: 'av3', leitor: 'B', notas: [{ parcela: 'T1R1', variavel: VAR, valor: 40 }] });
  check(semEsc.erro && /só lê/.test(semEsc.texto), 'sem MCP_ESCRITA, gravar diz que a conexão só lê');
  const srvEsc = await iniciar({ MCP_CONTAS: 'victor@exemplo.com', MCP_ESCRITA: 'victor@exemplo.com' });
  const sem401Leit = await mcp(srv, null, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const sem401Esc = await mcp(srvEsc, null, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  check(/scope="agracta\.leitura"/.test(sem401Leit.headers.get('www-authenticate') || ''), '401 /mcp sem MCP_ESCRITA anuncia scope="agracta.leitura"');
  check(/scope="agracta\.leitura agracta\.escrita"/.test(sem401Esc.headers.get('www-authenticate') || ''), '401 /mcp com MCP_ESCRITA anuncia scope="agracta.leitura agracta.escrita"');
  check((await nomesDe(srvEsc, A)).indexOf('lancar_notas') < 0, 'permissão emitida enquanto a conta só lia continua só lendo mesmo após entrar em MCP_ESCRITA');
  const cSoLeit = await conectar(srvEsc, 'rt-victor', { scope: 'agracta.leitura' });
  check(/somente leitura/.test(cSoLeit.pagina), 'página de login avisa somente leitura quando o agente não pede escrita');
  const tSoLeit = await (await cSoLeit.tok(cSoLeit.verificador)).json();
  check(tSoLeit.scope === 'agracta.leitura', 'conta em MCP_ESCRITA pedindo agracta.leitura recebe apenas agracta.leitura');
  check((await nomesDe(srvEsc, tSoLeit.access_token)).indexOf('lancar_notas') < 0, 'token somente leitura de conta em MCP_ESCRITA não vê ferramentas de escrita');
  const tentaEsc = await ferramenta(srvEsc, tSoLeit.access_token, 'lancar_notas', { estudo: 'DEMO-MCP-01', avaliacao: 'av3', leitor: 'B', notas: [{ parcela: 'T1R1', variavel: VAR, valor: 40 }] });
  check(tentaEsc.erro && /só lê/.test(tentaEsc.texto), 'token somente leitura de conta em MCP_ESCRITA não grava');
  const escRefresh = await fetch(srvEsc.base + '/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tSoLeit.refresh_token, client_id: cSoLeit.reg.client_id, scope: 'agracta.leitura agracta.escrita' }).toString() });
  check(escRefresh.status === 400 && (await escRefresh.json()).error === 'invalid_scope', 'refresh tentando escalonar token somente leitura para escrita é recusado com invalid_scope');
  const cEsc = await conectar(srvEsc, 'rt-victor', { scope: 'agracta.leitura agracta.escrita' });
  const tEsc = await (await cEsc.tok(cEsc.verificador)).json();
  check(tEsc.scope === 'agracta.leitura agracta.escrita', 'nova conexão de conta em MCP_ESCRITA pedindo escrita recebe escopo de escrita');
  const AEsc = tEsc.access_token;
  const ferramentasEsc = await nomesDe(srvEsc, AEsc);
  check(['lancar_notas', 'corrigir_nota', 'registrar_desvio', 'declarar_parcela_perdida', 'nova_avaliacao', 'registrar_aplicacao'].every((n) => ferramentasEsc.indexOf(n) >= 0), 'com MCP_ESCRITA e consentimento novo, as ferramentas de gravação aparecem');
  const { criarCofre } = require(path.join(RAIZ, 'mcp/oauth.cjs'));
  const antigo = criarCofre('segredo-de-teste-com-mais-de-32-caracteres!!').fechar('acesso', { e: 'victor@exemplo.com', u: 'uid-victor', rt: 'rt-victor' }, 3600, Date.now());
  check((await nomesDe(srvEsc, antigo)).indexOf('lancar_notas') < 0, 'permissão emitida antes (consentimento só de leitura) continua só lendo');
  const antes = chamadas.length;
  const pv = await ferramenta(srvEsc, AEsc, 'lancar_notas', { estudo: 'DEMO-MCP-01', avaliacao: 'av3', leitor: 'B', notas: [{ parcela: 'T1R1', variavel: 'sever', valor: '40' }] });
  check(!pv.erro && pv.dados.previa === true && pv.dados.gravado === false && pv.dados.conferencia &&
    pv.dados.notas[0].parcela === 'T1a' && pv.dados.notas[0].de === null && pv.dados.notas[0].para === '40' && pv.dados.notas[0].leitor === 'B',
    'prévia: T1R1 vira o rótulo do app (T1a), com de → para, o leitor e a conferência');
  check(!chamadas.slice(antes).some((x) => /:commit|:beginTransaction/.test(x.url)), 'prévia não abre transação nem grava');
  const ja = await ferramenta(srvEsc, AEsc, 'lancar_notas', { estudo: 'DEMO-MCP-01', avaliacao: 'av1', notas: [{ parcela: 'T1R1', variavel: VAR, valor: 41 }] });
  check(ja.erro && /já tem valor/.test(ja.texto) && /corrigir_nota/.test(ja.texto), 'lançar em célula já lançada é recusado e aponta corrigir_nota');
  const ass = await ferramenta(srvEsc, AEsc, 'lancar_notas', { estudo: 'DEMO-MCP-01', avaliacao: 'av2', notas: [{ parcela: 'T3R1', variavel: VAR, valor: 20 }] });
  check(ass.erro && /assinada/.test(ass.texto), 'avaliação assinada recusa gravação');
  const fora = await ferramenta(srvEsc, AEsc, 'lancar_notas', { estudo: 'DEMO-MCP-01', avaliacao: 'av3', leitor: 'B', notas: [{ parcela: 'T1R1', variavel: VAR, valor: 140 }] });
  check(fora.erro && /passa de 100%/.test(fora.texto), 'valor fora da faixa é recusado');
  const semLeitor = await ferramenta(srvEsc, AEsc, 'lancar_notas', { estudo: 'DEMO-MCP-01', avaliacao: 'av3', notas: [{ parcela: 'T1R1', variavel: VAR, valor: 40 }] });
  check(semLeitor.erro && /leitura dupla/.test(semLeitor.texto), 'leitura dupla pede o leitor');
  const semMotivo = await ferramenta(srvEsc, AEsc, 'corrigir_nota', { estudo: 'DEMO-MCP-01', avaliacao: 'av1', motivo: '', notas: [{ parcela: 'T1R1', variavel: VAR, valor: 41 }] });
  check(semMotivo.erro && /motivo/.test(semMotivo.texto), 'correção sem motivo é recusada');
  const errada = await ferramenta(srvEsc, AEsc, 'lancar_notas', { estudo: 'DEMO-MCP-01', avaliacao: 'av3', leitor: 'B', confirmar: true, conferencia: 'inventada',
    notas: [{ parcela: 'T1R1', variavel: VAR, valor: 40 }] });
  check(!errada.erro && errada.dados.gravado === false && errada.dados.previa === true, 'confirmar com conferência que não confere devolve prévia, sem gravar');

  console.log('\n[9] criar_estudo: prévia de um estudo em rascunho');
  check(ferramentasEsc.indexOf('criar_estudo') >= 0, 'criar_estudo aparece com escrita liberada');
  const pedidoNovo = { quadra: 'V1 Drone', codigo: 'NOVO-MCP-01', tipoEstudo: 'Eficácia', cultura: 'Soja', alvo: 'Ferrugem',
    dataInicio: '2027-01-10', numAplicacoes: 2, intervaloAplicacoes: 14, repeticoes: 4, doseUnidade: 'mL/ha', tamanhoParcela: { comprimento: 5, largura: 3 },
    tratamentos: [{ produto: 'Testemunha', papel: 'testemunha' }, { produto: 'Fungicida X', dose: '500' }, { produto: 'Fungicida X', dose: '750' }, { produto: 'Padrão Y', dose: '400', papel: 'positivo' }],
    avaliacoes: { inicio: '2027-01-10', intervaloDias: 7, numero: 4 },
    variaveis: [{ nome: 'Severidade (%)' }, { nome: 'Fitotoxicidade (nota 0-5)', legenda: '0 sem sintoma\n5 morte' }] };
  const antesNovo = chamadas.length;
  const cri = await ferramenta(srvEsc, AEsc, 'criar_estudo', pedidoNovo);
  check(!cri.erro && cri.dados.previa === true && cri.dados.gravado === false && cri.dados.conferencia, 'prévia sem gravar, com conferência');
  check(!cri.erro && cri.dados.tratamentos.length === 4 && cri.dados.tratamentos[3].papel === 'padrão (positivo)' && cri.dados.tratamentos[0].papel === 'testemunha',
    'tratamentos com papel (testemunha e padrão), no nome que a pessoa usa');
  check(!cri.erro && cri.dados.tamanhoParcela === '5x3 m', 'prévia mostra o tamanho da parcela');
  check(!cri.erro && /modelo padrão da planilha/.test(cri.dados.randomizacao), 'prévia diz que o croqui é o modelo padrão da planilha (não sorteio)');
  check(!cri.erro && cri.dados.avaliacoesProgramadas.length === 4 && cri.dados.croqui.length === 4 && cri.dados.sorteado,
    'avaliações programadas e croqui sorteado (4 blocos)');
  check(!cri.erro && /controle vs T1/.test(cri.dados.variaveis[0]) && !/controle/.test(cri.dados.variaveis[1]),
    'severidade com controle contra a testemunha; fito em nota sem controle');
  check(!cri.erro && /rascunho/.test(cri.dados.protocolo), 'protocolo fica em rascunho');
  check(!chamadas.slice(antesNovo).some((x) => /:commit|:beginTransaction/.test(x.url)), 'prévia de criar_estudo não grava');
  const novo2 = await ferramenta(srvEsc, AEsc, 'criar_estudo', pedidoNovo);
  check(!novo2.erro && novo2.dados.conferencia === cri.dados.conferencia && estavelJ(novo2.dados.croqui) === estavelJ(cri.dados.croqui),
    'a mesma prévia sai igual (sorteio pela semente do estudo)');
  const repetido = await ferramenta(srvEsc, AEsc, 'criar_estudo', Object.assign({}, pedidoNovo, { codigo: 'DEMO-MCP-01' }));
  check(repetido.erro && /Já existe/.test(repetido.texto), 'código repetido é recusado');
  const semQuadra = await ferramenta(srvEsc, AEsc, 'criar_estudo', Object.assign({}, pedidoNovo, { quadra: 'nao-existe' }));
  check(semQuadra.erro && /quadra/i.test(semQuadra.texto) && /V1 Drone/.test(semQuadra.texto), 'quadra desconhecida lista as quadras');
  const listaQ = await ferramenta(srvEsc, AEsc, 'criar_estudo', Object.assign({}, pedidoNovo, { quadra: '' }));
  check(!listaQ.erro && listaQ.dados.gravado === false && listaQ.dados.quadras.some((q) => q.nome === 'V1 Drone' && q.local),
    'sem quadra: lista as quadras como resposta normal (não erro), sem gravar');
  const umTrat = await ferramenta(srvEsc, AEsc, 'criar_estudo', Object.assign({}, pedidoNovo, { tratamentos: [{ produto: 'A' }] }));
  check(umTrat.erro, 'menos de 2 tratamentos é recusado');
  const semLegenda = await ferramenta(srvEsc, AEsc, 'criar_estudo', Object.assign({}, pedidoNovo, { variaveis: [{ nome: 'Fito (nota 0-5)' }] }));
  check(semLegenda.erro && /legenda/.test(semLegenda.texto), 'escala sem legenda é recusada');

  [srv, srvSemCache, srv3, srvSemVictor, srvEsc].forEach((s) => s.servidor.close());
  console.log('\n' + passes + ' ok, ' + falhas + ' falha(s)');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
