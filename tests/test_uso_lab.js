/* Uso no navegador (rodada 9): laboratório e dossiê do estudo.
 *  - cartão do estudo de nematologia mostra amostras (fila/entregues), não tratamentos;
 *  - "Editar laboratório"/"Editar quadra" em letra normal;
 *  - ✕ redondo nas janelas de cálculo (.calc-box .calc-x), com toque de 44 px.
 * Rodar: node tests/test_uso_lab.js */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;console.log('  ok    '+m);};
const app=fs.readFileSync('app.js','utf8'),ui=fs.readFileSync('ui-campo.css','utf8'),
  idx=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8');

const i=app.indexOf("quadraLabTipo(qid)==='Nematologia'&&typeof nemAmostras==='function'");
ok(i>0,'cartão do estudo reconhece laboratório de nematologia');
const trecho=app.slice(i,i+900);
ok(/nemAmostras\(study\)/.test(trecho)&&/nemResumo\(study\)/.test(trecho),'conta amostras pelo resumo do laboratório');
ok(/'amostra','amostras'/.test(trecho)&&/na fila/.test(trecho)&&/'entregue','entregues'/.test(trecho),'mostra amostras, fila e entregues');
ok(/\}else\{/.test(trecho),'estudo de campo continua com tratamentos e avaliações');
ok(/'Editar laborat&oacute;rio':'Editar quadra'/.test(app),'botão da ficha em letra normal');
ok(!/'EDITAR LABORAT|'EDITAR QUADRA'/.test(app),'sem "EDITAR" em maiúsculas');

ok(/\.calc-box \.calc-x\{position:relative;background:none!important;border:none!important/.test(ui),'✕ das janelas de cálculo sem caixa quadrada');
ok(/\.calc-box \.calc-x::after\{[^}]*border-radius:50%/.test(ui),'✕ com círculo, como Hoje/Agenda/nota');
ok(/html\.light \.calc-box \.calc-x::after/.test(ui),'círculo também no tema claro');
ok(/\.calc-box \.calc-x\{min-width:44px/.test(ui),'toque de 44 px mantido');
ok(ui.lastIndexOf('.calc-box .calc-x{position:relative')>ui.indexOf('.calc-box .calc-x{min-width:44px'),'regra nova vem depois da antiga (vence)');

{const v=(idx.match(/app\.js\?v=(\d+)/)||[])[1];ok(+v>=275&&sw.includes('app.js?v='+v)&&/ui-campo\.css\?v=(2[2-9]|[3-9]\d)/.test(idx),'versões novas na página e no cache');}
console.log('\n'+n+' verificações ok');
