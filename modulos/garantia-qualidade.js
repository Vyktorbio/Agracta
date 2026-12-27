/* AGRACTA — GARANTIA DA QUALIDADE NA FICHA DO ESTUDO
 *
 * A tela das inspeções da GQ (o motor é vendor/gq-core.js): o plano de
 * inspeção do estudo, o registro de cada inspeção feita com os achados, a
 * resposta do Diretor de Estudo a cada achado e a declaração da GQ para o
 * relatório final.
 *
 * A DECLARAÇÃO É PREPARADA, NÃO ASSINADA PELO APP. Quem responde pela GQ
 * assina ela mesma: no app, com a assinatura eletrônica de sempre (SHA-256 do
 * conteúdo + quem, quando, significado), ou no papel, pelo arquivo para
 * imprimir. Se uma inspeção mudar depois, o selo mostra que o conteúdo mudou.
 *
 * Tudo fica no próprio estudo, em `study.gq`, e vai para a nuvem com ele. A
 * assinatura da finalização não cobre `gq`: a GQ pode registrar inspeções e
 * assinar a declaração com o estudo finalizado sem quebrar aquele selo.
 * Cada ação entra na trilha do estudo.
 *
 * Script clássico, carregado antes do app.js. Ao carregar, só define funções.
 */

function _gqHoje(){ try{ return todayISO(); }catch(e){ return new Date().toISOString().slice(0,10); } }
function _gqAutor(){
  var a=_pvAutor(); a.ts=_agoraTS(); return a;
}
function _gqDe(study){
  if(!study.gq||typeof study.gq!=='object') study.gq={inspecoes:[]};
  if(!Array.isArray(study.gq.inspecoes)) study.gq.inspecoes=[];
  return study.gq;
}
function _gqGravar(qid,sid,s,acao,detalhes,msg){
  logStudyAuditInObject(s,acao,detalhes);
  s._ts=_agoraTS(s._ts); save();
  if(msg) _stxToast(msg);
  openStudyDetail(qid,sid);
  return '';
}
function _gqOpcoes(mapa){ return Object.keys(mapa).map(function(k){ return [k,mapa[k]]; }); }
function _gqData(iso){ return iso?isoToBR(iso):'—'; }
function _gqQuem(q){ if(!q) return ''; var n=_identidadeBPL(q.nome,q.por).nome; return n&&n!=='Não identificado'?n:(q.por||''); }

/* ---- a seção na ficha -------------------------------------------------- */
function gqSecaoHtml(qid,sid,study){
  var G=window.GqCore; if(!G||!study) return '';
  var gq=G.doEstudo(study), hoje=_gqHoje(), r=G.resumo(gq,hoje);
  var h='<div class="sd-section" id="study-gq"><div class="sd-section-title">Garantia da qualidade</div>';
  if(!gq.inspecoes.length){
    h+='<div class="pv-card pv-rascunho"><b>Nenhuma inspeção planejada</b><span>A GQ planeja aqui as inspeções das fases críticas, registra o que achou e prepara a declaração do relatório final.</span></div>';
  }else{
    var partes=[r.total+' '+_nP(r.total,'inspeção','inspeções'), r.realizadas+' '+_nP(r.realizadas,'realizada','realizadas')];
    if(r.atrasadas) partes.push(r.atrasadas+' com a data passada');
    if(r.semRelato) partes.push(r.semRelato+' sem data de relato');
    if(r.achadosAbertos) partes.push(r.achadosAbertos+' '+_nP(r.achadosAbertos,'achado em aberto','achados em aberto'));
    h+='<div class="pv-ajuda" data-gq-resumo="1">'+esc(partes.join(' · '))+'</div><div class="pv-lista">';
    G.ordenar(gq.inspecoes).forEach(function(i){ h+=_gqInspecaoHtml(qid,sid,study,i,hoje); });
    h+='</div>';
  }
  h+='<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">'+
     '<button class="btn-sm" onclick="gqPlanejar(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Planejar inspeção</button>'+
     '<button class="btn-sm" onclick="gqDeclaracao(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Declaração da GQ</button></div>';
  var d=gq.declaracao;
  if(d&&d.assinatura&&window.AssinaturaCore){
    h+='<div class="pv-ajuda">Declaração assinada por '+esc(_gqQuem(d.assinatura))+' em '+esc(_agFormatDateTime(d.assinatura.em))+'.</div>'+
       _seloAssinatura(d.assinatura,G.conteudoDeclaracao(study,gq));
  }
  return h+'</div>';
}
/* "Falta relatar" com o relato ao DE já preenchido parecia erro: falta o relato
   à gerência. O estado diz qual falta (rodada de 21/12, B39). */
function _gqEstadoTexto(i,e){
  if(e==='realizada'){
    if(i.relatoDE&&!i.relatoGerencia) return 'Realizada, falta relato à gerência';
    if(!i.relatoDE&&i.relatoGerencia) return 'Realizada, falta relato ao DE';
    return 'Realizada, falta relato ao DE e à gerência';
  }
  return GqCore.ESTADOS[e]||e;
}
function _gqInspecaoHtml(qid,sid,study,i,hoje){
  var G=GqCore, e=G.estado(i,hoje), arg='\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',\''+_jsArg(i.id)+'\'';
  var cor={planejada:'',atrasada:'color:var(--ag-warn,#b07d18)',realizada:'color:var(--ag-warn,#b07d18)',relatada:'color:var(--marca-tinta,#1d5a34)',cancelada:'opacity:.6'}[e]||'';
  var h='<div class="pv-item" data-gq-inspecao="'+esc(i.id)+'"'+(e==='cancelada'?' style="opacity:.65"':'')+'>'+
    '<div><b>'+esc(G.TIPOS[i.tipo]||i.tipo)+' · '+esc(G.rotuloFase(i))+'</b>'+
    '<small style="'+cor+'">'+esc(_gqEstadoTexto(i,e))+'</small></div>';
  if(i.escopo && i.fase!=='outra') h+='<div class="pv-motivo">'+esc(i.escopo)+'</div>';
  var linha=[];
  if(i.prevista) linha.push('Prevista: '+_gqData(i.prevista));
  if(i.inspetor) linha.push('Inspetor: '+i.inspetor);
  if(i.realizada) linha.push('Feita: '+_gqData(i.realizada.data)+(_gqQuem(i.realizada.registradaPor)?' por '+_gqQuem(i.realizada.registradaPor):''));
  if(i.realizada) linha.push('Relato ao DE: '+_gqData(i.relatoDE)+' · à gerência: '+_gqData(i.relatoGerencia));
  if(linha.length) h+='<div class="pv-motivo">'+esc(linha.join(' · '))+'</div>';
  if(i.realizada&&i.realizada.resumo) h+='<div>'+esc(i.realizada.resumo)+'</div>';
  if(i.realizada&&G.semIndependencia(study,i.realizada.registradaPor))
    h+='<div class="pv-motivo" style="color:var(--ag-warn,#b07d18)">Registrada pelo responsável do estudo. A GQ precisa ser independente de quem conduz o estudo.</div>';
  if(i.cancelada) h+='<div class="pv-motivo">Cancelada: '+esc(i.cancelada.motivo)+(_gqQuem(i.cancelada.por)?' · '+esc(_gqQuem(i.cancelada.por)):'')+'</div>';
  var acs=(i.achados||[]);
  if(acs.length){
    h+='<ul style="margin:6px 0 0;padding-left:18px">'+acs.map(function(a){
      var aa='\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',\''+_jsArg(i.id)+'\',\''+_jsArg(a.id)+'\'';
      var s='<li data-gq-achado="'+esc(a.id)+'" style="margin-bottom:5px"><b>Achado '+esc(String(a.n))+'</b> · '+esc(G.GRAVIDADES[a.gravidade]||a.gravidade)+': '+esc(a.descricao)+
        (a.requisito?'<br><small>Requisito: '+esc(a.requisito)+'</small>':'');
      if(a.resposta) s+='<br><small>Resposta do DE: '+esc(a.resposta.texto)+(a.resposta.acao?(' · Ação: '+esc(a.resposta.acao)):'')+(_gqQuem(a.resposta.por)?' · '+esc(_gqQuem(a.resposta.por)):'')+'</small>';
      (a.reaberturas||[]).forEach(function(r){
        s+='<br><small>Reaberto'+(r.motivo?(': '+esc(r.motivo)):'')+(_gqQuem(r.por)?' · '+esc(_gqQuem(r.por)):'')+'</small>';
      });
      if(a.encerrado) s+='<br><small>Encerrado pela GQ'+(a.encerrado.comentario?(': '+esc(a.encerrado.comentario)):'')+(_gqQuem(a.encerrado.por)?' · '+esc(_gqQuem(a.encerrado.por)):'')+'</small>'+
              '<br><button class="btn-sm" style="margin-top:4px" onclick="gqReabrir('+aa+')">Reabrir</button>';
      else s+='<br><button class="btn-sm" style="margin-top:4px" onclick="gqResponder('+aa+')">'+(a.resposta?'Mudar resposta':'Responder')+'</button> '+
              '<button class="btn-sm" style="margin-top:4px" onclick="gqEncerrar('+aa+')">Encerrar</button>';
      return s+'</li>';
    }).join('')+'</ul>';
  }
  if(e!=='cancelada'){
    h+='<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">';
    h+='<button class="btn-sm" onclick="gqRealizar('+arg+')">'+(i.realizada?'Corrigir datas':'Registrar inspeção feita')+'</button>';
    if(i.realizada) h+='<button class="btn-sm" onclick="gqAchado('+arg+')">Registrar achado</button>';
    else h+='<button class="btn-sm" onclick="gqCancelar('+arg+')">Cancelar</button>';
    h+='</div>';
  }
  return h+'</div>';
}

/* ---- ações ------------------------------------------------------------- */
function gqPlanejar(qid,sid){
  var G=window.GqCore; if(!G||!_estudoDe(qid,sid)) return;
  _formulario({titulo:'Planejar inspeção da GQ', sub:'Escolha o tipo e a fase. A data e o inspetor podem ficar para depois.', ok:'Planejar',
    campos:[{id:'tipo', rotulo:'Tipo', tipo:'select', valor:'estudo', opcoes:_gqOpcoes(G.TIPOS), obrigatorio:true},
            {id:'fase', rotulo:'Fase do estudo', tipo:'select', valor:'aplicacao', opcoes:[['','(instalação ou processo)']].concat(_gqOpcoes(G.FASES)), dica:'Para inspeção de instalação ou de processo, deixe em branco e descreva abaixo.'},
            {id:'escopo', rotulo:'O que será inspecionado', tipo:'text', dica:'Obrigatório para instalação, processo ou fase "Outra". Ex.: sala de preparo de calda.'},
            {id:'prevista', rotulo:'Data prevista', tipo:'date'},
            {id:'inspetor', rotulo:'Inspetor da GQ', tipo:'text'}]},
    function(v){
      var s=_estudoDe(qid,sid); if(!s) return 'Estudo não encontrado.';
      var i; try{ i=G.planejar(v,_gqAutor()); }catch(e){ return e.message; }
      _gqDe(s).inspecoes.push(i);
      return _gqGravar(qid,sid,s,'Garantia da qualidade','Inspeção planejada: '+G.TIPOS[i.tipo]+' · '+G.rotuloFase(i)+(i.prevista?(' para '+isoToBR(i.prevista)):'')+(i.inspetor?(' · inspetor '+i.inspetor):'')+'.','✓ Inspeção planejada');
    });
}
function gqRealizar(qid,sid,iid){
  var G=window.GqCore, s0=_estudoDe(qid,sid), i0=s0&&G?G.achar(G.doEstudo(s0),iid):null; if(!i0) return;
  var r=i0.realizada||{};
  _formulario({titulo:'Inspeção feita', sub:G.TIPOS[i0.tipo]+' · '+G.rotuloFase(i0)+'. As datas de relato entram na declaração; podem ser completadas depois.', ok:'Salvar',
    campos:[{id:'data', rotulo:'Data da inspeção', tipo:'date', valor:r.data||_gqHoje(), obrigatorio:true},
            {id:'relatoDE', rotulo:'Resultado relatado ao Diretor de Estudo em', tipo:'date', valor:i0.relatoDE||''},
            {id:'relatoGerencia', rotulo:'Resultado relatado à gerência em', tipo:'date', valor:i0.relatoGerencia||''},
            {id:'resumo', rotulo:'Resumo da inspeção', tipo:'textarea', valor:r.resumo||''}]},
    function(v){
      var s=_estudoDe(qid,sid), i=s?G.achar(_gqDe(s),iid):null; if(!i) return 'Inspeção não encontrada.';
      var _rAnt=(i.realizada&&i.realizada.resumo&&i.realizada.resumo!==String(v.resumo||'').trim())?(', resumo: "'+String(i.realizada.resumo).slice(0,200)+(String(i.realizada.resumo).length>200?'…':'')+'"'):'';
      var antes=i.realizada?(' (antes: '+_gqData(i.realizada.data)+', DE '+_gqData(i.relatoDE)+', gerência '+_gqData(i.relatoGerencia)+_rAnt+')'):'';
      var reg=i.realizada&&i.realizada.registradaPor;
      try{ G.realizar(i,v,_gqAutor(),_gqHoje()); }catch(e){ return e.message; }
      if(reg) i.realizada.registradaPor=reg; /* quem inspecionou não muda por uma correção de data */
      if(G.semIndependencia(s,i.realizada.registradaPor)) alert('Atenção: você é o responsável por este estudo. A BPL pede que a GQ seja independente de quem conduz o estudo; o aviso fica no registro.');
      return _gqGravar(qid,sid,s,'Garantia da qualidade',(antes?'Inspeção corrigida: ':'Inspeção realizada: ')+G.rotuloFase(i)+' em '+isoToBR(i.realizada.data)+' · relato ao DE '+_gqData(i.relatoDE)+' · à gerência '+_gqData(i.relatoGerencia)+antes+'.','✓ Inspeção registrada');
    });
}
function gqCancelar(qid,sid,iid){
  var G=window.GqCore, s0=_estudoDe(qid,sid), i0=s0&&G?G.achar(G.doEstudo(s0),iid):null; if(!i0) return;
  _formulario({titulo:'Cancelar inspeção', sub:G.rotuloFase(i0)+'. A inspeção continua no registro, marcada como cancelada.', ok:'Cancelar inspeção',
    campos:[{id:'motivo', rotulo:'Motivo', tipo:'textarea', obrigatorio:true}]},
    function(v){
      var s=_estudoDe(qid,sid), i=s?G.achar(_gqDe(s),iid):null; if(!i) return 'Inspeção não encontrada.';
      try{ G.cancelar(i,v.motivo,_gqAutor()); }catch(e){ return e.message; }
      return _gqGravar(qid,sid,s,'Garantia da qualidade','Inspeção cancelada: '+G.rotuloFase(i)+' · motivo: '+v.motivo,'Inspeção cancelada');
    });
}
function gqAchado(qid,sid,iid){
  var G=window.GqCore, s0=_estudoDe(qid,sid), i0=s0&&G?G.achar(G.doEstudo(s0),iid):null; if(!i0) return;
  _formulario({titulo:'Registrar achado', sub:G.rotuloFase(i0)+' · inspeção de '+_gqData(i0.realizada&&i0.realizada.data), ok:'Registrar achado',
    campos:[{id:'descricao', rotulo:'O que foi encontrado', tipo:'textarea', obrigatorio:true},
            {id:'gravidade', rotulo:'Gravidade', tipo:'select', valor:'menor', opcoes:_gqOpcoes(G.GRAVIDADES), obrigatorio:true},
            {id:'requisito', rotulo:'Requisito ou POP', tipo:'text', dica:'Ex.: POP 12, item 5.3.'}]},
    function(v){
      var s=_estudoDe(qid,sid), i=s?G.achar(_gqDe(s),iid):null; if(!i) return 'Inspeção não encontrada.';
      var a; try{ a=G.novoAchado(i,v,_gqAutor()); }catch(e){ return e.message; }
      return _gqGravar(qid,sid,s,'Garantia da qualidade','Achado '+a.n+' ('+G.GRAVIDADES[a.gravidade]+') na inspeção de '+G.rotuloFase(i)+': '+a.descricao,'✓ Achado registrado');
    });
}
function gqResponder(qid,sid,iid,aid){
  var G=window.GqCore, s0=_estudoDe(qid,sid), a0=s0&&G?G.achar(G.doEstudo(s0),iid,aid):null; if(!a0) return;
  var r=a0.resposta||{};
  _formulario({titulo:'Resposta ao achado '+a0.n, sub:a0.descricao, ok:'Salvar resposta',
    campos:[{id:'texto', rotulo:'Resposta do Diretor de Estudo', tipo:'textarea', valor:r.texto||'', obrigatorio:true},
            {id:'acao', rotulo:'Ação corretiva', tipo:'textarea', valor:r.acao||''}]},
    function(v){
      var s=_estudoDe(qid,sid), a=s?G.achar(_gqDe(s),iid,aid):null; if(!a) return 'Achado não encontrado.';
      var antes=a.resposta?(' (antes: '+a.resposta.texto+(a.resposta.acao?(' · ação: '+a.resposta.acao):'')+')'):'';
      try{ G.responder(a,v,_gqAutor()); }catch(e){ return e.message; }
      var i=G.achar(s.gq,iid); if(i) i._ts=_agoraTS(i._ts);
      return _gqGravar(qid,sid,s,'Garantia da qualidade','Resposta ao achado '+a.n+': '+v.texto+(v.acao?(' · ação: '+v.acao):'')+antes,'✓ Resposta registrada');
    });
}
function gqEncerrar(qid,sid,iid,aid){
  var G=window.GqCore, s0=_estudoDe(qid,sid), a0=s0&&G?G.achar(G.doEstudo(s0),iid,aid):null; if(!a0) return;
  _formulario({titulo:'Encerrar achado '+a0.n, sub:a0.resposta?('Resposta: '+a0.resposta.texto):'Ainda sem resposta do Diretor de Estudo: explique por que encerrar.', ok:'Encerrar achado',
    campos:[{id:'comentario', rotulo:'Comentário da GQ', tipo:'textarea', obrigatorio:!a0.resposta}]},
    function(v){
      var s=_estudoDe(qid,sid), a=s?G.achar(_gqDe(s),iid,aid):null; if(!a) return 'Achado não encontrado.';
      /* A BPL pede GQ independente: avisa (não trava) quando quem encerra
         conduz o estudo ou foi quem respondeu como Diretor de Estudo. */
      var eu=_gqEu(), mesma=G.semIndependencia(s,eu)||(!!eu&&!!a.resposta&&_gqEmail(a.resposta.por)===eu);
      if(mesma && !confirm('Você conduz este estudo ou respondeu a este achado. A BPL pede que a GQ encerre de forma independente. Encerrar mesmo assim?')) return 'Encerramento cancelado.';
      try{ G.encerrar(a,v.comentario,_gqAutor()); }catch(e){ return e.message; }
      var i=G.achar(s.gq,iid); if(i) i._ts=_agoraTS(i._ts);
      return _gqGravar(qid,sid,s,'Garantia da qualidade','Achado '+a.n+' encerrado pela GQ'+_gqFrase(v.comentario)+(mesma?' Encerrado pela mesma pessoa que conduz o estudo ou respondeu ao achado.':''),'✓ Achado encerrado');
    });
}
function gqReabrir(qid,sid,iid,aid){
  var G=window.GqCore, s0=_estudoDe(qid,sid), a0=s0&&G?G.achar(G.doEstudo(s0),iid,aid):null; if(!a0) return;
  _formulario({titulo:'Reabrir achado '+a0.n, sub:'O encerramento continua no registro. O achado volta a pedir resposta e encerramento.', ok:'Reabrir achado',
    campos:[{id:'motivo', rotulo:'Motivo', tipo:'textarea', obrigatorio:true}]},
    function(v){
      var s=_estudoDe(qid,sid), a=s?G.achar(_gqDe(s),iid,aid):null; if(!a) return 'Achado não encontrado.';
      try{ G.reabrir(a,v.motivo,_gqAutor()); }catch(e){ return e.message; }
      var i=G.achar(s.gq,iid); if(i) i._ts=_agoraTS(i._ts);
      return _gqGravar(qid,sid,s,'Garantia da qualidade','Achado '+a.n+' reaberto'+_gqFrase(v.motivo),'Achado reaberto');
    });
}
/* ": texto." sem ponto duplo quando o texto já termina em ponto. */
function _gqFrase(t){ t=String(t||'').trim(); if(!t) return '.'; return ': '+t+(/[.!?…]$/.test(t)?'':'.'); }
function _gqEu(){ return String((typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'').toLowerCase(); }
function _gqEmail(q){ return String((q&&(q.por||q))||'').toLowerCase(); }

/* ---- declaração -------------------------------------------------------- */
function gqDeclaracao(qid,sid){
  var G=window.GqCore, s=_estudoDe(qid,sid); if(!G||!s) return;
  try{ _calcCss(); }catch(e){}
  var gq=G.doEstudo(s), c=G.conferirDeclaracao(s,gq,_gqHoje());
  var ov=document.getElementById('gqDeclOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='gqDeclOvl'; ov.className='calc-ovl'; document.body.appendChild(ov); }
  ov.onclick=function(e){ if(e.target===ov) ov.style.display='none'; };
  var fechar='document.getElementById(\'gqDeclOvl\').style.display=\'none\'';
  var h='<div class="calc-box" style="max-width:560px"><div class="calc-top"><div class="calc-title">Declaração da GQ</div>'+
    '<button class="calc-x" onclick="'+fechar+'" aria-label="Fechar">×</button></div>'+
    '<div class="calc-sub">O app prepara a declaração. Quem responde pela GQ confere e assina: aqui, com a assinatura eletrônica, ou no papel, pelo arquivo para imprimir.</div>';
  var imp=c.pronta?_gqImpede(s):'';
  if(imp) h+='<div class="study-close-check attention" data-gq-impede="1" style="margin-top:8px"><b>Assinatura no app</b><div>'+esc(imp)+'</div><div id="gqSemGente"></div></div>';
  /* Sem ninguém com o papel de GQ, a lista do que falta diz isso também, e não
     só quando o resto já está pronto (rodada de confirmação 6.4.8, N7). */
  if(c.bloqueios.length) h+='<div class="study-close-check attention" style="margin-top:8px"><b>Falta antes de assinar</b><ul>'+c.bloqueios.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'<li id="gqSemGenteLi" style="display:none"></li></ul></div>';
  if(c.avisos.length) h+='<div class="study-close-check" style="margin-top:8px"><b>Confira</b><ul>'+c.avisos.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul></div>';
  h+='<div class="calc-sub" data-gq-texto="1" style="white-space:pre-line;line-height:1.45;margin-top:10px;border:1px solid var(--border,#26322b);border-radius:10px;padding:10px">'+esc(G.textoDeclaracao(s,gq))+'</div>';
  if(gq.declaracao&&gq.declaracao.assinatura) h+=_seloAssinatura(gq.declaracao.assinatura,G.conteudoDeclaracao(s,gq));
  h+='<div class="calc-actions" style="flex-wrap:wrap">'+
     '<button class="calc-close" onclick="gqBaixarDeclaracao(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">'+(c.pronta?'Baixar para imprimir':'Baixar rascunho')+'</button>'+
     (c.pronta&&!imp?'<button class="calc-copy" onclick="gqAssinarDeclaracao(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Assinar como GQ</button>':'')+
     '<button class="calc-close" onclick="'+fechar+'">Fechar</button></div></div>';
  ov.innerHTML=h; ov.style.display='flex';
  if(window.AgractaPapeis&&AgractaPapeis.haGq) AgractaPapeis.haGq().then(function(ha){
    if(ha!==false) return;
    var t='Ninguém tem o papel de GQ ainda: o administrador marca a pessoa no Painel Admin.';
    var x=document.getElementById('gqSemGente'); if(x) x.textContent=t;
    var li=document.getElementById('gqSemGenteLi'); if(li&&!x){ li.textContent=t; li.style.display=''; }
  }).catch(function(){});
}
/* Por que quem está logado não assina esta declaração; '' quando pode. */
function _gqImpede(s){
  var como=window.GqCore.conduz(s,_gqEu());
  if(como) return 'Quem conduz o estudo não assina como GQ: você '+como+'.';
  try{ if(window.AgractaPapeis&&AgractaPapeis.souGq()) return ''; }catch(e){}
  return 'Só quem tem o papel de GQ assina a declaração.';
}
/* Assina quem está logado, pelo toque em "Assinar" de sempre. O app nunca
   assina sozinho e não escolhe a pessoa. */
function gqAssinarDeclaracao(qid,sid,_conferido){
  var G=window.GqCore, s=_estudoDe(qid,sid); if(!G||!s||!window.AssinaturaCore) return;
  var c=G.conferirDeclaracao(s,G.doEstudo(s),_gqHoje());
  if(!c.pronta){ alert('A declaração ainda não está pronta:\n• '+c.bloqueios.join('\n• ')); return; }
  /* O papel é lido no servidor antes: trocado no Painel Admin, vale na hora. */
  if(!_conferido&&window.AgractaPapeis&&AgractaPapeis.conferirGq){ AgractaPapeis.conferirGq().then(function(ok){ if(ok) gqAssinarDeclaracao(qid,sid,true); }); return; }
  var imp=_gqImpede(s); if(imp){ alert(imp); return; }
  var ov=document.getElementById('gqDeclOvl'); if(ov) ov.style.display='none';
  openRubrica(function(ok){
    if(!ok){ _stxToast('Declaração não assinada.'); return; }
    var st=_estudoDe(qid,sid); if(!st) return;
    var imp2=_gqImpede(st); if(imp2){ alert(imp2); return; }
    var gq=_gqDe(st), cont=G.conteudoDeclaracao(st,gq);
    var antes=gq.declaracao&&gq.declaracao.assinatura;
    gq.declaracao={assinatura:_assinaturaNova('gq.declaracao',cont,'Declaração da Garantia da Qualidade'), inspecoes:cont.inspecoes.length, _ts:_agoraTS()};
    _gqGravar(qid,sid,st,'Garantia da qualidade','Declaração da GQ assinada ('+cont.inspecoes.length+' '+_nP(cont.inspecoes.length,'inspeção','inspeções')+'). Assinatura SHA-256 '+gq.declaracao.assinatura.hash+'.'+(antes?(' Substitui a assinatura de '+_gqQuem(antes)+' de '+_agFormatDateTime(antes.em)+'.'):''),'✓ Declaração da GQ assinada');
  }, 'Declaração da Garantia da Qualidade de '+(s.codigo||s.id));
}
/* Página HTML para imprimir e assinar à mão. Feita com o que está no
   aparelho; a assinatura eletrônica, se houver, sai junto com o hash. */
function gqDeclaracaoHtml(study){
  var G=GqCore, gq=G.doEstudo(study), linhas=G.linhasDeclaracao(gq), d=gq.declaracao, ass=d&&d.assinatura;
  var conf=ass&&window.AssinaturaCore?AssinaturaCore.conferir(ass,G.conteudoDeclaracao(study,gq)):null;
  var cod=study.codigo||study.id||'';
  /* Declaração ainda não pronta sai como rascunho, sem linhas de assinatura e
     sem afirmar inspeção que não houve (testadores 26/12, E8). */
  var pc=G.conferirDeclaracao(study,gq,_gqHoje());
  if(!pc.pronta){
    var rasc='<h1>Declaração da Garantia da Qualidade — RASCUNHO</h1>'+
      '<p><b>Estudo:</b> '+esc(cod)+(study.descricao?(' — '+esc(study.descricao)):'')+'</p>'+
      '<p class="rasc"><b>Rascunho: não vale como declaração.</b> Falta antes de assinar:</p><ul>'+pc.bloqueios.map(function(b){ return '<li>'+esc(b)+'</li>'; }).join('')+'</ul>'+
      (linhas.length?('<table><thead><tr><th>Tipo de inspeção</th><th>Fase inspecionada</th><th>Data da inspeção</th><th>Relatado ao Diretor de Estudo</th><th>Relatado à gerência</th></tr></thead><tbody>'+
        linhas.map(function(l){ return '<tr><td>'+esc(l.tipoRotulo)+'</td><td>'+esc(l.fase)+'</td><td>'+esc(G.dataBR(l.data))+'</td><td>'+esc(G.dataBR(l.relatoDE))+'</td><td>'+esc(G.dataBR(l.relatoGerencia))+'</td></tr>'; }).join('')+'</tbody></table>')
        :'<p>Nenhuma inspeção da Unidade de Garantia da Qualidade foi realizada neste estudo até agora.</p>');
    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Rascunho da declaração da GQ · '+esc(cod)+'</title>'+
      '<style>body{font:13px/1.5 Arial,Helvetica,sans-serif;color:#111;max-width:760px;margin:24px auto;padding:0 16px}h1{font-size:18px;text-align:center}'+
      'table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #444;padding:5px 6px;text-align:left;vertical-align:top}th{background:#eee}'+
      '.rasc{border:2px solid #b00;padding:6px}@media print{body{margin:0}}</style></head><body>'+rasc+'</body></html>';
  }
  var corpo='<h1>Declaração da Garantia da Qualidade</h1>'+
    '<p><b>Estudo:</b> '+esc(cod)+(study.descricao?(' — '+esc(study.descricao)):'')+'</p>'+
    '<p>Este estudo foi inspecionado pela Unidade de Garantia da Qualidade de acordo com os Princípios das Boas Práticas de Laboratório. As inspeções, as fases inspecionadas e as datas em que os resultados foram relatados ao Diretor de Estudo e à gerência estão abaixo.</p>'+
    '<table><thead><tr><th>Tipo de inspeção</th><th>Fase inspecionada</th><th>Data da inspeção</th><th>Relatado ao Diretor de Estudo</th><th>Relatado à gerência</th></tr></thead><tbody>'+
    (linhas.length?linhas.map(function(l){ return '<tr><td>'+esc(l.tipoRotulo)+'</td><td>'+esc(l.fase)+'</td><td>'+esc(G.dataBR(l.data))+'</td><td>'+esc(G.dataBR(l.relatoDE))+'</td><td>'+esc(G.dataBR(l.relatoGerencia))+'</td></tr>'; }).join('')
                 :'<tr><td colspan="5">Nenhuma inspeção realizada.</td></tr>')+
    '</tbody></table>'+
    '<p>A Garantia da Qualidade declara que o relatório final descreve com exatidão os métodos e os procedimentos do estudo e reflete os dados brutos.</p>';
  if(ass) corpo+='<p class="eletr">Assinada eletronicamente por '+esc(_gqQuem(ass))+(ass.por?(' ('+esc(ass.por)+')'):'')+' em '+esc(_agFormatDateTime(ass.em))+'. SHA-256 '+esc(ass.hash)+'.'+(conf&&!conf.ok?' <b>Atenção: as inspeções mudaram depois desta assinatura.</b>':'')+'</p>';
  corpo+='<div class="ass"><div>Nome (Garantia da Qualidade)</div><div>Assinatura</div><div>Data</div></div>';
  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Declaração da GQ · '+esc(cod)+'</title>'+
    '<style>body{font:13px/1.5 Arial,Helvetica,sans-serif;color:#111;max-width:760px;margin:24px auto;padding:0 16px}h1{font-size:18px;text-align:center}'+
    'table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #444;padding:5px 6px;text-align:left;vertical-align:top}th{background:#eee}'+
    '.eletr{font-size:11px;color:#333;border:1px solid #999;padding:6px;word-break:break-all}'+
    '.ass{display:flex;gap:18px;margin-top:56px}.ass div{flex:1;border-top:1px solid #111;padding-top:4px;font-size:11px}'+
    '@media print{body{margin:0}}</style></head><body>'+corpo+'</body></html>';
}
function gqBaixarDeclaracao(qid,sid){
  var s=_estudoDe(qid,sid); if(!s||!window.GqCore) return;
  var nome='Declaracao_GQ_'+String(s.codigo||s.id||'estudo').replace(/[^\w.-]+/g,'_')+'.html';
  var blob=new Blob([gqDeclaracaoHtml(s)],{type:'text/html;charset=utf-8'});
  var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ try{ URL.revokeObjectURL(a.href); }catch(e){} },2000);
  var _pr=false; try{ _pr=window.GqCore.conferirDeclaracao(s,window.GqCore.doEstudo(s),_gqHoje()).pronta; }catch(e){}
  _stxToast(_pr?'Arquivo baixado: abra e imprima para assinar à mão.':'Rascunho baixado: ainda não vale como declaração.');
}
