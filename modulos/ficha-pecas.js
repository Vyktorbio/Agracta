/* AGRACTA — PEÇAS DA FICHA DO ESTUDO (visual Consolidada, 6.2.0)
 *
 * O que a ficha mostra de um jeito novo, sem decidir nada do estudo: a linha do
 * tempo, o menu de três pontos de cada linha, a grade de ferramentas e as
 * seções que abrem e fecham (equipe, garantia da qualidade, trilha).
 * As datas vêm de studyEventsV2 e do registro; aqui só se desenha.
 *
 * Script clássico, carregado antes do app.js. Ao carregar, define funções e
 * liga um toque no documento, que fecha o menu de três pontos aberto.
 */
/* Janela que abre, ou troca de estudo, começa do alto. Repintada, fica onde estava. */
function fpTopo(ov,chave){
  if(!ov) return; var nova=!ov.classList.contains('open')||ov.getAttribute('data-de')!==chave; ov.setAttribute('data-de',chave);
  if(!nova) return;
  var alto=function(){ ov.scrollTop=0; if(ov.firstElementChild) ov.firstElementChild.scrollTop=0; };
  alto();
  /* Ainda escondida, o navegador ignora a rolagem e, ao abrir, devolve a de antes:
     a avaliação abria no meio depois de uma aplicação rolada (tela, 27/12). */
  if(!ov.classList.contains('open')) (window.requestAnimationFrame||setTimeout)(alto);
}
function fpMenu(itens,rotulo){
  itens=(itens||[]).filter(Boolean); if(!itens.length) return '';
  return '<details class="fp-mais"><summary aria-label="'+esc(rotulo||'Mais ações')+'" title="'+esc(rotulo||'Mais ações')+'">'+ic('pontos',20)+'</summary><div class="fp-mais-l">'+
    itens.map(function(i){ return '<button type="button"'+(i.perigo?' class="perigo"':'')+' onclick="'+i.onclick+'" aria-label="'+esc(i.aria||i.rotulo)+'">'+esc(i.rotulo)+'</button>'; }).join('')+'</div></details>';
}
/* itens: {rotulo, icone, onclick, titulo, ligado, attrs}. `attrs` já vem escapado. */
function fpFerramentas(itens){
  itens=(itens||[]).filter(Boolean); if(!itens.length) return '';
  return '<section class="fp-ferr" aria-label="Ferramentas"><div class="sd-section-title">Ferramentas</div><div class="fp-ferr-g">'+
    itens.map(function(i){ return '<button type="button" class="fp-bt'+(i.ligado?' active':'')+'" onclick="'+i.onclick+'"'+(i.titulo?' title="'+esc(i.titulo)+'"':'')+(i.attrs||'')+'>'+ic(i.icone,20)+'<span>'+esc(i.rotulo)+'</span></button>'; }).join('')+'</div></section>';
}
/* Fechada, a seção diz em uma linha o que tem dentro; aberta, continua aberta
   quando a ficha é repintada (salvar uma inspeção repinta tudo). */
var _fpAbertas={};
function fpDobra(chave,titulo,icone,resumo,html){
  if(!html) return '';
  return '<details class="fp-dobra" data-fp="'+esc(chave)+'"'+(_fpAbertas[chave]?' open':'')+'><summary>'+ic(icone,20)+
    '<span class="fp-tx"><b>'+esc(titulo)+'</b>'+(resumo?'<small>'+esc(resumo)+'</small>':'')+'</span>'+ic('seta',20)+'</summary><div class="fp-dentro">'+html+'</div></details>';
}
function _fpResumoEquipe(study){
  try{ var r=window.GestaoCore&&GestaoCore.responsavel(study); return r?('responsável: '+(_gtNome(r.email,r.nome)||r.email)):'nenhum responsável definido'; }catch(e){ return ''; }
}
function _fpResumoGq(study){
  try{ var r=GqCore.resumo(GqCore.doEstudo(study),_gqHoje()); if(!r.total) return 'nenhuma inspeção planejada';
    return r.total+' '+_nP(r.total,'inspeção','inspeções')+(r.atrasadas?', '+r.atrasadas+' com a data passada':(r.achadosAbertos?', '+r.achadosAbertos+' '+_nP(r.achadosAbertos,'achado em aberto','achados em aberto'):'')); }catch(e){ return ''; }
}
function _fpResumoTrilha(study){ var n=(study.audit||[]).length; return n?(n+' '+_nP(n,'registro','registros')):'nenhum registro'; }
/* LINHA DO TEMPO. Dois eixos: aplicações em cima, avaliações embaixo. A
   aplicação feita fica na data em que foi feita; a prevista, na data prevista.
   O que a agenda dispensou não aparece. */
function fpLinhaPontos(study,hoje){
  var out=[], fin=(typeof estudoFinalizado==='function')&&estudoFinalizado(study);
  var dt=function(v){ var d=pD(isoToBR(v))||pD(v); return d&&!isNaN(d)?d:null; };
  (study.aplicacoes||[]).forEach(function(a){ var d=dt(a&&a.data); if(d) out.push({tipo:'apl',data:d,feita:true}); });
  var evs=[]; try{ evs=studyEventsV2(study)||[]; }catch(e){}
  evs.forEach(function(ev){
    if(ev.type==='apl'&&ev.realizada) return;
    if(!ev.realizada&&typeof _agEstaDispensado==='function'){ try{ if(_agEstaDispensado(study,ev)) return; }catch(e){} }
    if(!ev.date||isNaN(ev.date)) return;
    out.push({tipo:ev.type,data:ev.date,feita:!!ev.realizada,parcial:!!(ev.progresso&&ev.progresso.started&&!ev.realizada),atrasada:!fin&&!ev.realizada&&daysBetween(hoje,ev.date)<0});
  });
  out.sort(function(a,b){ return a.data-b.data; });
  if(!fin){ var p=out.filter(function(x){ return !x.feita&&!x.atrasada; })[0]; if(p) p.proxima=true; }
  return out;
}
function fpLinhaTempoHtml(study){
  var hoje=today0(), ps=fpLinhaPontos(study,hoje); if(ps.length<2) return '';
  var ini=ps[0].data, total=daysBetween(ini,ps[ps.length-1].data); if(!(total>0)) return '';
  var pos=function(d){ return Math.round(daysBetween(ini,d)/total*1000)/10; };
  var h='', tem={}, ult=-99, datas='';
  ps.forEach(function(p){
    var x=pos(p.data), cls=p.tipo==='apl'?'apl':'av', est=p.feita?'feita':(p.atrasada?'atrasada':(p.proxima?'proxima':'prevista'));
    tem[p.tipo]=1; tem[est]=1;
    h+='<i class="fp-pt '+cls+' '+est+'" style="left:'+x+'%"></i>';
    /* Só as datas que cabem: rótulo em cima de rótulo não se lê. */
    if(x-ult>=19&&(x>=99.9||x<=81)){ datas+='<span style="left:'+x+'%">'+esc(fD(p.data).slice(0,5))+'</span>'; ult=x; }
  });
  var hj=daysBetween(ini,hoje), noMeio=hj>=0&&hj<=total&&!((typeof estudoFinalizado==='function')&&estudoFinalizado(study));
  var fala=ps.map(function(p){ return (p.tipo==='apl'?'aplicação ':'avaliação ')+fD(p.data)+(p.feita?' feita':(p.atrasada?' atrasada':' prevista')); }).join('; ');
  var leg=function(k,t){ return '<span><i class="fp-pt '+k+'"></i>'+t+'</span>'; };
  return '<section class="fp-linha"><div class="fp-tempo" role="img" aria-label="'+esc('Linha do tempo: '+fala+'.')+'">'+
    (tem.apl?'<div class="fp-eixo apl"></div>':'')+(tem.eval?'<div class="fp-eixo av"></div>':'')+
    (noMeio?'<div class="fp-hoje" style="left:'+pos(hoje)+'%"><b>hoje</b></div>':'')+h+'<div class="fp-datas">'+datas+'</div></div>'+
    '<div class="fp-leg">'+(tem.apl?leg('apl','Aplicação'):'')+(tem.eval?leg('av','Avaliação'):'')+(tem.feita?leg('av feita','Feita'):'')+(tem.proxima?leg('av proxima','Próxima'):'')+(tem.atrasada?leg('av atrasada','Atrasada'):'')+'</div></section>';
}
/* As aplicações que faltam, na data prevista, embaixo das registradas. */
function fpAplicacoesPrevistas(study){
  var evs=[]; try{ evs=studyEventsV2(study).filter(function(ev){ return ev.type==='apl'&&!ev.realizada&&!_agEstaDispensado(study,ev); }); }catch(e){}
  var hoje=today0();
  return evs.map(function(ev){ var d=daysBetween(hoje,ev.date);
    return '<div class="evento-prevista"><span class="evento-tipo">APL '+ev.idx+'</span><span class="evento-data">'+esc(fD(ev.date))+'</span><span class="fp-selo'+(d<0?' erro':'')+'">'+(d<0?'Atrasada '+Math.abs(d)+'d':(d===0?'Hoje':'Prevista'))+'</span></div>'; }).join('');
}
/* "quarta-feira, em 4 dias" */
function fpQuando(data,diff){
  var s=['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'][data.getDay()];
  return s+', '+(diff===0?'hoje':(diff===1?'amanhã':(diff===-1?'atrasada 1 dia':(diff<0?'atrasada '+Math.abs(diff)+' dias':'em '+diff+' dias'))));
}
function fpDataHtml(data){
  if(!data||isNaN(data)) return '';
  return '<span class="fp-data" title="'+esc(fD(data))+'"><b>'+data.getDate()+'</b>'+['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][data.getMonth()]+'</span>';
}
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('click',function(ev){
    var t=ev.target, dentro=t&&t.closest?t.closest('.fp-mais'):null;
    Array.prototype.forEach.call(document.querySelectorAll('.fp-mais[open]'),function(d){ if(d!==dentro||(t.closest('.fp-mais-l button'))) d.removeAttribute('open'); });
  },true);
  document.addEventListener('toggle',function(ev){ var d=ev.target; if(d&&d.classList&&d.classList.contains('fp-dobra')) _fpAbertas[d.getAttribute('data-fp')]=d.open; },true);
}
