/* AGRACTA — AGENDA
 *
 * Tirado do app.js na versão 497, sem mudar o corpo de nenhuma função.
 * Aqui mora a agenda: o botão que abre a tela única Hoje e Agenda, o
 * calendário do mês com as bolinhas de cada dia, a lista em fila, o detalhe
 * do dia escolhido, os atalhos que levam do item ao estudo ou à avaliação e o
 * selo de urgentes no botão. As contas da grade e dos atrasados continuam no
 * AgendaCore; o painel Hoje continua em modulos/hoje-busca.js.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e três variáveis
 * vazias (modo, mês visto e dia escolhido); não lê o aparelho.
 */

/* ============ AGENDA ============ */
/* HOJE E AGENDA, UMA TELA SÓ.
   Eram dois botões na barra para a mesma pergunta ("o que tenho para fazer"):
   o Hoje mostrava a semana e o dia, e a Agenda o mês e a lista. Agora o botão
   Agenda abre no Hoje, e Calendário e Lista são abas da mesma tela. Por baixo
   continuam dois quadros (#todayPnl e #agendaPanel) dentro do #todayOvl; só um
   aparece por vez, com o mesmo cabeçalho. Tocar no botão com a tela aberta fecha. */
function toggleAgenda(){
  var o=document.getElementById("todayOvl");
  if(o && o.classList.contains("open")){ closeToday(); return; }
  openToday();
}
/* Calendário ou Lista, dentro da tela da Agenda. */
function _agAbrirQuadro(){
  agO=true;
  var o=document.getElementById("todayOvl"), p=document.getElementById("agendaPanel");
  if(o){ o.classList.add("open"); o.classList.add("ag-quadro"); }
  if(p) p.classList.add("open");
  renderAgenda();
  if(window.agNavegacao)window.agNavegacao(o,1,closeToday,true);
  try{ if(o) o.scrollTop=0; }catch(e){}
}
/* O cabeçalho das três abas: título, data, fechar e as abas. */
function _agCabecaHtml(tela){
  var h='<div class="today-head ag-cabeca" style="position:relative">';
  h+='<button class="panel-x-tr" onclick="closeToday()" aria-label="Fechar a agenda" title="Fechar">✕</button>';
  h+='<div class="today-title">Agenda</div>';
  h+='<div class="today-date">'+_agFormatDateTime(Date.now(),{weekday:'long',day:'numeric',month:'long'})+'</div>';
  if(tela==='hoje') h+=_hojeClimaHtml();
  var abas=[['hoje','Hoje','openToday()']];
  if(window.AgendaCore) abas.push(['mes','Calendário',"agSetModo('mes')"]);
  abas.push(['lista','Lista',"agSetModo('lista')"]);
  h+='<div class="ag-modo" role="group" aria-label="Como ver a agenda">'+abas.map(function(a){
    var on=(a[0]===tela);
    return '<button type="button" class="'+(on?'on':'')+'" aria-pressed="'+on+'" onclick="'+a[2]+'">'+a[1]+'</button>';
  }).join('')+'</div>';
  return h+'</div>';
}
/* A AGENDA EM CALENDÁRIO.
   Pedido de uso: "seria legal a agenda mostrar um calendário e uma bolinha nos
   dias, parece mais fácil de ver". A lista respondia "o que vem aí", em fila; a
   folhinha responde "como está o meu mês" — três avaliações na mesma semana,
   uma aplicação esquecida no dia 2, um fim de semana livre.
   O calendário abre primeiro. A lista de sempre continua a um toque, para quem
   prefere ler em fila, e a escolha fica guardada no aparelho.
   As contas — a grade, as bolinhas de cada dia, os atrasados — moram no
   AgendaCore, que é a mesma régua do painel HOJE: o número de lá e a bolinha
   daqui não podem discordar. */
var agModo=null, agMesVisto=null, agDiaSel=null;
function _agModo(){
  if(!agModo){
    var m=null; try{ m=localStorage.getItem('agracta-agenda-modo'); }catch(e){}
    agModo=(m==='lista')?'lista':'mes';
  }
  return agModo;
}
function agSetModo(m){
  agModo=(m==='lista')?'lista':'mes';
  try{ localStorage.setItem('agracta-agenda-modo',agModo); }catch(e){}
  /* Abrir o calendário pela aba é abrir no mês de hoje: o dia escolhido da
     última vez era a pergunta de antes. */
  if(agModo==='mes'){ agMesVisto=null; agDiaSel=null; }
  _agAbrirQuadro();
}
/* O QUE ENTRA NO CALENDÁRIO.
   O que falta vem do collectTodayEvents, sem limite de janela — a mesma fonte do
   painel HOJE e do selo do botão, então os três contam igual. O que já foi feito
   entra no dia em que FOI FEITO: aplicação pela data em que foi registrada, não
   pela planejada (a chuva que atrasou três dias aparece no dia em que se
   aplicou), e avaliação concluída pela data dela. Só estudos ativos: o
   finalizado saiu da agenda inteira, e não volta pelo calendário. */
function agCalItens(incluirDispensados){
  var out=[];
  collectTodayEvents(Infinity, incluirDispensados).forEach(function(e){
    out.push({iso:fDIso(e.ev.date), tipo:(e.ev.type==='apl'?'apl':'av'), feito:false,
              qid:e.qid, study:e.study, ev:e.ev, diff:e.diff, dispensado:e.dispensado});
  });
  Object.keys(data).forEach(function(qid){
    estudosAtivos(qid).forEach(function(st){
      st=normalizeStudy(st);
      (st.aplicacoes||[]).map(function(ap){ return {ap:ap, d:String((ap&&ap.data)||'').slice(0,10)}; })
        .filter(function(x){ return /^\d{4}-\d{2}-\d{2}$/.test(x.d); })
        .sort(function(a,b){ return a.d<b.d?-1:(a.d>b.d?1:0); })
        .forEach(function(x,i){ out.push({iso:x.d, tipo:'apl', feito:true, qid:qid, study:st, ap:x.ap, idx:i+1}); });
      studyEventsV2(st).forEach(function(ev){
        if(ev.type==='eval' && ev.realizada)
          out.push({iso:fDIso(ev.date), tipo:'av', feito:true, qid:qid, study:st, ev:ev});
      });
    });
  });
  /* Acompanhamento da cultura: a próxima visita (pendente) e as feitas do ciclo. */
  var _AC=_acompCore();
  /* Todas as quadras, como os eventos dos estudos acima — não só o local aberto no mapa. */
  if(_AC) Object.keys(data).forEach(function(qid){
    if(qid==='__config') return;
    var d=data[qid]||{}; if(!d.acomp||(typeof isQuadraLab==='function'&&isQuadraLab(qid))) return;
    var pIso=_plantioIsoQ(d.plantio); if(!pIso) return;
    _AC.doCiclo(d.acomp,d.cultura,pIso).forEach(function(r){ out.push({iso:r.data, tipo:'acomp', feito:true, qid:qid, reg:r}); });
    var px=acompProximaVisita(qid);
    if(px) out.push({iso:px, tipo:'acomp', feito:false, qid:qid, diff:_AC.dias(todayISO(),px)});
  });
  /* Tarefa avulsa com prazo (modulos/gestao-trabalho.js): só a da própria pessoa,
     como no bloco "Minhas tarefas". */
  if(typeof gestaoTarefasDaAgenda==='function'){ try{ out=out.concat(gestaoTarefasDaAgenda()); }catch(e){} }
  return out;
}
/* Como um item se diz numa linha: "Aplicação 2/3", "Avaliação 1 — Severidade",
   "Aplicação 1 registrada às 08:10". */
function _agCalRotulo(it, comQuadra){
  var t;
  if(it.tipo==='tarefa') return 'Tarefa: '+(it.tarefa.titulo||'sem título');
  if(it.tipo==='acomp'){
    t=it.feito?('BBCH '+((it.reg&&it.reg.bbch)||'')+' registrado'):'Acompanhamento da cultura (BBCH)';
  }else if(it.tipo==='apl'){
    t=it.feito?('Aplicação '+(it.idx||'')+' registrada'+((it.ap&&it.ap.hora)?(' às '+it.ap.hora):''))
              :('Aplicação '+it.ev.idx+'/'+it.ev.total);
  }else{
    t='Avaliação '+((it.ev&&it.ev.idx)||'')+(it.feito?' concluída':'')+((it.ev&&it.ev.tipo)?(' — '+it.ev.tipo):'');
  }
  t=t.replace(/\s+/g,' ');   /* sem número conhecido, não sobra espaço duplo */
  return comQuadra?(t+' em '+quadraNome(it.qid)):t;
}
function _agRelativo(iso,hoje){
  var A=window.AgendaCore, n=A?A.diasEntre(hoje,iso):null;
  if(n===null) return '';
  if(n===0) return 'hoje';
  if(n===1) return 'amanhã';
  if(n===-1) return 'ontem';
  return n>0?('em '+n+' dias'):('há '+(-n)+' dias');
}
/* Os dois botões de faxina. Botão que não tem o que limpar é botão que só
   ensina a desconfiar do app — por isso cada um só aparece quando tem número. */
function _agAcoesHtml(){
  var _nDisp=_agTotalDispensados();
  /* `allUpcomingEvents` sem o segundo argumento JÁ exclui os dispensados. */
  var _pend30=allUpcomingEvents(30).length;
  if(!_pend30 && !_nDisp) return '';
  var h='<div class="ag-acoes">';
  if(_pend30) h+='<button class="ag-acao" onclick="agLimparTudo()">Limpar lembretes dos próximos 30 dias ('+_pend30+')</button>';
  if(_nDisp) h+='<button class="ag-acao ag-acao-alt" onclick="agToggleDispensados()">'+(agVerDispensados?'Ocultar':'Ver')+' dispensados ('+_nDisp+')</button>';
  return h+'</div>';
}
/* Um compromisso pendente, do jeito que a agenda sempre mostrou: quadra, prazo,
   estudo, tipo — e o × de dispensar o lembrete. */
function _agItemHtml(e,cls){
  var typeLabel = e.event.type==='apl' ? ('Aplicação '+e.event.idx+'/'+e.event.total) : ('Avaliação '+e.event.idx);
  var dateLabel = fD(e.event.date);
  if(e.diff===0)dateLabel='Hoje';
  else if(e.diff===1)dateLabel='Amanhã';
  else if(e.diff===-1)dateLabel='Ontem';
  else if(e.diff<0)dateLabel='há '+Math.abs(e.diff)+'d';
  else dateLabel='em '+e.diff+'d';
  /* id com aspas ("A'2") quebrava o onclick: escapa para JS e depois para o atributo */
  var _k=esc(_avCroquiEscJs(_agEvKey(e.event))), _sid=esc(_avCroquiEscJs(e.study.id)), _q=esc(_avCroquiEscJs(e.qid));
  var _btn = e.dispensado
    ? '<button class="ag-x ag-x-volta" title="Trazer o lembrete de volta" onclick="event.stopPropagation();agRestaurar(\''+_q+'\',\''+_sid+'\',\''+_k+'\')">&#8630;</button>'
    : '<button class="ag-x" title="Dispensar o lembrete (o evento segue pendente)" onclick="event.stopPropagation();agDispensar(\''+_q+'\',\''+_sid+'\',\''+_k+'\',\''+typeLabel+'\')">&times;</button>';
  var gh='<div class="ag-item '+cls+(e.dispensado?' ag-dispensado':'')+'" onclick="closeAgendaAndOpen(\''+_q+'\',\''+_sid+'\',\''+esc(_avCroquiEscJs(e.event.type==='eval'?e.event.id||'':''))+'\')">';
  /* Só a quadra não dizia de qual estudo era a "Avaliação 2" quando dois estudos
     dividem a quadra, e o nome vinha vazio em estudo criado só com código. */
  var _agNm=[e.study.codigo,e.study.nome].filter(function(x){return String(x||'').trim();}).join(' · ');
  var _fer=(window.AgendaCore&&AgendaCore.diaSemExpediente)?AgendaCore.diaSemExpediente((e.event.date instanceof Date)?fDIso(e.event.date):String(e.event.date||'').slice(0,10)):'';
  gh+='<div class="ag-item-tx"><div class="ag-item-type">'+typeLabel+' · '+fD(e.event.date)+(_fer?' <span class="ag-feriado">· '+esc(_fer)+'</span>':'')+'</div>'+
      '<div class="ag-item-name">'+esc(_agNm||'(estudo sem código)')+'</div><div class="ag-item-qid">'+esc(quadraNome(e.qid))+'</div>';
  /* De quem é (modulos/gestao-trabalho.js). */
  if(typeof gestaoCartaoHtml==='function'){ try{ gh+=gestaoCartaoHtml(e.qid,e.study,e.event); }catch(err){} }
  gh+='</div><span class="ag-item-date">'+dateLabel+'</span>'+_btn;
  gh+='</div>';
  return gh;
}
/* O que já foi feito: sem prazo e sem ×, porque não há lembrete a dispensar.
   Toque abre o estudo — é lá que o registro mora. */
function _agAcompHtml(it){
  var _q=esc(_avCroquiEscJs(it.qid)), d=data[it.qid]||{};
  var cls=it.feito?' ag-feito':(it.diff<0?' overdue':(it.diff===0?' today':(it.diff<=3?' soon':'')));
  var quando=it.feito?'<span class="ag-item-date ag-feito-sel">✓ feito</span>':
    '<span class="ag-item-date">'+(it.diff<0?('atrasada '+(-it.diff)+'d'):(it.diff===0?'hoje':(it.diff===1?'amanhã':('em '+it.diff+'d'))))+'</span>';
  return '<div class="ag-item ag-acomp'+cls+'" onclick="'+(it.feito?'closeAgendaAndOpen(\''+_q+'\',\'\',\'\')':'agAbrirAcomp(\''+_q+'\')')+'">'+
    '<div class="ag-item-tx"><div class="ag-item-type">'+esc(_agCalRotulo(it))+(it.feito&&it.reg&&it.reg.user?' · '+esc(it.reg.user):'')+'</div>'+
    '<div class="ag-item-name">'+esc([d.cultura,d.cultivar].filter(Boolean).join(' · ')||'Cultura da quadra')+'</div><div class="ag-item-qid">'+esc(quadraNome(it.qid))+'</div></div>'+quando+'</div>';
}
function _agTarefaHtml(it){
  var cls=it.diff<0?' overdue':(it.diff===0?' today':(it.diff<=3?' soon':''));
  var quando=it.diff<0?('atrasada '+(-it.diff)+'d'):(it.diff===0?'hoje':(it.diff===1?'amanhã':('em '+it.diff+'d')));
  return '<div class="ag-item'+cls+'" onclick="agAbrirTarefas()"><div class="ag-item-tx"><div class="ag-item-type">Tarefa</div>'+
    '<div class="ag-item-name">'+esc(it.tarefa.titulo||'sem título')+'</div></div><span class="ag-item-date">'+quando+'</span></div>';
}
function agAbrirTarefas(){
  agO=false; var p=document.getElementById("agendaPanel"); if(p) p.classList.remove("open");
  abrirMinhasTarefas();
}
function agAbrirAcomp(qid){
  agO=false; var p=document.getElementById("agendaPanel"); if(p) p.classList.remove("open");
  try{ closeToday(); }catch(e){}
  acompAbrirRegistro(qid);
}
function _agFeitoHtml(it){
  if(it.tipo==='acomp') return _agAcompHtml(it);
  var _q=esc(_avCroquiEscJs(it.qid)), _sid=esc(_avCroquiEscJs(it.study.id));
  return '<div class="ag-item ag-feito" onclick="closeAgendaAndOpen(\''+_q+'\',\''+_sid+'\',\'\')">'+
    '<div class="ag-item-tx"><div class="ag-item-type">'+esc(_agCalRotulo(it))+'</div>'+
    '<div class="ag-item-name">'+esc(it.study.nome||it.study.codigo||'')+'</div><div class="ag-item-qid">'+esc(quadraNome(it.qid))+'</div></div><span class="ag-item-date ag-feito-sel">✓ feito</span></div>';
}
function _agCalItemHtml(it){
  if(it.tipo==='tarefa') return _agTarefaHtml(it);
  if(it.tipo==='acomp') return _agAcompHtml(it);
  if(it.feito) return _agFeitoHtml(it);
  var cls=it.diff<0?'overdue':(it.diff===0?'today':(it.diff<=3?'soon':''));
  return _agItemHtml({qid:it.qid, study:it.study, event:it.ev, diff:it.diff, dispensado:it.dispensado}, cls);
}
function renderAgenda(){
  var pnl=document.getElementById("agendaPanel");
  /* Fechada, não há o que desenhar: dispensar no HOJE, finalizar um estudo e
     cada gravação pedem renderAgenda(), e o calendário varre todos os estudos.
     Quem abre (toggleAgenda, abrirAgendaNoDia) desenha na hora de abrir. */
  if(!pnl || !pnl.classList.contains('open')) return;
  /* Sem o motor do calendário (arquivo que não carregou), a agenda volta a ser
     a lista — que sempre funcionou sem ele. Nunca uma tela em branco. */
  var modo=window.AgendaCore?_agModo():'lista';
  var h=_agCabecaHtml(modo);
  h+=(modo==='mes')?_agMesHtml():_agListaHtml();
  pnl.innerHTML=h;
}
/* A lista de sempre: 30 dias, agrupados por urgência. */
function _agListaHtml(){
  var events=allUpcomingEvents(30, agVerDispensados);
  /* Filtro por pessoa (modulos/gestao-trabalho.js). */
  if(typeof gestaoAgendaPassa==='function') events=events.filter(function(e){ try{ return gestaoAgendaPassa(e); }catch(err){ return true; } });
  var groups={overdue:[],today:[],soon:[],week:[],month:[]};
  events.forEach(function(e){
    if(e.diff<0)groups.overdue.push(e);
    else if(e.diff===0)groups.today.push(e);
    else if(e.diff<=3)groups.soon.push(e);
    else if(e.diff<=7)groups.week.push(e);
    else groups.month.push(e);
  });
  var _nDisp=_agTotalDispensados();
  var h=_agAcoesHtml();
  if(typeof gestaoAgendaFiltroHtml==='function'){ try{ h+=gestaoAgendaFiltroHtml(); }catch(err){} }
  function renderGroup(title,arr,cls){
    if(!arr.length)return "";
    var gh='<div class="ag-group"><div class="today-section-title">'+title+' ('+arr.length+')</div>';
    arr.forEach(function(e){ gh+=_agItemHtml(e,cls); });
    return gh+'</div>';
  }
  /* Tarefas avulsas com prazo até 30 dias: a Lista mostra o mesmo que o calendário. */
  var _tar=[];
  if(typeof gestaoTarefasDaAgenda==='function' && !agFiltroPessoaDeOutro()){ try{ _tar=gestaoTarefasDaAgenda().filter(function(t){ return t.diff<=30; }); }catch(err){} }
  if(_tar.length) h+='<div class="ag-group"><div class="today-section-title">Minhas tarefas ('+_tar.length+')</div>'+_tar.map(_agTarefaHtml).join('')+'</div>';
  h+=renderGroup('Atrasados',groups.overdue,'overdue');
  h+=renderGroup('Hoje',groups.today,'today');
  h+=renderGroup('Próximos 3 dias',groups.soon,'soon');
  h+=renderGroup('Esta semana',groups.week,'');
  h+=renderGroup('Próximos 30 dias',groups.month,'');
  if(!events.length&&!_tar.length)h+='<div class="ag-empty">'+(_nDisp&&!agVerDispensados?'Nenhum lembrete ativo.<br>Há '+_nDisp+' dispensado'+(_nDisp>1?'s':'')+' — use o botão acima para ver.':'Nenhum evento programado.<br>Adicione estudos nas quadras para visualizar aqui.')+'</div>';
  return h;
}
/* O mês na folhinha. Embaixo da grade, o que cai no dia escolhido — ou, sem dia
   escolhido, o mês inteiro, dia a dia. */
function _agMesHtml(){
  var A=window.AgendaCore, hoje=todayISO();
  var itens=agCalItens(agVerDispensados);
  var dias=A.porDia(itens,hoje), atr=A.atrasados(itens,hoje), mh=A.mesDe(hoje);
  if(!agMesVisto){ agMesVisto=mh; agDiaSel=hoje; }
  var g=A.grade(agMesVisto.ano,agMesVisto.mes,hoje);
  var noMesDeHoje=!!(mh && agMesVisto.ano===mh.ano && agMesVisto.mes===mh.mes);
  var h='<div class="agc">';
  h+='<div class="agc-nav">'+
     '<button type="button" class="agc-seta" onclick="agMes(-1)" aria-label="Mês anterior">‹</button>'+
     '<div class="agc-mes" aria-live="polite">'+esc(g.rotulo)+'</div>'+
     '<button type="button" class="agc-seta" onclick="agMes(1)" aria-label="Próximo mês">›</button>'+
     ((!noMesDeHoje||agDiaSel!==hoje)?'<button type="button" class="agc-hoje" onclick="agMesHoje()">Hoje</button>':'')+
     '</div>';
  /* Atrasado de mês passado não aparece na grade deste mês — e é justamente o
     que mais pede ação. Fica sempre a um toque, em qualquer mês. */
  if(atr.length) h+='<button type="button" class="agc-atr'+(agDiaSel==='atrasados'?' on':'')+'" onclick="agDia(\'atrasados\')">'+
     '<i class="agc-pt atrasado"></i>'+atr.length+' atrasado'+(atr.length>1?'s':'')+(agDiaSel==='atrasados'?'':' — ver')+'</button>';
  h+='<div class="agc-grade" role="grid" aria-label="'+esc(g.rotulo)+'">';
  h+='<div class="agc-sem agc-cab" role="row">'+A.INICIAIS.map(function(l){ return '<span role="columnheader">'+l+'</span>'; }).join('')+'</div>';
  g.semanas.forEach(function(sem){
    h+='<div class="agc-sem" role="row">';
    sem.forEach(function(c){
      var info=dias[c.iso], pts=info?info.pontos:[], sel=(c.iso===agDiaSel);
      var cls='agc-dia'+(c.doMes?'':' fora')+(c.hoje?' hoje':'')+(c.passado?' passado':'')+(sel?' sel':'');
      var _fer=A.feriado?A.feriado(c.iso):'';
      if(_fer) cls+=' feriado';
      var falar=A.rotuloDia(c.iso)+(_fer?' — '+_fer:'')+(c.hoje?' (hoje)':'')+': '+(info?_agDiaConta(info):'nada marcado');
      h+='<button type="button" role="gridcell" class="'+cls+'"'+(_fer?' title="'+esc(_fer)+'"':'')+' onclick="agDia(\''+c.iso+'\')" aria-label="'+esc(falar)+'"'+
         (sel?' aria-selected="true"':'')+'><span class="agc-n">'+c.dia+'</span><span class="agc-pts">'+
         pts.map(function(p){ return '<i class="agc-pt '+p+'"></i>'; }).join('')+'</span></button>';
    });
    h+='</div>';
  });
  h+='</div>';
  h+='<div class="agc-leg" aria-hidden="true"><span><i class="agc-pt apl"></i>aplicação</span><span><i class="agc-pt av"></i>avaliação</span>'+(itens.some(function(x){return x.tipo==='acomp';})?'<span><i class="agc-pt acomp"></i>BBCH da quadra</span>':'')+(itens.some(function(x){return x.tipo==='tarefa';})?'<span><i class="agc-pt tarefa"></i>tarefa</span>':'')+
     '<span><i class="agc-pt atrasado"></i>atrasado</span><span><i class="agc-pt feito"></i>feito</span></div>';
  h+=_agDetalheHtml(itens,dias,atr,hoje);
  h+='</div>';
  /* A faxina vem por último no calendário: é a ação mais rara, e apagar
     lembrete não deveria ser a primeira coisa debaixo do polegar. */
  h+=_agAcoesHtml();
  return h;
}
/* "2 pendentes, 1 atrasado, 1 feito" — o que o leitor de tela diz de cada dia. */
function _agDiaConta(info){
  var p=[];
  if(info.pendentes) p.push(info.pendentes+' pendente'+(info.pendentes>1?'s':''));
  if(info.atrasados) p.push(info.atrasados+' atrasado'+(info.atrasados>1?'s':''));
  if(info.feitos) p.push(info.feitos+' feito'+(info.feitos>1?'s':''));
  return p.join(', ')||'nada marcado';
}
function _agDetalheHtml(itens,dias,atr,hoje){
  var A=window.AgendaCore, h='<div class="agc-det">';
  if(agDiaSel==='atrasados'){
    h+='<div class="agc-det-t">Atrasados <span>· do mais antigo ao mais novo</span></div>';
    if(!atr.length) h+='<div class="ag-empty">Nenhum atrasado.</div>';
    atr.forEach(function(it){ h+=_agCalItemHtml(it); });
    return h+'</div>';
  }
  if(agDiaSel && A.valida(agDiaSel)){
    var info=dias[agDiaSel], rel=_agRelativo(agDiaSel,hoje);
    h+='<div class="agc-det-t">'+esc(A.rotuloDia(agDiaSel))+(rel?(' <span>· '+esc(rel)+'</span>'):'')+'</div>';
    if(info && info.itens.length){
      info.itens.forEach(function(it){ h+=_agCalItemHtml(it); });
    }else if(!itens.length){
      h+='<div class="ag-empty">Nenhum compromisso nos estudos ativos.<br>As aplicações e avaliações dos estudos aparecem aqui.</div>';
    }else{
      h+='<div class="ag-empty">Nada marcado '+(agDiaSel===hoje?'para hoje':'neste dia')+'.</div>';
      var prox=null;
      itens.forEach(function(it){ if(!it.feito && it.iso>agDiaSel && (!prox || it.iso<prox.iso)) prox=it; });
      if(prox) h+='<button type="button" class="agc-prox" onclick="agDia(\''+prox.iso+'\')">Próximo: '+
        esc(_agCalRotulo(prox,true))+' · '+esc(A.rotuloDia(prox.iso))+' ›</button>';
    }
    return h+'</div>';
  }
  var chave=agMesVisto.ano+'-'+String(agMesVisto.mes).padStart(2,'0');
  var doMes=Object.keys(dias).filter(function(k){ return k.slice(0,7)===chave; }).sort();
  var n=doMes.reduce(function(s,k){ return s+dias[k].itens.length; },0);
  h+='<div class="agc-det-t">Neste mês'+(n?(' <span>· '+n+' '+(n>1?'compromissos':'compromisso')+'</span>'):'')+'</div>';
  if(!doMes.length) h+='<div class="ag-empty">Nada marcado neste mês.</div>';
  doMes.forEach(function(k){
    h+='<div class="agc-det-dia">'+esc(A.rotuloDia(k))+'</div>';
    dias[k].itens.forEach(function(it){ h+=_agCalItemHtml(it); });
  });
  return h+'</div>';
}
function agMes(delta){
  var A=window.AgendaCore; if(!A) return;
  var base=agMesVisto||A.mesDe(todayISO());
  agMesVisto=A.mesVizinho(base.ano,base.mes,delta);
  /* Mês novo, nenhum dia escolhido: embaixo aparece o mês inteiro. */
  agDiaSel=null;
  renderAgenda();
}
function agMesHoje(){
  var A=window.AgendaCore; if(!A) return;
  var hoje=todayISO();
  agMesVisto=A.mesDe(hoje); agDiaSel=hoje;
  renderAgenda();
}
function agDia(iso){
  var A=window.AgendaCore; if(!A) return;
  if(iso==='atrasados'){ agDiaSel=(agDiaSel==='atrasados')?null:'atrasados'; renderAgenda(); return; }
  if(!A.valida(iso)) return;
  /* Tocar de novo no dia escolhido devolve o mês inteiro. Dia de outro mês
     (as pontas cinzas da grade) leva a grade para aquele mês. */
  if(agDiaSel===iso){ agDiaSel=null; renderAgenda(); return; }
  agDiaSel=iso; agMesVisto=A.mesDe(iso);
  renderAgenda();
}
/* Abre a agenda já no dia pedido — é por aqui que o painel HOJE (a faixa da
   semana, o "próximo") leva para o calendário. */
function abrirAgendaNoDia(iso){
  var A=window.AgendaCore;
  if(A && A.valida(iso)){ agMesVisto=A.mesDe(iso); agDiaSel=iso; agModo='mes'; }
  _agAbrirQuadro();
}
function closeAgendaAndOpen(qid,sid,avid){
  agO=false;
  var _p=document.getElementById("agendaPanel"); if(_p) _p.classList.remove("open");
  closeToday();
  if(avid)quickRegisterAvaliacao(qid,sid,'',avid);
  else if(sid)openStudyDetail(qid,sid);
  else showD(qid);
}
function updateAgendaBadge(){
  var events=allUpcomingEvents(7);
  var urgent=events.filter(function(e){return e.diff<=2}).length;
  /* visita semanal de BBCH das quadras acompanhadas, na mesma regra (até 2 dias) */
  urgent+=_acompVisitasAte(2).length;
  var badge=document.getElementById("agendaBadge");
  if(!badge) return;
  badge.textContent = urgent>0 ? String(urgent) : '';
  badge.style.display = urgent>0 ? 'inline-block' : 'none';
}
