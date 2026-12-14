/* Planejar o ensaio no mapa antes do protocolo (14/12/2026): desenho das
 * parcelas sobre a quadra, cabe/não cabe, contas do drone, e "Criar estudo com
 * este desenho" levando croqui e configuração do drone para o estudo novo.
 *
 * Rodar: node tests/test_planejar_campo.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; console.log('  ok    ' + m); }
const app = fs.readFileSync('app.js', 'utf8');
const idx = fs.readFileSync('index.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
const pc = fs.readFileSync('planejar-campo.js', 'utf8');
const cd = fs.readFileSync('calculadora-drone.js', 'utf8');

console.log('\n1. Contas do drone');
const ctx = { console, localStorage: { getItem: () => null, setItem: () => {} } };
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['vendor/aplicacao-core.js', 'vendor/biocalc-campo-core.js', 'vendor/drone-core.js'])
  vm.runInContext(fs.readFileSync(f, 'utf8').replace(/typeof module==='object'&&module\.exports/g, 'false'), ctx, { filename: f });
ctx.esc = (s) => String(s);
ctx.newStudy = () => ({ id: 'x', tratamentos: [], numRepeticoes: 4, protocolo: {} });
ctx.newTratamento = (i) => ({ id: 'T' + i, volume: '' });
vm.runInContext(pc, ctx, { filename: 'planejar-campo.js' });
const C = ctx._planoContas;
const base = { trat: 6, reps: 4, larg: 3, comp: 8, rate: 10, width: 5, speed: 10, minFlow: 1, maxFlow: 24, tankCapacity: 40, minimumOperatingMl: 1000 };
let h = C.leituraDrone(base);
ok(/1 de 5 m · sobram 2 m de faixa/.test(h), 'parcela de 3 m com faixa de 5 m: 1 passada e 2 m de sobra');
ok(/Parcela de 5 m de largura encaixa exato/.test(h), 'sugere a largura de parcela que casa com a faixa');
ok(/abaixo do mínimo da máquina \(1 L\/min\)\. Voe a 12 km\/h ou mais/.test(h), 'vazão abaixo do mínimo diz a velocidade que resolve');
ok(/a partir de 12 km\/h/.test(h) && !/288/.test(h), 'velocidade sem teto absurdo quando a vazão máxima não limita');
ok(/24 mL na parcela · 40 mL na faixa voada/.test(h), 'calda útil e calda voada por parcela');
ok(/prepare 1000 mL pela carga mínima/.test(h) && /sobra 840 mL/.test(h), 'carga mínima maior que o gasto do tratamento é avisada');
h = C.leituraDrone(Object.assign({}, base, { larg: 5, speed: 14 }));
ok(/encaixa exato/.test(h) && !/abaixo do mínimo/.test(h), 'parcela de 5 m a 14 km/h: sem alerta de faixa nem de vazão');
h = C.leituraDrone(Object.assign({}, base, { rate: '' }));
ok(/Informe a taxa e a faixa/.test(h), 'sem taxa: pede o dado em vez de calcular');
h = C.leituraDrone(Object.assign({}, base, { larg: 5, speed: 14, tankCapacity: 0.1, minimumOperatingMl: 0 }));
ok(/cargas por tratamento/.test(h), 'preparo maior que o tanque pede cargas separadas');

console.log('\n2. Cabe na quadra');
const quad = [[0, 0], [0, 1], [1, 1], [1, 0]];
ok(C.dentro(0.5, 0.5, quad) && !C.dentro(1.5, 0.5, quad), 'ponto dentro/fora do polígono');
const r = C.rascunho(base);
ok(r.tratamentos.length === 6 && r.numRepeticoes === 4 && r.protocolo.tamanhoParcela === '8x3 m' && r.metodoAplicacao === 'drone', 'rascunho com tratamentos, repetições, parcela e drone');

console.log('\n3. Ligações');
ok(/function abrirCroquiEditor\(qid,sid,draft\)/.test(app) && /function _croquiEstudoEd\(\)/.test(app), 'o editor de croqui aceita um estudo-rascunho');
ok(/_croquiEdit\.draft && typeof window\.planoAtualizar==='function'/.test(app), 'redesenho atualiza a leitura do planejamento');
ok(/onclick="planejarEnsaio\(/.test(app) && /isQuadraLab\(id\)\?'':'<button class="studies-add" onclick="planejarEnsaio/.test(app), 'botão "Planejar" na quadra de campo (não no laboratório)');
ok(/var _plDr=s\._planoDrone; delete s\._planoDrone;/.test(app), 'configuração do drone só grava quando o estudo é salvo e não fica no estudo');
ok(/window\.calcDroneConfigGravar=function/.test(cd) && /CONFIG\.forEach\(function\(f\)\{ if\(conf\[f\]/.test(cd), 'calculadora grava só campos de configuração');
ok(/planejar-campo\.js\?v=\d+/.test(idx) && /planejar-campo\.js\?v=\d+/.test(sw), 'arquivo no index e no cache offline');
ok(/workingStudy\.croqui=croqui;/.test(pc) && /fonte:'mao'/.test(pc), 'estudo nasce com o croqui posicionado e a procedência da âncora');

ok(/function procurarLugar\(st,pos,qid\)/.test(pc) && /procurarLugar\(_croquiEdit\.draft,_croquiEdit\.pos,qid\);/.test(pc), 'o plano nasce num lugar livre da quadra quando o meio está ocupado');

console.log('\n4. Estudo finalizado');
ok(/estudoFinalizado\(study\)&&study\.estatisticaFinal\)\{[\s\S]{0,200}'Congelada · '/.test(app), 'etapa Análise do finalizado: "Congelada", não "Calculando"');
ok(/_nP\(progresso\.parciais,'parcial','parciais'\)/.test(app), '"1 parcial", não "1 parciais"');

console.log('\n' + n + ' ok');
