/* AGRACTA — GESTÃO DO TRABALHO E TAREFAS POR PESSOA
 *
 * A tela e o armazenamento; o motor é vendor/gestao-core.js (lá estão o que
 * mora onde, quem pode o quê e por quê).
 *
 *   Menu → Trabalho → Gestão do trabalho  (supervisor ou acima): resumo,
 *     prazos, andamento dos estudos e pendências, com filtro por pessoa,
 *     local e tipo de quadra.
 *   Menu → Trabalho → Minhas tarefas  (todo mundo): o que é seu, o que está
 *     sem dono (o técnico pega para si) e tarefa avulsa nova.
 *   No HOJE: a linha "Minhas tarefas" e, em cada cartão, de quem é.
 *   Na AGENDA (lista): filtro por pessoa e, em cada item, de quem é.
 *   No ESTUDO: o bloco "Equipe" (responsável, quem faz cada aplicação e
 *     avaliação, tarefas avulsas do estudo).
 *
 * TAREFAS AVULSAS: coleção global `tarefas`, um documento por tarefa, como as
 * fichas de equipamento (firebase-sync.js, modulos/sync-mescla.js). Não se
 * apagam: concluem ou cancelam, com o histórico na própria tarefa.
 *
 * Script clássico, carregado antes do app.js. Ao carregar só define funções.
 */

var TAREFAS_KEY='agracta-tarefas-v1', TAREFASTS_KEY='agracta-tarefas-ts-v1', GT_MEMBROS_KEY='agracta-gestao-membros';
var TAREFAS=null, TAREFAS_TS=null;

function ensureTarefas(){
  if(!TAREFAS){ try{ TAREFAS=JSON.parse(localStorage.getItem(TAREFAS_KEY)||'{}')||{}; }catch(e){ TAREFAS={}; } }
  if(!TAREFAS_TS){ try{ TAREFAS_TS=JSON.parse(localStorage.getItem(TAREFASTS_KEY)||'{}')||{}; }catch(e){ TAREFAS_TS={}; } }
  return TAREFAS;
}
function saveTarefas(){
  try{ localStorage.setItem(TAREFAS_KEY, JSON.stringify(TAREFAS||{})); }catch(e){ window._agractaLocalAtrasado=true; }
  try{ localStorage.setItem(TAREFASTS_KEY, JSON.stringify(TAREFAS_TS||{})); }catch(e){ window._agractaLocalAtrasado=true; }
}
function tarefasLista(){
  ensureTarefas();
  return Object.keys(TAREFAS).map(function(id){ return TAREFAS[id]; }).filter(function(t){ return t && t.id; });
}
function _gtGuardarTarefa(t){
  ensureTarefas();
  TAREFAS[t.id]=t; TAREFAS_TS[t.id]=Math.max(Number(t._ts)||0, Number(TAREFAS_TS[t.id])||0);
  saveTarefas();
  try{ if(typeof save==='function') save(); }catch(e){}
  try{ if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }catch(e){}
}

/* ---- quem está usando ------------------------------------------------- */
function _gtEu(){ try{ return String((_authUser&&_authUser.email)||'').trim().toLowerCase(); }catch(e){ return ''; } }
function _gtPapel(){ try{ return (window.AgractaPapeis&&window.AgractaPapeis.papel())||'tecnico'; }catch(e){ return 'tecnico'; } }
function _gtAgora(){ try{ return _agoraTS(); }catch(e){ return Date.now(); } }
function _gtHoje(){ try{ return todayISO(); }catch(e){ return new Date().toISOString().slice(0,10); } }
function _gtAutor(){
  var nome=''; try{ nome=_currentUserName()||''; }catch(e){}
  return {por:_gtEu(), nome:nome, em:new Date(_gtAgora()).toISOString()};
}
function _gtPodeAtribuir(){ return !!(window.GestaoCore && GestaoCore.podeAtribuir(_gtPapel())); }
function _gtPodeVerPainel(){ return !!(window.GestaoCore && GestaoCore.podeVerPainel(_gtPapel())); }
function _gtJs(v){ return esc(_avCroquiEscJs(String(v==null?'':v))); }

/* ---- pessoas: o cadastro de membros, uma leitura de vez em quando -------- */
var _gtMembrosLendo=false;
function _gtMembrosCache(){ try{ var c=JSON.parse(localStorage.getItem(GT_MEMBROS_KEY)||'null'); return (c&&Array.isArray(c.lista))?c:null; }catch(e){ return null; } }
function _gtAtualizarMembros(forcar){
  var c=_gtMembrosCache();
  if(_gtMembrosLendo || (!forcar && c && (Date.now()-(c.em||0))<10*60e3)) return;
  var db=null; try{ if(window.firebase&&firebase.apps&&firebase.apps.length&&_gtEu()) db=firebase.firestore(); }catch(e){}
  if(!db) return;
  _gtMembrosLendo=true;
  /* Uma leitura por membro, no máximo a cada dez minutos e só com a tela de
     gestão ou de tarefas aberta: não entra na sincronização. */
  db.doc('workspaces/agracta').collection('members').get().then(function(snap){
    var lista=[];
    snap.forEach(function(d){ var m=d.data()||{}; lista.push({email:String(m.email||d.id).toLowerCase(), nome:m.nome||'', papel:m.papel||'', active:m.active!==false}); });
    try{ localStorage.setItem(GT_MEMBROS_KEY, JSON.stringify({em:Date.now(), lista:lista})); }catch(e){}
    _gtMembrosLendo=false; _gtRepintar();
  }).catch(function(){ _gtMembrosLendo=false; });
}
function _gtPessoas(entrada){
  var C=window.GestaoCore; if(!C) return [];
  var base=((_gtMembrosCache()||{}).lista||[]).concat(window._perfisCache||[]);
  var eu=_gtEu(); if(eu) base.push({email:eu, nome:''});
  return C.pessoas(base, entrada||_gtEntrada()).map(function(p){
    if(!p.nome){ try{ p.nome=_nomeCadastradoPorEmail(p.email)||''; }catch(e){} }
    return p;
  });
}
function _gtNome(email, nome){
  if(nome) return nome;
  var n=''; try{ n=_nomeCadastradoPorEmail(email)||''; }catch(e){}
  if(!n){ var c=_gtMembrosCache(); var p=c&&c.lista.find(function(x){ return x.email===String(email||'').toLowerCase(); }); n=(p&&p.nome)||''; }
  return n||String(email||'');
}

/* ---- a entrada do motor, a partir dos estudos ativos -------------------- */
function _gtRotuloEvento(ev){
  return ev.type==='apl' ? ('Aplicação '+ev.idx+'/'+ev.total) : ('Avaliação'+(ev.idx?' '+ev.idx:'')+(ev.tipo?' — '+ev.tipo:''));
}
function _gtEntrada(){
  var C=window.GestaoCore, estudos=[];
  if(!C || typeof data==='undefined') return {estudos:[], tarefas:tarefasLista()};
  Object.keys(data).forEach(function(qid){
    if(qid==='__config') return;
    var ativos=[]; try{ ativos=estudosAtivos(qid); }catch(e){ return; }
    var localId=(typeof QLOCAL!=='undefined'&&QLOCAL&&QLOCAL[qid])||'';
    var local=(typeof LOCAIS!=='undefined'&&LOCAIS&&LOCAIS[localId]&&LOCAIS[localId].nome)||'';
    var lab=false; try{ lab=isQuadraLab(qid); }catch(e){}
    var quadra=qid; try{ quadra=quadraNome(qid); }catch(e){}
    ativos.forEach(function(st){
      st=normalizeStudy(st);
      var evs=[]; try{ evs=studyEventsV2(st); }catch(e){}
      estudos.push({
        qid:qid, sid:st.id, codigo:st.codigo||'', nome:st.nome||'', quadra:quadra, localId:localId, local:local, lab:lab,
        responsavel:C.responsavel(st),
        protocoloAprovado:!!(st.protocoloVivo&&st.protocoloVivo.status==='aprovado'),
        eventos:evs.map(function(ev){
          var k=_agEvKey(ev);
          return {chave:k, tipo:ev.type==='apl'?'apl':'aval', iso:fDIso(ev.date), rotulo:_gtRotuloEvento(ev),
                  realizada:!!ev.realizada, dispensado:_agEstaDispensado(st,ev), dono:C.donoDoEvento(st,k)};
        })
      });
    });
  });
  return {estudos:estudos, tarefas:tarefasLista()};
}

/* ---- gravar ------------------------------------------------------------- */
function _gtGravarEstudo(qid,sid,s,acao,detalhes){
  if(detalhes && typeof logStudyAuditInObject==='function') logStudyAuditInObject(s,acao,detalhes);
  s._ts=Math.max(_gtAgora(),(Number(s._ts)||0)+1);
  try{ save(); }catch(e){}
  try{ if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }catch(e){}
  _gtRepintar();
  try{ var o=document.getElementById('sdOvl'); if(o&&o.classList.contains('open')&&curSid===sid) openStudyDetail(qid,sid); }catch(e){}
}
function _gtRepintar(t){
  try{ if(document.getElementById('gestaoOvl')&&document.getElementById('gestaoOvl').style.display==='flex') _gtPinta(); }catch(e){}
  /* A ficha do estudo da tarefa, se aberta, mostra a mudança na hora. Antes a
     tarefa concluída só aparecia depois de recarregar (rodada de 21/12, B38). */
  try{ var o=document.getElementById('sdOvl'); if(t&&t.sid&&o&&o.classList.contains('open')&&curSid===t.sid) openStudyDetail(t.qid,t.sid); }catch(e){}
  try{ var o=document.getElementById('todayOvl'); if(o&&o.classList.contains('open')) renderToday(); }catch(e){}
  try{ if(typeof renderAgenda==='function') renderAgenda(); }catch(e){}
  try{ if(typeof updateTodayBadge==='function') updateTodayBadge(); }catch(e){}
}
function _gtFinalizado(qid,sid){
  var s=_agAcharEstudo(qid,sid);
  if(s && typeof estudoFinalizado==='function' && estudoFinalizado(s)){ alert('Este estudo está finalizado: a equipe dele não muda mais.'); return true; }
  return false;
}

/* Atribuir uma aplicação ou avaliação. `para` vazio tira. */
function gestaoAtribuirPara(qid,sid,chave,para,paraNome,rotulo){
  var C=window.GestaoCore, s=_agAcharEstudo(qid,sid); if(!C||!s) return false;
  if(_gtFinalizado(qid,sid)) return false;
  var eu=_gtEu(), e=String(para||'').toLowerCase();
  var atual=C.atribuicao(s,chave);
  var pegando=!!e && e===eu && !atual && !C.responsavel(s);
  if(!_gtPodeAtribuir() && !pegando){
    alert('Atribuir para outra pessoa pede supervisor ou acima. Você pode pegar para você o que está sem dono.');
    return false;
  }
  var txt=C.atribuir(s,chave,e,paraNome||_gtNome(e),_gtAutor(),rotulo);
  _gtGravarEstudo(qid,sid,s,'gestao.atribuir',txt);
  if(typeof _stxToast==='function') _stxToast(e?('Com '+_gtNome(e,paraNome)):'Sem dono');
  return true;
}
function gestaoPegar(qid,sid,chave,rotulo){
  var eu=_gtEu(); if(!eu){ alert('Entre com a sua conta para pegar uma tarefa.'); return; }
  gestaoAtribuirPara(qid,sid,chave,eu,'',rotulo);
}
function gestaoDefinirResponsavelPara(qid,sid,para,paraNome){
  var C=window.GestaoCore, s=_agAcharEstudo(qid,sid); if(!C||!s) return false;
  if(_gtFinalizado(qid,sid)) return false;
  if(!_gtPodeAtribuir()){ alert('Escolher o responsável pelo estudo pede supervisor ou acima.'); return false; }
  var e=String(para||'').toLowerCase();
  var txt=C.definirResponsavel(s,e,paraNome||(e?_gtNome(e):''),_gtAutor());
  _gtGravarEstudo(qid,sid,s,'gestao.responsavel',txt);
  return true;
}
function gestaoUsarAutor(qid,sid){
  var C=window.GestaoCore, s=_agAcharEstudo(qid,sid); if(!C||!s) return;
  var a=C.autorDoEstudo(s); if(!a){ alert('Este estudo não guardou quem o criou.'); return; }
  if(!confirm('Pôr '+_gtNome(a.email,a.nome)+', que criou o estudo, como responsável?')) return;
  gestaoDefinirResponsavelPara(qid,sid,a.email,a.nome);
}

/* ---- tarefa avulsa ---------------------------------------------------- */
function _gtTarefa(id){ ensureTarefas(); return TAREFAS[id]||null; }
function _gtLogTarefaNoEstudo(t,txt){
  if(!t||!t.qid||!t.sid) return;
  var s=_agAcharEstudo(t.qid,t.sid); if(!s) return;
  if(typeof logStudyAuditInObject==='function') logStudyAuditInObject(s,'gestao.tarefa',txt);
  s._ts=Math.max(_gtAgora(),(Number(s._ts)||0)+1);
}
function gestaoConcluirTarefa(id){
  var C=window.GestaoCore, t=_gtTarefa(id); if(!C||!t) return;
  if(!C.podeConcluir(t,_gtEu(),_gtPapel())){ alert('Só quem tem a tarefa, ou supervisor ou acima, conclui.'); return; }
  _formulario({titulo:'Concluir tarefa', sub:t.titulo, ok:'Concluir', campos:[{id:'obs', rotulo:'Observação', tipo:'textarea'}]},
    function(v){
      var obs=v.obs||'';
      t=_gtTarefa(id)||t; /* pode ter mudado em outro aparelho com o formulário aberto */
      if(t.situacao!=='aberta') return 'Esta tarefa já foi '+(t.situacao==='concluida'?'concluída':'cancelada')+'.';
      if(!C.podeConcluir(t,_gtEu(),_gtPapel())) return 'A tarefa mudou de dono. Só quem tem a tarefa, ou supervisor ou acima, conclui.';
      C.concluirTarefa(t,_gtAutor(),_gtAgora(),obs);
      _gtLogTarefaNoEstudo(t,'Tarefa concluída: '+t.titulo+(obs?(' ('+obs+')'):'')+'.');
      _gtGuardarTarefa(t); _gtRepintar(t);
      return '';
    });
}
function gestaoReabrirTarefa(id){
  var C=window.GestaoCore, t=_gtTarefa(id); if(!C||!t) return;
  if(!C.podeConcluir(t,_gtEu(),_gtPapel())){ alert('Só quem tem a tarefa, ou supervisor ou acima, reabre.'); return; }
  C.reabrirTarefa(t,_gtAutor(),_gtAgora());
  _gtLogTarefaNoEstudo(t,'Tarefa reaberta: '+t.titulo+'.');
  _gtGuardarTarefa(t); _gtRepintar(t);
}
function gestaoCancelarTarefa(id){
  var C=window.GestaoCore, t=_gtTarefa(id); if(!C||!t) return;
  if(!C.podeCancelar(t,_gtEu(),_gtPapel())){ alert('Só quem criou a tarefa, ou supervisor ou acima, cancela.'); return; }
  _formulario({titulo:'Cancelar tarefa', sub:t.titulo, ok:'Cancelar tarefa', campos:[{id:'m', rotulo:'Motivo do cancelamento', tipo:'textarea', obrigatorio:true}]},
    function(v){
      var m=v.m;
      t=_gtTarefa(id)||t;
      if(t.situacao!=='aberta') return 'Esta tarefa já foi '+(t.situacao==='concluida'?'concluída':'cancelada')+'.';
      C.cancelarTarefa(t,_gtAutor(),_gtAgora(),m);
      _gtLogTarefaNoEstudo(t,'Tarefa cancelada: '+t.titulo+' ('+m+').');
      _gtGuardarTarefa(t); _gtRepintar(t);
      return '';
    });
}
function gestaoPegarTarefa(id){
  var C=window.GestaoCore, t=_gtTarefa(id), eu=_gtEu(); if(!C||!t) return;
  if(!eu){ alert('Entre com a sua conta para pegar uma tarefa.'); return; }
  if(!C.podePegar(t,eu)){ alert('Esta tarefa já tem dono.'); return; }
  C.reatribuirTarefa(t,eu,_gtNome(eu),_gtAutor(),_gtAgora());
  _gtLogTarefaNoEstudo(t,'Tarefa assumida por '+_gtNome(eu)+': '+t.titulo+'.');
  _gtGuardarTarefa(t); _gtRepintar(t);
}
function gestaoReatribuirTarefaPara(id,para,paraNome){
  var C=window.GestaoCore, t=_gtTarefa(id); if(!C||!t) return false;
  if(!_gtPodeAtribuir()){ alert('Atribuir para outra pessoa pede supervisor ou acima.'); return false; }
  var e=String(para||'').toLowerCase();
  C.reatribuirTarefa(t,e,paraNome||(e?_gtNome(e):''),_gtAutor(),_gtAgora());
  _gtLogTarefaNoEstudo(t,'Tarefa '+(e?('atribuída a '+_gtNome(e,paraNome)):'sem dono')+': '+t.titulo+'.');
  _gtGuardarTarefa(t); _gtRepintar(t);
  return true;
}
function gestaoCriarTarefa(campos){
  var C=window.GestaoCore; if(!C) return null;
  var erros=C.validarTarefa(campos); if(erros.length){ alert(erros.join('\n')); return null; }
  var eu=_gtEu(), para=String(campos.para||'').toLowerCase();
  if(para && para!==eu && !_gtPodeAtribuir()){ alert('Criar tarefa para outra pessoa pede supervisor ou acima.'); return null; }
  var t=C.novaTarefa({titulo:campos.titulo, prazo:campos.prazo, para:para, paraNome:para?_gtNome(para):'', qid:campos.qid, sid:campos.sid, obs:campos.obs}, _gtAutor(), _gtAgora());
  _gtLogTarefaNoEstudo(t,'Tarefa criada: '+t.titulo+(para?(' (para '+_gtNome(para)+')'):'')+'.');
  _gtGuardarTarefa(t); _gtRepintar(t);
  return t;
}

/* ===================== TELAS =========================================== */
var _gtModo='painel', _gtFiltro={pessoa:'', localId:'', tipoQuadra:''}, _gtDias=14, _gtEscolha=null, _gtForm=null, _gtVerFeitas=false;

function _gtCss(){
  try{ _itensCss(); }catch(e){}
  if(document.getElementById('gestaoCss')) return;
  var s=document.createElement('style'); s.id='gestaoCss';
  s.textContent=
   '.gt-box{max-width:760px}'+
   '.gt-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:7px;margin:4px 0 6px}'+
   '.gt-n{border:1px solid var(--border,#26322b);border-radius:11px;padding:8px 10px;background:var(--surface-2,#0c1210)}'+
   '.gt-n b{display:block;font-size:20px;font-weight:900;line-height:1.1}.gt-n span{font-size:11px;color:var(--text-3,#7f9085)}'+
   '.gt-n.ruim b{color:var(--ag-bad,#e06a5a)}.gt-n.aten b{color:var(--ag-warn,#d6a23c)}'+
   '.gt-sec{font-size:10.5px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:var(--text-3,#7f9085);margin:16px 0 7px}'+
   '.gt-filtros{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 4px}'+
   '.gt-filtros select{background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:9px;color:var(--text,#e8efe9);padding:7px 8px;font-size:12.5px;font-family:inherit;max-width:100%}'+
   '.gt-it{display:flex;gap:9px;align-items:flex-start;padding:8px 10px;border-radius:10px;border:1px solid var(--border,#26322b);margin-bottom:6px;background:var(--surface-2,#0c1210)}'+
   '.gt-it .gt-d{flex:0 0 58px;font-size:11.5px;font-weight:800;line-height:1.25}.gt-it .gt-d.atr{color:var(--ag-bad,#e06a5a)}.gt-it .gt-d.hj{color:var(--ag-warn,#d6a23c)}'+
   '.gt-it .gt-c{flex:1;min-width:0;font-size:12.5px;line-height:1.4}.gt-it .gt-c b{font-weight:800}.gt-it .gt-c small{display:block;color:var(--text-3,#7f9085);font-size:11px}'+
   '.gt-it .gt-a{display:flex;flex-direction:column;gap:4px;align-items:flex-end}'+
   '.gt-dono{display:inline-block;font-size:10.5px;font-weight:800;border-radius:6px;padding:1px 7px;border:1px solid var(--border,#26322b);white-space:nowrap}'+
   '.gt-dono.sem{color:var(--ag-warn,#d6a23c);border-color:rgba(214,162,60,.45)}.gt-dono.resp{opacity:.75}'+
   '.gt-mini{background:none;border:1px solid var(--border,#26322b);color:var(--text-2,#9fb1a5);border-radius:8px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap}'+
   '.gt-mini.pri{background:var(--acao-bg);color:var(--acao-ink);border-color:transparent}'+
   '.gt-tab{width:100%;border-collapse:collapse;font-size:12px}.gt-tab th{text-align:left;font-size:10px;letter-spacing:.5px;text-transform:uppercase;color:var(--text-3,#7f9085);padding:4px 6px;border-bottom:1px solid var(--border,#26322b)}'+
   '.gt-tab td{padding:6px;border-bottom:1px solid var(--border,#26322b);vertical-align:top}.gt-tab tr{cursor:pointer}'+
   '.gt-sit{font-size:10.5px;font-weight:800}.gt-sit.atrasado{color:var(--ag-bad,#e06a5a)}.gt-sit.finalizar{color:var(--ag-warn,#d6a23c)}.gt-sit.em\\ dia{color:var(--ag-ok,#3f9a62)}'+
   '.gt-pend{font-size:12.5px;padding:7px 10px;border-left:3px solid var(--ag-warn,#d6a23c);background:var(--surface-2,#0c1210);border-radius:0 9px 9px 0;margin-bottom:5px;cursor:pointer}'+
   '.gt-pend.ruim{border-left-color:var(--ag-bad,#e06a5a)}'+
   '.gt-pessoa{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 10px;border-radius:10px;border:1px solid var(--border,#26322b);margin-bottom:6px;cursor:pointer;background:var(--surface-2,#0c1210);font-size:13px}'+
   '.gt-pessoa small{color:var(--text-3,#7f9085);font-size:11px;display:block}'+
   '.gt-hoje{border:1px solid var(--border);border-radius:12px;padding:10px 12px;margin:8px 0;background:var(--surface);color:var(--text)}'+
   '.gt-hoje-t{display:flex;justify-content:space-between;align-items:center;font-size:12.5px;font-weight:800}'+
   '.gt-hoje-l{font-size:12px;line-height:1.45;margin-top:5px}'+
   '.gt-cartao{font-size:11px;margin-top:4px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}'+
   '.gt-estudo .gt-it{margin-bottom:5px}'+
   '.gt-feita{opacity:.6}.gt-feita .gt-c b{text-decoration:line-through}';
  document.head.appendChild(s);
}
function _gtOvl(){
  _gtCss();
  var o=document.getElementById('gestaoOvl');
  if(!o){ o=document.createElement('div'); o.id='gestaoOvl'; o.className='it-ovl';
    o.onclick=function(e){ if(e.target===o) fecharGestao(); }; document.body.appendChild(o); }
  return o;
}
function fecharGestao(){ var o=document.getElementById('gestaoOvl'); if(o) o.style.display='none'; _gtEscolha=null; _gtForm=null; _gtVoltarFecha=false; }
function abrirGestao(){
  if(typeof closeMainMenu==='function') try{ closeMainMenu(); }catch(e){}
  if(!window.GestaoCore){ alert('O módulo de gestão não carregou. Atualize o app.'); return; }
  if(!_gtPodeVerPainel()){
    alert('O painel de gestão é para supervisor ou acima. Suas tarefas estão em Minhas tarefas.');
    abrirMinhasTarefas(); return;
  }
  _gtModo='painel'; _gtEscolha=null; _gtForm=null;
  var o=_gtOvl(); o.style.display='flex'; _gtPinta(); _gtAtualizarMembros(false);
}
function abrirMinhasTarefas(){
  if(typeof closeMainMenu==='function') try{ closeMainMenu(); }catch(e){}
  if(!window.GestaoCore){ alert('O módulo de gestão não carregou. Atualize o app.'); return; }
  _gtModo='minhas'; _gtEscolha=null; _gtForm=null;
  var o=_gtOvl(); o.style.display='flex'; _gtPinta(); _gtAtualizarMembros(false);
}
function _gtPinta(){
  var o=document.getElementById('gestaoOvl'); if(!o) return;
  var h;
  if(_gtEscolha) h=_gtEscolhaHtml();
  else if(_gtForm) h=_gtFormHtml();
  else if(_gtModo==='painel') h=_gtPainelHtml();
  else h=_gtMinhasHtml();
  o.innerHTML=h;
}
function _gtTopo(t){
  return '<div class="it-box gt-box"><div class="it-top"><div class="it-t">'+esc(t)+'</div>'+
         '<button class="it-x" onclick="fecharGestao()" aria-label="Fechar">×</button></div>';
}
function _gtQuando(it){
  if(it.diff==null) return {t:'sem prazo', c:''};
  if(it.diff<0) return {t:'atrasada '+(-it.diff)+' d', c:'atr'};
  if(it.diff===0) return {t:'hoje', c:'hj'};
  if(it.diff===1) return {t:'amanhã', c:''};
  return {t:isoToBR(it.iso).slice(0,5), c:''};
}
function _gtDonoHtml(d){
  if(!d||!d.email) return '<span class="gt-dono sem">sem dono</span>';
  return '<span class="gt-dono'+(d.origem==='responsavel'?' resp':'')+'" title="'+(d.origem==='responsavel'?'Responsável pelo estudo':'Atribuída')+'">'+esc(_gtNome(d.email,d.nome))+'</span>';
}
/* Um item (aplicação, avaliação ou tarefa avulsa) com as ações que a pessoa pode fazer. */
function _gtItemHtml(it, opts){
  opts=opts||{};
  var q=_gtQuando(it), eu=_gtEu(), pode=_gtPodeAtribuir(), a='';
  var abrir=it.sid?('fecharGestao();goToStudy(\''+_gtJs(it.qid)+'\',\''+_gtJs(it.sid)+'\')'):'';
  if(it.origem==='estudo'){
    if(pode) a+='<button class="gt-mini" onclick="event.stopPropagation();gestaoEscolherDono(\''+_gtJs(it.qid)+'\',\''+_gtJs(it.sid)+'\',\''+_gtJs(it.chave)+'\',\''+_gtJs(it.rotulo)+'\')">'+(it.dono&&it.dono.email?'Trocar':'Atribuir')+'</button>';
    else if(!(it.dono&&it.dono.email) && eu) a+='<button class="gt-mini pri" onclick="event.stopPropagation();gestaoPegar(\''+_gtJs(it.qid)+'\',\''+_gtJs(it.sid)+'\',\''+_gtJs(it.chave)+'\',\''+_gtJs(it.rotulo)+'\')">Pegar</button>';
  }else{
    var t=_gtTarefa(it.tarefaId), C=window.GestaoCore;
    if(t && C.podeConcluir(t,eu,_gtPapel())) a+='<button class="gt-mini pri" onclick="event.stopPropagation();gestaoConcluirTarefa(\''+_gtJs(t.id)+'\')">Concluir</button>';
    if(t && C.podePegar(t,eu) && !pode) a+='<button class="gt-mini pri" onclick="event.stopPropagation();gestaoPegarTarefa(\''+_gtJs(t.id)+'\')">Pegar</button>';
    if(t && pode) a+='<button class="gt-mini" onclick="event.stopPropagation();gestaoEscolherDonoTarefa(\''+_gtJs(t.id)+'\')">'+(t.para?'Trocar':'Atribuir')+'</button>';
    if(t && C.podeCancelar(t,eu,_gtPapel())) a+='<button class="gt-mini" onclick="event.stopPropagation();gestaoCancelarTarefa(\''+_gtJs(t.id)+'\')">Cancelar</button>';
    abrir=it.sid?abrir:'';
  }
  var onde=[it.origem==='avulsa'?'Tarefa':'' , it.estudo, it.quadra, opts.comLocal?it.local:''].filter(Boolean).join(' · ');
  var t2=it.origem==='avulsa'?_gtTarefa(it.tarefaId):null;
  return '<div class="gt-it"'+(abrir?(' onclick="'+abrir+'" style="cursor:pointer"'):'')+'>'+
    '<div class="gt-d '+q.c+'">'+esc(q.t)+'</div>'+
    '<div class="gt-c"><b>'+esc(it.rotulo)+'</b><small>'+esc(onde)+'</small>'+
      (t2&&t2.obs?('<small>'+esc(t2.obs)+'</small>'):'')+
      '<div class="gt-cartao">'+_gtDonoHtml(it.dono)+'</div></div>'+
    '<div class="gt-a">'+a+'</div></div>';
}

/* --- o painel (supervisor ou acima) --- */
function gestaoFiltrar(campo,valor){ _gtFiltro[campo]=valor||''; _gtPinta(); }
function gestaoJanela(d){ _gtDias=Number(d)||14; _gtPinta(); }
function _gtFiltrosHtml(entrada, pessoas){
  var locais={}; entrada.estudos.forEach(function(e){ if(e.localId) locais[e.localId]=e.local||e.localId; });
  var h='<div class="gt-filtros">';
  h+='<select aria-label="Pessoa" onchange="gestaoFiltrar(\'pessoa\',this.value)"><option value="">Todas as pessoas</option>'+
     '<option value="__sem"'+(_gtFiltro.pessoa==='__sem'?' selected':'')+'>Sem dono</option>'+
     pessoas.map(function(p){ return '<option value="'+esc(p.email)+'"'+(_gtFiltro.pessoa===p.email?' selected':'')+'>'+esc(p.nome||p.email)+'</option>'; }).join('')+'</select>';
  if(Object.keys(locais).length>1) h+='<select aria-label="Local" onchange="gestaoFiltrar(\'localId\',this.value)"><option value="">Todos os locais</option>'+
     Object.keys(locais).map(function(k){ return '<option value="'+esc(k)+'"'+(_gtFiltro.localId===k?' selected':'')+'>'+esc(locais[k])+'</option>'; }).join('')+'</select>';
  h+='<select aria-label="Tipo" onchange="gestaoFiltrar(\'tipoQuadra\',this.value)">'+
     [['','Campo e laboratório'],['campo','Só campo'],['lab','Só laboratório']].map(function(o){ return '<option value="'+o[0]+'"'+(_gtFiltro.tipoQuadra===o[0]?' selected':'')+'>'+o[1]+'</option>'; }).join('')+'</select>';
  h+='<select aria-label="Período" onchange="gestaoJanela(this.value)">'+
     [7,14,30].map(function(d){ return '<option value="'+d+'"'+(_gtDias===d?' selected':'')+'>Próximos '+d+' dias</option>'; }).join('')+'</select>';
  return h+'</div>';
}
function _gtPainelHtml(){
  var C=window.GestaoCore, entrada=_gtEntrada(), hoje=_gtHoje(), pessoas=_gtPessoas(entrada);
  var P=C.painel(entrada, hoje, _gtFiltro, {dias:_gtDias}), r=P.resumo;
  var h=_gtTopo('Gestão do trabalho');
  h+='<div class="it-hint" style="margin-top:-4px">Estudos ativos, o que vence, quem faz e o que está parado. Toque num item para abrir o estudo.</div>';
  h+=_gtFiltrosHtml(entrada, pessoas);
  function n(v,l,cls){ return '<div class="gt-n'+(v&&cls?(' '+cls):'')+'"><b>'+v+'</b><span>'+l+'</span></div>'; }
  h+='<div class="gt-sum">'+n(r.ativos,'estudos ativos')+n(r.atrasados,'atrasadas','ruim')+n(r.hoje,'para hoje','aten')+
     n(r.proximos,'próximos '+P.janela+' dias')+n(r.semDono,'sem dono','aten')+n(r.semResponsavel,'estudos sem responsável','aten')+
     n(r.tarefasAbertas,'tarefas avulsas abertas')+'</div>';
  h+='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="it-btn" onclick="gestaoNovaTarefa()">+ Tarefa avulsa</button>'+
     '<button class="it-btn alt" onclick="abrirMinhasTarefas()">Minhas tarefas</button></div>';

  h+='<div class="gt-sec">Prazos: atrasadas e próximos '+P.janela+' dias ('+P.prazos.length+')</div>';
  if(!P.prazos.length) h+='<div class="it-vazio">Nada vencendo com este filtro.</div>';
  P.prazos.slice(0,80).forEach(function(it){ h+=_gtItemHtml(it,{comLocal:true}); });
  if(P.prazos.length>80) h+='<div class="it-hint">E mais '+(P.prazos.length-80)+'. Use os filtros para ver as outras.</div>';
  if(P.semData.length){
    h+='<div class="gt-sec">Tarefas avulsas sem prazo ('+P.semData.length+')</div>';
    P.semData.forEach(function(it){ h+=_gtItemHtml(it,{comLocal:true}); });
  }

  h+='<div class="gt-sec">Andamento dos estudos ('+P.andamento.length+')</div>';
  if(!P.andamento.length) h+='<div class="it-vazio">Nenhum estudo ativo com este filtro.</div>';
  else{
    h+='<div style="overflow-x:auto"><table class="gt-tab"><thead><tr><th>Estudo</th><th>Responsável</th><th>Aplic.</th><th>Aval.</th><th>Próximo</th><th>Situação</th></tr></thead><tbody>';
    P.andamento.forEach(function(a){
      var sit={atrasado:'atrasado ('+a.atrasados+')', finalizar:'falta finalizar', 'em dia':'em dia'}[a.situacao];
      h+='<tr onclick="fecharGestao();goToStudy(\''+_gtJs(a.qid)+'\',\''+_gtJs(a.sid)+'\')">'+
         '<td><b>'+esc(a.estudo||'(sem código)')+'</b><br><small style="color:var(--text-3,#7f9085)">'+esc([a.quadra,a.local].filter(Boolean).join(' · '))+'</small></td>'+
         '<td>'+(a.responsavel?esc(_gtNome(a.responsavel.email,a.responsavel.nome)):
                '<button class="gt-mini" onclick="event.stopPropagation();gestaoEscolherResponsavel(\''+_gtJs(a.qid)+'\',\''+_gtJs(a.sid)+'\')">Definir</button>')+'</td>'+
         '<td>'+a.aplFeitas+'/'+a.aplTotal+'</td><td>'+a.avFeitas+'/'+a.avTotal+'</td>'+
         '<td>'+(a.proximo?esc(isoToBR(a.proximo.iso).slice(0,5)+' · '+a.proximo.rotulo):'—')+'</td>'+
         '<td><span class="gt-sit '+esc(a.situacao)+'">'+esc(sit)+'</span></td></tr>';
    });
    h+='</tbody></table></div>';
  }

  h+='<div class="gt-sec">Pendências ('+P.pendencias.length+')</div>';
  if(!P.pendencias.length) h+='<div class="it-vazio">Nenhuma pendência com este filtro.</div>';
  P.pendencias.forEach(function(p){
    var acao=(p.tipo==='sem-responsavel')
      ? 'gestaoEscolherResponsavel(\''+_gtJs(p.qid)+'\',\''+_gtJs(p.sid)+'\')'
      : (p.sid?('fecharGestao();goToStudy(\''+_gtJs(p.qid)+'\',\''+_gtJs(p.sid)+'\')'):'');
    h+='<div class="gt-pend'+(p.tipo==='atrasado-sem-dono'?' ruim':'')+'"'+(acao?(' onclick="'+acao+'"'):'')+'>'+esc(p.texto)+'</div>';
  });
  return h+'</div>';
}

/* --- minhas tarefas (todo mundo) --- */
function gestaoVerFeitas(){ _gtVerFeitas=!_gtVerFeitas; _gtPinta(); }
function _gtMinhasHtml(){
  var C=window.GestaoCore, entrada=_gtEntrada(), hoje=_gtHoje(), eu=_gtEu();
  var h=_gtTopo('Minhas tarefas');
  if(!eu){
    return h+'<div class="it-vazio">Entre com a sua conta para ver o que é seu. As tarefas são de cada pessoa pelo e-mail da conta.</div></div>';
  }
  var minhas=C.minhas(entrada, eu, hoje, 30), sem=C.semDono(entrada, hoje, 14);
  h+='<div class="it-hint" style="margin-top:-4px">O que está com você: atribuído a você ou dos estudos em que você é o responsável. Uma aplicação ou avaliação sai daqui quando é registrada.</div>';
  h+='<div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0"><button class="it-btn" onclick="gestaoNovaTarefa()">+ Tarefa avulsa</button>'+
     (_gtPodeVerPainel()?'<button class="it-btn alt" onclick="abrirGestao()">Gestão do trabalho</button>':'')+'</div>';
  h+='<div class="gt-sec">Com você: atrasadas e próximos 30 dias ('+minhas.length+')</div>';
  if(!minhas.length) h+='<div class="it-vazio">Nada com você agora.</div>';
  minhas.forEach(function(it){ h+=_gtItemHtml(it); });
  h+='<div class="gt-sec">Sem dono: atrasadas e próximos 14 dias ('+sem.length+')</div>';
  if(!sem.length) h+='<div class="it-vazio">Tudo tem dono.</div>';
  else h+='<div class="it-hint">'+(_gtPodeAtribuir()?'Atribua para alguém da equipe ou pegue para você.':'Toque em Pegar para assumir uma delas.')+'</div>';
  sem.forEach(function(it){ h+=_gtItemHtml(it); });
  var feitas=tarefasLista().filter(function(t){ return t.situacao!=='aberta' && (String(t.para||'').toLowerCase()===eu || String(t.criadaPor||'').toLowerCase()===eu); })
    .sort(function(a,b){ return (b._ts||0)-(a._ts||0); });
  if(feitas.length){
    h+='<div class="gt-sec"><button class="gt-mini" onclick="gestaoVerFeitas()">'+(_gtVerFeitas?'Esconder':'Mostrar')+' tarefas avulsas concluídas e canceladas ('+feitas.length+')</button></div>';
    if(_gtVerFeitas) feitas.slice(0,40).forEach(function(t){
      var quando=t.situacao==='concluida'?('concluída '+(t.concluidaEm?isoToBR(String(t.concluidaEm).slice(0,10)):'')):('cancelada: '+(t.motivoCancelamento||''));
      h+='<div class="gt-it gt-feita"><div class="gt-d">'+esc(t.prazo?isoToBR(t.prazo).slice(0,5):'—')+'</div><div class="gt-c"><b>'+esc(t.titulo)+'</b><small>'+esc(quando)+'</small></div>'+
         '<div class="gt-a">'+(C.podeConcluir(t,eu,_gtPapel())?'<button class="gt-mini" onclick="gestaoReabrirTarefa(\''+_gtJs(t.id)+'\')">Reabrir</button>':'')+'</div></div>';
    });
  }
  return h+'</div>';
}

/* --- escolher uma pessoa (atribuir, responsável, dono de tarefa) --- */
function gestaoEscolherDono(qid,sid,chave,rotulo){
  if(!_gtPodeAtribuir()){ gestaoPegar(qid,sid,chave,rotulo); return; }
  _gtEscolha={tipo:'evento', qid:qid, sid:sid, chave:chave, rotulo:rotulo}; _gtAbrirEscolha();
}
function gestaoEscolherResponsavel(qid,sid){
  if(!_gtPodeAtribuir()){ alert('Escolher o responsável pelo estudo pede supervisor ou acima.'); return; }
  _gtEscolha={tipo:'responsavel', qid:qid, sid:sid}; _gtAbrirEscolha();
}
function gestaoEscolherDonoTarefa(id){
  if(!_gtPodeAtribuir()){ alert('Atribuir para outra pessoa pede supervisor ou acima.'); return; }
  _gtEscolha={tipo:'tarefa', id:id}; _gtAbrirEscolha();
}
function _gtAbrirEscolha(){
  /* Aberto de fora (estudo, HOJE, agenda): voltar fecha, em vez de cair no painel. */
  var o=_gtOvl(); if(o.style.display!=='flex'){ _gtVoltarFecha=true; o.style.display='flex'; }
  _gtPinta(); _gtAtualizarMembros(false); try{ o.scrollTop=0; }catch(e){}
}
var _gtVoltarFecha=false;
function gestaoVoltar(){ _gtEscolha=null; _gtForm=null; if(_gtVoltarFecha){ _gtVoltarFecha=false; fecharGestao(); return; } _gtPinta(); }
function _gtEscolhaHtml(){
  var E=_gtEscolha, C=window.GestaoCore, s=E.sid?_agAcharEstudo(E.qid,E.sid):null, titulo, atual='';
  if(E.tipo==='evento'){ titulo='Quem faz: '+(E.rotulo||''); var d=s?C.donoDoEvento(s,E.chave):null; atual=d&&d.origem==='atribuido'?d.email:''; }
  else if(E.tipo==='responsavel'){ titulo='Responsável pelo estudo'; var r=s?C.responsavel(s):null; atual=r?r.email:''; }
  else { var t=_gtTarefa(E.id); titulo='Quem faz: '+(t?t.titulo:''); atual=t?String(t.para||''):''; }
  var h=_gtTopo(titulo);
  if(s) h+='<div class="it-hint" style="margin-top:-4px">'+esc([s.codigo||s.nome, quadraNome(E.qid)].filter(Boolean).join(' · '))+'</div>';
  if(E.tipo==='evento' && s && C.responsavel(s)) h+='<div class="it-hint">Sem atribuição, fica com o responsável pelo estudo: '+esc(_gtNome(C.responsavel(s).email,C.responsavel(s).nome))+'.</div>';
  if(E.tipo==='responsavel' && s && C.autorDoEstudo(s) && !C.responsavel(s))
    h+='<button class="it-btn alt" style="margin-bottom:9px" onclick="gestaoUsarAutor(\''+_gtJs(E.qid)+'\',\''+_gtJs(E.sid)+'\');gestaoVoltar()">Usar quem criou o estudo: '+esc(_gtNome(C.autorDoEstudo(s).email,C.autorDoEstudo(s).nome))+'</button>';
  var pessoas=_gtPessoas();
  if(!pessoas.length) h+='<div class="it-vazio">Nenhuma pessoa encontrada. Os nomes vêm do cadastro de membros, que precisa de internet na primeira vez.</div>';
  pessoas.forEach(function(p){
    if(!p.ativo && p.email!==atual) return;
    h+='<div class="gt-pessoa" onclick="gestaoEscolher(\''+_gtJs(p.email)+'\')"><div><b>'+esc(p.nome||p.email)+'</b><small>'+esc(p.email+(p.papel?(' · '+((window.PapeisCore&&PapeisCore.ROTULO_PAPEL[p.papel])||p.papel)):''))+'</small></div>'+
       (p.email===atual?'<span class="gt-dono">atual</span>':'')+'</div>';
  });
  if(atual) h+='<div class="gt-pessoa" onclick="gestaoEscolher(\'\')"><div><b>'+(E.tipo==='responsavel'?'Tirar o responsável':'Tirar a atribuição')+'</b><small>'+(E.tipo==='evento'?'Volta para o responsável pelo estudo, se houver.':'Fica sem dono.')+'</small></div></div>';
  h+='<div style="margin-top:10px"><button class="it-btn alt" onclick="gestaoVoltar()">Voltar</button></div>';
  return h+'</div>';
}
function gestaoEscolher(email){
  var E=_gtEscolha; if(!E) return;
  var nome=email?_gtNome(email):'';
  var ok=false;
  if(E.tipo==='evento') ok=gestaoAtribuirPara(E.qid,E.sid,E.chave,email,nome,E.rotulo);
  else if(E.tipo==='responsavel') ok=gestaoDefinirResponsavelPara(E.qid,E.sid,email,nome);
  else ok=gestaoReatribuirTarefaPara(E.id,email,nome);
  if(ok) gestaoVoltar();
}

/* --- tarefa avulsa nova --- */
function gestaoNovaTarefa(qid,sid){
  _gtForm={qid:qid||'', sid:sid||''};
  var o=_gtOvl(); if(o.style.display!=='flex'){ _gtVoltarFecha=true; o.style.display='flex'; }
  _gtPinta(); _gtAtualizarMembros(false);
  setTimeout(function(){ var e=document.getElementById('gtTitulo'); if(e) try{ e.focus(); }catch(_){} },30);
}
function _gtFormHtml(){
  var F=_gtForm, eu=_gtEu(), pode=_gtPodeAtribuir(), entrada=_gtEntrada();
  var h=_gtTopo('Tarefa avulsa');
  h+='<div class="it-hint" style="margin-top:-4px">Para o que não é aplicação nem avaliação: buscar produto, calibrar, preparar área, conferir um dado. Tarefa não se apaga: conclui ou cancela.</div>';
  h+='<div class="it-f"><label for="gtTitulo">O que fazer</label><input id="gtTitulo" maxlength="160" value="'+esc(F.titulo||'')+'"></div>';
  h+='<div class="it-row"><div class="it-f"><label for="gtPrazo">Prazo</label><input id="gtPrazo" type="date" value="'+esc(F.prazo||'')+'"></div>';
  h+='<div class="it-f"><label for="gtPara">Quem faz</label><select id="gtPara">';
  if(pode){
    h+='<option value="">Sem dono</option>'+_gtPessoas(entrada).filter(function(p){ return p.ativo; }).map(function(p){
      return '<option value="'+esc(p.email)+'"'+((F.para||eu)===p.email?' selected':'')+'>'+esc(p.nome||p.email)+'</option>'; }).join('');
  }else{
    h+=(eu?'<option value="'+esc(eu)+'">Eu ('+esc(_gtNome(eu))+')</option>':'')+'<option value="">Sem dono</option>';
  }
  h+='</select></div></div>';
  h+='<div class="it-f"><label for="gtEstudo">Estudo (opcional)</label><select id="gtEstudo"><option value="">Nenhum</option>'+
     entrada.estudos.map(function(e){ var v=e.qid+'|'+e.sid; return '<option value="'+esc(v)+'"'+((F.qid+'|'+F.sid)===v?' selected':'')+'>'+esc([(e.codigo||e.nome||'(sem código)'),e.quadra].join(' · '))+'</option>'; }).join('')+'</select></div>';
  h+='<div class="it-f"><label for="gtObs">Observação</label><textarea id="gtObs" rows="2" maxlength="600">'+esc(F.obs||'')+'</textarea></div>';
  h+='<div style="display:flex;gap:8px"><button class="it-btn" onclick="gestaoSalvarNovaTarefa()">Criar tarefa</button><button class="it-btn alt" onclick="gestaoVoltar()">Voltar</button></div>';
  return h+'</div>';
}
function gestaoSalvarNovaTarefa(){
  function v(id){ var e=document.getElementById(id); return e?String(e.value||''):''; }
  var est=v('gtEstudo').split('|');
  var campos={titulo:v('gtTitulo'), prazo:v('gtPrazo'), para:v('gtPara'), obs:v('gtObs'), qid:est.length===2?est[0]:'', sid:est.length===2?est[1]:''};
  _gtForm=Object.assign({}, _gtForm, campos);
  var t=gestaoCriarTarefa(campos);
  if(!t) return;
  if(typeof _stxToast==='function') _stxToast('Tarefa criada');
  gestaoVoltar();
}

/* ===================== GANCHOS NAS OUTRAS TELAS ========================= */
/* HOJE: uma linha "Minhas tarefas" e o que está sem dono. Só com conta. */
function gestaoHojeHtml(){
  var C=window.GestaoCore, eu=_gtEu(); if(!C||!eu) return '';
  var entrada=_gtEntrada(), hoje=_gtHoje();
  var minhas=C.minhas(entrada, eu, hoje, 1), sem=C.semDono(entrada, hoje, 0);
  var abertas=tarefasLista().some(function(t){ return t.situacao==='aberta'; });
  var algumDono=entrada.estudos.some(function(e){ return e.responsavel || e.eventos.some(function(v){ return v.dono&&v.dono.origem==='atribuido'; }); });
  /* Quem não usa tarefas por pessoa não vê bloco nenhum. */
  if(!minhas.length && !abertas && !algumDono) return '';
  var atr=minhas.filter(function(it){ return it.diff!=null&&it.diff<0; }).length;
  var hj=minhas.filter(function(it){ return it.diff===0; }).length;
  var h='<div class="gt-hoje"><div class="gt-hoje-t"><span>Minhas tarefas</span><button class="gt-mini" onclick="abrirMinhasTarefas()">Ver ›</button></div>';
  if(!minhas.length) h+='<div class="gt-hoje-l">Nada com você para hoje e amanhã.</div>';
  else{
    /* Tarefa sem prazo não é "para amanhã": conta à parte. */
    var amh=minhas.filter(function(it){ return it.diff===1; }).length, semP=minhas.length-atr-hj-amh;
    h+='<div class="gt-hoje-l">'+esc([atr?(atr+' atrasada'+(atr>1?'s':'')):'', hj?(hj+' para hoje'):'', amh?(amh+' para amanhã'):'', semP>0?(semP+' sem prazo'):''].filter(Boolean).join(' · '))+'</div>';
    minhas.slice(0,4).forEach(function(it){ h+='<div class="gt-hoje-l">• '+esc(it.rotulo+(it.estudo?(' · '+it.estudo):''))+'</div>'; });
    if(minhas.length>4) h+='<div class="gt-hoje-l">e mais '+(minhas.length-4)+'.</div>';
  }
  if(sem.length) h+='<div class="gt-hoje-l" style="color:var(--ag-warn,#d6a23c)">'+sem.length+' para hoje ou atrasada'+(sem.length>1?'s':'')+' sem dono.</div>';
  return h+'</div>';
}
/* Cartão do HOJE e item da AGENDA: de quem é, com o botão de pegar ou trocar. */
function gestaoCartaoHtml(qid, study, ev){
  var C=window.GestaoCore; if(!C||!study||!ev) return '';
  var k=_agEvKey(ev), d=C.donoDoEvento(study,k), eu=_gtEu();
  var algum=d.email || (study.atribuicoes&&Object.keys(study.atribuicoes).length) || (TAREFAS&&Object.keys(TAREFAS).length) || _gtPodeAtribuir();
  if(!algum) return '';
  var rot=_gtRotuloEvento(ev), a='';
  if(_gtPodeAtribuir()) a='<button class="gt-mini" onclick="event.stopPropagation();gestaoEscolherDono(\''+_gtJs(qid)+'\',\''+_gtJs(study.id)+'\',\''+_gtJs(k)+'\',\''+_gtJs(rot)+'\')">'+(d.email?'Trocar':'Atribuir')+'</button>';
  else if(!d.email && eu) a='<button class="gt-mini" onclick="event.stopPropagation();gestaoPegar(\''+_gtJs(qid)+'\',\''+_gtJs(study.id)+'\',\''+_gtJs(k)+'\',\''+_gtJs(rot)+'\')">Pegar</button>';
  _gtCss();
  return '<div class="gt-cartao">'+_gtDonoHtml(d)+a+'</div>';
}
/* AGENDA: filtro por pessoa na lista. */
var agFiltroPessoa='';
function gestaoAgendaFiltroHtml(){
  if(!window.GestaoCore) return '';
  var eu=_gtEu(), pessoas=_gtPessoas();
  if(!eu && !pessoas.length) return '';
  _gtCss();
  var h='<div class="gt-filtros" style="margin:2px 0 8px"><select aria-label="De quem" onchange="agFiltroPessoa=this.value;renderAgenda()">'+
        '<option value="">De todos</option>'+(eu?'<option value="__eu"'+(agFiltroPessoa==='__eu'?' selected':'')+'>Só os meus</option>':'')+
        '<option value="__sem"'+(agFiltroPessoa==='__sem'?' selected':'')+'>Sem dono</option>';
  if(_gtPodeAtribuir()) h+=pessoas.map(function(p){ return '<option value="'+esc(p.email)+'"'+(agFiltroPessoa===p.email?' selected':'')+'>'+esc(p.nome||p.email)+'</option>'; }).join('');
  return h+'</select></div>';
}
/* Filtrando por outra pessoa ou "Sem dono", as tarefas de quem olha não entram. */
function agFiltroPessoaDeOutro(){ return !!agFiltroPessoa && agFiltroPessoa!=='__eu' && agFiltroPessoa!==_gtEu(); }
/* As tarefas avulsas abertas e com prazo desta pessoa, no formato de agCalItens. */
function gestaoTarefasDaAgenda(){
  var C=window.GestaoCore, eu=_gtEu(); if(!C||!eu||!window.AgendaCore) return [];
  var hoje=_gtHoje();
  return tarefasLista().filter(function(t){
    return t.situacao==='aberta' && t.para===eu && /^\d{4}-\d{2}-\d{2}$/.test(String(t.prazo||''));
  }).map(function(t){ return {iso:t.prazo, tipo:'tarefa', feito:false, tarefa:t, diff:AgendaCore.diasEntre(hoje,t.prazo)}; })
    .sort(function(a,b){ return a.iso<b.iso?-1:(a.iso>b.iso?1:0); });
}
function gestaoAgendaPassa(e){
  if(!agFiltroPessoa || !window.GestaoCore || !e || !e.study) return true;
  var ev=e.event||e.ev, d=GestaoCore.donoDoEvento(e.study,_agEvKey(ev));
  if(agFiltroPessoa==='__sem') return !d.email;
  if(agFiltroPessoa==='__eu') return !!d.email && d.email===_gtEu();
  return d.email===agFiltroPessoa;
}
/* ESTUDO: o bloco "Equipe". */
function gestaoEstudoHtml(qid,sid,study){
  var C=window.GestaoCore; if(!C||!study) return '';
  _gtCss();
  var fin=(typeof estudoFinalizado==='function')&&estudoFinalizado(study), pode=_gtPodeAtribuir() && !fin, eu=_gtEu();
  var r=C.responsavel(study), autor=C.autorDoEstudo(study);
  var h='<div class="sd-section gt-estudo" id="study-equipe"><div class="sd-section-title">Equipe</div>';
  h+='<div class="gt-it"><div class="gt-c"><b>Responsável</b><small>'+(r?esc(_gtNome(r.email,r.nome)+' · '+r.email):'Ninguém definido')+
     (study.equipe&&study.equipe.em?(' · desde '+esc(isoToBR(String(study.equipe.em).slice(0,10)))):'')+'</small></div>'+
     '<div class="gt-a">'+(pode?'<button class="gt-mini" onclick="gestaoEscolherResponsavel(\''+_gtJs(qid)+'\',\''+_gtJs(sid)+'\')">'+(r?'Trocar':'Definir')+'</button>':'')+
     (pode&&!r&&autor?'<button class="gt-mini" onclick="gestaoUsarAutor(\''+_gtJs(qid)+'\',\''+_gtJs(sid)+'\')">Usar o autor</button>':'')+'</div></div>';
  if(!fin){
    var evs=[]; try{ evs=studyEventsV2(study).filter(function(ev){ return !ev.realizada && !_agEstaDispensado(study,ev); }); }catch(e){}
    if(evs.length){
      h+='<div class="it-hint">Quem faz cada aplicação e avaliação que falta. Sem atribuição, fica com o responsável.</div>';
      evs.slice(0,12).forEach(function(ev){
        var k=_agEvKey(ev), d=C.donoDoEvento(study,k), rot=_gtRotuloEvento(ev), a='';
        if(pode) a='<button class="gt-mini" onclick="gestaoEscolherDono(\''+_gtJs(qid)+'\',\''+_gtJs(sid)+'\',\''+_gtJs(k)+'\',\''+_gtJs(rot)+'\')">'+(d.origem==='atribuido'?'Trocar':'Atribuir')+'</button>';
        else if(!d.email && eu) a='<button class="gt-mini pri" onclick="gestaoPegar(\''+_gtJs(qid)+'\',\''+_gtJs(sid)+'\',\''+_gtJs(k)+'\',\''+_gtJs(rot)+'\')">Pegar</button>';
        h+='<div class="gt-it"><div class="gt-d">'+esc(fD(ev.date).slice(0,5))+'</div><div class="gt-c"><b>'+esc(rot)+'</b><div class="gt-cartao">'+_gtDonoHtml(d)+'</div></div><div class="gt-a">'+a+'</div></div>';
      });
      if(evs.length>12) h+='<div class="it-hint">E mais '+(evs.length-12)+' na agenda.</div>';
    }
  }
  var ts=tarefasLista().filter(function(t){ return t.qid===qid && t.sid===sid && t.situacao==='aberta'; });
  if(ts.length){
    h+='<div class="it-hint">Tarefas avulsas deste estudo</div>';
    var hoje=_gtHoje();
    C.itens({estudos:[], tarefas:ts}, hoje).forEach(function(it){ it.sid=''; h+=_gtItemHtml(it); });
  }
  if(!fin) h+='<button class="btn-sm" onclick="gestaoNovaTarefa(\''+_gtJs(qid)+'\',\''+_gtJs(sid)+'\')">+ Tarefa avulsa do estudo</button>';
  return h+'</div>';
}
