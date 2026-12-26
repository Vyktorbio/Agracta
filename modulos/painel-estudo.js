/* AGRACTA — JORNADA DO PAINEL DO ESTUDO E PENDÊNCIAS
 *
 * Tirado do app.js na versão 508, sem mudar o corpo de nenhuma função.
 * Aqui moram: a resposta única para "o croqui está pronto?", o status
 * curto do protocolo, as etapas da jornada do estudo e o salto entre elas,
 * o rótulo do momento de uma avaliação, as pendências concretas do estudo
 * (o que falta e onde mora), o caminho de volta para cada tela e a lista
 * pintada das pendências.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho nem a nuvem.
 */
/* ============ RENDER DO PAINEL DE ESTUDO (tela cheia) ============ */

/* UMA resposta para "o croqui está pronto?", usada pela etapa Planejamento e
   pelo cartão "Ordem de campo". Antes eram duas contas paralelas: o cartão olhava
   só a marca `randomizado` e a etapa exigia a ordem guardada — então o mesmo
   painel dizia "Randomizada" e "Conferir croqui" sobre o mesmo estudo.

   Marcar "randomizado" JÁ É a resposta, não uma intenção a confirmar depois. A
   ordem é DERIVADA — semente fixa a partir do id + chave do protocolo, ou o
   modelo de planilha — e não sorteada na hora: derivar de novo devolve sempre o
   mesmo croqui. Pedir "Conferir croqui" era pedir que o usuário confirmasse algo
   que a máquina já sabia.

   Deriva sozinho só quando não há nada a perder: estudo sem NENHUMA nota
   lançada. Havendo nota, a posição das parcelas no campo é fato consumado — uma
   ordem defasada (mudou tratamento ou repetição depois de começar) vira conflito
   de verdade e continua pedindo confirmação humana, em vez de reescrever o
   croqui debaixo de dados já colhidos. */
function _studyRandomOk(study){
  if(!study) return false;
  var tr=study.tratamentos||[], reps=Math.max(0,parseInt(study.numRepeticoes)||0);
  var n=tr.length*reps;
  var pronto=function(){
    var rz=study.randomizacao;
    return !!(study.randomizado&&rz&&Array.isArray(rz.ordem)&&rz.ordem.length===n&&n>0);
  };
  if(pronto()) return true;
  if(!study.randomizado||tr.length<2||reps<1) return false;
  if((study.avaliacoes||[]).some(_avTemNota)) return false;   /* já tem nota: não se reescreve */
  try{ ensureStudyRandomizacao(study); }catch(e){ return false; }
  return pronto();
}

/* "Conferido" dizia que estava tudo certo enquanto a revisão, logo abaixo, dizia
   "Protocolo não foi aprovado no app". Completo é uma coisa; aprovado é outra. */
function _protocoloStatusCurto(study){
  var pv=null; try{ pv=window.ProtocoloVivoCore?ProtocoloVivoCore.info(study):null; }catch(e){}
  return (pv&&pv.aprovado)?('Aprovado · v'+pv.versao+((typeof _pvDiverge==='function'&&_pvDiverge(study).length)?' · estudo diferente':'')):'Completo · não aprovado';
}
/* O painel do estudo é uma jornada, não uma pilha de cartões. Estes estados são
   derivados do próprio registro e nunca criam uma segunda fonte de verdade. */
function _studyWorkflow(qid,study){
  study=normalizeStudy(study);
  var tr=study.tratamentos||[], test='';try{test=studyTestemunha(study);}catch(e){}
  var faltas=[];
  if(!String(study.codigo||study.nome||'').trim())faltas.push('código');
  if(tr.length<2)faltas.push('2+ tratamentos');
  /* Testemunha sem aplicação não tem produto: cobrar produto dela deixava o
     protocolo em "Falta produto" para sempre. O padrão (controle positivo)
     continua precisando do produto. */
  if(tr.some(function(t){return !(t.id===test||(t.testemunha&&t.papelControle!=='positivo'))&&!String(t.produto||'').trim();}))faltas.push('produto');
  if(tr.some(function(t){return t.id!==test&&!t.testemunha&&!String(t.dose||'').trim();}))faltas.push('dose');
  /* Protocolo "Completo" com avaliação sem nenhuma variável, enquanto a
     finalização acusava "Avaliação sem grade definida" (rodada 22/12, R2). */
  var _avSemVar=null;
  try{ if(window.AvaliacaoCore){ _avSemVar=(study.avaliacoes||[]).slice().sort(function(a,b){ return String(a&&a.data||'').localeCompare(String(b&&b.data||'')); }).filter(function(a){ return a&&!((AvaliacaoCore.esquema(study,a)||{}).variaveis||[]).length; })[0]||null; if(_avSemVar) faltas.push('variável de avaliação'); } }catch(e){}
  var protocolo={id:'protocolo',label:'Protocolo',anchor:'study-stage-protocolo',state:faltas.length?'attention':'complete',detail:faltas.length?('Falta '+faltas.join(', ')):_protocoloStatusCurto(study)};
  if(faltas.length===1&&_avSemVar&&_avSemVar.id) protocolo.semVariavel=_avSemVar.id;
  var reps=Math.max(0,parseInt(study.numRepeticoes)||0), nparcelas=tr.length*reps;
  var randomOk=_studyRandomOk(study);
  /* Laboratório não tem croqui: tem bancada, e a posição dos potes é rodízio,
     não um plano a conferir antes de instalar. Com tratamentos e repetições
     definidos, o planejamento está feito. */
  var _lab=(typeof studyEhBancada==='function')&&studyEhBancada(qid);
  var planejamento=_lab?{id:'planejamento',label:'Planejamento',anchor:'study-stage-planejamento',state:(reps<2||tr.length<2)?'pending':'complete',detail:(reps<2?'Definir repetições':(tr.length<2?'Definir tratamentos':('Bancada · '+nparcelas+' '+_ueNome(study,qid,true))))}:{id:'planejamento',label:'Planejamento',anchor:'study-stage-planejamento',state:(reps<2||tr.length<2)?'pending':(randomOk||study.desenho==='faixas'?'complete':'ready'),detail:(reps<2?'Definir repetições':(randomOk?'Croqui randomizado':'Conferir croqui'))};
  var nap=Math.max(1,parseInt(study.numAplicacoes)||1), feitas=(study.aplicacoes||[]).length;
  var execucao={id:'execucao',label:'Aplicação',anchor:'study-stage-execucao',state:feitas>=nap?'complete':(feitas?'active':(study.dataInicio?'ready':'pending')),detail:feitas+' de '+nap+' registrada'+(nap===1?'':'s')};
  var avs=study.avaliacoes||[], progresso=AvaliacaoCore.estudo(study), avFeitas=progresso.concluidas;
  var avaliacoes={id:'avaliacoes',label:'Avaliações',anchor:'study-stage-avaliacoes',state:!avs.length?'pending':(progresso.complete?'complete':(progresso.started?'active':'ready')),detail:avFeitas+' de '+avs.length+' concluídas'+(progresso.parciais?' · '+progresso.parciais+' '+_nP(progresso.parciais,'parcial','parciais'):'')};
  var jobs=(typeof _bioestatJobs==='function')?_bioestatJobs(qid,study):[], c=_bioAutoCache[qid+'|'+study.id];
  /* Resultado de outra assinatura (dados mudaram depois do cálculo) não conta
     como pronto; e o que acabou de chegar conta, sem depender de reabrir. */
  try{ if(c&&c.sig!==_bioestatSignature(study)) c=null; }catch(e){}
  var rr=c&&c.results||{};
  var jobsF=(typeof _bioestatJobsForense==='function')?_bioestatJobsForense(qid,study,jobs):[];
  var anaDone=jobs.length>0&&jobs.every(function(j){return !!rr[j.jobKey];}), forDone=jobsF.length>0&&jobsF.every(function(j){return !!rr[j.jobKey];});
  var _semVar=function(r){ return typeof _bioestatSemVariacao==='function'&&_bioestatSemVariacao(r); };
  var anaErr=jobs.some(function(j){return rr[j.jobKey]&&rr[j.jobKey].ok===false&&!_semVar(rr[j.jobKey]);}), forErr=jobsF.some(function(j){return rr[j.jobKey]&&rr[j.jobKey].ok===false;});
  var analise={id:'analise',label:'Análise',anchor:'study-stage-analise',state:!progresso.started?'pending':(anaErr?'attention':(anaDone?'complete':(c&&c.status==='loading'?'active':'ready'))),detail:!progresso.started?'Aguardando dados':(anaErr?'Revisar falha de cálculo':(anaDone?'Resultados disponíveis':(c&&c.status==='loading'?'Calculando':'Pronta para calcular')))};
  /* Finalizado, a estatística que vale é a congelada na assinatura: dizer
     "Calculando" ou "Pronta para calcular" sugeria um número ainda por vir. */
  if(estudoFinalizado(study)&&study.estatisticaFinal){
    var _nFin=(study.estatisticaFinal.itens||[]).length;
    analise.state='complete'; analise.detail='Congelada · '+_nFin+' '+_nP(_nFin,'resultado','resultados');
  }
  /* Com avaliação parcial ou aplicação faltando, "Pronto para revisar" contradizia a lista de pendências logo abaixo (rodada 22/12). */
  var dossierOk=anaDone&&forDone&&!anaErr&&!forErr&&!!progresso.complete;
  var dossie={id:'dossie',label:'Finalização',anchor:'study-stage-finalizar',state:estudoFinalizado(study)?'complete':((anaErr||forErr)?'attention':(dossierOk?'ready':'pending')),detail:estudoFinalizado(study)?'Finalizado':((anaErr||forErr)?'Revisar pendências':(dossierOk?'Pronto para revisar':'Aguardando resultados'))};
  return {stages:[protocolo,planejamento,execucao,avaliacoes,analise,dossie],protocolo:protocolo,planejamento:planejamento,execucao:execucao,avaliacoes:avaliacoes,analise:analise,dossie:dossie,anaDone:anaDone,forDone:forDone};
}
function studyGoStage(id){
  var el=document.getElementById(id);if(!el)return;
  try{el.scrollIntoView({behavior:'smooth',block:'start'});}catch(e){el.scrollIntoView();}
}
function _semAssinar(study){
  return (study.avaliacoes||[]).filter(function(a){ if(!a||(a.carimbo&&(a.carimbo.rubrica||a.carimbo.assinatura))) return false;
    var n=a.notas||{}; return Object.keys(n).some(function(k){ var r=n[k]||{}; return Object.keys(r).some(function(v){ return r[v]!=null&&String(r[v])!==''; }); }); });
}
function _studyWorkflowHtml(qid,sid,study){
  var w=_studyWorkflow(qid,study), q=_avCroquiEscJs(qid), s=_avCroquiEscJs(sid), next=(typeof nextAcaoV2==='function'?nextAcaoV2:nextEventV2)(study), focus={};
  /* CONTINUAR DE ONDE PAROU vem antes de tudo, e só existe quando há leitura
     COMEÇADA e não terminada. Quem largou a prancheta no meio da parcela 23 não
     quer saber da próxima melhor ação: quer voltar para a parcela 23. Estudo que
     ninguém tocou não tem de onde retomar, e a linha não aparece — prometer um
     lugar em que a pessoa nunca esteve é pior que não dizer nada. */
  var _ret=estudoFinalizado(study)?null:pendRetomada(qid,study);
  /* Estudo finalizado: o cartão dizia "Próxima ação: Prévia atrasada 1d"
     (validação 23/12, OBS-K). Agora diz quem finalizou e quando. */
  if(estudoFinalizado(study)){
    var _fz=study.finalizacao||{}, _fq='';
    try{ _fq=_identidadeBPL(_fz.nome,_fz.por).nome; }catch(e){}
    focus={marca:'Estudo finalizado', title:'Somente leitura',
           text:(_fz.em?(typeof _agFormatDateTime==='function'?_agFormatDateTime(_fz.em):String(_fz.em).slice(0,10)):'')+(_fq&&_fq!=='Não identificado'?(' · '+_fq):'')+'. Para mudar, reabra com motivo.',
           button:'Ver finalização', onclick:"studyGoStage('study-stage-finalizar')", fin:true};
  }
  else if(_ret) focus={title:_ret.texto, text:_ret.detalhe, button:'Retomar',
                  onclick:"pendIr('"+q+"','"+s+"','avaliacao','"+_avCroquiEscJs(_ret.avId||'')+"','"+_avCroquiEscJs(_ret.parcela||'')+"')",
                  marca:'Continue de onde parou'};
  /* Só falta a variável: ela entra pela avaliação ("+ coluna"), não pelo
     cadastro do protocolo, que não tem esse campo (rodada 5.9.9, N3). */
  else if(w.protocolo.state!=='complete'&&w.protocolo.semVariavel)focus={title:'Defina a variável da avaliação',text:w.protocolo.detail,button:'Abrir avaliação',onclick:"openStudyEditAvaliacao('"+_avCroquiEscJs(w.protocolo.semVariavel)+"')"};
  else if(w.protocolo.state!=='complete')focus={title:'Complete o protocolo',text:w.protocolo.detail,button:'Editar protocolo',onclick:"openStudyEditV2('"+q+"','"+s+"')"};
  else if(w.planejamento.state!=='complete'&&typeof studyEhBancada==='function'&&studyEhBancada(qid))focus={title:'Complete o planejamento',text:w.planejamento.detail+' para montar a bancada.',button:'Editar planejamento',onclick:"openStudyEditV2('"+q+"','"+s+"')"};
  else if(w.planejamento.state!=='complete')focus={title:'Confira o planejamento',text:'Valide repetições, randomização e posição das parcelas antes de instalar.',button:'Ver croqui',onclick:"openStudyParcelas('"+q+"','"+s+"')"};
  else if(next&&next.ev.type==='apl')focus={data:next.ev.date,title:'Aplicação '+next.ev.idx+' de '+next.ev.total,text:fpQuando(next.ev.date,next.diff),button:'Registrar aplicação',onclick:'quickAddAplicacao()'};
  else if(next&&next.ev.type==='eval')focus={data:next.ev.date,title:'Avaliação '+next.ev.idx+(next.ev.tipo&&!/^avalia/i.test(next.ev.tipo)?', '+next.ev.tipo:''),text:fpQuando(next.ev.date,next.diff),button:'Abrir avaliação',onclick:"openStudyEditAvaliacao('"+_avCroquiEscJs(next.ev.id)+"')"};
  else if(w.avaliacoes.state!=='complete')focus={title:'Complete as avaliações',text:w.avaliacoes.detail,button:'Ver avaliações',onclick:"studyGoStage('study-stage-avaliacoes')"};
  else if(w.analise.state!=='complete')focus={title:'Confira a análise',text:w.analise.detail,button:'Ir para análise',onclick:"studyGoStage('study-stage-analise')"};
  /* O bloco do dossiê saiu da ficha; o último passo é conferir e finalizar
     (estudo completo, 21/12: o botão levava a um espaço vazio). */
  /* Avaliação sem assinatura ou protocolo não aprovado ainda não é "revise e
     finalize" (testadores 26/12, E13). */
  else if(_semAssinar(study).length)focus={title:'Assine as avaliações',text:_semAssinar(study).length+' '+_nP(_semAssinar(study).length,'avaliação lançada sem assinatura','avaliações lançadas sem assinatura'),button:'Ver avaliações',onclick:"studyGoStage('study-stage-avaliacoes')"};
  else if(window.ProtocoloVivoCore&&!window.ProtocoloVivoCore.info(study).aprovado)focus={title:'Aprove o protocolo',text:'Protocolo ainda em rascunho',button:'Ir para o protocolo',onclick:"studyGoStage('study-stage-protocolo')"};
  else focus={title:'Revise e finalize o estudo',text:w.dossie.detail,button:'Ir para a finalização',onclick:"studyGoStage('study-stage-finalizar')"};
  /* Etapas em lista, uma por linha (6.2.0): ícone, nome, situação e, à direita, o
     selo só quando ele acrescenta. "Completo" com selo "Não aprovado" é uma coisa só dita uma vez. */
  var _icEt={protocolo:'doc',planejamento:'map',execucao:'droplet',avaliacoes:'sheet',analise:'barras',dossie:'pencil'};
  var etapas='<nav class="study-workflow-rail" aria-label="Etapas do estudo"><div class="sd-section-title">Etapas</div>';
  w.stages.forEach(function(x){
    var det=x.detail, selo='';
    if(x.state==='attention') selo='<span class="fp-selo aviso">Conferir</span>';
    else if(x.state==='complete'){ if(/ · não aprovado$/.test(det)){ det=det.replace(/ · não aprovado$/,''); selo='<span class="fp-selo aviso">Não aprovado</span>'; } else selo='<span class="fp-selo ok">Pronto</span>'; }
    etapas+='<button type="button" class="study-workflow-step '+x.state+'" title="'+esc(x.label+': '+x.detail)+'" onclick="studyGoStage(\''+x.anchor+'\')">'+ic(_icEt[x.id]||'doc',22)+'<span class="study-workflow-copy"><b>'+esc(x.label)+'</b><small>'+esc(det)+'</small></span>'+selo+ic('seta',20)+'</button>';
  });
  etapas+='</nav>';
  /* A ficha não repete a mesma aplicação/avaliação no cartão "Próxima atividade". */
  _studyWorkflowHtml.mostrouEvento=!!(next&&focus.onclick&&(focus.onclick==='quickAddAplicacao()'||/^openStudyEditAvaliacao\(/.test(focus.onclick)));
  return '<div class="study-workflow" aria-label="Fluxo do estudo"><div class="study-focus'+(focus.marca&&!focus.fin?' retomar':'')+'"><div class="fp-foco">'+fpDataHtml(focus.data)+'<div><span>'+esc(focus.marca||'Próxima ação')+'</span><b>'+esc(focus.title)+'</b><small>'+esc(focus.text||'')+'</small></div></div><button type="button" onclick="'+focus.onclick+'">'+esc(focus.button)+'</button></div>'+etapas+'</div>';
}
/* A bancada (os potes do laboratório, rotações e a grade) mora em modulos/laboratorio.js. */

/* ============ PENDÊNCIAS CONCRETAS: O QUE FALTA, E ONDE ELE MORA ============
   O motor é `vendor/pendencias-core.js` — puro, sem tela. Daqui sai só o que
   depende do app: o rótulo do momento (que precisa da base de DAA do estudo), a
   cultura, a testemunha, e o caminho de volta até o registro.

   A LISTA SEMPRE FOI CLICÁVEL NA CABEÇA DE QUEM LÊ. "3 avaliação(ões) sem
   lançamento" mandava a pessoa procurar quais eram, em qual data, em qual
   parcela — o app sabia as três coisas e não dizia nenhuma. Agora cada linha diz
   o registro e leva até ele. ========================================== */
function avRotuloMomento(st,av){
  /* Mesma derivação do retrato da estatística: momento declarado quando existe,
     senão o DAA contado da base do estudo. Uma segunda regra aqui faria a mesma
     avaliação se chamar "7 DAA" numa tela e "12/09" na outra.
     Rodada de confirmação (23/12): é o rótulo único da lista, do painel, das
     pendências e do eixo do gráfico. A prévia diz "Prévia (21/12)", não
     "-1 DAA"; o momento declarado depois da 2ª aplicação diz "7 DAA (APL 2)",
     como o relatório e a prancha. */
  var dataBR=isoToBR(av&&av.data)||(av&&av.data)||'';
  try{ if(typeof _avEhPrevia==='function' && _avEhPrevia(st,av)) return 'Prévia'+(dataBR?(' ('+dataBR.slice(0,5)+')'):''); }catch(e){}
  var daa=null, dt=null;
  try{
    var base=(typeof _pranchaBase==='function')?_pranchaBase(st):null;
    dt=pD(isoToBR(av.data))||pD(av.data);
    if(base&&base.data&&dt&&!isNaN(dt)) daa=daysBetween(base.data,dt);
  }catch(e){}
  try{
    var m=avMomento(av,daa);
    if(m&&m.explicito){
      try{ if(typeof _momentoNaSerie==='function'&&typeof _aplicacoesOrdem==='function'){ var ap=_aplicacoesOrdem(st);
        if(ap.length&&dt&&!isNaN(dt)) m=_momentoNaSerie(st,m,dt,ap[0]); } }catch(_e){}
      return m.rotulo;
    }
    if(daa!=null&&m&&m.rotulo) return m.rotulo;
  }catch(e){}
  return dataBR;
}
function _pendOpts(qid,study){
  var q=data[qid]||{}, test='';
  try{ test=studyTestemunha(study)||''; }catch(e){}
  /* studyTestemunha devolve o primeiro tratamento como recurso para estudos
     antigos sem marcação. Aqui isso viraria "testemunha definida" sem ninguém
     ter definido — a mesma armadilha que o preparo já tinha corrigido. */
  var marcada=(study.tratamentos||[]).some(function(t){ return t&&t.testemunha; });
  return {
    lab:(typeof isQuadraLab==='function')?!!isQuadraLab(qid):false,
    unidade:(typeof _ueNome==='function')?_ueNome(study,qid):'parcela',
    cultura:(typeof studyCultura==='function')?(studyCultura(study,q)||''):'',
    testemunha:marcada?test:'',
    rotuloAvaliacao:function(av){ return avRotuloMomento(study,av); },
    rotuloData:function(d){ return isoToBR(d)||String(d||''); }
  };
}
function pendenciasDoEstudo(qid,study){
  if(!window.PendenciasCore||!study) return [];
  try{ return PendenciasCore.listar(normalizeStudy(study),_pendOpts(qid,study)); }catch(e){ return []; }
}
function pendRetomada(qid,study){
  if(!window.PendenciasCore||!study) return null;
  try{ return PendenciasCore.retomada(normalizeStudy(study),_pendOpts(qid,study)); }catch(e){ return null; }
}
/* O caminho de volta. Cada tela tem a sua porta, e a da avaliação abre JÁ na
   parcela que falta — abrir a avaliação e deixar a pessoa procurar a parcela 23
   numa grade de 24 seria a metade do favor. */
function pendIr(qid,sid,tela,id,parcela){
  if(typeof curV==='undefined'||curV!==qid||curSid!==sid){ try{ openStudyDetail(qid,sid); }catch(e){} }
  if(tela==='protocolo'){ try{ openStudyEditV2(qid,sid); }catch(e){} return; }
  if(tela==='aplicacao'){
    /* Aplicação JÁ registrada (falta hora, falta data) só se reabre pela
       porta da correção: pede o motivo, e o Salvar grava de → para com ele.
       Abrir direto deixava salvar até troca de data sem motivo na trilha. */
    if(id){ try{ corrigirAplicacao(id); }catch(e){} }
    else { try{ quickAddAplicacao(); }catch(e){} }
    return;
  }
  if(tela==='amostra'){ try{ openNemAmostras(qid,sid); }catch(e){} return; }
  if(tela==='avaliacao'){
    if(!id){ try{ quickAddAvaliacao(); }catch(e){} return; }
    try{ openStudyEditAvaliacao(id,null,false,parcela||''); }catch(e){}
    return;
  }
}
/* A lista pintada. `li` é botão de verdade: teclado e leitor de tela chegam nela
   pelo mesmo caminho do dedo. */
function pendListaHtml(qid,sid,pends){
  if(!pends||!pends.length) return '';
  var q=_avCroquiEscJs(qid), s=_avCroquiEscJs(sid);
  return '<ul class="pend-lista">'+pends.map(function(p){
    var a=p.alvo||{};
    var ir="pendIr('"+q+"','"+s+"','"+_avCroquiEscJs(a.tela||'')+"','"+_avCroquiEscJs(a.id||'')+"','"+_avCroquiEscJs(a.parcela||'')+"')";
    return '<li><button type="button" class="pend-item pend-'+esc(p.tipo)+'" onclick="'+ir+'">'+
           '<span class="pend-txt">'+esc(p.texto)+'</span>'+
           (p.detalhe?('<span class="pend-det">'+esc(p.detalhe)+'</span>'):'')+
           '<span class="pend-ir" aria-hidden="true">›</span></button></li>';
  }).join('')+'</ul>';
}
