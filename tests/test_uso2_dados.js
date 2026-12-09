/* Segundo uso exaustivo (09/12/2026) — dados errados gravados.
 *
 * Cada caso aqui é um dado que o app GRAVAVA errado, ou deixava gravar, e que
 * depois saía errado no relatório, na trilha ou na estatística:
 *   #48 plantio em texto "dd/mm/aaaa" disparava "aplicação antes do plantio";
 *   #31 trilha da correção de aplicação com data ISO e o motivo duas vezes;
 *   #33 "Tratamentos/Protocolo modificados" sem dizer o que mudou;
 *   #21 planilha-modelo vazia gravava Código = "Diretor de Estudo:";
 *   #59 fila de nematologia aceitava entrega antes da entrada, sem leitura;
 *   #67 cada abertura gravava uma cópia idêntica e empurrava as importantes;
 *   #37 um "1" entre nove zeros interrompia o lançamento como valor suspeito;
 *   #43 "p=<0,001";
 *   #28 rótulo cru "__forense__|var" no estado dos cálculos.
 *
 * Rodar: node tests/test_uso2_dados.js
 */
'use strict';
const assert = require('assert');
const c = require('./state-harness.cjs').createContext();
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };

console.log('\n#48 plantio em ISO');
ok(c._plantioISO('05/10/2026') === '2026-10-05', 'dd/mm/aaaa vira ISO');
ok(c._plantioISO('2026-10-05') === '2026-10-05', 'ISO fica como está');
ok(c._plantioISO('') === '', 'vazio continua vazio');
ok(c.studyPlantio({ plantio: '' }, { plantio: '01/09/2026' }) === '2026-09-01', 'plantio herdado da quadra também sai em ISO');

console.log('\n#31 trilha da aplicação em BR');
ok(c._aplValorBR('2026-12-01') === '01/12/2026', 'data ISO vira dd/mm/aaaa');
ok(c._aplValorBR('2.5') === '2,5' && c._aplValorBR('') === '(vazio)', 'número com vírgula, vazio explícito');

console.log('\n#33 de→para de tratamentos');
const antes = [{ id: 'T1', produto: 'Testemunha', dose: '' }, { id: 'T5', produto: 'AGX', dose: '1 L/ha', metodo: 'costal' }, { id: 'T6', produto: 'Velho', dose: '2' }];
const depois = [{ id: 'T1', produto: 'Testemunha', dose: '' }, { id: 'T5', produto: 'AGX', dose: '2 L/ha', metodo: 'drone' }, { id: 'T7', produto: 'Novo', dose: '3' }];
const dif = c._tratDiferencas(antes, depois);
ok(dif.some(x => /T5 dose: "1 L\/ha" → "2 L\/ha"/.test(x)), 'dose de→para');
ok(dif.some(x => /T5 método: "costal" → "drone"/.test(x)), 'método de→para');
ok(dif.some(x => /T7 incluído/.test(x)) && dif.some(x => /T6 removido/.test(x)), 'incluído e removido');
ok(!dif.some(x => /^T1/.test(x)), 'tratamento igual não aparece');

console.log('\n#21 rótulo não é valor');
const rows = [['Número de Estudo:', '', 'Diretor de Estudo:', ''], ['Cultivar:', 'BRS 284']];
ok(c._protoValue(rows, ['numero de estudo']) === '', 'código vazio não vira "Diretor de Estudo:"');
ok(c._protoValue(rows, ['cultivar']) === 'BRS 284', 'valor de verdade continua lido');

console.log('\n#59 fila de nematologia');
const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const ontem = new Date(Date.now() - 86400000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const a = { matriz: 'Solo', entrada: hoje, extracao: '', leitura: '', entrega: '' };
ok(/antes de entrada/.test(c.nemValidaData(a, 'extracao', ontem)), 'extração antes da entrada é recusada');
ok(/sem leitura/i.test(c.nemValidaData({ entrada: ontem, extracao: ontem }, 'entrega', hoje)), 'entrega sem leitura é recusada');
ok(/sem resultado/i.test(c.nemValidaData({ entrada: ontem, extracao: ontem, leitura: hoje }, 'entrega', hoje)), 'entrega sem resultado é recusada');
ok(c.nemValidaData({ entrada: ontem, extracao: ontem, leitura: hoje, resultado: 120 }, 'entrega', hoje) === '', 'caminho completo passa');
ok(/ainda não chegou/.test(c.nemValidaData({}, 'entrada', '2999-01-01')), 'data futura é recusada');
ok(c.nemProblemas({ entrada: '2026-12-09', extracao: '2026-12-01', leitura: '', entrega: '2026-12-05' }).length >= 2, 'amostra gravada fora de ordem aparece como problema');
ok(c.nemProblemas({ entrada: ontem, extracao: ontem, leitura: hoje, entrega: hoje, resultado: 3 }).length === 0, 'amostra certa não tem problema');

console.log('\n#37 contagem com muitos zeros');
ok(c._avSubOutlierInfo([0, 0, 0, 0, 0, 0, 0, 0, 0, 1]) === null, 'um 1 entre nove zeros não é suspeito');
ok(c._avSubOutlierInfo([2, 3, 2, 3, 2, 300]) !== null, 'um 300 entre 2 e 3 continua suspeito');

console.log('\n#43 e #28 textos dos cálculos');
ok(c._pTxt('<0,001') === 'p<0,001' && c._pTxt('0,04') === 'p=0,04', 'p<0,001 sem "="');
ok(c._bioJobRotulo({ avaliacoes: [] }, '__forense__|Mortalidade') === 'Triagem ao longo do tempo · Mortalidade', 'job forense com nome legível');
ok(c._bioJobRotulo({ avaliacoes: [] }, '__tempo__|Mortalidade') === 'Mortalidade no tempo · Mortalidade', 'job de tempo com nome legível');

console.log('\n#67 contagem do backup inclui laboratórios');
const cnt = c._safetyCounts({ data: { __config: {}, Q1: {}, Q2: {}, Lab_A: {}, Lab_B: {} }, qgeo: { Q1: {}, Q2: {} } });
ok(cnt.quadras === 4, '4 locais, não 2');

console.log('\n' + n + ' verificações ok');
