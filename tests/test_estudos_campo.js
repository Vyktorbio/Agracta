/* Catálogo operacional: mesmas fichas do mapa e mesmas leituras da agenda. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const w=new JSDOM('<body><button id="ec-launch"></button><button id="agResultados"></button></body>',{runScripts:'outside-only'}).window;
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
w.HTMLDialogElement.prototype.close=function(){this.open=false;};
w.eval(fs.readFileSync('estudos-campo.js','utf8'));
const context=d.createElement('div');
w.AvaliacaoCore.estudo=s=>({concluidas:s.avaliacoes.filter(a=>a.ok).length,avaliacoes:s.avaliacoes.length});
context.innerHTML=w.contextoDeCampo('Q',{...study,codigo:'<img src=x>'},true);
assert.equal(context.querySelector('img'),null);
assert.equal(context.querySelector('strong').textContent,'<img src=x> · Soja · Q');
assert.equal(context.querySelector('.fc-count').textContent,'1 de 2 avaliações concluídas');
assert.ok(context.querySelector('.fc-banner .ec-image'));
w.isQuadraLab=q=>q==='Lab';
context.innerHTML=w.contextoDeCampo('Lab',study);
assert.ok(context.querySelector('.fc-lab'));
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
open();w.data.Q.estudos=[];$('.ec-card').click();assert.ok($('.ec-empty'));
w.fecharEstudosCampo();w.close();
