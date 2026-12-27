/* AGRACTA — COLUNAS CALCULADAS NA GRADE DE AVALIAÇÃO (5.4.5)
 *
 * A conta mora no vendor/formulas-core.js; aqui fica a tela e a ligação com a
 * grade (_avGrid, modulos/avaliacao.js).
 *
 * Uma coluna calculada é uma variável de tipo "número" com varcfg[v].formula.
 * O valor de cada parcela é calculado das outras colunas da MESMA parcela e
 * gravado em notas[parcela][v], com o carimbo de célula de sempre — por isso a
 * estatística, a prancha, a AACPD, o % de controle, a exportação e a mescla
 * entre aparelhos tratam a coluna como qualquer medida, sem saber da conta.
 *
 * Quando recalcula: no fim de _avSyncInputs, que é o caminho de toda gravação
 * da grade (autosave de cada célula e o botão Salvar). Nada é digitado na
 * coluna calculada: a célula só mostra o valor, e o motivo quando fica vazia.
 *
 * O modelo "Produtividade corrigida" monta a fórmula da umidade-alvo (13%):
 *   massa × (100 − umidade) / (100 − 13), em kg/ha, sc/ha ou t/ha.
 *
 * Script clássico, carregado antes do app.js: tudo continua global. Ao
 * carregar, só define funções; não lê o aparelho.
 */

function _avEhFormula(src,v){
  var c=src&&src.varcfg&&src.varcfg[v];
  return !!(c&&typeof c.formula==='string'&&c.formula.trim());
}
function _avFormulasDe(src){
  var out={};
  ((src&&src.variaveis)||[]).forEach(function(v){
    if(_avEhFormula(src,v)){ var c=src.varcfg[v]; out[v]={formula:c.formula, casas:(c.casas==null?2:Number(c.casas))}; }
  });
  return out;
}
var _avFormulaMotivo={};
/* Recalcula as colunas de fórmula da grade aberta. Devolve quantas células mudaram. */
function _avFormulasRecalc(){
  if(typeof FormulasCore==='undefined'||typeof _avGrid==='undefined'||!_avGrid) return 0;
  var fs=_avFormulasDe(_avGrid), nomes=Object.keys(fs);
  if(!nomes.length) return 0;
  var st=(typeof _avStudy==='function')?_avStudy():null;
  var rows=(st&&typeof _avRowsForStudy==='function')?_avRowsForStudy(st,false):[];
  if(!_avGrid.notas||typeof _avGrid.notas!=='object') _avGrid.notas={};
  var mudou=0; _avFormulaMotivo={};
  rows.forEach(function(rw){
    var res=FormulasCore.calcularParcela(fs,function(nome){ return _avNota(_avGrid,rw,nome); });
    nomes.forEach(function(v){
      if(typeof AvaliacaoCore!=='undefined'&&AvaliacaoCore.naoAplicavel&&AvaliacaoCore.naoAplicavel(_avGrid,rw,v)) return;
      var r=res[v]||{valor:'',motivo:''};
      (_avFormulaMotivo[rw.key]=_avFormulaMotivo[rw.key]||{})[v]=r.motivo;
      if(!_avGrid.notas[rw.key]) _avGrid.notas[rw.key]={};
      var antes=(_avGrid.notas[rw.key][v]==null?'':String(_avGrid.notas[rw.key][v]));
      if(antes!==r.valor){
        /* célula vazia que continua vazia não ganha carimbo novo */
        _avGrid.notas[rw.key][v]=r.valor;
        if(typeof _avTouchCell==='function') _avTouchCell(rw.key,v);
        mudou++;
      }
    });
  });
  try{ _avFormulasPintar(); }catch(e){}
  return mudou;
}
/* A célula calculada mostra o valor; vazia, diz por quê (no toque/hover). */
function _avFormulaCelHtml(rw,v){
  try{ _avFormCss(); }catch(e){}
  var val=(_avGrid.notas[rw.key]&&_avGrid.notas[rw.key][v]!=null)?String(_avGrid.notas[rw.key][v]):'';
  var mot=((_avFormulaMotivo[rw.key]||{})[v])||'';
  return '<div class="av-der av-formula'+(val===''?' vazio':'')+'" data-dt="'+esc(rw.key)+'" data-dv="'+esc(v)+'" title="'+esc(val===''?(mot?'Vazia: '+mot:'Vazia: falta lançar as colunas da fórmula'):'Calculada: '+((_avGrid.varcfg[v]||{}).formula||''))+'">'+(val===''?'—':esc(_vBR(val)))+'</div>';
}
function _avFormulasPintar(){
  var w=(typeof document!=='undefined'&&document.getElementById)?document.getElementById('avGridWrap'):null; if(!w||!w.querySelectorAll) return;
  Array.prototype.forEach.call(w.querySelectorAll('.av-formula'), function(el){
    var k=el.getAttribute('data-dt'), v=el.getAttribute('data-dv'); if(!k||!v) return;
    var val=(_avGrid.notas[k]&&_avGrid.notas[k][v]!=null)?String(_avGrid.notas[k][v]):'', mot=((_avFormulaMotivo[k]||{})[v])||'';
    el.textContent=(val===''?'—':_vBR(val));
    el.classList.toggle('vazio',val==='');
    el.title=(val===''?(mot?'Vazia: '+mot:'Vazia: falta lançar as colunas da fórmula'):'Calculada: '+((_avGrid.varcfg[v]||{}).formula||''));
  });
}
/* Renomear uma coluna troca o nome dentro das fórmulas que a usam. */
function _avFormulasRenomear(o,antigo,novo){
  if(!o||!o.varcfg||typeof FormulasCore==='undefined') return 0;
  var n=0;
  Object.keys(o.varcfg).forEach(function(v){
    var c=o.varcfg[v]; if(!c||!c.formula) return;
    var nova=FormulasCore.renomearRef(c.formula,antigo,novo);
    if(nova!==c.formula){ c.formula=nova; n++; }
  });
  return n;
}
/* Quem usa a coluna `nome` numa fórmula (para avisar antes de apagar). */
function _avFormulasQueUsam(src,nome){
  if(typeof FormulasCore==='undefined') return [];
  return ((src&&src.variaveis)||[]).filter(function(v){ return v!==nome&&_avEhFormula(src,v)&&FormulasCore.usa(src.varcfg[v].formula,nome); });
}

/* ===================== a tela: nova coluna calculada / editar ===================== */
function _avFormCss(){
  if(document.getElementById('avFormCss')) return;
  var s=document.createElement('style'); s.id='avFormCss';
  s.textContent='.avf-box{max-width:440px;max-height:92vh;overflow:auto}'+
    '.avf-abas{display:flex;gap:6px;margin:4px 0 6px}.avf-aba{flex:1;background:var(--surface-2,#0a110a);border:1px solid var(--border,#2a3a2a);color:var(--text-2,#9ab39a);border-radius:9px;padding:8px;font-weight:700;font-size:12px;cursor:pointer}'+
    '.avf-aba.on{border-color:var(--acao-bg,#3b8);color:var(--text,#eaf3ed)}'+
    '.avf-dois{display:grid;grid-template-columns:1fr 1fr;gap:8px}'+
    '.avf-expr{font-family:ui-monospace,Menlo,monospace;font-size:13px;min-height:64px;resize:vertical}'+
    '.avf-cols{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.avf-col{background:var(--surface-2,#0a110a);border:1px solid var(--border,#2a3a2a);color:var(--text-2,#9ab39a);border-radius:999px;padding:4px 9px;font-size:11px;cursor:pointer}'+
    '.avf-prev{margin-top:10px;padding:9px;border:1px solid var(--border,#2a3a2a);border-radius:9px;font-size:12px;line-height:1.45}'+
    '.avf-prev code{font-family:ui-monospace,Menlo,monospace;font-size:12px;word-break:break-word}'+
    '.avf-erro{color:var(--ag-err,#f87171);font-weight:600}'+
    '.av-formula{font-size:13px;color:var(--text,#eaf3ed);padding:6px 2px;min-width:56px;text-align:center}'+
    '.av-formula.vazio{color:#7c8a80}';
  document.head.appendChild(s);
}
var _avForm=null;
function _avGradeTravada(){
  var fs=document.getElementById('avFs'); if(fs&&fs.disabled) return 'Avaliação travada. Destrave para editar.';
  var st=(typeof _avStudy==='function')?_avStudy():null;
  if(st&&typeof estudoFinalizado==='function'&&estudoFinalizado(st)) return 'Estudo finalizado: reabra para mudar as colunas.';
  return '';
}
/* Colunas que a fórmula pode usar: as da grade, menos ela mesma. */
function _avFormColunas(excluir){
  return (_avGrid.variaveis||[]).filter(function(v){ return v!==excluir; });
}
function _avFormAreaPadrao(){
  var st=_avStudy(); if(!st) return '';
  var p=(typeof _parseParcelaDim==='function')?_parseParcelaDim((st.protocolo||{}).tamanhoParcela):null;
  return (p&&p.comprimento>0&&p.largura>0)?String(Math.round(p.comprimento*p.largura*100)/100):'';
}
function avFormulaNova(){
  var trava=_avGradeTravada(); if(trava){ _stxToast(trava); return; }
  if(typeof _avSyncInputs==='function') _avSyncInputs();
  var m0=document.getElementById('avColModal'); if(m0) m0.style.display='none';
  var cols=_avFormColunas(null);
  var massa=cols.filter(function(v){ return /peso|massa|produ[cç]|colhid|rendimento/i.test(v)&&!_avEhFormula(_avGrid,v); })[0]||'';
  var umid=cols.filter(function(v){ return /umid/i.test(v)&&!_avEhFormula(_avGrid,v); })[0]||'';
  _avForm={modo:'prod', editando:null,
    prod:{massa:massa||'__novo__', unidadeMassa:/\(kg\)/i.test(massa)?'kg':/kg\/ha/i.test(massa)?'kg/ha':'g', umidade:umid||'__novo__', umidadeFixa:'', alvo:'13', area:_avFormAreaPadrao(), saida:'kg/ha', saca:'60', nome:''},
    livre:{nome:'', formula:'', casas:'2', sentido:'maior'}};
  _avFormAbrir();
}
function avFormulaEditar(v){
  var trava=_avGradeTravada(); if(trava){ _stxToast(trava); return; }
  if(!_avEhFormula(_avGrid,v)) return;
  if(typeof _avSyncInputs==='function') _avSyncInputs();
  var c=_avGrid.varcfg[v];
  _avForm={modo:'livre', editando:v, prod:null,
    livre:{nome:v, formula:c.formula, casas:String(c.casas==null?2:c.casas), sentido:c.sentido==='maior'?'maior':'menor'}};
  _avFormAbrir();
}
function _avFormAbrir(){
  _avCss(); _avFormCss();
  var m=document.getElementById('avFormModal');
  if(!m){ m=document.createElement('div'); m.id='avFormModal'; m.className='avcol-ovl';
    m.onclick=function(e){ if(e.target===m) avFormFechar(); }; document.body.appendChild(m); }
  m.style.display='flex';
  _avFormRender();
}
function avFormFechar(){ var m=document.getElementById('avFormModal'); if(m) m.style.display='none'; _avForm=null; }
function avFormAba(modo){ _avFormLer(); if(_avForm&&!_avForm.editando){ _avForm.modo=modo; _avFormRender(); } }
function _avOpt(val,txt,sel){ return '<option value="'+esc(val)+'"'+(val===sel?' selected':'')+'>'+esc(txt)+'</option>'; }
function _avFormRender(){
  var m=document.getElementById('avFormModal'); if(!m||!_avForm) return;
  var f=_avForm, h='<div class="avcol-box avf-box"><div class="avcol-title">'+(f.editando?'Fórmula de "'+esc(f.editando)+'"':'Nova coluna calculada')+'</div>';
  if(!f.editando) h+='<div class="avf-abas"><button type="button" class="avf-aba'+(f.modo==='prod'?' on':'')+'" onclick="avFormAba(\'prod\')">Produtividade corrigida</button>'+
    '<button type="button" class="avf-aba'+(f.modo==='livre'?' on':'')+'" onclick="avFormAba(\'livre\')">Fórmula livre</button></div>';
  var cols=_avFormColunas(f.editando).filter(function(v){ return !_avEhFormula(_avGrid,v)||f.modo==='livre'; });
  if(f.modo==='prod'){
    var p=f.prod;
    h+='<label class="avcol-lab">Massa colhida (coluna)</label><select id="avfMassa" class="avcol-inp" onchange="_avFormMudou()">'+
      cols.map(function(v){ return _avOpt(v,v,p.massa); }).join('')+_avOpt('__novo__','Criar a coluna "Peso da parcela (g)"',p.massa)+'</select>'+
      '<div class="avf-dois"><div><label class="avcol-lab">Unidade da massa</label><select id="avfUn" class="avcol-inp" onchange="_avFormMudou()">'+
        _avOpt('g','g por parcela',p.unidadeMassa)+_avOpt('kg','kg por parcela',p.unidadeMassa)+_avOpt('kg/ha','kg/ha (já por hectare)',p.unidadeMassa)+'</select></div>'+
      '<div><label class="avcol-lab">Umidade-alvo (%)</label><input id="avfAlvo" class="avcol-inp" inputmode="decimal" value="'+esc(p.alvo)+'" oninput="_avFormMudou()"></div></div>'+
      '<label class="avcol-lab">Umidade dos grãos na colheita</label><select id="avfUmid" class="avcol-inp" onchange="_avFormMudou()">'+
        cols.map(function(v){ return _avOpt(v,v,p.umidade); }).join('')+_avOpt('__novo__','Criar a coluna "Umidade dos grãos (%)"',p.umidade)+_avOpt('__fixa__','Uma umidade só para todas as parcelas',p.umidade)+'</select>'+
      (p.umidade==='__fixa__'?'<label class="avcol-lab">Umidade única (%)</label><input id="avfUmidFixa" class="avcol-inp" inputmode="decimal" value="'+esc(p.umidadeFixa)+'" oninput="_avFormMudou()">':'')+
      '<div class="avf-dois">'+
        (p.unidadeMassa!=='kg/ha'?'<div><label class="avcol-lab">Área colhida (m²)</label><input id="avfArea" class="avcol-inp" inputmode="decimal" value="'+esc(p.area)+'" oninput="_avFormMudou()"></div>':'<div></div>')+
        '<div><label class="avcol-lab">Resultado em</label><select id="avfSaida" class="avcol-inp" onchange="_avFormMudou()">'+_avOpt('kg/ha','kg/ha',p.saida)+_avOpt('sc/ha','sacas/ha',p.saida)+_avOpt('t/ha','t/ha',p.saida)+'</select></div></div>'+
      (p.saida==='sc/ha'?'<label class="avcol-lab">Peso da saca (kg)</label><input id="avfSaca" class="avcol-inp" inputmode="decimal" value="'+esc(p.saca)+'" oninput="_avFormMudou()">':'')+
      (p.unidadeMassa!=='kg/ha'?'<div class="avcol-note">A área é a <b>colhida</b>, normalmente a área útil sem as bordaduras. O app sugere o tamanho da parcela do protocolo; confira.</div>':'')+
      '<label class="avcol-lab">Nome da coluna</label><input id="avfNome" class="avcol-inp" value="'+esc(p.nome)+'" placeholder="'+esc(_avFormProdMontar().nome||'Produtividade corrigida (kg/ha)')+'" oninput="_avFormMudou()">';
  } else {
    var l=f.livre;
    if(!f.editando) h+='<label class="avcol-lab">Nome da coluna</label><input id="avfNome" class="avcol-inp" value="'+esc(l.nome)+'" placeholder="ex.: Grãos por vagem" oninput="_avFormMudou()">';
    h+='<label class="avcol-lab">Fórmula</label><textarea id="avfExpr" class="avcol-inp avf-expr" oninput="_avFormMudou()" placeholder="ex.: [Peso de grãos (g)] / [Nº de vagens]">'+esc(l.formula)+'</textarea>'+
      '<div class="avf-cols">'+cols.map(function(v){ return '<button type="button" class="avf-col" onclick="avFormInserir(this)" data-col="'+esc(v)+'">['+esc(v)+']</button>'; }).join('')+'</div>'+
      '<div class="avcol-note">Coluna entre colchetes. Contas: + − * / ^ e parênteses. Funções, com ponto e vírgula entre os valores: min, max, media, soma, raiz, abs, ln, log, exp, arred(x; casas) e umid(massa; umidade; alvo). A vírgula é a casa decimal.</div>'+
      '<div class="avf-dois"><div><label class="avcol-lab">Casas decimais</label><input id="avfCasas" class="avcol-inp" inputmode="numeric" value="'+esc(l.casas)+'" oninput="_avFormMudou()"></div>'+
      '<div><label class="avcol-lab">Melhor resultado</label><select id="avfSentido" class="avcol-inp" onchange="_avFormMudou()">'+_avOpt('maior','o MAIOR valor',l.sentido)+_avOpt('menor','o MENOR valor',l.sentido)+'</select></div></div>';
  }
  h+='<div class="avf-prev" id="avfPrev"></div>'+
    '<div class="avcol-btns"><button type="button" class="avcol-ok" onclick="avFormConfirmar()">'+(f.editando?'Salvar fórmula':'Adicionar coluna')+'</button>'+
    '<button type="button" class="avcol-cancel" onclick="avFormFechar()">Cancelar</button></div></div>';
  m.innerHTML=h;
  _avFormPrevia();
}
function _avFormVal(id){ var e=document.getElementById(id); return e?String(e.value==null?'':e.value):null; }
function _avFormLer(){
  var f=_avForm; if(!f) return;
  if(f.modo==='prod'){
    var p=f.prod, x;
    if((x=_avFormVal('avfMassa'))!=null) p.massa=x;
    if((x=_avFormVal('avfUn'))!=null) p.unidadeMassa=x;
    if((x=_avFormVal('avfAlvo'))!=null) p.alvo=x;
    if((x=_avFormVal('avfUmid'))!=null) p.umidade=x;
    if((x=_avFormVal('avfUmidFixa'))!=null) p.umidadeFixa=x;
    if((x=_avFormVal('avfArea'))!=null) p.area=x;
    if((x=_avFormVal('avfSaida'))!=null) p.saida=x;
    if((x=_avFormVal('avfSaca'))!=null) p.saca=x;
    if((x=_avFormVal('avfNome'))!=null) p.nome=x;
    if(p.massa==='__novo__') p.unidadeMassa='g'; /* a coluna criada é em gramas */
  } else {
    var l=f.livre, y;
    if((y=_avFormVal('avfNome'))!=null) l.nome=y;
    if((y=_avFormVal('avfExpr'))!=null) l.formula=y;
    if((y=_avFormVal('avfCasas'))!=null) l.casas=y;
    if((y=_avFormVal('avfSentido'))!=null) l.sentido=y;
  }
}
/* Os campos que aparecem e somem (área, saca, umidade única) pedem redesenho;
   o resto só atualiza a prévia, sem tirar o foco de quem digita. */
function _avFormMudou(){
  if(!_avForm) return;
  var antes=_avForm.prod?[_avForm.prod.massa,_avForm.prod.unidadeMassa,_avForm.prod.saida,_avForm.prod.umidade].join('|'):'';
  _avFormLer();
  var depois=_avForm.prod?[_avForm.prod.massa,_avForm.prod.unidadeMassa,_avForm.prod.saida,_avForm.prod.umidade].join('|'):'';
  if(antes!==depois) _avFormRender(); else _avFormPrevia();
}
function avFormInserir(btn){
  var t=document.getElementById('avfExpr'); if(!t) return;
  var ins='['+btn.getAttribute('data-col')+']', i=(t.selectionStart==null?t.value.length:t.selectionStart), j=(t.selectionEnd==null?i:t.selectionEnd);
  t.value=t.value.slice(0,i)+ins+t.value.slice(j);
  try{ t.focus(); t.selectionStart=t.selectionEnd=i+ins.length; }catch(e){}
  _avFormMudou();
}
var _AVF_MASSA_NOVA='Peso da parcela (g)', _AVF_UMID_NOVA='Umidade dos grãos (%)';
function _avFormProdMontar(){
  var p=_avForm.prod;
  var massa=(p.massa==='__novo__')?_AVF_MASSA_NOVA:p.massa;
  var o={massa:massa, unidadeMassa:p.massa==='__novo__'?'g':p.unidadeMassa, alvo:p.alvo, area:p.area, saida:p.saida, saca:p.saca};
  if(p.umidade==='__fixa__') o.umidadeFixa=p.umidadeFixa; else o.umidadeColuna=(p.umidade==='__novo__')?_AVF_UMID_NOVA:p.umidade;
  var r=FormulasCore.produtividade(o);
  if(r.ok&&String(p.nome||'').trim()) r.nome=String(p.nome).trim();
  return r;
}
/* O que vai ser gravado: {nome, formula, casas, sentido, descricao, criar:[colunas]} ou {erro}. */
function _avFormMontar(){
  var f=_avForm;
  if(typeof FormulasCore==='undefined') return {erro:'O motor de fórmulas não carregou. Atualize o app.'};
  var out, criar=[];
  if(f.modo==='prod'){
    var r=_avFormProdMontar(); if(!r.ok) return {erro:r.erro};
    out={nome:r.nome, formula:r.formula, casas:r.casas, sentido:'maior', descricao:r.descricao};
    if(f.prod.massa==='__novo__') criar.push({nome:_AVF_MASSA_NOVA, tipo:'numero', sentido:'maior'});
    if(f.prod.umidade==='__novo__') criar.push({nome:_AVF_UMID_NOVA, tipo:'pct'});
  } else {
    var l=f.livre, nome=String(f.editando||l.nome||'').trim();
    if(!nome) return {erro:'Dê um nome à coluna.'};
    var c=parseInt(l.casas,10); if(!(c>=0&&c<=6)) return {erro:'Casas decimais: de 0 a 6.'};
    out={nome:nome, formula:String(l.formula||'').trim(), casas:c, sentido:l.sentido==='menor'?'menor':'maior', descricao:''};
  }
  out.criar=criar;
  if(!f.editando && (_avGrid.variaveis||[]).indexOf(out.nome)>=0) return {erro:'Já existe a coluna "'+out.nome+'". Escolha outro nome.'};
  if(/[\[\]]/.test(out.nome)) return {erro:'O nome da coluna não pode ter colchetes.'};
  var a=FormulasCore.analisar(out.formula); if(!a.ok) return {erro:a.erro};
  if(a.refs.indexOf(out.nome)>=0) return {erro:'A fórmula não pode usar a própria coluna.'};
  var existem=(_avGrid.variaveis||[]).concat(criar.map(function(x){ return x.nome; }));
  var faltam=a.refs.filter(function(r){ return existem.indexOf(r)<0; });
  if(faltam.length) return {erro:'Não há coluna '+faltam.map(function(x){ return '"'+x+'"'; }).join(', ')+' nesta avaliação. Confira o nome, letra por letra.'};
  var defs={}; Object.keys(_avFormulasDe(_avGrid)).forEach(function(v){ defs[v]=_avGrid.varcfg[v].formula; }); defs[out.nome]=out.formula;
  var ord=FormulasCore.ordem(defs); if(ord.ciclo&&ord.ciclo.indexOf(out.nome)>=0) return {erro:ord.erros[out.nome]};
  return out;
}
function _avFormPrevia(){
  var el=document.getElementById('avfPrev'); if(!el) return;
  var r=_avFormMontar();
  if(r.erro){ el.innerHTML='<span class="avf-erro">'+esc(r.erro)+'</span>'; return; }
  /* exemplo com a primeira parcela que já tem o que a conta pede */
  var st=_avStudy(), rows=st?_avRowsForStudy(st,false):[], ex='';
  var fs=_avFormulasDe(_avGrid); fs[r.nome]={formula:r.formula, casas:r.casas};
  for(var i=0;i<rows.length&&!ex;i++){
    var rw=rows[i], res=FormulasCore.calcularParcela(fs,function(n){ return _avNota(_avGrid,rw,n); })[r.nome];
    if(res&&res.valor!=='') ex='Parcela '+esc(rw.nome||rw.label||rw.key)+': <b>'+esc(_vBR(res.valor))+'</b>';
  }
  el.innerHTML='<div><b>'+esc(r.nome)+'</b> = <code>'+esc(r.formula)+'</code></div>'+
    (r.descricao?'<div class="avcol-note" style="margin-top:4px">'+esc(r.descricao)+'</div>':'')+
    (r.criar.length?'<div class="avcol-note">Entram também as colunas '+r.criar.map(function(c){ return '<b>'+esc(c.nome)+'</b>'; }).join(' e ')+', para lançar.</div>':'')+
    '<div class="avcol-note">'+(ex||'O valor aparece em cada parcela quando as colunas da fórmula estiverem lançadas.')+'</div>';
}
function avFormConfirmar(){
  if(!_avForm) return;
  var trava=_avGradeTravada(); if(trava){ _stxToast(trava); return; }
  _avFormLer();
  var r=_avFormMontar();
  if(r.erro){ _avFormPrevia(); return; }
  var st=_avStudy(), ts=_agoraTS(st&&st._ts), editando=_avForm.editando;
  if(!_avGrid.varcfg) _avGrid.varcfg={};
  if(!_avGrid.tipos) _avGrid.tipos={};
  r.criar.forEach(function(c){
    if(_avGrid.variaveis.indexOf(c.nome)>=0) return;
    _avGrid.variaveis.push(c.nome);
    (_avGrid._varsAdd=_avGrid._varsAdd||{})[c.nome]=ts;
    _avGrid.tipos[c.nome]=c.tipo;
    _avGrid.varcfg[c.nome]=c.sentido==='maior'?{sentido:'maior'}:{};
  });
  var antiga=editando?_avGrid.varcfg[editando].formula:null;
  if(editando){
    if(antiga===r.formula && String(_avGrid.varcfg[editando].casas)===String(r.casas) && (_avGrid.varcfg[editando].sentido==='maior'?'maior':'menor')===r.sentido){ avFormFechar(); return; }
    if(!confirm('Trocar a fórmula de "'+editando+'"?\n\nOs valores desta avaliação são recalculados. A troca fica na trilha do estudo.')) return;
    var c0=_avGrid.varcfg[editando];
    c0.formula=r.formula; c0.casas=r.casas;
    if(r.sentido==='maior') c0.sentido='maior'; else delete c0.sentido;
  } else {
    _avGrid.variaveis.push(r.nome);
    (_avGrid._varsAdd=_avGrid._varsAdd||{})[r.nome]=ts;
    _avGrid.tipos[r.nome]='numero';
    var cfg={formula:r.formula, casas:r.casas};
    if(r.sentido==='maior') cfg.sentido='maior';
    if(r.descricao) cfg.descricao=r.descricao;
    _avGrid.varcfg[r.nome]=cfg;
  }
  if(st){
    try{
      if(editando) logStudyAuditInObject(st,'Fórmula de variável','"'+editando+'": '+antiga+' -> '+r.formula+' (avaliação aberta; valores recalculados)');
      else logStudyAuditInObject(st,'Coluna calculada','"'+r.nome+'" = '+r.formula+(r.descricao?' — '+r.descricao:''));
    }catch(e){}
    st._ts=ts;
  }
  var nome=editando||r.nome;
  avFormFechar();
  _avFormulasRecalc();
  try{ _avPersistNow(); }catch(e){}
  renderAvGrid();
  /* outras avaliações do estudo com a mesma coluna ficam com a fórmula delas */
  var outras=((st&&st.avaliacoes)||[]).filter(function(a){ return a&&a.id!==editingAvId&&_avEhFormula(a,nome)&&a.varcfg[nome].formula!==r.formula; }).length;
  _stxToast(editando?('Fórmula de "'+nome+'" trocada'+(outras?'. '+outras+(outras>1?' outras avaliações continuam':' outra avaliação continua')+' com a anterior.':'.')):('Coluna calculada "'+nome+'" adicionada.'));
}
