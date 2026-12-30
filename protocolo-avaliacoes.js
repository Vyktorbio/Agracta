/* Editor do protocolo: preparação integral antes de qualquer mutação. */
(function(w){
'use strict';
var ctx=null,copy=function(x){return JSON.parse(JSON.stringify(x));};
var papeis={experimental:'Tratamento experimental',sem_intervencao:'Testemunha (controle negativo)',sem_alvo:'Testemunha não infestada (sem alvo)',positivo:'Padrão (controle positivo)'};
function option(value,label,current){return '<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>';}
function campo(label,html){return '<label class="pa-campo">'+label+html+'</label>';}
function input(k,v,type){return '<input data-pa="'+k+'" type="'+(type||'text')+'" value="'+esc(v==null?'':String(v))+'">';}
function estudo(){return data[ctx.qid].estudos.find(function(s){return s.id===ctx.sid;});}
/* Datas na tela em dd/mm/aaaa; guardadas em ISO. A tela pedia AAAA-MM-DD e a
   revisão listava "2026-12-09, 2026-12-16…" (uso 2, #24). */
function br(d){d=String(d||'');return /^\d{4}-\d{2}-\d{2}/.test(d)?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):d;}
function iso(t){t=String(t||'').trim();var m=t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);if(m)return m[3]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[1]).slice(-2);return t;}
function normVar(n){var s=String(n==null?'':n).trim();return (s.normalize?s.normalize('NFD').replace(/[\u0300-\u036f]/g,''):s).toLowerCase().replace(/\s+/g,' ');}
/* Tipo pelo nome: "(%)" começava como "número" e a pessoa precisava lembrar de trocar. */
function tipoPeloNome(n){n=String(n||'');
 if(/n\s*\/\s*N|mortos\s*\/|raz[aã]o/i.test(n))return 'razao';
 if(/%|porcent/i.test(n))return 'pct';
 /* "Nº", "N°", "No." e "N." são número de; "Nota de fitotoxicidade" não
    (o "o" comum casava; testes do agente 26/12, item 29). */
 if(/^n[º°]|^no?\.\s?|\bn[º°]\s|contagem|n[uú]mero de/i.test(n))return 'contagem';
 if(/\bnota\b|escala/i.test(n))return 'escala';
 return 'numero';}
/* Escala diagramática da variável: as figuras aparecem na grade e na ficha da
   parcela (modulos/escala-diagramatica.js). Não muda leitura nenhuma. */
function diagCampos(c){
 var ED=w.EscalaDiagramatica;if(!ED)return '';
 var d=c.diagramatica||null;if(typeof d==='string')d={id:d};d=d||{};
 var ops=option('','Nenhuma',d.id||'')+Object.keys(ED.ESCALAS).map(function(k){var e=ED.ESCALAS[k];return option(k,e.nome+' — '+e.curto,d.id||'');}).join('')+option('personalizada','Escala própria (níveis abaixo)',d.id||'');
 var h='<details'+(d.id?' open':'')+'><summary>Escala diagramática (figuras na hora da nota)</summary>';
 h+=campo('Escala','<select data-pa="diagId">'+ops+'</select>');
 h+=campo('Escala própria: níveis em % (separados por ponto e vírgula)',input('diagNiveis',(d.id==='personalizada'?(d.niveis||[]).map(function(n){return String(n).replace('.',',');}).join('; '):'')));
 h+=campo('Escala própria: desenho','<select data-pa="diagEstilo">'+Object.keys(ED.ESTILOS).map(function(k){return option(k,ED.ESTILOS[k],d.estilo||'pontos');}).join('')+'</select>');
 h+=campo('Escala própria: referência (autor, ano, revista)',input('diagRef',d.id==='personalizada'?(d.ref||''):''));
 return h+'</details>';
}
function diagLer(el,r){
 var ED=w.EscalaDiagramatica,sel=el.querySelector('[data-pa="diagId"]');if(!ED||!sel)return;
 var id=sel.value,g=function(k){var x=el.querySelector('[data-pa="'+k+'"]');return x?x.value:'';};
 delete r._diagInvalida;
 if(!id){delete r.cfg.diagramatica;return;}
 if(id!=='personalizada'){r.cfg.diagramatica={id:id};return;}
 var nv=ED.niveisLimpos(g('diagNiveis'));
 if(nv.length<2){r._diagInvalida=true;delete r.cfg.diagramatica;return;}
 r.cfg.diagramatica={id:'personalizada',niveis:nv,estilo:g('diagEstilo')||'pontos',ref:g('diagRef').trim()};
}
/* Estudo de Eficácia com testemunha: variável nova nasce com % de controle
   (Abbott) contra a testemunha. Escala em notas e medida não (escolha do
   Victor, 27/12). */
function _paCfgNova(s,tipo){
  var t=(typeof studyTestemunha==='function'&&s)?studyTestemunha(s):'';
  if(s && String(s.tipoEstudo||'')==='Eficácia' && t && tipo!=='escala' && tipo!=='numero') return {calculoControle:'auto',referencia:t,escalaModo:'nota'};
  return {calculoControle:'nenhum',escalaModo:'nota'};
}
w._paCfgNova=_paCfgNova;
w.openProtocoloAvaliacoes=function(qid,sid){
 var s=(data[qid].estudos||[]).find(function(s){return s.id===sid;});if(!s||estudoFinalizado(s))return;
 var p=copy(s.avaliacaoProtocolo||{variaveis:[]}),seen={};p.variaveis.forEach(function(r){seen[r.nome]=true;});
 if(!s.avaliacaoProtocolo)(s.avaliacoes||[]).forEach(function(a){(a.variaveis||[]).forEach(function(v){if(seen[v])return;seen[v]=true;
  /* variável que já existe abre com o cálculo que ela já tinha: sem calculoControle
     gravado, a tela calculava o % de controle — abrir em 'nenhum' fazia o simples
     salvar do protocolo apagar o % das avaliações seguintes. Escala em notas não tem. */
  var _vc=(a.varcfg||{})[v]||{},_tp=(a.tipos||{})[v]||'pct',_calc=(_tp==='escala'&&_vc.escalaModo==='nota')?'nenhum':'auto';
  var _cfg=Object.assign({calculoControle:_calc,referencia:studyTestemunha(s)},copy(_vc));
  /* Escala sem limites gravados usa a faixa escrita no nome ("Mancha (0–9)"),
     como a grade; o editor abria em 0–4 e o salvar travava todas em 0–4. */
  var _dn=(_tp==='escala'&&typeof w._avEscalaDoNome==='function')?w._avEscalaDoNome(v):null;
  if(_dn){ if(_cfg.escalaMax==null||_cfg.escalaMax==='') _cfg.escalaMax=_dn.max; if(_cfg.escalaMin==null||_cfg.escalaMin==='') _cfg.escalaMin=_dn.min; }
  p.variaveis.push({nome:v,tipo:_tp,cfg:_cfg});
 });});
 ctx={qid:qid,sid:sid,p:p,base:s._ts||0,roles:{},ids:[],motivo:""};var d=document.getElementById('paModal');if(!d){d=document.createElement('dialog');d.id='paModal';document.body.appendChild(d);}
 render();d.showModal();
};
/* "Fitotoxicidade (nota 0-5)": quem escreve NOTA no nome quer a nota de volta.
   Sem escolha gravada, o resumo caía no índice de McKinney e a nota 1 virava 20
   (rodada de 21/12). Só vale para variável sem leitura: reinterpretar dado já
   lançado continua proibido (ProtocoloAvaliacaoCore.preparar). */
function _paModoPadrao(s,nome){
 if(!/\bnotas?\b|fitotox/i.test(String(nome||'')))return 'indice';
 var temLeitura=(s&&s.avaliacoes||[]).some(function(a){
  if((a.variaveis||[]).indexOf(nome)<0)return false;
  return (s.tratamentos||[]).some(function(t){for(var rep=1;rep<=Math.max(1,s.numRepeticoes||1);rep++){
   if(ProtocoloAvaliacaoCore.temDado(a,{key:t.id+'R'+rep,tratId:t.id,rep:rep},nome))return true;}return false;});
 });
 return temLeitura?'indice':'nota';
}
function render(){
 var s=estudo(),h='<h2>Protocolo · avaliações e controles</h2><p>Vazio = pendente · 0 = resultado medido · — = não se aplica. As regras são explícitas, para qualquer alvo.</p>';
 if(w.contextoDeCampo)h=w.contextoDeCampo(ctx.qid,s)+h;
 h+='<h3>Papel dos tratamentos</h3>';
 s.tratamentos.forEach(function(t){h+=campo(esc(t.id+' · '+t.produto),'<select data-role="'+esc(t.id)+'">'+Object.keys(papeis).map(function(k){return option(k,papeis[k],ctx.roles[t.id]||t.papelControle||(t.testemunha?'sem_intervencao':'experimental'));}).join('')+'</select>');});
 h+='<h3>Variáveis</h3><div id="paVars">';
 ctx.p.variaveis.forEach(function(r,i){var c=r.cfg||{};
  h+='<fieldset data-rule="'+i+'"><legend>'+esc(r.nome)+'</legend>';
  h+=campo('Tipo','<select data-pa="tipo">'+Object.keys(AV_TIPO_LABEL).map(function(t){return option(t,AV_TIPO_LABEL[t],r.tipo);}).join('')+'</select>');
  h+=campo('Subamostras por parcela',input('sub',c.sub||1,'number'));
  h+=campo('N padrão (razão n/N)',input('N',c.N||0,'number'));
  h+='<div>Aplicável aos tratamentos:</div>';
  s.tratamentos.forEach(function(t){h+='<label class="pa-check"><input type="checkbox" data-trat="'+esc(t.id)+'"'+((c.naTratamentos||[]).indexOf(t.id)<0?' checked':'')+'> '+esc(t.id)+'</label>';});
  h+=campo('Datas específicas (dd/mm/aaaa, separadas por vírgula; vazio = todas)',input('datas',(r.datas||[]).map(br).join(', ')));
  h+=campo('Cálculo de controle','<select data-pa="calculoControle">'+option('nenhum','Somente resultados e médias',c.calculoControle||'nenhum')+option('auto','Eficácia / redução frente à referência',c.calculoControle)+'</select>');
  h+=campo('Referência do cálculo','<select data-pa="referencia">'+option('','Selecione',c.referencia)+s.tratamentos.map(function(t){return option(t.id,t.id+' · '+t.produto,c.referencia);}).join('')+'</select>');
  /* Sem sentido declarado, o nome decide, como no "+ coluna": Produtividade
     nascia "Menor é melhor" (testadores 26/12, A10). */
  var _sd=c.sentido||((w._AV_MAIOR_MELHOR&&w._AV_MAIOR_MELHOR.test(String(r.nome||'')))?'maior':'menor');
  h+=campo('Sentido','<select data-pa="sentido">'+option('menor','Menor resultado é melhor',_sd)+option('maior','Maior resultado é melhor',_sd)+'</select>');
  h+='<details'+(r.tipo==='escala'?' open':'')+'><summary>Escala: limites e significado das notas</summary>';
  var _dnR=(typeof w._avEscalaDoNome==='function')?w._avEscalaDoNome(r.nome):null;
  h+=campo('Nota mínima',input('escalaMin',(c.escalaMin!=null&&c.escalaMin!=='')?c.escalaMin:(_dnR?_dnR.min:0),'number'))+campo('Nota máxima',input('escalaMax',(c.escalaMax!=null&&c.escalaMax!=='')?c.escalaMax:(_dnR?_dnR.max:4),'number'));
  var _modo=c.escalaModo||(c.calculoControle==='auto'?'indice':_paModoPadrao(s,r.nome));
  h+=campo('Resumo da escala','<select data-pa="escalaModo">'+option('nota','Manter notas (sem conversão percentual)',_modo)+option('indice','Índice percentual (McKinney)',_modo)+'</select>');
  h+=campo('Uma nota e descrição por linha','<textarea data-pa="escalaLegenda" placeholder="0 — normal&#10;1 — atividade reduzida">'+esc(c.escalaLegenda||c.escalaNome||'')+'</textarea>')+'</details>';
  h+=diagCampos(c)+'</fieldset>';
 });
 h+='</div><div class="pa-nova"><input id="paNovaVar" type="text" placeholder="Nome da nova variável, ex.: Plantas com dano (%)"><button type="button" data-action="add">+ Variável</button></div><h3>Aplicar alterações</h3><p>Novas avaliações usarão estas regras. Selecione explicitamente quais avaliações existentes atualizar. Leituras preenchidas e assinaturas são protegidas.</p>';
 /* "AV 1 · 25/11/2026", não "2026-11-25 · auto_2026-11-25": o id é chave interna */
 (s.avaliacoes||[]).slice().sort(function(a,b){return String(a.data||'').localeCompare(String(b.data||''));}).forEach(function(a,i){var d=String(a.data||''),br=/^\d{4}-\d{2}-\d{2}/.test(d)?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):d,extra=a.momento?String(a.momento.valor)+' '+a.momento.unidade:(a.tipo||'');h+='<label class="pa-check"><input type="checkbox" data-av="'+esc(a.id)+'"'+(ctx.ids.indexOf(a.id)>=0?' checked':'')+'> AV '+(i+1)+' · '+esc(br)+(extra?' · '+esc(extra):'')+'</label>';});
 h+=campo('Motivo da alteração', '<textarea id="paMotivo">'+esc(ctx.motivo)+'</textarea>');
 h+='<p id="paErro" role="alert"></p><div class="pa-actions"><button type="button" data-action="review">Revisar alterações</button><button type="button" data-action="close">Cancelar</button></div><div id="paReview"></div>';
 document.getElementById('paModal').innerHTML=h;
}
function ler(){
 var d=document.getElementById('paModal');
 Array.from(d.querySelectorAll('[data-role]')).forEach(function(x){ctx.roles[x.dataset.role]=x.value;});
 ctx.ids=Array.from(d.querySelectorAll('[data-av]:checked')).map(function(x){return x.dataset.av;});ctx.motivo=d.querySelector('#paMotivo').value;
 ctx.p.variaveis.forEach(function(r,i){var el=d.querySelector('[data-rule="'+i+'"]'),get=function(k){return el.querySelector('[data-pa="'+k+'"]').value;};
 r.tipo=get('tipo');r.datas=get('datas').split(/[,;]/).map(iso).filter(Boolean);
 r.cfg=Object.assign({},r.cfg,{sub:Math.max(1,Number(get('sub'))||1),N:Math.max(0,Number(get('N'))||0),calculoControle:get('calculoControle'),referencia:get('referencia'),sentido:get('sentido'),escalaMin:Number(get('escalaMin')),escalaMax:Number(get('escalaMax')),escalaModo:get('escalaModo'),escalaLegenda:get('escalaLegenda').trim(),naTratamentos:Array.from(el.querySelectorAll('[data-trat]')).filter(function(x){return !x.checked;}).map(function(x){return x.dataset.trat;})});
 diagLer(el,r);
 });return d;
}
function preparar(){
 var d=ler(),s=estudo(),ids=Array.from(d.querySelectorAll('[data-av]:checked')).map(function(x){return x.dataset.av;}),motivo=d.querySelector('#paMotivo').value.trim();
 ctx.p.variaveis.forEach(function(r){if(r._diagInvalida)throw Error('Escala diagramática de '+r.nome+': informe pelo menos dois níveis entre 0 e 100%.');});
 if(!motivo)throw Error('Informe o motivo para o histórico.');
 var mudancas=ProtocoloAvaliacaoCore.preparar(s,ctx.p,ids);
 return {s:s,ids:ids,motivo:motivo,mudancas:mudancas};
}
function salvar(){
 var d=document.getElementById('paModal'),x=preparar(),s=x.s,antes=copy(s),novo=copy(s);
 if((s._ts||0)!==ctx.base)throw Error('O estudo mudou desde a abertura. Feche e reabra o protocolo para revisar a versão atual.');
 if(estudoFinalizado(s))throw Error('Estudo finalizado: reabra pelo fluxo normal.');
 // Com protocolo aprovado, mudar a regra é emenda: o papel é conferido antes de gravar.
 var aprovado=!!(w.ProtocoloVivoCore&&ProtocoloVivoCore.info(s).aprovado),em=null;
 if(aprovado&&!w._papelPermite('emendar'))return;
 // Congela a herança anterior nas avaliações não selecionadas; novas regras não retroagem.
 novo.avaliacoes.forEach(function(a,i){if(!a.variaveis||!a.variaveis.length){var src=AvaliacaoCore.esquema(s,s.avaliacoes[i]);a.variaveis=copy(src.variaveis||[]);a.tipos=copy(src.tipos||{});a.varcfg=copy(src.varcfg||{});a.protocoloIgnorar=true;}});
 x.mudancas.forEach(function(m){var a=novo.avaliacoes.find(function(a){return a.id===m.av.id;});Object.assign(a,m.esquema);a._ts=(typeof w._agoraTS==='function'?w._agoraTS(a._ts):Date.now());});
 novo.tratamentos.forEach(function(t){t.papelControle=d.querySelector('[data-role="'+t.id+'"]').value;t.testemunha=t.papelControle!=='experimental';});
 novo.avaliacaoProtocolo=copy(ctx.p);novo._ts=(typeof w._agoraTS==='function'?w._agoraTS(novo._ts):Date.now());
 if(aprovado)em=ProtocoloVivoCore.emendar(s,novo,x.motivo,{em:new Date().toISOString(),por:(w._authUser||{}).email||'',nome:_currentUserName()});
 if(em)logStudyAuditInObject(novo,'Emenda ao protocolo','Emenda '+em.n+' — versão '+em.versaoDe+' → '+em.versaoPara+': '+em.mudancas.map(ProtocoloVivoCore.textoDiferenca).join(' · '),{motivo:x.motivo,emenda:em.n});
 logStudyAuditInObject(novo,'Regras de avaliação',x.motivo,{antes:{protocolo:antes.avaliacaoProtocolo||null,tratamentos:antes.tratamentos,avaliacoes:antes.avaliacoes.filter(function(a){return x.ids.indexOf(a.id)>=0;})},depois:{protocolo:novo.avaliacaoProtocolo,avaliacoes:x.ids}});
 Object.assign(s,novo);save();d.close();openStudyDetail(ctx.qid,ctx.sid);
}
document.addEventListener('click',function(ev){var b=ev.target.closest('[data-action]'),d=document.getElementById('paModal');if(!b||!d||!d.contains(b))return;
 try{if(b.dataset.action==='close')d.close();
 else if(b.dataset.action==='add'){ler();var _in=d.querySelector('#paNovaVar'),nome=_in?_in.value:'',_e=d.querySelector('#paErro');if(!nome||!nome.trim()){if(_e)_e.textContent='Escreva o nome da variável ao lado do botão.';if(_in)_in.focus();}else{var _ja=(ctx.p.variaveis||[]).find(function(x){return x&&normVar(x.nome)===normVar(nome);});if(_ja){if(_e)_e.textContent='Já existe a variável "'+_ja.nome+'".';if(_in)_in.focus();}else{ctx.p.variaveis.push({nome:nome.trim(),tipo:tipoPeloNome(nome),cfg:_paCfgNova(estudo(),tipoPeloNome(nome))});render();}}}
 else if(b.dataset.action==='review'){var x=preparar();d.querySelector('#paReview').textContent='Serão atualizadas '+x.ids.length+' avaliações existentes ('+x.mudancas.map(function(m){return br(m.av.data);}).join(', ')+') e as regras para novas avaliações. Nenhuma leitura será alterada.';var btn=document.createElement('button');btn.textContent='Confirmar e salvar protocolo';btn.dataset.action='save';d.querySelector('#paReview').appendChild(btn);/* O botão nascia abaixo da dobra e parecia que nada tinha acontecido. */if(btn.scrollIntoView)btn.scrollIntoView({block:'nearest'});}
 else if(b.dataset.action==='save')salvar();
 }catch(e){d.querySelector('#paErro').textContent=e.message;}
});
document.addEventListener('input',function(ev){var d=document.getElementById('paModal');if(d&&d.contains(ev.target)){d.querySelector('#paReview').innerHTML='';d.querySelector('#paErro').textContent='';}});
})(window);

/* Controles visíveis no desktop; não intercepta arrasto, seleção de texto ou inputs. */
(function(){
/* Primeiro cria todos os botões, depois mede todas as tabelas e só então
    mostra os que precisam. Medir e escrever tabela por tabela obrigava o
    navegador a refazer o desenho da página inteira a cada uma (mais de 1 s num
    celular ao abrir um estudo com 15 análises; 26/12/2026). */
 function instalar(){var novas=[];document.querySelectorAll('.av-scroll').forEach(function(box){
  if(box.dataset.navInstalada)return;box.dataset.navInstalada='1';box.tabIndex=0;box.setAttribute('aria-label','Tabela de avaliações; use as setas para rolar');
  var nav=document.createElement('div');nav.className='av-scroll-nav';nav.hidden=true;
  [-1,1].forEach(function(dir){var b=document.createElement('button');b.type='button';b.textContent=dir<0?'← Colunas anteriores':'Próximas colunas →';b.onclick=function(){box.scrollBy({left:dir*Math.max(180,box.clientWidth*.7),behavior:'smooth'});};nav.appendChild(b);});
  box.parentNode.insertBefore(nav,box);
  function ler(){var l=box.scrollLeft,c=box.clientWidth,t=box.scrollWidth;return {cabe:t<=c+1,ini:l<=0,fim:l+c>=t-1};}
  function mostrar(m){if(nav.hidden!==m.cabe)nav.hidden=m.cabe;var a=nav.children[0],b=nav.children[1];if(a.disabled!==m.ini)a.disabled=m.ini;if(b.disabled!==m.fim)b.disabled=m.fim;}
  function estado(){mostrar(ler());}
  box.addEventListener('scroll',estado,{passive:true});if(window.ResizeObserver){var ro=new ResizeObserver(function(){if(!box.isConnected){ro.disconnect();return;}estado();});ro.observe(box);}
  novas.push({ler:ler,mostrar:mostrar});
 });
 var medidas=novas.map(function(n){return n.ler();});novas.forEach(function(n,i){n.mostrar(medidas[i]);});}
 var pendente=false;new MutationObserver(function(){if(pendente)return;pendente=true;(window.requestAnimationFrame||function(fn){return setTimeout(fn,16);})(function(){pendente=false;instalar();});}).observe(document.body,{childList:true,subtree:true});instalar();
})();
