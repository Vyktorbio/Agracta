/* AGRACTA — MAPA: EDITOR DAS QUADRAS
 *
 * Tirado do app.js na versão 531, sem mudar o corpo de nenhuma função.
 * Aqui moram: ligar e desligar a edição, escolher a quadra, o desfazer e a
 * trilha da geometria, os pegadores dos vértices, a nova quadra (de campo,
 * desenhada ponto a ponto, ou de laboratório, marcada como ponto pelo GPS ou
 * no mapa), o canto pelo GPS, apagar a quadra, trocar o tipo e o painel de
 * edição.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
var editMode=false, editId=null, drawMode=false, drawPts=[], _editLayer=null, _editPoly=null;

function toggleQuadraEdit(){
  if(!_map) initMap();
  if(!ensureQGEO()){ alert('N\u00e3o foi poss\u00edvel carregar as quadras deste aparelho.'); return; }
  editMode=!editMode; editId=null; endDraw();
  window._qEditing=editMode; /* trava o eco do realtime enquanto edita (não atropela) */
  if(editMode){
    if(typeof scoutingModeActive!=='undefined'&&scoutingModeActive) toggleScoutingMode(false);
    if(!_editLayer) _editLayer=LF.layerGroup().addTo(_map); buildEditPanel();
    /* quem chega pela gaveta das ferramentas: relê já, sem esperar a animação */
    try{ _agFolhaMarcar(); }catch(e){}
  }
  else {
    try{ _geoRegistrarTrilha(); }catch(e){}
    /* "Tocar no mapa" do laboratório ficava armado depois de sair da edição: o
       próximo toque no mapa criava um laboratório onde a pessoa tocou. */
    try{ if(typeof _labPend!=='undefined' && (_labPend||_labPick)) labCancelar(); }catch(e){}
    editExitCleanup();
    /* Ao sair da edição, as alterações locais são a verdade: descarta o estado
       represado (eco antigo) e empurra o estado atual na hora — senão os últimos
       ajustes de polígono eram revertidos pelo eco do realtime. */
    _cloudPending=null;
    if(typeof cloudSyncNow==='function') cloudSyncNow();
  }
  render();
}
function editExitCleanup(){ if(_editLayer) _editLayer.clearLayers(); _editPoly=null; var p=document.getElementById('edPanel'); if(p)p.style.display='none'; }
function selectQuadra(id){ if(!editMode||drawMode) return; editId=id; render(); buildEditPanel(); }

/* ===== Desfazer e trilha da geometria =====
   Um arrasto acidental de vértice salvava na hora, sem volta. Cada mudança
   guarda o polígono anterior (desfazer, por quadra, nesta sessão de edição).
   E a quadra que tem estudo em andamento ganha, ao concluir a edição, um
   registro na trilha do estudo: a área mudou é fato que o estudo precisa ter. */
var _geoUndo={}, _geoOriginal={};
function _geoGuardar(id){
  if(!id||!QGEO[id]) return;
  var c=JSON.parse(JSON.stringify(QGEO[id]));
  /* Cópia própria: o mesmo objeto na pilha voltava para QGEO no Desfazer, o
     próximo arrasto o alterava no lugar e o "original" mudava junto — a
     trilha concluía que nada tinha mudado. */
  if(!_geoOriginal[id]) _geoOriginal[id]=JSON.parse(JSON.stringify(c));
  (_geoUndo[id]=_geoUndo[id]||[]).push(c);
  if(_geoUndo[id].length>50) _geoUndo[id].shift();
}
function geoDesfazer(){
  var id=editId, pilha=id&&_geoUndo[id]; if(!pilha||!pilha.length) return;
  QGEO[id]=pilha.pop(); _touchQGEO(id); saveQGEO(); render(); buildEditPanel();
  _stxToast('Desfeito'+(pilha.length?' · ainda dá para desfazer '+pilha.length:''));
}
function _geoRegistrarTrilha(){
  Object.keys(_geoOriginal).forEach(function(id){
    var antes=_geoOriginal[id], depois=QGEO[id];
    if(!depois||JSON.stringify(antes)===JSON.stringify(depois)) return;
    var aAntes=null, aDepois=null;
    try{ var bak=QGEO[id]; QGEO[id]=antes; aAntes=quadraAreaHa(id); QGEO[id]=bak; aDepois=quadraAreaHa(id); }catch(e){}
    var f=function(x){ return x==null?'?':String(Math.round(x*100)/100).replace('.',','); };
    var mudou=false;
    ((data[id]||{}).estudos||[]).forEach(function(st){
      if(!st||estudoFinalizado(st)) return;
      logStudyAuditInObject(st,'Geometria da quadra alterada','Área: '+f(aAntes)+' ha → '+f(aDepois)+' ha · vértices: '+antes.length+' → '+depois.length,{quadra:quadraNome(id)});
      mudou=true;
    });
    if(mudou) save();
  });
  _geoUndo={}; _geoOriginal={};
}
function drawVertexHandles(){
  if(!_editLayer) return;
  _editLayer.clearLayers();
  if(drawMode){ drawDrawingPreview(); return; }
  if(!editId || !QGEO[editId]) return;
  var pts=QGEO[editId];
  pts.forEach(function(ll,i){
    var m=LF.marker(ll,{draggable:true, zIndexOffset:1200,
      icon:LF.divIcon({className:'v-handle',html:'<div></div>',iconSize:[16,16],iconAnchor:[8,8]})}).addTo(_editLayer);
    m.on('dragstart',function(){ _geoGuardar(editId); });
    m.on('drag',function(){ var p=m.getLatLng(); QGEO[editId][i]=[p.lat,p.lng]; if(_editPoly) _editPoly.setLatLngs(QGEO[editId]); });
    m.on('dragend',function(){ _touchQGEO(editId); saveQGEO(); drawVertexHandles(); try{ buildEditPanel(); }catch(e){} });
    /* duplo-clique no computador; toque longo no celular (duplo toque é zoom) */
    var _remover=function(ev){ if(ev) LF.DomEvent.stop(ev); if(QGEO[editId].length>3){ _geoGuardar(editId); QGEO[editId].splice(i,1); _touchQGEO(editId); saveQGEO(); render(); buildEditPanel(); } };
    m.on('dblclick',_remover); m.on('contextmenu',_remover);
  });
  for(var i=0;i<pts.length;i++){
    var a=pts[i], b=pts[(i+1)%pts.length], mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    (function(insertAt,midll){
      LF.marker(midll,{zIndexOffset:1100, icon:LF.divIcon({className:'v-mid',html:'<div>+</div>',iconSize:[13,13],iconAnchor:[6,6]})})
        .addTo(_editLayer).on('click',function(){ _geoGuardar(editId); QGEO[editId].splice(insertAt+1,0,midll); _touchQGEO(editId); saveQGEO(); render(); buildEditPanel(); });
    })(i, mid);
  }
}

/* "＋ Nova quadra" agora passa por aqui: campo segue desenhando no mapa (fluxo
   de sempre, intocado); laboratório não desenha nada — só pede o nome. */
function novaQuadraTipo(){
  if(!editMode) return;
  var ov=document.getElementById('qtipoOvl');
  if(!ov){
    _calcCss(); /* reusa o CSS .calc-* do app, sem folha nova */
    ov=document.createElement('div'); ov.id='qtipoOvl'; ov.className='calc-ovl';
    ov.onclick=function(e){ if(e.target===ov) fecharNovaQuadraTipo(); };
    document.body.appendChild(ov);
  }
  ov.innerHTML='<div class="calc-box" style="max-width:380px">'+
    '<div class="calc-top"><div class="calc-title">Nova quadra</div><button class="calc-x" onclick="fecharNovaQuadraTipo()" aria-label="Fechar">×</button></div>'+
    '<div class="calc-sub">O que você vai registrar aqui?</div>'+
    '<div class="qtipo-opts">'+
      '<button class="qtipo-op" onclick="fecharNovaQuadraTipo();startDrawQuadra()">'+
        '<div class="qtipo-ico">'+ic('map',22)+'</div><div><div class="qtipo-t">Campo</div>'+
        '<div class="qtipo-d">Desenha o polígono no mapa. Área, NDVI e fenologia funcionam.</div></div></button>'+
      '<button class="qtipo-op" onclick="fecharNovaQuadraTipo();criarQuadraLab(\'\')">'+
        '<div class="qtipo-ico">'+ic('ciliado',22)+'</div><div><div class="qtipo-t">Laboratório</div>'+
        '<div class="qtipo-d">Sem desenho. Bioensaios de bancada: mortalidade, fungo in vitro e in vivo, folha destacada.</div></div></button>'+
    '</div></div>';
  ov.style.display='flex';
}
function fecharNovaQuadraTipo(){ var o=document.getElementById('qtipoOvl'); if(o) o.style.display='none'; }

/* Quadra de laboratório: sem polígono. Fica no mapa como um marcador (o lab é
   um prédio, tem lugar), então continua alcançável pelo mesmo toque de sempre. */
/* Criação em três passos: tipo -> nome -> ONDE FICA.
   O centro do mapa era um palpite ruim: o marcador nascia em qualquer lugar que
   a tela estivesse mostrando, e o usuário não via. Agora ou vem do GPS (você
   está dentro do laboratório) ou você toca no mapa. */
var _labPend=null, _labPick=false;
function criarQuadraLab(labTipo,_nomePronto){
  if(!editMode) return;
  labTipo='';
  /* Nome num campo do app (prompt() do navegador não aceita digitação pelo
     controle no celular). */
  if(_nomePronto==null){
    _formulario({titulo:'Novo laboratório', ok:'Continuar', campos:[{id:'n', rotulo:'Nome do laboratório', valor:'Laboratório', obrigatorio:true}]},
      function(v){ setTimeout(function(){ criarQuadraLab('', v.n); },0); return ''; });
    return;
  }
  var nome=String(_nomePronto).trim(); if(!nome) return;
  ensureLocais(); ensureQGEO();
  var dup=quadrasDoLocal(localAtivo).some(function(q){ return quadraNome(q).toLowerCase()===nome.toLowerCase(); });
  if(dup){ alert('Já existe uma quadra chamada "'+nome+'" neste local.'); return; }
  _labPend={nome:nome, labTipo:labTipo};
  labOndeFica();
}
function labOndeFica(){
  if(!_labPend) return;
  _calcCss();
  var ov=document.getElementById('qtipoOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='qtipoOvl'; ov.className='calc-ovl';
    ov.onclick=function(e){ if(e.target===ov) fecharNovaQuadraTipo(); }; document.body.appendChild(ov); }
  ov.innerHTML='<div class="calc-box" style="max-width:380px">'+
    '<div class="calc-top"><div class="calc-title">Onde fica o laboratório?</div><button class="calc-x" onclick="labCancelar()" aria-label="Fechar">×</button></div>'+
    '<div class="calc-sub">'+esc(_labPend.nome)+'</div>'+
    '<div class="qtipo-opts">'+
      '<button class="qtipo-op" onclick="labPontoGps()">'+
        '<div class="qtipo-ico">'+ic('pin',22)+'</div><div><div class="qtipo-t">Usar meu GPS</div>'+
        '<div class="qtipo-d">Se você está no laboratório agora. Pega a posição mais precisa em alguns segundos.</div></div></button>'+
      '<button class="qtipo-op" onclick="labPontoMapa()">'+
        '<div class="qtipo-ico">'+ic('map',22)+'</div><div><div class="qtipo-t">Tocar no mapa</div>'+
        '<div class="qtipo-d">Fecha esta janela e você toca no prédio do laboratório.</div></div></button>'+
    '</div></div>';
  ov.style.display='flex';
}
function labCancelar(){ _labPend=null; _labPick=false; fecharNovaQuadraTipo(); labFimPick(); }
function labPontoGps(){
  if(!_labPend) return;
  var ov=document.getElementById('qtipoOvl');
  var box=ov&&ov.querySelector('.calc-box');
  if(box) box.innerHTML='<div class="calc-top"><div class="calc-title">Procurando o GPS…</div></div>'+
    '<div class="calc-sub" id="labGpsMsg">Segure o aparelho parado. Isso leva alguns segundos.</div>'+
    '<div class="calc-actions"><button class="calc-close" onclick="labCancelar()">Cancelar</button></div>';
  gpsBest({target:12, maxWait:9000, maxAcc:120}, function(b){
    var m=document.getElementById('labGpsMsg');
    if(m) m.textContent='Precisão de ±'+Math.round(b.acc)+' m — afinando…';
  }, function(b,err){
    if(!b){
      alert('GPS indisponível.'+(err?'\n('+err+')':'')+'\n\nToque no mapa para marcar o laboratório.');
      labPontoMapa(); return;
    }
    labFinalizar([b.lat,b.lng], 'GPS ±'+Math.round(b.acc)+' m');
  });
}
function labPontoMapa(){
  if(!_labPend) return;
  fecharNovaQuadraTipo();
  _labPick=true; drawMode=false;
  if(_map){ _map.on('click', labCliqueMapa); _map.getContainer().style.cursor='crosshair'; }
  buildEditPanel();
}
function labCliqueMapa(e){ if(!_labPick) return; labFinalizar([e.latlng.lat, e.latlng.lng], 'marcado no mapa'); }
function labFimPick(){
  _labPick=false;
  if(_map){ _map.off('click', labCliqueMapa); _map.getContainer().style.cursor=''; }
}
function labFinalizar(ponto, origem){
  var p=_labPend; if(!p) return;
  if(!editMode){ labCancelar(); return; } /* GPS que chegou depois de sair da edição */
  _labPend=null; labFimPick(); fecharNovaQuadraTipo();
  var id=novoQuadraId(p.nome);
  QLOCAL[id]=localAtivo; _touchQLocal(id);
  QNOME[id]=p.nome; _touchQNome(id);
  data[id]={cultura:'',cultivar:'',plantio:'',area:null,estudos:[],
            tipo:'lab', ponto:ponto};
  _touchQGEO(id); /* carimbo: quadra nova vence aparelho zerado no merge */
  saveQGEO(); saveQLocal(); saveQNome(); save();
  endDraw(); editId=id; render(); buildEditPanel();
  /* leva o mapa até ele: nasceu longe da tela, ninguém vê */
  try{ if(_map) _map.setView(ponto, Math.max(_map.getZoom()||16, 17)); }catch(e){}
  /* NÃO abre openE aqui: aquilo é o formulário de cultura/cultivar/plantio, que
     não existe em laboratório — ele cobria o mapa e escondia o marcador novo. */
  /* Texto de alert() é texto puro: aqui não cabe o SVG do ícone, e descrever
     o desenho ("como o tubo de ensaio") era justamente o que amarrava a frase ao emoji. */
  alert('Laboratório "'+p.nome+'" criado ('+origem+').\n\nO mapa foi centralizado no marcador dele. Em modo de edição dá para arrastar o marcador.');
}

function startDrawQuadra(){
  if(!editMode) return;
  drawMode=true; drawPts=[]; editId=null;
  if(_map){ _map.on('click', onDrawClick); _map.getContainer().style.cursor='crosshair'; }
  buildEditPanel(); render();
}
function onDrawClick(e){ if(!drawMode) return; drawPts.push([e.latlng.lat, e.latlng.lng]); drawDrawingPreview(); buildEditPanel(); }
function drawDrawingPreview(){
  if(!_editLayer) return;
  _editLayer.clearLayers();
  if(drawPts.length>=2) LF.polyline(drawPts,{color:'#ffce00',weight:2,dashArray:'4,4',interactive:false}).addTo(_editLayer);
  drawPts.forEach(function(ll){ LF.marker(ll,{interactive:false,icon:LF.divIcon({className:'v-handle',html:'<div></div>',iconSize:[14,14],iconAnchor:[7,7]})}).addTo(_editLayer); });
}
function finishDrawQuadra(_nomePronto){
  if(drawPts.length<3){ alert('Toque em pelo menos 3 pontos no mapa para formar a quadra.'); return; }
  if(typeof _nomePronto!=='string'){
    _formulario({titulo:'Nova quadra', ok:'Criar quadra', campos:[{id:'n', rotulo:'Nome da quadra', placeholder:'ex.: A1', obrigatorio:true}]},
      function(v){ setTimeout(function(){ finishDrawQuadra(v.n); },0); return ''; });
    return;
  }
  var nome=String(_nomePronto).trim(); if(!nome) return;
  ensureLocais();
  /* o nome deve ser \u00fanico DENTRO do local ativo \u2014 pode repetir em outro local */
  var dup=quadrasDoLocal(localAtivo).some(function(q){ return quadraNome(q).toLowerCase()===nome.toLowerCase(); });
  if(dup){ alert('J\u00e1 existe uma quadra chamada "'+nome+'" neste local.'); return; }
  var id=novoQuadraId(nome); /* id interno \u00fanico (mesmo se o nome repete em outro local) */
  QGEO[id]=drawPts.slice();
  QLOCAL[id]=localAtivo; _touchQLocal(id);
  QNOME[id]=nome; _touchQNome(id);
  if(!data[id]) data[id]={cultura:'',cultivar:'',plantio:'',area:null,estudos:[]};
  _touchQGEO(id); /* quadra nova: carimba agora -> vence aparelho zerado */
  saveQGEO(); saveQLocal(); saveQNome(); save();
  endDraw(); editId=id; render(); buildEditPanel();
  /* Quadra nova já nasce com o solo consultado: é o momento em que o polígono
     acabou de existir e ninguém precisa lembrar de pedir. Falha de rede aqui não
     atrapalha nada — a ficha mostra o estado e oferece o botão. */
  try{ if(typeof consultarSolo==='function') consultarSolo(id); }catch(e){}
  if(typeof openE==='function') openE(id);
}
var _drawGpsBusy=false, _drawGpsMsg='';
function drawDesfazerPonto(){ if(!drawMode||!drawPts.length) return; drawPts.pop(); _drawGpsMsg=''; drawDrawingPreview(); buildEditPanel(); }
function drawCantoGps(){
  if(!drawMode||_drawGpsBusy) return;
  _drawGpsBusy=true; _drawGpsMsg=''; buildEditPanel();
  gpsBest({target:5, maxWait:9000}, null, function(b,err){
    _drawGpsBusy=false;
    if(!drawMode) return;
    if(!b){ _drawGpsMsg='<span style="color:var(--ag-err,#d84b43)">'+esc(err||'Sem posição do GPS.')+'</span>'; buildEditPanel(); return; }
    var ll=[b.lat,b.lng], acc=Math.round(b.acc), ult=drawPts[drawPts.length-1];
    if(ult && measureDistance(ult,ll)<Math.max(2,acc)){
      _drawGpsMsg='Você está a '+Math.round(measureDistance(ult,ll))+' m do último canto (precisão ±'+acc+' m): ande até o próximo canto.';
      buildEditPanel(); return;
    }
    drawPts.push(ll); drawDrawingPreview();
    try{ if(drawPts.length===1) _map.setView(ll, Math.max(_map.getZoom()||17,18)); }catch(e){}
    _drawGpsMsg='Canto '+drawPts.length+' marcado · precisão ±'+acc+' m'+(acc>10?' <b style="color:var(--ag-warn,#c98a10)">— sinal fraco: espere o GPS firmar e marque de novo se puder</b>':'')+'.';
    buildEditPanel();
  });
}
function endDraw(){ _drawGpsMsg=''; _drawGpsBusy=false; drawMode=false; drawPts=[]; if(_map){ _map.off('click', onDrawClick); _map.getContainer().style.cursor=''; } }
function cancelDrawQuadra(){ endDraw(); if(_editLayer)_editLayer.clearLayers(); render(); buildEditPanel(); }
function deleteQuadra(){
  if(!editId) return;
  var id=editId, nome=quadraNome(id);
  if(_quadraTemEstudo(id) && !_papelPermite('excluir')) return;
  requireDeletePassword('Excluir a quadra "'+nome+'" e todos os dados dela.', function(){
    safetyBackup('antes de excluir quadra '+nome);
    _delQuadras[id]=_lapideQuadraTS(id);
    delete QGEO[id]; if(data[id]) delete data[id];
    ensureLocais(); delete QLOCAL[id]; if(QNOME) delete QNOME[id];
    saveDelTombs(); /* tombstone */
    _cloudAllowShrink=true; /* exclusão intencional (merge preserva o que outro aparelho adicionou) */
    saveQLocal(); saveQNome();
    saveQGEO(); save(); editId=null; render(); buildEditPanel(); updateAgendaBadge();
  });
}
function trocarTipoQuadra(tipo){
  if(!editId) return;
  if(setQuadraTipo(editId,tipo)){ render(); buildEditPanel(); }
}
function buildEditPanel(){
  /* Notas no mapa abertas por cima escondiam o painel de edição (Uso 6):
     um painel flutuante de cada vez. */
  try{ if(document.getElementById('notasMapaPanel') && window.AgNotasLocal) AgNotasLocal.fechar(); }catch(e){}
  var p=document.getElementById('edPanel');
  if(!p){ p=document.createElement('div'); p.id='edPanel'; p.className='gr-panel'; document.body.appendChild(p); }
  var html='<div class="gr-title">Editar quadras</div>';
  if(_labPick){
    html+='<div class="gr-hint">Toque no <b>mapa</b>, em cima do pr&eacute;dio do laborat&oacute;rio'+
      (_labPend?' <b>'+esc(_labPend.nome)+'</b>':'')+'. D&aacute; para arrastar o marcador depois.</div>'+
      '<div class="gr-btns"><button class="gr-cancel" onclick="labCancelar()">Cancelar</button></div>';
    p.innerHTML=html; p.style.display='block'; return;
  }
  if(drawMode){
    /* No campo sem internet o mapa fica sem imagem: tocar "no canto" vira
       chute. Parado em cada canto, o GPS marca o ponto (uso em campo, 12/2026). */
    html+='<div class="gr-hint">Toque no mapa nos <b>cantos</b> da nova quadra (m&iacute;nimo 3) <b>ou</b> v&aacute; at&eacute; cada canto e toque em <b>Marcar canto pelo GPS</b>.</div>'+
      (_drawGpsMsg?'<div class="gr-hint" id="drawGpsMsg" style="margin-top:-2px">'+_drawGpsMsg+'</div>':'')+
      '<div class="gr-btns"><button class="gr-cancel" onclick="drawCantoGps()"'+(_drawGpsBusy?' disabled':'')+'>'+(_drawGpsBusy?'Lendo GPS…':'Marcar canto pelo GPS')+'</button>'+
      (drawPts.length?'<button class="gr-cancel" onclick="drawDesfazerPonto()">&#8630; Desfazer ponto</button>':'')+'</div>'+
      '<div class="gr-btns"><button class="gr-ok" onclick="finishDrawQuadra()">Concluir ('+drawPts.length+' pts)</button><button class="gr-cancel" onclick="cancelDrawQuadra()">Cancelar</button></div>';
  } else if(editId){
    var _lab=isQuadraLab(editId);
    html+='<div class="gr-hint">Editando <b>'+esc(quadraNome(editId))+'</b>. '+
      (_lab?'Quadra de <b>laborat&oacute;rio</b>: sem pol&iacute;gono. Arraste o <b>marcador</b> para posicion&aacute;-lo. (Salva sozinho.)'
           :'Arraste os <b>pontos amarelos</b>; toque no <b>+</b> para inserir; <b>toque longo</b> (ou duplo-clique) remove. Toque em outra quadra para troc&aacute;-la. (Salva sozinho; com estudo em andamento, a mudan&ccedil;a entra na trilha do estudo.)')+'</div>'+
      '<div class="gr-tipo"><span class="gr-tipo-lbl">Tipo</span>'+
        '<button class="gr-tipo-op'+(_lab?'':' on')+'" onclick="trocarTipoQuadra(\'campo\')">'+ic('map',13)+' Campo</button>'+
        '<button class="gr-tipo-op'+(_lab?' on':'')+'" onclick="trocarTipoQuadra(\'lab\')">'+ic('ciliado',13)+' Laborat&oacute;rio</button></div>'+
      '<div class="gr-btns"><button class="gr-ok" onclick="novaQuadraTipo()">&#43; Nova</button>'+((_geoUndo[editId]||[]).length?'<button class="gr-cancel" onclick="geoDesfazer()">&#8630; Desfazer ('+_geoUndo[editId].length+')</button>':'')+'<button class="gr-reset" onclick="deleteQuadra()">Excluir</button><button class="gr-cancel" onclick="toggleQuadraEdit()">Concluir</button></div>';
  } else {
    html+='<div class="gr-hint">Toque numa <b>quadra</b> para ajustar os v&eacute;rtices ou trocar o tipo, ou crie uma <b>nova</b>. Tudo salva automaticamente.</div>'+
      '<div class="gr-btns"><button class="gr-ok" onclick="novaQuadraTipo()">&#43; Nova quadra</button><button class="gr-cancel" onclick="toggleQuadraEdit()">Concluir</button></div>';
  }
  p.innerHTML=html; p.style.display='block';
}
