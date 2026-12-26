/* AGRACTA — EVENTOS DO ESTUDO E LEMBRETES DA AGENDA
 *
 * Tirado do app.js na versão 537, sem mudar o corpo de nenhuma função.
 * Aqui moram: os próximos eventos de um estudo (aplicações e avaliações),
 * os lembretes dispensados da agenda (dispensar, trazer de volta, limpar o
 * dia e limpar tudo, gravados no próprio estudo e na trilha BPL), todos os
 * eventos que vêm aí numa janela de dias, os estudos ativos da quadra,
 * refazer as telas do estudo e o alerta da quadra.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
// Compute the "next events" (applications + evaluations) for a study
function studyEvents(study){
  // study = {id,nome,dataInicio (iso), intervaloDias, numAplicacoes, avaliacoes:[iso,...]}
  var out=[];
  var start=pD(isoToBR(study.dataInicio)) || pD(study.dataInicio);
  if(start && !isNaN(start)){
    var n=Math.max(1, parseInt(study.numAplicacoes)||1);
    var iv=parseInt(study.intervaloDias)||0;
    for(var i=0;i<n;i++){
      var dt=(iv>0)?addDays(start,i*iv):new Date(start);
      out.push({type:'apl',idx:i+1,total:n,date:dt});
    }
  }
  (study.avaliacoes||[]).forEach(function(av,i){
    var iso=(av&&typeof av==='object')?av.data:av;  /* V2: avaliação é objeto {data,...}; V1: string */
    var d=pD(isoToBR(iso))||pD(iso);
    if(d && !isNaN(d))out.push({type:'eval',idx:i+1,date:d});
  });
  out.sort(function(a,b){return a.date-b.date});
  return out;
}

// Next upcoming event (including today)
function nextEvent(study){
  var t=today0();
  /* V2 marca `realizada`; a versão antiga não. Sem isso, "o próximo a fazer"
     podia ser um evento JÁ REGISTRADO — e a agenda, que usa V2, discordaria do
     cartão sobre o mesmo estudo. */
  var evs=(typeof studyEventsV2==='function')?studyEventsV2(study):studyEvents(study);
  for(var i=0;i<evs.length;i++){
    if(evs[i].realizada) continue;
    if(evs[i].date >= t)return evs[i];
  }
  /* NADA À FRENTE: o que sobrou está atrasado, e atrasado continua sendo o
     próximo a fazer. Havia aqui a mesma janela de três dias da agenda, com uma
     consequência pior: passado o prazo, `nextEvent` devolvia null e o estudo
     ficava SEM alerta no mapa e SEM etiqueta no cartão. O ensaio mais atrasado
     era o que parecia mais calmo.

     E devolve o PRIMEIRO atrasado, não o último. Com três avaliações pendentes,
     o que trava é a mais antiga; mostrar a mais recente esconderia as outras
     duas e faria o atraso parecer menor do que é. */
  for(var j=0;j<evs.length;j++){
    if(!evs[j].realizada)
      return Object.assign({overdue:true,daysAgo:daysBetween(evs[j].date,t)},evs[j]);
  }
  /* Tudo realizado: NÃO há próximo evento. Devolver o último como "atrasado"
     poria etiqueta vermelha num estudo que cumpriu o plano inteiro — o oposto
     do que este conserto existe para fazer. */
  return null;
}

// All studies across all quadras, sorted by next event
/* ---------------------------------------------- Agenda: dispensar lembrete ---
   Dispensar NÃO marca o evento como realizado: a aplicação/avaliação continua
   pendente no estudo e no relatório. O que se apaga é só o lembrete. A dispensa
   fica gravada no próprio estudo (portanto acompanha o dado entre aparelhos) e
   entra na trilha BPL, com quem e quando. Dá pra trazer de volta. */
var agVerDispensados=false;
/* Avaliação se identifica pelo ID, não pela posição: com 'eval:3', excluir a
   avaliação 1 fazia a dispensa da antiga 3 cair na antiga 4 — que sumia da
   agenda sem ninguém ter pedido. Aplicação segue por número (a programação é
   ordinal: 1ª, 2ª, 3ª). */
function _agEvKey(ev){ return (ev.type==='eval'&&ev.id!=null&&ev.id!=='')?('eval#'+ev.id):(ev.type+':'+ev.idx); }
function _agDisp(study){ if(!Array.isArray(study.dispensados)) study.dispensados=[]; return study.dispensados; }
function _agEstaDispensado(study, ev){
  if(!study || !Array.isArray(study.dispensados) || !study.dispensados.length) return false;
  var k=_agEvKey(ev), velha=ev.type+':'+ev.idx;
  return study.dispensados.some(function(d){
    if(!d) return false;
    if(d.k===k) return true;
    /* dispensa gravada no formato antigo: vale e passa a apontar pelo id */
    if(k!==velha && d.k===velha){ d.k=k; return true; }
    return false;
  });
}
function _agAcharEstudo(qid, sid){
  var q=data[qid]; if(!q || !Array.isArray(q.estudos)) return null;
  for(var i=0;i<q.estudos.length;i++){ if(q.estudos[i] && q.estudos[i].id===sid) return q.estudos[i]; }
  return null;
}
function _agTotalDispensados(){
  var n=0;
  Object.keys(data).forEach(function(qid){
    var q=data[qid]; if(!q || !Array.isArray(q.estudos)) return;
    q.estudos.forEach(function(st){ if(st && Array.isArray(st.dispensados)) n+=st.dispensados.length; });
  });
  return n;
}
function _agSalvar(){
  try{ save(); }catch(e){}
  try{ if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }catch(e){}
  try{ renderAgenda(); }catch(e){}
  try{ updateAgendaBadge(); }catch(e){}
  try{ if(document.getElementById('todayPnl')) renderToday(); }catch(e){}
  try{ updateTodayBadge(); }catch(e){}
  try{ if(typeof render==='function') render(); }catch(e){}
}
function agDispensar(qid, sid, key, rotulo){
  var s=_agAcharEstudo(qid,sid); if(!s) return;
  var d=_agDisp(s);
  if(!d.some(function(x){ return x && x.k===key; })){
    d.push({k:key, ts:Date.now(), quem:(typeof _currentUserName==='function'?_currentUserName():null)});
    s.dispensadosTs=_agoraTS(s.dispensadosTs); /* hora própria da lista (sync-mescla.js, 603) */
    if(typeof logStudyAuditInObject==='function')
      logStudyAuditInObject(s,'agenda.dispensar','Lembrete dispensado ('+(rotulo||key)+'). O evento segue pendente.');
  }
  _agSalvar();
}
function agRestaurar(qid, sid, key){
  var s=_agAcharEstudo(qid,sid); if(!s || !Array.isArray(s.dispensados)) return;
  s.dispensados=s.dispensados.filter(function(x){ return !(x && x.k===key); });
  s.dispensadosTs=_agoraTS(s.dispensadosTs);
  if(typeof logStudyAuditInObject==='function')
    logStudyAuditInObject(s,'agenda.restaurar','Lembrete trazido de volta ('+key+').');
  _agSalvar();
}
function agLimparHoje(){
  var lista=collectTodayEvents(3).filter(function(e){ return !e.dispensado; });
  if(!lista.length){ if(typeof _stxToast==='function') _stxToast('Nada para limpar.'); return; }
  if(!confirm('Dispensar '+lista.length+' lembrete'+(lista.length>1?'s':'')+'?\n\nOs eventos continuam pendentes — só o aviso some. Dá para trazer de volta depois.')) return;
  var tocados={};
  lista.forEach(function(e){
    var s=_agAcharEstudo(e.qid, e.study.id); if(!s) return;
    var k=_agEvKey(e.ev), d=_agDisp(s);
    if(!d.some(function(x){ return x && x.k===k; })){
      d.push({k:k, ts:Date.now(), quem:(typeof _currentUserName==='function'?_currentUserName():null)});
      tocados[e.qid+'|'+e.study.id]=s;
    }
  });
  Object.keys(tocados).forEach(function(kk){
    tocados[kk].dispensadosTs=_agoraTS(tocados[kk].dispensadosTs);
    if(typeof logStudyAuditInObject==='function')
      logStudyAuditInObject(tocados[kk],'agenda.dispensar','Lembretes dispensados em lote pelo painel HOJE. Os eventos seguem pendentes.');
  });
  _agSalvar();
  if(typeof _stxToast==='function') _stxToast(lista.length+' lembrete'+(lista.length>1?'s dispensados':' dispensado'));
}
/* O botão mora nas duas telas, e cada uma tem de se redesenhar: tocado no HOJE,
   ele só refazia a agenda fechada — e o HOJE ficava igual, como se o toque não
   tivesse pegado. */
function agToggleDispensados(){
  agVerDispensados=!agVerDispensados;
  try{ renderAgenda(); }catch(e){}
  try{ var o=document.getElementById('todayOvl'); if(o && o.classList.contains('open')) renderToday(); }catch(e){}
}
/* Dispensa de uma vez tudo que está na lista agora (sem tocar no que já foi dispensado). */
function agLimparTudo(){
  var lista=allUpcomingEvents(30).filter(function(e){ return !e.dispensado; });
  if(!lista.length){ if(typeof _stxToast==='function') _stxToast('Nada para limpar.'); return; }
  if(!confirm('Dispensar '+lista.length+' lembrete'+(lista.length>1?'s':'')+'?\n\nOs eventos continuam pendentes — só o aviso some. Dá para trazer de volta depois.')) return;
  var tocados={};
  lista.forEach(function(e){
    var s=_agAcharEstudo(e.qid, e.study.id); if(!s) return;
    var k=_agEvKey(e.event), d=_agDisp(s);
    if(!d.some(function(x){ return x && x.k===k; })){
      d.push({k:k, ts:Date.now(), quem:(typeof _currentUserName==='function'?_currentUserName():null)});
      tocados[e.qid+'|'+e.study.id]=s;
    }
  });
  Object.keys(tocados).forEach(function(kk){
    tocados[kk].dispensadosTs=_agoraTS(tocados[kk].dispensadosTs);
    if(typeof logStudyAuditInObject==='function')
      logStudyAuditInObject(tocados[kk],'agenda.dispensar','Lembretes dispensados em lote pela agenda. Os eventos seguem pendentes.');
  });
  _agSalvar();
  if(typeof _stxToast==='function') _stxToast(lista.length+' lembrete'+(lista.length>1?'s dispensados':' dispensado'));
}

function allUpcomingEvents(windowDays, incluirDispensados){
  windowDays = windowDays || 30;
  var t=today0();
  var limit=addDays(t,windowDays);
  var all=[];
  Object.keys(data).forEach(function(qid){
    var q=data[qid];
    if(!q||!Array.isArray(q.estudos))return;
    q.estudos.forEach(function(st){
      st=(typeof normalizeStudy==='function')?normalizeStudy(st):st;
      /* Estudo finalizado não gera mais lembrete: ele acabou. Um único ponto de
         filtro aqui já limpa a AGENDA e o painel "hoje", que bebem da mesma fonte. */
      if(typeof estudoFinalizado==='function' && estudoFinalizado(st)) return;
      (typeof studyEventsV2==='function'?studyEventsV2(st):studyEvents(st)).forEach(function(ev){
        if(ev.realizada)return;
        var _disp=_agEstaDispensado(st,ev);
        if(_disp && !incluirDispensados) return;
        var diff=daysBetween(t,ev.date);
        /* NÃO HÁ LIMITE PARA TRÁS. Havia um: três dias. Uma aplicação planejada
           que não aconteceu sumia da agenda no quarto dia e só reaparecia no
           checklist de fechamento do estudo — meses depois, quando não há mais
           o que fazer a respeito.
           Aplicação que devia ter acontecido e não aconteceu não deixa de ser
           verdade porque envelheceu; envelhecer é justamente o que a torna mais
           grave. O painel HOJE já contava todas (o `collectTodayEvents` nunca
           teve limite inferior) — era só a agenda de 30 dias que truncava, e as
           duas discordavam sobre o mesmo fato.
           Quem não quiser ver dispensa o lembrete ou finaliza o estudo; as duas
           saídas já existem, e ambas são decisão de alguém, não esquecimento. */
        if(ev.date<=limit){
          all.push({qid:qid,study:st,event:ev,diff:diff,dispensado:_disp});
        }
      });
    });
  });
  all.sort(function(a,b){return a.event.date-b.event.date});
  return all;
}

/* OS ESTUDOS QUE O MAPA CONTA.
   Um estudo finalizado acabou: não tem próximo evento, não tem lançamento
   pendente e não é trabalho. Enquanto ele contava, o mapa respondia a pergunta
   errada — o rótulo somava ensaios encerrados, a bolinha ficava vermelha por
   causa de uma avaliação que ninguém vai mais lançar, e a máscara pintava de
   "tudo avaliado" uma quadra onde nada está rodando.
   Ele continua no app, na ficha da quadra, atrás do botão de finalizados. */
function estudosAtivos(qid){
  var q=data[qid];
  if(!q||!q.estudos||!q.estudos.length)return [];
  return q.estudos.filter(function(st){
    return !((typeof estudoFinalizado==='function')&&estudoFinalizado(st));
  });
}
/* QUEM CONTA SO ACERTA SE FOR CHAMADO DE NOVO.
   `estudosAtivos` ja exclui o finalizado, e a bolinha da quadra no mapa conta
   por ele. Mas finalizar e reabrir mexiam no dado, chamavam `renderAgenda()` e
   paravam ai: o mapa nao era redesenhado, e a bolinha continuava mostrando o
   numero de antes ate alguma outra coisa disparar `render()` — trocar de tela,
   recarregar, chegar uma leitura da nuvem. Quem acabou de finalizar olha a
   quadra e ve o ensaio ainda contando, o que e indistinguivel de nao ter
   finalizado. A regra estava certa; faltava mandar redesenhar.

   Vale para os DOIS sentidos: reabrir precisa devolver o ensaio a contagem
   pela mesma razao. */
function _refazTelasDoEstudo(){
  try{ renderAgenda(); }catch(e){}
  try{ render(); }catch(e){}
  try{ if(typeof updateAgendaBadge==='function') updateAgendaBadge(); }catch(e){}
  try{ if(typeof updateTodayBadge==='function') updateTodayBadge(); }catch(e){}
}
/* Bolinha vermelha da quadra: algum ensaio EM ANDAMENTO tem aplicação ou
   avaliação hoje, atrasada ou nos próximos 2 dias, pelo motor v2 de eventos.
   Ensaio finalizado fica de fora (estudosAtivos): ele não tem próximo evento,
   e alerta é chamado para agir. A regra do mapa olha todas as pendências,
   sem a janela curta de nextEventV2, que continua valendo para os cartões. */
function quadraHasAlert(qid){
  var ativos=estudosAtivos(qid), hoje=today0();
  for(var i=0;i<ativos.length;i++){
    var eventos=studyEventsV2(normalizeStudy(ativos[i]));
    for(var j=0;j<eventos.length;j++){
      var ev=eventos[j];
      if(!ev.realizada && daysBetween(hoje,ev.date)<=2)return true;
    }
  }
  return false;
}
