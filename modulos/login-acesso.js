/* AGRACTA — LOGIN: PORTÃO DE ENTRADA, SENHA ANTES DE APAGAR E PAPÉIS
 *
 * Tirado do app.js na versão 530, sem mudar o corpo de nenhuma função.
 * Quem entra e quem sai é o firebase-sync.js (doLogin, doLogout, authInit).
 * Aqui moram: o estado de quem está logado, o portão de entrada (mostrar,
 * esconder, avisos de erro), a janela que pede a senha antes de apagar e o
 * que cada papel pode fazer (_papelPermite, _papelPode e companhia).
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ===================== LOGIN =====================
   Quem entra e quem sai é o firebase-sync.js (doLogin, doLogout, authInit). Daqui
   ele usa o portão (buildAuthGate/showAuthGate/hideAuthGate) e as mensagens. */
var _authUser=null, _appStarted=false;
function authBusy(b){ var btn=document.getElementById('authBtn'); if(btn){ btn.disabled=!!b; btn.textContent=b?'Entrando…':'Entrar'; } }
function authErr(msg){ var e=document.getElementById('authErr'); if(e){ e.textContent=msg||''; e.style.display=msg?'block':'none'; } }
function _authCss(){ if(document.getElementById('authCss'))return; var s=document.createElement('style'); s.id='authCss';
  s.textContent='.auth-gate{position:fixed;inset:0;z-index:3000;background:radial-gradient(120% 90% at 50% 0%,#fbfbfc,#eef0f2 58%,#e4e7ea);display:none;align-items:center;justify-content:center;padding:20px}.auth-gate.on{display:flex}'+
  '.auth-box{width:100%;max-width:372px;background:#ffffff;border:1px solid #e2e5e8;border-radius:16px;box-shadow:0 24px 60px rgba(20,24,28,.12);padding:28px 24px;font-family:var(--font,system-ui)}'+
  '.auth-logo{font-size:17px;letter-spacing:0;color:#1f242a;font-weight:600;text-align:center}'+
  '.auth-title{font-size:22px;font-weight:850;color:#16201b;text-align:center;margin:5px 0 2px}'+
  '.auth-sub{font-size:12px;color:#6c7770;text-align:center;margin-bottom:18px}'+
  '.auth-l{display:block;font-size:10px;letter-spacing:.8px;color:#59665f;font-weight:800;margin:13px 0 5px;text-transform:uppercase}'+
  '.auth-i{width:100%;box-sizing:border-box;background:#fff;border:1px solid #d8ded8;border-radius:10px;color:#18211d;padding:12px;font-size:15px;outline:none}'+
  '.auth-i:focus{border-color:rgba(31,36,42,.55);box-shadow:0 0 0 3px rgba(31,36,42,.10)}'+
  '.auth-btn{width:100%;margin-top:18px;border:none;border-radius:11px;padding:13px;font-size:15px;font-weight:800;cursor:pointer;background:linear-gradient(180deg,#2c323a,#1d2229);color:#fff}'+
  '.auth-btn:disabled{opacity:.6;cursor:default}'+
  '.auth-err{display:none;margin-top:12px;background:rgba(255,107,107,.12);border:1px solid #7a2b22;color:#ffb3a8;font-size:12px;padding:9px 11px;border-radius:9px;text-align:center}'+
  '.auth-foot{margin-top:16px;font-size:11px;color:var(--text-3,#6d7f73);text-align:center;line-height:1.5}';
  document.head.appendChild(s); }
function buildAuthGate(){
  _authCss();
  var g=document.getElementById('authGate');
  if(!g){ g=document.createElement('div'); g.id='authGate'; g.className='auth-gate'; document.body.appendChild(g); }
  g.innerHTML='<form class="auth-box" onsubmit="return false">'+
    '<div class="auth-logo">Agracta</div>'+
    '<div class="auth-title">Entrar</div>'+
    '<div class="auth-sub">Estudos de campo, do protocolo ao relatório.</div>'+
    '<label class="auth-l" for="authEmail">E-mail</label><input id="authEmail" class="auth-i" type="email" autocomplete="username" inputmode="email" placeholder="voce@exemplo.com">'+
    '<label class="auth-l" for="authPass">Senha</label><input id="authPass" class="auth-i" type="password" autocomplete="current-password" placeholder="••••••••">'+
    '<div id="authErr" class="auth-err"></div>'+
    '<button id="authBtn" class="auth-btn" onclick="doLogin()">Entrar</button>'+
    '<div class="auth-foot">Esqueceu a senha? Fale com o administrador.</div>'+
    '</form>';
  var p=document.getElementById('authPass'); if(p) p.onkeydown=function(e){ if(e.key==='Enter'){ e.preventDefault(); doLogin(); } };
  var em=document.getElementById('authEmail'); if(em) em.onkeydown=function(e){ if(e.key==='Enter'){ e.preventDefault(); var pp=document.getElementById('authPass'); if(pp) pp.focus(); } };
}
function showAuthGate(){ if(window.fecharEstudosCampo)window.fecharEstudosCampo(); buildAuthGate(); var g=document.getElementById('authGate'); if(g) g.classList.add('on'); setTimeout(function(){ var em=document.getElementById('authEmail'); if(em&&!em.value) em.focus(); },60); }
/* Esconder é também tirar o formulário da página. Antes só sumia da vista: o
   campo de senha ficava no DOM o tempo todo, com o que foi digitado ou o que o
   gerenciador de senhas do navegador preencheu sozinho, e qualquer leitura da
   página levava a senha junto. O #authGate fica (o CSS usa :has(#authGate)),
   vazio; showAuthGate monta o formulário de novo na hora de pedir. */
function hideAuthGate(){ var g=document.getElementById('authGate'); if(g){ g.classList.remove('on'); g.innerHTML=''; } }
function enforceAccess(){
  /* SEM TRAVA: o login virou só sessão/identidade. Ninguém é deslogado por "não autorizado" —
     acabou o "não permitido". A nuvem é a fonte da verdade. (Controle de acesso removido a pedido.) */
  return;
}

var _deletePwdCb=null;
function deletePasswordCss(){ if(document.getElementById('deletePwdCss'))return; var s=document.createElement('style'); s.id='deletePwdCss';
  s.textContent='.delpwd-ovl{position:fixed;inset:0;z-index:3600;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;padding:18px;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}'+
  '.delpwd-box{width:100%;max-width:380px;max-height:calc(100vh - 36px);max-height:calc(100dvh - 36px);display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;background:var(--surface,#101613);border:1px solid var(--border,#26322b);border-radius:16px;box-shadow:0 24px 70px rgba(0,0,0,.58);padding:18px;color:var(--text,#e8efe9);font-family:var(--font,system-ui)}.delpwd-box>*{flex-shrink:0}'+
  /* A CAIXA NUNCA PASSA DA TELA. O fechamento de um estudo grande lista dezenas
     de pendências, e a caixa crescia até empurrar senha e botões para fora, sem
     rolagem: não havia como finalizar. Agora só o texto rola; título, senha e
     botões ficam sempre à vista. */
  '.delpwd-title{font-size:16px;font-weight:900;color:#ff9a8a;margin-bottom:5px}.delpwd-sub{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;white-space:pre-line;font-size:12px;color:var(--text-2,#9fb1a5);line-height:1.45;margin-bottom:8px;padding-right:4px}.delpwd-quem{font-size:12px;color:var(--text-2,#9fb1a5);line-height:1.45;margin-bottom:10px}.delpwd-det{margin-top:10px;border-top:1px solid var(--border,#26322b);padding-top:8px}.delpwd-det>summary{cursor:pointer;font-weight:800;color:var(--text,#e8efe9);white-space:normal}.delpwd-det>div{margin-top:6px;font-size:11px}.delpwd-user{font-weight:800;color:var(--text,#e8efe9)}'+
  '.delpwd-lab{display:block;font-size:10px;letter-spacing:.8px;color:var(--text-3,#7c8a80);font-weight:800;text-transform:uppercase;margin-bottom:5px}.delpwd-inp{width:100%;box-sizing:border-box;background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:10px;color:var(--text,#e8efe9);padding:12px;font-size:15px;outline:none}.delpwd-inp:focus{border-color:var(--danger,#ff6b6b)}'+
  '.delpwd-err{min-height:18px;color:#ff9a8a;font-size:12px;margin-top:7px}.delpwd-actions{display:flex;gap:8px;margin-top:12px}.delpwd-ok{flex:1;background:#9b2c26;color:#fff;border:none;border-radius:10px;padding:11px;font-weight:900;cursor:pointer}.delpwd-ok:disabled{opacity:.6;cursor:default}.delpwd-cancel{background:#222;color:#bbb;border:none;border-radius:10px;padding:11px 14px;font-weight:800;cursor:pointer}';
  document.head.appendChild(s); }
/* PAPÉIS (papeis-app.js): avisa ANTES de tentar. O banco recusa a gravação de
   quem não pode — e uma gravação recusada volta a ser tentada a cada
   sincronização, prendendo o aparelho. Na dúvida, não grava a ação crítica. */
function _papelPermite(acao,ctx){
  try{ if(window.AgractaPapeis)return window.AgractaPapeis.exigir(acao,ctx); }catch(e){}
  alert('Não foi possível verificar seu papel. Reabra o aplicativo.');
  return false;
}
/* Restaurar e importar trocam o estado inteiro: podem desfazer uma finalização,
   reaprovar um protocolo, apagar uma avaliação. O banco confere cada uma pelo
   papel dela, então a tela confere as mesmas antes (PapeisCore.acoesDaMudanca). */
function _papelPermiteMudanca(novo){
  try{
    if(!window.PapeisCore||!window.AgractaPapeis) throw new Error('Papéis indisponíveis');
    var falta=window.PapeisCore.acoesDaMudanca(data,novo).map(function(a){ return window.AgractaPapeis.permite(a); })
      .filter(function(r){ return !r.ok; });
    if(!falta.length) return true;
    alert('Esta restauração muda coisas que o seu papel não pode mudar:\n\n• '+
      falta.map(function(r){ return r.motivo; }).join('\n• ')+
      '\n\nNada foi alterado. Peça a quem tem o papel, ou ao administrador no Painel Admin.');
    return false;
  }catch(e){ alert('Não foi possível verificar seu papel para restaurar os dados.'); return false; }
}
/* Excluir estudo, como Aprovar e Finalizar (uso 2, #25): quem não pode lê
   quem pode, em vez de um botão que só avisa depois do toque. */
function _sdExcluirEstudoHtml(qid,sid){
  if(!_papelPode('excluir')){ var m=_papelExigeTexto('excluir'); return '<div class="sd-danger-zone"><div style="font-size:11px;color:var(--gp-text-3,#8a948e)">'+esc(m||'Excluir estudo pede supervisor ou acima.')+'</div></div>'; }
  return '<div class="sd-danger-zone"><button class="btn-danger" onclick="confirmDeleteStudy(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Excluir estudo</button></div>';
}
function _quadraTemEstudo(qid){ return !!(((data||{})[qid]||{}).estudos||[]).length; }
/* A senha é conferida pela nuvem (reautenticação). Sem conta conectada nela —
   sessão local ou sem rede — nenhuma ação assinada termina. */
function _nuvemConectada(){
  try{ var st=window.AgractaFirebase&&window.AgractaFirebase.status&&window.AgractaFirebase.status(); return !!(st&&st.user); }catch(e){ return false; }
}
/* Pergunta SEM avisar (para decidir se um botão aparece). _papelPermite avisa. */
function _papelPode(acao,ctx){
  try{ return !window.AgractaPapeis || !!window.AgractaPapeis.permite(acao,ctx).ok; }catch(e){ return true; }
}
function _papelExigeTexto(acao,ctx){
  try{ var r=window.AgractaPapeis.permite(acao,ctx); return r&&r.motivo?r.motivo:''; }catch(e){ return ''; }
}
function requireDeletePassword(label, cb, opts){
  opts=opts||{}; window._delPwdOkText=opts.ok||'Excluir';
  /* O gate de confirmação depende só da identidade logada (_authUser); a senha é
     conferida pelo deletePasswordConfirm do firebase-sync.js. */
  if(!cloudInit()||!_authUser||!_authUser.email){ alert('Para confirmar, entre com sua conta e digite a senha.'); return; }
  /* Sessão local: a senha só é conferida na nuvem. Pedir a senha e só depois
     dizer "Entre na nuvem" fazia a pessoa digitar à toa. Avisa antes. */
  if(!_nuvemConectada()){
    alert((opts.title||'Esta ação')+' pede assinatura com senha, e a senha só é conferida na nuvem.\n\n'+
          'Você está numa sessão local (sem conexão com a conta). Quando houver internet, entre na nuvem pelo menu e tente de novo. Nada foi alterado.');
    return;
  }
  deletePasswordCss();
  /* Motivo e nome em campos do próprio cartão da senha: o prompt() do navegador
     não aceita digitação pelo controle remoto no celular (validação 23/12). O
     cb recebe o motivo digitado. Sem nome conhecido, o nome da assinatura vem
     no mesmo cartão, em vez do prompt de _nomeParaAssinatura. */
  var _semNome=false; try{ _semNome=!String((typeof _currentUserName==='function'&&_currentUserName())||'').trim(); }catch(e){}
  window._delPwdExtra={motivo:opts.motivo||null, nome:_semNome};
  _deletePwdCb=function(){ var x=window._delPwdValores||{}; window._delPwdValores=null;
    if(x.nome && typeof _gravarNomeAssinatura==='function') _gravarNomeAssinatura(x.nome);
    cb(x.motivo); };
  var m=document.getElementById('deletePwdModal');
  if(!m){ m=document.createElement('div'); m.id='deletePwdModal'; m.className='delpwd-ovl'; m.onclick=function(e){ if(e.target===m) deletePasswordClose(); }; document.body.appendChild(m); }
  m.style.display='flex';
  m.innerHTML='<div class="delpwd-box">'+
    '<div class="delpwd-title">'+esc(opts.title||'Confirmar exclusão')+'</div>'+
    '<div class="delpwd-sub">'+esc(label||'Esta ação')+
      (opts.detalhes?('<details class="delpwd-det"><summary>'+esc(opts.detalhesTitulo||'Ver lista completa')+'</summary><div>'+esc(opts.detalhes)+'</div></details>'):'')+
    '</div>'+
    '<div class="delpwd-quem">Digite a senha de <span class="delpwd-user">'+esc(_authUser.email)+'</span>.</div>'+
    (opts.motivo?('<label class="delpwd-lab" for="deletePwdMotivo">'+esc(opts.motivo.rotulo||'Motivo')+'</label><textarea id="deletePwdMotivo" class="delpwd-inp" rows="2" style="margin-bottom:10px;resize:vertical"></textarea>'):'')+
    (_semNome?('<label class="delpwd-lab" for="deletePwdNome">Nome para a assinatura</label><input id="deletePwdNome" class="delpwd-inp" type="text" placeholder="Sobrenome, N. N. — CRBio-00" style="margin-bottom:10px">'):'')+
    '<label class="delpwd-lab">Senha</label><input id="deletePwdInput" class="delpwd-inp" type="password" autocomplete="current-password" onkeydown="if(event.key===\'Enter\')_delPwdOk()">'+
    '<div id="deletePwdErr" class="delpwd-err"></div>'+
    '<div class="delpwd-actions"><button id="deletePwdOk" class="delpwd-ok" onclick="_delPwdOk()">'+esc(opts.ok||'Excluir')+'</button><button class="delpwd-cancel" onclick="deletePasswordClose()">Cancelar</button></div>'+
  '</div>';
  setTimeout(function(){ var i=document.getElementById(opts.motivo?'deletePwdMotivo':(_semNome?'deletePwdNome':'deletePwdInput')); if(i)i.focus(); },60);
}
/* Confere motivo e nome antes de mandar a senha à nuvem. */
function _delPwdOk(){
  var ex=window._delPwdExtra||{}, err=document.getElementById('deletePwdErr');
  var mot=String(((document.getElementById('deletePwdMotivo')||{}).value)||'').trim();
  var nome=String(((document.getElementById('deletePwdNome')||{}).value)||'').trim();
  if(ex.motivo && ex.motivo.obrigatorio!==false && !mot){ if(err) err.textContent='Escreva o motivo.'; return; }
  if(ex.nome && !nome){ if(err) err.textContent='Escreva o seu nome para a assinatura.'; return; }
  window._delPwdValores={motivo:mot, nome:nome};
  deletePasswordConfirm();
}
function deletePasswordBusy(on){ var b=document.getElementById('deletePwdOk'); if(b){ b.disabled=!!on; b.textContent=on?'Verificando...':(window._delPwdOkText||'Excluir'); } }
/* Fechar apaga a caixa inteira: o campo de senha não fica escondido na página
   depois da confirmação ou do Cancelar (mesmo motivo do hideAuthGate). */
function deletePasswordClose(){ var m=document.getElementById('deletePwdModal'); if(m){ m.style.display='none'; m.innerHTML=''; } _deletePwdCb=null; }
