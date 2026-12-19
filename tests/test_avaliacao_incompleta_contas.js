/* AVALIAÇÃO INCOMPLETA FORA DAS CONTAS (rodada da 4.7.8)
 *
 * Uma AV 2 com metade das notas entrava na AACPD, o ranking escolhia justamente
 * essa data e a exportação para o ARM levava tudo sem avisar. Agora:
 *  - _avNotasFaltando mede a grade (a mesma régua da folha de gráficos);
 *  - a AACPD deixa a data incompleta de fora e diz quantas ficaram;
 *  - o ranking usa a última leitura completa e diz qual pulou;
 *  - sem nenhuma completa, o ranking marca "(incompleta)".
 *
 *   node tests/test_avaliacao_incompleta_contas.js
 */
'use strict';
const assert = require('assert');
const c = require('./state-harness.cjs').createContext();
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };
function av(id, data, notas){
  return { id, data, variaveis:['Severidade'], tipos:{Severidade:'pct'}, notas };
}
function grade(vals){ const o = {}; ['T1','T2','T3'].forEach((t, i) => { for (let r = 1; r <= 2; r++) { const v = vals[i][r-1]; if (v != null) o[c._avRowKey(t, r)] = { Severidade: v }; } }); return o; }
const s = c.normalizeStudy({ id:'INC', codigo:'INC', desenho:'dbc', numRepeticoes:2, testemunha:'T1',
  tratamentos:[{id:'T1',testemunha:true,produto:'Testemunha'},{id:'T2',produto:'A'},{id:'T3',produto:'B'}],
  aplicacoes:[{id:'AP1',data:'2026-11-01'}],
  avaliacoes:[
    av('A1','2026-11-10',grade([[20,22],[10,12],[15,14]])),
    av('A2','2026-11-20',grade([[40,44],[18,20],[30,28]])),
    av('A3','2026-11-30',grade([[60,null],[5,null],[50,null]]))
  ] });
const [a1, a2, a3] = s.avaliacoes;

console.log('\nRégua da grade');
ok(c._avNotasFaltando(s, a2, 'Severidade') === 0, 'AV 2 completa');
ok(c._avNotasFaltando(s, a3, 'Severidade') === 3, 'AV 3 com 3 notas faltando');
ok(c._avIncompletas(s, 'Severidade').map(a => a.id).join() === 'A3', 'só a AV 3 é incompleta');

console.log('\nAACPD');
const aud = c.studyAudpcHtml(s);
ok(/2 datas/.test(aud), 'a AACPD usa só as duas datas completas');
ok(/1 avaliação incompleta ficou fora da AACPD/.test(aud), 'e diz que uma ficou de fora');

console.log('\nRanking');
const rk = c.studyChartsHtml(s, null);
ok(/ranking em 20\/11\/2026/.test(rk), 'o ranking usa a última leitura completa (20/11)');
ok(/30\/11\/2026 está incompleta/.test(rk), 'e diz qual leitura pulou');
const so = c.normalizeStudy(JSON.parse(JSON.stringify(s))); so.avaliacoes = [so.avaliacoes[2]];
ok(/\(incompleta\)/.test(c.studyChartsHtml(so, null)), 'sem leitura completa, ranqueia a incompleta e marca');
console.log('\n' + n + ' verificações ok');
