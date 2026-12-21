'use strict';
/* E-mail com maiúscula no token (auditoria 01/12/2026, M4).

   O cadastro mora em members/<e-mail em minúsculas>: é assim que o Painel
   Admin grava e que o app e o proxy leem. As regras procuravam o cadastro pelo
   e-mail do token como veio — uma conta cujo token trouxesse maiúscula não
   achava o próprio cadastro e ficava trancada fora, sem motivo na tela. Os
   campos de autor também comparavam com o token exato, e o app grava ora como
   veio (histórico), ora em minúsculas (eventos).

   Roda no emulador, pelo `npm run test:regras`. */
const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,runTransaction,serverTimestamp}=require('firebase/firestore');
const {registrar,comTrilha}=require('./trilha-fixture.cjs');
const E=require('../vendor/eventos-core');
let writeId=0;
function workspaceCommit(db,write){
  return runTransaction(db,async tx=>{
    const root=doc(db,'workspaces/agracta'),snap=await tx.get(root),rev=snap.data().rev+1;
    write(comTrilha(db,tx,rev),rev);
    tx.set(root,{rev,syncProtocol:3,writeId:'maiusculas-test-'+(++writeId),updatedAt:serverTimestamp()},{merge:true});
  });
}
(async()=>{
  const env=await initializeTestEnvironment({projectId:'demo-agracta-integracoes',firestore:{host:'127.0.0.1',port:8088,rules:fs.readFileSync('firestore.rules','utf8')}});
  try{
    await env.clearFirestore();
    const cx=(id,email)=>registrar(env.authenticatedContext(id,{email,email_verified:true}).firestore(),email);
    const TOKEN='Tecnica.Campo@Example.com', CADASTRO='tecnica.campo@example.com';
    const misto=cx('misto',TOKEN), outro=cx('outro','Outra@Example.com');
    await env.withSecurityRulesDisabled(async ctx=>{
      const db=ctx.firestore();
      await setDoc(doc(db,'workspaces/agracta'),{rev:1});
      await setDoc(doc(db,'workspaces/agracta/members/'+CADASTRO),{active:true});
      await setDoc(doc(db,'workspaces/agracta/estudos/E1'),{id:'E1',data:{codigo:'A'}});
    });

    /* O cadastro em minúsculas vale para o token com maiúscula. */
    await assertSucceeds(getDoc(doc(misto,'workspaces/agracta/members/'+CADASTRO)));
    await assertSucceeds(getDoc(doc(misto,'workspaces/agracta')));
    await assertSucceeds(getDoc(doc(misto,'workspaces/agracta/estudos/E1')));
    await assertSucceeds(workspaceCommit(misto,tx=>tx.set(doc(misto,'workspaces/agracta/estudos/E2'),{id:'E2'})));
    /* Quem não tem cadastro continua fora, com ou sem maiúscula. */
    await assertFails(getDoc(doc(outro,'workspaces/agracta')));
    await assertFails(getDoc(doc(outro,'workspaces/agracta/members/'+CADASTRO)));

    /* Histórico: o app grava `por` como veio do token; minúsculas também valem. */
    const reg=(por,rev)=>({rev,colecao:'notas_campo',docId:'N1',acao:'alterar',anterior:{id:'N1'},em:serverTimestamp(),por,porNome:'Técnica'});
    for(const [i,por] of [[1,TOKEN],[2,CADASTRO]]){
      await assertSucceeds(workspaceCommit(misto,(tx,rev)=>{
        tx.set(doc(misto,'workspaces/agracta/estudos/E1'),{id:'E1',data:{codigo:'B'+i}});
        tx.set(doc(misto,'workspaces/agracta/historico/h'+i),reg(por,rev));
      }));
    }
    /* Outra pessoa continua sem poder assinar o registro. */
    await assertFails(workspaceCommit(misto,(tx,rev)=>{
      tx.set(doc(misto,'workspaces/agracta/estudos/E1'),{id:'E1',data:{codigo:'C'}});
      tx.set(doc(misto,'workspaces/agracta/historico/h3'),reg('outra@example.com',rev));
    }));

    /* Eventos: o app grava `enviadoPor` em minúsculas. */
    const ev=E.criar('estudo.reaberto',{entidade:{tipo:'estudo',id:'kEst'},motivo:'teste',rubrica:'reautenticacao-senha'},
      {autor:{email:CADASTRO,nome:'Técnica'},em:'2026-12-03T10:00:00.000Z'}).evento;
    const json=E.serializar(ev);
    const docu=email=>({schema:1,estudo:'kEst',tipo:ev.tipo,json,enviadoPor:email,recebidoEm:serverTimestamp()});
    await assertFails(setDoc(doc(misto,'workspaces/agracta/eventos/'+ev.id),docu('outra@example.com')));
    await assertSucceeds(setDoc(doc(misto,'workspaces/agracta/eventos/'+ev.id),docu(CADASTRO)));

    console.log('E-mail com maiúscula no token: cadastro em minúsculas, histórico e eventos OK.');
  }finally{await env.cleanup();}
})().catch(err=>{console.error(err);process.exitCode=1;});
