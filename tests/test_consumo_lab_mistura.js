/* BANCADA COM MISTURA TAMBÉM BAIXA LOTE.
 *
 * O QUE ESTE TESTE PROTEGE
 *
 * Na memória de cálculo de BANCADA, um tratamento com um produto só carrega o
 * que se pipetou/pesou no próprio tratamento (produtoMl / massaMg). Com dois
 * ou mais componentes o valor fica em CADA componente — e o motor de baixa só
 * olhava o tratamento: nenhum lote da mistura era baixado, sem aviso.
 *
 *  1. Mistura de bancada: um consumo por componente, com id, item e lote dele.
 *  2. Um componente só: mesmo consumo de antes (a chave das baixas já gravadas
 *     não pode mudar, senão regravar a memória baixaria de novo).
 *
 * Rodar: node tests/test_consumo_lab_mistura.js
 */
var C=require('../vendor/consumo-core.js');
var f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }
function eq(a,b,n){ ck(a===b,n+(a===b?'':' (obtido '+JSON.stringify(a)+', esperado '+JSON.stringify(b)+')')); }

console.log('\n--- Mistura de bancada ---');
var mem={contexto:'laboratorio',tratamentos:[{id:'T2',produto:'Prod + Adj',componentes:[
  {id:'c1',nome:'Prod',itemId:'I1',produtoMl:0.5,loteRef:{loteId:'L1',itemId:'I1',codigo:'L1'}},
  {id:'c2',nome:'Pó',itemId:'I2',massaMg:120,loteRef:{loteId:'L2',itemId:'I2',codigo:'L2'}}]}]};
var cs=C.consumosDaMemoria(mem);
eq(cs.length,2,'um consumo por componente');
eq(cs[0].componenteId,'c1','1º leva o id do componente');
eq(cs[0].quantidade,0.5,'1º: 0,5 mL pipetados'); eq(cs[0].unidade,'mL','1º em mL');
eq(cs[1].quantidade,120,'2º: 120 mg pesados'); eq(cs[1].unidade,'mg','2º em mg');
eq(cs[1].loteRef&&cs[1].loteRef.loteId,'L2','2º leva o lote dele');
var pl=C.planejar({memoria:mem,tratamentos:[{id:'T2',componentes:[{id:'c1',nome:'Prod',loteRef:{loteId:'L1'}},{id:'c2',nome:'Pó',loteRef:{loteId:'L2'}}]}],
  lotes:{L1:{unidade:'mL',saldo:100},L2:{unidade:'g',saldo:10}},data:'2026-12-19'});
eq(pl.baixas.length,2,'os dois lotes da mistura são baixados');
eq(pl.baixas.map(function(b){return b.loteId||(b.loteRef&&b.loteRef.loteId);}).sort().join(','),'L1,L2','um em cada lote');

console.log('\n--- Componente sem lote vira aviso, não silêncio ---');
var pl2=C.planejar({memoria:mem,tratamentos:[{id:'T2',componentes:[{id:'c1',nome:'Prod',loteRef:{loteId:'L1'}},{id:'c2',nome:'Pó'}]}],
  lotes:{L1:{unidade:'mL',saldo:100}},data:'2026-12-19'});
ck(pl2.baixas.length>=1 && (pl2.semLote.length+pl2.recusas.length)>=1,'o que não tem lote aparece em semLote/recusas');

console.log('\n--- Um componente só: igual a antes ---');
var um={contexto:'laboratorio',tratamentos:[{id:'T3',produto:'Prod',produtoMl:0.25,componentes:[{id:'c9',nome:'Prod',produtoMl:0.25}]}]};
var cu=C.consumosDaMemoria(um);
eq(cu.length,1,'um consumo');
eq(cu[0].componenteId,undefined,'sem componenteId, como sempre (chave das baixas não muda)');
eq(cu[0].quantidade,0.25,'0,25 mL');
eq(cu[0].nome,'Prod','nome do tratamento');

console.log('');
if(f){ console.log('FALHA: '+f+' de '+(f+p)+' checagens'); process.exit(1); }
console.log('todas as '+p+' checagens passaram');
