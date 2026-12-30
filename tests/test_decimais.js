'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const D = require('../modulos/decimais.js');
const app = require('../mcp/app-agracta.cjs').carregar();
const rel = require('../vendor/relatorio-core.js');

for (const [v, casas, pt, en] of [
  [1.005, 2, '1,01', '1.01'], [2.675, 2, '2,68', '2.68'],
  [-68.75, 1, '-68,8', '-68.8'], [-68.7499999999999, 1, '-68,8', '-68.8'],
  [-68.7499, 1, '-68,7', '-68.7'], [-0.001, 2, '0', '0'],
  [13 / 3, 2, '4,33', '4.33']
]) {
  assert.equal(D.formatar(v, casas, 'pt-BR'), pt);
  assert.equal(D.formatar(v, casas, 'en-US'), en);
  assert.equal(D.arredondar(v, casas), Number(en));
  assert.equal(rel.brNum(v, casas), pt);
  assert.equal(casas === 1 ? app._r1t(v) : app._avMediaTxt(v), pt);
}
for (const v of [null, undefined, NaN, Infinity, '', ' ', false]) {
  assert.equal(D.formatar(v, 2, 'en'), '—');
}
for (const s of ['1.234,56', '1,234.56', '1234.56', '1234,56']) {
  assert.equal(app._numBR(s, null), 1234.56);
  assert.equal(app._avLerDigitado(s, false).n, 1234.56);
  assert.ok(app._avLerDigitado(s, true).erro);
}
for (const s of ['1,23.45', '12.34,56', '12a']) {
  assert.equal(app._numBR(s, null), null);
  assert.ok(app._avLerDigitado(s, false).erro);
}
assert.equal(app._avLerDigitado('3.456', false, ['3.456']).n, 3.456);
assert.ok(app._avLerDigitado('3.456', false).erro);
assert.equal(app._avLerDigitado('1.200', true).n, 1200);

// Exercitar os formatadores privados das duas exportações sem iniciar a página.
function extrair(arquivo, nome, LG) {
  const fonte = fs.readFileSync(arquivo, 'utf8');
  const inicio = fonte.indexOf('function ' + nome + '(');
  assert.ok(inicio >= 0);
  return vm.runInNewContext('(' + fonte.slice(inicio, fonte.indexOf('}', inicio)+1) + ')',
    { AgractaDecimais: D, LG });
}
const campo = extrair('campo-3d-exportar.js', 'num');
assert.equal(campo(1234.5, 2, 'pt'), '1.234,50');
assert.equal(campo(1234.5, 2, 'en'), '1,234.50');
assert.equal(campo(-68.75, 1, 'en'), '-68.8');
assert.equal(extrair('clima-pagina.js', 'n', 'pt')(1.005, 2), '1,01');
assert.equal(extrair('clima-pagina.js', 'n', 'en')(2.675, 2), '2.68');
console.log('OK decimais PT/EN');
