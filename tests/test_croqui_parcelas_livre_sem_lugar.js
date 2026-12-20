'use strict';
/* Croqui das parcelas com parcelas LIVRES, parte ainda sem lugar no mapa.
 *
 * layout() comparava o total de parcelas desenhadas com o de parcelas
 * cadastradas e, se não batia, trocava tudo por "A ordem de campo não
 * corresponde… Confira a randomização". Com parcelas livres a diferença é só
 * o que falta marcar, e o aviso certo é "N parcela(s) ainda sem lugar marcado
 * no mapa". A randomização estava certa; mandar conferi-la confunde.
 *
 * Rodar: node tests/test_croqui_parcelas_livre_sem_lugar.js
 */
const assert = require('node:assert/strict'), fs = require('fs'), { JSDOM } = require('jsdom');
const source = require('./_fonte_app.cjs')();
function fn(name) { const start = source.indexOf('function ' + name + '('); assert(start >= 0, name); const end = source.indexOf('\nfunction ', start + 1); return source.slice(start, end < 0 ? source.length : end); }
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://agracta.test', runScripts: 'outside-only' }), w = dom.window;
w._authUser = { uid: 'tester' }; w.normalizeStudy = s => s; w._repLetter = r => 'ABCD'[r - 1]; w._repDisplay = w._repLetter;
w._campoCode = (t, r) => t + w._repLetter(r); w.ensureStudyRandomizacao = s => s.randomizacao;
w._parseParcelaDim = s => s ? { comprimento: 5, largura: 3 } : null;
['_croquiLivreLimpo', 'croquiPos', 'croquiGrade', '_avRowKey', '_avRowsForStudy'].forEach(name => w.eval(fn(name)));
w.eval(fs.readFileSync('vendor/croqui-campo-core.js', 'utf8'));
w.data = {}; w.todayISO = () => '2026-09-19';
w.eval(fs.readFileSync('vendor/avaliacao-core.js', 'utf8'));
w.eval(fs.readFileSync('croqui-parcelas.js', 'utf8'));
const P = w.AgractaParcelas;

const ordem = [{ tratId: 'T2', tratNum: 2, rep: 1, parcela: 1 }, { tratId: 'T1', tratNum: 1, rep: 1, parcela: 2 },
               { tratId: 'T1', tratNum: 1, rep: 2, parcela: 3 }, { tratId: 'T2', tratNum: 2, rep: 2, parcela: 4 }];
const base = { id: 'S', codigo: 'L1', numRepeticoes: 2, randomizado: true, tratamentos: [{ id: 'T1' }, { id: 'T2' }],
  randomizacao: { ordem }, avaliacoes: [],
  croqui: { lat: -22, lng: -47, ang: 0, livre: { tipo: 'ret', itens: [
    { ordem: 1, x: 0, y: 0, w: 3, h: 5 }, { ordem: 2, x: 4, y: 0, w: 3, h: 5 }] } } };

/* 2 de 4 com lugar: o aviso é o que falta marcar, não a randomização */
const st = JSON.parse(JSON.stringify(base)), antes = JSON.stringify(st);
const g = P.layout(st);
assert.equal(g.parcelas.length, 0, 'croqui incompleto não é desenhado como se fosse o ensaio inteiro');
assert.ok(g.problemas.some(p => /2 parcela\(s\) ainda sem lugar marcado no mapa/.test(p)), 'diz quantas faltam marcar');
assert.ok(!g.problemas.some(p => /randomiza/i.test(p)), 'não manda conferir a randomização');
assert.equal(JSON.stringify(st), antes, 'consultar não altera o estudo nem apaga as parcelas marcadas');

/* todas com lugar: desenha as 4 */
const cheio = JSON.parse(JSON.stringify(base));
cheio.croqui.livre.itens.push({ ordem: 3, x: 8, y: 0, w: 3, h: 5 }, { ordem: 4, x: 12, y: 0, w: 3, h: 5 });
const g2 = P.layout(cheio);
assert.equal(g2.parcelas.length, 4);
assert.deepEqual([...g2.parcelas].map(p => p.row.key), ['T2R1', 'T1R1', 'T1R2', 'T2R2']);

/* sorteio com parcela repetida continua acusando a randomização */
const dup = JSON.parse(JSON.stringify(cheio));
dup.randomizacao.ordem[1] = Object.assign({}, dup.randomizacao.ordem[0]);
const g3 = P.layout(dup);
assert.equal(g3.parcelas.length, 0);
assert.ok(g3.problemas.some(p => /randomiza/i.test(p)), 'duplicata ainda aponta a randomização');

dom.window.close();
console.log('Croqui das parcelas livres: falta de lugar dita como tal, sem apagar dados OK.');
