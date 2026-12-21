/* Agracta — o código do app, carregado no servidor MCP só para LER.
 *
 * O servidor não reescreve as contas do app. Ele carrega os mesmos arquivos que
 * o index.html carrega (núcleos de vendor/, modulos/, app.js e firebase-sync.js)
 * numa caixa isolada (vm), com um navegador de mentira, como os testes fazem.
 * Assim a média por tratamento, a testemunha usada, o % de controle (Abbott,
 * Henderson & Tilton, ganho sobre a testemunha) e a remontagem do estudo a partir
 * dos documentos do banco (buildState) saem exatamente do código da tela.
 *
 * Nada aqui grava: o armazenamento local é um objeto em memória, o fetch da caixa
 * não sai para a rede e o Firebase do app nunca é iniciado.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');

/* Bibliotecas de tela e de rede que o servidor não usa e que só atrapalham
   numa caixa sem navegador. O resto do index.html entra, na mesma ordem. */
const FORA = [
  /^vendor\/leaflet/i, /^vendor\/Leaflet/, /^vendor\/firebase-/, /^vendor\/three/, /^vendor\/xlsx/,
  /^vendor\/jszip/, /^vendor\/jsqr/, /^vendor\/qrcode/, /^vendor\/mp4-muxer/, /^vendor\/pdf-figura/,
  /^vendor\/fotos-/, /^p2p-sync\.js$/, /^pwa-update\.js$/, /^iphone\.js$/, /^uma-aba\.js$/,
  /^runtime-status\.js$/, /^fotos-/, /^galeria-/, /^satelites\.js$/, /^agroapi\.js$/, /^clima-pagina\.js$/,
  /^mapa-/, /^croqui-/, /^campo-3d/, /^etiquetas-qr\.js$/, /^folhas-campo\.js$/, /^ui-campo\.js$/
];

function scriptsDoIndex() {
  const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  const out = [], r = /<script[^>]+src="([^"?#]+\.js)[^"]*"/g;
  let m;
  while ((m = r.exec(html))) {
    const f = m[1];
    if (/^https?:/.test(f) || out.indexOf(f) >= 0) continue;
    if (FORA.some((re) => re.test(f))) continue;
    out.push(f);
  }
  return out;
}

function elStub() {
  return new Proxy(function () {}, {
    get(t, k) {
      if (k === 'style' || k === 'dataset') return {};
      if (k === 'classList') return { add() {}, remove() {}, toggle() {}, contains() { return false; } };
      if (k === 'value' || k === 'textContent' || k === 'innerHTML') return '';
      if (k === 'children' || k === 'childNodes') return [];
      if (k === Symbol.toPrimitive) return () => '';
      return elStub();
    },
    set() { return true; },
    apply() { return elStub(); }
  });
}

function criarCaixa() {
  const store = {};
  const ctx = {
    console: { log() {}, info() {}, warn() {}, error() {}, debug() {} },
    Promise, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    queueMicrotask, Date, JSON, Object, Array, String, Number, Boolean, Math, RegExp, Error, TypeError,
    Map, Set, WeakMap, WeakSet, Symbol, Proxy, Reflect, Intl, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder,
    isNaN, parseInt, parseFloat, isFinite, encodeURIComponent, decodeURIComponent, encodeURI, decodeURI,
    escape, unescape, Buffer,
    alert() {}, confirm() { return false; }, prompt() { return ''; }
  };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  ctx.btoa = (s) => Buffer.from(String(s), 'binary').toString('base64');
  ctx.atob = (s) => Buffer.from(String(s), 'base64').toString('binary');
  ctx.localStorage = {
    getItem: (k) => (store[k] == null ? null : store[k]),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    key: () => null, length: 0, clear() {}
  };
  ctx.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  ctx.location = { reload() {}, href: 'https://www.agracta.com.br/', origin: 'https://www.agracta.com.br', search: '', hash: '', pathname: '/', hostname: 'www.agracta.com.br' };
  ctx.navigator = { onLine: false, userAgent: 'agracta-mcp', language: 'pt-BR', serviceWorker: { register: () => Promise.resolve(), addEventListener() {} } };
  ctx.document = new Proxy({}, {
    get(t, k) {
      if (k === 'createElement' || k === 'getElementById' || k === 'querySelector' || k === 'createElementNS' || k === 'createTextNode') return () => elStub();
      if (k === 'querySelectorAll' || k === 'getElementsByClassName' || k === 'getElementsByTagName') return () => [];
      if (k === 'addEventListener' || k === 'removeEventListener') return () => {};
      if (k === 'body' || k === 'documentElement' || k === 'head') return elStub();
      if (k === 'visibilityState') return 'hidden';
      if (k === 'readyState') return 'complete';
      if (k === 'cookie') return '';
      return elStub();
    }
  });
  ctx.addEventListener = () => {}; ctx.removeEventListener = () => {}; ctx.dispatchEvent = () => true;
  ctx.requestAnimationFrame = () => 0; ctx.cancelAnimationFrame = () => {};
  ctx.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  /* A caixa nunca vai à rede: o servidor lê o banco por fora, com a credencial
     de quem perguntou. */
  ctx.fetch = () => Promise.reject(new Error('sem rede dentro da caixa'));
  ctx.MutationObserver = function () { return { observe() {}, disconnect() {}, takeRecords() { return []; } }; };
  ctx.ResizeObserver = ctx.MutationObserver; ctx.IntersectionObserver = ctx.MutationObserver;
  ctx.indexedDB = undefined;
  ctx.firebase = undefined;
  return ctx;
}

let caixa = null;
const falhasCarga = [];

function carregar() {
  if (caixa) return caixa;
  const ctx = criarCaixa();
  vm.createContext(ctx);
  for (const f of scriptsDoIndex()) {
    try {
      vm.runInContext(fs.readFileSync(path.join(RAIZ, f), 'utf8'), ctx, { filename: f });
    } catch (e) {
      falhasCarga.push(f + ': ' + (e && e.message));
    }
  }
  const precisa = ['normalizeStudy', '_avMeans', '_avRowsForStudy', 'studyTestemunha', '_avMetodoEficacia',
    '_avEficacia', '_parcelaRotulos', 'studyEventsV2', 'itemLoteSaldo', 'AgractaFirebase'];
  const faltam = precisa.filter((n) => typeof ctx[n] === 'undefined');
  if (faltam.length) {
    throw new Error('O código do app não carregou no servidor: falta ' + faltam.join(', ') +
      (falhasCarga.length ? ' (falhas: ' + falhasCarga.join(' | ') + ')' : ''));
  }
  caixa = ctx;
  return ctx;
}

module.exports = { carregar, scriptsDoIndex, falhasCarga };
