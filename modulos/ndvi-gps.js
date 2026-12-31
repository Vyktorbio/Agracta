/* AGRACTA — NDVI, GPS E NAVEGAÇÃO ATÉ A QUADRA
 *
 * Tirado do app.js na versão 498, sem mudar o corpo de nenhuma função.
 * Aqui mora o que vem do satélite e do GPS: o endereço do proxy (NDVI_PROXY,
 * e SOLO_PROXY que o copia), o pedido com o login (proxyFetch), a camada de
 * NDVI/NDRE/GNDVI no mapa com as médias e o ranking por quadra, a sonda de
 * um ponto, a série histórica da quadra, o GPS de precisão, a localização ao
 * abrir e a navegação com bússola até uma quadra.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e variáveis com
 * valor fixo; olha o endereço da página (localhost ou não) para escolher o
 * proxy, como antes, e não lê o aparelho.
 */

/* ===== NDVI / NDRE / GNDVI (Sentinel-2 via proxy local) ===== */
var NDVI_PROXY=(location.hostname==='localhost'||location.hostname==='127.0.0.1')?'http://localhost:8799':'https://ndvi-iracemapolis.onrender.com';
var SOLO_PROXY=NDVI_PROXY;              /* mesmo proxy do NDVI/clima, como CLIMA_PROXY; o resto do solo está em modulos/solo.js */
/* O proxy (NDVI, clima, solo) só atende membro ativo do Agracta: cada pedido leva o
   token de login do Firebase e o servidor confere — antes, qualquer pessoa com o
   endereço gastava a cota do Sentinel e as chaves da Ecowitt. Sem login (sessão
   local), o pedido sai sem token e o proxy decide. Se o token venceu no caminho
   (401), renova uma vez e repete. /health e a legenda do solo são abertos. */
function proxyFetch(url,opts){
  function token(forcar){
    try{ if(typeof window.agractaTokenLogin==='function') return Promise.resolve(window.agractaTokenLogin(!!forcar)).catch(function(){ return null; }); }catch(e){}
    return Promise.resolve(null);
  }
  function pedir(tk){
    var o={},k,h={},hs=(opts&&opts.headers)||{};
    for(k in (opts||{})) o[k]=opts[k];
    if(tk){ for(k in hs) h[k]=hs[k]; h.Authorization='Bearer '+tk; o.headers=h; }
    return fetch(url,o);
  }
  return token(false).then(function(tk){
    return pedir(tk).then(function(r){
      if(!r||r.status!==401||!tk) return r;
      return token(true).then(function(novo){ return (novo&&novo!==tk)?pedir(novo):r; });
    });
  });
}
var ndviIndex=null, ndviDate=null, ndviOverlay=null, ndviOpacity=0.78, ndviClip=true, ndviMeans=null, ndviZonas=false;
var _ndviAutoLatest=false,_ndviDatesSeq=0,_ndviImageSeq=0;
function _lerpColor(a,b,t){ function h(s,i){return parseInt(s.substr(i,2),16);} function c(x){x=Math.max(0,Math.min(255,Math.round(x)));return (x<16?'0':'')+x.toString(16);} return '#'+c(h(a,1)+(h(b,1)-h(a,1))*t)+c(h(a,3)+(h(b,3)-h(a,3))*t)+c(h(a,5)+(h(b,5)-h(a,5))*t); }
function _ndviColor(v){ if(v==null||isNaN(v)) return '#9e9e9e'; var s=[[0.15,'#d73027'],[0.3,'#fc8d59'],[0.45,'#fee08b'],[0.6,'#d9ef8b'],[0.75,'#91cf60'],[0.85,'#1a9850']]; if(v<=s[0][0])return s[0][1]; if(v>=s[s.length-1][0])return s[s.length-1][1]; for(var i=1;i<s.length;i++){ if(v<=s[i][0]) return _lerpColor(s[i-1][1],s[i][1],(v-s[i-1][0])/(s[i][0]-s[i-1][0])); } return s[s.length-1][1]; }
function ndviToggleZonas(){
  /* antes só recusava quando faltava a média; agora ela é calculada na hora — era isso que
     fazia o botão "colorir quadras por valor" parecer morto depois de carregar o índice */
  if(!ndviZonas && !ndviMeans){
    if(!ndviIndex||!ndviDate){ if(typeof _stxToast==='function')_stxToast('Carregue um índice (NDVI/NDRE…) primeiro'); return; }
    computeQuadraMeans(function(ok,msg){
      if(!ok){ if(typeof _stxToast==='function')_stxToast('Não deu para colorir: '+msg); return; }
      ndviZonas=true;
      if(ndviOverlay){ try{ ndviOverlay.setOpacity(0.12); }catch(e){} }
      render();
      if(document.getElementById('ndviPanel')&&document.getElementById('ndviPanel').style.display==='block') buildNdviPanel();
    });
    return;
  }
  ndviZonas=!ndviZonas; if(ndviOverlay){ try{ ndviOverlay.setOpacity(ndviZonas?0.12:ndviOpacity); }catch(e){} } render(); if(document.getElementById('ndviPanel')&&document.getElementById('ndviPanel').style.display==='block') buildNdviPanel(); }
/* NDVI usa sempre a área visível do mapa; o checkbox "Apenas quadras" liga/desliga o recorte. */
var _ndviMoveT=null;
function pointInRing(x,y,ring){ var inside=false,i,j;
  for(i=0,j=ring.length-1;i<ring.length;j=i++){ var xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];
    if(((yi>y)!=(yj>y)) && (x < (xj-xi)*(y-yi)/(yj-yi)+xi)) inside=!inside; } return inside; }
/* Largura ideal (px) p/ amostrar o bbox perto do nativo do Sentinel-2 (~10 m), com leve
   superamostragem p/ suavizar; teto = máx da Process API (2500). Evita subamostrar áreas grandes. */
function ndviPx(bb){
  try{
    var w=bb[0], s=bb[1], e=bb[2], n=bb[3], midLat=(s+n)/2;
    var mWidth=Math.abs(e-w)*111320*Math.cos(midLat*Math.PI/180);
    var px=Math.round(mWidth/10*1.6);
    return Math.max(1024, Math.min(2500, px||1024));
  }catch(_e){ return 1024; }
}
/* Média do índice por quadra — é o que alimenta o zonamento ("colorir quadras por valor")
   e o ranking. TODO caminho de erro aqui era silencioso (catch vazio, blob nulo), então o
   botão de zonamento simplesmente não fazia nada e o usuário não tinha como saber por quê. */
function computeQuadraMeans(cb){
  var panel=document.getElementById('ndviPanel'), seq=_ndviImageSeq, ix=ndviIndex, dataCena=ndviDate;
  function atual(){ return panel && panel.style.display==='block' && seq===_ndviImageSeq && ndviIndex===ix && ndviDate===dataCena; }
  if(!atual()) return;
  function falhou(msg){ if(!atual()) return; try{ ndviStatus(msg,'err'); }catch(e){} if(cb) cb(false,msg); }
  if(!ndviIndex||!ndviDate){ falhou('Carregue um índice (NDVI/NDRE…) antes de medir as quadras.'); return; }
  if(!quadrasAtivas().length){ falhou('Nenhuma quadra visível para medir.'); return; }
  var bb=ndviBBoxMedida();
  if(_bboxDegenerada(bb)){ falhou('Não foi possível definir a área das quadras para medir (mapa sem dimensão ou quadras sem contorno).'); return; }
  try{ ndviStatus('Medindo as quadras…','wait'); }catch(e){}
  var w=bb[0], s=bb[1], e=bb[2], n=bb[3];
  proxyFetch(NDVI_PROXY+'/index?index='+ndviIndex+'&date='+ndviDate+'&bbox='+bb.join(',')+'&width='+ndviPx(bb)+'&raw=1')
   .then(function(r){ if(!r.ok) return r.json().catch(function(){ return {}; }).then(function(j){ throw new Error((j&&j.error)||('o servidor NDVI respondeu '+r.status)); }); return r.blob(); })
   .then(function(blob){ if(!blob) throw new Error('resposta vazia do servidor NDVI');
     if(!atual()) return;
     var bu=URL.createObjectURL(blob), img=new Image();
     img.onerror=function(){ try{ URL.revokeObjectURL(bu); }catch(er){} falhou('Não foi possível ler a imagem bruta do índice.'); };
     img.onload=function(){
       if(!atual()){ URL.revokeObjectURL(bu); return; }
       try{
         var iw=img.naturalWidth, ih=img.naturalHeight;
         var cv=document.createElement('canvas'); cv.width=iw; cv.height=ih;
         var ctx=cv.getContext('2d'); ctx.drawImage(img,0,0);
         var data=ctx.getImageData(0,0,iw,ih).data, means={};
         quadrasAtivas().forEach(function(id){
           var pp=QGEO[id]; if(!pp||pp.length<3) return;
           var ring=pp.map(function(p){ return [ (p[1]-w)/(e-w)*iw, (n-p[0])/(n-s)*ih ]; });
           var minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9;
           ring.forEach(function(q){ minx=Math.min(minx,q[0]); maxx=Math.max(maxx,q[0]); miny=Math.min(miny,q[1]); maxy=Math.max(maxy,q[1]); });
           minx=Math.max(0,Math.floor(minx)); maxx=Math.min(iw-1,Math.ceil(maxx));
           miny=Math.max(0,Math.floor(miny)); maxy=Math.min(ih-1,Math.ceil(maxy));
           var sum=0,cnt=0;
           for(var y=miny;y<=maxy;y++){ for(var x=minx;x<=maxx;x++){
             if(!pointInRing(x+0.5,y+0.5,ring)) continue;
             var o=(y*iw+x)*4; if(data[o+3]<128) continue;
             sum+=data[o]; cnt++; } }
           if(cnt>0) means[id]=(sum/cnt/255)*2-1;
         });
         if(!Object.keys(means).length){ URL.revokeObjectURL(bu); falhou('Não foi possível medir nenhuma quadra nessa imagem (sem pixel válido — nuvem ou recorte fora da área?).'); return; }
         ndviMeans=means; renderNdviRank(); render();
         try{ ndviStatus(ndviIndex+' • '+ndviDate+' • '+Object.keys(means).length+' '+_nP(Object.keys(means).length,'quadra medida','quadras medidas'),'ok'); }catch(e){}
         URL.revokeObjectURL(bu);
         if(cb) cb(true,'');
         return;
       }catch(err){ URL.revokeObjectURL(bu); falhou('Falhei ao medir as quadras: '+(err&&err.message||err)); return; }
     };
     img.src=bu;
   }).catch(function(err){ falhou('Não foi possível medir as quadras: '+(err&&err.message||err)); });
}
function renderNdviRank(){
  var el=document.getElementById('ndviRank'); if(!el) return;
  if(!ndviMeans){ el.innerHTML=''; return; }
  var arr=Object.keys(ndviMeans).map(function(id){return {id:id,v:ndviMeans[id]};}).sort(function(a,b){return b.v-a.v;});
  el.innerHTML='<div class="ndvi-rank-title">RANKING '+(ndviIndex||'')+' &middot; '+(ndviDate||'')+'</div>'+
    arr.map(function(o){ return '<div class="ndvi-rank-row" onclick="if(typeof showD===\'function\')showD(\''+_jsArg(o.id)+'\')"><span>'+esc(quadraNome(o.id))+'</span><b>'+o.v.toFixed(2)+'</b></div>'; }).join('');
}
function ndviSetClip(v){ ndviClip=!!v; ndviLoadImage(); }
/* Ao mover/zoom o mapa com um índice ativo, recarrega a camada para a nova área (debounce) */
function ndviOnMove(){ var p=document.getElementById('ndviPanel'); if(!(p && p.style.display==='block' && ndviIndex && ndviDate)) return; clearTimeout(_ndviMoveT); _ndviMoveT=setTimeout(function(){ ndviLoadImage(); }, 700); }
function stationBBox(){
  ensureQGEO(); var a=99,b=999,c=-99,d=-999;
  quadrasAtivas().forEach(function(id){ QGEO[id].forEach(function(p){ if(p[0]<a)a=p[0]; if(p[0]>c)c=p[0]; if(p[1]<b)b=p[1]; if(p[1]>d)d=p[1]; }); });
  var ml=(c-a)*0.06, mg=(d-b)*0.06;
  return [b-mg, a-ml, d+mg, c+ml]; /* w,s,e,n */
}
/* BBox usado pelo NDVI: 'quadras' = Plantec; 'view' = o que está visível no mapa (qualquer lugar, via GPS) */
function ndviBBox(){
  /* Cobre o que está VISÍVEL no mapa (como funcionava antes). Pra pegar quadras de borda, é só
     dar um zoom-out até elas aparecerem e recarregar o NDVI. (Cobrir tudo derrubava a qualidade.) */
  if(_map){
    var b=_map.getBounds(), w=b.getWest(), s=b.getSouth(), e=b.getEast(), n=b.getNorth();
    var cx=(w+e)/2, cy=(s+n)/2, maxSpan=0.25;
    if(e-w>maxSpan){ w=cx-maxSpan/2; e=cx+maxSpan/2; }
    if(n-s>maxSpan){ s=cy-maxSpan/2; n=cy+maxSpan/2; }
    return [w,s,e,n];
  }
  return stationBBox();
}
/* Para MEDIR as quadras a caixa tem que cobrir as quadras — não o pedaço visível do mapa.
   Com a bbox do viewport, quadra fora da tela caía fora da imagem, o anel de pixels dava
   vazio e ela ficava sem média (o zonamento não pintava). E se o mapa ainda não tem tamanho
   a bbox do viewport degenera num ponto (oeste=leste), o que fazia a conta dividir por zero
   e devolver NaN em silêncio. Medido: com a caixa das quadras, as 34 saem medidas. */
function ndviBBoxMedida(){
  try{ ensureQGEO(); }catch(e){}
  var w=1e9,s=1e9,e=-1e9,n=-1e9,achou=false;
  quadrasAtivas().forEach(function(id){
    var pp=(typeof QGEO!=='undefined')?QGEO[id]:null; if(!pp||pp.length<3) return;
    pp.forEach(function(pt){ achou=true; if(pt[1]<w)w=pt[1]; if(pt[1]>e)e=pt[1]; if(pt[0]<s)s=pt[0]; if(pt[0]>n)n=pt[0]; });
  });
  if(!achou) return ndviBBox();
  var mw=(e-w)*0.02||0.0005, mh=(n-s)*0.02||0.0005;   /* folga p/ não cortar a borda da quadra */
  w-=mw; e+=mw; s-=mh; n+=mh;
  var cx=(w+e)/2, cy=(s+n)/2, maxSpan=0.25;            /* mesmo teto do ndviBBox */
  if(e-w>maxSpan){ w=cx-maxSpan/2; e=cx+maxSpan/2; }
  if(n-s>maxSpan){ s=cy-maxSpan/2; n=cy+maxSpan/2; }
  return [w,s,e,n];
}
function _bboxDegenerada(bb){ return !bb || !(bb[2]-bb[0]>1e-9) || !(bb[3]-bb[1]>1e-9); }
function ndviStatus(msg, kind){ var el=document.getElementById('ndviStatus'); if(el){ el.textContent=msg||''; el.style.color=kind==='err'?'#ff8a80':(kind==='ok'?'#9ac49a':'#9ab39a'); } }
var ndviProbe=false, _gpsMarker=null, _gpsCircle=null, _gpsAutoStarted=false;
function quadraAt(lat,lng){ ensureQGEO(); var f=null;
  quadrasAtivas().forEach(function(id){ var pp=QGEO[id]; if(!pp||pp.length<3)return;
    var ring=pp.map(function(p){return [p[1],p[0]];}); if(pointInRing(lng,lat,ring)) f=id; }); return f; }
function ndviToggleProbe(){
  ndviProbe=!ndviProbe;
  if(_map){ _map.getContainer().style.cursor=ndviProbe?'crosshair':'';
    if(ndviProbe) _map.on('click',onProbeClick); else _map.off('click',onProbeClick); }
  buildNdviPanel(); render();
}
function onProbeClick(e){
  if(!ndviProbe) return;
  if(!ndviDate){ ndviStatus('Escolha uma data primeiro.','err'); return; }
  var lat=e.latlng.lat, lng=e.latlng.lng, q=quadraAt(lat,lng);
  var pop=LF.popup({className:'ndvi-pop',maxWidth:230}).setLatLng(e.latlng).setContent('<div class="ndvi-pop-b">Consultando…</div>').openOn(_map);
  proxyFetch(NDVI_PROXY+'/point?lat='+lat+'&lng='+lng+'&date='+ndviDate)
   .then(function(r){return r.json();}).then(function(d){
     if(d.error){ pop.setContent('<div class="ndvi-pop-b">Erro: '+esc(d.error)+'</div>'); return; }
     function row(l,v){ return '<div class="ndvi-pop-row"><span>'+esc(l)+'</span><b>'+(typeof v==='number'&&isFinite(v)?(v>0?'+':'')+v.toFixed(2):'—')+'</b></div>'; }
     var qRot=q?(typeof quadraNome==='function'?quadraNome(q):((typeof QNOME!=='undefined'&&QNOME&&QNOME[q])||q)):'';
     pop.setContent('<div class="ndvi-pop-b"><div class="ndvi-pop-t">'+(q?('Quadra '+esc(qRot)):'fora das quadras')+' &middot; '+esc(d.date||ndviDate)+'</div>'+row('NDVI',d.ndvi)+row('NDRE',d.ndre)+row('GNDVI',d.gndvi)+row('NDMI',d.ndmi)+'</div>');
   }).catch(function(){ pop.setContent('<div class="ndvi-pop-b">Proxy desligado? Rode python3 ndvi-proxy.py</div>'); });
}
/* GPS de PRECISÃO: coleta vários sinais por alguns segundos e fica com o de MENOR erro
   (ignora leituras grosseiras > maxAcc; para cedo quando atinge 'target'). onUpd = cada melhora; onEnd = melhor (ou null). */
/* Por que o GPS "dava erro" mesmo com o aparelho localizando:

   1. LEITURA IMPRECISA ERA JOGADA FORA. `if(a>maxAcc) return;` descartava toda
      leitura acima de 80 m. Dentro do laboratório, sob copa fechada ou com o
      céu encoberto, TODAS as leituras vêm assim — e a função terminava com
      best=null, ou seja, "sem sinal", com o GPS funcionando o tempo todo.
      Agora a leitura ruim é GUARDADA (a precisão vai junto, no campo acc, e é
      ela que o auditor lê); maxAcc só decide se vale a pena continuar tentando.

   2. ERRO PASSAGEIRO MATAVA A TENTATIVA. O watchPosition dispara erro
      transitório (kCLErrorLocationUnknown no iPhone) e logo depois entrega uma
      posição boa. O código encerrava no primeiro erro. Agora só encerra na hora
      se for PERMISSÃO NEGADA (code 1) — o resto espera o cronômetro.

   3. A MENSAGEM NÃO DIZIA A CAUSA. "sem sinal" servia para permissão negada,
      para página sem HTTPS e para demora. São três consertos diferentes. */
function gpsBest(opts, onUpd, onEnd){
  opts=opts||{};
  var target=opts.target||10, maxWait=opts.maxWait||9000, maxAcc=opts.maxAcc||80;
  if(!navigator.geolocation){ if(onEnd)onEnd(null,'Este navegador não oferece GPS.'); return; }
  if(location.protocol==='file:'){ if(onEnd)onEnd(null,'Abrindo o arquivo direto (file://) o navegador bloqueia o GPS. Use o app instalado ou o endereço https.'); return; }
  var best=null, watch=null, timer=null, done=false, ultimoErro=null;
  function finish(reason){
    if(done)return; done=true;
    try{navigator.geolocation.clearWatch(watch);}catch(e){}
    clearTimeout(timer);
    if(onEnd)onEnd(best, best?null:(reason||ultimoErro||'sem posição a tempo'));
  }
  try{
    watch=navigator.geolocation.watchPosition(function(p){
      var a=(p.coords.accuracy==null?9999:p.coords.accuracy);
      /* guarda SEMPRE a melhor leitura, mesmo imprecisa — melhor um carimbo de
         ±150 m com a imprecisão declarada do que carimbo nenhum */
      if(!best || a<best.acc){ best={lat:p.coords.latitude,lng:p.coords.longitude,acc:a,ts:Date.now()}; if(onUpd)onUpd(best); }
      if(best.acc<=target) finish();               /* já está bom: para agora */
    }, function(err){
      var c=err&&err.code;
      if(c===1){ finish('Permissão de localização negada. Libere o acesso ao GPS para este site nos ajustes do aparelho.'); return; }
      ultimoErro = (c===2) ? 'O aparelho não conseguiu se localizar (sinal fraco). Tente a céu aberto.'
                 : (c===3) ? 'O GPS demorou mais que o esperado.'
                 : (err&&err.message)||null;
      /* erro passageiro: não encerra — a próxima leitura costuma vir boa */
    }, {enableHighAccuracy:true, timeout:maxWait, maximumAge:0});
  }catch(e){ finish('Falha ao iniciar o GPS: '+(e&&e.message||e)); return; }
  timer=setTimeout(function(){ finish(); }, maxWait+500);
  /* Sinal ruim mas existente: em vez de devolver nada, devolve o que tem.
     maxAcc deixa de ser filtro de descarte e vira só o alvo de qualidade. */
  void maxAcc;
}
/* Localização automática ao abrir: depois que o Local ativo serve como reserva,
   o GPS assume o centro do mapa. É uma navegação silenciosa: não deixa marcador
   nem círculo de precisão permanente sobre as quadras. A permissão é decisão do
   aparelho; se estiver negada ou sem sinal, o app continua no Local sem alerta. */
function autoLocateOnOpen(){
  if(_gpsAutoStarted||!navigator.geolocation) return;
  _gpsAutoStarted=true;
  setTimeout(function(){ try{ locateMe({automatic:true}); }catch(e){} },350);
}
function locateMe(opts){
  opts=opts||{};
  var automatic=!!opts.automatic;
  if(!navigator.geolocation){ if(!automatic) alert('GPS não disponível neste navegador.'); return; }
  if(!_map) initMap();
  /* A abertura automática só centraliza. O toque deliberado no botão GPS
     também mostra a bolinha azul de "você está aqui". */
  if(_gpsMarker){ try{ _map.removeLayer(_gpsMarker); }catch(e){} _gpsMarker=null; }
  if(_gpsCircle){ try{ _map.removeLayer(_gpsCircle); }catch(e){} _gpsCircle=null; }
  document.body.classList.toggle('gps-manual-visible',!automatic);
  var centered=false;
  function center(b, fim){
    _mapInitialLocalPending=false;
    var ll=[b.lat,b.lng];
    /* A primeira leitura abre logo no lugar; a leitura final reposiciona uma
       única vez caso o aparelho tenha refinado bastante a coordenada. */
    if(!centered || fim){ centered=true; try{ _map.setView(ll, Math.max(_map.getZoom()||16,17)); }catch(e){} }
    if(!automatic){
      if(_gpsMarker){try{_map.removeLayer(_gpsMarker);}catch(e2){}}
      _gpsMarker=LF.marker(ll,{icon:LF.divIcon({className:'gps-dot',html:'<div></div>',iconSize:[20,20],iconAnchor:[10,10]}),zIndexOffset:1400}).addTo(_map);
    }
    if(fim && !automatic && typeof _stxToast==='function') _stxToast('Mapa centralizado no seu GPS · precisão ±'+Math.round(b.acc)+' m');
    if(fim && ndviIndex && ndviDate){ setTimeout(function(){ try{ ndviLoadImage(); }catch(e){} }, 400); }
  }
  gpsBest({target:8, maxWait:9000, maxAcc:80}, function(b){ center(b,false); }, function(b,err){
    /* a mensagem agora vem pronta do gpsBest, dizendo a causa real */
    if(!b){ if(!automatic){document.body.classList.remove('gps-manual-visible');alert('GPS indisponível.\n\n'+(err||'Sem posição disponível.'));} return; }
    center(b,true);
  });
}
/* ===================== NAVEGAÇÃO GPS ATÉ UM PONTO (quadra / estudo / pin) ===================== */
var _navWatch=null,_navTarget=null,_navLine=null,_navTgtMarker=null,_navHeading=null,_navLabel='',_navOrient=null,_navCentered=false;
function _bearing(a,b){ var p1=a[0]*Math.PI/180,p2=b[0]*Math.PI/180,dl=(b[1]-a[1])*Math.PI/180; var y=Math.sin(dl)*Math.cos(p2),x=Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl); return (Math.atan2(y,x)*180/Math.PI+360)%360; }
function _cardinal(b){ return ['Norte','Nordeste','Leste','Sudeste','Sul','Sudoeste','Oeste','Noroeste'][Math.round((((b%360)+360)%360)/45)%8]; }
function _navCss(){ if(document.getElementById('navCss'))return; var s=document.createElement('style'); s.id='navCss';
  s.textContent='.nav-hud{position:fixed;top:46px;left:50%;transform:translateX(-50%);z-index:1600;background:rgba(12,18,15,.94);color:#eafaea;border:1px solid #2a4a2a;border-radius:14px;padding:10px 12px;box-shadow:0 8px 30px rgba(0,0,0,.5);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);width:min(92vw,360px);font-family:-apple-system,system-ui,sans-serif}'+
  '.nav-row{display:flex;align-items:center;gap:12px}'+
  '.nav-arrow{font-size:30px;line-height:1;color:var(--skin-royal);transition:transform .25s ease;flex:none;width:34px;text-align:center}'+
  '.nav-info{flex:1;min-width:0}.nav-dist{font-size:26px;font-weight:900;line-height:1;color:#eafaea}'+
  '.nav-dir{font-size:12px;color:#bfe6cd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
  '.nav-stop{flex:none;background:#3a1414;color:#ffb3a8;border:1px solid #7a2b22;border-radius:9px;padding:8px 12px;font-weight:800;cursor:pointer}'+
  '.nav-sub{font-size:11px;color:var(--text-2);margin-top:6px;text-align:center}'+
  '.nav-target .nav-tg{width:20px;height:20px;border-radius:50%;background:rgba(55,214,132,.3);border:3px solid #37d684;box-shadow:0 0 0 2px rgba(0,0,0,.35)}';
  document.head.appendChild(s); }
function navStartQuadra(id){ var c=(typeof quadraCenter==='function')?quadraCenter(id):null; if(!c){ alert('Esta quadra não tem geometria no mapa.'); return; } navStart(c[0],c[1],'Quadra '+quadraNome(id)); }
function navStart(lat,lng,label){
  if(!navigator.geolocation){ alert('GPS não disponível neste navegador.'); return; }
  if(!_map) initMap();
  navStop();
  document.body.classList.add('nav-gps-active');
  _navTarget=[lat,lng]; _navLabel=label||'destino'; _navCentered=false;
  try{ if(typeof closeDetail==='function') closeDetail(); }catch(e){}
  /* Editor de aplicação/avaliação aberto fecha pelo caminho de sempre: só
     tirar a classe deixava _avEditing ligado (a nuvem ficava estacionada) e a
     edição fora da trilha (revisão 20/12). */
  try{ var _ee=document.getElementById('eeOvl'); if(_ee&&_ee.classList.contains('open')&&typeof closeEventEdit==='function') closeEventEdit(); }catch(e){}
  ['sdOvl','dOvl','eeOvl'].forEach(function(o){ var el=document.getElementById(o); if(el) el.classList.remove('open'); });
  _navCss();
  _navTgtMarker=LF.marker(_navTarget,{icon:LF.divIcon({className:'nav-target',html:'<div class="nav-tg"></div>',iconSize:[26,26],iconAnchor:[13,13]}),zIndexOffset:1500}).addTo(_map);
  _navHud(); _navInitHeading();
  try{ _navWatch=navigator.geolocation.watchPosition(_navOnPos, function(err){ var s=document.getElementById('navSub'); if(s) s.textContent=_gpsErroTexto(err); }, {enableHighAccuracy:true,maximumAge:1000,timeout:20000}); }catch(e){}
}
function _navHud(){ var h=document.getElementById('navHud'); if(!h){ h=document.createElement('div'); h.id='navHud'; h.className='nav-hud'; document.body.appendChild(h); }
  h.innerHTML='<div class="nav-row"><div class="nav-arrow" id="navArrow">&#9650;</div><div class="nav-info"><div class="nav-dist" id="navDist">— m</div><div class="nav-dir" id="navDir">'+esc(_navLabel)+'</div></div><button class="nav-stop" onclick="navStop()">Parar</button></div><div class="nav-sub" id="navSub">obtendo GPS…</div>'; }
function _navOnPos(p){
  if(!_navTarget) return;
  var me=[p.coords.latitude,p.coords.longitude], acc=(p.coords.accuracy!=null?p.coords.accuracy:null);
  if(_gpsMarker) _map.removeLayer(_gpsMarker);
  _gpsMarker=LF.marker(me,{icon:LF.divIcon({className:'gps-dot',html:'<div></div>',iconSize:[20,20],iconAnchor:[10,10]}),zIndexOffset:1400}).addTo(_map);
  if(_navLine) _map.removeLayer(_navLine);
  _navLine=LF.polyline([me,_navTarget],{color:'#37d684',weight:4,opacity:.9,dashArray:'2 9'}).addTo(_map);
  var dist=measureDistance(me,_navTarget), brg=_bearing(me,_navTarget);
  if(!_navCentered){ _navCentered=true; try{ _map.fitBounds(LF.latLngBounds([me,_navTarget]).pad(0.35)); }catch(e){} }
  var dEl=document.getElementById('navDist'),dirEl=document.getElementById('navDir'),arEl=document.getElementById('navArrow'),sub=document.getElementById('navSub');
  if(dEl){ dEl.textContent=(dist<1000?Math.round(dist)+' m':(dist/1000).toFixed(2)+' km'); dEl.style.color=(dist<=5?'#37d684':'#eafaea'); }
  if(dirEl) dirEl.textContent=_navLabel+' · '+_cardinal(brg)+' '+Math.round(brg)+'°';
  if(arEl) arEl.style.transform='rotate('+(brg-(_navHeading!=null?_navHeading:0))+'deg)';
  if(sub){ if(dist<=5) sub.textContent='✓ Você chegou! (±'+(acc!=null?Math.round(acc):'?')+' m)'; else sub.textContent=(_navHeading!=null?'Siga a seta':'Rumo (do Norte): '+_cardinal(brg))+' · ±'+(acc!=null?Math.round(acc):'?')+' m'; }
}
function _navInitHeading(){
  function onO(ev){ var hd=null; if(ev.webkitCompassHeading!=null) hd=ev.webkitCompassHeading; else if(ev.absolute===true && ev.alpha!=null) hd=(360-ev.alpha)%360; if(hd!=null) _navHeading=hd; }
  _navOrient=onO;
  try{
    if(typeof DeviceOrientationEvent!=='undefined' && typeof DeviceOrientationEvent.requestPermission==='function'){ DeviceOrientationEvent.requestPermission().then(function(st){ if(st==='granted') window.addEventListener('deviceorientation',onO,true); }).catch(function(){}); }
    else { window.addEventListener('deviceorientationabsolute',onO,true); window.addEventListener('deviceorientation',onO,true); }
  }catch(e){}
}

function navStop(){
  if(_navWatch!=null){ try{ navigator.geolocation.clearWatch(_navWatch); }catch(e){} _navWatch=null; }
  if(_navOrient){ try{ window.removeEventListener('deviceorientationabsolute',_navOrient,true); window.removeEventListener('deviceorientation',_navOrient,true); }catch(e){} _navOrient=null; }
  if(_navLine){ try{ _map.removeLayer(_navLine); }catch(e){} _navLine=null; }
  if(_navTgtMarker){ try{ _map.removeLayer(_navTgtMarker); }catch(e){} _navTgtMarker=null; }
  /* A bolinha azul representa posição AO VIVO durante a navegação. Ao parar,
     ela não pode virar um ponto permanente e parecer uma camada do mapa. */
  if(_gpsMarker){ try{ _map.removeLayer(_gpsMarker); }catch(e){} _gpsMarker=null; }
  if(_gpsCircle){ try{ _map.removeLayer(_gpsCircle); }catch(e){} _gpsCircle=null; }
  document.body.classList.remove('nav-gps-active');
  document.body.classList.remove('gps-manual-visible');
  _navHeading=null; _navTarget=null; _navCentered=false;
  var h=document.getElementById('navHud'); if(h) h.remove();
}

function ndviSetOpacity(v){ ndviOpacity=parseFloat(v); if(ndviOverlay) ndviOverlay.setOpacity(ndviOpacity); }
var _ndviObjURL=null;
function ndviLoadImage(){
  if(!ndviIndex || !ndviDate) return;
  var panel=document.getElementById('ndviPanel');
  if(!panel || panel.style.display!=='block') return;
  var seq=++_ndviImageSeq, ix=ndviIndex, dataCena=ndviDate;
  function atual(){ return seq===_ndviImageSeq && panel.style.display==='block' && ndviIndex===ix && ndviDate===dataCena; }
  var bb=ndviBBox(), w=bb[0], s=bb[1], e=bb[2], n=bb[3];
  ndviStatus('Carregando '+ndviIndex+' de '+ndviDate+'…');
  proxyFetch(NDVI_PROXY+'/index?index='+ndviIndex+'&date='+ndviDate+'&bbox='+bb.join(',')+'&width='+ndviPx(bb))
   .then(function(r){ if(r.ok) return r.blob(); return r.json().then(function(j){ throw (j.error||'erro'); }); })
   .then(function(blob){
     if(!atual()) return;
     var bu=URL.createObjectURL(blob), img=new Image();
     img.onload=function(){
       if(!atual()){ URL.revokeObjectURL(bu); return; }
       var iw=img.naturalWidth||1024, ih=img.naturalHeight||1024, url=bu;
       var isTC=(ndviIndex==='TRUECOLOR');
       if(ndviClip && !isTC){
         try{
           var cv=document.createElement('canvas'); cv.width=iw; cv.height=ih;
           var ctx=cv.getContext('2d'); ctx.beginPath();
           quadrasAtivas().forEach(function(id){
             var pp=QGEO[id]; if(!pp||pp.length<3) return;
             pp.forEach(function(p,i){ var px=(p[1]-w)/(e-w)*iw, py=(n-p[0])/(n-s)*ih; if(i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py); });
             ctx.closePath();
           });
           ctx.clip(); ctx.drawImage(img,0,0); url=cv.toDataURL('image/png');
         }catch(err){ url=bu; }
       }
       if(ndviOverlay) _map.removeLayer(ndviOverlay);
       if(_ndviObjURL){ try{ URL.revokeObjectURL(_ndviObjURL); }catch(er){} _ndviObjURL=null; } /* libera o blob do overlay anterior */
       ndviOverlay=LF.imageOverlay(url,[[s,w],[n,e]],{opacity:ndviOpacity}).addTo(_map);
       ndviOverlay.bringToFront();
       if(url===bu){ _ndviObjURL=bu; } else { try{ URL.revokeObjectURL(bu); }catch(er){} } /* recortou (dataURL) -> o blob não é mais usado */
       if(isTC){ ndviStatus('Cor real (Sentinel-2) • '+ndviDate,'ok'); ndviMeans=null; renderNdviRank(); }
       else { ndviStatus(ndviIndex+' • '+ndviDate+(ndviClip?' (apenas quadras)':''),'ok');
         /* A lista de datas mede nuvem numa grade grossa (~500 m) e marca 0% em cenas
            que, nas quadras, vêm sem pixel válido. Abrir nessa data mostrava o mapa vazio
            e "não foi possível medir". Rodada 20/12/2026: pula para a próxima data. */
         computeQuadraMeans(function(ok,msg){
           if(!ok && /sem pixel válido/.test(String(msg||'')) && typeof window.ndviPularDataSemDado==='function')
             window.ndviPularDataSemDado(dataCena);
         }); }
     };
     img.onerror=function(){ try{ URL.revokeObjectURL(bu); }catch(er){} if(atual()) ndviStatus('Erro ao carregar a imagem.','err'); };
     img.src=bu;
   }).catch(function(e){ if(atual()) ndviStatus('Sem imagem nessa data: '+e,'err'); });
}
/* Série temporal por quadra (Statistical API) */
function ndviSerie(id){
  if(!_map) initMap(); ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts) return;
  var ring=pts.map(function(p){return [p[1],p[0]];}); ring.push(ring[0]);
  var geom={type:'Polygon', coordinates:[ring]};
  var to=todayISO(); var dt=new Date(); dt.setFullYear(dt.getFullYear()-1);
  var from=dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')+'-'+String(dt.getDate()).padStart(2,'0');
  var ix=ndviIndex||'NDVI';
  showSerieModal(id, ix, 'carregando');
  proxyFetch(NDVI_PROXY+'/stats?index='+ix+'&from='+from+'&to='+to+'&geom='+encodeURIComponent(JSON.stringify(geom)))
   .then(function(r){return r.json();}).then(function(arr){
     if(arr.error){ showSerieModal(id, ix, null, arr.error); return; }
     showSerieModal(id, ix, arr);
   }).catch(function(){ showSerieModal(id, ix, null, 'Proxy desligado? Rode: python3 ndvi-proxy.py'); });
}
function showSerieModal(id, ix, arr, err){
  var m=document.getElementById('ndviModal');
  if(!m){ m=document.createElement('div'); m.id='ndviModal'; m.className='ndvi-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  var qRot=typeof quadraNome==='function'?quadraNome(id):((typeof QNOME!=='undefined'&&QNOME&&QNOME[id])||id);
  var inner='<div class="ndvi-modal-box"><div class="ndvi-modal-top"><b>'+esc(ix)+' — quadra '+esc(qRot)+'</b><button onclick="document.getElementById(\'ndviModal\').style.display=\'none\'">✕</button></div>';
  if(err){ inner+='<div class="ndvi-status" style="color:var(--ag-err,#ff8a80)">'+esc(String(err))+'</div>'; }
  else if(arr==='carregando'){ inner+='<div class="ndvi-status">Calculando série dos últimos 12 meses…</div>'; }
  else if(!arr.length){ inner+='<div class="ndvi-status">Sem dados no período (muita nuvem?).</div>'; }
  else { inner+=serieSvg(arr); var last=arr[arr.length-1];
    inner+='<div class="ndvi-status">Último: <b style="color:var(--marca-tinta,#9ac49a)">'+(typeof last.mean==='number'&&isFinite(last.mean)?last.mean.toFixed(2):'—')+'</b> em '+esc(last.date)+' • '+arr.length+' datas</div>'; }
  inner+='</div>';
  m.innerHTML=inner; m.style.display='flex';
}
function serieSvg(arr){
  var W=520,H=180,pad=30;
  var means=arr.map(function(d){return d.mean;});
  var mn=Math.min.apply(null,means), mx=Math.max.apply(null,means); if(mx-mn<0.05){mx+=0.03;mn-=0.03;}
  function X(i){ return pad + (W-2*pad)*(arr.length<2?0.5:i/(arr.length-1)); }
  function Y(v){ return H-pad - (H-2*pad)*(v-mn)/(mx-mn); }
  var path=arr.map(function(d,i){return (i?'L':'M')+X(i).toFixed(1)+' '+Y(d.mean).toFixed(1);}).join(' ');
  var dots=arr.map(function(d,i){return '<circle cx="'+X(i).toFixed(1)+'" cy="'+Y(d.mean).toFixed(1)+'" r="2.5" fill="#9ac49a"/>';}).join('');
  var lbls='<text x="4" y="14" fill="#789" font-size="10">'+mx.toFixed(2)+'</text><text x="4" y="'+(H-pad+4)+'" fill="#789" font-size="10">'+mn.toFixed(2)+'</text>';
  var dlab='<text x="'+pad+'" y="'+(H-8)+'" fill="#789" font-size="9">'+esc(arr[0].date)+'</text><text x="'+(W-pad)+'" y="'+(H-8)+'" fill="#789" font-size="9" text-anchor="end">'+esc(arr[arr.length-1].date)+'</text>';
  return '<svg width="100%" viewBox="0 0 '+W+' '+H+'" class="ndvi-svg"><rect width="'+W+'" height="'+H+'" fill="#0a110a"/><path d="'+path+'" fill="none" stroke="#5a8a5a" stroke-width="2"/>'+dots+lbls+dlab+'</svg>';
}
