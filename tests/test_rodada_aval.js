/* Rodada de avaliação (5.5.8) — análise e exportação, no app inteiro.
 *
 *  V1. Leitura dupla em variável de razão (x de n): a nota é a média dos dois
 *      avaliadores, mas av.bruto guardava o n/N de quem gravou por último, e a
 *      tabela do motor levava esse n/N (Afetados/N_total) — o GLM binomial
 *      analisava a leitura de UM avaliador. Agora, com leitura dupla, vai só a
 *      nota consolidada; sem leitura dupla, o n/N continua indo.
 *  V3. A covariável do cadastro entrava em razão e em série de doses, que o
 *      motor recusa (x de n; curva de dose). Essas análises voltam ao de antes.
 *  V4. "Copiar modelo"/"Só dados" punham número com ponto (32.5), que o Excel
 *      em português lê como texto ou data. Agora vai com vírgula.
 *
 * Rodar: node tests/test_rodada_aval.js
 */
'use strict';
var fs = require('fs');
var vm = require('vm');

/* ---------- sandbox de navegador mínimo (mesmo padrão de test_sync_regressoes.js) ---------- */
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
  Error: Error, isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, isFinite: isFinite,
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
vm.runInContext(require('./_fonte_app.cjs')(), context, {filename: 'app.js'});
vm.runInContext(fs.readFileSync('firebase-sync.js', 'utf8'), context, {filename: 'firebase-sync.js'});
['vendor/biocalc-campo-core.js','vendor/dose-core.js','vendor/bioensaio-core.js','vendor/protocolo-avaliacao-core.js',
 'vendor/avaliacao-core.js','vendor/formulas-core.js','vendor/biocalc-lab-core.js','vendor/arm-core.js'].forEach(function(f){
  vm.runInContext(fs.readFileSync(f, 'utf8'), context, {filename: f});
});
function run(code){ return vm.runInContext(code, context); }
var n = 0, falhas = 0;
function ok(c, m){ if(c){ n++; console.log('  ok    ' + m); } else { falhas++; console.log('  FALHA ' + m); } }
context.QLOCAL = {}; context.LOCAIS = {};
run("_avSyncInputs=function(){}; avTriagemImediata=function(){}; avForenseCompletaAgendar=function(){}; _avGravaLocalLogo=function(){};");

console.log('\nV1. Leitura dupla em razão: o motor não recebe o n/N de um avaliador só');
(function(){
  var s = {id:'S1', codigo:'E1', numRepeticoes:2, desenho:'dbc', tipoEstudo:'Mortalidade',
    tratamentos:[{id:'T1', testemunha:true}, {id:'T2', produto:'A'}], aplicacoes:[],
    avaliacoes:[{id:'a1', data:'2026-11-10', duplaLeitura:true, variaveis:['Mortalidade'], tipos:{Mortalidade:'razao'},
      varcfg:{Mortalidade:{N:20, sentido:'maior'}}, notas:{}, bruto:{}}]};
  run("data={Q1:{estudos:[" + JSON.stringify(s) + "]}}; curV='Q1'; curSid='S1'; editingAvId='a1';");
  function lancar(quem, nn){
    run("avSetQuem('" + quem + "'); _avGrid={variaveis:['Mortalidade'],notas:{},tipos:{Mortalidade:'razao'},meta:{},varcfg:{Mortalidade:{N:20,sentido:'maior'}},bruto:{}};");
    Object.keys(nn).forEach(function(k){ run("_avWriteBruto('" + k + "','Mortalidade','N','20',true); _avWriteBruto('" + k + "','Mortalidade','n','" + nn[k] + "',true);"); });
    run("_avPersistNow();");
  }
  lancar('A', {T1R1:1, T1R2:2, T2R1:4, T2R2:6});
  lancar('B', {T1R1:1, T1R2:1, T2R1:16, T2R2:18});
  var st = run("data.Q1.estudos[0]"), av = st.avaliacoes[0];
  ok(av.notas.T2R1.Mortalidade === 50 && av.notas.T2R2.Mortalidade === 60, 'nota consolidada é a média dos dois (T2: 50 e 60)');
  var aoa = context._bioestatJobAoa('Q1', st, av, 'Mortalidade'), cab = aoa[0];
  ok(cab.indexOf('Afetados') < 0 && cab.indexOf('N_total') < 0, 'tabela do motor sem Afetados/N_total (eram os de B: 16/20 e 18/20)');
  ok(aoa.slice(1).map(function(r){ return r[cab.indexOf('Valor')]; }).join(',') === '5,7.5,50,60', 'o Valor é a nota consolidada');
  ok(context._bioestatContagem(av, 'Mortalidade', 'T2R1') === null, 'análise manual (_bioestatContagem) também sem o n/N de um avaliador');
  var aoaM = context._bioestatAoa('Q1', st), cM = aoaM[0], iNT = cM.indexOf('N_total');
  ok(iNT < 0 || aoaM.slice(1).every(function(r){ return r[iNT] === ''; }), 'tabela da Estatística completa: N_total vazio na leitura dupla');
  /* Sem leitura dupla, nada muda: o n/N vai para o GLM binomial. Desde a 5.7.6
     o bruto de cima não recebe mais o do último avaliador (cada um tem o seu),
     então a leitura simples aqui leva o bruto dela. */
  ok(!Object.keys(av.bruto || {}).length, 'na leitura dupla o bruto de cima não é o do último avaliador');
  av.bruto = JSON.parse(JSON.stringify(av.avaliadores.B.bruto));
  av.duplaLeitura = false;
  var aoa1 = context._bioestatJobAoa('Q1', st, av, 'Mortalidade'), c1 = aoa1[0];
  ok(c1.indexOf('Afetados') >= 0 && c1.indexOf('N_total') >= 0, 'leitura simples: Afetados e N_total continuam indo');
  ok(context._bioestatContagem(av, 'Mortalidade', 'T2R1') !== null, 'leitura simples: _bioestatContagem continua');
})();

console.log('\nV3. Covariável fora de razão e de série de doses');
(function(){
  var s = {id:'S1', codigo:'E1', numRepeticoes:2, desenho:'dbc', estatisticaPlanejada:{covariavel:{modo:'variavel', variavel:'Estande'}},
    tratamentos:[{id:'T1', testemunha:true}, {id:'T2', produto:'A'}], aplicacoes:[],
    avaliacoes:[
     {id:'a0', data:'2026-11-01', variaveis:['Estande'], tipos:{Estande:'contagem'}, varcfg:{}, notas:{T1R1:{Estande:'30'}, T1R2:{Estande:'28'}, T2R1:{Estande:'31'}, T2R2:{Estande:'27'}}},
     {id:'a1', data:'2026-11-10', variaveis:['Incidência', 'Severidade'], tipos:{'Incidência':'razao', Severidade:'pct'}, varcfg:{'Incidência':{N:20}},
      notas:{T1R1:{'Incidência':'50', Severidade:'40'}, T1R2:{'Incidência':'45', Severidade:'42'}, T2R1:{'Incidência':'10', Severidade:'10'}, T2R2:{'Incidência':'15', Severidade:'12'}},
      bruto:{T1R1:{'Incidência':{n:'10', N:'20'}}, T1R2:{'Incidência':{n:'9', N:'20'}}, T2R1:{'Incidência':{n:'2', N:'20'}}, T2R2:{'Incidência':{n:'3', N:'20'}}}}]};
  run("data={Q1:{estudos:[" + JSON.stringify(s) + "]}};");
  var st = run("data.Q1.estudos[0]"), av = st.avaliacoes[1];
  var raz = context._bioestatJobAoa('Q1', st, av, 'Incidência')[0];
  ok(raz.indexOf('Covariavel') < 0 && raz.indexOf('Afetados') >= 0, 'razão (x de n): sem Covariavel, com Afetados/N_total como antes');
  var sev = context._bioestatJobAoa('Q1', st, av, 'Severidade')[0];
  ok(sev.indexOf('Covariavel') >= 0, 'severidade em % continua com a covariável');
  var orig = context._doseSerieDoEstudo;
  context._doseSerieDoEstudo = function(){ return {doses:{T1:0, T2:1}, unidade:'ppm', niveis:4, item:'X'}; };
  try{
    /* 5.9.4: na série só a variável que vai para a curva fica sem covariável;
       a que vai para ANOVA + Tukey leva a ANCOVA planejada (achados, 23/12). */
    var origCurva = context._bioestatSerieNaCurva;
    context._bioestatSerieNaCurva = function(){ return {doses:{T1:0, T2:1}, niveis:4}; };
    try{ ok(context._bioestatCovariavelFonte(st, av, 'Severidade', 'Q1') === null, 'série de doses, variável na curva: sem covariável'); }
    finally { context._bioestatSerieNaCurva = origCurva; }
    context._bioestatSerieNaCurva = function(){ return null; };
    try{ ok(context._bioestatCovariavelFonte(st, av, 'Severidade', 'Q1') !== null, 'série de doses, variável que vai para ANOVA: com covariável'); }
    finally { context._bioestatSerieNaCurva = origCurva; }
  } finally { context._doseSerieDoEstudo = orig; }
  ok(context._bioestatCovariavelFonte(st, av, 'Severidade') !== null, 'sem série, a covariável volta');
})();

console.log('\nV4. Copiar modelo com vírgula decimal');
(function(){
  var s = {id:'S1', codigo:'E1', numRepeticoes:4, desenho:'dbc', tratamentos:[{id:'T1', testemunha:true, produto:''}, {id:'T2', produto:'A'}, {id:'T3', produto:'B'}],
    aplicacoes:[{data:'2026-11-01', inicio:{hora:'08:00', clima:{temp:24.5, umidade:71.2, vento:3.5}}, fim:{hora:'09:00', clima:{temp:26, umidade:65, vento:4.25}}}], avaliacoes:[]};
  var av = {id:'a1', data:'2026-11-10', variaveis:['Severidade'], tipos:{Severidade:'pct'}, varcfg:{}, notas:{}};
  var vals = {T1:[30, 32.5, 28, 31], T2:[10, 12, '9.5', 11], T3:[5, 6, 4, 5.5]};
  Object.keys(vals).forEach(function(t){ vals[t].forEach(function(x, i){ av.notas[t + 'R' + (i + 1)] = {Severidade:String(x)}; }); });
  s.avaliacoes.push(av);
  run("data={Q1:{estudos:[" + JSON.stringify(s) + "]}};");
  var st = run("data.Q1.estudos[0]");
  [['paraColar', {paraColar:true}], ['soDados', {soDados:true}]].forEach(function(m){
    var tsv = context.buildStudyModelo('Q1', st, m[1]), linhas = tsv.split('\n').map(function(l){ return l.split('\t'); });
    var t1 = linhas.find(function(l){ return l[11] === '1' && l[12] === '30'; });
    ok(t1 && t1[13] === '32,5' && t1[16] === '30,38', m[0] + ': nota e média com vírgula (32,5 · 30,38)');
    var t2 = linhas.find(function(l){ return l[11] === '2' && l[12] === '10'; });
    ok(t2 && t2[14] === '9,5' && t2[17] === '65', m[0] + ': nota digitada com ponto sai com vírgula; E% inteiro fica igual');
    var t3 = linhas.find(function(l){ return l[11] === '3' && l[12] === '5'; });
    ok(t3 && t3[17] === '83,1', m[0] + ': E% com vírgula (83,1)');
    ok(!/\d\.\d/.test(linhas.map(function(l){ return l.slice(11).join('\t'); }).join('\n').replace(/\d{2}\/\d{2}\/\d{4}/g, '')), m[0] + ': nenhum número com ponto decimal nas colunas de clima e avaliação');
    var clima = linhas.slice(0, 13).map(function(l){ return l[12]; });
    ok(clima.indexOf('24,5') >= 0 && clima.indexOf('71,2') >= 0 && clima.indexOf('4,25') >= 0 && clima.indexOf('26') >= 0, m[0] + ': clima da aplicação com vírgula');
  });
})();

console.log('\n' + (falhas ? falhas + ' FALHA(S)' : n + ' verificações, nenhuma falha.'));
process.exit(falhas ? 1 : 0);
