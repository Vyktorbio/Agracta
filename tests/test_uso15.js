/* Uso 15 (14/12/2026): drone x costal não é duplicata, método no ranking,
 * pote da bancada com a mesma dose em produtos diferentes, crédito do mapa
 * por cima da agenda.
 *
 * Rodar: node tests/test_uso15.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const P = require('../vendor/protocolo-core.js');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; console.log('  ok    ' + m); }
const comp = (nome, v, u) => ({ nome, valor: v, unidade: u });
const iguais = (st) => P.verificar(st).filter(a => a.codigo === 'tratamentos-iguais');

console.log('\n1. Mesma receita por outro método ou outro volume não é duplicata');
const base = (a, b) => ({ numRepeticoes: 4, metodoPorTratamento: true, tratamentos: [
  { id: 'T1', produto: 'Testemunha', dose: '', testemunha: true },
  Object.assign({ id: 'T2', componentes: [comp('Produto A', 0.5, 'L/ha')] }, a),
  Object.assign({ id: 'T3', componentes: [comp('Produto A', 0.5, 'L/ha')] }, b)] });
ok(iguais(base({ volume: '10', aplicacao: { metodo: 'drone' } }, { volume: '150', aplicacao: { metodo: 'co2' } })).length === 0, 'drone 10 L/ha x costal 150 L/ha: dois tratamentos');
ok(iguais(base({ aplicacao: { metodo: 'drone' } }, { aplicacao: { metodo: 'co2' } })).length === 0, 'só o método muda: dois tratamentos');
ok(iguais(base({ volume: '100' }, { volume: '200' })).length === 0, 'só o volume de calda muda: dois tratamentos');
ok(iguais(base({ volume: '150', aplicacao: { metodo: 'co2' } }, { volume: '150', aplicacao: { metodo: 'co2' } })).length === 1, 'tudo igual continua apontado');

const app = fs.readFileSync('app.js', 'utf8');
function pega(nome) { const i = app.indexOf('function ' + nome + '('); let d = 0, j = app.indexOf('{', i); for (; j < app.length; j++) { if (app[j] === '{') d++; else if (app[j] === '}' && --d === 0) break; } return app.slice(i, j + 1); }

console.log('\n2. Pote da bancada');
const dose = new Function('doseTextoDe', pega('_tratDoseCurta') + '; return _tratDoseCurta;')((st, d) => d + ' kg/ha');
const ent = { tratamentos: [
  { id: 'T1', produto: 'Testemunha', dose: '', testemunha: true },
  { id: 'T2', produto: 'Metaldeído 3% GR', dose: '5' },
  { id: 'T3', produto: 'Metaldeído 3% GR', dose: '10' },
  { id: 'T4', produto: 'Fosfato férrico 1% GR', dose: '10' }] };
ok(dose(ent, 'T2') === '5 kg/ha', 'dose única: só a dose');
ok(dose(ent, 'T3') === 'Metaldeído 10 kg/ha' && dose(ent, 'T4') === 'Fosfato 10 kg/ha', 'mesma dose em produtos diferentes: o produto vem na frente');
ok(dose(ent, 'T1') === '', 'testemunha sem rótulo de dose');
const serie = { tratamentos: [{ id: 'T2', produto: 'A', dose: '1' }, { id: 'T3', produto: 'A', dose: '1' }] };
ok(dose(serie, 'T2') === '1 kg/ha', 'mesmo produto e dose (drone x costal): só a dose');

console.log('\n3. Ranking e agenda');
ok(/studyMetodosVariam\(study,qid\)\) _mt=APLIC_METODOS_CURTO\[tratMetodo\(study,qid,t\)\]/.test(pega('studyChartsHtml')), 'ranking ganha o método quando drone e costal convivem');
ok(/body:has\(\.today-overlay\.open\) \.leaflet-control-attribution\{visibility:hidden\}/.test(fs.readFileSync('ui-campo.css', 'utf8')), 'crédito do mapa some com a agenda aberta');

console.log('\n' + n + ' ok');
