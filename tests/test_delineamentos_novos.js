/* Quadrado latino (DQL) e parcelas subdivididas: sorteio, croqui, planilha
 * que vai ao motor e a análise rápida do DQL.
 *
 *   node tests/test_delineamentos_novos.js
 *
 * O sorteio tem de SER o delineamento: no quadrado, cada tratamento uma vez em
 * cada linha e em cada coluna; na subdividida, os níveis da subparcela juntos
 * dentro da parcela principal. A análise rápida do DQL confere com o exemplo do
 * propelente de Montgomery (SQ 330 / 68 / 150 / 128).
 */
'use strict';
const assert = require('assert'), fs = require('fs');
const c = require('./state-harness.cjs').createContext();
const C = require('../vendor/croqui-campo-core.js');
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };
const trats = k => Array.from({length:k}, (_, i) => ({ id:'T'+(i+1), produto:'P'+(i+1) }));

console.log('\nQuadrado latino: o sorteio');
for (const t of [3, 4, 5, 6, 8]) {
  const s = c.normalizeStudy({ id:'DQL'+t, desenho:'dql', tratamentos:trats(t), numRepeticoes:2, avaliacoes:[], aplicacoes:[] });
  ok(s.numRepeticoes === t && s.randomizado === true, t+'×'+t+': repetições acompanham os tratamentos e o estudo é sorteado');
  const rz = c.ensureStudyRandomizacao(s);
  ok(rz.ordem.length === t*t && rz.desenho === 'dql', t+'×'+t+': '+(t*t)+' parcelas no sorteio');
  const lin = {}, col = {};
  rz.ordem.forEach(p => { (lin[p.rep] = lin[p.rep] || new Set()).add(p.tratId); (col[p.colQL] = col[p.colQL] || new Set()).add(p.tratId); });
  ok(Object.values(lin).every(x => x.size === t) && Object.keys(lin).length === t, t+'×'+t+': cada tratamento uma vez em cada linha');
  ok(Object.values(col).every(x => x.size === t) && Object.keys(col).length === t, t+'×'+t+': cada tratamento uma vez em cada coluna');
  ok(!c._rzConfereDesenho(s, rz.ordem), t+'×'+t+': a conferência aceita o próprio sorteio');
  const g = C.grade({ tratamentos:t, repeticoes:t, comprimento:5, largura:3, serpentina:true, ordem:rz.ordem });
  const gl = {}, gc = {};
  g.parcelas.forEach(p => { (gl[p.lin] = gl[p.lin] || new Set()).add(p.tratId); (gc[p.col] = gc[p.col] || new Set()).add(p.tratId); });
  ok(g.parcelas.length === t*t && Object.values(gl).every(x => x.size === t) && Object.values(gc).every(x => x.size === t),
     t+'×'+t+': no croqui (com serpentina) nenhum tratamento repete linha nem coluna do terreno');
}
const s2 = c.normalizeStudy({ id:'D2', desenho:'dql', tratamentos:trats(2), avaliacoes:[], aplicacoes:[] });
ok(/3/.test(c.delineamentoPendencia(s2) || ''), 'com 2 tratamentos o quadrado é recusado, com o motivo');
const s5 = c.normalizeStudy({ id:'DQL5', desenho:'dql', tratamentos:trats(5), avaliacoes:[], aplicacoes:[] });
const rz5 = c.ensureStudyRandomizacao(s5);
const torto = rz5.ordem.map(p => Object.assign({}, p));
const a = torto.find(p => p.rep === 1 && p.colQL === 1), b = torto.find(p => p.rep === 1 && p.colQL === 2);
[a.colQL, b.colQL] = [2, 1]; const outro = torto.find(p => p.rep === 2 && p.tratId === a.tratId); outro.tratId = b.tratId;
ok(!!c._rzConfereDesenho(s5, torto), 'sorteio que quebra o quadrado é acusado');
const g2 = C.grade({ tratamentos:5, repeticoes:5, colunas:2, comprimento:5, largura:3, ordem:rz5.ordem });
ok(g2.problemas.some(p => /Quadrado latino/.test(p)), 'croqui em 2 colunas avisa que o quadrado não fica alinhado');

console.log('\nQuadrado latino: a planilha do motor e a análise rápida');
/* Montgomery, propelente de foguete: linhas = lotes, colunas = operadores. */
const Q = [['A24','B20','C19','D24','E24'],['B17','C24','D30','E27','A36'],['C18','D38','E26','A27','B21'],['D26','E31','A26','B23','C22'],['E22','A30','B20','C29','D31']];
const ids = {A:'T1',B:'T2',C:'T3',D:'T4',E:'T5'}, ordem = [], notas = {};
let parcela = 1;
Q.forEach((linha, i) => linha.forEach((cel, j) => {
  const tid = ids[cel[0]], tn = +tid.slice(1);
  ordem.push({ parcela:parcela++, tratId:tid, tratNum:tn, rep:i+1, repLabel:String(i+1), campo:tn+'-'+(i+1), colQL:j+1 });
  notas[tid+'|'+(i+1)] = Number(cel.slice(1));
}));
const est = c.normalizeStudy({ id:'MONT', desenho:'dql', tratamentos:trats(5), avaliacoes:[], aplicacoes:[] });
est.randomizacao = { key:c._studyProtocolKey(est), ordem:ordem, modelo:'gerada', desenho:'dql' };
ok(c.ensureStudyRandomizacao(est).ordem === ordem, 'um quadrado válido salvo não é sorteado de novo');
c._avNota = (av, cel) => notas[cel.tratId+'|'+cel.rep];
c._avSentido = () => 'maior';
const st = c.statDBC(est, {}, 'empuxo');
const perto = (x, y) => Math.abs(x - y) < 1e-6;
ok(perto(st.SSt, 330) && perto(st.SSb, 68) && perto(st.SSc, 150) && perto(st.SSe, 128), 'SQ trat 330, linhas 68, colunas 150, erro 128 (Montgomery)');
ok(st.dfe === 12 && perto(st.F, 82.5/(128/12)), 'erro com (t-1)(t-2) = 12 gl e F = 7,73');
ok(st.letras.T4 === 'a' && st.letras.T2 === 'c' && st.rotuloAnova === 'ANOVA-DQL', 'Tukey com o QM do quadrado: D "a", B "c"');
const ex = c._bioestatDelineamentoExtras(est);
ok(ex.header[0] === 'Coluna' && ex.valores({id:'T1'}, 1)[0] === 'C1' && ex.valores({id:'T1'}, 2)[0] === 'C5', 'a planilha leva a coluna de cada parcela');
ok(c._bioestatDelineamentoPayload(est) === 'dql' && c._bioestatDelineamentoPayload({desenho:'dbc'}) === 'dbc', 'o motor recebe o delineamento');

console.log('\nParcelas subdivididas');
const sub = t => Object.assign({}, t);
const tr = []; let k = 1;
for (const a of ['Cv1','Cv2','Cv3']) for (const b of ['F0','F1','F2','F3']) tr.push({ id:'T'+(k++), nivelA:a, nivelB:b });
const sp = c.normalizeStudy({ id:'SUB', desenho:'subdividida', fatoresSub:{a:'Cultivar', b:''}, tratamentos:tr.map(sub), numRepeticoes:4, avaliacoes:[], aplicacoes:[] });
ok(sp.fatoresSub.a === 'Cultivar' && sp.fatoresSub.b === 'Subparcela' && sp.randomizado, 'nomes dos fatores normalizados, estudo sorteado');
ok(!c.delineamentoPendencia(sp), 'grade completa 3×4 em 4 blocos não tem pendência');
const rs = c.ensureStudyRandomizacao(sp);
ok(rs.ordem.length === 48 && rs.desenho === 'subdividida', '48 parcelas no sorteio');
let juntos = true;
for (let r = 1; r <= 4; r++) {
  const seq = rs.ordem.filter(p => p.rep === r).sort((x, y) => x.parcela - y.parcela).map(p => sp.tratamentos.find(t => t.id === p.tratId).nivelA);
  const vistos = []; seq.forEach((a, i) => { if (i === 0 || a !== seq[i-1]) vistos.push(a); });
  if (vistos.length !== 3 || new Set(vistos).size !== 3) juntos = false;
  if (new Set(rs.ordem.filter(p => p.rep === r).map(p => p.tratId)).size !== 12) juntos = false;
}
ok(juntos, 'em cada bloco, as subparcelas de uma parcela principal ficam juntas, e cada combinação aparece uma vez');
const ordensA = new Set([1,2,3,4].map(r => rs.ordem.filter(p => p.rep === r).sort((x,y)=>x.parcela-y.parcela).map(p => sp.tratamentos.find(t=>t.id===p.tratId).nivelA).filter((a,i,arr)=>i===0||a!==arr[i-1]).join(',')));
ok(ordensA.size > 1, 'a parcela principal é sorteada de novo em cada bloco');
ok(!c._rzConfereDesenho(sp, rs.ordem), 'a conferência aceita o próprio sorteio');
const falta = c.normalizeStudy({ id:'SUB2', desenho:'subdividida', tratamentos:tr.slice(0, 11).map(sub), numRepeticoes:4, avaliacoes:[], aplicacoes:[] });
ok(/Cv3/.test(c.delineamentoPendencia(falta) || '') || /combina/.test(c.delineamentoPendencia(falta) || ''), 'combinação faltando é acusada');
const dup = c.normalizeStudy({ id:'SUB3', desenho:'subdividida', tratamentos:tr.map(sub).concat([{id:'T13', nivelA:'Cv1', nivelB:'F0'}]), numRepeticoes:4, avaliacoes:[], aplicacoes:[] });
ok(!!c.delineamentoPendencia(dup), 'combinação repetida é acusada');
const exs = c._bioestatDelineamentoExtras(sp);
ok(exs.header.join() === 'FatorA,FatorB' && exs.valores(sp.tratamentos[5]).join() === 'Cv2,F1', 'a planilha leva os níveis dos dois fatores');
ok(c.statDBC(sp, {}, 'x') === null, 'nada de DBC rápido por cima da subdividida');
ok(/erro a e erro b/.test(c.statPendencia(sp, {}, 'x').motivo || '') || (c.statPendencia(sp, {}, 'x').faltam || []).length > 0, 'o cartão diz onde a análise sai');
ok(c._sinergistaDesign(sp) === 'Split-Plot Design (RCB)' && c._sinergistaDesign(est) === 'Latin Square Design', 'nomes na exportação');
ok(c.rotuloDelineamento('dql') === 'Quadrado latino (DQL)' && /subdivididas/.test(c.rotuloDelineamento('subdividida')), 'nomes no relatório');

console.log('\n' + n + ' verificações ok');
