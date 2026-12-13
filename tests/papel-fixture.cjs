/* Contextos parciais de teste não carregam o login. Exercitar a política
   padrão do app com um papel explícito, sem depender da ausência do módulo. */
module.exports=function comPapel(w,papel){
  const core=require('../vendor/papeis-core.js');
  const permite=(acao,ctx)=>core.pode(papel,acao,null,ctx);
  w.PapeisCore=core;
  w.AgractaPapeis={permite,exigir:(acao,ctx)=>permite(acao,ctx).ok};
};
