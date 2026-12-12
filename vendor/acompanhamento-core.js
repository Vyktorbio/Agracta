/* ============================================================================
   AcompanhamentoCore — o BBCH da QUADRA passa a vir do campo
   ----------------------------------------------------------------------------
   O estádio da quadra era só uma conta: dias desde o plantio contra uma tabela
   fixa da cultura (FEN, no app.js). Soja atrasada pela seca continuava
   "61 Floração" porque já tinham passado 45 dias. Ninguém conseguia corrigir.

   Agora a quadra pode ser ACOMPANHADA: uma vez por semana alguém da equipe
   anota o BBCH que viu. O observado SUBSTITUI a tabela, e entre uma visita e
   outra o estádio anda a partir do que se viu, no ritmo da tabela.

   O acompanhamento é da CULTURA DA QUADRA, não de um estudo. Cada registro
   guarda a cultura e o plantio do ciclo em que foi feito: replantou, começa um
   ciclo novo e o histórico do anterior fica guardado, sem misturar.

   QUATRO REGRAS

   1. O OBSERVADO VENCE. No dia da visita o estádio é exatamente o anotado.
   2. PROJEÇÃO NUNCA ANDA PARA TRÁS. Depois da visita o estádio é o maior entre
      o observado e o que a tabela diz a partir do ponto em que a cultura
      estava (diaEquivalente). A planta não "desfloresce" porque a tabela é
      grosseira, nem pula de estádio porque a visita caiu fora da faixa.
   3. DESVIO SÓ QUANDO SAI DA FAIXA. A tabela dá uma faixa de dias para cada
      estádio. Observar dentro da faixa é concordar com ela (desvio 0); o
      desvio é a distância até a borda da faixa — não um número inventado a
      partir do meio dela.
   4. JUNTAR, NUNCA PERDER. Todos da equipe registram, às vezes sem sinal. Os
      registros se unem por id entre aparelhos; remover é marcar (com quem e
      quando), para a remoção também viajar e não ressuscitar o registro.

   Motor puro: não lê `data`, não grava, não desenha. Recebe a tabela de
   estádios da cultura ({m: até o dia, s: código BBCH, l: rótulo, c: cor}),
   o acompanhamento da quadra e datas ISO (AAAA-MM-DD).
   ========================================================================== */
(function(raiz){
  'use strict';
  var VERSION='1.0.0';
  var FREQ_PADRAO=7;

  function iso10(v){ var s=String(v||'').slice(0,10); return /^\d{4}-\d{2}-\d{2}$/.test(s)?s:''; }
  function dia(isoS){ var p=isoS.split('-'); return Date.UTC(+p[0],+p[1]-1,+p[2])/864e5; }
  function dias(a,b){ a=iso10(a); b=iso10(b); return (a&&b)?Math.round(dia(b)-dia(a)):null; }
  function somaDias(isoS,n){ var d=new Date((dia(iso10(isoS))+n)*864e5); return d.toISOString().slice(0,10); }
  function codNum(s){ var n=parseInt(String(s==null?'':s).trim(),10); return (isFinite(n)&&/^\d{1,3}$/.test(String(s).trim()))?n:null; }
  function pad(n){ return (n<10?'0':'')+n; }

  /* Só as linhas da tabela com código numérico e prazo finito entram na conta
     ("PLAN", "EST", "PER" e o 9999 do fim de ciclo não são estádios contáveis). */
  function faixas(tabela){
    var out=[], ini=0;
    (tabela||[]).forEach(function(t){
      var c=codNum(t&&t.s); if(c==null) return;
      var fim=(t.m>=9999)?null:t.m;
      out.push({cod:c, ini:ini, fim:fim, l:t.l, c:t.c});
      if(fim!=null) ini=fim+1;
    });
    return out;
  }
  /* Em que faixa cai um código observado: a última cujo código é <= ele. */
  function faixaDoCodigo(fx,cod){
    var f=null; for(var i=0;i<fx.length;i++){ if(fx[i].cod<=cod) f=fx[i]; }
    return f||fx[0]||null;
  }
  function faixaDoDap(fx,dap){
    for(var i=0;i<fx.length;i++){ if(fx[i].fim==null||dap<=fx[i].fim) return fx[i]; }
    return fx[fx.length-1]||null;
  }

  function cfg(acomp){
    var a=acomp||{};
    return {ativo:!!a.ativo, freqDias:(a.freqDias>0?a.freqDias:FREQ_PADRAO)};
  }
  /* Registros válidos de UM ciclo (cultura + plantio), do mais antigo ao mais novo. */
  function doCiclo(acomp, cultura, plantio){
    var p=iso10(plantio);
    return ((acomp&&acomp.registros)||[]).filter(function(r){
      return r && !r.removido && iso10(r.data) && codNum(r.bbch)!=null &&
             String(r.cultura||'')===String(cultura||'') && iso10(r.plantio)===p;
    }).sort(function(a,b){ return a.data<b.data?-1:(a.data>b.data?1:((a.ts||0)-(b.ts||0))); });
  }
  function ultimoAte(regs, isoD){
    var u=null; regs.forEach(function(r){ if(r.data<=isoD) u=r; }); return u;
  }

  /* Desvio em dias do que se viu contra a tabela: + adiantada, − atrasada,
     0 dentro da faixa. null quando a tabela não sabe dizer. */
  function desvio(tabela, plantio, reg){
    var fx=faixas(tabela); if(!fx.length) return null;
    var dap=dias(plantio, reg&&reg.data); if(dap==null) return null;
    var f=faixaDoCodigo(fx, codNum(reg.bbch)); if(!f) return null;
    if(dap<f.ini) return f.ini-dap;           /* já chegou ao estádio antes da faixa: adiantada */
    if(f.fim!=null && dap>f.fim) return f.fim-dap; /* chegou depois: atrasada */
    return 0;
  }

  /* Onde a cultura estava, em "dias de tabela", no dia da visita.
     Visita DENTRO da faixa do estádio visto: concorda com a tabela, vale o dia real.
     FORA dela (adiantada ou atrasada): a posição do próprio código dentro do
     estádio — 61 é o começo da floração, 65 o meio — e não a borda da faixa, que
     faria uma soja atrasada "florescer" dois dias depois da visita. */
  function diaEquivalente(fx,cod,dapObs){
    var i=-1; for(var k=0;k<fx.length;k++){ if(fx[k].cod<=cod) i=k; }
    if(i<0) return 0;
    var f=fx[i], prox=fx[i+1];
    if(dapObs>=f.ini && (f.fim==null || dapObs<=f.fim)) return dapObs;
    if(f.fim==null||!prox) return Math.max(f.ini, dapObs);
    var frac=Math.min(1,Math.max(0,(cod-f.cod)/(prox.cod-f.cod)));
    return f.ini+frac*(f.fim-f.ini);
  }

  /* O estádio da quadra NUMA DATA.
     Devolve {cod, s, l, c, fonte:'observado'|'projetado'|'tabela', reg, desvio, dap}
     ou null sem plantio. `fonte`:
       observado — há registro nesse mesmo dia;
       projetado — anda a partir do último registro anterior;
       tabela    — nenhum registro até essa data: a conta antiga. */
  function estadoEm(tabela, acomp, cultura, plantio, isoD){
    isoD=iso10(isoD); var p=iso10(plantio);
    if(!isoD||!p) return null;
    var dap=dias(p,isoD), fx=faixas(tabela);
    var reg=ultimoAte(doCiclo(acomp,cultura,p), isoD);
    if(!reg){
      if(!fx.length||dap<0) return {cod:null, s:null, l:null, c:null, fonte:'tabela', reg:null, desvio:null, dap:dap};
      var ft=faixaDoDap(fx,dap);
      return {cod:ft.cod, s:pad(ft.cod), l:ft.l, c:ft.c, fonte:'tabela', reg:null, desvio:null, dap:dap};
    }
    var cod=codNum(reg.bbch), dv=desvio(tabela,p,reg), fonte=(reg.data===isoD)?'observado':'projetado';
    if(fonte==='projetado' && fx.length){
      var eq=diaEquivalente(fx,cod,dias(p,reg.data));
      var ft2=faixaDoDap(fx, eq+dias(reg.data,isoD));
      if(ft2 && ft2.cod>cod) cod=ft2.cod;
    }
    var fs=fx.length?faixaDoCodigo(fx,cod):null;
    return {cod:cod, s:pad(cod), l:fs?fs.l:null, c:fs?fs.c:null, fonte:fonte, reg:reg, desvio:dv, dap:dap};
  }

  /* Próxima visita: último registro + frequência; sem registro, a partir de hoje
     (ou do plantio, se ainda não chegou). null quando não há o que acompanhar. */
  function proximaVisita(acomp, cultura, plantio, hojeIso){
    var c=cfg(acomp), p=iso10(plantio), h=iso10(hojeIso);
    if(!c.ativo||!p||!h) return null;
    var regs=doCiclo(acomp,cultura,p), u=regs.length?regs[regs.length-1]:null;
    if(u && codNum(u.bbch)>=99) return null;          /* colhida / fim do ciclo */
    if(!u) return (p>h)?p:h;
    return somaDias(u.data, c.freqDias);
  }

  /* União dos registros de dois aparelhos. Por id; versão de _ts maior vence
     (a remoção carimba _ts, então ela também vence a versão viva mais velha).
     A configuração (ativo/frequência) vale a de cfgTs maior. */
  function juntar(a, b){
    if(!a) return b||null; if(!b) return a;
    var top=((a.cfgTs||0)>=(b.cfgTs||0))?a:b, out={};
    out.ativo=!!top.ativo; out.freqDias=top.freqDias||FREQ_PADRAO; out.cfgTs=Math.max(a.cfgTs||0,b.cfgTs||0);
    var por={}, ordem=[];
    (b.registros||[]).concat(a.registros||[]).forEach(function(r){
      if(!r||!r.id) return;
      if(!por[r.id]){ por[r.id]=r; ordem.push(r.id); }
      else if((r._ts||r.ts||0)>(por[r.id]._ts||por[r.id].ts||0)) por[r.id]=r;
    });
    out.registros=ordem.map(function(id){ return por[id]; });
    return out;
  }

  var API={VERSION:VERSION, FREQ_PADRAO:FREQ_PADRAO, cfg:cfg, doCiclo:doCiclo, estadoEm:estadoEm,
           desvio:desvio, proximaVisita:proximaVisita, juntar:juntar, faixas:faixas, dias:dias, somaDias:somaDias};
  if(typeof module!=='undefined' && module.exports) module.exports=API;
  if(raiz) raiz.AcompanhamentoCore=API;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this));
