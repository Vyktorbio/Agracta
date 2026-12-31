/* AGRACTA — PAINEL "HOJE", ATALHO DE REGISTRO E BUSCA
 *
 * Tirado do app.js na versão 493, sem mudar o corpo de nenhuma função.
 * Aqui mora o que leva o técnico direto ao trabalho do dia: o painel "Hoje"
 * (o que vence, com o clima e o guia da parcela), o atalho de registro em
 * dois toques (aplicação e avaliação), a busca de quadras e estudos, os
 * botões "Hoje" e busca colocados na barra do topo e o número de
 * pendências no botão "Hoje".
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e um temporizador
 * vazio; não lê o aparelho.
 */

/* ============ PAINEL "HOJE" ============ */

function openToday(){
  /* um popup de nota aberto no mapa ficava por cima do painel */
  try{ if(typeof _map!=='undefined'&&_map) _map.closePopup(); }catch(e){}
  agO=false;
  var p=document.getElementById("agendaPanel"); if(p) p.classList.remove("open");
  var o=document.getElementById("todayOvl");
  o.classList.remove("ag-quadro");
  renderToday();
  o.classList.add("open");
  if(window.agNavegacao)window.agNavegacao(o,1,closeToday,true);
  try{ o.scrollTop=0; }catch(e){}
}

function closeToday(){
  var o=document.getElementById("todayOvl");
  if(o){ o.classList.remove("open"); o.classList.remove("ag-quadro"); }
  agO=false;
  var p=document.getElementById("agendaPanel"); if(p) p.classList.remove("open");
}

function collectTodayEvents(windowDays, incluirDispensados){
  /* Retorna todos os eventos que estão hoje, atrasados ou dentro da janela */
  var out=[];
  var now=today0();
  /* ZERO É ZERO. Era `windowDays||1`, e o 0 virava 1: o selo do botão HOJE
     ("só hoje + atrasados") contava também o que é de amanhã. Só a falta do
     argumento vale 1, que é o que os chamadores antigos esperam. */
  var limit=(typeof windowDays==='number' && !isNaN(windowDays))?windowDays:1;
  Object.keys(data).forEach(function(qid){
    /* Mesma regra do mapa e da agenda: ensaio encerrado nao gera mais evento.
       Sem isto o "HOJE" contava avaliacao de estudo terminado e o botao ficava
       vermelho por um atraso que ninguem vai lancar — a mesma urgencia
       inventada que aparecia na bolinha da quadra. */
    estudosAtivos(qid).forEach(function(study){
      study=normalizeStudy(study);
      var evs=studyEventsV2(study);
      evs.forEach(function(ev){
        if(ev.realizada)return;
        var _disp=_agEstaDispensado(study,ev);
        if(_disp && !incluirDispensados) return;
        var diff=daysBetween(now,ev.date);
        if(diff<=limit){
          out.push({qid:qid,study:study,ev:ev,diff:diff,dispensado:_disp});
        }
      });
    });
  });
  /* Ordena: atrasados primeiro, depois hoje, depois próximos */
  out.sort(function(a,b){return a.diff-b.diff});
  return out;
}

/* O PAINEL DO DIA.
   Pedido de uso: "um dashboard no hoje, de hoje mesmo — o que tem pra hoje de
   verdade". O painel antigo era uma lista de cartões dos próximos três dias com
   três números em cima; o "hoje" se perdia no meio do "depois".
   Agora a tela responde, de cima para baixo, o que se pergunta de manhã:
     · como está a semana         — a faixa de sete dias, com as bolinhas da agenda
     · quanto tem                 — atrasados, hoje e os próximos sete dias
     · o que fazer agora          — o atrasado e o de hoje, com o atalho de cada um
     · o que separar para amanhã  — inclusive o aviso de estoque da aplicação
     · o que já saiu hoje         — o que foi registrado ao longo do dia
   O que é de depois mora na agenda, a um toque: a faixa e o "próximo" levam até
   ela já no dia certo. */
function renderToday(){
  var pnl=document.getElementById("todayPnl");
  if(!pnl) return;
  var A=window.AgendaCore, hoje=todayISO();
  /* "Para fazer hoje" é o de hoje E o atrasado: aplicação que devia ter
     acontecido e não aconteceu não deixa de ser trabalho do dia por envelhecer. */
  var paraHoje=collectTodayEvents(0, agVerDispensados);
  var amanha=collectTodayEvents(1, agVerDispensados).filter(function(e){ return e.diff===1; });
  var itens=A?agCalItens(agVerDispensados):[];
  var R=A?A.resumo(itens,hoje):null;
  var atrasados=paraHoje.filter(function(e){ return e.diff<0; }).length;
  var deHoje=paraHoje.length-atrasados;
  /* A visita semanal de BBCH conta junto: é trabalho de campo do dia como os outros. */
  itens.forEach(function(it){ if((it.tipo!=='acomp'&&it.tipo!=='tarefa')||it.feito) return; if(it.iso<hoje) atrasados++; else if(it.iso===hoje) deHoje++; });

  var h=_agCabecaHtml('hoje');

  /* A semana em faixa, com as MESMAS bolinhas da agenda. Tocar num dia abre a
     agenda naquele dia. */
  if(A){
    h+='<div class="hj-faixa" role="list" aria-label="Hoje e os próximos seis dias">';
    A.faixa(hoje,itens,7).forEach(function(d){
      var falar=A.rotuloDia(d.iso)+(d.hoje?' (hoje)':'')+': '+
        (d.pendentes?(d.pendentes+' pendente'+(d.pendentes>1?'s':'')):'nada pendente')+
        (d.feitos?(', '+d.feitos+' feito'+(d.feitos>1?'s':'')):'');
      h+='<button type="button" role="listitem" class="hj-dia'+(d.hoje?' hoje':'')+'" onclick="hojeAbrirDia(\''+d.iso+'\')" aria-label="'+esc(falar)+'">'+
         '<span class="hj-sigla">'+d.sigla+'</span><span class="hj-n">'+d.dia+'</span>'+
         '<span class="agc-pts">'+d.pontos.map(function(p){ return '<i class="agc-pt '+p+'"></i>'; }).join('')+'</span></button>';
    });
    h+='</div>';
  }

  /* Os números do dia. O terceiro é a semana que vem pela frente — "amanhã"
     sozinho escondia a quinta-feira com três avaliações. */
  var adiante=R?R.semana:amanha.length;
  h+='<div class="today-summary">';
  h+='<div class="today-sum-item '+(atrasados>0?"urgent":"")+'"><div class="today-sum-n">'+atrasados+'</div><div class="today-sum-l">atrasado'+(atrasados!==1?'s':'')+'</div></div>';
  h+='<div class="today-sum-item '+(deHoje>0?"today":"")+'"><div class="today-sum-n">'+deHoje+'</div><div class="today-sum-l">hoje</div></div>';
  h+='<div class="today-sum-item '+(adiante>0?"soon":"")+'"><div class="today-sum-n">'+adiante+'</div><div class="today-sum-l">'+(R?'próx. 7 dias':'amanhã')+'</div></div>';
  h+='</div>';

  /* Minhas tarefas: o que é desta pessoa (modulos/gestao-trabalho.js). */
  if(typeof gestaoHojeHtml==='function'){ try{ h+=gestaoHojeHtml(); }catch(e){} }

  var _nD=_agTotalDispensados(), _escondidos=(_nD && !agVerDispensados);
  h+='<div class="today-section-title">Para fazer hoje'+(paraHoje.length?(' ('+paraHoje.length+')'):'')+'</div>';
  if(!paraHoje.length){
    var _temAcV=itens.some(function(it){ return (it.tipo==='acomp'||it.tipo==='tarefa') && !it.feito && it.iso<=hoje; });
    h+='<div class="hj-livre"><div class="hj-livre-t">✓ '+(_escondidos?'Nenhum lembrete ativo para hoje.':(_temAcV?'Nada pendente nos estudos hoje.':'Nada pendente para hoje.'))+'</div>';
    if(R && R.proximo){
      h+='<button type="button" class="hj-prox" onclick="hojeAbrirDia(\''+R.proximo.iso+'\')">Próximo: '+
         esc(_agCalRotulo(R.proximo,true))+' · '+esc(A.rotuloDia(R.proximo.iso))+' ›</button>';
    }else if(!_escondidos){
      h+='<div class="hj-livre-s">Nenhum compromisso marcado nos estudos ativos.</div>';
    }
    if(_escondidos) h+='<div class="hj-livre-s">Há '+_nD+' lembrete'+(_nD>1?'s dispensados':' dispensado')+' — o botão no fim da tela mostra.</div>';
    h+='</div>';
  }else{
    h+='<div class="today-list">'+paraHoje.map(function(e){ return renderTodayCard(e); }).join('')+'</div>';
  }

  /* Visita semanal de BBCH das quadras acompanhadas: o que venceu e o de hoje. */
  var _acV=itens.filter(function(it){ return it.tipo==='acomp' && !it.feito && it.iso<=hoje; })
                .sort(function(x,y){ return x.iso<y.iso?-1:(x.iso>y.iso?1:0); });
  if(_acV.length){
    h+='<div class="today-section-title">BBCH das quadras ('+_acV.length+')</div><div class="hj-feitos">';
    _acV.forEach(function(it){
      var d=data[it.qid]||{}, st=estadioQuadra(it.qid);
      h+='<button type="button" class="hj-feito hj-acomp'+(it.iso<hoje?' atrasada':'')+'" onclick="agAbrirAcomp(\''+esc(_avCroquiEscJs(it.qid))+'\')">'+
         '<span class="hj-ok" aria-hidden="true">'+(it.iso<hoje?'!':'○')+'</span><span class="hj-feito-t"><b>'+esc(quadraNome(it.qid))+' · registrar BBCH</b>'+
         '<small>'+esc([d.cultura, st&&st.s?('esperado '+st.s+(st.l?' '+st.l:'')):'', it.iso<hoje?('atrasada '+(-it.diff)+' '+_nP(-it.diff,'dia','dias')):'hoje'].filter(Boolean).join(' · '))+'</small></span></button>';
    });
    h+='</div>';
  }

  var _nAc=(typeof _notasPedindoAcao==='function')?_notasPedindoAcao():[];
  if(_nAc.length){
    h+='<div class="today-section-title">Notas de campo pedindo aplicação ('+_nAc.length+')</div><div class="hj-feitos">';
    _nAc.forEach(function(n){
      h+='<button type="button" class="hj-feito" onclick="irParaNota(\''+esc(_avCroquiEscJs(n.id))+'\')">'+
         '<span class="hj-ok" aria-hidden="true">!</span><span class="hj-feito-t"><b>'+esc(n.titulo||'Nota de campo')+'</b>'+
         '<small>'+esc([n.quadraId?quadraNome(n.quadraId):'', isoToBR(n.criadoEm)||'', n.severidade?('severidade '+({baixa:'baixa',media:'média',alta:'alta'}[n.severidade]||n.severidade)):''].filter(Boolean).join(' · '))+'</small></span></button>';
    });
    h+='</div>';
  }

  /* AMANHÃ: o que se separa hoje para não faltar amanhã. */
  if(amanha.length){
    h+='<div class="today-section-title">Amanhã ('+amanha.length+')</div>';
    h+='<div class="today-list">'+amanha.map(function(e){ return renderTodayCard(e); }).join('')+'</div>';
  }

  /* FEITO HOJE: o que saiu da lista de cima ao longo do dia. Aplicação pela data
     em que foi registrada; avaliação quando a grade fechou. */
  var feitos=itens.filter(function(it){ return it.feito && it.iso===hoje; });
  if(feitos.length){
    h+='<div class="today-section-title">Feito hoje ('+feitos.length+')</div><div class="hj-feitos">';
    feitos.forEach(function(it){
      if(it.tipo==='acomp'){
        h+='<button type="button" class="hj-feito" onclick="closeToday();showD(\''+esc(_avCroquiEscJs(it.qid))+'\')">'+
           '<span class="hj-ok" aria-hidden="true">✓</span><span class="hj-feito-t"><b>'+esc(_agCalRotulo(it))+'</b>'+
           '<small>'+esc(quadraNome(it.qid))+(it.reg&&it.reg.user?' · '+esc(it.reg.user):'')+'</small></span></button>';
        return;
      }
      h+='<button type="button" class="hj-feito" onclick="goToStudy(\''+esc(_avCroquiEscJs(it.qid))+'\',\''+esc(_avCroquiEscJs(it.study.id))+'\')">'+
         '<span class="hj-ok" aria-hidden="true">✓</span><span class="hj-feito-t"><b>'+esc(_agCalRotulo(it))+'</b>'+
         '<small>'+esc(quadraNome(it.qid))+' · '+esc(it.study.codigo||it.study.nome||'')+'</small></span></button>';
    });
    h+='</div>';
  }

  /* Rodapé: a faxina dos lembretes — a ação mais rara, por último. O mês
     inteiro está na aba Calendário, logo acima. */
  h+='<div class="hj-rodape">';
  var _pend3=collectTodayEvents(3).length;
  if(_pend3 || _nD){
    h+='<div class="ag-acoes">';
    /* O mesmo rótulo limpava 3 dias aqui e 30 na lista, com números diferentes. */
    if(_pend3) h+='<button class="ag-acao" onclick="agLimparHoje()">Limpar lembretes dos próximos 3 dias ('+_pend3+')</button>';
    if(_nD) h+='<button class="ag-acao ag-acao-alt" onclick="agToggleDispensados()">'+(agVerDispensados?'Ocultar':'Ver')+' dispensados ('+_nD+')</button>';
    h+='</div>';
  }
  /* O aviso no celular do que vence no dia (modulos/aviso-celular.js). */
  if(typeof avisoCelularBotaoHtml==='function'){ try{ h+='<div class="ag-acoes hj-aviso-linha">'+avisoCelularBotaoHtml()+'</div>'; }catch(e){} }
  h+='</div>';

  pnl.innerHTML=h;
}
/* Da faixa da semana (ou do "próximo") para a agenda, já no dia tocado. */
function hojeAbrirDia(iso){
  abrirAgendaNoDia(iso);
}
/* O tempo de agora: a mesma leitura do mostrador do mapa, que o HOJE, em tela
   cheia, cobre. Não busca nada — sem leitura recente, a linha não aparece, e a
   fonte vai escrita ao lado, para medição de estação não se passar por previsão. */
function _hojeClimaHtml(){
  var c=(typeof _climaChipUltimo!=='undefined')?_climaChipUltimo:null;
  if(!c || !(Date.now()-c.em<2*3600e3)) return '';
  var p=[];
  if(c.temp!=null) p.push(String(c.temp).replace('.',',')+' °C');
  if(c.umidade!=null) p.push('UR '+c.umidade+' %');
  if(c.vento!=null) p.push('vento '+String(c.vento).replace('.',',')+' km/h');
  if(!p.length) return '';
  var fonte=c.estacao?('estação'+(c.lugar?(' '+c.lugar):'')):'previsão para o centro do mapa';
  return '<div class="hj-clima">'+(typeof ic==='function'?ic('weather',14):'')+
         '<span>'+esc(p.join(' · '))+'</span><small>'+esc(fonte+(c.hora?(' · '+c.hora):''))+'</small></div>';
}
/* Onde começar ou continuar uma avaliação: a primeira parcela que ainda deve
   leitura, na ordem de caminhada — o número da estaca, quando há randomização.
   É a mesma conta do "continuar de onde parou" da página do estudo. */
function _hojeGuiaParcela(e){
  var P=window.PendenciasCore;
  if(!P || !e || !e.ev || e.ev.type!=='eval') return null;
  var st=e.study, av=((st&&st.avaliacoes)||[]).find(function(a){ return a && a.id===e.ev.id; });
  if(!av) return null;
  try{
    var pend=P.parcelasPendentes(st,av,P.mapaParcelas(st));
    if(!pend.length) return null;
    var nome=String(P.nomeParcela(pend[0].info)||'').replace(/^parcela /,'');
    var comecou=!!(e.ev.progresso && e.ev.progresso.started), n=pend.length;
    var un=(typeof _ueNome==='function')?_ueNome(st,e.qid):'parcela', fem=(un!=='pote');
    return {parcela:pend[0].key, faltam:n,
            texto:(comecou?((n>1?'Faltam ':'Falta ')+n+' '+un+(n>1?'s':'')):(n+' '+un+(n>1?'s':'')+' para avaliar'))+
                  (nome?((comecou?(' — próxim'+(fem?'a':'o')+': '+un+' '):(fem?' — começa pela ':' — começa pelo '))+nome):'')+'.'};
  }catch(err){ return null; }
}

function renderTodayCard(e){
  var q=data[e.qid]||{};
  var cls='normal';
  var lbl='';
  if(e.diff<0){cls='urgent';lbl='Atrasado '+Math.abs(e.diff)+'d'}
  else if(e.diff===0){cls='today';lbl='HOJE'}
  else if(e.diff===1){cls='soon';lbl='Amanhã'}
  else{cls='normal';lbl='em '+e.diff+'d'}

  var typeName=e.ev.type==='apl'?
    ('Aplicação '+e.ev.idx+'/'+e.ev.total):
    /* Com o número: duas avaliações do mesmo estudo (uma atrasada, outra de
       hoje) saíam como dois cartões "Avaliação" iguais. */
    ('Avaliação'+(e.ev.idx?' '+e.ev.idx:'')+(e.ev.tipo?' — '+e.ev.tipo:''));
  var iconCls=e.ev.type==='apl'?'apl':'eval';

  var _k=esc(_avCroquiEscJs(_agEvKey(e.ev))), _sid=esc(_avCroquiEscJs(e.study.id)), _q=esc(_avCroquiEscJs(e.qid));
  var _btn = e.dispensado
    ? '<button class="ag-x ag-x-volta" title="Trazer o lembrete de volta" onclick="event.stopPropagation();agRestaurar(\''+_q+'\',\''+_sid+'\',\''+_k+'\')">&#8630;</button>'
    : '<button class="ag-x" title="Dispensar o lembrete (o evento segue pendente)" onclick="event.stopPropagation();agDispensar(\''+_q+'\',\''+_sid+'\',\''+_k+'\',\''+esc(_avCroquiEscJs(typeName))+'\')">&times;</button>';
  /* As duas coisas que o cartão sabia e não dizia: por qual parcela começar a
     avaliação, e se o estoque cobre a aplicação. Em funções à parte, e só se
     existirem — o cartão continua de pé sem elas. */
  var guia=(e.ev.type==='eval' && typeof _hojeGuiaParcela==='function')?_hojeGuiaParcela(e):null;
  var avisos=[];
  if(e.ev.type==='apl' && typeof estudoAvisosEstoque==='function'){ try{ avisos=estudoAvisosEstoque(e.study,e.qid)||[]; }catch(err){} }
  var h='<div class="today-card '+cls+(e.dispensado?' ag-dispensado':'')+'">';
  h+='<div class="today-card-head">';
  h+='<span class="today-card-badge '+iconCls+'">'+(e.ev.type==='apl'?'APL':'AV')+'</span>';
  h+='<span class="today-card-lbl">'+esc(lbl)+'</span>';
  h+=_btn;
  h+='</div>';
  h+='<div class="today-card-body" onclick="goToStudy(\''+_q+'\',\''+_sid+'\')">';
  /* Laboratório não tem cultura: a "Soja" que aparecia ali vinha do padrão. */
  var _hjLab=false; try{ _hjLab=isQuadraLab(e.qid); }catch(_e){}
  h+='<div class="today-card-quadra">'+esc(quadraNome(e.qid))+(_hjLab?'':' · '+esc(studyCultura(e.study,q)||"—"))+'</div>';
  h+='<div class="today-card-estudo">'+esc(e.study.codigo||"(sem código)")+'</div>';
  h+='<div class="today-card-evt">'+esc(typeName)+'</div>';
  if(e.ev.progresso){var pr=e.ev.progresso;h+='<div class="today-card-evt">'+(pr.total?pr.filled+' de '+pr.total+' valores completos':'Definir as variáveis da avaliação')+'</div>';}
  if(guia) h+='<div class="today-card-guia">'+esc(guia.texto)+'</div>';
  avisos.slice(0,2).forEach(function(a){ h+='<div class="today-card-aviso">'+esc(a.texto)+'</div>'; });
  /* De quem é (modulos/gestao-trabalho.js). */
  if(typeof gestaoCartaoHtml==='function'){ try{ h+=gestaoCartaoHtml(e.qid,e.study,e.ev); }catch(err){} }
  if(avisos.length>2) h+='<div class="today-card-aviso">e mais '+(avisos.length-2)+' aviso'+(avisos.length-2>1?'s':'')+' de estoque no estudo.</div>';
  h+='</div>';
  h+='<div class="today-card-actions">';
  if(e.ev.type==='apl'){
    h+='<button class="today-card-quick" onclick="quickRegisterAplicacao(\''+_q+'\',\''+_sid+'\')">Registrar aplicação</button>';
  }else{
    h+='<button class="today-card-quick" onclick="quickRegisterAvaliacao(\''+esc(_avCroquiEscJs(e.qid))+'\',\''+esc(_avCroquiEscJs(e.study.id))+'\',\''+esc(_avCroquiEscJs(e.ev.tipo||""))+'\',\''+esc(_avCroquiEscJs(e.ev.id||""))+'\''+
       (guia?(',\''+esc(_avCroquiEscJs(guia.parcela))+'\''):'')+')">'+(e.ev.progresso&&e.ev.progresso.started?'Continuar avaliação':'Abrir avaliação')+'</button>';
  }
  h+='</div>';
  h+='</div>';
  return h;
}

function goToStudy(qid,sid){
  closeToday();
  openStudyDetail(qid,sid);
}

/* ============ ATALHO RÁPIDO DE REGISTRO (2 toques) ============ */
/* Direto do painel Hoje: clica no botão, abre modal pré-preenchido com data de hoje */

function quickRegisterAplicacao(qid,sid){
  curV=qid;curSid=sid;
  var q=data[qid],study=(q.estudos||[]).find(function(s){return s.id===sid});
  if(!study)return;
  normalizeStudy(study);
  closeToday();
  openStudyEditAplicacao("__new__");
}

/* `parcela` (opcional): a grade abre JÁ nela — é o "continuar de onde parou"
   do cartão do HOJE. Sem ela, abre como sempre abriu. */
function quickRegisterAvaliacao(qid,sid,tipoSugerido,avid,parcela){
  curV=qid;curSid=sid;
  var q=data[qid],study=((q||{}).estudos||[]).find(function(s){return s.id===sid});
  if(!study)return;
  if(estudoFinalizado(study)){openStudyDetail(qid,sid);return;}
  if(avid && !(study.avaliacoes||[]).some(function(a){return a.id===avid;})){
    _stxToast('Esta avaliação não está mais no estudo. Confira a agenda atual.');return;
  }
  normalizeStudy(study);
  closeToday();
  openStudyEditAvaliacao(avid||"__new__",tipoSugerido,false,(avid&&parcela)?parcela:'');
}

/* ============ BUSCA ============ */

function openSearch(){
  var host=document.getElementById("searchOvl");
  host.classList.add("open");
  if(window.agNavegacao)window.agNavegacao(host,-1,closeSearch,true);
  setTimeout(function(){
    var inp=document.getElementById("searchInput");
    if(inp)inp.focus();
  },100);
  renderSearchResults("");
}

function closeSearch(){
  document.getElementById("searchOvl").classList.remove("open");
}

var _searchTimer=null;
function onSearchInput(){
  clearTimeout(_searchTimer);
  _searchTimer=setTimeout(function(){
    var v=document.getElementById("searchInput").value;
    renderSearchResults(v);
  },150);
}

function renderSearchResults(query){
  /* Traço, barra e espaço valem o mesmo: "usuário 1" acha TESTE-USUARIO-1. */
  var junta=function(t){ return normStr(t).replace(/[\s\-_\/.]+/g,' ').trim(); };
  var nomeLocal=function(qid){ try{ var l=LOCAIS&&QLOCAL&&LOCAIS[QLOCAL[qid]]; return (l&&l.nome)||''; }catch(e){ return ''; } };
  var q=junta(query);
  var results=[];
  Object.keys(data).sort().forEach(function(qid){
    /* Chaves internas guardam configuração, auditoria e ISMS — nunca são quadras. */
    if(String(qid).indexOf('__')===0) return;
    var d=data[qid]||{};
    var score=0;
    var matches=[];
    if(!q) score=1;
    if(q&&junta(quadraNome(qid)).indexOf(q)>=0){score+=10;matches.push("quadra")}
    if(q&&junta(getCulturas(d).map(function(c){return c.cultura;}).join(" ")).indexOf(q)>=0){score+=5;matches.push("cultura")}
    /* Especialidade do laboratório: "fitopatologia" achava só o lab que tinha
       a palavra no nome; o misto e os estudos dele ficavam de fora. */
    var _labHit=false; try{ _labHit=!!(q&&isQuadraLab(qid)&&junta(quadraLabRotulo(qid)).indexOf(q)>=0); }catch(e){}
    if(q&&junta(getCulturas(d).map(function(c){return c.cultivar;}).join(" ")).indexOf(q)>=0){score+=3;matches.push("cultivar")}
    /* o lab aparece; os estudos dele entram só pela área de cada um (abaixo) */
    if(score>0||_labHit) results.push({qid:qid,d:d,matches:_labHit?matches.concat("laboratório"):matches,score:score+(_labHit?4:0),type:"quadra"});
    (d.estudos||[]).forEach(function(s){
      s=normalizeStudy(s);
      var _ocultos=[];
      var _tratNomeSeg=function(t){
        try{
          if(typeof tratExportado==='function'){ var ex=tratExportado(s,t); if(ex&&ex.cego){ if(t.produto&&t.produto!==ex.nome) _ocultos.push(t.produto); return ex.nome; } return ex.nome; }
          if(typeof tratProdutoNome==='function') return tratProdutoNome(t,!!(s&&s.finalizacao));
        }catch(e){}
        return (t&&t.produto)||'';
      };
      if(!(s&&s.finalizacao)&&typeof ITENS!=='undefined'&&ITENS){
        (s.tratamentos||[]).forEach(function(t){
          if(!t) return;
          var _ids=[];
          if(t.itemId) _ids.push(t.itemId);
          (t.componentes||[]).forEach(function(c){ if(c&&c.itemId) _ids.push(c.itemId); });
          _ids.forEach(function(id){ var it=ITENS[id]; if(it&&it.codigoCego){ if(it.nome) _ocultos.push(it.nome); if(it.ativos) _ocultos.push(it.ativos); } });
        });
      }
      var trat=(s.tratamentos||[]).map(function(t){return [t.id,_tratNomeSeg(t),t.dose,t.volume,t.obs].join(' ');}).join(' ');
      /* Também alvo, local, pessoas e datas (dd/mm): "lagarta", "rio claro",
         "Souza" e "09/12" não achavam nada (uso 2, #60). */
      var _loc=nomeLocal(qid);
      var _pes=[]; try{ (s.aplicacoes||[]).forEach(function(a){ var c=a&&a.condicoes; if(c&&c.aplicador) _pes.push(c.aplicador); }); (s.audit||[]).forEach(function(e){ if(e&&e.user) _pes.push(e.user); }); if(s.responsavel) _pes.push(s.responsavel); if(s.protocolo&&s.protocolo.diretor) _pes.push(s.protocolo.diretor); }catch(e){}
      var _datas=[]; try{ [s.dataInicio].concat((s.aplicacoes||[]).map(function(a){return a&&a.data;}),(s.avaliacoes||[]).map(function(a){return a&&a.data;})).forEach(function(d){ if(d){ _datas.push(isoToBR(d)); } }); }catch(e){}
      var _area=''; try{ if(isQuadraLab(qid)) _area='Laboratório'; }catch(e){}
      var stxt=junta([s.codigo,s.nome,s.descricao,s.tipo,s.tipoEstudo,_area,s.alvo,s.alvoSci,(s.protocolo||{}).alvo,quadraNome(qid),_loc,trat,_pes.join(' '),_datas.join(' ')].join(' '));
      _ocultos.forEach(function(o){ var oj=junta(o); if(oj) stxt=stxt.split(oj).join(' '); });
      var acha=!!q&&stxt.indexOf(q)>=0;
      var hit=!q || acha || score>0;
      if(hit){
        results.push({qid:qid,d:d,s:s,matches:["estudo"],score:score+(acha?8:0),type:"estudo"});
      }
    });
  });
  if(q) results.sort(function(a,b){ return (b.score||0)-(a.score||0) || String(a.qid).localeCompare(String(b.qid)); });

  var h='';
  if(results.length===0){
    h='<div class="search-empty">Nenhum resultado para "'+esc(query)+'"</div>';
  }else{
    h='<div class="search-count">'+results.length+' resultado'+(results.length!==1?'s':'')+'</div><div class="search-list">';
    results.forEach(function(r){
      if(r.type==="quadra"){
        h+='<div class="search-item" onclick="jumpToQuadra(\''+_jsArg(r.qid)+'\')">';
        h+='<div class="search-item-head">';
        h+='<span class="search-item-id">'+esc(quadraNome(r.qid))+'</span>';
        var _tg=r.d.cultura||((typeof isQuadraLab==='function'&&isQuadraLab(r.qid))?'Laboratório':''); if(_tg)h+='<span class="search-item-tag">'+esc(_tg)+'</span>';
        h+='</div>';
        /* A1 e Labin existem em mais de um local. */
        var _lq=nomeLocal(r.qid); if(_lq)h+='<div class="search-item-sub">'+esc(_lq)+'</div>';
        if(r.d.cultivar)h+='<div class="search-item-sub">'+esc(r.d.cultivar)+'</div>';
        var nEst=(r.d.estudos||[]).length;
        if(nEst>0)h+='<div class="search-item-meta">'+nEst+' estudo'+(nEst!==1?'s':'')+'</div>';
        h+='</div>';
      }else{
        h+='<div class="search-item estudo" onclick="jumpToStudy(\''+_jsArg(r.qid)+'\',\''+_jsArg(r.s.id)+'\')">';
        h+='<div class="search-item-head">';
        h+='<span class="search-item-id">'+esc(r.s.codigo||"(sem código)")+'</span>';
        h+='<span class="search-item-tag">'+esc(quadraNome(r.qid))+'</span>';
        h+='</div>';
        var _le=nomeLocal(r.qid); if(_le)h+='<div class="search-item-meta">'+esc(_le)+'</div>';
        if(r.s.descricao)h+='<div class="search-item-sub">'+esc(_cortaPalavra(r.s.descricao,70))+'</div>';
        h+='</div>';
      }
    });
    h+='</div>';
  }

  document.getElementById("searchResults").innerHTML=h;
}

function jumpToQuadra(qid){
  closeSearch();
  showD(qid);
}

function jumpToStudy(qid,sid){
  closeSearch();
  openStudyDetail(qid,sid);
}


/* Local (fazenda) de uma quadra, com nome legível. Nasceu na Central de ensaios,
   que saiu na 20a publicação; a ficha de execução do estudo continua usando. */
function _studyPanelLocal(qid){
  try{ ensureLocais(); }catch(e){}
  var lid=(typeof QLOCAL!=='undefined'&&QLOCAL&&QLOCAL[qid])||localAtivo||HOME_LOCAL;
  return {id:lid,nome:(typeof LOCAIS!=='undefined'&&LOCAIS&&LOCAIS[lid]&&LOCAIS[lid].nome)||'Sem local'};
}

/* ============ BOTÃO "HOJE" E BUSCA NO TOPO ============ */
/* Injeta os botões dentro da top-bar-right existente */
function injectTopbarButtons(){
  var tbr=document.querySelector(".top-bar-right");
  if(!tbr||document.getElementById("ec-tools"))return;
  /* O botão Hoje saiu: o Agenda (index.html) abre no Hoje e leva o selo do dia.
     Qualquer outro botão da barra fecha a tela da Agenda. */
  if(!tbr.__fechaHoje){ tbr.__fechaHoje=true; tbr.addEventListener('click',function(ev){
    var b=ev.target&&ev.target.closest&&ev.target.closest('button'); if(!b||b.classList.contains('btn-today')) return;
    try{ closeToday(); }catch(e){}
    try{ if(typeof _map!=='undefined'&&_map) _map.closePopup(); }catch(e){}
  },true); }
  var btnBusca=document.createElement("button");
  btnBusca.className="btn-sm btn-search";
  btnBusca.innerHTML=ic('search',18)+'<span class="tb-nav-label">Buscar</span>';
  btnBusca.setAttribute("aria-label","Buscar");
  btnBusca.onclick=openSearch;
  /* Este atalho era um segundo painel de estudos, com filtros próprios, e
     concorria com a aba Estudos do Conhecimento sem oferecer o dossiê: nem
     gráficos, nem a vista do campo, nem estatística. Duas listas de estudo com
     poderes diferentes ensinam a pessoa a procurar no lugar errado.
     Agora ele abre o Conhecimento direto na aba Estudos — mesma posição na
     barra, mesmo gesto, e de lá se chega a tudo. Criar estudo não passava por
     aqui: continua no "+ ADICIONAR" de dentro da quadra. */
  var btnConhec=document.createElement("button");
  btnConhec.className="btn-sm btn-studies";
  btnConhec.innerHTML=ic('sheet',18)+'<span class="tb-nav-label">Resultados</span>';
  btnConhec.setAttribute("aria-label","Análise de resultados");
  btnConhec.onclick=function(){
    if(typeof abrirConhecimento==='function')abrirConhecimento({aba:'estudos'});
    else if(typeof _stxToast==='function')_stxToast('O Conhecimento não carregou neste aparelho. Abra de novo com conexão.');
  };
  btnConhec.id='agResultados';
  var catalogo=document.createElement('button');
  catalogo.className='btn-sm';
  catalogo.id='ec-launch';
  catalogo.innerHTML=ic('leaf',18)+'<span class="tb-nav-label">Estudos</span>';
  catalogo.onclick=function(){ window.abrirEstudosCampo(); };
  var auxiliares=document.createElement('div');
  auxiliares.id='ec-tools';
  auxiliares.appendChild(btnBusca);
  tbr.parentNode.appendChild(auxiliares);
  var clima=document.createElement('button');
  clima.id='ec-weather';
  clima.className='btn-sm';
  clima.innerHTML=ic('weather',18)+'<span class="tb-nav-label">Clima</span>';
  clima.onclick=function(){if(typeof abrirClimaPagina==='function')abrirClimaPagina();else toggleClima();};
  tbr.appendChild(clima);
  var paisagem=document.createElement('div');
  paisagem.className='ec-scene';
  paisagem.setAttribute('aria-hidden','true');
  paisagem.innerHTML='<span class="ec-image" style="--x:0%;--y:100%"></span>';
  tbr.appendChild(paisagem);
  tbr.appendChild(catalogo);
  tbr.appendChild(btnConhec);
}

/* Visitas semanais de BBCH com data até daqui a `ate` dias: [{qid, diff}]. */
function _acompVisitasAte(ate){
  var out=[];
  try{ var _AC=_acompCore(); if(_AC) Object.keys(data).forEach(function(qid){ if(qid==='__config') return; var px=acompProximaVisita(qid); if(!px) return; var df=_AC.dias(todayISO(),px); if(df<=ate) out.push({qid:qid,diff:df}); }); }catch(e){}
  return out;
}
function updateTodayBadge(){
  var el=document.getElementById("todayBadge");
  if(!el)return;
  /* só hoje + atrasados; a visita de BBCH da quadra também está na tela Hoje */
  var events=collectTodayEvents(0).concat(_acompVisitasAte(0));
  el.textContent=events.length;
  el.style.setProperty('display', events.length>0?'inline-flex':'none', 'important'); /* sem "HOJE 0" */
  var btn=el.parentElement;
  if(btn){
    btn.classList.remove("has-urgent","has-today");
    if(events.length>0){
      var hasOverdue=events.some(function(e){return e.diff<0});
      btn.classList.add(hasOverdue?"has-urgent":"has-today");
    }
  }
  /* O selo muda quando a lista muda: o texto do aviso no celular acompanha. */
  if(typeof avisoCelularAgendar==='function'){ try{ avisoCelularAgendar(); }catch(e){} }
}
