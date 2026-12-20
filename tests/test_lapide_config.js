/* Lápide de quadra com o nome `__config` (20/12). A configuração mora em
   data.__config, mas não é quadra: a lápide apagava usuários autorizados e
   nomes na mescla, e a gravação seguinte subia a configuração vazia. */
const assert=require('assert');
const {initial,database,client,seed,tick,edit,root,remote}=require('./test_sync_envio_pendente.js');
(async()=>{
  const st=initial();
  st.data.__config={adminEmail:'adm@example.test',allowedUsers:[{email:'a@example.test',addedAt:1}],nomesPorEmail:{'a@example.test':'Fulano, A.'}};
  st._deletedQuadras={__config:5,QX:7};
  const env=database(),a=client(env.db,initial());
  seed(env,a.c,st);
  await a.c.cloudPull();await tick();
  const cfgLocal=(a.state.data||{}).__config||{};
  assert.ok((cfgLocal.allowedUsers||[]).some(u=>u.email==='a@example.test'),'a leitura mantém os autorizados: '+JSON.stringify(cfgLocal));
  edit(a,'T1R1',7,100);await a.c.cloudSave();
  for(let i=0;i<20;i++){await tick();await new Promise(r=>setTimeout(r,2));}
  const doc=env.docs[root+'/config/main']||{};
  const nuvem=remote(env,a.c).data.__config||{};
  assert.ok((nuvem.allowedUsers||[]).length===1,'a nuvem não perde a configuração: '+JSON.stringify(nuvem));
  assert.equal((nuvem.nomesPorEmail||{})['a@example.test'],'Fulano, A.','nomes ficam');
  assert.ok(!(doc.deletedQuadras||{}).__config,'a lápide de __config não sobe de novo');
  assert.equal((doc.deletedQuadras||{}).QX,7,'lápide de quadra de verdade continua');
  console.log('ok - lápide de quadra não apaga a configuração');
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
