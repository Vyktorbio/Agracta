/* AGRACTA — ANÁLISE CONJUNTA DOS ENSAIOS DO MESMO PROTOCOLO
 *
 * No cartão "Análise estatística" da ficha do estudo aparece o botão
 * "Análise conjunta" quando existe, em outra quadra ou outro local, um ensaio
 * com os mesmos tratamentos (número, produto e dose) em blocos ao acaso.
 *
 * A janela mostra esses ensaios para marcar, a variável comum e, em cada
 * local, a avaliação que entra (sugerida pelo mesmo momento: DAA, HAT ou DAT).
 * "Analisar na Estatística" manda a tabela de parcelas para a estatística
 * completa já no modelo misto de vários locais: local, bloco dentro do local e
 * tratamento × local aleatórios, com o teste da interação, a faixa num local
 * novo e as médias de cada local (bioengine/mistos.py).
 *
 * Só lê. Nada aqui grava no estudo. A conta de junção e as recusas moram em
 * vendor/conjunta-core.js.
 */
(function(w,d){
'use strict';
function C(){ return w.ConjuntaCore||null; }
function escH(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function dados(){ return (typeof data!=='undefined'&&data)||w.data||{}; }
function localDe(qid){
  try{ var L=(typeof LOCAIS!=='undefined')?LOCAIS:w.LOCAIS, Q=(typeof QLOCAL!=='undefined')?QLOCAL:w.QLOCAL; return (L&&Q&&L[Q[qid]]&&L[Q[qid]].nome)||''; }catch(e){ return ''; }
}
function quadraDe(qid){ try{ return typeof quadraNome==='function'?quadraNome(qid):qid; }catch(e){ return qid; } }
function culturaDe(st,qid){ try{ return typeof studyCultura==='function'?studyCultura(st,dados()[qid]):(st.cultura||''); }catch(e){ return ''; } }
function norm(st){ try{ return typeof normalizeStudy==='function'?normalizeStudy(st):st; }catch(e){ return st; } }
function nota(av,row,v,st){ return typeof _avNota==='function'?_avNota(av,row,v,st):((((av||{}).notas||{})[row.key]||{})[v]); }
function tipo(av,v){ return typeof _avTipo==='function'?_avTipo(av,v):(((av||{}).tipos||{})[v]||'pct'); }

/* Todos os ensaios que este aparelho enxerga, num formato só. */
function todos(){
  var D=dados(), out=[];
  Object.keys(D).forEach(function(qid){
    (((D[qid]||{}).estudos)||[]).forEach(function(st){
      if(!st||!st.id) return;
      out.push({qid:qid, sid:st.id, st:st, local:localDe(qid), quadra:quadraDe(qid),
                cultura:culturaDe(st,qid), proposta:((st.protocolo||{}).proposta)||''});
    });
  });
  return out;
}
function baseDe(qid,sid){
  var q=dados()[qid]||{}, st=(q.estudos||[]).find(function(x){ return x&&x.id===sid; });
  if(!st) return null;
  return {qid:qid, sid:sid, st:norm(st), local:localDe(qid), quadra:quadraDe(qid), cultura:culturaDe(st,qid), proposta:((st.protocolo||{}).proposta)||''};
}
function compativeis(base){
  var K=C(); if(!K||!base) return [];
  return K.candidatos(todos(),base);
}

/* Botão no cartão da estatística: só quando há com quem juntar. */
function conjuntaBotaoHtml(qid,sid,study){
  try{
    var K=C(); if(!K||!study) return '';
    if(K.compativel(study,study).ok!==true) return '';
    var n=compativeis(baseDe(qid,sid)).filter(function(c){ return c.ok; }).length;
    if(!n) return '';
    return '<button class="bio-configurar" onclick="abrirAnaliseConjunta('+escH(JSON.stringify(qid))+','+escH(JSON.stringify(sid))+')">Análise conjunta <span>'+
      (n===1?'1 outro ensaio':n+' outros ensaios')+' do mesmo protocolo · efeito de cada local</span></button>';
  }catch(e){ return ''; }
}

function css(){
  if(d.getElementById('cjCss')) return;
  var s=d.createElement('style'); s.id='cjCss';
  s.textContent=
    '.cj-corpo{flex:1;min-height:0;overflow:auto;padding:12px 16px 28px;display:flex;flex-direction:column;gap:12px;max-width:760px;width:100%;box-sizing:border-box;align-self:center}'+
    '.cj-sec{background:#fff;border:1px solid #cfdcd3;border-radius:12px;padding:12px}'+
    '.cj-sec h4{margin:0 0 8px;font-size:.95rem}'+
    '.cj-item{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid #e3ebe5}'+
    '.cj-item:first-of-type{border-top:0}'+
    '.cj-item input{margin-top:3px;width:18px;height:18px;flex:0 0 auto}'+
    '.cj-item .cj-tit{font-weight:650}'+
    '.cj-item .cj-sub{font-size:.85rem;opacity:.8}'+
    '.cj-item.off{opacity:.55}'+
    '.cj-tag{display:inline-block;font-size:.72rem;font-weight:700;padding:1px 7px;border-radius:99px;background:#dcefe3;color:#183f2e;margin-left:6px}'+
    '.cj-sec select{font:inherit;padding:8px;border-radius:8px;border:1px solid #9fb3a7;background:#fff;color:inherit;max-width:100%}'+
    '.cj-linha{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:6px 0}'+
    '.cj-linha .cj-loc{flex:1 1 180px;font-weight:600}'+
    '.cj-msg{font-size:.88rem;line-height:1.4;margin:4px 0}'+
    '.cj-msg.erro{color:#a12a1b;font-weight:600}'+
    '.cj-acoes{display:flex;gap:8px;flex-wrap:wrap}'+
    '.cj-acoes button{font:inherit;padding:10px 16px;border-radius:9px;border:1px solid #183f2e;background:#183f2e;color:#fff;font-weight:650;cursor:pointer}'+
    '.cj-acoes button[disabled]{opacity:.45;cursor:not-allowed}'+
    '.cj-dica{font-size:.82rem;opacity:.8;line-height:1.4}';
  d.head.appendChild(s);
}
function dialogo(titulo){
  var old=d.getElementById('cjDialog'); if(old){ try{ old.close(); }catch(e){} old.remove(); }
  var dlg=d.createElement('dialog'); dlg.id='cjDialog'; dlg.className='ep-photo-dialog';
  var head=d.createElement('div'); head.className='ep-photo-dialog-head';
  var t=d.createElement('strong'); t.textContent=titulo;
  var x=d.createElement('button'); x.type='button'; x.className='con-btn'; x.textContent='Fechar';
  x.onclick=function(){ dlg.close(); };
  head.append(t,x); dlg.appendChild(head);
  dlg.addEventListener('close',function(){ setTimeout(function(){ dlg.remove(); },0); },{once:true});
  d.body.appendChild(dlg);
  return dlg;
}

/* Estado da janela aberta. */
var E=null;

function abrirAnaliseConjunta(qid,sid){
  var K=C(); if(!K){ alert('A análise conjunta não carregou. Atualize o app e tente de novo.'); return; }
  var base=baseDe(qid,sid); if(!base){ alert('Estudo não encontrado.'); return; }
  var cands=compativeis(base);
  E={base:base, cands:cands, marcados:{}, variavel:'', escolha:{}};
  /* Marcados de saída: os compatíveis da mesma proposta comercial; sem
     proposta em comum, todos os compatíveis. Quem abre desmarca o que não for. */
  var comProposta=cands.some(function(c){ return c.ok&&c.mesmaProposta; });
  cands.forEach(function(c){ if(c.ok&&(!comProposta||c.mesmaProposta)) E.marcados[c.qid+'|'+c.sid]=true; });
  css();
  var dlg=dialogo('Análise conjunta · '+(base.st.codigo||base.st.nome||base.st.id));
  var corpo=d.createElement('div'); corpo.className='cj-corpo'; corpo.id='cjCorpo';
  dlg.appendChild(corpo);
  desenhar();
  try{ dlg.showModal(); }catch(e){ dlg.setAttribute('open',''); }
}

function selecionados(){
  if(!E) return [];
  var out=[E.base];
  E.cands.forEach(function(c){ if(c.ok&&E.marcados[c.qid+'|'+c.sid]) out.push(c); });
  return out;
}
function chave(it){ return it.qid+'|'+it.sid; }

function desenhar(){
  var corpo=d.getElementById('cjCorpo'); if(!corpo||!E) return;
  var K=C(), sel=selecionados();
  var vars=K.variaveisComuns(sel.map(function(s){ return s.st; }),nota);
  if(vars.indexOf(E.variavel)<0) E.variavel=vars[0]||'';
  var v=E.variavel, h='';

  /* 1. Locais */
  h+='<div class="cj-sec"><h4>Ensaios que entram</h4>';
  h+='<div class="cj-item"><input type="checkbox" checked disabled><div><div class="cj-tit">'+escH(E.base.st.codigo||E.base.st.nome)+' <span class="cj-tag">este ensaio</span></div>'+
     '<div class="cj-sub">'+escH([E.base.local,E.base.quadra,E.base.cultura].filter(Boolean).join(' · '))+'</div></div></div>';
  var ok=E.cands.filter(function(c){ return c.ok; }), fora=E.cands.filter(function(c){ return !c.ok; });
  ok.forEach(function(c){
    h+='<label class="cj-item"><input type="checkbox" data-cj="'+escH(chave(c))+'"'+(E.marcados[chave(c)]?' checked':'')+'><div><div class="cj-tit">'+escH(c.codigo)+
       (c.mesmaProposta?' <span class="cj-tag">mesma proposta</span>':'')+'</div><div class="cj-sub">'+escH([c.local,c.quadra,c.cultura].filter(Boolean).join(' · '))+'</div></div></label>';
  });
  if(!ok.length) h+='<p class="cj-msg">Nenhum outro ensaio com os mesmos tratamentos, produtos e doses.</p>';
  if(fora.length){
    h+='<details><summary class="cj-dica">'+fora.length+' '+(fora.length===1?'ensaio da mesma cultura não entra':'ensaios da mesma cultura não entram')+'</summary>';
    fora.slice(0,12).forEach(function(c){
      h+='<div class="cj-item off"><input type="checkbox" disabled><div><div class="cj-tit">'+escH(c.codigo)+'</div><div class="cj-sub">'+escH([c.local,c.quadra].filter(Boolean).join(' · '))+' · '+escH(c.motivo)+'</div></div></div>';
    });
    h+='</details>';
  }
  h+='</div>';

  /* 2. Variável */
  h+='<div class="cj-sec"><h4>Variável</h4>';
  if(vars.length) h+='<select id="cjVar">'+vars.map(function(x){ return '<option'+(x===v?' selected':'')+'>'+escH(x)+'</option>'; }).join('')+'</select>';
  else h+='<p class="cj-msg">Nenhuma variável tem nota em todos os ensaios marcados.</p>';
  h+='</div>';

  /* 3. Avaliação de cada local */
  var montagem=null;
  if(v&&sel.length>1){
    var avsBase=K.avaliacoesCom(sel[0].st,v,nota), escB=E.escolha[chave(sel[0])];
    var refB=avsBase.find(function(a){ return a.id===escB; })||avsBase[avsBase.length-1];
    if(refB) E.escolha[chave(sel[0])]=refB.id;
    var posB=avsBase.indexOf(refB);
    h+='<div class="cj-sec"><h4>Avaliação de cada local</h4><div class="cj-dica">Sugerida pelo mesmo momento da avaliação deste ensaio. Confira a data de cada local.</div>';
    var escolhidas=[];
    sel.forEach(function(s,i){
      var avs=i===0?avsBase:K.avaliacoesCom(s.st,v,nota), atual=E.escolha[chave(s)];
      var a=avs.find(function(x){ return x.id===atual; });
      if(!a){ a=i===0?refB:K.escolherPadrao(avs,refB&&refB.momento,posB); if(a) E.escolha[chave(s)]=a.id; }
      escolhidas.push(a);
      h+='<div class="cj-linha"><span class="cj-loc">'+escH(s.st.codigo||s.st.nome)+'<span class="cj-sub"> · '+escH(s.local||s.quadra)+'</span></span>'+
         '<select data-cjav="'+escH(chave(s))+'">'+avs.map(function(x){
           return '<option value="'+escH(x.id)+'"'+(a&&x.id===a.id?' selected':'')+'>'+escH(x.dataBR+(x.momento.rotulo?' · '+x.momento.rotulo:'')+' · '+x.n+' '+(x.n===1?'nota':'notas'))+'</option>';
         }).join('')+'</select></div>';
    });
    h+='</div>';
    montagem=K.montar(sel.map(function(s,i){ return {st:s.st, av:escolhidas[i]&&escolhidas[i].av, local:s.local, quadra:s.quadra, cultura:s.cultura}; }),
      {variavel:v, nota:nota, tipo:tipo, rotuloMomento:(refB&&refB.momento.rotulo)||'Avaliação conjunta'});
  }

  /* 4. Conferência e envio */
  h+='<div class="cj-sec"><h4>Conferência</h4>';
  if(montagem){
    var nv=montagem.aoa.length-1;
    h+='<p class="cj-msg">'+montagem.resumo.length+' locais · '+((E.base.st.tratamentos||[]).filter(function(t){ return t&&t.id; }).length)+' tratamentos · '+nv+' '+(nv===1?'parcela':'parcelas')+' com nota.</p>';
    montagem.erros.forEach(function(m){ h+='<p class="cj-msg erro">'+escH(m)+'</p>'; });
    montagem.avisos.forEach(function(m){ h+='<p class="cj-msg">'+escH(m)+'</p>'; });
  } else if(sel.length<2) h+='<p class="cj-msg erro">Marque pelo menos mais um ensaio.</p>';
  h+='<div class="cj-acoes"><button type="button" id="cjAnalisar"'+(montagem&&montagem.ok?'':' disabled')+'>Analisar na Estatística</button></div>';
  h+='<p class="cj-dica">Modelo misto com local, bloco dentro do local e tratamento × local aleatórios. O resultado traz a média geral de cada tratamento, o teste da interação e as médias e diferenças em cada local. Nada é gravado nos estudos.</p>';
  h+='</div>';

  corpo.innerHTML=h;
  [].forEach.call(corpo.querySelectorAll('input[data-cj]'),function(el){
    el.addEventListener('change',function(){ E.marcados[el.getAttribute('data-cj')]=el.checked; desenhar(); });
  });
  [].forEach.call(corpo.querySelectorAll('select[data-cjav]'),function(el){
    el.addEventListener('change',function(){
      var k=el.getAttribute('data-cjav'); E.escolha[k]=el.value;
      /* Trocar a avaliação deste ensaio re-sugere a dos outros locais. */
      if(k===chave(E.base)) Object.keys(E.escolha).forEach(function(x){ if(x!==k) delete E.escolha[x]; });
      desenhar();
    });
  });
  var vs=corpo.querySelector('#cjVar'); if(vs) vs.addEventListener('change',function(){ E.variavel=vs.value; E.escolha={}; desenhar(); });
  var b=corpo.querySelector('#cjAnalisar'); if(b&&montagem&&montagem.ok) b.addEventListener('click',function(){ enviar(montagem,sel); });
}

function payloadConjunta(m,sel,v){
  var base=sel[0], resp='';
  try{ resp=(typeof _currentUserName==='function'?_currentUserName():'')||(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''; }catch(e){}
  var avB=(base.st.avaliacoes||[]).find(function(a){ return a&&String(a.id||a.data)===E.escolha[chave(base)]; })||{};
  /* Razão n/N chega como porcentagem da parcela: proporção contínua. */
  var t=m.tipo==='razao'?'pct':m.tipo, tipos={}, sentidos={};
  tipos[v]=t;
  try{ sentidos[v]=(typeof _avSentido==='function'?_avSentido(avB,v):'menor')==='maior'; }catch(e){ sentidos[v]=false; }
  var cods=sel.map(function(s){ return s.st.codigo||s.st.nome||s.st.id; });
  return { aoa:m.aoa, modo:'analise', titulo:'Conjunta · '+cods.join(' + '), responsavel:resp, tipo:t,
    local:m.locais.join(', '), quadra:'', delineamento:'dbc', controle:m.controle, tipos:tipos, sentidos:sentidos,
    conjunta:{ variavel:v, estudos:m.resumo.map(function(r){ return {codigo:r.codigo, local:r.local, data:r.data, momento:r.momento, n:r.n}; }) } };
}
function enviar(m,sel){
  var payload=payloadConjunta(m,sel,E.variavel);
  try{ localStorage.setItem('agracta-bioestat-handoff', JSON.stringify(payload)); }
  catch(e){ alert('Não foi possível preparar os dados para a análise.'); return; }
  /* A estatística abre por cima: a janela sai antes (o diálogo modal fica
     na camada do topo e cobriria a análise). */
  var dlg=d.getElementById('cjDialog'); if(dlg){ try{ dlg.close(); }catch(e){} dlg.removeAttribute('open'); dlg.remove(); }
  if(typeof _openBioestatFrame==='function') _openBioestatFrame('analise');
}

w.conjuntaBotaoHtml=conjuntaBotaoHtml;
w.abrirAnaliseConjunta=abrirAnaliseConjunta;
w.__conjunta={todos:todos, baseDe:baseDe, compativeis:compativeis, payloadConjunta:payloadConjunta, estado:function(){ return E; }};
})(typeof window!=='undefined'?window:this, typeof document!=='undefined'?document:null);
