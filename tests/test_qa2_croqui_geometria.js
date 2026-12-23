'use strict';
/* 2ª rodada do Antigravity, QA-11/12/19: parcelas livres marcadas ANTES do
   canto (coordenada local negativa). Centro, área, pegadores e "Onde estou"
   têm de olhar a caixa de x0 a largura, não de 0 a largura. A grade comum
   (x0 = 0) não muda. Rodar: node tests/test_qa2_croqui_geometria.js */
const fs = require('fs'), vm = require('vm');
let ok = 0, falhas = 0;
const ck = (c, m) => { if (c) { ok++; console.log('  ok    ' + m); } else { falhas++; console.log('  FALHA ' + m); } };
const ctx = { console, Math, JSON, document: { getElementById: () => null, createElement: () => ({}), head: { appendChild() {} } } };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync('vendor/croqui-campo-core.js', 'utf8'), ctx);
const C = ctx.CroquiCore;
const ordem = [{ tratId: 'T1', rep: 1, parcela: 1 }, { tratId: 'T2', rep: 1, parcela: 2 }];
/* duas parcelas 4 × 10 m, de x = −20 a −12 e y = −30 a −20 (à esquerda e abaixo do canto) */
const livre = { tipo: 'retangulo', itens: [{ ordem: 1, x: -20, y: -30, w: 4, h: 10 }, { ordem: 2, x: -16, y: -30, w: 4, h: 10 }] };
const g = C.grade({ tratamentos: 2, repeticoes: 1, ordem, livre });
ck(g.livre && g.x0 === -20 && g.y0 === -30 && g.largura === -12 && g.comprimento === -20, 'caixa das livres: x de −20 a −12, y de −30 a −20');
const area = C.areaHa(g);
ck(Math.abs(area - 0.008) < 1e-9, 'área = 8 × 10 m = 0,008 ha (obtido: ' + area + ')');
const cl = C.centroLocal(g);
ck(cl[0] === -16 && cl[1] === -25, 'centro local = (−16, −25) (obtido: ' + cl + ')');
const anc = { lat: -22.5, lng: -47.4, ang: 0 };
const c = C.centro(g, anc), esperado = C.pontoLatLng(-16, -25, anc);
ck(Math.abs(c[0] - esperado[0]) < 1e-12 && Math.abs(c[1] - esperado[1]) < 1e-12, 'pegador de arrastar fica no meio das parcelas');
/* no vão entre as duas? não há vão aqui; ponto no meio da caixa cai na parcela */
const dentro = C.pontoLatLng(-18, -25, anc);
const r = C.ondeEstou(dentro[0], dentro[1], 1, g, anc);
ck(r.parcela && r.parcela.ordem === 1, '"Onde estou" no meio da parcela 1 acha a parcela 1 (obtido: ' + (r.parcela && r.parcela.ordem) + ', ' + r.nivel + ')');
/* um ponto no vão de uma caixa com espaço entre parcelas */
const livre2 = { tipo: 'retangulo', itens: [{ ordem: 1, x: -20, y: -30, w: 4, h: 10 }, { ordem: 2, x: -10, y: -30, w: 4, h: 10 }] };
const g2 = C.grade({ tratamentos: 2, repeticoes: 1, ordem, livre: livre2 });
const vao = C.pontoLatLng(-13, -25, anc);
const r2 = C.ondeEstou(vao[0], vao[1], 0.5, g2, anc);
ck(r2.nivel === 'vao', 'ponto entre as parcelas, dentro da caixa, é "vão" e não "fora" (obtido: ' + r2.nivel + ')');
/* grade comum: nada muda */
const gg = C.grade({ tratamentos: 2, repeticoes: 2, comprimento: 10, largura: 4, colunas: 2, ordem: ordem.concat([{ tratId: 'T2', rep: 2, parcela: 3 }, { tratId: 'T1', rep: 2, parcela: 4 }]) });
ck(Math.abs(C.areaHa(gg) - gg.largura * gg.comprimento / 10000) < 1e-12 && C.centroLocal(gg)[0] === gg.largura / 2, 'grade comum: área e centro como antes');
/* QA-12/19: cancelar o GPS (arrastar na mão) não some com o indicador de precisão */
const ed = fs.readFileSync('modulos/croqui-editor.js', 'utf8');
const corpo = ed.slice(ed.indexOf('function croquiGpsCancelar'), ed.indexOf('function croquiAncorarNoGps'));
ck(!/\.remove\(\)/.test(corpo), 'cancelar o GPS esconde a linha de precisão em vez de removê-la do painel');
ck(!/-g0?\.largura\/2/.test(ed), 'pegadores do editor usam o centro da caixa (centroLocal), não largura/2');
const mapa = fs.readFileSync('modulos/croqui-mapa.js', 'utf8');
ck(/getTooltip\(\)[\s\S]{0,120}style\.fontSize=fonte\+'px'/.test(mapa), 'QA-22: rótulo fixo do croqui leva a fonte do próprio croqui, não só a variável global');
console.log('\n' + ok + ' ok, ' + falhas + ' falha(s)');
if (falhas) process.exit(1);
