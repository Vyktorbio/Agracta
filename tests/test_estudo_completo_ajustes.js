/* O que o estudo completo de demonstração achou (20/12/2026), trancado aqui.
 * Rodar: node tests/test_estudo_completo_ajustes.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }
function fatia(fonte, ini, fim) {
  const i = fonte.indexOf(ini), j = fonte.indexOf(fim, i + ini.length);
  assert.ok(i >= 0 && j > i, 'não achei o trecho ' + ini);
  return fonte.slice(i, j);
}
const ler = f => fs.readFileSync(f, 'utf8');

/* Assinar é deliberado: o foco abre em Cancelar. */
{
  const bpl = ler('modulos/registro-bpl.js'), html = ler('index.html');
  const abrir = fatia(bpl, 'function openRubrica(', 'function _rubricaClose(');
  ok(/getElementById\('rubricaCancelar'\)/.test(abrir) && !/getElementById\('rubricaAssinar'\)/.test(abrir), 'o diálogo de assinatura abre com o foco em Cancelar');
  ok(/id="rubricaCancelar" onclick="rubricaSkip\(\)"/.test(html), 'o botão Cancelar tem o id que o foco procura');
}

/* Sobrevivência no tempo só para variável de morte. */
{
  const fonte = ler('modulos/estatistica-estudo.js');
  const corpo = fatia(fonte, 'function _bioestatJobsTempo(', 'function _bioestatEstadoResultado(');
  const re = new Function('return ' + /var MORTE=(\/[^\n]+\/i);/.exec(corpo)[1])();
  ok(re.test('Mortalidade') && re.test('Insetos mortos') && re.test('Knockdown') && re.test('Sobrevivência'), 'mortalidade, mortos, knockdown e sobrevivência viram tempo');
  ok(!re.test('Folíolos com pústula') && !re.test('Incidência') && !re.test('Plantas com sintoma'), 'incidência não vira "mortalidade no tempo"');
}

/* Data em que o protocolo não avalia a variável não entra na série. */
{
  const codigo = fatia(ler('modulos/estatistica-estudo.js'), 'function _protocoloNaoAvalia(', 'function _pranchaDatas(');
  const c = {}; vm.createContext(c); vm.runInContext(codigo, c);
  const st = { avaliacaoProtocolo: { variaveis: [{ nome: 'Sev', datas: ['2026-12-01', '2026-12-15'] }, { nome: 'Fito' }] } };
  ok(c._protocoloNaoAvalia(st, { data: '2026-12-08' }, 'Sev') === true, 'data fora da lista do protocolo: não avalia');
  ok(c._protocoloNaoAvalia(st, { data: '2026-12-15' }, 'Sev') === false, 'data da lista: avalia');
  ok(c._protocoloNaoAvalia(st, { data: '2026-12-08' }, 'Fito') === false, 'variável sem lista de datas: todas');
  ok(c._protocoloNaoAvalia(st, { data: '2026-12-08', protocoloIgnorar: true }, 'Sev') === false, 'avaliação que ignora o protocolo: avalia');
  ok(c._protocoloNaoAvalia({}, { data: 'x', varcfg: { Sev: { naoAvaliar: true } } }, 'Sev') === true, 'a marca gravada na avaliação vale');
}

/* Padrão de referência não é "testemunha com produto". */
{
  const P = require('../vendor/protocolo-core.js');
  const st = { tratamentos: [
    { id: 'T1', produto: 'Testemunha', dose: '', testemunha: true },
    { id: 'T2', produto: 'Produto X', dose: '1 L/ha' },
    { id: 'T3', produto: 'Produto X', dose: '2 L/ha' },
    { id: 'T4', produto: 'Padrão Y', dose: '0,5 L/ha', testemunha: true, papelControle: 'positivo' }], testemunha: 'T1', numRepeticoes: 4 };
  const ach = (P.verificar(st) || []).filter(a => a.codigo === 'testemunha-com-produto');
  ok(!ach.some(a => (a.tratamentos || []).indexOf('T4') >= 0), 'o padrão de referência não aparece como testemunha com produto');
}
console.log('Estudo completo, ajustes: ' + n + ' verificações ok.');
