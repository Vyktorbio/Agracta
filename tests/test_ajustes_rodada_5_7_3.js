/* Os cinco ajustes de gravidade baixa que sobraram da rodada completa da 5.7.0
 * (20/12/2026), trancados aqui:
 *   A1  "Nova versão pronta" para quem já está na versão nova.
 *   A2/A20 o aviso de atualização cobria o Fechar dos painéis, e a falha de
 *       uma verificação de fundo virava aviso ao abrir.
 *   A4  aparelho novo marcava "alteração pendente" sem ninguém editar.
 *   A15/A35 a mesma parcela com nomes diferentes (T1a na grade, T1R1 na
 *       trilha, B1 no dossiê).
 *   A18 tabela hora a hora do clima no fuso do aparelho.
 *   A37 pouco contraste em "Quem pode o quê".
 *
 * Rodar: node tests/test_ajustes_rodada_5_7_3.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }
function fatia(fonte, ini, fim) {
  const i = fonte.indexOf(ini), j = fonte.indexOf(fim, i + ini.length);
  assert.ok(i >= 0 && j > i, 'não achei o trecho ' + ini);
  return fonte.slice(i, j);
}

/* ---- A18: hora do Open-Meteo lida no fuso do local, não do aparelho ---- */
{
  const fonte = fs.readFileSync('clima-pagina.js', 'utf8');
  const codigo = fatia(fonte, 'function instanteLocal(', 'w.agClimaInstanteLocal');
  const c = { Date, isFinite };
  vm.createContext(c); vm.runInContext(codigo, c);
  const j = { utc_offset_seconds: -10800 };
  ok(c.instanteLocal('2026-12-20T06:00', j) === Date.UTC(2026, 11, 20, 9, 0),
    '06:00 em São Paulo é 09:00 UTC, em qualquer fuso de aparelho');
  ok(c.instanteLocal('2026-12-20T23:00', j) === Date.UTC(2026, 11, 21, 2, 0), 'virada do dia certa');
  ok(c.instanteLocal('2026-12-20T06:00', {}) === Date.parse('2026-12-20T06:00'), 'sem deslocamento na resposta: como antes');
  ok(/var ts=instanteLocal\(x,j\)/.test(fonte) && /instanteLocal\(t\[i\],j\)/.test(fonte),
    'a tabela hora a hora e o molhamento usam o instante do local');
}

/* ---- A4: padrão de aparelho novo não vira pendência ---- */
{
  const fonte = fs.readFileSync('modulos/locais-quadras.js', 'utf8');
  const codigo = fatia(fonte, 'function _localAutoSemUso(', '/* Em que lugar o app abre.');
  function rodar(locais, qlocal) {
    const guardado = {}, chamadas = [];
    const c = {
      LOCAIS: locais, QLOCAL: qlocal, QNOME: {}, LOCAIS_TS: {}, HOME_LOCAL: 'home',
      QGEO: { Q1: {}, Q2: {} }, localAtivo: null, LOCAIS_KEY: 'L', QLOCAL_KEY: 'QL',
      ESTACAO_ZOOM: 15, Object, JSON,
      localStorage: { setItem(k, v) { guardado[k] = v; }, getItem() { return null; } },
      loadLocais() { return null; }, loadQLocal() { return null; }, loadQNome() { return null; },
      _homeCentro() { return [0, 0]; }, _resolveLocalAtivo(x) { return x; },
      saveQLocal() { chamadas.push('saveQLocal'); }
    };
    vm.createContext(c); vm.runInContext(codigo, c); c.ensureLocais();
    return { guardado, chamadas, qlocal: c.QLOCAL };
  }
  const novo = rodar({}, {});
  ok(novo.qlocal.Q1 === 'home' && novo.qlocal.Q2 === 'home', 'aparelho novo: quadras de fábrica no local automático');
  ok(novo.chamadas.length === 0, 'aparelho novo: nada vai para a nuvem nem marca pendência');
  ok(JSON.parse(novo.guardado.QL).Q1 === 'home', 'o vínculo fica gravado no aparelho');
  const real = rodar({ fazenda: { nome: 'Fazenda' } }, {});
  ok(real.chamadas.indexOf('saveQLocal') >= 0, 'ligar a um lugar de verdade continua subindo');
}

/* ---- A15/A35: o nome da parcela é o da grade ---- */
{
  const fonte = fs.readFileSync('modulos/delineamento.js', 'utf8');
  const codigo = fatia(fonte, 'function _parcelaRotulos(', '/* `st` (opcional)');
  const c = { Object, _avRowsForStudy() { return [{ key: 'T1R1', label: 'T1a' }, { key: 'T2R1', label: 'T2a' }]; } };
  vm.createContext(c); vm.runInContext(codigo, c);
  ok(c._parcelaRotulo({}, 'T1R1') === 'T1a', 'T1R1 aparece como T1a, como na grade');
  ok(c._parcelaRotulo({}, 'X9') === 'X9', 'chave desconhecida aparece como está');
  const trilha = fs.readFileSync('modulos/trilha-avaliacao.js', 'utf8');
  ok(/esc\(_nomeP\(m\.parcela\)\)/.test(trilha), 'a trilha mostra o nome da grade, não a chave');
  const bpl = fs.readFileSync('modulos/registro-bpl.js', 'utf8');
  ok(/_rotC\[m\.parcela\]\|\|m\.parcela/.test(bpl), 'o pedido de motivo da correção usa o nome da grade');
  const dossie = fs.readFileSync('estudo-pagina.js', 'utf8');
  ok(!/e\('B'\+n\)/.test(dossie) && /w\._repLetter\(n\)/.test(dossie), 'o dossiê chama o bloco pela letra, como o croqui');
}

/* ---- A37: "Quem pode o quê" legível nos dois temas: fundo e texto vêm juntos do tema ---- */
{
  const fonte = fs.readFileSync('papeis-app.js', 'utf8');
  const bloco = fatia(fonte, 'function pintarPolitica(', 'function _salvarPolitica(');
  ok(/background:var\(--surface\)/.test(bloco), 'o fundo do quadro é o do tema');
  ok(!/color:#/.test(bloco), 'e nenhum texto dele tem cor fixa, que sumiria em um dos temas');
}

/* ---- A1/A2/A20: aviso de atualização ---- */
function carregarAviso(opcoes) {
  const fonte = fs.readFileSync('pwa-update.js', 'utf8');
  const mensagens = [], ouvintes = {}, swOuvintes = {}, timers = [];
  function el() {
    return {
      style: {}, children: [], attrs: {}, parentNode: null, textContent: '',
      get firstChild() { return this.children[0] || null; },
      setAttribute(k, v) { this.attrs[k] = v; },
      appendChild(x) { x.parentNode = this; this.children.push(x); return x; },
      removeChild(x) { this.children.splice(this.children.indexOf(x), 1); x.parentNode = null; },
      addEventListener(t, f) { this['on' + t] = f; }
    };
  }
  const body = el();
  const espera = {
    state: 'installed',
    postMessage(msg, portas) {
      mensagens.push(msg.type);
      if (msg.type === 'AGR_VERSAO' && opcoes.versaoWorker) portas[0]._responder({ cache: opcoes.versaoWorker });
    },
    addEventListener() {}
  };
  const reg = { waiting: espera, addEventListener() {}, update() { return Promise.resolve(); } };
  const c = {
    window: null, document: { body, createElement: el },
    navigator: {
      onLine: true,
      serviceWorker: {
        controller: {},
        register() { return Promise.resolve(reg); },
        addEventListener(t, f) { swOuvintes[t] = f; }
      }
    },
    MessageChannel: function () {
      const p1 = {}, p2 = { _responder(d) { Promise.resolve().then(() => p1.onmessage && p1.onmessage({ data: d })); } };
      this.port1 = p1; this.port2 = p2;
    },
    setTimeout(f) { timers.push(f); return timers.length; }, clearTimeout() {},
    console: { warn() {} }, String, Promise
  };
  c.window = { addEventListener(t, f) { ouvintes[t] = f; }, AgractaRuntime: { version: '573', displayVersion: '5.7.3' }, location: { reload() {} } };
  c.window.console = c.console;
  vm.createContext(c);
  vm.runInContext(fonte.replace(/^\(function\(w,d,n\)\{/, '(function(w,d,n){').replace(/\}\)\(window,document,navigator\);\s*$/, '})(window,document,navigator);'), c);
  return { c, body, mensagens, ouvintes, timers, swOuvintes };
}
async function esperar() { for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r)); }

(async function () {
  /* worker em espera é a mesma versão desta página: assume em silêncio */
  {
    const a = carregarAviso({ versaoWorker: 'agracta-app-v573' });
    a.ouvintes.load(); await esperar();
    ok(a.mensagens.indexOf('AGR_VERSAO') >= 0, 'a página pergunta a versão do worker em espera');
    ok(a.mensagens.indexOf('AGR_ACTIVATE_UPDATE') >= 0, 'mesma versão: o worker assume sem pedir nada');
    ok(!a.body.children.length, 'mesma versão: nenhum aviso de "nova versão"');
  }
  /* worker em espera é de outra versão: avisa, abaixo dos painéis */
  {
    const a = carregarAviso({ versaoWorker: 'agracta-app-v574' });
    a.ouvintes.load(); await esperar();
    const aviso = a.body.children[0];
    ok(aviso && /Nova versão pronta/.test(aviso.children[0].textContent), 'versão nova de verdade: avisa');
    ok(aviso && aviso.style.zIndex === '998', 'aviso que aparece sozinho fica abaixo dos painéis (que começam em 999)');
    ok(a.mensagens.indexOf('AGR_ACTIVATE_UPDATE') < 0, 'versão nova não assume sem a pessoa tocar');
  }
  /* worker que não responde (sw.js antigo): aviso de sempre */
  {
    const a = carregarAviso({});
    a.ouvintes.load(); await esperar();
    a.timers.forEach(f => f()); await esperar();
    ok(a.body.children[0] && /Nova versão pronta/.test(a.body.children[0].children[0].textContent), 'worker sem resposta: avisa como antes');
  }
  /* pedido pela pessoa (Procurar atualização): por cima de tudo */
  {
    const a = carregarAviso({ versaoWorker: 'agracta-app-v574' });
    a.ouvintes.load(); await esperar();
    a.c.window.agractaSolicitarAtualizacao(); await esperar();
    const aviso = a.body.children[0];
    ok(aviso && aviso.style.zIndex === '2147483647', 'o que a pessoa pediu fica por cima, porque ela está olhando para ele');
  }
  /* falha de fundo não vira aviso; a pedida, sim */
  {
    const fonte = fs.readFileSync('pwa-update.js', 'utf8');
    ok(/function failed\(pedido\)\{\s*\n\s*if\(!pedido\)\{[^\n]*return; \}/.test(fonte), 'falha da verificação de fundo fica fora da tela');
    ok(/catch\(function\(\)\{if\(n\.onLine\)failed\(true\);\}\)/.test(fonte), 'falha da verificação pedida continua avisando');
    const sw = fs.readFileSync('sw.js', 'utf8');
    ok(/AGR_VERSAO[\s\S]{0,120}ports\[0\]\.postMessage\(\{cache: CACHE\}\)/.test(sw), 'o worker responde a própria versão');
  }
  console.log('Ajustes da rodada 5.7.3: ' + n + ' verificações ok.');
})().catch(e => { console.error(e); process.exit(1); });
