/* Página de leitura por estudo. Usa a projeção autenticada e cegada do Conhecimento. */
(function(w){
'use strict';
var C=w.ConhecimentoCore, state=null;
/* As cores das figuras exportadas (prancha.html, PALETA_TRAT). No tema escuro o
   azul da testemunha some no fundo: o tom mais claro vem de --ep-s1. */
var colors=['var(--ep-s1,#1f4e5f)','#4e8b6b','#9dbf6a','#e0c86a','#b5713a','var(--ep-s6,#7a5a86)','#5b8fb0','#a3476a'];
function e(v){return w.agConhecimento.esc(v);}
/* Sem casas pedidas: 30,9 e não 30,875 (média de 4 placas não tem três decimais de verdade). */
function num(v,d){if(d==null&&v!=null&&isFinite(v)){var a=Math.abs(Number(v));d=a>=10?1:(a>=1?2:3);}return w.agConhecimento.numero(v,d);}
/* Passo "redondo" (1, 2, 2,5, 5 × 10^k): as marcas do eixo eram 1,541 · 3,082 · 4,623… */
function niceStep(range,n){var raw=Math.abs(range)/Math.max(1,n)||1,p=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/p;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p;}
function arr(v){return Array.isArray(v)?v:[];}
function date(v){return /^\d{4}-\d{2}-\d{2}$/.test(v||'')?v.slice(8,10)+'/'+v.slice(5,7)+'/'+v.slice(0,4):String(v||'Sem data');}
function stamp(r){var d=/^\d{4}-\d{2}-\d{2}$/.test(r.data||'')?Date.parse(r.data+'T'+(/^\d{2}:\d{2}/.test(r.hora||'')?r.hora.slice(0,5):'00:00')+':00Z'):NaN;return Number.isFinite(d)?d:null;}
function signature(r){return JSON.stringify([r.variavel,r.tipo,r.unidade,r.sentido]);}
/* Nunca a chave interna ("numero", "razao") na tela: a unidade do nome, ou o tipo por extenso. */
function tipoRot(r){var m=/\(([^()]+)\)\s*$/.exec(String(r.variavel||''));if(m)return m[1];return {numero:'número',razao:'%',escala:'índice %',contagem:'contagem',pct:'%'}[r.tipo]||String(r.tipo||'');}
function unit(r){return r.unidade||(r.tipo==='pct'?'%':r.tipo==='contagem'?'contagem':'');}
/* "Plantas com dano (%)" já traz a unidade: não vira "(%) (%)". */
function varUn(v,u){v=String(v||'');u=String(u||'').trim();return !u||v.toLowerCase().indexOf('('+u.toLowerCase()+')')>=0?v:v+' ('+u+')';}
/* "6x3.5 m" → "6 × 3,5 m" */
function medida(v){return v==null||v===''?v:String(v).replace(/(\d)\.(\d)/g,'$1,$2').replace(/(\d)\s*[xX×]\s*(\d)/g,'$1 × $2');}
/* Início é a 1ª aplicação registrada; sem ela, a data planejada, dita como tal. */
function inicioTexto(st,s){var ds=arr(st.aplicacoes).map(function(a){return String(a&&a.data||'');}).filter(function(d){return /^\d{4}-\d{2}-\d{2}$/.test(d);}).sort();return ds.length?date(ds[0])+' (1ª aplicação)':s.inicio?date(s.inicio)+' (planejado)':'';}
function label(r){var m=r.rotuloMomento||r.momento;return date(r.data)+(r.hora?' · '+r.hora:'')+(r.eficacia==='previa'?' · prévia':m?' · '+m:'');}
/* Mesmo produto em dois tratamentos (curva de dose): só a dose distingue, e ela vai no rótulo. */
function prodRot(t){var ts=(state&&state.s&&state.s.tratamentos)||[],p=String(t&&t.produto||'');var dup=p&&ts.filter(function(x){return x&&x.produto===p;}).length>1;return dup&&t.dose?p+' '+t.dose:p;}
function tr(s,id){return s.tratamentos.find(function(t){return t.id===id;})||{id:id,produto:'Sem produto'};}
function color(s,id){return colors[Math.max(0,s.tratamentos.findIndex(function(t){return t.id===id;}))%colors.length];}
function section(id,title,body){return '<section id="ep-'+id+'" class="ep-section"><h3>'+title+'</h3>'+body+'</section>';}
function table(head,rows){return '<div class="con-scroll"><table><thead><tr>'+head.map(function(x){return '<th scope="col">'+e(x)+'</th>';}).join('')+'</tr></thead><tbody>'+rows.map(function(row){return '<tr>'+row.map(function(x){return '<td>'+x+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div>';}
function empty(t){return '<p class="con-empty">'+e(t)+'</p>';}
function fact(label,value){return '<div><dt>'+e(label)+'</dt><dd>'+e(value==null||value===''?'Não informado':value)+'</dd></div>';}
function groups(s){var out=[];s.resultados.forEach(function(r){if(!out.some(function(g){return g.key===signature(r);}))out.push({key:signature(r),r:r});});return out.sort(function(a,b){return Number(/severidade/i.test(b.r.variavel))-Number(/severidade/i.test(a.r.variavel));});}
function selected(){return state.s.resultados.filter(function(r){return signature(r)===state.variable;});}
function evaluations(rows){var out=[];rows.forEach(function(r){if(!out.some(function(a){return a.avaliacao===r.avaliacao;}))out.push(r);});return out.sort(function(a,b){return (stamp(a)==null?-Infinity:stamp(a))-(stamp(b)==null?-Infinity:stamp(b));});}
/* O ranking abre na última data com nota em todos os tratamentos, a mesma do
   destaque; data com uma parcela só não ranqueia nada. */
function ultimaCheia(rows,evs){var n=((state.s&&state.s.tratamentos)||[]).length;for(var i=evs.length-1;i>=0;i--){var id=evs[i].avaliacao;if(rows.filter(function(r){return r.avaliacao===id&&Number.isFinite(r.media);}).length>=n)return evs[i];}return evs[evs.length-1];}
function lineChart(rows){
 var s=state.s, dated=rows.filter(function(r){return stamp(r)!==null;}), times=Array.from(new Set(dated.map(stamp))).sort(function(a,b){return a-b;});
 if(!dated.length)return empty('Cadastre a data das avaliações para visualizar a evolução temporal.');
 var lo=Math.min(0,...dated.map(function(r){return r.media;})),hi=Math.max(0,...dated.map(function(r){return r.media;}));if(hi===lo)hi=lo+1;
 var lstep=niceStep(hi-lo,4);lo=Math.floor(lo/lstep)*lstep;hi=Math.ceil(hi/lstep)*lstep;if(hi===lo)hi=lo+lstep;var nTicks=Math.round((hi-lo)/lstep);
 /* No celular o desenho nasce na largura da tela: encolher o do computador
    deixava a letra com 8 px. O nome e o último valor vão na ponta da linha. */
 var fone=telaFone(),W=fone?360:760,H=fone?270:330,x0=fone?34:56,x1=W-(fone?62:84),y0=fone?28:32,y1=H-(fone?26:44);
 var y=function(v){return y1-(v-lo)/(hi-lo)*(y1-y0);},x=function(t){return times.length===1?(x0+x1)/2:x0+8+(t-times[0])/(times[times.length-1]-times[0])*(x1-x0-16);};
 var svg='<svg class="ep-line" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+e(rows[0].variavel)+' por data. Médias por tratamento; os valores estão na tabela de resultados."><title>'+e(rows[0].variavel)+' por data</title>';
 for(var i=0;i<=nTicks;i++){var v=lo+lstep*i;svg+='<line x1="'+x0+'" x2="'+x1+'" y1="'+y(v)+'" y2="'+y(v)+'" class="ep-grid"/><text x="'+(x0-7)+'" y="'+(y(v)+4)+'" text-anchor="end">'+num(v)+'</text>';}
 var tickTimes=times.filter(function(t,i){return times.length<=5||i===0||i===times.length-1||i%Math.ceil(times.length/4)===0;});
 tickTimes.forEach(function(t){svg+='<text x="'+x(t)+'" y="'+(y1+18)+'" text-anchor="middle">'+e(date(new Date(t).toISOString().slice(0,10)).slice(0,5))+'</text>';});
 svg+='<text x="'+x0+'" y="'+(y0-12)+'">'+e(unit(rows[0]))+'</text>'+(fone?'':'<text x="'+((x0+x1)/2)+'" y="'+(H-6)+'" text-anchor="middle">Data da avaliação</text>');
 var evs=evaluations(rows).filter(function(r){return stamp(r)!==null;}),pontas=[];
 s.tratamentos.forEach(function(t){
  var points=evs.map(function(ev){return rows.find(function(r){return r.avaliacao===ev.avaliacao&&r.tratamento===t.id;})||null;});
  var path='',previous=false;points.forEach(function(r){if(!r){previous=false;return;}path+=(previous?' L ':' M ')+x(stamp(r))+' '+y(r.media);previous=true;});
  svg+='<path d="'+path+'" fill="none" style="stroke:'+color(s,t.id)+'" stroke-width="3"'+(t.testemunha?' stroke-dasharray="7 5"':'')+'/>';
  points=points.filter(Boolean);
  points.forEach(function(r){var title=t.id+' · '+prodRot(t)+' · '+label(r)+' · média '+num(r.media,2)+' '+unit(r)+' · n='+r.n;svg+='<circle cx="'+x(stamp(r))+'" cy="'+y(r.media)+'" r="5" style="fill:'+color(s,t.id)+'" stroke="var(--surface,#fff)" stroke-width="2" tabindex="0" aria-label="'+e(title)+'"><title>'+e(title)+'</title></circle>';});
  var fim=points[points.length-1];if(fim)pontas.push({y:y(fim.media),x:x(stamp(fim)),txt:t.id+' '+num(fim.media,2)});
 });
 pontas.sort(function(a,b){return a.y-b.y;});var ant=-99;pontas.forEach(function(p){p.ly=Math.max(p.y,ant+15);ant=p.ly;});
 var sobra=ant-(y1+4);if(sobra>0){for(var k=pontas.length-1,lim=y1+4;k>=0;k--){pontas[k].ly=Math.min(pontas[k].ly,lim);lim=pontas[k].ly-15;}}
 pontas.forEach(function(p){svg+='<text class="ep-ponta" x="'+(p.x+10)+'" y="'+(p.ly+4)+'">'+e(p.txt)+'</text>';});
 svg+='</svg><div class="ep-legend">'+s.tratamentos.filter(function(t){return dated.some(function(r){return r.tratamento===t.id;});}).map(function(t){return '<span><i style="background:'+color(s,t.id)+'"></i>'+e(t.id)+' · '+e(prodRot(t))+(t.testemunha&&!/testemunha/i.test(t.produto||'')?' (testemunha)':'')+'</span>';}).join('')+'</div>';
 if(dated.length<rows.length)svg+='<p class="con-note">Resultados sem data permanecem nas tabelas e no ranking, mas não entram na curva.</p>';
 return svg;
}
/* Medida (altura, produtividade): a coluna "controle" é a diferença sobre a
   testemunha, não eficácia. Antes o gráfico chamava o ganho de altura de
   "Eficácia (%)" e de "Abbott". */
function ehGanho(rows){return rows.some(function(r){return r.eficacia==='ganho';})&&rows.every(function(r){return r.eficacia==='ganho'||r.eficacia==='previa'||!r.eficacia||r.eficacia==='nenhum';});}
function rotuloControle(rows){return ehGanho(rows)?'Diferença sobre a testemunha (%)':rows.some(function(r){return r.eficacia==='inibicao';})?'Inibição do crescimento (%)':'Eficácia (%)';}
/* Barras agrupadas: cada avaliação conserva seu próprio valor e testemunha.
   Henderson-Tilton (contagem com prévia) não vira Abbott ao trocar a referência:
   com a testemunha do cadastro fica o H-T já calculado; com outra, sem barra
   (o H-T dela pediria a prévia dessa outra referência). */
function groupedChart(s,rows,metric){
 if(!rows.length)return empty('Ainda não há resultados para este gráfico.');
 var control=metric==='controle', ganho=ehGanho(rows), evs=evaluations(rows), ts=s.tratamentos.filter(function(t){return rows.some(function(r){return r.tratamento===t.id;});});
 if(control&&state&&state.s.key===s.key&&state.reference&&s.tratamentos.some(function(t){return t.id===state.reference;})){
  var reference=state.reference;
  rows=rows.map(function(r){var ref=rows.find(function(x){return x.avaliacao===r.avaliacao&&x.tratamento===reference;});return Object.assign({},r,{testemunha:r.tratamento===reference,controle:r.tratamento===reference||!ref||r.eficacia==='previa'||r.eficacia==='nenhum'?null:r.eficacia==='ht'?(rows.some(function(x){return x.avaliacao===r.avaliacao&&x.testemunha&&x.tratamento===reference;})?r.controle:null):r.eficacia==='ganho'?(ref.media>0?(r.media-ref.media)/ref.media*100:null):r.eficacia==='inibicao'?(ref.media-(r.discoMm||0)>0?(ref.media-r.media)/(ref.media-(r.discoMm||0))*100:null):typeof w._pctCtrl!=='function'?null:w._pctCtrl(ref.media,r.media,r.sentido,r.tipo)});});
  ts=ts.map(function(t){return Object.assign({},t,{testemunha:t.id===reference});});
 }
 var value=function(r){return r?(control?r.controle:r.media):null;};
 var vals=rows.map(value).filter(function(v){return v!==null&&Number.isFinite(v);});
 var lo=Math.min(0,...vals),hi=Math.max(0,...vals);if(hi===lo)hi=lo+1;
 var step=niceStep(hi-lo,5),top=Math.ceil(hi/step)*step,bottom=lo<0?Math.floor(lo/step)*step:0;if(top-hi<step*.25)top+=step;var nMarcas=Math.round((top-bottom)/step);
 /* No celular, até uns quatro tratamentos cabem na tela: barras mais finas, só o
    código no eixo e os nomes embaixo. O que não cabe continua rolando. */
 var fone=telaFone(),larg=Math.min(Number(w.innerWidth)||360,700)-58,cabe=fone&&(larg-34)/ts.length>=evs.length*20+8;
 var x0=cabe?32:74,gap=cabe?2:5,groupW=cabe?(larg-x0-2)/ts.length:Math.max(180,evs.length*51+30),bw=cabe?Math.min(40,Math.floor((groupW-8)/evs.length)-gap):46;
 var width=cabe?larg:86+ts.length*groupW+22,height=cabe?300:465,yb=cabe?262:316,hp=cabe?222:260;
 var y=function(v){return yb-(v-bottom)/(top-bottom)*hp;};
 function whyMissing(t,av,r){
  if(t.testemunha)return 'Testemunha de referência';
  if(!r)return 'Sem valor registrado para este tratamento nesta avaliação';
  if(r.eficacia==='previa')return 'Leitura prévia: base de comparação, sem eficácia';
  var ref=rows.find(function(x){return x.avaliacao===av.avaliacao&&x.testemunha;});
  if(ganho)return ref?'Diferença indisponível: testemunha igual a zero':'Diferença indisponível: sem testemunha com valor nesta avaliação';
  if(!ref)return 'Abbott indisponível: sem testemunha com valor nesta avaliação';
  if(r.sentido==='maior'&&r.tipo==='contagem')return 'Abbott indisponível: mortalidade em contagem sem denominador';
  if(r.sentido!=='maior'&&ref.media<=0)return 'Abbott indisponível: testemunha menor ou igual a zero';
  if(r.sentido==='maior'&&(ref.media<0||ref.media>=100))return 'Abbott indisponível: testemunha fora do intervalo de 0 a menos de 100%';
  return 'Abbott indisponível: correção fora dos limites válidos do método';
 }
 var fill=function(i){return 'hsl(32, '+(66+i/Math.max(1,evs.length-1)*18)+'%, '+(75-i/Math.max(1,evs.length-1)*45)+'%)';};
 /* A fórmula vem do app: Henderson & Tilton (1955) na contagem com prévia, Abbott nas demais. */
 var metodos=Array.from(new Set(rows.map(function(r){return r.eficacia;}).filter(function(m){return m&&m!=='previa';})));
 var title=control&&ganho?'Diferença sobre a testemunha (%) por tratamento e data — (tratado − testemunha) ÷ testemunha':control?('Eficácia (%) por tratamento e data'+(metodos.indexOf('ht')>=0?' — Henderson & Tilton com prévia; Abbott nas demais':' — Abbott')):rows[0].variavel+' por tratamento e data';
 var svg='<svg class="ep-group-svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+e(title)+'"><title>'+e(title)+'</title><desc>Cada grupo é um tratamento e cada cor é uma avaliação. Toque em uma barra para consultar valor, data e número de repetições.</desc>';
 for(var k=0;k<=nMarcas;k++){var v=bottom+step*k;svg+='<line class="ep-grid" x1="'+x0+'" x2="'+(width-(cabe?0:16))+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text x="'+(x0-(cabe?5:10))+'" y="'+(y(v)+5)+'" text-anchor="end">'+num(v)+'</text>';}
 svg+='<text x="'+(cabe?0:74)+'" y="'+(cabe?14:25)+'">'+e(control?(ganho?'Diferença sobre a testemunha (%)':'Eficácia (%)'):varUn(rows[0].variavel,unit(rows[0])))+'</text><line class="ep-baseline" x1="'+x0+'" x2="'+(width-(cabe?0:16))+'" y1="'+y(0)+'" y2="'+y(0)+'"/>';
 function wrap(text,max){var words=String(text||'').split(/\s+/),out=[],line='';words.forEach(function(word){if((line+' '+word).trim().length>max&&line){out.push(line);line='';}while(word.length>max){if(line){out.push(line);line='';}out.push(word.slice(0,max));word=word.slice(max);}line+=(line?' ':'')+word;});if(line)out.push(line);return out;}
 ts.forEach(function(t,ti){var rotAnt=null,gx=(cabe?x0+2:86)+ti*groupW,offset=(groupW-evs.length*(bw+gap))/2;
  evs.forEach(function(av,ai){var r=rows.find(function(r){return r.tratamento===t.id&&r.avaliacao===av.avaliacao;}),v=value(r),x=gx+offset+ai*(bw+gap),missing=v===null||!Number.isFinite(v);
   var detail=t.id+' · '+prodRot(t)+' · '+label(av)+' · '+(missing?(control?whyMissing(t,av,r):'Sem valor registrado'):(control?(ganho?'Diferença sobre a testemunha: ':'Abbott: '):r.n===1?'Valor registrado: ':'Média: ')+num(v,control?1:2)+' '+(control?'%':unit(r)))+(r?' · n = '+r.n:'');
   if(missing){svg+='<text class="ep-bar-missing" x="'+(x+bw/2)+'" y="'+(y(0)-10)+'" text-anchor="middle" tabindex="0" data-ep-detail="'+e(detail)+'">'+(control&&t.testemunha?'Ref.':'—')+'<title>'+e(detail)+'</title></text>';return;}
   var barY=Math.min(y(0),y(v)),barH=Math.abs(y(0)-y(v));
   /* Barra fina: o número é mais largo que ela. Perto do vizinho, sobe uma linha. */
   var rotY=v<0?y(v)+18:y(v)-(cabe?5:9);if(cabe&&rotAnt!==null&&Math.abs(rotY-rotAnt)<12)rotY=rotAnt-12;rotAnt=rotY;
   svg+='<g class="ep-bar" tabindex="0" data-ep-detail="'+e(detail)+'" data-value="'+v+'" data-n="'+r.n+'" aria-label="'+e(detail)+'"><title>'+e(detail)+'</title><rect x="'+x+'" y="'+barY+'" width="'+bw+'" height="'+barH+'" fill="'+fill(ai)+'"/><rect class="ep-bar-hit" x="'+x+'" y="'+(barH<8?y(0)-8:barY)+'" width="'+bw+'" height="'+Math.max(16,barH)+'" fill="transparent"/><text x="'+(x+bw/2)+'" y="'+rotY+'" text-anchor="middle">'+num(v)+'</text></g>';
  });
  /* Mistura quebra no "+", um componente por linha; o que não cabe ganha "…"
     em vez de sumir no meio da palavra ("Mancozebe | 800 Acrom"). */
  var mx=Math.max(18,Math.floor(groupW/8)),corta=function(ls,n){if(ls.length<=n)return ls;var r=ls.slice(0,n);r[n-1]=r[n-1].replace(/.?$/,'…');return r;};
  var prodL=[];String(t.produto||'').split(/\s+\+\s+/).forEach(function(c,ci){wrap((ci?'+ ':'')+c,mx).forEach(function(l){prodL.push(l);});});
  var lines=cabe?[t.id]:[t.id].concat(corta(prodL,4)).concat(corta(wrap(t.dose||'',mx),2));
  lines.forEach(function(line,i){svg+='<text class="ep-group-label" x="'+(gx+groupW/2)+'" y="'+(yb+(cabe?20:27)+i*19)+'" text-anchor="middle">'+e(line)+'</text>';});
 });
 svg+='</svg>';
 var ns=rows.map(function(r){return r.n;}),minN=Math.min(...ns),maxN=Math.max(...ns),faixas=/^Faixas/i.test(s.desenho||'');
 return '<figure class="ep-grouped'+(cabe?' cabe':'')+'"><div class="ep-legend ep-date-legend">'+evs.map(function(av,i){return '<span><i style="background:'+fill(i)+'"></i>'+e(label(av))+'</span>';}).join('')+'</div><div class="ep-group-scroll" tabindex="0" role="region" aria-label="'+e(title)+(cabe?'':'; role para os lados para ver todos os tratamentos')+'">'+svg+'</div>'+(cabe?'<dl class="ep-trats">'+ts.map(function(t){return '<div><dt>'+e(t.id)+'</dt><dd>'+e([t.produto,t.dose].filter(Boolean).join(' · '))+'</dd></div>';}).join('')+'</dl>':'')+'<output class="ep-bar-detail" aria-live="polite">Toque em uma barra para ver os detalhes.'+(!cabe&&fone?' Deslize o gráfico para os lados.':'')+'</output><figcaption>'+(control?(ganho?'Cada barra é a diferença para a testemunha da mesma avaliação. ':'Controle calculado com a testemunha da mesma avaliação. '):'Resultado por tratamento em cada avaliação. ')+(minN===maxN?'n = '+minN:'n = '+minN+' a '+maxN)+' por resultado. '+(faixas?'Uma faixa por tratamento: n indica os trechos avaliados (subamostras). Cada barra mostra a média dos trechos disponíveis, não repetições independentes.':maxN===1?'Uma repetição: cada barra mostra o resultado individual.':'Cada barra é a média dos valores disponíveis.')+' Figura descritiva, sem teste de médias.'+(control?' Ref. = testemunha. — = sem correção válida.':'')+'</figcaption></figure>';
}
function comparison(s,rows){
 var gs=[];rows.forEach(function(r){var key=signature(r);if(!gs.some(function(g){return g.key===key;}))gs.push({key:key,r:r});});
 return gs.map(function(g){return '<article class="ep-chart ep-comparison"><p class="ep-eyebrow">'+e(s.codigo)+'</p><h4>'+e(g.r.variavel)+' · resultados por data</h4>'+groupedChart(s,rows.filter(function(r){return signature(r)===g.key;}),'media')+'</article>';}).join('');
}
/* Medida (altura, produtividade: método 'ganho') e mortalidade ordenam do maior
   para o menor; dano e severidade, do menor. A altura saía "menor primeiro",
   com a testemunha mais baixa no topo do ranking. */
/* Bancada (Potter): leitura com a testemunha acima do limite do protocolo não
   sustenta eficácia — a página do estudo já a risca; aqui também. */
function leituraInvalida(s,avId,variavel){
 try{
  if(!s||s.ambiente!=='laboratorio'||typeof w.bioensaioDados!=='function'||!w.BioensaioCore)return false;
  var st=arr((w.data[s.qid]||{}).estudos).find(function(x){return x.id===s.sid;});if(!st)return false;
  var ds=w.bioensaioDados(st,s.qid);if(!ds||ds.metodo!=='potter'||ds.vazio||(variavel&&ds.variavel!==variavel))return false;
  return w.BioensaioCore.resumo(ds).leituras.some(function(L){return L.avId===avId&&L.validade&&L.validade.estado==='invalido';});
 }catch(err){return false;}
}
function inval0(rs){return leituraInvalida(state.s,state.assessment,rs[0].variavel);}
function maiorPrimeiro(r){return !!r&&(r.sentido==='maior'||r.eficacia==='ganho');}
function ranking(rows){
 var rs=rows.filter(function(r){return r.avaliacao===state.assessment;}).slice(),dir=rows.some(maiorPrimeiro)?-1:1;
 rs.sort(function(a,b){return dir*(a.media-b.media)||String(a.tratamento).localeCompare(String(b.tratamento));});
 if(!rs.length)return empty('Nenhum valor nesta avaliação.');
 /* Letra só com a análise desta avaliação calculada; prévia e leitura inválida não têm. */
 var st=estudoAtual(),pa=(inval0(rs)||rs.some(function(r){return r.eficacia==='previa';}))?null:melhorPelaAnalise(st,state.s,state.assessment,rs[0].variavel,dir===-1),letra=function(id){return pa&&pa.letras[id]?' '+pa.letras[id]:'';};
 var max=Math.max(1,...rs.map(function(r){return Math.abs(r.media);})),last=null,rank=0,inval=inval0(rs);
 return (inval?'<p class="con-note">Leitura inválida: a testemunha passou do limite do protocolo. A eficácia não vale; repita o teste.</p>':'')+'<ol class="ep-ranking">'+rs.map(function(r,i){if(last!==r.media)rank=i+1;last=r.media;var t=tr(state.s,r.tratamento);return '<li><span class="ep-rank">'+rank+'</span><div class="ep-rank-main"><div><b>'+e(t.id)+' · '+e(t.produto)+'</b><strong>'+num(r.media,2)+' '+e(unit(r))+(letra(r.tratamento)?'<em>'+e(letra(r.tratamento))+'</em>':'')+'</strong></div><div class="ep-track"><span style="width:'+Math.max(0,Math.abs(r.media)/max*100)+'%;background:'+color(state.s,r.tratamento)+'"></span></div><small>'+e(t.dose||(r.testemunha?'Sem aplicação':'Dose não informada'))+' · n = '+r.n+' · DP '+num(r.dp,2)+(r.testemunha?' · Testemunha':(r.controle==null||inval)?'':(r.eficacia==='inibicao'?' · Inibição ':r.eficacia==='ganho'?' · vs. test. '+(r.controle>0?'+':''):' · Controle ')+num(r.controle,1)+'%')+'</small></div></li>';}).join('')+'</ol><p class="con-note">Médias com o '+(dir===1?'menor':'maior')+' valor primeiro. '+(pa?'Letras iguais não diferem'+(pa.metodo?': '+e(pa.metodo):'')+'.':'A ordem não indica diferença estatística.')+(/^Faixas/i.test(state.s.desenho||'')?' Uma faixa por tratamento: n indica subamostras; DP descreve a variação entre os trechos.':'')+'</p>';
}
function referenceControl(){
 if(state.barMetric!=='controle')return '';
 return '<label>Testemunha para este gráfico<select data-ep="reference"><option value="">Usar cadastro do estudo</option>'+state.s.tratamentos.map(function(t){return '<option value="'+e(t.id)+'"'+(state.reference===t.id?' selected':'')+'>'+e(t.id+' · '+prodRot(t))+'</option>';}).join('')+'</select></label><p class="con-note">Escolha a referência da comparação. Esta escolha vale somente para este gráfico e não altera o cadastro, o relatório ou os slides.</p>';
}
/* O botão herda o contexto do painel: a variável e a avaliação já escolhidas
   aqui abrem selecionadas na vista. Fazer escolher de novo o que já foi
   escolhido é o jeito mais barato de a tela parecer outra ferramenta. */
/* TELA LARGA, e não mais "está na casca de mesa".
   A pergunta que este teste sempre fez foi: dá para abrir a vista do campo
   junto com o dossiê, ou quem abriu está no talhão com dados móveis? Enquanto
   existiu a coluna de seções, a classe .mesa era a resposta mais curta — mas
   ela era um ATALHO, não a pergunta. Com a coluna fora do app (o PC voltou a
   navegar pelo dock, como o celular), o atalho sumiu e a pergunta continua:
   ela passa a ser medida direto, no mesmo 1100px que a coluna usava. */
var LARGA='(min-width:1100px)';
function telaFone(){
  try{ return !!(window.matchMedia&&window.matchMedia('(max-width:700px)').matches); }
  catch(e){ return false; }
}
function telaLarga(){
  try{ return !!(window.matchMedia&&window.matchMedia(LARGA).matches); }
  catch(e){ return false; }
}
function campoBotao(rows){
 if(!rows.length||!state)return '';
 /* Em tela larga a vista já é o topo do dossiê: repetir o botão aqui seria
    uma segunda porta para a tela que está aberta três dedos acima. */
 if(telaLarga())return '';
 return '<p class="ep-campo-acao"><button type="button" class="con-btn" data-ep-action="campo"'+
   ' data-ep-variavel="'+e(rows[0].variavel)+'" data-ep-avaliacao="'+e(state.assessment||'')+'">'+(state.s.ambiente==='laboratorio'?'Ver na bancada':'Ver no campo')+'</button>'+
   '<span class="ep-campo-dica">'+(state.s.ambiente==='laboratorio'?(state.s.tipoEstudo==='Fungo in vitro'?'As mesmas placas na posição da bancada.':'Os mesmos potes na posição da bancada.'):'As mesmas parcelas na posição da grade, com o tempo em dias após a aplicação.')+'</span></p>';
}
/* Exportar mora na prancha (Gráficos e slides): lá a figura sai em português ou
   inglês, em SVG, PNG ou slide. O botão abre a prancha já na folha equivalente. */
var VISTA_PRANCHA={barras:'plantec',evolucao:'sev-curva',ranking:'ranking',clima:'clima-res'};
function figureActions(kind){
 return '<div class="ep-figure-actions"><button type="button" class="con-btn" data-ep-action="charts" data-ep-vista="'+VISTA_PRANCHA[kind]+'">Exportar em português ou inglês</button></div>';
}
/* ---- Clima e avaliações --------------------------------------------------
   Chuva e temperatura do período do ensaio (reanálise Open-Meteo no centro da
   quadra) em cima, as médias das avaliações embaixo, no mesmo eixo de datas,
   e a correlação entre o clima de cada intervalo e quanto a série escolhida
   variou nele (ClimaCorrelacao). Só campo: na bancada o clima é a sala. */
var climaCache={};
function isoOk(v){return /^\d{4}-\d{2}-\d{2}$/.test(String(v||''));}
function isoMais(iso,d){return new Date(Date.parse(iso+'T12:00:00Z')+d*864e5).toISOString().slice(0,10);}
function hojeIso(){try{if(typeof w.todayISO==='function')return w.todayISO();}catch(err){}return new Date().toISOString().slice(0,10);}
function estudoAtual(){var s=state.s;return arr((w.data[s.qid]||{}).estudos).find(function(x){return x.id===s.sid;})||{};}
function climaPeriodo(st,rows){
 var datas=rows.map(function(r){return String(r.data||'');}).filter(isoOk).sort();if(!datas.length)return null;
 var aps=arr(st.aplicacoes).map(function(a){return String(a&&a.data||'');}).filter(isoOk).sort();
 var ini=isoMais(datas[0],-7);if(aps.length&&aps[0]<ini)ini=aps[0];
 var fim=datas[datas.length-1],hoje=hojeIso();if(fim>hoje)fim=hoje;
 return ini<=fim?{ini:ini,fim:fim,aplicacoes:aps}:null;
}
/* Arquivo (ERA5) até 6 dias atrás; os últimos dias vêm do modelo de previsão. */
function climaBuscar(ll,ini,fim){
 var chave=ll[0].toFixed(3)+','+ll[1].toFixed(3)+'|'+ini+'|'+fim;
 if(climaCache[chave])return climaCache[chave];
 var base='latitude='+ll[0].toFixed(4)+'&longitude='+ll[1].toFixed(4)+'&daily=precipitation_sum,temperature_2m_mean,relative_humidity_2m_mean&timezone=America%2FSao_Paulo&temperature_unit=celsius&precipitation_unit=mm';
 var corte=isoMais(hojeIso(),-6),pedidos=[];
 if(ini<=corte)pedidos.push('https://archive-api.open-meteo.com/v1/archive?'+base+'&start_date='+ini+'&end_date='+(fim<corte?fim:corte));
 if(fim>corte)pedidos.push('https://api.open-meteo.com/v1/forecast?'+base+'&start_date='+(ini>corte?ini:isoMais(corte,1))+'&end_date='+fim);
 climaCache[chave]=Promise.all(pedidos.map(function(u){return fetch(u).then(function(r){return r.json();});})).then(function(js){
  var por={};
  js.forEach(function(j){var d=(j&&j.daily)||{};(d.time||[]).forEach(function(t,i){por[t]={data:t,chuva:d.precipitation_sum&&d.precipitation_sum[i],tmed:d.temperature_2m_mean&&d.temperature_2m_mean[i],urmed:d.relative_humidity_2m_mean&&d.relative_humidity_2m_mean[i]};});});
  var dias=Object.keys(por).sort().map(function(k){return por[k];});
  if(!dias.length)throw Error('sem dados');
  return dias;
 });
 climaCache[chave].catch(function(){delete climaCache[chave];});
 return climaCache[chave];
}
function climaSerieId(){
 var s=state.s;if(state.climaSerie&&s.tratamentos.some(function(t){return t.id===state.climaSerie;}))return state.climaSerie;
 var t=s.tratamentos.find(function(x){return x.testemunha;})||s.tratamentos[0];return t&&t.id;
}
function climaCard(rows){
 if(state.s.ambiente==='laboratorio'||!rows.length)return '';
 var sid=climaSerieId();
 return '<article class="ep-chart ep-clima"><p class="ep-eyebrow">Clima do período</p><h4>Clima e '+e(rows[0].variavel)+'</h4>'+
  '<div class="ep-controls"><label>Série da correlação<select data-ep="climaSerie">'+state.s.tratamentos.map(function(t){return '<option value="'+e(t.id)+'"'+(t.id===sid?' selected':'')+'>'+e(t.id+' · '+prodRot(t))+(t.testemunha&&!/testemunha/i.test(t.produto||'')?' (testemunha)':'')+'</option>';}).join('')+'</select></label></div>'+
  '<div id="ep-clima-body" aria-live="polite"><p class="con-empty">Buscando o clima do período…</p></div>'+figureActions('clima')+'</article>';
}
function fmtR(v){return v==null?'—':AgractaDecimais.formatar(v,2,'pt',true).replace('-','−');}
function fmtP(v){return v==null?'—':v<0.001?'< 0,001':AgractaDecimais.formatar(v,3,'pt',true);}
function climaSvg(rows,dias,per){
 var s=state.s,ini=Date.parse(per.ini+'T12:00:00Z'),fim=Date.parse(per.fim+'T12:00:00Z'),span=Math.max(864e5,fim-ini);
 var x=function(iso){return 62+(Date.parse(String(iso).slice(0,10)+'T12:00:00Z')-ini)/span*586;};
 var nd=Math.round(span/864e5)+1,bw=Math.max(1.5,586/nd-1.5);
 var chs=dias.map(function(d){return Number(d.chuva)||0;}),hiR=Math.max(5,Math.max.apply(null,chs)),stR=niceStep(hiR,3);hiR=Math.ceil(hiR/stR)*stR;
 var ts=dias.map(function(d){return d.tmed;}).filter(function(v){return v!=null&&isFinite(v);});
 var tlo=ts.length?Math.floor(Math.min.apply(null,ts)-1):15,thi=ts.length?Math.ceil(Math.max.apply(null,ts)+1):30;if(thi<=tlo)thi=tlo+1;
 var yR=function(v){return 150-(v/hiR)*110;},yT=function(v){return 150-((v-tlo)/(thi-tlo))*110;};
 var dated=rows.filter(function(r){return isoOk(r.data);});
 var lo=Math.min(0,...dated.map(function(r){return r.media;})),hi=Math.max(0,...dated.map(function(r){return r.media;}));if(hi===lo)hi=lo+1;
 var st=niceStep(hi-lo,3);lo=Math.floor(lo/st)*st;hi=Math.ceil(hi/st)*st;if(hi===lo)hi=lo+st;
 var yB=function(v){return 322-(v-lo)/(hi-lo)*120;};
 var svg='<svg class="ep-line ep-clima-svg" viewBox="0 0 700 370" role="img" aria-label="Chuva diária, temperatura média e '+e(rows[0].variavel)+' por data no período do ensaio."><title>Clima e '+e(rows[0].variavel)+'</title>';
 svg+='<text x="62" y="26">Chuva (mm) e temperatura média (°C)</text>';
 for(var i=0;i<=hiR/stR;i++){var v=i*stR;svg+='<line x1="62" x2="648" y1="'+yR(v)+'" y2="'+yR(v)+'" class="ep-grid"/><text x="54" y="'+(yR(v)+5)+'" text-anchor="end">'+num(v,0)+'</text>';}
 [tlo,(tlo+thi)/2,thi].forEach(function(v){svg+='<text x="654" y="'+(yT(v)+5)+'" text-anchor="start" fill="#c2410c">'+num(v,0)+'°</text>';});
 dias.forEach(function(d){var v=Number(d.chuva)||0;if(v<=0)return;var h=Math.max(1.5,150-yR(v));svg+='<rect x="'+(x(d.data)-bw/2)+'" y="'+(150-h)+'" width="'+bw+'" height="'+h+'" fill="#2f85c9"><title>'+e(date(d.data)+' · '+num(v,1)+' mm')+'</title></rect>';});
 var tp='',ant=false;dias.forEach(function(d){if(d.tmed==null||!isFinite(d.tmed)){ant=false;return;}tp+=(ant?' L ':' M ')+x(d.data)+' '+yT(d.tmed);ant=true;});
 svg+='<path d="'+tp+'" fill="none" stroke="#c2410c" stroke-width="2"/>';
 svg+='<text x="62" y="186">'+e(varUn(rows[0].variavel,unit(rows[0])))+'</text>';
 for(i=0;i<=(hi-lo)/st;i++){v=lo+st*i;svg+='<line x1="62" x2="648" y1="'+yB(v)+'" y2="'+yB(v)+'" class="ep-grid"/><text x="54" y="'+(yB(v)+5)+'" text-anchor="end">'+num(v)+'</text>';}
 per.aplicacoes.filter(function(a){return a>=per.ini&&a<=per.fim;}).forEach(function(a,k){var xa=x(a);svg+='<line x1="'+xa+'" x2="'+xa+'" y1="34" y2="322" stroke="#64748b" stroke-dasharray="3 4"/><text x="'+(xa+3)+'" y="44" font-size="11">A'+(k+1)+'</text>';});
 var evs=evaluations(rows).filter(function(r){return isoOk(r.data);}),sid=climaSerieId();
 s.tratamentos.forEach(function(t){
  var pts=evs.map(function(ev){return rows.find(function(r){return r.avaliacao===ev.avaliacao&&r.tratamento===t.id;})||null;}).filter(function(r){return r&&isoOk(r.data)&&r.data<=per.fim;});
  if(!pts.length)return;
  var p='';pts.forEach(function(r,k){p+=(k?' L ':' M ')+x(r.data)+' '+yB(r.media);});
  var sel=t.id===sid;
  svg+='<path d="'+p+'" fill="none" stroke="'+color(s,t.id)+'" stroke-width="'+(sel?4:2)+'"'+(t.testemunha?' stroke-dasharray="7 5"':'')+(sel?'':' opacity=".55"')+'/>';
  pts.forEach(function(r){svg+='<circle cx="'+x(r.data)+'" cy="'+yB(r.media)+'" r="'+(sel?5:3.5)+'" fill="'+color(s,t.id)+'"><title>'+e(t.id+' · '+label(r)+' · '+num(r.media,2)+' '+unit(r))+'</title></circle>';});
 });
 var nt=Math.min(6,nd),k2;for(k2=0;k2<nt;k2++){var di=isoMais(per.ini,Math.round(k2*(nd-1)/Math.max(1,nt-1)));svg+='<text x="'+x(di)+'" y="346" text-anchor="middle">'+e(date(di).slice(0,5))+'</text>';}
 svg+='<text x="355" y="366" text-anchor="middle">Data</text></svg>';
 return svg;
}
function climaPreencher(){
 var box=document.getElementById('ep-clima-body');if(!box||!state)return;
 var rows=selected(),st=estudoAtual(),per=climaPeriodo(st,rows),C=w.ClimaCorrelacao;
 if(!per){box.innerHTML=empty('Cadastre a data das avaliações para cruzar com o clima do período.');return;}
 var ll=null;try{ll=typeof w.quadraCenter==='function'?w.quadraCenter(state.s.qid):null;}catch(err){}
 if(!ll){box.innerHTML=empty('A quadra deste estudo ainda não tem desenho no mapa: sem coordenada, não há clima do período.');return;}
 var chave=state.s.key+'|'+state.variable+'|'+climaSerieId();box.dataset.chave=chave;
 climaBuscar(ll,per.ini,per.fim).then(function(dias){
  if(box.dataset.chave!==chave||!document.body.contains(box))return;
  var sid=climaSerieId(),t=tr(state.s,sid);
  var pontos=rows.filter(function(r){return r.tratamento===sid&&isoOk(r.data)&&r.data<=per.fim;}).map(function(r){return {data:r.data,valor:r.media};});
  var ints=C?C.intervalos(dias,pontos):[],cs=C?C.correlacoes(ints):[],n=ints.filter(function(i){return i.completo;}).length;
  var h=climaSvg(rows,dias,per);
  h+='<div class="ep-legend"><span><i style="background:#2f85c9"></i>Chuva diária (mm)</span><span><i style="background:#c2410c"></i>Temperatura média (°C)</span>'+
   state.s.tratamentos.filter(function(x){return rows.some(function(r){return r.tratamento===x.id;});}).map(function(x){return '<span><i style="background:'+color(state.s,x.id)+'"></i>'+e(x.id)+' · '+e(x.produto)+'</span>';}).join('')+'</div>';
  h+='<p class="ep-caption">Correlação entre o clima de cada intervalo e a variação de '+e(t.id+' · '+prodRot(t))+' no mesmo intervalo · '+n+' '+(n===1?'intervalo':'intervalos')+'</p>';
  if(n<3){
   h+=empty('Para correlacionar são precisos ao menos 3 intervalos entre avaliações (4 avaliações com data de '+t.id+'); há '+n+'.');
  }else{
   h+='<div class="con-scroll"><table class="ep-export ep-corr"><thead><tr><th scope="col">Clima no intervalo</th><th scope="col">Pearson r</th><th scope="col">p</th><th scope="col">Spearman ρ</th><th scope="col">p</th></tr></thead><tbody>'+
    cs.map(function(c){return '<tr><th scope="row">'+e(c.curto)+'</th><td>'+fmtR(c.pearson.r)+'</td><td>'+fmtP(c.pearson.p)+'</td><td>'+fmtR(c.spearman.r)+'</td><td>'+fmtP(c.spearman.p)+'</td></tr>';}).join('')+'</tbody></table></div>';
   var forte=cs.filter(function(c){return c.pearson.r!=null;}).sort(function(a,b){return Math.abs(b.pearson.r)-Math.abs(a.pearson.r);})[0];
   if(forte)h+='<p class="con-note">'+e(C.leitura(forte,n))+'</p>';
   if(n<5)h+='<p class="con-note">Com '+n+' intervalos o r é indicativo; o p não sustenta conclusão.</p>';
  }
  if(C&&C.desiguais(ints))h+='<p class="con-note">Os intervalos têm tamanhos bem diferentes: a chuva acumulada de um intervalo longo pesa mais.</p>';
  /* O gráfico parava em 16/12 com ensaio até 22/12 e a tela não dizia nada
     (rodada 22/12, R20): os dias mais recentes ainda não têm dado na fonte. */
  var ultClima=dias.filter(function(d){return d.chuva!=null||(d.tmed!=null&&isFinite(d.tmed));}).map(function(d){return d.data;}).pop();
  if(ultClima&&ultClima<per.fim)h+='<p class="con-note">Clima disponível até '+e(date(ultClima).slice(0,5))+'; período do ensaio até '+e(date(per.fim).slice(0,5))+'.</p>';
  h+='<p class="con-note">Clima: reanálise Open-Meteo para o centro da quadra, não medição na parcela. Correlação não é causa: o intervalo também carrega a idade da cultura e as aplicações.</p>';
  if(ints.length)h+='<details class="ep-clima-ints"><summary>Ver os intervalos</summary>'+table(['De','Até','Dias','Variação','Chuva (mm)','Dias com chuva','T média (°C)','UR média (%)'],ints.map(function(i){return [e(date(i.de).slice(0,5)),e(date(i.ate).slice(0,5)),String(i.dias),e(num(i.delta)),e(i.chuva==null?'—':num(i.chuva,1)),i.diasChuva==null?'—':String(i.diasChuva),e(i.tmed==null?'—':num(i.tmed,1)),e(i.urmed==null?'—':num(i.urmed,0))];}))+'</details>';
  box.innerHTML=h;
 }).catch(function(){
  if(box.dataset.chave!==chave)return;
  box.innerHTML=empty('Sem conexão com a Open-Meteo agora: o clima do período precisa de internet. Os resultados seguem nos outros gráficos.');
 });
}
function charts(){
 var gs=groups(state.s);if(!gs.length)return empty('Ainda não há resultados numéricos. Os gráficos aparecerão aqui após o registro das avaliações.');
 var rows=selected(),evs=evaluations(rows);if(!evs.some(function(r){return r.avaliacao===state.assessment;}))state.assessment=ultimaCheia(rows,evs).avaliacao;
 return '<div class="ep-controls"><label>Variável<select data-ep="variable">'+gs.map(function(g){return '<option value="'+e(g.key)+'"'+(g.key===state.variable?' selected':'')+'>'+e(g.r.variavel)+(function(u){return u&&String(g.r.variavel).indexOf('('+u+')')>=0?'':' · '+e(u);})(unit(g.r)||tipoRot(g.r))+' · '+(maiorPrimeiro(g.r)?'maior primeiro':'menor primeiro')+'</option>';}).join('')+'</select></label><label>Avaliação do ranking<select data-ep="assessment">'+evs.map(function(r){return '<option value="'+e(r.avaliacao)+'"'+(r.avaliacao===state.assessment?' selected':'')+'>'+e(label(r))+'</option>';}).join('')+'</select></label><label>Barras por data<select data-ep="barMetric"><option value="media"'+(state.barMetric!=='controle'?' selected':'')+'>Resultado registrado</option><option value="controle"'+(state.barMetric==='controle'?' selected':'')+'>'+e(rotuloControle(rows))+'</option></select></label>'+referenceControl()+'</div><article class="ep-chart ep-comparison"><p class="ep-eyebrow">Todas as avaliações</p><h4>'+e(state.barMetric==='controle'?rotuloControle(rows):rows[0].variavel)+' por tratamento e data</h4>'+groupedChart(state.s,rows,state.barMetric)+figureActions('barras')+'</article><div class="ep-charts"><article class="ep-chart"><p class="ep-eyebrow">Evolução do ensaio</p><h4>'+e(rows[0].variavel)+' por data</h4>'+lineChart(rows)+figureActions('evolucao')+campoBotao(rows)+'</article><article class="ep-chart"><p class="ep-eyebrow">Comparação dos tratamentos</p><h4>Ranking · '+e(rows[0].variavel)+'</h4><p class="ep-caption">'+e(label(evs.find(function(r){return r.avaliacao===state.assessment;})))+'</p>'+ranking(rows)+figureActions('ranking')+'</article></div>'+climaCard(rows)+(w.setTimeout(climaPreencher,0),'');
}
/* Nota corrigida depois de lançada: o dossiê mostra o valor que vale e, ao
   lado, o lançado e cada troca com o motivo, tirados da trilha
   (vendor/historico-nota-core.js). Sem isso, o 18 corrigido saía igual a um
   18 lançado de primeira e o 15 só existia na trilha da ficha. */
function avEmCegamento(st,av){
 return !!(av&&av.duplaLeitura&&w.AvaliacaoCore&&typeof w.AvaliacaoCore.emCegamento==='function'&&w.AvaliacaoCore.emCegamento(st,av));
}
function corrigida(st,av,key,v,atual){
 if(avEmCegamento(st,av))return '';
 var H=w.HistoricoNotaCore;if(!H||!st||!av)return '';
 try{var hn=H.daNota(st,av.id,key,v,{atual:atual});if(!hn||!hn.mudancas||!hn.mudancas.length)return '';
  var lanc=hn.lancamento&&hn.lancamento.valor!==''?hn.lancamento.valor:'';
  return '<small class="ep-corrigida">↺ corrigida'+(lanc!==''?' · lançada '+e(String(lanc).replace('.',',')):'')+' · '+hn.mudancas.map(function(m){return e(H.rotulo(m));}).join(' · ')+'</small>';
 }catch(_e){return '';}
}
function rawTable(st,s){
 var rows=[];arr(st.avaliacoes).forEach(function(av,ai){if(state&&state.rawAv&&av.id!==state.rawAv)return;var avCega=avEmCegamento(st,av);s.tratamentos.forEach(function(t){for(var rep=1;rep<=Math.max(1,parseInt(st.numRepeticoes,10)||1);rep++){arr(av.variaveis).forEach(function(v){var row={key:t.id+'R'+rep,tratId:t.id,rep:rep};if(avCega){rows.push([e(date(av.data))+(av.hora?'<small>'+e(av.hora)+'</small>':''),e(t.id)+' · '+e(prodRot(t)),'R'+rep,e(v),'— (leitura dupla em andamento)']);return;}var value=typeof w._avNota==='function'?w._avNota(av,row,v,st):((av.notas||{})[row.key]||{})[v];var val=C.numero(value);rows.push([e(date(av.data))+(av.hora?'<small>'+e(av.hora)+'</small>':''),e(t.id)+' · '+e(prodRot(t)),'R'+rep,e(v),(val===null?(typeof w._avCelulaFora==='function'&&w._avCelulaFora(st,av,row,v)?'— (perdida ou não avaliada)':'— (sem nota)'):num(val))+corrigida(st,av,row.key,v,value)]);});}});});
 return (state&&state.rawAv?'<button class="con-btn" data-ep-source="">Mostrar todas as avaliações</button>':'')+(rows.length?table(['Avaliação','Tratamento','Repetição','Variável','Valor registrado'],rows)+ '<p class="con-note">— = sem valor. Valores na escala em que foram anotados. ↺ corrigida: a nota mudou depois de lançada; o valor lançado, cada troca e o motivo vêm da trilha BPL.</p>':empty('Nenhuma avaliação cadastrada.'));
}
/* Uma dobra por variável e um quadro por avaliação: média, DP, n e controle cabem
   no celular, sem coluna cortada e sem repetir o código do estudo em cada linha. */
function leituraEmAberto(st){
 return arr(st.avaliacoes).some(function(a){return avEmCegamento(st,a);});
}
function resultados(st,s){
 if(leituraEmAberto(st))return empty('Resultados provisórios. Aguardando o fim da leitura dupla.');
 var gs=groups(s);if(!gs.length)return empty('Nenhum resultado lançado neste estudo.');
 return gs.map(function(g,i){
  var rows=s.resultados.filter(function(r){return signature(r)===g.key;}),evs=evaluations(rows),un=unit(g.r),gan=ehGanho(rows);
  return '<details class="ep-var"'+(i===0?' open':'')+'><summary><b>'+e(varUn(g.r.variavel,un))+'</b><span>'+evs.length+(evs.length===1?' avaliação':' avaliações')+'</span></summary><div class="ep-datas">'+evs.slice().reverse().map(function(ev){
   var rs=rows.filter(function(r){return r.avaliacao===ev.avaliacao;}),d=daa(baseDAA(st,s),ev.data);
   return '<div class="ep-data"><h4>'+e(label(ev))+(ev.eficacia==='previa'||ev.momento||ev.rotuloMomento||d===null?'':' · '+d+' DAA')+'</h4><table><thead><tr><th scope="col">Tratamento</th><th scope="col">Média</th><th scope="col">DP</th><th scope="col">n</th><th scope="col">'+(gan?'vs. test.':'Controle')+'</th></tr></thead><tbody>'+s.tratamentos.map(function(t){
    var r=rs.find(function(x){return x.tratamento===t.id;});
    return '<tr><th scope="row"><b>'+e(t.id)+'</b> '+e(t.produto)+'<small>'+e([t.dose,t.metodo].filter(function(x){return x&&x!=='Não informado'&&x!=='—';}).join(' · '))+'</small></th>'+(r?'<td>'+num(r.media,2)+'</td><td class="f">'+num(r.dp,2)+'</td><td class="f">'+r.n+'</td><td>'+(r.controle==null?'—':(gan&&r.controle>0?'+':'')+num(r.controle,1)+' %')+'</td>':'<td>—</td><td>—</td><td>0</td><td>—</td>')+'</tr>';
   }).join('')+'</tbody></table></div>';}).join('')+'</div></details>';
 }).join('')+'<p class="con-note">n = unidades com valor. DP = desvio-padrão. Controle calculado contra a testemunha do estudo, na mesma avaliação.</p>';
}
function storedStats(st,s){
 if(leituraEmAberto(st))return '';
 var snap=st.estatisticaFinal;if(!snap)return '';
 return '<h4>Estatística preservada na finalização</h4><p class="con-note">'+e(snap.motor||'Motor registrado')+' · '+e(snap.gerado||'')+'. Valores do fechamento, sem recalcular o estudo.</p>'+arr(snap.itens).map(function(item){var r=item.stat||{};
 return '<h4>'+e(item.variavel)+' · '+e(date(item.data))+' '+e(item.momento||'')+(item.previa?' · prévia':'')+'</h4>'+(item.previa?'<p class="con-note">Prévia (antes da 1ª aplicação): espera-se igualdade entre os tratamentos; sem letras de comparação.</p>':'')+'<dl class="ep-facts">'+fact('p-valor',r.p==null?'Não disponível':fmtP(r.p))+fact('CV (%)',num(r.cv,2))+fact('DMS de Tukey',num(r.hsd))+'</dl>'+(item.previa?table(['Tratamento','Média'],arr(r.order).map(function(id){return [e(id)+' · '+e(tr(s,id).produto),num((r.tMean||{})[id])];})):table(['Tratamento','Média','Grupo'],arr(r.order).map(function(id){return [e(id)+' · '+e(tr(s,id).produto),num((r.tMean||{})[id]),e((r.letras||{})[id]||'—')];})));
 }).join('')+arr(snap.semAnalise).map(function(item){return '<p class="con-note">'+e(item.variavel)+' · '+e(date(item.data))+': '+e(item.porque||'Sem análise registrada')+'</p>';}).join('');
}
function fieldNotes(st,s){
 var notes=typeof w.notasDoEstudo==='function'?w.notasDoEstudo(s.qid,st):[];
 return notes.length?'<h4>Observações da área no período do estudo</h4>'+notes.map(function(note){var photo=typeof note.foto==='string'&&/^data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/=\s]+$/i.test(note.foto)?'<img class="ep-photo" loading="lazy" src="'+e(note.foto)+'" alt="'+e(note.titulo||'Registro fotográfico')+'">':'';return '<article class="con-painel"><h4>'+e(note.titulo||'Observação')+'</h4><p>'+e(date(String(note.criadoEm||'').slice(0,10)))+' · '+(note.resolvido?'Resolvida':'Aberta')+'</p><p class="ep-description">'+e(note.descricao||'')+'</p>'+(note.recomendacao?'<p>'+e(note.recomendacao)+'</p>':'')+photo+'</article>';}).join(''):'';
}
/* Relatórios completos, preservando as identidades projetadas do Conhecimento. */
/* Produto com código cego: a memória de cálculo guarda o nome de cada
   componente ("Azoxistrobina 1,8 mL"), e só o nome inteiro e os ativos do item
   eram trocados; o ativo saía no "Preparo da calda" (testadores 26/12, D1).
   Componente com item cego leva o código dele; nome que já aparece no nome
   protegido fica; o resto leva o código do tratamento. */
function cegarMemoria(st,s){
 var cegos={};arr(st.tratamentos).forEach(function(t){var safe=tr(s,t.id).produto;if(t.produto&&safe!==t.produto)cegos[t.id]=safe;});
 var it=w.ITENS||{},fin=!!(st&&st.finalizacao);
 function itemCego(c){if(fin||!c||!c.itemId)return null;var x=it[c.itemId];return x&&x.codigoCego?x:null;}
 var aps=arr(st.aplicacoes).map(function(a){
  if(!a)return a;
  var outA=a;
  var m=a.memoriaCalculo;
  if(Object.keys(cegos).length&&m&&Array.isArray(m.tratamentos)){
   var mt=m.tratamentos.map(function(t){var safe=t&&cegos[t.id];if(!safe)return t;
    var comps=arr(t.componentes).map(function(c){var item=c&&c.itemId&&it[c.itemId],nome=String(c&&c.nome||'');
     var cod=item&&item.codigoCego?item.codigoCego:(nome&&safe.indexOf(nome)>=0?nome:safe);
     var o=Object.assign({},c,{nome:cod});delete o.ia;delete o.ingredienteAtivo;delete o.ativos;return o;});
    return Object.assign({},t,{componentes:comps,produto:safe});});
   outA=Object.assign({},outA,{memoriaCalculo:Object.assign({},m,{tratamentos:mt})});
  }
  if(!fin&&Array.isArray(a.consumos)){
   var consMudou=false;
   var cons=a.consumos.map(function(c){var x=itemCego(c);if(!x)return c;consMudou=true;var o=Object.assign({},c);delete o.lote;delete o.loteCodigo;if(o.descricao)o.descricao=x.codigoCego;return o;});
   if(consMudou)outA=Object.assign({},outA,{consumos:cons});
  }
  return outA;
 });
 return Object.assign({},st,{aplicacoes:aps});
}
function cegarEstudoParaExport(st){
 if(!st||!leituraEmAberto(st))return st;
 var avs=arr(st.avaliacoes).map(function(av){
  if(!avEmCegamento(st,av))return av;
  return Object.assign({},av,{notas:{},bruto:{},avaliadores:{},_emCegamento:true});
 });
 var out=Object.assign({},st,{avaliacoes:avs,audit:[],auditLog:[]});
 delete out.estatisticaFinal;
 return out;
}
function _escReg(x){return String(x).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function _paresSigilo(st,s){
 var hidden=[],vistos={},itMap=w.ITENS||{};
 function add(nome,safe){
  if(typeof nome!=='string'||typeof safe!=='string')return;
  var n=nome.trim();if(!n||n===safe)return;
  var k=n.toLowerCase();if(vistos[k])return;
  vistos[k]=1;hidden.push([n,safe]);
 }
 function addAtivos(texto,safe){
  if(typeof texto!=='string'||!texto.trim())return;
  add(texto,safe);
  texto.split(/\s*\+\s*/).forEach(function(parte){
   var p=parte.trim();if(p.length>=4)add(p,safe);
   var base=p.replace(/\s*\([^)]*\)\s*/g,'').trim();if(base.length>=4)add(base,safe);
  });
 }
 arr(st.tratamentos).forEach(function(t){
  if(!t)return;
  var safe=tr(s,t.id).produto;
  var itemCego=(t.itemId&&itMap[t.itemId]&&itMap[t.itemId].codigoCego)||arr(t.componentes).some(function(c){return c&&c.itemId&&itMap[c.itemId]&&itMap[c.itemId].codigoCego;});
  if(safe&&(safe!==t.produto||itemCego)){
   add(t.produto,safe);add(t.produtoOriginal,safe);addAtivos(t.ia,safe);addAtivos(t.ingredienteAtivo,safe);
   arr(t.componentes).forEach(function(c){
    if(!c)return;
    var ci=c.itemId&&itMap[c.itemId],cod=(ci&&ci.codigoCego)||safe;
    var nC=String(c.nome||c.produto||'').trim();
    if((ci&&ci.codigoCego)||(nC&&safe.toLowerCase().indexOf(nC.toLowerCase())<0)){
     add(c.nome,cod);add(c.produto,cod);addAtivos(c.ia,cod);addAtivos(c.ingredienteAtivo,cod);
    }
   });
  }
 });
 Object.keys(itMap).forEach(function(k){
  var it=itMap[k];if(it&&it.codigoCego){add(it.nome,it.codigoCego);addAtivos(it.ativos,it.codigoCego);}
 });
 hidden.sort(function(a,b){return b[0].length-a[0].length;});
 return hidden.map(function(p){return [new RegExp(_escReg(p[0]),'gi'),p[1]];});
}
function protectedReport(value,st,s){
 var regs=_paresSigilo(st,s);
 if(!regs.length)return value;
 function clean(x){
  if(typeof x==='string'){regs.forEach(function(p){x=x.replace(p[0],function(){return p[1];});});return x;}
  if(Array.isArray(x))return x.map(clean);
  if(x&&typeof x==='object'){var out=Object.create(null);Object.keys(x).forEach(function(k){out[clean(k)]=clean(x[k]);});return out;}
  return x;
 }
 return clean(value);
}
/* Snapshot de leitura: um estudo, sem credenciais nem acervo de outros clientes. */
function exportContext(st,s){
 var regs=_paresSigilo(st,s),aberto=leituraEmAberto(st);
 function clean(v){
  if(typeof v==='string'){if(/^data:|^blob:/.test(v))return '[Arquivo binário não incluído nos campos; fotos locais são opcionais na exportação]';regs.forEach(function(p){v=v.replace(p[0],function(){return p[1];});});return v;}
  if(Array.isArray(v))return v.map(clean);
  if(v&&typeof v==='object'){var out=Object.create(null);Object.keys(v).forEach(function(k){if(/^(password|senha|access_token|refresh_token|token|apiKey|apikey|secret|credenciais)$/i.test(k))return;out[k]=clean(v[k]);});return out;}return v;
 }
 var q=w.data[s.qid]||{},lid=(w.QLOCAL||{})[s.qid],loc=(w.LOCAIS||{})[lid]||{};
 var context={local:{id:lid,nome:loc.nome},quadra:{id:s.qid,nome:s.quadra,tipo:q.tipo,cultura:q.cultura,solo:q.solo},geometria:(w.QGEO||{})[s.qid],vinculos:s.integracoes,consumos:s.consumos,custos:C.custo(s.consumos,s.integracoes),notas:typeof w.notasDoEstudo==='function'?w.notasDoEstudo(s.qid,st):[]};
 var findings=aberto?[]:(typeof w._forenseAchadosEstudo==='function'?w._forenseAchadosEstudo(st,s.qid):[]);
 /* O bioensaio (Potter, placa) entra no laudo com as mesmas contas do painel e os
    números do motor preservados; passa pelo mesmo cegamento que o resto. */
 var stExp=cegarMemoria(cegarEstudoParaExport(st),s);
 var analysis=aberto?null:analysisData(st,s),bioensaio=null;
 /* Leitura prévia (antes da aplicação) não tem letras no relatório, como no
    cartão e nas planilhas: nada foi aplicado ainda (revisão 20/12). */
 if(analysis&&typeof w._avEhPrevia==='function'){try{var _pv=arr(st.avaliacoes).filter(function(a){return a&&w._avEhPrevia(st,a);}).map(function(a){return a.id||a.data;});if(_pv.length)analysis=Object.assign({},analysis,{previas:_pv});}catch(err){}}
 try{if(typeof w.bioensaioRelatorio==='function')bioensaio=w.bioensaioRelatorio(s.qid,stExp,analysis,!!s.finalizado);}catch(err){bioensaio=null;}
 var evs=aberto?[]:arr(st.avaliacoes).concat(arr(st.aplicacoes)).map(function(a){return {id:a.id,data:a.data,achados:typeof w._forenseAchados==='function'?w._forenseAchados(a):[]};});
 return clean(protectedReport({schema:'agracta-relatorio-1',generated:new Date().toISOString(),projection:s,study:stExp,context:context,analysis:analysis,bioensaio:bioensaio,forensics:{estudo:findings,eventos:evs}},st,s));
}
function reportTree(value){
 if(value===null||value===undefined)return '<span>Não disponível</span>';
 if(typeof value!=='object')return '<span>'+e(typeof value==='boolean'?(value?'Sim':'Não'):value)+'</span>';
 var keys=Object.keys(value);if(!keys.length)return '<span>Sem registros</span>';
 var names={analise:'Análise',comparacao_medias:'Comparação de médias',descritiva:'Estatística descritiva',normalidade:'Normalidade',homogeneidade:'Homogeneidade',decisao:'Decisão do método',avisos:'Avisos',achados:'Achados',veredito:'Resumo da triagem',parametros:'Parâmetros',explicacao_inocente:'Explicação alternativa',executado:'Teste executado',na:'Inconclusivo'};
 return '<dl class="ep-report">'+keys.map(function(k){return '<div><dt>'+e(Array.isArray(value)?Number(k)+1:names[k]||k.replace(/_/g,' '))+'</dt><dd>'+reportTree(value[k])+'</dd></div>';}).join('')+'</dl>';
}
function analysisData(st,s){
 if(s.finalizado)return st.estatisticaFinal&&st.estatisticaFinal.avancado||null;
 return typeof w._bioestatSnapshotAvancado==='function'?w._bioestatSnapshotAvancado(s.qid,st):null;
}
/* O mesmo estado que o cartão mostra, em uma palavra: p da análise, nível da triagem. */
function seloAnalise(j,r){
 if(!r)return {t:'Pendente',c:''};
 if(r.ok!==true)return {t:'Erro',c:'erro'};
 if(j.modo==='forense'){var n=String((r.veredito||{}).nivel||'Calculado');if(/INSUFICIENTE/.test(n))return {t:'Poucos dados',c:'aviso'};return {t:/^SEM/.test(n)?'Sem sinais':n.charAt(0)+n.slice(1).toLowerCase(),c:/INVESTIGAR/.test(n)?'erro':/OBSERVAR|ATEN/.test(n)?'aviso':'ok'};}
 if(j.modo==='tempo')return {t:'Calculado',c:'ok'};
 var p=typeof w._bioestatP==='function'?w._bioestatP(r):null;
 return p==null||!isFinite(p)?{t:'Calculado',c:'ok'}:{t:p<0.001?'p < 0,001':'p = '+Number(p).toLocaleString('pt-BR',{maximumFractionDigits:3}),c:p<.05?'ok':''};
}
/* Um quadro por variável e data no lugar de vinte cartões em fila; a célula abre o cartão. */
function quadroAnalises(a){
 var jobs=arr(a.jobs),cel=function(j){var x=seloAnalise(j,a.results[j.jobKey]);return '<button type="button" class="ep-selo '+x.c+'" data-ep-job="'+e(j.jobKey)+'">'+e(x.t)+'</button>';};
 var est=jobs.filter(function(j){return j.modo!=='forense'&&j.modo!=='tempo'&&j.avId;}),fo=jobs.filter(function(j){return j.modo==='forense';}),h='';
 var uni=function(l){return l.filter(function(x,i){return l.indexOf(x)===i;});},vs=uni(est.map(function(j){return j.variavel;})),avs=uni(est.map(function(j){return j.avId;}));
 if(est.length>1)h+='<div class="con-scroll ep-quadro"><table><thead><tr><th scope="col">Variável</th>'+avs.map(function(id){return '<th scope="col">'+e(date(est.find(function(j){return j.avId===id;}).date).slice(0,5))+'</th>';}).join('')+'</tr></thead><tbody>'+vs.map(function(v){return '<tr><th scope="row">'+e(v)+'</th>'+avs.map(function(id){var j=est.find(function(x){return x.avId===id&&x.variavel===v;});return '<td>'+(j?cel(j):'<span aria-label="sem análise nesta data">—</span>')+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div><p class="con-note">Toque em um resultado para abrir. Traço: sem análise nesta data.</p>';
 if(fo.length>1)h+='<h4>Triagem forense</h4><ul class="ep-triagem">'+fo.map(function(j){return '<li><span>'+e(j.variavel)+'</span>'+cel(j)+'</li>';}).join('')+'</ul><p class="con-note">Um sinal pede conferência da origem dos dados. Não prova erro nem fraude, e a ausência de sinal não certifica os dados.</p>';
 return h?h+'<h4>Resultado de cada análise</h4>':'';
}
function analyses(st,s){
 if(leituraEmAberto(st))return empty('Análises ocultas durante a leitura dupla.');
 var a=analysisData(st,s), html='', falta=!a||arr(a.jobs).some(function(j){return !a.results[j.jobKey];});
 if(!s.finalizado&&typeof w._bioBotaoCalcular==='function')html+='<div class="ep-calcular'+(falta?' pri':'')+'">'+w._bioBotaoCalcular(s.qid,s.sid)+'</div>';
 if(!s.finalizado&&typeof w._bioestatEnsureStudy==='function')setTimeout(function(){if(state&&state.s.key===s.key)w._bioestatEnsureStudy(s.qid,s.sid);},0);
 if(!a)return empty(s.finalizado?'Este fechamento antigo não preservou o relatório avançado. A estatística disponível continua na seção Resultados.':'Motor estatístico indisponível nesta versão.');
 a=protectedReport(a,st,s);
 html+='<p class="con-note">'+(s.finalizado?'Relatórios preservados no fechamento de '+date(a.geradoEm.slice(0,10))+'.':'Cada resultado aparece quando a análise termina.')+'</p>';
 /* Variável toda igual não é erro de cálculo: é "sem variação", como no
    relatório e na prancha (testadores 26/12, D6). */
 var semVar=function(r){return typeof w._bioestatSemVariacao==='function'?w._bioestatSemVariacao(r):!!(r&&r.ok===false&&/Sem varia[çc][ãa]o residual/i.test(String(r.erro||'')));};
 var count={calculado:0,pendente:0,erro:0,semvar:0};arr(a.jobs).forEach(function(j){var r=a.results[j.jobKey];count[!r?'pendente':r.ok===true?'calculado':semVar(r)?'semvar':'erro']++;});
 html+='<div class="ep-analysis-counts" role="status">'+count.calculado+(count.calculado===1?' calculado':' calculados')+' · '+count.pendente+(count.pendente===1?' pendente':' pendentes')+' · '+count.erro+' com erro'+(count.semvar?' · '+count.semvar+' sem variação':'')+' · '+arr(a.indisponiveis).length+' sem comparação</div>';
 if(!s.finalizado&&count.erro&&!count.pendente)html+='<button class="con-btn" data-ep-action="retry">Tentar os cálculos novamente</button>';
 html+='<button class="con-btn" data-ep-action="download">Baixar dossiê de análises</button>';
 html+=quadroAnalises(a);
 var jobs=arr(a.jobs),abre=jobs.length<3?null:(jobs.filter(function(j){var r=a.results[j.jobKey];return j.modo!=='forense'&&j.modo!=='tempo'&&r&&r.ok===true;}).pop()||jobs[0]).jobKey;
 jobs.forEach(function(j){
  var r=a.results[j.jobKey], status=!r?'Pendente':r.ok===true?'Calculado':semVar(r)?'Sem variação':'Erro de cálculo', title=(j.modo==='forense'?'Triagem forense':j.modo==='tempo'?'Sobrevivência no tempo':'Estatística')+' · '+j.variavel+(j.date?' · '+momentoDe(st,j.avId,j.date):'');
  var sel=seloAnalise(j,r);
  html+='<details class="ep-analysis-card" data-report-key="'+e('cartao|'+j.jobKey)+'" data-ep-cartao="'+e(j.jobKey)+'"'+(abre===null||abre===j.jobKey?' open':'')+'><summary><h4>'+e(title)+'</h4><span class="ep-selo '+sel.c+'" title="'+status+'">'+e(sel.t)+'</span></summary>';
  if(j.avId)html+='<button class="con-btn" data-ep-source="'+e(j.avId)+'">Ver repetições desta avaliação</button>';
  /* A triagem forense roda sozinha no estudo em andamento: pendente é "calculando", não "toque no botão". */
  if(!r)html+='<p>'+(s.finalizado?'Não estava calculado no fechamento.':j.modo==='forense'?'Calculando no aparelho. Aparece aqui quando terminar.':'Toque em Iniciar cálculos estatísticos.')+'</p>';
  else if(r.ok!==true)html+='<p>'+e(r.erro||'O motor não retornou um relatório válido.')+'</p>';
  else{
   if(j.modo==='forense'){
    var v=r.veredito||{};
    /* O nível do motor (INVESTIGAR, OBSERVAR…) e a severidade de cada teste
       saíam como o código interno: "Dígito final · flag". */
    if(v.nivel)html+='<p><b>Resultado da triagem:</b> '+e(v.nivel.charAt(0)+v.nivel.slice(1).toLowerCase())+'</p>';
    html+='<p>'+e(v.resumo||'Consulte os testes e sua cobertura abaixo.')+'</p>';
    html+='<p>Testes executados: '+e(v.testes_executados==null?'Não informado':v.testes_executados)+' · Inconclusivos: '+e(v.testes_inconclusivos==null?'Não informado':v.testes_inconclusivos)+'</p>';
    html+=arr(r.achados).map(function(f){return '<details class="ep-finding"><summary>'+e(f.nome)+' · '+e(f.executado===false||f.severidade==='na'?'Não rodou':f.severidade==='clear'?'Sem sinal neste teste':f.severidade==='flag'?'Sinal forte':f.severidade==='watch'?'Atenção':'Conferir')+'</summary><p>'+e(f.leitura||'')+'</p><p>'+e(f.explicacao_inocente||'')+'</p></details>';}).join('');
   }else if(j.modo==='tempo'&&typeof w._bioestatTempoCard==='function')html+=w._bioestatTempoCard(j,r,s.qid,s.sid);
   /* qid/sid: sem eles o cartão não acha a avaliação e trata a prévia como resultado (letras e "vs test.") */
   else if(typeof w._bioestatResumoCard==='function')html+=w._bioestatResumoCard(j,r,s.qid,s.sid);
   html+='<details data-report-key="'+e(j.jobKey)+'"><summary>Relatório completo e parâmetros</summary>'+reportTree(r)+'</details>';
  }
  html+='</details>';
 });
 html+=arr(a.indisponiveis).map(function(j){return '<p class="con-note"><b>'+e(j.variavel)+' · '+e(date(j.date))+'</b>: '+e(j.motivo)+'</p>';}).join('');
 return html;
}
function localForensics(st,s){
 if(leituraEmAberto(st))return empty('Conferência disponível após a leitura dupla.');
 var out=[], globalFindings=typeof w._forenseAchadosEstudo==='function'?w._forenseAchadosEstudo(st,s.qid):[];
 arr(globalFindings).forEach(function(f){out.push({title:'Condução do estudo',f:f});});
 if(typeof w._forenseAchados==='function')arr(st.avaliacoes).concat(arr(st.aplicacoes)).forEach(function(av){arr(w._forenseAchados(av)).forEach(function(f){out.push({title:date(av.data),avId:arr(st.avaliacoes).includes(av)?av.id:null,f:f});});});
 out=protectedReport(out,st,s);
 return '<p>Conferência dos registros de campo. Um sinal pede revisão; não prova erro.</p>'+(out.length?out.map(function(x){return '<article class="ep-analysis-card"><h4>'+e(x.title)+'</h4><p>'+e(x.f.texto)+'</p>'+(x.avId?'<button class="con-btn" data-ep-source="'+e(x.avId)+'">Conferir valores desta avaliação</button>':'')+'</article>';}).join(''):empty('Nenhum alerta nas verificações locais disponíveis. Isso não indica que todos os testes forenses foram executados.'));
}
/* Visitas de BBCH da QUADRA (acompanhamento da cultura) dentro do período do
   ensaio: do início (1ª aplicação, ou o início previsto) até o último evento, ou
   até hoje se o estudo ainda corre. Só quando o estudo é da cultura da quadra —
   estudo com cultura própria não herda o estádio de outra planta. */
function acompanhamentoNoPeriodo(st,s,events){
 var q=(w.data||{})[s.qid]||{},A=w.AcompanhamentoCore;
 if(!A||!q.acomp)return [];
 if(String(st.cultura||q.cultura||'')!==String(q.cultura||''))return [];
 var pIso=typeof w._plantioIsoQ==='function'?w._plantioIsoQ(q.plantio):'';if(!pIso)return [];
 var ds=events.map(function(x){return String(x.data||'').slice(0,10);}).filter(function(d){return /^\d{4}-\d{2}-\d{2}$/.test(d);}).sort();
 var ini=ds[0]||String(st.dataInicio||'').slice(0,10),fim=s.finalizado?(ds[ds.length-1]||ini):'9999-12-31';
 if(!ini)return [];
 return A.doCiclo(q.acomp,q.cultura,pIso).filter(function(r){return r.data>=ini&&r.data<=fim;}).map(function(r){
  return {data:r.data,tipo:'BBCH da quadra',det:'BBCH '+r.bbch+(r.user?' · '+r.user:'')+(r.nota?' · '+r.nota:'')};
 });
}
/* Duas leituras no mesmo dia (72 e 96 HAT, por exemplo) tinham o mesmo
   rótulo: a data. O momento declarado vem junto quando existe. */
function momentoDe(st,avId,d){var av=arr(st.avaliacoes).filter(function(a){return a&&a.id===avId;})[0],m='';try{m=av&&typeof w.avRotuloMomento==='function'?w.avRotuloMomento(st,av):(av&&typeof w._momentoRotulo==='function'?w._momentoRotulo(av):'');}catch(x){m='';}return date(d)+(m&&/\d+\s*(?:DAA|DAT|HAT)/.test(m)?' · '+m:'');}
function timeline(st,s){
 var events=s.aplicacoes.map(function(a){var c=a.clima||{};return {data:a.data,tipo:'Aplicação',det:[c.temp==null?'':num(c.temp)+' °C',c.ur==null?'':'UR '+num(c.ur)+'%',c.vento==null?'':'Vento '+num(c.vento),c.fonte||''].filter(Boolean).join(' · ')||'Sem clima registrado'};});
 arr(st.avaliacoes).forEach(function(a){var m=momentoDe(st,a.id,a.data).slice(10).replace(/^ · /,'');events.push({data:a.data,tipo:'Avaliação'+(m?' · '+m:''),det:arr(a.variaveis).join(' · ')});});
 var nAc=acompanhamentoNoPeriodo(st,s,events);nAc.forEach(function(x){events.push(x);});
 events.sort(function(a,b){return String(a.data||'').localeCompare(String(b.data||''));});
 return '<p>Aplicações previstas: '+e(st.numAplicacoes||'Não informado')+' · registradas: '+s.aplicacoes.length+'. Avaliações cadastradas: '+arr(st.avaliacoes).length+'.'+(nAc.length?' Visitas de BBCH da quadra no período: '+nAc.length+'.':'')+'</p>'+table(['Data','Evento','Registro'],events.map(function(x){return [e(date(x.data)),e(x.tipo),e(x.det)];}));
}
function updateAnalyses(c){
 var ov=document.getElementById('conhecimentoOvl'),box=document.getElementById('ep-analysis-body');
 if(!state||!ov||ov.hidden||!box||state.s.qid!==c.qid||state.s.sid!==c.sid||state.s.finalizado)return;
 var st=arr((w.data[c.qid]||{}).estudos).find(function(x){return x.id===c.sid;});if(!st)return;
 var open=Array.from(box.querySelectorAll('details[open][data-report-key]')).map(function(x){return x.dataset.reportKey;});
 box.innerHTML=analyses(st,state.s);box.querySelectorAll('[data-report-key]').forEach(function(x){x.open=open.includes(x.dataset.reportKey);});
}

/* ------------------------------------------------------- fila de destaques ---
   Números que o dossiê já tem, ditos de uma vez. Nenhum deles é conta nova: a
   média é a das médias por tratamento que a projeção já traz, e "melhor" é o
   extremo pelo SENTIDO declarado da variável — não um teste. Por isso a fila
   diz sempre de QUAL avaliação está falando: sem a data, um número no topo
   vira uma verdade do estudo inteiro, e ele é de um dia só. */
/* A data-base do DAA é a do app inteiro (_pranchaBase): a 1ª aplicação FEITA;
   sem aplicação, o início previsto. Contar do início previsto deixava o dossiê
   dizendo "5 DAA" e o gráfico "3 DAA" para a mesma avaliação (uso 7). */
function baseDAA(st,s){
 var b='';
 (st&&Array.isArray(st.aplicacoes)?st.aplicacoes:[]).forEach(function(x){var d=String(x&&x.data||'').slice(0,10);if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&(!b||d<b))b=d;});
 return b||(s&&s.inicio)||(st&&st.dataInicio)||'';
}
function daa(inicio,quando){
 var a=/^\d{4}-\d{2}-\d{2}$/.test(inicio||'')?Date.parse(inicio+'T00:00:00Z'):NaN;
 var b=/^\d{4}-\d{2}-\d{2}$/.test(quando||'')?Date.parse(quando+'T00:00:00Z'):NaN;
 if(!Number.isFinite(a)||!Number.isFinite(b))return null;
 return Math.round((b-a)/864e5);
}
function destaque(valor,rotulo,detalhe){
 return '<div class="ep-kpi"><strong>'+valor+'</strong><span>'+e(rotulo)+'</span>'+(detalhe?'<small>'+e(detalhe)+'</small>':'')+'</div>';
}
/* Melhor tratamento PELA ANÁLISE (Victor, 23/12, R18): com a análise calculada,
   o destaque é o grupo de letra do melhor (média ajustada quando houver), não a
   média simples — T2 6,0 e T3 3,5 na mesma letra "a" não fazem do T3 o melhor.
   Sem análise, segue a média simples, com o rótulo de antes. */
function melhorPelaAnalise(st,s,avId,variavel,maior){
 var a=null; try{ a=analysisData(st,s); }catch(_e){}
 if(!a||!a.results) return null;
 var j=arr(a.jobs).find(function(x){ return x&&x.avId===avId&&x.variavel===variavel&&x.modo!=='forense'&&x.modo!=='tempo'; });
 var r=j&&a.results[j.jobKey]; if(!r||r.ok!==true) return null;
 var an=r.analise||{}, cm=r.comparacao_medias||{};
 var cmp=cm.controle||cm.ajustadas||cm.tukey||cm.scott_knott||null;
 if(cmp&&cm.snk&&cm.snk.escolhido) cmp=cm.snk;
 var letras=(cmp&&cmp.letras)||an.letras||{};
 var med=(cmp&&(cmp.medias_exibicao||cmp.medias))||null;
 if(!med||!Object.keys(letras).length) return null;
 var ids=Object.keys(med).filter(function(k){ return Number.isFinite(+med[k]); });
 if(!ids.length) return null;
 ids.sort(function(x,y){ return maior?(+med[y])-(+med[x]):(+med[x])-(+med[y]); });
 var best=ids[0], lb=String(letras[best]||'');
 if(!lb) return null;
 var grupo=ids.filter(function(k){ var l=String(letras[k]||''); return l.split('').some(function(c){ return lb.indexOf(c)>=0; }); });
 return {melhor:best, letras:letras, grupo:grupo, letra:lb, media:+med[best], ajustada:!an.transformacao&&(!!(cmp&&cmp===cm.ajustadas)||!!(cmp&&cmp.ajustadas)), metodo:(cmp&&cmp.metodo)||''};
}
/* A eficácia abre o dossiê: o controle que a projeção já traz, contra a testemunha
   da mesma avaliação. A letra e o grupo vêm da análise; sem ela, a frase diz que
   não houve teste. Só entra quando há controle calculado para o melhor. */
function eficacia(s,atual,id,pa,quando){
 var rb=atual.find(function(r){return r.tratamento===id;});
 if(!rb||rb.controle==null||!Number.isFinite(rb.controle))return '';
 var ganho=rb.eficacia==='ganho',nome=ganho?'diferença sobre a testemunha':rb.eficacia==='inibicao'?'inibição':'eficácia',ref=atual.find(function(r){return r.testemunha;});
 var com=atual.filter(function(r){return !r.testemunha&&r.controle!=null&&Number.isFinite(r.controle);}).sort(function(a,b){return b.controle-a.controle||String(a.tratamento).localeCompare(String(b.tratamento));});
 var sem=atual.filter(function(r){return com.indexOf(r)<0;}),teto=ganho?Math.max(1,...com.map(function(r){return Math.abs(r.controle);})):100,sinal=function(v){return (ganho&&v>0?'+':'')+num(v,1)+' %';};
 var linha=function(r){var t=tr(s,r.tratamento),tem=com.indexOf(r)>=0,l=pa&&pa.letras[r.tratamento]||'';
  return '<li><div><b>'+e(t.id)+'</b><span>'+e([t.produto,t.dose].filter(Boolean).join(' · '))+'</span><strong>'+(tem?sinal(r.controle):r.testemunha?'referência':'—')+'</strong></div>'+(tem?'<div class="ep-barra"><i style="width:'+Math.max(0,Math.min(100,r.controle/teto*100))+'%;background:'+color(s,t.id)+'"></i>'+(l?'<em>'+e(l)+'</em>':'')+'</div>':'')+'</li>';};
 var titulo=pa?(pa.grupo.length>1?'Melhor grupo: ':'Melhor tratamento: ')+pa.grupo.join(', ').replace(/, ([^,]*)$/,' e $1'):'Melhor tratamento: '+id;
 return '<section class="ep-efic" aria-label="Eficácia"><div class="ep-efic-r"><p>'+e(rb.variavel)+' · '+quando+'</p><h3>'+e(titulo)+'</h3><p class="ep-efic-n"><strong>'+sinal(rb.controle)+'</strong><span><b>'+nome+' do '+e(id)+'</b>'+e(prodRot(tr(s,id)))+'</span></p><p>Média '+num(rb.media,2)+' '+e(unit(rb))+(ref?', contra '+num(ref.media,2)+' '+e(unit(ref))+' na testemunha':'')+(pa?' · letra '+e(pa.letra):' · sem teste estatístico')+'.</p></div><div class="ep-efic-b"><ol>'+com.concat(sem).map(linha).join('')+'</ol><p class="con-note">'+(ganho?'Diferença em % sobre a testemunha.':rb.eficacia==='inibicao'?'Inibição do crescimento sobre a testemunha.':'Eficácia por '+(rb.eficacia==='ht'?'Henderson & Tilton':'Abbott')+'.')+(pa?' Letras iguais não diferem'+(pa.metodo?': '+e(pa.metodo):'')+'.':'')+'</p></div></section>';
}
function destaques(st,s,reps){
 var rows=selected(), evs=evaluations(rows), ultima=evs.length?evs[evs.length-1]:null;
 /* Os cartões do topo usam a avaliação mais nova com média em todos os
    tratamentos. Uma leitura em andamento (só a testemunha lida, por exemplo)
    dizia "Menor valor: a testemunha" (rodada de confirmação 6.4.8, N2). */
 try{
  var nTr=((s&&s.tratamentos)||[]).length;
  if(nTr>1) for(var _i=evs.length-1;_i>=0;_i--){
   var _ev=evs[_i], _n=rows.filter(function(r){return r.avaliacao===_ev.avaliacao&&Number.isFinite(r.media);}).length;
   if(_n>=nTr){ ultima=_ev; break; }
  }
 }catch(_e){}
 var h='',efic='';
 if(ultima){
  var atual=rows.filter(function(r){return r.avaliacao===ultima.avaliacao;});
  var vals=atual.map(function(r){return r.media;}).filter(function(v){return Number.isFinite(v);});
  var d=daa(baseDAA(st,s),ultima.data), quando=date(ultima.data)+(ultima.rotuloMomento?' · '+ultima.rotuloMomento:d===null?'':' · '+d+' DAA');
  if(vals.length){
   var media=vals.reduce(function(a,b){return a+b;},0)/vals.length;
   h+=destaque(num(media,2)+'<small> '+e(unit(ultima))+'</small>','Média de '+ultima.variavel,quando+' · média dos tratamentos');
  }
  var maior=ultima.sentido==='maior';
  var melhor=atual.filter(function(r){return Number.isFinite(r.media);})
    .sort(function(a,b){return maior?b.media-a.media:a.media-b.media;})[0];
  if(melhor){
   var t=tr(s,melhor.tratamento);
   /* Se o extremo for a própria testemunha, a fila diz isso em vez de chamar
      "melhor tratamento" o que não recebeu tratamento nenhum. */
   var inv=leituraInvalida(s,ultima.avaliacao,ultima.variavel);
   /* Leitura prévia (antes da 1ª aplicação) não tem "melhor": nada foi aplicado. */
   var prev=melhor.eficacia==='previa'||ultima.eficacia==='previa';
   var ext=maior?'Maior valor':'Menor valor';
   var pa=(!t.testemunha&&!prev&&!inv)?melhorPelaAnalise(st,s,ultima.avaliacao,ultima.variavel,maior):null;
   var idm=pa&&!tr(s,pa.melhor).testemunha?pa.melhor:melhor.tratamento;
   if(!t.testemunha&&!prev&&!inv)efic=eficacia(s,atual,idm,pa&&idm===pa.melhor?pa:null,quando);
   if(efic){}
   else if(pa && !tr(s,pa.melhor).testemunha){
    var tb=tr(s,pa.melhor);
    h+=destaque(e(pa.grupo.join(', ')),(pa.grupo.length>1?'Melhor grupo':'Melhor tratamento')+' · letra '+pa.letra,
      pa.melhor+' · '+prodRot(tb)+' · '+num(pa.media,2)+' '+unit(melhor)+(pa.ajustada?' (média ajustada)':'')+(pa.metodo?' · '+pa.metodo:'')+' · '+quando);
   }else
   h+=destaque(e(melhor.tratamento),t.testemunha?'Menor valor: a testemunha':(prev?ext:(inv?'Maior valor':'Melhor tratamento')),
     prodRot(t)+' · '+num(melhor.media,2)+' '+unit(melhor)+' · '+quando+(prev?' · leitura prévia, antes da aplicação':(inv?' · leitura inválida (testemunha acima do limite)':' · sem teste estatístico')));
  }
 }
 var avs=arr(st.avaliacoes);
 var concluidas=w.AvaliacaoCore.estudo(st).concluidas;
 h+=destaque(concluidas+'<small> de '+avs.length+'</small>','Avaliações concluídas','concluída = todos os valores previstos lançados');
 h+=destaque(num(s.tratamentos.length),'Tratamentos','')+destaque(num(reps),'Repetições previstas','');
 h+=destaque(num(s.tratamentos.length*reps),s.ambiente==='laboratorio'?(s.tipoEstudo==='Fungo in vitro'?'Placas':'Potes'):'Parcelas',s.tratamentos.length+' tratamentos × '+reps+' repetições');
 h+=destaque(num(s.resultados.reduce(function(a,r){return a+r.n;},0)),'Notas lançadas','');
 return efic+'<div class="ep-kpis">'+h+'</div>';
}

/* --------------------------------------------------------------- croqui ---
   A posição das parcelas vem de _avRowsForStudy, a MESMA fonte da grade de
   lançamento — inclusive a randomização salva. Sem essa função (dossiê aberto
   fora do app) o croqui não é desenhado: uma grade em ordem de cadastro,
   parecendo plano de campo, é pior que croqui nenhum.

   Os nomes vêm da PROJEÇÃO, nunca das linhas: a projeção é quem aplica o
   cegamento dos produtos. */
function croqui(st,s,reps){
 if(typeof w._avRowsForStudy!=='function')return '';
 var rows;
 try{ rows=arr(w._avRowsForStudy(st,true)); }catch(err){ return ''; }
 if(!rows.length)return '';
 var blocos=[],por={};
 rows.forEach(function(r){var n=Number(r.rep)||1;if(!por[n]){por[n]=[];blocos.push(n);}por[n].push(r);});
 var grade=blocos.map(function(n){
  /* Bloco pela letra, como no croqui do mapa e na grade (A, B, C…), e não
     "B1": a mesma parcela tinha nomes diferentes em cada tela (rodada 20/12). */
  var letra=(typeof w._repLetter==='function')?w._repLetter(n):String(n);
  return '<div class="ep-croqui-linha"><span class="ep-croqui-bloco" title="'+e('Bloco '+letra)+'">'+e(letra)+'</span>'+
   por[n].map(function(r){
    var t=tr(s,r.tratId);
    return '<i class="ep-croqui-parcela" style="background:'+color(s,r.tratId)+'" title="'+e(r.tratId+' · '+prodRot(t)+' · bloco '+letra)+'"><b>'+e(r.tratId)+'</b></i>';
   }).join('')+'</div>';
 }).join('');
 var legenda=s.tratamentos.map(function(t){
  return '<span><i style="background:'+color(s,t.id)+'"></i>'+e(t.id+' · '+prodRot(t))+(t.testemunha&&!/testemunha/i.test(t.produto||'')?' (testemunha)':'')+'</span>';
 }).join('');
 return '<aside class="ep-croqui"><h4>Croqui do experimento</h4>'+grade+
  '<div class="ep-croqui-legenda">'+legenda+'</div>'+
  '<p class="con-note">'+(st.randomizado?'Ordem randomizada salva do ensaio.':'Ordem dos tratamentos: a randomização não foi ativada neste estudo.')+
  ' '+e(blocos.length+' blocos × '+s.tratamentos.length+' tratamentos')+'.</p></aside>';
}

function render(s,parts){
 var st=arr((w.data[s.qid]||{}).estudos).find(function(x){return x.id===s.sid;})||{},p=st.protocolo||{},gs=groups(s);
 if(!state||state.s.key!==s.key)state={s:s,variable:gs[0]&&gs[0].key,assessment:''};else{state.s=s;if(!gs.some(function(g){return g.key===state.variable;}))state.variable=gs[0]&&gs[0].key;}
 var larga=telaLarga();
 var avs=arr(st.avaliacoes),reps=Math.max(1,parseInt(st.numRepeticoes,10)||1),pct=avs.length?Math.round(w.AvaliacaoCore.estudo(st).concluidas/avs.length*100):0;
 var h='<div class="ep-page"><div class="ep-top">'+w.agConhecimento.bot('voltar','‹ Estudos e resultados')+w.agConhecimento.bot('original','Ficha operacional','data-key="'+e(s.key)+'"')+'</div><header class="ep-hero"><div><p class="ep-eyebrow">Dossiê experimental · '+(s.ambiente==='laboratorio'?'Laboratório':'Campo')+'</p><h2>'+e(s.codigo)+'</h2><p>'+(s.ambiente==='laboratorio'?e([s.labTipo,s.alvo].filter(Boolean).join(' · ')||'Alvo não informado'):e(s.cultura||'Cultura não informada')+' · '+e(s.alvo||'Alvo não informado'))+'</p><p class="ep-location">'+e(s.local)+' / '+e(s.quadra)+'</p></div><div class="ep-progress"><span class="con-selo '+(s.finalizado?'finalizado':'em-execucao')+'">'+(s.finalizado?'Finalizado':'Em execução')+'</span><strong>'+pct+'<small>%</small></strong><span>das avaliações cadastradas concluídas</span><progress value="'+pct+'" max="100" aria-label="Preenchimento das avaliações">'+pct+'%</progress></div></header><div class="ep-acoes"><button type="button" class="con-btn primary" data-ep-action="report">Relatório completo e R</button><button type="button" class="con-btn" data-ep-action="charts">Gráficos e slides</button></div>'+destaques(st,s,reps)+'<div class="ep-corpo"><nav class="ep-nav" aria-label="Seções do estudo">'+(larga?[['campo','Ver no campo']]:[]).concat([['graficos','Gráficos'],['resultados','Resultados'],['analises','Análises'],['forense','Conferência'],['protocolo','Protocolo'],['brutos','Repetições'],['fotos','Fotos'],['conducao','Linha do tempo'],['ambiente','Ambiente'],['contexto','Contexto'],['custos','Custos'],['historico','Histórico']]).map(function(x){return '<a href="#ep-'+x[0]+'" data-ep-scroll="ep-'+x[0]+'">'+x[1]+'</a>';}).join('')+'</nav><div class="ep-secoes">';
 /* A vista do campo abre junto com o dossiê SÓ em tela larga. No celular ela continua
    atrás do botão em Gráficos: o módulo pesa, e quem está no talhão não deve
    baixá-lo sem pedir. Por isso também não há dois botões — em tela larga o
    de Gráficos some, aqui ele nem existe. */
 if(larga)h+=section('campo','Ver no campo','<div class="ep-campo-grid"><div id="ep-campo3d" class="ep-campo-host" aria-live="polite"><p class="con-empty">Montando a vista do campo…</p></div>'+croqui(st,s,reps)+'</div>');
 h+=section('graficos','Resultados em perspectiva','<div id="ep-charts-body">'+charts()+'</div>');
 h+=section('resultados','Resultados',resultados(st,s)+storedStats(st,s));
 h+=section('analises','Análise bioestatística e forense','<div id="ep-analysis-body">'+analyses(st,s)+'</div>');
 h+=section('forense','Conferência dos registros',localForensics(st,s));
 /* Bancada não tem série de aplicações, calda nem parcela de campo: lá o
    protocolo é o dia do tratamento, o pote e a arena. */
 var lab=s.ambiente==='laboratorio', opc=function(l,v){return v==null||v===''?'':fact(l,v);};
 var facts=lab?fact('Dia do tratamento',st.avalInicio?date(st.avalInicio)+(st.avalHora0?' · '+st.avalHora0:''):'')+fact('Delineamento',s.desenho)+fact('Método de aplicação',s.metodo)+opc('Unidade experimental',typeof w.arenaResumoTexto==='function'?w.arenaResumoTexto(st):'')+opc(st.tipoEstudo==='Fungo in vitro'?'Volume de meio':'Volume do pote',st.labVolumeMl?st.labVolumeMl+' mL':'')+opc('Cultivar',st.variedade||st.cultivar||p.cultivar)+opc('Protocolo de origem',st.protocoloOrigem&&st.protocoloOrigem.nome):fact('Início',inicioTexto(st,s))+fact('Delineamento',s.desenho)+fact('Método de aplicação',s.metodo)+fact('Cultivar',st.variedade||st.cultivar||p.cultivar)+fact('Aplicações previstas',st.numAplicacoes)+fact('Intervalo entre aplicações (dias)',st.intervaloDias)+fact('Parcela',medida(p.tamanhoParcela))+fact('Volume de calda',p.volumeCalda||p.volumeCaldaLHa&&p.volumeCaldaLHa+' L/ha'||(typeof w.volumeCaldaDoEstudo==='function'?w.volumeCaldaDoEstudo(st):''))+fact('Protocolo de origem',st.protocoloOrigem&&st.protocoloOrigem.nome);
 h+=section('protocolo','Protocolo e tratamentos',(st.descricao?'<p class="ep-description">'+e(st.descricao)+'</p>':'')+'<dl class="ep-facts">'+facts+'</dl>'+table(['Tratamento','Produto','Dose','Método','Referência'],s.tratamentos.map(function(t){var o=arr(st.tratamentos).filter(function(x){return x&&x.id===t.id;})[0];var ref=o&&typeof w.papelControleRotulo==='function'?w.papelControleRotulo(o):'';return [e(t.id),e(t.produto),e(t.dose||(t.testemunha?'—':'Não informada')),e(t.metodo),ref?e(ref):t.testemunha?'Testemunha':'—'];})));
 /* Desvios e emendas no dossiê: só havia a linha "Desvio de protocolo" no
    histórico, sem texto, data do fato nem impacto (testadores 26/12, E6). */
 if(arr(st.desvios).length||arr(st.emendas).length)h+=section('desvios','Desvios e emendas do protocolo',
  (arr(st.desvios).length?'<h4>Desvios</h4>'+table(['Data do fato','O que saiu do protocolo','Impacto','Registrado'],arr(st.desvios).map(function(d){return [e(d.data?date(d.data):'Não informada'),e(protectedReport(d.descricao||'',st,s)),e(protectedReport(d.impacto||'Não avaliado',st,s)),e(protectedReport((d.nome||d.por||'')+(d.registradoEm?' · '+date(String(d.registradoEm).slice(0,10)):''),st,s))];})):'')+
  (arr(st.emendas).length?'<h4>Emendas</h4>'+table(['Emenda','Versão','Motivo','Quando'],arr(st.emendas).map(function(m){return [e('Emenda '+(m.n||'')),e('v'+(m.versaoDe||'')+' → v'+(m.versaoPara||'')),e(protectedReport(m.motivo||'',st,s)),e(protectedReport((m.nome||m.por||'')+(m.em?' · '+date(String(m.em).slice(0,10)):''),st,s))];})):''));
 h+=section('brutos','Dados por repetição','<div id="ep-raw-body">'+rawTable(st,s)+'</div>');
 h+=section('fotos','Fotos','<p>As fotos das parcelas ficam na galeria deste aparelho.</p><button type="button" class="con-btn" data-ep-action="photos">Abrir galeria local e montar slides</button>');
 h+=section('conducao','Linha do tempo e execução',timeline(st,s));
 h+=section('ambiente','Ambiente e condução',parts.contexto+fieldNotes(st,s));
 h+=section('contexto','Identificação e vínculos',parts.integracoes);
 h+=section('custos','Consumo e custos',parts.custos);
 if(leituraEmAberto(st))h+=section('historico','Histórico do estudo',empty('Histórico oculto durante a leitura dupla.'));
 else {
 var audits=arr(st.audit||st.auditLog).slice().sort(function(a,b){return Number(b.ts||0)-Number(a.ts||0);});
 h+=section('historico','Histórico do estudo',(s.finalizado?'<p>Finalizado em '+e(s.finalizadoEm)+' · '+e(s.finalizadoPor||'Responsável não informado')+'</p>':'')+(audits.length?table(['Quando','Responsável','Ação','Detalhes'],audits.map(function(a){var dt=new Date(a.iso||a.ts),dx=a.details||a.detalhes||'',mo=a.meta&&a.meta.motivo||a.motivo||'';return [e(Number.isFinite(dt.getTime())?dt.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Sem data'),e(a.user||a.nome||'Não identificado'),e((typeof w._trilhaAcaoRotulo==='function'?w._trilhaAcaoRotulo(a.action||a.acao):(a.action||a.acao))||'Registro'),e(protectedReport(String(typeof dx==='string'?dx:'')+(mo&&String(dx).indexOf(mo)<0?' · Motivo: '+mo:''),st,s))];})):empty('Nenhum evento de auditoria disponível neste estudo.')));
 }
 /* O HTML ainda não está na página quando render() devolve: quem monta a
    vista espera o próximo instante, e desiste calado se o dossiê já mudou. */
 if(larga)w.setTimeout(montarCampo,0);
 return h+'</div></div></div>';
}
 document.addEventListener('change',function(ev){if(!state||!ev.target.matches('#conhecimentoOvl [data-ep]'))return;var k=ev.target.dataset.ep;if(k==='variable'){state.variable=ev.target.value;state.assessment='';}else if(k==='barMetric')state.barMetric=ev.target.value;else if(k==='reference')state.reference=ev.target.value;else if(k==='climaSerie')state.climaSerie=ev.target.value;else state.assessment=ev.target.value;var el=document.getElementById('ep-charts-body');if(el){el.innerHTML=charts();var select=el.querySelector('[data-ep="'+k+'"]');if(select)select.focus();}});
 document.addEventListener('click',function(ev){var link=ev.target.closest&&ev.target.closest('[data-ep-scroll]');if(link){ev.preventDefault();var el=document.getElementById(link.dataset.epScroll);if(el)el.scrollIntoView({behavior:w.matchMedia&&w.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});}});
 document.addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('#conhecimentoOvl [data-ep-job]');if(!b)return;var c=Array.from(document.querySelectorAll('[data-ep-cartao]')).find(function(x){return x.dataset.epCartao===b.dataset.epJob;});if(c){c.open=true;c.scrollIntoView({block:'start'});c.querySelector('summary').focus({preventScroll:true});}});
 /* Papel não tem o que tocar: tudo abre para imprimir e volta como estava. */
 w.addEventListener('beforeprint',function(){document.querySelectorAll('#conhecimentoOvl .ep-page details:not([open])').forEach(function(d){d.dataset.epFechada='1';d.open=true;});});
 w.addEventListener('afterprint',function(){document.querySelectorAll('[data-ep-fechada]').forEach(function(d){d.open=false;delete d.dataset.epFechada;});});
 document.addEventListener('click',showBar);document.addEventListener('focusin',showBar);
 function showBar(ev){var bar=ev.target.closest&&ev.target.closest('#conhecimentoOvl [data-ep-detail]');if(!bar)return;var output=bar.closest('.ep-grouped').querySelector('.ep-bar-detail');if(output)output.textContent=bar.dataset.epDetail;}
 document.addEventListener('click',function(ev){
 var b=ev.target.closest&&ev.target.closest('#conhecimentoOvl [data-ep-action],#conhecimentoOvl [data-ep-source]');if(!b||!state)return;
 var s=state.s,st=arr((w.data[s.qid]||{}).estudos).find(function(x){return x.id===s.sid;});if(!st)return;
 if(b.hasAttribute('data-ep-source')){state.rawAv=b.dataset.epSource;var box=document.getElementById('ep-raw-body');box.innerHTML=rawTable(st,s);box.scrollIntoView({block:'start'});return;}
 if(b.dataset.epAction==='charts'&&typeof w.openPranchaEstudo==='function'){
  var rows=selected();w.openPranchaEstudo(s.qid,s.sid,rows.length?rows[0].variavel:undefined,b.dataset.epVista||undefined);
  var ov=document.getElementById('prOvl');if(ov)ov.style.zIndex='4001';
 }
 // O relatório integral inclui as notas individuais e a trilha.
 if((b.dataset.epAction==='report'||b.dataset.epAction==='download') && leituraEmAberto(st)){
  alert('Aguarde o fim da leitura dupla para exportar o relatório.');return;
 }
 if(b.dataset.epAction==='report'&&typeof w.abrirRelatorioEstudo==='function')w.abrirRelatorioEstudo(exportContext(st,w.agConhecimento.projetar(s.qid,st,w.data[s.qid])));
 if(b.dataset.epAction==='photos'&&typeof w.abrirGaleriaFotos==='function')w.abrirGaleriaFotos(s);
 if(b.dataset.epAction==='campo')abrirCampo(s,st,b.dataset.epVariavel,b.dataset.epAvaliacao);
 if(b.dataset.epAction==='retry'&&typeof w._bioestatRepetir==='function')w._bioestatRepetir(s.qid,s.sid);
 if(b.dataset.epAction==='download'){
  var report=protectedReport(analysisData(st,s),st,s);if(!report)return;
  w._sinergistaSaveBlob(new Blob([JSON.stringify({estudo:s.codigo,tratamentos:s.tratamentos.map(function(t){return {id:t.id,produto:t.produto,dose:t.dose};}),analises:report},null,2)],{type:'application/json'}),'agracta-dossie-'+String(s.codigo).replace(/[^a-z0-9_-]/gi,'_')+'.json');
 }
});
 /* SOB DEMANDA. campo-3d.js e .css NÃO estão no index.html: quem só trabalha
    no campo nunca os baixa nem os interpreta. Entram no primeiro clique, e o
    service worker os pré-carrega para o segundo clique funcionar offline. */
 var campoCarregando=null;
 function carregarCampo(){
  if(w.abrirCampo3D)return Promise.resolve();
  if(campoCarregando)return campoCarregando;
  campoCarregando=new Promise(function(ok,falha){
   if(!document.querySelector('link[data-ag="campo-3d"]')){
    var css=document.createElement('link');css.rel='stylesheet';css.href='campo-3d.css?v=12';
    css.dataset.ag='campo-3d';document.head.appendChild(css);
   }
   var js=document.createElement('script');js.src='campo-3d.js?v=24';
   js.onload=function(){w.abrirCampo3D?ok():falha(Error('O módulo carregou sem registrar a vista.'));};
   js.onerror=function(){campoCarregando=null;falha(Error('Não foi possível carregar a vista do campo. Sem conexão, ela só abre depois de ter sido aberta uma vez neste aparelho.'));};
   document.head.appendChild(js);
  });
  return campoCarregando;
 }
 /* Monta a vista embutida do topo. Só em tela larga, uma vez por pintura do dossiê,
    e falha dizendo o que houve — um retângulo vazio no topo pareceria defeito
    do estudo, não do módulo que não chegou. */
 function montarCampo(){
  var host=document.getElementById('ep-campo3d');
  if(!host||host.dataset.montado==='1'||!state)return;
  var s=state.s, st=arr((w.data[s.qid]||{}).estudos).find(function(x){return x.id===s.sid;});
  /* Estudo sem avaliação e avaliação sem variável são respondidos pela PRÓPRIA
     vista, com o motivo escrito lá. Duplicar a checagem aqui criaria duas
     explicações para a mesma falta, e uma delas envelheceria. */
  if(!st){host.innerHTML='<p class="con-empty">Este estudo não está mais disponível neste aparelho.</p>';return;}
  host.dataset.montado='1';
  var rows=selected();
  carregarCampo().then(function(){
   if(!host.isConnected)return;
   w.abrirCampo3D(s,st,{hospedeiro:host,variavel:rows.length?rows[0].variavel:undefined});
  }).catch(function(err){
   host.dataset.montado='';
   host.innerHTML='<p class="con-empty">'+e(err.message||'Não foi possível carregar a vista do campo.')+'</p>';
  });
 }
 function abrirCampo(s,st,variavel,avaliacao){
  carregarCampo().then(function(){
   w.abrirCampo3D(s,st,{variavel:variavel||undefined,avaliacao:avaliacao||undefined});
  }).catch(function(err){w.agConhecimento.msg(err.message||'Não foi possível abrir a vista do campo.');});
 }
 w.AgEstudoPagina={render:render,comparar:comparison,atualizarAnalises:updateAnalyses,exportar:exportContext};
})(window);
