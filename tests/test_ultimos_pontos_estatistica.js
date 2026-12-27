/* ÚLTIMOS PONTOS DA LISTA DA ESTATÍSTICA (24, 38, 40 e 41, 27/12)
 * q de Tukey com 1 GL no erro, letra depois do z, tratamento sem parcela,
 * classe de fungitoxicidade fora da placa, log-rank por arena na tela.
 * Rodar: node tests/test_ultimos_pontos_estatistica.js */
'use strict';
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
process.chdir(path.join(__dirname,'..'));
const E=require('../estatistica.js'),est=fs.readFileSync('modulos/estatistica-estudo.js','utf8');
const linha=n=>est.split('\n').find(l=>l.startsWith('function '+n+'('));
const bloco=n=>est.match(new RegExp('function '+n+'\\([^]*?\\n}(?=\\n)'))[0];
const BioensaioCore={classeEdgington:()=>({classe:'x',rotulo:'pouco fungitóxico'})};const c={Math,esc:x=>String(x),BioensaioCore,window:{BioensaioCore}};vm.createContext(c);
vm.runInContext(['_erfc','_ncdf','_lgamma','_prange','_ptukey','_qtukey','_tukeyLetters'].map(linha).join('\n')+'\n'+bloco('_bioestatSemParcelaHtml')+'\n'+bloco('_bioestatCurvaContinuaHtml'),c);

/* 24: referência R, qtukey(0.95, k, 1) */
[[2,17.969],[3,26.976],[4,32.819],[5,37.082]].forEach(([k,q])=>{
  assert.ok(Math.abs(E.qTukey(k,1)-q)<0.001,'prancha: q('+k+';1)');assert.ok(Math.abs(c._qtukey(k,1)-q)<0.001,'imediato: q('+k+';1)');});
assert.ok(Math.abs(E.qTukey(4,12)-4.1987)<0.001,'o resto da tabela não muda');

/* 40: letra depois do z */
const ids=Array.from({length:30},(_,i)=>'T'+(i+1)),med={};ids.forEach((t,i)=>{med[t]=300-10*i;});
const L=c._tukeyLetters(ids,med,1);
assert.deepEqual([L.T26,L.T27,L.T30],['z','A','D']);
const P=E.letrasTukey(ids.map(t=>med[t]),1,false);assert.deepEqual([P[25],P[26],P[29]],['z','A','D']);

/* 40: tratamento sem nenhuma parcela é dito */
c.data={Q:{estudos:[{id:'S',tratamentos:[{id:'T1'},{id:'T2'},{id:'T3'}]}]}};
assert.match(c._bioestatSemParcelaHtml('Q','S',{T1:{},T2:{}}),/Sem parcela avaliada, fora da análise: T3\./);
assert.equal(c._bioestatSemParcelaHtml('Q','S',{T1:{},T2:{},T3:{}}),'');
assert.equal(c._bioestatSemParcelaHtml('Q','S',null),'','curva de dose usa a dose como nome');

/* 40: classe de fungitoxicidade só em placa e com unidade */
const curva=u=>({unidade:u,doses_efetivas:[],doses_efetivas_absolutas:[{nivel:50,dose:12}],parametros:{}}),nf=x=>String(x);
assert.match(c._bioestatCurvaContinuaHtml(curva('ppm'),nf,'Crescimento micelial (mm)'),/fungitóxico/);
assert.doesNotMatch(c._bioestatCurvaContinuaHtml(curva('ppm'),nf,'Severidade'),/fungitóxico/);
assert.doesNotMatch(c._bioestatCurvaContinuaHtml(curva(''),nf,'Crescimento micelial (mm)'),/fungitóxico/);

/* 38 e 41: o que a tela diz */
assert.match(est,/As letras da folha vêm do Tukey em √\(x\+0,5\) e podem diferir/);
assert.match(est,/Log-rank por arena F\(/);
assert.match(fs.readFileSync('modulos/laboratorio.js','utf8'),/com a variação entre arenas no erro/);
assert.match(fs.readFileSync('estudo-pagina.js','utf8'),/r\.eficacia==='ganho'\?' · vs\. test\. '/);
console.log('Últimos pontos da estatística: q com 1 GL, letras, tratamento sem parcela, classe em placa e log-rank por arena OK.');
