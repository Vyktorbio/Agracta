'use strict';
/* ACABAMENTO: O QUE A TELA MOSTRAVA CRU.
 *
 * Achados de uso (09/12/2026), com um estudo fictício completo:
 *   - dose "250" ao lado de "400 mL/ha" (unidade declarada no estudo, mas a
 *     ficha e Resultados mostravam o número cru); V. Calda "150" sem L/ha;
 *   - "dbc" cru na ficha; dossiê com "Volume de calda: Não informado" com
 *     150 L/ha em todos os tratamentos;
 *   - "aplicacao.memoriaCalculo" na trilha; "auto_2026-11-25|Severidade…:
 *     Pendente — Não calculado no fechamento" no fechamento; lote e lista de
 *     avaliações com 2026-12-09 e ids internos;
 *   - "Controle 67,668%" e médias com 3 casas no ranking de Resultados;
 *   - aviso de local criado apontando para "☰ Menu", que não existe mais no mapa;
 *   - README com a aba "Conhecimento", que na barra se chama Resultados;
 *   - "Excluir" vermelho ao lado de "Abrir" no cartão do estudo.
 *
 * Rodar: node tests/test_acabamento_uso.js
 */
const assert = require('node:assert/strict');
const fs = require('fs');
const c = require('./state-harness.cjs').createContext();
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };
const src = f => fs.readFileSync(f, 'utf8');

console.log('\nFicha do estudo');
const st = { doseUnidade: 'mL/ha', tratamentos: [{ id: 'T1', dose: '', volume: '' }, { id: 'T2', dose: '400 + 0,25%', volume: '150' }, { id: 'T3', dose: '250', volume: '150' }] };
ok(c.doseTextoDe(st, '250') === '250 mL/ha', 'dose só com número ganha a unidade declarada do estudo');
ok(c.rotuloDelineamento('dbc') === 'Blocos ao acaso (DBC)' && c.rotuloDelineamento('faixas') === 'Faixas' && c.rotuloDelineamento('') === 'Blocos ao acaso (DBC)', '"dbc" vira o nome do delineamento');
ok(c._volumeCaldaTexto('150') === '150 L/ha' && c._volumeCaldaTexto('200 L/ha') === '200 L/ha' && c._volumeCaldaTexto('') === '', 'V. Calda só com número é L/ha');
ok(c.volumeCaldaDoEstudo(st) === '150 L/ha', 'volume do estudo: um valor só quando todos usam o mesmo');
ok(c.volumeCaldaDoEstudo({ tratamentos: [{ volume: '150' }, { volume: '200' }] }) === 'varia por tratamento (150 a 200 L/ha)', 'volumes diferentes: a faixa');
const app = require('./_fonte_app.cjs')();
ok(/esc\(doseTextoDe\(study,t\.dose\)\|\|"—"\)/.test(app) && /esc\(_volumeCaldaTexto\(t\.volume\)\|\|"—"\)/.test(app), 'tabela de tratamentos da ficha usa dose e volume com unidade');
ok((app.match(/rotuloDelineamento\(study\.delineamento\|\|study\.desenho\)/g) || []).length === 3, 'título, campo e bancada mostram o delineamento por extenso');

console.log('\nTrilha, fechamento, lote');
ok(c._trilhaAcaoRotulo('aplicacao.memoriaCalculo') === 'Memória de cálculo' && c._trilhaAcaoRotulo('Edição de Avaliação') === 'Edição de avaliação', 'ação técnica aparece com nome de gente');
ok(/esc\(_trilhaAcaoRotulo\(entry\.action\)\)/.test(app), 'a trilha usa o rótulo (o gravado não muda)');
const est = { avaliacoes: [{ id: 'auto_2026-12-02', data: '2026-12-02' }, { id: 'auto_2026-11-25', data: '2026-11-25' }] };
ok(c._bioJobRotulo(est, 'auto_2026-11-25|Severidade de ferrugem (%)') === 'AV 1 (25/11) · Severidade de ferrugem (%)', 'pendência do fechamento: "AV 1 (25/11) · Severidade…"');
ok(c._bioJobRotulo(est, 'outra|x') === 'outra|x', 'chave desconhecida sai como está (nada some)');
ok(/'ainda não calculada'/.test(app), '"Não calculado no fechamento" vira "ainda não calculada"');
ok(/Recebido em '\+\s*esc\(isoToBR\(l\.recebidoEm\)/.test(app) && /validade '\+\(isoToBR\(l\.validade\)/.test(app), 'lote: datas em dd/mm/aaaa');
ok(/APL registrada para a data ' \+ \(isoToBR\(ap\.data\)/.test(app), 'trilha nova da aplicação com data em BR');
ok(/toque em Mapa \(barra de baixo\) → Editar quadras/.test(app) && !/toque em ☰ Menu → Editar quadras/.test(app), 'aviso de local criado aponta para Mapa (barra de baixo)');
ok(/Põe primeiro as variáveis desse tipo/.test(app), 'Tipo de estudo não promete o que não faz');

console.log('\nResultados e dossiê');
const integ = src('integracoes.js');
ok(/w\.doseTextoDe\(st,t\.dose\)/.test(integ), 'Resultados e dossiê recebem a dose com unidade');
ok(/n\(r\.media,2\)/.test(integ) && /n\(r\.controle,1\)/.test(integ) && /n\(r\.dp,2\)/.test(integ), 'tabela: média e DP com 2 casas, controle com 1');
const nFn = new Function('return ' + integ.match(/function n\(x,d\)\{[^\n]*\}/)[0])();
ok(nFn(67.668, 1) === '67,7' && nFn(6.493, 2) === '6,49' && nFn(0.0291) === '0,029', 'casas: 67,668 → 67,7; 6,493 → 6,49; padrão segue 3');
const ep = src('estudo-pagina.js');
ok(/num\(r\.media,2\)/.test(ep) && /num\(r\.controle,1\)/.test(ep), 'ranking: média com 2, controle com 1');
ok(/w\.volumeCaldaDoEstudo\(st\)/.test(ep), 'dossiê: volume de calda vem dos tratamentos');
ok(/<details class="con-mais">/.test(integ) && /'estExcluir','Excluir estudo'/.test(integ), 'cartão: Excluir dentro do ⋯, longe do Abrir');
ok(/\.con-mais/.test(src('agracta-visual.css')), 'estilo do ⋯');
const pa = src('protocolo-avaliacoes.js');
ok(/> AV '\+\(i\+1\)\+' · '\+esc\(br\)/.test(pa) && !/esc\(a\.tipo\|\|a\.id\)/.test(pa), 'aplicar regras: "AV 1 · 25/11/2026", sem id interno');
ok(/Mapa, Resultados, Hoje/.test(src('README.md')), 'README: a aba se chama Resultados');

console.log('\n' + n + ' verificações ok');
