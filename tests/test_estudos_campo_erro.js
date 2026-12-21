/* Um estudo com dado inesperado não apaga a página de Estudos (21/12). */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const w=new JSDOM('<body></body>',{runScripts:'outside-only'}).window;
const d=w.document;
const bom={id:'a',codigo:'S1',dataInicio:'2026-06-01',avaliacoes:[]}, ruim={id:'b',codigo:'S2',dataInicio:'2026-06-01',avaliacoes:[]};
const relatos=[];
Object.assign(w,{
  ic:()=>'',esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),
  LOCAIS:{L:{nome:'Fazenda'}},localAtivo:'L',quadrasAtivas:()=>['Q'],
  data:{Q:{estudos:[bom,ruim]}},
  studyCultura:()=>'Soja',quadraNome:q=>q,estudoFinalizado:()=>false,
  AvaliacaoCore:{avaliacao:()=>({complete:true})},
  studyEventsV2:s=>{ if(s.id==='b') throw new Error('dado inesperado'); return []; },_agEstaDispensado:()=>false,
  today0:()=>new Date(),daysBetween:()=>0,isQuadraLab:()=>false,_stxToast:()=>{},
  AgractaRuntime:{report:(k,m)=>relatos.push(m)}
});
w.console.error=()=>{};
w.matchMedia=()=>({matches:false,addEventListener(){}});
w.eval(fs.readFileSync('estudos-campo.js','utf8'));
w.abrirEstudosCampo();
const cards=d.querySelectorAll('.ec-card');
assert.equal(cards.length,2,'os dois estudos aparecem, mesmo com erro ao montar um deles');
assert.match(cards[1].textContent,/S2/,'o estudo com erro aparece pelo código');
assert.match(cards[1].textContent,/Conferir/,'e marcado para conferir');
assert.ok(relatos.some(m=>/S2: dado inesperado/.test(m)),'o erro vai para Versão e diagnóstico');
console.log('Estudos: um estudo com erro não apaga a lista OK.');
