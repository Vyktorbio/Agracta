'use strict';
/* HISTÓRICO POR NOTA (vendor/historico-nota-core.js, modulos/historico-nota.js).
 *
 * Pedido de uso (14/12/2026): clicar numa nota e ver «15 → 18 · correção de
 * digitação», como no ODK; motivo obrigatório só ao corrigir avaliação
 * concluída (assinada).
 *
 *  1. A trilha diz de qual avaliação é cada edição (avid), no Salvar e no
 *     fechar sem Salvar — com o app.js inteiro (state-harness) e o salvar de
 *     verdade.
 *  2. O motor monta o histórico da nota: lançada, trocas com motivo, quem e
 *     quando; outra avaliação e outra parcela não entram; renomeação de coluna
 *     é seguida; edição que guardou só parte das células avisa.
 *  3. A tela (jsdom): a marca aparece só na nota corrigida, também com a
 *     grade travada (assinada), abre o histórico e mostra o que mudou nesta
 *     edição e ainda não foi salvo.
 *
 * Rodar: node tests/test_historico_nota.js
 */
const assert = require('node:assert/strict');
const fs = require('fs'), vm = require('vm'), path = require('path');
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };
const H = require(path.join(__dirname, '..', 'vendor/historico-nota-core.js'));

/* ---- 1. A trilha leva o avid ------------------------------------------------ */
console.log('\n1. A trilha diz de qual avaliação é a edição');
const c = require('./state-harness.cjs').createContext();
const campos = { vData: { value: '' }, vTipo: { value: '' }, vBBCH: { value: '' }, vObs: { value: '' },
  vMomVal: { value: '' }, vMomUn: { value: '' }, vHora: { value: '' } };
const getById = c.document.getElementById;
c.document.getElementById = (id) => campos[id] || getById(id);
for (const f of ['_avSyncInputs', 'avTriagemImediata', 'avForenseCompletaAgendar', 'carimbar', '_recarimbaEvento',
  'openStudyDetail', 'openRubrica', '_stxToast', 'journalAval', 'updateTodayBadge', 'updateAgendaBadge', 'cloudSave'])
  c[f] = () => {};
c._bloqueadoPorFinalizacao = () => false;
const st = { id: 'S', codigo: 'EST-H', numRepeticoes: 2, tratamentos: [{ id: 'T1', testemunha: true }, { id: 'T2' }],
  aplicacoes: [], avaliacoes: [], audit: [] };
c.data = { Q: { estudos: [st] } }; c.curV = 'Q'; c.curSid = 'S';
/* Lançada no mesmo dia: o registro tardio (2 dias ou mais) tem teste próprio. */
c.todayISO = () => '2026-12-18';
const grade = (notas) => ({ variaveis: ['Sev'], notas: JSON.parse(JSON.stringify(notas)), tipos: {}, meta: {}, varcfg: {}, bruto: {} });
const editor = (av) => { campos.vData.value = av.data; campos.vBBCH.value = av.bbch || ''; campos.vTipo.value = av.tipo || ''; campos.vObs.value = av.obs || ''; };
const ultima = () => st.audit[st.audit.length - 1];

/* Avaliação A1 lançada */
const av = { id: 'A1', data: '2026-12-18', tipo: '', bbch: '', obs: '' };
c.draftAv = av; c.editingAvId = '__new__';
c._avBase = c._avBaseDe(av, true, 'Q', 'S');
editor(av);
c._avGrid = grade({ T1R1: { Sev: '15' }, T2R1: { Sev: '4' } });
c._avPersistNow(); c.saveAvaliacao();
ok(ultima().action === 'Registro de Avaliação' && ultima().avid === 'A1', 'registro da avaliação leva avid');

/* Correção de nota já lançada (não assinada): pede o motivo (BPL) */
c.editingAvId = 'A1'; c.draftAv = null;
c._avBase = c._avBaseDe(av, false, 'Q', 'S'); editor(av);
c._avGrid = grade(av.notas); c._avGrid.notas.T1R1.Sev = '18';
let _perguntas = 0; c.prompt = () => { _perguntas++; return 'erro de digitação'; };
c._avPersistNow(); c.saveAvaliacao();
ok(ultima().action === 'Edição de Avaliação' && ultima().avid === 'A1' && ultima().motivo === 'erro de digitação' && _perguntas === 1,
  'correção de nota já lançada pelo Salvar leva avid e o motivo perguntado');
delete c.prompt;

/* Assinada, reaberta com motivo, corrigida */
av.carimbo = { rubrica: 'sha256:x', assinatura: { hash: 'x' } };
c.editingAvId = 'A1';
c._avBase = c._avBaseDe(av, false, 'Q', 'S');
c._avReopen = { avid: 'A1', motivo: 'correção de digitação', proprio: true };
editor(av);
c._avGrid = grade(av.notas); c._avGrid.notas.T1R1.Sev = '20';
c._avPersistNow(); c.saveAvaliacao();
ok(ultima().avid === 'A1' && ultima().motivo === 'correção de digitação', 'correção de assinada leva avid e motivo');

/* Fechada sem Salvar */
c.editingAvId = 'A1';
c._avBase = c._avBaseDe(av, false, 'Q', 'S'); editor(av);
c._avGrid = grade(av.notas); c._avGrid.notas.T2R1.Sev = '5';
c._avPersistNow(); c.closeEventEdit();
ok(/^Fechada sem tocar/.test(ultima().details) && ultima().avid === 'A1', 'fechar sem Salvar também leva avid');

/* Outra avaliação, mesma parcela e variável */
const av2 = { id: 'A2', data: '2026-12-25', tipo: '', bbch: '', obs: '' };
c.draftAv = av2; c.editingAvId = '__new__';
c._avBase = c._avBaseDe(av2, true, 'Q', 'S'); editor(av2);
c._avGrid = grade({ T1R1: { Sev: '30' } });
c._avPersistNow(); c.saveAvaliacao();
c.editingAvId = 'A2'; c.draftAv = null;
c._avBase = c._avBaseDe(av2, false, 'Q', 'S'); editor(av2);
c._avGrid = grade(av2.notas); c._avGrid.notas.T1R1.Sev = '31';
c._avPersistNow(); c.saveAvaliacao();
ok(ultima().avid === 'A2' && ultima().motivo === 'motivo não informado', 'a outra avaliação leva o avid dela; sem resposta ao motivo, a trilha diz isso');

/* ---- 2. O motor ------------------------------------------------------------- */
console.log('\n2. O histórico de uma nota');
const study = JSON.parse(JSON.stringify(st));
let h = H.daNota(study, 'A1', 'T1R1', 'Sev', { atual: '20' });
ok(h.lancamento && h.lancamento.valor === '15', 'lançada com 15');
ok(h.mudancas.length === 2, 'duas correções: ' + h.mudancas.map(H.rotulo).join(' | '));
ok(H.rotulo(h.mudancas[0]) === '15 → 18 · erro de digitação', 'primeira: «15 → 18 · erro de digitação» (motivo perguntado no Salvar)');
ok(H.rotulo(h.mudancas[1]) === '18 → 20 · correção de digitação', 'segunda: «18 → 20 · correção de digitação»');
ok(h.mudancas.every((m) => m.ts > 0), 'cada correção tem quando');
ok(!h.incompleto, 'nada ficou de fora');

h = H.daNota(study, 'A1', 'T2R1', 'Sev', { atual: '5' });
ok(h.lancamento.valor === '4' && h.mudancas.length === 1 && h.mudancas[0].interrompida, 'fechada sem Salvar aparece como gravação automática');
h = H.daNota(study, 'A2', 'T1R1', 'Sev', { atual: '31' });
ok(h.lancamento.valor === '30' && h.mudancas.length === 1 && H.rotulo(h.mudancas[0]) === '30 → 31 · motivo não informado', 'outra avaliação: só o que é dela');
h = H.daNota(study, 'A1', 'T1R2', 'Sev', { atual: '' });
ok(!h.lancamento && !h.mudancas.length, 'parcela sem nota: nada');
h = H.daNota(study, 'A1', 'T2R2', 'Sev', { atual: '7' });
ok(h.lancamento.valor === '7' && !h.mudancas.length, 'sem correção: lançada com o valor de agora');

const mud = H.celulasMudadas(study, 'A1', ['Sev']);
ok(mud['T1R1\u0001Sev'] === 2 && mud['T2R1\u0001Sev'] === 1 && Object.keys(mud).length === 2, 'células corrigidas da A1: T1R1 (2×) e T2R1');

/* Célula vazia preenchida depois: é lançamento, não correção */
const s2 = { audit: [
  { ts: 1, action: 'Registro de Avaliação', avid: 'B', user: 'Ana' },
  { ts: 2, action: 'Edição de Avaliação', avid: 'B', user: 'Rui', mudancas: [{ parcela: 'T1R1', variavel: 'Sev', de: '', para: '3,5' }], total_mudancas: 1 },
  { ts: 3, action: 'Edição de Avaliação', avid: 'B', user: 'Rui', motivo: 'releitura', mudancas: [{ parcela: 'T1R1', variavel: 'Sev', de: '3,5', para: '' }], total_mudancas: 1 }
] };
h = H.daNota(s2, 'B', 'T1R1', 'Sev', { atual: '' });
ok(h.lancamento.valor === '3,5' && h.lancamento.user === 'Rui' && h.mudancas.length === 1, 'preencher vazio = lançamento (quem e quando da edição)');
ok(H.rotulo(h.mudancas[0]) === '3,5 → (apagada) · releitura', 'apagar aparece como (apagada)');
ok(H.celulasMudadas(s2, 'B', ['Sev'])['T1R1\u0001Sev'] === 1, 'só a troca de valor conta como correção');
ok(H.valorBR('2.75') === '2,75', 'número com vírgula');

/* Renomeação de coluna */
const s3 = { audit: [
  { ts: 1, action: 'Edição de Avaliação', avid: 'C', mudancas: [{ parcela: 'P1', variavel: 'Ferr', de: '10', para: '12' }], total_mudancas: 1 },
  { ts: 2, action: 'Correção do nome de variável', details: '"Ferr" -> "Ferrugem" (em todas as avaliações do estudo)' },
  { ts: 3, action: 'Edição de Avaliação', avid: 'C', mudancas: [{ parcela: 'P1', variavel: 'Ferrugem', de: '12', para: '14' }], total_mudancas: 1 },
  { ts: 4, action: 'Edição de Avaliação', avid: 'C', mudancas: [{ parcela: 'P1', variavel: 'Ferr', de: '1', para: '2' }], total_mudancas: 1 }
] };
h = H.daNota(s3, 'C', 'P1', 'Ferrugem', { atual: '14' });
ok(h.mudancas.map(H.rotulo).join(' | ') === '10 → 12 | 12 → 14', 'segue a renomeação; "Ferr" depois dela é outra coluna');

/* Edição que guardou só parte das células */
const s4 = { audit: [
  { ts: 1, action: 'Edição de Avaliação', avid: 'D', mudancas: [{ parcela: 'P1', variavel: 'V', de: '1', para: '2' }], total_mudancas: 120 }
] };
ok(H.daNota(s4, 'D', 'P9', 'V', { atual: '5' }).incompleto === true, 'nota fora do que a trilha guardou: avisa');
ok(H.daNota(s4, 'D', 'P1', 'V', { atual: '2' }).incompleto === false, 'nota que está no que foi guardado: não avisa');

/* Entrada antiga, sem avid */
const s5 = { audit: [{ ts: 1, action: 'Edição de Avaliação', mudancas: [{ parcela: 'P1', variavel: 'V', de: '1', para: '2' }] }] };
h = H.daNota(s5, 'E', 'P1', 'V', { atual: '2' });
ok(!h.mudancas.length && h.semAvaliacao === 1, 'entrada sem avid não é atribuída a avaliação nenhuma, e é contada');

/* Pendente (nesta edição, não salvo) */
h = H.daNota(study, 'A1', 'T1R1', 'Sev', { atual: '22', pendente: { de: '20', para: '22', motivo: '' } });
ok(h.mudancas.length === 3 && h.mudancas[2].pendente && H.rotulo(h.mudancas[2]) === '20 → 22', 'o que mudou nesta edição entra por último');

/* ---- 3. A tela -------------------------------------------------------------- */
console.log('\n3. A marca na grade e o histórico');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><head></head><body><div id="avGridWrap"></div></body></html>', { runScripts: 'outside-only' });
const w = dom.window;
w.eval(fs.readFileSync(path.join(__dirname, '..', 'vendor/historico-nota-core.js'), 'utf8'));
let mostrado = null;
w._formulario = (o) => { mostrado = o; };
w.isoToBR = (iso) => iso.split('-').reverse().join('/');
w._identidadeBPL = (nome, email) => ({ nome: nome || email || 'Não identificado' });
w._agFormatDateTime = (dt) => dt.toISOString().slice(0, 16);
w._avRowsForStudy = () => [{ key: 'T1R1', label: 'T1 R1', parcela: '101' }, { key: 'T2R1', label: 'T2 R1', parcela: '201' }, { key: 'T2R2', label: 'T2 R2', parcela: '202' }];
w.data = { Q: { estudos: [study] } };
w._avStudy = () => study;
w.eval('var editingAvId="A1"; var _avBase=null; var _avReopen=null; var _avGrid={variaveis:["Sev"],notas:{T1R1:{Sev:"20"},T2R1:{Sev:"5"},T2R2:{Sev:"7"}}};');
/* a grade assinada: dentro de um fieldset desligado */
w.eval(`function renderAvGrid(){
  document.getElementById('avGridWrap').innerHTML='<fieldset id="avFs" disabled><div class="av-scroll"><table class="av-table"><tbody>'+
    ['T1R1','T2R1','T2R2'].map(function(k){ return '<tr data-av-row="'+k+'"><td>'+k+'</td><td><input class="av-cell" data-t="'+k+'" data-v="Sev" value="'+_avGrid.notas[k].Sev+'"></td></tr>'; }).join('')+
    '</tbody></table></div></fieldset>';
}`);
w.eval(fs.readFileSync(path.join(__dirname, '..', 'modulos/historico-nota.js'), 'utf8'));
w.renderAvGrid();
const d = w.document;
const marcas = d.querySelectorAll('.hn-marca');
ok(marcas.length === 2, 'marca só nas duas notas corrigidas (T1R1 e T2R1), não na T2R2');
const m1 = d.querySelector('.hn-marca[data-hn-t="T1R1"]');
ok(m1 && m1.textContent === '↺2' && m1.tagName === 'SPAN' && m1.getAttribute('role') === 'button', 'T1R1 mostra ↺2, num span (funciona com a grade travada)');
ok(/2 notas corrigidas nesta avaliação/.test(d.querySelector('.hn-resumo').textContent), 'linha de resumo acima da grade');
m1.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
ok(mostrado && mostrado.titulo === 'Histórico da nota', 'tocar na marca abre o histórico');
ok(/Parcela 101 · T1 R1 · Sev · avaliação de 18\/12\/2026/.test(mostrado.sub), 'diz parcela, variável e avaliação: ' + mostrado.sub);
const linhas = mostrado.texto.split('\n');
ok(/^Lançada: 15/.test(linhas[0]), 'primeira linha: lançada com 15');
ok(/^15 → 18 · /.test(linhas[1]) && /^18 → 20 · correção de digitação · /.test(linhas[2]), 'depois as trocas, com o motivo: ' + linhas[2]);
mostrado = null;
d.querySelector('[data-hn-todas]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
ok(mostrado && mostrado.titulo === 'Notas corrigidas' && /Parcela 101/.test(mostrado.texto) && /Parcela 201/.test(mostrado.texto), 'a lista de todas as correções da avaliação');

/* Nesta edição, ainda não salvo */
w.eval('_avBase={avid:"A1",nova:false,notas:{T1R1:{Sev:"20"},T2R1:{Sev:"5"},T2R2:{Sev:"7"}}}; _avGrid.notas.T2R2.Sev="9"; _avReopen={avid:"A1",motivo:"releitura"};');
w.renderAvGrid();
const m3 = d.querySelector('.hn-marca[data-hn-t="T2R2"]');
ok(m3 && m3.classList.contains('hn-pend'), 'nota trocada agora ganha marca tracejada');
m3.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
ok(/7 → 9 · releitura · nesta edição, ainda não salva/.test(mostrado.texto), 'mostra 7 → 9 com o motivo da reabertura, ainda não salvo');
ok(d.querySelectorAll('.hn-resumo').length === 1, 'redesenhar não duplica o resumo');

console.log('\nHistórico por nota: ' + n + ' verificações OK.');
