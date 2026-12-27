/* NÚMERO COM 3 CASAS E COM MILHAR, NA PLANILHA E NO ARM
 *   node tests/test_planilha_numeros.js
 * A planilha baixada multiplicava por 1000 a nota de 3 casas (1.571 saía 1571),
 * o ARM recebia "1.000 mL/ha" como 1 e o texto da dose saía "1,000 mL/ha".
 * O arquivo é gravado em disco e relido. */
'use strict';
const assert=require('assert'),P=require('./_planilha_real.cjs'),X=P.XLSX;
let n=0; const ok=(c,m)=>{ assert.ok(c,m); n++; console.log('  ok   '+m); };
const cel=(ws,r,c)=>ws[X.utils.encode_cell({r,c})]||{};
(async()=>{
  const V={T1:['1.571','0.125','12.875','1234.5'],T2:['2.345','10','3.4567','0'],T3:['100.25','7','8.5','0.001']};
  const s=P.estudo({nt:3,vars:['Massa'],doses:['','0.125','1.000'],val:(i,r)=>V['T'+i][r-1],
    s:{codigo:'24.10',doseUnidade:'mL/ha',protocolo:{latitude:'-22.567',longitude:'-47.401',populacao:'300.000',pressao:'2.5',proposta:'007'}}});
  s.tratamentos[2].concentracao='1.000 g/kg'; s.tratamentos[1].concentracao='250';
  const c=P.novo([s]);
  const ws=P.ler(await P.baixar(c)).Sheets.Sheet1;
  for(let i=1;i<=3;i++) assert.deepStrictEqual([1,2,3,4].map(k=>cel(ws,16+i,11+k).v),V['T'+i].map(Number),'notas do T'+i);
  ok(true,'notas de 3 casas saem com o valor lançado');
  ok([1,2,3,4].every(k=>cel(ws,17,11+k).t==='n'),'nota sai como número');
  ok(cel(ws,4,1).v==='24.10'&&cel(ws,4,1).t==='s'&&cel(ws,3,1).v==='007','código e proposta saem como texto');
  ok(cel(ws,7,1).v===-22.567&&cel(ws,8,1).v===-47.401,'latitude e longitude com 3 casas');
  ok(cel(ws,8,5).v==='300.000'&&cel(ws,4,7).v===2.5,'população "300.000" fica como escrita; pressão 2.5 é número');

  const arm=X.utils.sheet_to_json(P.ler(await P.baixar(c,'downloadStudyARM')).Sheets.Tratamentos,{header:1});
  ok(arm[2][5]===0.125&&arm[2][6]==='mL/ha','ARM: dose 0.125');
  ok(arm[3][5]===1000&&arm[3][6]==='mL/ha','ARM: dose "1.000" é 1000, como na calculadora');
  ok(arm[3][3]===1000&&arm[3][4]==='g/kg'&&arm[2][3]===250,'ARM: concentração "1.000 g/kg" é 1000');
  const A=require('../vendor/arm-core.js').separarValorUnidade;
  ok(A('1.234,5 mL/ha').valor===1234.5&&A('12.500 g/ha').valor===12500&&A('0.500 L/ha').valor===0.5&&A('1.5 L/ha').valor===1.5&&A(1.125,'L/ha').valor===1.125,'ARM: milhar com vírgula, zero à esquerda e número puro');

  const st=c.normalizeStudy(P.J(s)), T=d=>c.doseTextoDe(st,d);
  ok(T('1.000')==='1.000 mL/ha'&&T('1.000 mL/ha')==='1.000 mL/ha'&&T('12.500,5')==='12.500,5 mL/ha','texto da dose mantém o milhar');
  ok(T('0.125')==='0,125 mL/ha'&&T('1.5')==='1,5 mL/ha'&&T('0.5 + 1.25')==='0,5 mL/ha + 1,25 mL/ha'&&/^1\.500 mL\/ha \+ 0,125%/.test(T('1.500 mL/ha + 0.125%'))&&/^1,125%/.test(T('1.125%')),'texto da dose: decimal segue com vírgula');
  for(const d of ['1.000','0.125','1.5','12.500,5','250']) assert.strictEqual(c._calcNum(T(d)),c._calcNum(d),'a calda lê igual o texto e o valor de '+d);
  ok(true,'a calculadora lê o mesmo número no texto impresso');

  const N=c._protoNum;
  ok(N('0.125')===0.125&&N('1.500')===1500&&N('1.234,5')===1234.5&&N('2,345')===2.345&&N('12.5')===12.5&&N(0.125)===0.125&&N('')===null,'leitura da planilha: 0.125 não vira 125');
  console.log('test_planilha_numeros: '+n+' ok');
})().catch(e=>{ console.error(e); process.exit(1); });
