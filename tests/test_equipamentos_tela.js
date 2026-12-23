'use strict';
/* FICHAS DE EQUIPAMENTO NA TELA (jsdom).
 *
 *  1. Menu → Equipamentos abre a lista; cadastrar pelo formulário cria a ficha.
 *  2. Registrar calibração e verificação muda o estado; anular pede motivo.
 *  3. Aplicação: sem ficha, a folha é a de sempre e salva. Com ficha VENCIDA
 *     escolhida, a folha avisa e SALVA do mesmo jeito, com id e retrato do dia.
 *
 * Rodar: node tests/test_equipamentos_tela.js
 */
const assert = require('node:assert/strict');
const fs = require('fs'), vm = require('vm');
const { JSDOM } = require('jsdom');
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };

const c = require('./state-harness.cjs').createContext({ formularioReal: true });
vm.runInContext(fs.readFileSync('vendor/equipamentos-core.js', 'utf8'), c, { filename: 'vendor/equipamentos-core.js' });
const dom = new JSDOM('<!doctype html><html><head></head><body><div id="eeOvl"><div id="eePnl"></div></div></body></html>');
const doc = dom.window.document;
c.document = doc;
let toasts = [], alerts = [], salvos = 0;
c.alert = m => alerts.push(m);
c._stxToast = m => toasts.push(m);
c._carimboClima = function () {};
for (const f of ['_janelaRepinta', '_aplRenderClimaBox', 'openStudyDetail', 'carimbar', '_recarimbaEvento',
  'aplicacaoBaixarLotes', 'cloudSave', 'cloudSaveSoon', 'cloudApplyPending', 'updateTodayBadge', 'updateAgendaBadge', 'setUnsavedChanges']) c[f] = () => {};
c.save = () => { salvos++; };
c.bbchListDaQuadra = () => null;
c.aplicacaoHerancaHtml = () => '';
c.aplicacaoMemoriaAuto = () => null;
c.janelaRegistro = () => null;
c._bloqueadoPorFinalizacao = () => false;
c.todayISO = () => '2026-12-19';
c._agNowHHMM = () => '09:10';
c._pvAutor = () => ({ por: 'tec@plantec.com', nome: 'Técnico Teste' });
const $ = id => doc.getElementById(id);
function preencher(vals) {
  Object.keys(vals).forEach(k => { const el = $('agF_' + k); assert.ok(el, 'campo ' + k); el.value = vals[k]; });
  $('agFormOk').onclick();
}

console.log('\n1. Lista e cadastro');
c.abrirEquipamentos();
ok($('equipOvl') && $('equipOvl').style.display === 'flex', 'abre a tela de equipamentos');
ok(/Nenhum equipamento cadastrado/.test($('equipOvl').innerHTML), 'lista vazia explica o que cadastrar');
ok(/nada aqui impede registrar/.test($('equipOvl').innerHTML), 'e diz que é opcional');
c.equipCadastrar();
preencher({ nome: '', tipo: 'pulverizador_co2' });
ok(/Preencha: Nome/.test($('agFormErr').textContent), 'nome é obrigatório');
preencher({ nome: 'Costal CO₂ 1', tipo: 'pulverizador_co2', patrimonio: 'PL-0101', local: 'Galpão' });
const lista = c.equipLista();
ok(lista.length === 1 && lista[0].patrimonio === 'PL-0101' && lista[0].intervalos.calibracao === 30, 'ficha criada, com o intervalo sugerido do tipo');
const id = lista[0].id;
ok(/Costal CO₂ 1/.test($('equipOvl').innerHTML) && /Registrar calibração/.test($('equipOvl').innerHTML), 'abre a ficha do aparelho');
ok(/Calibração sem registro/.test($('equipOvl').innerHTML), 'ficha mostra o que falta');
ok(salvos > 0 && c.localStorage.getItem('agracta-equip-v1').indexOf('PL-0101') >= 0, 'grava no aparelho e chama a sincronização');
c.equipCadastrar();
preencher({ nome: 'Outro', tipo: 'balanca', patrimonio: 'pl-0101' });
ok(/Já existe um equipamento com esse patrimônio/.test($('agFormErr').textContent), 'patrimônio repetido é recusado');

console.log('\n2. Registros');
c.equipRegistrar(id, 'calibracao');
preencher({ data: '2026-11-01', resultado: 'conforme', certificado: 'CAL-77' });
let eq = c.equipPorId(id);
ok(eq.eventos.some(e => e.tipo === 'calibracao' && e.certificado === 'CAL-77' && e.nome === 'Técnico Teste'), 'calibração gravada com autor');
ok(/vencida em 01\/12\/2026/.test($('equipOvl').innerHTML), 'calibração de 30 dias feita em 01/11 aparece vencida');
c.equipRegistrar(id, 'calibracao');
preencher({ data: '2026-12-30', resultado: 'conforme' });
ok(/não chegou/.test($('agFormErr').textContent), 'data futura recusada');
c.equipVoltar();
ok(/Pendente/.test($('equipOvl').innerHTML), 'lista mostra o aparelho pendente');
c.equipAbrir(id);
const calId = c.equipPorId(id).eventos.filter(e => e.tipo === 'calibracao')[0].id;
c.equipAnular(id, calId);
preencher({ motivo: '' });
ok(/Preencha: Motivo/.test($('agFormErr').textContent), 'anular pede motivo');
preencher({ motivo: 'Data errada' });
ok(c.equipPorId(id).eventos.filter(e => e.id === calId)[0].anulado.motivo === 'Data errada', 'registro anulado com motivo, não apagado');
ok(/Anulado: Data errada/.test($('equipOvl').innerHTML), 'e aparece riscado na ficha');
c.equipRegistrar(id, 'calibracao');
preencher({ data: '2026-11-02', resultado: 'conforme', certificado: 'CAL-78' });
c.fecharEquipamentos();

console.log('\n3. Na aplicação: avisa e nunca trava');
const study = { id: 'S1', codigo: 'EST-EQ', tratamentos: [{ id: 'T1' }], numRepeticoes: 2, avaliacoes: [],
  aplicacoes: [{ id: 'A1', data: '2026-12-19', bbch: '', obs: '' }] };
c.data = { Q1: { nome: 'Q1', estudos: [study] } };
c.curV = 'Q1'; c.curSid = 'S1';
/* sem ficha: a folha de sempre */
const guard = c.EQUIP; c.EQUIP = {}; c.EQUIP_TS = {};
c.openStudyEditAplicacao('A1');
ok($('aeCond_equipamento') && !$('aeEquipId'), 'sem ficha cadastrada, só o campo de texto de sempre');
$('aeCond_equipamento').value = 'Costal do vizinho'; c._aplCondManual($('aeCond_equipamento'));
c.saveAplicacao();
ok(study.aplicacoes[0].condicoes.equipamento === 'Costal do vizinho' && !study.aplicacoes[0].condicoes.equipamentoId, 'salva sem exigir ficha');
c.closeEventEdit && c.closeEventEdit();
/* com ficha vencida */
c.EQUIP = guard;
study.aplicacoes.push({ id: 'A2', data: '2026-12-19', bbch: '', obs: '' });
c.openStudyEditAplicacao('A2');
ok($('aeEquipId'), 'com ficha cadastrada, aparece a escolha do aparelho');
$('aeEquipId').value = id; c.equipEscolher($('aeEquipId'));
ok(/Aviso: Calibração vencida em 02\/12\/2026/.test($('aeEquipAviso').innerHTML), 'avisa que a calibração venceu');
ok($('aeCond_equipamento').value === 'Costal CO₂ 1 (PL-0101)', 'preenche o campo Equipamento');
c.saveAplicacao();
const a2 = study.aplicacoes.find(a => a.id === 'A2');
ok(a2.condicoes && a2.condicoes.equipamentoId === id, 'salva mesmo vencido, com o id do aparelho');
ok(a2.condicoes.equipamentoFicha.estado === 'nao_apto' && a2.condicoes.equipamentoFicha.certificado === 'CAL-78', 'e o retrato do dia: estado e certificado');
ok(alerts.length === 0, 'nenhum alerta travou o registro');
c.closeEventEdit && c.closeEventEdit();
/* uso aparece na ficha */
c.abrirEquipamentos(id);
ok(/EST-EQ/.test($('equipOvl').innerHTML), 'a ficha lista a aplicação em que o aparelho foi usado');
ok(c.equipPodeExcluir(id) === false, 'aparelho com uso não pode ser excluído (vira Baixado)');

console.log('\n' + n + ' verificações ok');
