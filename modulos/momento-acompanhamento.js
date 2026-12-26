/* AGRACTA — MOMENTO DA AVALIAÇÃO E ACOMPANHAMENTO DA CULTURA
 *
 * Tirado do app.js na versão 536, sem mudar o corpo de nenhuma função.
 * Aqui moram: o momento da avaliação (HAT/DAT explícito ou DAA pela data),
 * somar dias, os dias depois do plantio e a fase pela tabela (cDAP, gS, gC),
 * e o acompanhamento da cultura: o BBCH observado na quadra, ligar e
 * desligar, registrar, remover, a próxima visita, o BBCH sugerido dos
 * estudos e o bloco que aparece no painel da quadra.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ===== MOMENTO DA AVALIAÇÃO — HAT/DAT explícito, OPCIONAL ====================
   O app sempre derivou o momento da DATA (daysBetween → DAA). Isso basta para
   ensaio de campo, mas não para bioensaio: um knockdown lê a 1, 2, 4 e 24 horas
   DO MESMO DIA, e pela data as quatro leituras são o mesmo ponto — três eram
   descartadas sem avisar.

   Agora a avaliação PODE declarar `momento:{valor, unidade:'HAT'|'DAT'}`. Quando
   declara, é ele que manda no eixo do tempo; quando não declara — que é o caso
   de tudo que já existe — nada muda: continua o DAA derivado da data.

   `dias` é sempre em DIAS (HAT vira fração) porque a AACPD integra por trapézio
   sobre esse eixo; misturar hora com dia ali daria área errada. */
function avMomento(av, daaDerivado){
  var m=av&&av.momento, v=m?parseFloat(String(m.valor).replace(',','.')):NaN;
  var u=m&&(m.unidade==='HAT'||m.unidade==='DAT')?m.unidade:null;
  if(u && isFinite(v)){
    var dias=(u==='HAT')?(v/24):v;
    /* Na tela o dia é sempre DAA (Victor, 23/12, R3): o DAT declarado é o mesmo
       dia contado da aplicação. O dado guarda a unidade como foi declarada. */
    return { dias:dias, chave:u+':'+v, rotulo:_fmtMom(v)+' '+(u==='DAT'?'DAA':u), unidade:u, valor:v, explicito:true };
  }
  var d=(daaDerivado==null?0:daaDerivado);
  return { dias:d, chave:'DAA:'+d, rotulo:d+' DAA', unidade:'DAA', valor:d, explicito:false };
}
function _fmtMom(v){ return (Math.round(v*100)/100).toString().replace('.',','); }
function addDays(d,n){var x=new Date(d);x.setDate(x.getDate()+n);return x}

function cDAP(p){var d=pD(p);return d&&!isNaN(d)?daysBetween(d,today0()):null} /* round: dia com troca de horário tem 23 ou 25 h */
function gS(c,dap){
  if(dap===null)return{s:"\u2014",l:"Sem data",c:"#616161"};
  if(dap<0)return{s:"PLAN",l:"Plantio em "+Math.abs(dap)+"d",c:"#42a5f5"};
  var t=FEN[c]||FEN._;
  for(var i=0;i<t.length;i++){if(dap<=t[i].m)return t[i]}
  return t[t.length-1];
}
function gC(c){return CC[c]||CC._}
/* ===== ACOMPANHAMENTO DA CULTURA (BBCH observado na quadra) ==================
   O estádio da quadra era só gS(cultura, DAP): a tabela. Com o acompanhamento
   ligado, alguém da equipe anota o BBCH uma vez por semana e o OBSERVADO passa a
   valer no mapa, no selo, na faixa de fenologia e no BBCH sugerido dos estudos.
   A conta (observado → projetado) mora em vendor/acompanhamento-core.js. */
function _acompCore(){ return (typeof window!=='undefined'&&window.AcompanhamentoCore)||(typeof globalThis!=='undefined'&&globalThis.AcompanhamentoCore)||null; }
function _plantioIsoQ(p){ var d=pD(p); return d&&!isNaN(d)?fDIso(d):''; }
function estadioQuadra(qid, isoD, cultura, plantio){
  var d=(typeof data!=='undefined'&&data[qid])||{};
  if(cultura==null) cultura=d.cultura; if(plantio==null) plantio=d.plantio;
  var pIso=_plantioIsoQ(plantio), dIso=isoD||todayISO();
  var dap=pIso?daysBetween(pD(pIso),pD(dIso)):null;
  var base=gS(cultura,dap); base=Object.assign({fonte:'tabela',dap:dap},base);
  var A=_acompCore();
  if(!A||!d.acomp||!pIso||dap==null||dap<0) return base;
  var e=A.estadoEm(FEN[cultura]||FEN._, d.acomp, cultura, pIso, dIso);
  if(!e||e.fonte==='tabela'||e.cod==null) return base;
  return {s:e.s, l:e.l||base.l, c:e.c||base.c, m:base.m, fonte:e.fonte, reg:e.reg, desvio:e.desvio, dap:dap};
}
function acompDaQuadra(qid){ var d=(typeof data!=='undefined'&&data[qid])||{}; return d.acomp||null; }
function acompAtivo(qid){
  var a=acompDaQuadra(qid);
  return !!(a&&a.ativo) && !(typeof isQuadraLab==='function'&&isQuadraLab(qid));
}
function acompProximaVisita(qid){
  var d=data[qid]||{}, A=_acompCore();
  if(!A||!acompAtivo(qid)) return null;
  return A.proximaVisita(d.acomp, d.cultura, _plantioIsoQ(d.plantio), todayISO());
}
function _acompSet(qid, fn){
  if(!data[qid]) return;
  var a=data[qid].acomp||{ativo:false, freqDias:7, registros:[]};
  if(!a.registros) a.registros=[];
  fn(a);
  data[qid].acomp=a; data[qid]._ts=_agoraTS(data[qid]._ts);
  try{ save(); }catch(e){}
  try{ updateAgendaBadge(); }catch(e){}
  try{ updateTodayBadge(); }catch(e){}
}
function acompLigar(qid, ligado){
  _acompSet(qid,function(a){ a.ativo=!!ligado; a.freqDias=a.freqDias||7; a.cfgTs=Date.now(); });
  try{ if(typeof _stxToast==='function') _stxToast(ligado?'Acompanhamento ligado: visita a cada 7 dias':'Acompanhamento desligado (os registros ficam guardados)'); }catch(e){}
  try{ if(typeof updateAgendaBadge==='function') updateAgendaBadge(); }catch(e){}
  if(curV===qid) showD(qid);
}
var _acompForm=null; /* qid com o formulário aberto */
function acompAbrirRegistro(qid){ _acompForm=qid; if(curV!==qid){ curV=qid; } showD(qid);
  setTimeout(function(){ var el=document.getElementById('acompBBCH'); if(el){ try{ el.scrollIntoView({block:'center'}); }catch(e){} el.focus(); } },60); }
function acompCancelar(){ var q=_acompForm; _acompForm=null; if(q&&curV===q) showD(q); }
function acompSalvar(qid){
  var d=data[qid]; if(!d) return;
  var dt=(document.getElementById('acompData')||{}).value||todayISO();
  var bb=(document.getElementById('acompBBCH')||{}).value||'';
  var nota=String((document.getElementById('acompNota')||{}).value||'').trim();
  if(!bb){ alert('Escolha o estádio BBCH que você viu na quadra.'); return; }
  if(dt>todayISO()){ alert('A data da visita não pode ser depois de hoje.'); return; }
  var pIso=_plantioIsoQ(d.plantio);
  if(pIso && dt<pIso){ alert('A data da visita é antes do plantio ('+isoToBR(pIso)+').'); return; }
  var agora=Date.now();
  var reg={ id:'acp'+agora.toString(36)+Math.random().toString(36).slice(2,6), data:dt, bbch:bb, nota:nota,
    cultura:d.cultura||'', plantio:pIso,
    user:(typeof _currentUserName==='function'?(_currentUserName()||'Não identificado'):'Não identificado'),
    ts:agora, _ts:agora, iso:new Date(agora).toISOString(), app:(typeof APP_VER!=='undefined'?APP_VER:null) };
  _acompSet(qid,function(a){ a.registros.push(reg); });
  _acompForm=null;
  try{ if(typeof _stxToast==='function') _stxToast('BBCH '+bb+' registrado em '+quadraNome(qid)); }catch(e){}
  try{ if(typeof updateAgendaBadge==='function') updateAgendaBadge(); }catch(e){}
  try{ if(typeof render==='function') render(); }catch(e){}
  showD(qid);
}
function acompRemover(qid, rid){
  var a=acompDaQuadra(qid); if(!a) return;
  var r=(a.registros||[]).find(function(x){ return x.id===rid; }); if(!r) return;
  if(!confirm('Remover o registro de BBCH '+r.bbch+' de '+isoToBR(r.data)+'?\nEle sai da conta do estádio, mas fica guardado como removido.')) return;
  _acompSet(qid,function(){ var agora=Date.now();
    r.removido={em:new Date(agora).toISOString(), por:(typeof _currentUserName==='function'?(_currentUserName()||'Não identificado'):'Não identificado')};
    r._ts=agora; });
  try{ if(typeof updateAgendaBadge==='function') updateAgendaBadge(); }catch(e){}
  showD(qid);
}
/* Rótulo do estádio para o painel: "observado em 10/12", "projetado do campo
   (visto 61 em 10/12)" ou "pela tabela (dias desde o plantio)". */
function _acompFonteTexto(st){
  if(!st||!st.fonte||st.fonte==='tabela') return 'pela tabela (dias desde o plantio)';
  var r=st.reg||{};
  if(st.fonte==='observado') return 'observado em '+isoToBR(r.data)+(r.user?(' por '+r.user):'');
  return (String(r.bbch)===String(st.s)?'visto em ':'projetado do campo · visto '+r.bbch+' em ')+isoToBR(r.data);
}
function _acompDesvioTexto(dv){
  if(dv==null||dv===0) return '';
  var n=Math.abs(dv);
  return 'Na última visita a cultura estava ~'+n+' '+(n===1?'dia':'dias')+(dv>0?' adiantada':' atrasada')+' em relação à tabela.';
}
/* FASE 3 — o BBCH do estudo vem da quadra. Só sugere o que veio do CAMPO
   (observado ou projetado de uma visita); a tabela pura continua não sugerindo
   nada, como antes. Estudo com cultura própria, diferente da quadra, fica fora. */
/* A tabela de fenologia usa códigos que nem sempre estão na lista de BBCH da
   cultura (milho: tabela 18, lista 17 e 19). Fica o código da lista mais
   próximo por baixo, ou o primeiro, se nenhum estiver abaixo. */
function _bbchDaLista(lista, cod){
  var n=parseInt(cod,10); if(!isFinite(n)) return null;
  var best=null, primeiro=null;
  (lista||[]).forEach(function(b){ var c=parseInt(b.code,10); if(!isFinite(c)) return;
    if(primeiro==null||c<parseInt(primeiro,10)) primeiro=String(b.code);
    if(c<=n&&(best==null||c>parseInt(best,10))) best=String(b.code); });
  return best!=null?best:primeiro;
}
function bbchSugeridoQuadra(qid, study, isoD, lista){
  var d=(typeof data!=='undefined'&&data[qid])||{};
  if(!d.acomp||!isoD) return null;
  if(String(studyCultura(study,d)||'')!==String(d.cultura||'')) return null;
  var st=estadioQuadra(qid, String(isoD).slice(0,10));
  if(!st||!st.fonte||st.fonte==='tabela'||!st.s) return null;
  var cod=String(st.s), ok=(lista||[]).some(function(b){ return String(b.code)===cod; });
  if(!ok){ if(st.fonte==='observado') return null; cod=_bbchDaLista(lista,cod); if(!cod) return null; }
  return {code:cod, texto:(st.fonte==='observado'?'Sugerido pelo acompanhamento da quadra: BBCH '+cod+' observado neste dia':
    'Sugerido pelo acompanhamento da quadra: BBCH '+cod+' ('+_acompFonteTexto(st)+')')+'. Confira no campo.'};
}
/* A data do formulário mudou: se o BBCH ainda é o sugerido (ninguém mexeu),
   acompanha a nova data. */
function _bbchSugAtualiza(selId, dataId, dicaId){
  var sel=document.getElementById(selId), dt=document.getElementById(dataId), dica=document.getElementById(dicaId);
  if(!sel||!dt||sel.dataset.sugerido==null||sel.value!==sel.dataset.sugerido) return;
  var q=data[curV], study=q&&(q.estudos||[]).find(function(x){ return x.id===curSid; });
  var lista=[].slice.call(sel.options).map(function(o){ return {code:o.value}; });
  var sg=study?bbchSugeridoQuadra(curV, study, dt.value, lista):null;
  sel.value=sg?sg.code:''; sel.dataset.sugerido=sel.value;
  if(dica){ dica.textContent=sg?sg.texto:''; dica.style.display=sg?'':'none'; }
}
/* Visita lançada com outra data: se ninguém mexeu no BBCH, ele passa a ser o
   esperado para aquela data. */
function _acompDataMudou(qid){
  var sel=document.getElementById('acompBBCH'), dt=document.getElementById('acompData'), d=data[qid];
  if(!sel||!dt||!d||sel.value!==(sel.dataset.sugerido||'')||!/^\d{4}-\d{2}-\d{2}$/.test(dt.value)) return;
  if((dt.min&&dt.value<dt.min)||(dt.max&&dt.value>dt.max)) return;
  var st=estadioQuadra(qid, dt.value), v=_bbchDaLista(getBBCHList(d.cultura)||[], st&&st.s)||'';
  sel.value=v; sel.dataset.sugerido=v;
  var dica=sel.parentNode&&sel.parentNode.querySelector('.acomp-dica');
  if(dica) dica.textContent=dt.value===todayISO()?'Já vem marcado o estádio esperado para hoje. Confirme ou troque pelo que você viu.':'Já vem marcado o estádio esperado para '+isoToBR(dt.value)+'. Confirme ou troque pelo que você viu.';
}
function acompHtml(qid){
  var d=data[qid]||{}, A=_acompCore();
  if(!A||(typeof isQuadraLab==='function'&&isQuadraLab(qid))) return '';
  var pIso=_plantioIsoQ(d.plantio), a=d.acomp||{}, ativo=!!a.ativo;
  var h='<div class="acomp-wrap" id="acompBloco"><div class="acomp-head"><span class="acomp-t">Acompanhamento da cultura</span>'+
    '<label class="acomp-sw"><input type="checkbox" '+(ativo?'checked ':'')+(pIso?'':'disabled ')+'onchange="acompLigar(\''+esc(_avCroquiEscJs(qid))+'\',this.checked)"> Semanal</label></div>';
  if(!pIso){ return h+'<div class="acomp-nota">Informe a data de plantio da quadra para acompanhar a cultura.</div></div>'; }
  if(!ativo && !A.doCiclo(a,d.cultura,pIso).length){
    return h+'<div class="acomp-nota">Ligue para anotar o BBCH observado toda semana. Ele substitui o estádio estimado.</div></div>';
  }
  var st=estadioQuadra(qid), prox=acompProximaVisita(qid), hoje=todayISO();
  h+='<div class="acomp-st"><b style="color:'+esc(st.c||'inherit')+'">BBCH '+esc(st.s||'—')+(st.l?' · '+esc(st.l):'')+'</b><span>'+esc(_acompFonteTexto(st))+'</span></div>';
  var dvt=_acompDesvioTexto(st.desvio); if(dvt) h+='<div class="acomp-nota">'+esc(dvt)+'</div>';
  if(getCulturas(d).length>1) h+='<div class="acomp-nota">Acompanha a cultura principal: '+esc(d.cultura||'')+'.</div>';
  if(prox){
    var n=A.dias(hoje,prox);
    h+='<div class="acomp-prox'+(n<0?' atrasada':(n===0?' hoje':''))+'">Próxima visita: <b>'+(n<0?('atrasada há '+(-n)+' '+_nP(-n,'dia','dias')):(n===0?'hoje':(isoToBR(prox)+' ('+(n===1?'amanhã':'em '+n+' dias')+')')))+'</b></div>';
  }
  if(_acompForm===qid){
    var lst=getBBCHList(d.cultura)||[], sug=_bbchDaLista(lst,st.s);
    h+='<div class="acomp-form"><div class="se-row"><div class="se-field"><label for="acompData">Data da visita</label><input type="date" id="acompData" value="'+hoje+'" max="'+hoje+'" min="'+esc(pIso)+'" onchange="_acompDataMudou(\''+esc(_avCroquiEscJs(qid))+'\')"></div></div>'+
       '<div class="se-field"><label for="acompBBCH">BBCH visto no campo</label><select id="acompBBCH" data-sugerido="'+esc(sug||'')+'"><option value="">—</option>'+
       lst.map(function(b){ return '<option value="'+esc(b.code)+'"'+(String(b.code)===String(sug)?' selected':'')+'>'+esc(b.label)+(b.equiv?' ('+esc(b.equiv)+')':'')+'</option>'; }).join('')+
       '</select><div class="acomp-dica">Já vem marcado o estádio esperado para hoje. Confirme ou troque pelo que você viu.</div></div>'+
       '<div class="se-field"><label for="acompNota">Observação (opcional)</label><input type="text" id="acompNota" maxlength="200" placeholder="ex.: falha de estande na cabeceira"></div>'+
       '<div class="acomp-btns"><button type="button" class="btn-cancel" onclick="acompCancelar()">Cancelar</button><button type="button" class="btn-save" onclick="acompSalvar(\''+esc(_avCroquiEscJs(qid))+'\')">Salvar BBCH</button></div></div>';
  }else if(ativo){
    h+='<button type="button" class="acomp-reg" onclick="acompAbrirRegistro(\''+esc(_avCroquiEscJs(qid))+'\')">Registrar BBCH</button>';
  }
  var regs=A.doCiclo(a,d.cultura,pIso).slice().reverse();
  if(regs.length){
    h+='<div class="acomp-hist"><div class="acomp-hist-t">Visitas deste ciclo ('+regs.length+')</div>';
    regs.slice(0,6).forEach(function(r){
      h+='<div class="acomp-li"><span><b>'+esc(isoToBR(r.data))+'</b> · BBCH '+esc(r.bbch)+(r.nota?' · '+esc(r.nota):'')+'<small>'+esc(r.user||'')+'</small></span>'+
         '<button type="button" class="acomp-x" aria-label="Remover o registro de '+esc(isoToBR(r.data))+'" title="Remover" onclick="acompRemover(\''+esc(_avCroquiEscJs(qid))+'\',\''+esc(_avCroquiEscJs(r.id))+'\')">✕</button></div>';
    });
    if(regs.length>6) h+='<div class="acomp-nota">… e mais '+(regs.length-6)+' '+_nP(regs.length-6,'visita','visitas')+' antes.</div>';
    h+='</div>';
  }
  return h+'</div>';
}
