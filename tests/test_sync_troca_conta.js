/* Mesmo navegador, duas contas. Controlamos a ordem das respostas da rede. */
'use strict';
const assert=require('node:assert/strict');
const {initial,database,client,seed,edit}=require('./test_sync_envio_pendente.js');
const ana={uid:'1',email:'ana@x.com',displayName:'Ana'},bia={uid:'2',email:'bia@x.com'};
async function testar(caso){
  const env=database(), a=client(env.db,initial()), c=a.c, fb=c.__testFB;
  seed(env,c,a.state);
  let login,soltar,iniciou;
  const espera=new Promise(r=>soltar=r),inicio=new Promise(r=>iniciou=r);
  const atrasar=()=>{iniciou();return espera;};
  fb.auth={onAuthStateChanged:f=>login=f};
  c.buildAuthGate=c.showAuthGate=c.cloudStart=()=>{};
  c.authInit();
  env.docs['workspaces/agracta/members/'+ana.email]={nome:'Ana'};
  if(caso==='perfil')env.beforeRead=p=>p.endsWith(ana.email)?atrasar():null;
  login({...ana,updateProfile:atrasar});
  if(caso==='offline'){
    await c.cloudPull();
    assert.equal(c.AgractaFirebase.trustedDevice().name,'Ana');
    login(bia);await c.cloudPull();
    assert.notEqual(c.AgractaFirebase.trustedDevice().name,'Ana','nome offline pertence à sessão');
    return;
  }
  let tarefa;
  if(caso==='nome')tarefa=c._saveOwnDisplayName('Ana Silva');
  if(caso==='leitura'||caso==='envio'){
    env.beforeRead=p=>p==='workspaces/agracta'?atrasar():null;
    if(caso==='envio')edit(a,'T1R1',23,123);
    tarefa=caso==='leitura'?c.cloudPull():c.cloudSave();
  }
  await inicio;login(bia);soltar();await tarefa;
  await new Promise(r=>setImmediate(r));
  assert.equal(c._authUser.displayName,'','resposta anterior não muda o nome de Bia');
  assert.equal(c.AgractaFirebase.trustedDevice(),null,'leitura de Ana não autoriza Bia offline');
  assert.equal(env.commits.length,0,'não conclui o envio com outra conta');
}
(async()=>{
  let falhas=0;
  for(const caso of ['perfil','nome','offline','leitura','envio']){
    let timer;
    const limite=new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('A resposta simulada não chegou')),5000);
    });
    try{await Promise.race([testar(caso),limite]);}
    catch(e){console.error(caso,e.message);falhas++;}
    finally{clearTimeout(timer);}
  }
  assert.equal(falhas,0);
})().catch(e=>{console.error(e);process.exitCode=1;});
