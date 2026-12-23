/* PARCELA PERDIDA NA FOLHA DE GRÁFICOS (5.8.8, Victor 22/12: "Corrigir agora").
 *
 * Antes: uma parcela perdida tirava a data inteira da folha ("a folha precisa
 * da grade inteira"), e um tratamento que não se avalia na variável tirava
 * todas. Agora:
 *   1. núcleo: ANOVA de mínimos quadrados sem a parcela (SQ de tratamento
 *      ajustada para blocos, GL do resíduo a menos) — números iguais aos do
 *      statsmodels (lm(y ~ bloco + trat)); letras por Tukey-Kramer;
 *   2. app: a data entra, a parcela vai sem valor (null) e listada; o
 *      tratamento que não se avalia sai da folha daquela variável;
 *   3. folha: desenha todas as vistas sem erro nem NaN, diz a parcela no
 *      rodapé, n = 3 no tratamento dela e erro padrão só com as lidas.
 *
 * Rodar: node tests/test_prancha_parcela_perdida.js
 */
var fs = require('fs'), vm = require('vm');
var Est = require('../estatistica.js');
var falhas = 0, passes = 0;
function S(t){ console.log('\n' + t); }
function ck(ok, nome){ if(ok){ passes++; console.log('  ok    ' + nome); } else { falhas++; console.log('  FALHA ' + nome); } }
var perto = function(a, b, tol){ return Math.abs(a - b) <= (tol || 1e-6) * Math.max(1, Math.abs(b)); };

S('1. Núcleo: ANOVA sem a parcela, conferida com o statsmodels');
var Y = [[29,30,28,29.5],[10,9,10.5,9.5],[5,4.5,5,5.5],[7,6,6.5,99]];
var A = Est.anovaDBC(Y, {perdidas:[[3,3]]});
/* statsmodels: anova_lm(ols('y~C(b)+C(t)'), typ=1) sem T3/B3 */
ck(perto(A.SQbloco, 12.895833) && perto(A.SQtrat, 1452.631944) && perto(A.SQerro, 3.972222), 'SQ de bloco, de tratamento (ajustada) e do resíduo iguais às do statsmodels');
ck(A.glErro === 8 && A.glTotal === 14 && A.N === 15, 'GL do resíduo 8 (9 − 1 perdida), N = 15 parcelas lidas');
ck(perto(A.F, 975.193473) && perto(A.p, 1.359547e-10, 1e-4), 'F e p iguais');
ck(perto(A.mediasTrat[3], 6.569444) && perto(A.mediasTrat[0], 29.125), 'médias de mínimos quadrados iguais (T4 6,569)');
ck(perto(A.vDif[0][3], 0.611111) && perto(A.vDif[0][1], 0.5), 'Var(diferença)/σ² do par com a perdida 0,611; par completo 2/r = 0,5');
ck(A.estimativas.length === 1 && perto(A.estimativas[0].valor, 6.777778), 'valor previsto da parcela perdida (Yates) 6,778, só para a figura');
ck(!Number.isFinite(Y[3][3]) || Y[3][3] === 99, 'o valor que estava na célula perdida não é usado');
var cheia = Y.map(function(l){ return l.slice(); }); cheia[3][3] = A.estimativas[0].valor;
var B = Est.anovaDBC(cheia);
ck(perto(B.SQerro, A.SQerro) && perto(B.mediasTrat[3], A.mediasTrat[3]), 'grade completada com a estimativa: mesmo resíduo e mesma média (propriedade de Yates)');
ck(perto(Est.dmsTukeyKramer(A.QMerro, 0.5, 4, 8), Est.dmsTukey(A.QMerro, 4, 4, 8)), 'Tukey-Kramer de um par completo = DMS de Tukey');
ck(JSON.stringify(Est.letrasDaAnova(A, true)) === '["c","b","a","a"]', 'letras pelo Tukey-Kramer: T3 e T4 juntos, T2 e T1 à parte');
var sem = Est.anovaDBC(Y.slice(0,3)), sem2 = Est.anovaDBC(Y.slice(0,3), {perdidas:[]});
ck(sem.SQtrat === sem2.SQtrat && !sem2.vDif, 'sem parcela perdida nada muda');
var lanca = function(f){ try{ f(); return false; }catch(e){ return true; } };
ck(lanca(function(){ Est.anovaDBC([[1,2],[3,4]], {perdidas:[[0,0]]}); }), 'sem GL no resíduo: recusa');
ck(lanca(function(){ Est.anovaDBC([[1,2,3],[4,5,6]], {perdidas:[[0,0],[0,1],[0,2]]}); }), 'tratamento sem parcela lida: recusa');

/* analisar: AACPD com a parcela perdida */
var tempos = [7, 14], lanc = [], trs = ['T1','T2','T3'];
var sv = {T1:[[20,40],[22,44],[19,39],[21,41]], T2:[[8,15],[9,16],[7,14],[8,15]], T3:[[4,7],[5,8],[4,6],[0,0]]};
trs.forEach(function(t){ sv[t].forEach(function(s, b){ s.forEach(function(v, k){ lanc.push({trat:t, bloco:b+1, tempo:tempos[k], valor:v}); }); }); });
var R = Est.analisar({tratamentos:trs, blocos:[1,2,3,4], tempos:tempos, lancamentos:lanc, testemunha:'T1', transformacao:'sqrt', perdidas:[{trat:'T3', bloco:4}]});
ck(R.anova.glErro === 5 && R.anova.N === 11, 'analisar: AACPD de T3 bloco 4 fora da ANOVA (GL 5, N 11)');
ck(R.aacpdParcela[2][3] > 30 && R.aacpdParcela[2][3] < 50, 'a AACPD dela vira a prevista pelo modelo (o zero lançado não entra)');
ck(R.letras.every(function(l){ return l; }), 'letras para todos');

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
vm.runInContext("LOCAIS={L1:{nome:'Fazenda Teste'}}; QLOCAL={Q1:'L1'};", C);
ck(!!C.AvaliacaoCore, 'núcleo de avaliação carregado (parcela perdida e "não se avalia")');

/* T4 perdida no bloco 4 na 2ª data (com nota antiga 90 que não pode entrar);
   Cont só lida em T1–T3 (T4 "não se avalia") */
function nota(v){ return String(v); }
var vals = [
  {T1:[11,13,12,12], T2:[5,6,4,5], T3:[3,2,4,3], T4:[4,5,4,4]},
  {T1:[28,32,31,29], T2:[11,12,10,11], T3:[6,5,7,6], T4:[7,8,7,90]}];
var cont = {T1:[50,46,52,49], T2:[13,11,15,12], T3:[6,4,7,5]};
var avs = vals.map(function(v, k){
  var notas = {};
  Object.keys(v).forEach(function(t){ v[t].forEach(function(x, r){ notas[t+'R'+(r+1)] = {Severidade:nota(x)}; }); });
  if(k === 1) Object.keys(cont).forEach(function(t){ cont[t].forEach(function(x, r){ notas[t+'R'+(r+1)].Cont = nota(x); }); });
  return {id:'a'+(k+1), data:['2026-12-11','2026-12-18'][k], variaveis:k ? ['Severidade','Cont'] : ['Severidade'],
          tipos:{Severidade:'pct', Cont:'contagem'}, varcfg:k ? {Cont:{naTratamentos:['T4']}} : {}, notas:notas};
});
var st = {id:'S1', codigo:'PERDIDA-01', nome:'Parcela perdida', numRepeticoes:4, desenho:'dbc', dataInicio:'2026-12-04', doseUnidade:'mL/ha',
  tratamentos:[{id:'T1', produto:'Testemunha', testemunha:true},{id:'T2', produto:'Produto A', dose:'500'},
               {id:'T3', produto:'Produto A', dose:'750'},{id:'T4', produto:'Padrão', dose:'300', papelControle:'positivo'}],
  parcelasPerdidas:[{key:'T4R4', desde:'2026-12-17', motivo:'trator'}],
  aplicacoes:[{id:'ap1', data:'2026-12-04'}], avaliacoes:avs};
C.data = {Q1:{cultura:'soja', estudos:[st]}};
var diag = C._pranchaDiag('Q1', 'S1');
var dSev = diag.find(function(d){ return d.variavel === 'Severidade'; }), dCont = diag.find(function(d){ return d.variavel === 'Cont'; });
ck(dSev && dSev.ok && dSev.datas === 2, 'Severidade: a folha sai com as 2 datas (antes: 1, a da parcela perdida ficava fora)');
ck(dCont && dCont.ok, 'Cont: a folha sai (antes: "a folha precisa da grade inteira")');
var p = C._pranchaPayload('Q1', 'S1', 'Severidade');
ck(!p.erro, 'payload sem erro' + (p.erro ? ' (' + p.erro + ')' : ''));
ck(JSON.stringify(p.perdidas) === '[[3,3,1]]', 'parcela perdida listada: T4, bloco 4, 2ª data');
ck(p.sev[3][3][1] === null && p.sev[3][3][0] === 4, 'vai sem valor na data perdida (a nota antiga 90 não entra); a data anterior vale');
ck((p.avisos || []).some(function(a){ return /Parcela perdida: T4 bloco 4 em 18\/12\/2026/.test(a) && /Tukey-Kramer/.test(a); }), 'o aviso diz qual parcela e o teste');
var pc = C._pranchaPayload('Q1', 'S1', 'Cont');
ck(!pc.erro && pc.tratamentos.length === 3 && pc.tratamentos.every(function(t){ return t.id !== 'T4'; }), 'Cont: T4 (não se avalia) sai da folha desta variável');
ck((pc.avisos || []).some(function(a){ return /T4 fora da folha: não se avalia/.test(a); }), 'e o aviso diz por quê');
ck(JSON.stringify(pc.perdidas) === '[]', 'sem parcela perdida em Cont');

/* sem GL no resíduo (2 tratamentos × 2 blocos, 1 perdida): a data continua fora */
var st2 = JSON.parse(JSON.stringify(st)); st2.id = 'S2'; st2.numRepeticoes = 2; st2.tratamentos = st2.tratamentos.slice(0,2);
st2.parcelasPerdidas = [{key:'T2R2', desde:'2026-12-01'}];
C.data.Q1.estudos.push(st2);
var d2 = C._pranchaDiag('Q1', 'S2').find(function(d){ return d.variavel === 'Severidade'; });
ck(d2 && !d2.ok && /parcela perdida/.test(d2.motivo), 'sem grau de liberdade no resíduo a data fica fora, com o motivo');

S('3. Folha: desenha, diz a parcela, n = 3');
var JSDOM, VirtualConsole;
try{ ({JSDOM, VirtualConsole} = require('jsdom')); }catch(e){ JSDOM = null; }
if(!JSDOM) console.log('  PULADO: jsdom não está instalado');
else {
  var EST_SRC = fs.readFileSync('estatistica.js', 'utf8');
  var HTML = fs.readFileSync('prancha.html', 'utf8').replace(/<script src="estatistica\.js[^"]*"><\/script>/, '');
  var abre = function(payload){
    var erros = [], vc = new VirtualConsole();
    vc.on('jsdomError', function(e){ erros.push(String((e && e.message) || e)); });
    var dom = new JSDOM(HTML, {url:'https://agracta.test/prancha.html', runScripts:'dangerously', virtualConsole:vc,
      beforeParse: function(w){ w.TextEncoder = require('util').TextEncoder; w.eval(EST_SRC);
        w.localStorage.setItem('agracta-prancha-handoff', JSON.stringify(payload)); }});
    return {w: dom.window, erros: erros};
  };
  var vista = function(f, idioma, nome, serie, quando){
    f.erros.length = 0;
    return f.w.eval('(function(){ estado.idioma=' + JSON.stringify(idioma) + '; estado.vista=' + JSON.stringify(nome) + '; estado.fig.n=true;' +
      (serie ? 'estado.bv.serie=' + JSON.stringify(serie) + '; estado.bv.quando=' + JSON.stringify(quando || 'ultima') + ';' : '') +
      'render(); var f=document.getElementById("folha");' +
      'return {svg:f.innerHTML, txt:f.textContent, leg:document.getElementById("legenda-fig").textContent}; })()');
  };
  var VISTAS = [['barras','sev','ultima'],['barras','efic','ultima'],['barras','ambos','ultima'],['barras','sev','todas'],
    ['ranking','sev'],['ranking','efic'],['sev-curva'],['sev-paineis'],['plantec'],['tabela'],['estatistica'],['bpl'],['completa']];
  [['Severidade', p], ['Cont', pc]].forEach(function(par){
    var F = abre(par[1]);
    ck(F.erros.length === 0, par[0] + ': abre sem erro de script' + (F.erros.length ? ' (' + F.erros[0] + ')' : ''));
    ['pt','en'].forEach(function(id){
      var ruins = [], comErro = [];
      VISTAS.forEach(function(v){
        var r = vista(F, id, v[0], v[1], v[2]);
        if(F.erros.length) comErro.push(v.join('/') + ': ' + F.erros[0]);
        if(/NaN|undefined|Infinity/.test(r.svg)) ruins.push(v.join('/'));
      });
      ck(!comErro.length, par[0] + ' ' + id + ': as 13 vistas desenham sem erro' + (comErro.length ? ' (' + comErro.join('; ') + ')' : ''));
      ck(!ruins.length, par[0] + ' ' + id + ': nenhum NaN, undefined ou Infinity' + (ruins.length ? ' (' + ruins.join(', ') + ')' : ''));
    });
    if(par[0] === 'Severidade'){
      ck(F.w.eval('PERDIDAS.length') === 1, 'a folha recebe a parcela perdida');
      ck(F.w.eval('Number.isFinite(SEV[3][3][1]) && Math.abs(SEV[3][3][1]-90) > 1'), 'a célula recebe o valor previsto, não o 90 antigo');
      ck(F.w.eval('AN.glE') === 8, 'ANOVA da AACPD sem a parcela: GL do resíduo 8 (9 − 1)');
      ck(F.w.eval('LETRAS.every(function(l){ return l; })'), 'letras para os 4 tratamentos');
      var semT4 = F.w.eval('(function(){ var v=[7,8,7]; var m=(7+8+7)/3; return Math.sqrt(v.reduce(function(a,x){return a+(x-m)*(x-m);},0)/2/3); })()');
      ck(Math.abs(F.w.eval('SEM[3][1]') - semT4) < 1e-9, 'erro padrão de T4 na 2ª data só com as 3 parcelas lidas');
      var b = vista(F, 'pt', 'barras', 'sev', 'ultima');
      ck(/Parcela perdida: T4 bloco 4 em 14 DAA\. Média de mínimos quadrados; ANOVA sem a parcela; Tukey-Kramer\./.test(b.txt), 'rodapé PT diz a parcela e o teste');
      ck(/n = 3/.test(b.txt) && /n = 4/.test(b.txt), 'n = 3 em T4 e n = 4 nos outros');
      var tb = vista(F, 'pt', 'tabela'), es = vista(F, 'pt', 'estatistica');
      ck(/DMS = [\d,]+–[\d,]+ \(Tukey-Kramer\)/.test(tb.txt) && /DMS \(escala transformada\)\s*[\d,]+–[\d,]+ \(Tukey-Kramer\)/.test(es.txt),
         'tabela e estatística dão a faixa da DMS do Tukey-Kramer, não a DMS de grade completa (achados, 23/12)');
      var be = vista(F, 'en', 'barras', 'sev', 'ultima');
      ck(/Missing plot: T4 block 4 at 14 DAA/.test(be.txt), 'rodapé EN');
      /* 2ª rodada do Antigravity, QA-09: o cenário que a pessoa alcança é
         ocultar tratamentos no painel. Os índices da parcela perdida são do
         ensaio inteiro; a análise não muda e nenhuma vista quebra. */
      var glAntes = F.w.eval('AN.glE'), fAntes = F.w.eval('AN.F');
      F.w.eval('estado.sel.ocultos={T1:1,T3:1}');
      var ruinsOc = [], errOc = [];
      VISTAS.forEach(function(v){ var r = vista(F, 'pt', v[0], v[1], v[2]); if(F.erros.length) errOc.push(v.join('/') + ': ' + F.erros[0]); if(/NaN|undefined|Infinity/.test(r.svg)) ruinsOc.push(v.join('/')); });
      ck(!errOc.length && !ruinsOc.length, 'QA-09: T1 e T3 ocultos, as 13 vistas desenham sem erro nem NaN' + (errOc.concat(ruinsOc).length ? ' (' + errOc.concat(ruinsOc).join('; ') + ')' : ''));
      ck(F.w.eval('AN.glE') === glAntes && F.w.eval('AN.F') === fAntes, 'QA-09: a ANOVA da AACPD continua a do ensaio inteiro (GL ' + glAntes + ')');
      var bo = vista(F, 'pt', 'barras', 'sev', 'ultima');
      ck(/Parcela perdida: T4 bloco 4 em 14 DAA/.test(bo.txt), 'QA-09: o rodapé ainda nomeia T4 bloco 4');
      F.w.eval('estado.sel.ocultos={}');
      var dt = F.w.eval('(function(){ estado.base="data"; _jAnalise=null; _baseAtual=null; usarAnalise(1); return {gl:AN.glE, n:AN.N}; })()');
      ck(dt.gl === 8 && dt.n === 15, 'análise na data: GL 8 e N 15 parcelas lidas');
    } else {
      ck(F.w.eval('TRAT.length') === 3 && F.w.eval('PERDIDAS.length') === 0, 'Cont: 3 tratamentos, grade cheia');
    }
    F.w.close();
  });
}

console.log('\n' + passes + ' ok, ' + falhas + ' falha(s)');
process.exit(falhas ? 1 : 0);
