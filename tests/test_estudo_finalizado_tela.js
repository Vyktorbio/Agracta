'use strict';
/* Estudo finalizado na ficha (validação 23/12, OBS-K): o cartão do fluxo dizia
 * "Próxima ação: Prévia atrasada 1d" e as aplicações e avaliações mostravam o
 * × de excluir. Finalizado é somente leitura.
 *
 * Rodar: node tests/test_estudo_finalizado_tela.js
 */
const assert = require('node:assert/strict');
const fs = require('fs');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ok   ' + m); };

const c = require('./state-harness.cjs').createContext();
c.todayISO = () => '2026-12-23';
for (const [k, f] of [['AvaliacaoCore', 'avaliacao-core'], ['PendenciasCore', 'pendencias-core'], ['AgendaCore', 'agenda-core']]) c[k] = require('../vendor/' + f + '.js');
const st = {
  id: 'S1', codigo: 'FIN-01', tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'A', dose: '1 L/ha' }],
  numRepeticoes: 2, numAplicacoes: 2, dataInicio: '2026-12-01', intervaloDias: 7,
  aplicacoes: [{ id: 'A1', data: '2026-12-01' }],
  avaliacoes: [{ id: 'V1', data: '2026-12-01', variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: {} }],
  finalizacao: { em: '2026-12-23T03:14:00.000Z', nome: 'Técnico A', por: 'a@x.com' }
};
c.data = { Q1: { nome: 'Q1', estudos: [st] } };
c.curV = 'Q1'; c.curSid = 'S1'; c.QLOCAL = {}; c.LOCAIS = {};
const grava = () => { try { c.localStorage.setItem('iracema-v7', JSON.stringify(c.data)); } catch (e) {} };
grava();

const fluxo = c._studyWorkflowHtml('Q1', 'S1', c.data.Q1.estudos[0]);
ok(/Estudo finalizado/.test(fluxo) && /Somente leitura/.test(fluxo), 'cartão do fluxo diz "Estudo finalizado · Somente leitura"');
ok(!/Próxima ação/.test(fluxo) && !/atrasada/.test(fluxo) && !/Registrar aplicação/.test(fluxo), 'sem "Próxima ação", atraso nem botão de registrar');
ok(/Técnico A/.test(fluxo) && /reabra com motivo/.test(fluxo), 'diz quem finalizou e como mudar');

const aberto = JSON.parse(JSON.stringify(st)); delete aberto.finalizacao; aberto.id = 'S2';
c.data.Q1.estudos.push(aberto); grava();
ok(/Próxima ação/.test(c._studyWorkflowHtml('Q1', 'S2', c.data.Q1.estudos[1])), 'estudo em andamento continua com "Próxima ação"');

const ficha = fs.readFileSync('modulos/ficha-estudo.js', 'utf8');
ok(/if\(!_fin\) h\+='<button class="evento-del" onclick="removeAplicacao\(/.test(ficha), 'aplicação: × de excluir só fora de estudo finalizado');
ok(/if\(!_fin\) h\+='<button class="evento-del" onclick="removeAvaliacaoV2\(/.test(ficha), 'avaliação: × de excluir só fora de estudo finalizado');
console.log('\nEstudo finalizado na tela: ' + n + ' ok');

/* Calculadora com protocolo aprovado: depois do OK da emenda (campo do app),
   a unidade declarada é gravada e entra na trilha. Antes ficava só na memória. */
{
  const d = require('./state-harness.cjs').createContext();
  const est = { id: 'S9', codigo: 'CALC-01', tratamentos: [{ id: 'T1', testemunha: true }, { id: 'T2', produto: 'A', dose: '1' }], numRepeticoes: 2, aplicacoes: [], avaliacoes: [], audit: [] };
  d.data = { Q9: { nome: 'Q9', estudos: [est] } };
  d._calcSel = { qid: 'Q9', sid: 'S9' };
  let salvos = 0; d.save = () => { salvos++; };
  d._calcRenderShell = () => {}; d.cloudSaveSoon = () => {}; d._papelPermite = () => true; d._bloqueadoPorFinalizacao = () => false;
  d.ProtocoloVivoCore = { info: () => ({ aprovado: true, versao: 1 }), retrato: (s) => ({ u: s.doseUnidade || null }),
    diferencas: (a, b) => (a.u === b.u ? [] : [{ campo: 'doseUnidade' }]), textoDiferenca: () => 'unidade da dose',
    emendar: () => ({ n: 1, versaoDe: 1, versaoPara: 2, mudancas: [{}] }) };
  d.prompt = () => 'Unidade faltava no protocolo';
  d.calcConfirmarUnidadeDose('mL/ha');
  const s9 = d.data.Q9.estudos[0];
  ok(s9.doseUnidade === 'mL/ha' && salvos >= 1, 'protocolo aprovado: depois do OK da emenda a unidade é gravada');
  ok(s9.audit.some((e) => e.action === 'Emenda ao protocolo') && s9.audit.some((e) => e.action === 'Unidade da dose declarada'), 'e a trilha tem a emenda e a unidade declarada');
  d.prompt = () => null; salvos = 0; s9.doseUnidade = 'mL/ha';
  d.calcConfirmarUnidadeDose('L/ha');
  ok(d.data.Q9.estudos[0].doseUnidade === 'mL/ha' && salvos === 0, 'cancelar a emenda não muda nem grava');
  console.log('Calculadora com emenda: ok');
}
