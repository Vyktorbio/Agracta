/* AGRACTA — QUADRA: MEDIDAS, DETALHE E EDIÇÃO
 *
 * Tirado do app.js na versão 501, sem mudar o corpo de nenhuma função.
 * Aqui mora o que é da quadra em si: a área e o centro calculados do
 * polígono, as medidas reais (comprimento × largura) e a medida da
 * parcela, o painel de detalhe da quadra com os cartões dos estudos e o
 * histórico dos finalizados, as culturas da quadra (consórcio e rotação),
 * o formulário de editar a quadra e apagar um estudo.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e variáveis
 * vazias; não lê o aparelho.
 */

/* Área (hectares) e centro (lat,lng) calculados do polígono da quadra */
function quadraAreaHa(id){
  ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts||pts.length<3) return null;
  var lat0=0; pts.forEach(function(p){lat0+=p[0];}); lat0/=pts.length;
  var mLat=110540, mLng=111320*Math.cos(lat0*Math.PI/180), a=0;
  for(var i=0;i<pts.length;i++){ var j=(i+1)%pts.length;
    a += (pts[i][1]*mLng)*(pts[j][0]*mLat) - (pts[j][1]*mLng)*(pts[i][0]*mLat); }
  return Math.abs(a)/2/10000;
}
function quadraCenter(id){
  ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts||!pts.length) return null;
  var sLat=0,sLng=0; pts.forEach(function(p){sLat+=p[0];sLng+=p[1];});
  return [sLat/pts.length, sLng/pts.length];
}
/* Comprimento × largura reais (m) da quadra: retângulo de MENOR ÁREA que a encaixa
   (rotating-calipers sobre o fecho convexo). Independe da orientação em relação ao norte —
   mede ao longo dos eixos da própria quadra, então serve pra planejar parcelas. */
/* "5x4 m" / "5 x 4" / "5,5x4" -> {comprimento, largura} em m (fallback p/ parcela quando a quadra não tem geometria) */
function _parseParcelaDim(str){
  /* todas as vírgulas: "6,5 x 2,5" virava 6,5 × 2 (só a primeira era trocada) */
  var m=String(str||'').replace(/,/g,'.').match(/(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)/);
  if(!m) return null;
  var a=parseFloat(m[1]), b=parseFloat(m[2]); if(!(a>0&&b>0)) return null;
  return { comprimento:Math.max(a,b), largura:Math.min(a,b) };
}
/* Exibição: "6x2.5 m" (como veio da planilha) vira "6 × 2,5 m". O valor gravado não muda. Uso 8. */
function _parcelaDimTexto(str){
  var p=_parseParcelaDim(str); if(!p) return String(str||'');
  var f=function(v){ return String(Math.round(v*100)/100).replace('.',','); };
  return f(p.comprimento)+' × '+f(p.largura)+' m';
}
function quadraDims(id){
  ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts||pts.length<3) return null;
  var la0=0,lo0=0; pts.forEach(function(p){la0+=p[0];lo0+=p[1];}); la0/=pts.length; lo0/=pts.length;
  var k=Math.cos(la0*Math.PI/180);
  var m=pts.map(function(p){ return {x:(p[1]-lo0)*111320*k, y:(p[0]-la0)*110540}; });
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
    var w=maxu-minu, hgt=maxv-minv, area=w*hgt;
    if(!best || area<best.area) best={area:area, a:w, b:hgt};
  }
  if(!best) return null;
  return { comprimento:Math.max(best.a,best.b), largura:Math.min(best.a,best.b) };
}

/* Exportar o estudo (_stxText, buildStudyRecord, studyFetchNdvi) e a ANOVA DBC com Tukey
   (statDBC, _ptukey, _tukeyLetters...) moram em modulos/estatistica-estudo.js. */

/* O exportar do estudo para planilha (modelo Agracta, modelo Sinergista, pasta .xlsx com
   Estatística e Forense e a planilha do ARM) e a janela de exportar moram em
   modulos/exportar-estudo.js. */

function showD(id){
  if(id!==_qFinQuadra){ _qFinQuadra=id; _qFinAberto=false; }
  curV=id;
  var d=data[id]||{},dap=cDAP(d.plantio),st=estadioQuadra(id),ac=gC(d.cultura),pd=pD(d.plantio);
  var aHa=quadraAreaHa(id), ctr=quadraCenter(id), dim=quadraDims(id);
  var t=FEN[d.cultura]||FEN._,prog=0;
  if(dap!==null&&dap>=0){var tot=(t.length>=2)?t[t.length-2].m:120;prog=Math.min(100,(dap/tot)*100)}

  /* LABORATÓRIO: nada de cultura, DAP, área, progresso ou fenologia BBCH —
     não há planta plantada aqui. */
  var _lab=isQuadraLab(id), _labT=quadraLabCorTipo(id), _labC=labTipoCor(_labT);
  var h;
  if(_lab){
    h='<div class="panel-header" style="position:relative;border-bottom:1px solid '+_labC+'22"><button class="panel-x-tr" onclick="closeDetail()" aria-label="Fechar" title="Fechar">\u2715</button>'+
      '<div><div class="panel-qlbl" style="color:'+_labC+'">LABORAT\u00d3RIO</div><div class="panel-qid">'+esc(quadraNome(id))+'</div></div>'+
      '<div class="panel-sbox" style="background:'+_labC+'15;border:1px solid '+_labC+'55;margin-right:36px"><div class="panel-scode" style="color:'+_labC+'">'+ic(labTipoIcone(_labT),20)+'</div><div class="panel-slbl" style="color:'+_labC+'">'+esc(quadraLabRotulo(id)||'\u2014')+'</div></div></div>';
    h+='<div class="panel-body"><div class="info-grid">'+
      /* Mesma conta do pino no mapa: em andamento. Somar os finalizados aqui
         punha o painel em contradição com a lista logo abaixo dele, que já
         conta só os vivos ("ESTUDOS (0)" embaixo de um "ESTUDOS 6"). */
      '<div><div class="info-l">Estudos</div><div class="info-v">'+((typeof estudosAtivos==='function')?estudosAtivos(id).length:(d.estudos||[]).length)+'</div></div>'+
      '</div>';
    var _lp=quadraPonto(id)||ctr;
    if(_lp) h+='<div style="margin-top:12px;display:flex;gap:16px;flex-wrap:wrap;font-size:11px;color:var(--gp-text-3,#727c75);border-top:1px solid var(--gp-line,rgba(255,255,255,.09));padding-top:10px">'+
      '<span title="Onde o laborat\u00f3rio est\u00e1 marcado no mapa">'+ic('pin',12)+' <b style="color:var(--gp-text,#e9ede9)">'+_lp[0].toFixed(5)+', '+_lp[1].toFixed(5)+'</b></span></div>';
  }else{
  h='<div class="panel-header" style="position:relative;border-bottom:1px solid '+ac+'22"><button class="panel-x-tr" onclick="closeDetail()" aria-label="Fechar" title="Fechar">✕</button><div><div class="panel-qlbl" style="color:'+ac+'">Quadra</div><div class="panel-qid">'+esc(quadraNome(id))+'</div></div><div class="panel-sbox" title="Estádio BBCH '+esc(_acompFonteTexto(st))+'" style="background:'+st.c+'15;border:1px solid '+st.c+'55;margin-right:36px"><div class="panel-scode" style="color:'+st.c+'">'+esc(st.s)+'</div><div class="panel-slbl" style="color:'+st.c+'">'+esc(st.l)+'</div>'+(st.fonte&&st.fonte!=='tabela'?'<div class="panel-sobs">campo</div>':'')+'</div></div>';

  h+='<div class="panel-body"><div class="info-grid"><div><div class="info-l">Cultura</div><div class="info-v" style="color:'+ac+'">'+esc(d.cultura||"\u2014")+'</div></div><div><div class="info-l">Cultivar</div><div class="info-v">'+esc(d.cultivar||"\u2014")+'</div></div><div><div class="info-l">Plantio</div><div class="info-v">'+(pd?pd.toLocaleDateString("pt-BR"):"\u2014")+'</div></div><div><div class="info-l">DAP</div><div class="info-v" style="color:'+st.c+'">'+(dap!==null?(dap>=0?dap+" dias":"em "+Math.abs(dap)+"d"):"\u2014")+'</div></div><div><div class="info-l">\u00c1rea</div><div class="info-v">'+(aHa!=null?aHa.toFixed(2).replace('.',',')+" ha":d.area?esc(String(d.area).replace('.',','))+" ha":"\u2014")+'</div></div><div><div class="info-l">Est\u00e1gio</div><div class="info-v" style="color:'+st.c+'">'+esc(st.l)+'</div></div></div>';

  h+='<div style="margin-top:12px;display:flex;gap:16px;flex-wrap:wrap;font-size:11px;color:var(--gp-text-3,#727c75);border-top:1px solid var(--gp-line,rgba(255,255,255,.09));padding-top:10px">'+
     '<span title="Área calculada do polígono">'+ic('ruler',12)+' <b style="color:var(--gp-text,#e9ede9)">'+(aHa!=null?aHa.toFixed(2).replace('.',',')+' ha':'—')+'</b> <span style="color:var(--gp-text-3,#727c75)">medida</span></span>'+
     (dim?'<span title="Comprimento × largura — retângulo de menor área que encaixa na quadra (medido ao longo dos eixos dela)">'+ic('ruler',12)+' <b style="color:var(--gp-text,#e9ede9)">'+Math.round(dim.comprimento)+' &times; '+Math.round(dim.largura)+' m</b> <span style="color:var(--gp-text-3,#727c75)">C&times;L</span></span>':'')+
     (ctr?'<span title="Coordenadas do centro da quadra">'+ic('pin',12)+' <b style="color:var(--gp-text,#e9ede9)">'+ctr[0].toFixed(5)+', '+ctr[1].toFixed(5)+'</b></span>':'')+
     '</div>';
  try{ h+=soloBlocoHtml(id); }catch(e){}
  var _cs=getCulturas(d);
  if(_cs.length>=2){
    h+='<div class="cult-list"><div class="cult-list-t">Culturas ('+_cs.length+')</div>';
    _cs.forEach(function(c){
      var cdap=cDAP(c.plantio), cst=estadioQuadra(id,null,c.cultura,c.plantio), cc=gC(c.cultura);
      h+='<div class="cult-item"><span class="cult-dot" style="background:'+cc+'"></span>'+
         '<span class="cult-name" style="color:'+cc+'">'+esc(c.cultura)+'</span>'+
         (c.cultivar?'<span class="cult-cv">'+esc(c.cultivar)+'</span>':'')+
         '<span class="cult-st" style="color:'+cst.c+'">'+esc(cst.s)+(cdap!=null?' · '+(cdap>=0?cdap+'d':'em '+Math.abs(cdap)+'d'):'')+'</span></div>';
    });
    h+='</div>';
  }
  if(dap!==null&&dap>=0)h+='<div class="prog-wrap"><div class="prog-top"><span class="prog-t">Progresso</span><span class="prog-p">'+Math.round(prog)+'%</span></div><div class="prog-bar"><div class="prog-fill" style="width:'+prog+'%;background:linear-gradient(90deg,'+ac+','+st.c+')"></div></div></div>';

  /* Observado fora dos códigos da tabela (ex.: 65): acende a faixa que o contém. */
  var _fenAt=-1, _stN=parseInt(st.s,10);
  for(var _fi=0;_fi<t.length;_fi++){ if(t[_fi].m>=9999)continue; var _fn=parseInt(t[_fi].s,10); if(t[_fi].s===st.s || (isFinite(_stN)&&isFinite(_fn)&&_fn<=_stN)) _fenAt=_fi; }
  h+='<div class="fen-wrap"><div class="fen-title">Fenologia · escala BBCH'+(st.fonte&&st.fonte!=='tabela'?' · <span class="fen-obs">campo</span>':'')+'</div><div class="fen-row">';
  for(var i=0;i<t.length;i++){if(t[i].m>=9999)continue;var a=(i===_fenAt);h+='<div class="fen-item"'+(a?' style="background:'+t[i].c+'22;border-color:'+t[i].c+'"':'')+'><div class="fen-code"'+(a?' style="color:'+t[i].c+'"':'')+'>'+esc(t[i].s)+'</div><div class="fen-dap"'+(a?' style="color:'+t[i].c+'"':'')+'>\u2264'+t[i].m+'d</div></div>'}
  h+='</div></div>';
  try{ h+=acompHtml(id); }catch(e){ console.warn('acompanhamento:',e); }
  }

  /* ESTUDOS: EM ANDAMENTO PRIMEIRO, FINALIZADOS ATRÁS DE UM BOTÃO.
     A lista era uma só, em ordem de cadastro, e o encerrado ficava no meio dos
     que estão rodando. Quem abre a ficha da quadra faz UMA pergunta — "o que
     está andando aqui?" — e precisava conferir estudo por estudo para
     responder. O finalizado não sai do app: ele sai da frente. */
  var _todos=(d.estudos||[]);
  var _fim=_todos.filter(function(x){ return typeof estudoFinalizado==='function'&&estudoFinalizado(x); });
  var _vivos=_todos.filter(function(x){ return _fim.indexOf(x)<0; });

  h+='<div class="studies-wrap"><div class="studies-head"><div class="studies-title">Estudos ('+_vivos.length+')</div><span class="studies-adds"><button class="studies-add" onclick="openImportProtocolo(\''+_jsArg(id)+'\')" title="Criar o estudo a partir das células copiadas de uma planilha de protocolo">Planilha</button>'+(isQuadraLab(id)?'':'<button class="studies-add" onclick="planejarEnsaio(\''+_jsArg(id)+'\')" title="Desenhar as parcelas no mapa e calcular o drone antes de cadastrar o estudo">Planejar</button>')+'<button class="studies-add" onclick="openStudyEdit(\''+_jsArg(id)+'\',null)">+ Adicionar</button></span></div>';

  if(!_todos.length){
    h+='<div class="q-noest" style="font-size:10px;text-align:center;padding:14px;font-style:italic;border-radius:6px">Nenhum estudo cadastrado '+(isQuadraLab(id)?'neste laboratório':'nesta quadra')+'</div>';
  }else if(!_vivos.length){
    /* Tem estudo, mas nenhum rodando. Dizer "nenhum cadastrado" aqui seria
       mentira — e esconderia que o histórico está logo abaixo. */
    h+='<div class="q-noest" style="font-size:10px;text-align:center;padding:14px;font-style:italic;border-radius:6px">Nenhum estudo em andamento nesta quadra</div>';
  }else{
    _vivos.forEach(function(study){ h+=renderStudyCard(id,study); });
  }
  if(_fim.length){
    h+='<button type="button" class="studies-fim-t" aria-expanded="'+(_qFinAberto?'true':'false')+'" onclick="toggleEstudosFinalizados()">'+
       '<span class="studies-fim-c" aria-hidden="true">'+(_qFinAberto?'▾':'▸')+'</span>'+
       _fim.length+' finalizado'+(_fim.length>1?'s':'')+'</button>';
    if(_qFinAberto){
      h+='<div class="studies-fim-lista">';
      _fim.forEach(function(study){ h+=renderStudyCard(id,study); });
      h+='</div>';
    }
  }
  h+='</div>';

  /* NDVI é satélite sobre polígono: laboratório não tem nem um nem outro. */
  h+='</div><div class="panel-btns">'+
     /* No laboratório o lugar do NDVI fica com a análise probit: uma ferramenta
        a mais, que não depende de estudo nenhum (cola os dados, sai a DL50). */
     (_lab?('<button class="p-btn" style="background:var(--gp-s2,#f0f1f3);color:var(--gp-text,#2b3138);border:1px solid var(--gp-line,#d7dbe0)" onclick="abrirProbit(\''+_jsArg(id)+'\')" title="Curva dose-resposta, DL50 e comparação de populações">'+ic('curve',14)+' Probit</button>')
         :'<button class="p-btn" style="background:var(--gp-s2,#f0f1f3);color:var(--gp-text,#2b3138);border:1px solid var(--gp-line,#d7dbe0)" onclick="ndviSerie(\''+_jsArg(id)+'\')">'+ic('sat',14)+' NDVI</button>')+
     '<button class="p-btn" style="background:var(--gp-s2,#f0f1f3);color:var(--gp-text,#2b3138);border:1px solid var(--gp-line,#d7dbe0)" onclick="navStartQuadra(\''+_jsArg(id)+'\')">'+ic('pin',14)+' Ir até</button>'+
     '<button class="p-btn p-btn-edit" onclick="openE(\''+_jsArg(id)+'\')">'+(_lab?'Editar laborat&oacute;rio':'Editar quadra')+'</button></div>';
  document.getElementById("dPnl").innerHTML=h;
  document.getElementById("dOvl").classList.add("open");
}

/* Recolhido por padrão, e recolhido DE NOVO a cada quadra que se abre: quem
   abriu o histórico numa quadra não pediu para abri-lo em todas. Dentro da
   mesma quadra ele fica como foi deixado, senão o clique de abrir se desfaria
   sozinho na primeira repintura. */
var _qFinAberto=false, _qFinQuadra=null;
function toggleEstudosFinalizados(){
  _qFinAberto=!_qFinAberto;
  if(typeof curV!=='undefined'&&curV) showD(curV);
}
function renderStudyCard(qid,study){
  study=normalizeStudy(study);
  /* Encerrado não tem próximo evento. Para um estudo ativo, mantém a
     próxima data prevista; se só restou atraso, mostra o mais antigo. */
  var fim=(typeof estudoFinalizado==='function')&&estudoFinalizado(study);
  var ev=fim?null:nextEvent(study);
  var nextHtml='',cls='normal';
  if(ev){
    var diff=daysBetween(today0(),ev.date);
    var label=diff===0?'HOJE':(diff<0?'atrasado '+Math.abs(diff)+'d':'em '+diff+'d');
    cls=diff<=0?'urgent':(diff<=3?'soon':'normal');
    var tname=ev.type==='apl'?('Aplicação '+ev.idx+'/'+ev.total):('Avaliação'+(ev.tipo?' — '+ev.tipo:''));
    nextHtml='<div class="study-card-v2-next '+cls+'"><span>'+esc(tname)+'</span><span>'+label+'</span></div>';
  }
  var code=study.codigo||study.nome||'(sem código)';
  var h='<div class="study-card-v2'+(fim?' finalizada':'')+'" onclick="openStudyDetail(\''+_jsArg(qid)+'\',\''+_jsArg(study.id)+'\')">';
  h+='<button onclick="event.stopPropagation();studyExport(\''+_jsArg(qid)+'\',\''+_jsArg(study.id)+'\')" title="Copiar dados do estudo + NDVI para a planilha" aria-label="Copiar estudo '+esc(code)+'" style="float:right;background:rgba(31,36,42,.05);border:1px solid var(--gp-line,#d7dbe0);color:var(--gp-text,#3a4149);border-radius:9px;padding:0;min-width:40px;min-height:36px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;cursor:pointer;margin:-6px -4px 0 6px">'+ic('copy',14)+'</button>';
  h+='<div class="study-card-v2-codigo">'+(fim?'<span class="study-lock" aria-hidden="true">'+ic('lock',12)+'</span> ':'')+esc(code)+'</div>';
  if(study.descricao)h+='<div class="study-card-v2-desc">'+esc(study.descricao.slice(0,100))+(study.descricao.length>100?'…':'')+'</div>';
  h+='<div class="study-card-v2-meta">';
  h+='<span>'+study.tratamentos.length+' trat. × '+study.numRepeticoes+' rep.</span>';
  /* Início real = 1ª aplicação registrada (como no dossiê); sem ela, a prevista. Uso 6. */
  var _ini=(study.aplicacoes||[]).map(function(a){return String(a&&a.data||'');}).filter(function(d){return /^\d{4}-\d{2}-\d{2}$/.test(d);}).sort()[0];
  if(_ini)h+='<span>início '+esc(isoToBR(_ini))+'</span>';
  else if(study.dataInicio)h+='<span>início previsto '+esc(isoToBR(study.dataInicio))+'</span>';
  h+='<span>'+study.aplicacoes.length+' '+_nP(study.aplicacoes.length,'aplicação feita','aplicações feitas')+'</span>';
  var _avFt=AvaliacaoCore.estudo(study).concluidas, _avTt=(study.avaliacoes||[]).length;
  h+='<span>'+_avFt+' de '+_avTt+' aval. concluídas</span>';
  h+='</div>';
  /* Quando terminou, e por quem. É o que substitui a etiqueta de próximo
     evento: o cartão continua dizendo algo sobre o tempo, só que a verdade. */
  if(fim){
    var _fq=(study.finalizacao&&study.finalizacao.por)||'';
    var _fe='';
    try{ _fe=_agFormatDateTime(study.finalizacao.em); }catch(e){ _fe=String(study.finalizacao.em||''); }
    h+='<div class="study-card-v2-fim">Finalizado em '+esc(_fe)+(_fq?(' · '+esc(_fq)):'')+'</div>';
  }
  h+=nextHtml;
  h+='</div>';
  return h;
}

function closeDetail(){document.getElementById("dOvl").classList.remove("open");curV=null}

/* ============ QUADRA EDIT ============ */
/* ===== Multi-cultura: cada quadra pode ter 1+ culturas (cons\u00f3rcio/rota\u00e7\u00e3o) =====
   data[id].culturas = [{cultura,cultivar,plantio}, ...]; a 1\u00aa \u00e9 a PRINCIPAL e espelha
   cultura/cultivar/plantio (compat com cor/r\u00f3tulo/fenologia/agenda). */
function getCulturas(d){
  if(!d) return [];
  if(Array.isArray(d.culturas) && d.culturas.length) return d.culturas.filter(function(c){return c&&c.cultura;});
  if(d.cultura) return [{cultura:d.cultura, cultivar:d.cultivar||'', plantio:d.plantio||''}];
  return [];
}
var _ecRows=[];
function ecReadRows(){
  var rows=document.querySelectorAll('#ecRows .e-cult-row');
  _ecRows=[].map.call(rows,function(r){ return {
    cultura:(r.querySelector('.ec-c')||{}).value||'',
    cultivar:(r.querySelector('.ec-v')||{}).value||'',
    plantio:_plantioISO((r.querySelector('.ec-p')||{}).value||'')
  }; });
}
function renderEcRows(){
  var box=document.getElementById('ecRows'); if(!box) return;
  box.innerHTML=_ecRows.map(function(c,i){
    return '<div class="e-cult-row" data-i="'+i+'">'+
      '<div class="e-cult-head"><span class="e-cult-n">Cultura '+(i+1)+(i===0?' \u00b7 principal':'')+'</span>'+(_ecRows.length>1?'<button type="button" class="e-cult-del" onclick="ecDelRow('+i+')">\u2715</button>':'')+'</div>'+
      '<input class="e-inp ec-c" list="clOpts" value="'+esc(c.cultura||'')+'" placeholder="Cultura (escolha ou digite uma nova)" autocomplete="off">'+
      '<div class="e-row" style="margin-top:6px"><input class="e-inp ec-v" value="'+esc(c.cultivar||'')+'" placeholder="Cultivar"><input class="e-inp ec-p" type="date" aria-label="Plantio" title="Plantio" value="'+esc(_plantioISO(c.plantio))+'"></div>'+
    '</div>';
  }).join('');
}
function ecAddRow(){ ecReadRows(); _ecRows.push({cultura:'',cultivar:'',plantio:''}); renderEcRows(); }
function ecDelRow(i){ ecReadRows(); _ecRows.splice(i,1); if(!_ecRows.length)_ecRows.push({cultura:'',cultivar:'',plantio:''}); renderEcRows(); }
function openE(id){
  closeDetail();curE=id; ensureLocais();
  var d=data[id]||{};
  var _medHa=quadraAreaHa(id);
  _ecRows=getCulturas(d).map(function(c){return {cultura:c.cultura,cultivar:c.cultivar||'',plantio:c.plantio||''};});
  if(!_ecRows.length)_ecRows=[{cultura:'',cultivar:'',plantio:''}];
  var dl='<datalist id="clOpts">'+CL.map(function(c){return '<option value="'+esc(c)+'">';}).join('')+'</datalist>';
  var curLoc=(QLOCAL[id]||HOME_LOCAL);
  var locOpts=Object.keys(LOCAIS).map(function(lid){ return '<option value="'+esc(lid)+'"'+(curLoc===lid?' selected':'')+'>'+esc(LOCAIS[lid].nome)+'</option>'; }).join('');
  /* Laborat\u00f3rio: nome, local e especialidade. Cultura, cultivar, plantio e \u00e1rea
     n\u00e3o existem aqui \u2014 pedir isso \u00e9 o que fazia a tela parecer de outro app. */
  var _lab=isQuadraLab(id);
  document.getElementById("ePnl").innerHTML=
    /* Mesmo desenho da nota de campo: ✕ no canto, rótulos e botões em letra normal. */
    '<button class="panel-x-tr" onclick="closeEdit()" aria-label="Fechar" title="Fechar">\u2715</button>'+
    '<div class="edit-title">'+(_lab?'Editar laborat\u00f3rio':'Editar quadra')+'</div>'+dl+
    '<label class="e-lbl">'+(_lab?'Nome do laborat\u00f3rio':'Nome da quadra')+'</label><input id="eqnome" class="e-inp" value="'+esc(quadraNome(id))+'" placeholder="'+(_lab?'Ex.: Lab. Bioensaios':'Ex.: A1')+'" autocomplete="off">'+
    '<label class="e-lbl">Local</label><select id="eqloc" class="e-inp">'+locOpts+'</select>'+
    (_lab
      ? ''
      : '<label class="e-lbl">Culturas</label><div id="ecRows"></div>'+
        '<button type="button" class="e-add-cult" onclick="ecAddRow()">+ Adicionar cultura</button>'+
        '<label class="e-lbl">\u00c1rea (ha)'+(_medHa!=null?' <span style="color:var(--gp-text-3,#8aa88a);font-weight:400">\u00b7 medida do mapa: '+_medHa.toFixed(2).replace('.',',')+'</span>':'')+'</label><input id="ea" class="e-inp" value="'+(_medHa!=null?_medHa.toFixed(2).replace('.',','):(d.area!=null?esc(String(d.area).replace('.',',')):""))+'" placeholder="'+(_medHa!=null?_medHa.toFixed(2).replace('.',','):"1,0")+'" type="text" inputmode="decimal">'
    )+
    '<div class="e-btns"><button class="e-btn e-save" onclick="saveE()">Salvar</button><button class="e-btn e-cancel" onclick="closeEdit()">Cancelar</button></div>'+
    '<button type="button" class="e-btn-del" onclick="deleteQuadraFromEdit()">'+(_lab?'Excluir laborat\u00f3rio':'Excluir quadra')+'</button>';
  document.getElementById("ePnl").style.position="relative";
  if(!_lab) renderEcRows();
  document.getElementById("eOvl").classList.add("open");
}
function closeEdit(){document.getElementById("eOvl").classList.remove("open");curE=null}
function saveE(){
  if(!curE)return;
  /* Renomear (atualiza só o nome de exibição; o id interno não muda) */
  var novoNome=((document.getElementById('eqnome')||{}).value||'').trim();
  if(novoNome && novoNome!==quadraNome(curE)){
    ensureLocais();
    var loc=QLOCAL[curE]||HOME_LOCAL;
    var dup=quadrasDoLocal(loc).some(function(q){ return q!==curE && quadraNome(q).toLowerCase()===novoNome.toLowerCase(); });
    if(dup){ alert('Já existe uma quadra chamada "'+novoNome+'" neste local.'); return; }
    QNOME[curE]=novoNome; _touchQNome(curE); saveQNome();
  }
  /* Mover para outro local */
  var novoLoc=((document.getElementById('eqloc')||{}).value)||'';
  if(novoLoc && LOCAIS[novoLoc] && novoLoc!==(QLOCAL[curE]||HOME_LOCAL)){
    var nm=quadraNome(curE);
    var dupDest=quadrasDoLocal(novoLoc).some(function(q){ return q!==curE && quadraNome(q).toLowerCase()===nm.toLowerCase(); });
    if(dupDest){ alert('No local de destino já existe uma quadra "'+nm+'". Renomeie antes de mover.'); return; }
    QLOCAL[curE]=novoLoc; _touchQLocal(curE); saveQLocal();
  }
  var prev=data[curE]||{};
  var ehLab=(prev.tipo==='lab');
  if(!ehLab) ecReadRows();
  var culturas=ehLab?[]:_ecRows.filter(function(c){return c.cultura;}).map(function(c){return {cultura:c.cultura,cultivar:(c.cultivar||'').trim(),plantio:(c.plantio||'').trim()};});
  var estudos = prev.estudos||[];
  var prim = culturas[0]||{cultura:'',cultivar:'',plantio:''};
  var elArea=document.getElementById("ea");   /* não existe na tela de laboratório */
  data[curE]={
    cultura:prim.cultura, cultivar:prim.cultivar, plantio:prim.plantio,
    culturas:culturas,
    area:(elArea?(_numBR(elArea.value,null)||null):(ehLab?null:prev.area)),   /* "0,35" do teclado do iPhone */
    estudos:estudos,
    _deletedStudies:prev._deletedStudies, /* preserva lápides de estudos (antes, editar a quadra as apagava) */
    _ts:_agoraTS() /* carimbo: no merge, a edição mais nova vence */
  };
  /* O objeto acima é montado do ZERO — sem isto, salvar a tela de edição
     transformava o laboratório de volta em quadra de campo e perdia o ponto
     dele no mapa. */
  /* Pela mesma razão, o solo tem de ser carregado adiante: ele é derivado do
     polígono, não da tela de edição, então nada aqui saberia recriá-lo. Sem esta
     linha, abrir e salvar a quadra apagaria a classificação — e em silêncio. */
  if(prev.solo) data[curE].solo=prev.solo;
  /* E o resto que a tela não mostra (acompanhamento da cultura e o que mais
     vier) vai junto: antes, editar a cultura apagava as visitas de BBCH. */
  Object.keys(prev).forEach(function(k){ if(!(k in data[curE]) && prev[k]!==undefined) data[curE][k]=prev[k]; });
  if(ehLab){
    data[curE].tipo='lab';
    data[curE].ponto=prev.ponto;
  }
  save();
  closeEdit();render();renderLeg();updateAgendaBadge();
  if(curV)showD(curV);
}

function deleteStudy(qid,sid,skipConfirm){
  /* Estudo finalizado esta assinado e com a estatistica congelada: apagar sem
     passar por Reabrir deixaria a trilha sem o motivo da baixa. */
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  if(!_papelPermite('excluir')) return;
  requireDeletePassword('Excluir este estudo e seus resultados. O motivo fica registrado como evento do estudo.', function(motivo){
    motivo=String(motivo||'').trim(); if(!motivo) return;
    safetyBackup('antes de excluir estudo');
    var q=data[qid];if(!q||!q.estudos)return;
    try{ var _sE=q.estudos.find(function(s){return s.id===sid;}); if(_sE) logStudyAuditInObject(_sE,'Remoção de Estudo','Estudo '+(_sE.codigo||sid)+' excluído. Motivo: "'+motivo+'"',{motivo:motivo}); }catch(e){}
    _markDeleted(q,'_deletedStudies',sid);
    q.estudos=q.estudos.filter(function(s){return s.id!==sid});
    save();
    render();updateAgendaBadge();
    showD(qid);
  }, {title:'Excluir estudo', ok:'Excluir', motivo:{rotulo:'Motivo da exclusão'}});
}
