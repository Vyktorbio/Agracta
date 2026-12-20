/* ZIP de reprodução da estatística (estatistica/pacote-reproducao.js).
   O teste de ponta a ponta (abrir fora do app no R e no Python) é o
   tests/motor_pacote_reproducao.py; aqui ficam as peças puras e a ligação com
   a tela e o cache. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const crypto = require('crypto');
const R = require('../estatistica/pacote-reproducao.js');

// CRC-32 de referência (ISO 3309): "123456789" -> CBF43926
assert.strictEqual(R.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);

// ZIP "store": assinaturas, contagem, nomes UTF-8 e conteúdo intacto
const z = R.zipStore([{nome: 'a/ção.txt', conteudo: 'olá'}, {nome: 'b.bin', conteudo: new Uint8Array([0, 255, 7])}], new Date(2026, 11, 20, 10, 30, 0));
const dv = new DataView(z.buffer);
assert.strictEqual(dv.getUint32(0, true), 0x04034b50, 'cabeçalho local');
const fim = z.length - 22;
assert.strictEqual(dv.getUint32(fim, true), 0x06054b50, 'fim do diretório central');
assert.strictEqual(dv.getUint16(fim + 10, true), 2, 'dois arquivos');
assert.strictEqual(dv.getUint16(6, true) & 0x0800, 0x0800, 'nomes em UTF-8');
const nome1 = new TextDecoder().decode(z.slice(30, 30 + dv.getUint16(26, true)));
assert.strictEqual(nome1, 'a/ção.txt');
const ini = 30 + dv.getUint16(26, true);
assert.strictEqual(new TextDecoder().decode(z.slice(ini, ini + dv.getUint32(18, true))), 'olá');

// versão legível e transformações
assert.strictEqual(R.versaoLegivel(560), '5.6.0');
assert.strictEqual(R.versaoLegivel('agracta-app-v1012'), '10.1.2');
assert.strictEqual(R.codigoTransformacao(null), 'nenhuma');
assert.strictEqual(R.codigoTransformacao('arcsen√ (proporção 0–100)'), 'asin');
assert.strictEqual(R.codigoTransformacao('√(x+3/8) (contagem)'), 'sqrt38');
assert.strictEqual(R.codigoTransformacao('log(x+1) (contagem)'), 'log1p');
assert.strictEqual(R.codigoTransformacao('log(x)'), 'log');
assert.strictEqual(R.codigoTransformacao('√(x)'), 'sqrt');
assert.strictEqual(R.codigoTransformacao('logit (proporção)'), 'logit');

// a tabela do relatório: o pós-teste escolhido vem antes do Tukey de referência
const rel = {posteste: 'snk', analise: {tabela_anova: [{fonte: 'F1', gl: 3, sq: 9, qm: 3, F: 4, p: 0.01}, {fonte: 'Covariável (estande)', gl: 1, sq: 1, qm: 1, F: 2, p: 0.2}]},
  comparacao_medias: {tukey: {medias: {A: 1, B: 2}, ordem: ['B', 'A'], letras: {A: 'a', B: 'a'}},
                      snk: {medias: {A: 1, B: 2}, ordem: ['B', 'A'], letras: {A: 'b', B: 'a'}}}};
const t = R.tabelasDoResultado(rel, {fatores: ['tratamento']}, {});
assert.strictEqual(t.comparacao, 'snk');
assert.deepStrictEqual(t.medias[1], ['B', 2, 'a', undefined]);
assert.deepStrictEqual(t.anova[1].slice(0, 2), ['F1', 'tratamento']);
assert.strictEqual(t.anova[2][0], 'covariavel');
assert.strictEqual(R.escolherComparacao({comparacao_medias: {dunn: {medias: {}}}}, {}).chave, 'dunn');

// dados brutos: ordem das linhas, código de campo com "T1 - Produto"
const pac = {metadata: {record_id: 'X', modo: 'analise', dados: {nomes_colunas: ['tratamento', 'bloco', 'y']}},
  dados: {tratamento: ['T1 - Prod', 'T2'], bloco: ['1', '1'], y: [1.5, 0]}, papeis: {resposta: 'y', fatores: ['tratamento'], bloco: 'bloco'}, opcoes: {}};
const linhas = R.linhasDadosBrutos(pac, [{tratamento: 'T1', repeticao: '1', posicao: 2, campo: '101'}, {tratamento: 'T2', repeticao: '1', posicao: 1, campo: '201'}]);
assert.deepStrictEqual(linhas[0], ['ordem', 'parcela_campo', 'parcela_posicao', 'tratamento', 'bloco', 'y']);
assert.deepStrictEqual(linhas[1], [1, '101', 2, 'T1 - Prod', '1', 1.5]);
assert.deepStrictEqual(linhas[2], [2, '201', 1, 'T2', '1', 0], 'zero numérico fica zero');
assert.ok(R.csv([['a', 'b,c', 'd"e']]).startsWith('\uFEFFa,"b,c","d""e"'));

// montagem completa: RO-Crate com SHA-256 de cada parte e manifesto
(async () => {
  const sha = async b => crypto.createHash('sha256').update(b).digest('hex');
  const r = await R.montarArquivos({pacote: Object.assign({resultado: rel}, pac), motor: {'decide.py': '# motor'},
    scripts: {R: '# R', py: '# py'}, versoes: {agracta: {numero: 560, legivel: '5.6.0'}}, geradoEm: '2026-12-20T00:00:00Z', sha256: sha});
  const por = {}; r.arquivos.forEach(a => { por[a.nome.replace(/^X\//, '')] = a.conteudo; });
  const crate = JSON.parse(por['ro-crate-metadata.json']);
  const g = {}; crate['@graph'].forEach(e => { g[e['@id']] = e; });
  assert.strictEqual(g['#agracta'].version, '5.6.0');
  assert.strictEqual(g['reproduzir/bioengine/decide.py'].sha256, await sha(por['reproduzir/bioengine/decide.py']));
  assert.ok(g['#analise'].result.some(x => x['@id'] === 'resultado/anova.csv'));
  assert.ok(/  manifesto|  ro-crate-metadata\.json/.test(por['manifesto-sha256.txt']));
  assert.ok(/comparacao,snk/.test(por['reproduzir/parametros.csv']));

  // ligação com a tela e com os dois caches
  const html = fs.readFileSync('estatistica/index.html', 'utf8');
  const ver = (html.match(/pacote-reproducao\.js\?v=([\w-]+)/) || [])[1];
  assert.ok(ver, 'index.html carrega o montador');
  assert.ok(html.indexOf('pacote-reproducao.js') < html.indexOf('app.js?v='), 'antes do app.js');
  assert.ok(/id="btn-repro-zip"/.test(html) && /agracta-motor[^{]*#btn-repro-zip/.test(html), 'botão, escondido no modo motor');
  for (const sw of ['estatistica/sw.js', 'sw.js']) {
    const s = fs.readFileSync(sw, 'utf8');
    assert.ok(s.includes('pacote-reproducao.js?v=' + ver), sw + ' pré-carrega o montador');
    assert.ok(s.includes('reproducao/reproduzir.R') && s.includes('reproducao/reproduzir.py'), sw + ' pré-carrega os scripts');
  }
  const app = fs.readFileSync('estatistica/app.js', 'utf8');
  assert.ok(/getElementById\("btn-repro-zip"\)|\$\("#btn-repro-zip"\)/.test(app));
  // o R não pode depender de pacote: nenhum library()/require()
  const rs = fs.readFileSync('estatistica/reproducao/reproduzir.R', 'utf8');
  assert.ok(!/\b(library|require|requireNamespace)\s*\(/.test(rs), 'reproduzir.R só com R base');
  assert.ok(/^[\x00-\x7F]*$/.test(rs), 'reproduzir.R em ASCII (abre igual no Windows)');
  console.log('ok test_pacote_reproducao');
})().catch(e => { console.error(e); process.exit(1); });
