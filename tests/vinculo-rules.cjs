'use strict';
/* Revisão do zero (20/12/2026), regras pedidas pelo Victor:
   - vínculo da conta: cadastro com uid só vale para aquela conta; a pessoa grava
     o próprio vínculo uma vez; cadastro "sem login" só se liga com e-mail
     verificado;
   - histórico de id automático não vale para coleção com trilha obrigatória;
   - nome de assinatura: cada um muda só o próprio, o administrador muda todos.
   Roda no emulador pelo `npm run test:regras`. */
const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,updateDoc,runTransaction,serverTimestamp,FieldPath}=require('firebase/firestore');
const F=(...p)=>new FieldPath(...p);
const {registrar,comTrilha}=require('./trilha-fixture.cjs');
let writeId=0;
function commit(db,write){
  return runTransaction(db,async tx=>{
    const root=doc(db,'workspaces/agracta'),snap=await tx.get(root),rev=snap.data().rev+1;
    write(comTrilha(db,tx,rev),rev,tx);
    tx.set(root,{rev,syncProtocol:3,writeId:'vinculo-test-'+(++writeId),updatedAt:serverTimestamp()},{merge:true});
  });
}
const W='workspaces/agracta/';
async function passo(n,f){try{return await f();}catch(e){e.message='[passo '+n+'] '+e.message;console.error('falhou o passo',n);throw e;}}
(async()=>{
  const env=await initializeTestEnvironment({projectId:'demo-agracta-integracoes',firestore:{host:'127.0.0.1',port:8088,rules:fs.readFileSync('firestore.rules','utf8')}});
  try{
    await env.clearFirestore();
    const cx=(id,email,verificado)=>registrar(env.authenticatedContext(id,{email,email_verified:verificado!==false}).firestore(),email);
    const admin=cx('admin','machadovictorchaves@gmail.com'),
          dono=cx('u-dono','ligado@example.com'),
          intruso=cx('u-intruso','ligado@example.com',false),
          legado=cx('u-legado','legado@example.com',false),
          legadoVer=cx('u-legado-v','legado@example.com',true),
          novoSenha=cx('u-senha','semlogin@example.com',false),
          novoGoogle=cx('u-google','semlogin2@example.com',true),
          tec=cx('u-tec','tec@example.com',true),
          outra=cx('u-outra','outra@example.com',true);
    await env.withSecurityRulesDisabled(async ctx=>{
      const db=ctx.firestore();
      await setDoc(doc(db,'workspaces/agracta'),{rev:1});
      await setDoc(doc(db,W+'members/ligado@example.com'),{active:true,uid:'u-dono'});
      await setDoc(doc(db,W+'members/legado@example.com'),{active:true});
      await setDoc(doc(db,W+'members/semlogin@example.com'),{active:true,semLogin:true});
      await setDoc(doc(db,W+'members/semlogin2@example.com'),{active:true,semLogin:true});
      await setDoc(doc(db,W+'members/semlogin3@example.com'),{active:true,semLogin:true});
      await setDoc(doc(db,W+'members/tec@example.com'),{active:true,papel:'tecnico'});
      await setDoc(doc(db,W+'members/outra@example.com'),{active:true,papel:'tecnico'});
      await setDoc(doc(db,W+'estudos/E1'),{id:'E1',data:{codigo:'A'}});
      await setDoc(doc(db,W+'config/main'),{data:{allowedUsers:[],perfisEquip:{},nomesPorEmail:{'tec@example.com':'Tec','outra@example.com':'Outra'},
        nomesPorEmailTS:{'tec@example.com':1,'outra@example.com':1}}});
    });
    const E1=W+'estudos/E1';

    /* Cadastro ligado: só a conta dele passa. */
    await passo(1,()=>assertSucceeds(getDoc(doc(dono,E1))));
    await passo(2,()=>assertFails(getDoc(doc(intruso,E1))));
    /* Cadastro sem vínculo: e-mail não verificado é recusado (P0-08/SY-01); verificado entra. */
    await passo(3,()=>assertFails(getDoc(doc(legado,E1))));
    await passo(301,()=>assertSucceeds(getDoc(doc(legadoVer,E1))));
    /* A pessoa grava o próprio vínculo uma vez, só com a conta da sessão e e-mail verificado. */
    const vinc=(db,email,uid)=>updateDoc(doc(db,W+'members/'+email),{uid,uidEm:serverTimestamp()});
    await passo(4,()=>assertFails(vinc(legadoVer,'legado@example.com','u-outro')));
    await passo(5,()=>assertFails(updateDoc(doc(legadoVer,W+'members/legado@example.com'),{uid:'u-legado-v',uidEm:serverTimestamp(),active:true,papel:'diretor'})));
    await passo(601,()=>assertFails(vinc(legado,'legado@example.com','u-legado')));
    await passo(6,()=>assertSucceeds(vinc(legadoVer,'legado@example.com','u-legado-v')));
    await passo(7,()=>assertFails(vinc(legadoVer,'legado@example.com','u-legado-v')));
    await passo(8,()=>assertFails(vinc(intruso,'ligado@example.com','u-intruso')));
    /* Ninguém liga o cadastro de outra pessoa. */
    await passo(9,()=>assertFails(vinc(tec,'outra@example.com','u-tec')));
    /* Cadastro "sem login": senha criada por qualquer um não liga; Google (verificado) liga. */
    await passo(10,()=>assertFails(vinc(novoSenha,'semlogin@example.com','u-senha')));
    await passo(11,()=>assertSucceeds(vinc(novoGoogle,'semlogin2@example.com','u-google')));
    /* Leitura e gravação seguem a condição do vínculo. */
    const grava=(db,v)=>commit(db,t=>t.update(doc(db,E1),'data.codigo',v));
    await passo(14,()=>assertFails(getDoc(doc(novoSenha,E1))));
    await passo(15,()=>assertFails(getDoc(doc(novoSenha,'workspaces/agracta'))));
    await passo(16,()=>assertFails(grava(novoSenha,'X')));
    await passo(17,()=>assertSucceeds(getDoc(doc(novoSenha,W+'members/semlogin@example.com')))); /* o próprio cadastro: é como o app explica a recusa */
    /* Quem entra hoje continua entrando. */
    await passo(18,()=>assertSucceeds(getDoc(doc(cx('u-google3','semlogin3@example.com',true),E1)))); /* Google, primeira entrada, antes do vínculo */
    await passo(19,()=>assertSucceeds(grava(cx('u-google3','semlogin3@example.com',true),'B')));
    await passo(22,()=>assertSucceeds(grava(dono,'C')));       /* criado pelo painel: uid gravado */
    await passo(23,()=>assertSucceeds(getDoc(doc(cx('u-dono','ligado@example.com',false),E1)))); /* senha do painel não tem e-mail verificado */
    await passo(24,()=>assertSucceeds(grava(tec,'D')));        /* membro com e-mail verificado */
    await passo(25,()=>assertSucceeds(getDoc(doc(cx('admin2','machadovictorchaves@gmail.com',false),E1))));
    /* Aparelho que ficou sem sinal: a mesma conta, já ligada, volta a gravar. */
    await passo(26,()=>assertSucceeds(grava(novoGoogle,'E')));
    /* O administrador cria o acesso de quem estava "sem login": a senha do painel passa. */
    await passo(27,()=>assertSucceeds(updateDoc(doc(admin,W+'members/semlogin@example.com'),{semLogin:false,uid:'u-painel'})));
    await passo(28,()=>assertSucceeds(getDoc(doc(cx('u-painel','semlogin@example.com',false),E1))));
    await passo(29,()=>assertFails(getDoc(doc(novoSenha,E1))));
    /* O administrador refaz o acesso: solta ou troca o vínculo. */
    await passo(12,()=>assertSucceeds(updateDoc(doc(admin,W+'members/ligado@example.com'),{uid:'u-intruso'})));
    await passo(13,()=>assertSucceeds(getDoc(doc(intruso,E1))));

    /* Histórico de id automático não descreve coleção com trilha obrigatória. */
    const reg=(rev,colecao,docId)=>({rev,colecao,docId,acao:'alterar',anterior:{x:1},em:serverTimestamp(),por:'tec@example.com',porNome:'Tec'});
    await passo(20,()=>assertFails(commit(tec,(t,rev,tx)=>tx.set(doc(tec,W+'historico/auto1'),reg(rev,'avaliacoes','X')))));
    await passo(21,()=>assertSucceeds(commit(tec,(t,rev,tx)=>tx.set(doc(tec,W+'historico/auto2'),reg(rev,'notas_campo','N1')))));

    /* Nome de assinatura: cada um o seu. */
    const cfg=W+'config/main';
    await passo(30,()=>assertSucceeds(commit(tec,t=>t.update(doc(tec,cfg),F('data','nomesPorEmail','tec@example.com'),'Técnico Novo',F('data','nomesPorEmailTS','tec@example.com'),2))));
    await passo(31,()=>assertFails(commit(tec,t=>t.update(doc(tec,cfg),F('data','nomesPorEmail','outra@example.com'),'Nome Falso'))));
    await passo(32,()=>assertFails(commit(tec,t=>t.update(doc(tec,cfg),F('data','nomesPorEmailTS','outra@example.com'),99))));
    await passo(33,()=>assertSucceeds(commit(admin,t=>t.update(doc(admin,cfg),F('data','nomesPorEmail','outra@example.com'),'Outra Silva'))));
    /* Gravar a configuração sem mexer em nomes nem allowedUsers continua livre; allowedUsers pede admin/restaurar. */
    await passo(34,()=>assertSucceeds(commit(tec,t=>t.update(doc(tec,cfg),'data.perfisEquip',{drone:{speed:'20'}}))));
    await passo(35,()=>assertFails(commit(tec,t=>t.update(doc(tec,cfg),'data.allowedUsers',[{email:'x@example.com'}]))));

    console.log('Vínculo da conta, histórico avulso nas coleções com trilha e nome de assinatura por pessoa OK.');
  }finally{await env.cleanup();}
})().catch(e=>{console.error(e);process.exit(1);});
