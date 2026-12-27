/* IDs VINDOS DA NUVEM DENTRO DE onclick="f('...')" (revisão de acesso, 19/12/2026).
 *
 * Qualquer membro grava o estudo na nuvem, e os ids (inspeção da GQ, achado,
 * aplicação, avaliação, quadra, estudo) iam crus para dentro de uma string JS
 * num atributo HTML. esc() não protege ali: o navegador desfaz &#39; antes de
 * rodar o JS. Um id com aspa virava código no aparelho de quem abrisse a ficha.
 *
 * Aqui: o HTML montado de verdade pelas telas, com ids maliciosos, é lido como
 * o navegador leria (entidades desfeitas) e o onclick roda contra funções de
 * mentira. Nada pode executar fora da chamada, e a chamada recebe o id igual.
 * Rodar: node tests/test_ids_onclick.js */
'use strict';
const assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ok    ' + m); };

const MAUS = [
  "x');alert(1);('",
  'x");alert(2);("',
  "x&#39;);alert(3);(&#39;",
  'x\\\');alert(4);//',
  'x"onmouseover="alert(5)',
  'x</button><img src=x onerror=alert(6)>',
  "linha\nquebrada\u2028fim"
];

function desfazEntidades(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|quot|amp|lt|gt|apos);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'" }[e.toLowerCase()];
  });
}
/* Os onclick/onchange do HTML, do jeito que o navegador os entrega ao JS. */
function manipuladores(html) {
  const out = [], r = /\son(?:click|change|input)="([^"]*)"/g; let m;
  while ((m = r.exec(html))) out.push(desfazEntidades(m[1]));
  return out;
}
/* Roda cada manipulador com as funções do app trocadas por gravadores. */
function rodar(handlers, nomes) {
  const chamadas = [], alertas = [];
  const ctx = { alert: (x) => alertas.push(x), event: { preventDefault() {}, stopPropagation() {} }, this: { value: '' } };
  nomes.forEach((nm) => { ctx[nm] = function () { chamadas.push({ f: nm, args: Array.prototype.slice.call(arguments) }); }; });
  vm.createContext(ctx);
  handlers.forEach((h) => { try { vm.runInContext('(function(){' + h + '}).call({value:""})', ctx); } catch (e) { alertas.push('erro: ' + e.message); } });
  return { chamadas, alertas };
}

/* ---- 1. os dois escapadores ---- */
const util = { window: {}, console }; util.window = util; vm.createContext(util);
vm.runInContext(fs.readFileSync('modulos/agracta-util.js', 'utf8'), util);
const aval = fs.readFileSync('modulos/avaliacao.js', 'utf8');
const iEsc = aval.indexOf('function _avCroquiEscJs(');
vm.runInContext(aval.slice(iEsc, aval.indexOf('\n', iEsc)), util);
for (const fn of ['_jsArg', '_avCroquiEscJs']) {
  MAUS.forEach((id, k) => {
    const html = '<button onclick="f(\'' + util[fn](id) + '\',\'' + util[fn]('s' + k) + '\')">';
    const r = rodar(manipuladores(html), ['f']);
    ok(!r.alertas.length && r.chamadas.length === 1 && r.chamadas[0].args[0] === id && r.chamadas[0].args[1] === 's' + k,
      fn + ': id malicioso ' + (k + 1) + ' chega igual e não executa nada');
  });
}
ok(util._jsArg('Q1~ab12|fin|2026-12-19T10:00:00.000Z') === 'Q1~ab12|fin|2026-12-19T10:00:00.000Z', 'id comum não muda');

/* ---- 2. a seção da GQ montada de verdade ---- */
const esc = util.esc;
const g = {
  console, Date, Math, JSON, Object, Array, String, Number, RegExp,
  esc, _jsArg: util._jsArg, _nP: (k, a, b) => k === 1 ? a : b, _identidadeBPL: (nome, por) => ({ nome: nome || por }),
  _agFormatDateTime: (x) => String(x), todayISO: () => '2026-12-19', isoToBR: (i) => i,
  _seloAssinatura: () => ''
};
g.window = g; vm.createContext(g);
for (const f of ['vendor/eventos-core.js', 'vendor/assinatura-core.js', 'vendor/gq-core.js', 'modulos/garantia-qualidade.js'])
  vm.runInContext(fs.readFileSync(f, 'utf8'), g);
MAUS.forEach((id, k) => {
  const study = { id: 'S' + k, gq: { inspecoes: [{ id, tipo: 'estudo', fase: 'aplicacao', _ts: 1,
    realizada: { data: '2026-12-01', registradaPor: 'gq@x' },
    achados: [{ id: id + 'A', n: 1, gravidade: 'menor', descricao: 'd' }] }] } };
  const html = g.gqSecaoHtml(id + 'Q', 'S' + k, study);
  const r = rodar(manipuladores(html), ['gqPlanejar', 'gqDeclaracao', 'gqRealizar', 'gqAchado', 'gqCancelar', 'gqResponder', 'gqEncerrar']);
  const real = r.chamadas.find((c) => c.f === 'gqRealizar'), resp = r.chamadas.find((c) => c.f === 'gqResponder');
  ok(!r.alertas.length && real && real.args[0] === id + 'Q' && real.args[2] === id && resp && resp.args[3] === id + 'A',
    'GQ: id malicioso ' + (k + 1) + ' (quadra, inspeção, achado) chega igual e não executa nada');
});

/* ---- 3. nenhuma das telas da revisão monta onclick com id cru ---- */
const CRU = /\\''\+(?!_jsArg\(|_avCroquiEscJs\()[A-Za-z_$][\w$.]*\+'\\'/;
for (const f of ['modulos/garantia-qualidade.js', 'modulos/ficha-estudo.js', 'modulos/registro-bpl.js', 'modulos/laboratorio.js', 'modulos/login-acesso.js']) {
  const linhas = fs.readFileSync(f, 'utf8').split('\n').filter((l) => CRU.test(l));
  ok(!linhas.length, f + ': nenhum id cru dentro de string JS de atributo' + (linhas.length ? ' — ' + linhas[0].trim().slice(0, 120) : ''));
}
ok(!/\\''\+esc\(/.test(fs.readFileSync('modulos/laboratorio.js', 'utf8')), 'laboratorio.js: esc() não é usado como escape de string JS');

/* E em nenhum outro arquivo do app: esc() ou id cru dentro das aspas de um onclick
   (levantamento de 26/12/2026). O que a tela faz está em test_nomes_com_aspas.js. */
const FORA = /\\''\+(?:esc\((?!_avCroquiEscJs)|(?:[\w$]+\.)*(?:id|qid|sid)\+'\\')|\('"\+(?:[\w$]+\.)*(?:id|qid|sid)\+"'/;
const todos = fs.readdirSync('.').filter((f) => /\.js$/.test(f)).concat(fs.readdirSync('modulos').filter((f) => /\.js$/.test(f)).map((f) => 'modulos/' + f));
const fora = [];
for (const f of todos) fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
  /* planoSet recebe o nome fixo do campo, não código vindo dos dados */
  if (FORA.test(l) && !/planoSet\(/.test(l)) fora.push(f + ':' + (i + 1));
});
ok(todos.length > 60 && !fora.length, 'nenhum arquivo do app monta onclick com id cru ou esc()' + (fora.length ? ': ' + fora.join(', ') : ''));

console.log('ids em onclick: ' + n + ' verificações OK.');
