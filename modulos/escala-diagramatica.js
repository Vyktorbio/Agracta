/* ESCALA DIAGRAMÁTICA NA GRADE DE AVALIAÇÃO
 *
 * Pedido de uso (12/2026): mostrar a imagem da escala diagramática na hora de
 * dar a nota, para os avaliadores darem notas mais parecidas entre si. A
 * estimativa visual de severidade é a leitura mais sujeita a diferença entre
 * pessoas; ter as figuras de referência ao lado do campo é o que as escalas
 * diagramáticas existem para fazer.
 *
 * O QUE ESTE MÓDULO FAZ
 *   - guarda um catálogo pequeno de escalas publicadas, só com NÍVEIS conferidos
 *     no artigo original (os números são da literatura, com a referência);
 *   - desenha cada nível: um folíolo com lesões que cobrem EXATAMENTE aquela
 *     fração da área (a cobertura é medida numa grade de pontos enquanto se
 *     desenha, e o desenho para quando chega ao nível). Os desenhos são do
 *     Agracta, não cópia das figuras dos artigos;
 *   - aceita escala própria do protocolo (níveis em %, referência em texto);
 *   - mostra a faixa de figuras na grade e na ficha da parcela, e deixa escolher
 *     a escala da coluna. A escolha fica em varcfg[v].diagramatica, então passa
 *     para as avaliações seguintes como o resto da configuração da coluna.
 *
 * A escala é REFERÊNCIA de estimativa: a nota continua sendo o % que a pessoa
 * estima, e pode cair entre dois níveis. Nada aqui muda valor lançado.
 */
(function(root){
'use strict';

var ESCALAS={
  godoy2006:{
    id:'godoy2006',
    nome:'Ferrugem-asiática da soja',
    orgao:'folíolo de soja',
    niveis:[0.6,2,7,18,42,78.5],
    estilo:'pontos',
    curto:'Godoy et al. (2006)',
    ref:'Godoy, C. V.; Koga, L. J.; Canteri, M. G. Diagrammatic scale for assessment of soybean rust severity. Fitopatologia Brasileira, v. 31, n. 1, p. 63–68, 2006. doi:10.1590/S0100-41582006000100011'
  },
  lavilla2022:{
    id:'lavilla2022',
    nome:'Crestamento foliar de Cercospora na soja',
    orgao:'folíolo de soja',
    niveis:[1,4.5,17.5,50,82.2,95,99],
    estilo:'manchas',
    curto:'Lavilla et al. (2022)',
    ref:'Lavilla, M.; Ivancovich, A.; Díaz-Paleo, A. Diagrammatic scale for assessment the severity of Cercospora leaf blight on soybean (Glycine max) leaflets. Agronomía Mesoamericana, v. 33, n. 1, 43338, 2022. doi:10.15517/am.v33i1.43338'
  }
};
var ESTILOS={pontos:'Pontos pequenos (pústulas, como ferrugem)', manchas:'Manchas maiores (crestamento, mancha foliar)'};

/* ---------- números ---------- */
  function num(x){
  if(typeof x==='number') return x;
  var s=String(x==null?'':x).trim().replace('%','').replace(',','.');
  return s===''?NaN:Number(s);
}
/* Níveis válidos: entre 0 e 100 (sem o 0 e sem passar de 100), crescentes, sem repetir. */
  function niveisLimpos(lista){
  var out=[];
  (Array.isArray(lista)?lista:String(lista||'').split(/[\s;\n]+|,(?=\s)/)).forEach(function(x){
    var n=num(x); if(isFinite(n)&&n>0&&n<=100&&out.indexOf(n)<0) out.push(n);
  });
  return out.sort(function(a,b){return a-b;});
}
  function fmtPct(n){
  var r=Math.round(n*10)/10;
  return String(r).replace('.',',')+'%';
}

/* A escala de uma coluna, do varcfg. Aceita o id (texto) ou o objeto gravado. */
  function daConfig(cfg){
  var d=cfg&&cfg.diagramatica; if(!d) return null;
  if(typeof d==='string') d={id:d};
  if(ESCALAS[d.id]) return ESCALAS[d.id];
  if(d.id==='personalizada'){
    var nv=niveisLimpos(d.niveis);
    if(!nv.length) return null;
    return {id:'personalizada', nome:String(d.nome||'Escala do protocolo'), orgao:'folha',
            niveis:nv, estilo:(ESTILOS[d.estilo]?d.estilo:'pontos'),
            curto:String(d.ref||'').trim()?String(d.ref).trim():'escala declarada no protocolo',
            ref:String(d.ref||'').trim()};
  }
  return null;
}

/* ---------- desenho ---------- */
/* Folíolo no viewBox 0 0 100 150: ponta em y=6, base em y=134, pecíolo até 146.
   Meia-largura pela posição t (0 ponta, 1 base): mais largo um pouco abaixo do
   meio, como o folíolo de soja. */
var TOPO=6, BASE=134, CX=50, MEIA=40, PASSO=0.5;
  function meiaLargura(t){
  if(t<=0||t>=1) return 0;
  return MEIA*Math.pow(Math.sin(Math.PI*Math.pow(t,1.25)),0.9);
}
  function dentro(x,y){
  var t=(y-TOPO)/(BASE-TOPO);
  return Math.abs(x-CX)<meiaLargura(t);
}
var _mascara=null;
  function mascara(){
  if(_mascara) return _mascara;
  var nx=Math.round(100/PASSO), ny=Math.round((BASE-TOPO)/PASSO), pts=[], idx=new Int32Array(nx*ny);
  for(var j=0;j<ny;j++) for(var i=0;i<nx;i++){
    var x=(i+0.5)*PASSO, y=TOPO+(j+0.5)*PASSO;
    if(dentro(x,y)){ idx[j*nx+i]=pts.length+1; pts.push(j*nx+i); } else idx[j*nx+i]=0;
  }
  _mascara={nx:nx, ny:ny, pts:pts, idx:idx, total:pts.length};
  return _mascara;
}
  function contorno(){
  var dir=[], esq=[];
  for(var k=0;k<=60;k++){
    var t=k/60, y=TOPO+t*(BASE-TOPO), w=meiaLargura(t);
    dir.push((CX+w).toFixed(1)+' '+y.toFixed(1));
    esq.unshift((CX-w).toFixed(1)+' '+y.toFixed(1));
  }
  return 'M'+dir.join(' L')+' L'+esq.join(' L')+' Z';
}
  function rng(semente){
  var h=1779033703^semente.length;
  for(var i=0;i<semente.length;i++){ h=Math.imul(h^semente.charCodeAt(i),3432918353); h=h<<13|h>>>19; }
  var a=h>>>0;
  return function(){ a|=0; a=a+0x6D2B79F5|0; var t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
}
/* Lesões para um nível: círculos sorteados (semente fixa: a mesma figura sempre),
   até a fração coberta chegar ao alvo. O centro de cada nova lesão sai de um
   ponto ainda verde da folha, para a cobertura subir sem desperdício. O último
   círculo encolhe se passaria do alvo. Devolve {lesoes, cobertura}. */
var _cache={};
  function lesoes(pct, estilo, semente){
  var chave=estilo+'|'+pct+'|'+semente;
  if(_cache[chave]) return _cache[chave];
  var m=mascara(), alvo=pct/100, tol=Math.max(0.0005, alvo*0.005);
  var coberto=new Uint8Array(m.nx*m.ny), n=0, out=[], r=rng(chave);
  var verdes=m.pts.slice();
  var rBase=(estilo==='manchas')?(2.4+8*Math.sqrt(alvo)):(0.9+3*Math.sqrt(alvo));
  function ganho(cx,cy,rr,marcar){
    var g=0, i0=Math.max(0,Math.floor((cx-rr)/PASSO)), i1=Math.min(m.nx-1,Math.ceil((cx+rr)/PASSO)),
        j0=Math.max(0,Math.floor((cy-rr-TOPO)/PASSO)), j1=Math.min(m.ny-1,Math.ceil((cy+rr-TOPO)/PASSO)), r2=rr*rr;
    for(var j=j0;j<=j1;j++) for(var i=i0;i<=i1;i++){
      var p=j*m.nx+i; if(!m.idx[p]||coberto[p]) continue;
      var dx=(i+0.5)*PASSO-cx, dy=TOPO+(j+0.5)*PASSO-cy;
      if(dx*dx+dy*dy<=r2){ g++; if(marcar) coberto[p]=1; }
    }
    return g;
  }
  var voltas=0;
  while(n/m.total<alvo-tol && voltas<20000){
    voltas++;
    /* um ponto verde ao acaso (a lista é podada aos poucos) */
    var k=Math.floor(r()*verdes.length), p=verdes[k];
    if(coberto[p]){ verdes[k]=verdes[verdes.length-1]; verdes.pop(); if(!verdes.length) break; continue; }
    var cx=((p%m.nx)+0.5)*PASSO, cy=TOPO+(Math.floor(p/m.nx)+0.5)*PASSO;
    var rr=rBase*(0.65+0.7*r());
    var falta=(alvo*m.total)-n, g=ganho(cx,cy,rr,false);
    var tentativas=0;
    while(g>falta+tol*m.total && tentativas<12){ rr*=0.8; g=ganho(cx,cy,rr,false); tentativas++; }
    if(g<=0) continue;
    n+=ganho(cx,cy,rr,true);
    out.push([cx, cy, rr]);
    /* mancha: às vezes uma segunda lesão encostada, para o contorno não ser só redondo */
    if(estilo==='manchas' && r()<0.5 && n/m.total<alvo-tol){
      var ang=r()*Math.PI*2, cx2=cx+Math.cos(ang)*rr*0.9, cy2=cy+Math.sin(ang)*rr*0.9, rr2=rr*(0.5+0.4*r());
      if(dentro(cx2,cy2)){
      falta=(alvo*m.total)-n; var g2=ganho(cx2,cy2,rr2,false); tentativas=0;
      while(g2>falta+tol*m.total && tentativas<12){ rr2*=0.8; g2=ganho(cx2,cy2,rr2,false); tentativas++; }
      if(g2>0){ n+=ganho(cx2,cy2,rr2,true); out.push([cx2, cy2, rr2]); }
      }
    }
  }
  var res={lesoes:out, cobertura:100*n/m.total};
  _cache[chave]=res;
  return res;
}
var _seq=0;
var CORES={pontos:'#6b3f1f', manchas:'#6e3b4e'};
  function svgNivel(pct, estilo, semente, larg){
  var d=lesoes(pct, estilo, semente), id='avdg'+(++_seq), c=contorno();
  var cor=CORES[estilo]||CORES.pontos;
  var nerv='M50 '+TOPO+' L50 146';
  for(var k=1;k<=6;k++){
    var y=TOPO+(BASE-TOPO)*(0.12+k*0.12), t=(y-TOPO)/(BASE-TOPO), w=meiaLargura(t)*0.82;
    nerv+=' M50 '+(y+6).toFixed(1)+' L'+(50+w).toFixed(1)+' '+(y-4).toFixed(1)+' M50 '+(y+6).toFixed(1)+' L'+(50-w).toFixed(1)+' '+(y-4).toFixed(1);
  }
  var circ=d.lesoes.map(function(l){ return '<circle cx="'+(Math.round(l[0]*10)/10)+'" cy="'+(Math.round(l[1]*10)/10)+'" r="'+(Math.round(l[2]*100)/100)+'"/>'; }).join('');
  return '<svg viewBox="0 0 100 150" width="'+(larg||64)+'" role="img" aria-label="Folha com '+fmtPct(pct)+' de área doente" xmlns="http://www.w3.org/2000/svg">'+
    '<defs><clipPath id="'+id+'"><path d="'+c+'"/></clipPath></defs>'+
    '<path d="'+c+'" fill="#5d9b3c" stroke="#38611f" stroke-width="1.2"/>'+
    '<path d="'+nerv+'" stroke="#477a2b" stroke-width="0.9" fill="none"/>'+
    '<g clip-path="url(#'+id+')" fill="'+cor+'">'+circ+'</g>'+
    '</svg>';
}

var api={ESCALAS:ESCALAS, ESTILOS:ESTILOS, daConfig:daConfig, niveisLimpos:niveisLimpos, fmtPct:fmtPct,
         lesoes:lesoes, svgNivel:svgNivel, dentro:dentro, mascara:mascara};
if(typeof module==='object'&&module.exports) module.exports=api;
root.EscalaDiagramatica=api;
})(typeof globalThis!=='undefined'?globalThis:this);

/* ===================== TELA (grade de avaliação) ===================== */
(function(w){
'use strict';
if(typeof document==='undefined') return;
var ED=w.EscalaDiagramatica;
var _fechados={};   /* painéis que a pessoa recolheu nesta sessão: o re-render não reabre */

  function h(s){ return (typeof w.esc==='function')?w.esc(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function cfgBruto(src,v){ return (src&&src.varcfg&&src.varcfg[v])||{}; }
  function tipo(src,v){ return (typeof w._avTipo==='function')?w._avTipo(src,v):((src&&src.tipos&&src.tipos[v])||'pct'); }
  function travada(){ var fs=document.getElementById('avFs'); return !!(fs&&fs.disabled); }
  function jsArg(v){ return h(String(v).replace(/\\/g,'\\\\').replace(/'/g,"\\'")); }
/* Coluna em que uma escala diagramática faz sentido: % estimado ou nota de classe. */
  function cabe(src,v){
  /* Desfolha é % do dossel da parcela, não sintoma na folha: figura de folíolo
     com lesões não serve de referência para ela (Victor, 21/12). */
  if(/desfolh/i.test(String(v||''))) return false;
  var t=tipo(src,v);
  if(t!=='pct'&&t!=='escala') return false;
  if(typeof w._avEhFormula==='function'&&w._avEhFormula(src,v)) return false;
  return true;
}
/* Sugere a escolha só onde o nome é de doença/severidade: não poluir altura, estande… */
  function sugere(v){ return /severidade|ferrugem|mancha|les[aã]o|doen[cç]a|o[ií]dio|antracnose|cercospor|crestamento|ramul[aá]ria/i.test(String(v||'')); }

  function css(){
  if(document.getElementById('avDiagCss')) return;
  var s=document.createElement('style'); s.id='avDiagCss';
  s.textContent='.av-diag{margin:8px 0;border:1px solid var(--gp-line,#2b332e);border-radius:12px;padding:8px 10px;background:var(--gp-s2,transparent)}'+
  '.av-diag>summary{cursor:pointer;font-size:13px;line-height:1.35}.av-diag>summary small{opacity:.75}'+
  '.av-diag-strip{display:flex;gap:8px;overflow-x:auto;padding:8px 2px 4px;-webkit-overflow-scrolling:touch}'+
  '.av-diag-fig{margin:0;flex:0 0 auto;text-align:center;background:#f4f1e6;border-radius:8px;padding:5px 5px 3px}'+
  '.av-diag-fig figcaption{font-size:13px;font-weight:700;color:#1f2a22;margin-top:2px;white-space:nowrap}'+
  '.av-diag-fig figcaption small{display:block;font-weight:500;font-size:10px;color:#4a5550}'+
  '.av-diag-ref{font-size:11px;opacity:.8;margin:4px 0 0;overflow-wrap:anywhere}'+
  '.av-diag-acoes{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}.av-diag-acoes button,.av-diag-oferta button{font:inherit;font-size:12px;padding:6px 10px;border-radius:8px;border:1px solid var(--gp-line,#3a443e);background:transparent;color:inherit;cursor:pointer}'+
  '.av-diag-oferta{margin:6px 0;font-size:12px;opacity:.9}'+
  '.av-diag-mini .av-diag-fig{padding:3px 3px 2px}.av-diag-mini .av-diag-fig figcaption{font-size:12px}.av-diag-mini-t{font-size:11px;opacity:.8;margin-top:6px}'+
  '#avDiagDlg{max-width:min(520px,94vw);border-radius:14px;border:1px solid #bbb;padding:18px;background:#fff;color:#202428;font:15px system-ui}#avDiagDlg::backdrop{background:#0008}'+
  '#avDiagDlg label{display:flex;flex-direction:column;gap:4px;margin:10px 0;font-size:14px}#avDiagDlg select,#avDiagDlg input,#avDiagDlg textarea{font:inherit;padding:8px;border:1px solid #aaa;border-radius:6px;color:#202428;background:#fff}'+
  '#avDiagDlg .av-diag-btns{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}#avDiagDlg .av-diag-btns button{padding:9px 14px;border-radius:7px;border:0;background:#202428;color:#fff;cursor:pointer}#avDiagDlg .av-diag-btns button.sec{background:#e4e6e8;color:#202428}'+
  '#avDiagDlg p{font-size:12px;color:#4a5157;margin:6px 0}#avDiagErro{color:#a22222}';
  document.head.appendChild(s);
}

/* Rótulo do nível. Coluna de NOTA com tantos níveis quantas notas acima da
   mínima: cada figura é uma nota (mínima = sem sintoma). */
  function rotulos(src,v,esc){
  var t=tipo(src,v), c=(typeof w._avCfg==='function')?w._avCfg(src,v):{escalaMin:0,escalaMax:4};
  var porNota=(t==='escala' && esc.niveis.length===(c.escalaMax-(c.escalaMin||0)));
  return esc.niveis.map(function(p,i){
    return porNota?{t:'nota '+((c.escalaMin||0)+i+1), s:ED.fmtPct(p)}:{t:ED.fmtPct(p), s:''};
  });
}
  function faixa(src,v,esc,larg){
  var rs=rotulos(src,v,esc);
  return '<div class="av-diag-strip">'+esc.niveis.map(function(p,i){
    return '<figure class="av-diag-fig">'+ED.svgNivel(p,esc.estilo,esc.id,larg)+'<figcaption>'+h(rs[i].t)+(rs[i].s?'<small>'+h(rs[i].s)+'</small>':'')+'</figcaption></figure>';
  }).join('')+'</div>';
}

/* Painel da grade: uma escala por coluna configurada; nas colunas de doença sem
   escala, um botão para escolher. */
w.avDiagramaticaHtml=function(src,vs){
  if(!src||!ED) return '';
  css();
  var out='', ofertas=[], trav=travada();
  (vs||[]).forEach(function(v){
    if(!cabe(src,v)) return;
    var esc=ED.daConfig(cfgBruto(src,v));
    if(!esc){ if(sugere(v)&&!trav) ofertas.push(v); return; }
    out+='<details class="av-diag" data-diag-var="'+h(v)+'"'+(_fechados[v]?'':' open')+' ontoggle="avDiagToggle(this)">'+
      '<summary><b>Escala diagramática</b> · '+h(v)+' <small>— '+h(esc.nome)+(esc.id!=='personalizada'?', '+h(esc.curto):'')+'</small></summary>'+
      faixa(src,v,esc,58)+
      '<p class="av-diag-ref">Compare a folha com as figuras e estime o valor: os níveis são referência e a nota pode cair entre eles. '+
      (esc.ref?'Níveis: '+h(esc.ref)+'. ':'')+'Figuras desenhadas pelo Agracta com a área doente de cada nível.</p>'+
      (trav?'':'<div class="av-diag-acoes"><button type="button" onclick="avDiagEscolher(\''+jsArg(v)+'\')">Trocar escala</button></div>')+
      '</details>';
  });
  if(ofertas.length) out+='<div class="av-diag-oferta">'+ofertas.map(function(v){
    return '<button type="button" onclick="avDiagEscolher(\''+jsArg(v)+'\')">Mostrar escala diagramática · '+h(v)+'</button>';
  }).join(' ')+'</div>';
  return out;
};
/* Faixa pequena para a ficha da parcela: as figuras ao lado de onde se lança. */
w.avDiagramaticaFaixa=function(src,v){
  if(!src||!ED||!cabe(src,v)) return '';
  var esc=ED.daConfig(cfgBruto(src,v)); if(!esc) return '';
  css();
  return '<div class="av-diag-mini"><div class="av-diag-mini-t">Escala diagramática · '+h(v)+'</div>'+faixa(src,v,esc,40)+'</div>';
};
w.avDiagToggle=function(el){
  var v=el&&el.getAttribute('data-diag-var'); if(v==null) return;
  if(el.open) delete _fechados[v]; else _fechados[v]=true;
};

/* Escolher a escala da coluna. Grava em varcfg[v].diagramatica da avaliação
   aberta; as avaliações seguintes herdam com o resto da configuração. */
w.avDiagEscolher=function(v){
  if(travada()){ if(typeof w._stxToast==='function') w._stxToast('Avaliação travada. Destrave para editar.'); return; }
  var g=w._avGrid; if(!g) return;
  css();
  var atual=cfgBruto(g,v).diagramatica||null; if(typeof atual==='string') atual={id:atual};
  var d=document.getElementById('avDiagDlg');
  if(!d){ d=document.createElement('dialog'); d.id='avDiagDlg'; document.body.appendChild(d); }
  var sel=(atual&&atual.id)||'';
  var ops='<option value="">Nenhuma</option>'+Object.keys(ED.ESCALAS).map(function(k){
    var e=ED.ESCALAS[k]; return '<option value="'+k+'"'+(sel===k?' selected':'')+'>'+h(e.nome+' — '+e.curto+' ('+e.niveis.map(ED.fmtPct).join(' · ')+')')+'</option>';
  }).join('')+'<option value="personalizada"'+(sel==='personalizada'?' selected':'')+'>Escala própria (níveis do protocolo)</option>';
  var pers=(atual&&atual.id==='personalizada')?atual:{};
  d.innerHTML='<h3 style="margin:0 0 4px">Escala diagramática · '+h(v)+'</h3>'+
    '<p>As figuras aparecem na grade e na ficha da parcela. Não muda nenhum valor lançado.</p>'+
    '<label>Escala<select id="avDiagSel">'+ops+'</select></label>'+
    '<div id="avDiagPers"'+(sel==='personalizada'?'':' hidden')+'>'+
      '<label>Níveis em % (separados por espaço ou ponto e vírgula)<input id="avDiagNiveis" type="text" inputmode="decimal" placeholder="1; 3; 6; 12; 25; 50" value="'+h((pers.niveis||[]).map(function(n){return String(n).replace('.',',');}).join('; '))+'"></label>'+
      '<label>Desenho<select id="avDiagEstilo">'+Object.keys(ED.ESTILOS).map(function(k){return '<option value="'+k+'"'+((pers.estilo||'pontos')===k?' selected':'')+'>'+h(ED.ESTILOS[k])+'</option>';}).join('')+'</select></label>'+
      '<label>Referência da escala (autor, ano, revista)<input id="avDiagRef" type="text" value="'+h(pers.ref||'')+'"></label>'+
    '</div>'+
    '<p id="avDiagErro" role="alert"></p>'+
    '<div class="av-diag-btns"><button type="button" class="sec" id="avDiagCancelar">Cancelar</button><button type="button" id="avDiagOk">Usar esta escala</button></div>';
  d.querySelector('#avDiagSel').onchange=function(){ d.querySelector('#avDiagPers').hidden=(this.value!=='personalizada'); };
  d.querySelector('#avDiagCancelar').onclick=function(){ d.close(); };
  d.querySelector('#avDiagOk').onclick=function(){
    var id=d.querySelector('#avDiagSel').value, nova=null;
    if(id==='personalizada'){
      var nv=ED.niveisLimpos(d.querySelector('#avDiagNiveis').value);
      if(nv.length<2){ d.querySelector('#avDiagErro').textContent='Informe pelo menos dois níveis entre 0 e 100%.'; return; }
      nova={id:'personalizada', niveis:nv, estilo:d.querySelector('#avDiagEstilo').value, ref:d.querySelector('#avDiagRef').value.trim()};
    } else if(id) nova={id:id};
    w.avDiagAplicar(v,nova);
    d.close();
  };
  if(typeof d.showModal==='function') d.showModal(); else d.setAttribute('open','');
};
w.avDiagAplicar=function(v,nova){
  var g=w._avGrid; if(!g||travada()) return false;
  /* o que já foi digitado na grade vai para a memória antes de redesenhar */
  if(typeof w._avSyncInputs==='function') w._avSyncInputs();
  if(!g.varcfg||typeof g.varcfg!=='object') g.varcfg={};
  var c=Object.assign({}, g.varcfg[v]||{});
  if(nova) c.diagramatica=nova; else delete c.diagramatica;
  g.varcfg[v]=c;
  delete _fechados[v];
  if(typeof w.renderAvGrid==='function') w.renderAvGrid();
  return true;
};
})(typeof window!=='undefined'?window:this);
