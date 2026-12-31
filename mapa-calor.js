/* mapa-calor.js — mapa de calor das parcelas e gráfico de caixa por tratamento.

   A regra mora em vendor/mapa-calor-core.js (quartis, parcela fora do padrão,
   escala de cor, SVG). Aqui só a tela:

   - abrirMapaCalor(qid, sid): botão "Mapa de calor" no cartão Planejamento da
     ficha do estudo. Escolhe a avaliação e a variável e mostra:
       1. as parcelas coloridas pelo valor, no desenho do croqui posicionado
          (orientado ao norte) ou, sem posição, num esquema por bloco;
       2. o gráfico de caixa de cada tratamento, com cada parcela como ponto;
       3. a lista das parcelas fora do padrão do próprio tratamento, com o
          botão para abrir a parcela.
     Só lê. Usa a mesma nota que vai para a análise (_avNota): parcela perdida
     e variável que não se avalia ficam sem nota, não viram zero.

   A ideia é a vista rápida no celular, no próprio campo, antes de sair da
   área: uma nota digitada errada ou uma mancha num canto do ensaio aparecem
   aqui na hora, quando ainda dá para conferir a parcela. */
(function(w){
'use strict';
var d=w.document;

function C(){ return w.MapaCalorCore; }
function escH(x){ return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function toast(msg){ try{ if(typeof w._stxToast==='function') w._stxToast(msg); }catch(e){} }
function estudoDe(qid,sid){
  try{ var q=(typeof data!=='undefined'&&data)?data[qid]:null; return ((q&&q.estudos)||[]).find(function(s){ return s&&s.id===sid; })||null; }catch(e){ return null; }
}
function copia(st){ return JSON.parse(JSON.stringify(st)); }
function dataBR(iso){ try{ return (typeof isoToBR==='function'&&isoToBR(iso))||iso||''; }catch(e){ return iso||''; } }
function avaliacoes(st){
  return (st.avaliacoes||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||''))||String(a.hora||'').localeCompare(String(b.hora||'')); });
}
function esquema(st,av){ try{ return w.AvaliacaoCore?w.AvaliacaoCore.esquema(st,av):av; }catch(e){ return av; } }
function nota(av,row,v,st){
  try{ if(typeof _avNota==='function') return _avNota(av,row,v,st); }catch(e){}
  var m=(av&&av.notas)||{}, x=(m[row.key]||{})[v];
  if((x==null||x==='')&&row.rep===1) x=(m[row.tratId]||{})[v];
  return x==null?'':x;
}
function linhas(st){ try{ return _avRowsForStudy(copia(st),true)||[]; }catch(e){ return []; } }
/* Variáveis com pelo menos um número nesta avaliação. */
function variaveisNumericas(st,av,rows){
  var e=esquema(st,av), vs=(e&&e.variaveis)||[];
  return vs.filter(function(v){ return rows.some(function(r){ return C().numero(nota(e,r,v,st))!==null; }); });
}
function rotuloAv(av,i){
  var m=''; try{ var mm=typeof avMomento==='function'?avMomento(av,null):null; if(mm&&mm.explicito) m=mm.rotulo; }catch(e){}
  return 'Avaliação '+(i+1)+' · '+(dataBR(av.data)||'sem data')+(m?' · '+m:'');
}
function codigo(r){ return (r.parcela!=null&&String(r.parcela)!=='')?String(r.parcela):String(r.campo||r.label||r.key); }

/* As células do mapa: o croqui posicionado, girado para o norte; sem posição,
   um esquema por bloco (uma linha por bloco, na ordem de caminhada). */
function celulas(st,rows,valores,foraKeys){
  var porKey={}; rows.forEach(function(r){ porKey[r.key]=r; });
  var g=null;
  try{ g=(w.AgractaParcelas&&w.AgractaParcelas.layout)?w.AgractaParcelas.layout(st):null; }catch(e){ g=null; }
  if(g&&g.parcelas&&g.parcelas.length&&g.pos&&w.CroquiCore){
    var ang=g.pos.ang||0, ca=Math.cos(ang), sa=Math.sin(ang);
    var forma=w.CroquiCore.formaLocal||function(p){ return [[[p.x,p.y],[p.x+p.w,p.y],[p.x+p.w,p.y+p.h],[p.x,p.y+p.h]]]; };
    return {posicionado:true, celulas:g.parcelas.map(function(p){
      var r=porKey[p.key]||p.row||{};
      return {key:p.key, rotulo:codigo(r), trat:r.tratId, valor:valores[p.key], fora:!!foraKeys[p.key],
        aneis:forma(p).map(function(a){ return a.map(function(v){ return [v[0]*ca-v[1]*sa, v[0]*sa+v[1]*ca]; }); })};
    })};
  }
  var blocos=[], col={};
  return {posicionado:false, celulas:rows.map(function(r){
    var b=String(r.repLabel||r.rep);
    if(blocos.indexOf(b)<0){ blocos.push(b); col[b]=0; }
    var x=col[b]++, y=-blocos.indexOf(b)*1.25;
    return {key:r.key, rotulo:codigo(r), trat:r.tratId, valor:valores[r.key], fora:!!foraKeys[r.key],
      aneis:[[[x*1.1,y],[x*1.1+1,y],[x*1.1+1,y+1],[x*1.1,y+1]]]};
  }), blocos:blocos};
}

function css(){
  if(d.getElementById('mcUiCss')) return;
  var s=d.createElement('style'); s.id='mcUiCss';
  s.textContent=
    '.mc-corpo{flex:1;min-height:0;overflow:auto;padding:14px 16px 24px;display:flex;flex-direction:column;gap:12px}'+
    '.mc-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px 14px}'+
    '.mc-form label{display:flex;flex-direction:column;gap:4px;font-size:.86rem;font-weight:600}'+
    '.mc-form label.mc-chk{flex-direction:row;align-items:center;gap:8px;font-weight:500}'+
    '.mc-form select{font:inherit;padding:8px;border-radius:8px;border:1px solid #9fb3a7;background:#fff;color:#15181a}'+
    '.mc-painel{background:#fff;color:#15181a;border-radius:12px;padding:10px;overflow:auto;border:1px solid #d8dad5}'+
    '.mc-painel h3{font-size:.95rem;margin:0 0 6px}'+
    '.mc-meta{font-size:.84rem;color:#4b5352;margin:0 0 6px}'+
    '.mc-svg .mc-cel{cursor:pointer}.mc-svg .mc-cel:focus{outline:none}.mc-svg .mc-cel:focus polygon,.mc-svg .mc-cel.mc-sel polygon{stroke:#e8a400;stroke-width:4}'+
    '.mc-info{min-height:1.4em;font-size:.9rem;margin:6px 0 0}'+
    '.mc-fora-lista{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}'+
    '.mc-fora-lista li{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:.9rem}'+
    '.mc-fora-lista button,.mc-info button{font:inherit;font-size:.85rem;padding:5px 10px;border-radius:8px;border:1px solid #183f2e;background:#fff;color:#183f2e;font-weight:600}'+
    '.mc-tab{border-collapse:collapse;font-size:.84rem;width:100%}.mc-tab th,.mc-tab td{border-bottom:1px solid #e3e5e1;padding:4px 6px;text-align:right}.mc-tab th:first-child,.mc-tab td:first-child{text-align:left}'+
    '.mc-vazio{font-size:.95rem;padding:10px 2px}';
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

function abrirMapaCalor(qid,sid){
  if(!C()){ alert('O mapa de calor não carregou. Atualize o app e tente de novo.'); return; }
  var st=estudoDe(qid,sid); if(!st){ toast('Estudo não encontrado.'); return; }
  var rows=linhas(st).map(function(r){ return Object.assign({},r); }); if(!rows.length){ toast('Cadastre os tratamentos e as repetições do estudo.'); return; }
  var _projNomes=null, _projErro=false;
  try{
    if(w.agConhecimento&&w.agConhecimento.projetar){
      var _pj=w.agConhecimento.projetar(qid,st,(typeof data!=='undefined'&&data)?data[qid]:null);
      if(_pj&&Array.isArray(_pj.tratamentos)){ _projNomes={}; _pj.tratamentos.forEach(function(pt){ if(pt&&pt.id) _projNomes[pt.id]=pt.produto||''; }); }
    }
  }catch(e){ _projErro=true; }
  rows.forEach(function(r){
    try{
      var t=(st.tratamentos||[]).find(function(x){ return x&&x.id===r.tratId; });
      if(_projNomes&&Object.prototype.hasOwnProperty.call(_projNomes,r.tratId)) r.produto=_projNomes[r.tratId];
      else if(t&&typeof tratExportado==='function') r.produto=tratExportado(st,t).nome;
      else if(_projErro) r.produto=r.tratId||'';
    }catch(e){ if(_projErro) r.produto=r.tratId||''; }
  });
  var avs=avaliacoes(st).filter(function(a){ return variaveisNumericas(st,a,rows).length; });
  css();
  var dlg=dialogo('mcDialog','Mapa de calor · '+(st.codigo||st.nome||st.id));
  var corpo=d.createElement('div'); corpo.className='mc-corpo';
  dlg.appendChild(corpo);
  if(!avs.length){
    corpo.innerHTML='<p class="mc-vazio">Ainda não há avaliação com notas neste estudo. O mapa aparece assim que a primeira avaliação tiver números.</p>';
    dlg.showModal(); return;
  }
  var todasAvs=avaliacoes(st);
  corpo.innerHTML=
    '<div class="mc-form">'+
      '<label>Avaliação<select id="mcAv">'+avs.map(function(a){ return '<option value="'+escH(a.id)+'">'+escH(rotuloAv(a,todasAvs.indexOf(a)))+'</option>'; }).join('')+'</select></label>'+
      '<label>Variável<select id="mcVar"></select></label>'+
    '</div>'+
    '<div class="mc-painel"><h3>Parcelas no campo</h3><p class="mc-meta" id="mcMeta"></p><div id="mcMapa"></div><div id="mcLeg"></div><div class="mc-info" id="mcInfo" role="status" aria-live="polite">Toque numa parcela para ver o valor.</div></div>'+
    '<div class="mc-painel"><h3>Fora do padrão do tratamento</h3><div id="mcFora"></div></div>'+
    '<div class="mc-painel"><h3>Por tratamento</h3><div id="mcCaixas"></div>'+
      '<details><summary>Ver tabela</summary><div id="mcTabela"></div></details></div>';
  var $=function(id){ return corpo.querySelector('#'+id); };
  $('mcAv').value=avs[avs.length-1].id;
  var estado=null;

  function av(){ var id=$('mcAv').value; return avs.find(function(a){ return a.id===id; }); }
  function preencherVars(){
    var vs=variaveisNumericas(st,av(),rows), atual=$('mcVar').value;
    $('mcVar').innerHTML=vs.map(function(v){ return '<option value="'+escH(v)+'">'+escH(v)+'</option>'; }).join('');
    if(vs.indexOf(atual)>=0) $('mcVar').value=atual;
  }
  function desenhar(){
    var a=esquema(st,av()), v=$('mcVar').value, valores={};
    var lins=rows.map(function(r){ var x=C().numero(nota(a,r,v,st)); valores[r.key]=x; return {key:r.key, tratId:r.tratId, rep:r.rep, valor:x}; });
    var res=C().analisar(lins,(st.tratamentos||[]).map(function(t){ return t.id; }));
    var fk={}; res.fora.forEach(function(f){ fk[f.key]=1; });
    var es=C().escala(res.geral.min,res.geral.max);
    var cel=celulas(st,rows,valores,fk);
    estado={res:res, rows:rows, valores:valores, v:v};
    $('mcMapa').innerHTML=C().svgMapa(cel.celulas,es,{norte:cel.posicionado, titulo:'Mapa de calor de '+v});
    $('mcLeg').innerHTML=C().svgLegenda(es,'');
    var nVaz=res.vazias.length;
    $('mcMeta').textContent=(cel.posicionado?'Desenho do croqui no mapa, norte para cima.':'Esquema por bloco, sem escala: uma linha por bloco, na ordem de caminhada. Posicione o croqui no mapa para ver o desenho real.')+
      ' Azul claro é pouco, azul escuro é muito.'+(nVaz?' '+nVaz+' parcela'+(nVaz===1?'':'s')+' sem nota (cinza tracejado).':'');
    $('mcInfo').textContent='Toque numa parcela para ver o valor.';
    if(res.fora.length){
      $('mcFora').innerHTML='<ul class="mc-fora-lista">'+res.fora.map(function(f){
        var r=rows.find(function(x){ return x.key===f.key; })||{};
        return '<li><span><b>'+escH(codigo(r))+'</b> ('+escH(f.tratId)+', bloco '+escH(r.repLabel||r.rep)+'): '+escH(C().fmt(f.valor))+', '+(f.lado==='acima'?'bem acima':'bem abaixo')+' da mediana do tratamento ('+escH(C().fmt(f.mediana))+')</span>'+
          '<button type="button" data-mc-abrir="'+escH(f.key)+'">Ver parcela</button></li>';
      }).join('')+'</ul><p class="mc-meta">Critério: além de 1,5 vez a distância entre os quartis das repetições do mesmo tratamento. Confira a nota e a parcela antes de corrigir qualquer coisa.</p>';
    }else{
      $('mcFora').innerHTML='<p class="mc-meta">Nenhuma parcela fora do padrão do seu tratamento.'+
        (res.semRegra.length?' Com menos de 4 repetições com nota ('+escH(res.semRegra.join(', '))+') o critério não se aplica; olhe o mapa.':'')+'</p>';
    }
    var larg=Math.min(620,Math.max(300,(corpo.clientWidth||360)-44));
    $('mcCaixas').innerHTML=C().svgCaixas(res,{largura:larg, titulo:'Distribuição de '+v+' por tratamento'})+
      '<p class="mc-meta">Caixa: do 1º ao 3º quartil. Traço escuro: mediana. Pontos: cada parcela; anel vermelho: fora do padrão.</p>';
    $('mcTabela').innerHTML='<table class="mc-tab"><thead><tr><th>Tratamento</th><th>n</th><th>Média</th><th>Mediana</th><th>Mín.</th><th>Máx.</th></tr></thead><tbody>'+
      res.caixas.map(function(c){ var r=c.resumo; return '<tr><td>'+escH(c.tratId)+'</td><td>'+r.n+'</td><td>'+escH(C().fmt(r.media))+'</td><td>'+escH(C().fmt(r.mediana))+'</td><td>'+escH(C().fmt(r.min))+'</td><td>'+escH(C().fmt(r.max))+'</td></tr>'; }).join('')+
      '</tbody></table>';
  }
  function abrirParcela(key){
    if(!w.AgractaParcelas||!w.AgractaParcelas.open){ toast('O croqui das parcelas não carregou.'); return; }
    dlg.close(); w.AgractaParcelas.open(qid,sid,key);
  }
  function mostrar(key){
    if(!estado) return;
    var r=rows.find(function(x){ return x.key===key; }); if(!r) return;
    corpo.querySelectorAll('.mc-cel.mc-sel').forEach(function(el){ el.classList.remove('mc-sel'); });
    var el=corpo.querySelector('.mc-cel[data-mc-key="'+(w.CSS&&CSS.escape?CSS.escape(key):key)+'"]'); if(el) el.classList.add('mc-sel');
    var x=estado.valores[key], f=estado.res.fora.some(function(o){ return o.key===key; });
    $('mcInfo').innerHTML='<b>'+escH(codigo(r))+'</b> · '+escH(r.tratId)+(r.produto?' · '+escH(r.produto):'')+' · bloco '+escH(r.repLabel||r.rep)+' · '+escH(estado.v)+': <b>'+(x==null?'sem nota':escH(C().fmt(x)))+'</b>'+(f?' · fora do padrão':'')+
      ' <button type="button" data-mc-abrir="'+escH(key)+'">Ver parcela</button>';
  }
  corpo.addEventListener('click',function(ev){
    var b=ev.target.closest&&ev.target.closest('[data-mc-abrir]'); if(b){ abrirParcela(b.getAttribute('data-mc-abrir')); return; }
    var c=ev.target.closest&&ev.target.closest('[data-mc-key]'); if(c&&c.closest('.mc-svg')) mostrar(c.getAttribute('data-mc-key'));
  });
  corpo.addEventListener('keydown',function(ev){
    if(ev.key!=='Enter'&&ev.key!==' ') return;
    var c=ev.target.closest&&ev.target.closest('.mc-cel'); if(c){ ev.preventDefault(); mostrar(c.getAttribute('data-mc-key')); }
  });
  $('mcAv').onchange=function(){ preencherVars(); desenhar(); };
  $('mcVar').onchange=desenhar;
  preencherVars();
  dlg.showModal();
  desenhar();
}

w.abrirMapaCalor=abrirMapaCalor;
w.AgractaMapaCalor={celulas:celulas, variaveisNumericas:variaveisNumericas};
})(window);
