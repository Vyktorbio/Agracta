/* Carimbo sem null no documento (20/12, 5.6.3): o carimbo nasce com gps,
   clima e ndvi null; a nuvem guardava os 11 campos, a mescla (_mergeCarimbo)
   devolvia sem os null e o aparelho regravava avaliações sem ninguém editar.
   A rubrica null (invalidação ao reabrir) continua no documento. */
'use strict';
const assert=require('node:assert/strict');
const {createContext}=require('./state-harness.cjs');
const {initial,database,client,seed,tick,edit}=require('./test_sync_envio_pendente.js');
const clone=x=>JSON.parse(JSON.stringify(x));
const CARIMBO={ts:1,iso:'2026-12-14T10:00:00Z',fuso:'America/Sao_Paulo',data:'14/12/2026 07:00',dataEvento:'2026-12-14',horaEvento:null,centro:null,app:'563',gps:null,clima:null,ndvi:null};
(async()=>{
  const c=createContext();
  const st=initial();st.data.Q1.estudos[0].avaliacoes[0].carimbo=Object.assign({},CARIMBO,{rubrica:null});
  st.data.Q1.estudos[0].aplicacoes=[{id:'AP1',data:'2026-12-01',carimbo:clone(CARIMBO)}];
  const flat=c.AgractaFirebase.splitState(st);
  const av=Object.values(flat.avaliacoes)[0].data.carimbo, ap=Object.values(flat.aplicacoes)[0].data.carimbo;
  ['gps','clima','ndvi','horaEvento','centro'].forEach(k=>{
    assert.equal(k in av,false,'avaliação sem '+k+' null');
    assert.equal(k in ap,false,'aplicação sem '+k+' null');
  });
  assert.equal('rubrica' in av && av.rubrica===null,true,'rubrica null continua (invalidação)');
  assert.equal(av.dataEvento,'2026-12-14','o resto do carimbo fica');
  assert.ok('gps' in st.data.Q1.estudos[0].avaliacoes[0].carimbo,'o estado do aparelho não é alterado');
  /* Ida e volta: aparelho e nuvem com o carimbo de 11 campos convergem. */
  const ini=initial();ini.data.Q1.estudos[0].avaliacoes[0].carimbo=clone(CARIMBO);ini.data.Q1.estudos[0].avaliacoes[0]._ts=5;
  const env=database(),a=client(env.db,clone(ini));
  seed(env,a.c,clone(ini));
  /* nuvem como estava antes da correção: carimbo com os null */
  Object.keys(env.docs).filter(k=>k.includes('/avaliacoes/')).forEach(k=>{env.docs[k].data.carimbo=clone(CARIMBO);});
  await a.c.cloudPull();await tick();
  const rel=[];a.c.AgractaRuntime={version:'564',report:(k,m)=>rel.push(m)};
  const antes=env.commits.length;
  edit(a,'T1R1',3,700);await a.c.cloudSave();
  for(let i=0;i<30;i++){await tick();await new Promise(r=>setTimeout(r,2));}
  assert.ok(env.commits.length-antes<=2,'converge sem regravar ('+(env.commits.length-antes)+')');
  assert.equal(rel.filter(x=>/Não converge/.test(x)).length,0,'freio não dispara: '+JSON.stringify(rel));
  console.log('ok - carimbo sem null no documento');
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
