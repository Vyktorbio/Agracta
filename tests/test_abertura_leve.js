/* A abertura não refaz trabalho caro (auditoria 01/12/2026, M2).
 *
 * Medido num Chromium com a CPU 4× mais lenta (celular de entrada), 120
 * estudos, segunda abertura do app. Mediana de 5 rodadas:
 *
 *                                         antes    depois
 *   init() do app.js                      432 ms   277 ms
 *   conferência do cofre (firebase-sync)  283 ms    60 ms
 *   maior trava contínua da tela          538 ms   306 ms
 *
 * Quatro causas, cada uma trancada aqui:
 *   1. todayISO() criava um Intl.DateTimeFormat novo a cada chamada, e o mapa
 *      chama milhares de vezes ao desenhar as quadras (~85 ms). Agora há um
 *      formatador por idioma + opções + fuso.
 *   2. O backup "ao abrir" serializava e gravava tudo com o mapa travado. O
 *      RETRATO continua saindo na hora, antes de a nuvem mesclar, e a gravação
 *      vai para o primeiro momento ocioso. Outro backup que chegue antes grava
 *      o da abertura primeiro, para a lista seguir em ordem de tempo.
 *   3. Os selos de Hoje e da Agenda recalculavam os eventos de todos os
 *      estudos antes de o mapa aparecer. Entram logo depois do primeiro quadro.
 *   4. A conferência do cofre offline fazia stable(clean()) do estado inteiro
 *      dos dois lados. JSON nativo igual já prova estado igual; a comparação
 *      que ignora a ordem das chaves só roda quando o JSON difere.
 *
 * Rodar: node tests/test_abertura_leve.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const app = fs.readFileSync('app.js', 'utf8');
const sync = fs.readFileSync('firebase-sync.js', 'utf8');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }
function fatia(fonte, ini, fim) {
  const i = fonte.indexOf(ini), j = fonte.indexOf(fim, i + ini.length);
  assert.ok(i >= 0 && j > i, 'não achei o trecho ' + ini);
  return fonte.slice(i, j);
}

/* ---- 1. formatador de data reaproveitado ---- */
{
  const codigo = fatia(app, 'function _agFormatador(', 'function _agNowHHMM(');
  let criados = 0;
  const Real = Intl.DateTimeFormat;
  const c = { AGRACTA_TIME_ZONE: 'America/Sao_Paulo', Object, JSON, Date, isNaN, String,
    Intl: { DateTimeFormat: function (l, o) { criados++; return new Real(l, o); } } };
  vm.createContext(c); vm.runInContext(codigo, c);
  const instante = Date.UTC(2026, 11, 3, 2, 30); /* 23:30 de 02/12 em São Paulo */
  const p1 = c._agDateParts(instante), p2 = c._agDateParts(instante + 60000);
  ok(p1.year === '2026' && p1.month === '12' && p1.day === '02' && p1.hour === '23', 'a data civil continua no fuso da operação');
  ok(p2.minute === '31', 'chamadas seguintes dão o resultado certo');
  for (let i = 0; i < 500; i++) c._agDateParts(instante + i * 1000);
  ok(criados === 1, '500 chamadas de _agDateParts criam um formatador só (criados: ' + criados + ')');
  const a = c._agFormatDateTime(instante, { hour: '2-digit', minute: '2-digit' });
  const b = c._agFormatDateTime(instante + 60000, { hour: '2-digit', minute: '2-digit' });
  ok(a === '23:30' && b === '23:31', 'formatar hora continua certo: ' + a + ' / ' + b);
  ok(criados === 2, 'opções diferentes ganham formatador próprio, e só um');
  ok(c._agFormatDateTime(instante) === '02/12/2026, 23:30', 'formato padrão intacto');
  c.AGRACTA_TIME_ZONE = 'UTC';
  ok(c._agDateParts(instante).day === '03', 'trocar o fuso não reaproveita o formatador do fuso antigo');
  ok(c._agFormatDateTime('não é data') === '', 'data inválida continua vazia');
}

/* ---- 2. backup "ao abrir": retrato agora, gravação depois ---- */
{
  const init = fatia(app, 'function init(){', 'try{load();}');
  ok(/window\._safetyAberturaPendente=safetySnap\(\);\s*_depoisDaAbertura\(_gravarBackupAbertura\)/.test(init),
    'o init tira o retrato na hora e agenda a gravação');
  ok(!/safetyBackup\('ao abrir'\)/.test(init), 'o init não grava mais o backup com o mapa travado');
  ok(init.indexOf('_safetyAberturaPendente=safetySnap()') < init.indexOf('authInit()'),
    'o retrato sai antes de a nuvem começar');

  const codigo = fatia(app, 'function _depoisDoPrimeiroQuadro(', 'function safetyApply(');
  const c = { gravados: [], ociosos: [], quadros: [] };
  c.window = c;
  c.requestIdleCallback = (fn, o) => { c.ociosos.push([fn, o]); };
  c.requestAnimationFrame = (fn) => { c.quadros.push(fn); };
  c.setTimeout = (fn) => fn();
  /* safetyBackup de verdade, com o armazenamento trocado por uma lista */
  c.safetyList = () => c.gravados.slice();
  c._safetyCounts = () => ({});
  c._safetyMaxCopias = () => 10;
  c.localStorage = { setItem: (k, v) => { c.gravados = JSON.parse(v); }, removeItem() {} };
  c.Promise = Promise; c.JSON = JSON; c.Math = Math;
  c.console = console;
  vm.createContext(c); vm.runInContext(codigo, c);

  c._safetyAberturaPendente = { ts: 1, data: { x: 1 } };
  c._depoisDaAbertura(c._gravarBackupAbertura);
  ok(c.ociosos.length === 1 && c.ociosos[0][1].timeout === 3000, 'a gravação espera o ocioso, com prazo');
  ok(c.gravados.length === 0, 'nada gravado antes do ocioso');
  c.ociosos[0][0]();
  ok(c.gravados.length === 1 && c.gravados[0].motivo === 'ao abrir' && c.gravados[0].ts === 1, 'no ocioso, grava o retrato da abertura');
  c._gravarBackupAbertura();
  ok(c.gravados.length === 1, 'e só uma vez');

  /* Excluir algo antes do ocioso: o da abertura vai primeiro. */
  c.gravados = [];
  c._safetyAberturaPendente = { ts: 1, data: { x: 1 } };
  c.safetyBackup('antes de excluir estudo', { ts: 2, data: { x: 2 } });
  ok(c.gravados.map(s => s.motivo).join(' | ') === 'ao abrir | antes de excluir estudo', 'outro backup antes do ocioso grava o da abertura primeiro, em ordem');
  ok(c._safetyAberturaPendente === null, 'e não sobra pendência para gravar de novo');

  /* ---- 3. selos depois do primeiro quadro ---- */
  ok(/render\(\);\s*renderLeg\(\);/.test(init), 'o mapa e a legenda desenham primeiro');
  ok(/_depoisDoPrimeiroQuadro\(function\(\)\{ try\{ updateTodayBadge\(\); \}catch\(e\)\{\} try\{ updateAgendaBadge\(\); \}catch\(e\)\{\} \}\)/.test(init),
    'os selos de Hoje e da Agenda entram depois do primeiro quadro, cada um no seu try');
  let rodou = 0;
  c._depoisDoPrimeiroQuadro(() => rodou++);
  ok(rodou === 0 && c.quadros.length === 1, 'espera o quadro ser pintado');
  c.quadros[0]();
  ok(rodou === 1, 'e roda logo em seguida');
}

/* ---- 4. conferência do cofre ---- */
{
  const codigo = fatia(sync, 'function clean(v){', '/* Firestore não aceita arrays');
  const c = { JSON, Object, Array, String };
  vm.createContext(c); vm.runInContext(codigo, c);
  ok(c.mesmoEstado({ a: 1, b: [1, { c: 2 }] }, { a: 1, b: [1, { c: 2 }] }), 'igual na mesma ordem');
  ok(c.mesmoEstado({ a: 1, b: 2 }, { b: 2, a: 1 }), 'igual com as chaves em outra ordem');
  ok(c.mesmoEstado({ a: 1, u: undefined }, { a: 1 }), 'campo indefinido conta como ausente, como antes');
  ok(!c.mesmoEstado({ a: 1, b: 2 }, { a: 1, b: 3 }), 'valor diferente é diferente');
  ok(!c.mesmoEstado({ a: [1, 2] }, { a: [2, 1] }), 'ordem de lista importa');
  ok(/iguais=mesmoEstado\(atual,snap\.state\)/.test(sync), 'a abertura usa a comparação rápida');
  ok(!/iguais=stable\(clean\(atual\)\)/.test(sync), 'e não volta à dupla serialização');
}

console.log('Abertura leve: ' + n + ' verificações OK.');
