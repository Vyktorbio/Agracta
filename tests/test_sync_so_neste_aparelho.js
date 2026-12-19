'use strict';
/* Estudo que só existe neste aparelho não some quando a leitura da nuvem chega
   sem ele e o sinal de "alteração pendente" está desligado (achado de 19/12:
   estudos de teste da quadra G1 criados num aparelho cuja gravação não subia
   sumiram quando o app leu a nuvem). Antes, cloudApply trocava os dados locais
   pelos da nuvem sempre que o sinal estava desligado. */
const assert=require('node:assert/strict');
const {createContext}=require('./state-harness.cjs');
const clone=x=>JSON.parse(JSON.stringify(x));
function ctx(){
  const c=createContext();
  require('./papel-fixture.cjs')(c,'supervisor');
  c.render=()=>{};c.enforceAccess=()=>{};c.buildLocalChip=()=>{};c.updateAgendaBadge=()=>{};c._stxToast=()=>{};
  c.QGEO={G1:[[0,0],[0,1],[1,0]]};c.QGEO_TS={G1:1};c.QLOCAL={G1:'L'};c.QNOME={G1:'G1'};c.LOCAIS={L:{nome:'Matriz'}};
  c.NOTAS_CAMPO=[];c.RZLIB=[];c._delQuadras={};c._delLocais={};c._delNotas={};c._cloudRev=5;
  let salvou=0;c.cloudSaveSoon=()=>{salvou++;};c._salvou=()=>salvou;
  return c;
}
const estudo=(id,extra)=>Object.assign({id,codigo:id,aplicacoes:[],avaliacoes:[]},extra||{});

// 1. Estudo só local, sinal desligado, nuvem sem ele: fica e sobe.
{
  const c=ctx();
  c.data={__config:{},G1:{cultura:'Soja',estudos:[estudo('NUVEM'),estudo('SO-AQUI')]}};
  c._unsavedChanges=false;
  const nuvem=clone(c.cloudState());nuvem.rev=6;nuvem.data.G1.estudos=[estudo('NUVEM',{obs:'editado no outro aparelho'})];
  c.cloudApply(nuvem);
  const ids=[...c.data.G1.estudos.map(s=>s.id)].sort();
  assert.deepEqual(ids,['NUVEM','SO-AQUI'],'estudo que só existe aqui não some');
  assert.equal(c.data.G1.estudos.find(s=>s.id==='NUVEM').obs,'editado no outro aparelho','edição da nuvem chega');
  assert.equal(c._unsavedChanges,true,'o que só existe aqui fica marcado para subir');
}
// 2. Avaliação só local dentro de estudo que existe nos dois lados.
{
  const c=ctx();
  c.data={__config:{},G1:{cultura:'Soja',estudos:[estudo('S',{avaliacoes:[{id:'AV1',notas:{}},{id:'AV-SO-AQUI',notas:{T1R1:{v:3}}}]})]}};
  c._unsavedChanges=false;
  const nuvem=clone(c.cloudState());nuvem.rev=6;nuvem.data.G1.estudos[0].avaliacoes=[{id:'AV1',notas:{}}];
  c.cloudApply(nuvem);
  assert(c.data.G1.estudos[0].avaliacoes.some(a=>a.id==='AV-SO-AQUI'),'avaliação que só existe aqui não some');
}
// 3. Excluído em outro aparelho (lápide): sai daqui, como antes.
{
  const c=ctx();
  c.data={__config:{},G1:{cultura:'Soja',estudos:[estudo('NUVEM'),estudo('APAGADO')]}};
  c._unsavedChanges=false;
  const nuvem=clone(c.cloudState());nuvem.rev=6;nuvem.data.G1.estudos=[estudo('NUVEM')];nuvem.data.G1._deletedStudies={APAGADO:Date.now()};
  c.cloudApply(nuvem);
  assert.deepEqual([...c.data.G1.estudos.map(s=>s.id)],['NUVEM'],'estudo excluído em outro aparelho sai daqui');
}
// 4. Nada só local: a nuvem é aplicada como antes, sem gravar.
{
  const c=ctx();
  c.data={__config:{},G1:{cultura:'Soja',estudos:[estudo('NUVEM')]}};
  c._unsavedChanges=false;
  const nuvem=clone(c.cloudState());nuvem.rev=6;nuvem.data.G1.estudos=[estudo('NUVEM',{obs:'novo'})];
  c.cloudApply(nuvem);
  assert.equal(c.data.G1.estudos[0].obs,'novo');
  assert.equal(c._unsavedChanges,false,'sem nada só local, nada fica pendente');
}
// 5. Restauração vinda de outro aparelho continua substituindo tudo.
{
  const c=ctx();
  c.data={__config:{},G1:{cultura:'Soja',estudos:[estudo('NUVEM'),estudo('SO-AQUI')]}};
  c._unsavedChanges=false;
  const nuvem=clone(c.cloudState());nuvem.rev=6;nuvem.data.G1.estudos=[estudo('NUVEM')];nuvem.data.__config.restoreGeneration=Date.now();
  c.cloudApply(nuvem);
  assert.deepEqual([...c.data.G1.estudos.map(s=>s.id)],['NUVEM'],'restauração explícita substitui');
}
// 6. Avaliação prevista vazia que a agenda tirou não faz o aparelho regravar.
{
  const c=ctx();
  c.data={__config:{},G1:{cultura:'Soja',estudos:[estudo('S',{avaliacoes:[{id:'auto_2026-12-08',auto:true,notas:{},variaveis:[]}]})]}};
  c._unsavedChanges=false;
  const nuvem=clone(c.cloudState());nuvem.rev=6;nuvem.data.G1.estudos[0].avaliacoes=[];
  c.cloudApply(nuvem);
  assert.equal(c.data.G1.estudos[0].avaliacoes.length,0,'prevista vazia segue a nuvem');
  assert.equal(c._unsavedChanges,false);
}
console.log('ok test_sync_so_neste_aparelho');
