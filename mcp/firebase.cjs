/* Agracta MCP — conversa com o Firebase usando a credencial de QUEM PERGUNTOU.
 *
 * O servidor não tem conta própria no banco. Cada leitura vai ao Firestore com o
 * token de login da pessoa, então as regras publicadas (firestore.rules) decidem
 * tudo como no app: membro ativo, janela de horário, conta vinculada ao cadastro.
 *
 * Três serviços do Google, todos pela API REST:
 *   - chaves públicas do login (JWKS), para conferir o token que a página de login
 *     devolve, do mesmo jeito que o ndvi-proxy.py confere;
 *   - securetoken, para trocar o refresh token por um token novo a cada hora;
 *   - Firestore, só GET de documento, listagem e consulta (runQuery). Nenhuma
 *     chamada de escrita existe neste arquivo.
 */
'use strict';
const crypto = require('crypto');

const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const WORKSPACE = 'workspaces/agracta';

class ErroAgracta extends Error {
  constructor(msg, codigo) { super(msg); this.codigo = codigo || 'erro'; }
}

/* Valor do Firestore REST -> valor JavaScript. */
function decodificar(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return !!v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('referenceValue' in v) return v.referenceValue;
  if ('bytesValue' in v) return v.bytesValue;
  if ('geoPointValue' in v) return { latitude: v.geoPointValue.latitude, longitude: v.geoPointValue.longitude };
  if ('arrayValue' in v) return ((v.arrayValue && v.arrayValue.values) || []).map(decodificar);
  if ('mapValue' in v) return campos((v.mapValue && v.mapValue.fields) || {});
  return null;
}
function campos(f) {
  const o = {};
  Object.keys(f || {}).forEach((k) => { o[k] = decodificar(f[k]); });
  return o;
}
/* O app grava listas dentro de listas como {_agractaArray, _agractaItems}
   (firestoreEncode em firebase-sync.js), porque o Firestore não aceita lista
   dentro de lista. Aqui elas voltam a ser listas, como o firestoreDecode faz. */
function desembrulhar(v) {
  if (v && typeof v === 'object' && !Array.isArray(v) && v._agractaArray === true && v._agractaItems) {
    const a = [], n = Number(v._agractaLength) || 0;
    for (let i = 0; i < n; i++) a.push(desembrulhar(v._agractaItems[String(i)]));
    return a;
  }
  if (Array.isArray(v)) return v.map(desembrulhar);
  if (v && typeof v === 'object') {
    const o = {};
    Object.keys(v).forEach((k) => { o[k] = desembrulhar(v[k]); });
    return o;
  }
  return v;
}
function docJs(doc) {
  const o = desembrulhar(campos(doc.fields || {}));
  Object.defineProperty(o, '_nome', { value: String(doc.name || '').split('/').pop(), enumerable: false });
  return o;
}

function hojeSP(agora) {
  return new Date(agora - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

function criarFirebase(op) {
  const fetchFn = op.fetch || globalThis.fetch;
  const agora = op.agora || (() => Date.now());
  const projeto = op.projectId;
  const apiKey = op.apiKey;
  const baseFirestore = op.firestoreBase ||
    ('https://firestore.googleapis.com/v1/projects/' + projeto + '/databases/(default)/documents');
  const teto = op.tetoLeituras || 2000;
  const ttlCache = op.ttlCacheMs == null ? 5 * 60 * 1000 : op.ttlCacheMs;

  /* ---------- token de login ---------- */
  let jwks = null, jwksAte = 0;
  async function chaves() {
    if (op.chavesPublicas) return op.chavesPublicas;
    if (jwks && agora() < jwksAte) return jwks;
    const r = await fetchFn(op.jwksUrl || JWKS_URL);
    if (!r.ok) throw new ErroAgracta('Não consegui ler as chaves do login do Google.', 'login');
    const j = await r.json();
    const idade = /max-age=(\d+)/.exec(r.headers && r.headers.get ? (r.headers.get('cache-control') || '') : '');
    jwks = j.keys || [];
    jwksAte = agora() + Math.min(6 * 3600, idade ? Number(idade[1]) : 3600) * 1000;
    return jwks;
  }
  function b64urlJson(s) { return JSON.parse(Buffer.from(s, 'base64url').toString('utf8')); }

  /* Confere o token de login: assinatura RS256 de uma chave do Google, emissor e
     público deste projeto, prazo válido. Devolve {email, uid, emailVerificado}. */
  async function conferirToken(idToken) {
    const partes = String(idToken || '').split('.');
    if (partes.length !== 3) throw new ErroAgracta('Login inválido.', 'login');
    let cab, dados;
    try { cab = b64urlJson(partes[0]); dados = b64urlJson(partes[1]); } catch (e) { throw new ErroAgracta('Login inválido.', 'login'); }
    if (cab.alg !== 'RS256' || !cab.kid) throw new ErroAgracta('Login inválido.', 'login');
    const jwk = (await chaves()).find((k) => k.kid === cab.kid);
    if (!jwk) throw new ErroAgracta('Login com chave desconhecida.', 'login');
    const chave = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const ok = crypto.verify('RSA-SHA256', Buffer.from(partes[0] + '.' + partes[1]), chave, Buffer.from(partes[2], 'base64url'));
    if (!ok) throw new ErroAgracta('Login com assinatura inválida.', 'login');
    const s = Math.floor(agora() / 1000);
    if (dados.iss !== 'https://securetoken.google.com/' + projeto || dados.aud !== projeto) throw new ErroAgracta('Login de outro projeto.', 'login');
    if (!(dados.exp > s) || !(dados.iat <= s + 300) || !(dados.auth_time <= s + 300)) throw new ErroAgracta('Login vencido.', 'login');
    if (!dados.sub || typeof dados.sub !== 'string') throw new ErroAgracta('Login sem conta.', 'login');
    if (!dados.email) throw new ErroAgracta('Login sem e-mail.', 'login');
    return { email: String(dados.email).toLowerCase(), uid: dados.sub, emailVerificado: dados.email_verified === true };
  }

  /* ---------- token de cada hora ---------- */
  const tokens = new Map(); // uid -> {idToken, ate}
  async function tokenDe(sessao) {
    const t = tokens.get(sessao.uid);
    if (t && agora() < t.ate) return t.idToken;
    const r = await fetchFn('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(apiKey), {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: sessao.rt }).toString()
    });
    if (!r.ok) {
      tokens.delete(sessao.uid);
      throw new ErroAgracta('O login do Agracta venceu ou foi desfeito (por exemplo, troca de senha). Conecte de novo.', 'reconectar');
    }
    const j = await r.json();
    if (String(j.user_id) !== String(sessao.uid)) throw new ErroAgracta('O login renovado é de outra conta.', 'reconectar');
    const ate = agora() + Math.max(60, (Number(j.expires_in) || 3600) - 300) * 1000;
    tokens.set(sessao.uid, { idToken: j.id_token, ate });
    return j.id_token;
  }

  /* ---------- cota de leituras e cópia curta ---------- */
  const contas = new Map(); // email -> {dia, n}
  function gastar(email, n) {
    const dia = hojeSP(agora());
    let c = contas.get(email);
    if (!c || c.dia !== dia) { c = { dia, n: 0 }; contas.set(email, c); }
    if (c.n + n > teto) {
      throw new ErroAgracta('O agente chegou ao teto de ' + teto + ' leituras do banco hoje. ' +
        'O teto existe para não gastar a cota de 50 mil leituras da equipe; volta amanhã.', 'teto');
    }
    c.n += n;
  }
  function antesDeLer(email) { gastar(email, 0); }
  function gastoHoje(email) {
    const c = contas.get(email);
    return c && c.dia === hojeSP(agora()) ? c.n : 0;
  }
  const cache = new Map();
  async function comCache(chave, fn) {
    const c = cache.get(chave);
    if (c && agora() < c.ate) return c.valor;
    const valor = await fn();
    cache.set(chave, { valor, ate: agora() + ttlCache });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return valor;
  }

  /* ---------- Firestore (só leitura) ---------- */
  async function pedir(sessao, url, corpo) {
    antesDeLer(sessao.email);
    const idToken = await tokenDe(sessao);
    const r = await fetchFn(url, {
      method: corpo ? 'POST' : 'GET',
      headers: Object.assign({ authorization: 'Bearer ' + idToken }, corpo ? { 'content-type': 'application/json' } : {}),
      body: corpo ? JSON.stringify(corpo) : undefined
    });
    if (r.status === 404) return null;
    if (r.status === 403 || r.status === 401) {
      throw new ErroAgracta('O banco do Agracta recusou a leitura para esta conta. As regras exigem membro ativo, dentro da janela de horário e com a conta vinculada ao cadastro.', 'recusado');
    }
    if (r.status === 429) throw new ErroAgracta('O banco está limitando leituras agora (cota). Tente mais tarde.', 'cota');
    if (!r.ok) throw new ErroAgracta('O banco respondeu com erro ' + r.status + '.', 'banco');
    return r.json();
  }

  async function lerDoc(sessao, caminho) {
    const j = await pedir(sessao, baseFirestore + '/' + WORKSPACE + '/' + caminho);
    gastar(sessao.email, 1);
    return j ? docJs(j) : null;
  }

  async function listar(sessao, colecao) {
    const out = [];
    let pagina = '';
    for (let i = 0; i < 200; i++) {
      const url = baseFirestore + '/' + WORKSPACE + '/' + colecao + '?pageSize=300' + (pagina ? '&pageToken=' + encodeURIComponent(pagina) : '');
      const j = await pedir(sessao, url);
      const docs = (j && j.documents) || [];
      gastar(sessao.email, Math.max(1, docs.length));
      docs.forEach((d) => out.push(docJs(d)));
      pagina = j && j.nextPageToken;
      if (!pagina) break;
    }
    return out;
  }

  /* where: [[campo, op, valor]] com op EQUAL | IN | GREATER_THAN_OR_EQUAL | LESS_THAN */
  function valorFs(v) {
    if (Array.isArray(v)) return { arrayValue: { values: v.map(valorFs) } };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (typeof v === 'boolean') return { booleanValue: v };
    return { stringValue: String(v) };
  }
  async function consultar(sessao, colecao, where) {
    const filtros = where.map(([campo, op, valor]) => ({ fieldFilter: { field: { fieldPath: campo }, op, value: valorFs(valor) } }));
    const structuredQuery = {
      from: [{ collectionId: colecao }],
      where: filtros.length === 1 ? filtros[0] : { compositeFilter: { op: 'AND', filters: filtros } }
    };
    const j = await pedir(sessao, baseFirestore + '/' + WORKSPACE + ':runQuery', { structuredQuery });
    const docs = (Array.isArray(j) ? j : []).filter((x) => x && x.document).map((x) => docJs(x.document));
    gastar(sessao.email, Math.max(1, docs.length));
    return docs;
  }

  /* O cadastro da própria pessoa. As regras deixam ler mesmo fora do horário,
     e é por ele que o login do agente confere o mesmo que o app confere. */
  async function cadastro(sessao) {
    const j = await pedir(sessao, baseFirestore + '/' + WORKSPACE + '/members/' + encodeURIComponent(sessao.email));
    gastar(sessao.email, 1);
    return j ? docJs(j) : null;
  }

  /* "As regras deixam esta conta usar o Agracta agora?" — a mesma pergunta que o
     app faz: lê a raiz do workspace, que só quem passa em canUseAgracta lê
     (administrador, ou membro ativo dentro da janela com a conta vinculada). */
  async function podeUsar(sessao) {
    try {
      const j = await pedir(sessao, baseFirestore + '/' + WORKSPACE);
      gastar(sessao.email, 1);
      return j !== null;
    } catch (e) {
      if (e && e.codigo === 'recusado') return false;
      throw e;
    }
  }

  return { conferirToken, tokenDe, lerDoc, listar, consultar, cadastro, podeUsar, comCache, gastoHoje, teto };
}

module.exports = { criarFirebase, decodificar, desembrulhar, docJs, ErroAgracta, hojeSP };
