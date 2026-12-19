/* Versão e diagnóstico local: não altera dados, login nem recarrega a página. */
(function(w,d){
  'use strict';
  var VERSION='542', KEY='agracta-runtime-session', LOG='agracta-runtime-errors';
  // O cache e os registros mantêm o identificador numérico do pacote.
  function formatVersion(v){return String(v).replace(/^(\d+)(\d)(\d)$/, '$1.$2.$3');}
  var displayVersion=formatVersion(VERSION);
  var records=[],notice=null,details=null,rendering=false;
  function read(key){try{return JSON.parse(w.sessionStorage.getItem(key)||'null');}catch(e){return null;}}
  function write(key,value){try{w.sessionStorage.setItem(key,JSON.stringify(value));}catch(e){}}
  function mark(state){write(KEY,{version:VERSION,state:state,at:new Date().toISOString()});}
  function button(text,run){var b=d.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',run);b.style.cssText='padding:9px;border:1px solid currentColor;border-radius:8px;background:transparent;color:inherit;font:inherit;cursor:pointer';return b;}
  function summary(){return 'Agracta v'+displayVersion+'\n'+(records.length?records.map(function(r){return r.at+' | v'+formatVersion(r.version)+' | '+r.kind+' | '+r.message+' | '+r.source;}).join('\n'):'Nenhuma falha registrada nesta aba.');}
  function openDetails(){
    if(!d.body)return;
    if(details)details.remove();
    details=d.createElement('section');details.id='agracta-runtime-details';details.setAttribute('role','dialog');details.setAttribute('aria-label','Versão e diagnóstico do Agracta');
    details.style.cssText='position:fixed;top:calc(12px + env(safe-area-inset-top,0px));left:12px;right:12px;max-width:520px;margin:0 auto;max-height:calc(100dvh - 102px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));box-sizing:border-box;z-index:2147483647;background:var(--gp-s1,var(--surface,#fff));color:var(--gp-text,var(--text,#171717));border:1px solid var(--gp-line,#d9dde1);border-radius:16px;padding:18px;overflow:auto;font:14px/1.45 var(--ag-font,system-ui,-apple-system,sans-serif);box-shadow:0 18px 50px rgba(0,0,0,.25);max-width:560px;margin:0 auto';
    var h=d.createElement('h2');h.textContent='Agracta v'+displayVersion;h.style.cssText='margin:0 0 6px;font-size:18px';details.appendChild(h);
    var p=d.createElement('p');p.textContent='Falhas registradas nesta aba. Depois de uma falha, confira o último registro antes de continuar.';p.style.cssText='margin:0 0 12px;color:var(--gp-text-2,#525252)';details.appendChild(p);
    var area=d.createElement('textarea');area.readOnly=true;area.value=summary();area.setAttribute('aria-label','Detalhes para copiar');area.style.cssText='display:block;width:100%;box-sizing:border-box;min-height:180px;font:12px/1.4 ui-monospace,monospace;padding:10px;border-radius:10px;border:1px solid var(--gp-line,#d9dde1);background:var(--gp-s2,#f4f4f5);color:inherit;margin-bottom:12px';details.appendChild(area);
    var acoes=d.createElement('div');acoes.style.cssText='display:flex;gap:8px';
    acoes.appendChild(button('Copiar detalhes',function(){area.focus();area.select();if(w.navigator.clipboard)w.navigator.clipboard.writeText(area.value).catch(function(){/* texto permanece selecionado para cópia manual */});}));
    acoes.appendChild(button('Fechar',function(){details.remove();details=null;}));
    Array.prototype.forEach.call(acoes.children,function(b){b.style.flex='1';b.style.fontWeight='600';});
    details.appendChild(acoes);d.body.appendChild(details);
  }
  function show(){
    if(!d.body||rendering||!records.length)return;
    rendering=true;
    try{
      if(!notice){notice=d.createElement('aside');notice.id='agracta-runtime-notice';notice.setAttribute('role','alert');notice.style.cssText='position:fixed;left:12px;right:12px;bottom:calc(90px + env(safe-area-inset-bottom,0px));z-index:2147483646;padding:12px;border:1px solid #b76a20;border-radius:12px;background:#fff3dc;color:#402b12;font:14px Arial;box-shadow:0 4px 20px #0004';d.body.appendChild(notice);}
      notice.replaceChildren();var text=d.createElement('p');text.textContent='Agracta v'+displayVersion+' — '+records[records.length-1].message+' Confira o último registro antes de continuar.';notice.appendChild(text);
      notice.appendChild(button('Ver detalhes',openDetails));notice.appendChild(button('Dispensar',function(){notice.remove();notice=null;}));
    }finally{rendering=false;}
  }
  function report(kind,message,source){
    if(rendering)return;
    var r={version:VERSION,at:new Date().toISOString(),kind:String(kind).slice(0,60),message:String(message||'Falha inesperada no aplicativo.').slice(0,500),source:String(source||'').split('?')[0].slice(-180)};
    var last=records[records.length-1];if(last&&last.kind===r.kind&&last.message===r.message&&last.source===r.source&&Date.now()-Date.parse(last.at)<5000)return;
    records.push(r);records=records.slice(-20);write(LOG,records);show();
  }
  var previous=read(KEY),saved=read(LOG);if(Array.isArray(saved))records=saved.slice(-20);
  w.AgractaRuntime={version:VERSION,displayVersion:displayVersion,report:report,showDetails:openDetails};
  /* Menu › Preferências › Versão e diagnóstico (ui-campo.js). */
  w.agVersaoDiagnostico=openDetails;
  w.addEventListener('error',function(e){
    if(e.target&&e.target!==w){var t=e.target;if(t.tagName==='SCRIPT'||(t.tagName==='LINK'&&t.rel==='stylesheet'))report('carregamento','Um arquivo necessário não carregou.',t.src||t.href);return;}
    report('erro',e.message||'Falha inesperada no aplicativo.',(e.filename||'')+':'+(e.lineno||0));
  },true);
  w.addEventListener('unhandledrejection',function(e){var r=e.reason;report('operação',r&&r.message||'Uma operação não foi concluída.',r&&r.code||'');});
  w.addEventListener('pagehide',function(){mark('closed');});
  w.addEventListener('pageshow',function(){mark(d.hidden?'paused':'active');});
  d.addEventListener('visibilitychange',function(){mark(d.hidden?'paused':'active');});
  function ready(){
    var badge=d.getElementById('agracta-version');if(badge){badge.textContent='v'+displayVersion;badge.addEventListener('click',openDetails);}
    if(previous&&previous.state==='active')report('sessão','A sessão anterior terminou sem registrar um fechamento normal. O navegador pode ter encerrado a aba.','versão anterior: '+formatVersion(previous.version));
    mark(d.hidden?'paused':'active');
  }
  if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',ready);else ready();
})(window,document);
