/* Esta página não envia mensagens, fotos, métricas ou requisições de rede. */
(function(){
'use strict';
let context=null,storage=null,photos=[],busy=false,urls=[],selected=new Set(),filterPlot=null,plots=[],seqIndex=-1;
const SEQ_KEY='agracta-fotos-sequencia';
/* Antes o teto era 100 fotos fixas por estudo — pouco para uma série diária
   (ex.: 48 parcelas × 15 dias = 720). O limite real é o espaço do aparelho:
   confere a folga antes de cada foto e pede ao navegador que não apague o banco. */
const LIMITE_FOTOS=3000,FOLGA_BYTES=200*1024*1024;let pediuPersistir=false;
async function espacoLivre(){try{if(navigator.storage&&navigator.storage.estimate){const e=await navigator.storage.estimate();if(e&&e.quota)return e.quota-(e.usage||0);}}catch(e){}return Infinity;}
function pedirPersistencia(){if(pediuPersistir)return;pediuPersistir=true;try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});}catch(e){}}
const $=id=>document.getElementById(id),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const br=date=>/^\d{4}-\d{2}-\d{2}$/.test(date||'')?date.slice(8)+'/'+date.slice(5,7)+'/'+date.slice(0,4):'Sem data';
function message(text,error){$('status').textContent=text;$('status').className=error?'error':'';}
function setBusy(value){busy=value;document.querySelectorAll('input,select,button').forEach(el=>{el.disabled=value;});}
function revoke(){urls.forEach(u=>URL.revokeObjectURL(u));urls=[];}
function url(blob){const u=URL.createObjectURL(blob);urls.push(u);return u;}
function treatment(id){return context.tratamentos.find(t=>t.id===id);}
function label(photo){const t=treatment(photo.treatment);return String(photo.treatment)+' · '+(t?t.produto:'Tratamento não disponível no cadastro atual')+(t&&t.dose?' · '+t.dose:'');}
function detail(photo){return [photo.plot||photo.treatment+'R'+photo.rep,'R'+photo.rep,br(photo.date)].join(' · ');}
/* A sequência da galeria é a ordem dos slides. A escolha fica na tela dos
   slides ("Ordem dos slides"), e começa na do protocolo: por avaliação, T1 com
   todas as repetições, depois T2… (FotosCore.ordemDosSlides) — tirada em
   sequência ou não. Aí as setas só trocam fotos da mesma parcela e leitura.
   "Na ordem em que tirei" é a ordem guardada, e as setas mudam qualquer foto
   de lugar. Sem o motor (não carregou), fica a ordem guardada. */
const ORDEM_KEY='agracta-fotos-ordem-slides';
const motor=()=>!!(window.FotosCore&&typeof FotosCore.ordemDosSlides==='function');
const porTratamento=()=>$('slide-order').value!=='captura'&&motor();
function ordenar(list){return porTratamento()?FotosCore.ordemDosSlides(list,context):list.slice().sort((a,b)=>a.order-b.order);}
function podeTrocar(a,b){return !!(a&&b)&&(!porTratamento()||FotosCore.mesmoGrupoDoSlide(a,b));}
function dicaOrdem(){$('order-hint').textContent=(porTratamento()?'A sequência abaixo é a ordem dos slides: por avaliação, T1 com todas as repetições, depois T2, T3… Neste modo, só dá para reordenar fotos da mesma parcela e da mesma data. Para mover fotos entre datas, escolha Na ordem em que tirei.':'A sequência abaixo é a ordem dos slides: a ordem em que as fotos foram tiradas. As setas mudam qualquer foto de lugar.')+' As novas fotos entram selecionadas.';}
function visiblePhotos(){return filterPlot&&$('plot-filter').value==='plot'?photos.filter(p=>p.treatment===filterPlot.treatment&&Number(p.rep)===filterPlot.rep):photos;}
function selection(){return visiblePhotos().filter(p=>selected.has(p.id));}
/* O ZIP leva só as fotos selecionadas e visíveis (o filtro da parcela vale).
   Isso é o certo; o risco era alguém achar que tinha copiado o estudo inteiro.
   Então a tela diz quantas sairão, contra o total do estudo. */
function zipQuantas(n){const t=photos.length;return n>=t?(t===1?'a única foto do estudo':'todas as '+t+' fotos do estudo'):n+' de '+t+' fotos do estudo';}
function zipConta(n){return n?' O ZIP terá '+zipQuantas(n)+'.':'';}
function count(){const n=selection().length,per=Number($('per-slide').value);const ns=Math.ceil(n/per);$('selection-count').textContent=n+(n===1?' foto selecionada':' fotos selecionadas')+' · '+ns+(ns===1?' slide.':' slides.')+zipConta(n);$('all').textContent=n===visiblePhotos().length&&n?'Desmarcar todas':'Selecionar todas';$('preview').replaceChildren();}
function draw(){
 const visible=visiblePhotos();revoke();$('gallery-title').textContent=visible.length+(visible.length===1?' foto':' fotos')+(filterPlot&&$('plot-filter').value==='plot'?' desta parcela':'')+(visible.length===1?' salva':' salvas')+' neste aparelho';
 $('gallery').innerHTML=visible.length?visible.map((p,i)=>'<article class="photo" data-id="'+esc(p.id)+'"><img loading="lazy" src="'+url(p.thumb)+'" alt="'+esc(label(p)+' · '+detail(p))+'"><label><input type="checkbox" data-select="'+esc(p.id)+'" '+(selected.has(p.id)?'checked':'')+'> '+esc(label(p))+'</label><p class="hint">'+esc(detail(p))+'</p><div class="actions">'+(podeTrocar(visible[i-1],p)?'<button type="button" class="secondary" data-move="-1" aria-label="Mover foto '+(i+1)+' para antes">← Antes</button>':'')+(podeTrocar(p,visible[i+1])?'<button type="button" class="secondary" data-move="1" aria-label="Mover foto '+(i+1)+' para depois">Depois →</button>':'')+'<button type="button" class="danger" data-delete="1">Excluir</button></div></article>').join(''):'<p class="empty">Nenhuma foto nesta seleção. Confira a identificação acima para adicionar uma foto.</p>';
 count();
}
function imageOf(blob){
 return new Promise((resolve,reject)=>{const u=URL.createObjectURL(blob),img=new Image();img.onload=()=>{URL.revokeObjectURL(u);resolve(img);};img.onerror=()=>{URL.revokeObjectURL(u);reject(Error('Imagem não reconhecida. Escolha JPEG, PNG ou WebP.'));};img.src=u;});
}
/* A foto da câmera tem 12 a 50 MP: decodificada inteira são 50 a 200 MB de
   memória só para tirar uma miniatura de 480 px — dentro de um iframe, por cima
   do app aberto. No celular isso derrubava a página ("Ah, não!"). Aqui ela já
   sai do decodificador reduzida (só a largura é dada; a altura segue a
   proporção, e o canvas acerta o retrato). Navegador sem esse recurso cai na
   decodificação inteira de antes. */
async function reduced(blob,max){
 if(typeof createImageBitmap!=='function')return null;
 try{return await createImageBitmap(blob,{imageOrientation:'from-image',resizeWidth:max,resizeQuality:'medium'});}catch(e){return null;}
}
async function normalized(blob,max){
 const bmp=await reduced(blob,max);
 const img=bmp||await imageOf(blob),w=bmp?bmp.width:img.naturalWidth,h=bmp?bmp.height:img.naturalHeight;
 try{return await desenhar(img,w,h,max);}finally{if(bmp&&bmp.close)bmp.close();}
}
async function desenhar(img,w,h,max){
 if(!w||!h||w*h>80000000)throw Error('Imagem muito grande para o aparelho. Use uma foto com até 80 megapixels.');
 const ratio=Math.min(1,max/Math.max(w,h)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Não foi possível preparar a imagem neste navegador.');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
 const result=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Não foi possível preparar a imagem.')),'image/jpeg',.92));
 const out={blob:result,width:canvas.width,height:canvas.height};canvas.width=canvas.height=0;
 return out;
}
/* Sequência automática: cada foto da câmera fica na parcela da vez e a
   identificação avança sozinha para a seguinte, na ordem do campo. */
function seqOn(){return plots.length>1&&$('seq-on').checked;}
function seqShow(){
 const on=seqOn(),p=on&&plots[seqIndex];$('seq-box').hidden=!on;
 $('camera-label').textContent=p?'Tirar foto · '+p.plot:'Tirar foto';
 if(!p)return;
 const t=treatment(p.treatment),next=plots[seqIndex+1];
 $('seq-plot').textContent=p.plot;$('seq-pos').textContent=(seqIndex+1)+' de '+plots.length;
 $('seq-info').textContent=p.treatment+(t?' · '+t.produto:'')+' · R'+p.rep+(next?' · depois: '+next.plot:' · última parcela');
 $('seq-prev').disabled=busy||seqIndex<=0;$('seq-skip').disabled=busy||seqIndex>=plots.length-1;
}
function seqGo(i){
 seqIndex=Math.max(0,Math.min(plots.length-1,i));const p=plots[seqIndex];
 $('treatment').value=p.treatment;$('rep').value=String(p.rep);$('plot').value=p.plot.slice(0,40);seqShow();
}
function seqMatch(){const t=$('treatment').value,r=Number($('rep').value);return plots.findIndex(p=>p.treatment===t&&Number(p.rep)===r);}
function binding(){
 if(!$('capture-form').reportValidity())throw Error('Preencha tratamento, repetição e data.');
 const t=$('treatment').value,rep=Number($('rep').value),date=$('date').value;
 if(!treatment(t)||!(rep>=1&&rep<=context.reps)||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Confira a identificação da parcela.');
 return {treatment:t,rep,date,assessment:$('assessment').value,plot:$('plot').value.trim()};
}
async function addFiles(files,fromCamera){
 if(!context||busy||!files.length)return;
 let bind;try{bind=binding();}catch(err){message(err.message,true);return;}
 setBusy(true);pedirPersistencia();let saved=0,failure='';const seqPlot=fromCamera&&seqOn()?plots[seqIndex]:null;
 try{
  for(const file of files){
   if(photos.length>=LIMITE_FOTOS)throw Error('Esta galeria chegou a '+LIMITE_FOTOS+' fotos. Baixe os originais e remova as fotos que não precisa manter aqui.');
   if(await espacoLivre()<file.size*1.5+FOLGA_BYTES)throw Error('Pouco espaço livre no aparelho. Baixe os originais das fotos já salvas e libere espaço antes de continuar.');
   if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>30*1024*1024)throw Error('Use JPEG, PNG ou WebP com até 30 MB por foto.');
   message('Salvando foto '+(saved+1)+' de '+files.length+' somente neste aparelho…');
   const thumb=await normalized(file,480),row=Object.assign({id:(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2,10)+Math.random().toString(36).slice(2,10)),order:photos.length?Math.max(...photos.map(p=>p.order))+1:0,createdAt:new Date().toISOString(),blob:file,thumb:thumb.blob,type:file.type},bind);
   await storage.put([row]);photos.push(row);selected.add(row.id);saved++;
  }
 }catch(err){failure=err.name==='QuotaExceededError'?'Sem espaço no aparelho. Baixe as fotos já salvas e libere espaço.':err.message;}
 finally{
  photos=ordenar(photos);setBusy(false);draw();$('camera').value='';$('files').value='';
  if(seqPlot&&saved&&!failure){
   const last=seqIndex>=plots.length-1;if(!last)seqGo(seqIndex+1);else seqShow();
   message('Foto da parcela '+seqPlot.plot+' salva.'+(last?' Sequência concluída: esta era a última parcela.':' Agora: parcela '+plots[seqIndex].plot+'.'));
  }else{seqShow();message(saved+(saved===1?' foto salva':' fotos salvas')+' neste aparelho.'+(failure?' '+failure:''),!!failure);}
 }
}
function download(blob,name){
 const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);
}
function filename(){return String(context.codigo||'estudo').replace(/[^a-z0-9_-]/gi,'_').slice(0,80);}
async function exportFiles(kind){
 if(busy||!context)return;const chosen=selection();if(!chosen.length){message('Selecione pelo menos uma foto.',true);return;}
 setBusy(true);
 try{
  const entries=[],manifest=[];
  for(let i=0;i<chosen.length;i++){
   const p=chosen[i];message('Preparando '+(i+1)+' de '+chosen.length+' fotos no aparelho…');
   if(kind==='pptx'){const image=await normalized(p.blob,2048);entries.push({width:image.width,height:image.height,bytes:new Uint8Array(await image.blob.arrayBuffer()),label:label(p),detail:detail(p)});}
   else{
    const ext=p.type==='image/png'?'png':p.type==='image/webp'?'webp':'jpg',name=String(i+1).padStart(3,'0')+'_'+String(p.treatment).replace(/[^a-z0-9_-]/gi,'_')+'_R'+p.rep+'_'+p.date+'.'+ext;
    entries.push({nome:name,dados:new Uint8Array(await p.blob.arrayBuffer())});manifest.push({arquivo:name,tratamento:label(p),repeticao:p.rep,parcela:p.plot,data:p.date,avaliacao:p.assessment,adicionadaEm:p.createdAt});
   }
  }
  if(kind==='pptx')download(FotosPptx.build(entries,Number($('per-slide').value),{titulo:context.codigo,subtitulo:[context.cultura,context.alvo,context.local].filter(Boolean).join(' · ')}),filename()+'_fotos.pptx');
  else{entries.push({nome:'legendas.json',dados:new TextEncoder().encode(JSON.stringify(manifest,null,2))});download(new Blob([FotosPptx.zip(entries)],{type:'application/zip'}),filename()+'_originais.zip');}
  if(kind==='zip'){const t=photos.length,n=chosen.length;message('ZIP preparado com '+zipQuantas(n)+'. Confira o arquivo na pasta de downloads. As fotos continuam salvas neste aparelho.'+(n<t?' Para copiar todas as fotos do estudo, escolha Todas as parcelas e confira a seleção antes de baixar o ZIP.':''));}
  else message('Arquivo preparado. Confira o arquivo na pasta de downloads. As fotos continuam salvas neste aparelho.');
 }catch(err){message('Não foi possível exportar: '+err.message+'. As fotos salvas continuam na galeria.',true);}
 finally{setBusy(false);draw();}
}
function preview(){
 const chosen=selection(),n=Number($('per-slide').value);if(!chosen.length){message('Selecione pelo menos uma foto.',true);return;}
 let html='';for(let i=0;i<chosen.length;i+=n){html+='<section class="preview-slide"><h3>Slide '+(Math.floor(i/n)+1)+' · '+esc(context.codigo)+'</h3><div class="preview-grid cols-'+FotosPptx.layout(n)[0].cols+'">'+chosen.slice(i,i+n).map(p=>'<figure><img src="'+url(p.thumb)+'" alt="'+esc(label(p))+'"><figcaption><b>'+esc(label(p))+'</b><br>'+esc(detail(p))+'</figcaption></figure>').join('')+'</div></section>';}
 $('preview').innerHTML=html;$('preview').scrollIntoView({block:'start'});
}
window.addEventListener('message',async function(ev){
 if(context||ev.source!==parent||ev.origin!==location.origin||!ev.data||ev.data.type!=='agracta:fotos-local-context')return;
 const c=ev.data.context;
 if(!c||typeof c.owner!=='string'||!c.owner||!c.qid||!c.sid||!Array.isArray(c.tratamentos)||!c.tratamentos.length)return;
 context=c;context.reps=Math.max(1,Math.min(1000,parseInt(c.reps)||1));
 try{
  storage=FotosStore.create(indexedDB,JSON.stringify([c.owner,c.qid,c.sid]),c.renum);
  $('study-title').textContent=c.codigo;
  c.tratamentos.forEach(t=>{$('treatment').add(new Option(t.id+' · '+t.produto,t.id));});
  for(let r=1;r<=context.reps;r++)$('rep').add(new Option('R'+r,String(r)));
  (c.avaliacoes||[]).forEach(a=>{$('assessment').add(new Option(a.rotulo?(a.rotulo+(a.data&&a.rotulo.indexOf(br(a.data))<0?' ('+br(a.data)+')':'')):br(a.data),a.id));});
  const now=new Date();$('date').value=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
  const initial=c.initial;
  if(initial&&treatment(initial.treatment)&&Number(initial.rep)>=1&&Number(initial.rep)<=context.reps){
   $('treatment').value=initial.treatment;$('rep').value=String(initial.rep);
   const av=(c.avaliacoes||[]).find(a=>a.id===initial.assessment);
   $('assessment').value=av?av.id:'';
   if(/^\d{4}-\d{2}-\d{2}$/.test(initial.date||''))$('date').value=initial.date;
   $('plot').value=String(initial.plot||'').slice(0,40);
   if(initial.filter===true){filterPlot={treatment:initial.treatment,rep:Number(initial.rep)};$('plot-filter-label').hidden=false;$('plot-filter').options[0].textContent=(initial.plot||initial.treatment+' R'+initial.rep)+' · todas as datas';}
  }
  plots=(Array.isArray(c.plots)?c.plots:[]).filter(p=>p&&treatment(p.treatment)&&Number(p.rep)>=1&&Number(p.rep)<=context.reps)
   .map(p=>({treatment:p.treatment,rep:Number(p.rep),plot:String(p.plot||p.treatment+'R'+p.rep)}));
  if(plots.length>1){
   $('seq').hidden=false;
   /* Aberta pelo botão "Fotos em sequência": liga e fica lembrada. Senão, vale
      a escolha que ficou no aparelho. */
   let ligar=!!(initial&&initial.sequence===true);
   if(ligar){try{localStorage.setItem(SEQ_KEY,'1');}catch(e){}}
   else{try{ligar=localStorage.getItem(SEQ_KEY)==='1';}catch(e){}}
   if(ligar){$('seq-on').checked=true;seqStart();}
  }
  photos=ordenar(await storage.list());visiblePhotos().forEach(p=>selected.add(p.id));$('workspace').hidden=false;draw();
  message(seqOn()?'Sequência ligada. Toque em Tirar foto: depois de salvar, a próxima parcela já fica pronta.':'Galeria pronta. Armazenamento exclusivo deste aparelho.');
  /* Aberta por "Slides e originais": começa na montagem da apresentação. */
  if(initial&&initial.slides===true){const ex=document.querySelector('.export');if(ex&&ex.scrollIntoView)ex.scrollIntoView({block:'start'});}
 }catch(err){message('Galeria indisponível: '+err.message,true);}
});
$('capture-form').addEventListener('submit',ev=>ev.preventDefault());
['camera','files'].forEach(id=>$(id).addEventListener('change',ev=>addFiles(Array.from(ev.target.files||[]),id==='camera')));
/* Começa na parcela escolhida (ex.: a do botão Foto); fora da lista, na primeira. */
function seqStart(){
 const i=seqMatch();seqGo(i>=0?i:0);
 if(filterPlot&&$('plot-filter').value==='plot'){$('plot-filter').value='all';selected=new Set(visiblePhotos().map(p=>p.id));draw();}
}
$('seq-on').addEventListener('change',()=>{
 try{localStorage.setItem(SEQ_KEY,$('seq-on').checked?'1':'0');}catch(e){}
 if(seqOn()){seqStart();message('Sequência ligada. Toque em Tirar foto: depois de salvar, a próxima parcela já fica pronta.');}else seqShow();
});
['seq-prev','seq-skip'].forEach(id=>$(id).addEventListener('click',()=>{seqGo(seqIndex+(id==='seq-prev'?-1:1));message('Parcela da vez: '+plots[seqIndex].plot+'.');}));
['treatment','rep'].forEach(id=>$(id).addEventListener('change',()=>{if(!seqOn())return;const i=seqMatch();if(i>=0)seqGo(i);}));
$('assessment').addEventListener('change',()=>{const a=context.avaliacoes.find(a=>a.id===$('assessment').value);if(a&&a.data)$('date').value=a.data;});
$('date').addEventListener('change',()=>{const a=context.avaliacoes.find(a=>a.id===$('assessment').value);if(a&&a.data!==$('date').value)$('assessment').value='';});
$('gallery').addEventListener('change',ev=>{const id=ev.target.dataset.select;if(!id)return;if(ev.target.checked)selected.add(id);else selected.delete(id);count();});
$('gallery').addEventListener('click',async ev=>{
 const b=ev.target.closest('button'),card=b&&b.closest('[data-id]');if(!card||busy)return;
 const p=photos.find(x=>x.id===card.dataset.id);if(!p)return;
 if(b.dataset.delete&&!confirm('Excluir esta foto deste aparelho? Baixe uma cópia antes de excluir.'))return;
 setBusy(true);
 try{
  if(b.dataset.delete){await storage.remove(p.id);photos=photos.filter(x=>x.id!==p.id);selected.delete(p.id);}
  else{const visible=visiblePhotos(),i=visible.indexOf(p),j=i+Number(b.dataset.move);if(j<0||j>=visible.length)return;const other=visible[j];if(!podeTrocar(p,other))return;const changed=[Object.assign({},p,{order:other.order}),Object.assign({},other,{order:p.order})];await storage.put(changed);photos[photos.indexOf(p)]=changed[0];photos[photos.indexOf(other)]=changed[1];photos=ordenar(photos);}
  message('Galeria atualizada neste aparelho.');
 }catch(err){message('Não foi possível alterar: '+err.message,true);}
 finally{setBusy(false);draw();}
});
$('all').addEventListener('click',()=>{selected=selection().length===visiblePhotos().length?new Set():new Set(visiblePhotos().map(p=>p.id));draw();});
$('plot-filter').addEventListener('change',()=>{selected=new Set(visiblePhotos().map(p=>p.id));draw();});
const PER_KEY='agracta-fotos-por-slide';
try{const v=localStorage.getItem(PER_KEY);if(v&&$('per-slide').querySelector('option[value="'+v+'"]'))$('per-slide').value=v;}catch(e){}
$('per-slide').addEventListener('change',()=>{try{localStorage.setItem(PER_KEY,$('per-slide').value);}catch(e){}count();});
try{const v=localStorage.getItem(ORDEM_KEY);if(v&&$('slide-order').querySelector('option[value="'+v+'"]'))$('slide-order').value=v;}catch(e){}
dicaOrdem();
$('slide-order').addEventListener('change',()=>{try{localStorage.setItem(ORDEM_KEY,$('slide-order').value);}catch(e){}photos=ordenar(photos);dicaOrdem();draw();});
$('preview-button').addEventListener('click',preview);
$('pptx').addEventListener('click',()=>exportFiles('pptx'));
$('originals').addEventListener('click',()=>exportFiles('zip'));
window.addEventListener('pagehide',revoke);
})();
