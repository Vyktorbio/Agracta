/* LÁPIDE DE QUADRA DE QUEM NÃO PODE EXCLUIR (revisão de acesso, 19/12/2026).
 *
 * Qualquer membro grava config/main e apaga quadras/* (o técnico exclui quadra
 * VAZIA pela tela). Pondo na nuvem a lápide de uma quadra COM estudos — ou
 * apagando o documento da quadra — ele fazia o aparelho do supervisor, na
 * mescla seguinte, apagar os estudos com a credencial dele.
 *
 * O que vale agora (firebase-sync.js, buildState e _p2pSemPapel):
 *  - estudo cujo documento de quadra sumiu continua na leitura da nuvem;
 *  - lápide de quadra que ainda tem estudo na nuvem não vale (quem pode
 *    excluir apaga os estudos no mesmo envio);
 *  - a lápide que o próprio aparelho pôs continua valendo;
 *  - lápide de quadra vazia continua valendo (o técnico exclui a dele);
 *  - lápide de quadra não viaja por P2P.
 * O banco (firestore.rules) passa a recusar apagar config/main sem o papel
 * de restaurar: tests/revisao-rules.cjs.
 * Rodar: node tests/test_lapide_quadra.js */
var fs = require('fs');
var vm = require('vm');
function elStub(){
  return new Proxy(function(){}, {
    get: function(t, k){
      if(k === 'style') return {};
      if(k === 'classList') return {add:function(){},remove:function(){},toggle:function(){},contains:function(){return false;}};
      if(k === 'value' || k === 'textContent' || k === 'innerHTML') return '';
      if(k === 'children' || k === 'childNodes') return [];
      return elStub();
    },
    set: function(){ return true; },
    apply: function(){ return elStub(); }
  });
}
var store = {};
var context = {
  console: console, Promise: Promise, setTimeout: setTimeout, clearTimeout: clearTimeout,
  setInterval: function(){}, clearInterval: function(){}, Date: Date, JSON: JSON,
  Object: Object, Array: Array, String: String, Number: Number, Math: Math, RegExp: RegExp,
  Error: Error, isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat,
  encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
  escape: escape, unescape: unescape, Buffer: Buffer,
  alert: function(){}, confirm: function(){ return true; }, prompt: function(){ return ''; }
};
context.window = context; context.globalThis = context; context.self = context;
context.btoa = function(s){ return Buffer.from(s, 'binary').toString('base64'); };
context.atob = function(s){ return Buffer.from(s, 'base64').toString('binary'); };
context.localStorage = {
  getItem: function(k){ return store[k] == null ? null : store[k]; },
  setItem: function(k, v){ store[k] = String(v); },
  removeItem: function(k){ delete store[k]; }
};
context.sessionStorage = { getItem: function(){ return null; }, setItem: function(){} };
context.location = { reload: function(){}, href: '', search: '', hash: '' };
context.navigator = { onLine: true, userAgent: 'node', serviceWorker: {register: function(){ return Promise.resolve(); }, addEventListener: function(){}} };
context.document = new Proxy({}, {
  get: function(t, k){
    if(k === 'createElement' || k === 'getElementById' || k === 'querySelector' || k === 'createElementNS') return function(){ return elStub(); };
    if(k === 'querySelectorAll' || k === 'getElementsByClassName' || k === 'getElementsByTagName') return function(){ return []; };
    if(k === 'addEventListener' || k === 'removeEventListener') return function(){};
    if(k === 'body' || k === 'documentElement' || k === 'head') return elStub();
    if(k === 'visibilityState') return 'visible';
    if(k === 'cookie') return '';
    return elStub();
  }
});
context.addEventListener = function(){}; context.removeEventListener = function(){};
context.requestAnimationFrame = function(){};
context.matchMedia = function(){ return {matches:false, addListener:function(){}, addEventListener:function(){}}; };
context.fetch = function(){ return Promise.resolve({json: function(){ return Promise.resolve({}); }}); };

vm.createContext(context);
/* mesma ordem do index.html: app.js primeiro, adaptador do Firebase depois */
vm.runInContext(require('./_fonte_app.cjs')(), context, {filename: 'app.js'});
vm.runInContext(fs.readFileSync('firebase-sync.js', 'utf8'), context, {filename: 'firebase-sync.js'});

var n = 0;
function ok(c, m){ if(!c){ console.log('  FALHA ' + m); process.exitCode = 1; throw new Error(m); } n++; console.log('  ok   ' + m); }
var F = context.AgractaFirebase;
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function estado(data, delQ){
  return {data: Object.assign({__config: {}}, data), qgeo:{Q1:[[0,0],[0,1],[1,1]]}, qgeots:{Q1:10}, georef:null, georefts:0,
    locais:{}, qlocal:{}, qnome:{}, qnomets:{}, qlocalts:{}, locaists:{}, randomizacoes:[], notas_campo:[],
    _deletedQuadras: delQ || {}, _deletedLocais:{}, _deletedNotas:{}, rev:1};
}
var comEstudo = {Q1: {cultura:'soja', estudos:[{id:'S1', codigo:'E1', aplicacoes:[], avaliacoes:[]}]}};
var flatBom = F.splitState(estado(clone(comEstudo)));

console.log('\n[1] lápide posta por quem não podia (estudos ainda na nuvem)');
var flatAtaque = clone(flatBom);
flatAtaque.config.main.deletedQuadras = {Q1: 2000000000000};
var nuvem = F.buildState(clone(flatAtaque), {rev: 2});
ok(!nuvem._deletedQuadras.Q1, 'a leitura da nuvem ignora a lápide de quadra com estudo');
ok(nuvem.data.Q1 && nuvem.data.Q1.estudos.length === 1, 'e o estudo continua lá');
var local = estado(clone(comEstudo));
var merged = context.cloudMerge(clone(local), nuvem);
ok(merged.data.Q1 && merged.data.Q1.estudos.length === 1 && !merged._deletedQuadras.Q1, 'a mescla do supervisor mantém a quadra e os estudos');
var flatNovo = F.splitState(merged);
ok(flatNovo.estudos[Object.keys(flatBom.estudos)[0]], 'nada de apagar estudos/* no envio seguinte');
ok(!(flatNovo.config.main.deletedQuadras || {}).Q1, 'e o envio seguinte tira a lápide falsa da configuração');

console.log('\n[2] documento da quadra apagado (sem lápide)');
var flatSemQuadra = clone(flatBom); flatSemQuadra.quadras = {};
var nuvem2 = F.buildState(clone(flatSemQuadra), {rev: 3});
ok(nuvem2.data.Q1 && nuvem2.data.Q1.estudos.length === 1 && nuvem2.data.Q1.estudos[0].id === 'S1', 'o estudo sem documento de quadra não some da leitura');
var envio2 = F.splitState(context.cloudMerge(estado({}), nuvem2));
ok(Object.keys(envio2.estudos).length === 1, 'aparelho sem cópia local não apaga o estudo órfão');
ok(Object.keys(envio2.quadras).length === 1, 'e devolve o documento da quadra');

console.log('\n[3] o que continua valendo');
var localQueApagou = estado({}, {Q1: 3000000000000}); delete localQueApagou.qgeo.Q1; delete localQueApagou.qgeots.Q1;
var m3 = context.cloudMerge(localQueApagou, F.buildState(clone(flatBom), {rev: 2}));
ok(!m3.data.Q1 && m3._deletedQuadras.Q1 === 3000000000000, 'a lápide que este aparelho pôs (quem pode excluir) apaga a quadra com estudos');
var flatVazia = clone(flatBom); flatVazia.estudos = {}; flatVazia.config.main.deletedQuadras = {Q1: 3000000000000};
var nuvem4 = F.buildState(clone(flatVazia), {rev: 4});
ok(nuvem4._deletedQuadras.Q1 === 3000000000000, 'lápide de quadra vazia (o técnico excluiu a dele) vale');
var m4 = context.cloudMerge(estado({Q1: {cultura:'soja', estudos: []}}), nuvem4);
ok(!m4.data.Q1, 'e a mescla tira a quadra vazia dos outros aparelhos');

console.log('\n[4] P2P');
var recebido = {data: {__config: {}}, _deletedQuadras: {Q1: 5, Q2: 6}};
F.p2pSemPapel(recebido, {data: {__config: {}}, _deletedQuadras: {Q9: 1}});
ok(JSON.stringify(recebido._deletedQuadras) === '{"Q9":1}', 'lápide de quadra não chega por P2P (fica a deste aparelho)');

console.log('\nlápide de quadra: ' + n + ' verificações OK.');
