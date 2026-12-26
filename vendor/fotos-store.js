/* Banco exclusivo da galeria: nunca participa de save(), outbox ou sincronização. */
(function(root){
'use strict';
/* A foto guarda o número do tratamento. Tirar um tratamento muda o número dos seguintes
   (study._renum, _remapTratIds em cadastro-salvar.js) e a foto do T3 passava a aparecer com
   o produto do novo T3. Ao ler, a foto recebe as trocas feitas depois dela: `renum` é
   quantas ela já tem; foto antiga, sem esse número, vale a hora em que foi guardada. */
function comRenum(f,lista){
 if(!f||f.treatment==null||!Array.isArray(lista)||!lista.length)return f;
 const h=Date.parse(f.createdAt||'')||Number(f.order)||0;
 let n=f.renum!=null?Number(f.renum)||0:lista.filter(r=>r&&Number(r.em)<=h).length,t=String(f.treatment);
 for(;n<lista.length;n++){const m=(lista[n]&&lista[n].mapa)||{};if(Object.prototype.hasOwnProperty.call(m,t))t=m[t]===null?t+' (removido)':String(m[t]);}
 const o=Object.assign({},f,{treatment:t,renum:lista.length});
 if(t!==String(f.treatment)&&String(f.plot||'')===String(f.treatment)+'R'+f.rep)o.plot=t+'R'+f.rep;
 return o;
}
function createStorage(idb,scope,renum){
 const trocas=Array.isArray(renum)?renum:[];
 if(!idb||!scope)throw Error('Armazenamento local indisponível.');
 function open(){return new Promise(function(resolve,reject){
  const rq=idb.open('agracta-fotos-locais',1);
  rq.onupgradeneeded=function(){const db=rq.result;if(!db.objectStoreNames.contains('fotos')){const os=db.createObjectStore('fotos',{keyPath:['scope','id']});os.createIndex('scope','scope');}};
  rq.onsuccess=function(){resolve(rq.result);};rq.onerror=function(){reject(rq.error);};rq.onblocked=function(){reject(Error('Feche outras abas da galeria para liberar o armazenamento local.'));};
 });}
 async function transaction(mode,action){
  const db=await open();return new Promise(function(resolve,reject){
   let result;const tx=db.transaction('fotos',mode),os=tx.objectStore('fotos');
   tx.oncomplete=function(){db.close();resolve(result);};
   tx.onabort=tx.onerror=function(){db.close();reject(tx.error||Error('Não foi possível salvar no aparelho.'));};
   try{action(os,function(value){result=value;});}catch(err){tx.abort();db.close();reject(err);}
  });
 }
 return {
  list:()=>transaction('readonly',(os,done)=>{const rq=os.index('scope').getAll(scope);rq.onsuccess=()=>done(rq.result.map(f=>comRenum(f,trocas)).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id)));}),
  put:rows=>transaction('readwrite',os=>{rows.forEach(row=>{if(!row.id)throw Error('Foto sem identificação.');os.put(Object.assign({},row,{scope},row.renum==null?{renum:trocas.length}:{}));});}),
  remove:id=>transaction('readwrite',os=>os.delete([scope,id]))
 };
}
if(typeof module==='object'&&module.exports)module.exports={create:createStorage,comRenum};else root.FotosStore={create:createStorage,comRenum};
})(typeof window==='object'?window:this);
