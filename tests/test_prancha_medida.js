/* MEDIDA NA PRANCHA: ALTURA NÃO É SEVERIDADE NEM EFICÁCIA.
 *
 * Uso da página de gráficos e tabelas com "Altura de plantas (cm)": o eixo
 * travava em 100% (barras de 152–200 cortadas), a coluna dizia "Efic. (%)" com
 * Abbott negativo (−31,5), a folha completa intitulava "Eficácia de controle"
 * com patamar de 80% de controle, o ranking escrevia "152,5%" e punha a menor
 * altura no topo; com uma data só, a tabela repetia a leitura em duas colunas,
 * os painéis por tratamento saíam com o eixo do tempo em NaN, e as aplicações
 * sem volume/clima registrados apareciam com zeros.
 *
 * Rodar: node tests/test_prancha_medida.js
 */
var fs = require('fs'), vm = require('vm');
var JSDOM, VirtualConsole;
try{ ({JSDOM, VirtualConsole} = require('jsdom')); }
catch(e){ console.log('PULADO: jsdom não está instalado (npm install jsdom para rodar este teste).'); process.exit(0); }

var falhas = 0, passes = 0;
function S(t){ console.log('\n' + t); }
function ck(ok, nome){ if(ok){ passes++; console.log('  ok    ' + nome); } else { falhas++; console.log('  FALHA ' + nome); } }
function eq(a, b, nome){ ck(a === b, nome + (a === b ? '' : '  (veio ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b) + ')')); }

/* ------------------------------------------------------------------ 1. app */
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
var C = {
  console: console, Promise: Promise, setTimeout: setTimeout, clearTimeout: clearTimeout,
  setInterval: function(){}, clearInterval: function(){}, Date: Date, JSON: JSON,
  Object: Object, Array: Array, String: String, Number: Number, Math: Math, RegExp: RegExp,
  Error: Error, isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat, isFinite: isFinite,
  encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
  escape: escape, unescape: unescape, Buffer: Buffer,
  alert: function(){}, confirm: function(){ return true; }, prompt: function(){ return ''; }
};
C.window = C; C.globalThis = C; C.self = C;
C.btoa = function(s){ return Buffer.from(s, 'binary').toString('base64'); };
C.atob = function(s){ return Buffer.from(s, 'base64').toString('binary'); };
C.localStorage = { getItem: function(k){ return store[k] == null ? null : store[k]; }, setItem: function(k, v){ store[k] = String(v); }, removeItem: function(k){ delete store[k]; } };
C.sessionStorage = { getItem: function(){ return null; }, setItem: function(){} };
C.location = { reload: function(){}, href: '', search: '', hash: '' };
C.navigator = { onLine: true, userAgent: 'node', serviceWorker: {register: function(){ return Promise.resolve(); }, addEventListener: function(){}} };
C.document = new Proxy({}, {
  get: function(t, k){
    if(k === 'createElement' || k === 'getElementById' || k === 'querySelector' || k === 'createElementNS') return function(){ return elStub(); };
    if(k === 'querySelectorAll' || k === 'getElementsByClassName' || k === 'getElementsByTagName') return function(){ return []; };
    if(k === 'addEventListener' || k === 'removeEventListener') return function(){};
    if(k === 'visibilityState') return 'visible';
    if(k === 'cookie') return '';
    return elStub();
  }
});
C.addEventListener = function(){}; C.removeEventListener = function(){};
C.requestAnimationFrame = function(){};
C.matchMedia = function(){ return {matches:false, addListener:function(){}, addEventListener:function(){}}; };
C.fetch = function(){ return Promise.resolve({json: function(){ return Promise.resolve({}); }}); };
vm.createContext(C);
vm.runInContext(fs.readFileSync('vendor/biocalc-lab-core.js', 'utf8'), C, {filename: 'biocalc-lab-core.js'});
vm.runInContext(fs.readFileSync('app.js', 'utf8'), C, {filename: 'app.js'});
vm.runInContext("LOCAIS={L1:{nome:'Fazenda Teste'}}; QLOCAL={Q1:'L1'};", C);
function estudo(variavel, porData, apl){
  var avs = porData.map(function(vals, k){
    var notas = {};
    Object.keys(vals).forEach(function(t){ vals[t].forEach(function(v, r){ var o = {}; o[variavel] = String(v); notas[t+'R'+(r+1)] = o; }); });
    var tipos = {}; tipos[variavel] = 'pct';
    return {id:'a'+(k+1), data:['2026-09-08','2026-09-15','2026-09-22'][k], variaveis:[variavel], tipos:tipos, notas:notas};
  });
  return {id:'SM', codigo:'DEMO-M', nome:'Medida', numRepeticoes:4, desenho:'dbc', dataInicio:'2026-09-01', doseUnidade:'L/ha',
    tratamentos:[{id:'T1', produto:'Testemunha', testemunha:true},{id:'T2', produto:'Produto A', dose:'1'},{id:'T3', produto:'Produto B', dose:'2'}],
    aplicacoes:apl || [{id:'ap1', data:'2026-09-01'}], avaliacoes:avs};
}
function payloadDe(st, variavel){
  C.data = {Q1:{cultura:'milho', estudos:[st]}};
  return C._pranchaPayload('Q1', st.id, variavel);
}
var EST_SRC = fs.readFileSync('estatistica.js', 'utf8');
var HTML = fs.readFileSync('prancha.html', 'utf8').replace(/<script src="estatistica\.js[^"]*"><\/script>/, '');
function abre(payload){
  var erros = [];
  var vc = new VirtualConsole();
  vc.on('jsdomError', function(e){ erros.push(String((e && e.message) || e)); });
  var dom = new JSDOM(HTML, {url:'https://agracta.test/prancha.html', runScripts:'dangerously', virtualConsole:vc,
    beforeParse: function(w){
      w.TextEncoder = require('util').TextEncoder;
      w.eval(EST_SRC);   /* o <script src> não carrega no jsdom: o núcleo entra antes da página */
      w.localStorage.setItem('agracta-prancha-handoff', JSON.stringify(payload));
    }});
  return {w: dom.window, erros: erros, fechar: function(){ dom.window.close(); }};
}
/* desenha uma vista e devolve o texto da folha, o SVG e a legenda */
function vista(f, idioma, nome, serie, quando){
  f.erros.length = 0;
  return f.w.eval('(function(){ estado.idioma=' + JSON.stringify(idioma) + '; estado.vista=' + JSON.stringify(nome) + ';' +
    (serie ? 'estado.bv.serie=' + JSON.stringify(serie) + '; estado.bv.quando=' + JSON.stringify(quando || 'ultima') + ';' : '') +
    'render(); var f=document.getElementById("folha");' +
    'return {svg:f.innerHTML, txt:f.textContent, leg:document.getElementById("legenda-fig").textContent}; })()');
}

var VISTAS = [['barras','sev','ultima'],['barras','sev','todas'],['ranking','sev'],['sev-curva'],['sev-paineis'],
  ['plantec'],['tabela'],['estatistica'],['bpl'],['completa']];

S('1. Payload: altura é medida, severidade não; aplicação sem dado é null');
var ALT = 'Altura de plantas (cm)';
var umaData = estudo(ALT, [{T1:[150,152,154,154], T2:[164,165,164,165], T3:[200,201,200,201]}],
  [{id:'ap1', data:'2026-09-01', volume:'', ventoIni:'0', tempIni:'28,5'}]);
var pA = payloadDe(umaData, ALT);
ck(!pA.erro, 'o payload sai' + (pA.erro ? ' (' + pA.erro + ')' : ''));
eq(pA.estudo ? pA.estudo.variavel.medida : (pA.variavel && pA.variavel.medida), true, 'variavel.medida = true para altura');
var ap = (pA.aplicacoes || (pA.estudo && pA.estudo.aplicacoes) || [])[0] || {};
eq(ap.vol, null, 'volume vazio vai null (a folha escreve "—"), não 0');
eq(ap.vento, 0, 'vento 0 (calmaria) continua 0 — "||null" apagava');
eq(ap.temp, 28.5, 'temperatura com vírgula vira número');

S('2. Folha de altura com uma data');
var F = abre(pA);
eq(F.erros.length, 0, 'abre sem erro de script' + (F.erros.length ? ' (' + F.erros[0] + ')' : ''));
eq(F.w.eval('MEDIDA'), true, 'a folha sabe que é medida');
eq(F.w.eval('LIM_VAR'), null, 'sem teto de 100 no eixo');
eq(F.w.eval('MENOS_MELHOR'), false, 'maior primeiro');
var ruins = [];
['pt','en'].forEach(function(id){
  VISTAS.forEach(function(v){
    var r = vista(F, id, v[0], v[1], v[2]);
    if(F.erros.length || /NaN|undefined|Infinity/.test(r.svg)) ruins.push(id + ':' + v.join('/') + (F.erros[0] ? ' ' + F.erros[0] : ''));
  });
});
ck(!ruins.length, 'todas as vistas, PT e EN, sem erro nem NaN' + (ruins.length ? ' (' + ruins.join('; ') + ')' : ''));
var t = vista(F, 'pt', 'tabela');
ck(/Dif\. test\. \(%\)/.test(t.txt) && !/Efic\. \(%\)/.test(t.txt), 'tabela: "Dif. test. (%)" no lugar de "Efic. (%)"');
ck(/\+31,5/.test(t.txt) && /\+7,9/.test(t.txt) && !/[−-]\d+,\d/.test(t.txt.split("ANÁLISE")[0]), "diferença com sinal (+7,9 e +31,5), sem Abbott negativo");
ck(!/Severidade/.test(t.txt), 'nenhuma coluna "Severidade" (a leitura aparecia duas vezes)');
var c = vista(F, 'pt', 'completa');
ck(/DIFERENÇA SOBRE A TESTEMUNHA/.test(c.txt) && !/EFICÁCIA DE CONTROLE/.test(c.txt), 'folha completa: título da diferença, não de eficácia');
ck(!/patamar comercial|de controle/.test(c.txt), 'sem patamar de controle');
ck(!/Volume \(L\/ha\)[\s\S]*?\b0\b\s*28,5/.test(c.txt) && /28,5/.test(c.txt), 'aplicações: temperatura registrada, volume em branco sai "—"');
ck(!/Abbott/.test(c.leg + vista(F, 'pt', 'estatistica').txt), 'legenda e estatística sem Abbott');
var rk = vista(F, 'pt', 'ranking', 'sev');
ck(rk.txt.indexOf('Produto B') < rk.txt.indexOf('Testemunha'), 'ranking: maior altura no topo');
ck(!/\d%/.test(rk.txt.replace(/α = 0,05/, '')), 'ranking: valor em cm, sem "%"');
eq(F.w.eval('document.querySelector(\'#g-bv-serie input[value="efic"]\').closest(".opt").style.display'), 'none', 'menu: "Eficácia (Abbott)" escondido');
F.fechar();

S('3. Severidade continua como era');
var SEV = 'Severidade';
var pS = payloadDe(estudo(SEV, [{T1:[40,42,41,41], T2:[10,11,10,11], T3:[5,5,6,6]}]), SEV);
var G = abre(pS);
eq(G.w.eval('MEDIDA'), false, 'severidade não é medida');
eq(G.w.eval('LIM_VAR'), 100, 'eixo de porcentagem com teto 100');
var tg = vista(G, 'pt', 'tabela');
ck(/Efic\. \(%\)/.test(tg.txt), 'tabela mantém "Efic. (%)"');
var cg = vista(G, 'pt', 'completa');
ck(/EFICÁCIA DE CONTROLE/.test(cg.txt), 'folha completa mantém eficácia de controle');
G.fechar();

console.log('\n' + passes + ' verificações, ' + falhas + ' falha(s).');
process.exit(falhas ? 1 : 0);
