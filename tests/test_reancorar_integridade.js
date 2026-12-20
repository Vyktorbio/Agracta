'use strict';
/* Ajuste pela primeira aplicação, inclusive com leitura offline em outro aparelho. */
const assert=require('node:assert/strict'), fs=require('fs'), vm=require('vm');
const core=require('../vendor/campo-inteligente-core.js');
const dia='2027-01-01', destino='2027-01-08', id='auto_'+dia;
const prevista=(data=dia)=>({id:'auto_'+data,data,auto:true,variaveis:[],notas:{},_ts:100});
const estudo=avaliacoes=>({id:'S',dataInicio:dia,avalNum:3,avalIntervalo:7,aplicacoes:[{id:'A',data:destino}],avaliacoes});
const estado=s=>({__config:{},Q:{cultura:'Milho',estudos:[s]}});
const clone=x=>JSON.parse(JSON.stringify(x));
function aparelho(){
  const w=require('./state-harness.cjs').createContext();
  require('./papel-fixture.cjs')(w,'supervisor');
  w.render=w.enforceAccess=w.buildLocalChip=w.updateAgendaBadge=w._stxToast=()=>{};
  w.QGEO={Q:[[0,0],[0,1],[1,0]]}; w.QGEO_TS={Q:1}; w.QLOCAL={Q:'L'};
  w.QNOME={Q:'Q'}; w.LOCAIS={L:{nome:'M'}}; w.NOTAS_CAMPO=[]; w.RZLIB=[];
  w._delQuadras={}; w._delLocais={}; w._delNotas={};
  w.openStudyDetail=w.save=w.cloudSaveSoon=()=>{};
  w.confirm=()=>true; w.todayISO=()=>dia;
  w.CampoInteligenteCore=core;
  vm.runInNewContext(fs.readFileSync('campo-inteligente.js','utf8'),
    {window:w,setTimeout(){},setInterval(){}});
  return w;
}
const w=aparelho();
function ajustar(s){ w.data=estado(s); w.campoReancorar('Q','S'); }

// A viu a versão 100 vazia. B lançou a nota na versão 110 antes do ajuste de A.
const s=estudo([prevista()]);
w.data=estado(s);
const b=clone(w.cloudState()), vazia=clone(b);
Object.assign(b.data.Q.estudos[0].avaliacoes[0],{variaveis:['x'],notas:{T1R1:{x:42}},_ts:110});
ajustar(s);
assert.equal(s._deletedAvaliacoes[id],100);
const a=clone(w.cloudState());
for(const [x,y] of [[a,vazia],[vazia,a]]){
  const av=w.cloudMerge(clone(x),clone(y)).data.Q.estudos[0].avaliacoes;
  assert.equal(av.length,1,'a cópia vazia antiga não pode voltar');
  assert.equal(av[0].data,destino);
}
for(const [x,y] of [[a,b],[b,a]]){
  const av=w.cloudMerge(clone(x),clone(y)).data.Q.estudos[0].avaliacoes;
  assert.equal(av.length,2);
  assert.equal(av.find(t=>t.id===id).notas.T1R1.x,42);
  assert.ok(av.some(t=>t.data===destino));
}

// Choque com leitura remarcada cancela tudo, mas uma sequência deslocada é válida.
const conflito=estudo([prevista(),{...prevista(destino),data:'2027-01-06',variaveis:['x']},prevista('2027-01-15')]);
const antes=JSON.stringify(conflito);
ajustar(conflito);
assert.equal(JSON.stringify(conflito),antes);
const lote=estudo([prevista(),prevista(destino),prevista('2027-01-15')]);
ajustar(lote);
assert.equal(lote.avaliacoes.map(t=>t.data).join(), '2027-01-08,2027-01-15,2027-01-22');
assert.equal(Object.keys(lote._deletedAvaliacoes).join(),id);

for(const dados of [{bruto:{T1R1:{x:{n:2,N:5}}}}, {avaliadores:{A:{notas:{T1R1:{x:9}}}}},
  {carimbo:{iso:dia}}, {notas:{T1R1:{x:0}}}, {notasMeta:{T1R1:{x:{ts:5}}}}, {duplaLeitura:true}]){
  const av={...prevista(),...dados}, parcial=estudo([av]);
  ajustar(parcial);
  assert.equal(parcial.avaliacoes[0],av);
  assert.ok(!parcial._deletedAvaliacoes);
  // Sem edição pendente, uma cópia remota sem a leitura não a pode apagar.
  const c=aparelho();
  c.data=estado(parcial); c._unsavedChanges=false;
  const remoto=clone(c.cloudState());
  remoto.data.Q.estudos[0].avaliacoes=[];
  c.cloudApply(remoto);
  assert.equal(c.data.Q.estudos[0].avaliacoes[0].id,id);
  assert.equal(c._unsavedChanges,true);
  delete c.CampoInteligenteCore;
  assert.equal(c._avPrevistaVazia(av),false);
}
w.BioCalculoCampo=require('../vendor/biocalc-campo-core.js');
w.DoseCore=require('../vendor/dose-core.js');
const milho={id:'M',tratamentos:[{id:'T1',produto:'Milho',dose:'50000 sementes/ha'}]};
w.normalizeStudy(milho);
const t=w.calcMemoria(milho,{volumeCaldaLHa:200}).tratamentos[0];
assert.equal(t.liberado,false);
assert.match(t.erro,/densidade de semeadura/i);
assert.doesNotMatch(t.erro,/L\/ha|g\/ha/);
console.log('Agenda, leitura offline, preservação local e densidade de sementes OK.');
