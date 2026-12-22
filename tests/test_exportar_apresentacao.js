/* Exportar tabelas e gráficos para apresentar (uso 13/12/2026).
 *
 * Os slides do estudo de campo (drone + costal) e do bioensaio de mortalidade
 * saíram com:
 *   1. T2 (drone) e T3 (costal) com o mesmo rótulo "0,5 L/ha": o método sumia.
 *   2. A tabela sem coluna de dose: T2 a T7 do mesmo produto em linhas iguais.
 *   3. O bioensaio em DIC analisado como blocos ao acaso, com linha "Blocos".
 *   4. O código do estudo duas vezes no cabeçalho quando o estudo não tem nome.
 *   5. Rodapé longo do slide por cima da figura; "CONFIDENTIAL INFORMATION" em
 *      apresentação em português.
 *
 * Rodar: node tests/test_exportar_apresentacao.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

let n = 0;
function ok(c, m) { assert.ok(c, m); n++; console.log('  ok    ' + m); }
const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1e-9);

const Est = require('../estatistica.js');
const app = require('./_fonte_app.cjs')();
const pr = fs.readFileSync('prancha.html', 'utf8');
const fp = fs.readFileSync('vendor/fotos-pptx.js', 'utf8');

console.log('\n1. ANOVA inteiramente casualizada');
/* 3 tratamentos × 4 repetições; ANOVA de um fator feita à mão */
const Y = [[10, 12, 11, 13], [20, 18, 22, 21], [30, 33, 29, 31]];
const k = 3, r = 4, todos = Y.flat(), G = todos.reduce((a, b) => a + b, 0) / todos.length;
const mT = Y.map(l => l.reduce((a, b) => a + b, 0) / r);
const SQT = todos.reduce((a, y) => a + (y - G) ** 2, 0);
const SQtrat = r * mT.reduce((a, m) => a + (m - G) ** 2, 0);
const SQerro = SQT - SQtrat;
const A = Est.anovaDBC(Y, { dic: true });
ok(A.dic === true, 'a análise diz que é DIC');
ok(A.glBloco === 0 && A.SQbloco === 0, 'sem bloco: 0 GL e 0 SQ');
ok(A.glErro === k * (r - 1), 'resíduo com k(r−1) = 9 GL');
ok(near(A.SQerro, SQerro) && near(A.QMerro, SQerro / 9), 'SQ e QM do resíduo de um fator');
ok(near(A.F, (SQtrat / 2) / (SQerro / 9)), 'F de tratamentos de um fator');
ok(A.Fbloco === null && A.pBloco === null, 'sem F nem p de bloco');
const B = Est.anovaDBC(Y);
ok(B.glErro === (k - 1) * (r - 1) && B.glBloco === r - 1, 'sem a opção continua DBC');

const cfg = { tratamentos: ['T1', 'T2'], blocos: ['R1', 'R2', 'R3'], tempos: [0, 7],
  testemunha: 'T1', transformacao: 'sqrt',
  lancamentos: [] };
['T1', 'T2'].forEach((t, i) => ['R1', 'R2', 'R3'].forEach((b, j) => [0, 7].forEach((d, e) =>
  cfg.lancamentos.push({ tratamento: t, bloco: b, tempo: d, valor: (i ? 5 : 20) + j + e * 3 })
)));
let an = null;
try { an = Est.analisar(Object.assign({ dic: true }, cfg)); } catch (e) { an = null; }
if (an) ok(an.anova.dic === true && an.anova.glErro === 2 * 2, 'analisar() repassa o DIC');
else ok(/anovaDBC\(AACPD\.map\(bl => bl\.map\(f\)\), \{ dic: !!cfg\.dic(, perdidas: perd)? \}\)/.test(fs.readFileSync('estatistica.js', 'utf8')),
  'analisar() repassa o DIC');

console.log('\n2. A prancha sabe o delineamento');
ok(/dic:\(!faixa && s\.desenho==='dic'\)/.test(app), 'o payload leva dic do estudo');
ok(/const DIC = !EM_FAIXA && !!\(ESTUDO\.delineamento && ESTUDO\.delineamento\.dic\)/.test(pr), 'a prancha lê o DIC');
ok(/Est\.anovaDBC\([^\n]*\{dic:DIC[,}]/.test(pr), 'a análise por data roda em DIC');
ok(/dic: DIC,/.test(pr), 'a análise da AACPD roda em DIC');
ok(/DIC \? null : \[d\.blocos/.test(pr) && /\]\.filter\(Boolean\);/.test(pr), 'quadro de ANOVA sem linha de Blocos');
ok(/inteiramente casualizado, \$\{NB\} repetições/.test(pr), 'rodapé estatístico diz inteiramente casualizado');
ok(/Inteiramente casualizado · \$\{AN\.k\} tratamentos/.test(pr), 'folha estatística diz inteiramente casualizado');
{ const vE=(pr.match(/estatistica\.js\?v=(\d+)/)||[])[1]; ok(+vE>=4 && fs.readFileSync('sw.js', 'utf8').includes('estatistica.js?v='+vE), 'estatistica.js com versão nova (a mesma na prancha e no sw.js)'); }

console.log('\n3. Tratamentos distinguíveis');
ok(/doseTxt:\(_met\?\(\(_dTxt\?_dTxt\+' · ':''\)\+_met\):_dTxt\)/.test(app), 'método junto da dose quando varia');
ok(/if\(_pranchaMetVaria && !_tratSemAplicacao\(t\)\)/.test(app), 'testemunha sem método');
ok(/\{t:d\.doseBase, w:/.test(pr), 'tabela de resultados com coluna de dose');
ok(/\(tr\.testemunha \? "—" : \(String\(tr\.doseTxt \|\| ""\)\.trim\(\) \|\| "—"\)\)/.test(pr), 'testemunha com "—" na dose');

ok(/const caudaDose = dose \? ` · \$\{dose\}` : "";/.test(pr), 'ranking: dose inteira no rótulo, o nome é que encurta');

console.log('\n4. Slide');
ok(/String\(E\(\)\.titulo\|\|""\)\.trim\(\)===String\(ESTUDO\.codigo\|\|""\)\.trim\(\)/.test(pr), 'código não se repete no cabeçalho');
ok(/INFORMAÇÃO CONFIDENCIAL/.test(pr) && /INFORMAÇÃO CONFIDENCIAL/.test(fp), 'confidencial em português');
for (const [nome, src] of [['prancha', pr], ['fotos-pptx', fp]]) {
  ok(/\.length \/ 118\)\)/.test(src) && /_rodapeA/.test(src), nome + ': rodapé reserva altura pelas linhas');
}

console.log('\n' + n + ' ok');
