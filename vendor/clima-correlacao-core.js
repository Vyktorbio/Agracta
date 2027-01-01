/* Clima × avaliações. Puro (sem tela, sem rede), para teste.

   A pergunta de campo é "o clima de cada intervalo explica quanto a doença ou
   a praga avançou nele?". Correlacionar o VALOR de cada avaliação com o clima
   mede sobretudo o tempo (a doença cresce de uma data para a outra, chova ou
   não). Por isso a unidade é o INTERVALO entre duas avaliações seguidas: a
   variação da média do tratamento nele contra a chuva acumulada, os dias com
   chuva, a temperatura média e a UR média do mesmo intervalo.

   Pearson mede relação linear; Spearman, relação monótona por postos, e resiste
   a um intervalo fora da curva. Os dois saem lado a lado com o n. */
(function(root){
'use strict';
function fin(v){return typeof v==='number'&&isFinite(v);}
function media(a){a=a.filter(fin);return a.length?a.reduce(function(s,v){return s+v;},0)/a.length:null;}
function soma(a){a=a.filter(fin);return a.length?a.reduce(function(s,v){return s+v;},0):null;}
function diaMs(iso){return Date.parse(String(iso).slice(0,10)+'T12:00:00Z');}

/* Beta incompleta regularizada (Numerical Recipes, fração contínua). */
function lnGama(x){
  var c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];
  var y=x,t=x+5.5;t-=(x+0.5)*Math.log(t);var s=1.000000000190015;
  for(var j=0;j<6;j++)s+=c[j]/++y;
  return -t+Math.log(2.5066282746310005*s/x);
}
function betacf(a,b,x){
  var qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;
  if(Math.abs(d)<1e-30)d=1e-30;d=1/d;var h=d;
  for(var m=1;m<=200;m++){
    var m2=2*m,aa=m*(b-m)*x/((qam+m2)*(a+m2));
    d=1+aa*d;if(Math.abs(d)<1e-30)d=1e-30;c=1+aa/c;if(Math.abs(c)<1e-30)c=1e-30;d=1/d;h*=d*c;
    aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));
    d=1+aa*d;if(Math.abs(d)<1e-30)d=1e-30;c=1+aa/c;if(Math.abs(c)<1e-30)c=1e-30;d=1/d;
    var del=d*c;h*=del;if(Math.abs(del-1)<3e-12)break;
  }
  return h;
}
function ibeta(x,a,b){
  if(x<=0)return 0;if(x>=1)return 1;
  var bt=Math.exp(lnGama(a+b)-lnGama(a)-lnGama(b)+a*Math.log(x)+b*Math.log(1-x));
  return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b;
}
/* p bilateral do t de Student com gl graus de liberdade. */
function pT(t,gl){ if(!(gl>0))return null; return ibeta(gl/(gl+t*t),gl/2,0.5); }

function pares(x,y){var a=[],b=[];for(var i=0;i<Math.min(x.length,y.length);i++)if(fin(x[i])&&fin(y[i])){a.push(x[i]);b.push(y[i]);}return [a,b];}
function pearsonBruto(x,y){
  var n=x.length;if(n<3)return null;
  var mx=media(x),my=media(y),sxy=0,sxx=0,syy=0;
  for(var i=0;i<n;i++){var dx=x[i]-mx,dy=y[i]-my;sxy+=dx*dy;sxx+=dx*dx;syy+=dy*dy;}
  if(sxx<=1e-12||syy<=1e-12)return null;
  return Math.max(-1,Math.min(1,sxy/Math.sqrt(sxx*syy)));
}
function comP(r,n){
  if(r==null)return {r:null,p:null,n:n};
  var gl=n-2;if(Math.abs(r)>=1)return {r:r,p:0,n:n};
  var t=r*Math.sqrt(gl/(1-r*r));
  return {r:r,p:pT(t,gl),n:n};
}
function pearson(x,y){var p=pares(x,y);return comP(pearsonBruto(p[0],p[1]),p[0].length);}
function postos(a){
  var idx=a.map(function(v,i){return [v,i];}).sort(function(p,q){return p[0]-q[0];}),r=new Array(a.length);
  for(var i=0;i<idx.length;){var j=i;while(j+1<idx.length&&idx[j+1][0]===idx[i][0])j++;var m=(i+j)/2+1;for(var k=i;k<=j;k++)r[idx[k][1]]=m;i=j+1;}
  return r;
}
/* Spearman = Pearson dos postos (empates pela média). O p usa a mesma
   aproximação t, que com poucos intervalos é só indicativa. */
function spearman(x,y){var p=pares(x,y);if(p[0].length<3)return {r:null,p:null,n:p[0].length};return comP(pearsonBruto(postos(p[0]),postos(p[1])),p[0].length);}

/* dias: [{data:'AAAA-MM-DD', chuva, tmed, urmed}]
   pontos: [{data, valor}] da série escolhida (um tratamento, médias por data).
   Intervalo i: (data[i-1], data[i]]. O clima do intervalo só conta se ao
   menos 80 % dos dias tiverem leitura. */
var LIMIAR_CHUVA=1;
function intervalos(dias,pontos){
  var porDia={};(dias||[]).forEach(function(d){if(d&&d.data)porDia[String(d.data).slice(0,10)]=d;});
  var ps=(pontos||[]).filter(function(p){return p&&fin(p.valor)&&/^\d{4}-\d{2}-\d{2}/.test(p.data||'');})
    .slice().sort(function(a,b){return diaMs(a.data)-diaMs(b.data);});
  /* Duas leituras no mesmo dia: fica a média, para não criar intervalo de 0 dia. */
  var un=[];ps.forEach(function(p){var u=un[un.length-1];if(u&&u.data===p.data.slice(0,10)){u.vs.push(p.valor);u.valor=media(u.vs);}else un.push({data:p.data.slice(0,10),valor:p.valor,vs:[p.valor]});});
  var out=[];
  for(var i=1;i<un.length;i++){
    var a=un[i-1],b=un[i],ini=diaMs(a.data),fim=diaMs(b.data),nd=Math.round((fim-ini)/864e5);
    var lidos=[];for(var t=ini+864e5;t<=fim;t+=864e5){var k=new Date(t).toISOString().slice(0,10);var reg=porDia[k];if(reg&&(fin(reg.chuva)||fin(reg.tmed)||fin(reg.urmed)))lidos.push(reg);}
    var minDias=Math.ceil(nd*0.8);
    var ch=lidos.map(function(d){return d.chuva;}).filter(fin);
    var tm=lidos.map(function(d){return d.tmed;}).filter(fin);
    var ur=lidos.map(function(d){return d.urmed;}).filter(fin);
    var okCh=nd>0&&ch.length>=minDias;
    var okTm=nd>0&&tm.length>=minDias;
    var okUr=nd>0&&ur.length>=minDias;
    var ok=nd>0&&lidos.length>=minDias&&(okCh||okTm||okUr);
    out.push({de:a.data,ate:b.data,dias:nd,antes:a.valor,depois:b.valor,delta:b.valor-a.valor,
      chuva:okCh?soma(ch):null,diasChuva:okCh?ch.filter(function(v){return v>=LIMIAR_CHUVA;}).length:null,
      tmed:okTm?media(tm):null,urmed:okUr?media(ur):null,
      completo:ok});
  }
  return out;
}
var VARIAVEIS=[
  {chave:'chuva',rotulo:'Chuva acumulada',curto:'Chuva (mm)',unidade:'mm'},
  {chave:'diasChuva',rotulo:'Dias com chuva (≥ 1 mm)',curto:'Dias com chuva',unidade:'dias'},
  {chave:'tmed',rotulo:'Temperatura média',curto:'Temp. média (°C)',unidade:'°C'},
  {chave:'urmed',rotulo:'Umidade relativa média',curto:'UR média (%)',unidade:'%'}
];
function correlacoes(ints){
  var y=ints.map(function(i){return i.delta;});
  return VARIAVEIS.map(function(v){
    var x=ints.map(function(i){return i[v.chave];});
    return {chave:v.chave,rotulo:v.rotulo,curto:v.curto,unidade:v.unidade,pearson:pearson(x,y),spearman:spearman(x,y)};
  });
}
function forca(r){var a=Math.abs(r);return a<0.3?'fraca':a<0.7?'moderada':'forte';}
/* Uma frase por variável, sem prometer causa. */
function leitura(c,n){
  var r=c.pearson.r;
  if(r==null)return c.rotulo+': sem variação suficiente para calcular.';
  var s=forca(r)+' e '+(r>0?'positiva':'negativa');
  var sig=c.pearson.p!=null&&c.pearson.p<0.05;
  return c.rotulo+': correlação '+s+(sig?' (p < 0,05)':' (não significativa a 5 %)')+'.';
}
/* Intervalos muito desiguais (o maior com mais que o dobro do menor) pesam
   chuva acumulada de forma diferente: a tela avisa. */
function desiguais(ints){
  var d=ints.map(function(i){return i.dias;}).filter(function(v){return v>0;});
  return d.length>1&&Math.max.apply(null,d)>2*Math.min.apply(null,d);
}
var api={pearson:pearson,spearman:spearman,pT:pT,postos:postos,intervalos:intervalos,correlacoes:correlacoes,
  forca:forca,leitura:leitura,desiguais:desiguais,VARIAVEIS:VARIAVEIS,LIMIAR_CHUVA:LIMIAR_CHUVA};
if(typeof module==='object'&&module.exports)module.exports=api;else root.ClimaCorrelacao=api;
})(typeof window!=='undefined'?window:this);
