/* AGRACTA — AUTO-CARIMBO DO REGISTRO E SALVAR A APLICAÇÃO
 *
 * Tirado do app.js na versão 517, sem mudar o corpo de nenhuma função.
 * Aqui moram: o carimbo que cada registro de campo leva (data e hora com
 * fuso, centro da quadra, GPS do aparelho ou o último conhecido, clima da
 * estação ou do modelo, NDVI), o recarimbo quando a data ou a hora do
 * evento muda, o texto do carimbo na tela e na planilha, e o salvar a
 * aplicação (nova, edição ou correção com trilha).
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ===================== AUTO-CARIMBO (data/hora + GPS + clima + NDVI no registro) ===================== */
var APP_VER='matriz', _lastGps=null;
function _carimboFind(qid,sid,recId,kind){
  var sts=(data[qid]&&data[qid].estudos)||[];
  for(var i=0;i<sts.length;i++){ if(sts[i].id===sid){
    var arr=(kind==='apl')?(sts[i].aplicacoes||[]):(sts[i].avaliacoes||[]);
    for(var j=0;j<arr.length;j++){ if(arr[j].id===recId) return arr[j]; }
  } }
  return null;
}
function _carimboSet(qid,sid,recId,kind,field,val){
  var r=_carimboFind(qid,sid,recId,kind); if(!r) return;
  if(!r.carimbo) r.carimbo={};
  r.carimbo[field]=val;
  /* sem carimbo de hora, a mescla via empate e os aparelhos brigavam (ver _mescla2) */
  r._ts=_agoraTS(r._ts); try{ save(); }catch(e){}
  try{ if(curV===qid && curSid===sid && document.getElementById('sdOvl') && document.getElementById('sdOvl').classList.contains('open')) openStudyDetail(qid,sid); }catch(e){}
}
function _carimboLoc(cb){
  if(!navigator.geolocation){ cb(null); return; }
  gpsBest({target:10, maxWait:8000, maxAcc:120}, null, function(b){
    if(b){ _lastGps={lat:b.lat,lng:b.lng,acc:b.acc,ts:Date.now()}; cb({lat:b.lat,lng:b.lng,acc:b.acc}); }
    /* Sem sinal agora: a última posição serve por 30 minutos, com a hora dela. */
    else cb((_lastGps && Date.now()-(_lastGps.ts||0)<1800000)?{lat:_lastGps.lat,lng:_lastGps.lng,acc:_lastGps.acc,cache:true,em:_lastGps.ts}:null);
  });
}
function _stationMacForQuadra(qid){
  if(!_climaStations||!_climaStations.length) return null;
  var loc=(typeof QLOCAL==='object'&&QLOCAL&&QLOCAL[qid])||(typeof HOME_LOCAL!=='undefined'?HOME_LOCAL:null);
  var ll=null;try{ll=quadraCenter(qid);}catch(e){}
  if(!ll)ll=_climaCoordDoLocal(loc);
  return ll?climaMatch(ll):null;
}
/* O clima de agora só descreve o que aconteceu agora. Evento de hoje em outra
   hora (aplicou às 7h, registrou às 17h) lê a série do dia, como o de dia passado
   (Victor, 21/12: o clima é o do dia e da hora da aplicação). Até 30 min de
   diferença vale a leitura de agora. */
function _climaMin(hh){ var m=String(hh||'').match(/^(\d{1,2}):(\d{2})/); return m?(+m[1]*60+(+m[2])):NaN; }
function _climaOutraHora(dateStr, horaStr){
  if(!dateStr || dateStr!==todayISO()) return false;
  return Math.abs(_climaMin(_agNowHHMM())-_climaMin(horaStr))>30;
}
function _climaFuturo(dateStr, horaStr){
  var hoje=todayISO(); if(!dateStr || !hoje || dateStr<hoje) return false;
  return dateStr>hoje || (_climaOutraHora(dateStr,horaStr) && _climaMin(horaStr)>_climaMin(_agNowHHMM()));
}
function _carimboClima(qid, dateStr, horaStr, cb){
  /* dateStr = data DO EVENTO (YYYY-MM-DD), horaStr = hora dele (HH:MM, opcional).
     Dia passado busca o histórico; COM hora, a leitura daquele instante na estação
     (fallback Open-Meteo hourly). Sem hora, o resumo do dia, como sempre foi.
     Hoje = tempo real; hoje em outra hora = a série de hoje, naquela hora. */
  if(typeof dateStr==='function'){ cb=dateStr; dateStr=null; horaStr=null; }   /* compat: só callback */
  else if(typeof horaStr==='function'){ cb=horaStr; horaStr=null; }            /* compat: (qid,data,cb) */
  var ctr=quadraCenter(qid);
  var hoje=(typeof todayISO==='function')?todayISO():null;
  if(dateStr && _climaFuturo(dateStr,horaStr)){ cb(null); return; }   /* ainda não aconteceu: não há o que ler */
  var isPast = !!(dateStr && hoje && dateStr < hoje) || _climaOutraHora(dateStr,horaStr);
  function _p(a){ return (a&&a.length)?a[0]:null; }
  function openMeteo(){
    if(!ctr){ cb(null); return; }
    if(isPast){
      /* Com hora conhecida, pega a HORA no arquivo horário — a média diária
         misturaria a madrugada com a tarde e não descreve o momento da aplicação. */
      if(horaStr){
        /* O arquivo atrasa alguns dias: o de hoje, e o dia ainda sem dado, vêm da
           série horária do modelo de previsão. */
        var horaria=function(base, reserva){
        var ah=base+'?latitude='+ctr[0].toFixed(4)+'&longitude='+ctr[1].toFixed(4)+
          '&start_date='+dateStr+'&end_date='+dateStr+
          '&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,wind_speed_10m,shortwave_radiation&temperature_unit=celsius&precipitation_unit=mm&wind_speed_unit=kmh&timezone=America%2FSao_Paulo';
        fetch(ah).then(function(r){return r.json();}).then(function(j){
          var hh=j&&j.hourly; if(!hh||!hh.time||!hh.time.length){ cb(null); return; }
          var alvo=dateStr+'T'+String(horaStr).slice(0,5);
          var iBest=0, dBest=Infinity;
          for(var i=0;i<hh.time.length;i++){
            var d=Math.abs(new Date(hh.time[i]) - new Date(alvo));
            if(d<dBest){ dBest=d; iBest=i; }
          }
          var g=function(a){ return (a&&a[iBest]!=null)?a[iBest]:null; };
          if(g(hh.temperature_2m)==null && g(hh.relative_humidity_2m)==null && g(hh.wind_speed_10m)==null){ if(reserva) reserva(); else cb(null); return; }
          cb({fonte:'openmeteo-hora',data:dateStr,hora:(hh.time[iBest]||'').slice(11,16),histor:true,instante:true,
              temp:g(hh.temperature_2m),umidade:g(hh.relative_humidity_2m),orvalho:g(hh.dew_point_2m),
              vento:g(hh.wind_speed_10m),chuva:g(hh.precipitation),solar:g(hh.shortwave_radiation)});
        }).catch(function(){ cb(null); });
        };
        var previsao=function(){ horaria('https://api.open-meteo.com/v1/forecast'); };
        if(dateStr===hoje) previsao(); else horaria('https://archive-api.open-meteo.com/v1/archive', previsao);
        return;
      }
      var au='https://archive-api.open-meteo.com/v1/archive?latitude='+ctr[0].toFixed(4)+'&longitude='+ctr[1].toFixed(4)+
        '&start_date='+dateStr+'&end_date='+dateStr+
        '&daily=temperature_2m_mean,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,precipitation_sum,wind_speed_10m_max,shortwave_radiation_sum&temperature_unit=celsius&precipitation_unit=mm&wind_speed_unit=kmh&timezone=America%2FSao_Paulo';
      fetch(au).then(function(r){return r.json();}).then(function(j){ var dd=j&&j.daily; if(!dd||!dd.time||!dd.time.length||(_p(dd.temperature_2m_mean)==null&&_p(dd.relative_humidity_2m_mean)==null)){cb(null);return;}
        cb({fonte:'openmeteo-hist',data:dateStr,histor:true,temp:_p(dd.temperature_2m_mean),temp_min:_p(dd.temperature_2m_min),temp_max:_p(dd.temperature_2m_max),umidade:_p(dd.relative_humidity_2m_mean),vento:_p(dd.wind_speed_10m_max),chuva:_p(dd.precipitation_sum),solar:_p(dd.shortwave_radiation_sum)}); }).catch(function(){ cb(null); });
      return;
    }
    var url='https://api.open-meteo.com/v1/forecast?latitude='+ctr[0].toFixed(4)+'&longitude='+ctr[1].toFixed(4)+'&current=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,surface_pressure,wind_speed_10m,wind_gusts_10m,wind_direction_10m,vapour_pressure_deficit,shortwave_radiation&temperature_unit=celsius&precipitation_unit=mm&wind_speed_unit=kmh&timezone=America%2FSao_Paulo';
    fetch(url).then(function(r){return r.json();}).then(function(j){ var c=j&&j.current; if(!c){cb(null);return;}
      cb({fonte:'openmeteo',data:dateStr||hoje,hora:c.time,temp:c.temperature_2m,umidade:c.relative_humidity_2m,orvalho:c.dew_point_2m,vpd:c.vapour_pressure_deficit,pressao:c.surface_pressure,vento:c.wind_speed_10m,rajada:c.wind_gusts_10m,vento_dir:c.wind_direction_10m,chuva:c.precipitation,solar:c.shortwave_radiation}); }).catch(function(){ cb(null); });
  }
  function station(){
    var mac=_stationMacForQuadra(qid); if(!mac){ openMeteo(); return; }
    var ep = isPast ? (NDVI_PROXY+'/clima/historico?mac='+encodeURIComponent(mac)+'&date='+encodeURIComponent(dateStr)
                       + (horaStr?('&hora='+encodeURIComponent(String(horaStr).slice(0,5))):''))
                    : (NDVI_PROXY+'/clima?mac='+encodeURIComponent(mac));
    proxyFetch(ep).then(function(r){return r.json();}).then(function(d){
      if(!d||d.error){ openMeteo(); return; }
      function v(n){ return (n&&n.value!=null)?n.value:null; }
      /* sem_amostra = a estação não tinha leitura perto do horário pedido; melhor
         cair no satélite do que carimbar um valor de duas horas depois. */
      if(d.sem_amostra){ openMeteo(); return; }
      cb({fonte:(isPast?(d.instante?'estacao-hora':'estacao-hist'):'estacao'),data:(d.date||dateStr||hoje),
          histor:!!isPast,instante:!!d.instante,defasagem_s:(d.defasagem_s!=null?d.defasagem_s:null),
          dia:(d.dia||null),mac:mac,hora:(d.hora||d.time),temp:v(d.temp),temp_min:v(d.temp_min),temp_max:v(d.temp_max),umidade:v(d.humidity),orvalho:v(d.dew_point),vpd:v(d.vpd),pressao:v(d.pressure),vento:v(d.wind_speed),rajada:v(d.wind_gust),vento_dir:v(d.wind_dir),chuva:v(d.rain_day),solar:v(d.solar)});
    }).catch(function(){ openMeteo(); });
  }
  if(_climaStations){ station(); }
  else { proxyFetch(NDVI_PROXY+'/clima/estacoes').then(function(r){return r.json();}).then(function(arr){ if(Array.isArray(arr))_climaStations=arr; station(); }).catch(openMeteo); }
}
function _carimboNdvi(qid, cb, dataEvento){
  var ctr=quadraCenter(qid); if(!ctr){ cb(null); return; }
  proxyFetch(NDVI_PROXY+'/point?lat='+ctr[0].toFixed(6)+'&lng='+ctr[1].toFixed(6)+'&date='+encodeURIComponent((/^\d{4}-\d{2}-\d{2}$/.test(dataEvento||'')&&dataEvento<=todayISO())?dataEvento:todayISO())).then(function(r){return r.json();}).then(function(d){
    if(!d||d.error){ cb(null); return; }
    cb({fonte:'sentinel2',ndvi:d.ndvi,ndre:d.ndre,gndvi:d.gndvi,data:d.date});
  }).catch(function(){ cb(null); });
}
function carimbar(qid,sid,recId,kind,recDate,recHora){
  var rec=_carimboFind(qid,sid,recId,kind); if(!rec) return;
  var now=new Date();
  /* recDate = data DO EVENTO (YYYY-MM-DD, do campo data da aplicação/avaliação).
     'data' do carimbo = quando foi REGISTRADO (rastreabilidade BPL/ISO27001 — imutável).
     'dataEvento' = o dia do ensaio que o usuário informou; é dele que vem o clima. */
  rec.carimbo={ ts:now.getTime(), iso:now.toISOString(), fuso:AGRACTA_TIME_ZONE, data:_agFormatDateTime(now), dataEvento:(recDate||null), horaEvento:(recHora||null), centro:quadraCenter(qid), app:APP_VER, gps:null, clima:null, climaPendente:true, ndvi:null };
  try{ save(); }catch(e){}
  _carimboLoc(function(loc){ if(loc) _carimboSet(qid,sid,recId,kind,'gps',loc); });
  _climaBuscaDoEvento(qid,sid,recId,kind);
  _carimboNdvi(qid,function(nd){ if(nd) _carimboSet(qid,sid,recId,kind,'ndvi',nd); }, recDate);
}
/* CLIMA PENDENTE. Sem rede, ou com o servidor falhando, o registro fica sem clima
   e marcado; a busca volta sozinha com a rede (campo-inteligente.js) ou ao salvar
   de novo. A leitura do dia antigo sai de uso e fica no histórico. O que a pessoa
   mediu e digitou não é tocado. */
function _climaVence(o){
  var c=o&&o.clima; if(!c||c.fonte==='manual') return;
  if(!c.clima_falhou) (o.climasAnteriores=o.climasAnteriores||[]).push(c);
  o.clima={clima_falhou:true, pendente:true};
}
function _climaResumo(cl){ return {fonte:cl.fonte, temp:cl.temp, umidade:cl.umidade, vento:cl.vento, vpd:cl.vpd, chuva:cl.chuva}; }
function _climaMomentoPendente(o){ return !!(o&&o.clima&&o.clima.pendente); }
function _climaTemPendencia(r){ return !!(r&&r.carimbo&&(r.carimbo.climaPendente||_climaMomentoPendente(r.inicio)||_climaMomentoPendente(r.fim))); }
/* Busca o clima do evento e preenche só o que está pendente: o carimbo e o ▶ (o
   início da aplicação é um só) e o ⏹, na hora dele. */
function _climaBuscaDoEvento(qid,sid,recId,kind,fundo){
  var rec=_carimboFind(qid,sid,recId,kind); if(!rec||!rec.carimbo) return;
  function grava(r){
    r._ts=_agoraTS(r._ts); try{ save(); }catch(e){}
    if(fundo && typeof window!=='undefined' && window._avEditing) return; /* alguém editando: não repinta a ficha por baixo */
    try{ if(curV===qid && curSid===sid && document.getElementById('sdOvl') && document.getElementById('sdOvl').classList.contains('open')) openStudyDetail(qid,sid); }catch(e){}
  }
  function igual(a,b){ return String(a||'')===String(b||''); }
  var c=rec.carimbo, d=c.dataEvento||null, h=c.horaEvento||null;
  if(c.climaPendente) _carimboClima(qid,d,h,function(cl){
    if(!cl) return;
    var r=_carimboFind(qid,sid,recId,kind), k=r&&r.carimbo; if(!k||!k.climaPendente) return;
    if(!igual(k.dataEvento,d)||!igual(k.horaEvento,h)) return; /* a data mudou de novo: esta leitura não é a dela */
    if(k.clima) (k.climasAnteriores=k.climasAnteriores||[]).push(k.clima);
    k.clima=cl; delete k.climaPendente;
    if(_climaMomentoPendente(r.inicio)) r.inicio.clima=_climaResumo(cl);
    grava(r);
  });
  else if(_climaMomentoPendente(rec.inicio) && c.clima){ rec.inicio.clima=_climaResumo(c.clima); grava(rec); }
  if(_climaMomentoPendente(rec.fim)){ var fd=rec.fim.data||d, fh=rec.fim.hora||null;
    _carimboClima(qid,fd,fh,function(cl){
      if(!cl) return;
      var r=_carimboFind(qid,sid,recId,kind); if(!r||!_climaMomentoPendente(r.fim)||!igual(r.fim.data||d,fd)||!igual(r.fim.hora,fh)) return;
      r.fim.clima=_climaResumo(cl); grava(r);
    });
  }
}
/* A rede voltou: tenta de novo o que ficou pendente, poucos por vez. Estudo
   finalizado não recebe clima novo. */
var _climaTentou={};
function climaBuscarPendentes(){
  var agora=Date.now(), n=0;
  Object.keys(data||{}).forEach(function(qid){
    ((data[qid]||{}).estudos||[]).forEach(function(s){
      if(!s||!s.id||estudoFinalizado(s)) return;
      [['apl',s.aplicacoes],['aval',s.avaliacoes]].forEach(function(g){ (g[1]||[]).forEach(function(r){
        if(n>=8||!_climaTemPendencia(r)) return;
        /* futuro, ou de hoje sem hora: o clima de agora não é o do evento */
        var dv=r.carimbo.dataEvento, hv=r.carimbo.horaEvento; if(!dv||_climaFuturo(dv,hv)||(!hv&&dv===todayISO())) return;
        var k=qid+'|'+s.id+'|'+r.id; if(_climaTentou[k]&&agora-_climaTentou[k]<20*60000) return;
        _climaTentou[k]=agora; n++; _climaBuscaDoEvento(qid,s.id,r.id,g[0],true);
      }); });
    });
  });
  return n;
}
/* Corrigiu a hora de início: o ▶ marcado antes acompanha, como já acompanhava a
   data, e o clima dele passa a ser o da hora certa. Até 10 min é a mesma marcação. */
function _aplInicioAcompanha(ap, base){
  var ini=ap.inicio; if(!ini||!ini.hora||!ap.hora||ap.hora===(base&&base.hora)) return;
  var dif=_climaMin(ap.hora)-_climaMin(ini.hora); if(!(Math.abs(dif)>10)) return;
  ini.hora=ap.hora; if(ini.ts) ini.ts+=dif*60000;
  _climaVence(ini);
}
/* A chuva lida da estação é a das horas depois da data ANTIGA. Vai para o
   histórico, como na reconsulta. A do pluviômetro foi anotada pela pessoa: fica. */
function _aplPosVence(ap, base){
  var p=ap.pos; if(!p||p.manual||p.fonte==='pluviometro'||!base) return;
  if(String(base.data||'')===String(ap.data||'') && String(base.hora||'')===String(ap.hora||'')) return;
  if(String(p.data||'')===String(ap.data||'') && String(p.hora||'')===String(ap.hora||'')) return;
  (ap.posAnteriores=ap.posAnteriores||[]).push(p); delete ap.pos;
}
function _recarimbaEvento(qid,sid,recId,kind,recDate,recHora){
  /* A data/hora do evento mudou DEPOIS do primeiro carimbo. O registro original
     (ts/data) não se toca — é a evidência de quando se registrou, e em BPL isso
     é imutável. O que tem de acompanhar é o EVENTO: dataEvento/horaEvento e,
     com eles, o clima, que é lido justamente pela data do ensaio. Sem isto,
     corrigir a data deixava carimbado o clima do dia errado, calado. */
  var rec=_carimboFind(qid,sid,recId,kind); if(!rec||!rec.carimbo) return;
  var c=rec.carimbo;
  if(String(c.dataEvento||'')===String(recDate||'') && String(c.horaEvento||'')===String(recHora||'')){
    if(_climaTemPendencia(rec)) _climaBuscaDoEvento(qid,sid,recId,kind);   /* salvar de novo busca o que faltou */
    return;
  }
  var legado=c.dataEvento===undefined;
  c.dataEvento=(recDate||null); c.horaEvento=(recHora||null); c.eventoRevisadoEm=Date.now();
  /* carimbo antigo, sem a data do evento: não se sabe se ela mudou; a leitura fica até a nova chegar */
  if(!legado && c.clima){ (c.climasAnteriores=c.climasAnteriores||[]).push(c.clima); c.clima=null; }
  c.climaPendente=true;
  try{ save(); }catch(e){}
  _climaBuscaDoEvento(qid,sid,recId,kind);
}
/* Quando o evento aconteceu, em texto — é a data que vale no relatório.
   `data`/`ts` do carimbo é OUTRA coisa: a hora em que se registrou. Confundir as
   duas fazia uma aplicação de ontem, digitada hoje, aparecer com a data de hoje. */
function _carimboQuando(c,recDate,recHora){
  var iso=(c&&c.dataEvento)||recDate||'', hr=(c&&c.horaEvento)||recHora||'';
  if(!iso) return '';
  var d=(typeof isoToBR==='function'&&isoToBR(iso))||iso;
  return d+(hr?(' '+String(hr).slice(0,5)):'');
}
/* Número do clima como o resto da tela: vírgula, até `k` casas (testadores 26/12, B14). */
function _climaNum(v,k){ var n=Number(v), p=Math.pow(10,k==null?1:k); return isFinite(n)?String(Math.round(n*p)/p).replace('.',','):String(v); }
/* Posição guardada de antes não é onde a pessoa estava: diz que é a última conhecida. */
function _gpsAntigoTxt(g){
  if(!g||!g.cache) return '';
  var h=''; try{ if(g.em) h=', '+_agFormatDateTime(new Date(g.em)); }catch(e){}
  return ' (última posição conhecida'+h+')';
}
function _carimboTSV(c,recDate,recHora){
  if(!c) return '';
  var p=[], _ev=_carimboQuando(c,recDate,recHora);
  if(_ev) p.push('Evento '+_ev);
  if(c.data) p.push('Registrado '+c.data);
  if(c.clima){ var cl=c.clima; p.push('Clima('+(String(cl.fonte||'').indexOf('estacao')===0?'estação':'modelo')+') '+(cl.temp!=null?_climaNum(cl.temp,2)+' °C':'')+(cl.umidade!=null?' UR '+_climaNum(cl.umidade,2)+'%':'')+(cl.vpd!=null?' VPD '+_climaNum(cl.vpd,2):'')+(cl.vento!=null?' vento '+_climaNum(cl.vento,2)+' km/h':'')+(cl.chuva!=null?' chuva '+_climaNum(cl.chuva,2)+' mm':'')); }
  else if(c.climaPendente) p.push('Clima pendente');
  if(c.ndvi&&c.ndvi.ndvi!=null) p.push('NDVI '+_climaNum(c.ndvi.ndvi,3)+(c.ndvi.ndre!=null?' NDRE '+_climaNum(c.ndvi.ndre,3):'')+(c.ndvi.data?' ('+c.ndvi.data+')':''));
  /* as duas coordenadas, separadas — ver o comentário em carimboHtml */
  if(c.centro&&c.centro.length===2) p.push('Estudo '+c.centro[0]+','+c.centro[1]);
  if(c.gps) p.push('Avaliador '+c.gps.lat+','+c.gps.lng+(c.gps.acc?(' ±'+Math.round(c.gps.acc)+'m'):'')+_gpsAntigoTxt(c.gps));
  return p.length?('  carimbo\t'+p.join('\t')):'';
}
/* Mesmo critério do clima da página e do ▶ Iniciar (UR 50–90, vento ≤ 10,
   15–30 °C, sem chuva). Só temp < 30, UR > 50 e vento < 10 punha "Janela Ideal
   BPL" com chuva e UR 96% (testadores 26/12, B4). Medição manual vence o
   modelo; a chuva fica a do carimbo. */
function _carimboJanela(cl,ap,study){
  var co=ap&&ap.condicoes, h={temp:cl.temp,ur:cl.umidade,vento:cl.vento,chuva:cl.chuva}, manual=false;
  if(co){ [['temp','temp'],['umidade','ur'],['vento','vento']].forEach(function(k){
    var v=co[k[0]]; if(v!=null&&v!==''&&(!co.fonte||!co.fonte[k[0]]||co.fonte[k[0]]==='manual')){ var n=parseFloat(String(v).replace(',','.')); if(isFinite(n)){ h[k[1]]=n; manual=true; } } }); }
  if(h.temp==null||h.ur==null||h.vento==null) return null;
  /* Com janela declarada no protocolo, vale a do protocolo (como a régua). */
  var Lp=(typeof _aplLimitesEstudo==='function')?_aplLimitesEstudo(study):null;
  var r=(!(Lp&&Lp.protocolo)&&typeof window!=='undefined'&&typeof window.agClimaAvaliarHora==='function')?window.agClimaAvaliarHora(h):null;
  if(!r){ var L=Lp||{ventoMax:10,urMin:50,urMax:90,tempMin:15,tempMax:30,chuvaMax:0.2}, f=[];
    if(h.vento>L.ventoMax) f.push('vento '+_climaNum(h.vento)+' km/h');
    if(h.ur<L.urMin||h.ur>L.urMax) f.push('UR '+_climaNum(h.ur)+' %');
    if(h.temp<L.tempMin||h.temp>L.tempMax) f.push('temp '+_climaNum(h.temp)+' °C');
    if(h.chuva!=null&&h.chuva>L.chuvaMax) f.push('chuva '+_climaNum(h.chuva)+' mm');
    r={ok:!f.length,falhas:f}; }
  r.manual=manual; return r;
}
function carimboHtml(c,recDate,recHora,ap,study){
  if(!c) return '';
  var p=[];
  /* Primeiro o DIA DO ENSAIO — é o que o relatório e o auditor procuram. A hora
     do registro fica atrás, escrita como registro, para não se passar por ela. */
  var _ev=_carimboQuando(c,recDate,recHora);
  if(_ev) p.push(ic('calendar',12)+' '+esc(_ev)+(c.data?('<span style="color:var(--gp-text-3,#8a948e)"> · registrado '+esc(c.data)+'</span>'):''));
  else if(c.data) p.push(ic('calendar',12)+' registrado '+esc(c.data));
  if(c.clima){ var cl=c.clima, s=ic('thermo',12)+' '+(cl.temp!=null?_climaNum(cl.temp)+' °C':'—');
    if(cl.umidade!=null)s+=' · '+ic('droplet',12)+Math.round(cl.umidade)+'%';
    if(cl.vpd!=null)s+=' · '+ic('gauge',12)+'VPD '+_climaNum(cl.vpd,2);
    if(cl.vento!=null)s+=' · '+ic('wind',12)+_climaNum(cl.vento)+' km/h';
    if(cl.chuva!=null)s+=' · '+ic('rain',12)+_climaNum(cl.chuva)+' mm';
    
    var _jn=_carimboJanela(cl,ap,study);
    var bplBadge = _jn
      ? (_jn.ok ? ' <span class="bpl-ok" style="font-weight:700">Janela Ideal BPL'+(_jn.manual?' (medição manual)':'')+'</span>'
               : ' <span class="bpl-bad" style="font-weight:700">Fora da Janela: '+esc(_jn.falhas.join(' · '))+(_jn.manual?' (medição manual)':'')+'</span>')
      : '';
      
    var _src=(cl.fonte&&cl.fonte.indexOf('estacao')===0)?'estação':'modelo';
    /* BPL/ISO27001: deixa explícito quando o clima é o RESUMO HISTÓRICO do dia do evento
       (data passada) e não uma leitura ao vivo — evidência honesta, sem induzir a erro. */
    /* Diz o que o número É. "Histórico do dia" é a MÉDIA de 24 h; leitura do
       instante é outra coisa e não pode ser apresentada como se fosse a mesma
       evidência. Quando a amostra não caiu exatamente na hora pedida, a
       defasagem sai escrita — é ela que um auditor vai querer ver. */
    var _dataTxt=cl.data?(' '+esc((typeof isoToBR==='function'?isoToBR(cl.data):cl.data))):'';
    var _diaTxt='';
    if(cl.histor && cl.instante){
      var _def=(cl.defasagem_s!=null && cl.defasagem_s>120)?(' ±'+Math.round(cl.defasagem_s/60)+' min'):'';
      _diaTxt=' · leitura de'+_dataTxt+(cl.hora?(' às '+esc(cl.hora)):'')+_def;
    }else if(cl.histor){
      _diaTxt=' · média do dia'+_dataTxt;
    }
    p.push(s+' ('+_src+')'+_diaTxt+bplBadge); }
  else if(c.climaPendente) p.push(ic('thermo',12)+' Clima pendente');
  if(c.ndvi&&c.ndvi.ndvi!=null) p.push(ic('sat',12)+' NDVI '+_climaNum(c.ndvi.ndvi,2)+(c.ndvi.ndre!=null?' · NDRE '+_climaNum(c.ndvi.ndre,2):'')+(c.ndvi.data?' ('+esc(c.ndvi.data)+')':''));
  /* DUAS coordenadas, e elas respondem perguntas diferentes:
       centro  = onde o ENSAIO está — o centro da quadra desenhada no mapa;
       gps     = onde o AVALIADOR estava quando registrou, lido do aparelho.
     Antes saía uma só, com o centro entrando disfarçado quando o GPS falhava —
     e aí a folha dizia "estive lá" mostrando uma coordenada de cadastro. Agora
     saem separadas, e a DISTÂNCIA entre elas vai junto: é ela que diz se a
     pessoa estava mesmo na parcela. */
  var _distM=function(la1,lo1,la2,lo2){
    try{ return measureDistance([la1,lo1],[la2,lo2]); }catch(e){ return null; }
  };
  var _temCtr=(c.centro&&c.centro.length===2);
  if(_temCtr) p.push(ic('pin',12)+' Estudo '+c.centro[0].toFixed(5)+', '+c.centro[1].toFixed(5));
  if(c.gps){
    var _g=ic('pin',12)+' Avaliador '+c.gps.lat.toFixed(5)+', '+c.gps.lng.toFixed(5)+(c.gps.acc?' ±'+Math.round(c.gps.acc)+'m':'')+_gpsAntigoTxt(c.gps);
    if(_temCtr){
      var _d=_distM(c.centro[0],c.centro[1],c.gps.lat,c.gps.lng);
      if(_d!=null) _g+=' · '+(_d<1000?(Math.round(_d)+' m'):( (Math.round(_d/100)/10)+' km'))+' da quadra';
    }
    p.push(_g);
  }
  if(!p.length) return '';
  return '<div style="font-size:11px;color:var(--gp-text-2,#5a6b61);margin-top:6px;line-height:1.8;border-top:1px dashed var(--gp-line,#d2dcd5);padding-top:6px">'+p.join(' · ')+'</div>';
}

function saveAplicacao(_pre){
  /* _pre: motivo do registro tardio já digitado no formulário do app; na volta
     as confirmações já respondidas não se repetem. */
  _pre=(_pre&&typeof _pre==='object')?_pre:null;
  if(_bloqueadoPorFinalizacao(curV,curSid)) return;
  var q=data[curV],study=(q.estudos||[]).find(function(s){return s.id===curSid});
  if(!study)return;
  study=normalizeStudy(study);
  var isNew=(editingAplId==="__new__");
  var ap=isNew?draftAp:study.aplicacoes.find(function(a){return a.id===editingAplId});
  if(!ap)return;
  try{ var _cp=(typeof _aplCondProblemas==='function')?_aplCondProblemas():[]; if(_cp.length){ alert('Condições da aplicação não gravadas:\n\n• '+_cp.join('\n• ')+'\n\nCorrija e salve de novo.'); return; } }catch(e){}
  var _base=(_aplBase && _aplBase.id===ap.id)?_aplBase:JSON.parse(JSON.stringify(ap));
  var _cor=!!(!isNew && _aplReopen && _aplReopen.id===ap.id), _motivo=_cor?_aplReopen.motivo:'';
  /* Equipamento Pendente, fora de uso ou em manutenção: o aviso ficava só na
     linha da ficha e a aplicação gravava calada (testadores 26/12, B11). */
  if(!(_pre&&_pre.equipOk) && typeof equipEstadoEscolhido==='function'){
    var _eqE=equipEstadoEscolhido();
    if(_eqE && _eqE.geral!=='apto' && _eqE.geral!=='atencao'){
      if(!confirm('Equipamento '+_eqE.nome+': '+_eqE.rotulo+' ('+(_eqE.motivos||[]).join('; ')+'). Registrar a aplicação com ele assim mesmo? O estado fica gravado na aplicação.')) return;
      _pre=Object.assign({},_pre||{},{equipOk:true});
    }
  }
  /* Aplicação REGISTRADA com data no futuro é digitação errada (o planejado é a
     agenda). Avisa antes de gravar; quem confirma segue — o forense ainda aponta. */
  var _novaData=document.getElementById("aeData").value;
  try{ var _hj=todayISO(); if(_novaData && _hj && _novaData>_hj && !_pre && !confirm('A data da aplicação ('+(isoToBR(_novaData)||_novaData)+') está no futuro.\n\nUma aplicação registrada é algo que já aconteceu. Gravar mesmo assim?')) return; }catch(e){}
  /* Hora de hoje ainda por vir (06:25 gravado às 06:23) é o mesmo engano da
     data no futuro, só que no relógio. Tolera 5 minutos de relógio adiantado. */
  try{
    var _novaHora=(document.getElementById("aeHora")||{}).value||'';
    if(_novaData && _novaHora && _novaData===todayISO()){
      var _ag=String(_agNowHHMM()||'').split(':'), _agMin=(+_ag[0])*60+(+_ag[1]), _hm=String(_novaHora).split(':'), _apMin=(+_hm[0])*60+(+_hm[1]||0);
      if(isFinite(_apMin) && _apMin>_agMin+5 && !_pre && !confirm('A hora da aplicação ('+_novaHora+') ainda não chegou: agora são '+_agNowHHMM()+'.\n\nUma aplicação registrada é algo que já aconteceu. Gravar mesmo assim?')) return;
    }
  }catch(e){}
  /* Avaliação com nota lançada ANTES da 1ª aplicação vira leitura prévia (sem
     % de controle nem letras). Isso mudava o resultado em silêncio: avisa
     antes e deixa uma linha na trilha. */
  var _viraPrevia=[], _deixaPrevia=[];
  try{
    var _quando=function(d,h){ return String(d||'')+' '+String(h||'99:99'); };
    var _apQ=_quando(_novaData, (document.getElementById("aeHora")||{}).value||(ap.inicio&&ap.inicio.hora)||'');
    var _antesDeOutra=(study.aplicacoes||[]).some(function(o){ return o && o!==ap && o.id!==ap.id && o.data && _quando(o.data,o.hora)<=_apQ; });
    var _primAnt=(study.aplicacoes||[]).filter(function(o){ return o && o!==ap && o.id!==ap.id && o.data; }).map(function(o){ return _quando(o.data,o.hora); }).sort()[0]||'';
    if(_novaData && !_antesDeOutra){
      (study.avaliacoes||[]).forEach(function(av,ix){
        if(!av||!av.data) return;
        var temNota=Object.keys(av.notas||{}).some(function(k){ var r=av.notas[k]||{}; return Object.keys(r).some(function(c){ return r[c]!=null && String(r[c])!==''; }); });
        if(!temNota) return;
        /* Leitura do MESMO dia sem hora não vira prévia: pode ter sido de manhã,
           antes de pulverizar, ou o 0 DAA. A análise (_avEhPrevia) não presume e
           pergunta; aqui a trilha dizia "virou prévia" e a tela seguia com % de
           controle e letras (CAMPO-04, 07/12). Marcada "Prévia", vale a marca. */
        if(!av.hora && String(av.data)===String(_novaData) && String(av.tipo||'')!=='Prévia') return;
        var avQ=_quando(av.data,av.hora||'00:00');
        /* era depois da 1ª aplicação de antes (ou não havia nenhuma) e agora fica antes desta */
        if(avQ<_apQ && (!_primAnt || avQ>=_primAnt)) _viraPrevia.push(av);
      });
      /* O caminho oposto: avaliação marcada "Prévia" de data DEPOIS desta, que
         passa a ser a 1ª aplicação. Ela deixa de ser prévia e ganha % de
         controle e letras (_avEhPrevia). Mudava em silêncio (TESTE-MCP-01,
         rodada de confirmação de 23/12). */
      (study.avaliacoes||[]).forEach(function(av){
        if(!av||!av.data||String(av.tipo||'')!=='Prévia') return;
        if(!(String(av.data)>String(_novaData))) return;
        if(_primAnt && _quando(av.data,av.hora||'00:00')>=_primAnt) return; /* já não era prévia */
        _deixaPrevia.push(av);
      });
    }
    if(_viraPrevia.length && !_pre && !confirm(_viraPrevia.length+' '+_nP(_viraPrevia.length,'avaliação com notas fica','avaliações com notas ficam')+' antes desta aplicação e '+_nP(_viraPrevia.length,'passa','passam')+' a ser leitura prévia, sem % de controle nem letras:\n• '+
        _viraPrevia.map(function(av){ return (isoToBR(av.data)||av.data)+(av.hora?(' '+av.hora):''); }).join('\n• ')+'\n\nConfira a data e a hora. Gravar mesmo assim?')) return;
    if(_deixaPrevia.length && !_pre && !confirm(_deixaPrevia.length+' '+_nP(_deixaPrevia.length,'avaliação marcada Prévia fica','avaliações marcadas Prévia ficam')+' depois desta aplicação e '+_nP(_deixaPrevia.length,'deixa','deixam')+' de ser prévia: '+_nP(_deixaPrevia.length,'passa','passam')+' a ter % de controle e letras:\n• '+
        _deixaPrevia.map(function(av){ return (isoToBR(av.data)||av.data)+(av.hora?(' '+av.hora):''); }).join('\n• ')+'\n\nConfira a data da aplicação. Gravar mesmo assim?')) return;
  }catch(e){ _viraPrevia=[]; _deixaPrevia=[]; }
  /* Aplicação nova de outro dia é registro tardio: a BPL pede o porquê
     (rodada de 21/12). Fica na linha da trilha, como o motivo da correção. */
  var _motTardio='';
  try{
    if(isNew && _novaData && _novaData<todayISO()){
      _motTardio=String((_pre&&_pre.tardio)||'').trim();
      if(!_motTardio){
        _formulario({titulo:'Registro tardio', sub:'A aplicação é de '+(isoToBR(_novaData)||_novaData)+', não de hoje. A BPL pede o motivo.', ok:'Registrar',
          campos:[{id:'m', rotulo:'Motivo do registro tardio', tipo:'textarea', obrigatorio:true}]},
          function(v){ var p=Object.assign({},_pre||{},{tardio:v.m}); setTimeout(function(){ saveAplicacao(p); },0); return ''; });
        return;
      }
    }
  }catch(e){}
  ap.data=_novaData;
  /* Corrigir a data corrige também o carimbo do ▶/⏹: início e fim são da mesma
     aplicação; deixá-los no dia antigo fazia o registro discordar de si mesmo. */
  if(ap.data){ if(ap.inicio&&ap.inicio.data&&ap.inicio.data!==ap.data){ ap.inicio.data=ap.data; _climaVence(ap.inicio); } if(ap.fim&&ap.fim.data&&ap.fim.data!==ap.data){ ap.fim.data=ap.data; _climaVence(ap.fim); } }
  var _ah=document.getElementById("aeHora");
  if(_ah && _ah.value) ap.hora=_ah.value; else delete ap.hora;
  if(!ap.hora && ap.inicio && ap.inicio.hora) ap.hora=ap.inicio.hora;
  _aplInicioAcompanha(ap,_base); _aplPosVence(ap,_base);
  var bbchEl=document.getElementById("aeBBCH");
  ap.bbch=bbchEl?bbchEl.value:"";
  ap.obs=document.getElementById("aeObs").value.trim();
  if(_aplObsResolvida&&_aplObsResolvida.id===ap.id&&ap.obsConflito){
    delete ap.obsConflito;
    logStudyAuditInObject(study,'Observação em conflito',(_aplObsResolvida.junta?'Observações juntadas: "'+ap.obs+'"':'Observação descartada: "'+_aplObsResolvida.txt+'"')+' (aplicação de '+(isoToBR(ap.data)||ap.data||'')+').',{aplicacao:ap.id});
  }
  _aplObsResolvida=null;
  try{ var _cond=_aplCondLer(); if(_cond) ap.condicoes=_cond; else delete ap.condicoes; }catch(e){}
  /* A CONFERÊNCIA VIRA REGISTRO. Não basta ter avisado na tela: quem audita
     depois precisa ver qual janela valia, o que de fato ocorreu, e o motivo do
     desvio. Sem janela declarada, `janelaRegistro` devolve nulo e o campo nem
     existe — estudo antigo continua exatamente como estava. */
  try{
    var _jr=janelaRegistro(study, ap, (_janelaCtx&&_janelaCtx.clima)||_aplCondClima(ap.condicoes)||null);
    if(_jr) ap.janela=_jr; else delete ap.janela;
  }catch(e){}

  var action = isNew ? 'Registro de Aplicação' : (_cor ? 'Correção de Aplicação' : 'Edição de Aplicação');
  var details = '', _mud=null;
  if(isNew) {
    details = 'APL registrada para a data ' + (isoToBR(ap.data)||ap.data) + (ap.hora ? ' às ' + ap.hora : '') + (ap.bbch ? ' (BBCH ' + ap.bbch + ')' : '');
    var _ct=_aplCondTexto(ap.condicoes); if(_ct) details += ' · ' + _ct;
  } else {
    _mud = _aplDiff(_base, ap);
    details = _aplDiffTexto(_mud); /* o motivo sai na linha própria da trilha (entry.motivo), uma vez só */
    /* Qual aplicação: com duas ou mais, a linha não dizia (testadores 26/12, E5). */
    try{ var _ix=(study.aplicacoes||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||'')); }).indexOf(ap);
      details = 'APL '+(_ix>=0?(_ix+1)+' ':'')+'de '+(isoToBR(ap.data)||ap.data||'sem data')+': '+details; }catch(e){}
  }
  _aplBase=null; _aplReopen=null;
  
  if(isNew){
    study.aplicacoes.push(ap);
    draftAp=null;
  }
  /* §7.4 — a memória se deriva do estudo ao salvar, para que registrar a aplicação no
     campo não deixe a aplicação sem nenhum registro do que foi preparado. Só quando
     ainda não há nenhuma: nunca por cima de uma conferida na calculadora. */
  /* Arena: o que foi para cada pote, com o peso de pellet que valia no dia. */
  try{ if(isQuadraLab(curV) && studyMetodo(study,curV)==='granulado' && !ap.doseArena){ ap.doseArena=arenaDoseTabela(study,curV); } }catch(e){}
  try{
    var _memAuto=aplicacaoMemoriaAuto(study, curV, ap);
    if(_memAuto){
      ap.memoriaCalculo=_memAuto;
      logStudyAuditInObject(study,'aplicacao.memoriaCalculo',
        'Memória de cálculo derivada do estudo ao salvar a aplicação '+((ap.data&&isoToBR(ap.data))||ap.data||ap.id),
        {aplicacao:ap.id, origem:'derivada', motor:_memAuto.motor, motorVersao:_memAuto.motorVersao});
    }
  }catch(e){}
  /* A baixa em lote vem DEPOIS da memória e vale para qualquer memória — derivada
     ou conferida na calculadora. Ela nunca impede o salvamento: o que não pôde ser
     baixado fica gravado como aviso na própria aplicação. */
  var _bx=null; try{ _bx=aplicacaoBaixarLotes(study, curV, ap); }catch(e){}
  /* carimbo antigo, sem a data do evento: era a que estava gravada */
  if(ap.carimbo && ap.carimbo.dataEvento===undefined && !isNew){ ap.carimbo.dataEvento=_base.data||null; ap.carimbo.horaEvento=_base.hora||null; }
  if(!ap.carimbo) carimbar(curV,curSid,ap.id,'apl',ap.data,ap.hora);
  else _recarimbaEvento(curV,curSid,ap.id,'apl',ap.data,ap.hora);
  ap._ts=_agoraTS(ap._ts); /* carimbo: no merge, a edição mais nova vence */
  if(_cor) logStudyAuditInObject(study, action, details, {motivo:_motivo, mudancas:_mud, total_mudancas:(_mud||[]).length});
  else if(_mud) logStudyAuditInObject(study, action, details, {mudancas:_mud, total_mudancas:_mud.length});
  else logStudyAuditInObject(study, action, details, _motTardio?{motivo:'Registro tardio: '+_motTardio}:undefined);
  if(_viraPrevia.length) logStudyAuditInObject(study, 'Leitura prévia',
    _viraPrevia.length+' '+_nP(_viraPrevia.length,'avaliação com notas ficou','avaliações com notas ficaram')+' antes da aplicação de '+(isoToBR(ap.data)||ap.data)+(ap.hora?(' às '+ap.hora):'')+
    ' e '+_nP(_viraPrevia.length,'passou','passaram')+' a ser leitura prévia (sem % de controle nem letras): '+
    _viraPrevia.map(function(av){ return (isoToBR(av.data)||av.data)+(av.hora?(' '+av.hora):''); }).join(', ')+'.', {aplicacao:ap.id});
  if(_deixaPrevia.length) logStudyAuditInObject(study, 'Leitura prévia',
    _deixaPrevia.length+' '+_nP(_deixaPrevia.length,'avaliação marcada Prévia ficou','avaliações marcadas Prévia ficaram')+' depois da aplicação de '+(isoToBR(ap.data)||ap.data)+(ap.hora?(' às '+ap.hora):'')+
    ' e '+_nP(_deixaPrevia.length,'deixou','deixaram')+' de ser prévia (passa'+(_deixaPrevia.length===1?'':'m')+' a ter % de controle e letras): '+
    _deixaPrevia.map(function(av){ return (isoToBR(av.data)||av.data)+(av.hora?(' '+av.hora):''); }).join(', ')+'.', {aplicacao:ap.id});
  save();
  _stxToast((_cor?'✓ Correção salva na trilha':'✓ Aplicação salva!')+
    (_bx&&(_bx.avisos||[]).some(function(x){ return x.causa==='repetida'; })?' Baixa em lote não repetida: veja o aviso na aplicação.':''));
  if(typeof updateTodayBadge==='function') updateTodayBadge();
  if(typeof updateAgendaBadge==='function') updateAgendaBadge();
  closeEventEdit();
  openStudyDetail(curV,curSid);
}
