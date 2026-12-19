/* SORTEIO DA SUBDIVIDIDA E DO QUADRADO LATINO É ALEATÓRIO (rodada da 4.7.8)
 *
 * Na subdividida 4×4 os blocos saíam alternando T1–T4 e T4–T1: as sementes de
 * cada bloco eram vizinhas no mesmo gerador, que mistura mal sementes
 * próximas. Em 4.000 estudos só 12 das 64 ordens possíveis de dois blocos
 * apareciam. Aqui:
 *  - a parcela principal é sorteada dentro de cada bloco e a subparcela dentro
 *    de cada parcela principal, de forma independente (as 64 combinações de
 *    dois blocos aparecem, perto de 1/64 cada);
 *  - o sorteio continua sendo o delineamento (subparcelas juntas);
 *  - a semente fica registrada e refaz o mesmo sorteio;
 *  - no quadrado latino, cada tratamento cai em cada casa com frequência
 *    perto de 1/t.
 *
 *   node tests/test_sorteio_subdividida.js
 */
'use strict';
const assert = require('assert');
const c = require('./state-harness.cjs').createContext();
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };
const sub = id => c.normalizeStudy({ id, desenho:'subdividida', numRepeticoes:2, avaliacoes:[], aplicacoes:[],
  fatoresSub:{a:'Cultivar', b:'Fungicida'},
  tratamentos:[{id:'T1',nivelA:'A',nivelB:'sem'},{id:'T2',nivelA:'A',nivelB:'com'},{id:'T3',nivelA:'B',nivelB:'sem'},{id:'T4',nivelA:'B',nivelB:'com'}] });
const bloco = (rz, r) => rz.ordem.filter(p => p.rep === r).sort((a, b) => a.parcela - b.parcela).map(p => p.tratId.slice(1)).join('');

console.log('\nSubdividida 2×2 em 2 blocos, 4.000 estudos');
const cont = {}; let N = 4000, desenhoOk = true;
for (let i = 0; i < N; i++) {
  const s = sub('EST-' + i), rz = c.buildRandomizacao(s);
  if (c._rzConfereDesenho(s, rz.ordem)) desenhoOk = false;
  const k = bloco(rz, 1) + '/' + bloco(rz, 2); cont[k] = (cont[k] || 0) + 1;
}
ok(desenhoOk, 'todo sorteio mantém as subparcelas juntas na parcela principal');
const combos = Object.keys(cont).length, maior = Math.max(...Object.values(cont)), menor = Math.min(...Object.values(cont));
ok(combos === 64, 'as 64 combinações de ordem dos dois blocos aparecem (' + combos + ')');
ok(maior < N / 64 * 1.6 && menor > N / 64 * 0.4, 'nenhuma combinação domina: de ' + menor + ' a ' + maior + ' (esperado ~' + Math.round(N / 64) + ')');
let iguais = 0; for (const k in cont) { const [a, b] = k.split('/'); if (a === b) iguais += cont[k]; }
ok(Math.abs(iguais / N - 1 / 8) < 0.03, 'bloco 2 repete a ordem do bloco 1 em ~1/8 dos estudos (' + (iguais / N * 100).toFixed(1) + '%)');

console.log('\nSemente registrada');
const s1 = sub('SUB-01'), r1 = c.buildRandomizacao(s1), r2 = c.buildRandomizacao(sub('SUB-01'));
ok(r1.semente != null && r1.gerador, 'o sorteio guarda a semente e o gerador');
ok(JSON.stringify(r1.ordem) === JSON.stringify(r2.ordem), 'a mesma semente refaz o mesmo sorteio');

console.log('\nQuadrado latino 4×4, 4.000 estudos');
const casa = {};
for (let i = 0; i < N; i++) {
  const s = c.normalizeStudy({ id:'QL-' + i, desenho:'dql', avaliacoes:[], aplicacoes:[], tratamentos:[1,2,3,4].map(k => ({id:'T'+k})) });
  c.buildRandomizacao(s).ordem.forEach(p => { if (p.rep === 1 && p.colQL === 1) casa[p.tratId] = (casa[p.tratId] || 0) + 1; });
}
const fr = Object.values(casa).map(x => x / N);
ok(fr.length === 4 && fr.every(f => Math.abs(f - 0.25) < 0.03), 'cada tratamento ocupa a primeira casa em ~1/4 dos estudos (' + fr.map(f => (f * 100).toFixed(0) + '%').join(', ') + ')');

console.log('\nO que já está sorteado não muda sozinho');
const s3 = sub('JA-PLANTADO'); s3.randomizacao = c.buildRandomizacao(s3);
const antiga = JSON.parse(JSON.stringify(s3.randomizacao)); antiga.ordem.forEach(p => { if (p.rep === 1) p.parcela = 5 - p.parcela; });
antiga.ordem.sort((a, b) => a.rep - b.rep || a.parcela - b.parcela);
s3.randomizacao = antiga;
ok(c.ensureStudyRandomizacao(s3) === antiga, 'sorteio salvo e válido continua o mesmo');
console.log('\n' + n + ' verificações ok');
