'use strict';
/* Texto do usuário na prancha não vira HTML/SVG.
 *
 * A prancha é aberta num iframe da mesma origem do app e monta a figura com
 * folha.innerHTML. Um código de estudo como  E1"><img onerror=...>  saía cru no
 * aria-label do SVG e rodava na origem do Agracta; o nome da variável entrava
 * cru no eixo vertical (raw:true); nomes de tratamento e momentos entravam crus
 * no painel "Quais dados".
 *
 * Rodar: node tests/test_prancha_escape.js
 */
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const raiz = process.cwd();
let html = fs.readFileSync(path.join(raiz, 'prancha.html'), 'utf8').replace(/<script src="[^"]*"><\/script>/g, '');

/* esc da página escapa também aspas (é usado dentro de atributos) */
const m = html.match(/const esc = s => [\s\S]*?\);\n/);
assert.ok(m, 'achei o esc da prancha');
const esc = eval(m[0].replace('const esc = ', '').trim().replace(/;$/, ''));
assert.equal(esc(`a"b'c<d>&`), 'a&quot;b&#39;c&lt;d&gt;&amp;');
assert.doesNotMatch(html, /raw:true, f:FC/, 'eixo vertical não usa raw com o nome da variável');

const MAL = 'E1"><img src=x id=pwned onerror="window.PWN=1">';
const h = {
  estudo: { codigo: MAL, variavel: { nome: 'Sev"><img id=pwned2 src=x onerror="window.PWN=2">' } },
  tratamentos: [
    { id: 'T1', testemunha: true, nome: 'Testemunha' },
    { id: 'T2', nome: 'Prod"><img id=pwned3 src=x onerror="window.PWN=3">', cor: '"><img id=pwned4 src=x>' },
    { id: 'T3', nome: 'Outro' }],
  daa: [7, 14], momentos: ['7 DAA', '14 DAA<img id=pwned5 src=x>'], blocos: [1, 2, 3, 4],
  sev: [[[10, 20], [12, 22], [11, 21], [13, 23]], [[5, 8], [6, 9], [4, 7], [5, 8]], [[3, 4], [2, 5], [3, 6], [2, 4]]]
};
const vc = new VirtualConsole();
const erros = []; vc.on('jsdomError', e => erros.push(String(e.message)));
const dom = new JSDOM(html, {
  url: 'http://localhost/prancha.html', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
  beforeParse(w) {
    w.localStorage.setItem('agracta-prancha-handoff', JSON.stringify(h));
    w.HTMLCanvasElement.prototype.getContext = () => null;
    w.TextEncoder = require('util').TextEncoder; w.TextDecoder = require('util').TextDecoder;
    w.eval(fs.readFileSync(path.join(raiz, 'estatistica.js'), 'utf8'));
    w.eval(fs.readFileSync(path.join(raiz, 'vendor/clima-correlacao-core.js'), 'utf8'));
    w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  }
});
setTimeout(() => {
  const w = dom.window, d = w.document;
  try {
    const svg = d.querySelector('#prancha');
    assert.ok(svg, 'a figura foi desenhada');
    for (const id of ['pwned', 'pwned2', 'pwned3', 'pwned4', 'pwned5'])
      assert.equal(d.getElementById(id), null, id + ': texto do usuário não injeta elemento');
    assert.equal(w.PWN, undefined, 'nenhum handler injetado rodou');
    assert.ok(svg.getAttribute('aria-label').endsWith('— ' + MAL), 'o código aparece como texto no aria-label');
    /* o painel mostra o nome do tratamento como texto e o checkbox segue ligado ao id */
    const rot = [...d.querySelectorAll('#g-sel-trat .rot-trat')].map(e => e.textContent);
    assert.ok(rot.some(t => t.includes('Prod"><img')), 'nome do tratamento aparece literal');
    assert.equal(d.querySelector('#g-sel-trat input[data-trat="T2"]').dataset.trat, 'T2');
    /* cor inválida volta para a paleta (vai crua em fill/stroke do SVG) */
    assert.match(d.querySelector('#g-sel-trat input[data-cor="T2"]').value, /^#[0-9a-f]{6}$/i);
    /* o title da testemunha não sai como template literal */
    const lt = d.querySelector('#g-sel-trat input[data-trat="T1"]').closest('label');
    assert.doesNotMatch(lt.getAttribute('title') || '', /\$\{/);
    assert.match(lt.getAttribute('title') || '', /não sai da figura/);
    console.log('Prancha: código do estudo, variável, tratamentos, momentos e cor saem escapados OK.');
    process.exit(0);
  } catch (e) { console.error(e); if (erros.length) console.error(erros.slice(0, 3)); process.exit(1); }
}, 1500);
