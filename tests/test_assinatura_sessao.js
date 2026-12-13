/* A confirmação pode ficar aberta enquanto chegam dados de outra sessão. */
'use strict';
const assert=require('node:assert/strict');
const ctx=require('./state-harness.cjs').createContext();
ctx.AssinaturaCore=require('../vendor/assinatura-core.js');
ctx.EventosCore=require('../vendor/eventos-core.js');
ctx.save=ctx.cloudSave=ctx.openStudyDetail=()=>{};
for(const caso of ['conta','nota','assinada','normal']){
  const av={id:'v',notas:{T1:{Sev:'10'}},carimbo:{}};
  ctx.data={q:{estudos:[{id:'s',avaliacoes:[av]}]}};
  ctx._authUser={uid:'a',email:'a@x.com',displayName:'Ana'};
  ctx.assinarAvaliacao('q','s','v');
  if(caso==='conta')ctx._authUser={uid:'b',email:'b@x.com',displayName:'Bia'};
  if(caso==='nota')av.notas.T1.Sev='20';
  if(caso==='assinada')av.carimbo.rubrica='outra';
  ctx.rubricaConfirm();
  if(caso==='normal')assert.equal(av.carimbo.assinatura.por,'a@x.com');
  else assert.equal(av.carimbo.assinatura,undefined,'confirmação obsoleta: '+caso);
}
