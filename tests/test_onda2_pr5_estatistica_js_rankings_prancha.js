/* Testes de regressão da Onda 2 / PR 5 (EJ-01..EJ-05, GF-01, FE-08, FE-09, PR-06). */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch { JSDOM = null; }

const Est = require('../estatistica.js');
const ClimaCorr = require('../vendor/clima-correlacao-core.js');
const Probit = require('../vendor/probit-core.js');
const { createContext } = require('./state-harness.cjs');

let ok = 0;
function check(nome, fn) {
  fn();
  ok++;
  console.log('  ok    ' + nome);
}

/* ---------- EJ-01: qTukey e _qtukey ---------- */
check('EJ-01: Est.qTukey e _qtukey batem com SciPy e recusam alpha inválido', () => {
  const src = fs.readFileSync('modulos/estatistica-estudo.js', 'utf8');
  const linha = n => { const m = src.match(new RegExp('^function ' + n + '\\(.*$', 'm')); assert.ok(m, n); return m[0]; };
  const mod = new Function(['_lgamma', '_erfc', '_ncdf', '_prange', '_ptukey', '_qtukey'].map(linha).join('\n') + '\nreturn {_qtukey};')();
  const refs = [
    [21, 1, 0.05, 60.2496],
    [30, 1, 0.05, 65.1490],
    [2, 1, 0.01, 90.0242],
    [5, 1, 0.01, 185.5753],
    [10, 2, 0.01, 31.6894],
  ];
  for (const [k, gl, a, sp] of refs) {
    const q1 = Est.qTukey(k, gl, a);
    const q2 = mod._qtukey(k, gl, a);
    assert.ok(Math.abs(q1 - sp) / sp < 0.005, `Est.qTukey(${k},${gl},${a})=${q1} vs ${sp}`);
    assert.ok(Math.abs(q2 - sp) / sp < 0.005, `_qtukey(${k},${gl},${a})=${q2} vs ${sp}`);
  }
  for (const bad of [0, 1, -0.05, NaN]) {
    assert.throws(() => Est.qTukey(4, 10, bad), /alfa/);
    assert.throws(() => mod._qtukey(4, 10, bad), /alpha/);
  }
});

/* ---------- EJ-02: ClimaCorrelacao.intervalos ---------- */
check('EJ-02: ClimaCorrelacao.intervalos exige medições finitas nos 80%', () => {
  const pts = [{ data: '2026-12-01', valor: 10 }, { data: '2026-12-06', valor: 20 }];
  const todosNull = ['02', '03', '04', '05', '06'].map(d => ({ data: '2026-12-' + d, chuva: null, tmed: null, urmed: null }));
  const r0 = ClimaCorr.intervalos(todosNull, pts)[0];
  assert.equal(r0.completo, false);
  assert.equal(r0.chuva, null);
  assert.equal(r0.diasChuva, null);

  const doisNull = [
    { data: '2026-12-02', chuva: 10, tmed: 24, urmed: 75 },
    { data: '2026-12-03', chuva: null, tmed: null, urmed: null },
    { data: '2026-12-04', chuva: 7, tmed: 23, urmed: 73 },
    { data: '2026-12-05', chuva: null, tmed: null, urmed: null },
    { data: '2026-12-06', chuva: 0, tmed: 25, urmed: 74 },
  ];
  const r60 = ClimaCorr.intervalos(doisNull, pts)[0];
  assert.equal(r60.completo, false);
  assert.equal(r60.chuva, null);
  assert.equal(r60.diasChuva, null);
});

/* ---------- EJ-03 + GF-01: ProbitEngine e probit.js ---------- */
check('EJ-03 + GF-01: ProbitEngine mantém resíduos finitos e probit.js não trava', () => {
  const rNan = Probit.analyze(
    [{ name: 'P1', rows: [[1e-12, 50, 0], [1, 50, 10], [2, 50, 25], [4, 50, 40], [1e12, 50, 50]].map(([dose, n, r]) => ({ dose, n, r })) }],
    { model: 'probit', natural: false, logDose: true, lds: [50] }
  );
  const p1 = rNan.preps[0];
  assert.ok(Number.isFinite(p1.chi2) && Number.isFinite(p1.pChi2) && Number.isFinite(p1.het));
  assert.ok(p1.table.every(t => Number.isFinite(t.stdResid)));

  const rInf = Probit.analyze(
    [{ name: 'P2', rows: [[1, 100, 1], [2, 100, 50], [1000, 100, 99], [1e15, 100, 99]].map(([dose, n, r]) => ({ dose, n, r })) }],
    { model: 'probit', natural: false, logDose: true, lds: [50] }
  );
  const p2 = rInf.preps[0];
  assert.ok(Number.isFinite(p2.chi2) && Number.isFinite(p2.het));
  assert.ok(p2.table.every(t => Number.isFinite(t.stdResid)));

  const psrc = fs.readFileSync('probit.js', 'utf8');
  const ini = psrc.indexOf('function pintarGraficos(');
  const fim = psrc.indexOf('/* ---------- saída completa em texto');
  const fnSrc = psrc.slice(ini, fim);
  const el = { innerHTML: '' };
  const ctx = {
    $: () => el,
    E: Probit,
    ticksLog: () => [0, 1],
    ticksLin: () => [0, 1],
    fmtSig: n => String(n),
    document: { getElementById: () => el },
    MODELS: { probit: { F: x => 0.5 }, logit: { F: x => 0.5 } },
    esc: s => String(s),
    fmt: n => Number(n).toFixed(2),
    fmtDose: n => String(n),
    num: n => String(n),
    cls: () => 'c0',
    kls: () => 'k0',
  };
  vm.createContext(ctx);
  vm.runInContext(fnSrc, ctx);
  ctx.pintarGraficos(rInf);
  assert.ok(el.innerHTML.includes('<svg') && !/cy="NaN"|height="NaN"/.test(el.innerHTML));
  const rFakeInf = JSON.parse(JSON.stringify(rInf));
  rFakeInf.preps[0].table[0].stdResid = -Infinity;
  ctx.pintarGraficos(rFakeInf);
  assert.ok(el.innerHTML.includes('<svg') && !/cy="NaN"|height="NaN"/.test(el.innerHTML));
});

/* ---------- EJ-04: Est.analisar limita Yates negativo em AACPD ---------- */
check('EJ-04: Est.analisar limita estimativa negativa de Yates em AACPD e mantém Abbott <= 100%', () => {
  const lanc = [];
  const dados = {
    T1: [[0, 0], [0, 20], [0, 100]],
    T2: [[0, 0], [0, 24], [0, 104]],
    T3: [[0, 0], [0, 2], [0, 2]],
  };
  for (const t of ['T1', 'T2', 'T3']) {
    for (let b = 0; b < 3; b++) {
      lanc.push({ trat: t, bloco: b + 1, tempo: 0, valor: dados[t][b][0] });
      lanc.push({ trat: t, bloco: b + 1, tempo: 1, valor: dados[t][b][1] });
    }
  }
  const res = Est.analisar({
    tratamentos: ['T1', 'T2', 'T3'],
    blocos: [1, 2, 3],
    tempos: [0, 1],
    lancamentos: lanc,
    testemunha: 'T1',
    transformacao: 'sqrt',
    perdidas: [{ trat: 'T3', bloco: 1 }],
  });
  assert.equal(res.estimativaTruncada, true);
  assert.ok(res.avisos.length > 0);
  assert.ok(res.aacpdParcela[2][0] === 0);
  assert.ok(res.mediaAACPD[2] >= 0);
  assert.ok(res.eficacia[2] <= 100);
});

/* ---------- EJ-05: _audpcPorDia em buildStudyRecord e studyAudpcHtml ---------- */
check('EJ-05: duas avaliações no mesmo dia viram média na AACPD (157,5 / 158)', () => {
  const c = createContext();
  const st = {
    id: 'S1', codigo: 'EST-DUP', cultura: 'Soja', numRepeticoes: 2, dataInicio: '2026-12-01',
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'Prod' }],
    avaliacoes: [
      { id: 'a1', data: '2026-12-08', variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: { T1R1: { Sev: '10' }, T1R2: { Sev: '10' }, T2R1: { Sev: '5' }, T2R2: { Sev: '5' } } },
      { id: 'a2', data: '2026-12-08', variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: { T1R1: { Sev: '20' }, T1R2: { Sev: '20' }, T2R1: { Sev: '10' }, T2R2: { Sev: '10' } } },
      { id: 'a3', data: '2026-12-15', variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: { T1R1: { Sev: '30' }, T1R2: { Sev: '30' }, T2R1: { Sev: '15' }, T2R2: { Sev: '15' } } },
    ],
  };
  const aud = c.studyAudpcHtml(st);
  assert.match(aud, /2 datas, 7 dias \(média no mesmo dia\)/);
  assert.match(aud, />158</);
  assert.ok(!/>175</.test(aud));
  const rec = c.buildStudyRecord('Q1', st);
  assert.match(rec.text, /Sev\tT1 \(test\.\)\t10\t20\t30\t158/);
});

/* ---------- FE-09: studyChartsHtml em medida sem sentido explícito ---------- */
check('FE-09: studyChartsHtml ordena medida (ganho) do maior para o menor sem sentido explícito', () => {
  const c = createContext();
  const st = {
    id: 'S2', codigo: 'EST-MED', numRepeticoes: 2,
    tratamentos: [
      { id: 'T1', produto: 'Testemunha', testemunha: true },
      { id: 'T2', produto: 'Bioestimulante A' },
      { id: 'T3', produto: 'Bioestimulante B' },
    ],
    avaliacoes: [{
      id: 'a1', data: '2026-12-10', variaveis: ['Altura (cm)'], tipos: {}, varcfg: {},
      notas: {
        T1R1: { 'Altura (cm)': '100' }, T1R2: { 'Altura (cm)': '100' },
        T2R1: { 'Altura (cm)': '110' }, T2R2: { 'Altura (cm)': '110' },
        T3R1: { 'Altura (cm)': '130' }, T3R2: { 'Altura (cm)': '130' },
      },
    }],
  };
  const html = c.studyChartsHtml(st, 'Q1');
  const iT3 = html.indexOf('T3 · Bioestimulante B');
  const iT2 = html.indexOf('T2 · Bioestimulante A');
  assert.ok(iT3 > 0 && iT2 > 0 && iT3 < iT2, `esperado T3 antes de T2 (${iT3} vs ${iT2})`);
});

/* ---------- FE-08: estudo-pagina.js destaques() concorda com ranking() ---------- */
if (JSDOM) {
  check('FE-08: destaques() usa maiorPrimeiro() em variável de medida (ganho)', () => {
    const appCtx = createContext();
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'https://agracta.test', runScripts: 'outside-only' });
    const w = dom.window, d = w.document;
    ['vendor/conhecimento-core.js', 'vendor/avaliacao-core.js', 'vendor/bioensaio-core.js', 'integracoes.js', 'estudo-pagina.js'].forEach(p => w.eval(fs.readFileSync(p, 'utf8')));
    for (const fn of ['_avNota', '_avMeans', '_avTipo', '_avCfg', '_avSentido', '_avEhMedida', '_avMetodoEficacia', '_avEficacia', '_pctCtrl', 'studyTestemunha']) {
      w[fn] = appCtx[fn];
    }
    w.QLOCAL = { Q1: 'l' }; w.LOCAIS = { l: { nome: 'Fazenda Teste' } }; w.ITENS = {};
    w.save = () => {}; w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    w.data = {
      Q1: {
        estudos: [{
          id: 'S1', codigo: 'EST-ALT', cultura: 'Soja', numRepeticoes: 2, dataInicio: '2026-12-01',
          tratamentos: [
            { id: 'T1', produto: 'Testemunha', testemunha: true },
            { id: 'T2', produto: 'Bioestimulante A' },
            { id: 'T3', produto: 'Bioestimulante B' },
          ],
          avaliacoes: [{
            id: 'A1', data: '2026-12-10', variaveis: ['Altura (cm)'], tipos: { 'Altura (cm)': 'numero' }, varcfg: { 'Altura (cm)': { sentido: 'menor' } },
            notas: {
              T1R1: { 'Altura (cm)': '100' }, T1R2: { 'Altura (cm)': '100' },
              T2R1: { 'Altura (cm)': '110' }, T2R2: { 'Altura (cm)': '110' },
              T3R1: { 'Altura (cm)': '130' }, T3R2: { 'Altura (cm)': '130' },
            },
          }],
        }],
      },
    };
    w.abrirConhecimento({ qid: 'Q1', sid: 'S1' });
    const rank1 = d.querySelector('.ep-ranking li b').textContent;
    assert.match(rank1, /^T3/);
    const efic = d.querySelector('.ep-efic');
    assert.ok(efic, 'painel .ep-efic deve aparecer');
    assert.match(efic.textContent, /Melhor tratamento: T3/);
    w.close();
  });
}

/* ---------- PR-06: prancha-estudo.js + prancha.html sem unidade inventada ---------- */
check('PR-06: mistura sem unidade preserva "500 + 300", sem inventar L/ha nem Produto/parcela', () => {
  const c = createContext();
  c.LOCAIS = { L1: { nome: 'Fazenda Teste' } };
  c.QLOCAL = { Q1: 'L1' };
  const st = {
    id: 'S1', codigo: 'PR-MIX', numRepeticoes: 3, desenho: 'dbc', dataInicio: '2026-12-01', doseUnidade: '',
    parcelaLargura: 2, parcelaComprimento: 5,
    tratamentos: [
      { id: 'T1', produto: 'Testemunha', testemunha: true },
      { id: 'T2', produto: 'A + B', dose: '500 + 300' },
    ],
    avaliacoes: [
      { id: 'a1', data: '2026-12-08', variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: { T1R1: { Sev: '10' }, T1R2: { Sev: '12' }, T1R3: { Sev: '11' }, T2R1: { Sev: '5' }, T2R2: { Sev: '6' }, T2R3: { Sev: '4' } } },
      { id: 'a2', data: '2026-12-15', variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: { T1R1: { Sev: '30' }, T1R2: { Sev: '32' }, T1R3: { Sev: '31' }, T2R1: { Sev: '8' }, T2R2: { Sev: '9' }, T2R3: { Sev: '7' } } },
    ],
  };
  c.data = { Q1: { cultura: 'Soja', estudos: [st] } };
  const payload = c._pranchaPayload('Q1', 'S1', 'Sev');
  assert.equal(payload.tratamentos[1].dose, null);
  assert.equal(payload.tratamentos[1].doseTxt, '500 + 300');
  assert.equal(payload.tratamentos[1].doseUnid, '');

  const html = fs.readFileSync('prancha.html', 'utf8');
  function pega(nome) {
    const i = html.indexOf('function ' + nome + '(');
    assert.ok(i >= 0, nome);
    let j = i, d = 0, viu = false;
    for (; j < html.length; j++) {
      if (html[j] === '{') { d++; viu = true; }
      else if (html[j] === '}') { d--; if (viu && d === 0) { j++; break; } }
    }
    return html.slice(i, j);
  }
  let tbCapturado = null;
  const pctx = {
    TRAT: payload.tratamentos.map(tr => Object.assign({}, tr, { cor: '#000' })),
    EFIC: [null, 75], LETRAS: ['b', 'a'], MEDIDA: false,
    ESTUDO: { delineamento: { parcelaM2: 10, parcela: '2×5 m', caldaLha: 200 } },
    estado: { idioma: 'pt', patamar: 0 },
    TINTA: '#000', GRAF: '#333', LINHA: '#ccc',
    t: () => ({ doseBase: 'Dose', trat: 'Trat', produto: 'Produto', gia: 'g i.a./ha', prodP: 'Produto/parcela', caldaP: 'Calda/parcela', patamar: '', testemNota: () => '', rodapeStat: () => '' }),
    nome: tr => tr.pt,
    fmt: (v, d) => Number(v).toFixed(d).replace('.', ','),
    fmtEf: (v, d) => Number(v).toFixed(d).replace('.', ',') + '%',
    txt: (x, y, s) => String(s),
    rule: () => '', ruleL: () => '',
    semTeste: () => true, motivoSemTeste: () => '', mAACPD: [100, 25], iTest: 0,
    tabela: (x, y, cols, linhas) => { tbCapturado = { cols, linhas }; return { svg: '', h: 10 }; },
  };
  vm.createContext(pctx);
  vm.runInContext(
    pega('doseUnidEfetiva') + '\n' + pega('doseRotuloCurto') + '\n' + pega('geoBarras') + '\n' + pega('secEficacia') + '\n' + pega('secTratamentos'),
    pctx
  );
  const ef = pctx.secEficacia(0, 0, 800).svg;
  assert.ok(ef.includes('500 + 300') && !ef.includes('L/ha'), ef);
  pctx.secTratamentos(0, 0, 800);
  assert.ok(tbCapturado, 'tabela deve ser chamada');
  assert.equal(tbCapturado.cols[2].t, 'Dose');
  assert.equal(tbCapturado.linhas[1][2], '500 + 300');
  assert.equal(tbCapturado.linhas[1][4], '—');
});

console.log('\n======================================');
console.log('  ' + ok + ' ok, 0 falha(s)');
console.log('======================================');
