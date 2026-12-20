/* Revisão do zero (20/12/2026), último lote (5.7.9): voltar, eixo da quadra,
 * escala do protocolo pelo nome, plurais e textos.
 *
 * Rodar: node tests/test_revisao_lote_5.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }
const ler = f => fs.readFileSync(f, 'utf8');

/* ---- O croqui nasce no eixo do retângulo mínimo da quadra ---- */
{
  const src = ler('modulos/croqui-mapa.js');
  const i = src.indexOf('function quadraEixo('), j = src.indexOf('function quadraCentro(');
  const c = { Math, QGEO: {}, ensureQGEO() {} }; vm.createContext(c); vm.runInContext(src.slice(i, j), c);
  const la = -22, lo = -47, k = Math.cos(la * Math.PI / 180);
  const P = (x, y) => [la + y / 110540, lo + x / (111320 * k)];
  c.QGEO.a = [P(0, 0), P(100, 0), P(100, 60), P(0, 60)];
  c.QGEO.b = [P(0, 0), P(50, 0), P(100, 0), P(100, 60), P(50, 60), P(0, 60)];
  ok(Math.abs(c.quadraEixo('a') - c.quadraEixo('b')) < 1e-6, 'ponto no meio do lado maior não gira o croqui 90°');
}

/* ---- Voltar fecha os painéis do mapa antes de sair do app ---- */
{
  const v = ler('voltar.js');
  ok(/'medirPanel'/.test(v) && /croquiEuDesligar/.test(v) && /navStop/.test(v) && /toggleQuadraEdit/.test(v), 'medir, onde estou, navegação e editor de quadras');
  ok(!/closeNemAmostras/.test(v), 'sem a janela de amostras que não existe mais');
}

/* ---- Escala do protocolo usa a faixa do nome ---- */
{
  const c = { globalThis: null };
  c.globalThis = c;
  c._avEscalaDoNome = v => /0–9/.test(v) ? { min: 0, max: 9 } : null;
  vm.createContext(c); vm.runInContext(ler('vendor/protocolo-avaliacao-core.js'), c);
  const P = c.ProtocoloAvaliacaoCore;
  const st = { tratamentos: [{ id: 'T1' }], numRepeticoes: 1,
    avaliacoes: [{ id: 'a', data: '2026-12-01', variaveis: ['Mancha (0–9)'], tipos: { 'Mancha (0–9)': 'escala' }, varcfg: {},
      notas: { T1R1: { 'Mancha (0–9)': '7' } } }] };
  const p = { variaveis: [{ nome: 'Mancha (0–9)', tipo: 'escala', cfg: { calculoControle: 'nenhum', escalaModo: 'indice', escalaMin: 0, escalaMax: 9, escalaLegenda: '0 a 9' } }] };
  let erro = null; try { P.preparar(st, p, ['a']); } catch (e) { erro = e.message; }
  ok(!erro || !/reinterpretar/.test(erro), 'gravar 0–9 numa escala que já era 0–9 pelo nome não é "reinterpretar"');
  ok(/_avEscalaDoNome/.test(ler('protocolo-avaliacoes.js')), 'o editor abre com a faixa do nome');
}

/* ---- Plurais ---- */
{
  ok(/' alteração':' alterações'/.test(ler('firebase-sync.js')), '"1 alteração" no selo');
  ok(/_nt===1\?' tratamento'/.test(ler('modulos/protocolo-importar.js')), '"1 tratamento" ao ler o protocolo');
  ok(/'item de cache removido','itens de cache removidos'/.test(ler('modulos/backup-exportar.js')), '"1 item de cache removido"');
}

console.log('Revisão do zero, último lote: ' + n + ' verificações ok.');
