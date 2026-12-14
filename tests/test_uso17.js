/* Uso 17 (14/12/2026): estudo novo do zero — código sugerido de verdade,
 * randomizado por padrão, texto da identificação coerente.
 *
 * Rodar: node tests/test_uso17.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; console.log('  ok    ' + m); }
const app = fs.readFileSync('app.js', 'utf8');
function pega(nome) { const i = app.indexOf('function ' + nome + '('); let d = 0, j = app.indexOf('{', i); for (; j < app.length; j++) { if (app[j] === '{') d++; else if (app[j] === '}' && --d === 0) break; } return app.slice(i, j + 1); }

console.log('\n1. Código do estudo');
const sug = (data) => new Function('data', 'todayISO', pega('_codigoEstudoSugerido') + '; return _codigoEstudoSugerido();')(data, () => '2026-12-14');
ok(sug({ Q1: { estudos: [{ codigo: 'EST-2026-0912' }, { codigo: 'EST-2026-1600' }, { codigo: 'LAB-2026-9999' }, { codigo: 'EST-2025-5000' }] } }) === 'EST-2026-1601', 'próximo número livre do ano, só entre EST do ano');
ok(sug({}) === 'EST-2026-0001', 'sem estudos: EST-AAAA-0001');
const ed = pega('renderStudyEditModal');
ok(!/placeholder="EST-2026-0847"/.test(ed), 'o exemplo fixo que parecia preenchido saiu');
ok(/_codSug\) s\.codigo=_codSug;/.test(ed) && /some\(function\(x\)\{return x\.id===s\.id;\}\)/.test(ed), 'só o estudo novo recebe a sugestão, editável');

console.log('\n2. Randomização');
ok(/workingStudy=newStudy\(\);[\s\S]{0,400}workingStudy\.randomizado=true;/.test(pega('openNewStudy')), 'estudo criado à mão nasce randomizado');
ok(/randomizado:false,/.test(pega('newStudy')), 'o construtor (usado pela importação) continua como era');
ok(/'Randomizado':'Randomizar'/.test(app) && !/Ativar random\./.test(app), 'botão "Randomizar", sem abreviação');

console.log('\n3. Identificação');
ok(/Vem da quadra \('/.test(app) && !/Em branco, a figura usa o que está na quadra/.test(app), 'o texto descreve os campos já preenchidos com a quadra');

console.log('\n' + n + ' ok');
