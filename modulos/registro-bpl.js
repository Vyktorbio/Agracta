/* AGRACTA — FINALIZAÇÃO, PROTOCOLO VIVO, ASSINATURA E DIÁRIO DAS AVALIAÇÕES
 *
 * Tirado do app.js na versão 492, sem mudar o corpo de nenhuma função.
 * Aqui mora o que dá valor de registro BPL ao estudo: a finalização (fecha
 * o estudo com reautenticação, guarda o retrato da estatística e bloqueia a
 * edição) e a reabertura, o protocolo vivo (aprovação, emendas e desvios),
 * a assinatura eletrônica no lugar da rubrica desenhada, o diário das
 * avaliações no aparelho (IndexedDB, com exportar e recuperar) e o gravar e
 * assinar a avaliação.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e constantes;
 * não lê o aparelho.
 */

/* ===== FINALIZAÇÃO DO ESTUDO (BPL) =========================================
   Fecha o estudo: senha (reautenticação de verdade no Firebase, o mesmo caminho
   da exclusão), rubrica por toque, carimbo de quem e quando — e a ESTATÍSTICA
   CONGELADA junto do estudo.

   Congelar a estatística é o ponto: até aqui ela era recalculada no aparelho
   toda vez que alguém abria a folha, então o número do relatório dependia da
   versão do app que rodou por último. Em BPL o resultado é do dia em que foi
   assinado — a partir da finalização é o retrato salvo que vale, não o recálculo.

   Depois de finalizado o estudo fica somente-leitura e some da agenda. Reabrir
   exige senha de novo, pede o motivo e fica na trilha de auditoria. */
function estudoFinalizado(s){ return !!(s && s.finalizacao && s.finalizacao.em); }
function _estudoDe(qid,sid){
  var q=data[qid]||{}; return (q.estudos||[]).find(function(x){ return x && x.id===sid; });
}
/* Retrato da estatística: ANOVA-DBC + Tukey de cada (avaliação × variável).
   Guarda também o que NÃO deu para calcular e por quê — silêncio aqui viraria
   "esta avaliação não tinha estatística", que é diferente de "faltava dado". */
function _statSnapshot(s){
  var out={ gerado:new Date().toISOString(), motor:'statDBC/Tukey 0,05', itens:[], semAnalise:[] };
  var base=(typeof _pranchaBase==='function')?_pranchaBase(s):null;
  (s.avaliacoes||[]).forEach(function(av){
    var daa=null;
    try{ var dt=pD(isoToBR(av.data))||pD(av.data); if(base&&base.data&&dt&&!isNaN(dt)) daa=daysBetween(base.data,dt); }catch(e){}
    var mom=avMomento(av,daa);
    (av.variaveis||[]).forEach(function(v){
      var r=null; try{ r=statDBC(s,av,v); }catch(e){ r=null; }
      var rep=null; try{ rep=estudoTemReplicacao(s,av,v); }catch(e){}
      var _pv=false; try{ _pv=_avEhPrevia(s,av); }catch(e){}
      if(r&&_pv){ r=JSON.parse(JSON.stringify(r)); r.letras={}; }
      if(r) out.itens.push({ avId:av.id, data:av.data, momento:mom.rotulo, variavel:v, stat:r,
                             desenho:(rep&&rep.rotulo)||'', previa:_pv||undefined });
      else {
        /* O MOTIVO vai gravado. "Sem análise" e "sem análise porque o ensaio em
           faixas não tem trechos" são coisas diferentes para quem audita depois. */
        out.semAnalise.push({ avId:av.id, data:av.data, momento:mom.rotulo, variavel:v,
                              porque:(rep && rep.motivo) ? rep.motivo
                                   : 'grade incompleta ou menos de 2 tratamentos/repetições' });
      }
    });
  });
  return out;
}
/* Checklist de fechamento. Não inventa um segundo status: lê o próprio estudo e
   explica, antes da senha/rubrica, o que ainda está incompleto. A pessoa pode
   fechar um ensaio excepcional, mas nunca sem enxergar a pendência que entrará
   no dossiê. */
/* "auto_2026-11-25|Severidade" é a chave do cálculo; a pessoa lê "AV 1 (25/11) · Severidade". */
function _bioJobRotulo(s, jobKey){
  var k=String(jobKey||''), i=k.indexOf('|'), avId=i>=0?k.slice(0,i):k, v=i>=0?k.slice(i+1):'';
  /* análises da variável inteira, não de uma avaliação */
  if(avId==='__forense__') return 'Triagem ao longo do tempo'+(v?' · '+v:'');
  if(avId==='__tempo__') return 'Mortalidade no tempo'+(v?' · '+v:'');
  var avs=((s&&s.avaliacoes)||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||'')); });
  var n=-1; for(var j=0;j<avs.length;j++){ if(avs[j]&&avs[j].id===avId){ n=j; break; } }
  if(n<0) return k;
  var d=String(avs[n].data||''), dm=/^\d{4}-\d{2}-\d{2}/.test(d)?(d.slice(8,10)+'/'+d.slice(5,7)):d;
  return 'AV '+(n+1)+(dm?' ('+dm+')':'')+(v?' · '+v:'');
}
function _studyFinalizationReview(qid,s){
  s=normalizeStudy(s); var q=data[qid]||{}, issues=[], notes=[], avisos=[];
  var crop=studyCultura(s,q), test=''; try{test=studyTestemunha(s);}catch(e){}
  if(!crop && !isQuadraLab(qid)) issues.push('Cultura não informada');
  if((s.tratamentos||[]).length<2) issues.push('Menos de 2 tratamentos');
  if(!test) issues.push('Testemunha de referência não definida');
  var nap=Math.max(1,parseInt(s.numAplicacoes)||1), apl=(s.aplicacoes||[]).length;
  if(apl<nap) issues.push((nap-apl)+' '+_nP((nap-apl),'aplicação ainda não registrada','aplicações ainda não registradas'));
  var avs=s.avaliacoes||[], progresso=AvaliacaoCore.estudo(s), feitas=progresso.started;
  if(!avs.length) issues.push('Nenhuma avaliação cadastrada');
  else {
    if(progresso.vazias) issues.push(progresso.vazias+' '+_nP(progresso.vazias,'avaliação','avaliações')+' sem lançamento');
    if(progresso.parciais) issues.push(progresso.parciais+' '+_nP(progresso.parciais,'avaliação parcialmente preenchida','avaliações parcialmente preenchidas'));
    if(progresso.semGrade) issues.push(progresso.semGrade+' '+_nP(progresso.semGrade,'avaliação','avaliações')+' sem grade definida');
  }
  if(progresso.pending) issues.push(progresso.pending+' '+_nP(progresso.pending,'valor de parcela incompleto','valores de parcela incompletos')+', incluindo subamostras e leituras previstas');
  var jobs=(typeof _bioestatJobs==='function')?_bioestatJobs(qid,s):[];
  if(feitas && !jobs.length) issues.push('Nenhuma comparação estatística válida');
  var avancado=_bioestatSnapshotAvancado(qid,s);
  avancado.pendencias.forEach(function(p){notes.push(_bioJobRotulo(s,p.jobKey)+': '+(p.estado==='erro'?('erro de cálculo — '+p.motivo):(p.motivo==='Não calculado no fechamento'?'ainda não calculada':p.motivo)));});
  if(avancado.indisponiveis.length)notes.push(avancado.indisponiveis.length+' '+_nP(avancado.indisponiveis.length,'combinação avaliação/variável','combinações avaliação/variável')+' sem comparação automática; resultados descritivos preservados.');
  try{ if(!_currentUserName()) notes.push('O nome do responsável será solicitado na assinatura'); }catch(e){}
  try{
    var _pvi=window.ProtocoloVivoCore?ProtocoloVivoCore.info(s):null;
    if(_pvi && !_pvi.aprovado) avisos.push('Protocolo não aprovado no app: o estudo fecha sem versão de protocolo');
    if(_pvi && _pvi.aprovado) notes.push('Protocolo versão '+_pvi.versao+(_pvi.emendas?(' · '+_pvi.emendas+' '+_nP(_pvi.emendas,'emenda','emendas')+''):''));
    var _pvd=_pvDiverge(s); if(_pvd.length) avisos.push('Estudo diferente do protocolo aprovado: '+_pvd.slice(0,4).map(ProtocoloVivoCore.textoDiferenca).join(' · ')+(_pvd.length>4?' · e mais '+(_pvd.length-4):''));
    if((s.desvios||[]).length) notes.push((s.desvios||[]).length+' '+_nP((s.desvios||[]).length,'desvio de protocolo registrado','desvios de protocolo registrados'));
  }catch(e){}
  /* Achado da GQ em aberto não impede finalizar (a GQ trabalha depois do
     fechamento), mas quem assina precisa saber que ele existe. */
  try{
    if(window.GqCore){
      var _gqAb=GqCore.resumo(GqCore.doEstudo(s),(typeof todayISO==='function'?todayISO():new Date().toISOString().slice(0,10))).achadosAbertos;
      if(_gqAb) avisos.push(_gqAb+' '+_nP(_gqAb,'achado da garantia da qualidade em aberto','achados da garantia da qualidade em aberto'));
    }
  }catch(e){}
  /* As contagens acima são o que o dossiê sempre guardou e continuam intactas.
     A lista concreta entra ao lado: três anos depois, "2 parcelas sem avaliação
     · 7 DAA" diz o que "3 avaliação(ões) sem lançamento" nunca disse. */
  /* Avaliação com nota e sem assinatura, protocolo não aprovado e achado da GQ
     aberto não travam a finalização, mas a tela dizia "Pronto para finalizar"
     com eles (rodada de 21/12, B37). Agora entram no que revisar. */
  var semAss=avs.filter(function(a){ return a && !(a.carimbo&&a.carimbo.rubrica) &&
    Object.keys(a.notas||{}).some(function(k){ var r=a.notas[k]||{}; return Object.keys(r).some(function(v){ return r[v]!=null&&String(r[v]).trim()!==''; }); }); }).length;
  if(semAss) avisos.unshift(semAss+' '+_nP(semAss,'avaliação sem assinatura','avaliações sem assinatura'));
  /* Assinatura que não confere mais com o que está gravado: a tela dizia
     "pronto para finalizar" com ela (revisão do código 26/12). */
  try{
    var naoConf=avs.filter(function(a){ var x=a&&a.carimbo&&a.carimbo.rubrica&&a.carimbo.assinatura;
      return x && window.AssinaturaCore && !AssinaturaCore.conferir(x, AssinaturaCore.conteudoAvaliacao(a)).ok; });
    if(naoConf.length) avisos.unshift('Assinatura não confere com o conteúdo gravado em '+naoConf.length+' '+_nP(naoConf.length,'avaliação','avaliações')+' ('+
      naoConf.slice(0,4).map(function(a){ return (typeof isoToBR==='function'&&isoToBR(a.data))||a.data||'sem data'; }).join(', ')+(naoConf.length>4?', …':'')+'): reabra e assine de novo');
  }catch(e){}
  avisos.forEach(function(x){ issues.push(x); });
  var pend=[]; try{ pend=pendenciasDoEstudo(qid,s); }catch(e){}
  return {issues:issues,notes:notes,avisos:avisos,ok:issues.length===0,pendencias:pend};
}
/* O AVISO DE FECHAMENTO CABE NA TELA. O texto completo (uma linha por análise,
   uma por avaliação) vai inteiro para "Ver lista completa"; em cima fica o
   resumo agrupado: "44 parcelas sem avaliação (8 DAT, 9 DAT, 10 DAT)" e
   "25 análises não calculadas — consumo foliar, consumo de isca…". Só muda o
   que se LÊ antes da senha: revisão e estatística assinadas continuam iguais. */
/* As notas da revisão de fechamento, agrupadas: uma linha por estado da
   estatística (com as variáveis sem repetir) e as demais como estão. A lista
   crua tinha uma linha por avaliação × variável — 40 itens num estudo comum. */
function _notasFinalizacao(qid,s,review,naTela){
  var av={pendencias:[]}; try{ av=_bioestatSnapshotAvancado(qid,s); }catch(e){}
  var nEst=Math.min((av.pendencias||[]).length, review.notes.length);
  var porEstado={pendente:{n:0,vars:[]},erro:{n:0,vars:[]}};
  (av.pendencias||[]).slice(0,nEst).forEach(function(p){
    var e=porEstado[p.estado==='erro'?'erro':'pendente'], k=String(p.jobKey||''), v=k.indexOf('|')>=0?k.slice(k.indexOf('|')+1):k;
    e.n++; if(!e.vars.some(function(x){ return x.toLowerCase()===v.toLowerCase(); })) e.vars.push(v);
  });
  var atRes=[];
  if(porEstado.pendente.n) /* Estatística e triagem da mesma nota são dois cálculos: "2 análises" com uma
     variável só confundia. O que a pessoa reconhece é a variável. */
  atRes.push('Estatística ainda não calculada — '+porEstado.pendente.vars.join(', ')+
    (naTela?'. Calcule em Análise estatística, acima.':'. Para calcular antes de fechar: Cancelar → Estatística → Iniciar cálculos estatísticos.'));
  if(porEstado.erro.n) atRes.push('Estatística com erro de cálculo — '+porEstado.erro.vars.join(', '));
  return atRes.concat(review.notes.slice(nEst));
}
function _resumoFinalizacao(qid,s,prev,review){
  var cab='Serão congelados '+prev.itens.length+' '+_nP(prev.itens.length,'resultado','resultados')+' de estatística'+
          (prev.semAnalise.length?(' — '+prev.semAnalise.length+' '+_nP(prev.semAnalise.length,'avaliação','avaliações')+' ficam sem análise por falta de dado'):'')+'.\n\n';
  var pe='Depois disso o estudo fica somente-leitura e sai da agenda.';
  var pendTxt=(review.pendencias||[]).map(function(p){ return p.texto+(p.detalhe?(' ('+p.detalhe+')'):''); });
  if(!pendTxt.length) pendTxt=review.issues;
  var completo=(pendTxt.length?('PENDÊNCIAS ENCONTRADAS:\n• '+pendTxt.join('\n• ')+'\n\n'):'')+
               (review.notes.length?('ATENÇÃO:\n• '+review.notes.join('\n• ')):'');
  /* Pendências agrupadas pelo texto; do detalhe fica o rótulo (antes do " · "). */
  var grupos=[], porTexto={};
  (review.pendencias||[]).forEach(function(p){
    var g=porTexto[p.texto]; if(!g){ g=porTexto[p.texto]={texto:p.texto,rot:[],detalhe:p.detalhe||''}; grupos.push(g); }
    var r=String(p.detalhe||'').split(' · ')[0]; if(r && g.rot.indexOf(r)<0) g.rot.push(r);
  });
  var pendRes=grupos.length?grupos.map(function(g){
    return g.rot.length>1 ? (g.texto+' ('+g.rot.join(', ')+')') : (g.texto+(g.detalhe?(' ('+g.detalhe+')'):''));
  }):review.issues.slice();
  var atRes=_notasFinalizacao(qid,s,review,false);
  var resumo=cab+(pendRes.length?('PENDÊNCIAS:\n• '+pendRes.join('\n• ')+'\n\n'):'Checklist operacional completo.\n\n')+
             (atRes.length?('ATENÇÃO:\n• '+atRes.join('\n• ')+'\n\n'):'')+pe;
  return {resumo:resumo, detalhes:completo};
}
function finalizarEstudo(qid,sid,_papelConferido){
  var s=_estudoDe(qid,sid); if(!s) return;
  s=normalizeStudy(s);
  if(estudoFinalizado(s)){ alert('Este estudo já está finalizado.'); return; }
  if(!_papelPermite('finalizar')) return;
  if(!_papelConferido&&window.AgractaPapeis&&typeof AgractaPapeis.conferirNoServidor==='function'){
    AgractaPapeis.conferirNoServidor('finalizar').then(function(ok){ if(ok) finalizarEstudo(qid,sid,true); });
    return;
  }
  var nAv=(s.avaliacoes||[]).length;
  if(!nAv && !confirm('Este estudo não tem nenhuma avaliação registrada.\n\nFinalizar assim mesmo?')) return;
  var prev=_statSnapshot(s);
  var review=_studyFinalizationReview(qid,s);
  /* No aviso da senha vale a lista CONCRETA quando ela existe: "2 parcelas sem
     avaliação · 7 DAA" diz onde ir. Em cima vai o resumo agrupado; a lista
     inteira fica em "Ver lista completa". As contagens continuam no registro
     assinado. */
  var _txt=_resumoFinalizacao(qid,s,prev,review), resumo=_txt.resumo;
  /* Com pendência o fechamento pede justificativa escrita, que entra na
     finalização e na trilha (validação 23/12, OBS-K: fechava com 5 pendências
     só com a senha). */
  var _comPend=!!((review.pendencias||[]).length||review.issues.length);
  requireDeletePassword(resumo, function(justificativa){
    justificativa=String(justificativa||'').trim();
    if(_comPend&&!justificativa) return;
    openRubrica(function(ok){
      if(!ok){ alert('Sem a assinatura o estudo não é finalizado.'); return; }
      var st=_estudoDe(qid,sid); if(!st) return;
      st.estatisticaFinal=_statSnapshot(st);   /* recalcula na hora do aceite, não a prévia */
      st.estatisticaFinal.avancado=_bioestatSnapshotAvancado(qid,st);
      st.estatisticaFinal.revisao=_studyFinalizationReview(qid,st);
      st.finalizacao={
        em:new Date().toISOString(),
        por:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'',
        nome:_nomeParaAssinatura(),
        significado:'Estudo finalizado — relatórios disponíveis e pendências preservados',
        analiseCompleta:st.estatisticaFinal.avancado.completo,
        fuso:AGRACTA_TIME_ZONE,
        nAvaliacoes:(st.avaliacoes||[]).length,
        nResultados:(st.estatisticaFinal.itens||[]).length
      };
      if(justificativa) st.finalizacao.justificativa=justificativa;
      /* A assinatura cobre a estatística congelada e o conteúdo de cada avaliação. */
      st.finalizacao.assinatura=_assinaturaNova('estudo.finalizacao',AssinaturaCore.conteudoFinalizacao(st),st.finalizacao.significado);
      st.finalizacao.rubrica=AssinaturaCore.rubricaDe(st.finalizacao.assinatura);
      logStudyAuditInObject(st,'Finalização do Estudo',
        'Estudo finalizado e travado. '+st.finalizacao.nResultados+' '+_nP(st.finalizacao.nResultados,'resultado','resultados')+' de estatística congelados. Assinatura SHA-256 '+st.finalizacao.assinatura.hash+'.'+
        (justificativa?(' Finalizado com pendências. Justificativa: "'+justificativa+'"'):''),
        {rubrica:1});
      st._ts=_agoraTS(st._ts);
      save();
      alert('Estudo finalizado.\n\n'+st.finalizacao.nResultados+' '+_nP(st.finalizacao.nResultados,'resultado','resultados')+' de estatística congelados em '+
            _agFormatDateTime(st.finalizacao.em)+'.\n\nEle saiu da agenda e dos lembretes de hoje.');
      _refazTelasDoEstudo();
      openStudyDetail(qid,sid);
    }, 'Finalizar o estudo '+(s.codigo||s.id));
  }, {title:'Finalizar estudo '+(s.codigo||s.id), ok:'Finalizar', detalhes:_txt.detalhes, motivo:_comPend?{rotulo:'Justificativa para finalizar com pendências'}:null});
}
function reabrirEstudo(qid,sid,_papelConferido){
  var s=_estudoDe(qid,sid); if(!s||!estudoFinalizado(s)) return;
  if(!_papelPermite('reabrir')) return;
  if(!_papelConferido&&window.AgractaPapeis&&typeof AgractaPapeis.conferirNoServidor==='function'){
    AgractaPapeis.conferirNoServidor('reabrir').then(function(ok){ if(ok) reabrirEstudo(qid,sid,true); });
    return;
  }
  /* Motivo no mesmo cartão da senha, em campo do app (validação 23/12: o
     prompt() do navegador não aceitava digitação pelo controle no celular). */
  requireDeletePassword('Reabrir o estudo '+(s.codigo||s.id)+' para edição. O motivo fica na trilha de auditoria.', function(motivo){
    motivo=String(motivo||'').trim(); if(!motivo) return;
    var st=_estudoDe(qid,sid); if(!st) return;
    var fin=st.finalizacao||{};
    /* A estatística congelada NÃO é apagada: vira histórico. Um estudo reaberto
       precisa poder mostrar o que estava assinado antes da alteração. */
    if(!Array.isArray(st.finalizacoesAnteriores)) st.finalizacoesAnteriores=[];
    st.finalizacoesAnteriores.push({ finalizacao:fin, estatistica:st.estatisticaFinal||null,
                                     reabertoEm:new Date().toISOString(),
                                     reabertoPor:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'',
                                     reabertoNome:_currentUserName(),
                                     motivo:motivo });
    delete st.finalizacao; delete st.estatisticaFinal;
    logStudyAuditInObject(st,'Reabertura do Estudo',
      'Reaberto para edição. Motivo: "'+motivo+'". A finalização de '+
      (fin.em?_agFormatDateTime(fin.em):'—')+' foi arquivada.');
    st._ts=_agoraTS(st._ts);
    save();
    _refazTelasDoEstudo();
    openStudyDetail(qid,sid);
  }, {title:'Reabrir estudo', ok:'Reabrir', motivo:{rotulo:'Motivo da reabertura'}});
}
/* Porta única de escrita: qualquer edição do estudo passa por aqui antes de gravar. */
function _bloqueadoPorFinalizacao(qid,sid){
  var s=_estudoDe(qid,sid);
  if(!estudoFinalizado(s)) return false;
  var finQuem=_identidadeBPL(s.finalizacao.nome,s.finalizacao.por).nome;
  alert('Estudo finalizado em '+_agFormatDateTime(s.finalizacao.em)+
        (finQuem&&finQuem!=='Não identificado'?(' por '+finQuem):'')+'.\n\n'+
        'Ele está somente-leitura. Use "Reabrir estudo" — pede senha e registra o motivo na trilha.');
  return true;
}

/* ===== PROTOCOLO VIVO (roadmap §6) — aprovação, emendas e desvios =====
   O motor é vendor/protocolo-vivo-core.js; aqui só a tela e a gravação. */
function _pvAutor(){
  return {em:new Date().toISOString(),
          por:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'',
          nome:_nomeParaAssinatura()};
}
/* Estudo diferente do protocolo aprovado: dito no próprio selo. */
function _pvDiverge(study){ try{ return window.ProtocoloVivoCore.divergencia(study)||[]; }catch(e){ return []; } }
function _pvDivergeHtml(study){
  var ds=_pvDiverge(study); if(!ds.length) return '';
  return '<span class="pv-diverge" style="color:var(--ag-err,#d84b43)"><b>O estudo está diferente do aprovado.</b> '+esc(ds.slice(0,6).map(ProtocoloVivoCore.textoDiferenca).join(' · '))+(ds.length>6?esc(' · e mais '+(ds.length-6)):'')+'</span>';
}
function protocoloVivoHtml(qid,sid,study){
  var PV=window.ProtocoloVivoCore; if(!PV) return '';
  var inf=PV.info(study), fin=estudoFinalizado(study);
  var h='<div class="sd-section" id="study-protocolo-vivo"><div class="sd-section-title">Protocolo</div>';
  if(!inf.aprovado){
    h+='<div class="pv-card pv-rascunho"><b>Não aprovado</b><span>Depois de aprovado, mudanças no protocolo viram emenda com motivo.</span></div>';
    if(!fin) h+=_papelPode('aprovar')
      ? '<button class="btn-sm" onclick="aprovarProtocolo(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Aprovar protocolo</button>'
      : '<div class="pv-sem-papel">'+esc(_papelExigeTexto('aprovar')||'Aprovar pede outro papel.')+'</div>';
  }else{
    var quem=_identidadeBPL(inf.nome,inf.por).nome;
    h+='<div class="pv-card pv-aprovado"><b>Aprovado · versão '+esc(String(inf.versao))+'</b>'+
       '<span>'+esc(_agFormatDateTime(inf.em))+(quem&&quem!=='Não identificado'?(' · '+esc(quem)):'')+'</span>'+
       (inf.versao>1&&(study.emendas||[]).length?'<span>Aprovação assinada na versão '+esc(String((study.emendas[0]&&study.emendas[0].versaoDe)||1))+'; as mudanças seguintes estão nas emendas.</span>':'')+
       _pvDivergeHtml(study)+
       (study.protocoloVivo.assinatura?_seloAssinatura(study.protocoloVivo.assinatura,(PV.conteudoAprovado?PV.conteudoAprovado(study):AssinaturaCore.conteudoProtocolo(study.protocoloVivo))):
        (study.protocoloVivo.rubrica&&!(window.AssinaturaCore&&AssinaturaCore.ehEletronica(study.protocoloVivo.rubrica))?('<img src="'+esc(study.protocoloVivo.rubrica)+'" alt="Rubrica da aprovação" class="pv-rubrica">'):''))+'</div>';
  }
  var ems=study.emendas||[];
  if(ems.length){
    var _depois=function(e){ var i=ems.indexOf(e); return (ems[i+1]&&ems[i+1].retratoAnterior)||(study.protocoloVivo&&study.protocoloVivo.retrato)||null; };
    h+='<div class="pv-lista"><div class="pv-sub">Emendas</div>'+ems.slice().reverse().map(function(e){
      var q=_identidadeBPL(e.nome,e.por).nome;
      return '<div class="pv-item"><div><b>Emenda '+esc(String(e.n))+'</b> · v'+esc(String(e.versaoDe))+' → v'+esc(String(e.versaoPara))+
        '<small>'+esc(_agFormatDateTime(e.em))+(q?(' · '+esc(q)):'')+'</small></div>'+
        '<div class="pv-motivo">Motivo: '+esc(e.motivo)+'</div>'+
        '<ul>'+((PV.mudancasLegiveis?PV.mudancasLegiveis(e,_depois(e)):e.mudancas)||[]).map(function(d){ return '<li>'+esc(d.rotulo)+': <s>'+esc(d.de)+'</s> → '+esc(d.para)+'</li>'; }).join('')+'</ul></div>';
    }).join('')+'</div>';
  }
  var dvs=study.desvios||[];
  if(dvs.length){
    h+='<div class="pv-lista"><div class="pv-sub">Desvios</div>'+dvs.slice().reverse().map(function(d){
      var q=_identidadeBPL(d.nome,d.por).nome;
      return '<div class="pv-item pv-desvio"><div><b>'+esc(d.data?isoToBR(d.data):'Data não informada')+'</b>'+
        '<small>registrado em '+esc(_agFormatDateTime(d.registradoEm))+(q?(' · '+esc(q)):'')+'</small></div>'+
        '<div>'+esc(d.descricao)+'</div>'+
        '<div class="pv-motivo">Impacto no estudo: '+esc(d.impacto||'não avaliado')+'</div>'+
        (d.acao?('<div class="pv-motivo">Ação: '+esc(d.acao)+'</div>'):'')+'</div>';
    }).join('')+'</div>';
  }
  if(!fin) h+='<button class="btn-sm pv-btn-desvio" onclick="registrarDesvio(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Registrar desvio</button>'+
    '<div class="pv-ajuda">O que fugiu do protocolo na execução: '+(_ueNome(study,qid)==='parcela'?'aplicação fora do dia, chuva, parcela perdida.':'aplicação fora do dia, sala fora da temperatura, '+_ueNome(study,qid)+' perdid'+(_ueNome(study,qid)==='placa'?'a':'o')+'.')+'</div>';
  return h+'</div>';
}
function aprovarProtocolo(qid,sid){
  var PV=window.ProtocoloVivoCore; var s=_estudoDe(qid,sid); if(!PV||!s) return;
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  if(PV.info(s).aprovado){ alert('Este protocolo já está aprovado.'); return; }
  if(!_papelPermite('aprovar')) return;
  var r=PV.retrato(s);
  var resumo='Aprovar o protocolo de '+(s.codigo||s.id)+' como versão 1.\n\n'+
    (r.tratamentos||[]).length+' '+_nP((r.tratamentos||[]).length,'tratamento','tratamentos')+' · '+r.numRepeticoes+' '+_nP(r.numRepeticoes,'repetição','repetições')+' · '+r.numAplicacoes+' '+_nP(r.numAplicacoes,'aplicação','aplicações')+''+
    '\n\nDepois disso, mudar o protocolo pede motivo e vira emenda.';
  requireDeletePassword(resumo, function(){
    openRubrica(function(ok){
      if(!ok){ alert('Sem a assinatura o protocolo não é aprovado.'); return; }
      var st=_estudoDe(qid,sid); if(!st) return;
      var a=_pvAutor();
      st.protocoloVivo=PV.aprovar(st,a);
      /* A assinatura cobre o retrato do protocolo congelado na aprovação. */
      st.protocoloVivo.assinatura=_assinaturaNova('protocolo.aprovado',AssinaturaCore.conteudoProtocolo(st.protocoloVivo),'Protocolo aprovado como versão 1');
      st.protocoloVivo.rubrica=AssinaturaCore.rubricaDe(st.protocoloVivo.assinatura);
      logStudyAuditInObject(st,'Aprovação do protocolo','Protocolo aprovado como versão 1. Assinatura SHA-256 '+st.protocoloVivo.assinatura.hash+'.',{rubrica:1});
      st._ts=_agoraTS(st._ts); save();
      _stxToast('✓ Protocolo aprovado · versão 1');
      openStudyDetail(qid,sid);
    }, 'Aprovar o protocolo de '+(s.codigo||s.id));
  }, {title:'Aprovar protocolo', ok:'Aprovar'});
}
/* Formulário de uma tela só, no lugar de prompt() em sequência: três prompts
   seguidos, e um erro de formato no segundo jogava fora o que foi digitado no
   primeiro (uso 2, #34). Aqui o erro aparece no próprio formulário, que fica
   aberto com tudo o que já foi escrito.
   campos: [{id, rotulo, tipo:'text'|'textarea'|'date'|'select', valor, opcoes:[[v,rot]], dica, obrigatorio}]
   onOk(vals) devolve '' (fecha) ou o texto do problema (mantém aberto).
   COM O CAMPO ABERTO, A NUVEM ESPERA (603). Quem abre o campo guarda o estudo
   que vai alterar. A sincronização trocava os dados do app nesse meio tempo, e o
   OK gravava na cópia descartada: a linha da trilha e o motivo sumiam. Agora o
   que chega fica guardado (cloudApply) e entra pela mescla quando o campo fecha,
   como já era com a avaliação aberta. */
function _formulario(o, onOk){
  var _vez=(window._agFormVez=(window._agFormVez||0)+1);
  function _solta(){
    if(window._agFormVez!==_vez) return; /* outro campo abriu por cima deste */
    window._agFormAberto=null;
    /* depois do que o OK deixou para a volta seguinte (salvar, assinar) */
    setTimeout(function(){ try{ if(typeof cloudApplyPending==='function') cloudApplyPending(); }catch(e){} },0);
  }
  try{ _calcCss(); }catch(e){}
  var ov=document.getElementById('agFormOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='agFormOvl'; ov.className='calc-ovl'; document.body.appendChild(ov); }
  window._agFormAberto=ov; /* só segura enquanto estiver na tela (_campoAberto) */
  /* aoCancelar: fechar sem OK (×, Cancelar, fora da caixa) — quem trocou um
     prompt() por este formulário desfaz o que já tinha mudado. */
  window._agFormCancel=function(){ ov.style.display='none'; var f=o.aoCancelar; o.aoCancelar=null; if(typeof f==='function') try{ f(); }catch(e){} _solta(); };
  ov.onclick=function(e){ if(e.target===ov) window._agFormCancel(); };
  var h='<div class="calc-box" style="max-width:460px"><div class="calc-top"><div class="calc-title">'+esc(o.titulo||'')+'</div>'+
    '<button class="calc-x" onclick="_agFormCancel()" aria-label="Fechar">×</button></div>';
  if(o.sub) h+='<div class="calc-sub">'+esc(o.sub)+'</div>';
  /* Texto de instrução (passos, avisos): quebras de linha preservadas. Usado no
     lugar de alert() longo, que no celular sai cortado e sem rolagem. Uso 6. */
  if(o.texto) h+='<div class="calc-sub" style="white-space:pre-line;line-height:1.45;margin-top:6px">'+esc(o.texto)+'</div>';
  (o.campos||[]).forEach(function(c){
    var id='agF_'+c.id, v=(c.valor==null?'':String(c.valor)), inp;
    if(c.tipo==='textarea') inp='<textarea id="'+id+'" class="calc-inp" rows="3" style="width:100%;box-sizing:border-box">'+esc(v)+'</textarea>';
    else if(c.tipo==='select') inp='<select id="'+id+'" class="calc-inp" style="width:100%">'+(c.opcoes||[]).map(function(op){ return '<option value="'+esc(op[0])+'"'+(String(op[0])===v?' selected':'')+'>'+esc(op[1])+'</option>'; }).join('')+'</select>';
    else inp='<input id="'+id+'" class="calc-inp" type="'+(c.tipo==='date'?'date':'text')+'" value="'+esc(v)+'"'+(c.placeholder?' placeholder="'+esc(c.placeholder)+'"':'')+' style="width:100%;box-sizing:border-box">';
    h+='<label class="calc-lab" for="'+id+'" style="display:block;margin-top:10px">'+esc(c.rotulo)+(c.obrigatorio?'':' <span style="opacity:.6;font-weight:400">opcional</span>')+'</label>'+inp+
       (c.dica?'<div class="calclab-src" style="margin:5px 0 0">'+esc(c.dica)+'</div>':''); /* a margem negativa da calculadora punha a dica embaixo da caixa */
  });
  h+='<div id="agFormErr" style="color:var(--ag-bad,#c0392b);font-size:12px;min-height:16px;margin-top:8px" role="alert"></div>'+
     '<div class="calc-actions"><button class="calc-copy" id="agFormOk">'+esc(o.ok||'Salvar')+'</button>'+(o.semCancelar?'':'<button class="calc-close" onclick="_agFormCancel()">Cancelar</button>')+'</div></div>';
  ov.innerHTML=h; ov.style.display='flex';
  document.getElementById('agFormOk').onclick=function(){
    var vals={}, falta='';
    (o.campos||[]).forEach(function(c){ var el=document.getElementById('agF_'+c.id); vals[c.id]=el?String(el.value||'').trim():''; if(c.obrigatorio&&!vals[c.id]&&!falta) falta='Preencha: '+c.rotulo+'.'; });
    var err=falta||onOk(vals)||'';
    if(err){ document.getElementById('agFormErr').textContent=err; return; }
    o.aoCancelar=null; ov.style.display='none'; _solta();
  };
  setTimeout(function(){ var f=ov.querySelector('textarea,input,select'); if(f&&f.focus) f.focus(); },50);
}
function registrarDesvio(qid,sid){
  var PV=window.ProtocoloVivoCore; var s0=_estudoDe(qid,sid); if(!PV||!s0) return;
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  _formulario({titulo:'Registrar desvio', sub:'O que saiu do protocolo na execução. O protocolo continua valendo; o desvio fica registrado com data, autor e impacto.', ok:'Registrar desvio',
    campos:[{id:'desc', rotulo:'O que saiu do protocolo', tipo:'textarea', obrigatorio:true, dica:'Ex.: 2ª aplicação feita no dia 16 e não no 14, por chuva.'},
            {id:'quando', rotulo:'Quando aconteceu', tipo:'date', valor:todayISO(), dica:'Apague a data se não souber.'},
            {id:'imp', rotulo:'Impacto no estudo', tipo:'textarea', dica:'Em branco = não avaliado. Ex.: nenhum sobre a eficácia — intervalo ficou dentro da janela do alvo.'}]},
    function(v){
      if(v.quando && v.quando>todayISO()) return 'A data do desvio ainda não chegou.';
      var _norm=function(x){ return String(x||'').trim().replace(/\s+/g,' ').toLowerCase(); };
      var _ja=((_estudoDe(qid,sid)||{}).desvios||[]).some(function(d){ return _norm(d.descricao)===_norm(v.desc) && String(d.data||'')===String(v.quando||''); });
      if(_ja) return 'Este desvio já está registrado com a mesma data.';
      return _registrarDesvioGravar(qid,sid,v.desc,v.quando,v.imp);
    });
}
function _registrarDesvioGravar(qid,sid,desc,quando,imp){
  var PV=window.ProtocoloVivoCore, s=_estudoDe(qid,sid); if(!PV||!s) return 'Estudo não encontrado.';
  var dv; try{ dv=PV.desvio({data:quando, descricao:desc, impacto:imp}, _pvAutor()); }catch(e){ return e.message; }
  if(!Array.isArray(s.desvios)) s.desvios=[];
  s.desvios.push(dv);
  logStudyAuditInObject(s,'Desvio de protocolo',(quando?(isoToBR(quando)+' — '):'')+desc+' · Impacto: '+(dv.impacto||'não avaliado'));
  s._ts=_agoraTS(s._ts); save();
  _stxToast('✓ Desvio registrado');
  openStudyDetail(qid,sid);
  return '';
}

/* ===== RUBRICA (assinatura por toque) — módulo isolado, aditivo ===== */
/* ===== ASSINATURA ELETRÔNICA (no lugar da rubrica desenhada) =====================
   openRubrica só CONFIRMA: mostra quem vai assinar e o quê, e devolve true no
   "Assinar". Quem chamou monta o conteúdo e gera a assinatura por
   _assinaturaNova — SHA-256 do conteúdo + quem, quando e o significado
   (vendor/assinatura-core.js). Quem assina é o usuário logado no aparelho.
   Rubricas desenhadas já gravadas continuam aparecendo; nada é reescrito. */
var _rubricaCb=null;
function openRubrica(onDone,info){
  var ovl=document.getElementById('rubricaOvl');
  if(!ovl){ if(onDone)onDone(null); return; }
  function identidade(){
    var u=typeof _authUser!=='undefined' && _authUser || {};
    return JSON.stringify([u.uid||u.id||'',u.email||'',_currentUserName()]);
  }
  var exibida=identidade();
  _rubricaCb=function(ok){
    if(ok && exibida!==identidade()){
      alert('A conta ou o nome mudou. Confira os dados e abra a assinatura novamente.');
      ok=null;
    }
    if(onDone)onDone(ok);
  };
  var inf=document.getElementById('rubricaInfo'); if(inf) inf.textContent=info||'';
  var quem=document.getElementById('rubricaQuem');
  if(quem){ var email=(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''; quem.textContent=_currentUserName()+(email?(' · '+email):''); }
  ovl.style.display='flex';
  /* O foco vai para Cancelar, nunca para Assinar: um Enter (ou o teclado
     ainda aberto do último campo) assinava sem a pessoa ler o que assina.
     Assinar é um ato que a BPL quer deliberado (estudo completo, 20/12). */
  var b=document.getElementById('rubricaCancelar'); if(b) try{ b.focus(); }catch(e){}
}
function _rubricaClose(){ var ovl=document.getElementById('rubricaOvl'); if(ovl) ovl.style.display='none'; }
function rubricaSkip(){ _rubricaClose(); var cb=_rubricaCb; _rubricaCb=null; if(cb)cb(null); }
function rubricaConfirm(){ _rubricaClose(); var cb=_rubricaCb; _rubricaCb=null; if(cb)cb(true); }
/* Gera a assinatura do usuário logado sobre `conteudo`. */
function _assinaturaNova(escopo,conteudo,significado){
  return AssinaturaCore.assinar(escopo,conteudo,{
    por:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'',
    nome:_nomeParaAssinatura(), significado:significado||''});
}
/* Selo da assinatura para as telas: hash curto e se o conteúdo ainda bate. */
function _seloAssinatura(ass,conteudo,rubricaAntiga,alt){
  if(ass&&window.AssinaturaCore){
    var c=AssinaturaCore.conferir(ass,conteudo);
    return '<div title="SHA-256 '+esc(ass.hash)+'" style="margin-top:8px;padding:6px 9px;border-radius:8px;font-size:11px;line-height:1.4;'+
      (c.ok?'background:#e8f4ec;color:var(--marca-tinta,#1d5a34);border:1px solid var(--ag-ok-line,#b9dcc5)':'background:var(--ag-err-line,#fdecea);color:var(--ag-err,#8a2a1f);border:1px solid var(--ag-err-line,#efb9b1)')+'">'+
      (c.ok?'✓ Assinatura eletrônica':'⚠ '+(c.motivo==='conteudo'?'Conteúdo alterado depois da assinatura':'Assinatura não confere'))+
      ' · SHA-256 <code>'+esc(AssinaturaCore.curto(ass.hash))+'…</code>'+
      (ass.v===1&&ass.escopo==='estudo.finalizacao'?'<br>Escopo da versão anterior: avaliações, tratamentos e estatística.':
       ass.v===2&&ass.escopo==='estudo.finalizacao'?'<br>Escopo da versão anterior: não cobre parcela perdida, teste de médias nem hora e observação das avaliações.':
       ass.v===1&&ass.escopo==='avaliacao'?'<br>Escopo da versão anterior: não cobre hora, observação nem as leituras A e B.':'')+'</div>';
  }
  if(rubricaAntiga&&!(window.AssinaturaCore&&AssinaturaCore.ehEletronica(rubricaAntiga)))
    return '<div style="margin-top:8px"><img src="'+esc(rubricaAntiga)+'" alt="'+esc(alt||'Rubrica')+'" style="max-height:56px;background:var(--gp-s1,#fff);border-radius:6px;padding:3px"></div>';
  return '';
}
/* ===== DIÁRIO DE AVALIAÇÕES (rede de segurança no aparelho) =====================
   Caixa-preta append-only em IndexedDB (independente do blob/localStorage): toda
   avaliação salva fica registrada localmente, p/ recuperar mesmo se a sincronização
   falhar ou o aparelho nunca subir. Best-effort: NUNCA atrapalha o salvamento. */
var _AVJ_DB='agracta-journal', _AVJ_STORE='avals', _AVJ_MAX=3000;
function _avjOpen(){
  return new Promise(function(res,rej){
    try{
      if(!window.indexedDB){ rej('sem indexedDB'); return; }
      var rq=indexedDB.open(_AVJ_DB,1);
      rq.onupgradeneeded=function(e){ var db=e.target.result; if(!db.objectStoreNames.contains(_AVJ_STORE)){ var os=db.createObjectStore(_AVJ_STORE,{keyPath:'k',autoIncrement:true}); os.createIndex('ts','ts'); } };
      rq.onsuccess=function(){ res(rq.result); };
      rq.onerror=function(){ rej(rq.error); };
    }catch(e){ rej(e); }
  });
}
function journalAval(rec){
  try{
    _avjOpen().then(function(db){
      try{
        var tx=db.transaction(_AVJ_STORE,'readwrite'), os=tx.objectStore(_AVJ_STORE);
        os.add(rec);
        var cq=os.count(); cq.onsuccess=function(){ var n=cq.result; if(n>_AVJ_MAX){ var toDel=n-_AVJ_MAX; var cur=os.openCursor(); cur.onsuccess=function(e){ var c=e.target.result; if(c&&toDel>0){ c.delete(); toDel--; c.continue(); } }; } };
        tx.oncomplete=function(){ try{db.close();}catch(_){} };
        tx.onerror=function(){ try{db.close();}catch(_){} };
      }catch(_){ try{db.close();}catch(__){} }
    }, function(){});
  }catch(e){}
}
function journalGetAll(){
  return _avjOpen().then(function(db){
    return new Promise(function(res){
      var out=[];
      try{ var tx=db.transaction(_AVJ_STORE,'readonly'), cur=tx.objectStore(_AVJ_STORE).openCursor();
        cur.onsuccess=function(e){ var c=e.target.result; if(c){ out.push(c.value); c.continue(); } else { try{db.close();}catch(_){} res(out); } };
        cur.onerror=function(){ try{db.close();}catch(_){} res(out); };
      }catch(_){ try{db.close();}catch(__){} res(out); }
    });
  }, function(){ return []; });
}
function _avjCells(r){ var n=0,t=r&&r.notas||{}; for(var tr in t){ for(var v in t[tr]){ if(t[tr][v]!=='' && t[tr][v]!=null) n++; } } return n; }
function exportAvalJournal(){
  journalGetAll().then(function(arr){
    try{
      var blob=new Blob([JSON.stringify({_agracta_diario_avaliacoes:true, exportadoEm:new Date().toISOString(), aparelho:navigator.userAgent, total:arr.length, registros:arr},null,1)],{type:'application/json'});
      var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='agracta-diario-avaliacoes-'+new Date().toISOString().slice(0,10)+'.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ try{URL.revokeObjectURL(a.href);}catch(_){} },3000);
      if(typeof _stxToast==='function') _stxToast('Diário exportado ('+arr.length+' registros)');
    }catch(e){ if(typeof _stxToast==='function')_stxToast('Falha ao exportar: '+e.message); }
  });
}
function openAvalRecovery(){
  var m=document.getElementById('avalRecModal');
  if(!m){ m=document.createElement('div'); m.id='avalRecModal'; m.style.cssText='position:fixed;inset:0;z-index:3500;background:rgba(0,0,0,.66);display:flex;align-items:flex-start;justify-content:center;padding:18px 12px;overflow-y:auto;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  m.style.display='flex';
  m.innerHTML='<div style="background:var(--surface);border:1px solid var(--border);border-radius:16px;max-width:520px;width:100%;padding:18px;box-sizing:border-box;color:var(--text);font:13px system-ui,sans-serif;margin:12px auto;box-shadow:0 20px 60px rgba(0,0,0,.7)">'+
    '<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:var(--text);font-size:15px">Recuperação de avaliações</b><button class="ag-pnl-x" aria-label="Fechar" onclick="document.getElementById(\'avalRecModal\').style.display=\'none\'" style="background:none;border:none;color:var(--text-2);font-size:18px;cursor:pointer">✕</button></div>'+
    '<div style="font-size:11px;color:var(--text-2);margin-top:4px;line-height:1.5">Toda avaliação salva neste aparelho fica registrada aqui, mesmo sem nuvem.</div>'+
    '<div id="avalRecList" style="max-height:46vh;overflow-y:auto;margin-top:10px;border:1px solid var(--border);border-radius:10px;padding:8px;background:var(--surface-2)">Carregando…</div>'+
    '<button onclick="exportAvalJournal()" style="width:100%;background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:9px;padding:11px;font-weight:800;margin-top:12px;cursor:pointer">Exportar diário (JSON)</button>'+
  '</div>';
  journalGetAll().then(function(arr){
    var box=document.getElementById('avalRecList'); if(!box) return;
    if(!arr.length){ box.innerHTML='<div style="color:var(--text-2);font-size:12px;text-align:center;padding:10px">Nenhuma avaliação registrada neste aparelho ainda.</div>'; return; }
    arr=arr.slice().sort(function(a,b){ return (b.ts||0)-(a.ts||0); });
    box.innerHTML='<div style="font-size:11px;color:var(--text-2);margin-bottom:6px">'+arr.length+' '+_nP(arr.length,'registro','registros')+' — mais recente primeiro</div>'+arr.slice(0,300).map(function(r){
      var d=new Date(r.ts||0), dt=isNaN(d)?'':_agFormatDateTime(d);
      return '<div style="border-bottom:1px solid var(--gp-line,#1f2c22);padding:7px 0;font-size:12px">'+
        /* Sem o código do estudo, três "Lab. Fitopatologia QA · 13/12" não se distinguem. */
        '<div style="color:var(--text);font-weight:700">'+esc(r.quadra||r.qid||'—')+(function(){ var c=r.codigo; if(!c){ try{ var st=((data[r.qid]||{}).estudos||[]).find(function(x){ return x&&x.id===r.sid; }); c=st&&(st.codigo||st.nome); }catch(e){} } return c?' · '+esc(c):''; })()+' · '+esc(isoToBR(r.data)||r.data||'')+(r.tipo?' · '+esc(r.tipo):'')+'</div>'+
        '<div style="color:var(--text-2);font-size:11px">'+_avjCells(r)+' '+_nP(_avjCells(r),'valor','valores')+' · '+esc(r.who||'—')+' · '+dt+'</div>'+
      '</div>';
    }).join('');
  });
}
function saveAvaliacao(){
  if(_bloqueadoPorFinalizacao(curV,curSid)) return;
  var q=data[curV],study=(q.estudos||[]).find(function(s){return s.id===curSid});
  if(!study)return;
  study=normalizeStudy(study);
  var isNew=(editingAvId==="__new__");
  var av=isNew?draftAv:study.avaliacoes.find(function(a){return a.id===editingAvId});
  if(!av)return;
  /* Data vazia ou impossível (o campo devolve vazio para 31/02) gravava a
     avaliação sem data: ela saía da ordem, do DAA e da mescla. */
  var _vdOb=document.getElementById("vData"), _vdV=_vdOb?String(_vdOb.value||''):'';
  if(_vdOb && !(/^\d{4}-\d{2}-\d{2}$/.test(_vdV) && Number(_vdV.slice(0,4))>=2000)){
    _stxToast('Informe a data da avaliação.'); try{ _vdOb.focus(); }catch(e){} return;
  }
  /* Base da trilha: a de quando o editor abriu (ver _avBase). Sem ela (caminho
     que não passou por openStudyEditAvaliacao), o estado de agora — o mesmo
     comportamento de antes, e não pior. */
  var _base=(_avBase && _avBase.avid===av.id)?_avBase:_avBaseDe(av, isNew, curV, curSid);

  /* Data no futuro: a avaliação prevista para 14/12 lida hoje ficava gravada
     em 14/12, sem aviso (o mesmo do ▶ Iniciar da aplicação, #30). */
  try{
    var _vdEl=document.getElementById("vData"), _hjAv=(typeof todayISO==='function')?todayISO():'';
    /* Só pergunta se há leitura na grade. Sem nenhum valor, salvar com data
       futura é REPROGRAMAR (ex.: tirar a AV do Natal) — e o OK do aviso jogava
       a avaliação para hoje (uso em campo, 12/2026). */
    var _temLeitura=false;
    try{ _avSyncInputs(); var _gn=(_avGrid&&_avGrid.notas)||{};
      _temLeitura=Object.keys(_gn).some(function(r){ var row=_gn[r]||{}; return Object.keys(row).some(function(v){ var x=row[v]; return x!=null && String(x).trim()!==''; }); });
    }catch(e){ _temLeitura=true; }
    if(_temLeitura && _vdEl && _hjAv && /^\d{4}-\d{2}-\d{2}$/.test(_vdEl.value) && _vdEl.value>_hjAv &&
       confirm('A data desta avaliação é '+isoToBR(_vdEl.value)+' (no futuro).\n\nAvaliação salva é leitura feita. OK = mudar a data para hoje, '+isoToBR(_hjAv)+' · Cancelar = manter '+isoToBR(_vdEl.value)+'.'))
      _vdEl.value=_hjAv;
    /* Leitura lançada SEM nenhuma aplicação registrada: o app a trata como
       resultado (% de controle, letras) e, quando a aplicação for registrada
       depois, ela vira prévia e o resultado some. Pergunta na primeira leitura
       desta avaliação, não a cada edição. */
    var _tpEl=document.getElementById("vTipo");
    var _baseTinha=_base&&_base.notas&&Object.keys(_base.notas).some(function(r){ var row=_base.notas[r]||{}; return Object.keys(row).some(function(v){ return row[v]!=null && String(row[v]).trim()!==''; }); });
    if(_temLeitura && !_baseTinha && _tpEl && _tpEl.value!=='Prévia' && !(study.aplicacoes||[]).length){
      var _opt=[].slice.call(_tpEl.options||[]).some(function(o){ return o.value==='Prévia'; });
      if(_opt && confirm('Este estudo ainda não tem aplicação registrada.\n\nSe esta leitura é a prévia (antes de aplicar), toque OK para marcar o tipo "Prévia". Se a aplicação já foi feita, toque Cancelar e registre a aplicação: sem ela, esta leitura sai com % de controle e muda quando a aplicação entrar.'))
        _tpEl.value='Prévia';
    }
  }catch(e){}
  /* Leitura lançada 2 dias ou mais depois da data da avaliação é registro
     tardio: pede o motivo, como a aplicação (escolha do Victor, 27/12). Só na
     primeira leitura; correção já tem o seu motivo. */
  try{
    var _dLt=(document.getElementById("vData")||{}).value||av.data||'', _hjLt=(typeof todayISO==='function')?todayISO():'';
    var _atr=(/^\d{4}-\d{2}-\d{2}$/.test(_dLt)&&_hjLt)?Math.round((Date.UTC(+_hjLt.slice(0,4),+_hjLt.slice(5,7)-1,+_hjLt.slice(8,10))-Date.UTC(+_dLt.slice(0,4),+_dLt.slice(5,7)-1,+_dLt.slice(8,10)))/864e5):0;
    if(_temLeitura && !_baseTinha && _atr>=2 && !(av.registroTardio&&av.registroTardio.motivo)){
      _formulario({titulo:'Registro tardio', sub:'A avaliação é de '+(isoToBR(_dLt)||_dLt)+', '+_atr+' dias atrás. A BPL pede o motivo.', ok:'Salvar',
        campos:[{id:'m', rotulo:'Motivo do registro tardio', tipo:'textarea', obrigatorio:true}]},
        function(v){ av.registroTardio={motivo:String(v.m||'').trim(), em:new Date().toISOString(), dias:_atr, por:_currentUserName()};
          try{ logStudyAuditInObject(study,'Registro tardio de avaliação','AV de '+(isoToBR(_dLt)||_dLt)+' lançada '+_atr+' dias depois. Motivo: "'+av.registroTardio.motivo+'"',{motivo:av.registroTardio.motivo, avid:av.id}); }catch(e){}
          setTimeout(function(){ saveAvaliacao(); },0); return ''; });
      return;
    }
  }catch(e){}
  av.data=document.getElementById("vData").value;
  /* Momento explícito: só grava se valor E unidade vierem juntos. Qualquer um dos
     dois vazio significa "derivar da data" e o campo some do registro. */
  var _mv=document.getElementById("vMomVal"), _mu=document.getElementById("vMomUn");
  var _mvn=_mv?parseFloat(String(_mv.value||'').replace(',','.')):NaN;
  var _mun=_mu?_mu.value:'';
  if(isFinite(_mvn) && (_mun==='HAT'||_mun==='DAT')) av.momento={valor:_mvn, unidade:_mun};
  else delete av.momento;
  var _hr=document.getElementById("vHora"), _horaAntes=av.hora, _autoAntes=!!av.horaAuto;
  if(_hr && _hr.value) av.hora=_hr.value; else delete av.hora;
  /* Hora carimbada sozinha numa avaliação ainda sem leitura não é hora de
     leitura: reprogramar a data a levava junto ("24/12 · 08:15"). */
  if(!_temLeitura && _autoAntes && av.hora===_horaAntes){ delete av.hora; delete av.horaAuto; }
  /* Leitura do PRÓPRIO DIA sem hora digitada: carimba este instante. É o dado de
     bancada que mais se perde — ninguém para no meio da contagem para anotar a
     hora, e depois 24 e 26 HAT viram a mesma coisa. Só no mesmo dia: numa
     leitura de outro dia, "agora" seria a hora de quem digita, não a da leitura
     — o mesmo erro que a aplicação já cometia. */
  if(_temLeitura && !av.hora && av.data && typeof todayISO==='function' && av.data===todayISO()){
    av.hora=_agNowHHMM();
    av.horaAuto=true;
  } else if(av.hora) delete av.horaAuto;
  av.tipo=document.getElementById("vTipo").value;
  var bbchEl=document.getElementById("vBBCH");
  av.bbch=bbchEl?bbchEl.value:"";
  av.obs=document.getElementById("vObs").value.trim();
  /* O input do modo automático já grava em _avGrid no evento `input`. Não o
     reaplique aqui: a grade manual pode ter sido editada enquanto o cartão
     automático continuou aberto com um valor antigo. Regravar esse valor no
     clique de Salvar apagava silenciosamente a primeira parcela da grade. */
  _avSyncInputs(); av.variaveis=_avGrid.variaveis.slice(); av.tipos=_avGrid.tipos; av.notasMeta=_avGrid.meta||{};
  Object.keys(_avGrid._varsDel||{}).forEach(function(v){ if(av.variaveis.indexOf(v)<0) _varsMarca(av,'_varsDel',v,_avGrid._varsDel[v]); });
  Object.keys(_avGrid._varsAdd||{}).forEach(function(v){ if(av.variaveis.indexOf(v)>=0) _varsMarca(av,'_varsAdd',v,_avGrid._varsAdd[v]); });
  /* §10 — em leitura dupla o que foi digitado pertence a UM avaliador. Gravar em
     av.notas apagaria a leitura do outro; av.notas passa a ser a consolidação,
     calculada por avConsolidar e marcada como derivada. */
  var _quem=(typeof avQuemAtivo==='function')?avQuemAtivo():null;
  if(typeof avDupla==='function' && avDupla(av) && _quem){
    avAvaliadores(av)[_quem].notas=_avGrid.notas;
    avAvaliadores(av)[_quem].bruto=_avGrid.bruto||{};
    avAvaliadores(av)[_quem]._ts=_agoraTS(avAvaliadores(av)[_quem]._ts); /* carimbo do avaliador (sync-mescla.js, _mergeAval) */
    avConsolidar(av);
  }else{
    av.notas=_avGrid.notas;
  }
  av.varcfg=_avGrid.varcfg||{}; if(!(typeof avDupla==='function' && avDupla(av) && _quem)) av.bruto=_avGrid.bruto||{}; /* config e dado bruto (na leitura dupla o bruto é de cada avaliador) */
  
  /* Uma avaliação nova continua NOVA para a trilha mesmo depois que a gravação
     automática a pôs no estudo (editingAvId deixa de ser "__new__" no primeiro
     lançamento) — antes ela entrava como "Edição" e sem nada dito. */
  var _res = _avTrilhaResumo(_base, av);
  var action = _res.acao;
  var details = _res.details;
  
  if(isNew){
    study.avaliacoes.push(av);
    if(av.duplaLeitura&&typeof _avDuplaTrilha==='function') _avDuplaTrilha(study,av);
    draftAv=null;
  }
  if(!av.carimbo) carimbar(curV,curSid,av.id,'aval',av.data,av.hora);
  else _recarimbaEvento(curV,curSid,av.id,'aval',av.data,av.hora);
  av._ts=_agoraTS(av._ts); /* carimbo: no merge, a edição mais nova vence */
  /* Trilha BPL: de→por célula + motivo (quando reabertura de avaliação assinada) */
  var _mud = _res.mudancas;
  var _reab = (_avReopen && _avReopen.avid===av.id) ? _avReopen : null;
  var _motivo = _reab ? _reab.motivo : null, _motPend = null;
  /* Nota JÁ LANÇADA que mudou (15 → 18) é correção de dado bruto: a BPL pede
     o motivo, assinada ou não. Lançar onde estava vazio não pergunta nada. O
     valor já está gravado (gravação automática): sem resposta, a trilha diz
     "motivo não informado" em vez de ficar calada. */
  if(!_motivo && !(_base&&_base.nova) && _mud && _mud.length){
    /* Leitura dupla: só conta como correção o valor que ESTE avaliador já
       tinha lançado; a pergunta não mostra a leitura do outro. */
    var _corr=_mud.filter(function(m){ return m && m.de!=null && String(m.de)!=='' && (!m.leitor || !_quem || m.leitor===_quem); });
    if(_corr.length){
      var _rotC=(typeof _parcelaRotulos==='function')?_parcelaRotulos(study):{};
      var _ex=_corr.slice(0,3).map(function(m){ return (_rotC[m.parcela]||m.parcela)+' · '+m.variavel+': '+_avValorBR(m.de)+' → '+_avValorBR(m.para); }).join('\n');
      /* Motivo obrigatório (Victor, 21/12), num campo do app (validação 23/12:
         o prompt() do navegador não aceita digitação pelo controle no celular).
         O valor já está gravado; a linha da trilha sai quando o motivo chega,
         e fechar sem motivo registra a falta. */
      _motPend={qtd:_corr.length, ex:_ex+(_corr.length>3?'\n…':'')};
    }
  }
  /* editar avaliação ASSINADA invalida a assinatura → exige NOVA (exigência BPL) */
  if(_reab) details+=_avAssinaturaCaiu(av);
  if(_reab && av.carimbo && av.carimbo.rubrica){ av.carimbo.rubrica=null; av.carimbo.rubricaEm=null; av.carimbo.rubricaPor=null; av.carimbo.rubricaNome=null; av.carimbo.rubricaSignificado=null; av.carimbo.assinatura=null; }
  /* avid: de qual avaliação é a edição — é o que deixa ver o histórico de UMA nota (vendor/historico-nota-core.js). */
  var _avidT=av.id, _logAv=function(mot, _st){ logStudyAuditInObject(_st||study, action, details, { avid:_avidT, mudancas:(typeof _avMudancasTrilha==='function'?_avMudancasTrilha(_mud):(_mud&&_mud.length?_mud.slice(0,80):null)), total_mudancas:(_mud?_mud.length:_res.total), motivo:mot }); };
  if(!_motPend) _logAv(_motivo);
  /* À espera do motivo, a base continua no aparelho: recarregar com o campo
     aberto deixava a correção gravada sem linha nenhuma na trilha (603). Sai
     em _fim; se a página cair antes, a próxima abertura registra a falta. */
  if(_motPend){ try{ if(!_avPendLer()[av.id]) _avBaseGuardar(_base); }catch(e){} }
  else if(_avBase) _avBaseSoltar(_avBase.avid);
  _avBase=null; /* registrado: fechar o editor agora não registra de novo */
  save();
  /* rede de segurança no aparelho: registra a avaliação no diário (IndexedDB). Best-effort, nunca quebra o salvar. */
  try{ journalAval({ ts:Date.now(), who:_currentUserName(), whoEmail:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'', qid:curV, quadra:(typeof quadraNome==='function'?quadraNome(curV):curV), sid:curSid, codigo:(study&&(study.codigo||study.nome))||'', avid:av.id, data:av.data, tipo:av.tipo, bbch:av.bbch, variaveis:(av.variaveis||[]).slice(), notas:JSON.parse(JSON.stringify(av.notas||{})), notasMeta:JSON.parse(JSON.stringify(av.notasMeta||{})), motivo:_motivo, mudancas:(_mud&&_mud.length?_mud:null) }); }catch(e){}
  /* Etapa 3 Fase B: escrita dupla nas tabelas por-linha (só com flag _dualWrite; nunca quebra o save do blob) */
  _stxToast('✓ Avaliação salva!');
  /* #56: mortalidade acumulada que cai nesta leitura (ou na seguinte, se esta
     foi corrigida) avisa na hora, não só no motor lá no fim. */
  try{
    var _mq=_mortalidadeQuedas(study).filter(function(x){ return x.avPara===av || x.avDe===av || (x.avPara&&x.avPara.id===av.id) || (x.avDe&&x.avDe.id===av.id); });
    if(_mq.length) alert('Mortalidade acumulada menor que na leitura anterior ('+_mq.length+' parcela'+(_mq.length===1?'':'s')+'):\n\n• '+
      _mq.slice(0,8).map(function(x){ return x.parcela+' · '+x.variavel+': '+String(x.de).replace('.',',')+' ('+_momRot(x.avDe)+') → '+String(x.para).replace('.',',')+' ('+_momRot(x.avPara)+')'; }).join('\n• ')+
      (_mq.length>8?'\n• … e mais '+(_mq.length-8):'')+
      '\n\nInseto morto não revive: confira a digitação ou se os potes foram trocados. A avaliação foi salva assim.');
  }catch(e){}
  _avReopen=null;
  if(typeof updateTodayBadge==='function') updateTodayBadge();
  if(typeof updateAgendaBadge==='function') updateAgendaBadge();
  closeEventEdit();
  openStudyDetail(curV,curSid);
  /* RUBRICA ao fim da avaliação (ADITIVO: o dado JÁ foi salvo acima; só pede assinatura se ainda não houver). */
  var _qv=curV, _qs=curSid;
  var _rubrica=function(){ try{
    /* Sem leitura não há o que assinar: só reprogramou a data (uso em campo, 12/2026). */
    /* Incompleta não pede assinatura: ela fica bloqueada até completar. */
    if(_temLeitura && typeof openRubrica==='function' && !(av.carimbo&&av.carimbo.rubrica) && !_avPendentesAssinatura(_qv,_qs,av).length) assinarAvaliacao(_qv,_qs,av.id);
  }catch(e){} };
  if(!_motPend){ _rubrica(); return; }
  /* O estudo é procurado de novo na hora do OK: fechar o editor aplica o que a
     nuvem mandou e troca os objetos, e `study` já seria a cópia antiga. */
  var _fim=function(mot){ var _st=_estudoDe(_qv,_qs)||study; _logAv(mot,_st); _st._ts=_agoraTS(_st._ts); save();
    if(window._agractaLocalSaveOk!==false) _avBaseSoltar(_avidT);
    try{ if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }catch(e){} };
  _formulario({titulo:'Correção de nota', sub:'Correção de '+_motPend.qtd+' '+_nP(_motPend.qtd,'nota já lançada','notas já lançadas')+'. Motivo obrigatório (BPL).',
    texto:_motPend.ex, ok:'Registrar motivo', semCancelar:true,
    campos:[{id:'m', rotulo:'Motivo da correção', tipo:'textarea', obrigatorio:true}],
    aoCancelar:function(){ _fim('motivo não informado'); }},
    function(v){ _fim(v.m); setTimeout(_rubrica,0); return ''; });
}
/* ASSINATURA SÓ COM A AVALIAÇÃO COMPLETA (Victor, 21/12: "Bloquear").
   Mesma regra que conta os pendentes na grade: parcela perdida e variável
   marcada como não avaliada saem da conta; o resto tem de estar lançado. */
function _avPendentesAssinatura(qid,sid,av){
  try{
    var st=((data[qid]||{}).estudos||[]).find(function(s){return s&&s.id===sid;});
    if(!st||!av||typeof AvaliacaoCore==='undefined'||!AvaliacaoCore.pendentes) return [];
    return AvaliacaoCore.pendentes(st,av)||[];
  }catch(e){ return []; }
}
function _avAvisoBloqueio(qid,sid,pend){
  var st=((data[qid]||{}).estudos||[]).find(function(s){return s&&s.id===sid;});
  var rot=(st&&typeof _parcelaRotulos==='function')?_parcelaRotulos(st):{};
  var n=pend.length, ls=pend.slice(0,5).map(function(p){ return '• '+(rot[p.key]||p.key)+' · '+p.variavel+': '+p.motivo; }).join('\n');
  alert('Assinatura bloqueada: '+n+' '+_nP(n,'campo pendente','campos pendentes')+'.\n'+ls+(n>5?'\n…':'')+
    '\n\nComplete os campos, marque a variável como não avaliada ou declare a parcela perdida.');
}
function assinarAvaliacao(_rqid,_rsid,_raid){
  try{
    var _a0=((((data[_rqid]||{}).estudos||[]).find(function(s){return s.id===_rsid;})||{}).avaliacoes||[]).find(function(x){return x.id===_raid;});
    if(!_a0) return;
    if(_a0.carimbo && (_a0.carimbo.rubrica || _a0.carimbo.assinatura)) return;
    var _pend0=_avPendentesAssinatura(_rqid,_rsid,_a0);
    if(_pend0.length){ _avAvisoBloqueio(_rqid,_rsid,_pend0); return; }
    /* Sem aplicação registrada, a leitura sai como resultado (% de controle) e
       muda quando a aplicação entrar. Assinar assim pedia nada (testadores
       26/12, F17). Prévia e bancada não registram aplicação no campo. */
    try{
      var _stA=((data[_rqid]||{}).estudos||[]).find(function(s){return s.id===_rsid;})||{}, _labA=false;
      try{ _labA=isQuadraLab(_rqid); }catch(e){}
      var _prevA=(_a0.tipo==='Prévia')||(typeof _avEhPrevia==='function'&&_avEhPrevia(_stA,_a0));
      if(!_labA && !_prevA && !(_stA.aplicacoes||[]).length &&
         !confirm('Este estudo não tem aplicação registrada. A avaliação de '+(isoToBR(_a0.data)||_a0.data||'')+' sai com % de controle e muda quando a aplicação for registrada.\n\nAssinar assim mesmo?')) return;
    }catch(e){}
    var _rdata=_a0.data;
    function revisao(a){ return EventosCore.estavel(AssinaturaCore.conteudoAvaliacao(a)); }
    var conferida=revisao(_a0);
    {
      openRubrica(function(ok){ if(!ok) return; try{
        var _q=data[_rqid], _st=_q&&(_q.estudos||[]).find(function(s){return s.id===_rsid;});
        var _a=_st&&(_st.avaliacoes||[]).find(function(x){return x.id===_raid;});
        if(!_a || (_a.carimbo && (_a.carimbo.rubrica || _a.carimbo.assinatura)) || revisao(_a)!==conferida){
          alert('A avaliação mudou em outro aparelho. Confira os dados antes de assinar.');
          return;
        }
        var _pend1=_avPendentesAssinatura(_rqid,_rsid,_a);
        if(_pend1.length){ _avAvisoBloqueio(_rqid,_rsid,_pend1); return; }
        if(_a){ if(!_a.carimbo)_a.carimbo={};
          /* A assinatura cobre o que foi medido: variáveis, notas e dado bruto. */
          var _ass=_assinaturaNova('avaliacao',AssinaturaCore.conteudoAvaliacao(_a),'Conferido e assinado');
          _a.carimbo.assinatura=_ass; _a.carimbo.rubrica=AssinaturaCore.rubricaDe(_ass); _a.carimbo.rubricaEm=_ass.em;
          _a.carimbo.rubricaPor=_ass.por; _a.carimbo.rubricaNome=_ass.nome; _a.carimbo.rubricaSignificado=_ass.significado;
          /* Assinar deixa linha na trilha (testes de estatística 26/12, item 26). */
          try{ logStudyAuditInObject(_st,'Assinatura de avaliação','AV de '+(isoToBR(_a.data)||_a.data||'sem data')+': '+(_ass.significado||'assinada')+' por '+(_ass.nome||_ass.por||'Não identificado')+'. SHA-256 '+_ass.hash+'.',{avid:_a.id}); _st._ts=_agoraTS(); }catch(e){}
          _a._ts=_agoraTS(_a._ts); save(); if(typeof setUnsavedChanges==='function')setUnsavedChanges(true); if(typeof cloudSave==='function')cloudSave();
          if(typeof openStudyDetail==='function')openStudyDetail(_rqid,_rsid); }
      }catch(e){} }, 'Avaliação '+(isoToBR(_rdata)||_rdata||''));
    }
  }catch(e){}
}

function closeEventEdit(){
  /* Aplicação nova com ▶ Iniciar marcado ainda não está no estudo: fechar sem
     Salvar descartava o início e o clima sem perguntar (testadores 26/12, B1). */
  try{
    if(editingAplId==='__new__' && draftAp && (draftAp.inicio||draftAp.fim)){
      var _ini=draftAp.inicio||{}, _txt=(draftAp.fim?'Início e fim registrados':'Início registrado')+(_ini.hora?' às '+_ini.hora:'')+', aplicação ainda não salva.';
      if(!confirm(_txt+'\n\nOK = descartar o registro · Cancelar = voltar e salvar')) return false;
    }
  }catch(e){}
  document.getElementById("eeOvl").classList.remove("open");
  try{ _avTrilhaPendente(); }catch(e){} /* fechou sem Salvar: o que a gravação automática pôs entra na trilha */
  /* Fechar o editor encerra a reabertura. Reaberta e fechada sem mudança, ela
     ficava armada: a correção de OUTRA avaliação saía com o motivo e o id desta,
     e mudar uma coluna passava por cima desta assinada. */
  try{ _avReopen=null; }catch(e){}
  try{ _aplTrilhaPendente(); }catch(e){} /* idem para o ▶ Iniciar / ⏹ Terminar da aplicação */
  try{ if(_avCloudTimer){ clearTimeout(_avCloudTimer); _avCloudTimer=null; } if(_unsavedChanges && typeof cloudSave==='function') cloudSave(); }catch(e){} /* ao fechar a avaliação, descarrega o autosave pra nuvem (checkpoint) */
  editingAplId=null;editingAvId=null;
  draftAp=null;draftAv=null;
  window._avEditing=false;
  try{ if(typeof cloudApplyPending==='function') cloudApplyPending(); }catch(e){}
  try{ if(window.AgractaParcelas)window.AgractaParcelas.refresh(); }catch(e){}
}
