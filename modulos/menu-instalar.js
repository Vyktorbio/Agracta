/* AGRACTA — MENU DE FERRAMENTAS E INSTALAÇÃO DO APP
 *
 * Tirado do app.js na versão 538, sem mudar o corpo de nenhuma função.
 * Aqui moram: o estilo e o abrir e fechar do menu de ferramentas (☰), saber
 * se o app já está instalado e se o aparelho é iPhone ou iPad, os passos de
 * instalação no painel do app, instalar, forçar a atualização e quem é admin.
 *
 * A variável _deferredPrompt e os ouvintes beforeinstallprompt e appinstalled
 * continuam no app.js, porque são ligados na carga.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ---- Menu de ferramentas (☰): Editar quadras / Backup / Importar ---- */
function _menuCss(){ if(document.getElementById('menuCss'))return; var s=document.createElement('style'); s.id='menuCss';
  s.textContent='.main-menu{position:fixed;bottom:60px;right:14px;z-index:1500;background:var(--surface);border:1px solid var(--border);border-radius:11px;box-shadow:0 10px 30px rgba(0,0,0,.6);overflow:hidden;display:flex;flex-direction:column;min-width:200px}.main-menu button{background:none;border:none;color:var(--text);text-align:left;padding:12px 15px;font:600 13px system-ui,sans-serif;cursor:pointer;white-space:nowrap}.main-menu button:hover{background:var(--surface-2)}.main-menu .mm-sep{height:1px;background:var(--border);margin:0}.main-menu .mm-user{padding:8px 15px 2px;font:600 11px system-ui,sans-serif;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:230px}';
  document.head.appendChild(s);
}
function closeMainMenu(){ var m=document.getElementById('mainMenu'); if(m) m.remove(); document.removeEventListener('click', _mainMenuOutside, true); }
function _mainMenuOutside(e){ var m=document.getElementById('mainMenu'), b=document.getElementById('menuBtn'); if(m && !m.contains(e.target) && b && !b.contains(e.target)) closeMainMenu(); }

function isStandalone(){ try{ return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone===true; }catch(e){ return false; } }
/* O iPad com iPadOS se apresenta como Mac: o que o entrega é a tela de toque. */
function isiOS(){ var n=navigator||{}; return /iphone|ipad|ipod/i.test(n.userAgent||'') || (n.platform==='MacIntel' && n.maxTouchPoints>1); }
/* No iOS 26 o Safari escondeu o Compartilhar atrás do ••• ao lado do endereço;
   o passo antigo ("quadrado com a seta, na barra de baixo") não existe mais ali.
   E o motivo de instalar é de DADOS, não de aparência: no Safari o iPhone pode
   apagar o que o site guardou no aparelho depois de 7 dias sem uso, e o app da
   Tela de Início fica fora dessa limpeza. Ele guarda os dados separado do
   Safari, por isso a pessoa entra de novo depois de instalar. */
/* Passos de instalação no painel do app (antes, alert() longo e cortado). */
function _avisoApp(titulo, texto){
  if(typeof _formulario!=='function'){ alert(titulo+'\n\n'+texto); return; }
  _formulario({titulo:titulo, texto:texto, ok:'Entendi', semCancelar:true, campos:[]}, function(){ return ''; });
}
var INSTALAR_IOS_TXT='Instalar no iPhone:\n\n'+
  '1) Abra o Agracta no SAFARI (não dentro do WhatsApp/Instagram).\n'+
  '2) Toque em ••• (ao lado do endereço) e depois em Compartilhar. Em iOS mais antigo, o Compartilhar (quadrado com a seta ↑) fica direto na barra.\n'+
  '3) Role e toque em "Adicionar à Tela de Início".\n'+
  '4) Deixe ligado "Abrir como App Web" e toque em "Adicionar".\n\n'+
  'Por que instalar: no Safari, o iPhone pode apagar os dados guardados no aparelho por um site que fica 7 dias sem uso. Instalado, o Agracta fica fora dessa limpeza.\n\n'+
  'Antes, deixe a nuvem em dia. O app instalado guarda os dados separados do Safari: abra pelo ícone novo e entre de novo. Fotos guardadas só neste aparelho ficam no Safari.';
function installApp(){
  if(typeof closeMainMenu==='function') closeMainMenu();
  if(_deferredPrompt){ _deferredPrompt.prompt(); try{ _deferredPrompt.userChoice.then(function(){ _deferredPrompt=null; }); }catch(e){} return; }
  /* Já aberto como app instalado: os passos de instalar não servem para nada. */
  var _inst=false; try{ _inst=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true; }catch(e){}
  if(_inst){ _avisoApp('O Agracta já está instalado','Você está usando o app instalado neste aparelho. Para atualizar, use Menu › Preferências › Atualizar Agracta.'); return; }
  if(isiOS()){ _avisoApp('Instalar no iPhone',INSTALAR_IOS_TXT.replace(/^Instalar no iPhone:\n\n/,'')); return; }
  _avisoApp('Instalar no Android',String('Instalar no Android:\n\n1) Abra este site no CHROME (não dentro do WhatsApp/Instagram)\n2) Toque no menu ⋮ (3 pontinhos, canto de cima)\n3) Toque em "Instalar app" (ou "Adicionar à tela inicial")\n4) Confirme.').replace(/^Instalar no Android:\n\n/,''));
}
/* Atualização: limpa service worker + caches (preserva o Pyodide) e recarrega na versão nova.
   Resolve o PWA preso numa versão velha sem precisar desinstalar. Os dados ficam salvos (localStorage/Firestore). */
function forcarAtualizacao(){
  if(typeof closeMainMenu==='function') closeMainMenu();
  if(!confirm('Procurar uma atualização?\n\nSalve qualquer edição em andamento. O app oferecerá a nova versão quando estiver pronta.')) return;
  if(typeof window.agractaSolicitarAtualizacao==='function'){ window.agractaSolicitarAtualizacao(); return; }
  location.reload();
}
function isAdmin(){
  /* Só a conta logada decide. Configuração sincronizada não concede o papel. */
  var u=window._authUser, email=u&&u.email;
  if(typeof email!=='string')return false;
  email=email.trim().toLowerCase();
  return email==='machadovictorchaves@gmail.com';
}
function toggleMainMenu(){
  if(document.getElementById('mainMenu')){ closeMainMenu(); return; }
  _menuCss();
  var m=document.createElement('div'); m.id='mainMenu'; m.className='main-menu';
  var adm=isAdmin();
  var _menuNome=''; try{_menuNome=_currentUserName();}catch(e){}
  m.innerHTML=
    (!isStandalone()?'<button class="mm-install" onclick="installApp()">'+ic('phone')+' Instalar app</button><div class="mm-sep"></div>':'')+
    '<button onclick="forcarAtualizacao()">Atualizar</button>'+
    '<button onclick="toggleTheme()">'+(document.documentElement.classList.contains('light')?'◑ Tema escuro':'◐ Tema claro')+'</button>'+
    '<button onclick="closeMainMenu();definirMeuNome()">'+ic('pencil')+' Meu nome e assinatura</button>'+
    '<div class="mm-sep"></div>'+
    '<button onclick="closeMainMenu();toggleQuadraEdit()">'+ic('pencil')+' Editar quadras</button>'+
    '<div class="mm-sep"></div>'+
    '<button onclick="closeMainMenu();exportData()">'+ic('save')+' Backup (arquivo)</button>'+
    '<button onclick="closeMainMenu();if(_papelPermite(\'restaurar\'))document.getElementById(\'imp\').click()">'+ic('download')+' Importar</button>'+
    '<button onclick="closeMainMenu();openBackups()">'+ic('archive')+' Cópias de segurança</button>'+
    '<button onclick="closeMainMenu();openCloudHistory()">'+ic('refresh')+' Histórico da nuvem</button>'+
    '<button onclick="closeMainMenu();openAvalRecovery()">'+ic('save')+' Recuperação de avaliações</button>'+
    /* `openIntegridade` existia desde sempre e não tinha porta: a chamada automática
       na abertura foi removida a pedido (avisava demais, cedo demais) e nenhum botão
       ficou no lugar. Verificação que ninguém consegue abrir não verifica nada — e
       é ela que agora sabe dizer que um estudo perdeu a finalização. Aqui ela entra
       sob demanda, que é o que foi pedido: sem incomodar na abertura, disponível na
       hora em que algo parece errado. */
    '<button onclick="closeMainMenu();openIntegridade()">'+ic('search')+' Verificação de integridade</button>'+
    '<button onclick="closeMainMenu();openArmazenamento()">'+ic('archive')+' Armazenamento do aparelho</button>'+
    '<button onclick="closeMainMenu();if(typeof abrirFotosDrive===\'function\')abrirFotosDrive()">'+ic('archive')+' Fotos no Google Drive</button>'+
    (adm?'<button onclick="closeMainMenu();openAdminPanel()">'+ic('gear')+' Painel Admin</button>':'')+
    (adm?'<button onclick="closeMainMenu();openComplianceISMS()">'+ic('archive')+' Conformidade &amp; ISMS</button>':'')+
    (_authUser?('<div class="mm-sep"></div><div class="mm-user">'+(_menuNome?('<b>'+esc(_menuNome)+'</b><br>'):'')+esc(_authUser.email||'')+'</div><button onclick="doLogout()">'+ic('logout')+' Sair</button>'):'');
  document.body.appendChild(m);
  /* abre logo abaixo do botão ☰ (canto superior direito) */
  var b=document.getElementById('menuBtn'), r=b?b.getBoundingClientRect():null;
  if(r){ m.style.bottom='auto'; m.style.top=(r.bottom+6)+'px'; m.style.right=Math.max(8,(window.innerWidth-r.right))+'px'; m.style.maxHeight='calc(100vh - '+(r.bottom+18)+'px)'; m.style.overflowY='auto'; }
  setTimeout(function(){ document.addEventListener('click', _mainMenuOutside, true); },0);
}
