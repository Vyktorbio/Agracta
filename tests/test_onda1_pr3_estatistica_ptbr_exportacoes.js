/* Onda 1 / PR 3 — regressão dos 19 defeitos únicos:
 * - P0-09 / ES-01: versão de manifest.webmanifest alinhada com APP_VERSION
 * - P0-10 / ES-02: CSV/TSV PT-BR sem BOM lido como texto UTF-8 (fallback win-1252)
 * - ES-04: matrizNumericaSemCabecalho não confunde CSV comum com bloco sem cabeçalho
 * - ES-05: milhar PT-BR/EN em numBR, normalizarDadosParaMotor, detect._numerico e anova._numeros
 * - CP-07: _capFrascoL com milhar PT-BR, número JS e unidades por extenso
 * - AE-02..AE-05: milhar PT-BR em DoseCore, BioCalculoCampo e ConsumoCore
 * - P0-11 / EX-02: PdfFigura.winAnsi não inverte ≠ (nem símbolos com U+0338)
 * - EX-03 / RE-04, EX-04 / RE-05: sanitização XML 1.0 e teto de 32.767 chars (Sinergista, _xlsPut, _bioestatAppendSheet, ArmCore, _armWorkbook)
 * - EX-05: RelatorioDocx e FotosPptx sem U+FFFE/U+FFFF nem w:w="undefined"
 * - EX-06 / RE-06, EX-07: importData e safetyApply rejeitam null/vazio sem apagar dados nem quebrar _safetyCounts
 * - EX-08: fórmula CSV/TSV neutralizada (inclusive com espaços/tabs/CR iniciais)
 * - EX-09: AgractaReproducao.montarArquivos sem path traversal (..)
 * - DC-06, DC-08: GeoExportarCore, MapaCalorCore e CampoInteligenteCore imunes a Object.prototype e XML inválido
 *
 * Rodar: node tests/test_onda1_pr3_estatistica_ptbr_exportacoes.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const ler = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const srcApp = require('./_fonte_app.cjs')();
const XLSX = require('../vendor/xlsx.full.min.js');
const JSZip = require('../vendor/jszip.min.js');

function pegaFn(src, nome) {
  const i = src.indexOf('function ' + nome + '(');
  assert.ok(i >= 0, 'função não encontrada: ' + nome);
  let j = i, d = 0, viu = false;
  for (; j < src.length; j++) {
    if (src[j] === '{') { d++; viu = true; }
    else if (src[j] === '}') { d--; if (viu && d === 0) { j++; break; } }
  }
  return src.slice(i, j);
}

const testes = [];
let ok = 0, falhas = 0;
function caso(nome, fn) { testes.push({ nome, fn }); }

/* ---------------- P0-09 / ES-01 ---------------- */
caso('P0-09 / ES-01: manifest.webmanifest alinhado com APP_VERSION em index.html e sw.js', () => {
  const app = ler('estatistica/app.js');
  const m = app.match(/const APP_VERSION = "([^"]+)";/);
  assert.ok(m, 'APP_VERSION encontrado');
  const ver = m[1];
  const html = ler('estatistica/index.html');
  const sw = ler('estatistica/sw.js');
  assert.ok(html.includes('manifest.webmanifest?v=' + ver), 'index.html deve usar ' + ver);
  assert.ok(sw.includes('./manifest.webmanifest?v=' + ver), 'estatistica/sw.js deve usar ' + ver);
});

/* ---------------- P0-10 / ES-02, ES-04, ES-05 ---------------- */
function ctxEstatistica() {
  const app = ler('estatistica/app.js');
  const nomes = [
    'detectarSeparador', 'separarLinha', 'parseTexto', 'matrizParaColunas', 'aoaTexto',
    'normCab', 'cabAvaliacao', 'ehCabTratamento', 'rotuloReplicata', 'textoLimpo',
    'numBR', 'celulaNumerica', 'buscarTituloAvaliacao', 'detectarBlocosAvaliacao',
    'matrizNumericaSemCabecalho', 'linhasAvaliacaoModelo', 'normalizarDadosParaMotor'
  ];
  const ctx = {
    console, String, Number, Math, Array, Object, Set, RegExp, isFinite, parseFloat, parseInt
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(nomes.map(n => pegaFn(app, n)).join('\n'), ctx);
  return ctx;
}

caso('P0-10 / ES-02: parseTexto remove BOM e lê CSV/TSV PT-BR sem corrupção', () => {
  const c = ctxEstatistica();
  const csvSemi = '\uFEFFtratamento;bloco;severidade;acao\r\nTestemunha;1;12,3;Ação\r\nProd A;2;1.234,5;Avaliação\r\n';
  const m1 = c.parseTexto(csvSemi);
  assert.deepEqual(Array.from(m1[0]), ['tratamento', 'bloco', 'severidade', 'acao']);
  assert.deepEqual(Array.from(m1[1]), ['Testemunha', '1', '12,3', 'Ação']);
  assert.equal(m1[2][2], '1.234,5');
  assert.equal(c.numBR(m1[1][2]), 12.3);
  assert.equal(c.numBR(m1[2][2]), 1234.5);

  const csvTab = 'tratamento\tbloco\tseveridade\nT1\t1\t45,6\nT2\t2\t1.234,5\n';
  const m2 = c.parseTexto(csvTab);
  assert.equal(c.detectarSeparador(csvTab), '\t');
  assert.equal(c.numBR(m2[1][2]), 45.6);
  assert.equal(c.numBR(m2[2][2]), 1234.5);

  const app = ler('estatistica/app.js');
  assert.ok(/new TextDecoder\("utf-8",\s*\{\s*fatal:\s*true\s*\}\)/.test(app), '#entrada-arquivo deve decodificar UTF-8 estrito');
  assert.ok(/new TextDecoder\("windows-1252"\)/.test(app), '#entrada-arquivo deve ter fallback windows-1252');
});

caso('ES-04: matrizNumericaSemCabecalho não captura CSVs comuns e mantém matriz sem cabeçalho real', () => {
  const c = ctxEstatistica();
  const doseCsv = c.parseTexto('dose_ppm,total,mortos\n49,59,6\n53,60,13\n60,60,25');
  assert.equal(c.linhasAvaliacaoModelo(doseCsv), null, 'CSV dose-resposta com cabeçalho deve ser tabela genérica');

  const dbcCsv = c.parseTexto('tratamento;bloco;severidade\nTestemunha;1;12,3\nProd A;1;45,6\nProd B;2;1.234,5');
  assert.equal(c.linhasAvaliacaoModelo(dbcCsv), null, 'CSV DBC com cabeçalho deve ser tabela genérica');

  const doseSemCab = c.parseTexto('49,59,6\n53,60,13\n60,60,25');
  assert.equal(c.linhasAvaliacaoModelo(doseSemCab), null, 'tabela puramente numérica sem cabeçalho não é bloco de avaliação');

  const realSemCab = c.parseTexto('T1\t10\t12\t11\t9\nT2\t5\t6\t4\t5');
  const info = c.linhasAvaliacaoModelo(realSemCab);
  assert.ok(info && info.semCabecalho === true && info.rows.length === 8, 'matriz real sem cabeçalho continua reconhecida');
});

caso('ES-05: numBR, normalizarDadosParaMotor e Python detect/anova aceitam milhar PT-BR/EN', () => {
  const c = ctxEstatistica();
  assert.equal(c.numBR('1.234,5'), 1234.5);
  assert.equal(c.numBR('-1.234,5'), -1234.5);
  assert.equal(c.numBR('1,234.5'), 1234.5);
  assert.equal(c.numBR('1.234.567'), 1234567);
  assert.equal(c.numBR('1.234'), 1.234);
  assert.ok(Number.isNaN(c.numBR('12abc')), 'texto inválido não deve ser aceito por parseFloat');

  const dados = {
    trat: ['A', 'A', 'B', 'B'],
    resp: ['1.234,5', '1.250,0', '2,1', '1,234.5'],
    obs: ['1.234,5']
  };
  const norm = c.normalizarDadosParaMotor(dados, { resposta: 'resp', fatores: ['trat'] });
  assert.deepEqual(Array.from(norm.resp), ['1234.5', '1250', '2,1', '1234.5']);
  assert.equal(norm.obs[0], '1.234,5', 'coluna não numérica não deve ser alterada');
  assert.equal(dados.resp[0], '1.234,5', 'dados originais devem permanecer intactos');

  const os = require('node:os');
  const candidatosPy = [
    process.env.AGRACTA_PYTHON,
    'python3',
    path.join(os.homedir(), '.claude-science/conda/envs/python/bin/python3')
  ].filter(Boolean);
  const pyNumpy = candidatosPy.find(cmd => spawnSync(cmd, ['-c', 'import numpy'], { encoding: 'utf8' }).status === 0);
  if (pyNumpy) {
    const py = spawnSync(pyNumpy, ['-c', [
      'import json, sys',
      'sys.path.insert(0, "estatistica")',
      'from bioengine.detect import _numerico',
      'from bioengine.anova import _numeros',
      'arr, frac = _numerico(["1.234,5", "-1.250,0", "1,234.5", "1.234.567", "1.234"])',
      'cov = _numeros(["1.234,5", "2,5", "1,234.5", "1.234.567"])',
      'print(json.dumps({"arr": arr.tolist(), "frac": frac, "cov": cov.tolist()}))'
    ].join('\n')], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(py.status, 0, py.stderr);
    const res = JSON.parse(py.stdout);
    assert.deepEqual(res.arr, [1234.5, -1250.0, 1234.5, 1234567.0, 1.234]);
    assert.equal(res.frac, 1.0);
    assert.deepEqual(res.cov, [1234.5, 2.5, 1234.5, 1234567.0]);
  } else {
    const pyStd = spawnSync('python3', ['-c', [
      'import ast, io, json, re',
      'src_d = io.open("estatistica/bioengine/detect.py", encoding="utf-8").read()',
      'tree_d = ast.parse(src_d)',
      'ns_d = {"re": re}',
      'for node in tree_d.body:',
      '    if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id.startswith("_RE_MILHAR") for t in node.targets):',
      '        exec(compile(ast.Module([node], type_ignores=[]), "detect.py", "exec"), ns_d)',
      '    elif isinstance(node, ast.FunctionDef) and node.name == "_normalizar_numero_str":',
      '        exec(compile(ast.Module([node], type_ignores=[]), "detect.py", "exec"), ns_d)',
      'norm = ns_d["_normalizar_numero_str"]',
      'vals_d = [float(norm(x)) for x in ["1.234,5", "-1.250,0", "1,234.5", "1.234.567", "1.234"]]',
      'src_a = io.open("estatistica/bioengine/anova.py", encoding="utf-8").read()',
      'assert r"_RE_MILHAR" in src_d and r"\\d{1,3}(?:\\.\\d{3})+,\\d+$" in src_a',
      'assert r"\\d{1,3}(?:,\\d{3})+\\.\\d+$" in src_a',
      'assert r"[1-9]\\d{0,2}(?:\\.\\d{3}){2,}$" in src_a',
      'print(json.dumps({"vals": vals_d}))'
    ].join('\n')], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(pyStd.status, 0, pyStd.stderr);
    const res = JSON.parse(pyStd.stdout);
    assert.deepEqual(res.vals, [1234.5, -1250.0, 1234.5, 1234567.0, 1.234]);
  }
});

/* ---------------- CP-07 ---------------- */
caso('CP-07: _capFrascoL aceita milhar PT-BR, número JS e unidade por extenso', () => {
  const ctx = { console, String, Number, Math, parseFloat, isFinite };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(['_numBR', '_capFrascoL', '_capFrascoTexto'].map(n => pegaFn(srcApp, n)).join('\n'), ctx);
  assert.equal(ctx._capFrascoL('2.000 mL'), 2);
  assert.equal(ctx._capFrascoL('1,5 litros', 'mL'), 1.5);
  assert.equal(ctx._capFrascoL(1.255), 1.255);
  assert.equal(ctx._capFrascoL('0.250 L'), 0.25);
  assert.equal(ctx._capFrascoL('1.500 mililitros'), 1.5);
});

/* ---------------- AE-02..AE-05 ---------------- */
caso('AE-02..AE-05: DoseCore, BioCalculoCampo e ConsumoCore respeitam milhar PT-BR', () => {
  const D = require('../vendor/dose-core.js');
  const BC = require('../vendor/biocalc-campo-core.js');
  const C = require('../vendor/consumo-core.js');

  // AE-02
  assert.equal(D.converter('1.500', 'mL/ha', 'L/ha').valor, 1.5);
  assert.equal(D.converter('1.250,5', 'mL/ha', 'L/ha').valor, 1.2505);
  assert.equal(D.converter('0.033', '% v/v', 'mL/L').valor, 0.33);

  // AE-03
  const tr = BC.calculateTreatment({
    doseHa: '1,5', doseUnit: 'L/ha',
    sprayVolume: '1.000', plotLength: '10', plotWidth: '2',
    numPlots: '4', numBottles: '1', deadVolumeMl: '0', bottleCapacity: '1.000'
  });
  assert.equal(tr.sprayTotalMl, 8000, 'sprayVolume "1.000" deve ser 1000 L/ha (80 m2 -> 8000 mL)');
  assert.equal(tr.bottleCapacityOk, true, 'bottleCapacity "1.000" deve ser 1000 L');

  // AE-04
  const cal = BC.calculateCalibration({
    measuredNozzles: 1, totalNozzles: 1, nozzleSpacing: 0.5, sprayVolume: 200, plotLength: 10,
    readings: [['1.000', '1.000']]
  });
  assert.equal(cal.generalAverageMl30s, 1000);
  assert.equal(BC.parseNum('1,5 L + 0,033%'), 1.5);
  assert.equal(BC.parseNum('1.250,5'), 1250.5);
  assert.equal(BC.parseNum('0.033'), 0.033);

  // AE-05
  assert.equal(C.converter('1.500', 'mL', 'L').valor, 1.5);
  assert.equal(C.converter('0.500', 'L', 'mL').valor, 500);
});

/* ---------------- P0-11 / EX-02 ---------------- */
caso('P0-11 / EX-02: PdfFigura.winAnsi preserva ≠ como != e não inverte símbolos com U+0338', () => {
  const Pdf = require('../vendor/pdf-figura.js');
  const dec = s => String.fromCharCode(...Pdf.winAnsi(s));
  assert.equal(dec('p ≠ 0,05'), 'p != 0,05');
  assert.equal(dec('A ≮ B'), 'A !< B');
  assert.equal(dec('A ≯ B'), 'A !> B');
  assert.equal(dec('A ≉ B'), 'A !~ B');
  assert.equal(dec('=\u0338'), '!=', 'sequência combinante = + U+0338 vira != via NFC');
  assert.equal(dec('⊄'), '?', 'símbolo com U+0338 fora de TROCA vira ? em vez de ⊂');
  assert.equal(dec('a\u0338'), 'a?', 'combinante U+0338 não é descartado silenciosamente');
});

/* ---------------- EX-03 / RE-04, EX-04 / RE-05, EX-08 ---------------- */
caso('EX-03/04/08: Sinergista, _xlsPut, _bioestatAppendSheet e ArmCore sanitizam XML, 32k e fórmulas', async () => {
  const ctrl = 'A\x00B\x07C\x0BD\x0CE\x1FF\uFFFEG\uFFFFH';
  const longo = 'X'.repeat(33500);
  const c = require('./state-harness.cjs').createContext();
  c.XLSX = XLSX;
  const escaped = c._sinergistaXmlEscape(ctrl);
  assert.ok(!/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(escaped));

  const buf = fs.readFileSync(path.join(ROOT, 'modelos/protocolo-sinergista.xlsx'));
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file('xl/worksheets/sheet1.xml').async('string');
  const patched = c._sinergistaPatchCell(c._sinergistaPatchCell(xml, 'C11', longo), 'C5', ctrl);
  assert.ok(!/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(patched));
  const mC11 = patched.match(/<c\b[^>]*\br="C11"[^>]*>[\s\S]*?<\/c>/);
  assert.ok(mC11 && mC11[0].length < 33000, 'C11 truncada dentro do limite de 32.767 caracteres');

  // _xlsPut
  const ws = {};
  c._xlsPut(ws, 0, 0, longo);
  c._xlsPut(ws, 0, 1, ctrl);
  assert.ok(ws.A1.v.length <= 32767 && /cortado/.test(ws.A1.v));
  assert.ok(!/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(ws.B1.v));

  // _bioestatAppendSheet
  const wbB = XLSX.utils.book_new();
  c._bioestatAppendSheet(wbB, 'Estatistica', [['Col'], [longo], [ctrl]]);
  const outB = XLSX.write(wbB, { type: 'buffer', bookType: 'xlsx' });
  assert.ok(outB.length > 0);

  // ArmCore + _armWorkbook
  const A = require('../vendor/arm-core.js');
  const res = A.montar({
    estudo: { codigo: 'E1', titulo: longo + ctrl, cultura: 'Soja' },
    tratamentos: [{ num: 1, id: 'T1', produto: "=CMD|'/C calc'!A0" }],
    parcelas: [{ key: 'T1R1', tratId: 'T1', tratNum: 1, rep: 1 }],
    avaliacoes: [], aplicacoes: []
  });
  const wbA = c._armWorkbook(res);
  const outA = XLSX.write(wbA, { type: 'buffer', bookType: 'xlsx' });
  assert.ok(outA.length > 0);

  // EX-08: formula injection em TSV (Modelo e Sinergista)
  const st = c.normalizeStudy({
    id: 's1', codigo: 'E1', descricao: "\t=1+1",
    tratamentos: [
      { id: 'T1', produto: "=CMD|'/C calc'!A0", dose: '1 L/ha' },
      { id: 'T2', produto: '\r=1+1', dose: '0' },
      { id: 'T3', produto: ' =1+1', dose: '0' }
    ],
    numRepeticoes: 2,
    avaliacoes: [{ id: 'a1', data: '2026-01-10', variaveis: ['Sev'], notas: { T1R1: { Sev: '-12,5' } } }],
    aplicacoes: []
  });
  c.QLOCAL = {}; c.LOCAIS = {}; c.QNOME = {};
  c.data = { Q1: { estudos: [st] } };
  const tsvM = c.buildStudyModelo('Q1', st, { paraColar: true });
  assert.ok(tsvM.includes("'=CMD|'/C calc'!A0"), 'Modelo TSV neutraliza =CMD');
  assert.ok(tsvM.includes("' =1+1"), 'Modelo TSV neutraliza tab/CR/espaço + =');
  assert.ok(tsvM.includes('-12,5') && !tsvM.includes("'-12,5"), 'número negativo não ganha apóstrofo');

  const tsvS = c.buildStudySinergista('Q1', st);
  assert.ok(tsvS.includes("'=CMD|'/C calc'!A0"), 'Sinergista TSV neutraliza =CMD');
  assert.ok(tsvS.includes("' =1+1"), 'Sinergista TSV neutraliza tab/CR/espaço + =');

  // EX-08: CSVs de RelatorioCore e ReproducaoCore
  const RC = require('../vendor/relatorio-core.js');
  const csvR = RC.csv([{ a: '\t=1+1', b: '\r=1+1', c: ' =1+1', d: '-22.58', e: '1e-5' }]);
  assert.ok(csvR.includes("'\t=1+1") && csvR.includes("'\r=1+1") && csvR.includes("' =1+1"));
  assert.ok(csvR.includes('"-22.58"') && !csvR.includes("'-22.58"));

  const RepC = require('../vendor/reproducao-core.js');
  const csvRep = RepC.csv([{
    ordem: 1, ordemPessoa: 1, quem: ' =1+1', rotulo: '\t=1+1', tratId: '\r=1+1', rep: 1,
    carimbos: [{ variavel: 'v', ts: Date.now(), loc: { lat: -22.58, lng: -47.51, acc: 3 }, veredito: { nivel: 'dentro', dist: 0 } }],
    sinais: []
  }]);
  assert.ok(csvRep.includes("' =1+1") && csvRep.includes("'\t=1+1") && csvRep.includes("'\r=1+1"));
});

/* ---------------- EX-05 ---------------- */
caso('EX-05: RelatorioDocx e FotosPptx removem U+FFFE/U+FFFF e evitam w:w="undefined"', () => {
  const Docx = require('../vendor/relatorio-docx.js');
  const files = Docx.parts(
    { projection: { codigo: 'E1\uFFFE\uFFFF', local: 'L', cultura: 'C' }, generated: '2026-12-31T10:00:00Z' },
    [{ title: 'S1', headers: ['A', 'B'], rows: [['1', '2', '3', '4']] }],
    []
  );
  const docXml = new TextDecoder().decode(files.find(f => f.nome === 'word/document.xml').dados);
  assert.ok(!/[\uFFFE\uFFFF]/.test(docXml), 'DOCX sem U+FFFE/U+FFFF');
  assert.ok(!docXml.includes('w:w="undefined"'), 'DOCX sem w:w="undefined"');

  const Pptx = require('../vendor/fotos-pptx.js');
  const pFiles = Pptx.parts(
    [{ bytes: new Uint8Array([0xFF, 0xD8, 0xFF, 0xD9]), width: 100, height: 100, label: 'T1\uFFFE\uFFFF', detail: 'D\uFFFE' }],
    1,
    { title: 'Tit\uFFFE\uFFFF' }
  );
  const slideXml = new TextDecoder().decode(pFiles.find(f => f.nome === 'ppt/slides/slide1.xml').dados);
  assert.ok(!/[\uFFFE\uFFFF]/.test(slideXml), 'PPTX sem U+FFFE/U+FFFF');
});

/* ---------------- EX-06 / RE-06, EX-07 ---------------- */
caso('EX-06 / RE-06 e EX-07: importData e safetyApply rejeitam backup vazio ou quadra null', async () => {
  const c = require('./state-harness.cjs').createContext();
  require('./papel-fixture.cjs')(c, 'supervisor');
  c.render = () => {}; c.enforceAccess = () => {}; c.buildLocalChip = () => {}; c.updateAgendaBadge = () => {}; c._stxToast = () => {};
  const alerts = []; c.alert = m => alerts.push(String(m));
  c.data = { __config: {}, Q1: { cultura: 'Soja', estudos: [{ id: 'S_KEEP', codigo: 'KEEP', aplicacoes: [], avaliacoes: [] }] } };
  c.FileReader = function () { this.readAsText = f => this.onload({ target: { result: f.content } }); };
  const ev = p => ({ target: { files: [{ name: 'b.json', content: JSON.stringify(p) }], value: 'b.json' } });

  for (const ruim of [{ _iracema: true, data: null }, { _iracema: true }, { _iracema: true, data: {} }, {}, null, []]) {
    alerts.length = 0;
    await c.importData(ev(ruim));
    assert.ok(c.data.Q1 && c.data.Q1.estudos[0].id === 'S_KEEP', 'backup inválido não apaga dados: ' + JSON.stringify(ruim));
    assert.ok(alerts.some(a => /inválido|vazio/i.test(a)), 'deve alertar erro: ' + JSON.stringify(ruim));
  }

  assert.equal(c.safetyApply({ data: { Q1: null } }), false, 'safetyApply deve recusar quadra null');
  assert.ok(c.data.Q1 && c.data.Q1.estudos[0].id === 'S_KEEP', 'estado intacto após safetyApply inválido');
  const cnt = c._safetyCounts({ data: { Q1: null } });
  assert.equal(cnt.estudos, 0, '_safetyCounts não lança TypeError com quadra null');
});

/* ---------------- EX-09 ---------------- */
caso('EX-09: AgractaReproducao.montarArquivos bloqueia path traversal (..)', async () => {
  const R = require('../estatistica/pacote-reproducao.js');
  const sha = async b => crypto.createHash('sha256').update(b).digest('hex');
  const r = await R.montarArquivos({
    pacote: {
      metadata: { record_id: '..', modo: 'analise', dados: { nomes_colunas: ['trat', 'y'] } },
      dados: { trat: ['A', 'B'], y: [1, 2] },
      papeis: { resposta: 'y', fatores: ['trat'] },
      opcoes: {},
      resultado: {}
    },
    motor: { '__init__.py': '# pkg', '..': '# skip', '../evil.py': '# x', 'decide.py': '# ok' },
    scripts: { R: '# R', py: '# py' },
    geradoEm: '2026-12-31T00:00:00Z',
    sha256: sha
  });
  assert.ok(r.raiz && !r.raiz.includes('..') && !r.raiz.includes('/'));
  assert.ok(r.arquivos.some(a => a.nome.endsWith('/reproduzir/bioengine/__init__.py')), '__init__.py deve ser preservado');
  for (const a of r.arquivos) {
    assert.ok(!a.nome.includes('..') && !a.nome.startsWith('/'), 'entrada insegura no ZIP: ' + a.nome);
  }
});

/* ---------------- DC-06, DC-08 ---------------- */
caso('DC-06 e DC-08: GeoExportarCore, MapaCalorCore e CampoInteligenteCore resistem a Object.prototype e XML inválido', () => {
  const G = require('../vendor/geo-exportar-core.js');
  const kml = G.kml([{
    nome: 'Q1\x00\x07\x0B\x0C\x1F\uFFFE',
    tipo: 'toString',
    aneis: [[[-22.5, -47.5], [-22.5, -47.4], [-22.4, -47.4]]],
    props: { grupo: 'toString', obs: 'x\x08y\uFFFFz' }
  }]);
  assert.ok(!/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(kml), 'KML sem caracteres proibidos em XML 1.0');
  assert.ok(!kml.includes('undefined'), 'KML sem cores undefined para tipo=toString');

  const MC = require('../vendor/mapa-calor-core.js');
  const mcRes = MC.analisar([{ key: 'k1', tratId: 'toString', rep: 1, valor: 10 }], ['toString']);
  assert.equal(mcRes.caixas[0].tratId, 'toString');

  const CI = require('../vendor/campo-inteligente-core.js');
  const ciRes = CI.notaAlerta([
    { key: 'k1', trat: 'toString', valor: 10 },
    { key: 'k2', trat: 'toString', valor: 11 },
    { key: 'k3', trat: 'toString', valor: 90 }
  ], 'k3', 'pct');
  assert.ok(ciRes && /90%/.test(ciRes.texto), 'CampoInteligenteCore funciona com trat=toString');
});

(async () => {
  for (const t of testes) {
    try {
      await t.fn();
      ok++;
      console.log('  ok    ' + t.nome);
    } catch (e) {
      falhas++;
      console.log('  FALHA ' + t.nome + ': ' + (e && e.message || e));
    }
  }
  console.log('\n' + ok + ' ok, ' + falhas + ' falha(s)');
  process.exit(falhas ? 1 : 0);
})();
