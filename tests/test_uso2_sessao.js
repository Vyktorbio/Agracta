/* Segundo uso exaustivo (09/12/2026) — sessão local, papéis e integridade.
 *
 *   #25 papel guardado no aparelho virava "técnico" quando o Firestore, sem
 *       rede, respondia do cache um cadastro nunca baixado (exists=false);
 *   #26 ação assinada pedia a senha e só depois dizia "Entre na nuvem";
 *   #56 mortalidade acumulada caindo entre leituras não avisava;
 *   #69 a verificação de integridade dizia "tudo certo" com plantio em texto,
 *       aplicação futura, amostra de nematologia fora de ordem e mortalidade
 *       caindo.
 *
 * Rodar: node tests/test_uso2_sessao.js
 */
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const c = require('./state-harness.cjs').createContext();
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };

console.log('\n#25 papel offline');
{
  const src = fs.readFileSync('papeis-app.js', 'utf8');
  const store = { 'agracta-papel-cache': JSON.stringify({ email: 'a@b.c', papel: 'diretor', politica: null }) };
  let cbM = null;
  const doc = { collection: () => ({ doc: () => ({ onSnapshot: (ok) => { if (!cbM) cbM = ok; return () => {}; } }) }) };
  const ctx = { localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } },
    setInterval() {}, _authUser: { email: 'a@b.c' }, firebase: { apps: [1], firestore: () => ({ doc: () => doc }) },
    PapeisCore: { normalizarPapel: p => p, normalizarPolitica: p => p || {}, pode: () => ({ ok: true }) } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
  ctx.AgractaPapeis._vigiar();
  cbM({ exists: false, metadata: { fromCache: true } });
  ok(ctx.AgractaPapeis.papel() === 'diretor', 'cadastro ausente vindo do cache não rebaixa o papel guardado');
  ok(JSON.parse(store['agracta-papel-cache']).papel === 'diretor', 'e o cache do aparelho continua dizendo diretor');
  cbM({ exists: false, metadata: { fromCache: false } });
  ok(ctx.AgractaPapeis.papel() === 'tecnico', 'só o servidor decide que o cadastro não existe');
}

console.log('\n#26 assinatura sem nuvem avisa antes da senha');
{
  let msg = ''; c.alert = m => { msg = m; };
  c._authUser = { email: 'a@b.c' }; c.cloudInit = () => true;
  c.AgractaFirebase = { status: () => ({ user: null }) };
  let abriu = false; const ge = c.document.getElementById; c.document.getElementById = id => { if (id === 'deletePwdModal') abriu = true; return ge(id); };
  c.requireDeletePassword('Finalizar', () => {}, { title: 'Finalizar estudo' });
  ok(/sessão local/.test(msg) && /Nada foi alterado/.test(msg), 'diz que a senha é conferida na nuvem');
  ok(!abriu, 'e não abre a janela da senha');
  c.document.getElementById = ge;
}

console.log('\n#56 mortalidade acumulada');
const st = { id: 'S', codigo: 'EST-1', tratamentos: [{ id: 'T1' }], numRepeticoes: 1, aplicacoes: [], avaliacoes: [
  { id: 'a1', data: '2026-12-02', momento: { valor: 48, unidade: 'HAT' }, notas: { T1R1: { 'Mortalidade (%)': '15' } } },
  { id: 'a0', data: '2026-12-01', momento: { valor: 24, unidade: 'HAT' }, notas: { T1R1: { 'Mortalidade (%)': '5' } } },
  { id: 'a2', data: '2026-12-03', momento: { valor: 72, unidade: 'HAT' }, notas: { T1R1: { 'Mortalidade (%)': '2,5' } } }] };
const q = c._mortalidadeQuedas(st);
ok(q.length === 1 && q[0].de === 15 && q[0].para === 2.5, 'acha 15 → 2,5 ordenando pelo momento, não pela lista');
ok(c._mortalidadeQuedas({ avaliacoes: [st.avaliacoes[1], st.avaliacoes[0]] }).length === 0, 'subir não é problema');

console.log('\n#69 integridade');
const hoje = c.todayISO();
const futuro = (parseInt(hoje.slice(0, 4)) + 1) + hoje.slice(4);
vm.runInContext('data={__config:{}, Q1:{estudos:[]}}', c);
c.data.Q1.estudos.push(Object.assign({}, st, { plantio: 'semana que vem', aplicacoes: [{ id: 'p1', data: futuro }],
  amostras: [{ matriz: 'Solo', entrada: '2026-12-09', extracao: '2026-12-01', leitura: '', entrega: '2026-12-05' }] }));
const ig = c.integridadeScan().map(x => x.msg).join('\n');
ok(/não é uma data/.test(ig), 'plantio em texto');
ok(/data futura/.test(ig), 'aplicação com data futura');
ok(/nematologia/.test(ig), 'amostra de nematologia fora de ordem');
ok(/mortalidade acumulada caiu 1 vez/.test(ig), 'mortalidade caindo');
c.data.Q1.estudos[0] = Object.assign({}, st, { plantio: '2026-10-01', avaliacoes: [], aplicacoes: [{ id: 'p1', data: '2026-09-01' }] });
ok(/antes do plantio \(01\/10\/2026\)/.test(c.integridadeScan().map(x => x.msg).join('\n')), 'aplicação antes do plantio, com plantio ISO');

console.log('\n' + n + ' verificações ok');
