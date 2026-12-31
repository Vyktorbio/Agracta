'use strict';
/* Regressão permanente de segurança (Onda 1 / PR 2):
   - P0-07 (BP-01): EventosCore RBAC, rubrica, legado e papel vazio
   - XSS: MQ-01, MQ-02, MQ-03, CR-05, GF-02, ES-03, BP-08, MC-04
   - AG-07 / SY-02: __isms restrito a admin no cliente, sync e firestore.rules
   - SY-08 / SY-09: P2P offline não envenena rev/remoteFlat nem traz campos privilegiados
   - MC-01 / MC-02 / MC-03: cache acervo, persistência OAuth e rotação/revogação de refresh_token
   - P0-08 / SY-01..SY-06: invariantes estruturais de firestore.rules */

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const ler = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let ok = 0;
let falhas = 0;
const testes = [];
function caso(nome, fn) { testes.push({ nome, fn }); }

/* ---------------- P0-07 (BP-01): EventosCore ---------------- */
const EventosCore = require(path.join(ROOT, 'vendor/eventos-core.js'));

caso('BP-01: criar() e anexar() bloqueiam ctx.legado', () => {
  const dados = { entidade: { tipo: 'estudo', id: 'E1' }, rubrica: 'sha256:abc' };
  const ctxLeg = { autor: { email: 'dir@ex.com', nome: 'Dir', papel: 'diretor' }, organizacao: 'Lab', em: '2026-12-30T10:00:00Z', legado: true };
  assert.throws(() => EventosCore.criar('estudo.finalizado', dados, ctxLeg), /legado/i);
  assert.throws(() => EventosCore.anexar([], 'estudo.finalizado', dados, ctxLeg), /legado/i);
});

caso('BP-01: rubrica inválida ou só espaços é recusada', () => {
  const ctx = { autor: { email: 'dir@ex.com', nome: 'Dir', papel: 'diretor' }, organizacao: 'Lab', em: '2026-12-30T10:00:00Z' };
  assert.throws(() => EventosCore.criar('estudo.finalizado', { entidade: { tipo: 'estudo', id: 'E1' }, rubrica: '   ' }, ctx), /rubrica/i);
  const evOk = EventosCore.criar('estudo.finalizado', { entidade: { tipo: 'estudo', id: 'E1' }, rubrica: 'sha256:abc' }, ctx).evento;
  assert.equal(EventosCore.validar(evOk).erros.length, 0);
  const vBlank = EventosCore.validar(Object.assign({}, evOk, { rubrica: '   ' }));
  assert.ok(vBlank.erros.some((x) => /rubrica/i.test(x)), 'rubrica em branco deveria gerar erro');
  const vNull = EventosCore.validar(Object.assign({}, evOk, { rubrica: null }));
  assert.ok(vNull.erros.some((x) => /rubrica/i.test(x)), 'rubrica nula deveria gerar erro');
});

caso('BP-01: autor.papel string vazia é erro, null mantém compatibilidade com aviso', () => {
  const dados = { entidade: { tipo: 'estudo', id: 'E1' }, rubrica: 'sha256:abc' };
  assert.throws(() => EventosCore.criar('estudo.finalizado', dados, { autor: { email: 'd@ex.com', nome: 'D', papel: '' }, organizacao: 'Lab', em: '2026-12-30T10:00:00Z' }), /vazio/i);
  const evNull = EventosCore.criar('estudo.finalizado', dados, { autor: { email: 'd@ex.com', nome: 'D', papel: null }, organizacao: 'Lab', em: '2026-12-30T10:00:00Z' }).evento;
  const vNull = EventosCore.validar(evNull);
  assert.equal(vNull.erros.length, 0, 'papel null (legado/offline) mantém aviso');
  assert.ok(vNull.avisos.length > 0, 'deve emitir aviso quando papel é null');
});

caso('BP-01: legado só é aceito em tipos legados e ainda checa papel não-vazio', () => {
  const reg = EventosCore.deTrilhaLegada([{ action: 'Finalização do Estudo', ts: 1000, user: 'T', por: 't@ex.com' }], { estudo: 'E1', organizacao: 'Lab' });
  assert.ok(reg.length >= 1, 'deTrilhaLegada deveria produzir evento');
  const evTec = Object.assign({}, reg[0], { autor: { email: 't@ex.com', nome: 'T', papel: 'tecnico' } });
  const v = EventosCore.validar(evTec);
  assert.ok(v.erros.some((x) => /papel/i.test(x)), 'legado com papel tecnico em estudo.finalizado deve falhar');
  const evForjado = Object.assign({}, reg[0], { tipo: 'protocolo.emendado', legado: true });
  assert.ok(EventosCore.validar(evForjado).erros.some((x) => /legado/i.test(x)), 'legado em tipo não-legado deve falhar');
});

caso('BP-01: politica.minimo e papelExigido menor que o mínimo', () => {
  const dados = { entidade: { tipo: 'estudo', id: 'E1' }, rubrica: 'sha256:abc' };
  const ctx = { autor: { email: 'sup@ex.com', nome: 'Sup', papel: 'supervisor' }, organizacao: 'Lab', em: '2026-12-30T10:00:00Z', papelExigido: 'supervisor' };
  const ev = EventosCore.criar('estudo.finalizado', dados, ctx).evento;
  const v = EventosCore.validar(ev, { politica: { minimo: { finalizar: 'diretor' } } });
  assert.ok(v.erros.some((x) => /pol[ií]tica/i.test(x)), 'politica.minimo deve prevalecer sobre papelExigido');
  const reg = EventosCore.anexar([], 'estudo.finalizado', dados, ctx).registro;
  const ver = EventosCore.verificar(reg, { politica: { minimo: { finalizar: 'diretor' } } });
  assert.equal(ver.ok, false, 'verificar() deve repassar opts para validar()');
});

/* ---------------- XSS ---------------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

caso('MQ-01/MQ-02: ndvi-gps.js escapa nomes de quadra, datas e rótulos', () => {
  const src = ler('modulos/ndvi-gps.js');
  assert.ok(/esc\(l\)/.test(src), 'row() deve escapar rótulo');
  assert.ok(/esc\(qRot\)/.test(src), 'quadra deve ser escapada');
  assert.ok(/esc\(d\.date\|\|ndviDate\)|esc\(d\.date \|\| ndviDate\)/.test(src), 'data no popup deve ser escapada');
  assert.ok(/esc\(last\.date\)/.test(src) && /esc\(arr\[0\]\.date\)/.test(src) && /esc\(arr\[arr\.length\s*-\s*1\]\.date\)/.test(src), 'datas na série devem ser escapadas');
});

caso('MQ-03: locais-tela.js escapa value do option id', () => {
  const src = ler('modulos/locais-tela.js');
  assert.ok(/value="\+esc\(id\)\+|value="\'\+esc\(id\)\+\'"/.test(src), 'value do option deve usar esc(id)');
  assert.ok(!/value="\+id\+"|value="\'\+id\+\'"/.test(src), 'não deve interpolar id cru em value=');
});

caso('CR-05: croqui.html sanitiza cores com corSegura() e escapa fill', () => {
  const src = ler('croqui.html');
  assert.ok(/function corSegura\(/.test(src), 'deve definir corSegura');
  const m = src.match(/function corSegura\([\s\S]*?\n  \}/);
  assert.ok(m, 'corpo de corSegura encontrado');
  const corSegura = vm.runInNewContext('(' + m[0] + ')');
  assert.equal(corSegura('#ff00aa'), '#ff00aa');
  assert.equal(corSegura('rgb(10, 20, 30)'), 'rgb(10, 20, 30)');
  assert.equal(corSegura('none'), 'none');
  assert.equal(corSegura('red" onload="alert(1)', '#c9ccc6'), '#c9ccc6');
  assert.equal(corSegura('javascript:alert(1)', '#c9ccc6'), '#c9ccc6');
  assert.ok(/const f = corSegura\(preenche\(q\), "none"\)/.test(src), 'polígono deve passar por corSegura');
  assert.ok(/fill="\$\{esc\(corSegura\(tr\.cor\)\)\}"/.test(src), 'legenda de tratamento deve usar esc(corSegura)');
  assert.ok(/fill="\$\{esc\(corSegura\(u\.cor\)\)\}"/.test(src), 'legenda de solo deve usar esc(corSegura)');
});

caso('GF-02: clima.js escapa unit, valores e estado atual', () => {
  const src = ler('modulos/clima.js');
  assert.ok(/esc\(unit\)/.test(src), 'card() deve escapar unit');
  assert.ok(/isFinite\(v\)/.test(src) && /return esc\(v\)/.test(src), '_cval() deve validar finito e escapar');
  assert.ok(/esc\(atual\)/.test(src), 'atual deve ser escapado');
});

caso('ES-03: estatistica/app.js escapa chip(t, c)', () => {
  const src = ler('estatistica/app.js');
  assert.ok(/function chip\(t,\s*c="chip-info"\)\s*\{\s*return `<span class="chip \$\{esc\(c\)\}">\$\{esc\(t\)\}<\/span>`;\s*\}/.test(src),
    'chip() deve escapar classe e texto');
  assert.ok(!/chip\(esc\(/.test(src), 'não deve escapar duas vezes os call sites de chip()');
});

caso('BP-08: integracoes.js escapa cls, rotulo e data-aba em seg()', () => {
  const src = ler('integracoes.js');
  assert.ok(/e\(cls\)/.test(src) && /e\(rotulo\)/.test(src) && /e\(a\[0\]\)/.test(src),
    'seg() deve escapar cls, rotulo e data-aba');
});

caso('MC-04: servidor MCP escapa Host, valida regex e envia CSP default-src none', async () => {
  const { criarServidor } = require(path.join(ROOT, 'mcp/servidor.cjs'));
  const srvObj = criarServidor({
    env: { MCP_SEGREDO: 's'.repeat(40), MCP_CONTAS: 'a@ex.com', MCP_ESTADO_ARQUIVO: path.join(os.tmpdir(), 'agracta-mc04-' + process.pid + '.json') }
  });
  await new Promise((r) => srvObj.servidor.listen(0, '127.0.0.1', r));
  try {
    const porta = srvObj.servidor.address().port;
    const res = await new Promise((resolve, reject) => {
      const req = http.request({
        hostname: '127.0.0.1', port: porta, path: '/', method: 'GET',
        headers: { Host: '<script>alert(1)</script>' }
      }, (r) => {
        let body = '';
        r.on('data', (d) => { body += d; });
        r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, body }));
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(res.status, 200);
    assert.ok(!res.body.includes('<script>'), 'não pode refletir <script> do Host');
    assert.ok(res.headers['content-security-policy'] === "default-src 'none'", 'deve enviar CSP default-src none');
  } finally {
    await new Promise((r) => srvObj.servidor.close(r));
  }
});

/* ---------------- AG-07 / SY-02 / SY-08 / SY-09 ---------------- */
caso('AG-07: admin-conformidade.js exige isAdmin() em openComplianceISMS e saveISMS', () => {
  const src = ler('modulos/admin-conformidade.js');
  const mOpen = src.match(/function openComplianceISMS\([\s\S]*?\n\}/);
  const mSave = src.match(/function saveISMS\([\s\S]*?\n\}/);
  assert.ok(mOpen && /isAdmin\(\)/.test(mOpen[0]), 'openComplianceISMS deve checar isAdmin()');
  assert.ok(mSave && /isAdmin\(\)/.test(mSave[0]), 'saveISMS deve checar isAdmin()');
});

caso('SY-02: sync-mescla.js remove __isms de deletedQuadras e firebase-sync.js isola X19pc21z', () => {
  const mescla = ler('modulos/sync-mescla.js');
  assert.ok(/if\(delQ\.__isms\)\s*delete delQ\.__isms;/.test(mescla), 'cloudMerge deve remover __isms de delQ');
  const sync = ler('firebase-sync.js');
  assert.ok(/if\(qid==='__isms'\)/.test(sync), 'splitState deve isolar __isms');
  assert.ok(/if\(r&&r\.id==='__isms'\)/.test(sync), 'buildState deve reconstruir __isms');
  assert.ok(/delete st\._deletedQuadras\.__isms;/.test(sync), 'buildState deve ignorar lápide __isms');
  assert.ok(/if\(m\.colecao==='quadras'&&m\.docId==='X19pc21z'\)par\.trilha=true;/.test(sync), 'queueOps deve marcar trilha para X19pc21z');
  assert.ok(/!isFirebaseAdminEmail\(FB\.user&&FB\.user\.email\)/.test(sync) && /qEnv\['X19pc21z'\]/.test(sync), 'writeReconciled deve preservar X19pc21z para não-admins');
});

caso('SY-08/SY-09: receiveRemoteP2PBundle não avança rev/remoteFlat e _p2pSemPapel filtra campos privilegiados', async () => {
  const fonte = ler('firebase-sync.js');
  const extrair = (marcador) => {
    const i = fonte.indexOf(marcador);
    const j = fonte.indexOf('{', i);
    let d = 0, k = j;
    for (; ; k++) { if (fonte[k] === '{') d++; else if (fonte[k] === '}' && !--d) break; }
    return fonte.slice(j, k + 1);
  };
  const corpoRecv = extrair('receiveRemoteP2PBundle:function');
  const mCampos = fonte.match(/var _P2P_CAMPOS_ESTUDO=\[[^\]]+\];/);
  const mSem = fonte.match(/function _p2pSemPapel\(remote,current\)\{[\s\S]*?\n  \}/);
  assert.ok(mCampos && mSem, 'helpers P2P encontrados');
  const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const atual = {
    rev: 5,
    data: {
      __config: { restoreGeneration: 3, allowedUsers: ['admin@ex.com'], nomesPorEmail: { 'a@ex.com': 'Ana' }, nomesPorEmailTS: { 'a@ex.com': 1 }, delUsers: {}, adminPasswordHash: 'h', adminPasswordSalt: 's' },
      __isms: { escopo: 'real' },
      Q1: { _deletedStudies: { S9: 1 }, estudos: [{ id: 'S1', audit: [{ action: 'Real' }], auditLog: [{ a: 1 }] }] }
    },
    _deletedQuadras: { Q8: 1 },
    _deletedLocais: { L8: 1 },
    _deletedItens: { I8: 1 },
    _deletedEquipamentos: { EQ8: 1 },
    _deletedRandomizacoes: { R8: 1 }
  };
  const remoto = {
    rev: 99999,
    data: {
      __config: { restoreGeneration: 999, allowedUsers: ['atacante@ex.com'], nomesPorEmail: { 'a@ex.com': 'Falso' }, nomesPorEmailTS: { 'a@ex.com': 999 }, delUsers: { 'a@ex.com': 999 }, adminPasswordHash: 'bad', adminPasswordSalt: 'bad' },
      __isms: { escopo: 'falso' },
      Q1: { _deletedStudies: { S1: 999 }, estudos: [{ id: 'S1', audit: [{ action: 'Forjada' }], auditLog: [{ a: 999 }], finalizacao: { em: 'x' } }] }
    },
    _deletedQuadras: { Q1: 999 },
    _deletedLocais: { L1: 999 },
    _deletedItens: { I1: 999 },
    _deletedEquipamentos: { EQ1: 999 },
    _deletedRandomizacoes: { R1: 999 }
  };
  const FB = { user: { uid: 'u' }, lastRev: 5, lastSeenWrite: 'w5', remoteFlat: { sentinel: true }, pushing: false };
  const ctx = {
    CFG: { projectId: 'p' }, FB, COLLECTIONS: ['estudos'], _p2pSeenSeq: {}, clone,
    buildState: () => clone(remoto), stateForCommit: () => clone(atual), localState: () => clone(atual),
    splitState: () => ({ estudos: {} }), sameWritable: () => false,
    cloudMerge: (_a, b) => b, _ordemEstavel: (a) => a,
    setUnsavedChanges() {}, cloudApply(m) { ctx._applied = m; },
    checkpointPut: () => Promise.resolve(), checkpointFalhou() {},
    salvarCacheRemoto() { ctx._savedCache = true; }, commitState: () => Promise.resolve(),
    cloudBadge() {}, Promise, Number, String, Object, Array, Date, isFinite,
    window: { _unsavedChanges: false, _cloudRev: 5 }
  };
  vm.createContext(ctx);
  vm.runInContext(mCampos[0] + '\n' + mSem[0], ctx);
  const recv = vm.runInContext('(function(bundle)' + corpoRecv + ')', ctx);
  const res1 = await recv({ projectId: 'p', rev: 99999, writeId: 'wid-atk', local: false, flat: { estudos: {} } });
  assert.equal(res1, true);
  assert.equal(FB.lastRev, 5, 'P2P offline não deve avançar FB.lastRev');
  assert.equal(FB.lastSeenWrite, 'w5', 'P2P offline não deve avançar FB.lastSeenWrite');
  assert.equal(ctx.window._cloudRev, 5, 'P2P offline não deve avançar _cloudRev');
  assert.deepEqual(FB.remoteFlat, { sentinel: true }, 'P2P offline não deve sobrescrever remoteFlat');
  assert.equal(ctx._applied.rev, 5, 'merged.rev deve permanecer 5');
  assert.equal(ctx._applied.data.__isms.escopo, 'real', '__isms não pode vir do P2P');
  assert.deepEqual(ctx._applied.data.__config.allowedUsers, ['admin@ex.com']);
  assert.deepEqual(ctx._applied.data.__config.nomesPorEmail, { 'a@ex.com': 'Ana' });
  assert.equal(ctx._applied.data.__config.restoreGeneration, 3);
  assert.deepEqual(ctx._applied._deletedItens, { I8: 1 });
  assert.deepEqual(ctx._applied._deletedEquipamentos, { EQ8: 1 });
  assert.deepEqual(ctx._applied._deletedRandomizacoes, { R8: 1 });
  assert.deepEqual(ctx._applied._deletedLocais, { L8: 1 });
  assert.deepEqual(ctx._applied.data.Q1.estudos[0].audit, [{ action: 'Real' }]);
  assert.equal(ctx._applied.data.Q1.estudos[0].finalizacao, undefined);
  // Deduplicação de writeId offline
  const res2 = await recv({ projectId: 'p', rev: 99999, writeId: 'wid-atk', local: false, flat: { estudos: {} } });
  assert.equal(res2, false, 'mesmo writeId offline deve ser deduplicado');
});

/* ---------------- MC-01, MC-02, MC-03 ---------------- */
caso('MC-01: gravar() não envenena cache acervo quando cAc.rev !== r0.rev', async () => {
  const { criarFirebase } = require(path.join(ROOT, 'mcp/firebase.cjs'));
  let revServidor = 2;
  const fetchMock = async (url, opt) => {
    const u = String(url);
    const metodo = (opt && opt.method) || 'GET';
    const body = opt && opt.body ? (u.includes('securetoken') ? {} : JSON.parse(opt.body)) : {};
    if (u.includes('securetoken')) return { ok: true, status: 200, json: async () => ({ id_token: 'tok', user_id: 'u1', expires_in: '3600' }), text: async () => '' };
    if (metodo === 'GET' && u.endsWith('/workspaces/agracta')) {
      return { ok: true, status: 200, json: async () => ({ fields: { rev: { integerValue: String(revServidor) } } }), text: async () => '' };
    }
    if (u.includes(':batchGet')) {
      const docName = body.documents && body.documents[0] || '';
      if (docName.endsWith('/workspaces/agracta')) {
        return { ok: true, status: 200, json: async () => [{ found: { name: docName, fields: { rev: { integerValue: String(revServidor) } }, updateTime: 't' + revServidor } }] };
      }
      return { ok: true, status: 200, json: async () => [{ missing: docName }] };
    }
    if (u.includes(':commit')) {
      revServidor++;
      return { ok: true, status: 200, json: async () => ({ commitTime: 't' + revServidor, writeResults: (body.writes || []).map(() => ({ updateTime: 't' + revServidor })) }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const fb = criarFirebase({ projectId: 'p', apiKey: 'k', fetch: fetchMock });
  const sessao = { email: 'a@ex.com', uid: 'u1', rt: 'rt-1' };
  const ac = await fb.comCache('acervo|' + sessao.email, async () => ({ estudos: [{ _nome: 'E1', data: { codigo: 'ANTIGO' } }] }), sessao);
  assert.equal(ac.estudos[0].data.codigo, 'ANTIGO');
  // Avança rev no servidor sem atualizar o cache local (cache ficou em rev=2, servidor foi para rev=5)
  revServidor = 5;
  await fb.gravar(sessao, async () => ({
    porNome: 'A', appVersion: '1',
    docs: [{ colecao: 'estudos', id: 'E1', atualizado: 't5', anterior: {}, dados: { id: 'E1', data: { codigo: 'NOVO' } } }]
  }));
  let leuDeNovo = false;
  const ac2 = await fb.comCache('acervo|' + sessao.email, async () => {
    leuDeNovo = true;
    return { estudos: [{ _nome: 'E1', data: { codigo: 'RECARREGADO' } }] };
  }, sessao);
  assert.equal(leuDeNovo, true, 'cache obsoleto deve ter sido descartado após gravar()');
  assert.equal(ac2.estudos[0].data.codigo, 'RECARREGADO');
});

caso('MC-02/MC-03: persistência de códigos, rotação de refresh_token, detecção de reuso e revogação', async () => {
  const { criarOAuth } = require(path.join(ROOT, 'mcp/oauth.cjs'));
  const arq = path.join(os.tmpdir(), 'agracta-oauth-reg-' + process.pid + '-' + Date.now() + '.json');
  try {
    const fbStub = {
      conferirToken: async () => ({ email: 'a@ex.com', uid: 'u1' }),
      cadastro: async () => ({ active: true, uid: 'u1' }),
      podeUsar: async () => true
    };
    const segredo = 'k'.repeat(40);
    const criar = () => criarOAuth({ segredo, contas: () => 'a@ex.com', escrita: () => 'a@ex.com', fb: fbStub, arquivoEstado: arq });
    const o1 = criar();
    const reg = o1.registrar({ client_name: 'Ag', redirect_uris: ['https://agente.ex/cb'] }).json;
    const ver = 'v'.repeat(50);
    const cc = crypto.createHash('sha256').update(ver).digest('base64url');
    const ini = o1.iniciar({ client_id: reg.client_id, redirect_uri: reg.redirect_uris[0], response_type: 'code', code_challenge: cc, code_challenge_method: 'S256', scope: 'agracta.leitura agracta.escrita' });
    const conc = await o1.concluir({ pedido: ini.pedido, idToken: 'id', refreshToken: 'rt-fb' });
    const code = new URL(conc.redirecionar).searchParams.get('code');

    const t1 = o1.token({ grant_type: 'authorization_code', code, redirect_uri: reg.redirect_uris[0], code_verifier: ver, client_id: reg.client_id });
    assert.equal(t1.status, 200);
    // MC-02: após "reinício", reusar o código deve continuar falhando
    const o2 = criar();
    const replayCode = o2.token({ grant_type: 'authorization_code', code, redirect_uri: reg.redirect_uris[0], code_verifier: ver, client_id: reg.client_id });
    assert.equal(replayCode.status, 400, 'código usado deve persistir após reinício');

    // Escopo inválido antes de consumir RT
    const badScope = o2.token({ grant_type: 'refresh_token', refresh_token: t1.json.refresh_token, client_id: reg.client_id, scope: 'agracta.admin' });
    assert.equal(badScope.status, 400);
    assert.equal(badScope.json.error, 'invalid_scope');

    // Rotação válida
    const t2 = o2.token({ grant_type: 'refresh_token', refresh_token: t1.json.refresh_token, client_id: reg.client_id });
    assert.equal(t2.status, 200);
    assert.notEqual(t2.json.refresh_token, t1.json.refresh_token, 'refresh_token deve rotacionar');

    // MC-03: reuso do RT antigo revoga toda a família (inclusive após reinício)
    const o3 = criar();
    const reuso = o3.token({ grant_type: 'refresh_token', refresh_token: t1.json.refresh_token, client_id: reg.client_id });
    assert.equal(reuso.status, 400);
    assert.equal(o3.sessaoDe('Bearer ' + t2.json.access_token), null, 'access_token da família comprometida deve ser invalidado');
    const aposRev = o3.token({ grant_type: 'refresh_token', refresh_token: t2.json.refresh_token, client_id: reg.client_id });
    assert.equal(aposRev.status, 400, 'RT rotacionado também deve falhar após detecção de reuso');

    // Revogação explícita (RFC 7009)
    const ini2 = o3.iniciar({ client_id: reg.client_id, redirect_uri: reg.redirect_uris[0], response_type: 'code', code_challenge: cc, code_challenge_method: 'S256', scope: 'agracta.leitura' });
    const conc2 = await o3.concluir({ pedido: ini2.pedido, idToken: 'id', refreshToken: 'rt-fb2' });
    const code2 = new URL(conc2.redirecionar).searchParams.get('code');
    const t3 = o3.token({ grant_type: 'authorization_code', code: code2, redirect_uri: reg.redirect_uris[0], code_verifier: ver, client_id: reg.client_id });
    assert.ok(o3.sessaoDe('Bearer ' + t3.json.access_token));
    const rv = o3.revogar({ token: t3.json.refresh_token });
    assert.equal(rv.status, 200);
    assert.equal(o3.sessaoDe('Bearer ' + t3.json.access_token), null);
    assert.equal(o3.metadados('https://m.ex').revocation_endpoint, 'https://m.ex/revogar');
  } finally {
    try { fs.unlinkSync(arq); } catch (_e) {}
  }
});

/* ---------------- Regras Firestore (verificação estrutural) ---------------- */
caso('firestore.rules contém travas P0-08/SY-01..SY-06 e preserva trilhaObrigatoria', () => {
  const rules = ler('firestore.rules');
  assert.ok(!/semLogin['"]?,\s*false\)\s*==\s*false/.test(rules), 'bypass semLogin == false não pode existir');
  assert.ok(/collection\s*!=\s*'quadras'\s*\|\|\s*document\s*!=\s*'X19pc21z'\s*\|\|\s*isAdmin\(\)/.test(rules), 'X19pc21z deve exigir isAdmin()');
  assert.ok(/function configPermitido\(\)/.test(rules) && /configPermitido\(\)/.test(rules.match(/match \/\{collection\}\/\{document\}[\s\S]*/)[0]), 'configPermitido deve ser aplicado');
  assert.ok(/'lancamentos',\s*'randomizacoes',\s*'locais',\s*'itens',\s*'equipamentos',\s*'tarefas'/.test(rules), 'allow delete deve proteger coleções extras');
  assert.ok(/d\.removedKeys\(\)\.size\(\)\s*==\s*0\s*&&\s*d\.changedKeys\(\)\.size\(\)\s*==\s*0/.test(rules), 'semLapideNova deve proteger remoção/alteração');
  assert.ok(/toSet\(\)\.size\(\)/.test(rules), 'trilhaSoCresce deve impedir troca de duplicata por linha falsa');
  assert.ok(/antes\.get\('tratamentos', null\)\s*==\s*depois\.get\('tratamentos', null\)/.test(rules), 'protocolo aprovado deve travar tratamentos/delineamento');
});

(async () => {
  for (const t of testes) {
    try {
      await t.fn();
      ok++;
      console.log('  ok    ' + t.nome);
    } catch (e) {
      falhas++;
      console.log('  FALHA ' + t.nome + ': ' + (e && e.message || e));
    }
  }
  console.log('\n' + ok + ' ok, ' + falhas + ' falha(s)');
  process.exit(falhas ? 1 : 0);
})();
