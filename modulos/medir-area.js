/* AGRACTA — MAPA: MEDIR ÁREA E DISTÂNCIA
 *
 * Tirado do app.js na versão 534, sem mudar o corpo de nenhuma função.
 * Aqui moram: o painel de medição, o desenho manual (clique e toque, com
 * pegadores arrastáveis), o contorno andando com o GPS, desfazer e limpar,
 * o cálculo de área, perímetro e distância, e os formatos de hectare, metro
 * quadrado e distância (fmtHa, fmtM2, fmtDist) que outras telas também usam.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ---- Medição de área: desenho manual ou contorno andando com GPS ---- */
var _measure={open:false,mode:null,pts:[],layer:null,shapeLayer:null,handleLayer:null,gpsWatch:null,lastGps:null,lastTouchTs:0,touchBound:false,panelHot:false,touchStart:null,touchMoved:false,draggingPoint:false};
function measureCss(){ if(document.getElementById('measureCss'))return; var s=document.createElement('style'); s.id='measureCss';
  s.textContent='.measure-panel{position:fixed;left:calc(12px + env(safe-area-inset-left,0px));bottom:calc(80px + env(safe-area-inset-bottom,0px));z-index:1250;width:300px;max-width:calc(100vw - 24px);background:rgba(15,21,18,.97);border:1px solid var(--border,#26322b);border-radius:14px;box-shadow:0 18px 54px rgba(0,0,0,.52);padding:12px;color:var(--text,#e8efe9);font-family:var(--font,system-ui);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}'+
  '.measure-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}.measure-title{font-size:12px;font-weight:900;letter-spacing:1px;color:var(--accent,#37d684);text-transform:uppercase}.measure-x{background:none;border:none;color:var(--text-3,#7c8a80);font-size:20px;line-height:1;cursor:pointer;padding:0 4px}'+
  '.measure-read{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:9px}.measure-kpi{background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:10px;padding:8px;min-width:0}.measure-kpi b{display:block;font-size:18px;line-height:1.05;color:var(--text,#e8efe9);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.measure-kpi span{display:block;font-size:9px;color:var(--text-3,#7c8a80);text-transform:uppercase;letter-spacing:.4px;margin-top:3px}.measure-kpi.main{grid-column:1/3}.measure-kpi.main b{font-size:27px;color:var(--accent,#37d684)}'+
  '.measure-actions{display:grid;grid-template-columns:1fr 1fr;gap:7px}.measure-actions button{border:1px solid var(--border,#26322b);background:var(--surface-2,#0c1210);color:var(--text-2,#9fb1a5);border-radius:9px;padding:9px 8px;font-weight:800;font-size:12px;cursor:pointer}.measure-actions button.on{background:var(--accent-deep,#103225);border-color:var(--accent-d,#1f8a52);color:var(--accent,#37d684)}.measure-actions button.danger{color:#ff9a8a;border-color:#5a2a2a;background:#2a1616}'+
  '.measure-note{font-size:11px;color:var(--text-3,#7c8a80);line-height:1.35;margin-top:8px}.measure-handle{cursor:grab}.measure-dot{width:18px;height:18px;border-radius:50%;background:#37d684;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.55);cursor:grab;touch-action:none;box-sizing:border-box}.measure-dot:after{content:"";display:block;width:6px;height:6px;margin:3px auto 0;border-radius:50%;background:rgba(15,21,18,.52)}.measure-handle.leaflet-drag-target .measure-dot,.measure-dot:active{background:#ffd166;transform:scale(1.12)}'+
  '.measure-panel.drawing{width:268px;padding:9px;bottom:calc(72px + env(safe-area-inset-bottom,0px))}.measure-panel.drawing .measure-head{margin-bottom:6px}.measure-panel.drawing .measure-read{grid-template-columns:1.28fr .88fr .55fr;gap:5px;margin-bottom:7px}.measure-panel.drawing .measure-kpi{padding:6px;border-radius:8px}.measure-panel.drawing .measure-kpi.main{grid-column:auto}.measure-panel.drawing .measure-kpi b{font-size:14px}.measure-panel.drawing .measure-kpi.main b{font-size:18px}.measure-panel.drawing .measure-actions{gap:6px}.measure-panel.drawing .measure-actions button{padding:8px 6px;font-size:11px}.measure-panel.drawing .measure-note{margin-top:6px;font-size:10px}'+
  '.leaflet-container.measure-drawing-map{cursor:crosshair;touch-action:none}';
  document.head.appendChild(s); }
function measureEnsureLayer(){ if(!_map) initMap(); if(!_measure.layer) _measure.layer=LF.layerGroup().addTo(_map); return _measure.layer; }
function measureEnsureSubLayers(){
  var root=measureEnsureLayer();
  if(!_measure.shapeLayer){ _measure.shapeLayer=LF.layerGroup(); root.addLayer(_measure.shapeLayer); }
  if(!_measure.handleLayer){ _measure.handleLayer=LF.layerGroup(); root.addLayer(_measure.handleLayer); }
  return {shape:_measure.shapeLayer,handles:_measure.handleLayer};
}
function toggleMeasure(){ if(_measure.open) closeMeasure(); else openMeasure(); }
function openMeasure(){
  if(!_map) initMap();
  if(typeof scoutingModeActive!=='undefined'&&scoutingModeActive) toggleScoutingMode(false);
  measureCss(); measureEnsureLayer(); _measure.open=true;
  if(!document.getElementById('measurePanel')){ var p=document.createElement('div'); p.id='measurePanel'; p.className='measure-panel'; document.body.appendChild(p); }
  measureDraw();
}
function closeMeasure(){
  measureStopDraw(); measureStopGps(); _measure.open=false;
  var p=document.getElementById('measurePanel'); if(p)p.remove();
  render();
  if(_measure.pts.length) measureDraw();
}
function measureRenderPanel(){
  if(!_measure.open)return;
  var p=document.getElementById('measurePanel'); if(!p)return;
  var pts=_measure.pts, st=measureStats(pts), gpsOn=!!_measure.gpsWatch, drawing=_measure.mode==='draw', shownPts=pts.length;
  p.className='measure-panel'+(drawing?' drawing':'');
  var readHtml=drawing
    ? '<div class="measure-kpi main"><b>'+esc(fmtHa(st.area))+'</b><span>Área</span></div>'+
      '<div class="measure-kpi"><b>'+esc(fmtDist(st.perim))+'</b><span>Perímetro</span></div>'+
      '<div class="measure-kpi"><b>'+shownPts+'</b><span>Pontos</span></div>'
    : '<div class="measure-kpi main"><b>'+esc(fmtHa(st.area))+'</b><span>Área</span></div>'+
      '<div class="measure-kpi"><b>'+esc(fmtM2(st.area))+'</b><span>m²</span></div>'+
      '<div class="measure-kpi"><b>'+esc(fmtDist(st.perim))+'</b><span>Perímetro</span></div>'+
      '<div class="measure-kpi"><b>'+shownPts+'</b><span>Pontos</span></div>'+
      '<div class="measure-kpi"><b>'+esc(gpsOn?'gps':'pausado')+'</b><span>Modo</span></div>';
  var actions=drawing
    ? '<button class="on" onclick="measureSetMode(null)">Concluir</button>'+
      '<button onclick="measureUndo()">Desfazer</button>'+
      '<button class="'+(_haRef?'on':'')+'" onclick="measureToggleHaRef()">1 ha</button>'+
      '<button class="danger" onclick="measureClear()">Limpar</button>'
    : '<button onclick="measureSetMode(\'draw\')">Desenhar</button>'+
      '<button class="'+(gpsOn?'on':'')+'" onclick="measureGpsToggle()">GPS</button>'+
      '<button class="'+(_haRef?'on':'')+'" onclick="measureToggleHaRef()">1 ha</button>'+
      '<button onclick="measureUndo()">Desfazer</button>'+
      '<button class="danger" onclick="measureClear()">Limpar</button>';
  p.innerHTML='<div class="measure-head"><div class="measure-title">'+(drawing?'Desenho ativo':'Medição')+'</div><button class="measure-x" onclick="closeMeasure()" aria-label="Fechar a medição">×</button></div>'+
    '<div class="measure-read">'+readHtml+'</div>'+
    '<div class="measure-actions">'+actions+'</div>'+
    '<div class="measure-note">'+esc(measureNote())+'</div>';
  measureBindPanelGuard(p);
}
function measureNote(){
  if(_measure.gpsWatch&&_measure.semSinal) return 'GPS registrando o contorno · sem sinal agora — continue andando, os pontos voltam quando o sinal voltar.';
  if(_measure.gpsWatch) return 'GPS registrando o contorno'+(_measure.lastGps&&_measure.lastGps.accuracy!=null?' · ±'+Math.round(_measure.lastGps.accuracy)+'m'+(_measure.lastGps.accuracy>25?' (impreciso — aguardando melhor sinal)':''):'')+'.';
  if(_measure.mode==='draw') return 'Toque no mapa para adicionar pontos. Arraste as bolinhas para ajustar o contorno.';
  if(_haRef) return 'Referência de 1 ha ligada; arraste o centro ou gire pelo pegador.';
  return 'Escolha Desenhar ou GPS.';
}
function measureToggleHaRef(){
  openMeasure();
  toggleHaRef();
  measureRenderPanel();
}
function measureBindPanelGuard(p){
  if(!p)return;
  p.onmouseenter=function(){ _measure.panelHot=true; };
  p.onmouseleave=function(){ _measure.panelHot=false; };
  p.onmousemove=function(ev){ if(ev)ev.stopPropagation(); };
  p.onclick=function(ev){ if(ev)ev.stopPropagation(); };
  p.ontouchstart=function(ev){ _measure.panelHot=true; if(ev)ev.stopPropagation(); };
  p.ontouchmove=function(ev){ if(ev)ev.stopPropagation(); };
  p.ontouchend=function(ev){ _measure.panelHot=false; if(ev)ev.stopPropagation(); };
  p.ontouchcancel=function(ev){ _measure.panelHot=false; if(ev)ev.stopPropagation(); };
}
function measureClampPoint(cp){
  var c=_map&&_map.getContainer?_map.getContainer():null; if(!c)return cp;
  return LF.point(Math.max(8, Math.min(c.clientWidth-8, cp.x)), Math.max(8, Math.min(c.clientHeight-8, cp.y)));
}
function measureTouchContainerPoint(ev){
  if(!_map)return null;
  var c=_map.getContainer(), r=c.getBoundingClientRect();
  var t=(ev.touches&&ev.touches[0])||(ev.changedTouches&&ev.changedTouches[0]);
  if(!t)return null;
  return measureClampPoint(LF.point(t.clientX-r.left, t.clientY-r.top));
}
function measureBindTouchDraw(on){
  if(!_map)return;
  var c=_map.getContainer();
  if(on){
    c.classList.add('measure-drawing-map');
    if(_measure.touchBound)return;
    c.addEventListener('touchstart',measureOnTouchStart,{passive:false});
    c.addEventListener('touchmove',measureOnTouchMove,{passive:false});
    c.addEventListener('touchend',measureOnTouchEnd,{passive:false});
    c.addEventListener('touchcancel',measureOnTouchCancel,{passive:false});
    _measure.touchBound=true;
    return;
  }
  c.classList.remove('measure-drawing-map');
  if(!_measure.touchBound)return;
  c.removeEventListener('touchstart',measureOnTouchStart);
  c.removeEventListener('touchmove',measureOnTouchMove);
  c.removeEventListener('touchend',measureOnTouchEnd);
  c.removeEventListener('touchcancel',measureOnTouchCancel);
  _measure.touchBound=false;
}
function measureTouchOnHandle(ev){
  var t=ev&&ev.target;
  return !!(t&&t.closest&&t.closest('.measure-handle'));
}
function measureSetMode(mode){
  openMeasure();
  measureStopDraw();
  if(mode==='draw'){
    _measure.mode='draw';
    if(_map){
      _map.getContainer().style.cursor='crosshair';
      _map.on('click', measureOnClick);
      measureBindTouchDraw(true);
      try{ _map.doubleClickZoom.disable(); }catch(e){}
    }
  }else _measure.mode=null;
  render();
  measureRenderPanel();
}
function measureStopDraw(){
  if(_map){
    _map.off('click', measureOnClick);
    _map.getContainer().style.cursor='';
    measureBindTouchDraw(false);
    try{ _map.doubleClickZoom.enable(); }catch(e){}
  }
  _measure.mode=null;
  _measure.touchStart=null; _measure.touchMoved=false; _measure.panelHot=false; _measure.draggingPoint=false;
}
function measureOnClick(e){
  if(_measure.mode!=='draw')return;
  if(_measure.draggingPoint)return;
  if(Date.now()-(_measure.lastTouchTs||0)<500)return;
  if(e&&e.originalEvent&&measureTouchOnHandle(e.originalEvent))return;
  _measure.pts.push([e.latlng.lat,e.latlng.lng]);
  measureDraw();
}
function measureOnTouchStart(ev){
  if(_measure.mode!=='draw'||_measure.panelHot||measureTouchOnHandle(ev))return;
  var t=(ev.touches&&ev.touches[0])||(ev.changedTouches&&ev.changedTouches[0]);
  if(t&&measureClientInPanel(t.clientX,t.clientY)){
    _measure.panelHot=true;
    return;
  }
  var cp=measureTouchContainerPoint(ev); if(!cp)return;
  if(ev.cancelable)ev.preventDefault();
  _measure.touchStart={x:cp.x,y:cp.y};
  _measure.touchMoved=false;
}
function measureOnTouchMove(ev){
  if(_measure.mode!=='draw'||_measure.panelHot||measureTouchOnHandle(ev))return;
  var t=(ev.touches&&ev.touches[0])||(ev.changedTouches&&ev.changedTouches[0]);
  if(t&&measureClientInPanel(t.clientX,t.clientY)){
    if(ev.cancelable)ev.preventDefault();
    _measure.panelHot=true;
    return;
  }
  var cp=measureTouchContainerPoint(ev); if(!cp)return;
  if(ev.cancelable)ev.preventDefault();
  if(_measure.touchStart){
    var dx=cp.x-_measure.touchStart.x, dy=cp.y-_measure.touchStart.y;
    if(Math.sqrt(dx*dx+dy*dy)>10) _measure.touchMoved=true;
  }
}
function measureOnTouchEnd(ev){
  if(_measure.mode!=='draw')return;
  if(measureTouchOnHandle(ev)){ _measure.touchStart=null; return; }
  if(ev.cancelable)ev.preventDefault();
  if(_measure.touchStart&&!_measure.touchMoved){
    var cp=measureTouchContainerPoint(ev); if(!cp) cp=LF.point(_measure.touchStart.x,_measure.touchStart.y);
    var ll=_map.containerPointToLatLng(cp);
    _measure.pts.push([ll.lat,ll.lng]);
    _measure.lastTouchTs=Date.now();
    measureDraw();
  }
  _measure.touchStart=null;
  _measure.touchMoved=false;
}
function measureOnTouchCancel(ev){
  if(ev&&ev.cancelable)ev.preventDefault();
  _measure.touchStart=null;
  _measure.touchMoved=false;
}
function measureClientInPanel(x,y,margin){
  var p=document.getElementById('measurePanel'); if(!p)return false;
  var r=p.getBoundingClientRect(), m=margin||0;
  return x>=r.left-m&&x<=r.right+m&&y>=r.top-m&&y<=r.bottom+m;
}
function measureGpsToggle(){
  openMeasure();
  if(_measure.gpsWatch){ measureStopGps(); measureRenderPanel(); return; }
  if(!navigator.geolocation){ alert('GPS não disponível neste navegador.'); return; }
  measureStopDraw(); _measure.mode=null; _measure.lastGps=null;
  _measure.gpsWatch=navigator.geolocation.watchPosition(function(pos){
    _measure.lastGps=pos.coords; _measure.semSinal=false;
    var a=(pos.coords.accuracy==null?9999:pos.coords.accuracy);
    if(a>25){ measureRenderPanel(); return; } /* leitura imprecisa (±>25m): não cria ponto */
    var ll=[pos.coords.latitude,pos.coords.longitude], last=_measure.pts[_measure.pts.length-1];
    if(!last || measureDistance(last,ll)>=2){
      _measure.pts.push(ll); measureDraw();
      if(_measure.pts.length===1) try{ _map.setView(ll, Math.max(_map.getZoom()||16,17)); }catch(e){}
    }
  }, function(err){
    /* Só a permissão negada encerra. Prazo esgotado ou sinal fraco são passageiros
       (celular no bolso, copa de árvore): o contorno continua e o painel avisa. */
    if(err&&err.code===1){ alert('Não foi possível acompanhar o GPS.\n'+_gpsErroTexto(err)); measureStopGps(); measureRenderPanel(); return; }
    _measure.semSinal=true; measureRenderPanel();
  },
  {enableHighAccuracy:true, timeout:15000, maximumAge:0});
  measureRenderPanel();
}
function measureStopGps(){
  if(_measure.gpsWatch){ try{ navigator.geolocation.clearWatch(_measure.gpsWatch); }catch(e){} _measure.gpsWatch=null; }
}
function measureUndo(){ if(_measure.pts.length)_measure.pts.pop(); measureDraw(); }
function measureClear(){ _measure.pts=[]; _measure.touchStart=null; _measure.touchMoved=false; _measure.lastGps=null; if(_measure.shapeLayer)_measure.shapeLayer.clearLayers(); if(_measure.handleLayer)_measure.handleLayer.clearLayers(); measureRenderPanel(); }
function measureDrawShape(){
  var layers=measureEnsureSubLayers(), ll=_measure.pts.map(function(p){return [p[0],p[1]];});
  layers.shape.clearLayers();
  if(ll.length>1) LF.polyline(ll,{color:'#37d684',weight:3,opacity:.95}).addTo(layers.shape);
  if(ll.length>2) LF.polygon(ll,{color:'#37d684',weight:2,fillColor:'#37d684',fillOpacity:.18}).addTo(layers.shape);
}
function measureDraw(){
  var layers=measureEnsureSubLayers();
  layers.handles.clearLayers();
  measureDrawShape();
  _measure.pts.forEach(function(p,i){
    var m=LF.marker(p,{draggable:!!_measure.open,zIndexOffset:1300,icon:LF.divIcon({className:'measure-handle',html:'<div class="measure-dot"></div>',iconSize:[18,18],iconAnchor:[9,9]})}).addTo(layers.handles);
    m.on('dragstart',function(){ _measure.draggingPoint=true; });
    m.on('drag',function(){ var ll=m.getLatLng(); _measure.pts[i]=[ll.lat,ll.lng]; measureDrawShape(); measureRenderPanel(); });
    m.on('dragend',function(){ _measure.draggingPoint=false; measureDraw(); });
    m.on('click',function(ev){ if(ev&&ev.originalEvent) LF.DomEvent.stopPropagation(ev.originalEvent); });
  });
  measureRenderPanel();
}
function measureDistance(a,b){
  var R=6371000, la1=a[0]*Math.PI/180, la2=b[0]*Math.PI/180, dlat=la2-la1, dlng=(b[1]-a[1])*Math.PI/180;
  var h=Math.sin(dlat/2)*Math.sin(dlat/2)+Math.cos(la1)*Math.cos(la2)*Math.sin(dlng/2)*Math.sin(dlng/2);
  return 2*R*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
}
function measureStats(pts){
  pts=pts||[]; var per=0, area=0, i;
  for(i=1;i<pts.length;i++) per+=measureDistance(pts[i-1],pts[i]);
  if(pts.length>2) per+=measureDistance(pts[pts.length-1],pts[0]);
  if(pts.length>2){
    var lat0=pts.reduce(function(s,p){return s+p[0];},0)/pts.length, m=grMeters(lat0), xy=pts.map(function(p){return {x:p[1]*m.mlng,y:p[0]*m.mlat};}), sum=0;
    for(i=0;i<xy.length;i++){ var j=(i+1)%xy.length; sum+=xy[i].x*xy[j].y-xy[j].x*xy[i].y; }
    area=Math.abs(sum/2);
  }
  return {area:area,perim:per};
}
function fmtHa(m2){ return (m2/10000).toLocaleString('pt-BR',{maximumFractionDigits:m2<10000?4:2})+' ha'; }
function fmtM2(m2){ return Math.round(m2).toLocaleString('pt-BR'); }
function fmtDist(m){ return m>=1000?(m/1000).toLocaleString('pt-BR',{maximumFractionDigits:2})+' km':Math.round(m).toLocaleString('pt-BR')+' m'; }
