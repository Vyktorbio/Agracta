/* ============================================================================
   FolhasCampoCore — folhas de papel para o campo
   ----------------------------------------------------------------------------
   O plano B quando o celular falha (bateria, chuva, tela que não liga no sol),
   como o POP de incidentes prevê: a mesma coleta feita em papel e digitada
   depois. Três folhas:

     - FOLHA DE COLETA: as parcelas na ordem de caminhada, uma coluna em
       branco por variável (e por subamostra, quando cabe), com cabeçalho do
       estudo e da avaliação e campo de assinatura.
     - PLANO DE APLICAÇÃO: os tratamentos com produto, dose e volume de calda,
       as parcelas de cada um na ordem de campo e linhas em branco para as
       condições (hora, temperatura, UR, vento, equipamento, bicos, pressão).
     - CROQUI: o desenho das parcelas (a tela manda o SVG que já existe) ou,
       sem posição no mapa, o esquema por bloco na ordem do sorteio.

   Este motor NÃO toca o DOM nem grava nada. Recebe os dados prontos e devolve
   HTML e CSS de impressão (A4). Papel não é registro do app: o que se escreve
   nele é digitado depois na grade, com a trilha de sempre.

   TRÊS REGRAS
   1. A ORDEM É A DE CAMPO. A folha segue o caminho do sorteio, bloco a bloco,
      porque é assim que se anda. A ordem do cadastro (T1, T2...) faria o
      avaliador pular de parcela em parcela.
   2. ÀS CEGAS QUANDO PEDIDO. Na avaliação cega a folha leva só o código da
      parcela: sem tratamento e sem produto.
   3. TUDO DE FORA PASSA POR ESCAPE. Nome de produto e de variável vêm do
      cadastro.
   ========================================================================== */
(function(raiz){
  'use strict';
  var VERSION='1.0.0';

  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function inteiro(v,d){ var n=parseInt(v,10); return isFinite(n)&&n>0?n:d; }

  /* COLUNAS DA COLETA. Cada variável ganha uma coluna por subamostra enquanto
     o total couber na folha deitada (14 colunas de nota); acima disso, uma
     coluna por variável e o aviso de anotar as subamostras no verso. */
  var MAX_COLUNAS=14;
  function colunas(variaveis){
    var vs=(variaveis||[]).filter(function(v){ return v&&String(v.nome||'').trim(); });
    var total=vs.reduce(function(a,v){ return a+inteiro(v.sub,1); },0);
    var abrir=total<=MAX_COLUNAS;
    var out=[];
    vs.forEach(function(v){
      var n=abrir?inteiro(v.sub,1):1;
      for(var i=1;i<=n;i++) out.push({nome:String(v.nome), sub:n>1?i:0, de:n, unidade:v.unidade||'', na:v.na||{}});
    });
    return {colunas:out, juntou:!abrir&&vs.some(function(v){ return inteiro(v.sub,1)>1; })};
  }

  /* TRATAMENTO INTEIRO NO PAPEL. Produto e dose quebram de linha em vez de
     sair cortados: é a dose que separa dois tratamentos do mesmo produto.
     Conta das linhas pela largura média da letra (8 pt = 1,5 mm). */
  var LINHA=7.4, LETRA=1.5;
  function quebra(texto, cabem){
    cabem=Math.max(4,Math.floor(cabem)); var n=1, usado=0;
    String(texto||'').split(/ +/).forEach(function(p){
      var t=p.length; if(!t) return;
      if(usado&&usado+1+t>cabem){ n++; usado=0; }
      while(t>cabem){ t-=cabem; n++; }
      usado+=(usado?1:0)+t;
    });
    return n;
  }
  function maior(lista){ return lista.reduce(function(a,x){ return Math.max(a,String(x==null?'':x).length); },0); }

  var CSS_BASE=
    '.fc-folha{box-sizing:border-box;width:210mm;min-height:297mm;padding:12mm 11mm 12mm;background:#fff;color:#000;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;font-size:10pt;line-height:1.25;page-break-after:always;break-after:page}'+
    '.fc-folha.fc-deitada{width:297mm;min-height:210mm;padding:10mm 10mm}'+
    '.fc-folha:last-child{page-break-after:auto;break-after:auto}'+
    '.fc-cab{display:flex;justify-content:space-between;gap:8mm;border-bottom:.5mm solid #000;padding-bottom:2.5mm;margin-bottom:3mm}'+
    '.fc-cab h1{font-size:14pt;margin:0 0 1mm;font-weight:800}'+
    '.fc-cab .fc-sub{font-size:9pt;color:#333}'+
    '.fc-cab .fc-pag{font-size:9pt;text-align:right;white-space:nowrap}'+
    '.fc-campos{display:grid;grid-template-columns:repeat(4,1fr);gap:1.5mm 4mm;margin:0 0 3mm;font-size:9pt}'+
    '.fc-campos div{border-bottom:.25mm solid #555;min-height:7mm;padding-top:.5mm}'+
    '.fc-campos b{display:block;font-size:7.5pt;font-weight:600;color:#333;text-transform:uppercase;letter-spacing:.02em}'+
    '.fc-campos .fc-dois{grid-column:span 2}.fc-campos .fc-quatro{grid-column:span 4}'+
    'table.fc-tab{width:100%;border-collapse:collapse;table-layout:fixed}'+
    'table.fc-tab th,table.fc-tab td{box-sizing:border-box;border:.25mm solid #000;padding:0 1.2mm;height:7.4mm;vertical-align:middle;overflow:hidden}'+
    'table.fc-tab th{font-size:8pt;font-weight:700;background:#eee;height:auto;padding:1mm 1.2mm;-webkit-print-color-adjust:exact;print-color-adjust:exact;word-break:break-word}'+
    'table.fc-tab td.fc-cod{font-weight:800;font-size:11pt;white-space:nowrap}'+
    'table.fc-tab td.fc-pq{font-size:8pt;line-height:1.1;color:#222;overflow-wrap:anywhere}'+
    /* Traço escrito e fundo cinza: o traço sai mesmo quando a impressora (ou o
       iPhone) não imprime fundo. */
    'table.fc-tab td.fc-na{background:#dcdcdc;color:#444;text-align:center;font-size:11pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}'+
    'table.fc-tab tr.fc-bloco td{border-top:.7mm solid #000}'+
    'table.fc-tab td.fc-livre{height:9mm}'+
    '.fc-nota{font-size:8pt;color:#333;margin:2mm 0 0}'+
    '.fc-ass{display:grid;grid-template-columns:2fr 2fr 1fr;gap:6mm;margin-top:6mm;font-size:8pt}'+
    '.fc-ass div{border-top:.25mm solid #000;padding-top:1mm}'+
    '.fc-croqui{display:flex;justify-content:center;align-items:flex-start}'+
    '.fc-croqui svg{max-width:100%;height:auto;max-height:240mm}'+
    '.fc-deitada .fc-croqui svg{max-height:165mm}'+
    '.fc-esq{display:flex;flex-direction:column;gap:2.5mm}'+
    '.fc-esq-bl{display:flex;align-items:stretch;gap:1.5mm}'+
    '.fc-esq-rot{flex:0 0 18mm;font-weight:700;font-size:9pt;display:flex;align-items:center}'+
    '.fc-esq-p{flex:1 1 0;border:.35mm solid #000;text-align:center;padding:1.5mm .5mm;min-width:0}'+
    '.fc-esq-p b{display:block;font-size:11pt}.fc-esq-p small{display:block;font-size:7.5pt;color:#333;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}';

  function cabecalho(titulo, e, extra, pag){
    var sub=[e.local, e.cultura, e.delineamento, e.parcela].filter(Boolean).map(esc).join(' · ');
    return '<div class="fc-cab"><div><h1>'+esc(titulo)+' — '+esc(e.codigo||'')+'</h1>'+
      '<div class="fc-sub">'+(e.nome&&e.nome!==e.codigo?esc(e.nome)+'<br>':'')+sub+(extra?'<br>'+extra:'')+'</div></div>'+
      '<div class="fc-pag">Agracta<br>'+(pag?esc(pag):'')+'</div></div>';
  }
  function campos(lista){
    return '<div class="fc-campos">'+lista.map(function(c){
      var cl=c.larg===4?' class="fc-quatro"':(c.larg===2?' class="fc-dois"':'');
      return '<div'+cl+'><b>'+esc(c.rotulo)+'</b>'+esc(c.valor||'')+'</div>';
    }).join('')+'</div>';
  }
  function assinatura(){
    return '<div class="fc-ass"><div>Nome</div><div>Assinatura</div><div>Data</div></div>';
  }

  /* FOLHA DE COLETA.
     d = {estudo:{codigo,nome,local,cultura,delineamento,parcela},
          avaliacao:{rotulo, data, momento, tipo},
          variaveis:[{nome, sub, unidade, na:{key:true}}],
          linhas:[{key, campo, ordem, bloco, tratId, produto}],  // na ordem de campo
          cego:bool, porFolha:int} */
  function coleta(d){
    d=d||{}; var e=d.estudo||{}, a=d.avaliacao||{};
    var C=colunas(d.variaveis), cols=C.colunas;
    if(!cols.length) cols=[{nome:'Nota',sub:0,de:1,na:{}},{nome:'',sub:0,de:1,na:{}},{nome:'',sub:0,de:1,na:{}}];
    var deitada=cols.length>5;
    var porFolha=inteiro(d.porFolha, deitada?18:28);
    var linhas=d.linhas||[];
    var paginas=[];
    var cego=!!d.cego;
    /* Numeração de campo igual à ordem (1, 2, 3…): as colunas Nº e Parcela
       repetiam o mesmo número em toda linha (rodada de 21/12). Fica só Parcela. */
    var semOrd=linhas.length>0&&linhas.every(function(l){ return String(l.ordem)===String(l.campo); });
    var lCod=Math.min(38,Math.max(deitada?16:18,maior(linhas.map(function(l){ return l.campo; }))*2.6+2.6)), lOrd=semOrd?0:9, lBl=deitada?11:12, lTrat=cego?0:(deitada?34:30), lObs=deitada?34:28;
    var resto=(deitada?277:188)-lCod-lOrd-lBl-lTrat-lObs;
    var trat=function(l){ return String(l.tratId==null?'':l.tratId)+(l.produto?' · '+String(l.produto).replace(/(\d) (?=(?:mL|L|g|kg|mg)\b|%)/g,'$1\u00a0'):''); };
    /* Nome de variável não parte no meio da palavra: a coluna cresce até 22 mm
       e a letra do cabeçalho diminui até a maior palavra caber (8 pt = 1,5 mm). */
    var palavra=maior(cols.reduce(function(v,c){ return v.concat(String(c.nome).split(/\s+/), c.unidade&&!c.sub?String(c.unidade).split(/\s+/).map(function(u){ return '('+u+')'; }):[]); },[]));
    var minNota=Math.min(22,Math.max(18,palavra*1.5+2.6));
    /* Com poucas variáveis sobra largura: vai para o tratamento. */
    var mais=cego?0:Math.max(0,Math.min(maior(linhas.map(trat))*LETRA+2.6-lTrat, resto-cols.length*minNota));
    lTrat+=mais; resto-=mais;
    var lNota=Math.max(9,resto/cols.length);
    var ptNota=Math.max(5.5,Math.min(8,8*(lNota-2.6)/(palavra*1.5||1)));
    /* Linha alta conta mais, para a folha não passar de uma página. */
    var fatias=[[]], usado=0;
    linhas.forEach(function(l){
      var alt=cego?1:Math.max(1,(quebra(trat(l),(lTrat-2.4)/LETRA)*3.1+0.6)/LINHA);
      var at=fatias[fatias.length-1];
      if(at.length&&usado+alt>porFolha+1e-6){ at=[]; fatias.push(at); usado=0; }
      at.push(l); usado+=alt;
    });
    var total=fatias.length, blocoAnt=null;
    var head='<tr>'+(semOrd?'':'<th style="width:'+lOrd+'mm">Nº</th>')+'<th style="width:'+lCod+'mm">Parcela</th><th style="width:'+lBl+'mm">Bloco</th>'+
      (cego?'':'<th style="width:'+lTrat+'mm">Tratamento</th>')+
      cols.map(function(c){ return '<th style="width:'+lNota.toFixed(1)+'mm'+(ptNota<8?';font-size:'+ptNota.toFixed(1)+'pt':'')+'">'+esc(c.nome)+(c.sub?' '+c.sub:'')+(c.unidade&&!c.sub?' <span style="font-weight:400">('+esc(c.unidade)+')</span>':'')+'</th>'; }).join('')+
      '<th style="width:'+lObs+'mm">Obs.</th></tr>';
    var extra=[a.rotulo?'Avaliação: <b>'+esc(a.rotulo)+'</b>':'', a.tipo?esc(a.tipo):'', cego?'<b>Avaliação às cegas</b>: a folha não mostra tratamento':''].filter(Boolean).join(' · ');
    for(var p=0;p<total;p++){
      var fatia=fatias[p];
      var corpo=fatia.map(function(l){
        var novoBloco=blocoAnt!==null&&String(l.bloco)!==String(blocoAnt);
        blocoAnt=l.bloco;
        return '<tr'+(novoBloco?' class="fc-bloco"':'')+'>'+(semOrd?'':'<td>'+esc(l.ordem)+'</td>')+'<td class="fc-cod">'+esc(l.campo)+'</td><td>'+esc(l.bloco)+'</td>'+
          (cego?'':'<td class="fc-pq">'+esc(trat(l))+'</td>')+
          cols.map(function(c){ return c.na&&c.na[l.key]?'<td class="fc-na" title="não se avalia">—</td>':'<td></td>'; }).join('')+
          '<td></td></tr>';
      }).join('');
      if(!fatia.length) corpo='<tr><td colspan="'+(4+cols.length+(cego?-1:0)+1-(semOrd?1:0))+'">Sem parcelas cadastradas.</td></tr>';
      paginas.push('<section class="fc-folha'+(deitada?' fc-deitada':'')+'">'+
        cabecalho('Folha de coleta', e, extra, 'Folha '+(p+1)+' de '+total)+
        (p===0?campos([{rotulo:'Data',valor:a.data||''},{rotulo:'Hora início'},{rotulo:'Hora fim'},{rotulo:'Momento',valor:a.momento||''},
                       {rotulo:'Avaliador',larg:2},{rotulo:'Estádio (BBCH)'},{rotulo:'Clima no momento'}]):'')+
        '<table class="fc-tab"><thead>'+head+'</thead><tbody>'+corpo+'</tbody></table>'+
        (p===total-1?('<p class="fc-nota">Célula com traço: variável que não se avalia nesta parcela ou parcela perdida. '+
          (C.juntou?'Há variáveis com subamostras que não couberam em colunas: anote cada subamostra no verso, com o código da parcela. ':'')+
          'Digite depois na grade do Agracta; o papel fica com o estudo.</p>'+assinatura()):'')+
        '</section>');
    }
    return {css:CSS_BASE, paginas:paginas, corpo:paginas.join(''), folhas:paginas.length, colunas:cols.length, deitada:deitada};
  }

  /* PLANO DE APLICAÇÃO.
     d = {estudo:{...}, aplicacao:{rotulo, previsto},
          tratamentos:[{id, produto, dose, volume, veiculo, testemunha, parcelas:['101','205',...]}],
          cego:false} */
  function aplicacao(d){
    d=d||{}; var e=d.estudo||{}, a=d.aplicacao||{};
    var ts=d.tratamentos||[];
    var linhas=ts.map(function(t){
      var prod=t.testemunha&&!t.produto?'Testemunha (sem aplicação)':(t.produto||'—');
      return '<tr><td class="fc-cod">'+esc(t.id)+'</td><td>'+esc(prod)+'</td><td>'+esc(t.dose||'')+'</td><td>'+esc(t.volume||'')+(t.veiculo?' <span style="font-size:8pt">em '+esc(t.veiculo)+'</span>':'')+'</td>'+
        '<td class="fc-pq" style="white-space:normal;font-size:8.5pt">'+esc((t.parcelas||[]).join(', '))+'</td><td></td><td></td><td></td></tr>';
    }).join('');
    var pag='<section class="fc-folha fc-deitada">'+
      cabecalho('Plano de aplicação', e, a.rotulo?'Aplicação: <b>'+esc(a.rotulo)+'</b>'+(a.previsto?' · prevista para '+esc(a.previsto):''):'', '')+
      campos([{rotulo:'Data'},{rotulo:'Hora início'},{rotulo:'Hora fim'},{rotulo:'Estádio (BBCH)'},
              {rotulo:'Temperatura (°C)'},{rotulo:'Umidade relativa (%)'},{rotulo:'Vento (km/h e direção)'},{rotulo:'Céu'},
              {rotulo:'Aplicador',larg:2},{rotulo:'Equipamento'},{rotulo:'Bicos'},
              {rotulo:'Pressão'},{rotulo:'Volume de calda (L/ha)'},{rotulo:'Velocidade / faixa'},{rotulo:'Lote dos produtos'}])+
      '<table class="fc-tab"><thead><tr><th style="width:14mm">Trat.</th><th style="width:58mm">Produto</th><th style="width:30mm">Dose</th><th style="width:30mm">Calda</th>'+
      '<th>Parcelas, na ordem de campo</th><th style="width:26mm">Qtd. pesada / medida</th><th style="width:22mm">Calda preparada</th><th style="width:22mm">Conferido</th></tr></thead>'+
      '<tbody>'+(linhas||'<tr><td colspan="8">Sem tratamentos cadastrados.</td></tr>')+'</tbody></table>'+
      '<p class="fc-nota">Aplique na ordem das parcelas. Anote o que mudou do plano (dose, calda, parcela pulada) no verso. Registre depois em Aplicações, no Agracta.</p>'+
      assinatura()+'</section>';
    return {css:CSS_BASE, paginas:[pag], corpo:pag, folhas:1};
  }

  /* CROQUI. Com o SVG do croqui posicionado, ele entra inteiro; sem posição,
     um esquema por bloco, na ordem do sorteio, sem escala.
     d = {estudo, svg, blocos:[{rotulo, parcelas:[{campo, tratId}]}], cego} */
  function croqui(d){
    d=d||{}; var e=d.estudo||{};
    var corpo, deitada=false;
    if(d.svg){
      var m=String(d.svg).match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
      deitada=!!(m&&parseFloat(m[1])>parseFloat(m[2])*1.1);
      corpo='<div class="fc-croqui">'+String(d.svg)+'</div>';
    }else{
      corpo='<div class="fc-esq">'+(d.blocos||[]).map(function(b){
        return '<div class="fc-esq-bl"><div class="fc-esq-rot">'+esc(b.rotulo)+'</div>'+
          (b.parcelas||[]).map(function(p){ return '<div class="fc-esq-p"><b>'+esc(p.campo)+'</b>'+(d.cego?'':'<small>'+esc(p.tratId)+'</small>')+'</div>'; }).join('')+'</div>';
      }).join('')+'</div><p class="fc-nota">Esquema sem escala, na ordem do sorteio de cada bloco. Posicione o croqui no mapa para imprimir o desenho em metros.</p>';
      deitada=(d.blocos||[]).some(function(b){ return (b.parcelas||[]).length>8; });
    }
    var pag='<section class="fc-folha'+(deitada?' fc-deitada':'')+'">'+cabecalho('Croqui', e, '', '')+corpo+'</section>';
    return {css:CSS_BASE, paginas:[pag], corpo:pag, folhas:1, deitada:deitada};
  }

  /* Junta as partes num documento só. A4 em pé e deitada convivem: cada
     folha diz o seu tamanho pela classe e o @page nomeado segue. */
  function documento(partes){
    var ps=(partes||[]).filter(Boolean), pags=[];
    ps.forEach(function(p){ pags=pags.concat(p.paginas||[]); });
    var css=CSS_BASE+'@page{size:A4 portrait;margin:0}@page deitada{size:A4 landscape;margin:0}.fc-deitada{page:deitada}';
    return {css:css, paginas:pags, corpo:pags.join(''), folhas:pags.length};
  }

  var API={VERSION:VERSION, colunas:colunas, coleta:coleta, aplicacao:aplicacao, croqui:croqui, documento:documento, CSS:CSS_BASE};
  if(typeof module!=='undefined' && module.exports) module.exports=API;
  if(raiz) raiz.FolhasCampoCore=API;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this));
