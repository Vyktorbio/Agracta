/* Nome de arquivo sem espaço (auditoria 01/12/2026, item baixo).
 *
 * O sincronizador P2P se chamava "P2p Sync.js": precisava de aspas em todo
 * script e virava "P2p%20Sync.js" em URL, inclusive no pré-cache do Service
 * Worker, onde um descuido deixa o app sem o arquivo offline. Passou a ser
 * p2p-sync.js. Este teste impede outro nome com espaço no que o app carrega.
 *
 * Rodar: node tests/test_nomes_arquivos.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }

const html = fs.readFileSync('index.html', 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const sw = fs.readFileSync('sw.js', 'utf8');
const assets = ((sw.match(/var ASSETS\s*=\s*\[([\s\S]*?)\]/) || [])[1] || '').match(/'[^']+'/g) || [];
const carregados = [...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)].map(m => m[1]);

ok(assets.length > 50 && carregados.length > 50, 'achei o pré-cache e os arquivos da página');
for (const u of carregados.concat(assets.map(a => a.slice(1, -1)))) {
  ok(!/\s|%20/.test(u), 'nome de arquivo com espaço: ' + u);
}
ok(fs.existsSync('p2p-sync.js') && !fs.existsSync('P2p Sync.js'), 'o sincronizador P2P é p2p-sync.js');
ok(carregados.some(u => /^p2p-sync\.js\?v=\d+$/.test(u)) && assets.some(a => /^'\.\/p2p-sync\.js\?v=\d+'$/.test(a)),
  'a página e o pré-cache carregam p2p-sync.js');
console.log('Nomes de arquivo: ' + n + ' verificações OK.');
