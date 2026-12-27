/* PLANEJAR O ENSAIO NO MAPA, ANTES DO PROTOCOLO.
   Pedido de campo: "colocar o desenho das parcelas no mapa e fazer os cálculos
   do drone antes de formar o protocolo — assim eu vejo se cabe e qual
   configuração de voo eu preciso pra decidir onde instalar".

   Reaproveita o editor de croqui inteiro (arrastar, girar, colunas, carreador,
   GPS) com um estudo-rascunho que ainda não existe na quadra. O painel ganha
   duas leituras que dependem do mesmo desenho:
     • CABE? — cada canto de parcela dentro do polígono da quadra, e sem cair
       em cima do croqui de outro ensaio em andamento;
     • DRONE — passadas por parcela, faixa que sobra, vazão exigida contra os
       limites da máquina, velocidades possíveis, calda por parcela e por
       tratamento contra a carga mínima e o tanque.
   "Criar estudo com este desenho" abre o cadastro já com tratamentos,
   repetições, tamanho de parcela, método drone, croqui posicionado e a
   configuração do drone guardada para o estudo novo. */
(function(){
  'use strict';
  var KEY='agracta-plano-campo';
  var CAMPOS=['trat','reps','larg','comp','rate','width','speed','minFlow','maxFlow','tankCapacity','minimumOperatingMl'];
  var plano=null;

  function num(v){ var n=parseFloat(String(v==null?'':(typeof _numMilhar==='function'&&typeof v!=='number'?_numMilhar(v):v)).replace(',','.')); return isFinite(n)?n:null; }
  function br(v,c){ if(v==null||!isFinite(v)) return '—'; var k=Math.pow(10,c==null?1:c); return String(Math.round(v*k)/k).replace('.',','); }
  function e(s){ return (typeof esc==='function')?esc(s):String(s); }

  function carregar(){
    var o={};
    try{ o=JSON.parse(localStorage.getItem(KEY)||'{}')||{}; }catch(x){ o={}; }
    /* Sem plano anterior, o drone parte da última configuração conferida. */
    if(o.rate==null){
      var p=null; try{ p=(typeof perfilEquipDe==='function')?perfilEquipDe('drone'):null; }catch(x){}
      if(p) ['width','speed','minFlow','maxFlow','tankCapacity','minimumOperatingMl'].forEach(function(f){ if(o[f]==null&&p[f]!=null) o[f]=p[f]; });
    }
    if(o.trat==null) o.trat=4;
    if(o.reps==null) o.reps=4;
    return o;
  }
  function guardar(){ try{ localStorage.setItem(KEY, JSON.stringify(plano.v)); }catch(x){} }

  function rascunho(v){
    var st=newStudy();
    var n=Math.max(0,Math.min(60,parseInt(v.trat,10)||0));
    st.tratamentos=[]; for(var i=1;i<=n;i++) st.tratamentos.push(newTratamento(i));
    st.numRepeticoes=Math.max(0,Math.min(30,parseInt(v.reps,10)||0));
    var a=num(v.larg), b=num(v.comp);
    st.protocolo=st.protocolo||{};
    if(a>0&&b>0) st.protocolo.tamanhoParcela=Math.max(a,b)+'x'+Math.min(a,b)+' m';
    st.metodoAplicacao='drone';
    return st;
  }
  function dims(v){
    var a=num(v.larg), b=num(v.comp);
    if(!(a>0&&b>0)) return null;
    return {largura:Math.min(a,b), comprimento:Math.max(a,b)};
  }

  /* ---- CABE NA QUADRA? ---------------------------------------------------- */
  function dentro(lat,lng,anel){
    var ins=false;
    for(var i=0,j=anel.length-1;i<anel.length;j=i++){
      var yi=anel[i][0],xi=anel[i][1],yj=anel[j][0],xj=anel[j][1];
      if(((yi>lat)!==(yj>lat)) && (lng<(xj-xi)*(lat-yi)/(yj-yi)+xi)) ins=!ins;
    }
    return ins;
  }
  function anelDa(p,pos){
    var c=CroquiCore.cantosDaParcela(p,pos);
    return (c.length&&Array.isArray(c[0])&&Array.isArray(c[0][0]))?c[0][0]:c;
  }
  function leituraCabe(g,qid,pos){
    try{ ensureQGEO(); }catch(x){}
    var poly=(typeof QGEO!=='undefined'&&QGEO&&QGEO[qid])||null;
    if(!poly||poly.length<3) return {cls:'aviso',txt:'A quadra não tem contorno no mapa: não dá para conferir se cabe.'};
    var fora=0;
    g.parcelas.forEach(function(p){
      if(anelDa(p,pos).some(function(c){ return !dentro(c[0],c[1],poly); })) fora++;
    });
    /* Outro ensaio em andamento na mesma quadra: parcela sobre parcela é
       tratamento sobre tratamento. */
    var sobre=[];
    try{
      (estudosAtivos(qid)||[]).forEach(function(st){
        var op=croquiPos(st); if(!op) return;
        var og=croquiGrade(st,op); if(!og.parcelas.length) return;
        var moldura=CroquiCore.cantosDoConjunto(og,op);
        var minha=CroquiCore.cantosDoConjunto(g,pos);
        var bate=g.parcelas.some(function(p){ return anelDa(p,pos).some(function(c){ return dentro(c[0],c[1],moldura); }); })
          || moldura.some(function(c){ return dentro(c[0],c[1],minha); });
        if(bate) sobre.push(st.codigo||st.nome||st.id);
      });
    }catch(x){}
    var partes=[];
    if(fora) partes.push(fora+' '+_np(fora,'parcela sai','parcelas saem')+' da quadra');
    if(sobre.length) partes.push('cai sobre '+sobre.join(', '));
    if(!partes.length) return {cls:'ok',txt:'Cabe na quadra.'};
    var t=partes.join(' · ');
    return {cls:'ruim',txt:t.charAt(0).toUpperCase()+t.slice(1)+'. Arraste, gire ou mude as colunas.'};
  }
  function _np(n,a,b){ return (typeof _nP==='function')?_nP(n,a,b):(n===1?a:b); }

  /* ---- DRONE ---------------------------------------------------------------- */
  function leituraDrone(v,g){
    var d=dims(v), rate=num(v.rate), width=num(v.width), speed=num(v.speed);
    if(!(rate>0)||!(width>0)) return '<div class="plano-dica">Informe a taxa e a faixa do drone para ver passadas, vazão e calda.</div>';
    if(!d) return '<div class="plano-dica">Informe o tamanho da parcela.</div>';
    var r=DroneCore.calculate({rate:rate,speed:speed>0?speed:'',width:width,height:1,
      minFlow:v.minFlow,maxFlow:v.maxFlow,tankCapacity:v.tankCapacity,minimumOperatingMl:v.minimumOperatingMl,
      plotLength:d.comprimento,plotWidth:d.largura,preparedMl:''});
    var reps=parseInt(v.reps,10)||0, linhas=[], alertas=[];
    var sobraFaixa=r.passesPerPlot*width-d.largura;
    linhas.push(['Passadas por parcela', r.passesPerPlot+' de '+br(width)+' m'+(sobraFaixa>1e-6?(' · sobram '+br(sobraFaixa)+' m de faixa'):' · encaixa exato')]);
    if(sobraFaixa>1e-6){
      alertas.push('A faixa não encaixa na parcela: '+br(sobraFaixa)+' m caem fora a cada parcela. Parcela de '+br(r.passesPerPlot*width)+' m de largura'+(r.passesPerPlot>1?(' ou de '+br((r.passesPerPlot-1)*width)+' m'):'')+' encaixa exato.');
    }
    if(r.minSpeed!=null||r.maxSpeed!=null){
      /* Acima de ~60 km/h a vazão máxima já não é o que limita: o teto é o
         voo da máquina, e um "até 288 km/h" só confunde. */
      var vmin=r.minSpeed, vmax=r.maxSpeed, faixa;
      if(vmax!=null&&vmax<=60) faixa=(vmin!=null?br(vmin):'0')+' a '+br(vmax)+' km/h';
      else faixa=(vmin!=null?('a partir de '+br(vmin)+' km/h'):'sem limite pela vazão');
      linhas.push(['Velocidade possível', faixa]);
    }
    if(r.requiredFlow!=null){
      linhas.push(['Vazão exigida', br(r.requiredFlow,2)+' L/min a '+br(speed)+' km/h']);
      linhas.push(['Tempo por passada', br(r.secondsPerPass)+' s']);
    }else{
      alertas.push('Informe a velocidade para ver a vazão exigida.');
    }
    var porParcela=r.routeVolumeMl, util=r.usefulVolumeMl;
    linhas.push(['Calda por parcela', br(util,0)+' mL na parcela'+(porParcela>util+1e-6?(' · '+br(porParcela,0)+' mL na faixa voada'):'')]);
    var min=num(v.minimumOperatingMl)||0, tanque=num(v.tankCapacity);
    if(reps>0){
      var porTrat=porParcela*reps, preparo=Math.max(porTrat,min);
      linhas.push(['Por tratamento', br(porTrat,0)+' mL ('+reps+' rep.)'+(min>porTrat?(' · prepare '+br(min,0)+' mL pela carga mínima'):'')]);
      if(min>porTrat) alertas.push('A carga mínima do drone ('+br(min,0)+' mL) é maior que o que o tratamento gasta: sobra '+br(min-porTrat,0)+' mL por tratamento.');
      if(tanque>0 && preparo>tanque*1000) alertas.push('O preparo de um tratamento passa do tanque de '+br(tanque)+' L: '+Math.ceil(preparo/(tanque*1000))+' cargas por tratamento.');
    }
    var fmin=num(v.minFlow), fmax=num(v.maxFlow);
    if(fmin!=null&&fmax!=null&&fmin>fmax) alertas.unshift('A vazão mínima está maior que a máxima.');
    else if(r.requiredFlow!=null){
      var dica=(r.minSpeed!=null&&r.requiredFlow<fmin)?(' Voe a '+br(r.minSpeed)+' km/h ou mais, ou suba a taxa.')
              :(r.maxSpeed!=null&&r.requiredFlow>fmax)?(' Voe a '+br(r.maxSpeed)+' km/h ou menos, ou baixe a taxa.'):'';
      if(fmin!=null&&r.requiredFlow<fmin-1e-9) alertas.unshift('A '+br(speed)+' km/h a vazão ('+br(r.requiredFlow,2)+' L/min) fica abaixo do mínimo da máquina ('+br(fmin,2)+' L/min).'+dica);
      if(fmax!=null&&r.requiredFlow>fmax+1e-9) alertas.unshift('A '+br(speed)+' km/h a vazão ('+br(r.requiredFlow,2)+' L/min) passa do máximo da máquina ('+br(fmax,2)+' L/min).'+dica);
    }
    var h='<table class="plano-tab">'+linhas.map(function(l){ return '<tr><th>'+e(l[0])+'</th><td>'+e(l[1])+'</td></tr>'; }).join('')+'</table>';
    if(alertas.length) h+='<div class="plano-alerta">'+alertas.map(e).join('<br>')+'</div>';
    return h;
  }

  /* ---- PAINEL ---------------------------------------------------------------- */
  function campo(id,rot,val,ph){
    return '<div><label>'+e(rot)+'</label><input type="text" inputmode="decimal" data-plano="'+id+'" value="'+e(val==null?'':String(val).replace('.',','))+'" placeholder="'+e(ph||'')+'" oninput="planoSet(\''+id+'\',this.value)"></div>';
  }
  function montarPainel(){
    var p=document.getElementById('croquiPanel'); if(!p) return;
    var v=plano.v;
    p.classList.add('plano');
    p.classList.remove('croqui-compacto');
    var tg=p.querySelector('.croqui-toggle'); if(tg){ tg.setAttribute('aria-expanded','true'); tg.textContent='Recolher'; }
    p.querySelector('.croqui-title').textContent='Planejar ensaio';
    p.querySelector('.croqui-resumo').textContent=quadraNome(plano.qid)+' · ✛ mover · ↻ girar';
    var aj=document.getElementById('croquiAjustes');
    var primeira=aj.querySelector('.croqui-sub'); if(primeira) primeira.remove();
    var sec=document.createElement('div');
    sec.className='plano-sec';
    sec.innerHTML='<div class="croqui-nums plano-nums">'
      +campo('trat','Tratamentos',v.trat,'')+campo('reps','Repetições',v.reps,'')
      +campo('larg','Parcela: largura (m)',v.larg,'ex.: 3')+campo('comp','comprimento (m)',v.comp,'ex.: 10')
      +'</div>';
    aj.insertBefore(sec,aj.firstChild);
    var cabe=document.createElement('div'); cabe.id='planoCabe'; cabe.className='plano-cabe';
    aj.insertBefore(cabe, aj.querySelector('.croqui-info').nextSibling);
    var dr=document.createElement('div');
    dr.className='plano-sec';
    dr.innerHTML='<div class="plano-tit">Drone</div><div class="croqui-nums plano-nums">'
      +campo('rate','Taxa (L/ha)',v.rate,'ex.: 10')+campo('width','Faixa (m)',v.width,'ex.: 5')
      +campo('speed','Velocidade (km/h)',v.speed,'ex.: 10')+campo('tankCapacity','Tanque (L)',v.tankCapacity,'')
      +campo('minFlow','Vazão mín. (L/min)',v.minFlow,'')+campo('maxFlow','Vazão máx. (L/min)',v.maxFlow,'')
      +campo('minimumOperatingMl','Carga mínima (mL)',v.minimumOperatingMl,'0 se não exige')
      +'</div><div id="planoDrone"></div>';
    var gps=document.getElementById('croquiGpsBtn');
    aj.insertBefore(dr, gps||null);
    var acts=p.querySelector('.croqui-acts');
    acts.innerHTML='<button class="primary" data-acao="salvar" onclick="planoCriarEstudo()">Criar estudo com este desenho</button>'
      +'<button onclick="fecharCroquiEditor()">Fechar</button>';
  }
  window.planoAtualizar=function(g){
    if(!plano||!_croquiEdit||!_croquiEdit.draft) return;
    /* O arranjo (colunas, vãos, sentido) volta igual na próxima vez. */
    var ps=_croquiEdit.pos, ar={colunas:ps.colunas,serpentina:ps.serpentina,espacamento:ps.espacamento,carreador:ps.carreador};
    if(JSON.stringify(ar)!==JSON.stringify(plano.v.arranjo)){ plano.v.arranjo=ar; guardar(); }
    var c=document.getElementById('planoCabe');
    if(c){
      if(g&&g.parcelas.length){ var l=leituraCabe(g,plano.qid,_croquiEdit.pos); c.className='plano-cabe '+l.cls; c.textContent=l.txt; c.style.display=''; }
      else c.style.display='none';
    }
    var d=document.getElementById('planoDrone');
    if(d) d.innerHTML=leituraDrone(plano.v,g);
  };
  window.planoSet=function(id,val){
    if(!plano||!_croquiEdit) return;
    plano.v[id]=String(val||'').trim();
    guardar();
    if(['trat','reps','larg','comp'].indexOf(id)>=0){
      /* O canto (âncora) fica onde está: mudar o tamanho cresce o desenho a
         partir dele, como na trena. */
      _croquiEdit.draft=rascunho(plano.v);
    }
    croquiEditRedraw();
  };

  window.planejarEnsaio=function(qid){
    try{ closeDetail(); }catch(x){}
    plano={qid:qid, v:carregar()};
    var st=rascunho(plano.v);
    /* Sem tamanho ainda, o editor desenharia nada e não saberia o meio; nasce
       com 3 × 10 m só para ter o que arrastar — o campo mostra o valor. */
    if(!dims(plano.v)){ plano.v.larg=plano.v.larg||3; plano.v.comp=plano.v.comp||10; st=rascunho(plano.v); }
    abrirCroquiEditor(qid,null,st);
    if(!_croquiEdit||!_croquiEdit.draft){ plano=null; return; }
    var ar=plano.v.arranjo;
    if(ar&&typeof ar==='object'){
      var pos=_croquiEdit.pos, g0=croquiGrade(st,pos), ctr=CroquiCore.centro(g0,pos);
      pos.colunas=Math.max(1,parseInt(ar.colunas,10)||2); pos.serpentina=ar.serpentina!==false;
      pos.espacamento=Math.max(0,parseFloat(ar.espacamento)||0); pos.carreador=Math.max(0,parseFloat(ar.carreador)||0);
      /* Recentra: o desenho continua no meio da quadra com o arranjo lembrado. */
      var g1=croquiGrade(st,pos), canto=CroquiCore.pontoLatLng(-g1.largura/2,-g1.comprimento/2,{lat:ctr[0],lng:ctr[1],ang:pos.ang});
      pos.lat=canto[0]; pos.lng=canto[1];
      var pn=document.getElementById('croquiPanel');
      if(pn){
        var ci=pn.querySelector('input[oninput^="croquiSetColunas"]'); if(ci) ci.value=pos.colunas;
        var cc=pn.querySelector('input[oninput*="carreador"]'); if(cc) cc.value=String(pos.carreador).replace('.',',');
        var ce=pn.querySelector('input[oninput*="espacamento"]'); if(ce) ce.value=String(pos.espacamento).replace('.',',');
      }
    }
    procurarLugar(_croquiEdit.draft,_croquiEdit.pos,qid);
    montarPainel();
    croquiEditRedraw();
    croquiEnquadrar();
  };

  /* LUGAR LIVRE. Nascer no meio da quadra punha o plano em cima do ensaio que
     já está lá. Procura, em volta do meio e no eixo da quadra, a primeira
     posição em que cabe inteiro e não encosta em ninguém. Não achando, fica
     no meio e o aviso diz por quê. */
  function procurarLugar(st,pos,qid){
    var g=croquiGrade(st,pos); if(!g.parcelas.length) return false;
    if(leituraCabe(g,qid,pos).cls==='ok') return true;
    var passoX=g.largura+5, passoY=g.comprimento+5, cand=[];
    for(var r=1;r<=6;r++) for(var i=-r;i<=r;i++) for(var j=-r;j<=r;j++){
      if(Math.max(Math.abs(i),Math.abs(j))!==r) continue;
      cand.push([i,j]);
    }
    for(var k=0;k<cand.length;k++){
      var c=CroquiCore.pontoLatLng(cand[k][0]*passoX,cand[k][1]*passoY,{lat:pos.lat,lng:pos.lng,ang:pos.ang});
      var p2=Object.assign({},pos,{lat:c[0],lng:c[1]});
      if(leituraCabe(g,qid,p2).cls==='ok'){ pos.lat=p2.lat; pos.lng=p2.lng; return true; }
    }
    return false;
  }

  /* para os testes: as contas, sem mapa */
  window._planoContas={leituraDrone:leituraDrone, dentro:dentro, rascunho:rascunho};

  window.planoCriarEstudo=function(){
    if(!plano||!_croquiEdit||!_croquiEdit.draft) return;
    var g=croquiGrade(_croquiEdit.draft,_croquiEdit.pos);
    if(!g.parcelas.length){ alert((g.problemas||[]).join('\n')||'Não há o que desenhar.'); return; }
    var v=plano.v, qid=plano.qid, pos=_croquiEdit.pos, gps=_croquiEdit.gps;
    var croqui={lat:pos.lat,lng:pos.lng,ang:pos.ang,colunas:g.colunas,serpentina:pos.serpentina,
      espacamento:pos.espacamento,carreador:pos.carreador,
      ancora:(gps&&!gps.buscando&&gps.acc>0)?{fonte:'gps',acc:gps.acc,em:gps.em||new Date().toISOString()}:{fonte:'mao',em:new Date().toISOString()}};
    var drone={};
    ['width','speed','minFlow','maxFlow','tankCapacity','minimumOperatingMl'].forEach(function(f){ if(v[f]!=null&&String(v[f]).trim()!=='') drone[f]=String(v[f]).replace(',','.'); });
    var rs=_croquiEdit.draft;
    fecharCroquiEditor();
    plano=null;
    openNewStudy(qid);
    var taxa=num(v.rate);
    if(taxa>0) rs.tratamentos.forEach(function(t){ if(!t.volume) t.volume=String(taxa).replace('.',','); });
    workingStudy.tratamentos=rs.tratamentos;
    workingStudy.numRepeticoes=rs.numRepeticoes;
    workingStudy.protocolo=Object.assign(workingStudy.protocolo||{},{tamanhoParcela:rs.protocolo.tamanhoParcela});
    if(typeof aplicMetodoValido!=='function'||aplicMetodoValido(qid,'drone')) workingStudy.metodoAplicacao='drone';
    workingStudy.croqui=croqui;
    /* Gravado só quando o estudo for salvo: cancelar o cadastro não deixa
       configuração órfã. */
    if(Object.keys(drone).length) workingStudy._planoDrone=drone;
    renderStudyEditModal();
  };
})();
