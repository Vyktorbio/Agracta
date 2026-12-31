/* AGRACTA — TRILHA BPL DO ESTUDO E DA AVALIAÇÃO
 *
 * Tirado do app.js na versão 505, sem mudar o corpo de nenhuma função.
 * Aqui mora a trilha: gravar uma ação na trilha do estudo (append-only,
 * com de -> para e motivo), o estado de quando o editor da avaliação abriu
 * (a base), guardado também no aparelho com a aba que o abriu, a
 * recuperação do que ficou pendente depois de uma queda, o resumo do que
 * mudou, reabrir uma avaliação assinada com motivo e o histórico do estudo
 * na tela.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções, a chave do
 * aparelho, a identificação desta aba e variáveis vazias; não lê o
 * aparelho. Os ouvintes de sair e voltar à página continuam no app.js.
 */

/* Trilha BPL: além de quem/quando/ação, aceita extra (mudancas de→para, motivo). Append-only. */
/* Ações gravadas com chave técnica ("aplicacao.memoriaCalculo") aparecem com
   nome de gente. O que fica gravado não muda: a trilha é o registro. */
var TRILHA_ACAO_ROTULO={'aplicacao.memoriaCalculo':'Memória de cálculo','gestao.tarefa':'Tarefa','gestao.atribuir':'Atribuição de tarefa','gestao.responsavel':'Responsável do estudo','graus_dia_base':'Base dos graus-dia',
  'agenda.dispensar':'Lembrete dispensado','agenda.restaurar':'Lembrete restaurado','tratamento.item':'Item do tratamento',
  'parcela_perdida':'Parcela perdida','parcela_recuperada':'Parcela recuperada','chuva_pos_aplicacao':'Chuva após aplicação',
  'integrações.registro':'Integração'};
/* As ações gravadas antigas vêm em caixa de título ("Edição de Avaliação"); na tela, minúscula depois da primeira palavra, como o resto do app. O registro gravado não muda. */
function _trilhaAcaoRotulo(a){ var r=TRILHA_ACAO_ROTULO[a]||a||''; return String(r).replace(/ (de|da|do) (Avaliação|Aplicação|Plantio|Colheita|Estudo|Quadra|Parcela)\b/g,function(m,p,w){return ' '+p+' '+w.toLowerCase();}); }
function logStudyAuditInObject(study, action, details, extra) {
  if(!study) return;
  if(!Array.isArray(study.audit)) study.audit = [];
  /* `user` é o NOME (é o que vira rubrica); `por` é o e-mail, identificador
     técnico ao lado. Nunca o e-mail no lugar do nome. Sem nome conhecido fica
     "Não identificado" — que é a verdade, e não um e-mail disfarçado de pessoa. */
  var _email = (typeof _authUser !== 'undefined' && _authUser && _authUser.email) ? _authUser.email : null;
  /* Hora corrigida pelo servidor, a mesma da sincronização: com o relógio do
     aparelho errado, a reabertura saía "antes" da finalização e o estudo
     voltava a fechar nos outros aparelhos. Entre finalizar e reabrir, o ato novo
     vem sempre depois do anterior que este aparelho conhece. */
  var _dev=Date.now(), _ts=(typeof _agoraTS==='function')?_agoraTS():_dev, _iso=new Date(_ts).toISOString();
  if(action==='Finalização do Estudo'||action==='Reabertura do Estudo'){
    study.audit.forEach(function(e){ if(e&&(e.action==='Finalização do Estudo'||e.action==='Reabertura do Estudo')) _ts=Math.max(_ts,(Number(e.ts)||0)+1); });
  }
  var entry = {
    ts: _ts,
    iso: _iso,
    fuso: AGRACTA_TIME_ZONE,
    user: (String(_currentUserName()||'').trim() || 'Não identificado'),
    por: _email,
    autenticado: !!_email,
    action: action,
    details: details
  };
  if(extra && typeof extra==='object'){ for(var k in extra){ if(extra[k]!=null) entry[k]=extra[k]; } }
  if(Math.abs(_ts-_dev)>60000) entry.horaAparelho=new Date(_dev).toISOString();
  study.audit.push(entry);
}
/* Diferenças célula a célula (de→para) entre duas grades de notas — p/ a trilha */
function _avDiffCells(oldN, newN){
  oldN=oldN||{}; newN=newN||{}; var out=[], rows={};
  Object.keys(oldN).forEach(function(r){rows[r]=1;}); Object.keys(newN).forEach(function(r){rows[r]=1;});
  Object.keys(rows).forEach(function(r){
    var o=oldN[r]||{}, n=newN[r]||{}, cols={};
    Object.keys(o).forEach(function(c){cols[c]=1;}); Object.keys(n).forEach(function(c){cols[c]=1;});
    Object.keys(cols).forEach(function(c){
      var ov=(o[c]==null?'':String(o[c])), nv=(n[c]==null?'':String(n[c]));
      if(ov!==nv) out.push({parcela:r, variavel:c, de:ov, para:nv});
    });
  });
  return out;
}
/* O "ANTES" DA TRILHA É TIRADO AO ABRIR, NÃO AO SALVAR.
   A gravação automática (_avPersistNow) escreve notas, BBCH, tipo e observação
   na avaliação a cada lançamento. Comparar no Salvar era comparar o dado com
   ele mesmo: a trilha dizia "Nenhuma alteração de conteúdo" depois de 96 notas,
   e a correção de uma avaliação assinada (3,6 -> 9,9) ficava sem de->para e sem
   evento formal. _avBase guarda o estado de quando o editor abriu; o Salvar e o
   fechar sem salvar comparam contra ele. */
var _avBase=null;
/* A BASE TAMBÉM FICA NO APARELHO. Só em memória, ela sumia numa recarga, numa
   queda do app ou na bateria acabando — e o que a gravação automática já tinha
   posto na avaliação nunca entrava na trilha (uso real 14/12/2026: 6 notas
   lançadas antes de recarregar ficaram fora do histórico). Agora cada base é
   guardada por avaliação, com a aba que a abriu; na próxima abertura do app
   (ou da mesma avaliação) o que ficou pendente entra na trilha, em nome de
   quem lançou. Uma aba viva renova o "vivo" enquanto edita; a que fecha marca
   "fechada" — assim outra aba aberta não registra a edição de uma colega. */
var _AV_TRILHA_KEY='agracta-av-trilha-pendente';
var _avAba=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
var _AV_TRILHA_VIVO_MS=90000;
function _avPendLer(){
  try{ var o=JSON.parse(localStorage.getItem(_AV_TRILHA_KEY)||'{}'); return (o&&typeof o==='object'&&!Array.isArray(o))?o:{}; }catch(e){ return {}; }
}
function _avPendGravar(o){
  try{ if(Object.keys(o).length) localStorage.setItem(_AV_TRILHA_KEY, JSON.stringify(o)); else localStorage.removeItem(_AV_TRILHA_KEY); }catch(e){}
}
function _avBaseGuardar(b){
  if(!b||!b.avid) return;
  var o=_avPendLer(), em=(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'';
  var reab=(_avReopen && _avReopen.avid===b.avid)?_avReopen:null;
  o[b.avid]={ base:b, aba:_avAba, vivo:Date.now(), fechada:false,
              user:String(_currentUserName()||'').trim(), por:em||null, reab:reab };
  _avPendGravar(o);
}
function _avBaseSoltar(avid){
  var o=_avPendLer();
  if(o[avid] && o[avid].aba===_avAba){ delete o[avid]; _avPendGravar(o); }
}
/* Esta aba ainda edita: renova o "vivo" (ou desfaz o "fechada" de uma volta do
   segundo plano). */
function _avPendMarcar(fechada){
  var o=_avPendLer(), mudou=false;
  Object.keys(o).forEach(function(k){ var e=o[k]; if(e&&e.aba===_avAba){ e.vivo=Date.now(); e.fechada=!!fechada; mudou=true; } });
  if(mudou) _avPendGravar(o);
}
/* Registra na trilha as edições que outra sessão deste aparelho deixou sem
   registro. soAvid: a avaliação que está abrindo agora — a pendência dela é
   resolvida antes, mesmo que a outra aba pareça viva (é o app reaberto logo
   depois de ser fechado à força), para a nova base não engolir o que veio
   antes. */
function _avTrilhaRecuperar(soAvid){
  var o=_avPendLer(), agora=Date.now(), n=0;
  Object.keys(o).forEach(function(avid){
    var e=o[avid];
    if(!e||!e.base){ delete o[avid]; _avPendGravar(o); return; }
    if(e.aba===_avAba) return;
    if(!(e.fechada || (agora-(e.vivo||0))>_AV_TRILHA_VIVO_MS || avid===soAvid)) return;
    delete o[avid]; _avPendGravar(o); /* sai antes: um erro aqui não repete a entrada */
    try{ if(_avTrilhaPendente(e.base, e)) n++; }catch(_e){}
  });
  return n;
}

function _avBaseDe(av, nova, qid, sid){
  function cl(x){ return x==null?x:JSON.parse(JSON.stringify(x)); }
  return { avid:av.id, qid:qid, sid:sid, nova:!!nova,
           data:av.data, hora:av.hora||'', tipo:av.tipo, bbch:av.bbch, obs:av.obs,
           momento:av.momento?(av.momento.valor+' '+av.momento.unidade):'',
           notas:cl(av.notas||{}), bruto:cl(av.bruto||{}), variaveis:cl(av.variaveis||[]),
           varcfg:cl(av.varcfg||{}), tipos:cl(av.tipos||{}),
           /* Leitura dupla: a base de cada avaliador. A trilha compara o que A
              digitou com o que A tinha, e o de B com o de B. Comparando com a
              média, a primeira leitura de B aparecia como "correção" de um
              valor que era de A, e a tela de motivo mostrava a B a leitura de A. */
           porLeitor:(typeof avDupla==='function' && avDupla(av) && av.avaliadores)
             ? { A:{notas:cl((av.avaliadores.A||{}).notas||{}), bruto:cl((av.avaliadores.A||{}).bruto||{})},
                 B:{notas:cl((av.avaliadores.B||{}).notas||{}), bruto:cl((av.avaliadores.B||{}).bruto||{})} }
             : null };
}
/* Correção de nota (valor antes não vazio) entra toda na trilha; o corte de 80
   valia para tudo, e numa correção de 96 notas 16 ficavam sem antes e depois
   (testes de estatística 26/12, item 25). Lançamento novo segue limitado. */
function _avMudancasTrilha(mud){
  if(!mud||!mud.length) return null;
  var cor=mud.filter(function(m){ return m&&String(m.de==null?'':m.de)!==''; });
  var nov=mud.filter(function(m){ return !(m&&String(m.de==null?'':m.de)!==''); });
  return cor.concat(nov.slice(0,Math.max(0,80-cor.length)));
}
function _avValorBR(v){ v=(v==null?'':String(v)); return v===''?'(vazio)':v.replace('.',','); }
/* Pares parcela/variável cujo dado bruto (subamostras, n/N) mudou. A média em
   notas costuma mudar junto; isto pega o que ela esconde (mesma média). */
function _avDiffBruto(oldB, newB){
  oldB=oldB||{}; newB=newB||{}; var n=0, rows={};
  Object.keys(oldB).forEach(function(r){rows[r]=1;}); Object.keys(newB).forEach(function(r){rows[r]=1;});
  Object.keys(rows).forEach(function(r){
    var o=oldB[r]||{}, w=newB[r]||{}, cols={};
    Object.keys(o).forEach(function(c){cols[c]=1;}); Object.keys(w).forEach(function(c){cols[c]=1;});
    Object.keys(cols).forEach(function(c){ if(JSON.stringify(o[c]==null?null:o[c])!==JSON.stringify(w[c]==null?null:w[c])) n++; });
  });
  return n;
}
/* Antes e depois das subamostras e do n/N, célula a célula (testes de
   estatística 26/12, item 36): a linha só dizia "Subamostras: 2 alterações". */
function _avDiffBrutoLista(oldB, newB){
  oldB=oldB||{}; newB=newB||{}; var out=[], rows={};
  Object.keys(oldB).forEach(function(r){rows[r]=1;}); Object.keys(newB).forEach(function(r){rows[r]=1;});
  Object.keys(rows).sort().forEach(function(r){
    var o=oldB[r]||{}, w=newB[r]||{}, cols={};
    Object.keys(o).forEach(function(c){cols[c]=1;}); Object.keys(w).forEach(function(c){cols[c]=1;});
    Object.keys(cols).forEach(function(c){
      var a=o[c]||{}, b=w[c]||{}; if(typeof a!=='object'||typeof b!=='object') return;
      var ks={}; Object.keys(a).forEach(function(k){ks[k]=1;}); Object.keys(b).forEach(function(k){ks[k]=1;});
      Object.keys(ks).forEach(function(k){
        if(Array.isArray(a[k])||Array.isArray(b[k])){ var la=a[k]||[], lb=b[k]||[];
          for(var i=0;i<Math.max(la.length,lb.length);i++){ var x=la[i]==null?'':String(la[i]), y=lb[i]==null?'':String(lb[i]);
            if(x!==y) out.push({parcela:r, variavel:c, campo:'subamostra '+(i+1), de:x, para:y}); } }
        else { var x2=a[k]==null?'':String(a[k]), y2=b[k]==null?'':String(b[k]);
          if(x2!==y2) out.push({parcela:r, variavel:c, campo:(/^s\d+$/.test(k)?('subamostra '+(parseInt(k.slice(1),10)+1)):k), de:x2, para:y2}); }
      });
    });
  });
  return out;
}
/* N padrão, escala e tipo da coluna: antes e depois (item 36). */
function _avDiffColunas(base, av){
  if(!base||!base.varcfg) return [];
  var out=[], vs=av.variaveis||[], NOMES={N:'N',escalaMin:'escala mín.',escalaMax:'escala máx.',sub:'subamostras',unidade:'unidade',tipo:'tipo'};
  vs.forEach(function(v){
    var a=Object.assign({}, base.varcfg[v]||{}), b=Object.assign({}, (av.varcfg||{})[v]||{});
    if(base.tipos&&base.tipos[v]!=null) a.tipo=a.tipo||base.tipos[v];
    if(av.tipos&&av.tipos[v]!=null) b.tipo=b.tipo||av.tipos[v];
    Object.keys(NOMES).forEach(function(k){ var x=a[k]==null?'':String(a[k]), y=b[k]==null?'':String(b[k]);
      if(x!==y && !(base.variaveis&&base.variaveis.indexOf(v)<0)) out.push(v+' ('+NOMES[k]+'): '+_avValorBR(x)+' -> '+_avValorBR(y)); });
  });
  return out;
}
/* O que a trilha diz de uma avaliação, comparada com a base. Puro: não grava. */
/* Dias de atraso da primeira leitura: avaliação com leitura agora, sem leitura na
   base e sem motivo de registro tardio. 0 quando não se aplica. */
function _avTardioPendente(base, av){
  try{
    if(!av || (av.registroTardio && av.registroTardio.motivo)) return 0;
    var tem=function(n){ return !!n && Object.keys(n).some(function(r){ var row=n[r]||{}; return Object.keys(row).some(function(v){ return row[v]!=null && String(row[v]).trim()!==''; }); }); };
    if(!tem(av.notas) || (base && !base.nova && tem(base.notas))) return 0;
    var d=String(av.data||''), h=(typeof todayISO==='function')?todayISO():'';
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{4}-\d{2}-\d{2}/.test(h)) return 0;
    var n=Math.round((Date.UTC(+h.slice(0,4),+h.slice(5,7)-1,+h.slice(8,10))-Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10)))/864e5);
    return n>=2?n:0;
  }catch(e){ return 0; }
}
function _avTrilhaResumo(base, av){
  var nova=!!(base&&base.nova);
  var mud, brutoN;
  if(!nova && base && av.avaliadores && typeof avDupla==='function' && avDupla(av)){
    var _pl=base.porLeitor||{ A:{notas:base.notas||{}, bruto:base.bruto||{}}, B:{notas:{}, bruto:{}} };
    mud=[]; brutoN=0;
    ['A','B'].forEach(function(k){
      var bl=_pl[k]||{}, al=av.avaliadores[k]||{};
      _avDiffCells(bl.notas||{}, al.notas||{}).forEach(function(m){ m.leitor=k; mud.push(m); });
      brutoN+=_avDiffBruto(bl.bruto||{}, al.bruto||{});
    });
  }else{
    mud=_avDiffCells(base?base.notas:{}, av.notas);
    brutoN=_avDiffBruto(base?base.bruto:{}, av.bruto);
  }
  var changes=[];
  if(nova){
    var lanc=0, nt=av.notas||{};
    Object.keys(nt).forEach(function(r){ var row=nt[r]||{}; Object.keys(row).forEach(function(c){ if(row[c]!=null && String(row[c])!=='') lanc++; }); });
    changes.push('AV registrada para a data '+(isoToBR(av.data)||av.data)+(av.tipo?' ('+av.tipo+')':'')+(av.bbch?' [BBCH '+av.bbch+']':''));
    changes.push(lanc+' '+_nP(lanc,'valor lançado','valores lançados')+'');
    return { acao:'Registro de Avaliação', details:changes.join(' · '), mudancas:null, total:lanc, mudou:true };
  }
  var nm=av.momento?(av.momento.valor+' '+av.momento.unidade):'';
  if(base.data!==av.data) changes.push('Data: '+(isoToBR(base.data)||base.data||'—')+' → '+(isoToBR(av.data)||av.data||'—'));
  if(base.hora!==undefined && (base.hora||'')!==(av.hora||'')) changes.push('Hora: '+(base.hora||'—')+' → '+(av.hora||'—'));
  if(base.momento!==nm) changes.push('Momento: '+(base.momento||'(pela data)')+' -> '+(nm||'(pela data)'));
  if((base.tipo||'')!==(av.tipo||'')) changes.push('Tipo: '+(base.tipo||'—')+' -> '+(av.tipo||'—'));
  if((base.bbch||'')!==(av.bbch||'')) changes.push('BBCH: '+(base.bbch||'—')+' -> '+(av.bbch||'—'));
  if((base.obs||'')!==(av.obs||'')){ var _cu=function(x){ x=String(x||'').replace(/\s+/g,' ').trim(); return x?('"'+(x.length>60?x.slice(0,60)+'…':x)+'"'):'—'; };
    changes.push('Observação: '+_cu(base.obs)+' -> '+_cu(av.obs)); }
  /* Variável criada ou tirada nesta avaliação (testadores 26/12, E14). */
  if(Array.isArray(base.variaveis)){ var _vb=base.variaveis, _va=av.variaveis||[];
    var _mais=_va.filter(function(v){ return _vb.indexOf(v)<0; }), _menos=_vb.filter(function(v){ return _va.indexOf(v)<0; });
    if(_mais.length) changes.push('Variável nova: '+_mais.join(', '));
    if(_menos.length) changes.push('Variável tirada: '+_menos.join(', ')); }
  if(mud.length){
    /* Razão n/N: a linha dizia só o % ("∅ → 95"), sem o 19/20 lido (testadores 26/12, C9). */
    var _nN=function(src,m){ var c=src&&src[m.parcela]&&src[m.parcela][m.variavel]; return (c&&c.n!=null&&c.n!==''&&c.N!=null&&c.N!=='')?(' ('+c.n+'/'+c.N+')'):''; };
    var ex=mud.slice(0,3).map(function(m){ return (m.leitor?('['+m.leitor+'] '):'')+m.parcela+' · '+m.variavel+': '+_avValorBR(m.de)+(String(m.de||'')!==''?_nN(base&&base.bruto,m):'')+' -> '+_avValorBR(m.para)+(String(m.para||'')!==''?_nN(av.bruto,m):''); });
    changes.push('Notas: '+mud.length+' '+_nP(mud.length,'célula','células')+' — '+ex.join('; ')+(mud.length>3?'; …':''));
  }
  var _col=_avDiffColunas(base, av);
  if(_col.length) changes.push('Coluna: '+_col.slice(0,4).join('; ')+(_col.length>4?'; …':''));
  if(brutoN){ var _bl=_avDiffBrutoLista(base?base.bruto:{}, av.bruto);
    if(base&&av.avaliadores&&typeof avDupla==='function'&&avDupla(av)){ var _plB=base.porLeitor||{ A:{bruto:base.bruto||{}}, B:{bruto:{}} }; _bl=[]; ['A','B'].forEach(function(k){ _avDiffBrutoLista((_plB[k]||{}).bruto,(av.avaliadores[k]||{}).bruto).forEach(function(x){ x.leitor=k; _bl.push(x); }); }); }
    var _ex=_bl.slice(0,3).map(function(x){ return (x.leitor?('['+x.leitor+'] '):'')+x.parcela+' · '+x.variavel+' · '+x.campo+': '+_avValorBR(x.de)+' -> '+_avValorBR(x.para); });
    changes.push('Dado bruto: '+_bl.length+' '+_nP(_bl.length,'alteração','alterações')+(_ex.length?(' — '+_ex.join('; ')+(_bl.length>3?'; …':'')):'')+(mud.length?'':' (sem mudar a média)')); }
  /* Qual avaliação: com duas ou mais, a linha não dizia (testadores 26/12, E5). */
  var _qual='AV de '+(isoToBR(av.data)||av.data||'sem data')+(nm?' ('+nm+')':'');
  return { acao:'Edição de Avaliação', details:_qual+': '+(changes.length?changes.join(', '):'Nenhuma alteração de conteúdo'),
           mudancas:mud, total:mud.length, mudou:changes.length>0 };
}
/* Editor fechado (ou trocado por outra avaliação) sem tocar em Salvar: a
   gravação automática já pôs o dado na avaliação. Ele entra na trilha do mesmo
   jeito — e, se era uma avaliação ASSINADA reaberta, a assinatura deixa de
   valer, como no Salvar. Sem mudança, não registra nada. */
function _avTrilhaPendente(baseExt, pend){
  var b, _soltou=false;
  if(baseExt){ b=baseExt; }
  else{ b=_avBase; _avBase=null; }
  if(!b) return false;
  /* A base guardada no aparelho só sai quando a linha da trilha sai. Ela saía
     antes do campo de motivo: recarregar com o campo aberto deixava a nota
     corrigida gravada sem linha nenhuma (2ª rodada do Antigravity, QA-01). */
  var _solta=function(){ if(!baseExt && !_soltou){ _soltou=true; try{ _avBaseSoltar(b.avid); }catch(e){} } };
  try{
    var q=data[b.qid], study=q&&(q.estudos||[]).find(function(s){return s.id===b.sid;});
    var av=study&&(study.avaliacoes||[]).find(function(a){return a.id===b.avid;});
    if(!av){ _solta(); return false; }   /* rascunho que nunca chegou a ser gravado */
    var r=_avTrilhaResumo(b, av);
    if(!r.mudou || (b.nova && !r.total)){ _solta(); return false; }
    var reab=pend ? ((pend.reab&&pend.reab.avid===av.id)?pend.reab:null)
                  : ((_avReopen && _avReopen.avid===av.id)?_avReopen:null);
    var _caiu=reab?_avAssinaturaCaiu(av):'';
    if(reab && av.carimbo && av.carimbo.rubrica){ av.carimbo.rubrica=null; av.carimbo.rubricaEm=null; av.carimbo.rubricaPor=null; av.carimbo.rubricaNome=null; av.carimbo.rubricaSignificado=null; av.carimbo.assinatura=null; }
    var _mot=reab?reab.motivo:null, _motPend=0;
    /* Correção de nota já lançada pede motivo também quando a avaliação fecha
       sem Salvar (gravação automática): a entrada das 19:45 da rodada de 21/12
       saiu sem motivo. Edição interrompida (app caiu) não tem a quem perguntar
       e registra a falta. */
    if(!_mot && !b.nova){
      var _corr=(r.mudancas||[]).filter(function(m){ return m && m.de!=null && String(m.de)!==''; });
      if(_corr.length){
        if(pend) _mot='motivo não informado (edição interrompida)';
        else{
          /* Campo do app no lugar do prompt() (validação 23/12): a linha da
             trilha sai quando o motivo chega; fechar sem ele registra a falta. */
          _motPend=_corr.length;
        }
      }
    }
    var extra={ avid:av.id, mudancas:_avMudancasTrilha(r.mudancas), total_mudancas:(r.mudancas?r.mudancas.length:r.total), motivo:_mot };
    var texto='Fechada sem tocar em Salvar (gravação automática): ';
    if(pend){
      /* Quem lançou foi quem abriu o editor, não quem abriu o app agora. */
      texto='Edição interrompida sem Salvar (app recarregado, fechado ou sem bateria; gravação automática): ';
      if(pend.user||pend.por){ extra.user=pend.user||'Não identificado'; extra.por=pend.por||null; extra.autenticado=!!pend.por; }
      if(pend.vivo) extra.interrompidaEm=new Date(pend.vivo).toISOString();
    }
    /* A base só sai do aparelho se a gravação local deu certo: sem espaço, a
       nota fica, e a próxima abertura ainda registra a correção (QA-01). */
    var _grava=function(){
      /* Procura de novo: com o campo de motivo aberto, a sincronização pode ter
         trocado os objetos, e a linha ia para a cópia descartada (603). */
      var stV=((data[b.qid]||{}).estudos||[]).find(function(s){return s&&s.id===b.sid;})||study;
      var avV=(stV.avaliacoes||[]).find(function(a){return a&&a.id===b.avid;})||av;
      /* A reabertura precisa estar à vista na hora da linha: é dela que sai o
         evento formal da correção (eventos-app.js). Ela era limpa antes. */
      var _reabAntes=_avReopen; if(reab) _avReopen=reab;
      try{ logStudyAuditInObject(stV, r.acao, texto+r.details+_caiu, extra); }
      finally{ if(reab) _avReopen=(_reabAntes===reab)?null:_reabAntes; }
      avV._ts=_agoraTS(avV._ts);
      try{ save(); }catch(e){}
      if(typeof window==='undefined' || window._agractaLocalSaveOk!==false) _solta();
      try{ if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }catch(e){} };
    if(reab && !pend) _avReopen=null;
    /* Registro tardio (escolha 2 do Victor, 27/12): a primeira leitura de uma
       avaliação de 2 dias ou mais atrás pede o motivo também quando a
       avaliação fecha sem Salvar. Antes, o × gravava a leitura sem motivo
       (rodada de confirmação 6.4.8, N1). App caído registra a falta. */
    var _tard=_avTardioPendente(b, av);
    if(_tard){
      var _regTard=function(m){
        var stV=((data[b.qid]||{}).estudos||[]).find(function(s){return s&&s.id===b.sid;})||study;
        var avV=(stV.avaliacoes||[]).find(function(a){return a&&a.id===b.avid;})||av;
        avV.registroTardio={motivo:m, em:new Date().toISOString(), dias:_tard, por:(typeof _currentUserName==='function'?_currentUserName():'')};
        try{ logStudyAuditInObject(stV,'Registro tardio de avaliação','AV de '+((typeof isoToBR==='function'&&isoToBR(avV.data))||avV.data)+' lançada '+_tard+' dias depois. Motivo: "'+m+'"',{motivo:m, avid:avV.id}); }catch(e){}
      };
      if(pend || typeof _formulario!=='function') _regTard('motivo não informado'+(pend?' (edição interrompida)':''));
      else if(!_motPend){
        _formulario({titulo:'Registro tardio', sub:'A avaliação é de '+((typeof isoToBR==='function'&&isoToBR(av.data))||av.data)+', '+_tard+' dias atrás. A BPL pede o motivo.',
          ok:'Registrar motivo', semCancelar:true, campos:[{id:'m', rotulo:'Motivo do registro tardio', tipo:'textarea', obrigatorio:true}],
          aoCancelar:function(){ _regTard('motivo não informado'); _grava(); }},
          function(v){ _regTard(String(v.m||'').trim()); _grava(); return ''; });
        return true;
      }
    }
    if(_motPend && typeof _formulario==='function'){
      /* Enquanto o campo espera, a base continua no aparelho: se a página
         recarregar (pagehide marca a aba como fechada), a próxima abertura
         registra a correção como edição interrompida, com "motivo não
         informado", como na queda do app. */
      if(!baseExt){ try{ var _o=_avPendLer(); if(!_o[b.avid]){ _avBaseGuardar(b); _o=_avPendLer(); } if(_o[b.avid]){ _o[b.avid].vivo=Date.now(); _o[b.avid].reab=reab||null; _avPendGravar(_o); } }catch(e){} }
      /* Diz qual nota, como o Salvar já dizia (testadores 26/12, C12). */
      var _exM=(r.mudancas||[]).filter(function(m){ return m&&String(m.de==null?'':m.de)!==''; }).slice(0,4).map(function(m){ return m.parcela+' · '+m.variavel+': '+_avValorBR(m.de)+' → '+_avValorBR(m.para); });
      _formulario({titulo:'Correção de nota', sub:'Correção de '+_motPend+' '+_nP(_motPend,'nota já lançada','notas já lançadas')+' nesta avaliação. Motivo obrigatório (BPL).',
        texto:_exM.length?_exM.join('\n')+(_motPend>_exM.length?'\n…':''):undefined,
        ok:'Registrar motivo', semCancelar:true, campos:[{id:'m', rotulo:'Motivo da correção', tipo:'textarea', obrigatorio:true}],
        aoCancelar:function(){ extra.motivo='motivo não informado'; _grava(); }},
        function(v){ extra.motivo=v.m; _grava(); return ''; });
      return true;
    }
    if(_motPend) extra.motivo='motivo não informado';
    _grava();
    return true;
  }catch(e){ _solta(); return false; }
}
/* Reabrir avaliação ASSINADA p/ editar (BPL: exige motivo, fica na trilha) */
var _avReopen=null;
/* Quem tinha assinado, dito na linha da correção: a assinatura sai da avaliação. */
function _avAssinaturaCaiu(av){
  var c=(av&&av.carimbo)||{}; if(!c.rubrica) return '';
  var a=c.assinatura||{}, em=a.em||c.rubricaEm, q=a.nome||c.rubricaNome||a.por||c.rubricaPor||'não identificado', d='';
  try{ if(em) d=' em '+_agFormatDateTime(new Date(em)); }catch(e){}
  return '. Assinatura de '+q+d+' deixou de valer';
}
function reabrirAvaliacao(aid){
  /* Corrigir a própria avaliação pode ser do técnico; a de outra pessoa pede o
     papel da tabela. Quem assinou é o e-mail do carimbo. */
  var _st=((data[curV]||{}).estudos||[]).find(function(s){return s.id===curSid;})||{};
  var _av=(_st.avaliacoes||[]).find(function(a){return a.id===aid;})||{};
  if(typeof estudoFinalizado==='function' && estudoFinalizado(_st)){ if(typeof _stxToast==='function')_stxToast('Estudo finalizado: reabra o estudo para corrigir a avaliação.'); return; }
  var _ass=window.PapeisCore?PapeisCore.assinanteDe(_av):null;
  var _eu=String((typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'').trim().toLowerCase();
  var _proprio=!!(_ass&&_eu&&_ass===_eu);
  if(!_papelPermite('corrigir',{proprio:_proprio})) return;
  _formulario({titulo:'Editar avaliação assinada', sub:'A assinatura deixa de valer e o motivo fica na trilha BPL.', ok:'Abrir para editar',
    campos:[{id:'m', rotulo:'Motivo da alteração', tipo:'textarea', obrigatorio:true}]},
    function(v){
      _avReopen={ avid:aid, motivo:v.m, by:((typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''), byNome:_currentUserName(), ts:Date.now(), assinante:_ass, proprio:_proprio };
      openStudyEditAvaliacao(aid, null, true);
      return '';
    });
}

function studyAuditHtml(study){
  var s = study;
  var _emCeg = !!(s && typeof AvaliacaoCore !== 'undefined' && AvaliacaoCore.emCegamento &&
    (s.avaliacoes||[]).some(function(a){ return a && a.duplaLeitura && AvaliacaoCore.emCegamento(s, a); }));
  if (_emCeg) {
    return '<div class="sd-section">' +
      '<div class="sd-section-title">Trilha de Auditoria BPL</div>' +
      '<div class="sd-empty" style="color:var(--text-3,#8aa88a)">Trilha oculta durante a leitura dupla em andamento.</div>' +
      '</div>';
  }
  if(!s.audit || !s.audit.length) {
    return '<div class="sd-section">' +
      '<div class="sd-section-title">Trilha de Auditoria BPL</div>' +
      '<div class="sd-empty" style="color:var(--text-3,#8aa88a)">Nenhum registro de auditoria gravado ainda.</div>' +
      '</div>';
  }
  
  var html = '<div class="sd-section">' +
    '<div class="sd-section-title">Trilha de Auditoria BPL</div>' +
    '<div style="background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:12px;padding:12px;max-height:250px;overflow-y:auto;display:flex;flex-direction:column;gap:8px">';
    
  var _rotP=(typeof _parcelaRotulos==='function')?_parcelaRotulos(s):{};
  var _nomeP=function(k){ return Object.prototype.hasOwnProperty.call(_rotP,k)?_rotP[k]:k; };
  s.audit.slice().reverse().forEach(function(entry){
    var dt = new Date(entry.ts);
    var dateStr = isNaN(dt.getTime()) ? '?' : _agFormatDateTime(dt, {day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit'});
    var ident=_identidadeBPL(entry.user,entry.por);
    html += '<div style="border-bottom:1px solid var(--border,#26322b);padding-bottom:6px;font-size:11px;line-height:1.45">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px">' +
        '<span style="color:var(--accent,#37d684);font-weight:700">' + esc(_trilhaAcaoRotulo(entry.action)) + '</span>' +
        '<span style="color:var(--text-3,#7c8a80);font-size:10px">' + dateStr + '</span>' +
      '</div>' +
      '<div style="color:var(--text,#e8efe9);word-break:break-word">' + esc(_trilhaTextoBR(entry.details)) + '</div>' +
      (entry.motivo ? '<div style="color:var(--gp-text-3,#d8b6e6);font-size:10px;margin-top:2px">Motivo: <b>'+esc(entry.motivo)+'</b></div>' : '') +
      ((Array.isArray(entry.mudancas) && entry.mudancas.length) ? '<div style="margin-top:3px;font-size:10px;color:var(--text-2,#9fb1a5);border-left:2px solid var(--border,#26322b);padding-left:6px">'+entry.mudancas.slice(0,12).map(function(m){if(m.obs)return 'Obs alteradas';var _nBR=function(v){return (v!=null&&/^-?\d+\.\d+$/.test(String(v)))?String(v).replace('.',','):v;};var _de=m.campo?_aplValorBR(m.de).replace('(vazio)',''):_nBR(m.de),_pa=m.campo?_aplValorBR(m.para).replace('(vazio)',''):_nBR(m.para);return (m.campo?esc(m.campo):(esc(_nomeP(m.parcela))+'·'+esc(m.variavel)))+': <span style="color:var(--ag-err,#ff9a8a)">'+esc(_de||'∅')+'</span> → <span style="color:var(--marca-tinta,#9fe0b6)">'+esc(_pa||'∅')+'</span>';}).join('<br>')+((entry.total_mudancas&&entry.total_mudancas>12)?('<br>… +'+(entry.total_mudancas-12)+' alterações'):'')+'</div>' : '') +
      '<div style="color:var(--text-2,#9fb1a5);font-size:9px;margin-top:2px;font-style:italic">Por: <b>' + esc(ident.nome) + '</b>' + (ident.email?(' · ID '+esc(ident.email)):'') + '</div>' +
      '</div>';
  });
  
  html += '</div></div>';
  return html;
}
