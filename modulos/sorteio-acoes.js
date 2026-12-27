/* AGRACTA — SORTEIO DAS PARCELAS NA FICHA E AÇÕES RÁPIDAS DO ESTUDO
 *
 * Tirado do app.js na versão 521, sem mudar o corpo de nenhuma função.
 * Aqui moram: ligar e desligar o sorteio do estudo, a janela do sorteio
 * (salvar, guardar na biblioteca, aplicar e apagar um sorteio salvo, voltar
 * ao automático), os atalhos de nova aplicação e nova avaliação, remover
 * uma aplicação ou uma avaliação e excluir o estudo (com senha, retrato
 * antes e lápide para a mescla).
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e um valor
 * inicial; não lê o aparelho nem a nuvem.
 */
function toggleStudyRandomizado(qid,sid){
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  var q=data[qid]||{}, study=(q.estudos||[]).find(function(s){return s.id===sid});
  if(!study)return;
  study=normalizeStudy(study);
  /* Era um interruptor de um toque: desligava a randomização de um estudo em
     andamento sem perguntar e sem trilha, e o croqui passava a mostrar a ordem
     do cadastro — outra que a instalada no campo. Com execução registrada, a
     ordem das parcelas é fato de campo: não se desliga por aqui. */
  var _exec=_rzExecucaoRegistrada(study);
  /* Ligar depois da execução é o mesmo problema ao contrário: o croqui passaria
     a mostrar uma ordem sorteada agora, diferente da que foi instalada e lida. */
  if(_exec){
    alert('A ordem das parcelas já está no campo: há aplicação ou leitura registrada neste estudo.\n\n'+(study.randomizado?'Desligar':'Ligar')+' a randomização agora mudaria o croqui e a identificação das parcelas. Se o campo foi instalado em outra ordem, registre um desvio.');
    return;
  }
  var _liga=!study.randomizado;
  /* Motivo num campo do app (validação 23/12: o prompt() do navegador não
     aceita digitação pelo controle no celular). */
  _formulario({titulo:(_liga?'Ativar a randomização':'Desligar a randomização'),
    sub:(_liga?'As parcelas passam a seguir a ordem sorteada.':'O croqui passa a mostrar a ordem do cadastro (T1A, T2A…).'), ok:(_liga?'Ativar':'Desligar'),
    campos:[{id:'m', rotulo:'Motivo', tipo:'textarea', obrigatorio:true}]},
    function(v){ var motivo=v.m;
      study.randomizado=_liga;
      if(study.randomizado) ensureStudyRandomizacao(study);
      try{ logStudyAuditInObject(study,'Randomização', (_liga?'Randomização ativada':'Randomização desligada'), {motivo:motivo, mudancas:[{campo:'Randomizado',de:_liga?'não':'sim',para:_liga?'sim':'não'}], total_mudancas:1}); }catch(e){}
      study._ts=_agoraTS(study._ts); /* sem o carimbo, a mescla empatava e a ordem voltava (603) */
      save();
      openStudyDetail(qid,sid);
      return ''; });
}
/* Há aplicação ou leitura registrada: a ordem das parcelas já é fato de campo. */
function _rzExecucaoRegistrada(study){
  return !!((study.aplicacoes||[]).length || (study.avaliacoes||[]).some(function(a){ return a && a.notas && Object.keys(a.notas).length; }));
}
/* A janela do sorteio trocava study.randomizacao (Salvar ordem, Usar salva,
   Gerar automática) mesmo com o estudo finalizado ou com o campo já instalado,
   sem motivo e sem trilha — o que o interruptor já recusava. Agora passa pela
   mesma porta: finalizado não muda; com execução registrada não muda (é desvio);
   antes disso muda com motivo, e a trilha guarda a ordem de antes e a nova.
   Devolve o motivo, ou null quando não pode/foi cancelado. */
function _rzMotivoParaMudar(qid,sid,study,acao,cb){
  if(_bloqueadoPorFinalizacao(qid,sid)) return null;
  /* Importado sem a ordem do campo: colar a verdadeira é o que falta. */
  if(_rzExecucaoRegistrada(study) && !(study.randomizacao&&study.randomizacao.semCroqui)){
    alert('A ordem das parcelas já está no campo: há aplicação ou leitura registrada neste estudo.\n\nMudar a randomização agora mudaria o croqui e a identificação das parcelas. Se o campo foi instalado em outra ordem, registre um desvio.');
    return null;
  }
  _formulario({titulo:acao, sub:'O croqui passa a seguir a nova ordem das parcelas.', ok:'Mudar a ordem',
    campos:[{id:'m', rotulo:'Motivo', tipo:'textarea', obrigatorio:true}]},
    function(v){ cb(v.m); return ''; });
  return null;
}
/* Texto da ordem atual sem mexer no estudo (ensureStudyRandomizacao grava). */
function _rzTextoAtual(study){
  if(!study.randomizado) return 'ordem do cadastro (sem randomização)';
  try{ return randomizacaoToText(JSON.parse(JSON.stringify(study))); }catch(e){ return '—'; }
}
function _rzMesmaOrdem(a,b){
  function sig(rz){ return ((rz&&rz.ordem)||[]).slice().sort(function(x,y){ return x.parcela-y.parcela; }).map(function(p){ return p.tratId+'|'+p.rep+'|'+(p.colQL||''); }).join(','); }
  return !!(a&&b) && sig(a)===sig(b);
}
function _rzGravar(qid,sid,study,nova,acao,motivo){
  var de=_rzTextoAtual(study), eraRand=!!study.randomizado;
  study.randomizado=true; study.randomizacao=nova;
  var para=_rzTextoAtual(study), mud=[{campo:'Ordem das parcelas',de:de,para:para}];
  if(!eraRand) mud.unshift({campo:'Randomizado',de:'não',para:'sim'});
  try{ logStudyAuditInObject(study,'Randomização',acao,{motivo:motivo,mudancas:mud,total_mudancas:mud.length}); }catch(e){}
  study._ts=_agoraTS(study._ts); /* idem (603) */
  save(); closeRandomizacaoModal(); openStudyDetail(qid,sid);
}
var _rzCtx=null;
function openRandomizacaoModal(qid,sid){
  var q=data[qid]||{}, study=(q.estudos||[]).find(function(s){return s.id===sid});
  if(!study)return;
  /* Abrir a janela é só olhar: a ordem mostrada sai de uma cópia. Antes ela
     ligava study.randomizado e gravava o sorteio no estudo vivo, e qualquer
     gravação seguinte levava isso para o banco sem ninguém ter tocado Salvar. */
  study=normalizeStudy(JSON.parse(JSON.stringify(study))); study.randomizado=true; ensureStudyRandomizacao(study);
  _rzCtx={qid:qid,sid:sid};
  var m=document.getElementById('rzModal');
  if(!m){ m=document.createElement('div'); m.id='rzModal'; m.onclick=function(e){ if(e.target===m) closeRandomizacaoModal(); }; document.body.appendChild(m); }
  var ids=(study.tratamentos||[]).map(function(t){return t.id;}).join(', ');
  m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.78);display:flex;align-items:flex-start;justify-content:center;z-index:3300;overflow:auto;padding:18px 10px';
  m.innerHTML='<div style="background:var(--surface);border:1px solid var(--border);border-radius:12px;width:520px;max-width:96vw;color:var(--text);padding:16px;box-shadow:0 18px 60px rgba(0,0,0,.6)">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><div><div style="font-size:16px;font-weight:800;color:var(--ag-ok)">Randomização</div><div style="font-size:11px;color:var(--text-2);margin-top:2px">'+esc(study.tratamentos.length+' tratamentos × '+study.numRepeticoes+' repetições')+'</div></div><button onclick="closeRandomizacaoModal()" aria-label="Fechar randomização" title="Fechar" style="background:none;border:none;color:var(--text-2);font-size:24px;cursor:pointer">×</button></div>'+
    '<div style="font-size:12px;color:var(--text-2);line-height:1.5;margin-bottom:8px">Cole uma repetição por linha, na ordem das parcelas. Pode usar <b>T1 T3 T2</b> ou só <b>1 3 2</b>. Tratamentos esperados: '+esc(ids)+'.</div>'+
    '<textarea id="rzText" rows="9" style="width:100%;box-sizing:border-box;background:var(--surface-2);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:10px;font:14px ui-monospace,Menlo,monospace;line-height:1.45">'+esc(randomizacaoToText(study))+'</textarea>'+
    '<div id="rzErr" style="min-height:18px;color:var(--ag-err);font-size:12px;margin-top:7px"></div>'+
    '<div style="border-top:1px solid var(--gp-line,#1a2a1a);margin-top:10px;padding-top:10px">'+
      '<div style="font-size:12px;font-weight:800;color:var(--ag-ok);margin-bottom:6px">Biblioteca de randomizações ('+RZLIB.length+'/20)</div>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><input id="rzLibName" value="'+esc(study.codigo||'Randomização')+'" placeholder="Nome para salvar" style="flex:1;min-width:170px;background:var(--surface-2);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:9px;font-size:13px"><button onclick="saveRandomizacaoLibrary()" style="background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:8px;padding:9px 11px;font-weight:800;cursor:pointer">Salvar na biblioteca</button></div>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><select id="rzLibSelect" style="flex:1;min-width:190px;background:var(--surface-2);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:9px;font-size:13px">'+_rzLibOptions(study)+'</select><button onclick="applyRandomizacaoLibrary()" style="background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:9px 11px;font-weight:800;cursor:pointer">Usar salva</button><button onclick="deleteRandomizacaoLibrary()" style="background:var(--ag-err-bg,#3a1a1a);color:var(--ag-err);border:1px solid var(--ag-err-line,#5a2a2a);border-radius:8px;padding:9px 11px;font-weight:800;cursor:pointer">Excluir</button></div>'+
    '</div>'+
    '<div style="display:flex;gap:8px;margin-top:12px"><button onclick="saveRandomizacaoModal()" style="flex:1;background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:8px;padding:11px;font-weight:800;cursor:pointer">Salvar ordem</button><button onclick="resetRandomizacaoAuto()" style="background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:11px;font-weight:800;cursor:pointer">Gerar automática</button><button onclick="closeRandomizacaoModal()" style="background:var(--gp-s2,#222);color:var(--text-2);border:none;border-radius:8px;padding:11px;font-weight:800;cursor:pointer">Cancelar</button></div>'+
  '</div>';
  setTimeout(function(){ var t=document.getElementById('rzText'); if(t)t.focus(); },60);
}
function closeRandomizacaoModal(){ var m=document.getElementById('rzModal'); if(m)m.style.display='none'; _rzCtx=null; }
function saveRandomizacaoModal(){
  if(!_rzCtx)return;
  var q=data[_rzCtx.qid]||{}, study=(q.estudos||[]).find(function(s){return s.id===_rzCtx.sid});
  if(!study)return;
  study=normalizeStudy(study);
  var txt=document.getElementById('rzText').value, parsed=parseRandomizacaoText(study,txt), err=document.getElementById('rzErr');
  if(!parsed.ok){ if(err)err.textContent=parsed.msg; return; }
  var qid=_rzCtx.qid, sid=_rzCtx.sid;
  /* Mesma ordem que já vale: nada a gravar, nada a registrar. */
  if(study.randomizado && _rzMesmaOrdem(study.randomizacao,parsed.randomizacao)){ closeRandomizacaoModal(); return; }
  _rzMotivoParaMudar(qid,sid,study,'Salvar a ordem das parcelas digitada',function(motivo){ _rzGravar(qid,sid,study,parsed.randomizacao,'Ordem das parcelas alterada (digitada)',motivo); });
}
function saveRandomizacaoLibrary(){
  if(!_rzCtx)return;
  var q=data[_rzCtx.qid]||{}, study=(q.estudos||[]).find(function(s){return s.id===_rzCtx.sid});
  if(!study)return;
  study=normalizeStudy(study);
  var txt=document.getElementById('rzText').value, parsed=parseRandomizacaoText(study,txt), err=document.getElementById('rzErr');
  if(!parsed.ok){ if(err)err.textContent=parsed.msg; return; }
  var name=(document.getElementById('rzLibName').value||'Randomização').trim()||'Randomização';
  var key=_studyProtocolKey(study), existing=RZLIB.find(function(x){return x.key===key && x.nome.toLowerCase()===name.toLowerCase();});
  var item=existing||{id:'rz'+Date.now().toString(36)+Math.random().toString(36).slice(2,7)};
  item.nome=name; item.key=key; item.texto=String(txt||'').trim(); item.randomizacao=parsed.randomizacao; item.updatedAt=_agoraTS(item.updatedAt);
  RZLIB=RZLIB.filter(function(x){return x.id!==item.id;});
  RZLIB.unshift(item);
  saveRZLib();
  if(err)err.style.color='#9ac49a',err.textContent='Randomização salva na biblioteca ('+RZLIB.length+'/20).';
  var qid=_rzCtx.qid, sid=_rzCtx.sid;
  setTimeout(function(){ if(_rzCtx) openRandomizacaoModal(qid,sid); },300);
}
function applyRandomizacaoLibrary(){
  if(!_rzCtx)return;
  var sel=document.getElementById('rzLibSelect'), id=sel&&sel.value, item=RZLIB.find(function(x){return x.id===id;});
  if(!item){ var err=document.getElementById('rzErr'); if(err)err.textContent='Escolha uma randomização salva.'; return; }
  var q=data[_rzCtx.qid]||{}, study=(q.estudos||[]).find(function(s){return s.id===_rzCtx.sid});
  if(!study)return;
  study=normalizeStudy(study);
  var parsed=parseRandomizacaoText(study,item.texto), err=document.getElementById('rzErr');
  if(!parsed.ok){ if(err)err.textContent=parsed.msg; return; }
  var qid=_rzCtx.qid, sid=_rzCtx.sid;
  if(study.randomizado && _rzMesmaOrdem(study.randomizacao,parsed.randomizacao)){ closeRandomizacaoModal(); return; }
  _rzMotivoParaMudar(qid,sid,study,'Usar a randomização salva "'+item.nome+'"',function(motivo){ _rzGravar(qid,sid,study,parsed.randomizacao,'Ordem das parcelas alterada (biblioteca: '+item.nome+')',motivo); });
}
function deleteRandomizacaoLibrary(){
  var sel=document.getElementById('rzLibSelect'), id=sel&&sel.value, item=RZLIB.find(function(x){return x.id===id;});
  if(!item)return;
  requireDeletePassword('Excluir a randomização salva "'+item.nome+'".', function(){
    RZLIB=RZLIB.filter(function(x){return x.id!==id;});
    _delRZ[id]=_agoraTS(item.updatedAt); saveDelRZ();
    saveRZLib();
    if(_rzCtx) openRandomizacaoModal(_rzCtx.qid,_rzCtx.sid);
  });
}
function resetRandomizacaoAuto(){
  if(!_rzCtx)return;
  var q=data[_rzCtx.qid]||{}, study=(q.estudos||[]).find(function(s){return s.id===_rzCtx.sid});
  if(!study)return;
  study=normalizeStudy(study);
  if(study.randomizacao&&study.randomizacao.semCroqui){ var _e=document.getElementById('rzErr'); if(_e)_e.textContent='O estudo já tem notas. Cole a ordem instalada no campo.'; return; }
  var qid=_rzCtx.qid, sid=_rzCtx.sid, nova=buildRandomizacao(study);
  if(study.randomizado && _rzMesmaOrdem(study.randomizacao,nova)){ closeRandomizacaoModal(); return; }
  _rzMotivoParaMudar(qid,sid,study,'Gerar a randomização automática',function(motivo){ _rzGravar(qid,sid,study,nova,'Ordem das parcelas alterada (automática)',motivo); });
}

/* ============ AÇÕES RÁPIDAS ============ */
function quickAddAplicacao(){
  if(_bloqueadoPorFinalizacao(curV,curSid)) return;
  var q=data[curV],study=(q.estudos||[]).find(function(s){return s.id===curSid});
  if(!study)return;
  normalizeStudy(study);
  openStudyEditAplicacao("__new__");
}

function quickAddAvaliacao(){
  if(_bloqueadoPorFinalizacao(curV,curSid)) return;
  var q=data[curV],study=(q.estudos||[]).find(function(s){return s.id===curSid});
  if(!study)return;
  normalizeStudy(study);
  openStudyEditAvaliacao("__new__");
}

function removeAplicacao(id){
  var qid=curV, sid=curSid;
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  /* Excluir a aplicação NÃO desfaz a baixa em lote, e quem apaga precisa saber
     disso antes. Evento de lote é append-only: o estorno é um ajuste com motivo,
     na tela do item — apagar o consumo em silêncio faria o inventário mentir sem
     deixar rastro de que um dia bateu. */
  var _apDel=null;
  try{ var _stD=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
       _apDel=_stD&&(_stD.aplicacoes||[]).filter(function(a){return a.id===id;})[0]; }catch(e){}
  var _nCons=((_apDel&&_apDel.consumos)||[]).length;
  var _msgDel='Remover esta aplicação registrada.'+
    (_nCons?(' Atenção: '+_nCons+' '+_nP(_nCons,'baixa em lote já registrada NÃO é desfeita','baixas em lote já registradas NÃO são desfeitas')+' — '+
             'o estorno é um ajuste com motivo, na tela do item.'):'');
  if(!_papelPermite('excluir')) return;
  /* Excluir pede motivo, que vai à trilha (testes de estatística 26/12, item 30). */
  requireDeletePassword(_msgDel, function(motivo){
    motivo=String(motivo||'').trim(); if(!motivo) return;
    safetyBackup('antes de excluir aplicação');
    var q=data[qid],study=(q.estudos||[]).find(function(s){return s.id===sid});
    var ap=study.aplicacoes.find(function(a){return a.id===id});
    var details = ap ? ('Data: ' + (isoToBR(ap.data)||ap.data) + (ap.bbch ? ' (BBCH ' + ap.bbch + ')' : '')) : 'ID: ' + id;
    _markDeleted(study,'_deletedAplicacoes',id);
    study.aplicacoes=study.aplicacoes.filter(function(a){return a.id!==id});
    study._ts=_agoraTS(study._ts);
    logStudyAuditInObject(study, 'Remoção de Aplicação', details+'. Motivo: "'+motivo+'"', {motivo:motivo, alvo:id});
    save();
    openStudyDetail(qid,sid);
  }, {title:'Excluir aplicação', ok:'Excluir', motivo:{rotulo:'Motivo da exclusão'}});
}

function removeAvaliacaoV2(id){
  var qid=curV, sid=curSid;
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  if(!_papelPermite('excluir')) return;
  /* Avaliação assinada: a exclusão pedia só a senha, sem dizer que estava
     assinada nem pedir motivo (validação 23/12, OBS-I). */
  var _avA=null; try{ _avA=((data[qid].estudos||[]).find(function(s){return s.id===sid;}).avaliacoes||[]).find(function(a){return a.id===id;}); }catch(e){}
  var _ass=!!(_avA&&_avA.carimbo&&_avA.carimbo.rubrica);
  var _assQuem=''; try{ var _ca=_avA.carimbo.assinatura||{}; _assQuem=_identidadeBPL(_ca.nome,_ca.por).nome; }catch(e){}
  requireDeletePassword(_ass?('Avaliação assinada'+(_assQuem&&_assQuem!=='Não identificado'?(' por '+_assQuem):'')+'. Remover a avaliação, os resultados e a assinatura. O motivo fica na trilha de auditoria.'):'Remover esta avaliação e os resultados preenchidos nela.', function(motivo){
    motivo=String(motivo||'').trim();
    if(!motivo) return;
    safetyBackup('antes de excluir avaliação');
    var q=data[qid],study=(q.estudos||[]).find(function(s){return s.id===sid});
    var av=study.avaliacoes.find(function(a){return a.id===id});
    var details = av ? ('Data: ' + (isoToBR(av.data)||av.data) + (av.tipo ? ' (' + av.tipo + ')' : '')) : 'ID: ' + id;
    if(av&&av.carimbo&&av.carimbo.rubrica) details+='. Avaliação assinada'+(_assQuem&&_assQuem!=='Não identificado'?(' por '+_assQuem):'')+(av.carimbo.assinatura&&av.carimbo.assinatura.hash?(' (SHA-256 '+av.carimbo.assinatura.hash+')'):'');
    if(motivo) details+='. Motivo: "'+motivo+'"';
    _markDeleted(study,'_deletedAvaliacoes',id);
    study.avaliacoes=study.avaliacoes.filter(function(a){return a.id!==id});
    study._ts=_agoraTS(study._ts);
    logStudyAuditInObject(study, 'Remoção de Avaliação', details, {motivo:motivo, alvo:id});
    save();
    openStudyDetail(qid,sid);
  }, {title:_ass?'Excluir avaliação assinada':'Excluir avaliação', ok:'Excluir', motivo:{rotulo:'Motivo da exclusão'}});
}

function confirmDeleteStudy(qid,sid){
  /* Estudo finalizado esta assinado e com a estatistica congelada: apagar sem
     passar por Reabrir deixaria a trilha sem o motivo da baixa. */
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  if(!_papelPermite('excluir')) return;
  requireDeletePassword('Excluir este estudo e seus resultados. O motivo fica registrado como evento do estudo.', function(motivo){
    motivo=String(motivo||'').trim(); if(!motivo) return;
    safetyBackup('antes de excluir estudo');
    var q=data[qid];
    try{ var _sE=(q.estudos||[]).find(function(s){return s.id===sid;}); if(_sE) logStudyAuditInObject(_sE,'Remoção de Estudo','Estudo '+(_sE.codigo||sid)+' excluído. Motivo: "'+motivo+'"',{motivo:motivo}); }catch(e){}
    _markDeleted(q,'_deletedStudies',sid);
    q.estudos=(q.estudos||[]).filter(function(s){return s.id!==sid});
    save();
    closeStudyDetail();
    showD(qid);
  }, {title:'Excluir estudo', ok:'Excluir', motivo:{rotulo:'Motivo da exclusão'}});
}
