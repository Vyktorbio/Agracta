'use strict';
const assert = require('node:assert/strict');
const c = require('./state-harness.cjs').createContext();
require('./papel-fixture.cjs')(c, 'supervisor');

const leitura = {id:'auto_2027-02-18', auto:true, data:'2026-12-16', variaveis:['Peso'], notas:{T1R1:{Peso:10}}};
const s = {id:'S', avalInicio:'2027-02-18', avalIntervalo:7, avalNum:2, avaliacoes:[leitura]};
for(let i=0;i<2;i++){
  c.gerarAvaliacoesAuto(s);
  assert.equal(s.avaliacoes.length,2);
  assert.equal(s.avaliacoes[0],leitura);
  assert.equal(s.avaliacoes[1].id,'auto_2027-02-25');
}
const bancada = {avalInicio:s.avalInicio, avalMomentos:'2hat 4hat', avaliacoes:[{...leitura,id:'auto_hat2'}]};
c.gerarAvaliacoesAuto(bancada);
assert.equal(bancada.avaliacoes.length,2);
assert.equal(bancada.avaliacoes[1].id,'auto_hat4');

// Colisão já gravada em versão anterior. Não abrir a primeira por engano.
c.data = {Q:{estudos:[{id:'S',avaliacoes:[leitura,{...leitura,data:s.avalInicio}]}]}};
c.curV='Q'; c.curSid='S';
let aviso='';
c.alert = texto => { aviso=texto; };
c.openStudyEditAvaliacao(leitura.id);
assert.match(aviso,/mesmo identificador/);
assert.equal(c.editingAvId,null);

for(const dados of [{notas:{T1R1:{Peso:0}}},{bruto:{T1R1:{n:1}}},{avaliadores:{A:{notas:leitura.notas}}},{carimbo:{iso:'2026-12-16'}}]){
  const av = {auto:true,id:'auto_2026-12-16',variaveis:[],_ts:99,...dados};
  const parcial = {avaliacoes:[av]};
  c.gerarAvaliacoesAuto(parcial);
  assert.equal(parcial.avaliacoes[0],av);
  assert.ok(!parcial._deletedAvaliacoes);
  assert.equal(c._mergeById([], [av], c._mergeAval, parcial._deletedAvaliacoes).length,1);
}

const estudo = {id:'S',testemunha:'T1',tratamentos:[{id:'T1'},{id:'T2',dose:'50000 sementes/ha'}]};
c.normalizeStudy(estudo);
assert.equal(estudo.tratamentos[0].testemunha,true);
estudo.tratamentos[0].testemunha=false;
estudo.testemunha=c.studyTestemunha(estudo);
c.normalizeStudy(estudo);
assert.equal(estudo.testemunha,'');
assert.equal(estudo.tratamentos[0].testemunha,false);
assert.equal(estudo.doseUnidade,'');
assert.equal(c.doseUnidadeDe(estudo,'50000 sementes/ha'),'');
assert.equal(c._calcDoseUnit('1,5 L/ha + 0,033%'),'L/ha');
assert.equal(c._calcDoseUnit('50000 sementes/ha + 1 L/ha'),'');
for(const unidade of ['L','mL','g','kg','mg']){
  assert.equal(c._calcDoseUnit('1,5 '+unidade+'/ha'),unidade+'/ha');
}

const dupla = {duplaLeitura:true,avaliadores:{A:{notas:{T1R1:{x:10},T2R1:{x:4}}},B:{notas:{T1R1:{x:12}}}}};
c.avConsolidar(dupla);
dupla.notasOrigem.em=123;
dupla.notas=Object.fromEntries(Object.entries(dupla.notas).reverse());
c.avConsolidar(dupla);
assert.equal(dupla.notasOrigem.em,123);
console.log('Integridade de avaliações e tratamentos OK');
