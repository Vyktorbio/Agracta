'use strict';
/* Bug 14 (revisão do código, 12/12/2026): a trilha `historico` era opcional
   para o banco. O app grava o registro junto com cada mudança, mas o banco não
   exigia que ele existisse: pelo SDK, um técnico mudava uma nota de avaliação —
   inclusive de estudo finalizado — sem deixar rastro.

   Agora, nas coleções que são dado bruto de estudo (estudos, estudos_arquivo,
   aplicacoes, avaliacoes), criar, alterar ou apagar um documento exige, no
   MESMO envio, o registro do histórico com id previsível
   `<rev>~<coleção>~<id do documento>`. A regra do histórico confere que um
   registro com esse formato de id descreve exatamente esse documento e essa
   revisão — não dá para cumprir a exigência com um registro de outro documento.

   Roda no emulador, pelo mesmo `npm run test:regras` do CI. */
const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,runTransaction,serverTimestamp}=require('firebase/firestore');
const {LIMITE_TRILHA_POR_ENVIO}=require('../vendor/versoes-core.js');
const W='workspaces/agracta/';
let writeId=0;
async function passo(n,f){try{return await f();}catch(e){e.message='[passo '+n+'] '+e.message;console.error('falhou o passo',n);throw e;}}

/* Uma gravação como a do app: dados, histórico e revisão na mesma transação.
   `write(tx,rev,trilha)` recebe `trilha(colecao,docId,acao,extra)`, que grava
   o registro com o id previsível (ou com o id que `extra.id` pedir). */
function commit(db,email,write){
  return runTransaction(db,async tx=>{
    const root=doc(db,'workspaces/agracta'),snap=await tx.get(root),rev=snap.data().rev+1;
    const trilha=(colecao,docId,acao,extra)=>{
      extra=Object.assign({},extra||{});
      const id=extra.id||(rev+'~'+colecao+'~'+docId);delete extra.id;
      tx.set(doc(db,W+'historico/'+id),Object.assign({rev,colecao,docId,acao,anterior:null,
        em:serverTimestamp(),por:email,porNome:'Teste'},extra));
    };
    write(tx,rev,trilha);
    tx.set(root,{rev,syncProtocol:3,writeId:'trilha-test-'+(++writeId),updatedAt:serverTimestamp()},{merge:true});
  });
}
const av=(id,v)=>({id,estudoId:'E1',data:{id,notas:{T1R1:{v}}}});
/* Anterior gravado por campos, como o app faz em documento grande. */
const ANT={_parcial:true,campos:[{c:'["data","x"]',ausente:true}]};

(async()=>{
  const env=await initializeTestEnvironment({projectId:'demo-agracta-integracoes',firestore:{host:'127.0.0.1',port:8088,rules:fs.readFileSync('firestore.rules','utf8')}});
  try{
    await env.clearFirestore();
    const cx=(id,email)=>env.authenticatedContext(id,{email,email_verified:true}).firestore();
    const TEC='tec@example.com',SUP='sup@example.com',ADM='machadovictorchaves@gmail.com';
    const tec=cx('tec',TEC),sup=cx('sup',SUP),admin=cx('admin',ADM);
    await env.withSecurityRulesDisabled(async ctx=>{
      const db=ctx.firestore();
      await setDoc(doc(db,'workspaces/agracta'),{rev:1});
      await setDoc(doc(db,W+'members/'+TEC),{active:true,papel:'tecnico'});
      await setDoc(doc(db,W+'members/'+SUP),{active:true,papel:'supervisor'});
      await setDoc(doc(db,W+'estudos/E1'),{id:'E1',data:{id:'E1',codigo:'E1',
        finalizacao:{em:'2026-10-16T10:00:00.000Z',por:'dir@example.com',nome:'Diretora',rubrica:'sha256:abc'}}});
      await setDoc(doc(db,W+'avaliacoes/V1'),av('V1',7));
      await setDoc(doc(db,W+'avaliacoes/V2'),av('V2',5));
      await setDoc(doc(db,W+'aplicacoes/P1'),{id:'P1',data:{id:'P1',estudoId:'E1'}});
    });
    const ref=(db,p)=>doc(db,W+p);
    const nota=async()=>(await getDoc(ref(admin,'avaliacoes/V1'))).data().data.notas.T1R1.v;

    /* O BUG: o técnico muda a nota de uma avaliação de estudo finalizado, sem
       registro no histórico. Tem de ser recusado — e a nota fica como estava. */
    await passo(1,()=>assertFails(commit(tec,TEC,tx=>tx.update(ref(tec,'avaliacoes/V1'),'data.notas.T1R1.v',9))));
    if(await nota()!==7)throw new Error('[passo 1] a nota mudou sem registro no histórico');
    /* Também por set inteiro, criação e exclusão. */
    await passo(2,()=>assertFails(commit(tec,TEC,tx=>tx.set(ref(tec,'avaliacoes/V1'),av('V1',9)))));
    await passo(3,()=>assertFails(commit(tec,TEC,tx=>tx.set(ref(tec,'avaliacoes/V9'),av('V9',1)))));
    await passo(4,()=>assertFails(commit(sup,SUP,tx=>tx.delete(ref(sup,'avaliacoes/V2')))));
    /* E nas outras coleções de dado bruto. */
    await passo(5,()=>assertFails(commit(tec,TEC,tx=>tx.update(ref(tec,'estudos/E1'),'data.cultura','Soja'))));
    await passo(6,()=>assertFails(commit(tec,TEC,tx=>tx.update(ref(tec,'aplicacoes/P1'),'data.dose',2))));
    await passo(7,()=>assertFails(commit(tec,TEC,tx=>tx.set(ref(tec,'estudos_arquivo/R1'),{chave:'R1',estudoId:'E1',data:{em:'x'}}))));

    /* Registro que não cumpre a exigência: id aleatório (o formato antigo),
       registro de OUTRO documento, de outra coleção ou de outra revisão. */
    await passo(8,()=>assertFails(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.update(ref(tec,'avaliacoes/V1'),'data.notas.T1R1.v',9);trilha('avaliacoes','V1','alterar',{id:'aleatorio123'});})));
    await passo(9,()=>assertFails(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.update(ref(tec,'avaliacoes/V1'),'data.notas.T1R1.v',9);trilha('avaliacoes','V2','alterar');})));
    /* Id certo, conteúdo de outro documento: a regra do histórico recusa. */
    await passo(10,()=>assertFails(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.update(ref(tec,'avaliacoes/V1'),'data.notas.T1R1.v',9);trilha('avaliacoes','V2','alterar',{id:rev+'~avaliacoes~V1'});})));
    await passo(11,()=>assertFails(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.update(ref(tec,'avaliacoes/V1'),'data.notas.T1R1.v',9);trilha('aplicacoes','V1','alterar',{id:rev+'~avaliacoes~V1'});})));
    await passo(12,()=>assertFails(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.update(ref(tec,'avaliacoes/V1'),'data.notas.T1R1.v',9);trilha('avaliacoes','V1','alterar',{id:(rev+1)+'~avaliacoes~V1',rev:rev+1});})));
    if(await nota()!==7)throw new Error('a nota mudou com registro inválido');

    /* O registro tem de dizer a verdade sobre o documento (L2, 14/12/2026):
       sobrescrever uma nota com um registro "criar" (anterior nulo) apagaria
       do histórico a nota de antes. Alterar sem anterior, apagar dizendo
       "alterar" ou sem anterior, e criar dizendo "apagar" também são recusados. */
    await passo('12a',()=>assertFails(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.set(ref(tec,'avaliacoes/V1'),av('V1',9));trilha('avaliacoes','V1','criar');})));
    await passo('12b',()=>assertFails(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.update(ref(tec,'avaliacoes/V1'),'data.notas.T1R1.v',9);trilha('avaliacoes','V1','alterar');})));
    await passo('12c',()=>assertFails(commit(sup,SUP,(tx,rev,trilha)=>{
      tx.delete(ref(sup,'avaliacoes/V2'));trilha('avaliacoes','V2','alterar',{anterior:av('V2',5)});})));
    await passo('12d',()=>assertFails(commit(sup,SUP,(tx,rev,trilha)=>{
      tx.delete(ref(sup,'avaliacoes/V2'));trilha('avaliacoes','V2','apagar');})));
    await passo('12e',()=>assertFails(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.set(ref(tec,'avaliacoes/V8'),av('V8',1));trilha('avaliacoes','V8','apagar',{anterior:av('V8',1)});})));
    await passo('12f',()=>assertFails(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.set(ref(tec,'avaliacoes/V8'),av('V8',1));trilha('avaliacoes','V8','criar',{anterior:av('V8',0)});})));
    if(await nota()!==7)throw new Error('a nota mudou com registro que não diz a verdade');
    /* Anterior grande demais vai marcado, sem conteúdo (o app faz isso acima de 900 kB). */
    await passo('12g',()=>assertSucceeds(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.update(ref(tec,'aplicacoes/P1'),'data.lote','A');trilha('aplicacoes','P1','alterar',{grande:true});})));
    /* Criar um documento que o aparelho achava existir (apagado pelo console)
       vai como "alterar" com o anterior que ele tinha: aceito, não trava o envio. */
    await passo('12h',()=>assertSucceeds(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.set(ref(tec,'avaliacoes/V7'),av('V7',2));trilha('avaliacoes','V7','alterar',{anterior:av('V7',1)});})));

    /* O caminho certo: com o registro, o técnico grava (é o que o app faz). */
    let revDaNota=0;
    await passo(13,()=>assertSucceeds(commit(tec,TEC,(tx,rev,trilha)=>{
      revDaNota=rev;tx.update(ref(tec,'avaliacoes/V1'),'data.notas.T1R1.v',9);trilha('avaliacoes','V1','alterar',{anterior:av('V1',7)});})));
    await passo('13b',async()=>{
      const h=(await getDoc(ref(admin,'historico/'+revDaNota+'~avaliacoes~V1'))).data();
      if(!h||h.por!==TEC||h.docId!=='V1'||h.acao!=='alterar')throw new Error('registro do histórico ausente ou errado');
    });
    if(await nota()!==9)throw new Error('[passo 13] a nota com registro não gravou');
    await passo(14,()=>assertSucceeds(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.set(ref(tec,'avaliacoes/V9'),av('V9',1));trilha('avaliacoes','V9','criar');})));
    await passo(15,()=>assertSucceeds(commit(sup,SUP,(tx,rev,trilha)=>{
      tx.delete(ref(sup,'avaliacoes/V2'));trilha('avaliacoes','V2','apagar',{anterior:av('V2',5)});})));
    await passo(16,()=>assertSucceeds(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.update(ref(tec,'estudos/E1'),'data.cultura','Soja');trilha('estudos','E1','alterar',{anterior:ANT});
      tx.update(ref(tec,'aplicacoes/P1'),'data.dose',2);trilha('aplicacoes','P1','alterar',{anterior:ANT});
      tx.set(ref(tec,'estudos_arquivo/R1'),{chave:'R1',estudoId:'E1',data:{em:'x'}});trilha('estudos_arquivo','R1','criar');})));
    /* As outras exigências continuam valendo com o registro: técnico não apaga avaliação. */
    await passo(17,()=>assertFails(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.delete(ref(tec,'avaliacoes/V9'));trilha('avaliacoes','V9','apagar',{anterior:av('V9',1)});})));
    /* Nem a regra genérica, com um registro válido, reescreve o histórico. */
    await passo(18,()=>assertFails(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.update(ref(tec,'avaliacoes/V1'),'data.notas.T1R1.v',3);trilha('avaliacoes','V1','alterar',{anterior:av('V1',9)});
      tx.update(ref(tec,'historico/'+revDaNota+'~avaliacoes~V1'),{acao:'criar'});})));

    /* Coleções que não são dado bruto de estudo seguem sem a exigência, e o
       registro de id aleatório (apps antigos) continua aceito nelas. */
    await passo(19,()=>assertSucceeds(commit(tec,TEC,tx=>tx.set(ref(tec,'locais/L1'),{id:'L1'}))));
    await passo(20,()=>assertSucceeds(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.set(ref(tec,'locais/L2'),{id:'L2'});trilha('locais','L2','criar',{id:'autoid'+rev});})));

    /* O Firestore conta no máximo 20 get/exists distintos por transação. O app
       divide o envio em fatias de até LIMITE_TRILHA_POR_ENVIO documentos com
       trilha obrigatória: uma fatia cheia, com estudo, aplicação e avaliações
       misturados, tem de passar com a conta do técnico. */
    await passo(21,()=>assertSucceeds(commit(tec,TEC,(tx,rev,trilha)=>{
      tx.update(ref(tec,'estudos/E1'),'data.cultura','Milho');trilha('estudos','E1','alterar',{anterior:ANT});
      tx.update(ref(tec,'aplicacoes/P1'),'data.dose',3);trilha('aplicacoes','P1','alterar',{anterior:ANT});
      for(let i=0;i<LIMITE_TRILHA_POR_ENVIO-2;i++){
        tx.set(ref(tec,'avaliacoes/L'+i),av('L'+i,i));trilha('avaliacoes','L'+i,'criar');
      }
      tx.set(ref(tec,'locais/L3'),{id:'L3'});trilha('locais','L3','criar');
    })));
    console.log('Trilha obrigatória: nota, estudo, aplicação e arquivo só mudam com registro no histórico ('+LIMITE_TRILHA_POR_ENVIO+' por envio) OK.');
  }finally{await env.cleanup();}
})().catch(err=>{console.error(err);process.exitCode=1;});
