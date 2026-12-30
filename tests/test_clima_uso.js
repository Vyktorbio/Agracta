/* Clima usado de verdade (14/12/2026): janela de aplicação com fim real,
 * motivo que não desmente o limite, vírgula decimal no painel e o quadro da
 * aplicação com o mesmo critério da página do clima.
 *
 * Rodar: node tests/test_clima_uso.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; console.log('  ok    ' + m); }
const cp = fs.readFileSync('clima-pagina.js', 'utf8');
const app = require('./_fonte_app.cjs')();

console.log('\n1. Janela de aplicação');
const ctx = { console, document: { addEventListener() {}, getElementById() { return null; }, querySelector() { return null; } } };
ctx.window = ctx; ctx.globalThis = ctx; ctx.addEventListener = () => {};
vm.createContext(ctx);
ctx.AgractaDecimais = require("../modulos/decimais.js");
vm.runInContext(cp, ctx, { filename: 'clima-pagina.js' });
const J = ctx.agClimaJanelas, A = ctx.agClimaAvaliarHora;
ok(typeof J === 'function' && typeof A === 'function' && ctx.agClimaLimites.ventoMax === 10, 'janela, avaliação e limites expostos');
const bom = { temp: 22, ur: 70, vento: 5, chuva: 0 }, ruim = { temp: 22, ur: 70, vento: 15, chuva: 0 };
let j = J([Object.assign({ t: '2026-12-14T08:00' }, bom), Object.assign({ t: '2026-12-14T09:00' }, ruim)]);
ok(j.length === 1 && j[0].de === '2026-12-14T08:00' && j[0].fim === '2026-12-14T09:00', 'uma hora boa: 08:00 às 09:00, não 08:00 às 08:00');
j = J([Object.assign({ t: '2026-12-14T22:00' }, bom), Object.assign({ t: '2026-12-14T23:00' }, bom)]);
ok(/T00:00$/.test(j[0].fim), 'virada da meia-noite termina às 00:00');
ok(/vento 10,4 km\/h/.test(A({ vento: 10.4 }).falhas.join()), 'vento 10,4 reprovado aparece com a casa decimal');
ok(/vento 15 km\/h/.test(A({ vento: 15.2 }).falhas.join()), 'longe do limite, inteiro basta');
ok(/temp 30,3 °C/.test(A({ temp: 30.3 }).falhas.join()) && /UR 49 %/.test(A({ ur: 49 }).falhas.join()), 'temperatura e UR seguem a mesma regra');
ok(/livre\.fim\|\|livre\.ate/.test(cp) && /j\.fim\|\|j\.ate/.test(cp), 'as duas telas mostram o fim da janela');

console.log('\n2. Painel e aplicação');
ok(/toFixed\(dec\)\.replace\('\.',','\)/.test(app), 'painel do clima com vírgula decimal');
ok(!/'centro do mapa \('\+/.test(app), 'rodapé do painel sem repetir a coordenada');
ok(/window\.agClimaAvaliarHora\(\{temp:cl\.temp,ur:cl\.umidade,vento:cl\.vento,chuva:cl\.chuva\}\)/.test(app), 'aplicação usa o critério da página do clima');
ok(!/Janela de Pulverização Ideal \(BPL\)/.test(app) && /'Agora'\+/.test(app), 'o quadro diz que é o tempo de agora');
ok(/o clima dela entra ao tocar em Iniciar/.test(app), 'aplicação de outro dia avisa de onde vem o clima dela');

ok(/function _aplDataMudou\(\)/.test(app) && /_bbchSugAtualiza\(\\'aeBBCH\\',\\'aeData\\',\\'aeBBCHSug\\'\);_aplDataMudou\(\)/.test(app), 'trocar a data refaz a nota e o preenchimento do clima');
ok(/'UR '\+Math\.round\(cl\.umidade\)\+' %'/.test(app) && /' km\/h':''\)/.test(app), 'início/fim: "UR 73 %", "vento 4,9 km/h"');

console.log('\n' + n + ' ok');
