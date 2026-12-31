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
 *   - Firestore: GET de documento, listagem e consulta (runQuery); e, para as
 *     ferramentas de escrita (mcp/escrita.cjs), uma transação igual à do app:
 *     documento + registro em historico + raiz com a revisão seguinte, tudo num
 *     commit só, com precondição de que nada mudou desde a leitura.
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
  Object.defineProperty(o, '_atualizado', { value: doc.updateTime || '', enumerable: false });
  return o;
}

/* Valor JavaScript -> valor do Firestore REST. Mesmo tipo que o SDK do app usa:
   número inteiro vai como integerValue, o resto como doubleValue. */
function codificar(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    if (!isFinite(v)) return { nullValue: null };
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(codificar) } };
  if (typeof v === 'object') return { mapValue: { fields: camposFs(v) } };
  return { stringValue: String(v) };
}
function camposFs(o) {
  const f = {};
  Object.keys(o || {}).forEach((k) => { if (o[k] !== undefined) f[k] = codificar(o[k]); });
  return f;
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
  /* Por permissão (hash do refresh token), não por conta: com a chave por uid, a
   permissão antiga, desfeita pela troca de senha, usava o token da conexão nova. */
  const tokens = new Map(); // sha256(rt) -> {idToken, ate}
  const chaveTok = (sessao) => crypto.createHash('sha256').update(String(sessao.rt || '')).digest('hex');
  async function tokenDe(sessao) {
    const t = tokens.get(chaveTok(sessao));
    if (t && agora() < t.ate) return t.idToken;
    let r;
    try {
      r = await fetchFn('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(apiKey), {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: sessao.rt }).toString()
      });
    } catch (e) {
      throw new ErroAgracta('O login do Google não respondeu agora (rede). Tente de novo em instantes; não precisa reconectar.', 'rede');
    }
    /* Falha passageira do Google (5xx, 429) não é login vencido: mandar
       reconectar à toa (testadores, 26/12). */
    if (r.status >= 500 || r.status === 429) {
      throw new ErroAgracta('O login do Google não respondeu agora (' + r.status + '). Tente de novo em instantes; não precisa reconectar.', 'rede');
    }
    if (!r.ok) {
      tokens.delete(chaveTok(sessao));
      throw new ErroAgracta('O login do Agracta venceu ou foi desfeito (por exemplo, troca de senha). Conecte de novo.', 'reconectar');
    }
    const j = await r.json();
    if (String(j.user_id) !== String(sessao.uid)) throw new ErroAgracta('O login renovado é de outra conta.', 'reconectar');
    const ate = agora() + Math.max(60, (Number(j.expires_in) || 3600) - 300) * 1000;
    tokens.set(chaveTok(sessao), { idToken: j.id_token, ate });
    return j.id_token;
  }

  /* ---------- cota de leituras e cópia curta ---------- */
  const contas = new Map(); // email -> {dia, n}
  function gastar(email, n) {
    const dia = hojeSP(agora());
    let c = contas.get(email);
    if (!c || c.dia !== dia) { c = { dia, n: 0 }; contas.set(email, c); }
    /* A leitura já foi feita (e cobrada pelo Google): entra na conta mesmo que
       passe do teto. Antes, a que passava não contava, e a seguinte lia de novo
       sem parar (testadores, 26/12: teto 500, 4.143 lidas). */
    c.n += n;
    if (c.n > teto) throw erroTeto();
  }
  function erroTeto() {
    return new ErroAgracta('O agente chegou ao teto de ' + teto + ' leituras do banco hoje. ' +
      'O teto existe para não gastar a cota de 50 mil leituras da equipe; volta amanhã.', 'teto');
  }
  function antesDeLer(email) {
    const c = contas.get(email);
    if (c && c.dia === hojeSP(agora()) && c.n >= teto) throw erroTeto();
  }
  function gastoHoje(email) {
    const c = contas.get(email);
    return c && c.dia === hojeSP(agora()) ? c.n : 0;
  }
  const cache = new Map();
  /* A cópia curta valia 5 min às cegas: o app gravava a leitura B e o agente
     ainda dizia "falta B" (rodada de 22/12). Passados 15 s, uma leitura da raiz
     confere a revisão; se o banco mudou, lê de novo. */
  async function revRaiz(sessao) {
    try {
      const j = await pedir(sessao, baseFirestore + '/' + WORKSPACE);
      gastar(sessao.email, 1);
      const r = j ? desembrulhar(campos(j.fields || {})) : null;
      return r && r.rev != null ? Number(r.rev) : null;
    } catch (e) { return null; }
  }
  async function comCache(chave, fn, sessao, fresco) {
    /* A cópia curta é da conta, não da permissão: antes de servir, a permissão
       desta chamada precisa estar válida (a antiga, desfeita, lia a cópia). */
    if (sessao) await tokenDe(sessao);
    const c = cache.get(chave);
    if (c && agora() < c.ate) {
      /* fresco: confere a revisão sempre (antes de gravar um estudo novo, o
         código repetido criado há menos de 15 s passava). */
      if (!sessao || (!fresco && agora() - c.em < 15000)) return c.valor;
      const atual = await revRaiz(sessao);
      if (atual != null && atual === c.rev) { c.em = agora(); return c.valor; }
    }
    const rev = sessao ? await revRaiz(sessao) : null;
    const valor = await fn();
    cache.set(chave, { valor, ate: agora() + ttlCache, em: agora(), rev });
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

  /* ---------- gravação (só pelas ferramentas de escrita) ----------
     Igual ao writeReconciled do app (firebase-sync.js), pela API REST:
       1. lê a raiz (rev, writeId, updateTime), sem abrir transação;
       2. `preparar(raiz)` devolve os documentos novos e os registros da trilha;
       3. um commit só grava cada documento (com precondição: o mesmo updateTime
          da leitura, ou "não existe" para documento novo), o registro em
          historico/{rev~coleção~id} e a raiz com rev+1 e writeId novo, esta
          com precondição no updateTime lido.
     As regras do banco (atomicWorkspaceCommit, comTrilha) conferem o mesmo que
     conferem no app. Se outro aparelho gravou no meio, o commit é recusado e
     nada muda: quem chamou relê e mostra de novo. */
  const nomeBase = 'projects/' + projeto + '/databases/(default)/documents/' + WORKSPACE;
  async function pedirGravacao(sessao, url, corpo) {
    const idToken = await tokenDe(sessao);
    let r;
    try {
      r = await fetchFn(url, {
        method: corpo ? 'POST' : 'GET',
        headers: Object.assign({ authorization: 'Bearer ' + idToken }, corpo ? { 'content-type': 'application/json' } : {}),
        body: corpo ? JSON.stringify(corpo) : undefined
      });
    } catch (e) {
      /* Rede caiu: no commit, a gravação pode ter entrado. "Erro interno" dava a
         entender que não (testadores, 26/12). */
      if (/commit$/.test(String(url))) {
        throw new ErroAgracta('O banco não respondeu na gravação: ela pode ter entrado. Leia o registro de novo antes de repetir; repetir a mesma confirmação não grava duas vezes.', 'incerto');
      }
      throw new ErroAgracta('O banco não respondeu (rede). Nada foi gravado; tente de novo.', 'rede');
    }
    if (r.ok) return r.json();
    let txt = '';
    try { txt = JSON.stringify(await r.json()); } catch (e) { /* sem corpo */ }
    /* O motivo do banco vai ao log (sem token): a recusa de 22/12 não deixou
       rastro de qual etapa nem de qual regra. */
    const etapa = String(url).split(':').pop();
    let motivo = '';
    try { const j = JSON.parse(txt); motivo = String((j.error && (j.error.status + ' ' + j.error.message)) || (Array.isArray(j) && j[0] && j[0].error && j[0].error.message) || '').slice(0, 400); } catch (e) { motivo = txt.slice(0, 400); }
    console.error(JSON.stringify({ gravacao: 'recusada', etapa, status: r.status, conta: sessao.email, motivo }));
    if (r.status === 409 || /ABORTED|FAILED_PRECONDITION|ALREADY_EXISTS/.test(txt)) {
      throw new ErroAgracta('O registro mudou no banco enquanto o agente preparava a gravação (app aberto em outro aparelho?). Nada foi gravado; leia de novo.', 'conflito');
    }
    if (r.status === 403 || r.status === 401) {
      throw new ErroAgracta('O banco do Agracta recusou a gravação (' + etapa + ', ' + r.status + (r.status === 401 ? ': login vencido; reconecte o conector' : ': regras do banco') + '). Nada foi gravado.', 'recusado');
    }
    if (r.status === 429) throw new ErroAgracta('O banco está limitando gravações agora (cota). Tente mais tarde.', 'cota');
    throw new ErroAgracta('O banco respondeu com erro ' + r.status + ' na gravação.', 'banco');
  }
  async function lerRaiz(sessao) {
    let raiz = {}, raizAtualizada = null;
    const lido = await pedirGravacao(sessao, baseFirestore + ':batchGet', { documents: [nomeBase] });
    const achado = (Array.isArray(lido) ? lido : []).find((x) => x && x.found);
    if (achado) { raiz = desembrulhar(campos(achado.found.fields || {})); raizAtualizada = achado.found.updateTime || null; }
    gastar(sessao.email, 1);
    return { rev: Number(raiz.rev) || 0, atualizado: raizAtualizada };
  }
  async function gravar(sessao, preparar, raizJaLida) {
    /* Igual ao runTransaction do SDK web do app: lê a raiz sem abrir transação e
       grava tudo num commit só, com precondição no updateTime da raiz. Em
       produção o beginTransaction da API REST é recusado (403) para o login da
       pessoa, mesmo com as leituras liberadas (22/12); o SDK do app nunca o usa.
       Se outro aparelho gravou depois da leitura, a raiz mudou e o commit é
       recusado inteiro. */
    const r0 = (raizJaLida && typeof raizJaLida === 'object' && raizJaLida.rev != null)
      ? { rev: Number(raizJaLida.rev) || 0, atualizado: raizJaLida.atualizado || null }
      : await lerRaiz(sessao);
    const raizAtualizada = r0.atualizado;
    const rev = r0.rev + 1;
    const writeId = agora().toString(36) + '-' + crypto.randomBytes(6).toString('hex');
    const plano = await preparar({ rev, revAnterior: r0.rev });
    const writes = [];
    const docWriteIdx = [];
    plano.docs.forEach((d) => {
      docWriteIdx.push({ d, wi: writes.length });
      const w = { update: { name: nomeBase + '/' + d.colecao + '/' + d.id, fields: camposFs(d.dados) } };
      w.currentDocument = d.atualizado ? { updateTime: d.atualizado } : { exists: false };
      writes.push(w);
      const h = { rev, colecao: d.colecao, docId: d.id, acao: d.atualizado ? 'alterar' : 'criar', anterior: d.anterior == null ? null : d.anterior,
        por: sessao.email, porNome: String(plano.porNome || '').slice(0, 120) };
      if (d.grande) { h.grande = true; h.anterior = null; }
      writes.push({ update: { name: nomeBase + '/historico/' + rev + '~' + d.colecao + '~' + d.id, fields: camposFs(h) },
        currentDocument: { exists: false }, updateTransforms: [{ fieldPath: 'em', setToServerValue: 'REQUEST_TIME' }] });
    });
    const meta = { rev, writeId, syncProtocol: 3, updatedBy: sessao.email, updatedByName: String(plano.porNome || ''),
      appVersion: String(plano.appVersion || ''), schema: 2 };
    writes.push({ update: { name: nomeBase, fields: camposFs(meta) }, updateMask: { fieldPaths: Object.keys(meta) },
      currentDocument: raizAtualizada ? { updateTime: raizAtualizada } : { exists: false },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }] });
    let resCommit;
    try {
      resCommit = await pedirGravacao(sessao, baseFirestore + ':commit', { writes });
    } catch (e) {
      /* As regras podem recusar antes da precondição quando outro aparelho já
         passou a raiz para a revisão seguinte. Se a raiz mudou, é conflito. */
      if (e && e.codigo === 'recusado') {
        let agoraRaiz = null;
        try {
          const re = await pedirGravacao(sessao, baseFirestore + ':batchGet', { documents: [nomeBase] });
          const f = (Array.isArray(re) ? re : []).find((x) => x && x.found);
          agoraRaiz = f ? (f.found.updateTime || null) : null;
        } catch (e2) { throw e; }
        if (agoraRaiz !== raizAtualizada) {
          throw new ErroAgracta('O registro mudou no banco enquanto o agente preparava a gravação (app aberto em outro aparelho?). Nada foi gravado; leia de novo.', 'conflito');
        }
      }
      throw e;
    }
    const commitTime = (resCommit && resCommit.commitTime) || '';
    const tempos = {};
    docWriteIdx.forEach(({ d, wi }) => {
      const wr = resCommit && Array.isArray(resCommit.writeResults) ? resCommit.writeResults[wi] : null;
      tempos[d.colecao + '/' + d.id] = (wr && wr.updateTime) || commitTime;
    });
    /* Atualiza só o que mudou no cache da conta, mantendo cadastro|<email>
       e reaproveitando quadras/locais/estudos não tocados no acervo. */
    const email = sessao.email;
    const tocouItens = plano.docs.some((d) => d.colecao === 'itens');
    const invalidaAcervo = plano.docs.some((d) => d.colecao === 'quadras' || d.colecao === 'locais' || (d.colecao === 'estudos' && !d.atualizado));
    Array.from(cache.keys()).forEach((k) => {
      if (k === 'cadastro|' + email) return;
      if (k === 'acervo|' + email) return;
      if (k === 'estoque|' + email && !tocouItens) return;
      if (k.indexOf('|' + email) >= 0) cache.delete(k);
    });
    const chAcervo = 'acervo|' + email;
    if (invalidaAcervo) {
      cache.delete(chAcervo);
    } else if (cache.has(chAcervo)) {
      const cAc = cache.get(chAcervo);
      const ests = cAc && cAc.valor && Array.isArray(cAc.valor.estudos) ? cAc.valor.estudos : null;
      if (ests && Number(cAc.rev) === r0.rev) {
        plano.docs.forEach((d) => {
          if (d.colecao !== 'estudos') return;
          const idx = ests.findIndex((x) => x && x._nome === d.id);
          if (idx < 0) return;
          const novo = desembrulhar(d.dados);
          Object.defineProperty(novo, '_nome', { value: d.id, enumerable: false });
          Object.defineProperty(novo, '_atualizado', { value: tempos['estudos/' + d.id] || commitTime, enumerable: false });
          ests[idx] = novo;
        });
        cAc.rev = rev;
        cAc.em = agora();
      } else {
        cache.delete(chAcervo);
      }
    }
    return { rev, writeId, documentos: plano.docs.length, commitTime, tempos };
  }

  return { conferirToken, tokenDe, lerDoc, listar, consultar, cadastro, podeUsar, comCache, gastoHoje, teto, lerRaiz, gravar };
}

module.exports = { criarFirebase, decodificar, desembrulhar, docJs, ErroAgracta, hojeSP, codificar };
