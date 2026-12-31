/* etiquetas-qr.js — etiquetas com QR de parcela, estaca e frasco, e a leitura
   do QR na grade de avaliação.

   A regra mora em vendor/etiquetas-core.js (texto do QR, achar a parcela,
   folhas, HTML de impressão, CSV). Aqui só a tela:

   - abrirEtiquetasQR(qid, sid): botão "Etiquetas QR" no cartão Planejamento
     da ficha do estudo. Escolhe o tipo, a folha, a repetição e imprime pelo
     próprio navegador (folha A4 de etiquetas ou rolo térmico), ou baixa o CSV
     para o programa da impressora térmica.
   - avLerQR(): botão "Ler QR" na grade de avaliação. Lê a etiqueta pela câmera
     (ao vivo ou por foto), pelo leitor Bluetooth ou pelo código digitado e abre
     a ficha daquela parcela (avCroquiSelect). Não grava nada.

   A câmera usa o BarcodeDetector do navegador quando ele existe (Android); no
   iPhone, que não tem, carrega vendor/jsqr.min.js na primeira leitura. Os dois
   estão no pré-cache e funcionam sem sinal. */
(function(w){
'use strict';
var d=w.document;
var JSQR_SRC='vendor/jsqr.min.js?v=1';

function E(){ return w.EtiquetasCore; }
function escH(x){ return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function toast(msg){ try{ if(typeof w._stxToast==='function') w._stxToast(msg); }catch(e){} }
function estudoDe(qid,sid){
  try{ var q=(typeof data!=='undefined'&&data)?data[qid]:null; return ((q&&q.estudos)||[]).find(function(s){ return s&&s.id===sid; })||null; }catch(e){ return null; }
}
function unidadeDe(st,qid){ try{ return (typeof _ueNome==='function'&&_ueNome(st,qid))||'parcela'; }catch(e){ return 'parcela'; } }
function localDe(qid){ try{ return typeof quadraNome==='function'?quadraNome(qid):qid; }catch(e){ return qid; } }
function linhasDe(st){ try{ return _avRowsForStudy(st,true)||[]; }catch(e){ return []; } }

function css(){
  if(d.getElementById('etqUiCss')) return;
  var s=d.createElement('style'); s.id='etqUiCss';
  s.textContent=
    '.etq-dlg-corpo{flex:1;min-height:0;overflow:auto;padding:14px 16px 24px}'+
    '.etq-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px 14px;margin-bottom:12px}'+
    '.etq-form label{display:flex;flex-direction:column;gap:4px;font-size:.86rem;font-weight:600}'+
    '.etq-form label.etq-chk{flex-direction:row;align-items:center;gap:8px;font-weight:500}'+
    '.etq-form select,.etq-form input[type=number]{font:inherit;padding:8px;border-radius:8px;border:1px solid #9fb3a7;background:#fff;color:inherit}'+
    '.etq-resumo{margin:4px 0 10px;font-size:.92rem}'+
    '.etq-acoes{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}'+
    '.etq-acoes button{font:inherit;padding:9px 14px;border-radius:9px;border:1px solid #183f2e;background:#fff;color:#183f2e;font-weight:600}'+
    '.etq-acoes button.prim{background:#183f2e;color:#fff}'+
    '.etq-prev{background:#cfd8d2;border-radius:10px;padding:10px;overflow:hidden}'+
    '.etq-prev-pg{transform-origin:top left;box-shadow:0 2px 10px #0003}'+
    '.etq-dica{font-size:.82rem;opacity:.8;margin-top:10px;line-height:1.35}'+
    '.qrl-corpo{flex:1;min-height:0;overflow:auto;padding:12px 16px 24px;display:flex;flex-direction:column;gap:10px}'+
    '.qrl-video{position:relative;background:#000;border-radius:12px;overflow:hidden;aspect-ratio:3/4;max-height:58dvh;width:100%;max-width:520px;align-self:center}'+
    '.qrl-video video{width:100%;height:100%;object-fit:cover;display:block}'+
    '.qrl-mira{position:absolute;inset:18%;border:3px solid #fff;border-radius:14px;box-shadow:0 0 0 999px #0005;pointer-events:none}'+
    '.qrl-status{min-height:1.4em;font-size:.95rem;text-align:center}'+
    '.qrl-status.erro{color:#a12a1b;font-weight:600}'+
    '.qrl-linha{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}'+
    '.qrl-linha input[type=text]{font:inherit;flex:1 1 200px;min-width:0;padding:9px;border-radius:9px;border:1px solid #9fb3a7}'+
    '.qrl-linha button,.qrl-linha label.qrl-foto{font:inherit;padding:9px 14px;border-radius:9px;border:1px solid #183f2e;background:#fff;color:#183f2e;font-weight:600;cursor:pointer}'+
    '.qrl-linha label.qrl-foto input{display:none}'+
    '.av-qr-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}';
  d.head.appendChild(s);
}
function dialogo(id,titulo){
  var old=d.getElementById(id); if(old){ try{ old.close(); }catch(e){} old.remove(); }
  var dlg=d.createElement('dialog'); dlg.id=id; dlg.className='ep-photo-dialog';
  var head=d.createElement('div'); head.className='ep-photo-dialog-head';
  var t=d.createElement('strong'); t.textContent=titulo;
  var x=d.createElement('button'); x.type='button'; x.className='con-btn'; x.textContent='Fechar';
  x.onclick=function(){ dlg.close(); };
  head.append(t,x); dlg.appendChild(head);
  dlg.addEventListener('close',function(){ setTimeout(function(){ dlg.remove(); },0); },{once:true});
  d.body.appendChild(dlg);
  return dlg;
}

/* =========================== ETIQUETAS =========================== */
function abrirEtiquetasQR(qid,sid){
  var C=E(); if(!C||typeof w.qrcode!=='function'){ alert('As etiquetas QR não carregaram. Atualize o app e tente de novo.'); return; }
  var st=estudoDe(qid,sid); if(!st){ toast('Estudo não encontrado.'); return; }
  var rows=linhasDe(st).map(function(r){ return Object.assign({},r); }); if(!rows.length){ toast('Cadastre os tratamentos e as repetições do estudo antes das etiquetas.'); return; }
  /* Sigilo do código cego (CR-02): prévia, impressão e CSV usam nome protegido. */
  var _projNomes=null, _projErro=false;
  try{
    if(w.agConhecimento&&w.agConhecimento.projetar){
      var _pj=w.agConhecimento.projetar(qid,st,(typeof data!=='undefined'&&data)?data[qid]:null);
      if(_pj&&Array.isArray(_pj.tratamentos)){ _projNomes={}; _pj.tratamentos.forEach(function(pt){ if(pt&&pt.id) _projNomes[pt.id]=pt.produto||''; }); }
    }
  }catch(e){ _projErro=true; }
  var _emCeg=!!(w.AvaliacaoCore&&typeof w.AvaliacaoCore.emCegamento==='function'&&
    (st.avaliacoes||[]).some(function(a){ return a&&a.duplaLeitura&&w.AvaliacaoCore.emCegamento(st,a); }));
  /* A dose vai na etiqueta: com o mesmo produto em dois tratamentos, era ela
     que separava os potes e as estacas (rodada de 21/12). */
  rows.forEach(function(r){
    try{
      var t=(st.tratamentos||[]).find(function(x){ return x&&x.id===r.tratId; });
      if(_projNomes&&Object.prototype.hasOwnProperty.call(_projNomes,r.tratId)) r.produto=_projNomes[r.tratId];
      else if(t&&typeof tratExportado==='function') r.produto=tratExportado(st,t).nome;
      else if(_projErro) r.produto=r.tratId||'';
      if(t&&!t.testemunha&&String(t.dose||'').trim()) r.dose=(typeof doseTextoDe==='function'?doseTextoDe(st,t.dose):'')||String(t.dose);
    }catch(e){ if(_projErro) r.produto=r.tratId||''; }
  });
  css();
  var un=unidadeDe(st,qid), Un=un.charAt(0).toUpperCase()+un.slice(1);
  var reps=[]; rows.forEach(function(r){ if(reps.indexOf(String(r.rep))<0) reps.push(String(r.rep)); });
  var repTxt={}; rows.forEach(function(r){ repTxt[String(r.rep)]=r.repDisplay||r.rep; });
  var codEstudo=st.codigo||st.nome||st.id;
  var dlg=dialogo('etqDialog','Etiquetas QR · '+codEstudo);
  var corpo=d.createElement('div'); corpo.className='etq-dlg-corpo';
  corpo.innerHTML=
    '<div class="etq-form">'+
      '<label>Tipo<select id="etqTipo"><option value="parcela">'+escH(Un)+'</option><option value="estaca">Estaca</option><option value="frasco">Frasco (amostra)</option></select></label>'+
      '<label>Folha<select id="etqModelo">'+C.MODELOS.map(function(m){ return '<option value="'+escH(m.id)+'">'+escH(m.nome)+'</option>'; }).join('')+'</select></label>'+
      '<label>Repetição<select id="etqRep"><option value="">Todas</option>'+reps.map(function(r){ return '<option value="'+escH(r)+'">'+escH(repTxt[r])+'</option>'; }).join('')+'</select></label>'+
      '<label>Começar na etiqueta nº<input type="number" id="etqInicio" min="1" value="1" inputmode="numeric"></label>'+
      '<label id="etqCopiasL" hidden>Frascos por '+escH(un)+'<input type="number" id="etqCopias" min="1" max="50" value="1" inputmode="numeric"></label>'+
      '<label class="etq-chk"><input type="checkbox" id="etqTrat"'+(_emCeg?'':' checked')+'> Mostrar tratamento e produto</label>'+
      '<label class="etq-chk"><input type="checkbox" id="etqContorno"> Linha de corte (papel comum)</label>'+
    '</div>'+
    '<div class="etq-resumo" id="etqResumo" role="status" aria-live="polite"></div>'+
    '<div class="etq-acoes"><button type="button" class="prim" id="etqImprimir">Imprimir</button><button type="button" id="etqCsv">Baixar CSV</button></div>'+
    '<div class="etq-prev" id="etqPrev"></div>'+
    '<div class="etq-dica">Na impressão, escolha tamanho real (100%, sem ajustar à página) e sem margens. "Começar na etiqueta nº" aproveita uma folha já usada. '+
      'O CSV leva o texto do QR na última coluna, para o programa de impressora térmica. Desligar "Mostrar tratamento" deixa só o código neutro na etiqueta'+
      (rows.some(function(r){ return r.parcela!=null&&String(r.parcela)!==''; })?' e gera QR cego sem o tratamento.':' (#1, #2… e QR cego, sem expor o número do tratamento).')+'</div>';
  dlg.appendChild(corpo);
  var $=function(id){ return corpo.querySelector('#'+id); };
  $('etqModelo').value=C.modeloPadrao('parcela').id;

  function opcoes(){
    var tipo=$('etqTipo').value;
    return {tipo:tipo, rep:$('etqRep').value, copias:$('etqCopias').value, mostrarTrat:$('etqTrat').checked,
            inicio:$('etqInicio').value, contorno:$('etqContorno').checked, modelo:C.modelo($('etqModelo').value)};
  }
  function etiquetas(o){
    return C.montar(rows,{qid:qid,sid:sid,codigo:codEstudo,local:localDe(qid),unidade:un},o);
  }
  function desenhar(){
    var o=opcoes(), etqs=etiquetas(o), m=o.modelo, porFolha=m.cols*m.linhas;
    $('etqCopiasL').hidden=(o.tipo!=='frasco');
    $('etqInicio').max=String(porFolha);
    var r=C.html(etqs,m,{inicio:o.inicio,contorno:true},w.qrcode);
    estiloImpressao(r.css);
    $('etqResumo').textContent=etqs.length+' etiqueta'+(etqs.length===1?'':'s')+' em '+r.folhas+' '+(m.cols*m.linhas===1?'página':(r.folhas===1?'folha':'folhas'))+'.';
    /* Prévia: só a primeira folha, na escala da tela. */
    var prev=$('etqPrev'), pg=r.paginas[0];
    prev.innerHTML=pg?'<div class="etq-prev-pg">'+pg+'</div>':'';
    var box=prev.querySelector('.etq-prev-pg');
    if(box){
      var larguraPx=m.pagina.w*96/25.4, cabe=Math.max(120,(prev.clientWidth||320)-20), k=Math.min(1,cabe/larguraPx);
      box.style.transform='scale('+k+')'; box.style.width=larguraPx+'px';
      prev.style.height=(m.pagina.h*96/25.4*k+20)+'px';
    }
  }
  $('etqTipo').onchange=function(){ $('etqModelo').value=C.modeloPadrao($('etqTipo').value).id; desenhar(); };
  ['etqModelo','etqRep','etqInicio','etqCopias','etqTrat','etqContorno'].forEach(function(id){ $(id).onchange=desenhar; $(id).oninput=desenhar; });
  $('etqImprimir').onclick=function(){
    var o=opcoes(), etqs=etiquetas(o); if(!etqs.length){ toast('Nenhuma etiqueta com essas opções.'); return; }
    imprimir(C.html(etqs,o.modelo,{inicio:o.inicio,contorno:o.contorno},w.qrcode));
  };
  $('etqCsv').onclick=function(){
    var o=opcoes(), etqs=etiquetas(o); if(!etqs.length){ toast('Nenhuma etiqueta com essas opções.'); return; }
    var blob=new Blob([C.csv(etqs)],{type:'text/csv;charset=utf-8'}), a=d.createElement('a');
    a.href=URL.createObjectURL(blob); a.download='etiquetas-'+String(codEstudo).replace(/[^\w.-]+/g,'_')+'-'+o.tipo+'.csv';
    d.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },1500);
  };
  dlg.addEventListener('close',limparImpressao,{once:true});
  dlg.showModal();
  desenhar();
}

/* A impressão é a do próprio app: as etiquetas vão para uma raiz no body e,
   só na impressão, o resto da página some. Funciona igual no iPhone instalado,
   onde abrir outra janela não imprime. */
function estiloImpressao(cssEtq){
  var s=d.getElementById('etqPrintCss'); if(!s){ s=d.createElement('style'); s.id='etqPrintCss'; d.head.appendChild(s); }
  s.textContent=cssEtq+
    '@media screen{#etqPrintRoot{display:none}}'+
    '@media print{html,body{margin:0!important;padding:0!important;background:#fff!important;height:auto!important;overflow:visible!important;transform:none!important}'+
      'body>*:not(#etqPrintRoot){display:none!important}#etqPrintRoot{display:block!important}'+
      '#etqPrintRoot .etq-folha{-webkit-print-color-adjust:exact;print-color-adjust:exact}}';
}
function imprimir(r){
  estiloImpressao(r.css);
  var root=d.getElementById('etqPrintRoot'); if(!root){ root=d.createElement('div'); root.id='etqPrintRoot'; d.body.appendChild(root); }
  root.innerHTML=r.corpo;
  setTimeout(function(){ try{ w.print(); }catch(e){ alert('Este aparelho não abriu a impressão. Use "Baixar CSV".'); } },60);
}
function limparImpressao(){
  var root=d.getElementById('etqPrintRoot'); if(root) root.remove();
  var s=d.getElementById('etqPrintCss'); if(s) s.remove();
}

/* =========================== LEITURA NA GRADE =========================== */
var _leit=null;
function carregarJsQR(){
  if(typeof w.jsQR==='function') return Promise.resolve(w.jsQR);
  return new Promise(function(ok,falha){
    var sc=d.createElement('script'); sc.src=JSQR_SRC; sc.async=true;
    sc.onload=function(){ typeof w.jsQR==='function'?ok(w.jsQR):falha(new Error('jsQR')); };
    sc.onerror=function(){ falha(new Error('jsQR')); };
    d.head.appendChild(sc);
  });
}
function detectorNativo(){
  if(!('BarcodeDetector' in w)) return Promise.resolve(null);
  try{
    var B=w.BarcodeDetector, p=(typeof B.getSupportedFormats==='function')?B.getSupportedFormats():Promise.resolve(['qr_code']);
    return p.then(function(f){ return (f||[]).indexOf('qr_code')>=0?new B({formats:['qr_code']}):null; }).catch(function(){ return null; });
  }catch(e){ return Promise.resolve(null); }
}
/* Lê o QR de um vídeo, imagem ou canvas. Devolve o texto ou ''. */
function decodificar(fonte,lw,lh){
  var L=_leit; if(!L) return Promise.resolve('');
  if(L.nativo){
    return L.nativo.detect(fonte).then(function(c){ return (c&&c[0]&&c[0].rawValue)||''; }).catch(function(){ return ''; });
  }
  if(typeof w.jsQR!=='function') return Promise.resolve('');
  var max=Math.max(lw,lh)||1, k=Math.min(1,(L.max||720)/max), cw=Math.max(1,Math.round(lw*k)), ch=Math.max(1,Math.round(lh*k));
  var cv=L.canvas; cv.width=cw; cv.height=ch;
  var g=cv.getContext('2d',{willReadFrequently:true}); g.drawImage(fonte,0,0,cw,ch);
  var px=g.getImageData(0,0,cw,ch), r=w.jsQR(px.data,cw,ch,{inversionAttempts:'attemptBoth'});
  return Promise.resolve((r&&r.data)||'');
}
function status(msg,erro){ var el=_leit&&_leit.status; if(el){ el.textContent=msg||''; el.className='qrl-status'+(erro?' erro':''); } }

function avLerQR(){
  var C=E(); if(!C){ alert('A leitura de QR não carregou. Atualize o app e tente de novo.'); return; }
  var st=(typeof _avStudy==='function')?_avStudy():null; if(!st){ toast('Abra uma avaliação para ler a etiqueta.'); return; }
  css();
  var un=unidadeDe(st,(typeof curV!=='undefined'?curV:''));
  var dlg=dialogo('qrlDialog','Ler QR · '+(st.codigo||st.nome||st.id));
  var corpo=d.createElement('div'); corpo.className='qrl-corpo';
  corpo.innerHTML=
    '<div class="qrl-video"><video id="qrlVideo" playsinline muted autoplay></video><div class="qrl-mira"></div></div>'+
    '<div class="qrl-status" id="qrlStatus" role="status" aria-live="polite">Abrindo a câmera…</div>'+
    '<div class="qrl-linha"><label class="qrl-foto">Foto da etiqueta<input type="file" id="qrlFoto" accept="image/*" capture="environment"></label></div>'+
    '<div class="qrl-linha"><input type="text" id="qrlTexto" placeholder="ou digite o número da '+escH(un)+' (ou use o leitor)" autocomplete="off" autocapitalize="off" enterkeyhint="go"><button type="button" id="qrlIr">Abrir</button></div>';
  dlg.appendChild(corpo);
  _leit={dlg:dlg, video:corpo.querySelector('#qrlVideo'), status:corpo.querySelector('#qrlStatus'), canvas:d.createElement('canvas'),
         stream:null, nativo:null, vivo:true, ultimo:'', ultimoEm:0, ocupado:false, max:720};
  var L=_leit;
  dlg.addEventListener('close',pararLeitura,{once:true});
  dlg.showModal();

  var texto=corpo.querySelector('#qrlTexto');
  texto.addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); tratarLido(texto.value,'digitado'); } });
  corpo.querySelector('#qrlIr').onclick=function(){ tratarLido(texto.value,'digitado'); };
  corpo.querySelector('#qrlFoto').onchange=function(e){ var f=e.target.files&&e.target.files[0]; e.target.value=''; if(f) lerFoto(f); };

  detectorNativo().then(function(nat){
    if(!_leit||_leit!==L) return;
    L.nativo=nat;
    return nat?null:carregarJsQR();
  }).then(function(){
    if(!_leit||_leit!==L) return;
    if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)){ status('Este aparelho não abre a câmera aqui. Tire uma foto da etiqueta ou digite o número.'); return; }
    return navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:1280}},audio:false}).then(function(s){
      if(!_leit||_leit!==L){ s.getTracks().forEach(function(t){ t.stop(); }); return; }
      L.stream=s; L.video.srcObject=s;
      var p=L.video.play(); if(p&&p.catch) p.catch(function(){});
      status('Aponte para o QR da etiqueta.');
      laco();
    });
  }).catch(function(e){
    if(!_leit||_leit!==L) return;
    var nome=e&&e.name;
    status(nome==='NotAllowedError'?'A câmera não foi liberada. Tire uma foto da etiqueta ou digite o número.':
           (e&&e.message==='jsQR'?'O leitor de QR não carregou. Digite o número da '+un+'.':'A câmera não abriu. Tire uma foto da etiqueta ou digite o número.'),true);
  });
  setTimeout(function(){ if(_leit===L && !L.stream) try{ texto.focus({preventScroll:true}); }catch(e){} },400);
}
function laco(){
  var L=_leit; if(!L||!L.vivo) return;
  var v=L.video;
  if(!L.ocupado && v.readyState>=2 && v.videoWidth){
    L.ocupado=true;
    decodificar(v,v.videoWidth,v.videoHeight).then(function(txt){
      L.ocupado=false;
      if(txt && _leit===L) tratarLido(txt,'camera');
    },function(){ L.ocupado=false; });
  }
  setTimeout(function(){ if(_leit===L&&L.vivo) (w.requestAnimationFrame||setTimeout)(laco); },160);
}
function lerFoto(arq){
  var L=_leit; if(!L) return;
  status('Lendo a foto…');
  var url=URL.createObjectURL(arq), img=new Image();
  img.onload=function(){
    var tam=[1200,800,1800], i=0;
    function tenta(){
      if(_leit!==L){ URL.revokeObjectURL(url); return; }
      if(i>=tam.length){ URL.revokeObjectURL(url); status('Nenhum QR encontrado nessa foto. Chegue mais perto, com a etiqueta inteira e sem reflexo.',true); return; }
      L.max=tam[i++];
      var fonte=img;
      if(L.nativo){ /* o detector nativo lê direto da imagem; só uma tentativa */ i=tam.length; }
      decodificar(fonte,img.naturalWidth,img.naturalHeight).then(function(txt){
        if(txt){ URL.revokeObjectURL(url); L.max=720; tratarLido(txt,'foto'); } else tenta();
      });
    }
    (L.nativo?Promise.resolve():carregarJsQR()).then(tenta,function(){ URL.revokeObjectURL(url); status('O leitor de QR não carregou. Digite o número.',true); });
  };
  img.onerror=function(){ URL.revokeObjectURL(url); status('A foto não abriu.',true); };
  img.src=url;
}
function nomeEstudo(qid,sid){
  var st=estudoDe(qid,sid); if(!st) return null;
  return (st.codigo||st.nome||st.id)+(qid?' ('+localDe(qid)+')':'');
}
function tratarLido(txt,via){
  var L=_leit, C=E(); if(!L||!C) return;
  txt=String(txt||'').trim(); if(!txt) return;
  var agora=Date.now();
  if(via==='camera' && txt===L.ultimo && agora-L.ultimoEm<2500) return; /* a mesma etiqueta parada na frente */
  L.ultimo=txt; L.ultimoEm=agora;
  var st=_avStudy(); if(!st){ status('A avaliação foi fechada.',true); return; }
  var rows=linhasDe(st);
  var r=C.achar(rows,txt,{qid:(typeof curV!=='undefined'?curV:null),sid:st.id});
  if(r.ok){
    try{ if(navigator.vibrate) navigator.vibrate(60); }catch(e){}
    var un=unidadeDe(st,(typeof curV!=='undefined'?curV:'')), row=r.row;
    L.vivo=false;
    try{ L.dlg.close(); }catch(e){}
    try{ if(typeof _avCroquiOpen!=='undefined' && !_avCroquiOpen) _avCroquiOpen=true; }catch(e){}
    if(typeof w.avCroquiSelect==='function') w.avCroquiSelect(row.key);
    toast(un.charAt(0).toUpperCase()+un.slice(1)+' '+C.codigo(row)+' · '+row.tratId+' · rep '+(row.repDisplay||row.rep));
    return;
  }
  var msg;
  if(r.motivo==='outro_estudo'){
    var nome=nomeEstudo(r.lido.qid,r.lido.sid);
    msg='Esta etiqueta é de outro estudo'+(nome?': '+nome:'')+'. A avaliação aberta é de '+(st.codigo||st.nome||st.id)+'.';
  } else if(r.motivo==='ambiguo'){
    msg='Mais de uma '+unidadeDe(st,(typeof curV!=='undefined'?curV:''))+' tem esse código: '+r.candidatos.map(function(x){ return x.tratId+' rep '+(x.repDisplay||x.rep); }).join(', ')+'. Use o QR ou o número da parcela no campo.';
  } else if(r.lido){
    msg='Esta etiqueta é deste estudo, mas a parcela dela não está mais na grade (o estudo mudou depois da impressão?).';
  } else if(via==='digitado'){
    msg='Nenhuma parcela com o código "'+txt+'" neste estudo.';
  } else {
    msg='Este QR não é uma etiqueta do Agracta.';
  }
  status(msg,true);
}
function pararLeitura(){
  var L=_leit; _leit=null; if(!L) return;
  L.vivo=false;
  try{ if(L.stream) L.stream.getTracks().forEach(function(t){ t.stop(); }); }catch(e){}
  try{ L.video.srcObject=null; }catch(e){}
}

w.abrirEtiquetasQR=abrirEtiquetasQR;
w.avLerQR=avLerQR;
w._etqLidoParaTeste=function(txt,via){ return tratarLido(txt,via); };
})(window);
