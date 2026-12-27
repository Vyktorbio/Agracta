/* AGRACTA — MAPA: CROQUI DO ENSAIO NO MAPA
 *
 * Tirado do app.js na versão 528, sem mudar o corpo de nenhuma função.
 * Aqui moram: o eixo e o centro da quadra, a posição salva do croqui, a grade
 * das parcelas, a escala do texto, o desenho na camada do mapa, a camada,
 * o liga e desliga e o botão no mapa.
 *
 * As variáveis do croqui (_croquiLayer, _croquiOn e companhia) continuam no
 * app.js: _croquiOn lê o aparelho ao carregar, e isso fica no app.js.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o aparelho
 * nem a nuvem.
 */
/* ============ CROQUI DO ENSAIO NO MAPA =====================================
   Até aqui o mapa dizia ONDE é a quadra e a ficha dizia COMO é o ensaio. Quem
   chegava no talhão tinha de juntar as duas coisas de cabeça: "o croqui começa
   naquele canto, o bloco 1 é essa faixa aqui". Agora o desenho fica no chão
   certo, na escala certa, do lado do que já está no mapa.

   O QUE É DESENHADO É O QUE JÁ ESTAVA CADASTRADO. Tratamentos, repetições,
   tamanho da parcela e a ordem sorteada saem do estudo; a geometria sai do
   motor puro (vendor/croqui-campo-core.js). Aqui só mora a ligação com o mapa:
   camada, pegadores, painel e o botão que liga e desliga.

   ONDE A POSIÇÃO MORA. Dentro do estudo (`study.croqui`), não num armazém
   novo. O croqui é do ensaio, não do mapa — se o ensaio for para outra quadra
   ou for exportado, a posição vai junto. E, de quebra, ela sincroniza pelo
   caminho que já existe: `_mergeStudy` carrega os campos escalares do estudo e
   a edição mais nova vence, com o carimbo `_ts` que o salvamento põe.

   POR QUE O CANTO E NÃO O CENTRO. A âncora salva é o canto da primeira parcela
   do primeiro bloco. É a referência que se acha no campo — ninguém acha o
   centro de um ensaio andando — e é o ponto que o GPS vai marcar quando essa
   parte entrar. O centro continua existindo, mas só como pegador de arrastar. */

/* O EIXO DA QUADRA — para o croqui já nascer alinhado com ela.
   Mesmo retângulo mínimo de quadraDims, mas guardando a direção do lado maior.
   Sem isto o croqui nasce apontando para o norte dentro de uma quadra torta, e
   a primeira coisa que o usuário faz é girar na mão. */
function quadraEixo(id){
  ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts||pts.length<3) return 0;
  var la0=0,lo0=0; pts.forEach(function(p){la0+=p[0];lo0+=p[1];}); la0/=pts.length; lo0/=pts.length;
  var k=Math.cos(la0*Math.PI/180);
  var m=pts.map(function(p){ return {x:(p[1]-lo0)*111320*k, y:(p[0]-la0)*110540}; });
  /* Retângulo mínimo sobre o contorno convexo, como quadraDims. Antes valia a
     aresta mais longa do polígono: numa quadra com pontos inseridos no meio dos
     lados maiores, o lado menor virava a "aresta mais longa" e o croqui nascia
     girado 90°. */
  var P=m.slice().sort(function(a,b){ return a.x-b.x || a.y-b.y; });
  function cross(o,a,b){ return (a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x); }
  var lo=[],up=[],i;
  for(i=0;i<P.length;i++){ while(lo.length>=2 && cross(lo[lo.length-2],lo[lo.length-1],P[i])<=0) lo.pop(); lo.push(P[i]); }
  for(i=P.length-1;i>=0;i--){ while(up.length>=2 && cross(up[up.length-2],up[up.length-1],P[i])<=0) up.pop(); up.push(P[i]); }
  lo.pop(); up.pop(); var H=lo.concat(up); if(H.length<3) H=m;
  var best=null;
  for(i=0;i<H.length;i++){
    var a=H[i], b=H[(i+1)%H.length], ex=b.x-a.x, ey=b.y-a.y, len=Math.sqrt(ex*ex+ey*ey);
    if(len<1e-9) continue;
    var ux=ex/len, uy=ey/len, minu=1e18,maxu=-1e18,minv=1e18,maxv=-1e18;
    for(var j=0;j<H.length;j++){ var du=H[j].x*ux+H[j].y*uy, dv=-H[j].x*uy+H[j].y*ux;
      if(du<minu)minu=du; if(du>maxu)maxu=du; if(dv<minv)minv=dv; if(dv>maxv)maxv=dv; }
    var wl=maxu-minu, hl=maxv-minv, area=wl*hl;
    /* direção do lado MAIOR do retângulo: a da aresta, ou a perpendicular */
    if(!best || area<best.area-1e-9) best = (wl>=hl) ? {area:area, ex:ux, ey:uy} : {area:area, ex:-uy, ey:ux};
  }
  if(!best) return 0;
  /* +y local aponta na direção do lado maior: mesma convenção do motor. */
  return Math.atan2(-best.ex, best.ey);
}
function quadraCentro(id){
  ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts||!pts.length) return null;
  return polyCentroid(pts);
}

/* A posição salva, limpa de qualquer lixo. Sem lat/lng válidos não há croqui —
   um par de coordenadas quebrado desenharia o ensaio no meio do oceano. */
function croquiPos(st){
  var c=st&&st.croqui; if(!c) return null;
  var lat=parseFloat(c.lat), lng=parseFloat(c.lng);
  if(!isFinite(lat)||!isFinite(lng)) return null;
  return { lat:lat, lng:lng, ang:parseFloat(c.ang)||0,
    colunas:Math.max(0,parseInt(c.colunas,10)||0),
    serpentina:(c.serpentina===undefined)?true:!!c.serpentina,
    espacamento:Math.max(0,parseFloat(c.espacamento)||0),
    carreador:Math.max(0,parseFloat(c.carreador)||0),
    /* parcelas marcadas uma a uma no mapa (croqui-livre.js); sem isso, grade */
    livre:(typeof _croquiLivreLimpo==='function'?_croquiLivreLimpo(c.livre):null) };
}
function _croquiLivreLimpo(l){
  if(!l||!Array.isArray(l.itens)||!l.itens.length) return null;
  var n=function(v){ v=parseFloat(v); return isFinite(v)?v:0; };
  var itens=l.itens.filter(function(it){ return it&&parseInt(it.ordem,10)>0; }).map(function(it){
    var o={ordem:parseInt(it.ordem,10)};
    if(Array.isArray(it.partes)&&it.partes.length) o.partes=it.partes.map(function(q){ return {x:n(q.x),y:n(q.y),r:Math.max(0.2,n(q.r)||1)}; });
    else { o.x=n(it.x); o.y=n(it.y); o.w=Math.max(0.2,n(it.w)); o.h=Math.max(0.2,n(it.h)); }
    return o;
  });
  return itens.length?{tipo:(l.tipo==='ret'?'ret':'ponto'),itens:itens}:null;
}
/* O desenho experimental que o motor precisa, tirado do estudo. */
function croquiGrade(st,pos){
  st=normalizeStudy(st);
  var dim=(typeof _parseParcelaDim==='function')?_parseParcelaDim((st.protocolo||{}).tamanhoParcela):null;
  var ordem=null;
  try{ if(st.randomizado) ordem=ensureStudyRandomizacao(st).ordem; }catch(e){ ordem=null; }
  var g=CroquiCore.grade({
    tratamentos:(st.tratamentos||[]).length, repeticoes:st.numRepeticoes,
    comprimento:dim?dim.comprimento:0, largura:dim?dim.largura:0,
    colunas:pos.colunas, serpentina:pos.serpentina,
    espacamento:pos.espacamento, carreador:pos.carreador,
    livre:pos.livre||null,
    ordem:ordem });
  if(g.parcelas.length && st.croquiMudouEm && _rzExecucaoRegistrada(st)){
    g.avisoLugar='O desenho mudou de lugar em '+isoToBR(st.croquiMudouEm)+', depois de o campo instalado: entrou ou saiu tratamento ou repetição. No campo, vale a estaca.';
    g.problemas.push(g.avisoLugar);
  }
  return g;
}
/* O desenho sai da fila das parcelas dividida pelas colunas: incluir ou tirar
   tratamento (ou repetição) empurra parcelas já instaladas para outro lugar do
   croqui, embora o número delas não mude. Diz se isso acontece entre o estudo
   de antes e o de depois; não corrige o desenho. */
function croquiMudaDeLugar(antes,depois){
  var pos=croquiPos(depois)||croquiPos(antes)||{lat:0,lng:0,ang:0,colunas:0,serpentina:true,espacamento:0,carreador:0,livre:null};
  var a=JSON.parse(JSON.stringify(antes)), d=JSON.parse(JSON.stringify(depois));
  /* O lugar não depende do tamanho da parcela; sem ele o motor não desenha. */
  [a,d].forEach(function(x){ x.protocolo=Object.assign({},x.protocolo,{tamanhoParcela:'2x1 m'}); });
  /* Com sorteio, a parcela é o seu número. Sem sorteio, é tratamento e
     repetição, e o tratamento pode ter sido renumerado: acha pelo conteúdo. */
  var cont=function(t){ return JSON.stringify([t.produto||'',t.dose||'',t.itemId||'']); };
  var num={}, at=(a.tratamentos||[]).map(cont), dt=(d.tratamentos||[]).map(cont);
  at.forEach(function(c,i){ num[i+1]=(dt[i]===c?i:dt.indexOf(c))+1||(at.indexOf(dt[i])<0?i+1:0); });
  var sorteio=!!(a.randomizado&&d.randomizado);
  var lugares=function(st,mapa){ var o={};
    croquiGrade(st,pos).parcelas.forEach(function(p){
      o[sorteio?p.pos:((mapa?mapa[p.tratNum]:p.tratNum)+'R'+p.rep)]=p.livre?(p.x+','+p.y):(p.col+','+p.lin); });
    return o; };
  var la=lugares(a,num), ld=lugares(d,null);
  return Object.keys(la).some(function(k){ return ld[k]!==undefined && ld[k]!==la[k]; });
}

/* Metros por pixel na tela, na latitude e no zoom dados. É a conta padrão do
   Web Mercator: a circunferência da Terra encolhe com o cosseno da latitude e
   se divide em 256 pixels por lado a cada nível de zoom. */
function _croquiMetrosPorPixel(lat,z){
  /* ZERO NÃO É AUSÊNCIA. O primeiro rascunho usava `parseFloat(z)||18`, e o
     zoom 0 — que é falsy — caía no padrão 18: a conta devolvia 0,6 m/px onde
     o certo são 156 km/px. No mapa do app isso nunca aparece (ele não chega
     perto do zoom 0), mas é uma conta errada esperando outro uso. */
  var _z=parseFloat(z); if(!isFinite(_z)) _z=18;
  var _lat=parseFloat(lat); if(!isFinite(_lat)) _lat=0;
  return 40075016.686*Math.cos(_lat*Math.PI/180)/Math.pow(2,_z+8);
}
/* Um número só manda no tamanho de todos os rótulos: a folha de estilo lê a
   variável, e o padding vem em `em` para acompanhar a fonte. */
function _croquiFonte(px){
  try{ document.documentElement.style.setProperty('--croqui-fonte', px+'px'); }catch(e){}
}

/* O DESENHO. Contorno branco fino, sem preenchimento: o croqui é uma marcação
   sobre a imagem, não uma camada de cor. Preencher esconderia a lavoura, que é
   justamente o que se quer ver por baixo das parcelas. */
function croquiDesenhar(camada,st,pos,emEdicao,qid){
  var g=croquiGrade(st,pos);
  if(!g.parcelas.length) return g;

  /* QUANTO DETALHE CABE NESTE ZOOM. Uma parcela de 3 × 5 m mede 22 × 36 px no
     zoom 20 (o de quem está no talhão) e 5 × 9 px no 18. Abaixo do 17 ela tem
     3 px: vinte retângulos de 3 px viram uma mancha suja sobre a lavoura, que
     é pior que não desenhar. Então de longe fica só a moldura — "o ensaio é
     aqui" —, de perto entram as parcelas e o caminho, e mais perto os nomes. */
  var z=(_map&&_map.getZoom&&_map.getZoom())||18;
  var detalhe=(z>=16.5);

  /* O RÓTULO ENCOLHE JUNTO COM A PARCELA.
     Relato de campo: "não é pra legenda crescer com o zoom". Balão de mapa tem
     tamanho em PIXEL: o croqui encolhe ao afastar, o texto não, e o rótulo
     acaba maior que a parcela que ele nomeia. Ligar e desligar num limite de
     zoom não resolve — só troca "grande demais" por "sumiu".
     Aqui a fonte é derivada da LARGURA DA PARCELA NA TELA, então o rótulo
     mantém sempre a mesma proporção com o retângulo, em qualquer zoom. Abaixo
     de 7 px não há o que ler, e aí ele sai de cena em vez de virar borrão. */
  var mPorPx=_croquiMetrosPorPixel(pos.lat, z);
  var larguraPx=(mPorPx>0)?(g.parcelas[0].w/mPorPx):0;
  var fonte=Math.min(13, Math.round(larguraPx*0.34));
  var rotulos=(fonte>=7);
  if(rotulos) _croquiFonte(fonte);

  /* Em parcelas livres a caixa é só um limite de enquadramento, não área real. */
  if(!g.livre)LF.polygon(CroquiCore.cantosDoConjunto(g,pos),
    {color:'#fff',weight:emEdicao?2:1.5,opacity:emEdicao?1:.85,dashArray:'6,4',fill:false,interactive:false}).addTo(camada);
  if(!detalhe) return g;

  /* O CAMINHO. É a linha que o autopropelido faz aplicando e a mesma que se
     anda avaliando — o sentido da randomização. Vai por baixo das parcelas
     para não comer o contorno delas. */
  try{
    var traco=(g.livre?[]:CroquiCore.caminho(g)).map(function(pt){ return CroquiCore.pontoLatLng(pt[0],pt[1],pos); });
    if(traco.length>1) LF.polyline(traco,
      {color:'#ffd24a',weight:emEdicao?3:2,opacity:.75,interactive:false}).addTo(camada);
    (g.livre?[]:CroquiCore.setas(g)).forEach(function(seta){
      LF.polyline(seta.map(function(pt){ return CroquiCore.pontoLatLng(pt[0],pt[1],pos); }),
        {color:'#ffd24a',weight:emEdicao?3:2,opacity:.95,fill:false,interactive:false}).addTo(camada);
    });
  }catch(e){}

  /* TODAS AS PARCELAS IGUAIS, e o rótulo é só o código.
     Houve aqui um par de etiquetas verdes "1 · início" e "fim", desenhadas em
     qualquer zoom para dizer por qual ponta se começa. Relato de campo: elas
     não encolhem junto com o croqui — balão de mapa tem tamanho em PIXEL, não
     em metro —, então ao afastar o zoom cresciam por cima do desenho e
     tapavam justamente o que se queria ver.
     E eram redundantes: o código de cada parcela já traz o bloco (5A, 1D), e o
     caminho amarelo com as setas já mostra o sentido. Quem precisa do número
     da caminhada toca na parcela e lê no balão. */
  g.parcelas.forEach(function(p){
    var poly=LF.polygon(CroquiCore.cantosDaParcela(p,pos),
      {color:'#fff',weight:1,opacity:emEdicao?.95:.8,
       fill:true,fillOpacity:emEdicao?.10:.04,fillColor:'#fff'});
    if(!emEdicao&&qid&&window.AgractaParcelas&&!window._agDesenhoLivre){
      var estilo=window.AgractaParcelas.mapStyle(st,p);
      if(estilo)poly.setStyle(estilo);
      poly.options.bubblingMouseEvents=false;
      poly.on('click',function(ev){
        /* Marcando onde fica o laboratório: o toque é do marcador, não abre a
           parcela que estiver embaixo do dedo. */
        if(typeof _labPick!=='undefined'&&_labPick&&ev&&ev.latlng){ labCliqueMapa(ev); return; }
        var t=(st.tratamentos||[])[p.tratNum-1],tid=p.tratId||(t&&t.id);
        window.AgractaParcelas.open(qid,st.id,_avRowKey(tid,p.rep));
      });
    }
    /* O Leaflet põe o texto do balão como HTML: nome do produto e código da
       parcela vêm do que alguém digitou, então vão escapados. */
    var nome=esc(p.campo||((p.tratId||('T'+p.tratNum))+' '+(p.repLabel||('R'+p.rep))));
    /* A PARCELA ENTRA NO MAPA ANTES DO BALÃO. openTooltip() numa camada que
       ainda não está no mapa não faz nada e não reclama: os rótulos
       simplesmente não apareciam. */
    poly.addTo(camada);
    if(rotulos){
      poly.bindTooltip(nome,
        {permanent:true,direction:'center',className:'croqui-tip croqui-tip-fixa'}).openTooltip();
      /* A fonte é DESTE croqui: a variável do documento é uma só e, com dois
         ensaios na tela, o último desenhado impunha o tamanho dele ao outro
         (2ª rodada do Antigravity, QA-22). A variável fica de reserva. */
      try{ var _tt=poly.getTooltip&&poly.getTooltip(), _el=_tt&&_tt.getElement&&_tt.getElement(); if(_el) _el.style.fontSize=fonte+'px'; }catch(e){}
    }else{
      poly.bindTooltip(nome+(p.produto?(' · '+esc(p.produto)):'')+' · '+esc(p.ordem)+'ª no caminho',
        {direction:'top',className:'croqui-tip'});
    }
  });
  return g;
}

function croquiEnsureLayer(){
  if(!_map) return null;
  /* O CSS DO CROQUI ENTRA AQUI, e não só ao abrir o painel de posicionar.
     Ele era injetado apenas dentro de abrirCroquiEditor — então quem só olhava
     o mapa via os rótulos com o balão PADRÃO do Leaflet: fundo branco, 12px,
     em vez do meu, escuro e de 9px. Vinte caixas brancas grandes por cima da
     lavoura, que era justamente o defeito relatado no campo.
     A camada é o lugar certo: quem desenha croqui precisa do estilo dele. */
  croquiCss();
  if(!_croquiLayer) _croquiLayer=LF.layerGroup().addTo(_map);
  /* Os rótulos só aparecem de perto; sem redesenhar no zoom eles ficariam
     presos no nível em que a tela foi montada. */
  if(!_map.__croquiZoom){ _map.__croquiZoom=true; _map.on('zoomend',function(){ try{ renderCroquis(); }catch(e){} }); }
  return _croquiLayer;
}
function renderCroquis(){
  var camada=croquiEnsureLayer(); if(!camada) return;
  camada.clearLayers();
  if(!_croquiOn) return;
  Object.keys(data||{}).forEach(function(qid){
    if(qid==='__config') return;
    /* Mesma regra do resto do mapa: ensaio encerrado sai do andamento. O
       croqui dele continua salvo e volta a aparecer se for reaberto. */
    estudosAtivos(qid).forEach(function(st){
      if(_croquiEdit && _croquiEdit.qid===qid && _croquiEdit.sid===st.id) return; /* em edição quem desenha é o editor */
      var pos=croquiPos(st); if(!pos) return;
      croquiDesenhar(camada,st,pos,false,qid);
    });
  });
}
function toggleCroquis(){
  _croquiOn=!_croquiOn;
  /* Apagar a camada com a caminhada ligada deixaria o realce da parcela
     brilhando sozinho sobre a lavoura, sem o desenho a que ele se refere. */
  if(!_croquiOn) croquiEuDesligar();
  try{ localStorage.setItem(CROQUI_ON_KEY,_croquiOn?'1':'0'); }catch(e){}
  var b=document.getElementById('croquiRefBtn'); if(b) b.classList.toggle('on',_croquiOn);
  renderCroquis();
}
function addCroquiControl(){
  if(!_map || _map.__croquiCtl) return; _map.__croquiCtl=true;
  haCss();
  /* Mora no agrupador da engrenagem, junto de zoom, camadas e giro: é um
     filtro de camada, não uma ferramenta — o mapa limpo continua limpo. */
  var C=LF.control({position:'topleft'});
  C.onAdd=function(){
    var d=LF.DomUtil.create('div','ha-ctl');
    /* Dois botões, e eles não são a mesma coisa: o primeiro é filtro de
       camada (mostra ou esconde), o segundo é uma pergunta que se faz andando
       ("em que parcela estou?"). Ficam juntos porque respondem sobre o mesmo
       desenho, e quem liga um costuma querer o outro em seguida. */
    d.innerHTML='<button id="croquiRefBtn" class="'+(_croquiOn?'on':'')+'" title="Mostrar ou esconder os croquis dos ensaios no mapa">Croqui</button>'
      +'<button id="croquiEuBtn" class="'+(croquiEuLigado()?'on':'')+'" title="Seguir o GPS e dizer em que parcela do croqui você está">Onde estou</button>';
    LF.DomEvent.disableClickPropagation(d);
    d.querySelector('#croquiRefBtn').onclick=toggleCroquis;
    d.querySelector('#croquiEuBtn').onclick=croquiEuAlternar;
    return d;
  };
  C.addTo(_map);
}
