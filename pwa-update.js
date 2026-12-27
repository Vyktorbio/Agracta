(function(w,d,n){
  'use strict';
  if(!n.serviceWorker) return;
  var swUrl='sw.js?v=644', reg=null, waiting=null, reloadAfterActivate=false, hadController=!!n.serviceWorker.controller, panel=null;
  function closePanel(){ if(panel&&panel.parentNode) panel.parentNode.removeChild(panel); panel=null; }
  /* EM QUE CAMADA O AVISO FICA (rodada 20/12, A2/A20). Por cima de tudo, ele
     cobria o botão Fechar do Menu, do Clima e de outros painéis, e o clique
     não chegava neles. O aviso que aparece SOZINHO ao abrir fica logo abaixo
     dos painéis (que começam em 999): na tela do mapa ele aparece, e um painel
     aberto o cobre em vez de ser coberto. O que a pessoa pediu (Procurar
     atualização, Atualizar agora) continua por cima, porque ela está olhando
     para ele. */
  var CAMADA_SOZINHO=998, CAMADA_PEDIDO=2147483647;
  function show(message, actions, pedido){
    if(!panel){
      panel=d.createElement('div'); panel.id='agracta-update-notice';
      panel.style.cssText='position:fixed;top:calc(8px + env(safe-area-inset-top,0px));left:12px;right:12px;max-width:560px;margin:0 auto;box-sizing:border-box;z-index:2147483647;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 14px;border:1px solid rgba(255,255,255,.2);border-radius:12px;background:#142f52;color:#fff;box-shadow:0 8px 28px rgba(0,0,0,.28);font:600 14px/1.4 system-ui,-apple-system,sans-serif';
      panel.setAttribute('role','status'); panel.setAttribute('aria-live','polite');
      (d.body||d.documentElement).appendChild(panel);
    }
    panel.style.zIndex=String(pedido?CAMADA_PEDIDO:CAMADA_SOZINHO);
    /* Sozinho, o aviso ficava em cima de Buscar e do seletor de local. Embaixo,
       acima da barra e da legenda, nada fica coberto. */
    panel.style.top=pedido?'calc(8px + env(safe-area-inset-top,0px))':'auto';
    panel.style.bottom=pedido?'auto':'calc(112px + env(safe-area-inset-bottom,0px))';
    while(panel.firstChild) panel.removeChild(panel.firstChild);
    var text=d.createElement('span'); text.textContent=message; text.style.cssText='flex:1 1 240px';
    panel.appendChild(text);
    (actions||[]).forEach(function(a){
      var b=d.createElement('button'); b.type='button'; b.textContent=a.label;
      b.style.cssText='min-height:40px;padding:8px 13px;border:1px solid rgba(255,255,255,.45);border-radius:9px;background:'+(a.primary?'#fff':'transparent')+';color:'+(a.primary?'#142f52':'#fff')+';font:700 13px system-ui,-apple-system,sans-serif;cursor:pointer';
      b.addEventListener('click',a.run); panel.appendChild(b);
    });
  }
  /* Falha de uma verificação que a pessoa não pediu (a de fundo, ao abrir)
     não vira aviso: a versão atual continua valendo e a próxima abertura tenta
     de novo. Ela aparecia ao abrir um aparelho já na versão nova e cobria o
     Fechar do Clima (rodada 20/12, A20). Quando a pessoa pediu, ela é avisada. */
  function failed(pedido){
    if(!pedido){ try{ w.console&&console.warn('[Agracta] verificação de atualização em segundo plano não terminou; a versão atual continua valendo.'); }catch(e){} return; }
    show('Não foi possível concluir a atualização. A versão atual continua disponível; tente novamente quando houver conexão.',[
      {label:'Tentar novamente',primary:true,run:checkNow},
      {label:'Fechar',run:closePanel}
    ],true);
  }
  /* "NOVA VERSÃO PRONTA" SÓ QUANDO HÁ VERSÃO NOVA PARA ESTA PÁGINA (rodada
     20/12, A1). A página vem da rede primeiro: num aparelho que estava na
     versão anterior, ela já abre com o código novo enquanto o worker antigo
     ainda manda, e o worker novo fica esperando. O aviso dizia "nova versão
     pronta" para quem já estava nela. Agora o worker em espera diz a versão
     dele; se for a mesma desta página, ele assume em silêncio, sem recarregar
     (a página já roda esse código). Worker que não responde (versão antiga do
     sw.js) cai no aviso de sempre. */
  function versaoPagina(){
    var v=(w.AgractaRuntime&&w.AgractaRuntime.version)||(String(swUrl).split('v=')[1]||'');
    return v?'agracta-app-v'+v:'';
  }
  function versaoDoWorker(worker,cb){
    var feito=false, fim=function(v){ if(feito) return; feito=true; cb(v||null); };
    try{
      var canal=new MessageChannel();
      canal.port1.onmessage=function(ev){ fim(ev&&ev.data&&ev.data.cache); };
      worker.postMessage({type:'AGR_VERSAO'},[canal.port2]);
      setTimeout(function(){ fim(null); },1500);
    }catch(e){ fim(null); }
  }
  function ready(r,pedido){
    var candidate=r&&r.waiting;
    if(!candidate) return;
    waiting=candidate;
    versaoDoWorker(candidate,function(v){
      if(reloadAfterActivate) return;
      var atual=(reg&&reg.waiting)||waiting;
      if(atual!==candidate) return;
      if(v&&v===versaoPagina()){
        try{ candidate.postMessage({type:'AGR_ACTIVATE_UPDATE'}); }catch(e){}
        if(pedido){
          var vis=(w.AgractaRuntime&&w.AgractaRuntime.displayVersion)||'';
          show('Você já está na versão mais nova'+(vis?' ('+vis+')':'')+'.',[{label:'Fechar',run:closePanel}],true);
        }else if(panel) closePanel();
        return;
      }
      show('Nova versão pronta. Salve o que estiver em edição e atualize quando for seguro.',[
        {label:'Atualizar agora',primary:true,run:applyWaiting},
        {label:'Depois',run:closePanel}
      ],pedido);
    });
  }
  /* O "ativar" vai para o worker que está em espera AGORA, não para o que
     estava quando o aviso apareceu: se outro terminou de baixar nesse
     meio-tempo, o antigo foi descartado e a mensagem se perdia, deixando o
     aviso "Aplicando atualização…" parado para sempre. Recarrega quando o
     worker fica ativo (além do controllerchange) e, passado o prazo sem
     resposta, devolve os botões em vez de ficar esperando. */
  /* 25 s, acima do PRAZO_FUNDO_MS do sw.js (20 s): o worker antigo pode ficar
     até lá terminando de atualizar o cache, e só então a versão nova assume.
     Com 10 s, o aviso desistia antes (teste no ar da 5.4.3, 19/12): a versão
     nova assumia alguns segundos depois, mas a página já tinha mandado fechar
     todas as abas e não recarregava mais. */
  var PRAZO_ATIVAR_MS=25000, prazoAtivar=null;
  function reloadOnce(){
    if(!reloadAfterActivate) return;
    reloadAfterActivate=false;
    if(prazoAtivar){clearTimeout(prazoAtivar);prazoAtivar=null;}
    w.location.reload();
  }
  function stuck(){
    prazoAtivar=null;
    if(!reloadAfterActivate) return;
    /* Continua esperando: se a versão nova assumir depois do prazo, a página
       recarrega sozinha (reloadOnce). "Depois" desiste de vez. */
    /* Sem "Recarregar": com a versão nova esperando para assumir, recarregar
       deixava a página parada por minutos. Fechar o app de verdade (todas as
       abas, ou tirar o app da lista de abertos) solta a versão antiga, e na
       próxima abertura a nova já está valendo. */
    show('A versão nova já baixou e entra assim que a atual terminar uma tarefa; a página recarrega sozinha. Se demorar, feche o Agracta por completo (todas as abas) e abra de novo.',[
      {label:'Tentar novamente',primary:true,run:applyWaiting},
      {label:'Depois',run:function(){ reloadAfterActivate=false; closePanel(); }}
    ],true);
  }
  function applyWaiting(){
    var worker=(reg&&reg.waiting)||waiting;
    if(!worker||worker.state==='redundant'){ checkNow(); return; }
    waiting=worker; reloadAfterActivate=true;
    show('Aplicando atualização… Aguarde alguns segundos.',[],true);
    worker.addEventListener('statechange',function(){
      if(worker.state==='activated') reloadOnce();
      else if(worker.state==='redundant'&&reloadAfterActivate){
        reloadAfterActivate=false;
        if(prazoAtivar){clearTimeout(prazoAtivar);prazoAtivar=null;}
        checkNow();
      }
    });
    if(prazoAtivar) clearTimeout(prazoAtivar);
    prazoAtivar=setTimeout(stuck,PRAZO_ATIVAR_MS);
    try{ worker.postMessage({type:'AGR_ACTIVATE_UPDATE'}); }
    catch(e){ reloadAfterActivate=false; if(prazoAtivar){clearTimeout(prazoAtivar);prazoAtivar=null;} failed(true); }
  }
  function observe(r){
    reg=r;
    r.addEventListener('updatefound',function(){
      var next=r.installing; if(!next) return;
      next.addEventListener('statechange',function(){
        if(next.state==='installed'&&r.waiting) ready(r);
        else if(next.state==='redundant'&&n.onLine) failed();
      });
    });
    if(r.waiting) ready(r);
    r.update().catch(function(){ if(n.onLine) failed(); });
  }
  function register(){
    n.serviceWorker.register(swUrl,{updateViaCache:'none'}).then(observe).catch(function(){if(n.onLine)failed();});
  }
  function checkNow(){
    if(!reg){register();return;}
    if(reg.waiting){ready(reg,true);return;}
    show('Verificando atualizações…',[],true);
    reg.update().then(function(){
      if(reg.waiting) ready(reg,true);
      else show('A verificação terminou. Se houver uma versão nova, ela será oferecida assim que terminar de baixar.',[
        {label:'Fechar',run:closePanel}
      ],true);
    }).catch(function(){if(n.onLine)failed(true);});
  }
  w.agractaSolicitarAtualizacao=function(){
    if(reg&&(waiting||reg.waiting)){applyWaiting();return;}
    checkNow();
  };
  n.serviceWorker.addEventListener('controllerchange',function(){
    if(reloadAfterActivate){reloadOnce();return;}
    if(!hadController){hadController=true;return;}
    if(reg&&reg.waiting)ready(reg);
  });
  w.addEventListener('load',register);
})(window,document,navigator);
