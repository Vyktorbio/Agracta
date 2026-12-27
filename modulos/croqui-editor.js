/* AGRACTA — MAPA: EDITOR DO CROQUI (POSICIONAR, ARRASTAR E GIRAR)
 *
 * Tirado do app.js na versão 527, sem mudar o corpo de nenhuma função.
 * Enquanto o editor está aberto o croqui daquele estudo sai da camada normal e
 * passa a ser redesenhado a cada arrasto. Aqui moram: o estilo do editor, o
 * painel com colunas, serpentina e vãos, abrir e fechar o editor, ancorar no
 * GPS com a precisão do aparelho, enquadrar, salvar e remover o croqui, e o
 * atalho que abre o editor a partir da ficha do estudo.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o aparelho
 * nem a nuvem.
 */
/* ---- POSICIONAR: arrastar, girar e conferir antes de salvar ---------------
   Enquanto o editor está aberto o croqui daquele estudo sai da camada normal e
   passa a ser redesenhado a cada arrasto. Nada é salvo até o botão — quem
   abriu para olhar fecha sem mudar nada. */
function croquiCss(){
  if(document.getElementById('croquiCss')) return;
  var s=document.createElement('style'); s.id='croquiCss';
  /* CORES FIXAS, DE PROPÓSITO. Este painel é vidro escuro por cima do mapa, em
     qualquer tema — a imagem de satélite não muda de cor quando o app muda.
     Puxar --text e --accent daqui deu texto escuro em fundo escuro no tema
     claro (o --accent do app é quase preto, #1f242a): o botão selecionado e o
     "Salvar" sumiam. Cor de painel sobre mapa não é cor de tema. */
  s.textContent='.croqui-tip{background:rgba(20,22,20,.86);color:#fff;border:none;font:600 10px/1 system-ui,sans-serif;box-shadow:none;padding:3px 5px}.croqui-tip:before{display:none}.croqui-tip-fixa{background:rgba(20,22,20,.55);font-size:var(--croqui-fonte,9px);padding:.22em .36em;line-height:1.1}'+
  '.croqui-panel{position:fixed;left:calc(12px + env(safe-area-inset-left,0px));bottom:calc(80px + env(safe-area-inset-bottom,0px));z-index:1250;width:300px;max-width:calc(100vw - 24px);background:rgba(15,21,18,.97);border:1px solid #2c3a32;border-radius:14px;box-shadow:0 18px 54px rgba(0,0,0,.52);padding:12px;color:#e8efe9;font-family:system-ui,sans-serif;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}'+
  '.croqui-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}.croqui-title{font-size:12px;font-weight:900;letter-spacing:1px;color:#e8efe9;text-transform:uppercase}.croqui-x{background:none;border:none;color:#93a599;font-size:20px;line-height:1;cursor:pointer;padding:0 4px;min-width:40px;min-height:40px;margin:-8px -8px -8px 0}'+
  '.croqui-sub{font-size:11px;color:#93a599;margin:-4px 0 9px;line-height:1.4}.croqui-sub b{color:#e8efe9}'+
  '.croqui-seg{display:flex;gap:6px;margin-bottom:9px}.croqui-seg button{flex:1;background:#0c1210;border:1px solid #2c3a32;color:#b9c6bd;border-radius:9px;padding:7px 4px;font:700 11px system-ui,sans-serif;cursor:pointer}.croqui-seg button.on{background:var(--skin-selection);border-color:var(--skin-selection);color:var(--skin-selection-ink)}'+
  '.croqui-mini{font-size:10px;color:#93a599;padding:8px 0 0}.croqui-nums{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:9px}.croqui-nums label{display:block;font-size:9px;color:#93a599;text-transform:uppercase;letter-spacing:.4px;margin-bottom:3px}.croqui-nums input{width:100%;background:#0c1210;border:1px solid #2c3a32;color:#e8efe9;border-radius:9px;padding:7px 8px;font:600 13px system-ui,sans-serif}'+
  '.croqui-info{font-size:11px;color:#b9c6bd;background:#0c1210;border:1px solid #2c3a32;border-radius:10px;padding:8px;margin-bottom:9px;line-height:1.45}.croqui-info b{color:#e8efe9}.croqui-info.falta{border-color:#7a3a3a;color:#f0c3c3}'+
  '.croqui-gps{width:100%;margin-bottom:8px;border-radius:10px;padding:9px 6px;font:800 12px system-ui,sans-serif;cursor:pointer;border:1px solid #2c3a32;background:#0c1210;color:#b9c6bd}.croqui-gps:disabled{opacity:.75;cursor:progress}'+
  '.croqui-acc{font-size:11px;line-height:1.45;border-radius:10px;padding:8px;margin-bottom:9px;border:1px solid #2c3a32;background:#0c1210;color:#b9c6bd}.croqui-acc.boa{border-color:#2f6b45;color:#a9e6c0}.croqui-acc.limite{border-color:#6b5a2f;color:#e8d3a3}.croqui-acc.ruim{border-color:#7a3a3a;color:#f0c3c3}'+
  '.croqui-eu{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(80px + env(safe-area-inset-bottom,0px));z-index:1250;width:min(92vw,330px);background:rgba(15,21,18,.97);border:1px solid #2c3a32;border-radius:14px;box-shadow:0 18px 54px rgba(0,0,0,.52);padding:11px 12px;color:#e8efe9;font-family:system-ui,sans-serif;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}'+
  '.croqui-eu-nome{font-size:24px;font-weight:900;line-height:1.05;letter-spacing:.5px;padding-right:56px}'+
  '.croqui-eu-txt{font-size:11px;color:#b9c6bd;line-height:1.45;margin-top:5px}'+
  '.croqui-eu-pe{font-size:10px;color:#93a599;margin-top:5px;text-transform:uppercase;letter-spacing:.4px}'+
  '.croqui-eu-x{position:absolute;top:10px;right:10px;background:#3a1414;color:#ffb3a8;border:1px solid #7a2b22;border-radius:9px;padding:6px 10px;font:800 11px system-ui,sans-serif;cursor:pointer}'+
  '.croqui-eu.dentro .croqui-eu-nome{color:#37d684}.croqui-eu.incerta .croqui-eu-nome{color:#ffd24a}.croqui-eu.vao .croqui-eu-nome,.croqui-eu.fora .croqui-eu-nome{color:#b9c6bd;font-size:19px}'+
  '.croqui-eu.incerta{border-color:#6b5a2f}'+
    '.croqui-acts{display:flex;gap:7px}.croqui-acts button{flex:1;border-radius:10px;padding:9px 6px;font:800 12px system-ui,sans-serif;cursor:pointer;border:1px solid #2c3a32;background:#0c1210;color:#b9c6bd}.croqui-acts button.primary{background:var(--acao-bg);border-color:var(--acao-bg);color:var(--acao-ink)}.croqui-acts button.primary:disabled{background:#2a3a32;border-color:#2a3a32;color:#6d7d73;cursor:not-allowed}.croqui-acts button.danger{color:#f0a3a3;border-color:#5a2f2f}';
  document.head.appendChild(s);
}
function croquiEditRedraw(){
  if(!_croquiEdit) return;
  if(!_croquiEditLayer) _croquiEditLayer=LF.layerGroup().addTo(_map);
  _croquiEditLayer.clearLayers();
  var st=_croquiEstudoEd(); if(!st) return;
  var g=croquiDesenhar(_croquiEditLayer,st,_croquiEdit.pos,true);
  croquiDesenharPrecisao();
  if(_croquiHandles&&g&&g.parcelas.length){
    _croquiHandles[0].setLatLng(CroquiCore.centro(g,_croquiEdit.pos));
    _croquiHandles[1].setLatLng(CroquiCore.pegadorDeGiro(g,_croquiEdit.pos));
  }
  croquiEditPanel(g);
  croquiEditPanelAcc();
  /* No planejamento o painel tem uma segunda leitura (cabe na quadra? e o
     drone?) que depende do mesmo desenho. */
  if(_croquiEdit.draft && typeof window.planoAtualizar==='function') window.planoAtualizar(g);
}
/* O estudo que o editor desenha: o salvo ou, no planejamento, o rascunho que
   ainda não existe na quadra. */
function _croquiEstudoEd(){
  if(!_croquiEdit) return null;
  return _croquiEdit.draft || _estudoDe(_croquiEdit.qid,_croquiEdit.sid);
}
/* Colunas e linhas são do croqui, não da tela: girado, "2 col. × 8 lin." aparece deitado no mapa. */
function _croquiSentido(p){
  var a=Math.abs(((Number(p&&p.ang)||0)%180+180)%180);
  return (a>45&&a<135)?' (girado no mapa)':'';
}
function croquiEditPanel(g){
  var p=document.getElementById('croquiPanel'); if(!p||!_croquiEdit) return;
  var pos=_croquiEdit.pos;
  var falta=(g&&g.problemas&&g.problemas.length)?g.problemas.slice():[];
  /* O motor diz O QUE falta; só a tela sabe ONDE se preenche. Dizer "falta o
     tamanho da parcela" sem dizer onde mandou o usuário procurar um campo pela
     ficha inteira — e, por um tempo, procurar um campo que nem existia. */
  if(_croquiEdit.draft) falta=falta.filter(function(x){ return !/randomiza/i.test(x); }).map(function(x){ return /tamanho da parcela/i.test(x)?'Informe o tamanho da parcela.':x; });
  else if(falta.some(function(x){ return /tamanho da parcela/i.test(x); }))
    falta.push('Preencha em: ficha do ensaio → Editar planejamento → etapa Protocolo → Tamanho da parcela.');
  /* O planejamento tem a sua própria leitura de sobreposição. */
  var sobre=(!_croquiEdit.draft&&g&&g.parcelas.length)?croquiSobre(g,_croquiEdit.qid,pos,_croquiEdit.sid):[];
  if(sobre.length) falta.unshift('Sobreposto a '+sobre.join(', ')+'. Arraste para o lugar certo.');
  var corpo=(g&&g.parcelas.length&&g.livre)
    ? '<b>'+g.parcelas.length+' '+_nP(g.parcelas.length,'parcela marcada','parcelas marcadas')+' no mapa</b>'+(g.faltam?' · <span style="color:var(--ag-warn,#e8c37a)">'+g.faltam+' sem lugar</span>':' · todas com lugar')
      +'<br>Área ocupada: '+_croquiNum(g.largura-(g.x0||0))+' × '+_croquiNum(g.comprimento-(g.y0||0))+' m'
      +(falta.filter(function(x){ return !/sem lugar marcado/.test(x); }).length?('<br><span style="color:var(--ag-warn,#e8c37a)">'+esc(falta.filter(function(x){ return !/sem lugar marcado/.test(x); }).join(' '))+'</span>'):'')
    : (g&&g.parcelas.length)
    ? '<b>'+g.parcelas.length+' parcelas</b> · '+g.colunas+' col. × '+g.linhas+' lin.'+_croquiSentido(_croquiEdit&&_croquiEdit.pos)+' · '
      +_croquiNum(g.largura)+' × '+_croquiNum(g.comprimento)+' m · '+_croquiNum(CroquiCore.areaHa(g),3)+' ha'
      +'<br>Instalação: '+(g.serpentina?'sobe por uma coluna e desce pela seguinte':'todas as colunas no mesmo sentido')
      +(falta.length?('<br><span style="color:var(--ag-warn,#e8c37a)">'+esc(falta.join(' ')) +'</span>'):'')
    : esc(falta.join(' ')||'Sem dados suficientes para desenhar o croqui.');
  p.querySelector('.croqui-info').className='croqui-info'+((g&&g.parcelas.length)?'':' falta');
  p.querySelector('.croqui-info').innerHTML=corpo;
  p.querySelectorAll('.croqui-seg button').forEach(function(b){
    b.classList.toggle('on', (b.getAttribute('data-serp')==='1')===!!pos.serpentina);
  });
  var salvar=p.querySelector('[data-acao="salvar"]');
  if(salvar) salvar.disabled=!(g&&g.parcelas.length);
}
function _croquiNum(v,casas){
  var c=(casas==null)?1:casas, n=Math.round((parseFloat(v)||0)*Math.pow(10,c))/Math.pow(10,c);
  return String(n).replace('.',',');
}
function croquiSetColunas(v){
  if(!_croquiEdit) return;
  _croquiEdit.pos.colunas=Math.max(0,parseInt(v,10)||0);
  croquiEditRedraw();
}
function croquiSetSerpentina(on){
  if(!_croquiEdit) return;
  _croquiEdit.pos.serpentina=!!on;
  croquiEditRedraw();
}
function croquiSetVao(campo,valor){
  if(!_croquiEdit) return;
  var v=Math.max(0,parseFloat(String(valor).replace(',','.'))||0);
  _croquiEdit.pos[campo]=v;
  croquiEditRedraw();
}
function croquiToggleAjustes(){
  var painel=document.getElementById('croquiPanel');if(!painel)return;
  var collapsed=painel.classList.toggle('croqui-compacto');
  var b=painel.querySelector('.croqui-toggle');
  b.setAttribute('aria-expanded',String(!collapsed));b.textContent=collapsed?'Ajustes':'Recolher';
  croquiEnquadrar();
}
/* LUGAR DO CROQUI NOVO (escolha 12 do Victor, 27/12). Nascia no meio da quadra,
   em cima do croqui que já estava lá. Continua no meio quando o meio está livre;
   ocupado, vai para o lugar livre mais perto. O sorteio e o desenho das parcelas
   não mudam, só o canto. Contas em metros, no eixo do croqui novo. */
function _croquiCruza(a,b){
  var dentro=function(p,q){ var d=false;
    for(var i=0,j=q.length-1;i<q.length;j=i++){ if(((q[i][1]>p[1])!==(q[j][1]>p[1])) && (p[0]<(q[j][0]-q[i][0])*(p[1]-q[i][1])/(q[j][1]-q[i][1])+q[i][0])) d=!d; }
    return d; };
  var lado=function(p,q,r){ return (q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]); };
  for(var i=0;i<a.length;i++){ var p=a[i], q=a[(i+1)%a.length];
    for(var j=0;j<b.length;j++){ var r=b[j], s=b[(j+1)%b.length];
      if(lado(p,q,r)*lado(p,q,s)<0 && lado(r,s,p)*lado(r,s,q)<0) return {bate:true,borda:true}; } }
  return {bate:dentro(a[0],b)||dentro(b[0],a), borda:false, dentro:dentro(a[0],b)};
}
/* Moldura dos outros croquis em andamento na quadra, em metros a partir de `pos`. */
function _croquiVizinhos(qid,pos,sid){
  var out=[];
  estudosAtivos(qid).forEach(function(st){
    if(!st || st.id===sid) return;
    var op=croquiPos(st); if(!op) return;
    var og=croquiGrade(st,op); if(!og.parcelas.length) return;
    out.push({nome:st.codigo||st.nome||st.id, m:CroquiCore.cantosDoConjunto(og,op).map(function(c){ var l=CroquiCore.metrosLocais(c[0],c[1],pos); return [l.x,l.y]; })});
  });
  return out;
}
/* A caixa do croqui deslocada de (dx,dy), com folga (negativa encolhe). */
function _croquiCaixa(g,dx,dy,f){
  var x0=(g.x0||0)+dx-f, y0=(g.y0||0)+dy-f, x1=g.largura+dx+f, y1=g.comprimento+dy+f;
  return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
}
function croquiSobre(g,qid,pos,sid){
  /* 5 cm de tolerância: encostado não é sobreposto. */
  var cx=_croquiCaixa(g,0,0,-0.05);
  return _croquiVizinhos(qid,pos,sid).filter(function(v){ return _croquiCruza(cx,v.m).bate; }).map(function(v){ return v.nome; });
}
/* Põe `pos` no lugar livre mais perto do atual. Sem lugar, não mexe e devolve false. */
function croquiLugarLivre(g,qid,pos,sid){
  if(!g||!g.parcelas.length) return false;
  if(!croquiSobre(g,qid,pos,sid).length) return true;
  ensureQGEO();
  var poly=QGEO&&QGEO[qid]; if(!poly||poly.length<3) return false;
  var P=poly.map(function(c){ var l=CroquiCore.metrosLocais(c[0],c[1],pos); return [l.x,l.y]; }), viz=_croquiVizinhos(qid,pos,sid);
  var min=function(k){ return Math.min.apply(null,P.map(function(p){ return p[k]; })); }, max=function(k){ return Math.max.apply(null,P.map(function(p){ return p[k]; })); };
  var ax=min(0)-(g.x0||0), bx=max(0)-g.largura, ay=min(1)-(g.y0||0), by=max(1)-g.comprimento;
  if(bx<ax||by<ay) return false;
  /* No máximo 80 posições por lado: uma quadra grande não trava o celular. */
  var px=Math.max(1,(bx-ax)/80), py=Math.max(1,(by-ay)/80), cand=[];
  for(var x=ax;x<=bx+1e-6;x+=px) for(var y=ay;y<=by+1e-6;y+=py) cand.push([x,y,x*x+y*y]);
  cand.sort(function(a,b){ return a[2]-b[2]||a[0]-b[0]||a[1]-b[1]; });
  /* Primeiro com 2 m de folga para o vizinho; sem isso, encostado. */
  return [2,-0.05].some(function(f){
    return cand.some(function(c){
      var na=_croquiCruza(_croquiCaixa(g,c[0],c[1],-0.05),P);
      if(na.borda||!na.dentro) return false;
      var cx=_croquiCaixa(g,c[0],c[1],f);
      if(viz.some(function(v){ return _croquiCruza(cx,v.m).bate; })) return false;
      var n=CroquiCore.pontoLatLng(c[0],c[1],pos); pos.lat=n[0]; pos.lng=n[1];
      return true;
    });
  });
}
function abrirCroquiEditor(qid,sid,draft){
  if(!_map) initMap();
  croquiCss(); haCss();
  /* Posicionar e caminhar não convivem: um arrasta o croqui, o outro diz onde
     você está em relação a ele. Com os dois ligados o realce persegue um
     desenho que está mudando de lugar debaixo dele. */
  croquiEuDesligar();
  fecharCroquiEditor(true);
  var st=draft||_estudoDe(qid,sid); if(!st){ alert('Estudo não encontrado.'); return; }
  st=normalizeStudy(st);
  var pos=croquiPos(st);
  if(!pos){
    /* Primeira vez: nasce no meio da quadra, alinhado com o lado maior dela, e
       recuado meio croqui para que a âncora (o canto) caia no lugar certo. */
    var ctr=quadraCentro(qid);
    if(!ctr){ alert('Esta quadra ainda não tem polígono no mapa. Desenhe a quadra antes de posicionar o croqui.'); return; }
    var ang=quadraEixo(qid);
    /* Duas colunas e serpentina: é a instalação padrão de campo — sobe por uma
       coluna e desce pela outra. Quem instala de outro jeito troca aqui, e o
       croqui lembra da escolha por ensaio. */
    pos={lat:ctr[0],lng:ctr[1],ang:ang,colunas:2,serpentina:true,espacamento:0,carreador:0};
    var g0=croquiGrade(st,pos);
    var canto=CroquiCore.pontoLatLng(-CroquiCore.centroLocal(g0)[0],-CroquiCore.centroLocal(g0)[1],{lat:ctr[0],lng:ctr[1],ang:ang});
    pos.lat=canto[0]; pos.lng=canto[1];
    if(!draft) croquiLugarLivre(g0,qid,pos,sid); /* o planejamento procura depois, com o arranjo dele */
  }
  _croquiEdit={qid:qid,sid:sid,pos:pos,tinha:!draft&&!!croquiPos(st),draft:draft||null};
  if(!_croquiEditLayer) _croquiEditLayer=LF.layerGroup().addTo(_map);

  var mv=LF.marker([pos.lat,pos.lng],{draggable:true,zIndexOffset:1200,
    icon:LF.divIcon({className:'gr-handle',html:'<div class="gr-h gr-move">&#10010;</div>',iconSize:[32,32],iconAnchor:[16,16]})}).addTo(_map);
  mv.on('drag',function(){
    /* O pegador central move o CONJUNTO: a âncora continua sendo o canto, e é
       ela que anda junto — senão o croqui giraria em volta do dedo. */
    var g=croquiGrade(_croquiEstudoEd(),_croquiEdit.pos), c=mv.getLatLng();
    var canto=CroquiCore.pontoLatLng(-CroquiCore.centroLocal(g)[0],-CroquiCore.centroLocal(g)[1],{lat:c.lat,lng:c.lng,ang:_croquiEdit.pos.ang});
    _croquiEdit.pos.lat=canto[0]; _croquiEdit.pos.lng=canto[1];
    /* Arrastou na mão: a âncora deixou de ser a que o GPS leu, e o círculo de
       incerteza daquela leitura não descreve mais este ponto. Mantê-lo seria
       carimbar de medida uma posição escolhida no olho. */
    croquiGpsCancelar();
    croquiEditRedraw();
  });
  var rot=LF.marker([pos.lat,pos.lng],{draggable:true,zIndexOffset:1200,
    icon:LF.divIcon({className:'gr-handle',html:'<div class="gr-h gr-rot">&#8635;</div>',iconSize:[28,28],iconAnchor:[14,14]})}).addTo(_map);
  rot.on('drag',function(){
    /* Girar em volta do CENTRO, não da âncora: girar pelo canto arrancaria o
       croqui de onde o usuário acabou de encostá-lo. */
    var g=croquiGrade(_croquiEstudoEd(),_croquiEdit.pos);
    var ctr=CroquiCore.centro(g,_croquiEdit.pos), p=rot.getLatLng();
    var ang=CroquiCore.anguloPara(p.lat,p.lng,{lat:ctr[0],lng:ctr[1],ang:_croquiEdit.pos.ang});
    var canto=CroquiCore.pontoLatLng(-CroquiCore.centroLocal(g)[0],-CroquiCore.centroLocal(g)[1],{lat:ctr[0],lng:ctr[1],ang:ang});
    _croquiEdit.pos.ang=ang; _croquiEdit.pos.lat=canto[0]; _croquiEdit.pos.lng=canto[1];
    croquiEditRedraw();
  });
  _croquiHandles=[mv,rot];

  var painel=document.createElement('div');
  var compacto=window.matchMedia&&window.matchMedia('(max-width:700px)').matches;
  painel.id='croquiPanel'; painel.className='croqui-panel pc-position'+(compacto?' croqui-compacto':'');
  painel.innerHTML='<div class="croqui-head"><div class="croqui-title">Posicionar croqui</div>'
    +'<button type="button" class="croqui-toggle" onclick="croquiToggleAjustes()" aria-controls="croquiAjustes" aria-expanded="'+(!compacto)+'">'+(compacto?'Ajustes':'Recolher')+'</button>'
    +'<button class="croqui-x" onclick="fecharCroquiEditor()" aria-label="Fechar">×</button></div>'
    +'<div class="croqui-sub croqui-resumo">'+esc(st.codigo||st.nome||st.id)+' · '+esc(quadraNome(qid))+' · ✛ mover · ↻ girar</div>'
    +'<div id="croquiAjustes" class="croqui-ajustes"><div class="croqui-sub">A âncora salva é o canto da primeira parcela.</div>'
    +'<div class="croqui-seg"><button data-serp="1" onclick="croquiSetSerpentina(true)">Vai e volta</button>'
    +'<button data-serp="0" onclick="croquiSetSerpentina(false)">Sempre no mesmo sentido</button></div>'
    +'<div class="croqui-nums"><div><label>Colunas</label><input type="number" inputmode="numeric" min="1" step="1" value="'+(pos.colunas||2)+'" oninput="croquiSetColunas(this.value)"></div>'
    +'<div><label>Carreador (m)</label><input type="text" inputmode="decimal" value="'+pos.carreador+'" oninput="croquiSetVao(\'carreador\',this.value)"></div>'
    +'<div><label>Entre parcelas (m)</label><input type="text" inputmode="decimal" value="'+pos.espacamento+'" oninput="croquiSetVao(\'espacamento\',this.value)"></div>'
    +'<div><label>&nbsp;</label><div class="croqui-mini">âncora = 1ª parcela</div></div></div>'
    +'<div class="croqui-info"></div>'
    +'<button type="button" id="croquiGpsBtn" class="croqui-gps" onclick="croquiAncorarNoGps()">Marcar canto no GPS</button>'
    +(_croquiEdit.tinha?'<button class="croqui-remove" onclick="removerCroqui()">Remover croqui do mapa</button>':'')
    +'</div>'
    +'<div class="croqui-acc" id="croquiAcc" style="display:none"></div>'
    +'<div class="croqui-acts"><button class="primary" data-acao="salvar" onclick="salvarCroqui()">Salvar</button>'
    +'<button onclick="fecharCroquiEditor()">Cancelar</button></div>';
  document.body.appendChild(painel);
  if(typeof ResizeObserver!=='undefined'){
    _croquiEdit.observer=new ResizeObserver(function(){croquiEnquadrar();});
    _croquiEdit.observer.observe(painel);
  }
  window.addEventListener('resize',croquiEnquadrar);

  renderCroquis();
  croquiEditRedraw();
  croquiEnquadrar();
  /* O painel ganha altura final depois do primeiro desenho (a leitura cresce
     quando há aviso); reenquadra uma vez com a altura que ele realmente tem. */
  setTimeout(croquiEnquadrar,60);
}
/* ---- ANCORAR O CANTO NO GPS -----------------------------------------------
   A âncora do croqui é o canto da primeira parcela justamente para isto: é o
   ponto que se acha andando. Estando nele, um toque põe o croqui no lugar; o
   giro continua na mão, contra as linhas da lavoura, que é o que o GPS não
   sabe dizer.

   E A PRECISÃO É MOSTRADA, NÃO ESCONDIDA. Um aparelho comum entrega de ±3 a
   ±30 m conforme o céu, e ±12 m não posiciona uma parcela de 3 m: o canto cai
   na vizinha e o croqui inteiro sai deslocado um tratamento — o pior erro
   possível, porque continua parecendo certo. Por isso o número aparece, o
   veredito compara com a LARGURA DA PARCELA (e não com um limite fixo), e o
   círculo de incerteza é desenhado em volta do canto: um círculo de ±12 m ao
   redor de uma parcela de 3 m conta a história sozinho. */
function croquiGpsCancelar(){
  if(_croquiEdit) _croquiEdit.gps=null;
  /* Esconde a linha do GPS sem tirá-la do painel: removida, a próxima
     ancoragem nesta mesma edição ficava sem o indicador de precisão (QA-12/19). */
  var c=document.getElementById('croquiAcc'); if(c){ c.style.display='none'; c.textContent=''; }
}
function croquiAncorarNoGps(){
  if(!_croquiEdit || typeof gpsBest!=='function') return;
  var btn=document.getElementById('croquiGpsBtn');
  if(btn){ btn.disabled=true; btn.textContent='Procurando…'; }
  _croquiEdit.gps={buscando:true, acc:null};
  croquiEditRedraw();
  gpsBest({target:4, maxWait:12000},
    function(parcial){                       /* cada leitura melhor: mostra já */
      if(!_croquiEdit||!_croquiEdit.gps) return;
      _croquiEdit.gps.acc=parcial.acc;
      if(btn) btn.textContent='Procurando… ±'+Math.round(parcial.acc)+' m';
      croquiEditPanelAcc();
    },
    function(melhor,erro){
      if(btn){ btn.disabled=false; btn.textContent='Marcar canto no GPS'; }
      if(!_croquiEdit) return;
      if(!melhor){
        _croquiEdit.gps=null;
        croquiEditRedraw();
        alert(erro||'Sem posição do GPS.');
        return;
      }
      /* O ponto vira a ÂNCORA — o canto da primeira parcela, onde a pessoa
         está. O ângulo não é tocado: uma leitura só não diz direção. */
      _croquiEdit.pos.lat=melhor.lat; _croquiEdit.pos.lng=melhor.lng;
      _croquiEdit.gps={buscando:false, acc:melhor.acc, em:new Date().toISOString()};
      croquiEditRedraw();
      croquiEnquadrar();
    });
}
/* O círculo de incerteza, do tamanho que o aparelho declarou. */
function croquiDesenharPrecisao(){
  if(!_croquiEdit||!_croquiEdit.gps||!(_croquiEdit.gps.acc>0)||!_croquiEditLayer) return;
  try{
    LF.circle([_croquiEdit.pos.lat,_croquiEdit.pos.lng],
      {radius:_croquiEdit.gps.acc, color:'#6ec1ff', weight:1, opacity:.9,
       fillColor:'#6ec1ff', fillOpacity:.10, interactive:false}).addTo(_croquiEditLayer);
  }catch(e){}
}
/* A linha do GPS dentro do painel, separada para poder atualizar sozinha
   enquanto a leitura melhora, sem redesenhar o croqui a cada segundo. */
function croquiEditPanelAcc(){
  var el=document.getElementById('croquiAcc'); if(!el||!_croquiEdit) return;
  var gps=_croquiEdit.gps;
  if(!gps){ el.style.display='none'; el.textContent=''; return; }
  el.style.display='';
  if(gps.buscando && !(gps.acc>0)){ el.className='croqui-acc'; el.textContent='Procurando sinal…'; return; }
  var st=_croquiEstudoEd();
  var dim=st?_parseParcelaDim((st.protocolo||{}).tamanhoParcela):null;
  var q=CroquiCore.qualidadeDaAncora(gps.acc, dim?dim.largura:0);
  el.className='croqui-acc '+q.nivel;
  el.textContent=(gps.buscando?'Procurando… ':'')+q.texto;
}

/* ENQUADRAR O CROQUI NA PARTE QUE SOBRA DA TELA.
   Duas coisas obrigam a isto. De longe, os dois pegadores ficam a poucos
   pixels um do outro e o dedo pega o errado — então é preciso aproximar. E o
   painel come o rodapé do mapa: centralizar no meio da tela punha o croqui
   debaixo dele, e o usuário arrastava no escuro. A margem de baixo é medida do
   painel de verdade, não chutada, porque ele cresce quando falta dado. */
function croquiEnquadrar(){
  if(!_croquiEdit||!_map) return;
  try{
    var st=_croquiEstudoEd(); if(!st) return;
    var g=croquiGrade(st,_croquiEdit.pos);
    if(!g.parcelas.length){ _map.panTo([_croquiEdit.pos.lat,_croquiEdit.pos.lng]); return; }
    var cantos=CroquiCore.cantosDoConjunto(g,_croquiEdit.pos)
      .concat([CroquiCore.pegadorDeGiro(g,_croquiEdit.pos)]);
    /* O CÍRCULO DE INCERTEZA ENTRA NO ENQUADRAMENTO. Ele é a informação: um
       círculo de ±12 m em volta de uma parcela de 3 m mostra sozinho que
       aquela âncora não serve. Enquadrar só o croqui deixava o círculo fora
       da tela justamente quando ele era grande — ou seja, escondia o aviso
       exatamente no caso em que ele importa. */
    var _acc=_croquiEdit.gps&&_croquiEdit.gps.acc;
    if(_acc>0){
      var _m=CroquiCore.metrosPorGrau(_croquiEdit.pos.lat);
      var _dLat=_acc/_m.mlat, _dLng=_acc/_m.mlng;
      cantos=cantos.concat([
        [_croquiEdit.pos.lat-_dLat,_croquiEdit.pos.lng-_dLng],
        [_croquiEdit.pos.lat+_dLat,_croquiEdit.pos.lng+_dLng]]);
    }
    var painel=document.getElementById('croquiPanel');
    var tamanho=_map.getSize(),mr=_map.getContainer().getBoundingClientRect();
    var pr=painel&&painel.getBoundingClientRect();
    var esquerda=24,baixo=96,topo=48;
    if(pr){
      var lateral=Math.max(0,pr.right-mr.left)+20;
      var inferior=Math.max(0,mr.bottom-pr.top)+20;
      /* Em tela larga cabe melhor AO LADO do painel; no celular, ACIMA.
         Nunca limita a margem abaixo da altura real e deixa o desenho oculto. */
      if(tamanho.x-lateral>=240&&(tamanho.x-lateral)*(tamanho.y-baixo-topo)>tamanho.x*(tamanho.y-inferior-topo))esquerda=lateral;
      else baixo=inferior;
    }
    _map.fitBounds(LF.latLngBounds(cantos),
      {animate:false, paddingTopLeft:[esquerda,topo], paddingBottomRight:[24,baixo]});
  }catch(e){}
}
function fecharCroquiEditor(silencioso){
  if(_croquiEdit&&_croquiEdit.observer)_croquiEdit.observer.disconnect();
  window.removeEventListener('resize',croquiEnquadrar);
  if(_croquiHandles){ _croquiHandles.forEach(function(h){ try{ _map.removeLayer(h); }catch(e){} }); _croquiHandles=null; }
  if(_croquiEditLayer){ try{ _croquiEditLayer.clearLayers(); }catch(e){} }
  var p=document.getElementById('croquiPanel'); if(p) p.remove();
  _croquiEdit=null;
  if(!silencioso) renderCroquis();
}
function salvarCroqui(){
  if(!_croquiEdit) return;
  var st=_estudoDe(_croquiEdit.qid,_croquiEdit.sid); if(!st) return;
  if(estudoFinalizado(st)){ alert('Este estudo está finalizado: o croqui não muda.'); return; }
  var g=croquiGrade(st,_croquiEdit.pos);
  if(!g.parcelas.length){ alert((g.problemas||[]).join('\n')||'Não há o que desenhar.'); return; }
  var p=_croquiEdit.pos;
  st.croqui={lat:p.lat,lng:p.lng,ang:p.ang,colunas:(g.livre?p.colunas:g.colunas),serpentina:p.serpentina,
             espacamento:p.espacamento,carreador:p.carreador};
  /* parcelas livres viajam junto; sem elas o campo nem existe (grade pura) */
  var _livre=_croquiLivreLimpo(p.livre); if(_livre) st.croqui.livre=_livre;
  /* DE ONDE VEIO O CANTO. Um croqui marcado no GPS com ±2 m e um arrastado no
     olho por cima da imagem são coisas diferentes, e daqui a seis meses
     ninguém lembra qual foi. A procedência fica junto da posição. */
  var _gps=_croquiEdit.gps;
  if(_gps && !_gps.buscando && _gps.acc>0) st.croqui.ancora={fonte:'gps',acc:_gps.acc,em:_gps.em||new Date().toISOString()};
  else st.croqui.ancora={fonte:'mao',em:new Date().toISOString()};
  st._ts=_agoraTS(st._ts); /* carimbo: no merge entre aparelhos a edição mais nova vence */
  save();
  fecharCroquiEditor();
  if(typeof _stxToast==='function') _stxToast('Croqui posicionado.');
}
function removerCroqui(){
  if(!_croquiEdit) return;
  var st=_estudoDe(_croquiEdit.qid,_croquiEdit.sid); if(!st) return;
  if(estudoFinalizado(st)){ alert('Este estudo está finalizado: o croqui não muda.'); return; }
  if(!confirm('Tirar o croqui deste ensaio do mapa?\nO ensaio e os dados continuam; só a posição é apagada.')) return;
  /* null, não delete: na mescla entre aparelhos um campo ausente voltava da
     cópia mais velha e o croqui removido reaparecia; o null do lado mais novo vence. */
  st.croqui=null; st._ts=_agoraTS(st._ts);
  save();
  fecharCroquiEditor();
  if(typeof _stxToast==='function') _stxToast('Croqui removido do mapa.');
}
/* Atalho a partir da ficha do estudo: fecha os painéis e mostra o mapa.
   POSICIONAR É UMA TAREFA DE MAPA. Com a ficha do estudo e a janelinha da
   quadra abertas por cima, o croqui era desenhado embaixo de duas telas cheias
   e o usuário não via nada para arrastar.

   E AS DUAS CHAMADAS SÃO DIRETAS, DE PROPÓSITO. Antes elas vinham embrulhadas
   em `typeof x==='function'`, e uma delas era `closeD` — função que não existe
   neste app; a certa é `closeDetail`. O guarda transformou um nome errado em
   silêncio: nada fechava, nada reclamava, e o defeito só apareceu no campo.
   Chamada direta quebra alto se alguém renomear, que é o que se quer. */
function posicionarCroquiDoEstudo(qid,sid){
  closeStudyDetail();   /* #sdOvl — a ficha do estudo */
  closeDetail();        /* #dOvl  — a janelinha da quadra */
  abrirCroquiEditor(qid,sid);
}
