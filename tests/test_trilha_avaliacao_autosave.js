'use strict';
/* A TRILHA BPL DA AVALIAÇÃO DIANTE DA GRAVAÇÃO AUTOMÁTICA.
 *
 * Achado de uso (09/12/2026): três avaliações com 96 notas cada entraram na
 * trilha como "Edição de Avaliação · Nenhuma alteração de conteúdo", e a
 * correção de uma avaliação ASSINADA (Desfolha de T3R2: 3,6 -> 9,9) ficou com
 * o motivo mas sem o de->para e sem evento formal. A causa: _avPersistNow grava
 * as notas na avaliação a cada lançamento, e o Salvar tirava a cópia do "antes"
 * dessa avaliação já alterada. Agora o "antes" (_avBase) é tirado ao abrir.
 *
 * O app.js roda inteiro (state-harness); a gravação automática é a de verdade.
 * Rodar: node tests/test_trilha_avaliacao_autosave.js
 */
const assert = require('node:assert/strict');
const c = require('./state-harness.cjs').createContext();
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };

/* Campos do editor que o salvar lê. O resto do DOM é o stub do harness. */
const campos = { vData: { value: '' }, vTipo: { value: '' }, vBBCH: { value: '' }, vObs: { value: '' },
  vMomVal: { value: '' }, vMomUn: { value: '' }, vHora: { value: '' } };
const getById = c.document.getElementById;
c.document.getElementById = (id) => campos[id] || getById(id);
/* Efeitos de tela e de nuvem que não interessam aqui. */
for (const f of ['_avSyncInputs', 'avTriagemImediata', 'avForenseCompletaAgendar', 'carimbar', '_recarimbaEvento',
  'openStudyDetail', 'openRubrica', '_stxToast', 'journalAval', 'updateTodayBadge', 'updateAgendaBadge', 'cloudSave'])
  c[f] = () => {};
c._bloqueadoPorFinalizacao = () => false;

function estudo() {
  return { id: 'S', codigo: 'EST-T', numRepeticoes: 2, tratamentos: [{ id: 'T1', testemunha: true }, { id: 'T2' }],
    aplicacoes: [], avaliacoes: [], audit: [] };
}
function grade(notas) {
  return { variaveis: ['Sev', 'Desf'], notas: JSON.parse(JSON.stringify(notas)), tipos: {}, meta: {}, varcfg: {}, bruto: {} };
}
function editor(av, dataISO) { campos.vData.value = dataISO || av.data; campos.vBBCH.value = av.bbch || ''; campos.vTipo.value = av.tipo || ''; campos.vObs.value = av.obs || ''; }
const ultima = (st) => st.audit[st.audit.length - 1];

/* ---- 1. avaliação NOVA, lançada pelo modo automático e salva ---------------- */
/* Lançada no dia: o registro tardio (2 dias ou mais) tem teste próprio. */
c.todayISO = () => '2026-12-02';
console.log('\n1. Avaliação nova');
let st = estudo(); c.data = { Q: { estudos: [st] } }; c.curV = 'Q'; c.curSid = 'S';
let av = { id: 'A1', data: '2026-12-02', tipo: '', bbch: '', obs: '' };
c.draftAv = av; c.editingAvId = '__new__';
c._avBase = c._avBaseDe(av, true, 'Q', 'S');               /* o que openStudyEditAvaliacao faz ao abrir */
editor(av); campos.vBBCH.value = '51';
c._avGrid = grade({ T1R1: { Sev: '3,1', Desf: '5' }, T2R1: { Sev: '1', Desf: '3' } });
c._avPersistNow();                                         /* 1º lançamento: a avaliação entra no estudo */
ok(st.avaliacoes.length === 1 && c.editingAvId === 'A1', 'a gravação automática pôs a avaliação no estudo (editingAvId deixou de ser __new__)');
c.saveAvaliacao();
let e = ultima(st);
ok(e.action === 'Registro de Avaliação', 'continua "Registro de Avaliação", não "Edição" (era: Edição)');
ok(/4 valores lançados/.test(e.details), 'diz quantos valores foram lançados: ' + e.details);
ok(!/Nenhuma alteração/.test(e.details), 'não diz "Nenhuma alteração de conteúdo"');
ok(st.avaliacoes.length === 1, 'salvar não duplica a avaliação');
ok(c._avBase === null, 'base consumida ao salvar');

/* ---- 2. edição comum: o "antes" é o de quando abriu ------------------------- */
console.log('\n2. Edição de avaliação lançada');
c.editingAvId = 'A1'; c.draftAv = null;
c._avBase = c._avBaseDe(av, false, 'Q', 'S');
editor(av);
c._avGrid = grade(av.notas); c._avGrid.notas.T2R1.Desf = '4';
c._avPersistNow();
ok(av.notas.T2R1.Desf === '4', 'a gravação automática já escreveu o valor novo na avaliação');
c.saveAvaliacao();
e = ultima(st);
ok(e.action === 'Edição de Avaliação' && /T2R1 · Desf: 3 -> 4/.test(e.details), 'de->para da célula na trilha: ' + e.details);
ok(e.total_mudancas === 1 && e.mudancas[0].de === '3' && e.mudancas[0].para === '4', 'mudancas guardam de e para');

/* ---- 3. correção de avaliação ASSINADA ------------------------------------- */
console.log('\n3. Correção de avaliação assinada');
av.notas.T2R1.Desf = '3,6';
av.carimbo = { rubrica: 'sha256:abc', rubricaEm: 'x', rubricaPor: 'p', rubricaNome: 'n', assinatura: { hash: 'abc' } };
c.editingAvId = 'A1';
c._avBase = c._avBaseDe(av, false, 'Q', 'S');              /* aberta travada */
c._avReopen = { avid: 'A1', motivo: 'Erro de transcrição', by: 't@x', proprio: true };   /* Reabrir para editar */
editor(av);
c._avGrid = grade(av.notas); c._avGrid.notas.T2R1.Desf = '9,9';
c._avPersistNow();
c.saveAvaliacao();
e = ultima(st);
ok(/T2R1 · Desf: 3,6 -> 9,9/.test(e.details), 'a correção aparece com o valor antigo e o novo: ' + e.details);
ok(e.motivo === 'Erro de transcrição', 'o motivo da reabertura acompanha a linha');
ok(Array.isArray(e.mudancas) && e.mudancas.length === 1, 'mudancas preenchidas — é delas que sai o evento formal observacao.corrigida');
ok(av.carimbo.rubrica === null && av.carimbo.assinatura === null, 'a assinatura antiga deixa de valer');
ok(c._avReopen === null, 'reabertura consumida');

/* ---- 4. fechou SEM tocar em Salvar ----------------------------------------- */
console.log('\n4. Fechar sem Salvar');
c.editingAvId = 'A1';
c._avBase = c._avBaseDe(av, false, 'Q', 'S');
editor(av);
c._avGrid = grade(av.notas); c._avGrid.notas.T1R1.Sev = '7';
c._avPersistNow();
const antes = st.audit.length;
c.closeEventEdit();
e = ultima(st);
ok(st.audit.length === antes + 1, 'fechar com dado gravado automaticamente registra uma linha');
ok(/^Fechada sem tocar em Salvar/.test(e.details) && /T1R1 · Sev: 3,1 -> 7/.test(e.details), e.details);
ok(c._avBase === null, 'base consumida ao fechar');

console.log('\n5. Fechar sem mudar nada');
c.editingAvId = 'A1';
c._avBase = c._avBaseDe(av, false, 'Q', 'S');
const antes2 = st.audit.length;
c.closeEventEdit();
ok(st.audit.length === antes2, 'abrir e fechar sem mudar nada não suja a trilha');

console.log('\n6. Assinada reaberta e fechada sem Salvar');
av.carimbo = { rubrica: 'sha256:def', assinatura: { hash: 'def' } };
c.editingAvId = 'A1';
c._avBase = c._avBaseDe(av, false, 'Q', 'S');
c._avReopen = { avid: 'A1', motivo: 'Leitura refeita', proprio: true };
editor(av);
c._avGrid = grade(av.notas); c._avGrid.notas.T1R2 = { Sev: '2' };
c._avPersistNow();
c.closeEventEdit();
e = ultima(st);
ok(e.motivo === 'Leitura refeita' && /T1R2 · Sev: \(vazio\) -> 2/.test(e.details), 'motivo e de->para mesmo sem Salvar');
ok(av.carimbo.rubrica === null, 'a assinatura não continua valendo sobre dado diferente');
ok(c._avReopen === null, 'reabertura consumida');

console.log('\n7. Rascunho novo aberto e fechado em branco');
const nova = { id: 'A9', data: '2026-12-09' };
c.draftAv = nova; c.editingAvId = '__new__';
c._avBase = c._avBaseDe(nova, true, 'Q', 'S');
const antes3 = st.audit.length;
c.closeEventEdit();
ok(st.audit.length === antes3 && !st.avaliacoes.some((a) => a.id === 'A9'), 'rascunho que nunca foi gravado não vira linha na trilha');

console.log('\n8. Só subamostras mudaram (mesma média)');
const b0 = { id: 'B', data: '2026-12-09', notas: { T1R1: { Sev: '4' } }, bruto: { T1R1: { Sev: { sub: ['3', '5'] } } } };
const b1 = JSON.parse(JSON.stringify(b0)); b1.bruto.T1R1.Sev.sub = ['2', '6'];
const r = c._avTrilhaResumo(c._avBaseDe(b0, false, 'Q', 'S'), b1);
ok(r.mudou && /Dado bruto: 2 alterações — T1R1 · Sev · subamostra 1: 3 -> 2/.test(r.details), r.details);

console.log('\nTrilha da avaliação com gravação automática: ' + n + ' verificações OK.');
