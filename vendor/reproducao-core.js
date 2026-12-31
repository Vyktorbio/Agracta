/* reproducao-core.js — a reprodução da coleta: a ordem e o lugar de cada nota.
 *
 * O carimbo de cada nota já guarda quem lançou, a hora e, com o GPS ligado, o
 * local (notas-local.js grava meta.loc). A camada "Notas" do mapa mostra os
 * pontos de uma vez. Para a auditoria a pergunta é outra: a pessoa andou de
 * parcela em parcela, na ordem, e cada nota foi tomada onde diz que foi?
 *
 * Este motor responde isso SEM tela e sem o app, para dar para testar:
 *
 *   visitas(notas, opts)  as notas viram VISITAS: as notas seguidas da mesma
 *                         pessoa na mesma parcela (várias variáveis, ou as
 *                         subamostras) são uma parada só. Cada visita leva a
 *                         ordem, o intervalo e a distância desde a anterior da
 *                         mesma pessoa e os sinais para conferir.
 *   resumo(visitas, ...)  início, fim, duração, contagem por veredito, sinais.
 *   csv(visitas, ...)     uma linha por nota, na ordem: o anexo da auditoria.
 *   svg(geo, visitas, passo, opts)  o desenho de um passo, norte para cima.
 *
 * TRÊS SINAIS, e nenhum deles é acusação:
 *   - longe:  a nota caiu fora da parcela avaliada, além da margem do GPS
 *             (o veredito vem de notas-local.js, a mesma conta do "Onde estou");
 *   - salto:  da parcela anterior até esta, descontada a margem do GPS dos dois
 *             pontos, a pessoa teria andado mais rápido que 3 m/s;
 *   - volta:  a mesma pessoa voltou a uma parcela que já tinha visitado nesta
 *             seleção (pode ser conferência legítima, por isso só aparece).
 *
 * CEGAMENTO. O motor não recebe nem devolve o valor de nenhuma nota: só a
 * parcela, a variável, quem, quando e onde. Quem confere a coleta não precisa
 * ver o resultado.
 */
(function(raiz){
'use strict';
var VERSION=1;
var VEL_MAX=3;        /* m/s: andar depressa entre parcelas fica abaixo de 2 */
var JUNTAR_S=600;     /* até 10 min entre notas da mesma parcela: mesma visita */
var PESO={dentro:0,'sem-croqui':1,'sem-local':1,perto:2,longe:3};
var CORES={dentro:'#15803d',perto:'#b45309',longe:'#b91c1c','sem-croqui':'#1d4ed8'};

function num(v){ var n=+v; return isFinite(n)?n:NaN; }
function esc(x){ return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function chave(n){ return String(n.tratId)+'R'+n.rep; }
function locOk(l){ return !!(l&&isFinite(num(l.lat))&&isFinite(num(l.lng))&&Math.abs(l.lat)<=90&&Math.abs(l.lng)<=180); }

/* Distância em metros entre dois pontos {lat,lng} (haversine). */
function distancia(a,b){
  if(!locOk(a)||!locOk(b)) return NaN;
  var R=6371008.8, r=Math.PI/180, dLat=(b.lat-a.lat)*r, dLng=(b.lng-a.lng)*r;
  var h=Math.sin(dLat/2)*Math.sin(dLat/2)+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLng/2)*Math.sin(dLng/2);
  return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));
}
/* Leste e norte em metros a partir de uma referência (mesma conta do croqui). */
function projetar(lat,lng,ref){
  var mlat=110540, mlng=111320*Math.cos((num(ref&&ref.lat)||0)*Math.PI/180);
  return [(num(lng)-num(ref&&ref.lng))*mlng, (num(lat)-num(ref&&ref.lat))*mlat];
}

/* ------------------------------------------------------------- visitas --- */
function visitas(notas,opts){
  opts=opts||{};
  var juntar=(opts.juntarS!=null?+opts.juntarS:JUNTAR_S)*1000, vmax=+opts.velMax||VEL_MAX;
  var ordemCampo=opts.ordemCampo||null;
  var porQuem={};
  (notas||[]).forEach(function(n){
    if(!n||!locOk(n.loc)||!isFinite(num(n.ts))) return;
    var q=String(n.quem||'');
    (porQuem[q]=porQuem[q]||[]).push(n);
  });
  var todas=[];
  Object.keys(porQuem).forEach(function(q){
    var lista=porQuem[q].slice().sort(function(a,b){
      return (a.ts-b.ts)||chave(a).localeCompare(chave(b))||String(a.variavel).localeCompare(String(b.variavel));
    });
    var vs=[], atual=null;
    lista.forEach(function(n){
      var k=chave(n);
      if(atual&&atual.chave===k&&(n.ts-atual.fim)<=juntar){ atual.carimbos.push(n); atual.fim=n.ts; return; }
      atual={chave:k, tratId:n.tratId, rep:n.rep, quem:q, inicio:n.ts, fim:n.ts, carimbos:[n], sinais:[]};
      vs.push(atual);
    });
    var vistas={};
    vs.forEach(function(v,i){
      /* o ponto da visita é a leitura mais precisa; o veredito é o PIOR das
         notas dela — para conferir, fica o caso que pede explicação */
      var melhor=v.carimbos[0], pior=v.carimbos[0];
      v.carimbos.forEach(function(n){
        if((+n.loc.acc||0)<(+melhor.loc.acc||0)) melhor=n;
        var pa=PESO[(pior.veredito||{}).nivel], pn=PESO[(n.veredito||{}).nivel];
        if((pn==null?1:pn)>(pa==null?1:pa)) pior=n;
      });
      v.loc={lat:+melhor.loc.lat, lng:+melhor.loc.lng, acc:+melhor.loc.acc||0};
      v.veredito=pior.veredito||{nivel:'sem-croqui'};
      v.variaveis=[]; v.carimbos.forEach(function(n){ if(v.variaveis.indexOf(n.variavel)<0) v.variaveis.push(n.variavel); });
      v.ordemPessoa=i+1;
      v.rotulo=v.carimbos[0].rotulo||null;
      if(ordemCampo&&ordemCampo[v.chave]!=null) v.ordemCampo=+ordemCampo[v.chave];
      if(i>0){
        var p=vs[i-1];
        v.dtAnterior=Math.round((v.inicio-p.fim)/100)/10;
        v.distAnterior=distancia(p.loc,v.loc);
        var folga=Math.max(0,v.distAnterior-(p.loc.acc||0)-(v.loc.acc||0));
        v.velocidade=v.dtAnterior>0?folga/v.dtAnterior:(folga>0?Infinity:0);
        if(v.velocidade>vmax) v.sinais.push({tipo:'salto', texto:fmtM(v.distAnterior)+' desde a parcela anterior em '+fmtS(v.dtAnterior)+', mais rápido do que alguém andando'});
        if(v.ordemCampo!=null&&p.ordemCampo!=null&&Math.abs(v.ordemCampo-p.ordemCampo)!==1) v.foraDaOrdem=true;
      }
      if(vistas[v.chave]!=null) v.sinais.push({tipo:'volta', texto:'voltou à parcela (já visitada no passo '+vistas[v.chave]+' desta pessoa)'});
      vistas[v.chave]=v.ordemPessoa;
      if(v.veredito.nivel==='longe') v.sinais.unshift({tipo:'longe', texto:'a '+fmtM(v.veredito.dist)+' da parcela avaliada'});
    });
    todas=todas.concat(vs);
  });
  todas.sort(function(a,b){ return (a.inicio-b.inicio)||a.quem.localeCompare(b.quem); });
  todas.forEach(function(v,i){ v.ordem=i+1; });
  return todas;
}

function fmtN(x,c){ if(x==null||!isFinite(x)) return '—'; var f=Math.pow(10,c==null?1:c); return String(Math.round(x*f)/f).replace('.',','); }
/* Acima de 1 km vai em km: "395065 m" não se lê de relance (rodada de 21/12). */
function fmtM(m){ if(m==null||!isFinite(m)) return '—'; if(Math.abs(m)>=1000) return fmtN(m/1000,m>=100000?0:1)+' km'; return (m<10?fmtN(m,1):String(Math.round(m)))+' m'; }
function fmtS(s){
  if(s==null||!isFinite(s)) return '—';
  s=Math.max(0,Math.round(s));
  if(s<60) return s+' s';
  var m=Math.floor(s/60), r=s%60;
  if(m<60) return m+' min'+(r?' '+r+' s':'');
  var h=Math.floor(m/60); m=m%60; return h+' h'+(m?' '+m+' min':'');
}

/* ------------------------------------------------------------- resumo --- */
function resumo(vs,semLocal){
  vs=vs||[];
  var r={visitas:vs.length, notas:0, semLocal:+semLocal||0, pessoas:[], inicio:null, fim:null, duracaoS:0,
         dentro:0, perto:0, longe:0, semCroqui:0, saltos:0, voltas:0, foraDaOrdem:0, comOrdem:0, atencao:[]};
  vs.forEach(function(v){
    r.notas+=v.carimbos.length;
    if(r.pessoas.indexOf(v.quem)<0) r.pessoas.push(v.quem);
    if(r.inicio==null||v.inicio<r.inicio) r.inicio=v.inicio;
    if(r.fim==null||v.fim>r.fim) r.fim=v.fim;
    var k=v.veredito.nivel;
    if(k==='dentro') r.dentro++; else if(k==='perto') r.perto++; else if(k==='longe') r.longe++; else r.semCroqui++;
    v.sinais.forEach(function(s){ if(s.tipo==='salto') r.saltos++; if(s.tipo==='volta') r.voltas++; });
    if(v.ordemPessoa>1&&v.ordemCampo!=null) r.comOrdem++;
    if(v.foraDaOrdem) r.foraDaOrdem++;
    if(v.sinais.length) r.atencao.push(v);
  });
  if(r.inicio!=null) r.duracaoS=Math.round((r.fim-r.inicio)/1000);
  return r;
}

/* -------------------------------------------------------------- CSV --- */
/* Hora no fuso da operação (America/Sao_Paulo), não no do computador que gera
   o anexo: um dossiê montado fora do Brasil mudava as horas da coleta. */
function hora(ts){
  var t=new Date(ts); if(!isFinite(t)) return '';
  try{
    var f=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    var o={}; f.formatToParts(t).forEach(function(x){ o[x.type]=x.value; });
    return o.year+'-'+o.month+'-'+o.day+' '+o.hour+':'+o.minute+':'+o.second;
  }catch(e){
    var p=function(x){ return (x<10?'0':'')+x; };
    return t.getFullYear()+'-'+p(t.getMonth()+1)+'-'+p(t.getDate())+' '+p(t.getHours())+':'+p(t.getMinutes())+':'+p(t.getSeconds());
  }
}
var VEREDITO_TXT={dentro:'dentro da parcela', perto:'perto (margem do GPS)', longe:'longe da parcela', 'sem-croqui':'sem croqui posicionado'};
function csv(vs,meta){
  meta=meta||{};
  var q=function(x){ x=String(x==null?'':x); if((/^[\t\r\n ]*[=+@-]|^[\t\r]/.test(x))&&!/^[+-]?\d*[.,]?\d+(?:e[+-]?\d+)?$/i.test(x)) x="'"+x; /* no Excel viraria fórmula */ return /[";\n\r]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x; };
  var linhas=['passo;passo_da_pessoa;avaliador;parcela;tratamento;repeticao;variavel;data_hora;latitude;longitude;precisao_gps_m;gps_s_da_nota;veredito;distancia_da_parcela_m;intervalo_desde_anterior_s;distancia_desde_anterior_m;sinais'];
  (vs||[]).forEach(function(v){
    var sin=v.sinais.map(function(s){ return s.tipo+': '+s.texto; }).join(' | ');
    v.carimbos.forEach(function(n,i){
      var ve=n.veredito||{};
      linhas.push([v.ordem, v.ordemPessoa, v.quem, v.rotulo||(v.tratId+' R'+v.rep), v.tratId, v.rep, n.variavel, hora(n.ts),
        fmtN(+n.loc.lat,7), fmtN(+n.loc.lng,7), fmtN(+n.loc.acc||0,1), n.loc.dt==null?'':n.loc.dt,
        VEREDITO_TXT[ve.nivel]||'', ve.dist==null?'':fmtN(ve.dist,1),
        i===0&&v.dtAnterior!=null?fmtN(v.dtAnterior,1):'', i===0&&v.distAnterior!=null?fmtN(v.distAnterior,1):'',
        i===0?sin:''].map(q).join(';'));
    });
  });
  var cab=[];
  if(meta.estudo) cab.push('# estudo: '+meta.estudo);
  if(meta.avaliacao) cab.push('# avaliacao: '+meta.avaliacao);
  if(meta.semLocal) cab.push('# notas sem local (fora da reproducao): '+meta.semLocal);
  if(meta.versao) cab.push('# gerado pelo Agracta '+meta.versao+' em '+hora(meta.agora||Date.now()));
  return '\ufeff'+cab.map(q).concat(linhas).join('\r\n')+'\r\n';
}

/* --------------------------------------------------------------- SVG ---
   geo = {parcelas:[{chave, rotulo, aneis:[[[leste,norte],...]]}]}; cada visita
   leva v.pt=[leste,norte] no mesmo quadro. passo = quantas visitas já
   aconteceram (0 = nada, n = todas); a visita do passo é a "atual". */
function svg(geo,vs,passo,opts){
  opts=opts||{}; geo=geo||{}; vs=vs||[];
  var parcelas=geo.parcelas||[], W=+opts.largura||640, M=34, TOPO=opts.titulo?30:6;
  var xs=[], ys=[];
  parcelas.forEach(function(p){ (p.aneis||[]).forEach(function(a){ a.forEach(function(v){ xs.push(v[0]); ys.push(v[1]); }); }); });
  vs.forEach(function(v){ if(v.pt){ xs.push(v.pt[0]); ys.push(v.pt[1]); } });
  if(!xs.length) return '';
  var x0=Math.min.apply(null,xs), x1=Math.max.apply(null,xs), y0=Math.min.apply(null,ys), y1=Math.max.apply(null,ys);
  var lw=Math.max(x1-x0,4), lh=Math.max(y1-y0,4);
  var k=Math.min((W-2*M)/lw, 900/lh), H=Math.ceil(lh*k+2*M+TOPO+22);
  var cx=(x0+x1)/2, cy=(y0+y1)/2;
  var X=function(e){ return W/2+(e-cx)*k; }, Y=function(n){ return TOPO+M+(lh*k)/2-(n-cy)*k; };
  var f=function(x){ return Math.round(x*10)/10; };
  var atual=passo>0?vs[passo-1]:null;
  var s='<svg xmlns="http://www.w3.org/2000/svg" class="rc-svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(opts.titulo||'Reprodução da coleta')+'">';
  s+='<rect width="100%" height="100%" fill="#fff"/>';
  if(opts.titulo) s+='<text x="'+M+'" y="20" font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="#15181a">'+esc(opts.titulo)+'</text>';
  parcelas.forEach(function(p){
    var sel=atual&&atual.chave===p.chave;
    (p.aneis||[]).forEach(function(a){
      s+='<polygon points="'+a.map(function(v){ return f(X(v[0]))+','+f(Y(v[1])); }).join(' ')+'" fill="'+(sel?'#9cd2ff':'#f1f3f2')+'" stroke="'+(sel?'#1d4ed8':'#8b949e')+'" stroke-width="'+(sel?2.5:1)+'"/>';
    });
    if(p.rotulo&&p.aneis&&p.aneis[0]&&k>=5){
      var a0=p.aneis[0], mx=0, my=0; a0.forEach(function(v){ mx+=v[0]; my+=v[1]; }); mx/=a0.length; my/=a0.length;
      s+='<text x="'+f(X(mx))+'" y="'+f(Y(my)+4)+'" text-anchor="middle" font-family="Arial, sans-serif" font-size="'+(k>=14?11:(k>=10?9:8))+'" fill="#4b5352">'+esc(p.rotulo)+'</text>';
    }
  });
  /* o caminho de cada pessoa até o passo atual */
  var porQuem={};
  vs.slice(0,Math.max(0,passo)).forEach(function(v){ if(v.pt) (porQuem[v.quem]=porQuem[v.quem]||[]).push(v.pt); });
  Object.keys(porQuem).forEach(function(q){
    var pts=porQuem[q]; if(pts.length<2) return;
    var d=pts.map(function(p){ return f(X(p[0]))+','+f(Y(p[1])); }).join(' ');
    s+='<polyline points="'+d+'" fill="none" stroke="#ffffff" stroke-width="4" stroke-linejoin="round"/>';
    s+='<polyline points="'+d+'" fill="none" stroke="#111827" stroke-width="1.6" stroke-dasharray="5 4" stroke-linejoin="round"/>';
  });
  var numeros=opts.numeros!==false && vs.length<=80;
  vs.slice(0,Math.max(0,passo)).forEach(function(v,i){
    if(!v.pt) return;
    var cor=CORES[v.veredito.nivel]||CORES['sem-croqui'], eh=(i===passo-1);
    var x=f(X(v.pt[0])), y=f(Y(v.pt[1]));
    if(eh&&v.loc.acc>0) s+='<circle cx="'+x+'" cy="'+y+'" r="'+f(Math.max(3,v.loc.acc*k))+'" fill="'+cor+'" fill-opacity=".08" stroke="'+cor+'" stroke-opacity=".5" stroke-dasharray="3 3"/>';
    s+='<g class="rc-pt" data-rc-passo="'+(i+1)+'" tabindex="0">'+
       '<circle cx="'+x+'" cy="'+y+'" r="'+(eh?9:6)+'" fill="'+cor+'" stroke="'+(eh?'#111827':'#fff')+'" stroke-width="'+(eh?2.5:1.5)+'"/>'+
       (numeros?'<text x="'+x+'" y="'+f(y+(eh?3.5:3))+'" text-anchor="middle" font-family="Arial, sans-serif" font-size="'+(eh?10:8)+'" font-weight="700" fill="#fff">'+v.ordem+'</text>':'')+
       '</g>';
  });
  /* norte e escala */
  var nx=W-M+6, ny=TOPO+8;
  s+='<g font-family="Arial, sans-serif"><polygon points="'+nx+','+ny+' '+(nx-6)+','+(ny+16)+' '+nx+','+(ny+12)+' '+(nx+6)+','+(ny+16)+'" fill="#15181a"/><text x="'+nx+'" y="'+(ny+29)+'" text-anchor="middle" font-size="11" fill="#15181a">N</text></g>';
  var passos=[1,2,5,10,20,50,100,200,500], esc0=passos[0];
  passos.forEach(function(m){ if(m*k<=W/4) esc0=m; });
  var by=H-12;
  s+='<g font-family="Arial, sans-serif" fill="#4b5352"><rect x="'+M+'" y="'+(by-4)+'" width="'+f(esc0*k)+'" height="4" fill="#15181a"/><text x="'+f(M+esc0*k+6)+'" y="'+by+'" font-size="11">'+esc0+' m</text></g>';
  return s+'</svg>';
}

var API={VERSION:VERSION, VEL_MAX:VEL_MAX, JUNTAR_S:JUNTAR_S, CORES:CORES, VEREDITO_TXT:VEREDITO_TXT,
  distancia:distancia, projetar:projetar, visitas:visitas, resumo:resumo, csv:csv, svg:svg,
  fmtM:fmtM, fmtS:fmtS, fmtN:fmtN, hora:hora};
if(typeof module!=='undefined'&&module.exports) module.exports=API;
if(raiz) raiz.ReproducaoCore=API;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this));
