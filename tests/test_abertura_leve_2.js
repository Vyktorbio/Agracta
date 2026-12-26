/* A página do estudo e o mapa não refazem trabalho caro (26/12/2026).
 *
 * Medido num Chromium com a CPU 4× mais lenta (celular de entrada), estudo com
 * 8 tratamentos, 4 repetições e 15 análises (3 variáveis × 5 datas):
 * abrir a página do estudo travava a tela por mais de 10 s. Três causas:
 *   1. o valor crítico de Tukey (integral numérica) era recalculado para cada
 *      análise, com os mesmos tratamentos e graus de liberdade;
 *   2. os botões "colunas" das tabelas mediam e escreviam uma tabela por vez;
 *   3. ao abrir, o mapa voava do Brasil inteiro até o local e baixava as
 *      imagens de satélite de cada zoom do caminho.
 * Os NÚMEROS NÃO MUDAM: aqui a conta nova é comparada bit a bit com a original.
 *
 * Rodar: node tests/test_abertura_leve_2.js
 */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs');
const src = fs.readFileSync('modulos/estatistica-estudo.js', 'utf8');
const linha = n => { const m = src.match(new RegExp('^function ' + n + '\\(.*$', 'm')); assert.ok(m, n); return m[0]; };
const nomes = ['_lgamma', '_erfc', '_ncdf', '_prange', '_ptukey', '_qtukey'];
const montar = fontes => new Function(fontes.join('\n') + '\nreturn {' + nomes.join(',') + '};')();
const novo = montar(nomes.map(linha));
/* A conta como era até a versão 600. */
const original = montar(nomes.map(n => n === '_prange' ?
  'function _prange(w,k){ if(w<=0)return 0; var lo=-8,hi=8,n=240,h=(hi-lo)/n,sum=0,SQ=Math.sqrt(2*Math.PI); for(var i=0;i<=n;i++){ var u=lo+i*h,f=Math.exp(-u*u/2)/SQ*Math.pow(_ncdf(u)-_ncdf(u-w),k-1),wg=(i===0||i===n)?1:(i%2?4:2); sum+=wg*f; } return Math.min(1,Math.max(0,k*sum*h/3)); }' :
  n === '_qtukey' ? 'function _qtukey(k,nu,alpha){ alpha=alpha||0.05; var target=1-alpha,lo=0.1,hi=30; for(var it=0;it<60;it++){ var mid=(lo+hi)/2; if(_ptukey(mid,k,nu)<target) lo=mid; else hi=mid; } return (lo+hi)/2; }' : linha(n)));

for (const k of [2, 3, 5, 8, 12]) for (const w of [0, 0.4, 1.9, 3.77, 8, 25]) assert.ok(Object.is(novo._prange(w, k), original._prange(w, k)), 'amplitude ' + w + '/' + k);
for (const [k, nu, a] of [[3, 6], [4, 9], [5, 12], [8, 21], [8, 21, 0.01], [7, 18], [6, 2500]]) {
  const q = original._qtukey(k, nu, a);
  assert.ok(Object.is(novo._qtukey(k, nu, a), q), 'valor crítico ' + k + '/' + nu + ' igual bit a bit');
  assert.ok(Object.is(novo._qtukey(k, nu, a), q), 'e de novo, já guardado');
}
/* Guardado = não integra outra vez. */
const conta = montar(nomes.map(n => n === '_ptukey' ? linha(n).replace('{', '{ _ptukey.n=(_ptukey.n||0)+1;') : linha(n)));
conta._qtukey(8, 21, 0.05); const n1 = conta._ptukey.n;
for (let i = 0; i < 14; i++) conta._qtukey(8, 21, 0.05);
assert.equal(conta._ptukey.n, n1, '15 análises do mesmo desenho fazem a integral uma vez só');
conta._qtukey(8, 20, 0.05); assert.ok(conta._ptukey.n > n1, 'outro grau de liberdade faz a própria conta');

/* Tabelas: todas as medidas antes de qualquer escrita. */
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { JSDOM = null; }
(async () => {
  if (JSDOM) {
    const dom = new JSDOM('<body>' + '<div class="av-scroll"><table></table></div>'.repeat(4) + '</body>', { runScripts: 'outside-only' }), w = dom.window, ordem = [];
    const larg = [900, 200, 900, 200];
    [...w.document.querySelectorAll('.av-scroll')].forEach((b, i) => {
      Object.defineProperty(b, 'scrollWidth', { get() { ordem.push('ler'); return larg[i]; } }); Object.defineProperty(b, 'clientWidth', { get: () => 300 }); });
    const pa = fs.readFileSync('protocolo-avaliacoes.js', 'utf8');
    const ini = pa.indexOf('/* Controles visíveis no desktop');
    new w.MutationObserver(() => {}); w.eval(pa.slice(ini));
    const navs = [...w.document.querySelectorAll('.av-scroll-nav')];
    assert.deepEqual(navs.map(n => n.hidden), [false, true, false, true], 'os botões aparecem só na tabela que não cabe');
    assert.deepEqual(navs.map(n => n.children[0].disabled), [true, true, true, true], 'no início, "anteriores" desligado');
    assert.equal(ordem.length, 4, 'uma medida por tabela');
  } else console.log('PULADO: jsdom não está instalado (só a parte das tabelas).');

  /* Mapa: sem voo ao abrir; com voo ao trocar de local. */
  const loc = fs.readFileSync('modulos/locais-quadras.js', 'utf8');
  const f = loc.slice(loc.indexOf('function enquadrarLocalInicial('), loc.indexOf('/* Grava a preferência de lugar'));
  const usar = (quadras) => { const feito = []; const anota = n => (...a) => feito.push([n, a[a.length - 1]]);
    const c = new Function('feito', 'anota', 'quadras', `var _mapInitialLocalPending=true, ESTACAO_CENTER=[-14,-51], SAT_MAX_ZOOM=21, localAtivo='x', LOCAIS={x:{centro:[-22,-47],zoom:16}}, QGEO=quadras;
      var _map={invalidateSize(){},setBearing(){},getBearing(){return 0;},fitBounds:anota('fitBounds'),flyToBounds:anota('flyToBounds'),setView:anota('setView'),flyTo:anota('flyTo')};
      function ensureLocais(){} function quadrasDoLocal(){return Object.keys(QGEO);} function quadraPonto(){return null;} function initMap(){}
      ${f}; return {abrir:enquadrarLocalInicial, trocar:function(){flyToLocal('x');}};`)(feito, anota, quadras);
    return { c, feito }; };
  let m = usar({ a: [[-22, -47], [-22.01, -47.01]] }); m.c.abrir(); m.c.trocar();
  assert.deepEqual(m.feito.map(x => x[0]), ['fitBounds', 'flyToBounds']); assert.equal(m.feito[0][1].animate, false);
  m = usar({}); m.c.abrir(); m.c.trocar();
  assert.deepEqual(m.feito.map(x => x[0]), ['setView', 'flyTo']); assert.equal(m.feito[0][1].animate, false);
  console.log('Página do estudo e mapa: conta do Tukey uma vez só (mesmos números), tabelas medidas em bloco, abertura sem voo.');
})().catch(e => { console.error(e); process.exitCode = 1; });
