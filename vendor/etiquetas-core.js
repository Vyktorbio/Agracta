/* ============================================================================
   EtiquetasCore — etiquetas com QR de parcela, estaca e frasco
   ----------------------------------------------------------------------------
   No campo, quem avalia procura a parcela na grade pelo número escrito na
   estaca. Com QR, o celular lê a estaca (ou o frasco que veio da parcela) e a
   grade abre direto na parcela certa. Os concorrentes já faziam isso.

   Este motor NÃO toca o DOM nem grava nada. Ele:
     - monta o texto que vai dentro do QR e lê esse texto de volta;
     - acha a parcela do estudo aberto a partir do que foi lido (QR, leitor
       Bluetooth ou o código digitado à mão);
     - monta as etiquetas (parcela, estaca, frasco) a partir das linhas da
       grade, na ordem de campo;
     - distribui as etiquetas nas folhas (A4 com várias etiquetas ou rolo
       térmico) e devolve o HTML de impressão e o CSV.

   O QUE VAI NO QR
     AGRQ1|<tipo>|<quadra>|<estudo>|<parcela>[|<frasco>]
   tipo: P (parcela), E (estaca) ou F (frasco). Cada parte passa por
   encodeURIComponent, então um "|" no id nunca quebra a leitura. O QR leva
   ids, não nomes: o nome do tratamento pode ser corrigido depois e a
   etiqueta impressa continua valendo.

   QUATRO REGRAS
   1. A ETIQUETA SÓ ABRE O ESTUDO DELA. Uma etiqueta de outro estudo é dita
      como tal e não leva a parcela nenhuma do estudo aberto.
   2. A CHAVE É A DA GRADE (tratamento + repetição). O mesmo pote de bancada
      muda de lugar a cada rodízio; a chave não muda, e a etiqueta acompanha.
   3. DIGITAR TAMBÉM VALE. Leitor Bluetooth "digita" o texto do QR; quem não tem
      câmera digita o código da parcela (101, 1A...). As duas coisas chegam aqui.
   4. ÀS CEGAS QUANDO PEDIDO. Sem "mostrar tratamento", a etiqueta não traz o
      tratamento nem o produto, só o número da parcela.
   ========================================================================== */
(function(raiz){
  'use strict';
  var VERSION=1, PREFIXO='AGRQ1';
  var TIPOS={P:'parcela',E:'estaca',F:'frasco'};
  var LETRA={parcela:'P',estaca:'E',frasco:'F'};

  function s(x){ return x==null?'':String(x); }
  function escHtml(x){ return s(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function num(x,d){ var n=parseInt(x,10); return isFinite(n)?n:d; }

  /* ---------------- o texto do QR ---------------- */
  function payload(o){
    o=o||{};
    var letra=LETRA[o.tipo]||(TIPOS[o.tipo]?o.tipo:'P');
    var partes=[PREFIXO,letra,s(o.qid),s(o.sid),s(o.key)].map(function(p,i){ return i<2?p:encodeURIComponent(p); });
    if(letra==='F' && o.n!=null && o.n!=='') partes.push(encodeURIComponent(s(o.n)));
    return partes.join('|');
  }
  /* Lê o texto de uma etiqueta do Agracta. Qualquer outra coisa devolve null. */
  function ler(texto){
    var t=s(texto).replace(/^\s+|\s+$/g,'');
    if(t.indexOf(PREFIXO+'|')!==0) return null;
    var p=t.split('|');
    if(p.length<5||!TIPOS[p[1]]) return null;
    var dec=function(x){ try{ return decodeURIComponent(x); }catch(e){ return null; } };
    var qid=dec(p[2]), sid=dec(p[3]), key=dec(p[4]);
    if(qid==null||sid==null||key==null||!sid||!key) return null;
    var out={tipo:TIPOS[p[1]], qid:qid, sid:sid, key:key};
    if(p[1]==='F' && p.length>5){ var n=dec(p[5]); if(n!=null&&n!=='') out.n=n; }
    return out;
  }

  /* Chave opaca determinística para modo às cegas: não expõe tratId nem rep no QR/CSV. */
  function fnv(str, seed){
    var h=seed>>>0;
    for(var i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619)>>>0; }
    return h>>>0;
  }
  function chaveCega(qid, sid, key){
    var base=s(qid)+'\x1f'+s(sid)+'\x1f'+s(key);
    var h1=fnv(base,2166136261).toString(36), h2=fnv(base+'\x1f2',2246822519).toString(36);
    while(h1.length<7) h1='0'+h1;
    while(h2.length<7) h2='0'+h2;
    return '~'+h1+h2;
  }

  /* O código que a pessoa vê e escreve: o número da parcela no campo, quando
     a randomização deu um; senão o código de tratamento+repetição (1A) ou, às
     cegas, um índice neutro (#1, #2…) sem revelar o tratamento. */
  function codigo(row, opts){
    row=row||{};
    if(row.parcela!=null && s(row.parcela)!=='') return s(row.parcela);
    if(opts && opts.cego) return '#'+(opts.indice||1);
    return s(row.campo||row.label||row.key);
  }
  function norm(x){ return s(x).replace(/\s+/g,'').toLowerCase(); }

  /* Acha a parcela a partir do que chegou (QR, leitor ou digitado).
     atual = {qid, sid} do estudo aberto. Devolve:
       {ok:true, row, via:'qr'|'codigo', lido}
       {ok:false, motivo:'vazio'|'outro_estudo'|'nao_achou'|'ambiguo', lido, candidatos} */
  function achar(rows, texto, atual){
    rows=rows||[]; atual=atual||{};
    var t=s(texto).replace(/^\s+|\s+$/g,'');
    if(!t) return {ok:false, motivo:'vazio'};
    var lido=ler(t);
    if(lido){
      if((atual.sid!=null && lido.sid!==s(atual.sid)) || (atual.qid!=null && atual.qid!=='' && lido.qid!==s(atual.qid)))
        return {ok:false, motivo:'outro_estudo', lido:lido};
      var r=null; rows.some(function(x){ if(s(x.key)===lido.key){ r=x; return true; } return false; });
      if(!r && lido.key.charAt(0)==='~'){
        rows.some(function(x){ if(chaveCega(lido.qid,lido.sid,x.key)===lido.key){ r=x; return true; } return false; });
      }
      return r?{ok:true, row:r, via:'qr', lido:lido}:{ok:false, motivo:'nao_achou', lido:lido};
    }
    /* Digitado: o número da parcela, o código 1A, ou a chave da grade. */
    var alvo=norm(t), achados=[];
    rows.forEach(function(x){
      var cands=[codigo(x), x.campo, x.label, x.key];
      if(cands.some(function(c){ return c!=null && s(c)!=='' && norm(c)===alvo; })) achados.push(x);
    });
    if(achados.length===1) return {ok:true, row:achados[0], via:'codigo'};
    if(achados.length>1) return {ok:false, motivo:'ambiguo', candidatos:achados};
    return {ok:false, motivo:'nao_achou'};
  }

  /* ---------------- modelos de folha (milímetros) ---------------- */
  var MODELOS=[
    {id:'a4-3x8',   nome:'Folha A4 · 24 etiquetas de 70 × 37 mm (3 × 8)',        pagina:{w:210,h:297}, etq:{w:70,h:37},     cols:3, linhas:8,  margem:{top:0.5,left:0},  vao:{x:0,y:0}, para:'parcela'},
    {id:'a4-2x5',   nome:'Folha A4 · 10 etiquetas de 105 × 57 mm (2 × 5), estaca', pagina:{w:210,h:297}, etq:{w:105,h:57},    cols:2, linhas:5,  margem:{top:6,left:0},    vao:{x:0,y:0}, para:'estaca'},
    {id:'a4-4x10',  nome:'Folha A4 · 40 etiquetas de 48,5 × 25,4 mm (4 × 10), frasco', pagina:{w:210,h:297}, etq:{w:48.5,h:25.4}, cols:4, linhas:10, margem:{top:21.5,left:8}, vao:{x:0,y:0}, para:'frasco'},
    {id:'termica-50x30', nome:'Rolo térmico · 50 × 30 mm, uma por etiqueta', pagina:{w:50,h:30}, etq:{w:50,h:30}, cols:1, linhas:1, margem:{top:0,left:0}, vao:{x:0,y:0}, para:'frasco'},
    {id:'termica-60x40', nome:'Rolo térmico · 60 × 40 mm, uma por etiqueta', pagina:{w:60,h:40}, etq:{w:60,h:40}, cols:1, linhas:1, margem:{top:0,left:0}, vao:{x:0,y:0}, para:'parcela'}
  ];
  function modelo(id){ var m=null; MODELOS.some(function(x){ if(x.id===id){ m=x; return true; } return false; }); return m||MODELOS[0]; }
  function modeloPadrao(tipo){ var m=null; MODELOS.some(function(x){ if(x.para===tipo){ m=x; return true; } return false; }); return m||MODELOS[0]; }

  /* ---------------- as etiquetas ----------------
     rows: linhas da grade (na ordem de campo). estudo: {qid, sid, codigo, local, unidade}.
     opts: {tipo, mostrarTrat (padrão true), copias (frascos por parcela), rep (só esta repetição)} */
  function montar(rows, estudo, opts){
    rows=rows||[]; estudo=estudo||{}; opts=opts||{};
    var tipo=LETRA[opts.tipo]?opts.tipo:'parcela';
    var mostrar=opts.mostrarTrat!==false;
    var copias=tipo==='frasco'?Math.max(1,Math.min(50,num(opts.copias,1))):1;
    var unidade=s(estudo.unidade)||'parcela', Un=unidade.charAt(0).toUpperCase()+unidade.slice(1);
    var out=[];
    rows.forEach(function(r, idx){
      if(opts.rep!=null && opts.rep!=='' && s(r.rep)!==s(opts.rep)) return;
      for(var i=1;i<=copias;i++){
        var cod=codigo(r,{cego:!mostrar,indice:r.ordem||(idx+1)}), linhas=[];
        linhas.push(Un+(estudo.codigo?' · '+s(estudo.codigo):''));
        if(mostrar){
          var trat=s(r.tratId)+' · rep '+s(r.repDisplay||r.rep);
          if(r.parcela!=null && s(r.parcela)!=='' && r.campo && s(r.campo)!==cod) trat+=' ('+s(r.campo)+')';
          linhas.push(trat);
          if(r.produto) linhas.push(s(r.produto)+(r.dose?' · '+s(r.dose):''));
          else if(r.dose) linhas.push(s(r.dose));
        }
        if(tipo==='frasco'){
          if(copias>1) linhas.push('Frasco '+i+' de '+copias);
          linhas.push('Data ____/____');
        } else if(estudo.local) linhas.push(s(estudo.local));
        var qrKey=mostrar?r.key:chaveCega(estudo.qid,estudo.sid,r.key);
        out.push({
          tipo:tipo, key:r.key, codigo:cod, linhas:linhas, n:(tipo==='frasco'&&copias>1)?i:null,
          qr:payload({tipo:tipo, qid:estudo.qid, sid:estudo.sid, key:qrKey, n:(tipo==='frasco'&&copias>1)?i:null})
        });
      }
    });
    return out;
  }

  /* Distribui nas folhas. inicio = número da primeira etiqueta livre na folha
     (1 = folha nova). Devolve [[{etq, x, y}], ...] com x/y em mm. */
  function paginas(etqs, mod, inicio){
    mod=mod||MODELOS[0];
    var porFolha=mod.cols*mod.linhas, pular=Math.max(0,Math.min(porFolha-1,num(inicio,1)-1));
    var folhas=[], pos=pular, atual=null;
    (etqs||[]).forEach(function(e){
      if(!atual||pos>=porFolha){ atual=[]; folhas.push(atual); if(folhas.length>1) pos=0; }
      var c=pos%mod.cols, l=Math.floor(pos/mod.cols);
      atual.push({etq:e, x:mod.margem.left+c*(mod.etq.w+mod.vao.x), y:mod.margem.top+l*(mod.etq.h+mod.vao.y)});
      pos++;
    });
    return folhas;
  }

  /* ---------------- o desenho do QR em SVG ----------------
     gerador: a função qrcode do qrcode-generator (vendor/qrcode-generator.js). */
  function matriz(texto, gerador){
    var g=gerador||(raiz&&raiz.qrcode);
    if(typeof g!=='function') throw new Error('gerador de QR ausente');
    var q=g(0,'M'); q.addData(s(texto),'Byte'); q.make();
    var n=q.getModuleCount(), m=[];
    for(var r=0;r<n;r++){ var linha=[]; for(var c=0;c<n;c++) linha.push(q.isDark(r,c)?1:0); m.push(linha); }
    return m;
  }
  function svg(texto, gerador){
    var m=matriz(texto,gerador), n=m.length, borda=2, total=n+2*borda, d='';
    for(var r=0;r<n;r++){
      for(var c=0;c<n;c++){
        if(!m[r][c]) continue;
        var ini=c; while(c+1<n && m[r][c+1]) c++;
        d+='M'+(ini+borda)+' '+(r+borda)+'h'+(c-ini+1)+'v1h-'+(c-ini+1)+'z';
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+total+' '+total+'" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="'+total+'" height="'+total+'" fill="#fff"/><path d="'+d+'" fill="#000"/></svg>';
  }

  /* ---------------- texto que cabe inteiro ----------------
     Código e dose cortados deixam o frasco sem identificação. A linha longa
     quebra; o código longo diminui; se ainda faltar altura, o código cede
     primeiro e a letra miúda depois, até 1,6 mm. Medidas em mm. */
  function largura(t){ /* em "em", pela classe da letra (sans-serif comum) */
    var a=0; t=s(t);
    for(var i=0;i<t.length;i++){ var c=t.charAt(i);
      a+=/[MWmw%@—]/.test(c)?0.88:/[A-ZÀ-Ý&]/.test(c)?0.71:/[ijltfr.,:;·|!()\/\- ]/.test(c)?0.34:0.57; }
    return a;
  }
  function quebra(texto, cabe){
    var n=1, usado=0;
    s(texto).split(/ +/).forEach(function(p){
      if(!p) return;
      var t=largura(p);
      if(usado&&usado+0.34+t>cabe){ n++; usado=0; }
      if(t>cabe){ var m=Math.ceil(t/Math.max(0.9,cabe-0.6)); n+=m-1; t=0.6*cabe; }
      usado+=(usado?0.34:0)+t;
    });
    return n;
  }
  /* Número e unidade na mesma linha. */
  function junto(t){ return s(t).replace(/(\d) (?=(?:mL|L|g|kg|mg)\b|%)/g,'$1\u00a0'); }
  function caber(e, larg, alt, grande, pequeno){
    var l=pequeno, cod=Math.max(pequeno*1.25, Math.min(grande, larg/(Math.max(0.5,largura(e.codigo))*1.08))), meio=cod*0.7;
    var altura=function(){
      return 1.12*(quebra(e.codigo,larg/(cod*1.07))*cod+(e.linhas||[]).reduce(function(a,x){ return a+quebra(junto(x),larg/l); },0)*l);
    };
    while(altura()>alt&&cod>Math.max(meio,l*1.25)+0.1) cod-=0.1;
    while(altura()>alt&&l>1.65) l-=0.05;
    while(altura()>alt&&cod>l*1.25+0.1) cod-=0.1;
    return {cod:cod, linha:l, altura:altura()};
  }

  /* ---------------- HTML de impressão ----------------
     Devolve {css, corpo}: o app põe o corpo numa raiz de impressão e o css numa
     <style>. Tudo em mm, para sair na medida da folha de etiqueta. */
  function html(etqs, mod, opts, gerador){
    mod=mod||MODELOS[0]; opts=opts||{};
    var folhas=paginas(etqs,mod,opts.inicio);
    var w=mod.etq.w, h=mod.etq.h, pad=Math.max(1.2,Math.min(3,h*0.06));
    var qr=Math.min(h-2*pad, w*0.46);
    var grande=Math.max(3.2,Math.min(14,(h-2*pad)*(etqs.length&&etqs[0].tipo==='estaca'?0.34:0.28)));
    var pequeno=Math.max(1.9,Math.min(3.6,(h-2*pad)*0.08));
    var css='@page{size:'+mod.pagina.w+'mm '+mod.pagina.h+'mm;margin:0}'+
      '.etq-folha{position:relative;width:'+mod.pagina.w+'mm;height:'+mod.pagina.h+'mm;overflow:hidden;background:#fff;page-break-after:always;break-after:page}'+
      '.etq-folha:last-child{page-break-after:auto;break-after:auto}'+
      '.etq{position:absolute;box-sizing:border-box;width:'+w+'mm;height:'+h+'mm;padding:'+pad.toFixed(2)+'mm;display:flex;gap:'+pad.toFixed(2)+'mm;align-items:center;color:#000;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;overflow:hidden}'+
      '.etq-qr{flex:0 0 '+qr.toFixed(2)+'mm;width:'+qr.toFixed(2)+'mm;height:'+qr.toFixed(2)+'mm}.etq-qr svg{width:100%;height:100%;display:block}'+
      '.etq-txt{flex:1 1 auto;min-width:0;line-height:1.12}'+
      '.etq-cod{font-weight:800;font-size:'+grande.toFixed(2)+'mm;letter-spacing:-.02em;overflow-wrap:anywhere}'+
      '.etq-l{font-size:'+pequeno.toFixed(2)+'mm;overflow-wrap:anywhere}'+
      (opts.contorno?'.etq{outline:.2mm dashed #999;outline-offset:-.1mm}':'');
    var pags=folhas.map(function(f){
      return '<div class="etq-folha">'+f.map(function(p){
        var e=p.etq, k=caber(e, w-3*pad-qr, h-2*pad, grande, pequeno);
        var tam=function(v,padrao){ return Math.abs(v-padrao)<0.01?'':' style="font-size:'+v.toFixed(2)+'mm"'; };
        return '<div class="etq" style="left:'+p.x.toFixed(2)+'mm;top:'+p.y.toFixed(2)+'mm">'+
          '<div class="etq-qr">'+svg(e.qr,gerador)+'</div>'+
          '<div class="etq-txt"><div class="etq-cod"'+tam(k.cod,grande)+'>'+escHtml(e.codigo)+'</div>'+
          e.linhas.map(function(l){ return '<div class="etq-l"'+tam(k.linha,pequeno)+'>'+escHtml(junto(l))+'</div>'; }).join('')+'</div></div>';
      }).join('')+'</div>';
    });
    return {css:css, corpo:pags.join(''), paginas:pags, folhas:folhas.length, etiquetas:(etqs||[]).length};
  }

  /* CSV para quem imprime pelo programa da impressora térmica (Zebra, Brother):
     o texto do QR vai numa coluna e o programa monta o código. */
  function csv(etqs){
    var q=function(x){ x=s(x); if(/^[=+@-]/.test(x)&&!/^[+-]?\d*[.,]?\d+$/.test(x)) x="'"+x; /* no Excel viraria fórmula */ return /[";\n\r]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x; };
    var linhas=['tipo;codigo;linha1;linha2;linha3;linha4;qr'];
    (etqs||[]).forEach(function(e){
      var l=e.linhas||[];
      linhas.push([e.tipo,e.codigo,l[0],l[1],l[2],l[3],e.qr].map(q).join(';'));
    });
    return '\ufeff'+linhas.join('\r\n')+'\r\n';
  }

  var API={VERSION:VERSION, PREFIXO:PREFIXO, TIPOS:TIPOS, MODELOS:MODELOS,
           payload:payload, ler:ler, chaveCega:chaveCega, codigo:codigo, achar:achar,
           modelo:modelo, modeloPadrao:modeloPadrao, montar:montar, paginas:paginas,
           matriz:matriz, svg:svg, caber:caber, html:html, csv:csv};
  if(typeof module!=='undefined' && module.exports) module.exports=API;
  if(raiz) raiz.EtiquetasCore=API;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this));
