/* AGRACTA — MAPA: A BASE (SATÉLITE, GEORREFERÊNCIA, CONTROLES E GEOMETRIA)
 *
 * Tirado do app.js na versão 535, sem mudar o corpo de nenhuma função.
 * Aqui moram: a georreferência da imagem antiga (homografia e conversão de
 * pixel para lat/lng), o mapa de satélite (initMap), a régua de 1 hectare,
 * o giro do mapa, o agrupador que esconde zoom, camadas e giro atrás de um
 * botão, o botão de menu, e a geometria das quadras em lat/lng (carregar,
 * salvar, carimbos e a mescla que faz a edição mais nova vencer).
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ============ RENDER MAP ============ */
/* ===== Mapa real (sat\u00e9lite Esri) + georrefer\u00eancia ===== */
var IMG_W=1280, IMG_H=889;
var GEOREF_KEY="iracema-georef-v1";
/* Reserva neutra para uma instalação ainda sem Local. A posição operacional vem
   apenas do workspace autenticado ou do cofre do aparelho. */
var ESTACAO_CENTER=[-14.235,-51.9253], ESTACAO_ZOOM=4;
var SAT_MAX_ZOOM=21; /* Google chega a ~z21; Esri estica além de z19. */
var _map=null, _qLayer=null, _notesLayer=null, _baseSat=null, _geo=null;

/* ----- Homografia (4 cantos): mapeia pixel(x,y) -> [lat,lng] de forma projetiva ----- */
function _adj(m){ return [ m[4]*m[8]-m[5]*m[7], m[2]*m[7]-m[1]*m[8], m[1]*m[5]-m[2]*m[4],
  m[5]*m[6]-m[3]*m[8], m[0]*m[8]-m[2]*m[6], m[2]*m[3]-m[0]*m[5],
  m[3]*m[7]-m[4]*m[6], m[1]*m[6]-m[0]*m[7], m[0]*m[4]-m[1]*m[3] ]; }
function _mmm(a,b){ var r=[],i,j,k; for(i=0;i<3;i++)for(j=0;j<3;j++){var s=0;for(k=0;k<3;k++)s+=a[i*3+k]*b[k*3+j];r[i*3+j]=s;} return r; }
function _mv(m,v){ return [ m[0]*v[0]+m[1]*v[1]+m[2]*v[2], m[3]*v[0]+m[4]*v[1]+m[5]*v[2], m[6]*v[0]+m[7]*v[1]+m[8]*v[2] ]; }
function _basis(p){ var m=[p[0][0],p[1][0],p[2][0], p[0][1],p[1][1],p[2][1], 1,1,1];
  var v=_mv(_adj(m),[p[3][0],p[3][1],1]); return _mmm(m,[v[0],0,0, 0,v[1],0, 0,0,v[2]]); }
function _homography(src,dst){ return _mmm(_basis(dst), _adj(_basis(src))); }
/* c4 = [NO,NE,SE,SO] cada [lat,lng]; constroi H que leva pixel->(lng,lat) */
function buildH(c4){
  var src=[[0,0],[IMG_W,0],[IMG_W,IMG_H],[0,IMG_H]];
  var dst=[[c4[0][1],c4[0][0]],[c4[1][1],c4[1][0]],[c4[2][1],c4[2][0]],[c4[3][1],c4[3][0]]];
  return _homography(src,dst);
}
function loadGeoref(){
  try{
    var s=localStorage.getItem(GEOREF_KEY);
    var g = s ? JSON.parse(s) : (window.DEFAULT_GEOREF ? JSON.parse(JSON.stringify(window.DEFAULT_GEOREF)) : null);
    if(!g) return null;
    if(g.tl && !g.corners){ var br=[g.tr[0]+g.bl[0]-g.tl[0], g.tr[1]+g.bl[1]-g.tl[1]]; g={corners:[g.tl,g.tr,br,g.bl]}; } /* afim antigo (3 cantos) -> 4 cantos */
    if(g.corners && !g.H){ g.H=buildH(g.corners); }
    return g.H?g:null;
  }catch(e){ return null; }
}
function saveGeoref(g){ try{ localStorage.setItem(GEOREF_KEY, JSON.stringify(g)); }catch(e){} if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }
function pxToLL(x,y){ var H=_geo.H, w=H[6]*x+H[7]*y+H[8];
  return [ (H[3]*x+H[4]*y+H[5])/w, (H[0]*x+H[1]*y+H[2])/w ]; }
function geoBounds(g){ return LF.latLngBounds(g.corners); }
function polyCentroid(lls){ var sx=0,sy=0,n=lls.length; for(var i=0;i<n;i++){sy+=lls[i][0];sx+=lls[i][1];} return [sy/n, sx/n]; }

function initMap(){
  if(_map) return;
  _map = LF.map('map', { center:ESTACAO_CENTER, zoom:ESTACAO_ZOOM, zoomControl:true, maxZoom:SAT_MAX_ZOOM, rotate:true, touchRotate:true, rotateControl:false, bearing:0,
    zoomSnap:0, zoomDelta:0.4, wheelDebounceTime:18, wheelPxPerZoomLevel:110, zoomAnimation:true });
  var _gsub=['mt0','mt1','mt2','mt3'];
  var _bases={
    'Sat\u00e9lite (Google)': LF.tileLayer('https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', { subdomains:_gsub, maxZoom:SAT_MAX_ZOOM, maxNativeZoom:20, attribution:'\u00a9 Google' }),
    'H\u00edbrido (Google)':  LF.tileLayer('https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', { subdomains:_gsub, maxZoom:SAT_MAX_ZOOM, maxNativeZoom:20, attribution:'\u00a9 Google' }),
    'Sat\u00e9lite (Esri)':   LF.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom:SAT_MAX_ZOOM, maxNativeZoom:19, attribution:'\u00a9 Esri, Maxar' })
  };
  /* Abre sempre no Google híbrido: imagem aérea + nomes de ruas e lugares.
     As outras camadas continuam disponíveis no seletor do mapa. */
  _baseSat=_bases['H\u00edbrido (Google)']; _baseSat.addTo(_map);
  try{ LF.control.layers(_bases, null, { position:'topleft', collapsed:true }).addTo(_map); }catch(e){}
  _map.on('dragstart',function(){_mapInitialLocalPending=false;});
  _map.getContainer().addEventListener('wheel',function(){_mapInitialLocalPending=false;},{passive:true});
  _qLayer = LF.layerGroup().addTo(_map);
  _notesLayer = LF.layerGroup().addTo(_map);
  _map.attributionControl.setPrefix('');
  try{ LF.control.scale({ metric:true, imperial:false, maxWidth:150, position:'bottomleft' }).addTo(_map); }catch(e){}
  addRotateControl();
  addMenuControl();
  addMapCtlToggle();
  try{ addCroquiControl(); }catch(e){}
  setTimeout(function(){ try{ _map.invalidateSize(); }catch(e){} }, 200);
  window.addEventListener('resize', function(){ try{ _map.invalidateSize(); }catch(e){} });
  _geo = loadGeoref();
  _map.on('zoomend', function(){ if(_map.getZoom()>SAT_MAX_ZOOM) _map.setZoom(SAT_MAX_ZOOM); });
  if(_geo){ _map.fitBounds(geoBounds(_geo)); }
}

/* ---- R\u00e9gua de escala: refer\u00eancia de 1 hectare (quadrado 100\u00d7100 m) ---- */
/* R\u00e9gua de 1 ha (100\u00d7100 m) \u2014 m\u00f3vel (pegador central) e rotacion\u00e1vel (pegador amarelo) */
var _haRef=null, _haState=null, _haHandles=null;
function haCorners(){ var g=_haState, ca=Math.cos(g.ang), sa=Math.sin(g.ang), m=grMeters(g.clat);
  function pt(sx,sy){ var east=sx*50*ca+sy*50*(-sa), north=sx*50*sa+sy*50*ca; return [g.clat+north/m.mlat, g.clng+east/m.mlng]; }
  return [pt(-1,1),pt(1,1),pt(1,-1),pt(-1,-1)]; }
function haRotPos(){ var g=_haState, m=grMeters(g.clat), east=1.5*50*(-Math.sin(g.ang)), north=1.5*50*Math.cos(g.ang);
  return [g.clat+north/m.mlat, g.clng+east/m.mlng]; }
function haUpdate(){ if(_haRef) _haRef.setLatLngs(haCorners()); if(_haHandles){ _haHandles[0].setLatLng([_haState.clat,_haState.clng]); _haHandles[1].setLatLng(haRotPos()); } }
function haRemove(){ if(_haRef){ _map.removeLayer(_haRef); _haRef=null; } if(_haHandles){ _haHandles.forEach(function(h){ try{_map.removeLayer(h);}catch(e){} }); _haHandles=null; } _haState=null; }
function haCss(){ if(document.getElementById('haCtlCss'))return; var s=document.createElement('style'); s.id='haCtlCss';
  s.textContent='.ha-ctl button{font:700 11px/1 system-ui,sans-serif;background:rgba(22,24,22,.9);color:#e9e9e9;border:1px solid #3a3a3a;border-radius:5px;padding:5px 8px;cursor:pointer}.ha-ctl button.on{background:#e9e9e9;color:#161816}.ha-tip{background:rgba(20,22,20,.85);color:#fff;border:none;font:600 10px/1 system-ui,sans-serif;box-shadow:none}.ha-tip:before{display:none}.leaflet-control-scale-line{background:rgba(22,24,22,.7);color:#e9e9e9;border-color:#888;border-top:none}';
  document.head.appendChild(s);
}
function toggleHaRef(){
  if(!_map) return;
  haCss();
  var b=document.getElementById('haRefBtn');
  if(_haRef){ haRemove(); if(b)b.classList.remove('on'); return; }
  var c=_map.getCenter(); _haState={clat:c.lat, clng:c.lng, ang:0};
  _haRef=LF.polygon(haCorners(),{color:'#fff',weight:1.5,dashArray:'5,4',fill:false,interactive:false}).addTo(_map);
  _haRef.bindTooltip('1 ha (100\u00d7100 m)',{permanent:true,direction:'center',className:'ha-tip'}).openTooltip();
  var mv=LF.marker([_haState.clat,_haState.clng],{draggable:true,zIndexOffset:1000,
    icon:LF.divIcon({className:'gr-handle',html:'<div class="gr-h gr-move">&#10010;</div>',iconSize:[32,32],iconAnchor:[16,16]})}).addTo(_map);
  mv.on('drag',function(){ var p=mv.getLatLng(); _haState.clat=p.lat; _haState.clng=p.lng; haUpdate(); });
  var rot=LF.marker(haRotPos(),{draggable:true,zIndexOffset:1000,
    icon:LF.divIcon({className:'gr-handle',html:'<div class="gr-h gr-rot">&#8635;</div>',iconSize:[28,28],iconAnchor:[14,14]})}).addTo(_map);
  rot.on('drag',function(){ var p=rot.getLatLng(), m=grMeters(_haState.clat);
    var east=(p.lng-_haState.clng)*m.mlng, north=(p.lat-_haState.clat)*m.mlat;
    _haState.ang=Math.atan2(-east, north); haUpdate(); });
  _haHandles=[mv,rot];
  if(b)b.classList.add('on');
}
/* ---- Medição de área: desenho manual ou contorno andando com GPS ----
   Mora em modulos/medir-area.js. */
/* ---- Controle de rota\u00e7\u00e3o do mapa (gira mantendo as quadras corretas) ---- */
function addRotateControl(){
  if(!_map || _map.__rotCtl || typeof _map.setBearing!=='function') return; _map.__rotCtl=true;
  if(!document.getElementById('rotCtlCss')){ var s=document.createElement('style'); s.id='rotCtlCss';
    s.textContent='.rot-ctl{display:flex;flex-direction:column;gap:5px}.rot-ctl button{width:36px;height:36px;border:1px solid var(--border,#26322b);border-radius:10px;background:rgba(15,21,18,.92);color:#cfe0d4;font-size:17px;font-weight:700;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.4);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);line-height:1}.rot-ctl button:hover{background:rgba(28,38,32,.96);color:var(--accent,#37d684)}.rot-ctl .rot-n{font-size:12px;letter-spacing:.5px}';
    document.head.appendChild(s); }
  var C=LF.control({position:'topleft'});
  C.onAdd=function(){
    var d=LF.DomUtil.create('div','rot-ctl');
    d.innerHTML='<button class="rot-l" title="Girar \u00e0 esquerda">\u27f2</button><button class="rot-n" title="Apontar para o Norte (0\u00b0)">N</button><button class="rot-r" title="Girar \u00e0 direita">\u27f3</button>';
    LF.DomEvent.disableClickPropagation(d); LF.DomEvent.disableScrollPropagation(d);
    d.querySelector('.rot-l').onclick=function(){ _map.setBearing((_map.getBearing()||0)+1); };
    d.querySelector('.rot-n').onclick=function(){ _map.setBearing(0); };
    d.querySelector('.rot-r').onclick=function(){ _map.setBearing((_map.getBearing()||0)-1); };
    return d;
  };
  C.addTo(_map);
}
/* ---- Agrupador: zoom/camadas/girar somem atr\u00e1s de UM bot\u00e3o (mapa limpo) ---- */
function addMapCtlToggle(){
  if(!_map || _map.__ctlToggle) return; _map.__ctlToggle=true;
  if(!document.getElementById('mapCtlCss')){ var s=document.createElement('style'); s.id='mapCtlCss';
    /* !important é intencional: o tema pode estilizar .leaflet-bar, mas não
       pode arrancar zoom/camadas/giro de dentro deste agrupador. */
    s.textContent='.leaflet-top.leaflet-left .leaflet-control{display:none!important}.leaflet-top.leaflet-left .leaflet-control.mapctl-toggle{display:block!important}body.mapctl-open .leaflet-top.leaflet-left .leaflet-control{display:block!important}body.mapctl-open .leaflet-top.leaflet-left .rot-ctl{display:flex!important}';
    document.head.appendChild(s); }
  var C=LF.control({position:'topleft'});
  C.onAdd=function(){
    var d=LF.DomUtil.create('div','rot-ctl mapctl-toggle');
    var gear=ic('gear',20), fechar='<svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
    d.innerHTML='<button id="mapCtlBtn" title="Controles do mapa (zoom, camadas, girar)" aria-expanded="false" aria-label="Controles do mapa">'+gear+'</button>';
    LF.DomEvent.disableClickPropagation(d); LF.DomEvent.disableScrollPropagation(d);
    d.querySelector('button').onclick=function(){
      var open=!document.body.classList.contains('mapctl-open');
      document.body.classList.toggle('mapctl-open', open);
      this.innerHTML=open?fechar:gear;
      this.setAttribute('aria-expanded', open?'true':'false');
    };
    return d;
  };
  C.addTo(_map);
  /* o agrupador fica no TOPO da pilha da esquerda */
  try{ var corner=_map._controlCorners['topleft'], el=C.getContainer(); corner.insertBefore(el, corner.firstChild); }catch(e){}
}
/* ---- Bot\u00e3o \u2630 Menu no canto superior direito do mapa ---- */
function addMenuControl(){
  if(!_map || _map.__menuCtl) return; _map.__menuCtl=true;
  var C=LF.control({position:'topright'});
  C.onAdd=function(){
    var d=LF.DomUtil.create('div','rot-ctl menu-ctl');
    d.innerHTML='<button id="menuBtn" title="Menu \u2014 ferramentas e instalar o app">\u2630</button>';
    LF.DomEvent.disableClickPropagation(d); LF.DomEvent.disableScrollPropagation(d);
    d.querySelector('button').onclick=toggleMainMenu;
    return d;
  };
  C.addTo(_map);
}

/* Metros por grau de latitude e de longitude numa latitude (aproximação local). */
function grMeters(lat){ return { mlat:110540, mlng:111320*Math.cos(lat*Math.PI/180) }; }

/* ===== Geometria das quadras em lat/lng (editavel) + EDITOR ===== */
var QGEO_KEY="iracema-qgeo-v1", QGEO=null;
function loadQGEO(){ try{ var s=localStorage.getItem(QGEO_KEY); return s?JSON.parse(s):null; }catch(e){ return null; } }
function saveQGEO(){ try{ localStorage.setItem(QGEO_KEY, JSON.stringify(QGEO)); }catch(e){ window._agractaLocalAtrasado=true; } if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }
/* CARIMBO DE TEMPO por quadra (e do georef): no merge, "vale o mais recente". Carimba SÓ em edição real
   (desenhar / mover vértice / alinhar) — NUNCA ao carregar o padrão nem ao aplicar a nuvem — pra um aparelho
   zerado nunca "ganhar". Empate (ex.: dados antigos sem carimbo) => a NUVEM vence (não perde o mapa que já existe). */
var QGEO_TS_KEY="iracema-qgeots-v1", QGEO_TS=null, GEOREF_TS_KEY="iracema-georefts-v1", GEOREF_TS=null;
function loadQGEOTS(){ try{ var s=localStorage.getItem(QGEO_TS_KEY); return s?JSON.parse(s):null; }catch(e){ return null; } }
function saveQGEOTS(){ try{ localStorage.setItem(QGEO_TS_KEY, JSON.stringify(QGEO_TS||{})); }catch(e){} }
function _touchQGEO(qid){ if(!qid) return; if(!QGEO_TS||typeof QGEO_TS!=='object') QGEO_TS={}; QGEO_TS[qid]=_agoraTS(QGEO_TS[qid]); saveQGEOTS(); }
function loadGeorefTS(){ try{ var n=parseInt(localStorage.getItem(GEOREF_TS_KEY),10); return isNaN(n)?0:n; }catch(e){ return 0; } }
function saveGeorefTS(){ try{ localStorage.setItem(GEOREF_TS_KEY, String(GEOREF_TS||0)); }catch(e){} }
function _touchGeoref(){ GEOREF_TS=Date.now(); saveGeorefTS(); }
function _mergeQGEO(lq,cq,lts,cts,del){
  lq=lq||{};cq=cq||{};lts=lts||{};cts=cts||{};del=del||{};
  var ids={},k; for(k in lq)ids[k]=1; for(k in cq)ids[k]=1;
  var g={},t={};
  Object.keys(ids).forEach(function(id){
    var hasL=(id in lq), hasC=(id in cq), lt=lts[id]||0, ct=cts[id]||0;
    if(del[id] && Math.max(lt,ct) <= del[id]) return; /* lápide só apaga o que existia ANTES da exclusão; quadra recriada DEPOIS sobrevive */
    var useLocal = (hasL&&hasC) ? (lt>ct) : hasL; /* ambos têm: ESTRITAMENTE mais novo vence; empate => nuvem */
    g[id] = useLocal ? lq[id] : cq[id];
    t[id] = Math.max(lt,ct);
  });
  return {geo:g, ts:t};
}
/* Merge genérico de mapa {id:valor} com carimbos {id:ts}: a edição mais NOVA vence por id;
   empate/sem carimbo => nuvem (aparelho parado não atropela renomeações/movimentações dos outros). */
function _mergeMapTS(lm,cm,lts,cts){
  lm=lm||{};cm=cm||{};lts=lts||{};cts=cts||{};
  var ids={},k; for(k in lm)ids[k]=1; for(k in cm)ids[k]=1;
  var m={},t={};
  Object.keys(ids).forEach(function(id){
    var hasL=(id in lm), hasC=(id in cm), lt=lts[id]||0, ct=cts[id]||0;
    var useLocal=(hasL&&hasC)?(lt>ct):hasL;
    m[id]=useLocal?lm[id]:cm[id];
    var mx=Math.max(lt,ct); if(mx)t[id]=mx;
  });
  return {map:m, ts:t};
}
function buildQGEOfromP(){ QGEO={}; Object.keys(P).forEach(function(id){ QGEO[id]=P[id].map(function(v){ return pxToLL(v[0],v[1]); }); }); }
function ensureQGEO(){
  if(QGEO_TS==null) QGEO_TS=loadQGEOTS()||{};
  if(GEOREF_TS==null) GEOREF_TS=loadGeorefTS();
  if(!QGEO){
    var q=loadQGEO();
    if(q) QGEO=q;
    else if(window.DEFAULT_QGEO){ QGEO=JSON.parse(JSON.stringify(window.DEFAULT_QGEO)); saveQGEO(); }
    else if(_geo){ buildQGEOfromP(); saveQGEO(); }
  }
  if(QGEO){ Object.keys(QGEO).forEach(function(id){ if(!data[id]) data[id]={cultura:'',cultivar:'',plantio:'',area:null,estudos:[]}; }); }
  return !!QGEO;
}
