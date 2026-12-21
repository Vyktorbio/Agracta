/* Leitura dupla converge na sincronização (20/12): a mescla (sync-mescla.js)
   chama avConsolidar a cada volta e o carimbo notasOrigem.em nascia com
   Date.now() novo toda vez. O documento da avaliação nunca convergia e o
   freio parava a sincronização ("Não converge: data.notasOrigem.em").
   Agora o carimbo só muda quando a consolidação muda. */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs'), vm=require('vm');
const ctx={console,JSON,Math,Date,Object,Number,String,isFinite};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('modulos/avaliacao-conferencia.js','utf8'),ctx);
const av={duplaLeitura:true,avaliadores:{
  A:{nome:'A',notas:{T1R1:{sev:10},T2R1:{sev:4}}},
  B:{nome:'B',notas:{T1R1:{sev:12}}}}};
const o1=ctx.avConsolidar(av), em1=o1.em;
assert.deepEqual(JSON.parse(JSON.stringify(av.notas)),{T1R1:{sev:11},T2R1:{sev:4}});
assert.equal(o1.comDuas,1); assert.equal(o1.comUma,1);
/* segunda volta sem mudança: mesmo carimbo, mesmo objeto gravável */
const antes=JSON.stringify(av);
const t0=Date.now(); while(Date.now()===t0){} /* garante outro milissegundo */
ctx.avConsolidar(av);
assert.equal(av.notasOrigem.em,em1,'sem mudança, o carimbo fica');
assert.equal(JSON.stringify(av),antes,'documento idêntico: a regravação converge');
/* uma leitura nova muda a consolidação e o carimbo */
av.avaliadores.B.notas.T2R1={sev:6};
const t1=Date.now(); while(Date.now()===t1){}
ctx.avConsolidar(av);
assert.equal(av.notas.T2R1.sev,5);
assert.equal(av.notasOrigem.comDuas,2);
assert.notEqual(av.notasOrigem.em,em1,'consolidação nova, carimbo novo');
/* Mesma consolidação com as chaves em outra ordem (a mescla une os lados na
   ordem de quem é mais novo; o Firestore devolve os mapas ordenados): o
   carimbo fica. Na 5.7.5 isto trocava o carimbo a cada volta. */
const em2=av.notasOrigem.em;
const inv=o=>Object.fromEntries(Object.keys(o).reverse().map(k=>[k,(o[k]&&typeof o[k]==='object')?inv(o[k]):o[k]]));
av.notas=inv(av.notas); /* gravado numa ordem, consolidado na outra */
assert.notEqual(JSON.stringify(av.notas),JSON.stringify({T1R1:av.notas.T1R1,T2R1:av.notas.T2R1}));
const t2=Date.now(); while(Date.now()===t2){}
ctx.avConsolidar(av);
assert.equal(av.notasOrigem.em,em2,'mesma consolidação em outra ordem, mesmo carimbo');
console.log('ok - leitura dupla converge na sincronização');
/* Rodada de 21/12 (5.8.0): a mescla cria uma linha para cada parcela que
   aparece no bruto ou nos carimbos das células, mesmo sem nota. A linha vazia
   (ou uma célula vazia) não é mudança da consolidação: o carimbo fica. */
const em3=av.notasOrigem.em;
av.notas=Object.assign({},JSON.parse(JSON.stringify(av.notas)),{T3R1:{},T4R1:{sev:''}});
av.notas.T1R1.obs='';
const t3=Date.now(); while(Date.now()===t3){}
ctx.avConsolidar(av);
assert.equal(av.notasOrigem.em,em3,'linha vazia da mescla não troca o carimbo');
assert.deepEqual(Object.keys(av.notas).sort(),['T1R1','T2R1'],'a consolidação não guarda linha vazia');
/* número gravado como texto ("11") é o mesmo valor */
av.notas.T1R1.sev='11';
ctx.avConsolidar(av);
assert.equal(av.notasOrigem.em,em3,'"11" e 11 são a mesma nota');
/* uma nota de verdade nova ainda troca o carimbo */
av.avaliadores.A.notas.T4R1={sev:8};
const t4=Date.now(); while(Date.now()===t4){}
ctx.avConsolidar(av);
assert.notEqual(av.notasOrigem.em,em3,'nota nova, carimbo novo');
console.log('ok - linha vazia da mescla não impede a convergência');
