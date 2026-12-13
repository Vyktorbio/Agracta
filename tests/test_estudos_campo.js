/* Catálogo operacional: mesmas fichas do mapa e mesmas leituras da agenda. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const w=new JSDOM('<body><div class="top-bar-right"><button id="btnAgenda" class="btn-today"></button></div><div id="todayOvl"></div></body>',{runScripts:'outside-only'}).window;
const d=w.document, $=s=>d.querySelector(s);
const study={id:'a',codigo:'S1',dataInicio:'2026-06-01',alvo:'Ferrugem <img src=x>',avaliacoes:[{ok:true},{ok:false}]};
let opened;
Object.assign(w,{
  ic:()=>'',esc:s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),
  LOCAIS:{L:{nome:'Fazenda'}},localAtivo:'L',quadrasAtivas:()=>['Q'],
  data:{Q:{estudos:[study,{id:'b',codigo:'S2',cultura:'Algodão',final:true}]},outra:{estudos:[study]}},
  studyCultura:s=>s.cultura||'Soja',quadraNome:q=>q,estudoFinalizado:s=>s.final,
  AvaliacaoCore:{avaliacao:(_,a)=>({complete:a.ok})},
  studyEventsV2:()=>[{type:'eval',date:new Date(),realizada:false}],_agEstaDispensado:()=>false,
  today0:()=>new Date(),daysBetween:()=>0,openStudyDetail:(...ids)=>opened=ids,
  openStudyEdit:(...ids)=>opened=ids,isQuadraLab:()=>false,_stxToast:()=>{}
});
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event("close"));};
w.eval(fs.readFileSync('estudos-campo.js','utf8'));
w.openSearch=()=>{};
w.openToday=()=>$('#todayOvl').classList.add('open');
w.closeToday=()=>$('#todayOvl').classList.remove('open');
const inject=fs.readFileSync('app.js','utf8').match(/function injectTopbarButtons\(\)\{[\s\S]*?^\}/m)[0];
w.eval(inject+';injectTopbarButtons();injectTopbarButtons();');
for(const selector of ['.top-bar-right #btnAgenda','.top-bar-right #ec-launch','.top-bar-right #agResultados','#ec-tools .btn-search']){
  assert.equal(d.querySelectorAll(selector).length,1,selector);
}
$('#ec-launch').click();
$('[data-nav="1"]').click();
assert.ok($('#todayOvl.open'));
assert.ok(!$('#estudosCampo'));
$('#ec-launch').click();
assert.ok(!$('#todayOvl.open'));
assert.ok($('#estudosCampo'));
const context=d.createElement('div');
w.AvaliacaoCore.estudo=s=>({concluidas:s.avaliacoes.filter(a=>a.ok).length,avaliacoes:s.avaliacoes.length});
context.innerHTML=w.contextoDeCampo('Q',{...study,codigo:'<img src=x>'},false);
assert.equal(context.querySelector('img'),null);
assert.equal(context.querySelector('strong').textContent,'<img src=x> · Soja · Q');
context.innerHTML=w.contextoDeCampo('Q',{...study,codigo:'<img src=x>'},true);
assert.equal(context.querySelector('strong').textContent,'Soja · Q','na ficha o banner não repete o código do título');
assert.equal(context.querySelector('.fc-count'),null,'nem as avaliações da etapa 4');
assert.ok(context.querySelector('.fc-banner .ec-image'));
w.isQuadraLab=q=>q==='Lab';
w.estudoLabTipo=(_,s)=>s.labArea||'Entomologia';
w.labTipoIcone=()=> 'frasco';
context.innerHTML=w.contextoDeCampo('Lab',study);
assert.ok(context.querySelector('.fc-lab'));
assert.equal(context.querySelector('strong').textContent,'S1 · Laboratório · Lab','laboratório sem disciplina na tela');
context.innerHTML=w.contextoDeCampo('Lab',{...study,tipoEstudo:'Mortalidade'});
assert.equal(context.querySelector('strong').textContent,'S1 · Mortalidade · Lab','o ensaio no lugar da cultura');
assert.equal(context.querySelector('.fc-count,.ec-image'),null);
const open=()=>w.abrirEstudosCampo();
const input=(selector,value)=>{const e=$(selector);e.value=value;e.dispatchEvent(new w.Event('input',{bubbles:true}));};
open();open();
assert.equal(d.querySelectorAll('.ec-card').length,2);
assert.equal($('.ec-card img'),null);
assert.match($('.ec-progress').textContent,/1 de 2 avaliações50%/);
assert.equal(d.querySelectorAll('#ec-side [data-study]').length,1);
input('#ec-search','algodao');
assert.match($('.ec-card').textContent,/Concluído/);
input('select[name=year]','2026');
assert.ok($('.ec-empty'));
$('#ec-clear').click();
input('select[name=crop]','Soja');
w.dispatchEvent(new w.Event('agracta:cloud-ready'));
assert.equal(d.querySelectorAll('.ec-card').length,1);
$('.ec-card').click();assert.deepEqual(opened.slice(0,2),['Q','a']);
assert.equal(opened[2].filters[0],'Soja');
assert.ok(!$('#estudosCampo'));
open();$('[data-action=new]').click();$('[data-field]').click();assert.deepEqual(opened,['Q',null]);
open();
input('#ec-search','Soja');
$('[data-action=new]').click();
study.codigo='S1 atualizado';
w.dispatchEvent(new w.Event('agracta:cloud-ready'));
assert.ok($('#ec-picker').open);
$('[data-action=cancel]').click();
assert.equal($('#ec-search').value,'Soja');
assert.match($('.ec-card').textContent,/S1 atualizado/);
w.data.Q.estudos=[];$('.ec-card').click();assert.ok($('.ec-empty'));
w.fecharEstudosCampo();
w.quadrasAtivas=()=>['Lab'];
w.data.Lab={cultura:'Soja',estudos:[{...study,labArea:'Fitopatologia',tipoEstudo:'Fungo in vitro'}]};
open();input('#ec-search','in vitro');
assert.ok($('.ec-card .fc-lab'));
assert.equal($('.ec-card .ec-image'),null);
assert.match($('.ec-card strong').textContent,/Fungo in vitro/);
assert.doesNotMatch($('.ec-card').textContent,/Fitopatologia|Entomologia|Nematologia/);
w.fecharEstudosCampo();w.close();
/* Novo estudo aberto pelo catálogo: cancelar ou salvar volta ao catálogo. */
{const app=require('fs').readFileSync(require('path').join(__dirname,'..','app.js'),'utf8');
 const ec=require('fs').readFileSync(require('path').join(__dirname,'..','estudos-campo.js'),'utf8');
 assert.match(ec,/w\._origemNovoEstudo=previous; openStudyEdit\(id,null\)/);
 assert.match(app,/function closeStudyEditV2\(\)\{[\s\S]{0,400}_origemNovoEstudo[\s\S]{0,200}abrirEstudosCampo\(_orNovo\)/);
 assert.match(app,/openStudyDetail\(curV,s\.id,_orNovo\|\|undefined\)/);}
