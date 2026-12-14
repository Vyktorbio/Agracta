/* Uso 14 (14/12/2026): memória de cálculo em quadros, mistura com "+" entre
 * parênteses, HAT no relatório, selo do topo e rótulos de laboratório.
 *
 * Rodar: node tests/test_uso14.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const C = require('../vendor/relatorio-core');
const B = require('../vendor/biocalc-campo-core.js');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; console.log('  ok    ' + m); }

console.log('\n1. "+" dentro de parênteses é um produto só');
const r1 = B.parseComponents('Padrão comercial (protioconazol + trifloxistrobina)', '0,5', 'L/ha');
ok(r1.components.length === 1 && r1.problems.length === 0, 'produto com composição entre parênteses não vira mistura');
ok(r1.components[0].nome === 'Padrão comercial (protioconazol + trifloxistrobina)', 'nome inteiro preservado');
const r2 = B.parseComponents('Fungicida (a + b) + Óleo mineral', '1 L/ha + 0,5%', 'L/ha');
ok(r2.components.length === 2 && r2.components[1].nome === 'Óleo mineral', 'mistura de verdade continua separando');
ok(B.parseComponents('A + B', '1 + 2', 'L/ha').components.length === 2, '"A + B" sem parênteses continua dois');
ok(JSON.stringify(B.partesMistura('X [a+b] + Y')) === '["X [a+b]","Y"]', 'colchetes também protegem');
const app = fs.readFileSync('app.js', 'utf8');
ok(/function _partesMistura\(txt\)/.test(app) && (app.match(/_partesMistura\(/g) || []).length >= 3, 'app usa a mesma separação ao vincular itens');
ok(/nv===0/.test(fs.readFileSync('vendor/protocolo-core.js', 'utf8')), 'protocolo usa a mesma regra');

console.log('\n2. Memória de cálculo em quadro');
const memCampo = { motor: 'BioCalculoCampo', tratamentos: [
  { id: 'T1', testemunha: true, semPreparo: true, metodo: 'co2' },
  { id: 'T2', metodo: 'drone', volumeCaldaLHa: 10, componentes: [{ nome: 'AGX', perFrasco: 3, unidadeMassa: 'mL' }], veiculo: { perFrasco: 57 }, caldaTotalMl: 60, erro: 'Carga mínima inicial do drone não confirmada.' },
  { id: 'T3', metodo: 'co2', volumeCaldaLHa: 150, componentes: [{ nome: 'AGX', perFrasco: 3, unidadeMassa: 'mL' }], veiculo: { perFrasco: 897 }, caldaTotalMl: 900, liberado: true }
] };
const memLab = { motor: 'BioCalculoLab', contexto: 'laboratorio', tratamentos: [
  { id: 'T1', testemunha: true, volumePoteMl: 50 },
  { id: 'T2', dose: '12,5', doseModo: 'ppm', produtoUl: 3.125, produtoMl: 0.003125, solventeMl: 49.996875, volumePoteMl: 50, liberado: true, sugestaoMae: { msg: 'Prepare uma solução-mãe 10×.' } }
] };
const ctx = (mem, momento) => ({ projection: { codigo: 'X', tratamentos: [], resultados: [] }, context: {},
  study: { aplicacoes: [{ id: 'a1', data: '2026-11-01', memoriaCalculo: mem }], avaliacoes: [{ id: 'v1', data: '2026-12-02', variaveis: ['M'], momento }] } });
const sc = C.sections(ctx(memCampo), C.data(ctx(memCampo)));
const pc = sc.find(s => s.title === 'Preparo da calda');
ok(pc && pc.rows.length === 3, 'campo: uma linha por tratamento');
ok(pc.rows[0][2] === 'Costal CO₂' && pc.rows[0][7] === 'Sem aplicação', 'testemunha: "Sem aplicação"');
ok(pc.rows[1][2] === 'Drone' && pc.rows[1][4] === 'AGX 3 mL' && pc.rows[1][5] === '57' && /drone não confirmada/.test(pc.rows[1][7]), 'drone: produto, água e o motivo de não liberar');
ok(pc.rows[2][7] === 'Liberado', 'costal liberado');
const anexo = sc.find(s => s.title === 'Anexo completo dos registros do estudo').rows;
ok(!anexo.some(r => /Memória de cálculo › Tratamentos/.test(r[0])) && anexo.some(r => /Memória de cálculo/.test(r[0])), 'anexo sem os tratamentos da memória, com o resto dela');
const sl = C.sections(ctx(memLab, { valor: 24, unidade: 'HAT' }), C.data(ctx(memLab, { valor: 24, unidade: 'HAT' })));
const pl = sl.find(s => s.title === 'Preparo das soluções');
ok(pl && !sl.find(s => s.title === 'Preparo da calda'), 'bancada: "Preparo das soluções", não calda');
ok(pl.rows[1][2] === '12,5 ppm' && pl.rows[1][3] === '3,13 µL' && /solução-mãe/.test(pl.rows[1][6]), 'concentração, µL de produto e solução-mãe');
ok(pl.rows[0][7] === 'Testemunha', 'testemunha da bancada');

console.log('\n3. HAT no rótulo da avaliação');
const av = sl.find(s => s.title === 'Avaliações').rows[0][0];
ok(av === 'AV 1 · 24 HAT (02/12/2026)', 'avaliação da bancada diz as horas');

console.log('\n4. Mapa');
const css = fs.readFileSync('styles.css', 'utf8');
ok(/body:has\(#measurePanel\) #cloudBadge\{bottom:auto!important;top:calc\(48px/.test(css), 'selo em edição desce para baixo do chip do clima');
ok(/\.lab-pin\.lab-pin-esq \.lab-pin-t\{left:auto;right:6px\}/.test(css) && /\.lab-pin\.lab-pin-oculto \.lab-pin-t\{display:none\}/.test(css), 'rótulo vira à esquerda ou some');
ok(/function _labRotulosDesempatar\(\)/.test(app) && /setTimeout\(_labRotulosDesempatar,0\)/.test(app) && /_map\.__labRotulos/.test(app), 'desempate depois de desenhar e a cada zoom');

console.log('\n' + n + ' ok');
