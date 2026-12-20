/* Lápide de estudo vazia (20/12, 5.6.1): numa quadra com `_deletedStudies: {}`
   de um lado e sem o campo do outro, a mescla sempre devolvia `{}` e o envio
   não, e o freio da regravação parava em 8 quadras sem ninguém editar
   ("data._deletedStudies: objeto{0} → ausente"). Vazia, a lápide não existe. */
'use strict';
const assert=require('node:assert/strict');
const {createContext}=require('./state-harness.cjs');
const {initial,database,client,seed,tick,edit}=require('./test_sync_envio_pendente.js');
const clone=x=>JSON.parse(JSON.stringify(x));
(async()=>{
  const c=createContext();
  const base={data:{__config:{},Q:{cultura:'Soja',estudos:[{id:'S',aplicacoes:[],avaliacoes:[]}]}},qgeo:{},qgeots:{},locais:{},qlocal:{},qnome:{},rev:1};
  const comVazia=clone(base);comVazia.data.Q._deletedStudies={};
  let m=c.cloudMerge(clone(comVazia),clone(base));
  assert.equal('_deletedStudies' in m.data.Q,false,'aparelho com {} e nuvem sem o campo: sem lápide');
  m=c.cloudMerge(clone(base),clone(comVazia));
  assert.equal('_deletedStudies' in m.data.Q,false,'nuvem com {} e aparelho sem o campo: sem lápide');
  m=c.cloudMerge(clone(base),clone(base));
  assert.equal('_deletedStudies' in m.data.Q,false,'nenhum dos dois: sem lápide');
  const comLapide=clone(base);comLapide.data.Q._deletedStudies={S2:5};
  m=c.cloudMerge(clone(comVazia),clone(comLapide));
  assert.equal(JSON.stringify(m.data.Q._deletedStudies),'{"S2":5}','lápide de verdade continua');
  const flat=c.AgractaFirebase.splitState(comVazia);
  const doc=Object.values(flat.quadras)[0];
  assert.equal('_deletedStudies' in doc.data,false,'o documento da quadra não leva lápide vazia');
  /* Ida e volta pelo banco: aparelho com {} e nuvem sem o campo converge numa gravação. */
  const env=database(),a=client(env.db,initial());
  seed(env,a.c,initial());await a.c.cloudPull();await tick();
  a.state.data.Q1._deletedStudies={};
  const rel=[];a.c.AgractaRuntime={version:'562',report:(k,msg)=>rel.push(msg)};
  const antes=env.commits.length;
  edit(a,'T1R1',9,500);await a.c.cloudSave();
  for(let i=0;i<30;i++){await tick();await new Promise(r=>setTimeout(r,2));}
  assert.ok(env.commits.length-antes<=2,'converge sem regravar ('+(env.commits.length-antes)+')');
  assert.equal(rel.filter(x=>/Não converge/.test(x)).length,0,'freio não dispara: '+JSON.stringify(rel));
  console.log('ok - lápide de estudo vazia não regrava a quadra');
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
