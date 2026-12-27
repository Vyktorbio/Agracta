/* ============================================================================
   Fotos no Google Drive (473) — a tela e a autorização do Google
   ----------------------------------------------------------------------------
   Menu → Fotos no Google Drive. Vem DESLIGADO. Ligado, o botão "Enviar agora"
   manda uma cópia das fotos deste aparelho que ainda não foram para o Drive
   da própria pessoa (vendor/fotos-drive-core.js). Nada passa pelo servidor do
   Agracta: a foto vai do aparelho direto para o Google.

   A autorização é a do Google (Google Identity Services, escopo drive.file):
   a pessoa escolhe a conta Google na janela do próprio Google. O Agracta não
   vê senha, e o acesso vale só para o que o Agracta criou no Drive.

   Precisa do "ID do cliente" OAuth do projeto (AGRACTA_GOOGLE_DRIVE_CLIENT_ID,
   em firebase-config.js). Sem ele, a tela explica que o administrador ainda
   não ligou o Drive e não oferece o envio.
   ============================================================================ */
(function(w){
'use strict';
var d=document, ESCOPO='https://www.googleapis.com/auth/drive.file', GIS='https://accounts.google.com/gsi/client';
var _gis=null, _enviando=false;

function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function dono(){ var u=w._authUser; return u&&(u.uid||u.id)?String(u.uid||u.id):''; }
function clientId(){ return String(w.AGRACTA_GOOGLE_DRIVE_CLIENT_ID||'').trim(); }
function chave(){ return 'agracta-fotos-drive:'+dono(); }
function ler(){ try{ var o=JSON.parse(localStorage.getItem(chave())||'{}'); return o&&typeof o==='object'?o:{}; }catch(e){ return {}; } }
function gravar(o){ try{ localStorage.setItem(chave(), JSON.stringify(o)); return true; }catch(e){ return false; } }
w.fotosDriveLigado=function(){ return !!(dono() && ler().ligado===true); };

/* Chaves das fotos deste usuário no banco local, sem ler as fotos (só o
   índice): com cem fotos de 5 MB, ler tudo derrubaria o celular. */
function chavesLocais(owner){
  return new Promise(function(ok, falha){
    if(!w.indexedDB){ ok([]); return; }
    var rq=w.indexedDB.open('agracta-fotos-locais',1);
    rq.onupgradeneeded=function(){ var db=rq.result; if(!db.objectStoreNames.contains('fotos')){ var os=db.createObjectStore('fotos',{keyPath:['scope','id']}); os.createIndex('scope','scope'); } };
    rq.onerror=function(){ falha(rq.error||new Error('Não foi possível abrir as fotos deste aparelho.')); };
    rq.onsuccess=function(){
      var db=rq.result, out=[];
      try{
        var tx=db.transaction('fotos','readonly'), cur=tx.objectStore('fotos').openKeyCursor();
        cur.onsuccess=function(){
          var c=cur.result; if(!c) return;
          var k=c.primaryKey||c.key, sc=null;
          try{ sc=JSON.parse(k[0]); }catch(e){}
          if(Array.isArray(sc) && String(sc[0])===owner) out.push({scope:k[0], id:k[1], qid:sc[1], sid:sc[2]});
          c.continue();
        };
        tx.oncomplete=function(){ db.close(); ok(out); };
        tx.onerror=tx.onabort=function(){ db.close(); falha(tx.error||new Error('Não foi possível ler as fotos deste aparelho.')); };
      }catch(e){ db.close(); ok([]); }
    };
  });
}
function lerFoto(scope, id){
  return new Promise(function(ok, falha){
    var rq=w.indexedDB.open('agracta-fotos-locais',1);
    rq.onerror=function(){ falha(rq.error); };
    rq.onsuccess=function(){
      var db=rq.result, g=db.transaction('fotos','readonly').objectStore('fotos').get([scope,id]);
      g.onsuccess=function(){ db.close(); ok(g.result||null); };
      g.onerror=function(){ db.close(); falha(g.error); };
    };
  });
}
/* Trocas de número de tratamento do estudo (fotos-store.js). */
function trocasDe(qid, sid){
  var s=((((w.data||{})[qid])||{}).estudos||[]).filter(function(x){ return x&&x.id===sid; })[0];
  return s&&s._renum;
}
function codigoDoEstudo(qid, sid){
  var q=((w.data||{})[qid])||{}, s=(q.estudos||[]).filter(function(x){ return x&&x.id===sid; })[0];
  return (s&&(s.codigo||s.id))||sid||'Sem estudo';
}

/* Google Identity Services: carrega quando a tela abre, para o toque em
   "Enviar agora" já pedir a autorização direto (janela aberta fora de um
   toque o navegador bloqueia). */
function carregarGIS(){
  if(w.google && w.google.accounts && w.google.accounts.oauth2) return Promise.resolve(w.google.accounts.oauth2);
  if(_gis) return _gis;
  _gis=new Promise(function(ok, falha){
    var s=d.createElement('script'); s.src=GIS; s.async=true;
    s.onload=function(){ (w.google&&w.google.accounts&&w.google.accounts.oauth2)?ok(w.google.accounts.oauth2):falha(new Error('O Google não respondeu.')); };
    s.onerror=function(){ _gis=null; falha(new Error('Sem conexão com o Google. Confira a internet e tente de novo.')); };
    d.head.appendChild(s);
  });
  return _gis;
}
function pedirAutorizacao(oauth2){
  return new Promise(function(ok, falha){
    var cli=oauth2.initTokenClient({client_id:clientId(), scope:ESCOPO,
      callback:function(r){ if(r && r.access_token && oauth2.hasGrantedAllScopes(r, ESCOPO)) ok(r.access_token); else falha(new Error(r&&r.error?'o Google respondeu: '+r.error:'acesso ao Drive não autorizado')); },
      error_callback:function(e){ falha(new Error(e&&e.type==='popup_closed'?'a janela do Google foi fechada':'a janela do Google não abriu')); }});
    cli.requestAccessToken({prompt:''});
  });
}

function css(){
  if(d.getElementById('fdCss')) return;
  var s=d.createElement('style'); s.id='fdCss';
  s.textContent='.fd-dlg{max-width:440px;width:calc(100% - 24px);border:1px solid var(--line,#ccc);border-radius:12px;padding:16px;background:var(--bg,#fff);color:inherit}'+
    '.fd-dlg::backdrop{background:rgba(0,0,0,.45)}.fd-dlg h3{margin:0 0 8px;font-size:17px}.fd-dlg p{margin:6px 0;font-size:14px;line-height:1.45}'+
    '.fd-liga{display:flex;gap:8px;align-items:flex-start;margin:12px 0;font-size:14px}.fd-st{font-size:13px;opacity:.85;min-height:1.2em}'+
    '.fd-acoes{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}';
  d.head.appendChild(s);
}

w.abrirFotosDrive=function(){
  var owner=dono();
  if(!owner){ alert('Entre no Agracta para ver as fotos deste aparelho.'); return; }
  css();
  var old=d.getElementById('fotosDriveDlg'); if(old){ try{ old.close(); }catch(e){} old.remove(); }
  var dg=d.createElement('dialog'); dg.id='fotosDriveDlg'; dg.className='fd-dlg';
  var cfg=!!clientId();
  dg.innerHTML='<h3>Fotos no Google Drive</h3>'+
    '<p>As fotos ficam neste aparelho. Ligando esta opção, você pode mandar uma <b>cópia</b> delas para o <b>seu</b> Google Drive, na pasta “Agracta - fotos”, separadas por estudo. Elas não passam pelo servidor do Agracta.</p>'+
    '<p>O Agracta só enxerga no Drive o que ele mesmo criou. Apagar a foto de um lado não apaga do outro.</p>'+
    (cfg?'':'<p><b>O Google Drive ainda não foi ligado ao Agracta pelo administrador.</b> Quando for, esta opção passa a funcionar.</p>')+
    '<label class="fd-liga"><input type="checkbox" id="fdLiga"'+(ler().ligado===true?' checked':'')+(cfg?'':' disabled')+'> <span>Mandar cópia das fotos deste aparelho para o meu Google Drive</span></label>'+
    '<div class="fd-st" id="fdSt" role="status"></div>'+
    '<div class="fd-acoes"><button type="button" class="con-btn" id="fdEnviar" hidden>Enviar agora</button><button type="button" class="con-btn" id="fdFechar">Fechar</button></div>';
  d.body.appendChild(dg); dg.showModal();
  var st=d.getElementById('fdSt'), bt=d.getElementById('fdEnviar'), liga=d.getElementById('fdLiga');
  var pend=[];
  function contar(){
    if(!(cfg && ler().ligado===true)){ bt.hidden=true; st.textContent=''; return Promise.resolve(); }
    carregarGIS().catch(function(){});
    return chavesLocais(owner).then(function(ks){
      var a=ler(), env=a.enviadas||{};
      pend=ks.filter(function(k){ return !env[k.scope+'|'+k.id]; });
      st.textContent=ks.length?(ks.length+(ks.length===1?' foto':' fotos')+' neste aparelho, '+(ks.length-pend.length)+' já no Drive.'):'Nenhuma foto neste aparelho ainda.';
      bt.hidden=!pend.length; bt.textContent='Enviar '+pend.length+(pend.length===1?' foto':' fotos');
    }).catch(function(e){ st.textContent=e.message; bt.hidden=true; });
  }
  liga.onchange=function(){
    var a=ler(); a.ligado=liga.checked;
    if(!gravar(a)){ st.textContent='Não foi possível guardar a escolha neste aparelho.'; liga.checked=!liga.checked; return; }
    contar();
  };
  d.getElementById('fdFechar').onclick=function(){ dg.close(); };
  dg.addEventListener('close',function(){ dg.remove(); },{once:true});
  bt.onclick=function(){
    if(_enviando) return;
    if(!(w.google&&w.google.accounts&&w.google.accounts.oauth2)){ st.textContent='Ainda conectando ao Google. Toque de novo em instantes.'; carregarGIS().catch(function(e){ st.textContent=e.message; }); return; }
    if(!w.FotosDriveCore){ st.textContent='Recarregue o app: falta uma parte do envio.'; return; }
    _enviando=true; bt.disabled=true; st.textContent='Aguardando a autorização do Google…';
    var a=ler(), primeiro=pedirAutorizacao(w.google.accounts.oauth2);
    var motor=w.FotosDriveCore.criar({fetch:w.fetch.bind(w), anotacoes:a, salvar:gravar,
      token:function(renovar){ return renovar?Promise.reject(new Error('a autorização expirou; toque em Enviar de novo')):primeiro; }});
    var lista=pend.map(function(k){ return {chave:k.scope+'|'+k.id, codigo:codigoDoEstudo(k.qid,k.sid), ler:function(){ return lerFoto(k.scope,k.id).then(function(f){ return (f&&w.FotosStore&&w.FotosStore.comRenum)?w.FotosStore.comRenum(f,trocasDe(k.qid,k.sid)):f; }); }}; });
    motor.enviarPendentes(lista, function(p){ st.textContent='Enviando… '+p.feitas+' de '+p.total+(p.falhas?' ('+p.falhas+' com erro)':''); })
      .then(function(r){
        gravar(a);
        var msg=r.enviadas+(r.enviadas===1?' foto enviada':' fotos enviadas')+' ao Drive.';
        if(r.parou) msg+=' Parou: '+r.parou;
        else if(r.falhas.length) msg+=' '+r.falhas.length+' com falha: '+r.falhas[0].erro;
        return contar().then(function(){ st.textContent=msg+' '+st.textContent; });
      })
      .catch(function(e){ st.textContent='Não foi possível enviar: '+e.message; })
      .then(function(){ _enviando=false; bt.disabled=false; });
  };
  contar();
};
})(window);
