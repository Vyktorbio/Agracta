'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const code=fs.readFileSync('runtime-status.js','utf8');
/* A versão mostrada no menu é a do pacote publicado (CACHE do sw.js): v392 ficou parada enquanto o app ia a 418. */
const V=(fs.readFileSync('sw.js','utf8').match(/agracta-app-v(\d+)/)||[])[1];
assert.ok(V&&code.includes("VERSION='"+V+"'"),'runtime-status.js VERSION igual ao CACHE do sw.js (v'+V+')');
function boot(previous){const dom=new JSDOM('<button id="agracta-version"></button><input id="medida" value="12,5">',{url:'https://agracta.test',runScripts:'outside-only'});const w=dom.window;if(previous)w.sessionStorage.setItem('agracta-runtime-session',JSON.stringify(previous));w.eval(code);w.document.dispatchEvent(new w.Event('DOMContentLoaded'));return w;}
const label=V.slice(0,-2)+'.'+V.slice(-2,-1)+'.'+V.slice(-1);
const w=boot();
assert.equal(w.AgractaRuntime.version,V);
assert.equal(w.AgractaRuntime.displayVersion,label);
assert.equal(w.document.getElementById('agracta-version').textContent,'v'+label);
assert.equal(JSON.parse(w.sessionStorage.getItem('agracta-runtime-session')).version,V);
assert.ok(fs.readFileSync('ui-campo.js','utf8').includes('AgractaRuntime.displayVersion'));

assert.equal(w.document.getElementById('agracta-runtime-notice'),null);
w.dispatchEvent(new w.ErrorEvent('error',{message:'Falha de cálculo',filename:'https://agracta.test/app.js?v=236',lineno:12}));
assert.match(w.document.getElementById('agracta-runtime-notice').textContent,/Falha de cálculo/);
assert.equal(w.document.getElementById('medida').value,'12,5','o diagnóstico não perde a edição');
const rejection=new w.Event('unhandledrejection');rejection.reason=new Error('Falhou ao salvar');w.dispatchEvent(rejection);
assert.match(w.document.getElementById('agracta-runtime-notice').textContent,/Falhou ao salvar/);
for(let i=0;i<40;i++)w.AgractaRuntime.report('erro','falha '+i,'app.js');
assert.equal(JSON.parse(w.sessionStorage.getItem('agracta-runtime-errors')).length,20,'registro limitado');
w.AgractaRuntime.showDetails();assert.ok(w.document.querySelector('textarea').value.startsWith('Agracta v'+label+'\n'));
assert.ok(w.document.querySelector('textarea').value.includes(' | v'+label+' | '));
assert.ok(w.document.querySelector('h2').textContent.endsWith('v'+label));
w.dispatchEvent(new w.Event('pagehide'));assert.equal(JSON.parse(w.sessionStorage.getItem('agracta-runtime-session')).state,'closed');
const clean=boot({version:'391',state:'closed'});assert.equal(clean.document.getElementById('agracta-runtime-notice'),null);
const interrupted=boot({version:'391',state:'active'});assert.match(interrupted.document.getElementById('agracta-runtime-notice').textContent,/sessão anterior/);
const hostile=boot();hostile.AgractaRuntime.report('erro','<img src=x onerror=alert(1)>','');assert.equal(hostile.document.querySelector('aside img'),null,'texto de erro nunca vira HTML');
const src=fs.readFileSync('index.html','utf8');const pedido=(src.match(/runtime-status\.js\?v=\d+/)||[])[0];assert.ok(pedido,'o index.html pede runtime-status.js');assert.ok(fs.readFileSync('sw.js','utf8').includes(pedido),'o sw.js pré-carrega a mesma versão: '+pedido);
/* O número da versão muda a cada release; com o endereço runtime-status.js?v=10 fixo, a atualização
   guardava a cópia antiga (cache do navegador) e o app novo seguia dizendo v463. O endereço acompanha a
   versão, e o pré-cache do sw.js busca sempre na rede. */
assert.equal(pedido,'runtime-status.js?v='+V,'o endereço do runtime-status.js leva o número da versão');
assert.match(fs.readFileSync('sw.js','utf8'),/new Request\(url, \{redirect:'error', cache:'reload'\}\)/,'o pré-cache ignora a cópia guardada do navegador');
/* A versão mora no Menu › Preferências. O selo id=agracta-version ficava na barra que no celular vira a navegação de baixo, e caía entre Mapa e Resultados. */
assert.ok(!/id="agracta-version"/.test(src),'o selo de versão voltou para a barra de baixo');assert.equal(typeof w.agVersaoDiagnostico,'function','o Menu abre o diagnóstico por window.agVersaoDiagnostico');assert.match(fs.readFileSync('ui-campo.js','utf8'),/'Versão e diagnóstico'[^\n]*agMenuAcao\(\\'agVersaoDiagnostico\\'\)/,'o Menu tem a linha Versão e diagnóstico');
for(const dom of [w,clean,interrupted,hostile])dom.close();
console.log('Diagnóstico: versão, erros, rejeições, histórico limitado, interrupção e edição preservada OK.');
