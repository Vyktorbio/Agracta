/* MOMENTO DECLARADO COM VÁRIAS APLICAÇÕES (5.8.9, rodada de 22/12).
 *
 * Antes: AV2 em 11/12 (7 DAT da 1ª aplicação) e AV3 em 18/12 (7 DAT da 2ª)
 * tinham o mesmo momento ("DAT:7"). A folha de gráficos juntava as duas e só
 * mostrava 11/12; a legenda dizia "aos 7 DAT depois da primeira aplicação"; o
 * eixo do tempo do motor dava 7 às duas leituras. Agora:
 *   1. folha: as 2 datas, eixo 7 e 14 dias desde a 1ª aplicação, rótulos
 *      "7 DAT" e "7 DAT (APL 2)", legenda "aos 7 DAT da 2ª aplicação";
 *   2. motor (evolução no tempo): 7 e 14; HAT soma as horas;
 *   3. com uma aplicação nada muda.
 *
 * Rodar: node tests/test_momento_varias_aplicacoes.js
 */
var fs = require('fs'), vm = require('vm');
var falhas = 0, passes = 0;
function S(t){ console.log('\n' + t); }
function ck(ok, nome){ if(ok){ passes++; console.log('  ok    ' + nome); } else { falhas++; console.log('  FALHA ' + nome); } }
S('2. App: a data entra e a parcela vai listada');
function elStub(){
  return new Proxy(function(){}, { get: function(t, k){
      if(k === 'style') return {};
      if(k === 'classList') return {add:function(){},remove:function(){},toggle:function(){},contains:function(){return false;}};
      if(k === 'value' || k === 'textContent' || k === 'innerHTML') return '';
      if(k === 'children' || k === 'childNodes') return [];
      return elStub(); }, set: function(){ return true; }, apply: function(){ return elStub(); } });
}
var store = {};
var C = { console: console, Promise: Promise, setTimeout: setTimeout, clearTimeout: clearTimeout,
  setInterval: function(){}, clearInterval: function(){}, Date: Date, JSON: JSON,
  Object: Object, Array: Array, String: String, Number: Number, Math: Math, RegExp: RegExp,
  Error: Error, isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, isFinite: isFinite,
  encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
  escape: escape, unescape: unescape, Buffer: Buffer,
  alert: function(){}, confirm: function(){ return true; }, prompt: function(){ return ''; } };
C.window = C; C.globalThis = C; C.self = C;
C.localStorage = { getItem: function(k){ return store[k] == null ? null : store[k]; }, setItem: function(k, v){ store[k] = String(v); }, removeItem: function(k){ delete store[k]; } };
C.sessionStorage = { getItem: function(){ return null; }, setItem: function(){} };
C.location = { reload: function(){}, href: '', search: '', hash: '' };
C.navigator = { onLine: true, userAgent: 'node', serviceWorker: {register: function(){ return Promise.resolve(); }, addEventListener: function(){}} };
C.document = new Proxy({}, { get: function(t, k){
    if(k === 'createElement' || k === 'getElementById' || k === 'querySelector' || k === 'createElementNS') return function(){ return elStub(); };
    if(k === 'querySelectorAll' || k === 'getElementsByClassName' || k === 'getElementsByTagName') return function(){ return []; };
    if(k === 'addEventListener' || k === 'removeEventListener') return function(){};
    if(k === 'visibilityState') return 'visible';
    if(k === 'cookie') return '';
    return elStub(); } });
C.addEventListener = function(){}; C.removeEventListener = function(){};
C.requestAnimationFrame = function(){};
C.matchMedia = function(){ return {matches:false, addListener:function(){}, addEventListener:function(){}}; };
C.fetch = function(){ return Promise.resolve({json: function(){ return Promise.resolve({}); }}); };
vm.createContext(C);
vm.runInContext(fs.readFileSync('vendor/biocalc-lab-core.js', 'utf8'), C, {filename: 'biocalc-lab-core.js'});
vm.runInContext(fs.readFileSync('vendor/avaliacao-core.js', 'utf8'), C, {filename: 'avaliacao-core.js'});
vm.runInContext(require('./_fonte_app.cjs')(), C, {filename: 'app.js'});

function estudo(id, apls, leituras){
  var avs = leituras.map(function(l, k){
    var notas = {};
    [['T1',[20,22,21,23]],['T2',[8,9,7,8]],['T3',[4,5,4,6]]].forEach(function(t){
      t[1].forEach(function(x, r){ notas[t[0]+'R'+(r+1)] = {Severidade:String(x + 3*k)}; });
    });
    return {id:'a'+(k+1), data:l[0], momento:l[1] ? {unidade:l[1][1], valor:String(l[1][0])} : undefined,
            variaveis:['Severidade'], tipos:{Severidade:'pct'}, notas:notas};
  });
  return {id:id, codigo:id, nome:id, numRepeticoes:4, desenho:'dbc', dataInicio:apls[0],
    tratamentos:[{id:'T1', produto:'Testemunha', testemunha:true},{id:'T2', produto:'Produto A', dose:'500'},{id:'T3', produto:'Produto B', dose:'300'}],
    aplicacoes:apls.map(function(d, i){ return {id:'ap'+(i+1), data:d}; }), avaliacoes:avs};
}
C.data = {Q1:{cultura:'soja', estudos:[
  estudo('DUAS', ['2026-12-04','2026-12-11'], [['2026-12-11',[7,'DAT']],['2026-12-18',[7,'DAT']]]),
  estudo('UMA',  ['2026-12-04'], [['2026-12-11',[7,'DAT']],['2026-12-18',[14,'DAT']]]),
  estudo('HAT',  ['2026-12-04','2026-12-11'], [['2026-12-04',[2,'HAT']],['2026-12-11',[2,'HAT']]]),
  estudo('MISTO',['2026-12-04','2026-12-11'], [['2026-12-08',null],['2026-12-11',[2,'HAT']],['2026-12-18',[7,'DAT']]])]}};
var st = function(id){ return C.data.Q1.estudos.find(function(s){ return s.id === id; }); };

S('1. Folha: duas aplicações, 7 DAT de cada');
var d = C._pranchaDiag('Q1', 'DUAS').find(function(x){ return x.variavel === 'Severidade'; });
ck(d && d.ok && d.datas === 2, 'Severidade sai com as 2 datas (antes: 1)');
var p = C._pranchaPayload('Q1', 'DUAS', 'Severidade');
ck(!p.erro && JSON.stringify(p.daa) === '[7,14]', 'eixo em dias desde a 1ª aplicação: 7 e 14 (' + JSON.stringify(p.daa) + ')');
ck(JSON.stringify(p.momentos) === '["7 DAT","7 DAT (APL 2)"]', 'rótulos: 7 DAT e 7 DAT (APL 2) (' + JSON.stringify(p.momentos) + ')');
var pu = C._pranchaPayload('Q1', 'UMA', 'Severidade');
ck(JSON.stringify(pu.daa) === '[7,14]' && JSON.stringify(pu.momentos) === '["7 DAT","14 DAT"]', 'uma aplicação: como era (7 DAT, 14 DAT)');
var ph = C._pranchaPayload('Q1', 'HAT', 'Severidade');
ck(!ph.erro && ph.daa.length === 2 && Math.abs(ph.daa[1] - (7 + 2/24)) < 1e-9 && ph.momentos[1] === '2 HAT (APL 2)', '2 HAT da 2ª aplicação: 7 dias + 2 h, rótulo com a aplicação');

S('2. Motor: eixo do tempo');
var e = C._bioestatEixoTempo(st('DUAS'));
ck(e && e.valores.a1 === 7 && e.valores.a2 === 14 && e.unidade === 'dias', '7 DAT da 1ª = 7, 7 DAT da 2ª = 14 (antes: 7 e 7)');
var eu = C._bioestatEixoTempo(st('UMA'));
ck(eu && eu.valores.a1 === 7 && eu.valores.a2 === 14, 'uma aplicação: como era');
var eh = C._bioestatEixoTempo(st('HAT'));
ck(eh && eh.unidade === 'HAT' && eh.valores.a1 === 2 && eh.valores.a2 === 170, 'só HAT: 2 h e 7 dias + 2 h = 170 h (antes: 2 e 2)');
var em = C._bioestatEixoTempo(st('MISTO'));
ck(em && em.valores.a2 === 7 + 2/24 && em.valores.a3 === 14, 'misto: 2 HAT da 2ª = 7,08 dias; 7 DAT da 2ª = 14');

S('2b. Ficha do estudo: título do ranking');
var a3 = st('DUAS').avaliacoes[1];
ck(C._momentoRotulo(a3, st('DUAS')) === '7 DAT (APL 2)', 'com o estudo: "7 DAT (APL 2)"');
ck(C._momentoRotulo(st('DUAS').avaliacoes[0], st('DUAS')) === '7 DAT', '7 DAT da 1ª aplicação: "7 DAT"');
ck(C._momentoRotulo(st('UMA').avaliacoes[1], st('UMA')) === '14 DAT', 'uma aplicação: como era');

S('3. Legenda da folha');
var JSDOM, VirtualConsole;
try{ ({JSDOM, VirtualConsole} = require('jsdom')); }catch(e2){ JSDOM = null; }
if(!JSDOM) console.log('  PULADO: jsdom não está instalado');
else {
  var EST_SRC = fs.readFileSync('estatistica.js', 'utf8');
  var HTML = fs.readFileSync('prancha.html', 'utf8').replace(/<script src="estatistica\.js[^"]*"><\/script>/, '');
  var abre = function(payload){
    var erros = [], vc = new VirtualConsole();
    vc.on('jsdomError', function(x){ erros.push(String((x && x.message) || x)); });
    var dom = new JSDOM(HTML, {url:'https://agracta.test/prancha.html', runScripts:'dangerously', virtualConsole:vc,
      beforeParse: function(w){ w.TextEncoder = require('util').TextEncoder; w.eval(EST_SRC);
        w.localStorage.setItem('agracta-prancha-handoff', JSON.stringify(payload)); }});
    return {w: dom.window, erros: erros};
  };
  var leg = function(F, id){ return F.w.eval('(function(){ estado.idioma=' + JSON.stringify(id) + '; estado.vista="barras"; estado.bv.serie="sev"; estado.bv.quando="ultima"; render(); return document.getElementById("legenda-fig").textContent; })()'); };
  var F = abre(p);
  ck(F.erros.length === 0, 'abre sem erro' + (F.erros.length ? ' (' + F.erros[0] + ')' : ''));
  var lp = leg(F, 'pt'), le = leg(F, 'en');
  ck(/aos 7 DAT da 2ª aplicação/.test(lp) && !/primeira aplicação/.test(lp), 'PT: "aos 7 DAT da 2ª aplicação"');
  ck(/at 7 DAT after application 2/.test(le) && !/first application/.test(le), 'EN: "at 7 DAT after application 2"');
  ck(F.erros.length === 0, 'sem erro de script nas legendas');
  F.w.close();
  var Fu = abre(pu);
  ck(/aos 14 DAT depois da aplicação/.test(leg(Fu, 'pt')), 'uma aplicação: legenda como era');
  Fu.w.close();
}

console.log('\n' + passes + ' ok, ' + falhas + ' falha(s)');
process.exit(falhas ? 1 : 0);
