/* FREIO DA REGRAVAÇÃO EM SEQUÊNCIA (5.4.8). Em 19/12, com a 5.4.6 no ar, a
   configuração foi regravada ~20 vezes por minuto sem ninguém editar. Se a
   mescla que roda depois de cada gravação nunca converge, o aparelho tem de
   parar, avisar e dizer em Versão e diagnóstico qual documento não converge;
   uma edição de verdade volta a subir normalmente. */
const assert=require('assert');
const {initial,database,client,seed,tick,clone,edit}=require('./test_sync_envio_pendente.js');
(async()=>{
  const env=database(),a=client(env.db,initial());
  seed(env,a.c,initial());
  await a.c.cloudPull();await tick();
  const relatos=[];
  a.c.AgractaRuntime={version:'551',report:(k,m,s)=>relatos.push({k,m,s})};
  /* Mescla que nunca converge: cada volta inventa um valor novo na configuração. */
  const original=a.c.cloudMerge;let volta=0;
  a.c.cloudMerge=function(local,nuvem){
    const out=original?original(local,nuvem):clone(nuvem);
    out.data=out.data||{};out.data.__config=Object.assign({},out.data.__config,{instavel:++volta});
    return out;
  };
  const antes=env.commits.length;
  edit(a,'T1R1',7,100);
  await a.c.cloudSave();
  for(let i=0;i<30;i++){await tick();await new Promise(r=>setTimeout(r,2));}
  const gravacoes=env.commits.length-antes;
  assert.ok(gravacoes>=2,'a edição sobe');
  assert.ok(gravacoes<=6,'para de regravar sozinho (gravou '+gravacoes+' vezes)');
  assert.ok(relatos.some(r=>r.k==='sincronização'&&/config\/main \(data\.instavel: number \d+ → number \d+\)/.test(r.m)),'diagnóstico diz qual documento e campo não convergem: '+JSON.stringify(relatos));
  assert.ok(a.c._agSyncAviso&&/regravando a configuração sem parar/.test(a.c._agSyncAviso),'selo avisa');
  /* Parado não volta sozinho a cada minuto. */
  const parado=env.commits.length;
  a.c.agractaConferePendente();
  for(let i=0;i<10;i++){await tick();await new Promise(r=>setTimeout(r,2));}
  assert.equal(env.commits.length,parado,'a conferência de pendentes não religa o laço');
  /* Mescla normal de novo + edição de verdade: sobe e converge. */
  a.c.cloudMerge=original;
  edit(a,'T1R2',8,200);
  a.c.cloudSaveSoon();
  await a.c.cloudSave();
  for(let i=0;i<30;i++){await tick();await new Promise(r=>setTimeout(r,2));}
  const depois=env.commits.length-parado;
  assert.ok(depois>=1&&depois<=2,'edição de verdade depois do freio sobe ('+depois+')');
  assert.equal(a.c._unsavedChanges,false,'e não fica pendente');
  /* Laço por fora (algo pede gravação de novo a cada volta, mudando só a
     configuração): passa de 8 em 1 min, a configuração para de subir e o
     diagnóstico diz o campo. Outras mudanças continuam subindo. */
  const env2=database(),b=client(env2.db,initial());
  seed(env2,b.c,initial());await b.c.cloudPull();await tick();
  const rel2=[];b.c.AgractaRuntime={version:'551',report:(k,m,s)=>rel2.push({k,m,s})};
  const orig2=b.c.cloudMerge;
  b.c.cloudMerge=function(local,nuvem){
    const out=orig2(local,nuvem);
    if(local&&local.data&&local.data.__config&&'giro' in local.data.__config)
      out.data.__config=Object.assign({},out.data.__config,{giro:local.data.__config.giro});
    return out;
  };
  const ini2=env2.commits.length;
  for(let i=0;i<15;i++){
    b.state.data.__config.giro=i;b.c.cloudSaveSoon();await b.c.cloudSave();
    for(let j=0;j<5;j++)await tick();
  }
  const cfg2=env2.commits.length-ini2;
  assert.ok(cfg2>=7&&cfg2<=9,'configuração sozinha para de subir depois de 8 ('+cfg2+')');
  assert.ok(rel2.some(r=>/Campos: data\.giro/.test(r.m)),'diagnóstico diz o campo: '+JSON.stringify(rel2));
  const antes3=env2.commits.length;
  edit(b,'T1R1',5,300);b.c.cloudSaveSoon();await b.c.cloudSave();
  for(let j=0;j<10;j++)await tick();
  assert.ok(env2.commits.length>antes3,'avaliação continua subindo durante a pausa da configuração');
  /* Documento fora da configuração (quadra que não converge, 19/12): o
     diagnóstico diz o campo e o tipo de cada lado, não só o documento. */
  const env3=database(),d=client(env3.db,initial());
  seed(env3,d.c,initial());await d.c.cloudPull();await tick();
  const rel3=[];d.c.AgractaRuntime={version:'559',report:(k,m,s)=>rel3.push({k,m,s})};
  const orig3=d.c.cloudMerge;let volta3=0;
  d.c.cloudMerge=function(local,nuvem){
    const out=orig3(local,nuvem);
    const q=Object.keys(out.data||{}).find(k=>k!=='__config');
    out.data[q]=Object.assign({},out.data[q],{instavel:++volta3});
    return out;
  };
  edit(d,'T1R1',6,400);await d.c.cloudSave();
  for(let i=0;i<30;i++){await tick();await new Promise(r=>setTimeout(r,2));}
  assert.ok(rel3.some(r=>/quadras\/\S+ \(data\.instavel: number \d+ → number \d+\)/.test(r.m)),'diagnóstico diz o campo da quadra: '+JSON.stringify(rel3));
  /* Campo null de um lado e ausente do outro: o diagnóstico diz qual. */
  const env4=database(),e=client(env4.db,initial());
  seed(env4,e.c,initial());await e.c.cloudPull();await tick();
  const rel4=[];e.c.AgractaRuntime={version:'564',report:(k,m,s)=>rel4.push({k,m,s})};
  const orig4=e.c.cloudMerge;let volta4=0;
  e.c.cloudMerge=function(local,nuvem){
    const out=orig4(local,nuvem);
    const q=Object.keys(out.data||{}).find(k=>k!=='__config');
    const c={em:'x'};if((++volta4)%2)c.gps=null;
    out.data[q]=Object.assign({},out.data[q],{carimbo:c});
    return out;
  };
  edit(e,'T1R1',4,600);await e.c.cloudSave();
  for(let i=0;i<30;i++){await tick();await new Promise(r=>setTimeout(r,2));}
  assert.ok(rel4.some(r=>/data\.carimbo\.gps: (null → ausente|ausente → null)/.test(r.m)),'diagnóstico diz o campo null/ausente: '+JSON.stringify(rel4));
  console.log('ok - freio da regravação em sequência');
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
