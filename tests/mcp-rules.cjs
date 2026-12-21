'use strict';
/* Servidor MCP (mcp/) contra o emulador do Firestore, com as regras de verdade.
 *
 * O servidor lê com a credencial de quem perguntou, então quem decide é o
 * firestore.rules publicado. Este teste confere, no emulador:
 *   - as leituras do servidor (lista, documento e runQuery com EQUAL, IN e faixa)
 *     funcionam com as regras para um membro ativo, e as ferramentas devolvem o
 *     estudo remontado como o app;
 *   - membro fora da janela de horário, membro inativo, conta que não é membro e
 *     conta vinculada a outro uid recebem recusa das regras, e o agente diz por quê.
 * Roda no emulador pelo `npm run test:regras`. */
process.env.TZ = 'America/Sao_Paulo';
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc } = require('firebase/firestore');
const { criarFirebase } = require('../mcp/firebase.cjs');
const { criarAgracta } = require('../mcp/agracta.cjs');
const app = require('../mcp/app-agracta.cjs').carregar();

const PROJ = 'demo-agracta-integracoes';
const W = 'workspaces/agracta/';
let n = 0;
function ok(c, m) { if (!c) throw new Error('FALHOU: ' + m); n++; console.log('  ok   ' + m); }

/* Token sem assinatura: o emulador aceita, como os testes de regra usam. */
function tokenFalso(uid, email) {
  const s = Math.floor(Date.now() / 1000);
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return b({ alg: 'none', typ: 'JWT' }) + '.' + b({ iss: 'https://securetoken.google.com/' + PROJ, aud: PROJ, iat: s, exp: s + 3600,
    auth_time: s, sub: uid, user_id: uid, email, email_verified: true, firebase: { identities: {}, sign_in_provider: 'password' } }) + '.';
}
const CONTAS = {
  'rt-ativo': ['u-ativo', 'ativo@example.com'],
  'rt-janela': ['u-janela', 'janela@example.com'],
  'rt-inativo': ['u-inativo', 'inativo@example.com'],
  'rt-estranho': ['u-estranho', 'estranho@example.com'],
  'rt-outro-uid': ['u-impostor', 'ligado@example.com'],
  'rt-admin': ['u-admin', 'machadovictorchaves@gmail.com']
};
async function fetchMisto(url, op) {
  if (String(url).indexOf('https://securetoken.googleapis.com/') === 0) {
    const rt = new URLSearchParams(op.body).get('refresh_token');
    const c = CONTAS[rt];
    return { ok: true, status: 200, json: async () => ({ id_token: tokenFalso(c[0], c[1]), refresh_token: rt, expires_in: '3600', user_id: c[0] }) };
  }
  return fetch(url, op);
}

function encodeAgracta(v) {
  if (Array.isArray(v)) { const items = {}; v.forEach((x, i) => { items[String(i)] = encodeAgracta(x); }); return { _agractaArray: true, _agractaLength: v.length, _agractaItems: items }; }
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach((k) => { o[k] = encodeAgracta(v[k]); }); return o; }
  return v;
}

(async () => {
  const env = await initializeTestEnvironment({ projectId: PROJ, firestore: { host: '127.0.0.1', port: 8088, rules: fs.readFileSync('firestore.rules', 'utf8') } });
  try {
    await env.clearFirestore();
    const VAR = 'Severidade (%)';
    const notas = {};
    [['T1', [40, 42]], ['T2', [10, 12]]].forEach(([t, xs]) => xs.forEach((v, i) => { notas[t + 'R' + (i + 1)] = { [VAR]: String(v) }; }));
    const estado = {
      data: {
        q1: { estudos: [{ id: 'sA', codigo: 'EMU-01', cultura: 'Soja', dataInicio: '2026-12-01', intervaloDias: 7, numAplicacoes: 2, numRepeticoes: 2,
          testemunha: 'T1', tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'Produto' }],
          aplicacoes: [{ id: 'a1', data: '2026-12-01', bbch: '60' }],
          avaliacoes: [{ id: 'v1', data: '2026-12-08', variaveis: [VAR], tipos: { [VAR]: 'pct' }, notas }] }] },
        q2: { estudos: [{ id: 'sB', codigo: 'EMU-02', numRepeticoes: 2, tratamentos: [{ id: 'T1', produto: 'X', testemunha: true }],
          avaliacoes: [{ id: 'v9', data: '2026-11-01', variaveis: [VAR], tipos: { [VAR]: 'pct' }, notas: { T1R1: { [VAR]: '5' } } }] }] }
      },
      qlocal: { q1: 'l1', q2: 'l1' }, qnome: { q1: 'Quadra 1', q2: 'Quadra 2' }, locais: { l1: { nome: 'Iracemápolis' } }, locaists: { l1: 1 }
    };
    const flat = app.AgractaFirebase.splitState(estado);
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'workspaces/agracta'), { rev: 1, syncProtocol: 3, writeId: 'x' });
      await setDoc(doc(db, W + 'members/ativo@example.com'), { active: true, uid: 'u-ativo' });
      await setDoc(doc(db, W + 'members/janela@example.com'), { active: true, janela: { on: true, dias: [], iniMin: 0, fimMin: 1 } });
      await setDoc(doc(db, W + 'members/inativo@example.com'), { active: false });
      await setDoc(doc(db, W + 'members/ligado@example.com'), { active: true, uid: 'u-dono' });
      for (const col of ['estudos', 'quadras', 'locais', 'aplicacoes', 'avaliacoes']) {
        for (const id of Object.keys(flat[col])) await setDoc(doc(db, W + col + '/' + id), encodeAgracta(flat[col][id]));
      }
    });

    const fb = criarFirebase({ projectId: PROJ, apiKey: 'x', fetch: fetchMisto, ttlCacheMs: 0,
      firestoreBase: 'http://127.0.0.1:8088/v1/projects/' + PROJ + '/databases/(default)/documents' });
    const ag = criarAgracta({ fb, app });
    const sessao = (rt) => ({ email: CONTAS[rt][1], uid: CONTAS[rt][0], rt });

    const ativo = sessao('rt-ativo');
    const cad = await fb.cadastro(ativo);
    ok(cad && cad.active === true && cad.uid === 'u-ativo', 'o servidor lê o próprio cadastro com as regras');
    const lista = await ag.listarEstudos(ativo, {});
    ok(lista.total === 2 && lista.estudos.some((e) => e.codigo === 'EMU-01' && e.local === 'Iracemápolis'), 'listar_estudos pelas regras, com o local');
    const ve = await ag.verEstudo(ativo, { estudo: 'EMU-01' });
    ok(ve.aplicacoes.length === 1 && ve.avaliacoes.length === 1, 'ver_estudo traz só as aplicações e avaliações dele (consulta por estudoId)');
    const rr = await ag.resumoResultados(ativo, { estudo: 'EMU-01' });
    const t2 = rr.resultados[0].tratamentos.find((t) => t.tratamento === 'T2');
    ok(t2.media === 11 && Math.abs(t2.controle - 73.2) < 0.05, '% de controle do emulador = Abbott (41 → 11, 73,2%)');
    const va = await ag.verAvaliacao(ativo, { estudo: 'EMU-01', avaliacao: 'v1' });
    ok(va.parcelas.find((p) => p.chave === 'T1R2').notas[VAR] === 42, 'ver_avaliacao lê as notas dentro do documento da avaliação (número)');
    const agd = await ag.agenda(ativo, { dias: 60 });
    ok(Array.isArray(agd.eventos) && agd.estudosEmAndamento === 2, 'agenda pelas regras (consulta com IN)');

    ok(await fb.podeUsar(ativo) === true, 'login do agente: membro ativo passa na pergunta às regras');
    ok(await fb.podeUsar(sessao('rt-admin')) === true, 'login do agente: administrador sem cadastro em members passa');
    ok(await fb.podeUsar(sessao('rt-janela')) === false && await fb.podeUsar(sessao('rt-estranho')) === false, 'login do agente: fora do horário e não membro não passam');

    for (const [rt, quem] of [['rt-janela', 'fora da janela de horário'], ['rt-inativo', 'membro inativo'],
      ['rt-estranho', 'conta que não é membro'], ['rt-outro-uid', 'conta vinculada a outro uid']]) {
      let erro = null;
      try { await ag.listarEstudos(sessao(rt), {}); } catch (e) { erro = e; }
      ok(erro && erro.codigo === 'recusado' && /recusou a leitura/.test(erro.message), quem + ': as regras recusam e o agente diz por quê');
    }
    console.log('\n' + n + ' verificações ok');
  } finally {
    await env.cleanup();
  }
})().catch((e) => { console.error(e); process.exit(1); });
