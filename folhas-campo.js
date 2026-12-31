/* folhas-campo.js — folhas de papel para o campo e a área em KML/GeoJSON.

   As regras moram em vendor/folhas-campo-core.js (folhas) e
   vendor/geo-exportar-core.js (arquivos de mapa). Aqui só a tela:

   - abrirFolhasCampo(qid, sid): botão "Folhas de campo" no cartão
     Planejamento da ficha do estudo. Escolhe folha de coleta, plano de
     aplicação e croqui, a avaliação e as variáveis, e imprime pelo próprio
     navegador (A4). Só lê o estudo; nada é gravado.
   - exportarEstudoGeo(qid, sid, formato): "Baixar KML" e "Baixar GeoJSON" no
     croqui das parcelas. Quadra, moldura do ensaio e cada parcela com
     tratamento, bloco e ordem de caminhada.
   - abrirExportarQuadras(): linha "Exportar quadras" na gaveta do mapa.
     Quadras do local ativo ou de todos, com as parcelas dos ensaios já
     posicionados, se pedido.

   A impressão segue o mesmo caminho das etiquetas QR: as folhas vão para uma
   raiz no body e, só na impressão, o resto da página some. Funciona no iPhone
   instalado, onde abrir outra janela não imprime. */
(function(w){
'use strict';
var d=w.document;

function F(){ return w.FolhasCampoCore; }
function G(){ return w.GeoExportarCore; }
function escH(x){ return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function toast(msg){ try{ if(typeof w._stxToast==='function') w._stxToast(msg); }catch(e){} }
function estudoDe(qid,sid){
  try{ var q=(typeof data!=='undefined'&&data)?data[qid]:null; return ((q&&q.estudos)||[]).find(function(s){ return s&&s.id===sid; })||null; }catch(e){ return null; }
}
function copia(st){ return JSON.parse(JSON.stringify(st)); }
function localDe(qid){ try{ return typeof quadraNome==='function'?quadraNome(qid):qid; }catch(e){ return qid; } }
function bancada(qid){ try{ return typeof studyEhBancada==='function'&&!!studyEhBancada(qid); }catch(e){ return false; } }
/* Mesmo produto em dois tratamentos: na folha de coleta só a dose os separa. */
function prodComDose(st,tid,prod){
  prod=String(prod||''); if(!prod) return '';
  var ts=(st.tratamentos||[]).filter(function(t){ return t&&t.produto===prod; });
  if(ts.length<2) return prod;
  var t=ts.filter(function(x){ return x.id===tid; })[0]; if(!t) return prod;
  var d=''; try{ d=typeof doseTextoDe==='function'?doseTextoDe(st,t.dose):String(t.dose||''); }catch(e){ d=String(t.dose||''); }
  return d?prod+' · '+d:prod;
}
function linhasDe(st){ try{ return _avRowsForStudy(copia(st),true)||[]; }catch(e){ return []; } }
function dataBR(iso){ try{ return (typeof isoToBR==='function'&&isoToBR(iso))||iso||''; }catch(e){ return iso||''; } }
function avaliacoes(st){
  return (st.avaliacoes||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||''))||String(a.hora||'').localeCompare(String(b.hora||'')); });
}
function momentoDe(av){ try{ var m=typeof avMomento==='function'?avMomento(av,null):null; return (m&&m.explicito)?m.rotulo:''; }catch(e){ return ''; } }
function rotuloAv(av,i){ var m=momentoDe(av); return 'Avaliação '+(i+1)+' · '+(dataBR(av.data)||'sem data')+(m?' · '+m:'')+(av.tipo?' · '+av.tipo:''); }
function dadosEstudo(qid,st){
  var q=(typeof data!=='undefined'&&data&&data[qid])||{};
  var deli=''; try{ deli=typeof rotuloDelineamento==='function'?rotuloDelineamento(st.delineamento||st.desenho):''; }catch(e){}
  var parc=''; try{ parc=typeof _parcelaDimTexto==='function'?_parcelaDimTexto((st.protocolo||{}).tamanhoParcela):''; }catch(e){}
  return {codigo:st.codigo||st.nome||st.id, nome:st.nome||'', local:localDe(qid), cultura:st.cultura||q.cultura||'',
          delineamento:deli, parcela:parc?('parcela '+parc):''};
}
/* Código escrito na folha. Às cegas, o código de campo (1A) entrega o
   tratamento pelo número: sai o número da parcela ou a ordem de caminhada. */
function codigoDe(r,i,cego){
  if(r.parcela!=null&&String(r.parcela)!=='') return String(r.parcela);
  return cego?String(i+1):String(r.campo||r.label||r.key);
}
function blocoDe(r){ return String(r.repLabel||r.repDisplay||r.rep); }

function css(){
  if(d.getElementById('fcUiCss')) return;
  var s=d.createElement('style'); s.id='fcUiCss';
  s.textContent=
    '.fc-dlg-corpo{flex:1;min-height:0;overflow:auto;padding:14px 16px 24px}'+
    '.fc-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px 14px;margin-bottom:12px}'+
    '.fc-form label{display:flex;flex-direction:column;gap:4px;font-size:.86rem;font-weight:600}'+
    '.fc-form label.fc-chk{flex-direction:row;align-items:center;gap:8px;font-weight:500}'+
    '.fc-form select,.fc-form input[type=text]{font:inherit;padding:8px;border-radius:8px;border:1px solid #9fb3a7;background:#fff;color:#15181a}'+
    '.fc-form fieldset{border:1px solid #c8d2cc;border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;margin:0}'+
    '.fc-form legend{font-size:.86rem;font-weight:700;padding:0 4px}'+
    '.fc-resumo{margin:4px 0 10px;font-size:.92rem}'+
    '.fc-acoes{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}'+
    '.fc-acoes button{font:inherit;padding:9px 14px;border-radius:9px;border:1px solid #183f2e;background:#fff;color:#183f2e;font-weight:600}'+
    '.fc-acoes button.prim{background:#183f2e;color:#fff}'+
    '.fc-prev{background:#cfd8d2;border-radius:10px;padding:10px;overflow:hidden}'+
    '.fc-prev-pg{transform-origin:top left;box-shadow:0 2px 10px #0003}'+
    '.fc-dica{font-size:.82rem;opacity:.8;margin-top:10px;line-height:1.35}';
  d.head.appendChild(s);
}
function dialogo(id,titulo){
  var old=d.getElementById(id); if(old){ try{ old.close(); }catch(e){} old.remove(); }
  var dlg=d.createElement('dialog'); dlg.id=id; dlg.className='ep-photo-dialog';
  var head=d.createElement('div'); head.className='ep-photo-dialog-head';
  var t=d.createElement('strong'); t.textContent=titulo;
  var x=d.createElement('button'); x.type='button'; x.className='con-btn'; x.textContent='Fechar';
  x.onclick=function(){ dlg.close(); };
  head.append(t,x); dlg.appendChild(head);
  dlg.addEventListener('close',function(){ setTimeout(function(){ dlg.remove(); },0); },{once:true});
  d.body.appendChild(dlg);
  return dlg;
}
function baixar(texto,nome,tipo){
  var blob=new Blob([texto],{type:tipo}), a=d.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=nome;
  d.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },1500);
}

/* =========================== FOLHAS =========================== */
function montarColeta(qid,st,av,nomesVars,cego){
  var rows=linhasDe(st), vars=[], esq=null;
  try{ esq=av&&w.AvaliacaoCore?w.AvaliacaoCore.esquema(st,av):av; }catch(e){ esq=av; }
  nomesVars.forEach(function(v){
    var cfg=((esq&&esq.varcfg)||{})[v]||{}, na={};
    if(esq) rows.forEach(function(r){
      try{
        if(w.AvaliacaoCore.naoAplicavel(esq,r,v)) na[r.key]=true;
        else if(w.AvaliacaoCore.perdida&&w.AvaliacaoCore.perdida(st,r,esq)) na[r.key]=true;
      }catch(e){}
    });
    vars.push({nome:v, sub:cfg.sub||1, unidade:cfg.unidade||'', na:na});
  });
  var i0=avaliacoes(st).indexOf(av), _nomes=mapaProdutosSeguros(qid,st);
  return F().coleta({
    estudo:dadosEstudo(qid,st),
    avaliacao:av?{rotulo:rotuloAv(av,i0), data:dataBR(av.data), momento:momentoDe(av), tipo:''}:{},
    variaveis:vars, cego:cego,
    linhas:rows.map(function(r,i){ return {key:r.key, ordem:i+1, campo:codigoDe(r,i,cego), bloco:blocoDe(r), tratId:r.tratId, produto:prodComDose(st,r.tratId,Object.prototype.hasOwnProperty.call(_nomes,r.tratId)?_nomes[r.tratId]:r.produto)}; })
  });
}
function mapaProdutosSeguros(qid,st){
  var out={}, erro=false;
  try{
    if(w.agConhecimento&&w.agConhecimento.projetar){
      var pj=w.agConhecimento.projetar(qid,st,(typeof data!=='undefined'&&data)?data[qid]:null);
      if(pj&&Array.isArray(pj.tratamentos)) pj.tratamentos.forEach(function(pt){ if(pt&&pt.id) out[pt.id]=pt.produto||''; });
    }
  }catch(e){ erro=true; }
  (st.tratamentos||[]).forEach(function(t){
    if(!t||!t.id||Object.prototype.hasOwnProperty.call(out,t.id)) return;
    try{
      if(typeof tratExportado==='function') out[t.id]=tratExportado(st,t).nome;
      else if(typeof tratProdutoNome==='function') out[t.id]=tratProdutoNome(t,false);
      else out[t.id]=erro?t.id:(t.produto||'');
    }catch(e){ out[t.id]=erro?t.id:(t.produto||''); }
  });
  return out;
}
function montarAplicacao(qid,st,numero){
  var rows=linhasDe(st), _nomes=mapaProdutosSeguros(qid,st);
  var ts=(st.tratamentos||[]).map(function(t){
    var dose=''; try{ dose=typeof doseTextoDe==='function'?doseTextoDe(st,t.dose):String(t.dose||''); }catch(e){ dose=String(t.dose||''); }
    var vol=''; try{ vol=typeof _volumeCaldaTexto==='function'?_volumeCaldaTexto(t.volume):String(t.volume||''); }catch(e){ vol=String(t.volume||''); }
    var prod=Object.prototype.hasOwnProperty.call(_nomes,t.id)?_nomes[t.id]:(t.produto||'');
    return {id:t.id, produto:prod, dose:dose||'', volume:vol||'', veiculo:t.veiculo||'',
            testemunha:!!(t.papelControle!=='positivo'&&(t.testemunha||t.id===st.testemunha)),
            parcelas:rows.map(function(r,i){ return r.tratId===t.id?codigoDe(r,i,false):null; }).filter(Boolean)};
  });
  return F().aplicacao({estudo:dadosEstudo(qid,st), aplicacao:{rotulo:'APL '+numero}, tratamentos:ts});
}
function montarCroqui(qid,st,cego){
  var e=dadosEstudo(qid,st);
  if(!cego&&!bancada(qid)&&w.AgractaParcelas&&w.AgractaParcelas.layout){
    try{
      var g=w.AgractaParcelas.layout(st);
      if(g&&g.parcelas&&g.parcelas.length) return F().croqui({estudo:e, svg:w.AgractaParcelas.figura(st,g,qid).svg});
    }catch(err){}
  }
  var rows=linhasDe(st), blocos=[], por={};
  rows.forEach(function(r,i){
    var b=blocoDe(r);
    if(!por[b]){ por[b]={rotulo:(st.desenho==='dql'?'Linha ':'Bloco ')+b, parcelas:[]}; blocos.push(por[b]); }
    por[b].parcelas.push({campo:codigoDe(r,i,cego), tratId:r.tratId});
  });
  return F().croqui({estudo:e, blocos:blocos, cego:cego});
}

function abrirFolhasCampo(qid,sid){
  if(!F()){ alert('As folhas de campo não carregaram. Atualize o app e tente de novo.'); return; }
  var st=estudoDe(qid,sid); if(!st){ toast('Estudo não encontrado.'); return; }
  if(!linhasDe(st).length){ toast('Cadastre os tratamentos e as repetições do estudo antes das folhas.'); return; }
  css();
  var avs=avaliacoes(st), hoje=(typeof todayISO==='function'?todayISO():new Date().toISOString().slice(0,10));
  var prox=avs.filter(function(a){ return a.data&&a.data>=hoje; })[0]||avs[avs.length-1]||null;
  /* A próxima aplicação, mas nunca além das previstas: com 1 prevista e 1
     feita, "2" apontava uma aplicação que o protocolo não tem. */
  var _prev=parseInt(st.numAplicacoes,10)||0, nApl=((st.aplicacoes||[]).length)+1;
  if(_prev>0) nApl=Math.min(nApl,_prev);
  var dlg=dialogo('fcDialog','Folhas de campo · '+(st.codigo||st.nome||st.id));
  var corpo=d.createElement('div'); corpo.className='fc-dlg-corpo';
  corpo.innerHTML=
    '<div class="fc-form">'+
      '<fieldset><legend>O que imprimir</legend>'+
        '<label class="fc-chk"><input type="checkbox" id="fcColeta" checked> Folha de coleta</label>'+
        '<label class="fc-chk"><input type="checkbox" id="fcApl"> Plano de aplicação</label>'+
        '<label class="fc-chk"><input type="checkbox" id="fcCroqui"> Croqui</label>'+
      '</fieldset>'+
      '<label>Avaliação<select id="fcAv">'+avs.map(function(a,i){ return '<option value="'+escH(a.id)+'"'+(prox&&a.id===prox.id?' selected':'')+'>'+escH(rotuloAv(a,i))+'</option>'; }).join('')+'<option value=""'+(avs.length?'':' selected')+'>Sem avaliação (só as colunas abaixo)</option></select></label>'+
      '<label>Variáveis (separe por ponto e vírgula)<input type="text" id="fcVars" autocomplete="off"></label>'+
      '<label>Aplicação nº<input type="text" id="fcNApl" inputmode="numeric" value="'+nApl+'"></label>'+
      '<label class="fc-chk"><input type="checkbox" id="fcCego"> Às cegas: sem tratamento nem produto na coleta e no croqui</label>'+
    '</div>'+
    '<div class="fc-resumo" id="fcResumo" role="status" aria-live="polite"></div>'+
    '<div class="fc-acoes"><button type="button" class="prim" id="fcImprimir">Imprimir</button></div>'+
    '<div class="fc-prev" id="fcPrev"></div>'+
    '<div class="fc-dica">Na impressão, escolha papel A4, tamanho real (100%) e sem cabeçalho do navegador. A folha segue a ordem de campo, bloco a bloco. '+
      'O que se escreve no papel é digitado depois na grade de avaliação ou em Aplicações. As folhas não gravam nada no estudo.</div>';
  dlg.appendChild(corpo);
  var $=function(id){ return corpo.querySelector('#'+id); };

  function avEscolhida(){ var id=$('fcAv').value; return avs.find(function(a){ return a.id===id; })||null; }
  function preencherVars(){
    var av=avEscolhida(), vs=[];
    try{ var e=av?w.AvaliacaoCore.esquema(st,av):null; vs=(e&&e.variaveis)||[]; }catch(err){ vs=(av&&av.variaveis)||[]; }
    $('fcVars').value=vs.join('; ');
  }
  function documento(){
    var cego=$('fcCego').checked, partes=[];
    if($('fcColeta').checked){
      var nomes=$('fcVars').value.split(/;|,\s+(?![^()]*\))/).map(function(x){ return x.trim(); }).filter(Boolean);
      partes.push(montarColeta(qid,st,avEscolhida(),nomes,cego));
    }
    if($('fcApl').checked) partes.push(montarAplicacao(qid,st,String($('fcNApl').value||nApl).trim()||nApl));
    if($('fcCroqui').checked) partes.push(montarCroqui(qid,st,cego));
    return F().documento(partes);
  }
  function desenhar(){
    var doc=documento();
    estiloImpressao(doc.css);
    $('fcResumo').textContent=doc.folhas?(doc.folhas+' folha'+(doc.folhas===1?'':'s')+' A4.'):'Marque pelo menos uma folha.';
    $('fcImprimir').disabled=!doc.folhas;
    var prev=$('fcPrev'), pg=doc.paginas[0];
    prev.innerHTML=pg?'<div class="fc-prev-pg">'+pg+'</div>':'';
    var box=prev.querySelector('.fc-prev-pg');
    if(box){
      var deitada=/fc-deitada/.test(pg), lmm=deitada?297:210, amm=deitada?210:297;
      var larguraPx=lmm*96/25.4, cabe=Math.max(120,(prev.clientWidth||320)-20), k=Math.min(1,cabe/larguraPx);
      box.style.transform='scale('+k+')'; box.style.width=larguraPx+'px';
      prev.style.height=(amm*96/25.4*k+20)+'px';
    }
  }
  $('fcAv').onchange=function(){ preencherVars(); desenhar(); };
  ['fcColeta','fcApl','fcCroqui','fcCego','fcVars','fcNApl'].forEach(function(id){ $(id).onchange=desenhar; });
  $('fcVars').oninput=desenhar;
  $('fcImprimir').onclick=function(){ var doc=documento(); if(!doc.folhas){ toast('Marque pelo menos uma folha.'); return; } imprimir(doc); };
  dlg.addEventListener('close',limparImpressao,{once:true});
  preencherVars();
  dlg.showModal();
  desenhar();
}

function estiloImpressao(cssFolhas){
  var s=d.getElementById('fcPrintCss'); if(!s){ s=d.createElement('style'); s.id='fcPrintCss'; d.head.appendChild(s); }
  s.textContent=cssFolhas+
    '@media screen{#fcPrintRoot{display:none}}'+
    '@media print{html,body{margin:0!important;padding:0!important;background:#fff!important;height:auto!important;overflow:visible!important;transform:none!important}'+
      'body>*:not(#fcPrintRoot){display:none!important}#fcPrintRoot{display:block!important}}';
}
function imprimir(doc){
  estiloImpressao(doc.css);
  var root=d.getElementById('fcPrintRoot'); if(!root){ root=d.createElement('div'); root.id='fcPrintRoot'; d.body.appendChild(root); }
  root.innerHTML=doc.corpo;
  setTimeout(function(){ try{ w.print(); }catch(e){ alert('Este aparelho não abriu a impressão.'); } },60);
}
function limparImpressao(){
  var root=d.getElementById('fcPrintRoot'); if(root) root.remove();
  var s=d.getElementById('fcPrintCss'); if(s) s.remove();
}

/* =========================== KML / GeoJSON =========================== */
function aneisDe(cantos){
  /* cantosDaParcela: retângulo → um anel; plantas → [[anel],[anel]] */
  if(!cantos||!cantos.length) return [];
  return Array.isArray(cantos[0][0])?cantos.map(function(x){ return x[0]; }):[cantos];
}
function geoQuadra(qid){
  try{ if(typeof ensureQGEO==='function') ensureQGEO(); }catch(e){}
  var pts=(typeof QGEO!=='undefined'&&QGEO&&QGEO[qid])||null;
  if(!pts||pts.length<3) return null;
  var q=(typeof data!=='undefined'&&data&&data[qid])||{};
  return {tipo:'quadra', nome:localDe(qid), aneis:[pts],
          props:{grupo:'Quadras', quadra:localDe(qid), id:qid, cultura:q.cultura||''}};
}
function geoEstudo(qid,st){
  if(!w.AgractaParcelas||!w.AgractaParcelas.layout||!w.CroquiCore) return [];
  var g; try{ g=w.AgractaParcelas.layout(st); }catch(e){ return []; }
  if(!g||!g.parcelas||!g.parcelas.length||!g.pos) return [];
  var cod=st.codigo||st.nome||st.id, out=[], _nomes=mapaProdutosSeguros(qid,st);
  var trat={}; (st.tratamentos||[]).forEach(function(t){ trat[t.id]=t; });
  if(!g.livre) out.push({tipo:'ensaio', nome:cod, aneis:[w.CroquiCore.cantosDoConjunto(g,g.pos)],
    props:{grupo:'Ensaio '+cod, estudo:cod, quadra:localDe(qid), parcelas:g.parcelas.length}});
  g.parcelas.forEach(function(p){
    var r=p.row||{}, t=trat[r.tratId]||{};
    var dose=''; try{ dose=typeof doseTextoDe==='function'?doseTextoDe(st,t.dose):String(t.dose||''); }catch(e){}
    var prod=Object.prototype.hasOwnProperty.call(_nomes,r.tratId)?_nomes[r.tratId]:(t.produto||'');
    out.push({tipo:'parcela', nome:String(r.campo||r.label||p.key), aneis:aneisDe(w.CroquiCore.cantosDaParcela(p,g.pos)),
      props:{grupo:'Parcelas '+cod, estudo:cod, parcela:(r.parcela!=null&&r.parcela!=='')?String(r.parcela):'', campo:r.campo||'',
             tratamento:r.tratId||'', produto:prod, dose:dose||'', bloco:blocoDe(r), ordem:p.ordem}});
  });
  return out;
}
function salvarGeo(feicoes,nomeBase,formato,titulo){
  var Gc=G(); if(!Gc){ alert('A exportação de mapa não carregou. Atualize o app e tente de novo.'); return false; }
  if(!Gc.feicoes(feicoes).length){ toast('Nada com coordenadas para exportar.'); return false; }
  if(formato==='geojson') baixar(Gc.geojson(feicoes,{nome:titulo}),Gc.nomeArquivo(nomeBase,'geojson'),'application/geo+json');
  else baixar(Gc.kml(feicoes,{nome:titulo, descricao:'Exportado do Agracta. Datum WGS 84.'}),Gc.nomeArquivo(nomeBase,'kml'),'application/vnd.google-earth.kml+xml');
  return true;
}
function exportarEstudoGeo(qid,sid,formato){
  var st=estudoDe(qid,sid); if(!st){ toast('Estudo não encontrado.'); return false; }
  var fs=geoEstudo(qid,st);
  if(!fs.length){ toast('Posicione o croqui no mapa antes de exportar as parcelas.'); return false; }
  var q=geoQuadra(qid); if(q) fs.unshift(q);
  var cod=st.codigo||st.nome||st.id;
  return salvarGeo(fs,'Agracta-'+cod,formato,'Ensaio '+cod);
}

function quadrasParaExportar(escopo){
  try{ if(typeof ensureQGEO==='function') ensureQGEO(); }catch(e){}
  var geo=(typeof QGEO!=='undefined'&&QGEO)||{};
  var ids=Object.keys(geo).filter(function(id){
    return Array.isArray(geo[id])&&geo[id].length>=3&&!(typeof _delQuadras!=='undefined'&&_delQuadras&&_delQuadras[id]);
  });
  if(escopo==='local'&&typeof quadrasDoLocal==='function'&&typeof localAtivo!=='undefined'&&localAtivo){
    var doLocal={}; try{ quadrasDoLocal(localAtivo).forEach(function(q){ doLocal[q]=1; }); }catch(e){}
    ids=ids.filter(function(id){ return doLocal[id]; });
  }
  return ids.sort(function(a,b){ return String(localDe(a)).localeCompare(String(localDe(b)),'pt',{numeric:true}); });
}
function nomeLocalAtivo(){
  try{ return (typeof LOCAIS!=='undefined'&&LOCAIS&&localAtivo&&LOCAIS[localAtivo]&&LOCAIS[localAtivo].nome)||''; }catch(e){ return ''; }
}
function featuresQuadras(escopo,comEnsaios){
  var out=[], ids=quadrasParaExportar(escopo);
  ids.forEach(function(id){
    var q=geoQuadra(id); if(q) out.push(q);
    if(comEnsaios) (((typeof data!=='undefined'&&data&&data[id])||{}).estudos||[]).forEach(function(st){
      if(st&&st.croqui&&st.croqui.lat!=null) out=out.concat(geoEstudo(id,st));
    });
  });
  return {feicoes:out, quadras:ids.length};
}
function abrirExportarQuadras(){
  if(!G()){ alert('A exportação de mapa não carregou. Atualize o app e tente de novo.'); return; }
  css();
  var nomeLocal=nomeLocalAtivo();
  var dlg=dialogo('fcGeoDialog','Exportar quadras');
  var corpo=d.createElement('div'); corpo.className='fc-dlg-corpo';
  corpo.innerHTML=
    '<div class="fc-form">'+
      '<label>Quadras<select id="fcGeoEsc"><option value="local">Do local ativo'+(nomeLocal?' ('+escH(nomeLocal)+')':'')+'</option><option value="todas">De todos os locais</option></select></label>'+
      '<label class="fc-chk"><input type="checkbox" id="fcGeoEns" checked> Incluir as parcelas dos ensaios já posicionados no mapa</label>'+
    '</div>'+
    '<div class="fc-resumo" id="fcGeoResumo" role="status" aria-live="polite"></div>'+
    '<div class="fc-acoes"><button type="button" class="prim" id="fcGeoKml">Baixar KML</button><button type="button" id="fcGeoJson">Baixar GeoJSON</button></div>'+
    '<div class="fc-dica">KML abre no Google Earth, no GPS de mão e na maioria dos programas de drone. GeoJSON abre no QGIS e em sistemas de mapa. '+
      'Coordenadas em graus, datum WGS 84. Cada parcela leva tratamento, bloco e ordem de caminhada.</div>';
  dlg.appendChild(corpo);
  var $=function(id){ return corpo.querySelector('#'+id); };
  function atual(){ return featuresQuadras($('fcGeoEsc').value,$('fcGeoEns').checked); }
  function resumo(){
    var r=atual(), ens={}, parc=0;
    r.feicoes.forEach(function(f){ if(f.tipo==='parcela'){ parc++; ens[f.props.estudo]=1; } });
    $('fcGeoResumo').textContent=r.quadras?(r.quadras+' quadra'+(r.quadras===1?'':'s')+(parc?' e '+parc+' parcelas de '+Object.keys(ens).length+' ensaio'+(Object.keys(ens).length===1?'':'s'):'')+'.'):'Nenhuma quadra desenhada aqui.';
    $('fcGeoKml').disabled=$('fcGeoJson').disabled=!r.quadras;
  }
  function nome(){ return 'Agracta-quadras-'+($('fcGeoEsc').value==='local'&&nomeLocal?nomeLocal:'todas'); }
  $('fcGeoEsc').onchange=resumo; $('fcGeoEns').onchange=resumo;
  $('fcGeoKml').onclick=function(){ salvarGeo(atual().feicoes,nome(),'kml','Quadras do Agracta'); };
  $('fcGeoJson').onclick=function(){ salvarGeo(atual().feicoes,nome(),'geojson','Quadras do Agracta'); };
  dlg.showModal();
  resumo();
}

w.abrirFolhasCampo=abrirFolhasCampo;
w.exportarEstudoGeo=exportarEstudoGeo;
w.abrirExportarQuadras=abrirExportarQuadras;
w.AgractaFolhasCampo={montarColeta:montarColeta, montarAplicacao:montarAplicacao, montarCroqui:montarCroqui,
  geoEstudo:geoEstudo, featuresQuadras:featuresQuadras};
})(window);
