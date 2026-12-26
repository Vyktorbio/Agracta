/* Fotos no Google Drive (473): envio opcional, desligado por padrão, cópia
   no Drive da própria pessoa. O Google é simulado; nada sai do teste. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const { JSDOM } = require('jsdom');
const D = require('../vendor/fotos-drive-core.js');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

function driveFalso(opcoes) {
  opcoes = opcoes || {};
  const g = { arquivos: {}, pastas: {}, pedidos: [], seq: 0, recusar: opcoes.recusar || null, expirar: opcoes.expirar || 0 };
  const resp = (status, corpo, headers) => ({ ok: status >= 200 && status < 300, status,
    json: async () => corpo, headers: { get: k => (headers || {})[k] || null } });
  g.fetch = async (url, o) => {
    g.pedidos.push({ url, metodo: o.method, auth: (o.headers || {}).Authorization });
    if (url.startsWith('https://upload.sessao/')) {
      const id = 'f' + (++g.seq); g.arquivos[id] = { meta: g.sessoes[url], tamanho: o.body.size }; return resp(200, { id });
    }
    if (g.expirar && (o.headers || {}).Authorization === 'Bearer velho') { g.expirar--; return resp(401, { error: { message: 'expirado' } }); }
    if (g.recusar) return resp(403, { error: { message: g.recusar, errors: [{ reason: g.recusar }] } });
    if (url.startsWith('https://www.googleapis.com/drive/v3/files?q=')) {
      const q = decodeURIComponent(url.split('q=')[1].split('&')[0]);
      const nome = q.match(/name = '((?:[^'\\]|\\.)*)'/)[1].replace(/\\'/g, "'");
      const pai = (q.match(/and '([^']*)' in parents/) || [])[1] || 'raiz';
      const id = g.pastas[pai + '/' + nome];
      return resp(200, { files: id ? [{ id }] : [] });
    }
    if (url.startsWith('https://www.googleapis.com/drive/v3/files?fields=id')) {
      const meta = JSON.parse(o.body), id = 'p' + (++g.seq);
      g.pastas[((meta.parents || [])[0] || 'raiz') + '/' + meta.name] = id; return resp(200, { id });
    }
    if (url.includes('uploadType=multipart')) {
      const txt = await o.body.text();
      const meta = JSON.parse(txt.split('\r\n\r\n')[1].split('\r\n')[0]);
      const id = 'f' + (++g.seq); g.arquivos[id] = { meta, tamanho: o.body.size }; return resp(200, { id });
    }
    if (url.includes('uploadType=resumable')) {
      g.sessoes = g.sessoes || {};
      const s = 'https://upload.sessao/' + (++g.seq); g.sessoes[s] = JSON.parse(o.body);
      return resp(200, {}, opcoes.semLocation ? {} : { Location: s });
    }
    return resp(404, {});
  };
  return g;
}
const foto = (id, extra) => Object.assign({ id, treatment: '1', rep: 2, date: '2026-12-14', plot: '103',
  createdAt: '2026-12-14T10:00:00Z', type: 'image/jpeg', blob: new Blob([new Uint8Array(1000)], { type: 'image/jpeg' }) }, extra || {});
const pend = (fotos, codigo) => fotos.map(f => ({ chave: 'S|' + f.id, codigo: codigo || 'EST-01', ler: async () => f }));

(async () => {
  // nomes que dá para achar sem o app
  assert.equal(D.nomeArquivo(foto('abcdef123456'), 'EST/01'), 'EST-01_T1_R2_2026-12-14_abcdef12.jpg'); n++;
  assert.equal(D.nomeArquivo(foto('x', { treatment: 'Testemunha', type: 'image/png' }), "O'Neil"), "O'Neil_Testemunha_R2_2026-12-14_x.png"); n++;

  // 1. envio: cria "Agracta - fotos" e a pasta do estudo uma vez, sobe as fotos, anota
  let g = driveFalso(), anot = {}, salvos = 0;
  let m = D.criar({ fetch: g.fetch, token: async () => 'tok', anotacoes: anot, salvar: () => salvos++ });
  let r = await m.enviarPendentes(pend([foto('a1'), foto('a2')]));
  assert.deepEqual([r.enviadas, r.falhas.length, r.parou], [2, 0, null]); n++;
  ok(g.pastas['raiz/Agracta - fotos'] && g.pastas[g.pastas['raiz/Agracta - fotos'] + '/EST-01'], 'pastas criadas: raiz e estudo');
  ok(Object.values(g.arquivos).every(a => a.meta.parents[0] === g.pastas[g.pastas['raiz/Agracta - fotos'] + '/EST-01']), 'fotos dentro da pasta do estudo');
  ok(anot.enviadas['S|a1'] && anot.enviadas['S|a2'] && salvos === 2, 'cada foto enviada fica anotada na hora');
  ok(g.pedidos.every(p => p.auth === 'Bearer tok' && /^https:\/\/www\.googleapis\.com\//.test(p.url)), 'só fala com o Google, com o token da pessoa');
  const criacoesPasta = g.pedidos.filter(p => p.url.includes('files?fields=id')).length;

  // 2. de novo: nada repetido; pasta reaproveitada
  r = await m.enviarPendentes(pend([foto('a1'), foto('a2'), foto('a3')]));
  assert.equal(r.enviadas, 1); n++;
  assert.equal(g.pedidos.filter(p => p.url.includes('files?fields=id')).length, criacoesPasta, 'não cria pasta de novo'); n++;
  // outro aparelho / anotação perdida: acha a pasta pelo nome em vez de duplicar
  const g2pastas = Object.assign({}, g.pastas);
  m = D.criar({ fetch: g.fetch, token: async () => 'tok', anotacoes: {} });
  await m.enviarPendentes(pend([foto('b1')]));
  assert.deepEqual(g.pastas, g2pastas, 'pasta existente é achada, não duplicada'); n++;

  // 3. foto grande vai em duas etapas; sem Location, vai inteira
  g = driveFalso();
  const grande = foto('g1', { blob: new Blob([new Uint8Array(D.MULTIPART_MAX + 10)], { type: 'image/jpeg' }) });
  r = await D.criar({ fetch: g.fetch, token: async () => 'tok', anotacoes: {} }).enviarPendentes(pend([grande]));
  ok(r.enviadas === 1 && g.pedidos.some(p => p.url.includes('uploadType=resumable')) && g.pedidos.some(p => p.metodo === 'PUT'), 'acima de 5 MB: envio retomável');
  g = driveFalso({ semLocation: true });
  r = await D.criar({ fetch: g.fetch, token: async () => 'tok', anotacoes: {} }).enviarPendentes(pend([grande]));
  ok(r.enviadas === 1 && g.pedidos.some(p => p.url.includes('uploadType=multipart')), 'sem Location: cai para o envio inteiro');

  // 4. token vencido: renova uma vez e segue
  g = driveFalso({ expirar: 1 });
  let pedidosToken = [];
  r = await D.criar({ fetch: g.fetch, token: async ren => { pedidosToken.push(ren); return ren ? 'novo' : 'velho'; }, anotacoes: {} })
    .enviarPendentes(pend([foto('c1')]));
  ok(r.enviadas === 1 && pedidosToken.join() === 'false,true', 'renova a autorização uma vez');

  // 5. sem autorização: para tudo na primeira, sem pedir de novo a cada foto
  g = driveFalso(); pedidosToken = [];
  r = await D.criar({ fetch: g.fetch, token: async () => { pedidosToken.push(1); throw new Error('a janela do Google foi fechada'); }, anotacoes: {} })
    .enviarPendentes(pend([foto('d1'), foto('d2'), foto('d3')]));
  ok(r.enviadas === 0 && /janela do Google foi fechada/.test(r.parou) && pedidosToken.length === 1, 'janela fechada para o envio');

  // 6. Drive cheio: para e explica; nada anotado
  g = driveFalso({ recusar: 'storageQuotaExceeded' }); anot = {};
  r = await D.criar({ fetch: g.fetch, token: async () => 'tok', anotacoes: anot }).enviarPendentes(pend([foto('e1'), foto('e2')]));
  ok(/Drive desta conta está cheio/.test(r.parou) && !Object.keys(anot.enviadas).length, 'Drive cheio para e não marca como enviada');
  g = driveFalso({ recusar: 'accessNotConfigured' });
  r = await D.criar({ fetch: g.fetch, token: async () => 'tok', anotacoes: {} }).enviarPendentes(pend([foto('e3')]));
  ok(/API do Google Drive não está ligada/.test(r.parou), 'API desligada no projeto: explica que é do administrador');

  // 7. foto que sumiu do aparelho: erro só dela
  g = driveFalso();
  r = await D.criar({ fetch: g.fetch, token: async () => 'tok', anotacoes: {} })
    .enviarPendentes([{ chave: 'S|z', codigo: 'E', ler: async () => null }].concat(pend([foto('f1')])));
  ok(r.enviadas === 1 && r.falhas.length === 1 && !r.parou, 'uma foto ausente não para as outras');

  // 8. a tela: desligado por padrão, sem cliente não oferece envio, menu tem a porta
  const fonte = fs.readFileSync('fotos-drive.js', 'utf8'), app = require('./_fonte_app.cjs')();
  const html = fs.readFileSync('index.html', 'utf8'), sw = fs.readFileSync('sw.js', 'utf8'), cfg = fs.readFileSync('firebase-config.js', 'utf8');
  ok(/AGRACTA_GOOGLE_DRIVE_CLIENT_ID = "";/.test(cfg), 'sem ID do cliente até o administrador criar');
  ok(/drive\.file'/.test(fonte) && !/auth\/drive'/.test(fonte), 'escopo drive.file, nunca o Drive inteiro');
  ok(/abrirFotosDrive\(\)">'\+ic\('archive'\)\+' Fotos no Google Drive/.test(app), 'Menu → Fotos no Google Drive');
  for (const s of ['vendor/fotos-drive-core.js', 'fotos-drive.js'].map(f => (html.match(new RegExp('src="(' + f.replace(/\./g, '\\.') + '\\?v=\\d+)"')) || [0, f])[1])) ok(html.includes('src="' + s + '"') && sw.includes("'./" + s + "'"), s + ' carregado e no pré-cache');
  ok(!/firebase|firestore|FB\.db|save\(\)/.test(fonte.replace(/\/\*[\s\S]*?\*\//g, '')), 'o envio não passa pelo servidor do Agracta');

  const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'https://agracta.com.br/' });
  const wj = dom.window;
  wj.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  wj.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new wj.Event('close')); };
  wj._authUser = { uid: 'u1' }; wj.AGRACTA_GOOGLE_DRIVE_CLIENT_ID = '';
  wj.eval(fs.readFileSync('vendor/fotos-drive-core.js', 'utf8')); wj.eval(fonte);
  ok(wj.fotosDriveLigado() === false, 'vem desligado');
  wj.abrirFotosDrive();
  const cx = wj.document.getElementById('fdLiga');
  ok(cx && cx.disabled && !cx.checked && wj.document.getElementById('fdEnviar').hidden, 'sem ID do cliente: opção travada, sem botão de envio');
  ok(/ainda não foi ligado ao Agracta pelo administrador/.test(wj.document.getElementById('fotosDriveDlg').textContent), 'explica por quê');
  wj.document.getElementById('fdFechar').click();
  wj.AGRACTA_GOOGLE_DRIVE_CLIENT_ID = 'cliente.apps.googleusercontent.com';
  wj.abrirFotosDrive();
  const cx2 = wj.document.getElementById('fdLiga');
  ok(!cx2.disabled && !cx2.checked, 'com ID: a pessoa pode ligar, e começa desligado');
  cx2.checked = true; cx2.dispatchEvent(new wj.Event('change'));
  ok(wj.fotosDriveLigado() === true && JSON.parse(wj.localStorage.getItem('agracta-fotos-drive:u1')).ligado === true, 'a escolha fica no aparelho, por conta');

  console.log('Fotos no Google Drive: ' + n + ' conferências OK');
})().catch(e => { console.error(e); process.exit(1); });
