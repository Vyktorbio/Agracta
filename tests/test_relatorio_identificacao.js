/* ANEXO DO RELATÓRIO: LOTE E CÓDIGO SAEM COMO FORAM ESCRITOS
 *   node tests/test_relatorio_identificacao.js
 * O lote "25E12" saía 25000000000000 e o código "24.10", 24,1. */
'use strict';
const assert=require('assert'),R=require('../vendor/relatorio-core.js');
let n=0; const ok=(c,m)=>{ assert.ok(c,m); n++; console.log('  ok   '+m); };
const v=(campo,x)=>R.valorRotulo(campo,x,{});
ok(v('/study/aplicacoes/0/consumos/0/lote','25E12')==='25E12'&&v('/itens/0/lotes/0/codigo','123.450')==='123.450'&&v('/lote','24.10')==='24.10','lote');
ok(v('/study/codigo','24.10')==='24.10'&&v('/versao','6.10')==='6.10'&&v('/tratamentos/1/produto','12.50')==='12.50'&&v('/lotes/0/id','7e5')==='7e5'&&v('/loteId','7e5')==='7e5','código, versão, produto e id');
ok(v('/study/tratamentos/1/dose','1.000')==='1.000'&&v('/study/tratamentos/1/dose','0.125')==='0,125'&&v('/study/tratamentos/1/dose','1.5')==='1,5','dose do protocolo: "1.000" é mil');
ok(v('/clima/temp','25.5')==='25,5'&&v('/p','1.42e-14')==='0'&&v('/memoria/dose','1.125')==='1,125'&&v('/achados/0/codigo','leitura-menor')==='Leitura menor','medidas seguem com vírgula');
console.log('test_relatorio_identificacao: '+n+' ok');
