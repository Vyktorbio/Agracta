/* A VERSÃO NOVA REAPROVEITA O QUE NÃO MUDOU, E SÓ O QUE NÃO MUDOU.
 *
 * Cada publicação baixava os ~290 arquivos do app de novo, mesmo com 10
 * mudados. Em sinal fraco a internet do aparelho ficava ocupada por mais de um
 * minuto e tudo parecia lento (26/12/2026). Agora o sw.js copia do cache da
 * versão anterior o arquivo cujo conteúdo bate com a lista CONFERENCIA.
 *
 * Regras:
 *  1. conteúdo igual ao da lista: copia, não baixa;
 *  2. conteúdo diferente, ausente ou redirecionado: baixa (cache:'reload');
 *  3. sem cache anterior, sem crypto ou com erro: baixa tudo, como antes;
 *  4. a lista do repositório nunca contradiz o arquivo do repositório.
 *
 * Se a regra 4 falhar: python3 tools/versao_app.py --conferencia
 *
 * Rodar: node tests/test_sw_reaproveita.js
 */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), crypto = require('node:crypto');
const src = fs.readFileSync('sw.js', 'utf8');
const digital = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);

function montar(velho, opcoes) {
  opcoes = opcoes || {};
  const ouvintes = {}, baixados = [], caixas = new Map([['agracta-pyodide-v1', new Map()]]);
  if (velho) caixas.set('agracta-app-v1', new Map(Object.entries(velho)));
  const abrir = nome => { if (!caixas.has(nome)) caixas.set(nome, new Map()); const m = caixas.get(nome);
    return Promise.resolve({ match: k => Promise.resolve(m.get(String(k.url || k))), put: (k, v) => { m.set(String(k.url || k), v); return Promise.resolve(); },
      addAll: ps => { ps.forEach(p => { baixados.push(p); m.set(p.rel, resp((opcoes.rede || REDE)[p.rel] || '')); }); return Promise.resolve(); } }); };
  const ctx = { URL, Promise, console, setTimeout, clearTimeout, Uint8Array, Array,
    caches: { open: abrir, keys: () => opcoes.erro ? Promise.reject(new Error('x')) : Promise.resolve([...caixas.keys()]), match: () => Promise.resolve(undefined) },
    Request: function (url, o) { this.rel = url; this.url = new URL(url, 'https://agracta.test/').href; Object.assign(this, o); },
    self: { addEventListener: (k, f) => { ouvintes[k] = f; }, skipWaiting: () => Promise.resolve(), registration: { scope: 'https://agracta.test/', active: {} },
      crypto: opcoes.semCrypto ? undefined : crypto.webcrypto } };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  ctx.ASSETS = ['./a.js?v=1', './b.js?v=2', './c.css', './d.js', './index.html'];
  ctx.CONFERENCIA = { './a.js?v=1': digital('AAA'), './b.js?v=2': digital('B novo'), './c.css': digital('CCC'), './d.js': digital('DDD') };
  return { ctx, baixados, caixas, async instalar() { let p; ouvintes.install({ waitUntil: x => { p = x; } }); await p; return baixados.map(b => b.rel).sort(); } };
}
const REDE = { './a.js?v=1': 'AAA', './b.js?v=2': 'B novo', './c.css': 'CCC', './d.js': 'DDD', './index.html': 'PAGINA' };
const resp = (t, o) => Object.assign(new Response(t), {}) && new Proxy(new Response(t), { get(a, k) { if (o && k in o) return o[k]; const v = a[k]; return typeof v === 'function' ? v.bind(a) : v; } });

(async () => {
  const velho = () => ({ './a.js?v=1': resp('AAA'), './b.js?v=2': resp('B velho'), './c.css': resp('CCC', { redirected: true }), './index.html': resp('PAGINA') });
  let t = montar(velho()), b = await t.instalar();
  assert.deepEqual(b, ['./b.js?v=2', './c.css', './d.js', './index.html'], 'só o arquivo idêntico deixa de ser baixado');
  assert.equal(await t.caixas.get(t.ctx.CACHE).get('./a.js?v=1').text(), 'AAA', 'o reaproveitado entra inteiro no cache novo');
  assert.ok(t.baixados.every(p => p.cache === 'reload' && p.redirect === 'error'), 'o que baixa vem sempre da rede, sem redirecionar');
  assert.equal(await t.caixas.get('agracta-app-v1').get('./b.js?v=2').text(), 'B velho', 'o cache da versão em uso não é tocado');

  for (const [nome, m] of [['primeira instalação', montar(null)], ['navegador sem crypto', montar(velho(), { semCrypto: true })], ['erro ao ler os caches', montar(velho(), { erro: true })]])
    assert.equal((await m.instalar()).length, 5, nome + ': baixa tudo');

  /* publicação pela metade: o servidor ainda entrega o arquivo da versão anterior */
  await assert.rejects(montar(velho(), { rede: Object.assign({}, REDE, { './b.js?v=2': 'B velho' }) }).instalar(), /outra versão/, 'arquivo de outra versão: a instalação falha e a versão ativa segue');

  /* 4. a lista do repositório */
  const lista = JSON.parse(src.match(/^var CONFERENCIA = (\{.*\});$/m)[1]);
  const errados = Object.keys(lista).filter(u => { const f = u.replace(/[?#].*$/, ''); return fs.existsSync(f) && digital(fs.readFileSync(f)) !== lista[u]; });
  assert.deepEqual(errados, [], 'arquivo mudou e a lista do sw.js não. Rode: python3 tools/versao_app.py --conferencia');
  assert.ok(Object.keys(lista).length > 250, 'a lista está preenchida');
  assert.ok(+src.match(/PRAZO_REDE_MS = (\d+)/)[1] <= 1500, 'sinal fraco: a cópia guardada abre em até 1,5 s');
  console.log('Atualização: só baixa o que mudou; a lista confere com os arquivos (' + Object.keys(lista).length + ').');
})().catch(e => { console.error(e); process.exitCode = 1; });
