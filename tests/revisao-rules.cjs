'use strict';
/* Revisão do código (lote 3): o que o banco passa a trancar.
   - finalizado = finalizacao.em, como no app: apagar só o `em` é reabrir;
   - fechado antes e depois: a assinatura não muda sem papel;
   - lápide nova (exclusão) no estudo ou na quadra pede excluir;
   - restoreGeneration (restauração) pede restaurar;
   - arquivo de finalizações: só criar; apagar/reescrever pede excluir;
   - relatório do patrocinador: membro só com atualização automática; apagar, só o admin. */
const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,runTransaction,serverTimestamp,deleteField}=require('firebase/firestore');
const {registrar,comTrilha}=require('./trilha-fixture.cjs');
let writeId=0;
function commit(db,write){
  return runTransaction(db,async tx=>{
    const root=doc(db,'workspaces/agracta'),snap=await tx.get(root),rev=snap.data().rev+1;
    write(comTrilha(db,tx,rev),rev);
    tx.set(root,{rev,syncProtocol:3,writeId:'revisao-test-'+(++writeId),updatedAt:serverTimestamp()},{merge:true});
  });
}
const W='workspaces/agracta/';
async function passo(n,f){try{return await f();}catch(e){e.message='[passo '+n+'] '+e.message;console.error('falhou o passo',n);throw e;}}
const estudo=(id,extra)=>({id,quadraId:'Q1',order:0,data:Object.assign({id,codigo:id},extra||{})});
const FIN={em:'2026-10-16T10:00:00.000Z',por:'dir@example.com',nome:'Diretora',rubrica:'sha256:abc'};
const relatorio=()=>({schema:1,codigo:'E1',resultados:[],tratamentos:[],sourceRev:1});
(async()=>{
  const env=await initializeTestEnvironment({projectId:'demo-agracta-integracoes',firestore:{host:'127.0.0.1',port:8088,rules:fs.readFileSync('firestore.rules','utf8')}});
  try{
    await env.clearFirestore();
    const cx=(id,email)=>registrar(env.authenticatedContext(id,{email,email_verified:true}).firestore(),email);
    const admin=cx('admin','machadovictorchaves@gmail.com'),tec=cx('tec','tec@example.com'),
          sup=cx('sup','sup@example.com'),dir=cx('dir','dir@example.com');
    await env.withSecurityRulesDisabled(async ctx=>{
      const db=ctx.firestore();
      await setDoc(doc(db,'workspaces/agracta'),{rev:1});
      await setDoc(doc(db,W+'members/tec@example.com'),{active:true,papel:'tecnico'});
      await setDoc(doc(db,W+'members/sup@example.com'),{active:true,papel:'supervisor'});
      await setDoc(doc(db,W+'members/dir@example.com'),{active:true,papel:'diretor'});
      await setDoc(doc(db,W+'estudos/F1'),estudo('F1',{finalizacao:FIN}));
      await setDoc(doc(db,W+'estudos/F2'),estudo('F2',{finalizacao:FIN}));
      await setDoc(doc(db,W+'estudos/A1'),estudo('A1',{_deletedAvaliacoes:{V1:100}}));
      await setDoc(doc(db,W+'quadras/Q1'),{id:'Q1',data:{_deletedStudies:{X:1}}});
      await setDoc(doc(db,W+'config/main'),{data:{restoreGeneration:5,allowedUsers:[]}});
      await setDoc(doc(db,W+'config/sobra'),{data:{}});
      await setDoc(doc(db,W+'estudos_arquivo/R1'),{chave:'R1',estudoId:'F1',data:{em:'x'}});
      await setDoc(doc(db,'clientPortals/P1'),{nome:'P',active:true,auto:false,studies:['E1'],schema:1,accessVersion:'v1'});
      await setDoc(doc(db,'clientPortals/P2'),{nome:'P',active:true,auto:true,studies:['E1'],schema:1,accessVersion:'v1'});
      await setDoc(doc(db,'clientPortals/P2/reports/E1'),relatorio());
    });
    const ref=(db,p)=>doc(db,W+p);

    /* Item 11: apagar só finalizacao.em é reabrir. */
    await passo(1,()=>assertFails(commit(tec,tx=>tx.update(ref(tec,'estudos/F1'),'data.finalizacao.em',deleteField()))));
    await passo(2,()=>assertFails(commit(tec,tx=>tx.update(ref(tec,'estudos/F1'),'data.finalizacao.em',''))));
    /* Trocar quem assinou, com o estudo fechado dos dois lados, é refazer a finalização. */
    await passo(3,()=>assertFails(commit(tec,tx=>tx.update(ref(tec,'estudos/F1'),'data.finalizacao.por','tec@example.com'))));
    await passo(4,()=>assertSucceeds(commit(dir,tx=>tx.update(ref(dir,'estudos/F2'),'data.finalizacao.nome','Diretora (nome completo)'))));
    /* Gravar o estudo fechado sem mexer na finalização continua livre. */
    await passo(5,()=>assertSucceeds(commit(tec,tx=>tx.update(ref(tec,'estudos/F1'),'data.cultura','Soja'))));
    /* O supervisor reabre apagando só o `em` (tem o papel). */
    await passo(6,()=>assertSucceeds(commit(sup,tx=>tx.update(ref(sup,'estudos/F1'),'data.finalizacao.em',deleteField()))));
    /* Revisão de acesso (19/12/2026): reassinar um estudo que segue fechado é
       finalizar. O papel de reabrir não basta. */
    await passo(61,()=>assertFails(commit(sup,tx=>tx.update(ref(sup,'estudos/F2'),'data.finalizacao.por','sup@example.com'))));
    await passo(62,()=>assertFails(commit(sup,tx=>tx.update(ref(sup,'estudos/F2'),'data.finalizacao.nome','Supervisor'))));

    /* Item 12: lápide nova no estudo ou na quadra é exclusão. */
    await passo(7,()=>assertFails(commit(tec,tx=>tx.update(ref(tec,'estudos/A1'),'data._deletedAvaliacoes.V2',200))));
    await passo(8,()=>assertFails(commit(tec,tx=>tx.update(ref(tec,'estudos/A1'),'data._deletedAplicacoes',{P9:200}))));
    await passo(9,()=>assertFails(commit(tec,tx=>tx.update(ref(tec,'quadras/Q1'),'data._deletedStudies.E9',200))));
    /* Regravar as lápides que já existem (mescla) não é excluir. */
    await passo(10,()=>assertSucceeds(commit(tec,tx=>tx.set(ref(tec,'estudos/A1'),estudo('A1',{_deletedAvaliacoes:{V1:100},cultura:'Milho'})))));
    await passo(11,()=>assertSucceeds(commit(tec,tx=>tx.update(ref(tec,'quadras/Q1'),'data.nota','x'))));
    await passo(12,()=>assertSucceeds(commit(sup,tx=>tx.update(ref(sup,'estudos/A1'),'data._deletedAvaliacoes.V2',200))));
    await passo(13,()=>assertSucceeds(commit(sup,tx=>tx.update(ref(sup,'quadras/Q1'),'data._deletedStudies.E9',200))));
    /* Estudo novo do técnico, sem lápide, segue normal. */
    await passo(14,()=>assertSucceeds(commit(tec,tx=>tx.set(ref(tec,'estudos/N1'),estudo('N1')))));
    /* Finalizar é assinar em nome próprio: finalizacao.por = a conta da sessão. */
    const fin=por=>Object.assign({},FIN,{em:'2026-12-19T10:00:00.000Z',por});
    await passo(141,()=>assertFails(commit(dir,tx=>tx.update(ref(dir,'estudos/N1'),'data.finalizacao',fin('outra@example.com')))));
    await passo(142,()=>assertFails(commit(dir,tx=>tx.update(ref(dir,'estudos/N1'),'data.finalizacao',fin('')))));
    await passo(143,()=>assertFails(commit(sup,tx=>tx.update(ref(sup,'estudos/N1'),'data.finalizacao',fin('sup@example.com')))));
    await passo(144,()=>assertSucceeds(commit(dir,tx=>tx.update(ref(dir,'estudos/N1'),'data.finalizacao',fin('Dir@Example.com')))));

    /* Item 25: restoreGeneration só com o papel restaurar. */
    await passo(15,()=>assertFails(commit(tec,tx=>tx.update(ref(tec,'config/main'),'data.restoreGeneration',9999999999999))));
    await passo(16,()=>assertSucceeds(commit(tec,tx=>tx.update(ref(tec,'config/main'),'data.perfisEquip',{drone:{speed:'20'}}))));
    await passo(161,()=>assertFails(commit(tec,tx=>tx.update(ref(tec,'config/main'),'data.allowedUsers',[{email:'x@example.com'}]))));
    await passo(162,()=>assertFails(commit(tec,tx=>tx.update(ref(tec,'config/main'),'deletedQuadras',{__isms:1}))));
    await passo(163,()=>assertFails(commit(tec,tx=>tx.set(ref(tec,'quadras/X19pc21z'),{id:'__isms',data:{escopo:'falso'}}))));
    await passo(164,()=>assertSucceeds(commit(admin,tx=>tx.set(ref(admin,'quadras/X19pc21z'),{id:'__isms',data:{escopo:'ok'}}))));
    await passo(17,()=>assertSucceeds(commit(sup,tx=>tx.update(ref(sup,'config/main'),'data.restoreGeneration',6))));
    /* Apagar a configuração levava lápides e restauração junto; o app nunca apaga. */
    await passo(171,()=>assertFails(commit(tec,tx=>tx.delete(ref(tec,'config/main')))));
    await passo(172,()=>assertFails(commit(tec,tx=>tx.delete(ref(tec,'config/sobra')))));
    await passo(173,()=>assertSucceeds(commit(sup,tx=>tx.delete(ref(sup,'config/sobra')))));
    /* O técnico continua excluindo quadra (a tela deixa, se vazia) e gravando
       a lápide dela; a lápide de quadra com estudo o app ignora na leitura
       (tests/test_lapide_quadra.js). */
    await passo(174,()=>assertSucceeds(commit(tec,tx=>{tx.update(ref(tec,'config/main'),'deletedQuadras',{QV:1});tx.delete(ref(tec,'quadras/Q1'));})));

    /* Item 24: arquivo de finalizações só se cria. */
    await passo(18,()=>assertSucceeds(commit(tec,tx=>tx.set(ref(tec,'estudos_arquivo/R2'),{chave:'R2',estudoId:'F1',data:{em:'y'}}))));
    await passo(19,()=>assertFails(commit(tec,tx=>tx.set(ref(tec,'estudos_arquivo/R1'),{chave:'R1',estudoId:'F1',data:{em:'adulterado'}}))));
    await passo(20,()=>assertFails(commit(tec,tx=>tx.delete(ref(tec,'estudos_arquivo/R1')))));
    await passo(21,()=>assertSucceeds(commit(sup,tx=>tx.delete(ref(sup,'estudos_arquivo/R2')))));

    /* Item 27: o portal do patrocinador foi retirado (13/12/2026). clientPortals
       caiu no "nega tudo": ninguém publica nem lê, nem o administrador. */
    const rep=(db,p)=>doc(db,'clientPortals/'+p+'/reports/E1');
    await passo(22,()=>assertFails(setDoc(rep(tec,'P2'),relatorio())));
    await passo(23,()=>assertFails(setDoc(rep(admin,'P1'),relatorio())));
    await passo(24,()=>assertFails(runTransaction(tec,async tx=>{await tx.get(rep(tec,'P2'));})));
    await passo(25,()=>assertFails(runTransaction(admin,async tx=>{await tx.get(rep(admin,'P2'));})));

    /* Item 14: o registro de histórico tem a revisão da própria gravação. */
    const hist=(db,rev)=>({rev,colecao:'notas_campo',docId:'N1',acao:'alterar',anterior:null,em:serverTimestamp(),por:'tec@example.com'});
    await passo(90,()=>assertFails(runTransaction(tec,async tx=>{
      const root=doc(tec,'workspaces/agracta'),snap=await tx.get(root),rev=snap.data().rev+1;
      tx.set(doc(tec,W+'historico/h-falso'),hist(tec,rev+50));
      tx.set(root,{rev,syncProtocol:3,writeId:'revisao-test-'+(++writeId),updatedAt:serverTimestamp()},{merge:true});
    })));
    await passo(91,()=>assertSucceeds(runTransaction(tec,async tx=>{
      const root=doc(tec,'workspaces/agracta'),snap=await tx.get(root),rev=snap.data().rev+1;
      tx.set(doc(tec,W+'historico/h-certo'),hist(tec,rev));
      tx.set(root,{rev,syncProtocol:3,writeId:'revisao-test-'+(++writeId),updatedAt:serverTimestamp()},{merge:true});
    })));

    console.log('Revisão (lote 3 e acesso): finalização por finalizacao.em, assinatura só com finalizar, finalização em nome próprio, config/main sem apagar, lápides, restauração, arquivo e relatório do patrocinador e revisão do histórico OK.');
  }finally{await env.cleanup();}
})().catch(err=>{console.error(err);process.exitCode=1;});
