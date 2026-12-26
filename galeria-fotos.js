/* Ponte de mão única: somente identificação projetada entra na galeria.
   A página isolada nunca devolve fotos ao aplicativo ou à sincronização. */
(function(w){
'use strict';
/* Mesma ordem do modo automático da avaliação: croqui sorteado, senão 1A, 1B… */
function plotOrder(study){
 try{return typeof w._avRowsForStudy==='function'?w._avRowsForStudy(study,true).map(r=>({treatment:r.tratId,rep:r.rep,plot:String(r.parcela||r.campo||r.key)})):[];}
 catch(e){return [];}
}
w.abrirGaleriaFotos=function(s,initial){
 const user=w._authUser,owner=user&&(user.uid||user.id);
 if(!owner||document.documentElement.classList.contains('pre-auth')){alert('Entre no Agracta para abrir sua galeria local.');return;}
 const study=((w.data[s.qid]||{}).estudos||[]).find(x=>x.id===s.sid);
 if(!study||!s.tratamentos.length){alert('Cadastre os tratamentos antes de adicionar fotos.');return;}
 const prior=document.getElementById('galeriaFotosDialog');if(prior)prior.close();
 const dialog=document.createElement('dialog');dialog.id='galeriaFotosDialog';dialog.className='ep-photo-dialog';
 const heading=document.createElement('div');heading.className='ep-photo-dialog-head';
 const title=document.createElement('strong');title.textContent='Fotos locais · '+s.codigo;heading.appendChild(title);
 const close=document.createElement('button');close.type='button';close.className='con-btn';close.textContent='Fechar';heading.appendChild(close);
 const frame=document.createElement('iframe');frame.title='Galeria de fotos local do estudo';
 frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-downloads allow-modals');
 frame.referrerPolicy='no-referrer';
 frame.src='galeria-local.html?v=10';
 const context={owner:String(owner),qid:s.qid,sid:s.sid,codigo:s.codigo,cultura:s.cultura,alvo:s.alvo,local:s.local,reps:study.numRepeticoes,
   tratamentos:s.tratamentos.map(t=>({id:t.id,produto:t.produto,dose:t.dose})),avaliacoes:(study.avaliacoes||[]).slice().sort((a,b)=>String(a.data||'').localeCompare(String(b.data||''))).map((a,i)=>{let m='';try{m=typeof window.avRotuloMomento==='function'?window.avRotuloMomento(study,a):'';}catch(e){}return {id:a.id,data:a.data,rotulo:'AV '+(i+1)+(m?' · '+m:'')};}),plots:plotOrder(study),renum:study._renum};
 if(initial)context.initial={treatment:initial.treatment,rep:initial.rep,assessment:initial.assessment,date:initial.date,plot:initial.plot,filter:initial.filter===true,
   sequence:initial.sequence===true,slides:initial.slides===true};
 const focus=document.activeElement;
 frame.addEventListener('load',()=>{if(dialog.open)frame.contentWindow.postMessage({type:'agracta:fotos-local-context',context},location.origin);},{once:true});
 dialog.append(heading,frame);document.body.appendChild(dialog);dialog.showModal();close.focus();
 const guard=setInterval(()=>{const u=w._authUser;if(!u||String(u.uid||u.id)!==String(owner)||document.documentElement.classList.contains('pre-auth'))dialog.close();},300);
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{clearInterval(guard);frame.remove();dialog.remove();if(focus&&focus.isConnected)focus.focus();
  /* As fotos tiradas aqui aparecem na hora no contador da grade e no painel de baixo. */
  try{if(typeof w.fotosAtualizarContagens==='function')w.fotosAtualizarContagens();}catch(e){}
  try{const pn=document.getElementById('fotoPainel');if(pn&&pn.open&&typeof pn._recarregar==='function')pn._recarregar();}catch(e){}
 },{once:true});
};
/* Mantém a posição da avaliação: fotografar não avança para outra parcela. */
w.avFotografarParcela=function(key){
 const user=w._authUser;
 if(!user||document.documentElement.classList.contains('pre-auth'))return;
 const study=w._avStudy();if(!study||w.estudoFinalizado(study))return;
 const auto=key==null?w._avAutoState():null;
 const row=auto?auto.row:w._avRowsForStudy(study,true).find(r=>r.key===key);
 if(!row)return;
 if(auto){const input=document.getElementById('avAutoInput');if(input)w.avAutoWrite(input.value);}
 w._avPersistNow();
 const av=w._avEditando();if(!av){alert('Não foi possível identificar a avaliação. Salve a avaliação antes de fotografar.');return;}
 const qid=w.curV,s=w.agConhecimento.projetar(qid,study,w.data[qid]);
 w.abrirGaleriaFotos(s,{treatment:row.tratId,rep:row.rep,assessment:av.id,date:av.data,plot:String(row.parcela||row.campo||row.key)});
};
/* Captura, não bolha: a avaliação mora no #eePnl, que para a propagação do
   clique para não fechar o painel. Na bolha o botão Foto nunca chegava aqui. */
document.addEventListener('click',function(ev){
 const b=ev.target.closest&&ev.target.closest('[data-av-photo],[data-av-photo-auto]');
 if(!b)return;
 w.avFotografarParcela(b.hasAttribute('data-av-photo-auto')?null:b.dataset.avPhoto);
},true);
})(window);
