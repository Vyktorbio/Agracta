'use strict';
/* A trilha de auditoria do estudo só cresce (27/12/2026). Linha gravada continua, igual;
   linha nova entra no fim ou no meio (a de um colega sem sinal chega depois). Vale para
   todos os papéis, no formato em que o app grava lista. Roda no emulador (npm run test:regras). */
const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,runTransaction,serverTimestamp,FieldPath}=require('firebase/firestore');
const W='workspaces/agracta/';let writeId=0;
const lista=a=>({_agractaArray:true,_agractaLength:a.length,_agractaItems:Object.fromEntries(a.map((x,i)=>[String(i),x]))});
const L=(n,x)=>Object.assign({ts:n,iso:'i'+n,user:'Ana',por:null,action:'Edição',details:'linha '+n,mudancas:lista([{de:'1',para:String(n)}])},x||{});
const est=(a,x)=>({id:'E1',quadraId:'Q1',data:Object.assign({id:'E1',codigo:'E1',audit:lista(a)},x||{})});
function commit(db,email,write){
  return runTransaction(db,async tx=>{
    const root=doc(db,'workspaces/agracta'),rev=(await tx.get(root)).data().rev+1;
    write(tx);
    tx.set(doc(db,W+'historico/'+rev+'~estudos~E1'),{rev,colecao:'estudos',docId:'E1',acao:'alterar',em:serverTimestamp(),por:email,porNome:'Teste',
      anterior:{_parcial:true,campos:[{c:'["data","x"]',ausente:true}]}});
    tx.set(root,{rev,syncProtocol:3,writeId:'cresce-'+(++writeId),updatedAt:serverTimestamp()},{merge:true});
  });
}
(async()=>{
  const env=await initializeTestEnvironment({projectId:'demo-agracta-integracoes',firestore:{host:'127.0.0.1',port:8088,rules:fs.readFileSync('firestore.rules','utf8')}});
  try{
    await env.clearFirestore();
    const TEC='tec@example.com',DIR='dir@example.com',ADM='machadovictorchaves@gmail.com';
    const cx=(id,email)=>env.authenticatedContext(id,{email,email_verified:true}).firestore();
    const tec=cx('tec',TEC),dir=cx('dir',DIR),adm=cx('admin',ADM);
    const semeia=d=>env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),W+'estudos/E1'),d));
    await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();
      await setDoc(doc(db,'workspaces/agracta'),{rev:1});
      await setDoc(doc(db,W+'members/'+TEC),{active:true,papel:'tecnico'});
      await setDoc(doc(db,W+'members/'+DIR),{active:true,papel:'diretor'});});
    const poe=(db,email,d)=>commit(db,email,tx=>tx.set(doc(db,W+'estudos/E1'),d));
    const passo=async(n,p)=>{try{await p;}catch(e){e.message='['+n+'] '+e.message;throw e;}};
    const tres=[L(1),L(3),L(5)];
    await semeia(est(tres));
    for(const [q,db,e] of [['técnico',tec,TEC],['diretor',dir,DIR],['administrador',adm,ADM]]){
      await passo(q+' tira linha',assertFails(poe(db,e,est([L(1),L(5)]))));
      await passo(q+' reescreve linha',assertFails(poe(db,e,est([L(1),L(3,{details:'outra coisa'}),L(5)]))));
      await passo(q+' esvazia',assertFails(poe(db,e,est([]))));
      await passo(q+' apaga o campo',assertFails(poe(db,e,{id:'E1',data:{id:'E1',codigo:'E1'}})));
      await passo(q+' troca o formato',assertFails(poe(db,e,{id:'E1',data:{id:'E1',audit:tres}})));
    }
    const curta=est(tres);curta.data.audit._agractaLength=1;
    await passo('esconde pelo tamanho',assertFails(poe(tec,TEC,curta)));
    await passo('troca uma linha enquanto acrescenta',assertFails(poe(tec,TEC,est([L(1),L(3,{user:'Bia'}),L(5),L(6)]))));
    await passo('muda por dentro',assertFails(commit(tec,TEC,tx=>tx.update(doc(tec,W+'estudos/E1'),new FieldPath('data','audit','_agractaItems','1','details'),'x'))));
    /* O que o app faz. */
    await passo('outra mudança, trilha igual',assertSucceeds(poe(tec,TEC,est(tres,{nome:'Novo'}))));
    await passo('linha no fim',assertSucceeds(poe(tec,TEC,est(tres.concat([L(6)])))));
    await passo('linha no fim, só o campo',assertSucceeds(commit(tec,TEC,tx=>tx.update(doc(tec,W+'estudos/E1'),new FieldPath('data','audit','_agractaItems','4'),L(7),new FieldPath('data','audit','_agractaLength'),5))));
    await passo('linha antiga chega depois, no meio',assertSucceeds(poe(tec,TEC,est([L(1),L(2),L(3),L(5),L(6),L(7)]))));
    const d=(await getDoc(doc(adm,W+'estudos/E1'))).data();
    if(d.data.audit._agractaLength!==6)throw new Error('trilha final com '+d.data.audit._agractaLength+' linhas');
    /* Trilha grande, com linha no meio. */
    const g=Array.from({length:900},(_,i)=>L(i*2+10));await semeia(est(g));
    await passo('900 linhas, uma no meio',assertSucceeds(poe(tec,TEC,est(g.slice(0,300).concat([L(609)],g.slice(300))))));
    /* Estudo sem trilha, com trilha vazia ou em formato antigo continua gravando. */
    await semeia({id:'E1',data:{id:'E1',codigo:'E1'}});await passo('sem trilha',assertSucceeds(poe(tec,TEC,est([L(1)]))));
    await semeia(est([]));await passo('trilha vazia',assertSucceeds(poe(tec,TEC,est([L(1)]))));
    await semeia({id:'E1',data:{id:'E1',audit:tres}});await passo('formato antigo',assertSucceeds(poe(tec,TEC,est(tres))));
    /* SY-05: apagar entrada duplicada inserindo uma falsa deve falhar. */
    await semeia(est([L(1),L(1),L(5)]));
    await passo('troca duplicata por linha falsa',assertFails(poe(tec,TEC,est([L(1),L(5),L(9)]))));
    await passo('adiciona preservando duplicata',assertSucceeds(poe(tec,TEC,est([L(1),L(1),L(5),L(9)]))));
    console.log('Trilha do estudo: só cresce, para todos os papéis; linha no fim, no meio, duplicata preservada e estudo antigo gravam OK.');
  }finally{await env.cleanup();}
})().catch(e=>{console.error(e);process.exitCode=1;});
