/* AGRACTA — CLIMA (ESTAÇÃO ECOWITT, PAINEL E CHIP SOBRE O MAPA)
 *
 * Tirado do app.js na versão 500, sem mudar o corpo de nenhuma função.
 * Aqui mora o clima: o proxy (o mesmo do NDVI), a lista de estações
 * Ecowitt e qual estação vale para um ponto do mapa, o painel do clima
 * com a fonte escolhida (automática, modelo, ClimAPI ou uma estação), o
 * chip do tempo sobre o mapa, que segue o centro do mapa, e o nascer e
 * pôr do sol calculados no aparelho.
 *
 * Script clássico, carregado depois de modulos/ndvi-gps.js (CLIMA_PROXY
 * copia NDVI_PROXY) e antes do app.js: tudo continua global, com o mesmo
 * nome. Ao carregar, este arquivo só define funções, o raio de 10 km e
 * variáveis vazias; não lê o aparelho nem busca nada na rede.
 */

/* ===================== CLIMA — estação meteorológica (Ecowitt) ===================== */
var CLIMA_PROXY=NDVI_PROXY;
var CLIMA_STATION_RADIUS_KM=10;
var _climaStations=null, climaMac=null, _climaTimer=null, _climaWhere=null, _climaWhereGPS=false, _climaPanelSeq=0;
var _climaMapLast=null, _climaMoveTimer=null;
var climaFonte='auto'; /* seleção do painel: auto, modelo, climapi ou estacao:<MAC> */
function _climaCss(){ if(document.getElementById('climaCss'))return; var s=document.createElement('style'); s.id='climaCss';
  s.textContent="#climaPanel{box-sizing:border-box;width:340px;padding:14px;border-radius:var(--ag-radius-lg,18px)!important;background:var(--gp-s1,var(--surface))!important;color:var(--gp-text,var(--text));border-color:var(--gp-line,var(--border))!important;font:500 13px/1.4 var(--ag-font,Inter,system-ui,sans-serif);overscroll-behavior:contain}"+
    "#climaPanel .clima-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}"+
    "#climaPanel .clima-title{margin:0;display:flex;align-items:center;gap:8px;color:var(--gp-text,var(--text));font:650 21px/1.2 var(--ag-display,var(--ag-font,system-ui))}"+
    "#climaPanel .clima-close{width:44px;height:44px;flex:none;border:1px solid var(--gp-line,var(--border));border-radius:12px;background:var(--gp-s2,var(--surface-2));color:var(--gp-text,var(--text));font:500 24px/1 system-ui;cursor:pointer}"+
    "#climaPanel .clima-source{display:grid;gap:4px;color:var(--gp-text-2,var(--text-2));font-weight:600}"+
    "#climaPanel #climaFonte{box-sizing:border-box;width:100%;min-height:44px;padding:8px 10px;border:1px solid var(--gp-line-2,var(--border));border-radius:12px;background:var(--gp-s2,var(--surface-2));color:var(--gp-text,var(--text));font:inherit}"+
    "#climaPanel .clima-coord{margin:7px 0 10px;color:var(--gp-text-3,var(--text-3));font-size:12px}"+
    "#climaPanel .clima-mais{margin:0 0 12px}"+
    "#climaPanel :is(.clima-close,.clima-mais):hover{background:var(--gp-s3,var(--surface-2))}"+
    "#climaPanel :is(button,select):focus-visible{outline:2px solid var(--gp-text,var(--text));outline-offset:2px}"+
    "#climaPanel .clima-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:8px 0}"+
    "#climaPanel .clima-card{min-width:0;padding:9px 10px;border:1px solid var(--gp-line,var(--border));border-radius:12px;background:var(--gp-s2,var(--surface-2))}"+
    "#climaPanel .clima-card .lab{font-size:11px;color:var(--gp-text-2,var(--text-2));font-weight:600}"+
    "#climaPanel .clima-card .val{margin-top:3px;color:var(--gp-text,var(--text));font-size:17px;font-weight:650;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}"+
    "#climaPanel .clima-card .val small{font-size:11px;color:var(--gp-text-2,var(--text-2));font-weight:600}"+
    "#climaPanel .clima-temp{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:10px}"+
    "#climaPanel .clima-temp .t{margin-top:3px;font:650 33px/1.05 var(--ag-display,var(--ag-font,system-ui));font-variant-numeric:tabular-nums}"+
    "#climaPanel .clima-foot{margin-top:9px;color:var(--gp-text-3,var(--text-3));font-size:11px;text-align:center}"+
    "@media(min-width:941px){#climaPanel{left:calc(var(--ec-rail,204px) + 12px)}}"+
    "@media(max-width:420px){#climaPanel :is(select,select option){font-size:16px}}";
  document.head.appendChild(s);
}
function _climaNorm(t){ return (t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,''); }
function _climaNameTokens(t){
  var genericas={estacao:1,experimental:1,fazenda:1,local:1,unidade:1,station:1,site:1,sitio:1};
  return String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/)
    .filter(function(x){return x.length>=4&&!genericas[x];});
}
function _climaNamesMatch(a,b){
  var an=_climaNorm(a),bn=_climaNorm(b);if(!an||!bn)return false;
  if(an===bn)return true;
  var at=_climaNameTokens(a),bt=_climaNameTokens(b);
  for(var i=0;i<at.length;i++)for(var j=0;j<bt.length;j++)if(at[i]===bt[j])return true;
  return false;
}
function _climaStationByMac(mac){
  return (_climaStations||[]).filter(function(s){return s&&s.mac===mac;})[0]||null;
}
/* A posição da estação é definida pelo próprio mapa do Agracta sempre que
   existe um Local correspondente. A latitude da conta Ecowitt vira apenas a
   última reserva: ela pode continuar no padrão de fábrica sem deslocar o clima
   nem produzir um alerta permanente para o técnico. */
function _climaStationCoord(st){
  if(!st)return null;
  if(typeof LOCAIS==='object'&&LOCAIS){
    var ids=Object.keys(LOCAIS),i;
    for(i=0;i<ids.length;i++)if(_climaNamesMatch(st.name,LOCAIS[ids[i]].nome)){
      var c=_climaCoordDoLocal(ids[i]);if(c)return c;
    }
  }
  if(st.lat!=null&&st.lng!=null&&_coordNoBrasil(st.lat,st.lng))return [Number(st.lat),Number(st.lng)];
  return null;
}
function _climaStationForCoord(ll){
  if(!ll||!_climaStations||!_climaStations.length)return null;
  var best=null,dist=Infinity;
  _climaStations.forEach(function(st){var c=_climaStationCoord(st);if(!c)return;var d=_kmEntre(ll[0],ll[1],c[0],c[1]);if(d<dist){dist=d;best=st;}});
  return best&&dist<=CLIMA_STATION_RADIUS_KM?best:null;
}
function climaMatch(ll){ var st=_climaStationForCoord(ll||_climaMapCoord());return st?st.mac:null; }
function toggleClima(){
  var p=document.getElementById('climaPanel');
  if(p&&p.style.display==='block'){ p.style.display='none'; _climaPanelSeq++; if(_climaTimer){clearInterval(_climaTimer);_climaTimer=null;} return; }
  /* O clima não desliga mais os índices — são leituras complementares e o
     #ndviPanel virou o interruptor da camada, não uma janela concorrente.
     A máscara é outra história: painel de ajuste, e ajuste não fica de teimoso
     embaixo de uma leitura. */
  var mp=document.getElementById('mascaraPanel'); if(mp) mp.style.display='none';
  if(typeof scoutingModeActive!=='undefined'&&scoutingModeActive) toggleScoutingMode(false);
  _climaCss(); buildClimaPanel(); climaModeInit();
}
function climaModeInit(){ climaInit(); }
function buildClimaPanel(){
  var p=document.getElementById('climaPanel');
  if(!p){ p=document.createElement('div'); p.id='climaPanel'; p.className='ndvi-panel'; p.setAttribute('role','region'); p.setAttribute('aria-labelledby','climaPanelTitle'); document.body.appendChild(p); }
  var ll=_climaMapCoord(),st=_climaStationForCoord(ll),fonte=!_climaStations?'Identificando a fonte…':(st?('Estação Ecowitt · '+st.name):'Previsão para o centro do mapa');
  var coord=ll?((+ll[0]).toFixed(4)+', '+(+ll[1]).toFixed(4)).replace(/\./g,','):'sem coordenada';
  function opt(value,label){return '<option value="'+esc(value)+'"'+(climaFonte===value?' selected':'')+'>'+esc(label)+'</option>';}
  /* O seletor é estreito: "Automática · Previsão para o centro do mapa" saía
     cortado. O "centro do mapa" já está na linha de baixo. */
  var escolhas=opt('auto','Automática · '+(!_climaStations?'identificando…':(st?('estação '+st.name):'modelo Open-Meteo')))+opt('modelo','Previsão · Open-Meteo')+opt('climapi','Embrapa · ClimAPI (previsão)');
  (_climaStations||[]).forEach(function(s){if(s&&s.mac)escolhas+=opt('estacao:'+s.mac,'Estação Ecowitt · '+(s.name||s.mac));});
  var ctrl='<div class="clima-source"><label for="climaFonte">Fonte</label><select id="climaFonte" onchange="climaFonteSet(this.value)">'+escolhas+'</select></div>'+
    '<div class="clima-coord">'+ic('pin',11)+' Centro do mapa · '+esc(coord)+'</div>';
  /* O cartão é o relance: tempo de agora e os próximos dias, na altura do
     polegar. O que não cabe nele — 30 dias de histórico, as estações e a
     janela hora a hora — mora na página, e este é o caminho até ela. Sem o
     módulo carregado o botão não aparece, em vez de aparecer e não responder.

     ELE VEM ANTES DO CORPO, e isso não é gosto: num aparelho menor o cartão
     cheio passa da altura da tela e rola POR DENTRO. Embaixo do corpo, o botão
     nascia fora da vista, no fim de uma lista que parece terminada — existindo
     e sendo impossível de achar. */
  var maisClima=(typeof abrirClimaPagina==='function')
    ? '<button type="button" class="clima-mais" onclick="abrirClimaPagina()">Ver o clima completo · histórico, estações e janela</button>'
    : '';
  p.innerHTML='<div class="clima-head"><h2 id="climaPanelTitle" class="clima-title">'+ic('weather',18)+' Clima no mapa</h2><button type="button" class="clima-close" onclick="toggleClima()" aria-label="Fechar clima" title="Fechar clima">×</button></div>'+ctrl+
    maisClima+
    '<div id="climaBody"></div>';
  p.style.display='block';
}
/* Coordenada canônica de um Local: cadastro ou centro das quadras. Também é
   usada para ancorar uma Ecowitt ao mapa quando a coordenada da conta está
   errada. */
function _climaCoordDoLocal(id){
  var c=(typeof LOCAIS==='object'&&LOCAIS&&id&&LOCAIS[id]&&LOCAIS[id].centro);
  if(c&&c.length===2&&!isNaN(c[0])) return c.slice();
  try{
    var qs=(typeof quadrasDoLocal==='function'&&id)?quadrasDoLocal(id):[];
    var sLat=0,sLng=0,n=0;
    (qs||[]).forEach(function(q){
      var ctr=quadraCenter(q);
      if(ctr&&!isNaN(ctr[0])){ sLat+=ctr[0]; sLng+=ctr[1]; n++; }
    });
    if(n) return [sLat/n, sLng/n];
  }catch(e){}
  return null;
}
function _climaLocalCoord(){
  var c=_climaCoordDoLocal((typeof localAtivo!=='undefined')?localAtivo:null);
  if(c)return c;
  try{
    var ca=(typeof curV!=='undefined'&&curV)?quadraCenter(curV):null;
    if(ca&&!isNaN(ca[0])) return ca.slice();
  }catch(e){}
  return null;
}
/* O clima visível acompanha o ponto central que a pessoa está olhando. Quando
   o GPS ou a seleção de um Local move o mapa, esta coordenada muda junto. */
function _climaMapCoord(){
  try{var c=(typeof _map!=='undefined'&&_map&&_map.getCenter)?_map.getCenter():null;if(c&&isFinite(c.lat)&&isFinite(c.lng))return [Number(c.lat),Number(c.lng)];}catch(e){}
  return _climaLocalCoord();
}
function _climaMapKey(ll){return ll?((+ll[0]).toFixed(3)+'|'+(+ll[1]).toFixed(3)):'sem-coord';}
function climaLocalLoad(ll,fromGps){
  if(_climaTimer){ clearInterval(_climaTimer); _climaTimer=null; }
  var seq=++_climaPanelSeq;
  if(ll){
    _climaWhere=ll.slice?ll.slice():ll;
    _climaWhereGPS=!!fromGps;
  }else{
    ll=_climaMapCoord();
    fromGps=false;
  }
  /* Só avisa quando NÃO HÁ mesmo posição nenhuma: nem centro do Local, nem
     quadra desenhada. Aí o aviso é informação, não obstáculo. */
  if(!ll){ climaSay('Este local ainda não tem quadra desenhada no mapa. Desenhe uma quadra, ou toque em GPS para ver o clima de onde você está agora.'); return; }
  _climaWhere=ll;
  climaSay('Buscando previsão do local…');
  var url='https://api.open-meteo.com/v1/forecast?latitude='+(+ll[0]).toFixed(4)+'&longitude='+(+ll[1]).toFixed(4)+
    '&current=temperature_2m,relative_humidity_2m,precipitation,surface_pressure,wind_speed_10m,wind_direction_10m,vapour_pressure_deficit,shortwave_radiation'+
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration,sunrise,sunset,daylight_duration'+
    '&temperature_unit=celsius&precipitation_unit=mm&wind_speed_unit=kmh&timezone=America%2FSao_Paulo&forecast_days=7';
  fetch(url).then(function(r){return r.json();}).then(function(j){
    if(seq!==_climaPanelSeq) return;
    if(!j||j.error){ climaSay(climaMotivo(j&&j.reason),'err'); return; }
    climaLocalRender(j, ll, fromGps);
  }).catch(function(){ if(seq===_climaPanelSeq) climaSay('Previsão indisponível sem internet.','err'); });
}
/* O serviço de previsão responde o motivo em inglês. */
function climaMotivo(r){
  r=String(r||'');
  if(/limit exceeded/i.test(r)) return 'Previsão indisponível: limite de consultas do serviço de clima. Tente de novo '+(/minute/i.test(r)?'em um minuto':/hour/i.test(r)?'na próxima hora':'amanhã')+'.';
  return 'Previsão indisponível: o serviço de clima não atendeu. Tente de novo em instantes.';
}
function climaLocalRender(j, ll, fromGps){
  var b=document.getElementById('climaBody'); if(!b) return;
  function card(lab,val,unit){ return '<div class="clima-card"><div class="lab">'+lab+'</div><div class="val">'+val+(unit?' <small>'+esc(unit)+'</small>':'')+'</div></div>'; }
  /* Vírgula decimal, como no chip e na página do clima: "21.1°C" aqui e
     "21,1°" no chip era o mesmo número escrito de dois jeitos. */
  function nv(x,dec){ if(x==null||x==='') return '—'; return esc((typeof x==='number'&&isFinite(x)&&dec!=null)?x.toFixed(dec).replace('.',','):x); }
  function hm(iso){ if(!iso) return '—'; var t=String(iso).split('T')[1]||''; return esc(t.slice(0,5)); }
  var c=j.current||{}, du=j.daily||{};
  var dir=(c.wind_direction_10m!=null)?Math.round(c.wind_direction_10m):null;
  var h='<div class="clima-grid">';
  h+='<div class="clima-card clima-temp"><div><div class="lab">'+ic('thermo',13)+' Temperatura</div><div class="t">'+nv(c.temperature_2m,1)+'°C</div></div>'+
     '<div style="text-align:right"><div class="lab">Máx/Mín hoje</div><div class="val">'+nv(du.temperature_2m_max&&du.temperature_2m_max[0],0)+'/'+nv(du.temperature_2m_min&&du.temperature_2m_min[0],0)+'<small>°C</small></div></div></div>';
  h+=card(''+ic('droplet',13)+'Umidade', nv(c.relative_humidity_2m,0),'%');
  h+=card(''+ic('gauge',13)+'VPD', nv(c.vapour_pressure_deficit,2),'kPa');
  h+=card(''+ic('gauge',13)+'Pressão', nv(c.surface_pressure,0),'hPa');
  h+=card(''+ic('wind',13)+'Vento', nv(c.wind_speed_10m,1), 'km/h'+(dir!=null?' '+_compass(dir):''));
  h+=card(''+ic('rain',13)+'Chuva agora', nv(c.precipitation,1),'mm');
  h+=card(''+ic('droplet',13)+'ETo hoje', nv(du.et0_fao_evapotranspiration&&du.et0_fao_evapotranspiration[0],1),'mm');
  h+='</div>';
  var dl=du.daylight_duration&&du.daylight_duration[0], dlh=dl!=null?Math.floor(dl/3600):null, dlm=dl!=null?Math.round((dl%3600)/60):null;
  h+='<div class="clima-grid" style="margin-top:0">'+card(''+ic('sunrise',13)+'Nascer', hm(du.sunrise&&du.sunrise[0]),'')+card(''+ic('sunset',13)+'Pôr', hm(du.sunset&&du.sunset[0]),'')+
     (dlh!=null?'<div class="clima-card" style="grid-column:1/3"><div class="lab">'+ic('sun',13)+'Horas de luz</div><div class="val">'+dlh+'h'+(dlm?(' '+dlm+'min'):'')+'</div></div>':'')+'</div>';
  if(du.time&&du.time.length>1){
    h+='<div class="clima-card" style="margin-top:7px"><div class="lab">Previsão</div>'+
       '<div style="display:grid;grid-template-columns:auto auto 1fr auto;gap:3px 10px;font-size:12px;margin-top:5px;align-items:center">';
    for(var i=1;i<Math.min(du.time.length,6);i++){
      var dt=new Date(du.time[i]+'T12:00:00');
      h+='<span style="color:var(--text-3,#8aa88a);text-transform:capitalize">'+esc(dt.toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'}))+'</span>'+
         '<span><b>'+nv(du.temperature_2m_min[i],0)+'–'+nv(du.temperature_2m_max[i],0)+'°</b></span>'+
         '<span>'+ic('rain',13)+''+nv(du.precipitation_sum[i],1)+' mm</span>'+
         '<span>ETo '+nv(du.et0_fao_evapotranspiration[i],1)+' mm</span>';
    }
    h+='</div></div>';
  }
  /* A coordenada já está no topo do painel; aqui fica só o que muda: GPS ou
     não, a fonte e a hora. */
  var atual=(c.time&&String(c.time).indexOf('T')>=0)?String(c.time).split('T')[1].slice(0,5):'';
  h+='<div class="clima-foot">'+(fromGps?('Onde estou ('+((+ll[0]).toFixed(3)+', '+(+ll[1]).toFixed(3)).replace(/\./g,',')+') · '):'')+'Previsão Open-Meteo'+(atual?(' · atualizado '+esc(atual)):'')+'</div>';
  b.innerHTML=h;
}
function climaSay(msg,cls){ var b=document.getElementById('climaBody'); if(b) b.innerHTML='<div class="ndvi-status'+(cls?' '+cls:'')+'" style="margin:8px 0;min-height:auto">'+esc(msg)+'</div>'; }

/* ===== CHIP DO CLIMA SOBRE O MAPA ==========================================
   O tempo é o dado que se olha de relance, e no dock ele estava a dois toques
   de distância. O chip segue o CENTRO DO MAPA: dentro de 10 km de uma Ecowitt
   usa o sensor e mostra “estação”; fora desse raio consulta a coordenada do
   mapa e mostra “mapa”, para não confundir medição com previsão.
   Toque abre o painel completo, que continua sendo o mesmo de antes. */
var _climaChipTimer=null, _climaChipMac=null, _climaChipSeq=0, _climaChipLocalMostrado=null;
/* A última leitura que o chip MOSTROU — o painel HOJE repete ela, em vez de
   buscar o clima de novo. Sem leitura (buscando, indisponível) fica nulo, e o
   HOJE simplesmente não mostra a linha. */
var _climaChipUltimo=null;
function _climaChipEl(){ return document.getElementById('climaChip'); }
function climaChipPinta(o){
  var el=_climaChipEl(); if(!el) return;
  if(!o){ el.style.display='none'; return; }
  if(o.estado){
    _climaChipUltimo=null;
    el.innerHTML='<span class="cc-t">—</span><span class="cc-v">'+esc(o.estado)+'</span>';
    el.title=(o.title||o.estado)+(o.lugar?(' · '+o.lugar):'')+' — toque para abrir o painel';
    el.setAttribute('aria-label',el.title);
    el.style.display='flex';
    return;
  }
  var n=function(v,d){
    if(v==null||v==='') return null;
    var x=Number(v); if(!isFinite(x)) return null;
    return Math.round(x*Math.pow(10,d||0))/Math.pow(10,d||0);
  };
  var t=n(o.temp,1), ur=n(o.umidade,0), vt=n(o.vento,0);
  if(t==null && ur==null){ climaChipPinta({estado:'Clima indisponível',lugar:o.lugar}); return; }
  /* Uma linha só. O nome do lugar saiu: já está na barra de cima, e era ele que
     fazia o chip ocupar meia tela. Fica no title, para quem quiser confirmar. */
  /* O separador mora DENTRO do span do vento: em tela estreita o CSS esconde o
     vento, e um " · " solto ficava pendurado no fim da linha. */
  var linha='';
  if(ur!=null) linha+='<span class="cc-u">'+ic('droplet',10)+' '+ur+'%</span>';
  if(vt!=null) linha+='<span class="cc-w">'+(linha?' · ':'')+ic('wind',10)+' '+vt+' km/h</span>';
  el.innerHTML='<span class="cc-t">'+(t!=null?(String(t).replace('.',',')+'°'):'—')+'</span>'+
    (linha?('<span class="cc-v">'+linha+'</span>'):'')+
    '<span class="cc-src '+(o.estacao?'est':'sat')+'">'+(o.estacao?'estação':'mapa')+'</span>';
  var hora='';
  if(o.atualizado!=null){
    if(typeof o.atualizado==='number'){
      try{ hora=_agFormatDateTime(o.atualizado*1000,{hour:'2-digit',minute:'2-digit'}); }catch(e){}
    }else if(String(o.atualizado).indexOf('T')>=0){ hora=String(o.atualizado).split('T')[1].slice(0,5); }
  }
  _climaChipUltimo={temp:t, umidade:ur, vento:vt, estacao:!!o.estacao, lugar:(o.estacao&&o.lugar)?String(o.lugar):'', hora:hora, em:Date.now()};
  el.title=(o.estacao?'Estação Ecowitt · ':'Previsão para o centro do mapa · ')+(o.lugar||'este ponto')+
           (hora?(' · atualizado '+hora):'')+' — toque para abrir o painel completo';
  el.setAttribute('aria-label',el.title);
  el.style.display='flex';
}
function climaChipAtualiza(){
  var el=_climaChipEl(); if(!el) return;
  var seq=++_climaChipSeq;
  var ll=_climaMapCoord(),localDaBusca=_climaMapKey(ll);
  var lugar=ll?((+ll[0]).toFixed(3)+', '+(+ll[1]).toFixed(3)):'';
  function atual(){ return seq===_climaChipSeq && _climaMapKey(_climaMapCoord())===localDaBusca; }
  function pinta(o){ if(!atual()) return; _climaChipLocalMostrado=localDaBusca; climaChipPinta(o); }
  if(_climaChipLocalMostrado!==localDaBusca){
    _climaChipLocalMostrado=localDaBusca;
    climaChipPinta({estado:'Buscando clima…',lugar:lugar});
  }
  function satelite(){
    if(!atual()) return;
    if(!ll){ pinta({estado:'Clima sem coordenada',title:'O local ainda não tem coordenada nem quadra desenhada',lugar:lugar}); return; }
    fetch('https://api.open-meteo.com/v1/forecast?latitude='+(+ll[0]).toFixed(4)+'&longitude='+(+ll[1]).toFixed(4)+
          '&current=temperature_2m,relative_humidity_2m,wind_speed_10m&temperature_unit=celsius&wind_speed_unit=kmh&timezone=America%2FSao_Paulo')
      .then(function(r){ if(r&&r.ok===false) throw new Error('HTTP '+r.status); return r.json(); })
      .then(function(j){
        if(!atual()) return;
        var c=j&&j.current;
        if(!c || (c.temperature_2m==null&&c.relative_humidity_2m==null)){ pinta({estado:'Clima indisponível',lugar:lugar}); return; }
        pinta({temp:c.temperature_2m, umidade:c.relative_humidity_2m, vento:c.wind_speed_10m,
               atualizado:c.time, lugar:lugar, estacao:false});
      })
      .catch(function(){ pinta({estado:'Clima indisponível',title:'Sem leitura de clima agora',lugar:lugar}); });
  }
  function comEstacoes(){
    if(!atual()) return;
    var mac=climaMatch(ll),st=_climaStationByMac(mac);
    _climaChipMac=mac;
    if(!mac){ satelite(); return; }
    proxyFetch(CLIMA_PROXY+'/clima?mac='+encodeURIComponent(mac)).then(function(r){ if(r&&r.ok===false) throw new Error('HTTP '+r.status); return r.json(); }).then(function(d){
      if(!atual()) return;
      if(!d||d.error){ satelite(); return; }
      var v=function(x){ return (x&&x.value!=null)?x.value:null; };
      pinta({temp:v(d.temp), umidade:v(d.humidity), vento:v(d.wind_speed), atualizado:d.time, lugar:(st&&st.name)||lugar, estacao:true});
    }).catch(satelite);
  }
  if(_climaStations){ comEstacoes(); return; }
  proxyFetch(CLIMA_PROXY+'/clima/estacoes').then(function(r){ if(r&&r.ok===false) throw new Error('HTTP '+r.status); return r.json(); }).then(function(arr){
    if(Array.isArray(arr)) _climaStations=arr;
    comEstacoes();
  }).catch(satelite);   /* proxy dormindo não pode deixar o chip vazio */
}
function climaChipIniciar(){
  if(!_climaChipEl()) return;
  _climaMapLast=_climaMapCoord();
  if(typeof _map!=='undefined'&&_map&&!_map.__climaMove){
    _map.__climaMove=true;
    _map.on('moveend',function(){
      var ll=_climaMapCoord();if(!ll)return;
      if(_climaMapLast&&_climaMapKey(_climaMapLast)===_climaMapKey(ll))return;
      _climaMapLast=ll.slice();
      clearTimeout(_climaMoveTimer);
      _climaMoveTimer=setTimeout(function(){
        climaMac=null;_climaWhere=null;_climaWhereGPS=false;climaChipAtualiza();
        var p=document.getElementById('climaPanel');if(p&&p.style.display==='block'){buildClimaPanel();climaInit();}
      },250);
    });
  }
  climaChipAtualiza();
  if(_climaChipTimer) clearInterval(_climaChipTimer);
  /* 5 min: é o passo de gravação da própria Ecowitt; puxar mais rápido só gasta bateria */
  _climaChipTimer=setInterval(function(){ if(!document.hidden) climaChipAtualiza(); }, 300000);
}
function climaFonteSet(fonte){
  if(fonte!=='auto'&&fonte!=='modelo'&&fonte!=='climapi'&&!(fonte.indexOf('estacao:')===0&&_climaStationByMac(fonte.slice(8))))return;
  climaFonte=fonte;_climaPanelSeq++;
  if(_climaTimer){clearInterval(_climaTimer);_climaTimer=null;}
  buildClimaPanel();climaInit();
}
function climaInit(){
  if(climaFonte==='climapi'||climaFonte==='modelo'){buildClimaPanel();climaLoad();return;}
  if(_climaStations){climaMac=climaMatch(_climaMapCoord());buildClimaPanel();climaLoad();return;}
  var fonteDaBusca=climaFonte;
  climaSay('Identificando a melhor fonte para este ponto do mapa…');
  proxyFetch(CLIMA_PROXY+'/clima/estacoes').then(function(r){return r.json();}).then(function(arr){
    var p=document.getElementById('climaPanel');
    if(climaFonte!==fonteDaBusca||!p||p.style.display!=='block')return;
    if(!Array.isArray(arr)){climaSay((arr&&arr.error)||'Não foi possível listar as estações.','err');return;}
    _climaStations=arr;climaMac=climaMatch(_climaMapCoord());buildClimaPanel();climaLoad();
  }).catch(function(){
    var p=document.getElementById('climaPanel');
    if(climaFonte!==fonteDaBusca||!p||p.style.display!=='block')return;
    _climaStations=[];climaMac=null;buildClimaPanel();climaLocalLoad(_climaMapCoord(),false);
  });
}
function climaPick(mac){climaFonteSet(mac?'estacao:'+mac:'modelo');}
function climaLoad(){
  var ll=_climaMapCoord();
  if(climaFonte==='climapi'){
    if(_climaTimer){clearInterval(_climaTimer);_climaTimer=null;}
    _climaPanelSeq++;
    if(window.agAgroAPI)window.agAgroAPI.climaLoad(ll);
    else climaSay('A opção ClimAPI não carregou. Abra o Agracta novamente com conexão.','err');
    return;
  }
  if(climaFonte==='modelo'){climaLocalLoad(ll,false);return;}
  climaMac=climaFonte.indexOf('estacao:')===0?climaFonte.slice(8):climaMatch(ll);
  if(!climaMac){climaLocalLoad(ll,false);return;}
  if(_climaTimer){clearInterval(_climaTimer);_climaTimer=null;}
  var seq=++_climaPanelSeq;
  climaSay('Carregando dados ao vivo…');
  function falha(){
    if(seq!==_climaPanelSeq)return;
    if(climaFonte.indexOf('estacao:')===0){climaSay('Não foi possível consultar esta estação. Tente novamente ou selecione outra fonte.','err');return;}
    climaMac=null;buildClimaPanel();climaLocalLoad(ll,false);
  }
  proxyFetch(CLIMA_PROXY+'/clima?mac='+encodeURIComponent(climaMac)).then(function(r){return r.json();}).then(function(d){
    if(seq!==_climaPanelSeq)return;
    if(!d||d.error){falha();return;}
    climaRender(d);
    _climaTimer=setInterval(function(){var p=document.getElementById('climaPanel');if(p&&p.style.display==='block')climaLoad();else{clearInterval(_climaTimer);_climaTimer=null;}},300000);
  }).catch(falha);
}
function _cval(n,dec){ if(!n||n.value==null||n.value==='') return '—'; var v=n.value; if(typeof v==='number'&&isFinite(v)&&dec!=null) v=v.toFixed(dec); return esc(v); }
function _compass(deg){ if(deg==null) return ''; return ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSO','SO','OSO','O','ONO','NO','NNO'][Math.round(deg/22.5)%16]; }
/* Nascer/pôr do sol + horas de luz — cálculo OFFLINE (equação do nascer do sol, NOAA).
   date local; lat/lng em graus. Retorna {sunrise:Date, sunset:Date, dayMs} (UTC) ou {polar}. */
function sunriseSunset(date, lat, lng){
  var rad=Math.PI/180;
  var Jdate=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000 + 2440587.5;
  var n=Math.ceil(Jdate - 2451545.0 + 0.0008);
  var Jstar=n - (lng/360.0);
  var M=(357.5291 + 0.98560028*Jstar) % 360, Mr=M*rad;
  var C=1.9148*Math.sin(Mr) + 0.0200*Math.sin(2*Mr) + 0.0003*Math.sin(3*Mr);
  var lambda=(M + C + 282.9372) % 360, lr=lambda*rad;
  var Jtransit=2451545.0 + Jstar + 0.0053*Math.sin(Mr) - 0.0069*Math.sin(2*lr);
  var delta=Math.asin(Math.sin(lr)*Math.sin(23.4397*rad));
  var cosH=(Math.sin(-0.833*rad) - Math.sin(lat*rad)*Math.sin(delta)) / (Math.cos(lat*rad)*Math.cos(delta));
  if(cosH>=1) return {polar:'night'};
  if(cosH<=-1) return {polar:'day'};
  var H=Math.acos(cosH)/rad;
  function jd2date(jd){ return new Date((jd - 2440587.5)*86400000); }
  var sr=jd2date(Jtransit - H/360.0), ss=jd2date(Jtransit + H/360.0);
  return { sunrise:sr, sunset:ss, dayMs:(ss-sr) };
}
/* Nascer/pôr do sol seguem a mesma referência do restante do painel: centro do
   mapa. A coordenada cadastrada na Ecowitt nunca mais desloca este cálculo. */
function _climaSunLL(){ return _climaMapCoord(); }
function _coordNoBrasil(lat, lng){
  lat=Number(lat); lng=Number(lng);
  return isFinite(lat)&&isFinite(lng) && lat>-34 && lat<6 && lng>-74 && lng<-34;
}
function _kmEntre(la1,lo1,la2,lo2){
  var R=6371, r=Math.PI/180;
  var dLa=(la2-la1)*r, dLo=(lo2-lo1)*r;
  var a=Math.sin(dLa/2)*Math.sin(dLa/2)+Math.cos(la1*r)*Math.cos(la2*r)*Math.sin(dLo/2)*Math.sin(dLo/2);
  return 2*R*Math.asin(Math.min(1,Math.sqrt(a)));
}
function climaRender(d){
  var b=document.getElementById('climaBody'); if(!b) return;
  function card(lab,val,unit){ return '<div class="clima-card"><div class="lab">'+lab+'</div><div class="val">'+val+(unit?' <small>'+esc(unit)+'</small>':'')+'</div></div>'; }
  var dir=(d.wind_dir&&d.wind_dir.value!=null)?Math.round(d.wind_dir.value):null;
  var h='<div class="clima-grid">';
  h+='<div class="clima-card clima-temp"><div><div class="lab">'+ic('thermo',13)+' Temperatura</div><div class="t">'+_cval(d.temp,1)+'°C</div></div>'+
     '<div style="text-align:right"><div class="lab">Sensação</div><div class="val">'+_cval(d.feels_like,1)+'<small>°C</small></div></div></div>';
  h+=card(''+ic('droplet',13)+'Umidade', _cval(d.humidity,0),'%');
  h+=card(''+ic('droplet',13)+'Orvalho', _cval(d.dew_point,1),'°C');
  h+=card(''+ic('gauge',13)+'VPD', _cval(d.vpd,2), (d.vpd&&d.vpd.unit)||'kPa');
  h+=card(''+ic('gauge',13)+'Pressão', _cval(d.pressure,0),'hPa');
  h+=card(''+ic('wind',13)+'Vento', _cval(d.wind_speed,1), 'km/h'+(dir!=null?' '+_compass(dir):''));
  h+=card(''+ic('wind',13)+'Rajada', _cval(d.wind_gust,1),'km/h');
  h+=card(''+ic('rain',13)+'Chuva hoje', _cval(d.rain_day,1),'mm');
  h+=card(''+ic('sun',13)+'Radiação', _cval(d.solar,0),'W/m²');
  h+='</div>';
  h+='<div class="clima-grid" style="margin-top:0">'+card('Chuva semana', _cval(d.rain_week,1),'mm')+card('Chuva mês', _cval(d.rain_month,1),'mm')+'</div>';
  /* Sol: nascer/pôr + horas de luz (offline, do Local/estação) */
  var ll=_climaSunLL();
  if(ll){
    var su=sunriseSunset(new Date(), ll[0], ll[1]);
    if(su && !su.polar){
      var tz={timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'};
      var sr=su.sunrise.toLocaleTimeString('pt-BR',tz), ss=su.sunset.toLocaleTimeString('pt-BR',tz);
      var hh=Math.floor(su.dayMs/3600000), mm=Math.round((su.dayMs%3600000)/60000); if(mm===60){hh++;mm=0;}
      h+='<div class="clima-grid" style="margin-top:0">'+card(''+ic('sunrise',13)+'Nascer do sol', sr,'')+card(''+ic('sunset',13)+'Pôr do sol', ss,'')+
         '<div class="clima-card" style="grid-column:1/3"><div class="lab">'+ic('sun',13)+'Horas de luz</div><div class="val">'+hh+'h'+(mm?(' '+mm+'min'):'')+'</div></div></div>';
    }
  }
  var ts=d.time?new Date(d.time*1000):null;
  var st=_climaStationByMac(climaMac);
  h+='<div class="clima-foot">'+(st?('Estação Ecowitt · '+esc(st.name)+' · '):'')+(ts?('atualizado '+_agFormatDateTime(ts,{hour:'2-digit',minute:'2-digit'})):'')+' · auto 5 min '+ic('refresh',11)+'</div>';
  b.innerHTML=h;
}
