/* VOLTAR PARA A QUADRA NÃO PODE REABRIR O ESTUDO SOZINHO
 *
 * "Voltar" fecha a ficha do estudo mas mantém curSid. Dois repintares em
 * segundo plano reabriam a ficha quando terminavam: o resultado da estatística
 * (o indicador #bioAutoStatus continua no DOM da ficha fechada e contava como
 * "aberta") e a chegada das culturas do Agrofit. Só repintam com a ficha
 * realmente aberta.
 *
 * Rodar: node tests/test_voltar_quadra.js
 */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),{JSDOM}=require('jsdom');
const src=require('./_fonte_app.cjs')();
function pega(nome){const i=src.indexOf('function '+nome+'(');assert(i>=0,nome);let j=i,d=0,viu=false;for(;j<src.length;j++){if(src[j]==='{'){d++;viu=true;}else if(src[j]==='}'){d--;if(viu&&d===0){j++;break;}}}return src.slice(i,j);}
const dom=new JSDOM('<!doctype html><div id="sdOvl" class="sd-overlay"><div id="sdPnl"><div id="bioAutoStatus"></div></div></div>',{runScripts:'outside-only'}),w=dom.window,d=w.document;
w.eval('var curV="Q1",curSid="S1",_bioRefreshT=null,_bioRefreshFim=false,_bioRefreshUlt=0,_BIO_REPINTAR_MS=600;function _bioestatStatusNaTela(){}'+
  pega('_estudoNaTela')+pega('_bioFichaOcupada')+pega('_bioRepintarFicha')+pega('_bioestatRefreshOpen'));
const abriu=[];w.openStudyDetail=(q,s)=>abriu.push(q+'/'+s);
const espera=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  /* Ficha fechada (voltou para a quadra), com o indicador ainda no DOM. */
  w._bioestatRefreshOpen({qid:'Q1',sid:'S1',status:'ready'});await espera(200);
  assert.equal(abriu.length,0,'ficha fechada: o resultado da estatística não reabre o estudo');
  /* Ficha aberta: repinta. */
  d.getElementById('sdOvl').classList.add('open');
  w._bioestatRefreshOpen({qid:'Q1',sid:'S1',status:'ready'});await espera(200);
  assert.deepEqual(abriu,['Q1/S1'],'ficha aberta: repinta com o resultado');
  /* Fechou durante o intervalo de 120 ms: não reabre. */
  w._bioestatRefreshOpen({qid:'Q1',sid:'S1',status:'ready'});d.getElementById('sdOvl').classList.remove('open');await espera(200);
  assert.equal(abriu.length,1,'fechou antes do repintar: não reabre');
  /* Resultado de outro estudo: não mexe na tela. */
  d.getElementById('sdOvl').classList.add('open');
  w._bioestatRefreshOpen({qid:'Q1',sid:'S2',status:'ready'});await espera(200);
  assert.equal(abriu.length,1,'resultado de outro estudo não repinta este');
  /* Cálculo em andamento: 20 resultados seguidos refazem a ficha no máximo uma
     vez por intervalo (aqui 600 ms; no app 6 s), e não a cada resultado. */
  abriu.length=0;
  for(let i=0;i<10;i++){ w._bioestatRefreshOpen({qid:'Q1',sid:'S1',status:'running'}); await espera(20); }
  assert.ok(abriu.length<=1,'durante o cálculo, 10 resultados seguidos não refazem a ficha 10 vezes');
  for(let i=0;i<10;i++){ w._bioestatRefreshOpen({qid:'Q1',sid:'S1',status:'running'}); await espera(20); }
  await espera(700);
  assert.ok(abriu.length<=2,'durante o cálculo, a ficha é refeita no máximo uma vez por intervalo ('+abriu.length+')');
  /* Grade de avaliação aberta: espera ela fechar. */
  abriu.length=0; w._avEditing=true;
  w._bioestatRefreshOpen({qid:'Q1',sid:'S1',status:'ready'});await espera(300);
  assert.equal(abriu.length,0,'com a grade de avaliação aberta, não refaz a ficha por baixo');
  w._avEditing=false; await espera(1700);
  assert.equal(abriu.length,1,'fechou a grade: refaz uma vez');
  /* Culturas do Agrofit: o repintar passa pela mesma conferência. */
  const pv=pega('protocoloVerificaHtml');
  assert.match(pv,/_agrofitCultCarregar\(function\(\)\{\s*if\(_estudoNaTela\(/,'culturas do Agrofit só repintam com a ficha aberta');
  console.log('Voltar para a quadra: estatística e Agrofit não reabrem o estudo; com a ficha aberta, repintam OK.');
})().catch(e=>{console.error(e);process.exit(1);});
