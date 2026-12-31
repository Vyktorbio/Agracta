'use strict';
/* Aprovação do protocolo e marca de exclusão (proposta de 27/12/2026), perfil por perfil:
   - aprovar é assinar em nome próprio; o administrador repõe aprovação de outra pessoa;
   - aprovado antes e depois, quem aprovou, o nome e a data só mudam com o papel de emendar;
   - finalizado por outra pessoa só o administrador repõe;
   - documento novo com marca de exclusão pede o papel de excluir;
   - o resto do uso segue como antes: editar estudo aprovado, emendar, desfazer a emenda, restaurar. */
const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,runTransaction,serverTimestamp}=require('firebase/firestore');
const {registrar,comTrilha}=require('./trilha-fixture.cjs');
const W='workspaces/agracta/',ADM='machadovictorchaves@gmail.com';let writeId=0,n=0,falhas=0;
function commit(db,write){
  return runTransaction(db,async tx=>{
    const root=doc(db,'workspaces/agracta'),rev=(await tx.get(root)).data().rev+1;
    write(comTrilha(db,tx,rev));
    tx.set(root,{rev,syncProtocol:3,writeId:'aprov-test-'+(++writeId),updatedAt:serverTimestamp()},{merge:true});
  });
}
const estudo=(id,x)=>({id,quadraId:'Q1',order:0,data:Object.assign({id,codigo:id},x||{})});
const quadra=(id,x)=>({id,order:0,data:Object.assign({id,nome:id},x||{})});
const PV=(por,v,x)=>Object.assign({status:'aprovado',versao:v||1,aprovadoEm:'2026-12-20T10:00:00.000Z',aprovadoPor:por,aprovadoNome:'Nome'},x||{});
(async()=>{
  const env=await initializeTestEnvironment({projectId:'demo-agracta-integracoes',firestore:{host:'127.0.0.1',port:8088,rules:fs.readFileSync('firestore.rules','utf8')}});
  const E={tec:'tec@example.com',sem:'sem@example.com',sup:'sup@example.com',dir:'dir@example.com',dir2:'dir2@example.com',adm:ADM};
  const passa=async(t,p)=>{try{await assertSucceeds(p);n++;}catch(e){falhas++;console.error('FALHA aceitar: '+t);}};
  const nega=async(t,p)=>{try{await assertFails(p);n++;}catch(e){falhas++;console.error('FALHA recusar: '+t);}};
  try{
    const db={};for(const k in E)db[k]=registrar(env.authenticatedContext(k,{email:E[k],email_verified:true}).firestore(),E[k]);
    const base=async()=>{await env.clearFirestore();await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
      await setDoc(doc(d,'workspaces/agracta'),{rev:1});
      const papel={tec:'tecnico',sup:'supervisor',dir:'diretor',dir2:'diretor'};
      for(const k in E)if(k!=='adm')await setDoc(doc(d,W+'members/'+E[k]),papel[k]?{active:true,papel:papel[k]}:{active:true});
      await setDoc(doc(d,W+'estudos/R'),estudo('R',{protocoloVivo:{status:'rascunho',versao:1}}));
      await setDoc(doc(d,W+'estudos/A'),estudo('A',{protocoloVivo:PV(E.dir)}));
      await setDoc(doc(d,W+'quadras/Q1'),quadra('Q1'));
    });};
    const poe=(k,col,id,d)=>commit(db[k],tx=>tx.set(doc(db[k],W+col+'/'+id),d));
    const st=(k,id,x)=>poe(k,'estudos',id,estudo(id,x));

    for(const k of ['tec','sem','sup']){await base();await nega(k+' aprova',st(k,'R',{protocoloVivo:PV(E[k])}));}
    for(const k of ['dir','adm']){await base();await passa(k+' aprova em nome próprio',st(k,'R',{protocoloVivo:PV(E[k])}));}
    await base();await passa('e-mail da aprovação com maiúscula',st('dir','R',{protocoloVivo:PV('Dir@Example.com')}));
    await base();await nega('diretor aprova em nome de outro',st('dir2','R',{protocoloVivo:PV(E.dir)}));
    await base();await nega('diretor aprova sem dizer quem',st('dir','R',{protocoloVivo:PV('')}));

    for(const k of Object.keys(E)){await base();
      await passa(k+' edita estudo aprovado',st(k,'A',{protocoloVivo:PV(E.dir),obs:'x'}));
      await passa(k+' grava com o retrato em outra forma',st(k,'A',{protocoloVivo:PV(E.dir,1,{conteudoAprovado:{a:{b:1}}}),obs:'y'}));
    }
    for(const k of ['tec','sem','sup']){
      for(const [c,v] of [['aprovadoPor',E[k]],['aprovadoEm','2026-12-27T10:00:00.000Z'],['aprovadoNome','Outro']]){await base();
        await nega(k+' troca '+c,st(k,'A',{protocoloVivo:PV(E.dir,1,{[c]:v})}));}
      await base();await nega(k+' emenda',st(k,'A',{protocoloVivo:PV(E.dir,2)}));
      await nega(k+' desfaz a aprovação',st(k,'A',{protocoloVivo:{status:'rascunho',versao:1}}));
    }
    for(const k of ['dir','dir2','adm']){await base();
      await passa(k+' emenda aprovação de dir',st(k,'A',{protocoloVivo:PV(E.dir,2)}));
      await passa(k+' desfaz a emenda (restaura a versão 1)',st(k,'A',{protocoloVivo:PV(E.dir,1)}));}

    /* Restaurar estudo apagado, com aprovação de outra pessoa. */
    for(const k of ['tec','sup','dir2']){await base();await nega(k+' repõe estudo apagado com aprovação de dir',st(k,'NOVO',{protocoloVivo:PV(E.dir)}));}
    for(const k of ['dir','adm']){await base();await passa(k+' repõe estudo apagado com aprovação de dir',st(k,'NOVO',{protocoloVivo:PV(E.dir)}));}
    const FIN={em:'2026-12-20T10:00:00.000Z',por:E.dir,nome:'Diretora'};
    for(const k of ['tec','sup','dir2']){await base();await nega(k+' repõe estudo finalizado por dir',st(k,'NOVO',{finalizacao:FIN}));}
    for(const k of ['dir','adm']){await base();await passa(k+' repõe estudo finalizado por dir',st(k,'NOVO',{finalizacao:FIN}));}
    await base();await passa('administrador restaura por cima: volta a finalização de dir',st('adm','A',{protocoloVivo:PV(E.dir),finalizacao:FIN}));

    /* Marca de exclusão. */
    const L=(c,q)=>({[c]:{X:q||1}});
    for(const k of ['tec','sem']){await base();
      await nega(k+' cria quadra com marca',poe(k,'quadras','Q9',quadra('Q9',L('_deletedStudies'))));
      await nega(k+' cria estudo com marca de avaliação',st(k,'N',L('_deletedAvaliacoes')));
      await nega(k+' cria estudo com marca de aplicação',st(k,'N',L('_deletedAplicacoes')));
      await nega(k+' põe marca em quadra existente',poe(k,'quadras','Q1',quadra('Q1',L('_deletedStudies'))));
      await passa(k+' cria quadra e estudo sem marca',poe(k,'quadras','Q9',quadra('Q9')));
      await passa(k+' cria com o campo vazio',st(k,'N',{_deletedAvaliacoes:{},_deletedAplicacoes:{}}));
    }
    for(const k of ['sup','dir','adm']){await base();
      await passa(k+' cria quadra com marca',poe(k,'quadras','Q9',quadra('Q9',L('_deletedStudies'))));
      await passa(k+' cria estudo com marca',st(k,'N',Object.assign(L('_deletedAvaliacoes'),L('_deletedAplicacoes'))));}
    await base();await poe('sup','quadras','Q1',quadra('Q1',L('_deletedStudies')));
    await passa('técnico regrava quadra que já tinha a marca',poe('tec','quadras','Q1',quadra('Q1',Object.assign({cultura:'Soja'},L('_deletedStudies')))));
    await nega('técnico remove marca de exclusão (SY-04)',poe('tec','quadras','Q1',quadra('Q1',{cultura:'Soja'})));
    await nega('técnico altera valor da marca de exclusão (SY-04)',poe('tec','quadras','Q1',quadra('Q1',L('_deletedStudies',999))));
    await passa('supervisor remove marca de exclusão (SY-04)',poe('sup','quadras','Q1',quadra('Q1',{cultura:'Soja'})));

    /* SY-06: campos estruturais do protocolo aprovado pedem papel emendar. */
    for(const [campo,val] of [['tratamentos',[{codigo:'T1'}]],['desenho','DIC'],['numRepeticoes',5],['testemunha','T1']]){
      await base();
      await nega('técnico altera '+campo+' em estudo aprovado (SY-06)',st('tec','A',{protocoloVivo:PV(E.dir),[campo]:val}));
      await passa('diretor altera '+campo+' em estudo aprovado (SY-06)',st('dir','A',{protocoloVivo:PV(E.dir),[campo]:val}));
    }

    console.log('Aprovação e marca de exclusão: '+n+' casos certos, '+falhas+' falhas.');if(falhas)process.exitCode=1;
  }finally{await env.cleanup();}
})().catch(e=>{console.error(e);process.exitCode=1;});
