/* ============================================================================
   MapaCalorCore — mapa de calor das parcelas e gráfico de caixa por tratamento
   ----------------------------------------------------------------------------
   Para achar no próprio campo a parcela fora do padrão: uma mancha de
   doença que só pega um canto do ensaio, uma nota digitada errada (90 no
   lugar de 9), um bloco inteiro mais alto que os outros.

   Este motor NÃO toca o DOM nem grava nada. Recebe as notas já tiradas da
   avaliação e devolve números e SVG.

   QUATRO REGRAS
   1. CINZA NÃO É ZERO. Parcela sem nota fica cinza e tracejada; zero é nota
      e entra na escala como qualquer outra.
   2. UMA COR SÓ, DO CLARO AO ESCURO. Mapa de calor é magnitude: azul claro é
      pouco, azul escuro é muito. Nada de arco-íris, que inventa fronteiras.
   3. FORA DO PADRÃO É DENTRO DO TRATAMENTO. Uma parcela da testemunha com 80%
      de severidade não é estranha se as outras da testemunha têm 75%. O
      critério é a regra de Tukey (além de 1,5 × a distância interquartil)
      contra as repetições do mesmo tratamento.
   4. A COR NUNCA FALA SOZINHA. A parcela fora do padrão leva um anel e um "!",
      e o valor vai escrito na parcela; quem não distingue cor lê o número.
   ========================================================================== */
(function(raiz){
  'use strict';
  var VERSION='1.0.0';

  function numero(v){
    if(v==null||typeof v==='boolean'||typeof v==='object'||String(v).trim()==='') return null;
    var n=Number(String(v).trim().replace(',','.'));
    return isFinite(n)?n:null;
  }
  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function fmt(v){
    if(v==null||!isFinite(v)) return '';
    var a=Math.abs(v), d=a>=100?0:(a>=10?1:2);
    var s=v.toFixed(d);
    if(s.indexOf('.')>=0) s=s.replace(/0+$/,'').replace(/\.$/,'');
    return s.replace('.',',');
  }

  /* Quantil do tipo 7 (o padrão do R e do Excel). */
  function quantil(ordenados, p){
    var n=ordenados.length; if(!n) return null;
    var h=(n-1)*p, lo=Math.floor(h), hi=Math.ceil(h);
    return ordenados[lo]+(h-lo)*(ordenados[hi]-ordenados[lo]);
  }
  /* Resumo de uma lista de números: mínimo, quartis, mediana, média,
     bigodes (o último valor dentro de 1,5 × IQR) e os pontos de fora. */
  function resumo(valores){
    var v=(valores||[]).map(numero).filter(function(x){ return x!==null; }).sort(function(a,b){ return a-b; });
    var n=v.length;
    if(!n) return {n:0};
    var q1=quantil(v,.25), med=quantil(v,.5), q3=quantil(v,.75), iqr=q3-q1;
    var lim1=q1-1.5*iqr, lim2=q3+1.5*iqr;
    var dentro=v.filter(function(x){ return x>=lim1&&x<=lim2; });
    var soma=v.reduce(function(a,b){ return a+b; },0);
    return {n:n, min:v[0], max:v[n-1], q1:q1, mediana:med, q3:q3, iqr:iqr, media:soma/n,
            bigodeMin:dentro.length?dentro[0]:v[0], bigodeMax:dentro.length?dentro[dentro.length-1]:v[n-1],
            limInf:lim1, limSup:lim2,
            fora:v.filter(function(x){ return x<lim1||x>lim2; })};
  }

  /* Uma linha por parcela: {key, tratId, rep, valor}. Volta as caixas na
     ordem dos tratamentos e a lista das parcelas fora do padrão. Com menos de
     quatro repetições a regra de Tukey não tem o que dizer (os quartis caem
     nos próprios pontos): o tratamento fica sem marcação e isso é dito. */
  function analisar(linhas, ordemTrat){
    var grupos=Object.create(null), ordem=[];
    (ordemTrat||[]).forEach(function(t){ t=String(t); if(!grupos[t]){ grupos[t]=[]; ordem.push(t); } });
    var todos=[];
    (linhas||[]).forEach(function(l){
      var t=String(l.tratId); if(!grupos[t]){ grupos[t]=[]; ordem.push(t); }
      var v=numero(l.valor);
      if(v!==null){ grupos[t].push({key:l.key, rep:l.rep, valor:v}); todos.push(v); }
    });
    var fora=[], semRegra=[];
    var caixas=ordem.map(function(t){
      var g=grupos[t], r=resumo(g.map(function(x){ return x.valor; }));
      var marca=r.n>=4;
      if(r.n&&!marca) semRegra.push(t);
      var pontos=g.map(function(x){
        var f=marca&&(x.valor<r.limInf||x.valor>r.limSup);
        if(f) fora.push({key:x.key, tratId:t, rep:x.rep, valor:x.valor, mediana:r.mediana,
                         lado:x.valor>r.limSup?'acima':'abaixo'});
        return {key:x.key, rep:x.rep, valor:x.valor, fora:f};
      });
      return {tratId:t, resumo:r, pontos:pontos};
    });
    var geral=resumo(todos);
    return {caixas:caixas, fora:fora, semRegra:semRegra, geral:geral,
            vazias:(linhas||[]).filter(function(l){ return numero(l.valor)===null; }).map(function(l){ return l.key; })};
  }

  /* RAMPA AZUL, do claro (pouco) ao escuro (muito). Passos da paleta
     sequencial validada (100 a 700). Interpolação linear em RGB entre passos
     vizinhos basta: os passos já são perceptualmente próximos. */
  var RAMPA=['#cce3fd','#9dc8f7','#6aabf1','#338ced','#2370cd','#1757ac','#0e3d7e'];
  function hexRgb(h){ h=h.replace('#',''); return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]; }
  function rgbHex(c){ return '#'+c.map(function(x){ x=Math.max(0,Math.min(255,Math.round(x))); return (x<16?'0':'')+x.toString(16); }).join(''); }
  function escala(min, max, inverter){
    var a=numero(min), b=numero(max);
    if(a===null||b===null){ a=0; b=1; }
    var vazia=(b-a)<=0;
    function t(v){ if(vazia) return .5; var x=(v-a)/(b-a); x=Math.max(0,Math.min(1,x)); return inverter?1-x:x; }
    function cor(v){
      v=numero(v); if(v===null) return null;
      var p=t(v)*(RAMPA.length-1), i=Math.min(RAMPA.length-2,Math.floor(p)), f=p-i;
      var c0=hexRgb(RAMPA[i]), c1=hexRgb(RAMPA[i+1]);
      return rgbHex([c0[0]+(c1[0]-c0[0])*f, c0[1]+(c1[1]-c0[1])*f, c0[2]+(c1[2]-c0[2])*f]);
    }
    /* Texto escuro nos passos claros, branco nos escuros (contraste ≥ 4,5). */
    function tinta(v){ v=numero(v); if(v===null) return '#15181a'; return t(v)>=.45?'#ffffff':'#15181a'; }
    return {min:a, max:b, cor:cor, tinta:tinta, vazia:vazia, inverter:!!inverter};
  }

  /* MAPA. `celulas`: [{key, aneis:[[[x,y],...]], rotulo, valor, fora}] em
     metros locais com y para o NORTE (a tela já gira o croqui). Sem posição no
     mapa, a tela manda retângulos de um esquema por bloco, sem escala. */
  function svgMapa(celulas, esc_, opts){
    opts=opts||{};
    var todos=[]; (celulas||[]).forEach(function(c){ (c.aneis||[]).forEach(function(a){ a.forEach(function(p){ todos.push(p); }); }); });
    if(!todos.length) return '';
    var mx=Math.min.apply(null,todos.map(function(p){ return p[0]; })), Mx=Math.max.apply(null,todos.map(function(p){ return p[0]; }));
    var my=Math.min.apply(null,todos.map(function(p){ return p[1]; })), My=Math.max.apply(null,todos.map(function(p){ return p[1]; }));
    var larg=Math.max(Mx-mx,.5), alt=Math.max(My-my,.5);
    var menor=Infinity;
    celulas.forEach(function(c){ c.aneis.forEach(function(a){
      var xs=a.map(function(p){ return p[0]; }), ys=a.map(function(p){ return p[1]; });
      menor=Math.min(menor, Math.max(Math.max.apply(null,xs)-Math.min.apply(null,xs), Math.max.apply(null,ys)-Math.min.apply(null,ys)));
    }); });
    if(!isFinite(menor)||menor<=0) menor=1;
    /* A menor parcela com pelo menos 46 px: cabe o código e o valor. */
    var k=Math.max(46/menor, Math.min((opts.largura||760)/larg, 900/alt));
    var M=10, W=Math.ceil(larg*k+2*M), H=Math.ceil(alt*k+2*M);
    function X(x){ return M+(x-mx)*k; } function Y(y){ return M+(My-y)*k; }
    var s='<svg xmlns="http://www.w3.org/2000/svg" class="mc-svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(opts.titulo||'Mapa de calor das parcelas')+'">';
    celulas.forEach(function(c){
      var v=numero(c.valor), cor=esc_.cor(v), vazio=(v===null);
      var pts=c.aneis.map(function(a){ return a.map(function(p){ return X(p[0]).toFixed(1)+','+Y(p[1]).toFixed(1); }).join(' '); });
      var cx=0, cy=0, n=0; c.aneis.forEach(function(a){ a.forEach(function(p){ cx+=X(p[0]); cy+=Y(p[1]); n++; }); }); cx/=n; cy/=n;
      var tit=(c.rotulo||c.key)+(c.trat?' · '+c.trat:'')+' · '+(vazio?'sem nota':fmt(v))+(c.fora?' · fora do padrão do tratamento':'');
      s+='<g class="mc-cel'+(c.fora?' mc-fora':'')+'" data-mc-key="'+esc(c.key)+'" tabindex="0" role="button" aria-label="'+esc(tit)+'"><title>'+esc(tit)+'</title>';
      pts.forEach(function(p){
        s+='<polygon points="'+p+'" fill="'+(vazio?'#eef0ee':cor)+'" stroke="'+(c.fora?'#15181a':'#ffffff')+'" stroke-width="'+(c.fora?3:2)+'"'+(vazio?' stroke-dasharray="4 3"':'')+'/>';
      });
      var tinta=vazio?'#646c6b':esc_.tinta(v);
      s+='<text x="'+cx.toFixed(1)+'" y="'+(cy-3).toFixed(1)+'" text-anchor="middle" font-size="11" font-family="system-ui,Arial,sans-serif" fill="'+tinta+'">'+esc(c.rotulo||'')+'</text>';
      s+='<text x="'+cx.toFixed(1)+'" y="'+(cy+11).toFixed(1)+'" text-anchor="middle" font-size="12" font-weight="700" font-family="system-ui,Arial,sans-serif" fill="'+tinta+'">'+(vazio?'—':esc(fmt(v)))+(c.fora?' !':'')+'</text>';
      s+='</g>';
    });
    if(opts.norte){
      var nx=W-26, ny=8;
      s+='<path d="M'+nx+' '+(ny+22)+'L'+(nx+7)+' '+ny+'L'+(nx+14)+' '+(ny+22)+'L'+(nx+7)+' '+(ny+17)+'Z" fill="#15181a" stroke="#fff" stroke-width="1"/>';
    }
    return s+'</svg>';
  }

  /* Legenda da escala: faixa contínua com mínimo e máximo escritos. */
  function svgLegenda(esc_, unidade){
    var W=260, s='<svg xmlns="http://www.w3.org/2000/svg" class="mc-leg" width="'+W+'" height="40" viewBox="0 0 '+W+' 40" role="img" aria-label="Escala de cor: do claro, '+esc(fmt(esc_.min))+', ao escuro, '+esc(fmt(esc_.max))+'">';
    var passos=24;
    for(var i=0;i<passos;i++){
      var v=esc_.min+(esc_.max-esc_.min)*(esc_.inverter?1-(i+.5)/passos:(i+.5)/passos);
      s+='<rect x="'+(10+i*(W-20)/passos).toFixed(1)+'" y="4" width="'+((W-20)/passos+.5).toFixed(1)+'" height="12" fill="'+esc_.cor(v)+'"/>';
    }
    var u=unidade?' '+esc(unidade):'';
    var e0=esc_.inverter?esc_.max:esc_.min, e1=esc_.inverter?esc_.min:esc_.max;
    s+='<text x="10" y="32" font-size="11" font-family="system-ui,Arial,sans-serif" fill="currentColor">'+esc(fmt(e0))+u+'</text>';
    s+='<text x="'+(W-10)+'" y="32" text-anchor="end" font-size="11" font-family="system-ui,Arial,sans-serif" fill="currentColor">'+esc(fmt(e1))+u+'</text>';
    return s+'</svg>';
  }

  /* GRÁFICO DE CAIXA: um tratamento por linha, eixo de valor horizontal (cabe
     no celular em pé e o nome do tratamento fica legível). Mostra também cada
     parcela como ponto, porque com 4 repetições a caixa sozinha esconde muito. */
  function svgCaixas(res, opts){
    opts=opts||{};
    var cx=(res&&res.caixas||[]).filter(function(c){ return c.resumo.n>0; });
    if(!cx.length) return '';
    var lo=Infinity, hi=-Infinity;
    cx.forEach(function(c){ lo=Math.min(lo,c.resumo.min); hi=Math.max(hi,c.resumo.max); });
    if(hi-lo<=0){ hi=lo+1; lo=lo-1; }
    if(opts.zero!==false&&lo>0&&lo<(hi-lo)*.5) lo=0;
    /* Marcas redondas (1, 2, 2,5 ou 5 vezes uma potência de 10): o eixo lê
       0, 25, 50, 75, 100, e não 24,2 e 48,3. */
    var bruto=(hi-lo)/4, pot=Math.pow(10,Math.floor(Math.log10(bruto))), passo=pot;
    [1,2,2.5,5,10].some(function(m){ passo=m*pot; return m*pot>=bruto; });
    lo=Math.floor(lo/passo)*passo; hi=Math.ceil(hi/passo)*passo;
    if(hi-lo<passo) hi=lo+passo;
    var ROT=70, W=opts.largura||560, M=14, L=ROT+M, R=W-M, LIN=30, TOPO=8, H=TOPO+cx.length*LIN+34;
    function X(v){ return L+(v-lo)/(hi-lo)*(R-L); }
    var s='<svg xmlns="http://www.w3.org/2000/svg" class="mc-box" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(opts.titulo||'Gráfico de caixa por tratamento')+'">';
    /* grade recessiva: 4 marcas */
    var marcas=[]; for(var m0=lo;m0<=hi+passo*1e-9;m0+=passo) marcas.push(Math.round(m0/passo)*passo);
    marcas.forEach(function(m){
      s+='<line x1="'+X(m).toFixed(1)+'" y1="'+TOPO+'" x2="'+X(m).toFixed(1)+'" y2="'+(H-26)+'" stroke="#d8dad5" stroke-width="1"/>';
      s+='<text x="'+X(m).toFixed(1)+'" y="'+(H-10)+'" text-anchor="middle" font-size="11" font-family="system-ui,Arial,sans-serif" fill="#646c6b">'+esc(fmt(m))+'</text>';
    });
    cx.forEach(function(c,i){
      var r=c.resumo, y=TOPO+i*LIN+LIN/2, h=12;
      s+='<g class="mc-caixa" data-mc-trat="'+esc(c.tratId)+'"><title>'+esc(c.tratId+': mediana '+fmt(r.mediana)+', média '+fmt(r.media)+', de '+fmt(r.min)+' a '+fmt(r.max)+' ('+r.n+' parcelas)')+'</title>';
      s+='<text x="'+(ROT)+'" y="'+(y+4)+'" text-anchor="end" font-size="12" font-weight="600" font-family="system-ui,Arial,sans-serif" fill="#15181a">'+esc(c.tratId)+'</text>';
      s+='<line x1="'+X(r.bigodeMin).toFixed(1)+'" y1="'+y+'" x2="'+X(r.bigodeMax).toFixed(1)+'" y2="'+y+'" stroke="#646c6b" stroke-width="1.5"/>';
      [r.bigodeMin,r.bigodeMax].forEach(function(b){ s+='<line x1="'+X(b).toFixed(1)+'" y1="'+(y-5)+'" x2="'+X(b).toFixed(1)+'" y2="'+(y+5)+'" stroke="#646c6b" stroke-width="1.5"/>'; });
      if(r.n>=2) s+='<rect x="'+X(r.q1).toFixed(1)+'" y="'+(y-h/2)+'" width="'+Math.max(2,X(r.q3)-X(r.q1)).toFixed(1)+'" height="'+h+'" rx="3" fill="#b6d5f8" stroke="#1757ac" stroke-width="1.5"/>';
      s+='<line x1="'+X(r.mediana).toFixed(1)+'" y1="'+(y-h/2-2)+'" x2="'+X(r.mediana).toFixed(1)+'" y2="'+(y+h/2+2)+'" stroke="#0e3d7e" stroke-width="2.5"/>';
      c.pontos.forEach(function(p){
        s+='<circle cx="'+X(p.valor).toFixed(1)+'" cy="'+y+'" r="'+(p.fora?5:3.5)+'" fill="'+(p.fora?'#ffffff':'#15181a')+'" stroke="'+(p.fora?'#b3261e':'#ffffff')+'" stroke-width="'+(p.fora?2.5:1.5)+'" data-mc-key="'+esc(p.key)+'"><title>'+esc(p.key+': '+fmt(p.valor)+(p.fora?' (fora do padrão)':''))+'</title></circle>';
      });
      s+='</g>';
    });
    return s+'</svg>';
  }

  var API={VERSION:VERSION, numero:numero, fmt:fmt, quantil:quantil, resumo:resumo, analisar:analisar,
           RAMPA:RAMPA, escala:escala, svgMapa:svgMapa, svgLegenda:svgLegenda, svgCaixas:svgCaixas};
  if(typeof module!=='undefined' && module.exports) module.exports=API;
  if(raiz) raiz.MapaCalorCore=API;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this));
