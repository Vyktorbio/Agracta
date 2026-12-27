/* Rodada de confirmação de 21/12 (5.8.0): "Regravação em sequência
   interrompida. Não converge: avaliacoes/… (data.notasOrigem.em)".
   A mescla de avaliação monta uma linha para cada parcela que aparece no bruto
   ou nos carimbos das células, mesmo sem nota. A consolidação da leitura dupla
   não guarda linha vazia, então a comparação "mudou?" dava sempre sim e o
   carimbo nascia novo a cada volta. Aqui: mesclar de novo não muda nada. */
'use strict';
const assert=require('node:assert/strict'),vm=require('vm');
const src=require('./_fonte_app.cjs')();
function pega(n){const i=src.indexOf('function '+n+'(');if(i<0)throw new Error('não achei '+n);let j=i,d=0,v=false;for(;j<src.length;j++){if(src[j]==='{'){d++;v=true;}else if(src[j]==='}'){d--;if(v&&d===0){j++;break;}}}return src.slice(i,j);}
const ctx={JSON,Object,Array,String,Number,Math,Date,isFinite,console};vm.createContext(ctx);
vm.runInContext("var AV_AVALIADORES=['A','B'];",ctx);
vm.runInContext(require('./_mescla_campos.cjs')(src),ctx);
['_agoraTS','_mergeCarimbo','_mescla2','_vivoTomb','_mergeTombs','_varsMapa','_varsLista','_celTs','_celTsLeitor','_mergeAval',
 'avDupla','avAvaliadores','avConsolidar','_avNum','_avCanon','_avSoNumeros'].forEach(n=>vm.runInContext(pega(n),ctx));
const c=o=>JSON.parse(JSON.stringify(o));
let nuvem={_ts:100,duplaLeitura:true,variaveis:['sev'],notas:{T1R1:{sev:11}},
  bruto:{T3R1:{sev:{n:[1]}}},notasMeta:{T3R1:{sev:{ts:50}}},
  avaliadores:{A:{nome:'A',_ts:90,notas:{T1R1:{sev:10}}},B:{nome:'B',_ts:95,notas:{T1R1:{sev:12}}}},
  notasOrigem:{tipo:'media-dois-avaliadores',comDuas:1,comUma:0,em:1}};
/* a primeira volta só acerta a forma do documento (mapas vazios etc.) */
let local=c(ctx._mergeAval(c(nuvem),c(nuvem))); nuvem=c(local);
assert.equal(local.notasOrigem.em,1,'primeira volta: o carimbo fica');
for(let i=0;i<3;i++){
  const t=Date.now(); while(Date.now()===t){}
  const m=ctx._mergeAval(c(local),c(nuvem));
  assert.equal(m.notasOrigem.em,1,'volta '+(i+1)+': o carimbo da consolidação fica');
  assert.deepEqual(c(m.notas),{T1R1:{sev:11}});
  assert.deepEqual(c(m),c(nuvem),'volta '+(i+1)+': nada a regravar');
  local=m; nuvem=c(m);
}
console.log('ok - leitura dupla com linha só no bruto converge na mescla');
