/* AGRACTA — DESENHO DO MAPA
 *
 * Tirado do app.js na versão 539, sem mudar o corpo de nenhuma função.
 * Aqui moram: redesenhar a tela logo depois de gravar, o pino da quadra de
 * laboratório (marcador em vez de polígono, arrastável na edição), o
 * desempate dos rótulos das quadras de laboratório, o desenho das quadras
 * no mapa (render) e a legenda, que saiu da tela mas ainda é chamada.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho nem a nuvem.
 */
/* Redesenha a tela logo depois de gravar, sem reler a nuvem (o save chama). O
   nome vem da leitura por linhas do Supabase, que saiu; a função ficou. */
function _rrRenderSoon(){ clearTimeout(window._rrRenderT); window._rrRenderT=setTimeout(function(){ try{ render(); if(typeof updateAgendaBadge==='function')updateAgendaBadge(); if(typeof updateTodayBadge==='function')updateTodayBadge(); }catch(e){} }, 120); }

/* Quadra de laboratório no mapa: marcador em vez de polígono. Sem geometria
   não há área nem NDVI, mas o toque é o mesmo (showD) e em modo de edição o
   marcador é arrastável para posicionar o prédio do laboratório. */
function renderQuadraLab(id){
  var ll=quadraPonto(id); if(!ll) return;
  var isEd=(editMode && id===editId);
  /* O NÚMERO AO LADO DO PINO É TRABALHO, NÃO HISTÓRICO. Ele somava TODOS os
     estudos da quadra, e o laboratório com seis ensaios encerrados continuava
     dizendo "6" no mapa depois de finalizados todos — o mesmo defeito que a
     quadra de campo já não tem (o badge dela lê estudosAtivos). Quem olha o
     mapa pergunta o que está rodando; o que acabou fica na ficha, atrás do
     botão de finalizados. Sem nada rodando o pino não mostra número nenhum. */
  var n=(typeof estudosAtivos==='function')?estudosAtivos(id).length:((data[id]&&data[id].estudos)||[]).length;
  /* PINO DO LABORATÓRIO: círculo verde com o ícone em branco e borda clara
     (escolha "A · Círculo colorido"). O contorno solto sumia sobre o satélite.
     Laboratório é um só: mesma cor e mesmo desenho para todos. */
  var _c=labTipoCor(quadraLabCorTipo(id));
  var m=LF.marker(ll,{
    draggable:!!editMode, zIndexOffset:900,
    icon:LF.divIcon({className:'lab-pin'+(isEd?' on':''),
      html:'<div class="lab-pin-b" style="background:'+_c+'">'+ic(labTipoIcone(quadraLabCorTipo(id)),16)+'</div>'+
           '<div class="lab-pin-t"><span>'+esc(quadraNome(id))+'</span>'+(n?' <b style="background:'+_c+'">'+n+'</b>':'')+'</div>',
      iconSize:[0,0], iconAnchor:[14,14]})
  }).addTo(_qLayer);
  m.on('click',function(){
    if(scoutingModeActive) return;
    if(_measure&&_measure.mode==='draw') return;
    if(editMode) selectQuadra(id); else showD(id);
  });
  m.on('dragend',function(e){
    var p=e.target.getLatLng();
    if(!data[id]) return;
    data[id].ponto=[p.lat,p.lng]; data[id]._ts=_agoraTS(data[id]._ts); _touchQGEO(id); saveQGEO(); save();
  });
}
/* RÓTULOS DOS LABORATÓRIOS SEM SE COBRIR. Dois laboratórios próximos punham o
   pino de um em cima do nome do outro ("Lab. Nema" sob o pino de
   "Laboratório de Bioensaios"). Depois de desenhar e a cada zoom: o nome fica
   à direita; se bate noutro pino ou nome, vai para a esquerda; se ali também
   bate, some neste zoom (o toque no pino continua abrindo o laboratório, e
   aproximando o nome volta). Quem tem mais estudos ativos escolhe primeiro. */
function _labRotulosDesempatar(){
  try{
    var pins=[].slice.call(document.querySelectorAll('.leaflet-marker-pane .lab-pin'));
    var quadras=[].slice.call(document.querySelectorAll('.leaflet-marker-pane .q-label'));
    quadras.forEach(function(q){ q.classList.remove('q-coberta','q-acima'); });
    if(!pins.length) return;
    pins.forEach(function(p){ p.classList.remove('lab-pin-esq','lab-pin-oculto'); });
    var R=function(e){ var r=e.getBoundingClientRect(); return {l:r.left-2,t:r.top-2,r:r.right+2,b:r.bottom+2}; };
    var bate=function(a,b){ return a.l<b.r && b.l<a.r && a.t<b.b && b.t<a.b; };
    var bolas=pins.map(function(p){ var b=p.querySelector('.lab-pin-b'); return b?R(b):null; });
    var peso=function(p){ var n=p.querySelector('.lab-pin-t b'); return n?(parseInt(n.textContent,10)||0):0; };
    var ordem=pins.map(function(p,i){ return i; }).sort(function(i,j){ return peso(pins[j])-peso(pins[i]) || i-j; });
    var mapa=pins[0].closest&&pins[0].closest('.leaflet-container'), M=mapa?mapa.getBoundingClientRect():null;
    if(M) M=M.width?{l:M.left,r:M.right}:null;
    var feitos=[];
    ordem.forEach(function(i){
      var p=pins[i], t=p.querySelector('.lab-pin-t'); if(!t) return;
      var livre=function(){ var r=R(t);
        for(var k=0;k<bolas.length;k++){ if(k!==i && bolas[k] && bate(r,bolas[k])) return false; }
        for(var k2=0;k2<feitos.length;k2++){ if(bate(r,feitos[k2])) return false; }
        return r; };
      var r=livre();
      if(!r){ p.classList.add('lab-pin-esq'); r=livre(); }
      if(!r){ p.classList.remove('lab-pin-esq'); p.classList.add('lab-pin-oculto'); return; }
      /* Nome cortado na borda direita do mapa: passa para a esquerda se ali
         couber inteiro. */
      if(M && r.r>M.r && bolas[i] && bolas[i].r<=M.r && !p.classList.contains('lab-pin-esq')){
        p.classList.add('lab-pin-esq'); var e=livre();
        if(e && e.l>=M.l) r=e; else p.classList.remove('lab-pin-esq');
      }
      feitos.push(r);
    });
    /* Laboratório dentro de uma quadra de campo: o nome da quadra saía por
       baixo do pino. Sem estudo na quadra fica só o nome do laboratório; com
       estudo, o nome da quadra sobe e os dois aparecem. */
    quadras.forEach(function(q){
      var c=q.querySelector('.q-lblbox'); if(!c) return;
      var r=R(c); if(r.r-r.l<=4) return;
      if(!bolas.concat(feitos).some(function(o){ return o && bate(r,o); })) return;
      q.classList.add(q.querySelector('.q-badge')?'q-acima':'q-coberta');
    });
  }catch(e){}
}

/* RÓTULO DENTRO DA QUADRA. Só o nome, sem caixa. O espaço é medido na linha
   do rótulo, de borda a borda do polígono, para nunca passar dela. Com folga
   (mapa perto) entra a linha de estádio e DAP; sem espaço para o nome fica a
   sigla ("V1") com ou sem o número de estudos, depois o nome cortado, depois só
   o número. Atraso nunca some: sem espaço para o número fica o ponto vermelho. */
var _qRotulos=[], _qRotCanvas=null;
function _qTextoLarg(s,px,peso){
  try{
    if(!_qRotCanvas) _qRotCanvas=document.createElement('canvas').getContext('2d');
    _qRotCanvas.font=peso+' '+px+'px '+(getComputedStyle(document.body).fontFamily||'sans-serif');
    var w=_qRotCanvas.measureText(s).width; if(w>0) return w;
  }catch(e){}
  return String(s).length*px*0.58;
}
/* vão livre centrado em c, na altura de uma linha de texto (h px) */
function _qVao(pts,c,h){
  var esq=Infinity,dir=Infinity;
  [-h/2,0,h/2].forEach(function(d){
    var y=c.y+d, e=Infinity, r=Infinity;
    for(var i=0,j=pts.length-1;i<pts.length;j=i++){
      var a=pts[i], b=pts[j]; if((a.y>y)===(b.y>y)) continue;
      var x=a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y);
      if(x<=c.x) e=Math.min(e,c.x-x); else r=Math.min(r,x-c.x);
    }
    esq=Math.min(esq,isFinite(e)?e:0); dir=Math.min(dir,isFinite(r)?r:0);
  });
  return 2*Math.min(esq,dir);
}
/* w: larguras em px do nome, da sigla (0 = não tem), da 2ª linha e do número */
function _qRotuloModo(vao,alt,w){
  var livre=vao-10, n=w.num?w.num+5:0;
  if(alt>=18){
    if(w.l2 && alt>=84 && livre>=1.6*Math.max(w.nome+n,w.l2)) return 'q-perto';
    if(w.nome+n<=livre) return 'q-nome';
    if(w.sigla && w.sigla+n<=livre) return 'q-sigla';
    if(w.sigla && w.sigla+(w.al?11:0)<=livre) return 'q-inicial';
    if(livre>=34+n) return 'q-corta';
  }
  if(w.num && livre>=w.num && alt>=w.num) return 'q-num';
  return w.al && vao>=12 && alt>=12 ? 'q-ponto' : 'q-nada';
}
function _qRotulosAjustar(){
  if(!_map||!_map.latLngToContainerPoint) return;
  _qRotulos.forEach(function(r){
    var el=r.m&&r.m.getElement&&r.m.getElement(); if(!el||!el.classList) return;
    var p=r.pts.map(function(q){ return _map.latLngToContainerPoint(q); }), ys=p.map(function(q){ return q.y; });
    var vao=_qVao(p,_map.latLngToContainerPoint(r.m.getLatLng()),16);
    var modo=_qRotuloModo(vao,Math.max.apply(null,ys)-Math.min.apply(null,ys),r.w);
    ['q-perto','q-nome','q-sigla','q-inicial','q-corta','q-num','q-ponto','q-nada'].forEach(function(k){ el.classList.toggle(k,k===modo); });
    el.style.setProperty('--q-max',Math.max(0,Math.floor(vao-10))+'px');
  });
}
/* "V1 Drone" → "V1". Só quando o começo tem número e não se repete no local. */
function _qSigla(nome,nomes){
  var s=String(nome).trim().split(/\s+/)[0]||'';
  if(!/\d/.test(s) || s===String(nome).trim()) return '';
  return nomes.filter(function(n){ return (String(n).trim().split(/\s+/)[0]||'')===s; }).length===1 ? s : '';
}
function render(){
  initMap();
  if(!_qLayer) return;
  _qLayer.clearLayers();
  _mascaraPolys=[];   /* a camada foi limpa: as referências de antes são lixo */
  _mascaraPrazoCache=null;   /* prazos relidos a cada desenho (o dia vira, a nota entra) */
  ensureQGEO(); ensureLocais();
  if(!QGEO) return;
  _editPoly=null; _qRotulos=[];
  var ids=quadrasAtivas(), _estados={}, _nomes=ids.map(function(q){ return quadraNome(q); });
  for(var k=0;k<ids.length;k++){
    var id=ids[k], latlngs=QGEO[id], d=data[id]||{}, dap=cDAP(d.plantio), st=estadioQuadra(id), ac=gC(d.cultura);
    if(isQuadraLab(id)){ renderQuadraLab(id); continue; } /* lab: marcador, não polígono */
    if(!latlngs || latlngs.length<3) continue;
    var dapStr=dap===null||dap<0?"":dap+" DAP";
    var hasAlert=quadraHasAlert(id);
    var isEd=(editMode && id===editId);

    /* Ordem de quem manda na cor: NDVI primeiro, sempre. Ali a cor É uma
       medida do satélite, e sobrepor estado de lançamento a ela seria trocar
       um dado por um andamento. Sem NDVI, manda a máscara de estado; sem o
       motor da máscara, a cor da cultura, como era. */
    var _zona=(ndviZonas && ndviMeans && ndviMeans[id]!=null), _mask=_zona?null:_mascaraEstilo(id,isEd);
    var _zc=_zona?_ndviColor(ndviMeans[id]):(_mask?_mask.cor:ac);
    /* Base sem o fator: o fator entra em _mascaraFill, um lugar só, de onde o
       controle e o realce do ponteiro leem o mesmo número. */
    var _zfoBase=_zona?0.62:(_mask?_mask.preenchimento:(isEd?0.18:0.26));
    var _borda=isEd?(_mask?_mask.cor:'#ffce00'):_zc;
    var poly=LF.polygon(latlngs,{className:'q-poly',color:_borda,weight:3,opacity:0.95,fillColor:_zc,fillOpacity:_zfoBase,interactive:(!drawMode && !ndviProbe && !scoutingModeActive && !(_measure&&_measure.mode==='draw') && !window._agDesenhoLivre)});
    /* O NDVI fica de fora do controle: ali a cor É medida do satélite, e ele
       já tem a opacidade dele no painel de índices. O que o controle mexe é a
       tinta que o app põe por cima do satélite. */
    poly._mfBase=_zfoBase; poly._mfMask=!_zona;
    poly.setStyle({fillOpacity:_mascaraFill(poly)});
    if(!_zona) _mascaraPolys.push(poly);
    (function(qid,zona){
      if(!drawMode){
        poly.on('click',function(ev){ if(typeof _labPick!=='undefined'&&_labPick&&ev&&ev.latlng){ labCliqueMapa(ev); return; } if(scoutingModeActive) return; /* modo observação: o toque é da NOTA, não abre a quadra */ if(_measure&&_measure.mode==='draw') return; /* marcando parcelas livres / medindo: o toque é do desenho */ if(window._agDesenhoLivre) return; if(editMode) selectQuadra(qid); else showD(qid); });
        /* O realce do ponteiro soma ao que já está pintado. Fixo em 0.38 ele
           CLAREAVA uma máscara de estado (0.50) em vez de destacá-la. */
        if(!editMode){ poly.on('mouseover',function(){this.setStyle({fillOpacity:zona?0.8:Math.min(0.82,_mascaraFill(this)+0.22),weight:4});}); poly.on('mouseout',function(){this.setStyle({fillOpacity:_mascaraFill(this),weight:3});}); }
      }
    })(id,_zona);
    poly.addTo(_qLayer);
    if(isEd) _editPoly=poly;

    var nEst=estudosAtivos(id).length, inner='';
    var _ncult=getCulturas(d).length, _nome=quadraNome(id);
    var _sig=_qSigla(_nome,_nomes), _mais=_ncult>=2?'<span class="q-multi">+'+(_ncult-1)+'</span>':'', _num=(nEst>0||hasAlert)?String(nEst||'!'):'';
    inner+='<div class="q-id"><span class="q-n">'+esc(_nome)+_mais+'</span>'+(_sig?'<span class="q-s">'+esc(_sig)+'</span>':'')+
      (_num?'<span class="q-badge'+(hasAlert?' al':'')+'">'+_num+'</span>':'')+'</div>';
    /* Segunda linha: estádio (a cor dele no quadradinho) e dias após o plantio.
       Sem data de plantio não há o que dizer, e a linha não aparece. */
    var _l2=dap===null?'':(dap<0?'Plantio em '+Math.abs(dap)+' d':(/^\d/.test(st.s)?'BBCH ':'')+esc(st.s)+' · '+dapStr);
    if(_l2) inner+='<div class="q-l2"><span class="q-dot" style="background:'+st.c+'"></span>'+_l2+'</div>';
    if(ndviMeans && ndviMeans[id]!=null) inner+='<div class="q-ndvi">'+ndviMeans[id].toFixed(2)+'</div>';
    var icon=LF.divIcon({className:'q-label',html:'<div class="q-lblbox">'+inner+'</div>',iconSize:[0,0],iconAnchor:[0,0]});
    var _rot=LF.marker(polyCentroid(latlngs),{icon:icon,interactive:false,keyboard:false}).addTo(_qLayer);
    _qRotulos.push({m:_rot, pts:latlngs, w:{ nome:_qTextoLarg(_nome+(_mais?' +9':''),13,600), sigla:_sig?_qTextoLarg(_sig,13,600):0,
      l2:_l2?_qTextoLarg(_l2,12,600)+13:0, num:_num?Math.max(16,_qTextoLarg(_num,11,700)+8):0, al:!!hasAlert }});
    if(_mask) for(var _e in MascaraCore.CORES) if(MascaraCore.CORES[_e]===_mask) _estados[_e]=(_estados[_e]||0)+1;
  }
  if(editMode) drawVertexHandles();
  if(typeof renderNotas==='function') renderNotas();
  try{ renderCroquis(); }catch(e){}
  _qRotulosAjustar();
  if(typeof agMapaLegenda==='function') agMapaLegenda(_estados);
  setTimeout(_labRotulosDesempatar,0);
  if(_map && !_map.__labRotulos){ _map.__labRotulos=true; _map.on('zoomend', function(){ _qRotulosAjustar(); setTimeout(_labRotulosDesempatar,0); });
    _map.on('moveend', function(){ setTimeout(_labRotulosDesempatar,0); });
    var _giro=0; _map.on('rotate', function(){ if(_giro) return; _giro=requestAnimationFrame(function(){ _giro=0; _qRotulosAjustar(); }); }); }
}

/* ============ LEGEND: removida da UI. Os nomes ficam porque ainda são chamados ao desenhar o mapa. ============ */
function renderLeg(){}
