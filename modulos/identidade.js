/* AGRACTA — QUEM ASSINA (IDENTIDADE BPL)
 *
 * Tirado do app.js na versão 504, sem mudar o corpo de nenhuma função.
 * Aqui mora o nome de quem executa e assina: separar nome de e-mail,
 * achar o nome cadastrado de uma conta, o nome legível do usuário logado
 * (o nome que a pessoa declarou, o roster BPL, o cadastro de membros, o
 * cargo e só por último o e-mail), o nome para a assinatura e a tela de
 * definir o próprio nome.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho.
 */

/* Identidade BPL tem duas colunas diferentes:
     nome  — a pessoa que executou/assinou;
     e-mail — o identificador técnico da conta.

   Dados antigos às vezes gravaram o e-mail dentro do campo de nome. Estes
   auxiliares corrigem apenas a APRESENTAÇÃO/EXPORTAÇÃO, consultando o cadastro
   atual da mesma conta. O registro histórico bruto continua intacto. */
function _identidadeEhEmail(v){
  v=String(v==null?'':v).trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}
function _identidadeNomeValido(v){
  v=String(v==null?'':v).trim();
  var n=v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
  /* Marcadores técnicos antigos não são nomes de pessoas. Rejeitá-los permite
     recuperar o nome real pelo e-mail cadastrado sem alterar o registro bruto. */
  if(!v||_identidadeEhEmail(v)||/^(nao identificado|local\/?offline|offline|administrador|usuario)$/.test(n))return '';
  return v;
}
function _nomeCadastradoPorEmail(email){
  email=String(email||'').toLowerCase().trim();
  if(!_identidadeEhEmail(email)) return '';
  try{
    ensureConfig();
    var cfg=(data&&data.__config)||{};
    var n=_identidadeNomeValido((cfg.nomesPorEmail||{})[email]);
    if(n) return n;
    var au=(typeof _authUser!=='undefined'&&_authUser)||null;
    if(au && String(au.email||'').toLowerCase().trim()===email){
      n=_identidadeNomeValido(au.displayName||au.name); if(n) return n;
    }
    var roster=(cfg.allowedUsers||[]).find(function(u){
      return u&&String(u.email||'').toLowerCase().trim()===email;
    });
    n=_identidadeNomeValido(roster&&roster.nome); if(n) return n;
    var perfil=(window._perfisCache||[]).find(function(p){
      return p&&String(p.email||'').toLowerCase().trim()===email;
    });
    n=_identidadeNomeValido(perfil&&perfil.nome); if(n) return n;
  }catch(e){}
  return '';
}
function _identidadeBPL(nome, email){
  var nomeBruto=String(nome==null?'':nome).trim();
  var idEmail=String(email==null?'':email).toLowerCase().trim();
  if(!_identidadeEhEmail(idEmail)) idEmail='';
  if(_identidadeEhEmail(nomeBruto)){
    if(!idEmail) idEmail=nomeBruto.toLowerCase();
    nomeBruto='';
  }
  /* Se o registro já contém um nome humano, ele é evidência histórica e não é
     reescrito por uma eventual alteração posterior no cadastro. O lookup serve
     apenas para recuperar o nome que faltou nos registros legados. */
  var humano=_identidadeNomeValido(nomeBruto) || _nomeCadastradoPorEmail(idEmail);
  return {nome:(humano||'Não identificado'), email:idEmail};
}

/* Nome legível do usuário logado (perfis/roster/admin) — p/ auditoria e assinatura */
/* QUEM ASSINA. Isto vai para a trilha BPL e para a rubrica das avaliações, então
   tem de ser o NOME da pessoa — "Sobrenome, N. N." —, não o e-mail nem o cargo.

   Antes a ordem falhava para quem mais usa o app: o roster `allowedUsers` só
   ganha nome quando um técnico é CRIADO pelo painel, e o administrador nunca
   passa por ali. Então caía no ramo do adminEmail e a trilha registrava
   "Administrador"; com outro e-mail, registrava o e-mail cru. Nos dois casos, um
   auditor lê a folha e não sabe quem assinou.

   Agora a ordem é: o nome que a PESSOA declarou > o roster BPL local > o perfil
   do cadastro de membros no Firebase > o cargo > o e-mail (último recurso, nunca a primeira escolha). */
function _currentUserName(){
  var email = (typeof _authUser !== 'undefined' && _authUser && _authUser.email) ? _authUser.email : null;
  if(!email){
    /* Sem sessão — o caso normal no talhão. O nome declarado NESTE APARELHO vale:
       a alternativa era gravar "Local/Offline" na rubrica, que não é o nome de
       ninguém. A trilha marca que não houve autenticação (ver `autenticado`). */
    try{ ensureConfig(); return _identidadeNomeValido((data.__config||{}).meuNome); }catch(e){ return ''; }
  }
  var alvo = email.toLowerCase().trim();
  try{
    ensureConfig();
    var cfg = data && data.__config || {};
    var conhecido=_nomeCadastradoPorEmail(alvo);
    if(conhecido) return conhecido;
    var admEmail = 'machadovictorchaves@gmail.com'; /* = isAdmin(); não o adminEmail sincronizado */
    /* Migração segura: o valor legado nasceu no painel do administrador. Nunca o
       oferecemos a um técnico, pois não há como provar a autoria desse campo antigo. */
    var legado = _identidadeNomeValido(cfg.meuNome);
    if(legado && admEmail && alvo === admEmail){
      cfg.nomesPorEmail[alvo] = legado;
      cfg.meuNome = '';
      try{ save(); }catch(_e){}
      return legado;
    }
  }catch(e){}
  /* NUNCA devolver o e-mail: este valor vai para o campo NOME da trilha e para a
     rubrica da avaliação, e rubrica é o nome da pessoa. O e-mail continua sendo
     gravado ao lado, em `por`/`rubricaPor`, como identificador técnico — os dois
     juntos é que fecham a rastreabilidade. Sem nome conhecido, devolve vazio e
     quem for assinar pergunta (ver _nomeParaAssinatura). */
  return '';
}
/* O nome que vai para a trilha e para a rubrica. Se ainda não há nome conhecido,
   PERGUNTA em vez de carimbar e-mail — assinar é ato da pessoa, e um e-mail no
   lugar do nome não é assinatura de ninguém. */
function _nomeParaAssinatura(){
  var n = '';
  try{ n = String(_currentUserName() || '').trim(); }catch(e){}
  if(n) return n;
  try{
    var q = (window.prompt(
      'Antes de registrar, diga como o seu nome deve aparecer na trilha BPL e na rubrica.\n\n' +
      'Use o formato do relatório — ex.: Sobrenome, N. N. — CRBio-00', '') || '').trim();
    if(q){ _gravarNomeAssinatura(q); return q; }
  }catch(e){}
  return 'Não identificado';
}
/* Grava o nome onde ele pertence: preso ao e-mail quando há sessão; no aparelho
   quando o trabalho é offline — que é o caso normal no talhão. */
function _gravarNomeAssinatura(nome){
  nome = String(nome || '').trim(); if(!nome) return;
  try{
    ensureConfig();
    var email = (typeof _authUser !== 'undefined' && _authUser && _authUser.email)
      ? String(_authUser.email).toLowerCase().trim() : '';
    if(email){
      data.__config.nomesPorEmail[email] = nome;
      (data.__config.nomesPorEmailTS ||= {})[email]=_agoraTS();
    }
    else { data.__config.meuNome = nome; }   /* offline: fica no aparelho */
    try{ if(_authUser){ _authUser.displayName = nome; _authUser.name = nome; } }catch(e){}
    save();
    if(typeof cloudSaveSoon === 'function') cloudSaveSoon();
  }catch(e){}
}
/* O nome com que a pessoa assina. É vinculado ao e-mail da sessão e sobe junto
   com a configuração, sem contaminar a identidade de outra pessoa. */
function definirMeuNome(){
  try{ ensureConfig(); }catch(e){}
  var email = (typeof _authUser !== 'undefined' && _authUser && _authUser.email) ? String(_authUser.email).toLowerCase().trim() : '';
  var atual = (data && data.__config && data.__config.nomesPorEmail && data.__config.nomesPorEmail[email]) || _currentUserName() || '';
  /* Formulário do app, não o prompt() do navegador (que some atrás de outra
     aba no celular e não mostra o formato por inteiro). */
  if(typeof _formulario === 'function'){
    _formulario({titulo:'Meu nome e assinatura', sub:'Como o seu nome aparece na trilha BPL e na rubrica das avaliações.', ok:'Salvar',
      campos:[{id:'nome', rotulo:'Nome', obrigatorio:true, valor:atual, placeholder:'Sobrenome, N. N. — CRBio-00', dica:'Use o formato do relatório.'}]},
      function(v){ _definirMeuNomeAplicar(v.nome, email); });
    return;
  }
  var novo = (window.prompt('Como o seu nome deve aparecer na trilha BPL e na rubrica das avaliações?\n\nUse o formato que você usa no relatório — ex.: Sobrenome, N. N. — CRBio-00', atual) || '').trim();
  if(novo === '') return;
  _definirMeuNomeAplicar(novo, email);
}
function _definirMeuNomeAplicar(novo, email){
  var atual=String((typeof _authUser!=='undefined' && _authUser && _authUser.email)||'').toLowerCase().trim();
  if(atual!==email){ alert('A conta mudou. Abra novamente Meu nome e assinatura.'); return; }
  novo = String(novo||'').trim(); if(!novo) return;
  /* Com sessão, o nome fica preso ao e-mail — não contamina outra identidade.
     Sem sessão, fica no aparelho: é assim que quem trabalha offline consegue
     assinar com o próprio nome em vez de "Local/Offline". */
  if(email){
    data.__config.nomesPorEmail[email] = novo;
    (data.__config.nomesPorEmailTS ||= {})[email]=_agoraTS();
    data.__config.meuNome = '';
  }else{
    data.__config.meuNome = novo;
  }
  try{ _authUser.displayName=novo; _authUser.name=novo; }catch(e){}
  try{
    var allowed=data.__config.allowedUsers||[];
    var u=allowed.find(function(x){return x&&x.email&&String(x.email).toLowerCase().trim()===email;});
    if(u)u.nome=novo;
    var p=(window._perfisCache||[]).find(function(x){return x&&x.email&&String(x.email).toLowerCase().trim()===email;});
    if(p)p.nome=novo;
  }catch(e){}
  try{ save(); }catch(e){}
  try{ if(typeof cloudSave === 'function') cloudSave(); }catch(e){}
  try{ if(typeof window._saveOwnDisplayName === 'function') window._saveOwnDisplayName(novo); }catch(e){}
  if(typeof _stxToast === 'function') _stxToast('As próximas assinaturas saem como "' + novo + '"');
  try{ if(typeof renderAdminDashboard === 'function') renderAdminDashboard(); }catch(e){}
}
