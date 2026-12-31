/* AGRACTA — BACKUPS, HISTÓRICO, INTEGRIDADE, ARMAZENAMENTO E EXCEL
 *
 * Tirado do app.js na versão 491, sem mudar o corpo de nenhuma função.
 * Aqui mora a rede de segurança dos dados: os backups locais (o retrato do
 * aparelho tirado antes de cada ação destrutiva, e a restauração), o
 * histórico da nuvem (restaurar versões), o verificador de integridade, o
 * painel de armazenamento do aparelho e o exportar planilha Excel (.xlsx),
 * com a carga sob demanda das bibliotecas, e o exportar e importar o
 * arquivo JSON do aparelho.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e dois estados
 * vazios; não lê o aparelho.
 */

/* ===================== BACKUPS LOCAIS (rede de segurança: snapshot antes de ações destrutivas) ===================== */
/* O RETRATO TEM DE SER O MESMO QUE O EXPORTAR TIRA.
   Este backup e o exportData() guardam a mesma coisa — o estado do aparelho —
   e por isso a lista de campos dos dois tem de ser a mesma. Ela não era: aqui
   faltavam cinco, e o que faltava eram justamente as LÁPIDES DE EXCLUSÃO e as
   NOTAS DE CAMPO.

   A falta das lápides quebrava a própria promessa da tela. Apagar uma quadra
   grava uma lápide (_delQuadras) num localStorage separado do QGEO e do data.
   Como o retrato não guardava a lápide e a restauração não a desfazia, ela
   sobrevivia ao backup — e aí o efeito depende de que quadra é, porque
   quadrasDoLocal só consulta a lápide no SEGUNDO laço:

     - QUADRA DE LABORATÓRIO (sem geometria, só um ponto) mora no `data` e
       entra pelo segundo laço, que respeita a lápide. Restaurar devolvia a
       quadra ao `data` e ela continuava INVISÍVEL. Conferido no navegador:
       antes da correção, `quadrasAtivas()` voltava vazio depois de restaurar.
     - QUADRA DE CAMPO entra pelo primeiro laço, por ter geometria no QGEO, e
       aquele laço não olha a lápide: ela voltava visível. Aqui o estrago não
       era na tela — era que a lápide velha continuava no aparelho e segue no
       pacote que sobe para a nuvem (`_deletedQuadras` em cloudState), dizendo
       "isto foi apagado" sobre algo que acabou de ser restaurado.

   As notas de campo não estavam no retrato nem na restauração, então nota
   apagada antes de restaurar não voltava — e ninguém avisava.

   test_backup_local.js cobra que as duas listas continuem iguais: campo novo
   no exportar tem de entrar aqui junto, senão a rede volta a ter buraco. */
function safetySnap(){
  try{ if(typeof ensureLocais==='function') ensureLocais(); }catch(e){}
  try{ if(typeof ensureCfgTS==='function') ensureCfgTS(); }catch(e){}
  try{ if(typeof ensureItens==='function') ensureItens(); }catch(e){}
  try{ if(typeof ensureNotas==='function') ensureNotas(); }catch(e){}
  /* Imutável: editar o estado vivo depois não pode alterar o retrato. A lista
     explícita também mantém a paridade com exportData verificada no teste. */
  var snap=JSON.parse(JSON.stringify({
    ts:Math.max(Date.now(),(window._lastSafetyTs||0)+1),
    georefts:(typeof GEOREF_TS!=='undefined'?GEOREF_TS:0),
    notas_campo:(typeof NOTAS_CAMPO!=='undefined'?NOTAS_CAMPO:[]),
    _deletedQuadras:(typeof _delQuadras!=='undefined'?_delQuadras:{}),
    _deletedLocais:(typeof _delLocais!=='undefined'?_delLocais:{}),
    _deletedNotas:(typeof _delNotas!=='undefined'?_delNotas:{}),
    data:(typeof data!=='undefined'?data:{}),
    qgeo:(typeof QGEO!=='undefined'?QGEO:null),
    qgeots:(typeof QGEO_TS!=='undefined'?QGEO_TS:null),
    georef:(typeof _geo!=='undefined'?_geo:null),
    locais:(typeof LOCAIS!=='undefined'?LOCAIS:null),
    qlocal:(typeof QLOCAL!=='undefined'?QLOCAL:null),
    qnome:(typeof QNOME!=='undefined'?QNOME:null),
    qnomets:(typeof QNOME_TS!=='undefined'?QNOME_TS:null),
    qlocalts:(typeof QLOCAL_TS!=='undefined'?QLOCAL_TS:null),
    locaists:(typeof LOCAIS_TS!=='undefined'?LOCAIS_TS:null),
    itens:(typeof ITENS!=='undefined'?ITENS:{}),
    itensts:(typeof ITENS_TS!=='undefined'?ITENS_TS:{}),
    _deletedItens:(typeof _delItens!=='undefined'?_delItens:{}),
    equipamentos:(typeof ensureEquip==='function'?ensureEquip():{}),
    equipamentosts:(typeof EQUIP_TS!=='undefined'&&EQUIP_TS?EQUIP_TS:{}),
    _deletedEquipamentos:(typeof _delEquip!=='undefined'?_delEquip:{}),
    tarefas:(typeof ensureTarefas==='function'?ensureTarefas():{}),
    tarefasts:(typeof TAREFAS_TS!=='undefined'&&TAREFAS_TS?TAREFAS_TS:{}),
    randomizacoes:(typeof RZLIB!=='undefined'?RZLIB:[]),
    _deletedRandomizacoes:(typeof _delRZ!=='undefined'?_delRZ:{})
  }));
  (snap.notas_campo||[]).forEach(function(n){
    var foto=typeof _fotoNota==='function'?_fotoNota(n):null;
    if(foto)n.foto=foto;
  });
  window._lastSafetyTs=snap.ts;return snap;
}
/* Completa o retrato com os arquivos locais ainda não carregados na memória.
   Nunca altera a nota ativa nem põe a imagem no caminho da sincronização. */
function _safetySnapshotPhotos(snap){
  var faltam=(snap.notas_campo||[]).filter(function(n){return n&&n.fotoLocal&&!n.foto;});
  var st=typeof _fotosNotasStore==='function'?_fotosNotasStore():null;
  if(!faltam.length||!st)return Promise.resolve(snap);
  return st.todas().then(function(fotos){
    faltam.forEach(function(n){if(fotos[n.id])n.foto=fotos[n.id];});
    return snap;
  });
}
/* Mantém o identificador da restauração dentro do estado salvo: funciona mesmo
   restaurando offline e fechando o app antes de enviar. */
function _markStateRestored(previous,snapshot){
  var gen=Math.max(Date.now(),previous||0,_restoreGeneration({data:data}))+1;
  if(!data.__config)data.__config={};
  data.__config.restoreGeneration=gen;
  /* As lápides do retrato são parte do estado restaurado. Não eliminá-las
     pela presença de um registro antigo, que pode estar apagado de propósito. */
  snapshot=snapshot||{};
  /* Arquivos legados não tinham mapas de exclusão. Só nesses mapas ausentes,
     remova a lápide dos IDs explicitamente trazidos de volta pelo arquivo. */
  if(!Object.prototype.hasOwnProperty.call(snapshot,'_deletedQuadras')){
    Object.keys(snapshot.data||{}).concat(Object.keys(snapshot.qgeo||{})).forEach(function(id){if(id!=='__config')delete _delQuadras[id];});
  }
  if(!Object.prototype.hasOwnProperty.call(snapshot,'_deletedLocais'))Object.keys(snapshot.locais||{}).forEach(function(id){delete _delLocais[id];});
  if(!Object.prototype.hasOwnProperty.call(snapshot,'_deletedNotas'))(snapshot.notas_campo||[]).forEach(function(n){delete _delNotas[n.id];});
  if(!Object.prototype.hasOwnProperty.call(snapshot,'_deletedItens'))Object.keys(snapshot.itens||{}).forEach(function(id){delete _delItens[id];});
  if(typeof _delEquip!=='undefined'&&!Object.prototype.hasOwnProperty.call(snapshot,'_deletedEquipamentos'))Object.keys(snapshot.equipamentos||{}).forEach(function(id){delete _delEquip[id];});
  /* Sorteios da biblioteca: retrato sem o mapa de lápides (anterior a ele) tira
     a lápide dos sorteios que ele traz, senão o restaurado sumia na mescla seguinte. */
  if(typeof _delRZ!=='undefined'&&_delRZ&&!Object.prototype.hasOwnProperty.call(snapshot,'_deletedRandomizacoes'))(Array.isArray(snapshot.randomizacoes)?snapshot.randomizacoes:[]).forEach(function(r){if(r&&r.id)delete _delRZ[r.id];});
  try{ if(typeof saveDelRZ==='function') saveDelRZ(); }catch(e){}
  try{ if(typeof saveEquip==='function') saveEquip(); }catch(e){}
  if(typeof saveDelTombs==='function')saveDelTombs();
  try{localStorage.setItem(DELN_KEY,JSON.stringify(_delNotas));if(typeof saveItens==='function')saveItens();}catch(e){}
  _cloudPending=null;
  _cloudPendingParked=false;
}

function _safetyCounts(s){ var d=(s&&s.data&&typeof s.data==='object'&&!Array.isArray(s.data))?s.data:{}, est=0,ap=0,av=0;
  Object.keys(d).forEach(function(k){ var q=d[k]; if(!q||typeof q!=='object'||!Array.isArray(q.estudos)) return; q.estudos.forEach(function(e){ if(!e||typeof e!=='object') return; est++; ap+=(Array.isArray(e.aplicacoes)?e.aplicacoes.length:0); av+=(Array.isArray(e.avaliacoes)?e.avaliacoes.length:0); }); });
  /* Quadras = chaves de dados (inclui laboratórios, que não têm desenho no
     mapa); antes contava só as desenhadas e dizia "2 quadras" com 4. */
  var _qs={}; Object.keys(d).forEach(function(k){ if(k!=='__config') _qs[k]=1; }); Object.keys(s.qgeo||{}).forEach(function(k){ _qs[k]=1; });
  return { quadras:Object.keys(_qs).length, locais:(s.locais?Object.keys(s.locais).length:0),
           itens:(s.itens?Object.keys(s.itens).length:0), estudos:est, aplic:ap, aval:av,
           /* As notas entram na conta porque agora entram no retrato: sem isso,
              a linha do backup diria as mesmas seis coisas de antes e não haveria
              como ver, olhando a lista, que elas passaram a estar guardadas. */
           notas:(Array.isArray(s.notas_campo)?s.notas_campo.length:0) };
}
/* Devolve SEMPRE um array. O JSON pode estar válido e ainda assim não ser uma
   lista (um '{}' escrito por engano, um valor truncado pela cota); sem isto o
   `arr.push` de safetyBackup estoura e o backup deixa de ser feito em silêncio,
   justo quando o aparelho está apertado. */
function safetyList(){ try{ var a=JSON.parse(localStorage.getItem('iracema-safety')||'[]'); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
/* DEVOLVE SE GUARDOU MESMO. Antes engolia tudo e não dizia nada — e quem
   chamava (safetyApply) seguia em frente apagando o estado atual, apoiado numa
   rede que podia não existir. A tela promete "restaurar guarda o estado atual
   antes"; a promessa só é verdadeira se alguém conferir.

   A poda por cota também estava pela metade: ela encolhia até dois e desistia
   em silêncio, sem tentar com um. Agora encolhe até caber ou até acabar, e o
   resultado é honesto: true só quando o localStorage aceitou. */
/* ORÇAMENTO (16a+1 publicação). As cópias ocupavam todo o espaço que sobrava
   e o dado ficava sem folga para crescer — foi assim que finalizar estudo
   deixou de gravar no celular. Agora elas só usam o que sobra depois de
   reservar a folga do dado (vendor/armazenamento-core.js). Na abertura isso
   pode dar zero cópias: o cofre e o histórico da nuvem seguem guardando.
   Antes de excluir, importar ou restaurar, UMA cópia ainda é tentada. */
function _safetyMaxCopias(copiaChars, obrigatoria){
  var AC=window.ArmazenamentoCore; if(!AC) return 10;
  var m=AC.medir(localStorage), seg=m.porGrupo.seguranca||0, dados=0;
  m.itens.forEach(function(it){ if(it.chave==='iracema-v7') dados=it.chars; });
  var n=AC.copiasPermitidas(m.total-seg, copiaChars, dados);
  return obrigatoria?Math.max(1,n):n;
}
function _depoisDoPrimeiroQuadro(fn){
  if(typeof window.requestAnimationFrame==='function') window.requestAnimationFrame(function(){ setTimeout(fn,0); });
  else setTimeout(fn,0);
}
function _depoisDaAbertura(fn){
  if(typeof window.requestIdleCallback==='function') window.requestIdleCallback(function(){ fn(); },{timeout:3000});
  else setTimeout(fn,1200);
}
/* Grava o retrato tirado na abertura, uma vez só. Qualquer outro backup que
   chegue antes do momento ocioso grava este primeiro, para a lista seguir em
   ordem de tempo. */
function _gravarBackupAbertura(){
  var snap=window._safetyAberturaPendente; if(!snap) return;
  window._safetyAberturaPendente=null;
  try{ safetyBackup('ao abrir',snap); }catch(e){}
}
/* Conteúdo do retrato sem o carimbo e o motivo: duas cópias com a mesma
   assinatura guardam exatamente o mesmo estado. */
function _safetyAssinatura(snap){
  try{ var o=Object.assign({},snap); delete o.ts; delete o.motivo; delete o.counts; return JSON.stringify(o); }catch(e){ return ''; }
}
function safetyBackup(motivo,prepared,onArchived){
  if(window._safetyAberturaPendente && prepared!==window._safetyAberturaPendente) _gravarBackupAbertura();
  var archive=Promise.resolve(false);
  try{
    var arr=safetyList(), snap=prepared||safetySnap();
    snap.motivo=motivo||'';snap.counts=_safetyCounts(snap);
    /* Cada abertura gravava uma cópia idêntica à anterior, e dez aberturas
       empurravam para fora da fila as cópias "antes de excluir/importar". A
       abertura só grava se algo mudou desde a última cópia guardada. */
    if(/^ao abrir/.test(motivo||'') && arr.length){
      var _ult=arr[arr.length-1];
      if(_ult && _safetyAssinatura(_ult)===_safetyAssinatura(snap)){ if(onArchived) archive.then(onArchived); return true; }
    }
    /* Histórico adicional no cofre: fotos grandes continuam recuperáveis
       mesmo sem cota no localStorage. A promessa assíncrona NÃO vale como
       confirmação para quem depende do retorno booleano antes de restaurar. */
    try{
      if(window.AgractaFirebase&&typeof AgractaFirebase.saveBackup==='function'){
        archive=_safetySnapshotPhotos(JSON.parse(JSON.stringify(snap))).then(function(full){return AgractaFirebase.saveBackup(full);})
          .then(function(){return true;},function(e){console.error('[Agracta backup]',e);return false;});
      }
    }catch(e){console.error('[Agracta backup]',e);}
    if(onArchived)archive.then(onArchived);
    arr.push(snap);
    var _max=10;
    try{_max=_safetyMaxCopias(JSON.stringify(snap).length,!/^ao abrir/.test(motivo||''));}catch(e){}
    if(_max<=0){try{localStorage.removeItem('iracema-safety');}catch(e){}return false;}
    /* Ao aparar, saem primeiro as cópias "ao abrir" mais antigas: as feitas
       antes de excluir, importar ou restaurar são as que alguém vai procurar. */
    var _tira=function(){
      for(var i=0;i<arr.length-1;i++) if(/^ao abrir/.test(arr[i].motivo||'')){ arr.splice(i,1); return; }
      arr.shift();
    };
    while(arr.length>Math.min(10,_max))_tira();
    while(arr.length){
      try{localStorage.setItem('iracema-safety',JSON.stringify(arr));return true;}
      catch(e){_tira();}
    }
  }catch(e){if(onArchived)archive.then(onArchived);}
  return false;
}

/* A trilha de auditoria do estudo vive dentro do documento do estudo: restaurar
   uma versão antiga levava junto a trilha antiga, e o registro da exclusão
   sumia (validação 23/12, DESV-01). A trilha só cresce: o que ela tem hoje
   continua, e a própria restauração entra nela. */
function _trilhaNaRestauracao(novoData,rotulo){
  var atuais={};
  Object.keys(data||{}).forEach(function(qid){ ((data[qid]||{}).estudos||[]).forEach(function(s){ if(s&&s.id) atuais[qid+'|'+s.id]=s; }); });
  function chave(e){ return [e&&e.ts,e&&e.action,e&&e.details].join('|'); }
  function semTrilha(s){ var o={}; Object.keys(s||{}).forEach(function(k){ if(k!=='audit'&&k!=='_ts') o[k]=s[k]; }); try{ return JSON.stringify(o); }catch(e){ return ''; } }
  var n=0;
  Object.keys(novoData||{}).forEach(function(qid){
    ((novoData[qid]||{}).estudos||[]).forEach(function(s){
      if(!s||!s.id) return;
      var hoje=atuais[qid+'|'+s.id]; if(!hoje) return;
      var tem={}; (s.audit||[]).forEach(function(e){ tem[chave(e)]=1; });
      var falta=(hoje.audit||[]).filter(function(e){ return !tem[chave(e)]; });
      var mudou=semTrilha(s)!==semTrilha(hoje);
      if(!falta.length&&!mudou) return;
      s.audit=(s.audit||[]).concat(falta).sort(function(a,b){ return (+(a&&a.ts)||0)-(+(b&&b.ts)||0); });
      if(mudou) logStudyAuditInObject(s,'Restauração de dados',rotulo||'Dados restaurados de cópia de segurança.');
      if(typeof _agoraTS==='function') s._ts=_agoraTS(s._ts);
      n++;
    });
  });
  return n;
}
function safetyApply(snap,rotulo){
  if(!snap||!snap.data||typeof snap.data!=='object'||Array.isArray(snap.data))return false;
  var _snapBad=Object.keys(snap.data).some(function(k){ var v=snap.data[k]; return !v||typeof v!=='object'||Array.isArray(v); });
  if(_snapBad)return false;
  if(!_papelPermiteMudanca(snap.data)) return false;
  if(!safetyBackup('antes de restaurar')){
    alert('Não foi possível guardar o estado atual neste aparelho — sem isso a restauração não teria volta.\n\n'+
          'Exporte os dados (o botão de exportar está nesta mesma tela) e libere espaço antes de restaurar.');
    return false;
  }
  var previous=_restoreGeneration({data:data}),applyingBefore=window._cloudApplying;
  try{
    snap=JSON.parse(JSON.stringify(snap));
    try{ _trilhaNaRestauracao(snap.data,rotulo); }catch(e){}
    /* Só capture um checkpoint quando todas as partes do retrato estiverem
       no lugar; gravar georef antes de qgeo recriava quadras do estado antigo. */
    window._cloudApplying=true;
    if(snap.data){ data=snap.data; try{ localStorage.setItem('iracema-v7', JSON.stringify(data)); }catch(e){} }
    if(snap.qgeo){ QGEO=snap.qgeo; if(typeof saveQGEO==='function') saveQGEO(); }
    if(Object.prototype.hasOwnProperty.call(snap,'georef')){ _geo=snap.georef; if(typeof saveGeoref==='function') saveGeoref(_geo); }
    if(snap.georefts!=null){GEOREF_TS=snap.georefts;if(typeof saveGeorefTS==='function')saveGeorefTS();}
    if(Array.isArray(snap.notas_campo)){NOTAS_CAMPO=snap.notas_campo;if(typeof saveNotas==='function')saveNotas();}
    if(snap._deletedQuadras&&typeof snap._deletedQuadras==='object')_delQuadras=snap._deletedQuadras;
    if(snap._deletedLocais&&typeof snap._deletedLocais==='object')_delLocais=snap._deletedLocais;
    if(typeof saveDelTombs==='function')saveDelTombs();
    if(snap._deletedNotas&&typeof snap._deletedNotas==='object'){
      _delNotas=snap._deletedNotas;try{localStorage.setItem(DELN_KEY,JSON.stringify(_delNotas));}catch(e){}
    }
    if(snap.locais){ LOCAIS=snap.locais; if(typeof saveLocais==='function') saveLocais(); }
    if(snap.qlocal){ QLOCAL=snap.qlocal; if(typeof saveQLocal==='function') saveQLocal(); }
    if(snap.qnome){ QNOME=snap.qnome; if(typeof saveQNome==='function') saveQNome(); }
    if(snap.qgeots && typeof snap.qgeots==='object'){ QGEO_TS=snap.qgeots; if(typeof saveQGEOTS==='function') saveQGEOTS(); }
    if(typeof ensureCfgTS==='function') ensureCfgTS();
    if(snap.qnomets && typeof snap.qnomets==='object'){ QNOME_TS=snap.qnomets; }
    if(snap.qlocalts && typeof snap.qlocalts==='object'){ QLOCAL_TS=snap.qlocalts; }
    if(snap.locaists && typeof snap.locaists==='object'){ LOCAIS_TS=snap.locaists; }
    if(typeof saveCfgTS==='function') saveCfgTS();
    if(snap.itens && typeof snap.itens==='object'){
      ITENS=snap.itens; ITENS_TS=(snap.itensts&&typeof snap.itensts==='object')?snap.itensts:{};
      _delItens=(snap._deletedItens&&typeof snap._deletedItens==='object')?snap._deletedItens:{};
      if(typeof saveItens==='function') saveItens();
    }
    /* Fichas de equipamento: cópia sem o campo (anterior a elas) não apaga as atuais. */
    if(snap.equipamentos && typeof snap.equipamentos==='object' && typeof saveEquip==='function'){
      EQUIP=snap.equipamentos; EQUIP_TS=(snap.equipamentosts&&typeof snap.equipamentosts==='object')?snap.equipamentosts:{};
      _delEquip=(snap._deletedEquipamentos&&typeof snap._deletedEquipamentos==='object')?snap._deletedEquipamentos:{};
      saveEquip();
    }
    /* Tarefas avulsas (modulos/gestao-trabalho.js): cópia sem o campo não apaga as atuais. */
    if(snap.tarefas && typeof snap.tarefas==='object' && typeof saveTarefas==='function'){
      TAREFAS=snap.tarefas; TAREFAS_TS=(snap.tarefasts&&typeof snap.tarefasts==='object')?snap.tarefasts:{};
      saveTarefas();
    }
    if(Array.isArray(snap.randomizacoes)){ RZLIB=normalizeRZLib(snap.randomizacoes); saveRZLib(); }
    if(snap._deletedRandomizacoes && typeof snap._deletedRandomizacoes==='object'){ _delRZ=snap._deletedRandomizacoes; if(typeof saveDelRZ==='function') saveDelRZ(); }
    if(typeof ensureLocais==='function'){ ensureLocais(); if(typeof buildLocalChip==='function') buildLocalChip(); }
    _markStateRestored(previous,snap);
    _cloudReplace=true; /* geração persistente impede recuperar lápides antigas */
    window._cloudApplying=applyingBefore;
    save(); render(); if(typeof updateAgendaBadge==='function') updateAgendaBadge();
    return true;
  }catch(e){ alert('Erro ao restaurar: '+e.message); return false; }
  finally{window._cloudApplying=applyingBefore;}
}
/* ===================== HISTÓRICO DA NUVEM (restaurar versões) ===================== */
function _chShell(inner){
  return '<div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;max-width:480px;width:100%;padding:16px;box-sizing:border-box;color:var(--text);max-height:85vh;overflow:auto;font:13px system-ui,sans-serif">'+
    '<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:var(--text);font-size:15px">Histórico da nuvem</b><button class="ag-pnl-x" aria-label="Fechar" onclick="document.getElementById(\'chModal\').style.display=\'none\'" style="background:none;border:none;color:var(--text-2);font-size:18px;cursor:pointer">✕</button></div>'+
    '<div style="font-size:11px;color:var(--text-2);margin-top:4px">Cada gravação guarda a versão anterior. Restaurar não apaga o estado atual.</div>'+
    inner+
    '<div style="margin-top:12px"><button class="ag-pnl-x" aria-label="Fechar" onclick="document.getElementById(\'chModal\').style.display=\'none\'" style="width:100%;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:9px;padding:10px;font-weight:700;cursor:pointer">Fechar</button></div>'+
  '</div>';
}
function openCloudHistory(){
  var m=document.getElementById('chModal');
  if(!m){ m=document.createElement('div'); m.id='chModal'; m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:3300;display:flex;align-items:center;justify-content:center;padding:16px'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  m.style.display='flex';
  m.innerHTML=_chShell('<div style="color:var(--text-2);font-size:12px;margin:16px 0;text-align:center">Carregando…</div>');
  var V=window.AgractaVersoes;
  if(!V || !V.disponivel()){
    m.innerHTML=_chShell('<div style="color:var(--ag-warn);font-size:13px;margin-top:12px">Sem conexão com a nuvem agora. O histórico fica no servidor e precisa de internet para abrir.</div>'+
      '<button onclick="document.getElementById(\'chModal\').style.display=\'none\';openBackups()" style="margin-top:10px;width:100%;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:9px;padding:10px">Abrir os backups deste aparelho</button>');
    return;
  }
  var _todos=[];
  function _linha(g){
    var dt=g.em?new Date(g.em):null;
    var quando=(dt&&!isNaN(dt.getTime()))?_agFormatDateTime(dt,{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}):'hora do servidor pendente';
    var quem=_identidadeBPL(g.porNome,g.por).nome;
    return '<div style="border:1px solid var(--border);border-radius:9px;padding:9px 11px;margin-top:7px;display:flex;justify-content:space-between;align-items:center;gap:10px">'+
      '<div style="min-width:0"><div style="font-size:13px;color:var(--text);font-weight:600">'+esc(quando)+'</div>'+
      '<div style="font-size:11px;color:var(--text-2)">'+esc(quem||'—')+' · gravação '+esc(String(g.rev))+'</div>'+
      '<div style="font-size:11px;color:var(--text-2)">'+esc(VersoesCore.resumo(g))+(g.grandes?' · '+g.grandes+' '+_nP(g.grandes,'grande','grandes')+' demais para guardar':'')+'</div></div>'+
      '<button onclick="cloudHistoryRestore('+(+g.rev)+')" style="flex:none;background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer" title="Volta tudo para como estava logo antes desta gravação">Voltar para antes</button></div>';
  }
  /* Uma página por vez, do mais novo para o mais antigo. Antes a lista parava
     nos 600 registros mais recentes, o que num laço de regravação cobria só
     12 minutos (rodada de 14/12). */
  function _pagina(antesDe){
    V.listar(600,antesDe).then(function(grupos){
      if(!grupos.length && !_todos.length){
        m.innerHTML=_chShell('<div style="color:var(--text-2);font-size:13px;margin-top:12px">Nenhuma versão guardada ainda. A partir desta atualização, cada gravação deixa a versão anterior no servidor — a lista começa na próxima vez que você salvar algo.</div>');
        return;
      }
      _todos=_todos.concat(grupos);
      var mais=grupos.maisAntigas;
      window._chMaisAntigas=function(){
        var b=document.getElementById('chMais'); if(b){ b.disabled=true; b.textContent='Carregando…'; }
        _pagina(mais);
      };
      m.innerHTML=_chShell('<div style="font-size:11px;color:var(--text-2);margin-top:8px">Hora e autor são os do servidor. Estes registros não podem ser editados nem apagados pelo app.</div>'+
        _todos.map(_linha).join('')+
        (mais?'<button id="chMais" onclick="_chMaisAntigas()" style="margin-top:10px;width:100%;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:9px;padding:10px;font-weight:600;cursor:pointer">Ver gravações mais antigas</button>'
             :(_todos.length?'<div style="font-size:11px;color:var(--text-2);margin-top:10px;text-align:center">Início do histórico.</div>':'')));
    }, function(e){
      if(_todos.length){ var b=document.getElementById('chMais'); if(b){ b.disabled=false; b.textContent='Não carregou ('+((e&&e.message)||'rede')+'). Tentar de novo'; } return; }
      m.innerHTML=_chShell('<div style="color:var(--ag-warn);font-size:13px;margin-top:12px">Não foi possível ler o histórico: '+esc((e&&e.message)||'rede')+'.</div>');
    });
  }
  _pagina(null);
}
function cloudHistoryRestore(rev){
  if(!_papelPermite('restaurar')) return;
  requireDeletePassword('Voltar todos os dados para como estavam logo antes da gravação '+rev+'. O estado atual é guardado antes neste aparelho, e a própria restauração vira uma nova gravação no histórico — nada se perde.', function(){
    var V=window.AgractaVersoes;
    if(!V || !V.disponivel()){ alert('Sem conexão com a nuvem.'); return; }
    V.estadoAntesDe(rev).then(function(r){
      if(r.irrecuperaveis.length && !confirm(r.irrecuperaveis.length+' '+_nP(r.irrecuperaveis.length,'documento','documentos')+' eram grandes demais para o histórico guardar e vão ficar como estão hoje:\n\n'+
          r.irrecuperaveis.slice(0,8).map(function(x){ return '• '+x.colecao+' '+x.docId; }).join('\n')+'\n\nRestaurar o resto assim mesmo?')) return;
      if(!safetyApply(r.state,'Dados voltaram para antes da gravação '+rev+' do histórico da nuvem.')) return;
      var mm=document.getElementById('chModal'); if(mm) mm.style.display='none';
      alert('✓ Dados voltaram para antes da gravação '+rev+' e foram enviados para a nuvem.');
    }, function(e){ alert('Não foi possível montar a versão: '+((e&&e.message)||'rede')); });
  }, {title:'Confirmar restauração', ok:'Restaurar'});
}
/* ===================== VERIFICADOR DE INTEGRIDADE ===================== */
/* Data de registro válida: aceita dd/mm/aaaa (como o plantio é gravado) e aaaa-mm-dd, e
   recusa o que o calendário não tem. new Date() lia dd/mm como mês/dia; pD() sozinho aceita
   "30/02" e rola para 2 de março — então a data precisa sobreviver à ida e volta. */
function _dataRegistroValida(s){
  var t=String(s==null?'':s).trim();
  var iso=/^\d{4}-\d{2}-\d{2}/.test(t)?t.slice(0,10):brToIso(t);
  var d=pD(t);
  return !!(iso && d && !isNaN(d) && fDIso(d)===iso);
}
/* Mortalidade ACUMULADA não cai: inseto morto não revive. Uma leitura menor que
   a anterior na mesma parcela é erro de digitação (ou de pote trocado) — o motor
   só dizia isso lá no fim ("n vez(es) em que o nº de vivos AUMENTOU"). Ordena as
   leituras pelo momento declarado (HAT/DAT) e, sem ele, pela data e hora. */
function _mortalidadeQuedas(st){
  var out=[]; if(!st) return out;
  var avs=(st.avaliacoes||[]).filter(function(a){ return a && a.notas && !(a.duplaLeitura && AvaliacaoCore.emCegamento(st,a)); }).slice();
  if(avs.length<2) return out;
  function ordem(a){ var m=avMomento(a,null); return m.explicito?('0|'+String(1e6+m.dias*24).padStart(12,'0')):('1|'+String(a.data||'')+' '+String(a.hora||'')); }
  avs.sort(function(a,b){ return ordem(a)<ordem(b)?-1:(ordem(a)>ordem(b)?1:0); });
  var vars={};
  avs.forEach(function(a){ Object.keys(a.notas||{}).forEach(function(k){ Object.keys(a.notas[k]||{}).forEach(function(v){ if(/mort/i.test(v) && !/corrigid|abbott|henderson|schneider/i.test(v)) vars[v]=1; }); }); });
  Object.keys(vars).forEach(function(v){
    var ult={};
    avs.forEach(function(a){
      Object.keys(a.notas||{}).forEach(function(k){
        var x=_numBR((a.notas[k]||{})[v],NaN); if(!isFinite(x)) return;
        var u=ult[k];
        if(u && x<u.x-1e-9) out.push({variavel:v, parcela:k, de:u.x, para:x, avDe:u.a, avPara:a});
        ult[k]={x:x,a:a};
      });
    });
  });
  return out;
}
function _momRot(a){ var m=avMomento(a,null); return m.explicito?m.rotulo:(isoToBR(a.data)||a.data||''); }
function integridadeScan(){
  var out=[];
  try{
    try{ ensureLocais(); }catch(e){}
    var locIds={}; Object.keys(LOCAIS||{}).forEach(function(l){ locIds[l]=1; });
    Object.keys(QLOCAL||{}).forEach(function(qid){ var l=QLOCAL[qid]; if(l && !locIds[l] && (data[qid]||(QGEO&&QGEO[qid]))) out.push({sev:'media',msg:'Quadra “'+quadraNome(qid)+'” aponta para um local que não existe mais.'}); });
    Object.keys(data||{}).forEach(function(qid){
      var q=data[qid]; if(!q) return;
      /* quadra de laboratório não tem polígono POR DEFINIÇÃO — o aviso só vale para campo */
      if(QGEO && !QGEO[qid] && !isQuadraLab(qid) && q.estudos && q.estudos.length) out.push({sev:'baixa',msg:'Quadra “'+quadraNome(qid)+'” tem estudo, mas não tem polígono no mapa.'});
      (q.estudos||[]).forEach(function(s){
        if(!s) return; var cod=s.codigo||'(sem código)', loc=quadraNome(qid);
        var tids={}; (s.tratamentos||[]).forEach(function(t){ if(t&&t.id) tids[t.id]=1; });
        var nTrat=(s.tratamentos||[]).length, nAval=(s.avaliacoes||[]).length;
        if(!nTrat && nAval) out.push({sev:'alta',msg:'Estudo “'+cod+'” ('+loc+') tem avaliação, mas nenhum tratamento cadastrado.'});
        /* FINALIZACAO QUE SUMIU — a trilha sabe o que o estudo esqueceu.
           Finalizar grava o campo `finalizacao` E uma entrada "Finalizacao do
           Estudo" na trilha. Reabrir apaga o campo E grava "Reabertura do
           Estudo". Trilha com finalizacao, sem reabertura DEPOIS dela, e sem o
           campo: o estudo foi finalizado e perdeu a finalizacao sem que
           ninguem o reabrisse.

           Isto nao conserta — APONTA. Reconstruir a finalizacao seria inventar
           rubrica e estatistica congelada, que e exatamente o que uma trilha
           de BPL existe para impedir. O que da para dizer com honestidade e a
           data em que ela existiu, e essa data basta para decidir de qual
           backup vale a pena voltar. */
        /* PARCELA PERDIDA x TRILHA (testadores 26/12, E11): cada perda tem a sua
           linha "parcela_perdida", com a data e o motivo; e cada linha tem a perda
           no estudo. Perda sem linha, ou linha sem perda, foi mexida por fora. */
        try{
          var _pl=(s.audit||[]).filter(function(e){ return e&&e.action==='parcela_perdida'; }).map(function(e){ return String(e.details||''); }), _usada={};
          (Array.isArray(s.parcelasPerdidas)?s.parcelasPerdidas:[]).forEach(function(pp){
            if(!pp) return;
            var d='perdida desde '+(isoToBR(pp.desde)||pp.desde||''), m=String(pp.motivo||'');
            var k=-1; _pl.some(function(x,i){ if(!_usada[i]&&x.indexOf(d)>=0&&(!m||x.indexOf(m)>=0)){ k=i; return true; } return false; });
            if(k>=0) _usada[k]=1;
            else out.push({sev:'media',msg:'Estudo “'+cod+'” ('+loc+'): a parcela '+(pp.parcela||pp.key)+' está perdida desde '+(isoToBR(pp.desde)||pp.desde||'?')+', mas a trilha não tem a linha dessa perda.'});
          });
          /* A perda de tratamento apagado sai do estudo de propósito (_perdidasFora). */
          var _sobra=Math.max(0,_pl.filter(function(_,i){ return !_usada[i]; }).length-(Array.isArray(s._perdidasFora)?s._perdidasFora.length:0));
          if(_sobra) out.push({sev:'media',msg:'Estudo “'+cod+'” ('+loc+'): a trilha registra '+_sobra+' '+(_sobra>1?'perdas de parcela que não estão':'perda de parcela que não está')+' no estudo.'});
        }catch(e){}
        var _finTs=0,_reabTs=0,_finIso='';
        (s.audit||[]).forEach(function(e){
          if(!e) return;
          var t=e.ts||0;
          if(!t && e.iso){ var d=new Date(e.iso); if(!isNaN(d.getTime())) t=d.getTime(); }
          if(e.action==='Finalização do Estudo'){ if(t>=_finTs){ _finTs=t; _finIso=e.iso||''; } }
          else if(e.action==='Reabertura do Estudo'){ if(t>_reabTs) _reabTs=t; }
        });
        if(_finTs && _finTs>_reabTs && !(s.finalizacao&&s.finalizacao.em)){
          /* A data só entra na frase se for uma data de verdade. Trilha antiga pode
             não ter carimbo utilizável, e "finalizado em 31/12/1969" faz quem lê
             duvidar do aviso inteiro — justamente o aviso que precisa ser levado a
             sério. Sem data crível, o aviso diz o que sabe e cala o que não sabe. */
          var _quando='';
          if(_finTs > 946684800000){   /* 2000-01-01: antes disso o carimbo não é dele */
            try{ _quando=_agFormatDateTime(_finIso||new Date(_finTs).toISOString()); }
            catch(e){ try{ _quando=new Date(_finTs).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}); }catch(e2){ _quando=''; } }
          }
          out.push({sev:'alta',msg:'Estudo “'+cod+'” ('+loc+'): a trilha registra '+
            (_quando?('a finalização de '+_quando):'uma finalização')+
            ', e nenhuma reabertura depois dela — mas o estudo não está mais finalizado.'});
        }
        if(s.testemunha && nTrat && !tids[s.testemunha]) out.push({sev:'media',msg:'Estudo “'+cod+'” ('+loc+'): a testemunha definida (“'+s.testemunha+'”) não está entre os tratamentos.'});
        /* Achados do uso 2 (#30, #48, #56, #59): a verificação dizia "tudo certo"
           com eles presentes. */
        var _hojeI=(typeof todayISO==='function')?todayISO():new Date().toISOString().slice(0,10);
        var _plI=studyPlantio(s,q);
        if(String(s.plantio||'').trim() && !/^\d{4}-\d{2}-\d{2}$/.test(_plI)) out.push({sev:'baixa',msg:'Estudo “'+cod+'” ('+loc+'): plantio “'+s.plantio+'” não é uma data — abra o estudo e escolha a data no calendário.'});
        var _antesPl=0, _futuras=0;
        (s.aplicacoes||[]).forEach(function(ap){
          var d=String((ap&&ap.data)||'').slice(0,10); if(!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
          if(d>_hojeI) _futuras++;
          if(/^\d{4}-\d{2}-\d{2}$/.test(_plI) && d<_plI) _antesPl++;
        });
        if(_futuras) out.push({sev:'media',msg:'Estudo “'+cod+'” ('+loc+'): '+_futuras+' '+_nP(_futuras,'aplicação registrada','aplicações registradas')+' com data futura — registro é do que já aconteceu.'});
        var _avFut=(s.avaliacoes||[]).filter(function(av){ var d=String((av&&av.data)||'').slice(0,10); return /^\d{4}-\d{2}-\d{2}$/.test(d) && d>_hojeI && av.notas && Object.keys(av.notas).length; }).length;
        if(_avFut) out.push({sev:'media',msg:'Estudo “'+cod+'” ('+loc+'): '+_avFut+' '+_nP(_avFut,'avaliação','avaliações')+' com leitura lançada e data futura — confira a data.'});
        if(_antesPl) out.push({sev:'media',msg:'Estudo “'+cod+'” ('+loc+'): '+_antesPl+' '+_nP(_antesPl,'aplicação','aplicações')+' antes do plantio ('+isoToBR(_plI)+').'});
        var _mq=[]; try{ _mq=_mortalidadeQuedas(s); }catch(e){}
        if(_mq.length) out.push({sev:'media',msg:'Estudo “'+cod+'” ('+loc+'): mortalidade acumulada caiu '+_mq.length+' '+_nP(_mq.length,'vez','vezes')+' entre leituras (ex.: '+_mq[0].parcela+', '+_mq[0].variavel+': '+String(_mq[0].de).replace('.',',')+' em '+_momRot(_mq[0].avDe)+' → '+String(_mq[0].para).replace('.',',')+' em '+_momRot(_mq[0].avPara)+').'});
        /* Avaliação assinada cujo conteúdo mudou depois: a assinatura não confere
           mais. A tela da avaliação mostra; aqui o estudo inteiro é varrido. */
        var _assQ=0, _nRepI=parseInt(s.numRepeticoes,10)||0, _foraRep=0;
        (s.avaliacoes||[]).forEach(function(a){
          if(a && a.carimbo && a.carimbo.assinatura && window.AssinaturaCore){
            try{ var _c=AssinaturaCore.conferir(a.carimbo.assinatura,AssinaturaCore.conteudoAvaliacao(a)); if(!_c.ok) _assQ++; }catch(e){}
          }
          if(a && _nRepI>0) Object.keys(a.notas||{}).forEach(function(k){ var m=/R(\d+)$/.exec(k); if(m && parseInt(m[1],10)>_nRepI){ var l=a.notas[k]||{}; for(var v in l){ if(l[v]!=null&&String(l[v]).trim()!==''){ _foraRep++; break; } } } });
        });
        if(_assQ) out.push({sev:'alta',msg:'Estudo “'+cod+'” ('+loc+'): '+_assQ+' '+_nP(_assQ,'avaliação assinada mudou','avaliações assinadas mudaram')+' depois da assinatura — a assinatura não confere.'});
        /* Finalização, aprovação do protocolo e declaração da GQ também têm
           assinatura: "Tudo certo" saía com a da finalização quebrada (testes de
           estatística 26/12, item 29). */
        try{ if(window.AssinaturaCore){
          var _quebra=function(ass,cont){ try{ return !!(ass&&cont&&!AssinaturaCore.conferir(ass,cont).ok); }catch(e){ return false; } };
          if(s.finalizacao&&s.finalizacao.assinatura&&_quebra(s.finalizacao.assinatura,AssinaturaCore.conteudoFinalizacao(s)))
            out.push({sev:'alta',msg:'Estudo “'+cod+'” ('+loc+'): a assinatura da finalização não confere com o estudo.'});
          var _PVi=window.ProtocoloVivoCore;
          if(s.protocoloVivo&&s.protocoloVivo.assinatura&&_PVi&&_PVi.conteudoAprovado&&_quebra(s.protocoloVivo.assinatura,_PVi.conteudoAprovado(s)))
            out.push({sev:'alta',msg:'Estudo “'+cod+'” ('+loc+'): a assinatura da aprovação do protocolo não confere.'});
          var _Gi=window.GqCore, _gq=s.gq;
          if(_Gi&&_gq&&_gq.declaracao&&_gq.declaracao.assinatura&&_quebra(_gq.declaracao.assinatura,_Gi.conteudoDeclaracao(s,_gq)))
            out.push({sev:'media',msg:'Estudo “'+cod+'” ('+loc+'): as inspeções da GQ mudaram depois da declaração assinada.'});
        } }catch(e){}
        if(_foraRep) out.push({sev:'media',msg:'Estudo “'+cod+'” ('+loc+'): '+_foraRep+' '+_nP(_foraRep,'parcela lançada','parcelas lançadas')+' em repetição acima das '+_nRepI+' do estudo — fora de todas as contas.'});
        var orf={};
        (s.avaliacoes||[]).forEach(function(a){
          if(!a) return;
          if(a.data && !_dataRegistroValida(a.data)) out.push({sev:'media',msg:'Estudo “'+cod+'” ('+loc+'): avaliação com data inválida.'});
          if(nTrat) Object.keys(a.notas||{}).forEach(function(k){ var tid=String(k).replace(/R\d+$/,''); if(tid && !tids[tid] && !orf[tid]){ orf[tid]=1; out.push({sev:'media',msg:'Estudo “'+cod+'” ('+loc+'): há notas de um tratamento (“'+tid+'”) que não está mais na lista — o dado pode ficar invisível.'}); } });
        });
      });
    });
  }catch(e){ out.push({sev:'baixa',msg:'A verificação não pôde ser concluída: '+(e&&e.message||e)}); }
  return out;
}
function openIntegridade(){
  var ig=integridadeScan();
  var sevcor={alta:'#ffb3a8',media:'#fbbf24',baixa:'#9ac49a'}, sevlab={alta:'Crítico',media:'Atenção',baixa:'Info'};
  var m=document.getElementById('integModal');
  if(!m){ m=document.createElement('div'); m.id='integModal'; m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:3300;display:flex;align-items:center;justify-content:center;padding:16px'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  var body = ig.length ? ig.map(function(x){ return '<div style="border:1px solid var(--border);border-left:3px solid '+(sevcor[x.sev]||'var(--gp-line,#888)')+';border-radius:8px;padding:9px 11px;margin-top:7px"><div style="font-size:10px;font-weight:800;letter-spacing:.4px;color:'+(sevcor[x.sev]||'var(--gp-text-2,#888)')+'">'+(sevlab[x.sev]||'')+'</div><div style="font-size:13px;color:var(--text);margin-top:2px">'+esc(x.msg)+'</div></div>'; }).join('')
    : '<div style="text-align:center;color:var(--ag-ok);font-size:14px;margin:18px 0"><div style="font-size:30px;line-height:1">✓</div>Tudo certo — nenhuma inconsistência encontrada.</div>';
  m.innerHTML='<div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;max-width:480px;width:100%;padding:16px;box-sizing:border-box;color:var(--text);max-height:85vh;overflow:auto;font:13px system-ui,sans-serif">'+
    '<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:var(--text);font-size:15px">Verificação de integridade</b><button class="ag-pnl-x" aria-label="Fechar" onclick="document.getElementById(\'integModal\').style.display=\'none\'" style="background:none;border:none;color:var(--text-2);font-size:18px;cursor:pointer">✕</button></div>'+
    '<div style="font-size:11px;color:var(--text-2);margin-top:4px">Aponta o que revisar em estudos, tratamentos, testemunha e vínculos.'+(ig.length?(' <b style="color:var(--ag-warn)">'+ig.length+' '+_nP(ig.length,'aviso','avisos')+'.</b>'):'')+'</div>'+
    body+
    '<div style="margin-top:12px"><button class="ag-pnl-x" aria-label="Fechar" onclick="document.getElementById(\'integModal\').style.display=\'none\'" style="width:100%;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:9px;padding:10px;font-weight:700;cursor:pointer">Fechar</button></div>'+
  '</div>';
  m.style.display='flex';
}
/* ===================== ARMAZENAMENTO DO APARELHO ===============================
   O que ocupa o armazenamento rápido, o que pode sair sem perder nada, e o
   banco do aparelho (IndexedDB), que é onde cabe de verdade. As contas são de
   vendor/armazenamento-core.js. Nada aqui apaga dado de pesquisa. */
function _armMB(chars){ var AC=window.ArmazenamentoCore; var v=AC?AC.mb(chars):chars*2/1048576; return (v<0.1?v.toFixed(2):v.toFixed(1)).replace('.',',')+' MB'; }
function openArmazenamento(){
  var AC=window.ArmazenamentoCore;
  var m=document.getElementById('armModal');
  if(!m){ m=document.createElement('div'); m.id='armModal'; m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:3300;display:flex;align-items:center;justify-content:center;padding:16px'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  if(!AC){ m.innerHTML='<div style="background:var(--surface);color:var(--text);padding:16px;border-radius:14px">O módulo de armazenamento não carregou. Recarregue o app.</div>'; m.style.display='flex'; return; }
  var md=AC.medir(localStorage), cor={dados:'var(--ag-ok)',seguranca:'#d69431',cache:'#2f85c9',outros:'#8a948e'};
  var img={rubricas:{n:0,chars:0},outras:{n:0,chars:0}}; try{ img=AC.imagens(data); }catch(e){}
  var fotosNoEstado=0; try{ ensureNotas(); (NOTAS_CAMPO||[]).forEach(function(n){ if(n&&typeof n.foto==='string') fotosNoEstado+=n.foto.length; }); }catch(e){}
  var descart=md.itens.filter(function(i){ return i.descartavel; }), descartChars=descart.reduce(function(a,i){ return a+i.chars; },0);
  var barra='<div style="display:flex;height:12px;border-radius:6px;overflow:hidden;background:var(--gp-s2,#1a241c);margin:8px 0 4px">'+
    ['dados','seguranca','cache','outros'].map(function(g){ var w=md.porGrupo[g]/md.limite*100; return w>0?'<div title="'+esc(AC.GRUPOS[g])+'" style="width:'+Math.min(100,w).toFixed(2)+'%;background:'+cor[g]+'"></div>':''; }).join('')+'</div>';
  var leg=['dados','seguranca','cache','outros'].map(function(g){ return '<span style="display:inline-flex;align-items:center;gap:4px;margin-right:10px"><span style="width:9px;height:9px;border-radius:2px;background:'+cor[g]+';display:inline-block"></span>'+esc(AC.GRUPOS[g])+' '+_armMB(md.porGrupo[g])+'</span>'; }).join('');
  /* Várias chaves com o mesmo rótulo (ex.: 3 "passagens de dados") viravam
     linhas repetidas: soma por rótulo. */
  var _porRot={}, _rots=[]; md.itens.forEach(function(i){ if(!_porRot[i.rotulo]){ _porRot[i.rotulo]={rotulo:i.rotulo,chars:0}; _rots.push(_porRot[i.rotulo]); } _porRot[i.rotulo].chars+=i.chars; });
  _rots.sort(function(a,b){ return b.chars-a.chars; });
  var top=_rots.slice(0,8).map(function(i){ return '<div style="display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:3px 0;border-bottom:1px solid var(--gp-line,#1a241c)"><span>'+esc(i.rotulo)+'</span><b>'+_armMB(i.chars)+'</b></div>'; }).join('');
  var nSeg=safetyList().length;
  var h='<div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;max-width:480px;width:100%;padding:16px;box-sizing:border-box;color:var(--text);max-height:85vh;overflow:auto;font:13px system-ui,sans-serif">'+
    '<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:var(--text);font-size:15px">Armazenamento do aparelho</b><button class="ag-pnl-x" aria-label="Fechar" onclick="document.getElementById(\'armModal\').style.display=\'none\'" style="background:none;border:0;color:var(--text-2);font-size:22px;cursor:pointer">×</button></div>'+
    '<div style="margin-top:10px;font-weight:700">Armazenamento rápido: '+Math.round(md.usoPct)+'% <span style="font-weight:400;color:var(--text-2)">de ~'+_armMB(md.limite)+' (estimativa)</span></div>'+barra+
    '<div style="font-size:11px;color:var(--text-2);line-height:1.9">'+leg+'</div>'+
    (md.usoPct>80?'<div style="margin-top:6px;padding:8px;border-radius:8px;background:var(--ag-warn-bg,#2a210c);border:1px solid var(--ag-warn-line,#6b531b);color:var(--ag-warn);font-size:12px">Quase cheio. Com ele cheio, uma edição pode não gravar aqui — o app segue pelo cofre, mas é melhor liberar espaço.</div>':'')+
    '<div style="margin-top:10px">'+top+'</div>'+
    /* Sem rubrica, imagem nem foto por migrar, a seção só dizia "0 rubricas: 0,00 MB". */
    ((img.rubricas.n||img.outras.n||fotosNoEstado)?
    '<div style="margin-top:12px;font-weight:700">Imagens dentro dos seus dados</div>'+
    '<div style="font-size:12px;color:var(--text-2);margin-top:3px">'+[
      img.rubricas.n?(img.rubricas.n+' '+_nP(img.rubricas.n,'rubrica','rubricas')+': '+_armMB(img.rubricas.chars)):'',
      img.outras.n?(img.outras.n+' '+_nP(img.outras.n,'outra imagem','outras imagens')+': '+_armMB(img.outras.chars)):'',
      fotosNoEstado?('fotos de notas ainda por migrar: '+_armMB(fotosNoEstado)):''].filter(Boolean).join(' · ')+
      '</div>':'')+
    '<div style="margin-top:12px;font-weight:700">Banco do aparelho</div><div id="armIdb" style="font-size:12px;color:var(--text-2);margin-top:3px">medindo…</div>'+
    '<div style="margin-top:14px;display:flex;flex-direction:column;gap:7px">'+
      '<button onclick="armLimparCache()" '+(descartChars?'':'disabled ')+'style="background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:9px;padding:10px;font-weight:700;cursor:pointer">Limpar cache descartável ('+_armMB(descartChars)+')</button>'+
      '<button onclick="armAjustarCopias()" '+(nSeg?'':'disabled ')+'style="background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:9px;padding:10px;font-weight:700;cursor:pointer">Ajustar cópias de segurança ('+nSeg+' '+_nP(nSeg,'guardada','guardadas')+' · '+_armMB(md.porGrupo.seguranca)+')</button>'+
      '<button onclick="armProteger()" style="background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:9px;padding:10px;font-weight:700;cursor:pointer">Proteger o banco do aparelho contra limpeza automática</button>'+
      ((typeof isAdmin==='function'&&isAdmin())?'<button onclick="armFotosAntigas()" style="background:var(--gp-s2,#1a2230);color:var(--ag-info);border:1px solid var(--ag-info-line,#2a3a4a);border-radius:9px;padding:10px;font-weight:700;cursor:pointer">Fotos antigas no servidor…</button>':'')+
    '</div><div id="armMsg" style="font-size:12px;color:var(--ag-ok);margin-top:8px"></div></div>';
  m.innerHTML=h; m.style.display='flex';
  try{
    if(navigator.storage&&navigator.storage.estimate) Promise.all([navigator.storage.estimate(), navigator.storage.persisted?navigator.storage.persisted():Promise.resolve(null)]).then(function(r){
      var e=r[0]||{}, el=document.getElementById('armIdb'); if(!el) return;
      el.innerHTML='Em uso: <b>'+_armMB((e.usage||0)/2)+'</b> de '+_armMB((e.quota||0)/2)+' disponíveis. Cofre offline, fotos e diário de avaliações moram aqui.'+
        (r[1]===true?' <b style="color:var(--text)">Protegido.</b>':(r[1]===false?' Ainda não protegido contra limpeza automática.':''));
    });
    else { var el=document.getElementById('armIdb'); if(el) el.textContent='Este navegador não informa o tamanho do banco do aparelho.'; }
  }catch(e){}
}
function _armMsg(t){ var el=document.getElementById('armMsg'); if(el) el.innerHTML=t; }
function armLimparCache(){
  var AC=window.ArmazenamentoCore; if(!AC) return;
  var n=0,c=0; AC.medir(localStorage).itens.forEach(function(i){ if(i.descartavel){ try{ localStorage.removeItem(i.chave); n++; c+=i.chars; }catch(e){} } });
  openArmazenamento(); _armMsg('✓ '+n+' '+_nP(n,'item de cache removido','itens de cache removidos')+' · '+_armMB(c)+' liberados. Eles se refazem quando precisar.');
}
function armAjustarCopias(){
  var arr=safetyList(); if(!arr.length) return;
  var ultima=JSON.stringify(arr[arr.length-1]).length, max=_safetyMaxCopias(ultima,false), antes=arr.length;
  while(arr.length>max) arr.shift();
  try{ if(arr.length) localStorage.setItem('iracema-safety',JSON.stringify(arr)); else localStorage.removeItem('iracema-safety'); }catch(e){}
  openArmazenamento();
  _armMsg(antes===arr.length?'Nada a ajustar: as '+antes+' '+_nP(antes,'cópia','cópias')+' cabem sem tirar a folga dos dados.':
    ('✓ '+(antes-arr.length)+' '+_nP((antes-arr.length),'cópia antiga removida','cópias antigas removidas')+'; ficaram '+arr.length+'. O cofre offline e o histórico da nuvem continuam guardando.'));
}
function armProteger(){
  if(!(navigator.storage&&navigator.storage.persist)){ _armMsg('Este navegador não oferece essa proteção.'); return; }
  navigator.storage.persist().then(function(ok){
    openArmazenamento();
    _armMsg(ok?'✓ Protegido: o navegador não apaga o banco do aparelho para liberar espaço.':'O navegador não concedeu agora. Com o app instalado na tela inicial ele costuma conceder.');
  });
}
function armFotosAntigas(){
  var F=window.AgractaFotosAntigas; if(!F){ _armMsg('Precisa de conexão com a nuvem.'); return; }
  ensureNotas();
  var seguras=Object.keys(_FOTO_NOTA||{}), excluidas=Object.keys(_delNotas||{});
  _armMsg('Contando as fotos antigas no servidor…');
  F.contar(seguras, excluidas).then(function(r){
    if(!r.total){ _armMsg('Não há fotos antigas no servidor.'); return; }
    var txt=r.total+' '+_nP(r.total,'fatia','fatias')+' de foto no servidor. '+
      (r.apagaveis.length?(r.apagaveis.length+' podem sair ('+_armMB(r.chars)+', '+r.nNotas+' '+_nP(r.nNotas,'nota','notas')+'): a foto já está salva neste aparelho ou a nota foi excluída. '):'Nenhuma pode sair a partir deste aparelho. ')+
      (r.nPendentes?(r.nPendentes+' '+_nP(r.nPendentes,'nota','notas')+' têm a foto SÓ no servidor e ficam — abra o app no aparelho que as tem, ou deixe como está.'):'');
    _armMsg(esc(txt)+(r.apagaveis.length?'<br><button id="armFotosOk" style="margin-top:6px;background:var(--ag-err-bg,#3a1a1a);color:var(--ag-err,#ffb3a8);border:1px solid var(--ag-err-line,#6b2b2b);border-radius:9px;padding:8px 10px;font-weight:700;cursor:pointer">Apagar '+r.apagaveis.length+' '+_nP(r.apagaveis.length,'fatia','fatias')+' do servidor</button>':''));
    var b=document.getElementById('armFotosOk');
    if(b) b.onclick=function(){
      if(!confirm('Apagar '+r.apagaveis.length+' '+_nP(r.apagaveis.length,'fatia','fatias')+' de foto do servidor?\n\nSó saem fotos que já estão salvas NESTE aparelho ou de notas excluídas. Não tem volta no servidor.')) return;
      _armMsg('Apagando…');
      F.apagar(r.apagaveis).then(function(n){ _armMsg('✓ '+n+' '+_nP(n,'fatia apagada','fatias apagadas')+' do servidor.'); },function(e){ _armMsg('Não foi possível apagar: '+esc((e&&e.message)||e)); });
    };
  },function(e){ _armMsg('Não foi possível ler o servidor: '+esc((e&&e.message)||e)); });
  }
var _safetyView=[];
function safetyRestoreAt(i){
  var snap=_safetyView[i];if(!snap)return;
  if(!_papelPermite('restaurar')) return;
  if(confirm('Restaurar esta cópia de segurança? O estado atual será guardado antes.')){
    if(!safetyApply(snap))return;
    document.getElementById('bkpModal').style.display='none';alert('✓ Restaurado.');
  }
}
function openBackups(){
  _showBackups(safetyList());
  if(window.AgractaFirebase&&typeof AgractaFirebase.listBackups==='function'){
    AgractaFirebase.listBackups().then(function(stored){
      var modal=document.getElementById('bkpModal');
      if(!modal||modal.style.display==='none')return;
      var by={};safetyList().concat(stored).forEach(function(s){by[s.ts]=s;});
      _showBackups(Object.keys(by).map(function(k){return by[k];}));
    }).catch(function(e){console.error('[Agracta backups]',e);});
  }
}
function _showBackups(list){
  var m=document.getElementById('bkpModal');
  if(!m){ m=document.createElement('div'); m.id='bkpModal'; m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:3300;display:flex;align-items:center;justify-content:center;padding:16px'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  var arr=list.slice().sort(function(a,b){return b.ts-a.ts;});_safetyView=arr;
  var rows=arr.length? arr.map(function(s,i){
    var c=s.counts||_safetyCounts(s), dt=new Date(s.ts);
    return '<div style="border:1px solid var(--border);border-radius:9px;padding:9px 11px;margin-top:7px;display:flex;justify-content:space-between;align-items:center;gap:10px">'+
      '<div style="min-width:0"><div style="font-size:13px;color:var(--text);font-weight:600">'+dt.toLocaleString('pt-BR',(dt.getFullYear()===new Date().getFullYear())?{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}:{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})+' <span style="color:var(--text-2);font-weight:400">· '+esc(s.motivo||'')+'</span></div>'+
      '<div style="font-size:11px;color:var(--text-2)">'+[[c.quadras,'quadra','quadras'],[c.itens||0,'item','itens'],[c.estudos,'estudo','estudos'],[c.aplic,'aplicação','aplicações'],[c.aval,'avaliação','avaliações']].map(function(x){ return (x[0]||0)+' '+_nP(x[0]||0,x[1],x[2]); }).join(' · ')+'</div></div>'+
      '<button onclick="safetyRestoreAt('+i+')" style="flex:none;background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer">Restaurar</button></div>';
  }).join('') : '<div style="color:var(--text-2);font-size:12px;margin-top:8px">Nenhuma cópia ainda. Elas são feitas antes de excluir ou importar.</div>';
  m.innerHTML='<div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;max-width:470px;width:100%;padding:16px;box-sizing:border-box;color:var(--text);max-height:85vh;overflow:auto;font:13px system-ui,sans-serif">'+
    '<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:var(--text);font-size:15px">Cópias de segurança</b><button class="ag-pnl-x" aria-label="Fechar" onclick="document.getElementById(\'bkpModal\').style.display=\'none\'" style="background:none;border:none;color:var(--text-2);font-size:18px;cursor:pointer">✕</button></div>'+
    '<div style="font-size:11px;color:var(--text-2);margin-top:4px">Feitas neste aparelho ao abrir o app e antes de excluir ou importar. As fotos não entram. Para outro aparelho, use Salvar cópia.</div>'+
    rows+
    '<div style="margin-top:12px"><button onclick="exportData()" style="width:100%;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:9px;padding:10px;font-weight:700;cursor:pointer">Exportar tudo agora (arquivo)</button></div>'+
  '</div>';
  m.style.display='flex';
}
function exportData(){
  try{
    if(typeof ensureLocais==='function') ensureLocais();
    if(typeof ensureQGEO==='function') ensureQGEO();
    if(typeof ensureNotas==='function') ensureNotas();
    if(typeof ensureCfgTS==='function') ensureCfgTS();
    if(typeof ensureItens==='function') ensureItens();
    var payload={
      _iracema:true, version:6, exported:todayISO(),
      data:data,
      qgeo:(typeof QGEO!=='undefined'?QGEO:null),
      qgeots:(typeof QGEO_TS!=='undefined'?QGEO_TS:null),
      georef:(typeof _geo!=='undefined'?_geo:null),
      georefts:(typeof GEOREF_TS!=='undefined'?GEOREF_TS:0),
      locais:(typeof LOCAIS!=='undefined'?LOCAIS:null),
      qlocal:(typeof QLOCAL!=='undefined'?QLOCAL:null),
      qnome:(typeof QNOME!=='undefined'?QNOME:null),
      qnomets:(typeof QNOME_TS!=='undefined'?QNOME_TS:null),
      qlocalts:(typeof QLOCAL_TS!=='undefined'?QLOCAL_TS:null),
      locaists:(typeof LOCAIS_TS!=='undefined'?LOCAIS_TS:null),
      notas_campo:(typeof NOTAS_CAMPO!=='undefined'?NOTAS_CAMPO:[]),
      _deletedQuadras:(typeof _delQuadras!=='undefined'?_delQuadras:{}),
      _deletedLocais:(typeof _delLocais!=='undefined'?_delLocais:{}),
      _deletedNotas:(typeof _delNotas!=='undefined'?_delNotas:{}),
      itens:(typeof ITENS!=='undefined'?ITENS:{}),
      itensts:(typeof ITENS_TS!=='undefined'?ITENS_TS:{}),
      _deletedItens:(typeof _delItens!=='undefined'?_delItens:{}),
      equipamentos:(typeof ensureEquip==='function'?ensureEquip():{}),
      equipamentosts:(typeof EQUIP_TS!=='undefined'&&EQUIP_TS?EQUIP_TS:{}),
      _deletedEquipamentos:(typeof _delEquip!=='undefined'?_delEquip:{}),
      tarefas:(typeof ensureTarefas==='function'?ensureTarefas():{}),
      tarefasts:(typeof TAREFAS_TS!=='undefined'&&TAREFAS_TS?TAREFAS_TS:{}),
      randomizacoes:(typeof RZLIB!=='undefined'?RZLIB:[]),
      _deletedRandomizacoes:(typeof _delRZ!=='undefined'?_delRZ:{})
    };
    var blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');
    a.href=url;
    /* nome do arquivo: o do app (o formato interno continua o mesmo — a
       chave _iracema fica, para os backups antigos e novos abrirem igual) */
    a.download='agracta-backup-'+todayISO()+'.json';
    document.body.appendChild(a);a.click();document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }catch(e){alert('Erro ao exportar: '+e.message)}
}
/* ===================== EXPORTAR PLANILHA EXCEL (.xlsx) ===================== */
/* BIBLIOTECAS SOB DEMANDA. O SheetJS (~930 KB) e o JSZip (~95 KB) só servem
   para gerar ou ler planilha, e o index.html os carregava na abertura: quase
   1 MB de JavaScript lido pelo celular a cada vez que o app abre, para uma
   função que se usa de vez em quando. Agora entram na primeira vez que alguém
   exporta ou importa. Continuam no pré-cache do sw.js com a MESMA URL daqui,
   então offline no campo elas abrem do aparelho, sem rede.
   _libSob devolve uma Promise; a mesma Promise é reaproveitada se dois cliques
   pedirem a biblioteca ao mesmo tempo. */
var _libPromessas={};
function _libSob(global,src,reserva){
  if(window[global]) return Promise.resolve(window[global]);
  if(_libPromessas[global]) return _libPromessas[global];
  _libPromessas[global]=new Promise(function(ok,falha){
    function add(u,senao){
      var el=document.createElement('script'); el.src=u;
      el.onload=function(){ if(window[global]) ok(window[global]); else senao(); };
      el.onerror=senao; document.head.appendChild(el);
    }
    function desiste(){ delete _libPromessas[global]; falha(new Error('Não foi possível carregar a biblioteca ('+global+'). Confira a conexão e tente de novo.')); }
    add(src, reserva ? function(){ add(reserva, desiste); } : desiste);
  });
  return _libPromessas[global];
}
/* offline-first: a cópia vendorizada (pré-cache do sw.js); o CDN só se ela faltar */
function _libXLSX(){ return _libSob('XLSX','./vendor/xlsx.full.min.js','https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'); }
function _libJSZip(){ return _libSob('JSZip','./vendor/jszip.min.js'); }
function _loadSheetJS(cb){ _libXLSX().then(function(){ cb(null); },function(e){ cb(e); }); }
function importData(ev){
  var f=ev.target.files[0];
  if(!f)return;
  if(!_papelPermite('restaurar')){ ev.target.value=''; return; }
  if(!confirm('Importar esse backup vai substituir os dados atuais (e o alinhamento/formato das quadras, se o backup tiver). Continuar?')){ev.target.value='';return}
  /* A cópia grande pode não caber no localStorage. Só prosseguir depois
     da confirmação real do cofre IndexedDB, como na exclusão de notas. */
  var done, archived=new Promise(function(resolve){done=resolve;});
  var local=safetyBackup('antes de importar backup',null,done);
  return (local?Promise.resolve(true):archived).then(function(guardado){
  if(!guardado){
    alert('Não foi possível guardar o estado atual neste aparelho. Exporte uma cópia e libere espaço antes de importar.');
    ev.target.value='';return;
  }
  var r=new FileReader();
  r.onload=function(e){
    var lido;
    try{ lido=JSON.parse(e.target.result); }
    catch(err){ alert('Arquivo inválido: '+err.message); ev.target.value=''; return; }
    /* Backup automático do banco (473): vem cifrado. Abre com a senha do
       backup e vira o mesmo formato do backup do aparelho. */
    if(lido && lido._agractaBackupBanco){
      _abrirBackupDoBanco(lido).then(function(imp){ if(imp) aplicar(imp); else ev.target.value=''; },
        function(err){ alert(err.message); ev.target.value=''; });
      return;
    }
    aplicar(lido);
  };
  function aplicar(imported){
    var applyingBefore=window._cloudApplying, antes=null;
    try{
      var previous=_restoreGeneration(cloudState());
      var dd, qq=null, gg=null, ll=null, ql=null, qn=null, rz=null;
      if(!imported||typeof imported!=='object'||Array.isArray(imported))throw new Error('Backup sem dados válidos.');
      if(imported._iracema){
        if(!imported.data||typeof imported.data!=='object'||Array.isArray(imported.data))throw new Error('Backup sem dados válidos.');
        dd=imported.data; qq=imported.qgeo||null; gg=imported.georef||null; ll=imported.locais||null; ql=imported.qlocal||null; qn=imported.qnome||null; rz=imported.randomizacoes||null;
      }
      else { dd=imported; } /* formato antigo: só os dados */
      if(!dd||typeof dd!=='object'||Array.isArray(dd))throw new Error('Backup sem dados válidos.');
      var _hasQuadra=Object.keys(dd).some(function(k){ return k!=='__config'; });
      var _hasExtra=!!(imported._iracema && (
        (ll&&typeof ll==='object'&&Object.keys(ll).length)||
        (imported.itens&&typeof imported.itens==='object'&&Object.keys(imported.itens).length)||
        (imported.equipamentos&&typeof imported.equipamentos==='object'&&Object.keys(imported.equipamentos).length)||
        (imported.tarefas&&typeof imported.tarefas==='object'&&Object.keys(imported.tarefas).length)||
        (Array.isArray(imported.notas_campo)&&imported.notas_campo.length)||
        (Array.isArray(rz)&&rz.length)
      ));
      if(!_hasQuadra&&!_hasExtra)throw new Error('Backup vazio ou sem registros válidos.');
      Object.keys(dd).forEach(function(k){
        if(!dd[k]||typeof dd[k]!=='object'||Array.isArray(dd[k]))throw new Error('Registro inválido no backup: '+k);
      });
      if(!_papelPermiteMudanca(dd)){ ev.target.value=''; return; }
      Object.keys(dd).forEach(function(k){ if(k!=='__config'&&dd[k].estudos&&!Array.isArray(dd[k].estudos)) dd[k].estudos=[]; });
      /* A trilha só cresce: o que ela tem hoje continua, e a restauração entra nela. */
      _trilhaNaRestauracao(dd,'Backup importado do arquivo'+(f.name?' '+f.name:'')+'.');
      antes=JSON.stringify(cloudState());
      window._cloudApplying=true;
      data={};
      Object.keys(dd).forEach(function(k){
        data[k]=dd[k];
        if(k!=='__config'&&(!data[k].estudos||!Array.isArray(data[k].estudos)))data[k].estudos=[];
      });
      if(gg||(imported&&imported._iracema&&Object.prototype.hasOwnProperty.call(imported,'georef'))){ _geo=gg; if(typeof saveGeoref==='function') saveGeoref(_geo); }
      if(qq){ QGEO=qq; if(typeof saveQGEO==='function') saveQGEO(); }
      if(ll){ LOCAIS=ll; if(typeof saveLocais==='function') saveLocais(); }
      if(ql){ QLOCAL=ql; if(typeof saveQLocal==='function') saveQLocal(); }
      if(qn){ QNOME=qn; if(typeof saveQNome==='function') saveQNome(); }
      if(Array.isArray(rz)){ RZLIB=normalizeRZLib(rz); saveRZLib(); }
      /* backup v5: carimbos, notas de campo e lápides (compat: v2-v4 simplesmente não os têm) */
      if(imported && imported._iracema){
        if(imported.qgeots && typeof imported.qgeots==='object'){ QGEO_TS=imported.qgeots; if(typeof saveQGEOTS==='function') saveQGEOTS(); }
        if(imported.georefts!=null){ GEOREF_TS=imported.georefts; if(typeof saveGeorefTS==='function') saveGeorefTS(); }
        if(typeof ensureCfgTS==='function') ensureCfgTS();
        if(imported.qnomets && typeof imported.qnomets==='object'){ QNOME_TS=imported.qnomets; }
        if(imported.qlocalts && typeof imported.qlocalts==='object'){ QLOCAL_TS=imported.qlocalts; }
        if(imported.locaists && typeof imported.locaists==='object'){ LOCAIS_TS=imported.locaists; }
        if(typeof saveCfgTS==='function') saveCfgTS();
        if(Array.isArray(imported.notas_campo)){ NOTAS_CAMPO=imported.notas_campo; if(typeof saveNotas==='function') saveNotas(); }
        if(imported._deletedQuadras && typeof imported._deletedQuadras==='object'){ _delQuadras=imported._deletedQuadras; }
        if(imported._deletedLocais && typeof imported._deletedLocais==='object'){ _delLocais=imported._deletedLocais; }
        if(typeof saveDelTombs==='function') saveDelTombs();
        if(imported._deletedNotas && typeof imported._deletedNotas==='object'){ _delNotas=imported._deletedNotas; try{ localStorage.setItem(DELN_KEY, JSON.stringify(_delNotas)); }catch(_e){} }
        if(imported._deletedRandomizacoes && typeof imported._deletedRandomizacoes==='object'){ _delRZ=imported._deletedRandomizacoes; if(typeof saveDelRZ==='function') saveDelRZ(); }
        /* backup v6: banco de itens, doses, lotes, eventos de custódia e vínculos
           históricos. Backup anterior não tinha o campo e, por segurança, não
           apaga o catálogo atual ao ser importado. */
        if(imported.itens && typeof imported.itens==='object'){
          ITENS=imported.itens;
          ITENS_TS=(imported.itensts&&typeof imported.itensts==='object')?imported.itensts:{};
          _delItens=(imported._deletedItens&&typeof imported._deletedItens==='object')?imported._deletedItens:{};
          if(typeof saveItens==='function') saveItens();
        }
        if(imported.equipamentos && typeof imported.equipamentos==='object' && typeof saveEquip==='function'){
          EQUIP=imported.equipamentos;
          EQUIP_TS=(imported.equipamentosts&&typeof imported.equipamentosts==='object')?imported.equipamentosts:{};
          _delEquip=(imported._deletedEquipamentos&&typeof imported._deletedEquipamentos==='object')?imported._deletedEquipamentos:{};
          saveEquip();
        }
        if(imported.tarefas && typeof imported.tarefas==='object' && typeof saveTarefas==='function'){
          TAREFAS=imported.tarefas;
          TAREFAS_TS=(imported.tarefasts&&typeof imported.tarefasts==='object')?imported.tarefasts:{};
          saveTarefas();
        }
      }
      if(typeof ensureLocais==='function'){ ensureLocais(); if(typeof buildLocalChip==='function') buildLocalChip(); }
      _markStateRestored(previous,imported&&imported._iracema?imported:{data:dd});
      _cloudReplace=true; /* importar backup SUBSTITUI o estado (como o aviso promete) — sem merge com a nuvem */
      window._cloudApplying=applyingBefore;
      antes=null;
      save();
      try{ if(_map && _geo && typeof geoBounds==='function') _map.fitBounds(geoBounds(_geo)); }catch(_e){}
      render();updateAgendaBadge();
      alert('Backup importado com sucesso'+(imported._doBanco?' (cópia do banco de '+_dataBR(imported._doBanco.criadoEm)+').':(qq||gg)?' (incluindo alinhamento e quadras).':' (apenas dados).'));
    }catch(err){
      /* Falhou no meio: volta ao que estava, para não ficar metade de cada. */
      var voltou='';
      if(antes){ try{
        var stAntes=JSON.parse(antes), pend=_unsavedChanges, semUniao=window._cloudSemUniao;
        _cloudReplace=false; data=stAntes.data; _unsavedChanges=false; window._cloudSemUniao=true;
        try{ cloudApply(stAntes); }finally{ window._cloudSemUniao=semUniao; setUnsavedChanges(pend); }
        voltou=' Nada foi alterado.';
      }catch(_v){ voltou=' Recarregue a página antes de continuar.'; } }
      alert('Arquivo inválido: '+err.message+voltou);
    }
    finally{window._cloudApplying=applyingBefore;}
    ev.target.value='';
  }
  r.readAsText(f);
  });
}
function _dataBR(iso){ var m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/); return m?m[3]+'/'+m[2]+'/'+m[1]:String(iso||''); }
/* Pede a senha do backup do banco numa janela própria (campo de senha, nada
   aparece na tela). Devolve a senha ou null se a pessoa cancelar. */
function _pedirSenhaBackup(criadoEm, erro){
  return new Promise(function(fim){
    if(typeof deletePasswordCss==='function') deletePasswordCss();
    var m=document.getElementById('backupSenhaModal');
    if(!m){ m=document.createElement('div'); m.id='backupSenhaModal'; m.className='delpwd-ovl'; document.body.appendChild(m); }
    m.style.display='flex';
    m.innerHTML='<div class="delpwd-box">'+
      '<div class="delpwd-title">Abrir backup do banco</div>'+
      '<div class="delpwd-sub">Cópia automática de '+esc(_dataBR(criadoEm))+'. Ela vem protegida pela senha do backup (não é a senha da sua conta).</div>'+
      '<label class="delpwd-lab">Senha do backup</label><input id="backupSenhaInput" class="delpwd-inp" type="password" autocomplete="off">'+
      '<div class="delpwd-err">'+esc(erro||'')+'</div>'+
      '<div class="delpwd-actions"><button id="backupSenhaOk" class="delpwd-ok">Abrir</button><button id="backupSenhaNao" class="delpwd-cancel">Cancelar</button></div>'+
    '</div>';
    var inp=document.getElementById('backupSenhaInput');
    function sai(v){ m.style.display='none'; m.innerHTML=''; fim(v); }
    document.getElementById('backupSenhaOk').onclick=function(){ sai(inp.value||null); };
    document.getElementById('backupSenhaNao').onclick=function(){ sai(null); };
    inp.onkeydown=function(k){ if(k.key==='Enter') sai(inp.value||null); };
    setTimeout(function(){ try{ inp.focus(); }catch(_e){} },60);
  });
}
/* Decifra o backup automático e monta o estado do aparelho com a mesma
   função que a sincronização usa (firebase-sync.js). Senha errada: pede de
   novo, até a pessoa cancelar. */
function _abrirBackupDoBanco(arq){
  var cfg=window.AGRACTA_FIREBASE_CONFIG||{};
  if(arq.projeto && cfg.projectId && arq.projeto!==cfg.projectId)
    return Promise.reject(new Error('Este backup é de outro banco ('+arq.projeto+'). Nada foi alterado.'));
  return _libSob('BackupCripto','./backup-cripto.js?v=1').then(function(C){
    function tenta(erro){
      return _pedirSenhaBackup(arq.criadoEm, erro).then(function(senha){
        if(!senha) return null;
        return C.decifrar(arq, senha).catch(function(e){ return tenta(e.message); });
      });
    }
    return tenta('');
  }).then(function(c){
    if(!c) return null;
    if(typeof window.agractaEstadoDoBanco!=='function')
      throw new Error('A parte do app que monta a cópia do banco não carregou. Recarregue o Agracta e tente de novo. Nada foi alterado.');
    var st=window.agractaEstadoDoBanco(c.colecoes||{},{rev:c.rev});
    return Object.assign({_iracema:true,version:6,exported:String(c.criadoEm||'').slice(0,10),
      _doBanco:{rev:c.rev,criadoEm:c.criadoEm}},st);
  });
}
