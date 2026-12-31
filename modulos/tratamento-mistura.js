/* AGRACTA — MISTURA E UNIDADE DE CADA TRATAMENTO (CADASTRO DO ESTUDO)
 *
 * Tirado do app.js na versão 514, sem mudar o corpo de nenhuma função.
 * Aqui moram: o compositor de mistura do tratamento (abrir, cancelar,
 * trocar o item, cadastro rápido de item, confirmar, editar, remover e
 * escolher o lote de um componente), o catálogo de alvos, a escada de
 * doses, ligar item, dose e lote ao tratamento e a unidade por
 * tratamento (a dose reescrita com a unidade escolhida).
 * O estudo em edição (workingStudy) e os estados do compositor continuam
 * declarados no app.js.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho nem a nuvem.
 */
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
/* "1.500" numa dose em g/ha, mL/ha ou kg é mil e quinhentos, como em todo o
   resto do app (_calcNum); só em % o ponto é decimal.
   Antes o compositor gravava 1,5 e a calda saía mil vezes mais fraca. */
function _seCompNumero(raw, unidade){
  var s=String(raw==null?'':raw).trim();
  var pct=String(unidade||'').indexOf('%')>=0;
  if(!pct && /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s=s.replace(/\./g,'');
  s=s.replace(',','.');
  if(!/^\d*(?:\.\d+)?$/.test(s)) return null;
  var n=Number(s); return isFinite(n)?n:null;
}
/* O texto do tratamento ("Sankari + Silwet", "1,5 L/ha + 0,2%") em componentes,
   lido pelo mesmo motor da calculadora. A conversão antiga pegava só a primeira
   dose (o 0,2% sumia da calda) e reduzia toda unidade a "/ha" (500 mL/100 L
   virava 500 mL/ha). Aqui, ou tudo casa, ou volta {erro} com o motivo e o
   tratamento fica como está. */
function _seReceitaDoTexto(t, study){
  var BC=(typeof window!=='undefined')?window.BioCalculoCampo:null;
  var produto=String(t.produto||'').trim(), dose=String(t.dose||'').trim(), it=t.itemId?itemPorId(t.itemId):null;
  var decl=String((study&&study.doseUnidade)||'').trim();
  /* Sem dose escrita não há o que perder: a linha nasce sem valor, e o cálculo cobra. */
  if(!dose) return {comps:[{ref:t.itemId||produto, valor:null, unidade:_seCompUnidadeNormalizar(decl)||'L/ha', doItem:true}]};
  if(!BC||!BC.parseComponents) return {erro:'o motor de cálculo não carregou.'};
  if(study&&study.doseModo==='ppm') return {erro:'a dose do estudo é em ppm, e a receita usa dose por área ou % v/v.'};
  /* Produto do banco com "+" no nome é um produto só, como na calculadora. */
  var chave=(typeof _itemChave==='function')?_itemChave:function(n){ return String(n||'').trim().toLowerCase(); }, kp=chave(produto);
  var _itensPlus=(produto.indexOf('+')>=0 && typeof itensLista==='function')
    ? itensLista().filter(function(x){ return x&&x.nome&&String(x.nome).indexOf('+')>=0; })
    : [];
  var nomeDeItem=_itensPlus.some(function(x){ return chave(x.nome)===kp; });
  var itensConhecidos=_itensPlus.map(function(x){ return String(x.nome).trim(); });
  var mix=BC.parseComponents(produto,dose,decl,{umProduto:!!t.itemId||nomeDeItem,itensConhecidos:itensConhecidos}), sem=(mix.semDose||[]).length;
  if(sem) return {erro:'falta a dose de '+mix.semDose.join(', ')+'.'};
  var comps=[], i, c, u;
  for(i=0;i<mix.components.length;i++){
    c=mix.components[i]; u=_seCompUnidadeNormalizar(c.unidade);
    /* Receita de campo: concentração (mL/L, mg/L, ppm) é do laboratório. */
    if(u && typeof TRAT_COMP_UNIDADES!=='undefined' && !TRAT_COMP_UNIDADES.some(function(x){ return x[0]===u; })) u='';
    if(!u) return {erro:c.unidade?('a unidade de "'+c.texto+'" não é aceita na receita. Use L/ha, mL/ha, g/ha, kg/ha, mg/ha ou % v/v.')
                              :('a dose "'+c.texto+'" está sem unidade.')};
    if(!(c.valor>0)) return {erro:'a dose "'+c.texto+'" não é um número maior que zero.'};
    comps.push({ref:c.nome, valor:c.valor, unidade:u});
  }
  if(mix.problems.length || (nomeDeItem&&comps.length>1)) return {erro:'há mais doses do que produtos. Escreva na mesma ordem, separados por " + ".'};
  if(!produto && comps.length===1) comps[0].ref='';
  /* O item, a dose e o lote ligados ao tratamento seguem com o componente certo. */
  if(t.itemId){
    var k=(comps.length===1)?0:comps.map(function(x){ return chave(x.ref); }).indexOf(chave(it&&it.nome));
    if(k<0) return {erro:'o item do banco ligado ao tratamento não corresponde a um produto da mistura.'};
    comps[k].ref=t.itemId; comps[k].doItem=true;
  }else if(comps.length===1) comps[0].doItem=true;
  return {comps:comps};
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
  var it=ei?itemPorId(ei.value):null,
      unidade=_seCompUnidadeNormalizar(eu&&eu.value), valor=_seCompNumero(ev&&ev.value, unidade);
  if(!it){ alert('Escolha o item ou adjuvante.'); return; }
  if(!(valor>0)){ alert('Informe uma dose numérica maior que zero. Ex.: 0,1'); return; }
  if(!unidade){ alert('Escolha a unidade da dose.'); return; }

  /* A primeira vez que a receita e aberta, o produto principal que ja estava no
     tratamento vira a primeira linha (na mistura, uma linha por produto). A
     conversao so acontece ao confirmar: abrir e cancelar o compositor nao altera
     o protocolo. */
  if(!tratComponentes(t).length && (t.produto||t.dose)){
    var _rec=_seReceitaDoTexto(t,workingStudy);
    if(_rec.erro){ alert('Receita não criada: '+_rec.erro); return; }
    var _doseRef=t.doseRef, _loteRef=t.loteRef;
    _rec.comps.forEach(function(x){
      var c=tratCompAdicionar(t,x.ref,x.valor,x.unidade,null);
      if(x.doItem&&_doseRef) c.doseRef=JSON.parse(JSON.stringify(_doseRef));
      if(x.doItem&&_loteRef) c.loteRef=JSON.parse(JSON.stringify(_loteRef));
    });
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
    var n=_seCompNumero(raw, c.unidade); if(!(n>0)){ alert('A dose do componente deve ser maior que zero.'); renderStudyEditModal(); return; }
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
  var _ppm=(typeof _seCompModoPpm==='function')&&_seCompModoPpm(); if(_ppm&&!uEst) uEst='ppm';
  _formulario({titulo:'Escada de doses', sub:'Cria um tratamento por múltiplo da dose de referência, todos com o mesmo item.', ok:'Criar tratamentos',
    campos:[{id:'item', rotulo:'Item', tipo:'select', obrigatorio:true, opcoes:lista.map(function(x){ return [x.id, x.nome||x.id]; })},
            {id:'ref', rotulo:'Dose de referência (o 1×)', obrigatorio:true, placeholder:uEst?('ex.: 800 '+uEst):'ex.: 0,8 L/ha',
             dica:uEst?('Uma dose só. Sem unidade, vale a do estudo: '+uEst+'.'):(_ppm?'Uma dose só, com a unidade (ppm, mg/L…).':'Uma dose só, com a unidade (L/ha, mL/ha, g/ha, kg/ha…).')},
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
      if(!UN[u]) return 'Unidade "'+u+'" não reconhecida. Use '+(_ppm?'ppm, mg/L, g/L…':'L/ha, mL/ha, g/ha, kg/ha…');
      if(_ppm && /\/ha$/.test(u)) return 'O estudo é em concentração (ppm). Escreva a referência em ppm ou mg/L.';
      if(uEst && u!==uEst) return 'O estudo declara as doses em '+uEst+'. Escreva a referência em '+uEst+' para não misturar unidades.';
      var mult=String(v.mult).split(/[;]|,\s+/).map(function(x){ return Number(String(x).trim().replace(',','.')); }).filter(function(x){ return isFinite(x)&&x>0; });
      if(!mult.length) return 'Informe ao menos um múltiplo, ex.: 0,5; 1; 2.';
      /* "25, 50, 100" no campo de múltiplos são DOSES, não 25×: com referência
         400 saíam 10000–40000 mL/ha sem aviso. Múltiplo acima de 10× é engano. */
      var _grande=mult.filter(function(x){ return x>10; });
      if(_grande.length) return 'Múltiplo de '+String(_grande[0]).replace('.',',')+'× daria '+String(val*_grande[0]).replace('.',',')+' '+u+'. Múltiplos são vezes a referência (0,5 = metade, 2 = o dobro). Se '+v.mult+' são as doses, use a menor como referência e escreva os múltiplos (ex.: 25; 50; 100 com referência 25 → 1; 2; 4).';
      var r=tratEscadaCriar(workingStudy, v.item, val, u, mult, {comTestemunha:v.test!=='nao'});
      if(r.erro) return r.erro;
      if(typeof _stxToast==='function') _stxToast('✓ '+r.criados.length+' '+_nP(r.criados.length,'tratamento criado','tratamentos criados'));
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
