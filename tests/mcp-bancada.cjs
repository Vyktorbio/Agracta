'use strict';
/* Bancada do MCP do Agracta (trazida da bancada dos testadores, 26/12): o servidor de verdade (mcp/servidor.cjs do clone) com um Firestore de mentira
 * que aceita gravação com precondição (updateTime / exists) como o de produção. NÃO tem as regras do banco.
 *
 *   const { criarBancada } = require('./mcp-bancada.cjs');
 *   const b = await criarBancada();              // quadras Q1 (id q1, V2 Ensaios), Q2 (q2, V3 Seletividade), Q3 (q3, bancada/lab); estoque de exemplo
 *   await b.chamar('listar_estudos', {})         // {erro, texto, dados, ms}
 *   await b.gravar('criar_estudo', {...})        // prévia + confirmar com a conferência; devolve {previa, final}
 *   b.estado()                                   // estado como o app vê (buildState): .data[qid].estudos
 *   b.estudo('COD')                              // estudo normalizado, com .audit (trilha), .avaliacoes, .aplicacoes...
 *   b.mudarEstudo('COD', s => {...})             // simula OUTRO aparelho/app gravando (assinar, finalizar, mudar nota...)
 *   b.app                                        // funções do app na caixa (cloudMerge, _avMeans...)
 *   b.banco (Map caminho -> {fields, updateTime}); b.leituras(); b.latencia = ms; b.falhar = (url,op)=>resposta|null
 *   criarBancada({escrita:false})  conta sem escrita;  criarBancada({tetoLeituras, tetoGravacoes, relogio: ()=>ms})
 */
process.env.TZ = 'America/Sao_Paulo';
const path = require('path'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
const { criarServidor } = require(path.join(RAIZ, 'mcp/servidor.cjs'));
const FB = require(path.join(RAIZ, 'mcp/firebase.cjs'));
const app = require(path.join(RAIZ, 'mcp/app-agracta.cjs')).carregar();
const PROJ = 'proj-teste', RAIZDOC = 'workspaces/agracta';
const BASE = 'https://fs.teste/v1/projects/' + PROJ + '/databases/(default)/documents';
const NOME = 'projects/' + PROJ + '/databases/(default)/documents/' + RAIZDOC;
const clone = (x) => JSON.parse(JSON.stringify(x));
function enc(v) {
  if (Array.isArray(v)) { const it = {}; v.forEach((x, i) => { it[String(i)] = enc(x); }); return { _agractaArray: true, _agractaLength: v.length, _agractaItems: it }; }
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach((k) => { if (v[k] !== undefined) o[k] = enc(v[k]); }); return o; }
  return v;
}
const resp = (status, corpo) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo, headers: { get: () => '' } });

async function criarBancada(op) {
  op = op || {};
  const agora = op.relogio || (() => Date.now());
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = Object.assign(publicKey.export({ format: 'jwk' }), { kid: 'k1', alg: 'RS256', use: 'sig' });
  const CONTAS = { 'rt-victor': { email: 'victor@exemplo.com', uid: 'uid-victor' }, 'rt-victor-2': { email: 'victor@exemplo.com', uid: 'uid-victor' }, 'rt-maria': { email: 'maria@exemplo.com', uid: 'uid-maria' }, 'rt-fora': { email: 'fora@exemplo.com', uid: 'uid-fora' } };
  const idTok = (rt) => { const s = Math.floor(agora() / 1000), c = CONTAS[rt];
    const cab = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' })).toString('base64url');
    const cor = Buffer.from(JSON.stringify({ iss: 'https://securetoken.google.com/' + PROJ, aud: PROJ, iat: s, auth_time: s, exp: s + 3600, sub: c.uid, user_id: c.uid, email: c.email, email_verified: true })).toString('base64url');
    return cab + '.' + cor + '.' + crypto.sign('RSA-SHA256', Buffer.from(cab + '.' + cor), privateKey).toString('base64url'); };
  const estado0 = op.estado || {
    data: { q1: { cultura: 'Soja', estudos: [] }, q2: { cultura: 'Soja', estudos: [] }, q3: { tipo: 'lab', estudos: [] } },
    qgeo: { q1: [[-22.580, -47.520], [-22.581, -47.520], [-22.581, -47.521], [-22.580, -47.521]] },
    qlocal: { q1: 'loc1', q2: 'loc1', q3: 'loc1' }, qlocalts: {}, qnome: { q1: 'V2 Ensaios', q2: 'V3 Seletividade', q3: 'V4 Laboratório' }, qnomets: {},
    locais: { loc1: { nome: 'Agracta Vitrine' } }, locaists: { loc1: 1 },
    itens: { it1: { id: 'it1', nome: 'Fungicida DEMO A', codigoCego: 'DEMO-A', unidade: 'mL', lotes: [{ id: 'l1', codigo: 'LOTE-1', validade: '2027-12-31', eventos: [{ tipo: 'recebimento', quantidade: 2000 }] }] },
      it2: { id: 'it2', nome: 'Fungicida DEMO B', codigoCego: 'DEMO-B', unidade: 'mL', lotes: [{ id: 'l2', codigo: 'LOTE-2', validade: '2026-01-31', eventos: [{ tipo: 'recebimento', quantidade: 100 }] }] } },
    itensts: { it1: 1, it2: 1 }
  };
  const banco = new Map(); let relog = 0;
  const ut = () => new Date(1.7e12 + (++relog)).toISOString();
  const b = { app, banco, latencia: 0, falhar: null, chamadas: [], logs: [], contas: CONTAS };
  const por = (cam, js) => banco.set(cam, { fields: FB.codificar(enc(js)).mapValue.fields, updateTime: ut() });
  const flat = app.AgractaFirebase.splitState(clone(estado0));
  Object.keys(flat).forEach((c) => Object.keys(flat[c] || {}).forEach((id) => por(c + '/' + id, flat[c][id])));
  por('', { rev: 1, writeId: 'x', syncProtocol: 3 });
  por('members/victor@exemplo.com', { active: true, uid: 'uid-victor', nome: 'Victor Teste' });
  por('members/maria@exemplo.com', { active: true, uid: 'uid-maria', nome: 'Maria Teste' });
  const docRest = (c) => ({ name: NOME + (c ? '/' + c : ''), fields: banco.get(c).fields, updateTime: banco.get(c).updateTime });
  let lidas = 0; b.leituras = () => lidas;
  const camDe = (n) => String(n).slice(NOME.length).replace(/^\//, '');
  async function fetchFalso(url, o) {
    o = o || {}; url = String(url); b.chamadas.push((o.method || 'GET') + ' ' + url.slice(0, 200));
    if (b.latencia) await new Promise((r) => setTimeout(r, b.latencia));
    if (b.falhar) { const r = await b.falhar(url, o, resp); if (r) return r; }
    if (url.indexOf('https://securetoken') === 0) { const rt = new URLSearchParams(o.body).get('refresh_token'); return CONTAS[rt] ? resp(200, { id_token: idTok(rt), refresh_token: rt, expires_in: '3600', user_id: CONTAS[rt].uid }) : resp(400, {}); }
    if (url.indexOf('open-meteo') > 0) { const d = new URL(url).searchParams.get('start_date'); const time = Array.from({ length: 24 }, (_, h) => d + 'T' + String(h).padStart(2, '0') + ':00');
      return resp(200, { hourly: { time, temperature_2m: time.map((_, h) => 20 + h / 2), relative_humidity_2m: time.map(() => 80), wind_speed_10m: time.map(() => 4.2), wind_direction_10m: time.map(() => 90), precipitation: time.map(() => 0) } }); }
    if (url.indexOf(BASE) !== 0) return resp(404, {});
    const resto = decodeURIComponent(url.slice(BASE.length));
    if (resto === ':batchGet') { lidas++; const ds = JSON.parse(o.body).documents; return resp(200, ds.map((n) => banco.has(camDe(n)) ? { found: docRest(camDe(n)) } : { missing: n })); }
    if (resto === ':commit') { const ws = JSON.parse(o.body).writes;
      for (const w of ws) { const c = camDe(w.update.name), ex = banco.get(c), pc = w.currentDocument || {};
        if (pc.exists === false && ex) return resp(409, { error: { status: 'ALREADY_EXISTS', message: c } });
        if (pc.updateTime && (!ex || ex.updateTime !== pc.updateTime)) return resp(400, { error: { status: 'FAILED_PRECONDITION', message: c } }); }
      const t = ut(); ws.forEach((w) => { const c = camDe(w.update.name), ex = banco.get(c);
        banco.set(c, { fields: w.updateMask ? Object.assign({}, ex && ex.fields, w.update.fields) : w.update.fields, updateTime: t }); });
      return resp(200, { commitTime: t }); }
    const r2 = resto.slice(('/' + RAIZDOC).length);
    if (r2 === '') { lidas++; return resp(200, docRest('')); }
    if (r2 === ':runQuery') { const q = JSON.parse(o.body).structuredQuery, col = q.from[0].collectionId, fs = q.where.compositeFilter ? q.where.compositeFilter.filters : [q.where];
      const ds = [...banco.keys()].filter((k) => k.indexOf(col + '/') === 0 && fs.every((f) => { const ff = f.fieldFilter, v = FB.decodificar(banco.get(k).fields[ff.field.fieldPath] || { nullValue: null }), a = FB.decodificar(ff.value);
        return ff.op === 'EQUAL' ? v === a : ff.op === 'IN' ? a.indexOf(v) >= 0 : ff.op === 'LESS_THAN' ? v != null && v < a : v != null && v >= a; }));
      lidas += Math.max(1, ds.length); return resp(200, ds.length ? ds.map((k) => ({ document: docRest(k) })) : [{ readTime: 'x' }]); }
    const m = /^\/([a-z_]+)(?:\/([^?]+))?(?:\?.*)?$/.exec(r2); if (!m) return resp(400, {});
    if (!m[2]) { const ds = [...banco.keys()].filter((k) => k.indexOf(m[1] + '/') === 0); lidas += Math.max(1, ds.length); return resp(200, { documents: ds.map(docRest) }); }
    lidas++; const c = m[1] + '/' + m[2]; return banco.has(c) ? resp(200, docRest(c)) : resp(404, {});
  }
  const env = { MCP_SEGREDO: 'segredo-de-teste-com-mais-de-32-caracteres!!', MCP_CONTAS: 'victor@exemplo.com,maria@exemplo.com', MCP_ESCRITA: op.escrita === false ? '' : 'victor@exemplo.com,maria@exemplo.com' };
  if (op.tetoLeituras !== undefined) env.MCP_TETO_LEITURAS = String(op.tetoLeituras); else env.MCP_TETO_LEITURAS = '10000000';
  if (op.tetoGravacoes !== undefined) env.MCP_TETO_GRAVACOES = String(op.tetoGravacoes); else env.MCP_TETO_GRAVACOES = '1000000';
  const srv = criarServidor({ env, firebaseConfig: { projectId: PROJ, apiKey: 'k', authDomain: 'x' }, fetch: fetchFalso, chavesPublicas: [jwk], firestoreBase: BASE, app, log: (x) => b.logs.push(x), agora: op.relogio });
  await new Promise((r) => srv.servidor.listen(0, '127.0.0.1', r)); srv.servidor.unref();
  b.base = 'http://127.0.0.1:' + srv.servidor.address().port; b.srv = srv;
  const VOLTA = 'https://claude.ai/api/mcp/auth_callback';
  b.conectar = async (rt, escopo) => {
    const reg = await (await fetch(b.base + '/registrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: [VOLTA] }) })).json();
    const ver = crypto.randomBytes(32).toString('base64url');
    const q = new URLSearchParams({ response_type: 'code', client_id: reg.client_id, redirect_uri: VOLTA, code_challenge: crypto.createHash('sha256').update(ver).digest('base64url'), code_challenge_method: 'S256', state: 's', scope: escopo || (op.escrita === false ? 'agracta.leitura' : 'agracta.leitura agracta.escrita') });
    const html = await (await fetch(b.base + '/autorizar?' + q)).text(), ped = /name="pedido" value="([^"]+)"/.exec(html);
    const fim = await fetch(b.base + '/autorizar/concluir', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ pedido: ped[1], idToken: idTok(rt), refreshToken: rt }).toString() });
    const loc = fim.headers.get('location'); if (!loc) throw new Error('login recusado ' + fim.status);
    const t = await (await fetch(b.base + '/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code: new URL(loc).searchParams.get('code'), redirect_uri: VOLTA, client_id: reg.client_id, code_verifier: ver }).toString() })).json();
    return t.access_token; };
  b.token = await b.conectar('rt-victor');
  b.rpc = async (corpo, token) => { const r = await fetch(b.base + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (token === undefined ? b.token : token) }, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) { j = t; } return { status: r.status, corpo: j }; };
  b.chamar = async (nome, args, token) => { const t0 = Date.now(), r = await b.rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: nome, arguments: args || {} } }, token);
    const x = r.corpo && r.corpo.result; if (!x) return { erro: true, texto: JSON.stringify(r), dados: null, ms: Date.now() - t0 };
    return { erro: !!x.isError, texto: x.content[0].text, dados: x.isError ? null : JSON.parse(x.content[0].text), ms: Date.now() - t0 }; };
  b.gravar = async (nome, args, token) => { const previa = await b.chamar(nome, args, token); if (previa.erro || !previa.dados.conferencia) return { previa, final: null };
    return { previa, final: await b.chamar(nome, Object.assign({}, args, { confirmar: true, conferencia: previa.dados.conferencia }), token) }; };
  const flatDe = () => { const f = { locais: {}, quadras: {}, estudos_arquivo: {}, estudos: {}, aplicacoes: {}, avaliacoes: {}, lancamentos: {}, notas_campo: {}, randomizacoes: {}, itens: {}, equipamentos: {}, tarefas: {}, config: {}, media: {} };
    banco.forEach((d, c) => { const [col, ...i] = c.split('/'); if (f[col] && i.length) f[col][i.join('/')] = FB.decodificar({ mapValue: { fields: d.fields } }); }); return f; };
  b.estado = () => app.AgractaFirebase.buildState(flatDe(), {});
  b.estudo = (cod) => { const st = b.estado(); for (const q of Object.keys(st.data)) { const s = (st.data[q].estudos || []).find((x) => x && (x.codigo === cod || x.id === cod)); if (s) return app.normalizeStudy(clone(s)); } return null; };
  b.mudarEstudo = (cod, fn) => { const st = b.estado(); let s; Object.keys(st.data).forEach((q) => (st.data[q].estudos || []).forEach((x) => { if (x && (x.codigo === cod || x.id === cod)) s = x; })); if (!s) throw new Error('sem ' + cod); fn(s, st);
    const f = app.AgractaFirebase.splitState(st); let n = 0;
    Object.keys(f).forEach((c) => Object.keys(f[c] || {}).forEach((id) => { const novo = JSON.stringify(FB.codificar(enc(f[c][id])).mapValue.fields), v = banco.get(c + '/' + id); if (!v || JSON.stringify(v.fields) !== novo) { por(c + '/' + id, f[c][id]); n++; } }));
    const r = FB.decodificar({ mapValue: { fields: banco.get('').fields } }); por('', Object.assign(r, { rev: r.rev + 1, writeId: 'app' + relog })); return n; };
  b.rev = () => FB.decodificar({ mapValue: { fields: banco.get('').fields } }).rev;
  b.fechar = () => new Promise((r) => { srv.servidor.close(r); srv.servidor.closeAllConnections && srv.servidor.closeAllConnections(); });
  return b;
}
module.exports = { criarBancada, RAIZ };
