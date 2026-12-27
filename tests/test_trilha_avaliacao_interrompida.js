'use strict';
/* A TRILHA BPL QUANDO A EDIÇÃO É INTERROMPIDA (recarga, app fechado, bateria).
 *
 * Achado de uso real (14/12/2026, v4.6.7): 6 notas lançadas no modo automático,
 * a página recarregou, e a gravação automática já tinha posto as 6 na
 * avaliação — mas a trilha só mostrou a edição feita depois. A base do "antes"
 * (_avBase) vivia só na memória e sumia com a recarga.
 *
 * Agora a base fica guardada no aparelho por avaliação; a próxima sessão
 * registra o que ficou pendente, em nome de quem lançou. Dois contextos com o
 * mesmo armazenamento fazem o papel da aba antiga e da aba nova.
 * Rodar: node tests/test_trilha_avaliacao_interrompida.js
 */
const assert = require('node:assert/strict');
const harness = require('./state-harness.cjs');
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };

const store = { 'iracema-v7': '{}' };
function aba(email, nome) {
  const c = harness.createContext({ store });
  const campos = { vData: { value: '' }, vTipo: { value: '' }, vBBCH: { value: '' }, vObs: { value: '' },
    vMomVal: { value: '' }, vMomUn: { value: '' }, vHora: { value: '' } };
  const getById = c.document.getElementById;
  c.document.getElementById = (id) => campos[id] || getById(id);
  for (const f of ['_avSyncInputs', 'avTriagemImediata', 'avForenseCompletaAgendar', 'carimbar', '_recarimbaEvento',
    'openStudyDetail', 'openRubrica', '_stxToast', 'journalAval', 'updateTodayBadge', 'updateAgendaBadge', 'cloudSave'])
    c[f] = () => {};
  c._bloqueadoPorFinalizacao = () => false;
  /* Lançada no dia: o registro tardio (2 dias ou mais) tem teste próprio (test_rodada_650). */
  c.todayISO = () => '2026-12-07';
  c._authUser = email ? { email, displayName: nome, name: nome } : null;
  c._perfisCache = email ? [{ email, nome, active: true }] : [];
  c.campos = campos;
  return c;
}
function estudo() {
  return { id: 'S', codigo: 'EST-T', numRepeticoes: 2, tratamentos: [{ id: 'T1', testemunha: true }, { id: 'T2' }],
    aplicacoes: [], avaliacoes: [{ id: 'A1', data: '2026-12-07', tipo: '', bbch: '', obs: '', notas: {}, bruto: {} }], audit: [] };
}
const grade = (notas) => ({ variaveis: ['Sev'], notas: JSON.parse(JSON.stringify(notas)), tipos: {}, meta: {}, varcfg: {}, bruto: {} });
/* O que openStudyEditAvaliacao faz ao abrir (as mesmas linhas, sem a tela). */
function abrir(c, avid) {
  const av = c.data.Q.estudos[0].avaliacoes.find((a) => a.id === avid);
  c.editingAvId = avid; c.draftAv = null; c.curV = 'Q'; c.curSid = 'S';
  if (!c._avBase) { c._avTrilhaRecuperar(avid); c._avBase = c._avBaseDe(av, false, 'Q', 'S'); c._avBaseGuardar(c._avBase); }
  c.campos.vData.value = av.data;
  return av;
}
function lancar(c, av, notas) { c._avGrid = grade(Object.assign({}, av.notas || {}, notas)); c._avPersistNow(); }
const pend = () => JSON.parse(store['agracta-av-trilha-pendente'] || '{}');
const ultima = (st) => st.audit[st.audit.length - 1];

console.log('\n1. Lançou, a página recarregou sem Salvar');
let a = aba('ana@x.com', 'Ana Lima');
a.data = { Q: { estudos: [estudo()] } };
let av = abrir(a, 'A1');
ok(pend().A1 && pend().A1.por === 'ana@x.com', 'a base ficou guardada no aparelho, com quem abriu');
lancar(a, av, { T1R1: { Sev: '38' }, T2R1: { Sev: '13' }, T1R2: { Sev: '42' } });
ok(av.notas.T1R1.Sev === '38', 'a gravação automática pôs as notas na avaliação');
a._avPendMarcar(true);                                   /* pagehide da recarga */
let b = aba('bia@x.com', 'Bia Souza');                   /* a aba nova, outra pessoa no aparelho */
b.data = JSON.parse(JSON.stringify(a.data));
let st = b.data.Q.estudos[0];
const antes = st.audit.length;
ok(b._avTrilhaRecuperar() === 1, 'a sessão nova registra a edição pendente');
let e = ultima(st);
ok(st.audit.length === antes + 1, 'uma linha na trilha');
ok(/^Edição interrompida sem Salvar/.test(e.details) && /3 células/.test(e.details), e.details);
ok(e.user === 'Ana Lima' && e.por === 'ana@x.com' && e.autenticado === true, 'em nome de quem lançou, não de quem abriu o app depois');
ok(e.total_mudancas === 3 && e.mudancas.some((m) => m.parcela === 'T1R1' && m.de === '' && m.para === '38'), 'de->para de cada célula');
ok(!pend().A1, 'a pendência sai do aparelho');
ok(b._avTrilhaRecuperar() === 0 && st.audit.length === antes + 1, 'rodar de novo não duplica');

console.log('\n2. Outra aba ainda editando não é registrada por esta');
a = aba('ana@x.com', 'Ana Lima'); a.data = { Q: { estudos: [estudo()] } };
av = abrir(a, 'A1'); lancar(a, av, { T1R1: { Sev: '5' } });
b = aba('ana@x.com', 'Ana Lima'); b.data = JSON.parse(JSON.stringify(a.data));
ok(b._avTrilhaRecuperar() === 0 && pend().A1, 'aba viva (renovada agora, não fechada): fica pendente');
ok(b.data.Q.estudos[0].audit.length === 0, 'nada na trilha da outra aba');

console.log('\n3. A aba sumiu sem pagehide (app morto): vale depois de 90 s sem sinal');
const p = pend(); p.A1.vivo = Date.now() - 120000; store['agracta-av-trilha-pendente'] = JSON.stringify(p);
ok(b._avTrilhaRecuperar() === 1 && /^Edição interrompida/.test(ultima(b.data.Q.estudos[0]).details), 'sem sinal há 2 min: registrada');

console.log('\n4. Reabriu a MESMA avaliação logo depois de o app ser morto');
a = aba('ana@x.com', 'Ana Lima'); a.data = { Q: { estudos: [estudo()] } };
av = abrir(a, 'A1'); lancar(a, av, { T1R1: { Sev: '7' } });       /* vivo recente, sem pagehide */
b = aba('ana@x.com', 'Ana Lima'); b.data = JSON.parse(JSON.stringify(a.data));
st = b.data.Q.estudos[0];
const av2 = abrir(b, 'A1');
ok(st.audit.length === 1 && /T1R1 · Sev: \(vazio\) -> 7/.test(st.audit[0].details), 'a pendência entra ANTES da nova base: ' + st.audit[0].details);
ok(b._avBase && b._avBase.notas.T1R1.Sev === '7', 'a nova base já parte do valor gravado');
lancar(b, av2, { T2R1: { Sev: '3' } }); b.saveAvaliacao();
e = ultima(st);
ok(/T2R1 · Sev: \(vazio\) -> 3/.test(e.details) && !/T1R1/.test(e.details), 'o Salvar registra só o que veio depois: ' + e.details);
ok(!pend().A1, 'salvar solta a base guardada');

console.log('\n5. Assinada, reaberta com motivo, interrompida');
a = aba('ana@x.com', 'Ana Lima'); a.data = { Q: { estudos: [estudo()] } };
a.data.Q.estudos[0].avaliacoes[0].notas = { T1R1: { Sev: '3,6' } };
a.data.Q.estudos[0].avaliacoes[0].carimbo = { rubrica: 'sha256:abc', assinatura: { hash: 'abc' } };
a._avReopen = { avid: 'A1', motivo: 'Erro de transcrição', proprio: true };
av = abrir(a, 'A1'); lancar(a, av, { T1R1: { Sev: '9,9' } }); a._avPendMarcar(true);
b = aba('ana@x.com', 'Ana Lima'); b.data = JSON.parse(JSON.stringify(a.data)); st = b.data.Q.estudos[0];
b._avTrilhaRecuperar(); e = ultima(st);
ok(e.motivo === 'Erro de transcrição' && /T1R1 · Sev: 3,6 -> 9,9/.test(e.details), 'motivo e de->para mesmo após a recarga');
ok(st.avaliacoes[0].carimbo.rubrica === null && st.avaliacoes[0].carimbo.assinatura === null, 'a assinatura não continua valendo sobre dado diferente');

console.log('\n6. Abriu e fechou sem mudar nada / fechou sem Salvar na mesma aba');
a = aba('ana@x.com', 'Ana Lima'); a.data = { Q: { estudos: [estudo()] } };
abrir(a, 'A1'); a._avPendMarcar(true);
b = aba('ana@x.com', 'Ana Lima'); b.data = JSON.parse(JSON.stringify(a.data));
ok(b._avTrilhaRecuperar() === 0 && b.data.Q.estudos[0].audit.length === 0 && !pend().A1, 'sem mudança: nada na trilha e a pendência sai');
av = abrir(a, 'A1'); lancar(a, av, { T1R1: { Sev: '1' } });
a.closeEventEdit();
ok(!pend().A1 && /^Fechada sem tocar em Salvar/.test(ultima(a.data.Q.estudos[0]).details), 'fechar sem Salvar registra na hora e solta a base');

console.log('\nTrilha da avaliação interrompida: ' + n + ' verificações OK.');
