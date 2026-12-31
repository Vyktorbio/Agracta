/* AGRACTA — NUVEM E MESCLA
 *
 * Tirado do app.js na versão 483, sem mudar o corpo de nenhuma função.
 * Aqui mora a REGRA de quem vence quando dois aparelhos mexem no mesmo dado:
 * o retrato do estado que vai para a nuvem (cloudState), o selo (cloudBadge),
 * a aplicação de uma leitura (cloudApply), as lápides de quadra e local, e a
 * mescla por entidade com carimbos _ts (cloudMerge, _mergeAval, _mergeStudy,
 * _mergeAplicacao, _mergeTrilha, _mergeMemorias...).
 * O TRANSPORTE para o Firestore continua no firebase-sync.js, que carrega
 * depois do app.js e chama estas funções como sempre chamou.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só lê o localStorage (edição pendente
 * e lápides); o resto do app.js é usado quando as funções são chamadas.
 */

/* ===== Nuvem: o estado compartilhado entre aparelhos ===== */
/* Quem sincroniza é o firebase-sync.js (Firestore): login, leitura, envio e tempo
   real. Daqui ele usa o retrato do estado (cloudState), o selo (cloudBadge), a
   aplicação de uma leitura (cloudApply) e o merge (cloudMerge). A camada antiga do
   Supabase, que o firebase-sync.js substituía na carga, saiu na 20a publicação. */
var _cloudApplying=false, _cloudPending=null;
/* _cloudRev: revisão monotônica do documento (evita aplicar/empurrar estado mais antigo).
   _cloudInitDone: só permite ESCREVER na nuvem DEPOIS de ter LIDO ela uma vez
   (impede que um cliente recém-aberto, com dados velhos, atropele a nuvem). */
var _cloudRev=null, _cloudInitDone=false;
var _unsavedChanges=false;
try{ _unsavedChanges=(localStorage.getItem('iracema-unsaved')==='true'); }catch(e){}
function setUnsavedChanges(val){
  _unsavedChanges=val;
  try{ localStorage.setItem('iracema-unsaved', val?'true':'false'); }catch(e){}
  _registrarDonoDaPendencia(val);
}
/* DE QUEM É A PENDÊNCIA. Guardado quando ela nasce, com a pessoa logada
   (inclusive offline), e não só no "Sair": a janela de horário que encerra,
   a sessão que o Firebase derruba e a entrada offline também deixam
   alteração para trás, e ela subia no próximo login em nome de quem entrasse,
   sem a pergunta de firebase-sync.js (_avisarPendenciaDeOutro). O primeiro
   dono fica até a pendência acabar: alteração de duas pessoas não vira só da
   segunda. Sem pendência, não há de quem ser. */
function _registrarDonoDaPendencia(val){
  try{
    var K='agracta-pendente-de';
    if(!val){ localStorage.removeItem(K); return; }
    var u=(typeof window!=='undefined'&&window._authUser)||null;
    var eu=String((u&&u.email)||'').trim().toLowerCase();
    if(eu && !localStorage.getItem(K)) localStorage.setItem(K,eu);
  }catch(e){}
}
function cloudState(){
  _tcCarimba();
  ensureQGEO(); ensureLocais(); ensureNotas(); ensureCfgTS();
  try{ ensureItens(); }catch(e){}
  return {
    data:data,
    qgeo:QGEO,
    qgeots:(QGEO_TS||{}),
    georef:_geo,
    georefts:(GEOREF_TS||0),
    locais:LOCAIS,
    qlocal:QLOCAL,
    qnome:QNOME,
    qnomets:(QNOME_TS||{}),
    qlocalts:(QLOCAL_TS||{}),
    locaists:(LOCAIS_TS||{}),
    randomizacoes:RZLIB,
    _deletedRandomizacoes:_delRZ,
    _deletedQuadras:_delQuadras,
    _deletedLocais:_delLocais,
    notas_campo:NOTAS_CAMPO,
    _deletedNotas:_delNotas,
    /* O catálogo é da ORGANIZAÇÃO, não de uma quadra: entra aqui pelo mesmo caminho
       de LOCAIS, com mapa de timestamps para o merge e lápides para exclusão. */
    itens:(typeof ITENS!=='undefined'?ITENS:null),
    itensts:(typeof ITENS_TS!=='undefined'?ITENS_TS:null),
    _deletedItens:(typeof _delItens!=='undefined'?_delItens:null),
    /* Fichas de equipamento (modulos/equipamentos.js): globais, como os itens. */
    equipamentos:(typeof EQUIP!=='undefined'&&typeof ensureEquip==='function'?ensureEquip():null),
    equipamentosts:(typeof EQUIP_TS!=='undefined'?EQUIP_TS:null),
    _deletedEquipamentos:(typeof _delEquip!=='undefined'?_delEquip:null),
    /* Tarefas avulsas (modulos/gestao-trabalho.js): globais, sem lápide. */
    tarefas:(typeof ensureTarefas==='function'?ensureTarefas():null),
    tarefasts:(typeof TAREFAS_TS!=='undefined'?TAREFAS_TS:null),
    rev:(_cloudRev||0)
  };
}
/* Indicador visível de sincronização (toque = forçar sync) */
function cloudBadge(kind,txt){
  if(!document.getElementById('cloudBadgeCss')){
    var s=document.createElement('style'); s.id='cloudBadgeCss';
    s.textContent='.cloud-badge{position:fixed;left:50%;transform:translateX(-50%);bottom:78px;z-index:1250;font:600 11px/1 -apple-system,system-ui,sans-serif;letter-spacing:.3px;padding:6px 13px;border-radius:999px;color:#cfe0d4;background:rgba(15,21,18,.9);border:1px solid #26322b;box-shadow:0 6px 22px rgba(0,0,0,.46);cursor:pointer;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:opacity .5s;user-select:none}.cb-saved{opacity:.62}.cb-saving{color:#bff3d4}.cb-error{color:#ffb3a8;border-color:#7a2b22;opacity:1}.cb-offline{color:#fbbf24;border-color:#5a4d1f;opacity:1}';
    document.head.appendChild(s);
  }
  var el=document.getElementById('cloudBadge');
  if(!el){ el=document.createElement('div'); el.id='cloudBadge'; el.title='Toque para salvar na nuvem agora'; el.onclick=function(){ try{
    /* Envio parado na fila do SDK: tocar não adianta mandar de novo (o lote já
       está lá, e mandar outro só empilha). O toque explica o motivo. */
    if(window._syncParado && typeof window.agractaSyncExplicar==='function'){ window.agractaSyncExplicar(); return; }
    if(window._agSyncAviso && typeof window.agractaSyncAvisoToque==='function'){ window.agractaSyncAvisoToque(); return; }
    if(_unsavedChanges && typeof cloudSave==='function'){ cloudBadge('saving'); cloudSave(); } else if(typeof cloudResync==='function'){ cloudResync(); } }catch(e){} }; document.body.appendChild(el); }
  /* "sem internet" era impreciso e assustava sem razão: clima, NDVI e solo seguem
     consultando a rede normalmente nesse estado. O que está parado é a SINCRONIZAÇÃO
     com a nuvem — e é isso que o selo deve dizer. */
  var L={saving:'↻ salvando na nuvem…', error:'⚠ não subiu — toque para salvar', offline:'⌁ sessão local · sem sincronização', idle:''};
  kind=kind||'idle';
  /* AVISO QUE AINDA VALE NÃO SOME. Um envio que não subiu (ou a pausa de um
     laço de regravação) fica no selo até um envio dar certo: antes, a leitura
     seguinte chamava cloudBadge('saving') e escondia o aviso, e a pessoa via
     "Estudo salvo!" sem saber que nada tinha chegado à nuvem. */
  if(kind!=='error' && kind!=='offline' && window._agSyncAviso){ kind='error'; txt=window._agSyncAviso; }
  /* "SALVO NESTE APARELHO" SÓ QUANDO FOI GRAVADO (firebase-sync.js, localEstado).
     Guarda o último pedido para repintar quando o cofre responder. Se nenhuma
     das duas gravações locais deu certo e a edição ainda não subiu, o selo de
     falha vence qualquer outro, inclusive o de rede. */
  window._cbUltimo=[kind,txt];
  var _loc='ok'; try{ if(typeof window.agractaLocalEstado==='function') _loc=window.agractaLocalEstado(); }catch(_e){}
  if(_loc==='falhou' && _unsavedChanges){
    kind='error'; txt='=⚠ esta edição não foi salva neste aparelho (sem espaço para gravar) · não feche o app';
  } else if(_loc!=='ok' && txt){
    txt=String(txt).replace(/salvo (neste|no) aparelho/g,_loc==='pendente'?'salvando neste aparelho…':'não gravou neste aparelho');
  }
  clearTimeout(window._cbHideT); clearTimeout(window._cbShowT);
  function _paint(){
    var msg=(L[kind]||'');
    /* Prefixo '=' permite ao sincronizador fornecer uma mensagem completa sem
       repetir "sessão local" ou "sem sincronização" duas vezes. */
    if(txt&&String(txt).charAt(0)==='=') msg=String(txt).slice(1);
    else if(txt) msg+=' '+txt;
    el.className='cloud-badge cb-'+kind; el.textContent=msg; el.style.display='block'; el.style.opacity='1';
  }
  if(kind==='error' || kind==='offline'){
    _paint(); /* SÓ problema real fica visível (tocável p/ tentar salvar). Nada de "salvando/salvo". */
  } else {
    /* salvando / salvo / idle => SEMPRE invisível — acaba o piscar de vez, mesmo em conexão lenta/iPad */
    el.style.display='none';
  }
}

/* ESTADO ESTACIONADO E ESTADO VELHO ===========================================
   Uma leitura da nuvem que chega no meio de uma edição de quadra/avaliação fica
   guardada em `_cloudPending` e só é aplicada quando a edição termina. Entre
   guardar e aplicar pode passar bastante tempo — e o que for GRAVADO nesse
   intervalo não está dentro do estado guardado.

   A rede de proteção era `if(_unsavedChanges)`: havendo edição pendente, o
   estado guardado passa por um merge antes de entrar. Mas basta o push do
   intervalo dar certo — que é o caso NORMAL, não o excepcional — para
   `_unsavedChanges` voltar a false; aí o estado guardado entra CRU e o
   `data=st.data` lá embaixo troca a memória inteira por um retrato anterior
   àquela gravação. É assim que um estudo finalizado volta a aparecer aberto,
   na agenda e na ficha da quadra, sem que ninguém tenha reaberto nada.

   Estado estacionado é velho POR CONSTRUÇÃO. Ele volta pelo merge, sempre —
   que é união e portanto não descarta nem o lado de cá nem o de lá. */
var _cloudPendingParked=false;
/* Campo do app (_formulario) na tela. Escondido por outro caminho não segura nada. */
function _campoAberto(){ var o=window._agFormAberto; return !!(o&&o.style&&o.style.display!=='none'); }
/* A exclusão feita em outro aparelho vence, mas o que estava aqui sem subir ia
   embora sem ninguém saber. Guarda uma cópia e diz o que saiu. */
function _avisaExcluidoFora(aqui, junto){
  try{
    var sairam=[], ids=function(l){ var o={}; (l||[]).forEach(function(x){ if(x&&x.id) o[x.id]=1; }); return o; }, vivos={};
    Object.keys(junto||{}).forEach(function(q){ ((junto[q]||{}).estudos||[]).forEach(function(s){ if(s&&s.id) vivos[s.id]=s; }); });
    Object.keys(aqui||{}).forEach(function(q){ ((aqui[q]||{}).estudos||[]).forEach(function(s){
      if(!s||!s.id) return;
      var nome=s.codigo||s.nome||'estudo', m=vivos[s.id];
      if(!m){ if((s.avaliacoes||[]).length||(s.aplicacoes||[]).length) sairam.push(nome); return; }
      var va=ids(m.avaliacoes), vp=ids(m.aplicacoes);
      (s.avaliacoes||[]).forEach(function(a){ if(a&&a.id&&!va[a.id]&&Object.keys(a.notas||{}).length) sairam.push(nome+', avaliação de '+isoToBR(a.data)); });
      (s.aplicacoes||[]).forEach(function(a){ if(a&&a.id&&!vp[a.id]) sairam.push(nome+', aplicação de '+isoToBR(a.data)); });
    }); });
    if(!sairam.length) return;
    safetyBackup('antes de aceitar exclusão de outro aparelho');
    if(typeof _stxToast==='function') _stxToast('Excluído em outro aparelho: '+sairam.slice(0,3).join('; ')+(sairam.length>3?' e mais '+(sairam.length-3):'')+'. A versão deste aparelho ficou em Cópias de segurança.');
  }catch(e){}
}
function cloudApply(st){
  if(!st) return;
  /* Um retorno atrasado não pode desfazer uma restauração já feita aqui. */
  if(_restoreGeneration(st)<_restoreGeneration({data:data})) return;
  var _parked=_cloudPendingParked; _cloudPendingParked=false;
  /* não atropela edição de quadra, avaliação ou campo aberto (_formulario) —
     guarda e aplica ao terminar */
  if(window._qEditing || window._avEditing || _campoAberto()){ _cloudPending=st; _cloudPendingParked=true; return; }
  /* não aplica um estado MAIS ANTIGO sobre um mais novo (protege de push obsoleto/realtime) */
  if(st.rev!=null && _cloudRev!=null && st.rev < _cloudRev){ return; }
  /* Registro que só existe neste aparelho (estudo, avaliação, aplicação ou
     quadra com estudos) entra pelo merge mesmo com o sinal de pendente
     desligado. O sinal é um só para o aparelho inteiro e pode estar desligado
     com coisa local que nunca subiu (outra aba gravou e o desligou, envio que
     falhou sem marcar). Antes, a leitura da nuvem trocava tudo e esses
     registros sumiam (19/12: estudos de teste da quadra G1). Lápide da nuvem
     continua tirando o que outro aparelho excluiu. */
  var _soAqui=!(typeof window!=='undefined'&&window._cloudSemUniao) && !_unsavedChanges && !_parked && _restoreGeneration(st)===_restoreGeneration(cloudState()) && _temSoNesteAparelho(cloudState(), st);
  if(_unsavedChanges || _parked || _soAqui){
    st=cloudMerge(cloudState(), st);
    _avisaExcluidoFora(data, st.data);
    if(_soAqui){ try{ setUnsavedChanges(true); }catch(e){} }
    setTimeout(cloudSaveSoon, 50);
  }
  var restored=_restoreGeneration(st)>_restoreGeneration(cloudState());
  /* Uma restauração vinda de outro aparelho substitui tudo daqui, inclusive o
     que ainda não subiu. Guarda uma cópia antes, como na restauração local. */
  if(restored){ try{ safetyBackup('antes de aceitar uma restauração de outro aparelho'); }catch(e){} }
  _cloudApplying=true;
  try{
    if(restored){
      _delQuadras={};_delLocais={};_delNotas={};_delItens={};_delRZ={};saveDelRZ();
      if(typeof _delEquip!=='undefined') _delEquip={};
    }
    if(st.rev!=null) _cloudRev=st.rev;
    if(st.data && typeof st.data==='object'){ data=st.data; _tcRetrato(data);
      /* Sem espaço, o carimbo do cofre não avança e a próxima abertura usa o cofre. */
      try{ localStorage.setItem("iracema-v7", JSON.stringify(data)); window._agractaLocalSaveOk=true; }catch(e){ window._agractaLocalSaveOk=false; } }
    if(st.qgeo && typeof st.qgeo==='object'){ QGEO=st.qgeo; saveQGEO(); }
    if(st.qgeots && typeof st.qgeots==='object'){ QGEO_TS=st.qgeots; saveQGEOTS(); }
    if(Object.prototype.hasOwnProperty.call(st,'georef')){ _geo=st.georef; saveGeoref(_geo); }
    if(st.georefts!=null){ GEOREF_TS=st.georefts; saveGeorefTS(); }
    if(st.locais && typeof st.locais==='object'){ LOCAIS=st.locais; try{ localStorage.setItem(LOCAIS_KEY, JSON.stringify(LOCAIS)); }catch(e){} }
    if(st.qlocal && typeof st.qlocal==='object'){ QLOCAL=st.qlocal; try{ localStorage.setItem(QLOCAL_KEY, JSON.stringify(QLOCAL)); }catch(e){} }
    if(st.qnome && typeof st.qnome==='object'){ QNOME=st.qnome; try{ localStorage.setItem(QNOME_KEY, JSON.stringify(QNOME)); }catch(e){} }
    if(st.qnomets && typeof st.qnomets==='object'){ QNOME_TS=st.qnomets; }
    if(st.qlocalts && typeof st.qlocalts==='object'){ QLOCAL_TS=st.qlocalts; }
    if(st.locaists && typeof st.locaists==='object'){ LOCAIS_TS=st.locaists; }
    saveCfgTS();
    if(st._deletedRandomizacoes && typeof st._deletedRandomizacoes==='object'){ _delRZ=_mergeTombs(_delRZ, st._deletedRandomizacoes); saveDelRZ(); }
    if(Array.isArray(st.randomizacoes)){ RZLIB=normalizeRZLib(st.randomizacoes); try{ localStorage.setItem(RZLIB_KEY, JSON.stringify(RZLIB)); }catch(e){} }
    if(st._deletedQuadras && typeof st._deletedQuadras==='object'){ _delQuadras=_mergeTombs(_delQuadras, st._deletedQuadras); }
    if(st._deletedLocais && typeof st._deletedLocais==='object'){ _delLocais=_mergeTombs(_delLocais, st._deletedLocais); }
    if(st.notas_campo && Array.isArray(st.notas_campo)){ NOTAS_CAMPO=st.notas_campo; try{ localStorage.setItem(NOTAS_CAMPO_KEY, JSON.stringify(NOTAS_CAMPO)); }catch(e){} }
    if(st._deletedNotas && typeof st._deletedNotas==='object'){ _delNotas=_mergeTombs(_delNotas, st._deletedNotas); try{ localStorage.setItem(DELN_KEY, JSON.stringify(_delNotas)); }catch(e){} }
    if(st.itens && typeof st.itens==='object'){ ensureItens(); ITENS=st.itens; }
    if(st.itensts && typeof st.itensts==='object'){ ITENS_TS=st.itensts; }
    if(st._deletedItens && typeof st._deletedItens==='object'){ _delItens=_mergeTombs(_delItens, st._deletedItens); }
    try{ saveItens(); }catch(e){}
    if(typeof ensureEquip==='function'){
      if(st.equipamentos && typeof st.equipamentos==='object'){ ensureEquip(); EQUIP=st.equipamentos; }
      if(st.equipamentosts && typeof st.equipamentosts==='object'){ EQUIP_TS=st.equipamentosts; }
      if(st._deletedEquipamentos && typeof st._deletedEquipamentos==='object'){ _delEquip=_mergeTombs(_delEquip, st._deletedEquipamentos); }
      try{ saveEquip(); }catch(e){}
    }
    if(typeof ensureTarefas==='function'){
      if(st.tarefas && typeof st.tarefas==='object'){ ensureTarefas(); TAREFAS=st.tarefas; }
      if(st.tarefasts && typeof st.tarefasts==='object'){ TAREFAS_TS=st.tarefasts; }
      try{ saveTarefas(); }catch(e){}
    }
    saveDelTombs();
    if(QGEO){ Object.keys(QGEO).forEach(function(id){ if(!data[id]) data[id]={cultura:'',cultivar:'',plantio:'',area:null,estudos:[]}; }); }
    ensureLocais(); if(typeof buildLocalChip==='function') buildLocalChip();
    render(); try{ enquadrarLocalInicial(); }catch(e){}
    _avisaAssinaturaCaida();
    if(typeof updateAgendaBadge==='function') updateAgendaBadge();
    enforceAccess();
  }catch(e){
    if(window.AgractaRuntime)window.AgractaRuntime.report('sincronização','Os dados chegaram, mas a atualização da tela falhou.',e&&e.message);
    console.error('[Agracta] aplicação do estado sincronizado:',e);
  }
  _cloudApplying=false;
}
var _cloudAllowShrink=false; /* exclusão de quadra/local: merge preserva adições de outros + tombstone remove o alvo */
var _cloudReplace=false; /* restauração/import: grava o estado como está (substitui, sem merge) */
/* Tombstones de exclusão de QUADRA/LOCAL — deletar SEM perder o que outro aparelho adicionou. */
var DELQ_KEY="iracema-delq-v1", DELL_KEY="iracema-dell-v1";
var _delQuadras=(function(){try{return JSON.parse(localStorage.getItem(DELQ_KEY)||'{}')||{};}catch(e){return {};}})();
var _delLocais=(function(){try{return JSON.parse(localStorage.getItem(DELL_KEY)||'{}')||{};}catch(e){return {};}})();
function saveDelTombs(){ try{ localStorage.setItem(DELQ_KEY,JSON.stringify(_delQuadras)); localStorage.setItem(DELL_KEY,JSON.stringify(_delLocais)); }catch(e){} }
/* ===== Merge por entidade: une quadras/estudos/aplicações/avaliações por id, p/ NÃO perder
   o que outro aparelho adicionou quando dois salvam quase ao mesmo tempo. ===== */
/* Item RECRIADO depois da exclusão sobrevive à lápide — mesma regra que qViva() usa para quadras.
   Sem isso, ids determinísticos (avaliação auto_<data>) nascem já condenados: basta a data ter
   sido excluída uma vez para toda avaliação futura daquela data sumir no primeiro merge. */
function _vivoTomb(x,deleted){
  var t=deleted[x.id];
  if(!t) return true;
  return (x._ts||0) > t;
}
function _mergeById(la,ca,mergeFn,deleted){
  deleted=deleted||{};
  la=la||[]; ca=ca||[]; var byId={}, order=[];
  ca.forEach(function(x){ if(x&&x.id&&_vivoTomb(x,deleted)){ if(!byId[x.id])order.push(x.id); byId[x.id]=x; } });
  la.forEach(function(x){ if(!x||!x.id||!_vivoTomb(x,deleted))return; if(byId[x.id]){ byId[x.id]=mergeFn?mergeFn(x,byId[x.id]):x; } else { order.push(x.id); byId[x.id]=x; } });
  return order.map(function(id){ return byId[id]; });
}
/* MERGE DE LÁPIDES: a mais NOVA vence, nunca "a minha vence".
   ------------------------------------------------------------------------------
   Isto era `_mergeTombs(a,b)`, que copiava b e deixava a por cima — o local vencia
   a nuvem. Numa lápide, cujo valor é a HORA da exclusão, isso não é uma regra:
   é o ponto de vista de quem está executando o merge. E ponto de vista faz o
   merge NÃO CONVERGIR.

   O caso: o aparelho A apaga a quadra às 10h; o B, sem sinal, apaga a mesma às
   12h; a quadra foi mexida às 11h. `_vivoTomb` deixa viver quem tem `_ts` maior
   que a lápide. Com "o local vence", A fica com a lápide das 10h e ressuscita a
   quadra; B fica com a das 12h e a mantém apagada. Mesmos dois estados, respostas
   opostas, e cada sync reimplanta o desacordo — a quadra pisca entre os aparelhos
   para sempre.

   Com o máximo, a decisão não depende de quem está calculando: os dois chegam às
   12h e concordam. É a mesma regra que _mergeDelUsers já usava para a lista de
   autorizados; a das quadras, locais, notas e itens é que tinha ficado para trás.

   Só serve para mapa de lápide (id -> carimbo). Não use para juntar objetos de
   verdade: ali o máximo não quer dizer nada. */
/* Fusão simples de dois objetos: o de `a` vence campo a campo. É o que o
   `__config` precisa — ele guarda TEXTO (e-mail do administrador, hash da senha,
   nomes de assinatura por e-mail), e a prioridade ali é por PAPEL: o lado do
   administrador vence o do técnico.

   Existe separada de `_mergeTombs` porque as duas responderam a mesma pergunta
   por muito tempo e não deviam. Ver o comentário da outra: lápide guarda hora, e
   hora se resolve pelo máximo; texto não tem máximo. Passar o `__config` pelo
   máximo transformava `Number('machadovictorchaves@gmail.com')` em NaN e gravava
   ZERO no lugar do e-mail, da senha e da tabela de nomes. */
/* HORA DA MESCLA. Quem decide qual edição vence é o carimbo _ts; com o relógio
   do celular, um aparelho adiantado 1 h vencia uma correção feita 30 min depois
   em outro. O acesso-horario.js já mede o desvio para a hora do servidor; aqui
   ele passa a valer para todo carimbo de mescla e lápide.
   DEPOIS DO ANTERIOR (26/12). O desvio só vale depois de medido: a nota de um
   celular ainda não medido fica com hora futura, e a correção feita em seguida,
   com hora certa, perdia para ela. Quem regrava passa o carimbo que está
   substituindo (`ant`): o novo é sempre maior que ele. */
function _agoraTS(ant){
  var t=Date.now();
  try{ var r=(typeof window!=='undefined'&&typeof window.agAcessoRelogio==='function')?window.agAcessoRelogio():null;
       var d=r&&Number(r.desvioMs); if(isFinite(d)) t+=d; }catch(e){}
  ant=Number(ant)||0;
  return ant>=t?ant+1:t;
}
/* CARIMBO (GPS, clima, NDVI, rubrica): registro de fato, junta campo a campo —
   valor vence vazio; os dois com valor, o lado vencedor do registro. Antes o
   carimbo ia inteiro com o registro, e num empate de _ts cada aparelho ficava
   com o seu: um sem GPS, outro com — e um regravava por cima do outro sem fim. */
function _mergeCarimbo(vence, perde){
  if(!vence&&!perde) return undefined;
  var o={},k; perde=perde||{}; vence=vence||{};
  for(k in perde) if(perde[k]!=null) o[k]=perde[k];
  /* A rubrica é indivisível. null explícito é a invalidação ao reabrir,
     diferente de uma cópia antiga que só contém GPS ou clima. */
  if(vence.rubrica!==undefined || vence.assinatura!==undefined){
    ['rubrica','rubricaPor','rubricaNome','rubricaEm','rubricaSignificado','assinatura'].forEach(function(campo){
      delete o[campo];
      if(vence[campo]!==undefined) o[campo]=vence[campo];
    });
  }
  for(k in vence) if(vence[k]!=null) o[k]=vence[k];
  /* O clima é o da data e da hora do evento. Corrigida a data sem rede, o clima
     fica pendente: o do dia antigo, ainda na nuvem, não volta para o lugar. */
  if(vence.climaPendente && (String(vence.dataEvento||'')!==String(perde.dataEvento||'') || String(vence.horaEvento||'')!==String(perde.horaEvento||''))) o.clima=null;
  if(o.clima) delete o.climaPendente;
  return o;
}
/* EMPATE DE _ts com conteúdo diferente: cada aparelho escolhia o SEU lado
   (local) e os dois regravavam um por cima do outro, gastando a cota de leitura
   sem parar. O desempate precisa dar o mesmo resultado nos dois aparelhos: no
   empate vence a NUVEM (como _mergeMapTS já faz) — mas o que só um lado tem
   (campo vazio do outro) não se perde. */
/* CAMPO QUE A PESSOA LIMPA. A mescla parte do lado mais velho e põe o mais
   novo por cima: o campo que o lado novo APAGOU voltava do velho (limpar o
   momento ou a hora de uma avaliação, ou voltar a base dos graus-dia ao
   padrão, durava até a próxima gravação, que subia o valor antigo de novo).
   Estes campos o app apaga de propósito; quando o lado mais novo não os tem,
   eles não voltam. Os outros continuam somando os dois lados, como sempre. */
function _mescla2(la, ca, lt, ct){
  var m={},k, _CAMPOS_APAGAVEIS={momento:1,hora:1,horaAuto:1,grausDia:1};
  if(lt>ct){ for(k in ca)m[k]=ca[k]; for(k in la)m[k]=la[k]; for(k in _CAMPOS_APAGAVEIS) if(!(k in la)) delete m[k]; }
  else if(ct>lt){ for(k in la)m[k]=la[k]; for(k in ca)m[k]=ca[k]; for(k in _CAMPOS_APAGAVEIS) if(!(k in ca)) delete m[k]; }
  else {
    /* empate: nuvem vence onde os dois têm valor; vazio não apaga valor */
    for(k in la)m[k]=la[k];
    for(k in ca){ if(ca[k]!=null || !(k in la)) m[k]=ca[k]; }
  }
  if(la.carimbo||ca.carimbo) m.carimbo=_mergeCarimbo(lt>ct?la.carimbo:ca.carimbo, lt>ct?ca.carimbo:la.carimbo);
  if(lt||ct) m._ts=Math.max(lt,ct);
  return m;
}
function _mergeCampos(a,b){ var o={},k; if(b)for(k in b)o[k]=b[k]; if(a)for(k in a)o[k]=a[k]; return o; }
/* PERFIS DE EQUIPAMENTO NA CONFIGURAÇÃO (27/12): por máquina, vale o mais novo.
   Na conta do administrador o lado local vencia o campo inteiro: dois aparelhos
   dele com perfis diferentes regravavam a configuração um por cima do outro sem
   parar. Na conta do técnico a nuvem vencia, e a máquina calibrada no celular
   nunca subia. Empate: nuvem, igual nos dois aparelhos. */
function _mergePerfisEquip(a,b){
  var o={},k;
  for(k in (b||{})) o[k]=b[k];
  for(k in (a||{})) if(a[k]&&typeof a[k]==='object'&&(!o[k]||(Number(a[k].em)||0)>(Number(o[k].em)||0))) o[k]=a[k];
  return o;
}
function _mergeTombs(a,b){
  var o={},k;
  a=a||{}; b=b||{};
  for(k in b) o[k]=b[k];
  for(k in a) o[k]=Math.max(Number(o[k])||0, Number(a[k])||0);
  return o;
}
/* Lista de autorizados (BPL): UNIÃO por email — acumula e NUNCA some por aparelho zerado. 'delUsers' = lápides p/ remover. */
function _mergeDelUsers(a,b){ var o={},k; a=a||{}; b=b||{}; for(k in b)o[k]=b[k]; for(k in a){ o[k]=Math.max(o[k]||0, a[k]||0); } return o; }
function _mergeAllowedUsers(la,ca,del){
  la=Array.isArray(la)?la:[]; ca=Array.isArray(ca)?ca:[]; del=del||{};
  var by={}; function add(u){ if(!u||typeof u.email!=='string')return; var e=u.email.toLowerCase().trim(); if(!e)return; var ex=by[e]; if(!ex||(u.addedAt||0)>(ex.addedAt||0)) by[e]=u; }
  ca.forEach(add); la.forEach(add);
  var out=[]; Object.keys(by).forEach(function(e){ var u=by[e]; if((u.addedAt||0) >= (del[e]||0)) out.push(u); }); return out;
}
/* Por id, a edição mais nova (updatedAt) vence; empate: nuvem. Item com lápide
   igual ou mais nova que a última edição fica de fora (excluído não volta). */
function _mergeRZLib(a,b,del){
  del=del||{};
  return normalizeRZLib((b||[]).concat(a||[]).map(function(x){ return x&&typeof x==='object'?Object.assign({},x):x; }))
    .filter(function(x){ return !(del[x.id] && del[x.id]>=(x.updatedAt||0)); });
}
/* A lápide nasce mais nova que o item que ela apaga (26/12). */
function _lapideQuadraTS(id){ return _agoraTS(Math.max(Number(((typeof data==='object'&&data&&data[id])||{})._ts)||0,Number((QGEO_TS||{})[id])||0,Number(_delQuadras[id])||0)); }
function _markDeleted(o,key,id){
  if(!o||!id)return; if(!o[key]||typeof o[key]!=='object')o[key]={};
  var lista=o[{_deletedStudies:'estudos',_deletedAplicacoes:'aplicacoes',_deletedAvaliacoes:'avaliacoes'}[key]], ant=Number(o[key][id])||0;
  (Array.isArray(lista)?lista:[]).forEach(function(x){ if(x&&x.id===id) ant=Math.max(ant,Number(x._ts)||0); });
  o[key][id]=_agoraTS(ant);
}
/* Merge de UMA avaliação: une variáveis/tipos e notas por parcela/tratamento e variável.
   Células com metadado usam a edição mais recente; vazio antigo não apaga valor novo. */
/* LÁPIDE DE COLUNA. `variaveis` se mescla por união: a coluna removida (ou o
   nome antigo de uma renomeada) voltava da outra cópia com os valores velhos, e
   "Severidade" renomeada para "Severidade (%)" ficava duplicada em todas as
   avaliações. Remover e renomear registram {v, ts} em `_varsDel`; adicionar
   registra em `_varsAdd`. Lista de pares, não mapa: o nome da variável é texto
   livre e não pode virar nome de campo no Firestore. */
function _varsMapa(lista){
  var o={}; (Array.isArray(lista)?lista:[]).forEach(function(x){
    if(x&&typeof x.v==='string'){ var t=Number(x.ts)||0; if(!(o[x.v]>=t)) o[x.v]=t; }
  }); return o;
}
function _varsLista(mapa){ return Object.keys(mapa||{}).sort().map(function(v){ return {v:v,ts:mapa[v]}; }); }
function _varsMarca(av,campo,nome,ts){
  if(!av||!nome) return;
  /* Readicionar vale depois da remoção, e remover depois da adição (26/12). */
  var m=_varsMapa(av[campo]), outra=_varsMapa(av[campo==='_varsDel'?'_varsAdd':'_varsDel'])[nome];
  m[nome]=Math.max(m[nome]||0,ts||_agoraTS(),(outra||0)+1); av[campo]=_varsLista(m);
}
/* Hora da célula para a mescla: a do lançamento (ts) ou a da troca de parcela
   (`tm`, _remapTratIds em cadastro-salvar.js), a maior. O `ts` continua sendo só
   a hora em que a nota foi lançada. */
function _celTs(m){ return m?Math.max(parseInt(m.ts)||0, parseInt(m.tm)||0):0; }
/* LEITURA DUPLA: hora em que o avaliador `q` mexeu na célula. `notasMeta` é uma
   só para os dois; _avTouchCell guarda quem foi em `leit` ({A:hora,B:hora}). Sem
   esse registro (versão anterior, agente), não dá para saber de quem é a hora:
   vale no máximo a do mapa do avaliador, que é carimbado a cada gravação dele. */
function _celTsLeitor(m,q,tq){
  var t=_celTs(m); if(!t) return 0;
  var l=(m.leit&&typeof m.leit==='object')?m.leit:null, mx=0, k;
  if(l) for(k in l) mx=Math.max(mx,parseInt(l[k])||0);
  if(l && mx>=t) return parseInt(l[q])||0;
  return Math.max(parseInt(l&&l[q])||0, Math.min(t,tq||0));
}
function _mergeAval(la,ca){
  /* campos escalares (data/tipo/bbch/obs): a edição mais NOVA vence; empate/sem carimbo: nuvem, sem apagar valor */
  var _lt=la._ts||0, _ct=ca._ts||0;
  var m=_mescla2(la,ca,_lt,_ct);
  _avTcMescla(m,la,ca,_TCA);
  var vars=(ca.variaveis||[]).slice();
  (la.variaveis||[]).forEach(function(v){ if(vars.indexOf(v)<0) vars.push(v); });
  m.variaveis=vars;
  var recente=_lt>_ct?la:ca, anterior=recente===la?ca:la;
  m.tipos=Object.assign({},anterior.tipos,recente.tipos);
  m.varcfg=Object.assign({},anterior.varcfg,recente.varcfg);
  var cN=ca.notas||{}, lN=la.notas||{}, cM=ca.notasMeta||{}, lM=la.notasMeta||{}, trats={}, tr;
  var cB=ca.bruto||{}, lB=la.bruto||{};
  for(tr in cN)trats[tr]=1; for(tr in lN)trats[tr]=1; for(tr in cM)trats[tr]=1; for(tr in lM)trats[tr]=1;
  for(tr in cB)trats[tr]=1; for(tr in lB)trats[tr]=1;
  var notas={}, metas={}, brutos={}, mortas={};
  function mts(meta,row,v){ return _celTs(meta&&meta[row]&&meta[row][v]); }
  Object.keys(trats).forEach(function(tr){
    var cr=cN[tr]||{}, lr=lN[tr]||{}, cols={}, row={}, metaRow={}, brutoRow={}, vv;
    for(vv in cr)cols[vv]=1; for(vv in lr)cols[vv]=1;
    if(cM[tr])for(vv in cM[tr])cols[vv]=1; if(lM[tr])for(vv in lM[tr])cols[vv]=1;
    if(cB[tr])for(vv in cB[tr])cols[vv]=1; if(lB[tr])for(vv in lB[tr])cols[vv]=1;
    Object.keys(cols).forEach(function(v){
      var hasC=Object.prototype.hasOwnProperty.call(cr,v), hasL=Object.prototype.hasOwnProperty.call(lr,v);
      var cv=hasC?cr[v]:undefined, lv=hasL?lr[v]:undefined, ct=mts(cM,tr,v), lt=mts(lM,tr,v);
      var src=null;
      /* Empate fica com a nuvem, inclusive a autoria. Sem carimbo,
         preserve o único valor preenchido das versões antigas. */
      if(!hasC) src=hasL?'l':null;
      else if(!hasL) src='c';
      else if(lt||ct) src=lt>ct?'l':'c';
      else src=(cv===''||cv==null) && lv!=='' && lv!=null?'l':'c';
      if(src==='l') row[v]=lv; else if(src==='c') row[v]=cv;
      /* o BRUTO acompanha o lado que venceu a célula (o carimbo de _avTouchCell cobre os dois).
         Se o vencedor não trouxe bruto, herda o do outro — não joga fora sub-amostra de um
         aparelho só porque o outro mexeu no derivado. */
      var lb=(lB[tr]||{})[v], cb=(cB[tr]||{})[v];
      var b=(src==='c')?((cb!==undefined)?cb:lb):((lb!==undefined)?lb:cb);
      /* Célula que mudou de parcela (`tm`): o bruto do outro lado é de outro tratamento. */
      var mv=((src==='c'?cM:lM)[tr]||{})[v]; if(mv&&(parseInt(mv.tm)||0)>(parseInt(mv.ts)||0)&&ct!==lt) b=(src==='c')?cb:lb;
      if(b!==undefined) brutoRow[v]=b;
      var origem=src==='l'?lM:cM;
      if(src && origem[tr] && origem[tr][v]) metaRow[v]=origem[tr][v];
    });
    notas[tr]=row;
    if(Object.keys(metaRow).length) metas[tr]=metaRow;
    if(Object.keys(brutoRow).length) brutos[tr]=brutoRow;
  });
  m.notas=notas;
  m.notasMeta=metas;
  m.bruto=brutos;
  var vDel=_mergeTombs(_varsMapa(la._varsDel),_varsMapa(ca._varsDel)), vAdd=_mergeTombs(_varsMapa(la._varsAdd),_varsMapa(ca._varsAdd));
  if(Object.keys(vDel).length){
    Object.keys(vDel).forEach(function(v){
      var morte=Number(vDel[v])||0, viva=(Number(vAdd[v])||0)>morte;
      /* Célula gravada DEPOIS da remoção (aparelho que não soube dela) mantém a coluna. */
      if(!viva) Object.keys(metas).forEach(function(tr){ if(!viva && metas[tr] && metas[tr][v] && _celTs(metas[tr][v])>morte) viva=true; });
      if(viva) return;
      m.variaveis=m.variaveis.filter(function(x){ return x!==v; }); mortas[v]=1;
      delete m.tipos[v]; delete m.varcfg[v];
      [notas,metas,brutos].forEach(function(mm){ Object.keys(mm).forEach(function(tr){ if(mm[tr]) delete mm[tr][v]; }); });
    });
    m._varsDel=_varsLista(vDel);
  }
  if(Object.keys(vAdd).length) m._varsAdd=_varsLista(vAdd);
  /* LEITURA DUPLA: A e B costumam ler em celulares diferentes. `avaliadores`
     vinha inteiro do lado mais novo, e a leitura de um avaliador sumia quando o
     outro gravava depois. Junta avaliador a avaliador, célula a célula (o lado
     mais novo vence só onde os dois têm valor), e refaz a média.
     CARIMBO POR AVALIADOR. Só a união célula a célula não sabia apagar nem corrigir: valor preenchido sempre vencia o vazio, e o
     conjunto seguia o `_ts` da avaliação, que sobe quando QUALQUER um dos dois
     grava — a correção de A voltava ao valor antigo assim que B lançava a dele
     noutro celular. Quem grava o mapa de um avaliador (grade, Salvar, ligar a
     leitura dupla) carimba `avaliadores[q]._ts`; com carimbo, o mapa de notas
     mais novo daquele avaliador vence inteiro (empate: nuvem). Dado antigo, sem
     carimbo, segue a união de antes — e um lado carimbado só vence o outro sem
     carimbo quando é mais novo que a avaliação inteira daquele lado (o mapa sem
     carimbo não pode ter sido gravado depois disso).
     CÉLULA A CÉLULA (26/12). O mapa inteiro do lado mais novo apagava o que o mesmo
     avaliador lançou em outro aparelho (celular sem sinal, agente). Agora decide
     a hora da célula (_celTsLeitor); empate ou sem hora, fica o lado de antes, e
     a parcela que ele nunca teve vem do outro. */
  if(la.avaliadores||ca.avaliadores){
    var novo=(_lt>_ct)?la:ca, av2={};
    var lAv=la.avaliadores||{}, cAv=ca.avaliadores||{};
    var _rTs=function(r){ return (r&&typeof r==='object')?(Number(r._ts)||0):0; };
    var _une=function(d,r,soCampos){
      if(!r||typeof r!=='object') return;
      Object.keys(r).forEach(function(f){ if(f!=='notas'&&f!=='_ts'&&r[f]!=null&&r[f]!=='') d[f]=r[f]; });
      if(soCampos) return;
      Object.keys(r.notas||{}).forEach(function(pc){
        var lin=r.notas[pc]||{}, dst=d.notas[pc]||(d.notas[pc]={});
        Object.keys(lin).forEach(function(v){ if(lin[v]!==''&&lin[v]!=null) dst[v]=lin[v]; else if(!(v in dst)) dst[v]=lin[v]; });
      });
    };
    var _qs={}; Object.keys(lAv).forEach(function(q){ _qs[q]=1; }); Object.keys(cAv).forEach(function(q){ _qs[q]=1; });
    Object.keys(_qs).forEach(function(q){
      var rl=lAv[q], rc=cAv[q];
      if(rl&&typeof rl!=='object') rl=null; if(rc&&typeof rc!=='object') rc=null;
      if(!rl&&!rc) return;
      var tl=_rTs(rl), tc=_rTs(rc), inteiro=null;
      if(rl&&rc){
        if(tl&&tc) inteiro=(tl>tc)?rl:rc;
        else if(tl&&tl>_ct) inteiro=rl;
        else if(tc&&tc>_lt) inteiro=rc;
      }
      var d={nome:'',notas:{}}, rv=(novo===la)?rc:rl, rn=(novo===la)?rl:rc;
      _une(d,rv,!!inteiro); _une(d,rn,!!inteiro);
      if(inteiro){
        var outro=(inteiro===rl)?rc:rl, mI=(inteiro===rl)?lM:cM, mO=(inteiro===rl)?cM:lM;
        var tI=_rTs(inteiro)||((inteiro===rl)?_lt:_ct), tO=_rTs(outro)||((inteiro===rl)?_ct:_lt);
        d.notas=JSON.parse(JSON.stringify(inteiro.notas||{}));
        if(inteiro.bruto!==undefined||outro.bruto!==undefined) d.bruto=JSON.parse(JSON.stringify(inteiro.bruto||{}));
        var _tem=function(o,p,v){ return !!(o&&o[p]&&Object.prototype.hasOwnProperty.call(o[p],v)); };
        var _pes={}; [inteiro.notas,inteiro.bruto,outro.notas,outro.bruto].forEach(function(o){ Object.keys(o||{}).forEach(function(p){ Object.keys(o[p]||{}).forEach(function(v){ (_pes[p]=_pes[p]||{})[v]=1; }); }); });
        Object.keys(_pes).forEach(function(p){ Object.keys(_pes[p]).forEach(function(v){
          var xI=(mI[p]||{})[v], xO=(mO[p]||{})[v], hI=_celTsLeitor(xI,q,tI), hO=_celTsLeitor(xO,q,tO);
          var nI=_tem(inteiro.notas,p,v), nO=_tem(outro.notas,p,v), bO=_tem(outro.bruto,p,v), usa=false;
          if(hO>hI){
            var leitO=parseInt(xO&&xO.leit&&xO.leit[q])||0;
            usa=nO||bO||(leitO>hI);
          }
          else if(!nI&&!_tem(inteiro.bruto,p,v)) usa=nO||bO;
          if(!usa) return;
          if(nO) (d.notas[p]=d.notas[p]||{})[v]=outro.notas[p][v];
          else if(nI){ delete d.notas[p][v]; if(!Object.keys(d.notas[p]).length) delete d.notas[p]; }
          if(bO){ if(!d.bruto) d.bruto={}; (d.bruto[p]=d.bruto[p]||{})[v]=JSON.parse(JSON.stringify(outro.bruto[p][v])); }
          else if(d.bruto&&_tem(d.bruto,p,v)){ delete d.bruto[p][v]; if(!Object.keys(d.bruto[p]).length) delete d.bruto[p]; }
        }); });
      }
      if(tl||tc) d._ts=Math.max(tl,tc);
      /* coluna removida sai também da leitura de cada um, senão a média a trazia de volta */
      [d.notas,d.bruto].forEach(function(mm){ Object.keys(mm||{}).forEach(function(p){ Object.keys(mortas).forEach(function(v){ if(mm[p]) delete mm[p][v]; }); }); });
      av2[q]=d;
    });
    /* A hora de cada avaliador se junta pela maior; a célula fica com o registro mais novo. */
    [lM,cM].forEach(function(o){ Object.keys(o).forEach(function(p){ Object.keys(o[p]||{}).forEach(function(v){
      if(mortas[v]) return;
      var x=(lM[p]||{})[v], y=(cM[p]||{})[v], r=(!y||(x&&_celTs(x)>_celTs(y)))?x:y, l={}, k;
      if(!r) return;
      [x,y].forEach(function(z){ if(z&&z.leit) for(k in z.leit) l[k]=Math.max(l[k]||0,parseInt(z.leit[k])||0); });
      r=Object.assign({},r); if(Object.keys(l).length) r.leit=l;
      (metas[p]=metas[p]||{})[v]=r;
    }); }); });
    m.avaliadores=av2;
    if(m.duplaLeitura&&typeof avConsolidar==='function'){ try{ avConsolidar(m); }catch(e){} }
  }
  return m;
}
/* APLICAÇÃO: a edição mais nova vence — mas REGISTRO DE FATO não se perde.
   ------------------------------------------------------------------------------
   Isto devolvia o objeto inteiro do lado mais novo, e só. Numa aplicação isso
   apaga coisas que não são "versão antiga de um campo": são o registro de algo
   que aconteceu uma vez e não acontece de novo.

   O caso real: de manhã, no campo, o técnico carimba o início da aplicação (hora
   e clima), termina, carimba o fim, e grava a memória de cálculo na calculadora.
   À tarde, do escritório, alguém abre a mesma aplicação e corrige a observação.
   A edição da tarde é mais nova, vence o item inteiro — e leva junto o carimbo
   de hora, o clima da aplicação e a MEMÓRIA DE CÁLCULO, que é a prova de quanto
   produto foi para o tanque. Corrigir uma vírgula apagava a evidência BPL.

   A regra que falta aqui o app já escreve em dois lugares: `_fundeAval` faz
   "se o vencedor não tem, herda do perdedor", e a própria gravação da memória
   diz que "regravar não apaga o anterior: a memória antiga vira histórico".

   A lista abaixo é só de campos que ENTRAM E NÃO SAEM. `hora`, `janela` e
   `consumoAvisos` ficam de fora de propósito: esses o app apaga deliberadamente
   quando deixam de valer, e herdá-los ressuscitaria o que alguém removeu. */
var APL_REGISTROS = ['inicio','fim','carimbo','memoriaCalculo'];
function _aplChave(x){
  try{
    return (function ord(v){
      if(v===null||typeof v!=='object') return JSON.stringify(v);
      if(Array.isArray(v)) return '['+v.map(ord).join(',')+']';
      return '{'+Object.keys(v).sort().map(function(k){ return JSON.stringify(k)+':'+ord(v[k]); }).join(',')+'}';
    })(x);
  }catch(e){ return String(x); }
}
/* União da trilha de memórias, sem repetir. A memória CORRENTE do lado perdedor
   entra no histórico: alguém a conferiu e mandou gravar, e o app não descarta
   cálculo conferido só porque o outro aparelho refez o dele depois. */
function _mergeMemorias(novo, velho){
  var out=[], vistos={};
  function junta(lista){
    /* Trilha corrompida (texto, número, objeto) não pode derrubar a
       sincronização inteira: ignora-se o que não é lista e o resto passa. */
    if(!Array.isArray(lista)) return;
    lista.forEach(function(m){
      if(m==null) return;
      var k=_aplChave(m); if(vistos[k]) return;
      vistos[k]=1; out.push(m);
    });
  }
  junta(novo&&novo.memoriasAnteriores);
  junta(velho&&velho.memoriasAnteriores);
  if(velho&&velho.memoriaCalculo && novo && novo.memoriaCalculo &&
     _aplChave(velho.memoriaCalculo)!==_aplChave(novo.memoriaCalculo)){
    junta([velho.memoriaCalculo]);
  }
  return out;
}
/* A TRILHA DE AUDITORIA NAO PODE ENCOLHER =====================================
   `_mergeStudy` junta CAMPO a campo, e um array e um campo: o lado que vence leva
   o seu `audit` inteiro por cima do outro. Dois aparelhos trabalhando o mesmo
   estudo em paralelo — que e o normal aqui — perdem, a cada sync, tudo o que o
   perdedor registrou. Nao e uma perda cosmetica: a entrada "Finalizacao do
   Estudo" mora nessa lista, e com ela some o unico registro de que o estudo
   chegou a ser finalizado.

   Trilha de BPL e ADITIVA por definicao: ninguem edita uma entrada, so
   acrescenta. Entao ela se junta pela UNIAO, como `memoriasAnteriores` ja se
   junta, com a ordem cronologica restabelecida no fim. Uma trilha que encolhe
   nao e trilha.

   A identidade da entrada e carimbo + acao + texto: iguais nos tres, e a MESMA
   entrada vista de dois aparelhos, nao duas.

   Linha que ja esta na nuvem (`ca`) sai como esta la, sem trocar nem tirar: o banco
   recusa o estudo em que uma linha antiga da trilha mudou ou sumiu (27/12). */
function _mergeTrilha(la,ca){
  var out=[], vistos={};
  function junta(lista,daNuvem){
    /* Trilha corrompida (texto, numero, objeto) nao derruba a sincronizacao
       inteira: ignora-se o que nao e lista e o resto passa. */
    if(!Array.isArray(lista)) return;
    lista.forEach(function(e){
      if(e==null || typeof e!=='object') return;
      var k=(e.ts||0)+'|'+(e.iso||'')+'|'+(e.action||'')+'|'+(e.details||''), t;
      if(vistos[k]){ if(!daNuvem) return; t=JSON.stringify(e); if(vistos[k].indexOf(t)>=0) return; vistos[k].push(t); }
      else vistos[k]=[daNuvem?JSON.stringify(e):''];
      out.push(e);
    });
  }
  junta(ca,true); junta(la);
  out.sort(function(x,y){ return (x.ts||0)-(y.ts||0); });
  return out;
}
function _mergeAplicacao(la,ca){
  if(!la||!ca) return la||ca||null;
  var _alt=la._ts||0, _act=ca._ts||0;
  /* empate: a nuvem vence (o mesmo nos dois aparelhos), ver _mescla2 */
  var novo=(_alt>_act) ? la : ca;
  var velho=(novo===ca)?la:ca;
  /* com carimbos diferentes o lado mais novo vai INTEIRO (hora/janela apagadas
     de propósito não voltam); só no empate os campos se juntam (_mescla2) */
  var m;
  if(_alt===_act) m=_mescla2(la,ca,_alt,_act);
  else { m={}; for(var k in novo) m[k]=novo[k];
         if(la.carimbo||ca.carimbo) m.carimbo=_mergeCarimbo(novo.carimbo, velho.carimbo); }
  APL_REGISTROS.forEach(function(f){
    if(m[f]==null && velho[f]!=null) m[f]=velho[f];
  });
  var mem=_mergeMemorias(novo, velho);
  if(mem.length) m.memoriasAnteriores=mem; else delete m.memoriasAnteriores;
  /* BAIXAS EM LOTE (`consumos`) também só entram: é com elas que o app sabe que
     já baixou (aplicacao-memoria.js, "nunca baixa duas vezes"). O lado mais novo
     levava a lista dele inteira — a do aparelho que não tinha visto a baixa — e o
     próximo salvar descontava o lote de novo. União pela chave, sem repetir. */
  var cons=_mergeConsumos(novo.consumos, velho.consumos);
  if(cons) m.consumos=cons;
  _avTcMescla(m,la,ca,_TCP,true);
  return m;
}
/* LOTES E EVENTOS DO ITEM SÓ ENTRAM. O catálogo se mescla por item, o mais
   novo inteiro — e um item é tocado a cada baixa. Dois aparelhos baixando o
   mesmo lote: o evento do que gravou antes sumia (o saldo voltava a subir e a
   aplicação dele dizia que baixou). Nada apaga lote nem evento (itens.js:
   cadeia de custódia é append-only), então os dois lados se unem por id: o lote
   e os campos vêm do vencedor; os eventos que só o outro tinha entram, em ordem
   de registro, e aí o `saldoApos` e a situação são refeitos como itemLoteEvento
   faz. Sem evento novo, o lote fica exatamente como o vencedor mandou. */
function _mergeItemLotes(ven,per){
  if(!ven||typeof ven!=='object'||!per||typeof per!=='object') return ven;
  var lv=Array.isArray(ven.lotes)?ven.lotes:null, lp=Array.isArray(per.lotes)?per.lotes:null;
  if(!lp||!lp.length) return ven;
  var porId={}, mudou=false, lotes=[];
  lp.forEach(function(l){ if(l&&l.id) porId[l.id]=l; });
  var vistos={};
  (lv||[]).forEach(function(l){
    if(!l||!l.id){ lotes.push(l); return; }
    vistos[l.id]=1;
    var o=porId[l.id], ml=o?_mergeLoteEventos(l,o):l;
    if(ml!==l) mudou=true;
    lotes.push(ml);
  });
  lp.forEach(function(l){ if(l&&l.id&&!vistos[l.id]){ vistos[l.id]=1; lotes.push(l); mudou=true; } });
  if(!mudou) return ven;
  var it={}; for(var k in ven) it[k]=ven[k];
  it.lotes=lotes;
  return it;
}
function _numLote(v){
  if(v===''||v==null) return null;
  var n=(typeof v==='number')?v:Number(String(v).replace(',','.'));
  return isFinite(n)?n:null;
}
function _mergeLoteEventos(lv,lp){
  var ev=Array.isArray(lv.eventos)?lv.eventos:[], ep=Array.isArray(lp.eventos)?lp.eventos:[];
  var ids={}; ev.forEach(function(e){ if(e&&e.id) ids[e.id]=1; });
  var extra=ep.filter(function(e){ return e&&e.id&&!ids[e.id]; });
  if(!extra.length) return lv;
  var todos=ev.concat(extra);
  /* Ordem de registro quando todos têm carimbo; senão, a do vencedor e os de fora no fim. */
  if(todos.every(function(e){ return e&&isFinite(Number(e.registradoEm))&&Number(e.registradoEm)>0; })){
    todos=todos.map(function(e,i){ return {e:e,i:i}; })
      .sort(function(a,b){ return (Number(a.e.registradoEm)-Number(b.e.registradoEm))||(a.i-b.i); })
      .map(function(x){ return x.e; });
  }
  var saldo=0, out=todos.map(function(e){
    if(!e||typeof e!=='object') return e;
    /* a mesma conta de itemLoteSaldo/_loteImpacto (itens.js), sem depender dele carregado */
    var n=_numLote(e.impacto);
    if(n==null){
      var q=_numLote(e.quantidade)||0, t=e.tipo;
      n=(t==='recebimento'||t==='entrada'||t==='ajuste')?q:((t==='consumo'||t==='descarte'||t==='devolucao')?-q:0);
    }
    saldo+=n;
    var c={}; for(var k in e) c[k]=e[k];
    c.saldoApos=Math.max(0,Math.round(saldo*1000000)/1000000);
    return c;
  });
  var l={}; for(var k2 in lv) l[k2]=lv[k2];
  l.eventos=out;
  if(l.situacao!=='encerrado'){
    var sf=Math.round(saldo*1000000)/1000000;
    l.situacao=(sf<=0)?'esgotado':'ativo';
  }
  return l;
}
function _mergeConsumos(a,b){
  if(!Array.isArray(a)&&!Array.isArray(b)) return null;
  var out=[], vistos={};
  [a,b].forEach(function(lista){
    if(!Array.isArray(lista)) return;
    lista.forEach(function(x){
      if(x==null) return;
      /* chave + evento: a mesma baixa vista dos dois aparelhos é uma só; duas
         baixas da mesma chave feitas em paralelo (cada uma com seu evento no
         lote) ficam as duas, para bater com o que o lote descontou. */
      var k=(x&&typeof x==='object'&&x.chave)?('c:'+x.chave+'|'+(x.eventoId||'')):('j:'+_aplChave(x));
      if(vistos[k]) return;
      vistos[k]=1; out.push(x);
    });
  });
  return out;
}
/* ABERTO OU FECHADO: A TRILHA DECIDE ==========================================
   Reabrir apaga `finalizacao`. Na mescla por campo a cópia mais nova vence nos
   campos que TEM, e um campo que ela não tem vinha da cópia velha: o
   `finalizacao` apagado voltava da nuvem e o estudo reaparecia fechado nos
   outros aparelhos (e no próprio, depois do sync), barrando as avaliações
   lançadas após a reabertura. A trilha já é unida entre os aparelhos; o último
   registro entre finalização e reabertura diz o estado. Sem nenhum dos dois na
   trilha (dado antigo), devolve '' e nada muda. */
function _estadoFechamentoPelaTrilha(audit){
  var ult=null;
  (Array.isArray(audit)?audit:[]).forEach(function(e){
    if(!e||(e.action!=='Finalização do Estudo'&&e.action!=='Reabertura do Estudo')) return;
    var t=e.ts||Date.parse(e.iso||'')||0;
    if(!ult||t>=ult.t) ult={t:t,a:e.action};
  });
  return !ult?'':(ult.a==='Reabertura do Estudo'?'aberto':'fechado');
}
/* HORA POR CAMPO DO ESTUDO (26/12). O estudo tinha um carimbo só: quem registrava
   um desvio ou corrigia uma nota com a cópia anterior aberta vencia por inteiro, e
   a dose que o colega tinha corrigido voltava. `_tc` guarda a hora de cada grupo de
   campos: {_:carimbo do estudo que ele descreve, b:hora dos campos que não estão em
   `c`, c:{grupo:hora}}. Quando `_` não é o `_ts` atual, quem gravou não conhece `_tc`
   (versão anterior, agente) e todos os campos valem `_ts`, como antes.
   As listas com mescla própria (avaliações, aplicações, trilha, desvios…) ficam fora. */
var _TC_FORA={id:1,_ts:1,_tc:1,avaliacoes:1,aplicacoes:1,audit:1,_deletedAplicacoes:1,_deletedAvaliacoes:1,condicaoInicial:1,integracoes:1,gq:1,equipe:1,atribuicoes:1,desvios:1,parcelasPerdidas:1,_perdidasFora:1,finalizacoesAnteriores:1,dispensados:1,dispensadosTs:1,bancada:1,carimbo:1};
/* O desenho do ensaio e o protocolo aprovado só fazem sentido juntos: um grupo só. */
var _TC_DESENHO={tratamentos:1,testemunha:1,numRepeticoes:1,desenho:1,delineamento:1,fatoresSub:1,faixas:1,randomizado:1,randomizacao:1,protocolo:1,protocoloVivo:1,emendas:1,doseModo:1,doseUnidade:1,_renum:1};
var _TC_PAR={estatisticaFinal:'finalizacao',avalMomentos:'avalUnidade',avalHora0:'avalUnidade'};
function _tcGrupo(k){ return _TC_DESENHO[k]?'desenho':(_TC_PAR[k]||k); }
function _tcDe(s){
  var ts=Number(s&&s._ts)||0, t=s&&s._tc;
  if(!t||typeof t!=='object'||Number(t._)!==ts) return {b:ts,c:{}};
  return {b:Number(t.b)||0,c:(t.c&&typeof t.c==='object')?t.c:{}};
}
function _tcHora(t,g){ return Number(t.c[g])||t.b; }
/* Texto de comparação: vazio, ausente, {} e [] são o mesmo; a ordem das chaves não conta. */
function _tcTexto(v){
  if(v===undefined||v===null||v===''||v===false) return '';
  if(Array.isArray(v)) return v.length?'['+v.map(_tcTexto).join(',')+']':'';
  if(typeof v==='object'){
    var ks=Object.keys(v).sort().map(function(k){ var t=_tcTexto(v[k]); return t===''?'':JSON.stringify(k)+':'+t; }).filter(Boolean);
    return ks.length?'{'+ks.join(',')+'}':'';
  }
  return JSON.stringify(v);
}
function _tcLeve(s){ var o={},k; for(k in s) if(!_TC_FORA[k]) o[k]=s[k]; o.id=s.id; return o; }
function _tcNormal(s){ var o=JSON.parse(JSON.stringify(_tcLeve(s))); try{ if(typeof normalizeStudy==='function') o=normalizeStudy(o); }catch(e){} return o; }
/* Grupos em que `b` difere de `a` (os dois já normalizados). */
function _tcMudou(a,b){
  var g={},k,ks={}; for(k in a) ks[k]=1; for(k in b) ks[k]=1;
  for(k in ks) if(!_TC_FORA[k] && _tcTexto(a[k])!==_tcTexto(b[k])) g[_tcGrupo(k)]=1;
  return g;
}
/* O MESMO NA AVALIAÇÃO E NA APLICAÇÃO (27/12). Quem lançava uma nota com a cópia anterior vencia por
   inteiro, e a observação, o tipo ou a data que o colega tinha escrito sumia. Notas têm a
   própria hora (notasMeta); estes campos ganham a deles.
   Dois escreveram a observação sem ver um ao outro: vale a mais nova, e a outra fica em
   `obsConflito` {txt,em}, à vista, até alguém juntar ou descartar. `o` guarda o que quem
   escreveu já tinha visto: {v:[horas substituídas], de:texto substituído}. */
var _TCA={data:['data'],tipo:['tipo'],bbch:['bbch'],obs:['obs','obsConflito'],hora:['hora','horaAuto'],momento:['momento'],grausDia:['grausDia']};
/* Aplicação: data, hora, início e fim são um registro só; a janela sai das condições. */
var _TCP={quando:['data','hora','inicio','fim'],bbch:['bbch'],obs:['obs','obsConflito'],condicoes:['condicoes','janela']};
function _tcaLeve(a,T){ var o={}; Object.keys(T).forEach(function(g){ T[g].forEach(function(f){ if(a[f]!==undefined) o[f]=a[f]; }); }); return o; }
function _tcaRetrato(a,T){ return {ts:Number(a._ts)||0,tc:a._tc,j:JSON.stringify(_tcaLeve(a,T))}; }
function _tcaCada(s,fn){ [['avaliacoes','|',_TCA],['aplicacoes','|p|',_TCP]].forEach(function(l){ (Array.isArray(s[l[0]])?s[l[0]]:[]).forEach(function(a){ if(a&&a.id) fn(a,s.id+l[1]+a.id,l[2]); }); }); }
function _tcaCarimba(a,r,T){
  var ts=Number(a._ts)||0;
  if(!r || ts<=r.ts || (a._tc && Number(a._tc._)===ts)) return;
  var t=_tcDe({_ts:r.ts,_tc:r.tc}), c=Object.assign({},t.c), ant=JSON.parse(r.j), o=(r.tc&&Number(r.tc._)===r.ts&&r.tc.o)||null;
  Object.keys(T).forEach(function(g){
    if(T[g].every(function(f){ return _tcTexto(ant[f])===_tcTexto(a[f]); })) return;
    if(g==='obs'){ var v=((o&&o.v)||[]).concat(_tcHora(t,g),(ant.obsConflito&&ant.obsConflito.em)||[]);
      o={v:v.filter(function(x,i){ return v.indexOf(x)===i; }).slice(-12),de:ant.obs||''}; }
    c[g]=ts;
  });
  if(!Object.keys(c).length && t.b===ts) { delete a._tc; return; }
  a._tc={_:ts,b:t.b,c:c}; if(o) a._tc.o=o;
}
/* `tudo`: na aplicação o lado que mudou o campo vale também quando o apagou. */
function _avTcMescla(m,la,ca,T,tudo){
  var L=_tcDe(la), C=_tcDe(ca), APAGA={momento:1,hora:1,horaAuto:1,grausDia:1,obsConflito:1}, base=Math.max(L.b,C.b), c={}, ts=Number(m._ts)||0, o=null;
  Object.keys(T).forEach(function(g){
    var a=_tcHora(L,g), b=_tcHora(C,g), v=a>b?la:ca, p=a>b?ca:la, X=a>b?L:C, h=Math.max(a,b);
    if(h>base) c[g]=h;
    if(g==='obs') o=(X.c.obs&&v._tc.o)||null;
    if(a===b) return;
    T[g].forEach(function(f){
      /* ▶/⏹ só entram, nunca saem (APL_REGISTROS). */
      if(tudo && APL_REGISTROS.indexOf(f)>=0 && v[f]==null){ if(p[f]!=null) m[f]=p[f]; return; }
      if(f in v) m[f]=v[f]; else if(tudo||APAGA[f]) delete m[f]; else if(f in p) m[f]=p[f]; });
    if(g!=='obs' || !X.c.obs) return;
    var pt=String(p.obs||'').trim(), hp=Math.min(a,b);
    if(pt && pt!==String(v.obs||'').trim() && !(o&&(o.v.indexOf(hp)>=0||pt===String(o.de||'').trim())) && !(m.obsConflito&&m.obsConflito.txt)) m.obsConflito={txt:pt,em:hp};
  });
  if(!Object.keys(c).length && base===ts) delete m._tc;
  else { m._tc={_:ts,b:base,c:c}; if(o) m._tc.o=o; }
}
/* O conflito que nasceu nesta mescla entra na trilha com os dois textos, igual nos dois aparelhos. */
function _obsEmConflito(m,ls,cs){
  [['avaliacoes','Avaliação','avid'],['aplicacoes','Aplicação','aplicacao']].forEach(function(l){ (m[l[0]]||[]).forEach(function(a){
    var q=a&&a.obsConflito; if(!q||!q.txt) return;
    var tinha=[ls,cs].some(function(s){ var x=(s[l[0]]||[]).find(function(y){ return y&&y.id===a.id; }); return x&&x.obsConflito&&x.obsConflito.em===q.em; });
    if(tinha) return;
    var ts=_tcHora(_tcDe(a),'obs');
    var lin={ts:ts,iso:new Date(ts).toISOString(),user:'Agracta (sincronização)',por:null,autenticado:false,action:'Observação em conflito',
      details:l[1]+' de '+(a.data||'sem data')+': duas pessoas escreveram a observação sem ver uma à outra. Vale "'+(a.obs||'(vazia)')+'"; a outra, "'+q.txt+'", espera na '+l[1].toLowerCase()+'.'}; lin[l[2]]=a.id;
    m.audit=_mergeTrilha(m.audit,[lin]);
  }); });
}
/* Retrato de cada estudo como estava na última gravação ou chegada da nuvem. */
var _TC_RET=null;
function _tcCada(d,fn){ Object.keys(d||{}).forEach(function(q){ if(q==='__config') return; (((d[q]||{}).estudos)||[]).forEach(function(s){ if(s&&s.id) fn(s); }); }); }
function _tcRetrato(d){ var r={}; _tcCada(d,function(s){ _tcaCada(s,function(a,k,T){ r[k]=_tcaRetrato(a,T); }); r[s.id]={ts:Number(s._ts)||0,tc:s._tc,j:JSON.stringify(_tcLeve(s))}; }); _TC_RET=r; }
/* Antes de gravar ou enviar: estudo com carimbo novo ganha a hora só nos grupos que mudaram. */
function _tcCarimba(){
  try{
    if(typeof data==='undefined'||!data) return;
    if(!_TC_RET){ var ant=null; try{ ant=JSON.parse(localStorage.getItem('iracema-v7')||'null'); }catch(e){} _tcRetrato(ant||data); }
    _tcCada(data,function(s){
      _tcaCada(s,function(a,k,T){ var x=_TC_RET[k];
        if(x && x.ts===(Number(a._ts)||0)) return; _tcaCarimba(a,x,T); _TC_RET[k]=_tcaRetrato(a,T); });
      var ts=Number(s._ts)||0, r=_TC_RET[s.id];
      if(r && r.ts===ts) return;
      if(r && ts>r.ts && !(s._tc && Number(s._tc._)===ts)){
        var t=_tcDe({_ts:r.ts,_tc:r.tc}), c=Object.assign({},t.c);
        Object.keys(_tcMudou(_tcNormal(JSON.parse(r.j)),_tcNormal(s))).forEach(function(g){ c[g]=ts; });
        s._tc={_:ts,b:t.b,c:c};
      }
      _TC_RET[s.id]={ts:ts,tc:s._tc,j:JSON.stringify(_tcLeve(s))};
    });
  }catch(e){ console.error('[Agracta] hora por campo:',e); }
}
/* PROTOCOLO APROVADO (26/12). Quem aprovou ou emendou vence quem editou a versão
   anterior sem saber: antes o rascunho mais novo trocava a dose aprovada, ou desfazia
   a emenda, e o selo continuava "Aprovado". Vale para todos os campos que a aprovação
   cobre (ProtocoloVivoCore.CAMPOS). A edição que não entrou está na trilha. */
var _TC_PROTO={tipoEstudo:1,cultura:1,variedade:1,alvo:1,alvoSci:1,dataInicio:1,numAplicacoes:1,intervaloDias:1,metodoAplicacao:1,metodoPorTratamento:1,janela:1,avalInicio:1,avalIntervalo:1,avalNum:1,avalMomentos:1,avalHora0:1,avalUnidade:1,avaliacaoProtocolo:1};
function _tcVersao(s){ var p=s&&s.protocoloVivo; return (p&&p.status==='aprovado')?(Number(p.versao)||1):0; }
function _tcEmenda(s){ var e=((s&&s.emendas)||[]).slice(-1)[0]; return e?(e.em||'')+'|'+(e.motivo||''):''; }
/* ASSINATURA DE UM CONTEÚDO QUE NÃO É MAIS ESTE (Victor, 27/12: "Vale a nota nova").
   Alguém assina sem sinal, e um colega já tinha corrigido (ou corrige) uma nota da mesma
   avaliação. Vale a nota mais nova; a assinatura cobria outro valor e cai. A trilha guarda
   quem tinha assinado e cada valor, de e para, e a avaliação volta para "sem assinatura".
   Em estudo finalizado nada cai: ele não reabre sozinho, e o selo diz que o conteúdo mudou. */
function _avAssId(c){ return !c?'':((c.assinatura&&c.assinatura.hash)||(c.rubrica?(c.rubricaEm||'')+'|'+(c.rubricaPor||''):'')); }
function _avMudouAssinada(de,para,v){
  var out=[], cheio=function(v){ return v!=null&&(typeof v==='object'?Object.keys(v).some(function(k){ return cheio(v[k]); }):String(v).trim()!==''); },
      tx=function(v){ return !cheio(v)?'':(typeof v==='object'?_tcTexto(v):String(v).trim()); };
  [['notas',''],['bruto',' (leituras)']].forEach(function(g){
    var o=de[g[0]]||{}, n=para[g[0]]||{}, ps={}, p;
    for(p in o) ps[p]=1; for(p in n) ps[p]=1;
    Object.keys(ps).sort().forEach(function(p){
      var a=o[p]||{}, b=n[p]||{}, vs={}, v; for(v in a) vs[v]=1; for(v in b) vs[v]=1;
      Object.keys(vs).sort().forEach(function(v){ if(tx(a[v])!==tx(b[v])) out.push({parcela:p,variavel:v+g[1],de:tx(a[v]),para:tx(b[v])}); });
    });
  });
  [['data','data'],['tipo','tipo'],['bbch','estádio']].concat(v>=2?[['hora','hora'],['obs','observação'],['momento','momento']]:[]).forEach(function(c){ if(tx(de[c[0]])!==tx(para[c[0]])) out.push({parcela:'',variavel:c[1],de:tx(de[c[0]]),para:tx(para[c[0]])}); });
  if(v>=2){ var L=function(x){ var o={}; Object.keys(x.avaliadores||{}).forEach(function(k){ var q=Object.assign({},x.avaliadores[k]); delete q._ts; o[k]=q; }); return o; }, ld=L(de), lp=L(para);
    ['A','B'].forEach(function(k){ if(tx(ld[k])!==tx(lp[k])) out.push({parcela:'',variavel:'leitura '+k,de:ld[k]?'como assinada':'',para:lp[k]?'mudou':''}); }); }
  var ord=function(x){ return (x.variaveis||[]).slice().sort().join(', '); };
  if(ord(de)!==ord(para)) out.push({parcela:'',variavel:'variáveis',de:ord(de),para:ord(para)});
  return out;
}
function _assinaturaQueCai(m,ls,cs){
  if(m.finalizacao&&m.finalizacao.em) return;
  (m.avaliacoes||[]).forEach(function(a){
    var id=a&&_avAssId(a.carimbo); if(!id) return;
    var acha=function(s){ return (s.avaliacoes||[]).find(function(x){ return x&&x.id===a.id; }); }, l=acha(ls), c=acha(cs);
    if(!l||!c) return;
    var jaCaiu=[l,c].some(function(x){ return x.carimbo&&x.carimbo.assinaturaCaida&&x.carimbo.assinaturaCaida.id===id; });
    var ass=[l,c].filter(function(x){ return _avAssId(x.carimbo)===id; }).map(function(x){ return {x:x,d:_avMudouAssinada(x,a,Number(((a.carimbo||{}).assinatura||{}).v)||1)}; });
    if(!jaCaiu && !ass.some(function(q){ return q.d.length; })) return;
    var confere=function(x){ try{ return AssinaturaCore.conferir(a.carimbo.assinatura,AssinaturaCore.conteudoAvaliacao(x)).ok; }catch(e){ return false; } };
    /* O que foi assinado é o lado em que a assinatura confere. */
    var s=ass.find(function(q){ return confere(q.x); })||ass.slice().sort(function(p,q){ return q.d.length-p.d.length; })[0];
    if(!jaCaiu && !s.d.length) return;
    var k=a.carimbo, quem=k.rubricaNome||(k.assinatura&&k.assinatura.nome)||'', por=k.rubricaPor||(k.assinatura&&k.assinatura.por)||'', em=k.rubricaEm||(k.assinatura&&k.assinatura.em)||'';
    /* O mesmo carimbo nos dois aparelhos, acima do que cada um tem. */
    var ts=Math.max(Number(l._ts)||0,Number(c._ts)||0)+1;
    a.carimbo=Object.assign({},k,{rubrica:null,rubricaEm:null,rubricaPor:null,rubricaNome:null,rubricaSignificado:null,assinatura:null,
      assinaturaCaida:{id:id,por:por,nome:quem,em:em,mudancas:s.d.length}});
    var _t=_tcDe(a); a._tc=Object.assign({},a._tc,{_:ts,b:_t.b,c:_t.c}); a._ts=ts;
    if(jaCaiu) return;
    if(!Array.isArray(m.audit)) m.audit=[];
    m.audit=_mergeTrilha(m.audit,[{ts:ts,iso:new Date(ts).toISOString(),user:'Agracta (sincronização)',por:null,autenticado:false,
      action:'Assinatura anulada',details:'Avaliação de '+(a.data||'sem data')+': assinada por '+(quem||por||'não identificado')+(em?' em '+em:'')+', com nota corrigida em outro aparelho. Vale a nota mais nova; falta assinar de novo. '+
        s.d.slice(0,10).map(function(x){ return (x.parcela?x.parcela+' · ':'')+x.variavel+': '+(x.de||'(vazio)')+' → '+(x.para||'(vazio)'); }).join('; ')+(s.d.length>10?'; e mais '+(s.d.length-10):''),
      avid:a.id,mudancas:s.d,total_mudancas:s.d.length,assinatura:id}]);
  });
}
/* Quem teve a assinatura anulada fica sabendo no aparelho dele, uma vez. */
function _avisaAssinaturaCaida(){
  try{
    var eu=String((_authUser&&_authUser.email)||'').toLowerCase(); if(!eu) return;
    var K='agracta-assinatura-caida', vistos=JSON.parse(localStorage.getItem(K)||'{}'), novos=[];
    _tcCada(data,function(s){ if(s.finalizacao&&s.finalizacao.em) return; (s.avaliacoes||[]).forEach(function(a){
      var c=a&&a.carimbo, q=c&&c.assinaturaCaida; if(!q||_avAssId(c)||String(q.por||'').toLowerCase()!==eu||vistos[q.id]) return;
      vistos[q.id]=1; novos.push((s.codigo||'estudo')+(a.data?' ('+isoToBR(a.data)+')':''));
    }); });
    if(!novos.length) return;
    localStorage.setItem(K,JSON.stringify(vistos));
    _stxToast('Nota corrigida em outro aparelho: a sua assinatura caiu em '+novos.slice(0,3).join(', ')+(novos.length>3?' e mais '+(novos.length-3):'')+'. Confira e assine de novo.',9000);
  }catch(e){}
}
/* Campos do estudo na mescla: em cada grupo vence o lado mais novo; empate: nuvem. */
function _tcMescla(m,ls,cs){
  var L=_tcDe(ls), C=_tcDe(cs), ks={}, gs={}, k;
  /* 1: o protocolo deste lado vence; -1: o da nuvem; 0: campo a campo. */
  var vl=_tcVersao(ls), vc=_tcVersao(cs), proto=vl===vc?0:(vl>vc?1:-1);
  if(vl&&vl===vc&&_tcEmenda(ls)!==_tcEmenda(cs)) proto=_tcHora(L,'desenho')>_tcHora(C,'desenho')?1:-1;
  for(k in ls) ks[k]=1; for(k in cs) ks[k]=1;
  for(k in ks){
    if(_TC_FORA[k]) continue;
    var g=_tcGrupo(k), a=_tcHora(L,g), b=_tcHora(C,g); gs[g]=Math.max(a,b);
    if(proto && (_TC_DESENHO[k]||_TC_PROTO[k])){ var x=proto>0?ls:cs; if(k in x) m[k]=x[k]; else delete m[k]; continue; }
    var v=a>b?ls:cs, p=a>b?cs:ls;
    if((k in v) && (a!==b || v[k]!=null || !(k in p))) m[k]=v[k];
    else if(a!==b && (a>b?L:C).c[g]) delete m[k];
    else if(k in p) m[k]=p[k];
  }
  var base=Math.max(L.b,C.b), c={}, ts=Number(m._ts)||0;
  [L.c,C.c].forEach(function(x){ for(var h in x) gs[h]=Math.max(gs[h]||0,Number(x[h])||0); });
  Object.keys(gs).sort().forEach(function(h){ if(gs[h]>base) c[h]=gs[h]; });
  if(base===ts) delete m._tc; else m._tc={_:ts,b:base,c:c};
}
/* TRATAMENTO REMOVIDO OU REORDENADO MUDA O NÚMERO DOS SEGUINTES. `_renum` guarda cada
   troca, com a hora ({em, mapa:{antigo:novo ou null}}). O lado que ainda não a tem usa
   os números antigos: recebe a mesma troca antes da comparação, e a nota que o colega
   lançou com o número antigo fica na parcela certa. */
function _renumFalta(a,b){
  a=(a&&Array.isArray(a._renum))?a._renum:[]; b=(b&&Array.isArray(b._renum))?b._renum:[];
  if(a.length<=b.length) return null;
  for(var i=0;i<b.length;i++) if(!a[i]||!b[i]||a[i].em!==b[i].em) return null;
  return a.slice(b.length);
}
function _renumAplica(s,lista){
  lista.forEach(function(r){
    _remapTratIds(s,r.mapa,r.em);
    s.tratamentos=(s.tratamentos||[]).filter(function(t){ return !(t&&r.mapa[t.id]===null); });
    s.tratamentos.forEach(function(t){ if(t&&r.mapa[t.id]) t.id=r.mapa[t.id]; });
  });
  return s;
}
/* A hora da troca (`tm`) protege contra aparelho com a versão anterior. Com os dois lados
   já no mesmo número, quem decide é a hora do lançamento. */
function _renumSemTm(s,em){
  (s.avaliacoes||[]).forEach(function(a){ Object.keys((a&&a.notasMeta)||{}).forEach(function(p){ Object.keys(a.notasMeta[p]||{}).forEach(function(v){
    var mt=a.notasMeta[p][v]; if(mt && Number(mt.tm)>=em){ delete mt.tm; if(!Object.keys(mt).length) delete a.notasMeta[p][v]; } }); }); });
  return s;
}
function _renumDevolveTm(m,de,em){
  (m.avaliacoes||[]).forEach(function(a){
    var o=(de.avaliacoes||[]).find(function(x){ return x&&a&&x.id===a.id; }); if(!o||!o.notasMeta) return;
    Object.keys(o.notasMeta).forEach(function(p){ Object.keys(o.notasMeta[p]||{}).forEach(function(v){
      var tm=Number((o.notasMeta[p][v]||{}).tm)||0; if(tm<em) return;
      if(!a.notasMeta) a.notasMeta={}; if(!a.notasMeta[p]) a.notasMeta[p]={};
      a.notasMeta[p][v]=Object.assign({},a.notasMeta[p][v],{tm:tm});
    }); });
  });
}
function _mergeStudy(ls,cs){
  var fl=_renumFalta(ls,cs), fc=fl?null:_renumFalta(cs,ls), f=fl||fc;
  if(!f || typeof _remapTratIds!=='function') return _mergeStudyIgual(ls,cs);
  var cl=function(x){ return JSON.parse(JSON.stringify(x)); }, em=Number(f[0].em)||0, a, b;
  if(fl){ a=_renumSemTm(cl(ls),em); b=_renumAplica(cl(cs),f); }
  else { a=_renumAplica(cl(ls),f); b=_renumSemTm(cl(cs),em); }
  var m=_mergeStudyIgual(a,b);
  _renumDevolveTm(m,fl?ls:cs,em);
  return m;
}
function _mergeStudyIgual(ls,cs){
  /* escalares do estudo: a edição mais NOVA vence; empate/sem carimbo: nuvem (igual nos dois aparelhos) */
  var lt=ls._ts||0, ct=cs._ts||0;
  var m=_mescla2(ls,cs,lt,ct);
  var delAp=_mergeTombs(ls._deletedAplicacoes,cs._deletedAplicacoes), delAv=_mergeTombs(ls._deletedAvaliacoes,cs._deletedAvaliacoes);
  /* Lápide vazia não vai para o documento (ver _deletedStudies em cloudMerge):
     `{}` de um lado e ausente do outro regravava estudos sem ninguém editar. */
  if(Object.keys(delAp).length) m._deletedAplicacoes=delAp; else delete m._deletedAplicacoes;
  if(Object.keys(delAv).length) m._deletedAvaliacoes=delAv; else delete m._deletedAvaliacoes;
  m.aplicacoes=_mergeById(ls.aplicacoes,cs.aplicacoes,_mergeAplicacao,delAp);
  m.avaliacoes=_mergeById(ls.avaliacoes,cs.avaliacoes,_mergeAval,delAv);
  if(Array.isArray(ls.audit)||Array.isArray(cs.audit)) m.audit=_mergeTrilha(ls.audit,cs.audit);
  /* A trilha só desfaz a finalização quando a reabertura de fato aconteceu num
     dos lados — o aparelho que reabre apaga `finalizacao`. Com os dois lados
     ainda fechados, uma "Reabertura" que apareceu só na trilha (gravada por quem
     não tem o papel) não reabre nada aqui, nem sobe com a credencial deste aparelho. */
  _tcMescla(m,ls,cs);
  if(_estadoFechamentoPelaTrilha(m.audit)==='aberto' && !(ls.finalizacao&&ls.finalizacao.em&&cs.finalizacao&&cs.finalizacao.em)){ delete m.finalizacao; delete m.estatisticaFinal; }
  if(ls.condicaoInicial||cs.condicaoInicial) m.condicaoInicial=_mergeCondInicial(ls.condicaoInicial,cs.condicaoInicial,ct>=lt);
  if(typeof ConhecimentoCore!=="undefined" && (ls.integracoes||cs.integracoes)) m.integracoes=ConhecimentoCore.merge(ls.integracoes,cs.integracoes);
  /* GQ: inspeções e achados juntam por id (vendor/gq-core.js); a edição mais nova de cada um vence. */
  if(typeof GqCore!=="undefined" && (ls.gq||cs.gq)) m.gq=GqCore.merge(ls.gq,cs.gq);
  /* Equipe e quem faz cada evento (vendor/gestao-core.js): por chave, a mais
     nova vence — duas pessoas atribuindo ao mesmo tempo não se apagam. */
  if(typeof GestaoCore!=="undefined"){
    if(ls.equipe||cs.equipe) m.equipe=GestaoCore.juntarEquipe(ls.equipe,cs.equipe);
    if(ls.atribuicoes||cs.atribuicoes) m.atribuicoes=GestaoCore.juntarAtribuicoes(ls.atribuicoes,cs.atribuicoes);
  }
  if(!(ls.tratamentos&&ls.tratamentos.length)&&(cs.tratamentos&&cs.tratamentos.length)) m.tratamentos=cs.tratamentos;
  _mergeRegistrosDoEstudo(m,ls,cs,lt>ct);
  _assinaturaQueCai(m,ls,cs);
  _obsEmConflito(m,ls,cs);
  return m;
}
/* REGISTROS DO ESTUDO QUE SÃO LISTAS (603). A mescla campo a campo levava a
   lista inteira de um lado só. No empate de carimbo vencia a da nuvem: marcar a
   segunda parcela perdida, ou recuperar uma, voltava atrás na sincronização
   seguinte, com a trilha dizendo o contrário. E dois aparelhos registrando um
   desvio cada um ficavam só com o do lado mais novo. Aqui cada registro se junta
   pela própria identidade, sem depender do carimbo do estudo. */
function _mergeLista(ven,per,chave,junta){
  if(!Array.isArray(ven)&&!Array.isArray(per)) return null;
  var out=[], pos={};
  (Array.isArray(ven)?ven:[]).forEach(function(x){ if(!x||typeof x!=='object') return; var k=chave(x); if(k in pos) return; pos[k]=out.length; out.push(x); });
  (Array.isArray(per)?per:[]).forEach(function(x){ if(!x||typeof x!=='object') return; var k=chave(x);
    if(k in pos){ if(junta) out[pos[k]]=junta(out[pos[k]],x); return; }
    pos[k]=out.length; out.push(x); });
  return out;
}
function _ordenaPor(lista,campo){
  /* A mesma ordem nos dois aparelhos; registro antigo, sem a hora, não mexe. */
  if(lista.some(function(x){ return !x[campo]; })) return lista;
  return lista.map(function(x,i){ return {x:x,i:i}; }).sort(function(a,b){ var p=String(a.x[campo]),q=String(b.x[campo]); return p<q?-1:(p>q?1:a.i-b.i); }).map(function(o){ return o.x; });
}
function _mergePerdidas(ven,per,fora){
  var lista=_mergeLista(ven,per,function(p){ return (p.em||('k:'+p.key))+'|'+(p.desde||'')+'|'+(p.motivo||''); },function(a,b){
    var novo=(Number(b._ts)||0)>(Number(a._ts)||0)?b:a, outro=novo===a?b:a;
    /* Recuperar é definitivo para aquele registro: perder de novo cria outro. */
    if(outro.desfeitaEm&&!novo.desfeitaEm) novo=Object.assign({},novo,{desfeitaEm:outro.desfeitaEm});
    if(outro.ate&&(!novo.ate||String(outro.ate)<String(novo.ate))) novo=Object.assign({},novo,{ate:outro.ate});
    return novo;
  });
  if(!lista) return null;
  if(fora&&fora.length) lista=lista.filter(function(p){ return !(p.em&&fora.indexOf(p.em)>=0); });
  return _ordenaPor(lista,'em');
}
function _mergeRegistrosDoEstudo(m,ls,cs,localVence){
  var ven=localVence?ls:cs, per=localVence?cs:ls;
  var fora=(Array.isArray(ls._perdidasFora)?ls._perdidasFora:[]).concat(Array.isArray(cs._perdidasFora)?cs._perdidasFora:[]);
  fora=fora.filter(function(x,i){ return x&&fora.indexOf(x)===i; }).sort();
  if(fora.length) m._perdidasFora=fora;
  var pp=_mergePerdidas(ven.parcelasPerdidas,per.parcelasPerdidas,fora); if(pp) m.parcelasPerdidas=pp;
  var dv=_mergeLista(ven.desvios,per.desvios,function(d){ return (d.id||'')+'|'+(d.registradoEm||'')+'|'+(d.descricao||''); });
  if(dv) m.desvios=_ordenaPor(dv,'registradoEm');
  var fa=_mergeLista(ven.finalizacoesAnteriores,per.finalizacoesAnteriores,function(x){ return x.reabertoEm||_aplChave(x); });
  if(fa) m.finalizacoesAnteriores=_ordenaPor(fa,'reabertoEm');
  /* Lembrete dispensado e arranjo da bancada têm hora própria: subir o carimbo
     do estudo por causa deles faria um aparelho atrasado vencer o protocolo. */
  var lt=Number(ls.dispensadosTs)||0, ct=Number(cs.dispensadosTs)||0;
  if(lt!==ct){ m.dispensados=((lt>ct?ls:cs).dispensados)||[]; m.dispensadosTs=Math.max(lt,ct); }
  var bl=Number(ls.bancada&&ls.bancada.ts)||0, bc=Number(cs.bancada&&cs.bancada.ts)||0;
  if(bl!==bc) m.bancada=bl>bc?ls.bancada:cs.bancada;
}
/* Condição inicial: medida de campo digitada pote a pote, às vezes em dois
   aparelhos ao mesmo tempo. Junta CÉLULA a célula — vence a medida mais nova
   de cada uma —, nunca o objeto inteiro de um lado por cima do outro. */
function _mergeCondInicial(a,b,bVence){
  a=a||{}; b=b||{};
  var top=bVence?b:a, base=bVence?a:b;
  var out={variaveis:(top.variaveis&&top.variaveis.length)?top.variaveis:(base.variaveis||[]), valores:{}, meta:{}};
  [base,top].forEach(function(src){
    Object.keys(src.valores||{}).forEach(function(k){
      Object.keys(src.valores[k]||{}).forEach(function(v){
        var em=((src.meta||{})[k]||{})[v]; em=em&&em.em?Date.parse(em.em)||0:0;
        var atual=((out.meta[k]||{})[v]||{}).em; atual=atual?Date.parse(atual)||0:-1;
        if(em>=atual){
          (out.valores[k]=out.valores[k]||{})[v]=src.valores[k][v];
          var mm=((src.meta||{})[k]||{})[v]; if(mm){ (out.meta[k]=out.meta[k]||{})[v]=mm; }
        }
      });
    });
  });
  return out;
}
function _mergeNota(la,ca){
  /* a edição mais NOVA vence (permite REABRIR nota resolvida); empate: nuvem; sem carimbo: resolvida vence */
  var lt=la._ts||0, ct=ca._ts||0;
  var m=_mescla2(la,ca,lt,ct);
  if(!lt&&!ct) m.resolvido = la.resolvido || ca.resolvido;
  /* A foto do lado que não venceu só entra no EMPATE (a migração para o
     aparelho grava fotoLocal sem carimbo novo). Com um lado mais novo, vale
     ele: antes, tirar a foto da nota não pegava e a nota dizia "a foto está
     em outro aparelho" de uma imagem já apagada. */
  if(lt===ct){
    if(!m.foto) m.foto = la.foto || ca.foto;
    if(!m.fotoLocal) m.fotoLocal = la.fotoLocal || ca.fotoLocal;
  }else{
    var nova=(lt>ct)?la:ca;
    if(!nova.foto) delete m.foto;
    if(!nova.fotoLocal) delete m.fotoLocal;
  }
  return m;
}
/* Há no estado local algum estudo, avaliação, aplicação, nota de campo ou
   quadra com estudos que a nuvem não tem e não excluiu (sem lápide)? */
function _avPrevistaVazia(a){
  if(!a||!a.auto) return false;
  /* A sincronização também pode rodar antes do módulo de campo carregar. */
  var core=typeof window!=='undefined' && window.CampoInteligenteCore;
  if(core && typeof core._vazia==='function') return core._vazia(a);
  if((a.variaveis&&a.variaveis.length)||a.obs||a.tipo||a.bbch||
     a.carimbo||a.assinatura||a.duplaLeitura) return false;
  return ![a.notas,a.bruto,a.notasMeta,a.avaliadores,a.varcfg,a.tipos].some(function(m){
    return m && Object.keys(m).length>0;
  });
}
function _temSoNesteAparelho(local,cloud){
  if(!local||!cloud) return false;
  var ld=local.data||{}, cd=cloud.data||{}, dq=cloud._deletedQuadras||{};
  function ids(arr){ var o={}; (arr||[]).forEach(function(x){ if(x&&x.id!=null) o[x.id]=x; }); return o; }
  for(var qid in ld){
    if(qid==='__config'||!Object.prototype.hasOwnProperty.call(ld,qid)) continue;
    var lq=ld[qid]||{}, cq=cd[qid], le=lq.estudos||[];
    if(!le.length) continue;
    if(!cq){ if(!dq[qid]) return true; continue; }
    var ds=cq._deletedStudies||{}, ce=ids(cq.estudos);
    for(var i=0;i<le.length;i++){
      var s=le[i]; if(!s||s.id==null||ds[s.id]) continue;
      var c=ce[s.id]; if(!c) return true;
      var dav=c._deletedAvaliacoes||{}, dap=c._deletedAplicacoes||{}, cav=ids(c.avaliacoes), cap=ids(c.aplicacoes);
      var la=s.avaliacoes||[], lp=s.aplicacoes||[], j;
      /* Avaliação prevista vazia (gerada pela agenda) não conta: a agenda a
         tira sem lápide quando o cronograma muda. */
      for(j=0;j<la.length;j++){ var a=la[j]; if(a&&a.id!=null&&!cav[a.id]&&!dav[a.id]&&!_avPrevistaVazia(a)) return true; }
      for(j=0;j<lp.length;j++){ if(lp[j]&&lp[j].id!=null&&!cap[lp[j].id]&&!dap[lp[j].id]) return true; }
    }
  }
  var dn=cloud._deletedNotas||{}, cn=ids(cloud.notas_campo), ln=local.notas_campo||[];
  for(var k=0;k<ln.length;k++){ if(ln[k]&&ln[k].id!=null&&!cn[ln[k].id]&&!dn[ln[k].id]) return true; }
  return false;
}
function _restoreGeneration(st){
  return Number(st&&st.data&&st.data.__config&&st.data.__config.restoreGeneration)||0;
}
function cloudMerge(local,cloud){
  if(!cloud) return local; if(!local) return cloud;
  var lr=_restoreGeneration(local), cr=_restoreGeneration(cloud);
  /* Restaurar foi uma substituição explícita. Uma cópia anterior à restauração
     não pode reintroduzir nem apagar registros quando o aparelho reconectar. */
  if(lr!==cr){
    var _ven=JSON.parse(JSON.stringify(lr>cr?local:cloud));
    /* A trilha não volta no tempo: a linha que um colega gravou enquanto a cópia
       era restaurada continua. */
    if(lr>cr){ var _tn={};
      _tcCada(cloud.data,function(s){ if(s&&s.id&&Array.isArray(s.audit)) _tn[s.id]=s.audit; });
      _tcCada(_ven.data,function(s){ if(s&&_tn[s.id]) s.audit=_mergeTrilha(s.audit,_tn[s.id]); }); }
    return _ven;
  }
  var out={};
  var delQ=_mergeTombs(local._deletedQuadras,cloud._deletedQuadras)||{};
  var delL=_mergeTombs(local._deletedLocais,cloud._deletedLocais)||{};
  var delN=_mergeTombs(local._deletedNotas,cloud._deletedNotas)||{};
  var delI=_mergeTombs(local._deletedItens,cloud._deletedItens)||{};
  /* `__config` mora em data, mas não é quadra. Uma lápide com esse nome
     apagava a configuração inteira na mescla (usuários autorizados, nomes) e a
     gravação seguinte subia a configuração vazia. Nunca vale. */
  if(delQ.__config) delete delQ.__config;
  if(delQ.__isms) delete delQ.__isms;
  out._deletedQuadras=delQ; out._deletedLocais=delL; out._deletedNotas=delN; out._deletedItens=delI;
  function strip(obj,tomb){ var o={},k; for(k in (obj||{})){ if(!tomb[k]) o[k]=obj[k]; } return o; }
  var _mq=_mergeQGEO(local.qgeo,cloud.qgeo,local.qgeots,cloud.qgeots,delQ); out.qgeo=_mq.geo; out.qgeots=_mq.ts; /* mapa: vale o mais recente por quadra */
  function qViva(id){ return !delQ[id] || ((_mq.ts[id]||0) > delQ[id]); } /* recriada DEPOIS da exclusão: viva (lápide não engole) */
  function stripQ(obj){ var o={},k; for(k in (obj||{})){ if(qViva(k)) o[k]=obj[k]; } return o; }
  /* nomes/locais das quadras e cadastro de locais: a edição mais NOVA vence por id (empate/sem carimbo => nuvem) */
  var _mn=_mergeMapTS(local.qnome,cloud.qnome,local.qnomets,cloud.qnomets);
  var _ml=_mergeMapTS(local.qlocal,cloud.qlocal,local.qlocalts,cloud.qlocalts);
  var _mlo=_mergeMapTS(local.locais,cloud.locais,local.locaists,cloud.locaists);
  out.qnome=stripQ(_mn.map); out.qnomets=stripQ(_mn.ts);
  out.qlocal=stripQ(_ml.map); out.qlocalts=stripQ(_ml.ts);
  out.locais=strip(_mlo.map,delL); out.locaists=strip(_mlo.ts,delL);
  /* O item e uma entidade global, como Local. A edicao mais recente vence por ID;
     uma lapide so apaga a versao anterior a ela, permitindo recriar conscientemente
     o mesmo ID depois. Sem este trecho o catalogo existia em cloudState(), mas
     desaparecia no primeiro merge entre dois aparelhos. */
  var _mi=_mergeMapTS(local.itens,cloud.itens,local.itensts,cloud.itensts);
  out.itens={}; out.itensts={};
  var _liI=local.itens||{}, _clI=cloud.itens||{};
  Object.keys(_mi.map||{}).forEach(function(id){
    if(delI[id] && ((_mi.ts[id]||0)<=delI[id])) return;
    var _ven=_mi.map[id], _per=(_ven===_liI[id])?_clI[id]:_liI[id];
    out.itens[id]=(_per&&_per!==_ven)?_mergeItemLotes(_ven,_per):_ven;
    if(_mi.ts[id]) out.itensts[id]=_mi.ts[id];
  });
  /* Fichas de equipamento: por id, e os registros de duas cópias da mesma
     ficha se UNEM (vendor/equipamentos-core.js) — nenhum aparelho offline
     apaga a calibração que o outro registrou. */
  if(local.equipamentos||cloud.equipamentos||local._deletedEquipamentos||cloud._deletedEquipamentos){
    var delE=_mergeTombs(local._deletedEquipamentos,cloud._deletedEquipamentos)||{};
    out._deletedEquipamentos=delE;
    var EC=(typeof window!=='undefined'&&window.EquipamentosCore)||null;
    if(EC){ var _me=EC.juntarMapa(local.equipamentos,cloud.equipamentos,local.equipamentosts,cloud.equipamentosts,delE); out.equipamentos=_me.map; out.equipamentosts=_me.ts; }
    else{ out.equipamentos=cloud.equipamentos||local.equipamentos||{}; out.equipamentosts=cloud.equipamentosts||local.equipamentosts||{}; }
  }
  /* Tarefas avulsas: por id, a edição mais nova vence e o histórico das duas
     cópias se une (vendor/gestao-core.js). Sem lápide: tarefa não se apaga. */
  if(local.tarefas||cloud.tarefas){
    var GC=(typeof window!=='undefined'&&window.GestaoCore)||null;
    if(GC){ var _mt=GC.juntarTarefas(local.tarefas,cloud.tarefas,local.tarefasts,cloud.tarefasts); out.tarefas=_mt.map; out.tarefasts=_mt.ts; }
    else{ var _mtt=_mergeMapTS(local.tarefas,cloud.tarefas,local.tarefasts,cloud.tarefasts); out.tarefas=_mtt.map; out.tarefasts=_mtt.ts; }
  }
  var delRZ=_mergeTombs(local._deletedRandomizacoes,cloud._deletedRandomizacoes);
  out._deletedRandomizacoes=delRZ;
  out.randomizacoes=_mergeRZLib(local.randomizacoes,cloud.randomizacoes,delRZ);
  var _lgt=local.georefts||0,_cgt=cloud.georefts||0; out.georef=(_lgt>_cgt)?(local.georef||cloud.georef):(cloud.georef||local.georef); out.georefts=Math.max(_lgt,_cgt); /* georef: mais recente vence (empate => nuvem) */
  out.notas_campo = _mergeById(local.notas_campo, cloud.notas_campo, _mergeNota, delN);
  out.data={};
  var ids={},k; for(k in (cloud.data||{}))ids[k]=1; for(k in (local.data||{}))ids[k]=1;
  Object.keys(ids).forEach(function(qid){
    if(!qViva(qid)) return; /* quadra excluída: não ressuscita pelo merge (recriada depois, sobrevive) */
    var lq=(local.data||{})[qid], cq=(cloud.data||{})[qid];
    if(!lq){ out.data[qid]=cq; return; } if(!cq){ out.data[qid]=lq; return; }
    if(qid === '__config'){
      /* Quem vence nos campos escalares é a sessão do administrador, pela conta
         logada. Antes valia também o adminEmail da nuvem (que qualquer membro
         grava) e o painel destravado por senha. */
      var ehAdmin = typeof window.isAdmin === 'function' && window.isAdmin() === true;
      var cfg = ehAdmin ? _mergeCampos(lq, cq) : _mergeCampos(cq, lq);
      if(lq.nomesPorEmail || cq.nomesPorEmail){
        var nomes=_mergeMapTS(lq.nomesPorEmail,cq.nomesPorEmail,lq.nomesPorEmailTS,cq.nomesPorEmailTS);
        /* O banco só deixa cada pessoa mudar o PRÓPRIO nome (firestore.rules,
           nomesSoDaSessao). Fora do administrador, o nome dos outros é sempre o
           da nuvem; senão uma cópia velha neste aparelho virava uma mudança no
           nome de outra pessoa e o banco recusava a gravação inteira. */
        if(!ehAdmin){
          var _eu=String((typeof window!=='undefined'&&window._authUser&&window._authUser.email)||'').toLowerCase().trim();
          var cn=cq.nomesPorEmail||{}, ct=cq.nomesPorEmailTS||{};
          Object.keys(nomes.map).forEach(function(k){ if(k!==_eu && !(k in cn)) delete nomes.map[k]; });
          Object.keys(nomes.ts).forEach(function(k){ if(k!==_eu && !(k in ct)) delete nomes.ts[k]; });
          Object.keys(cn).forEach(function(k){ if(k!==_eu) nomes.map[k]=cn[k]; });
          Object.keys(ct).forEach(function(k){ if(k!==_eu) nomes.ts[k]=ct[k]; });
        }
        cfg.nomesPorEmail=nomes.map;
        if(Object.keys(nomes.ts).length)cfg.nomesPorEmailTS=nomes.ts;
      }
      if(lq.perfisEquip || cq.perfisEquip) cfg.perfisEquip=_mergePerfisEquip(lq.perfisEquip,cq.perfisEquip);
      /* Nome antigo, de antes do nome por e-mail: limpo num aparelho do
         administrador, fica limpo; dois diferentes, vale o da nuvem. */
      if(ehAdmin && cq.meuNome!=null) cfg.meuNome=(lq.meuNome===''||cq.meuNome==='')?'':cq.meuNome;
      cfg.delUsers = _mergeDelUsers(lq.delUsers, cq.delUsers);
      cfg.allowedUsers = _mergeAllowedUsers(lq.allowedUsers, cq.allowedUsers, cfg.delUsers); /* UNIÃO: nunca perde autorizado, mesmo abrindo aparelho/domínio zerado */
      out.data[qid] = cfg;
      return;
    }
    /* campos da quadra (cultura/cultivar/plantio/área): a edição mais NOVA vence.
       Sem carimbo (legado), NUVEM vence — aparelho parado não atropela o que os outros mudaram. */
    var lts2=lq._ts||0, cts2=cq._ts||0, base=(lts2>cts2)?cq:lq, top=(lts2>cts2)?lq:cq;
    var m={},kk; for(kk in base)m[kk]=base[kk]; for(kk in top)m[kk]=top[kk];
    if(lts2||cts2) m._ts=Math.max(lts2,cts2);
    /* Lápide vazia não vai para o documento. Um lado com `{}` e o outro sem
       o campo faziam a mescla e o envio discordarem para sempre (20/12: 8
       quadras regravadas sem ninguém editar, "data._deletedStudies: objeto{0}
       → ausente"). Sem exclusão nenhuma, o campo simplesmente não existe. */
    var delS=_mergeTombs(lq._deletedStudies,cq._deletedStudies);
    if(Object.keys(delS).length) m._deletedStudies=delS; else delete m._deletedStudies;
    m.estudos=_mergeById(lq.estudos,cq.estudos,_mergeStudy,delS);
    /* Acompanhamento da cultura: todos da equipe registram, às vezes sem sinal.
       "A edição mais nova vence" (acima) levaria o objeto inteiro de um aparelho
       e apagaria as visitas do outro; aqui os registros se UNEM por id. */
    if((lq.acomp||cq.acomp) && _acompCore()) m.acomp=_acompCore().juntar(lq.acomp,cq.acomp);
    if(lq.solo||cq.solo){
      var ls=lq.solo&&typeof lq.solo==='object'?lq.solo:null;
      var cs=cq.solo&&typeof cq.solo==='object'?cq.solo:null;
      if(ls&&cs){
        var sBase=(lts2>cts2)?cs:ls, sTop=(lts2>cts2)?ls:cs, sm={};
        Object.keys(sBase).forEach(function(k){ sm[k]=sBase[k]; });
        Object.keys(sTop).forEach(function(k){ sm[k]=sTop[k]; });
        if(Array.isArray(sBase.analises)&&Array.isArray(sTop.analises)){
          var porId={}, ordem=[];
          var tsAn=function(a){ return Math.max(Number(a&&a.revisadoEm)||0, Number(a&&a.ts)||0); };
          sBase.analises.forEach(function(a){
            if(!a||typeof a!=='object') return;
            var k=a.id!=null?String(a.id):JSON.stringify(a);
            if(!Object.prototype.hasOwnProperty.call(porId,k)) ordem.push(k);
            porId[k]=a;
          });
          sTop.analises.forEach(function(a){
            if(!a||typeof a!=='object') return;
            var k=a.id!=null?String(a.id):JSON.stringify(a);
            if(!Object.prototype.hasOwnProperty.call(porId,k)){ ordem.push(k); porId[k]=a; }
            else if(tsAn(a)>=tsAn(porId[k])) porId[k]=a;
          });
          sm.analises=ordem.map(function(k){ return porId[k]; });
        }
        m.solo=sm;
      } else {
        m.solo=ls||cs;
      }
    }
    out.data[qid]=m;
  });
  return out;
}
