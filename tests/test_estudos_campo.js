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
w.matchMedia=()=>({matches:true,addEventListener(){}});
w.eval(fs.readFileSync('estudos-campo.js','utf8'));
w.openSearch=()=>{};
w.openToday=()=>$('#todayOvl').classList.add('open');
w.closeToday=()=>$('#todayOvl').classList.remove('open');
const inject=require('./_fonte_app.cjs')().match(/function injectTopbarButtons\(\)\{[\s\S]*?^\}/m)[0];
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
w.fecharEstudosCampo();
// Painel compartilhado com Resultados, limitado aos estudos filtrados.
w.ConhecimentoCore=require('../vendor/conhecimento-core.js');
w.eval(fs.readFileSync('integracoes.js','utf8'));
const dia=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
w.quadrasAtivas=()=>['Q'];
w.data.Q.estudos=[
  {...study,id:'a',codigo:'Primeiro',avaliacoes:[{id:'v1',data:dia(-1)}]},
  {...study,id:'b',codigo:'Segundo',_ts:Date.now(),avaliacoes:[
    {id:'v2',data:dia(7)},{id:'v3',data:dia(8)},{id:'v4',data:dia(-2),ok:true}
  ]}
];
w.quickRegisterAvaliacao=(...args)=>opened=args;
open();
const resumo=()=>Array.from(d.querySelectorAll('#ec-side .con-resumo strong'),el=>el.textContent);
assert.deepEqual(resumo(),['1','1','1','0'],'planejado não conta como em execução');
/* O Primeiro não teve aplicação e a avaliação dele já passou: atrasado sem início (6.5.0, N8). */
assert.match($('#ec-side .con-resumo').textContent,/de 2 estudos, 1 atrasado sem início/);
input('#ec-search','Segundo');
assert.deepEqual(resumo(),['1','0','1','0']);
assert.equal($('#ec-side [data-con=estudo] b').textContent,'Segundo');
$('#ec-side [data-av=v2]').click();
assert.deepEqual(opened,['Q','b','','v2']);
open();
w.data.Q.estudos[0].avaliacoes=[];
$('#ec-side [data-av=v1]').click();
assert.equal($('#ec-side [data-av=v1]'),null);
assert.deepEqual(opened,['Q','b','','v2']);
w.fecharEstudosCampo();
{ /* atrasado na aplicação e na avaliação aparece nos dois filtros */
  const antes=w.studyEventsV2, dias=w.daysBetween, velho=new Date(Date.now()-9*864e5);
  w.daysBetween=(a,b)=>Math.round((b-a)/864e5); w.studyEventsV2=s=>s.id==='b'?[{type:'eval',date:velho,realizada:false},{type:'app',date:velho,realizada:false}]:[];
  open();
  const st=$('select[name=status]');
  assert.ok(['Aplicação atrasada','Avaliação atrasada','Atrasado'].every(v=>Array.from(st.options).some(o=>o.value===v)));
  input('select[name=status]','Avaliação atrasada');
  assert.equal(d.querySelectorAll('.ec-card').length,1);
  w.fecharEstudosCampo(); w.studyEventsV2=antes; w.daysBetween=dias;
}
// Agenda: reabrir não duplica a barra. A sincronização invalida atalhos antigos.
const host=$('#todayOvl');
w.openToday();
for(let n=0;n<2;n++)w.agNavegacao(host,1,w.closeToday,true);
assert.equal(host.querySelectorAll('.ec-navigation button').length,6);
assert.equal(host.querySelector('[aria-current=page]').textContent,'Agenda');
assert.equal(host.querySelectorAll('.ec-context').length,1);
opened=null;
w.data.Q.estudos[1].avaliacoes[0].id='nova';
host.querySelector('[data-av=v2]').click();
assert.equal(opened,null);
assert.ok($('#todayOvl.open'));
w.data.Q.estudos[1].avaliacoes[0].id='atual';
w.dispatchEvent(new w.Event('agracta:cloud-ready'));
assert.equal(host.querySelector('[data-av=nova]'),null);
host.querySelector('[data-av=atual]').click();
assert.deepEqual(opened,['Q','b','','atual']);
assert.ok(!$('#todayOvl.open'));
w.openToday();
host.querySelector('[data-nav="2"]').click();
assert.ok(!$('#todayOvl.open'));
assert.ok($('#estudosCampo'));
w.fecharEstudosCampo();w.close();
/* Novo estudo aberto pelo catálogo: cancelar ou salvar volta ao catálogo. */
{const app=require('./_fonte_app.cjs')();
 const ec=require('fs').readFileSync(require('path').join(__dirname,'..','estudos-campo.js'),'utf8');
 assert.match(ec,/w\._origemNovoEstudo=previous; openStudyEdit\(id,null\)/);
 assert.match(app,/function closeStudyEditV2\(\)\{[\s\S]{0,400}_origemNovoEstudo[\s\S]{0,200}abrirEstudosCampo\(_orNovo\)/);
 assert.match(app,/openStudyDetail\(curV,s\.id,_orNovo\|\|undefined\)/);}
