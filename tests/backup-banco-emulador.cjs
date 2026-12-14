/* Backup automático do banco (473) contra o Firestore emulado.
   O app real grava (adaptador de produção, regras reais); o backup lê pela
   API REST como no CI; o arquivo decifra e volta ao estado do aparelho pela
   mesma montagem da sincronização; e a conferência do histórico pega uma
   mudança feita por fora da trilha. Nunca usa a nuvem real. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Este teste exige emulador; nunca usa a nuvem real.');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const firebase = require('firebase/compat/app'); require('firebase/compat/firestore');
const { initial, client, av, edit } = require('./test_sync_envio_pendente.js');
const Backup = require('../tools/backup-banco.cjs');
const Cripto = require('../backup-cripto.js');

const PROJ = 'demo-agracta-integracoes', ROOT = 'workspaces/agracta';
const SENHA = 'senha-de-teste-do-backup-123';
const RAIZ = path.join(__dirname, '..');
function native(v) {
  if (v instanceof firebase.firestore.FieldValue || v instanceof firebase.firestore.FieldPath) return v;
  if (Array.isArray(v)) return v.map(native);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, native(x)]));
  return v;
}
function adapt(db) {
  return { doc: p => db.doc(p), runTransaction: fn => db.runTransaction(tx => fn({
    get: r => tx.get(r), delete: r => tx.delete(r),
    set: (r, d, o) => o ? tx.set(r, native(d), native(o)) : tx.set(r, native(d)),
    update: (r, ...args) => tx.update(r, ...args.map(native)),
  })) };
}
const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
const ENV = { FIREBASE_TOKEN_ACESSO: 'owner', AGRACTA_FIRESTORE_URL: 'http://' + host + ':' + port,
  AGRACTA_PROJETO: PROJ, AGRACTA_BACKUP_SENHA: SENHA };
const silencio = fn => async (...a) => { const l = console.log, e = console.error; const out = [];
  console.log = (...x) => out.push(x.join(' ')); console.error = (...x) => out.push(x.join(' '));
  try { return { codigo: await fn(...a), saida: out.join('\n') }; } finally { console.log = l; console.error = e; } };
const roda = silencio((args, env) => Backup.principal(args, Object.assign({}, ENV, env || {}), globalThis.fetch, RAIZ));
const ler = async arq => Cripto.decifrar(JSON.parse(fs.readFileSync(arq, 'utf8')), SENHA);

(async () => {
  const env = await initializeTestEnvironment({ projectId: PROJ,
    firestore: { host: '127.0.0.1', port: Number(port), rules: fs.readFileSync('firestore.rules', 'utf8') } });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-banco-'));
  try {
    await env.clearFirestore();
    const adminDb = env.authenticatedContext('admin', { email: 'machadovictorchaves@gmail.com' }).firestore();
    await adminDb.doc(ROOT + '/members/tecnico@example.test').set({ active: true });
    const a = client(adapt(adminDb), initial());
    a.c.firebase = { firestore: { FieldValue: firebase.firestore.FieldValue, FieldPath: firebase.firestore.FieldPath } };
    a.c.__testFB.user.email = 'machadovictorchaves@gmail.com';
    /* estudo grande: a próxima mudança dele vai como registro parcial */
    a.state.data.Q1.estudos[0].estatisticaFinal = { memo: 'E'.repeat(20000) };
    a.state.data.Q1.estudos[0].codigo = 'ANTES';
    await a.c.cloudSave();

    // 1. primeiro backup: tudo, histórico completo, sem conferência
    let r = await roda(['copiar', '--saida', path.join(tmp, '1')], { AGRACTA_AGORA: '2026-12-14T06:00:00.000Z' });
    assert.equal(r.codigo, 0, r.saida);
    const arq1 = path.join(tmp, '1', 'agracta-banco-2026-12-14.json');
    const bruto = fs.readFileSync(arq1, 'utf8');
    assert.ok(!/ANTES|Soja|machadovictor/.test(bruto), 'nada de estudo nem e-mail em claro no arquivo');
    assert.ok(!/ANTES|Soja|machadovictor|avaliac/.test(r.saida), 'o log público só tem totais');
    const b1 = await ler(arq1);
    assert.equal(b1.historico.modo, 'completo');
    assert.ok(Object.keys(b1.historico.registros).length > 0);
    assert.ok(b1.colecoes.members && b1.colecoes.avaliacoes, 'cadastro e avaliações entram');
    assert.ok(!b1.colecoes.p2p_signal, 'presença de sessão fica de fora');
    assert.equal(b1.auditoria, undefined);
    // o arquivo volta ao estado do aparelho pela montagem da sincronização
    const st = a.c.agractaEstadoDoBanco(b1.colecoes, { rev: b1.rev });
    assert.deepEqual(av(st).notas, av(a.state).notas);
    assert.equal(st.data.Q1.estudos[0].codigo, 'ANTES');
    assert.equal(st.data.Q1.estudos[0].estatisticaFinal.memo.length, 20000);
    await assert.rejects(Cripto.decifrar(JSON.parse(bruto), 'outra-senha-qualquer-123'), /Senha errada/);
    const mexido = JSON.parse(bruto); mexido.rev = mexido.rev + 1;
    await assert.rejects(Cripto.decifrar(mexido, SENHA), /Senha errada ou arquivo alterado/, 'cabeçalho em claro é autenticado');

    // 2. mudanças pelo app (completa e parcial), segundo backup confere
    edit(a, 'T1R1', 7, 100); await a.c.cloudSave();
    a.state.data.Q1.estudos[0].codigo = 'DEPOIS'; a.state.data.Q1.estudos[0]._ts = 700; await a.c.cloudSave();
    r = await roda(['copiar', '--saida', path.join(tmp, '2'), '--anterior', arq1], { AGRACTA_AGORA: '2026-12-15T06:00:00.000Z' });
    assert.equal(r.codigo, 0, r.saida);
    const arq2 = path.join(tmp, '2', 'agracta-banco-2026-12-15.json');
    const b2 = await ler(arq2);
    assert.equal(b2.historico.modo, 'novo');
    assert.equal(b2.historico.desdeRev, b1.rev);
    assert.ok(Object.values(b2.historico.registros).every(x => x.rev > b1.rev));
    assert.ok(Object.values(b2.historico.registros).some(x => x.anterior && x.anterior._parcial), 'registro parcial entra na conferência');
    assert.ok(b2.auditoria.registros >= 2, JSON.stringify(b2.auditoria));
    assert.deepEqual(b2.auditoria.diferentes, [], JSON.stringify(b2.auditoria.diferentes));
    assert.match(r.saida, /confere/);

    // 3. mudança por fora da trilha (direto no banco): a conferência acusa
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      const avs = await db.collection(ROOT + '/avaliacoes').get();
      await avs.docs[0].ref.set({ notas: { T1R1: { v: 99 } } }, { merge: true });
    });
    r = await roda(['copiar', '--saida', path.join(tmp, '3'), '--anterior', arq2], { AGRACTA_AGORA: '2026-12-16T06:00:00.000Z' });
    assert.equal(r.codigo, 3, 'diferença no histórico falha a execução');
    assert.ok(fs.existsSync(path.join(tmp, '3', 'agracta-banco-2026-12-16.json')), 'o backup é gravado mesmo assim');
    const b3 = await ler(path.join(tmp, '3', 'agracta-banco-2026-12-16.json'));
    assert.equal(b3.auditoria.diferentes.length, 1);
    assert.equal(b3.auditoria.diferentes[0].colecao, 'avaliacoes');

    // 4. dia 1º: histórico completo de novo
    r = await roda(['copiar', '--saida', path.join(tmp, '4'), '--anterior', arq2], { AGRACTA_AGORA: '2027-01-01T06:00:00.000Z' });
    assert.equal((await ler(path.join(tmp, '4', 'agracta-banco-2027-01-01.json'))).historico.modo, 'completo');

    // 5. limite de leituras: não começa
    r = await roda(['copiar', '--saida', path.join(tmp, '5')], { AGRACTA_BACKUP_LIMITE: '5' });
    assert.equal(r.codigo, 1);
    assert.match(r.saida, /BACKUP NÃO FEITO[\s\S]*limite/);
    assert.ok(!fs.existsSync(path.join(tmp, '5')));

    // 6. abrir: decifra para JSON legível
    r = await roda(['abrir', arq2, '--saida', path.join(tmp, 'legivel.json')]);
    assert.equal(r.codigo, 0);
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'legivel.json'), 'utf8')).rev, b2.rev);

    console.log('Backup do banco (emulador): cópia cifrada, volta ao app, histórico novo, conferência pega mudança fora da trilha, limite de leituras — OK');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    await env.cleanup();
  }
})().catch(e => { console.error(e); process.exit(1); });
