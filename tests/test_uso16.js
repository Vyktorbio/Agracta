/* Uso 16 (14/12/2026): configuração do drone entra na aplicação registrada
 * direto, aviso quando falta, dose com unidade, casas decimais das médias.
 *
 * Rodar: node tests/test_uso16.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; console.log('  ok    ' + m); }

console.log('\n1. Rascunho do drone por estudo, só configuração');
const store = {};
const win = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } };
win.window = win; win.todayISO = () => '2026-12-14';
vm.createContext(win);
vm.runInContext(fs.readFileSync('calculadora-drone.js', 'utf8'), win);
store['agracta-calc-drone-' + JSON.stringify(['QA1', 's1'])] = JSON.stringify({ minimumOperatingMl: '1000', tankCapacity: '40', speed: '20', width: '3', observedFlow: '1', swathConfirmed: true, open: true, _dia: '2026-12-14' });
const c = win.calcDroneConfigDe('QA1', 's1');
ok(c.minimumOperatingMl === '1000' && c.speed === '20' && c.width === '3', 'configuração digitada para o estudo volta');
ok(!('observedFlow' in c) && !('swathConfirmed' in c) && !('open' in c), 'vazão medida e faixa validada não entram (conferência do dia)');
ok(JSON.stringify(win.calcDroneConfigDe('QA1', 'outro')) === '{}', 'outro estudo: nada');

console.log('\n2. Aplicação registrada direto');
const app = fs.readFileSync('app.js', 'utf8');
function pega(nome) { const i = app.indexOf('function ' + nome + '('); let d = 0, j = app.indexOf('{', i); for (; j < app.length; j++) { if (app[j] === '{') d++; else if (app[j] === '}' && --d === 0) break; } return app.slice(i, j + 1); }
ok(/drone:\(typeof calcDroneConfigDe==='function'\?calcDroneConfigDe\(qid,study\.id\):\{\}\)/.test(pega('calcConfigDoEstudo')), 'a memória derivada do estudo leva a configuração do drone');
ok(!/calcDroneConfigDe/.test(pega('calcConfigDoEstudoLab')), 'bancada não');
const her = app.slice(app.indexOf('O que vai ser aplicado'), app.indexOf('O que vai ser aplicado') + 4000);
ok(/O drone deste estudo ainda não tem configuração de voo/.test(her) && /_cm==null/.test(her), 'sem carga mínima: aviso no formulário da aplicação');
ok(/_doseComUnidade\(study,t\.dose\)/.test(her), 'dose com unidade na lista');
const dcu = new Function('doseTextoDe', pega('_doseComUnidade') + '; return _doseComUnidade;')((st, d) => d + ' L/ha');
ok(dcu({}, '0,5') === '0,5 L/ha' && dcu({}, '') === '—', '"0,5" vira "0,5 L/ha"; vazio, "—"');

console.log('\n3. Médias com a casa da escala');
ok(/var _casasM=_maxM<10\?2:1;/.test(app) && /nf\(val,_casasM\)/.test(app) && /nf\(erro,_casasE\(erro\)\)/.test(app), 'nota de 0 a 1 não vira "0,8" para todos nem erro "±0"');

console.log('\n' + n + ' ok');
