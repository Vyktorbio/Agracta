/* MESCLA CONVERGENTE ENTRE DOIS APARELHOS (cota de leitura)
 *
 * O carimbo (GPS, clima, NDVI, rubrica) era gravado sem mexer no _ts. Num empate
 * de _ts com conteúdo diferente, cada aparelho ficava com o SEU lado (o local
 * vencia o empate), regravava, e o outro fazia o mesmo: um laço sem fim de
 * escritas e leituras. Aqui: os dois aparelhos chegam ao MESMO resultado, e
 * mesclar de novo não muda nada (nada a regravar).
 *
 * Rodar: node tests/test_mescla_convergente.js
 */
'use strict';
const fs=require('fs'),vm=require('vm');
const src=fs.readFileSync('app.js','utf8');
function pega(n){
  const i=src.indexOf('function '+n+'(');if(i<0)throw new Error('não achei '+n);
  let j=i,d=0,v=false;
  for(;j<src.length;j++){if(src[j]==='{'){d++;v=true;}else if(src[j]==='}'){d--;if(v&&d===0){j++;break;}}}
  return src.slice(i,j);
}
const ctx={JSON,Object,Array,String,Number,Math,Date,isFinite,console};vm.createContext(ctx);
vm.runInContext("var APL_REGISTROS=[];var AV_AVALIADORES=['A','B'];",ctx);
['_agoraTS','_mergeCarimbo','_mescla2','_vivoTomb','_mergeById','_mergeTombs','_mergeTrilha','_mergeAplicacao','_mergeMemorias',
 '_varsMapa','_varsLista','_mergeAval','_mergeCondInicial','_estadoFechamentoPelaTrilha','_mergeStudy','_mergeNota','_aplChave',
 'avDupla','avAvaliadores','avConsolidar','_avNum','normalizeRZLib','_mergeRZLib'].forEach(n=>vm.runInContext(pega(n),ctx));
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }
const c=o=>JSON.parse(JSON.stringify(o));
/* ordem das chaves não importa para quem compara se mudou */
function canon(o){ if(Array.isArray(o)) return o.map(canon); if(o&&typeof o==='object'){ const r={}; Object.keys(o).sort().forEach(k=>r[k]=canon(o[k])); return r;} return o; }
const iguais=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));

function convergente(nome, fn, A, B){
  /* Simula a nuvem: A sobe primeiro; depois os aparelhos se revezam puxando
     (local x nuvem) e subindo o resultado quando ele difere da nuvem. Antes, com
     o local vencendo o empate, cada rodada subia de novo — sem fim. */
  let nuvem=c(A), loc={A:c(A),B:c(B)}, subidas=0;
  for(let rodada=0;rodada<6;rodada++){
    for(const ap of ['B','A']){
      const r=fn(c(loc[ap]),c(nuvem));
      loc[ap]=r;
      if(!iguais(r,nuvem)){ nuvem=c(r); subidas++; }
    }
  }
  ck(subidas<=2, nome+': para de regravar ('+subidas+' subida(s) em 12 sincronizações)');
  ck(iguais(loc.A,loc.B)&&iguais(loc.A,nuvem), nome+': os dois aparelhos e a nuvem ficam iguais');
  return nuvem;
}

console.log('--- Avaliação: mesmo _ts, carimbo diferente (o caso do laço) ---');
let r=convergente('avaliação',ctx._mergeAval,
  {id:'v1',_ts:100,data:'2026-05-01',variaveis:['Sev'],notas:{},carimbo:{gps:{lat:-22.1,lng:-47.2}}},
  {id:'v1',_ts:100,data:'2026-05-01',variaveis:['Sev'],notas:{},carimbo:{clima:{t:24}}});
ck(r.carimbo&&r.carimbo.gps&&r.carimbo.clima, 'o GPS de um e o clima do outro ficam os dois');

console.log('\n--- Avaliação: obs diferente com o mesmo _ts ---');
r=convergente('avaliação obs',ctx._mergeAval,
  {id:'v1',_ts:100,obs:'campo',variaveis:[],notas:{}},
  {id:'v1',_ts:100,obs:'escritório',variaveis:[],notas:{}});

console.log('\n--- Aplicação: mesmo _ts, carimbo diferente ---');
r=convergente('aplicação',ctx._mergeAplicacao,
  {id:'a1',_ts:50,data:'2026-05-02',carimbo:{gps:{lat:1}}},
  {id:'a1',_ts:50,data:'2026-05-02',carimbo:{rubrica:'VC'}});
ck(r.carimbo.gps&&r.carimbo.rubrica==='VC','GPS e rubrica ficam os dois');

console.log('\n--- Aplicação: lado mais novo sem carimbo não apaga o carimbo do outro ---');
r=ctx._mergeAplicacao({id:'a1',_ts:60,obs:'x'},{id:'a1',_ts:50,carimbo:{gps:{lat:1}}});
ck(r.obs==='x'&&r.carimbo&&r.carimbo.gps,'obs do mais novo e GPS do mais velho');

console.log('\n--- Nota: mesmo _ts, texto diferente ---');
convergente('nota',ctx._mergeNota,{id:'n1',_ts:7,texto:'a',resolvido:false},{id:'n1',_ts:7,texto:'b',resolvido:true});

console.log('\n--- Estudo: mesmo _ts, campos e avaliações diferentes ---');
convergente('estudo',ctx._mergeStudy,
  {id:'s',_ts:9,nome:'E1',local:'Fazenda',avaliacoes:[{id:'v1',_ts:3,variaveis:[],notas:{},carimbo:{gps:{lat:1}}}],aplicacoes:[]},
  {id:'s',_ts:9,nome:'E1 rev',avaliacoes:[{id:'v1',_ts:3,variaveis:[],notas:{},carimbo:{ndvi:0.7}}],aplicacoes:[]});

console.log('\n--- Mais novo continua vencendo ---');
r=ctx._mergeAval({id:'v',_ts:200,obs:'nova',variaveis:[],notas:{}},{id:'v',_ts:100,obs:'velha',variaveis:[],notas:{}});
ck(r.obs==='nova','local mais novo vence');
r=ctx._mergeAval({id:'v',_ts:100,obs:'velha',variaveis:[],notas:{}},{id:'v',_ts:200,obs:'nova',variaveis:[],notas:{}});
ck(r.obs==='nova','nuvem mais nova vence');
r=ctx._mergeAval({id:'v',_ts:100,obs:'x',variaveis:[],notas:{}},{id:'v',_ts:200,obs:null,variaveis:[],notas:{}});
ck(r.obs===null,'campo limpo de propósito no lado mais novo continua limpo');

console.log('\n--- Biblioteca de randomizações ---');
const rz=(id,u,t)=>({id,key:'k',nome:'R',texto:t,updatedAt:u});
let L=ctx._mergeRZLib([rz('a',200,'novo')],[rz('a',100,'velho')],{});
ck(L.length===1&&L[0].texto==='novo','local mais novo vence (antes valia a ordem do concat)');
L=ctx._mergeRZLib([rz('a',100,'velho')],[rz('a',200,'novo')],{});
ck(L[0].texto==='novo','nuvem mais nova vence');
L=ctx._mergeRZLib([rz('a',100,'L')],[rz('a',100,'N')],{});
ck(L[0].texto==='N','empate: nuvem, nos dois aparelhos');
L=ctx._mergeRZLib([],[rz('a',100,'x'),rz('b',100,'y')],{a:150});
ck(L.length===1&&L[0].id==='b','excluída num aparelho não volta da nuvem');
L=ctx._mergeRZLib([],[rz('a',300,'x')],{a:150});
ck(L.length===1,'editada DEPOIS da exclusão continua viva');
const entrada=[rz('a',100,'x')]; ctx._mergeRZLib(entrada,[],{});
ck(entrada[0].texto==='x'&&Object.keys(entrada[0]).length===5,'não mexe nos objetos de entrada');

console.log('\n--- Hora da mescla segue o relógio do servidor ---');
ctx.window={agAcessoRelogio:()=>({desvioMs:3600000,conferido:true})};
const t=ctx._agoraTS(); ck(Math.abs(t-(Date.now()+3600000))<2000,'desvio de 1 h aplicado ao carimbo');
ctx.window={agAcessoRelogio:()=>{throw new Error('x');}};
ck(Math.abs(ctx._agoraTS()-Date.now())<2000,'sem relógio conferido: hora do aparelho');

console.log('\n'+(f?f+' FALHA(S)':p+' verificações, nenhuma falha.'));
process.exit(f?1:0);
