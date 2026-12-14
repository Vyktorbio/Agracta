/* Exporta as figuras já projetadas/cegadas da página, sem reler dados brutos.
   SVG próprio (sem captura da tela): inclui a área inteira que rola no celular,
   legendas e notas. Não depende de fontes, imagens ou serviços externos. */
(function(w){
'use strict';
var NS='http://www.w3.org/2000/svg';
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function text(el){return el?el.textContent.trim():'';}
function montar(card,meta,op){
 op=op||{};
 var original=card.querySelector('svg'), ranking=card.querySelector('.ep-ranking');
 if(!original&&!ranking)throw Error('Esta figura ainda não tem resultados para exportar.');
 var vb=original?original.getAttribute('viewBox').trim().split(/[ ,]+/).map(Number):null;
 var width=Math.max(1000,vb?vb[2]+64:1000),y=36,parts=[];
 var measure=document.createElement('canvas').getContext('2d');
 if(!measure)throw Error('Não foi possível preparar a figura neste navegador.');
 function line(t,x,yy,size,bold,fill){return '<text x="'+x+'" y="'+yy+'" font-family="Arial, sans-serif" font-size="'+size+'" font-weight="'+(bold?'700':'400')+'" fill="'+(fill||'#1e293b')+'">'+esc(t)+'</text>';}
 function paragraph(t,size,bold,x,max){
  if(!t)return;
  x=x==null?32:x;max=max||width-x-32;measure.font=(bold?'bold ':'')+size+'px Arial';
  var current='';
  function flush(){parts.push(line(current,x,y,size,bold));y+=size*1.45;current='';}
  String(t).split(/\s+/).forEach(function(word){
   if(current&&measure.measureText(current+' '+word).width>max)flush();
   /* Um código de produto pode ser uma palavra longa: também precisa caber. */
   Array.from(word).forEach(function(char){
    if(measure.measureText(current+char).width>max)flush();
    current+=char;
   });
   current+=' ';
  });
  if(current.trim())flush();
 }
 /* No slide e no PDF o título vai na página: a imagem sai sem ele. */
 if(!op.semCabecalho){
  paragraph(meta.estudo,17,true);
  paragraph(text(card.querySelector('h4')),26,true);
  paragraph(text(card.querySelector('.ep-caption'))||meta.periodo,17,false);
  y+=12;
 }else y=16;
 if(original){
  var svg=original.cloneNode(true);
  svg.setAttribute('xmlns',NS);svg.setAttribute('x',32);svg.setAttribute('y',y);
  svg.setAttribute('width',width-64);svg.setAttribute('height',vb[3]*(width-64)/vb[2]);
  svg.querySelectorAll('text').forEach(function(el){el.setAttribute('fill','#1e293b');el.setAttribute('font-family','Arial, sans-serif');el.setAttribute('font-size','14');});
  svg.querySelectorAll('.ep-grid').forEach(function(el){el.setAttribute('stroke','#d6dce5');el.setAttribute('stroke-dasharray','4 5');});
  svg.querySelectorAll('.ep-baseline').forEach(function(el){el.setAttribute('stroke','#64748b');});
  svg.querySelectorAll('circle').forEach(function(el){el.setAttribute('stroke','#ffffff');});
  svg.querySelectorAll('[tabindex]').forEach(function(el){el.removeAttribute('tabindex');});
  parts.push(new XMLSerializer().serializeToString(svg));
  y+=Number(svg.getAttribute('height'))+24;
  /* Legenda em linhas lado a lado: empilhada, uma por linha, ela empurrava o
     gráfico para um canto do slide. Item que não cabe na linha desce. */
  measure.font='17px Arial';
  var lx=32;
  card.querySelectorAll('.ep-legend>span').forEach(function(item){
   var swatch=item.querySelector('i'),fill=swatch?w.getComputedStyle(swatch).backgroundColor:'#64748b',t=text(item);
   var tw=Math.min(width-90,measure.measureText(t).width);
   if(lx>32&&lx+26+tw>width-32){lx=32;y+=28;}
   parts.push('<rect x="'+lx+'" y="'+(y-13)+'" width="14" height="14" rx="3" fill="'+esc(fill)+'"/>');
   parts.push(line(t,lx+22,y,17,false));
   lx+=26+tw+26;
  });
  if(lx>32)y+=34;
 }else{
  ranking.querySelectorAll('li').forEach(function(item){
   paragraph(text(item.querySelector('.ep-rank'))+' · '+text(item.querySelector('b')),21,true);
   paragraph(text(item.querySelector('strong')),20,true);
   var bar=item.querySelector('.ep-track span');
   var pct=bar?parseFloat(bar.style.width):0;
   parts.push('<rect x="32" y="'+y+'" width="'+(width-64)+'" height="12" rx="6" fill="#edf0f5"/>');
   parts.push('<rect x="32" y="'+y+'" width="'+((width-64)*Math.max(0,Math.min(100,pct||0))/100)+'" height="12" rx="6" fill="'+esc(bar?w.getComputedStyle(bar).backgroundColor:'#4169e1')+'"/>');
   y+=38;paragraph(text(item.querySelector('small')),17,false);y+=25;
  });
 }
 /* Tabela marcada para sair junto (correlação clima × avaliações). */
 card.querySelectorAll('table.ep-export').forEach(function(tb){
  y+=8;
  /* Em colunas: a primeira com o rótulo, as outras com números alinhados. */
  var trs=Array.from(tb.querySelectorAll('tr')),nc=trs.length?trs[0].children.length:1,c0=Math.round((width-64)*0.4),cw=(width-64-c0)/Math.max(1,nc-1);
  trs.forEach(function(tr,i){
   Array.from(tr.children).forEach(function(td,k){
    var t=text(td);
    if(k===0)parts.push(line(t,32,y,16,i===0));
    else parts.push('<text x="'+(32+c0+cw*k)+'" y="'+y+'" text-anchor="end" font-family="Arial, sans-serif" font-size="16" font-weight="'+(i===0?'700':'400')+'" fill="#1e293b">'+esc(t)+'</text>');
   });
   if(i===0)parts.push('<line x1="32" x2="'+(width-32)+'" y1="'+(y+8)+'" y2="'+(y+8)+'" stroke="#cbd5e1"/>');
   y+=26;
  });
 });
 y+=12;
 card.querySelectorAll('figcaption,.con-note').forEach(function(el){paragraph(text(el),16,false);y+=8;});
 if(!card.querySelector('figcaption,.con-note'))paragraph('Figura descritiva, sem teste de médias.',16,false);
 if(meta.faixas&&!/subamostras/.test(card.textContent))paragraph('Uma faixa por tratamento. n indica os trechos avaliados (subamostras), não repetições independentes. DP, quando mostrado, descreve a variação entre os trechos.',16,false);
 if(meta.referencia)paragraph('Testemunha selecionada para esta figura: '+meta.referencia+'.',16,false);
 y=Math.ceil(y+24);
 return {width:width,height:y,svg:'<svg xmlns="'+NS+'" width="'+width+'" height="'+y+'" viewBox="0 0 '+width+' '+y+'"><rect width="100%" height="100%" fill="#ffffff"/>'+parts.join('')+'</svg>'};
}
function salvar(blob,nome){
 if(!blob)throw Error('O navegador não conseguiu gerar a imagem. Tente baixar em SVG.');
 var url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=nome;document.body.appendChild(a);a.click();a.remove();
 /* Downloads no celular precisam manter o endereço vivo após o clique. */
 w.setTimeout(function(){URL.revokeObjectURL(url);},60000);
}
function nomeArquivo(t){return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9_-]+/gi,'_').slice(0,180);}
function pagina(formato){return formato==='pptx'||formato==='pdf';}
async function baixar(card,meta,formato){
 var fig=montar(card,meta,{semCabecalho:pagina(formato)}),nome=nomeArquivo('Agracta-'+meta.estudo+'-'+meta.variavel+'-'+meta.tipo+(meta.avaliacao?'-'+meta.avaliacao:''));
 return exportar(fig,nome,formato,{titulo:text(card.querySelector('h4')),
  subtitulo:[meta.estudo,text(card.querySelector('.ep-caption'))||meta.periodo].filter(Boolean).join(' · ')});
}
/* Gráfico SVG solto (página do clima) como figura exportável. As cores que lá
   vêm do CSS do tema passam para atributos, com fundo branco. */
function deSvg(original,op){
 op=op||{};
 var vb=original.getAttribute('viewBox').trim().split(/[ ,]+/).map(Number);
 var width=Math.max(1000,vb[2]+64),y=op.semCabecalho?16:36,parts=[];
 function line(t,yy,size,bold,fill,x){return '<text x="'+(x||32)+'" y="'+yy+'" font-family="Arial, sans-serif" font-size="'+size+'" font-weight="'+(bold?'700':'400')+'" fill="'+(fill||'#1e293b')+'">'+esc(t)+'</text>';}
 if(!op.semCabecalho){
  if(op.titulo){y+=8;parts.push(line(op.titulo,y,26,true));y+=34;}
  if(op.subtitulo){parts.push(line(op.subtitulo,y,17,false,'#475569'));y+=30;}
 }
 var svg=original.cloneNode(true);
 svg.setAttribute('xmlns',NS);svg.setAttribute('x',32);svg.setAttribute('y',y);
 svg.setAttribute('width',width-64);svg.setAttribute('height',vb[3]*(width-64)/vb[2]);
 svg.removeAttribute('class');
 svg.querySelectorAll('text').forEach(function(el){el.setAttribute('fill','#1e293b');el.setAttribute('font-family','Arial, sans-serif');if(!el.getAttribute('font-size'))el.setAttribute('font-size','12');});
 svg.querySelectorAll('.cp-grid,.ep-grid').forEach(function(el){el.setAttribute('stroke','#d6dce5');el.setAttribute('stroke-dasharray','4 5');});
 svg.querySelectorAll('[tabindex]').forEach(function(el){el.removeAttribute('tabindex');});
 svg.querySelectorAll('title').forEach(function(el){if(el.parentNode!==svg)el.remove();});
 parts.push(new XMLSerializer().serializeToString(svg));
 y+=Number(svg.getAttribute('height'))+24;
 var lx=32;
 (op.legenda||[]).forEach(function(l){
  var tw=String(l.nome).length*9;
  if(lx>32&&lx+26+tw>width-32){lx=32;y+=28;}
  parts.push('<rect x="'+lx+'" y="'+(y-13)+'" width="14" height="14" rx="3" fill="'+esc(l.cor)+'"/>'+line(l.nome,y,17,false,null,lx+22));
  lx+=26+tw+26;
 });
 if(lx>32)y+=34;
 (op.notas||[]).filter(Boolean).forEach(function(t){parts.push(line(t,y,15,false,'#475569'));y+=24;});
 y=Math.ceil(y+12);
 return {width:width,height:y,svg:'<svg xmlns="'+NS+'" width="'+width+'" height="'+y+'" viewBox="0 0 '+width+' '+y+'"><rect width="100%" height="100%" fill="#ffffff"/>'+parts.join('')+'</svg>'};
}
/* SVG -> bitmap. tipo 'image/png' ou 'image/jpeg'. */
function rasterizar(fig,tipo){
 return new Promise(function(resolve,reject){
  var url=URL.createObjectURL(new Blob([fig.svg],{type:'image/svg+xml;charset=utf-8'})),img=new Image();
  img.onload=function(){
   URL.revokeObjectURL(url);
   try{
    var canvas=document.createElement('canvas');
    /* Até 2x, com limite de memória para aparelhos móveis. Nunca recorta. */
    var scale=Math.min(2,8192/fig.width,8192/fig.height,Math.sqrt(16000000/(fig.width*fig.height)));
    canvas.width=Math.ceil(fig.width*scale);canvas.height=Math.ceil(fig.height*scale);
    var ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas indisponível. Tente baixar em SVG.');
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    canvas.toBlob(function(b){
     if(!b){reject(Error('O navegador não conseguiu gerar a imagem.'));return;}
     b.arrayBuffer().then(function(buf){resolve({blob:b,bytes:new Uint8Array(buf),width:canvas.width,height:canvas.height});},reject);
    },tipo,0.92);
   }catch(err){reject(err);}
  };
  img.onerror=function(){URL.revokeObjectURL(url);reject(Error('Não foi possível gerar a imagem. Tente baixar em SVG.'));};
  img.src=url;
 });
}
function dataHoje(lg){var d=new Date(),dd=('0'+d.getDate()).slice(-2),mm=('0'+(d.getMonth()+1)).slice(-2);return lg==='en'?d.getFullYear()+'-'+mm+'-'+dd:dd+'/'+mm+'/'+d.getFullYear();}
/* Qualquer figura pronta ({svg,width,height}) sai como SVG ou PNG. Usado
   pelos gráficos do estudo e pelo croqui das parcelas. */
/* Slides e PDF carregam só quando pedidos: a abertura do app não baixa o
   gerador de PPTX/ZIP (ver test_fotos_estudo). Os dois estão no cache offline. */
var MODULOS={FotosPptx:'vendor/fotos-pptx.js?v=5',PdfFigura:'vendor/pdf-figura.js?v=1'};
function modulo(nome){
 if(w[nome])return Promise.resolve(w[nome]);
 return new Promise(function(resolve,reject){
  var sc=document.createElement('script');sc.src=MODULOS[nome];
  sc.onload=function(){w[nome]?resolve(w[nome]):reject(Error('O módulo de '+(nome==='PdfFigura'?'PDF':'slides')+' não carregou. Reabra o Agracta e tente novamente.'));};
  sc.onerror=function(){reject(Error('O módulo de '+(nome==='PdfFigura'?'PDF':'slides')+' não carregou. Reabra o Agracta e tente novamente.'));};
  document.head.appendChild(sc);
 });
}
async function exportar(fig,nome,formato,pag){
 nome=nomeArquivo(nome);pag=pag||{};
 if(formato==='svg'){salvar(new Blob([fig.svg],{type:'image/svg+xml;charset=utf-8'}),nome+'.svg');return;}
 if(formato==='png'){var r=await rasterizar(fig,'image/png');salvar(r.blob,nome+'.png');return;}
 var rodape=(pag.rodape||[]).concat(['Agracta · '+dataHoje(pag.idioma)]);
 if(formato==='pptx'){
  var X=await modulo('FotosPptx');
  var p=await rasterizar(fig,'image/png');
  salvar(X.grafico(p.bytes,p.width,p.height,{titulo:pag.titulo,subtitulo:pag.subtitulo,rodape2:rodape.join(' · ')}),nome+'.pptx');
  return;
 }
 if(formato==='pdf'){
  var P=await modulo('PdfFigura');
  var j=await rasterizar(fig,'image/jpeg');
  salvar(new Blob([P.build({jpeg:j.bytes,largura:j.width,altura:j.height,titulo:pag.titulo,subtitulo:pag.subtitulo,rodape:rodape})],{type:'application/pdf'}),nome+'.pdf');
  return;
 }
 throw Error('Formato desconhecido: '+formato);
}
w.AgractaFiguras={montar:montar,baixar:baixar,exportar:exportar,deSvg:deSvg,rasterizar:rasterizar};
})(window);
