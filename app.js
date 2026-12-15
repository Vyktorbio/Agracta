/* Quadras do mapa, fenologia, cores e lista de culturas (P, QPOS, FEN, CC,
   CL, DD) moram em modulos/agracta-dados.js, carregado antes deste arquivo. */

/* Datas, texto, ícones, uid e o aviso curto (_stxToast) moram em
   modulos/agracta-util.js, carregado antes deste arquivo. */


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
    return { dias:dias, chave:u+':'+v, rotulo:_fmtMom(v)+' '+u, unidade:u, valor:v, explicito:true };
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
  data[qid].acomp=a; data[qid]._ts=_agoraTS();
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

/* ============ STATE ============ */
var data={},agO=false,curV=null,curE=null,curSid=null;
var RZLIB_KEY="iracema-randomizacoes-v1", RZLIB=[];
/* Lápides da biblioteca de randomizações: excluir num aparelho valia só até o
   próximo sync — a cópia da nuvem trazia o item de volta. */
var RZDEL_KEY="iracema-randomizacoes-del-v1", _delRZ={};
try{ _delRZ=JSON.parse(localStorage.getItem(RZDEL_KEY)||'{}')||{}; }catch(e){ _delRZ={}; }
function saveDelRZ(){ try{ localStorage.setItem(RZDEL_KEY, JSON.stringify(_delRZ||{})); }catch(e){} }

function normalizeRZLib(arr){
  arr=Array.isArray(arr)?arr:[];
  var by={}, out=[];
  arr.forEach(function(x){
    if(!x||typeof x!=='object'||!x.key||!x.texto)return;
    if(!x.id)x.id='rz'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
    x.nome=String(x.nome||'Randomização').slice(0,80);
    x.updatedAt=parseInt(x.updatedAt)||Date.now();
    /* mesmo id repetido: fica a versão mais nova (empate: a que veio antes) */
    if(!by[x.id] || x.updatedAt>by[x.id].updatedAt) by[x.id]=x;
  });
  Object.keys(by).forEach(function(id){ out.push(by[id]); });
  out.sort(function(a,b){return ((b.updatedAt||0)-(a.updatedAt||0)) || (a.id<b.id?-1:a.id>b.id?1:0);});
  return out.slice(0,20);
}
function loadRZLib(){ try{ return normalizeRZLib(JSON.parse(localStorage.getItem(RZLIB_KEY)||'[]')); }catch(e){ return []; } }
function saveRZLib(){
  RZLIB=normalizeRZLib(RZLIB);
  try{ localStorage.setItem(RZLIB_KEY, JSON.stringify(RZLIB)); }catch(e){}
  if(typeof cloudSaveSoon==='function') cloudSaveSoon();
}
RZLIB=loadRZLib();

function ensureConfig(){
  if(!data) return;
  if(!data.__config || typeof data.__config !== 'object') {
    data.__config = {};
  }
  /* O Painel Admin abre só para a conta do administrador (isAdmin, a mesma
     regra do firestore.rules). A senha antiga do painel tinha um hash fixo
     neste código público e sincronizava para toda a equipe; sai daqui e dos
     dados de quem ainda a carrega. */
  if('adminPassword' in data.__config) delete data.__config.adminPassword;
  if(!Array.isArray(data.__config.allowedUsers)) {
    data.__config.allowedUsers = [];
  }
  if(!data.__config.delUsers || typeof data.__config.delUsers !== 'object') data.__config.delUsers = {};
  data.__config.allowedUsers.forEach(function(u){ if(u && typeof u==='object' && !u.addedAt) u.addedAt = 1; }); /* backfill: entradas antigas seguem válidas (só uma lápide nova remove) */
  /* Fixo: o valor sincronizado podia ser regravado por qualquer membro. */
  data.__config.adminEmail = 'machadovictorchaves@gmail.com'; /* = isAdmin(), firestore.rules */
  /* Nome de assinatura POR identidade. `meuNome` era um único valor sincronizado
     para todo o workspace: bastava um técnico defini-lo para outro usuário passar
     a assinar com o nome errado. Ele fica apenas como campo legado para migração
     controlada do administrador; toda gravação nova usa nomesPorEmail. */
  if(!data.__config.nomesPorEmail || typeof data.__config.nomesPorEmail !== 'object' || Array.isArray(data.__config.nomesPorEmail)) {
    data.__config.nomesPorEmail = {};
  }
  if(typeof data.__config.meuNome !== 'string') data.__config.meuNome = '';
}

function load(){
  var lido=false;
  try{
    var s=localStorage.getItem("iracema-v7");
    if(s){
      var parsed=JSON.parse(s);
      data={};
      Object.keys(DD).forEach(function(k){
        data[k]=Object.assign({},DD[k],parsed[k]||{});
        if(!Array.isArray(data[k].estudos))data[k].estudos=[];
      });
      // traz quadras customizadas (criadas pelo usuário, fora de DD) que estão salvas
      Object.keys(parsed).forEach(function(k){
        if(!data[k])data[k]=parsed[k];
      });
      ensureConfig();
      /* A limpeza de compatibilidade acontece durante a inicialização. Ela não
         pode fingir que o localStorage acabou de receber uma edição do usuário:
         o adaptador offline usa esse carimbo para decidir se um checkpoint mais
         novo do IndexedDB precisa ser restaurado. */
      window._agractaBootLoad=true;
      try{ save(); }finally{ window._agractaBootLoad=false; }
      lido=true;
    }
  }catch(e){}
  if(!lido){
    data={};
    Object.keys(DD).forEach(function(k){
      data[k]=Object.assign({},DD[k]);
      if(!Array.isArray(data[k].estudos))data[k].estudos=[];
    });
    ensureConfig();
  }
  /* Estudos antigos ganham os campos novos ao carregar. Fica DEPOIS do save()
     de propósito: o que vai para o aparelho continua como estava gravado. */
  Object.keys(data).forEach(function(k){
    if(data[k].estudos&&Array.isArray(data[k].estudos)){
      data[k].estudos=data[k].estudos.map(normalizeStudy);
    }
  });
}
var _saveErrAlerted=false;
var AGR_LOCAL_STATE_TS_KEY='agracta-local-state-ts';
function save(){
  var ok=false, savedAt=Date.now(), err=null;
  /* save() grava o `data` inteiro: a gravação adiada da grade de avaliação fica
     coberta por esta e não precisa rodar de novo depois. */
  try{ _avGravaGeracao++; if(_avGravaTimer){ clearTimeout(_avGravaTimer); _avGravaTimer=null; } }catch(e){}
  /* O indice entre ensaios foi montado a partir do que estava gravado. Gravou de
     novo, ele deixa de valer -- e histórico velho é pior que histórico nenhum. */
  try{ _histInvalida(); }catch(e){}
  try{
    localStorage.setItem("iracema-v7",JSON.stringify(data));
    ok=true;
    _saveErrAlerted=false;
  }catch(e){
    err=e;
    /* Sem espaço? Sacrifica os backups LOCAIS e tenta gravar o estado ativo de novo
       ANTES de alertar — preservar o dado atual é prioridade.
       A justificativa escrita aqui era "a nuvem + Histórico da nuvem cobrem
       recuperação", e ela deixou de valer: o Histórico da nuvem é do backend
       antigo e o firebase-sync o redireciona para os próprios Backups locais —
       que são justamente o que esta linha apaga. Sobra a nuvem, e a nuvem guarda
       UMA versão, a mais recente: nada a que voltar. Continua sendo a escolha
       certa contra perder a edição em curso, mas o preço é esse, e está escrito. */
    ok=false;
    try{
      var bk=JSON.parse(localStorage.getItem('iracema-safety')||'[]');
      while(!ok && bk.length){ bk.shift(); try{ localStorage.setItem('iracema-safety',JSON.stringify(bk)); }catch(e2){} try{ localStorage.setItem("iracema-v7",JSON.stringify(data)); ok=true; }catch(e3){} }
      if(!ok){ try{ localStorage.removeItem('iracema-safety'); localStorage.setItem("iracema-v7",JSON.stringify(data)); ok=true; }catch(e4){} }
    }catch(e5){}
    if(ok){ _saveErrAlerted=false; }
    else if(!_saveErrAlerted){
      _saveErrAlerted=true;
      alert("⚠ O armazenamento rápido deste navegador ficou sem espaço.\n\n"+
        ((err&&err.message)||'Não foi possível gravar no localStorage.')+
        "\n\nO Agracta ainda tentará guardar a edição no cofre offline. Aguarde a confirmação na tela antes de fechar o app.");
    }
  }
  window._agractaLocalSaveOk=!!ok;
  if(ok && !window._agractaBootLoad){
    window._agractaLocalSavedAt=savedAt;
    try{ localStorage.setItem(AGR_LOCAL_STATE_TS_KEY,String(savedAt)); }catch(e){}
  }
  /* O QUE MUDOU O DADO TEM DE MUDAR A TELA =================================
     A bolinha da quadra conta `estudosAtivos` e o alerta vermelho olha a data
     do proximo evento. As duas coisas sao lidas na hora de DESENHAR, entao so
     acertam se alguem mandar desenhar de novo. Varrendo o app, seis funcoes
     gravavam e repintavam apenas a ficha aberta, deixando o mapa velho:
     apagar um estudo, salvar um estudo, salvar ou remover aplicacao, salvar ou
     remover avaliacao. Medido no navegador: apagar um estudo deixa a bolinha
     em 3 com dois ativos, e lancar uma avaliacao para AMANHA nao acende o
     alerta de urgencia — que e exatamente o aviso que existe para ser visto.

     Consertar as seis e deixar a setima aparecer depois. Quem grava passa por
     aqui, entao o redesenho mora aqui. `_rrRenderSoon` ja e o caminho que a
     sincronizacao em tempo real usa: espera 120 ms (uma rajada de gravacoes
     vira um redesenho so), roda depois do trabalho sincrono de quem chamou, e
     engole a propria falha — um mapa que nao repinta nao pode derrubar uma
     gravacao que ja deu certo.

     Na CARGA INICIAL nao: ali o mapa ainda nao existe, e quem monta a tela
     chama render() no momento certo. */
  if(ok && !window._agractaBootLoad && typeof _rrRenderSoon==='function') _rrRenderSoon();
  if(typeof cloudSaveSoon==='function') cloudSaveSoon();
  return ok;
}

/* ============ STUDY UTILS ============ */
// Compute the "next events" (applications + evaluations) for a study
function studyEvents(study){
  // study = {id,nome,dataInicio (iso), intervaloDias, numAplicacoes, avaliacoes:[iso,...]}
  var out=[];
  var start=pD(isoToBR(study.dataInicio)) || pD(study.dataInicio);
  if(start && !isNaN(start)){
    var n=Math.max(1, parseInt(study.numAplicacoes)||1);
    var iv=parseInt(study.intervaloDias)||0;
    for(var i=0;i<n;i++){
      var dt=(iv>0)?addDays(start,i*iv):new Date(start);
      out.push({type:'apl',idx:i+1,total:n,date:dt});
    }
  }
  (study.avaliacoes||[]).forEach(function(av,i){
    var iso=(av&&typeof av==='object')?av.data:av;  /* V2: avaliação é objeto {data,...}; V1: string */
    var d=pD(isoToBR(iso))||pD(iso);
    if(d && !isNaN(d))out.push({type:'eval',idx:i+1,date:d});
  });
  out.sort(function(a,b){return a.date-b.date});
  return out;
}

// Next upcoming event (including today)
function nextEvent(study){
  var t=today0();
  /* V2 marca `realizada`; a versão antiga não. Sem isso, "o próximo a fazer"
     podia ser um evento JÁ REGISTRADO — e a agenda, que usa V2, discordaria do
     cartão sobre o mesmo estudo. */
  var evs=(typeof studyEventsV2==='function')?studyEventsV2(study):studyEvents(study);
  for(var i=0;i<evs.length;i++){
    if(evs[i].realizada) continue;
    if(evs[i].date >= t)return evs[i];
  }
  /* NADA À FRENTE: o que sobrou está atrasado, e atrasado continua sendo o
     próximo a fazer. Havia aqui a mesma janela de três dias da agenda, com uma
     consequência pior: passado o prazo, `nextEvent` devolvia null e o estudo
     ficava SEM alerta no mapa e SEM etiqueta no cartão. O ensaio mais atrasado
     era o que parecia mais calmo.

     E devolve o PRIMEIRO atrasado, não o último. Com três avaliações pendentes,
     o que trava é a mais antiga; mostrar a mais recente esconderia as outras
     duas e faria o atraso parecer menor do que é. */
  for(var j=0;j<evs.length;j++){
    if(!evs[j].realizada)
      return Object.assign({overdue:true,daysAgo:daysBetween(evs[j].date,t)},evs[j]);
  }
  /* Tudo realizado: NÃO há próximo evento. Devolver o último como "atrasado"
     poria etiqueta vermelha num estudo que cumpriu o plano inteiro — o oposto
     do que este conserto existe para fazer. */
  return null;
}

// All studies across all quadras, sorted by next event
/* ---------------------------------------------- Agenda: dispensar lembrete ---
   Dispensar NÃO marca o evento como realizado: a aplicação/avaliação continua
   pendente no estudo e no relatório. O que se apaga é só o lembrete. A dispensa
   fica gravada no próprio estudo (portanto acompanha o dado entre aparelhos) e
   entra na trilha BPL, com quem e quando. Dá pra trazer de volta. */
var agVerDispensados=false;
/* Avaliação se identifica pelo ID, não pela posição: com 'eval:3', excluir a
   avaliação 1 fazia a dispensa da antiga 3 cair na antiga 4 — que sumia da
   agenda sem ninguém ter pedido. Aplicação segue por número (a programação é
   ordinal: 1ª, 2ª, 3ª). */
function _agEvKey(ev){ return (ev.type==='eval'&&ev.id!=null&&ev.id!=='')?('eval#'+ev.id):(ev.type+':'+ev.idx); }
function _agDisp(study){ if(!Array.isArray(study.dispensados)) study.dispensados=[]; return study.dispensados; }
function _agEstaDispensado(study, ev){
  if(!study || !Array.isArray(study.dispensados) || !study.dispensados.length) return false;
  var k=_agEvKey(ev), velha=ev.type+':'+ev.idx;
  return study.dispensados.some(function(d){
    if(!d) return false;
    if(d.k===k) return true;
    /* dispensa gravada no formato antigo: vale e passa a apontar pelo id */
    if(k!==velha && d.k===velha){ d.k=k; return true; }
    return false;
  });
}
function _agAcharEstudo(qid, sid){
  var q=data[qid]; if(!q || !Array.isArray(q.estudos)) return null;
  for(var i=0;i<q.estudos.length;i++){ if(q.estudos[i] && q.estudos[i].id===sid) return q.estudos[i]; }
  return null;
}
function _agTotalDispensados(){
  var n=0;
  Object.keys(data).forEach(function(qid){
    var q=data[qid]; if(!q || !Array.isArray(q.estudos)) return;
    q.estudos.forEach(function(st){ if(st && Array.isArray(st.dispensados)) n+=st.dispensados.length; });
  });
  return n;
}
function _agSalvar(){
  try{ save(); }catch(e){}
  try{ if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }catch(e){}
  try{ renderAgenda(); }catch(e){}
  try{ updateAgendaBadge(); }catch(e){}
  try{ if(document.getElementById('todayPnl')) renderToday(); }catch(e){}
  try{ updateTodayBadge(); }catch(e){}
  try{ if(typeof render==='function') render(); }catch(e){}
}
function agDispensar(qid, sid, key, rotulo){
  var s=_agAcharEstudo(qid,sid); if(!s) return;
  var d=_agDisp(s);
  if(!d.some(function(x){ return x && x.k===key; })){
    d.push({k:key, ts:Date.now(), quem:(typeof _currentUserName==='function'?_currentUserName():null)});
    if(typeof logStudyAuditInObject==='function')
      logStudyAuditInObject(s,'agenda.dispensar','Lembrete dispensado ('+(rotulo||key)+'). O evento segue pendente.');
  }
  _agSalvar();
}
function agRestaurar(qid, sid, key){
  var s=_agAcharEstudo(qid,sid); if(!s || !Array.isArray(s.dispensados)) return;
  s.dispensados=s.dispensados.filter(function(x){ return !(x && x.k===key); });
  if(typeof logStudyAuditInObject==='function')
    logStudyAuditInObject(s,'agenda.restaurar','Lembrete trazido de volta ('+key+').');
  _agSalvar();
}
function agLimparHoje(){
  var lista=collectTodayEvents(3).filter(function(e){ return !e.dispensado; });
  if(!lista.length){ if(typeof _stxToast==='function') _stxToast('Nada para limpar.'); return; }
  if(!confirm('Dispensar '+lista.length+' lembrete'+(lista.length>1?'s':'')+'?\n\nOs eventos continuam pendentes — só o aviso some. Dá para trazer de volta depois.')) return;
  var tocados={};
  lista.forEach(function(e){
    var s=_agAcharEstudo(e.qid, e.study.id); if(!s) return;
    var k=_agEvKey(e.ev), d=_agDisp(s);
    if(!d.some(function(x){ return x && x.k===k; })){
      d.push({k:k, ts:Date.now(), quem:(typeof _currentUserName==='function'?_currentUserName():null)});
      tocados[e.qid+'|'+e.study.id]=s;
    }
  });
  Object.keys(tocados).forEach(function(kk){
    if(typeof logStudyAuditInObject==='function')
      logStudyAuditInObject(tocados[kk],'agenda.dispensar','Lembretes dispensados em lote pelo painel HOJE. Os eventos seguem pendentes.');
  });
  _agSalvar();
  if(typeof _stxToast==='function') _stxToast(lista.length+' lembrete'+(lista.length>1?'s dispensados':' dispensado'));
}
/* O botão mora nas duas telas, e cada uma tem de se redesenhar: tocado no HOJE,
   ele só refazia a agenda fechada — e o HOJE ficava igual, como se o toque não
   tivesse pegado. */
function agToggleDispensados(){
  agVerDispensados=!agVerDispensados;
  try{ renderAgenda(); }catch(e){}
  try{ var o=document.getElementById('todayOvl'); if(o && o.classList.contains('open')) renderToday(); }catch(e){}
}
/* Dispensa de uma vez tudo que está na lista agora (sem tocar no que já foi dispensado). */
function agLimparTudo(){
  var lista=allUpcomingEvents(30).filter(function(e){ return !e.dispensado; });
  if(!lista.length){ if(typeof _stxToast==='function') _stxToast('Nada para limpar.'); return; }
  if(!confirm('Dispensar '+lista.length+' lembrete'+(lista.length>1?'s':'')+'?\n\nOs eventos continuam pendentes — só o aviso some. Dá para trazer de volta depois.')) return;
  var tocados={};
  lista.forEach(function(e){
    var s=_agAcharEstudo(e.qid, e.study.id); if(!s) return;
    var k=_agEvKey(e.event), d=_agDisp(s);
    if(!d.some(function(x){ return x && x.k===k; })){
      d.push({k:k, ts:Date.now(), quem:(typeof _currentUserName==='function'?_currentUserName():null)});
      tocados[e.qid+'|'+e.study.id]=s;
    }
  });
  Object.keys(tocados).forEach(function(kk){
    if(typeof logStudyAuditInObject==='function')
      logStudyAuditInObject(tocados[kk],'agenda.dispensar','Lembretes dispensados em lote pela agenda. Os eventos seguem pendentes.');
  });
  _agSalvar();
  if(typeof _stxToast==='function') _stxToast(lista.length+' lembrete'+(lista.length>1?'s dispensados':' dispensado'));
}

function allUpcomingEvents(windowDays, incluirDispensados){
  windowDays = windowDays || 30;
  var t=today0();
  var limit=addDays(t,windowDays);
  var all=[];
  Object.keys(data).forEach(function(qid){
    var q=data[qid];
    if(!q||!Array.isArray(q.estudos))return;
    q.estudos.forEach(function(st){
      st=(typeof normalizeStudy==='function')?normalizeStudy(st):st;
      /* Estudo finalizado não gera mais lembrete: ele acabou. Um único ponto de
         filtro aqui já limpa a AGENDA e o painel "hoje", que bebem da mesma fonte. */
      if(typeof estudoFinalizado==='function' && estudoFinalizado(st)) return;
      (typeof studyEventsV2==='function'?studyEventsV2(st):studyEvents(st)).forEach(function(ev){
        if(ev.realizada)return;
        var _disp=_agEstaDispensado(st,ev);
        if(_disp && !incluirDispensados) return;
        var diff=daysBetween(t,ev.date);
        /* NÃO HÁ LIMITE PARA TRÁS. Havia um: três dias. Uma aplicação planejada
           que não aconteceu sumia da agenda no quarto dia e só reaparecia no
           checklist de fechamento do estudo — meses depois, quando não há mais
           o que fazer a respeito.
           Aplicação que devia ter acontecido e não aconteceu não deixa de ser
           verdade porque envelheceu; envelhecer é justamente o que a torna mais
           grave. O painel HOJE já contava todas (o `collectTodayEvents` nunca
           teve limite inferior) — era só a agenda de 30 dias que truncava, e as
           duas discordavam sobre o mesmo fato.
           Quem não quiser ver dispensa o lembrete ou finaliza o estudo; as duas
           saídas já existem, e ambas são decisão de alguém, não esquecimento. */
        if(ev.date<=limit){
          all.push({qid:qid,study:st,event:ev,diff:diff,dispensado:_disp});
        }
      });
    });
  });
  all.sort(function(a,b){return a.event.date-b.event.date});
  return all;
}

/* OS ESTUDOS QUE O MAPA CONTA.
   Um estudo finalizado acabou: não tem próximo evento, não tem lançamento
   pendente e não é trabalho. Enquanto ele contava, o mapa respondia a pergunta
   errada — o rótulo somava ensaios encerrados, a bolinha ficava vermelha por
   causa de uma avaliação que ninguém vai mais lançar, e a máscara pintava de
   "tudo avaliado" uma quadra onde nada está rodando.
   Ele continua no app, na ficha da quadra, atrás do botão de finalizados. */
function estudosAtivos(qid){
  var q=data[qid];
  if(!q||!q.estudos||!q.estudos.length)return [];
  return q.estudos.filter(function(st){
    return !((typeof estudoFinalizado==='function')&&estudoFinalizado(st));
  });
}
/* QUEM CONTA SO ACERTA SE FOR CHAMADO DE NOVO.
   `estudosAtivos` ja exclui o finalizado, e a bolinha da quadra no mapa conta
   por ele. Mas finalizar e reabrir mexiam no dado, chamavam `renderAgenda()` e
   paravam ai: o mapa nao era redesenhado, e a bolinha continuava mostrando o
   numero de antes ate alguma outra coisa disparar `render()` — trocar de tela,
   recarregar, chegar uma leitura da nuvem. Quem acabou de finalizar olha a
   quadra e ve o ensaio ainda contando, o que e indistinguivel de nao ter
   finalizado. A regra estava certa; faltava mandar redesenhar.

   Vale para os DOIS sentidos: reabrir precisa devolver o ensaio a contagem
   pela mesma razao. */
function _refazTelasDoEstudo(){
  try{ renderAgenda(); }catch(e){}
  try{ render(); }catch(e){}
  try{ if(typeof updateAgendaBadge==='function') updateAgendaBadge(); }catch(e){}
  try{ if(typeof updateTodayBadge==='function') updateTodayBadge(); }catch(e){}
}
/* Bolinha vermelha da quadra: algum ensaio EM ANDAMENTO tem aplicação ou
   avaliação hoje, atrasada ou nos próximos 2 dias, pelo motor v2 de eventos.
   Ensaio finalizado fica de fora (estudosAtivos): ele não tem próximo evento,
   e alerta é chamado para agir. Antes havia aqui uma versão antiga e, no fim
   do arquivo, outra que a substituía; ficou uma só. */
function quadraHasAlert(qid){
  var ativos=estudosAtivos(qid);
  for(var i=0;i<ativos.length;i++){
    var ne=nextEventV2(normalizeStudy(ativos[i]));
    if(ne&&ne.diff<=2)return true;
  }
  return false;
}

var NS="http://www.w3.org/2000/svg";
/* ============ RENDER MAP ============ */
/* ===== Mapa real (sat\u00e9lite Esri) + georrefer\u00eancia ===== */
var IMG_W=1280, IMG_H=889;
var GEOREF_KEY="iracema-georef-v1";
/* Reserva neutra para uma instalação ainda sem Local. A posição operacional vem
   apenas do workspace autenticado ou do cofre do aparelho. */
var ESTACAO_CENTER=[-14.235,-51.9253], ESTACAO_ZOOM=4;
var SAT_MAX_ZOOM=21; /* Google chega a ~z21; Esri estica além de z19. */
var _map=null, _qLayer=null, _notesLayer=null, _baseSat=null, _geo=null;

/* ----- Homografia (4 cantos): mapeia pixel(x,y) -> [lat,lng] de forma projetiva ----- */
function _adj(m){ return [ m[4]*m[8]-m[5]*m[7], m[2]*m[7]-m[1]*m[8], m[1]*m[5]-m[2]*m[4],
  m[5]*m[6]-m[3]*m[8], m[0]*m[8]-m[2]*m[6], m[2]*m[3]-m[0]*m[5],
  m[3]*m[7]-m[4]*m[6], m[1]*m[6]-m[0]*m[7], m[0]*m[4]-m[1]*m[3] ]; }
function _mmm(a,b){ var r=[],i,j,k; for(i=0;i<3;i++)for(j=0;j<3;j++){var s=0;for(k=0;k<3;k++)s+=a[i*3+k]*b[k*3+j];r[i*3+j]=s;} return r; }
function _mv(m,v){ return [ m[0]*v[0]+m[1]*v[1]+m[2]*v[2], m[3]*v[0]+m[4]*v[1]+m[5]*v[2], m[6]*v[0]+m[7]*v[1]+m[8]*v[2] ]; }
function _basis(p){ var m=[p[0][0],p[1][0],p[2][0], p[0][1],p[1][1],p[2][1], 1,1,1];
  var v=_mv(_adj(m),[p[3][0],p[3][1],1]); return _mmm(m,[v[0],0,0, 0,v[1],0, 0,0,v[2]]); }
function _homography(src,dst){ return _mmm(_basis(dst), _adj(_basis(src))); }
/* c4 = [NO,NE,SE,SO] cada [lat,lng]; constroi H que leva pixel->(lng,lat) */
function buildH(c4){
  var src=[[0,0],[IMG_W,0],[IMG_W,IMG_H],[0,IMG_H]];
  var dst=[[c4[0][1],c4[0][0]],[c4[1][1],c4[1][0]],[c4[2][1],c4[2][0]],[c4[3][1],c4[3][0]]];
  return _homography(src,dst);
}
function loadGeoref(){
  try{
    var s=localStorage.getItem(GEOREF_KEY);
    var g = s ? JSON.parse(s) : (window.DEFAULT_GEOREF ? JSON.parse(JSON.stringify(window.DEFAULT_GEOREF)) : null);
    if(!g) return null;
    if(g.tl && !g.corners){ var br=[g.tr[0]+g.bl[0]-g.tl[0], g.tr[1]+g.bl[1]-g.tl[1]]; g={corners:[g.tl,g.tr,br,g.bl]}; } /* afim antigo (3 cantos) -> 4 cantos */
    if(g.corners && !g.H){ g.H=buildH(g.corners); }
    return g.H?g:null;
  }catch(e){ return null; }
}
function saveGeoref(g){ try{ localStorage.setItem(GEOREF_KEY, JSON.stringify(g)); }catch(e){} if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }
function pxToLL(x,y){ var H=_geo.H, w=H[6]*x+H[7]*y+H[8];
  return [ (H[3]*x+H[4]*y+H[5])/w, (H[0]*x+H[1]*y+H[2])/w ]; }
function geoBounds(g){ return LF.latLngBounds(g.corners); }
function polyCentroid(lls){ var sx=0,sy=0,n=lls.length; for(var i=0;i<n;i++){sy+=lls[i][0];sx+=lls[i][1];} return [sy/n, sx/n]; }

function initMap(){
  if(_map) return;
  _map = LF.map('map', { center:ESTACAO_CENTER, zoom:ESTACAO_ZOOM, zoomControl:true, maxZoom:SAT_MAX_ZOOM, rotate:true, touchRotate:true, rotateControl:false, bearing:0,
    zoomSnap:0, zoomDelta:0.4, wheelDebounceTime:18, wheelPxPerZoomLevel:110, zoomAnimation:true });
  var _gsub=['mt0','mt1','mt2','mt3'];
  var _bases={
    'Sat\u00e9lite (Google)': LF.tileLayer('https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', { subdomains:_gsub, maxZoom:SAT_MAX_ZOOM, maxNativeZoom:20, attribution:'\u00a9 Google' }),
    'H\u00edbrido (Google)':  LF.tileLayer('https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', { subdomains:_gsub, maxZoom:SAT_MAX_ZOOM, maxNativeZoom:20, attribution:'\u00a9 Google' }),
    'Sat\u00e9lite (Esri)':   LF.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom:SAT_MAX_ZOOM, maxNativeZoom:19, attribution:'\u00a9 Esri, Maxar' })
  };
  /* Abre sempre no Google híbrido: imagem aérea + nomes de ruas e lugares.
     As outras camadas continuam disponíveis no seletor do mapa. */
  _baseSat=_bases['H\u00edbrido (Google)']; _baseSat.addTo(_map);
  try{ LF.control.layers(_bases, null, { position:'topleft', collapsed:true }).addTo(_map); }catch(e){}
  _map.on('dragstart',function(){_mapInitialLocalPending=false;});
  _map.getContainer().addEventListener('wheel',function(){_mapInitialLocalPending=false;},{passive:true});
  _qLayer = LF.layerGroup().addTo(_map);
  _notesLayer = LF.layerGroup().addTo(_map);
  _map.attributionControl.setPrefix('');
  try{ LF.control.scale({ metric:true, imperial:false, maxWidth:150, position:'bottomleft' }).addTo(_map); }catch(e){}
  addRotateControl();
  addMenuControl();
  addMapCtlToggle();
  try{ addCroquiControl(); }catch(e){}
  setTimeout(function(){ try{ _map.invalidateSize(); }catch(e){} }, 200);
  window.addEventListener('resize', function(){ try{ _map.invalidateSize(); }catch(e){} });
  _geo = loadGeoref();
  _map.on('zoomend', function(){ if(_map.getZoom()>SAT_MAX_ZOOM) _map.setZoom(SAT_MAX_ZOOM); });
  if(_geo){ _map.fitBounds(geoBounds(_geo)); }
}

/* ---- R\u00e9gua de escala: refer\u00eancia de 1 hectare (quadrado 100\u00d7100 m) ---- */
/* R\u00e9gua de 1 ha (100\u00d7100 m) \u2014 m\u00f3vel (pegador central) e rotacion\u00e1vel (pegador amarelo) */
var _haRef=null, _haState=null, _haHandles=null;
function haCorners(){ var g=_haState, ca=Math.cos(g.ang), sa=Math.sin(g.ang), m=grMeters(g.clat);
  function pt(sx,sy){ var east=sx*50*ca+sy*50*(-sa), north=sx*50*sa+sy*50*ca; return [g.clat+north/m.mlat, g.clng+east/m.mlng]; }
  return [pt(-1,1),pt(1,1),pt(1,-1),pt(-1,-1)]; }
function haRotPos(){ var g=_haState, m=grMeters(g.clat), east=1.5*50*(-Math.sin(g.ang)), north=1.5*50*Math.cos(g.ang);
  return [g.clat+north/m.mlat, g.clng+east/m.mlng]; }
function haUpdate(){ if(_haRef) _haRef.setLatLngs(haCorners()); if(_haHandles){ _haHandles[0].setLatLng([_haState.clat,_haState.clng]); _haHandles[1].setLatLng(haRotPos()); } }
function haRemove(){ if(_haRef){ _map.removeLayer(_haRef); _haRef=null; } if(_haHandles){ _haHandles.forEach(function(h){ try{_map.removeLayer(h);}catch(e){} }); _haHandles=null; } _haState=null; }
function haCss(){ if(document.getElementById('haCtlCss'))return; var s=document.createElement('style'); s.id='haCtlCss';
  s.textContent='.ha-ctl button{font:700 11px/1 system-ui,sans-serif;background:rgba(22,24,22,.9);color:#e9e9e9;border:1px solid #3a3a3a;border-radius:5px;padding:5px 8px;cursor:pointer}.ha-ctl button.on{background:#e9e9e9;color:#161816}.ha-tip{background:rgba(20,22,20,.85);color:#fff;border:none;font:600 10px/1 system-ui,sans-serif;box-shadow:none}.ha-tip:before{display:none}.leaflet-control-scale-line{background:rgba(22,24,22,.7);color:#e9e9e9;border-color:#888;border-top:none}';
  document.head.appendChild(s);
}
function toggleHaRef(){
  if(!_map) return;
  haCss();
  var b=document.getElementById('haRefBtn');
  if(_haRef){ haRemove(); if(b)b.classList.remove('on'); return; }
  var c=_map.getCenter(); _haState={clat:c.lat, clng:c.lng, ang:0};
  _haRef=LF.polygon(haCorners(),{color:'#fff',weight:1.5,dashArray:'5,4',fill:false,interactive:false}).addTo(_map);
  _haRef.bindTooltip('1 ha (100\u00d7100 m)',{permanent:true,direction:'center',className:'ha-tip'}).openTooltip();
  var mv=LF.marker([_haState.clat,_haState.clng],{draggable:true,zIndexOffset:1000,
    icon:LF.divIcon({className:'gr-handle',html:'<div class="gr-h gr-move">&#10010;</div>',iconSize:[32,32],iconAnchor:[16,16]})}).addTo(_map);
  mv.on('drag',function(){ var p=mv.getLatLng(); _haState.clat=p.lat; _haState.clng=p.lng; haUpdate(); });
  var rot=LF.marker(haRotPos(),{draggable:true,zIndexOffset:1000,
    icon:LF.divIcon({className:'gr-handle',html:'<div class="gr-h gr-rot">&#8635;</div>',iconSize:[28,28],iconAnchor:[14,14]})}).addTo(_map);
  rot.on('drag',function(){ var p=rot.getLatLng(), m=grMeters(_haState.clat);
    var east=(p.lng-_haState.clng)*m.mlng, north=(p.lat-_haState.clat)*m.mlat;
    _haState.ang=Math.atan2(-east, north); haUpdate(); });
  _haHandles=[mv,rot];
  if(b)b.classList.add('on');
}
/* ---- Medição de área: desenho manual ou contorno andando com GPS ---- */
var _measure={open:false,mode:null,pts:[],layer:null,shapeLayer:null,handleLayer:null,gpsWatch:null,lastGps:null,lastTouchTs:0,touchBound:false,panelHot:false,touchStart:null,touchMoved:false,draggingPoint:false};
function measureCss(){ if(document.getElementById('measureCss'))return; var s=document.createElement('style'); s.id='measureCss';
  s.textContent='.measure-panel{position:fixed;left:calc(12px + env(safe-area-inset-left,0px));bottom:calc(80px + env(safe-area-inset-bottom,0px));z-index:1250;width:300px;max-width:calc(100vw - 24px);background:rgba(15,21,18,.97);border:1px solid var(--border,#26322b);border-radius:14px;box-shadow:0 18px 54px rgba(0,0,0,.52);padding:12px;color:var(--text,#e8efe9);font-family:var(--font,system-ui);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}'+
  '.measure-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}.measure-title{font-size:12px;font-weight:900;letter-spacing:1px;color:var(--accent,#37d684);text-transform:uppercase}.measure-x{background:none;border:none;color:var(--text-3,#7c8a80);font-size:20px;line-height:1;cursor:pointer;padding:0 4px}'+
  '.measure-read{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:9px}.measure-kpi{background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:10px;padding:8px;min-width:0}.measure-kpi b{display:block;font-size:18px;line-height:1.05;color:var(--text,#e8efe9);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.measure-kpi span{display:block;font-size:9px;color:var(--text-3,#7c8a80);text-transform:uppercase;letter-spacing:.4px;margin-top:3px}.measure-kpi.main{grid-column:1/3}.measure-kpi.main b{font-size:27px;color:var(--accent,#37d684)}'+
  '.measure-actions{display:grid;grid-template-columns:1fr 1fr;gap:7px}.measure-actions button{border:1px solid var(--border,#26322b);background:var(--surface-2,#0c1210);color:var(--text-2,#9fb1a5);border-radius:9px;padding:9px 8px;font-weight:800;font-size:12px;cursor:pointer}.measure-actions button.on{background:var(--accent-deep,#103225);border-color:var(--accent-d,#1f8a52);color:var(--accent,#37d684)}.measure-actions button.danger{color:#ff9a8a;border-color:#5a2a2a;background:#2a1616}'+
  '.measure-note{font-size:11px;color:var(--text-3,#7c8a80);line-height:1.35;margin-top:8px}.measure-handle{cursor:grab}.measure-dot{width:18px;height:18px;border-radius:50%;background:#37d684;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.55);cursor:grab;touch-action:none;box-sizing:border-box}.measure-dot:after{content:"";display:block;width:6px;height:6px;margin:3px auto 0;border-radius:50%;background:rgba(15,21,18,.52)}.measure-handle.leaflet-drag-target .measure-dot,.measure-dot:active{background:#ffd166;transform:scale(1.12)}'+
  '.measure-panel.drawing{width:268px;padding:9px;bottom:calc(72px + env(safe-area-inset-bottom,0px))}.measure-panel.drawing .measure-head{margin-bottom:6px}.measure-panel.drawing .measure-read{grid-template-columns:1.28fr .88fr .55fr;gap:5px;margin-bottom:7px}.measure-panel.drawing .measure-kpi{padding:6px;border-radius:8px}.measure-panel.drawing .measure-kpi.main{grid-column:auto}.measure-panel.drawing .measure-kpi b{font-size:14px}.measure-panel.drawing .measure-kpi.main b{font-size:18px}.measure-panel.drawing .measure-actions{gap:6px}.measure-panel.drawing .measure-actions button{padding:8px 6px;font-size:11px}.measure-panel.drawing .measure-note{margin-top:6px;font-size:10px}'+
  '.leaflet-container.measure-drawing-map{cursor:crosshair;touch-action:none}';
  document.head.appendChild(s); }
function measureEnsureLayer(){ if(!_map) initMap(); if(!_measure.layer) _measure.layer=LF.layerGroup().addTo(_map); return _measure.layer; }
function measureEnsureSubLayers(){
  var root=measureEnsureLayer();
  if(!_measure.shapeLayer){ _measure.shapeLayer=LF.layerGroup(); root.addLayer(_measure.shapeLayer); }
  if(!_measure.handleLayer){ _measure.handleLayer=LF.layerGroup(); root.addLayer(_measure.handleLayer); }
  return {shape:_measure.shapeLayer,handles:_measure.handleLayer};
}
function toggleMeasure(){ if(_measure.open) closeMeasure(); else openMeasure(); }
function openMeasure(){
  if(!_map) initMap();
  if(typeof scoutingModeActive!=='undefined'&&scoutingModeActive) toggleScoutingMode(false);
  measureCss(); measureEnsureLayer(); _measure.open=true;
  if(!document.getElementById('measurePanel')){ var p=document.createElement('div'); p.id='measurePanel'; p.className='measure-panel'; document.body.appendChild(p); }
  measureDraw();
}
function closeMeasure(){
  measureStopDraw(); measureStopGps(); _measure.open=false;
  var p=document.getElementById('measurePanel'); if(p)p.remove();
  render();
  if(_measure.pts.length) measureDraw();
}
function measureRenderPanel(){
  if(!_measure.open)return;
  var p=document.getElementById('measurePanel'); if(!p)return;
  var pts=_measure.pts, st=measureStats(pts), gpsOn=!!_measure.gpsWatch, drawing=_measure.mode==='draw', shownPts=pts.length;
  p.className='measure-panel'+(drawing?' drawing':'');
  var readHtml=drawing
    ? '<div class="measure-kpi main"><b>'+esc(fmtHa(st.area))+'</b><span>Área</span></div>'+
      '<div class="measure-kpi"><b>'+esc(fmtDist(st.perim))+'</b><span>Perímetro</span></div>'+
      '<div class="measure-kpi"><b>'+shownPts+'</b><span>Pontos</span></div>'
    : '<div class="measure-kpi main"><b>'+esc(fmtHa(st.area))+'</b><span>Área</span></div>'+
      '<div class="measure-kpi"><b>'+esc(fmtM2(st.area))+'</b><span>m²</span></div>'+
      '<div class="measure-kpi"><b>'+esc(fmtDist(st.perim))+'</b><span>Perímetro</span></div>'+
      '<div class="measure-kpi"><b>'+shownPts+'</b><span>Pontos</span></div>'+
      '<div class="measure-kpi"><b>'+esc(gpsOn?'gps':'pausado')+'</b><span>Modo</span></div>';
  var actions=drawing
    ? '<button class="on" onclick="measureSetMode(null)">Concluir</button>'+
      '<button onclick="measureUndo()">Desfazer</button>'+
      '<button class="'+(_haRef?'on':'')+'" onclick="measureToggleHaRef()">1 ha</button>'+
      '<button class="danger" onclick="measureClear()">Limpar</button>'
    : '<button onclick="measureSetMode(\'draw\')">Desenhar</button>'+
      '<button class="'+(gpsOn?'on':'')+'" onclick="measureGpsToggle()">GPS</button>'+
      '<button class="'+(_haRef?'on':'')+'" onclick="measureToggleHaRef()">1 ha</button>'+
      '<button onclick="measureUndo()">Desfazer</button>'+
      '<button class="danger" onclick="measureClear()">Limpar</button>';
  p.innerHTML='<div class="measure-head"><div class="measure-title">'+(drawing?'Desenho ativo':'Medição')+'</div><button class="measure-x" onclick="closeMeasure()" aria-label="Fechar a medição">×</button></div>'+
    '<div class="measure-read">'+readHtml+'</div>'+
    '<div class="measure-actions">'+actions+'</div>'+
    '<div class="measure-note">'+esc(measureNote())+'</div>';
  measureBindPanelGuard(p);
}
function measureNote(){
  if(_measure.gpsWatch&&_measure.semSinal) return 'GPS registrando o contorno · sem sinal agora — continue andando, os pontos voltam quando o sinal voltar.';
  if(_measure.gpsWatch) return 'GPS registrando o contorno'+(_measure.lastGps&&_measure.lastGps.accuracy!=null?' · ±'+Math.round(_measure.lastGps.accuracy)+'m'+(_measure.lastGps.accuracy>25?' (impreciso — aguardando melhor sinal)':''):'')+'.';
  if(_measure.mode==='draw') return 'Toque no mapa para adicionar pontos. Arraste as bolinhas para ajustar o contorno.';
  if(_haRef) return 'Referência de 1 ha ligada; arraste o centro ou gire pelo pegador.';
  return 'Escolha Desenhar ou GPS.';
}
function measureToggleHaRef(){
  openMeasure();
  toggleHaRef();
  measureRenderPanel();
}
function measureBindPanelGuard(p){
  if(!p)return;
  p.onmouseenter=function(){ _measure.panelHot=true; };
  p.onmouseleave=function(){ _measure.panelHot=false; };
  p.onmousemove=function(ev){ if(ev)ev.stopPropagation(); };
  p.onclick=function(ev){ if(ev)ev.stopPropagation(); };
  p.ontouchstart=function(ev){ _measure.panelHot=true; if(ev)ev.stopPropagation(); };
  p.ontouchmove=function(ev){ if(ev)ev.stopPropagation(); };
  p.ontouchend=function(ev){ _measure.panelHot=false; if(ev)ev.stopPropagation(); };
  p.ontouchcancel=function(ev){ _measure.panelHot=false; if(ev)ev.stopPropagation(); };
}
function measureClampPoint(cp){
  var c=_map&&_map.getContainer?_map.getContainer():null; if(!c)return cp;
  return LF.point(Math.max(8, Math.min(c.clientWidth-8, cp.x)), Math.max(8, Math.min(c.clientHeight-8, cp.y)));
}
function measureTouchContainerPoint(ev){
  if(!_map)return null;
  var c=_map.getContainer(), r=c.getBoundingClientRect();
  var t=(ev.touches&&ev.touches[0])||(ev.changedTouches&&ev.changedTouches[0]);
  if(!t)return null;
  return measureClampPoint(LF.point(t.clientX-r.left, t.clientY-r.top));
}
function measureBindTouchDraw(on){
  if(!_map)return;
  var c=_map.getContainer();
  if(on){
    c.classList.add('measure-drawing-map');
    if(_measure.touchBound)return;
    c.addEventListener('touchstart',measureOnTouchStart,{passive:false});
    c.addEventListener('touchmove',measureOnTouchMove,{passive:false});
    c.addEventListener('touchend',measureOnTouchEnd,{passive:false});
    c.addEventListener('touchcancel',measureOnTouchCancel,{passive:false});
    _measure.touchBound=true;
    return;
  }
  c.classList.remove('measure-drawing-map');
  if(!_measure.touchBound)return;
  c.removeEventListener('touchstart',measureOnTouchStart);
  c.removeEventListener('touchmove',measureOnTouchMove);
  c.removeEventListener('touchend',measureOnTouchEnd);
  c.removeEventListener('touchcancel',measureOnTouchCancel);
  _measure.touchBound=false;
}
function measureTouchOnHandle(ev){
  var t=ev&&ev.target;
  return !!(t&&t.closest&&t.closest('.measure-handle'));
}
function measureSetMode(mode){
  openMeasure();
  measureStopDraw();
  if(mode==='draw'){
    _measure.mode='draw';
    if(_map){
      _map.getContainer().style.cursor='crosshair';
      _map.on('click', measureOnClick);
      measureBindTouchDraw(true);
      try{ _map.doubleClickZoom.disable(); }catch(e){}
    }
  }else _measure.mode=null;
  render();
  measureRenderPanel();
}
function measureStopDraw(){
  if(_map){
    _map.off('click', measureOnClick);
    _map.getContainer().style.cursor='';
    measureBindTouchDraw(false);
    try{ _map.doubleClickZoom.enable(); }catch(e){}
  }
  _measure.mode=null;
  _measure.touchStart=null; _measure.touchMoved=false; _measure.panelHot=false; _measure.draggingPoint=false;
}
function measureOnClick(e){
  if(_measure.mode!=='draw')return;
  if(_measure.draggingPoint)return;
  if(Date.now()-(_measure.lastTouchTs||0)<500)return;
  if(e&&e.originalEvent&&measureTouchOnHandle(e.originalEvent))return;
  _measure.pts.push([e.latlng.lat,e.latlng.lng]);
  measureDraw();
}
function measureOnTouchStart(ev){
  if(_measure.mode!=='draw'||_measure.panelHot||measureTouchOnHandle(ev))return;
  var t=(ev.touches&&ev.touches[0])||(ev.changedTouches&&ev.changedTouches[0]);
  if(t&&measureClientInPanel(t.clientX,t.clientY)){
    _measure.panelHot=true;
    return;
  }
  var cp=measureTouchContainerPoint(ev); if(!cp)return;
  if(ev.cancelable)ev.preventDefault();
  _measure.touchStart={x:cp.x,y:cp.y};
  _measure.touchMoved=false;
}
function measureOnTouchMove(ev){
  if(_measure.mode!=='draw'||_measure.panelHot||measureTouchOnHandle(ev))return;
  var t=(ev.touches&&ev.touches[0])||(ev.changedTouches&&ev.changedTouches[0]);
  if(t&&measureClientInPanel(t.clientX,t.clientY)){
    if(ev.cancelable)ev.preventDefault();
    _measure.panelHot=true;
    return;
  }
  var cp=measureTouchContainerPoint(ev); if(!cp)return;
  if(ev.cancelable)ev.preventDefault();
  if(_measure.touchStart){
    var dx=cp.x-_measure.touchStart.x, dy=cp.y-_measure.touchStart.y;
    if(Math.sqrt(dx*dx+dy*dy)>10) _measure.touchMoved=true;
  }
}
function measureOnTouchEnd(ev){
  if(_measure.mode!=='draw')return;
  if(measureTouchOnHandle(ev)){ _measure.touchStart=null; return; }
  if(ev.cancelable)ev.preventDefault();
  if(_measure.touchStart&&!_measure.touchMoved){
    var cp=measureTouchContainerPoint(ev); if(!cp) cp=LF.point(_measure.touchStart.x,_measure.touchStart.y);
    var ll=_map.containerPointToLatLng(cp);
    _measure.pts.push([ll.lat,ll.lng]);
    _measure.lastTouchTs=Date.now();
    measureDraw();
  }
  _measure.touchStart=null;
  _measure.touchMoved=false;
}
function measureOnTouchCancel(ev){
  if(ev&&ev.cancelable)ev.preventDefault();
  _measure.touchStart=null;
  _measure.touchMoved=false;
}
function measureClientInPanel(x,y,margin){
  var p=document.getElementById('measurePanel'); if(!p)return false;
  var r=p.getBoundingClientRect(), m=margin||0;
  return x>=r.left-m&&x<=r.right+m&&y>=r.top-m&&y<=r.bottom+m;
}
function measureGpsToggle(){
  openMeasure();
  if(_measure.gpsWatch){ measureStopGps(); measureRenderPanel(); return; }
  if(!navigator.geolocation){ alert('GPS não disponível neste navegador.'); return; }
  measureStopDraw(); _measure.mode=null; _measure.lastGps=null;
  _measure.gpsWatch=navigator.geolocation.watchPosition(function(pos){
    _measure.lastGps=pos.coords; _measure.semSinal=false;
    var a=(pos.coords.accuracy==null?9999:pos.coords.accuracy);
    if(a>25){ measureRenderPanel(); return; } /* leitura imprecisa (±>25m): não cria ponto */
    var ll=[pos.coords.latitude,pos.coords.longitude], last=_measure.pts[_measure.pts.length-1];
    if(!last || measureDistance(last,ll)>=2){
      _measure.pts.push(ll); measureDraw();
      if(_measure.pts.length===1) try{ _map.setView(ll, Math.max(_map.getZoom()||16,17)); }catch(e){}
    }
  }, function(err){
    /* Só a permissão negada encerra. Prazo esgotado ou sinal fraco são passageiros
       (celular no bolso, copa de árvore): o contorno continua e o painel avisa. */
    if(err&&err.code===1){ alert('Não foi possível acompanhar o GPS.\n'+_gpsErroTexto(err)); measureStopGps(); measureRenderPanel(); return; }
    _measure.semSinal=true; measureRenderPanel();
  },
  {enableHighAccuracy:true, timeout:15000, maximumAge:0});
  measureRenderPanel();
}
function measureStopGps(){
  if(_measure.gpsWatch){ try{ navigator.geolocation.clearWatch(_measure.gpsWatch); }catch(e){} _measure.gpsWatch=null; }
}
function measureUndo(){ if(_measure.pts.length)_measure.pts.pop(); measureDraw(); }
function measureClear(){ _measure.pts=[]; _measure.touchStart=null; _measure.touchMoved=false; _measure.lastGps=null; if(_measure.shapeLayer)_measure.shapeLayer.clearLayers(); if(_measure.handleLayer)_measure.handleLayer.clearLayers(); measureRenderPanel(); }
function measureDrawShape(){
  var layers=measureEnsureSubLayers(), ll=_measure.pts.map(function(p){return [p[0],p[1]];});
  layers.shape.clearLayers();
  if(ll.length>1) LF.polyline(ll,{color:'#37d684',weight:3,opacity:.95}).addTo(layers.shape);
  if(ll.length>2) LF.polygon(ll,{color:'#37d684',weight:2,fillColor:'#37d684',fillOpacity:.18}).addTo(layers.shape);
}
function measureDraw(){
  var layers=measureEnsureSubLayers();
  layers.handles.clearLayers();
  measureDrawShape();
  _measure.pts.forEach(function(p,i){
    var m=LF.marker(p,{draggable:!!_measure.open,zIndexOffset:1300,icon:LF.divIcon({className:'measure-handle',html:'<div class="measure-dot"></div>',iconSize:[18,18],iconAnchor:[9,9]})}).addTo(layers.handles);
    m.on('dragstart',function(){ _measure.draggingPoint=true; });
    m.on('drag',function(){ var ll=m.getLatLng(); _measure.pts[i]=[ll.lat,ll.lng]; measureDrawShape(); measureRenderPanel(); });
    m.on('dragend',function(){ _measure.draggingPoint=false; measureDraw(); });
    m.on('click',function(ev){ if(ev&&ev.originalEvent) LF.DomEvent.stopPropagation(ev.originalEvent); });
  });
  measureRenderPanel();
}
function measureDistance(a,b){
  var R=6371000, la1=a[0]*Math.PI/180, la2=b[0]*Math.PI/180, dlat=la2-la1, dlng=(b[1]-a[1])*Math.PI/180;
  var h=Math.sin(dlat/2)*Math.sin(dlat/2)+Math.cos(la1)*Math.cos(la2)*Math.sin(dlng/2)*Math.sin(dlng/2);
  return 2*R*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
}
function measureStats(pts){
  pts=pts||[]; var per=0, area=0, i;
  for(i=1;i<pts.length;i++) per+=measureDistance(pts[i-1],pts[i]);
  if(pts.length>2) per+=measureDistance(pts[pts.length-1],pts[0]);
  if(pts.length>2){
    var lat0=pts.reduce(function(s,p){return s+p[0];},0)/pts.length, m=grMeters(lat0), xy=pts.map(function(p){return {x:p[1]*m.mlng,y:p[0]*m.mlat};}), sum=0;
    for(i=0;i<xy.length;i++){ var j=(i+1)%xy.length; sum+=xy[i].x*xy[j].y-xy[j].x*xy[i].y; }
    area=Math.abs(sum/2);
  }
  return {area:area,perim:per};
}
function fmtHa(m2){ return (m2/10000).toLocaleString('pt-BR',{maximumFractionDigits:m2<10000?4:2})+' ha'; }
function fmtM2(m2){ return Math.round(m2).toLocaleString('pt-BR'); }
function fmtDist(m){ return m>=1000?(m/1000).toLocaleString('pt-BR',{maximumFractionDigits:2})+' km':Math.round(m).toLocaleString('pt-BR')+' m'; }
/* ---- Controle de rota\u00e7\u00e3o do mapa (gira mantendo as quadras corretas) ---- */
function addRotateControl(){
  if(!_map || _map.__rotCtl || typeof _map.setBearing!=='function') return; _map.__rotCtl=true;
  if(!document.getElementById('rotCtlCss')){ var s=document.createElement('style'); s.id='rotCtlCss';
    s.textContent='.rot-ctl{display:flex;flex-direction:column;gap:5px}.rot-ctl button{width:36px;height:36px;border:1px solid var(--border,#26322b);border-radius:10px;background:rgba(15,21,18,.92);color:#cfe0d4;font-size:17px;font-weight:700;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.4);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);line-height:1}.rot-ctl button:hover{background:rgba(28,38,32,.96);color:var(--accent,#37d684)}.rot-ctl .rot-n{font-size:12px;letter-spacing:.5px}';
    document.head.appendChild(s); }
  var C=LF.control({position:'topleft'});
  C.onAdd=function(){
    var d=LF.DomUtil.create('div','rot-ctl');
    d.innerHTML='<button class="rot-l" title="Girar \u00e0 esquerda">\u27f2</button><button class="rot-n" title="Apontar para o Norte (0\u00b0)">N</button><button class="rot-r" title="Girar \u00e0 direita">\u27f3</button>';
    LF.DomEvent.disableClickPropagation(d); LF.DomEvent.disableScrollPropagation(d);
    d.querySelector('.rot-l').onclick=function(){ _map.setBearing((_map.getBearing()||0)+1); };
    d.querySelector('.rot-n').onclick=function(){ _map.setBearing(0); };
    d.querySelector('.rot-r').onclick=function(){ _map.setBearing((_map.getBearing()||0)-1); };
    return d;
  };
  C.addTo(_map);
}
/* ---- Agrupador: zoom/camadas/girar somem atr\u00e1s de UM bot\u00e3o (mapa limpo) ---- */
function addMapCtlToggle(){
  if(!_map || _map.__ctlToggle) return; _map.__ctlToggle=true;
  if(!document.getElementById('mapCtlCss')){ var s=document.createElement('style'); s.id='mapCtlCss';
    /* !important é intencional: o tema pode estilizar .leaflet-bar, mas não
       pode arrancar zoom/camadas/giro de dentro deste agrupador. */
    s.textContent='.leaflet-top.leaflet-left .leaflet-control{display:none!important}.leaflet-top.leaflet-left .leaflet-control.mapctl-toggle{display:block!important}body.mapctl-open .leaflet-top.leaflet-left .leaflet-control{display:block!important}body.mapctl-open .leaflet-top.leaflet-left .rot-ctl{display:flex!important}';
    document.head.appendChild(s); }
  var C=LF.control({position:'topleft'});
  C.onAdd=function(){
    var d=LF.DomUtil.create('div','rot-ctl mapctl-toggle');
    var gear=ic('gear',20), fechar='<svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
    d.innerHTML='<button id="mapCtlBtn" title="Controles do mapa (zoom, camadas, girar)" aria-expanded="false" aria-label="Controles do mapa">'+gear+'</button>';
    LF.DomEvent.disableClickPropagation(d); LF.DomEvent.disableScrollPropagation(d);
    d.querySelector('button').onclick=function(){
      var open=!document.body.classList.contains('mapctl-open');
      document.body.classList.toggle('mapctl-open', open);
      this.innerHTML=open?fechar:gear;
      this.setAttribute('aria-expanded', open?'true':'false');
    };
    return d;
  };
  C.addTo(_map);
  /* o agrupador fica no TOPO da pilha da esquerda */
  try{ var corner=_map._controlCorners['topleft'], el=C.getContainer(); corner.insertBefore(el, corner.firstChild); }catch(e){}
}
/* ---- Bot\u00e3o \u2630 Menu no canto superior direito do mapa ---- */
function addMenuControl(){
  if(!_map || _map.__menuCtl) return; _map.__menuCtl=true;
  var C=LF.control({position:'topright'});
  C.onAdd=function(){
    var d=LF.DomUtil.create('div','rot-ctl menu-ctl');
    d.innerHTML='<button id="menuBtn" title="Menu \u2014 ferramentas e instalar o app">\u2630</button>';
    LF.DomEvent.disableClickPropagation(d); LF.DomEvent.disableScrollPropagation(d);
    d.querySelector('button').onclick=toggleMainMenu;
    return d;
  };
  C.addTo(_map);
}

/* Metros por grau de latitude e de longitude numa latitude (aproximação local). */
function grMeters(lat){ return { mlat:110540, mlng:111320*Math.cos(lat*Math.PI/180) }; }

/* ===== Geometria das quadras em lat/lng (editavel) + EDITOR ===== */
var QGEO_KEY="iracema-qgeo-v1", QGEO=null;
function loadQGEO(){ try{ var s=localStorage.getItem(QGEO_KEY); return s?JSON.parse(s):null; }catch(e){ return null; } }
function saveQGEO(){ try{ localStorage.setItem(QGEO_KEY, JSON.stringify(QGEO)); }catch(e){} if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }
/* CARIMBO DE TEMPO por quadra (e do georef): no merge, "vale o mais recente". Carimba SÓ em edição real
   (desenhar / mover vértice / alinhar) — NUNCA ao carregar o padrão nem ao aplicar a nuvem — pra um aparelho
   zerado nunca "ganhar". Empate (ex.: dados antigos sem carimbo) => a NUVEM vence (não perde o mapa que já existe). */
var QGEO_TS_KEY="iracema-qgeots-v1", QGEO_TS=null, GEOREF_TS_KEY="iracema-georefts-v1", GEOREF_TS=null;
function loadQGEOTS(){ try{ var s=localStorage.getItem(QGEO_TS_KEY); return s?JSON.parse(s):null; }catch(e){ return null; } }
function saveQGEOTS(){ try{ localStorage.setItem(QGEO_TS_KEY, JSON.stringify(QGEO_TS||{})); }catch(e){} }
function _touchQGEO(qid){ if(!qid) return; if(!QGEO_TS||typeof QGEO_TS!=='object') QGEO_TS={}; QGEO_TS[qid]=_agoraTS(); saveQGEOTS(); }
function loadGeorefTS(){ try{ var n=parseInt(localStorage.getItem(GEOREF_TS_KEY),10); return isNaN(n)?0:n; }catch(e){ return 0; } }
function saveGeorefTS(){ try{ localStorage.setItem(GEOREF_TS_KEY, String(GEOREF_TS||0)); }catch(e){} }
function _touchGeoref(){ GEOREF_TS=Date.now(); saveGeorefTS(); }
function _mergeQGEO(lq,cq,lts,cts,del){
  lq=lq||{};cq=cq||{};lts=lts||{};cts=cts||{};del=del||{};
  var ids={},k; for(k in lq)ids[k]=1; for(k in cq)ids[k]=1;
  var g={},t={};
  Object.keys(ids).forEach(function(id){
    var hasL=(id in lq), hasC=(id in cq), lt=lts[id]||0, ct=cts[id]||0;
    if(del[id] && Math.max(lt,ct) <= del[id]) return; /* lápide só apaga o que existia ANTES da exclusão; quadra recriada DEPOIS sobrevive */
    var useLocal = (hasL&&hasC) ? (lt>ct) : hasL; /* ambos têm: ESTRITAMENTE mais novo vence; empate => nuvem */
    g[id] = useLocal ? lq[id] : cq[id];
    t[id] = Math.max(lt,ct);
  });
  return {geo:g, ts:t};
}
/* Merge genérico de mapa {id:valor} com carimbos {id:ts}: a edição mais NOVA vence por id;
   empate/sem carimbo => nuvem (aparelho parado não atropela renomeações/movimentações dos outros). */
function _mergeMapTS(lm,cm,lts,cts){
  lm=lm||{};cm=cm||{};lts=lts||{};cts=cts||{};
  var ids={},k; for(k in lm)ids[k]=1; for(k in cm)ids[k]=1;
  var m={},t={};
  Object.keys(ids).forEach(function(id){
    var hasL=(id in lm), hasC=(id in cm), lt=lts[id]||0, ct=cts[id]||0;
    var useLocal=(hasL&&hasC)?(lt>ct):hasL;
    m[id]=useLocal?lm[id]:cm[id];
    var mx=Math.max(lt,ct); if(mx)t[id]=mx;
  });
  return {map:m, ts:t};
}
function buildQGEOfromP(){ QGEO={}; Object.keys(P).forEach(function(id){ QGEO[id]=P[id].map(function(v){ return pxToLL(v[0],v[1]); }); }); }
function ensureQGEO(){
  if(QGEO_TS==null) QGEO_TS=loadQGEOTS()||{};
  if(GEOREF_TS==null) GEOREF_TS=loadGeorefTS();
  if(!QGEO){
    var q=loadQGEO();
    if(q) QGEO=q;
    else if(window.DEFAULT_QGEO){ QGEO=JSON.parse(JSON.stringify(window.DEFAULT_QGEO)); saveQGEO(); }
    else if(_geo){ buildQGEOfromP(); saveQGEO(); }
  }
  if(QGEO){ Object.keys(QGEO).forEach(function(id){ if(!data[id]) data[id]={cultura:'',cultivar:'',plantio:'',area:null,estudos:[]}; }); }
  return !!QGEO;
}

/* ===== LOCAIS — múltiplos locais georreferenciados (mundo todo) ===== */
var LOCAIS_KEY="iracema-locais-v1", QLOCAL_KEY="iracema-qlocal-v1", LOCAL_ATIVO_KEY="iracema-local-ativo", QNOME_KEY="iracema-qnome-v1";
/* A preferencia de lugar guardava so o ID -- e o id e justamente a parte
   INSTAVEL desta base: local recriado ganha id novo, duplicata fundida faz o
   id perdedor desaparecer, e nos dois casos a preferencia vira orfa em
   silencio. O NOME e o que o usuario escolheu de verdade e o que sobrevive
   aos dois casos; guardamos os dois e o nome resgata quando o id morre. */
var LOCAL_ATIVO_NOME_KEY="iracema-local-ativo-nome";
var HOME_LOCAL="iracemapolis";
var LOCAIS=null, QLOCAL=null, localAtivo=null, _locPick=null, QNOME=null;
/* Carimbos de config (renomear/mover quadra, renomear local): a edição mais nova vence no merge */
var QNOMETS_KEY="iracema-qnomets-v1", QLOCALTS_KEY="iracema-qlocalts-v1", LOCAISTS_KEY="iracema-locaists-v1";
var QNOME_TS=null, QLOCAL_TS=null, LOCAIS_TS=null;
function ensureCfgTS(){
  function ld(k){ try{ var s=localStorage.getItem(k); return s?(JSON.parse(s)||{}):{};}catch(e){ return {}; } }
  if(!QNOME_TS||typeof QNOME_TS!=='object') QNOME_TS=ld(QNOMETS_KEY);
  if(!QLOCAL_TS||typeof QLOCAL_TS!=='object') QLOCAL_TS=ld(QLOCALTS_KEY);
  if(!LOCAIS_TS||typeof LOCAIS_TS!=='object') LOCAIS_TS=ld(LOCAISTS_KEY);
}
function saveCfgTS(){ try{ localStorage.setItem(QNOMETS_KEY,JSON.stringify(QNOME_TS||{})); localStorage.setItem(QLOCALTS_KEY,JSON.stringify(QLOCAL_TS||{})); localStorage.setItem(LOCAISTS_KEY,JSON.stringify(LOCAIS_TS||{})); }catch(e){} }
function _touchQNome(id){ ensureCfgTS(); QNOME_TS[id]=_agoraTS(); saveCfgTS(); }
function _touchQLocal(id){ ensureCfgTS(); QLOCAL_TS[id]=_agoraTS(); saveCfgTS(); }
function _touchLocal(id){ ensureCfgTS(); LOCAIS_TS[id]=_agoraTS(); saveCfgTS(); if(LOCAIS&&LOCAIS[id]) delete LOCAIS[id]._auto; }
function loadLocais(){ try{ var s=localStorage.getItem(LOCAIS_KEY); return s?JSON.parse(s):null; }catch(e){ return null; } }
function saveLocais(){ try{ localStorage.setItem(LOCAIS_KEY, JSON.stringify(LOCAIS)); }catch(e){} if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }
function loadQLocal(){ try{ var s=localStorage.getItem(QLOCAL_KEY); return s?JSON.parse(s):null; }catch(e){ return null; } }
function saveQLocal(){ try{ localStorage.setItem(QLOCAL_KEY, JSON.stringify(QLOCAL)); }catch(e){} if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }
/* Nome de exibição da quadra (permite mesmo nome em locais diferentes; o id interno é único) */
function loadQNome(){ try{ var s=localStorage.getItem(QNOME_KEY); return s?JSON.parse(s):null; }catch(e){ return null; } }
function saveQNome(){ try{ localStorage.setItem(QNOME_KEY, JSON.stringify(QNOME)); }catch(e){} if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }
function quadraNome(id){ if(!QNOME){ QNOME=loadQNome()||{}; } return (QNOME[id]!=null && QNOME[id]!=='') ? QNOME[id] : id; }
function novoQuadraId(nome){ var b=String(nome||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9_-]+/g,'_').replace(/^_+|_+$/g,'')||'Q'; if((!QGEO || !QGEO[b]) && !(_delQuadras&&_delQuadras[b])) return b; var k; do{ k=b+'~'+Math.random().toString(36).slice(2,6); }while((QGEO&&QGEO[k])||(_delQuadras&&_delQuadras[k])); return k; }
function _homeCentro(){ try{ if(_geo&&_geo.corners){ var c=_geo.corners; return [ (c[0][0]+c[2][0])/2, (c[0][1]+c[2][1])/2 ]; } }catch(e){} return ESTACAO_CENTER.slice(); }

/* ===== TIPO DA QUADRA: 'campo' (padrão) ou 'lab' =====
   Mora em data[qid].tipo. Não precisou de schema novo: o documento da quadra
   na nuvem leva o objeto data[qid] inteiro (splitState, firebase-sync.js) —
   sincroniza e faz merge de graça. Ausente = 'campo', então quadra antiga
   continua exatamente como está. Uma quadra de LAB não tem polígono; guarda
   um ponto (data[qid].ponto) só para poder ser tocada no mapa. */
function quadraTipo(id){ var d=(typeof data!=='undefined'&&data[id])||{}; return d.tipo==='lab'?'lab':'campo'; }
function isQuadraLab(id){ return quadraTipo(id)==='lab'; }

/* Áreas internas do laboratório (só para escolher o método do ensaio):
     Entomologia   — bioensaio de mortalidade (tratamento x repetição x avaliação)
     Fitopatologia — fungos in vitro (crescimento micelial) e in vivo (severidade) */
var LAB_TIPOS=['Entomologia','Fitopatologia'];
/* LABORATÓRIO ÚNICO. O laboratório não tem mais especialidade na tela: qualquer
   laboratório faz todos os ensaios de bancada, e o TIPO DE ESTUDO decide o método
   (mortalidade × crescimento/severidade). A Nematologia (fila de amostras) saiu
   do app; dados antigos ficam guardados como estão. Internamente a área
   (Entomologia/Fitopatologia) continua existindo só para escolher o método. */
function quadraLabTipo(id){
  var d=(typeof data!=='undefined'&&data[id])||{};
  if(d.tipo!=='lab') return '';
  return LAB_COMBINAVEIS.indexOf(d.labTipo)>=0?d.labTipo:'Entomologia';
}
function labTipoCor(t){ return '#21a86b'; }
var LAB_MISTO='Entomologia+Fitopatologia', LAB_COMBINAVEIS=['Entomologia','Fitopatologia'];
function quadraLabTipos(id){ return isQuadraLab(id)?LAB_COMBINAVEIS.slice():[]; }
function quadraLabRotulo(id){ return isQuadraLab(id)?'Laboratório':''; }
/* Área interna de um estudo: o tipo de estudo manda; "Folha destacada" e "Outro"
   existem nas duas, aí vale a área gravada no estudo (labArea). */
var TIPO_LAB_AREA={'Mortalidade':'Entomologia','Moluscicida em arena':'Entomologia','Fungo in vitro':'Fitopatologia','Fungo in vivo':'Fitopatologia'};
function estudoLabTipo(qid, st){
  if(st && TIPO_LAB_AREA[st.tipoEstudo]) return TIPO_LAB_AREA[st.tipoEstudo];
  if(st && LAB_COMBINAVEIS.indexOf(st.labArea)>=0) return st.labArea;
  return quadraLabTipo(qid);
}
function quadraLabCorTipo(id){ return ''; }
var LAB_ICONES={};
function labTipoIcone(t){ return 'ciliado'; }
function quadraPonto(id){
  var d=(typeof data!=='undefined'&&data[id])||{};
  if(d.ponto&&d.ponto.length===2&&isFinite(d.ponto[0])&&isFinite(d.ponto[1])) return [Number(d.ponto[0]),Number(d.ponto[1])];
  return null;
}
/* Troca o tipo de uma quadra existente. Campo -> lab só é permitido quando não
   há polígono desenhado: a geometria é o dado mais caro da quadra e some sem
   volta, então em vez de apagar calado a função recusa e explica. */
function setQuadraTipo(id,tipo){
  if(!data[id]) return false;
  var novo=(tipo==='lab')?'lab':'campo';
  if(novo===quadraTipo(id)) return true;
  ensureQGEO();
  if(novo==='lab' && QGEO && QGEO[id] && QGEO[id].length>=3){
    alert('A quadra "'+quadraNome(id)+'" tem polígono desenhado no mapa.\n\nApague os vértices antes de transformá-la em laboratório — assim a geometria não se perde sem querer.');
    return false;
  }
  if(novo==='lab'){
    data[id].tipo='lab';
    if(!quadraPonto(id)){ try{ var c=_map?_map.getCenter():null; data[id].ponto=c?[c.lat,c.lng]:_homeCentro(); }catch(e){ data[id].ponto=_homeCentro(); } }
  }else{
    delete data[id].tipo; delete data[id].ponto;
  }
  _touchQGEO(id); saveQGEO(); save();
  return true;
}
function _localAutoSemUso(id,locais,qlocal,ts){
  var L=locais&&locais[id]; if(!L||!L._auto||(ts&&ts[id])) return false;
  return !Object.keys(qlocal||{}).some(function(q){ return qlocal[q]===id; });
}
function _localAutoSobrando(locais,qlocal,ts){
  return Object.keys(locais||{}).length>1 && _localAutoSemUso(HOME_LOCAL,locais,qlocal,ts);
}
function ensureLocais(){
  if(!LOCAIS) LOCAIS=loadLocais()||{};
  if(!QLOCAL) QLOCAL=loadQLocal()||{};
  if(!QNOME) QNOME=loadQNome()||{};
  /* só cria o local padrão se NÃO existir NENHUM (assim dá pra excluir o de Iracemápolis) */
  if(Object.keys(LOCAIS).length===0) LOCAIS[HOME_LOCAL]={nome:"Local principal", centro:_homeCentro(), zoom:ESTACAO_ZOOM, _auto:true};
  /* O "Local principal" criado aqui é só para o app não abrir sem lugar. Ele
     não sobe para a nuvem (splitState) enquanto ninguém o editar nem puser
     quadra nele, e sai daqui quando a nuvem traz os lugares de verdade. Antes,
     o primeiro login de um técnico gravava esse padrão no workspace. */
  if(_localAutoSobrando(LOCAIS,QLOCAL,LOCAIS_TS)){ delete LOCAIS[HOME_LOCAL]; try{ localStorage.setItem(LOCAIS_KEY, JSON.stringify(LOCAIS)); }catch(e){} }
  var fallback = LOCAIS[HOME_LOCAL] ? HOME_LOCAL : Object.keys(LOCAIS)[0];
  var changed=false;
  if(QGEO && fallback){ Object.keys(QGEO).forEach(function(id){ if(!QLOCAL[id] || !LOCAIS[QLOCAL[id]]){ QLOCAL[id]=fallback; changed=true; } }); }
  localAtivo=_resolveLocalAtivo(localAtivo);
  if(changed) saveQLocal();
  return LOCAIS;
}
/* Em que lugar o app abre.
   ------------------------------------------------------------------------------
   Esta conta é feita DUAS vezes por abertura, e é daí que vinha o bug: uma na
   partida, com o que o aparelho tinha guardado, e outra quando a nuvem chega com
   os lugares de verdade. Na partida de um aparelho zerado — instalação nova,
   armazenamento limpo pelo navegador, ou logout, que apaga tudo — os lugares
   ainda não existem, então `ensureLocais` cria o "Local principal" e escolhe ele.

   Até aqui, tudo bem. O problema era a segunda vez: como `localAtivo` já estava
   preenchido (com aquele padrão), a preferência gravada NUNCA mais era
   consultada, e o padrão recém-criado não existia na nuvem — então o app caía em
   `Object.keys(LOCAIS)[0]`, que não é "o primeiro lugar" no sentido de nenhum
   critério: é a ordem em que as chaves entraram no objeto. O usuário abria o app
   e se via num lugar que nunca escolheu, sem explicação nenhuma na tela.

   A ORDEM ABAIXO É A CORREÇÃO, e cada degrau tem uma razão:

   1. A PREFERÊNCIA GRAVADA VENCE, sempre que o lugar ainda existir. Só duas
      coisas escrevem essa chave — `setLocalAtivo`, que é o usuário tocando no
      lugar, e o reparo de lugares duplicados. Nenhuma delas é palpite do
      programa, e por isso ela vale mais que o que estiver na variável.
   2. O que já está ativo na sessão, se for válido.
   3. O lugar padrão, quando existe.
   4. E só então a primeira chave — que é arbitrária, e está aqui apenas para o
      app nunca abrir sem lugar nenhum. Este degrau NÃO grava a preferência: se
      ele decidisse, a escolha do usuário seria apagada por um palpite, e o erro
      viraria permanente. É exatamente o que acontecia antes. */
function _localAtivoSalvo(){
  try{ return localStorage.getItem(LOCAL_ATIVO_KEY)||''; }catch(e){ return ''; }
}

/* O QUARTO DEGRAU, quando os três de cima não decidiram.
   ------------------------------------------------------------------------------
   Ele era `Object.keys(LOCAIS)[0]` — a ordem em que as chaves entraram no objeto,
   que não é critério nenhum. O relato voltou: "por que ele sempre vai pro
   Picolini? eu uso muito Iracemápolis". E voltou porque a correção anterior
   dependia de HOME_LOCAL ainda existir: quem apagou o Iracemápolis original e
   criou outro no lugar ficou com um id novo, o degrau 3 passou a apontar para um
   lugar que não existe mais, e a decisão caiu de novo no acaso da ordem das
   chaves.

   Este degrau agora decide por EVIDÊNCIA, não por acaso: onde o usuário mexeu
   por último. É um fato registrado — o carimbo de gravação dos estudos —, não um
   palpite sobre preferência. Se ninguém mexeu em lugar nenhum, desempata por
   quantidade de quadras e, em último caso, por nome. Qualquer coisa menos a
   ordem do objeto, que muda sozinha entre aparelhos e não se explica a ninguém.

   Continua valendo o que a correção anterior estabeleceu: ESTE DEGRAU NÃO GRAVA
   a preferência. Se gravasse, o palpite apagaria a escolha do usuário e o erro
   viraria permanente. */
function _localPorEvidencia(){
  try{
    if(!LOCAIS || !Object.keys(LOCAIS).length) return null;
    var rec={}, nq={};
    function conta(q){
      if(!q || q==='__config') return;
      var loc=(QLOCAL && QLOCAL[q]) || HOME_LOCAL;
      if(!LOCAIS[loc]) return;
      nq[loc]=(nq[loc]||0)+1;
      var d=(typeof data!=='undefined' && data) ? data[q] : null;
      ((d&&d.estudos)||[]).forEach(function(st){
        var ts=Number(st&&st._ts)||0;
        if(ts>(rec[loc]||0)) rec[loc]=ts;
      });
    }
    var visto={};
    if(typeof QGEO!=='undefined' && QGEO) Object.keys(QGEO).forEach(function(q){ if(!visto[q]){visto[q]=1; conta(q);} });
    if(typeof data!=='undefined' && data) Object.keys(data).forEach(function(q){ if(!visto[q]){visto[q]=1; conta(q);} });
    var ids=Object.keys(LOCAIS);
    ids.sort(function(a,b){
      var ra=rec[a]||0, rb=rec[b]||0;
      if(rb!==ra) return rb-ra;                       /* mexeu por último */
      var qa=nq[a]||0, qb=nq[b]||0;
      if(qb!==qa) return qb-qa;                       /* mais quadras */
      var na=String((LOCAIS[a]&&LOCAIS[a].nome)||a), nb=String((LOCAIS[b]&&LOCAIS[b].nome)||b);
      var c=na.localeCompare(nb,'pt-BR');
      return c || String(a).localeCompare(String(b));  /* nome, depois id: sempre igual */
    });
    return ids[0]||null;
  }catch(e){ return null; }
}

/* O RESGATE PELO NOME.
   ------------------------------------------------------------------------------
   O relato voltou uma terceira vez, agora já com a evidência no lugar do acaso:
   "ainda vai pro Picolini e dá a mensagem". Se a mensagem apareceu, a preferência
   gravada NÃO foi encontrada — e a pessoa jurava ter escolhido o lugar.

   As duas rodadas anteriores consertaram quem DECIDE. O que estava errado é o
   que se GRAVA: só o id. E o id é a parte instável desta base — local apagado e
   recriado ganha id novo, e `fundirLugaresDuplicados` faz o id perdedor sumir
   (o próprio código documenta que o merge entre aparelhos já criou dois
   "Iracemápolis"). Nos dois casos a escolha do usuário continuava gravada,
   apontando para um id que não existe mais, e o app ia adivinhar.

   O nome é o que a pessoa escolheu de verdade e é o que sobrevive aos dois casos.
   Quando o id morre mas existe um lugar com o mesmo nome, isso NÃO é palpite: é a
   mesma escolha sob um id novo. Por isso este degrau — e só ele, entre os que não
   são o id exato — pode regravar a preferência: sem regravar, o resgate teria de
   acontecer de novo a cada abertura, e uma fusão futura o quebraria outra vez.

   Nome repetido desempata por quantidade de quadras, a mesma regra que
   `fundirLugaresDuplicados` usa para escolher o sobrevivente. */
function _localAtivoNomeSalvo(){
  try{ return localStorage.getItem(LOCAL_ATIVO_NOME_KEY)||''; }catch(e){ return ''; }
}
function _localPorNomeSalvo(){
  var nome=_locNorm(_localAtivoNomeSalvo());
  if(!nome || !LOCAIS) return null;
  var cands=Object.keys(LOCAIS).filter(function(id){
    return _locNorm((LOCAIS[id]&&LOCAIS[id].nome)||'')===nome;
  });
  if(!cands.length) return null;
  if(cands.length===1) return cands[0];
  cands.sort(function(a,b){
    var qa=0, qb=0;
    try{ qa=quadrasDoLocal(a).length; qb=quadrasDoLocal(b).length; }catch(e){}
    return qb-qa || String(a).localeCompare(String(b));
  });
  return cands[0];
}

/* Por que o app abriu onde abriu. Só para a tela poder explicar quando foi
   palpite — quem escolheu não precisa de aviso. */
var _localMotivo='';
function _resolveLocalAtivo(atual){
  if(!LOCAIS) return atual;
  var salvo=_localAtivoSalvo();
  if(salvo && LOCAIS[salvo]){
    _localMotivo='escolha';
    /* Preferência antiga guardou só o id (era o que existia). Anotar o nome agora,
       enquanto o id ainda é válido, é o que protege da PRÓXIMA vez que ele mudar
       -- e é registro do que a pessoa já escolheu, não palpite sobre o que ela quer. */
    if(!_localAtivoNomeSalvo()){
      try{ localStorage.setItem(LOCAL_ATIVO_NOME_KEY, (LOCAIS[salvo]&&LOCAIS[salvo].nome)||''); }catch(e){}
    }
    return salvo;
  }
  var porNome=_localPorNomeSalvo();
  if(porNome){
    _localMotivo='escolha';
    /* Regrava o id: a escolha é a mesma, só o id mudou. Ver o comentário acima. */
    try{ localStorage.setItem(LOCAL_ATIVO_KEY, porNome); }catch(e){}
    return porNome;
  }
  if(atual && LOCAIS[atual]){ _localMotivo='sessao'; return atual; }
  if(LOCAIS[HOME_LOCAL]){ _localMotivo='padrao'; return HOME_LOCAL; }
  var ev=_localPorEvidencia();
  if(ev){ _localMotivo='evidencia'; return ev; }
  _localMotivo='evidencia';
  return Object.keys(LOCAIS)[0];
}
/* Enumera as quadras do local. Percorre QGEO (quadras de campo, que existem por
   terem geometria) E data (para alcançar as de LABORATÓRIO, que não têm polígono
   e portanto não têm entrada em QGEO). Sem isso a quadra de lab some de tudo:
   mapa, contagens, checagem de nome repetido e mudança de local. */
function quadrasDoLocal(id){
  ensureLocais(); var out=[], visto={};
  function add(q){ if(visto[q]) return; if((QLOCAL[q]||HOME_LOCAL)!==id) return; visto[q]=1; out.push(q); }
  if(QGEO) Object.keys(QGEO).forEach(add);
  if(typeof data!=='undefined'&&data) Object.keys(data).forEach(function(q){
    if(q==='__config') return;
    if(_delQuadras&&_delQuadras[q]) return;   /* respeita a lápide de exclusão */
    if(QGEO&&QGEO[q]) return;                 /* já entrou pelo laço de cima */
    if(!isQuadraLab(q)) return;               /* sem geometria e sem ser lab: resto órfão, fica fora */
    add(q);
  });
  return out;
}
function quadrasAtivas(){ return quadrasDoLocal(localAtivo); }
function novoLocalId(){ return 'loc'+Date.now().toString(36)+Math.floor(Math.random()*1000); }
/* Aguarda geometria real na primeira sincronização; não recentraliza a cada atualização. */
var _mapInitialLocalPending=true;
function enquadrarLocalInicial(){
  if(!_mapInitialLocalPending||!_map)return;
  ensureLocais();
  var loc=LOCAIS[localAtivo];if(!loc)return;
  var temQuadra=quadrasDoLocal(localAtivo).some(function(q){
    return (QGEO&&QGEO[q]&&QGEO[q].length)||quadraPonto(q);
  });
  var centro=loc.centro;
  var temCentro=Array.isArray(centro)&&centro.length===2&&centro.every(Number.isFinite)&&
    (centro[0]!==ESTACAO_CENTER[0]||centro[1]!==ESTACAO_CENTER[1]);
  if(!temQuadra&&!temCentro)return;
  _map.invalidateSize();
  flyToLocal(localAtivo);
  _mapInitialLocalPending=false;
}
function flyToLocal(id){
  if(!_map) initMap(); ensureLocais(); var Lc=LOCAIS[id]; if(!Lc) return;
  var qs=quadrasDoLocal(id);
  if(qs.length){ var b=99,s=999,e=-99,n=-999;
    qs.forEach(function(q){
      var pts=QGEO[q]||[];
      if(!pts.length){ var pl=quadraPonto(q); if(pl) pts=[pl]; } /* lab: entra pelo ponto */
      pts.forEach(function(p){ if(p[0]<b)b=p[0]; if(p[0]>n)n=p[0]; if(p[1]<s)s=p[1]; if(p[1]>e)e=p[1]; });
    });
    if(b<=n&&s<=e&&(n-b)<0.25&&(e-s)<0.25){
      /* só enquadra nas quadras se elas estiverem juntas (< ~27 km). Se uma quadra
         estiver fora do lugar, o bounds fica gigante e afastaria o zoom — nesse caso
         caímos no centro cadastrado do local (abaixo). */
      try{ if(_map.getBearing) _map.setBearing(0); }catch(e0){}
      try{ _map.flyToBounds([[b,s],[n,e]],{padding:[60,60],maxZoom:18,duration:0.8}); return; }
      catch(e2){ try{ _map.fitBounds([[b,s],[n,e]],{padding:[60,60],maxZoom:18}); return; }catch(e3){} }
    }
  }
  try{ if(_map.getBearing) _map.setBearing(0); }catch(eb){}
  var z=Math.min(SAT_MAX_ZOOM, Lc.zoom||16);
  try{ _map.flyTo(Lc.centro||ESTACAO_CENTER, z, {duration:0.8}); }
  catch(e4){ try{ _map.setView(Lc.centro||ESTACAO_CENTER, z); }catch(e5){} }
}
/* Grava a preferência de lugar e CONFERE que ficou gravada. Devolve false quando
   o armazenamento recusou (cota cheia, modo privativo, storage bloqueado) — que é
   uma coisa que o usuário precisa saber, não um detalhe para engolir. */
function _localGravaPreferencia(id){
  var nome=(LOCAIS&&LOCAIS[id]&&LOCAIS[id].nome)||'';
  try{
    localStorage.setItem(LOCAL_ATIVO_KEY, id);
    localStorage.setItem(LOCAL_ATIVO_NOME_KEY, nome);
    return localStorage.getItem(LOCAL_ATIVO_KEY)===id;
  }catch(e){ return false; }
}

/* TROCAR DE LUGAR AGORA versus DECLARAR ONDE EU TRABALHO — são duas coisas, e
   tratá-las como uma só foi a causa real do "ele sempre volta pro Picolini".

   O GPS troca o lugar quando você chega numa fazenda. Isso é sobre HOJE. Mas a
   troca chamava `setLocalAtivo`, que GRAVA a preferência — então o palpite do
   GPS sobrescrevia, em cada abertura, a escolha que a pessoa tinha feito à mão.
   Nenhum conserto no lado de quem LÊ a preferência poderia funcionar, porque o
   problema estava em quem a ESCREVIA.

   `setLocalAtivoSessao` faz tudo o que a troca precisa fazer na tela e não
   encosta na preferência. É o que o GPS usa. `setLocalAtivo` continua sendo o
   toque do usuário, e só ele grava. */
function setLocalAtivoSessao(id){
  ensureLocais(); if(!LOCAIS[id]) return false;
  localAtivo=id;
  _localAplicaTroca(id);
  return true;
}
function setLocalAtivo(id){
  ensureLocais(); if(!LOCAIS[id]) return;
  localAtivo=id;
  /* Gravação conferida, não tentada. Este `try` engolia calado a falha de cota:
     o app trocava de lugar na tela, nada era gravado, e na abertura seguinte a
     pessoa voltava para o lugar errado sem nenhuma pista do motivo. Se não deu
     para gravar, quem precisa saber é o usuário — ele é que vai reabrir o app. */
  if(!_localGravaPreferencia(id)){
    try{ if(typeof _stxToast==='function')
      _stxToast('Troquei de lugar agora, mas NÃO consegui guardar essa escolha neste aparelho — o armazenamento recusou. Na próxima abertura o app pode voltar para outro lugar.', 7000);
    }catch(e){}
  }
  _localAplicaTroca(id);
}
/* Tudo o que a tela precisa refazer quando o lugar muda. Não sabe, e não deve
   saber, se a troca foi escolha ou GPS. */
function _localAplicaTroca(id){
  _mapInitialLocalPending=false;
  ndviMeans=null; if(ndviOverlay&&_map){ try{_map.removeLayer(ndviOverlay);}catch(e){} ndviOverlay=null; }
  closeLocalMenu();
  flyToLocal(id); render(); buildLocalChip(); if(typeof renderNdviRank==='function') renderNdviRank();
  /* o chip do clima acompanha o local: trocar de lugar troca a estação. climaMac
     zera junto, senão o painel continuaria aberto na estação do local anterior. */
  climaMac=null;
  _climaWhere=null;
  _climaWhereGPS=false;
  if(typeof climaChipAtualiza==='function'){ try{ climaChipAtualiza(); }catch(e){} }
  var cp=document.getElementById('climaPanel');
  if(cp&&cp.style.display==='block'){
    try{ buildClimaPanel(); climaModeInit(); }catch(e){}
  }
  var p=document.getElementById('ndviPanel'); if(p&&p.style.display==='block'){ try{ ndviLoadDates(); }catch(e){} if(ndviIndex&&ndviDate) setTimeout(function(){ try{ndviLoadImage();}catch(e){} },350); }
}
/* ---- UI: chip do local + menu + modal "Novo local" (busca geocoder) ---- */
function _locCss(){ if(document.getElementById('locCss'))return; var s=document.createElement('style'); s.id='locCss';
  s.textContent='.loc-chip{display:inline-flex;align-items:center;gap:6px;margin-top:5px;background:var(--surface-3,#161e1a);border:1px solid var(--border,#26322b);color:var(--accent,#37d684);padding:5px 11px;border-radius:999px;font:600 11px/1 -apple-system,system-ui,sans-serif;cursor:pointer;max-width:78vw;white-space:nowrap;transition:background .15s,border-color .15s}.loc-chip:hover{background:#1d2721;border-color:#33453a}.loc-chip b{color:#eaf3ed;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:44vw}.loc-chip .car{color:var(--text-3,#6d7f73);font-size:9px}.loc-chip .sub{color:var(--text-3,#6d7f73);font-weight:600}'+
  '.loc-menu{position:fixed;z-index:1600;background:#0e120e;border:1px solid #2a3a2a;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.6);min-width:230px;max-width:86vw;overflow:hidden;font:13px system-ui,sans-serif}.loc-mi{padding:9px 12px;color:#cfe0cf;cursor:pointer;display:flex;justify-content:space-between;gap:8px;align-items:center}.loc-mi:hover{background:#16241a}.loc-mi.on{background:#15301a}.loc-mi .sub{color:#6a8a6a;font-size:11px;display:flex;align-items:center;gap:6px}.loc-sep{height:1px;background:#1e2e1e}.loc-new{color:var(--text);font-weight:700}.loc-x{color:#7a5a5a;font-size:13px;padding:0 3px;cursor:pointer}.loc-x:hover{color:#ff8a80}'+
  '.loc-modal{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:1700;display:none;align-items:center;justify-content:center;padding:16px}.loc-box{background:#0e120e;border:1px solid #2a3a2a;border-radius:14px;max-width:440px;width:100%;padding:16px;font:13px system-ui,sans-serif;color:#dfeadf;box-sizing:border-box}.loc-box h3{margin:0 0 6px;font-size:15px;color:#cfe6cf}.loc-box label{display:block;font-size:11px;color:#8aa88a;margin:10px 0 3px;font-weight:600;letter-spacing:.4px}.loc-box input{width:100%;box-sizing:border-box;background:#0a0e0a;border:1px solid #2a3a2a;border-radius:8px;color:#eaf0ea;padding:9px;font-size:14px}.loc-box .row{display:flex;gap:8px}.loc-btn{flex:1;border:none;border-radius:9px;padding:10px;font-weight:700;cursor:pointer;font-size:13px}.loc-ok{background:var(--acao-bg);color:var(--acao-ink)}.loc-ok:hover{background:#35373c}.loc-cancel{background:#222;color:#bbb}.loc-2nd{background:var(--surface);color:var(--text);border:1px solid var(--border)}.loc-res{margin-top:6px;max-height:168px;overflow:auto}.loc-ri{padding:8px;border:1px solid #1e2e1e;border-radius:8px;margin-top:5px;cursor:pointer;font-size:12px;color:#cfe0cf}.loc-ri:hover{background:#16241a}'+
  '.lm-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--border-soft,#1e2e1e)}.lm-info{display:flex;flex-direction:column;gap:2px;min-width:0}.lm-info b{color:var(--text,#eaf3ed);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lm-info span{font-size:11px;color:var(--text-3,#6a8a6a)}.lm-del{flex:none;background:rgba(216,75,67,.12);color:var(--danger,#d84b43);border:1px solid rgba(216,75,67,.42);border-radius:8px;padding:7px 13px;font-size:12px;font-weight:700;cursor:pointer}.lm-del:hover{background:rgba(216,75,67,.22)}'+
  '.lm-sec{flex:none;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:7px 11px;font-weight:700;cursor:pointer}.lm-grp{margin-top:12px;border:1px solid var(--border,#26322b);border-radius:10px;padding:0 10px}.lm-grp .lm-row:last-child{border-bottom:none}.lm-grp-h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0 8px;border-bottom:1px solid var(--border,#26322b)}.lm-in{flex-wrap:wrap}.lm-in .lm-info{flex:1 1 120px}'+
  '.lm-chks{max-height:46vh;overflow:auto}.loc-box .lm-chk{display:flex;align-items:center;gap:10px;margin:0;padding:9px 2px;border-bottom:1px solid var(--border-soft,#1e2e1e);cursor:pointer;color:var(--text,#eaf3ed);font-size:13px;font-weight:400;letter-spacing:0}.loc-box .lm-chk input{width:18px;height:18px;padding:0;margin:0;flex:none}.lm-chk span{display:flex;flex-direction:column;gap:2px;min-width:0}.lm-chk b{font-weight:700}.lm-chk i{font-style:normal;font-size:11px;color:var(--text-3,#6a8a6a)}'+
  '.loc-grp{padding:8px 12px 3px;font-size:11px;font-weight:700;color:#8aa88a}.loc-in{padding-left:24px}';
  document.head.appendChild(s);
}
/* Aviso de abertura por palpite: uma vez por sessão, e só quando havia escolha
   a fazer. Abrir no lugar errado sem dizer nada foi o relato duas vezes — a
   pessoa via o app noutro lugar e não tinha como saber por quê nem o que fazer.
   O toque no nome do lugar grava a preferência e o palpite nunca mais acontece. */
var _localAvisou=false;
function _localAvisaPalpite(){
  if(_localAvisou) return;
  if(_localMotivo!=='evidencia') return;
  if(!LOCAIS || Object.keys(LOCAIS).length<2) return;   /* um lugar só: não houve escolha */
  _localAvisou=true;
  var nome=(LOCAIS[localAtivo]&&LOCAIS[localAtivo].nome)||'—';
  try{ if(typeof _stxToast==='function')
    _stxToast('Abrindo em '+nome+' — onde você mexeu por último. Toque no nome do lugar para escolher outro e o app passa a abrir sempre nele.', 7000);
  }catch(e){}
}
function buildLocalChip(){
  _locCss(); ensureLocais();
  var host=document.querySelector('.top-bar > div:first-child'); if(!host) return;
  var chip=document.getElementById('localChip');
  if(!chip){ chip=document.createElement('div'); chip.id='localChip'; chip.className='loc-chip'; chip.onclick=toggleLocalMenu; host.appendChild(chip); }
  var nome=(LOCAIS[localAtivo]&&LOCAIS[localAtivo].nome)||'—';
  var _ld=(LOCAIS[localAtivo]&&LOCAIS[localAtivo].localidade)||'';
  if(_ld && _locNorm(nome).indexOf(_locNorm(_ld))<0) nome=_ld+' › '+nome;
  var n=quadrasDoLocal(localAtivo).length;
  chip.innerHTML='<b>'+esc(nome)+'</b> <span class="sub">'+n+' quadra'+(n===1?'':'s')+'</span> <span class="car">▾</span>';
  _localAvisaPalpite();
}
function closeLocalMenu(){ var m=document.getElementById('localMenu'); if(m) m.remove(); document.removeEventListener('click', _locMenuOutside, true); }
function _locMenuOutside(e){ var m=document.getElementById('localMenu'), c=document.getElementById('localChip'); if(m && !m.contains(e.target) && c && !c.contains(e.target)) closeLocalMenu(); }
/* ---------------------------------------- lugares duplicados ---------------
   O merge entre aparelhos pode criar duas entradas em LOCAIS para a MESMA
   estação (ids diferentes, mesmo nome) — foi o que fez Iracemápolis aparecer
   como duas localidades. Vínculo órfão o ensureLocais já resolve; isto aqui é
   o outro caso, que ele não vê porque as duas entradas são válidas. */
function _locNorm(s){
  return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
         .toLowerCase().replace(/\s+/g,' ').trim();
}
function diagnosticarLugares(){
  ensureLocais();
  var lugares=Object.keys(LOCAIS).map(function(id){
    return { id:id, nome:LOCAIS[id].nome||'(sem nome)',
             quadras:quadrasDoLocal(id).length, ativo:(id===localAtivo) };
  });
  var porNome={};
  lugares.forEach(function(l){ var k=_locNorm(l.nome); (porNome[k]=porNome[k]||[]).push(l); });
  var grupos=Object.keys(porNome).map(function(k){ return porNome[k]; })
              .filter(function(g){ return g.length>1; });
  return { lugares:lugares, duplicados:grupos };
}
/* Funde os de mesmo nome, mantendo o que tem mais quadras (empate: o ativo). */
function fundirLugaresDuplicados(silencioso){
  var d=diagnosticarLugares();
  if(!d.duplicados.length){
    if(!silencioso && typeof _stxToast==='function') _stxToast('Nenhum local duplicado.');
    return 0;
  }
  var movidas=0, apagados=[];
  d.duplicados.forEach(function(g){
    var alvo=g.slice().sort(function(a,b){
      if(b.quadras!==a.quadras) return b.quadras-a.quadras;
      return (b.ativo?1:0)-(a.ativo?1:0);
    })[0];
    g.forEach(function(l){
      if(l.id===alvo.id) return;
      quadrasDoLocal(l.id).forEach(function(q){ QLOCAL[q]=alvo.id; movidas++; });
      delete LOCAIS[l.id]; apagados.push(l.nome);
      if(localAtivo===l.id) localAtivo=alvo.id;
    });
  });
  saveQLocal(); saveLocais();
  /* A fusão faz o id perdedor sumir. Se o usuário estava nele, a preferência tem
     de acompanhar -- id E nome --, senão a próxima abertura cai no palpite: era
     por aqui que o "Iracemápolis duplicado" virava "abriu no Picolini". */
  _localGravaPreferencia(localAtivo);
  if(typeof _touchGeoref==='function') _touchGeoref();
  if(typeof cloudSaveSoon==='function') cloudSaveSoon();
  try{ buildLocalChip(); }catch(e){}
  try{ render(); }catch(e){}
  if(!silencioso && typeof _stxToast==='function')
    _stxToast(apagados.length+' '+(apagados.length>1?'locais':'local')+' duplicado'+(apagados.length>1?'s':'')+' fundido'+(apagados.length>1?'s':'')+' · '+movidas+' quadras religadas');
  return apagados.length;
}
function toggleLocalMenu(){ if(document.getElementById('localMenu')){ closeLocalMenu(); } else { openLocalMenu(); } }
function openLocalMenu(){
  _locCss(); ensureLocais(); closeLocalMenu();
  var chip=document.getElementById('localChip'), r=chip?chip.getBoundingClientRect():{left:12,bottom:50};
  var m=document.createElement('div'); m.id='localMenu'; m.className='loc-menu';
  var html='';
  _localidadesBlocos().forEach(function(b){
    if(b.nome) html+='<div class="loc-grp">'+esc(b.nome)+'</div>';
    b.ids.forEach(function(id){ var Lc=LOCAIS[id], n=quadrasDoLocal(id).length, on=(id===localAtivo);
      html+='<div class="loc-mi'+(on?' on':'')+(b.nome?' loc-in':'')+'" data-go="'+id+'"><span>'+(on?'✓ ':'')+esc(Lc.nome)+'</span><span class="sub">'+n+'q</span></div>';
    });
  });
  var _dup=diagnosticarLugares().duplicados;
  if(_dup.length){
    html+='<div class="loc-sep"></div><div class="loc-mi" data-fundir="1" style="color:var(--ag-warn,#a8571e)">'+
          '&#9888; '+_dup.length+' '+(_dup.length>1?'locais':'local')+' repetido'+(_dup.length>1?'s':'')+' — juntar</div>';
  }
  html+='<div class="loc-sep"></div><div class="loc-mi loc-new" data-new="1">'+ic('plus',15)+' Novo local…</div>'+
        '<div class="loc-mi loc-manage" data-manage="1">'+ic('gear',15)+' Gerenciar locais</div>';
  m.innerHTML=html; document.body.appendChild(m);
  m.style.left=Math.max(8,Math.min(r.left, window.innerWidth-m.offsetWidth-8))+'px';
  m.style.top=((r.bottom||50)+6)+'px';
  m.addEventListener('click', function(e){
    var it=e.target.closest('.loc-mi'); if(!it) return;
    if(it.getAttribute('data-fundir')){
      var d=diagnosticarLugares();
      var txt=d.duplicados.map(function(g){
        return '• ' + g[0].nome + ' (' + g.map(function(x){ return x.quadras+'q'; }).join(' + ') + ')';
      }).join('\n');
      if(confirm('Estes locais têm o mesmo nome e são a mesma coisa:\n\n'+txt+
                 '\n\nJuntar num só? As quadras vão todas para o que tem mais, nenhuma é apagada.')){
        closeLocalMenu(); fundirLugaresDuplicados();
      }
      return;
    }
    if(it.getAttribute('data-new')){ closeLocalMenu(); abrirNovoLocal(); return; }
    if(it.getAttribute('data-manage')){ closeLocalMenu(); gerenciarLocais(); return; }
    var go=it.getAttribute('data-go'); if(go) setLocalAtivo(go);
  });
  setTimeout(function(){ document.addEventListener('click', _locMenuOutside, true); },0);
}
function excluirLocal(id){
  ensureLocais(); if(!LOCAIS[id]) return;
  if(Object.keys(LOCAIS).length<=1){ alert('Não é possível excluir o último local — precisa existir pelo menos um.'); return; }
  var qs=quadrasDoLocal(id), nome=LOCAIS[id].nome;
  var temEstudo=qs.some(_quadraTemEstudo);
  if(temEstudo && !_papelPermite('excluir')) return;
  var _apagar=function(){
    safetyBackup('antes de excluir local '+nome);
    qs.forEach(function(q){ delete QGEO[q]; if(data[q]) delete data[q]; delete QLOCAL[q]; if(QNOME) delete QNOME[q]; _delQuadras[q]=_agoraTS(); });
    delete LOCAIS[id];
    _delLocais[id]=_agoraTS(); saveDelTombs();
    var resto=Object.keys(LOCAIS);
    if(localAtivo===id) localAtivo=resto[0];
    _cloudAllowShrink=true; /* exclusão intencional (merge preserva adições de outros aparelhos) */
    saveQGEO(); save(); saveLocais(); saveQLocal(); saveQNome();
    if(typeof updateAgendaBadge==='function') updateAgendaBadge();
    setLocalAtivo(localAtivo);
    if(document.getElementById('locManage')) gerenciarLocais(); /* re-renderiza o painel se aberto */
  };
  var rotulo='Excluir o local "'+nome+'"'+(qs.length?(qs.length>1?(' e suas '+qs.length+' quadras.'):' e sua quadra.'):'.');
  /* Sem estudo dentro, a senha (que só a nuvem confere) não protege dado de
     ensaio nenhum — e quem trabalha só no aparelho ficava com o local de teste
     para sempre. Aí basta digitar o nome. Com estudo, a assinatura continua. */
  if(!temEstudo && !_nuvemConectada()){
    _formulario({titulo:'Excluir local', sub:rotulo+' Nenhum estudo neste local.', ok:'Excluir',
      campos:[{id:'nome', rotulo:'Para confirmar, digite o nome do local', obrigatorio:true, placeholder:nome}]},
      function(v){
        if(v.nome.toLowerCase()!==String(nome).trim().toLowerCase()) return 'O nome não confere. Nada foi excluído.';
        _apagar(); return '';
      });
    return;
  }
  requireDeletePassword(rotulo, _apagar);
}
/* Painel "Gerenciar locais" — excluir qualquer local (com confirmação forte) */
/* ---- Localidades: agrupam locais JÁ salvos sob um nome (ex.: as duas áreas do
   Bosqueiro). O nome fica no próprio local (LOCAIS[id].localidade), então vai
   para a nuvem junto com ele, sem coleção nova. Separar = tirar esse campo:
   o local e as quadras dele não mudam. */
var _locdChave='';
function _kq(k){ return encodeURIComponent(k).replace(/'/g,'%27'); }
function _localidadeDe(id){ var L=LOCAIS&&LOCAIS[id]; return (L&&L.localidade)||''; }
function _localidadesBlocos(){
  var blocos=[], porChave={};
  Object.keys(LOCAIS).forEach(function(id){
    var nm=_localidadeDe(id), k=nm?_locNorm(nm):'';
    if(!k){ blocos.push({nome:'', ids:[id]}); return; }
    if(!porChave[k]){ porChave[k]={nome:nm, ids:[]}; blocos.push(porChave[k]); }
    porChave[k].ids.push(id);
  });
  return blocos;
}
function _localidadesRefresh(msg){
  var m=document.getElementById('locModal'); if(m) m.style.display='none';
  try{ buildLocalChip(); }catch(e){}
  if(document.getElementById('locManage')) gerenciarLocais();
  if(msg && typeof _stxToast==='function') _stxToast(msg);
}
function abrirLocalidade(kEnc){
  _locCss(); ensureLocais();
  _locdChave=kEnc?decodeURIComponent(kEnc):'';
  var atual='', sel={}, ids=[];
  if(_locdChave) Object.keys(LOCAIS).forEach(function(id){ if(_locNorm(_localidadeDe(id))===_locdChave){ atual=_localidadeDe(id); sel[id]=1; } });
  _localidadesBlocos().forEach(function(b){ ids=ids.concat(b.ids); });
  var lista=ids.map(function(id){
    var Lc=LOCAIS[id], n=quadrasDoLocal(id).length, outra=_localidadeDe(id);
    var dica=(outra && !sel[id]) ? ' · está em '+esc(outra) : '';
    return '<label class="lm-chk"><input type="checkbox" value="'+id+'"'+(sel[id]?' checked':'')+'><span><b>'+esc(Lc.nome)+'</b><i>'+n+' quadra'+(n===1?'':'s')+dica+'</i></span></label>';
  }).join('');
  var m=document.getElementById('locModal');
  if(!m){ m=document.createElement('div'); m.id='locModal'; m.className='loc-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; }
  document.body.appendChild(m); /* por último no DOM: fica acima do painel Gerenciar locais */
  m.innerHTML='<div class="loc-box"><h3>'+(_locdChave?'Editar localidade':'Nova localidade')+'</h3>'+
    '<div style="font-size:11px;color:var(--gp-text-2,#6a8a6a);margin-bottom:2px">Junta locais já salvos sob um nome. Os locais e as quadras ficam como estão, e podem ser separados depois.</div>'+
    '<label>Nome da localidade</label><input id="locdNome" placeholder="Ex.: Fazenda Santa Rita" autocomplete="off" value="'+esc(atual)+'">'+
    '<label>Locais que entram nela</label><div class="lm-chks">'+lista+'</div>'+
    '<div class="row" style="margin-top:12px"><button class="loc-btn loc-ok" onclick="salvarLocalidade()">'+(_locdChave?'Salvar':'Criar localidade')+'</button><button class="loc-btn loc-cancel" onclick="document.getElementById(\'locModal\').style.display=\'none\'">Cancelar</button></div></div>';
  m.style.display='flex';
  setTimeout(function(){ var i=document.getElementById('locdNome'); if(i && !_locdChave) i.focus(); },60);
}
function salvarLocalidade(){
  ensureLocais();
  var nome=((document.getElementById('locdNome')||{}).value||'').trim();
  if(!nome){ alert('Dê um nome à localidade.'); return; }
  var marc={}, nMarc=0;
  document.querySelectorAll('#locModal .lm-chks input:checked').forEach(function(c){ marc[c.value]=1; nMarc++; });
  if(!nMarc){ alert('Marque pelo menos um local.'); return; }
  var k=_locNorm(nome), mudou=0;
  if(!_locdChave){ /* nova, mas já existe uma com esse nome: os locais entram nela, com o nome que ela já tem */
    Object.keys(LOCAIS).forEach(function(id){ var a=_localidadeDe(id); if(a && _locNorm(a)===k && !marc[id]) nome=a; });
  }
  Object.keys(LOCAIS).forEach(function(id){
    var L=LOCAIS[id], atual=L.localidade||'';
    if(marc[id]){ if(atual!==nome){ L.localidade=nome; _touchLocal(id); mudou++; } }
    else if(_locdChave && atual && _locNorm(atual)===_locdChave){ delete L.localidade; _touchLocal(id); mudou++; }
  });
  if(mudou) saveLocais();
  _localidadesRefresh(mudou ? 'Localidade "'+nome+'" · '+nMarc+' '+(nMarc===1?'local':'locais') : '');
}
function separarDaLocalidade(id){
  ensureLocais(); var L=LOCAIS[id]; if(!L||!L.localidade) return;
  var ld=L.localidade; delete L.localidade; _touchLocal(id); saveLocais();
  _localidadesRefresh('"'+L.nome+'" separado de '+ld);
}
function desfazerLocalidade(kEnc){
  ensureLocais();
  var k=decodeURIComponent(kEnc||''), ids=Object.keys(LOCAIS).filter(function(id){ return _locNorm(_localidadeDe(id))===k; });
  if(!ids.length) return;
  var nome=_localidadeDe(ids[0]);
  if(!confirm('Desfazer a localidade "'+nome+'"?\n\nOs '+ids.length+' '+(ids.length===1?'local':'locais')+' e as quadras continuam como estão; só deixam de ficar agrupados.')) return;
  ids.forEach(function(id){ delete LOCAIS[id].localidade; _touchLocal(id); });
  saveLocais();
  _localidadesRefresh('Localidade "'+nome+'" desfeita');
}
function gerenciarLocais(){
  _locCss(); ensureLocais();
  var m=document.getElementById('locManage');
  if(!m){ m=document.createElement('div'); m.id='locManage'; m.className='loc-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  function linha(id, dentro){ var Lc=LOCAIS[id], n=quadrasDoLocal(id).length;
    return '<div class="lm-row'+(dentro?' lm-in':'')+'"><div class="lm-info"><b>'+esc(Lc.nome)+'</b><span>'+n+' quadra'+(n===1?'':'s')+'</span></div>'+
      '<div class="lm-acts" style="display:flex;gap:6px">'+
      '<button class="lm-sec" onclick="renomearLocal(\''+id+'\')">Renomear</button>'+
      (dentro?'<button class="lm-sec" onclick="separarDaLocalidade(\''+id+'\')">Separar</button>':'')+
      '<button class="lm-del" onclick="excluirLocal(\''+id+'\')">Excluir</button></div></div>';
  }
  var rows=_localidadesBlocos().map(function(b){
    if(!b.nome) return linha(b.ids[0], false);
    var k=_kq(_locNorm(b.nome)), q=b.ids.length;
    return '<div class="lm-grp"><div class="lm-grp-h"><div class="lm-info"><b>'+esc(b.nome)+'</b><span>Localidade · '+q+' '+(q===1?'local':'locais')+'</span></div>'+
      '<div class="lm-acts" style="display:flex;gap:6px"><button class="lm-sec" onclick="abrirLocalidade(\''+k+'\')">Editar</button><button class="lm-sec" onclick="desfazerLocalidade(\''+k+'\')" title="Separa os locais de novo; as quadras não mudam">Desagrupar</button></div></div>'+
      b.ids.map(function(id){ return linha(id, true); }).join('')+'</div>';
  }).join('');
  m.innerHTML='<div class="loc-box" style="position:relative"><button class="panel-x-tr" onclick="document.getElementById(\'locManage\').style.display=\'none\'" aria-label="Fechar" title="Fechar">✕</button><h3>'+ic('gear',16)+' Gerenciar locais</h3>'+
    '<div style="font-size:11px;color:var(--gp-text-3,#8a948e);margin-bottom:8px">Excluir um local apaga também as quadras dele. Localidade agrupa locais, como duas áreas da mesma fazenda.</div>'+
    '<button class="loc-btn loc-2nd" style="width:100%;flex:none;display:flex;align-items:center;justify-content:center;gap:6px;margin-bottom:2px" onclick="abrirLocalidade(\'\')">'+ic('plus',15)+' Nova localidade</button>'+
    rows+
    '<div class="row" style="margin-top:12px"><button class="loc-btn loc-cancel" onclick="document.getElementById(\'locManage\').style.display=\'none\'">Fechar</button></div></div>';
  m.style.display='flex';
}
function abrirNovoLocal(){
  _locCss();
  var m=document.getElementById('locModal');
  if(!m){ m=document.createElement('div'); m.id='locModal'; m.className='loc-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  _locPick=null;
  m.innerHTML='<div class="loc-box">'+
    '<h3>Novo local</h3>'+
    '<div style="font-size:11px;color:var(--gp-text-2,#6a8a6a);margin-bottom:2px">Depois de criar o local, desenhe as quadras no mapa.</div>'+
    '<label>Nome do local</label><input id="locNome" placeholder="Ex.: Fazenda Cordeirópolis" autocomplete="off">'+
    '<label>Buscar endereço / cidade</label>'+
    '<div class="row"><input id="locBusca" placeholder="Ex.: Cordeirópolis SP" autocomplete="off"><button class="loc-btn loc-2nd" style="flex:none;padding:10px 14px" onclick="geocodeGo()">Buscar</button></div>'+
    '<div id="locRes" class="loc-res"></div>'+
    '<div style="font-size:11px;color:var(--gp-text-2,#6a8a6a);margin:10px 0 2px">…ou use o que está visível no mapa agora:</div>'+
    '<div class="row" style="margin-top:4px"><button class="loc-btn loc-ok" onclick="criarLocal()">Criar local</button><button class="loc-btn loc-cancel" onclick="document.getElementById(\'locModal\').style.display=\'none\'">Cancelar</button></div>'+
    '</div>';
  m.style.display='flex';
  setTimeout(function(){ var i=document.getElementById('locNome'); if(i) i.focus(); var bi=document.getElementById('locBusca'); if(bi) bi.onkeydown=function(e){ if(e.key==='Enter'){ e.preventDefault(); geocodeGo(); } }; },60);
}
function geocodeGo(){
  var q=((document.getElementById('locBusca')||{}).value||'').trim();
  var res=document.getElementById('locRes');
  /* "Buscar" vazio não fazia nada; sem internet esperava o erro da rede. Uso 6. */
  if(!q){ if(res) res.innerHTML='<div style="color:var(--gp-text-3,#8aa88a);font-size:12px;padding:6px">Digite um endereço ou cidade para buscar.</div>'; var _lb=document.getElementById('locBusca'); if(_lb&&_lb.focus) _lb.focus(); return; }
  if(navigator.onLine===false){ if(res) res.innerHTML='<div style="color:var(--ag-err,#c88);font-size:12px;padding:6px">Sem internet: a busca de endereço precisa de conexão. Use o que está visível no mapa agora.</div>'; return; }
  if(res) res.innerHTML='<div style="color:var(--gp-text-3,#8aa88a);font-size:12px;padding:6px">Buscando…</div>';
  fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=pt-BR&q='+encodeURIComponent(q))
    .then(function(r){return r.json();}).then(function(arr){
      if(!arr||!arr.length){ if(res) res.innerHTML='<div style="color:var(--ag-err,#c88);font-size:12px;padding:6px">Nada encontrado.</div>'; return; }
      if(res){ res.innerHTML=arr.map(function(o,i){ return '<div class="loc-ri" data-i="'+i+'">'+esc(o.display_name)+'</div>'; }).join('');
        res.querySelectorAll('.loc-ri').forEach(function(el){ el.onclick=function(){ var o=arr[+el.getAttribute('data-i')];
          _locPick={centro:[parseFloat(o.lat),parseFloat(o.lon)], zoom:16};
          if(_map) _map.setView(_locPick.centro,_locPick.zoom);
          res.querySelectorAll('.loc-ri').forEach(function(x){x.style.borderColor='#1e2e1e';}); el.style.borderColor='#3a7a3a';
          var nm=document.getElementById('locNome'); if(nm&&!nm.value) nm.value=(o.name||o.display_name.split(',')[0]);
        }; });
      }
    }).catch(function(){ if(res) res.innerHTML='<div style="color:var(--ag-err,#c88);font-size:12px;padding:6px">Erro na busca (sem internet?).</div>'; });
}
function criarLocal(){
  ensureLocais();
  var nome=((document.getElementById('locNome')||{}).value||'').trim();
  if(!nome){ alert('Dê um nome ao local.'); return; }
  var centro, zoom;
  if(_locPick){ centro=_locPick.centro; zoom=_locPick.zoom; }
  else if(_map){ var c=_map.getCenter(); centro=[c.lat,c.lng]; zoom=_map.getZoom(); }
  else { centro=ESTACAO_CENTER.slice(); zoom=ESTACAO_ZOOM; }
  var id=novoLocalId();
  LOCAIS[id]={nome:nome, centro:centro, zoom:zoom}; _touchLocal(id); saveLocais(); _locPick=null;
  var m=document.getElementById('locModal'); if(m) m.style.display='none';
  setLocalAtivo(id);
  /* Painel do app no lugar do alert(), e o caminho com os nomes de hoje: o
     botão "Ferramentas do mapa (camadas)" virou "Mapa" na barra de baixo. Uso 6. */
  setTimeout(function(){ _avisoApp('Local "'+nome+'" criado','Agora desenhe as quadras deste local: toque em Mapa (barra de baixo) → Editar quadras → ＋ Nova quadra.\n\nElas já ficam georreferenciadas e o NDVI funciona dentro delas.'); },180);
}

function renomearLocal(id){
  ensureLocais(); if(!LOCAIS[id]) return;
  _locCss();
  var m=document.getElementById('locModal');
  if(!m){ m=document.createElement('div'); m.id='locModal'; m.className='loc-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  m.innerHTML='<div class="loc-box"><h3>Renomear local</h3>'+
    '<label>Novo nome</label><input id="locRenInp" autocomplete="off" value="'+esc(LOCAIS[id].nome||'')+'">'+
    '<div class="row" style="margin-top:10px"><button class="loc-btn loc-ok" onclick="salvarRenomearLocal(\''+id+'\')">Salvar</button><button class="loc-btn loc-cancel" onclick="document.getElementById(\'locModal\').style.display=\'none\'">Cancelar</button></div></div>';
  m.style.display='flex';
  setTimeout(function(){ var i=document.getElementById('locRenInp'); if(i){ i.focus(); try{i.select();}catch(e){} i.onkeydown=function(e){ if(e.key==='Enter'){ e.preventDefault(); salvarRenomearLocal(id); } }; } },60);
}
function salvarRenomearLocal(id){
  ensureLocais(); if(!LOCAIS[id]) return;
  var nv=((document.getElementById('locRenInp')||{}).value||'').trim();
  if(!nv){ alert('Dê um nome ao local.'); return; }
  LOCAIS[id].nome=nv; _touchLocal(id); saveLocais();
  var m=document.getElementById('locModal'); if(m) m.style.display='none';
  if(typeof buildLocalChip==='function') buildLocalChip();
  try{ render(); }catch(e){}
  if(document.getElementById('locManage')) gerenciarLocais();
}
/* ---- Menu de ferramentas (☰): Editar quadras / Backup / Importar ---- */
function _menuCss(){ if(document.getElementById('menuCss'))return; var s=document.createElement('style'); s.id='menuCss';
  s.textContent='.main-menu{position:fixed;bottom:60px;right:14px;z-index:1500;background:#0e120e;border:1px solid #2a3a2a;border-radius:11px;box-shadow:0 10px 30px rgba(0,0,0,.6);overflow:hidden;display:flex;flex-direction:column;min-width:200px}.main-menu button{background:none;border:none;color:#cfe0cf;text-align:left;padding:12px 15px;font:600 13px system-ui,sans-serif;cursor:pointer;white-space:nowrap}.main-menu button:hover{background:#16241a}.main-menu .mm-sep{height:1px;background:#1e2e1e;margin:0}.main-menu .mm-user{padding:8px 15px 2px;font:600 11px system-ui,sans-serif;color:#6d7f73;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:230px}';
  document.head.appendChild(s);
}
function closeMainMenu(){ var m=document.getElementById('mainMenu'); if(m) m.remove(); document.removeEventListener('click', _mainMenuOutside, true); }
function _mainMenuOutside(e){ var m=document.getElementById('mainMenu'), b=document.getElementById('menuBtn'); if(m && !m.contains(e.target) && b && !b.contains(e.target)) closeMainMenu(); }
/* ---- Instalação do app (PWA) ---- */
var _deferredPrompt=null;
window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); _deferredPrompt=e; });
window.addEventListener('appinstalled', function(){ _deferredPrompt=null; });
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
  'Antes, deixe a nuvem em dia. O app instalado guarda os dados separado do Safari: abra pelo ícone novo e entre de novo. Fotos guardadas só neste aparelho ficam no Safari.';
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

var editMode=false, editId=null, drawMode=false, drawPts=[], _editLayer=null, _editPoly=null;

function toggleQuadraEdit(){
  if(!_map) initMap();
  if(!ensureQGEO()){ alert('N\u00e3o foi poss\u00edvel carregar as quadras deste aparelho.'); return; }
  editMode=!editMode; editId=null; endDraw();
  window._qEditing=editMode; /* trava o eco do realtime enquanto edita (não atropela) */
  if(editMode){
    if(typeof scoutingModeActive!=='undefined'&&scoutingModeActive) toggleScoutingMode(false);
    if(!_editLayer) _editLayer=LF.layerGroup().addTo(_map); buildEditPanel();
    /* quem chega pela gaveta das ferramentas: relê já, sem esperar a animação */
    try{ _agFolhaMarcar(); }catch(e){}
  }
  else {
    try{ _geoRegistrarTrilha(); }catch(e){}
    editExitCleanup();
    /* Ao sair da edição, as alterações locais são a verdade: descarta o estado
       represado (eco antigo) e empurra o estado atual na hora — senão os últimos
       ajustes de polígono eram revertidos pelo eco do realtime. */
    _cloudPending=null;
    if(typeof cloudSyncNow==='function') cloudSyncNow();
  }
  render();
}
function editExitCleanup(){ if(_editLayer) _editLayer.clearLayers(); _editPoly=null; var p=document.getElementById('edPanel'); if(p)p.style.display='none'; }
function selectQuadra(id){ if(!editMode||drawMode) return; editId=id; render(); buildEditPanel(); }

/* ===== Desfazer e trilha da geometria =====
   Um arrasto acidental de vértice salvava na hora, sem volta. Cada mudança
   guarda o polígono anterior (desfazer, por quadra, nesta sessão de edição).
   E a quadra que tem estudo em andamento ganha, ao concluir a edição, um
   registro na trilha do estudo: a área mudou é fato que o estudo precisa ter. */
var _geoUndo={}, _geoOriginal={};
function _geoGuardar(id){
  if(!id||!QGEO[id]) return;
  var c=JSON.parse(JSON.stringify(QGEO[id]));
  /* Cópia própria: o mesmo objeto na pilha voltava para QGEO no Desfazer, o
     próximo arrasto o alterava no lugar e o "original" mudava junto — a
     trilha concluía que nada tinha mudado. */
  if(!_geoOriginal[id]) _geoOriginal[id]=JSON.parse(JSON.stringify(c));
  (_geoUndo[id]=_geoUndo[id]||[]).push(c);
  if(_geoUndo[id].length>50) _geoUndo[id].shift();
}
function geoDesfazer(){
  var id=editId, pilha=id&&_geoUndo[id]; if(!pilha||!pilha.length) return;
  QGEO[id]=pilha.pop(); _touchQGEO(id); saveQGEO(); render(); buildEditPanel();
  _stxToast('Desfeito'+(pilha.length?' · ainda dá para desfazer '+pilha.length:''));
}
function _geoRegistrarTrilha(){
  Object.keys(_geoOriginal).forEach(function(id){
    var antes=_geoOriginal[id], depois=QGEO[id];
    if(!depois||JSON.stringify(antes)===JSON.stringify(depois)) return;
    var aAntes=null, aDepois=null;
    try{ var bak=QGEO[id]; QGEO[id]=antes; aAntes=quadraAreaHa(id); QGEO[id]=bak; aDepois=quadraAreaHa(id); }catch(e){}
    var f=function(x){ return x==null?'?':String(Math.round(x*100)/100).replace('.',','); };
    var mudou=false;
    ((data[id]||{}).estudos||[]).forEach(function(st){
      if(!st||estudoFinalizado(st)) return;
      logStudyAuditInObject(st,'Geometria da quadra alterada','Área: '+f(aAntes)+' ha → '+f(aDepois)+' ha · vértices: '+antes.length+' → '+depois.length,{quadra:quadraNome(id)});
      mudou=true;
    });
    if(mudou) save();
  });
  _geoUndo={}; _geoOriginal={};
}
function drawVertexHandles(){
  if(!_editLayer) return;
  _editLayer.clearLayers();
  if(drawMode){ drawDrawingPreview(); return; }
  if(!editId || !QGEO[editId]) return;
  var pts=QGEO[editId];
  pts.forEach(function(ll,i){
    var m=LF.marker(ll,{draggable:true, zIndexOffset:1200,
      icon:LF.divIcon({className:'v-handle',html:'<div></div>',iconSize:[16,16],iconAnchor:[8,8]})}).addTo(_editLayer);
    m.on('dragstart',function(){ _geoGuardar(editId); });
    m.on('drag',function(){ var p=m.getLatLng(); QGEO[editId][i]=[p.lat,p.lng]; if(_editPoly) _editPoly.setLatLngs(QGEO[editId]); });
    m.on('dragend',function(){ _touchQGEO(editId); saveQGEO(); drawVertexHandles(); try{ buildEditPanel(); }catch(e){} });
    /* duplo-clique no computador; toque longo no celular (duplo toque é zoom) */
    var _remover=function(ev){ if(ev) LF.DomEvent.stop(ev); if(QGEO[editId].length>3){ _geoGuardar(editId); QGEO[editId].splice(i,1); _touchQGEO(editId); saveQGEO(); render(); buildEditPanel(); } };
    m.on('dblclick',_remover); m.on('contextmenu',_remover);
  });
  for(var i=0;i<pts.length;i++){
    var a=pts[i], b=pts[(i+1)%pts.length], mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    (function(insertAt,midll){
      LF.marker(midll,{zIndexOffset:1100, icon:LF.divIcon({className:'v-mid',html:'<div>+</div>',iconSize:[13,13],iconAnchor:[6,6]})})
        .addTo(_editLayer).on('click',function(){ _geoGuardar(editId); QGEO[editId].splice(insertAt+1,0,midll); _touchQGEO(editId); saveQGEO(); render(); buildEditPanel(); });
    })(i, mid);
  }
}

/* "＋ Nova quadra" agora passa por aqui: campo segue desenhando no mapa (fluxo
   de sempre, intocado); laboratório não desenha nada — só pede o nome. */
function novaQuadraTipo(){
  if(!editMode) return;
  var ov=document.getElementById('qtipoOvl');
  if(!ov){
    _calcCss(); /* reusa o CSS .calc-* do app, sem folha nova */
    ov=document.createElement('div'); ov.id='qtipoOvl'; ov.className='calc-ovl';
    ov.onclick=function(e){ if(e.target===ov) fecharNovaQuadraTipo(); };
    document.body.appendChild(ov);
  }
  ov.innerHTML='<div class="calc-box" style="max-width:380px">'+
    '<div class="calc-top"><div class="calc-title">Nova quadra</div><button class="calc-x" onclick="fecharNovaQuadraTipo()" aria-label="Fechar">×</button></div>'+
    '<div class="calc-sub">O que você vai registrar aqui?</div>'+
    '<div class="qtipo-opts">'+
      '<button class="qtipo-op" onclick="fecharNovaQuadraTipo();startDrawQuadra()">'+
        '<div class="qtipo-ico">'+ic('map',22)+'</div><div><div class="qtipo-t">Campo</div>'+
        '<div class="qtipo-d">Desenha o polígono no mapa. Área, NDVI e fenologia funcionam.</div></div></button>'+
      '<button class="qtipo-op" onclick="fecharNovaQuadraTipo();criarQuadraLab(\'\')">'+
        '<div class="qtipo-ico">'+ic('ciliado',22)+'</div><div><div class="qtipo-t">Laboratório</div>'+
        '<div class="qtipo-d">Sem desenho. Bioensaios de bancada: mortalidade, fungo in vitro e in vivo, folha destacada.</div></div></button>'+
    '</div></div>';
  ov.style.display='flex';
}
function fecharNovaQuadraTipo(){ var o=document.getElementById('qtipoOvl'); if(o) o.style.display='none'; }

/* Quadra de laboratório: sem polígono. Fica no mapa como um marcador (o lab é
   um prédio, tem lugar), então continua alcançável pelo mesmo toque de sempre. */
/* Criação em três passos: tipo -> nome -> ONDE FICA.
   O centro do mapa era um palpite ruim: o marcador nascia em qualquer lugar que
   a tela estivesse mostrando, e o usuário não via. Agora ou vem do GPS (você
   está dentro do laboratório) ou você toca no mapa. */
var _labPend=null, _labPick=false;
function criarQuadraLab(labTipo){
  if(!editMode) return;
  labTipo='';
  var nome=prompt('Nome do laboratório:', 'Laboratório');
  if(nome===null) return; nome=String(nome).trim(); if(!nome) return;
  ensureLocais(); ensureQGEO();
  var dup=quadrasDoLocal(localAtivo).some(function(q){ return quadraNome(q).toLowerCase()===nome.toLowerCase(); });
  if(dup){ alert('Já existe uma quadra chamada "'+nome+'" neste local.'); return; }
  _labPend={nome:nome, labTipo:labTipo};
  labOndeFica();
}
function labOndeFica(){
  if(!_labPend) return;
  _calcCss();
  var ov=document.getElementById('qtipoOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='qtipoOvl'; ov.className='calc-ovl';
    ov.onclick=function(e){ if(e.target===ov) fecharNovaQuadraTipo(); }; document.body.appendChild(ov); }
  ov.innerHTML='<div class="calc-box" style="max-width:380px">'+
    '<div class="calc-top"><div class="calc-title">Onde fica o laboratório?</div><button class="calc-x" onclick="labCancelar()" aria-label="Fechar">×</button></div>'+
    '<div class="calc-sub">'+esc(_labPend.nome)+'</div>'+
    '<div class="qtipo-opts">'+
      '<button class="qtipo-op" onclick="labPontoGps()">'+
        '<div class="qtipo-ico">'+ic('pin',22)+'</div><div><div class="qtipo-t">Usar meu GPS</div>'+
        '<div class="qtipo-d">Se você está no laboratório agora. Pega a posição mais precisa em alguns segundos.</div></div></button>'+
      '<button class="qtipo-op" onclick="labPontoMapa()">'+
        '<div class="qtipo-ico">'+ic('map',22)+'</div><div><div class="qtipo-t">Tocar no mapa</div>'+
        '<div class="qtipo-d">Fecha esta janela e você toca no prédio do laboratório.</div></div></button>'+
    '</div></div>';
  ov.style.display='flex';
}
function labCancelar(){ _labPend=null; _labPick=false; fecharNovaQuadraTipo(); labFimPick(); }
function labPontoGps(){
  if(!_labPend) return;
  var ov=document.getElementById('qtipoOvl');
  var box=ov&&ov.querySelector('.calc-box');
  if(box) box.innerHTML='<div class="calc-top"><div class="calc-title">Procurando o GPS…</div></div>'+
    '<div class="calc-sub" id="labGpsMsg">Segure o aparelho parado. Isso leva alguns segundos.</div>'+
    '<div class="calc-actions"><button class="calc-close" onclick="labCancelar()">Cancelar</button></div>';
  gpsBest({target:12, maxWait:9000, maxAcc:120}, function(b){
    var m=document.getElementById('labGpsMsg');
    if(m) m.textContent='Precisão de ±'+Math.round(b.acc)+' m — afinando…';
  }, function(b,err){
    if(!b){
      alert('GPS indisponível.'+(err?'\n('+err+')':'')+'\n\nToque no mapa para marcar o laboratório.');
      labPontoMapa(); return;
    }
    labFinalizar([b.lat,b.lng], 'GPS ±'+Math.round(b.acc)+' m');
  });
}
function labPontoMapa(){
  if(!_labPend) return;
  fecharNovaQuadraTipo();
  _labPick=true; drawMode=false;
  if(_map){ _map.on('click', labCliqueMapa); _map.getContainer().style.cursor='crosshair'; }
  buildEditPanel();
}
function labCliqueMapa(e){ if(!_labPick) return; labFinalizar([e.latlng.lat, e.latlng.lng], 'marcado no mapa'); }
function labFimPick(){
  _labPick=false;
  if(_map){ _map.off('click', labCliqueMapa); _map.getContainer().style.cursor=''; }
}
function labFinalizar(ponto, origem){
  var p=_labPend; if(!p) return;
  _labPend=null; labFimPick(); fecharNovaQuadraTipo();
  var id=novoQuadraId(p.nome);
  QLOCAL[id]=localAtivo; _touchQLocal(id);
  QNOME[id]=p.nome; _touchQNome(id);
  data[id]={cultura:'',cultivar:'',plantio:'',area:null,estudos:[],
            tipo:'lab', ponto:ponto};
  _touchQGEO(id); /* carimbo: quadra nova vence aparelho zerado no merge */
  saveQGEO(); saveQLocal(); saveQNome(); save();
  endDraw(); editId=id; render(); buildEditPanel();
  /* leva o mapa até ele: nasceu longe da tela, ninguém vê */
  try{ if(_map) _map.setView(ponto, Math.max(_map.getZoom()||16, 17)); }catch(e){}
  /* NÃO abre openE aqui: aquilo é o formulário de cultura/cultivar/plantio, que
     não existe em laboratório — ele cobria o mapa e escondia o marcador novo. */
  /* Texto de alert() é texto puro: aqui não cabe o SVG do ícone, e descrever
     o desenho ("como o tubo de ensaio") era justamente o que amarrava a frase ao emoji. */
  alert('Laboratório "'+p.nome+'" criado ('+origem+').\n\nO mapa foi centralizado no marcador dele. Em modo de edição dá para arrastar o marcador.');
}

function startDrawQuadra(){
  if(!editMode) return;
  drawMode=true; drawPts=[]; editId=null;
  if(_map){ _map.on('click', onDrawClick); _map.getContainer().style.cursor='crosshair'; }
  buildEditPanel(); render();
}
function onDrawClick(e){ if(!drawMode) return; drawPts.push([e.latlng.lat, e.latlng.lng]); drawDrawingPreview(); buildEditPanel(); }
function drawDrawingPreview(){
  if(!_editLayer) return;
  _editLayer.clearLayers();
  if(drawPts.length>=2) LF.polyline(drawPts,{color:'#ffce00',weight:2,dashArray:'4,4',interactive:false}).addTo(_editLayer);
  drawPts.forEach(function(ll){ LF.marker(ll,{interactive:false,icon:LF.divIcon({className:'v-handle',html:'<div></div>',iconSize:[14,14],iconAnchor:[7,7]})}).addTo(_editLayer); });
}
function finishDrawQuadra(){
  if(drawPts.length<3){ alert('Toque em pelo menos 3 pontos no mapa para formar a quadra.'); return; }
  var nome=prompt('Nome da nova quadra (ex.: A1):'); if(nome===null) return; nome=String(nome).trim(); if(!nome) return;
  ensureLocais();
  /* o nome deve ser \u00fanico DENTRO do local ativo \u2014 pode repetir em outro local */
  var dup=quadrasDoLocal(localAtivo).some(function(q){ return quadraNome(q).toLowerCase()===nome.toLowerCase(); });
  if(dup){ alert('J\u00e1 existe uma quadra chamada "'+nome+'" neste local.'); return; }
  var id=novoQuadraId(nome); /* id interno \u00fanico (mesmo se o nome repete em outro local) */
  QGEO[id]=drawPts.slice();
  QLOCAL[id]=localAtivo; _touchQLocal(id);
  QNOME[id]=nome; _touchQNome(id);
  if(!data[id]) data[id]={cultura:'',cultivar:'',plantio:'',area:null,estudos:[]};
  _touchQGEO(id); /* quadra nova: carimba agora -> vence aparelho zerado */
  saveQGEO(); saveQLocal(); saveQNome(); save();
  endDraw(); editId=id; render(); buildEditPanel();
  /* Quadra nova já nasce com o solo consultado: é o momento em que o polígono
     acabou de existir e ninguém precisa lembrar de pedir. Falha de rede aqui não
     atrapalha nada — a ficha mostra o estado e oferece o botão. */
  try{ if(typeof consultarSolo==='function') consultarSolo(id); }catch(e){}
  if(typeof openE==='function') openE(id);
}
var _drawGpsBusy=false, _drawGpsMsg='';
function drawDesfazerPonto(){ if(!drawMode||!drawPts.length) return; drawPts.pop(); _drawGpsMsg=''; drawDrawingPreview(); buildEditPanel(); }
function drawCantoGps(){
  if(!drawMode||_drawGpsBusy) return;
  _drawGpsBusy=true; _drawGpsMsg=''; buildEditPanel();
  gpsBest({target:5, maxWait:9000}, null, function(b,err){
    _drawGpsBusy=false;
    if(!drawMode) return;
    if(!b){ _drawGpsMsg='<span style="color:var(--ag-err,#d84b43)">'+esc(err||'Sem posição do GPS.')+'</span>'; buildEditPanel(); return; }
    var ll=[b.lat,b.lng], acc=Math.round(b.acc), ult=drawPts[drawPts.length-1];
    if(ult && measureDistance(ult,ll)<Math.max(2,acc)){
      _drawGpsMsg='Você está a '+Math.round(measureDistance(ult,ll))+' m do último canto (precisão ±'+acc+' m): ande até o próximo canto.';
      buildEditPanel(); return;
    }
    drawPts.push(ll); drawDrawingPreview();
    try{ if(drawPts.length===1) _map.setView(ll, Math.max(_map.getZoom()||17,18)); }catch(e){}
    _drawGpsMsg='Canto '+drawPts.length+' marcado · precisão ±'+acc+' m'+(acc>10?' <b style="color:var(--ag-warn,#c98a10)">— sinal fraco: espere o GPS firmar e marque de novo se puder</b>':'')+'.';
    buildEditPanel();
  });
}
function endDraw(){ _drawGpsMsg=''; _drawGpsBusy=false; drawMode=false; drawPts=[]; if(_map){ _map.off('click', onDrawClick); _map.getContainer().style.cursor=''; } }
function cancelDrawQuadra(){ endDraw(); if(_editLayer)_editLayer.clearLayers(); render(); buildEditPanel(); }
function deleteQuadra(){
  if(!editId) return;
  var id=editId, nome=quadraNome(id);
  if(_quadraTemEstudo(id) && !_papelPermite('excluir')) return;
  requireDeletePassword('Excluir a quadra "'+nome+'" e todos os dados dela.', function(){
    safetyBackup('antes de excluir quadra '+nome);
    delete QGEO[id]; if(data[id]) delete data[id];
    ensureLocais(); delete QLOCAL[id]; if(QNOME) delete QNOME[id];
    _delQuadras[id]=_agoraTS(); saveDelTombs(); /* tombstone */
    _cloudAllowShrink=true; /* exclusão intencional (merge preserva o que outro aparelho adicionou) */
    saveQLocal(); saveQNome();
    saveQGEO(); save(); editId=null; render(); buildEditPanel(); updateAgendaBadge();
  });
}
function trocarTipoQuadra(tipo){
  if(!editId) return;
  if(setQuadraTipo(editId,tipo)){ render(); buildEditPanel(); }
}
function buildEditPanel(){
  /* Notas no mapa abertas por cima escondiam o painel de edição (Uso 6):
     um painel flutuante de cada vez. */
  try{ if(document.getElementById('notasMapaPanel') && window.AgNotasLocal) AgNotasLocal.fechar(); }catch(e){}
  var p=document.getElementById('edPanel');
  if(!p){ p=document.createElement('div'); p.id='edPanel'; p.className='gr-panel'; document.body.appendChild(p); }
  var html='<div class="gr-title">Editar quadras</div>';
  if(_labPick){
    html+='<div class="gr-hint">Toque no <b>mapa</b>, em cima do pr&eacute;dio do laborat&oacute;rio'+
      (_labPend?' <b>'+esc(_labPend.nome)+'</b>':'')+'. D&aacute; para arrastar o marcador depois.</div>'+
      '<div class="gr-btns"><button class="gr-cancel" onclick="labCancelar()">Cancelar</button></div>';
    p.innerHTML=html; p.style.display='block'; return;
  }
  if(drawMode){
    /* No campo sem internet o mapa fica sem imagem: tocar "no canto" vira
       chute. Parado em cada canto, o GPS marca o ponto (uso em campo, 12/2026). */
    html+='<div class="gr-hint">Toque no mapa nos <b>cantos</b> da nova quadra (m&iacute;nimo 3) <b>ou</b> v&aacute; at&eacute; cada canto e toque em <b>Marcar canto pelo GPS</b>.</div>'+
      (_drawGpsMsg?'<div class="gr-hint" id="drawGpsMsg" style="margin-top:-2px">'+_drawGpsMsg+'</div>':'')+
      '<div class="gr-btns"><button class="gr-cancel" onclick="drawCantoGps()"'+(_drawGpsBusy?' disabled':'')+'>'+(_drawGpsBusy?'Lendo GPS…':'Marcar canto pelo GPS')+'</button>'+
      (drawPts.length?'<button class="gr-cancel" onclick="drawDesfazerPonto()">&#8630; Desfazer ponto</button>':'')+'</div>'+
      '<div class="gr-btns"><button class="gr-ok" onclick="finishDrawQuadra()">Concluir ('+drawPts.length+' pts)</button><button class="gr-cancel" onclick="cancelDrawQuadra()">Cancelar</button></div>';
  } else if(editId){
    var _lab=isQuadraLab(editId);
    html+='<div class="gr-hint">Editando <b>'+esc(quadraNome(editId))+'</b>. '+
      (_lab?'Quadra de <b>laborat&oacute;rio</b>: sem pol&iacute;gono. Arraste o <b>marcador</b> para posicion&aacute;-lo. (Salva sozinho.)'
           :'Arraste os <b>pontos amarelos</b>; toque no <b>+</b> para inserir; <b>toque longo</b> (ou duplo-clique) remove. Toque em outra quadra para troc&aacute;-la. (Salva sozinho; com estudo em andamento, a mudan&ccedil;a entra na trilha do estudo.)')+'</div>'+
      '<div class="gr-tipo"><span class="gr-tipo-lbl">Tipo</span>'+
        '<button class="gr-tipo-op'+(_lab?'':' on')+'" onclick="trocarTipoQuadra(\'campo\')">'+ic('map',13)+' Campo</button>'+
        '<button class="gr-tipo-op'+(_lab?' on':'')+'" onclick="trocarTipoQuadra(\'lab\')">'+ic('ciliado',13)+' Laborat&oacute;rio</button></div>'+
      '<div class="gr-btns"><button class="gr-ok" onclick="novaQuadraTipo()">&#43; Nova</button>'+((_geoUndo[editId]||[]).length?'<button class="gr-cancel" onclick="geoDesfazer()">&#8630; Desfazer ('+_geoUndo[editId].length+')</button>':'')+'<button class="gr-reset" onclick="deleteQuadra()">Excluir</button><button class="gr-cancel" onclick="toggleQuadraEdit()">Concluir</button></div>';
  } else {
    html+='<div class="gr-hint">Toque numa <b>quadra</b> para ajustar os v&eacute;rtices ou trocar o tipo, ou crie uma <b>nova</b>. Tudo salva automaticamente.</div>'+
      '<div class="gr-btns"><button class="gr-ok" onclick="novaQuadraTipo()">&#43; Nova quadra</button><button class="gr-cancel" onclick="toggleQuadraEdit()">Concluir</button></div>';
  }
  p.innerHTML=html; p.style.display='block';
}

/* Nuvem e mescla (cloudState, cloudBadge, cloudApply, cloudMerge, lápides e a
   mescla por entidade) moram em modulos/sync-mescla.js, carregado antes deste arquivo.
   O transporte para o Firestore está no firebase-sync.js. */

/* FOLHA ABERTA. O selo de sincronização fica no rodapé (fixo, z 1250) e, com uma
   folha aberta (quadra, aplicação, cadastro do estudo…), cobria justo a linha de
   botões dela: SALVAR/CANCELAR da quadra, Iniciar/Terminar da aplicação. E o
   painel de edição da geometria (#edPanel, z 1200) ficava por cima do formulário
   da quadra. Em vez de listar as ~20 folhas do app (cada uma abre de um jeito:
   classe "open", style.display, criada na hora), olha-se o efeito: um filho
   direto do <body>, fixo, z ≥ 900, cobrindo a tela. Com ela, o <body> ganha a
   classe ag-folha-aberta (o agracta-visual.css esconde o #edPanel enquanto ela
   cobre o mapa). Se a folha é das que sobem do rodapé e deixam o fundo
   escurecido à vista no topo, ganha também ag-folha-topo-livre, e o selo sobe
   para lá. Página cheia (detalhe do estudo, com "‹ voltar" no topo) não: lá o
   selo fica no rodapé, onde a página rola por baixo dele. */
function _agFolhaAberta(){
  var b=document.body; if(!b) return null;
  var W=window.innerWidth||0, H=window.innerHeight||0, kids=b.children;
  for(var i=0;i<kids.length;i++){
    var e=kids[i]; if(e.id==='cloudBadge'||e.id==='edPanel') continue;
    var cs=window.getComputedStyle?getComputedStyle(e):null; if(!cs) continue;
    if(cs.position!=='fixed'||cs.display==='none'||cs.visibility==='hidden') continue;
    if((parseInt(cs.zIndex,10)||0)<900) continue;
    var r=e.getBoundingClientRect();
    if(r.width>=W*0.9 && r.height>=H*0.9) return e;
  }
  return null;
}
/* O topo está livre quando, na faixa onde o selo ficaria, o que se toca é o
   próprio fundo da folha (o escurecido), e não o conteúdo dela. */
function _agTopoLivre(folha){
  if(!folha||!document.elementsFromPoint) return false;
  var W=window.innerWidth||0, ys=[14,40], xs=[W*0.2,W*0.5,W*0.8];
  for(var i=0;i<ys.length;i++) for(var j=0;j<xs.length;j++){
    var pilha=document.elementsFromPoint(xs[j],ys[i]), alvo=null;
    for(var k=0;k<pilha.length;k++){ if(pilha[k].id!=='cloudBadge'){ alvo=pilha[k]; break; } }
    if(alvo!==folha) return false;
  }
  return true;
}
function _agFolhaMarcar(){
  _agFolhaMarcar._agendado=false;
  try{
    var b=document.body; if(!b) return;
    var f=_agFolhaAberta();
    b.classList.toggle('ag-folha-aberta',!!f);
    b.classList.toggle('ag-folha-topo-livre',!!f&&_agTopoLivre(f));
  }catch(e){}
}
(function(){
  if(typeof MutationObserver==='undefined'||typeof document==='undefined'||!document.addEventListener) return;
  /* A gaveta e as folhas que deslizam mudam de tamanho/posição por TRANSIÇÃO,
     sem mutação no fim: a última leitura era feita no meio da animação (folha
     ainda cobrindo a tela) e a classe ficava presa — "Editar quadras" abria o
     #edPanel escondido. Relê no fim da transição e, por garantia, logo depois. */
  var _tardio=null;
  function agenda(){
    clearTimeout(_tardio); _tardio=setTimeout(_agFolhaMarcar,450);
    if(_agFolhaMarcar._agendado) return; _agFolhaMarcar._agendado=true;
    (window.requestAnimationFrame||function(f){ return setTimeout(f,16); })(_agFolhaMarcar); }
  document.addEventListener('transitionend',function(ev){ var t=ev.target; if(t&&(t===document.body||t.parentNode===document.body)) agenda(); },true);
  document.addEventListener('animationend',function(ev){ var t=ev.target; if(t&&(t===document.body||t.parentNode===document.body)) agenda(); },true);
  function liga(){
    if(!document.body) return;
    /* Só mudanças nos filhos diretos do <body> interessam: o mapa mexe em style o
       tempo todo, lá dentro, e não deve custar nada aqui. */
    new MutationObserver(function(rs){
      for(var i=0;i<rs.length;i++){ var t=rs[i].target; if(t===document.body||t.parentNode===document.body){ agenda(); return; } }
    }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style']});
    window.addEventListener('resize',agenda); agenda();
  }
  if(document.body) liga(); else document.addEventListener('DOMContentLoaded',liga);
})();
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
function hideAuthGate(){ var g=document.getElementById('authGate'); if(g) g.classList.remove('on'); }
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
  return '<div class="sd-danger-zone"><button class="btn-danger" onclick="confirmDeleteStudy(\''+qid+'\',\''+sid+'\')">Excluir estudo</button></div>';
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
  deletePasswordCss(); _deletePwdCb=cb;
  var m=document.getElementById('deletePwdModal');
  if(!m){ m=document.createElement('div'); m.id='deletePwdModal'; m.className='delpwd-ovl'; m.onclick=function(e){ if(e.target===m) deletePasswordClose(); }; document.body.appendChild(m); }
  m.style.display='flex';
  m.innerHTML='<div class="delpwd-box">'+
    '<div class="delpwd-title">'+esc(opts.title||'Confirmar exclusão')+'</div>'+
    '<div class="delpwd-sub">'+esc(label||'Esta ação')+
      (opts.detalhes?('<details class="delpwd-det"><summary>'+esc(opts.detalhesTitulo||'Ver lista completa')+'</summary><div>'+esc(opts.detalhes)+'</div></details>'):'')+
    '</div>'+
    '<div class="delpwd-quem">Digite a senha de <span class="delpwd-user">'+esc(_authUser.email)+'</span>.</div>'+
    '<label class="delpwd-lab">Senha</label><input id="deletePwdInput" class="delpwd-inp" type="password" autocomplete="current-password" onkeydown="if(event.key===\'Enter\')deletePasswordConfirm()">'+
    '<div id="deletePwdErr" class="delpwd-err"></div>'+
    '<div class="delpwd-actions"><button id="deletePwdOk" class="delpwd-ok" onclick="deletePasswordConfirm()">'+esc(opts.ok||'Excluir')+'</button><button class="delpwd-cancel" onclick="deletePasswordClose()">Cancelar</button></div>'+
  '</div>';
  setTimeout(function(){ var i=document.getElementById('deletePwdInput'); if(i)i.focus(); },60);
}
function deletePasswordBusy(on){ var b=document.getElementById('deletePwdOk'); if(b){ b.disabled=!!on; b.textContent=on?'Verificando...':(window._delPwdOkText||'Excluir'); } }
function deletePasswordClose(){ var m=document.getElementById('deletePwdModal'); if(m)m.style.display='none'; _deletePwdCb=null; }

/* Redesenha a tela logo depois de gravar, sem reler a nuvem (o save chama). O
   nome vem da leitura por linhas do Supabase, que saiu; a função ficou. */
function _rrRenderSoon(){ clearTimeout(window._rrRenderT); window._rrRenderT=setTimeout(function(){ try{ render(); if(typeof updateAgendaBadge==='function')updateAgendaBadge(); if(typeof updateTodayBadge==='function')updateTodayBadge(); }catch(e){} }, 120); }

/* Quadra de laboratório no mapa: marcador em vez de polígono. Sem geometria
   não há área nem NDVI, mas o toque é o mesmo (showD) e em modo de edição o
   marcador é arrastável para posicionar o prédio do laboratório. */
function renderQuadraLab(id){
  var ll=quadraPonto(id); if(!ll) return;
  var isEd=(editMode && id===editId);
  /* O NÚMERO AO LADO DO PINO É TRABALHO, NÃO HISTÓRICO. Ele somava TODOS os
     estudos da quadra, e o laboratório com seis ensaios encerrados continuava
     dizendo "6" no mapa depois de finalizados todos — o mesmo defeito que a
     quadra de campo já não tem (o badge dela lê estudosAtivos). Quem olha o
     mapa pergunta o que está rodando; o que acabou fica na ficha, atrás do
     botão de finalizados. Sem nada rodando o pino não mostra número nenhum. */
  var n=(typeof estudosAtivos==='function')?estudosAtivos(id).length:((data[id]&&data[id].estudos)||[]).length;
  /* PINO DO LABORATÓRIO: círculo verde com o ícone em branco e borda clara
     (escolha "A · Círculo colorido"). O contorno solto sumia sobre o satélite.
     Laboratório é um só: mesma cor e mesmo desenho para todos. */
  var _c=labTipoCor(quadraLabCorTipo(id));
  var m=LF.marker(ll,{
    draggable:!!editMode, zIndexOffset:900,
    icon:LF.divIcon({className:'lab-pin'+(isEd?' on':''),
      html:'<div class="lab-pin-b" style="background:'+_c+'">'+ic(labTipoIcone(quadraLabCorTipo(id)),18)+'</div>'+
           '<div class="lab-pin-t">'+esc(quadraNome(id))+(n?' <b style="background:'+_c+'">'+n+'</b>':'')+'</div>',
      iconSize:[0,0], iconAnchor:[17,17]})
  }).addTo(_qLayer);
  m.on('click',function(){
    if(scoutingModeActive) return;
    if(_measure&&_measure.mode==='draw') return;
    if(editMode) selectQuadra(id); else showD(id);
  });
  m.on('dragend',function(e){
    var p=e.target.getLatLng();
    if(!data[id]) return;
    data[id].ponto=[p.lat,p.lng]; _touchQGEO(id); saveQGEO(); save();
  });
}
/* RÓTULOS DOS LABORATÓRIOS SEM SE COBRIR. Dois laboratórios próximos punham o
   pino de um em cima do nome do outro ("Lab. Nema" sob o pino de
   "Laboratório de Bioensaios"). Depois de desenhar e a cada zoom: o nome fica
   à direita; se bate noutro pino ou nome, vai para a esquerda; se ali também
   bate, some neste zoom (o toque no pino continua abrindo o laboratório, e
   aproximando o nome volta). Quem tem mais estudos ativos escolhe primeiro. */
function _labRotulosDesempatar(){
  try{
    var pins=[].slice.call(document.querySelectorAll('.leaflet-marker-pane .lab-pin'));
    if(!pins.length) return;
    pins.forEach(function(p){ p.classList.remove('lab-pin-esq','lab-pin-oculto'); });
    var R=function(e){ var r=e.getBoundingClientRect(); return {l:r.left-2,t:r.top-2,r:r.right+2,b:r.bottom+2}; };
    var bate=function(a,b){ return a.l<b.r && b.l<a.r && a.t<b.b && b.t<a.b; };
    var bolas=pins.map(function(p){ var b=p.querySelector('.lab-pin-b'); return b?R(b):null; });
    var peso=function(p){ var n=p.querySelector('.lab-pin-t b'); return n?(parseInt(n.textContent,10)||0):0; };
    var ordem=pins.map(function(p,i){ return i; }).sort(function(i,j){ return peso(pins[j])-peso(pins[i]) || i-j; });
    var feitos=[];
    ordem.forEach(function(i){
      var p=pins[i], t=p.querySelector('.lab-pin-t'); if(!t) return;
      var livre=function(){ var r=R(t);
        for(var k=0;k<bolas.length;k++){ if(k!==i && bolas[k] && bate(r,bolas[k])) return false; }
        for(var k2=0;k2<feitos.length;k2++){ if(bate(r,feitos[k2])) return false; }
        return r; };
      var r=livre();
      if(!r){ p.classList.add('lab-pin-esq'); r=livre(); }
      if(!r){ p.classList.remove('lab-pin-esq'); p.classList.add('lab-pin-oculto'); return; }
      feitos.push(r);
    });
  }catch(e){}
}
/* ============ MÁSCARA DAS QUADRAS — a cor diz o estado do lançamento ============
   O mapa pintava a cor da CULTURA. Saber que a quadra é de soja, olhando o
   mapa, é informação que o rótulo já dá; o que o rótulo não dava é onde falta
   trabalho. A máscara passa a responder isso, com o mesmo vocabulário do
   croqui da avaliação: pendente, parcial, concluída.

   Quem classifica é o motor puro (vendor/mascara-core.js); aqui só se conta,
   lendo o MESMO lugar de onde a grade de avaliação lê (_avNota por parcela e
   variável). Sem o motor carregado, o mapa volta à cor da cultura — a máscara
   é leitura, e leitura que falta não pode apagar a quadra da tela. */
function _mascaraContagem(qid){
  var out={done:0,partial:0,empty:0};
  var estudos=((data[qid]||{}).estudos)||[];
  for(var i=0;i<estudos.length;i++){
    var st=(typeof normalizeStudy==='function')?normalizeStudy(estudos[i]):estudos[i];
    if(!st) continue;
    var avs=st.avaliacoes||[], rows=_avRowsForStudy(st,false);
    if(!avs.length||!rows.length) continue;
    /* ESTUDO FINALIZADO NÃO ENTRA NA CONTA — nem como pendente, nem como
       concluído. Ele já contou como 'done', e o efeito era uma quadra onde só
       há ensaio encerrado sair VERDE, como se estivesse toda avaliada e em dia.
       Verde é o fim de um trabalho, não a ausência dele: a quadra sem nada
       rodando tem de parecer o que é — fora de estudo, como as que nunca
       tiveram um. As lacunas que ficaram também não são trabalho pendente, e
       pintá-las de amarelo para sempre ensinaria a ignorar o amarelo. */
    if((typeof estudoFinalizado==='function')&&estudoFinalizado(st)) continue;
    for(var r=0;r<rows.length;r++){
      var previstos=0, lancados=0, iniciados=0;
      for(var a=0;a<avs.length;a++){
        var fonte=AvaliacaoCore.esquema(st,avs[a]);
        var progresso=AvaliacaoCore.parcela(fonte,rows[r],fonte.variaveis);
        previstos+=progresso.total; lancados+=progresso.filled; iniciados+=progresso.started;
      }
      if(!previstos) continue;
      var chave=lancados===previstos?'done':iniciados?'partial':'empty';
      if(chave) out[chave]++;
    }
  }
  return out;
}
/* Estilo da máscara de uma quadra. Devolve null quando o motor não carregou,
   e aí render() mantém o comportamento antigo. */
/* A cor da quadra mostra execução real, derivada dos dados sincronizados.
   Prazos e atrasos continuam na agenda e nos alertas; não mudam o progresso. */
var _mascaraPrazoCache=null;
function _mascaraPrazos(){
  if(_mascaraPrazoCache) return _mascaraPrazoCache;
  var m={};
  try{ allUpcomingEvents(4).forEach(function(e){ if(m[e.qid]==null||e.diff<m[e.qid]) m[e.qid]=e.diff; }); }catch(e){}
  return (_mascaraPrazoCache=m);
}
function _mascaraAndamento(qid){
  var estudos=((data[qid]||{}).estudos)||[], ativos=estudosAtivos(qid), c=_mascaraContagem(qid);
  var aplicado=0, previsto=0;
  ativos.forEach(function(st){
    previsto+=Math.max(1,parseInt(st.numAplicacoes)||1);
    aplicado+=Math.min(Math.max(1,parseInt(st.numAplicacoes)||1),(st.aplicacoes||[]).filter(function(ap){return ap&&ap.data;}).length);
  });
  return {temEstudo:ativos.length>0,
    temFinalizado:estudos.some(function(st){return estudoFinalizado(st);}),
    iniciado:aplicado>0||c.done>0||c.partial>0,
    coletaCompleta:ativos.length>0&&aplicado>=previsto&&c.done>0&&!c.partial&&!c.empty&&
      ativos.every(function(st){return AvaliacaoCore.estudo(st).complete;})};
}
function _mascaraEstilo(qid,selecionada){
  if(typeof MascaraCore!=='object'||!MascaraCore) return null;
  try{
    return MascaraCore.estilo(MascaraCore.estadoAndamento(_mascaraAndamento(qid),{selecionada:!!selecionada}));
  }
  catch(e){ return null; }
}

/* ============ QUANTO DA MÁSCARA APARECE — REGULAGEM DO APARELHO ============
   Relato de uso: "quero deslizar e deixar as máscaras mais ou menos
   transparentes, eu regulo onde eu quero no meu dispositivo".

   A máscara nasceu com preenchimento fixo (0,50 nos estados de trabalho, 0,16
   fora do estudo). É um bom padrão e continua sendo o padrão — mas quem está
   conferindo o satélite embaixo dela, no sol, num aparelho que não é o meu,
   precisa de menos tinta; e quem está de relance procurando o vermelho quer
   mais. Não há número certo para os dois, e escolher um é escolher contra o
   outro. Então a escolha passa a ser de quem olha.

   É UM FATOR, NÃO UMA OPACIDADE. O controle multiplica o preenchimento de
   cada estado em vez de trocá-lo por um valor só, e com isso preserva a
   diferença que a máscara desenha de propósito: "fora do estudo" é discreta
   (0,16) para não disputar atenção com quem tem trabalho pendente. Um valor
   absoluto achataria as duas coisas no mesmo tom e apagaria essa distinção.

   FICA NO APARELHO. A regulagem é de tela e de olho — brilho, tamanho, sol na
   lavoura — não do ensaio. Vai para o localStorage deste aparelho e não sobe
   para a nuvem: sincronizá-la seria mandar o ajuste do celular de um para o
   monitor do outro. */
var MASCARA_OPAC_KEY='agracta-mascara-opac-v1';
/* O CONTROLE VAI ATÉ O DOBRO, NÃO ATÉ O PADRÃO.
   Relato de uso: "quero aumentar a opacidade, pra mim o 100% aí tá no 70%".
   Na primeira versão o máximo era 1 — o padrão de fábrica — e o controle só
   sabia tirar tinta. Mas o padrão é um palpite meu sobre uma tela que não é a
   de quem está no campo: com sol batendo, num aparelho mais claro, o 0,50 que
   aqui parece forte chega lá lavado. Travar o máximo no palpite era dizer que
   o palpite é o teto, que é exatamente o contrário do motivo deste controle
   existir.
   Com 2, o padrão cai no MEIO do curso: para a esquerda tira tinta, para a
   direita põe, e o meio é de onde todo mundo parte. */
var MASCARA_OPAC_MAX=2;
var mascaraOpac=1;
try{
  var _mo=parseFloat(localStorage.getItem(MASCARA_OPAC_KEY));
  if(isFinite(_mo)&&_mo>=0&&_mo<=MASCARA_OPAC_MAX) mascaraOpac=_mo;
}catch(e){}
/* As quadras pintadas pela máscara, para o controle deslizar sem redesenhar o
   mapa inteiro a cada pixel: render() refaz polígono, rótulo, nota e croqui, e
   fazer isso a cada evento do controle engasga o dedo no aparelho. Aqui só se
   troca o preenchimento do que já está na tela. */
var _mascaraPolys=[];
/* O preenchimento que ESTE polígono deve ter agora. O realce do ponteiro soma
   a partir daqui, e o mouseout volta para cá: guardar o número calculado no
   fecho deixaria o realce devolvendo a opacidade de antes do ajuste. */
function _mascaraFill(poly){
  var base=(poly&&poly._mfBase!=null)?poly._mfBase:0.26;
  /* Teto em 1, o máximo que um preenchimento pode ter. Era 0,95, um resto de
     quando o controle só descia: uma reserva para o satélite nunca sumir de
     todo. Com o controle subindo a pedido de quem olha, essa reserva virava
     teimosia — quem pede tinta no talo está dizendo que ali quer ler estado,
     não imagem, e é uma escolha que se desfaz arrastando de volta. */
  return poly&&poly._mfMask?Math.max(0,Math.min(1,base*mascaraOpac)):base;
}
/* O PAINEL. Mora no mesmo lugar e na mesma folha do painel de índices (o
   .ndvi-panel), porque é o mesmo gesto — abrir pelo menu do mapa, deslizar,
   fechar — e inventar uma caixa nova para ele só acrescentaria um vocabulário
   a mais para a mesma coisa.

   A LEGENDA MOSTRA O AJUSTE ACONTECENDO. Sem ela, para ver o efeito era
   preciso fechar o painel e procurar uma quadra de cada estado na tela; com
   ela, as quatro cores da máscara estão ali do lado do controle, pintadas com
   a opacidade do momento, sobre o mesmo verde escuro do satélite. */
function toggleMascara(force){
  var p=document.getElementById('mascaraPanel');
  var aberto=p&&p.style.display==='block';
  var quer=(force!==undefined)?!!force:!aberto;
  if(!quer){ if(p) p.style.display='none'; return; }
  buildMascaraPanel();
}
function _mascaraPct(){ return mascaraPct(); }
function buildMascaraPanel(){
  var p=document.getElementById('mascaraPanel');
  if(!p){ p=document.createElement('div'); p.id='mascaraPanel'; p.className='ndvi-panel'; document.body.appendChild(p); }
  /* Os três painéis do menu do mapa dividem o mesmo canto da tela. Abrir um
     esconde os outros — esconder é só a vista: o NDVI que estava ligado
     continua ligado no mapa, e tocar no índice de novo traz o painel de volta. */
  var _np=document.getElementById('ndviPanel'); if(_np) _np.style.display='none';
  var _cp=document.getElementById('climaPanel'); if(_cp) _cp.style.display='none';
  p.innerHTML='<div class="gr-head"><div class="gr-title">'+ic('contrast',14)+' MÁSCARA DAS QUADRAS</div>'+
      '<button class="gr-x" onclick="toggleMascara(false)" aria-label="Fechar" title="Fechar">×</button></div>'+
    '<div class="masc-sub">Cor por cima do satélite, dentro das quadras.</div>'+
    '<label class="gr-ctl"><span>Opacidade</span>'+
      '<input type="range" id="mascOpacRange" min="0" max="100" step="5" value="'+mascaraPct()+'" '+
      'oninput="mascaraSetOpacPct(this.value)" aria-label="Opacidade da máscara das quadras">'+
      '<b id="mascOpacVal" class="masc-val">'+_mascaraPct()+'%</b></label>'+
    _mascaraLegendaHtml()+
    '<div class="masc-zero">Em 0% fica só o contorno da quadra — o toque para abrir a ficha continua funcionando. Em 100% a quadra fica sólida.</div>'+
    '<button class="ndvi-clear-btn" onclick="mascaraSetOpacPct(50);buildMascaraPanel()">'+ic('refresh',14)+' Voltar ao padrão (50%)</button>';
  p.style.display='block';
}
/* As cores saem do motor (MascaraCore.CORES), não de uma cópia à mão: uma
   segunda tabela aqui sairia do lugar assim que a primeira mudasse. */
function _mascaraLegendaHtml(){
  if(typeof MascaraCore!=='object'||!MascaraCore||!MascaraCore.CORES) return '';
  var ordem=MascaraCore.ORDEM_ANDAMENTO||['pendente','parcial','avaliada','fora'], C=MascaraCore.CORES, h='';
  for(var i=0;i<ordem.length;i++){
    var c=C[ordem[i]]; if(!c) continue;
    h+='<div class="masc-item"><i class="masc-sw" data-base="'+c.preenchimento+'" data-cor="'+c.cor+'" '+
       'style="background:'+_mascaraSwBg(c.cor,c.preenchimento)+'"></i>'+
       '<span>'+esc(c.rotulo)+'</span></div>';
  }
  return '<div class="masc-leg">'+h+'</div>';
}
/* A amostra é um quadradinho chapado sobre o fundo do painel, não um polígono
   sobre o satélite: o preenchimento vira alfa do fundo dela.

   O ALFA VAI NO FUNDO, NÃO NA OPACIDADE DO ELEMENTO. Com opacity a borda
   desbotava junto, e em 0% a legenda inteira sumia — uma fileira de rótulos
   sem nada ao lado, parecendo defeito. Com o alfa no fundo, a borda fica, e em
   0% restam quatro quadradinhos vazios: exatamente o que o mapa mostra nessa
   posição, que é só o contorno da quadra. */
function _mascaraSwBg(cor,base){
  var m=/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(cor||''));
  /* O alfa da amostra é o MESMO preenchimento que a quadra vai ter no mapa —
     agora que a régua mede opacidade de verdade, normalizar por 0,50 faria a
     legenda mostrar o dobro do que o mapa pinta. */
  var a=Math.max(0,Math.min(1,base*mascaraOpac));
  if(!m) return 'rgba(154,160,166,'+a.toFixed(3)+')';
  return 'rgba('+parseInt(m[1],16)+','+parseInt(m[2],16)+','+parseInt(m[3],16)+','+a.toFixed(3)+')';
}
/* Chamado a cada passo do controle: troca o número e repinta as amostras sem
   remontar o painel (remontar no oninput derruba o foco do controle e trava o
   arrasto no meio). */
function _mascaraPainelValor(){
  var v=document.getElementById('mascOpacVal'); if(v) v.textContent=_mascaraPct()+'%';
  var sw=document.querySelectorAll('#mascaraPanel .masc-sw');
  for(var i=0;i<sw.length;i++){
    var base=parseFloat(sw[i].getAttribute('data-base'));
    if(isFinite(base)) sw[i].style.background=_mascaraSwBg(sw[i].getAttribute('data-cor'),base);
  }
}
/* O NÚMERO NA TELA É A OPACIDADE, NÃO UMA PORCENTAGEM DO PADRÃO.
   Relato de uso: "de 0 a 200%, mas podemos trocar pra mostrar 100% lá".

   Está certo: 200% não é número de opacidade. O curso do controle continua o
   mesmo — de nada até a máscara sólida — só a régua que o mede muda de escala,
   e passa a medir a coisa certa. Como os estados de trabalho nascem em 0,50, o
   fator vezes 0,50 dá justamente o número que aparece dividido por cem:

     mostra    0%      50%           100%
     fator     0       1 (padrão)    2
     pendente  0,00    0,50          1,00   <- some/sólida

   Ou seja, o que se lê na régua É o preenchimento da quadra que tem trabalho.
   "Fora do estudo" continua sendo a fração dela (32% do que estiver ali), que
   é o que o fator existe para preservar.

   O que está GUARDADO no aparelho continua sendo o fator, de propósito: quem
   já tinha regulado não pode ter o ajuste relido como outro número. */
function mascaraPct(){ return Math.round(mascaraOpac*100/MASCARA_OPAC_MAX); }
function mascaraSetOpacPct(p){
  var n=parseFloat(p);
  if(!isFinite(n)) return;
  mascaraSetOpac(Math.max(0,Math.min(100,n))*MASCARA_OPAC_MAX/100);
}
function mascaraSetOpac(v){
  var n=parseFloat(v);
  if(!isFinite(n)) return;
  mascaraOpac=Math.max(0,Math.min(MASCARA_OPAC_MAX,n));
  try{ localStorage.setItem(MASCARA_OPAC_KEY,String(mascaraOpac)); }catch(e){}
  for(var i=0;i<_mascaraPolys.length;i++){
    var q=_mascaraPolys[i];
    try{ q.setStyle({fillOpacity:_mascaraFill(q)}); }catch(e){}
  }
  _mascaraPainelValor();
}
/* ============ CROQUI DO ENSAIO NO MAPA =====================================
   Até aqui o mapa dizia ONDE é a quadra e a ficha dizia COMO é o ensaio. Quem
   chegava no talhão tinha de juntar as duas coisas de cabeça: "o croqui começa
   naquele canto, o bloco 1 é essa faixa aqui". Agora o desenho fica no chão
   certo, na escala certa, do lado do que já está no mapa.

   O QUE É DESENHADO É O QUE JÁ ESTAVA CADASTRADO. Tratamentos, repetições,
   tamanho da parcela e a ordem sorteada saem do estudo; a geometria sai do
   motor puro (vendor/croqui-campo-core.js). Aqui só mora a ligação com o mapa:
   camada, pegadores, painel e o botão que liga e desliga.

   ONDE A POSIÇÃO MORA. Dentro do estudo (`study.croqui`), não num armazém
   novo. O croqui é do ensaio, não do mapa — se o ensaio for para outra quadra
   ou for exportado, a posição vai junto. E, de quebra, ela sincroniza pelo
   caminho que já existe: `_mergeStudy` carrega os campos escalares do estudo e
   a edição mais nova vence, com o carimbo `_ts` que o salvamento põe.

   POR QUE O CANTO E NÃO O CENTRO. A âncora salva é o canto da primeira parcela
   do primeiro bloco. É a referência que se acha no campo — ninguém acha o
   centro de um ensaio andando — e é o ponto que o GPS vai marcar quando essa
   parte entrar. O centro continua existindo, mas só como pegador de arrastar. */

var _croquiLayer=null, _croquiEditLayer=null, _croquiEdit=null, _croquiHandles=null;
var CROQUI_ON_KEY='agracta-croqui-on';
var _croquiOn=(function(){ try{ return localStorage.getItem(CROQUI_ON_KEY)!=='0'; }catch(e){ return true; } })();

/* O EIXO DA QUADRA — para o croqui já nascer alinhado com ela.
   Mesmo retângulo mínimo de quadraDims, mas guardando a direção do lado maior.
   Sem isto o croqui nasce apontando para o norte dentro de uma quadra torta, e
   a primeira coisa que o usuário faz é girar na mão. */
function quadraEixo(id){
  ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts||pts.length<3) return 0;
  var la0=0,lo0=0; pts.forEach(function(p){la0+=p[0];lo0+=p[1];}); la0/=pts.length; lo0/=pts.length;
  var k=Math.cos(la0*Math.PI/180);
  var m=pts.map(function(p){ return {x:(p[1]-lo0)*111320*k, y:(p[0]-la0)*110540}; });
  var best=null;
  for(var i=0;i<m.length;i++){
    var a=m[i], b=m[(i+1)%m.length], ex=b.x-a.x, ey=b.y-a.y, len=Math.sqrt(ex*ex+ey*ey);
    if(len<1e-9) continue;
    if(!best||len>best.len) best={len:len, ex:ex/len, ey:ey/len};
  }
  if(!best) return 0;
  /* +y local aponta na direção do lado maior: mesma convenção do motor. */
  return Math.atan2(-best.ex, best.ey);
}
function quadraCentro(id){
  ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts||!pts.length) return null;
  return polyCentroid(pts);
}

/* A posição salva, limpa de qualquer lixo. Sem lat/lng válidos não há croqui —
   um par de coordenadas quebrado desenharia o ensaio no meio do oceano. */
function croquiPos(st){
  var c=st&&st.croqui; if(!c) return null;
  var lat=parseFloat(c.lat), lng=parseFloat(c.lng);
  if(!isFinite(lat)||!isFinite(lng)) return null;
  return { lat:lat, lng:lng, ang:parseFloat(c.ang)||0,
    colunas:Math.max(0,parseInt(c.colunas,10)||0),
    serpentina:(c.serpentina===undefined)?true:!!c.serpentina,
    espacamento:Math.max(0,parseFloat(c.espacamento)||0),
    carreador:Math.max(0,parseFloat(c.carreador)||0),
    /* parcelas marcadas uma a uma no mapa (croqui-livre.js); sem isso, grade */
    livre:(typeof _croquiLivreLimpo==='function'?_croquiLivreLimpo(c.livre):null) };
}
function _croquiLivreLimpo(l){
  if(!l||!Array.isArray(l.itens)||!l.itens.length) return null;
  var n=function(v){ v=parseFloat(v); return isFinite(v)?v:0; };
  var itens=l.itens.filter(function(it){ return it&&parseInt(it.ordem,10)>0; }).map(function(it){
    var o={ordem:parseInt(it.ordem,10)};
    if(Array.isArray(it.partes)&&it.partes.length) o.partes=it.partes.map(function(q){ return {x:n(q.x),y:n(q.y),r:Math.max(0.2,n(q.r)||1)}; });
    else { o.x=n(it.x); o.y=n(it.y); o.w=Math.max(0.2,n(it.w)); o.h=Math.max(0.2,n(it.h)); }
    return o;
  });
  return itens.length?{tipo:(l.tipo==='ret'?'ret':'ponto'),itens:itens}:null;
}
/* O desenho experimental que o motor precisa, tirado do estudo. */
function croquiGrade(st,pos){
  st=normalizeStudy(st);
  var dim=(typeof _parseParcelaDim==='function')?_parseParcelaDim((st.protocolo||{}).tamanhoParcela):null;
  var ordem=null;
  try{ if(st.randomizado) ordem=ensureStudyRandomizacao(st).ordem; }catch(e){ ordem=null; }
  return CroquiCore.grade({
    tratamentos:(st.tratamentos||[]).length, repeticoes:st.numRepeticoes,
    comprimento:dim?dim.comprimento:0, largura:dim?dim.largura:0,
    colunas:pos.colunas, serpentina:pos.serpentina,
    espacamento:pos.espacamento, carreador:pos.carreador,
    livre:pos.livre||null,
    ordem:ordem });
}

/* Metros por pixel na tela, na latitude e no zoom dados. É a conta padrão do
   Web Mercator: a circunferência da Terra encolhe com o cosseno da latitude e
   se divide em 256 pixels por lado a cada nível de zoom. */
function _croquiMetrosPorPixel(lat,z){
  /* ZERO NÃO É AUSÊNCIA. O primeiro rascunho usava `parseFloat(z)||18`, e o
     zoom 0 — que é falsy — caía no padrão 18: a conta devolvia 0,6 m/px onde
     o certo são 156 km/px. No mapa do app isso nunca aparece (ele não chega
     perto do zoom 0), mas é uma conta errada esperando outro uso. */
  var _z=parseFloat(z); if(!isFinite(_z)) _z=18;
  var _lat=parseFloat(lat); if(!isFinite(_lat)) _lat=0;
  return 40075016.686*Math.cos(_lat*Math.PI/180)/Math.pow(2,_z+8);
}
/* Um número só manda no tamanho de todos os rótulos: a folha de estilo lê a
   variável, e o padding vem em `em` para acompanhar a fonte. */
function _croquiFonte(px){
  try{ document.documentElement.style.setProperty('--croqui-fonte', px+'px'); }catch(e){}
}

/* O DESENHO. Contorno branco fino, sem preenchimento: o croqui é uma marcação
   sobre a imagem, não uma camada de cor. Preencher esconderia a lavoura, que é
   justamente o que se quer ver por baixo das parcelas. */
function croquiDesenhar(camada,st,pos,emEdicao,qid){
  var g=croquiGrade(st,pos);
  if(!g.parcelas.length) return g;

  /* QUANTO DETALHE CABE NESTE ZOOM. Uma parcela de 3 × 5 m mede 22 × 36 px no
     zoom 20 (o de quem está no talhão) e 5 × 9 px no 18. Abaixo do 17 ela tem
     3 px: vinte retângulos de 3 px viram uma mancha suja sobre a lavoura, que
     é pior que não desenhar. Então de longe fica só a moldura — "o ensaio é
     aqui" —, de perto entram as parcelas e o caminho, e mais perto os nomes. */
  var z=(_map&&_map.getZoom&&_map.getZoom())||18;
  var detalhe=(z>=16.5);

  /* O RÓTULO ENCOLHE JUNTO COM A PARCELA.
     Relato de campo: "não é pra legenda crescer com o zoom". Balão de mapa tem
     tamanho em PIXEL: o croqui encolhe ao afastar, o texto não, e o rótulo
     acaba maior que a parcela que ele nomeia. Ligar e desligar num limite de
     zoom não resolve — só troca "grande demais" por "sumiu".
     Aqui a fonte é derivada da LARGURA DA PARCELA NA TELA, então o rótulo
     mantém sempre a mesma proporção com o retângulo, em qualquer zoom. Abaixo
     de 7 px não há o que ler, e aí ele sai de cena em vez de virar borrão. */
  var mPorPx=_croquiMetrosPorPixel(pos.lat, z);
  var larguraPx=(mPorPx>0)?(g.parcelas[0].w/mPorPx):0;
  var fonte=Math.min(13, Math.round(larguraPx*0.34));
  var rotulos=(fonte>=7);
  if(rotulos) _croquiFonte(fonte);

  /* Em parcelas livres a caixa é só um limite de enquadramento, não área real. */
  if(!g.livre)LF.polygon(CroquiCore.cantosDoConjunto(g,pos),
    {color:'#fff',weight:emEdicao?2:1.5,opacity:emEdicao?1:.85,dashArray:'6,4',fill:false,interactive:false}).addTo(camada);
  if(!detalhe) return g;

  /* O CAMINHO. É a linha que o autopropelido faz aplicando e a mesma que se
     anda avaliando — o sentido da randomização. Vai por baixo das parcelas
     para não comer o contorno delas. */
  try{
    var traco=(g.livre?[]:CroquiCore.caminho(g)).map(function(pt){ return CroquiCore.pontoLatLng(pt[0],pt[1],pos); });
    if(traco.length>1) LF.polyline(traco,
      {color:'#ffd24a',weight:emEdicao?3:2,opacity:.75,interactive:false}).addTo(camada);
    (g.livre?[]:CroquiCore.setas(g)).forEach(function(seta){
      LF.polyline(seta.map(function(pt){ return CroquiCore.pontoLatLng(pt[0],pt[1],pos); }),
        {color:'#ffd24a',weight:emEdicao?3:2,opacity:.95,fill:false,interactive:false}).addTo(camada);
    });
  }catch(e){}

  /* TODAS AS PARCELAS IGUAIS, e o rótulo é só o código.
     Houve aqui um par de etiquetas verdes "1 · início" e "fim", desenhadas em
     qualquer zoom para dizer por qual ponta se começa. Relato de campo: elas
     não encolhem junto com o croqui — balão de mapa tem tamanho em PIXEL, não
     em metro —, então ao afastar o zoom cresciam por cima do desenho e
     tapavam justamente o que se queria ver.
     E eram redundantes: o código de cada parcela já traz o bloco (5A, 1D), e o
     caminho amarelo com as setas já mostra o sentido. Quem precisa do número
     da caminhada toca na parcela e lê no balão. */
  g.parcelas.forEach(function(p){
    var poly=LF.polygon(CroquiCore.cantosDaParcela(p,pos),
      {color:'#fff',weight:1,opacity:emEdicao?.95:.8,
       fill:true,fillOpacity:emEdicao?.10:.04,fillColor:'#fff'});
    if(!emEdicao&&qid&&window.AgractaParcelas&&!window._agDesenhoLivre){
      var estilo=window.AgractaParcelas.mapStyle(st,p);
      if(estilo)poly.setStyle(estilo);
      poly.options.bubblingMouseEvents=false;
      poly.on('click',function(ev){
        /* Marcando onde fica o laboratório: o toque é do marcador, não abre a
           parcela que estiver embaixo do dedo. */
        if(typeof _labPick!=='undefined'&&_labPick&&ev&&ev.latlng){ labCliqueMapa(ev); return; }
        var t=(st.tratamentos||[])[p.tratNum-1],tid=p.tratId||(t&&t.id);
        window.AgractaParcelas.open(qid,st.id,_avRowKey(tid,p.rep));
      });
    }
    var nome=p.campo||((p.tratId||('T'+p.tratNum))+' '+(p.repLabel||('R'+p.rep)));
    /* A PARCELA ENTRA NO MAPA ANTES DO BALÃO. openTooltip() numa camada que
       ainda não está no mapa não faz nada e não reclama: os rótulos
       simplesmente não apareciam. */
    poly.addTo(camada);
    if(rotulos){
      poly.bindTooltip(nome,
        {permanent:true,direction:'center',className:'croqui-tip croqui-tip-fixa'}).openTooltip();
    }else{
      poly.bindTooltip(nome+(p.produto?(' · '+p.produto):'')+' · '+p.ordem+'ª no caminho',
        {direction:'top',className:'croqui-tip'});
    }
  });
  return g;
}

function croquiEnsureLayer(){
  if(!_map) return null;
  /* O CSS DO CROQUI ENTRA AQUI, e não só ao abrir o painel de posicionar.
     Ele era injetado apenas dentro de abrirCroquiEditor — então quem só olhava
     o mapa via os rótulos com o balão PADRÃO do Leaflet: fundo branco, 12px,
     em vez do meu, escuro e de 9px. Vinte caixas brancas grandes por cima da
     lavoura, que era justamente o defeito relatado no campo.
     A camada é o lugar certo: quem desenha croqui precisa do estilo dele. */
  croquiCss();
  if(!_croquiLayer) _croquiLayer=LF.layerGroup().addTo(_map);
  /* Os rótulos só aparecem de perto; sem redesenhar no zoom eles ficariam
     presos no nível em que a tela foi montada. */
  if(!_map.__croquiZoom){ _map.__croquiZoom=true; _map.on('zoomend',function(){ try{ renderCroquis(); }catch(e){} }); }
  return _croquiLayer;
}
function renderCroquis(){
  var camada=croquiEnsureLayer(); if(!camada) return;
  camada.clearLayers();
  if(!_croquiOn) return;
  Object.keys(data||{}).forEach(function(qid){
    if(qid==='__config') return;
    /* Mesma regra do resto do mapa: ensaio encerrado sai do andamento. O
       croqui dele continua salvo e volta a aparecer se for reaberto. */
    estudosAtivos(qid).forEach(function(st){
      if(_croquiEdit && _croquiEdit.qid===qid && _croquiEdit.sid===st.id) return; /* em edição quem desenha é o editor */
      var pos=croquiPos(st); if(!pos) return;
      croquiDesenhar(camada,st,pos,false,qid);
    });
  });
}
function toggleCroquis(){
  _croquiOn=!_croquiOn;
  /* Apagar a camada com a caminhada ligada deixaria o realce da parcela
     brilhando sozinho sobre a lavoura, sem o desenho a que ele se refere. */
  if(!_croquiOn) croquiEuDesligar();
  try{ localStorage.setItem(CROQUI_ON_KEY,_croquiOn?'1':'0'); }catch(e){}
  var b=document.getElementById('croquiRefBtn'); if(b) b.classList.toggle('on',_croquiOn);
  renderCroquis();
}
function addCroquiControl(){
  if(!_map || _map.__croquiCtl) return; _map.__croquiCtl=true;
  haCss();
  /* Mora no agrupador da engrenagem, junto de zoom, camadas e giro: é um
     filtro de camada, não uma ferramenta — o mapa limpo continua limpo. */
  var C=LF.control({position:'topleft'});
  C.onAdd=function(){
    var d=LF.DomUtil.create('div','ha-ctl');
    /* Dois botões, e eles não são a mesma coisa: o primeiro é filtro de
       camada (mostra ou esconde), o segundo é uma pergunta que se faz andando
       ("em que parcela estou?"). Ficam juntos porque respondem sobre o mesmo
       desenho, e quem liga um costuma querer o outro em seguida. */
    d.innerHTML='<button id="croquiRefBtn" class="'+(_croquiOn?'on':'')+'" title="Mostrar ou esconder os croquis dos ensaios no mapa">Croqui</button>'
      +'<button id="croquiEuBtn" class="'+(croquiEuLigado()?'on':'')+'" title="Seguir o GPS e dizer em que parcela do croqui você está">Onde estou</button>';
    LF.DomEvent.disableClickPropagation(d);
    d.querySelector('#croquiRefBtn').onclick=toggleCroquis;
    d.querySelector('#croquiEuBtn').onclick=croquiEuAlternar;
    return d;
  };
  C.addTo(_map);
}

/* ============ ONDE EU ESTOU: A PARCELA DEBAIXO DOS PÉS =====================
   O croqui já diz onde cada parcela está. Andando no ensaio, a pergunta é a
   inversa — em qual delas estou pisando agora? —, e ela não é de conforto: a
   parcela não tem placa dizendo qual é. Quem avalia uma parcela pensando que é
   a vizinha lança a nota no tratamento errado, e esse erro não aparece em
   lugar nenhum depois: o dado fica com cara de dado, a estatística roda, e o
   resultado é de outro ensaio.

   A CONTA É DO MOTOR, A TELA É DAQUI. Quem decide o veredito — e quem se
   recusa a escolher uma parcela quando o erro do GPS alcança a vizinha — é o
   `CroquiCore.ondeEstou`. Aqui moram a leitura contínua, o realce no mapa e o
   letreiro.

   TRÊS COISAS QUE ESTE MODO NÃO FAZ, de propósito:
   - não escolhe parcela no empate: mostra as candidatas, na tela e no mapa;
   - não abre avaliação sozinho: ele diz onde você está, não o que fazer;
   - não persegue o mapa a cada leitura. Centraliza UMA vez, na primeira, e
     depois deixa o mapa quieto — no campo a tela puxando sozinha a cada
     segundo tira o mapa da mão de quem está tentando olhar a lavoura. */

var _croquiEu=null;
var _CROQUI_EU_ORDEM={dentro:0, incerta:1, vao:2, fora:3};

/* Os croquis que valem para esta pergunta: só ensaio em andamento e só quem
   tem posição salva e desenho possível. Mesma regra do resto do mapa. */
function croquiEuAlvos(){
  var out=[];
  Object.keys(data||{}).forEach(function(qid){
    if(qid==='__config') return;
    estudosAtivos(qid).forEach(function(st){
      var pos=croquiPos(st); if(!pos) return;
      var g=croquiGrade(st,pos); if(!g.parcelas.length) return;
      out.push({qid:qid, st:st, pos:pos, g:g});
    });
  });
  return out;
}
function croquiEuLigado(){ return !!_croquiEu; }
function croquiEuAlternar(){ if(_croquiEu) croquiEuDesligar(); else croquiEuLigar(); }
function croquiEuLigar(){
  if(_croquiEu) return;
  if(!_map) initMap();
  croquiCss();
  if(!navigator.geolocation){ alert('Este navegador não oferece GPS.'); return; }
  if(location.protocol==='file:'){ alert('Abrindo o arquivo direto (file://) o navegador bloqueia o GPS. Use o app instalado ou o endereço https.'); return; }
  var alvos=croquiEuAlvos();
  if(!alvos.length){
    alert('Nenhum ensaio em andamento tem croqui posicionado no mapa.\n\nPosicione o croqui na ficha do ensaio antes — sem ele não há parcela para localizar.');
    return;
  }
  /* Localizar contra um desenho invisível seria adivinhação: a camada acende
     junto, senão o realce da parcela aparece sozinho no meio do nada. */
  if(!_croquiOn) toggleCroquis();
  _croquiEu={watch:null, camada:LF.layerGroup().addTo(_map), centrou:false, leitura:null,
             alvos:alvos, alvosEm:Date.now()};
  var b=document.getElementById('croquiEuBtn'); if(b) b.classList.add('on');
  croquiEuHud(null);
  try{
    _croquiEu.watch=navigator.geolocation.watchPosition(croquiEuPosicao, croquiEuErro,
      {enableHighAccuracy:true, maximumAge:1000, timeout:20000});
  }catch(e){ croquiEuDesligar(); alert('Falha ao iniciar o GPS: '+((e&&e.message)||e)); }
}
function croquiEuDesligar(){
  if(!_croquiEu) return;
  if(_croquiEu.watch!=null){ try{ navigator.geolocation.clearWatch(_croquiEu.watch); }catch(e){} }
  if(_croquiEu.camada){ try{ _map.removeLayer(_croquiEu.camada); }catch(e){} }
  _croquiEu=null;
  var h=document.getElementById('croquiEuHud'); if(h) h.remove();
  var b=document.getElementById('croquiEuBtn'); if(b) b.classList.remove('on');
}
function croquiEuErro(err){
  if(!_croquiEu) return;
  var c=(err&&err.code)|0;
  if(c===1){ croquiEuDesligar(); alert('Permissão de localização negada. Libere o acesso ao GPS para este site nos ajustes do aparelho.'); return; }
  /* Erro passageiro não encerra o modo: a leitura seguinte costuma vir boa, e
     desligar por causa dela deixaria a pessoa sem nada no meio do ensaio. */
  var t=document.getElementById('croquiEuTxt');
  if(t) t.textContent=(c===2)?'Sem sinal agora — a última leitura continua na tela.':'O GPS demorou; tentando de novo.';
}
/* A LEITURA. Cada posição é comparada com TODOS os croquis em andamento, e
   fica o melhor veredito: estar dentro de um ensaio vale mais que estar perto
   de outro. Ensaios vizinhos no mesmo talhão são o caso comum. */
function croquiEuPosicao(p){
  if(!_croquiEu) return;
  var lat=p.coords.latitude, lng=p.coords.longitude;
  var acc=(p.coords.accuracy==null?0:p.coords.accuracy);
  /* A LISTA DE CROQUIS NÃO SE REFAZ A CADA LEITURA. Montar os alvos normaliza
     cada estudo e refaz a randomização — barato uma vez, caro a cada segundo
     no celular de quem vai passar o dia no talhão. Um ensaio novo aparece no
     máximo oito segundos depois, o que ninguém percebe andando. */
  if(!_croquiEu.alvos || (Date.now()-(_croquiEu.alvosEm||0))>8000){
    _croquiEu.alvos=croquiEuAlvos(); _croquiEu.alvosEm=Date.now();
  }
  var melhor=null;
  _croquiEu.alvos.forEach(function(alvo){
    var r=CroquiCore.ondeEstou(lat,lng,acc,alvo.g,alvo.pos);
    r.alvo=alvo;
    if(!melhor) { melhor=r; return; }
    var a=_CROQUI_EU_ORDEM[r.nivel], b=_CROQUI_EU_ORDEM[melhor.nivel];
    if(a<b || (a===b && r.distancia<melhor.distancia)) melhor=r;
  });
  _croquiEu.leitura={lat:lat, lng:lng, acc:acc};
  croquiEuDesenhar(melhor);
  croquiEuHud(melhor);
  if(!_croquiEu.centrou){
    _croquiEu.centrou=true;
    try{ _map.setView([lat,lng], Math.max(_map.getZoom()||18, 19)); }catch(e){}
  }
}
/* O REALCE, E POR QUE ELE É AZUL.
   A primeira versão acendia a parcela em verde e as candidatas em âmbar. Isso
   deixou de poder ser assim quando a parcela no mapa passou a ser pintada pelo
   ANDAMENTO DA AVALIAÇÃO (croqui-parcelas.js): ali verde já quer dizer
   "concluída" e âmbar já quer dizer "parcial". Duas coisas diferentes com a
   mesma cor, no mesmo desenho, é exatamente o tipo de mentira silenciosa que
   este croqui inteiro existe para evitar — quem olha de relance lê a cor, não
   o letreiro.

   Azul é a cor do GPS neste app desde antes: a bolinha de "você está aqui" e o
   círculo de incerteza são azuis. Então o realce fala azul, e a CERTEZA se
   distingue pela FORMA, não pelo tom: contorno cheio e grosso quando a leitura
   responde; tracejado e apagado quando ela não separa as candidatas. Assim o
   andamento continua dono do verde, do âmbar e do vermelho, e o GPS continua
   dono do azul.

   E O REALCE MORA EM PAINEL PRÓPRIO. A camada do croqui é limpa e redesenhada
   a cada zoom; como as parcelas entram no mapa depois, elas passariam por cima
   do realce e o enterrariam justamente com as cores de andamento. Um painel
   acima do overlay resolve de uma vez, sem depender de quem desenha primeiro. */
var CROQUI_EU_AZUL='#6ec1ff';
function croquiEuPainel(){
  if(!_map||!_map.createPane) return undefined;
  if(!_map.getPane('croquiEu')){
    var pn=_map.createPane('croquiEu');
    pn.style.zIndex=460;                 /* acima do overlayPane (400), abaixo dos marcadores (600) */
    pn.style.pointerEvents='none';       /* o toque continua sendo da parcela, que abre a ficha dela */
  }
  return 'croquiEu';
}
function croquiEuDesenhar(r){
  if(!_croquiEu||!_croquiEu.camada) return;
  var cam=_croquiEu.camada; cam.clearLayers();
  var l=_croquiEu.leitura; if(!l) return;
  var pane=croquiEuPainel();
  if(r&&r.alvo&&r.candidatas&&r.candidatas.length){
    var certeza=(r.nivel==='dentro');
    r.candidatas.forEach(function(cel){
      var soUma=(certeza && cel===r.parcela);
      LF.polygon(CroquiCore.cantosDaParcela(cel,r.alvo.pos),
        {pane:pane, color:CROQUI_EU_AZUL, weight: soUma?3.5:2, opacity: soUma?1:.85,
         dashArray: soUma?null:'5,4',
         fill:true, fillColor:CROQUI_EU_AZUL, fillOpacity: soUma?.30:.08,
         interactive:false}).addTo(cam);
    });
  }
  if(l.acc>0){
    LF.circle([l.lat,l.lng],{pane:pane, radius:l.acc, color:CROQUI_EU_AZUL, weight:1, opacity:.9,
      fillColor:CROQUI_EU_AZUL, fillOpacity:.10, interactive:false}).addTo(cam);
  }
  LF.marker([l.lat,l.lng],{icon:LF.divIcon({className:'gps-dot',html:'<div></div>',iconSize:[20,20],iconAnchor:[10,10]}),zIndexOffset:1400, interactive:false}).addTo(cam);
}
/* O LETREIRO. O nome grande é o que se lê de relance com o celular na mão; o
   resto é o porquê. Quando o sinal não separa as parcelas, o nome grande passa
   a ser a dúvida ("5A ou 3A") — nunca uma das duas, porque escolher em
   silêncio é o erro que este modo existe para evitar. */
function croquiEuHud(r){
  var h=document.getElementById('croquiEuHud');
  if(!h){
    h=document.createElement('div'); h.id='croquiEuHud'; h.className='croqui-eu';
    h.innerHTML='<button class="croqui-eu-x" onclick="croquiEuDesligar()">Parar</button>'
      +'<div class="croqui-eu-nome" id="croquiEuNome">procurando…</div>'
      +'<div class="croqui-eu-txt" id="croquiEuTxt">Aguardando a primeira leitura do GPS.</div>'
      +'<div class="croqui-eu-pe" id="croquiEuPe"></div>';
    document.body.appendChild(h);
  }
  if(!r) return;
  var nome=document.getElementById('croquiEuNome'), txt=document.getElementById('croquiEuTxt'), pe=document.getElementById('croquiEuPe');
  var titulo;
  if(r.nivel==='dentro') titulo=CroquiCore.nomeDaParcela(r.parcela);
  else if(r.nivel==='incerta') titulo=(r.candidatas||[]).slice(0,2).map(CroquiCore.nomeDaParcela).join(' ou ')+((r.candidatas||[]).length>2?' …':'');
  else if(r.nivel==='vao') titulo='no vão';
  else titulo='fora do croqui';
  h.className='croqui-eu '+r.nivel;
  if(nome) nome.textContent=titulo;
  if(txt) txt.textContent=r.texto;
  if(pe&&r.alvo) pe.textContent=(r.alvo.st.codigo||r.alvo.st.nome||r.alvo.st.id)+' · '+quadraNome(r.alvo.qid);
}

/* ---- POSICIONAR: arrastar, girar e conferir antes de salvar ---------------
   Enquanto o editor está aberto o croqui daquele estudo sai da camada normal e
   passa a ser redesenhado a cada arrasto. Nada é salvo até o botão — quem
   abriu para olhar fecha sem mudar nada. */
function croquiCss(){
  if(document.getElementById('croquiCss')) return;
  var s=document.createElement('style'); s.id='croquiCss';
  /* CORES FIXAS, DE PROPÓSITO. Este painel é vidro escuro por cima do mapa, em
     qualquer tema — a imagem de satélite não muda de cor quando o app muda.
     Puxar --text e --accent daqui deu texto escuro em fundo escuro no tema
     claro (o --accent do app é quase preto, #1f242a): o botão selecionado e o
     "Salvar" sumiam. Cor de painel sobre mapa não é cor de tema. */
  s.textContent='.croqui-tip{background:rgba(20,22,20,.86);color:#fff;border:none;font:600 10px/1 system-ui,sans-serif;box-shadow:none;padding:3px 5px}.croqui-tip:before{display:none}.croqui-tip-fixa{background:rgba(20,22,20,.55);font-size:var(--croqui-fonte,9px);padding:.22em .36em;line-height:1.1}'+
  '.croqui-panel{position:fixed;left:calc(12px + env(safe-area-inset-left,0px));bottom:calc(80px + env(safe-area-inset-bottom,0px));z-index:1250;width:300px;max-width:calc(100vw - 24px);background:rgba(15,21,18,.97);border:1px solid #2c3a32;border-radius:14px;box-shadow:0 18px 54px rgba(0,0,0,.52);padding:12px;color:#e8efe9;font-family:system-ui,sans-serif;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}'+
  '.croqui-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}.croqui-title{font-size:12px;font-weight:900;letter-spacing:1px;color:#e8efe9;text-transform:uppercase}.croqui-x{background:none;border:none;color:#93a599;font-size:20px;line-height:1;cursor:pointer;padding:0 4px;min-width:40px;min-height:40px;margin:-8px -8px -8px 0}'+
  '.croqui-sub{font-size:11px;color:#93a599;margin:-4px 0 9px;line-height:1.4}.croqui-sub b{color:#e8efe9}'+
  '.croqui-seg{display:flex;gap:6px;margin-bottom:9px}.croqui-seg button{flex:1;background:#0c1210;border:1px solid #2c3a32;color:#b9c6bd;border-radius:9px;padding:7px 4px;font:700 11px system-ui,sans-serif;cursor:pointer}.croqui-seg button.on{background:var(--skin-selection);border-color:var(--skin-selection);color:var(--skin-selection-ink)}'+
  '.croqui-mini{font-size:10px;color:#93a599;padding:8px 0 0}.croqui-nums{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:9px}.croqui-nums label{display:block;font-size:9px;color:#93a599;text-transform:uppercase;letter-spacing:.4px;margin-bottom:3px}.croqui-nums input{width:100%;background:#0c1210;border:1px solid #2c3a32;color:#e8efe9;border-radius:9px;padding:7px 8px;font:600 13px system-ui,sans-serif}'+
  '.croqui-info{font-size:11px;color:#b9c6bd;background:#0c1210;border:1px solid #2c3a32;border-radius:10px;padding:8px;margin-bottom:9px;line-height:1.45}.croqui-info b{color:#e8efe9}.croqui-info.falta{border-color:#7a3a3a;color:#f0c3c3}'+
  '.croqui-gps{width:100%;margin-bottom:8px;border-radius:10px;padding:9px 6px;font:800 12px system-ui,sans-serif;cursor:pointer;border:1px solid #2c3a32;background:#0c1210;color:#b9c6bd}.croqui-gps:disabled{opacity:.75;cursor:progress}'+
  '.croqui-acc{font-size:11px;line-height:1.45;border-radius:10px;padding:8px;margin-bottom:9px;border:1px solid #2c3a32;background:#0c1210;color:#b9c6bd}.croqui-acc.boa{border-color:#2f6b45;color:#a9e6c0}.croqui-acc.limite{border-color:#6b5a2f;color:#e8d3a3}.croqui-acc.ruim{border-color:#7a3a3a;color:#f0c3c3}'+
  '.croqui-eu{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(80px + env(safe-area-inset-bottom,0px));z-index:1250;width:min(92vw,330px);background:rgba(15,21,18,.97);border:1px solid #2c3a32;border-radius:14px;box-shadow:0 18px 54px rgba(0,0,0,.52);padding:11px 12px;color:#e8efe9;font-family:system-ui,sans-serif;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}'+
  '.croqui-eu-nome{font-size:24px;font-weight:900;line-height:1.05;letter-spacing:.5px;padding-right:56px}'+
  '.croqui-eu-txt{font-size:11px;color:#b9c6bd;line-height:1.45;margin-top:5px}'+
  '.croqui-eu-pe{font-size:10px;color:#93a599;margin-top:5px;text-transform:uppercase;letter-spacing:.4px}'+
  '.croqui-eu-x{position:absolute;top:10px;right:10px;background:#3a1414;color:#ffb3a8;border:1px solid #7a2b22;border-radius:9px;padding:6px 10px;font:800 11px system-ui,sans-serif;cursor:pointer}'+
  '.croqui-eu.dentro .croqui-eu-nome{color:#37d684}.croqui-eu.incerta .croqui-eu-nome{color:#ffd24a}.croqui-eu.vao .croqui-eu-nome,.croqui-eu.fora .croqui-eu-nome{color:#b9c6bd;font-size:19px}'+
  '.croqui-eu.incerta{border-color:#6b5a2f}'+
    '.croqui-acts{display:flex;gap:7px}.croqui-acts button{flex:1;border-radius:10px;padding:9px 6px;font:800 12px system-ui,sans-serif;cursor:pointer;border:1px solid #2c3a32;background:#0c1210;color:#b9c6bd}.croqui-acts button.primary{background:var(--acao-bg);border-color:var(--acao-bg);color:var(--acao-ink)}.croqui-acts button.primary:disabled{background:#2a3a32;border-color:#2a3a32;color:#6d7d73;cursor:not-allowed}.croqui-acts button.danger{color:#f0a3a3;border-color:#5a2f2f}';
  document.head.appendChild(s);
}
function croquiEditRedraw(){
  if(!_croquiEdit) return;
  if(!_croquiEditLayer) _croquiEditLayer=LF.layerGroup().addTo(_map);
  _croquiEditLayer.clearLayers();
  var st=_croquiEstudoEd(); if(!st) return;
  var g=croquiDesenhar(_croquiEditLayer,st,_croquiEdit.pos,true);
  croquiDesenharPrecisao();
  if(_croquiHandles&&g&&g.parcelas.length){
    _croquiHandles[0].setLatLng(CroquiCore.centro(g,_croquiEdit.pos));
    _croquiHandles[1].setLatLng(CroquiCore.pegadorDeGiro(g,_croquiEdit.pos));
  }
  croquiEditPanel(g);
  croquiEditPanelAcc();
  /* No planejamento o painel tem uma segunda leitura (cabe na quadra? e o
     drone?) que depende do mesmo desenho. */
  if(_croquiEdit.draft && typeof window.planoAtualizar==='function') window.planoAtualizar(g);
}
/* O estudo que o editor desenha: o salvo ou, no planejamento, o rascunho que
   ainda não existe na quadra. */
function _croquiEstudoEd(){
  if(!_croquiEdit) return null;
  return _croquiEdit.draft || _estudoDe(_croquiEdit.qid,_croquiEdit.sid);
}
function croquiEditPanel(g){
  var p=document.getElementById('croquiPanel'); if(!p||!_croquiEdit) return;
  var pos=_croquiEdit.pos;
  var falta=(g&&g.problemas&&g.problemas.length)?g.problemas.slice():[];
  /* O motor diz O QUE falta; só a tela sabe ONDE se preenche. Dizer "falta o
     tamanho da parcela" sem dizer onde mandou o usuário procurar um campo pela
     ficha inteira — e, por um tempo, procurar um campo que nem existia. */
  if(_croquiEdit.draft) falta=falta.filter(function(x){ return !/randomiza/i.test(x); }).map(function(x){ return /tamanho da parcela/i.test(x)?'Informe o tamanho da parcela.':x; });
  else if(falta.some(function(x){ return /tamanho da parcela/i.test(x); }))
    falta.push('Preencha em: ficha do ensaio → Editar planejamento → etapa Protocolo → Tamanho da parcela.');
  var corpo=(g&&g.parcelas.length&&g.livre)
    ? '<b>'+g.parcelas.length+' '+_nP(g.parcelas.length,'parcela marcada','parcelas marcadas')+' no mapa</b>'+(g.faltam?' · <span style="color:var(--ag-warn,#e8c37a)">'+g.faltam+' sem lugar</span>':' · todas com lugar')
      +'<br>Área ocupada: '+_croquiNum(g.largura-(g.x0||0))+' × '+_croquiNum(g.comprimento-(g.y0||0))+' m'
      +(falta.filter(function(x){ return !/sem lugar marcado/.test(x); }).length?('<br><span style="color:var(--ag-warn,#e8c37a)">'+esc(falta.filter(function(x){ return !/sem lugar marcado/.test(x); }).join(' '))+'</span>'):'')
    : (g&&g.parcelas.length)
    ? '<b>'+g.parcelas.length+' parcelas</b> · '+g.colunas+' col. × '+g.linhas+' lin. · '
      +_croquiNum(g.largura)+' × '+_croquiNum(g.comprimento)+' m · '+_croquiNum(CroquiCore.areaHa(g),3)+' ha'
      +'<br>Instalação: '+(g.serpentina?'sobe por uma coluna e desce pela seguinte':'todas as colunas no mesmo sentido')
      +(falta.length?('<br><span style="color:var(--ag-warn,#e8c37a)">'+esc(falta.join(' ')) +'</span>'):'')
    : esc(falta.join(' ')||'Sem dados suficientes para desenhar o croqui.');
  p.querySelector('.croqui-info').className='croqui-info'+((g&&g.parcelas.length)?'':' falta');
  p.querySelector('.croqui-info').innerHTML=corpo;
  p.querySelectorAll('.croqui-seg button').forEach(function(b){
    b.classList.toggle('on', (b.getAttribute('data-serp')==='1')===!!pos.serpentina);
  });
  var salvar=p.querySelector('[data-acao="salvar"]');
  if(salvar) salvar.disabled=!(g&&g.parcelas.length);
}
function _croquiNum(v,casas){
  var c=(casas==null)?1:casas, n=Math.round((parseFloat(v)||0)*Math.pow(10,c))/Math.pow(10,c);
  return String(n).replace('.',',');
}
function croquiSetColunas(v){
  if(!_croquiEdit) return;
  _croquiEdit.pos.colunas=Math.max(0,parseInt(v,10)||0);
  croquiEditRedraw();
}
function croquiSetSerpentina(on){
  if(!_croquiEdit) return;
  _croquiEdit.pos.serpentina=!!on;
  croquiEditRedraw();
}
function croquiSetVao(campo,valor){
  if(!_croquiEdit) return;
  var v=Math.max(0,parseFloat(String(valor).replace(',','.'))||0);
  _croquiEdit.pos[campo]=v;
  croquiEditRedraw();
}
function croquiToggleAjustes(){
  var painel=document.getElementById('croquiPanel');if(!painel)return;
  var collapsed=painel.classList.toggle('croqui-compacto');
  var b=painel.querySelector('.croqui-toggle');
  b.setAttribute('aria-expanded',String(!collapsed));b.textContent=collapsed?'Ajustes':'Recolher';
  croquiEnquadrar();
}
function abrirCroquiEditor(qid,sid,draft){
  if(!_map) initMap();
  croquiCss(); haCss();
  /* Posicionar e caminhar não convivem: um arrasta o croqui, o outro diz onde
     você está em relação a ele. Com os dois ligados o realce persegue um
     desenho que está mudando de lugar debaixo dele. */
  croquiEuDesligar();
  fecharCroquiEditor(true);
  var st=draft||_estudoDe(qid,sid); if(!st){ alert('Estudo não encontrado.'); return; }
  st=normalizeStudy(st);
  var pos=croquiPos(st);
  if(!pos){
    /* Primeira vez: nasce no meio da quadra, alinhado com o lado maior dela, e
       recuado meio croqui para que a âncora (o canto) caia no lugar certo. */
    var ctr=quadraCentro(qid);
    if(!ctr){ alert('Esta quadra ainda não tem polígono no mapa. Desenhe a quadra antes de posicionar o croqui.'); return; }
    var ang=quadraEixo(qid);
    /* Duas colunas e serpentina: é a instalação padrão de campo — sobe por uma
       coluna e desce pela outra. Quem instala de outro jeito troca aqui, e o
       croqui lembra da escolha por ensaio. */
    pos={lat:ctr[0],lng:ctr[1],ang:ang,colunas:2,serpentina:true,espacamento:0,carreador:0};
    var g0=croquiGrade(st,pos);
    var canto=CroquiCore.pontoLatLng(-g0.largura/2,-g0.comprimento/2,{lat:ctr[0],lng:ctr[1],ang:ang});
    pos.lat=canto[0]; pos.lng=canto[1];
  }
  _croquiEdit={qid:qid,sid:sid,pos:pos,tinha:!draft&&!!croquiPos(st),draft:draft||null};
  if(!_croquiEditLayer) _croquiEditLayer=LF.layerGroup().addTo(_map);

  var mv=LF.marker([pos.lat,pos.lng],{draggable:true,zIndexOffset:1200,
    icon:LF.divIcon({className:'gr-handle',html:'<div class="gr-h gr-move">&#10010;</div>',iconSize:[32,32],iconAnchor:[16,16]})}).addTo(_map);
  mv.on('drag',function(){
    /* O pegador central move o CONJUNTO: a âncora continua sendo o canto, e é
       ela que anda junto — senão o croqui giraria em volta do dedo. */
    var g=croquiGrade(_croquiEstudoEd(),_croquiEdit.pos), c=mv.getLatLng();
    var canto=CroquiCore.pontoLatLng(-g.largura/2,-g.comprimento/2,{lat:c.lat,lng:c.lng,ang:_croquiEdit.pos.ang});
    _croquiEdit.pos.lat=canto[0]; _croquiEdit.pos.lng=canto[1];
    /* Arrastou na mão: a âncora deixou de ser a que o GPS leu, e o círculo de
       incerteza daquela leitura não descreve mais este ponto. Mantê-lo seria
       carimbar de medida uma posição escolhida no olho. */
    croquiGpsCancelar();
    croquiEditRedraw();
  });
  var rot=LF.marker([pos.lat,pos.lng],{draggable:true,zIndexOffset:1200,
    icon:LF.divIcon({className:'gr-handle',html:'<div class="gr-h gr-rot">&#8635;</div>',iconSize:[28,28],iconAnchor:[14,14]})}).addTo(_map);
  rot.on('drag',function(){
    /* Girar em volta do CENTRO, não da âncora: girar pelo canto arrancaria o
       croqui de onde o usuário acabou de encostá-lo. */
    var g=croquiGrade(_croquiEstudoEd(),_croquiEdit.pos);
    var ctr=CroquiCore.centro(g,_croquiEdit.pos), p=rot.getLatLng();
    var ang=CroquiCore.anguloPara(p.lat,p.lng,{lat:ctr[0],lng:ctr[1],ang:_croquiEdit.pos.ang});
    var canto=CroquiCore.pontoLatLng(-g.largura/2,-g.comprimento/2,{lat:ctr[0],lng:ctr[1],ang:ang});
    _croquiEdit.pos.ang=ang; _croquiEdit.pos.lat=canto[0]; _croquiEdit.pos.lng=canto[1];
    croquiEditRedraw();
  });
  _croquiHandles=[mv,rot];

  var painel=document.createElement('div');
  var compacto=window.matchMedia&&window.matchMedia('(max-width:700px)').matches;
  painel.id='croquiPanel'; painel.className='croqui-panel pc-position'+(compacto?' croqui-compacto':'');
  painel.innerHTML='<div class="croqui-head"><div class="croqui-title">Posicionar croqui</div>'
    +'<button type="button" class="croqui-toggle" onclick="croquiToggleAjustes()" aria-controls="croquiAjustes" aria-expanded="'+(!compacto)+'">'+(compacto?'Ajustes':'Recolher')+'</button>'
    +'<button class="croqui-x" onclick="fecharCroquiEditor()" aria-label="Fechar">×</button></div>'
    +'<div class="croqui-sub croqui-resumo">'+esc(st.codigo||st.nome||st.id)+' · '+esc(quadraNome(qid))+' · ✛ mover · ↻ girar</div>'
    +'<div id="croquiAjustes" class="croqui-ajustes"><div class="croqui-sub">A âncora salva é o canto da primeira parcela.</div>'
    +'<div class="croqui-seg"><button data-serp="1" onclick="croquiSetSerpentina(true)">Vai e volta</button>'
    +'<button data-serp="0" onclick="croquiSetSerpentina(false)">Sempre no mesmo sentido</button></div>'
    +'<div class="croqui-nums"><div><label>Colunas</label><input type="number" inputmode="numeric" min="1" step="1" value="'+(pos.colunas||2)+'" oninput="croquiSetColunas(this.value)"></div>'
    +'<div><label>Carreador (m)</label><input type="text" inputmode="decimal" value="'+pos.carreador+'" oninput="croquiSetVao(\'carreador\',this.value)"></div>'
    +'<div><label>Entre parcelas (m)</label><input type="text" inputmode="decimal" value="'+pos.espacamento+'" oninput="croquiSetVao(\'espacamento\',this.value)"></div>'
    +'<div><label>&nbsp;</label><div class="croqui-mini">âncora = 1ª parcela</div></div></div>'
    +'<div class="croqui-info"></div>'
    +'<button type="button" id="croquiGpsBtn" class="croqui-gps" onclick="croquiAncorarNoGps()">Marcar canto no GPS</button>'
    +(_croquiEdit.tinha?'<button class="croqui-remove" onclick="removerCroqui()">Remover croqui do mapa</button>':'')
    +'</div>'
    +'<div class="croqui-acc" id="croquiAcc" style="display:none"></div>'
    +'<div class="croqui-acts"><button class="primary" data-acao="salvar" onclick="salvarCroqui()">Salvar</button>'
    +'<button onclick="fecharCroquiEditor()">Cancelar</button></div>';
  document.body.appendChild(painel);
  if(typeof ResizeObserver!=='undefined'){
    _croquiEdit.observer=new ResizeObserver(function(){croquiEnquadrar();});
    _croquiEdit.observer.observe(painel);
  }
  window.addEventListener('resize',croquiEnquadrar);

  renderCroquis();
  croquiEditRedraw();
  croquiEnquadrar();
  /* O painel ganha altura final depois do primeiro desenho (a leitura cresce
     quando há aviso); reenquadra uma vez com a altura que ele realmente tem. */
  setTimeout(croquiEnquadrar,60);
}
/* ---- ANCORAR O CANTO NO GPS -----------------------------------------------
   A âncora do croqui é o canto da primeira parcela justamente para isto: é o
   ponto que se acha andando. Estando nele, um toque põe o croqui no lugar; o
   giro continua na mão, contra as linhas da lavoura, que é o que o GPS não
   sabe dizer.

   E A PRECISÃO É MOSTRADA, NÃO ESCONDIDA. Um aparelho comum entrega de ±3 a
   ±30 m conforme o céu, e ±12 m não posiciona uma parcela de 3 m: o canto cai
   na vizinha e o croqui inteiro sai deslocado um tratamento — o pior erro
   possível, porque continua parecendo certo. Por isso o número aparece, o
   veredito compara com a LARGURA DA PARCELA (e não com um limite fixo), e o
   círculo de incerteza é desenhado em volta do canto: um círculo de ±12 m ao
   redor de uma parcela de 3 m conta a história sozinho. */
function croquiGpsCancelar(){
  if(_croquiEdit) _croquiEdit.gps=null;
  var c=document.getElementById('croquiAcc'); if(c) c.remove();
}
function croquiAncorarNoGps(){
  if(!_croquiEdit || typeof gpsBest!=='function') return;
  var btn=document.getElementById('croquiGpsBtn');
  if(btn){ btn.disabled=true; btn.textContent='Procurando…'; }
  _croquiEdit.gps={buscando:true, acc:null};
  croquiEditRedraw();
  gpsBest({target:4, maxWait:12000},
    function(parcial){                       /* cada leitura melhor: mostra já */
      if(!_croquiEdit||!_croquiEdit.gps) return;
      _croquiEdit.gps.acc=parcial.acc;
      if(btn) btn.textContent='Procurando… ±'+Math.round(parcial.acc)+' m';
      croquiEditPanelAcc();
    },
    function(melhor,erro){
      if(btn){ btn.disabled=false; btn.textContent='Marcar canto no GPS'; }
      if(!_croquiEdit) return;
      if(!melhor){
        _croquiEdit.gps=null;
        croquiEditRedraw();
        alert(erro||'Sem posição do GPS.');
        return;
      }
      /* O ponto vira a ÂNCORA — o canto da primeira parcela, onde a pessoa
         está. O ângulo não é tocado: uma leitura só não diz direção. */
      _croquiEdit.pos.lat=melhor.lat; _croquiEdit.pos.lng=melhor.lng;
      _croquiEdit.gps={buscando:false, acc:melhor.acc, em:new Date().toISOString()};
      croquiEditRedraw();
      croquiEnquadrar();
    });
}
/* O círculo de incerteza, do tamanho que o aparelho declarou. */
function croquiDesenharPrecisao(){
  if(!_croquiEdit||!_croquiEdit.gps||!(_croquiEdit.gps.acc>0)||!_croquiEditLayer) return;
  try{
    LF.circle([_croquiEdit.pos.lat,_croquiEdit.pos.lng],
      {radius:_croquiEdit.gps.acc, color:'#6ec1ff', weight:1, opacity:.9,
       fillColor:'#6ec1ff', fillOpacity:.10, interactive:false}).addTo(_croquiEditLayer);
  }catch(e){}
}
/* A linha do GPS dentro do painel, separada para poder atualizar sozinha
   enquanto a leitura melhora, sem redesenhar o croqui a cada segundo. */
function croquiEditPanelAcc(){
  var el=document.getElementById('croquiAcc'); if(!el||!_croquiEdit) return;
  var gps=_croquiEdit.gps;
  if(!gps){ el.style.display='none'; el.textContent=''; return; }
  el.style.display='';
  if(gps.buscando && !(gps.acc>0)){ el.className='croqui-acc'; el.textContent='Procurando sinal…'; return; }
  var st=_croquiEstudoEd();
  var dim=st?_parseParcelaDim((st.protocolo||{}).tamanhoParcela):null;
  var q=CroquiCore.qualidadeDaAncora(gps.acc, dim?dim.largura:0);
  el.className='croqui-acc '+q.nivel;
  el.textContent=(gps.buscando?'Procurando… ':'')+q.texto;
}

/* ENQUADRAR O CROQUI NA PARTE QUE SOBRA DA TELA.
   Duas coisas obrigam a isto. De longe, os dois pegadores ficam a poucos
   pixels um do outro e o dedo pega o errado — então é preciso aproximar. E o
   painel come o rodapé do mapa: centralizar no meio da tela punha o croqui
   debaixo dele, e o usuário arrastava no escuro. A margem de baixo é medida do
   painel de verdade, não chutada, porque ele cresce quando falta dado. */
function croquiEnquadrar(){
  if(!_croquiEdit||!_map) return;
  try{
    var st=_croquiEstudoEd(); if(!st) return;
    var g=croquiGrade(st,_croquiEdit.pos);
    if(!g.parcelas.length){ _map.panTo([_croquiEdit.pos.lat,_croquiEdit.pos.lng]); return; }
    var cantos=CroquiCore.cantosDoConjunto(g,_croquiEdit.pos)
      .concat([CroquiCore.pegadorDeGiro(g,_croquiEdit.pos)]);
    /* O CÍRCULO DE INCERTEZA ENTRA NO ENQUADRAMENTO. Ele é a informação: um
       círculo de ±12 m em volta de uma parcela de 3 m mostra sozinho que
       aquela âncora não serve. Enquadrar só o croqui deixava o círculo fora
       da tela justamente quando ele era grande — ou seja, escondia o aviso
       exatamente no caso em que ele importa. */
    var _acc=_croquiEdit.gps&&_croquiEdit.gps.acc;
    if(_acc>0){
      var _m=CroquiCore.metrosPorGrau(_croquiEdit.pos.lat);
      var _dLat=_acc/_m.mlat, _dLng=_acc/_m.mlng;
      cantos=cantos.concat([
        [_croquiEdit.pos.lat-_dLat,_croquiEdit.pos.lng-_dLng],
        [_croquiEdit.pos.lat+_dLat,_croquiEdit.pos.lng+_dLng]]);
    }
    var painel=document.getElementById('croquiPanel');
    var tamanho=_map.getSize(),mr=_map.getContainer().getBoundingClientRect();
    var pr=painel&&painel.getBoundingClientRect();
    var esquerda=24,baixo=96,topo=48;
    if(pr){
      var lateral=Math.max(0,pr.right-mr.left)+20;
      var inferior=Math.max(0,mr.bottom-pr.top)+20;
      /* Em tela larga cabe melhor AO LADO do painel; no celular, ACIMA.
         Nunca limita a margem abaixo da altura real e deixa o desenho oculto. */
      if(tamanho.x-lateral>=240&&(tamanho.x-lateral)*(tamanho.y-baixo-topo)>tamanho.x*(tamanho.y-inferior-topo))esquerda=lateral;
      else baixo=inferior;
    }
    _map.fitBounds(LF.latLngBounds(cantos),
      {animate:false, paddingTopLeft:[esquerda,topo], paddingBottomRight:[24,baixo]});
  }catch(e){}
}
function fecharCroquiEditor(silencioso){
  if(_croquiEdit&&_croquiEdit.observer)_croquiEdit.observer.disconnect();
  window.removeEventListener('resize',croquiEnquadrar);
  if(_croquiHandles){ _croquiHandles.forEach(function(h){ try{ _map.removeLayer(h); }catch(e){} }); _croquiHandles=null; }
  if(_croquiEditLayer){ try{ _croquiEditLayer.clearLayers(); }catch(e){} }
  var p=document.getElementById('croquiPanel'); if(p) p.remove();
  _croquiEdit=null;
  if(!silencioso) renderCroquis();
}
function salvarCroqui(){
  if(!_croquiEdit) return;
  var st=_estudoDe(_croquiEdit.qid,_croquiEdit.sid); if(!st) return;
  var g=croquiGrade(st,_croquiEdit.pos);
  if(!g.parcelas.length){ alert((g.problemas||[]).join('\n')||'Não há o que desenhar.'); return; }
  var p=_croquiEdit.pos;
  st.croqui={lat:p.lat,lng:p.lng,ang:p.ang,colunas:(g.livre?p.colunas:g.colunas),serpentina:p.serpentina,
             espacamento:p.espacamento,carreador:p.carreador};
  /* parcelas livres viajam junto; sem elas o campo nem existe (grade pura) */
  var _livre=_croquiLivreLimpo(p.livre); if(_livre) st.croqui.livre=_livre;
  /* DE ONDE VEIO O CANTO. Um croqui marcado no GPS com ±2 m e um arrastado no
     olho por cima da imagem são coisas diferentes, e daqui a seis meses
     ninguém lembra qual foi. A procedência fica junto da posição. */
  var _gps=_croquiEdit.gps;
  if(_gps && !_gps.buscando && _gps.acc>0) st.croqui.ancora={fonte:'gps',acc:_gps.acc,em:_gps.em||new Date().toISOString()};
  else st.croqui.ancora={fonte:'mao',em:new Date().toISOString()};
  st._ts=_agoraTS(); /* carimbo: no merge entre aparelhos a edição mais nova vence */
  save();
  fecharCroquiEditor();
  if(typeof _stxToast==='function') _stxToast('Croqui posicionado.');
}
function removerCroqui(){
  if(!_croquiEdit) return;
  var st=_estudoDe(_croquiEdit.qid,_croquiEdit.sid); if(!st) return;
  if(!confirm('Tirar o croqui deste ensaio do mapa?\nO ensaio e os dados continuam; só a posição é apagada.')) return;
  /* null, não delete: na mescla entre aparelhos um campo ausente voltava da
     cópia mais velha e o croqui removido reaparecia; o null do lado mais novo vence. */
  st.croqui=null; st._ts=_agoraTS();
  save();
  fecharCroquiEditor();
  if(typeof _stxToast==='function') _stxToast('Croqui removido do mapa.');
}
/* Atalho a partir da ficha do estudo: fecha os painéis e mostra o mapa.
   POSICIONAR É UMA TAREFA DE MAPA. Com a ficha do estudo e a janelinha da
   quadra abertas por cima, o croqui era desenhado embaixo de duas telas cheias
   e o usuário não via nada para arrastar.

   E AS DUAS CHAMADAS SÃO DIRETAS, DE PROPÓSITO. Antes elas vinham embrulhadas
   em `typeof x==='function'`, e uma delas era `closeD` — função que não existe
   neste app; a certa é `closeDetail`. O guarda transformou um nome errado em
   silêncio: nada fechava, nada reclamava, e o defeito só apareceu no campo.
   Chamada direta quebra alto se alguém renomear, que é o que se quer. */
function posicionarCroquiDoEstudo(qid,sid){
  closeStudyDetail();   /* #sdOvl — a ficha do estudo */
  closeDetail();        /* #dOvl  — a janelinha da quadra */
  abrirCroquiEditor(qid,sid);
}

function render(){
  initMap();
  if(!_qLayer) return;
  _qLayer.clearLayers();
  _mascaraPolys=[];   /* a camada foi limpa: as referências de antes são lixo */
  _mascaraPrazoCache=null;   /* prazos relidos a cada desenho (o dia vira, a nota entra) */
  ensureQGEO(); ensureLocais();
  if(!QGEO) return;
  _editPoly=null;
  var ids=quadrasAtivas();
  for(var k=0;k<ids.length;k++){
    var id=ids[k], latlngs=QGEO[id], d=data[id]||{}, dap=cDAP(d.plantio), st=estadioQuadra(id), ac=gC(d.cultura);
    if(isQuadraLab(id)){ renderQuadraLab(id); continue; } /* lab: marcador, não polígono */
    if(!latlngs || latlngs.length<3) continue;
    var dapStr=dap!==null?(dap>=0?dap+"d":"\u2013"+Math.abs(dap)+"d"):"";
    var hasAlert=quadraHasAlert(id);
    var isEd=(editMode && id===editId);

    /* Ordem de quem manda na cor: NDVI primeiro, sempre. Ali a cor É uma
       medida do satélite, e sobrepor estado de lançamento a ela seria trocar
       um dado por um andamento. Sem NDVI, manda a máscara de estado; sem o
       motor da máscara, a cor da cultura, como era. */
    var _zona=(ndviZonas && ndviMeans && ndviMeans[id]!=null), _mask=_zona?null:_mascaraEstilo(id,isEd);
    var _zc=_zona?_ndviColor(ndviMeans[id]):(_mask?_mask.cor:ac);
    /* Base sem o fator: o fator entra em _mascaraFill, um lugar só, de onde o
       controle e o realce do ponteiro leem o mesmo número. */
    var _zfoBase=_zona?0.62:(_mask?_mask.preenchimento:(isEd?0.18:0.26));
    var _borda=isEd?(_mask?_mask.cor:'#ffce00'):_zc;
    var poly=LF.polygon(latlngs,{className:'q-poly',color:_borda,weight:isEd?3:2,opacity:0.95,fillColor:_zc,fillOpacity:_zfoBase,interactive:(!drawMode && !ndviProbe && !scoutingModeActive && !(_measure&&_measure.mode==='draw') && !window._agDesenhoLivre)});
    /* O NDVI fica de fora do controle: ali a cor É medida do satélite, e ele
       já tem a opacidade dele no painel de índices. O que o controle mexe é a
       tinta que o app põe por cima do satélite. */
    poly._mfBase=_zfoBase; poly._mfMask=!_zona;
    poly.setStyle({fillOpacity:_mascaraFill(poly)});
    if(!_zona) _mascaraPolys.push(poly);
    (function(qid,zona){
      if(!drawMode){
        poly.on('click',function(ev){ if(typeof _labPick!=='undefined'&&_labPick&&ev&&ev.latlng){ labCliqueMapa(ev); return; } if(scoutingModeActive) return; /* modo observação: o toque é da NOTA, não abre a quadra */ if(_measure&&_measure.mode==='draw') return; /* marcando parcelas livres / medindo: o toque é do desenho */ if(window._agDesenhoLivre) return; if(editMode) selectQuadra(qid); else showD(qid); });
        /* O realce do ponteiro soma ao que já está pintado. Fixo em 0.38 ele
           CLAREAVA uma máscara de estado (0.50) em vez de destacá-la. */
        if(!editMode){ poly.on('mouseover',function(){this.setStyle({fillOpacity:zona?0.8:Math.min(0.82,_mascaraFill(this)+0.22),weight:3});}); poly.on('mouseout',function(){this.setStyle({fillOpacity:_mascaraFill(this),weight:2});}); }
      }
    })(id,_zona);
    poly.addTo(_qLayer);
    if(isEd) _editPoly=poly;

    var nEst=estudosAtivos(id).length, inner='';
    if(hasAlert) inner+='<div class="q-alert"></div>';
    inner+='<div class="q-dot" style="background:'+st.c+'"></div>';
    var _ncult=getCulturas(d).length;
    inner+='<div class="q-id">'+esc(quadraNome(id))+(_ncult>=2?'<span class="q-multi">+'+(_ncult-1)+'</span>':'')+'</div>';
    inner+='<div class="q-st" style="color:'+st.c+'">'+esc(st.s)+'</div>';
    if(dapStr) inner+='<div class="q-dap">'+dapStr+'</div>';
    if(nEst>0){ var bc=hasAlert?'#ff5252':'#1e3a1e', bb=hasAlert?'#ff8a80':'#5a8a5a'; inner+='<div class="q-badge" style="background:'+bc+';border:1px solid '+bb+'">'+nEst+'</div>'; }
    if(ndviMeans && ndviMeans[id]!=null) inner+='<div class="q-ndvi">'+ndviMeans[id].toFixed(2)+'</div>';
    var icon=LF.divIcon({className:'q-label',html:'<div class="q-lblbox">'+inner+'</div>',iconSize:[0,0],iconAnchor:[0,0]});
    LF.marker(polyCentroid(latlngs),{icon:icon,interactive:false,keyboard:false}).addTo(_qLayer);
  }
  if(editMode) drawVertexHandles();
  if(typeof renderNotas==='function') renderNotas();
  try{ renderCroquis(); }catch(e){}
  setTimeout(_labRotulosDesempatar,0);
  if(_map && !_map.__labRotulos){ _map.__labRotulos=true; _map.on('zoomend', function(){ setTimeout(_labRotulosDesempatar,0); }); }
}

/* ============ LEGEND: removida da UI. Os nomes ficam porque ainda são chamados ao desenhar o mapa. ============ */
function renderLeg(){}

/* ============ AGENDA ============ */
/* HOJE E AGENDA, UMA TELA SÓ.
   Eram dois botões na barra para a mesma pergunta ("o que tenho para fazer"):
   o Hoje mostrava a semana e o dia, e a Agenda o mês e a lista. Agora o botão
   Agenda abre no Hoje, e Calendário e Lista são abas da mesma tela. Por baixo
   continuam dois quadros (#todayPnl e #agendaPanel) dentro do #todayOvl; só um
   aparece por vez, com o mesmo cabeçalho. Tocar no botão com a tela aberta fecha. */
function toggleAgenda(){
  var o=document.getElementById("todayOvl");
  if(o && o.classList.contains("open")){ closeToday(); return; }
  openToday();
}
/* Calendário ou Lista, dentro da tela da Agenda. */
function _agAbrirQuadro(){
  agO=true;
  var o=document.getElementById("todayOvl"), p=document.getElementById("agendaPanel");
  if(o){ o.classList.add("open"); o.classList.add("ag-quadro"); }
  if(p) p.classList.add("open");
  renderAgenda();
  if(window.agNavegacao)window.agNavegacao(o,1,closeToday,true);
  try{ if(o) o.scrollTop=0; }catch(e){}
}
/* O cabeçalho das três abas: título, data, fechar e as abas. */
function _agCabecaHtml(tela){
  var h='<div class="today-head ag-cabeca" style="position:relative">';
  h+='<button class="panel-x-tr" onclick="closeToday()" aria-label="Fechar a agenda" title="Fechar">✕</button>';
  h+='<div class="today-title">Agenda</div>';
  h+='<div class="today-date">'+_agFormatDateTime(Date.now(),{weekday:'long',day:'numeric',month:'long'})+'</div>';
  if(tela==='hoje') h+=_hojeClimaHtml();
  var abas=[['hoje','Hoje','openToday()']];
  if(window.AgendaCore) abas.push(['mes','Calendário',"agSetModo('mes')"]);
  abas.push(['lista','Lista',"agSetModo('lista')"]);
  h+='<div class="ag-modo" role="group" aria-label="Como ver a agenda">'+abas.map(function(a){
    var on=(a[0]===tela);
    return '<button type="button" class="'+(on?'on':'')+'" aria-pressed="'+on+'" onclick="'+a[2]+'">'+a[1]+'</button>';
  }).join('')+'</div>';
  return h+'</div>';
}
/* A AGENDA EM CALENDÁRIO.
   Pedido de uso: "seria legal a agenda mostrar um calendário e uma bolinha nos
   dias, parece mais fácil de ver". A lista respondia "o que vem aí", em fila; a
   folhinha responde "como está o meu mês" — três avaliações na mesma semana,
   uma aplicação esquecida no dia 2, um fim de semana livre.
   O calendário abre primeiro. A lista de sempre continua a um toque, para quem
   prefere ler em fila, e a escolha fica guardada no aparelho.
   As contas — a grade, as bolinhas de cada dia, os atrasados — moram no
   AgendaCore, que é a mesma régua do painel HOJE: o número de lá e a bolinha
   daqui não podem discordar. */
var agModo=null, agMesVisto=null, agDiaSel=null;
function _agModo(){
  if(!agModo){
    var m=null; try{ m=localStorage.getItem('agracta-agenda-modo'); }catch(e){}
    agModo=(m==='lista')?'lista':'mes';
  }
  return agModo;
}
function agSetModo(m){
  agModo=(m==='lista')?'lista':'mes';
  try{ localStorage.setItem('agracta-agenda-modo',agModo); }catch(e){}
  /* Abrir o calendário pela aba é abrir no mês de hoje: o dia escolhido da
     última vez era a pergunta de antes. */
  if(agModo==='mes'){ agMesVisto=null; agDiaSel=null; }
  _agAbrirQuadro();
}
/* O QUE ENTRA NO CALENDÁRIO.
   O que falta vem do collectTodayEvents, sem limite de janela — a mesma fonte do
   painel HOJE e do selo do botão, então os três contam igual. O que já foi feito
   entra no dia em que FOI FEITO: aplicação pela data em que foi registrada, não
   pela planejada (a chuva que atrasou três dias aparece no dia em que se
   aplicou), e avaliação concluída pela data dela. Só estudos ativos: o
   finalizado saiu da agenda inteira, e não volta pelo calendário. */
function agCalItens(incluirDispensados){
  var out=[];
  collectTodayEvents(Infinity, incluirDispensados).forEach(function(e){
    out.push({iso:fDIso(e.ev.date), tipo:(e.ev.type==='apl'?'apl':'av'), feito:false,
              qid:e.qid, study:e.study, ev:e.ev, diff:e.diff, dispensado:e.dispensado});
  });
  Object.keys(data).forEach(function(qid){
    estudosAtivos(qid).forEach(function(st){
      st=normalizeStudy(st);
      (st.aplicacoes||[]).map(function(ap){ return {ap:ap, d:String((ap&&ap.data)||'').slice(0,10)}; })
        .filter(function(x){ return /^\d{4}-\d{2}-\d{2}$/.test(x.d); })
        .sort(function(a,b){ return a.d<b.d?-1:(a.d>b.d?1:0); })
        .forEach(function(x,i){ out.push({iso:x.d, tipo:'apl', feito:true, qid:qid, study:st, ap:x.ap, idx:i+1}); });
      studyEventsV2(st).forEach(function(ev){
        if(ev.type==='eval' && ev.realizada)
          out.push({iso:fDIso(ev.date), tipo:'av', feito:true, qid:qid, study:st, ev:ev});
      });
    });
  });
  /* Acompanhamento da cultura: a próxima visita (pendente) e as feitas do ciclo. */
  var _AC=_acompCore();
  /* Todas as quadras, como os eventos dos estudos acima — não só o local aberto no mapa. */
  if(_AC) Object.keys(data).forEach(function(qid){
    if(qid==='__config') return;
    var d=data[qid]||{}; if(!d.acomp||(typeof isQuadraLab==='function'&&isQuadraLab(qid))) return;
    var pIso=_plantioIsoQ(d.plantio); if(!pIso) return;
    _AC.doCiclo(d.acomp,d.cultura,pIso).forEach(function(r){ out.push({iso:r.data, tipo:'acomp', feito:true, qid:qid, reg:r}); });
    var px=acompProximaVisita(qid);
    if(px) out.push({iso:px, tipo:'acomp', feito:false, qid:qid, diff:_AC.dias(todayISO(),px)});
  });
  return out;
}
/* Como um item se diz numa linha: "Aplicação 2/3", "Avaliação 1 — Severidade",
   "Aplicação 1 registrada às 08:10". */
function _agCalRotulo(it, comQuadra){
  var t;
  if(it.tipo==='acomp'){
    t=it.feito?('BBCH '+((it.reg&&it.reg.bbch)||'')+' registrado'):'Acompanhamento da cultura (BBCH)';
  }else if(it.tipo==='apl'){
    t=it.feito?('Aplicação '+(it.idx||'')+' registrada'+((it.ap&&it.ap.hora)?(' às '+it.ap.hora):''))
              :('Aplicação '+it.ev.idx+'/'+it.ev.total);
  }else{
    t='Avaliação '+((it.ev&&it.ev.idx)||'')+(it.feito?' concluída':'')+((it.ev&&it.ev.tipo)?(' — '+it.ev.tipo):'');
  }
  t=t.replace(/\s+/g,' ');   /* sem número conhecido, não sobra espaço duplo */
  return comQuadra?(t+' em '+quadraNome(it.qid)):t;
}
function _agRelativo(iso,hoje){
  var A=window.AgendaCore, n=A?A.diasEntre(hoje,iso):null;
  if(n===null) return '';
  if(n===0) return 'hoje';
  if(n===1) return 'amanhã';
  if(n===-1) return 'ontem';
  return n>0?('em '+n+' dias'):('há '+(-n)+' dias');
}
/* Os dois botões de faxina. Botão que não tem o que limpar é botão que só
   ensina a desconfiar do app — por isso cada um só aparece quando tem número. */
function _agAcoesHtml(){
  var _nDisp=_agTotalDispensados();
  /* `allUpcomingEvents` sem o segundo argumento JÁ exclui os dispensados. */
  var _pend30=allUpcomingEvents(30).length;
  if(!_pend30 && !_nDisp) return '';
  var h='<div class="ag-acoes">';
  if(_pend30) h+='<button class="ag-acao" onclick="agLimparTudo()">Limpar lembretes dos próximos 30 dias ('+_pend30+')</button>';
  if(_nDisp) h+='<button class="ag-acao ag-acao-alt" onclick="agToggleDispensados()">'+(agVerDispensados?'Ocultar':'Ver')+' dispensados ('+_nDisp+')</button>';
  return h+'</div>';
}
/* Um compromisso pendente, do jeito que a agenda sempre mostrou: quadra, prazo,
   estudo, tipo — e o × de dispensar o lembrete. */
function _agItemHtml(e,cls){
  var typeLabel = e.event.type==='apl' ? ('Aplicação '+e.event.idx+'/'+e.event.total) : ('Avaliação '+e.event.idx);
  var dateLabel = fD(e.event.date);
  if(e.diff===0)dateLabel='Hoje';
  else if(e.diff===1)dateLabel='Amanhã';
  else if(e.diff===-1)dateLabel='Ontem';
  else if(e.diff<0)dateLabel='há '+Math.abs(e.diff)+'d';
  else dateLabel='em '+e.diff+'d';
  var color = e.diff<=0?'#ff5252':(e.diff<=3?'#ffb74d':'#64b5f6');
  /* id com aspas ("A'2") quebrava o onclick: escapa para JS e depois para o atributo */
  var _k=esc(_avCroquiEscJs(_agEvKey(e.event))), _sid=esc(_avCroquiEscJs(e.study.id)), _q=esc(_avCroquiEscJs(e.qid));
  var _btn = e.dispensado
    ? '<button class="ag-x ag-x-volta" title="Trazer o lembrete de volta" onclick="event.stopPropagation();agRestaurar(\''+_q+'\',\''+_sid+'\',\''+_k+'\')">&#8630;</button>'
    : '<button class="ag-x" title="Dispensar o lembrete (o evento segue pendente)" onclick="event.stopPropagation();agDispensar(\''+_q+'\',\''+_sid+'\',\''+_k+'\',\''+typeLabel+'\')">&times;</button>';
  var gh='<div class="ag-item '+cls+(e.dispensado?' ag-dispensado':'')+'" onclick="closeAgendaAndOpen(\''+_q+'\',\''+_sid+'\',\''+esc(_avCroquiEscJs(e.event.type==='eval'?e.event.id||'':''))+'\')">';
  gh+='<div class="ag-item-top"><span class="ag-item-qid">'+esc(quadraNome(e.qid))+'</span><span class="ag-item-date" style="color:'+color+'">'+dateLabel+'</span>'+_btn+'</div>';
  /* Só a quadra não dizia de qual estudo era a "Avaliação 2" quando dois estudos
     dividem a quadra, e o nome vinha vazio em estudo criado só com código. */
  var _agNm=[e.study.codigo,e.study.nome].filter(function(x){return String(x||'').trim();}).join(' · ');
  gh+='<div class="ag-item-name">'+esc(_agNm||'(estudo sem código)')+'</div>';
  var _fer=(window.AgendaCore&&AgendaCore.diaSemExpediente)?AgendaCore.diaSemExpediente((e.event.date instanceof Date)?fDIso(e.event.date):String(e.event.date||'').slice(0,10)):'';
  gh+='<div class="ag-item-type">'+typeLabel+' · '+fD(e.event.date)+(_fer?' <span class="ag-feriado">· '+esc(_fer)+'</span>':'')+'</div>';
  gh+='</div>';
  return gh;
}
/* O que já foi feito: sem prazo e sem ×, porque não há lembrete a dispensar.
   Toque abre o estudo — é lá que o registro mora. */
function _agAcompHtml(it){
  var _q=esc(_avCroquiEscJs(it.qid)), d=data[it.qid]||{};
  var cls=it.feito?' ag-feito':(it.diff<0?' overdue':(it.diff===0?' today':(it.diff<=3?' soon':'')));
  var quando=it.feito?'<span class="ag-item-date ag-feito-sel">✓ feito</span>':
    '<span class="ag-item-date">'+(it.diff<0?('atrasada '+(-it.diff)+'d'):(it.diff===0?'hoje':(it.diff===1?'amanhã':('em '+it.diff+'d'))))+'</span>';
  return '<div class="ag-item ag-acomp'+cls+'" onclick="'+(it.feito?'closeAgendaAndOpen(\''+_q+'\',\'\',\'\')':'agAbrirAcomp(\''+_q+'\')')+'">'+
    '<div class="ag-item-top"><span class="ag-item-qid">'+esc(quadraNome(it.qid))+'</span>'+quando+'</div>'+
    '<div class="ag-item-name">'+esc([d.cultura,d.cultivar].filter(Boolean).join(' · ')||'Cultura da quadra')+'</div>'+
    '<div class="ag-item-type">'+esc(_agCalRotulo(it))+(it.feito&&it.reg&&it.reg.user?' · '+esc(it.reg.user):'')+'</div></div>';
}
function agAbrirAcomp(qid){
  agO=false; var p=document.getElementById("agendaPanel"); if(p) p.classList.remove("open");
  try{ closeToday(); }catch(e){}
  acompAbrirRegistro(qid);
}
function _agFeitoHtml(it){
  if(it.tipo==='acomp') return _agAcompHtml(it);
  var _q=esc(_avCroquiEscJs(it.qid)), _sid=esc(_avCroquiEscJs(it.study.id));
  return '<div class="ag-item ag-feito" onclick="closeAgendaAndOpen(\''+_q+'\',\''+_sid+'\',\'\')">'+
    '<div class="ag-item-top"><span class="ag-item-qid">'+esc(quadraNome(it.qid))+'</span><span class="ag-item-date ag-feito-sel">✓ feito</span></div>'+
    '<div class="ag-item-name">'+esc(it.study.nome||it.study.codigo||'')+'</div>'+
    '<div class="ag-item-type">'+esc(_agCalRotulo(it))+'</div></div>';
}
function _agCalItemHtml(it){
  if(it.tipo==='acomp') return _agAcompHtml(it);
  if(it.feito) return _agFeitoHtml(it);
  var cls=it.diff<0?'overdue':(it.diff===0?'today':(it.diff<=3?'soon':''));
  return _agItemHtml({qid:it.qid, study:it.study, event:it.ev, diff:it.diff, dispensado:it.dispensado}, cls);
}
function renderAgenda(){
  var pnl=document.getElementById("agendaPanel");
  /* Fechada, não há o que desenhar: dispensar no HOJE, finalizar um estudo e
     cada gravação pedem renderAgenda(), e o calendário varre todos os estudos.
     Quem abre (toggleAgenda, abrirAgendaNoDia) desenha na hora de abrir. */
  if(!pnl || !pnl.classList.contains('open')) return;
  /* Sem o motor do calendário (arquivo que não carregou), a agenda volta a ser
     a lista — que sempre funcionou sem ele. Nunca uma tela em branco. */
  var modo=window.AgendaCore?_agModo():'lista';
  var h=_agCabecaHtml(modo);
  h+=(modo==='mes')?_agMesHtml():_agListaHtml();
  pnl.innerHTML=h;
}
/* A lista de sempre: 30 dias, agrupados por urgência. */
function _agListaHtml(){
  var events=allUpcomingEvents(30, agVerDispensados);
  var groups={overdue:[],today:[],soon:[],week:[],month:[]};
  events.forEach(function(e){
    if(e.diff<0)groups.overdue.push(e);
    else if(e.diff===0)groups.today.push(e);
    else if(e.diff<=3)groups.soon.push(e);
    else if(e.diff<=7)groups.week.push(e);
    else groups.month.push(e);
  });
  var _nDisp=_agTotalDispensados();
  var h=_agAcoesHtml();
  function renderGroup(title,arr,cls){
    if(!arr.length)return "";
    var gh='<div class="ag-group"><div class="today-section-title">'+title+' ('+arr.length+')</div>';
    arr.forEach(function(e){ gh+=_agItemHtml(e,cls); });
    return gh+'</div>';
  }
  h+=renderGroup('Atrasados',groups.overdue,'overdue');
  h+=renderGroup('Hoje',groups.today,'today');
  h+=renderGroup('Próximos 3 dias',groups.soon,'soon');
  h+=renderGroup('Esta semana',groups.week,'');
  h+=renderGroup('Próximos 30 dias',groups.month,'');
  if(!events.length)h+='<div class="ag-empty">'+(_nDisp&&!agVerDispensados?'Nenhum lembrete ativo.<br>Há '+_nDisp+' dispensado'+(_nDisp>1?'s':'')+' — use o botão acima para ver.':'Nenhum evento programado.<br>Adicione estudos nas quadras para visualizar aqui.')+'</div>';
  return h;
}
/* O mês na folhinha. Embaixo da grade, o que cai no dia escolhido — ou, sem dia
   escolhido, o mês inteiro, dia a dia. */
function _agMesHtml(){
  var A=window.AgendaCore, hoje=todayISO();
  var itens=agCalItens(agVerDispensados);
  var dias=A.porDia(itens,hoje), atr=A.atrasados(itens,hoje), mh=A.mesDe(hoje);
  if(!agMesVisto){ agMesVisto=mh; agDiaSel=hoje; }
  var g=A.grade(agMesVisto.ano,agMesVisto.mes,hoje);
  var noMesDeHoje=!!(mh && agMesVisto.ano===mh.ano && agMesVisto.mes===mh.mes);
  var h='<div class="agc">';
  h+='<div class="agc-nav">'+
     '<button type="button" class="agc-seta" onclick="agMes(-1)" aria-label="Mês anterior">‹</button>'+
     '<div class="agc-mes" aria-live="polite">'+esc(g.rotulo)+'</div>'+
     '<button type="button" class="agc-seta" onclick="agMes(1)" aria-label="Próximo mês">›</button>'+
     ((!noMesDeHoje||agDiaSel!==hoje)?'<button type="button" class="agc-hoje" onclick="agMesHoje()">Hoje</button>':'')+
     '</div>';
  /* Atrasado de mês passado não aparece na grade deste mês — e é justamente o
     que mais pede ação. Fica sempre a um toque, em qualquer mês. */
  if(atr.length) h+='<button type="button" class="agc-atr'+(agDiaSel==='atrasados'?' on':'')+'" onclick="agDia(\'atrasados\')">'+
     '<i class="agc-pt atrasado"></i>'+atr.length+' atrasado'+(atr.length>1?'s':'')+(agDiaSel==='atrasados'?'':' — ver')+'</button>';
  h+='<div class="agc-grade" role="grid" aria-label="'+esc(g.rotulo)+'">';
  h+='<div class="agc-sem agc-cab" role="row">'+A.INICIAIS.map(function(l){ return '<span role="columnheader">'+l+'</span>'; }).join('')+'</div>';
  g.semanas.forEach(function(sem){
    h+='<div class="agc-sem" role="row">';
    sem.forEach(function(c){
      var info=dias[c.iso], pts=info?info.pontos:[], sel=(c.iso===agDiaSel);
      var cls='agc-dia'+(c.doMes?'':' fora')+(c.hoje?' hoje':'')+(c.passado?' passado':'')+(sel?' sel':'');
      var _fer=A.feriado?A.feriado(c.iso):'';
      if(_fer) cls+=' feriado';
      var falar=A.rotuloDia(c.iso)+(_fer?' — '+_fer:'')+(c.hoje?' (hoje)':'')+': '+(info?_agDiaConta(info):'nada marcado');
      h+='<button type="button" role="gridcell" class="'+cls+'"'+(_fer?' title="'+esc(_fer)+'"':'')+' onclick="agDia(\''+c.iso+'\')" aria-label="'+esc(falar)+'"'+
         (sel?' aria-selected="true"':'')+'><span class="agc-n">'+c.dia+'</span><span class="agc-pts">'+
         pts.map(function(p){ return '<i class="agc-pt '+p+'"></i>'; }).join('')+'</span></button>';
    });
    h+='</div>';
  });
  h+='</div>';
  h+='<div class="agc-leg" aria-hidden="true"><span><i class="agc-pt apl"></i>aplicação</span><span><i class="agc-pt av"></i>avaliação</span>'+(itens.some(function(x){return x.tipo==='acomp';})?'<span><i class="agc-pt acomp"></i>BBCH da quadra</span>':'')+
     '<span><i class="agc-pt atrasado"></i>atrasado</span><span><i class="agc-pt feito"></i>feito</span></div>';
  h+=_agDetalheHtml(itens,dias,atr,hoje);
  h+='</div>';
  /* A faxina vem por último no calendário: é a ação mais rara, e apagar
     lembrete não deveria ser a primeira coisa debaixo do polegar. */
  h+=_agAcoesHtml();
  return h;
}
/* "2 pendentes, 1 atrasado, 1 feito" — o que o leitor de tela diz de cada dia. */
function _agDiaConta(info){
  var p=[];
  if(info.pendentes) p.push(info.pendentes+' pendente'+(info.pendentes>1?'s':''));
  if(info.atrasados) p.push(info.atrasados+' atrasado'+(info.atrasados>1?'s':''));
  if(info.feitos) p.push(info.feitos+' feito'+(info.feitos>1?'s':''));
  return p.join(', ')||'nada marcado';
}
function _agDetalheHtml(itens,dias,atr,hoje){
  var A=window.AgendaCore, h='<div class="agc-det">';
  if(agDiaSel==='atrasados'){
    h+='<div class="agc-det-t">Atrasados <span>· do mais antigo ao mais novo</span></div>';
    if(!atr.length) h+='<div class="ag-empty">Nenhum atrasado.</div>';
    atr.forEach(function(it){ h+=_agCalItemHtml(it); });
    return h+'</div>';
  }
  if(agDiaSel && A.valida(agDiaSel)){
    var info=dias[agDiaSel], rel=_agRelativo(agDiaSel,hoje);
    h+='<div class="agc-det-t">'+esc(A.rotuloDia(agDiaSel))+(rel?(' <span>· '+esc(rel)+'</span>'):'')+'</div>';
    if(info && info.itens.length){
      info.itens.forEach(function(it){ h+=_agCalItemHtml(it); });
    }else if(!itens.length){
      h+='<div class="ag-empty">Nenhum compromisso nos estudos ativos.<br>As aplicações e avaliações dos estudos aparecem aqui.</div>';
    }else{
      h+='<div class="ag-empty">Nada marcado '+(agDiaSel===hoje?'para hoje':'neste dia')+'.</div>';
      var prox=null;
      itens.forEach(function(it){ if(!it.feito && it.iso>agDiaSel && (!prox || it.iso<prox.iso)) prox=it; });
      if(prox) h+='<button type="button" class="agc-prox" onclick="agDia(\''+prox.iso+'\')">Próximo: '+
        esc(_agCalRotulo(prox,true))+' · '+esc(A.rotuloDia(prox.iso))+' ›</button>';
    }
    return h+'</div>';
  }
  var chave=agMesVisto.ano+'-'+String(agMesVisto.mes).padStart(2,'0');
  var doMes=Object.keys(dias).filter(function(k){ return k.slice(0,7)===chave; }).sort();
  var n=doMes.reduce(function(s,k){ return s+dias[k].itens.length; },0);
  h+='<div class="agc-det-t">Neste mês'+(n?(' <span>· '+n+' '+(n>1?'compromissos':'compromisso')+'</span>'):'')+'</div>';
  if(!doMes.length) h+='<div class="ag-empty">Nada marcado neste mês.</div>';
  doMes.forEach(function(k){
    h+='<div class="agc-det-dia">'+esc(A.rotuloDia(k))+'</div>';
    dias[k].itens.forEach(function(it){ h+=_agCalItemHtml(it); });
  });
  return h+'</div>';
}
function agMes(delta){
  var A=window.AgendaCore; if(!A) return;
  var base=agMesVisto||A.mesDe(todayISO());
  agMesVisto=A.mesVizinho(base.ano,base.mes,delta);
  /* Mês novo, nenhum dia escolhido: embaixo aparece o mês inteiro. */
  agDiaSel=null;
  renderAgenda();
}
function agMesHoje(){
  var A=window.AgendaCore; if(!A) return;
  var hoje=todayISO();
  agMesVisto=A.mesDe(hoje); agDiaSel=hoje;
  renderAgenda();
}
function agDia(iso){
  var A=window.AgendaCore; if(!A) return;
  if(iso==='atrasados'){ agDiaSel=(agDiaSel==='atrasados')?null:'atrasados'; renderAgenda(); return; }
  if(!A.valida(iso)) return;
  /* Tocar de novo no dia escolhido devolve o mês inteiro. Dia de outro mês
     (as pontas cinzas da grade) leva a grade para aquele mês. */
  if(agDiaSel===iso){ agDiaSel=null; renderAgenda(); return; }
  agDiaSel=iso; agMesVisto=A.mesDe(iso);
  renderAgenda();
}
/* Abre a agenda já no dia pedido — é por aqui que o painel HOJE (a faixa da
   semana, o "próximo") leva para o calendário. */
function abrirAgendaNoDia(iso){
  var A=window.AgendaCore;
  if(A && A.valida(iso)){ agMesVisto=A.mesDe(iso); agDiaSel=iso; agModo='mes'; }
  _agAbrirQuadro();
}
function closeAgendaAndOpen(qid,sid,avid){
  agO=false;
  var _p=document.getElementById("agendaPanel"); if(_p) _p.classList.remove("open");
  closeToday();
  if(avid)quickRegisterAvaliacao(qid,sid,'',avid);
  else if(sid)openStudyDetail(qid,sid);
  else showD(qid);
}
function updateAgendaBadge(){
  var events=allUpcomingEvents(7);
  var urgent=events.filter(function(e){return e.diff<=2}).length;
  /* visita semanal de BBCH das quadras acompanhadas, na mesma regra (até 2 dias) */
  urgent+=_acompVisitasAte(2).length;
  var badge=document.getElementById("agendaBadge");
  if(!badge) return;
  badge.textContent = urgent>0 ? String(urgent) : '';
  badge.style.display = urgent>0 ? 'inline-block' : 'none';
}

/* ============ DETAIL PANEL ============ */
/* ===== NDVI / NDRE / GNDVI (Sentinel-2 via proxy local) ===== */
var NDVI_PROXY=(location.hostname==='localhost'||location.hostname==='127.0.0.1')?'http://localhost:8799':'https://ndvi-iracemapolis.onrender.com';
var SOLO_PROXY=NDVI_PROXY;              /* mesmo proxy do NDVI/clima, como CLIMA_PROXY; o resto do solo está em modulos/solo.js */
/* O proxy (NDVI, clima, solo) só atende membro ativo do Agracta: cada pedido leva o
   token de login do Firebase e o servidor confere — antes, qualquer pessoa com o
   endereço gastava a cota do Sentinel e as chaves da Ecowitt. Sem login (sessão
   local), o pedido sai sem token e o proxy decide. Se o token venceu no caminho
   (401), renova uma vez e repete. /health e a legenda do solo são abertos. */
function proxyFetch(url,opts){
  function token(forcar){
    try{ if(typeof window.agractaTokenLogin==='function') return Promise.resolve(window.agractaTokenLogin(!!forcar)).catch(function(){ return null; }); }catch(e){}
    return Promise.resolve(null);
  }
  function pedir(tk){
    var o={},k,h={},hs=(opts&&opts.headers)||{};
    for(k in (opts||{})) o[k]=opts[k];
    if(tk){ for(k in hs) h[k]=hs[k]; h.Authorization='Bearer '+tk; o.headers=h; }
    return fetch(url,o);
  }
  return token(false).then(function(tk){
    return pedir(tk).then(function(r){
      if(!r||r.status!==401||!tk) return r;
      return token(true).then(function(novo){ return (novo&&novo!==tk)?pedir(novo):r; });
    });
  });
}
var ndviIndex=null, ndviDate=null, ndviOverlay=null, ndviOpacity=0.78, ndviClip=true, ndviMeans=null, ndviZonas=false;
var _ndviAutoLatest=false,_ndviDatesSeq=0,_ndviImageSeq=0;
function _lerpColor(a,b,t){ function h(s,i){return parseInt(s.substr(i,2),16);} function c(x){x=Math.max(0,Math.min(255,Math.round(x)));return (x<16?'0':'')+x.toString(16);} return '#'+c(h(a,1)+(h(b,1)-h(a,1))*t)+c(h(a,3)+(h(b,3)-h(a,3))*t)+c(h(a,5)+(h(b,5)-h(a,5))*t); }
function _ndviColor(v){ if(v==null||isNaN(v)) return '#9e9e9e'; var s=[[0.15,'#d73027'],[0.3,'#fc8d59'],[0.45,'#fee08b'],[0.6,'#d9ef8b'],[0.75,'#91cf60'],[0.85,'#1a9850']]; if(v<=s[0][0])return s[0][1]; if(v>=s[s.length-1][0])return s[s.length-1][1]; for(var i=1;i<s.length;i++){ if(v<=s[i][0]) return _lerpColor(s[i-1][1],s[i][1],(v-s[i-1][0])/(s[i][0]-s[i-1][0])); } return s[s.length-1][1]; }
function ndviToggleZonas(){
  /* antes só recusava quando faltava a média; agora ela é calculada na hora — era isso que
     fazia o botão "colorir quadras por valor" parecer morto depois de carregar o índice */
  if(!ndviZonas && !ndviMeans){
    if(!ndviIndex||!ndviDate){ if(typeof _stxToast==='function')_stxToast('Carregue um índice (NDVI/NDRE…) primeiro'); return; }
    computeQuadraMeans(function(ok,msg){
      if(!ok){ if(typeof _stxToast==='function')_stxToast('Não deu para colorir: '+msg); return; }
      ndviZonas=true;
      if(ndviOverlay){ try{ ndviOverlay.setOpacity(0.12); }catch(e){} }
      render();
      if(document.getElementById('ndviPanel')&&document.getElementById('ndviPanel').style.display==='block') buildNdviPanel();
    });
    return;
  }
  ndviZonas=!ndviZonas; if(ndviOverlay){ try{ ndviOverlay.setOpacity(ndviZonas?0.12:ndviOpacity); }catch(e){} } render(); if(document.getElementById('ndviPanel')&&document.getElementById('ndviPanel').style.display==='block') buildNdviPanel(); }
/* NDVI usa sempre a área visível do mapa; o checkbox "Apenas quadras" liga/desliga o recorte. */
var _ndviMoveT=null;
function pointInRing(x,y,ring){ var inside=false,i,j;
  for(i=0,j=ring.length-1;i<ring.length;j=i++){ var xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];
    if(((yi>y)!=(yj>y)) && (x < (xj-xi)*(y-yi)/(yj-yi)+xi)) inside=!inside; } return inside; }
/* Largura ideal (px) p/ amostrar o bbox perto do nativo do Sentinel-2 (~10 m), com leve
   superamostragem p/ suavizar; teto = máx da Process API (2500). Evita subamostrar áreas grandes. */
function ndviPx(bb){
  try{
    var w=bb[0], s=bb[1], e=bb[2], n=bb[3], midLat=(s+n)/2;
    var mWidth=Math.abs(e-w)*111320*Math.cos(midLat*Math.PI/180);
    var px=Math.round(mWidth/10*1.6);
    return Math.max(1024, Math.min(2500, px||1024));
  }catch(_e){ return 1024; }
}
/* Média do índice por quadra — é o que alimenta o zonamento ("colorir quadras por valor")
   e o ranking. TODO caminho de erro aqui era silencioso (catch vazio, blob nulo), então o
   botão de zonamento simplesmente não fazia nada e o usuário não tinha como saber por quê. */
function computeQuadraMeans(cb){
  var panel=document.getElementById('ndviPanel'), seq=_ndviImageSeq, ix=ndviIndex, dataCena=ndviDate;
  function atual(){ return panel && panel.style.display==='block' && seq===_ndviImageSeq && ndviIndex===ix && ndviDate===dataCena; }
  if(!atual()) return;
  function falhou(msg){ if(!atual()) return; try{ ndviStatus(msg,'err'); }catch(e){} if(cb) cb(false,msg); }
  if(!ndviIndex||!ndviDate){ falhou('Carregue um índice (NDVI/NDRE…) antes de medir as quadras.'); return; }
  if(!quadrasAtivas().length){ falhou('Nenhuma quadra visível para medir.'); return; }
  var bb=ndviBBoxMedida();
  if(_bboxDegenerada(bb)){ falhou('Não foi possível definir a área das quadras para medir (mapa sem dimensão ou quadras sem contorno).'); return; }
  try{ ndviStatus('Medindo as quadras…','wait'); }catch(e){}
  var w=bb[0], s=bb[1], e=bb[2], n=bb[3];
  proxyFetch(NDVI_PROXY+'/index?index='+ndviIndex+'&date='+ndviDate+'&bbox='+bb.join(',')+'&width='+ndviPx(bb)+'&raw=1')
   .then(function(r){ if(!r.ok) return r.json().catch(function(){ return {}; }).then(function(j){ throw new Error((j&&j.error)||('o servidor NDVI respondeu '+r.status)); }); return r.blob(); })
   .then(function(blob){ if(!blob) throw new Error('resposta vazia do servidor NDVI');
     if(!atual()) return;
     var bu=URL.createObjectURL(blob), img=new Image();
     img.onerror=function(){ try{ URL.revokeObjectURL(bu); }catch(er){} falhou('Não foi possível ler a imagem bruta do índice.'); };
     img.onload=function(){
       if(!atual()){ URL.revokeObjectURL(bu); return; }
       try{
         var iw=img.naturalWidth, ih=img.naturalHeight;
         var cv=document.createElement('canvas'); cv.width=iw; cv.height=ih;
         var ctx=cv.getContext('2d'); ctx.drawImage(img,0,0);
         var data=ctx.getImageData(0,0,iw,ih).data, means={};
         quadrasAtivas().forEach(function(id){
           var pp=QGEO[id]; if(!pp||pp.length<3) return;
           var ring=pp.map(function(p){ return [ (p[1]-w)/(e-w)*iw, (n-p[0])/(n-s)*ih ]; });
           var minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9;
           ring.forEach(function(q){ minx=Math.min(minx,q[0]); maxx=Math.max(maxx,q[0]); miny=Math.min(miny,q[1]); maxy=Math.max(maxy,q[1]); });
           minx=Math.max(0,Math.floor(minx)); maxx=Math.min(iw-1,Math.ceil(maxx));
           miny=Math.max(0,Math.floor(miny)); maxy=Math.min(ih-1,Math.ceil(maxy));
           var sum=0,cnt=0;
           for(var y=miny;y<=maxy;y++){ for(var x=minx;x<=maxx;x++){
             if(!pointInRing(x+0.5,y+0.5,ring)) continue;
             var o=(y*iw+x)*4; if(data[o+3]<128) continue;
             sum+=data[o]; cnt++; } }
           if(cnt>0) means[id]=(sum/cnt/255)*2-1;
         });
         if(!Object.keys(means).length){ URL.revokeObjectURL(bu); falhou('Não foi possível medir nenhuma quadra nessa imagem (sem pixel válido — nuvem ou recorte fora da área?).'); return; }
         ndviMeans=means; renderNdviRank(); render();
         try{ ndviStatus(ndviIndex+' • '+ndviDate+' • '+Object.keys(means).length+' '+_nP(Object.keys(means).length,'quadra medida','quadras medidas'),'ok'); }catch(e){}
         URL.revokeObjectURL(bu);
         if(cb) cb(true,'');
         return;
       }catch(err){ URL.revokeObjectURL(bu); falhou('Falhei ao medir as quadras: '+(err&&err.message||err)); return; }
     };
     img.src=bu;
   }).catch(function(err){ falhou('Não foi possível medir as quadras: '+(err&&err.message||err)); });
}
function renderNdviRank(){
  var el=document.getElementById('ndviRank'); if(!el) return;
  if(!ndviMeans){ el.innerHTML=''; return; }
  var arr=Object.keys(ndviMeans).map(function(id){return {id:id,v:ndviMeans[id]};}).sort(function(a,b){return b.v-a.v;});
  el.innerHTML='<div class="ndvi-rank-title">RANKING '+(ndviIndex||'')+' &middot; '+(ndviDate||'')+'</div>'+
    arr.map(function(o){ return '<div class="ndvi-rank-row" onclick="if(typeof showD===\'function\')showD(\''+o.id+'\')"><span>'+esc(quadraNome(o.id))+'</span><b>'+o.v.toFixed(2)+'</b></div>'; }).join('');
}
function ndviSetClip(v){ ndviClip=!!v; ndviLoadImage(); }
/* Ao mover/zoom o mapa com um índice ativo, recarrega a camada para a nova área (debounce) */
function ndviOnMove(){ var p=document.getElementById('ndviPanel'); if(!(p && p.style.display==='block' && ndviIndex && ndviDate)) return; clearTimeout(_ndviMoveT); _ndviMoveT=setTimeout(function(){ ndviLoadImage(); }, 700); }
function stationBBox(){
  ensureQGEO(); var a=99,b=999,c=-99,d=-999;
  quadrasAtivas().forEach(function(id){ QGEO[id].forEach(function(p){ if(p[0]<a)a=p[0]; if(p[0]>c)c=p[0]; if(p[1]<b)b=p[1]; if(p[1]>d)d=p[1]; }); });
  var ml=(c-a)*0.06, mg=(d-b)*0.06;
  return [b-mg, a-ml, d+mg, c+ml]; /* w,s,e,n */
}
/* BBox usado pelo NDVI: 'quadras' = Plantec; 'view' = o que está visível no mapa (qualquer lugar, via GPS) */
function ndviBBox(){
  /* Cobre o que está VISÍVEL no mapa (como funcionava antes). Pra pegar quadras de borda, é só
     dar um zoom-out até elas aparecerem e recarregar o NDVI. (Cobrir tudo derrubava a qualidade.) */
  if(_map){
    var b=_map.getBounds(), w=b.getWest(), s=b.getSouth(), e=b.getEast(), n=b.getNorth();
    var cx=(w+e)/2, cy=(s+n)/2, maxSpan=0.25;
    if(e-w>maxSpan){ w=cx-maxSpan/2; e=cx+maxSpan/2; }
    if(n-s>maxSpan){ s=cy-maxSpan/2; n=cy+maxSpan/2; }
    return [w,s,e,n];
  }
  return stationBBox();
}
/* Para MEDIR as quadras a caixa tem que cobrir as quadras — não o pedaço visível do mapa.
   Com a bbox do viewport, quadra fora da tela caía fora da imagem, o anel de pixels dava
   vazio e ela ficava sem média (o zonamento não pintava). E se o mapa ainda não tem tamanho
   a bbox do viewport degenera num ponto (oeste=leste), o que fazia a conta dividir por zero
   e devolver NaN em silêncio. Medido: com a caixa das quadras, as 34 saem medidas. */
function ndviBBoxMedida(){
  try{ ensureQGEO(); }catch(e){}
  var w=1e9,s=1e9,e=-1e9,n=-1e9,achou=false;
  quadrasAtivas().forEach(function(id){
    var pp=(typeof QGEO!=='undefined')?QGEO[id]:null; if(!pp||pp.length<3) return;
    pp.forEach(function(pt){ achou=true; if(pt[1]<w)w=pt[1]; if(pt[1]>e)e=pt[1]; if(pt[0]<s)s=pt[0]; if(pt[0]>n)n=pt[0]; });
  });
  if(!achou) return ndviBBox();
  var mw=(e-w)*0.02||0.0005, mh=(n-s)*0.02||0.0005;   /* folga p/ não cortar a borda da quadra */
  w-=mw; e+=mw; s-=mh; n+=mh;
  var cx=(w+e)/2, cy=(s+n)/2, maxSpan=0.25;            /* mesmo teto do ndviBBox */
  if(e-w>maxSpan){ w=cx-maxSpan/2; e=cx+maxSpan/2; }
  if(n-s>maxSpan){ s=cy-maxSpan/2; n=cy+maxSpan/2; }
  return [w,s,e,n];
}
function _bboxDegenerada(bb){ return !bb || !(bb[2]-bb[0]>1e-9) || !(bb[3]-bb[1]>1e-9); }
function ndviStatus(msg, kind){ var el=document.getElementById('ndviStatus'); if(el){ el.textContent=msg||''; el.style.color=kind==='err'?'#ff8a80':(kind==='ok'?'#9ac49a':'#9ab39a'); } }
var ndviProbe=false, _gpsMarker=null, _gpsCircle=null, _gpsAutoStarted=false;
function quadraAt(lat,lng){ ensureQGEO(); var f=null;
  quadrasAtivas().forEach(function(id){ var pp=QGEO[id]; if(!pp||pp.length<3)return;
    var ring=pp.map(function(p){return [p[1],p[0]];}); if(pointInRing(lng,lat,ring)) f=id; }); return f; }
function ndviToggleProbe(){
  ndviProbe=!ndviProbe;
  if(_map){ _map.getContainer().style.cursor=ndviProbe?'crosshair':'';
    if(ndviProbe) _map.on('click',onProbeClick); else _map.off('click',onProbeClick); }
  buildNdviPanel(); render();
}
function onProbeClick(e){
  if(!ndviProbe) return;
  if(!ndviDate){ ndviStatus('Escolha uma data primeiro.','err'); return; }
  var lat=e.latlng.lat, lng=e.latlng.lng, q=quadraAt(lat,lng);
  var pop=LF.popup({className:'ndvi-pop',maxWidth:230}).setLatLng(e.latlng).setContent('<div class="ndvi-pop-b">Consultando…</div>').openOn(_map);
  proxyFetch(NDVI_PROXY+'/point?lat='+lat+'&lng='+lng+'&date='+ndviDate)
   .then(function(r){return r.json();}).then(function(d){
     if(d.error){ pop.setContent('<div class="ndvi-pop-b">Erro: '+esc(d.error)+'</div>'); return; }
     function row(l,v){ return '<div class="ndvi-pop-row"><span>'+l+'</span><b>'+(v==null?'—':(v>0?'+':'')+v.toFixed(2))+'</b></div>'; }
     pop.setContent('<div class="ndvi-pop-b"><div class="ndvi-pop-t">'+(q?('Quadra '+esc(q)):'fora das quadras')+' &middot; '+(d.date||ndviDate)+'</div>'+row('NDVI',d.ndvi)+row('NDRE',d.ndre)+row('GNDVI',d.gndvi)+row('NDMI',d.ndmi)+'</div>');
   }).catch(function(){ pop.setContent('<div class="ndvi-pop-b">Proxy desligado? Rode python3 ndvi-proxy.py</div>'); });
}
/* GPS de PRECISÃO: coleta vários sinais por alguns segundos e fica com o de MENOR erro
   (ignora leituras grosseiras > maxAcc; para cedo quando atinge 'target'). onUpd = cada melhora; onEnd = melhor (ou null). */
/* Por que o GPS "dava erro" mesmo com o aparelho localizando:

   1. LEITURA IMPRECISA ERA JOGADA FORA. `if(a>maxAcc) return;` descartava toda
      leitura acima de 80 m. Dentro do laboratório, sob copa fechada ou com o
      céu encoberto, TODAS as leituras vêm assim — e a função terminava com
      best=null, ou seja, "sem sinal", com o GPS funcionando o tempo todo.
      Agora a leitura ruim é GUARDADA (a precisão vai junto, no campo acc, e é
      ela que o auditor lê); maxAcc só decide se vale a pena continuar tentando.

   2. ERRO PASSAGEIRO MATAVA A TENTATIVA. O watchPosition dispara erro
      transitório (kCLErrorLocationUnknown no iPhone) e logo depois entrega uma
      posição boa. O código encerrava no primeiro erro. Agora só encerra na hora
      se for PERMISSÃO NEGADA (code 1) — o resto espera o cronômetro.

   3. A MENSAGEM NÃO DIZIA A CAUSA. "sem sinal" servia para permissão negada,
      para página sem HTTPS e para demora. São três consertos diferentes. */
function gpsBest(opts, onUpd, onEnd){
  opts=opts||{};
  var target=opts.target||10, maxWait=opts.maxWait||9000, maxAcc=opts.maxAcc||80;
  if(!navigator.geolocation){ if(onEnd)onEnd(null,'Este navegador não oferece GPS.'); return; }
  if(location.protocol==='file:'){ if(onEnd)onEnd(null,'Abrindo o arquivo direto (file://) o navegador bloqueia o GPS. Use o app instalado ou o endereço https.'); return; }
  var best=null, watch=null, timer=null, done=false, ultimoErro=null;
  function finish(reason){
    if(done)return; done=true;
    try{navigator.geolocation.clearWatch(watch);}catch(e){}
    clearTimeout(timer);
    if(onEnd)onEnd(best, best?null:(reason||ultimoErro||'sem posição a tempo'));
  }
  try{
    watch=navigator.geolocation.watchPosition(function(p){
      var a=(p.coords.accuracy==null?9999:p.coords.accuracy);
      /* guarda SEMPRE a melhor leitura, mesmo imprecisa — melhor um carimbo de
         ±150 m com a imprecisão declarada do que carimbo nenhum */
      if(!best || a<best.acc){ best={lat:p.coords.latitude,lng:p.coords.longitude,acc:a,ts:Date.now()}; if(onUpd)onUpd(best); }
      if(best.acc<=target) finish();               /* já está bom: para agora */
    }, function(err){
      var c=err&&err.code;
      if(c===1){ finish('Permissão de localização negada. Libere o acesso ao GPS para este site nos ajustes do aparelho.'); return; }
      ultimoErro = (c===2) ? 'O aparelho não conseguiu se localizar (sinal fraco). Tente a céu aberto.'
                 : (c===3) ? 'O GPS demorou mais que o esperado.'
                 : (err&&err.message)||null;
      /* erro passageiro: não encerra — a próxima leitura costuma vir boa */
    }, {enableHighAccuracy:true, timeout:maxWait, maximumAge:0});
  }catch(e){ finish('Falha ao iniciar o GPS: '+(e&&e.message||e)); return; }
  timer=setTimeout(function(){ finish(); }, maxWait+500);
  /* Sinal ruim mas existente: em vez de devolver nada, devolve o que tem.
     maxAcc deixa de ser filtro de descarte e vira só o alvo de qualidade. */
  void maxAcc;
}
/* Localização automática ao abrir: depois que o Local ativo serve como reserva,
   o GPS assume o centro do mapa. É uma navegação silenciosa: não deixa marcador
   nem círculo de precisão permanente sobre as quadras. A permissão é decisão do
   aparelho; se estiver negada ou sem sinal, o app continua no Local sem alerta. */
function autoLocateOnOpen(){
  if(_gpsAutoStarted||!navigator.geolocation) return;
  _gpsAutoStarted=true;
  setTimeout(function(){ try{ locateMe({automatic:true}); }catch(e){} },350);
}
function locateMe(opts){
  opts=opts||{};
  var automatic=!!opts.automatic;
  if(!navigator.geolocation){ if(!automatic) alert('GPS não disponível neste navegador.'); return; }
  if(!_map) initMap();
  /* A abertura automática só centraliza. O toque deliberado no botão GPS
     também mostra a bolinha azul de "você está aqui". */
  if(_gpsMarker){ try{ _map.removeLayer(_gpsMarker); }catch(e){} _gpsMarker=null; }
  if(_gpsCircle){ try{ _map.removeLayer(_gpsCircle); }catch(e){} _gpsCircle=null; }
  document.body.classList.toggle('gps-manual-visible',!automatic);
  var centered=false;
  function center(b, fim){
    _mapInitialLocalPending=false;
    var ll=[b.lat,b.lng];
    /* A primeira leitura abre logo no lugar; a leitura final reposiciona uma
       única vez caso o aparelho tenha refinado bastante a coordenada. */
    if(!centered || fim){ centered=true; try{ _map.setView(ll, Math.max(_map.getZoom()||16,17)); }catch(e){} }
    if(!automatic){
      if(_gpsMarker){try{_map.removeLayer(_gpsMarker);}catch(e2){}}
      _gpsMarker=LF.marker(ll,{icon:LF.divIcon({className:'gps-dot',html:'<div></div>',iconSize:[20,20],iconAnchor:[10,10]}),zIndexOffset:1400}).addTo(_map);
    }
    if(fim && !automatic && typeof _stxToast==='function') _stxToast('Mapa centralizado no seu GPS · precisão ±'+Math.round(b.acc)+' m');
    if(fim && ndviIndex && ndviDate){ setTimeout(function(){ try{ ndviLoadImage(); }catch(e){} }, 400); }
  }
  gpsBest({target:8, maxWait:9000, maxAcc:80}, function(b){ center(b,false); }, function(b,err){
    /* a mensagem agora vem pronta do gpsBest, dizendo a causa real */
    if(!b){ if(!automatic){document.body.classList.remove('gps-manual-visible');alert('GPS indisponível.\n\n'+(err||'Sem posição disponível.'));} return; }
    center(b,true);
  });
}
/* ===================== NAVEGAÇÃO GPS ATÉ UM PONTO (quadra / estudo / pin) ===================== */
var _navWatch=null,_navTarget=null,_navLine=null,_navTgtMarker=null,_navHeading=null,_navLabel='',_navOrient=null,_navCentered=false;
function _bearing(a,b){ var p1=a[0]*Math.PI/180,p2=b[0]*Math.PI/180,dl=(b[1]-a[1])*Math.PI/180; var y=Math.sin(dl)*Math.cos(p2),x=Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl); return (Math.atan2(y,x)*180/Math.PI+360)%360; }
function _cardinal(b){ return ['Norte','Nordeste','Leste','Sudeste','Sul','Sudoeste','Oeste','Noroeste'][Math.round((((b%360)+360)%360)/45)%8]; }
function _navCss(){ if(document.getElementById('navCss'))return; var s=document.createElement('style'); s.id='navCss';
  s.textContent='.nav-hud{position:fixed;top:46px;left:50%;transform:translateX(-50%);z-index:1600;background:rgba(12,18,15,.94);color:#eafaea;border:1px solid #2a4a2a;border-radius:14px;padding:10px 12px;box-shadow:0 8px 30px rgba(0,0,0,.5);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);width:min(92vw,360px);font-family:-apple-system,system-ui,sans-serif}'+
  '.nav-row{display:flex;align-items:center;gap:12px}'+
  '.nav-arrow{font-size:30px;line-height:1;color:var(--skin-royal);transition:transform .25s ease;flex:none;width:34px;text-align:center}'+
  '.nav-info{flex:1;min-width:0}.nav-dist{font-size:26px;font-weight:900;line-height:1;color:#eafaea}'+
  '.nav-dir{font-size:12px;color:#bfe6cd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
  '.nav-stop{flex:none;background:#3a1414;color:#ffb3a8;border:1px solid #7a2b22;border-radius:9px;padding:8px 12px;font-weight:800;cursor:pointer}'+
  '.nav-sub{font-size:11px;color:var(--text-2);margin-top:6px;text-align:center}'+
  '.nav-target .nav-tg{width:20px;height:20px;border-radius:50%;background:rgba(55,214,132,.3);border:3px solid #37d684;box-shadow:0 0 0 2px rgba(0,0,0,.35)}';
  document.head.appendChild(s); }
function navStartQuadra(id){ var c=(typeof quadraCenter==='function')?quadraCenter(id):null; if(!c){ alert('Esta quadra não tem geometria no mapa.'); return; } navStart(c[0],c[1],'Quadra '+quadraNome(id)); }
function navStart(lat,lng,label){
  if(!navigator.geolocation){ alert('GPS não disponível neste navegador.'); return; }
  if(!_map) initMap();
  navStop();
  document.body.classList.add('nav-gps-active');
  _navTarget=[lat,lng]; _navLabel=label||'destino'; _navCentered=false;
  try{ if(typeof closeDetail==='function') closeDetail(); }catch(e){}
  ['sdOvl','dOvl','eeOvl'].forEach(function(o){ var el=document.getElementById(o); if(el) el.classList.remove('open'); });
  _navCss();
  _navTgtMarker=LF.marker(_navTarget,{icon:LF.divIcon({className:'nav-target',html:'<div class="nav-tg"></div>',iconSize:[26,26],iconAnchor:[13,13]}),zIndexOffset:1500}).addTo(_map);
  _navHud(); _navInitHeading();
  try{ _navWatch=navigator.geolocation.watchPosition(_navOnPos, function(err){ var s=document.getElementById('navSub'); if(s) s.textContent=_gpsErroTexto(err); }, {enableHighAccuracy:true,maximumAge:1000,timeout:20000}); }catch(e){}
}
function _navHud(){ var h=document.getElementById('navHud'); if(!h){ h=document.createElement('div'); h.id='navHud'; h.className='nav-hud'; document.body.appendChild(h); }
  h.innerHTML='<div class="nav-row"><div class="nav-arrow" id="navArrow">&#9650;</div><div class="nav-info"><div class="nav-dist" id="navDist">— m</div><div class="nav-dir" id="navDir">'+esc(_navLabel)+'</div></div><button class="nav-stop" onclick="navStop()">Parar</button></div><div class="nav-sub" id="navSub">obtendo GPS…</div>'; }
function _navOnPos(p){
  if(!_navTarget) return;
  var me=[p.coords.latitude,p.coords.longitude], acc=(p.coords.accuracy!=null?p.coords.accuracy:null);
  if(_gpsMarker) _map.removeLayer(_gpsMarker);
  _gpsMarker=LF.marker(me,{icon:LF.divIcon({className:'gps-dot',html:'<div></div>',iconSize:[20,20],iconAnchor:[10,10]}),zIndexOffset:1400}).addTo(_map);
  if(_navLine) _map.removeLayer(_navLine);
  _navLine=LF.polyline([me,_navTarget],{color:'#37d684',weight:4,opacity:.9,dashArray:'2 9'}).addTo(_map);
  var dist=measureDistance(me,_navTarget), brg=_bearing(me,_navTarget);
  if(!_navCentered){ _navCentered=true; try{ _map.fitBounds(LF.latLngBounds([me,_navTarget]).pad(0.35)); }catch(e){} }
  var dEl=document.getElementById('navDist'),dirEl=document.getElementById('navDir'),arEl=document.getElementById('navArrow'),sub=document.getElementById('navSub');
  if(dEl){ dEl.textContent=(dist<1000?Math.round(dist)+' m':(dist/1000).toFixed(2)+' km'); dEl.style.color=(dist<=5?'#37d684':'#eafaea'); }
  if(dirEl) dirEl.textContent=_navLabel+' · '+_cardinal(brg)+' '+Math.round(brg)+'°';
  if(arEl) arEl.style.transform='rotate('+(brg-(_navHeading!=null?_navHeading:0))+'deg)';
  if(sub){ if(dist<=5) sub.textContent='✓ Você chegou! (±'+(acc!=null?Math.round(acc):'?')+' m)'; else sub.textContent=(_navHeading!=null?'Siga a seta':'Rumo (do Norte): '+_cardinal(brg))+' · ±'+(acc!=null?Math.round(acc):'?')+' m'; }
}
function _navInitHeading(){
  function onO(ev){ var hd=null; if(ev.webkitCompassHeading!=null) hd=ev.webkitCompassHeading; else if(ev.absolute===true && ev.alpha!=null) hd=(360-ev.alpha)%360; if(hd!=null) _navHeading=hd; }
  _navOrient=onO;
  try{
    if(typeof DeviceOrientationEvent!=='undefined' && typeof DeviceOrientationEvent.requestPermission==='function'){ DeviceOrientationEvent.requestPermission().then(function(st){ if(st==='granted') window.addEventListener('deviceorientation',onO,true); }).catch(function(){}); }
    else { window.addEventListener('deviceorientationabsolute',onO,true); window.addEventListener('deviceorientation',onO,true); }
  }catch(e){}
}

function navStop(){
  if(_navWatch!=null){ try{ navigator.geolocation.clearWatch(_navWatch); }catch(e){} _navWatch=null; }
  if(_navOrient){ try{ window.removeEventListener('deviceorientationabsolute',_navOrient,true); window.removeEventListener('deviceorientation',_navOrient,true); }catch(e){} _navOrient=null; }
  if(_navLine){ try{ _map.removeLayer(_navLine); }catch(e){} _navLine=null; }
  if(_navTgtMarker){ try{ _map.removeLayer(_navTgtMarker); }catch(e){} _navTgtMarker=null; }
  /* A bolinha azul representa posição AO VIVO durante a navegação. Ao parar,
     ela não pode virar um ponto permanente e parecer uma camada do mapa. */
  if(_gpsMarker){ try{ _map.removeLayer(_gpsMarker); }catch(e){} _gpsMarker=null; }
  if(_gpsCircle){ try{ _map.removeLayer(_gpsCircle); }catch(e){} _gpsCircle=null; }
  document.body.classList.remove('nav-gps-active');
  document.body.classList.remove('gps-manual-visible');
  _navHeading=null; _navTarget=null; _navCentered=false;
  var h=document.getElementById('navHud'); if(h) h.remove();
}


function deleteQuadraFromEdit(){
  if(!curE) return;
  var id=curE, nome=quadraNome(id);
  if(_quadraTemEstudo(id) && !_papelPermite('excluir')) return;
  requireDeletePassword('Excluir a quadra "'+nome+'" e todos os dados dela.', function(){
    safetyBackup('antes de excluir quadra '+nome);
    delete QGEO[id]; if(data[id]) delete data[id];
    ensureLocais(); delete QLOCAL[id]; if(QNOME) delete QNOME[id];
    _delQuadras[id]=_agoraTS(); saveDelTombs();
    _cloudAllowShrink=true;
    saveQLocal(); saveQNome();
    saveQGEO(); save();
    closeEdit();
    if(editId===id) editId=null;
    render();
    if(typeof buildEditPanel==='function') buildEditPanel();
    updateAgendaBadge();
  });
}

/* ===== NOTAS DE CAMPO (Scouting) ===== */
var NOTAS_CAMPO_KEY="iracema-notas-v1", DELN_KEY="iracema-deln-v1";
var NOTAS_CAMPO=null, _delNotas=null;
var scoutingModeActive=false;
var _currentNoteCoords=null;
var _tempPhotoBase64=null;

function loadNotas(){
  try{
    var s=localStorage.getItem(NOTAS_CAMPO_KEY);
    NOTAS_CAMPO=s?JSON.parse(s):[];
  }catch(e){ NOTAS_CAMPO=[]; }
  try{
    var d=localStorage.getItem(DELN_KEY);
    _delNotas=d?JSON.parse(d):{};
  }catch(e){ _delNotas={}; }
  if(!Array.isArray(NOTAS_CAMPO)) NOTAS_CAMPO=[];
  if(!_delNotas || typeof _delNotas!=='object') _delNotas={};
}

function saveNotas(){
  try{
    localStorage.setItem(NOTAS_CAMPO_KEY, JSON.stringify(NOTAS_CAMPO));
    localStorage.setItem(DELN_KEY, JSON.stringify(_delNotas));
  }catch(e){}
  if(typeof cloudSaveSoon==='function') cloudSaveSoon();
}

function ensureNotas(){
  if(!NOTAS_CAMPO || !_delNotas) loadNotas();
}

/* ---- Foto da observação: mora no aparelho (vendor/fotos-notas-core.js) ----
   A nota sincroniza só a etiqueta `fotoLocal:{nome, em}`; a imagem fica no
   IndexedDB deste aparelho e nunca vai para save() nem para a nuvem. Notas
   antigas, com a foto em base64 dentro do estado (ou chegando da coleção
   `media` do servidor), são migradas aqui: a foto é guardada no aparelho e só
   DEPOIS sai do estado. */
var _FOTO_NOTA={}, _fotosNotasPronto=false, _fotosNotasRodando=false, _fotosNotasBanco=null;
function _fotosNotasStore(){
  if(_fotosNotasBanco) return _fotosNotasBanco;
  try{ if(window.FotosNotasCore && window.indexedDB) _fotosNotasBanco=FotosNotasCore.criar(window.indexedDB); }catch(e){}
  return _fotosNotasBanco;
}
function _fotoNota(n){
  if(!n) return null;
  return (typeof n.foto==='string' && n.foto) ? n.foto : (_FOTO_NOTA[n.id]||null);
}
function _nomeFotoNota(n, tipo){
  var loc=null; try{ loc=(LOCAIS&&n.localId&&LOCAIS[n.localId])?LOCAIS[n.localId].nome:null; }catch(e){}
  var q=null; try{ q=n.quadraId?quadraNome(n.quadraId):null; }catch(e){}
  if(!window.FotosNotasCore) return 'Agracta_'+String(n.id||'foto')+'.jpg';
  return FotosNotasCore.nomeArquivo({local:loc, quadra:q, data:n.criadoEm, titulo:n.titulo, id:n.id, tipo:tipo});
}
function _fotoNotaGuardar(n, dataUrl){
  var st=_fotosNotasStore();
  if(!st) return Promise.reject(Error('este navegador não oferece armazenamento de fotos'));
  var meta={nome:_nomeFotoNota(n, FotosNotasCore.tipoDe(dataUrl)), em:new Date().toISOString()};
  return st.guardar(n.id, dataUrl, meta).then(function(){ _FOTO_NOTA[n.id]=dataUrl; return meta; });
}
/* Carrega as fotos do aparelho (uma vez) e migra o que ainda estiver no estado. */
function _fotosNotasVerificar(){
  if(_fotosNotasRodando) return;
  var st=_fotosNotasStore(); if(!st) return;
  ensureNotas();
  var pendentes=(NOTAS_CAMPO||[]).filter(function(n){ return n && typeof n.foto==='string' && n.foto; });
  var lixo=Object.keys(_FOTO_NOTA).filter(function(id){ return _delNotas && _delNotas[id]; });
  if(_fotosNotasPronto && !pendentes.length && !lixo.length) return;
  _fotosNotasRodando=true;
  var inicio=_fotosNotasPronto?Promise.resolve():st.todas().then(function(o){ Object.keys(o||{}).forEach(function(k){ _FOTO_NOTA[k]=o[k]; }); });
  inicio.then(function(){
    _fotosNotasPronto=true;
    var mudou=false;
    return pendentes.reduce(function(pr,n){
      return pr.then(function(){
        if(typeof n.foto!=='string' || !n.foto) return;
        var ja=_FOTO_NOTA[n.id];
        var passo=ja?Promise.resolve(n.fotoLocal||{nome:_nomeFotoNota(n, FotosNotasCore.tipoDe(ja)), em:new Date().toISOString()}):_fotoNotaGuardar(n, n.foto);
        return passo.then(function(meta){ if(!n.fotoLocal) n.fotoLocal=meta; delete n.foto; mudou=true; }, function(){ /* sem espaço: a foto fica no estado e tenta de novo depois */ });
      });
    }, Promise.resolve()).then(function(){
      Object.keys(_FOTO_NOTA).forEach(function(id){
        if(_delNotas && _delNotas[id]){ delete _FOTO_NOTA[id]; st.apagar(id).catch(function(){}); }
      });
      return mudou;
    });
  }).then(function(mudou){
    _fotosNotasRodando=false;
    if(mudou) saveNotas();
    try{ renderNotas(true); }catch(e){}
  }, function(){ _fotosNotasRodando=false; _fotosNotasPronto=true; });
}
function baixarFotoNota(noteId){
  ensureNotas();
  var n=(NOTAS_CAMPO||[]).find(function(x){ return x && x.id===noteId; });
  var foto=_fotoNota(n); if(!foto) return;
  var nome=(n.fotoLocal&&n.fotoLocal.nome)||_nomeFotoNota(n, window.FotosNotasCore?FotosNotasCore.tipoDe(foto):'image/jpeg');
  var a=document.createElement('a'); a.href=foto; a.download=nome; document.body.appendChild(a); a.click(); a.remove();
}

/* FAB das ferramentas do mapa: abre/fecha o leque (NDVI/Clima/Medir/Observação/GPS) */
function toggleToolDock(force){
  var d=document.getElementById('toolDock'); if(!d) return;
  var open=(force!==undefined)?!!force:!d.classList.contains('open');
  d.classList.toggle('open', open);
  var fab=d.querySelector('.tool-fab'); if(fab) fab.setAttribute('aria-expanded', open?'true':'false');
  /* troca do ícone via inline (imune a temas: a regra global .tool-ico{display:inline-flex} vencia o CSS) */
  var o=d.querySelector('.fab-open'), c=d.querySelector('.fab-close');
  if(o) o.style.setProperty('display', open?'none':'inline-flex', 'important');
  if(c) c.style.setProperty('display', open?'inline-flex':'none', 'important');
}
try{ toggleToolDock(false); }catch(e){} /* estado inicial fechado (o !important do tema claro vence o inline simples) */
function toggleScoutingMode(forceState){
  var active=(forceState!==undefined)?forceState:!scoutingModeActive;
  scoutingModeActive=active;
  var btn=document.querySelector('.tool-note');
  var banner=document.getElementById('scoutingBanner');
  
  if(scoutingModeActive){
    if(typeof editMode!=='undefined' && (editMode || drawMode)){
      _stxToast("Conclua ou cancele a edição do talhão antes.");
      scoutingModeActive=false;
      return;
    }
    /* Os índices continuam ligados durante a observação: quem marca uma nota
       normalmente está olhando justamente a mancha do NDVI. A faixa de datas
       se afasta do banner por CSS, então não há sobreposição. */
    if(typeof toggleClima==='function' && document.getElementById('climaPanel') && document.getElementById('climaPanel').style.display==='block'){
      toggleClima();
    }
    if(typeof _measure!=='undefined' && _measure.open){
      toggleMeasure();
    }
    
    if(btn) btn.classList.add('on');
    if(banner) banner.style.display='flex';
    _map.getContainer().style.cursor='crosshair';
    _map.on('click', onMapClickScouting);
    render(); /* re-desenha as quadras NÃO-interativas: o toque vira só da nota (não abre mais a quadra) */
    /* ESC também sai do modo (além do ✕ e de tocar o pin de novo) */
    if(!window.__scoutEsc){ window.__scoutEsc=true;
      document.addEventListener('keydown', function(ev){ if(ev.key==='Escape' && scoutingModeActive) toggleScoutingMode(false); });
    }
  }else{
    if(btn) btn.classList.remove('on');
    if(banner) banner.style.display='none';
    if(_map) {
      _map.getContainer().style.cursor='';
      _map.off('click', onMapClickScouting);
      render(); /* devolve a interatividade das quadras */
    }
  }
}

function onMapClickScouting(e){
  if(!scoutingModeActive) return;
  var lat=e.latlng.lat;
  var lng=e.latlng.lng;
  openNoteModal(lat, lng);
}

function scoutingUseGPS(){
  _stxToast("Obtendo localização GPS de alta precisão…");
  gpsBest(
    {target:10, maxWait:8000, maxAcc:100},
    function(b){},
    function(b, err){
      if(err || !b){
        alert("Não foi possível obter a localização do GPS. Verifique a permissão do navegador.");
        return;
      }
      var lat=b.lat;
      var lng=b.lng;
      toggleScoutingMode(false);
      openNoteModal(lat, lng);
    }
  );
}

function findQuadraContaining(lat, lng){
  var found=null;
  ensureQGEO();
  if(!QGEO) return null;
  var ids=quadrasAtivas();
  for(var i=0;i<ids.length;i++){
    var id=ids[i];
    var ring=QGEO[id];
    if(!ring || ring.length<3) continue;
    var ringXY=ring.map(function(p){ return [p[1], p[0]]; });
    if(pointInRing(lng, lat, ringXY)){
      found=id;
      break;
    }
  }
  return found;
}

/* NOTA DE CAMPO: os mesmos campos, com os mesmos nomes, ao criar, editar e
   no balão do mapa. Antes criar dizia "Título / tópico", "Recomendação",
   "Descrição detalhada" e "Talhão", editar dizia "Título", "Ação" e
   "Descrição", e as opções vinham escritas de dois jeitos. */
var NOTA_CAMPOS={titulo:'Título',categoria:'Categoria',severidade:'Severidade',recomendacao:'Ação recomendada',descricao:'Descrição',foto:'Foto'};
var NOTA_CATEGORIAS=[
  {grupo:'Agronômico',opcoes:[['praga','Praga'],['doenca','Doença'],['daninha','Planta daninha'],['deficiencia','Deficiência nutricional']]},
  {grupo:'Manutenção / infraestrutura',opcoes:[['irrigacao','Irrigação'],['vazamento','Vazamento'],['buraco','Buraco / erosão'],['manutencao','Manutenção (geral)']]},
  {grupo:'',opcoes:[['outro','Outro / observação geral']]}];
var NOTA_SEVERIDADES=[['baixa','Baixa'],['media','Média'],['alta','Alta']];
var NOTA_ACOES=[['monitorar','Apenas monitorar'],['aplicar','Aplicar tratamento'],['nenhuma','Nenhuma ação']];
function _notaCategoriasPlanas(){ var o=[]; NOTA_CATEGORIAS.forEach(function(g){ o=o.concat(g.opcoes); }); return o; }
function _notaRotulo(lista,v){ for(var i=0;i<lista.length;i++){ if(lista[i][0]===v) return lista[i][1]; } return v||''; }
function _notaSelect(id,lista,grupos){
  var opt=function(o){ return '<option value="'+esc(o[0])+'">'+esc(o[1])+'</option>'; };
  var corpo=grupos?grupos.map(function(g){ return g.grupo?'<optgroup label="'+esc(g.grupo)+'">'+g.opcoes.map(opt).join('')+'</optgroup>':g.opcoes.map(opt).join(''); }).join(''):lista.map(opt).join('');
  return '<select id="'+id+'" class="e-inp" required style="background:var(--gp-s2,#060a06);color:var(--gp-text-2,#ddd);border:1px solid var(--gp-line,#1e2e1e);">'+corpo+'</select>';
}
/* Criar e editar usam ESTE formulário (antes a edição abria outro, num
   cartão no meio da tela, com outro desenho e sem a foto). Com noteId, abre
   preenchido com a nota; a foto atual aparece e pode ser trocada ou removida. */
var _editNoteId=null, _notaFotoRemovida=false, _notaOriginal='';
function _notaValores(){
  function v(id){ var e=document.getElementById(id); return e?String(e.value||''):''; }
  return JSON.stringify([v('noteTitle'),v('noteCategory'),v('noteSeverity'),v('noteRecommendation'),v('noteDescription'),!!_tempPhotoBase64,_notaFotoRemovida]);
}
/* Há algo para perder se fechar agora? (o voltar do Android pergunta) */
function notaMudou(){
  var ovl=document.getElementById('noteOvl'); if(!ovl||ovl.style.display==='none') return false;
  return _notaValores()!==_notaOriginal;
}
function openNoteModal(lat, lng, noteId){
  _tempPhotoBase64=null; _notaFotoRemovida=false;
  var nEd=null;
  if(noteId){ ensureNotas(); nEd=NOTAS_CAMPO.find(function(x){ return x&&x.id===noteId; })||null; if(!nEd) return; lat=nEd.lat; lng=nEd.lng; }
  _editNoteId=nEd?nEd.id:null;
  _currentNoteCoords={lat:lat, lng:lng};
  var qid=nEd?(nEd.quadraId||null):findQuadraContaining(lat, lng);
  /* O aviso "Toque no mapa…" ficava por cima do formulário, cobrindo a foto. */
  try{ var _sb=document.getElementById('scoutingBanner'); if(_sb) _sb.style.display='none'; }catch(e){}
  
  var h='<button class="panel-x-tr" onclick="closeNoteModal()" aria-label="Fechar" title="Fechar">✕</button>'+
        '<div class="edit-title">'+(nEd?'Editar nota de campo':'Nova nota de campo')+'</div>'+
        '<div class="edit-subtitle">'+lat.toFixed(6)+', '+lng.toFixed(6)+(qid?' &middot; Quadra: '+esc(quadraNome(qid)):'')+'</div>';
        
  h+='<form id="noteForm" onsubmit="saveNoteForm(event)">'+
     '<label class="e-lbl" for="noteTitle">'+NOTA_CAMPOS.titulo+'</label>'+
     '<input type="text" id="noteTitle" class="e-inp" required placeholder="Ex.: foco de lagarta, deficiência de N">'+
     '<label class="e-lbl" for="noteCategory">'+NOTA_CAMPOS.categoria+'</label>'+
     _notaSelect('noteCategory',null,NOTA_CATEGORIAS)+
     '<div class="e-row">'+
       '<div><label class="e-lbl" for="noteSeverity">'+NOTA_CAMPOS.severidade+'</label>'+_notaSelect('noteSeverity',NOTA_SEVERIDADES)+'</div>'+
       '<div><label class="e-lbl" for="noteRecommendation">'+NOTA_CAMPOS.recomendacao+'</label>'+_notaSelect('noteRecommendation',NOTA_ACOES)+'</div>'+
     '</div>'+
     '<label class="e-lbl" for="noteDescription">'+NOTA_CAMPOS.descricao+'</label>'+
     '<textarea id="noteDescription" class="e-inp" rows="4" placeholder="Sintomas, extensão, o que foi visto…" style="resize:vertical;font-family:inherit;"></textarea>'+
     /* A foto voltou: o caminho inteiro (redução, guarda no aparelho, balão)
        existia, mas o formulário tinha perdido o campo. */
     '<label class="e-lbl" for="notePhoto">'+NOTA_CAMPOS.foto+'</label>'+
     '<input type="file" id="notePhoto" class="e-inp" accept="image/*" capture="environment" onchange="handleNotePhoto(event)">'+
     '<div class="e-hint" id="notePhotoStatus" aria-live="polite">Nenhuma foto anexada</div>'+
     '<div id="notePhotoPreviewContainer" style="display:none;margin-top:6px">'+
       '<img id="notePhotoPreview" alt="Prévia da foto" style="max-width:100%;max-height:160px;border-radius:8px;display:block">'+
       '<button type="button" class="e-btn e-cancel" style="margin-top:6px" onclick="removeNotePhoto()">Remover foto</button>'+
     '</div>'+
     '<div class="e-btns">'+
       '<button type="submit" class="e-btn e-save">Salvar nota</button>'+
       '<button type="button" onclick="closeNoteModal()" class="e-btn e-cancel">Cancelar</button>'+
     '</div>'+
     '</form>';
     
  var _np=document.getElementById("notePnl"); _np.style.position="relative"; _np.innerHTML=h;
  if(nEd){
    var _put=function(id,v){ var e=document.getElementById(id); if(e) e.value=v; };
    _put('noteTitle',nEd.titulo||''); _put('noteCategory',nEd.categoria||'outro'); _put('noteSeverity',nEd.severidade||'baixa');
    _put('noteRecommendation',nEd.recomendacao||'monitorar'); _put('noteDescription',nEd.descricao||'');
    var _f=_fotoNota(nEd);
    if(_f){
      var _pc=document.getElementById('notePhotoPreviewContainer'), _pi=document.getElementById('notePhotoPreview'), _st=document.getElementById('notePhotoStatus');
      if(_pi) _pi.src=_f; if(_pc) _pc.style.display='block'; if(_st) _st.textContent='Foto atual · escolha outra para trocar';
    }else if(nEd.fotoLocal){
      var _st2=document.getElementById('notePhotoStatus'); if(_st2) _st2.textContent='A foto desta nota está em outro aparelho · escolha uma para pôr aqui';
    }
  }
  _notaOriginal=_notaValores();
  document.getElementById("noteOvl").style.display="flex";
}

function closeNoteModal(){
  document.getElementById("noteOvl").style.display="none";
  _currentNoteCoords=null;
  _tempPhotoBase64=null; _notaFotoRemovida=false; _editNoteId=null;
  try{ var _sb=document.getElementById('scoutingBanner'); if(_sb && typeof scoutingModeActive!=='undefined' && scoutingModeActive) _sb.style.display=''; }catch(e){}
}

function handleNotePhoto(event){
  var file=event.target.files[0];
  if(!file) return;
  
  var statusSpan=document.getElementById('notePhotoStatus');
  if(statusSpan) statusSpan.textContent='Processando imagem…';
  
  var reader=new FileReader();
  reader.onload=function(e){
    var base64=e.target.result;
    resizeImage(base64, 800, 800, 0.75, function(resizedBase64){
      _tempPhotoBase64=resizedBase64;
      if(statusSpan) statusSpan.textContent='Imagem anexada ('+Math.round(resizedBase64.length/1024)+' KB)';
      
      var previewContainer=document.getElementById('notePhotoPreviewContainer');
      var previewImg=document.getElementById('notePhotoPreview');
      if(previewContainer && previewImg){
        previewImg.src=resizedBase64;
        previewContainer.style.display='block';
      }
    });
  };
  reader.readAsDataURL(file);
}

function removeNotePhoto(){
  _tempPhotoBase64=null; _notaFotoRemovida=true;
  var statusSpan=document.getElementById('notePhotoStatus');
  if(statusSpan) statusSpan.textContent='Nenhuma foto anexada';
  
  var previewContainer=document.getElementById('notePhotoPreviewContainer');
  if(previewContainer) previewContainer.style.display='none';
  
  var fileInput=document.getElementById('notePhoto');
  if(fileInput) fileInput.value='';
}

function resizeImage(base64, maxWidth, maxHeight, quality, callback){
  var img=new Image();
  img.onload=function(){
    var width=img.width;
    var height=img.height;
    
    if(width>height){
      if(width>maxWidth){
        height=Math.round(height*maxWidth/width);
        width=maxWidth;
      }
    }else{
      if(height>maxHeight){
        width=Math.round(width*maxHeight/height);
        height=maxHeight;
      }
    }
    
    var canvas=document.createElement('canvas');
    canvas.width=width;
    canvas.height=height;
    
    var ctx=canvas.getContext('2d');
    ctx.drawImage(img,0,0,width,height);
    
    var resized=canvas.toDataURL('image/jpeg', quality);
    callback(resized);
  };
  img.src=base64;
}

function saveNoteForm(event){
  if(event) event.preventDefault();
  if(!_currentNoteCoords){ alert('Local da observação não definido — toque no mapa ou use "Usar GPS" e tente de novo.'); return; }

  var title=document.getElementById('noteTitle').value.trim();
  var category=document.getElementById('noteCategory').value;
  var severity=document.getElementById('noteSeverity').value;
  var recommendation=document.getElementById('noteRecommendation').value;
  var description=document.getElementById('noteDescription').value.trim();
  
  if(!title){
    alert("Por favor, preencha o título da nota.");
    return;
  }
  
  ensureNotas();
  if(_editNoteId){ _salvarNotaEditada(title,category,severity,recommendation,description); return; }
  var qid=findQuadraContaining(_currentNoteCoords.lat, _currentNoteCoords.lng);
  
  var foto=_tempPhotoBase64;
  var newNote={
    id:"note_"+uid(),
    lat:_currentNoteCoords.lat,
    lng:_currentNoteCoords.lng,
    localId:localAtivo,
    quadraId:qid,
    titulo:title,
    categoria:category,
    severidade:severity,
    recomendacao:recommendation,
    descricao:description,
    criadoEm:(typeof todayISO==='function'?todayISO():new Date().toISOString().split('T')[0]),
    /* hora e autor: a nota é um registro de campo, e sem eles não se sabe
       quando nem por quem a observação foi feita */
    criadoHora:(function(){ var d=new Date(); return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2); })(),
    autor:(typeof _currentUserName==='function'?(_currentUserName()||''):''),
    autorEmail:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'',
    resolvido:false,
    _ts:_agoraTS() /* carimbo: no merge, a edição mais nova vence */
  };
  
  function concluir(){
    NOTAS_CAMPO.push(newNote);
    saveNotas();
    closeNoteModal();
    toggleScoutingMode(false); /* salvou: sai do modo sozinho (sem caçar o Cancelar) */
    renderNotas(true);
    _stxToast(newNote.fotoLocal?"✓ Observação salva · foto guardada neste aparelho":"✓ Observação salva!");
  }
  if(!foto){ concluir(); return; }
  /* A foto vai para o aparelho ANTES da nota existir: nota com etiqueta de uma
     foto que não foi guardada seria promessa falsa. */
  _fotoNotaGuardar(newNote, foto).then(function(meta){ newNote.fotoLocal=meta; concluir(); }, function(err){
    var cheio=err && err.name==='QuotaExceededError';
    alert('A foto não pôde ser guardada neste aparelho'+(cheio?' — não há espaço livre':' ('+((err&&err.message)||'erro desconhecido')+')')+
      '.\n\nA observação ainda não foi salva. Libere espaço ou remova a foto e salve de novo.');
  });
}

function renderNotas(force){
  try{ _fotosNotasVerificar(); }catch(e){}
  if(!_map || !_notesLayer) return;
  /* não destrói um popup de nota ABERTO (senão o pin "fecha sozinho" quando o app salva/sincroniza).
     Só pula no redesenho ambiente (render/sync); ações de nota chamam renderNotas(true). */
  if(!force){ try{ var _aberto=false; _notesLayer.eachLayer(function(l){ if(l.isPopupOpen && l.isPopupOpen()) _aberto=true; }); if(_aberto) return; }catch(e){} }
  _notesLayer.clearLayers();
  
  ensureNotas();
  
  var activeNotes=NOTAS_CAMPO.filter(function(n){
    return (n.localId||HOME_LOCAL)===localAtivo;
  });
  
  activeNotes.forEach(function(n){
    var color='#26a69a';
    var iconSvg='';
    
    if(n.categoria==='praga'){
      color='#ef5350';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2M5 7l1.5 1.5M19 7l-1.5 1.5M9 18l-1.5 1.5M15 18l1.5 1.5M12 6a6 6 0 0 0-6 6v3a6 6 0 0 0 12 0v-3a6 6 0 0 0-6-6zM6 12h12M12 8v8"/></svg>';
    }else if(n.categoria==='doenca'){
      color='#ff9800';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 3.5 1 8a7.02 7.02 0 0 1-9 10z"/><path d="M19 2c-2.26 4.33-5.27 7.14-8 10"/></svg>';
    }else if(n.categoria==='daninha'){
      color='#ab47bc';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22V8M12 8c-2-2.5-5-2.5-7 .5 2 .5 4 1.5 7-1.5zM12 12c2.5-2 2.5-5-.5-7-.5 2-1.5 4 1 7z"/></svg>';
    }else if(n.categoria==='deficiencia'){
      color='#29b6f6';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01"/></svg>';
    }else if(n.categoria==='irrigacao'){
      color='#2196f3';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>';
    }else if(n.categoria==='vazamento'){
      color='#00acc1';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 4.8 7 3.5c-.29 1.3-1.14 2.63-2.29 3.56S3 11.09 3 12.25c0 2.22 1.8 4.05 4 4.05z"/><path d="M12.56 6.6A11 11 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"/></svg>';
    }else if(n.categoria==='buraco'){
      color='#8d6e63';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3z"/><path d="M12 9v4M12 17h.01"/></svg>';
    }else if(n.categoria==='manutencao'){
      color='#607d8b';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>';
    }else{
      color='#26a69a';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
    }
    
    if(n.resolvido){
      color='#90a4ae';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';
    }
    
    var markerHtml='<div class="note-pin'+(n.resolvido?' resolved':'')+'" style="background-color: '+color+'; color: white;">'+
      iconSvg+
      '</div>';
      
    var icon=LF.divIcon({
      className:'custom-note-icon',
      html:markerHtml,
      iconSize:[32, 32],
      iconAnchor:[16, 32]
    });
    
    var marker=LF.marker([n.lat, n.lng], {icon:icon}).addTo(_notesLayer);
    marker.bindPopup(getNotePopupHtml(n), {maxWidth:300, className:'note-pop'});
  });
}

function getNotePopupHtml(n){
  var catColors={
    praga:'#ef5350',
    doenca:'#ff9800',
    daninha:'#ab47bc',
    deficiencia:'#29b6f6',
    irrigacao:'#2196f3',
    vazamento:'#00acc1',
    buraco:'#8d6e63',
    manutencao:'#607d8b',
    outro:'#26a69a'
  };
  
  var catName=_notaRotulo(_notaCategoriasPlanas(),n.categoria) || 'Outro';
  var catColor=catColors[n.categoria] || '#26a69a';
  
  var h='<div class="note-popup" style="font-family:-apple-system,system-ui,sans-serif;color:var(--text, #ddd);padding:2px;">'+
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;border-bottom:1px solid var(--border, rgba(255,255,255,0.08));padding-bottom:6px;">'+
            '<span style="font-size:10px;font-weight:700;color:'+catColor+';letter-spacing:1px;text-transform:uppercase;">'+catName+'</span>'+
            '<span style="font-size:10px;color:var(--text-3, #888);">'+esc((isoToBR(n.criadoEm)||n.criadoEm||'')+(n.criadoHora?' '+n.criadoHora:''))+'</span>'+
          '</div>'+
          '<h3 style="margin:0 0 6px 0;font-size:14px;font-weight:700;color:var(--text, #fff);line-height:1.2;">'+esc(n.titulo)+'</h3>';
          
  if(n.quadraId||n.autor){
    h+='<div style="font-size:11px;color:var(--text-2, #aaa);margin-bottom:8px;">'+(n.quadraId?'<b>Quadra:</b> '+esc(quadraNome(n.quadraId)):'')+(n.autor?(n.quadraId?' · ':'')+'<b>Por:</b> '+esc(n.autor):'')+(n.editadoEm?' · editada em '+esc(isoToBR(String(n.editadoEm).slice(0,10))):'')+'</div>';
  }
  
  if(n.severidade || n.recomendacao){
    h+='<div style="font-size:11px;color:var(--text-2, #aaa);margin-bottom:8px;display:flex;gap:12px;flex-wrap:wrap;">';
    if(n.severidade){
      h+='<span><b>'+NOTA_CAMPOS.severidade+':</b> '+esc(_notaRotulo(NOTA_SEVERIDADES,n.severidade))+'</span>';
    }
    if(n.recomendacao){
      h+='<span><b>'+NOTA_CAMPOS.recomendacao+':</b> '+esc(_notaRotulo(NOTA_ACOES,n.recomendacao))+'</span>';
    }
    h+='</div>';
  }
  
  if(n.descricao){
    h+='<p style="margin:0 0 8px 0;font-size:12px;color:var(--text-2, #bbb);line-height:1.4;white-space:pre-wrap;">'+esc(n.descricao)+'</p>';
  }
  
  var _foto=_fotoNota(n);
  if(_foto){
    h+='<div class="note-popup-img-container" style="margin-bottom:4px;border-radius:6px;overflow:hidden;border:1px solid var(--border, rgba(255,255,255,0.1));max-height:140px;cursor:pointer;" onclick="openFullPhoto(\''+n.id+'\')">'+
         '<img src="'+esc(_foto)+'" style="width:100%;height:100%;object-fit:cover;" title="Clique para ampliar">'+
       '</div>'+
       '<button type="button" onclick="baixarFotoNota(\''+n.id+'\')" style="display:block;margin:0 0 10px 0;background:none;border:0;padding:0;color:var(--accent, #8c8);font-size:11px;cursor:pointer;text-decoration:underline;" title="'+esc((n.fotoLocal&&n.fotoLocal.nome)||'')+'">Baixar foto</button>';
  }else if(n.fotoLocal){
    h+='<p style="margin:0 0 10px 0;font-size:11px;color:var(--text-3, #8aa88a);">A foto está guardada em outro aparelho: <b>'+esc(n.fotoLocal.nome||'')+'</b></p>';
  }
  
  h+='<div style="display:flex;gap:6px;margin-top:8px;">'+
         '<button onclick="toggleNoteResolved(\''+n.id+'\')" style="flex:1;background:var(--accent-soft, #1e3a1e);color:var(--accent, #8c8);border:1px solid var(--accent, #3a5a3a);padding:5px 8px;border-radius:5px;cursor:pointer;font-size:11px;font-weight:bold;">'+ 
           (n.resolvido?'Reabrir':'Marcar resolvida')+ 
         '</button>'+
         '<button onclick="editarNota(\''+n.id+'\')" style="background:none;color:var(--text, #ddd);border:1px solid var(--border, #3a4a3a);padding:5px 8px;border-radius:5px;cursor:pointer;font-size:11px;font-weight:bold;">Editar</button>'+
         '<button onclick="deleteNote(\''+n.id+'\')" style="background:rgba(215,90,78,.15);color:var(--danger, #f88);border:1px solid var(--danger, #5a3a3a);padding:5px 8px;border-radius:5px;cursor:pointer;font-size:11px;font-weight:bold;">'+
           'Excluir'+
         '</button>'+
       '</div>'+
       '</div>';
       
  return h;
}

function openFullPhoto(noteId){
  ensureNotas();
  var n=null;
  for(var i=0;i<NOTAS_CAMPO.length;i++){
    if(NOTAS_CAMPO[i].id===noteId){
      n=NOTAS_CAMPO[i];
      break;
    }
  }
  var _foto=_fotoNota(n);
  if(!_foto) return;
  
  var modal=document.getElementById('photoFullOvl');
  if(!modal){
    modal=document.createElement('div');
    modal.id='photoFullOvl';
    modal.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,0.92);display:none;align-items:center;justify-content:center;z-index:9999;cursor:pointer;';
    modal.onclick=function(){ modal.style.display='none'; };
    
    var img=document.createElement('img');
    img.id='photoFullImg';
    img.style.cssText='max-width:95vw;max-height:95vh;object-fit:contain;border-radius:4px;box-shadow:0 8px 32px rgba(0,0,0,0.8);';
    modal.appendChild(img);
    
    document.body.appendChild(modal);
  }
  
  document.getElementById('photoFullImg').src=_foto;
  modal.style.display='flex';
}

/* Editar a nota: título, categoria, severidade, ação e descrição. A foto, a
   posição e a data de criação ficam; a edição ganha data e carimbo de merge. */
function editarNota(noteId){
  ensureNotas();
  var n=NOTAS_CAMPO.find(function(x){ return x&&x.id===noteId; }); if(!n) return;
  try{ _map.closePopup(); }catch(e){}
  openNoteModal(n.lat, n.lng, n.id);
}
function _salvarNotaEditada(title,category,severity,recommendation,description){
  var n=NOTAS_CAMPO.find(function(x){ return x&&x.id===_editNoteId; });
  if(!n){ closeNoteModal(); return; }
  var foto=_tempPhotoBase64, tirar=_notaFotoRemovida&&!foto;
  /* A conta pode mudar enquanto o IndexedDB guarda a foto. */
  var editor=typeof _currentUserName==='function'?(_currentUserName()||''):'';
  var emailEditor=(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'';
  function concluir(){
    n.titulo=title; n.categoria=category; n.severidade=severity; n.recomendacao=recommendation; n.descricao=description;
    n.editadoEm=new Date().toISOString(); n.editadoPor=editor; n.editadoPorEmail=emailEditor; n._ts=_agoraTS();
    if(tirar){
      delete n.fotoLocal; delete n.foto; delete _FOTO_NOTA[n.id];
      try{ var st=_fotosNotasStore(); if(st) st.apagar(n.id).catch(function(){}); }catch(e){}
    }
    saveNotas(); closeNoteModal(); renderNotas(true);
    try{ var _to=document.getElementById('todayOvl'); if(_to&&_to.classList.contains('open')) renderToday(); }catch(e){}
    _stxToast(tirar?'✓ Nota atualizada · foto removida':(foto?'✓ Nota atualizada · foto guardada neste aparelho':'✓ Nota atualizada'));
  }
  if(!foto){ concluir(); return; }
  _fotoNotaGuardar(n, foto).then(function(meta){ n.fotoLocal=meta; delete n.foto; concluir(); }, function(err){
    var cheio=err && err.name==='QuotaExceededError';
    alert('A foto não pôde ser guardada neste aparelho'+(cheio?' — não há espaço livre':' ('+((err&&err.message)||'erro desconhecido')+')')+
      '.\n\nA nota ainda não foi atualizada. Libere espaço ou remova a foto e salve de novo.');
  });
}
/* Notas que pedem "Aplicar tratamento" e ainda estão abertas são trabalho:
   entram no Hoje. Antes só existiam no mapa. */
function _notasPedindoAcao(){
  try{ ensureNotas(); }catch(e){ return []; }
  return (NOTAS_CAMPO||[]).filter(function(n){
    return n && n.recomendacao==='aplicar' && !n.resolvido && !(typeof _delNotas!=='undefined'&&_delNotas&&_delNotas[n.id]);
  }).sort(function(a,b){ return String(a.criadoEm||'').localeCompare(String(b.criadoEm||'')); });
}
function irParaNota(noteId){
  ensureNotas();
  var n=NOTAS_CAMPO.find(function(x){ return x&&x.id===noteId; }); if(!n) return;
  try{ if(typeof closeToday==='function') closeToday(); }catch(e){}
  try{ if(n.localId&&n.localId!==localAtivo&&typeof setLocalAtivo==='function') setLocalAtivo(n.localId); }catch(e){}
  try{
    _map.setView([n.lat,n.lng], Math.max(_map.getZoom(),18));
    renderNotas(true);
    _notesLayer.eachLayer(function(l){ var p=l.getLatLng&&l.getLatLng(); if(p&&Math.abs(p.lat-n.lat)<1e-9&&Math.abs(p.lng-n.lng)<1e-9&&l.openPopup) l.openPopup(); });
  }catch(e){}
}
function toggleNoteResolved(noteId){
  ensureNotas();
  var idx=-1;
  for(var i=0;i<NOTAS_CAMPO.length;i++){
    if(NOTAS_CAMPO[i].id===noteId){
      idx=i;
      break;
    }
  }
  if(idx!==-1){
    NOTAS_CAMPO[idx].resolvido=!NOTAS_CAMPO[idx].resolvido;
    NOTAS_CAMPO[idx]._ts=_agoraTS(); /* carimbo: resolver/reabrir mais novo vence no merge */
    saveNotas();
    try{ _map.closePopup(); }catch(e){}
    renderNotas(true);
    _stxToast(NOTAS_CAMPO[idx].resolvido?"✓ Observação marcada como resolvida!":"Observação reaberta.");
  }
}

function deleteNote(noteId){
  if(!confirm("Tem certeza que deseja excluir esta observação de campo?")) return;
  
  ensureNotas();
  var idx=-1;
  for(var i=0;i<NOTAS_CAMPO.length;i++){
    if(NOTAS_CAMPO[i].id===noteId){
      idx=i;
      break;
    }
  }
  if(idx!==-1){
    /* A foto pode estar só no IndexedDB, ainda não carregada no cache. Antes
       de apagá-la, inclua o arquivo no retrato e confirme uma cópia gravada. */
    return _safetySnapshotPhotos(safetySnap()).then(function(snap){
      var done, archived=new Promise(function(resolve){done=resolve;});
      var local=safetyBackup('antes de excluir observação de campo',snap,done);
      return (local?Promise.resolve(true):archived).then(function(guardado){
        if(!guardado)throw Error('Não foi possível guardar a cópia de segurança.');
        var atual=NOTAS_CAMPO.findIndex(function(n){return n.id===noteId;});
        if(atual<0)return false;
        _delNotas[noteId]=_agoraTS();
        NOTAS_CAMPO.splice(atual,1);
        saveNotas();
        delete _FOTO_NOTA[noteId];
        var apagada=Promise.resolve();
        try{var st=_fotosNotasStore();if(st)apagada=st.apagar(noteId).catch(function(){});}catch(e){}
        try{ _map.closePopup(); }catch(e){}
        renderNotas(true);
        _stxToast("Observação excluída.");
        return apagada.then(function(){return true;});
      });
    }).catch(function(e){alert('Não foi possível guardar a observação e sua foto antes de excluir. A observação foi mantida.\n\n'+e.message);return false;});
  }
}

/* ===================== CLIMA — estação meteorológica (Ecowitt) ===================== */
var CLIMA_PROXY=NDVI_PROXY;
var CLIMA_STATION_RADIUS_KM=10;
var _climaStations=null, climaMac=null, _climaTimer=null, _climaWhere=null, _climaWhereGPS=false, _climaPanelSeq=0;
var _climaMapLast=null, _climaMoveTimer=null;
var climaFonte='auto'; /* seleção do painel: auto, modelo, climapi ou estacao:<MAC> */
function _climaCss(){ if(document.getElementById('climaCss'))return; var s=document.createElement('style'); s.id='climaCss';
  s.textContent='.clima-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:8px 0}'+
  '.clima-card{background:var(--surface-2,#11210f);border:1px solid var(--border,#26322b);border-radius:10px;padding:8px 10px;min-width:0}'+
  '.clima-card .lab{font-size:10px;color:var(--text-3,#8aa88a);font-weight:600;letter-spacing:.3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
  '.clima-card .val{font-size:17px;font-weight:800;color:var(--text,#eaf3ed);margin-top:2px;line-height:1.1}'+
  '.clima-card .val small{font-size:10px;font-weight:600;color:var(--text-3,#8aa88a)}'+
  '.clima-temp{grid-column:1/3;display:flex;align-items:center;justify-content:space-between;gap:10px}'+
  '.clima-temp .t{font-size:32px;font-weight:800;color:var(--text,#eaf3ed);line-height:1}'+
  '.clima-foot{font-size:10px;color:var(--text-3,#7a8a7a);margin-top:2px;text-align:center}';
  document.head.appendChild(s);
}
function _climaNorm(t){ return (t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,''); }
function _climaNameTokens(t){
  var genericas={estacao:1,experimental:1,fazenda:1,local:1,unidade:1,station:1,site:1,sitio:1};
  return String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/)
    .filter(function(x){return x.length>=4&&!genericas[x];});
}
function _climaNamesMatch(a,b){
  var an=_climaNorm(a),bn=_climaNorm(b);if(!an||!bn)return false;
  if(an===bn)return true;
  var at=_climaNameTokens(a),bt=_climaNameTokens(b);
  for(var i=0;i<at.length;i++)for(var j=0;j<bt.length;j++)if(at[i]===bt[j])return true;
  return false;
}
function _climaStationByMac(mac){
  return (_climaStations||[]).filter(function(s){return s&&s.mac===mac;})[0]||null;
}
/* A posição da estação é definida pelo próprio mapa do Agracta sempre que
   existe um Local correspondente. A latitude da conta Ecowitt vira apenas a
   última reserva: ela pode continuar no padrão de fábrica sem deslocar o clima
   nem produzir um alerta permanente para o técnico. */
function _climaStationCoord(st){
  if(!st)return null;
  if(typeof LOCAIS==='object'&&LOCAIS){
    var ids=Object.keys(LOCAIS),i;
    for(i=0;i<ids.length;i++)if(_climaNamesMatch(st.name,LOCAIS[ids[i]].nome)){
      var c=_climaCoordDoLocal(ids[i]);if(c)return c;
    }
  }
  if(st.lat!=null&&st.lng!=null&&_coordNoBrasil(st.lat,st.lng))return [Number(st.lat),Number(st.lng)];
  return null;
}
function _climaStationForCoord(ll){
  if(!ll||!_climaStations||!_climaStations.length)return null;
  var best=null,dist=Infinity;
  _climaStations.forEach(function(st){var c=_climaStationCoord(st);if(!c)return;var d=_kmEntre(ll[0],ll[1],c[0],c[1]);if(d<dist){dist=d;best=st;}});
  return best&&dist<=CLIMA_STATION_RADIUS_KM?best:null;
}
function climaMatch(ll){ var st=_climaStationForCoord(ll||_climaMapCoord());return st?st.mac:null; }
function toggleClima(){
  var p=document.getElementById('climaPanel');
  if(p&&p.style.display==='block'){ p.style.display='none'; _climaPanelSeq++; if(_climaTimer){clearInterval(_climaTimer);_climaTimer=null;} return; }
  /* O clima não desliga mais os índices — são leituras complementares e o
     #ndviPanel virou o interruptor da camada, não uma janela concorrente.
     A máscara é outra história: painel de ajuste, e ajuste não fica de teimoso
     embaixo de uma leitura. */
  var mp=document.getElementById('mascaraPanel'); if(mp) mp.style.display='none';
  if(typeof scoutingModeActive!=='undefined'&&scoutingModeActive) toggleScoutingMode(false);
  _climaCss(); buildClimaPanel(); climaModeInit();
}
function climaModeInit(){ climaInit(); }
function buildClimaPanel(){
  var p=document.getElementById('climaPanel');
  if(!p){ p=document.createElement('div'); p.id='climaPanel'; p.className='ndvi-panel'; document.body.appendChild(p); }
  var ll=_climaMapCoord(),st=_climaStationForCoord(ll),fonte=!_climaStations?'Identificando a fonte…':(st?('Estação Ecowitt · '+st.name):'Previsão para o centro do mapa');
  var coord=ll?((+ll[0]).toFixed(4)+', '+(+ll[1]).toFixed(4)).replace(/\./g,','):'sem coordenada';
  function opt(value,label){return '<option value="'+esc(value)+'"'+(climaFonte===value?' selected':'')+'>'+esc(label)+'</option>';}
  /* O seletor é estreito: "Automática · Previsão para o centro do mapa" saía
     cortado. O "centro do mapa" já está na linha de baixo. */
  var escolhas=opt('auto','Automática · '+(!_climaStations?'identificando…':(st?('estação '+st.name):'modelo Open-Meteo')))+opt('modelo','Previsão · Open-Meteo')+opt('climapi','Embrapa · ClimAPI (previsão)');
  (_climaStations||[]).forEach(function(s){if(s&&s.mac)escolhas+=opt('estacao:'+s.mac,'Estação Ecowitt · '+(s.name||s.mac));});
  var ctrl='<div class="gr-ctl"><label for="climaFonte">Fonte</label><select id="climaFonte" onchange="climaFonteSet(this.value)">'+escolhas+'</select></div>'+
    '<div style="font-size:10px;color:var(--text-3,#7a8a7a);margin:2px 3px 7px">'+ic('pin',11)+' Centro do mapa · '+esc(coord)+'</div>';
  /* O cartão é o relance: tempo de agora e os próximos dias, na altura do
     polegar. O que não cabe nele — 30 dias de histórico, as estações e a
     janela hora a hora — mora na página, e este é o caminho até ela. Sem o
     módulo carregado o botão não aparece, em vez de aparecer e não responder.

     ELE VEM ANTES DO CORPO, e isso não é gosto: num aparelho menor o cartão
     cheio passa da altura da tela e rola POR DENTRO. Embaixo do corpo, o botão
     nascia fora da vista, no fim de uma lista que parece terminada — existindo
     e sendo impossível de achar. */
  var maisClima=(typeof abrirClimaPagina==='function')
    ? '<button type="button" class="clima-mais" onclick="abrirClimaPagina()">Ver o clima completo · histórico, estações e janela</button>'
    : '';
  p.innerHTML='<div class="gr-head"><div class="gr-title">'+ic('weather',14)+' CLIMA</div><button class="gr-x" onclick="toggleClima()" aria-label="Fechar" title="Fechar">×</button></div>'+ctrl+
    maisClima+
    '<div id="climaBody"></div>';
  p.style.display='block';
}
/* Coordenada canônica de um Local: cadastro ou centro das quadras. Também é
   usada para ancorar uma Ecowitt ao mapa quando a coordenada da conta está
   errada. */
function _climaCoordDoLocal(id){
  var c=(typeof LOCAIS==='object'&&LOCAIS&&id&&LOCAIS[id]&&LOCAIS[id].centro);
  if(c&&c.length===2&&!isNaN(c[0])) return c.slice();
  try{
    var qs=(typeof quadrasDoLocal==='function'&&id)?quadrasDoLocal(id):[];
    var sLat=0,sLng=0,n=0;
    (qs||[]).forEach(function(q){
      var ctr=quadraCenter(q);
      if(ctr&&!isNaN(ctr[0])){ sLat+=ctr[0]; sLng+=ctr[1]; n++; }
    });
    if(n) return [sLat/n, sLng/n];
  }catch(e){}
  return null;
}
function _climaLocalCoord(){
  var c=_climaCoordDoLocal((typeof localAtivo!=='undefined')?localAtivo:null);
  if(c)return c;
  try{
    var ca=(typeof curV!=='undefined'&&curV)?quadraCenter(curV):null;
    if(ca&&!isNaN(ca[0])) return ca.slice();
  }catch(e){}
  return null;
}
/* O clima visível acompanha o ponto central que a pessoa está olhando. Quando
   o GPS ou a seleção de um Local move o mapa, esta coordenada muda junto. */
function _climaMapCoord(){
  try{var c=(typeof _map!=='undefined'&&_map&&_map.getCenter)?_map.getCenter():null;if(c&&isFinite(c.lat)&&isFinite(c.lng))return [Number(c.lat),Number(c.lng)];}catch(e){}
  return _climaLocalCoord();
}
function _climaMapKey(ll){return ll?((+ll[0]).toFixed(3)+'|'+(+ll[1]).toFixed(3)):'sem-coord';}
function climaLocalLoad(ll,fromGps){
  if(_climaTimer){ clearInterval(_climaTimer); _climaTimer=null; }
  var seq=++_climaPanelSeq;
  if(ll){
    _climaWhere=ll.slice?ll.slice():ll;
    _climaWhereGPS=!!fromGps;
  }else{
    ll=_climaMapCoord();
    fromGps=false;
  }
  /* Só avisa quando NÃO HÁ mesmo posição nenhuma: nem centro do Local, nem
     quadra desenhada. Aí o aviso é informação, não obstáculo. */
  if(!ll){ climaSay('Este Local ainda não tem quadra desenhada no mapa. Desenhe uma quadra, ou toque em GPS para ver o clima de onde você está agora.'); return; }
  _climaWhere=ll;
  climaSay('Buscando previsão do local…');
  var url='https://api.open-meteo.com/v1/forecast?latitude='+(+ll[0]).toFixed(4)+'&longitude='+(+ll[1]).toFixed(4)+
    '&current=temperature_2m,relative_humidity_2m,precipitation,surface_pressure,wind_speed_10m,wind_direction_10m,vapour_pressure_deficit,shortwave_radiation'+
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration,sunrise,sunset,daylight_duration'+
    '&temperature_unit=celsius&precipitation_unit=mm&wind_speed_unit=kmh&timezone=America%2FSao_Paulo&forecast_days=7';
  fetch(url).then(function(r){return r.json();}).then(function(j){
    if(seq!==_climaPanelSeq) return;
    if(!j||j.error){ climaSay('Previsão indisponível: '+((j&&j.reason)||'erro'),'err'); return; }
    climaLocalRender(j, ll, fromGps);
  }).catch(function(){ if(seq===_climaPanelSeq) climaSay('Previsão indisponível sem internet.','err'); });
}
function climaLocalRender(j, ll, fromGps){
  var b=document.getElementById('climaBody'); if(!b) return;
  function card(lab,val,unit){ return '<div class="clima-card"><div class="lab">'+lab+'</div><div class="val">'+val+(unit?' <small>'+unit+'</small>':'')+'</div></div>'; }
  /* Vírgula decimal, como no chip e na página do clima: "21.1°C" aqui e
     "21,1°" no chip era o mesmo número escrito de dois jeitos. */
  function nv(x,dec){ if(x==null||x==='') return '—'; return (typeof x==='number'&&dec!=null)?x.toFixed(dec).replace('.',','):x; }
  function hm(iso){ if(!iso) return '—'; var t=String(iso).split('T')[1]||''; return t.slice(0,5); }
  var c=j.current||{}, du=j.daily||{};
  var dir=(c.wind_direction_10m!=null)?Math.round(c.wind_direction_10m):null;
  var h='<div class="clima-grid">';
  h+='<div class="clima-card clima-temp"><div><div class="lab">'+ic('thermo',13)+' Temperatura</div><div class="t">'+nv(c.temperature_2m,1)+'°C</div></div>'+
     '<div style="text-align:right"><div class="lab">Máx/Mín hoje</div><div class="val">'+nv(du.temperature_2m_max&&du.temperature_2m_max[0],0)+'/'+nv(du.temperature_2m_min&&du.temperature_2m_min[0],0)+'<small>°C</small></div></div></div>';
  h+=card(''+ic('droplet',13)+'Umidade', nv(c.relative_humidity_2m,0),'%');
  h+=card(''+ic('gauge',13)+'VPD', nv(c.vapour_pressure_deficit,2),'kPa');
  h+=card(''+ic('gauge',13)+'Pressão', nv(c.surface_pressure,0),'hPa');
  h+=card(''+ic('wind',13)+'Vento', nv(c.wind_speed_10m,1), 'km/h'+(dir!=null?' '+_compass(dir):''));
  h+=card(''+ic('rain',13)+'Chuva agora', nv(c.precipitation,1),'mm');
  h+=card(''+ic('droplet',13)+'ETo hoje', nv(du.et0_fao_evapotranspiration&&du.et0_fao_evapotranspiration[0],1),'mm');
  h+='</div>';
  var dl=du.daylight_duration&&du.daylight_duration[0], dlh=dl!=null?Math.floor(dl/3600):null, dlm=dl!=null?Math.round((dl%3600)/60):null;
  h+='<div class="clima-grid" style="margin-top:0">'+card(''+ic('sunrise',13)+'Nascer', hm(du.sunrise&&du.sunrise[0]),'')+card(''+ic('sunset',13)+'Pôr', hm(du.sunset&&du.sunset[0]),'')+
     (dlh!=null?'<div class="clima-card" style="grid-column:1/3"><div class="lab">'+ic('sun',13)+'Horas de luz</div><div class="val">'+dlh+'h'+(dlm?(' '+dlm+'min'):'')+'</div></div>':'')+'</div>';
  if(du.time&&du.time.length>1){
    h+='<div class="clima-card" style="margin-top:7px"><div class="lab">Previsão</div>'+
       '<div style="display:grid;grid-template-columns:auto auto 1fr auto;gap:3px 10px;font-size:12px;margin-top:5px;align-items:center">';
    for(var i=1;i<Math.min(du.time.length,6);i++){
      var dt=new Date(du.time[i]+'T12:00:00');
      h+='<span style="color:var(--text-3,#8aa88a);text-transform:capitalize">'+esc(dt.toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'}))+'</span>'+
         '<span><b>'+nv(du.temperature_2m_min[i],0)+'–'+nv(du.temperature_2m_max[i],0)+'°</b></span>'+
         '<span>'+ic('rain',13)+''+nv(du.precipitation_sum[i],1)+' mm</span>'+
         '<span>ETo '+nv(du.et0_fao_evapotranspiration[i],1)+' mm</span>';
    }
    h+='</div></div>';
  }
  /* A coordenada já está no topo do painel; aqui fica só o que muda: GPS ou
     não, a fonte e a hora. */
  var atual=(c.time&&String(c.time).indexOf('T')>=0)?String(c.time).split('T')[1].slice(0,5):'';
  h+='<div class="clima-foot">'+(fromGps?('Onde estou ('+((+ll[0]).toFixed(3)+', '+(+ll[1]).toFixed(3)).replace(/\./g,',')+') · '):'')+'Previsão Open-Meteo'+(atual?(' · atualizado '+atual):'')+'</div>';
  b.innerHTML=h;
}
function climaSay(msg,cls){ var b=document.getElementById('climaBody'); if(b) b.innerHTML='<div class="ndvi-status'+(cls?' '+cls:'')+'" style="margin:8px 0;min-height:auto">'+esc(msg)+'</div>'; }

/* ===== CHIP DO CLIMA SOBRE O MAPA ==========================================
   O tempo é o dado que se olha de relance, e no dock ele estava a dois toques
   de distância. O chip segue o CENTRO DO MAPA: dentro de 10 km de uma Ecowitt
   usa o sensor e mostra “estação”; fora desse raio consulta a coordenada do
   mapa e mostra “mapa”, para não confundir medição com previsão.
   Toque abre o painel completo, que continua sendo o mesmo de antes. */
var _climaChipTimer=null, _climaChipMac=null, _climaChipSeq=0, _climaChipLocalMostrado=null;
/* A última leitura que o chip MOSTROU — o painel HOJE repete ela, em vez de
   buscar o clima de novo. Sem leitura (buscando, indisponível) fica nulo, e o
   HOJE simplesmente não mostra a linha. */
var _climaChipUltimo=null;
function _climaChipEl(){ return document.getElementById('climaChip'); }
function climaChipPinta(o){
  var el=_climaChipEl(); if(!el) return;
  if(!o){ el.style.display='none'; return; }
  if(o.estado){
    _climaChipUltimo=null;
    el.innerHTML='<span class="cc-t">—</span><span class="cc-v">'+esc(o.estado)+'</span>';
    el.title=(o.title||o.estado)+(o.lugar?(' · '+o.lugar):'')+' — toque para abrir o painel';
    el.setAttribute('aria-label',el.title);
    el.style.display='flex';
    return;
  }
  var n=function(v,d){
    if(v==null||v==='') return null;
    var x=Number(v); if(!isFinite(x)) return null;
    return Math.round(x*Math.pow(10,d||0))/Math.pow(10,d||0);
  };
  var t=n(o.temp,1), ur=n(o.umidade,0), vt=n(o.vento,0);
  if(t==null && ur==null){ climaChipPinta({estado:'Clima indisponível',lugar:o.lugar}); return; }
  /* Uma linha só. O nome do lugar saiu: já está na barra de cima, e era ele que
     fazia o chip ocupar meia tela. Fica no title, para quem quiser confirmar. */
  /* O separador mora DENTRO do span do vento: em tela estreita o CSS esconde o
     vento, e um " · " solto ficava pendurado no fim da linha. */
  var linha='';
  if(ur!=null) linha+='<span class="cc-u">'+ic('droplet',10)+' '+ur+'%</span>';
  if(vt!=null) linha+='<span class="cc-w">'+(linha?' · ':'')+ic('wind',10)+' '+vt+' km/h</span>';
  el.innerHTML='<span class="cc-t">'+(t!=null?(String(t).replace('.',',')+'°'):'—')+'</span>'+
    (linha?('<span class="cc-v">'+linha+'</span>'):'')+
    '<span class="cc-src '+(o.estacao?'est':'sat')+'">'+(o.estacao?'estação':'mapa')+'</span>';
  var hora='';
  if(o.atualizado!=null){
    if(typeof o.atualizado==='number'){
      try{ hora=_agFormatDateTime(o.atualizado*1000,{hour:'2-digit',minute:'2-digit'}); }catch(e){}
    }else if(String(o.atualizado).indexOf('T')>=0){ hora=String(o.atualizado).split('T')[1].slice(0,5); }
  }
  _climaChipUltimo={temp:t, umidade:ur, vento:vt, estacao:!!o.estacao, lugar:(o.estacao&&o.lugar)?String(o.lugar):'', hora:hora, em:Date.now()};
  el.title=(o.estacao?'Estação Ecowitt · ':'Previsão para o centro do mapa · ')+(o.lugar||'este ponto')+
           (hora?(' · atualizado '+hora):'')+' — toque para abrir o painel completo';
  el.setAttribute('aria-label',el.title);
  el.style.display='flex';
}
function climaChipAtualiza(){
  var el=_climaChipEl(); if(!el) return;
  var seq=++_climaChipSeq;
  var ll=_climaMapCoord(),localDaBusca=_climaMapKey(ll);
  var lugar=ll?((+ll[0]).toFixed(3)+', '+(+ll[1]).toFixed(3)):'';
  function atual(){ return seq===_climaChipSeq && _climaMapKey(_climaMapCoord())===localDaBusca; }
  function pinta(o){ if(!atual()) return; _climaChipLocalMostrado=localDaBusca; climaChipPinta(o); }
  if(_climaChipLocalMostrado!==localDaBusca){
    _climaChipLocalMostrado=localDaBusca;
    climaChipPinta({estado:'Buscando clima…',lugar:lugar});
  }
  function satelite(){
    if(!atual()) return;
    if(!ll){ pinta({estado:'Clima sem coordenada',title:'O local ainda não tem coordenada nem quadra desenhada',lugar:lugar}); return; }
    fetch('https://api.open-meteo.com/v1/forecast?latitude='+(+ll[0]).toFixed(4)+'&longitude='+(+ll[1]).toFixed(4)+
          '&current=temperature_2m,relative_humidity_2m,wind_speed_10m&temperature_unit=celsius&wind_speed_unit=kmh&timezone=America%2FSao_Paulo')
      .then(function(r){ if(r&&r.ok===false) throw new Error('HTTP '+r.status); return r.json(); })
      .then(function(j){
        if(!atual()) return;
        var c=j&&j.current;
        if(!c || (c.temperature_2m==null&&c.relative_humidity_2m==null)){ pinta({estado:'Clima indisponível',lugar:lugar}); return; }
        pinta({temp:c.temperature_2m, umidade:c.relative_humidity_2m, vento:c.wind_speed_10m,
               atualizado:c.time, lugar:lugar, estacao:false});
      })
      .catch(function(){ pinta({estado:'Clima indisponível',title:'Sem leitura de clima agora',lugar:lugar}); });
  }
  function comEstacoes(){
    if(!atual()) return;
    var mac=climaMatch(ll),st=_climaStationByMac(mac);
    _climaChipMac=mac;
    if(!mac){ satelite(); return; }
    proxyFetch(CLIMA_PROXY+'/clima?mac='+encodeURIComponent(mac)).then(function(r){ if(r&&r.ok===false) throw new Error('HTTP '+r.status); return r.json(); }).then(function(d){
      if(!atual()) return;
      if(!d||d.error){ satelite(); return; }
      var v=function(x){ return (x&&x.value!=null)?x.value:null; };
      pinta({temp:v(d.temp), umidade:v(d.humidity), vento:v(d.wind_speed), atualizado:d.time, lugar:(st&&st.name)||lugar, estacao:true});
    }).catch(satelite);
  }
  if(_climaStations){ comEstacoes(); return; }
  proxyFetch(CLIMA_PROXY+'/clima/estacoes').then(function(r){ if(r&&r.ok===false) throw new Error('HTTP '+r.status); return r.json(); }).then(function(arr){
    if(Array.isArray(arr)) _climaStations=arr;
    comEstacoes();
  }).catch(satelite);   /* proxy dormindo não pode deixar o chip vazio */
}
function climaChipIniciar(){
  if(!_climaChipEl()) return;
  _climaMapLast=_climaMapCoord();
  if(typeof _map!=='undefined'&&_map&&!_map.__climaMove){
    _map.__climaMove=true;
    _map.on('moveend',function(){
      var ll=_climaMapCoord();if(!ll)return;
      if(_climaMapLast&&_climaMapKey(_climaMapLast)===_climaMapKey(ll))return;
      _climaMapLast=ll.slice();
      clearTimeout(_climaMoveTimer);
      _climaMoveTimer=setTimeout(function(){
        climaMac=null;_climaWhere=null;_climaWhereGPS=false;climaChipAtualiza();
        var p=document.getElementById('climaPanel');if(p&&p.style.display==='block'){buildClimaPanel();climaInit();}
      },250);
    });
  }
  climaChipAtualiza();
  if(_climaChipTimer) clearInterval(_climaChipTimer);
  /* 5 min: é o passo de gravação da própria Ecowitt; puxar mais rápido só gasta bateria */
  _climaChipTimer=setInterval(function(){ if(!document.hidden) climaChipAtualiza(); }, 300000);
}
function climaFonteSet(fonte){
  if(fonte!=='auto'&&fonte!=='modelo'&&fonte!=='climapi'&&!(fonte.indexOf('estacao:')===0&&_climaStationByMac(fonte.slice(8))))return;
  climaFonte=fonte;_climaPanelSeq++;
  if(_climaTimer){clearInterval(_climaTimer);_climaTimer=null;}
  buildClimaPanel();climaInit();
}
function climaInit(){
  if(climaFonte==='climapi'||climaFonte==='modelo'){buildClimaPanel();climaLoad();return;}
  if(_climaStations){climaMac=climaMatch(_climaMapCoord());buildClimaPanel();climaLoad();return;}
  var fonteDaBusca=climaFonte;
  climaSay('Identificando a melhor fonte para este ponto do mapa…');
  proxyFetch(CLIMA_PROXY+'/clima/estacoes').then(function(r){return r.json();}).then(function(arr){
    var p=document.getElementById('climaPanel');
    if(climaFonte!==fonteDaBusca||!p||p.style.display!=='block')return;
    if(!Array.isArray(arr)){climaSay((arr&&arr.error)||'Não foi possível listar as estações.','err');return;}
    _climaStations=arr;climaMac=climaMatch(_climaMapCoord());buildClimaPanel();climaLoad();
  }).catch(function(){
    var p=document.getElementById('climaPanel');
    if(climaFonte!==fonteDaBusca||!p||p.style.display!=='block')return;
    _climaStations=[];climaMac=null;buildClimaPanel();climaLocalLoad(_climaMapCoord(),false);
  });
}
function climaPick(mac){climaFonteSet(mac?'estacao:'+mac:'modelo');}
function climaLoad(){
  var ll=_climaMapCoord();
  if(climaFonte==='climapi'){
    if(_climaTimer){clearInterval(_climaTimer);_climaTimer=null;}
    _climaPanelSeq++;
    if(window.agAgroAPI)window.agAgroAPI.climaLoad(ll);
    else climaSay('A opção ClimAPI não carregou. Abra o Agracta novamente com conexão.','err');
    return;
  }
  if(climaFonte==='modelo'){climaLocalLoad(ll,false);return;}
  climaMac=climaFonte.indexOf('estacao:')===0?climaFonte.slice(8):climaMatch(ll);
  if(!climaMac){climaLocalLoad(ll,false);return;}
  if(_climaTimer){clearInterval(_climaTimer);_climaTimer=null;}
  var seq=++_climaPanelSeq;
  climaSay('Carregando dados ao vivo…');
  function falha(){
    if(seq!==_climaPanelSeq)return;
    if(climaFonte.indexOf('estacao:')===0){climaSay('Não foi possível consultar esta estação. Tente novamente ou selecione outra fonte.','err');return;}
    climaMac=null;buildClimaPanel();climaLocalLoad(ll,false);
  }
  proxyFetch(CLIMA_PROXY+'/clima?mac='+encodeURIComponent(climaMac)).then(function(r){return r.json();}).then(function(d){
    if(seq!==_climaPanelSeq)return;
    if(!d||d.error){falha();return;}
    climaRender(d);
    _climaTimer=setInterval(function(){var p=document.getElementById('climaPanel');if(p&&p.style.display==='block')climaLoad();else{clearInterval(_climaTimer);_climaTimer=null;}},300000);
  }).catch(falha);
}
function _cval(n,dec){ if(!n||n.value==null||n.value==='') return '—'; var v=n.value; if(typeof v==='number'&&dec!=null) v=v.toFixed(dec); return v; }
function _compass(deg){ if(deg==null) return ''; return ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSO','SO','OSO','O','ONO','NO','NNO'][Math.round(deg/22.5)%16]; }
/* Nascer/pôr do sol + horas de luz — cálculo OFFLINE (equação do nascer do sol, NOAA).
   date local; lat/lng em graus. Retorna {sunrise:Date, sunset:Date, dayMs} (UTC) ou {polar}. */
function sunriseSunset(date, lat, lng){
  var rad=Math.PI/180;
  var Jdate=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000 + 2440587.5;
  var n=Math.ceil(Jdate - 2451545.0 + 0.0008);
  var Jstar=n - (lng/360.0);
  var M=(357.5291 + 0.98560028*Jstar) % 360, Mr=M*rad;
  var C=1.9148*Math.sin(Mr) + 0.0200*Math.sin(2*Mr) + 0.0003*Math.sin(3*Mr);
  var lambda=(M + C + 282.9372) % 360, lr=lambda*rad;
  var Jtransit=2451545.0 + Jstar + 0.0053*Math.sin(Mr) - 0.0069*Math.sin(2*lr);
  var delta=Math.asin(Math.sin(lr)*Math.sin(23.4397*rad));
  var cosH=(Math.sin(-0.833*rad) - Math.sin(lat*rad)*Math.sin(delta)) / (Math.cos(lat*rad)*Math.cos(delta));
  if(cosH>=1) return {polar:'night'};
  if(cosH<=-1) return {polar:'day'};
  var H=Math.acos(cosH)/rad;
  function jd2date(jd){ return new Date((jd - 2440587.5)*86400000); }
  var sr=jd2date(Jtransit - H/360.0), ss=jd2date(Jtransit + H/360.0);
  return { sunrise:sr, sunset:ss, dayMs:(ss-sr) };
}
/* Nascer/pôr do sol seguem a mesma referência do restante do painel: centro do
   mapa. A coordenada cadastrada na Ecowitt nunca mais desloca este cálculo. */
function _climaSunLL(){ return _climaMapCoord(); }
function _coordNoBrasil(lat, lng){
  lat=Number(lat); lng=Number(lng);
  return isFinite(lat)&&isFinite(lng) && lat>-34 && lat<6 && lng>-74 && lng<-34;
}
function _kmEntre(la1,lo1,la2,lo2){
  var R=6371, r=Math.PI/180;
  var dLa=(la2-la1)*r, dLo=(lo2-lo1)*r;
  var a=Math.sin(dLa/2)*Math.sin(dLa/2)+Math.cos(la1*r)*Math.cos(la2*r)*Math.sin(dLo/2)*Math.sin(dLo/2);
  return 2*R*Math.asin(Math.min(1,Math.sqrt(a)));
}
function climaRender(d){
  var b=document.getElementById('climaBody'); if(!b) return;
  function card(lab,val,unit){ return '<div class="clima-card"><div class="lab">'+lab+'</div><div class="val">'+val+(unit?' <small>'+unit+'</small>':'')+'</div></div>'; }
  var dir=(d.wind_dir&&d.wind_dir.value!=null)?Math.round(d.wind_dir.value):null;
  var h='<div class="clima-grid">';
  h+='<div class="clima-card clima-temp"><div><div class="lab">'+ic('thermo',13)+' Temperatura</div><div class="t">'+_cval(d.temp,1)+'°C</div></div>'+
     '<div style="text-align:right"><div class="lab">Sensação</div><div class="val">'+_cval(d.feels_like,1)+'<small>°C</small></div></div></div>';
  h+=card(''+ic('droplet',13)+'Umidade', _cval(d.humidity,0),'%');
  h+=card(''+ic('droplet',13)+'Orvalho', _cval(d.dew_point,1),'°C');
  h+=card(''+ic('gauge',13)+'VPD', _cval(d.vpd,2), (d.vpd&&d.vpd.unit)||'kPa');
  h+=card(''+ic('gauge',13)+'Pressão', _cval(d.pressure,0),'hPa');
  h+=card(''+ic('wind',13)+'Vento', _cval(d.wind_speed,1), 'km/h'+(dir!=null?' '+_compass(dir):''));
  h+=card(''+ic('wind',13)+'Rajada', _cval(d.wind_gust,1),'km/h');
  h+=card(''+ic('rain',13)+'Chuva hoje', _cval(d.rain_day,1),'mm');
  h+=card(''+ic('sun',13)+'Radiação', _cval(d.solar,0),'W/m²');
  h+='</div>';
  h+='<div class="clima-grid" style="margin-top:0">'+card('Chuva semana', _cval(d.rain_week,1),'mm')+card('Chuva mês', _cval(d.rain_month,1),'mm')+'</div>';
  /* Sol: nascer/pôr + horas de luz (offline, do Local/estação) */
  var ll=_climaSunLL();
  if(ll){
    var su=sunriseSunset(new Date(), ll[0], ll[1]);
    if(su && !su.polar){
      var tz={timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'};
      var sr=su.sunrise.toLocaleTimeString('pt-BR',tz), ss=su.sunset.toLocaleTimeString('pt-BR',tz);
      var hh=Math.floor(su.dayMs/3600000), mm=Math.round((su.dayMs%3600000)/60000); if(mm===60){hh++;mm=0;}
      h+='<div class="clima-grid" style="margin-top:0">'+card(''+ic('sunrise',13)+'Nascer do sol', sr,'')+card(''+ic('sunset',13)+'Pôr do sol', ss,'')+
         '<div class="clima-card" style="grid-column:1/3"><div class="lab">'+ic('sun',13)+'Horas de luz</div><div class="val">'+hh+'h'+(mm?(' '+mm+'min'):'')+'</div></div></div>';
    }
  }
  var ts=d.time?new Date(d.time*1000):null;
  var st=_climaStationByMac(climaMac);
  h+='<div class="clima-foot">'+(st?('Estação Ecowitt · '+esc(st.name)+' · '):'')+(ts?('atualizado '+_agFormatDateTime(ts,{hour:'2-digit',minute:'2-digit'})):'')+' · auto 5 min '+ic('refresh',11)+'</div>';
  b.innerHTML=h;
}
function ndviSetOpacity(v){ ndviOpacity=parseFloat(v); if(ndviOverlay) ndviOverlay.setOpacity(ndviOpacity); }
var _ndviObjURL=null;
function ndviLoadImage(){
  if(!ndviIndex || !ndviDate) return;
  var panel=document.getElementById('ndviPanel');
  if(!panel || panel.style.display!=='block') return;
  var seq=++_ndviImageSeq, ix=ndviIndex, dataCena=ndviDate;
  function atual(){ return seq===_ndviImageSeq && panel.style.display==='block' && ndviIndex===ix && ndviDate===dataCena; }
  var bb=ndviBBox(), w=bb[0], s=bb[1], e=bb[2], n=bb[3];
  ndviStatus('Carregando '+ndviIndex+' de '+ndviDate+'…');
  proxyFetch(NDVI_PROXY+'/index?index='+ndviIndex+'&date='+ndviDate+'&bbox='+bb.join(',')+'&width='+ndviPx(bb))
   .then(function(r){ if(r.ok) return r.blob(); return r.json().then(function(j){ throw (j.error||'erro'); }); })
   .then(function(blob){
     if(!atual()) return;
     var bu=URL.createObjectURL(blob), img=new Image();
     img.onload=function(){
       if(!atual()){ URL.revokeObjectURL(bu); return; }
       var iw=img.naturalWidth||1024, ih=img.naturalHeight||1024, url=bu;
       var isTC=(ndviIndex==='TRUECOLOR');
       if(ndviClip && !isTC){
         try{
           var cv=document.createElement('canvas'); cv.width=iw; cv.height=ih;
           var ctx=cv.getContext('2d'); ctx.beginPath();
           quadrasAtivas().forEach(function(id){
             var pp=QGEO[id]; if(!pp||pp.length<3) return;
             pp.forEach(function(p,i){ var px=(p[1]-w)/(e-w)*iw, py=(n-p[0])/(n-s)*ih; if(i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py); });
             ctx.closePath();
           });
           ctx.clip(); ctx.drawImage(img,0,0); url=cv.toDataURL('image/png');
         }catch(err){ url=bu; }
       }
       if(ndviOverlay) _map.removeLayer(ndviOverlay);
       if(_ndviObjURL){ try{ URL.revokeObjectURL(_ndviObjURL); }catch(er){} _ndviObjURL=null; } /* libera o blob do overlay anterior */
       ndviOverlay=LF.imageOverlay(url,[[s,w],[n,e]],{opacity:ndviOpacity}).addTo(_map);
       ndviOverlay.bringToFront();
       if(url===bu){ _ndviObjURL=bu; } else { try{ URL.revokeObjectURL(bu); }catch(er){} } /* recortou (dataURL) -> o blob não é mais usado */
       if(isTC){ ndviStatus('Cor real (Sentinel-2) • '+ndviDate,'ok'); ndviMeans=null; renderNdviRank(); }
       else { ndviStatus(ndviIndex+' • '+ndviDate+(ndviClip?' (apenas quadras)':''),'ok'); computeQuadraMeans(); }
     };
     img.onerror=function(){ try{ URL.revokeObjectURL(bu); }catch(er){} if(atual()) ndviStatus('Erro ao carregar a imagem.','err'); };
     img.src=bu;
   }).catch(function(e){ if(atual()) ndviStatus('Sem imagem nessa data: '+e,'err'); });
}
/* Série temporal por quadra (Statistical API) */
function ndviSerie(id){
  if(!_map) initMap(); ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts) return;
  var ring=pts.map(function(p){return [p[1],p[0]];}); ring.push(ring[0]);
  var geom={type:'Polygon', coordinates:[ring]};
  var to=todayISO(); var dt=new Date(); dt.setFullYear(dt.getFullYear()-1);
  var from=dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')+'-'+String(dt.getDate()).padStart(2,'0');
  var ix=ndviIndex||'NDVI';
  showSerieModal(id, ix, 'carregando');
  proxyFetch(NDVI_PROXY+'/stats?index='+ix+'&from='+from+'&to='+to+'&geom='+encodeURIComponent(JSON.stringify(geom)))
   .then(function(r){return r.json();}).then(function(arr){
     if(arr.error){ showSerieModal(id, ix, null, arr.error); return; }
     showSerieModal(id, ix, arr);
   }).catch(function(){ showSerieModal(id, ix, null, 'Proxy desligado? Rode: python3 ndvi-proxy.py'); });
}
function showSerieModal(id, ix, arr, err){
  var m=document.getElementById('ndviModal');
  if(!m){ m=document.createElement('div'); m.id='ndviModal'; m.className='ndvi-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  var inner='<div class="ndvi-modal-box"><div class="ndvi-modal-top"><b>'+esc(ix)+' — quadra '+esc(id)+'</b><button onclick="document.getElementById(\'ndviModal\').style.display=\'none\'">✕</button></div>';
  if(err){ inner+='<div class="ndvi-status" style="color:var(--ag-err,#ff8a80)">'+esc(String(err))+'</div>'; }
  else if(arr==='carregando'){ inner+='<div class="ndvi-status">Calculando série dos últimos 12 meses…</div>'; }
  else if(!arr.length){ inner+='<div class="ndvi-status">Sem dados no período (muita nuvem?).</div>'; }
  else { inner+=serieSvg(arr); var last=arr[arr.length-1];
    inner+='<div class="ndvi-status">Último: <b style="color:var(--marca-tinta,#9ac49a)">'+last.mean.toFixed(2)+'</b> em '+last.date+' • '+arr.length+' datas</div>'; }
  inner+='</div>';
  m.innerHTML=inner; m.style.display='flex';
}
function serieSvg(arr){
  var W=520,H=180,pad=30;
  var means=arr.map(function(d){return d.mean;});
  var mn=Math.min.apply(null,means), mx=Math.max.apply(null,means); if(mx-mn<0.05){mx+=0.03;mn-=0.03;}
  function X(i){ return pad + (W-2*pad)*(arr.length<2?0.5:i/(arr.length-1)); }
  function Y(v){ return H-pad - (H-2*pad)*(v-mn)/(mx-mn); }
  var path=arr.map(function(d,i){return (i?'L':'M')+X(i).toFixed(1)+' '+Y(d.mean).toFixed(1);}).join(' ');
  var dots=arr.map(function(d,i){return '<circle cx="'+X(i).toFixed(1)+'" cy="'+Y(d.mean).toFixed(1)+'" r="2.5" fill="#9ac49a"/>';}).join('');
  var lbls='<text x="4" y="14" fill="#789" font-size="10">'+mx.toFixed(2)+'</text><text x="4" y="'+(H-pad+4)+'" fill="#789" font-size="10">'+mn.toFixed(2)+'</text>';
  var dlab='<text x="'+pad+'" y="'+(H-8)+'" fill="#789" font-size="9">'+arr[0].date+'</text><text x="'+(W-pad)+'" y="'+(H-8)+'" fill="#789" font-size="9" text-anchor="end">'+arr[arr.length-1].date+'</text>';
  return '<svg width="100%" viewBox="0 0 '+W+' '+H+'" class="ndvi-svg"><rect width="'+W+'" height="'+H+'" fill="#0a110a"/><path d="'+path+'" fill="none" stroke="#5a8a5a" stroke-width="2"/>'+dots+lbls+dlab+'</svg>';
}

/* Área (hectares) e centro (lat,lng) calculados do polígono da quadra */
function quadraAreaHa(id){
  ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts||pts.length<3) return null;
  var lat0=0; pts.forEach(function(p){lat0+=p[0];}); lat0/=pts.length;
  var mLat=110540, mLng=111320*Math.cos(lat0*Math.PI/180), a=0;
  for(var i=0;i<pts.length;i++){ var j=(i+1)%pts.length;
    a += (pts[i][1]*mLng)*(pts[j][0]*mLat) - (pts[j][1]*mLng)*(pts[i][0]*mLat); }
  return Math.abs(a)/2/10000;
}
function quadraCenter(id){
  ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts||!pts.length) return null;
  var sLat=0,sLng=0; pts.forEach(function(p){sLat+=p[0];sLng+=p[1];});
  return [sLat/pts.length, sLng/pts.length];
}
/* Comprimento × largura reais (m) da quadra: retângulo de MENOR ÁREA que a encaixa
   (rotating-calipers sobre o fecho convexo). Independe da orientação em relação ao norte —
   mede ao longo dos eixos da própria quadra, então serve pra planejar parcelas. */
/* "5x4 m" / "5 x 4" / "5,5x4" -> {comprimento, largura} em m (fallback p/ parcela quando a quadra não tem geometria) */
function _parseParcelaDim(str){
  /* todas as vírgulas: "6,5 x 2,5" virava 6,5 × 2 (só a primeira era trocada) */
  var m=String(str||'').replace(/,/g,'.').match(/(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)/);
  if(!m) return null;
  var a=parseFloat(m[1]), b=parseFloat(m[2]); if(!(a>0&&b>0)) return null;
  return { comprimento:Math.max(a,b), largura:Math.min(a,b) };
}
/* Exibição: "6x2.5 m" (como veio da planilha) vira "6 × 2,5 m". O valor gravado não muda. Uso 8. */
function _parcelaDimTexto(str){
  var p=_parseParcelaDim(str); if(!p) return String(str||'');
  var f=function(v){ return String(Math.round(v*100)/100).replace('.',','); };
  return f(p.comprimento)+' × '+f(p.largura)+' m';
}
function quadraDims(id){
  ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts||pts.length<3) return null;
  var la0=0,lo0=0; pts.forEach(function(p){la0+=p[0];lo0+=p[1];}); la0/=pts.length; lo0/=pts.length;
  var k=Math.cos(la0*Math.PI/180);
  var m=pts.map(function(p){ return {x:(p[1]-lo0)*111320*k, y:(p[0]-la0)*110540}; });
  var P=m.slice().sort(function(a,b){ return a.x-b.x || a.y-b.y; });
  function cross(o,a,b){ return (a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x); }
  var lo=[],up=[],i;
  for(i=0;i<P.length;i++){ while(lo.length>=2 && cross(lo[lo.length-2],lo[lo.length-1],P[i])<=0) lo.pop(); lo.push(P[i]); }
  for(i=P.length-1;i>=0;i--){ while(up.length>=2 && cross(up[up.length-2],up[up.length-1],P[i])<=0) up.pop(); up.push(P[i]); }
  lo.pop(); up.pop(); var H=lo.concat(up); if(H.length<3) H=m;
  var best=null;
  for(i=0;i<H.length;i++){
    var a=H[i], b=H[(i+1)%H.length], ex=b.x-a.x, ey=b.y-a.y, len=Math.sqrt(ex*ex+ey*ey);
    if(len<1e-9) continue;
    var ux=ex/len, uy=ey/len, minu=1e18,maxu=-1e18,minv=1e18,maxv=-1e18;
    for(var j=0;j<H.length;j++){ var du=H[j].x*ux+H[j].y*uy, dv=-H[j].x*uy+H[j].y*ux;
      if(du<minu)minu=du; if(du>maxu)maxu=du; if(dv<minv)minv=dv; if(dv>maxv)maxv=dv; }
    var w=maxu-minu, hgt=maxv-minv, area=w*hgt;
    if(!best || area<best.area) best={area:area, a:w, b:hgt};
  }
  if(!best) return null;
  return { comprimento:Math.max(best.a,best.b), largura:Math.min(best.a,best.b) };
}

/* Exportar o estudo (_stxText, buildStudyRecord, studyFetchNdvi) e a ANOVA DBC com Tukey
   (statDBC, _ptukey, _tukeyLetters...) moram em modulos/estatistica-estudo.js. */

/* ===== EXPORT NO LAYOUT DA PLANILHA DO USUÁRIO (modelo.xls) — colável em A1 ===== */
function buildStudyModelo(qid, s, opts){
  opts=opts||{}; var soDados=!!opts.soDados, paraColar=soDados||!!opts.paraColar;
  /* soDados: só VALORES (sem rótulos) p/ colar com "pular vazios" no Excel.
     paraColar: sem as seções extras (Cálculo de aplicação, rodapé estatístico) que não
     existem no modelo.xls — evita despejar lixo na planilha do usuário. */
  s=(typeof normalizeStudy==='function')?normalizeStudy(s):s;
  var q=data[qid]||{};
  var loc=(typeof LOCAIS!=='undefined' && typeof QLOCAL!=='undefined' && LOCAIS[QLOCAL[qid]])||{};
  var lx=loc.extras||loc||{};
  var ctr=(typeof quadraCenter==='function')?quadraCenter(qid):null;
  var parc=_parseParcelaDim((s.protocolo||{}).tamanhoParcela)||_calcParcelaDefault();
  var reps=Math.max(1,parseInt(s.numRepeticoes)||1);
  var trats=s.tratamentos||[];
  var test=(typeof studyTestemunha==='function')?studyTestemunha(s):null;
  var BR=function(d){ return d?((typeof isoToBR==='function'?isoToBR(d):d)||d):''; };
  var cells={}, maxR=0, maxC=10;
  /* O modelo.xls REAL tem 2 linhas em branco físicas: linha 0 (topo) e linha 14 (entre PROTOCOLO
     e DESCRIÇÃO). O conteúdo é indexado de forma compactada; _mr() mapeia p/ a linha FÍSICA do
     modelo (≤12 → +1; ≥13 → +2) pra colar exatamente nas células certas. */
  function _mr(r){ return r + (r<=12?1:2); }
  function put(r,c,v){ if(v==null||v==='')return; r=_mr(r); cells[r+'_'+c]=String(v).replace(/[\t\n\r]/g,' '); if(r>maxR)maxR=r; if(c>maxC)maxC=c; }
  function lbl(r,c,v){ if(soDados)return; r=_mr(r); cells[r+'_'+c]=v; if(r>maxR)maxR=r; if(c>maxC)maxC=c; }
  /* CABEÇALHO (rótulos cols 0/2/4/6 ; valores 1/3/5/7) — linhas 0–10, igual ao modelo.xls */
  lbl(0,0,'STATUS DO ESTUDO'); put(0,1,(s.aplicacoes&&s.aplicacoes.length)?'INSTALADO':'AGUARDANDO APLICAÇÃO');
  lbl(1,0,'OBJETIVO DO ESTUDO:'); put(1,1,s.objetivo||s.descricao||'');
  lbl(2,0,'Proposta Comercial:'); lbl(2,2,'RET ou Dispensa:'); lbl(2,4,'Cultivar:'); put(2,5,studyVariedade(s,q)); lbl(2,6,'Equipamento:');
  lbl(3,0,'Número de Estudo:'); put(3,1,s.codigo||s.nome||''); lbl(3,2,'Diretor de Estudo:'); lbl(3,4,'Data de Plantio:'); put(3,5,BR(studyPlantio(s,q))); lbl(3,6,'Pressão de trabalho:');
  lbl(4,0,'Município:'); put(4,1,lx.municipio||''); lbl(4,2,'Técnico de Campo:'); put(4,3,(typeof _currentUserName==='function'?_currentUserName():'')); lbl(4,4,'Data de Emergência:'); lbl(4,6,'Volume de calda:');
  lbl(5,0,'UF:'); put(5,1,lx.uf||''); lbl(5,2,'Cultura:'); put(5,3,studyCultura(s,q)); lbl(5,4,'Espaçamento de plantio:'); put(5,5,q.espacamento||''); lbl(5,6,'Ponta de pulverização:');
  lbl(6,0,'Latitude (S):'); put(6,1,ctr?ctr[0].toFixed(6):''); lbl(6,2,'Alvo:'); put(6,3,s.alvo||q.alvo||''); lbl(6,4,'Tamanho da Parcela'); put(6,5,parc?(parc.comprimento+'x'+parc.largura+' m'):''); lbl(6,6,'N° de Bicos:');
  lbl(7,0,'Longitude (O):'); put(7,1,ctr?ctr[1].toFixed(6):''); lbl(7,2,'Data de Início (1ª aplicação):'); put(7,3,BR(s.dataInicio)); lbl(7,4,'População:'); lbl(7,6,'Distância bico-cultura:');
  lbl(8,0,'Altitude:'); lbl(8,2,'Data de Término:'); lbl(8,4,'Quadra:'); put(8,5,(typeof quadraNome==='function'?quadraNome(qid):qid)); lbl(8,6,'Delineamento estatístico'); put(8,7,s.delineamento||'DBC');
  lbl(9,0,'Estação Experimental:'); put(9,1,loc.nome||''); lbl(9,2,'Número de Tratamentos:'); put(9,3,trats.length); lbl(9,4,'Adjuvante Utilizado:');
  lbl(10,0,'Endereço:'); put(10,1,lx.endereco||''); lbl(10,2,'Número de Repetições:'); put(10,3,reps); lbl(10,4,'Classe de Solo:'); put(10,5,soloClasseRelatorio(qid,s.protocolo));
  lbl(12,0,'PROTOCOLO');
  /* TRATAMENTOS — DESCRIÇÃO linha 13, cabeçalho 14, dados 15+ (igual ao modelo.xls) */
  lbl(13,0,'DESCRIÇÃO DOS TRATAMENTOS');
  ['N°','Tratamentos','Ingrediente Ativo','Concentração (g/kg) (g/l)','Dose (g/ha) (ml/ha)','Concentração de g i.a./ha','Nº de Aplicações','Intervalo de Aplicação (Dias)','Volume de Calda','Adjuvante'].forEach(function(h,c){ lbl(14,c,h); });
  trats.forEach(function(t,i){ var r=15+i; var nm=(t.produto||'').trim(); if(test===t.id) nm=nm?(/test|untreat|controle|check/i.test(nm)?nm:(nm+' (testemunha)')):'Testemunha'; put(r,0,i+1); put(r,1,nm); put(r,2,t.ia||''); put(r,4,t.dose||''); put(r,6,s.numAplicacoes||''); put(r,7,s.intervaloDias||''); put(r,8,t.volume||''); });
  /* CLIMA (rótulos col 11 ; aplicações cols 12+) — linhas 0–12, igual ao modelo.xls */
  lbl(0,11,'Dados climáticos relativos à aplicação');
  [[1,'Aplicação'],[2,'Data da aplicação'],[3,'Horário inicial'],[4,'Horário final'],[5,'T °C inicial'],[6,'T °C final'],[7,'UR (%) inicial'],[8,'UR (%) final'],[9,'Vento (km/h) inicial'],[10,'Vento (km/h) final'],[11,'Nebulosidade (%)'],[12,'Estádio fenológico']].forEach(function(p){ lbl(p[0],11,p[1]); });
  (s.aplicacoes||[]).slice().sort(function(a,b){return (a.data||'').localeCompare(b.data||'');}).slice(0,8).forEach(function(a,i){ var c=12+i;
    var ini=_aplClimaIni(a), fim=(a.fim&&a.fim.clima)||{};
    var hIni=(a.inicio&&a.inicio.hora)||((a.carimbo&&a.carimbo.clima&&a.carimbo.clima.hora)||''), hFim=(a.fim&&a.fim.hora)||'';
    put(1,c,i+1); put(2,c,BR(a.data));
    put(3,c,hIni); put(4,c,hFim);
    put(5,c, ini.temp!=null?ini.temp:''); put(6,c, fim.temp!=null?fim.temp:'');
    put(7,c, ini.umidade!=null?ini.umidade:''); put(8,c, fim.umidade!=null?fim.umidade:'');
    put(9,c, ini.vento!=null?ini.vento:''); put(10,c, fim.vento!=null?fim.vento:'');
    put(12,c,a.bbch||''); });
  /* GRADE DE AVALIAÇÕES (blocos de 8 colunas a partir da col 11) — Trat | a b c d | média | E% */
  var avs=(s.avaliacoes||[]).slice().sort(function(a,b){return (a.data||'').localeCompare(b.data||'');}).filter(function(a){return a.variaveis&&a.variaveis.length;});
  var blk=0;
  /* Repetições além de 4: a grade escrevia só a–d e a E e a F sumiam CALADAS da
     cópia (a média ainda usava as 6). Até 4 repetições o desenho é o do modelo
     (blocos de 8 colunas); acima disso o bloco cresce para caber todas.
     Estudo grande, uso 5. */
  var _nRp=Math.max(4,reps), _wBlk=_nRp+4;
  avs.forEach(function(a){ (a.variaveis||[]).forEach(function(v){
    if(blk>=20) return; var c0=11+_wBlk*blk; blk++;
    var be=(typeof _bioestatResumo==='function')?_bioestatResumo(qid,s,a,v):null; /* motor BioEstat: fonte preferida das letras */
    var st=(typeof statDBC==='function')?statDBC(s,a,v):null; /* reserva: ANOVA-DBC + Tukey */
    lbl(13,c0,'AVALIAÇÃO — '+v+' · '+BR(a.data));
    var _metP=_avMetodoEficacia(s,a,v);
    lbl(14,c0,'Trat.'); for(var _ri=0;_ri<_nRp;_ri++) lbl(14,c0+1+_ri,String.fromCharCode(97+_ri)); lbl(14,c0+_nRp+1,'média'); lbl(14,c0+_nRp+2,_metP.metodo==='ht'?'E% (H-T)':(_metP.metodo==='previa'?'prévia':(_metP.metodo==='ganho'?'± % test.':(_metP.metodo==='inibicao'?'Inib. %':'E%')))); lbl(14,c0+_nRp+3,'grupo');
    function med(tid){ var vs=[]; for(var rp=1;rp<=reps;rp++){ var raw=_avNota(a,{key:_avRowKey(tid,rp),tratId:tid,rep:rp},v,s); if(raw!=null&&raw!==''){ var n=parseFloat(String(raw).replace(',','.')); if(!isNaN(n))vs.push(n);} } return vs.length?vs.reduce(function(x,y){return x+y;},0)/vs.length:null; }
    var tMed=test?med(test):null;
    trats.forEach(function(t,ti){ var r=15+ti; put(r,c0,ti+1);
      for(var rp=1;rp<=_nRp;rp++){ var raw=(rp<=reps)?_avNota(a,{key:_avRowKey(t.id,rp),tratId:t.id,rep:rp},v,s):null; put(r,c0+rp, raw==null?'':raw); }
      var m=med(t.id); put(r,c0+_nRp+1, m!=null?(Math.round(m*100)/100):'');
      if(test && t.id!==test){ var _ec=_avEficacia(s,a,v,t.id,tMed,m,_metP); if(_ec!=null) put(r,c0+_nRp+2, Math.round(_ec*10)/10); }
      var letra=_avEhPrevia(s,a)?'':((be&&be.letras&&be.letras[t.id]!=null)?be.letras[t.id]:((st&&st.letras)?(st.letras[t.id]||''):''));
      if(letra) put(r,c0+_nRp+3, letra);
    });
    if(!paraColar){ var rf=15+trats.length;
      if(be){ lbl(rf,c0,(be.metodo||'comparação')+(be.p!=null?('  p='+(be.p<0.001?'<0,001':_r1t(be.p))+(be.p<0.05?'  *':'  ns')):'')+'  · motor BioEstat'); }
      else if(st && st.semResiduo){ lbl(rf,c0,'Sem variação residual — teste F não calculável. '+st.semResiduo); }
      else if(st){ lbl(rf,c0,'F='+_r1t(st.F)+'  p='+(st.p<0.001?'<0,001':_r1t(st.p))+'  CV='+_r1t(st.cv)+'%'+(st.sig?'  *':'  ns')+'  · '+(st.rotuloAnova||'ANOVA-DBC')+' rápida'); }
    }
  }); });
  /* CÁLCULO DE APLICAÇÃO (motor BioCalculo) — calda/produto por tratamento. Só no download/cópia
     completa; OMITIDO em paraColar (não faz parte do modelo.xls do usuário). */
  /* `parc` já foi resolvida no cabeçalho: protocolo do estudo, senão o padrão
     salvo da calculadora (3×5) — nunca a quadra inteira. */
  if(!paraColar && window.BioCalculoCampo && parc){
    var crow=maxR+2;
    /* preparo de calda do cadastro do estudo — o export tem que bater com a calculadora */
    var _dead=Math.max(0,_numBR(s.volumeMorto,0)), _bot=Math.max(1,Math.round(_numBR(s.numFrascos,1))||1), _cap=Math.max(0,_numBR(s.capacidadeFrasco,0));
    var _cbr=function(n){ return String(n).replace('.',','); };
    lbl(crow,0,'CÁLCULO DE APLICAÇÃO  (parcela '+Math.round(parc.comprimento)+'×'+Math.round(parc.largura)+' m · '+reps+' '+_nP(reps,'parcela','parcelas')+'/trat'+(_dead>0?(' · vol. morto '+_cbr(_dead)+' mL'):'')+(_bot>1?(' · '+_bot+' frascos/preparo'):'')+(_cap>0?(' · frasco '+_cbr(_cap)+' L'):'')+')');
    var ch=crow+1;
    ['N°','Tratamento','Dose','V.Calda (L/ha)','Concentração','Calda/parcela','Calda total','Produto/parcela','Produto total','Avisos'].forEach(function(h,c){ lbl(ch,c,h); });
    var _cf=function(x,p){ return BioCalculoCampo.formatBR(x,p==null?2:p); };
    trats.forEach(function(t,i){
      var rr=ch+1+i;
      put(rr,0,i+1); put(rr,1,(t.produto||t.id)+(test===t.id&&!/test|untreat|controle|check/i.test(t.produto||'')?' (test.)':'')); put(rr,2,(typeof doseTextoDe==='function')?doseTextoDe(s,t.dose):(t.dose||'')); put(rr,3,t.volume||'');
      var dval=(typeof _calcNum==='function')?_calcNum(t.dose):parseFloat(String(t.dose||'').replace(',','.'));
      var vol=(typeof _calcNum==='function')?_calcNum(t.volume):parseFloat(String(t.volume||'').replace(',','.'));
      /* unidade declarada no estudo quando a dose veio só com o número. 'ppm' não
         é dose por área e o motor de campo não sabe o que fazer com ela — esta
         planilha é a de campo, então cai no padrão. */
      var dunit=(typeof doseUnidadeDe==='function')?doseUnidadeDe(s,t.dose):'';
      if(dunit==='ppm') dunit=(typeof _calcDoseUnit==='function')?_calcDoseUnit(t.dose):'';
      /* Sem unidade declarada não se preenche coluna de conta nenhuma. Esta
         planilha vai impressa para a equipe de campo: um número plausível na
         coluna "Produto/parcela" é seguido sem conferência. O aviso ocupa o
         lugar da conta para que a falta seja vista, não deduzida do branco. */
      if(dval>0 && !dunit){
        put(rr,9,'⚠ Unidade da dose não declarada no estudo — sem unidade não há conta. '+
                 'Declare no cadastro do estudo (L/ha, mL/ha, g/ha, kg/ha ou mg/ha).');
      }else if(dval>0 && vol>0){
        /* Mistura também aqui: esta planilha é a que vai para a equipe de campo,
           e usava o motor de produto único — "1,5 L + 0,2%" saía como 1,5 L/ha e
           o adjuvante não aparecia em coluna nenhuma. Agora cada componente sai
           somado na sua base, e o veículo fecha o volume. */
        try{
          var _mix=BioCalculoCampo.parseComponents(t.produto,t.dose,dunit);
          var res=BioCalculoCampo.calculateMixture({components:_mix.components,carrier:(t.veiculo||'Água'),sprayVolume:vol,plotLength:parc.comprimento,plotWidth:parc.largura,numPlots:reps,numBottles:_bot,deadVolumeMl:_dead,bottleCapacity:_cap});
          put(rr,4,res.components.map(function(c){return _cf(c.concentration)+' '+c.concentrationUnit;}).join(' + '));
          put(rr,5,_cf(res.sprayPerPlotMl/1000)+' L');
          put(rr,6,_cf(res.sprayTotalMl/1000)+' L');
          put(rr,7,res.components.map(function(c){return _cf(c.perPlot)+' '+c.unit;}).join(' + '));
          put(rr,8,res.components.map(function(c){return _cf(c.total)+' '+c.unit;}).join(' + ')+
                   ' | '+res.carrier.nome+' '+_cf(res.carrier.total)+' mL');
          /* problema de leitura da dose não pode sumir numa planilha impressa */
          var _av=[].concat(_mix.problems||[], res.warnings||[]);
          if(_av.length) put(rr,9,'⚠ '+_av.join(' '));
        }catch(e){
          /* Antes era catch vazio: a conta falhava e as células ficavam em
             branco, e branco numa planilha lê-se como "não se aplica". */
          put(rr,4,'⚠ '+(e&&e.message?e.message:'falha no cálculo'));
        }
      }
    });
  }
  /* serializa em grade TSV (colar em A1) */
  var out=[]; for(var r=0;r<=maxR;r++){ var row=[]; for(var c=0;c<=maxC;c++){ row.push(cells[r+'_'+c]||''); } out.push(row.join('\t')); }
  while(out.length && !out[out.length-1].replace(/\t/g,'').length) out.pop(); /* tira linhas em branco do fim */
  return out.join('\n');
}
function copyStudyModelo(qid,sid){
  /* MODELO LIMPO: rótulos + dados, SEM as seções extras. Colar em A1 de uma cópia em branco
     do modelo (Excel ou Sheets). */
  try{ var q=data[qid]||{}; var s=(q.estudos||[]).find(function(x){return x.id===sid;}); if(!s){ _stxToast('Estudo não encontrado'); return; }
    var tsv=buildStudyModelo(qid,s,{paraColar:true});
    _stxCopy(tsv).then(function(ok){ _stxToast(ok?'✓ Modelo limpo copiado — cole em A1 de uma cópia EM BRANCO do modelo':'Selecione e copie'); });
  }catch(e){ _stxToast('Erro: '+e.message); }
}
function copyStudyDados(qid,sid){
  /* SÓ OS DADOS (valores nas células certas, sem rótulos). No Excel, use Colar Especial →
     "Pular células em branco" sobre o seu modelo já preenchido: preenche só os dados, sem apagar
     rótulos nem suas anotações. */
  try{ var q=data[qid]||{}; var s=(q.estudos||[]).find(function(x){return x.id===sid;}); if(!s){ _stxToast('Estudo não encontrado'); return; }
    var tsv=buildStudyModelo(qid,s,{soDados:true});
    _stxCopy(tsv).then(function(ok){ _stxToast(ok?'✓ Só os dados copiados — no Excel: Colar Especial → Pular vazios, em A1 do seu modelo':'Selecione e copie'); });
  }catch(e){ _stxToast('Erro: '+e.message); }
}

/* ===== SEGUNDO MODELO DE PROTOCOLO — SINERGISTA ==========================
   O modelo Agracta acima continua sendo a saída completa (clima, avaliações,
   Estatística e Forense). Este é OUTRO documento: o protocolo enxuto, em
   inglês, recebido do usuário. Os dois leem o mesmo estudo, mas não dividem
   posições de célula nem limites — mudar um não pode deslocar o outro. */
function _sinergistaStaticCells(){
  var c={
    B2:'PROTOCOL',B5:'CROP',H5:'PRODUCT',J5:'RET',B6:'TARGET',J6:'VAL',
    B7:'TRIAL PERFORMED BY',H7:'CLASS',J7:'RET PHASE',B8:'OBJECTIVE',
    B9:1,B10:2,B11:3,B12:'DESCRIPTION OF TREATMENTS',B23:'METHODOLOGY',
    B24:'STATISTICAL DESIGN:',G24:'PLOT SIZE:',J24:'REPLICATIONS',
    B25:'TIME OF FIRST APPLICATION:',B26:'MODE OF APPLICATION:',
    B27:'ASSESSMENTS',G27:'PARAMETERS ASSESSMENT',B28:'N°',
    C28:'Days after application',G28:'Efficiency',I28:'Phytotoxicity',K28:'Productivity'
  };
  ['N°','TREATMENTS','ACTIVE INGREDIENT','CONCENTRATION  (g/kg) (g/l)',
   'DOSAGE (ml, g/ha)','APPLICATION RATE  (g i.a./ha)',
   'NUMBER OF CONSECUTIVE APPLICATIONS','INTERVALS OF APPLICATIONS (Days)',
   'SPRAY VOLUME (L/ha)','Adjuvant'].forEach(function(v,i){c[String.fromCharCode(66+i)+'13']=v;});
  return c;
}
function _sinergistaNorm(v){
  var s=String(v==null?'':v).toLowerCase();
  try{s=s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');}catch(e){}
  return s;
}
function _sinergistaObjectiveLines(v){
  var txt=String(v||'').replace(/[\t\r\n]+/g,' ').replace(/\s+/g,' ').trim(), out=[];
  /* As três linhas são físicas no modelo. Quebrar só as duas primeiras mantém
     TODO o objetivo: a primeira é mais curta porque C9 termina em H; C10 e C11
     vão até K. Se for longo, o restante fica na terceira célula com wrap. */
  var limites=[82,122];
  while(txt && out.length<2 && txt.length>limites[out.length]){
    var lim=limites[out.length],cut=txt.lastIndexOf(' ',lim); if(cut<45)cut=lim;
    out.push(txt.slice(0,cut).trim()); txt=txt.slice(cut).trim();
  }
  if(txt)out.push(txt);
  return out.slice(0,3);
}
function _sinergistaTreatmentItems(t){
  var out=[];
  function add(it){if(it&&!out.some(function(x){return x.id===it.id;}))out.push(it);}
  try{if(typeof tratItem==='function')add(tratItem(t));}catch(e){}
  var comps=[];try{comps=(typeof tratComponentes==='function')?tratComponentes(t):(t.componentes||[]);}catch(e){comps=t.componentes||[];}
  (comps||[]).forEach(function(cp){try{if(typeof itemPorId==='function')add(itemPorId(cp.itemId));}catch(e){}});
  return out;
}
function _sinergistaStudyItem(s){
  var test=(typeof studyTestemunha==='function')?studyTestemunha(s):s.testemunha;
  var linked=[], fallback=null;
  (s.tratamentos||[]).forEach(function(t){
    if(!t || t.id===test || t.testemunha)return;
    if(!fallback)fallback={trat:t,item:null};
    _sinergistaTreatmentItems(t).forEach(function(it){linked.push({trat:t,item:it});});
  });
  return linked.filter(function(x){return x.item.tipo==='teste';})[0] || linked[0] || fallback || {trat:null,item:null};
}
function _sinergistaDesign(s){
  if(s.desenho==='faixas')return 'Strip design';
  if(s.desenho==='dql')return 'Latin Square Design';
  if(s.desenho==='subdividida')return 'Split-Plot Design (RCB)';
  var p=s.protocolo||{}, raw=String(s.delineamento||p.delineamento||'DBC').trim(), n=_sinergistaNorm(raw);
  if(/\bdic\b|completely randomized|inteiramente casualiz/.test(n))return 'Completely Randomized Design';
  if(/\bdbc\b|rcbd|blocos|randomized complete block/.test(n))return 'Randomized Complete Block Design';
  if(/faixa|strip/.test(n))return 'Strip design';
  return raw;
}
function _sinergistaMethod(s,qid){
  var en={tractor:'Tractor-mounted sprayer',co2:'CO₂-pressurized backpack sprayer',
    drone:'Drone',atomizer:'Motorized backpack atomizer',lab:'Potter Tower'};
  var met=[];
  try{
    if(typeof studyMetodosVariam==='function' && studyMetodosVariam(s,qid)){
      (s.tratamentos||[]).forEach(function(t){var m=tratMetodo(s,qid,t);if(m&&met.indexOf(m)<0)met.push(m);});
    }else met=[studyMetodo(s,qid)];
  }catch(e){met=[];}
  if(!met.length){
    var raw=(s.protocolo||{}).equipamento;
    return raw||'';
  }
  return met.map(function(m){return en[m]||m;}).join(' / ');
}
function _sinergistaFirstApplication(s){
  var a=(s.aplicacoes||[]).filter(function(x){return x&&x.data;}).slice()
    .sort(function(x,y){return String(x.data).localeCompare(String(y.data));})[0];
  var d=(a&&a.data)||s.dataInicio||'', br=d;
  try{br=(typeof isoToBR==='function'?isoToBR(d):d)||d;}catch(e){}
  var h=a&&((a.inicio&&a.inicio.hora)||a.hora)||'';
  return br+(h?(' '+String(h).slice(0,5)):'');
}
function _sinergistaDayDiff(a,b){
  var ma=String(a||'').match(/^(\d{4})-(\d{2})-(\d{2})/),mb=String(b||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!ma||!mb)return null;
  var da=Date.UTC(+ma[1],+ma[2]-1,+ma[3]),db=Date.UTC(+mb[1],+mb[2]-1,+mb[3]);
  return Math.round((db-da)/864e5);
}
function _sinergistaAssessments(s){
  var apps=(s.aplicacoes||[]).filter(function(x){return x&&x.data;}).slice()
    .sort(function(a,b){return String(a.data).localeCompare(String(b.data));});
  var base=(apps[0]&&apps[0].data)||s.dataInicio||'', by={}, all=[];
  (s.avaliacoes||[]).forEach(function(a){
    if(!a)return;
    var m=a.momento, u=m&&(m.unidade==='HAT'||m.unidade==='DAT')?m.unidade:null;
    var v=u?parseFloat(String(m.valor).replace(',','.')):NaN, dias, label, key;
    if(u&&isFinite(v)){
      dias=u==='HAT'?v/24:v; label=u==='HAT'?((Math.round(v*100)/100)+' HAT'):v; key=u+':'+v;
    }else{
      dias=_sinergistaDayDiff(base,a.data);
      label=dias==null?(a.data||''):dias; key=dias==null?('D:'+String(a.data||a.id||'')):('DAA:'+dias);
    }
    if(!key)return;
    if(!by[key]){by[key]={key:key,dias:dias==null?999999:dias,label:label,variaveis:[]};all.push(by[key]);}
    var vars=(a.variaveis||[]).slice();if(a.tipo)vars.push(a.tipo);
    vars.forEach(function(x){if(x&&by[key].variaveis.indexOf(x)<0)by[key].variaveis.push(x);});
  });
  /* Um protocolo recém-criado pode ter a programação, mas ainda não os objetos
     de avaliação. Nesse caso a lista de momentos também merece sair no arquivo. */
  if(!all.length && s.avalMomentos && typeof _parseMomentos==='function'){
    _parseMomentos(s.avalMomentos,s.avalUnidade).forEach(function(m){
      all.push({key:m.unidade+':'+m.valor,dias:m.dias,label:m.unidade==='HAT'?((Math.round(m.valor*100)/100)+' HAT'):m.valor,variaveis:[]});
    });
  }
  if(!all.length && parseInt(s.avalNum)>0){
    var n=parseInt(s.avalNum),iv=Math.max(0,parseInt(s.avalIntervalo)||0),off=_sinergistaDayDiff(base,s.avalInicio||base)||0;
    for(var i=0;i<n;i++)all.push({key:'PLAN:'+i,dias:off+i*iv,label:off+i*iv,variaveis:[]});
  }
  all.sort(function(a,b){return a.dias-b.dias || String(a.key).localeCompare(String(b.key));});
  var txt=[];all.forEach(function(a){txt=txt.concat(a.variaveis||[]);});
  var nrm=_sinergistaNorm(txt.join(' '));
  return {rows:all, params:{
    efficiency:/efic|effic|control|mortal|incid|sever|popul|praga|dano/.test(nrm),
    phytotoxicity:/fitotox|phytotox/.test(nrm),
    productivity:/produtiv|productiv|yield|producao|massa|peso/.test(nrm)
  }};
}
function _sinergistaDynamicCells(qid,s){
  s=(typeof normalizeStudy==='function')?normalizeStudy(s):s;
  var q=data[qid]||{},p=s.protocolo||{},c={},i,r,col;
  /* Começa limpando todas as posições variáveis. O arquivo recebido contém um
     exemplo real; sem esta limpeza, um estudo curto herdaria tratamentos e datas
     do exemplo nas linhas que não foram sobrescritas. */
  ['C5','I5','K5','C6','K6','C7','I7','K7','C9','C10','C11','D24','I24','K24','D25','D26','G29','I29','K29']
    .forEach(function(a){c[a]='';});
  for(r=14;r<=22;r++)for(col=66;col<=75;col++)c[String.fromCharCode(col)+r]='';
  for(r=29;r<=38;r++){c['B'+r]='';c['C'+r]='';}

  var lead=_sinergistaStudyItem(s),it=lead.item||{},tlead=lead.trat||{};
  c.C5=studyCultura(s,q); c.C6=s.alvo||p.alvo||q.alvo||'';
  c.I5=it.nome||it.codigo||tlead.produto||''; c.K5=it.registro||p.ret||'';
  c.K6=p.val||''; c.C7=p.executadoPor||p.empresa||'Plantec Laboratories';
  c.I7=it.formulacao||p.classe||''; c.K7=p.retFase||p.retPhase||'';
  _sinergistaObjectiveLines(s.objetivo||s.descricao||'').forEach(function(v,ix){c['C'+(9+ix)]=v;});

  var tr=s.tratamentos||[],test=(typeof studyTestemunha==='function')?studyTestemunha(s):s.testemunha;
  if(tr.length>9)throw new Error('O protocolo Sinergista possui espaço para até 9 tratamentos. Use “Copiar modelo” do Modelo Agracta, que leva todos os tratamentos.');
  tr.forEach(function(t,ix){
    var row=14+ix,tits=_sinergistaTreatmentItems(t);
    var witness=t.testemunha||t.id===test,nm='';
    if(witness)nm='UNTREATED';
    else try{nm=(typeof tratProdutoNome==='function'?tratProdutoNome(t,true):t.produto)||'';}catch(e){nm=t.produto||'';}
    if(!nm)nm=tits.map(function(x){return x.nome||x.codigo||'';}).filter(Boolean).join(' + ');
    var eq=null;try{eq=(typeof tratEquivalenteIA==='function')?tratEquivalenteIA(t,s):null;}catch(e){}
    c['B'+row]=ix+1;c['C'+row]=nm;
    c['D'+row]=t.ingredienteAtivo||t.ia||tits.map(function(x){return x.ativos||'';}).filter(Boolean).join(' + ');
    c['E'+row]=t.concentracao||tits.map(function(x){return x.concentracao||'';}).filter(Boolean).join(' + ');
    c['F'+row]=(typeof doseTextoDe==='function')?doseTextoDe(s,t.dose):(t.dose||'');
    /* equivalentesIA devolve UM item por ativo ({itens:[...]}); ler eq.valor deixava a coluna sempre vazia */
    c['G'+row]=t.concentracaoAtivo||((eq&&eq.itens&&eq.itens.length)?(eq.itens.length===1?Math.round(eq.itens[0].valor*1000)/1000:eq.itens.map(function(x){return String(Math.round(x.valor*1000)/1000).replace('.',',');}).join(' + ')):'');
    c['H'+row]=s.numAplicacoes||'';
    c['I'+row]=(parseInt(s.numAplicacoes)>1)?(s.intervaloDias||''):'';
    c['J'+row]=t.volume||p.volumeCalda||'';
    c['K'+row]=t.adjuvante||tits.filter(function(x){return x.tipo==='adjuvante';}).map(function(x){return x.nome||x.codigo||'';}).filter(Boolean).join(' + ');
  });

  c.D24=_sinergistaDesign(s);c.I24=p.tamanhoParcela||'';c.K24=Math.max(1,parseInt(s.numRepeticoes)||1);
  c.D25=_sinergistaFirstApplication(s);c.D26=_sinergistaMethod(s,qid);
  var av=_sinergistaAssessments(s);
  if(av.rows.length>10)throw new Error('O protocolo Sinergista possui espaço para até 10 avaliações. Reduza a programação ou use o modelo Agracta.');
  av.rows.forEach(function(a,ix){var row=29+ix;c['B'+row]=ix+1;c['C'+row]=a.label;});
  if(av.params.efficiency)c.G29='X';if(av.params.phytotoxicity)c.I29='X';if(av.params.productivity)c.K29='X';
  return c;
}
function buildStudySinergista(qid,s,opts){
  opts=opts||{};var cells=_sinergistaDynamicCells(qid,s),stat=_sinergistaStaticCells();
  if(!opts.soDados)Object.keys(stat).forEach(function(k){cells[k]=stat[k];});
  var out=[],last=1;
  Object.keys(cells).forEach(function(a){if(cells[a]!==''&&cells[a]!=null){var m=a.match(/\d+$/);if(m)last=Math.max(last,+m[0]);}});
  for(var r=1;r<=last;r++){
    var row=[];for(var col=0;col<=10;col++){
      var a=String.fromCharCode(65+col)+r,v=cells[a];
      row.push(v==null?'':String(v).replace(/[\t\r\n]+/g,' '));
    }
    out.push(row.join('\t'));
  }
  return out.join('\n');
}
function copyStudySinergistaModelo(qid,sid){
  try{var q=data[qid]||{},s=(q.estudos||[]).find(function(x){return x.id===sid;});if(!s)throw new Error('Estudo não encontrado.');
    _stxCopy(buildStudySinergista(qid,s)).then(function(ok){_stxToast(ok?'✓ Protocolo Sinergista copiado — cole em A1':'Selecione e copie');});
  }catch(e){_stxToast('Erro: '+e.message);}
}
function copyStudySinergistaDados(qid,sid){
  try{var q=data[qid]||{},s=(q.estudos||[]).find(function(x){return x.id===sid;});if(!s)throw new Error('Estudo não encontrado.');
    _stxCopy(buildStudySinergista(qid,s,{soDados:true})).then(function(ok){_stxToast(ok?'✓ Dados do Sinergista copiados — em A1, use Colar Especial → Pular vazios':'Selecione e copie');});
  }catch(e){_stxToast('Erro: '+e.message);}
}
function _sinergistaXmlEscape(v){return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function _sinergistaPatchCell(xml,addr,value){
  var re=new RegExp('<c\\b([^>]*\\br="'+addr+'"[^>]*)\\s*/>|<c\\b([^>]*\\br="'+addr+'"[^>]*)>([\\s\\S]*?)<\\/c>'),m=re.exec(xml);
  if(!m)throw new Error('O modelo Sinergista mudou: célula '+addr+' não foi encontrada.');
  var attrs=(m[1]||m[2]||'').replace(/\s+t=("[^"]*"|'[^']*')/g,'').replace(/\s*\/\s*$/,'');
  var novo;
  if(value==null||String(value)==='')novo='<c'+attrs+'/>';
  else if(typeof value==='number'&&isFinite(value))novo='<c'+attrs+'><v>'+value+'</v></c>';
  else novo='<c'+attrs+' t="inlineStr"><is><t xml:space="preserve">'+_sinergistaXmlEscape(value)+'</t></is></c>';
  return xml.slice(0,m.index)+novo+xml.slice(m.index+m[0].length);
}
function _sinergistaPatchSheetXml(xml,cells){
  Object.keys(cells).forEach(function(a){xml=_sinergistaPatchCell(xml,a,cells[a]);});
  return xml;
}
function _sinergistaSaveBlob(blob,nome){
  var u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=nome;document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(u);},60000);
}
async function downloadStudySinergista(qid,sid){
  try{
    var JSZip=await _libJSZip();
    var q=data[qid]||{},s=(q.estudos||[]).find(function(x){return x.id===sid;});if(!s)throw new Error('Estudo não encontrado.');
    s=normalizeStudy(s);var cells=_sinergistaDynamicCells(qid,s);
    _stxToast('Montando o protocolo Sinergista…');
    var resp=await fetch('modelos/protocolo-sinergista.xlsx');if(!resp.ok)throw new Error('Modelo Sinergista não encontrado.');
    var zip=await JSZip.loadAsync(await resp.arrayBuffer()),path='xl/worksheets/sheet1.xml',entry=zip.file(path);
    if(!entry)throw new Error('A folha do modelo Sinergista não foi encontrada.');
    zip.file(path,_sinergistaPatchSheetXml(await entry.async('string'),cells));
    /* Editar o XML dentro do arquivo, em vez de regravar a pasta pelo SheetJS,
       preserva a logo, os merges, a área de impressão e todos os estilos. */
    var blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:6},
      mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    var nome=(s.codigo||'estudo').replace(/[^\w.-]+/g,'_')+'-Protocolo-Sinergista.xlsx';
    _sinergistaSaveBlob(blob,nome);_stxToast('✓ Protocolo Sinergista baixado com o layout original');
  }catch(e){console.error(e);alert('Não foi possível gerar o protocolo Sinergista: '+e.message);}
}
function showStudyWorkbookFormats(qid,sid){
  var q=data[qid]||{},s=(q.estudos||[]).find(function(x){return x.id===sid;});if(!s)return;
  var m=document.getElementById('stxWorkbookModal');
  if(!m){m=document.createElement('div');m.id='stxWorkbookModal';m.className='ndvi-modal';m.onclick=function(e){if(e.target===m)m.style.display='none';};document.body.appendChild(m);}
  /* Estudo maior que o arquivo: o painel dizia "Até 7 tratamentos" e deixava
     tocar em Baixar para só então recusar — e o Sinergista mandava "usar o modelo
     Agracta", que também não cabia. Agora o cartão diz o que cabe e desliga o que
     não vai funcionar. Estudo grande (10 × 6), uso 5. */
  var _nT=(s.tratamentos||[]).length, _nR=parseInt(s.numRepeticoes)||0;
  var _agrNaoCabe=(_nT>7||_nR>4), _sinNaoCabe=(_nT>9);
  function _aviso(t){ return '<div class="ndvi-status" style="color:var(--ag-warn,#fbbf24);margin-top:4px">'+t+'</div>'; }
  function botoes(download,modelo,dados,semBaixar,semTudo){ var dis=' disabled style="flex:1 1 30%;opacity:.45" title="Não cabe neste modelo"';
    return '<div class="gr-btns" style="margin-top:8px;flex-wrap:wrap">'+
    '<button class="ndvi-ix"'+((semBaixar||semTudo)?dis:' style="flex:1 1 30%"')+' onclick="'+download+'">'+ic('download',13)+' Baixar</button>'+
    '<button class="ndvi-ix"'+(semTudo?dis:' style="flex:1 1 30%"')+' onclick="'+modelo+'">Copiar modelo</button>'+
    '<button class="ndvi-ix"'+(semTudo?dis:' style="flex:1 1 30%"')+' onclick="'+dados+'">Só dados</button></div>';}
  var qa="'"+qid+"','"+sid+"'";
  m.innerHTML='<div class="ndvi-modal-box" style="max-width:620px">'+
   '<div class="ndvi-modal-top"><b>Planilhas — '+esc(s.codigo||'(sem código)')+'</b><button onclick="document.getElementById(\'stxWorkbookModal\').style.display=\'none\'">✕</button></div>'+
   '<div style="padding:11px;border:1px solid var(--ag-ok-line,#31513a);border-radius:10px;margin-top:8px"><b>Modelo Agracta</b><div class="ndvi-status">Planilha completa com protocolo, clima, avaliações, Estatística e Forense. Até 7 tratamentos e 4 repetições.</div>'+(_agrNaoCabe?_aviso('Este estudo tem '+_nT+' '+_nP(_nT,'tratamento','tratamentos')+' e '+_nR+' '+_nP(_nR,'repetição','repetições')+': não cabe no arquivo. “Copiar modelo” e “Só dados” levam tudo.'):'')+botoes('downloadStudyWorkbook('+qa+')','copyStudyModelo('+qa+')','copyStudyDados('+qa+')',_agrNaoCabe,false)+'</div>'+
   '<div style="padding:11px;border:1px solid var(--ag-ok-line,#31513a);border-radius:10px;margin-top:10px"><b>Protocolo Sinergista</b><div class="ndvi-status">Layout original do protocolo Sinergista, em inglês, com a formatação e a logo. Até 9 tratamentos e 10 avaliações.</div>'+(_sinNaoCabe?_aviso('Este estudo tem '+_nT+' tratamentos: não cabe no protocolo Sinergista. Use o Modelo Agracta (“Copiar modelo”).'):'')+botoes('downloadStudySinergista('+qa+')','copyStudySinergistaModelo('+qa+')','copyStudySinergistaDados('+qa+')',false,_sinNaoCabe)+'</div>'+
   '<div style="padding:11px;border:1px solid var(--ag-ok-line,#31513a);border-radius:10px;margin-top:10px"><b>ARM (GDM) <span style="font-size:10px;color:var(--gp-text-3,#9fb1a5)">Novo</span></b><div class="ndvi-status">Planilha para colar no ARM pela coluna Plot: notas, cabeçalhos, randomização, tratamentos e aplicações. Sem limite de tratamentos.</div>'+
   '<div class="gr-btns" style="margin-top:8px"><button class="ndvi-ix" style="flex:1" onclick="downloadStudyARM('+qa+')">'+ic('download',13)+' Baixar para o ARM</button></div></div>'+
   '<div class="gr-btns" style="margin-top:10px"><button class="gr-cancel" style="flex:1" onclick="document.getElementById(\'stxWorkbookModal\').style.display=\'none\'">Fechar</button></div></div>';
  m.style.display='flex';
}
function _xlsPut(ws,r,c,v){
  if(v==null||String(v).trim()==='')return;
  var addr=XLSX.utils.encode_cell({r:r,c:c}), old=ws[addr]||{}, n=_protoNum(v), numeric=(typeof v==='number'||(n!=null&&String(v).trim().match(/^[+-]?\d+(?:[.,]\d+)?$/)));
  ws[addr]=Object.assign({},old,{t:numeric?'n':'s',v:numeric?n:String(v)});
  delete ws[addr].f; delete ws[addr].w;
}
/* Apaga somente o conteúdo, preservando bordas, preenchimento e demais estilos
   do modelo. Isso evita que fórmulas legadas de blocos não utilizados exportem
   #DIV/0!, zeros e grupos fictícios para o dossiê do estudo. */
function _xlsClearValue(ws,r,c){
  var addr=XLSX.utils.encode_cell({r:r,c:c}),old=ws[addr];
  if(!old)return;
  ws[addr]=Object.assign({},old,{t:'s',v:''});
  delete ws[addr].f;delete ws[addr].w;
}
function _bioestatLetters(qid,s,av,v){
  var c=_bioAutoCache[qid+'|'+s.id], rel=c&&c.results&&c.results[(av.id||av.data)+'|'+v]; if(!rel||!rel.ok)return {};
  var cm=rel.comparacao_medias||{}, cmp=cm.ajustadas||cm.tukey||cm.scott_knott||cm.dunn;
  return (cmp&&cmp.letras)||(rel.analise&&rel.analise.letras)||{};
}
/* Resumo completo do resultado do motor BioEstat (cache) p/ as saídas rápidas usarem o MESMO motor do xls.
   Retorna {order, vals(médias), letras, p, metodo, tipo, transform} ou null se o motor ainda não rodou. */
function _bioestatResumo(qid,s,av,v){
  var c=_bioAutoCache[qid+'|'+s.id], rel=c&&c.results&&c.results[(av.id||av.data)+'|'+v];
  if(!rel||!rel.ok) return null;
  var a=rel.analise||{}, cm=rel.comparacao_medias||{}, cmp=cm.ajustadas||cm.tukey||cm.scott_knott||cm.dunn||null;
  var desc={}; (rel.descritiva||[]).forEach(function(d){ desc[d.tratamento]=(d.media!=null?d.media:d.proporcao); });
  var order=(cmp&&cmp.ordem)||a.ordem||Object.keys(desc);
  var vals=(cmp&&(cmp.medias_exibicao||cmp.medias||cmp.medianas))||a.medias_estimadas||a.proporcoes_estimadas||desc;
  var letras=(cmp&&cmp.letras)||a.letras||{};
  var metodo=cmp&&cmp.metodo|| (a.tabela_anova?'ANOVA':'GLM');
  var p=(typeof _bioestatP==='function')?_bioestatP(rel):null;
  return { order:order, vals:vals, letras:letras, p:p, metodo:metodo, tipo:(rel.deteccao&&rel.deteccao.tipo_resposta)||'', transform:a.transformacao||'' };
}
/* Abas auditáveis do dossiê. A primeira planilha-modelo continua intacta; estas
   duas folhas acrescentam a saída estruturada do MESMO resultado que aparece no
   painel. Cada resumo leva também o JSON completo, para nenhum campo novo do
   motor desaparecer silenciosamente de uma exportação futura. */
function _bioestatExcelJson(v){
  if(v==null)return '';
  try{return JSON.stringify(v,function(k,x){
    if(typeof x==='number'&&!isFinite(x))return String(x);
    return x;
  });}catch(e){return String(v);}
}
function _bioestatExportBase(qid,s,job){
  var loc='',qn=qid;
  try{loc=((LOCAIS&&QLOCAL&&LOCAIS[QLOCAL[qid]])||{}).nome||'';}catch(e){}
  try{qn=quadraNome(qid)||qid;}catch(e){}
  return {
    local:loc,quadra:qn,estudo:s.codigo||s.nome||s.id||'',
    avaliacao:job&&job.avId||'',data:job&&job.date||'',variavel:job&&job.variavel||'',
    exportadoEm:new Date().toISOString(),
    exportadoPor:(typeof _currentUserName==='function'?_currentUserName():''),
    exportadoPorEmail:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''
  };
}
function _bioestatStatSheet(qid,s){
  var H=['Local','Quadra','Estudo','Avaliacao_ID','Data','Variavel','Status','Secao','Item','Tratamento','N','Media','DP','EP','Mediana','Min','Max','CV_pct','Grupo','Metodo','Tipo_resposta','Tipo_analise','Transformacao','Pressupostos_OK','Formula','Escala_usada','QME','GL_erro','Alfa','Dagostino_p','Bartlett_p','Assimetria','Curtose','Fonte','GL','SQ','QM','F','Estatistica','P_valor','Resultado','Interpretacao','Detalhes_JSON','Exportado_em','Exportado_por','Exportado_por_email'];
  var out=[H], jobs=(typeof _bioestatJobs==='function'?_bioestatJobs(qid,s):[]), cache=_bioAutoCache[qid+'|'+s.id], res=cache&&cache.results||{};
  function add(job,status,secao,item,x,det){
    x=x||{};var b=_bioestatExportBase(qid,s,job);
    out.push([b.local,b.quadra,b.estudo,b.avaliacao,b.data,b.variavel,status,secao,item,x.tratamento||'',x.n==null?'':x.n,x.media==null?'':x.media,x.dp==null?'':x.dp,x.ep==null?'':x.ep,x.mediana==null?'':x.mediana,x.min==null?'':x.min,x.max==null?'':x.max,x.cv==null?'':x.cv,x.grupo||'',x.metodo||'',x.tipoResposta||'',x.tipoAnalise||'',x.transformacao||'',x.pressupostos==null?'':(x.pressupostos?'sim':'não'),x.formula||'',x.escala||'',x.mse==null?'':x.mse,x.dfErro==null?'':x.dfErro,x.alfa==null?'':x.alfa,x.dagostino==null?'':x.dagostino,x.bartlett==null?'':x.bartlett,x.assimetria==null?'':x.assimetria,x.curtose==null?'':x.curtose,x.fonte||'',x.gl==null?'':x.gl,x.sq==null?'':x.sq,x.qm==null?'':x.qm,x.F==null?'':x.F,x.estatistica==null?'':x.estatistica,x.p==null?'':x.p,x.resultado==null?'':x.resultado,x.interpretacao||'',_bioestatExcelJson(det),b.exportadoEm,b.exportadoPor,b.exportadoPorEmail]);
  }
  /* Reserva imediata e determinística. O Python acrescenta diagnósticos e pode
     escolher outra rota, mas o usuário nunca recebe uma aba Estatística vazia
     só porque os ~115 MB do motor avançado ainda estão no primeiro download. */
  function addFast(job,erroAvancado){
    var av=(s.avaliacoes||[]).find(function(x){return x&&x.id===job.avId;}), st=null;
    try{st=av&&statDBC(s,av,job.variavel);}catch(e){st=null;}
    if(!st)return false;
    var _ta=st.rotuloAnova||'ANOVA-DBC';
    var aviso=erroAvancado?('Motor avançado: '+erroAvancado):'Diagnósticos avançados ainda em processamento; '+_ta+' e Tukey 5% calculados localmente.';
    add(job,'CONCLUIDO_RAPIDO','Resumo','Resultado imediato',{metodo:st.semResiduo?'':'Tukey 5%',tipoAnalise:_ta,mse:st.MSe,dfErro:st.dfe,p:st.p,cv:st.cv,
      resultado:st.semResiduo?'teste não calculável':(st.sig?'significativo':'não significativo'),
      interpretacao:(st.semResiduo||aviso)},st);
    [
      {fonte:'Tratamentos',gl:st.dft,sq:st.SSt,qm:st.MSt,F:st.F,p:st.p},
      {fonte:st.delineamento==='dql'?'Linhas':'Blocos',gl:st.dfb,sq:st.SSb,qm:st.dfb?st.SSb/st.dfb:null},
      st.delineamento==='dql'?{fonte:'Colunas',gl:st.dfc,sq:st.SSc,qm:st.dfc?st.SSc/st.dfc:null}:null,
      {fonte:'Resíduo',gl:st.dfe,sq:st.SSe,qm:st.MSe},
      {fonte:'Total',gl:st.N-1,sq:st.SStot}
    ].filter(Boolean).forEach(function(l){add(job,'CONCLUIDO_RAPIDO','ANOVA',l.fonte,{fonte:l.fonte,gl:l.gl,sq:l.sq,qm:l.qm,F:l.F,p:l.p,tipoAnalise:_ta},l);});
    (st.order||[]).forEach(function(tid){
      var vals=[];for(var rp=1;rp<=st.r;rp++){var raw=_avNota(av,{key:_avRowKey(tid,rp),tratId:tid,rep:rp},job.variavel,s),n=parseFloat(String(raw==null?'':raw).replace(',','.'));if(isFinite(n))vals.push(n);}
      var mean=st.tMean[tid],ss=0;vals.forEach(function(n){ss+=Math.pow(n-mean,2);});var dp=vals.length>1?Math.sqrt(ss/(vals.length-1)):0;
      add(job,'CONCLUIDO_RAPIDO','Descritiva','Tratamento '+tid,{tratamento:tid,n:vals.length,media:mean,dp:dp,ep:vals.length?dp/Math.sqrt(vals.length):'',min:vals.length?Math.min.apply(null,vals):'',max:vals.length?Math.max.apply(null,vals):'',cv:mean?dp/Math.abs(mean)*100:''},{valores:vals});
      add(job,'CONCLUIDO_RAPIDO','Comparacao','Grupo de médias',{tratamento:tid,media:mean,grupo:(st.letras||{})[tid]||'',metodo:'Tukey 5%',alfa:.05},st);
    });
    return true;
  }
  if(!jobs.length){add(null,'SEM_DADOS','Resumo','Sem avaliação com dados suficientes',{},{motivo:'São necessários ao menos 2 tratamentos com 2 repetições válidas.'});return out;}
  jobs.forEach(function(job){
    var rel=res[job.jobKey];
    if(!rel){if(!addFast(job,''))add(job,'PENDENTE','Resumo','Análise ainda em processamento',{},{});return;}
    if(!rel.ok){if(!addFast(job,rel.erro||'análise não concluída'))add(job,'ERRO','Resumo',rel.erro||'Análise não concluída',{},rel);return;}
    var a=rel.analise||{}, det=rel.deteccao||{}, cm=rel.comparacao_medias||{};
    var p=(typeof _bioestatP==='function')?_bioestatP(rel):null;
    add(job,'CONCLUIDO','Resumo','Resultado completo',{
      metodo:Object.keys(cm).join(', '),tipoResposta:det.tipo_resposta||'',tipoAnalise:a.tipo_analise||rel.tipo_analise||'',
      transformacao:a.transformacao||'',pressupostos:a.pressupostos_ok,formula:a.formula||'',escala:a.escala_usada||'',mse:a.mse,dfErro:a.df_erro,p:p,
      resultado:rel.decisao||'',interpretacao:(rel.avisos||[]).join(' | ')
    },rel);
    if(a.normalidade)add(job,'CONCLUIDO','Diagnostico','Normalidade',{
      n:a.normalidade.n,metodo:a.normalidade.teste,estatistica:a.normalidade.estatistica,p:a.normalidade.p,dagostino:a.normalidade.dagostino_p,assimetria:a.normalidade.assimetria,curtose:a.normalidade.curtose,
      resultado:a.normalidade.normal==null?'inconclusivo':(a.normalidade.normal?'compatível':'não compatível'),
      interpretacao:a.normalidade.nota||a.normalidade.erro||''
    },a.normalidade);
    if(a.homogeneidade)add(job,'CONCLUIDO','Diagnostico','Homogeneidade de variâncias',{
      metodo:a.homogeneidade.teste,estatistica:a.homogeneidade.estatistica,p:a.homogeneidade.p,bartlett:a.homogeneidade.bartlett_p,
      resultado:a.homogeneidade.homogenea==null?'inconclusivo':(a.homogeneidade.homogenea?'homogêneas':'heterogêneas'),
      interpretacao:a.homogeneidade.nota||a.homogeneidade.erro||''
    },a.homogeneidade);
    (a.tabela_anova||[]).forEach(function(l){add(job,'CONCLUIDO','ANOVA',l.fonte||'',{
      fonte:l.fonte,gl:l.gl,sq:l.sq,qm:l.qm,F:l.F,p:l.p,tipoAnalise:a.tipo_analise||'',transformacao:a.transformacao||'',pressupostos:a.pressupostos_ok
    },l);});
    if(a.kruskal)add(job,'CONCLUIDO','Nao_parametrico','Kruskal-Wallis',{
      metodo:'Kruskal-Wallis',estatistica:a.kruskal.H,p:a.kruskal.p,resultado:a.kruskal.significativo?'significativo':'não significativo'
    },a.kruskal);
    (rel.descritiva||[]).forEach(function(d){add(job,'CONCLUIDO','Descritiva','Tratamento '+(d.tratamento||''),{
      tratamento:d.tratamento,n:d.n,media:(d.media!=null?d.media:d.proporcao),dp:d.dp,ep:d.ep,mediana:d.mediana,min:d.min,max:d.max,cv:d.cv
    },d);});
    Object.keys(cm).forEach(function(k){
      var cmp=cm[k]||{}, metodo=cmp.metodo||k, letras=cmp.letras||{}, medias=cmp.medias_exibicao||cmp.medias||cmp.medianas||{}, ordem=cmp.ordem||Object.keys(medias).concat(Object.keys(letras)).filter(function(x,i,a2){return a2.indexOf(x)===i;});
      ordem.forEach(function(t){add(job,'CONCLUIDO','Comparacao','Grupo de médias',{
        tratamento:t,media:medias[t],grupo:letras[t]||'',metodo:metodo,transformacao:cmp.escala_teste||'',alfa:cmp.alfa
      },{metodo:k,tratamento:t,media:medias[t],grupo:letras[t]||'',alfa:cmp.alfa,escala_teste:cmp.escala_teste});});
      (cmp.comparacoes||[]).forEach(function(c){add(job,'CONCLUIDO','Comparacao_pares',(c.g1||'')+' × '+(c.g2||''),{
        metodo:metodo,estatistica:c.diferenca,p:c.p,alfa:cmp.alfa,resultado:c.significativo?'diferem':'não diferem'
      },c);});
    });
    (rel.avisos||[]).forEach(function(av,i){add(job,'CONCLUIDO','Aviso','Aviso '+(i+1),{interpretacao:String(av)},av);});
  });
  return out;
}
function _bioestatForensicSheet(qid,s){
  var H=['Local','Quadra','Estudo','Avaliacao_ID','Data','Variavel','Status','Linha','Veredito','Classe','Modo','Flags','Alertas','Testes_previstos','Testes_executados','Inconclusivos','Cobertura_pct','Cobertura_suficiente','Tipo_dado','Controle','N_grupos','Segundo_conjunto','Achado','Severidade','Executado','Estatistica','Leitura','Explicacao_inocente','Resumo','Aviso','Detalhes_JSON','Exportado_em','Exportado_por','Exportado_por_email'];
  var out=[H],jobs=(typeof _bioestatJobsForense==='function'?_bioestatJobsForense(qid,s):[]),cache=_bioAutoCache[qid+'|'+s.id],res=cache&&cache.results||{};
  function add(job,status,linha,v,p,a,det){
    v=v||{};p=p||{};a=a||{};var b=_bioestatExportBase(qid,s,job);
    if(job&&job.datasTexto) b.data=job.datasTexto;   /* triagem por variável: o período, não uma data */
    out.push([b.local,b.quadra,b.estudo,b.avaliacao,b.data,b.variavel,status,linha,v.nivel||'',v.classe||'',v.modo||p.modo||'',v.flags==null?'':v.flags,v.watches==null?'':v.watches,v.testes_previstos==null?'':v.testes_previstos,v.testes_executados==null?'':v.testes_executados,v.testes_inconclusivos==null?'':v.testes_inconclusivos,v.cobertura==null?'':Math.round(v.cobertura*10000)/100,v.cobertura_suficiente==null?'':(v.cobertura_suficiente?'sim':'não'),p.tipo_dado||'',p.controle==null?'':p.controle,p.n_grupos==null?'':p.n_grupos,p.tem_segundo_conjunto==null?'':(p.tem_segundo_conjunto?'sim':'não'),a.nome||'',a.severidade||'',a.executado==null?'':(a.executado?'sim':'não'),a.estatistica||'',a.leitura||'',a.explicacao_inocente||'',v.resumo||'',det&&det.aviso||'',_bioestatExcelJson(det),b.exportadoEm,b.exportadoPor,b.exportadoPorEmail]);
  }
  /* Triagem local de contingência: entrega indicadores descritivos auditáveis
     mesmo no primeiro uso offline. Não substitui a forense avançada e não faz
     acusação; apenas torna explícitos repetição exata e arredondamento. */
  function addRapida(job,erro){
    var rows=(job&&job.aoa||[]).slice(1),vals=rows.map(function(r){return parseFloat(String(r[11]).replace(',','.'));}).filter(isFinite),n=vals.length;
    if(!n){add(job,'SEM_DADOS','Resumo',{}, {}, {}, {aviso:'Sem valores numéricos para triagem.'});return;}
    var freq={},sum=0,inteiros=0,mult5=0,digitos={};
    vals.forEach(function(x){var k=String(Math.round(x*1000000)/1000000);freq[k]=(freq[k]||0)+1;sum+=x;if(Math.abs(x-Math.round(x))<1e-9)inteiros++;if(Math.abs(x/5-Math.round(x/5))<1e-9)mult5++;var d=Math.abs(Math.round(x))%10;digitos[d]=(digitos[d]||0)+1;});
    var distintos=Object.keys(freq).length,dup=n-distintos,media=sum/n,ss=0;vals.forEach(function(x){ss+=Math.pow(x-media,2);});var dp=n>1?Math.sqrt(ss/(n-1)):0;
    var ach=[];
    if(n>=12&&dup/n>=.5)ach.push({nome:'Repetição exata elevada',severidade:'watch',executado:true,estatistica:Math.round(dup/n*1000)/10+'%',leitura:dup+' de '+n+' observações repetem um valor já usado.',explicacao_inocente:'Escalas discretas, baixa incidência e limites 0/100 podem produzir muitas repetições legítimas.'});
    if(n>=12&&mult5/n>=.7)ach.push({nome:'Concentração em múltiplos de 5',severidade:'watch',executado:true,estatistica:Math.round(mult5/n*1000)/10+'%',leitura:'Muitos valores terminam em 0 ou 5.',explicacao_inocente:'A escala de avaliação ou o treinamento do avaliador pode trabalhar naturalmente em passos de 5.'});
    var v={nivel:ach.length?'ATENÇÃO':'SEM SINAL FORTE',classe:'preliminar',modo:'local-rapido',flags:0,watches:ach.length,testes_previstos:2,testes_executados:2,testes_inconclusivos:0,cobertura:1,cobertura_suficiente:true,resumo:n+' observações · '+distintos+' valores distintos · média '+(Math.round(media*100)/100)+' · DP '+(Math.round(dp*100)/100)};
    var p={modo:'local-rapido',tipo_dado:'numérico',controle:studyTestemunha(s)||'',n_grupos:Object.keys(rows.reduce(function(o,r){o[r[7]]=1;return o;},{})).length,tem_segundo_conjunto:false};
    var det={aviso:(erro?('Motor avançado indisponível: '+erro+'. '):'')+'Triagem rápida incluída; rebaixe a planilha após o motor avançado concluir para os testes completos.',n:n,distintos:distintos,duplicados:dup,duplicados_pct:dup/n*100,inteiros_pct:inteiros/n*100,multiplos_5_pct:mult5/n*100,min:Math.min.apply(null,vals),max:Math.max.apply(null,vals),media:media,dp:dp,digito_final:digitos};
    add(job,'TRIAGEM_RAPIDA','Resumo',v,p,{},det);
    ach.forEach(function(a){add(job,'TRIAGEM_RAPIDA','Achado',v,p,a,{aviso:det.aviso,achado:a,indicadores:det});});
  }
  if(!jobs.length){add(null,'SEM_DADOS','Resumo',{}, {}, {}, {aviso:'Sem avaliação com dados suficientes para triagem.'});return out;}
  jobs.forEach(function(job){
    var rel=res[job.jobKey];
    if(!rel){addRapida(job,'');return;}
    if(!rel.ok){addRapida(job,rel.erro||'triagem não concluída');return;}
    var v=rel.veredito||{},p=rel.parametros||{};
    add(job,'CONCLUIDO','Veredito',v,p,{},rel);
    (rel.achados||[]).forEach(function(a){add(job,'CONCLUIDO','Achado',v,p,a,{aviso:rel.aviso,achado:a});});
  });
  return out;
}
function _bioestatAppendSheet(wb,nome,aoa){
  if(!window.XLSX||!wb||!aoa||!aoa.length)return;
  var ws=XLSX.utils.aoa_to_sheet(aoa), ncol=aoa[0].length;
  ws['!cols']=aoa[0].map(function(h,c){
    var mx=String(h||'').length;
    for(var r=1;r<Math.min(aoa.length,500);r++)mx=Math.max(mx,String(aoa[r][c]==null?'':aoa[r][c]).length);
    return {wch:Math.min(Math.max(mx+2,10),48)};
  });
  if(ncol)ws['!autofilter']={ref:'A1:'+XLSX.utils.encode_col(ncol-1)+aoa.length};
  var ix=wb.SheetNames.indexOf(nome);if(ix>=0){wb.SheetNames.splice(ix,1);delete wb.Sheets[nome];}
  XLSX.utils.book_append_sheet(wb,ws,nome);
}
async function downloadStudyWorkbook(qid,sid){
  try{
    await _libXLSX();
    var q=data[qid]||{}, s=(q.estudos||[]).find(function(x){return x.id===sid;}); if(!s)throw new Error('Estudo não encontrado.');
    s=normalizeStudy(s);
    if((s.tratamentos||[]).length>7)throw new Error('Este modelo possui espaço para até 7 tratamentos (o estudo tem '+(s.tratamentos||[]).length+'). Use “Copiar modelo” ou “Só dados”, que levam todos.');
    /* O arquivo tem 4 colunas de repetição: a 5ª e a 6ª saíam do arquivo sem aviso. */
    if((parseInt(s.numRepeticoes)||0)>4)throw new Error('Este modelo possui espaço para até 4 repetições (o estudo tem '+parseInt(s.numRepeticoes)+'). Use “Copiar modelo” ou “Só dados”, que levam todas.');
    _stxToast('Montando planilha; a análise avançada continua em segundo plano…');
    _bioestatEnsureStudy(qid,sid);
    /* A planilha agora é também o dossiê de análise: espera análise + forense.
       Se o limite for atingido, as abas ainda saem e marcam cada linha pendente. */
    var _aJobs=_bioestatManifesto(qid,s), _dossieOk=function(c){ return !!c && c.sig===_bioestatSignature(s) && _aJobs.length>0 && _aJobs.every(function(j){ return _bioestatEstadoResultado(c.results&&c.results[j.jobKey])==='calculado'; }); };
    /* Exportar não pode prender o usuário por até 90 s esperando a triagem. O
       motor continua em segundo plano e a planilha já sabe marcar PENDENTE ou
       ERRO nas abas correspondentes. Quatro segundos preservam a resposta
       rápida; a ANOVA-DBC local já preenche a aba enquanto o motor avança. */
    var cache=_bioAutoCache[qid+'|'+sid], limite=Date.now()+4000;
    while(cache&&cache.status==='loading'&&!_dossieOk(cache)&&Date.now()<limite){await new Promise(function(ok){setTimeout(ok,500);});cache=_bioAutoCache[qid+'|'+sid];}
    var resp=await fetch('modelos/modelo-protocolo.xls'); if(!resp.ok)throw new Error('Modelo de planilha não encontrado.');
    var wb=XLSX.read(await resp.arrayBuffer(),{type:'array',cellFormula:true,cellStyles:true,cellDates:true}), ws=wb.Sheets[wb.SheetNames[0]];
    var p=s.protocolo||{}, loc=(LOCAIS&&QLOCAL&&LOCAIS[QLOCAL[qid]])||{}, lx=loc.extras||loc||{}, ctr=quadraCenter(qid);
    var parc=_parseParcelaDim(p.tamanhoParcela)||_calcParcelaDefault();
    var status=(s.aplicacoes&&s.aplicacoes.length)?'INSTALADO':'AGUARDANDO APLICAÇÃO', tech=(typeof _currentUserName==='function'?_currentUserName():'');
    var protoTech=String(p.tecnico||tech||'').trim();
    if(_identidadeEhEmail(protoTech)){var _tid=_identidadeBPL('',protoTech);protoTech=_tid.nome==='Não identificado'?(tech||''):_tid.nome;}
    /* Corrige também os rótulos do arquivo-modelo legado. Escrever aqui mantém
       o download certo mesmo antes de uma futura troca física do template. */
    _xlsPut(ws,4,4,'Data de Plantio:');
    _xlsPut(ws,9,6,'Delineamento estatístico');
    _xlsPut(ws,15,0,'DESCRIÇÃO DOS TRATAMENTOS');
    [[1,1,status],[2,1,s.objetivo||s.descricao],[3,1,p.proposta],[3,3,p.ret],[3,5,p.cultivar||studyVariedade(s,q)],[3,7,p.equipamento],
      [4,1,s.codigo],[4,3,p.diretor],[4,5,isoToBR(p.plantio||studyPlantio(s,q))],[4,7,p.pressao],
      [5,1,p.municipio||lx.municipio],[5,3,protoTech],[5,5,isoToBR(p.emergencia)],[5,7,p.volumeCalda],
      [6,1,p.uf||lx.uf],[6,3,p.cultura||studyCultura(s,q)],[6,5,p.espacamento||q.espacamento],[6,7,p.ponta],
      [7,1,p.latitude||(ctr&&ctr[0].toFixed(6))],[7,3,s.alvo||p.alvo],[7,5,p.tamanhoParcela||(parc&&(parc.comprimento+'x'+parc.largura+' m'))],[7,7,p.bicos],
      [8,1,p.longitude||(ctr&&ctr[1].toFixed(6))],[8,3,isoToBR(s.dataInicio)],[8,5,p.populacao],[8,7,p.distanciaBico],
      [9,1,p.altitude],[9,3,isoToBR(p.termino)],[9,5,p.quadra||quadraNome(qid)],[9,7,s.delineamento||p.delineamento||'DBC'],
      [10,1,p.estacao||loc.nome],[10,3,s.tratamentos.length],[10,5,p.adjuvante],
      [11,1,p.endereco||lx.endereco],[11,3,s.numRepeticoes],[11,5,soloClasseRelatorio(qid,p)]
    ].forEach(function(x){_xlsPut(ws,x[0],x[1],x[2]);});
    var test=studyTestemunha(s);
    (s.tratamentos||[]).forEach(function(t,i){var r=17+i,nm=t.produto||'';if(t.id===test)nm+=(nm?' (testemunha)':'Testemunha');
      [[0,i+1],[1,nm],[2,t.ingredienteAtivo],[3,t.concentracao],[4,t.dose],[5,t.concentracaoAtivo],[6,s.numAplicacoes],[7,s.intervaloDias],[8,t.volume],[9,t.adjuvante]].forEach(function(x){_xlsPut(ws,r,x[0],x[1]);});
    });
    (s.aplicacoes||[]).slice().sort(function(a,b){return (a.data||'').localeCompare(b.data||'');}).slice(0,8).forEach(function(a,i){
      var c=12+i, ini=_aplClimaIni(a), fim=(a.fim&&a.fim.clima)||{};
      [[2,i+1],[3,isoToBR(a.data)],[4,(a.inicio&&a.inicio.hora)||''],[5,(a.fim&&a.fim.hora)||''],[6,ini.temp],[7,fim.temp],[8,ini.umidade],[9,fim.umidade],[10,ini.vento],[11,fim.vento],[12,ini.nebulosidade],[13,a.bbch]].forEach(function(x){_xlsPut(ws,x[0],c,x[1]);});
    });
    /* O arquivo-base traz fórmulas prontas em 21 blocos. Limpa primeiro todas
       as linhas de dados; em seguida escreve apenas avaliações/tratamentos que
       realmente existem. Os estilos do modelo permanecem intactos. */
    for(var _bi=0;_bi<21;_bi++){
      var _bc=11+8*_bi;
      _xlsClearValue(ws,15,_bc);
      for(var _br=17;_br<24;_br++)for(var _bcol=0;_bcol<8;_bcol++)_xlsClearValue(ws,_br,_bc+_bcol);
    }
    var blk=0,reps=Math.max(1,parseInt(s.numRepeticoes)||1);
    (s.avaliacoes||[]).slice().sort(function(a,b){return (a.data||'').localeCompare(b.data||'');}).forEach(function(a){(a.variaveis||[]).forEach(function(v){
      if(blk>=21)return;var c0=11+8*blk++, letras=_bioestatLetters(qid,s,a,v), rapido=statDBC(s,a,v);
      if(!Object.keys(letras).length&&rapido&&rapido.letras)letras=rapido.letras;
      try{ if(_avEhPrevia(s,a)) letras={}; }catch(e){} /* prévia: sem letras, nada foi aplicado ainda */
      _xlsPut(ws,15,c0,'AVALIAÇÃO — '+v+' · '+isoToBR(a.data)); _xlsPut(ws,16,c0+7,'grupo');
      function media(tid){var vals=[];for(var rr=1;rr<=reps;rr++){var rv=_avNota(a,{key:_avRowKey(tid,rr),tratId:tid,rep:rr},v,s),nn=parseFloat(String(rv==null?'':rv).replace(',','.'));if(isFinite(nn))vals.push(nn);}return vals.length?vals.reduce(function(x,y){return x+y;},0)/vals.length:null;}
      var mediaTest=test?media(test):null, _metX=_avMetodoEficacia(s,a,v);
      if(_metX.metodo==='ht') _xlsPut(ws,16,c0+6,'E% (H-T)'); else if(_metX.metodo==='previa') _xlsPut(ws,16,c0+6,'prévia'); else if(_metX.metodo==='ganho') _xlsPut(ws,16,c0+6,'± % test.'); else if(_metX.metodo==='inibicao') _xlsPut(ws,16,c0+6,'Inib. %');
      (s.tratamentos||[]).forEach(function(t,ti){var r=17+ti;_xlsPut(ws,r,c0,ti+1);
        for(var rp=1;rp<=Math.min(4,reps);rp++){var raw=_avNota(a,{key:_avRowKey(t.id,rp),tratId:t.id,rep:rp},v,s);_xlsPut(ws,r,c0+rp,raw);}
        var med=media(t.id);if(med!=null)_xlsPut(ws,r,c0+5,Math.round(med*100)/100);
        if(test&&t.id!==test){var ef=_avEficacia(s,a,v,t.id,mediaTest,med,_metX);if(ef!=null)_xlsPut(ws,r,c0+6,Math.round(ef*10)/10);}
        if(letras[t.id])_xlsPut(ws,r,c0+7,letras[t.id]);
      });
    });});
    _bioestatAppendSheet(wb,'Estatistica',_bioestatStatSheet(qid,s));
    _bioestatAppendSheet(wb,'Forense',_bioestatForensicSheet(qid,s));
    var nome=(s.codigo||'estudo').replace(/[^\w.-]+/g,'_')+'-Agracta.xlsx';
    XLSX.writeFile(wb,nome,{bookType:'xlsx',cellStyles:true});
    var _pend=_aJobs.filter(function(j){return !(cache&&cache.results&&cache.results[j.jobKey]);}).length;
    var _errs=0; if(cache&&cache.results)Object.keys(cache.results).forEach(function(k){if(cache.results[k]&&cache.results[k].ok===false)_errs++;});
    _stxToast(_pend?'✓ Planilha baixada; estatística rápida incluída e '+_pend+' '+_nP(_pend,'triagem avançada identificada','triagens avançadas identificadas')+'':(_errs?'✓ Planilha baixada; revise '+_errs+' '+_nP(_errs,'resultado','resultados')+' com alerta':'✓ Planilha completa: dados + estatística + forense'));
  }catch(e){console.error(e);alert('Não foi possível gerar a planilha: '+e.message);}
}
/* ============ EXPORTAR PARA O ARM (GDM Solutions) ============
   O EDE não tem formato público (ver vendor/arm-core.js). Sai uma planilha no
   jeito que o ARM recebe: colar pela coluna Plot. Aqui só se LÊ o estudo e se
   entrega ao motor; o motor decide numeração, abas e sugestões. */
function _armEntrada(qid,s,eppo){
  var q=data[qid]||{}, p=s.protocolo||{}, loc=(typeof LOCAIS!=='undefined'&&typeof QLOCAL!=='undefined'&&LOCAIS&&QLOCAL&&LOCAIS[QLOCAL[qid]])||{}, lx=loc.extras||loc||{};
  var ctr=null; try{ ctr=quadraCenter(qid); }catch(e){}
  var cultura=studyCultura(s,q)||p.cultura||'', alvoSci=String(s.alvoSci||'').trim(), alvo=String(s.alvo||p.alvo||'').trim();
  var ef=function(n,t){ try{ return (eppo&&n)?(eppo(n,t)||''):''; }catch(e){ return ''; } };
  var rows=_avRowsForStudy(s,true), testIds={};
  (s.tratamentos||[]).forEach(function(t){ if(t&&t.testemunha) testIds[t.id]=1; });
  var tst=studyTestemunha(s); if(tst) testIds[tst]=1;
  var resp=String(p.tecnico||p.diretor||'').trim();
  if(resp && typeof _identidadeEhEmail==='function' && _identidadeEhEmail(resp)) resp='';
  return {
    estudo:{codigo:s.codigo||'', titulo:s.objetivo||s.descricao||'', cultura:cultura, culturaEppo:ef(cultura,'cultura'),
      variedade:studyVariedade(s,q)||p.cultivar||'', alvo:alvo, alvoSci:alvoSci, alvoEppo:ef(alvoSci,'alvo')||ef(alvo,'alvo'),
      desenho:s.desenho, reps:s.numRepeticoes, plantio:studyPlantio(s,q)||p.plantio||'', local:p.estacao||loc.nome||quadraNome(qid),
      municipio:p.municipio||lx.municipio||'', uf:p.uf||lx.uf||'', latitude:p.latitude||(ctr&&ctr[0]), longitude:p.longitude||(ctr&&ctr[1]),
      tamanhoParcela:p.tamanhoParcela||'', responsavel:resp, fatorA:(s.fatoresSub||{}).a, fatorB:(s.fatoresSub||{}).b,
      doseUnidade:s.doseUnidade||'', hoje:todayISO()},
    tratamentos:(s.tratamentos||[]).map(function(t,i){ return {num:i+1, id:t.id, produto:t.produto, ingredienteAtivo:t.ingredienteAtivo,
      concentracao:t.concentracao, dose:t.dose, testemunha:!!testIds[t.id], nivelA:t.nivelA, nivelB:t.nivelB}; }),
    parcelas:rows.map(function(r){ var o=null; try{ o=(s.randomizado?(ensureStudyRandomizacao(s).ordem||[]):[]).find(function(x){ return x.tratId===r.tratId&&(parseInt(x.rep)||1)===r.rep; }); }catch(e){}
      return {key:r.key, tratId:r.tratId, tratNum:r.tratNum, rep:r.rep, campo:r.campo, colQL:o&&o.colQL!=null?o.colQL:null, parcelaPrincipal:o&&o.parcelaPrincipal!=null?o.parcelaPrincipal:null}; }),
    avaliacoes:(s.avaliacoes||[]).map(function(a){
      var prev=false; try{ prev=_avEhPrevia(s,a); }catch(e){}
      return {data:a.data||'', bbch:a.bbch||'', momento:a.momento||null, previa:prev,
        variaveis:(a.variaveis||[]).map(function(v){
          var cfg={}; try{ cfg=_avCfg(a,v); }catch(e){}
          var vals={}; rows.forEach(function(r){ vals[r.key]=_avNota(a,r,v,s); });
          return {nome:v, tipo:cfg.tipo||'pct', escalaMin:cfg.escalaMin, escalaMax:cfg.escalaMax, escalaModo:cfg.escalaModo, escalaNome:cfg.escalaNome, N:cfg.N, sub:cfg.sub, valores:vals};
        })};
    }),
    aplicacoes:(s.aplicacoes||[]).map(function(a){ var c={}; try{ c=_aplClimaIni(a)||{}; }catch(e){}
      return {data:a.data||'', bbch:a.bbch||'', horaInicio:(a.inicio&&a.inicio.hora)||'', horaFim:(a.fim&&a.fim.hora)||'', temp:c.temp, umidade:c.umidade, vento:c.vento}; })
  };
}
function _armWorkbook(res){
  var wb=XLSX.utils.book_new();
  res.abas.forEach(function(aba){
    var ws=XLSX.utils.aoa_to_sheet(aba.aoa), ncol=0;
    aba.aoa.forEach(function(l){ if(l.length>ncol) ncol=l.length; });
    var cols=[]; for(var c=0;c<ncol;c++){ var mx=8; for(var r=0;r<Math.min(aba.aoa.length,300);r++){ var x=aba.aoa[r][c]; mx=Math.max(mx,String(x==null?'':(typeof x==='object'?'00/00/0000':x)).length); } cols.push({wch:Math.min(mx+2,aba.nome==='Leia-me'?140:44)}); }
    ws['!cols']=cols;
    XLSX.utils.book_append_sheet(wb,ws,aba.nome);
  });
  return wb;
}
async function downloadStudyARM(qid,sid){
  try{
    await _libXLSX();
    var q=data[qid]||{}, s=(q.estudos||[]).find(function(x){return x.id===sid;}); if(!s)throw new Error('Estudo não encontrado.');
    if(typeof ArmCore==='undefined')throw new Error('O módulo do ARM não carregou. Atualize o app e tente de novo.');
    s=normalizeStudy(s);
    var eppo=null; try{ if(window.EppoCore) eppo=await EppoCore.carregar(); }catch(e){}
    var res=ArmCore.montar(_armEntrada(qid,s,eppo));
    var nome=(s.codigo||'estudo').replace(/[^\w.-]+/g,'_')+'-ARM.xlsx';
    XLSX.writeFile(_armWorkbook(res),nome,{bookType:'xlsx'});
    _stxToast('Planilha para o ARM baixada: '+res.colunas+' '+_nP(res.colunas,'coluna de avaliação','colunas de avaliação')+(res.avisos.length?'; veja os avisos no Leia-me':''));
  }catch(e){console.error(e);alert('Não foi possível gerar a planilha do ARM: '+e.message);}
}
function studyExport(qid,sid){
  var q=data[qid]||{}; var s=(q.estudos||[]).find(function(x){return x.id===sid;}); if(!s) return;
  s=normalizeStudy(s);
  var rec=buildStudyRecord(qid,s); _stxText=rec.text;
  _stxCopy(rec.text).then(function(ok){ _stxToast(ok?'✓ Registro copiado para a planilha':'Selecione no quadro e copie'); });
  showStudyExportModal(qid,s,rec.from,rec.to);
  var nb=document.getElementById('stxNdvi'); if(nb) nb.innerHTML='<div class="ndvi-status">Buscando NDVI do período ('+esc(isoToBR(rec.from))+' → '+esc(isoToBR(rec.to))+')…</div>';
  studyFetchNdvi(qid,rec.from,rec.to,function(arr,err){
    var b=document.getElementById('stxNdvi'); if(!b) return;
    if(err||!arr||!arr.length){ b.innerHTML='<div class="ndvi-status" style="color:var(--gp-text-3,#d9b)">NDVI: '+(err?esc(err):'sem dados no período (muita nuvem?)')+'</div>'; return; }
    var lines=['','NDVI DO PERÍODO (início → fim)','Data\tNDVI médio'];
    arr.forEach(function(d){ lines.push(d.date+'\t'+d.mean.toFixed(3)); });
    var f=arr[0], l=arr[arr.length-1], dv=l.mean-f.mean;
    lines.push('Variação\t'+(dv>=0?'+':'')+dv.toFixed(3)+' ('+f.mean.toFixed(2)+' → '+l.mean.toFixed(2)+')');
    _stxText=rec.text+'\n'+lines.join('\n');
    var ta=document.getElementById('stxText'); if(ta) ta.value=_stxText;
    b.innerHTML=serieSvg(arr)+'<div class="ndvi-status">NDVI '+f.mean.toFixed(2)+' → '+l.mean.toFixed(2)+' ('+(dv>=0?'+':'')+dv.toFixed(2)+') · '+arr.length+' datas no período</div>';
  });
}
function showStudyExportModal(qid,s,from,to){
  var m=document.getElementById('stxModal');
  if(!m){ m=document.createElement('div'); m.id='stxModal'; m.className='ndvi-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  var title=esc((s.codigo||'(sem código)')+' — '+quadraNome(qid));
  m.innerHTML='<div class="ndvi-modal-box" style="max-width:620px">'+
    '<div class="ndvi-modal-top"><b>'+title+'</b><button onclick="document.getElementById(\'stxModal\').style.display=\'none\'">✕</button></div>'+
    '<div class="ndvi-status"><b>Para a sua planilha (modelo.xls):</b> cabeçalho, tratamentos, clima e grade (a/b/c/d/média/E%/grupo) nas células certas — <b>sem rótulos nem seções extras</b>.<br>• <b>Modelo limpo</b>: cole em <b>A1</b> de uma cópia <b>em branco</b> do modelo (Excel ou Sheets).<br>• <b>Só dados</b>: no <b>Excel</b>, sobre o seu arquivo já preenchido — <b>Colar Especial → Pular células em branco</b> em A1 (preenche só os dados, não apaga nada).</div>'+
    '<textarea id="stxText" readonly style="width:100%;height:148px;box-sizing:border-box;background:var(--surface-2);color:var(--text);border:1px solid var(--border);border-radius:8px;font:11px/1.45 ui-monospace,Menlo,monospace;padding:8px;white-space:pre;overflow:auto">'+esc(_stxText)+'</textarea>'+
    '<div id="stxNdvi" style="margin-top:8px"></div>'+
    '<div class="gr-btns" style="margin-top:10px;flex-wrap:wrap"><button class="ndvi-ix" style="flex:1 1 46%;background:var(--acao-bg);color:var(--acao-ink);border-color:var(--acao-bg)" onclick="copyStudyModelo(\''+qid+'\',\''+s.id+'\')">Copiar modelo Agracta</button><button class="ndvi-ix" style="flex:1 1 46%;background:var(--acao-bg);color:var(--acao-ink);border-color:var(--acao-bg)" onclick="copyStudyDados(\''+qid+'\',\''+s.id+'\')">Só dados Agracta</button><button class="ndvi-ix" style="flex:1 1 46%" onclick="showStudyWorkbookFormats(\''+qid+'\',\''+s.id+'\')">'+ic('download',13)+' Escolher planilha</button><button class="ndvi-ix" style="flex:1 1 46%" onclick="_stxCopy(document.getElementById(\'stxText\').value).then(function(ok){_stxToast(ok?\'✓ Copiado (registro + NDVI)\':\'Selecione e copie\');})">Copiar tudo (livre)</button></div>'+
    '<div style="margin-top:10px;padding:9px;border:1px solid var(--ag-ok-line,#31513a);border-radius:9px"><b style="font-size:12px">Protocolo Sinergista</b><div class="ndvi-status">Segundo formato, em inglês, sem substituir o modelo Agracta.</div><div class="gr-btns" style="margin-top:7px;flex-wrap:wrap"><button class="ndvi-ix" style="flex:1 1 30%" onclick="copyStudySinergistaModelo(\''+qid+'\',\''+s.id+'\')">Copiar modelo</button><button class="ndvi-ix" style="flex:1 1 30%" onclick="copyStudySinergistaDados(\''+qid+'\',\''+s.id+'\')">Só dados</button><button class="ndvi-ix" style="flex:1 1 30%" onclick="downloadStudySinergista(\''+qid+'\',\''+s.id+'\')">'+ic('download',13)+' Baixar</button></div></div>'+
    '<div class="gr-btns" style="margin-top:10px"><button class="gr-cancel" style="flex:1" onclick="document.getElementById(\'stxModal\').style.display=\'none\'">Fechar</button></div>'+
  '</div>';
  m.style.display='flex';
}

function showD(id){
  if(id!==_qFinQuadra){ _qFinQuadra=id; _qFinAberto=false; }
  curV=id;
  var d=data[id]||{},dap=cDAP(d.plantio),st=estadioQuadra(id),ac=gC(d.cultura),pd=pD(d.plantio);
  var aHa=quadraAreaHa(id), ctr=quadraCenter(id), dim=quadraDims(id);
  var t=FEN[d.cultura]||FEN._,prog=0;
  if(dap!==null&&dap>=0){var tot=(t.length>=2)?t[t.length-2].m:120;prog=Math.min(100,(dap/tot)*100)}

  /* LABORATÓRIO: nada de cultura, DAP, área, progresso ou fenologia BBCH —
     não há planta plantada aqui. */
  var _lab=isQuadraLab(id), _labT=quadraLabCorTipo(id), _labC=labTipoCor(_labT);
  var h;
  if(_lab){
    h='<div class="panel-header" style="position:relative;border-bottom:1px solid '+_labC+'22"><button class="panel-x-tr" onclick="closeDetail()" aria-label="Fechar" title="Fechar">\u2715</button>'+
      '<div><div class="panel-qlbl" style="color:'+_labC+'">LABORAT\u00d3RIO</div><div class="panel-qid">'+esc(quadraNome(id))+'</div></div>'+
      '<div class="panel-sbox" style="background:'+_labC+'15;border:1px solid '+_labC+'55;margin-right:36px"><div class="panel-scode" style="color:'+_labC+'">'+ic(labTipoIcone(_labT),20)+'</div><div class="panel-slbl" style="color:'+_labC+'">'+esc(quadraLabRotulo(id)||'\u2014')+'</div></div></div>';
    h+='<div class="panel-body"><div class="info-grid">'+
      /* Mesma conta do pino no mapa: em andamento. Somar os finalizados aqui
         punha o painel em contradição com a lista logo abaixo dele, que já
         conta só os vivos ("ESTUDOS (0)" embaixo de um "ESTUDOS 6"). */
      '<div><div class="info-l">Estudos</div><div class="info-v">'+((typeof estudosAtivos==='function')?estudosAtivos(id).length:(d.estudos||[]).length)+'</div></div>'+
      '</div>';
    var _lp=quadraPonto(id)||ctr;
    if(_lp) h+='<div style="margin-top:12px;display:flex;gap:16px;flex-wrap:wrap;font-size:11px;color:var(--gp-text-3,#727c75);border-top:1px solid var(--gp-line,rgba(255,255,255,.09));padding-top:10px">'+
      '<span title="Onde o laborat\u00f3rio est\u00e1 marcado no mapa">'+ic('pin',12)+' <b style="color:var(--gp-text,#e9ede9)">'+_lp[0].toFixed(5)+', '+_lp[1].toFixed(5)+'</b></span></div>';
  }else{
  h='<div class="panel-header" style="position:relative;border-bottom:1px solid '+ac+'22"><button class="panel-x-tr" onclick="closeDetail()" aria-label="Fechar" title="Fechar">✕</button><div><div class="panel-qlbl" style="color:'+ac+'">Quadra</div><div class="panel-qid">'+esc(quadraNome(id))+'</div></div><div class="panel-sbox" title="Estádio BBCH '+esc(_acompFonteTexto(st))+'" style="background:'+st.c+'15;border:1px solid '+st.c+'55;margin-right:36px"><div class="panel-scode" style="color:'+st.c+'">'+esc(st.s)+'</div><div class="panel-slbl" style="color:'+st.c+'">'+esc(st.l)+'</div>'+(st.fonte&&st.fonte!=='tabela'?'<div class="panel-sobs">campo</div>':'')+'</div></div>';

  h+='<div class="panel-body"><div class="info-grid"><div><div class="info-l">Cultura</div><div class="info-v" style="color:'+ac+'">'+esc(d.cultura||"\u2014")+'</div></div><div><div class="info-l">Cultivar</div><div class="info-v">'+esc(d.cultivar||"\u2014")+'</div></div><div><div class="info-l">Plantio</div><div class="info-v">'+(pd?pd.toLocaleDateString("pt-BR"):"\u2014")+'</div></div><div><div class="info-l">DAP</div><div class="info-v" style="color:'+st.c+'">'+(dap!==null?(dap>=0?dap+" dias":"em "+Math.abs(dap)+"d"):"\u2014")+'</div></div><div><div class="info-l">\u00c1rea</div><div class="info-v">'+(aHa!=null?aHa.toFixed(2).replace('.',',')+" ha":d.area?String(d.area).replace('.',',')+" ha":"\u2014")+'</div></div><div><div class="info-l">Est\u00e1gio</div><div class="info-v" style="color:'+st.c+'">'+esc(st.l)+'</div></div></div>';

  h+='<div style="margin-top:12px;display:flex;gap:16px;flex-wrap:wrap;font-size:11px;color:var(--gp-text-3,#727c75);border-top:1px solid var(--gp-line,rgba(255,255,255,.09));padding-top:10px">'+
     '<span title="Área calculada do polígono">'+ic('ruler',12)+' <b style="color:var(--gp-text,#e9ede9)">'+(aHa!=null?aHa.toFixed(2).replace('.',',')+' ha':'—')+'</b> <span style="color:var(--gp-text-3,#727c75)">medida</span></span>'+
     (dim?'<span title="Comprimento × largura — retângulo de menor área que encaixa na quadra (medido ao longo dos eixos dela)">'+ic('ruler',12)+' <b style="color:var(--gp-text,#e9ede9)">'+Math.round(dim.comprimento)+' &times; '+Math.round(dim.largura)+' m</b> <span style="color:var(--gp-text-3,#727c75)">C&times;L</span></span>':'')+
     (ctr?'<span title="Coordenadas do centro da quadra">'+ic('pin',12)+' <b style="color:var(--gp-text,#e9ede9)">'+ctr[0].toFixed(5)+', '+ctr[1].toFixed(5)+'</b></span>':'')+
     '</div>';
  try{ h+=soloBlocoHtml(id); }catch(e){}
  var _cs=getCulturas(d);
  if(_cs.length>=2){
    h+='<div class="cult-list"><div class="cult-list-t">Culturas ('+_cs.length+')</div>';
    _cs.forEach(function(c){
      var cdap=cDAP(c.plantio), cst=estadioQuadra(id,null,c.cultura,c.plantio), cc=gC(c.cultura);
      h+='<div class="cult-item"><span class="cult-dot" style="background:'+cc+'"></span>'+
         '<span class="cult-name" style="color:'+cc+'">'+esc(c.cultura)+'</span>'+
         (c.cultivar?'<span class="cult-cv">'+esc(c.cultivar)+'</span>':'')+
         '<span class="cult-st" style="color:'+cst.c+'">'+esc(cst.s)+(cdap!=null?' · '+(cdap>=0?cdap+'d':'em '+Math.abs(cdap)+'d'):'')+'</span></div>';
    });
    h+='</div>';
  }
  if(dap!==null&&dap>=0)h+='<div class="prog-wrap"><div class="prog-top"><span class="prog-t">Progresso</span><span class="prog-p">'+Math.round(prog)+'%</span></div><div class="prog-bar"><div class="prog-fill" style="width:'+prog+'%;background:linear-gradient(90deg,'+ac+','+st.c+')"></div></div></div>';

  /* Observado fora dos códigos da tabela (ex.: 65): acende a faixa que o contém. */
  var _fenAt=-1, _stN=parseInt(st.s,10);
  for(var _fi=0;_fi<t.length;_fi++){ if(t[_fi].m>=9999)continue; var _fn=parseInt(t[_fi].s,10); if(t[_fi].s===st.s || (isFinite(_stN)&&isFinite(_fn)&&_fn<=_stN)) _fenAt=_fi; }
  h+='<div class="fen-wrap"><div class="fen-title">Fenologia · escala BBCH'+(st.fonte&&st.fonte!=='tabela'?' · <span class="fen-obs">campo</span>':'')+'</div><div class="fen-row">';
  for(var i=0;i<t.length;i++){if(t[i].m>=9999)continue;var a=(i===_fenAt);h+='<div class="fen-item"'+(a?' style="background:'+t[i].c+'22;border-color:'+t[i].c+'"':'')+'><div class="fen-code"'+(a?' style="color:'+t[i].c+'"':'')+'>'+esc(t[i].s)+'</div><div class="fen-dap"'+(a?' style="color:'+t[i].c+'"':'')+'>\u2264'+t[i].m+'d</div></div>'}
  h+='</div></div>';
  try{ h+=acompHtml(id); }catch(e){ console.warn('acompanhamento:',e); }
  }

  /* ESTUDOS: EM ANDAMENTO PRIMEIRO, FINALIZADOS ATRÁS DE UM BOTÃO.
     A lista era uma só, em ordem de cadastro, e o encerrado ficava no meio dos
     que estão rodando. Quem abre a ficha da quadra faz UMA pergunta — "o que
     está andando aqui?" — e precisava conferir estudo por estudo para
     responder. O finalizado não sai do app: ele sai da frente. */
  var _todos=(d.estudos||[]);
  var _fim=_todos.filter(function(x){ return typeof estudoFinalizado==='function'&&estudoFinalizado(x); });
  var _vivos=_todos.filter(function(x){ return _fim.indexOf(x)<0; });

  h+='<div class="studies-wrap"><div class="studies-head"><div class="studies-title">Estudos ('+_vivos.length+')</div><span class="studies-adds"><button class="studies-add" onclick="openImportProtocolo(\''+id+'\')" title="Criar o estudo a partir das células copiadas de uma planilha de protocolo">Planilha</button>'+(isQuadraLab(id)?'':'<button class="studies-add" onclick="planejarEnsaio(\''+id+'\')" title="Desenhar as parcelas no mapa e calcular o drone antes de cadastrar o estudo">Planejar</button>')+'<button class="studies-add" onclick="openStudyEdit(\''+id+'\',null)">+ Adicionar</button></span></div>';

  if(!_todos.length){
    h+='<div class="q-noest" style="font-size:10px;text-align:center;padding:14px;font-style:italic;border-radius:6px">Nenhum estudo cadastrado '+(isQuadraLab(id)?'neste laboratório':'nesta quadra')+'</div>';
  }else if(!_vivos.length){
    /* Tem estudo, mas nenhum rodando. Dizer "nenhum cadastrado" aqui seria
       mentira — e esconderia que o histórico está logo abaixo. */
    h+='<div class="q-noest" style="font-size:10px;text-align:center;padding:14px;font-style:italic;border-radius:6px">Nenhum estudo em andamento nesta quadra</div>';
  }else{
    _vivos.forEach(function(study){ h+=renderStudyCard(id,study); });
  }
  if(_fim.length){
    h+='<button type="button" class="studies-fim-t" aria-expanded="'+(_qFinAberto?'true':'false')+'" onclick="toggleEstudosFinalizados()">'+
       '<span class="studies-fim-c" aria-hidden="true">'+(_qFinAberto?'▾':'▸')+'</span>'+
       _fim.length+' finalizado'+(_fim.length>1?'s':'')+'</button>';
    if(_qFinAberto){
      h+='<div class="studies-fim-lista">';
      _fim.forEach(function(study){ h+=renderStudyCard(id,study); });
      h+='</div>';
    }
  }
  h+='</div>';

  /* NDVI é satélite sobre polígono: laboratório não tem nem um nem outro. */
  h+='</div><div class="panel-btns">'+
     /* No laboratório o lugar do NDVI fica com a análise probit: uma ferramenta
        a mais, que não depende de estudo nenhum (cola os dados, sai a DL50). */
     (_lab?('<button class="p-btn" style="background:var(--gp-s2,#f0f1f3);color:var(--gp-text,#2b3138);border:1px solid var(--gp-line,#d7dbe0)" onclick="abrirProbit(\''+id+'\')" title="Curva dose-resposta, DL50 e comparação de populações">'+ic('curve',14)+' Probit</button>')
         :'<button class="p-btn" style="background:var(--gp-s2,#f0f1f3);color:var(--gp-text,#2b3138);border:1px solid var(--gp-line,#d7dbe0)" onclick="ndviSerie(\''+id+'\')">'+ic('sat',14)+' NDVI</button>')+
     '<button class="p-btn" style="background:var(--gp-s2,#f0f1f3);color:var(--gp-text,#2b3138);border:1px solid var(--gp-line,#d7dbe0)" onclick="navStartQuadra(\''+id+'\')">'+ic('pin',14)+' Ir até</button>'+
     '<button class="p-btn p-btn-edit" onclick="openE(\''+id+'\')">'+(_lab?'Editar laborat&oacute;rio':'Editar quadra')+'</button></div>';
  document.getElementById("dPnl").innerHTML=h;
  document.getElementById("dOvl").classList.add("open");
}

/* Recolhido por padrão, e recolhido DE NOVO a cada quadra que se abre: quem
   abriu o histórico numa quadra não pediu para abri-lo em todas. Dentro da
   mesma quadra ele fica como foi deixado, senão o clique de abrir se desfaria
   sozinho na primeira repintura. */
var _qFinAberto=false, _qFinQuadra=null;
function toggleEstudosFinalizados(){
  _qFinAberto=!_qFinAberto;
  if(typeof curV!=='undefined'&&curV) showD(curV);
}
function renderStudyCard(qid,study){
  study=normalizeStudy(study);
  /* ESTUDO FINALIZADO NÃO TEM PRÓXIMO: ele acabou. nextEventV2() não sabe disso
     — devolve o primeiro evento ainda não registrado a partir de ontem, e um
     estudo encerrado hoje com avaliação marcada para hoje aparecia com a
     etiqueta vermelha "HOJE" no cartão. Etiqueta de urgência em ensaio
     terminado é a pior forma de ruído: ela compete com o que está rodando
     de verdade. A regra já valia na ficha do estudo; faltava no cartão. */
  var fim=(typeof estudoFinalizado==='function')&&estudoFinalizado(study);
  var ne=fim?null:nextEventV2(study);
  var nextHtml='',cls='normal';
  if(ne){
    var diff=ne.diff;
    var label=diff===0?'HOJE':(diff<0?'atrasado '+Math.abs(diff)+'d':'em '+diff+'d');
    cls=diff<=0?'urgent':(diff<=3?'soon':'normal');
    var tname=ne.ev.type==='apl'?('Aplicação '+ne.ev.idx+'/'+ne.ev.total):('Avaliação'+(ne.ev.tipo?' — '+ne.ev.tipo:''));
    nextHtml='<div class="study-card-v2-next '+cls+'"><span>'+esc(tname)+'</span><span>'+label+'</span></div>';
  }
  var code=study.codigo||study.nome||'(sem código)';
  var h='<div class="study-card-v2'+(fim?' finalizada':'')+'" onclick="openStudyDetail(\''+qid+'\',\''+study.id+'\')">';
  h+='<button onclick="event.stopPropagation();studyExport(\''+qid+'\',\''+study.id+'\')" title="Copiar dados do estudo + NDVI para a planilha" aria-label="Copiar estudo '+esc(code)+'" style="float:right;background:rgba(31,36,42,.05);border:1px solid var(--gp-line,#d7dbe0);color:var(--gp-text,#3a4149);border-radius:9px;padding:0;min-width:40px;min-height:36px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;cursor:pointer;margin:-6px -4px 0 6px">'+ic('copy',14)+'</button>';
  h+='<div class="study-card-v2-codigo">'+(fim?'<span class="study-lock" aria-hidden="true">'+ic('lock',12)+'</span> ':'')+esc(code)+'</div>';
  if(study.descricao)h+='<div class="study-card-v2-desc">'+esc(study.descricao.slice(0,100))+(study.descricao.length>100?'…':'')+'</div>';
  h+='<div class="study-card-v2-meta">';
  h+='<span>'+study.tratamentos.length+' trat. × '+study.numRepeticoes+' rep.</span>';
  /* Início real = 1ª aplicação registrada (como no dossiê); sem ela, a prevista. Uso 6. */
  var _ini=(study.aplicacoes||[]).map(function(a){return String(a&&a.data||'');}).filter(function(d){return /^\d{4}-\d{2}-\d{2}$/.test(d);}).sort()[0];
  if(_ini)h+='<span>início '+esc(isoToBR(_ini))+'</span>';
  else if(study.dataInicio)h+='<span>início previsto '+esc(isoToBR(study.dataInicio))+'</span>';
  h+='<span>'+study.aplicacoes.length+' '+_nP(study.aplicacoes.length,'aplicação feita','aplicações feitas')+'</span>';
  var _avFt=AvaliacaoCore.estudo(study).concluidas, _avTt=(study.avaliacoes||[]).length;
  h+='<span>'+_avFt+' de '+_avTt+' aval. concluídas</span>';
  h+='</div>';
  /* Quando terminou, e por quem. É o que substitui a etiqueta de próximo
     evento: o cartão continua dizendo algo sobre o tempo, só que a verdade. */
  if(fim){
    var _fq=(study.finalizacao&&study.finalizacao.por)||'';
    var _fe='';
    try{ _fe=_agFormatDateTime(study.finalizacao.em); }catch(e){ _fe=String(study.finalizacao.em||''); }
    h+='<div class="study-card-v2-fim">Finalizado em '+esc(_fe)+(_fq?(' · '+esc(_fq)):'')+'</div>';
  }
  h+=nextHtml;
  h+='</div>';
  return h;
}

function closeDetail(){document.getElementById("dOvl").classList.remove("open");curV=null}

/* ============ QUADRA EDIT ============ */
/* ===== Multi-cultura: cada quadra pode ter 1+ culturas (cons\u00f3rcio/rota\u00e7\u00e3o) =====
   data[id].culturas = [{cultura,cultivar,plantio}, ...]; a 1\u00aa \u00e9 a PRINCIPAL e espelha
   cultura/cultivar/plantio (compat com cor/r\u00f3tulo/fenologia/agenda). */
function getCulturas(d){
  if(!d) return [];
  if(Array.isArray(d.culturas) && d.culturas.length) return d.culturas.filter(function(c){return c&&c.cultura;});
  if(d.cultura) return [{cultura:d.cultura, cultivar:d.cultivar||'', plantio:d.plantio||''}];
  return [];
}
var _ecRows=[];
function ecReadRows(){
  var rows=document.querySelectorAll('#ecRows .e-cult-row');
  _ecRows=[].map.call(rows,function(r){ return {
    cultura:(r.querySelector('.ec-c')||{}).value||'',
    cultivar:(r.querySelector('.ec-v')||{}).value||'',
    plantio:_plantioISO((r.querySelector('.ec-p')||{}).value||'')
  }; });
}
function renderEcRows(){
  var box=document.getElementById('ecRows'); if(!box) return;
  box.innerHTML=_ecRows.map(function(c,i){
    return '<div class="e-cult-row" data-i="'+i+'">'+
      '<div class="e-cult-head"><span class="e-cult-n">Cultura '+(i+1)+(i===0?' \u00b7 principal':'')+'</span>'+(_ecRows.length>1?'<button type="button" class="e-cult-del" onclick="ecDelRow('+i+')">\u2715</button>':'')+'</div>'+
      '<input class="e-inp ec-c" list="clOpts" value="'+esc(c.cultura||'')+'" placeholder="Cultura (escolha ou digite uma nova)" autocomplete="off">'+
      '<div class="e-row" style="margin-top:6px"><input class="e-inp ec-v" value="'+esc(c.cultivar||'')+'" placeholder="Cultivar"><input class="e-inp ec-p" type="date" aria-label="Plantio" title="Plantio" value="'+esc(_plantioISO(c.plantio))+'"></div>'+
    '</div>';
  }).join('');
}
function ecAddRow(){ ecReadRows(); _ecRows.push({cultura:'',cultivar:'',plantio:''}); renderEcRows(); }
function ecDelRow(i){ ecReadRows(); _ecRows.splice(i,1); if(!_ecRows.length)_ecRows.push({cultura:'',cultivar:'',plantio:''}); renderEcRows(); }
function openE(id){
  closeDetail();curE=id; ensureLocais();
  var d=data[id]||{};
  var _medHa=quadraAreaHa(id);
  _ecRows=getCulturas(d).map(function(c){return {cultura:c.cultura,cultivar:c.cultivar||'',plantio:c.plantio||''};});
  if(!_ecRows.length)_ecRows=[{cultura:'',cultivar:'',plantio:''}];
  var dl='<datalist id="clOpts">'+CL.map(function(c){return '<option value="'+esc(c)+'">';}).join('')+'</datalist>';
  var curLoc=(QLOCAL[id]||HOME_LOCAL);
  var locOpts=Object.keys(LOCAIS).map(function(lid){ return '<option value="'+lid+'"'+(curLoc===lid?' selected':'')+'>'+esc(LOCAIS[lid].nome)+'</option>'; }).join('');
  /* Laborat\u00f3rio: nome, local e especialidade. Cultura, cultivar, plantio e \u00e1rea
     n\u00e3o existem aqui \u2014 pedir isso \u00e9 o que fazia a tela parecer de outro app. */
  var _lab=isQuadraLab(id);
  document.getElementById("ePnl").innerHTML=
    /* Mesmo desenho da nota de campo: ✕ no canto, rótulos e botões em letra normal. */
    '<button class="panel-x-tr" onclick="closeEdit()" aria-label="Fechar" title="Fechar">\u2715</button>'+
    '<div class="edit-title">'+(_lab?'Editar laborat\u00f3rio':'Editar quadra')+'</div>'+dl+
    '<label class="e-lbl">'+(_lab?'Nome do laborat\u00f3rio':'Nome da quadra')+'</label><input id="eqnome" class="e-inp" value="'+esc(quadraNome(id))+'" placeholder="'+(_lab?'Ex.: Lab. Bioensaios':'Ex.: A1')+'" autocomplete="off">'+
    '<label class="e-lbl">Local</label><select id="eqloc" class="e-inp">'+locOpts+'</select>'+
    (_lab
      ? ''
      : '<label class="e-lbl">Culturas</label><div id="ecRows"></div>'+
        '<button type="button" class="e-add-cult" onclick="ecAddRow()">+ Adicionar cultura</button>'+
        '<label class="e-lbl">\u00c1rea (ha)'+(_medHa!=null?' <span style="color:var(--gp-text-3,#8aa88a);font-weight:400">\u00b7 medida do mapa: '+_medHa.toFixed(2).replace('.',',')+'</span>':'')+'</label><input id="ea" class="e-inp" value="'+(_medHa!=null?_medHa.toFixed(2).replace('.',','):(d.area!=null?String(d.area).replace('.',','):""))+'" placeholder="'+(_medHa!=null?_medHa.toFixed(2).replace('.',','):"1,0")+'" type="text" inputmode="decimal">'
    )+
    '<div class="e-btns"><button class="e-btn e-save" onclick="saveE()">Salvar</button><button class="e-btn e-cancel" onclick="closeEdit()">Cancelar</button></div>'+
    '<button type="button" class="e-btn-del" onclick="deleteQuadraFromEdit()">'+(_lab?'Excluir laborat\u00f3rio':'Excluir quadra')+'</button>';
  document.getElementById("ePnl").style.position="relative";
  if(!_lab) renderEcRows();
  document.getElementById("eOvl").classList.add("open");
}
function closeEdit(){document.getElementById("eOvl").classList.remove("open");curE=null}
function saveE(){
  if(!curE)return;
  /* Renomear (atualiza só o nome de exibição; o id interno não muda) */
  var novoNome=((document.getElementById('eqnome')||{}).value||'').trim();
  if(novoNome && novoNome!==quadraNome(curE)){
    ensureLocais();
    var loc=QLOCAL[curE]||HOME_LOCAL;
    var dup=quadrasDoLocal(loc).some(function(q){ return q!==curE && quadraNome(q).toLowerCase()===novoNome.toLowerCase(); });
    if(dup){ alert('Já existe uma quadra chamada "'+novoNome+'" neste local.'); return; }
    QNOME[curE]=novoNome; _touchQNome(curE); saveQNome();
  }
  /* Mover para outro local */
  var novoLoc=((document.getElementById('eqloc')||{}).value)||'';
  if(novoLoc && LOCAIS[novoLoc] && novoLoc!==(QLOCAL[curE]||HOME_LOCAL)){
    var nm=quadraNome(curE);
    var dupDest=quadrasDoLocal(novoLoc).some(function(q){ return q!==curE && quadraNome(q).toLowerCase()===nm.toLowerCase(); });
    if(dupDest){ alert('No local de destino já existe uma quadra "'+nm+'". Renomeie antes de mover.'); return; }
    QLOCAL[curE]=novoLoc; _touchQLocal(curE); saveQLocal();
  }
  var prev=data[curE]||{};
  var ehLab=(prev.tipo==='lab');
  if(!ehLab) ecReadRows();
  var culturas=ehLab?[]:_ecRows.filter(function(c){return c.cultura;}).map(function(c){return {cultura:c.cultura,cultivar:(c.cultivar||'').trim(),plantio:(c.plantio||'').trim()};});
  var estudos = prev.estudos||[];
  var prim = culturas[0]||{cultura:'',cultivar:'',plantio:''};
  var elArea=document.getElementById("ea");   /* não existe na tela de laboratório */
  data[curE]={
    cultura:prim.cultura, cultivar:prim.cultivar, plantio:prim.plantio,
    culturas:culturas,
    area:(elArea?(_numBR(elArea.value,null)||null):(ehLab?null:prev.area)),   /* "0,35" do teclado do iPhone */
    estudos:estudos,
    _deletedStudies:prev._deletedStudies, /* preserva lápides de estudos (antes, editar a quadra as apagava) */
    _ts:_agoraTS() /* carimbo: no merge, a edição mais nova vence */
  };
  /* O objeto acima é montado do ZERO — sem isto, salvar a tela de edição
     transformava o laboratório de volta em quadra de campo e perdia o ponto
     dele no mapa. */
  /* Pela mesma razão, o solo tem de ser carregado adiante: ele é derivado do
     polígono, não da tela de edição, então nada aqui saberia recriá-lo. Sem esta
     linha, abrir e salvar a quadra apagaria a classificação — e em silêncio. */
  if(prev.solo) data[curE].solo=prev.solo;
  /* E o resto que a tela não mostra (acompanhamento da cultura e o que mais
     vier) vai junto: antes, editar a cultura apagava as visitas de BBCH. */
  Object.keys(prev).forEach(function(k){ if(!(k in data[curE]) && prev[k]!==undefined) data[curE][k]=prev[k]; });
  if(ehLab){
    data[curE].tipo='lab';
    data[curE].ponto=prev.ponto;
  }
  save();
  closeEdit();render();renderLeg();updateAgendaBadge();
  if(curV)showD(curV);
}

function deleteStudy(qid,sid,skipConfirm){
  /* Estudo finalizado esta assinado e com a estatistica congelada: apagar sem
     passar por Reabrir deixaria a trilha sem o motivo da baixa. */
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  if(!_papelPermite('excluir')) return;
  requireDeletePassword('Excluir este estudo e seus resultados.', function(){
    safetyBackup('antes de excluir estudo');
    var q=data[qid];if(!q||!q.estudos)return;
    _markDeleted(q,'_deletedStudies',sid);
    q.estudos=q.estudos.filter(function(s){return s.id!==sid});
    save();
    render();updateAgendaBadge();
    showD(qid);
  });
}


/* ============ ESCALAS BBCH POR CULTURA ============
  Fontes:
  - Soja: Munger et al. 1998 (BBCH) + Fehr & Caviness 1977 (V/R)
  - Algodão: Munger et al. 1998
  - Café: Arcila-Pulgarín et al. 2002
  - Milho: Weber & Bleiholder 1990; Lancashire et al. 1991
  - Feijão/Tomate/Cana/outros: Monografia BBCH geral (Hack et al. 1992; Meier 2001)
*/

/* ===== FENOLOGIA — PONTE PARA O MOTOR ======================================
   As escalas BBCH moraram aqui dentro por muito tempo, e cresceram: são 28
   escalas, 120 culturas e 654 estádios. Isso é CONTEÚDO, não interface, e
   conteúdo que não se consegue testar fora do navegador é conteúdo que ninguém
   confere. Mudaram de endereço para vendor/bbch-core.js — nenhum estádio foi
   alterado na mudança.

   O que ficou aqui é o que depende do aparelho: saber se a quadra é de
   laboratório e pintar o aviso na tela. Estas funções continuam existindo com
   os mesmos nomes porque a interface inteira as chama assim. ================= */
function _nucleoBBCH(){
  return (typeof window!=='undefined' && window.BBCHCore) ? window.BBCHCore
       : (typeof BBCHCore!=='undefined' ? BBCHCore : null);
}
/* §7-bis. O BBCH estava guardado POR ACIDENTE: só não aparecia no laboratório
   porque a lista vinha vazia sem cultura. Uma quadra convertida de campo que
   tivesse mantido data[qid].cultura voltava a mostrar fenologia de planta num
   ensaio de placa. Guarda acidental é guarda que volta a falhar quando o dado
   reaparece — então a pergunta é explícita: existe planta aqui? */
function bbchListDaQuadra(qid, cultura){
  if(typeof isQuadraLab==='function' && isQuadraLab(qid)) return null;
  return getBBCHList(cultura);
}
function getBBCHList(cultura){
  var N=_nucleoBBCH(); return N?N.listaDe(cultura):null;
}
/* De onde vem a escala desta cultura, e em que NÍVEL: própria, do grupo que a
   norma define, ou a escala geral da BBCH. O nível é o que a tela mostra e o
   que a folha precisa saber para não apresentar uma coisa como se fosse outra. */
function getBBCHOrigem(cultura){
  var N=_nucleoBBCH(); return N?N.origemDe(cultura):null;
}
/* Aviso para as telas que oferecem o seletor. Escala própria não gera aviso:
   nada a dizer é melhor que um aviso que se aprende a ignorar. */
function bbchAvisoHtml(cultura){
  var o=getBBCHOrigem(cultura);
  if(!o || o.propria) return '';
  var cor = (o.nivel==='geral') ? ['#2a210c','#6b531b','#ffd98a'] : ['#101c26','#2b4c66','#a9d3f0'];
  return '<div style="margin:-4px 0 8px;padding:8px 10px;border-radius:9px;font-size:11px;line-height:1.5;'+
    'background:'+cor[0]+';border:1px solid '+cor[1]+';color:'+cor[2]+'">'+
    (o.nivel==='geral'?'⚠ ':'ℹ ')+'<b>'+esc(cultura)+':</b> '+esc(o.rotulo)+'. '+esc(o.nota)+'</div>';
}
function getBBCHInfo(cultura,code){
  var N=_nucleoBBCH(); return N?N.infoDe(cultura,code):null;
}

/* Como um estádio GRAVADO se apresenta hoje. Existe porque a limpeza do mapa
   deixou registros órfãos: um ensaio de eucalipto que gravou "89" o fez quando o
   app servia a escala do citros. O código continua guardado — apagá-lo seria
   reescrever o passado — mas ele não pode mais aparecer como se fosse
   interpretável. Sem escala, a tela diz que não há escala; com escala emprestada,
   diz de quem é a fase. Silêncio aqui viraria "BBCH 89" sozinho, que o leitor
   completa sozinho e erra. */
function bbchRotulo(cultura, code){
  if(!code) return '';
  var o=(typeof getBBCHOrigem==='function')?getBBCHOrigem(cultura):null;
  if(!o) return 'BBCH '+code+' · sem escala para '+(cultura||'esta cultura');
  var info=getBBCHInfo(cultura,code);
  if(!info) return 'BBCH '+code+' · fora da escala de '+(cultura||'esta cultura');
  /* O sufixo só entra na ESCALA GERAL, onde os rótulos são genéricos e o leitor
     precisa saber disso para não ler "Floração" como fenologia daquela espécie.
     No grupo ele não entra: a escala do grupo É a escala daquela cultura segundo
     a norma, e repetir isso em todo registro vira ruído que se aprende a pular. */
  return 'BBCH '+code+' · '+info.fase+(o.nivel==='geral'?' (escala geral)':'');
}

/* Identificação efetiva do ensaio. A quadra é somente o padrão geográfico;
   quando o estudo declara outra cultura/variedade/plantio, é esse contexto que
   deve aparecer no painel, no BBCH, nas planilhas e nas figuras. Centralizar a
   regra evita o erro perigoso de cadastrar soja numa quadra de café e continuar
   recebendo a escala fenológica do café durante aplicação e avaliação. */
function studyCultura(study,q){
  return String((study&&study.cultura)||'').trim() || String((q&&q.cultura)||'').trim();
}
function studyVariedade(study,q){
  return String((study&&study.variedade)||'').trim() || String((q&&q.cultivar)||'').trim();
}
function _plantioISO(v){ v=String(v==null?'':v).trim(); if(!v) return ''; var i=''; try{ i=_impDateISO(v); }catch(e){} return i||v; }
function studyPlantio(study,q){
  /* O plantio era texto livre "dd/mm/aaaa" e era gravado assim. Quem compara
     datas (forense: "aplicação antes do plantio") comparava esse texto com ISO e
     acusava TODAS as aplicações. Sai sempre em ISO; o que não é data sai como está. */
  var r=String((study&&study.plantio)||'').trim() || String((q&&q.plantio)||'').trim();
  return _plantioISO(r);
}

/* ============ NOVO SISTEMA DE ESTUDOS ============
  Estrutura de um estudo:
  {
    id:"s...",
    codigo:"EST-2026-0847",        // Código destacado
    descricao:"Avaliação de ...",   // Objetivo/descrição (livre)
    dataInicio:"2026-04-01",        // 1ª aplicação (ISO)
    intervaloDias:14,               // Intervalo entre aplicações
    numAplicacoes:3,
    tratamentos:[                   // Tabela de tratamentos
      {id:"T1", produto:"...", dose:"0.5 L/ha", volume:"200 L/ha", obs:""},
      ...
    ],
    numRepeticoes:4,                // Padrão, editável
    aplicacoes:[                    // Histórico de aplicações realizadas
      {id, data:"ISO", bbch:"65", obs:""}
    ],
    avaliacoes:[                    // Histórico de avaliações
      {id, data:"ISO", tipo:"Severidade", bbch:"71", obs:""}
    ]
  }
*/

var TIPOS_AVALIACAO = [
  "Prévia",
  "Incidência",
  "Severidade",
  "Fitotoxicidade",
  "Produção",
  "Stand de plantas",
  "Altura",
  "População de insetos",
  "Eficácia",
  "Outro"
];

function newStudy(){
  var _autor='';
  var _autorEmail='';
  try{ _autor=_currentUserName()||''; }catch(e){}
  try{ _autorEmail=(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''; }catch(e){}
  return {
    id:uid(),
    /* Responsável capturado na criação. Sem isto, a folha BPL usava o nome de
       quem ABRIU o documento depois, que pode ser outra pessoa. */
    autor:_autor,
    autorEmail:_autorEmail,
    codigo:"",
    descricao:"",
    tipoEstudo:"",        /* dirige o catálogo de variáveis da avaliação */
    dataInicio:"",
    intervaloDias:14,
    numAplicacoes:1,
    tratamentos:[],
    numRepeticoes:4,
    volumeMorto:0,        /* mL — calda que fica no pulverizador/mangueira */
    numFrascos:1,         /* frascos por preparo de calda */
    capacidadeFrasco:0,   /* L — 0 = não confere capacidade */
    /* JANELA DO PROTOCOLO: em que condições a aplicação DEVIA acontecer.
       Objeto vazio = nada declarado, e aí o app se cala como sempre fez.
       Ver vendor/janela-core.js. */
    janela:{},
    /* preparo no laboratório (só usado quando a quadra é do tipo 'lab') */
    labVolumeMl:50,       /* mL — volume do pote; 50 = falcon */
    labFonteTipo:'gL',    /* gL | gkg | mae | puro */
    labFonteValor:'',     /* valor do rótulo / ppm da solução-mãe */
    labPureza:'',         /* % — vazio = 100 */
    labDensidade:'',      /* g/mL — vazio = 1,00 (obrigatória para g/kg) */
    /* Como a dose dos tratamentos é definida. Declarado UMA vez no cadastro em
       vez de adivinhado a cada leitura: é o que faz o rótulo do gráfico e da
       tabela dizerem "500 mL/ha" em vez de chutar L/ha, e o que decide qual
       receita a calculadora do laboratório abre. */
    doseModo:'campo',     /* campo | ppm */
    /* '' | L/ha | mL/ha | g/ha | kg/ha | mg/ha — só vale em doseModo 'campo'.
       VAZIO É ESTADO LEGÍTIMO: quer dizer "ninguém declarou ainda", e não se
       resolve por chute. O padrão era 'L/ha', e o chute não ficava no rótulo:
       o motor de campo lê L/ha como valor×1000 em mL de LÍQUIDO, então um
       tratamento escrito só como "10", pensado em g/ha, virava 10.000 mL/ha —
       mil vezes maior e sólido virando líquido. Agora quem não declarou é
       PERGUNTADO antes de calcular. Ver doseUnidadePendente(). */
    doseUnidade:'',
    /* ===== DESENHO EXPERIMENTAL ==========================================
       'dbc'    — blocos ao acaso dentro de UMA quadra. É tudo que existia.
       'faixas' — cada tratamento ocupa uma FAIXA/área própria, possivelmente
                  em quadras diferentes (o caso do Bosqueiro: item de teste em
                  1 ha, produto do produtor em 1 ha, testemunha em 6 plantas).

       Em faixas o tratamento NÃO é repetido: ele aparece uma vez, num pedaço
       contíguo de terra. Medir vinte pontos dentro da faixa não gera vinte
       repetições — gera vinte medidas do mesmo pedaço, e a diferença entre
       faixas carrega solo, declive e bordadura junto com o produto. Isso é
       pseudorreplicação, e p-valor tirado dali não quer dizer o que parece.

       Trechos transversais ajudam a descrever o gradiente; não recriam a
       randomização de tratamentos. `faixas[]` amarra tratamento -> quadra,
       e os trechos permanecem registrados como subamostras descritivas. */
    /* Método de aplicação (§7.2). Vazio = deriva do protocolo/categoria; ver
       studyMetodo(). metodoPorTratamento é a DECLARAÇÃO de que os tratamentos
       divergem — sem ela, um método guardado num tratamento não volta a valer. */
    metodoAplicacao:'',
    metodoPorTratamento:false,
    desenho:'dbc',        /* dbc | dic | faixas | dql (quadrado latino) | subdividida */
    faixas:[],            /* [{tratId, qid, areaHa}] — só em desenho 'faixas' */
    testemunha:'',
    aplicacoes:[],
    avaliacoes:[],
    avalInicio:"",
    avalIntervalo:7,
    avalNum:0,
    /* bancada conta em horas: 'horas' + a lista de momentos, no lugar do "a cada X" */
    avalUnidade:"dias",
    avalHora0:"",
    avalMomentos:"",
    randomizado:false,
    randomizacao:null,
    protocolo:null,
    protocoloOrigem:null,
    audit:[]
  };
}

function newTratamento(numero){
  return {
    id:"T"+numero,
    produto:"",
    ingredienteAtivo:"",
    concentracao:"",
    concentracaoAtivo:"",
    dose:"",
    volume:"",
    adjuvante:"",
    obs:""
  };
}

/* Junta uma avaliação duplicada (mesma data) noutra, sem perder NENHUMA nota (valor preenchido vence). */
function _fundeAval(keep, extra){
  if(!keep||!extra) return;
  if(extra.variaveis&&extra.variaveis.length){ var seen={}; keep.variaveis=(keep.variaveis||[]).concat(extra.variaveis).filter(function(v){ if(seen[v])return false; seen[v]=1; return true; }); }
  keep.tipos=Object.assign({}, extra.tipos||{}, keep.tipos||{});
  keep.varcfg=Object.assign({}, extra.varcfg||{}, keep.varcfg||{});
  /* bruto das sub-amostras/razão: célula preenchida vence célula vazia (não perde na fusão) */
  var eb=extra.bruto||{}; if(!keep.bruto)keep.bruto={};
  for(var kb in eb){ var er2=eb[kb]||{}, kr2=keep.bruto[kb]||(keep.bruto[kb]={});
    for(var vb in er2){ if(kr2[vb]==null) kr2[vb]=er2[vb]; } }
  var en=extra.notas||{}; if(!keep.notas)keep.notas={};
  for(var k in en){ var er=en[k]||{}; var kr=keep.notas[k]||(keep.notas[k]={}); for(var v2 in er){ var ev=er[v2]; if(ev!=null&&String(ev).trim()!=='' && (kr[v2]==null||String(kr[v2]).trim()==='')) kr[v2]=ev; } }
  var em=extra.notasMeta||{}; if(!keep.notasMeta)keep.notasMeta={};
  for(var k2 in em){ if(!keep.notasMeta[k2]) keep.notasMeta[k2]=em[k2]; }
  if(!keep.tipo&&extra.tipo)keep.tipo=extra.tipo;
  if(!keep.bbch&&extra.bbch)keep.bbch=extra.bbch;
  if(!keep.obs&&extra.obs)keep.obs=extra.obs;
  if(!keep.carimbo&&extra.carimbo)keep.carimbo=extra.carimbo;
  if(extra.realizada)keep.realizada=true;
  if(extra.auto===false)keep.auto=false;
}
/* Remove avaliações DUPLICADAS por data (vêm de aparelhos diferentes com ids diferentes; o merge mantinha
   as duas, inflando a contagem — ex.: 36 em vez de 6). Junta os dados; não perde nenhuma nota. */
function _dedupeAvaliacoes(s){
  if(!s||!Array.isArray(s.avaliacoes)||s.avaliacoes.length<2) return;
  if(window._avEditing) return; /* não mexe enquanto uma avaliação está aberta */
  var byKey={}, order=[], dup=false;
  s.avaliacoes.forEach(function(a){
    /* A data sozinha não identifica mais a avaliação: um knockdown lê 1, 2, 4 e
       24 HAT no mesmo dia, e fundir por data juntava as quatro numa só — perda
       silenciosa, antes mesmo de qualquer gráfico. Quem declara HAT/DAT entra na
       chave; quem não declara continua fundindo por data, como sempre. */
    var _m=(a&&a.momento)?avMomento(a,null):null;
    var _mk=(_m&&_m.explicito)?('|'+_m.chave):'';
    /* Sem momento declarado, a HORA ainda separa: duas leituras no mesmo dia —
       uma de manhã e outra à tarde — são duas avaliações, e fundi-las apagava a
       segunda em silêncio. Sem momento e sem hora, funde por data como sempre. */
    if(!_mk && a && a.hora) _mk='|h:'+String(a.hora).slice(0,5);
    var key=(a&&a.data)?('d:'+a.data+_mk):('id:'+((a&&a.id)||Math.random())); /* sem data => não funde */
    if(!byKey[key]){ byKey[key]=a; order.push(key); }
    else { dup=true; _fundeAval(byKey[key], a); }
  });
  if(dup) s.avaliacoes=order.map(function(k){return byKey[k];});
}
/* Número vindo de input/legado: aceita vírgula decimal; vazio/inválido => fallback. */
function _numBR(v,fallback){
  if(typeof v==='number') return isFinite(v)?v:fallback;
  var t=String(v==null?'':v).trim().replace(',','.');
  if(t==='') return fallback;
  var n=parseFloat(t);
  return isFinite(n)?n:fallback;
}
function normalizeStudy(s){
  /* Garante que todos os campos existem mesmo em estudos antigos */
  if(!s)return newStudy();
  if(!s.id)s.id=uid();
  if(typeof s.codigo!=="string")s.codigo=s.nome||"";
  if(typeof s.descricao!=="string")s.descricao="";
  if(typeof s.tipoEstudo!=="string")s.tipoEstudo="";
  /* identificação: vazio = herda da quadra na hora de desenhar a figura */
  ["alvo","alvoSci","cultura","variedade","plantio"].forEach(function(k){
    if(typeof s[k]!=="string") s[k]=(s[k]==null?"":String(s[k]));
  });
  if(typeof s.dataInicio!=="string")s.dataInicio="";
  if(typeof s.intervaloDias!=="number")s.intervaloDias=parseInt(s.intervaloDias)||14;
  if(typeof s.numAplicacoes!=="number")s.numAplicacoes=parseInt(s.numAplicacoes)||1;
  if(!Array.isArray(s.tratamentos))s.tratamentos=[];
  if(typeof s.numRepeticoes!=="number")s.numRepeticoes=parseInt(s.numRepeticoes)||4;
  /* preparo de calda (alimenta a calculadora de aplicação) — aceita vírgula do teclado BR */
  if(typeof s.volumeMorto!=="number")s.volumeMorto=_numBR(s.volumeMorto,0);
  if(typeof s.numFrascos!=="number")s.numFrascos=Math.max(1,Math.round(_numBR(s.numFrascos,1))||1);
  if(typeof s.capacidadeFrasco!=="number")s.capacidadeFrasco=_numBR(s.capacidadeFrasco,0);
  /* laboratório: estudo antigo não tem os campos — entra com o padrão do falcon.
     Fonte/pureza/densidade ficam como TEXTO (vazio = "não informado", que é
     diferente de zero: o núcleo trata vazio como 100% / 1,00 g/mL). */
  if(typeof s.labVolumeMl!=="number")s.labVolumeMl=_numBR(s.labVolumeMl,50)||50;
  if(['gL','gkg','mae','puro'].indexOf(s.labFonteTipo)<0)s.labFonteTipo='gL';
  if(s.labFonteValor==null)s.labFonteValor='';
  if(s.labPureza==null)s.labPureza='';
  if(s.labDensidade==null)s.labDensidade='';
  /* Dose: estudo antigo não declarou nada. Em vez de cravar L/ha, LÊ a unidade
     que os tratamentos já escreveram — se todos concordam, é ela. Assim um
     estudo velho todo em mL/ha não passa a se anunciar como L/ha. A unidade do
     estudo é só o padrão: dose que traz a própria unidade continua mandando. */
  if(!APLIC_METODOS[s.metodoAplicacao]) s.metodoAplicacao='';
  s.metodoPorTratamento=!!s.metodoPorTratamento;
  /* Desenho: estudo antigo não declarou nada e é DBC, que é o que sempre foi. */
  if(['faixas','dbc','dic','dql','subdividida'].indexOf(s.desenho)<0) s.desenho='dbc';
  /* Quadrado latino e subdividida SÃO o sorteio: sem ele o delineamento não
     existe, então o estudo é sempre randomizado (croqui, ficha e análise). */
  if(s.desenho==='dql'||s.desenho==='subdividida') s.randomizado=true;
  /* Quadrado latino: tantas repetições (linhas) quantos tratamentos. */
  if(s.desenho==='dql'){
    var _nT=(s.tratamentos||[]).filter(function(t){ return t&&t.id; }).length;
    if(_nT>=3) s.numRepeticoes=_nT;
  }
  /* Parcela subdividida: cada tratamento é uma combinação de um nível da
     parcela principal (A) com um da subparcela (B). */
  if(s.desenho==='subdividida'){
    var _fs=(s.fatoresSub&&typeof s.fatoresSub==='object')?s.fatoresSub:{};
    s.fatoresSub={a:String(_fs.a||'').trim()||'Parcela principal', b:String(_fs.b||'').trim()||'Subparcela'};
    (s.tratamentos||[]).forEach(function(t){ if(!t) return;
      t.nivelA=String(t.nivelA==null?'':t.nivelA).trim(); t.nivelB=String(t.nivelB==null?'':t.nivelB).trim(); });
  }
  if(!Array.isArray(s.faixas)) s.faixas=[];
  /* Faixa só sobrevive se apontar para um tratamento que existe: apagar um
     tratamento não pode deixar faixa órfã amarrando uma quadra a nada. */
  if(s.desenho==='faixas'){
    var _ids={}; (s.tratamentos||[]).forEach(function(t){ if(t&&t.id) _ids[t.id]=1; });
    s.faixas=s.faixas.filter(function(f){ return f && f.tratId && _ids[f.tratId]; })
                     .map(function(f){ return {tratId:f.tratId, qid:f.qid||'', areaHa:(f.areaHa!=null&&f.areaHa!==''?Number(f.areaHa):null)}; });
  }else if(s.faixas.length){ s.faixas=[]; }
  if(s.doseModo!=='ppm' && s.doseModo!=='campo') s.doseModo='campo';
  if(['L/ha','mL/ha','g/ha','kg/ha','mg/ha'].indexOf(s.doseUnidade)<0){
    var _un={};
    if(typeof _calcDoseUnit==='function'){
      (s.tratamentos||[]).forEach(function(t){
        if(!t||t.testemunha) return;
        var raw=String(t.dose||'');
        if(/[a-zA-Z]/.test(raw)) _un[_calcDoseUnit(raw)]=1;   /* só conta quem escreveu unidade */
      });
    }
    var _uk=Object.keys(_un);
    /* Sem acordo entre os tratamentos, fica VAZIA. Cravar 'L/ha' aqui era o
       chute que se disfarçava de dado: o estudo passava a "declarar" uma
       unidade que ninguém escolheu, e ela ia junto para a figura e para a
       conta da calda. Vazio faz a pergunta aparecer na hora de calcular. */
    s.doseUnidade=(_uk.length===1)?_uk[0]:'';
  }
  if(typeof s.testemunha!=="string")s.testemunha="";
  /* Testemunhas múltiplas: flag por tratamento (t.testemunha). Migra a testemunha primária antiga. */
  s.tratamentos.forEach(function(t){ if(t) t.testemunha=!!t.testemunha; });
  if(s.testemunha && !s.tratamentos.some(function(t){return t&&t.testemunha;})){ var _pt=s.tratamentos.find(function(t){return t&&t.id===s.testemunha;}); if(_pt) _pt.testemunha=true; } /* só semeia a testemunha legada se NADA estiver marcado — antes re-marcava o T1 toda vez (bug) */
  /* Momento explícito da avaliação: OPCIONAL. Vazio/ausente = derivar da data,
     que é como tudo que já existe funciona. Só sobrevive se estiver completo e
     for um número — meio preenchido vira ausente, para não inventar um eixo. */
  (s.avaliacoes||[]).forEach(function(a){
    if(!a) return;
    var m=a.momento;
    if(!m || (m.unidade!=='HAT' && m.unidade!=='DAT')){ if(m) delete a.momento; return; }
    var v=parseFloat(String(m.valor).replace(',','.'));
    if(!isFinite(v)){ delete a.momento; return; }
    a.momento={valor:v, unidade:m.unidade};
  });
  if(typeof s.avalInicio!=="string")s.avalInicio="";
  if(typeof s.avalIntervalo!=="number")s.avalIntervalo=parseInt(s.avalIntervalo)||7;
  if(typeof s.avalNum!=="number")s.avalNum=parseInt(s.avalNum)||0;
  /* Programação em HORAS (bancada). Em dias tudo segue como sempre foi. */
  if(s.avalUnidade!=='horas') s.avalUnidade='dias';
  if(typeof s.avalMomentos!=="string") s.avalMomentos=(s.avalMomentos==null?'':String(s.avalMomentos));
  if(typeof s.avalHora0!=="string") s.avalHora0='';
  if(!s.protocolo||typeof s.protocolo!=="object")s.protocolo=null;
  if(!s.protocoloOrigem||typeof s.protocoloOrigem!=="object")s.protocoloOrigem=null;
  s.randomizado=!!s.randomizado;
  if(!s.randomizacao||typeof s.randomizacao!=="object")s.randomizacao=null;
  if(!Array.isArray(s.aplicacoes))s.aplicacoes=[];
  /* Converte avaliacoes antigas (array de strings ISO) para novo formato */
  if(Array.isArray(s.avaliacoes)){
    s.avaliacoes=s.avaliacoes.map(function(a){
      if(typeof a==="string")return {id:uid(),data:a,tipo:"",bbch:"",obs:""};
      if(!a.id)a.id=uid();
      if(!a.tipo)a.tipo="";
      if(!a.bbch)a.bbch="";
      if(!a.obs)a.obs="";
      if(!Array.isArray(a.variaveis))a.variaveis=[];
      if(!a.notas||typeof a.notas!=="object")a.notas={};
      if(!a.tipos||typeof a.tipos!=="object")a.tipos={};
      if(!a.notasMeta||typeof a.notasMeta!=="object")a.notasMeta={};
      if(!a.varcfg||typeof a.varcfg!=="object")a.varcfg={}; /* sub-amostras / N padrão / escala por variável */
      if(!a.bruto||typeof a.bruto!=="object")a.bruto={};    /* dado bruto: sub-amostras e n/N por parcela */
      return a;
    });
  }else s.avaliacoes=[];
  _dedupeAvaliacoes(s); /* corrige duplicatas de avaliação acumuladas no merge entre aparelhos */
  /* depois das avaliações já normalizadas: completa o sentido que ninguém declarou */
  _sentidoDoTipo(s);
  if(!Array.isArray(s.audit)) s.audit=[];
  return s;
}

/* Carimba a hora deste instante no campo Hora da avaliação. */
function _avHoraAgora(){
  var el=document.getElementById('vHora'); if(!el) return;
  el.value=_agNowHHMM();
  try{ if(typeof _stxToast==='function') _stxToast('Hora da leitura: '+el.value); }catch(e){}
}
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
/* Trilha BPL: além de quem/quando/ação, aceita extra (mudancas de→para, motivo). Append-only. */
/* Ações gravadas com chave técnica ("aplicacao.memoriaCalculo") aparecem com
   nome de gente. O que fica gravado não muda: a trilha é o registro. */
var TRILHA_ACAO_ROTULO={'aplicacao.memoriaCalculo':'Memória de cálculo'};
/* As ações gravadas antigas vêm em caixa de título ("Edição de Avaliação"); na tela, minúscula depois da primeira palavra, como o resto do app. O registro gravado não muda. */
function _trilhaAcaoRotulo(a){ var r=TRILHA_ACAO_ROTULO[a]||a||''; return String(r).replace(/ (de|da|do) (Avaliação|Aplicação|Plantio|Colheita|Estudo|Quadra|Parcela)\b/g,function(m,p,w){return ' '+p+' '+w.toLowerCase();}); }
function logStudyAuditInObject(study, action, details, extra) {
  if(!study) return;
  if(!Array.isArray(study.audit)) study.audit = [];
  /* `user` é o NOME (é o que vira rubrica); `por` é o e-mail, identificador
     técnico ao lado. Nunca o e-mail no lugar do nome. Sem nome conhecido fica
     "Não identificado" — que é a verdade, e não um e-mail disfarçado de pessoa. */
  var _email = (typeof _authUser !== 'undefined' && _authUser && _authUser.email) ? _authUser.email : null;
  var entry = {
    ts: Date.now(),
    iso: new Date().toISOString(),
    fuso: AGRACTA_TIME_ZONE,
    user: (String(_currentUserName()||'').trim() || 'Não identificado'),
    por: _email,
    autenticado: !!_email,
    action: action,
    details: details
  };
  if(extra && typeof extra==='object'){ for(var k in extra){ if(extra[k]!=null) entry[k]=extra[k]; } }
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
if(typeof window!=='undefined' && !window.__avTrilhaEv){
  window.__avTrilhaEv=true;
  window.addEventListener('pagehide',function(){ _avPendMarcar(true); });
  window.addEventListener('pageshow',function(ev){ if(ev&&ev.persisted) _avPendMarcar(false); });
  window.addEventListener('agracta:cloud-ready',function(){ try{ if(_avTrilhaRecuperar()&&typeof cloudSave==='function') cloudSave(); }catch(e){} });
  setInterval(function(){ if(_avBase) _avPendMarcar(false); }, 30000);
}
function _avBaseDe(av, nova, qid, sid){
  function cl(x){ return x==null?x:JSON.parse(JSON.stringify(x)); }
  return { avid:av.id, qid:qid, sid:sid, nova:!!nova,
           data:av.data, hora:av.hora||'', tipo:av.tipo, bbch:av.bbch, obs:av.obs,
           momento:av.momento?(av.momento.valor+' '+av.momento.unidade):'',
           notas:cl(av.notas||{}), bruto:cl(av.bruto||{}) };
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
/* O que a trilha diz de uma avaliação, comparada com a base. Puro: não grava. */
function _avTrilhaResumo(base, av){
  var nova=!!(base&&base.nova);
  var mud=_avDiffCells(base?base.notas:{}, av.notas);
  var brutoN=_avDiffBruto(base?base.bruto:{}, av.bruto);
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
  if((base.obs||'')!==(av.obs||'')) changes.push('Obs alteradas');
  if(mud.length){
    var ex=mud.slice(0,3).map(function(m){ return m.parcela+' · '+m.variavel+': '+_avValorBR(m.de)+' -> '+_avValorBR(m.para); });
    changes.push('Notas: '+mud.length+' '+_nP(mud.length,'célula','células')+' — '+ex.join('; ')+(mud.length>3?'; …':''));
  }
  if(brutoN && !mud.length) changes.push('Subamostras: '+brutoN+' '+_nP(brutoN,'alteração','alterações')+' sem mudar a média');
  return { acao:'Edição de Avaliação', details:changes.length?changes.join(', '):'Nenhuma alteração de conteúdo',
           mudancas:mud, total:mud.length, mudou:changes.length>0 };
}
/* Editor fechado (ou trocado por outra avaliação) sem tocar em Salvar: a
   gravação automática já pôs o dado na avaliação. Ele entra na trilha do mesmo
   jeito — e, se era uma avaliação ASSINADA reaberta, a assinatura deixa de
   valer, como no Salvar. Sem mudança, não registra nada. */
function _avTrilhaPendente(baseExt, pend){
  var b;
  if(baseExt){ b=baseExt; }
  else{ b=_avBase; _avBase=null; if(b) _avBaseSoltar(b.avid); }
  if(!b) return false;
  try{
    var q=data[b.qid], study=q&&(q.estudos||[]).find(function(s){return s.id===b.sid;});
    var av=study&&(study.avaliacoes||[]).find(function(a){return a.id===b.avid;});
    if(!av) return false;   /* rascunho que nunca chegou a ser gravado */
    var r=_avTrilhaResumo(b, av);
    if(!r.mudou || (b.nova && !r.total)) return false;
    var reab=pend ? ((pend.reab&&pend.reab.avid===av.id)?pend.reab:null)
                  : ((_avReopen && _avReopen.avid===av.id)?_avReopen:null);
    if(reab && av.carimbo && av.carimbo.rubrica){ av.carimbo.rubrica=null; av.carimbo.rubricaEm=null; av.carimbo.rubricaPor=null; av.carimbo.rubricaNome=null; av.carimbo.rubricaSignificado=null; av.carimbo.assinatura=null; }
    var extra={ mudancas:(r.mudancas&&r.mudancas.length?r.mudancas.slice(0,80):null), total_mudancas:(r.mudancas?r.mudancas.length:r.total), motivo:reab?reab.motivo:null };
    var texto='Fechada sem tocar em Salvar (gravação automática): ';
    if(pend){
      /* Quem lançou foi quem abriu o editor, não quem abriu o app agora. */
      texto='Edição interrompida sem Salvar (app recarregado, fechado ou sem bateria; gravação automática): ';
      if(pend.user||pend.por){ extra.user=pend.user||'Não identificado'; extra.por=pend.por||null; extra.autenticado=!!pend.por; }
      if(pend.vivo) extra.interrompidaEm=new Date(pend.vivo).toISOString();
    }
    logStudyAuditInObject(study, r.acao, texto+r.details, extra);
    if(reab && !pend) _avReopen=null;
    av._ts=_agoraTS();
    save();
    return true;
  }catch(e){ return false; }
}
/* Reabrir avaliação ASSINADA p/ editar (BPL: exige motivo, fica na trilha) */
var _avReopen=null;
function reabrirAvaliacao(aid){
  /* Corrigir a própria avaliação pode ser do técnico; a de outra pessoa pede o
     papel da tabela. Quem assinou é o e-mail do carimbo. */
  var _st=((data[curV]||{}).estudos||[]).find(function(s){return s.id===curSid;})||{};
  var _av=(_st.avaliacoes||[]).find(function(a){return a.id===aid;})||{};
  var _ass=window.PapeisCore?PapeisCore.assinanteDe(_av):null;
  var _eu=String((typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'').trim().toLowerCase();
  var _proprio=!!(_ass&&_eu&&_ass===_eu);
  if(!_papelPermite('corrigir',{proprio:_proprio})) return;
  var motivo=(window.prompt('Esta avaliação está assinada.\nPara editar, escreva o motivo da alteração (fica na trilha BPL):')||'').trim();
  if(!motivo){ if(typeof _stxToast==='function')_stxToast('Reabertura cancelada — o motivo é obrigatório.'); return; }
  _avReopen={ avid:aid, motivo:motivo, by:((typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''), byNome:_currentUserName(), ts:Date.now(), assinante:_ass, proprio:_proprio };
  openStudyEditAvaliacao(aid, null, true);
}

function studyAuditHtml(study){
  var s = study;
  if(!s.audit || !s.audit.length) {
    return '<div class="sd-section">' +
      '<div class="sd-section-title">Trilha de Auditoria BPL</div>' +
      '<div class="sd-empty" style="color:var(--text-3,#8aa88a)">Nenhum registro de auditoria gravado ainda.</div>' +
      '</div>';
  }
  
  var html = '<div class="sd-section">' +
    '<div class="sd-section-title">Trilha de Auditoria BPL</div>' +
    '<div style="background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:12px;padding:12px;max-height:250px;overflow-y:auto;display:flex;flex-direction:column;gap:8px">';
    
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
      ((Array.isArray(entry.mudancas) && entry.mudancas.length) ? '<div style="margin-top:3px;font-size:10px;color:var(--text-2,#9fb1a5);border-left:2px solid var(--border,#26322b);padding-left:6px">'+entry.mudancas.slice(0,12).map(function(m){if(m.obs)return 'Obs alteradas';var _nBR=function(v){return (v!=null&&/^-?\d+\.\d+$/.test(String(v)))?String(v).replace('.',','):v;};var _de=m.campo?_aplValorBR(m.de).replace('(vazio)',''):_nBR(m.de),_pa=m.campo?_aplValorBR(m.para).replace('(vazio)',''):_nBR(m.para);return (m.campo?esc(m.campo):(esc(m.parcela)+'·'+esc(m.variavel)))+': <span style="color:var(--ag-err,#ff9a8a)">'+esc(_de||'∅')+'</span> → <span style="color:var(--marca-tinta,#9fe0b6)">'+esc(_pa||'∅')+'</span>';}).join('<br>')+((entry.total_mudancas&&entry.total_mudancas>12)?('<br>… +'+(entry.total_mudancas-12)+' alterações'):'')+'</div>' : '') +
      '<div style="color:var(--text-2,#9fb1a5);font-size:9px;margin-top:2px;font-style:italic">Por: <b>' + esc(ident.nome) + '</b>' + (ident.email?(' · ID '+esc(ident.email)):'') + '</div>' +
      '</div>';
  });
  
  html += '</div></div>';
  return html;
}

/* Modelos padrao importados de Randomizacoes_ordem_final.xlsx.
   Cada token e tratamento+repeticao de campo (ex.: 9B). T2 e T15 tinham uma
   duplicidade obvia na planilha; aqui ficam corrigidos para manter 1 vez/trat/rep. */
var REP_LETTERS='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
var RANDOMIZACAO_MODELOS={
  2:'1A 2A 1B 2B 1C 2C 1D 2D'.split(' '),
  3:'1A 2A 3A 2B 1B 3B 2C 3C 1C 2D 1D 3D'.split(' '),
  4:'1A 2A 3A 4A 3B 1B 4B 2B 3C 1C 4C 2C 1D 2D 3D 4D'.split(' '),
  5:'1A 2A 3A 4A 5A 1B 3B 5B 4B 2B 3C 5C 2C 1C 4C 2D 5D 1D 3D 4D'.split(' '),
  6:'1A 2A 3A 4A 5A 6A 1B 2B 3B 6B 4B 5B 6C 2C 4C 1C 3C 5C 2D 4D 6D 1D 5D 3D'.split(' '),
  7:'1A 2A 3A 4A 5A 6A 7A 2B 3B 1B 7B 5B 6B 4B 7C 3C 6C 2C 4C 5C 1C 3D 7D 6D 1D 4D 5D 2D'.split(' '),
  8:'1A 2A 3A 4A 5A 6A 7A 8A 1B 3B 4B 7B 5B 2B 6B 8B 3C 5C 1C 7C 2C 8C 6C 4C 2D 5D 3D 1D 8D 6D 4D 7D'.split(' '),
  9:'1A 2A 3A 4A 5A 6A 7A 8A 9A 2B 5B 1B 9B 6B 3B 8B 4B 7B 8C 6C 1C 9C 4C 2C 5C 3C 7C 1D 6D 4D 8D 3D 7D 2D 9D 5D'.split(' '),
  10:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 4B 2B 5B 3B 1B 9B 6B 8B 10B 7B 8C 6C 4C 7C 2C 10C 5C 9C 3C 1C 6D 7D 2D 4D 8D 1D 10D 5D 3D 9D'.split(' '),
  11:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 4B 2B 7B 11B 3B 9B 1B 10B 5B 8B 6B 10C 7C 4C 11C 8C 2C 5C 1C 6C 3C 9C 5D 1D 8D 4D 6D 10D 3D 7D 2D 11D 9D'.split(' '),
  12:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 12A 3B 4B 9B 1B 11B 2B 7B 12B 8B 5B 10B 6B 7C 4C 9C 11C 1C 10C 5C 3C 12C 6C 8C 2C 5D 1D 7D 4D 6D 10D 2D 9D 3D 12D 8D 11D'.split(' '),
  13:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 12A 13A 2B 5B 7B 11B 3B 1B 12B 4B 8B 10B 13B 9B 6B 10C 7C 11C 1C 3C 13C 5C 12C 6C 2C 9C 4C 8C 3D 10D 6D 1D 13D 7D 4D 2D 11D 9D 5D 8D 12D'.split(' '),
  14:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 12A 13A 14A 1B 7B 9B 6B 4B 13B 3B 10B 14B 2B 11B 8B 12B 5B 10C 6C 13C 1C 11C 4C 9C 7C 12C 14C 3C 8C 5C 2C 10D 6D 11D 4D 1D 5D 2D 12D 13D 3D 8D 14D 7D 9D'.split(' '),
  15:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 12A 13A 14A 15A 5B 8B 4B 1B 13B 7B 14B 3B 15B 10B 2B 11B 9B 12B 6B 15C 5C 10C 8C 14C 9C 13C 1C 3C 2C 4C 7C 12C 6C 11C 10D 3D 9D 2D 8D 5D 15D 6D 11D 4D 12D 1D 14D 7D 13D'.split(' '),
  16:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 12A 13A 14A 15A 16A 8B 6B 11B 3B 16B 1B 2B 5B 4B 12B 14B 9B 15B 13B 7B 10B 14C 9C 11C 6C 16C 2C 10C 1C 3C 15C 8C 13C 7C 5C 12C 4C 10D 1D 9D 2D 6D 14D 7D 4D 15D 3D 13D 11D 16D 12D 5D 8D'.split(' ')
};
function _repLetter(rep){
  rep=Math.max(1,parseInt(rep)||1);
  var s='', n=rep;
  while(n>0){ n--; s=REP_LETTERS[n%26]+s; n=Math.floor(n/26); }
  return s||'A';
}
function _repDisplay(rep){ return _repLetter(rep).toLowerCase(); }
function _repIndex(label){
  var s=String(label||'').toUpperCase(), n=0;
  for(var i=0;i<s.length;i++){ var p=REP_LETTERS.indexOf(s[i]); if(p<0)return 0; n=n*26+p+1; }
  return n;
}
function _parseCampoCode(tok){
  var m=String(tok||'').trim().toUpperCase().match(/^(\d+)\s*([A-Z]+)$/);
  return m?{tratNum:parseInt(m[1]),rep:_repIndex(m[2]),repLabel:m[2]}:null;
}
function _campoCode(tratNum,rep){ return String(tratNum)+_repLetter(rep); }
function _studyProtocolKey(s){
  s=normalizeStudy(s);
  var k=(s.tratamentos||[]).map(function(t){return t.id;}).join(',')+'|rep='+Math.max(1,parseInt(s.numRepeticoes)||1);
  /* Só os delineamentos novos ganham sufixo: a chave dos estudos DBC/DIC
     existentes (e das randomizações salvas na biblioteca) não muda. */
  if(s.desenho==='dql') k+='|dql';
  if(s.desenho==='subdividida') k+='|sub='+(s.tratamentos||[]).map(function(t){ return (t.nivelA||'')+'/'+(t.nivelB||''); }).join(',');
  return k;
}
/* ===== QUADRADO LATINO E PARCELA SUBDIVIDIDA ===============================
   Quadrado latino (DQL): t tratamentos em t linhas × t colunas; cada
   tratamento uma vez em cada linha e uma vez em cada coluna. No app a linha é
   a repetição (rep) e a coluna vai em colQL. O sorteio parte do quadrado
   cíclico e embaralha linhas, colunas e tratamentos (como o design.lsd do
   agricolae).
   Parcela subdividida (DBC): em cada bloco, sorteia-se a ordem das parcelas
   principais (níveis de A) e, dentro de cada uma, a ordem das subparcelas
   (níveis de B). As subparcelas de uma parcela principal ficam juntas. */
function _niveisSub(s){
  var A=[],B=[];
  (s.tratamentos||[]).forEach(function(t){ if(!t||!t.id) return;
    if(t.nivelA && A.indexOf(t.nivelA)<0) A.push(t.nivelA);
    if(t.nivelB && B.indexOf(t.nivelB)<0) B.push(t.nivelB); });
  return {A:A,B:B};
}
/* O que falta para o delineamento existir. '' = pronto. */
function delineamentoPendencia(s){
  s=normalizeStudy(s);
  var ts=(s.tratamentos||[]).filter(function(t){ return t&&t.id; });
  if(s.desenho==='dql'){
    if(ts.length<3) return 'O quadrado latino precisa de ao menos 3 tratamentos.';
    if(ts.length>12) return 'Quadrado latino com mais de 12 tratamentos fica grande demais para o campo ('+ts.length+'×'+ts.length+' parcelas).';
    return '';
  }
  if(s.desenho==='subdividida'){
    var semNivel=ts.filter(function(t){ return !t.nivelA||!t.nivelB; }).map(function(t){ return t.id; });
    if(semNivel.length) return 'Falta o nível de '+s.fatoresSub.a+' ou de '+s.fatoresSub.b+' em '+semNivel.join(', ')+'.';
    var nv=_niveisSub(s), vistos={}, dup=[];
    if(nv.A.length<2||nv.B.length<2) return 'Cada fator precisa de ao menos 2 níveis.';
    ts.forEach(function(t){ var k=t.nivelA+'\u0000'+t.nivelB; if(vistos[k]) dup.push(t.id); vistos[k]=1; });
    if(dup.length) return 'Combinação repetida de níveis em '+dup.join(', ')+'.';
    if(ts.length!==nv.A.length*nv.B.length) return 'Faltam combinações: com '+nv.A.length+' níveis de '+s.fatoresSub.a+' e '+nv.B.length+' de '+s.fatoresSub.b+' são '+(nv.A.length*nv.B.length)+' tratamentos; há '+ts.length+'.';
    if(Math.max(1,parseInt(s.numRepeticoes)||1)<2) return 'A parcela subdividida precisa de ao menos 2 blocos.';
    return '';
  }
  return '';
}
/* Confere a ordem contra o delineamento. '' = vale. */
function _rzConfereDesenho(s,ordem){
  if(s.desenho==='dql'){
    var t=(s.tratamentos||[]).length, porLinha={}, porCol={};
    for(var i=0;i<ordem.length;i++){
      var p=ordem[i], c=parseInt(p.colQL), r=parseInt(p.rep);
      if(!(c>=1&&c<=t)) return 'Falta a coluna do quadrado latino em '+(p.campo||p.tratId)+'.';
      var kl=r+'|'+c; if(porLinha[kl]) return 'Duas parcelas na mesma linha e coluna ('+kl+').'; porLinha[kl]=1;
      var kc=c+'|'+p.tratId; if(porCol[kc]) return p.tratId+' aparece duas vezes na coluna '+c+'. No quadrado latino cada tratamento entra uma vez em cada coluna.'; porCol[kc]=1;
    }
    return '';
  }
  if(s.desenho==='subdividida'){
    var nivelA={}; (s.tratamentos||[]).forEach(function(t){ if(t) nivelA[t.id]=t.nivelA; });
    var reps=Math.max(1,parseInt(s.numRepeticoes)||1);
    for(var r2=1;r2<=reps;r2++){
      var seq=ordem.filter(function(p){ return parseInt(p.rep)===r2; }).sort(function(a,b){ return a.parcela-b.parcela; }).map(function(p){ return nivelA[p.tratId]; });
      var fechados={};
      for(var k=0;k<seq.length;k++){
        if(k>0 && seq[k]!==seq[k-1]){ fechados[seq[k-1]]=1; if(fechados[seq[k]]) return 'No bloco '+r2+' as subparcelas de '+seq[k]+' estão separadas. Na parcela subdividida elas ficam juntas, dentro da parcela principal.'; }
      }
    }
    return '';
  }
  return '';
}
function _rzDQL(s,ids,base){
  var t=ids.length, idx=[]; for(var i=0;i<t;i++) idx.push(i);
  var rp=_shuffleCopy(idx,base+101), cp=_shuffleCopy(idx,base+202), sp=_shuffleCopy(idx,base+303), ordem=[], parcela=1;
  for(var r=0;r<t;r++) for(var c=0;c<t;c++){
    var tn=sp[(rp[r]+cp[c])%t]+1;
    ordem.push({parcela:parcela++,tratId:ids[tn-1],tratNum:tn,rep:r+1,repLabel:_repLetter(r+1),campo:_campoCode(tn,r+1),colQL:c+1});
  }
  return ordem;
}
function _rzSubdividida(s,ids,reps,base){
  var nv=_niveisSub(s), byA={}, ordem=[], parcela=1;
  (s.tratamentos||[]).forEach(function(t){ if(t&&t.id){ (byA[t.nivelA]=byA[t.nivelA]||[]).push(t.id); } });
  for(var r=1;r<=reps;r++){
    _shuffleCopy(nv.A,base+r*7919).forEach(function(a,ia){
      _shuffleCopy(byA[a]||[],base+r*7919+(ia+1)*131).forEach(function(tid){
        var tn=ids.indexOf(tid)+1;
        ordem.push({parcela:parcela++,tratId:tid,tratNum:tn,rep:r,repLabel:_repLetter(r),campo:_campoCode(tn,r),parcelaPrincipal:ia+1});
      });
    });
  }
  return ordem;
}
function _randomizacaoValida(ordem,nTrat,reps){
  if(!ordem||ordem.length!==nTrat*reps)return false;
  for(var r=1;r<=reps;r++){
    var seen={};
    ordem.forEach(function(p){ if(parseInt(p.rep)===r) seen[p.tratNum||0]=(seen[p.tratNum||0]||0)+1; });
    for(var t=1;t<=nTrat;t++){ if(seen[t]!==1)return false; }
  }
  return true;
}
function _modeloRandomizacao(s,ids,reps){
  var tokens=RANDOMIZACAO_MODELOS[ids.length];
  if(!tokens)return null;
  var ordem=[], parcela=1, ok=true;
  tokens.forEach(function(tok){
    if(!ok)return;
    var p=_parseCampoCode(tok);
    if(!p||p.tratNum<1||p.tratNum>ids.length){ ok=false; return; }
    if(p.rep<=reps){
      ordem.push({parcela:parcela++,tratId:ids[p.tratNum-1],tratNum:p.tratNum,rep:p.rep,repLabel:_repLetter(p.rep),campo:_campoCode(p.tratNum,p.rep)});
    }
  });
  if(!ok||!_randomizacaoValida(ordem,ids.length,reps))return null;
  return {key:_studyProtocolKey(s),ordem:ordem,geradaEm:todayISO(),modelo:'planilha',nome:'T'+ids.length,reps:'A-'+_repLetter(reps)};
}
function _hashSeed(str){
  var h=2166136261>>>0;
  for(var i=0;i<String(str).length;i++){ h^=String(str).charCodeAt(i); h=Math.imul(h,16777619)>>>0; }
  return h||123456789;
}
function _seedRand(seed){
  var x=seed>>>0;
  return function(){ x^=x<<13; x^=x>>>17; x^=x<<5; return ((x>>>0)/4294967296); };
}
function _shuffleCopy(arr,seed){
  var a=arr.slice(), rnd=_seedRand(seed);
  for(var i=a.length-1;i>0;i--){ var j=Math.floor(rnd()*(i+1)), t=a[i]; a[i]=a[j]; a[j]=t; }
  return a;
}
function buildRandomizacao(s){
  s=normalizeStudy(s);
  var ids=(s.tratamentos||[]).map(function(t){return t.id;});
  var reps=Math.max(1,parseInt(s.numRepeticoes)||1), ordem=[], parcela=1;
  if((s.desenho==='dql'||s.desenho==='subdividida') && !delineamentoPendencia(s)){
    var _b=_hashSeed((s.id||'estudo')+'|'+_studyProtocolKey(s));
    return {key:_studyProtocolKey(s),ordem:(s.desenho==='dql'?_rzDQL(s,ids,_b):_rzSubdividida(s,ids,reps,_b)),geradaEm:todayISO(),modelo:'gerada',desenho:s.desenho};
  }
  var modelo=(s.desenho==='dql'||s.desenho==='subdividida')?null:_modeloRandomizacao(s,ids,reps);
  if(modelo) return modelo;
  var base=_hashSeed((s.id||'estudo')+'|'+_studyProtocolKey(s));
  for(var r=1;r<=reps;r++){
    _shuffleCopy(ids,base+r*9973).forEach(function(tid){
      var tratNum=ids.indexOf(tid)+1;
      ordem.push({parcela:parcela++,tratId:tid,tratNum:tratNum,rep:r,repLabel:_repLetter(r),campo:_campoCode(tratNum,r)});
    });
  }
  return {key:_studyProtocolKey(s),ordem:ordem,geradaEm:todayISO(),modelo:'gerada'};
}
function ensureStudyRandomizacao(s){
  s=normalizeStudy(s);
  var key=_studyProtocolKey(s), reps=Math.max(1,parseInt(s.numRepeticoes)||1);
  var novo=(s.desenho==='dql'||s.desenho==='subdividida');
  var hasModelo=!novo && !!RANDOMIZACAO_MODELOS[(s.tratamentos||[]).length] && reps<=4;
  if(!s.randomizacao || s.randomizacao.key!==key || !Array.isArray(s.randomizacao.ordem) || (hasModelo && !s.randomizacao.manual && s.randomizacao.modelo!=='planilha')
     || (novo && !delineamentoPendencia(s) && _rzConfereDesenho(s,s.randomizacao.ordem))){
    s.randomizacao=buildRandomizacao(s);
  }
  return s.randomizacao;
}
function randomizacaoToText(s){
  s=normalizeStudy(s); var rz=ensureStudyRandomizacao(s), reps=Math.max(1,parseInt(s.numRepeticoes)||1), ids=(s.tratamentos||[]).map(function(t){return t.id;}), lines=[];
  if(rz.textoManual) return rz.textoManual;
  for(var r=1;r<=reps;r++){
    var a=rz.ordem.filter(function(p){return parseInt(p.rep)===r;}).sort(function(a,b){return a.parcela-b.parcela;}).map(function(p){
      if(rz.modelo==='planilha'||p.campo){
        var tn=p.tratNum||ids.indexOf(p.tratId)+1;
        return p.campo||_campoCode(tn,p.rep);
      }
      return p.tratId;
    });
    lines.push(a.join(' '));
  }
  return lines.join('\n');
}
function parseRandomizacaoText(s,text){
  var r=_parseRandomizacaoTextBase(s,text);
  s=normalizeStudy(s);
  if(!r.ok || (s.desenho!=='dql' && s.desenho!=='subdividida')) return r;
  var pend=delineamentoPendencia(s); if(pend) return {ok:false,msg:pend};
  /* Quadrado latino: em cada linha (repetição), a posição é a coluna. */
  if(s.desenho==='dql'){
    var pos={};
    r.randomizacao.ordem.slice().sort(function(a,b){ return a.parcela-b.parcela; }).forEach(function(p){
      pos[p.rep]=(pos[p.rep]||0)+1; p.colQL=pos[p.rep]; });
  }
  var erro=_rzConfereDesenho(s,r.randomizacao.ordem);
  if(erro) return {ok:false,msg:erro};
  r.randomizacao.desenho=s.desenho;
  return r;
}
function _parseRandomizacaoTextBase(s,text){
  s=normalizeStudy(s);
  var ids=(s.tratamentos||[]).map(function(t){return t.id;}), idSet={}, reps=Math.max(1,parseInt(s.numRepeticoes)||1), total=ids.length*reps;
  ids.forEach(function(id){ idSet[id.toUpperCase()]=id; });
  if(!ids.length) return {ok:false,msg:'Cadastre os tratamentos antes.'};
  var raw=String(text||'').trim(), campoTokens=raw.toUpperCase().match(/\b\d+\s*[A-Z]+\b/g)||[];
  if(campoTokens.length){
    if(campoTokens.length!==total) return {ok:false,msg:'A randomização precisa ter '+total+' parcelas ('+ids.length+' tratamentos × '+reps+' repetições).'};
    var campoOrdem=[], campoSeen={}, campoParcela=1;
    for(var c=0;c<campoTokens.length;c++){
      var cp=_parseCampoCode(campoTokens[c]);
      if(!cp||cp.tratNum<1||cp.tratNum>ids.length) return {ok:false,msg:'Parcela não reconhecida: '+campoTokens[c]+'. Use tratamento 1 a '+ids.length+' com repetição A, B, C...'};
      if(cp.rep<1||cp.rep>reps) return {ok:false,msg:'A repetição '+cp.repLabel+' não existe neste protocolo. Ajuste o Nº de repetições ou remova essa repetição.'};
      var ckey=cp.tratNum+'|'+cp.rep;
      if(campoSeen[ckey]) return {ok:false,msg:'Parcela repetida: '+_campoCode(cp.tratNum,cp.rep)+'.'};
      campoSeen[ckey]=1;
      campoOrdem.push({parcela:campoParcela++,tratId:ids[cp.tratNum-1],tratNum:cp.tratNum,rep:cp.rep,repLabel:_repLetter(cp.rep),campo:_campoCode(cp.tratNum,cp.rep)});
    }
    if(!_randomizacaoValida(campoOrdem,ids.length,reps)) return {ok:false,msg:'A ordem precisa conter cada tratamento exatamente uma vez em cada repetição.'};
    return {ok:true,randomizacao:{key:_studyProtocolKey(s),ordem:campoOrdem,geradaEm:todayISO(),manual:true,textoManual:raw,modelo:'manual-campo'}};
  }
  var lines=String(text||'').split(/\n+/).map(function(l){return l.replace(/^\s*(rep(?:eti[cç][aã]o)?|r)\s*\d+\s*[:;,\-]\s*/i,'').trim();}).filter(Boolean);
  var byLine=lines.map(function(l){ return (l.match(/[A-Za-z]*\d+/g)||[]).map(function(tok){
    tok=tok.toUpperCase(); if(/^T\d+$/.test(tok)) return tok; if(/^\d+$/.test(tok)) return 'T'+tok; return tok;
  }); });
  var ordem=[], parcela=1, i,j;
  function checkRep(tokens,rep){
    if(tokens.length!==ids.length) return 'A repetição '+rep+' tem '+tokens.length+' tratamentos; esperado '+ids.length+'.';
    var seen={}, out=[];
    for(var k=0;k<tokens.length;k++){
      var tid=idSet[tokens[k]];
      if(!tid) return 'Tratamento não reconhecido: '+tokens[k]+'. Use '+ids.join(', ')+'.';
      if(seen[tid]) return 'Tratamento repetido na repetição '+rep+': '+tid+'.';
      seen[tid]=1; out.push(tid);
    }
    for(var m=0;m<ids.length;m++){ if(!seen[ids[m]]) return 'Faltou '+ids[m]+' na repetição '+rep+'.'; }
    return out;
  }
  if(byLine.length===reps && byLine.every(function(a){return a.length>0;})){
    for(i=0;i<reps;i++){
      var lineOk=checkRep(byLine[i],i+1); if(typeof lineOk==='string') return {ok:false,msg:lineOk};
      lineOk.forEach(function(tid){ var tn=ids.indexOf(tid)+1; ordem.push({parcela:parcela++,tratId:tid,tratNum:tn,rep:i+1,repLabel:_repLetter(i+1),campo:_campoCode(tn,i+1)}); });
    }
  }else{
    var flat=[]; byLine.forEach(function(a){ flat=flat.concat(a); });
    if(flat.length!==total) return {ok:false,msg:'A randomização precisa ter '+total+' parcelas ('+ids.length+' tratamentos × '+reps+' repetições).'};
    for(i=0;i<reps;i++){
      var chunk=flat.slice(i*ids.length,(i+1)*ids.length), ok=checkRep(chunk,i+1); if(typeof ok==='string') return {ok:false,msg:ok};
      for(j=0;j<ok.length;j++){ var tn2=ids.indexOf(ok[j])+1; ordem.push({parcela:parcela++,tratId:ok[j],tratNum:tn2,rep:i+1,repLabel:_repLetter(i+1),campo:_campoCode(tn2,i+1)}); }
    }
  }
  return {ok:true,randomizacao:{key:_studyProtocolKey(s),ordem:ordem,geradaEm:todayISO(),manual:true,textoManual:String(text||'').trim()}};
}
function _rzLibCompat(study){
  var key=_studyProtocolKey(study);
  return normalizeRZLib(RZLIB).filter(function(x){return x.key===key;});
}
function _rzLibOptions(study){
  var arr=_rzLibCompat(study);
  if(!arr.length) return '<option value="">Nenhuma salva para este protocolo</option>';
  return arr.map(function(x){ return '<option value="'+esc(x.id)+'">'+esc(x.nome)+' · '+esc(x.key)+'</option>'; }).join('');
}
function _avRowKey(tratId,rep){ return String(tratId)+'R'+String(rep); }
function _avRowsForStudy(st,randomOrder){
  st=normalizeStudy(st);
  var ts=st.tratamentos||[], reps=Math.max(1,parseInt(st.numRepeticoes)||1), byId={}, out=[];
  ts.forEach(function(t){ byId[t.id]=t; });
  if(randomOrder && st.randomizado){
    ensureStudyRandomizacao(st).ordem.forEach(function(p){
      var t=byId[p.tratId]||{id:p.tratId};
      var tratNum=p.tratNum||ts.map(function(x){return x.id;}).indexOf(p.tratId)+1, rep=parseInt(p.rep)||1;
      out.push({key:_avRowKey(p.tratId,rep),tratId:p.tratId,tratNum:tratNum,rep:rep,repLabel:p.repLabel||_repLetter(rep),repDisplay:_repDisplay(rep),campo:p.campo||_campoCode(tratNum,rep),parcela:p.parcela,label:p.campo||_campoCode(tratNum,rep),produto:t.produto||''});
    });
    return out;
  }
  ts.forEach(function(t,i){
    for(var r=1;r<=reps;r++){
      out.push({key:_avRowKey(t.id,r),tratId:t.id,tratNum:i+1,rep:r,repLabel:_repLetter(r),repDisplay:_repDisplay(r),campo:_campoCode(i+1,r),parcela:'',label:t.id+_repDisplay(r),produto:t.produto||''});
    }
  });
  return out;
}
/* `st` (opcional): quem monta dado para ANÁLISE passa o estudo, e a parcela
   perdida a partir da data desta avaliação sai como dado ausente — antes só a
   grade a escondia, e a leitura de uma data intermediária continuava nas
   médias, na AACPD, no Abbott e na prancha (revisão, item 8). */
function _avNota(a,row,v,st){
  if(typeof AvaliacaoCore!=='undefined'&&AvaliacaoCore.naoAplicavel(a,row,v))return '';
  if(st&&typeof AvaliacaoCore!=='undefined'&&AvaliacaoCore.perdida&&AvaliacaoCore.perdida(st,row,a))return '';
  var notas=(a&&a.notas)||{}, rr=notas[row.key]||{}, val=rr[v];
  if((val===''||val==null) && row.rep===1 && notas[row.tratId]) val=notas[row.tratId][v]; /* compat. notas antigas por tratamento */
  return val==null?'':val;
}
function _avStudy(){ var q=data[curV]||{}; return (q.estudos||[]).find(function(s){return s.id===curSid;}); }

/* ============ EVENTOS DE UM ESTUDO (para agenda e timeline) ============ */
function _avTemNota(a){ /* avaliação foi REGISTRADA quando tem ao menos uma nota de parcela preenchida */
  if(!a||!a.notas) return false;
  for(var k in a.notas){ var r=a.notas[k]; if(r&&typeof r==='object'){ for(var v in r){ var x=r[v]; if(x!=null&&String(x).trim()!=='') return true; } } }
  return false;
}
function studyEventsV2(study){
  var out=[];
  /* Aplicações programadas (baseado em dataInicio + intervalo) */
  var start=pD(isoToBR(study.dataInicio))||pD(study.dataInicio);
  if(start&&!isNaN(start)){
    var n=Math.max(1,parseInt(study.numAplicacoes)||1);
    var iv=parseInt(study.intervaloDias)||0;
    /* QUAL APLICAÇÃO REGISTRADA CUMPRE QUAL PLANEJADA.
       Antes: "existe registro a até 2 dias da data planejada". Chuva que atrasava
       a aplicação 3 dias deixava a planejada pendente PARA SEMPRE — atrasada na
       agenda e a quadra vermelha no mapa, com a aplicação feita e registrada.
       Agora cada planejada tem a sua janela: de um pouco antes dela (metade do
       intervalo, no mínimo 2 dias) até o início da janela da próxima; a última
       vai até o fim. Cada registro cumpre UMA planejada só (o mais cedo da
       janela), então uma reaplicação na mesma janela não adianta a seguinte. */
    var folga=Math.max(2,Math.floor(iv/2)), usados={};
    var regs=(study.aplicacoes||[]).map(function(a,ri){ return {ri:ri,d:pD(isoToBR(a.data))||pD(a.data)}; })
      .filter(function(r){ return r.d&&!isNaN(r.d); }).sort(function(a,b){ return a.d-b.d; });
    for(var i=0;i<n;i++){
      var dt=(iv>0)?addDays(start,i*iv):new Date(start);
      var ini=addDays(dt,-folga), fim=(iv>0&&i<n-1)?addDays(addDays(start,(i+1)*iv),-folga):null;
      var realizada=null;
      for(var rj=0;rj<regs.length;rj++){
        var rg=regs[rj]; if(usados[rg.ri]) continue;
        if(daysBetween(ini,rg.d)>=0&&(!fim||daysBetween(rg.d,fim)>0)){ realizada=rg; usados[rg.ri]=1; break; }
      }
      out.push({
        type:'apl',
        idx:i+1,
        total:n,
        date:dt,
        realizada:!!realizada
      });
    }
  }
  /* Avaliações programadas (as que ainda não foram feitas) */
  (study.avaliacoes||[]).forEach(function(a,i){
    var d=pD(isoToBR(a.data))||pD(a.data);
    if(d&&!isNaN(d)){
      var progresso=AvaliacaoCore.avaliacao(study,a);
      out.push({
        type:'eval',
        idx:i+1,
        id:a.id,
        date:d,
        tipo:a.tipo||"",
        progresso:progresso,
        realizada:progresso.complete
      });
    }
  });
  return out.sort(function(a,b){return a.date-b.date});
}

/* O QUE O ESTOQUE TEM A DIZER SOBRE O QUE AINDA VAI SER FEITO.
   ------------------------------------------------------------------------------
   A agenda sabia de aplicação e avaliação, e nada mais. Mas "o lote vence antes da
   próxima aplicação" e "o saldo não cobre o que falta" são fatos que o app já podia
   deduzir — e que só aparecem no dia em que faltou produto no campo, que é tarde.

   ISTO NÃO VIRA EVENTO DA AGENDA, de propósito. Evento é coisa que se FAZ numa data,
   e é sobre eles que o "próximo evento" e o alerta da quadra se apoiam. Um aviso de
   estoque entrando ali empurraria a aplicação de amanhã para o segundo lugar da
   lista. Ele é uma leitura à parte, exibida junto de quem decide.

   E ELE SÓ FALA DO QUE SABE. A necessidade por aplicação vem da BAIXA JÁ REGISTRADA
   numa aplicação anterior — nunca de estimativa. Sem nenhuma aplicação registrada,
   o app não tem como saber quanto se gasta por vez, e então não diz nada: um número
   inventado aqui viraria compra errada. */
function estudoAvisosEstoque(study, qid){
  var out=[];
  if(!study || estudoFinalizado(study)) return out;

  /* Próxima aplicação programada e quantas ainda faltam. */
  var proxima=null, ultima=null, faltam=0;
  try{
    var evs=studyEventsV2(study);
    evs.forEach(function(e){
      if(e.type!=='apl' || e.realizada) return;
      faltam++;
      if(!proxima || e.date<proxima) proxima=e.date;
      if(!ultima || e.date>ultima) ultima=e.date;
    });
  }catch(e){}
  if(!faltam) return out;

  /* Quanto cada lote já saiu por aplicação, segundo o que foi REGISTRADO. */
  var porLote={};
  (study.aplicacoes||[]).forEach(function(ap){
    (aplicacaoConsumos(ap)||[]).forEach(function(c){
      if(!c||!c.loteId) return;
      var r=porLote[c.loteId]||(porLote[c.loteId]={qtd:0, aplicacoes:{}, unidade:c.unidade,
                                                   codigo:c.codigo, itemId:c.itemId, nome:c.nome});
      r.qtd+=(Number(c.quantidade)||0);
      r.aplicacoes[ap.id]=1;
    });
  });

  /* Lotes vinculados aos tratamentos — inclusive os que nunca foram baixados,
     porque validade vencendo vale mesmo sem consumo nenhum. */
  var vinculados={};
  (study.tratamentos||[]).forEach(function(t){
    var refs=[];
    if(t&&t.loteRef) refs.push(t.loteRef);
    ((t&&t.componentes)||[]).forEach(function(c){ if(c&&c.loteRef) refs.push(c.loteRef); });
    refs.forEach(function(r){ if(r&&r.loteId) vinculados[r.loteId]=r; });
  });
  Object.keys(porLote).forEach(function(id){ if(!vinculados[id]) vinculados[id]={loteId:id, itemId:porLote[id].itemId}; });

  function br(d){ try{ return isoToBR(d)||d; }catch(e){ return d; } }
  function n(v){ return String(Math.round(v*1000000)/1000000).replace('.',','); }

  Object.keys(vinculados).forEach(function(loteId){
    var ref=vinculados[loteId], lote=null;
    try{ lote=itemLotePorId(ref.itemId, loteId); }catch(e){}
    if(!lote) return;
    var rot=(lote.codigo||loteId), saldo=itemLoteSaldo(lote);

    if(lote.situacao==='encerrado' || saldo<=0){
      out.push({codigo:'lote-sem-saldo', severidade:'conferir',
        texto:'O lote '+rot+' está '+(lote.situacao==='encerrado'?'encerrado':'sem saldo')+
              ', e este estudo ainda tem '+faltam+' '+_nP(faltam,'aplicação programada','aplicações programadas')+'.'});
      return;
    }

    /* Validade: o que importa não é vencer, é vencer ANTES DO USO PREVISTO — e o
       uso previsto vai até a ÚLTIMA aplicação programada, não até a próxima. Um
       lote que vence entre a segunda e a terceira aplicação inviabiliza o estudo
       do mesmo jeito, e descobrir isso na véspera da terceira não ajuda ninguém. */
    if(lote.validade && ultima){
      var venc=pD(isoToBR(lote.validade))||pD(lote.validade);
      if(venc && !isNaN(venc) && venc<ultima){
        var antesDaProxima=(proxima && venc<proxima);
        out.push({codigo:'lote-vence-antes', severidade:'conferir',
          texto:'O lote '+rot+' vence em '+br(lote.validade)+', antes da '+
                (antesDaProxima?'próxima':'última')+' aplicação programada ('+
                br(fDIso(antesDaProxima?proxima:ultima))+').'});
      }
    }

    /* Saldo × o que falta, e SÓ com base no que já foi gasto de verdade. */
    var r=porLote[loteId];
    if(!r) return;
    var nAps=Object.keys(r.aplicacoes).length;
    if(!nAps) return;
    var porAplicacao=r.qtd/nAps, precisa=porAplicacao*faltam;
    if(precisa-saldo>0.0000001){
      out.push({codigo:'saldo-nao-cobre', severidade:'conferir',
        texto:'O lote '+rot+' tem '+n(saldo)+' '+(r.unidade||lote.unidade||'')+
              ' e as '+faltam+' '+_nP(faltam,'aplicação','aplicações')+' que faltam pedem cerca de '+n(precisa)+' '+
              (r.unidade||lote.unidade||'')+' — média de '+n(porAplicacao)+' por aplicação, '+
              'medida '+(nAps===1?'na única já registrada.':'nas '+nAps+' já registradas.')});
    }
  });

  return out;
}
/* AS OBSERVAÇÕES DE CAMPO QUE CAEM DENTRO DESTE ESTUDO.
   ------------------------------------------------------------------------------
   A nota de scouting já nasce sabendo em que quadra está — o app resolve isso pela
   geometria no momento em que ela é criada. O que faltava era o caminho de volta: o
   cartão do estudo não sabia que alguém tinha registrado "mancha de ferrugem no
   canto leste" no meio do ensaio.

   E esse é justamente o contexto que falta quando uma avaliação sai fora da curva.
   O dado estava lá, a duas telas de distância, e ninguém cruzava.

   O RECORTE É QUADRA + PERÍODO DO ENSAIO, e é isso que torna a lista útil em vez de
   ruído: a quadra tem observações de anos, e só as do intervalo do estudo explicam
   alguma coisa sobre ele. Sem data de início declarada, não há período — e aí é
   melhor não listar nada do que listar a história inteira da quadra. */
function notasDoEstudo(qid, study){
  if(!qid || !study) return [];
  try{ if(typeof ensureNotas==='function') ensureNotas(); }catch(e){}
  var todas=(typeof NOTAS_CAMPO!=='undefined' && NOTAS_CAMPO)?NOTAS_CAMPO:[];
  if(!todas.length) return [];

  var ini=String(study.dataInicio||'').slice(0,10);
  if(!ini) return [];
  /* O fim é a última coisa datada do estudo — avaliação ou aplicação —, e nunca
     antes do início. Um ensaio ainda em andamento não tem fim: vale até hoje. */
  var fim=ini;
  (study.aplicacoes||[]).concat(study.avaliacoes||[]).forEach(function(e){
    var d=String((e&&e.data)||'').slice(0,10);
    if(d && d>fim) fim=d;
  });
  try{ var hoje=todayISO(); if(!estudoFinalizado(study) && hoje>fim) fim=hoje; }catch(e){}

  return todas.filter(function(n){
    if(!n || (typeof _delNotas!=='undefined' && _delNotas && _delNotas[n.id])) return false;
    if(n.quadraId!==qid) return false;
    var d=String(n.criadoEm||'').slice(0,10);
    return !!d && d>=ini && d<=fim;
  }).sort(function(a,b){ return String(b.criadoEm||'').localeCompare(String(a.criadoEm||'')); })
    .map(function(n){
      /* A página do estudo lê `foto`; a foto agora mora no aparelho. Cópia, para
         a imagem nunca voltar ao estado que sincroniza. */
      var f=(typeof _fotoNota==='function')?_fotoNota(n):null;
      if(!f || n.foto) return n;
      var c={}, k; for(k in n) c[k]=n[k]; c.foto=f; return c;
    });
}
function nextEventV2(study){
  var evs=studyEventsV2(study);
  var now=today0();
  for(var i=0;i<evs.length;i++){
    var diff=daysBetween(now,evs[i].date);
    if(diff>=-1&&!evs[i].realizada){
      return {ev:evs[i],diff:diff};
    }
  }
  return null;
}

/* A próxima AÇÃO do estudo: aplicação atrasada vem antes de qualquer data
   futura. nextEventV2 pula o que venceu há mais de um dia, e o estudo com as
   três aplicações vencidas e não registradas mandava "Abrir avaliação" de uma
   data que só chega daqui a dias. Avaliação vencida não entra aqui: uma data
   pulada não trava o resto do estudo, a aplicação sim. */
function nextAcaoV2(study){
  try{
    var evs=studyEventsV2(study), now=today0();
    for(var i=0;i<evs.length;i++){
      var e=evs[i]; if(e.type!=='apl'||e.realizada) continue;
      var d=daysBetween(now,e.date); if(d<-1) return {ev:e,diff:d};
      break;
    }
  }catch(err){}
  return nextEventV2(study);
}

/* ============ RENDER DO PAINEL DE ESTUDO (tela cheia) ============ */

/* UMA resposta para "o croqui está pronto?", usada pela etapa Planejamento e
   pelo cartão "Ordem de campo". Antes eram duas contas paralelas: o cartão olhava
   só a marca `randomizado` e a etapa exigia a ordem guardada — então o mesmo
   painel dizia "Randomizada" e "Conferir croqui" sobre o mesmo estudo.

   Marcar "randomizado" JÁ É a resposta, não uma intenção a confirmar depois. A
   ordem é DERIVADA — semente fixa a partir do id + chave do protocolo, ou o
   modelo de planilha — e não sorteada na hora: derivar de novo devolve sempre o
   mesmo croqui. Pedir "Conferir croqui" era pedir que o usuário confirmasse algo
   que a máquina já sabia.

   Deriva sozinho só quando não há nada a perder: estudo sem NENHUMA nota
   lançada. Havendo nota, a posição das parcelas no campo é fato consumado — uma
   ordem defasada (mudou tratamento ou repetição depois de começar) vira conflito
   de verdade e continua pedindo confirmação humana, em vez de reescrever o
   croqui debaixo de dados já colhidos. */
function _studyRandomOk(study){
  if(!study) return false;
  var tr=study.tratamentos||[], reps=Math.max(0,parseInt(study.numRepeticoes)||0);
  var n=tr.length*reps;
  var pronto=function(){
    var rz=study.randomizacao;
    return !!(study.randomizado&&rz&&Array.isArray(rz.ordem)&&rz.ordem.length===n&&n>0);
  };
  if(pronto()) return true;
  if(!study.randomizado||tr.length<2||reps<1) return false;
  if((study.avaliacoes||[]).some(_avTemNota)) return false;   /* já tem nota: não se reescreve */
  try{ ensureStudyRandomizacao(study); }catch(e){ return false; }
  return pronto();
}

/* "Conferido" dizia que estava tudo certo enquanto a revisão, logo abaixo, dizia
   "Protocolo não foi aprovado no app". Completo é uma coisa; aprovado é outra. */
function _protocoloStatusCurto(study){
  var pv=null; try{ pv=window.ProtocoloVivoCore?ProtocoloVivoCore.info(study):null; }catch(e){}
  return (pv&&pv.aprovado)?('Aprovado · v'+pv.versao):'Completo · não aprovado';
}
/* O painel do estudo é uma jornada, não uma pilha de cartões. Estes estados são
   derivados do próprio registro e nunca criam uma segunda fonte de verdade. */
function _studyWorkflow(qid,study){
  study=normalizeStudy(study);
  var tr=study.tratamentos||[], test='';try{test=studyTestemunha(study);}catch(e){}
  var faltas=[];
  if(!String(study.codigo||study.nome||'').trim())faltas.push('código');
  if(tr.length<2)faltas.push('2+ tratamentos');
  /* Testemunha sem aplicação não tem produto: cobrar produto dela deixava o
     protocolo em "Falta produto" para sempre. O padrão (controle positivo)
     continua precisando do produto. */
  if(tr.some(function(t){return !(t.id===test||(t.testemunha&&t.papelControle!=='positivo'))&&!String(t.produto||'').trim();}))faltas.push('produto');
  if(tr.some(function(t){return t.id!==test&&!t.testemunha&&!String(t.dose||'').trim();}))faltas.push('dose');
  var protocolo={id:'protocolo',label:'Protocolo',anchor:'study-stage-protocolo',state:faltas.length?'attention':'complete',detail:faltas.length?('Falta '+faltas.join(', ')):_protocoloStatusCurto(study)};
  var reps=Math.max(0,parseInt(study.numRepeticoes)||0), nparcelas=tr.length*reps;
  var randomOk=_studyRandomOk(study);
  /* Laboratório não tem croqui: tem bancada, e a posição dos potes é rodízio,
     não um plano a conferir antes de instalar. Com tratamentos e repetições
     definidos, o planejamento está feito. */
  var _lab=(typeof studyEhBancada==='function')&&studyEhBancada(qid);
  var planejamento=_lab?{id:'planejamento',label:'Planejamento',anchor:'study-stage-planejamento',state:(reps<2||tr.length<2)?'pending':'complete',detail:(reps<2?'Definir repetições':(tr.length<2?'Definir tratamentos':('Bancada · '+nparcelas+' '+_ueNome(study,qid,true))))}:{id:'planejamento',label:'Planejamento',anchor:'study-stage-planejamento',state:(reps<2||tr.length<2)?'pending':(randomOk||study.desenho==='faixas'?'complete':'ready'),detail:(reps<2?'Definir repetições':(randomOk?'Croqui randomizado':'Conferir croqui'))};
  var nap=Math.max(1,parseInt(study.numAplicacoes)||1), feitas=(study.aplicacoes||[]).length;
  var execucao={id:'execucao',label:'Aplicação',anchor:'study-stage-execucao',state:feitas>=nap?'complete':(feitas?'active':(study.dataInicio?'ready':'pending')),detail:feitas+' de '+nap+' registrada'+(nap===1?'':'s')};
  var avs=study.avaliacoes||[], progresso=AvaliacaoCore.estudo(study), avFeitas=progresso.concluidas;
  var avaliacoes={id:'avaliacoes',label:'Avaliações',anchor:'study-stage-avaliacoes',state:!avs.length?'pending':(progresso.complete?'complete':(progresso.started?'active':'ready')),detail:avFeitas+' de '+avs.length+' concluídas'+(progresso.parciais?' · '+progresso.parciais+' '+_nP(progresso.parciais,'parcial','parciais'):'')};
  var jobs=(typeof _bioestatJobs==='function')?_bioestatJobs(qid,study):[], c=_bioAutoCache[qid+'|'+study.id];
  /* Resultado de outra assinatura (dados mudaram depois do cálculo) não conta
     como pronto; e o que acabou de chegar conta, sem depender de reabrir. */
  try{ if(c&&c.sig!==_bioestatSignature(study)) c=null; }catch(e){}
  var rr=c&&c.results||{};
  var jobsF=(typeof _bioestatJobsForense==='function')?_bioestatJobsForense(qid,study,jobs):[];
  var anaDone=jobs.length>0&&jobs.every(function(j){return !!rr[j.jobKey];}), forDone=jobsF.length>0&&jobsF.every(function(j){return !!rr[j.jobKey];});
  var anaErr=jobs.some(function(j){return rr[j.jobKey]&&rr[j.jobKey].ok===false;}), forErr=jobsF.some(function(j){return rr[j.jobKey]&&rr[j.jobKey].ok===false;});
  var analise={id:'analise',label:'Análise',anchor:'study-stage-analise',state:!progresso.started?'pending':(anaErr?'attention':(anaDone?'complete':(c&&c.status==='loading'?'active':'ready'))),detail:!progresso.started?'Aguardando dados':(anaErr?'Revisar falha de cálculo':(anaDone?'Resultados disponíveis':(c&&c.status==='loading'?'Calculando':'Pronta para calcular')))};
  /* Finalizado, a estatística que vale é a congelada na assinatura: dizer
     "Calculando" ou "Pronta para calcular" sugeria um número ainda por vir. */
  if(estudoFinalizado(study)&&study.estatisticaFinal){
    var _nFin=(study.estatisticaFinal.itens||[]).length;
    analise.state='complete'; analise.detail='Congelada · '+_nFin+' '+_nP(_nFin,'resultado','resultados');
  }
  var dossierOk=anaDone&&forDone&&!anaErr&&!forErr;
  var dossie={id:'dossie',label:'Dossiê',anchor:'study-stage-dossie',state:estudoFinalizado(study)?'complete':((anaErr||forErr)?'attention':(dossierOk?'ready':'pending')),detail:estudoFinalizado(study)?'Finalizado':((anaErr||forErr)?'Revisar pendências':(dossierOk?'Pronto para revisar':'Aguardando resultados'))};
  return {stages:[protocolo,planejamento,execucao,avaliacoes,analise,dossie],protocolo:protocolo,planejamento:planejamento,execucao:execucao,avaliacoes:avaliacoes,analise:analise,dossie:dossie,anaDone:anaDone,forDone:forDone};
}
function studyGoStage(id){
  var el=document.getElementById(id);if(!el)return;
  try{el.scrollIntoView({behavior:'smooth',block:'start'});}catch(e){el.scrollIntoView();}
}
function _studyWorkflowHtml(qid,sid,study){
  var w=_studyWorkflow(qid,study), q=_avCroquiEscJs(qid), s=_avCroquiEscJs(sid), next=(typeof nextAcaoV2==='function'?nextAcaoV2:nextEventV2)(study), focus={};
  /* CONTINUAR DE ONDE PAROU vem antes de tudo, e só existe quando há leitura
     COMEÇADA e não terminada. Quem largou a prancheta no meio da parcela 23 não
     quer saber da próxima melhor ação: quer voltar para a parcela 23. Estudo que
     ninguém tocou não tem de onde retomar, e a linha não aparece — prometer um
     lugar em que a pessoa nunca esteve é pior que não dizer nada. */
  var _ret=estudoFinalizado(study)?null:pendRetomada(qid,study);
  if(_ret) focus={title:_ret.texto, text:_ret.detalhe, button:'Retomar',
                  onclick:"pendIr('"+q+"','"+s+"','avaliacao','"+_avCroquiEscJs(_ret.avId||'')+"','"+_avCroquiEscJs(_ret.parcela||'')+"')",
                  marca:'Continue de onde parou'};
  else if(w.protocolo.state!=='complete')focus={title:'Complete o protocolo',text:w.protocolo.detail,button:'Editar protocolo',onclick:"openStudyEditV2('"+q+"','"+s+"')"};
  else if(w.planejamento.state!=='complete'&&typeof studyEhBancada==='function'&&studyEhBancada(qid))focus={title:'Complete o planejamento',text:w.planejamento.detail+' para montar a bancada.',button:'Editar planejamento',onclick:"openStudyEditV2('"+q+"','"+s+"')"};
  else if(w.planejamento.state!=='complete')focus={title:'Confira o planejamento',text:'Valide repetições, randomização e posição das parcelas antes de instalar.',button:'Ver croqui',onclick:"openStudyParcelas('"+q+"','"+s+"')"};
  else if(next&&next.ev.type==='apl')focus={title:'Aplicação '+next.ev.idx+' de '+next.ev.total,text:fD(next.ev.date)+(next.diff<0?' · atrasada '+Math.abs(next.diff)+'d':(next.diff===0?' · hoje':'')),button:'Registrar aplicação',onclick:'quickAddAplicacao()'};
  else if(next&&next.ev.type==='eval')focus={title:(function(t){t=String(t||'avaliação');return t.charAt(0).toUpperCase()+t.slice(1);})(next.ev.tipo),text:fD(next.ev.date)+(next.diff<0?' · atrasada '+Math.abs(next.diff)+'d':(next.diff===0?' · hoje':'')),button:'Abrir avaliação',onclick:"openStudyEditAvaliacao('"+_avCroquiEscJs(next.ev.id)+"')"};
  else if(w.avaliacoes.state!=='complete')focus={title:'Complete as avaliações',text:w.avaliacoes.detail,button:'Ver avaliações',onclick:"studyGoStage('study-stage-avaliacoes')"};
  else if(w.analise.state!=='complete')focus={title:'Confira a análise',text:w.analise.detail,button:'Ir para análise',onclick:"studyGoStage('study-stage-analise')"};
  else focus={title:'Monte e revise o dossiê',text:w.dossie.detail,button:'Ir para o dossiê',onclick:"studyGoStage('study-stage-dossie')"};
  var h='<div class="study-workflow" aria-label="Fluxo do estudo"><div class="study-workflow-rail">';
  w.stages.forEach(function(x,i){h+='<button type="button" class="study-workflow-step '+x.state+'" title="'+esc(x.label+' — '+x.detail)+'" onclick="studyGoStage(\''+x.anchor+'\')"><span class="study-workflow-n">'+(i+1)+'</span><span class="study-workflow-copy"><b>'+esc(x.label)+'</b><small>'+esc(x.detail)+'</small></span></button>';});
  /* A ficha não repete a mesma aplicação/avaliação no cartão "Próxima atividade". */
  _studyWorkflowHtml.mostrouEvento=!!(next&&focus.onclick&&(focus.onclick==='quickAddAplicacao()'||/^openStudyEditAvaliacao\(/.test(focus.onclick)));
  h+='</div><div class="study-focus'+(focus.marca?' retomar':'')+'"><div><span>'+esc(focus.marca||'Próxima ação')+'</span><b>'+esc(focus.title)+'</b><small>'+esc(focus.text||'')+'</small></div><button type="button" onclick="'+focus.onclick+'">'+esc(focus.button)+'</button></div></div>';
  return h;
}
/* A bancada (os potes do laboratório, rotações e a grade) mora em modulos/laboratorio.js. */

/* ============ PENDÊNCIAS CONCRETAS: O QUE FALTA, E ONDE ELE MORA ============
   O motor é `vendor/pendencias-core.js` — puro, sem tela. Daqui sai só o que
   depende do app: o rótulo do momento (que precisa da base de DAA do estudo), a
   cultura, a testemunha, e o caminho de volta até o registro.

   A LISTA SEMPRE FOI CLICÁVEL NA CABEÇA DE QUEM LÊ. "3 avaliação(ões) sem
   lançamento" mandava a pessoa procurar quais eram, em qual data, em qual
   parcela — o app sabia as três coisas e não dizia nenhuma. Agora cada linha diz
   o registro e leva até ele. ========================================== */
function avRotuloMomento(st,av){
  /* Mesma derivação do retrato da estatística: momento declarado quando existe,
     senão o DAA contado da base do estudo. Uma segunda regra aqui faria a mesma
     avaliação se chamar "7 DAA" numa tela e "12/09" na outra. */
  var daa=null;
  try{
    var base=(typeof _pranchaBase==='function')?_pranchaBase(st):null;
    var dt=pD(isoToBR(av.data))||pD(av.data);
    if(base&&base.data&&dt&&!isNaN(dt)) daa=daysBetween(base.data,dt);
  }catch(e){}
  try{ var m=avMomento(av,daa); return m&&m.rotulo?m.rotulo:(isoToBR(av.data)||av.data||''); }
  catch(e){ return isoToBR(av.data)||av.data||''; }
}
function _pendOpts(qid,study){
  var q=data[qid]||{}, test='';
  try{ test=studyTestemunha(study)||''; }catch(e){}
  /* studyTestemunha devolve o primeiro tratamento como recurso para estudos
     antigos sem marcação. Aqui isso viraria "testemunha definida" sem ninguém
     ter definido — a mesma armadilha que o preparo já tinha corrigido. */
  var marcada=(study.tratamentos||[]).some(function(t){ return t&&t.testemunha; });
  return {
    lab:(typeof isQuadraLab==='function')?!!isQuadraLab(qid):false,
    unidade:(typeof _ueNome==='function')?_ueNome(study,qid):'parcela',
    cultura:(typeof studyCultura==='function')?(studyCultura(study,q)||''):'',
    testemunha:marcada?test:'',
    rotuloAvaliacao:function(av){ return avRotuloMomento(study,av); },
    rotuloData:function(d){ return isoToBR(d)||String(d||''); }
  };
}
function pendenciasDoEstudo(qid,study){
  if(!window.PendenciasCore||!study) return [];
  try{ return PendenciasCore.listar(normalizeStudy(study),_pendOpts(qid,study)); }catch(e){ return []; }
}
function pendRetomada(qid,study){
  if(!window.PendenciasCore||!study) return null;
  try{ return PendenciasCore.retomada(normalizeStudy(study),_pendOpts(qid,study)); }catch(e){ return null; }
}
/* O caminho de volta. Cada tela tem a sua porta, e a da avaliação abre JÁ na
   parcela que falta — abrir a avaliação e deixar a pessoa procurar a parcela 23
   numa grade de 24 seria a metade do favor. */
function pendIr(qid,sid,tela,id,parcela){
  if(typeof curV==='undefined'||curV!==qid||curSid!==sid){ try{ openStudyDetail(qid,sid); }catch(e){} }
  if(tela==='protocolo'){ try{ openStudyEditV2(qid,sid); }catch(e){} return; }
  if(tela==='aplicacao'){
    if(id){ try{ openStudyEditAplicacao(id); }catch(e){} }
    else { try{ quickAddAplicacao(); }catch(e){} }
    return;
  }
  if(tela==='amostra'){ try{ openNemAmostras(qid,sid); }catch(e){} return; }
  if(tela==='avaliacao'){
    if(!id){ try{ quickAddAvaliacao(); }catch(e){} return; }
    try{ openStudyEditAvaliacao(id,null,false,parcela||''); }catch(e){}
    return;
  }
}
/* A lista pintada. `li` é botão de verdade: teclado e leitor de tela chegam nela
   pelo mesmo caminho do dedo. */
function pendListaHtml(qid,sid,pends){
  if(!pends||!pends.length) return '';
  var q=_avCroquiEscJs(qid), s=_avCroquiEscJs(sid);
  return '<ul class="pend-lista">'+pends.map(function(p){
    var a=p.alvo||{};
    var ir="pendIr('"+q+"','"+s+"','"+_avCroquiEscJs(a.tela||'')+"','"+_avCroquiEscJs(a.id||'')+"','"+_avCroquiEscJs(a.parcela||'')+"')";
    return '<li><button type="button" class="pend-item pend-'+esc(p.tipo)+'" onclick="'+ir+'">'+
           '<span class="pend-txt">'+esc(p.texto)+'</span>'+
           (p.detalhe?('<span class="pend-det">'+esc(p.detalhe)+'</span>'):'')+
           '<span class="pend-ir" aria-hidden="true">›</span></button></li>';
  }).join('')+'</ul>';
}

/* A calculadora de aplicação (campo e laboratório), as unidades de dose, o volume de calda
   e o catálogo de métodos de aplicação moram em modulos/calc-aplicacao.js. */

/* Quadras agrupadas por local, na ordem em que se procura: o local ativo
   primeiro, o resto em ordem alfabética. Devolve
   [{locId, local, quadras:[{id,nome}]}] — o `local` é o que vai no optgroup. */
function _seQuadrasPorLocal(){
  try{ ensureLocais(); }catch(e){}
  var grupos={};
  Object.keys(data||{}).forEach(function(q){
    if(q==='__config') return;
    if(typeof isQuadraLab==='function' && isQuadraLab(q)) return;
    var loc=(typeof QLOCAL!=='undefined' && QLOCAL && QLOCAL[q]) || localAtivo || '_';
    if(!grupos[loc]) grupos[loc]={ locId:loc,
      local:((typeof LOCAIS!=='undefined' && LOCAIS && LOCAIS[loc] && LOCAIS[loc].nome) || 'Sem local'),
      quadras:[] };
    grupos[loc].quadras.push({id:q, nome:quadraNome(q)});
  });
  var out=Object.keys(grupos).map(function(k){ return grupos[k]; });
  out.forEach(function(g){ g.quadras.sort(function(a,b){ return String(a.nome).localeCompare(String(b.nome)); }); });
  out.sort(function(a,b){
    if(a.locId===localAtivo) return -1;
    if(b.locId===localAtivo) return 1;
    return String(a.local).localeCompare(String(b.local));
  });
  return out;
}

/* ===== ENSAIO EM FAIXAS: amarrar cada tratamento a uma quadra ===============
   Redesenha a lista sempre que o desenho muda ou um tratamento entra/sai, para
   nunca sobrar faixa apontando para tratamento que não existe mais. */
function _seFaixasRender(){
  var wrap=document.getElementById('seFaixasLista'); if(!wrap) return;
  var s=workingStudy||{}; var trats=(s.tratamentos||[]).filter(function(t){ return t&&t.id; });
  if(!trats.length){ wrap.innerHTML='<div style="font-size:12px;color:var(--gp-text-3,#9a8)">Cadastre os tratamentos primeiro — cada um vai receber uma faixa.</div>'; return; }
  var porTrat={}; (s.faixas||[]).forEach(function(f){ if(f&&f.tratId) porTrat[f.tratId]=f; });
  var opts=window._seQuadraOpts||[];
  /* O optgroup resolve a ambiguidade com a lista ABERTA, mas fechado o select
     mostra só o texto da opção — e aí "A1" volta a não dizer de onde é. Por isso
     o nome do local entra no texto SÓ dos nomes que realmente repetem entre
     locais: quem é único continua curto. */
  var _cont={};
  opts.forEach(function(g){ g.quadras.forEach(function(o){ _cont[o.nome]=(_cont[o.nome]||0)+1; }); });
  var _rotulo=function(g,o){ return (_cont[o.nome]>1) ? (o.nome+' · '+g.local) : o.nome; };
  var h='<div style="display:flex;flex-direction:column;gap:6px">';
  trats.forEach(function(t){
    var f=porTrat[t.id]||{};
    h+='<div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap">'+
       '<span style="min-width:34px;font-weight:800;font-size:12px">'+esc(t.id)+'</span>'+
       '<span style="flex:1 1 130px;font-size:11px;color:var(--gp-text-3,#9fb1a5);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(t.produto||'—')+'</span>'+
       '<select data-faixa-q="'+esc(t.id)+'" style="flex:1 1 150px"><option value="">— quadra —</option>'+
         opts.map(function(g){
           if(!g.quadras.length) return '';
           /* optgroup: o navegador desenha o nome do local como cabeçalho não
              selecionável, então "A1" de Iracemápolis e "A1" de Anápolis deixam
              de ser duas linhas iguais. */
           return '<optgroup label="'+esc(g.local)+(g.locId===localAtivo?' (aqui)':'')+'">'+
             g.quadras.map(function(o){
               return '<option value="'+esc(o.id)+'"'+(f.qid===o.id?' selected':'')+'>'+esc(_rotulo(g,o))+'</option>';
             }).join('')+'</optgroup>';
         }).join('')+
       '</select>'+
       '<input type="text" data-faixa-a="'+esc(t.id)+'" inputmode="decimal" placeholder="ha" value="'+esc(f.areaHa!=null?String(f.areaHa):'')+'" style="width:74px">'+
       '</div>';
  });
  h+='</div>';
  wrap.innerHTML=h;
}
function _seFaixasLer(){
  if(!workingStudy) return;
  if(workingStudy.desenho!=='faixas'){ workingStudy.faixas=[]; return; }
  var out=[];
  (workingStudy.tratamentos||[]).forEach(function(t){
    if(!t||!t.id) return;
    var sq=document.querySelector('[data-faixa-q="'+t.id+'"]');
    var sa=document.querySelector('[data-faixa-a="'+t.id+'"]');
    var qid=sq?sq.value:'', a=sa?String(sa.value||'').trim():'';
    if(qid || a) out.push({tratId:t.id, qid:qid, areaHa:(a?_numBR(a,null):null)});
  });
  workingStudy.faixas=out;
}
/* Ligar/desligar a chave muda a ESTRUTURA da lista (aparecem ou somem os selects),
   então redesenha — depois de ler o que já estava digitado, para não perder nada. */
function _seMetodoSync(){
  try{ _seSyncTudo(); }catch(e){}
  var sel=document.getElementById('seMetodo');
  if(sel && workingStudy && APLIC_METODOS[sel.value]) workingStudy.metodoAplicacao=sel.value;
  var ck=document.getElementById('seMetodoPorTrat');
  if(ck && workingStudy) workingStudy.metodoPorTratamento=!!ck.checked;
  renderStudyEditModal();
}
function _seDesenhoSync(){
  var sel=document.getElementById('seDesenho'); if(!sel) return;
  var faixas=(sel.value==='faixas');
  var _antes=workingStudy&&workingStudy.desenho;
  if(workingStudy) workingStudy.desenho=['faixas','dic','dql','subdividida'].indexOf(sel.value)>=0?sel.value:'dbc';
  /* Quadrado latino e subdividida mudam a lista de tratamentos (níveis) e as
     repetições: redesenha o editor inteiro, guardando o que já foi digitado. */
  if(workingStudy && _antes!==workingStudy.desenho && (['dql','subdividida'].indexOf(_antes)>=0 || ['dql','subdividida'].indexOf(workingStudy.desenho)>=0)){
    var _nova=workingStudy.desenho;
    try{ _seSyncTudo(); }catch(e){}
    workingStudy.desenho=_nova;
    if(_nova==='dql'||_nova==='subdividida') workingStudy.randomizado=true;
    try{ renderStudyEditModal(); }catch(e){}
    return;
  }
  var w=document.getElementById('seFaixasWrap'); if(w) w.style.display=faixas?'':'none';
  var l=document.getElementById('seRepsLbl');
  if(l) l.textContent=faixas?'Trechos por faixa (subamostras)':'Repetições por tratamento';
  if(faixas) _seFaixasRender();
}
/* Mostra/esconde a unidade quando o estudo é declarado em ppm. */
/* Uso em campo (12/2026): "de 7 em 7, 6 avaliações" a partir de 27/11 caía
   em 25/12 e 01/01 sem aviso. A série que o app vai gerar é conferida aqui,
   ao digitar: feriado nacional e domingo aparecem com nome, antes de salvar. */
function _seFeriadosTexto(ini,intv,num,tipo){
  var A=window.AgendaCore; if(!A || !A.diaSemExpediente) return '';
  ini=String(ini||''); intv=parseInt(intv,10)||0; num=parseInt(num,10)||0;
  if(!A.valida(ini) || num<1) return '';
  var out=[];
  for(var i=0;i<Math.min(num,60);i++){
    var d=(i===0)?ini:(intv>0?A.somaDias(ini,intv*i):null); if(!d) break;
    var m=A.diaSemExpediente(d); if(m) out.push(tipo+' '+(i+1)+' em '+isoToBR(d)+' ('+m+')');
  }
  return out.length?('&#9888; '+esc(out.join(' · '))+'. Ajuste a data ou o intervalo, ou confirme que haverá equipe.'):'';
}
function _seFeriadosAtualizar(){
  ['seAplFeriados','seAvalFeriados'].forEach(function(id){
    var el=document.getElementById(id); if(!el) return;
    var v=function(k){ var x=document.getElementById(el.getAttribute(k)); return x?x.value:''; };
    el.innerHTML=_seFeriadosTexto(v('data-ini'),v('data-int'),v('data-num'),el.getAttribute('data-tipo'));
  });
}
document.addEventListener('input',function(e){
  var t=e.target; if(t && /^(seDataInicio|seIntervalo|seNumAp|seAvalInicio|seAvalInt|seAvalNum)$/.test(t.id||'')) _seFeriadosAtualizar();
});
function _seDoseModoSync(){
  var m=document.getElementById('seDoseModo'), w=document.getElementById('seDoseUnidWrap');
  if(w) w.style.display=(m && m.value==='ppm')?'none':'';
  var dk=document.getElementById('seDoseUnidDica'); if(dk) dk.style.display=(m && m.value==='ppm')?'none':'';
  /* Em concentração (ppm) não há calda por hectare: "V. Calda" e "Veículo"
     somem dos tratamentos (o que já estava digitado continua gravado). */
  var o=document.getElementById('seOvl'); if(o&&o.classList) o.classList.toggle('se-ppm', !!(m && m.value==='ppm'));
}
/* A tela da calculadora (campo e laboratório) e o catálogo de métodos de aplicação moram
   em modulos/calc-aplicacao.js. */

/* A arena (pote = parcela), a condição inicial D0, os gráficos da arena e os bioensaios de
   bancada, com o painel e o texto do laudo, moram em modulos/laboratorio.js. */

/* O método de cada tratamento (tratMetodo, studyMetodosVariam, studyMetodosUsados) mora
   em modulos/calc-aplicacao.js. */


/* Os perfis de equipamento (a calibração aprendida de cada máquina) e a barra com sua
   calibração (CV entre bicos, taxa real, velocidade) moram em modulos/equipamento.js. */

/* A memória de cálculo da aplicação, a herança da calda e a baixa em lote ao registrar a
   aplicação moram em modulos/aplicacao-memoria.js. */

/* A tabela que vai para o BioEstat (_bioestatAoa, openBioestat, eixo do tempo) e as datas
   das pranchas (_pranchaDatas) moram em modulos/estatistica-estudo.js. */

/* Um registro da folha forense: o que aconteceu, quando aconteceu, quando foi
   digitado, onde, com que clima e por quem foi assinado. As DUAS datas saem
   juntas de propósito — é a diferença entre elas que um auditor procura. */
/* Achados de EXECUÇÃO de um registro — o que a folha forense não enxergava.
   Cada um nasce de dado que o app já grava sozinho, e por isso não depende de
   ninguém lembrar de anotar nada.

   A REGRA DA §12 VALE INTEIRA AQUI: isto APONTA, nunca altera, e nunca acusa.
   "Lote vencido na data" é um fato conferível; "fraude" seria uma conclusão que
   o programa não tem como sustentar. A severidade separa o que exige resposta
   ('conferir') do que é só contexto ('nota') — e não existe nota 96/100, porque
   score dá aparência de validação científica absoluta ao que é uma contagem. */
/* ===== PRODUTO x CULTURA REGISTRADA ========================================
   O catálogo do Agrofit sabe, por registro, para quais culturas o MAPA aprovou
   cada produto. Isso responde uma pergunta que o app não sabia fazer: o produto
   deste ensaio tem registro para a cultura deste estudo?

   O achado é NOTA, não "conferir". Ensaio de registro existe justamente para
   gerar dado de cultura ainda não registrada — tratar isso como erro seria
   brigar com a finalidade do trabalho. O que o app faz é não deixar passar
   despercebido, e deixar registrado que se sabia.

   Item sem número de registro não gera achado NENHUM. O experimental do
   patrocinador não tem registro por definição, e ausência de registro não é
   ausência de conformidade. ============================================== */
var _agrofitCult=null, _agrofitCultCarregando=false;
function _agrofitCultCarregar(aoPronto){
  if(_agrofitCult||_agrofitCultCarregando) return;
  if(typeof AgrofitCore==='undefined') return;
  _agrofitCultCarregando=true;
  fetch('data/agrofit-culturas.json?v=2').then(function(r){
    if(!r.ok) throw new Error('HTTP '+r.status);
    return r.json();
  }).then(function(j){
    _agrofitCult=AgrofitCore.carregarCulturas(j);
    _agrofitCultCarregando=false;
    if(_agrofitCult && typeof aoPronto==='function') aoPronto();
  }).catch(function(){ _agrofitCultCarregando=false; /* sem rede: simplesmente não há achado */ });
}
/* Achados de registro para os tratamentos do estudo. Devolve [] enquanto o
   arquivo não chegou — ausência de dado nunca vira afirmação. */
function agrofitAchadosCultura(qid, study){
  if(!_agrofitCult || typeof AgrofitCore==='undefined') return [];
  var q=(typeof data!=='undefined'&&data)?(data[qid]||{}):{};
  var escrita=(typeof studyCultura==='function')?studyCultura(study,q):'';
  if(!escrita) return [];
  /* O NOME PRECISA SER RESOLVIDO ANTES DE COMPARAR. A cultura é campo de texto
     livre, e a lista do MAPA está em português: "Soybean" não bate com nada e
     o app dizia que o produto NÃO tem registro para aquela cultura — quando
     tem, para "Soja". Achado falso mata a confiança na ferramenta inteira, e
     este nascia de uma letra diferente.
     Sem resolver, o app CALA sobre registro e diz apenas que não reconhece a
     cultura — não reconhecer não é o mesmo que estar errado. */
  var B=(typeof window!=='undefined')?window.BBCHCore:null;
  var cultura=(B&&B.canonica)?B.canonica(escrita):escrita;
  if(!cultura){
    /* Só vale dizer isso quando havia o que conferir: um estudo sem produto
       registrado não perde nada por a cultura não ser reconhecida. */
    var temReg=((study||{}).tratamentos||[]).some(function(t){
      return ((typeof tratComponentes==='function')?tratComponentes(t):[]).some(function(c){
        var it=null; try{ it=(c.itemId&&typeof itemPorId==='function')?itemPorId(c.itemId):null; }catch(e){}
        return !!(it&&String(it.registro||'').trim());
      });
    });
    if(!temReg) return [];
    return [{codigo:'cultura-nao-reconhecida', severidade:'nota',
      texto:'Não reconheço a cultura "'+escrita+'". Sem isso não confiro o registro dos produtos '+
            'no Agrofit nem ofereço os estádios BBCH. Se for uma das culturas conhecidas, '+
            'escreva o nome em português (ex.: "Soja" em vez de "Soybean").',
      tratamentos:[]}];
  }
  var out=[], vistos={};
  ((study||{}).tratamentos||[]).forEach(function(t){
    if(!t||!t.id) return;
    var comps=(typeof tratComponentes==='function')?tratComponentes(t):[];
    comps.forEach(function(c){
      var it=null;
      try{ it=(c.itemId && typeof itemPorId==='function')?itemPorId(c.itemId):null; }catch(e){}
      var reg=it&&String(it.registro||'').trim();
      if(!reg) return;                       /* sem registro: nada a dizer */
      var r=AgrofitCore.registradoPara(_agrofitCult, reg, cultura);
      if(!r.conhecido || r.registrado!==false) return;
      var chave=reg+'|'+t.id;
      if(vistos[chave]) return; vistos[chave]=1;
      out.push({codigo:'produto-sem-registro-para-cultura', severidade:'nota',
        texto:(it.nome||c.nome||t.id)+' (registro '+reg+') não tem '+cultura+
              ' entre as culturas registradas no Agrofit.',
        tratamentos:[t.id]});
    });
  });
  return out;
}
/* Bloco do verificador de desenho no cartão do estudo.
   A aritmética é de `vendor/protocolo-core.js`; aqui só se pinta. Silencioso
   quando não há nada a dizer — um verificador que fala sempre vira decoração. */
function protocoloVerificaHtml(study, _pvQid){
  /* Dispara o carregamento das culturas na primeira vez e repinta o estudo
     quando ele chegar — o cartão não tem campo de digitação, então repintar
     aqui não arranca nada de ninguém (ver a lição da busca do Agrofit). */
  _agrofitCultCarregar(function(){
    if(_estudoNaTela(_pvQid,(study||{}).id)) openStudyDetail(curV, curSid);
  });
  var P=(typeof window!=='undefined')?window.ProtocoloCore:null;
  if(!P||!study) return '';
  var achados=[];
  try{ achados=P.verificar(study)||[]; }catch(e){ return ''; }
  /* O achado de registro entra na MESMA lista: para quem lê, "o desenho tem uma
     pergunta" e "o produto não tem registro para esta cultura" são a mesma
     conferência, feita antes de instalar. */
  try{ achados=achados.concat(agrofitAchadosCultura(_pvQid, study)||[]); }catch(e){}
  if(!achados.length) return '';
  var conferir=achados.filter(function(a){ return a.severidade==='conferir'; });
  var notas=achados.filter(function(a){ return a.severidade!=='conferir'; });
  function linha(a){
    return '<div>'+(a.severidade==='conferir'?'⚠ ':'· ')+esc(a.texto)+'</div>';
  }
  var h='<div class="lote-bloco"><div class="jan-t">Conferência do desenho</div>';
  if(conferir.length) h+='<div class="jan-cob">'+conferir.map(linha).join('')+'</div>';
  if(notas.length) h+='<div class="jan-det">'+notas.map(linha).join('')+'</div>';
  h+='<div class="jan-pe">'+esc(P.resumo(achados))+'</div>';
  return h+'</div>';
}

/* Achados de DOMÍNIO e TEMPORAIS (§12) — o que o dado diz sobre si mesmo.
   Estes não precisam de nenhum registro novo: são comparações entre campos que
   já estão gravados. Ficam à parte dos achados de execução porque nascem do
   ESTUDO, não do evento isolado — "avaliação antes da aplicação" só existe
   quando se olha os dois. */
function _forenseAchadosEstudo(study, qid){
  var out=[];
  if(!study) return out;
  function br(d){ try{ return isoToBR(d)||d; }catch(e){ return d; } }
  function dia(x){ return String((x&&x.data)||'').slice(0,10); }
  var hoje=''; try{ hoje=todayISO(); }catch(e){}

  var aps=(study.aplicacoes||[]).filter(dia).slice().sort(function(a,b){ return dia(a).localeCompare(dia(b)); });
  var avs=(study.avaliacoes||[]).filter(dia).slice().sort(function(a,b){ return dia(a).localeCompare(dia(b)); });

  /* Avaliação antes de qualquer aplicação: ou a data está errada, ou a leitura é
     de pré-tratamento e deveria estar declarada como tal. */
  if(aps.length){
    var primeira=dia(aps[0]);
    avs.forEach(function(a){
      if(dia(a)<primeira) out.push({codigo:'avaliacao-antes-da-aplicacao', severidade:'conferir',
        texto:'A avaliação de '+br(dia(a))+' é anterior à primeira aplicação ('+br(primeira)+').'});
    });
  }

  /* Aplicação antes do plantio. */
  var plantio=''; try{ plantio=String(studyPlantio(study)||'').slice(0,10); }catch(e){}
  if(plantio) aps.forEach(function(a){
    if(dia(a)<plantio) out.push({codigo:'aplicacao-antes-do-plantio', severidade:'conferir',
      texto:'A aplicação de '+br(dia(a))+' é anterior ao plantio ('+br(plantio)+').'});
  });

  /* Data no futuro. Evento programado é agenda; evento REGISTRADO com data
     futura é digitação. Só conta o que tem registro. */
  if(hoje) aps.concat(avs).forEach(function(e){
    if(dia(e)>hoje && (e.carimbo||(e.notas&&Object.keys(e.notas).length)))
      out.push({codigo:'data-no-futuro', severidade:'conferir',
        texto:'Há registro com data no futuro ('+br(dia(e))+').'});
  });

  /* BBCH retrocedendo: a planta não volta de estádio. */
  var comBbch=aps.concat(avs).filter(function(e){ return e && e.bbch!=='' && e.bbch!=null; })
    .sort(function(a,b){ return dia(a).localeCompare(dia(b)); });
  for(var i=1;i<comBbch.length;i++){
    var ant=parseInt(comBbch[i-1].bbch,10), at=parseInt(comBbch[i].bbch,10);
    if(isFinite(ant)&&isFinite(at)&&at<ant)
      out.push({codigo:'bbch-retrocedendo', severidade:'conferir',
        texto:'BBCH retrocede de '+ant+' ('+br(dia(comBbch[i-1]))+') para '+at+' ('+br(dia(comBbch[i]))+').'});
  }

  /* Leitura que DIMINUI numa variável que não diminui (mortos, severidade…): o
     mesmo aviso que a grade dá em vermelho na hora do lançamento, agora na folha.
     Pela mesma conta (AvaliacaoCore.quedas), contado por variável, com um exemplo
     para quem for conferir — vinte quedas são um achado com vinte ocorrências. */
  if(typeof AvaliacaoCore!=='undefined' && AvaliacaoCore.quedas){
    var porVar={}, ordemV=[];
    avs.forEach(function(a){
      AvaliacaoCore.quedas(study, a).forEach(function(qd){
        if(!porVar[qd.v]){ porVar[qd.v]={n:0, ex:qd}; ordemV.push(qd.v); }
        porVar[qd.v].n++;
      });
    });
    ordemV.forEach(function(v){
      var o=porVar[v], ex=o.ex, nf=function(x){ return String(Math.round(x*100)/100).replace('.',','); };
      out.push({codigo:'leitura-menor-que-a-anterior', severidade:'conferir',
        texto:o.n+' '+_nP(o.n,'leitura','leituras')+' de "'+v+'" '+_nP(o.n,'menor','menores')+' que a da avaliação anterior na mesma parcela, numa variável que não diminui'+
          ' (ex.: '+ex.row+', '+nf(ex.antes)+' em '+br(ex.data)+' e '+nf(ex.agora)+' em '+br(ex.dataAgora)+').'});
    });
  }

  return out;
}

/* Valores fora do domínio da própria variável. A tela já valida na digitação;
   isto pega o que entrou por outro caminho — importação, sincronização de uma
   versão antiga, edição fora do formulário. Conta em vez de listar célula a
   célula: vinte achados iguais são um achado com vinte ocorrências. */
function _forenseDominio(av){
  var out=[];
  if(!av || !av.notas) return out;
  var fora={};
  (av.variaveis||[]).forEach(function(v){
    var cfg=null; try{ cfg=_avCfg(av,v); }catch(e){ return; }
    if(!cfg) return;
    Object.keys(av.notas).forEach(function(k){
      var raw=(av.notas[k]||{})[v];
      if(raw==null||String(raw).trim()==='') return;
      var n=parseFloat(String(raw).replace(',','.'));
      if(!isFinite(n)) return;
      var m='';
      if(n<0) m='negativo';
      else if(cfg.tipo==='pct' && n>100) m='acima de 100%';
      else if(cfg.tipo==='escala' && cfg.escalaModo==='nota' && n>cfg.escalaMax) m='acima do máximo da escala ('+cfg.escalaMax+')';
      else if(cfg.tipo==='escala' && cfg.escalaModo==='nota' && n<(cfg.escalaMin||0)) m='abaixo do mínimo da escala ('+cfg.escalaMin+')';
      else if(cfg.tipo==='escala' && cfg.escalaModo!=='nota' && n>100) m='índice acima de 100%';
      /* Com sub-amostras a nota da parcela é a MÉDIA: 11,5 de (12+11)/2 é a conta certa, não erro. */
      else if(cfg.tipo==='contagem' && !((parseInt(cfg.sub,10)||1)>1) && Math.abs(n-Math.round(n))>1e-9) m='contagem fracionada';
      if(!m) return;
      var ch=v+'|'+m;
      fora[ch]=fora[ch]||{v:v, m:m, n:0};
      fora[ch].n++;
    });
  });
  Object.keys(fora).forEach(function(ch){
    var d=fora[ch];
    out.push({codigo:'valor-fora-do-dominio', severidade:'conferir',
      texto:d.n+' '+_nP(d.n,'valor','valores')+' '+d.m+' na variável "'+d.v+'".'});
  });
  return out;
}
function _forenseAchados(r){
  var out=[];
  if(!r) return out;
  _forenseDominio(r).forEach(function(a){ out.push(a); });

  (r.consumos||[]).forEach(function(c){
    if(c && c.vencido) out.push({
      codigo:'lote-vencido', severidade:'conferir',
      texto:'Lote '+(c.codigo||'?')+' ('+(c.nome||'?')+') estava vencido em '+
            ((typeof isoToBR==='function'&&isoToBR(c.validade))||c.validade||'?')+
            ', data desta aplicação.'
    });
  });

  (r.consumoAvisos||[]).forEach(function(a){
    if(a) out.push({
      codigo:'baixa-recusada', severidade:'conferir',
      texto:'Baixa em lote não registrada'+(a.nome?(' ('+a.nome+')'):'')+': '+(a.motivo||'')
    });
  });

  var p=r.pos;
  if(p && !p.erro && p.chuvaMm!=null && p.choveu && p.primeiraChuvaHoras!=null && p.primeiraChuvaHoras<=6){
    out.push({
      codigo:'chuva-apos-aplicacao', severidade:'conferir',
      texto:'Choveu '+String(p.chuvaMm).replace('.',',')+' mm nas '+p.horas+' h seguintes, '+
            'a primeira '+String(p.primeiraChuvaHoras).replace('.',',')+' h depois da aplicação — '+
            'considerar lavagem ao interpretar o resultado.'+
            (p.horaConhecida?'':' A aplicação não registrou hora, então a janela conta o dia inteiro.')
    });
  }
  /* A janela do protocolo, já conferida e GRAVADA no salvar da aplicação
     (janelaRegistro): o desvio vai para a mesma lista das outras ocorrências,
     uma linha por aplicação, com o que saiu da faixa e o motivo registrado.
     Nada é recalculado aqui — vale o que se gravou no dia. Item sem registro
     (aplicação lançada depois, sem clima) é lacuna: falta de informação, nunca
     "fora da janela" por suposição.
     `desvios` em lista separa este registro do `av.janela` da avaliação, que é
     o resumo de clima entre aplicação e leitura e tem outro formato. */
  var jr=r.janela;
  if(jr && Array.isArray(jr.desvios)){
    var txts=function(xs){ return xs.map(function(a){ return String((a&&a.texto)||'').trim(); }).filter(Boolean); };
    var dv=txts(jr.desvios);
    if(dv.length){
      var jus=String(jr.justificativa||'').trim();
      out.push({
        codigo:'fora-da-janela', severidade:'conferir',
        texto:dv.join(' ')+
              (jus?(' Justificativa registrada: '+jus+(/[.!?]$/.test(jus)?'':'.')):' Sem justificativa registrada.')
      });
    }
    var lac=(jr.lacunas||[]).map(function(a){ return String((a&&a.rotulo)||'').trim(); }).filter(Boolean);
    if(lac.length){
      var nomes=lac.map(function(x){ return x.replace(/^(O|A|Os|As)\s+/,''); });
      var lista=nomes.length>1?(nomes.slice(0,-1).join(', ')+' e '+nomes[nomes.length-1]):nomes[0];
      out.push({
        codigo:'janela-sem-informacao', severidade:'nota',
        texto:'Sem registro de '+lista+' nesta aplicação. '+(nomes.length>1?'Esses itens':'Esse item')+
              ' da janela do protocolo não '+(nomes.length>1?'puderam':'pôde')+' ser '+(nomes.length>1?'conferidos':'conferido')+
              ': é falta de informação, não desvio.'
      });
    }
  }

  /* Janela ainda aberta não é achado: é leitura incompleta, e dizer isso evita
     que alguém leia "0 mm" como "não choveu". */
  if(p && !p.erro && p.completa===false) out.push({
    codigo:'chuva-janela-aberta', severidade:'nota',
    texto:'A janela de chuva desta aplicação ainda não fechou; o total é parcial.'
  });
  if(p && !p.erro && p.coberturaPct!=null && p.coberturaPct<100) out.push({
    codigo:'chuva-cobertura-parcial', severidade:'nota',
    texto:'A estação tinha leitura em '+(p.diasComLeitura||0)+' de '+(p.dias||0)+
          ' dias da janela ('+p.coberturaPct+'%).'
  });

  return out;
}
function _forenseDe(r, tipo){
  if(!r) return null;
  var c=r.carimbo||{};
  var mom=''; try{ if(r.momento){ var m=avMomento(r,null); if(m&&m.explicito) mom=m.rotulo; } }catch(e){}
  var ident=_identidadeBPL(c.rubricaNome,c.rubricaPor);
  return {
    tipo:tipo,
    evento:((typeof isoToBR==='function'?isoToBR(r.data):r.data)||''),
    hora:(r.hora||c.horaEvento||''),
    momento:mom,
    registro:(c.data||''),
    /* separadas, sempre: onde o ENSAIO está × onde o AVALIADOR estava */
    centro:(c.centro&&c.centro.length===2?{lat:c.centro[0], lng:c.centro[1]}:null),
    gps:(c.gps?{lat:c.gps.lat, lng:c.gps.lng, acc:c.gps.acc}:null),
    distancia:((c.gps && c.centro && c.centro.length===2)
      ? (function(){ try{ return Math.round(measureDistance([c.centro[0],c.centro[1]],[c.gps.lat,c.gps.lng])); }catch(e){ return null; } })()
      : null),
    clima:(c.clima?{fonte:(c.clima.fonte||''), temp:c.clima.temp, umidade:c.clima.umidade,
                    vento:c.clima.vento, hora:(c.clima.hora||'')}:null),
    ndvi:(c.ndvi&&c.ndvi.ndvi!=null?c.ndvi.ndvi:null),
    assinada:!!c.rubrica,
    assinadaPor:ident.nome,
    assinadaEmail:ident.email,
    assinadaEm:(c.rubricaEm||null),
    /* §12 — a execução também tem achados, e até aqui a folha não os via.
       Estes três nascem de dado que o app passou a gravar sozinho: de que lote o
       material saiu, se aquele lote estava vencido no dia, o que se recusou a
       baixar e o que caiu do céu depois. Vão como CONTAGEM E CLASSIFICAÇÃO — nunca
       como acusação, e nunca como score: "conferir", jamais "fraudado". */
    achados:_forenseAchados(r)
  };
}
function _autorBPL(study){
  study=study||{};
  var id=_identidadeBPL(study.autor,study.autorEmail);
  /* Se o estudo já aponta para uma conta específica, nunca atribuir a autoria a
     quem apenas abriu a folha. Sem nome cadastrado, a saída honesta é
     "Não identificado" + o ID técnico; depois que o cadastro for preenchido a
     mesma folha passa a resolver essa pessoa. */
  if(id.nome!=='Não identificado' || String(study.autor||study.autorEmail||'').trim()) return id;
  var nome='',email='';
  try{ nome=(typeof _currentUserName==='function'&&_currentUserName())||''; }catch(e){}
  try{ email=(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''; }catch(e){}
  return _identidadeBPL(nome,email);
}
/* Nome do produto/ativo para a folha em inglês. Um tratamento pode ser mistura
   ("Produto A + Produto B"): cada parte é traduzida por si, e a que não estiver
   na tabela volta em português. */
function _pranchaNomeEN(nome){
  var T=(typeof window!=='undefined')?window.AtivosEN:null;
  var s=String(nome==null?'':nome).trim();
  if(!T || !s) return s;
  return s.split(/\s\+\s/).map(function(parte){
    var r=T.emIngles(parte.trim());
    return r.nome||parte.trim();
  }).join(' + ');
}
/* Número da aplicação para a prancha: vazio é null (a folha escreve "—"), e
   vento 0 (calmaria) continua 0 — antes "a.ventoIni||null" apagava o zero. */
function _pnum(v){ if(v==null||v==='') return null; var n=Number(String(v).replace(',','.')); return isFinite(n)?n:null; }
var _pranchaMetVaria=false;
function _pranchaPayload(qid, sid, variavel){
  var q=data[qid]||{}, s=(q.estudos||[]).find(function(x){ return x && x.id===sid; });
  if(!s) return { erro:'Estudo não encontrado.' };
  s=(typeof normalizeStudy==='function')?normalizeStudy(s):s;
  /* FAIXA ÚNICA POR TRATAMENTO: a folha sai, descritiva. Até a 38ª ela
     recusava ("esta prancha exige replicação"), e o ensaio em faixa ficava
     sem figura nenhuma para o relatório. A recusa protegia uma coisa certa:
     os trechos são SUBAMOSTRAS da mesma faixa, não repetições — se entrassem
     como blocos, sairiam ANOVA, letras e barra de erro medindo a variação
     dentro de um pedaço de terra e chamando isso de efeito do produto.
     Então eles NÃO entram como blocos: cada tratamento vira UMA unidade, com
     a média dos trechos lidos naquela data. A folha cai exatamente no caminho
     de uma repetição (SEM_REP) — sem resíduo, sem teste — e diz, em cada
     legenda, que o valor é a média dos trechos de uma faixa única. */
  var faixa=(s.desenho==='faixas');

  var trats=(s.tratamentos||[]).filter(function(t){ return t && t.id; });
  var reps=Math.max(1, parseInt(s.numRepeticoes)||1);
  if(trats.length<2) return { erro:'A prancha precisa de ao menos 2 tratamentos.' };
  /* Uma repetição: a folha SAI, descritiva — sem ANOVA, letras nem barra de
     erro, porque sem repetição não há resíduo (ver SEM_REP na prancha). Antes
     ela recusava, e um ensaio demonstrativo ficava sem figura nenhuma. */

  if(!variavel){ var vs=_pranchaVariaveis(s); if(!vs.length) return { erro:'Nenhuma variável com nota lançada neste estudo.' }; variavel=vs[0]; }

  var base=_pranchaBase(s);
  var dts=_pranchaDatas(s, variavel, trats, reps, base.data);
  if(!dts.comData) return { erro:'Nenhuma avaliação datada com a variável "'+variavel+'".' };
  if(!dts.usadas.length){
    if(!dts.parciais.length) return { erro:'Nenhuma avaliação com data utilizável para "'+variavel+'".' };
    if(faixa) return { erro:'Nenhuma data de "'+variavel+'" tem trecho lido em todos os tratamentos, que é o mínimo para a folha:\n\n• '+
      dts.parciais.map(function(x){ return (isoToBR(x.av.data)||'')+' — '+x.faltam+' tratamento'+(x.faltam>1?'s':'')+' sem trecho'; }).join('\n• ')+
      '\n\nLance ao menos um trecho de cada faixa numa das datas.' };
    return { erro:'Nenhuma data de "'+variavel+'" está com a grade cheia (todo tratamento × bloco), que é o mínimo para a ANOVA:\n\n• '+
      dts.parciais.map(function(x){ return (isoToBR(x.av.data)||'')+' — faltam '+x.faltam+' de '+(trats.length*reps)+' notas'; }).join('\n• ')+
      '\n\nComplete uma das datas ou remova os tratamentos que não foram avaliados.' };
  }
  if(dts.degenerado) return { erro:(dts.degenerado==='zero')
    ? ('Não há o que plotar para "'+variavel+'": todas as notas são zero (a ocorrência não aconteceu).')
    : ('Não há o que plotar para "'+variavel+'": a nota é igual em todas as parcelas, então não há variação para analisar.') };
  var avs=dts.usadas;
  /* avisos: a folha sai, mas o usuário precisa saber o que ficou de fora */
  var avisos=[];
  /* Abrir gráfico é leitura e não se interrompe com pergunta (ver
     openPranchaEstudo). Então a figura sai com a dose em número cru, e o aviso
     diz por quê — antes, o eixo estampava "10 L/ha" numa dose que ninguém
     declarou, e a figura ia para o relatório do cliente com essa autoridade. */
  if(doseUnidadePendente(s)) avisos.push('Unidade da dose não declarada no estudo: as doses saem '+
    'só com o número. Declare a unidade no cadastro do estudo (L/ha, mL/ha, g/ha, kg/ha ou mg/ha) '+
    'e gere a figura de novo.');
  if(dts.parciais.length) avisos.push(dts.parciais.length+' '+_nP(dts.parciais.length,'avaliação','avaliações')+' fora da folha por '+(faixa?'tratamento sem trecho lido':'grade incompleta')+': '+
    dts.parciais.map(function(x){ return (isoToBR(x.av.data)||'')+' (faltam '+x.faltam+(faixa?' tratamento'+(x.faltam>1?'s':''):'')+')'; }).join(', '));
  if(dts.descartadasPreAplicacao) avisos.push(dts.descartadasPreAplicacao+' '+_nP(dts.descartadasPreAplicacao,'avaliação anterior','avaliações anteriores')+' à aplicação ficaram de fora (linha de base).');
  /* dito ANTES de abrir, como os outros: a figura vai para o relatório, e quem
     a leva precisa saber que ela não tem teste */
  if(faixa) avisos.push('Ensaio em faixas: cada tratamento é uma faixa única e os trechos são subamostras dela. A folha sai descritiva — média dos trechos, curva, AACPD e eficácia de Abbott, sem ANOVA, letras nem barra de erro.');
  else if(reps<2) avisos.push('Uma repetição por tratamento: a folha sai descritiva — valores das parcelas, curva, AACPD e eficácia de Abbott, sem ANOVA, letras nem barra de erro.');
  if(base.fonte==='avaliacao') avisos.push('Sem aplicação ou início registrados: os dias são contados a partir da 1ª avaliação.');
  else if(base.fonte==='inicio') avisos.push('Sem aplicação registrada: os dias são contados a partir do início programado do estudo.');

  /* cubo [trat][bloco][avaliação] — só datas completas chegam aqui.
     Em faixas: um "bloco" só, com a média dos trechos lidos em cada data, e a
     contagem de trechos de cada tratamento em cada data (vai para a folha). */
  var sev=[], trecos=null;
  if(faixa){
    trecos=[];
    trats.forEach(function(t){
      var serie=[], conta=[];
      avs.forEach(function(x){
        var soma=0, n=0;
        for(var r=1;r<=reps;r++){
          var raw=_avNota(x.av,{key:_avRowKey(t.id,r),tratId:t.id,rep:r},variavel,s);
          var v=parseFloat(String(raw==null?'':raw).replace(',','.'));
          if(isFinite(v)){ soma+=v; n++; }
        }
        serie.push(n?soma/n:NaN); conta.push(n);
      });
      sev.push([serie]); trecos.push(conta);
    });
  }
  else trats.forEach(function(t){
    var porBloco=[];
    for(var r=1;r<=reps;r++){
      var serie=[];
      avs.forEach(function(x){
        var raw=_avNota(x.av,{key:_avRowKey(t.id,r),tratId:t.id,rep:r},variavel,s);
        serie.push(parseFloat(String(raw==null?'':raw).replace(',','.')));
      });
      porBloco.push(serie);
    }
    sev.push(porBloco);
  });

  /* A MESMA testemunha da tela de resultados (studyTestemunha): antes era a 1ª
     marcada, que podia ser o padrão positivo ou a sem alvo, e a prancha
     mostrava outra eficácia. Sem nenhuma marcada, a prancha avisa. */
  var _semTest=!trats.some(function(t){ return !!t.testemunha; });
  var _idTest=studyTestemunha(s);
  var iTest=trats.findIndex(function(t){ return t.id===_idTest; });
  if(iTest<0) iTest=0;

  var loc=(typeof LOCAIS!=='undefined' && LOCAIS && typeof QLOCAL!=='undefined' && QLOCAL && LOCAIS[QLOCAL[qid]])||{};
  var dd=function(n){ return (n<10?'0':'')+n; };
  var hoje=new Date();
  var autorId=_autorBPL(s);
  var autor=(autorId.nome==='Não identificado'?'':autorId.nome);
  var titulo=s.nome||s.codigo||s.id;
  /* config da variável vem da avaliação mais recente que a define */
  var avRef=(_avCfgDoEstudo(s,variavel)||avs[avs.length-1].av);
  var _vc=_avCfg(avRef,variavel);
  var escalaTxt=(_vc.tipo==='escala')?(_vc.escalaNome||('Escala de notas '+(_vc.escalaMin||0)+'–'+_vc.escalaMax)):'';
  /* cultura: o estudo manda, a quadra é o padrão */
  var _cultura=studyCultura(s,q);

  return {
    estudo:{
      codigo:(s.codigo||s.nome||s.id), autor:autor,
      data:{ pt:dd(hoje.getDate())+'/'+dd(hoje.getMonth()+1)+'/'+hoje.getFullYear(),
             en:hoje.getFullYear()+'-'+dd(hoje.getMonth()+1)+'-'+dd(hoje.getDate()) },
      delineamento:(function(){
        var d={ blocos:(faixa?1:reps), parcelaM2:null, parcela:'', caldaLha:null,
                /* DIC: a prancha rodava blocos ao acaso em todo estudo, e o
                   bioensaio inteiramente casualizado saía com linha de Blocos */
                dic:(!faixa && s.desenho==='dic'),
                /* DQL e subdividida: a folha mostra as médias; o teste é o da
                   estatística completa (erro de linha/coluna, erro a/b). */
                outro:((s.desenho==='dql'||s.desenho==='subdividida')?s.desenho:null) };
        if(faixa){
          var todos=[].concat.apply([], trecos);
          d.faixa={ trecosMin:Math.min.apply(null,todos), trecosMax:Math.max.apply(null,todos),
                    trecosPlanejados:reps, trecos:trecos };
        }
        return d;
      })(),
      /* alvo = a variável avaliada (Mancha angular, Cercospora...): a prancha já sabe
         usar em todas as legendas, e sem isso toda folha saía sem dizer o alvo.
         escala = a escala diagramática, quando a variável for do tipo escala. */
      /* O ALVO é o que se combate — "Ferrugem asiática", "Ácaro-da-leprose" —
         e não o nome da coluna medida. Vinha da variável por falta de campo
         próprio, e por isso saía "Alvo: Mortalidade" no rodapé. Agora vem do
         cadastro do estudo; sem preencher, cai na variável como antes. */
      alvo:((s.alvo||'').trim() || variavel),
      alvoSci:((s.alvoSci||'').trim()),
      tipoEstudo:(s.tipoEstudo||''),
      /* CAMPO ou BANCADA — dito, não deduzido. A folha vinha adivinhando o mundo
         pelo sentido da variável, e por isso um bioensaio saía intitulado "curva
         de progresso da doença". Quem sabe é a quadra. */
      contexto:((typeof isQuadraLab==='function' && isQuadraLab(qid))?'lab':'campo'),
      /* centro da quadra, para a prancha buscar o clima do período (só campo) */
      ll:(function(){ try{ if(typeof isQuadraLab==='function' && isQuadraLab(qid)) return null;
            var c=(typeof quadraCenter==='function')?quadraCenter(qid):null;
            return (c && isFinite(c[0]) && isFinite(c[1])) ? [+c[0],+c[1]] : null; }catch(e){ return null; } })(),
      labTipo:((typeof estudoLabTipo==='function' && estudoLabTipo(qid,s))||''),
      /* a contagem do tempo que o estudo declarou (horas na bancada) */
      tempoUnidade:(s.avalUnidade==='horas'?'horas':'dias'),
      /* N e sub: quantos INDIVÍDUOS a parcela tem. Num bioensaio "n = 4" são os
         potes; o que sustenta o resultado são os 4 × 10 = 40 ácaros. A figura
         precisa dos dois números para dizer a verdade sobre o tamanho amostral. */
      variavel:{ nome:variavel, tipo:_avTipo(avRef,variavel), sentido:_avSentido(avRef,variavel),
                 N:(_vc.N||0), sub:(_vc.sub||1),
                 /* altura, produtividade, peso: medida, não dano — a prancha
                    troca a eficácia de Abbott pela diferença sobre a testemunha */
                 medida:_avEhMedida(avRef,variavel) },
      /* Identificação: o ESTUDO manda, a QUADRA é o padrão. A quadra já sabe
         cultivar e plantio; o estudo pode discordar (mesma quadra, outro
         ensaio) ou completar o que a quadra não tem. */
      variedade:studyVariedade(s,q),
      plantio:studyPlantio(s,q),
      refDAA:base.fonte,
      pt:{ titulo:titulo, local:(loc.nome||''), cultura:_cultura, safra:'', escala:escalaTxt },
      en:{ titulo:titulo, local:(loc.nome||''), cultura:_cultura, safra:'', escala:escalaTxt }
    },
    semTestemunha: _semTest,
    tratamentos: (_pranchaMetVaria=(typeof studyMetodosVariam==='function'&&studyMetodosVariam(s,qid)), trats).map(function(t,i){
      /* Drone e costal no mesmo estudo: T2 e T3 têm o mesmo produto e a mesma
         dose, e na figura saíam idênticos — a diferença entre eles É o método.
         Quando os métodos variam, ele vai junto da dose em todas as vistas. */
      var _met=''; try{ if(_pranchaMetVaria && !_tratSemAplicacao(t)) _met=APLIC_METODOS_CURTO[tratMetodo(s,qid,t)]||''; }catch(e){}
      var _dTxt=doseTextoDe(s, t.dose);
      /* O campo `en` sempre existiu no contrato da prancha e sempre recebeu o
         nome em português — então o botão EN produzia uma figura em inglês com
         "tebuconazol" no eixo. Agora ele passa pela tabela de nomes ISO.
         Sem entrada na tabela, volta o português: nome não traduzido é
         visivelmente português, nome inventado passa por inglês. */
      return { id:t.id, pt:(t.produto||t.id), en:_pranchaNomeEN(t.produto||t.id),
               ia:(t.ia||'—'), iaEn:_pranchaNomeEN(t.ia||''),
               dose:(parseFloat(String(t.dose||'').replace(',','.'))||0),
               doseTxt:(_met?((_dTxt?_dTxt+' · ':'')+_met):_dTxt),   /* já com unidade; preserva mistura "500 + 300" */
               metodo:_met,
               doseUnid:doseUnidadeDe(s, t.dose),
               gia:(t.gia||''), testemunha:(i===iTest) };
    }),
    /* Eixo do tempo em DIAS (HAT vira fração) — a AACPD integra por trapézio
       sobre ele. `momentos` é só o rótulo: "2 HAT", "7 DAA". */
    daa: avs.map(function(x){ return x.mom?x.mom.dias:x.daa; }),
    momentos: avs.map(function(x){ return x.mom?x.mom.rotulo:(x.daa+' DAA'); }),
    blocos: Array.from({length:(faixa?1:reps)},function(_,i){ return i+1; }),
    sev: sev,
    avaliacoes: avs.map(function(x){
      return { daa:x.daa, data:{ pt:(isoToBR(x.av.data)||''), en:(x.av.data||'') } };
    }),
    aplicacoes: (s.aplicacoes||[]).map(function(a,i){
      return { n:i+1, data:{ pt:(isoToBR(a.data)||''), en:(a.data||'') },
               estadio:(a.bbch||''), vol:_pnum(a.volume), temp:_pnum(a.tempIni),
               ur:_pnum(a.urIni), vento:_pnum(a.ventoIni), bico:(a.bico||'') };
    }),
    variavel: variavel,
    /* BPL: a folha forense precisa das duas datas de cada registro (quando o
       evento aconteceu × quando foi digitado), de onde e com que clima, de quem
       assinou, e da trilha de auditoria do estudo. Nada disso é derivável da
       matriz de notas — tem de viajar junto. */
    bpl: {
      /* Registros antigos podiam trazer o e-mail em `autor`. Resolve o nome no
         cadastro da MESMA conta e mantém o e-mail em campo técnico separado. */
      autor: autorId.nome,
      autorEmail: autorId.email,
      finalizado: !!(s.finalizado || s.finalizacao),
      finalizadoEm: (s.finalizadoEm || (s.finalizacao&&s.finalizacao.em) || null),
      registros: []
        .concat((s.aplicacoes||[]).map(function(a){ return _forenseDe(a,'APL'); }))
        .concat((s.avaliacoes||[]).map(function(a){ return _forenseDe(a,'AV'); }))
        .filter(Boolean),
      /* Achados que não pertencem a um registro isolado: "avaliação antes da
         aplicação" só existe quando se olham os dois. Vão à parte, e a folha os
         mostra na mesma lista de achados. */
      achadosEstudo:(function(){ try{ return _forenseAchadosEstudo(s, qid); }catch(e){ return []; } })(),
      trilha: (s.audit||[]).map(function(e){
        var q=new Date(e.ts||0);
        var id=_identidadeBPL(e.user,e.por);
        return { quando: (isNaN(q) ? '' : _agFormatDateTime(q,{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})),
                 quem: id.nome, email:id.email, acao: (e.action || ''), detalhe: (e.details || '') };
      })
    },
    avisos: avisos
  };
}
function openPranchaEstudo(qid, sid, variavel, vista){
  var p;
  try{ p=_pranchaPayload(qid, sid, variavel); }
  catch(e){ alert('Não foi possível montar a prancha: '+e.message); return; }
  if(p && p.erro){ alert(p.erro); return; }
  /* o dossiê pode abrir a prancha já na folha certa (ex.: a do clima) */
  if(p && vista) p.vista=String(vista);
  /* Abrir um gráfico é leitura, não assinatura: nunca interromper a prancha com
     um prompt inesperado. Se faltar nome, a folha continua honesta (não usa o
     e-mail como pessoa) e orienta onde cadastrar. A rubrica/finalização ainda
     exige a identificação no momento do ato. */
  if(p&&p.bpl&&p.bpl.autor==='Não identificado'){
    var atualEmail=''; try{ atualEmail=String((typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'').toLowerCase(); }catch(e){}
    if(!p.bpl.autorEmail || (atualEmail&&String(p.bpl.autorEmail).toLowerCase()===atualEmail)){
      if(typeof _stxToast==='function') _stxToast('⚠ Responsável sem nome cadastrado. Use menu → Meu nome e assinatura.');
    }else if(typeof _stxToast==='function'){
      _stxToast('⚠ O responsável deste estudo ainda não tem nome cadastrado. O e-mail ficará apenas como ID técnico.');
    }
  }
  /* a folha sai, mas o que ficou de fora precisa ser dito ANTES — senão o gráfico
     parece completo e não é (o que vale relatório em BPL) */
  if(p && p.avisos && p.avisos.length && typeof _stxToast==='function') _stxToast('⚠ '+p.avisos.join(' · '));
  try{ localStorage.setItem('agracta-prancha-handoff', JSON.stringify(p)); }
  catch(e){ alert('Não foi possível preparar os dados da prancha.'); return; }
  _openPranchaFrame('prancha.html', 'Gráficos — '+(p.estudo.codigo||''));
}

/* ======================= CROQUI — prancha de figura do mapa =======================
   Monta a folha vetorial das quadras para o relatório. A geometria sai do QGEO
   (lat/lng); a projeção para metro acontece dentro do croqui.html. Cada quadra
   é pintada pelo estudo que abriga — ou pela cultura, quando não há estudo. */
/* Recorte do solo que a folha do croqui precisa. Fora daqui o croqui não sabe
   nada sobre Embrapa nem SoilGrids — ele recebe classe, ordem e composição. */
function _croquiSolo(id){
  var cart=(typeof soloDaQuadra==='function')?soloDaQuadra(id):null;
  var ob=(typeof soloObservado==='function')?soloObservado(id):null;
  if(!cart && !ob) return null;
  var classe=(ob&&ob.classe)||((cart&&!cart.semCobertura)?cart.classe:null);
  if(!classe) return null;
  var ordem=(ob&&ob.classe)?(typeof _soloOrdemDe==='function'?_soloOrdemDe(ob.classe):null):(cart&&cart.ordem);
  return {
    classe:classe, ordem:ordem||null,
    sigla:(cart&&cart.sigla)||null,
    cor:(typeof soloCor==='function'?soloCor(ordem):null),
    escala:(cart&&cart.escala)||null,
    fonte:(ob&&ob.classe)?'campo':'mapa',
    unidades:((cart&&cart.unidades)||[]).map(function(u){
      return {sigla:u.sigla||null, classe:u.classe||null, ordem:u.ordem||null,
              pct:(u.pct!=null?u.pct:null), cor:(typeof soloCor==='function'?soloCor(u.ordem):null)};
    })
  };
}

function _croquiPayload(){
  try{ if(typeof ensureLocais==='function') ensureLocais(); }catch(e){}
  var geo = (typeof QGEO!=='undefined' && QGEO) ? QGEO : (window.DEFAULT_QGEO||{});
  var ids = Object.keys(geo).filter(function(id){
    return Array.isArray(geo[id]) && geo[id].length>=3 && !(typeof _delQuadras!=='undefined' && _delQuadras && _delQuadras[id]);
  }).sort();
  if(!ids.length) return null;

  var quadras = ids.map(function(id){
    var q = data[id]||{};
    var est = (q.estudos||[]).find(function(s){ return s && (s.codigo||s.nome); });
    var rot = est ? (est.codigo||est.nome) : (q.cultura||'');
    /* Quadra sem lugar resolvido pertence a onde se está trabalhando — inventar
       um "Sem lugar" fazia a folha exibir uma segunda localidade que não existe.
       Com um único lugar cadastrado, nunca há o que separar. */
    var locId = (typeof QLOCAL!=='undefined' && QLOCAL && QLOCAL[id]) || null;
    if(!locId || !(typeof LOCAIS!=='undefined' && LOCAIS && LOCAIS[locId])) locId = localAtivo;
    var _umSo = (typeof LOCAIS!=='undefined' && LOCAIS && Object.keys(LOCAIS).length <= 1);
    if(_umSo) locId = localAtivo;
    var locNome = (typeof LOCAIS!=='undefined' && LOCAIS && LOCAIS[locId] && LOCAIS[locId].nome) || '';
    return { key: id,                       /* id bruto: único. É a chave. */
             id: quadraNome(id) || id,       /* nome de exibição: PODE repetir entre lugares */
             latlng: geo[id],
             trat: rot || null,
             local: locNome,
             localAtivo: (locId === localAtivo),
             ndvi: (typeof ndviMeans!=='undefined' && ndviMeans && ndviMeans[id]!=null) ? ndviMeans[id] : null,
             /* O croqui pinta por ordem do SiBCS e monta a composição pedológica
                da área a partir de `unidades` — que já vem calculada da consulta,
                não é conta refeita lá. Observado em campo vence o mapa também aqui. */
             solo: _croquiSolo(id) };
  });

  /* metadados do cabeçalho: o primeiro estudo encontrado dá o tom da folha */
  var estudo=null, qEst=null;
  ids.some(function(id){
    var e=((data[id]||{}).estudos||[]).find(function(s){ return s && (s.codigo||s.nome); });
    if(e){ estudo=e; qEst=id; return true; } return false;
  });
  var loc = (typeof LOCAIS!=='undefined' && typeof QLOCAL!=='undefined' && LOCAIS[QLOCAL[qEst||ids[0]]]) || {};
  var hoje = new Date();
  var dd = function(n){ return (n<10?'0':'')+n; };
  var iso = hoje.getFullYear()+'-'+dd(hoje.getMonth()+1)+'-'+dd(hoje.getDate());
  var br  = dd(hoje.getDate())+'/'+dd(hoje.getMonth()+1)+'/'+hoje.getFullYear();
  var autor=''; try{ autor=(typeof _currentUserName==='function'?_currentUserName():'')||''; }catch(e){}
  var titulo = estudo ? (estudo.nome||estudo.codigo||'') : 'Croqui das quadras';
  /* Cultura só entra no subtítulo quando a folha INTEIRA é de uma cultura só.
     Antes saía a cultura de q0 — a primeira quadra com estudo —, então nomear
     a A1 com uma cultura carimbava aquela cultura por cima de uma folha com
     trinta quadras de culturas diferentes. Quadra de laboratório não conta:
     não tem planta plantada, e um lab no meio da seleção zerava o subtítulo. */
  var _culturas = {};
  ids.forEach(function(id){
    if(typeof isQuadraLab==='function' && isQuadraLab(id)) return;
    var c = String((data[id]||{}).cultura||'').trim();
    if(c) _culturas[c]=1;
  });
  var _cKeys = Object.keys(_culturas);
  var cultura = (_cKeys.length===1) ? _cKeys[0] : '';
  var localNome = loc.nome||'';

  /* Camadas que existem no app e podem entrar na folha. O NDVI é um
     imageOverlay com caixa lat/lng e pode ser embutido. A antiga imagem aérea
     operacional deixou de fazer parte do pacote público; a folha usa os tiles
     autorizados abaixo quando precisa de fundo. */
  var camadaNdvi=null;
  try{
    if(typeof ndviOverlay!=='undefined' && ndviOverlay && ndviOverlay._url){
      var b=ndviOverlay.getBounds();
      camadaNdvi={ url:ndviOverlay._url,
                   sul:b.getSouth(), oeste:b.getWest(), norte:b.getNorth(), leste:b.getEast(),
                   indice:(typeof ndviIndex!=='undefined'?ndviIndex:null),
                   data:(typeof ndviDate!=='undefined'?ndviDate:null) };
    }
  }catch(e){ camadaNdvi=null; }
  var camadaBase=null;
  /* Satélite DE VERDADE: só a FONTE dos tiles (Esri World Imagery, que serve com CORS e por
     isso pode ir ao canvas). A caixa NÃO vem daqui: o croqui troca de local e de seleção, e
     uma bbox cravada aqui traria a imagem de um lugar por cima das quadras de outro. Quem
     monta o mosaico é o croqui, a partir das quadras que estiverem selecionadas lá. */
  var camadaSat={ url:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
                  atrib:'Esri, Maxar' };

  return {
    camadaNdvi: camadaNdvi,
    camadaBase: camadaBase,
    camadaSat: camadaSat,
    estudo: {
      codigo: estudo ? (estudo.codigo||estudo.nome||'') : (localNome||'AGRACTA'),
      autor: autor, datum: 'SIRGAS 2000 (WGS 84)',
      data: { pt: br, en: iso },
      /* Sem cena NDVI carregada não há data de cena: antes caía na data de hoje,
         e a legenda afirmava "Sentinel-2 · <hoje>" sobre quadras todas cinza. */
      dataNdvi: (typeof ndviDate!=='undefined'&&ndviDate) ? { pt:(isoToBR(ndviDate)||ndviDate), en:ndviDate } : null,
      pt: { titulo: titulo, local: localNome, cultura: cultura, safra: '' },
      en: { titulo: titulo, local: localNome, cultura: cultura, safra: '' }
    },
    quadras: quadras
  };
}
function openCroqui(){
  var p=null;
  try{ p=_croquiPayload(); }catch(e){ p=null; }
  if(!p){ alert('Não há quadras desenhadas para montar o croqui.'); return; }
  try{ localStorage.setItem('agracta-croqui-handoff', JSON.stringify(p)); }
  catch(e){ alert('Não foi possível preparar os dados do croqui.'); return; }
  _openPranchaFrame('croqui.html', 'Croqui das quadras');
}
/* Overlay das pranchas — mesmo padrão do BioEstat, folha própria. */
function _openPranchaFrame(src, titulo){
  var ov=document.getElementById('prOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='prOvl'; ov.style.cssText='position:fixed;inset:0;z-index:4000;background:#f2f3f1;display:flex;flex-direction:column'; document.body.appendChild(ov); }
  ov.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:var(--gp-s2,#101613);border-bottom:1px solid var(--gp-line,#26322b);color:var(--gp-text-2,#e8efe9);font:700 13px system-ui;flex:0 0 auto">'+
    '<span>'+esc(titulo)+'</span>'+
    '<button onclick="closePrancha()" style="background:var(--gp-s2,#222);color:var(--gp-text-2,#ccc);border:none;border-radius:8px;padding:7px 12px;min-width:44px;min-height:44px;font-weight:800;cursor:pointer">Fechar</button>'+
  '</div>'+
  '<iframe id="prFrame" title="'+esc(titulo)+'" src="'+src+'?t='+Date.now()+'" style="flex:1 1 auto;width:100%;border:0;background:var(--gp-s2,#f2f3f1)"></iframe>';
  ov.style.display='flex';
}
/* Análise probit da bancada (probit.html). Mesma moldura das pranchas; os
   dados digitados lá ficam só neste aparelho, como rascunho da página. */
/* O Probit abria sempre com o "Exemplo do livro" — num laboratório que já tem
   o bioensaio lido, era preciso redigitar dose, testados e mortos (uso 2, #57).
   Agora leva a última leitura do estudo aberto (ou do primeiro estudo do
   laboratório que tenha série de doses e mortalidade n/N) no formato PoloPlus.
   O probit.html lê o pacote uma vez e o apaga. */
function _probitTextoDoEstudo(qid, study){
  var ds=null; try{ ds=bioensaioDados(study,qid); }catch(e){ return ''; }
  if(!ds||ds.vazio||ds.metodo!=='potter'||!ds.leituras.length) return '';
  var L=ds.leituras[ds.leituras.length-1], porT={};
  L.parcelas.forEach(function(p){
    var n=_numBR(p.n,NaN), N=_numBR(p.N,NaN); if(!isFinite(n)||!isFinite(N)||N<=0) return;
    var o=porT[p.tratId]||(porT[p.tratId]={n:0,N:0}); o.n+=n; o.N+=N;
  });
  /* Uma curva por PRODUTO. Antes tudo o que tinha dose entrava na mesma
     curva: num estudo com a escada do AGX e, ao lado, o padrão a 50 ppm e dois
     experimentais a 100 ppm, esses três viravam pontos da curva do AGX e a
     CL50 saía errada. Produto com uma dose só não forma curva e fica de fora. */
  var test=null, grupos={}, ordem=[];
  ds.tratamentos.forEach(function(t){
    var o=porT[t.id]; if(!o) return;
    if(t.testemunha){ test=o; return; }
    var d=t.dose; if(d==null||!isFinite(d)||!(d>0)) return;
    var nome=String(t.nome||'Produto').trim()||'Produto', k=nome.toLowerCase();
    if(!grupos[k]){ grupos[k]={nome:nome, linhas:[]}; ordem.push(k); }
    grupos[k].linhas.push({d:d, txt:String(d).replace('.',',')+' '+o.N+' '+o.n});
  });
  var blocos=ordem.map(function(k){ return grupos[k]; }).filter(function(g){
    var niv={}; g.linhas.forEach(function(x){ niv[x.d]=1; }); return Object.keys(niv).length>=2;
  });
  if(!blocos.length) return '';
  var un=(ds.serie&&ds.serie.unidade)||(study.doseModo==='ppm'?'ppm':(study.doseUnidade||''));
  return '='+(study.codigo||study.id)+' · '+L.rotulo+(un?' ('+un+')':'')+'\n'+blocos.map(function(g){
    var ls=g.linhas.slice().sort(function(a,b){ return a.d-b.d; }).map(function(x){ return x.txt; });
    if(test) ls.unshift('0 '+test.N+' '+test.n);
    return '*'+g.nome+'\n'+ls.join('\n');
  }).join('\n');
}
function abrirProbit(qid){
  var txt='';
  try{
    var ests=((data[qid]||{}).estudos||[]).slice();
    if(typeof curSid!=='undefined'&&curSid) ests.sort(function(a,b){ return (b.id===curSid)-(a.id===curSid); });
    for(var i=0;i<ests.length && !txt;i++) txt=_probitTextoDoEstudo(qid,ests[i]);
    if(txt) localStorage.setItem('agracta-probit-handoff', JSON.stringify({ts:Date.now(), data:txt}));
    else localStorage.removeItem('agracta-probit-handoff');
  }catch(e){}
  _openPranchaFrame('probit.html', 'Probit e logit');
}
function closePrancha(){ var ov=document.getElementById('prOvl'); if(ov){ var f=document.getElementById('prFrame'); if(f) f.src='about:blank'; ov.style.display='none'; } }

/* O motor estatístico do estudo (fila, cache no IndexedDB, prazos de cada etapa, cartões
   da análise) mora em modulos/estatistica-estudo.js. Os dois ouvintes abaixo ficam aqui,
   na mesma ordem de antes entre os ouvintes do app. */
try{ document.addEventListener('visibilitychange',function(){ if(document.hidden) _bioestatLiberarMotor(); }); }catch(e){}

window.addEventListener('message',function(ev){
  if(ev.origin!==window.location.origin||!ev.data)return;
  var tipo=ev.data.type;
  if(tipo==='agracta:bioestat-ola'||tipo==='agracta:bioestat-status'){
    /* Só o iframe da vez fala pelo motor: um já desmontado não abre nem pulsa. */
    var fm=document.getElementById('bioEngineFrame');
    if(!fm||ev.source!==fm.contentWindow)return;
    if(tipo==='agracta:bioestat-ola') _bioestatMotorAberto(); else _bioestatSinal(ev.data);
    return;
  }
  if(tipo!=='agracta:bioestat-result')return;
  var item=_bioAutoPending[ev.data.requestId]; if(!item)return;
  var c=_bioAutoCache[item.key], rel=ev.data.resultado||{ok:false,erro:'Motor não devolveu um relatório'};
  if(c&&c.sig===item.sig&&!c.results[item.job.jobKey]){c.results[item.job.jobKey]=rel;c.done++;if(c.done>=c.total){c.status='ready';_bioestatPersistir(c);}} /* ignora job órfão de cálculo substituído */
  delete _bioAutoPending[ev.data.requestId];
  if(_bioAutoBusy===ev.data.requestId){ _bioAutoBusy=null; _bioAtual=null; }
  _bioMotorEst.reaberturas=0;
  /* Motor que não subiu devolve o mesmo erro para cada trabalho, um de cada
     vez. O motivo já está dito: os outros deste estudo saem com ele agora, e
     "Tentar de novo" começa com um motor novo. */
  if(rel.ok!==true&&ev.data.motor&&ev.data.motor.fase==='falhou') _bioestatFalharFila(rel.erro||'O motor estatístico não carregou.', item.key);
  _bioestatPump();
  _bioestatStatusNaTela();
  /* Atualiza também cada triagem forense na página de Conhecimento. */
  if(c) _bioestatRefreshOpen(c);
});

/* ===================== IMPORTAR PROTOCOLO DA PLANILHA (modelo.xls) → ESTUDO =====================
   A planilha é a FONTE do protocolo. Lê por RÓTULO (robusto a deslocamento de linhas) — colar (TSV)
   ou arquivo (.xls/.xlsx via XLSX). Cria um estudo novo na quadra escolhida; o resto vai manual. */
function _impNorm(s){ return String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').replace(/[:：]\s*$/,'').trim(); }
function _impAoaFromText(txt){ return (typeof _clipToAoa==='function')?_clipToAoa(txt):String(txt||'').replace(/\r/g,'').split('\n').map(function(l){ return l.split('\t'); }); }
function _impFindVal(aoa, labels){
  for(var r=0;r<aoa.length;r++){ var row=aoa[r]||[];
    for(var c=0;c<row.length;c++){ var cell=_impNorm(row[c]); if(!cell) continue;
      for(var li=0;li<labels.length;li++){ var lab=labels[li];
        if(cell===lab || cell.indexOf(lab)===0){
          for(var k=c+1;k<Math.min(row.length,c+6);k++){ var v=row[k]; if(v!=null && String(v).trim()!=='') return String(v).trim(); }
          return '';
        }
      }
    }
  }
  return '';
}
function _impDateISO(v){
  v=String(v==null?'':v).trim(); if(!v) return '';
  var m=v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if(m){ var d=m[1].padStart(2,'0'), mo=m[2].padStart(2,'0'), y=m[3]; if(y.length===2) y='20'+y; return y+'-'+mo+'-'+d; }
  if(/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0,10);
  if(/^\d+(\.\d+)?$/.test(v)){ var n=parseFloat(v); if(n>20000&&n<80000){ var dt=new Date(Date.UTC(1899,11,30)+n*864e5); return dt.toISOString().slice(0,10); } }
  return '';
}
function _impTratamentos(aoa){
  var hr=-1, cols={};
  for(var r=0;r<aoa.length;r++){ var row=(aoa[r]||[]).map(_impNorm);
    if(row.indexOf('tratamentos')>=0 && row.some(function(x){return x.indexOf('dose')===0;})){
      hr=r;
      row.forEach(function(t,c){
        if(t==='tratamentos') cols.produto=c;
        else if(t.indexOf('concentracao de g')===0) cols.concIa=c;
        else if(t.indexOf('ingrediente ativo')===0) cols.ia=c;
        else if(t.indexOf('concentracao')===0) cols.conc=c;
        else if(t.indexOf('dose')===0) cols.dose=c;
        else if(t.indexOf('intervalo')===0) cols.intervalo=c;
        else if(t.indexOf('volume de calda')===0) cols.volume=c;
        else if(t.indexOf('adjuvante')===0) cols.adj=c;
        else if(t.indexOf('aplica')>=0) cols.numApl=c;
        else if(t==='n'||t==='no'||t==='n°'||t==='nº'||t==='n o') cols.num=c;
        else if(/^(produto|nome comercial|produto comercial)/.test(t)) cols.nome=c;
      });
      break;
    }
  }
  if(hr<0) return {rows:[], header:false};
  var numCol=(cols.num!=null?cols.num:0), out=[];
  /* Planilha comum (uso 7): a coluna "Tratamentos" traz T1, T2… e o produto vem
     noutra, "Nome comercial"/"Produto". Antes só o modelo da casa era lido (nº
     puro na 1ª coluna) e o estudo nascia com 0 tratamentos. */
  var idNaColTrat=false;
  var doseUn=(cols.dose!=null)?((String((aoa[hr]||[])[cols.dose]||'').match(/\(([^)]+)\)/)||[])[1]||'').trim():'';
  if(cols.num==null && cols.produto!=null){
    for(var r1=hr+1;r1<aoa.length;r1++){ var v1=String((aoa[r1]||[])[cols.produto]||'').trim(); if(!v1) continue;
      /* "1, 2, 3" na coluna Tratamentos com o produto noutra coluna também é id. */
      if(/^t\s*\d+$/i.test(v1) || (cols.nome!=null && cols.nome!==cols.produto && /^\d+$/.test(v1))){ numCol=cols.produto; idNaColTrat=true; } break; }
  }
  for(var r2=hr+1;r2<aoa.length;r2++){ var row2=aoa[r2]||[];
    var ns=String(row2[numCol]==null?'':row2[numCol]).trim();
    var mNum=ns.match(/^t?\s*(\d+)$/i);
    if(!mNum){ if(out.length) break; else continue; }
    ns=mNum[1];
    function g(c){ var v=c!=null?String(row2[c]==null?'':row2[c]).trim():''; return /^[-–—]$/.test(v)?'':v; }
    var prod=idNaColTrat?g(cols.nome):(g(cols.produto)||g(cols.nome)), dose=g(cols.dose), vol=g(cols.volume);
    /* "Dose (L/ha)" no cabeçalho e só "0,5" na célula: a unidade vai junto. */
    if(doseUn && /^\d+(?:[.,]\d+)?$/.test(dose)) dose=dose+' '+doseUn;
    out.push({ id:'T'+ns, produto:prod, dose:dose, volume:vol,
      ia:g(cols.ia), conc:g(cols.conc), concIa:g(cols.concIa), adj:g(cols.adj),
      _numApl:g(cols.numApl), _intervalo:g(cols.intervalo) });
  }
  return {rows:out, header:true};
}
function _importParse(aoa){
  var f={
    codigo:_impFindVal(aoa,['numero de estudo','no de estudo','n de estudo','codigo do estudo']),
    objetivo:_impFindVal(aoa,['objetivo do estudo','objetivo']),
    cultura:_impFindVal(aoa,['cultura']),
    cultivar:_impFindVal(aoa,['cultivar']),
    plantio:_impFindVal(aoa,['data de planito','data de plantio']),
    dataInicio:_impFindVal(aoa,['data de inicio']),
    dataTermino:_impFindVal(aoa,['data de termino']),
    numRepeticoes:_impFindVal(aoa,['numero de repeticoes','n de repeticoes','no de repeticoes']),
    numTratamentos:_impFindVal(aoa,['numero de tratamentos','n de tratamentos','no de tratamentos']),
    delineamento:_impFindVal(aoa,['deliniamento estatistico','delineamento estatistico','delineamento']),
    volume:_impFindVal(aoa,['volume de calda']),
    parcela:_impFindVal(aoa,['tamanho da parcela']),
    alvo:_impFindVal(aoa,['alvo']),
    espacamento:_impFindVal(aoa,['espacamento de plantio','espacamento']),
    populacao:_impFindVal(aoa,['populacao']),
    adjuvante:_impFindVal(aoa,['adjuvante utilizado','adjuvante']),
    municipio:_impFindVal(aoa,['municipio']),
    uf:_impFindVal(aoa,['uf']),
    quadra:_impFindVal(aoa,['quadra']),
    tecnico:_impFindVal(aoa,['tecnico de campo']),
    diretor:_impFindVal(aoa,['diretor de estudo']),
    estacao:_impFindVal(aoa,['estacao experimental']),
    equipamento:_impFindVal(aoa,['equipamento']),
    pressao:_impFindVal(aoa,['pressao de trabalho']),
    ponta:_impFindVal(aoa,['ponta de pulverizacao']),
    proposta:_impFindVal(aoa,['proposta comercial']),
    ret:_impFindVal(aoa,['ret ou dispensa','ret']),
    emergencia:_impFindVal(aoa,['data de emergencia']),
    distancia:_impFindVal(aoa,['distancia entre o bico','distancia bico']),
    classeSolo:_impFindVal(aoa,['classe de solo']),
    endereco:_impFindVal(aoa,['endereco']),
    bicos:_impFindVal(aoa,['n de bicos','no de bicos','numero de bicos','bicos']),
    altitude:_impFindVal(aoa,['altitude']),
    latitude:_impFindVal(aoa,['latitude']),
    longitude:_impFindVal(aoa,['longitude'])
  };
  var tr=_impTratamentos(aoa);
  var trats=tr.rows.filter(function(t){ return t.produto || t.dose; });
  if(!trats.length && tr.rows.length) trats=tr.rows; /* template em branco: mantém os numerados */
  var warnings=[];
  if(!tr.header) warnings.push('Não achei a tabela "DESCRIÇÃO DOS TRATAMENTOS" (preciso de uma linha com "Tratamentos" e "Dose").');
  var nt=parseInt(f.numTratamentos)||0;
  if(nt && trats.length && nt!==trats.length) warnings.push('Planilha diz '+nt+' tratamentos, mas li '+trats.length+'.');
  if(!f.codigo) warnings.push('Não achei o "Número de Estudo".');
  return { fields:f, tratamentos:trats, warnings:warnings };
}
var _impParsed=null, _impQid='';
/* A porta deste painel ficava na Central de ensaios, que saiu na limpeza 2/3;
   desde então ele não abria por nenhum botão (uso 7). Voltou como "PLANILHA",
   ao lado do "+ ADICIONAR" da quadra, já com a quadra escolhida. */
function openImportProtocolo(qid){
  _impQid=(typeof qid==='string'&&data&&data[qid])?qid:'';
  if(typeof closeMainMenu==='function') closeMainMenu();
  _impParsed=null; _calcCss();
  var ov=document.getElementById('impOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='impOvl'; ov.className='calc-ovl'; ov.onclick=function(e){ if(e.target===ov) closeImport(); }; document.body.appendChild(ov); }
  ov.style.display='flex';
  ov.innerHTML='<div class="calc-box">'+
    '<div class="calc-top"><div class="calc-title">Importar protocolo (planilha)</div><button class="calc-x" onclick="closeImport()" aria-label="Fechar">×</button></div>'+
    '<div class="calc-sub">Cole as células copiadas do Excel <b>ou</b> escolha o arquivo. Leio o que der; o resto você ajusta. A planilha é a fonte do protocolo.</div>'+
    '<input type="file" id="impFile" accept=".xls,.xlsx,.csv" class="calc-inp" style="padding:7px" onchange="_impFromFile(this)">'+
    '<textarea id="impText" class="calc-inp" rows="5" placeholder="…ou cole aqui as células copiadas da planilha (Ctrl+V)" style="margin-top:8px;font:12px ui-monospace,Menlo,monospace" oninput="_impTextChanged()"></textarea>'+
    '<div class="calc-actions" style="margin-top:8px"><button class="calc-copy" onclick="_impAnalyze()">Analisar planilha</button></div>'+
    '<div id="impPreview"></div>'+
  '</div>';
}
function closeImport(){ var ov=document.getElementById('impOvl'); if(ov) ov.style.display='none'; }
function _impTextChanged(){ /* placeholder p/ futura pré-análise ao vivo */ }
function _impFromFile(input){
  var file=input&&input.files&&input.files[0]; if(!file) return;
  _libXLSX().then(function(){ _impLerArquivo(file); },function(err){ alert(err.message); });
}
function _impLerArquivo(file){
  var fr=new FileReader();
  fr.onload=function(e){
    try{
      /* CSV: o texto é decodificado aqui. Lido como bytes, um CSV em UTF-8 perdia
         os acentos ("NÃºmero de Estudo") e os campos com acento não eram achados
         (uso 7). Excel no Brasil salva CSV em Windows-1252: é o recuo. */
      var u8=new Uint8Array(e.target.result), wb;
      if(/\.csv$/i.test(file.name||'') && typeof TextDecoder==='function'){
        var txt; try{ txt=new TextDecoder('utf-8',{fatal:true}).decode(u8); }catch(_e){ txt=new TextDecoder('windows-1252').decode(u8); }
        txt=txt.replace(/^\uFEFF/,'');
        var _l1=(txt.split('\n')[0]||''), _sep=(_l1.split(';').length>_l1.split(',').length)?';':',';
        wb=XLSX.read(txt,{type:'string',FS:_sep});
      } else wb=XLSX.read(u8,{type:'array'});
      var ws=wb.Sheets[wb.SheetNames[0]];
      var aoa=XLSX.utils.sheet_to_json(ws,{header:1,blankrows:false,defval:''});
      _impRun(aoa);
    }catch(err){ alert('Não foi possível ler o arquivo: '+(err.message||err)); }
  };
  fr.readAsArrayBuffer(file);
}
function _impAnalyze(){
  var txt=(document.getElementById('impText')||{}).value||'';
  if(!txt.trim()){ alert('Cole as células da planilha ou escolha um arquivo.'); return; }
  _impRun(_impAoaFromText(txt));
}
var _impRawAoa=null;
function _impRun(aoa){
  _impRawAoa=aoa;
  _impParsed=_importParse(aoa);
  var box=document.getElementById('impPreview'); if(!box) return;
  var f=_impParsed.fields, tr=_impParsed.tratamentos;
  var qopts=_calcAllStudies?'' :''; /* placeholder */
  var quadrasHtml=Object.keys(data||{}).filter(function(q){return q!=='__config';}).map(function(q){ return '<option value="'+esc(q)+'">'+esc(quadraNome(q))+'</option>'; }).join('');
  var rowf=function(k,v){ return '<div class="calc-kv" style="grid-template-columns:130px 1fr"><span>'+k+'</span><b>'+esc(v||'—')+'</b></div>'; };
  var h='<div style="margin-top:10px;border-top:1px solid var(--border,#26322b);padding-top:10px">';
  if(_impParsed.warnings.length) h+='<div class="calc-warn" style="margin-bottom:8px">⚠ '+_impParsed.warnings.map(esc).join('<br>⚠ ')+'</div>';
  h+=rowf('Código', f.codigo)+rowf('Objetivo', f.objetivo)+rowf('Cultura', f.cultura+(f.cultivar?(' · '+f.cultivar):''))+
     rowf('Data início', f.dataInicio)+rowf('Repetições', f.numRepeticoes)+rowf('Delineamento', f.delineamento)+
     rowf('Volume calda', f.volume)+rowf('Tamanho parcela', f.parcela)+rowf('Alvo', f.alvo)+rowf('Município/UF', [f.municipio,f.uf].filter(Boolean).join('/'));
  h+='<div class="calc-sub" style="margin-top:8px"><b>'+tr.length+' '+_nP(tr.length,'tratamento','tratamentos')+':</b> '+esc(tr.slice(0,8).map(function(t){return t.id+(t.produto?(' '+t.produto):'')+(t.dose?(' '+t.dose):'');}).join(' | ')||'—')+'</div>';
  h+='<div class="calc-grid" style="margin-top:10px"><div class="calc-f full"><span class="calc-lab">Quadra de destino</span><select id="impQuadra" class="calc-sel"><option value="">— nova quadra (digito o nome) —</option>'+quadrasHtml+'</select></div>'+
     '<div class="calc-f full"><span class="calc-lab">Nome da nova quadra (se não escolheu acima)</span><input id="impNovaQuadra" class="calc-inp" placeholder="ex.: '+esc(f.quadra||'A1')+'" value="'+esc(f.quadra||'')+'"></div></div>';
  h+='<div class="calc-actions"><button class="calc-copy" onclick="_impCriar()">✓ Criar estudo</button><button class="calc-close" onclick="closeImport()">Cancelar</button></div>';
  h+='</div>';
  box.innerHTML=h;
  if(_impQid){ var _sq=document.getElementById('impQuadra'); if(_sq) _sq.value=_impQid; }
}
function _impCriar(){
  if(!_impParsed){ alert('Analise a planilha primeiro.'); return; }
  var f=_impParsed.fields, tr=_impParsed.tratamentos;
  /* Sem tratamento lido, o estudo nascia vazio e o aviso só vinha depois (uso 7). */
  if(!tr.length){ alert('Não li nenhum tratamento da planilha, então o estudo não foi criado. Confira se há uma linha de cabeçalho com "Tratamentos" e "Dose" e, abaixo dela, uma linha por tratamento (T1, T2… ou 1, 2…).'); return; }
  var qsel=(document.getElementById('impQuadra')||{}).value||'';
  var novo=((document.getElementById('impNovaQuadra')||{}).value||'').trim();
  var qid;
  if(qsel){ qid=qsel; }
  else {
    if(!novo){ alert('Escolha uma quadra ou digite o nome de uma nova.'); return; }
    try{ ensureLocais(); }catch(e){}
    qid=(typeof uid==='function')?uid():('q'+Date.now());
    data[qid]={ cultura:f.cultura||'', cultivar:f.cultivar||'', plantio:_impDateISO(f.plantio)||'', area:null, culturas:(f.cultura?[{cultura:f.cultura,cultivar:f.cultivar||'',plantio:_impDateISO(f.plantio)||''}]:[]), estudos:[], _ts:_agoraTS() };
    QNOME[qid]=novo; try{ _touchQNome&&_touchQNome(qid); }catch(e){}
    QLOCAL[qid]=(typeof HOME_LOCAL!=='undefined'?HOME_LOCAL:Object.keys(LOCAIS||{})[0])||'iracemapolis'; try{ _touchQLocal&&_touchQLocal(qid); }catch(e){}
    try{ saveQNome(); saveQLocal(); }catch(e){}
  }
  if(!data[qid]) data[qid]={cultura:f.cultura||'',cultivar:f.cultivar||'',plantio:'',area:null,estudos:[]};
  if(!Array.isArray(data[qid].estudos)) data[qid].estudos=[];
  /* monta o estudo */
  var s=(typeof newStudy==='function')?newStudy():{id:(uid?uid():'s'+Date.now()),tratamentos:[],avaliacoes:[],aplicacoes:[],numRepeticoes:4};
  s.codigo=f.codigo||s.codigo||'';
  s.descricao=f.objetivo||'';
  s.dataInicio=_impDateISO(f.dataInicio)||'';
  /* O protocolo descreve o estudo, não apenas a quadra. Guardar este retrato
     evita que uma troca posterior de cultura na área reescreva o histórico. */
  s.cultura=f.cultura||s.cultura||'';
  s.variedade=f.cultivar||s.variedade||'';
  s.plantio=_impDateISO(f.plantio)||s.plantio||'';
  var nr=parseInt(f.numRepeticoes); if(nr>0) s.numRepeticoes=nr;
  s.delineamento=f.delineamento||'DBC';
  if(f.alvo){
    /* "Percevejo-marrom (Euschistus heros)": o nome científico tem campo próprio
       (sai em itálico nas figuras). */
    var _mA=String(f.alvo).match(/^(.+?)\s*\(\s*([A-Z][a-z]+(?:\s+[a-z][a-z.-]+){1,2})\s*\)\s*$/);
    if(_mA){ s.alvo=_mA[1].trim(); if(!s.alvoSci) s.alvoSci=_mA[2]; } else s.alvo=f.alvo;
  }
  s.tratamentos=tr.map(function(t,i){ return { id:'T'+(i+1), produto:t.produto||'', dose:t.dose||'', volume:t.volume||f.volume||'',
    ingredienteAtivo:t.ia||'', concentracao:t.conc||'', concentracaoAtivo:t.concIa||'', adjuvante:t.adj||'',
    obs:'', testemunha:/test/i.test(t.produto||'') }; });
  var na=tr.map(function(t){return parseInt(t._numApl);}).filter(function(x){return x>0;}); if(na.length) s.numAplicacoes=Math.max.apply(null,na);
  var iv=tr.map(function(t){return parseInt(t._intervalo);}).filter(function(x){return x>0;}); if(iv.length) s.intervaloDias=iv[0];
  /* GRADE DE AVALIAÇÕES (a/b/c/d) + PROGRAMAÇÃO + CLIMA: reaproveita o conteúdo colado/arquivo
     com o parser canônico, pra o estudo novo já nascer com a planilha inteira (não só cabeçalho+tratamentos). */
  try{
    if(_impRawAoa){
      var rich=parseStudyProtocolRows(_impRawAoa, (f.codigo?('protocolo '+f.codigo):'planilha modelo'));
      if(rich){
        if(rich.avaliacoes&&rich.avaliacoes.length) s.avaliacoes=_mergeProtocolAvaliacoes(s.avaliacoes||[],rich.avaliacoes);
        if(rich.clima&&rich.clima.length) s.aplicacoes=_mergeProtocolClima(s.aplicacoes||[],rich.clima);
        if(rich.numAplicacoes && !(s.numAplicacoes>0)) s.numAplicacoes=rich.numAplicacoes;
        if(rich.intervaloDias!=null && !(s.intervaloDias>0)) s.intervaloDias=rich.intervaloDias;
      }
    }
  }catch(e){ console.warn('Enriquecimento do protocolo (grade/clima) falhou:', e); }
  /* PROTOCOLO COMPLETO (round-trip: a planilha é o início e o fim) — nomes que o downloadStudyWorkbook lê */
  var _pi=function(v){ return _impDateISO(v)||v||''; };
  s.protocolo={ proposta:f.proposta||'', ret:f.ret||'', cultivar:f.cultivar||'', equipamento:f.equipamento||'',
    diretor:f.diretor||'', plantio:_pi(f.plantio), pressao:f.pressao||'', municipio:f.municipio||'', tecnico:f.tecnico||'',
    emergencia:_pi(f.emergencia), volumeCalda:f.volume||'', uf:f.uf||'', cultura:f.cultura||'', espacamento:f.espacamento||'',
    ponta:f.ponta||'', latitude:f.latitude||'', alvo:f.alvo||'', tamanhoParcela:f.parcela||'', bicos:f.bicos||'',
    longitude:f.longitude||'', populacao:f.populacao||'', distanciaBico:f.distancia||'', altitude:f.altitude||'',
    termino:_pi(f.dataTermino), quadra:f.quadra||'', delineamento:f.delineamento||'', estacao:f.estacao||'',
    adjuvante:f.adjuvante||'', endereco:f.endereco||'', classeSolo:f.classeSolo||'' };
  try{ s.protocoloOrigem={ arquivo:'modelo-protocolo', importadoEm:new Date().toISOString(), campos:JSON.parse(JSON.stringify(f)) }; }catch(e){}
  try{ if(typeof logStudyAuditInObject==='function') logStudyAuditInObject(s, 'Protocolo importado da planilha', (s.codigo||'(sem código)')+' · '+s.tratamentos.length+' '+_nP(s.tratamentos.length,'tratamento','tratamentos')+'', {origem:'planilha-modelo'}); }catch(e){}
  s._ts=_agoraTS();
  data[qid].estudos.push(s);
  /* cultura na quadra, se vazia */
  if(f.cultura && !data[qid].cultura){ data[qid].cultura=f.cultura; if(f.cultivar) data[qid].cultivar=f.cultivar; }
  save();
  try{ render&&render(); renderLeg&&renderLeg(); updateAgendaBadge&&updateAgendaBadge(); }catch(e){}
  closeImport();
  if(typeof openStudyDetail==='function') openStudyDetail(qid, s.id);
  setTimeout(function(){ var _m='Estudo "'+(s.codigo||s.id)+'" criado com '+s.tratamentos.length+' '+_nP(s.tratamentos.length,'tratamento','tratamentos')+'. Ajuste o que faltar (geometria da quadra, datas de avaliação) por aqui.'; if(typeof _avisoApp==='function') _avisoApp('Protocolo importado',_m); else alert(_m); }, 120);
}

var _origemEstudos=null;
function openStudyDetail(qid,sid,origem){
  if(origem) _origemEstudos={qid:qid,sid:sid,tela:origem};
  else if(_origemEstudos && (_origemEstudos.qid!==qid || _origemEstudos.sid!==sid)) _origemEstudos=null;
  curV=qid;curSid=sid;
  var q=data[qid]||{};
  var study=(q.estudos||[]).find(function(s){return s.id===sid});
  if(!study)return;
  study=normalizeStudy(study);

  var studyCrop=studyCultura(study,q), studyVar=studyVariedade(study,q);
  var ne=(typeof nextAcaoV2==="function"?nextAcaoV2:nextEventV2)(study);

  /* Estudo finalizado é somente-leitura: o que escreve some da tela, e o que
     sobrou de escrita ainda passa por _bloqueadoPorFinalizacao antes de gravar. */
  var _fin=estudoFinalizado(study), _finEm='', _finQuem='', _finN=0, _finFuso='';
  if(_fin){
    try{ _finEm=_agFormatDateTime(study.finalizacao.em); }catch(e){ _finEm=study.finalizacao.em||''; }
    _finQuem=_identidadeBPL(study.finalizacao.nome,study.finalizacao.por).nome;
    _finN=study.finalizacao.nResultados||((study.estatisticaFinal||{}).itens||[]).length;
    _finFuso=study.finalizacao.fuso||'';
  }

  var h="";
  if(_fin){
    h+='<div class="study-finalized-banner"><span aria-hidden="true">'+ic('lock',16)+'</span><div><b>Estudo finalizado</b><small>'+esc(_finEm)+(_finQuem?(' · '+esc(_finQuem)):'')+
       '</small><span>Somente leitura — a estatística está congelada. Para editar, use <b>Reabrir estudo</b> lá embaixo.</span></div></div>';
  }
  h+='<div class="sd-header">';
  /* quadraNome, não o qid: o id interno carrega o sufixo anti-colisão (~a3f2) que
     novoQuadraId() cria, e ele aparecia cru no topo da tela do estudo. */
  h+='<button class="sd-back" onclick="backToQuadra()">‹ '+(_origemEstudos?'Estudos':esc(quadraNome(qid)))+'</button>';
  h+='<div class="sd-codigo">'+esc(study.codigo||"(sem código)")+'</div>';
  h+='<div class="sd-actions">';
  h+='<button class="btn-sm" data-ag-conhecimento-qid="'+esc(qid)+'" data-ag-conhecimento-sid="'+esc(sid)+'" title="Análise de resultados (dossiê do estudo)" aria-label="Análise de resultados">Resultados</button>';
  h+='<button class="btn-sm" onclick="showStudyWorkbookFormats(\''+qid+'\',\''+sid+'\')" title="Escolher entre o modelo Agracta e o protocolo Sinergista">'+ic('sheet',15)+' Planilha</button>';
  h+='<button class="btn-sm" onclick="studyExport(\''+qid+'\',\''+sid+'\')" title="Copiar dados do ensaio + NDVI do período">'+ic('copy',15)+' Copiar</button>';
  /* Grânulos não têm calda: a quantidade por pote já está na ficha. */
  if(isQuadraLab(qid) && studyMetodo(study,qid)==='granulado'){}
  else h+=isQuadraLab(qid)
    ? '<button class="btn-sm" onclick="openCalcLab(\''+qid+'\',\''+sid+'\')" title="Calculadora de laboratório: a receita de cada tratamento deste estudo, mais o ajuste de i.a.">Calc lab</button>'
    : '<button class="btn-sm" onclick="openCalcAplicacao(\''+qid+'\',\''+sid+'\')" title="Calculadora de aplicação (calda/dose) com os tratamentos deste estudo">Calculadora</button>';
  h+='<button class="btn-sm" onclick="navStartQuadra(\''+qid+'\')" title="Navegar (GPS) até a quadra deste estudo">'+ic('pin',15)+' Ir até</button>';
  /* Finalizado: some tudo que escreve. Ler, copiar e baixar continuam valendo. */
  if(!_fin){
    h+='<button class="btn-sm'+(study.randomizado?' active':'')+'" onclick="toggleStudyRandomizado(\''+qid+'\',\''+sid+'\')" title="Configurar a randomização do estudo">'+(study.randomizado?'Randomizado':'Randomizar')+'</button>';
    if(study.randomizado) h+='<button class="btn-sm" onclick="openRandomizacaoModal(\''+qid+'\',\''+sid+'\')" title="Colar ou editar a ordem de parcelas randomizadas">Ordem</button>';
    h+='<button class="btn-sm" onclick="openStudyEditV2(\''+qid+'\',\''+sid+'\')">Editar</button>';
  }
  h+='</div>';
  h+='</div>';

  if(typeof contextoDeCampo==='function') h+=contextoDeCampo(qid,study,true);
  if(!_fin)h+='<button class="btn-sm" onclick="openProtocoloAvaliacoes('+esc(JSON.stringify(qid))+','+esc(JSON.stringify(sid))+')">Protocolo: avaliações e controles</button>';
  /* Meta info */
  h+='<div class="sd-meta">';
  /* Laboratório não tem planta plantada: mostra o ensaio no lugar da cultura. */
  h+= isQuadraLab(qid)
    ? '<div class="sd-meta-item"><span class="sd-meta-lbl">Ensaio</span><span>'+esc(study.tipoEstudo||"—")+'</span></div>'
    : '<div class="sd-meta-item"><span class="sd-meta-lbl">Cultura do estudo</span><span>'+esc(studyCrop||"—")+(studyVar?" · "+esc(studyVar):"")+'</span></div>';
  /* A data REAL da 1ª aplicação manda; a planejada só aparece enquanto não há
     registro (e dita como prevista). Antes o cabeçalho mostrava a planejada
     mesmo com a APL 1 registrada em outro dia. */
  var _apl1=(study.aplicacoes||[]).map(function(a){return String(a&&a.data||'');}).filter(function(d){return /^\d{4}-\d{2}-\d{2}$/.test(d);}).sort()[0]||'';
  if(_apl1||study.dataInicio){
    var _rotApl1='1ª aplicação'; try{ if(isQuadraLab(qid)) _rotApl1='Tratamento'; }catch(e){}
    h+='<div class="sd-meta-item"><span class="sd-meta-lbl">'+_rotApl1+'</span><span>'+esc(isoToBR(_apl1||study.dataInicio))+(_apl1?'':' <small>(prevista)</small>')+'</span></div>';
  }
  h+='<div class="sd-meta-item"><span class="sd-meta-lbl">Delineamento</span><span>'+study.tratamentos.length+' trat. × '+study.numRepeticoes+' rep. = '+(study.tratamentos.length*study.numRepeticoes)+' '+_ueNome(study,qid,true)+(study.randomizado?' · randomizado':'')+'</span></div>';
  if(study.numAplicacoes>1){
    h+='<div class="sd-meta-item"><span class="sd-meta-lbl">Aplicações</span><span>'+study.numAplicacoes+' (intervalo '+study.intervaloDias+'d)</span></div>';
  }
  var _pc=[], _br=function(n){ return String(n).replace('.',','); }; /* preparo: só mostra o que foi preenchido */
  if(isQuadraLab(qid)){
    var _fr={gL:'rótulo g/L',gkg:'rótulo g/kg',mae:'solução-mãe ppm',puro:'reagente puro'}[study.labFonteTipo||'gL'];
    /* Placa: o volume é do meio de cultura que recebe o produto, não de um pote. */
    if(study.labVolumeMl>0) _pc.push((study.tipoEstudo==='Fungo in vitro'?'meio ':'pote ')+_br(study.labVolumeMl)+' mL');
    _pc.push(_fr+((study.labFonteTipo!=='puro'&&study.labFonteValor)?' '+study.labFonteValor:''));
    if(study.labPureza) _pc.push('pureza '+study.labPureza+'%');
    if(study.labDensidade) _pc.push('d '+study.labDensidade+' g/mL');
    if(studyMetodo(study,qid)!=='granulado') h+='<div class="sd-meta-item"><span class="sd-meta-lbl">Preparo no laboratório</span><span>'+esc(_pc.join(' · '))+'</span></div>';
    var _arT=arenaResumoTexto(study); if(_arT) h+='<div class="sd-meta-item"><span class="sd-meta-lbl">Unidade experimental</span><span>'+esc(_arT)+'</span></div>';
  }else{
    if(study.volumeMorto>0) _pc.push('vol. morto '+_br(study.volumeMorto)+' mL');
    if(study.numFrascos>1) _pc.push(study.numFrascos+' frascos/preparo');
    if(study.capacidadeFrasco>0) _pc.push('frasco '+_br(study.capacidadeFrasco)+' L'+(study.capacidadeFrasco>_capFrascoLimiteL(study,qid)?' ⚠ confira a unidade':''));
    if(_pc.length) h+='<div class="sd-meta-item"><span class="sd-meta-lbl">Preparo de calda</span><span>'+esc(_pc.join(' · '))+'</span></div>';
  }
  h+='</div>';
  h+=_studyWorkflowHtml(qid,sid,study);

  /* Descrição */
  h+='<div id="study-stage-protocolo" class="study-stage-anchor" aria-hidden="true"></div>';
  if(study.descricao){
    h+='<div class="sd-section"><div class="sd-section-title">Descrição</div><div class="sd-descricao">'+esc(study.descricao)+'</div></div>';
  }
  if(study.protocoloOrigem){
    var pm=study.protocolo||{};
    h+='<div class="sd-section"><div class="sd-section-title">Protocolo de origem</div><div class="study-protocol-origin"><b>'+esc(study.protocoloOrigem.nome||'Planilha importada')+'</b>'+
      (pm.cultura?' · Cultura: '+esc(pm.cultura):'')+(pm.cultivar?' · '+esc(pm.cultivar):'')+(pm.alvo?' · Alvo: '+esc(pm.alvo):'')+
      '<br>Os campos reconhecidos foram incorporados ao estudo; a planilha completa pode ser baixada novamente pelo botão <b>Planilha</b>.</div></div>';
  }

  /* Próximo evento — estudo finalizado não tem próximo: ele acabou. */
  if(ne && !_fin && !_studyWorkflowHtml.mostrouEvento){
    var cls=ne.diff<=0?"urgent":(ne.diff<=3?"soon":"normal");
    var lbl=ne.diff===0?"hoje":(ne.diff<0?"atrasada "+Math.abs(ne.diff)+"d":"em "+ne.diff+"d");
    var tipo=ne.ev.type==='apl'?("Aplicação "+ne.ev.idx+"/"+ne.ev.total):("Avaliação"+(ne.ev.tipo?" — "+ne.ev.tipo:""));
    h+='<div class="sd-next '+cls+'">';
    h+='<div class="sd-next-lbl">Próxima atividade</div>';
    h+='<div class="sd-next-evt">'+esc(tipo)+'</div>';
    h+='<div class="sd-next-date">'+fD(ne.ev.date)+' · <strong>'+lbl+'</strong></div>';
    h+='</div>';
  }

  /* Tratamentos */
  h+='<div class="sd-section"><div class="sd-section-title">Tratamentos e protocolo</div>';
  if(study.tratamentos.length===0){
    h+='<div class="sd-empty">Nenhum tratamento cadastrado. Toque em <b>Editar</b> para adicionar.</div>';
  }else{
    /* Bioensaio em concentração (ppm) não tem calda por hectare: a coluna
       "V. Calda" saía inteira com "—". Sem volume nem veículo em nenhum
       tratamento, a coluna não aparece. */
    var _semVol=!study.tratamentos.some(function(t){ return String(t.volume||'').trim()||String(t.veiculo||'').trim(); });
    h+='<div class="trat-table'+(_semVol?' trat-sem-vol':'')+'">';
    h+='<div class="trat-head"><span>#</span><span>Produto</span><span>Dose</span>'+(_semVol?'':'<span>V. Calda</span>')+'</div>';
    study.tratamentos.forEach(function(t){
      h+='<div class="trat-row">';
      h+='<span class="trat-id">'+esc(t.id)+'</span>';
      h+='<span>'+esc(t.produto||(t.testemunha||t.id===study.testemunha?"Testemunha":"—"))+'</span>';
      h+='<span>'+esc(doseTextoDe(study,t.dose)||"—")+'</span>';
      if(!_semVol) h+='<span>'+esc(_volumeCaldaTexto(t.volume)||"—")+(t.veiculo?' <span style="opacity:.65">em '+esc(t.veiculo)+'</span>':'')+'</span>';
      if(t.obs)h+='<span class="trat-obs">'+esc(t.obs)+'</span>';
      h+='</div>';
    });
    h+='</div>';
  }
  h+='</div>';

  /* Planejamento fica explícito e acionável; antes randomização/croqui estavam
     espalhados entre o cabeçalho e a tela de avaliação. */
  if(studyEhBancada(qid)){
    /* Laboratório: pote na bancada, não parcela no mapa. Nada de croqui nem de
       botão de mapa — a pergunta aqui é onde cada pote está AGORA, e ela
       muda a cada rodízio. */
    var _bq=_avCroquiEscJs(qid), _bs=_avCroquiEscJs(sid), _bb=bancadaPotes(study,null);
    h+='<div id="study-stage-planejamento" class="study-stage-anchor" aria-hidden="true"></div>'+
       '<div class="sd-section study-plan-card"><div class="sd-section-title">Planejamento</div><div class="study-plan-grid">'+
       '<div><span>Delineamento</span><b>'+esc(rotuloDelineamento(study.delineamento||study.desenho))+'</b></div><div><span>'+(_ueNome(study,qid,true)==='placas'?'Placas':'Potes')+'</span><b>'+esc(String(_bb.potes.length))+'</b></div><div><span>Na bancada</span><b>'+esc(_bancadaRotuloRotacao(_bb))+'</b></div></div><div class="study-plan-actions">'+
       '<button type="button" onclick="openBancada(\''+_bq+'\',\''+_bs+'\')">Ver bancada</button>'+
       (!_fin?'<button type="button" class="secondary" onclick="bancadaNovaRotacao(\''+_bq+'\',\''+_bs+'\')">Nova rotação</button>':'')+
       (!_fin?'<button type="button" class="secondary" onclick="openStudyEditV2(\''+_bq+'\',\''+_bs+'\')">Editar planejamento</button>':'')+'</div></div>';
  }else{
    h+='<div id="study-stage-planejamento" class="study-stage-anchor" aria-hidden="true"></div>'+
       '<div class="sd-section study-plan-card"><div class="sd-section-title">Planejamento</div><div class="study-plan-grid">'+
       '<div><span>Delineamento</span><b>'+esc(rotuloDelineamento(study.delineamento||study.desenho))+'</b></div><div><span>Parcelas</span><b>'+esc(String(study.tratamentos.length*study.numRepeticoes))+'</b></div><div><span>Ordem de campo</span><b>'+(_studyRandomOk(study)?'Randomizada':(study.randomizado?'A conferir':'Sequencial'))+'</b></div></div><div class="study-plan-actions">'+
       '<button type="button" onclick="openStudyParcelas(\''+_avCroquiEscJs(qid)+'\',\''+_avCroquiEscJs(sid)+'\')">Ver croqui das parcelas</button>'+
       /* O croqui de papel diz a ORDEM; o croqui no mapa diz o LUGAR. Os dois
          botoes ficam lado a lado porque a pergunta e a mesma, em dois passos. */
       (!_fin?'<button type="button" class="secondary" onclick="posicionarCroquiDoEstudo(\''+_avCroquiEscJs(qid)+'\',\''+_avCroquiEscJs(sid)+'\')">'+((study.croqui&&study.croqui.lat!=null)?'Ajustar no mapa':'Posicionar no mapa')+'</button>':'')+
       (!_fin?'<button type="button" class="secondary" onclick="openStudyEditV2(\''+_avCroquiEscJs(qid)+'\',\''+_avCroquiEscJs(sid)+'\')">Editar planejamento</button>':'')+'</div></div>';
  }
  /* O que o DESENHO do ensaio tem a dizer sobre si mesmo. Fica junto do
     planejamento porque é ali que se conserta — depois da primeira aplicação,
     mudar o delineamento não é mais correção, é outro ensaio. */
  try{ h+=protocoloVerificaHtml(study, qid); }catch(e){}

  /* Aplicações realizadas */
  h+='<div id="study-stage-execucao" class="study-stage-anchor" aria-hidden="true"></div>';
  h+='<div class="sd-section"><div class="sd-section-title">Aplicações'+(_fin?'':' <button class="sd-add" onclick="quickAddAplicacao()">+ Registrar</button>')+'</div>';
  /* O estoque tem o que dizer sobre o que ainda vai ser feito, e o lugar disso é
     aqui — junto das aplicações que faltam, não numa tela de estoque que ninguém
     abre antes de sair para o campo. */
  try{
    var _avEst=estudoAvisosEstoque(study, qid);
    if(_avEst.length) h+='<div class="lote-bloco"><div class="jan-t">Estoque para o que falta</div>'+
      '<div class="jan-cob">⚠ '+_avEst.map(function(a){ return esc(a.texto); }).join('<br>⚠ ')+'</div></div>';
  }catch(e){}
  if(study.aplicacoes.length===0){
    h+='<div class="sd-empty">Nenhuma aplicação registrada ainda.</div>';
  }else{
    h+='<div class="eventos-list">';
    study.aplicacoes.sort(function(a,b){return (a.data||"").localeCompare(b.data||"")});
    study.aplicacoes.forEach(function(a,i){
      h+='<div class="evento-item">';
      h+='<div class="evento-head"><span class="evento-tipo apl">APL '+(i+1)+'</span><span class="evento-data">'+esc(isoToBR(a.data))+'</span>';
      if(!_fin) h+='<button class="evento-del" onclick="corrigirAplicacao(\''+a.id+'\')" title="Corrigir aplicação (pede motivo)" aria-label="Corrigir aplicação APL '+(i+1)+'" style="margin-left:auto">✎</button>';
      h+='<button class="evento-del" onclick="removeAplicacao(\''+a.id+'\')" title="Excluir aplicação" aria-label="Excluir aplicação APL '+(i+1)+'"'+(_fin?'':' style="margin-left:4px"')+'>×</button></div>';
      if(a.bbch){
        h+='<div class="evento-bbch">'+esc(bbchRotulo(studyCrop,a.bbch))+'</div>';
      }
      try{ var _cTx=_aplCondTexto(a.condicoes); if(_cTx) h+='<div class="evento-obs">'+(a.hora?('Início '+esc(a.hora)+' · '):'')+esc(_cTx)+'</div>'; }catch(e){}
      if(a.obs)h+='<div class="evento-obs">'+esc(a.obs)+'</div>';
      h+=carimboHtml(a.carimbo,a.data,a.hora);
      /* O que saiu do lote e o que caiu do céu depois: as duas coisas que uma
         aplicação registrada não sabia dizer sobre si mesma. */
      try{ h+=consumoBlocoHtml(a); }catch(e){}
      try{ if((a.consumoAvisos||[]).length && !_fin)
             h+='<div class="jan-linha"><button class="jan-btn mini" style="margin-left:0" onclick="consumoConferir(\''+
                _avCroquiEscJs(qid)+'\',\''+_avCroquiEscJs(sid)+'\',\''+_avCroquiEscJs(a.id)+'\')">conferir baixa em lote</button></div>';
      }catch(e){}
      try{ h+=posBlocoHtml(qid, sid, a); }catch(e){}
      h+='</div>';
    });
    h+='</div>';
  }
  h+='</div>';

  /* Observações de campo caídas dentro do período deste ensaio. Ficam ENTRE as
     aplicações e as avaliações de propósito: é lendo uma avaliação estranha que a
     pessoa precisa lembrar que alguém viu uma mancha na semana anterior. */
  try{
    var _nts=notasDoEstudo(qid, study);
    if(_nts.length){
      var _abertas=_nts.filter(function(n){ return !n.resolvido; }).length;
      h+='<div class="sd-section"><div class="sd-section-title">Observações de campo no período'+
         (_abertas?(' <span style="font-weight:400;opacity:.8">· '+_abertas+' em aberto</span>'):'')+'</div>';
      h+='<div class="eventos-list">';
      _nts.forEach(function(n){
        h+='<div class="evento-item"><div class="evento-head">'+
           '<span class="evento-tipo '+(n.resolvido?'apl':'eval')+'">'+(n.resolvido?'✓':'!')+'</span>'+
           '<span class="evento-data">'+esc(isoToBR(n.criadoEm)||n.criadoEm||'')+'</span>'+
           '<span style="margin-left:6px;font-weight:700">'+esc(n.titulo||'')+'</span></div>';
        var _meta=[n.categoria,n.severidade].filter(Boolean).join(' · ');
        if(_meta) h+='<div class="evento-subtipo">'+esc(_meta)+'</div>';
        if(n.descricao) h+='<div class="evento-obs">'+esc(n.descricao)+'</div>';
        h+='</div>';
      });
      h+='</div></div>';
    }
  }catch(e){}

  /* Avaliações */
  h+='<div id="study-stage-avaliacoes" class="study-stage-anchor" aria-hidden="true"></div>';
  h+='<div class="sd-section"><div class="sd-section-title">Avaliações'+(_fin?'':' <button class="sd-add" onclick="quickAddAvaliacao()">+ Nova</button>')+'</div>';
  if(study.avaliacoes.length===0){
    h+='<div class="sd-empty">Nenhuma avaliação programada ou registrada.</div>';
  }else{
    h+='<div class="eventos-list">';
    var sortAvs=study.avaliacoes.slice().sort(function(a,b){return (a.data||"").localeCompare(b.data||"")});
    sortAvs.forEach(function(a,i){
      var _foldKey=qid+'|'+sid+'|'+a.id;
      h+='<details class="evento-item" data-av-details="'+esc(_foldKey)+'"'+(_avDetailsOpen[_foldKey]?' open':'')+'><summary>';
      /* Data sozinha não identifica leitura de bancada: 24 e 48 HAT caem no
         mesmo dia. Sai o momento quando declarado, senão a hora da leitura. */
      var _mrot=''; try{ if(a.momento){ var _mm2=avMomento(a,null); if(_mm2&&_mm2.explicito) _mrot=' · '+_mm2.rotulo; } }catch(e){}
      if(!_mrot && a.hora) _mrot=' · '+esc(String(a.hora).slice(0,5));
      var _pvRot=''; try{ if(_avDiaAplicacaoSemHora(study,a)) _pvRot='<span class="av-previa-tag av-previa-q" title="Lida no dia da 1ª aplicação, sem hora. Se foi antes de pulverizar, abra e marque o tipo Prévia." style="margin-left:6px;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;border:1px dashed currentColor;color:var(--ag-warn,#b07d18)">prévia?</span>'; else if(_avEhPrevia(study,a)) _pvRot='<span class="av-previa-tag" title="Leitura antes da 1ª aplicação: base da comparação, sem % de controle nem letras" style="margin-left:6px;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;border:1px solid currentColor;opacity:.8">Prévia</span>'; }catch(e){}
      /* feriado/domingo só importa no que ainda vai ser feito */
      var _ferAv=''; try{ if(!AvaliacaoCore.avaliacao(study,a).complete && window.AgendaCore && AgendaCore.diaSemExpediente){ var _fx=AgendaCore.diaSemExpediente(String(a.data||'').slice(0,10)); if(_fx) _ferAv=' <span class="ag-feriado" style="font-size:11px">· '+esc(_fx)+'</span>'; } }catch(e){}
      h+='<div class="evento-head"><span class="evento-tipo eval">AV '+(i+1)+'</span><span class="evento-data">'+esc(isoToBR(a.data))+_mrot+_ferAv+'</span>'+_pvRot+((a.carimbo&&a.carimbo.rubrica)?'<span title="Avaliação assinada" style="margin-left:6px;font-size:12px">'+ic('pencil',12)+'</span>':'');
      h+='<button class="evento-del" style="color:var(--marca-tinta,#9ac49a)" onclick="openStudyEditAvaliacao(\''+a.id+'\')" title="Editar avaliação" aria-label="Editar avaliação AV '+(i+1)+'">✎</button>';
      h+='<button class="evento-del" onclick="removeAvaliacaoV2(\''+a.id+'\')" title="Excluir avaliação" aria-label="Excluir avaliação AV '+(i+1)+'">×</button></div>';
      /* Fechar a janela da assinatura deixava a avaliação "Concluída" sem que a
         lista dissesse que falta assinar. Agora diz, e assina dali mesmo. */
      var _semAss=!(a.carimbo&&a.carimbo.rubrica) && !estudoFinalizado(study);
      var _prog=AvaliacaoCore.avaliacao(study,a);h+='<small>'+(_prog.complete?('Concluída'+(_semAss?' · <span class="av-sem-ass" role="button" tabindex="0" onclick="event.preventDefault();event.stopPropagation();assinarAvaliacao(\''+curV+'\',\''+study.id+'\',\''+a.id+'\')" title="Esta avaliação não foi assinada">sem assinatura — assinar</span>':'')):(_prog.started?'Parcial · '+_prog.pending+' campos pendentes':'Pendente'))+'</small></summary>';
      /* Quais são os pendentes e por quê. Só na parcial: na avaliação vazia a
         lista seria a grade inteira. Até 40 linhas; o resto vira contagem. */
      if(_prog.started&&!_prog.complete&&typeof AvaliacaoCore.pendentes==='function'){
        var _pend=AvaliacaoCore.pendentes(study,a), _reps=Math.max(1,parseInt(study.numRepeticoes,10)||1);
        h+='<div class="av-pendentes"><div class="av-pendentes-t">Faltam '+_pend.length+':</div><ul>'+
          _pend.slice(0,40).map(function(x){
            var _rep=(typeof _repDisplay==='function')?_repDisplay(x.rep):String(x.rep);
            return '<li><b>'+esc(x.tratId)+'</b>'+(_reps>1?' · rep. '+esc(_rep):'')+' · '+esc(x.variavel)+' — '+esc(x.motivo)+'</li>';
          }).join('')+(_pend.length>40?'<li>… e mais '+(_pend.length-40)+'</li>':'')+'</ul></div>';
      }
      if(a.tipo)h+='<div class="evento-subtipo">'+esc(a.tipo)+'</div>';
      if(a.bbch){
        h+='<div class="evento-bbch">'+esc(bbchRotulo(studyCrop,a.bbch))+'</div>';
      }
      if(a.obs)h+='<div class="evento-obs">'+esc(a.obs)+'</div>';
      /* §9 — o que aconteceu entre a aplicação e esta leitura. */
      try{ h+=janelaBlocoHtml(qid, sid, a); }catch(e){}
      h+=avGridHtml(a);
      var _res=avResultHtml(study,a);if(_res)h+='<details><summary>Comparação com a referência</summary>'+_res+'</details>';
      h+=carimboHtml(a.carimbo,a.data,a.hora);
      h+='</details>';
    });
    h+='</div>';
  }
  h+='</div>';
  h+='<div id="study-stage-analise" class="study-stage-anchor" aria-hidden="true"></div>';
  /* Bancada: o resultado do bioensaio (Potter ou placa) vem primeiro — é ele que
     responde o ensaio; a AACPD e a comparação de médias vêm depois. */
  if(isQuadraLab(qid)){ try{ h+=bioensaioPainelHtml(qid,sid,study); }catch(e){ console.error('[bioensaio painel]',e); } }
  h+=studyAudpcHtml(study);
  h+=studyChartsHtml(study,qid);
  h+=_bioestatIntegratedHtml(qid,sid,study);
  /* O bloco "Dossiê & entregáveis" saiu daqui. Ele repetia, em botões grandes e
     verdes, quatro ações que já existem mais perto de onde fazem sentido:
     a planilha no cabeçalho do estudo, o croqui no planejamento, os gráficos
     por alvo dentro da própria análise e a trilha logo abaixo. Um atalho que
     duplica o que está a um dedo de distância só rouba atenção do resultado. */
  h+='<div id="study-stage-dossie" class="study-stage-anchor" aria-hidden="true"></div>';
  if(isQuadraLab(qid)){
    try{ if(studyMetodo(study,qid)==='granulado') h+='<div class="sd-section" id="study-arena-dose">'+arenaDoseHtml(study,qid,'estudo')+'</div>'; }catch(e){}
    try{ h+=condicaoInicialHtml(qid,sid,study); }catch(e){}
    try{ h+=arenaGraficosHtml(study,qid); }catch(e){}
  }
  try{ h+=protocoloVivoHtml(qid,sid,study); }catch(e){}
  h+='<div id="study-audit">'+studyAuditHtml(study)+'</div>';

  /* Finalizar / reabrir — o fecho BPL do estudo */
  h+='<div class="sd-section" style="margin-top:14px">';
  if(_fin){
    h+='<div class="sd-section-title">Finalização</div>'+
       '<div class="study-finalized-card">'+
       '<b>Estudo finalizado</b><span>'+esc(_finEm)+(_finQuem?(' · '+esc(_finQuem)):'')+'</span>'+
       '<p>'+esc(String(_finN))+' '+_nP(_finN,'resultado de estatística congelado','resultados de estatística congelados')+' — o relatório usa este retrato, não um recálculo.</p>'+
       (_finFuso?('<small>Fuso do carimbo: '+esc(_finFuso)+'</small>'):'')+
       _seloAssinatura(study.finalizacao.assinatura,(window.AssinaturaCore&&study.finalizacao.assinatura)?AssinaturaCore.conteudoFinalizacao(study):null,study.finalizacao.rubrica,'Rubrica de quem finalizou')+
       '</div>'+
       '<button class="btn-sm" style="margin-top:9px" onclick="reabrirEstudo(\''+qid+'\',\''+sid+'\')">Reabrir estudo</button>';
  }else{
    var _closeReview=_studyFinalizationReview(qid,study);
    /* CONFERÊNCIA ANTES DE FINALIZAR. Antes daqui saía a contagem — "3
       avaliação(ões) sem lançamento" — e a pessoa ia procurar quais. O app já
       sabia: sabe a avaliação, sabe a parcela, sabe a aplicação sem horário.
       Agora cada pendência é uma linha que leva ao registro dela.
       As contagens continuam existindo no registro assinado (`revisao.issues`),
       que é o que o dossiê guarda; a tela mostra o que se pode consertar. */
    var _closePend=pendenciasDoEstudo(qid,study);
    h+='<div class="sd-section-title">Finalização</div>'+
       '<div class="study-close-check '+(_closeReview.ok?'ready':'attention')+'"><b>'+(_closeReview.ok?'Pronto para finalizar':'Revise antes de finalizar')+'</b>'+
       (_closeReview.ok?'<span>Aplicações, avaliações e notas estão completas.</span>'
                       :(_closePend.length?('<span class="pend-cab">'+_closePend.length+' pendência'+(_closePend.length===1?'':'s')+' — toque para ir ao registro</span>'+pendListaHtml(qid,sid,_closePend))
                                          :('<ul>'+_closeReview.issues.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>')))+
       (_closeReview.notes.length?'<small>'+_notasFinalizacao(qid,study,_closeReview,true).map(esc).join('<br>')+'</small>':'')+'</div>'+
       '<div style="font-size:11px;color:var(--gp-text-3,#9a8);line-height:1.55;margin:9px 0 8px">Ao finalizar, você assina com a senha e o estudo fica <b>somente para leitura</b>.</div>'+
       (_papelPode('finalizar')
         ? '<button class="btn-sm" onclick="finalizarEstudo(\''+qid+'\',\''+sid+'\')">Finalizar estudo</button>'
         : '<div class="pv-sem-papel">'+esc(_papelExigeTexto('finalizar')||'Finalizar pede outro papel.')+'</div>');
  }
  h+='</div>';

  /* Botão excluir estudo */
  h+=_sdExcluirEstudoHtml(qid,sid);

  document.getElementById("sdPnl").innerHTML=h;
  document.getElementById("sdOvl").classList.add("open");
}

function backToQuadra(){
  if(_origemEstudos){ closeStudyDetail(true); return; }
  document.getElementById("sdOvl").classList.remove("open");
  if(curV)showD(curV);
}

function closeStudyDetail(voltar){
  var origem=_origemEstudos;
  _origemEstudos=null;
  document.getElementById("sdOvl").classList.remove("open");
  curSid=null;
  if(voltar && origem) window.abrirEstudosCampo(origem.tela);
}
function toggleStudyRandomizado(qid,sid){
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  var q=data[qid]||{}, study=(q.estudos||[]).find(function(s){return s.id===sid});
  if(!study)return;
  study=normalizeStudy(study);
  /* Era um interruptor de um toque: desligava a randomização de um estudo em
     andamento sem perguntar e sem trilha, e o croqui passava a mostrar a ordem
     do cadastro — outra que a instalada no campo. Com execução registrada, a
     ordem das parcelas é fato de campo: não se desliga por aqui. */
  var _exec=(study.aplicacoes||[]).length || (study.avaliacoes||[]).some(function(a){ return a && a.notas && Object.keys(a.notas).length; });
  /* Ligar depois da execução é o mesmo problema ao contrário: o croqui passaria
     a mostrar uma ordem sorteada agora, diferente da que foi instalada e lida. */
  if(_exec){
    alert('A ordem das parcelas já está no campo: há aplicação ou leitura registrada neste estudo.\n\n'+(study.randomizado?'Desligar':'Ligar')+' a randomização agora mudaria o croqui e a identificação das parcelas. Se o campo foi instalado em outra ordem, registre um desvio.');
    return;
  }
  var _liga=!study.randomizado;
  var motivo=prompt((_liga?'Ativar a randomização':'Desligar a randomização')+' deste estudo.\n\n'+(_liga?'As parcelas passam a seguir a ordem sorteada.':'O croqui passa a mostrar a ordem do cadastro (T1A, T2A…).')+'\n\nMotivo (vai para a trilha):','');
  if(motivo===null) return;
  motivo=String(motivo).trim();
  if(!motivo){ alert('Informe o motivo. Nada foi alterado.'); return; }
  study.randomizado=_liga;
  if(study.randomizado) ensureStudyRandomizacao(study);
  try{ logStudyAuditInObject(study,'Randomização', (_liga?'Randomização ativada':'Randomização desligada'), {motivo:motivo, mudancas:[{campo:'Randomizado',de:_liga?'não':'sim',para:_liga?'sim':'não'}], total_mudancas:1}); }catch(e){}
  save();
  openStudyDetail(qid,sid);
}
var _rzCtx=null;
function openRandomizacaoModal(qid,sid){
  var q=data[qid]||{}, study=(q.estudos||[]).find(function(s){return s.id===sid});
  if(!study)return;
  study=normalizeStudy(study); study.randomizado=true; ensureStudyRandomizacao(study);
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
  study.randomizado=true; study.randomizacao=parsed.randomizacao;
  var qid=_rzCtx.qid, sid=_rzCtx.sid;
  save(); closeRandomizacaoModal(); openStudyDetail(qid,sid);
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
  item.nome=name; item.key=key; item.texto=String(txt||'').trim(); item.randomizacao=parsed.randomizacao; item.updatedAt=_agoraTS();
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
  study.randomizado=true; study.randomizacao=parsed.randomizacao;
  var qid=_rzCtx.qid, sid=_rzCtx.sid;
  save(); closeRandomizacaoModal(); openStudyDetail(qid,sid);
}
function deleteRandomizacaoLibrary(){
  var sel=document.getElementById('rzLibSelect'), id=sel&&sel.value, item=RZLIB.find(function(x){return x.id===id;});
  if(!item)return;
  requireDeletePassword('Excluir a randomização salva "'+item.nome+'".', function(){
    RZLIB=RZLIB.filter(function(x){return x.id!==id;});
    _delRZ[id]=_agoraTS(); saveDelRZ();
    saveRZLib();
    if(_rzCtx) openRandomizacaoModal(_rzCtx.qid,_rzCtx.sid);
  });
}
function resetRandomizacaoAuto(){
  if(!_rzCtx)return;
  var q=data[_rzCtx.qid]||{}, study=(q.estudos||[]).find(function(s){return s.id===_rzCtx.sid});
  if(!study)return;
  study=normalizeStudy(study); study.randomizado=true; study.randomizacao=buildRandomizacao(study);
  var qid=_rzCtx.qid, sid=_rzCtx.sid;
  save(); closeRandomizacaoModal(); openStudyDetail(qid,sid);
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
  requireDeletePassword(_msgDel, function(){
    safetyBackup('antes de excluir aplicação');
    var q=data[qid],study=(q.estudos||[]).find(function(s){return s.id===sid});
    var ap=study.aplicacoes.find(function(a){return a.id===id});
    var details = ap ? ('Data: ' + (isoToBR(ap.data)||ap.data) + (ap.bbch ? ' (BBCH ' + ap.bbch + ')' : '')) : 'ID: ' + id;
    _markDeleted(study,'_deletedAplicacoes',id);
    study.aplicacoes=study.aplicacoes.filter(function(a){return a.id!==id});
    logStudyAuditInObject(study, 'Remoção de Aplicação', details);
    save();
    openStudyDetail(qid,sid);
  });
}

function removeAvaliacaoV2(id){
  var qid=curV, sid=curSid;
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  if(!_papelPermite('excluir')) return;
  requireDeletePassword('Remover esta avaliação e os resultados preenchidos nela.', function(){
    safetyBackup('antes de excluir avaliação');
    var q=data[qid],study=(q.estudos||[]).find(function(s){return s.id===sid});
    var av=study.avaliacoes.find(function(a){return a.id===id});
    var details = av ? ('Data: ' + (isoToBR(av.data)||av.data) + (av.tipo ? ' (' + av.tipo + ')' : '')) : 'ID: ' + id;
    _markDeleted(study,'_deletedAvaliacoes',id);
    study.avaliacoes=study.avaliacoes.filter(function(a){return a.id!==id});
    logStudyAuditInObject(study, 'Remoção de Avaliação', details);
    save();
    openStudyDetail(qid,sid);
  });
}

function confirmDeleteStudy(qid,sid){
  /* Estudo finalizado esta assinado e com a estatistica congelada: apagar sem
     passar por Reabrir deixaria a trilha sem o motivo da baixa. */
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  if(!_papelPermite('excluir')) return;
  requireDeletePassword('Excluir este estudo e seus resultados.', function(){
    safetyBackup('antes de excluir estudo');
    var q=data[qid];
    _markDeleted(q,'_deletedStudies',sid);
    q.estudos=(q.estudos||[]).filter(function(s){return s.id!==sid});
    save();
    closeStudyDetail();
    showD(qid);
  });
}

/* ============ EDIT MODAL PRINCIPAL DO ESTUDO ============ */
var workingStudy=null;
/* Apenas um compositor de mistura fica aberto por vez. Ele e estado de tela, nao
   dado do protocolo: cancelar ou fechar o cadastro nunca deixa componente vazio
   salvo no estudo. */
var _seCompNovoIdx=null;
/* Cadastro rápido de item de dentro da mistura: índice do tratamento cujo
   compositor mostra o mini-formulário (nome e tipo). Antes, banco vazio ou
   adjuvante não cadastrado mandava sair do estudo para o Banco de itens. */
var _seCompItemNovoIdx=null;

/* Unidades que a calculadora de CAMPO sabe executar por componente. A porcentagem
   nao e uma "unidade geral do estudo": ela pertence a linha do adjuvante, pois
   0,1 % v/v so vira volume depois que a calda final e conhecida. */
var TRAT_COMP_UNIDADES=[
  ['L/ha','L/ha'], ['mL/ha','mL/ha'], ['g/ha','g/ha'], ['kg/ha','kg/ha'], ['mg/ha','mg/ha'],
  ['% v/v','% v/v — adjuvante líquido']
];
function _seCompUnidadeNormalizar(u){
  var s=String(u||'').trim();
  if(s==='%' || /^%\s*v\s*\/\s*v$/i.test(s)) return '% v/v';
  var achou=TRAT_COMP_UNIDADES.filter(function(x){return x[0].toLowerCase()===s.toLowerCase();})[0];
  return achou?achou[0]:'';
}
function _seCompUnidadeOptions(atual){
  var sel=_seCompUnidadeNormalizar(atual)||'L/ha';
  return TRAT_COMP_UNIDADES.map(function(x){
    return '<option value="'+x[0]+'"'+(x[0]===sel?' selected':'')+'>'+x[1]+'</option>';
  }).join('');
}
function _seCompUnidadePadrao(itemId){
  var it=(typeof itemPorId==='function')?itemPorId(itemId):null;
  if(it&&it.tipo==='adjuvante') return '% v/v';
  var u=(workingStudy&&workingStudy.doseUnidade)||'L/ha';
  return _seCompUnidadeNormalizar(u)||'L/ha';
}
function _itemDoseUnidadeOptions(atual){
  var lista=(window.DoseCore&&DoseCore.unidades)?DoseCore.unidades():TRAT_COMP_UNIDADES.map(function(x){return x[0];});
  var sel=(String(atual||'').trim()==='%')?'% v/v':String(atual||'L/ha').trim();
  if(lista.indexOf(sel)<0) lista=lista.concat([sel]); /* preserva unidade legada ao editar */
  return lista.map(function(u){return '<option value="'+esc(u)+'"'+(u===sel?' selected':'')+'>'+esc(u)+'</option>';}).join('');
}
/* O cadastro completo continua usando o mesmo objeto de estudo; estas etapas só
   tornam a conversa com o usuário mais curta e legível no campo. */
var studyEditStep=1;
var STUDY_EDIT_STEPS=['Protocolo','Execução','Delineamento','Programação'];

function _seWizardNav(){
  var h='<nav class="se-wizard" aria-label="Etapas do cadastro do estudo">';
  STUDY_EDIT_STEPS.forEach(function(label,i){
    var n=i+1, cls=n===studyEditStep?' active':(n<studyEditStep?' done':'');
    h+='<button type="button" class="se-wizard-step'+cls+'" onclick="_seStudyGo('+n+')"'+(n>studyEditStep?' disabled':'')+' title="'+n+'. '+label+'" aria-label="Etapa '+n+': '+label+'"><span>'+n+'</span><b>'+label+'</b></button>';
  });
  return h+'</nav>';
}
function _seStudyGo(step){
  if(!workingStudy)return;
  syncStudyInputs();
  if(step>1 && !workingStudy.codigo){
    studyEditStep=1;
    _stxToast('Informe o código do estudo para continuar.');
  }else studyEditStep=Math.max(1,Math.min(STUDY_EDIT_STEPS.length,step));
  renderStudyEditModal();
  var pnl=document.getElementById('sePnl'); if(pnl)pnl.parentNode.scrollTop=0;
}
function _seWizardActions(){
  var first=studyEditStep===1, last=studyEditStep===STUDY_EDIT_STEPS.length;
  var h='<div class="se-actions se-wizard-actions">';
  h+='<button type="button" class="btn-cancel" onclick="'+(first?'closeStudyEditV2()':'_seStudyGo('+(studyEditStep-1)+')')+'">'+(first?'Cancelar':'Voltar')+'</button>';
  h+='<span class="se-wizard-position">Etapa '+studyEditStep+' de '+STUDY_EDIT_STEPS.length+'</span>';
  h+=last?'<button class="btn-save" onclick="saveStudyV2()">Salvar estudo</button>':'<button type="button" class="btn-save" onclick="_seStudyGo('+(studyEditStep+1)+')">Continuar</button>';
  return h+'</div>';
}
/* O nome da unidade experimental: no campo é a parcela, na bancada o pote e,
   no fungo in vitro, a placa. Um nome só por estudo, em todas as telas. */
function _ueNome(st, qid, plural){
  var lab=false; try{ lab=isQuadraLab(qid); }catch(e){}
  var n=!lab?'parcela':((st&&st.tipoEstudo)==='Fungo in vitro'?'placa':'pote');
  return plural?n+'s':n;
}
function _seWizardSummary(s){
  var n=(s.tratamentos||[]).length, reps=s.numRepeticoes||0, av=s.avalNum||0;
  var parcelas=(s.desenho==='faixas')?n*Math.max(1,reps):n*Math.max(1,reps);
  return '<div class="se-wizard-summary"><b>Resumo do estudo</b><span>'+esc(s.codigo||'Sem código')+' · '+n+' tratamento'+(n===1?'':'s')+' · '+reps+' repetiç'+(reps===1?'ão':'ões')+' · '+parcelas+' '+_ueNome(s,curV,parcelas!==1)+(av?' · '+av+' '+(av===1?'avaliação':'avaliações'):'')+'</span></div>';
}

function openStudyEditV2(qid,sid){
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  curV=qid;curSid=sid;
  _seCompNovoIdx=null; _seCompItemNovoIdx=null;
  var q=data[qid];
  var existing=(q.estudos||[]).find(function(s){return s.id===sid});
  if(existing){
    workingStudy=JSON.parse(JSON.stringify(normalizeStudy(existing)));
  }else{
    workingStudy=newStudy();
    var _qNew=data[qid]||{};
    workingStudy.cultura=_qNew.cultura||'';
    workingStudy.variedade=_qNew.cultivar||'';
    workingStudy.plantio=_qNew.plantio||'';
    curSid=workingStudy.id;
  }
  studyEditStep=1;
  renderStudyEditModal();
  document.getElementById("seOvl").classList.add("open");
}

function openNewStudy(qid){
  curV=qid;
  _seCompNovoIdx=null; _seCompItemNovoIdx=null;
  workingStudy=newStudy();
  /* Blocos ao acaso pede sorteio: o estudo criado à mão nascia na ordem do
     cadastro, e quem não reparasse no interruptor instalava o campo assim.
     Desliga-se na mesma caixa, antes de salvar. */
  workingStudy.randomizado=true;
  /* O estudo nasce com uma fotografia do contexto da quadra. Além de deixar o
     formulário explícito, isto impede uma futura troca de cultura da quadra de
     reescrever silenciosamente o cabeçalho de um estudo antigo. */
  var _qNew=data[qid]||{};
  workingStudy.cultura=_qNew.cultura||'';
  workingStudy.variedade=_qNew.cultivar||'';
  workingStudy.plantio=_qNew.plantio||'';
  curSid=workingStudy.id;
  studyEditStep=1;
  renderStudyEditModal();
  document.getElementById("seOvl").classList.add("open");
}

/* ===== Protocolo inteligente: modelo.xls -> estudo Agracta =====
   Aceita arquivo .xls/.xlsx ou a grade copiada do Excel/Sheets. O parser lê
   rótulos, tratamentos, programação e também avaliações já preenchidas. */
function _protoNorm(v){
  return String(v==null?'':v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
}
function _protoEmpty(v){ return v==null || String(v).trim()===''; }
function _protoNum(v){
  if(typeof v==='number' && isFinite(v)) return v;
  var s=String(v==null?'':v).trim().replace(/\s/g,'').replace(/\.(?=\d{3}(?:\D|$))/g,'').replace(',','.');
  var n=parseFloat(s.replace(/[^\d.+-]/g,'')); return isFinite(n)?n:null;
}
function _protoIso(v){
  if(v instanceof Date && !isNaN(v)) return v.toISOString().slice(0,10);
  if(typeof v==='number' && v>20000 && v<90000){ var d0=new Date(Date.UTC(1899,11,30)+Math.round(v)*86400000); return d0.toISOString().slice(0,10); }
  var s=String(v==null?'':v).trim(), m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if(m){ var y=+m[3]; if(y<100)y+=2000; return String(y).padStart(4,'0')+'-'+String(+m[2]).padStart(2,'0')+'-'+String(+m[1]).padStart(2,'0'); }
  if(/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0,10);
  return '';
}
function _protoAddDays(iso,n){ if(!iso)return ''; var d=new Date(iso+'T12:00:00'); if(isNaN(d))return ''; d.setDate(d.getDate()+(parseInt(n)||0)); return d.toISOString().slice(0,10); }
/* Parser de área-de-transferência (Excel/Sheets): respeita campos entre aspas com TAB e
   QUEBRA DE LINHA internos (cabeçalhos multilinha tipo "Concentração\n(g/kg)"). Um split('\n')
   ingênuo quebrava esses campos em duas linhas e desalinhava a tabela inteira. */
function _clipToAoa(text){
  text=String(text==null?'':text).replace(/\r\n/g,'\n').replace(/\r/g,'\n');
  var rows=[], row=[], field='', inQ=false, started=false, i=0, n=text.length;
  function endField(){ row.push(field); field=''; started=false; }
  function endRow(){ endField(); rows.push(row); row=[]; }
  while(i<n){ var ch=text[i];
    if(inQ){
      if(ch==='"'){ if(text[i+1]==='"'){ field+='"'; i+=2; continue; } inQ=false; i++; continue; }
      field+=ch; i++; continue;
    }
    if(ch==='"' && !started){ inQ=true; started=true; i++; continue; }
    if(ch==='\t'){ endField(); i++; continue; }
    if(ch==='\n'){ endRow(); i++; continue; }
    field+=ch; started=true; i++;
  }
  if(started||field!==''||row.length){ endRow(); }
  return rows;
}
function _protoRowsText(text){ return _clipToAoa(text); }
function _protoValue(rows,labels){
  labels=labels.map(_protoNorm);
  for(var r=0;r<rows.length;r++) for(var c=0;c<(rows[r]||[]).length;c++){
    var n=_protoNorm(rows[r][c]);
    if(!n)continue;
    for(var i=0;i<labels.length;i++) if(n===labels[i] || n.indexOf(labels[i])===0){
      /* Célula vazia na frente do rótulo: a próxima célula preenchida pode ser
         OUTRO rótulo ("Cultivar:" | "" | "Equipamento:") — esse não é valor. */
      for(var j=c+1;j<Math.min((rows[r]||[]).length,c+4);j++){
        if(_protoEmpty(rows[r][j])) continue;
        if(/:\s*$/.test(String(rows[r][j]))) return '';
        return rows[r][j];
      }
      return '';
    }
  }
  return '';
}
function _protoSchedule(rows,start,intervalo){
  var txt='', limit=Math.min(rows.length,80);
  for(var r=0;r<limit;r++) for(var c=0;c<(rows[r]||[]).length;c++){
    var s=String(rows[r][c]||''); if(/\b\d+\s*DA[A-Z]\b/i.test(s)) txt+=' '+s;
  }
  var out=[], seen={}, re=/\b(\d+)\s*DA([A-Z])\b/gi, m;
  while((m=re.exec(txt))){
    var app=Math.max(0,m[2].toUpperCase().charCodeAt(0)-65), d=_protoAddDays(start,app*(parseInt(intervalo)||0)+parseInt(m[1]));
    if(d&&!seen[d]){seen[d]=1;out.push(d);}
  }
  return out.sort();
}
function _protoVariableTitle(title,idx){
  var s=String(title||'').replace(/AVALIA[CÇ][AÃ]O/ig,'').replace(/[—–]/g,'-').replace(/\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g,'').replace(/\b\d+\s*DA[A-Z](?:\s*-\s*[A-Za-z0-9]+)?\b/ig,'').replace(/m[eé]todo de avalia[cç][aã]o/ig,'').replace(/[\/·:]+/g,' ').replace(/\s*-\s*-\s*/g,' ').replace(/\s+/g,' ').trim().replace(/^[-\s]+|[-\s]+$/g,'');
  if(!s || /^x$/i.test(s) || /-\s*x/i.test(s)) return 'Avaliação '+(idx+1);
  return s.replace(/^[-\s]+|[-\s]+$/g,'') || ('Avaliação '+(idx+1));
}
function _protoDateTitle(title,start,intervalo,fallback){
  var s=String(title||''), d=_protoIso((s.match(/\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/)||[])[0]||'');
  if(d)return d;
  var m=s.match(/\b(\d+)\s*DA([A-Z])\b/i);
  if(m) return _protoAddDays(start,(m[2].toUpperCase().charCodeAt(0)-65)*(parseInt(intervalo)||0)+parseInt(m[1]));
  return fallback||'';
}
function _protoClima(rows){
  /* Bloco "Dados climáticos relativos à aplicação": rótulos numa coluna (onde está "Aplicação"),
     uma coluna por aplicação (1..8) à direita. Devolve registros na MESMA forma da aplicação
     do estudo (inicio/fim.clima.temp/umidade/vento, hora, bbch) — fecha o round-trip com o export. */
  var hr=-1, labCol=-1;
  for(var r=0;r<Math.min(rows.length,40)&&hr<0;r++){ var row=rows[r]||[];
    for(var c=10;c<row.length;c++){ if(_protoNorm(row[c])==='aplicacao'){ hr=r; labCol=c; break; } } }
  if(hr<0) return [];
  var appCols=[], hrow=rows[hr]||[];
  for(var c2=labCol+1;c2<hrow.length;c2++){ var n=_protoNum(hrow[c2]); if(n!=null&&n>0&&n<=20) appCols.push({n:Math.round(n),c:c2}); }
  if(!appCols.length) return [];
  function lus(v){ return _protoNorm(v).replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim(); }
  function findRow(labels){
    var L=labels.map(lus);
    for(var rr=hr;rr<Math.min(rows.length,hr+40);rr++){ var v=lus((rows[rr]||[])[labCol]);
      if(!v)continue; for(var i=0;i<L.length;i++) if(v===L[i]||v.indexOf(L[i])===0) return rr; }
    return -1;
  }
  var R={ data:findRow(['data da aplicacao','data de aplicacao']), hIni:findRow(['horario inicial']), hFim:findRow(['horario final']),
    tIni:findRow(['t c inicial','temperatura inicial']), tFim:findRow(['t c final','temperatura final']),
    urIni:findRow(['ur inicial','umidade inicial']), urFim:findRow(['ur final','umidade final']),
    vIni:findRow(['vento km h inicial','vento inicial']), vFim:findRow(['vento km h final','vento final']),
    neb:findRow(['nebulosidade']), bbch:findRow(['estadio fenologico','estadio']) };
  function cell(ri,col){ if(ri<0)return ''; var v=(rows[ri]||[])[col]; return _protoEmpty(v)?'':v; }
  var out=[];
  appCols.forEach(function(ac){
    var rec={ aplicacao:ac.n, data:_protoIso(cell(R.data,ac.c))||'', bbch:String(cell(R.bbch,ac.c)||'').trim(),
      inicio:{ hora:String(cell(R.hIni,ac.c)||'').trim(), clima:{ temp:_protoNum(cell(R.tIni,ac.c)), umidade:_protoNum(cell(R.urIni,ac.c)), vento:_protoNum(cell(R.vIni,ac.c)) } },
      fim:{ hora:String(cell(R.hFim,ac.c)||'').trim(), clima:{ temp:_protoNum(cell(R.tFim,ac.c)), umidade:_protoNum(cell(R.urFim,ac.c)), vento:_protoNum(cell(R.vFim,ac.c)) } },
      nebulosidade:_protoNum(cell(R.neb,ac.c)) };
    var temNum=[rec.inicio.clima.temp,rec.inicio.clima.umidade,rec.inicio.clima.vento,rec.fim.clima.temp,rec.fim.clima.umidade,rec.fim.clima.vento,rec.nebulosidade].some(function(x){return x!=null;});
    if(rec.data||rec.bbch||rec.inicio.hora||rec.fim.hora||temNum) out.push(rec);
  });
  return out;
}
function parseStudyProtocolRows(rows,nomeArquivo){
  rows=(rows||[]).map(function(r){return Array.isArray(r)?r:[];});
  var meta={
    status:_protoValue(rows,['status do estudo']), objetivo:_protoValue(rows,['objetivo do estudo']),
    proposta:_protoValue(rows,['proposta comercial']), ret:_protoValue(rows,['ret ou dispensa']),
    cultivar:_protoValue(rows,['cultivar']), equipamento:_protoValue(rows,['equipamento']),
    codigo:_protoValue(rows,['numero de estudo','número de estudo']), diretor:_protoValue(rows,['diretor de estudo']),
    plantio:_protoIso(_protoValue(rows,['data de plantio','data de planito'])), pressao:_protoValue(rows,['pressao de trabalho']),
    municipio:_protoValue(rows,['municipio']), tecnico:_protoValue(rows,['tecnico de campo']),
    emergencia:_protoIso(_protoValue(rows,['data de emergencia'])), volumeCalda:_protoValue(rows,['volume de calda']),
    uf:_protoValue(rows,['uf']), cultura:_protoValue(rows,['cultura']), espacamento:_protoValue(rows,['espacamento de plantio']),
    ponta:_protoValue(rows,['ponta de pulverizacao']), latitude:_protoValue(rows,['latitude']), alvo:_protoValue(rows,['alvo']),
    tamanhoParcela:_protoValue(rows,['tamanho da parcela']), bicos:_protoValue(rows,['n° de bicos','n de bicos']),
    longitude:_protoValue(rows,['longitude']), inicio:_protoIso(_protoValue(rows,['data de inicio (1a aplicacao)','data de início (1ª aplicação)'])),
    populacao:_protoValue(rows,['populacao']), distanciaBico:_protoValue(rows,['distancia entre o bico','distancia bico-cultura']),
    altitude:_protoValue(rows,['altitude']), termino:_protoIso(_protoValue(rows,['data de termino'])),
    quadra:_protoValue(rows,['quadra']), delineamento:_protoValue(rows,['delineamento estatistico','deliniamento estatistico']),
    estacao:_protoValue(rows,['estacao experimental']), numTrat:_protoNum(_protoValue(rows,['numero de tratamentos'])),
    adjuvante:_protoValue(rows,['adjuvante utilizado']), endereco:_protoValue(rows,['endereco']),
    repeticoes:_protoNum(_protoValue(rows,['numero de repeticoes'])), classeSolo:_protoValue(rows,['classe de solo'])
  };
  var hrow=-1;
  for(var r=0;r<rows.length;r++){
    var nr=(rows[r]||[]).slice(0,12).map(_protoNorm);
    if(nr.some(function(x){return x==='tratamentos';}) && nr.some(function(x){return x.indexOf('dose')===0;})){hrow=r;break;}
  }
  var trats=[], maxTrat=Math.max(0,parseInt(meta.numTrat)||0), numAp=null, intAp=null;
  if(hrow>=0){
    for(var rr=hrow+1;rr<Math.min(rows.length,hrow+80);rr++){
      var row=rows[rr]||[], n=parseInt(_protoNum(row[0]));
      if(!(n>0))break;
      var tem=row.slice(1,10).some(function(v){return !_protoEmpty(v);});
      if(!tem && (!maxTrat || n>maxTrat))continue;
      var prod=String(row[1]||'').trim(), testemunha=/testemunha|controle|check/i.test(prod);
      trats.push({id:'T'+n,produto:prod.replace(/\s*\((testemunha|controle|check)\)\s*/ig,'').trim(),
        ingredienteAtivo:String(row[2]||'').trim(),concentracao:String(row[3]||'').trim(),dose:String(row[4]||'').trim(),
        concentracaoAtivo:String(row[5]||'').trim(),volume:String(row[8]||'').trim(),adjuvante:String(row[9]||'').trim(),
        testemunha:testemunha,obs:''});
      var _na=_protoNum(row[6]); if(_na!=null&&_na>0&&(numAp==null||_na>numAp))numAp=_na; /* máx. de aplicações entre tratamentos: testemunha (0) não define o estudo */
      var _ia=_protoNum(row[7]); if(_ia!=null&&_ia>0&&intAp==null)intAp=_ia;
    }
  }
  if(!trats.length && maxTrat) for(var ti=1;ti<=maxTrat;ti++)trats.push(newTratamento(ti));
  var numAplicacoes=Math.max(1,parseInt(numAp)||1), intervalo=Math.max(0,parseInt(intAp)||0);
  var schedule=_protoSchedule(rows,meta.inicio,intervalo), avals=[], byDate={};
  schedule.forEach(function(d){ var a={id:'auto_'+d,data:d,tipo:'',bbch:'',obs:'',variaveis:[],tipos:{},notas:{},auto:true,_ts:_agoraTS()}; avals.push(a);byDate[d]=a; }); /* _ts: lápide de exclusão antiga não engole a avaliação importada agora */
  var erow=-1;
  for(var er=0;er<Math.min(rows.length,80);er++){
    var hits=0; for(var ec=11;ec<(rows[er]||[]).length;ec++)if(_protoNorm(rows[er][ec]).indexOf('avaliacao')===0)hits++;
    if(hits>=1){erow=er;break;}
  }
  if(erow>=0){
    for(var b=0;b<21;b++){
      var c0=11+b*8, title=(rows[erow]||[])[c0], vals=[], hasNonZero=false, hasAny=false;
      for(var tix=0;tix<trats.length;tix++) for(var rp=1;rp<=4;rp++){
        var raw=(rows[erow+2+tix]||[])[c0+rp]; vals.push(raw);
        if(!_protoEmpty(raw)){hasAny=true;var nn=_protoNum(raw);if(nn!=null&&Math.abs(nn)>1e-12)hasNonZero=true;}
      }
      var customTitle=title && !/x daa-x|m[eé]todo de avalia[cç][aã]o\s*-\s*x/i.test(String(title));
      if(!hasAny || (!hasNonZero&&!customTitle))continue;
      var date=_protoDateTitle(title,meta.inicio,intervalo,schedule[b]||''), variable=_protoVariableTitle(title,b);
      if(!date)date=_protoAddDays(meta.inicio,b*7);
      var av=byDate[date]; if(!av){av={id:'xls_'+date,data:date,tipo:variable,bbch:'',obs:'',variaveis:[],tipos:{},notas:{},auto:false};byDate[date]=av;avals.push(av);}
      if(av.variaveis.indexOf(variable)<0)av.variaveis.push(variable);
      for(var tj=0;tj<trats.length;tj++) for(var rep=1;rep<=4;rep++){
        var rawv=(rows[erow+2+tj]||[])[c0+rep]; if(_protoEmpty(rawv))continue;
        var key=trats[tj].id+'R'+rep; (av.notas[key]=av.notas[key]||{})[variable]=rawv;
      }
    }
  }
  avals.sort(function(a,b){return (a.data||'').localeCompare(b.data||'');});
  return {meta:meta,tratamentos:trats,numAplicacoes:numAplicacoes,intervaloDias:intervalo,
    numRepeticoes:Math.max(1,parseInt(meta.repeticoes)||4),avaliacoes:avals,clima:_protoClima(rows),
    origem:{nome:nomeArquivo||'conteúdo colado',importadoEm:new Date().toISOString(),formato:'modelo.xls Agracta'}};
}
function _mergeProtocolAvaliacoes(existing,incoming){
  var out=(existing||[]).map(function(a){return JSON.parse(JSON.stringify(a));}), by={}; out.forEach(function(a){if(a.data)by[a.data]=a;});
  (incoming||[]).forEach(function(a){ if(a.data&&by[a.data])_fundeAval(by[a.data],a); else{out.push(a);if(a.data)by[a.data]=a;} });
  return out.sort(function(a,b){return (a.data||'').localeCompare(b.data||'');});
}
function _mergeProtocolClima(existing,clima){
  /* Mescla clima do protocolo nas aplicações do estudo sem clobberar dados já registrados em campo:
     casa por data; se não houver, casa por nº de aplicação importada antes; senão cria registro novo. */
  var out=(existing||[]).map(function(a){return JSON.parse(JSON.stringify(a));});
  function fillClima(dst,src){ dst.clima=dst.clima||{}; ['temp','umidade','vento'].forEach(function(k){ if((dst.clima[k]==null||dst.clima[k]==='')&&src.clima&&src.clima[k]!=null)dst.clima[k]=src.clima[k]; }); if(!dst.hora&&src.hora)dst.hora=src.hora; }
  (clima||[]).forEach(function(c){
    var m=null;
    if(c.data) m=out.find(function(a){return a.data===c.data;});
    if(!m) m=out.find(function(a){return a._fromProtocolo&&a.aplicacao===c.aplicacao;});
    if(m){
      if(!m.data&&c.data)m.data=c.data; if(!m.bbch&&c.bbch)m.bbch=c.bbch;
      m.inicio=m.inicio||{}; fillClima(m.inicio,c.inicio);
      m.fim=m.fim||{}; fillClima(m.fim,c.fim);
      if(m.nebulosidade==null&&c.nebulosidade!=null)m.nebulosidade=c.nebulosidade;
    } else {
      out.push({ id:(typeof uid==='function'?uid():'apl_'+c.aplicacao+'_'+Date.now()), data:c.data||'', bbch:c.bbch||'',
        aplicacao:c.aplicacao, inicio:c.inicio, fim:c.fim, nebulosidade:c.nebulosidade, _fromProtocolo:true });
    }
  });
  return out.sort(function(a,b){return (a.data||'').localeCompare(b.data||'');});
}
function applyStudyProtocol(parsed){
  if(!workingStudy||!parsed)return;
  var m=parsed.meta||{};
  if(m.codigo)workingStudy.codigo=String(m.codigo);
  if(m.objetivo)workingStudy.descricao=String(m.objetivo);
  if(m.inicio)workingStudy.dataInicio=m.inicio;
  if(m.cultura)workingStudy.cultura=String(m.cultura);
  if(m.cultivar)workingStudy.variedade=String(m.cultivar);
  if(m.plantio)workingStudy.plantio=_impDateISO(m.plantio)||String(m.plantio);
  workingStudy.numAplicacoes=parsed.numAplicacoes||workingStudy.numAplicacoes||1;
  workingStudy.intervaloDias=parsed.intervaloDias!=null?parsed.intervaloDias:workingStudy.intervaloDias;
  workingStudy.numRepeticoes=parsed.numRepeticoes||workingStudy.numRepeticoes||4;
  if(parsed.tratamentos&&parsed.tratamentos.length)workingStudy.tratamentos=parsed.tratamentos;
  if(parsed.avaliacoes&&parsed.avaliacoes.length)workingStudy.avaliacoes=_mergeProtocolAvaliacoes(workingStudy.avaliacoes,parsed.avaliacoes);
  if(parsed.clima&&parsed.clima.length)workingStudy.aplicacoes=_mergeProtocolClima(workingStudy.aplicacoes,parsed.clima);
  workingStudy.objetivo=m.objetivo||workingStudy.objetivo||'';
  workingStudy.alvo=m.alvo||workingStudy.alvo||'';
  workingStudy.delineamento=m.delineamento||workingStudy.delineamento||'';
  if(/dbc|blocos/i.test(workingStudy.delineamento||''))workingStudy.randomizado=true;
  workingStudy.protocolo=m; workingStudy.protocoloOrigem=parsed.origem;
  var ft=(workingStudy.tratamentos||[]).find(function(t){return t.testemunha;}); if(ft)workingStudy.testemunha=ft.id;
  renderStudyEditModal();
  _stxToast('✓ Protocolo lido: '+workingStudy.tratamentos.length+' tratamentos e '+workingStudy.avaliacoes.length+' avaliações');
}
function importStudyProtocolPaste(){
  var ta=document.getElementById('protoPaste'), text=ta?ta.value:'';
  if(!text.trim()){_stxToast('Cole a planilha começando em A1.');return;}
  try{applyStudyProtocol(parseStudyProtocolRows(_protoRowsText(text),'conteúdo colado'));}catch(e){console.error(e);alert('Não foi possível reconhecer este protocolo: '+e.message);}
}
function importStudyProtocolFile(inp){
  var file=inp&&inp.files&&inp.files[0]; if(!file)return;
  _libXLSX().then(function(){ _importStudyProtocolLer(inp,file); },function(e){ alert('Não foi possível ler a planilha: '+e.message); inp.value=''; });
}
function _importStudyProtocolLer(inp,file){
  var rd=new FileReader();
  rd.onload=function(){
    try{
      var wb=XLSX.read(rd.result,{type:'array',cellDates:true,cellFormula:true});
      var ws=wb.Sheets[wb.SheetNames[0]], rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
      applyStudyProtocol(parseStudyProtocolRows(rows,file.name));
    }catch(e){console.error(e);alert('Não foi possível ler a planilha: '+e.message);}
    inp.value='';
  };
  rd.readAsArrayBuffer(file);
}

/* Trocar horas<->dias redesenha a seção: os campos dos dois modos não convivem,
   e deixá-los juntos convidava a programar em dias um ensaio contado em horas. */
function _seTrocaContagem(){
  try{ syncStudyInputs(); }catch(e){}
  try{ renderStudyEditModal(); }catch(e){}
}
/* Capacidade do frasco, em LITROS, a partir do que a pessoa escreveu.
   Número puro = litros, que é como todo estudo já cadastrado está gravado —
   mudar isso reescreveria capacidade de estudo antigo. Com unidade escrita,
   vale a unidade escrita. */
/* `unidade` é a do seletor ao lado do campo ('mL' ou 'L'). Unidade escrita no
   texto vale mais que a do seletor; sem nenhuma das duas, número puro é litro,
   como todo estudo antigo está gravado. */
function _capFrascoL(txt, unidade){
  var s=String(txt==null?'':txt).trim();
  if(!s) return 0;
  var n=_numBR(s.replace(/[^\d.,-]/g,''),0);
  if(!(n>0)) return 0;
  var u=s.toLowerCase().replace(/\s/g,'');
  if(/ml\b|ml$/.test(u)) return n/1000;
  if(/\dl$/.test(u)) return n;
  if(unidade==='mL') return n/1000;
  return n;
}
/* O que cabe num frasco (ou tanque) de cada método. Acima disso a unidade
   quase certamente está trocada: "2000" num costal é 2000 mL, não 2000 L. */
var CAP_FRASCO_LIMITE_L={tractor:5000, drone:100, co2:30, atomizer:30, lab:5, granulado:5};
function _capFrascoLimiteL(study, qid){
  var lim=0, ms=[];
  try{ ms.push(studyMetodo(study, qid)); }catch(e){}
  try{ (study&&study.metodoPorTratamento?(study.tratamentos||[]):[]).forEach(function(t){ ms.push(tratMetodo(study, qid, t)); }); }catch(e){}
  ms.forEach(function(m){ var l=CAP_FRASCO_LIMITE_L[m]; if(l>lim) lim=l; });
  return lim||30;
}
/* Unidade em que o campo abre: a do valor gravado; sem valor, a de quem usa o
   método (mL para frasco de costal e bancada, L para tanque de trator e drone). */
function _capFrascoUnidadeInicial(study, qid){
  var cap=_numBR(study&&study.capacidadeFrasco,0);
  if(cap>0) return cap<1?'mL':'L';
  return (_capFrascoLimiteL(study, qid)>=100)?'L':'mL';
}
function _capFrascoNumero(litros, unidade){
  var n=_numBR(litros,0); if(!(n>0)) return '';
  var v=(unidade==='mL')?Math.round(n*1000*1000)/1000:n;
  return String(v).replace('.',',');
}
function _capFrascoTexto(litros){
  var n=_numBR(litros,0);
  if(!(n>0)) return '';
  /* Abaixo de um litro, mL é como a pessoa pensa numa bancada. */
  if(n<1) return String(Math.round(n*1000*1000)/1000).replace('.',',')+' mL';
  return String(n).replace('.',',')+' L';
}
/* Diz o que foi entendido, na outra unidade — é a dica que teria evitado o
   "frasco 200 L". */
function _seCapDica(){
  var el=document.getElementById('seCapDica'), inp=document.getElementById('seCapFrasco');
  if(!el||!inp) return;
  var un=(document.getElementById('seCapUnid')||{}).value;
  var L=_capFrascoL(inp.value, un);
  if(!(L>0)){ el.textContent=inp.value.trim()?'':'Capacidade 0 — não confere se a calda cabe.'; return; }
  var ml=Math.round(L*1000*1000)/1000, lim=_capFrascoLimiteL(workingStudy, curV);
  el.innerHTML='Entendi <b>'+esc(String(L).replace('.',','))+' L</b> = '+
    esc(String(ml).replace('.',','))+' mL'+
    (L>lim?' — <b style="color:var(--ag-warn,#b7791f)">acima de '+esc(String(lim))+' L para este método: confira a unidade</b>':'');
}
/* ===== A JANELA DO PROTOCOLO, NA TELA =====================================
   Declarar é opcional e o bloco nasce FECHADO. Um protocolo que não declara
   janela continua funcionando como sempre — e um campo a mais sempre aberto,
   em branco na maioria dos estudos, seria só ruído no cadastro.

   Campo vazio NÃO é zero. "vento até 0 km/h" reprovaria toda aplicação já
   feita, então o vazio significa "não confiro isto". */
var _janelaAberta=false;
function janelaToggle(){ try{ _seSyncTudo(); }catch(e){} _janelaAberta=!_janelaAberta; try{ renderStudyEditModal(); }catch(e){} }
/* ===== A CONFERÊNCIA NO MOMENTO DA APLICAÇÃO ==============================
   Aqui a janela declarada encontra o que está acontecendo. Três fontes:
   o estádio que a pessoa acabou de escolher na tela, o clima do carimbo, e o
   intervalo desde a aplicação anterior — que o app calcula sozinho, porque
   ninguém deveria ter que contar dias na mão.

   O aviso genérico de bula (temp<30, UR>50, vento<10) continua existindo para
   quem não declarou nada. Declarado, é o PROTOCOLO que manda: é ele que o
   ensaio tem de cumprir, e não a recomendação média. */
function _janelaDoEstudo(study){
  var J=(typeof window!=='undefined')?window.JanelaCore:null;
  var j=(study&&study.janela)||{};
  return (J&&J.temJanela(j))?j:null;
}
/* Dias entre esta aplicação e a anterior REGISTRADA. Null quando é a primeira
   ou quando falta data — e null vira lacuna, não desvio. */
function _janelaIntervalo(study, ap, dataTexto){
  var d=null; try{ d=pD(isoToBR(dataTexto))||pD(dataTexto); }catch(e){}
  if(!d||isNaN(d)) return null;
  var antes=((study||{}).aplicacoes||[]).filter(function(a){
    if(!a||a.id===((ap||{}).id)) return false;
    var ad=null; try{ ad=pD(isoToBR(a.data))||pD(a.data); }catch(e){}
    return ad && !isNaN(ad) && ad<d;
  }).map(function(a){ try{ return pD(isoToBR(a.data))||pD(a.data); }catch(e){ return null; } })
    .filter(Boolean).sort(function(x,y){ return y-x; });
  if(!antes.length) return null;
  return daysBetween(antes[0], d);
}
/* Pinta o confronto. Devolve '' quando não há janela declarada — silêncio é o
   comportamento de quem não pediu conferência. */
/* É a primeira aplicação do estudo? Só quando a data é válida e nenhuma outra
   aplicação registrada vem antes dela. Sem data não se sabe — aí continua
   lacuna. */
function _janelaEhPrimeira(study, ap, dataTexto){
  var d=null; try{ d=pD(isoToBR(dataTexto))||pD(dataTexto); }catch(e){}
  if(!d||isNaN(d)) return false;
  return !((study||{}).aplicacoes||[]).some(function(a){
    if(!a||a.id===((ap||{}).id)) return false;
    var ad=null; try{ ad=pD(isoToBR(a.data))||pD(a.data); }catch(e){}
    return ad && !isNaN(ad) && ad<d;
  });
}
/* Na primeira aplicação não existe "intervalo desde a anterior": cobrar isso
   gerava a lacuna "não registrado" em todo estudo novo. A janela GRAVADA segue
   a do protocolo; só a conferência deixa o intervalo de fora. */
function _janelaParaConferir(jan, study, ap, dataTexto){
  if(!jan||!_janelaEhPrimeira(study, ap, dataTexto)) return jan;
  var c={}; Object.keys(jan).forEach(function(k){ if(k!=='intervaloMin'&&k!=='intervaloMax') c[k]=jan[k]; });
  return c;
}
/* O clima que descreve ESTA aplicação. O que a pessoa digitou nas condições
   vale primeiro. O clima da estação (que é o de agora) só entra quando a
   aplicação é de hoje e nada foi digitado — antes, uma aplicação lançada com
   data passada era conferida e gravada com o clima do momento do lançamento.
   No laboratório a estação lá fora nunca descreve a sala. */
function _janelaClimaEfetivo(ap, climaEstacao, dataTexto, hojeISO, manual, ehLab){
  if(manual && (manual.temp!=null || manual.umidade!=null || manual.vento!=null)){
    return {fonte:'manual', temp:(manual.temp!=null?manual.temp:null), umidade:(manual.umidade!=null?manual.umidade:null), vento:(manual.vento!=null?manual.vento:null)};
  }
  if(!climaEstacao || ehLab) return null;
  var d=String(dataTexto||'');
  if(d && hojeISO && d!==hojeISO) return null;
  return climaEstacao;
}
function _janelaClimaDaTela(ap, clima, dataTexto){
  var manual=null; try{ manual=_aplCondLer(); }catch(e){}
  if(!manual && !document.getElementById('aeCond_temp')) manual=(ap&&ap.condicoes)||null;
  var hoje=''; try{ hoje=(typeof todayISO==='function')?todayISO():''; }catch(e){}
  var lab=false; try{ lab=isQuadraLab(curV); }catch(e){}
  return _janelaClimaEfetivo(ap, clima, dataTexto, hoje, manual, lab);
}
function janelaConfereHtml(study, ap, clima){
  var J=(typeof window!=='undefined')?window.JanelaCore:null;
  var jan=_janelaDoEstudo(study);
  if(!J||!jan) return '';
  function val(id){ var e=document.getElementById(id); return e?e.value:''; }
  var _dt=val('aeData') || (ap&&ap.data) || '';
  clima=_janelaClimaDaTela(ap, clima, _dt);
  var obs={
    bbch: val('aeBBCH') || (ap&&ap.bbch) || '',
    intervaloDias: _janelaIntervalo(study, ap, _dt),
    temp:(clima&&clima.temp), ur:(clima&&clima.umidade), vento:(clima&&clima.vento)
  };
  var r=J.verificar(_janelaParaConferir(jan, study, ap, _dt), obs);
  var cor = r.desvios.length ? ['#2a210c','#6b531b','#ffd98a']
          : (r.lacunas.length ? ['#101c26','#2b4c66','#a9d3f0']
                              : ['#0f1d14','#245a36','#9fe0b6']);
  var h='<div id="aeJanela" style="margin-bottom:12px;padding:10px;border-radius:10px;font-size:12px;line-height:1.5;'+
        'background:'+cor[0]+';border:1px solid '+cor[1]+';color:'+cor[2]+'">'+
        '<b>'+(r.desvios.length?'⚠ Fora da janela do protocolo':(r.lacunas.length?'ℹ Janela do protocolo':'✓ Dentro da janela do protocolo'))+'</b>'+
        '<div style="font-size:11px;opacity:.85;margin-top:2px">'+esc(J.resumo(jan))+'</div>';
  r.achados.forEach(function(a){ h+='<div style="margin-top:5px">• '+esc(a.texto)+'</div>'; });
  if(r.desvios.length){
    /* O desvio não impede salvar — pede motivo. Ensaio existe para sair do
       padrão; o que não pode é sair sem registro de por quê. */
    var jus=(ap&&ap.janela&&ap.janela.justificativa)||'';
    h+='<div style="margin-top:8px"><label style="display:block;font-size:10px;letter-spacing:.6px;text-transform:uppercase;opacity:.8;margin-bottom:3px">Por que fora da janela</label>'+
       '<textarea id="aeJanelaJus" rows="2" style="width:100%;box-sizing:border-box;padding:7px 8px;border-radius:8px;'+
       'border:1px solid '+cor[1]+';background:rgba(0,0,0,.25);color:inherit;font:inherit" '+
       'placeholder="ex.: chuva prevista para os 3 dias seguintes; aplicado com vento acima do previsto">'+esc(jus)+'</textarea></div>';
  }
  return h+'</div>';
}
/* O último clima obtido para esta tela. Guardado porque a conferência é
   refeita quando a pessoa muda o estádio, e nessa hora não há por que pedir o
   clima de novo — a rede pode nem existir. */
var _janelaCtx=null;
function _janelaAoMudar(){
  if(!_janelaCtx) return;
  try{ _janelaRepinta(_janelaCtx.study, _janelaCtx.ap, _janelaCtx.clima); }catch(e){}
}
/* Repinta só o bloco da janela — sem tocar no resto do formulário, que tem
   campos sendo digitados. */
function _janelaRepinta(study, ap, clima){
  _janelaCtx={study:study, ap:ap, clima:clima};
  var box=document.getElementById('aeJanela');
  var novo=janelaConfereHtml(study, ap, clima);
  if(!box){
    if(!novo) return;
    var alvo=document.getElementById('aeWeatherAlert');
    if(alvo && alvo.insertAdjacentHTML) alvo.insertAdjacentHTML('afterend', novo);
    return;
  }
  if(!novo){ box.remove(); return; }
  box.outerHTML=novo;
}
/* O que fica GRAVADO na aplicação. A conferência vira registro: quem audita
   depois precisa ver a janela que valia, o que ocorreu e o motivo — não só o
   resultado. */
function janelaRegistro(study, ap, clima){
  var J=(typeof window!=='undefined')?window.JanelaCore:null;
  var jan=_janelaDoEstudo(study);
  if(!J||!jan) return null;
  function val(id){ var e=document.getElementById(id); return e?e.value:''; }
  var _dt=val('aeData') || (ap&&ap.data) || '';
  clima=_janelaClimaDaTela(ap, clima, _dt);
  var obs={
    bbch: val('aeBBCH') || (ap&&ap.bbch) || '',
    intervaloDias: _janelaIntervalo(study, ap, _dt),
    temp:(clima&&clima.temp), ur:(clima&&clima.umidade), vento:(clima&&clima.vento)
  };
  var r=J.verificar(_janelaParaConferir(jan, study, ap, _dt), obs);
  var jusEl=document.getElementById('aeJanelaJus');
  return {
    janela:jan, observado:obs, dentro:r.dentro,
    desvios:r.desvios.map(function(a){ return {campo:a.campo, texto:a.texto}; }),
    lacunas:r.lacunas.map(function(a){ return {campo:a.campo, texto:a.texto}; }),
    justificativa:(jusEl?String(jusEl.value||'').trim():((ap&&ap.janela&&ap.janela.justificativa)||'')),
    conferidoEm:Date.now()
  };
}

function janelaCampoHtml(s){
  var J=(typeof window!=='undefined')?window.JanelaCore:null;
  var j=(s&&s.janela)||{};
  var res=(J&&J.resumo)?J.resumo(j):'';
  var h='<div class="se-field" style="margin-top:2px">'+
    '<div onclick="janelaToggle()" style="display:flex;justify-content:space-between;align-items:center;cursor:pointer;'+
    'padding:8px 10px;border:1px solid var(--border,#26322b);border-radius:9px;background:var(--surface-2,#0c1210)">'+
    '<span style="font-size:11.5px">'+(res
      ? ('<b style="color:var(--marca-tinta,#7fbf98)">Janela do protocolo:</b> '+esc(res))
      : '<span style="color:var(--gp-text-3,#8a948e)">Janela do protocolo — em que condições a aplicação deve acontecer <b>(opcional)</b></span>')+
    '</span><span style="font-size:11px;color:var(--gp-text-3,#8a948e);white-space:nowrap;margin-left:8px">'+
    (_janelaAberta?'▾ fechar':'✎ declarar')+'</span></div>';
  if(!_janelaAberta) return h+'</div>';
  /* A chave vem EXPLÍCITA. Derivá-la do id por manipulação de string
     funcionava e era o tipo de coisa que quebra em silêncio na primeira
     renomeação — o campo apareceria vazio sem ninguém entender por quê. */
  function um(rot,chave,un,ph){
    return '<div class="se-field"><label>'+esc(rot)+(un?(' ('+un+')'):'')+'</label>'+
      '<input type="text" inputmode="decimal" id="seJan_'+chave+'" value="'+
      esc(j[chave]!=null?j[chave]:'')+'" placeholder="'+esc(ph||'sem limite')+'"></div>';
  }
  function par(rot,cMin,cMax,un,ph1,ph2){
    return '<div class="se-row" style="margin-top:6px">'+
      um(rot+' — mínimo',cMin,un,ph1)+um(rot+' — máximo',cMax,un,ph2)+'</div>';
  }
  h+='<div style="border:1px solid var(--border,#26322b);border-top:0;border-radius:0 0 9px 9px;padding:9px 10px;margin-top:-1px">'+
     '<div style="font-size:11px;color:var(--gp-text-3,#8a948e);line-height:1.5;margin-bottom:4px">'+
     'Deixe em branco o que não quiser conferir. Na hora da aplicação o app compara o que aconteceu com o que está aqui — '+
     '<b>aponta, não impede</b>: sair da janela é decisão sua, e fica registrada com o motivo.</div>'+
     par('Estádio BBCH','bbchMin','bbchMax','','ex.: 61','ex.: 69')+
     par('Intervalo desde a anterior','intervaloMin','intervaloMax','dias','ex.: 14','ex.: 21')+
     par('Temperatura','tempMin','tempMax','°C','','ex.: 30')+
     par('Umidade relativa','urMin','urMax','%','ex.: 50','')+
     '<div class="se-row" style="margin-top:6px">'+um('Vento — máximo','ventoMax','km/h','ex.: 10')+
     '<div class="se-field"></div></div>'+
     '</div>';
  return h+'</div>';
}
/* Lê a janela da tela. Só existe quando algum campo foi preenchido. */
function janelaDaTela(){
  var J=(typeof window!=='undefined')?window.JanelaCore:null;
  if(!J) return {};
  function v(k){ var e=document.getElementById('seJan_'+k); return e?e.value:''; }
  var bruto={};
  ['bbchMin','bbchMax','intervaloMin','intervaloMax','tempMin','tempMax','urMin','urMax','ventoMax']
    .forEach(function(k){ bruto[k]=v(k); });
  return J.normalizar(bruto);
}

function renderStudyEditModal(){
  var s=workingStudy;
  var q=data[curV]||{};

  var h='<div class="se-head"><h3>'+((data[curV].estudos||[]).find(function(x){return x.id===s.id})?'Editar protocolo e execução':'Novo estudo')+'</h3><button class="se-x" onclick="closeStudyEditV2()" aria-label="Fechar formulário do estudo" title="Fechar">×</button></div>';
  if(typeof contextoDeCampo==='function') h+=contextoDeCampo(curV,s);


  var po=s.protocoloOrigem||{}, pm=s.protocolo||{};
  h+=_seWizardNav();
  h+='<div class="se-step'+(studyEditStep===1?' is-active':'')+'" data-step="1">';
  h+='<div style="margin:0 0 14px;padding:14px;border:1px solid rgba(52,209,120,.25);border-radius:14px;background:var(--gp-s1,#141816)">'+
    '<div style="font-size:13px;font-weight:850;color:var(--gp-green,#34d178)">Protocolo da planilha</div>'+
    '<div style="font-size:10px;color:var(--gp-text-3,#727c75);line-height:1.45;margin:3px 0 9px">Abra o modelo preenchido ou cole a planilha abaixo. O que for reconhecido entra no estudo.</div>'+
    '<div style="display:flex;gap:7px;flex-wrap:wrap"><button type="button" onclick="document.getElementById(\'protoFile\').click()" style="background:var(--gp-green-deep,#1d7a44);color:#fff;border:1px solid rgba(255,255,255,.10);border-radius:10px;padding:9px 14px;font-weight:750;cursor:pointer">Abrir .xls/.xlsx</button>'+
    '<input id="protoFile" type="file" accept=".xls,.xlsx,.xlsm" onchange="importStudyProtocolFile(this)" style="display:none">'+
    '<button type="button" onclick="var x=document.getElementById(\'protoPasteBox\');x.style.display=x.style.display===\'none\'?\'block\':\'none\'" style="background:var(--gp-s2,#1a1f1c);color:var(--gp-text-2,#a7b0aa);border:1px solid var(--gp-line-2,rgba(255,255,255,.16));border-radius:10px;padding:9px 14px;font-weight:750;cursor:pointer">Copiar e colar</button></div>'+
    '<div id="protoPasteBox" style="display:none;margin-top:9px"><textarea id="protoPaste" rows="5" placeholder="No Excel/Sheets: selecione tudo a partir de A1, copie e cole aqui." style="width:100%;box-sizing:border-box;background:var(--gp-s2,#0f1211);color:var(--gp-text,#e9ede9);border:1px solid var(--gp-line-2,rgba(255,255,255,.16));border-radius:11px;padding:8px;font:11px/1.4 ui-monospace,Menlo,monospace"></textarea><button type="button" onclick="importStudyProtocolPaste()" style="width:100%;margin-top:6px;background:var(--gp-green-deep,#1d7a44);color:#fff;border:1px solid rgba(255,255,255,.10);border-radius:10px;padding:10px;font-weight:800;cursor:pointer">Ler e preencher o estudo</button></div>'+
    (po.nome?'<div style="margin-top:9px;padding-top:8px;border-top:1px solid var(--gp-line,rgba(255,255,255,.09));font-size:10px;color:var(--gp-text-3,#727c75)"><b style="color:var(--gp-text,#e9ede9)">'+esc(po.nome)+'</b> · '+(pm.cultura?esc(pm.cultura):'cultura não informada')+(pm.cultivar?' · '+esc(pm.cultivar):'')+' · '+s.tratamentos.length+' tratamentos · '+s.avaliacoes.length+' avaliações<br><span style="color:var(--gp-text-3,#727c75)">A quadra e o mapa não são alterados pela importação.</span></div>':'')+
    '</div>';

  h+='<div class="se-field"><label>Código do estudo <span class="req">*</span></label>';
  /* O exemplo fixo "EST-2026-0847" parecia um código já preenchido, e o
     Continuar recusava. Agora o estudo novo vem com o próximo número livre do
     ano, editável. */
  var _codSug=_codigoEstudoSugerido();
  if(!String(s.codigo||'').trim() && !(data[curV].estudos||[]).some(function(x){return x.id===s.id;}) && _codSug) s.codigo=_codSug;
  h+='<input type="text" id="seCodigo" value="'+esc(s.codigo)+'" placeholder="'+esc(_codSug||'EST-AAAA-0001')+'" class="se-codigo-input"></div>';


  if(isQuadraLab(curV)){
    /* LABORATÓRIO ÚNICO: uma lista só de ensaios. O ensaio escolhido decide o
       método (mortalidade × crescimento/severidade); "Folha destacada" existe
       com inseto e com fungo, e a opção diz qual. */
    var _area=estudoLabTipo(curV,s);
    h+='<div class="se-field"><label>Tipo de estudo</label><select id="seTipoEstudo" onchange="seTrocarTipoLab(this.value)"><option value="">—</option>';
    var _achou=false;
    LAB_TIPO_OPCOES.forEach(function(o){
      var v=o[0]+'|'+o[1], on=(s.tipoEstudo===o[0] && (!o[1] || o[1]===_area || TIPO_LAB_AREA[o[0]]));
      if(on && _achou) on=false; if(on) _achou=true;
      h+='<option value="'+esc(v)+'"'+(on?' selected':'')+'>'+esc(o[2])+'</option>';
    });
    if(s.tipoEstudo && !_achou) h+='<option value="'+esc(s.tipoEstudo+'|')+'" selected>'+esc(s.tipoEstudo)+'</option>';
  }else{
  h+='<div class="se-field"><label>Tipo de estudo</label><select id="seTipoEstudo"><option value="">—</option>';
  /* Ensaio de bancada (placa, folha destacada, arena, planta inoculada) não é
     tipo de campo: no campo a lista fica só com o que se faz em parcela. */
  var _tipos=TIPOS_ESTUDO.filter(function(t){ return !TIPO_LAB_AREA[t] && t!=='Folha destacada'; });
  if(s.tipoEstudo && _tipos.indexOf(s.tipoEstudo)<0) _tipos.push(s.tipoEstudo);
  _tipos.forEach(function(t){ h+='<option value="'+esc(t)+'"'+(t===s.tipoEstudo?' selected':'')+'>'+esc(t)+'</option>'; });
  }
  h+='</select><div class="e-hint">Põe primeiro as variáveis desse tipo de ensaio ao tocar em "+ coluna" na avaliação.</div></div>';

  h+='<div class="se-field"><label>Descrição / objetivo</label>';
  var _labD=false; try{ _labD=isQuadraLab(curV); }catch(e){}
  h+='<textarea id="seDescricao" placeholder="'+(_labD?'Ex.: Mortalidade de lagarta-do-cartucho exposta a concentrações crescentes do produto em Torre de Potter':'Ex.: Avaliação de eficácia de fungicidas sistêmicos no controle de ferrugem asiática')+'" rows="3">'+esc(s.descricao)+'</textarea></div>';

  /* TAMANHO DA PARCELA — fica na etapa PROTOCOLO, e não junto das repetições.
     Até aqui ele só existia vindo da planilha do protocolo importada; quem
     cadastrava o estudo na mão não tinha onde digitar, e o croqui no mapa
     recusava desenhar dizendo "falta o tamanho da parcela no protocolo" —
     mandando preencher num lugar que não existia.
     Está aqui porque foi aqui que o usuário veio procurar, e porque é aqui que
     o dado mora (protocolo.tamanhoParcela). É o MESMO campo que a calculadora
     e a planilha leem: um valor só, uma verdade só. */
  var _pDim=(typeof _parseParcelaDim==='function')?_parseParcelaDim((s.protocolo||{}).tamanhoParcela):null;
  /* Na bancada a parcela é o pote (descrito na arena): o campo fica no DOM,
     escondido, porque a sincronização do cadastro conta com ele — e assim o que
     já veio de uma planilha não se perde. */
  h+='<div class="se-field"'+(_labD?' style="display:none"':'')+'><label>Tamanho da parcela</label>'+
     '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">'+
     '<input type="text" inputmode="decimal" id="seParcelaComp" value="'+(_pDim?String(_pDim.comprimento).replace('.',','):'')+'" placeholder="comprimento" style="width:110px">'+
     '<span style="color:var(--gp-text-3,#8aa88a)">×</span>'+
     '<input type="text" inputmode="decimal" id="seParcelaLarg" value="'+(_pDim?String(_pDim.largura).replace('.',','):'')+'" placeholder="largura" style="width:110px">'+
     '<span style="color:var(--gp-text-3,#8aa88a)">m</span></div>'+
     '<div class="e-hint">O maior valor é o comprimento, no sentido do plantio.</div></div>';
  h+='</div><div class="se-step'+(studyEditStep===2?' is-active':'')+'" data-step="2">';
  var _execLoc=_studyPanelLocal(curV);
  h+='<div class="se-section-title">Primeira execução</div><div class="e-hint" style="margin:-2px 0 12px;padding:9px 10px;border:1px solid var(--gp-line,rgba(255,255,255,.09));border-radius:9px">Este protocolo será executado em <b>'+esc(_execLoc.nome)+'</b> · <b>'+esc(quadraNome(curV))+'</b>. Os campos abaixo caracterizam esta execução; o protocolo permanece identificado separadamente na etapa 1.</div>';

  /* IDENTIFICAÇÃO — o que aparece no rodapé de toda figura do relatório.
     Isto morava só na prancha, e ele redigitava a cada folha. É do ESTUDO:
     cultura, variedade e plantio vêm prontos da quadra e ficam editáveis (nem
     toda quadra tem tudo preenchido); alvo e nome científico não existem em
     lugar nenhum e passam a existir aqui. O que for salvo aqui é o que a
     prancha usa — lá sobra só o título da figura. */
  var _q0 = data[curV] || {};
  h+='<div class="se-section-title">Identificação (vai no rodapé das figuras)</div>';
  h+='<div class="se-row">';
  var _labI=false, _labT=''; try{ _labI=isQuadraLab(curV); _labT=estudoLabTipo(curV,s)||''; }catch(e){}
  /* O catálogo de alvos (alvos-catalogo.js) já sabe o binômio: o campo sugere
     pelo nome usado no campo e escolher um preenche o nome científico. */
  var _alvDl=''; try{ if(typeof window.alvosBuscar==='function'){ var _cAl=s.cultura||_q0.cultura||''; var _ch=window.alvosCultura&&window.alvosCultura(_cAl); var _base=_ch?window.ALVOS_POR_CULTURA[_ch]:window.ALVOS_TODOS; _alvDl='<datalist id="seAlvoDl">'+(_base||[]).slice(0,300).map(function(a){ return '<option value="'+esc(a.comum)+'">'+esc(a.cientifico)+'</option>'; }).join('')+'</datalist>'; } }catch(e){}
  h+='<div class="se-field"><label>Alvo</label><input type="text" id="seAlvo" list="seAlvoDl" oninput="seAlvoCatalogo()" onchange="seAlvoCatalogo()" value="'+esc(s.alvo||'')+'" placeholder="'+(_labI?(_labT==='Fitopatologia'?'Mofo-branco':'Lagarta-do-cartucho'):'Ferrugem asiática')+'">'+_alvDl+'</div>';
  h+='<div class="se-field"><label>Nome científico <span style="opacity:.6">itálico na figura</span></label><input type="text" id="seAlvoSci" value="'+esc(s.alvoSci||'')+'" placeholder="'+(_labI?(_labT==='Fitopatologia'?'Sclerotinia sclerotiorum':'Spodoptera frugiperda'):'Phakopsora pachyrhizi')+'"></div>';
  h+='</div>';
  h+='<div class="se-row">';
  h+='<div class="se-field"><label>Cultura</label><input type="text" id="seCultura" value="'+esc(s.cultura||'')+'" placeholder="'+esc(_q0.cultura||'Soja')+'"></div>';
  h+='<div class="se-field"><label>Variedade</label><input type="text" id="seVariedade" value="'+esc(s.variedade||'')+'" placeholder="'+esc(_q0.cultivar||'BMX Potência RR')+'"></div>';
  /* Plantio não existe na bancada; escondido (não removido) pelo mesmo motivo do tamanho da parcela. */
  h+='<div class="se-field"'+(_labI?' style="display:none"':'')+'><label>Plantio</label><input type="date" id="sePlantio" value="'+esc(_plantioISO(s.plantio))+'"></div>';
  h+='</div>';
  h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">'+
     /* Os três já chegam preenchidos com o que está na quadra; "em branco"
        descrevia uma tela que a pessoa não via. */
     ((_q0.cultura||_q0.cultivar||_q0.plantio)?('Vem da quadra ('+[_q0.cultura,_q0.cultivar,(_q0.plantio?isoToBR(_plantioISO(_q0.plantio)):'')].filter(Boolean).join(' · ')+'). Mude só se este estudo for diferente.'):'Vazio, a figura usa o que estiver na quadra.')+'</div>';

  /* §7-bis. Na bancada isto não existe: o momento do tratamento é o "Dia do
     tratamento" logo abaixo, e deixar os dois no mesmo formulário criava duas
     noções concorrentes de quando o tratamento aconteceu. Os campos somem em vez
     de virem vazios — saveStudyV2 lê com if(x), então some é preserva. */
  if(isQuadraLab(curV)){
    h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">Bancada: o momento do tratamento é o <b>Dia do tratamento</b>, na programação de avaliações abaixo. Não há série de aplicações com intervalo em dias.</div>';
  }else{
    h+='<div class="se-row">';
    h+='<div class="se-field"><label>1ª aplicação</label><input type="date" id="seDataInicio" value="'+esc(s.dataInicio)+'"></div>';
    h+='<div class="se-field"><label>Nº aplicações</label><input type="number" inputmode="numeric" id="seNumAp" value="'+s.numAplicacoes+'" min="1" max="20"></div>';
    h+='<div class="se-field"><label>Intervalo (dias)</label><input type="number" inputmode="numeric" id="seIntervalo" value="'+s.intervaloDias+'" min="0" max="90"></div>';
    h+='</div>';
    h+='<div class="se-feriados" id="seAplFeriados" data-ini="seDataInicio" data-int="seIntervalo" data-num="seNumAp" data-tipo="Aplicação">'+_seFeriadosTexto(s.dataInicio,s.intervaloDias,s.numAplicacoes,'Aplicação')+'</div>';
    h+=janelaCampoHtml(s);
  }
  h+='</div><div class="se-step'+(studyEditStep===4?' is-active':'')+'" data-step="4">';

  /* Quadra de laboratório troca "Preparo de calda" por "Preparo no laboratório":
     os mesmos valores que a calculadora de diluição vai precisar. Em quadra de
     campo nada muda. */
  if(isQuadraLab(curV)){
    var _fo=s.labFonteTipo||'gL';
    /* Grânulo não se dilui: pesa-se por pote (mg e nº de pellets saem da arena,
       logo abaixo). Volume, fonte e solução-mãe ali eram perguntas sem uso. */
    var _gran=(s.metodoAplicacao==='granulado');
    if(!_gran){
    h+='<div class="se-section-title">Preparo no laboratório</div>';
    h+='<div class="se-row">';
    h+='<div class="se-field"><label>'+(s.tipoEstudo==='Fungo in vitro'?'Volume de meio (mL)':'Volume do pote (mL)')+'</label><input type="text" inputmode="decimal" id="seLabVol" value="'+(s.labVolumeMl||50)+'"></div>';
    h+='<div class="se-field"><label>Fonte do produto</label><select id="seLabFonte">'+
      ['gL','gkg','mae','puro'].map(function(k){
        var rot={gL:'Rótulo (g/L)',gkg:'Rótulo (g/kg)',mae:'Solução-mãe (ppm)',puro:'Reagente puro (100%)'}[k];
        return '<option value="'+k+'"'+(k===_fo?' selected':'')+'>'+rot+'</option>';
      }).join('')+'</select></div>';
    h+='<div class="se-field"><label>Valor da fonte</label><input type="text" id="seLabFonteValor" value="'+esc(s.labFonteValor==null?'':String(s.labFonteValor))+'" placeholder="ex.: 340" inputmode="decimal"'+(_fo==='puro'?' disabled':'')+'></div>';
    h+='</div>';
    h+='<div class="se-row">';
    h+='<div class="se-field"><label>Pureza (%) <span style="opacity:.6">opcional</span></label><input type="text" id="seLabPureza" value="'+esc(s.labPureza==null?'':String(s.labPureza))+'" placeholder="100" inputmode="decimal"></div>';
    h+='<div class="se-field"><label>Densidade (g/mL) <span style="opacity:.6">opcional</span></label><input type="text" id="seLabDens" value="'+esc(s.labDensidade==null?'':String(s.labDensidade))+'" placeholder="1,00" inputmode="decimal"></div>';
    h+='</div>';
    h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">Já vêm prontos na calculadora de laboratório deste estudo. '+(s.tipoEstudo==='Fungo in vitro'?'Volume de meio que recebe o produto antes de verter nas placas.':'O volume do pote costuma ser o do falcon (50 mL).')+' Densidade é obrigatória quando a fonte é g/kg.</div>';
    }
    /* Bioensaio de bancada: o protocolo (Torre de Potter ou placa) é escrito aqui,
       uma vez. A placa não tem arena de pote — a unidade é a própria placa. */
    var _bioM='';
    try{ _bioM=bioensaioMetodo(s,curV); h+=bioensaioEditorHtml(s); }catch(e){}
    if(_bioM!=='placa') h+=arenaEditorHtml(s);
  }else{
    h+='<div class="se-section-title">Preparo de calda</div>';
    h+='<div class="se-row">';
    h+='<div class="se-field"><label>Volume morto (mL)</label><input type="text" inputmode="decimal" id="seVolMorto" value="'+(s.volumeMorto||0)+'"></div>';
    h+='<div class="se-field"><label>Nº de frascos / preparo</label><input type="number" inputmode="numeric" id="seNumFrascos" value="'+(s.numFrascos||1)+'" min="1" step="1"></div>';
    /* O campo aceita a UNIDADE, e não só o número. Ele fica ao lado de "Volume
       morto (mL)", e digitar 200 pensando na unidade do vizinho é o erro natural —
       aconteceu, e virou "frasco 200 L" num preparo de 62 mL. Número puro continua
       significando litros, para não mudar nenhum estudo já cadastrado; quem
       escrever "200 mL" é entendido. E a dica embaixo diz o que foi entendido,
       porque um campo que interpreta sem mostrar o resultado troca uma armadilha
       por outra. */
    /* A unidade virou um seletor ao lado do número: com mL pré-escolhido para
       costal e bancada, "2000" é 2 L, e não 2000 L (achado de uso, 09/12/2026). */
    var _capU=_capFrascoUnidadeInicial(s, curV), _capLimR=_capFrascoLimiteL(s, curV);
    /* Linha própria: espremido em um terço da linha, o número não aparecia. */
    h+='</div><div class="se-row">';
    h+='<div class="se-field"><label>Capacidade do frasco</label><div style="display:flex;gap:6px;max-width:260px">'+
       '<input type="text" inputmode="decimal" id="seCapFrasco" placeholder="0 = não conferir" value="'+esc(_capFrascoNumero(s.capacidadeFrasco,_capU))+'" oninput="_seCapDica()" style="flex:1;min-width:0">'+
       '<select id="seCapUnid" onchange="_seCapDica()" style="width:76px" aria-label="Unidade da capacidade do frasco">'+
       ['mL','L'].map(function(u){ return '<option value="'+u+'"'+(u===_capU?' selected':'')+'>'+u+'</option>'; }).join('')+
       '</select></div><div class="e-hint" id="seCapDica" style="margin:2px 0 0">'+
       /* Estudo antigo com valor acima do que cabe no equipamento: o aviso já
          aparece ao abrir, não só depois de mexer no campo. */
       (s.capacidadeFrasco>_capLimR?'Gravado: <b>'+esc(String(s.capacidadeFrasco).replace('.',','))+' L</b> — <b style="color:var(--ag-warn,#b7791f)">acima de '+esc(String(_capLimR))+' L para este método: confira a unidade</b>':'')+
       '</div></div>';
    h+='</div>';
    h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">Já vêm prontos na calculadora de aplicação deste estudo. Volume morto = calda que sobra no equipamento. Capacidade 0 = não conferir se a calda cabe nos frascos.</div>';
  }

  h+='<div class="se-section-title">Avaliações (programação)</div>';
  /* CAMPO conta em dias e o intervalo é regular. BANCADA conta em HORAS e os
     momentos não são regulares — 2, 12, 24, 48, 72 h. Forçar "a cada X" ali
     obrigava a digitar avaliação por avaliação, e sem o momento declarado duas
     leituras do mesmo dia se engoliam. */
  /* Bioensaio: a contagem e os momentos têm padrão de método — a Torre de Potter
     lê em horas (24, 48, 72 h); a placa, em dias, até a testemunha chegar à borda. */
  var _bioMA=''; try{ _bioMA=bioensaioMetodo(s,curV); }catch(e){}
  var _emH=(s.avalUnidade==='horas')||(!s.avalUnidade && _bioMA==='potter'), _lab=isQuadraLab(curV);
  /* A sugestão segue a unidade escolhida: "Momentos (dias)" com "24, 48, 72"
     (que são horas) induzia a programar leituras para daqui a 72 dias. */
  var _momSug=_emH?((_bioMA==='potter')?'24, 48, 72':''):(_bioMA==='placa'?'1, 2, 3, 4, 5, 6, 7':(_bioMA==='potter'?'1, 2, 3':''));
  if(_lab){
    h+='<div class="se-field"><label>Contagem do tempo</label><select id="seAvalUnid" onchange="_seTrocaContagem()">'+
       '<option value="horas"'+(_emH?' selected':'')+'>Horas após o tratamento (HAT)</option>'+
       '<option value="dias"'+(_emH?'':' selected')+'>Dias após o tratamento (DAT)</option>'+
       '</select></div>';
  }
  h+='<div class="se-row">';
  h+='<div class="se-field"><label>'+(_lab?'Dia do tratamento':'1ª avaliação')+'</label><input type="date" id="seAvalInicio" value="'+esc(s.avalInicio||'')+'"></div>';
  if(_lab){
    /* Bancada programa por LISTA, nas duas unidades: em horas os momentos são
       2, 12, 24, 36, 72; em dias são DAT 1, DAT 3, DAT 7 — também irregulares.
       A grade "a cada X" é do campo e não descreve nem um nem outro. */
    h+='<div class="se-field"><label>Hora zero</label><input type="time" id="seAvalHora0" value="'+esc(s.avalHora0||'')+'" placeholder="08:00"></div>';
    h+='<div class="se-field"><label>Momentos ('+(_emH?'h':'dias')+')</label><input type="text" id="seAvalMom" value="'+esc(s.avalMomentos||'')+'" placeholder="'+(_momSug||(_emH?'2, 12, 24, 36, 72':'1, 3, 7'))+'" inputmode="decimal">'+
       ((_momSug&&!s.avalMomentos)?'<button type="button" class="btn-sm" style="margin-top:4px" onclick="var e=document.getElementById(\'seAvalMom\');if(e)e.value=\''+_momSug+'\'">usar '+_momSug+(_emH?' h':' dias')+'</button>':'')+'</div>';
  }else{
    h+='<div class="se-field"><label>A cada (dias)</label><input type="number" inputmode="numeric" id="seAvalInt" value="'+(s.avalIntervalo||7)+'" min="1" max="120"></div>';
    h+='<div class="se-field"><label>Nº avaliações</label><input type="number" inputmode="numeric" id="seAvalNum" value="'+(s.avalNum||0)+'" min="0" max="40"></div>';
  }
  h+='</div>';
  if(!_lab) h+='<div class="se-feriados" id="seAvalFeriados" data-ini="seAvalInicio" data-int="seAvalInt" data-num="seAvalNum" data-tipo="Avaliação">'+_seFeriadosTexto(s.avalInicio,s.avalIntervalo||7,s.avalNum||0,'Avaliação')+'</div>';
  h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">'+(_lab
     ? 'Separados por vírgula — ex.: '+(_emH?'2, 24, 48':'1, 3, 7')+'. Cada momento vira uma avaliação com data e hora. Para misturar unidades, use o sufixo: <b>2h, 1d, 3d</b> (meia hora: 0.5h).'
     : 'Ex.: de 7 em 7, 6 avaliações → o app cria as datas (aparecem na agenda e no estudo). Nº = 0 não gera. Cada data fica editável depois. Se em branco, usa a data da 1ª aplicação.')+'</div>';

  /* Como a dose é definida. Só o laboratório pode ser em ppm — ensaio de campo
     é sempre dose por área. A unidade escolhida é o padrão de quem não escrever
     a unidade na dose, e é ela que sai impressa no rótulo do gráfico e da tabela. */
  var _dm=(s.doseModo==='ppm')?'ppm':'campo';
  if(!isQuadraLab(curV)) _dm='campo';
  /* Placa in vitro: o produto vai no meio de cultura, a dose É a concentração.
     "Dose de campo (por área)" com L/ha não tem o que dizer ali. */
  var _placaVitro=isQuadraLab(curV) && s.tipoEstudo==='Fungo in vitro';
  if(_placaVitro) _dm='ppm';
  h+='</div><div class="se-step'+(studyEditStep===3?' is-active':'')+'" data-step="3">';
  h+='<div class="se-section-title">Dose dos tratamentos</div>';
  h+='<div class="se-row">';
  if(_placaVitro){
    h+='<div class="se-field"><label>Como a dose é definida</label><input type="hidden" id="seDoseModo" value="ppm"><div class="e-hint" style="margin-top:6px">Concentração no meio de cultura (ppm).</div></div>';
  }else if(isQuadraLab(curV)){
    h+='<div class="se-field"><label>Como a dose é definida</label><select id="seDoseModo" onchange="_seDoseModoSync()">'+
      '<option value="campo"'+(_dm==='campo'?' selected':'')+'>Dose de campo (por área)</option>'+
      '<option value="ppm"'+(_dm==='ppm'?' selected':'')+'>Concentração (ppm)</option>'+
      '</select></div>';
  }
  /* "Não declarada" é opção de verdade, e é o padrão de estudo novo. Antes a
     lista começava em L/ha e o estudo saía declarando uma unidade que ninguém
     escolheu. Quem não escolhe fica sem — e a calculadora pergunta na hora. */
  var _du=(typeof doseUnidadeDeclarada==='function')?doseUnidadeDeclarada(s):(s.doseUnidade||'');
  h+='<div class="se-field" id="seDoseUnidWrap"'+(_dm==='ppm'?' style="display:none"':'')+'><label>Unidade da dose</label><select id="seDoseUnid">'+
    '<option value=""'+(_du?'':' selected')+'>— não declarada —</option>'+
    doseUnidades().map(function(u){
      return '<option value="'+u+'"'+(u===_du?' selected':'')+'>'+u+'</option>';
    }).join('')+'</select></div>';
  h+='</div>';
  h+='<div id="seDoseUnidDica" style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px'+(_dm==='ppm'?';display:none':'')+'">Vale para os tratamentos sem unidade própria. Cada um pode ter a sua, ao lado da dose.</div>';
  if(_dm!=='ppm' && typeof doseUnidadePendente==='function' && doseUnidadePendente(s)){
    h+='<div class="se-warn" style="font-size:11px;margin:-4px 0 8px;color:var(--ag-warn,#d08a3a)">⚠ Há dose sem unidade. Até declarar, o gráfico sai sem unidade e a calculadora não prepara.</div>';
  }

  /* Desenho experimental. Em faixas cada tratamento ocupa uma área própria,
     possivelmente em outra quadra — e aí a "repetição" passa a ser o trecho. */
  /* §7-bis. Faixa é arranjo de TERRENO: o aviso inteiro fala de solo, declive e
     bordadura. Não existe faixa numa bancada, então nem a pergunta se faz. */
  var _des=(s.desenho==='dic')?'dic':(isQuadraLab(curV)?'dbc':(['faixas','dql','subdividida'].indexOf(s.desenho)>=0?s.desenho:'dbc'));
  if(!isQuadraLab(curV)){
  h+='<div class="se-section-title">Desenho do ensaio</div>';
  h+='<div class="se-field"><label>Como os tratamentos estão no campo</label><select id="seDesenho" onchange="_seDesenhoSync()">'+
     '<option value="dbc"'+(_des==='dbc'?' selected':'')+'>Blocos ao acaso (DBC), tudo nesta quadra</option>'+
     '<option value="dic"'+(_des==='dic'?' selected':'')+'>Inteiramente casualizado (DIC), área homogênea</option>'+
     '<option value="dql"'+(_des==='dql'?' selected':'')+'>Quadrado latino (DQL), controle em linha e coluna</option>'+
     '<option value="subdividida"'+(_des==='subdividida'?' selected':'')+'>Parcelas subdivididas em blocos</option>'+
     '<option value="faixas"'+(_des==='faixas'?' selected':'')+'>Faixas — cada tratamento numa área/quadra</option>'+
     '</select></div>';
  h+='<div id="seDqlWrap" class="e-hint"'+(_des==='dql'?'':' style="display:none"')+' style="margin:-2px 0 8px">'+
     'Cada tratamento entra uma vez em cada linha e uma vez em cada coluna: o número de repetições acompanha o de tratamentos (3 a 12). O sorteio e o croqui seguem o quadrado.</div>';
  var _fsE=s.fatoresSub||{};
  h+='<div id="seSubWrap"'+(_des==='subdividida'?'':' style="display:none"')+'>'+
     '<div class="e-hint" style="margin:-2px 0 6px">O fator da parcela principal é sorteado dentro de cada bloco; o da subparcela, dentro de cada parcela principal. Em cada tratamento abaixo, informe o nível de cada fator.</div>'+
     '<div style="display:flex;gap:6px;margin-bottom:8px">'+
     '<div class="se-field" style="flex:1"><label>Parcela principal</label><input type="text" id="seSubA" placeholder="ex.: Cultivar" value="'+esc(_fsE.a&&_fsE.a!=='Parcela principal'?_fsE.a:'')+'"></div>'+
     '<div class="se-field" style="flex:1"><label>Subparcela</label><input type="text" id="seSubB" placeholder="ex.: Fungicida" value="'+esc(_fsE.b&&_fsE.b!=='Subparcela'?_fsE.b:'')+'"></div>'+
     '</div></div>';
  if(_des==='dql'||_des==='subdividida'){
    var _pendD=delineamentoPendencia(s);
    if(_pendD) h+='<div class="se-warn" style="font-size:11px;margin:-2px 0 8px;color:var(--ag-warn,#d08a3a)">⚠ '+esc(_pendD)+'</div>';
  }
  h+='<div id="seFaixasWrap"'+(_des==='faixas'?'':' style="display:none"')+'>';
  h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);line-height:1.55;margin:2px 0 8px;padding:8px 10px;border-radius:9px;background:var(--ag-warn-bg,#2a210c);border:1px solid var(--ag-warn-line,#6b531b);color:var(--ag-warn,#ffd98a)">'+
     '<b>Em faixas, cada tratamento aparece uma vez só.</b> Medir vários pontos na mesma faixa não cria repetições: são medidas do mesmo pedaço de terra.<br><br>'+
     'Os <b>trechos são subamostras</b>: ajudam a descrever cada faixa, mas não replicam o tratamento.<br><br>'+
     'O app entrega médias e diferenças descritivas. Para testar tratamentos, planeje unidades independentes e randomizadas em cada bloco.</div>';
  /* Agrupado por LOCAL. Nome de quadra repete entre locais de propósito — existe
     A1 em Iracemápolis e A1 em Anápolis —, então lista plana de nomes é ambígua:
     duas linhas "A1" e nenhuma pista de qual é qual. O local ativo vem primeiro,
     que é de onde sai quase todo estudo. */
  var _qOpts=_seQuadrasPorLocal();
  h+='<div id="seFaixasLista"></div>';
  h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:4px 0 8px">A quadra de cada tratamento é onde ele foi aplicado. A área serve para o relatório — não entra na estatística de severidade e mortalidade, que são proporções.</div>';
  h+='</div>';
  window._seQuadraOpts=_qOpts;
  }else{
    window._seQuadraOpts=[];
    /* Bancada: todo estudo nascia DBC. Com potes que rodam na bancada sob
       condição controlada, o DIC costuma ser o delineamento do protocolo (uso 2, #51). */
    h+='<div class="se-section-title">Delineamento</div>';
    h+='<div class="se-field"><label>Como '+((typeof estudoLabTipo==='function'&&estudoLabTipo(curV,s)==='Fitopatologia')?(s.tipoEstudo==='Fungo in vitro'?'as placas são casualizadas':'as unidades são casualizadas'):'os potes são casualizados')+'</label><select id="seDesenho" onchange="_seDesenhoSync()">'+
       '<option value="dbc"'+(_des!=='dic'?' selected':'')+'>Blocos ao acaso (DBC) — cada repetição é um bloco</option>'+
       '<option value="dic"'+(_des==='dic'?' selected':'')+'>Inteiramente casualizado (DIC) — sem blocos</option>'+
       '</select><div class="e-hint">A análise segue o que estiver aqui: no DIC o motor não desconta efeito de bloco.</div></div>';
  }

  h+='<div class="se-section-title">Tratamentos</div>';
  var _lblRep=(_des==='faixas')?'Trechos por faixa (subamostras)':'Repetições por tratamento';
  h+='<div class="se-field"><label id="seRepsLbl">'+_lblRep+'</label><input type="number" inputmode="numeric" id="seReps" value="'+s.numRepeticoes+'" min="1" max="10" style="width:80px"></div>';
  h+='<div class="se-field"><label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;color:var(--gp-text-2,#c8d8c8);font-size:13px"><input type="checkbox" id="seRandomizado" '+(s.randomizado?'checked':'')+' style="width:auto"> Estudo randomizado</label><div class="e-hint">Usa automaticamente a ordem randomizada de parcelas para o número de tratamentos e repetições deste protocolo.</div></div>';

  /* §7.2 — MÉTODO DE APLICAÇÃO.
     Uma linha quando o estudo é de uma máquina só, que é o caso normal. A chave
     "métodos diferentes por tratamento" é a DECLARAÇÃO do override: sem ela, os
     selects por tratamento nem existem, e um método guardado numa edição anterior
     não volta a valer sozinho.
     Na bancada não há escolha nenhuma — Torre de Potter é o único método, então
     vira frase e não campo. */
  var _mets=aplicMetodosDe(curV), _metStudy=studyMetodo(s, curV);
  /* Fitopatologia não usa grânulo em arena; e no fungo in vitro o produto vai
     no meio de cultura — Torre de Potter ali era opção sem sentido. */
  var _fito=(typeof estudoLabTipo==='function'&&estudoLabTipo(curV,s)==='Fitopatologia');
  if(_fito) _mets=_mets.filter(function(k){ return k!=='granulado'; });
  h+='<div class="se-section-title">Método de aplicação</div>';
  if(_fito && s.tipoEstudo==='Fungo in vitro'){
    h+='<div class="e-hint" style="margin:2px 0 9px">Placa: o produto vai misturado no meio de cultura (meio envenenado).</div>';
  }else if(_mets.length===1){
    h+='<div class="e-hint" style="margin:2px 0 9px">Bancada: <b>'+esc(APLIC_METODOS[_mets[0]])+'</b>.</div>';
  }else{
    h+='<div class="se-field"><label>Como o estudo é aplicado</label><select id="seMetodo" onchange="_seMetodoSync()">'+
       _mets.map(function(k){ return '<option value="'+esc(k)+'"'+(k===_metStudy?' selected':'')+'>'+esc(APLIC_METODOS[k])+'</option>'; }).join('')+
       '</select></div>';
    if(!isQuadraLab(curV)) h+='<div class="se-field"><label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;color:var(--gp-text-2,#c8d8c8);font-size:13px"><input type="checkbox" id="seMetodoPorTrat" '+(s.metodoPorTratamento?'checked':'')+' onchange="_seMetodoSync()" style="width:auto"> Métodos diferentes por tratamento</label>'+
       '<div class="e-hint">Ligue só quando for verdade — ex.: T1 e T2 de drone, T3 de trator no mesmo estudo. Desligado, todos usam o método acima e a tela não repete o rótulo em cada tratamento.</div></div>';
  }

  h+='<div class="e-hint" style="margin:2px 0 9px">Marque <b>Testemunha</b> nos controles. A primeira marcada, a sem aplicação, é a base do % de controle'+(isQuadraLab(curV)?'':' e da AUDPC')+'.</div>';
  h+='<div id="seTratList">';
  if(s.tratamentos.length===0){
    h+='<div class="se-empty">Nenhum tratamento. Toque em + para adicionar.</div>';
  }else{
    s.tratamentos.forEach(function(t,i){
      h+='<div class="se-trat" data-idx="'+i+'">';
      h+='<div class="se-trat-head"><span class="se-trat-id">'+esc(t.id)+'</span><button class="se-trat-del" onclick="removeTrat('+i+')">×</button></div>';
      /* Parcela subdividida: o tratamento é a combinação de um nível da
         parcela principal com um da subparcela. */
      if(s.desenho==='subdividida'){
        var _fs=s.fatoresSub||{};
        h+='<div style="display:flex;gap:6px;margin-bottom:6px">'+
           '<input type="text" data-f="nivelA" placeholder="'+esc(_fs.a||'Parcela principal')+'" title="Nível de '+esc(_fs.a||'Parcela principal')+'" value="'+esc(t.nivelA||'')+'" style="flex:1;min-width:0">'+
           '<input type="text" data-f="nivelB" placeholder="'+esc(_fs.b||'Subparcela')+'" title="Nível de '+esc(_fs.b||'Subparcela')+'" value="'+esc(t.nivelB||'')+'" style="flex:1;min-width:0">'+
           '</div>';
      }
      /* O produto vira SELETOR do banco, com o texto livre continuando disponível.
         Trocar o texto por um seletor obrigatório travaria quem tem o item na mão e
         ainda não o cadastrou — e travar quem está com pressa é como se ensina a
         contornar o cadastro. */
      var _cps=tratComponentes(t);
      var _itSel=tratItem(t);
      h+='<div style="display:flex;gap:6px;align-items:stretch">'+
         '<select data-f="__item" style="flex:1;min-width:0" onchange="seTratItem('+i+',this.value)"'+(_cps.length?' disabled title="A identidade agora está em cada componente da receita"':'')+'>'+
         '<option value="">— produto por texto livre —</option>'+
         itensLista().map(function(x){
           return '<option value="'+esc(x.id)+'"'+(_itSel&&_itSel.id===x.id?' selected':'')+'>'+esc(x.nome||x.id)+(x.codigo?(' · '+esc(x.codigo)):'')+'</option>';
         }).join('')+
         '</select>'+
         '<button type="button" class="btn-sm" style="flex:0 0 auto" onclick="abrirItens()" title="Abrir o banco de itens">'+ic('archive',16)+'</button>'+
         '</div>';
      h+='<input type="text" placeholder="Produto" data-f="produto" value="'+esc(t.produto)+'"'+((_itSel||_cps.length)?' readonly style="opacity:.7"':'')+'>';
      if(_itSel){
        var _dsc=itemDosesPara(_itSel.id, studyCultura(s,data[curV]||{}), '');
        if(_dsc.length){
          h+='<select data-f="__dose" onchange="seTratDose('+i+',this.value)"><option value="">— escolher dose cadastrada —</option>'+
             _dsc.map(function(d){ return '<option value="'+esc(d.id)+'"'+((t.doseRef&&t.doseRef.doseId===d.id)?' selected':'')+'>'+esc(doseTexto(d))+' · '+esc(doseOrigemRotulo(d.origem))+'</option>'; }).join('')+
             '</select>';
        }
        var _lts=itemLotes(_itSel.id).filter(function(l){ return l&&
          (itemLoteSaldo(l)>0 || (t.loteRef&&t.loteRef.loteId===l.id)); });
        if(_lts.length){
          h+='<select data-f="__lote" onchange="seTratLote('+i+',this.value)"><option value="">— lote físico (opcional) —</option>'+
             _lts.map(function(l){ var sl=itemLoteSaldo(l); return '<option value="'+esc(l.id)+'"'+
               ((t.loteRef&&t.loteRef.loteId===l.id)?' selected':'')+'>'+esc(l.codigo)+' · saldo '+
               esc(String(sl).replace('.',','))+' '+esc(l.unidade||'')+(sl<=0?' · esgotado':'')+'</option>'; }).join('')+
             '</select>';
        }
        if(t.doseRef) h+='<div class="e-hint" style="margin:2px 0 0">Dose de: <b>'+esc(doseOrigemRotulo(t.doseRef.origem))+'</b>'+(t.doseRef.documento?(' · '+esc(t.doseRef.documento)):'')+'</div>';
        /* Equivalente em i.a.: duas formulações a 1 L/ha não são a mesma dose se uma
           tem 250 g/L e a outra 500. */
        var _ia=null; try{ _ia=tratEquivalenteIA(t,s); }catch(e){}
        if(_ia) h+='<div class="e-hint" style="margin:2px 0 0">Equivalente: <b>'+esc(tratEquivalenteIATexto(_ia))+'</b>'+
          (_ia.parcial?' <span style="color:var(--ag-warn,#fbbf24)">· um dos ativos não pôde ser convertido</span>':'')+'</div>';
        /* Dose fora da bula não bloqueia — ensaio experimental existe para isso — mas
           PEDE a justificativa, e o campo fica ali mesmo, não escondido em obs. */
        if(tratDoseForaDaBula(t,s)){
          h+='<div class="calc-warn">⚠ Dose fora da faixa registrada — uso experimental.</div>'+
             '<input type="text" data-f="justificativaDose" placeholder="Por que esta dose? (obrigatório para dose fora da bula)" value="'+esc(t.justificativaDose||'')+'"'+
             (t.justificativaDose?'':' style="border-color:var(--ag-warn-line,#6b531b)"')+'>';
        }
      }
      /* Unidade POR TRATAMENTO ao lado da dose (receita estruturada já tem a
         sua em cada componente; ppm é concentração, não dose por área). */
      var _uSel=(_cps.length||_dm==='ppm')?'':_seTratUnidadeSelect(i,t,s);
      h+='<div style="display:flex;gap:6px"><input type="text" placeholder="Dose" data-f="dose" value="'+esc(t.dose)+'" style="flex:1;min-width:0;'+(_cps.length?'opacity:.7':'')+'"'+(_cps.length?' readonly title="Edite a dose em cada componente abaixo"':(_uSel?' onchange="seTratDoseDigitada(this)"':''))+'>'+_uSel+'<input type="text" placeholder="V. Calda" data-f="volume" value="'+esc(t.volume)+'" style="flex:1;min-width:0"></div>';
      /* Veículo = o que COMPLETA a calda, e que raramente é água em ensaio de
         drone: metade dos tratamentos fecha o volume com óleo de soja. Vazio
         continua significando água, então nada muda em estudo antigo. */
      h+='<input type="text" placeholder="Veículo — completa a calda (vazio = Água)" data-f="veiculo" list="seVeiculos" value="'+esc(t.veiculo||'')+'">';
      h+='<input type="text" placeholder="Observações (opcional)" data-f="obs" value="'+esc(t.obs)+'">';
      /* Histórico entre ensaios. Devolve '' quando não há nada anterior — a
         tela não escreve "nenhum registro" em todo tratamento novo. */
      try{ h+=histTratHtml(t, studyCultura(s, data[curV]||{})); }catch(e){}
      /* RECEITA: um tratamento raramente é um produto só. Cada componente vira uma
         linha própria — o catálogo passa a ver dois itens, e "onde este adjuvante foi
         usado" ganha resposta. */
      if(_cps.length){
        h+='<div class="e-hint" style="margin:1px 0 3px">Receita estruturada: edite a dose e a unidade em cada linha. Para adjuvante líquido, use <b>% v/v</b>.</div>';
        h+='<div class="tr-rec">';
        _cps.forEach(function(c){
          var _cu=_seCompUnidadeNormalizar(c.unidade)||c.unidade||'L/ha';
          h+='<div class="tr-cp" style="flex-wrap:wrap"><span title="'+esc(c.nome||'')+'">'+esc(c.nome||'(sem nome)')+'</span>'+
             '<input type="text" inputmode="decimal" aria-label="Dose de '+esc(c.nome||'componente')+'" value="'+esc(c.valor!=null?String(c.valor).replace('.',','):'')+'" '+
               'style="width:76px;flex:0 0 76px" onchange="seTratCompEditar('+i+',\''+esc(c.id)+'\',\'valor\',this.value)">'+
             '<select aria-label="Unidade de '+esc(c.nome||'componente')+'" style="width:auto;max-width:165px;flex:0 0 auto" '+
               'onchange="seTratCompEditar('+i+',\''+esc(c.id)+'\',\'unidade\',this.value)">'+_seCompUnidadeOptions(_cu)+'</select>'+
             '<button type="button" class="tr-x" onclick="seTratCompRemover('+i+',\''+esc(c.id)+'\')" title="Remover componente">×</button></div>';
          if(c.itemId){
            var _clts=itemLotes(c.itemId).filter(function(l){return l&&(itemLoteSaldo(l)>0||(c.loteRef&&c.loteRef.loteId===l.id));});
            if(_clts.length) h+='<select style="margin:0 0 4px" onchange="seTratCompLote('+i+',\''+esc(c.id)+'\',this.value)">'+
              '<option value="">— lote de '+esc(c.nome||'componente')+' (opcional) —</option>'+_clts.map(function(l){
                return '<option value="'+esc(l.id)+'"'+((c.loteRef&&c.loteRef.loteId===l.id)?' selected':'')+'>'+esc(l.codigo)+
                  ' · saldo '+esc(String(itemLoteSaldo(l)).replace('.',','))+' '+esc(l.unidade||'')+'</option>';}).join('')+'</select>';
          }
        });
        h+='</div>';
      }
      if(_seCompNovoIdx===i){
        var _ci=itensLista(), _cdu=_seCompUnidadePadrao('');
        h+='<div style="border:1px solid var(--gp-line,#2a3a2a);border-radius:9px;padding:9px;margin:4px 0 6px;background:var(--gp-s2,#101712)">'+
          '<div style="font-size:11px;font-weight:850;color:var(--gp-text,#e8efe9);margin-bottom:7px">ADICIONAR ITEM OU ADJUVANTE À RECEITA</div>'+
          '<div style="display:grid;grid-template-columns:minmax(0,1.4fr) minmax(68px,.55fr);gap:6px">'+
            '<select id="seCompItem'+i+'" aria-label="Item ou adjuvante" onchange="seTratCompItemMudou('+i+',this.value)">'+
              '<option value="">'+(_ci.length?'— escolha o item —':'— banco de itens vazio —')+'</option>'+_ci.map(function(it){return '<option value="'+esc(it.id)+'">'+esc(it.nome||it.id)+(it.tipo==='adjuvante'?' · adjuvante':'')+'</option>';}).join('')+
              '<option value="__novo__">+ Cadastrar novo item…</option>'+
            '</select>'+
            '<input id="seCompValor'+i+'" type="text" inputmode="decimal" aria-label="Dose do componente" placeholder="Dose, ex.: 0,1">'+
            '<select id="seCompUnidade'+i+'" aria-label="Unidade do componente" style="grid-column:1/-1">'+_seCompUnidadeOptions(_cdu)+'</select>'+
          '</div>'+
          (_seCompItemNovoIdx===i?
            '<div style="border:1px dashed var(--gp-line,#2a3a2a);border-radius:8px;padding:8px;margin:7px 0 2px">'+
              '<div style="font-size:10.5px;color:var(--gp-muted,#9fb1a5);line-height:1.45;margin-bottom:6px">'+
                (_ci.length?'Novo item no Banco de itens, sem sair do estudo.':'O Banco de itens está vazio. Cadastre o item aqui, sem sair do estudo.')+
                ' Registro, concentração e lote podem ser completados depois em Banco de itens.</div>'+
              '<div style="display:grid;grid-template-columns:minmax(0,1.4fr) minmax(90px,.8fr);gap:6px">'+
                '<input id="seCompNovoNome'+i+'" type="text" aria-label="Nome do novo item" placeholder="Nome, ex.: Óleo mineral">'+
                '<select id="seCompNovoTipo'+i+'" aria-label="Tipo do novo item">'+ITEM_TIPOS.map(function(tp){return '<option value="'+tp[0]+'"'+(tp[0]===(_ci.length?'adjuvante':'teste')?' selected':'')+'>'+esc(tp[1])+'</option>';}).join('')+'</select>'+
              '</div>'+
              '<div style="display:flex;gap:6px;margin-top:6px"><button type="button" class="btn-sm" style="flex:1" onclick="seTratCompItemNovoSalvar('+i+')">Cadastrar e usar</button>'+
              (_ci.length?'<button type="button" class="btn-sm" style="flex:0 0 auto" onclick="seTratCompItemNovoCancelar('+i+')">Voltar à lista</button>':'')+'</div>'+
            '</div>':'')+
          '<div style="font-size:10.5px;color:var(--gp-muted,#9fb1a5);line-height:1.45;margin:6px 0">Adjuvante líquido: escolha <b>% v/v</b>. A porcentagem será aplicada ao volume final de calda, depois da área e do volume morto.</div>'+
          '<div style="display:flex;gap:6px"><button type="button" class="btn-sm" style="flex:1" onclick="seTratCompConfirmar('+i+')">Adicionar à receita</button>'+
          '<button type="button" class="btn-sm" style="flex:0 0 auto" onclick="seTratCompCancelar()">Cancelar</button></div></div>';
      }
      h+='<button type="button" class="se-add-trat" style="margin:2px 0 4px;padding:6px 9px;font-size:11.5px" onclick="seTratCompNovo('+i+')">'+
         (_seCompNovoIdx===i?'Fechar compositor':'+ Item / adjuvante (mistura)')+'</button>';

      /* O select por tratamento só existe depois de declarado. Cinco selects
         mostrando o mesmo valor não seriam configuração: seriam ruído. */
      if(s.metodoPorTratamento && _mets.length>1){
        h+='<select data-f="metodo" style="margin-top:4px">'+
           _mets.map(function(k){ return '<option value="'+esc(k)+'"'+(k===tratMetodo(s,curV,t)?' selected':'')+'>'+esc(APLIC_METODOS[k])+'</option>'; }).join('')+
           '</select>';
      }
      h+='<label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--gp-text-3,#a8c4b0);text-transform:none;letter-spacing:0;margin-top:3px;cursor:pointer"><input type="checkbox" data-f="testemunha" '+(t.testemunha?'checked':'')+' style="width:auto"> Testemunha / check</label>';
      h+='</div>';
    });
  }
  h+='</div>';
  h+='<datalist id="seVeiculos"><option value="Água"><option value="Óleo de soja"><option value="Óleo mineral"><option value="Óleo vegetal"></datalist>';
  h+='<button class="se-add-trat" onclick="addTrat()">+ Adicionar tratamento</button>';
  /* Ensaio de dose-resposta é quatro tratamentos que só diferem no multiplicador.
     Fazer as quatro contas à mão é onde se erra uma. */
  h+='<button class="se-add-trat" onclick="seEscadaAbrir()">⤢ Escada de doses</button>';
  h+='</div>';

  if(studyEditStep===4) h+=_seWizardSummary(s);
  h+=_seWizardActions();

  document.getElementById("sePnl").innerHTML=h;
  try{ if(typeof _seDoseModoSync==='function') _seDoseModoSync(); }catch(e){}
  /* A lista de faixas é montada DEPOIS do innerHTML porque depende dos
     tratamentos já renderizados. addTrat/removeTrat redesenham o modal inteiro,
     então ela se refaz sozinha quando um tratamento entra ou sai. */
  try{ if((workingStudy||{}).desenho==='faixas') _seFaixasRender(); }catch(e){}
}

function addTrat(){
  syncStudyInputs();
  var n=workingStudy.tratamentos.length+1;
  workingStudy.tratamentos.push(newTratamento(n));
  renderStudyEditModal();
}

/* Renomear o id de um tratamento é renomear a CHAVE de tudo que aponta para ele.
   As notas de campo moram em notas["T3R2"] — id + repetição. Renumerar os
   tratamentos por posição sem mexer nas notas faz cada tratamento passar a ler a
   nota do vizinho, CALADO: apagar o T2 de um ensaio de 5 fazia o Silwet reportar
   a mortalidade do Sankari, o Assist a do Silwet, e a última nota virar órfã.
   Números plausíveis, produto errado, nenhum aviso.

   `mapa` é {idAtual: idNovo}, e idNovo === null significa "este sumiu, descarte o
   que aponta para ele". O null é obrigatório: sem ele, as notas do tratamento
   apagado continuam com a chave antiga e COLIDEM com as do que assumiu aquele
   número — e quem vence depende da ordem de iteração.

   Chame ANTES de trocar os ids no array; a função lê o id atual. */
function _remapTratIds(study, mapa){
  if(!study || !mapa) return;
  var temMudanca=false;
  for(var k in mapa){ if(mapa[k]!==k){ temMudanca=true; break; } }
  if(!temMudanca) return;
  var tem=function(id){ return Object.prototype.hasOwnProperty.call(mapa,id); };
  var novo=function(id){ return tem(id)?mapa[id]:id; };
  /* grades chaveadas por id+"R"+rep — reconstrói num objeto novo (sem colisão) */
  var rechavear=function(obj){
    if(!obj || typeof obj!=='object') return obj;
    var out={};
    Object.keys(obj).forEach(function(k){
      var m=/^(.*)R(\d+)$/.exec(k);
      if(!m){ out[k]=obj[k]; return; }
      var n=novo(m[1]);
      if(n===null) return;                 /* tratamento removido: some junto */
      out[n+'R'+m[2]]=obj[k];
    });
    return out;
  };
  (study.avaliacoes||[]).forEach(function(a){
    if(!a) return;
    if(a.notas) a.notas=rechavear(a.notas);
    if(a.bruto) a.bruto=rechavear(a.bruto);
  });
  if(study.testemunha){
    var t=novo(study.testemunha);
    study.testemunha=(t===null)?'':t;
  }
  if(Array.isArray(study.faixas)){
    study.faixas=study.faixas.filter(function(f){ return !(f && f.trat && novo(f.trat)===null); });
    study.faixas.forEach(function(f){ if(f && f.trat) f.trat=novo(f.trat); });
  }
  if(study.randomizacao && Array.isArray(study.randomizacao.ordem)){
    study.randomizacao.ordem=study.randomizacao.ordem.filter(function(p){
      return !(p && p.tratId && novo(p.tratId)===null);
    });
    study.randomizacao.ordem.forEach(function(p){ if(p && p.tratId) p.tratId=novo(p.tratId); });
  }
}
/* Quantas notas de campo estão presas a este tratamento (todas as repetições). */
function _notasDoTrat(study, tratId){
  var n=0;
  ((study||{}).avaliacoes||[]).forEach(function(a){
    var notas=(a&&a.notas)||{};
    Object.keys(notas).forEach(function(k){
      var m=/^(.*)R(\d+)$/.exec(k); if(!m || m[1]!==tratId) return;
      var linha=notas[k]||{};
      for(var v in linha){ if(linha[v]!=null && String(linha[v]).trim()!=='') { n++; break; } }
    });
  });
  return n;
}
function removeTrat(idx){
  syncStudyInputs();
  var alvo=workingStudy.tratamentos[idx];
  var removido=alvo && alvo.id;
  /* Apagar tratamento com dado de campo lançado é destrutivo e irreversível —
     não pode acontecer por toque errado num "×" ao lado do nome. */
  var perde=removido?_notasDoTrat(workingStudy, removido):0;
  /* Avaliação assinada com nota deste tratamento: apagar aqui mudaria o
     conteúdo assinado sem motivo registrado (a assinatura deixaria de conferir
     em silêncio). O caminho é reabrir a avaliação, que pede o motivo. */
  if(perde>0){
    var _ass=[];
    (workingStudy.avaliacoes||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||'')); }).forEach(function(a,i){
      if(!(a&&a.carimbo&&a.carimbo.rubrica)) return;
      if(_notasDoTrat({avaliacoes:[a]}, removido)>0) _ass.push('AV '+(i+1)+(a.data?' ('+isoToBR(a.data)+')':''));
    });
    if(_ass.length){
      alert('O tratamento '+removido+' tem notas em '+_nP(_ass.length,'avaliação assinada','avaliações assinadas')+': '+_ass.join(', ')+'.\n\n'+
            'Apagar o tratamento mudaria o que foi assinado. Reabra '+(_ass.length===1?'essa avaliação':'essas avaliações')+' (pede o motivo), apague as notas dele e assine de novo. Nada foi alterado.');
      return;
    }
  }
  if(perde>0){
    var nome=(alvo.produto||removido||'').toString();
    if(!confirm('O tratamento '+removido+(nome&&nome!==removido?(' ('+nome+')'):'')+
                ' tem '+perde+' nota'+(perde===1?'':'s')+' lançada'+(perde===1?'':'s')+'.\n\n'+
                'Apagar o tratamento APAGA essas notas. Não há como desfazer.\n\nApagar mesmo assim?')) return;
  }
  workingStudy.tratamentos.splice(idx,1);
  /* Renumera — e leva junto tudo que aponta para os ids antigos. */
  var mapa={};
  if(removido) mapa[removido]=null;
  workingStudy.tratamentos.forEach(function(t,i){ mapa[t.id]='T'+(i+1); });
  _remapTratIds(workingStudy, mapa);
  workingStudy.tratamentos.forEach(function(t,i){ t.id='T'+(i+1); });
  renderStudyEditModal();
}

function syncStudyInputs(){
  if(!workingStudy)return;
  function el(id){ return document.getElementById(id); }
  function intVal(id,fallback){ var x=el(id), n=x?parseInt(x.value):NaN; return isNaN(n)?fallback:n; }
  var x;
  x=el("seCodigo"); if(x) workingStudy.codigo=x.value.trim();
  x=el("seDescricao"); if(x) workingStudy.descricao=x.value.trim();
  /* identificação do estudo — o que a prancha imprime no rodapé das figuras */
  x=el("seAlvo");      if(x) workingStudy.alvo=x.value.trim();
  x=el("seAlvoSci");   if(x) workingStudy.alvoSci=x.value.trim();
  x=el("seCultura");   if(x) workingStudy.cultura=x.value.trim();
  x=el("seVariedade"); if(x) workingStudy.variedade=x.value.trim();
  x=el("sePlantio");   if(x) workingStudy.plantio=_plantioISO(x.value);
  x=el("seTipoEstudo"); if(x){ var _tv=String(x.value).split("|"); workingStudy.tipoEstudo=_tv[0]; if(_tv.length>1 && LAB_COMBINAVEIS.indexOf(_tv[1])>=0) workingStudy.labArea=_tv[1]; }
  x=el("seDataInicio"); if(x) workingStudy.dataInicio=x.value;
  workingStudy.numAplicacoes=intVal("seNumAp",workingStudy.numAplicacoes||1);
  workingStudy.intervaloDias=intVal("seIntervalo",workingStudy.intervaloDias||0);
  workingStudy.numRepeticoes=intVal("seReps",workingStudy.numRepeticoes||4);
  /* TAMANHO DA PARCELA. Só grava com os DOIS lados preenchidos: meia medida não
     é medida. Com os dois vazios, apaga — limpar é uma intenção legítima. Com
     um só, não mexe: é digitação pela metade, e apagar o valor que veio da
     planilha do protocolo por causa disso seria perder dado do usuário. */
  (function(){
    if(!workingStudy.protocolo) workingStudy.protocolo={};
    var _c=parseFloat(String((document.getElementById('seParcelaComp')||{}).value||'').replace(',','.'));
    var _l=parseFloat(String((document.getElementById('seParcelaLarg')||{}).value||'').replace(',','.'));
    var _cOk=isFinite(_c)&&_c>0, _lOk=isFinite(_l)&&_l>0;
    if(_cOk&&_lOk){
      var _mai=Math.max(_c,_l), _men=Math.min(_c,_l);
      workingStudy.protocolo.tamanhoParcela=_mai+'x'+_men+' m';
    }else if(!_cOk&&!_lOk){
      delete workingStudy.protocolo.tamanhoParcela;
    }
  })();
  x=el("seVolMorto"); if(x) workingStudy.volumeMorto=Math.max(0,_numBR(x.value,0));
  x=el("seNumFrascos"); if(x) workingStudy.numFrascos=Math.max(1,Math.round(_numBR(x.value,1))||1);
  x=el("seCapFrasco"); if(x) workingStudy.capacidadeFrasco=Math.max(0,_capFrascoL(x.value,(el("seCapUnid")||{}).value));
  /* A janela só é lida quando o bloco está ABERTO — fechado, os campos não
     existem no DOM e `janelaDaTela()` devolveria vazio, apagando o que já
     estava declarado só porque ninguém abriu a seção. */
  if(typeof _janelaAberta!=='undefined' && _janelaAberta && typeof janelaDaTela==='function'){
    try{ workingStudy.janela=janelaDaTela(); }catch(e){}
  }
  x=el("seLabVol"); if(x) workingStudy.labVolumeMl=Math.max(0,_numBR(x.value,50))||50;
  if(el("seArForma")) workingStudy.arena=arenaLerEditor(el);
  if(el("seBioMetodo")) workingStudy.bioensaio=bioensaioLerEditor(el, workingStudy.bioensaio);
  x=el("seLabFonte"); if(x) workingStudy.labFonteTipo=x.value;
  x=el("seLabFonteValor"); if(x) workingStudy.labFonteValor=x.value.trim();
  x=el("seLabPureza"); if(x) workingStudy.labPureza=x.value.trim();
  x=el("seLabDens"); if(x) workingStudy.labDensidade=x.value.trim();
  x=el("seMetodo"); if(x && APLIC_METODOS[x.value]) workingStudy.metodoAplicacao=x.value;
  x=el("seMetodoPorTrat"); if(x) workingStudy.metodoPorTratamento=!!x.checked;
  x=el("seDesenho"); if(x){ workingStudy.desenho=['faixas','dic','dql','subdividida'].indexOf(x.value)>=0?x.value:'dbc';
    /* o texto do delineamento (ficha, planilha, relatório) acompanha a escolha */
    if(workingStudy.desenho==='dic') workingStudy.delineamento='DIC';
    else if(workingStudy.desenho==='dql') workingStudy.delineamento='DQL';
    else if(workingStudy.desenho==='subdividida') workingStudy.delineamento='Parcelas subdivididas (DBC)';
    else if(/^(dic|dql|parcelas subdivididas.*)$/i.test(String(workingStudy.delineamento||'').trim())) workingStudy.delineamento='DBC';
    /* Esses dois delineamentos SÃO o sorteio: sem ele não existem. */
    if(workingStudy.desenho==='dql'||workingStudy.desenho==='subdividida') workingStudy.randomizado=true; }
  x=el("seSubA"); if(x && workingStudy.desenho==='subdividida'){ var _y=el("seSubB");
    workingStudy.fatoresSub={a:String(x.value||'').trim()||'Parcela principal', b:String((_y&&_y.value)||'').trim()||'Subparcela'}; }
  /* §7-bis. Estudo de bancada que tenha herdado 'faixas' de uma edição antiga é
     corrigido aqui: o campo sumiu da tela, mas o dado errado não some sozinho. */
  /* Só o 'faixas' herdado vira DBC: forçar DBC sempre apagava o DIC que a
     pessoa acabou de escolher na bancada (bastava adicionar um tratamento). */
  if(isQuadraLab(curV)){ if(workingStudy.desenho!=='dic') workingStudy.desenho='dbc'; workingStudy.faixas=[]; }
  _seFaixasLer();
  x=el("seDoseModo"); if(x) workingStudy.doseModo=(x.value==='ppm')?'ppm':'campo';
  /* '' entra: é "não declarada", escolha legítima e não ausência de leitura. */
  x=el("seDoseUnid"); if(x && (x.value==='' || doseUnidades().indexOf(x.value)>=0)) workingStudy.doseUnidade=x.value;
  x=el("seRandomizado"); if(x) workingStudy.randomizado=!!x.checked;
  /* testemunha agora vem dos checkboxes por tratamento (studyTestemunha deriva a referência) */
  x=el("seAvalInicio"); if(x) workingStudy.avalInicio=x.value;
  /* Bancada: o Dia do tratamento É a aplicação. Sem isto a aplicação ficava sem
     data e a ficha mandava avaliar às 24 h de um tratamento nunca registrado. */
  if(x && isQuadraLab(curV) && x.value){ workingStudy.dataInicio=x.value; workingStudy.numAplicacoes=1; }
  /* os campos de horas e de dias não coexistem na tela: só lê o que está lá,
     senão trocar de contagem apagaria o que já estava programado no outro modo */
  x=el("seAvalUnid"); if(x) workingStudy.avalUnidade=(x.value==='horas'?'horas':'dias');
  x=el("seAvalHora0"); if(x) workingStudy.avalHora0=x.value||'';
  x=el("seAvalMom"); if(x) workingStudy.avalMomentos=x.value||'';
  if(el("seAvalInt")) workingStudy.avalIntervalo=intVal("seAvalInt",workingStudy.avalIntervalo||7);
  if(el("seAvalNum")) workingStudy.avalNum=intVal("seAvalNum",workingStudy.avalNum||0);
  syncTratInputs();
  workingStudy.testemunha=studyTestemunha(workingStudy); /* legado s.testemunha reflete os checkboxes (não ressuscita T1) */
}

function seTratCompNovo(idx){
  try{ _seSyncTudo(); }catch(e){}
  if(!workingStudy||!workingStudy.tratamentos||!workingStudy.tratamentos[idx]) return;
  _seCompNovoIdx=(_seCompNovoIdx===idx)?null:idx;
  /* Banco vazio: o compositor já abre no cadastro rápido, em vez de mandar a
     pessoa largar o estudo e ir ao Banco de itens. */
  _seCompItemNovoIdx=(_seCompNovoIdx===idx && !itensLista().length)?idx:null;
  renderStudyEditModal();
  if(_seCompNovoIdx===idx) setTimeout(function(){var e=document.getElementById('seCompItem'+idx);if(e)e.focus();},30);
}
function seTratCompCancelar(){
  try{ _seSyncTudo(); }catch(e){}
  _seCompNovoIdx=null; _seCompItemNovoIdx=null;
  renderStudyEditModal();
}
function _seCompNumero(raw){
  var s=String(raw==null?'':raw).trim().replace(',','.');
  if(!/^\d*(?:\.\d+)?$/.test(s)) return null;
  var n=Number(s); return isFinite(n)?n:null;
}
function _seCompNumeroDaDose(raw){
  var s=String(raw||''), m=s.match(/\d+(?:[.,]\d+)?/); if(!m) return null;
  /* Em porcentagem, 0.033 e decimal mesmo; em dose por area preservamos a
     convencao brasileira ja usada pelo app, em que 1.500 g/ha significa 1500. */
  return s.indexOf('%')>=0?_seCompNumero(m[0]):_calcNum(s);
}
function _seCompUnidadeDaDose(raw,fallback){
  var s=String(raw||'').toLowerCase().replace(/\s+/g,'');
  if(s.indexOf('%')>=0) return '% v/v';
  if(/ml(?:\/ha|ha)?/.test(s)) return 'mL/ha';
  if(/kg(?:\/ha|ha)?/.test(s)) return 'kg/ha';
  if(/mg(?:\/ha|ha)?/.test(s)) return 'mg/ha';   /* mg antes de g */
  if(/g(?:\/ha|ha)?/.test(s)) return 'g/ha';
  if(/l(?:\/ha|ha)?/.test(s)) return 'L/ha';
  return _seCompUnidadeNormalizar(fallback)||'L/ha';
}
function seTratCompItemMudou(idx,itemId){
  if(itemId==='__novo__'){ _seCompItemNovoAbrir(idx); return; }
  var e=document.getElementById('seCompUnidade'+idx); if(!e) return;
  e.value=_seCompUnidadePadrao(itemId);
}
/* Dose e unidade já digitadas no compositor não moram no estudo: guardar antes
   do redesenho e devolver depois, para o cadastro rápido não apagá-las. */
function _seCompCampos(idx){
  function v(id){ var e=document.getElementById(id+idx); return e?e.value:null; }
  return {valor:v('seCompValor'), unidade:v('seCompUnidade')};
}
function _seCompCamposDevolver(idx,c,itemId){
  var ei=document.getElementById('seCompItem'+idx), ev=document.getElementById('seCompValor'+idx), eu=document.getElementById('seCompUnidade'+idx);
  if(ei && itemId) ei.value=itemId;
  if(ev && c && c.valor!=null) ev.value=c.valor;
  if(eu){ if(itemId) eu.value=_seCompUnidadePadrao(itemId); else if(c && c.unidade) eu.value=c.unidade; }
}
function _seCompItemNovoAbrir(idx){
  try{ _seSyncTudo(); }catch(e){}
  var c=_seCompCampos(idx);
  _seCompItemNovoIdx=idx; renderStudyEditModal(); _seCompCamposDevolver(idx,c,'');
  var ei=document.getElementById('seCompItem'+idx); if(ei) ei.value='';
  setTimeout(function(){ var e=document.getElementById('seCompNovoNome'+idx); if(e&&e.focus) e.focus(); },30);
}
function seTratCompItemNovoCancelar(idx){
  try{ _seSyncTudo(); }catch(e){}
  var c=_seCompCampos(idx);
  _seCompItemNovoIdx=null; renderStudyEditModal(); _seCompCamposDevolver(idx,c,'');
}
function seTratCompItemNovoSalvar(idx){
  var en=document.getElementById('seCompNovoNome'+idx), et=document.getElementById('seCompNovoTipo'+idx);
  var nome=String(en&&en.value||'').trim(), tipo=(et&&et.value)||'teste';
  if(!nome){ alert('Informe o nome do item.'); if(en&&en.focus) en.focus(); return; }
  /* Mesmo nome de um item que já existe: usa o que existe, em vez de duplicar. */
  var igual=itensLista().filter(function(it){ return normStr(it.nome)===normStr(nome); })[0];
  try{ _seSyncTudo(); }catch(e){}
  var c=_seCompCampos(idx);
  var it=igual||itemNovo({nome:nome, tipo:tipo});
  if(!it){ alert('Não foi possível cadastrar o item.'); return; }
  _seCompItemNovoIdx=null; renderStudyEditModal(); _seCompCamposDevolver(idx,c,it.id);
  try{ _stxToast(igual?('Usando "'+it.nome+'", que já estava no banco.'):('"'+it.nome+'" cadastrado no Banco de itens. Complete registro e concentração lá quando puder.')); }catch(e){}
}
function seTratCompConfirmar(idx){
  try{ _seSyncTudo(); }catch(e){}
  var t=workingStudy&&workingStudy.tratamentos&&workingStudy.tratamentos[idx]; if(!t) return;
  var ei=document.getElementById('seCompItem'+idx), ev=document.getElementById('seCompValor'+idx),
      eu=document.getElementById('seCompUnidade'+idx);
  var it=ei?itemPorId(ei.value):null, valor=_seCompNumero(ev&&ev.value),
      unidade=_seCompUnidadeNormalizar(eu&&eu.value);
  if(!it){ alert('Escolha o item ou adjuvante.'); return; }
  if(!(valor>0)){ alert('Informe uma dose numérica maior que zero. Ex.: 0,1'); return; }
  if(!unidade){ alert('Escolha a unidade da dose.'); return; }

  /* A primeira vez que a receita e aberta, o produto principal que ja estava no
     tratamento vira a primeira linha. A conversao so acontece ao confirmar: abrir
     e cancelar o compositor nao altera o protocolo. */
  if(!tratComponentes(t).length && (t.produto||t.dose)){
    var _dosePrimeira=String(t.dose||'').split('+')[0].trim();
    var _dosePrimeiroValor=_seCompNumeroDaDose(_dosePrimeira);
    var primeiro=tratCompAdicionar(t,(t.itemId||t.produto),(_dosePrimeiroValor>0?_dosePrimeiroValor:null),
      _seCompUnidadeDaDose(_dosePrimeira,(workingStudy&&workingStudy.doseUnidade)||'L/ha'),null);
    if(primeiro&&t.doseRef) primeiro.doseRef=JSON.parse(JSON.stringify(t.doseRef));
    if(primeiro&&t.loteRef) primeiro.loteRef=JSON.parse(JSON.stringify(t.loteRef));
    delete t.itemId;delete t.doseRef;delete t.loteRef;
  }
  tratCompAdicionar(t,it.id,valor,unidade,null);
  _seCompNovoIdx=null; _seCompItemNovoIdx=null;
  renderStudyEditModal();
}
function seTratCompEditar(idx,compId,campo,raw){
  try{ _seSyncTudo(); }catch(e){}
  var t=workingStudy&&workingStudy.tratamentos&&workingStudy.tratamentos[idx]; if(!t) return;
  var c=tratComponentes(t).filter(function(x){return x&&x.id===compId;})[0]; if(!c) return;
  if(campo==='valor'){
    var n=_seCompNumero(raw); if(!(n>0)){ alert('A dose do componente deve ser maior que zero.'); renderStudyEditModal(); return; }
    c.valor=n;
  }else if(campo==='unidade'){
    var u=_seCompUnidadeNormalizar(raw); if(!u){ alert('Unidade não reconhecida.'); renderStudyEditModal(); return; }
    c.unidade=u;
  }else return;
  /* Editar manualmente rompe apenas a referencia de dose do catalogo; item e lote
     continuam ligados, e a nova dose fica registrada no snapshot do protocolo. */
  delete c.doseRef;
  _tratSincronizaTexto(t);
  renderStudyEditModal();
}
function seTratCompRemover(idx, compId){
  try{ _seSyncTudo(); }catch(e){}
  var t=workingStudy&&workingStudy.tratamentos&&workingStudy.tratamentos[idx];
  if(!t) return;
  tratCompRemover(t, compId);
  renderStudyEditModal();
}
function seTratCompLote(idx,compId,loteId){
  try{_seSyncTudo();}catch(e){}
  var t=workingStudy&&workingStudy.tratamentos&&workingStudy.tratamentos[idx];if(!t)return;
  var c=tratComponentes(t).filter(function(x){return x&&x.id===compId;})[0];if(!c||!c.itemId)return;
  if(!loteId){delete c.loteRef;renderStudyEditModal();return;}
  var l=itemLotePorId(c.itemId,loteId);if(!l){alert('Lote não encontrado para este componente.');return;}
  c.loteRef={itemId:c.itemId,loteId:l.id,codigo:l.codigo,unidade:l.unidade,selecionadoEm:Date.now()};
  renderStudyEditModal();
}

function seAlvoCatalogo(){
  var a=document.getElementById('seAlvo'), sc=document.getElementById('seAlvoSci'); if(!a||!sc||String(sc.value||'').trim()) return;
  var n=function(x){ return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim(); };
  var alvo=n(a.value); if(!alvo||!window.ALVOS_TODOS) return;
  var hit=window.ALVOS_TODOS.find(function(x){ return n(x.comum)===alvo; });
  if(hit) sc.value=hit.cientifico;
}
function seEscadaAbrir(){
  try{ _seSyncTudo(); }catch(e){}
  var lista=itensLista();
  if(!lista.length){ alert('Cadastre um item no banco antes de montar a escada.\n\nMenu → Dados → Banco de itens.'); return; }
  /* Um formulário só, no lugar de quatro prompt() — e a dose de referência é
     conferida: "25, 50, 100" virava 25,5 L/ha sem aviso, e a escada saía em
     L/ha num estudo que declara mL/ha (uso 2, #23). */
  var UN=(window.DoseCore&&DoseCore.UNIDADES)||{};
  var uEst=(workingStudy&&workingStudy.doseUnidade&&UN[workingStudy.doseUnidade])?workingStudy.doseUnidade:'';
  _formulario({titulo:'Escada de doses', sub:'Cria um tratamento por múltiplo da dose de referência, todos com o mesmo item.', ok:'Criar tratamentos',
    campos:[{id:'item', rotulo:'Item', tipo:'select', obrigatorio:true, opcoes:lista.map(function(x){ return [x.id, x.nome||x.id]; })},
            {id:'ref', rotulo:'Dose de referência (o 1×)', obrigatorio:true, placeholder:uEst?('ex.: 800 '+uEst):'ex.: 0,8 L/ha',
             dica:uEst?('Uma dose só. Sem unidade, vale a do estudo: '+uEst+'.'):'Uma dose só, com a unidade (L/ha, mL/ha, g/ha, kg/ha…).'},
            {id:'mult', rotulo:'Múltiplos', obrigatorio:true, valor:'0,25; 0,5; 1; 2', dica:'Separados por ponto e vírgula.'},
            {id:'test', rotulo:'Testemunha sem aplicação', tipo:'select', valor:'sim', opcoes:[['sim','Incluir — é o zero da escada'],['nao','Não incluir']]}]},
    function(v){
      var ref=String(v.ref||'').trim();
      var nums=ref.match(/\d+(?:[.,]\d+)*/g)||[];
      if(nums.length!==1 || /[;]|\d\s*,\s+\d/.test(ref)) return 'A dose de referência é UMA dose (o 1×). As outras saem dos múltiplos.';
      var val=_calcNum(nums[0]), u=ref.replace(nums[0],'').trim();
      if(!(val>0)) return 'Dose de referência inválida.';
      if(!u) u=uEst||'';
      if(!u) return 'Escreva a unidade da dose (ex.: 0,8 L/ha).';
      if(!UN[u]) return 'Unidade "'+u+'" não reconhecida. Use L/ha, mL/ha, g/ha, kg/ha…';
      if(uEst && u!==uEst) return 'O estudo declara as doses em '+uEst+'. Escreva a referência em '+uEst+' para não misturar unidades.';
      var mult=String(v.mult).split(/[;]|,\s+/).map(function(x){ return Number(String(x).trim().replace(',','.')); }).filter(function(x){ return isFinite(x)&&x>0; });
      if(!mult.length) return 'Informe ao menos um múltiplo, ex.: 0,5; 1; 2.';
      /* "25, 50, 100" no campo de múltiplos são DOSES, não 25×: com referência
         400 saíam 10000–40000 mL/ha sem aviso. Múltiplo acima de 10× é engano. */
      var _grande=mult.filter(function(x){ return x>10; });
      if(_grande.length) return 'Múltiplo de '+String(_grande[0]).replace('.',',')+'× daria '+String(val*_grande[0]).replace('.',',')+' '+u+'. Múltiplos são vezes a referência (0,5 = metade, 2 = o dobro). Se '+v.mult+' são as doses, use a menor como referência e escreva os múltiplos (ex.: 25; 50; 100 com referência 25 → 1; 2; 4).';
      var r=tratEscadaCriar(workingStudy, v.item, val, u, mult, {comTestemunha:v.test!=='nao'});
      if(r.erro) return r.erro;
      if(typeof _stxToast==='function') _stxToast('✓ '+r.criados.length+' '+_nP(r.criados.length,'tratamento','tratamentos')+' criados');
      renderStudyEditModal();
      return '';
    });
}

/* Ligar/desligar o item do tratamento. Redesenha porque a lista de doses muda com o
   item, e mostrar dose de outro produto seria pior que não mostrar nenhuma. */
function seTratItem(idx, itemId){
  try{ _seSyncTudo(); }catch(e){}
  var t=workingStudy&&workingStudy.tratamentos&&workingStudy.tratamentos[idx];
  if(!t) return;
  if(itemId) tratLigarItem(t, itemId, null); else tratDesligarItem(t);
  renderStudyEditModal();
}
function seTratDose(idx, doseId){
  try{ _seSyncTudo(); }catch(e){}
  var t=workingStudy&&workingStudy.tratamentos&&workingStudy.tratamentos[idx];
  if(!t||!t.itemId) return;
  if(doseId) tratLigarItem(t, t.itemId, doseId);
  else { delete t.doseRef; }
  renderStudyEditModal();
}
function seTratLote(idx,loteId){
  try{ _seSyncTudo(); }catch(e){}
  var t=workingStudy&&workingStudy.tratamentos&&workingStudy.tratamentos[idx];
  if(!t||!t.itemId) return;
  if(loteId && !tratLigarLote(t,loteId)){ alert('Lote não encontrado para este item.'); return; }
  if(!loteId) tratLigarLote(t,'');
  renderStudyEditModal();
}

/* ===== UNIDADE POR TRATAMENTO =================================================
   "Quero colocar unidades diferentes no mesmo protocolo, como mg/ha, g/ha e
   litros por hectare." A unidade MORA NO TEXTO DA DOSE ("500 mg/ha"): é o que
   toda conta e todo rótulo já leem primeiro (doseUnidadeDe — o que foi escrito
   na dose manda sobre o que o estudo declarou), e é como a dose do catálogo já
   chega ao tratamento. O seletor só escreve ali. Nenhuma conta precisa aprender
   um campo novo — e um campo novo esquecido por uma única conta seria dose mil
   vezes errada com cara de certa.
   Devolve '' (só o número: vale a unidade do estudo), a unidade reconhecida, ou
   null quando a dose não é de uma unidade só (mistura "1,5 + 0,2%", % da calda,
   unidade que o motor não conhece) — aí a unidade fica escrita em cada parte. */
function _seTratUnidadeAtual(txt){
  var s=String(txt==null?'':txt).trim();
  if(!s) return '';
  /* mistura primeiro: "1,5 + 2" é só número e mesmo assim não é UMA dose */
  if(/\+/.test(s.replace(/^\s*\+/,'')) || s.indexOf('%')>=0) return null;
  if(/^[+-]?\d[\d.,]*$/.test(s)) return '';
  var BC=(typeof window!=='undefined')?window.BioCalculoCampo:null, u=null;
  if(BC && BC.parseDose){
    var d=BC.parseDose(s,'');
    if(d && !d.erro) u=d.unidade;
  } else u=_calcDoseUnit(s);
  return doseUnidades().indexOf(u)>=0?u:null;
}
/* O número como foi escrito, com a unidade nova. Sem número ainda, não inventa. */
function _seTratDoseComUnidade(txt, u){
  var s=String(txt==null?'':txt);
  if(_seTratUnidadeAtual(s)===null) return (u&&u!=='%'&&_seTratMisturaNua(s))?_seTratMisturaComUnidade(s,u):s;     /* mistura de números soltos recebe a unidade em cada parte; %, unidade estranha: não mexe */
  var m=s.trim().match(/^[+-]?\d[\d.,]*/);
  if(!m) return s;
  return u?(m[0]+' '+u):m[0];
}
function _seTratUnidadeSelect(i, t, s){
  var atual=_seTratUnidadeAtual(t.dose), du=doseUnidadeDeclarada(s);
  return '<select data-f="__doseUnid" aria-label="Unidade da dose de '+esc(t.id)+'" style="width:auto;flex:0 0 auto;max-width:9.5em"'+
    ' title="'+(atual===null?'Mistura ou % da calda: a unidade vai escrita em cada parte da dose':'Unidade desta dose')+'"'+
    /* Mistura só de números ("0,5 + 0,4") fica com o seletor LIGADO: é por ele
       que se conserta o estudo já gravado sem unidade. */
    ((atual===null&&!_seTratMisturaNua(t.dose))?' disabled':'')+' onchange="seTratUnidade(this)">'+
    '<option value=""'+(atual?'':' selected')+'>'+(du?('estudo ('+esc(du)+')'):'unidade…')+'</option>'+
    doseUnidades().map(function(u){ return '<option value="'+u+'"'+(atual===u?' selected':'')+'>'+u+'</option>'; }).join('')+
    '</select>';
}
/* Trocou a unidade: reescreve a dose na hora ("500" → "500 mg/ha"; "estudo"
   volta ao número solto). Sem número ainda, a escolha espera: sai quando a dose
   for digitada (seTratDoseDigitada). */
function seTratUnidade(sel){
  var row=sel&&sel.closest&&sel.closest('.se-trat'), inp=row&&row.querySelector('input[data-f="dose"]');
  if(!inp) return;
  inp.value=_seTratDoseComUnidade(inp.value, sel.value);
  try{ syncTratInputs(); }catch(e){}
}
/* "0,5 + 0,4" (ou "0,5 + 0,2%"): mistura com pelo menos uma parte só número. */
function _seTratMisturaNua(txt){
  var ps=String(txt==null?'':txt).split('+').map(function(x){ return x.trim(); });
  if(ps.length<2||ps.some(function(x){ return !x; })) return false;
  return ps.some(function(x){ return /^\d[\d.,]*$/.test(x); });
}
function _seTratMisturaComUnidade(txt, u){
  return String(txt).split('+').map(function(x){ x=x.trim(); return /^\d[\d.,]*$/.test(x)?(x+' '+u):x; }).join(' + ');
}
/* Digitou a dose: número solto com unidade já escolhida recebe a unidade; dose
   escrita com unidade move o seletor para ela. */
function seTratDoseDigitada(inp){
  var row=inp&&inp.closest&&inp.closest('.se-trat'), sel=row&&row.querySelector('select[data-f="__doseUnid"]');
  if(!sel) return;
  var atual=_seTratUnidadeAtual(inp.value);
  /* Mistura de tanque com a unidade já escolhida: "0,5 + 0,4" com L/ha perdia a
     unidade calada (o seletor desligava) e a calculadora recusava as duas partes.
     Cada número solto recebe a unidade escolhida: "0,5 L/ha + 0,4 L/ha". Parte que
     já tem unidade (ex.: "+ 0,2%") fica como está. Estudo grande, uso 5. */
  if(atual===null && sel.value && sel.value!=='%' && _seTratMisturaNua(inp.value)){
    inp.value=_seTratMisturaComUnidade(inp.value, sel.value); atual=null;
  }
  if(atual==='' && sel.value && /\d/.test(inp.value)) inp.value=_seTratDoseComUnidade(inp.value, sel.value);
  else { sel.disabled=(atual===null&&!_seTratMisturaNua(inp.value)); sel.value=atual||''; }
  try{ syncTratInputs(); }catch(e){}
}

/* Antes de redesenhar o cadastro, ler TODOS os campos do estudo, não só os dos
   tratamentos: unidade da dose, "randomizado", avaliações e o resto moram fora
   da lista de tratamentos e se perdiam a cada redesenho (trocar o método,
   "+ Item / adjuvante", escolher item/dose/lote). As quatro etapas ficam no DOM
   (só escondidas), então ler tudo é seguro com o painel aberto. */
/* Lista de ensaios do laboratório. [tipoEstudo, área interna, rótulo]. */
var LAB_TIPO_OPCOES=[
  ['Mortalidade','Entomologia','Mortalidade'],
  ['Moluscicida em arena','Entomologia','Moluscicida em arena'],
  ['Folha destacada','Entomologia','Folha destacada · mortalidade'],
  ['Fungo in vitro','Fitopatologia','Fungo in vitro · crescimento micelial'],
  ['Fungo in vivo','Fitopatologia','Fungo in vivo · severidade'],
  ['Folha destacada','Fitopatologia','Folha destacada · severidade'],
  ['Outro','','Outro']
];
/* Trocar o ensaio muda o método (Abbott × inibição/severidade). Com avaliação
   lançada, não deixa trocar para o outro método: mudaria o que já foi lido. */
function seTrocarTipoLab(v){
  if(!workingStudy) return;
  var p=String(v||'').split('|'), tipo=p[0], area=p[1]||'';
  var antes=estudoLabTipo(curV,workingStudy);
  var depois=TIPO_LAB_AREA[tipo]||(LAB_COMBINAVEIS.indexOf(area)>=0?area:antes);
  if(depois!==antes && (workingStudy.avaliacoes||[]).length){
    alert('Com avaliação lançada, o estudo não troca de método (mortalidade × crescimento/severidade).');
    renderStudyEditModal(); return;
  }
  try{ _seSyncTudo(); }catch(e){}
  workingStudy.tipoEstudo=tipo; if(LAB_COMBINAVEIS.indexOf(depois)>=0) workingStudy.labArea=depois;
  if(depois!==antes) renderStudyEditModal();
}
function _seSyncTudo(){
  /* seParcelaComp só existe no cadastro completo: no de nematologia ele falta, e
     syncStudyInputs leria "parcela vazia" e apagaria a medida. */
  if(workingStudy && document.getElementById('seCodigo') && document.getElementById('seParcelaComp')) syncStudyInputs();
  else syncTratInputs();
}
function syncTratInputs(){
  /* Lê os valores atuais dos inputs para não perder dados ao renderizar */
  var trats=document.querySelectorAll("#seTratList .se-trat");
  trats.forEach(function(el){
    var idx=parseInt(el.getAttribute("data-idx"));
    if(isNaN(idx)||!workingStudy.tratamentos[idx])return;
    var t=workingStudy.tratamentos[idx];
    el.querySelectorAll("input").forEach(function(inp){
      var f=inp.getAttribute("data-f");
      if(f)t[f]=(inp.type==='checkbox')?inp.checked:inp.value;
    });
    _tratAlinharPapel(t);
    /* O método é <select>, não <input>: sem isto ele seria perdido a cada
       redesenho da lista, calado — que é a classe de bug que este arquivo já
       cansou de ver em saveE. Ele mora em t.aplicacao, não solto em t. */
    el.querySelectorAll("select[data-f='metodo']").forEach(function(sel){
      t.aplicacao=t.aplicacao||{};
      t.aplicacao.metodo=sel.value;
    });
    /* Os seletores de item e dose têm handler próprio e NÃO devem virar campo do
       tratamento: t.__item seria lixo persistido, e o sweep de extras o levaria
       para o banco. */
    delete t.__item; delete t.__dose; delete t.__lote;
  });
}

/* Gera datas de avaliação a partir do protocolo (1ª data + a cada X dias + N vezes).
   Aditivo por data; reprograma só os placeholders auto AINDA vazios (não apaga avaliação com dados). */
/* Lista de momentos, MISTURANDO unidades: "2h, 1d, 2d, 3d".
   É assim que o choque é lido de verdade — knockdown 2 horas depois e, a partir
   daí, leitura diária. Forçar a agenda inteira em horas ou inteira em dias
   obrigava a escrever "48, 72" para dizer "2 e 3 dias", e o eixo saía em horas.

   Sufixo: h/hat = horas; d/dat/dia = dias. Número solto usa a unidade padrão do
   estudo. Separadores: vírgula, ponto e vírgula ou espaço. MEIA HORA COM PONTO
   ("0.5h"), porque a vírgula aqui separa um momento do outro. */
function _parseMomentos(txt, unidadePadrao){
  var padrao=(unidadePadrao==='horas')?'HAT':'DAT';
  var vistos={}, out=[];
  /* "2 hat" e "1 dia" são a mesma coisa que "2hat" e "1dia" — sem colar o
     sufixo antes de separar, o espaço no meio jogava a unidade fora e a leitura
     virava a unidade padrão, calada. */
  String(txt||'')
    .replace(/(\d)\s+(h|hat|hs|horas?|d|dat|daa|dias?)\b/gi, '$1$2')
    .split(/[;,\s]+/).forEach(function(tok){
    if(!tok) return;
    var m=String(tok).match(/^(\d+(?:\.\d+)?)\s*(h|hat|hs|hora|horas|d|dat|daa|dia|dias)?$/i);
    if(!m) return;
    var v=parseFloat(m[1]); if(!isFinite(v)||v<0) return;
    var u=padrao;
    if(m[2]) u=/^(h|hat|hs|hora|horas)$/i.test(m[2])?'HAT':'DAT';
    if(u==='HAT' && v>8760) return;
    if(u==='DAT' && v>365) return;
    var k=u+':'+v; if(vistos[k]) return; vistos[k]=1;
    out.push({valor:v, unidade:u, dias:(u==='HAT'?v/24:v)});
  });
  return out.sort(function(a,b){ return a.dias-b.dias; });
}
/* Instante = dia do tratamento + hora zero + o deslocamento do momento. */
function _instanteMomento(dataISO, hora0, mom){
  var hora=(hora0&&/^\d{1,2}:\d{2}/.test(hora0))?hora0.slice(0,5):'08:00';
  if(/^\d:\d{2}$/.test(hora))hora='0'+hora;
  var base=_agLocalEpoch(String(dataISO),hora); if(!isFinite(base))return null;
  var p=_agDateParts(base+mom.dias*86400000); if(!p)return null;
  return { data:p.year+'-'+p.month+'-'+p.day, hora:p.hour+':'+p.minute };
}
/* BANCADA: uma avaliação por MOMENTO, não por data.
   O gerador de campo indexa por data — assim 2, 12 e 24 HAT viram uma só,
   porque as três caem no mesmo dia. Aqui a chave é o momento, e cada avaliação
   nasce com momento:{valor,unidade} preenchido, que é o que o gráfico, a
   deduplicação e o eixo do tempo consomem. */
function _gerarAvalMomentos(s){
  var start=s.avalInicio||s.dataInicio; if(!start) return 0;
  var moms=_parseMomentos(s.avalMomentos, s.avalUnidade); if(!moms.length) return 0;
  var tem={};
  s.avaliacoes.forEach(function(a){
    var m=a&&a.momento;
    if(m&&(m.unidade==='HAT'||m.unidade==='DAT')) tem[m.unidade+':'+m.valor]=true;
  });
  var add=0;
  moms.forEach(function(mo){
    var k=mo.unidade+':'+mo.valor;
    if(tem[k]) return;
    var q=_instanteMomento(start, s.avalHora0, mo); if(!q) return;
    /* id determinístico pelo MOMENTO: dois aparelhos geram o mesmo id e o merge não duplica */
    var _avid='auto_'+mo.unidade.toLowerCase()+String(mo.valor).replace('.','_');
    if(s._deletedAvaliacoes) delete s._deletedAvaliacoes[_avid];
    s.avaliacoes.push({id:_avid, data:q.data, hora:q.hora, momento:{valor:mo.valor, unidade:mo.unidade},
      tipo:'', bbch:'', obs:'', variaveis:[], tipos:{}, notas:{}, auto:true, _ts:_agoraTS()});
    tem[k]=true; add++;
  });
  return add;
}
function gerarAvaliacoesAuto(s){
  if(!s) return 0;
  if(!Array.isArray(s.avaliacoes)) s.avaliacoes=[];
  s.avaliacoes=s.avaliacoes.filter(function(a){
    var vazio=(!a.variaveis||!a.variaveis.length)&&!a.obs&&!a.tipo&&!a.bbch;
    return !(a.auto && vazio);
  });
  /* Bancada programa por LISTA DE MOMENTOS — em horas (2, 12, 24, 36, 72) ou em
     dias (1, 3, 7), que também não são regulares ali. A grade "a cada X" é do
     campo. Sem lista escrita, cai na grade, para não travar quem já usava. */
  if(_parseMomentos(s.avalMomentos, s.avalUnidade).length) return _gerarAvalMomentos(s);
  var start=s.avalInicio||s.dataInicio, iv=parseInt(s.avalIntervalo)||0, n=parseInt(s.avalNum)||0;
  if(!start||n<=0) return 0;
  /* Agenda reancorada na 1ª aplicação real (campo-inteligente.js): as previstas
     andam junto. Sem isto, salvar o estudo recriaria as datas antigas. */
  var _desl=parseInt(s.avalDeslocamento)||0;
  if(_desl) start=_isoShift(start,_desl);
  var temData={}; s.avaliacoes.forEach(function(a){ if(a.data) temData[a.data]=true; });
  var add=0;
  for(var i=0;i<n;i++){
    var d=(iv>0)?_isoShift(start,i*iv):start;
    /* avaliação já feita na data ORIGINAL do horário cobre o horário deslocado */
    if(temData[d]||(_desl&&temData[_isoShift(d,-_desl)])) continue;
    var _avid='auto_'+d;
    /* o id é determinístico por data, então ele SEMPRE colide com uma exclusão anterior da
       mesma data. Limpa a lápide local e carimba _ts para o merge saber que esta é nova. */
    if(s._deletedAvaliacoes) delete s._deletedAvaliacoes[_avid];
    s.avaliacoes.push({id:_avid,data:d,tipo:'',bbch:'',obs:'',variaveis:[],tipos:{},notas:{},auto:true,_ts:_agoraTS()}); /* id determinístico por data: 2 aparelhos geram o MESMO id -> o merge não duplica */
    temData[d]=true; add++;
  }
  return add;
}
/* De→para de tratamentos para a trilha: "Tratamentos/Protocolo modificados" não
   dizia o que mudou, e é justamente a mudança de dose que se quer reler depois. */
function _tratDiferencas(antes, depois){
  antes=antes||[]; depois=depois||[];
  var out=[], porId={};
  antes.forEach(function(t,i){ if(t) porId[t.id||('#'+i)]=t; });
  var vistos={};
  depois.forEach(function(t,i){
    if(!t) return; var id=t.id||('#'+i); vistos[id]=1;
    var a=porId[id];
    if(!a){ out.push(id+' incluído ('+(t.produto||'—')+' '+(t.dose||'')+')'); return; }
    [['produto','produto'],['dose','dose'],['nome','nome'],['metodo','método'],['momento','momento'],['obs','obs']].forEach(function(c){
      var va=String(a[c[0]]==null?'':a[c[0]]), vd=String(t[c[0]]==null?'':t[c[0]]);
      if(va!==vd) out.push(id+' '+c[1]+': "'+(va||'—')+'" → "'+(vd||'—')+'"');
    });
    var ra=JSON.stringify(a.componentes||a.receita||null), rd=JSON.stringify(t.componentes||t.receita||null);
    if(ra!==rd && String(a.dose||'')===String(t.dose||'')) out.push(id+' receita alterada');
  });
  Object.keys(porId).forEach(function(id){ if(!vistos[id]) out.push(id+' removido ('+(porId[id].produto||'—')+')'); });
  return out;
}

function saveStudyV2(){
  if(_bloqueadoPorFinalizacao(curV,curSid)) return;
  syncStudyInputs();
  var s=workingStudy;

  if(!s.codigo){alert("O código do estudo é obrigatório.");return;}
  /* Laboratório: a área interna (o método) fica gravada no estudo. */
  try{ if(isQuadraLab(curV)) s.labArea=estudoLabTipo(curV,s); }catch(e){}

  /* Menos repetições com dado lançado nas que saem: as notas ficavam guardadas
     mas fora de toda conta, sem aviso. Assinadas, não pode; senão, pergunta. */
  var _nRep=parseInt(s.numRepeticoes,10)||0, _forasRep=0, _forasAss=[];
  if(_nRep>0) (s.avaliacoes||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||'')); }).forEach(function(a,i){
    var nAv=0;
    Object.keys((a&&a.notas)||{}).forEach(function(k){
      var m=/R(\d+)$/.exec(k); if(!m || parseInt(m[1],10)<=_nRep) return;
      var linha=a.notas[k]||{}; for(var v in linha){ if(linha[v]!=null && String(linha[v]).trim()!==''){ nAv++; break; } }
    });
    _forasRep+=nAv;
    if(nAv && a.carimbo && a.carimbo.rubrica) _forasAss.push('AV '+(i+1)+(a.data?' ('+isoToBR(a.data)+')':''));
  });
  if(_forasAss.length){
    alert('Com '+_nRep+' '+_nP(_nRep,'repetição','repetições')+', saem da conta notas de '+_nP(_forasAss.length,'avaliação assinada','avaliações assinadas')+': '+_forasAss.join(', ')+'.\n\n'+
          'Para reduzir, reabra '+(_forasAss.length===1?'essa avaliação':'essas avaliações')+' (pede o motivo) e apague as notas '+'acima da repetição '+_nRep+'. Nada foi salvo.');
    return;
  }
  if(_forasRep && !confirm('Com '+_nRep+' '+_nP(_nRep,'repetição','repetições')+', '+_forasRep+' '+_nP(_forasRep,'parcela lançada fica','parcelas lançadas ficam')+' fora de todas as contas.\n\nSalvar assim mesmo?')) return;

  /* Capacidade acima do que cabe no equipamento do método: quase sempre a unidade
     trocada. Pergunta antes de gravar; a Calc só avisava depois. */
  var _capLim=_capFrascoLimiteL(s, curV), _capOld=null;
  try{ _capOld=((data[curV].estudos||[]).find(function(x){ return x.id===s.id; })||{}).capacidadeFrasco; }catch(e){}
  if(s.capacidadeFrasco>_capLim && _numBR(_capOld,0)!==s.capacidadeFrasco &&
     !confirm('Capacidade do frasco: '+String(s.capacidadeFrasco).replace('.',',')+' L.\n\n'+
              'Para este método o esperado é até '+_capLim+' L. Se quis dizer '+
              String(Math.round(s.capacidadeFrasco*1000)/1000).replace('.',',')+' mL, troque a unidade para mL.\n\n'+
              'Salvar assim mesmo?')){
    studyEditStep=4; renderStudyEditModal();
    setTimeout(function(){ var c=document.getElementById('seCapFrasco'); if(c&&c.focus) c.focus(); },50);
    return;
  }

  /* A receita manda; o texto é derivado dela. A tela já impede editar a dose de um
     tratamento com receita, mas isso só vale daqui para a frente: um estudo em que
     alguém digitou "2 L/ha" enquanto a receita dizia 1 guarda a divergência para
     sempre — o cálculo usa a receita e a tabela, o relatório e a exportação mostram
     o texto velho. É o mesmo caso da §7-bis: o campo sumiu da tela, mas o dado
     errado não some sozinho. Ressincronizar ao salvar cura os que já divergiram, e
     nos que estão certos não muda um caractere. */
  var _dessinc=[];
  (s.tratamentos||[]).forEach(function(t){
    if(!t || !(typeof tratTemReceita==='function' && tratTemReceita(t))) return;
    var pAntes=t.produto, dAntes=t.dose;
    try{ _tratSincronizaTexto(t); }catch(e){ return; }
    if(pAntes!==t.produto || dAntes!==t.dose)
      _dessinc.push((t.id||'?')+': "'+(dAntes||'')+'" → "'+(t.dose||'')+'"');
  });

  gerarAvaliacoesAuto(s);
  if(s.randomizado) ensureStudyRandomizacao(s);
  else s.randomizacao=null;

  var q=data[curV];
  if(!q.estudos)q.estudos=[];
  var idx=q.estudos.findIndex(function(x){return x.id===s.id});

  var action = '';
  var details = '';
  if(idx>=0) {
    action = 'Alteração do Estudo';
    var old = q.estudos[idx];
    var changes = [];
    if(old.codigo !== s.codigo) changes.push('Código: "' + old.codigo + '" -> "' + s.codigo + '"');
    if(old.descricao !== s.descricao) changes.push('Descrição alterada');
    if((old.tipoEstudo||'') !== s.tipoEstudo) changes.push('Tipo de estudo: "' + (old.tipoEstudo||'—') + '" -> "' + (s.tipoEstudo||'—') + '"');
    if((old.cultura||'') !== s.cultura) changes.push('Cultura do estudo: "' + (old.cultura||'herdada da quadra') + '" -> "' + (s.cultura||'herdada da quadra') + '"');
    if((old.variedade||'') !== s.variedade) changes.push('Variedade do estudo: "' + (old.variedade||'herdada da quadra') + '" -> "' + (s.variedade||'herdada da quadra') + '"');
    if((old.plantio||'') !== s.plantio) changes.push('Plantio do estudo: "' + (old.plantio||'herdado da quadra') + '" -> "' + (s.plantio||'herdado da quadra') + '"');
    if(old.dataInicio !== s.dataInicio) changes.push('Início: ' + (isoToBR(old.dataInicio)||old.dataInicio||'—') + ' → ' + (isoToBR(s.dataInicio)||s.dataInicio||'—'));
    if(old.numAplicacoes !== s.numAplicacoes) changes.push('Nº Apls: ' + old.numAplicacoes + ' -> ' + s.numAplicacoes);
    if(old.intervaloDias !== s.intervaloDias) changes.push('Intervalo: ' + old.intervaloDias + ' -> ' + s.intervaloDias);
    if(old.numRepeticoes !== s.numRepeticoes) changes.push('Repetições: ' + old.numRepeticoes + ' -> ' + s.numRepeticoes);
    if(_numBR(old.volumeMorto,0) !== s.volumeMorto) changes.push('Volume morto (mL): ' + _numBR(old.volumeMorto,0) + ' -> ' + s.volumeMorto);
    if(_numBR(old.numFrascos,1) !== s.numFrascos) changes.push('Frascos/preparo: ' + _numBR(old.numFrascos,1) + ' -> ' + s.numFrascos);
    if(_numBR(old.capacidadeFrasco,0) !== s.capacidadeFrasco) changes.push('Capacidade do frasco (L): ' + _numBR(old.capacidadeFrasco,0) + ' -> ' + s.capacidadeFrasco);
    /* preparo no laboratório entra na mesma trilha de auditoria BPL */
    if(_numBR(old.labVolumeMl,50) !== s.labVolumeMl) changes.push((s.tipoEstudo==='Fungo in vitro'?'Volume de meio (mL): ':'Volume do pote (mL): ') + _numBR(old.labVolumeMl,50) + ' -> ' + s.labVolumeMl);
    if(JSON.stringify(old.arena||{}) !== JSON.stringify(s.arena||{})) changes.push('Unidade experimental (arena): ' + (arenaResumoTexto(old)||'—') + ' -> ' + (arenaResumoTexto(s)||'—'));
    if(JSON.stringify(old.bioensaio||{}) !== JSON.stringify(s.bioensaio||{})){
      var _bioAntes='—', _bioDepois='—';
      try{ _bioAntes=bioensaioResumoTexto(old,curV)||'—'; _bioDepois=bioensaioResumoTexto(s,curV)||'—'; }catch(e){}
      changes.push('Protocolo do bioensaio: ' + _bioAntes + ' -> ' + _bioDepois);
    }
    if((old.labFonteTipo||'gL') !== s.labFonteTipo) changes.push('Fonte do produto (lab): "' + (old.labFonteTipo||'gL') + '" -> "' + s.labFonteTipo + '"');
    if(String(old.labFonteValor||'') !== String(s.labFonteValor||'')) changes.push('Valor da fonte (lab): "' + (old.labFonteValor||'—') + '" -> "' + (s.labFonteValor||'—') + '"');
    if(String(old.labPureza||'') !== String(s.labPureza||'')) changes.push('Pureza (lab): "' + (old.labPureza||'—') + '" -> "' + (s.labPureza||'—') + '"');
    if(String(old.labDensidade||'') !== String(s.labDensidade||'')) changes.push('Densidade (lab): "' + (old.labDensidade||'—') + '" -> "' + (s.labDensidade||'—') + '"');
    if((old.doseModo||'campo') !== s.doseModo) changes.push('Definição da dose: "' + (old.doseModo||'campo') + '" -> "' + s.doseModo + '"');
    /* "(não declarada)" precisa aparecer com todas as letras na auditoria: a
       passagem de não-declarada para g/ha é justamente a decisão que se quer
       poder reler depois, e um par de aspas vazias não conta essa história. */
    var _duAntes=(old.doseUnidade||'(não declarada)'), _duDepois=(s.doseUnidade||'(não declarada)');
    if(_duAntes !== _duDepois) changes.push('Unidade da dose: "' + _duAntes + '" -> "' + _duDepois + '"');
    var _tdif=[];
    if(JSON.stringify(old.tratamentos) !== JSON.stringify(s.tratamentos)){
      _tdif=_tratDiferencas(old.tratamentos, s.tratamentos);
      changes.push(_tdif.length ? ('Tratamentos: '+_tdif.join('; ')) : 'Tratamentos/Protocolo modificados (detalhes internos)');
    }
    details = changes.length ? changes.join(', ') : 'Nenhuma alteração nos campos principais';
    /* Estudo já em execução: mudar tratamento, dose, repetições ou calendário
       depois da 1ª aplicação muda o que o campo recebeu. Não se proíbe (pode ser
       correção de digitação), mas se pergunta e se pede o motivo para a trilha. */
    var _execAntes=(old.aplicacoes||[]).length;
    var _estrut=_tdif.length || old.numRepeticoes!==s.numRepeticoes || old.numAplicacoes!==s.numAplicacoes ||
                old.intervaloDias!==s.intervaloDias || old.dataInicio!==s.dataInicio || _duAntes!==_duDepois;
    var _motExec='';
    if(_execAntes && _estrut && !(window.ProtocoloVivoCore && window.ProtocoloVivoCore.info(s).aprovado)){
      _motExec=prompt('Este estudo já tem '+_execAntes+' '+_nP(_execAntes,'aplicação registrada','aplicações registradas')+'. Você está mudando:\n\n• '+
        changes.slice(0,8).join('\n• ')+(changes.length>8?'\n• …':'')+
        '\n\nO que já foi aplicado não muda. Se foi o CAMPO que saiu diferente do planejado, cancele e use "Registrar desvio".\n\nMotivo da alteração (vai para a trilha):','');
      if(_motExec===null) return;
      _motExec=String(_motExec).trim();
      if(!_motExec){ alert('Informe o motivo. Nada foi salvo.'); return; }
    }
    /* §6 — protocolo APROVADO não se edita em silêncio. Mudou campo do protocolo:
       vira emenda, com motivo, e o protocolo ganha nova versão. Sem motivo o
       estudo não é salvo — o editor continua aberto com o que foi digitado. */
    var _PV=window.ProtocoloVivoCore;
    if(_PV && _PV.info(s).aprovado){
      var _dif=_PV.diferencas(_PV.retrato(old), _PV.retrato(s));
      if(_dif.length){
        /* Sem papel para emendar, nada é salvo: o editor continua aberto. */
        if(!_papelPermite('emendar')) return;
        var _vAt=_PV.info(s).versao;
        var _mot=prompt('O protocolo está APROVADO (versão '+_vAt+'). Estas mudanças viram a EMENDA '+((s.emendas||[]).length+1)+
          ' e o protocolo passa à versão '+(_vAt+1)+':\n\n• '+_dif.slice(0,10).map(_PV.textoDiferenca).join('\n• ')+
          (_dif.length>10?('\n• … e mais '+(_dif.length-10)):'')+
          '\n\nSe o que mudou foi só a EXECUÇÃO (o protocolo continua valendo), cancele e use "Registrar desvio".\n\nMotivo da emenda:');
        if(_mot===null) return;
        _mot=String(_mot).trim();
        if(!_mot){ alert('Emenda sem motivo não é registrada, e sem emenda o protocolo aprovado não muda. Nada foi salvo.'); return; }
        var _em=_PV.emendar(old, s, _mot, {em:new Date().toISOString(),
          por:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'', nome:_nomeParaAssinatura()});
        if(_em) logStudyAuditInObject(s,'Emenda ao protocolo',
          'Emenda '+_em.n+' — versão '+_em.versaoDe+' → '+_em.versaoPara+': '+_em.mudancas.map(_PV.textoDiferenca).join(' · '),
          {motivo:_mot, emenda:_em.n});
      }
    }
  } else {
    action = 'Criação do Estudo';
    details = 'Código: "' + s.codigo + '", ' + s.tratamentos.length + ' tratamentos, ' + s.numRepeticoes + ' repetições.';
  }
  logStudyAuditInObject(s, action, details, (typeof _motExec!=='undefined'&&_motExec)?{motivo:_motExec}:undefined);
  /* Correção de dado gravado nunca é silenciosa: quem ler a trilha precisa saber
     que a dose exibida mudou, e para qual valor. */
  if(_dessinc.length)
    logStudyAuditInObject(s, 'Dose ressincronizada com a receita',
      'A dose escrita divergia da receita estruturada e foi refeita a partir dela — '+
      _dessinc.join(' · '), {origem:'derivada', tratamentos:_dessinc.length});
  s._ts=_agoraTS(); /* carimbo: no merge, a edição mais nova vence */

  /* Configuração do drone vinda do planejamento no mapa: só vira do estudo
     quando ele é salvo, e nunca viaja no próprio estudo. */
  var _plDr=s._planoDrone; delete s._planoDrone;
  if(_plDr && typeof calcDroneConfigGravar==='function') calcDroneConfigGravar(curV,s.id,_plDr);

  if(idx>=0)q.estudos[idx]=s;
  else q.estudos.push(s);

  save();
  _stxToast('✓ Estudo salvo!');
  /* Criado a partir do catálogo: a ficha nova volta para o catálogo ("‹ Estudos"). */
  var _orNovo=window._origemNovoEstudo; window._origemNovoEstudo=null;
  closeStudyEditV2();
  openStudyDetail(curV,s.id,_orNovo||undefined);
}

function closeStudyEditV2(){
  document.getElementById("seOvl").classList.remove("open");
  /* Cancelar um estudo novo aberto pelo catálogo devolve ao catálogo, com a busca e os filtros de antes. */
  var _orNovo=window._origemNovoEstudo; window._origemNovoEstudo=null;
  if(_orNovo && typeof window.abrirEstudosCampo==='function') window.abrirEstudosCampo(_orNovo);
  _seCompNovoIdx=null; _seCompItemNovoIdx=null;
  workingStudy=null;
}

/* ============ EDIT APLICAÇÃO INDIVIDUAL ============ */
var editingAplId=null;
var editingAvId=null;
var draftAp=null; /* aplicação nova pendente, não salva ainda */
var draftAv=null; /* avaliação nova pendente, não salva ainda */

function _nextAplData(study){ /* data padrão da nova aplicação = próxima aplicação PROGRAMADA ainda não registrada (em vez de "hoje") */
  try{ var evs=(typeof studyEventsV2==='function')?studyEventsV2(study):[];
    for(var i=0;i<evs.length;i++){ var e=evs[i];
      if(e.type==='apl' && !e.realizada && e.date && e.date.getFullYear){
        var d=e.date, m=d.getMonth()+1, day=d.getDate();
        return d.getFullYear()+'-'+(m<10?'0':'')+m+'-'+(day<10?'0':'')+day;
      }
    }
  }catch(e){}
  return todayISO();
}
/* ===== Janela da aplicação: clima inicial/final + tempo (BPL / modelo) ===== */
function _aplAtual(){
  try{ var q=data[curV], st=(q&&q.estudos||[]).find(function(s){return s.id===curSid;}); if(!st) return null;
    if(editingAplId==='__new__') return draftAp;
    return (st.aplicacoes||[]).find(function(a){return a.id===editingAplId;})||null;
  }catch(e){ return null; }
}
/* Clima inicial para exportar: o da estação/modelo no ▶ Iniciar; sem rede
   (clima_falhou), o que a pessoa mediu e digitou em "Condições e execução".
   Antes a planilha saía com T/UR/vento iniciais em branco nesse caso. */
function _aplClimaIni(a){
  var tem=function(c){ return c && (c.temp!=null || c.umidade!=null || c.vento!=null); };
  var ci=a&&a.inicio&&a.inicio.clima; if(tem(ci)) return ci;
  var cc=a&&a.carimbo&&a.carimbo.clima; if(tem(cc)) return cc;
  var co=a&&a.condicoes, num=function(x){ var n=parseFloat(String(x==null?'':x).replace(',','.')); return isFinite(n)?n:null; };
  if(co && (co.temp!=null||co.umidade!=null||co.vento!=null)) return {fonte:'manual', temp:num(co.temp), umidade:num(co.umidade), vento:num(co.vento)};
  return ci||cc||{};
}
function _aplDur(ap){ try{ if(ap&&ap.inicio&&ap.fim&&ap.inicio.ts&&ap.fim.ts){ var ms=ap.fim.ts-ap.inicio.ts; if(ms>=0){ var min=Math.round(ms/60000); return min>=60?(Math.floor(min/60)+'h'+(min%60?(' '+(min%60)+'min'):'')):(min+'min'); } } }catch(e){} return ''; }
function _aplRenderClimaBox(){
  var box=document.getElementById('aplClimaBox'); if(!box) return; var ap=_aplAtual();
  var _hoje=(typeof todayISO==='function')?todayISO():'';
  var _labIF=false; try{ _labIF=isQuadraLab(curV); }catch(e){}
  /* na bancada o clima da estação não descreve a sala: só a hora */
  function ln(rot,o){ if(!o) return '<div style="color:var(--text-3,#8aa88a)">'+rot+': —</div>'; var cl=_labIF?{}:(o.clima||{});
    /* Dia junto quando não é hoje — sem ele, "08:14" de uma aplicação de ontem
       se lê como sendo de hoje, que é exatamente a confusão que se quer evitar. */
    var _d=(o.data&&o.data!==_hoje)?(((typeof isoToBR==='function'&&isoToBR(o.data))||o.data)+' '):'';
    return '<div><b style="color:var(--accent,#37d684)">'+rot+'</b> '+esc(_d+(o.hora||''))+(cl.temp!=null?' · '+String(cl.temp).replace('.',',')+' °C':'')+(cl.umidade!=null?' · '+'UR '+Math.round(cl.umidade)+' %':'')+(cl.vento!=null?' · vento '+String(cl.vento).replace('.',',')+' km/h':'')+(cl.fonte==='manual'?' <span style="font-size:11px;opacity:.7">(medição manual)</span>':'')+(cl.clima_falhou?' <span style="color:var(--ag-warn,#fbbf24);font-size:11px">'+(rot==='Início'?'(sem rede — condições iniciais nos campos abaixo)':'(sem clima — só horário)')+'</span>':'')+'</div>'; }
  var dur=_aplDur(ap);
  /* Nada marcado ainda: uma linha só diz o que os botões fazem. */
  if(!(ap&&(ap.inicio||ap.fim))){ box.innerHTML='<div style="color:var(--text-3,#8aa88a)">'+(_labIF?'Toque em Iniciar e Terminar na hora: a hora de cada momento fica gravada.':'Toque em Iniciar e Terminar na hora: a hora e o clima de cada momento ficam gravados.')+'</div>'; return; }
  box.innerHTML=ln('Início',ap&&ap.inicio)+ln('Fim',ap&&ap.fim)+(dur?('<div style="margin-top:4px;color:var(--accent,#37d684)">⏱ Tempo de aplicação: <b>'+dur+'</b></div>'):'');
}
function aplMarcarClima(qual){
  var ap=_aplAtual(); if(!ap){ if(typeof _stxToast==='function')_stxToast('Abra a aplicação primeiro'); return; }
  if(qual==='fim' && !ap.inicio){ if(typeof _stxToast==='function')_stxToast('Marque o Início primeiro'); return; }
  /* A data que manda é a DO FORMULÁRIO — mesmo antes de salvar. Marcar "agora" numa
     aplicação de ontem gravava a hora de quem digita e o clima de hoje: nem o
     horário nem o tempo eram os da pulverização. Em dia passado a hora é
     perguntada, e o clima vem daquele instante na estação. */
  var _elD=document.getElementById('aeData');
  var hoje=(typeof todayISO==='function')?todayISO():'';
  var dia=String((_elD&&_elD.value)||ap.data||hoje).slice(0,10);
  /* ▶/⏹ é "AGORA". O formulário nasce com a data PLANEJADA (amanhã, por exemplo):
     carimbar a hora de agora nessa data gravava a aplicação no futuro, com o ts
     de hoje discordando da própria data. Data futura: o carimbo é de hoje, e a
     data do formulário acompanha — perguntando antes. */
  if(dia && hoje && dia>hoje){
    var _brD=((typeof isoToBR==='function')&&isoToBR(dia))||dia, _brH=((typeof isoToBR==='function')&&isoToBR(hoje))||hoje;
    if(!confirm('A data desta aplicação está em '+_brD+' (planejada, no futuro).\n\n'+(qual==='inicio'?'Iniciar':'Terminar')+' agora registra a aplicação com a data de hoje, '+_brH+'.\n\nOK = mudar a data para hoje · Cancelar = não marcar')) return;
    dia=hoje; if(_elD) _elD.value=hoje;
  }
  var now=new Date(), hora=_agNowHHMM();
  var passado=!!(dia && hoje && dia<hoje);
  /* A hora de início digitada no campo é a do campo. Se ela difere da hora de
     agora (aplicação de hoje lançada depois), pergunta, sugerindo a do campo,
     em vez de gravar a hora de quem digita. */
  var _elH=document.getElementById('aeHora'), _hc=(qual==='inicio'&&_elH)?String(_elH.value||'').slice(0,5):'';
  function _min(hh){ var m=String(hh||'').match(/^(\d{1,2}):(\d{2})/); return m?(+m[1]*60+(+m[2])):NaN; }
  var _difere=!!(_hc && Math.abs(_min(_hc)-_min(hora))>10);
  if(passado || _difere){
    var _sug=_hc||(ap[qual]&&ap[qual].hora)||hora;
    var _r=prompt((passado?('Aplicação de '+(((typeof isoToBR==='function')&&isoToBR(dia))||dia)+'.\n'):'')+'Que horas foi o '+(qual==='inicio'?'INÍCIO':'FIM')+'? (HH:MM)', _sug);
    if(_r===null) return;
    _r=String(_r).trim().replace(/[hH]/,':');
    var _m=_r.match(/^(\d{1,2}):(\d{2})$/);
    if(!_m || +_m[1]>23 || +_m[2]>59){ if(typeof _stxToast==='function')_stxToast('Hora inválida — use HH:MM'); return; }
    hora=(_m[1].length<2?'0':'')+_m[1]+':'+_m[2];
  }
  var ts=now.getTime();
  if(passado || _difere){ var _ep=_agLocalEpoch(dia,hora); if(isFinite(_ep))ts=_ep; }
  var btn=document.getElementById(qual==='inicio'?'aplIniBtn':'aplFimBtn'); if(btn){ btn.disabled=true; var _t=btn.textContent; btn.textContent='Clima…'; btn._txt=_t; }
  function done(cl){
    ap[qual]={ ts:ts, data:dia, hora:hora, clima: cl?{fonte:cl.fonte, temp:cl.temp, umidade:cl.umidade, vento:cl.vento, vpd:cl.vpd, chuva:cl.chuva}:{clima_falhou:true} };
    if(qual==='inicio'){ var _eh=document.getElementById('aeHora'); if(_eh && !_eh.value) _eh.value=hora; }
    if(qual==='inicio' && cl){ try{ _aplCondPreencherClima(cl); }catch(e){} }
    if(btn){ btn.disabled=false; if(btn._txt)btn.textContent=btn._txt; }
    _aplRenderClimaBox();
    /* salva já (o horário/clima é dado de campo no momento — não pode depender de lembrar de Salvar) */
    try{ if(typeof save==='function') save(); if(typeof setUnsavedChanges==='function')setUnsavedChanges(true); if(typeof cloudSaveSoon==='function')cloudSaveSoon(); }catch(e){}
    if(typeof _stxToast==='function')_stxToast((qual==='inicio'?'Início':'Fim')+' registrado · '+hora+(cl&&cl.temp!=null?(' · '+cl.temp+'°C'):''));
    /* Sem rede no FIM: as condições iniciais têm os campos de "Condições e
       execução", as finais não tinham onde ir — e a BPL pede as duas. Pergunta
       o que foi medido agora (termo-higrômetro, anemômetro). Tudo opcional. */
    if(qual==='fim' && !cl && typeof _formulario==='function'){
      _formulario({titulo:'Condições no fim ('+hora+')', sub:'Sem rede para buscar o clima. Digite o que mediu agora no campo; em branco fica sem.', ok:'Gravar',
        campos:[{id:'temp',rotulo:'Temperatura (°C)',placeholder:'ex.: 29'},{id:'umidade',rotulo:'Umidade relativa (%)',placeholder:'ex.: 61'},{id:'vento',rotulo:'Vento (km/h)',placeholder:'ex.: 8'}]},
        function(v){
          var n=function(x){ x=String(x||'').replace(',','.').trim(); if(!x) return null; var f=parseFloat(x); return isFinite(f)?f:NaN; };
          var t=n(v.temp), u=n(v.umidade), ve=n(v.vento);
          if([t,u,ve].some(function(x){ return x!==null && isNaN(x); })) return 'Use só números (vírgula ou ponto).';
          if(u!==null && (u<0||u>100)) return 'Umidade vai de 0 a 100%.';
          if(t===null && u===null && ve===null) return '';
          var ap2=_aplAtual(); if(!ap2||!ap2.fim) return '';
          ap2.fim.clima={fonte:'manual', temp:t, umidade:u, vento:ve};
          _aplRenderClimaBox();
          try{ if(typeof save==='function') save(); if(typeof setUnsavedChanges==='function')setUnsavedChanges(true); }catch(e){}
          return '';
        });
    }
  }
  try{ _carimboClima(curV, dia, (passado?hora:null), function(cl){ done(cl); }); }catch(e){ done(null); }
}
/* ===== CONDIÇÕES E EXECUÇÃO DA APLICAÇÃO + CORREÇÃO COM MOTIVO ===============
   Achados de uso (09/12/2026), registrando uma aplicação no campo:
   - sem rede, a aplicação ficava sem clima nenhum: não havia onde digitar a
     temperatura, a UR e o vento medidos com o termo-higrômetro e o anemômetro;
   - aplicador, equipamento, bicos e pressão (o que o relatório BPL pede) não
     tinham campo;
   - "Hora" e "▶ Iniciar" eram duas horas para a mesma coisa, e o Iniciar
     gravava a hora de quem digita, não a do campo;
   - aplicação registrada não podia ser corrigida, só excluída.
   O que veio da estação entra marcado como tal; o que a pessoa digita vira
   "medição manual". Corrigir pede motivo e grava de -> para na trilha. */
var _aplBase=null, _aplReopen=null;
var APL_COND_CAMPOS=[
  ['temp','Temperatura (°C)','num'],['umidade','Umidade relativa (%)','num'],
  ['vento','Vento (km/h)','num'],['ventoDir','Direção do vento','dir'],['ceu','Céu','ceu'],
  ['aplicador','Aplicador','txt'],['equipamento','Equipamento','txt'],
  ['bicos','Bicos / pontas','txt'],['pressao','Pressão de trabalho','txt'],
  /* bancada: o que a Torre de Potter registra (o depósito pesado por área) */
  ['deposito','Depósito (mg/cm²)','num']];
var APL_DIRS=['N','NE','L','SE','S','SO','O','NO'];
var APL_CEU=[['limpo','Céu limpo'],['poucas','Poucas nuvens'],['parcial','Parcialmente nublado'],['nublado','Nublado'],['garoa','Garoa']];
var APL_FONTE_ROT={estacao:'estação',modelo:'modelo meteorológico',manual:'medição manual',anterior:'da aplicação anterior',protocolo:'do protocolo'};
function _aplGrausDir(g){ g=parseFloat(g); if(!isFinite(g)) return ''; return APL_DIRS[Math.round((((g%360)+360)%360)/45)%8]; }
function _aplFonteClima(cl){ return (cl&&String(cl.fonte||'').indexOf('estacao')===0)?'estacao':'modelo'; }
function _aplCondInicial(study, ap){
  var vals={}, fonte={};
  var c=ap&&ap.condicoes;
  if(c){ APL_COND_CAMPOS.forEach(function(f){ if(c[f[0]]!=null&&c[f[0]]!==''){ vals[f[0]]=c[f[0]]; fonte[f[0]]=(c.fonte&&c.fonte[f[0]])||'manual'; } }); return {vals:vals,fonte:fonte}; }
  /* Quem aplica, com que equipamento, bico e pressão quase sempre se repete:
     vem da aplicação anterior deste estudo, marcado como tal. */
  var ant=(study.aplicacoes||[]).filter(function(a){ return a&&a.id!==(ap&&ap.id)&&a.condicoes; })
    .sort(function(a,b){ return String(b.data||'').localeCompare(String(a.data||'')); })[0];
  ['aplicador','equipamento','bicos','pressao'].forEach(function(k){ if(ant&&ant.condicoes[k]){ vals[k]=ant.condicoes[k]; fonte[k]='anterior'; } });
  if(!vals.equipamento){
    var eq=(study.protocolo&&study.protocolo.equipamento)||'';
    /* Torre de Potter só no bioensaio de Potter: a placa (meio envenenado) e a
       folha destacada não passam pela torre. */
    if(!eq){ try{ var _usados=(!isQuadraLab(curV)&&typeof studyMetodosUsados==='function')?studyMetodosUsados(study,curV):[];
      if(_usados.length) eq=_usados.map(function(m){ return APLIC_METODOS[m]; }).join(' + ');
      else{ var _bm=isQuadraLab(curV)?bioensaioMetodo(study,curV):''; if(!isQuadraLab(curV)||_bm==='potter'||_bm==='granulado') eq=APLIC_METODOS[studyMetodo(study,curV)]||''; } }catch(e){} }
    if(eq){ vals.equipamento=eq; fonte.equipamento='protocolo'; }
  }
  /* O clima marcado no ▶ Iniciar é o do momento da aplicação. */
  var ci=ap&&ap.inicio&&ap.inicio.clima;
  try{ if(isQuadraLab(curV)) ci=null; }catch(e){}   /* bancada: a sala, não a estação */
  if(ci&&!ci.clima_falhou){
    if(ci.temp!=null){ vals.temp=Math.round(ci.temp*10)/10; fonte.temp=_aplFonteClima(ci); }
    if(ci.umidade!=null){ vals.umidade=Math.round(ci.umidade); fonte.umidade=_aplFonteClima(ci); }
    if(ci.vento!=null){ vals.vento=Math.round(ci.vento*10)/10; fonte.vento=_aplFonteClima(ci); }
  }
  return {vals:vals,fonte:fonte};
}
function _aplCondTag(k,f){ return '<span id="aeCondF_'+k+'" style="font-weight:400;opacity:.7;text-transform:none;letter-spacing:0">'+(f?(' · '+esc(APL_FONTE_ROT[f]||f)):'')+'</span>'; }
function _aplCondHtml(study, ap){
  var ini=_aplCondInicial(study, ap), v=ini.vals, fo=ini.fonte;
  function campo(f){
    var k=f[0], val=(v[k]==null?'':String(v[k])), at=' id="aeCond_'+k+'" data-fonte="'+esc(fo[k]||'')+'" oninput="_aplCondManual(this)" onchange="_aplCondManual(this)"';
    var inp;
    if(f[2]==='dir') inp='<select'+at+'><option value="">—</option>'+APL_DIRS.map(function(d){ return '<option'+(d===val?' selected':'')+'>'+d+'</option>'; }).join('')+'</select>';
    else if(f[2]==='ceu') inp='<select'+at+'><option value="">—</option>'+APL_CEU.map(function(c){ return '<option value="'+c[0]+'"'+(c[0]===val?' selected':'')+'>'+esc(c[1])+'</option>'; }).join('')+'</select>';
    else inp='<input type="text"'+(f[2]==='num'?' inputmode="decimal"':'')+at+' value="'+esc(f[2]==='num'?val.replace('.',','):val)+'">';
    return '<div class="se-field"><label>'+esc(f[1])+_aplCondTag(k,fo[k])+'</label>'+inp+'</div>';
  }
  var h='<div class="se-field"><label>Condições e execução</label>'+
    '<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:0 0 6px">O que for digitado fica marcado como medição manual.</div>';
  /* Bancada não tem vento, céu nem bico: perguntar isso no laboratório era
     ruído (uso 2, #53). Fica sala, quem aplicou, o equipamento, a pressão e o
     depósito pesado. */
  var _lab=false; try{ _lab=isQuadraLab(curV); }catch(e){}
  if(_lab){
    h+='<div class="se-row">'+campo(APL_COND_CAMPOS[0])+campo(APL_COND_CAMPOS[1])+'</div>';
    h+='<div class="se-row">'+campo(APL_COND_CAMPOS[5])+campo(APL_COND_CAMPOS[6])+'</div>';
    /* pressão e depósito pesado são da Torre de Potter */
    var _bmC=''; try{ _bmC=bioensaioMetodo(study,curV); }catch(e){}
    if(_bmC==='potter') h+='<div class="se-row">'+campo(APL_COND_CAMPOS[8])+campo(APL_COND_CAMPOS[9])+'</div>';
    return h+'</div>';
  }
  h+='<div class="se-row">'+campo(APL_COND_CAMPOS[0])+campo(APL_COND_CAMPOS[1])+'</div>';
  h+='<div class="se-row">'+campo(APL_COND_CAMPOS[2])+campo(APL_COND_CAMPOS[3])+campo(APL_COND_CAMPOS[4])+'</div>';
  h+='<div class="se-row">'+campo(APL_COND_CAMPOS[5])+campo(APL_COND_CAMPOS[6])+'</div>';
  h+='<div class="se-row">'+campo(APL_COND_CAMPOS[7])+campo(APL_COND_CAMPOS[8])+'</div>';
  return h+'</div>';
}
function _aplCondManual(el){
  if(!el) return;
  el.setAttribute('data-fonte', String(el.value||'').trim()?'manual':'');
  var k=String(el.id||'').replace('aeCond_',''), t=document.getElementById('aeCondF_'+k);
  if(t) t.textContent=String(el.value||'').trim()?(' · '+APL_FONTE_ROT.manual):'';
  /* Temperatura, UR e vento digitados mudam a conferência da janela. */
  if(k==='temp'||k==='umidade'||k==='vento'){ try{ _janelaAoMudar(); }catch(e){} }
}
/* Clima chegou depois de a folha abrir: preenche só o que ainda está vazio. */
function _aplCondPreencherClima(cl){
  if(!cl) return;
  var f=_aplFonteClima(cl);
  [['temp',cl.temp,1],['umidade',cl.umidade,0],['vento',cl.vento,1],['ventoDir',_aplGrausDir(cl.vento_dir),null]].forEach(function(x){
    var el=document.getElementById('aeCond_'+x[0]); if(!el||String(el.value||'').trim()||x[1]==null||x[1]==='') return;
    el.value=(x[2]==null)?x[1]:String(Math.round(x[1]*Math.pow(10,x[2]))/Math.pow(10,x[2])).replace('.',',');
    el.setAttribute('data-fonte',f);
    var t=document.getElementById('aeCondF_'+x[0]); if(t) t.textContent=' · '+APL_FONTE_ROT[f];
  });
}
function _aplCondLer(){
  var out={}, fonte={}, algum=false;
  APL_COND_CAMPOS.forEach(function(f){
    var el=document.getElementById('aeCond_'+f[0]); if(!el) return;
    var raw=String(el.value||'').trim(); if(!raw) return;
    var val=raw;
    if(f[2]==='num'){ var n=_numBR(raw,NaN); if(!isFinite(n)) return; val=n; }
    out[f[0]]=val; fonte[f[0]]=el.getAttribute('data-fonte')||'manual'; algum=true;
  });
  if(!algum) return null;
  out.fonte=fonte; return out;
}
function _aplCondTexto(c){
  if(!c) return '';
  var p=[], cl=[];
  if(c.temp!=null) cl.push(String(c.temp).replace('.',',')+' °C');
  if(c.umidade!=null) cl.push(String(c.umidade).replace('.',',')+'% UR');
  if(c.vento!=null||c.ventoDir) cl.push('vento '+(c.vento!=null?String(c.vento).replace('.',',')+' km/h':'')+(c.ventoDir?(' '+c.ventoDir):''));
  if(c.ceu){ var ce=APL_CEU.filter(function(x){ return x[0]===c.ceu; })[0]; cl.push((ce?ce[1]:c.ceu).toLowerCase()); }
  if(cl.length){
    var fs={}; ['temp','umidade','vento'].forEach(function(k){ if(c.fonte&&c.fonte[k]) fs[APL_FONTE_ROT[c.fonte[k]]||c.fonte[k]]=1; });
    p.push(cl.join(' · ')+(Object.keys(fs).length?(' ('+Object.keys(fs).join(', ')+')'):''));
  }
  if(c.aplicador) p.push('aplicador '+c.aplicador);
  if(c.equipamento) p.push(c.equipamento);
  if(c.bicos) p.push('bicos '+c.bicos);
  if(c.pressao) p.push(String(c.pressao));
  if(c.deposito!=null&&c.deposito!=='') p.push('depósito '+String(c.deposito).replace('.',',')+' mg/cm²');
  return p.join(' · ');
}
/* Sem leitura de estação, a conferência da janela usa a medição manual. */
function _aplCondClima(c){
  if(!c||(c.temp==null&&c.umidade==null&&c.vento==null)) return null;
  return {fonte:'manual', temp:(c.temp!=null?c.temp:null), umidade:(c.umidade!=null?c.umidade:null), vento:(c.vento!=null?c.vento:null)};
}
function _aplValorBR(v){ v=(v==null?'':String(v)); if(v==='') return '(vazio)'; if(/^\d{4}-\d{2}-\d{2}$/.test(v)) return v.slice(8,10)+'/'+v.slice(5,7)+'/'+v.slice(0,4); return /^-?\d+(\.\d+)?$/.test(v)?v.replace('.',','):v; }
/* O que mudou na aplicação desde que a folha abriu (data, hora, BBCH, início,
   fim, condições). Obs entra só como "alteradas", como sempre foi. */
function _aplDiff(base, ap){
  var out=[];
  function cmp(campo,a,b){ a=(a==null?'':String(a)); b=(b==null?'':String(b)); if(a!==b) out.push({campo:campo,de:a,para:b}); }
  cmp('Data',base.data,ap.data); cmp('Hora de início',base.hora,ap.hora); cmp('BBCH',base.bbch,ap.bbch);
  cmp('Início (▶)',base.inicio&&base.inicio.hora,ap.inicio&&ap.inicio.hora);
  cmp('Fim (⏹)',base.fim&&base.fim.hora,ap.fim&&ap.fim.hora);
  var cb=base.condicoes||{}, ca=ap.condicoes||{};
  APL_COND_CAMPOS.forEach(function(f){ cmp(f[1],cb[f[0]],ca[f[0]]); });
  if(String(base.obs||'')!==String(ap.obs||'')) out.push({campo:'Obs',de:'',para:'',obs:true});
  return out;
}
function _aplDiffTexto(m){
  if(!m.length) return 'Nenhuma alteração de conteúdo';
  return m.map(function(c){ return c.obs?'Obs alteradas':(c.campo+': '+_aplValorBR(c.de)+' -> '+_aplValorBR(c.para)); }).join('; ');
}
/* Corrigir uma aplicação registrada: pede o motivo antes de abrir. */
function corrigirAplicacao(id){
  var qid=curV, sid=curSid;
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  var m=prompt('Corrigir a aplicação registrada (exigência BPL).\nDescreva o MOTIVO da correção:','');
  if(m===null) return;
  m=String(m).trim();
  if(!m){ alert('A correção precisa de um motivo. Nada foi aberto.'); return; }
  _aplReopen={id:id, motivo:m};
  openStudyEditAplicacao(id);
}
/* Fechou sem Salvar: o ▶ Iniciar e o ⏹ Terminar já gravaram na hora. Se
   mudaram, isso entra na trilha (com o motivo, se era uma correção). */
function _aplTrilhaPendente(){
  var b=_aplBase, r=_aplReopen; _aplBase=null; _aplReopen=null;
  if(!b||!editingAplId||editingAplId==='__new__') return false;
  var q=data[curV], study=q&&(q.estudos||[]).find(function(s){ return s.id===curSid; });
  var ap=study&&(study.aplicacoes||[]).find(function(a){ return a.id===b.id; });
  if(!ap) return false;
  var m=_aplDiff(b, ap).filter(function(c){ return c.campo==='Início (▶)'||c.campo==='Fim (⏹)'; });
  if(!m.length) return false;
  var cor=!!(r&&r.id===ap.id);
  logStudyAuditInObject(study, cor?'Correção de Aplicação':'Edição de Aplicação',
    'Fechada sem tocar em Salvar: '+_aplDiffTexto(m),
    cor?{motivo:r.motivo, mudancas:m, total_mudancas:m.length}:{mudancas:m, total_mudancas:m.length});
  ap._ts=_agoraTS(); save();
  return true;
}
function openStudyEditAplicacao(aid){
  editingAplId=aid;editingAvId=null;draftAv=null;
  var q=data[curV],study=(q.estudos||[]).find(function(s){return s.id===curSid});
  if(!study){draftAp=null;return;}
  var ap;
  if(aid==="__new__"){
    ap=draftAp||{id:uid(),data:_nextAplData(study),bbch:"",obs:""};
    draftAp=ap;
  }else{
    draftAp=null;
    ap=study.aplicacoes.find(function(a){return a.id===aid});
  }
  if(!ap)return;
  if(_aplReopen && _aplReopen.id!==ap.id) _aplReopen=null;
  _aplBase=JSON.parse(JSON.stringify(ap));
  var _cor=!!_aplReopen;
  var bbchList=bbchListDaQuadra(curV, studyCultura(study,q));

  var h='<div class="se-head"><h3>Aplicação'+(aid==="__new__"?' (nova)':(_cor?' — correção':''))+'</h3><button class="se-x" onclick="closeEventEdit()" aria-label="Fechar aplicação" title="Fechar">×</button></div>';
  if(typeof contextoDeCampo==='function') h+=contextoDeCampo(curV,study);
  /* Data E hora. Sem a hora, uma aplicação de ontem só podia receber a MÉDIA do
     dia — que mistura a madrugada com a tarde e não é a condição em que se
     aplicou. Com a hora, o carimbo busca a leitura daquele instante na estação. */
  if(_cor) h+='<div style="margin:0 0 10px;padding:8px 10px;border-radius:9px;border:1px solid var(--ag-warn,#b7791f);font-size:12px;line-height:1.45">Correção de aplicação registrada. <b>Motivo:</b> '+esc(_aplReopen.motivo)+'<br><span style="opacity:.8">Ao salvar, a trilha guarda o que mudou (de → para) com este motivo.</span></div>';
  h+='<div class="se-row">';
  h+='<div class="se-field"><label>Data</label><input type="date" id="aeData" value="'+esc(ap.data)+'" onchange="_bbchSugAtualiza(\'aeBBCH\',\'aeData\',\'aeBBCHSug\');_aplDataMudou()"></div>';
  /* Uma hora só: a de INÍCIO. O ▶ Iniciar usa a que estiver aqui e, vazio o
     campo, preenche-o com a que marcar. */
  h+='<div class="se-field"><label>Hora de início</label><input type="time" id="aeHora" value="'+esc(ap.hora||(ap.inicio&&ap.inicio.hora)||'')+'"></div>';
  h+='</div>';
  h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">'+(isQuadraLab(curV)?'Hora em que o tratamento começou.':'Hora em que a pulverização começou. O clima da estação é o desse horário.')+'</div>';
  if(bbchList){
    h+=bbchAvisoHtml(studyCultura(study,q));
    var _sgA=(aid==="__new__"&&!ap.bbch)?bbchSugeridoQuadra(curV,study,ap.data||todayISO(),bbchList):null;
    h+='<div class="se-field"><label>Estádio BBCH no momento</label><select id="aeBBCH" onchange="_janelaAoMudar()"'+(_sgA?' data-sugerido="'+esc(_sgA.code)+'"':'')+'><option value="">—</option>';
    bbchList.forEach(function(b){
      h+='<option value="'+esc(b.code)+'"'+(b.code===(ap.bbch||(_sgA&&_sgA.code))?' selected':'')+'>'+esc(b.label)+(b.equiv?' ('+esc(b.equiv)+')':'')+'</option>';
    });
    h+='</select><div id="aeBBCHSug" class="bbch-sug"'+(_sgA?'':' style="display:none"')+'>'+(_sgA?esc(_sgA.texto):'')+'</div></div>';
  }
  /* §7.4 — o que a aplicação já sabe do estudo, sem ninguém redigitar. */
  try{ h+=aplicacaoHerancaHtml(study, curV, ap); }catch(e){}
  var weatherHtml = '<div id="aeWeatherAlert" style="margin-bottom:12px;padding:10px;border-radius:10px;background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);font-size:12px;line-height:1.45">' +
    'Obtendo condições meteorológicas atuais para janela BPL…' +
    '</div>';
  h+=weatherHtml;
  /* Janela da aplicação: clima INICIAL e FINAL (BPL / preenche o modelo) + tempo de aplicação */
  h+='<div class="se-field"><label>Início e fim da aplicação</label>'+
    '<div style="display:flex;gap:8px;margin-bottom:7px"><button type="button" id="aplIniBtn" class="btn-sm" style="flex:1" onclick="aplMarcarClima(\'inicio\')">▶ Iniciar</button><button type="button" id="aplFimBtn" class="btn-sm" style="flex:1" onclick="aplMarcarClima(\'fim\')">⏹ Terminar</button></div>'+
    '<div id="aplClimaBox" style="font-size:12px;line-height:1.7;background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:9px;padding:8px 10px"></div></div>';
  try{ h+=_aplCondHtml(study, ap); }catch(e){}
  h+='<div class="se-field"><label>Observações</label><textarea id="aeObs" rows="4" placeholder="Ocorrências, deriva, interrupções...">'+esc(ap.obs||"")+'</textarea></div>';
  h+='<div class="se-actions"><button class="btn-save" onclick="saveAplicacao()">'+(_cor?'Salvar correção':'Salvar aplicação')+'</button><button class="btn-cancel" onclick="closeEventEdit()">Cancelar</button></div>';

  document.getElementById("eePnl").innerHTML=h;
  _aplRenderClimaBox();
  window._avEditing=true; document.getElementById("eeOvl").classList.add("open");
  
  /* A janela do protocolo entra ANTES do clima chegar: BBCH e intervalo já dão
     para conferir sem rede, e quem está sem sinal no campo precisa ver isso. */
  try{ _janelaRepinta(study, ap, null); }catch(e){}
  window._aplClimaAgora=null;
  _carimboClima(curV, function(cl){
    /* Clima chegou: refaz a conferência agora com temperatura, UR e vento. */
    try{ _janelaRepinta(study, ap, cl); }catch(e){}
    /* Laboratório: a temperatura e a UR são as da sala, não as da estação lá
       fora. Preencher com o clima do campo gravava um dado falso como medição. */
    var _labAp=false; try{ _labAp=isQuadraLab(curV); }catch(e){}
    if(_labAp){ var _elW=document.getElementById('aeWeatherAlert'); if(_elW) _elW.innerHTML=''; return; }
    /* O clima "de agora" só descreve a aplicação se ela é de hoje. */
    try{ var _hj=(typeof todayISO==='function')?todayISO():''; if(cl && (!ap.data || ap.data===_hj) && !(ap.inicio&&ap.inicio.clima&&!ap.inicio.clima.clima_falhou)) _aplCondPreencherClima(cl); }catch(e){}
    var el = document.getElementById('aeWeatherAlert');
    if(!el) return;
    if(!cl){
      el.innerHTML = '<span class="bpl-warn">Sem clima agora: preencha as condições abaixo.</span>';
      return;
    }
    /* O CLIMA DE AGORA, DITO COMO DE AGORA. A data da aplicação nova vem da
       próxima programada (pode ser daqui a dois dias); o quadro verde "Janela
       Ideal" sobre o tempo de hoje parecia falar daquele dia. E o critério é o
       mesmo da página do clima — antes eram dois, e o mesmo céu saía "ideal"
       aqui e "fora" lá. */
    var L=window.agClimaLimites||{ventoMax:10,urMin:50,urMax:90,tempMin:15,tempMax:30,chuvaMax:0.2};
    var av=(typeof window.agClimaAvaliarHora==='function')
      ? window.agClimaAvaliarHora({temp:cl.temp,ur:cl.umidade,vento:cl.vento,chuva:cl.chuva})
      : {ok:true,falhas:[]};
    var br=function(v,d){ return (v==null||!isFinite(v))?'—':Number(v).toFixed(d).replace('.',','); };
    var _h=(cl.hora&&String(cl.hora).indexOf('T')>=0)?String(cl.hora).split('T')[1].slice(0,5):'';
    var html='<div class="'+(av.ok?'bpl-ok':'bpl-bad')+'" style="display:flex;align-items:center;gap:8px;font-weight:700">'+
      '<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:'+(av.ok?'#37d684':'#ff6b6b')+'"></span>'+
      'Agora'+(_h?(' ('+_h+')'):'')+': '+(av.ok?'dentro dos limites de pulverização':('fora dos limites — '+esc(av.falhas.join(' · '))))+'</div>';
    html+='<div class="bpl-vals" style="margin-top:5px;font-size:11px;display:flex;flex-wrap:wrap;gap:8px">'+
      '<span>Temp. <strong>'+br(cl.temp,1)+' °C</strong></span>'+
      '<span>UR <strong>'+(cl.umidade!=null?Math.round(cl.umidade)+' %':'—')+'</strong></span>'+
      '<span>Vento <strong>'+br(cl.vento,1)+' km/h</strong></span></div>';
    html+='<div style="margin-top:4px;font-size:10.5px;color:var(--text-3,#8aa88a)">Limites: vento ≤ '+L.ventoMax+' km/h · UR '+L.urMin+'–'+L.urMax+' % · '+L.tempMin+'–'+L.tempMax+' °C · sem chuva.'+
      '<span id="aeWeatherNota"></span></div>';
    el.innerHTML = html;
    window._aplClimaAgora=cl;
    _aplDataMudou();
  });
}
/* A data muda depois que o clima chegou: a nota e o preenchimento seguem a
   data que está na tela, não a que veio quando a ficha abriu. Trocar 16/12
   por hoje deixava "A aplicação é de 16/12" e os campos vazios. */
function _aplDataMudou(){
  var el=document.getElementById('aeData'), nota=document.getElementById('aeWeatherNota'); if(!el) return;
  var d=el.value, hoje=(typeof todayISO==='function')?todayISO():'', ap=_aplAtual();
  if(nota) nota.textContent=(d&&d!==hoje)?(' A aplicação é de '+isoToBR(d)+': o clima dela entra ao tocar em Iniciar.'):'';
  var lab=false; try{ lab=isQuadraLab(curV); }catch(e){}
  if(!lab && d===hoje && window._aplClimaAgora && !(ap&&ap.inicio&&ap.inicio.clima&&!ap.inicio.clima.clima_falhou)){
    try{ _aplCondPreencherClima(window._aplClimaAgora); }catch(e){}
  }
  /* A data decide se o clima de agora vale e qual é o intervalo: reconfere. */
  try{ _janelaAoMudar(); }catch(e){}
}

/* ===================== AUTO-CARIMBO (data/hora + GPS + clima + NDVI no registro) ===================== */
var APP_VER='matriz', _lastGps=null;
function _carimboFind(qid,sid,recId,kind){
  var sts=(data[qid]&&data[qid].estudos)||[];
  for(var i=0;i<sts.length;i++){ if(sts[i].id===sid){
    var arr=(kind==='apl')?(sts[i].aplicacoes||[]):(sts[i].avaliacoes||[]);
    for(var j=0;j<arr.length;j++){ if(arr[j].id===recId) return arr[j]; }
  } }
  return null;
}
function _carimboSet(qid,sid,recId,kind,field,val){
  var r=_carimboFind(qid,sid,recId,kind); if(!r) return;
  if(!r.carimbo) r.carimbo={};
  r.carimbo[field]=val;
  /* sem carimbo de hora, a mescla via empate e os aparelhos brigavam (ver _mescla2) */
  r._ts=_agoraTS(); try{ save(); }catch(e){}
  try{ if(curV===qid && curSid===sid && document.getElementById('sdOvl') && document.getElementById('sdOvl').classList.contains('open')) openStudyDetail(qid,sid); }catch(e){}
}
function _carimboLoc(cb){
  if(!navigator.geolocation){ cb(null); return; }
  gpsBest({target:10, maxWait:8000, maxAcc:120}, null, function(b){
    if(b){ _lastGps={lat:b.lat,lng:b.lng,acc:b.acc,ts:Date.now()}; cb({lat:b.lat,lng:b.lng,acc:b.acc}); }
    else cb(_lastGps?{lat:_lastGps.lat,lng:_lastGps.lng,acc:_lastGps.acc,cache:true}:null);
  });
}
function _stationMacForQuadra(qid){
  if(!_climaStations||!_climaStations.length) return null;
  var loc=(typeof QLOCAL==='object'&&QLOCAL&&QLOCAL[qid])||(typeof HOME_LOCAL!=='undefined'?HOME_LOCAL:null);
  var ll=null;try{ll=quadraCenter(qid);}catch(e){}
  if(!ll)ll=_climaCoordDoLocal(loc);
  return ll?climaMatch(ll):null;
}
function _carimboClima(qid, dateStr, horaStr, cb){
  /* dateStr = data DO EVENTO (YYYY-MM-DD), horaStr = hora dele (HH:MM, opcional).
     Dia passado busca o histórico; COM hora, a leitura daquele instante na estação
     (fallback Open-Meteo hourly). Sem hora, o resumo do dia, como sempre foi.
     Hoje = tempo real. */
  if(typeof dateStr==='function'){ cb=dateStr; dateStr=null; horaStr=null; }   /* compat: só callback */
  else if(typeof horaStr==='function'){ cb=horaStr; horaStr=null; }            /* compat: (qid,data,cb) */
  var ctr=quadraCenter(qid);
  var hoje=(typeof todayISO==='function')?todayISO():null;
  var isPast = !!(dateStr && hoje && dateStr < hoje);
  function _p(a){ return (a&&a.length)?a[0]:null; }
  function openMeteo(){
    if(!ctr){ cb(null); return; }
    if(isPast){
      /* Com hora conhecida, pega a HORA no arquivo horário — a média diária
         misturaria a madrugada com a tarde e não descreve o momento da aplicação. */
      if(horaStr){
        var ah='https://archive-api.open-meteo.com/v1/archive?latitude='+ctr[0].toFixed(4)+'&longitude='+ctr[1].toFixed(4)+
          '&start_date='+dateStr+'&end_date='+dateStr+
          '&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,wind_speed_10m,shortwave_radiation&temperature_unit=celsius&precipitation_unit=mm&wind_speed_unit=kmh&timezone=America%2FSao_Paulo';
        fetch(ah).then(function(r){return r.json();}).then(function(j){
          var hh=j&&j.hourly; if(!hh||!hh.time||!hh.time.length){ cb(null); return; }
          var alvo=dateStr+'T'+String(horaStr).slice(0,5);
          var iBest=0, dBest=Infinity;
          for(var i=0;i<hh.time.length;i++){
            var d=Math.abs(new Date(hh.time[i]) - new Date(alvo));
            if(d<dBest){ dBest=d; iBest=i; }
          }
          var g=function(a){ return (a&&a[iBest]!=null)?a[iBest]:null; };
          cb({fonte:'openmeteo-hora',data:dateStr,hora:(hh.time[iBest]||'').slice(11,16),histor:true,instante:true,
              temp:g(hh.temperature_2m),umidade:g(hh.relative_humidity_2m),orvalho:g(hh.dew_point_2m),
              vento:g(hh.wind_speed_10m),chuva:g(hh.precipitation),solar:g(hh.shortwave_radiation)});
        }).catch(function(){ cb(null); });
        return;
      }
      var au='https://archive-api.open-meteo.com/v1/archive?latitude='+ctr[0].toFixed(4)+'&longitude='+ctr[1].toFixed(4)+
        '&start_date='+dateStr+'&end_date='+dateStr+
        '&daily=temperature_2m_mean,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,precipitation_sum,wind_speed_10m_max,shortwave_radiation_sum&temperature_unit=celsius&precipitation_unit=mm&wind_speed_unit=kmh&timezone=America%2FSao_Paulo';
      fetch(au).then(function(r){return r.json();}).then(function(j){ var dd=j&&j.daily; if(!dd||!dd.time||!dd.time.length){cb(null);return;}
        cb({fonte:'openmeteo-hist',data:dateStr,histor:true,temp:_p(dd.temperature_2m_mean),temp_min:_p(dd.temperature_2m_min),temp_max:_p(dd.temperature_2m_max),umidade:_p(dd.relative_humidity_2m_mean),vento:_p(dd.wind_speed_10m_max),chuva:_p(dd.precipitation_sum),solar:_p(dd.shortwave_radiation_sum)}); }).catch(function(){ cb(null); });
      return;
    }
    var url='https://api.open-meteo.com/v1/forecast?latitude='+ctr[0].toFixed(4)+'&longitude='+ctr[1].toFixed(4)+'&current=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,surface_pressure,wind_speed_10m,wind_gusts_10m,wind_direction_10m,vapour_pressure_deficit,shortwave_radiation&temperature_unit=celsius&precipitation_unit=mm&wind_speed_unit=kmh&timezone=America%2FSao_Paulo';
    fetch(url).then(function(r){return r.json();}).then(function(j){ var c=j&&j.current; if(!c){cb(null);return;}
      cb({fonte:'openmeteo',data:dateStr||hoje,hora:c.time,temp:c.temperature_2m,umidade:c.relative_humidity_2m,orvalho:c.dew_point_2m,vpd:c.vapour_pressure_deficit,pressao:c.surface_pressure,vento:c.wind_speed_10m,rajada:c.wind_gusts_10m,vento_dir:c.wind_direction_10m,chuva:c.precipitation,solar:c.shortwave_radiation}); }).catch(function(){ cb(null); });
  }
  function station(){
    var mac=_stationMacForQuadra(qid); if(!mac){ openMeteo(); return; }
    var ep = isPast ? (NDVI_PROXY+'/clima/historico?mac='+encodeURIComponent(mac)+'&date='+encodeURIComponent(dateStr)
                       + (horaStr?('&hora='+encodeURIComponent(String(horaStr).slice(0,5))):''))
                    : (NDVI_PROXY+'/clima?mac='+encodeURIComponent(mac));
    proxyFetch(ep).then(function(r){return r.json();}).then(function(d){
      if(!d||d.error){ openMeteo(); return; }
      function v(n){ return (n&&n.value!=null)?n.value:null; }
      /* sem_amostra = a estação não tinha leitura perto do horário pedido; melhor
         cair no satélite do que carimbar um valor de duas horas depois. */
      if(d.sem_amostra){ openMeteo(); return; }
      cb({fonte:(isPast?(d.instante?'estacao-hora':'estacao-hist'):'estacao'),data:(d.date||dateStr||hoje),
          histor:!!isPast,instante:!!d.instante,defasagem_s:(d.defasagem_s!=null?d.defasagem_s:null),
          dia:(d.dia||null),mac:mac,hora:(d.hora||d.time),temp:v(d.temp),temp_min:v(d.temp_min),temp_max:v(d.temp_max),umidade:v(d.humidity),orvalho:v(d.dew_point),vpd:v(d.vpd),pressao:v(d.pressure),vento:v(d.wind_speed),rajada:v(d.wind_gust),vento_dir:v(d.wind_dir),chuva:v(d.rain_day),solar:v(d.solar)});
    }).catch(function(){ openMeteo(); });
  }
  if(_climaStations){ station(); }
  else { proxyFetch(NDVI_PROXY+'/clima/estacoes').then(function(r){return r.json();}).then(function(arr){ if(Array.isArray(arr))_climaStations=arr; station(); }).catch(openMeteo); }
}
function _carimboNdvi(qid, cb){
  var ctr=quadraCenter(qid); if(!ctr){ cb(null); return; }
  proxyFetch(NDVI_PROXY+'/point?lat='+ctr[0].toFixed(6)+'&lng='+ctr[1].toFixed(6)+'&date='+todayISO()).then(function(r){return r.json();}).then(function(d){
    if(!d||d.error){ cb(null); return; }
    cb({fonte:'sentinel2',ndvi:d.ndvi,ndre:d.ndre,gndvi:d.gndvi,data:d.date});
  }).catch(function(){ cb(null); });
}
function carimbar(qid,sid,recId,kind,recDate,recHora){
  var rec=_carimboFind(qid,sid,recId,kind); if(!rec) return;
  var now=new Date();
  /* recDate = data DO EVENTO (YYYY-MM-DD, do campo data da aplicação/avaliação).
     'data' do carimbo = quando foi REGISTRADO (rastreabilidade BPL/ISO27001 — imutável).
     'dataEvento' = o dia do ensaio que o usuário informou; é dele que vem o clima. */
  rec.carimbo={ ts:now.getTime(), iso:now.toISOString(), fuso:AGRACTA_TIME_ZONE, data:_agFormatDateTime(now), dataEvento:(recDate||null), horaEvento:(recHora||null), centro:quadraCenter(qid), app:APP_VER, gps:null, clima:null, ndvi:null };
  try{ save(); }catch(e){}
  _carimboLoc(function(loc){ if(loc) _carimboSet(qid,sid,recId,kind,'gps',loc); });
  _carimboClima(qid,recDate,recHora,function(cl){ if(cl) _carimboSet(qid,sid,recId,kind,'clima',cl); });
  _carimboNdvi(qid,function(nd){ if(nd) _carimboSet(qid,sid,recId,kind,'ndvi',nd); });
}
function _recarimbaEvento(qid,sid,recId,kind,recDate,recHora){
  /* A data/hora do evento mudou DEPOIS do primeiro carimbo. O registro original
     (ts/data) não se toca — é a evidência de quando se registrou, e em BPL isso
     é imutável. O que tem de acompanhar é o EVENTO: dataEvento/horaEvento e,
     com eles, o clima, que é lido justamente pela data do ensaio. Sem isto,
     corrigir a data deixava carimbado o clima do dia errado, calado. */
  var rec=_carimboFind(qid,sid,recId,kind); if(!rec||!rec.carimbo) return;
  var c=rec.carimbo;
  if(String(c.dataEvento||'')===String(recDate||'') && String(c.horaEvento||'')===String(recHora||'')) return;
  c.dataEvento=(recDate||null); c.horaEvento=(recHora||null); c.eventoRevisadoEm=Date.now();
  try{ save(); }catch(e){}
  _carimboClima(qid,recDate,recHora,function(cl){ if(cl) _carimboSet(qid,sid,recId,kind,'clima',cl); });
}
/* Quando o evento aconteceu, em texto — é a data que vale no relatório.
   `data`/`ts` do carimbo é OUTRA coisa: a hora em que se registrou. Confundir as
   duas fazia uma aplicação de ontem, digitada hoje, aparecer com a data de hoje. */
function _carimboQuando(c,recDate,recHora){
  var iso=(c&&c.dataEvento)||recDate||'', hr=(c&&c.horaEvento)||recHora||'';
  if(!iso) return '';
  var d=(typeof isoToBR==='function'&&isoToBR(iso))||iso;
  return d+(hr?(' '+String(hr).slice(0,5)):'');
}
function _carimboTSV(c,recDate,recHora){
  if(!c) return '';
  var p=[], _ev=_carimboQuando(c,recDate,recHora);
  if(_ev) p.push('Evento '+_ev);
  if(c.data) p.push('Registrado '+c.data);
  if(c.clima){ var cl=c.clima; p.push('Clima('+(cl.fonte==='estacao'?'estacao':'previsao')+') '+(cl.temp!=null?cl.temp+'C':'')+(cl.umidade!=null?' '+cl.umidade+'%UR':'')+(cl.vpd!=null?' VPD'+cl.vpd:'')+(cl.vento!=null?' vento'+cl.vento+'km/h':'')+(cl.chuva!=null?' chuva'+cl.chuva+'mm':'')); }
  if(c.ndvi&&c.ndvi.ndvi!=null) p.push('NDVI '+c.ndvi.ndvi+(c.ndvi.ndre!=null?' NDRE '+c.ndvi.ndre:'')+(c.ndvi.data?' ('+c.ndvi.data+')':''));
  /* as duas coordenadas, separadas — ver o comentário em carimboHtml */
  if(c.centro&&c.centro.length===2) p.push('Estudo '+c.centro[0]+','+c.centro[1]);
  if(c.gps) p.push('Avaliador '+c.gps.lat+','+c.gps.lng+(c.gps.acc?(' ±'+Math.round(c.gps.acc)+'m'):''));
  return p.length?('  carimbo\t'+p.join('\t')):'';
}
function carimboHtml(c,recDate,recHora){
  if(!c) return '';
  var p=[];
  /* Primeiro o DIA DO ENSAIO — é o que o relatório e o auditor procuram. A hora
     do registro fica atrás, escrita como registro, para não se passar por ela. */
  var _ev=_carimboQuando(c,recDate,recHora);
  if(_ev) p.push(ic('calendar',12)+' '+esc(_ev)+(c.data?('<span style="color:var(--gp-text-3,#8a948e)"> · registrado '+esc(c.data)+'</span>'):''));
  else if(c.data) p.push(ic('calendar',12)+' registrado '+esc(c.data));
  if(c.clima){ var cl=c.clima, s=ic('thermo',12)+' '+(cl.temp!=null?(Math.round(cl.temp*10)/10)+'°C':'—');
    if(cl.umidade!=null)s+=' · '+ic('droplet',12)+Math.round(cl.umidade)+'%';
    if(cl.vpd!=null)s+=' · '+ic('gauge',12)+'VPD '+(Math.round(cl.vpd*100)/100);
    if(cl.vento!=null)s+=' · '+ic('wind',12)+(Math.round(cl.vento*10)/10)+'km/h';
    if(cl.chuva!=null)s+=' · '+ic('rain',12)+(Math.round(cl.chuva*10)/10)+'mm';
    
    var tempOk = (cl.temp != null && cl.temp < 30);
    var rhOk = (cl.umidade != null && cl.umidade > 50);
    var windOk = (cl.vento != null && cl.vento < 10);
    var bplBadge = (cl.temp != null && cl.umidade != null && cl.vento != null)
      ? (tempOk && rhOk && windOk ? ' <span class="bpl-ok" style="font-weight:700">Janela Ideal BPL</span>' : ' <span class="bpl-bad" style="font-weight:700">Fora da Janela</span>')
      : '';
      
    var _src=(cl.fonte&&cl.fonte.indexOf('estacao')===0)?'estação':'previsão';
    /* BPL/ISO27001: deixa explícito quando o clima é o RESUMO HISTÓRICO do dia do evento
       (data passada) e não uma leitura ao vivo — evidência honesta, sem induzir a erro. */
    /* Diz o que o número É. "Histórico do dia" é a MÉDIA de 24 h; leitura do
       instante é outra coisa e não pode ser apresentada como se fosse a mesma
       evidência. Quando a amostra não caiu exatamente na hora pedida, a
       defasagem sai escrita — é ela que um auditor vai querer ver. */
    var _dataTxt=cl.data?(' '+esc((typeof isoToBR==='function'?isoToBR(cl.data):cl.data))):'';
    var _diaTxt='';
    if(cl.histor && cl.instante){
      var _def=(cl.defasagem_s!=null && cl.defasagem_s>120)?(' ±'+Math.round(cl.defasagem_s/60)+' min'):'';
      _diaTxt=' · leitura de'+_dataTxt+(cl.hora?(' às '+esc(cl.hora)):'')+_def;
    }else if(cl.histor){
      _diaTxt=' · média do dia'+_dataTxt;
    }
    p.push(s+' ('+_src+')'+_diaTxt+bplBadge); }
  if(c.ndvi&&c.ndvi.ndvi!=null) p.push(ic('sat',12)+' NDVI '+(Math.round(c.ndvi.ndvi*100)/100)+(c.ndvi.ndre!=null?' · NDRE '+(Math.round(c.ndvi.ndre*100)/100):'')+(c.ndvi.data?' ('+esc(c.ndvi.data)+')':''));
  /* DUAS coordenadas, e elas respondem perguntas diferentes:
       centro  = onde o ENSAIO está — o centro da quadra desenhada no mapa;
       gps     = onde o AVALIADOR estava quando registrou, lido do aparelho.
     Antes saía uma só, com o centro entrando disfarçado quando o GPS falhava —
     e aí a folha dizia "estive lá" mostrando uma coordenada de cadastro. Agora
     saem separadas, e a DISTÂNCIA entre elas vai junto: é ela que diz se a
     pessoa estava mesmo na parcela. */
  var _distM=function(la1,lo1,la2,lo2){
    try{ return measureDistance([la1,lo1],[la2,lo2]); }catch(e){ return null; }
  };
  var _temCtr=(c.centro&&c.centro.length===2);
  if(_temCtr) p.push(ic('pin',12)+' Estudo '+c.centro[0].toFixed(5)+', '+c.centro[1].toFixed(5));
  if(c.gps){
    var _g=ic('pin',12)+' Avaliador '+c.gps.lat.toFixed(5)+', '+c.gps.lng.toFixed(5)+(c.gps.acc?' ±'+Math.round(c.gps.acc)+'m':'');
    if(_temCtr){
      var _d=_distM(c.centro[0],c.centro[1],c.gps.lat,c.gps.lng);
      if(_d!=null) _g+=' · '+(_d<1000?(Math.round(_d)+' m'):( (Math.round(_d/100)/10)+' km'))+' da quadra';
    }
    p.push(_g);
  }
  if(!p.length) return '';
  return '<div style="font-size:11px;color:var(--gp-text-2,#5a6b61);margin-top:6px;line-height:1.8;border-top:1px dashed var(--gp-line,#d2dcd5);padding-top:6px">'+p.join(' · ')+'</div>';
}

function saveAplicacao(){
  if(_bloqueadoPorFinalizacao(curV,curSid)) return;
  var q=data[curV],study=(q.estudos||[]).find(function(s){return s.id===curSid});
  if(!study)return;
  study=normalizeStudy(study);
  var isNew=(editingAplId==="__new__");
  var ap=isNew?draftAp:study.aplicacoes.find(function(a){return a.id===editingAplId});
  if(!ap)return;
  var _base=(_aplBase && _aplBase.id===ap.id)?_aplBase:JSON.parse(JSON.stringify(ap));
  var _cor=!!(!isNew && _aplReopen && _aplReopen.id===ap.id), _motivo=_cor?_aplReopen.motivo:'';
  /* Aplicação REGISTRADA com data no futuro é digitação errada (o planejado é a
     agenda). Avisa antes de gravar; quem confirma segue — o forense ainda aponta. */
  var _novaData=document.getElementById("aeData").value;
  try{ var _hj=todayISO(); if(_novaData && _hj && _novaData>_hj && !confirm('A data da aplicação ('+(isoToBR(_novaData)||_novaData)+') está no futuro.\n\nUma aplicação registrada é algo que já aconteceu. Gravar mesmo assim?')) return; }catch(e){}
  ap.data=_novaData;
  /* Corrigir a data corrige também o carimbo do ▶/⏹: início e fim são da mesma
     aplicação; deixá-los no dia antigo fazia o registro discordar de si mesmo. */
  if(ap.data){ if(ap.inicio&&ap.inicio.data&&ap.inicio.data!==ap.data) ap.inicio.data=ap.data; if(ap.fim&&ap.fim.data&&ap.fim.data!==ap.data) ap.fim.data=ap.data; }
  var _ah=document.getElementById("aeHora");
  if(_ah && _ah.value) ap.hora=_ah.value; else delete ap.hora;
  if(!ap.hora && ap.inicio && ap.inicio.hora) ap.hora=ap.inicio.hora;
  var bbchEl=document.getElementById("aeBBCH");
  ap.bbch=bbchEl?bbchEl.value:"";
  ap.obs=document.getElementById("aeObs").value.trim();
  try{ var _cond=_aplCondLer(); if(_cond) ap.condicoes=_cond; else delete ap.condicoes; }catch(e){}
  /* A CONFERÊNCIA VIRA REGISTRO. Não basta ter avisado na tela: quem audita
     depois precisa ver qual janela valia, o que de fato ocorreu, e o motivo do
     desvio. Sem janela declarada, `janelaRegistro` devolve nulo e o campo nem
     existe — estudo antigo continua exatamente como estava. */
  try{
    var _jr=janelaRegistro(study, ap, (_janelaCtx&&_janelaCtx.clima)||_aplCondClima(ap.condicoes)||null);
    if(_jr) ap.janela=_jr; else delete ap.janela;
  }catch(e){}

  var action = isNew ? 'Registro de Aplicação' : (_cor ? 'Correção de Aplicação' : 'Edição de Aplicação');
  var details = '', _mud=null;
  if(isNew) {
    details = 'APL registrada para a data ' + (isoToBR(ap.data)||ap.data) + (ap.hora ? ' às ' + ap.hora : '') + (ap.bbch ? ' (BBCH ' + ap.bbch + ')' : '');
    var _ct=_aplCondTexto(ap.condicoes); if(_ct) details += ' · ' + _ct;
  } else {
    _mud = _aplDiff(_base, ap);
    details = _aplDiffTexto(_mud); /* o motivo sai na linha própria da trilha (entry.motivo), uma vez só */
  }
  _aplBase=null; _aplReopen=null;
  
  if(isNew){
    study.aplicacoes.push(ap);
    draftAp=null;
  }
  /* §7.4 — a memória se deriva do estudo ao salvar, para que registrar a aplicação no
     campo não deixe a aplicação sem nenhum registro do que foi preparado. Só quando
     ainda não há nenhuma: nunca por cima de uma conferida na calculadora. */
  /* Arena: o que foi para cada pote, com o peso de pellet que valia no dia. */
  try{ if(isQuadraLab(curV) && studyMetodo(study,curV)==='granulado' && !ap.doseArena){ ap.doseArena=arenaDoseTabela(study,curV); } }catch(e){}
  try{
    var _memAuto=aplicacaoMemoriaAuto(study, curV, ap);
    if(_memAuto){
      ap.memoriaCalculo=_memAuto;
      logStudyAuditInObject(study,'aplicacao.memoriaCalculo',
        'Memória de cálculo derivada do estudo ao salvar a aplicação '+((ap.data&&isoToBR(ap.data))||ap.data||ap.id),
        {aplicacao:ap.id, origem:'derivada', motor:_memAuto.motor, motorVersao:_memAuto.motorVersao});
    }
  }catch(e){}
  /* A baixa em lote vem DEPOIS da memória e vale para qualquer memória — derivada
     ou conferida na calculadora. Ela nunca impede o salvamento: o que não pôde ser
     baixado fica gravado como aviso na própria aplicação. */
  try{ aplicacaoBaixarLotes(study, curV, ap); }catch(e){}
  if(!ap.carimbo) carimbar(curV,curSid,ap.id,'apl',ap.data,ap.hora);
  else _recarimbaEvento(curV,curSid,ap.id,'apl',ap.data,ap.hora);
  ap._ts=_agoraTS(); /* carimbo: no merge, a edição mais nova vence */
  if(_cor) logStudyAuditInObject(study, action, details, {motivo:_motivo, mudancas:_mud, total_mudancas:(_mud||[]).length});
  else if(_mud) logStudyAuditInObject(study, action, details, {mudancas:_mud, total_mudancas:_mud.length});
  else logStudyAuditInObject(study, action, details);
  save();
  _stxToast(_cor?'✓ Correção salva na trilha':'✓ Aplicação salva!');
  if(typeof updateTodayBadge==='function') updateTodayBadge();
  if(typeof updateAgendaBadge==='function') updateAgendaBadge();
  closeEventEdit();
  openStudyDetail(curV,curSid);
}

/* A tela de avaliação mora em modulos/avaliacao.js: tipos de variável, catálogo por tipo
   de estudo, a grade e a ficha, sub-amostras, a gravação no aparelho, a busca de alvo e
   openStudyEditAvaliacao. Os dois ouvintes de topo da avaliação ficam aqui, na ordem de
   sempre: o da ficha (abaixo) e o da gravação ao sair do app. */
if(!window.__avFichaEv){
  window.__avFichaEv=true;
  document.addEventListener('input',function(ev){ var el=ev.target; if(el&&el.classList&&el.classList.contains('av-cell')&&el.closest('#avGridWrap')) _avEspelhar(el); });
  /* Enter na ficha: próximo campo; no último, próxima parcela. */
  document.addEventListener('keydown',function(ev){
    if(ev.key!=='Enter') return;
    var el=ev.target, ficha=el&&el.closest&&el.closest('#avFicha');
    if(!ficha||!el.classList.contains('av-cell')) return;
    ev.preventDefault();
    var campos=Array.prototype.slice.call(ficha.querySelectorAll('.av-cell')), i=campos.indexOf(el);
    if(i>=0&&i<campos.length-1){ campos[i+1].focus(); campos[i+1].select&&campos[i+1].select(); }
    else { avValidateCell(el); avFichaIr(1); }
  });
}
if(typeof document!=='undefined' && !window.__avGravaEv){
  window.__avGravaEv=true;
  document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='hidden') _avGravaLocalJa(); });
  window.addEventListener('pagehide',_avGravaLocalJa);
}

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
  s=normalizeStudy(s); var q=data[qid]||{}, issues=[], notes=[];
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
    if(_pvi && !_pvi.aprovado) notes.push('Protocolo não foi aprovado no app — o estudo fecha sem versão de protocolo');
    if(_pvi && _pvi.aprovado) notes.push('Protocolo versão '+_pvi.versao+(_pvi.emendas?(' · '+_pvi.emendas+' '+_nP(_pvi.emendas,'emenda','emendas')+''):''));
    if((s.desvios||[]).length) notes.push((s.desvios||[]).length+' '+_nP((s.desvios||[]).length,'desvio de protocolo registrado','desvios de protocolo registrados'));
  }catch(e){}
  /* As contagens acima são o que o dossiê sempre guardou e continuam intactas.
     A lista concreta entra ao lado: três anos depois, "2 parcelas sem avaliação
     · 7 DAA" diz o que "3 avaliação(ões) sem lançamento" nunca disse. */
  var pend=[]; try{ pend=pendenciasDoEstudo(qid,s); }catch(e){}
  return {issues:issues,notes:notes,ok:issues.length===0,pendencias:pend};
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
  if(porEstado.pendente.n) atRes.push(porEstado.pendente.n+' '+_nP(porEstado.pendente.n,'análise estatística não calculada','análises estatísticas não calculadas')+' — '+porEstado.pendente.vars.join(', ')+
    (naTela?'. Calcule em Análise estatística, acima.':'. Para calcular antes de fechar: Cancelar → Estatística → Iniciar cálculos estatísticos.'));
  if(porEstado.erro.n) atRes.push(porEstado.erro.n+' '+_nP(porEstado.erro.n,'análise','análises')+' com erro de cálculo — '+porEstado.erro.vars.join(', '));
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
function finalizarEstudo(qid,sid){
  var s=_estudoDe(qid,sid); if(!s) return;
  s=normalizeStudy(s);
  if(estudoFinalizado(s)){ alert('Este estudo já está finalizado.'); return; }
  if(!_papelPermite('finalizar')) return;
  var nAv=(s.avaliacoes||[]).length;
  if(!nAv && !confirm('Este estudo não tem nenhuma avaliação registrada.\n\nFinalizar assim mesmo?')) return;
  var prev=_statSnapshot(s);
  var review=_studyFinalizationReview(qid,s);
  /* No aviso da senha vale a lista CONCRETA quando ela existe: "2 parcelas sem
     avaliação · 7 DAA" diz onde ir. Em cima vai o resumo agrupado; a lista
     inteira fica em "Ver lista completa". As contagens continuam no registro
     assinado. */
  var _txt=_resumoFinalizacao(qid,s,prev,review), resumo=_txt.resumo;
  requireDeletePassword(resumo, function(){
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
      /* A assinatura cobre a estatística congelada e o conteúdo de cada avaliação. */
      st.finalizacao.assinatura=_assinaturaNova('estudo.finalizacao',AssinaturaCore.conteudoFinalizacao(st),st.finalizacao.significado);
      st.finalizacao.rubrica=AssinaturaCore.rubricaDe(st.finalizacao.assinatura);
      logStudyAuditInObject(st,'Finalização do Estudo',
        'Estudo finalizado e travado. '+st.finalizacao.nResultados+' '+_nP(st.finalizacao.nResultados,'resultado','resultados')+' de estatística congelados. Assinatura SHA-256 '+st.finalizacao.assinatura.hash+'.',
        {rubrica:1});
      st._ts=_agoraTS();
      save();
      alert('Estudo finalizado.\n\n'+st.finalizacao.nResultados+' '+_nP(st.finalizacao.nResultados,'resultado','resultados')+' de estatística congelados em '+
            _agFormatDateTime(st.finalizacao.em)+'.\n\nEle saiu da agenda e dos lembretes de hoje.');
      _refazTelasDoEstudo();
      openStudyDetail(qid,sid);
    }, 'Finalizar o estudo '+(s.codigo||s.id));
  }, {title:'Finalizar estudo '+(s.codigo||s.id), ok:'Finalizar', detalhes:_txt.detalhes});
}
function reabrirEstudo(qid,sid){
  var s=_estudoDe(qid,sid); if(!s||!estudoFinalizado(s)) return;
  if(!_papelPermite('reabrir')) return;
  var motivo=prompt('Por que este estudo está sendo reaberto?\n\nO motivo fica na trilha de auditoria.');
  if(motivo===null) return;
  motivo=String(motivo).trim();
  if(!motivo){ alert('Reabrir um estudo finalizado exige um motivo registrado.'); return; }
  requireDeletePassword('Reabrir o estudo '+(s.codigo||s.id)+' para edição.\nMotivo: '+motivo, function(){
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
    st._ts=_agoraTS();
    save();
    _refazTelasDoEstudo();
    openStudyDetail(qid,sid);
  }, {title:'Reabrir estudo', ok:'Reabrir'});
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
function protocoloVivoHtml(qid,sid,study){
  var PV=window.ProtocoloVivoCore; if(!PV) return '';
  var inf=PV.info(study), fin=estudoFinalizado(study);
  var h='<div class="sd-section" id="study-protocolo-vivo"><div class="sd-section-title">Protocolo</div>';
  if(!inf.aprovado){
    h+='<div class="pv-card pv-rascunho"><b>Não aprovado</b><span>Depois de aprovado, mudanças no protocolo viram emenda com motivo.</span></div>';
    if(!fin) h+=_papelPode('aprovar')
      ? '<button class="btn-sm" onclick="aprovarProtocolo(\''+qid+'\',\''+sid+'\')">Aprovar protocolo</button>'
      : '<div class="pv-sem-papel">'+esc(_papelExigeTexto('aprovar')||'Aprovar pede outro papel.')+'</div>';
  }else{
    var quem=_identidadeBPL(inf.nome,inf.por).nome;
    h+='<div class="pv-card pv-aprovado"><b>Aprovado · versão '+esc(String(inf.versao))+'</b>'+
       '<span>'+esc(_agFormatDateTime(inf.em))+(quem&&quem!=='Não identificado'?(' · '+esc(quem)):'')+'</span>'+
       (study.protocoloVivo.assinatura?_seloAssinatura(study.protocoloVivo.assinatura,AssinaturaCore.conteudoProtocolo(study.protocoloVivo)):
        (study.protocoloVivo.rubrica&&!(window.AssinaturaCore&&AssinaturaCore.ehEletronica(study.protocoloVivo.rubrica))?('<img src="'+esc(study.protocoloVivo.rubrica)+'" alt="Rubrica da aprovação" class="pv-rubrica">'):''))+'</div>';
  }
  var ems=study.emendas||[];
  if(ems.length){
    h+='<div class="pv-lista"><div class="pv-sub">Emendas</div>'+ems.slice().reverse().map(function(e){
      var q=_identidadeBPL(e.nome,e.por).nome;
      return '<div class="pv-item"><div><b>Emenda '+esc(String(e.n))+'</b> · v'+esc(String(e.versaoDe))+' → v'+esc(String(e.versaoPara))+
        '<small>'+esc(_agFormatDateTime(e.em))+(q?(' · '+esc(q)):'')+'</small></div>'+
        '<div class="pv-motivo">Motivo: '+esc(e.motivo)+'</div>'+
        '<ul>'+(e.mudancas||[]).map(function(d){ return '<li>'+esc(d.rotulo)+': <s>'+esc(d.de)+'</s> → '+esc(d.para)+'</li>'; }).join('')+'</ul></div>';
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
  if(!fin) h+='<button class="btn-sm pv-btn-desvio" onclick="registrarDesvio(\''+qid+'\',\''+sid+'\')">Registrar desvio</button>'+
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
      st._ts=_agoraTS(); save();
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
   onOk(vals) devolve '' (fecha) ou o texto do problema (mantém aberto). */
function _formulario(o, onOk){
  try{ _calcCss(); }catch(e){}
  var ov=document.getElementById('agFormOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='agFormOvl'; ov.className='calc-ovl'; document.body.appendChild(ov); }
  ov.onclick=function(e){ if(e.target===ov) ov.style.display='none'; };
  var h='<div class="calc-box" style="max-width:460px"><div class="calc-top"><div class="calc-title">'+esc(o.titulo||'')+'</div>'+
    '<button class="calc-x" onclick="document.getElementById(\'agFormOvl\').style.display=\'none\'" aria-label="Fechar">×</button></div>';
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
     '<div class="calc-actions"><button class="calc-copy" id="agFormOk">'+esc(o.ok||'Salvar')+'</button>'+(o.semCancelar?'':'<button class="calc-close" onclick="document.getElementById(\'agFormOvl\').style.display=\'none\'">Cancelar</button>')+'</div></div>';
  ov.innerHTML=h; ov.style.display='flex';
  document.getElementById('agFormOk').onclick=function(){
    var vals={}, falta='';
    (o.campos||[]).forEach(function(c){ var el=document.getElementById('agF_'+c.id); vals[c.id]=el?String(el.value||'').trim():''; if(c.obrigatorio&&!vals[c.id]&&!falta) falta='Preencha: '+c.rotulo+'.'; });
    var err=falta||onOk(vals)||'';
    if(err){ document.getElementById('agFormErr').textContent=err; return; }
    ov.style.display='none';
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
  s._ts=_agoraTS(); save();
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
  var b=document.getElementById('rubricaAssinar'); if(b) try{ b.focus(); }catch(e){}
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
      (ass.v===1&&ass.escopo==='estudo.finalizacao'?'<br>Escopo da versão anterior: avaliações, tratamentos e estatística.':'')+'</div>';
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
    avConsolidar(av);
  }else{
    av.notas=_avGrid.notas;
  }
  av.varcfg=_avGrid.varcfg||{}; av.bruto=_avGrid.bruto||{}; /* config e dado bruto das sub-amostras/razão */
  
  /* Uma avaliação nova continua NOVA para a trilha mesmo depois que a gravação
     automática a pôs no estudo (editingAvId deixa de ser "__new__" no primeiro
     lançamento) — antes ela entrava como "Edição" e sem nada dito. */
  var _res = _avTrilhaResumo(_base, av);
  var action = _res.acao;
  var details = _res.details;
  
  if(isNew){
    study.avaliacoes.push(av);
    draftAv=null;
  }
  if(!av.carimbo) carimbar(curV,curSid,av.id,'aval',av.data,av.hora);
  else _recarimbaEvento(curV,curSid,av.id,'aval',av.data,av.hora);
  av._ts=_agoraTS(); /* carimbo: no merge, a edição mais nova vence */
  /* Trilha BPL: de→por célula + motivo (quando reabertura de avaliação assinada) */
  var _mud = _res.mudancas;
  var _reab = (_avReopen && _avReopen.avid===av.id) ? _avReopen : null;
  var _motivo = _reab ? _reab.motivo : null;
  /* editar avaliação ASSINADA invalida a assinatura → exige NOVA (exigência BPL) */
  if(_reab && av.carimbo && av.carimbo.rubrica){ av.carimbo.rubrica=null; av.carimbo.rubricaEm=null; av.carimbo.rubricaPor=null; av.carimbo.rubricaNome=null; av.carimbo.rubricaSignificado=null; av.carimbo.assinatura=null; }
  logStudyAuditInObject(study, action, details, { mudancas:(_mud&&_mud.length?_mud.slice(0,80):null), total_mudancas:(_mud?_mud.length:_res.total), motivo:_motivo });
  if(_avBase) _avBaseSoltar(_avBase.avid);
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
  try{
    /* Sem leitura não há o que assinar: só reprogramou a data (uso em campo, 12/2026). */
    if(_temLeitura && typeof openRubrica==='function' && !(av.carimbo&&av.carimbo.rubrica)) assinarAvaliacao(curV,curSid,av.id);
  }catch(e){}
}
function assinarAvaliacao(_rqid,_rsid,_raid){
  try{
    var _a0=((((data[_rqid]||{}).estudos||[]).find(function(s){return s.id===_rsid;})||{}).avaliacoes||[]).find(function(x){return x.id===_raid;});
    if(!_a0) return;
    if(_a0.carimbo && (_a0.carimbo.rubrica || _a0.carimbo.assinatura)) return;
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
        if(_a){ if(!_a.carimbo)_a.carimbo={};
          /* A assinatura cobre o que foi medido: variáveis, notas e dado bruto. */
          var _ass=_assinaturaNova('avaliacao',AssinaturaCore.conteudoAvaliacao(_a),'Conferido e assinado');
          _a.carimbo.assinatura=_ass; _a.carimbo.rubrica=AssinaturaCore.rubricaDe(_ass); _a.carimbo.rubricaEm=_ass.em;
          _a.carimbo.rubricaPor=_ass.por; _a.carimbo.rubricaNome=_ass.nome; _a.carimbo.rubricaSignificado=_ass.significado;
          _a._ts=_agoraTS(); save(); if(typeof setUnsavedChanges==='function')setUnsavedChanges(true); if(typeof cloudSave==='function')cloudSave();
          if(typeof openStudyDetail==='function')openStudyDetail(_rqid,_rsid); }
      }catch(e){} }, 'Avaliação '+(isoToBR(_rdata)||_rdata||''));
    }
  }catch(e){}
}

function closeEventEdit(){
  document.getElementById("eeOvl").classList.remove("open");
  try{ _avTrilhaPendente(); }catch(e){} /* fechou sem Salvar: o que a gravação automática pôs entra na trilha */
  try{ _aplTrilhaPendente(); }catch(e){} /* idem para o ▶ Iniciar / ⏹ Terminar da aplicação */
  try{ if(_avCloudTimer){ clearTimeout(_avCloudTimer); _avCloudTimer=null; } if(_unsavedChanges && typeof cloudSave==='function') cloudSave(); }catch(e){} /* ao fechar a avaliação, descarrega o autosave pra nuvem (checkpoint) */
  editingAplId=null;editingAvId=null;
  draftAp=null;draftAv=null;
  window._avEditing=false;
  try{ if(typeof cloudApplyPending==='function') cloudApplyPending(); }catch(e){}
  try{ if(window.AgractaParcelas)window.AgractaParcelas.refresh(); }catch(e){}
}


/* ============ EXPORT / IMPORT JSON ============ */
/* Os backups locais (retrato antes de ações destrutivas), o histórico da nuvem, o verificador
   de integridade, o armazenamento do aparelho, o exportar e importar JSON e o exportar planilha Excel moram em
   modulos/backup-exportar.js. */

/* Override para abrir painel novo quando clica em "+ ADICIONAR" */
function openStudyEdit(qid,sid){
  if(sid)openStudyEditV2(qid,sid);
  else openNewStudy(qid);
}


/* ============ PAINEL "HOJE" ============ */

function openToday(){
  /* um popup de nota aberto no mapa ficava por cima do painel */
  try{ if(typeof _map!=='undefined'&&_map) _map.closePopup(); }catch(e){}
  agO=false;
  var p=document.getElementById("agendaPanel"); if(p) p.classList.remove("open");
  var o=document.getElementById("todayOvl");
  o.classList.remove("ag-quadro");
  renderToday();
  o.classList.add("open");
  if(window.agNavegacao)window.agNavegacao(o,1,closeToday,true);
  try{ o.scrollTop=0; }catch(e){}
}

function closeToday(){
  var o=document.getElementById("todayOvl");
  if(o){ o.classList.remove("open"); o.classList.remove("ag-quadro"); }
  agO=false;
  var p=document.getElementById("agendaPanel"); if(p) p.classList.remove("open");
}

function collectTodayEvents(windowDays, incluirDispensados){
  /* Retorna todos os eventos que estão hoje, atrasados ou dentro da janela */
  var out=[];
  var now=today0();
  /* ZERO É ZERO. Era `windowDays||1`, e o 0 virava 1: o selo do botão HOJE
     ("só hoje + atrasados") contava também o que é de amanhã. Só a falta do
     argumento vale 1, que é o que os chamadores antigos esperam. */
  var limit=(typeof windowDays==='number' && !isNaN(windowDays))?windowDays:1;
  Object.keys(data).forEach(function(qid){
    /* Mesma regra do mapa e da agenda: ensaio encerrado nao gera mais evento.
       Sem isto o "HOJE" contava avaliacao de estudo terminado e o botao ficava
       vermelho por um atraso que ninguem vai lancar — a mesma urgencia
       inventada que aparecia na bolinha da quadra. */
    estudosAtivos(qid).forEach(function(study){
      study=normalizeStudy(study);
      var evs=studyEventsV2(study);
      evs.forEach(function(ev){
        if(ev.realizada)return;
        var _disp=_agEstaDispensado(study,ev);
        if(_disp && !incluirDispensados) return;
        var diff=daysBetween(now,ev.date);
        if(diff<=limit){
          out.push({qid:qid,study:study,ev:ev,diff:diff,dispensado:_disp});
        }
      });
    });
  });
  /* Ordena: atrasados primeiro, depois hoje, depois próximos */
  out.sort(function(a,b){return a.diff-b.diff});
  return out;
}

/* O PAINEL DO DIA.
   Pedido de uso: "um dashboard no hoje, de hoje mesmo — o que tem pra hoje de
   verdade". O painel antigo era uma lista de cartões dos próximos três dias com
   três números em cima; o "hoje" se perdia no meio do "depois".
   Agora a tela responde, de cima para baixo, o que se pergunta de manhã:
     · como está a semana         — a faixa de sete dias, com as bolinhas da agenda
     · quanto tem                 — atrasados, hoje e os próximos sete dias
     · o que fazer agora          — o atrasado e o de hoje, com o atalho de cada um
     · o que separar para amanhã  — inclusive o aviso de estoque da aplicação
     · o que já saiu hoje         — o que foi registrado ao longo do dia
   O que é de depois mora na agenda, a um toque: a faixa e o "próximo" levam até
   ela já no dia certo. */
function renderToday(){
  var pnl=document.getElementById("todayPnl");
  if(!pnl) return;
  var A=window.AgendaCore, hoje=todayISO();
  /* "Para fazer hoje" é o de hoje E o atrasado: aplicação que devia ter
     acontecido e não aconteceu não deixa de ser trabalho do dia por envelhecer. */
  var paraHoje=collectTodayEvents(0, agVerDispensados);
  var amanha=collectTodayEvents(1, agVerDispensados).filter(function(e){ return e.diff===1; });
  var itens=A?agCalItens(agVerDispensados):[];
  var R=A?A.resumo(itens,hoje):null;
  var atrasados=paraHoje.filter(function(e){ return e.diff<0; }).length;
  var deHoje=paraHoje.length-atrasados;
  /* A visita semanal de BBCH conta junto: é trabalho de campo do dia como os outros. */
  itens.forEach(function(it){ if(it.tipo!=='acomp'||it.feito) return; if(it.iso<hoje) atrasados++; else if(it.iso===hoje) deHoje++; });

  var h=_agCabecaHtml('hoje');

  /* A semana em faixa, com as MESMAS bolinhas da agenda. Tocar num dia abre a
     agenda naquele dia. */
  if(A){
    h+='<div class="hj-faixa" role="list" aria-label="Hoje e os próximos seis dias">';
    A.faixa(hoje,itens,7).forEach(function(d){
      var falar=A.rotuloDia(d.iso)+(d.hoje?' (hoje)':'')+': '+
        (d.pendentes?(d.pendentes+' pendente'+(d.pendentes>1?'s':'')):'nada pendente')+
        (d.feitos?(', '+d.feitos+' feito'+(d.feitos>1?'s':'')):'');
      h+='<button type="button" role="listitem" class="hj-dia'+(d.hoje?' hoje':'')+'" onclick="hojeAbrirDia(\''+d.iso+'\')" aria-label="'+esc(falar)+'">'+
         '<span class="hj-sigla">'+d.sigla+'</span><span class="hj-n">'+d.dia+'</span>'+
         '<span class="agc-pts">'+d.pontos.map(function(p){ return '<i class="agc-pt '+p+'"></i>'; }).join('')+'</span></button>';
    });
    h+='</div>';
  }

  /* Os números do dia. O terceiro é a semana que vem pela frente — "amanhã"
     sozinho escondia a quinta-feira com três avaliações. */
  var adiante=R?R.semana:amanha.length;
  h+='<div class="today-summary">';
  h+='<div class="today-sum-item '+(atrasados>0?"urgent":"")+'"><div class="today-sum-n">'+atrasados+'</div><div class="today-sum-l">atrasado'+(atrasados!==1?'s':'')+'</div></div>';
  h+='<div class="today-sum-item '+(deHoje>0?"today":"")+'"><div class="today-sum-n">'+deHoje+'</div><div class="today-sum-l">hoje</div></div>';
  h+='<div class="today-sum-item '+(adiante>0?"soon":"")+'"><div class="today-sum-n">'+adiante+'</div><div class="today-sum-l">'+(R?'próx. 7 dias':'amanhã')+'</div></div>';
  h+='</div>';

  var _nD=_agTotalDispensados(), _escondidos=(_nD && !agVerDispensados);
  h+='<div class="today-section-title">Para fazer hoje'+(paraHoje.length?(' ('+paraHoje.length+')'):'')+'</div>';
  if(!paraHoje.length){
    var _temAcV=itens.some(function(it){ return it.tipo==='acomp' && !it.feito && it.iso<=hoje; });
    h+='<div class="hj-livre"><div class="hj-livre-t">✓ '+(_escondidos?'Nenhum lembrete ativo para hoje.':(_temAcV?'Nada pendente nos estudos hoje.':'Nada pendente para hoje.'))+'</div>';
    if(R && R.proximo){
      h+='<button type="button" class="hj-prox" onclick="hojeAbrirDia(\''+R.proximo.iso+'\')">Próximo: '+
         esc(_agCalRotulo(R.proximo,true))+' · '+esc(A.rotuloDia(R.proximo.iso))+' ›</button>';
    }else if(!_escondidos){
      h+='<div class="hj-livre-s">Nenhum compromisso marcado nos estudos ativos.</div>';
    }
    if(_escondidos) h+='<div class="hj-livre-s">Há '+_nD+' lembrete'+(_nD>1?'s dispensados':' dispensado')+' — o botão no fim da tela mostra.</div>';
    h+='</div>';
  }else{
    h+='<div class="today-list">'+paraHoje.map(function(e){ return renderTodayCard(e); }).join('')+'</div>';
  }

  /* Visita semanal de BBCH das quadras acompanhadas: o que venceu e o de hoje. */
  var _acV=itens.filter(function(it){ return it.tipo==='acomp' && !it.feito && it.iso<=hoje; })
                .sort(function(x,y){ return x.iso<y.iso?-1:(x.iso>y.iso?1:0); });
  if(_acV.length){
    h+='<div class="today-section-title">BBCH das quadras ('+_acV.length+')</div><div class="hj-feitos">';
    _acV.forEach(function(it){
      var d=data[it.qid]||{}, st=estadioQuadra(it.qid);
      h+='<button type="button" class="hj-feito hj-acomp'+(it.iso<hoje?' atrasada':'')+'" onclick="agAbrirAcomp(\''+esc(_avCroquiEscJs(it.qid))+'\')">'+
         '<span class="hj-ok" aria-hidden="true">'+(it.iso<hoje?'!':'○')+'</span><span class="hj-feito-t"><b>'+esc(quadraNome(it.qid))+' · registrar BBCH</b>'+
         '<small>'+esc([d.cultura, st&&st.s?('esperado '+st.s+(st.l?' '+st.l:'')):'', it.iso<hoje?('atrasada '+(-it.diff)+' '+_nP(-it.diff,'dia','dias')):'hoje'].filter(Boolean).join(' · '))+'</small></span></button>';
    });
    h+='</div>';
  }

  var _nAc=(typeof _notasPedindoAcao==='function')?_notasPedindoAcao():[];
  if(_nAc.length){
    h+='<div class="today-section-title">Notas de campo pedindo aplicação ('+_nAc.length+')</div><div class="hj-feitos">';
    _nAc.forEach(function(n){
      h+='<button type="button" class="hj-feito" onclick="irParaNota(\''+esc(_avCroquiEscJs(n.id))+'\')">'+
         '<span class="hj-ok" aria-hidden="true">!</span><span class="hj-feito-t"><b>'+esc(n.titulo||'Nota de campo')+'</b>'+
         '<small>'+esc([n.quadraId?quadraNome(n.quadraId):'', isoToBR(n.criadoEm)||'', n.severidade?('severidade '+({baixa:'baixa',media:'média',alta:'alta'}[n.severidade]||n.severidade)):''].filter(Boolean).join(' · '))+'</small></span></button>';
    });
    h+='</div>';
  }

  /* AMANHÃ: o que se separa hoje para não faltar amanhã. */
  if(amanha.length){
    h+='<div class="today-section-title">Amanhã ('+amanha.length+')</div>';
    h+='<div class="today-list">'+amanha.map(function(e){ return renderTodayCard(e); }).join('')+'</div>';
  }

  /* FEITO HOJE: o que saiu da lista de cima ao longo do dia. Aplicação pela data
     em que foi registrada; avaliação quando a grade fechou. */
  var feitos=itens.filter(function(it){ return it.feito && it.iso===hoje; });
  if(feitos.length){
    h+='<div class="today-section-title">Feito hoje ('+feitos.length+')</div><div class="hj-feitos">';
    feitos.forEach(function(it){
      if(it.tipo==='acomp'){
        h+='<button type="button" class="hj-feito" onclick="closeToday();showD(\''+esc(_avCroquiEscJs(it.qid))+'\')">'+
           '<span class="hj-ok" aria-hidden="true">✓</span><span class="hj-feito-t"><b>'+esc(_agCalRotulo(it))+'</b>'+
           '<small>'+esc(quadraNome(it.qid))+(it.reg&&it.reg.user?' · '+esc(it.reg.user):'')+'</small></span></button>';
        return;
      }
      h+='<button type="button" class="hj-feito" onclick="goToStudy(\''+esc(_avCroquiEscJs(it.qid))+'\',\''+esc(_avCroquiEscJs(it.study.id))+'\')">'+
         '<span class="hj-ok" aria-hidden="true">✓</span><span class="hj-feito-t"><b>'+esc(_agCalRotulo(it))+'</b>'+
         '<small>'+esc(quadraNome(it.qid))+' · '+esc(it.study.codigo||it.study.nome||'')+'</small></span></button>';
    });
    h+='</div>';
  }

  /* Rodapé: a faxina dos lembretes — a ação mais rara, por último. O mês
     inteiro está na aba Calendário, logo acima. */
  h+='<div class="hj-rodape">';
  var _pend3=collectTodayEvents(3).length;
  if(_pend3 || _nD){
    h+='<div class="ag-acoes">';
    /* O mesmo rótulo limpava 3 dias aqui e 30 na lista, com números diferentes. */
    if(_pend3) h+='<button class="ag-acao" onclick="agLimparHoje()">Limpar lembretes dos próximos 3 dias ('+_pend3+')</button>';
    if(_nD) h+='<button class="ag-acao ag-acao-alt" onclick="agToggleDispensados()">'+(agVerDispensados?'Ocultar':'Ver')+' dispensados ('+_nD+')</button>';
    h+='</div>';
  }
  h+='</div>';

  pnl.innerHTML=h;
}
/* Da faixa da semana (ou do "próximo") para a agenda, já no dia tocado. */
function hojeAbrirDia(iso){
  abrirAgendaNoDia(iso);
}
/* O tempo de agora: a mesma leitura do mostrador do mapa, que o HOJE, em tela
   cheia, cobre. Não busca nada — sem leitura recente, a linha não aparece, e a
   fonte vai escrita ao lado, para medição de estação não se passar por previsão. */
function _hojeClimaHtml(){
  var c=(typeof _climaChipUltimo!=='undefined')?_climaChipUltimo:null;
  if(!c || !(Date.now()-c.em<2*3600e3)) return '';
  var p=[];
  if(c.temp!=null) p.push(String(c.temp).replace('.',',')+' °C');
  if(c.umidade!=null) p.push('UR '+c.umidade+' %');
  if(c.vento!=null) p.push('vento '+c.vento+' km/h');
  if(!p.length) return '';
  var fonte=c.estacao?('estação'+(c.lugar?(' '+c.lugar):'')):'previsão para o centro do mapa';
  return '<div class="hj-clima">'+(typeof ic==='function'?ic('weather',14):'')+
         '<span>'+esc(p.join(' · '))+'</span><small>'+esc(fonte+(c.hora?(' · '+c.hora):''))+'</small></div>';
}
/* Onde começar ou continuar uma avaliação: a primeira parcela que ainda deve
   leitura, na ordem de caminhada — o número da estaca, quando há randomização.
   É a mesma conta do "continuar de onde parou" da página do estudo. */
function _hojeGuiaParcela(e){
  var P=window.PendenciasCore;
  if(!P || !e || !e.ev || e.ev.type!=='eval') return null;
  var st=e.study, av=((st&&st.avaliacoes)||[]).find(function(a){ return a && a.id===e.ev.id; });
  if(!av) return null;
  try{
    var pend=P.parcelasPendentes(st,av,P.mapaParcelas(st));
    if(!pend.length) return null;
    var nome=String(P.nomeParcela(pend[0].info)||'').replace(/^parcela /,'');
    var comecou=!!(e.ev.progresso && e.ev.progresso.started), n=pend.length;
    var un=(typeof _ueNome==='function')?_ueNome(st,e.qid):'parcela', fem=(un!=='pote');
    return {parcela:pend[0].key, faltam:n,
            texto:(comecou?((n>1?'Faltam ':'Falta ')+n+' '+un+(n>1?'s':'')):(n+' '+un+(n>1?'s':'')+' para avaliar'))+
                  (nome?((comecou?(fem?' — a próxima é a ':' — o próximo é o '):(fem?' — começa pela ':' — começa pelo '))+nome):'')+'.'};
  }catch(err){ return null; }
}

function renderTodayCard(e){
  var q=data[e.qid]||{};
  var cls='normal';
  var lbl='';
  if(e.diff<0){cls='urgent';lbl='Atrasado '+Math.abs(e.diff)+'d'}
  else if(e.diff===0){cls='today';lbl='HOJE'}
  else if(e.diff===1){cls='soon';lbl='Amanhã'}
  else{cls='normal';lbl='em '+e.diff+'d'}

  var typeName=e.ev.type==='apl'?
    ('Aplicação '+e.ev.idx+'/'+e.ev.total):
    /* Com o número: duas avaliações do mesmo estudo (uma atrasada, outra de
       hoje) saíam como dois cartões "Avaliação" iguais. */
    ('Avaliação'+(e.ev.idx?' '+e.ev.idx:'')+(e.ev.tipo?' — '+e.ev.tipo:''));
  var iconCls=e.ev.type==='apl'?'apl':'eval';

  var _k=esc(_avCroquiEscJs(_agEvKey(e.ev))), _sid=esc(_avCroquiEscJs(e.study.id)), _q=esc(_avCroquiEscJs(e.qid));
  var _btn = e.dispensado
    ? '<button class="ag-x ag-x-volta" title="Trazer o lembrete de volta" onclick="event.stopPropagation();agRestaurar(\''+_q+'\',\''+_sid+'\',\''+_k+'\')">&#8630;</button>'
    : '<button class="ag-x" title="Dispensar o lembrete (o evento segue pendente)" onclick="event.stopPropagation();agDispensar(\''+_q+'\',\''+_sid+'\',\''+_k+'\',\''+esc(_avCroquiEscJs(typeName))+'\')">&times;</button>';
  /* As duas coisas que o cartão sabia e não dizia: por qual parcela começar a
     avaliação, e se o estoque cobre a aplicação. Em funções à parte, e só se
     existirem — o cartão continua de pé sem elas. */
  var guia=(e.ev.type==='eval' && typeof _hojeGuiaParcela==='function')?_hojeGuiaParcela(e):null;
  var avisos=[];
  if(e.ev.type==='apl' && typeof estudoAvisosEstoque==='function'){ try{ avisos=estudoAvisosEstoque(e.study,e.qid)||[]; }catch(err){} }
  var h='<div class="today-card '+cls+(e.dispensado?' ag-dispensado':'')+'">';
  h+='<div class="today-card-head">';
  h+='<span class="today-card-badge '+iconCls+'">'+(e.ev.type==='apl'?'APL':'AV')+'</span>';
  h+='<span class="today-card-lbl">'+esc(lbl)+'</span>';
  h+=_btn;
  h+='</div>';
  h+='<div class="today-card-body" onclick="goToStudy(\''+_q+'\',\''+_sid+'\')">';
  /* Laboratório não tem cultura: a "Soja" que aparecia ali vinha do padrão. */
  var _hjLab=false; try{ _hjLab=isQuadraLab(e.qid); }catch(_e){}
  h+='<div class="today-card-quadra">'+esc(quadraNome(e.qid))+(_hjLab?'':' · '+esc(studyCultura(e.study,q)||"—"))+'</div>';
  h+='<div class="today-card-estudo">'+esc(e.study.codigo||"(sem código)")+'</div>';
  h+='<div class="today-card-evt">'+esc(typeName)+'</div>';
  if(e.ev.progresso){var pr=e.ev.progresso;h+='<div class="today-card-evt">'+(pr.total?pr.filled+' de '+pr.total+' valores completos':'Definir as variáveis da avaliação')+'</div>';}
  if(guia) h+='<div class="today-card-guia">'+esc(guia.texto)+'</div>';
  avisos.slice(0,2).forEach(function(a){ h+='<div class="today-card-aviso">⚠ '+esc(a.texto)+'</div>'; });
  if(avisos.length>2) h+='<div class="today-card-aviso">⚠ e mais '+(avisos.length-2)+' aviso'+(avisos.length-2>1?'s':'')+' de estoque no estudo.</div>';
  h+='</div>';
  h+='<div class="today-card-actions">';
  if(e.ev.type==='apl'){
    h+='<button class="today-card-quick" onclick="quickRegisterAplicacao(\''+_q+'\',\''+_sid+'\')">Registrar aplicação</button>';
  }else{
    h+='<button class="today-card-quick" onclick="quickRegisterAvaliacao(\''+esc(_avCroquiEscJs(e.qid))+'\',\''+esc(_avCroquiEscJs(e.study.id))+'\',\''+esc(_avCroquiEscJs(e.ev.tipo||""))+'\',\''+esc(_avCroquiEscJs(e.ev.id||""))+'\''+
       (guia?(',\''+esc(_avCroquiEscJs(guia.parcela))+'\''):'')+')">'+(e.ev.progresso&&e.ev.progresso.started?'Continuar avaliação':'Abrir avaliação')+'</button>';
  }
  h+='</div>';
  h+='</div>';
  return h;
}

function goToStudy(qid,sid){
  closeToday();
  openStudyDetail(qid,sid);
}

/* ============ ATALHO RÁPIDO DE REGISTRO (2 toques) ============ */
/* Direto do painel Hoje: clica no botão, abre modal pré-preenchido com data de hoje */

function quickRegisterAplicacao(qid,sid){
  curV=qid;curSid=sid;
  var q=data[qid],study=(q.estudos||[]).find(function(s){return s.id===sid});
  if(!study)return;
  normalizeStudy(study);
  closeToday();
  openStudyEditAplicacao("__new__");
}

/* `parcela` (opcional): a grade abre JÁ nela — é o "continuar de onde parou"
   do cartão do HOJE. Sem ela, abre como sempre abriu. */
function quickRegisterAvaliacao(qid,sid,tipoSugerido,avid,parcela){
  curV=qid;curSid=sid;
  var q=data[qid],study=((q||{}).estudos||[]).find(function(s){return s.id===sid});
  if(!study)return;
  if(estudoFinalizado(study)){openStudyDetail(qid,sid);return;}
  if(avid && !(study.avaliacoes||[]).some(function(a){return a.id===avid;})){
    _stxToast('Esta avaliação não está mais no estudo. Confira a agenda atual.');return;
  }
  normalizeStudy(study);
  closeToday();
  openStudyEditAvaliacao(avid||"__new__",tipoSugerido,false,(avid&&parcela)?parcela:'');
}

/* ============ BUSCA ============ */

function openSearch(){
  var host=document.getElementById("searchOvl");
  host.classList.add("open");
  if(window.agNavegacao)window.agNavegacao(host,-1,closeSearch,true);
  setTimeout(function(){
    var inp=document.getElementById("searchInput");
    if(inp)inp.focus();
  },100);
  renderSearchResults("");
}

function closeSearch(){
  document.getElementById("searchOvl").classList.remove("open");
}

var _searchTimer=null;
function onSearchInput(){
  clearTimeout(_searchTimer);
  _searchTimer=setTimeout(function(){
    var v=document.getElementById("searchInput").value;
    renderSearchResults(v);
  },150);
}

function renderSearchResults(query){
  var q=normStr((query||"").trim());
  var results=[];
  Object.keys(data).sort().forEach(function(qid){
    /* Chaves internas guardam configuração, auditoria e ISMS — nunca são quadras. */
    if(String(qid).indexOf('__')===0) return;
    var d=data[qid]||{};
    var score=0;
    var matches=[];
    if(!q) score=1;
    if(q&&normStr(quadraNome(qid)).indexOf(q)>=0){score+=10;matches.push("quadra")}
    if(q&&normStr(getCulturas(d).map(function(c){return c.cultura;}).join(" ")).indexOf(q)>=0){score+=5;matches.push("cultura")}
    /* Especialidade do laboratório: "fitopatologia" achava só o lab que tinha
       a palavra no nome; o misto e os estudos dele ficavam de fora. */
    var _labHit=false; try{ _labHit=!!(q&&isQuadraLab(qid)&&normStr(quadraLabRotulo(qid)).indexOf(q)>=0); }catch(e){}
    if(q&&normStr(getCulturas(d).map(function(c){return c.cultivar;}).join(" ")).indexOf(q)>=0){score+=3;matches.push("cultivar")}
    /* o lab aparece; os estudos dele entram só pela área de cada um (abaixo) */
    if(score>0||_labHit) results.push({qid:qid,d:d,matches:_labHit?matches.concat("laboratório"):matches,score:score+(_labHit?4:0),type:"quadra"});
    (d.estudos||[]).forEach(function(s){
      s=normalizeStudy(s);
      var trat=(s.tratamentos||[]).map(function(t){return [t.id,t.produto,t.dose,t.volume,t.obs].join(' ');}).join(' ');
      /* Também alvo, local, pessoas e datas (dd/mm): "lagarta", "rio claro",
         "Souza" e "09/12" não achavam nada (uso 2, #60). */
      var _loc=''; try{ var _l=LOCAIS&&QLOCAL&&LOCAIS[QLOCAL[qid]]; _loc=(_l&&_l.nome)||''; }catch(e){}
      var _pes=[]; try{ (s.aplicacoes||[]).forEach(function(a){ var c=a&&a.condicoes; if(c&&c.aplicador) _pes.push(c.aplicador); }); (s.audit||[]).forEach(function(e){ if(e&&e.user) _pes.push(e.user); }); if(s.responsavel) _pes.push(s.responsavel); if(s.protocolo&&s.protocolo.diretor) _pes.push(s.protocolo.diretor); }catch(e){}
      var _datas=[]; try{ [s.dataInicio].concat((s.aplicacoes||[]).map(function(a){return a&&a.data;}),(s.avaliacoes||[]).map(function(a){return a&&a.data;})).forEach(function(d){ if(d){ _datas.push(isoToBR(d)); } }); }catch(e){}
      var _area=''; try{ if(isQuadraLab(qid)) _area='Laboratório'; }catch(e){}
      var stxt=[s.codigo,s.nome,s.descricao,s.tipo,s.tipoEstudo,_area,s.alvo,s.alvoSci,(s.protocolo||{}).alvo,quadraNome(qid),_loc,trat,_pes.join(' '),_datas.join(' ')].join(' ');
      var hit=!q || normStr(stxt).indexOf(q)>=0 || score>0;
      if(hit){
        results.push({qid:qid,d:d,s:s,matches:["estudo"],score:score+(q&&normStr(stxt).indexOf(q)>=0?8:0),type:"estudo"});
      }
    });
  });
  if(q) results.sort(function(a,b){ return (b.score||0)-(a.score||0) || String(a.qid).localeCompare(String(b.qid)); });

  var h='';
  if(results.length===0){
    h='<div class="search-empty">Nenhum resultado para "'+esc(query)+'"</div>';
  }else{
    h='<div class="search-count">'+results.length+' resultado'+(results.length!==1?'s':'')+'</div><div class="search-list">';
    results.forEach(function(r){
      if(r.type==="quadra"){
        h+='<div class="search-item" onclick="jumpToQuadra(\''+esc(r.qid)+'\')">';
        h+='<div class="search-item-head">';
        h+='<span class="search-item-id">'+esc(quadraNome(r.qid))+'</span>';
        var _tg=r.d.cultura||((typeof isQuadraLab==='function'&&isQuadraLab(r.qid))?'Laboratório':''); if(_tg)h+='<span class="search-item-tag">'+esc(_tg)+'</span>';
        h+='</div>';
        if(r.d.cultivar)h+='<div class="search-item-sub">'+esc(r.d.cultivar)+'</div>';
        var nEst=(r.d.estudos||[]).length;
        if(nEst>0)h+='<div class="search-item-meta">'+nEst+' estudo'+(nEst!==1?'s':'')+'</div>';
        h+='</div>';
      }else{
        h+='<div class="search-item estudo" onclick="jumpToStudy(\''+esc(r.qid)+'\',\''+esc(r.s.id)+'\')">';
        h+='<div class="search-item-head">';
        h+='<span class="search-item-id">'+esc(r.s.codigo||"(sem código)")+'</span>';
        h+='<span class="search-item-tag">'+esc(quadraNome(r.qid))+'</span>';
        h+='</div>';
        if(r.s.descricao)h+='<div class="search-item-sub">'+esc(_cortaPalavra(r.s.descricao,70))+'</div>';
        h+='</div>';
      }
    });
    h+='</div>';
  }

  document.getElementById("searchResults").innerHTML=h;
}

function jumpToQuadra(qid){
  closeSearch();
  showD(qid);
}

function jumpToStudy(qid,sid){
  closeSearch();
  openStudyDetail(qid,sid);
}


/* Local (fazenda) de uma quadra, com nome legível. Nasceu na Central de ensaios,
   que saiu na 20a publicação; a ficha de execução do estudo continua usando. */
function _studyPanelLocal(qid){
  try{ ensureLocais(); }catch(e){}
  var lid=(typeof QLOCAL!=='undefined'&&QLOCAL&&QLOCAL[qid])||localAtivo||HOME_LOCAL;
  return {id:lid,nome:(typeof LOCAIS!=='undefined'&&LOCAIS&&LOCAIS[lid]&&LOCAIS[lid].nome)||'Sem local'};
}

/* ============ BOTÃO "HOJE" E BUSCA NO TOPO ============ */
/* Injeta os botões dentro da top-bar-right existente */
function injectTopbarButtons(){
  var tbr=document.querySelector(".top-bar-right");
  if(!tbr||document.getElementById("ec-tools"))return;
  /* O botão Hoje saiu: o Agenda (index.html) abre no Hoje e leva o selo do dia.
     Qualquer outro botão da barra fecha a tela da Agenda. */
  if(!tbr.__fechaHoje){ tbr.__fechaHoje=true; tbr.addEventListener('click',function(ev){
    var b=ev.target&&ev.target.closest&&ev.target.closest('button'); if(!b||b.classList.contains('btn-today')) return;
    try{ closeToday(); }catch(e){}
    try{ if(typeof _map!=='undefined'&&_map) _map.closePopup(); }catch(e){}
  },true); }
  var btnBusca=document.createElement("button");
  btnBusca.className="btn-sm btn-search";
  btnBusca.innerHTML=ic('search',18)+'<span class="tb-nav-label">Buscar</span>';
  btnBusca.setAttribute("aria-label","Buscar");
  btnBusca.onclick=openSearch;
  /* Este atalho era um segundo painel de estudos, com filtros próprios, e
     concorria com a aba Estudos do Conhecimento sem oferecer o dossiê: nem
     gráficos, nem a vista do campo, nem estatística. Duas listas de estudo com
     poderes diferentes ensinam a pessoa a procurar no lugar errado.
     Agora ele abre o Conhecimento direto na aba Estudos — mesma posição na
     barra, mesmo gesto, e de lá se chega a tudo. Criar estudo não passava por
     aqui: continua no "+ ADICIONAR" de dentro da quadra. */
  var btnConhec=document.createElement("button");
  btnConhec.className="btn-sm btn-studies";
  btnConhec.innerHTML=ic('sheet',18)+'<span class="tb-nav-label">Resultados</span>';
  btnConhec.setAttribute("aria-label","Análise de resultados");
  btnConhec.onclick=function(){
    if(typeof abrirConhecimento==='function')abrirConhecimento({aba:'estudos'});
    else if(typeof _stxToast==='function')_stxToast('O Conhecimento não carregou neste aparelho. Abra de novo com conexão.');
  };
  btnConhec.id='agResultados';
  var catalogo=document.createElement('button');
  catalogo.className='btn-sm';
  catalogo.id='ec-launch';
  catalogo.innerHTML=ic('leaf',18)+'<span class="tb-nav-label">Estudos</span>';
  catalogo.onclick=function(){ window.abrirEstudosCampo(); };
  var auxiliares=document.createElement('div');
  auxiliares.id='ec-tools';
  auxiliares.appendChild(btnBusca);
  tbr.parentNode.appendChild(auxiliares);
  var clima=document.createElement('button');
  clima.id='ec-weather';
  clima.className='btn-sm';
  clima.innerHTML=ic('weather',18)+'<span class="tb-nav-label">Clima</span>';
  clima.onclick=function(){if(typeof abrirClimaPagina==='function')abrirClimaPagina();else toggleClima();};
  tbr.appendChild(clima);
  var paisagem=document.createElement('div');
  paisagem.className='ec-scene';
  paisagem.setAttribute('aria-hidden','true');
  paisagem.innerHTML='<span class="ec-image" style="--x:0%;--y:100%"></span>';
  tbr.appendChild(paisagem);
  tbr.appendChild(catalogo);
  tbr.appendChild(btnConhec);
}

/* Visitas semanais de BBCH com data até daqui a `ate` dias: [{qid, diff}]. */
function _acompVisitasAte(ate){
  var out=[];
  try{ var _AC=_acompCore(); if(_AC) Object.keys(data).forEach(function(qid){ if(qid==='__config') return; var px=acompProximaVisita(qid); if(!px) return; var df=_AC.dias(todayISO(),px); if(df<=ate) out.push({qid:qid,diff:df}); }); }catch(e){}
  return out;
}
function updateTodayBadge(){
  var el=document.getElementById("todayBadge");
  if(!el)return;
  /* só hoje + atrasados; a visita de BBCH da quadra também está na tela Hoje */
  var events=collectTodayEvents(0).concat(_acompVisitasAte(0));
  el.textContent=events.length;
  el.style.setProperty('display', events.length>0?'inline-flex':'none', 'important'); /* sem "HOJE 0" */
  var btn=el.parentElement;
  if(btn){
    btn.classList.remove("has-urgent","has-today");
    if(events.length>0){
      var hasOverdue=events.some(function(e){return e.diff<0});
      btn.classList.add(hasOverdue?"has-urgent":"has-today");
    }
  }
}


/* ============ INIT ============ */
if(!window.AgractaRuntime)window.onerror=function(msg,src,line,col,err){
  var b=document.createElement('div');
  b.style.cssText='position:fixed;top:50px;left:8px;right:8px;background:#300;color:#fff;padding:10px;z-index:9999;font:12px monospace;border:1px solid #f55;border-radius:6px;white-space:pre-wrap';
  b.textContent='ERRO: '+msg+'\nLinha: '+line+':'+col+'\n'+(err&&err.stack?err.stack:'');
  document.body.appendChild(b);
  return false;
};
function init(){
  if(window._initDone)return;
  window._initDone=true;
  try{
    /* A NAVEGAÇÃO VEM PRIMEIRO, e em try próprio. Ela estava depois do render()
       dentro do mesmo try: um render() que estourasse levava a barra embora
       junto, e com ela o único atalho para o Conhecimento. Construir os botões
       só depende do HTML estático, então não há motivo para depender do mapa. */
    try{ injectTopbarButtons(); }catch(e){}
    document.getElementById("dateInfo").textContent=_agFormatDateTime(Date.now(),{day:'numeric',month:'short',year:'numeric'});
    render();
  renderLeg();
  /* Os selos de Hoje e da Agenda recalculam os eventos de todos os estudos
     (~70 ms num celular de entrada, com 120 estudos). São só contadores nos
     botões: entram logo depois de o mapa aparecer (auditoria 01/12/2026, M2). */
  _depoisDoPrimeiroQuadro(function(){ try{ updateTodayBadge(); }catch(e){} try{ updateAgendaBadge(); }catch(e){} });
  ensureLocais(); buildLocalChip(); try{ enquadrarLocalInicial(); }catch(e){}
  /* O Local ativo é a reserva; com permissão, o mapa passa para onde a pessoa
     realmente está, como o botão de localização do Maps. */
  try{ autoLocateOnOpen(); }catch(e){}
  /* Chip do clima sobre o mapa. Em try próprio: rede fora do ar aqui não pode
     derrubar o resto do init — o app abre offline no talhão. */
  try{ climaChipIniciar(); }catch(e){}
  /* Backup "ao abrir" em dois tempos (auditoria 01/12/2026, M2). O RETRATO
     sai agora, antes de a nuvem poder mesclar qualquer coisa — é ele que
     permite voltar atrás de uma sincronização ruim. A GRAVAÇÃO (serializar,
     medir a cota, escrever no localStorage e no cofre) custava ~100 ms com o
     mapa ainda travado e vai para o primeiro momento ocioso. */
  try{ window._safetyAberturaPendente=safetySnap(); _depoisDaAbertura(_gravarBackupAbertura); }catch(e){}
  if(typeof authInit==='function') authInit(); else if(typeof cloudStart==='function') cloudStart();
  /* verificação de integridade automática ao abrir: removida a pedido (a função openIntegridade segue no código) */
  }catch(e){
    var b=document.createElement('div');
    b.style.cssText='position:fixed;top:50px;left:8px;right:8px;background:#300;color:#fff;padding:10px;z-index:9999;font:12px monospace;border:1px solid #f55;border-radius:6px;white-space:pre-wrap';
    b.textContent='ERRO INIT: '+e.message+'\n'+(e.stack||'');
    document.body.appendChild(b);
  }
}
try{load();}catch(e){
  var b=document.createElement('div');
  b.style.cssText='position:fixed;top:50px;left:8px;right:8px;background:#300;color:#fff;padding:10px;z-index:9999;font:12px monospace;border:1px solid #f55;border-radius:6px;white-space:pre-wrap';
  b.textContent='ERRO LOAD: '+e.message+'\n'+(e.stack||'');
  document.body.appendChild(b);
}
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
  ensureISMS();
  _ISMS_FIELDS.forEach(function(f){ var el=document.getElementById('isms_'+f.k); if(el) data.__isms[f.k]=el.value; });
  data.__isms._updatedAt=new Date().toISOString(); data.__isms._updatedBy=(typeof _currentUserName==='function'?_currentUserName():'');
  save(); if(typeof setUnsavedChanges==='function')setUnsavedChanges(true); if(typeof cloudSave==='function'){ try{ cloudSave(); }catch(e){} }
  if(typeof _stxToast==='function') _stxToast('ISMS salvo — aguarde "salvo na nuvem".');
}
function exportISMS(){
  try{ ensureISMS(); var m=data.__isms;
    var md='# ISMS do Laboratório — Agracta\n\nExportado: '+new Date().toLocaleString('pt-BR')+'  ·  por: '+esc(m._updatedBy||'')+'\n';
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
      '<div style="font-weight:700;color:var(--text);margin-bottom:6px">Autorizar Novo Técnico</div>'+
      '<div style="font-size:10px;color:var(--text-2);line-height:1.45;margin-bottom:8px;background:var(--surface-2);border:1px solid var(--gp-line,#1f2c22);border-radius:8px;padding:7px 8px">Cria o <b>login</b> no Firebase e libera o técnico no Agracta. Se o e-mail já existir, o acesso é reativado; use <b>redefinir senha</b> para enviar um link ao técnico.</div>'+
      '<div style="display:flex;gap:6px">'+
        '<input id="addUsrEmail" class="delpwd-inp" style="padding:8px;font-size:12px;flex:1" type="email" placeholder="E-mail" autocomplete="off" autocapitalize="none">'+
        '<input id="addUsrNome" class="delpwd-inp" style="padding:8px;font-size:12px;flex:1" type="text" placeholder="Nome do Técnico" autocomplete="off">'+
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

// Detecção de URL admin (?admin ou #admin)
if(window.location.search.indexOf('admin')>=0 || window.location.hash.indexOf('admin')>=0){
  history.replaceState(null, "", window.location.pathname);
  setTimeout(function(){ openAdminPanel(); }, 800);
}

/* ===== Tema claro/escuro: classe .light no <html>, persistida em localStorage ===== */
function toggleTheme(){
  var r=document.documentElement, light=!r.classList.contains('light');
  r.classList.add('theming'); clearTimeout(window._thT); window._thT=setTimeout(function(){r.classList.remove('theming');},420);
  r.classList.toggle('light', light);
  try{ localStorage.setItem('agracta-theme', light?'light':'dark'); }catch(e){}
  try{ var m=document.querySelector('meta[name="theme-color"]'); if(m) m.content=light?'#ffffff':'#151619'; }catch(e){}
  try{ closeMainMenu(); }catch(e){}
  if(typeof _stxToast==='function') _stxToast(light?'◐ Tema claro ativado':'◑ Tema escuro ativado');
}

/* ===== Inputs numéricos: seleciona o valor ao focar — digitar substitui em vez de concatenar (ex.: "1" + tecla "2" virava "12") ===== */
document.addEventListener('focusin', function(e){
  var el=e.target;
  if(!el || el.tagName!=='INPUT') return;
  if(el.type!=='number' && el.inputMode!=='numeric' && el.inputMode!=='decimal') return;
  setTimeout(function(){ try{ if(document.activeElement===el) el.select(); }catch(_){} }, 0);
});

/* Bloco da janela no cartão da avaliação. Nasce fechado como um resumo de uma linha:
   a leitura de relance é "14 dias, 72 mm, média 24,6" — o resto se abre. */
function janelaBlocoHtml(qid, sid, av){
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  if(!study) return '';
  var j=janelaDaAvaliacao(av);
  var chave=_janelaChave(qid,sid,av.id);
  var estado=_janelaEstado[chave];

  if(!j){
    var ap=janelaAplicacaoAnterior(study, av);
    if(!ap || ap.data===av.data) return '';   /* sem intervalo, não há o que oferecer */
    if(estado==='buscando') return '<div class="jan-linha">Montando a janela ambiental…</div>';
    return '<div class="jan-linha">'+
      '<button class="jan-btn" onclick="janelaBuscar(\''+esc(qid)+'\',\''+esc(sid)+'\',\''+esc(av.id)+'\')">'+
      'Ambiente desde a aplicação de '+esc(isoToBR(ap.data)||ap.data)+'</button>'+
      (estado==='erro'?'<span class="jan-erro">falhou na última tentativa</span>':'')+'</div>';
  }

  var h='<div class="jan-bloco"><div class="jan-t">Ambiente entre a aplicação de '+
        esc(isoToBR(j.de)||j.de)+' e esta avaliação</div>'+
        '<div class="jan-resumo">'+esc(janelaResumo(j))+'</div>';
  var det=[];
  if(j.tempMin!=null) det.push('mín '+String(j.tempMin).replace('.',',')+' °C');
  if(j.urMedia!=null) det.push('UR média '+String(j.urMedia).replace('.',',')+'%');
  if(j.rajadaMax!=null) det.push('rajada máx '+String(j.rajadaMax).replace('.',',')+' km/h');
  if(j.radiacaoMedia!=null) det.push('radiação média '+String(j.radiacaoMedia).replace('.',',')+' W/m²');
  if(det.length) h+='<div class="jan-det">'+esc(det.join(' · '))+'</div>';
  var cob=janelaCobertura(j);
  if(cob) h+='<div class="jan-cob">⚠ '+esc(cob)+'</div>';
  h+='<div class="jan-pe">'+esc((j.fonte==='ecowitt-historico'?'Estação ':'')+'· lido em '+
     (function(){ try{ return new Date(j.ts).toLocaleString('pt-BR'); }catch(e){ return j.iso; } })())+
     '<button class="jan-btn mini" onclick="janelaBuscar(\''+esc(qid)+'\',\''+esc(sid)+'\',\''+esc(av.id)+'\',1)">reconsultar</button></div>';
  return h+'</div>';
}

function janelaBuscar(qid, sid, avid, forcar){
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  var av=study&&(study.avaliacoes||[]).filter(function(a){return a.id===avid;})[0];
  if(!av) return;
  _janelaEstado[_janelaChave(qid,sid,avid)]='buscando';
  try{ openStudyDetail(qid,sid); }catch(e){}
  consultarJanela(qid, sid, av, !!forcar, function(r){
    if(r&&r.erro && typeof _stxToast==='function') _stxToast(r.erro);
    try{ openStudyDetail(qid,sid); }catch(e){}
  });
}


/* Solo da quadra, análise de solo, calagem, recomendação e a camada de solo no
   mapa moram em modulos/solo.js, carregado antes deste arquivo. */

/* ===================== CHUVA DEPOIS DA APLICAÇÃO =================================
   A janela ambiental responde "o que aconteceu ENTRE a aplicação e a avaliação".
   Falta a pergunta que decide se a aplicação valeu: choveu LOGO DEPOIS? Produto
   lavado três horas após a pulverização não é produto que não funcionou — e sem
   esse dado o ensaio conclui a coisa errada com toda a confiança do mundo.

   O carimbo já guarda o instante e o clima da hora da pulverização; a estação já
   guarda o histórico. O que faltava era o fio: nada olhava para as horas
   SEGUINTES.

   A conta mora no proxy (`/clima/pos`), pela mesma razão da janela: são N
   chamadas à Ecowitt, o fan-out é dele, e o cache aproveita entre estudos da
   mesma estação. Aqui fica o que só o app pode fazer — guardar o que foi lido.

   E vale o mesmo que vale para a janela: FICA GRAVADA, não recalculada. A leitura
   muda quando a Ecowitt reprocessa, num registro BPL vale o que foi lido quando se
   registrou, e a aplicação precisa abrir offline. Reconsultar não apaga: a
   anterior vira histórico.

   DUAS DECLARAÇÕES ACOMPANHAM O NÚMERO, SEMPRE. Se a aplicação não tem hora, a
   conta é do dia inteiro — e "choveu 12 mm depois de pulverizar" vira "choveu
   12 mm no dia em que se pulverizou", que é outra frase. E se a janela ainda não
   fechou, 0 mm não é resposta: é uma janela aberta. ============================= */

var _posSeq=0, _posEstado={};      /* chave -> 'buscando' | 'erro' | null */
var POS_HORAS_PADRAO=48;

function posDaAplicacao(ap){ return (ap&&ap.pos)||null; }
function _posChave(qid, sid, apid){ return 'pos|'+qid+'|'+sid+'|'+apid; }

function consultarPos(qid, sid, ap, horas, forcar, cb){
  cb=cb||function(){};
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  if(!study||!ap||!ap.data){ cb(null); return; }
  if(ap.pos && !forcar){ cb(ap.pos); return; }

  /* Numa bancada não chove. Oferecer isso ali seria a §7-bis de novo. */
  if(typeof isQuadraLab==='function' && isQuadraLab(qid)){
    cb({erro:'Aplicação de bancada não tem chuva depois.'}); return;
  }
  var mac=(typeof _stationMacForQuadra==='function')?_stationMacForQuadra(qid):null;
  if(!mac){ cb({erro:'Esta quadra não tem estação meteorológica associada.'}); return; }

  var h=Math.max(1,parseInt(horas||POS_HORAS_PADRAO,10)||POS_HORAS_PADRAO);
  var chave=_posChave(qid,sid,ap.id), seq=++_posSeq;
  _posEstado[chave]='buscando';
  var url=NDVI_PROXY+'/clima/pos?mac='+encodeURIComponent(mac)+
          '&data='+encodeURIComponent(ap.data)+
          (ap.hora?('&hora='+encodeURIComponent(String(ap.hora).slice(0,5))):'')+
          '&horas='+encodeURIComponent(h);
  proxyFetch(url).then(function(r){ return r.json(); }).then(function(d){
    if(seq!==_posSeq && _posEstado[chave]!=='buscando') return;
    if(!d || d.error){ _posEstado[chave]='erro'; cb({erro:(d&&d.error)||'Não foi possível ler a chuva depois da aplicação.'}); return; }
    _posEstado[chave]=null;
    var p={
      data:ap.data, hora:(ap.hora||null), horas:d.horas,
      horaConhecida:!!d.hora_conhecida, completa:!!d.completa,
      dias:d.dias, diasComLeitura:d.dias_com_leitura, coberturaPct:d.cobertura_pct,
      diasSemLeitura:(d.dias_sem_leitura||[]),
      chuvaMm:d.chuva_mm, choveu:d.choveu,
      primeiraChuvaHoras:d.primeira_chuva_horas,
      fonte:d.fonte, mac:mac, ts:Date.now(), iso:new Date().toISOString(),
      app:(typeof APP_VER!=='undefined'?APP_VER:null)
    };
    if(ap.pos){ ap.posAnteriores=(ap.posAnteriores||[]); ap.posAnteriores.push(ap.pos); }
    ap.pos=p;
    ap._ts=_agoraTS();
    try{ save(); }catch(e){}
    cb(p);
  }).catch(function(){
    _posEstado[chave]='erro';
    cb({erro:'Servidor de clima sem resposta.'});
  });
}

/* Uma linha, do jeito que se lê em voz alta: "18 mm nas 48 h seguintes — a
   primeira chuva 3,2 h depois". */
function posResumo(p){
  if(!p||p.erro) return (p&&p.erro)||'';
  var horas=p.horas+' h';
  if(p.chuvaMm==null) return 'sem leitura da estação nas '+horas+' seguintes';
  function n(v){ return (v==null||!isFinite(v))?null:String(Number(v).toFixed(1)).replace('.',','); }
  var parcial=!p.completa || p.coberturaPct<100;
  if(!p.choveu) return parcial?'sem chuva nas leituras disponíveis — janela de '+horas+' parcial':'não choveu nas '+horas+' seguintes';
  var s=n(p.chuvaMm)+' mm '+(parcial?'nas leituras disponíveis — janela de '+horas+' parcial':'nas '+horas+' seguintes');
  if(p.primeiraChuvaHoras!=null) s+=' — a primeira chuva '+n(p.primeiraChuvaHoras)+' h depois';
  return s;
}

/* As ressalvas não são rodapé: cada uma muda como se lê o número de cima. */
function posRessalvas(p){
  if(!p||p.erro) return [];
  var r=[];
  if(!p.completa) r.push('A janela ainda não fechou: o total acima é parcial e vai mudar.');
  if(!p.horaConhecida) r.push('A aplicação não registrou hora, então a conta é do DIA INTEIRO — '+
    'a chuva que caiu antes de pulverizar está incluída.');
  if(p.coberturaPct<100){
    if(!p.diasComLeitura) r.push('A estação não tinha leitura em nenhum dia desta janela — nada acima pôde ser calculado.');
    else r.push('Atenção: '+p.diasComLeitura+' de '+p.dias+' dias com leitura ('+p.coberturaPct+'%). '+
                'A chuva dos dias sem leitura não entra no total.');
  }
  return r;
}

function posBlocoHtml(qid, sid, ap){
  if(!ap||!ap.data) return '';
  if(typeof isQuadraLab==='function' && isQuadraLab(qid)) return '';
  var p=posDaAplicacao(ap);
  var chave=_posChave(qid,sid,ap.id), estado=_posEstado[chave];

  /* Fazenda sem estação (o caso comum no campo): o pluviômetro da sede é a
     fonte. Sem isso, "choveu 20 mm 2 h depois" ficava só no caderno. */
  var _temEst=(typeof _stationMacForQuadra==='function')&&!!_stationMacForQuadra(qid);
  var _pluvBtn='<button class="jan-btn'+(_temEst?' mini':'')+'" onclick="posManual(\''+esc(qid)+'\',\''+esc(sid)+'\',\''+esc(ap.id)+'\')">'+(p?'corrigir pluviômetro':'Anotar chuva (pluviômetro)')+'</button>';
  if(!p){
    if(estado==='buscando') return '<div class="jan-linha">Lendo a chuva depois da aplicação…</div>';
    return '<div class="jan-linha">'+
      (_temEst?('<button class="jan-btn" onclick="posBuscar(\''+esc(qid)+'\',\''+esc(sid)+'\',\''+esc(ap.id)+'\')">'+
      'Choveu depois? (48 h)</button>'):'')+_pluvBtn+
      (estado==='erro'?'<span class="jan-erro">falhou na última tentativa</span>':'')+'</div>';
  }

  var lavou=(p.chuvaMm!=null && p.choveu && p.primeiraChuvaHoras!=null && p.primeiraChuvaHoras<=6);
  var h='<div class="jan-bloco'+(lavou?' pos-lavou':'')+'"><div class="jan-t">Chuva depois desta aplicação</div>'+
        '<div class="jan-resumo">'+esc(posResumo(p))+'</div>';
  /* Chuva nas primeiras horas não é detalhe do rodapé: é a explicação mais
     provável de um resultado ruim, e quem lê o cartão precisa tropeçar nela. */
  if(lavou) h+='<div class="jan-det pos-alerta">⚠ Chuva nas primeiras horas depois da aplicação — '+
    'considere a possibilidade de lavagem ao interpretar este ensaio.</div>';
  var res=posRessalvas(p);
  if(res.length) h+='<div class="jan-cob">⚠ '+res.map(esc).join('<br>⚠ ')+'</div>';
  if(p.fonte==='pluviometro'){
    h+='<div class="jan-pe">Pluviômetro · anotado'+(p.por?(' por '+esc(p.por)):'')+' em '+esc((function(){ try{ return new Date(p.ts).toLocaleString('pt-BR'); }catch(e){ return p.iso; } })())+
       (p.obs?(' · '+esc(p.obs)):'')+_pluvBtn+'</div>';
    return h+'</div>';
  }
  h+='<div class="jan-pe">Estação · lido em '+
     esc((function(){ try{ return new Date(p.ts).toLocaleString('pt-BR'); }catch(e){ return p.iso; } })())+
     '<button class="jan-btn mini" onclick="posBuscar(\''+esc(qid)+'\',\''+esc(sid)+'\',\''+esc(ap.id)+'\',24,1)">24 h</button>'+
     '<button class="jan-btn mini" onclick="posBuscar(\''+esc(qid)+'\',\''+esc(sid)+'\',\''+esc(ap.id)+'\',48,1)">48 h</button>'+
     '<button class="jan-btn mini" onclick="posBuscar(\''+esc(qid)+'\',\''+esc(sid)+'\',\''+esc(ap.id)+'\',72,1)">72 h</button>'+
     '</div>';
  return h+'</div>';
}

/* Chuva anotada à mão (pluviômetro). Mesmo formato do que vem da estação,
   para o alerta de lavagem e o relatório lerem igual; fonte diz a origem. */
function posManual(qid, sid, apid){
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  var ap=study&&(study.aplicacoes||[]).filter(function(a){return a.id===apid;})[0];
  if(!ap) return;
  var p0=(ap.pos&&ap.pos.fonte==='pluviometro')?ap.pos:null;
  function br(v){ return v==null?'':String(v).replace('.',','); }
  _formulario({titulo:'Chuva depois da aplicação', sub:'Aplicação de '+isoToBR(ap.data)+(ap.hora?(' às '+ap.hora):'')+'. Leitura do pluviômetro.', ok:'Gravar',
    campos:[{id:'mm',rotulo:'Chuva (mm)',obrigatorio:true,valor:p0?br(p0.chuvaMm):'',placeholder:'0 se não choveu'},
            {id:'horas',rotulo:'Janela (horas depois da aplicação)',obrigatorio:true,valor:p0?p0.horas:48},
            {id:'primeira',rotulo:'Começou a chover quantas horas depois?',valor:p0?br(p0.primeiraChuvaHoras):'',placeholder:'ex.: 2,5',dica:'Até 6 h depois o app avisa possível lavagem.'},
            {id:'obs',rotulo:'Observação',valor:p0?(p0.obs||''):'',placeholder:'ex.: pancada forte, enxurrada no bloco 2'}]},
    function(v){
      var mm=_numBR(v.mm,NaN), hs=parseInt(v.horas,10), pr=(v.primeira===''?null:_numBR(v.primeira,NaN));
      if(!isFinite(mm)||mm<0||mm>500) return 'Chuva em mm, entre 0 e 500.';
      if(!(hs>=1&&hs<=240)) return 'Janela entre 1 e 240 horas.';
      if(pr!=null&&(!isFinite(pr)||pr<0||pr>hs)) return 'A primeira chuva tem de cair dentro da janela (0 a '+hs+' h).';
      if(mm>0&&pr==null) return 'Choveu: informe quantas horas depois começou.';
      var quem=(typeof _authUser!=='undefined'&&_authUser&&(_authUser.displayName||_authUser.email))||'';
      var p={data:ap.data,hora:(ap.hora||null),horas:hs,horaConhecida:!!ap.hora,completa:true,dias:null,diasComLeitura:null,coberturaPct:100,
             chuvaMm:mm,choveu:mm>0,primeiraChuvaHoras:(mm>0?pr:null),fonte:'pluviometro',manual:true,obs:v.obs||'',por:quem,
             ts:Date.now(),iso:new Date().toISOString(),app:(typeof APP_VER!=='undefined'?APP_VER:null)};
      if(ap.pos){ ap.posAnteriores=(ap.posAnteriores||[]); ap.posAnteriores.push(ap.pos); }
      ap.pos=p; ap._ts=_agoraTS();
      try{ logStudyAuditInObject(study,'chuva_pos_aplicacao','Aplicação de '+isoToBR(ap.data)+': '+posResumo(p)+' (pluviômetro)'); }catch(e){}
      try{ save(); }catch(e){}
      try{ openStudyDetail(qid,sid); }catch(e){}
    });
}
function posBuscar(qid, sid, apid, horas, forcar){
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  var ap=study&&(study.aplicacoes||[]).filter(function(a){return a.id===apid;})[0];
  if(!ap) return;
  _posEstado[_posChave(qid,sid,apid)]='buscando';
  try{ openStudyDetail(qid,sid); }catch(e){}
  consultarPos(qid, sid, ap, horas||POS_HORAS_PADRAO, !!forcar, function(r){
    if(r&&r.erro && typeof _stxToast==='function') _stxToast(r.erro);
    try{ openStudyDetail(qid,sid); }catch(e){}
  });
}

/* O banco de itens e doses, os lotes, o histórico entre ensaios, o Agrofit no cadastro
   e a migração dos produtos digitados moram em modulos/itens.js. */

/* ===================== DOIS AVALIADORES (roadmap §10) ============================
   Severidade de doença, nota de fitotoxicidade, escala de dano: são leituras humanas,
   e leitura humana varia. Dois avaliadores olhando a mesma parcela dão números
   diferentes — e a pergunta de um ensaio sob BPL não é "qual dos dois está certo", é
   "o quanto eles concordam, e o que isso faz com o resultado".

   A LEITURA É CEGA, DE VERDADE. Enquanto A avalia, os valores de B não são
   escurecidos nem escondidos por CSS: eles não são renderizados. Cegamento que se
   derrota rolando a tela ou abrindo o inspetor não é cegamento — é um enfeite que faz
   o estudo parecer mais rigoroso do que é, que é pior que não ter.

   O VALOR CONSOLIDADO É A MÉDIA DOS DOIS, e vai marcado como derivado. Ele é o que
   alimenta a estatística, o gráfico e a AACPD; as duas leituras originais ficam
   guardadas, porque é delas que sai a concordância e é a elas que se volta quando
   alguém contesta um número três anos depois. ==================================== */

var AV_AVALIADORES=['A','B'];

function avDupla(av){ return !!(av && av.duplaLeitura); }
function avAvaliadores(av){
  if(!av) return null;
  if(!av.avaliadores) av.avaliadores={};
  AV_AVALIADORES.forEach(function(k){
    if(!av.avaliadores[k]) av.avaliadores[k]={nome:'', notas:{}};
    if(!av.avaliadores[k].notas) av.avaliadores[k].notas={};
    if(!av.avaliadores[k].bruto) av.avaliadores[k].bruto={};
  });
  return av.avaliadores;
}
/* O dado BRUTO (sub-amostras, n/N, notas de escala) também é de UM avaliador.
   Antes ele era um só para os dois: B abria a grade e via as sub-amostras de A
   já preenchidas — o cegamento caía — e o que B digitava apagava o bruto de A. */
function avBrutoVisivel(av){
  if(!avDupla(av)) return (av&&av.bruto)||{};
  var q=avQuemAtivo(); if(!q) return (av&&av.bruto)||{};
  return avAvaliadores(av)[q].bruto;
}
/* Quem pega a prancheta ao REABRIR uma avaliação de leitura dupla. Sem ninguém
   escolhido a grade escrevia na visão consolidada, e o que se digitava sumia ao
   tocar em A ou B (uma leitura inteira de A perdida assim). Continua quem não
   terminou: A primeiro, depois B; com as duas completas, abre a consolidação. */
var _avQuemDe=null;
function _avQuemPadrao(study,av){
  var n=0; try{ n=_avRowsForStudy(study,false).length; }catch(e){}
  function cheio(k){ var m=avAvaliadores(av)[k].notas||{}, c=0;
    Object.keys(m).forEach(function(key){ var r=m[key]||{}; if(Object.keys(r).some(function(v){ return r[v]!=null&&String(r[v]).trim()!==''; })) c++; });
    return n>0 && c>=n; }
  if(!cheio('A')) return 'A';
  if(!cheio('B')) return 'B';
  return null;
}
/* Quem está com a prancheta agora. Vazio = visão consolidada, que só se abre depois
   de as duas leituras existirem. */
var _avQuem=null;
function avQuemAtivo(){ return _avQuem; }
function avSetQuem(k){ _avQuem=(AV_AVALIADORES.indexOf(k)>=0)?k:null; }

/* O mapa de notas que a grade deve mostrar E escrever. Com um avaliador ativo, é o
   dele e só o dele — é aqui que o cegamento acontece, na origem do dado, não na
   pintura. */
function avNotasVisiveis(av){
  if(!avDupla(av)) return (av&&av.notas)||{};
  var q=avQuemAtivo();
  if(!q) return (av&&av.notas)||{};
  return avAvaliadores(av)[q].notas;
}

/* Consolidação: média das duas leituras, parcela a parcela, variável a variável.
   Parcela que só um avaliou fica com o valor dele — descartá-la perderia dado real,
   e inventar a segunda leitura seria muito pior. O que ficou com uma leitura só vai
   contado, para o relatório poder dizer. */
function avConsolidar(av){
  if(!avDupla(av)) return null;
  var A=avAvaliadores(av).A.notas, B=avAvaliadores(av).B.notas;
  var out={}, so=0, dois=0;
  var chaves={};
  [A,B].forEach(function(m){ for(var k in m) chaves[k]=1; });
  for(var k in chaves){
    var ra=A[k]||{}, rb=B[k]||{}, vars={}, linha={};
    for(var v in ra) vars[v]=1;
    for(var v2 in rb) vars[v2]=1;
    for(var v3 in vars){
      var a=_avNum(ra[v3]), b=_avNum(rb[v3]);
      if(a!=null&&b!=null){ linha[v3]=Math.round(((a+b)/2)*1000)/1000; dois++; }
      else if(a!=null){ linha[v3]=a; so++; }
      else if(b!=null){ linha[v3]=b; so++; }
    }
    if(Object.keys(linha).length) out[k]=linha;
  }
  av.notas=out;
  av.notasOrigem={tipo:'media-dois-avaliadores', comDuas:dois, comUma:so, em:Date.now()};
  return av.notasOrigem;
}
function _avNum(v){
  if(v===''||v==null) return null;
  var n=(typeof v==='number')?v:Number(String(v).replace(',','.'));
  return isFinite(n)?n:null;
}

/* Escala da variável, do tipo que o estudo já declarou. Nota de classe é ORDINAL e
   pede kappa; severidade em % e contagem são contínuas e pedem ICC. Adivinhar isso
   pelos valores daria kappa em severidade, que não significa nada. */
function avEscalaDaVariavel(av, v){
  var t=(av&&av.tipos&&av.tipos[v])||'pct';
  return (t==='escala')?'ordinal':'continua';
}

/* A concordância de uma variável. Delegada ao motor puro; aqui só se junta o que a
   avaliação sabe. */
/* ---- Controles na tela ---- */

/* Ligar/desligar a leitura dupla. Desligar NÃO apaga o que os dois já leram: o dado
   fica guardado e volta se religar. Apagar leitura de campo por causa de um toque
   numa chave seria imperdoável. */
/* Ligar a leitura dupla ou trocar de avaliador REABRE o formulário. Sem isto a
   data, a hora e a observação que a pessoa acabou de digitar voltavam ao que
   estava gravado (a data de 13/12 voltava para 18/12, a hora sumia). */
var _AV_CAB=['vData','vMomVal','vMomUn','vHora','vTipo','vBBCH','vObs'];
function _avCabGuardar(){ var o={}; _AV_CAB.forEach(function(id){ var el=document.getElementById(id); if(el) o[id]=el.value; }); return o; }
function _avCabRestaurar(o){ if(!o) return; _AV_CAB.forEach(function(id){ var el=document.getElementById(id); if(el && o[id]!=null && el.value!==o[id]){ el.value=o[id]; try{ el.dispatchEvent(new Event('change',{bubbles:true})); }catch(e){} } }); }
/* Tira o foco do campo da grade ANTES de trocar quem lê. O campo que some da
   tela com o foco dentro dispara o blur depois, com a grade já do outro
   avaliador — e a gravação automática lia a tabela antiga e punha o valor de A
   na leitura de B ("Desfolha 13" de A aparecia na grade de B). */
function _avSoltarFoco(){ try{ var ae=document.activeElement, p=document.getElementById('eePnl'); if(ae&&p&&p.contains(ae)&&ae.blur) ae.blur(); }catch(e){} }
function avToggleDupla(){
  var av=_avEditando(); if(!av) return;
  _avSoltarFoco();
  try{ _avSyncInputs(); }catch(e){}
  av.duplaLeitura=!av.duplaLeitura;
  if(av.duplaLeitura){
    avAvaliadores(av);
    /* A primeira leitura já feita vira a de A: ela existe e é de alguém. */
    if(!Object.keys(av.avaliadores.A.notas).length && av.notas && Object.keys(av.notas).length){
      av.avaliadores.A.notas=JSON.parse(JSON.stringify(av.notas));
      if(!Object.keys(av.avaliadores.A.bruto||{}).length && av.bruto) av.avaliadores.A.bruto=JSON.parse(JSON.stringify(av.bruto));
    }
    avSetQuem('A');
  }else{
    avSetQuem(null);
  }
  try{ save(); }catch(e){}
  var _cab=_avCabGuardar();
  openStudyEditAvaliacao(av.id);
  _avCabRestaurar(_cab);
}
function avTrocarQuem(k){
  var av=_avEditando(); if(!av) return;
  _avSoltarFoco();
  /* Salva o que está na tela ANTES de trocar, senão a leitura de A se perde ao
     passar a prancheta para B. */
  try{ _avSyncInputs(); }catch(e){}
  var atual=avQuemAtivo();
  if(atual && avDupla(av)){ avAvaliadores(av)[atual].notas=JSON.parse(JSON.stringify(_avGrid.notas||{})); avAvaliadores(av)[atual].bruto=JSON.parse(JSON.stringify(_avGrid.bruto||{})); avConsolidar(av); try{ save(); }catch(e){} }
  avSetQuem(k);
  var _cab=_avCabGuardar();
  openStudyEditAvaliacao(av.id);
  _avCabRestaurar(_cab);
}
function avNomeAvaliador(k, nome){
  var av=_avEditando(); if(!av) return;
  avAvaliadores(av)[k].nome=String(nome||'').trim();
  try{ save(); }catch(e){}
}
function _avEditando(){
  var q=data[curV]||{}, st=(q.estudos||[]).filter(function(s){return s.id===curSid;})[0];
  if(!st) return null;
  return (st.avaliacoes||[]).filter(function(a){return a.id===editingAvId;})[0]||null;
}

/* O bloco na tela da avaliação. Fora da leitura dupla é uma linha só; dentro, a
   troca de prancheta e a concordância. */
function avDuplaHtml(study, av){
  if(!av) return '';
  var h='<div class="se-section-title">Leitura</div>';
  if(!avDupla(av)){
    return h+'<div class="se-field"><label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;color:var(--gp-text-2,#c8d8c8);font-size:13px">'+
      '<input type="checkbox" onchange="avToggleDupla()" style="width:auto"> Leitura dupla (dois avaliadores)</label>'+
      '<div class="e-hint">Dois avaliadores leem '+((typeof _ueNome==='function'&&_ueNome(study,curV)==='pote')?'os mesmos potes':'as mesmas '+(typeof _ueNome==='function'?_ueNome(study,curV,true):'parcelas'))+' sem ver a leitura do outro; vale a média.</div></div>';
  }
  var ad=avAvaliadores(av), q=avQuemAtivo()||'A';
  h+='<div class="se-field"><label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;color:var(--gp-text-2,#c8d8c8);font-size:13px">'+
     '<input type="checkbox" checked onchange="avToggleDupla()" style="width:auto"> Leitura dupla (dois avaliadores)</label></div>';
  h+='<div class="av-dupla">';
  AV_AVALIADORES.forEach(function(k){
    var n=Object.keys(ad[k].notas||{}).length;
    h+='<button type="button" class="av-quem'+(k===q?' on':'')+'" onclick="avTrocarQuem(\''+k+'\')">'+
       k+(ad[k].nome?(' · '+esc(ad[k].nome)):'')+'<i>'+(n?(n+' parcela'+(n===1?'':'s')):'sem leitura')+'</i></button>';
  });
  h+='</div>';
  h+='<div class="se-row">';
  AV_AVALIADORES.forEach(function(k){
    h+='<div class="se-field"><label>Nome do avaliador '+k+'</label>'+
       '<input type="text" value="'+esc(ad[k].nome||'')+'" onchange="avNomeAvaliador(\''+k+'\',this.value)" placeholder="quem leu"></div>';
  });
  h+='</div>';
  h+='<div class="e-hint">A grade abaixo é a leitura de <b>'+esc(q+(ad[q].nome?(' · '+ad[q].nome):''))+'</b>. '+
     'A leitura do outro avaliador não é carregada nesta tela — é assim que a leitura fica cega de verdade.</div>';

  /* Concordância: só quando há as duas leituras. Antes disso não há o que comparar,
     e mostrar o quadro vazio sugeriria que faltou calcular. */
  var temA=Object.keys(ad.A.notas||{}).length, temB=Object.keys(ad.B.notas||{}).length;
  if(temA && temB){
    h+='<div class="av-conc"><div class="av-conc-t">Concordância entre os avaliadores</div>';
    (av.variaveis||[]).forEach(function(v){
      var r=avConcordancia(study, av, v);
      if(!r || r.erro){ h+='<div class="av-conc-l"><b>'+esc(v)+'</b> — '+esc((r&&r.erro)||'sem cálculo')+'</div>'; return; }
      h+='<div class="av-conc-l"><b>'+esc(v)+'</b> ('+esc(r.escala)+', '+r.n+' parcela'+(r.n===1?'':'s')+')</div>';
      (r.leitura||[]).forEach(function(t){ h+='<div class="av-conc-v">'+esc(t)+'</div>'; });
      (r.avisos||[]).forEach(function(t){ h+='<div class="av-conc-a">⚠ '+esc(t)+'</div>'; });
    });
    h+='<div class="e-hint" style="margin:6px 0 0">O valor que vai para a estatística é a <b>média dos dois</b>. As duas leituras originais ficam guardadas — é delas que sai este quadro.</div>';
    h+='</div>';
  }
  return h;
}

function avConcordancia(study, av, v){
  var C=(typeof window!=='undefined')?window.ConcordanciaCore:null;
  if(!C) return {erro:'O motor de concordância não carregou. Recarregue o app.'};
  if(!avDupla(av)) return {erro:'Esta avaliação não está em leitura dupla.'};
  var ad=avAvaliadores(av);
  var linhas=(typeof _avRowsForStudy==='function')?_avRowsForStudy(study,false):[];
  var chaves=linhas.map(function(r){ return r.key; });
  function so(mapa){ var o={}; chaves.forEach(function(k){ o[k]=(mapa[k]||{})[v]; }); return o; }
  var r=C.concordancia(so(ad.A.notas), so(ad.B.notas), chaves,
                       {escala:avEscalaDaVariavel(av,v)});
  r.variavel=v;
  r.nomeA=(ad.A.nome||'Avaliador A');
  r.nomeB=(ad.B.nome||'Avaliador B');
  return r;
}

/* ===================== JANELA AMBIENTAL (roadmap §9) =============================
   O carimbo guarda o INSTANTE de cada evento: fazia 26 °C e 60% de UR quando se
   aplicou. Isso responde "em que condição foi aplicado" e não responde a outra
   pergunta, que é a que explica o resultado do ensaio:

       o que aconteceu ENTRE a aplicação e esta avaliação?

   Choveu 72 mm dois dias depois da aplicação? Passou de 31 °C na semana do
   florescimento? Ficou quinze dias sem chuva? É isso que separa "o produto não
   funcionou" de "o produto foi lavado", e nenhum instante isolado diz.

   A janela vai GRAVADA na avaliação, não recalculada a cada abertura. Duas razões:
   a leitura de uma estação pode mudar quando a Ecowitt reprocessa, e o que vale num
   registro BPL é o que foi lido quando se registrou; e a avaliação precisa poder ser
   lida offline, no campo, sem rede.

   COBERTURA VAI JUNTO, SEMPRE. Uma média de 11 dias apresentada como "os 14 dias da
   janela" é mentira — e é o tipo de mentira que passa despercebida porque o número
   parece limpo. ================================================================== */

var _janelaSeq=0, _janelaEstado={};   /* chave -> 'buscando' | 'erro' | null */

/* A aplicação que precede esta avaliação. É dela que a janela parte: o intervalo que
   interessa é o que o tratamento passou exposto, não o calendário inteiro do estudo. */
function janelaAplicacaoAnterior(study, av){
  if(!study||!av||!av.data) return null;
  var antes=(study.aplicacoes||[]).filter(function(a){ return a.data && a.data<=av.data; })
    .sort(function(a,b){ return String(a.data).localeCompare(String(b.data)); });
  return antes.length?antes[antes.length-1]:null;
}

function janelaDaAvaliacao(av){ return (av&&av.janela)||null; }
function _janelaChave(qid, sid, avid){ return qid+'|'+sid+'|'+avid; }

/* Busca e grava. Só grava se ainda não houver — uma janela regravada depois mudaria
   o registro do que foi lido no dia, que é justamente o que ele existe para guardar.
   `forcar` é para o botão de reconsultar, e aí a anterior vira histórico. */
function consultarJanela(qid, sid, av, forcar, cb){
  cb=cb||function(){};
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  if(!study||!av||!av.data){ cb(null); return; }
  if(av.janela && !forcar){ cb(av.janela); return; }

  var ap=janelaAplicacaoAnterior(study, av);
  if(!ap){ cb({erro:'Esta avaliação não tem aplicação anterior no estudo — sem ponto de partida para a janela.'}); return; }
  if(ap.data===av.data){ cb({erro:'A avaliação é do mesmo dia da aplicação: não há intervalo a resumir.'}); return; }

  var mac=(typeof _stationMacForQuadra==='function')?_stationMacForQuadra(qid):null;
  if(!mac){ cb({erro:'Esta quadra não tem estação meteorológica associada.'}); return; }

  var chave=_janelaChave(qid,sid,av.id), seq=++_janelaSeq;
  _janelaEstado[chave]='buscando';
  var url=NDVI_PROXY+'/clima/janela?mac='+encodeURIComponent(mac)+
          '&de='+encodeURIComponent(ap.data)+'&ate='+encodeURIComponent(av.data);
  proxyFetch(url).then(function(r){ return r.json(); }).then(function(d){
    if(seq!==_janelaSeq && _janelaEstado[chave]!=='buscando') return;
    if(!d || d.error){ _janelaEstado[chave]='erro'; cb({erro:(d&&d.error)||'Não foi possível montar a janela.'}); return; }
    _janelaEstado[chave]=null;
    var j={
      de:ap.data, ate:av.data, aplicacao:ap.id,
      dias:d.dias, diasComLeitura:d.dias_com_leitura, coberturaPct:d.cobertura_pct,
      diasSemLeitura:(d.dias_sem_leitura||[]),
      chuvaMm:d.chuva_mm, diasComChuva:d.dias_com_chuva,
      tempMedia:d.temp_media, tempMax:d.temp_max, tempMin:d.temp_min,
      urMedia:d.ur_media, ventoMedio:d.vento_medio, rajadaMax:d.rajada_max,
      radiacaoMedia:d.radiacao_media,
      fonte:d.fonte, mac:mac, ts:Date.now(), iso:new Date().toISOString(),
      app:(typeof APP_VER!=='undefined'?APP_VER:null)
    };
    /* Reconsultar não apaga: a leitura anterior vira histórico, como a memória de
       cálculo já faz. Uma janela refeita depois de a estação reprocessar é
       informação, não correção silenciosa. */
    if(av.janela){ av.janelasAnteriores=(av.janelasAnteriores||[]); av.janelasAnteriores.push(av.janela); }
    av.janela=j;
    av._ts=_agoraTS();
    try{ save(); }catch(e){}
    cb(j);
  }).catch(function(){
    _janelaEstado[chave]='erro';
    cb({erro:'Servidor de clima sem resposta.'});
  });
}

/* Uma linha, do jeito que se lê em voz alta: "14 dias, 72 mm, média 24,6 °C..." */
function janelaResumo(j){
  if(!j||j.erro) return (j&&j.erro)||'';
  function n(v,d){ return (v==null||!isFinite(v))?null:String(Number(v).toFixed(d==null?1:d)).replace('.',','); }
  var p=[];
  p.push(j.dias+' dia'+(j.dias===1?'':'s'));
  if(n(j.chuvaMm)!=null) p.push(n(j.chuvaMm)+' mm');
  if(n(j.tempMedia)!=null) p.push('média '+n(j.tempMedia)+' °C');
  if(n(j.tempMax)!=null) p.push('máx '+n(j.tempMax)+' °C');
  if(j.diasComChuva!=null) p.push(j.diasComChuva+' dia'+(j.diasComChuva===1?'':'s')+' com chuva');
  return p.join(' · ');
}

/* A cobertura não é rodapé: quando a estação faltou, isso muda como se lê o número
   de cima. Por isso ela sai como frase, e não como percentual solto. */
function janelaCobertura(j){
  if(!j||j.erro) return '';
  if(j.coberturaPct>=100) return '';
  if(!j.diasComLeitura) return 'A estação não tinha leitura em nenhum dia desta janela — os valores acima não puderam ser calculados.';
  return 'Atenção: '+j.diasComLeitura+' de '+j.dias+' dias com leitura ('+j.coberturaPct+'%). '+
         'Os números acima descrevem só esses dias — a chuva dos '+(j.dias-j.diasComLeitura)+
         ' dias sem leitura não entra no total.';
}


/* "Failed to fetch" é o que o navegador diz quando não há rede (ou o servidor
   não atende), em inglês e sem dizer o que fazer (uso 2, #2, #66). Traduz para
   o que a pessoa no campo precisa ouvir; outros erros passam como estão. */
function _msgRede(err, oque){
  var m=String((err&&err.message)||err||'');
  var semRede=(typeof navigator!=='undefined'&&navigator.onLine===false);
  if(semRede || /failed to fetch|networkerror|load failed|network request failed|err_internet|err_network/i.test(m))
    return (semRede?'Sem internet':'Servidor sem resposta')+(oque?(' — '+oque):'')+'. '+(semRede?'Tente de novo quando houver sinal.':'Confira a internet e tente de novo em instantes.');
  return m||'Não foi possível concluir.';
}
window._msgRede=_msgRede;

/* Fallback triplo: garante init() mesmo se img.onload nao disparar */
if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',function(){setTimeout(init,100)});
}else{
  setTimeout(init,50);
}
window.addEventListener('load',function(){setTimeout(init,100)});
setInterval(function(){try{if(editMode||drawMode)return;render();updateAgendaBadge();if(typeof updateTodayBadge==='function')updateTodayBadge();if(agO)renderAgenda();}catch(e){}},60000);

/* Legenda sempre ao alcance da leitura, inclusive na ficha e no modo guiado. */
function _avDerSuf(cfg){return cfg.tipo==='razao'||(cfg.tipo==='escala'&&cfg.escalaModo!=='nota')?'%':'';}
function _avLegendaHtml(src,v){
 var c=_avCfg(src,v);if(c.tipo!=='escala')return '';
 return '<div class="av-scale-legend"><b>'+esc(v)+' · notas '+c.escalaMin+'–'+c.escalaMax+'</b><br>'+esc(c.escalaLegenda||'Legenda não cadastrada: configure no protocolo.')+'<br>'+esc(c.escalaModo==='nota'?'Resultado em notas, sem conversão percentual.':'Resultado derivado: índice percentual de McKinney.')+'</div>';
}
/* ===== NÃO DIMINUI: a leitura abaixo da avaliação anterior ===================
   Pedido de quem usa: "dei 30% de severidade e no dia seguinte coloco 29%",
   "morreram 30 insetos hoje e amanhã coloco que tem 25". Não bloqueia: o número
   fica vermelho, a célula diz qual era a leitura anterior e a triagem lista. A
   conta é do AvaliacaoCore (queda/anterior/acumula), a mesma do dossiê.

   O valor anterior SÓ aparece quando há queda. Mostrar a leitura passada antes
   de a pessoa estimar a de hoje ancoraria a estimativa — e estimativa visual
   ancorada na anterior é justamente o que a triagem forense procura. */
function _avRefAtual(){
 var st=_avStudy();if(!st)return null;
 var av=(editingAvId==='__new__')?draftAv:(st.avaliacoes||[]).find(function(a){return a.id===editingAvId;});
 var vd=document.getElementById('vData');
 return {id:(av&&av.id)||null,data:(vd&&vd.value)||(av&&av.data)||''};
}
/* A grade aberta no formato de avaliação que o AvaliacaoCore entende. */
function _avComoAvaliacao(){
 var r=_avRefAtual()||{};
 return {id:r.id,data:r.data,variaveis:_avGrid.variaveis||[],notas:_avGrid.notas||{},varcfg:_avGrid.varcfg||{},tipos:_avGrid.tipos||{}};
}
function _avAcumula(v){
 if(typeof AvaliacaoCore==='undefined'||!AvaliacaoCore.acumula)return false;
 return AvaliacaoCore.acumula(_avStudy(),_avComoAvaliacao(),v);
}
function _avFmtNum(n){ return (Math.round(n*100)/100).toLocaleString('pt-BR'); }
/* Liga/desliga o aviso de queda da coluna. Fica gravado na avaliação, e as
   próximas herdam a escolha (AvaliacaoCore.acumula). */
function avAcumulaCol(v){
 var atual=_avAcumula(v);
 if(!_avGrid.varcfg||typeof _avGrid.varcfg!=='object')_avGrid.varcfg={};
 _avGrid.varcfg[v]=Object.assign({},_avGrid.varcfg[v]||{},{acumula:!atual});
 _avPersistNow();renderAvGrid();
 _avAviso(!atual?v+': avisa quando a leitura ficar menor que na avaliação anterior.':v+': sem aviso de queda — a variável pode diminuir.');
}
/* Pinta de vermelho cada leitura abaixo da anterior e devolve a lista, sem
   repetir a célula que aparece na tabela e na ficha. Campo simples compara o
   que está DIGITADO (aviso na hora); razão, escala e sub-amostra comparam o
   resultado já calculado (ao sair do campo; no modo automático, a cada tecla). */
function _avMarcarQuedas(){
 var w=document.getElementById('avGridWrap'),out={};
 var st=_avStudy();if(!w||!st||typeof AvaliacaoCore==='undefined'||!AvaliacaoCore.queda)return [];
 var ref=_avRefAtual(),av=_avComoAvaliacao(),porKey={};
 _avRowsForStudy(st,false).forEach(function(r){porKey[r.key]=r;});
 function calculado(t,v){ return (_avGrid.notas[t]&&_avGrid.notas[t][v]!=null)?_avGrid.notas[t][v]:''; }
 function confere(el,t,v,agora){
  var row=porKey[t],q=row?AvaliacaoCore.queda(st,ref,av,row,v,agora):null;
  el.classList.toggle('av-queda',!!q);
  if(q){ el.setAttribute('title','Menor que na avaliação de '+(isoToBR(q.data)||q.data)+' ('+_avFmtNum(q.antes)+'). Confira — o valor fica gravado.'); out[t+'|'+v]={row:row,v:v,q:q}; }
  else if(el.hasAttribute('data-queda'))el.removeAttribute('title');
  if(q)el.setAttribute('data-queda','1');else el.removeAttribute('data-queda');
  return q;
 }
 Array.prototype.forEach.call(w.querySelectorAll('.av-cell[data-t][data-v]'),function(inp){
  var t=inp.getAttribute('data-t'),v=inp.getAttribute('data-v'),b=inp.getAttribute('data-b');
  if(b==='N')return;                                   /* N é o tamanho da amostra, não leitura */
  confere(inp,t,v,b?calculado(t,v):inp.value);
 });
 Array.prototype.forEach.call(w.querySelectorAll('.av-der[data-dt][data-dv],.av-subbtn[data-dt][data-dv]'),function(el){
  confere(el,el.getAttribute('data-dt'),el.getAttribute('data-dv'),calculado(el.getAttribute('data-dt'),el.getAttribute('data-dv')));
 });
 /* a ficha da parcela: a linha embaixo dos campos */
 var fq=w.querySelector('[data-ficha-queda]');
 if(fq){
  var fk=fq.getAttribute('data-ficha-queda'),fl=Object.keys(out).filter(function(k){return out[k].row.key===fk;}).map(function(k){return out[k];});
  fq.textContent=fl.length?fl.map(function(x){return x.v+': '+_avFmtNum(x.q.agora)+' — menor que '+_avFmtNum(x.q.antes)+' em '+(isoToBR(x.q.data)||x.q.data);}).join(' · ')+'. Confira; o valor fica gravado.':'';
 }
 /* o modo automático: o campo grande e a linha que explica, embaixo dele */
 var auto=document.getElementById('avAutoInput'),msg=document.getElementById('avAutoQueda');
 if(auto){
  var a=null;try{a=_avAutoState();}catch(e){}
  var qa=a?confere(auto,a.row.key,a.v,a.campo?calculado(a.row.key,a.v):auto.value):null;
  if(msg)msg.textContent=qa?('Menor que na avaliação de '+(isoToBR(qa.data)||qa.data)+' ('+_avFmtNum(qa.antes)+' → '+_avFmtNum(qa.agora)+'). Confira a parcela; o valor fica gravado.'):'';
 }
 return Object.keys(out).map(function(k){return out[k];});
}
/* Triagem local imediata: alertas para revisão, nunca correção automática. */
function avTriagemImediata(inp){
 var box=document.getElementById('avForenseLive');if(!box)return;
 /* Sem variável na grade não há o que triar: "sem alerta" e "em dia" numa
    avaliação vazia diziam que algo tinha sido conferido. */
 var _semVar=!((_avGrid&&_avGrid.variaveis)||[]).length;
 box.style.display=_semVar?'none':'';
 if(_semVar)return;
 var alerts=[],rows=_avRowsForStudy(_avStudy(),false);
 if(inp&&inp.dataset){var v=inp.dataset.v, cfg=v?_avCfg(_avGrid,v):null,n=AvaliacaoCore.numero(inp.value);
  if(cfg&&n!==null){
   if(n<0||(cfg.tipo==='pct'&&_avTetoPct(v)&&n>100)||(cfg.tipo==='escala'&&(n<cfg.escalaMin||n>cfg.escalaMax)))alerts.push(v+': valor fora dos limites declarados; confira antes de confirmar.');
   if((cfg.tipo==='contagem'||cfg.tipo==='escala')&&n%1!==0)alerts.push(v+': confira a nota/contagem fracionada.');
  }
 }
 if(typeof _forenseAchados==='function')_forenseAchados(_avGrid).forEach(function(f){if(f.texto)alerts.push(f.texto);});
 (_avGrid.variaveis||[]).forEach(function(v){
  var xs=rows.filter(function(r){return !AvaliacaoCore.naoAplicavel(_avGrid,r,v);}).map(function(r){return {row:r,n:AvaliacaoCore.numero(_avNota(_avGrid,r,v))};}).filter(function(x){return x.n!==null;});
  if(xs.length<5)return;
  var sorted=xs.map(function(x){return x.n;}).sort(function(a,b){return a-b;}),med=sorted[Math.floor(sorted.length/2)],dev=sorted.map(function(n){return Math.abs(n-med);}).sort(function(a,b){return a-b;}),mad=dev[Math.floor(dev.length/2)];
  if(mad>0){var fora=xs.filter(function(x){return Math.abs(x.n-med)>6*mad;}).map(function(x){return (x.row.label||x.row.key)+' '+(typeof _avFmtNum==='function'?_avFmtNum(x.n):x.n);});
   /* Uma frase por variável, não uma por parcela: com a testemunha inteira fora do conjunto eram quatro frases iguais. */
   if(fora.length)alerts.push(v+': '+fora.join(', ')+(fora.length===1?' destoa':' destoam')+' do conjunto. Confira; pode ser efeito do tratamento.');}
 });
 /* As quedas vão primeiro: são o erro mais provável de digitação no campo. */
 var qs=[];try{qs=_avMarcarQuedas();}catch(e){}
 var imed=box.querySelector('[data-tri="imediata"]'),comp=box.querySelector('[data-tri="completa"]');
 if(!imed){box.innerHTML='<div class="av-tri-imed" data-tri="imediata"></div><div class="av-tri-comp" data-tri="completa"></div>';imed=box.querySelector('[data-tri="imediata"]');}
 var qh='';
 if(qs.length){
  /* Uma linha curta; a lista das parcelas só aparece se pedir (com 40 quedas virava um parágrafo vermelho). */
  var ex=qs.map(function(x){return '<li>'+esc(x.v)+' · '+esc(x.row.label||x.row.key)+': '+_avFmtNum(x.q.agora)+' ('+_avFmtNum(x.q.antes)+' em '+esc(isoToBR(x.q.data)||x.q.data)+')</li>';});
  qh='<div class="av-tri-q">Menor que na avaliação anterior ('+qs.length+') — confira as parcelas marcadas com ↗. O valor fica gravado.'+
     '<details class="av-tri-qd"'+(qs.length<=3?' open':'')+'><summary>'+(qs.length===1?'Ver a parcela':'Ver as '+qs.length+' parcelas')+'</summary><ul>'+ex.join('')+'</ul></details></div>';
 }
 imed.innerHTML=qh+esc(alerts.length?'Triagem imediata: '+alerts.join(' '):'Triagem imediata: sem alerta de dispersão.');
}

if(typeof document!=='undefined')document.addEventListener('input',function(ev){
 if(ev.target&&ev.target.closest&&ev.target.closest('#avGridWrap')&&ev.target.matches('input')){
   avTriagemImediata(ev.target);
 }
});
/* Trocar a DATA da avaliação troca qual é a "anterior": a revisão refaz. */
if(typeof document!=='undefined')['input','change'].forEach(function(tipo){
 document.addEventListener(tipo,function(ev){ if(ev.target&&ev.target.id==='vData'){ try{avTriagemImediata();}catch(e){} } });
});

/* ===== A TRIAGEM FORENSE COMPLETA, DURANTE O LANÇAMENTO ======================
   Pedido de quem usa: "o motor de triagem forense funcionar também na avaliação
   em tempo real". É o MESMO motor da página do estudo — forense.py no Pyodide, num
   worker, que não trava a tela —, uma triagem por variável com todas as avaliações
   juntas, sobre o que já está lançado. Não há conta nova aqui: a grade só pede o
   cálculo (_bioestatEnsureStudy) e mostra o que volta.

   Roda alguns segundos depois que a pessoa para de digitar. Dado novo muda a
   assinatura: o cálculo velho que esperava na fila é descartado, e o último
   resultado fica à vista, marcado, até o novo chegar — nada pisca a cada tecla.

   LEITURA DUPLA NÃO MOSTRA. A triagem lê a avaliação consolidada, e com dois
   avaliadores isso inclui a leitura do outro: "duplicata na parcela 3A" contaria
   a quem está com a prancheta algo do que o outro anotou. Ali ela aparece depois,
   na página do estudo, com as duas leituras fechadas. */
var _avFcT=null, _avFcUltimo={}, _avFcJobs={sig:null,jobs:[]};
function _avGradeAberta(){
 var ov=document.getElementById('eeOvl');
 return !!(ov&&ov.classList.contains('open')&&editingAvId&&document.getElementById('avGridWrap')&&curV&&curSid);
}
function _avDuplaAberta(){
 var st=_avStudy();if(!st)return false;
 var av=(editingAvId==='__new__')?draftAv:(st.avaliacoes||[]).find(function(a){return a.id===editingAvId;});
 return typeof avDupla==='function'&&avDupla(av);
}
function avForenseCompletaAgendar(atraso){
 clearTimeout(_avFcT);
 _avFcT=setTimeout(function(){
  if(!_avGradeAberta()||_avDuplaAberta())return;
  avForenseCompletaPintar();
 },atraso==null?3500:atraso);
}
/* Uma linha por variável desta avaliação: o veredito do motor e os achados que
   pedem conferência. Inconclusivo por falta de dado não entra na lista — aparece
   como "parcial". */
function _avFcResumo(v,j,rel){
 var ve=rel.veredito||{},flags=ve.flags||0,watches=ve.watches||0;
 var achados=(rel.achados||[]).filter(function(a){return a.severidade&&a.severidade!=='clear'&&a.severidade!=='ok'&&a.severidade!=='na';});
 var rot=flags?(flags+' '+_nP(flags,'sinal forte','sinais fortes')+''):(watches?(watches+' '+_nP(watches,'ponto','pontos')+' de atenção'):'sem anomalias');
 if(ve.cobertura_suficiente===false)rot+=' · triagem parcial (poucos dados ainda)';
 var lis=achados.slice(0,4).map(function(a){return esc(a.nome)+(a.leitura?' — '+esc(a.leitura):'');}).join('; ');
 return '<b>'+esc(v)+'</b>'+(j.datas>1?' ('+j.datas+' avaliações)':'')+': '+(flags?'<span class="av-tri-q">'+esc(rot)+'</span>':esc(rot))+(lis?' — '+lis:'');
}
function avForenseCompletaPintar(){
 var box=document.getElementById('avForenseLive');if(!box)return;
 var el=box.querySelector('[data-tri="completa"]');if(!el)return;
 if(!_avGradeAberta()){el.innerHTML='';return;}
 if(_avDuplaAberta()){el.innerHTML='<b>Triagem forense completa</b><small>Leitura dupla: ela aparece na página do estudo, depois das duas leituras. Aqui revelaria algo da leitura do outro avaliador.</small>';return;}
 var st=_avStudy();if(!st){el.innerHTML='';return;}
 var key=curV+'|'+curSid,c=_bioAutoCache[key],sig=_bioestatSignature(st),jobs=[];
 /* a lista de trabalhos só muda quando o dado muda: guardada pela assinatura
    (o modo automático repinta a cada "Salvar e próximo") */
 if(_avFcJobs.sig===key+'|'+sig)jobs=_avFcJobs.jobs;
 else{try{jobs=_bioestatJobsForense(curV,st);}catch(e){}_avFcJobs={sig:key+'|'+sig,jobs:jobs};}
 var porVar={};jobs.forEach(function(j){porVar[j.variavel]=j;});
 var aguarda=0,itens=[],pendente=false,falha=false,rodando=!!(c&&c.sig===sig&&c.status==='loading');
 /* tempo real: dado novo sem cálculo é pedido sozinho, então já é "calculando" */
 var _pedir=!!(jobs.length&&(!c||c.sig!==sig||c.status==='empty'));
 if(_pedir) rodando=true;
 (_avGrid.variaveis||[]).forEach(function(v){
  var j=porVar[v];
  if(!j){itens.push('<li><b>'+esc(v)+'</b>: começa quando houver ao menos 2 tratamentos com 2 repetições lançados.</li>');return;}
  var r=(c&&c.sig===sig&&c.results)?c.results[j.jobKey]:null,velho=false;
  if(r&&r.ok)_avFcUltimo[key+'|'+v]=r;
  if(!r){pendente=true;r=_avFcUltimo[key+'|'+v]||null;velho=!!r;}
  if(!r){if(!rodando){aguarda++;return;}itens.push('<li><b>'+esc(v)+'</b>: calculando…</li>');return;}
  if(!r.ok){falha=true;itens.push('<li><b>'+esc(v)+'</b>: não rodou — '+esc(r.erro||'motor indisponível')+'</li>');return;}
  itens.push('<li>'+_avFcResumo(v,j,r)+(velho?' <i>(antes da última nota; recalculando)</i>':'')+'</li>');
 });
 var acao='';
 var alvo=esc(JSON.stringify(curV))+','+esc(JSON.stringify(curSid));
 if(falha||(c&&c.sig===sig&&c.status==='erro')) acao='<button type="button" onclick="_bioestatRepetir('+alvo+')">Tentar novamente</button>';
 else if(_pedir) _bioTempoRealPedir(curV,curSid);
 el.innerHTML='<b>Triagem forense completa</b>'+
  /* Nada pedido ainda: uma linha ("Ainda não executada") no lugar de "aguarda solicitação" repetido por variável. */
  (itens.length?'<ul>'+itens.join('')+'</ul>':' ')+'<small data-fc-status></small>'+
  acao;
 avForenseCompletaStatus(pendente);
}
/* Só a linha de status — o motor avisa a cada poucos segundos enquanto sobe e
   calcula, e remontar a lista inteira a cada aviso seria trabalho à toa. */
function avForenseCompletaStatus(pendente){
 var box=document.getElementById('avForenseLive'),s=box&&box.querySelector('[data-fc-status]');if(!s)return;
 var key=curV+'|'+curSid,c=_bioAutoCache[key],t=null;
 try{if(c&&c.status==='loading')t=_bioestatStatusTexto(key);}catch(e){}
 s.textContent=t?(t.txt+(t.sub?' '+t.sub:'')):(c&&c.status==='loading'
  ?'Análise completa em andamento no aparelho…'
  :pendente?'Recalcula sozinha com as notas lançadas.'
  :'Triagem completa em dia. Sinal é indício para conferir, não prova de erro.');
}

var _avDetailsOpen={};
if(typeof document!=='undefined')document.addEventListener('toggle',function(ev){
 var key=ev.target&&ev.target.dataset&&ev.target.dataset.avDetails;if(key)_avDetailsOpen[key]=ev.target.open;
},true);
