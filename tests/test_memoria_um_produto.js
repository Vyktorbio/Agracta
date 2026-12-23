/* Produto do banco com "+" no nome, ligado só pelo LOTE (sem itemId no
 * tratamento): a memória lia "Azoxistrobina + Ciproconazol SC Albaugh 02" como
 * mistura de dois produtos com uma dose, gravava o tratamento "não prepare" e a
 * baixa era recusada (TESTE-RODADA-2212, 23/12).
 *
 *  1. Ligado pelo lote é um produto só, como ligado pelo item.
 *  2. Memória gravada antes disso: a baixa refaz SÓ aquele tratamento, com as
 *     mesmas entradas, guarda a anterior no histórico e registra na trilha.
 *
 * Rodar: node tests/test_memoria_um_produto.js
 */
var vm=require('vm');
var src=require('./_fonte_app.cjs')();
var BC=require('../vendor/biocalc-campo-core.js');
function pega(nome){
  var i=src.indexOf('function '+nome+'(');
  if(i<0) throw new Error('não achei a função '+nome);
  var j=i,d=0,viu=false;
  for(;j<src.length;j++){ if(src[j]==='{'){d++;viu=true;} else if(src[j]==='}'){d--;if(viu&&d===0){j++;break;}} }
  return src.slice(i,j);
}
var f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }
var trilha=[];
var ctx={ console:console, Date:Date, String:String, Number:Number, Math:Math, JSON:JSON, isFinite:isFinite, Object:Object, Array:Array,
  parseFloat:parseFloat, parseInt:parseInt, APP_VER:'teste', BioCalculoCampo:BC,
  document:{ getElementById:function(){ return null; } }, esc:function(v){ return String(v==null?'':v); },
  studyTestemunha:function(st){ return 'T1'; }, _currentUserName:function(){ return 'Daria'; },
  isQuadraLab:function(){ return false; }, tratMetodo:function(){ return 'costal'; }, isoToBR:function(d){ return d; },
  logStudyAuditInObject:function(s,a,d,x){ trilha.push({action:a,details:d,extra:x}); } };
ctx.window=ctx; ctx.globalThis=ctx;
vm.createContext(ctx);
vm.runInContext([ pega('_calcNum'), pega('_calcVal'), pega('_calcDoseUnit'), pega('_numBR'),
  pega('doseUnidades'), pega('doseUnidadeDeclarada'), pega('doseSemUnidade'), pega('doseUnidadePendente'), pega('doseUnidadeDe'),
  pega('_parseParcelaDim'), pega('calcConfigDoEstudo'), pega('calcConfigCompleta'),
  pega('_trataUmProduto'), pega('aplicacaoMemoriaCorrigeUmProduto'), pega('aplicacaoMemoriaAuto'), pega('calcMemoria') ].join('\n'), ctx);

function estudo(){
  return { id:'s1', codigo:'TESTE-RODADA-2212', numRepeticoes:4, volumeMorto:'300', numFrascos:1, capacidadeFrasco:0, doseUnidade:'mL/ha',
    protocolo:{tamanhoParcela:'5x2', volumeCalda:'200'},
    tratamentos:[{id:'T1',produto:'Testemunha',dose:'0',testemunha:true},
                 {id:'T2',produto:'Fungicida DEMO A',dose:'500 mL/ha',loteRef:{itemId:'i1',loteId:'l1'}},
                 {id:'T3',produto:'Azoxistrobina + Ciproconazol SC Albaugh 02',dose:'300 mL/ha',loteRef:{itemId:'i2',loteId:'l2'}}] };
}
var t3=function(m){ return m.tratamentos.filter(function(t){ return t.id==='T3'; })[0]; };

console.log('\n--- 1. Ligado pelo lote é um produto só ---');
var st=estudo(), ap={id:'a1',data:'2026-12-08'};
var mem=ctx.aplicacaoMemoriaAuto(st,'Q',ap);
ck(mem && t3(mem).liberado===true && t3(mem).componentes.length===1, 'T3 com lote e "+" no nome: um componente, liberado');
ck(t3(mem).componentes[0].nome==='Azoxistrobina + Ciproconazol SC Albaugh 02', 'com o nome inteiro');

console.log('\n--- 2. Memória antiga corrigida na baixa ---');
var velho=estudo(); delete velho.tratamentos[2].loteRef;      /* como o motor antigo lia */
var ap2={id:'a2',data:'2026-12-08'};
ap2.memoriaCalculo=ctx.aplicacaoMemoriaAuto(velho,'Q',ap2);
ck(t3(ap2.memoriaCalculo).liberado===false && /Sem dose ao lado/.test(t3(ap2.memoriaCalculo).avisos.join(' ')), 'memória antiga: T3 "não prepare" com "Sem dose ao lado"');
var t2antes=JSON.stringify(ap2.memoriaCalculo.tratamentos[1]);
var feitos=ctx.aplicacaoMemoriaCorrigeUmProduto(estudo(),'Q',ap2);
ck(feitos.length===1 && feitos[0]==='T3', 'refaz só o T3');
ck(t3(ap2.memoriaCalculo).liberado===true && t3(ap2.memoriaCalculo).componentes[0].total>0, 'T3 passa a ter quantidade para baixar');
ck(JSON.stringify(ap2.memoriaCalculo.tratamentos[1])===t2antes, 'T2 fica exatamente como estava');
ck(ap2.memoriasAnteriores.length===1 && t3(ap2.memoriasAnteriores[0]).liberado===false, 'a memória anterior fica no histórico');
ck(trilha.length===1 && /refeita para T3/.test(trilha[0].details), 'e a troca vai para a trilha');
ck(ctx.aplicacaoMemoriaCorrigeUmProduto(estudo(),'Q',ap2).length===0, 'de novo: nada a refazer');
var semLote=estudo(); delete semLote.tratamentos[2].loteRef;
var ap3={id:'a3',memoriaCalculo:JSON.parse(JSON.stringify(ap2.memoriasAnteriores[0]))};
ck(ctx.aplicacaoMemoriaCorrigeUmProduto(semLote,'Q',ap3).length===0, 'sem item nem lote, "A + B" com uma dose continua sendo mistura (não se adivinha)');

var fs=require('fs');
ck(/memoriaCorrigida:_memCorr/.test(fs.readFileSync('modulos/aplicacao-memoria.js','utf8')), 'a baixa diz quando refez a memória');
console.log('\n'+p+' ok, '+f+' falha(s)');
if(f) process.exit(1);
