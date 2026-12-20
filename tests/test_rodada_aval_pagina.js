/* Rodada de avaliação (5.5.8) — página do estudo e dossiê.
 *
 *  V2. A projeção do dossiê (integracoes.js) e a tabela de valores da página
 *      (estudo-pagina.js) chamavam _avNota SEM o estudo, e a parcela perdida
 *      entrava na média: T2 com R4 perdida (90) saía 30 em vez de 10, e a
 *      eficácia 25% em vez de 75%.
 *  V5. Ao escolher outra testemunha no gráfico de barras, a linha com
 *      Henderson-Tilton era recalculada pelo Abbott. Com a testemunha do
 *      cadastro fica o H-T; com outra, a barra some (o H-T dela pede a prévia).
 * Rodar: node tests/test_rodada_aval_pagina.js
 */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs');
let JSDOM;try{({JSDOM}=require('jsdom'));}catch{console.log('PULADO: jsdom não está instalado.');process.exit(0);}
(async()=>{
const dom=new JSDOM('<!DOCTYPE html><html><body></body></html>',{url:'https://agracta.test',runScripts:'outside-only'}),w=dom.window,d=w.document;
['vendor/conhecimento-core.js','vendor/avaliacao-core.js','integracoes.js','estudo-pagina.js'].forEach(p=>w.eval(fs.readFileSync(p,'utf8')));
const src=require('./_fonte_app.cjs')();
w.eval(src.match(/function _avNota\([^]*?\n}/)[0]);w.eval(src.match(/function _pctCtrl\([^]*?\n}/)[0]);
w.ITENS={};w.QLOCAL={Q1:'l'};w.LOCAIS={l:{nome:'Iracemápolis'}};w.save=()=>{throw Error('Leitura não salva');};w.openStudyDetail=()=>{};
const q=x=>d.querySelector(x),qa=x=>Array.from(d.querySelectorAll(x)),change=(sel,val)=>{q(sel).value=val;q(sel).dispatchEvent(new w.Event('change',{bubbles:true}));};
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;console.log('  ok    '+m);};

console.log('\nV2. Parcela perdida fora da projeção e da tabela da página');
const s={id:'S1',codigo:'E1',numRepeticoes:4,desenho:'dbc',tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'A'}],aplicacoes:[],
  parcelasPerdidas:[{key:'T2R4',desde:'2026-11-05',motivo:'gado'}],
  avaliacoes:[{id:'a1',data:'2026-11-10',variaveis:['Severidade'],tipos:{Severidade:'pct'},varcfg:{},
    notas:{T1R1:{Severidade:'40'},T1R2:{Severidade:'40'},T1R3:{Severidade:'40'},T1R4:{Severidade:'40'},
           T2R1:{Severidade:'10'},T2R2:{Severidade:'10'},T2R3:{Severidade:'10'},T2R4:{Severidade:'90'}}}]};
w.data={Q1:{estudos:[s]}};
const p=w.agConhecimento.projetar('Q1',s,w.data.Q1),t2=p.resultados.find(r=>r.tratamento==='T2');
ok(t2.media===10&&t2.n===3,'dossiê: T2 com média 10 em 3 parcelas (a perdida fica fora)');
ok(t2.controle===75,'dossiê: eficácia de T2 75%, a mesma do cartão do estudo');
w.abrirConhecimento({qid:'Q1',sid:'S1'});
const linhaR4=qa('#ep-raw-body tr').find(tr=>/T2/.test(tr.textContent)&&/R4/.test(tr.textContent));
ok(linhaR4&&!/90/.test(linhaR4.textContent)&&/—/.test(linhaR4.textContent),'dados por repetição: a parcela perdida sai como — (não 90)');

console.log('\nV5. Testemunha escolhida no gráfico e Henderson-Tilton');
w.eval(src.match(/function _pctCtrl\([^]*?\n}/)[0]);
/* Método e eficácia do app simulados: H-T na contagem, com valor que o Abbott não dá. */
w._avMetodoEficacia=()=>({metodo:'ht'});
w._avEficacia=(st,av,v,tid)=>({T2:60,T3:30})[tid];
const h={id:'S9',codigo:'HT',numRepeticoes:1,desenho:'dbc',tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'A'},{id:'T3',produto:'B'}],aplicacoes:[],
  avaliacoes:[{id:'b1',data:'2026-11-12',variaveis:['Pulgões'],tipos:{'Pulgões':'contagem'},varcfg:{},notas:{T1R1:{'Pulgões':40},T2R1:{'Pulgões':10},T3R1:{'Pulgões':20}}}]};
w.data={Q1:{estudos:[h]}};
w.abrirConhecimento({qid:'Q1',sid:'S9'});
change('[data-ep="barMetric"]','controle');
ok(JSON.stringify(qa('.ep-grouped .ep-bar').map(x=>Number(x.dataset.value)))==='[60,30]','cadastro: barras com o H-T de cada tratamento');
change('[data-ep="reference"]','T1');
const abbott=w._pctCtrl(40,10,'menor','contagem');
ok(abbott!==60,'o Abbott daria outro número ('+abbott+')');
ok(JSON.stringify(qa('.ep-grouped .ep-bar').map(x=>Number(x.dataset.value)))==='[60,30]','escolher a testemunha do cadastro mantém o H-T (não troca pelo Abbott)');
change('[data-ep="reference"]','T3');
ok(qa('.ep-grouped .ep-bar').length===0,'outra testemunha: sem barra de H-T calculada pelo Abbott');
w.close();
console.log('\n'+n+' verificações OK — rodada de avaliação: página do estudo e dossiê.');
})().catch(e=>{console.error(e);process.exit(1);});
