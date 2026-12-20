/* ============================================================================
   UMA ABA POR VEZ (revisão do zero, 20/12/2026; decisão do Victor)
   ----------------------------------------------------------------------------
   Cada aba guarda o estado inteiro no aparelho. Com duas abas abertas sem
   internet, a última que gravava apagava o que a outra tinha feito (e o que
   sumia nunca chegava à nuvem). Agora só uma aba do Agracta trabalha: a
   segunda mostra um aviso por cima, fica só para ver, e oferece "Usar nesta
   aba", que pede à outra para gravar e soltar, e então recarrega esta com o
   estado mais novo do aparelho.

   Usa a trava do navegador (Web Locks). Navegador sem ela segue como antes.
   ============================================================================ */
(function(w,d){
  'use strict';
  var NOME='agracta-aba-ativa', CANAL='agracta-aba';
  var n=w.navigator;
  if(!n||!n.locks||typeof n.locks.request!=='function') return;
  var bc=null; try{ bc=new BroadcastChannel(CANAL); }catch(e){}
  var soltar=null, ativa=false;
  w.agAbaAtiva=function(){ return ativa; };
  /* Aba que não trabalha não grava NADA no aparelho: nem o estado (localStorage),
     nem o cofre offline, nem a nuvem (firebase-sync.js olha _agAbaInativa).
     Senão o carregamento ou uma atualização da nuvem nesta aba regravava o
     estado dela por cima do que a aba ativa acabou de fazer. */
  function inativar(){
    w._agAbaInativa=true;
    try{
      var S=w.Storage&&w.Storage.prototype;
      if(S&&!S._agAbaPatch){
        var set=S.setItem, rem=S.removeItem;
        S.setItem=function(){ if(w._agAbaInativa) return; return set.apply(this,arguments); };
        S.removeItem=function(){ if(w._agAbaInativa) return; return rem.apply(this,arguments); };
        S._agAbaPatch=true;
      }
    }catch(e){}
  }

  function aviso(texto, comBotao){
    var o=d.getElementById('agUmaAba');
    if(!o){
      o=d.createElement('div'); o.id='agUmaAba';
      o.setAttribute('role','alertdialog'); o.setAttribute('aria-modal','true');
      o.style.cssText='position:fixed;inset:0;z-index:2147483646;background:rgba(6,10,8,.72);display:flex;align-items:center;justify-content:center;padding:20px;font:14px system-ui,sans-serif';
      (d.body||d.documentElement).appendChild(o);
    }
    o.innerHTML='<div style="max-width:360px;background:#121a15;border:1px solid #2c3a32;border-radius:14px;padding:18px;color:#e8efe9;line-height:1.5">'+
      '<div style="font-weight:800;font-size:15px;margin-bottom:8px">O Agracta já está aberto em outra aba</div>'+
      '<div style="color:#b9c6bd;font-size:13px">'+texto+'</div>'+
      (comBotao?'<button type="button" id="agUmaAbaUsar" style="margin-top:14px;width:100%;min-height:42px;border-radius:10px;border:0;background:#3e8e5c;color:#fff;font-weight:800;font-size:14px;cursor:pointer">Usar nesta aba</button>':'')+
      '</div>';
    var b=d.getElementById('agUmaAbaUsar'); if(b) b.onclick=usarAqui;
  }
  function mostrar(texto, comBotao){
    if(d.body) aviso(texto, comBotao);
    else d.addEventListener('DOMContentLoaded', function(){ aviso(texto, comBotao); }, {once:true});
  }
  function usarAqui(){
    aviso('Pedindo à outra aba para gravar e liberar…', false);
    try{ if(bc) bc.postMessage({tipo:'liberar'}); }catch(e){}
    /* Espera a trava de verdade (a outra aba grava antes de soltar) e recarrega:
       esta aba lê o estado que a outra acabou de guardar. */
    n.locks.request(NOME, function(){ w.location.reload(); return new Promise(function(){}); });
  }
  function ficarAtiva(){
    ativa=true;
    return new Promise(function(res){ soltar=res; });
  }
  if(bc) bc.onmessage=function(ev){
    var m=ev&&ev.data; if(!m||m.tipo!=='liberar'||!ativa) return;
    /* Outra aba pediu para trabalhar: grava tudo o que está em memória e solta. */
    try{ if(typeof w.save==='function') w.save(); }catch(e){}
    var cp=null; try{ if(typeof w.agCheckpointAgora==='function') cp=w.agCheckpointAgora(); }catch(e){}
    ativa=false;
    mostrar('Você passou a usar o Agracta em outra aba. Esta fica só para ver; para voltar a trabalhar aqui, toque abaixo.', true);
    function fim(){ inativar(); if(soltar){ var s=soltar; soltar=null; s(); } }
    Promise.resolve(cp).then(fim, fim);
  };
  n.locks.request(NOME, {ifAvailable:true}, function(trava){
    if(trava) return ficarAtiva();
    inativar();
    mostrar('Para não perder o que foi feito em uma delas, só uma aba grava por vez. Esta fica só para ver.', true);
    return null;
  }).catch(function(){});
})(window, document);
