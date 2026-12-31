/* AGRACTA — PAINEL DO ADMINISTRADOR, CONFORMIDADE E CONTAS DE TÉCNICO
 *
 * Tirado do app.js na versão 518, sem mudar o corpo de nenhuma função.
 * Aqui moram: o quadro de conformidade (BPL, ISO/IEC 27001 e ISMS) com o
 * que já está validado e o exportar dele, o painel do administrador e o
 * dashboard, e as contas de técnico (gerar senha, criar acesso no Firebase
 * Auth, copiar as credenciais, lista de perfis, incluir e remover do
 * roster com a lápide para a mescla não trazer de volta).
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e listas; não lê
 * o aparelho nem a nuvem. A detecção de ?admin na URL continua no app.js.
 */
/* ===================== PAINEL DO ADMINISTRADOR (CONFIGURAÇÕES & ACL) ===================== */
/* ===================== CONFORMIDADE BPL/GLP + ISO/IEC 27001 + ISMS =====================
   Tela onde o laboratório vê o mapa de controles (técnicos do app) e PREENCHE o ISMS
   (SGSI ISO 27001 cláusulas 4–10 + SoA). Alinhado a OECD Nº 17/22 (ALCOA+) e ISO 27001:2022.
   Os campos do ISMS ficam em data.__isms (sincroniza no blob + entra no backup). */
function ensureISMS(){ if(!data.__isms || typeof data.__isms!=='object') data.__isms={}; return data.__isms; }
var _ISMS_FIELDS=[
  {k:'escopo', l:'Escopo do SGSI (ISO 27001 §4.3)', ph:'ex.: dados do Agracta + Firebase/Firestore, GitHub Pages, serviço NDVI e aparelhos.'},
  {k:'owner', l:'Responsável pelo SGSI / System Owner (§5.3)', ph:'nome e cargo'},
  {k:'de_gq', l:'Diretor de Estudo / Garantia da Qualidade / Arquivista (papéis BPL)', ph:'quem ocupa cada papel'},
  {k:'politica', l:'Política de Segurança da Informação (§5.2)', ph:'resumo ou referência ao documento aprovado'},
  {k:'riscos', l:'Registro de riscos (§6.1)', ph:'ativo · ameaça · prob. · impacto · tratamento · responsável (1 por linha)'},
  {k:'treinamento', l:'Competência e treinamento (§7.2)', ph:'registro de treinamento da equipe (BPL + segurança)'},
  {k:'backup', l:'Política de backup e retenção (A.8.13)', ph:'frequência, retenção aplicável, destino, teste de restauração e migração de formato'},
  {k:'incidentes', l:'Incidentes e ações corretivas — CAPA (§10.1)', ph:'data · não-conformidade · causa · ação · responsável · status'},
  {k:'soa', l:'Declaração de Aplicabilidade (SoA) — observações (Anexo A)', ph:'controles aplicáveis/justificativas além dos já cobertos pelo app'}
];
/* O quadro diz o estado de HOJE, conferido contra docs/VALIDACAO-SISTEMA.md
   (v2.0, 11/10/2026). "parcial" aponta para uma lacuna da §10 de lá. */
var _ISMS_MAPA=[
  ['ALCOA+ · Atribuível','Login individual; o servidor confere o autor de cada gravação','ok'],
  ['ALCOA+ · Contemporâneo','Hora do servidor no histórico e nos eventos; o carimbo por célula usa o relógio do aparelho (L5)','parcial'],
  ['ALCOA+ · Original','Versão anterior de cada gravação guardada no servidor, só por acréscimo','ok'],
  ['ALCOA+ · Exato','Dado assinado: motivo + de→para + evento; a assinatura antiga deixa de conferir','ok'],
  ['NIT-038 · Trilha de auditoria','Histórico e eventos imutáveis no servidor, mas escritos pelo app (L2); 5 tipos de evento (L3)','parcial'],
  ['NIT-038 · Assinatura eletrônica','SHA-256 do conteúdo + nome + significado + data; avaliação assina sem senha (L4)','parcial'],
  ['ISO A.5.15/8.2 · Controle de acesso','Cadastro, janela e papéis impostos pelo banco; correção de dado assinado conferida só pela tela (L1)','ok'],
  ['ISO A.8.15 · Logs','Histórico e eventos só por acréscimo, com hora do servidor','ok'],
  ['ISO A.8.13 · Backup','Histórico no servidor + cofre no aparelho + export + cópia diária cifrada fora do Firebase (L6, mitigada)','parcial'],
  ['ISO A.8.24 · Criptografia','HTTPS em trânsito; criptografia em repouso do Google; SHA-256 em assinaturas e eventos','ok'],
  ['NIT-038 · Validação IQ/OQ/PQ','docs/VALIDACAO-SISTEMA.md (v2.0) — pronta para executar (L10)','doc']
];
function openComplianceISMS(){
  if(typeof isAdmin!=='function'||!isAdmin()){
    alert('A configuração de conformidade (ISMS) só abre para a conta do administrador.');
    return;
  }
  ensureISMS(); var m=data.__isms;
  var ovl=document.getElementById('ismsOvl');
  if(!ovl){ ovl=document.createElement('div'); ovl.id='ismsOvl'; ovl.style.cssText='position:fixed;inset:0;z-index:3500;background:rgba(0,0,0,.66);display:flex;align-items:flex-start;justify-content:center;padding:16px 10px;overflow-y:auto;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)'; ovl.onclick=function(e){ if(e.target===ovl) ovl.style.display='none'; }; document.body.appendChild(ovl); }
  ovl.style.display='flex';
  function chip(s){ var c=s==='ok'?'var(--ag-ok-bg);color:var(--ag-ok);border-color:var(--ag-ok-line)':(s==='parcial'?'var(--ag-warn-bg);color:var(--ag-warn);border-color:var(--ag-warn-line)':'var(--ag-info-bg);color:var(--ag-info);border-color:var(--ag-info-line)'); var t=s==='ok'?'✓':(s==='parcial'?'parcial':'doc'); return '<span style="font-size:9px;font-weight:800;padding:2px 6px;border-radius:6px;border:1px solid;background:'+c+'">'+t+'</span>'; }
  var mapa=_ISMS_MAPA.map(function(r){ return '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid var(--gp-line,#1f2c22)"><div style="min-width:0"><div style="font-size:11px;color:var(--text);font-weight:700">'+esc(r[0])+'</div><div style="font-size:10px;color:var(--text-2)">'+esc(r[1])+'</div></div>'+chip(r[2])+'</div>'; }).join('');
  var campos=_ISMS_FIELDS.map(function(f){ var big=(['riscos','incidentes','politica','soa','treinamento'].indexOf(f.k)>=0); var v=esc(m[f.k]||'');
    return '<label style="display:block;margin-top:10px"><span style="font-size:11px;font-weight:700;color:var(--text)">'+esc(f.l)+'</span>'+
      (big? '<textarea id="isms_'+f.k+'" rows="3" class="delpwd-inp" style="width:100%;box-sizing:border-box;margin-top:4px;font-size:12px;resize:vertical" placeholder="'+esc(f.ph)+'">'+v+'</textarea>'
          : '<input id="isms_'+f.k+'" class="delpwd-inp" style="width:100%;box-sizing:border-box;margin-top:4px;font-size:12px" placeholder="'+esc(f.ph)+'" value="'+v+'">')+
    '</label>'; }).join('');
  ovl.innerHTML='<div style="background:var(--surface);border:1px solid var(--border);border-radius:16px;max-width:600px;width:100%;padding:18px;box-sizing:border-box;color:var(--text);font:13px system-ui,sans-serif;margin:10px auto;box-shadow:0 20px 60px rgba(0,0,0,.7)">'+
    '<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:var(--text);font-size:15px">Conformidade BPL/GLP &amp; ISO/IEC 27001 — ISMS</b><button onclick="document.getElementById(\'ismsOvl\').style.display=\'none\'" style="background:none;border:none;color:var(--text-2);font-size:18px;cursor:pointer">✕</button></div>'+
    '<div style="font-size:10px;color:var(--text-2);margin-top:3px;line-height:1.5">Alinhado a OECD Nº 17/22 (ALCOA+) e ISO 27001:2022. Detalhes em <b>docs/conformidade/</b> e <b>docs/VALIDACAO-SISTEMA.md</b>; L1–L10 são as lacunas listadas na validação (§10).</div>'+
    '<div style="margin-top:12px;border:1px solid var(--border);border-radius:10px;padding:10px;background:var(--surface-2)"><div style="font-weight:800;color:var(--text);margin-bottom:4px;font-size:12px">Mapa de controles (técnicos — no app)</div>'+mapa+'</div>'+
    '<div style="margin-top:14px;font-weight:800;color:var(--text);font-size:12px">ISMS do laboratório — preencha (sincroniza + entra no backup)</div>'+
    campos+
    '<div style="display:flex;gap:8px;margin-top:14px"><button onclick="saveISMS()" style="flex:1;background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:9px;padding:11px;font-weight:800;cursor:pointer">Salvar ISMS</button>'+
      '<button onclick="exportISMS()" style="background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:9px;padding:11px 14px;font-weight:700;cursor:pointer">Exportar (.md)</button></div>'+
  '</div>';
}
function saveISMS(){
  if(typeof isAdmin!=='function'||!isAdmin()){
    if(typeof _stxToast==='function') _stxToast('Apenas o administrador pode alterar o ISMS.');
    return;
  }
  ensureISMS();
  _ISMS_FIELDS.forEach(function(f){ var el=document.getElementById('isms_'+f.k); if(el) data.__isms[f.k]=el.value; });
  data.__isms._updatedAt=new Date().toISOString(); data.__isms._updatedBy=(typeof _currentUserName==='function'?_currentUserName():'');
  data.__isms._ts=_agoraTS(data.__isms._ts); /* sem a hora, a segunda edição voltava ao texto da primeira */
  save(); if(typeof setUnsavedChanges==='function')setUnsavedChanges(true); if(typeof cloudSave==='function'){ try{ cloudSave(); }catch(e){} }
  if(typeof _stxToast==='function') _stxToast('ISMS salvo — aguarde "salvo na nuvem".');
}
function exportISMS(){
  try{ ensureISMS(); var m=data.__isms;
    var md='# ISMS do Laboratório — Agracta\n\nExportado: '+new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})+'  ·  por: '+esc(m._updatedBy||'')+'\n';
    _ISMS_FIELDS.forEach(function(f){ md+='\n## '+f.l+'\n\n'+(m[f.k]||'_[não preenchido]_')+'\n'; });
    md+='\n---\n## Mapa de controles técnicos (app)\n\n| Controle | No app | Status |\n|---|---|---|\n';
    _ISMS_MAPA.forEach(function(r){ md+='| '+r[0]+' | '+r[1]+' | '+(r[2]==='ok'?'✓':r[2])+' |\n'; });
    var blob=new Blob([md],{type:'text/markdown'}); var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='agracta-ISMS-'+new Date().toISOString().slice(0,10)+'.md'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){try{URL.revokeObjectURL(a.href);}catch(_){}} ,2000);
    if(typeof _stxToast==='function')_stxToast('ISMS exportado (.md)');
  }catch(e){ if(typeof _stxToast==='function')_stxToast('Falha ao exportar: '+e.message); }
}
function openAdminPanel(){
  ensureConfig();
  if(isAdmin()){
    window._adminUnlocked = true;
    showAdminDashboard();
    return;
  }
  /* Sem senha: o painel é da conta do administrador. Quem não é ela recebe o
     motivo, não uma porta que só parece aberta (o banco recusaria de todo modo). */
  var u=window._authUser, email=u&&typeof u.email==='string'?u.email.trim():'';
  alert('O Painel do Administrador abre só para a conta do administrador.\n\n'+
    (email ? 'Você entrou como '+email+'. ' : 'Você não entrou com nenhuma conta. ')+
    'Saia e entre com a conta do administrador para usar o painel.');
}

function showAdminDashboard(){
  ensureConfig();
  var modal=document.getElementById('adminDashboardModal');
  if(!modal){
    modal=document.createElement('div');
    modal.id='adminDashboardModal';
    modal.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:3300;display:flex;align-items:flex-start;justify-content:center;padding:20px 12px;overflow-y:auto;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)';
    modal.onclick=function(e){ if(e.target===modal) closeAdminDashboard(); };
    document.body.appendChild(modal);
  }
  modal.style.display='flex';
  renderAdminDashboard();
}

function closeAdminDashboard(){
  var m=document.getElementById('adminDashboardModal');
  if(m) m.style.display='none';
}

function renderAdminDashboard(){
  ensureConfig();
  var m=document.getElementById('adminDashboardModal');
  if(!m) return;
  
  var conf = data.__config;

  /* Caixa de credenciais recém-criadas (sobrevive ao re-render) */
  var ac = window._ultimoAcessoCriado;
  var credsHtml = ac ? ('<div style="margin-top:12px;border:1px solid var(--border);border-radius:10px;padding:10px;background:var(--surface-2);text-align:left">'+
    '<div style="font-weight:800;color:var(--text);margin-bottom:4px">✓ Acesso '+(ac.criado?'criado':'redefinido')+' &mdash; passe ao técnico</div>'+
    '<div style="font-size:12px;color:var(--text);line-height:1.7">E-mail: <b>'+esc(ac.email)+'</b><br>Senha: <b style="font-family:monospace;font-size:13px;letter-spacing:.5px">'+esc(ac.senha)+'</b></div>'+
    '<div style="display:flex;gap:6px;margin-top:8px">'+
      '<button onclick="_copiarCreds()" style="flex:1;background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:7px;padding:7px;font-weight:700;font-size:12px;cursor:pointer">Copiar credenciais</button>'+
      '<button onclick="window._ultimoAcessoCriado=null;renderAdminDashboard()" style="background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:7px;padding:7px 12px;font-size:12px;cursor:pointer">Ok</button>'+
    '</div>'+
    '<div style="font-size:10px;color:var(--text-2);margin-top:6px">O técnico entra em www.agracta.com.br com esse e-mail e senha.</div>'+
  '</div>') : '';

  m.innerHTML = '<div style="background:var(--surface);border:1px solid var(--border);border-radius:16px;max-width:460px;width:100%;padding:20px;box-sizing:border-box;color:var(--text);font:13px system-ui,sans-serif;margin:12px auto;box-shadow:0 20px 60px rgba(0,0,0,.7);position:relative">'+
    '<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:var(--text);font-size:15px">Painel do Administrador (Agracta)</b><button onclick="closeAdminDashboard()" style="background:none;border:none;color:var(--text-2);font-size:18px;cursor:pointer">✕</button></div>'+
    '<div style="font-size:11px;color:var(--text-2);margin-top:4px">Controle de acesso BPL para sincronização de dados.</div>'+
    /* Quem assina. O administrador nunca passa pela criação de técnico, então
       seu nome não estava em lugar nenhum e a trilha registrava "Administrador"
       ou o e-mail cru — inútil numa auditoria. Aqui ele declara como assina. */
    '<div style="margin-top:14px;border:1px solid var(--border);border-radius:10px;padding:10px;background:var(--surface-2);text-align:left">'+
      '<div style="font-weight:700;color:var(--text);margin-bottom:6px">Como você assina</div>'+
      '<div style="font-size:12px;color:var(--text);line-height:1.6">Trilha BPL e rubrica saem como:<br><b style="font-size:13px">'+esc(_currentUserName())+'</b></div>'+
      '<button onclick="definirMeuNome()" style="margin-top:8px;width:100%;background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:7px;padding:8px;font-weight:700;font-size:12px;cursor:pointer">Mudar o nome da assinatura</button>'+
      '<div style="font-size:10px;color:var(--text-2);margin-top:6px">Use o formato do relatório — ex.: Sobrenome, N. N. — CRBio-00. Vale para as PRÓXIMAS assinaturas; o que já foi assinado não muda, por exigência de BPL.</div>'+
    '</div>'+
    credsHtml+

    '<div style="margin-top:14px;text-align:left">'+
      '<b style="color:var(--text)">Técnicos (contas Firebase)</b>'+
      '<div style="font-size:10px;color:var(--text-2);margin-top:2px">Nome vinculado ao e-mail para a auditoria BPL (quem avaliou/aplicou). Editável.</div>'+
      '<div id="admPerfisList" style="max-height:230px;overflow-y:auto;margin-top:6px;border:1px solid var(--border);border-radius:10px;padding:8px;background:var(--surface-2)">'+
        '<div style="color:var(--text-2);font-size:12px;text-align:center;padding:8px">Carregando contas…</div>'+
      '</div>'+
    '</div>'+
    
    '<div style="margin-top:12px;border:1px solid var(--border);border-radius:10px;padding:10px;background:var(--surface-2);text-align:left">'+
      '<div style="font-weight:700;color:var(--text);margin-bottom:6px">Autorizar novo técnico</div>'+
      '<div style="font-size:10px;color:var(--text-2);line-height:1.45;margin-bottom:8px;background:var(--surface-2);border:1px solid var(--gp-line,#1f2c22);border-radius:8px;padding:7px 8px">Cria o <b>login</b> no Firebase e libera o técnico no Agracta. Se o e-mail já existir, o acesso é reativado; use <b>redefinir senha</b> para enviar um link ao técnico.</div>'+
      '<div style="display:flex;gap:6px">'+
        '<input id="addUsrEmail" class="delpwd-inp" style="padding:8px;font-size:12px;flex:1" type="email" placeholder="E-mail" autocomplete="off" autocapitalize="none">'+
        '<input id="addUsrNome" class="delpwd-inp" style="padding:8px;font-size:12px;flex:1" type="text" placeholder="Nome do técnico" autocomplete="off">'+
      '</div>'+
      '<div style="display:flex;gap:6px;margin-top:6px">'+
        '<input id="addUsrSenha" class="delpwd-inp" style="padding:8px;font-size:12px;flex:1" type="text" placeholder="Senha (vazio = gerar)" autocomplete="off" autocapitalize="none">'+
        '<button onclick="adminGenSenha()" style="background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:0 12px;font-weight:700;font-size:12px;cursor:pointer">Gerar</button>'+
      '</div>'+
      '<div id="addUsrMsg" style="font-size:11px;margin-top:7px;min-height:14px;color:var(--ag-err)"></div>'+
      '<button id="addUsrBtn" onclick="criarAcessoTecnico()" style="width:100%;background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:8px;padding:10px;font-weight:800;margin-top:4px;cursor:pointer">Criar acesso do técnico</button>'+
      '<button onclick="addAllowedUser()" style="width:100%;background:transparent;color:var(--gp-text-2,#6f8f76);border:none;padding:6px;font-size:10px;cursor:pointer;margin-top:2px;text-decoration:underline">só registrar na lista (sem criar login)</button>'+
    '</div>'+
    
    '<div style="margin-top:14px"><button onclick="closeAdminDashboard()" style="width:100%;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:9px;padding:10px;font-weight:700;cursor:pointer">Fechar e Sair</button></div>'+
  '</div>';
  if(typeof _carregarPerfis==='function') _carregarPerfis();
}

/* ===== Contas de técnico: Firebase Auth + roster de membros ===== */
function _genSenhaTec(){ var cs='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789',s=''; for(var i=0;i<10;i++)s+=cs.charAt(Math.floor(Math.random()*cs.length)); return s; }
function adminGenSenha(){ var i=document.getElementById('addUsrSenha'); if(i){ i.value=_genSenhaTec(); i.focus(); } }
function _adminMsg(t,erro){ var e=document.getElementById('addUsrMsg'); if(e){ e.textContent=t||''; e.style.color=erro?'#ff8a8a':'#37d684'; } }
function _copiarCreds(){ var ac=window._ultimoAcessoCriado; if(!ac)return; var t='Agracta — acesso\nSite: https://www.agracta.com.br\nE-mail: '+ac.email+'\nSenha: '+ac.senha;
  function done(){ if(typeof _stxToast==='function')_stxToast('Credenciais copiadas'); }
  try{ if(navigator.clipboard&&navigator.clipboard.writeText){ navigator.clipboard.writeText(t).then(done,function(){ window.prompt('Copie as credenciais:', t); }); } else { window.prompt('Copie as credenciais:', t); } }catch(e){ window.prompt('Copie as credenciais:', t); } }

function criarAcessoTecnico(){
  if(!isAdmin()){ alert('Só a conta do administrador cria acesso de técnico.'); return; }
  var email=((document.getElementById('addUsrEmail')||{}).value||'').trim().toLowerCase();
  var nome=((document.getElementById('addUsrNome')||{}).value||'').trim();
  var senha=((document.getElementById('addUsrSenha')||{}).value||'').trim();
  if(!email||!nome){ _adminMsg('Preencha o e-mail e o nome do técnico.',true); return; }
  if(senha && senha.length<6){ _adminMsg('A senha precisa de pelo menos 6 caracteres (ou deixe vazio para gerar).',true); return; }
  _invocarCriarTecnico(email, nome, senha, false);
}

function _renderPerfisList(arr, disabledSet){
  var box=document.getElementById('admPerfisList'); if(!box) return;
  box.innerHTML=arr.map(function(p,i){
    var isAdm=p.papel==='admin';
    var off=!isAdm && !!disabledSet[(p.email||'').toLowerCase()];
    var badge='<span style="font-size:9px;font-weight:800;letter-spacing:.5px;padding:2px 6px;border-radius:6px;'+(isAdm?'background:var(--ag-warn-bg);color:var(--ag-warn);border:1px solid var(--ag-warn-line)':'background:var(--ag-ok-bg);color:var(--ag-ok);border:1px solid var(--ag-ok-line)')+'">'+(isAdm?'ADMIN':'TÉCNICO')+'</span>';
    var offBadge= off?'<span style="font-size:9px;font-weight:800;letter-spacing:.5px;padding:2px 6px;border-radius:6px;background:var(--ag-err-bg);color:var(--ag-err);border:1px solid var(--ag-err-line,#6b1f1f);margin-right:6px">Desativado</span>':'';
    return '<div style="border-bottom:1px solid var(--gp-line,#1f2c22);padding:8px 0;'+(off?'opacity:.7':'')+'">'+
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div style="font-size:12px;color:var(--text);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(p.email)+'</div><div style="white-space:nowrap">'+offBadge+badge+'</div></div>'+
      '<div style="display:flex;gap:6px;margin-top:6px">'+
        '<input id="pf_'+i+'" class="delpwd-inp" style="padding:7px;font-size:12px;flex:1" type="text" value="'+esc(p.nome||'')+'" placeholder="Nome completo (auditoria)">'+
        '<button onclick="salvarNomePerfil('+i+')" style="background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:7px;padding:0 12px;font-size:12px;font-weight:700;cursor:pointer">Salvar nome</button>'+
      '</div>'+
      (isAdm?'':'<div style="display:flex;gap:14px;margin-top:6px"><button onclick="redefinirSenhaTecnico('+i+')" style="background:transparent;color:var(--text-2);border:none;padding:0;font-size:10px;cursor:pointer;text-decoration:underline">redefinir senha</button>'+
        '<button onclick="alternarAcessoTecnico('+i+','+(off?'true':'false')+')" style="background:transparent;color:'+(off?'var(--ag-ok)':'#ff9a8a')+';border:none;padding:0;font-size:10px;cursor:pointer;text-decoration:underline">'+(off?'reativar acesso':'desativar acesso')+'</button>'+
        /* Apagar fica por último e em vermelho fechado: é o único daqui que não
           tem volta, e não pode ficar do lado do "desativar" parecendo irmão
           dele. A margem à esquerda o afasta dos outros dois. */
        '<button onclick="apagarContaTecnico('+i+')" style="background:transparent;color:var(--ag-err,#c0392b);border:none;padding:0;font-size:10px;cursor:pointer;text-decoration:underline;margin-left:auto" title="Apaga o cadastro: a pessoa sai da lista e deixa de entrar. Os lançamentos que ela assinou continuam, com o nome e o e-mail dela.">apagar cadastro</button></div>')+
    '</div>';
  }).join('');
}
/* Tira o e-mail do roster local e deixa a lápide, para o merge não trazer de
   volta. Reaproveita a lápide que removeAllowedUser já usa: uma regra só. */
function _esquecerDoRoster(email){
  try{
    ensureConfig();
    var alvo=String(email||'').trim().toLowerCase(); if(!alvo) return;
    var arr=data.__config.allowedUsers||[];
    var antes=arr.length;
    data.__config.allowedUsers=arr.filter(function(u){
      return !(u && String(u.email||'').trim().toLowerCase()===alvo);
    });
    if(!data.__config.delUsers||typeof data.__config.delUsers!=='object') data.__config.delUsers={};
    data.__config.delUsers[alvo]=Date.now();
    if(antes!==data.__config.allowedUsers.length || true){
      save();
      if(typeof cloudSave==='function'){ try{ cloudSave(); }catch(e){} }
    }
  }catch(e){}
}


function addAllowedUser(){
  if(!isAdmin()){ alert('Só a conta do administrador autoriza técnicos.'); return; }
  var email = (document.getElementById('addUsrEmail')||{}).value.trim();
  var nome = (document.getElementById('addUsrNome')||{}).value.trim();
  if(!email || !nome){ alert('Preencha o e-mail e o nome do técnico.'); return; }
  
  ensureConfig();
  var exists = data.__config.allowedUsers.some(function(u){
    return u && typeof u.email === 'string' && u.email.toLowerCase().trim() === email.toLowerCase().trim();
  });
  if(exists){ alert('Este e-mail já está autorizado.'); return; }
  
  try{ if(data.__config.delUsers) delete data.__config.delUsers[email.toLowerCase().trim()]; }catch(e){} /* re-adicionar: limpa lápide antiga */
  data.__config.allowedUsers.push({ email: email, nome: nome, addedAt: Date.now() });
  save(); if(typeof cloudSave==='function'){ try{ cloudSave(); }catch(e){} }
  _stxToast('Técnico ' + nome + ' autorizado — aguarde o selo "salvo na nuvem".');
  renderAdminDashboard();
}

function removeAllowedUser(idx){
  if(!isAdmin()){ alert('Só a conta do administrador remove técnicos.'); return; }
  ensureConfig();
  var users = data.__config.allowedUsers;
  if(idx >= 0 && idx < users.length) {
    var nome = users[idx] ? users[idx].nome : '';
    var remEmail = (users[idx] && typeof users[idx].email==='string') ? users[idx].email.toLowerCase().trim() : '';
    if(remEmail){ if(!data.__config.delUsers||typeof data.__config.delUsers!=='object') data.__config.delUsers={}; data.__config.delUsers[remEmail]=Date.now(); } /* lápide: não ressuscita no merge */
    users.splice(idx, 1);
    save(); if(typeof cloudSave==='function'){ try{ cloudSave(); }catch(e){} }
    _stxToast('Técnico ' + nome + ' removido — aguarde "salvo na nuvem".');
    renderAdminDashboard();
  }
}
