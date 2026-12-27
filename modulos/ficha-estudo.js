/* AGRACTA — FICHA DO ESTUDO
 *
 * Tirado do app.js na versão 520, sem mudar o corpo de nenhuma função.
 * Aqui mora a ficha que abre ao tocar num estudo (openStudyDetail): o
 * cabeçalho, o protocolo, os tratamentos, a programação de aplicações e
 * avaliações, os resultados e os botões de cada etapa; e também voltar
 * para a quadra e fechar a ficha voltando à lista de onde ela foi aberta.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e um valor
 * inicial; não lê o aparelho nem a nuvem.
 */
var _origemEstudos=null;
function openStudyDetail(qid,sid,origem){
  if(origem) _origemEstudos={qid:qid,sid:sid,tela:origem};
  else if(_origemEstudos && (_origemEstudos.qid!==qid || _origemEstudos.sid!==sid)) _origemEstudos=null;
  curV=qid;curSid=sid;
  var q=data[qid]||{};
  var study=(q.estudos||[]).find(function(s){return s.id===sid});
  if(!study)return;
  study=normalizeStudy(study);

  var studyCrop=studyCultura(study,q), studyVar=studyVariedade(study,q);
  var ne=(typeof nextAcaoV2==="function"?nextAcaoV2:nextEventV2)(study);

  /* Estudo finalizado é somente-leitura: o que escreve some da tela, e o que
     sobrou de escrita ainda passa por _bloqueadoPorFinalizacao antes de gravar. */
  var _fin=estudoFinalizado(study), _finEm='', _finQuem='', _finN=0, _finFuso='';
  if(_fin){
    try{ _finEm=_agFormatDateTime(study.finalizacao.em); }catch(e){ _finEm=study.finalizacao.em||''; }
    _finQuem=_identidadeBPL(study.finalizacao.nome,study.finalizacao.por).nome;
    _finN=study.finalizacao.nResultados||((study.estatisticaFinal||{}).itens||[]).length;
    _finFuso=study.finalizacao.fuso||'';
  }

  var h="";
  if(_fin){
    h+='<div class="study-finalized-banner"><span aria-hidden="true">'+ic('lock',16)+'</span><div><b>Estudo finalizado</b><small>'+esc(_finEm)+(_finQuem?(' · '+esc(_finQuem)):'')+
       '</small><span>Somente leitura — a estatística está congelada. Para editar, use <b>Reabrir estudo</b> lá embaixo.</span></div></div>';
  }
  var _ehLab=isQuadraLab(qid);
  h+='<div class="sd-header">';
  /* quadraNome, não o qid: o id interno carrega o sufixo anti-colisão (~a3f2) que
     novoQuadraId() cria, e ele aparecia cru no topo da tela do estudo. */
  h+='<button class="sd-back" onclick="backToQuadra()">'+ic('volta',20)+'<span>'+(_origemEstudos?'Estudos':esc(quadraNome(qid)))+'</span></button>';
  h+='<div class="sd-actions">';
  h+='<button class="fp-bt" data-ag-conhecimento-qid="'+esc(qid)+'" data-ag-conhecimento-sid="'+esc(sid)+'" title="Análise de resultados (dossiê do estudo)" aria-label="Análise de resultados">Resultados</button>';
  if(!_fin) h+='<button class="fp-bt" onclick="openStudyEditV2(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Editar</button>';
  h+='</div></div>';
  /* Título: o que é o estudo e onde está, em duas linhas. */
  var _sub1=[study.tipoEstudo,_ehLab?'':studyCrop,study.alvo||study.alvoSci].filter(Boolean).join(', ');
  var _sub2=[quadraNome(qid),rotuloDelineamento(study.delineamento||study.desenho),study.tratamentos.length+' tratamento'+(study.tratamentos.length===1?'':'s')+' × '+study.numRepeticoes+' '+_nP(study.numRepeticoes,'repetição','repetições')].filter(Boolean).join(', ');
  h+='<div class="fp-tit"><h1 class="sd-codigo">'+esc(study.codigo||"(sem código)")+'</h1>'+(_sub1?'<p>'+esc(_sub1)+'</p>':'')+'<small>'+esc(_sub2)+'</small></div>';

  /* Ferramentas do estudo: tudo que estava em volta do título e no planejamento,
     num lugar só. Finalizado: some o que escreve; ler, copiar e baixar ficam. */
  var _bancada=studyEhBancada(qid), _ferr=[];
  _ferr.push(_bancada?null:{rotulo:'Croqui',icone:'map',onclick:"openStudyParcelas('"+_jsArg(qid)+"','"+_jsArg(sid)+"')",titulo:'Ver o croqui das parcelas'});
  /* Grânulos não têm calda: a quantidade por pote já está na ficha. */
  if(!(_ehLab && studyMetodo(study,qid)==='granulado'))
    _ferr.push(_ehLab?{rotulo:'Calc lab',icone:'calc',onclick:"openCalcLab('"+_jsArg(qid)+"','"+_jsArg(sid)+"')",titulo:'Calculadora de laboratório: a receita de cada tratamento deste estudo, mais o ajuste de i.a.'}
                     :{rotulo:'Calculadora',icone:'calc',onclick:"openCalcAplicacao('"+_jsArg(qid)+"','"+_jsArg(sid)+"')",titulo:'Calculadora de aplicação (calda/dose) com os tratamentos deste estudo'});
  _ferr.push({rotulo:'Etiquetas QR',icone:'qr',onclick:"abrirEtiquetasQR('"+_jsArg(qid)+"','"+_jsArg(sid)+"')"},
             {rotulo:'Folhas de campo',icone:'doc',onclick:"abrirFolhasCampo('"+_jsArg(qid)+"','"+_jsArg(sid)+"')"},
             {rotulo:'Planilha',icone:'sheet',onclick:"showStudyWorkbookFormats('"+_jsArg(qid)+"','"+_jsArg(sid)+"')",titulo:'Escolher entre o modelo Agracta e o protocolo Sinergista'},
             {rotulo:'Ir até',icone:'pin',onclick:"navStartQuadra('"+_jsArg(qid)+"')",titulo:'Navegar (GPS) até a quadra deste estudo'},
             {rotulo:'Mapa de calor',icone:'calor',onclick:"abrirMapaCalor('"+_jsArg(qid)+"','"+_jsArg(sid)+"')"},
             /* A ordem e o lugar de cada nota, para a auditoria (reproducao-coleta.js). */
             _bancada?null:{rotulo:'Reprodução da coleta',icone:'tocar',onclick:"abrirReproducaoColeta('"+_jsArg(qid)+"','"+_jsArg(sid)+"')"},
             {rotulo:'Copiar',icone:'copy',onclick:"studyExport('"+_jsArg(qid)+"','"+_jsArg(sid)+"')",titulo:'Copiar dados do ensaio + NDVI do período'});
  if(!_fin){
    _ferr.push({rotulo:study.randomizado?'Randomizado':'Randomizar',icone:'sorteio',ligado:!!study.randomizado,onclick:"toggleStudyRandomizado('"+_jsArg(qid)+"','"+_jsArg(sid)+"')",titulo:'Configurar a randomização do estudo'});
    if(study.randomizado) _ferr.push({rotulo:'Ordem',icone:'ordem',onclick:"openRandomizacaoModal('"+_jsArg(qid)+"','"+_jsArg(sid)+"')",titulo:'Colar ou editar a ordem de parcelas randomizadas'});
  }
  var _ferrHtml=fpFerramentas(_ferr);
  /* protocolo-menu.js troca este botão pelo menu "Protocolo". */
  if(!_fin) _ferrHtml=_ferrHtml.replace('<div class="fp-ferr-g">',function(x){ return x+'<button class="fp-bt" onclick="openProtocoloAvaliacoes('+esc(JSON.stringify(qid))+','+esc(JSON.stringify(sid))+')">'+ic('doc',20)+'<span>Protocolo: avaliações e controles</span></button>'; });

  h+='<div class="fp-grade"><div class="fp-lado">'+_studyWorkflowHtml(qid,sid,study)+_ferrHtml+'</div>'+fpLinhaTempoHtml(study)+'<div class="fp-corpo">';
  h+='<div id="study-stage-protocolo" class="study-stage-anchor" aria-hidden="true"></div>';
  /* Meta info */
  h+='<div class="sd-meta">';
  /* Laboratório não tem planta plantada: mostra o ensaio no lugar da cultura. */
  h+= isQuadraLab(qid)
    ? '<div class="sd-meta-item"><span class="sd-meta-lbl">Ensaio</span><span>'+esc(study.tipoEstudo||"—")+'</span></div>'
    : '<div class="sd-meta-item"><span class="sd-meta-lbl">Cultura do estudo</span><span>'+esc(studyCrop||"—")+(studyVar?" · "+esc(studyVar):"")+'</span></div>';
  /* A data REAL da 1ª aplicação manda; a planejada só aparece enquanto não há
     registro (e dita como prevista). Antes o cabeçalho mostrava a planejada
     mesmo com a APL 1 registrada em outro dia. */
  var _apl1=(study.aplicacoes||[]).map(function(a){return String(a&&a.data||'');}).filter(function(d){return /^\d{4}-\d{2}-\d{2}$/.test(d);}).sort()[0]||'';
  if(_apl1||study.dataInicio){
    var _rotApl1='1ª aplicação'; try{ if(isQuadraLab(qid)) _rotApl1='Tratamento'; }catch(e){}
    h+='<div class="sd-meta-item"><span class="sd-meta-lbl">'+_rotApl1+'</span><span>'+esc(isoToBR(_apl1||study.dataInicio))+(_apl1?'':' <small>(prevista)</small>')+'</span></div>';
  }
  h+='<div class="sd-meta-item"><span class="sd-meta-lbl">Delineamento</span><span>'+study.tratamentos.length+' trat. × '+study.numRepeticoes+' rep. = '+(study.tratamentos.length*study.numRepeticoes)+' '+_ueNome(study,qid,true)+(study.randomizado?' · randomizado':'')+'</span></div>';
  if(study.numAplicacoes>1){
    h+='<div class="sd-meta-item"><span class="sd-meta-lbl">Aplicações</span><span>'+study.numAplicacoes+' (intervalo '+study.intervaloDias+'d)</span></div>';
  }
  var _pc=[], _br=function(n){ return String(n).replace('.',','); }; /* preparo: só mostra o que foi preenchido */
  if(isQuadraLab(qid)){
    var _fr={gL:'rótulo g/L',gkg:'rótulo g/kg',mae:'solução-mãe ppm',puro:'reagente puro'}[study.labFonteTipo||'gL'];
    /* Placa: o volume é do meio de cultura que recebe o produto, não de um pote. */
    if(study.labVolumeMl>0) _pc.push((study.tipoEstudo==='Fungo in vitro'?'meio ':'pote ')+_br(study.labVolumeMl)+' mL');
    _pc.push(_fr+((study.labFonteTipo!=='puro'&&study.labFonteValor)?' '+study.labFonteValor:''));
    if(study.labPureza) _pc.push('pureza '+study.labPureza+'%');
    if(study.labDensidade) _pc.push('d '+study.labDensidade+' g/mL');
    if(studyMetodo(study,qid)!=='granulado') h+='<div class="sd-meta-item"><span class="sd-meta-lbl">Preparo no laboratório</span><span>'+esc(_pc.join(' · '))+'</span></div>';
    var _arT=arenaResumoTexto(study); if(_arT) h+='<div class="sd-meta-item"><span class="sd-meta-lbl">Unidade experimental</span><span>'+esc(_arT)+'</span></div>';
  }else{
    if(study.volumeMorto>0) _pc.push('vol. morto '+_br(study.volumeMorto)+' mL');
    if(study.numFrascos>1) _pc.push(study.numFrascos+' frascos/preparo');
    if(study.capacidadeFrasco>0) _pc.push('frasco '+_br(study.capacidadeFrasco)+' L'+(study.capacidadeFrasco>_capFrascoLimiteL(study,qid)?' ⚠ confira a unidade':''));
    if(_pc.length) h+='<div class="sd-meta-item"><span class="sd-meta-lbl">Preparo de calda</span><span>'+esc(_pc.join(' · '))+'</span></div>';
  }
  h+='</div>';

  /* Descrição */
  if(study.descricao){
    h+='<div class="sd-section"><div class="sd-section-title">Descrição</div><div class="sd-descricao">'+esc(study.descricao)+'</div></div>';
  }
  if(study.protocoloOrigem){
    var pm=study.protocolo||{};
    h+='<div class="sd-section"><div class="sd-section-title">Protocolo de origem</div><div class="study-protocol-origin"><b>'+esc(study.protocoloOrigem.nome||'Planilha importada')+'</b>'+
      (pm.cultura?' · Cultura: '+esc(pm.cultura):'')+(pm.cultivar?' · '+esc(pm.cultivar):'')+(pm.alvo?' · Alvo: '+esc(pm.alvo):'')+
      '<br>Os campos reconhecidos foram incorporados ao estudo; a planilha completa pode ser baixada novamente pelo botão <b>Planilha</b>.</div></div>';
  }

  /* Próximo evento — estudo finalizado não tem próximo: ele acabou. */
  if(ne && !_fin && !_studyWorkflowHtml.mostrouEvento){
    var cls=ne.diff<=0?"urgent":(ne.diff<=3?"soon":"normal");
    var lbl=ne.diff===0?"hoje":(ne.diff<0?"atrasada "+Math.abs(ne.diff)+"d":"em "+ne.diff+"d");
    var tipo=ne.ev.type==='apl'?("Aplicação "+ne.ev.idx+"/"+ne.ev.total):("Avaliação"+(ne.ev.tipo?" — "+ne.ev.tipo:""));
    h+='<div class="sd-next '+cls+'">';
    h+='<div class="sd-next-lbl">Próxima atividade</div>';
    h+='<div class="sd-next-evt">'+esc(tipo)+'</div>';
    h+='<div class="sd-next-date">'+fD(ne.ev.date)+' · <strong>'+lbl+'</strong></div>';
    h+='</div>';
  }

  /* Tratamentos */
  h+='<div class="sd-section"><div class="sd-section-title">Tratamentos e protocolo</div>';
  if(study.tratamentos.length===0){
    h+='<div class="sd-empty">Nenhum tratamento cadastrado. Toque em <b>Editar</b> para adicionar.</div>';
  }else{
    /* Bioensaio em concentração (ppm) não tem calda por hectare: a coluna
       "V. Calda" saía inteira com "—". Sem volume nem veículo em nenhum
       tratamento, a coluna não aparece. */
    var _semVol=!study.tratamentos.some(function(t){ return String(t.volume||'').trim()||String(t.veiculo||'').trim(); });
    h+='<div class="trat-table'+(_semVol?' trat-sem-vol':'')+'">';
    h+='<div class="trat-head"><span>#</span><span>Produto</span><span>Dose</span>'+(_semVol?'':'<span>V. Calda</span>')+'</div>';
    study.tratamentos.forEach(function(t){
      h+='<div class="trat-row">';
      h+='<span class="trat-id">'+esc(t.id)+'</span>';
      h+='<span>'+esc(t.produto||(t.testemunha||t.id===study.testemunha?"Testemunha":"—"))+'</span>';
      h+='<span>'+esc(doseTextoDe(study,t.dose)||"—")+'</span>';
      if(!_semVol) h+='<span>'+esc(_volumeCaldaTexto(t.volume)||"—")+(t.veiculo?' <span style="opacity:.65">em '+esc(t.veiculo)+'</span>':'')+'</span>';
      if(t.obs)h+='<span class="trat-obs">'+esc(t.obs)+'</span>';
      h+='</div>';
    });
    h+='</div>';
  }
  h+='</div>';

  /* Planejamento fica explícito e acionável; antes randomização/croqui estavam
     espalhados entre o cabeçalho e a tela de avaliação. */
  if(studyEhBancada(qid)){
    /* Laboratório: pote na bancada, não parcela no mapa. Nada de croqui nem de
       botão de mapa — a pergunta aqui é onde cada pote está AGORA, e ela
       muda a cada rodízio. */
    var _bq=_avCroquiEscJs(qid), _bs=_avCroquiEscJs(sid), _bb=bancadaPotes(study,null);
    h+='<div id="study-stage-planejamento" class="study-stage-anchor" aria-hidden="true"></div>'+
       '<div class="sd-section study-plan-card"><div class="sd-section-title">Planejamento</div><div class="study-plan-grid">'+
       '<div><span>Delineamento</span><b>'+esc(rotuloDelineamento(study.delineamento||study.desenho))+'</b></div><div><span>'+(_ueNome(study,qid,true)==='placas'?'Placas':'Potes')+'</span><b>'+esc(String(_bb.potes.length))+'</b></div><div><span>Na bancada</span><b>'+esc(_bancadaRotuloRotacao(_bb))+'</b></div></div><div class="study-plan-actions">'+
       '<button type="button" onclick="openBancada(\''+_jsArg(_bq)+'\',\''+_jsArg(_bs)+'\')">Ver bancada</button>'+
       (!_fin?'<button type="button" class="secondary" onclick="bancadaNovaRotacao(\''+_jsArg(_bq)+'\',\''+_jsArg(_bs)+'\')">Nova rotação</button>':'')+
       (!_fin?'<button type="button" class="secondary" onclick="openStudyEditV2(\''+_jsArg(_bq)+'\',\''+_jsArg(_bs)+'\')">Editar planejamento</button>':'')+'</div></div>';
  }else{
    h+='<div id="study-stage-planejamento" class="study-stage-anchor" aria-hidden="true"></div>'+
       '<div class="sd-section study-plan-card"><div class="sd-section-title">Planejamento</div><div class="study-plan-grid">'+
       '<div><span>Delineamento</span><b>'+esc(rotuloDelineamento(study.delineamento||study.desenho))+'</b></div><div><span>Parcelas</span><b>'+esc(String(study.tratamentos.length*study.numRepeticoes))+'</b></div><div><span>Ordem de campo</span><b>'+(_studyRandomOk(study)?'Randomizada':(study.randomizado?'A conferir':'Sequencial'))+'</b></div></div><div class="study-plan-actions">'+
       '<button type="button" onclick="openStudyParcelas(\''+_avCroquiEscJs(qid)+'\',\''+_avCroquiEscJs(sid)+'\')">Ver croqui das parcelas</button>'+
       /* O croqui de papel diz a ORDEM; o croqui no mapa diz o LUGAR. Os dois
          botoes ficam lado a lado porque a pergunta e a mesma, em dois passos. */
       (!_fin?'<button type="button" class="secondary" onclick="posicionarCroquiDoEstudo(\''+_avCroquiEscJs(qid)+'\',\''+_avCroquiEscJs(sid)+'\')">'+((study.croqui&&study.croqui.lat!=null)?'Ajustar no mapa':'Posicionar no mapa')+'</button>':'')+
       (!_fin?'<button type="button" class="secondary" onclick="openStudyEditV2(\''+_avCroquiEscJs(qid)+'\',\''+_avCroquiEscJs(sid)+'\')">Editar planejamento</button>':'')+'</div></div>';
  }
  /* O que o DESENHO do ensaio tem a dizer sobre si mesmo. Fica junto do
     planejamento porque é ali que se conserta — depois da primeira aplicação,
     mudar o delineamento não é mais correção, é outro ensaio. */
  try{ h+=protocoloVerificaHtml(study, qid); }catch(e){}

  /* Aplicações realizadas */
  h+='<div id="study-stage-execucao" class="study-stage-anchor" aria-hidden="true"></div>';
  h+='<div class="sd-section"><div class="sd-section-title">Aplicações'+(_fin?'':' <button class="sd-add" onclick="quickAddAplicacao()">+ Registrar</button>')+'</div>';
  /* O estoque tem o que dizer sobre o que ainda vai ser feito, e o lugar disso é
     aqui — junto das aplicações que faltam, não numa tela de estoque que ninguém
     abre antes de sair para o campo. */
  try{
    var _avEst=estudoAvisosEstoque(study, qid);
    if(_avEst.length) h+='<div class="lote-bloco"><div class="jan-t">Estoque para o que falta</div>'+
      '<div class="jan-cob">'+_avEst.map(function(a){ return esc(a.texto); }).join('<br>')+'</div></div>';
  }catch(e){}
  var _prevHtml=_fin?'':fpAplicacoesPrevistas(study);
  if(study.aplicacoes.length===0 && !_prevHtml){
    h+='<div class="sd-empty">Nenhuma aplicação registrada ainda.</div>';
  }else{
    h+='<div class="eventos-list">';
    study.aplicacoes.sort(function(a,b){return (a.data||"").localeCompare(b.data||"")});
    study.aplicacoes.forEach(function(a,i){
      h+='<div class="evento-item">';
      h+='<div class="evento-head"><span class="evento-tipo apl">APL '+(i+1)+'</span><span class="evento-data">'+esc(isoToBR(a.data))+'</span>';
      /* Estudo finalizado é somente leitura: sem menu de corrigir nem excluir (validação 23/12, OBS-K). */
      if(!_fin) h+=fpMenu([{rotulo:'Corrigir aplicação',aria:'Corrigir aplicação APL '+(i+1)+' (pede motivo)',onclick:"corrigirAplicacao('"+_jsArg(a.id)+"')"},
                           {rotulo:'Excluir aplicação',aria:'Excluir aplicação APL '+(i+1),onclick:"removeAplicacao('"+_jsArg(a.id)+"')",perigo:true}],'Ações da APL '+(i+1));
      h+='</div>';
      if(a.bbch){
        h+='<div class="evento-bbch">'+esc(bbchRotulo(studyCrop,a.bbch))+'</div>';
      }
      try{ var _cTx=_aplCondTexto(a.condicoes); if(_cTx) h+='<div class="evento-obs">'+(a.hora?('Início '+esc(a.hora)+' · '):'')+esc(_cTx)+'</div>'; }catch(e){}
      if(a.obs)h+='<div class="evento-obs">'+esc(a.obs)+'</div>';
      if(a.obsConflito&&a.obsConflito.txt)h+='<div class="evento-obs"><b>Outra observação, de outro aparelho:</b> '+esc(a.obsConflito.txt)+' (corrija a aplicação para juntar ou descartar)</div>';
      h+=carimboHtml(a.carimbo,a.data,a.hora,a,study);
      /* O que saiu do lote e o que caiu do céu depois: as duas coisas que uma
         aplicação registrada não sabia dizer sobre si mesma. */
      try{ h+=consumoBlocoHtml(a, study); }catch(e){}
      /* Lote vinculado depois da aplicação: a baixa daquela data nunca saiu e
         nada avisava (DEMO-COMPLETO-01, APL 1: só 16 de 103,5 mL baixados). */
      var _pend=null; try{ if(!_fin){ var _pl=consumoPlanoDaAplicacao(study,a); if(_pl&&(_pl.baixas||[]).length) _pend=_pl.baixas; } }catch(e){}
      if(_pend) h+='<div class="lote-bloco"><div class="jan-cob">Baixa pendente: '+esc(_pend.map(function(b){ return (b.tratamentoId?b.tratamentoId+' · ':'')+(b.nome||'')+' '+String(b.quantidade).replace('.',',')+' '+(b.unidade||''); }).join('; '))+'</div></div>';
      try{ if(((a.consumoAvisos||[]).length || _pend) && !_fin)
             h+='<div class="jan-linha"><button class="jan-btn mini" style="margin-left:0" onclick="consumoConferir(\''+
                _avCroquiEscJs(qid)+'\',\''+_avCroquiEscJs(sid)+'\',\''+_avCroquiEscJs(a.id)+'\')">conferir baixa em lote</button></div>';
      }catch(e){}
      try{ h+=posBlocoHtml(qid, sid, a); }catch(e){}
      h+='</div>';
    });
    h+=_prevHtml+'</div>';
  }
  h+='</div>';

  /* Observações de campo caídas dentro do período deste ensaio. Ficam ENTRE as
     aplicações e as avaliações de propósito: é lendo uma avaliação estranha que a
     pessoa precisa lembrar que alguém viu uma mancha na semana anterior. */
  try{
    var _nts=notasDoEstudo(qid, study);
    if(_nts.length){
      var _abertas=_nts.filter(function(n){ return !n.resolvido; }).length;
      h+='<div class="sd-section"><div class="sd-section-title">Observações de campo no período'+
         (_abertas?(' <span style="font-weight:400;opacity:.8">· '+_abertas+' em aberto</span>'):'')+'</div>';
      h+='<div class="eventos-list">';
      _nts.forEach(function(n){
        h+='<div class="evento-item"><div class="evento-head">'+
           '<span class="evento-tipo '+(n.resolvido?'apl':'eval')+'">'+(n.resolvido?'✓':'!')+'</span>'+
           '<span class="evento-data">'+esc(isoToBR(n.criadoEm)||n.criadoEm||'')+'</span>'+
           '<span style="margin-left:6px;font-weight:700">'+esc(n.titulo||'')+'</span></div>';
        var _meta=[n.categoria,n.severidade].filter(Boolean).join(' · ');
        if(_meta) h+='<div class="evento-subtipo">'+esc(_meta)+'</div>';
        if(n.descricao) h+='<div class="evento-obs">'+esc(n.descricao)+'</div>';
        h+='</div>';
      });
      h+='</div></div>';
    }
  }catch(e){}

  /* Avaliações */
  h+='<div id="study-stage-avaliacoes" class="study-stage-anchor" aria-hidden="true"></div>';
  h+='<div class="sd-section"><div class="sd-section-title">Avaliações'+(_fin?'':' <button class="sd-add" onclick="quickAddAvaliacao()">+ Nova</button>')+'</div>';
  if(study.avaliacoes.length===0){
    h+='<div class="sd-empty">Nenhuma avaliação programada ou registrada.</div>';
  }else{
    h+='<div class="eventos-list">';
    var sortAvs=study.avaliacoes.slice().sort(function(a,b){return (a.data||"").localeCompare(b.data||"")});
    sortAvs.forEach(function(a,i){
      var _foldKey=qid+'|'+sid+'|'+a.id;
      h+='<details class="evento-item" data-av-details="'+esc(_foldKey)+'"'+(_avDetailsOpen[_foldKey]?' open':'')+'><summary>';
      /* Data sozinha não identifica leitura de bancada: 24 e 48 HAT caem no
         mesmo dia. Sai o momento quando declarado, senão a hora da leitura. */
      /* Com mais de uma aplicação, "7 DAT (APL 2)", como a prancha e a planilha. */
      /* Rodada de confirmação (23/12): o DAA sai mesmo sem momento declarado e
         mesmo com hora (antes a hora escondia o DAA), pelo rótulo único do
         painel (avRotuloMomento). Na prévia o selo "Prévia" já diz o que é. */
      var _mrot='', _ehPv=false; try{ _ehPv=_avEhPrevia(study,a); }catch(e){}
      try{ if(!_ehPv && (a.momento || (study.aplicacoes||[]).some(function(x){ return x&&x.data; }))){ var _rt=avRotuloMomento(study,a);
        if(_rt && _rt!==isoToBR(a.data)) _mrot=' · '+esc(_rt); } }catch(e){}
      if(a.hora) _mrot+=' · '+esc(String(a.hora).slice(0,5));
      var _pvRot=''; try{ if(_avDiaAplicacaoSemHora(study,a)) _pvRot='<span class="av-previa-tag av-previa-q" title="Lida no dia da 1ª aplicação, sem hora. Se foi antes de pulverizar, abra e marque o tipo Prévia." style="margin-left:6px;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;border:1px dashed currentColor;color:var(--ag-warn,#b07d18)">prévia?</span>'; else if(_ehPv) _pvRot='<span class="av-previa-tag" title="Leitura antes da 1ª aplicação: base da comparação, sem % de controle nem letras" style="margin-left:6px;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;border:1px solid currentColor;opacity:.8">Prévia</span>';
        /* Marcada Prévia, mas de data depois da 1ª aplicação: a análise já a trata
           como leitura após aplicação, com % de controle e letras. Diz isso. */
        else if(String(a.tipo||'')==='Prévia') _pvRot='<span class="av-previa-tag av-previa-q" title="Marcada como Prévia, mas é de data depois da 1ª aplicação: entra como leitura após aplicação, com % de controle e letras. Confira a data da avaliação ou da aplicação." style="margin-left:6px;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;border:1px dashed currentColor;color:var(--ag-warn,#b07d18)">⚠ não é prévia</span>'; }catch(e){}
      /* feriado/domingo só importa no que ainda vai ser feito */
      var _ferAv=''; try{ if(!AvaliacaoCore.avaliacao(study,a).complete && window.AgendaCore && AgendaCore.diaSemExpediente){ var _fx=AgendaCore.diaSemExpediente(String(a.data||'').slice(0,10)); if(_fx) _ferAv=' <span class="ag-feriado" style="font-size:11px">· '+esc(_fx)+'</span>'; } }catch(e){}
      h+='<div class="evento-head"><span class="evento-tipo eval">AV '+(i+1)+'</span><span class="evento-data">'+esc(isoToBR(a.data))+_mrot+_ferAv+'</span>'+((a.carimbo&&a.carimbo.rubrica)?'<span title="Avaliação assinada" style="margin-left:6px;font-size:12px">'+ic('pencil',12)+'</span>':'');
      /* Estudo finalizado: o mesmo botão abre a avaliação só para leitura. */
      h+='<button type="button" class="fp-abrir" onclick="event.preventDefault();event.stopPropagation();openStudyEditAvaliacao(\''+_jsArg(a.id)+'\')" aria-label="'+(_fin?'Ver':'Abrir')+' avaliação AV '+(i+1)+'">'+(_fin?'Ver':'Abrir')+'</button>';
      if(!_fin) h+=fpMenu([{rotulo:'Excluir avaliação',aria:'Excluir avaliação AV '+(i+1),onclick:"event.preventDefault();event.stopPropagation();removeAvaliacaoV2('"+_jsArg(a.id)+"')",perigo:true}],'Ações da AV '+(i+1));
      h+='</div>';
      /* Fechar a janela da assinatura deixava a avaliação "Concluída" sem que a
         lista dissesse que falta assinar. Agora diz, e assina dali mesmo. */
      var _semAss=!(a.carimbo&&a.carimbo.rubrica) && !estudoFinalizado(study);
      var _assCaida=_semAss && !!(a.carimbo&&a.carimbo.assinaturaCaida);
      var _prog=AvaliacaoCore.avaliacao(study,a);h+='<small>'+(_prog.complete?('Concluída'+(_semAss?' · <span class="av-sem-ass" role="button" tabindex="0" onclick="event.preventDefault();event.stopPropagation();assinarAvaliacao(\''+_jsArg(curV)+'\',\''+_jsArg(study.id)+'\',\''+_jsArg(a.id)+'\')" title="Esta avaliação não foi assinada">'+(_assCaida?'nota corrigida depois da assinatura — assinar de novo':'sem assinatura — assinar')+'</span>':'')):(_prog.started?'Parcial · '+_prog.pending+(_prog.pending===1?' campo pendente':' campos pendentes'):'Pendente'))+_pvRot+'</small></summary>';
      /* Quais são os pendentes e por quê. Só na parcial: na avaliação vazia a
         lista seria a grade inteira. Até 40 linhas; o resto vira contagem. */
      if(_prog.started&&!_prog.complete&&typeof AvaliacaoCore.pendentes==='function'){
        var _pend=AvaliacaoCore.pendentes(study,a), _reps=Math.max(1,parseInt(study.numRepeticoes,10)||1);
        h+='<div class="av-pendentes"><div class="av-pendentes-t">Faltam '+_pend.length+':</div><ul>'+
          _pend.slice(0,40).map(function(x){
            var _rep=(typeof _repDisplay==='function')?_repDisplay(x.rep):String(x.rep);
            return '<li><b>'+esc(x.tratId)+'</b>'+(_reps>1?' · rep. '+esc(_rep):'')+' · '+esc(x.variavel)+' — '+esc(x.motivo)+'</li>';
          }).join('')+(_pend.length>40?'<li>… e mais '+(_pend.length-40)+'</li>':'')+'</ul></div>';
      }
      if(a.tipo)h+='<div class="evento-subtipo">'+esc(a.tipo)+'</div>';
      if(a.bbch){
        h+='<div class="evento-bbch">'+esc(bbchRotulo(studyCrop,a.bbch))+'</div>';
      }
      if(a.obs)h+='<div class="evento-obs">'+esc(a.obs)+'</div>';
      if(a.obsConflito&&a.obsConflito.txt)h+='<div class="evento-obs"><b>Outra observação, de outro aparelho:</b> '+esc(a.obsConflito.txt)+' (abra a avaliação para juntar ou descartar)</div>';
      /* §9 — o que aconteceu entre a aplicação e esta leitura. */
      try{ h+=janelaBlocoHtml(qid, sid, a); }catch(e){}
      h+=avGridHtml(a);
      var _res=avResultHtml(study,a);if(_res)h+='<details><summary>Comparação com a referência</summary>'+_res+'</details>';
      h+=carimboHtml(a.carimbo,a.data,a.hora);
      h+='</details>';
    });
    h+='</div>';
  }
  h+='</div>';
  /* Graus-dia e estresse desde o plantio, com o acumulado até cada avaliação
     (modulos/graus-dia.js). Bancada não tem: ali não há clima de campo. */
  try{ if(typeof grausDiaSecaoHtml==='function') h+=grausDiaSecaoHtml(qid, sid, study); }catch(e){ console.error('[graus-dia]',e); }
  h+='<div id="study-stage-analise" class="study-stage-anchor" aria-hidden="true"></div>';
  /* Bancada: o resultado do bioensaio (Potter ou placa) vem primeiro — é ele que
     responde o ensaio; a AACPD e a comparação de médias vêm depois. */
  if(isQuadraLab(qid)){ try{ h+=bioensaioPainelHtml(qid,sid,study); }catch(e){ console.error('[bioensaio painel]',e); } }
  h+=studyAudpcHtml(study);
  h+=studyChartsHtml(study,qid);
  h+=_bioestatIntegratedHtml(qid,sid,study);
  /* O bloco "Dossiê & entregáveis" saiu daqui. Ele repetia, em botões grandes e
     verdes, quatro ações que já existem mais perto de onde fazem sentido:
     a planilha no cabeçalho do estudo, o croqui no planejamento, os gráficos
     por alvo dentro da própria análise e a trilha logo abaixo. Um atalho que
     duplica o que está a um dedo de distância só rouba atenção do resultado. */
  h+='<div id="study-stage-dossie" class="study-stage-anchor" aria-hidden="true"></div>';
  if(isQuadraLab(qid)){
    try{ if(studyMetodo(study,qid)==='granulado') h+='<div class="sd-section" id="study-arena-dose">'+arenaDoseHtml(study,qid,'estudo')+'</div>'; }catch(e){}
    try{ h+=condicaoInicialHtml(qid,sid,study); }catch(e){}
    try{ h+=arenaGraficosHtml(study,qid); }catch(e){}
  }
  try{ h+=protocoloVivoHtml(qid,sid,study); }catch(e){}
  /* Equipe: responsável e quem faz cada evento (modulos/gestao-trabalho.js). */
  if(typeof gestaoEstudoHtml==='function'){ try{ h+=fpDobra(sid+'|equipe','Equipe','equipe',_fpResumoEquipe(study),gestaoEstudoHtml(qid,sid,study)); }catch(e){ console.error('[equipe]',e); } }
  try{ h+=fpDobra(sid+'|gq','Garantia da qualidade','selo',_fpResumoGq(study),gqSecaoHtml(qid,sid,study)); }catch(e){ console.error('[garantia da qualidade]',e); }
  h+=fpDobra(sid+'|trilha','Trilha de auditoria','relogio',_fpResumoTrilha(study),'<div id="study-audit">'+studyAuditHtml(study)+'</div>');

  /* Finalizar / reabrir — o fecho BPL do estudo */
  h+='<div id="study-stage-finalizar" class="study-stage-anchor" aria-hidden="true"></div>';
  h+='<div class="sd-section" style="margin-top:14px">';
  if(_fin){
    h+='<div class="sd-section-title">Finalização</div>'+
       '<div class="study-finalized-card">'+
       '<b>Estudo finalizado</b><span>'+esc(_finEm)+(_finQuem?(' · '+esc(_finQuem)):'')+'</span>'+
       '<p>'+esc(String(_finN))+' '+_nP(_finN,'resultado de estatística congelado','resultados de estatística congelados')+' — o relatório usa este retrato, não um recálculo.</p>'+
       (_finFuso?('<small>Fuso do carimbo: '+esc(_finFuso)+'</small>'):'')+
       _seloAssinatura(study.finalizacao.assinatura,(window.AssinaturaCore&&study.finalizacao.assinatura)?AssinaturaCore.conteudoFinalizacao(study):null,study.finalizacao.rubrica,'Rubrica de quem finalizou')+
       '</div>'+
       '<button class="btn-sm" style="margin-top:9px" onclick="reabrirEstudo(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Reabrir estudo</button>';
  }else{
    var _closeReview=_studyFinalizationReview(qid,study);
    /* CONFERÊNCIA ANTES DE FINALIZAR. Antes daqui saía a contagem — "3
       avaliação(ões) sem lançamento" — e a pessoa ia procurar quais. O app já
       sabia: sabe a avaliação, sabe a parcela, sabe a aplicação sem horário.
       Agora cada pendência é uma linha que leva ao registro dela.
       As contagens continuam existindo no registro assinado (`revisao.issues`),
       que é o que o dossiê guarda; a tela mostra o que se pode consertar. */
    var _closePend=pendenciasDoEstudo(qid,study);
    h+='<div class="sd-section-title">Finalização</div>'+
       '<div class="study-close-check '+(_closeReview.ok?'ready':'attention')+'"><b>'+(_closeReview.ok?'Pronto para finalizar':'Revise antes de finalizar')+'</b>'+
       (_closeReview.ok?'<span>Aplicações, avaliações e notas estão completas.</span>'
                       :(_closePend.length?('<span class="pend-cab">'+_closePend.length+' pendência'+(_closePend.length===1?'':'s')+' — toque para ir ao registro</span>'+pendListaHtml(qid,sid,_closePend)+
                                            ((_closeReview.avisos||[]).length?('<ul>'+_closeReview.avisos.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>'):''))
                                          :('<ul>'+_closeReview.issues.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>')))+
       (_closeReview.notes.length?'<small>'+_notasFinalizacao(qid,study,_closeReview,true).map(esc).join('<br>')+'</small>':'')+'</div>'+
       '<div style="font-size:11px;color:var(--gp-text-3,#9a8);line-height:1.55;margin:9px 0 8px">Ao finalizar, você assina com a senha e o estudo fica <b>somente para leitura</b>.</div>'+
       (_papelPode('finalizar')
         ? '<button class="btn-sm" onclick="finalizarEstudo(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Finalizar estudo</button>'
         : '<div class="pv-sem-papel">'+esc(_papelExigeTexto('finalizar')||'Finalizar pede outro papel.')+'</div>');
  }
  h+='</div>';

  /* Botão excluir estudo */
  h+=_sdExcluirEstudoHtml(qid,sid);
  h+='</div></div>';

  document.getElementById("sdPnl").innerHTML=h;
  if(typeof fpTopo==="function") fpTopo(document.getElementById("sdOvl"),qid+"|"+sid);
  document.getElementById("sdOvl").classList.add("open");
}

function backToQuadra(){
  if(_origemEstudos){ closeStudyDetail(true); return; }
  document.getElementById("sdOvl").classList.remove("open");
  if(curV)showD(curV);
}

function closeStudyDetail(voltar){
  var origem=_origemEstudos;
  _origemEstudos=null;
  document.getElementById("sdOvl").classList.remove("open");
  curSid=null;
  if(voltar && origem) window.abrirEstudosCampo(origem.tela);
}
