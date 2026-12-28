/* AGRACTA — CADASTRO DO ESTUDO: TRATAMENTOS, LER OS CAMPOS E SALVAR
 *
 * Tirado do app.js na versão 524, sem mudar o corpo de nenhuma função.
 * Aqui moram: incluir um tratamento, renomear o id de um tratamento
 * levando junto tudo que aponta para ele, contar as notas presas a um
 * tratamento e removê-lo, ler os campos do estudo e dos tratamentos, a
 * lista de ensaios do laboratório e a troca do tipo de ensaio, salvar o
 * estudo (saveStudyV2) e fechar o cadastro voltando ao catálogo quando
 * foi aberto de lá.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e uma lista; não
 * lê o aparelho nem a nuvem.
 */
function addTrat(){
  syncStudyInputs();
  var n=workingStudy.tratamentos.length+1;
  workingStudy.tratamentos.push(newTratamento(n));
  renderStudyEditModal();
}

/* Renomear o id de um tratamento é renomear a CHAVE de tudo que aponta para ele.
   As notas de campo moram em notas["T3R2"] — id + repetição. Renumerar os
   tratamentos por posição sem mexer nas notas faz cada tratamento passar a ler a
   nota do vizinho, CALADO: apagar o T2 de um ensaio de 5 fazia o Silwet reportar
   a mortalidade do Sankari, o Assist a do Silwet, e a última nota virar órfã.
   Números plausíveis, produto errado, nenhum aviso.

   `mapa` é {idAtual: idNovo}, e idNovo === null significa "este sumiu, descarte o
   que aponta para ele". O null é obrigatório: sem ele, as notas do tratamento
   apagado continuam com a chave antiga e COLIDEM com as do que assumiu aquele
   número — e quem vence depende da ordem de iteração.

   Chame ANTES de trocar os ids no array; a função lê o id atual.
   A troca fica em study._renum, com a hora: outro aparelho e as fotos guardadas
   com o número antigo a aplicam ao chegar (sync-mescla.js, fotos-store.js).
   `emDaTroca` só vem da mescla: a mesma troca no lado que ainda não a tinha, sem
   hora nova nas notas. */
function _remapTratIds(study, mapa, emDaTroca){
  if(!study || !mapa) return;
  var temMudanca=false;
  for(var k in mapa){ if(mapa[k]!==k){ temMudanca=true; break; } }
  if(!temMudanca) return;
  var _mud={}; Object.keys(mapa).forEach(function(k){ if(mapa[k]!==k) _mud[k]=mapa[k]; });
  var _emR=emDaTroca||_agoraTS(((study._renum||[]).slice(-1)[0]||{}).em);
  study._renum=(Array.isArray(study._renum)?study._renum:[]).concat({em:_emR,mapa:_mud});
  var tem=function(id){ return Object.prototype.hasOwnProperty.call(mapa,id); };
  var novo=function(id){ return tem(id)?mapa[id]:id; };
  /* grades chaveadas por id+"R"+rep — reconstrói num objeto novo (sem colisão) */
  var rechavear=function(obj){
    if(!obj || typeof obj!=='object') return obj;
    var out={};
    Object.keys(obj).forEach(function(k){
      var m=/^(.*)R(\d+)$/.exec(k);
      if(!m){ out[k]=obj[k]; return; }
      var n=novo(m[1]);
      if(n===null) return;                 /* tratamento removido: some junto */
      out[n+'R'+m[2]]=obj[k];
    });
    return out;
  };
  (study.avaliacoes||[]).forEach(function(a){
    if(!a) return;
    /* TROCA DE PARCELA NA MESCLA (26/12). A mescla compara célula com célula pela
       hora, e a nota que mudou de chave levava a hora antiga: a nuvem ainda tinha,
       na mesma chave, a nota do tratamento que saiu, e ela voltava. Toda célula
       que mudou de chave, ou ficou vazia com a troca, recebe a hora da troca
       (`tm`); a hora do lançamento (`ts`) não muda. */
    var leitores=(a.avaliadores&&typeof a.avaliadores==='object')?Object.keys(a.avaliadores).map(function(q){ return a.avaliadores[q]; }).filter(Boolean):[];
    var troca={}, ult=Number(a._ts)||0;
    [a.notas,a.bruto,a.notasMeta].concat(leitores.map(function(x){ return x.notas; }),leitores.map(function(x){ return x.bruto; })).forEach(function(o){
      Object.keys(o||{}).forEach(function(k){
        var m=/^(.*)R(\d+)$/.exec(k), n=m&&novo(m[1]); if(!m || n===m[1]) return;
        [k,n===null?null:n+'R'+m[2]].forEach(function(p){ if(p) Object.keys(o[k]||{}).forEach(function(v){ (troca[p]=troca[p]||{})[v]=1; }); });
      });
    });
    Object.keys(a.notasMeta||{}).forEach(function(k){ Object.keys(a.notasMeta[k]||{}).forEach(function(v){ ult=Math.max(ult,_celTs(a.notasMeta[k][v])); }); });
    leitores.forEach(function(x){ ult=Math.max(ult,Number(x._ts)||0); });
    if(a.notas) a.notas=rechavear(a.notas);
    if(a.bruto) a.bruto=rechavear(a.bruto);
    /* Também por parcela: a meta das notas e as grades de cada avaliador da
       leitura dupla. Sem elas, a próxima consolidação refazia av.notas com as
       chaves antigas e o tratamento que assumiu o número voltava a mostrar as
       notas do que foi apagado (revisão 20/12). */
    if(a.notasMeta) a.notasMeta=rechavear(a.notasMeta);
    if(a.avaliadores && typeof a.avaliadores==='object'){
      Object.keys(a.avaliadores).forEach(function(k){
        var x=a.avaliadores[k]; if(!x) return;
        if(x.notas) x.notas=rechavear(x.notas);
        if(x.bruto) x.bruto=rechavear(x.bruto);
      });
    }
    if(!emDaTroca && Object.keys(troca).length){
      var agora=_agoraTS(ult), alvos=leitores.concat(a.duplaLeitura&&leitores.length?[]:[a]);
      if(!a.notasMeta) a.notasMeta={};
      Object.keys(troca).forEach(function(p){ Object.keys(troca[p]).forEach(function(v){
        var mt=a.notasMeta[p]||(a.notasMeta[p]={});
        mt[v]=Object.assign({},mt[v],{tm:agora});
        alvos.forEach(function(x){ if(!x.notas) x.notas={}; var l=x.notas[p]||(x.notas[p]={}); if(l[v]===undefined) l[v]=''; });
      }); });
      leitores.forEach(function(x){ x._ts=agora; });
      a._ts=agora;
    }
  });
  /* Parcela perdida é marcada pela chave (T3R2): acompanha o tratamento, e a
     de tratamento apagado sai junto. */
  if(Array.isArray(study.parcelasPerdidas)){
    study.parcelasPerdidas=study.parcelasPerdidas.filter(function(p){
      var m=p&&/^(.*)R(\d+)$/.exec(String(p.key||''));
      if(!(m && novo(m[1])===null)) return true;
      /* Saiu com o tratamento: a mescla, que junta as listas, não a traz de volta. */
      if(p.em) study._perdidasFora=(Array.isArray(study._perdidasFora)?study._perdidasFora:[]).concat(p.em);
      return false;
    });
    study.parcelasPerdidas.forEach(function(p){
      var m=p&&/^(.*)R(\d+)$/.exec(String(p.key||'')), k=m&&(novo(m[1])+'R'+m[2]);
      /* A chave nova vence a antiga de outro aparelho pela hora da troca. */
      if(m && k!==p.key){ p.key=k; if(p.em && !emDaTroca) p._ts=_agoraTS(p._ts); }
    });
  }
  if(study.testemunha){
    var t=novo(study.testemunha);
    study.testemunha=(t===null)?'':t;
  }
  if(Array.isArray(study.faixas)){
    /* A faixa guarda o tratamento em `tratId` (estudo-modelo.js); `trat` fica
       para dado antigo. Lendo só `trat`, apagar o T2 deixava cada faixa com o
       tratamento de antes do novo número. */
    study.faixas=study.faixas.filter(function(f){ var k=f&&(f.tratId||f.trat); return !(k && novo(k)===null); });
    study.faixas.forEach(function(f){ if(!f) return; if(f.tratId) f.tratId=novo(f.tratId); if(f.trat) f.trat=novo(f.trat); });
  }
  if(study.randomizacao && Array.isArray(study.randomizacao.ordem)){
    study.randomizacao.ordem=study.randomizacao.ordem.filter(function(p){
      if(!(p && p.tratId && novo(p.tratId)===null)) return true;
      /* O número da parcela que saiu continua na estaca: fica anotado, para a
         parcela nova não o repetir (_rzAjustarAposExecucao). */
      var rz=study.randomizacao;
      rz.maiorCampo=Math.max(rz.maiorCampo||0, parseInt(p.campo,10)||p.tratNum||0);
      rz.maiorParcela=Math.max(rz.maiorParcela||0, parseInt(p.parcela,10)||0);
      return false;
    });
    study.randomizacao.ordem.forEach(function(p){ if(p && p.tratId) p.tratId=novo(p.tratId); });
  }
  /* Contagem inicial e arranjo da bancada também são por parcela. */
  if(study.condicaoInicial){
    study.condicaoInicial.valores=rechavear(study.condicaoInicial.valores);
    study.condicaoInicial.meta=rechavear(study.condicaoInicial.meta);
  }
  if(study.bancada && Array.isArray(study.bancada.rotacoes)){
    study.bancada.rotacoes.forEach(function(r){
      if(!r || !Array.isArray(r.ordem)) return;
      r.ordem=r.ordem.map(function(k){ var m=/^(.*)R(\d+)$/.exec(k), n=m?novo(m[1]):null; return !m?k:(n===null?null:n+'R'+m[2]); }).filter(function(k){ return k!==null; });
    });
    if(!emDaTroca) study.bancada.ts=_agoraTS(study.bancada.ts);
  }
}
/* Quantas notas de campo estão presas a este tratamento (todas as repetições). */
function _notasDoTrat(study, tratId){
  var n=0;
  ((study||{}).avaliacoes||[]).forEach(function(a){
    var notas=(a&&a.notas)||{};
    Object.keys(notas).forEach(function(k){
      var m=/^(.*)R(\d+)$/.exec(k); if(!m || m[1]!==tratId) return;
      var linha=notas[k]||{};
      for(var v in linha){ if(linha[v]!=null && String(linha[v]).trim()!=='') { n++; break; } }
    });
  });
  return n;
}
function removeTrat(idx){
  syncStudyInputs();
  var alvo=workingStudy.tratamentos[idx];
  var removido=alvo && alvo.id;
  /* Apagar tratamento com dado de campo lançado é destrutivo e irreversível —
     não pode acontecer por toque errado num "×" ao lado do nome. */
  var perde=removido?_notasDoTrat(workingStudy, removido):0;
  /* Avaliação assinada com nota deste tratamento: apagar aqui mudaria o
     conteúdo assinado sem motivo registrado (a assinatura deixaria de conferir
     em silêncio). O caminho é reabrir a avaliação, que pede o motivo. */
  if(perde>0){
    var _ass=[];
    (workingStudy.avaliacoes||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||'')); }).forEach(function(a,i){
      if(!(a&&a.carimbo&&a.carimbo.rubrica)) return;
      if(_notasDoTrat({avaliacoes:[a]}, removido)>0) _ass.push('AV '+(i+1)+(a.data?' ('+isoToBR(a.data)+')':''));
    });
    if(_ass.length){
      alert('O tratamento '+removido+' tem notas em '+_nP(_ass.length,'avaliação assinada','avaliações assinadas')+': '+_ass.join(', ')+'.\n\n'+
            'Apagar o tratamento mudaria o que foi assinado. Reabra '+(_ass.length===1?'essa avaliação':'essas avaliações')+' (pede o motivo), apague as notas dele e assine de novo. Nada foi alterado.');
      return;
    }
  }
  if(perde>0){
    var nome=(alvo.produto||removido||'').toString();
    if(!confirm('O tratamento '+removido+(nome&&nome!==removido?(' ('+nome+')'):'')+
                ' tem '+perde+' nota'+(perde===1?'':'s')+' lançada'+(perde===1?'':'s')+'.\n\n'+
                'Apagar o tratamento APAGA essas notas. Não há como desfazer.\n\nApagar mesmo assim?')) return;
  }
  workingStudy.tratamentos.splice(idx,1);
  /* Renumera — e leva junto tudo que aponta para os ids antigos. */
  var mapa={};
  if(removido) mapa[removido]=null;
  workingStudy.tratamentos.forEach(function(t,i){ mapa[t.id]='T'+(i+1); });
  _remapTratIds(workingStudy, mapa);
  workingStudy.tratamentos.forEach(function(t,i){ t.id='T'+(i+1); });
  renderStudyEditModal();
}

function syncStudyInputs(){
  if(!workingStudy)return;
  function el(id){ return document.getElementById(id); }
  function intVal(id,fallback){ var x=el(id), n=x?parseInt(x.value):NaN; return isNaN(n)?fallback:n; }
  var x;
  x=el("seCodigo"); if(x) workingStudy.codigo=x.value.trim();
  x=el("seDescricao"); if(x){ var _dsc=x.value.trim();
    /* Descrição apagada pela pessoa: o objetivo que veio da planilha não volta no lugar. */
    if(!_dsc && workingStudy.descricao && workingStudy.objetivo) workingStudy.objetivo='';
    workingStudy.descricao=_dsc; }
  /* identificação do estudo — o que a prancha imprime no rodapé das figuras */
  x=el("seAlvo");      if(x) workingStudy.alvo=x.value.trim();
  x=el("seAlvoSci");   if(x) workingStudy.alvoSci=x.value.trim();
  x=el("seCultura");   if(x) workingStudy.cultura=x.value.trim();
  x=el("seVariedade"); if(x) workingStudy.variedade=x.value.trim();
  x=el("sePlantio");   if(x) workingStudy.plantio=_plantioISO(x.value);
  x=el("seTipoEstudo"); if(x){ var _tv=String(x.value).split("|"); workingStudy.tipoEstudo=_tv[0]; if(_tv.length>1 && LAB_COMBINAVEIS.indexOf(_tv[1])>=0) workingStudy.labArea=_tv[1]; }
  x=el("seDataInicio"); if(x) workingStudy.dataInicio=x.value;
  workingStudy.numAplicacoes=intVal("seNumAp",workingStudy.numAplicacoes||1);
  workingStudy.intervaloDias=intVal("seIntervalo",workingStudy.intervaloDias||0);
  workingStudy.numRepeticoes=intVal("seReps",workingStudy.numRepeticoes||4);
  /* TAMANHO DA PARCELA. Só grava com os DOIS lados preenchidos: meia medida não
     é medida. Com os dois vazios, apaga — limpar é uma intenção legítima. Com
     um só, não mexe: é digitação pela metade, e apagar o valor que veio da
     planilha do protocolo por causa disso seria perder dado do usuário. */
  (function(){
    if(!workingStudy.protocolo) workingStudy.protocolo={};
    var _c=parseFloat(String((document.getElementById('seParcelaComp')||{}).value||'').replace(',','.'));
    var _l=parseFloat(String((document.getElementById('seParcelaLarg')||{}).value||'').replace(',','.'));
    var _cOk=isFinite(_c)&&_c>0, _lOk=isFinite(_l)&&_l>0;
    if(_cOk&&_lOk){
      var _mai=Math.max(_c,_l), _men=Math.min(_c,_l);
      workingStudy.protocolo.tamanhoParcela=_mai+'x'+_men+' m';
    }else if(!_cOk&&!_lOk){
      delete workingStudy.protocolo.tamanhoParcela;
    }
  })();
  /* Volume morto em mL lido como na calculadora: "1.500" é mil e quinhentos.
     Com _numBR virava 1,5 mL e a memória da aplicação saía com a calda curta. */
  x=el("seVolMorto"); if(x){ var _vm=NaN; try{ if(window.BioCalculoCampo) _vm=BioCalculoCampo.parseStrictNumber(x.value,false); }catch(e){}
    workingStudy.volumeMorto=Math.max(0,(isFinite(_vm)&&_vm!=null)?_vm:_numBR(x.value,0)); }
  x=el("seNumFrascos"); if(x) workingStudy.numFrascos=Math.max(1,Math.round(_numBR(x.value,1))||1);
  x=el("seCapFrasco"); if(x) workingStudy.capacidadeFrasco=Math.max(0,_capFrascoL(x.value,(el("seCapUnid")||{}).value));
  /* A janela só é lida quando o bloco está ABERTO — fechado, os campos não
     existem no DOM e `janelaDaTela()` devolveria vazio, apagando o que já
     estava declarado só porque ninguém abriu a seção. */
  if(typeof _janelaAberta!=='undefined' && _janelaAberta && typeof janelaDaTela==='function'){
    try{ workingStudy.janela=janelaDaTela(); }catch(e){}
  }
  x=el("seLabVol"); if(x) workingStudy.labVolumeMl=Math.max(0,_numBR(x.value,50))||50;
  if(el("seArForma")) workingStudy.arena=arenaLerEditor(el);
  if(el("seBioMetodo")) workingStudy.bioensaio=bioensaioLerEditor(el, workingStudy.bioensaio);
  x=el("seLabFonte"); if(x) workingStudy.labFonteTipo=x.value;
  x=el("seLabFonteValor"); if(x) workingStudy.labFonteValor=x.value.trim();
  x=el("seLabPureza"); if(x) workingStudy.labPureza=x.value.trim();
  x=el("seLabDens"); if(x) workingStudy.labDensidade=x.value.trim();
  x=el("seMetodo"); if(x && APLIC_METODOS[x.value]) workingStudy.metodoAplicacao=x.value;
  x=el("seMetodoPorTrat"); if(x) workingStudy.metodoPorTratamento=!!x.checked;
  x=el("seDesenho"); if(x){ workingStudy.desenho=['faixas','dic','dql','subdividida'].indexOf(x.value)>=0?x.value:'dbc';
    /* o texto do delineamento (ficha, planilha, relatório) acompanha a escolha */
    if(workingStudy.desenho==='dic') workingStudy.delineamento='DIC';
    else if(workingStudy.desenho==='dql') workingStudy.delineamento='DQL';
    else if(workingStudy.desenho==='subdividida') workingStudy.delineamento='Parcelas subdivididas (DBC)';
    else if(/^(dic|dql|parcelas subdivididas.*)$/i.test(String(workingStudy.delineamento||'').trim())) workingStudy.delineamento='DBC';
    /* Esses dois delineamentos SÃO o sorteio: sem ele não existem. */
    if(workingStudy.desenho==='dql'||workingStudy.desenho==='subdividida') workingStudy.randomizado=true; }
  if(typeof _seAnaliseEstatLer==='function') _seAnaliseEstatLer(workingStudy);
  x=el("seSubA"); if(x && workingStudy.desenho==='subdividida'){ var _y=el("seSubB");
    workingStudy.fatoresSub={a:String(x.value||'').trim()||'Parcela principal', b:String((_y&&_y.value)||'').trim()||'Subparcela'}; }
  /* §7-bis. Estudo de bancada que tenha herdado 'faixas' de uma edição antiga é
     corrigido aqui: o campo sumiu da tela, mas o dado errado não some sozinho. */
  /* Só o 'faixas' herdado vira DBC: forçar DBC sempre apagava o DIC que a
     pessoa acabou de escolher na bancada (bastava adicionar um tratamento). */
  if(isQuadraLab(curV)){ if(workingStudy.desenho!=='dic') workingStudy.desenho='dbc'; workingStudy.faixas=[]; }
  _seFaixasLer();
  x=el("seDoseModo"); if(x) workingStudy.doseModo=(x.value==='ppm')?'ppm':'campo';
  /* '' entra: é "não declarada", escolha legítima e não ausência de leitura. */
  x=el("seDoseUnid"); if(x && (x.value==='' || doseUnidades().indexOf(x.value)>=0)) workingStudy.doseUnidade=x.value;
  x=el("seRandomizado"); if(x) workingStudy.randomizado=!!x.checked;
  /* testemunha agora vem dos checkboxes por tratamento (studyTestemunha deriva a referência) */
  x=el("seAvalInicio"); if(x) workingStudy.avalInicio=x.value;
  /* Bancada: o Dia do tratamento É a aplicação. Sem isto a aplicação ficava sem
     data e a ficha mandava avaliar às 24 h de um tratamento nunca registrado. */
  if(x && isQuadraLab(curV) && x.value){ workingStudy.dataInicio=x.value; workingStudy.numAplicacoes=1; }
  /* os campos de horas e de dias não coexistem na tela: só lê o que está lá,
     senão trocar de contagem apagaria o que já estava programado no outro modo */
  x=el("seAvalUnid"); if(x) workingStudy.avalUnidade=(x.value==='horas'?'horas':'dias');
  x=el("seAvalHora0"); if(x) workingStudy.avalHora0=x.value||'';
  x=el("seAvalMom"); if(x) workingStudy.avalMomentos=x.value||'';
  if(el("seAvalInt")) workingStudy.avalIntervalo=intVal("seAvalInt",workingStudy.avalIntervalo||7);
  if(el("seAvalNum")) workingStudy.avalNum=intVal("seAvalNum",workingStudy.avalNum||0);
  syncTratInputs();
  workingStudy.testemunha=studyTestemunha(workingStudy); /* legado s.testemunha reflete os checkboxes (não ressuscita T1) */
}

/* O compositor de mistura do tratamento (componentes, dose e unidade, lote, cadastro
   rápido de item), o catálogo de alvos, a escada de doses, item/dose/lote do tratamento
   e a unidade por tratamento moram em modulos/tratamento-mistura.js. Os estados do
   compositor (_seCompNovoIdx, _seCompItemNovoIdx) continuam declarados aqui. */

/* Antes de redesenhar o cadastro, ler TODOS os campos do estudo, não só os dos
   tratamentos: unidade da dose, "randomizado", avaliações e o resto moram fora
   da lista de tratamentos e se perdiam a cada redesenho (trocar o método,
   "+ Item / adjuvante", escolher item/dose/lote). As quatro etapas ficam no DOM
   (só escondidas), então ler tudo é seguro com o painel aberto. */
/* Lista de ensaios do laboratório. [tipoEstudo, área interna, rótulo]. */
var LAB_TIPO_OPCOES=[
  ['Mortalidade','Entomologia','Mortalidade'],
  ['Moluscicida em arena','Entomologia','Moluscicida em arena'],
  ['Folha destacada','Entomologia','Folha destacada · mortalidade'],
  ['Fungo in vitro','Fitopatologia','Fungo in vitro · crescimento micelial'],
  ['Fungo in vivo','Fitopatologia','Fungo in vivo · severidade'],
  ['Folha destacada','Fitopatologia','Folha destacada · severidade'],
  ['Outro','','Outro']
];
/* Trocar o ensaio muda o método (Abbott × inibição/severidade). Com avaliação
   lançada, não deixa trocar para o outro método: mudaria o que já foi lido. */
function seTrocarTipoLab(v){
  if(!workingStudy) return;
  var p=String(v||'').split('|'), tipo=p[0], area=p[1]||'';
  var antes=estudoLabTipo(curV,workingStudy);
  var depois=TIPO_LAB_AREA[tipo]||(LAB_COMBINAVEIS.indexOf(area)>=0?area:antes);
  if(depois!==antes && (workingStudy.avaliacoes||[]).length){
    alert('Com avaliação lançada, o estudo não troca de método (mortalidade × crescimento/severidade).');
    renderStudyEditModal(); return;
  }
  try{ _seSyncTudo(); }catch(e){}
  workingStudy.tipoEstudo=tipo; if(LAB_COMBINAVEIS.indexOf(depois)>=0) workingStudy.labArea=depois;
  if(depois!==antes) renderStudyEditModal();
}
function _seSyncTudo(){
  /* seParcelaComp só existe no cadastro completo: no de nematologia ele falta, e
     syncStudyInputs leria "parcela vazia" e apagaria a medida. */
  if(workingStudy && document.getElementById('seCodigo') && document.getElementById('seParcelaComp')) syncStudyInputs();
  else syncTratInputs();
}
function syncTratInputs(){
  /* Lê os valores atuais dos inputs para não perder dados ao renderizar */
  var trats=document.querySelectorAll("#seTratList .se-trat");
  trats.forEach(function(el){
    var idx=parseInt(el.getAttribute("data-idx"));
    if(isNaN(idx)||!workingStudy.tratamentos[idx])return;
    var t=workingStudy.tratamentos[idx];
    el.querySelectorAll("input").forEach(function(inp){
      var f=inp.getAttribute("data-f");
      if(f)t[f]=(inp.type==='checkbox')?inp.checked:inp.value;
    });
    _tratAlinharPapel(t);
    /* O método é <select>, não <input>: sem isto ele seria perdido a cada
       redesenho da lista, calado — que é a classe de bug que este arquivo já
       cansou de ver em saveE. Ele mora em t.aplicacao, não solto em t. */
    el.querySelectorAll("select[data-f='metodo']").forEach(function(sel){
      t.aplicacao=t.aplicacao||{};
      t.aplicacao.metodo=sel.value;
    });
    /* Os seletores de item e dose têm handler próprio e NÃO devem virar campo do
       tratamento: t.__item seria lixo persistido, e o sweep de extras o levaria
       para o banco. */
    delete t.__item; delete t.__dose; delete t.__lote;
  });
}

/* As avaliações programadas a partir do protocolo (momentos em horas e dias
   misturados, o instante de cada momento, gerar as avaliações) e o de→para dos
   tratamentos para a trilha moram em modulos/avaliacoes-programadas.js. */

/* CADASTRO ABERTO ENQUANTO O ESTUDO MUDA EM OUTRO APARELHO (26/12). O cadastro
   guarda uma cópia do estudo, e salvar trocava o estudo inteiro por ela: o desvio
   que o colega registrou sumia e a dose que ele corrigiu voltava. Agora entra só o
   que a pessoa mudou desde que abriu; o resto fica como está. Campo mudado pelos
   dois: pergunta, e a trilha registra o valor do colega e o novo.
   Devolve o estudo a gravar, ou null se a pessoa preferiu não salvar. */
function _seJuntarColega(s,jaPerguntou){
  var b=_seBase; if(!b || b.id!==s.id) return s;
  var at=((data[curV]||{}).estudos||[]).find(function(x){ return x&&x.id===s.id; });
  if(!at) return s;
  var cru=JSON.stringify(at); if(cru===b.cru||cru===b.cru2) return s;
  var cl=function(x){ return JSON.parse(JSON.stringify(x)); };
  var meu=cl(s), base=cl(b.s), cur=normalizeStudy(cl(at));
  /* Tratamento removido aqui ou lá: os três com os mesmos números. */
  var fm=_renumFalta(meu,base), fc=_renumFalta(cur,base);
  if(fm){ _renumAplica(base,fm); _renumSemTm(meu,fm[0].em); if(!fc) _renumAplica(cur,fm); }
  else if(fc){ _renumAplica(base,fc); _renumAplica(meu,fc); _renumSemTm(cur,fc[0].em); }
  var ig=function(x,y){ return _tcTexto(x)===_tcTexto(y); }, dois=[], ks={}, k;
  /* Tratamento a tratamento, quando a lista é a mesma (ou só ganhou linhas aqui). */
  var ids=function(x){ return (x.tratamentos||[]).map(function(t){ return t&&t.id; }).join('|'); };
  var nB=(base.tratamentos||[]).length, porTrat=ids({tratamentos:(meu.tratamentos||[]).slice(0,nB)})===ids(base)&&ids(cur)===ids(base);
  if(porTrat) meu.tratamentos=meu.tratamentos.map(function(t,i){
    if(i>=nB) return t;
    var tb=base.tratamentos[i], tc=cur.tratamentos[i];
    if(ig(t,tb)) return tc;
    if(!ig(tc,tb) && !ig(tc,t)) dois.push('tratamento '+t.id);
    return t;
  });
  for(k in base) ks[k]=1; for(k in meu) ks[k]=1; for(k in cur) ks[k]=1;
  var mudei={}, desenhoMeu=false, desenhoDele=false;
  Object.keys(ks).forEach(function(k){
    if(_TC_FORA[k]) return;
    var eu=!ig(meu[k],base[k]), ele=!ig(cur[k],base[k]);
    if(k==='tratamentos' && porTrat){ if(!ig(meu[k],cur[k])) mudei[_tcGrupo(k)]=1; return; }
    if(!eu){ if(k in cur) meu[k]=cur[k]; else delete meu[k]; if(ele&&_TC_DESENHO[k]&&k!=='_renum'&&k!=='testemunha') desenhoDele=true; return; }
    if(ig(meu[k],cur[k])) return;
    mudei[_tcGrupo(k)]=1;
    if(k==='_renum'||k==='testemunha') return;
    if(ele) dois.push(({codigo:'código',descricao:'descrição',tratamentos:'tratamentos',numRepeticoes:'repetições',dataInicio:'data de início',intervaloDias:'intervalo',numAplicacoes:'número de aplicações',randomizacao:'ordem das parcelas',protocolo:'protocolo',desenho:'delineamento'})[k]||'configuração do estudo');
    if(_TC_DESENHO[k]) desenhoMeu=true;
  });
  if(desenhoMeu && desenhoDele && !dois.length) dois.push('desenho do ensaio');
  dois=dois.filter(function(x,i){ return dois.indexOf(x)===i; });
  if(dois.length && !jaPerguntou && !confirm('Este estudo mudou em outro aparelho com o cadastro aberto: '+dois.join(', ')+'.\n\nSalvar fica com o que está nesta tela. O outro valor vai para a trilha.\n\nSalvar?')) return null;
  var t=_tcDe(cur), ts=_agoraTS(Math.max(Number(cur._ts)||0,Number(s._ts)||0)), c=Object.assign({},t.c);
  Object.keys(mudei).forEach(function(g){ c[g]=ts; });
  meu._ts=ts; meu._tc={_:ts,b:t.b,c:c};
  return normalizeStudy(_mergeStudyIgual(meu,cur));
}

/* CONFERÊNCIA DO CADASTRO (escolha 8 do Victor, 27/12). Código repetido não
   salva: o relatório, o ARM e a etiqueta acham o estudo por ele. Os outros três
   só perguntam, porque podem ser de propósito (aplicação em pré-plantio, área
   sem repetição). Estudo já gravado com o problema não pergunta de novo. */
function codigoDeEstudoRepetido(codigo,sid){
  var ch=function(c){ return normStr(c).trim().replace(/\s+/g,' '); }, k=ch(codigo), achado=null;
  if(!k) return null;
  Object.keys(data||{}).forEach(function(qid){
    if(qid==='__config') return;
    (((data[qid]||{}).estudos)||[]).forEach(function(x){ if(!achado && x && x.id!==sid && ch(x.codigo)===k) achado={qid:qid,codigo:x.codigo}; });
  });
  return achado;
}
function _seConferir(s,lab){
  var L=[], iso=/^\d{4}-\d{2}-\d{2}$/, d=function(x){ return iso.test(String(x||''))?x:''; };
  var pl=d(s.plantio), ap=d(s.dataInicio), av=d(s.avalInicio);
  if(!lab && pl && ap && ap<pl) L.push('1ª aplicação ('+isoToBR(ap)+') antes do plantio ('+isoToBR(pl)+').');
  if(ap && av && av<ap) L.push('1ª avaliação ('+isoToBR(av)+') antes da 1ª aplicação ('+isoToBR(ap)+').');
  if((parseInt(s.numRepeticoes,10)||0)===1 && s.desenho!=='faixas') L.push('Só 1 repetição: sem comparação estatística.');
  var ref=studyTestemunha(s);
  var sem=(s.tratamentos||[]).filter(function(t){
    if(!t || ((t.testemunha||t.id===ref) && t.papelControle!=='positivo')) return false;
    return !String(t.dose==null?'':t.dose).trim() && !(typeof tratTemReceita==='function' && tratTemReceita(t));
  }).map(function(t){ return t.id; });
  if(sem.length) L.push('Sem dose: '+sem.join(', ')+'.');
  return L;
}

function saveStudyV2(_pre){
  /* _pre: motivos já digitados no formulário do app (prompt() do navegador não
     aceita digitação pelo controle no celular). Na volta, as confirmações já
     respondidas não se repetem. */
  _pre=(_pre&&typeof _pre==='object')?_pre:null;
  if(_bloqueadoPorFinalizacao(curV,curSid)) return;
  syncStudyInputs();
  var s=workingStudy;

  if(!s.codigo){alert("O código do estudo é obrigatório.");return;}
  var _gravado=((data[curV]||{}).estudos||[]).find(function(x){ return x&&x.id===s.id; })||null;
  var _rep=(_gravado && normStr(_gravado.codigo).trim()===normStr(s.codigo).trim())?null:codigoDeEstudoRepetido(s.codigo,s.id);
  if(_rep){
    alert('O código "'+s.codigo+'" já é de outro estudo, na quadra '+quadraNome(_rep.qid)+'. Use outro código. Nada foi salvo.');
    studyEditStep=1; renderStudyEditModal();
    setTimeout(function(){ var c=document.getElementById('seCodigo'); if(c&&c.focus) c.focus(); },50);
    return;
  }
  if(!_pre){
    var _lab8=isQuadraLab(curV), _ja=_gravado?_seConferir(_gravado,_lab8):[];
    var _conf=_seConferir(s,_lab8).filter(function(x){ return _ja.indexOf(x)<0; });
    if(_conf.length && !confirm('Confira antes de salvar:\n\n• '+_conf.join('\n• ')+'\n\nSalvar assim mesmo?')) return;
  }
  /* Ligar ou desligar a randomização pelo editor depois de aplicação ou leitura
     registrada: o interruptor da ficha recusa (sorteio-acoes.js), mas o editor
     aceitava em silêncio, sem motivo e sem trilha, e a ordem do campo sumia. */
  try{
    var _old0=((data[curV]||{}).estudos||[]).find(function(x){ return x&&x.id===s.id; });
    if(_old0 && !!_old0.randomizado!==!!s.randomizado && typeof _rzExecucaoRegistrada==='function' && _rzExecucaoRegistrada(_old0)){
      s.randomizado=!!_old0.randomizado;
      var _cb=el("seRandomizado"); if(_cb) _cb.checked=s.randomizado;
      alert('A ordem das parcelas já está no campo: há aplicação ou leitura registrada neste estudo.\n\nA randomização fica como estava. Se o campo foi instalado em outra ordem, registre um desvio.');
    }
  }catch(e){}
  /* Laboratório: a área interna (o método) fica gravada no estudo. */
  try{ if(isQuadraLab(curV)) s.labArea=estudoLabTipo(curV,s); }catch(e){}

  /* Menos repetições com dado lançado nas que saem: as notas ficavam guardadas
     mas fora de toda conta, sem aviso. Assinadas, não pode; senão, pergunta. */
  var _nRep=parseInt(s.numRepeticoes,10)||0, _forasRep=0, _forasAss=[];
  if(_nRep>0) (s.avaliacoes||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||'')); }).forEach(function(a,i){
    var nAv=0;
    Object.keys((a&&a.notas)||{}).forEach(function(k){
      var m=/R(\d+)$/.exec(k); if(!m || parseInt(m[1],10)<=_nRep) return;
      var linha=a.notas[k]||{}; for(var v in linha){ if(linha[v]!=null && String(linha[v]).trim()!==''){ nAv++; break; } }
    });
    _forasRep+=nAv;
    if(nAv && a.carimbo && a.carimbo.rubrica) _forasAss.push('AV '+(i+1)+(a.data?' ('+isoToBR(a.data)+')':''));
  });
  if(_forasAss.length){
    alert('Com '+_nRep+' '+_nP(_nRep,'repetição','repetições')+', saem da conta notas de '+_nP(_forasAss.length,'avaliação assinada','avaliações assinadas')+': '+_forasAss.join(', ')+'.\n\n'+
          'Para reduzir, reabra '+(_forasAss.length===1?'essa avaliação':'essas avaliações')+' (pede o motivo) e apague as notas '+'acima da repetição '+_nRep+'. Nada foi salvo.');
    return;
  }
  if(_forasRep && !_pre && !confirm('Com '+_nRep+' '+_nP(_nRep,'repetição','repetições')+', '+_forasRep+' '+_nP(_forasRep,'parcela lançada fica','parcelas lançadas ficam')+' fora de todas as contas.\n\nSalvar assim mesmo?')) return;

  /* Capacidade acima do que cabe no equipamento do método: quase sempre a unidade
     trocada. Pergunta antes de gravar; a Calc só avisava depois. */
  var _capLim=_capFrascoLimiteL(s, curV), _capOld=null;
  try{ _capOld=((data[curV].estudos||[]).find(function(x){ return x.id===s.id; })||{}).capacidadeFrasco; }catch(e){}
  if(s.capacidadeFrasco>_capLim && _numBR(_capOld,0)!==s.capacidadeFrasco && !_pre &&
     !confirm('Capacidade do frasco: '+String(s.capacidadeFrasco).replace('.',',')+' L.\n\n'+
              'Para este método o esperado é até '+_capLim+' L. Se quis dizer '+
              String(Math.round(s.capacidadeFrasco*1000)/1000).replace('.',',')+' mL, troque a unidade para mL.\n\n'+
              'Salvar assim mesmo?')){
    studyEditStep=4; renderStudyEditModal();
    setTimeout(function(){ var c=document.getElementById('seCapFrasco'); if(c&&c.focus) c.focus(); },50);
    return;
  }

  /* A receita manda; o texto é derivado dela. A tela já impede editar a dose de um
     tratamento com receita, mas isso só vale daqui para a frente: um estudo em que
     alguém digitou "2 L/ha" enquanto a receita dizia 1 guarda a divergência para
     sempre — o cálculo usa a receita e a tabela, o relatório e a exportação mostram
     o texto velho. É o mesmo caso da §7-bis: o campo sumiu da tela, mas o dado
     errado não some sozinho. Ressincronizar ao salvar cura os que já divergiram, e
     nos que estão certos não muda um caractere. */
  var _dessinc=[];
  (s.tratamentos||[]).forEach(function(t){
    if(!t || !(typeof tratTemReceita==='function' && tratTemReceita(t))) return;
    var pAntes=t.produto, dAntes=t.dose;
    try{ _tratSincronizaTexto(t); }catch(e){ return; }
    if(pAntes!==t.produto || dAntes!==t.dose)
      _dessinc.push((t.id||'?')+': "'+(dAntes||'')+'" → "'+(t.dose||'')+'"');
  });

  s=_seJuntarColega(s,!!_pre); if(!s) return;

  gerarAvaliacoesAuto(s);
  if(s.randomizado) ensureStudyRandomizacao(s,true);
  else s.randomizacao=null;

  var q=data[curV];
  if(!q.estudos)q.estudos=[];
  var idx=q.estudos.findIndex(function(x){return x.id===s.id});

  var action = '';
  var details = '';
  if(idx>=0) {
    action = 'Alteração do Estudo';
    var old = q.estudos[idx];
    var changes = [];
    if(old.codigo !== s.codigo) changes.push('Código: "' + old.codigo + '" -> "' + s.codigo + '"');
    if(old.descricao !== s.descricao) changes.push('Descrição alterada');
    if((old.tipoEstudo||'') !== s.tipoEstudo) changes.push('Tipo de estudo: "' + (old.tipoEstudo||'—') + '" -> "' + (s.tipoEstudo||'—') + '"');
    if((old.cultura||'') !== s.cultura) changes.push('Cultura do estudo: "' + (old.cultura||'herdada da quadra') + '" -> "' + (s.cultura||'herdada da quadra') + '"');
    if((old.variedade||'') !== s.variedade) changes.push('Variedade do estudo: "' + (old.variedade||'herdada da quadra') + '" -> "' + (s.variedade||'herdada da quadra') + '"');
    if((old.plantio||'') !== s.plantio) changes.push('Plantio do estudo: "' + (old.plantio||'herdado da quadra') + '" -> "' + (s.plantio||'herdado da quadra') + '"');
    if(old.dataInicio !== s.dataInicio) changes.push('Início: ' + (isoToBR(old.dataInicio)||old.dataInicio||'—') + ' → ' + (isoToBR(s.dataInicio)||s.dataInicio||'—'));
    if(old.numAplicacoes !== s.numAplicacoes) changes.push('Nº Apls: ' + old.numAplicacoes + ' -> ' + s.numAplicacoes);
    if(old.intervaloDias !== s.intervaloDias) changes.push('Intervalo: ' + old.intervaloDias + ' -> ' + s.intervaloDias);
    if(old.numRepeticoes !== s.numRepeticoes) changes.push('Repetições: ' + old.numRepeticoes + ' -> ' + s.numRepeticoes);
    if(!!old.randomizado !== !!s.randomizado) changes.push('Randomizado: ' + (old.randomizado?'sim':'não') + ' -> ' + (s.randomizado?'sim':'não'));
    if(_numBR(old.volumeMorto,0) !== s.volumeMorto) changes.push('Volume morto (mL): ' + _numBR(old.volumeMorto,0) + ' -> ' + s.volumeMorto);
    if(_numBR(old.numFrascos,1) !== s.numFrascos) changes.push('Frascos/preparo: ' + _numBR(old.numFrascos,1) + ' -> ' + s.numFrascos);
    if(_numBR(old.capacidadeFrasco,0) !== s.capacidadeFrasco) changes.push('Capacidade do frasco (L): ' + _numBR(old.capacidadeFrasco,0) + ' -> ' + s.capacidadeFrasco);
    /* preparo no laboratório entra na mesma trilha de auditoria BPL */
    if(_numBR(old.labVolumeMl,50) !== s.labVolumeMl) changes.push((s.tipoEstudo==='Fungo in vitro'?'Volume de meio (mL): ':'Volume do pote (mL): ') + _numBR(old.labVolumeMl,50) + ' -> ' + s.labVolumeMl);
    if(JSON.stringify(old.arena||{}) !== JSON.stringify(s.arena||{})) changes.push('Unidade experimental (arena): ' + (arenaResumoTexto(old)||'—') + ' -> ' + (arenaResumoTexto(s)||'—'));
    if(JSON.stringify(old.bioensaio||{}) !== JSON.stringify(s.bioensaio||{})){
      var _bioAntes='—', _bioDepois='—';
      try{ _bioAntes=bioensaioResumoTexto(old,curV)||'—'; _bioDepois=bioensaioResumoTexto(s,curV)||'—'; }catch(e){}
      changes.push('Protocolo do bioensaio: ' + _bioAntes + ' -> ' + _bioDepois);
    }
    if((old.labFonteTipo||'gL') !== s.labFonteTipo) changes.push('Fonte do produto (lab): "' + (old.labFonteTipo||'gL') + '" -> "' + s.labFonteTipo + '"');
    if(String(old.labFonteValor||'') !== String(s.labFonteValor||'')) changes.push('Valor da fonte (lab): "' + (old.labFonteValor||'—') + '" -> "' + (s.labFonteValor||'—') + '"');
    if(String(old.labPureza||'') !== String(s.labPureza||'')) changes.push('Pureza (lab): "' + (old.labPureza||'—') + '" -> "' + (s.labPureza||'—') + '"');
    if(String(old.labDensidade||'') !== String(s.labDensidade||'')) changes.push('Densidade (lab): "' + (old.labDensidade||'—') + '" -> "' + (s.labDensidade||'—') + '"');
    if((old.doseModo||'campo') !== s.doseModo) changes.push('Definição da dose: "' + (old.doseModo||'campo') + '" -> "' + s.doseModo + '"');
    /* "(não declarada)" precisa aparecer com todas as letras na auditoria: a
       passagem de não-declarada para g/ha é justamente a decisão que se quer
       poder reler depois, e um par de aspas vazias não conta essa história. */
    var _duAntes=(old.doseUnidade||'(não declarada)'), _duDepois=(s.doseUnidade||'(não declarada)');
    if(_duAntes !== _duDepois) changes.push('Unidade da dose: "' + _duAntes + '" -> "' + _duDepois + '"');
    var _tdif=[];
    if(JSON.stringify(old.tratamentos) !== JSON.stringify(s.tratamentos)){
      _tdif=_tratDiferencas(old.tratamentos, s.tratamentos);
      changes.push(_tdif.length ? ('Tratamentos: '+_tdif.join('; ')) : 'Tratamentos/Protocolo modificados (detalhes internos)');
    }
    /* Desenho, método, análise, parcela, calda e janela também mudam o ensaio:
       não entravam na trilha nem pediam motivo com o estudo em andamento
       (testes de estatística 26/12, item 10). */
    /* Vazio, {} e objeto só com campos vazios são a mesma coisa: o editor
       completa o registro e isso não é mudança. */
    var _tx=function(v){
      if(v!=null&&typeof v==='object'){ var o={}; Object.keys(v).sort().forEach(function(k){ var x=v[k]; if(x!=null&&x!==''&&!(typeof x==='object'&&!Object.keys(x).length)) o[k]=x; }); v=Object.keys(o).length?JSON.stringify(o):''; }
      return (v==null||v==='')?'—':String(v).replace(',','.');
    };
    var _cmp=function(rot,a,b){ if(_tx(a)!==_tx(b)) changes.push(rot+': '+_tx(a)+' -> '+_tx(b)); return _tx(a)!==_tx(b); };
    var _ep0=old.estatisticaPlanejada||{}, _ep1=s.estatisticaPlanejada||{}, _p0=old.protocolo||{}, _p1=s.protocolo||{};
    var _anal=[
      _cmp('Delineamento',old.desenho||'dbc',s.desenho||'dbc'),
      /* Método vazio antes é o padrão que o editor preenche, não mudança. */
      (old.metodoAplicacao?_cmp('Método de aplicação',old.metodoAplicacao,s.metodoAplicacao):false),
      _cmp('Método por tratamento',!!old.metodoPorTratamento,!!s.metodoPorTratamento),
      _cmp('Teste de médias',_ep0.posteste,_ep1.posteste),
      _cmp('Covariável',_ep0.covariavel,_ep1.covariavel),
      _cmp('Fatores da subdividida',old.fatoresSub,s.fatoresSub),
      _cmp('Tamanho da parcela',_p0.tamanhoParcela,_p1.tamanhoParcela),
      _cmp('Volume de calda (L/ha)',_p0.volumeCalda,_p1.volumeCalda),
      _cmp('Janela de aplicação',old.janela,s.janela)
    ].some(Boolean);
    details = changes.length ? changes.join(', ') : 'Nenhuma alteração nos campos principais';
    /* Estudo já em execução: mudar tratamento, dose, repetições ou calendário
       depois da 1ª aplicação muda o que o campo recebeu. Não se proíbe (pode ser
       correção de digitação), mas se pergunta e se pede o motivo para a trilha. */
    var _execAntes=(old.aplicacoes||[]).length;
    var _estrut=_tdif.length || old.numRepeticoes!==s.numRepeticoes || old.numAplicacoes!==s.numAplicacoes ||
                old.intervaloDias!==s.intervaloDias || old.dataInicio!==s.dataInicio || _duAntes!==_duDepois || _anal;
    /* Avaliação lançada também conta como estudo em andamento para a análise. */
    var _avLanc=(old.avaliacoes||[]).some(function(a){ var n=a&&a.notas||{}; return Object.keys(n).some(function(k){ var r=n[k]||{}; return Object.keys(r).some(function(v){ return r[v]!=null&&String(r[v])!==''; }); }); });
    if(!_execAntes && _avLanc && _anal) _execAntes=-1;
    var _motExec='';
    /* Com o campo instalado, incluir ou tirar tratamento ou repetição refaz o
       desenho do croqui: a pessoa sabe antes de confirmar. */
    var _mudaCroqui=false;
    try{ _mudaCroqui=_rzExecucaoRegistrada(old) && croquiMudaDeLugar(old,s); }catch(e){}
    var _avisoCroqui='O desenho do croqui muda: parcelas já instaladas passam a aparecer em outro lugar. No campo, vale a estaca.';
    if(_execAntes && _estrut && !(window.ProtocoloVivoCore && window.ProtocoloVivoCore.info(s).aprovado)){
      _motExec=String((_pre&&_pre.exec)||'').trim();
      if(!_motExec){
        _formulario({titulo:'Estudo em execução', ok:'Salvar',
          sub:(_execAntes>0?(_execAntes+' '+_nP(_execAntes,'aplicação registrada','aplicações registradas')+'. '+(_mudaCroqui?_avisoCroqui:'O que já foi aplicado não muda.')):('Há notas lançadas.'+(_mudaCroqui?' '+_avisoCroqui:'')))+' Se foi o campo que saiu diferente do planejado, cancele e use "Registrar desvio".',
          texto:'Mudanças:\n• '+changes.slice(0,8).join('\n• ')+(changes.length>8?'\n• …':''),
          campos:[{id:'m', rotulo:'Motivo da alteração', tipo:'textarea', obrigatorio:true}]},
          function(v){ var p=Object.assign({},_pre||{},{exec:v.m}); setTimeout(function(){ saveStudyV2(p); },0); return ''; });
        return;
      }
    }
    /* §6 — protocolo APROVADO não se edita em silêncio. Mudou campo do protocolo:
       vira emenda, com motivo, e o protocolo ganha nova versão. Sem motivo o
       estudo não é salvo — o editor continua aberto com o que foi digitado. */
    var _PV=window.ProtocoloVivoCore;
    if(_PV && _PV.info(s).aprovado){
      var _dif=_PV.diferencas(_PV.retrato(old), _PV.retrato(s));
      if(_dif.length){
        /* Sem papel para emendar, nada é salvo: o editor continua aberto. */
        if(!_papelPermite('emendar')) return;
        var _vAt=_PV.info(s).versao;
        var _mot=String((_pre&&_pre.emenda)||'').trim();
        if(!_mot){
          _formulario({titulo:'Emenda '+((s.emendas||[]).length+1)+' ao protocolo', ok:'Registrar emenda',
            sub:'Protocolo aprovado (versão '+_vAt+'): passa à versão '+(_vAt+1)+'. Se mudou só a execução, cancele e use "Registrar desvio".'+(_mudaCroqui?(' '+_avisoCroqui):''),
            texto:'Mudanças:\n• '+_dif.slice(0,10).map(_PV.textoDiferenca).join('\n• ')+(_dif.length>10?('\n• … e mais '+(_dif.length-10)):''),
            campos:[{id:'m', rotulo:'Motivo da emenda', tipo:'textarea', obrigatorio:true}]},
            function(v){ var p=Object.assign({},_pre||{},{emenda:v.m}); setTimeout(function(){ saveStudyV2(p); },0); return ''; });
          return;
        }
        var _em=_PV.emendar(old, s, _mot, {em:new Date().toISOString(),
          por:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'', nome:_nomeParaAssinatura()});
        if(_em) logStudyAuditInObject(s,'Emenda ao protocolo',
          'Emenda '+_em.n+' — versão '+_em.versaoDe+' → '+_em.versaoPara+': '+_em.mudancas.map(_PV.textoDiferenca).join(' · '),
          {motivo:_mot, emenda:_em.n});
      }
    }
  } else {
    action = 'Criação do Estudo';
    details = 'Código: "' + s.codigo + '", ' + s.tratamentos.length + ' tratamentos, ' + s.numRepeticoes + ' repetições.';
  }
  if(typeof _mudaCroqui!=='undefined' && _mudaCroqui){
    s.croquiMudouEm=todayISO();
    details+=', desenho do croqui mudou de lugar com o campo já instalado';
  }
  logStudyAuditInObject(s, action, details, (typeof _motExec!=='undefined'&&_motExec)?{motivo:_motExec}:undefined);
  /* Correção de dado gravado nunca é silenciosa: quem ler a trilha precisa saber
     que a dose exibida mudou, e para qual valor. */
  if(_dessinc.length)
    logStudyAuditInObject(s, 'Dose ressincronizada com a receita',
      'A dose escrita divergia da receita estruturada e foi refeita a partir dela — '+
      _dessinc.join(' · '), {origem:'derivada', tratamentos:_dessinc.length});
  s._ts=_agoraTS(s._ts); /* carimbo: no merge, a edição mais nova vence */

  /* Configuração do drone vinda do planejamento no mapa: só vira do estudo
     quando ele é salvo, e nunca viaja no próprio estudo. */
  var _plDr=s._planoDrone; delete s._planoDrone;
  if(_plDr && typeof calcDroneConfigGravar==='function') calcDroneConfigGravar(curV,s.id,_plDr);

  if(idx>=0)q.estudos[idx]=s;
  else q.estudos.push(s);

  save();
  _stxToast('✓ Estudo salvo!'+((typeof _mudaCroqui!=='undefined'&&_mudaCroqui)?' O desenho do croqui mudou de lugar.':''));
  /* Criado a partir do catálogo: a ficha nova volta para o catálogo ("‹ Estudos"). */
  var _orNovo=window._origemNovoEstudo; window._origemNovoEstudo=null;
  closeStudyEditV2();
  openStudyDetail(curV,s.id,_orNovo||undefined);
}

function closeStudyEditV2(){
  document.getElementById("seOvl").classList.remove("open");
  /* Cancelar um estudo novo aberto pelo catálogo devolve ao catálogo, com a busca e os filtros de antes. */
  var _orNovo=window._origemNovoEstudo; window._origemNovoEstudo=null;
  if(_orNovo && typeof window.abrirEstudosCampo==='function') window.abrirEstudosCampo(_orNovo);
  _seCompNovoIdx=null; _seCompItemNovoIdx=null;
  workingStudy=null; _seBase=null;
}
