/* A cola do botão "Baixar ZIP de reprodução" em estatistica/app.js: o que ela
   busca e o que põe no ZIP. Roda as funções de verdade do app.js num contexto
   isolado, com o fetch lendo os arquivos do repositório como o aparelho leria.
   Confere: motor exato (e recusa quando o motor mudou depois da análise),
   scripts, versão do Agracta, versões das bibliotecas do Pyodide e o croqui
   vindo do Agracta (só quando os dados vieram dele). */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(RAIZ, 'estatistica', 'app.js'), 'utf8');
function pega(nome){
  let i = src.indexOf('async function ' + nome + '(');
  if(i < 0) i = src.indexOf('function ' + nome + '(');
  if(i < 0) throw new Error('não achei ' + nome);
  let j = i, d = 0, viu = false;
  for(; j < src.length; j++){
    if(src[j] === '{'){ d++; viu = true; }
    else if(src[j] === '}'){ d--; if(viu && d === 0){ j++; break; } }
  }
  return src.slice(i, j);
}
const constante = nome => (src.match(new RegExp('const ' + nome + ' = ([^;]+);')) || [])[1];

/* Arquivos servidos da pasta estatistica/, como o aparelho busca. O Pyodide
   não está no repositório; um pyodide-lock.json mínimo faz o papel. */
const LOCK = JSON.stringify({info: {python: '3.12.1', version: '0.26.2'},
  packages: {numpy: {version: '1.26.4'}, scipy: {version: '1.12.0'}, pandas: {version: '2.2.0'}, patsy: {version: '0.5.6'}, statsmodels: {version: '0.14.2'}}});
function servir(url, troca){
  const limpo = String(url).split('?')[0];
  if(troca && troca[limpo] != null) return troca[limpo];
  if(limpo === 'pyodide/pyodide-lock.json') return LOCK;
  const arq = path.normalize(path.join(RAIZ, 'estatistica', limpo));
  return fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8') : null;
}
function contexto(opc){
  const ctx = {console, Promise, Error, JSON, Object, Array, String, Number, Math, Date, parseInt, isFinite,
    Uint8Array, DataView, TextEncoder, TextDecoder, globalThis: null,
    crypto: {subtle: crypto.webcrypto.subtle},
    fetch: async url => { const t = servir(url, opc.troca); return {ok: t != null, status: t != null ? 200 : 404, text: async () => t}; }};
  ctx.window = ctx; ctx.globalThis = ctx;
  ctx.window.parent = opc.parent || ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(RAIZ, 'estatistica', 'pacote-reproducao.js'), 'utf8'), ctx);
  vm.runInContext('var ARQ_ENGINE = ' + constante('ARQ_ENGINE').replace(/\s+/g, ' ') + ';' +
    'var APP_VERSION = ' + constante('APP_VERSION') + '; var ENGINE_VERSION = APP_VERSION;', ctx);
  ['sha256Hex', '_textoDe', '_sha256Bytes', '_versaoAgracta', '_bibliotecasDoMotor', '_parcelasDoCroqui', 'montarZipReproducao']
    .forEach(n => vm.runInContext(pega(n), ctx));
  return ctx;
}
/* lê de volta o ZIP "store" */
function lerZip(bytes){
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = {};
  let p = 0;
  while(dv.getUint32(p, true) === 0x04034b50){
    const tam = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), el = dv.getUint16(p + 28, true);
    const nome = new TextDecoder().decode(bytes.slice(p + 30, p + 30 + nl));
    out[nome] = new TextDecoder().decode(bytes.slice(p + 30 + nl + el, p + 30 + nl + el + tam));
    p += 30 + nl + el + tam;
  }
  return out;
}
const PACOTE = {metadata: {record_id: 'REG-1', modo: 'analise', engine_version: 'x', dados: {nomes_colunas: ['tratamento', 'bloco', 'sev']}},
  dados: {tratamento: ['T1', 'T2', 'T1', 'T2'], bloco: ['1', '1', '2', '2'], sev: [10, 20, 11, 22]},
  papeis: {resposta: 'sev', fatores: ['tratamento'], bloco: 'bloco'}, opcoes: {},
  resultado: {analise: {tabela_anova: [{fonte: 'F1', gl: 1, sq: 1, qm: 1, F: 1, p: 0.5}]}, comparacao_medias: {tukey: {medias: {T1: 10.5, T2: 21}, ordem: ['T2', 'T1'], letras: {T1: 'b', T2: 'a'}}}}};

(async () => {
  const motorReal = {};
  for(const f of eval(constante('ARQ_ENGINE'))) motorReal[f] = fs.readFileSync(path.join(RAIZ, 'estatistica', 'bioengine', f), 'utf8');
  const hashes = {};
  for(const f in motorReal) hashes[f] = crypto.createHash('sha256').update(motorReal[f]).digest('hex');

  // 1. Veio do Agracta: croqui e versão pelo app pai
  let ctx = contexto({parent: {AgractaRuntime: {version: 561}}});
  Object.assign(ctx, {ENGINE_HASHES: hashes, montarPacoteAuditoria: async () => PACOTE,
    FONTE_DADOS: {origem: 'agracta'},
    MATRIZ_IMPORT: {conjunta: null, parcelas: [{tratamento: 'T1', repeticao: '1', posicao: 2, campo: '101'}, {tratamento: 'T2', repeticao: '1', posicao: 1, campo: '201'}]}});
  let r = await ctx.montarZipReproducao({});
  assert.strictEqual(r.zip.nome, 'REG-1-reproducao.zip');
  let arqs = lerZip(r.zip.bytes);
  const v = JSON.parse(arqs['REG-1/sistema/versoes.json']);
  assert.deepStrictEqual(v.agracta, {numero: 561, legivel: '5.6.1'});
  assert.strictEqual(v.bibliotecas_no_app.statsmodels, '0.14.2');
  assert.strictEqual(v.bibliotecas_no_app.pyodide, '0.26.2');
  assert.strictEqual(arqs['REG-1/reproduzir/bioengine/decide.py'], motorReal['decide.py'], 'motor exato no ZIP');
  assert.strictEqual(Object.keys(arqs).filter(n => /bioengine\//.test(n)).length, Object.keys(motorReal).length, 'todos os arquivos do motor');
  assert.strictEqual(arqs['REG-1/reproduzir/reproduzir.R'], fs.readFileSync(path.join(RAIZ, 'estatistica/reproducao/reproduzir.R'), 'utf8'));
  assert.ok(arqs['REG-1/dados/ordem_parcelas.csv'], 'croqui do Agracta vai junto');
  assert.ok(/^\uFEFF?ordem,parcela_campo/.test(arqs['REG-1/dados/dados_brutos.csv']));

  // 2. Dados colados ou de arquivo: sem croqui; versão lida do sw.js do app
  ctx = contexto({});
  Object.assign(ctx, {ENGINE_HASHES: hashes, montarPacoteAuditoria: async () => PACOTE, FONTE_DADOS: {origem: 'colar'},
    MATRIZ_IMPORT: {parcelas: [{tratamento: 'T1', repeticao: '1', posicao: 1, campo: '101'}]}});
  r = await ctx.montarZipReproducao({});
  arqs = lerZip(r.zip.bytes);
  assert.ok(!arqs['REG-1/dados/ordem_parcelas.csv'], 'croqui de outro estudo não entra');
  const swCache = (fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8').match(/agracta-app-v(\d+)/) || [])[1];
  assert.strictEqual(JSON.parse(arqs['REG-1/sistema/versoes.json']).agracta.numero, Number(swCache), 'versão pelo sw.js do app');

  // 3. Motor atualizado depois da análise: recusa, não monta ZIP enganoso
  ctx = contexto({troca: {'bioengine/anova.py': motorReal['anova.py'] + '\n# mudou\n'}});
  Object.assign(ctx, {ENGINE_HASHES: hashes, montarPacoteAuditoria: async () => PACOTE, FONTE_DADOS: {origem: 'agracta'}, MATRIZ_IMPORT: null});
  await assert.rejects(() => ctx.montarZipReproducao({}), e => e.motorMudou === true);

  console.log('ok test_pacote_reproducao_app');
})().catch(e => { console.error(e); process.exit(1); });
