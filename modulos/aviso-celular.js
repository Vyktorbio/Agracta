/* AGRACTA — AVISO NO CELULAR DO QUE VENCE NO DIA
 *
 * Pedido de uso: "notificação no celular das avaliações e aplicações que vencem
 * no dia, para ninguém esquecer".
 *
 * Como funciona
 *  - O técnico liga no painel Hoje ("Avisar no celular"). O navegador pede a
 *    permissão de notificação nesse toque; sem o toque, nenhum navegador deixa.
 *  - A cada vez que o selo do Hoje se atualiza (abrir o app, gravar, e de minuto
 *    em minuto com o app aberto), a lista do que falta nos próximos 7 dias vira
 *    o TEXTO pronto do aviso de cada dia, numa caixa do CacheStorage que o
 *    service worker também lê (vendor/aviso-dia-core.js monta; sw.js mostra).
 *  - O aviso do dia sai uma vez só, a partir das 6 h: pela página, quando ela
 *    está aberta ou parada em segundo plano; pelo service worker, quando o
 *    navegador acorda o app fechado (sincronização periódica: Chrome no Android
 *    com o Agracta instalado). No iPhone, o aviso só existe com o Agracta na
 *    tela de início (iOS 16.4 ou mais novo) e sai quando o app abre: a Apple não
 *    acorda app da web fechado sem um servidor de envio.
 *  - Tocar no aviso abre o Agracta no painel Hoje.
 *
 * Não grava nada no estudo nem na nuvem: a escolha fica no aparelho
 * (localStorage 'agracta-aviso-celular') e o texto na caixa 'agracta-aviso'.
 *
 * Script clássico, carregado depois do hoje-busca.js e antes do app.js. Ao
 * carregar, só define funções e os ouvintes do aviso tocado; não lê os estudos.
 */

/* ============ AVISO NO CELULAR ============ */
var _AVISO_CHAVE_LIGADO='agracta-aviso-celular', _AVISO_CHAVE_ULTIMO='agracta-aviso-ultimo';
var _avisoTimer=null;

function _avisoCore(){ return window.AvisoDiaCore||null; }
function _avisoLs(k,v){
  try{ if(v===undefined) return localStorage.getItem(k); if(v===null) localStorage.removeItem(k); else localStorage.setItem(k,v); }catch(e){}
  return null;
}
/* O que este aparelho consegue: 'ok', 'sem-suporte' (sem notificação: iPhone fora
   da tela de início, navegador antigo) ou 'bloqueado' (a pessoa negou antes). */
function avisoCelularSituacao(){
  if(typeof Notification==='undefined' || !('serviceWorker' in navigator)) return 'sem-suporte';
  if(Notification.permission==='denied') return 'bloqueado';
  return 'ok';
}
function avisoCelularLigado(){
  return _avisoLs(_AVISO_CHAVE_LIGADO)==='1' && avisoCelularSituacao()==='ok' &&
         typeof Notification!=='undefined' && Notification.permission==='granted';
}

/* O que falta nos próximos dias, como o painel Hoje conta: estudos ativos, sem
   lembrete dispensado, com o atrasado junto, e a visita de BBCH das quadras. */
function _avisoItens(){
  var C=_avisoCore(); if(!C) return [];
  var hoje=todayISO(), out=[];
  try{
    collectTodayEvents(C.DIAS-1).forEach(function(e){
      var iso=fDIso(e.ev.date); if(!iso) return;
      out.push({iso:iso, tipo:(e.ev.type==='apl'?'apl':'av'), quadra:quadraNome(e.qid)});
    });
  }catch(e){}
  try{
    if(typeof _acompVisitasAte==='function') _acompVisitasAte(C.DIAS-1).forEach(function(v){
      out.push({iso:C.somaDias(hoje,v.diff), tipo:'bbch', quadra:quadraNome(v.qid)});
    });
  }catch(e){}
  return out;
}

function _avisoChaveUrl(){
  var C=_avisoCore();
  try{ return new URL(C.CHAVE, document.baseURI).href; }catch(e){ return C.CHAVE; }
}
function _avisoLerCaixa(){
  var C=_avisoCore();
  if(!C || typeof caches==='undefined') return Promise.resolve(null);
  return caches.open(C.CAIXA).then(function(c){
    return c.match(_avisoChaveUrl()).then(function(r){ return r?r.json():null; });
  }).catch(function(){ return null; });
}
function _avisoGravarCaixa(est){
  var C=_avisoCore();
  if(!C || typeof caches==='undefined') return Promise.resolve(false);
  return caches.open(C.CAIXA).then(function(c){
    return c.put(_avisoChaveUrl(), new Response(JSON.stringify(est),{headers:{'Content-Type':'application/json'}}));
  }).then(function(){ return true; }, function(){ return false; });
}
function _avisoRegistro(){
  try{
    if(!('serviceWorker' in navigator) || !navigator.serviceWorker.getRegistration) return Promise.resolve(null);
    return navigator.serviceWorker.getRegistration().catch(function(){ return null; });
  }catch(e){ return Promise.resolve(null); }
}

/* Monta o texto dos próximos dias, guarda na caixa e, se for a hora, avisa.
   Devolve a promessa do aviso mostrado (ou null). */
function avisoCelularAtualizar(){
  var C=_avisoCore(); if(!C) return Promise.resolve(null);
  var ligado=avisoCelularLigado();
  /* Desligado e nunca ligado: não cria caixa nenhuma. */
  if(!ligado && _avisoLs(_AVISO_CHAVE_LIGADO)==null) return Promise.resolve(null);
  return _avisoLerCaixa().then(function(antes){
    var ultimo=C.ultimoDe(antes&&antes.ultimoAviso, _avisoLs(_AVISO_CHAVE_ULTIMO));
    var est=C.montarEstado(_avisoItens(), todayISO(), ligado, ultimo, AGRACTA_TIME_ZONE);
    var a=C.deveAvisar(est, new Date());
    if(a) est.ultimoAviso=a.iso;
    return _avisoGravarCaixa(est).then(function(){
      if(!a) return null;
      _avisoLs(_AVISO_CHAVE_ULTIMO, a.iso);
      return _avisoMostrar(a);
    });
  }).catch(function(){ return null; });
}
/* Chamado de dentro do updateTodayBadge, que roda a cada gravação e de minuto em
   minuto: espera a rajada passar. */
function avisoCelularAgendar(){
  if(_avisoTimer) clearTimeout(_avisoTimer);
  _avisoTimer=setTimeout(function(){ _avisoTimer=null; avisoCelularAtualizar(); }, 2500);
}
function _avisoMostrar(a){
  var opc={body:a.corpo, tag:a.tag, renotify:false, icon:'./icon-192.png?v=3', badge:'./icon-192.png?v=3', data:{url:'./?hoje=1'}};
  return _avisoRegistro().then(function(reg){
    if(reg && reg.showNotification) return reg.showNotification(a.titulo,opc).then(function(){ return a; });
    try{ var n=new Notification(a.titulo,opc); n.onclick=function(){ try{ window.focus(); openToday(); }catch(e){} n.close(); }; return a; }catch(e){ return null; }
  }).catch(function(){ return null; });
}

/* Com o app fechado: pede ao navegador para acordar o worker uma vez por dia. Só
   existe no Chrome/Android com o app instalado; nos outros, o aviso sai quando o
   app abre. Devolve true se ficou combinado. */
function _avisoSyncPeriodico(ligar){
  var C=_avisoCore();
  return _avisoRegistro().then(function(reg){
    if(!reg || !reg.periodicSync) return false;
    if(!ligar) return reg.periodicSync.unregister(C.ETIQUETA_SYNC).then(function(){ return false; }, function(){ return false; });
    return reg.periodicSync.register(C.ETIQUETA_SYNC,{minInterval:12*3600e3}).then(function(){ return true; }, function(){ return false; });
  }).catch(function(){ return false; });
}

function _avisoToast(t){ try{ if(typeof _stxToast==='function') _stxToast(t,7000); }catch(e){} }
function _avisoRedesenhar(){ try{ var o=document.getElementById('todayOvl'); if(o && o.classList.contains('open') && !o.classList.contains('ag-quadro')) renderToday(); }catch(e){} }

/* O botão do painel Hoje. */
function avisoCelularAlternar(){
  var sit=avisoCelularSituacao();
  if(avisoCelularLigado()){
    _avisoLs(_AVISO_CHAVE_LIGADO,'0');
    _avisoSyncPeriodico(false);
    avisoCelularAtualizar();
    _avisoToast('Aviso no celular desligado neste aparelho.');
    _avisoRedesenhar();
    return Promise.resolve(false);
  }
  if(sit==='sem-suporte'){
    var ios=document.documentElement.classList.contains('ios');
    _avisoToast(ios?'No iPhone, o aviso só funciona com o Agracta na tela de início (Compartilhar, Adicionar à Tela de Início), no iOS 16.4 ou mais novo.':'Este navegador não mostra notificações.');
    return Promise.resolve(false);
  }
  if(sit==='bloqueado'){
    _avisoToast('As notificações do Agracta estão bloqueadas neste aparelho. Libere nas configurações do site no navegador e toque de novo.');
    return Promise.resolve(false);
  }
  var pedido;
  try{ pedido=Notification.requestPermission(); }catch(e){ pedido=null; }
  return Promise.resolve(pedido).then(function(p){
    p=p||Notification.permission;
    if(p!=='granted'){
      _avisoToast('Sem a permissão de notificação, o aviso não pode sair.');
      _avisoRedesenhar();
      return false;
    }
    _avisoLs(_AVISO_CHAVE_LIGADO,'1');
    return _avisoSyncPeriodico(true).then(function(fechado){
      _avisoLs('agracta-aviso-fechado', fechado?'1':'0');
      _avisoToast(fechado?'Aviso ligado. Todo dia, a partir das 6 h, o celular avisa o que vence, mesmo com o app fechado.':
                          'Aviso ligado. Todo dia, a partir das 6 h, o celular avisa o que vence quando o Agracta estiver aberto ou em segundo plano.');
      return avisoCelularAtualizar().then(function(){ _avisoRedesenhar(); return true; });
    });
  });
}
function avisoCelularBotaoHtml(){
  var sit=avisoCelularSituacao(), on=avisoCelularLigado();
  var sub=on?(_avisoLs('agracta-aviso-fechado')==='1'?'ligado, avisa a partir das 6 h, mesmo com o app fechado':'ligado, avisa a partir das 6 h com o app aberto ou em segundo plano')
            :(sit==='bloqueado'?'bloqueado nas configurações do navegador':(sit==='sem-suporte'?'indisponível neste navegador':'desligado'));
  return '<button type="button" class="ag-acao ag-acao-alt hj-aviso'+(on?' on':'')+'" aria-pressed="'+on+'" onclick="avisoCelularAlternar()">'+
         (on?'Desligar aviso no celular':'Avisar no celular o que vence no dia')+
         '<small style="display:block;font-weight:400;opacity:.75">'+esc(sub)+'</small></button>';
}

/* Tocar no aviso: com o app aberto, o worker manda abrir o Hoje; com o app
   fechado, ele abre com ?hoje=1. */
function _avisoAbrirHojeQuandoPronto(tentativas){
  tentativas=tentativas||0;
  var pronto=typeof openToday==='function' && document.getElementById('todayOvl') &&
             !document.documentElement.classList.contains('pre-auth');
  if(pronto){ try{ openToday(); }catch(e){} return; }
  if(tentativas<120) setTimeout(function(){ _avisoAbrirHojeQuandoPronto(tentativas+1); }, 500);
}
(function(){
  try{
    if('serviceWorker' in navigator && navigator.serviceWorker.addEventListener){
      navigator.serviceWorker.addEventListener('message', function(e){
        if(e.data && e.data.type==='AGR_ABRIR_HOJE') _avisoAbrirHojeQuandoPronto();
      });
    }
  }catch(e){}
  try{
    if(/[?&]hoje=1(&|$)/.test(location.search||'')){
      try{ history.replaceState(null,'',location.pathname+location.hash); }catch(e){}
      _avisoAbrirHojeQuandoPronto();
    }
  }catch(e){}
})();
