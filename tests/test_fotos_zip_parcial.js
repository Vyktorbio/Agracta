/* Dossiê 4.7.2, F01: o ZIP de originais respeita o filtro e a seleção (correto),
   mas o nome "Baixar originais (ZIP)" fazia parecer cópia do estudo inteiro.
   Protege: o botão diz "fotos selecionadas", a tela diz quantas sairão contra o
   total do estudo, o aviso de backup ensina a copiar todas, e a cópia completa
   continua levando os originais de todas as parcelas. */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),{JSDOM}=require('jsdom'),{indexedDB}=require('fake-indexeddb');
const Store=require('../vendor/fotos-store.js'),Pptx=require('../vendor/fotos-pptx.js'),Core=require('../vendor/fotos-core.js');
const tick=()=>new Promise(r=>setTimeout(r,40));
const nomesNoZip=async blob=>{const t=Buffer.from(await blob.arrayBuffer()).toString('latin1');return Array.from(new Set(t.match(/\d{3}_T\d_R\d_[\d-]+\.jpg/g)||[]));};
(async()=>{
 const owner='teste-zip',storage=Store.create(indexedDB,JSON.stringify([owner,'Q','S']));
 const photo=(id,treatment,rep,date,order)=>({id,treatment,rep,date,order,type:'image/jpeg',plot:treatment+'R'+rep,blob:new Blob(['original '+id]),thumb:new Blob(['mini'])});
 await storage.put([photo('a','T1',1,'2026-09-18',0),photo('b','T2',1,'2026-09-18',1),photo('c','T1',1,'2026-09-25',2)]);
 const html=fs.readFileSync('galeria-local.html','utf8');
 const dom=new JSDOM(html,{url:'https://agracta.test/galeria-local.html',runScripts:'outside-only'}),w=dom.window,d=w.document;
 const downloads=[],blobs=new Map();let serial=0;
 w.indexedDB=indexedDB;w.FotosStore=Store;w.FotosPptx=Pptx;w.FotosCore=Core;w.Blob=Blob;w.TextEncoder=TextEncoder;w.Uint8Array=Uint8Array;
 w.URL.createObjectURL=b=>{const u='blob:t-'+(++serial);blobs.set(u,b);return u;};w.URL.revokeObjectURL=()=>{};
 w.HTMLAnchorElement.prototype.click=function(){downloads.push({name:this.download,blob:blobs.get(this.href)});};
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.eval(fs.readFileSync('galeria-local.js','utf8'));
 w.dispatchEvent(new w.MessageEvent('message',{origin:'https://agracta.test',source:w,data:{type:'agracta:fotos-local-context',context:{owner,qid:'Q',sid:'S',codigo:'F1',reps:1,tratamentos:[{id:'T1',produto:'A'},{id:'T2',produto:'B'}],initial:{treatment:'T1',rep:1,plot:'T1R1',filter:true}}}}));
 await tick();

 assert.equal(d.getElementById('originals').textContent,'Baixar fotos selecionadas (ZIP)','o botão diz que leva só a seleção');
 assert.match(d.querySelector('header .notice').textContent,/Para copiar todas as fotos do estudo, escolha Todas as parcelas e confira a seleção antes de baixar o ZIP\./,'aviso de backup ensina a cópia completa');

 /* parcela T1R1: 2 das 3 fotos do estudo */
 assert.equal(d.querySelectorAll('.photo').length,2);
 assert.match(d.getElementById('selection-count').textContent,/O ZIP terá 2 de 3 fotos do estudo\./,'mostra quantas sairão antes de baixar');
 d.getElementById('originals').click();await tick();
 assert.equal((await nomesNoZip(downloads[0].blob)).length,2,'ZIP parcial sai com as 2 da parcela (o filtro continua valendo)');
 assert.match(d.getElementById('status').textContent,/ZIP preparado com 2 de 3 fotos do estudo/,'e o aviso depois do download repete a conta');
 assert.match(d.getElementById('status').textContent,/escolha Todas as parcelas/,'com o caminho para a cópia completa');

 /* todas as parcelas, todas selecionadas: cópia completa */
 d.getElementById('plot-filter').value='all';d.getElementById('plot-filter').dispatchEvent(new w.Event('change'));await tick();
 assert.equal(d.querySelectorAll('.photo').length,3);
 assert.match(d.getElementById('selection-count').textContent,/O ZIP terá todas as 3 fotos do estudo\./);
 d.getElementById('originals').click();await tick();
 const todos=await nomesNoZip(downloads[1].blob);
 assert.equal(todos.length,3,'a rota de cópia completa leva os originais de todas as parcelas');
 assert(todos.some(n=>/_T2_/.test(n)),'inclusive da outra parcela');
 assert.match(d.getElementById('status').textContent,/ZIP preparado com todas as 3 fotos do estudo\./);
 assert(!/escolha Todas as parcelas/.test(d.getElementById('status').textContent),'sem o conselho quando já saiu tudo');

 /* texto do modo por tratamento (Galeria) */
 assert.equal(d.getElementById('slide-order').value,'tratamento');
 assert.match(d.getElementById('order-hint').textContent,/Neste modo, só dá para reordenar fotos da mesma parcela e da mesma data\. Para mover fotos entre datas, escolha Na ordem em que tirei\./);
 dom.window.close();console.log('ZIP de fotos: rótulo "selecionadas", contagem contra o total, aviso de cópia completa e ZIP completo OK.');
})().catch(err=>{console.error(err);process.exit(1);});
