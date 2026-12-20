'use strict';
/* Croqui de quadras: nome de local com aspas.
 *
 * O esc do croqui.html só escapava & < >, mas é usado dentro de atributos
 * (data-lugar do botão do local, data-q da caixinha da quadra). Uma fazenda
 * chamada  Fazenda "Boa Vista"  cortava o atributo: o botão passava a dizer
 * "Fazenda " e o clique nele desmarcava todas as quadras.
 *
 * Rodar: node tests/test_croqui_lugar_aspas.js
 */
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const raiz = process.cwd();
const html = fs.readFileSync(path.join(raiz, 'croqui.html'), 'utf8').replace(/<script src="[^"]*"><\/script>/g, '');
const sq = (la, lo) => [[la, lo], [la + 0.001, lo], [la + 0.001, lo + 0.001], [la, lo + 0.001]];

function abre(local) {
  const h = { estudo: { codigo: 'E1' }, quadras: [
    { key: 'A1', id: 'A1', latlng: sq(-22.58, -47.52), local, localAtivo: true },
    { key: 'B1', id: 'B1', latlng: sq(-22.57, -47.51), local: 'Sítio', localAtivo: false }] };
  const vc = new VirtualConsole();
  return new JSDOM(html, { url: 'http://localhost/croqui.html', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.localStorage.setItem('agracta-croqui-handoff', JSON.stringify(h));
      w.HTMLCanvasElement.prototype.getContext = () => null;
      w.TextEncoder = require('util').TextEncoder;
      w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
      w.fetch = () => Promise.reject(new Error('off'));
    } });
}
const marcadas = d => [...d.querySelectorAll('input[data-q]:checked')].map(i => i.dataset.q);

const d1 = abre('Fazenda "Boa Vista"'), d2 = abre('Faz"><b id=injetado x="');
setTimeout(() => {
  try {
    const d = d1.window.document;
    const b = [...d.querySelectorAll('#sel-lugares [data-lugar]')].find(x => x.dataset.lugar.startsWith('Fazenda'));
    assert.ok(b, 'botão do local existe');
    assert.equal(b.dataset.lugar, 'Fazenda "Boa Vista"', 'o atributo guarda o nome inteiro');
    b.click();
    assert.deepEqual(marcadas(d), ['A1'], 'clicar no local isola as quadras dele, não desmarca tudo');
    const e = d2.window.document;
    assert.equal(e.getElementById('injetado'), null, 'nome do local não injeta atributo nem elemento');
    assert.ok([...e.querySelectorAll('#sel-lugares [data-lugar]')].some(x => x.dataset.lugar === 'Faz"><b id=injetado x="'));
    console.log('Croqui de quadras: local com aspas no botão e na seleção OK.');
    process.exit(0);
  } catch (err) { console.error(err); process.exit(1); }
}, 1500);
