'use strict';
/* Trilha obrigatória nos testes das regras (bug 14). Desde 14/12/2026 o banco
   só aceita criar, alterar ou apagar estudo, avaliação, aplicação ou arquivo
   de finalização com o registro do histórico no mesmo envio — como o app faz.
   Os testes de OUTRAS regras (papéis, horário, revisão…) gravam esses
   documentos para testar outra coisa; este embrulho põe o registro junto,
   para que cada teste continue recusando ou aceitando pelo motivo dele.
   O teste da própria exigência é tests/trilha-rules.cjs, que NÃO usa isto. */
const {doc,serverTimestamp}=require('firebase/firestore');
const {COLECOES_TRILHA,idRegistro}=require('../vendor/versoes-core.js');
const emails=new WeakMap();
/* Guarda o e-mail da sessão de cada banco: o registro leva `por` = a sessão. */
function registrar(db,email){emails.set(db,email);return db;}
/* `tx` com set/update/delete que, nas coleções com trilha, gravam também o
   registro `<rev>~<coleção>~<id>` (uma vez por documento por envio). */
function comTrilha(db,tx,rev){
  const feitos=new Set();
  const trilha=(ref,acao)=>{
    const m=/^workspaces\/agracta\/([^/]+)\/([^/]+)$/.exec(ref.path);
    if(!m||(!COLECOES_TRILHA.includes(m[1])&&!(m[1]==='quadras'&&m[2]==='X19pc21z')))return;
    const id=idRegistro(rev,m[1],m[2]);
    if(feitos.has(id))return;feitos.add(id);
    /* Alterar e apagar levam o anterior (a regra exige desde 14/12/2026, L2);
       aqui não importa o conteúdo, só que o registro não esconda o anterior. */
    tx.set(doc(db,'workspaces/agracta/historico/'+id),{rev,colecao:m[1],docId:m[2],acao,anterior:{_fixture:true},
      em:serverTimestamp(),por:emails.get(db)||'',porNome:'Teste'});
  };
  return {
    get:r=>tx.get(r),
    set:(r,...a)=>{tx.set(r,...a);trilha(r,'alterar');},
    update:(r,...a)=>{tx.update(r,...a);trilha(r,'alterar');},
    delete:r=>{tx.delete(r);trilha(r,'apagar');}
  };
}
module.exports={registrar,comTrilha};
