/* Agracta — Clima como página, na mesa.
 *
 * O clima já existia: um cartão flutuante sobre o mapa, com as condições de
 * agora e cinco dias de previsão. É o certo no celular — de relance, no
 * talhão. Na mesa, quem está decidindo QUANDO aplicar precisa de mais do que
 * um relance: quanto choveu no mês, como a umidade andou, quais estações
 * existem por perto e que horas de amanhã servem.
 *
 * ESTA PÁGINA NÃO INVENTA DADO. Cada bloco diz de onde veio o número, porque
 * aqui convivem três naturezas diferentes e confundi-las seria o erro grave:
 *
 *   MEDIDO     estação Ecowitt — sensor no campo, agora.
 *   PREVISTO   Open-Meteo — modelo, para frente no tempo.
 *   REANÁLISE  Open-Meteo — modelo, para trás no tempo. Não é a medição do
 *              que ocorreu na quadra; é a melhor reconstrução do modelo.
 *
 * As horas de molhamento são ESTIMATIVA, e a regra aparece na tela: horas com
 * umidade relativa ≥ 90 %. Não existe sensor de molhamento foliar aqui, e
 * chamar de "medido" um limiar de UR seria dar autoridade de sensor a uma
 * conta.
 *
 * A janela de aplicação desta página é PROSPECTIVA (as próximas 48 h) e usa
 * limites genéricos de recomendação. Ela não substitui a janela DECLARADA de
 * um protocolo: essa vive no estudo e é conferida pelo JanelaCore, que compara
 * o declarado com o ocorrido. Quando as duas discordarem, quem manda é o
 * protocolo — e a tela diz isso.
 *
 * Só na mesa: no celular o cartão flutuante continua sendo a porta.
 */
(function(w){
'use strict';
var d=w.document, estado=null;

/* ---------------------------------------------------------------- cores ---
   Séries conferidas pelo validador de paleta nos dois temas (banda de
   luminosidade, croma, separação para daltonismo e contraste com a
   superfície). Verde e azul nunca dividem o mesmo gráfico — chuva e umidade
   têm cada uma o seu, e a temperatura usa o par vermelho/azul. */
var COR={
  claro:{quente:'#c0392b',frio:'#2563eb',umidade:'#16805b'},
  escuro:{quente:'#e4695c',frio:'#5a95e0',umidade:'#3aa676'}
};
function cores(){ return d.documentElement.classList.contains('light')?COR.claro:COR.escuro; }

function e(x){ return String(x==null?'':x).replace(/[&<>"']/g,function(c){
  return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
/* A tela é em português; o arquivo exportado sai no idioma escolhido ao lado
   dos botões. LG só muda enquanto o gráfico do arquivo é desenhado. */
var LG='pt',MES_EN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function n(v,dec){
  if(v==null||v===''||!isFinite(Number(v)))return '—';
  var s=Number(v).toFixed(dec==null?1:dec);return LG==='en'?s:s.replace('.',',');
}
function dia(iso){ if(!/^\d{4}-\d{2}-\d{2}/.test(iso||''))return '—'; return LG==='en'?MES_EN[+iso.slice(5,7)-1]+' '+(+iso.slice(8,10)):iso.slice(8,10)+'/'+iso.slice(5,7); }
function hora(iso){ var t=String(iso||'').split('T')[1]||''; return t.slice(0,5); }
/* isFinite(null) é verdadeiro: dia sem dado entrava como 0 na média e no gráfico. */
function tem(v){ return v!=null&&v!==''&&isFinite(v); }
function soma(xs){ return xs.reduce(function(a,b){return a+(tem(b)?Number(b):0);},0); }
function media(xs){ var v=xs.filter(tem); return v.length?soma(v)/v.length:null; }

/* -------------------------------------------------------------- gráficos ---
   SVG inline, sem biblioteca: são três formas simples e o app não carrega
   pacote de gráfico. Cada marca leva <title> e rótulo acessível, e a tabela
   completa fica a um clique — cor sozinha nunca é a única leitura. */
/* Escala com passos redondos (1, 2, 2,5, 5 × 10^k): dividir o máximo em quatro
   dava marcas como 9, 19, 28 mm. */
function escala(lo,hi,marcas){
  var bruto=Math.abs(hi-lo)/Math.max(1,marcas||4)||1,p=Math.pow(10,Math.floor(Math.log10(bruto))),f=bruto/p;
  var passo=(f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p;
  var a=Math.floor(lo/passo+1e-9)*passo,b=Math.ceil(hi/passo-1e-9)*passo;if(b<=a)b=a+passo;
  return {lo:a,hi:b,passo:passo};
}
function eixoY(lo,hi,y,largura,fmt,passo){
  var out='',k=passo?Math.round((hi-lo)/passo):4;
  for(var i=0;i<=k;i++){
    var v=lo+(hi-lo)*i/k;
    out+='<line x1="46" x2="'+largura+'" y1="'+y(v)+'" y2="'+y(v)+'" class="cp-grid"/>'+
         '<text x="40" y="'+(y(v)+4)+'" text-anchor="end">'+e(fmt?fmt(v):n(v,(passo&&passo%1)?1:0))+'</text>';
  }
  return out;
}
function rotulosX(dias,x){
  var passo=Math.max(1,Math.ceil(dias.length/6)),out='';
  dias.forEach(function(t,i){
    if(i%passo&&i!==dias.length-1)return;
    out+='<text x="'+x(i)+'" y="192" text-anchor="middle">'+e(dia(t))+'</text>';
  });
  return out;
}
function barras(dias,vals,cor,unidade,titulo){
  if(!dias.length)return vazio('Sem série para o período.');
  var esc_=escala(0,Math.max(1,Math.max.apply(null,vals.map(function(v){return isFinite(v)?v:0;})))),hi=esc_.hi;
  var L=700,y=function(v){return 170-(v/hi)*140;},x=function(i){return 52+(i+0.5)*((L-60)/dias.length);};
  var lg=(L-60)/dias.length, bw=Math.max(3,lg-2); /* 2px de respiro entre barras */
  var svg='<svg class="cp-svg" viewBox="0 0 '+L+' 200" role="img" aria-label="'+e(titulo)+'"><title>'+e(titulo)+'</title>'+
    eixoY(0,hi,y,L-8,null,esc_.passo)+rotulosX(dias,x)+'<text x="46" y="18" class="cp-unid">'+e(unidade)+'</text>';
  dias.forEach(function(t,i){
    var v=isFinite(vals[i])?vals[i]:0, alt=Math.max(v>0?2:0,170-y(v));
    if(!alt)return;
    svg+='<rect x="'+(x(i)-bw/2)+'" y="'+(170-alt)+'" width="'+bw+'" height="'+alt+'" rx="2" fill="'+cor+'" tabindex="0" '+
      'aria-label="'+e(dia(t)+': '+n(v,1)+' '+unidade)+'"><title>'+e(dia(t)+' · '+n(v,1)+' '+unidade)+'</title></rect>';
  });
  return svg+'</svg>';
}
function linhas(dias,series,unidade,titulo){
  var todos=[];series.forEach(function(s){todos=todos.concat(s.vals.filter(tem));});
  if(!dias.length||!todos.length)return vazio('Sem série para o período.');
  var esc_=escala(Math.min.apply(null,todos),Math.max.apply(null,todos)),lo=esc_.lo,hi=esc_.hi;
  var L=700,y=function(v){return 170-((v-lo)/(hi-lo))*140;},x=function(i){return 52+(i+0.5)*((L-60)/dias.length);};
  var svg='<svg class="cp-svg" viewBox="0 0 '+L+' 200" role="img" aria-label="'+e(titulo)+'"><title>'+e(titulo)+'</title>'+
    eixoY(lo,hi,y,L-8,null,esc_.passo)+rotulosX(dias,x)+'<text x="46" y="18" class="cp-unid">'+e(unidade)+'</text>';
  series.forEach(function(s){
    var caminho='',antes=false;
    s.vals.forEach(function(v,i){
      if(!tem(v)){antes=false;return;}
      caminho+=(antes?' L ':' M ')+x(i)+' '+y(v);antes=true;
    });
    svg+='<path d="'+caminho+'" fill="none" stroke="'+s.cor+'" stroke-width="2" stroke-linejoin="round"/>';
    /* Rótulo direto na ponta: com duas séries, a identidade não fica só na cor. */
    for(var i=s.vals.length-1;i>=0;i--){ if(tem(s.vals[i])){
      svg+='<circle cx="'+x(i)+'" cy="'+y(s.vals[i])+'" r="4" fill="'+s.cor+'"/>'+
        '<text x="'+(x(i)-8)+'" y="'+(y(s.vals[i])-9)+'" text-anchor="end" class="cp-ponta">'+e(s.nome+' '+n(s.vals[i],0))+'</text>';
      break; } }
    s.vals.forEach(function(v,i){
      if(!isFinite(v))return;
      svg+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="7" fill="transparent" tabindex="0" '+
        'aria-label="'+e(s.nome+' em '+dia(dias[i])+': '+n(v,1)+' '+unidade)+'"><title>'+e(dia(dias[i])+' · '+s.nome+' '+n(v,1)+' '+unidade)+'</title></circle>';
    });
  });
  svg+='</svg>';
  if(series.length>1){
    svg+='<div class="cp-legenda">'+series.map(function(s){
      return '<span><i style="background:'+s.cor+'"></i>'+e(s.nome)+'</span>';}).join('')+'</div>';
  }
  return svg;
}
function rolar(t){ return '<div class="cp-rolagem">'+t+'</div>'; }
function vazio(t){ return '<p class="cp-vazio">'+e(t)+'</p>'; }
function cartao(rot,val,unid,nota){
  return '<div class="cp-num"><span>'+e(rot)+'</span><strong>'+val+(unid?'<small> '+e(unid)+'</small>':'')+'</strong>'+
    (nota?'<small class="cp-fonte">'+e(nota)+'</small>':'')+'</div>';
}

/* --------------------------------------------------------------- janela ---
   Limites genéricos de recomendação. Ficam visíveis na tela porque são um
   critério, não uma verdade: um protocolo pode declarar outros, e aí são os
   dele que valem. */
var LIMITES={ventoMax:10,urMin:50,urMax:90,tempMin:15,tempMax:30,chuvaMax:0.2};
/* O motivo não pode desmentir o limite: "vento 10 km/h" reprovado contra
   "≤ 10 km/h" era 10,4 arredondado. Quando o inteiro cai dentro do limite,
   mostra a casa decimal que o reprova. */
function motivo(v,min,max){
  var r=Math.round(v), dentro=(min==null||r>=min)&&(max==null||r<=max);
  return n(v,dentro?1:0);
}
function avaliarHora(h){
  var falhas=[];
  if(h.vento!=null&&h.vento>LIMITES.ventoMax)falhas.push('vento '+motivo(h.vento,null,LIMITES.ventoMax)+' km/h');
  if(h.ur!=null&&(h.ur<LIMITES.urMin||h.ur>LIMITES.urMax))falhas.push('UR '+motivo(h.ur,LIMITES.urMin,LIMITES.urMax)+' %');
  if(h.temp!=null&&(h.temp<LIMITES.tempMin||h.temp>LIMITES.tempMax))falhas.push('temp '+motivo(h.temp,LIMITES.tempMin,LIMITES.tempMax)+' °C');
  if(h.chuva!=null&&h.chuva>LIMITES.chuvaMax)falhas.push('chuva '+n(h.chuva,1)+' mm');
  return {ok:!falhas.length,falhas:falhas};
}
function horaSeguinte(iso){
  var p=String(iso||'').split('T'), hm=(p[1]||'').split(':'), hh=parseInt(hm[0],10);
  if(!isFinite(hh)) return iso;
  return p[0]+'T'+String((hh+1)%24).padStart(2,'0')+':'+(hm[1]||'00');
}
function janelas(horas){
  var out=[],atual=null;
  horas.forEach(function(h){
    var a=avaliarHora(h);
    /* `ate` é a última hora boa; `fim` é quando ela acaba. Uma hora só dava
       "08:00 às 08:00", janela de duração zero. */
    if(a.ok){ if(!atual){atual={de:h.t,ate:h.t};out.push(atual);} else atual.ate=h.t; atual.fim=horaSeguinte(h.t); }
    else atual=null;
  });
  return out;
}
w.agClimaJanelas=janelas;
/* O mesmo critério serve a aplicação: dois limites diferentes no app davam
   "ideal" num lugar e "fora" no outro para o mesmo céu. */
w.agClimaAvaliarHora=avaliarHora;
w.agClimaLimites=LIMITES;

/* ---------------------------------------------------------------- dados --- */
function coord(){
  try{ if(typeof w._climaMapCoord==='function'){var c=w._climaMapCoord();if(c)return c;} }catch(err){}
  return null;
}
function buscar(ll){
  var base='https://api.open-meteo.com/v1/forecast?latitude='+(+ll[0]).toFixed(4)+'&longitude='+(+ll[1]).toFixed(4)+
    '&timezone=America%2FSao_Paulo&temperature_unit=celsius&precipitation_unit=mm&wind_speed_unit=kmh';
  var agora=base+'&current=temperature_2m,relative_humidity_2m,precipitation,surface_pressure,wind_speed_10m,wind_direction_10m,vapour_pressure_deficit'+
    '&hourly=temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m'+
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max&forecast_days=7';
  var passado=base+'&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,relative_humidity_2m_mean,precipitation_sum'+
    '&hourly=relative_humidity_2m&past_days=30&forecast_days=1';
  var json=function(u){ return fetch(u).then(function(r){return r.json();}); };
  /* o proxy só atende quem está logado: proxyFetch (app.js) leva o token */
  var estacoes=(typeof w.proxyFetch==='function'?w.proxyFetch:fetch)((w.CLIMA_PROXY||'')+'/clima/estacoes').then(function(r){return r.json();}).catch(function(){return null;});
  return Promise.all([json(agora),json(passado),estacoes]);
}
/* A HORA DO OPEN-METEO É A DO LOCAL, SEM FUSO ("2026-12-20T06:00", pedida
   em America/Sao_Paulo). Date.parse lê esse texto no fuso do APARELHO: num
   aparelho em outro fuso (UTC, viagem) as horas "já passadas" eram outras e a
   tabela começava às 09:00 quando eram 06:20 no local (rodada 20/12, A18).
   O instante certo sai do deslocamento que a própria resposta informa. */
function instanteLocal(x,j){
  var off=j&&isFinite(j.utc_offset_seconds)?+j.utc_offset_seconds:null;
  if(off==null||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(x||'')))return Date.parse(x);
  return Date.parse(x+':00Z')-off*1000;
}
w.agClimaInstanteLocal=instanteLocal;
function horasDe(j){
  var h=(j&&j.hourly)||{},t=h.time||[],out=[],agora=Date.now();
  t.forEach(function(x,i){
    var ts=instanteLocal(x,j);
    if(!isFinite(ts)||ts<agora-3600000||ts>agora+48*3600000)return;
    out.push({t:x,temp:h.temperature_2m&&h.temperature_2m[i],ur:h.relative_humidity_2m&&h.relative_humidity_2m[i],
      chuva:h.precipitation&&h.precipitation[i],prob:h.precipitation_probability&&h.precipitation_probability[i],
      vento:h.wind_speed_10m&&h.wind_speed_10m[i]});
  });
  return out;
}
/* Molhamento: contagem de horas com UR ≥ 90 % no período. É estimativa, e a
   tela repete a regra ao lado do número. */
function molhamento(j){
  var h=(j&&j.hourly)||{},ur=h.relative_humidity_2m||[],t=h.time||[],agora=Date.now(),c=0;
  ur.forEach(function(v,i){ var ts=instanteLocal(t[i],j); if(isFinite(ts)&&ts<=agora&&isFinite(v)&&v>=90)c++; });
  return c;
}

/* ----------------------------------------------------------------- telas --- */
var ABAS=[['visao','Visão geral'],['previsao','Previsão'],['historico','Histórico'],['janela','Janela de aplicação'],['estacoes','Estações']];

function visao(){
  /* "Medido" só com a leitura da estação na mão; o modelo é sempre "Previsto". */
  var med=estado.medido, a=med||(estado.agora&&estado.agora.current)||{}, dd=(estado.passado&&estado.passado.daily)||{};
  var dias=(dd.time||[]).slice(0,30), chuva=(dd.precipitation_sum||[]).slice(0,30);
  var tmed=(dd.temperature_2m_mean||[]).slice(0,30), urmed=(dd.relative_humidity_2m_mean||[]).slice(0,30);
  var js=janelas(estado.horas), livre=js.length?js[0]:null;
  return '<div class="cp-linha">'+
    '<section class="cp-card cp-agora"><p class="cp-olho">'+(med?'Medido · estação '+e(estado.estacao.name||'')+(med.hora?' · '+e(med.hora):''):'Previsto · modelo Open-Meteo')+'</p>'+
      '<strong class="cp-temp">'+n(a.temperature_2m,1)+'<small>°C</small></strong>'+
      '<div class="cp-mini">'+
        cartao('Umidade relativa',n(a.relative_humidity_2m,0),'%')+
        cartao('Vento',n(a.wind_speed_10m,0),'km/h')+
        cartao(med?'Chuva hoje':'Chuva agora',n(a.precipitation,1),'mm')+
        cartao('VPD',n(a.vapour_pressure_deficit,2),'kPa')+
      '</div>'+
      '<p class="cp-fonte">'+(med?'Sensor da estação mais próxima do centro do mapa.':(estado.estacao?'Estação '+e(estado.estacao.name||'')+' sem leitura agora: o número é do modelo':'Sem estação no raio: o número é do modelo')+', para a coordenada do centro do mapa.')+'</p>'+
    '</section>'+
    '<section class="cp-card"><h3>Acumulados · últimos 30 dias</h3>'+
      '<div class="cp-mini">'+
        cartao('Precipitação',n(soma(chuva),1),'mm','soma das reanálises diárias')+
        cartao('Temperatura média',n(media(tmed),1),'°C')+
        cartao('Umidade média',n(media(urmed),0),'%')+
        cartao('Horas de molhamento',String(molhamento(estado.passado)),'h','estimativa: horas com UR ≥ 90 %')+
      '</div>'+
      '<p class="cp-fonte">Reanálise do modelo para esta coordenada — não é a medição do que ocorreu na quadra.</p>'+
    '</section></div>'+
    '<section class="cp-card"><h3>Precipitação diária · 30 dias</h3>'+graf('chuva',cores()).html+acoes('chuva')+'</section>'+
    '<section class="cp-card cp-janela-resumo"><h3>Janela de aplicação · próximas 48 h</h3>'+
      (livre?'<p class="cp-selo ok">Há janela: '+e(dia(livre.de)+' '+hora(livre.de))+' às '+e(hora(livre.fim||livre.ate))+'</p>'
            :'<p class="cp-selo ruim">Nenhuma hora das próximas 48 h atende aos limites.</p>')+
      '<p class="cp-fonte">Limites genéricos: vento ≤ '+LIMITES.ventoMax+' km/h · UR '+LIMITES.urMin+'–'+LIMITES.urMax+' % · '+
      LIMITES.tempMin+'–'+LIMITES.tempMax+' °C · sem chuva na hora. Um protocolo com janela declarada manda mais que estes.</p></section>';
}
function previsao(){
  var dd=(estado.agora&&estado.agora.daily)||{},t=dd.time||[];
  if(!t.length)return vazio('Previsão indisponível agora.');
  var linhas7=t.map(function(x,i){
    return '<tr><th scope="row">'+e(dia(x))+'</th><td>'+n(dd.temperature_2m_min[i],0)+'° / '+n(dd.temperature_2m_max[i],0)+'°</td>'+
      '<td>'+n(dd.precipitation_sum[i],1)+' mm</td><td>'+n(dd.precipitation_probability_max&&dd.precipitation_probability_max[i],0)+' %</td></tr>';
  }).join('');
  var horas=estado.horas.slice(0,24).map(function(h){
    return '<tr><th scope="row">'+e(hora(h.t))+'</th><td>'+n(h.temp,0)+' °C</td><td>'+n(h.ur,0)+' %</td><td>'+n(h.vento,0)+' km/h</td><td>'+n(h.chuva,1)+' mm</td></tr>';
  }).join('');
  return '<section class="cp-card"><h3>Sete dias</h3><p class="cp-olho">Previsto · modelo</p>'+
    rolar('<table class="cp-tab"><thead><tr><th scope="col">Dia</th><th scope="col">Mín / Máx</th><th scope="col">Chuva</th><th scope="col">Prob.</th></tr></thead><tbody>'+linhas7+'</tbody></table>')+'</section>'+
    '<section class="cp-card"><h3>Próximas 24 horas</h3>'+
    rolar('<table class="cp-tab"><thead><tr><th scope="col">Hora</th><th scope="col">Temp.</th><th scope="col">UR</th><th scope="col">Vento</th><th scope="col">Chuva</th></tr></thead><tbody>'+horas+'</tbody></table>')+'</section>';
}
/* Os gráficos do histórico, por chave: a tela usa as cores do tema; a
   exportação pede de novo com as do tema claro, porque sai em fundo branco. */
var TXT={
  pt:{temp:'Temperatura máxima e mínima diária',max:'Máxima (°C)',min:'Mínima (°C)',tempA:'Temperatura máxima e mínima diária dos últimos 30 dias',
      ur:'Umidade relativa média diária',urL:'UR média (%)',urA:'Umidade relativa média diária dos últimos 30 dias',
      chuva:'Precipitação diária',chuvaL:'Chuva diária (mm)',chuvaA:'Precipitação diária dos últimos 30 dias, em milímetros',
      periodo:function(a,b,y){return 'de '+a+' a '+b+'/'+y;},
      fonte:'Reanálise do modelo Open-Meteo para esta coordenada — não é a medição do que ocorreu na quadra.'},
  en:{temp:'Daily maximum and minimum temperature',max:'Maximum (°C)',min:'Minimum (°C)',tempA:'Daily maximum and minimum temperature over the last 30 days',
      ur:'Daily mean relative humidity',urL:'Mean RH (%)',urA:'Daily mean relative humidity over the last 30 days',
      chuva:'Daily precipitation',chuvaL:'Daily rain (mm)',chuvaA:'Daily precipitation over the last 30 days, in millimetres',
      periodo:function(a,b,y){return a+' to '+b+', '+y;},
      fonte:'Open-Meteo model reanalysis for this coordinate — not a measurement of what happened in the field.'}
};
function graf(chave,c){
  var T=TXT[LG],dd=(estado.passado&&estado.passado.daily)||{},t=(dd.time||[]).slice(0,30),f=function(k){return (dd[k]||[]).slice(0,30);};
  if(chave==='temp')return {titulo:T.temp,legenda:[{nome:T.max,cor:c.quente},{nome:T.min,cor:c.frio}],
    html:linhas(t,[{nome:'Máx',cor:c.quente,vals:f('temperature_2m_max')},{nome:'Mín',cor:c.frio,vals:f('temperature_2m_min')}],'°C',T.tempA)};
  if(chave==='ur')return {titulo:T.ur,legenda:[{nome:T.urL,cor:c.umidade}],
    html:linhas(t,[{nome:'UR',cor:c.umidade,vals:f('relative_humidity_2m_mean')}],'%',T.urA)};
  return {titulo:T.chuva,legenda:[{nome:T.chuvaL,cor:c.frio}],
    html:barras(t,f('precipitation_sum'),c.frio,'mm',T.chuvaA)};
}
function acoes(chave){
  var b=function(f,t){return '<button type="button" class="con-btn" data-cp="exp" data-graf="'+chave+'" data-fmt="'+f+'">'+t+'</button>';};
  var l=function(v,t,nome){var on=(estado.expLang||'pt')===v;return '<button type="button" data-cp="lang" data-lang="'+v+'" aria-pressed="'+on+'" title="'+nome+'">'+t+'</button>';};
  return '<div class="cp-exportar"><span class="cp-lang" role="group" aria-label="Idioma do arquivo">'+l('pt','PT','Arquivo em português')+l('en','EN','File in English')+'</span>'+
    b('png','PNG')+b('pptx','PowerPoint')+b('pdf','PDF')+'<span role="status" aria-live="polite"></span></div>';
}
function exportarGraf(b){
  var caixa=b.closest('.cp-exportar'),status=caixa&&caixa.querySelector('[role="status"]'),botoes=caixa?Array.from(caixa.querySelectorAll('button')):[];
  var fmt=b.dataset.fmt,lg=estado.expLang==='en'?'en':'pt',g,sub,nota,tmp=d.createElement('div');
  var t=(((estado.passado||{}).daily||{}).time||[]).slice(0,30);
  LG=lg;
  try{
    g=graf(b.dataset.graf,COR.claro);tmp.innerHTML=g.html;nota=TXT[lg].fonte;
    var periodo=t.length?TXT[lg].periodo(dia(t[0]),dia(t[t.length-1]),t[t.length-1].slice(0,4)):'';
    sub=[estado.local,estado.ll?n(estado.ll[0],4)+(lg==='en'?', ':'; ')+n(estado.ll[1],4):'',periodo].filter(Boolean).join(' · ');
  }finally{LG='pt';}
  var svg=tmp.querySelector('svg');
  if(!svg||!w.AgractaFiguras){ if(status)status.textContent='Este gráfico ainda não tem dados para exportar.'; return; }
  var pag=fmt==='pptx'||fmt==='pdf';
  var fig=w.AgractaFiguras.deSvg(svg,{titulo:g.titulo,subtitulo:sub,legenda:g.legenda,notas:pag?[]:[nota],semCabecalho:pag});
  botoes.forEach(function(x){x.disabled=true;}); if(status)status.textContent='Preparando o arquivo…';
  Promise.resolve().then(function(){
    return w.AgractaFiguras.exportar(fig,'Agracta-clima-'+b.dataset.graf+'-'+lg+'-'+(t.length?t[t.length-1]:''),fmt,{titulo:g.titulo,subtitulo:sub,rodape:[nota],idioma:lg});
  }).then(function(){ if(status)status.textContent='Arquivo pronto. Download iniciado.'; })
    .catch(function(err){ if(status)status.textContent=(err&&err.message)||'Não foi possível gerar o arquivo.'; })
    .finally(function(){ botoes.forEach(function(x){x.disabled=false;}); });
}
function historico(){
  var dd=(estado.passado&&estado.passado.daily)||{},t=(dd.time||[]).slice(0,30);
  if(!t.length)return vazio('Histórico indisponível agora.');
  var c=cores();
  var tabela=t.map(function(x,i){
    return '<tr><th scope="row">'+e(dia(x))+'</th><td>'+n(dd.temperature_2m_min[i],1)+'</td><td>'+n(dd.temperature_2m_max[i],1)+'</td>'+
      '<td>'+n(dd.relative_humidity_2m_mean[i],0)+'</td><td>'+n(dd.precipitation_sum[i],1)+'</td></tr>';
  }).join('');
  return '<p class="cp-olho">Reanálise · modelo, para trás no tempo</p>'+
    '<section class="cp-card"><h3>Temperatura · máxima e mínima</h3>'+graf('temp',c).html+acoes('temp')+'</section>'+
    '<section class="cp-card"><h3>Umidade relativa média</h3>'+graf('ur',c).html+acoes('ur')+'</section>'+
    '<section class="cp-card"><h3>Precipitação</h3>'+graf('chuva',c).html+acoes('chuva')+'</section>'+
    '<details class="cp-tabela"><summary>Ver a tabela destes 30 dias</summary>'+
      rolar('<table class="cp-tab"><thead><tr><th scope="col">Dia</th><th scope="col">Mín (°C)</th><th scope="col">Máx (°C)</th><th scope="col">UR (%)</th><th scope="col">Chuva (mm)</th></tr></thead><tbody>'+tabela+'</tbody></table>')+'</details>';
}
function janela(){
  var linhasH=estado.horas.slice(0,48).map(function(h){
    var a=avaliarHora(h);
    return '<tr class="'+(a.ok?'ok':'')+'"><th scope="row">'+e(dia(h.t)+' '+hora(h.t))+'</th>'+
      '<td>'+n(h.temp,0)+' °C</td><td>'+n(h.ur,0)+' %</td><td>'+n(h.vento,0)+' km/h</td><td>'+n(h.chuva,1)+' mm</td>'+
      '<td>'+(a.ok?'<span class="cp-selo ok">dentro</span>':'<span class="cp-selo ruim">'+e(a.falhas.join(' · '))+'</span>')+'</td></tr>';
  }).join('');
  var js=janelas(estado.horas);
  return '<section class="cp-card"><h3>Faixas que atendem aos limites</h3>'+
    (js.length?'<ul class="cp-faixas">'+js.map(function(j){
      return '<li><b>'+e(dia(j.de)+' · '+hora(j.de)+' às '+hora(j.fim||j.ate))+'</b></li>';}).join('')+'</ul>'
      :vazio('Nenhuma hora das próximas 48 h atende aos limites.'))+
    '<p class="cp-fonte">Limites genéricos de recomendação: vento ≤ '+LIMITES.ventoMax+' km/h · UR entre '+LIMITES.urMin+' e '+LIMITES.urMax+
    ' % · temperatura entre '+LIMITES.tempMin+' e '+LIMITES.tempMax+' °C · sem chuva na hora. '+
    'Leitura da previsão; a janela do protocolo, quando declarada, vale mais.</p></section>'+
    '<section class="cp-card"><h3>Hora a hora · 48 h</h3>'+rolar('<table class="cp-tab cp-horas"><thead><tr><th scope="col">Quando</th>'+
    '<th scope="col">Temp.</th><th scope="col">UR</th><th scope="col">Vento</th><th scope="col">Chuva</th><th scope="col">Situação</th></tr></thead><tbody>'+linhasH+'</tbody></table>')+'</section>';
}
function estacoes(){
  var lista=estado.estacoes||[];
  if(!lista.length)return vazio('Nenhuma estação Ecowitt respondeu. Sem elas, todo o clima desta página vem do modelo.');
  var ll=estado.ll;
  var linhasE=lista.map(function(s){
    var c=null;
    try{ c=(typeof w._climaStationCoord==='function')?w._climaStationCoord(s):null; }catch(err){}
    var km=(c&&ll&&typeof w._kmEntre==='function')?w._kmEntre(ll[0],ll[1],c[0],c[1]):null;
    return '<tr><th scope="row">'+e(s.name||s.mac||'Sem nome')+'</th><td>'+(c?e(n(c[0],3)+', '+n(c[1],3)):'sem coordenada')+'</td>'+
      '<td>'+(km==null?'—':e(n(km,1))+' km')+'</td>'+
      '<td>'+(estado.estacao&&estado.estacao.mac===s.mac?'<span class="cp-selo ok">em uso</span>':'')+'</td></tr>';
  }).join('');
  return '<section class="cp-card"><h3>Estações Ecowitt</h3><p class="cp-olho">Medido · sensor em campo</p>'+
    rolar('<table class="cp-tab"><thead><tr><th scope="col">Estação</th><th scope="col">Coordenada</th><th scope="col">Distância</th><th scope="col"></th></tr></thead><tbody>'+linhasE+'</tbody></table>')+
    '<p class="cp-fonte">A estação em uso é a mais próxima do centro do mapa. Fora do raio dela, o clima exibido passa a ser do modelo.</p></section>';
}

function pintar(){
  var ov=d.getElementById('climaPaginaOvl'); if(!ov||ov.hidden)return;
  var corpo=estado.erro?vazio(estado.erro)
    :(!estado.agora?'<p class="cp-vazio">Buscando clima…</p>'
    :{visao:visao,previsao:previsao,historico:historico,janela:janela,estacoes:estacoes}[estado.aba]());
  /* Mesmo topo de Agenda e Resultados: título, local embaixo, ✕ redondo e as
     seções em abas segmentadas. */
  ov.innerHTML='<section class="cp-shell"><header class="cp-head"><div><h1>Clima</h1>'+
      '<p class="cp-local">'+e(estado.local||'Local ativo')+(estado.ll?' · '+e(n(estado.ll[0],4)+', '+n(estado.ll[1],4)):'')+'</p></div>'+
      '<button type="button" class="ag-close cp-x" data-cp="fechar" aria-label="Fechar o clima" title="Fechar">✕</button></header>'+
    '<nav class="cp-seg" aria-label="Seções do clima">'+ABAS.map(function(a){
      return '<button type="button" class="'+(estado.aba===a[0]?'on':'')+'" data-cp="aba" data-aba="'+a[0]+'" aria-current="'+(estado.aba===a[0]?'page':'false')+'">'+a[1]+'</button>';
    }).join('')+'</nav><main>'+corpo+'</main></section>';
  if(w.agNavegacao)w.agNavegacao(ov,4,fechar);
}

function abrir(op){
  op=op||{};
  var ov=d.getElementById('climaPaginaOvl');
  if(!ov){
    ov=d.createElement('div');ov.id='climaPaginaOvl';ov.className='con-overlay cp-overlay';
    ov.setAttribute('role','dialog');ov.setAttribute('aria-label','Clima');
    d.body.appendChild(ov);
  }
  ov.hidden=false;
  /* O cartão pequeno do clima ficava aberto ATRÁS da página e o Esc fechava só
     ele (uso 7). A página substitui o cartão. */
  try{ var cp=d.getElementById('climaPanel'); if(cp&&cp.style.display==='block'&&typeof w.toggleClima==='function')w.toggleClima(); }catch(err){}
  var ll=op.ll||coord();
  var nome='';
  try{ nome=(w.LOCAIS&&w.localAtivo&&w.LOCAIS[w.localAtivo]&&w.LOCAIS[w.localAtivo].nome)||''; }catch(err){}
  estado={aba:(op.aba||'visao'),ll:ll,local:nome,horas:[],agora:null,passado:null,estacoes:null,estacao:null,erro:null};
  if(!ll){ estado.erro='Este local ainda não tem coordenada: desenhe uma quadra no mapa, ou use o GPS.'; pintar(); return; }
  pintar();
  buscar(ll).then(function(r){
    if(!estado)return;
    estado.agora=r[0]&&!r[0].error?r[0]:null;
    estado.passado=r[1]&&!r[1].error?r[1]:null;
    estado.estacoes=Array.isArray(r[2])?r[2]:[];
    estado.horas=horasDe(estado.agora);
    try{ estado.estacao=(typeof w._climaStationForCoord==='function'&&estado.estacoes.length)?w._climaStationForCoord(ll):null; }catch(err){}
    if(!estado.agora)estado.erro='Sem conexão para o clima agora. A previsão e o histórico precisam de internet.';
    pintar();
    lerEstacao(estado);
  }).catch(function(){ if(estado){estado.erro='Clima indisponível sem internet.';pintar();} });
}
/* A leitura de agora da estação, nos nomes que a tela usa. */
function lerEstacao(alvo){
  var st=alvo&&alvo.estacao; if(!st||!st.mac||typeof w.proxyFetch!=='function')return;
  w.proxyFetch((w.CLIMA_PROXY||'')+'/clima?mac='+encodeURIComponent(st.mac)).then(function(r){return r.json();}).then(function(x){
    if(estado!==alvo||!x||x.error)return;
    var v=function(o){return o&&o.value!=null?o.value:null;};
    if(v(x.temp)==null&&v(x.humidity)==null)return;
    alvo.medido={temperature_2m:v(x.temp),relative_humidity_2m:v(x.humidity),wind_speed_10m:v(x.wind_speed),precipitation:v(x.rain_day),vapour_pressure_deficit:v(x.vpd),hora:x.hora||x.time||''};
    pintar();
  }).catch(function(){});
}
function fechar(){ var ov=d.getElementById('climaPaginaOvl'); if(ov)ov.hidden=true; estado=null; }

d.addEventListener('click',function(ev){
  var b=ev.target.closest&&ev.target.closest('#climaPaginaOvl [data-cp]');
  if(!b||!estado)return;
  if(b.dataset.cp==='fechar')return fechar();
  if(b.dataset.cp==='exp')return exportarGraf(b);
  if(b.dataset.cp==='lang'){ estado.expLang=b.dataset.lang;
    d.querySelectorAll('#climaPaginaOvl [data-cp="lang"]').forEach(function(x){x.setAttribute('aria-pressed',String(x.dataset.lang===estado.expLang));}); return; }
  if(b.dataset.cp==='aba'){ estado.aba=b.dataset.aba; pintar(); var ov=d.getElementById('climaPaginaOvl'); if(ov)ov.scrollTop=0; }
});
d.addEventListener('keydown',function(ev){
  var ov=d.getElementById('climaPaginaOvl');
  if(!ov||ov.hidden||ev.key!=='Escape')return;
  ev.preventDefault();fechar();
});

w.abrirClimaPagina=abrir;
w.fecharClimaPagina=fechar;
w.agClimaPagina={abrir:abrir,fechar:fechar,janelas:janelas,limites:LIMITES,avaliarHora:avaliarHora,cores:COR};
})(window);
