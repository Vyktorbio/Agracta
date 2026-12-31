/* AGRACTA — CADASTRO DO ESTUDO: ESTADO, ASSISTENTE E CAPACIDADE DO FRASCO
 *
 * Tirado do app.js na versão 522, sem mudar o corpo de nenhuma função.
 * Aqui moram: o estudo em edição (workingStudy) e os estados do compositor
 * de mistura, as unidades que a calculadora de campo sabe executar por
 * componente, as quatro etapas do assistente (Protocolo, Execução,
 * Delineamento, Programação) com navegação, ações e resumo, o nome da
 * unidade experimental, abrir um estudo para editar ou um estudo novo,
 * trocar horas e dias, e a capacidade do frasco (ler o que foi escrito,
 * limite por método, unidade inicial e a dica do que foi entendido).
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ============ EDIT MODAL PRINCIPAL DO ESTUDO ============ */
var workingStudy=null;
/* O estudo como estava quando o cadastro abriu (_seJuntarColega, cadastro-salvar.js). */
var _seBase=null;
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
/* Laboratório em concentração: a receita é em ppm, mg/L… A lista só tinha as
   de campo, e a escada em ppm aparecia com "L/ha" escolhido (papel 6, F1). */
var TRAT_COMP_UNIDADES_CONC=[
  ['ppm','ppm'], ['mg/L','mg/L'], ['g/L','g/L'], ['mL/L','mL/L'], ['% m/v','% m/v'], ['% v/v','% v/v']
];
function _seCompModoPpm(){
  try{ var el=document.getElementById('seDoseModo'); if(el&&el.value) return el.value==='ppm'; }catch(e){}
  return !!(workingStudy&&workingStudy.doseModo==='ppm');
}
function _seCompUnidadeNormalizar(u){
  var s=String(u||'').trim();
  if(s==='%' || /^%\s*v\s*\/\s*v$/i.test(s)) return '% v/v';
  var achou=TRAT_COMP_UNIDADES.concat(typeof TRAT_COMP_UNIDADES_CONC!=='undefined'?TRAT_COMP_UNIDADES_CONC:[]).filter(function(x){return x[0].toLowerCase()===s.toLowerCase();})[0];
  return achou?achou[0]:'';
}
function _seCompUnidadeOptions(atual){
  var lista=(typeof _seCompModoPpm==='function'&&_seCompModoPpm()&&typeof TRAT_COMP_UNIDADES_CONC!=='undefined')?TRAT_COMP_UNIDADES_CONC:TRAT_COMP_UNIDADES;
  var sel=_seCompUnidadeNormalizar(atual)||lista[0][0];
  /* A unidade gravada fica na lista: nunca troca calada por outra. */
  if(!lista.some(function(x){ return x[0]===sel; })) lista=lista.concat([[sel,sel]]);
  return lista.map(function(x){
    return '<option value="'+x[0]+'"'+(x[0]===sel?' selected':'')+'>'+x[1]+'</option>';
  }).join('');
}
function _seCompUnidadePadrao(itemId){
  var it=(typeof itemPorId==='function')?itemPorId(itemId):null;
  if(typeof _seCompModoPpm==='function'&&_seCompModoPpm()) return 'ppm';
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
/* Até onde já se chegou: voltar à etapa 1 não tranca as já vistas. Estudo que já
   existe tem as quatro abertas e pode ser salvo de qualquer uma. */
var studyEditMax=1;
function _seExiste(){ return !!(typeof _seBase!=='undefined'&&_seBase); }
var STUDY_EDIT_STEPS=['Protocolo','Execução','Delineamento','Programação'];

function _seWizardNav(){
  studyEditMax=_seExiste()?STUDY_EDIT_STEPS.length:Math.max(studyEditStep,studyEditMax);
  var h='<nav class="se-wizard" aria-label="Etapas do cadastro do estudo">';
  STUDY_EDIT_STEPS.forEach(function(label,i){
    var n=i+1, cls=n===studyEditStep?' active':(n<studyEditStep?' done':'');
    h+='<button type="button" class="se-wizard-step'+cls+'" onclick="_seStudyGo('+n+')"'+(n>studyEditMax?' disabled':'')+' title="'+n+'. '+label+'" aria-label="Etapa '+n+': '+label+'"><span>'+n+'</span><b>'+label+'</b></button>';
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
  h+='<button type="button" class="btn-cancel" onclick="'+(first?'seFecharPerguntando()':'_seStudyGo('+(studyEditStep-1)+')')+'">'+(first?'Cancelar':'Voltar')+'</button>';
  h+='<span class="se-wizard-position">Etapa '+studyEditStep+' de '+STUDY_EDIT_STEPS.length+'</span>';
  if(!last&&_seExiste()) h+='<button type="button" class="btn-cancel" onclick="saveStudyV2()">Salvar</button>';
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
/* O número digitado aparece no resumo na hora, sem trocar de etapa. */
function _seResumoVivo(){
  var e=document.getElementById('seAvalNum'), r=document.querySelector('.se-wizard-summary');
  if(!e||!r||!workingStudy) return;
  workingStudy.avalNum=Math.max(0,parseInt(e.value,10)||0);
  r.outerHTML=_seWizardSummary(workingStudy);
}
function _seWizardSummary(s){
  var lidas=_seExiste()?0:(s.avaliacoes||[]).filter(function(a){ return a&&Object.keys(a.notas||{}).length; }).length;
  var n=(s.tratamentos||[]).length, reps=s.numRepeticoes||0, av=s.avalNum||0;
  var parcelas=(s.desenho==='faixas')?n*Math.max(1,reps):n*Math.max(1,reps);
  return '<div class="se-wizard-summary"><b>Resumo do estudo</b><span>'+esc(s.codigo||'Sem código')+' · '+n+' tratamento'+(n===1?'':'s')+' · '+reps+' repetiç'+(reps===1?'ão':'ões')+' · '+parcelas+' '+_ueNome(s,curV,parcelas!==1)+(av?' · '+av+' '+(av===1?'avaliação':'avaliações')+(lidas?' a programar':''):'')+(lidas?' · '+lidas+' com notas da planilha':'')+'</span></div>';
}

function openStudyEditV2(qid,sid){
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  curV=qid;curSid=sid;
  _seCompNovoIdx=null; _seCompItemNovoIdx=null;
  var q=data[qid];
  var existing=(q.estudos||[]).find(function(s){return s.id===sid});
  if(existing){
    var _cru=JSON.stringify(existing);
    workingStudy=JSON.parse(JSON.stringify(normalizeStudy(existing)));
    _seBase={id:sid,cru:_cru,cru2:JSON.stringify(existing),s:JSON.parse(JSON.stringify(workingStudy))};
  }else{
    _seBase=null;
    workingStudy=newStudy();
    var _qNew=data[qid]||{};
    workingStudy.cultura=_qNew.cultura||'';
    workingStudy.variedade=_qNew.cultivar||'';
    workingStudy.plantio=_qNew.plantio||'';
    curSid=workingStudy.id;
  }
  studyEditStep=1;studyEditMax=1;
  renderStudyEditModal();
  document.getElementById("seOvl").classList.add("open");
  window._seRetratoAberto=_seRetrato();
}

/* O × do cadastro jogava fora o que foi digitado sem perguntar (testadores
   26/12, A1). Pergunta, como o voltar, só se algo mudou desde a abertura. */
function _seRetrato(){ try{ if(typeof _seSyncTudo==='function') _seSyncTudo(); }catch(e){} try{ return JSON.stringify(workingStudy); }catch(e){ return null; } }
function seFecharPerguntando(){
  if(workingStudy && window._seRetratoAberto!=null && _seRetrato()!==window._seRetratoAberto &&
     !confirm('Sair da edição do estudo? O que não foi salvo se perde.')) return false;
  window._seRetratoAberto=null; closeStudyEditV2(); return true;
}
function openNewStudy(qid){
  curV=qid;
  _seCompNovoIdx=null; _seCompItemNovoIdx=null;
  _seBase=null;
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
  studyEditStep=1;studyEditMax=1;
  renderStudyEditModal();
  document.getElementById("seOvl").classList.add("open");
  window._seRetratoAberto=_seRetrato();
}

/* O protocolo inteligente (planilha ou texto colado do Excel/Sheets virando estudo
   do Agracta: datas, variáveis, clima, mescla com o que já existe) mora em
   modulos/protocolo-importar.js. */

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
  if(typeof txt==='number'){
    if(!(txt>0)||!isFinite(txt)) return 0;
    return unidade==='mL'?txt/1000:txt;
  }
  var s=String(txt==null?'':txt).trim();
  if(!s) return 0;
  var raw=s.replace(/[^\d.,-]/g,'');
  if(/^[+-]?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(raw)) raw=raw.replace(/\./g,'');
  else if(/^[+-]?[1-9]\d{0,2}(?:,\d{3})+\.\d+$/.test(raw)) raw=raw.replace(/,/g,'');
  var n=_numBR(raw,0);
  if(!(n>0)) return 0;
  var u=s.toLowerCase().replace(/\s+/g,'');
  if(/(?:ml|mililitros?)$/.test(u)) return n/1000;
  if(/(?:litros?|\dl)$/.test(u)) return n;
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
