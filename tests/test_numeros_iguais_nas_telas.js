/* O MESMO NÚMERO EM TODA TELA (testes de uso de 26/12: C14, D11, E12, F10)
 * 68,75 saía 68,8 no gráfico e 68,7 na tabela; "p=<0,001"; a mesma grade com
 * "falta 1", "faltam 2" e "11 de 12"; "2 análises" com uma variável só.
 * Rodar: node tests/test_numeros_iguais_nas_telas.js */
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const est=fs.readFileSync('modulos/estatistica-estudo.js','utf8'),reg=fs.readFileSync('modulos/registro-bpl.js','utf8');
const fn=(s,n)=>s.match(new RegExp('function '+n+'\\([^]*?\\n?}(?=\\n)'))[0];
const decimais=require('../modulos/decimais.js');
const c={AgractaDecimais:decimais,_nP:(n,a,b)=>n===1?a:b};vm.createContext(c);
vm.runInContext(fn(est,'_r1')+'\n'+fn(est,'_r1t')+'\n'+est.match(/function _pranchaFaltaTxt\([^]*?\n}/)[0],c);
assert.equal(c._r1t(68.75),'68,8');assert.equal(c._r1t(-68.75),'-68,8');assert.equal(c._r1t(68.7499999999999),'68,8');assert.equal(c._r1t(21.7),'21,7');assert.equal(c._r1t(0),'0');
const R=require('../vendor/relatorio-core.js');
assert.ok(R,'relatório carrega');
const rel=fs.readFileSync('vendor/relatorio-core.js','utf8');
const d={decimais,txt:v=>v==null?'':String(v),number:v=>{const n=parseFloat(v);return isFinite(n)?n:null;}};vm.createContext(d);
vm.runInContext(rel.match(/function brNum\([^\n]*/)[0]+'\n'+rel.match(/function pTxt\([^\n]*/)[0]+'\n'+rel.match(/function pSinal\([^\n]*/)[0],d);
assert.equal(d.brNum(-68.75,1),'-68,8');assert.equal(d.brNum(1.005,2),'1,01');assert.equal(d.pSinal(0.0002),'p<0,001');assert.equal(d.pSinal(0.03),'p=0,03');
assert.equal(c._pranchaFaltaTxt(2,1),'falta 1 nota e 1 parcela perdida ou não avaliada');
assert.equal(c._pranchaFaltaTxt(3,0),'faltam 3 notas');
assert.ok(!/análises estatísticas não calculadas'\)/.test(reg)&&/Estatística ainda não calculada — /.test(reg),'a variável no lugar da contagem de cálculos');
assert.ok(!/' · p='\+pf\(/.test(est),'nunca "p=<0,001"');
console.log('Números iguais nas telas: arredondamento, p, notas que faltam e análises pendentes OK.');
