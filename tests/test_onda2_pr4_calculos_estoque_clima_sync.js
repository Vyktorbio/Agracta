/* Onda 2 / PR 4 — regressão dos 16 defeitos JS/sync:
 * - AE-01: DoseCore.converter recusa conversão entre alvos diferentes
 * - AE-03: DroneCore.calculate aceita milhar PT-BR em tankCapacity/preparedMl/minimumOperatingMl
 * - AE-06: ConsumoCore preserva itemId e loteRef em laboratório de 1 componente (sem componenteId)
 * - AE-07: ConsumoCore._vinculoDe não cai em índice posicional quando o nome diverge em mistura
 * - AE-08: GrausDiaCore.acumulado não descarta datas >= de quando existe data < de
 * - AE-09: AplicacaoCore.parseReading recusa '1.2.3' e '1,,2' como null (sem virar 0)
 * - AE-10: AplicacaoCore.calculateLabHelpers recusa diluição impossível (C2 > C1)
 * - AE-11: EquipamentosCore.prazo/estado devolvem indefinido/nao_apto sem data hoje
 * - AG-05: tratDoseForaDaBula recusa unidades incompatíveis/desconhecidas (retorna true)
 * - CP-08: partesTopo/parseComponents preservam '+' em nomes cadastrados e '+' final
 * - AA-04: _avGravaLocal chama _tcCarimba() no autosave da grade
 * - AA-05: testemunha com adjuvante ('0 + 0,5 L/ha') prepara a calda do adjuvante
 * - SY-07: writeReconciled limita lotes a 450 ops (abaixo de 500 do Firestore)
 * - SY-10: _mergeAval em leitura dupla honra exclusão mais recente sem ressuscitar valor
 * - SY-11: trocarSessao limpa estado operacional de sync, timers e _perfisCache
 * - MQ-05: cloudMerge mescla data[qid].solo chave-a-chave e une solo.analises por id
 *
 * Rodar: node tests/test_onda2_pr4_calculos_estoque_clima_sync.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const ler = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const srcApp = require('./_fonte_app.cjs')();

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

/* ---------------- AE-01 ---------------- */
caso('AE-01: DoseCore.converter recusa alvos diferentes e permite mesmo alvo', () => {
  const D = require('../vendor/dose-core.js');
  assert.ok(D.converter(5, 'mL/planta', 'mL/parcela').erro, 'planta -> parcela');
  assert.ok(D.converter(2, 'g/planta', 'g/kg semente').erro, 'planta -> kg semente');
  assert.ok(D.converter(1, 'mL/parcela', 'uL/placa').erro, 'parcela -> placa');
  assert.equal(D.converter(1, 'mL/placa', 'uL/placa').valor, 1000, 'mL/placa -> uL/placa ok');
});

/* ---------------- AE-03 (DroneCore) ---------------- */
caso('AE-03: DroneCore aceita milhar PT-BR em tankCapacity, preparedMl e minimumOperatingMl', () => {
  const Drone = require('../vendor/drone-core.js');
  const r = Drone.calculate({
    rate: '10', speed: '18', width: '5', height: '3',
    minFlow: '1', maxFlow: '20', observedFlow: '1,5',
    tankCapacity: '1.000', preparedMl: '1.500', minimumOperatingMl: '1.000',
    plotLength: '10', plotWidth: '5', swathConfirmed: true
  });
  assert.equal(r.errors.length, 0, JSON.stringify(r.errors));
  assert.equal(r.minimumOperatingMl, 1000);
});

/* ---------------- AE-06 & AE-07 ---------------- */
caso('AE-06 e AE-07: ConsumoCore preserva loteRef de lab 1 comp e não cai em índice posicional', () => {
  const C = require('../vendor/consumo-core.js');

  // AE-06
  const memLab1 = {
    contexto: 'laboratorio',
    tratamentos: [{
      id: 'T1', produto: 'Prod', produtoMl: 0.5,
      componentes: [{ id: 'c1', nome: 'Prod', itemId: 'I_OLD', produtoMl: 0.5, loteRef: { itemId: 'I_OLD', loteId: 'L_ANTIGO', codigo: 'A' } }]
    }]
  };
  const cons1 = C.consumosDaMemoria(memLab1);
  assert.equal(cons1.length, 1);
  assert.equal(cons1[0].componenteId, undefined, 'chave histórica não muda');
  assert.equal(cons1[0].itemId, 'I_OLD');
  assert.equal(cons1[0].loteRef.loteId, 'L_ANTIGO');
  const plano1 = C.planejar({
    memoria: memLab1,
    tratamentos: [{ id: 'T1', loteRef: { itemId: 'I_NEW', loteId: 'L_NOVO', codigo: 'N' }, componentes: [] }],
    lotes: { L_ANTIGO: { unidade: 'mL', saldo: 10 }, L_NOVO: { unidade: 'mL', saldo: 10 } },
    data: '2026-12-31'
  });
  assert.equal(plano1.baixas.length, 1);
  assert.equal(plano1.baixas[0].loteId, 'L_ANTIGO');

  // AE-07
  const memMix = {
    tratamentos: [{
      id: 'T2', produto: 'A + B', liberado: true,
      componentes: [
        { nome: 'NomeAntigoA', total: 100, unidadeMassa: 'mL' },
        { nome: 'B', total: 50, unidadeMassa: 'mL' }
      ]
    }]
  };
  const tratsReord = [{
    id: 'T2',
    componentes: [
      { id: 'cb', nome: 'B', loteRef: { itemId: 'IB', loteId: 'LB', codigo: 'B' } },
      { id: 'ca', nome: 'A_Renomeado', loteRef: { itemId: 'IA', loteId: 'LA', codigo: 'A' } }
    ]
  }];
  const plano2 = C.planejar({
    memoria: memMix,
    tratamentos: tratsReord,
    lotes: { LA: { unidade: 'mL', saldo: 500 }, LB: { unidade: 'mL', saldo: 500 } },
    data: '2026-12-31'
  });
  assert.equal(plano2.baixas.length, 1, 'somente B que casou pelo nome deve baixar');
  assert.equal(plano2.baixas[0].loteId, 'LB');
  assert.equal(plano2.baixas[0].quantidade, 50);
  assert.equal(plano2.semLote.length, 1, 'NomeAntigoA fica em semLote em vez de baixar LB');
});

/* ---------------- AE-08 ---------------- */
caso('AE-08: GrausDiaCore.acumulado preserva datas >= de mesmo com data anterior a de', () => {
  const GD = require('../vendor/graus-dia-core.js');
  const diario = [
    { data: '2026-01-01', tmax: 25, tmin: 15 },
    { data: '2026-01-02', tmax: 25, tmin: 15 },
    { data: '2026-01-03', tmax: 25, tmin: 15 }
  ];
  const acc = GD.acumulado(diario, { tb: 10 }, '2026-01-01', ['2026-01-03', '2025-12-31', '2026-01-01']);
  assert.equal(acc['2025-12-31'], null);
  assert.equal(acc['2026-01-01'].gd, 10);
  assert.equal(acc['2026-01-03'].gd, 30);
});

/* ---------------- AE-09 & AE-10 ---------------- */
caso('AE-09 e AE-10: AplicacaoCore.parseReading recusa lixo numérico e calculateLabHelpers recusa C2 > C1', () => {
  const AP = require('../vendor/aplicacao-core.js');
  assert.equal(AP.parseReading('1.2.3'), null);
  assert.equal(AP.parseReading('1,,2'), null);
  assert.equal(AP.parseReading('0'), 0);
  assert.equal(AP.parseReading('12,5'), 12.5);
  assert.equal(AP.parseReading('1.500'), 1500);
  assert.equal(AP.parseReading('1.500,25'), 1500.25);

  const lab = AP.calculateLabHelpers({ c1: 100, c2: 500, v2Ml: 10, serialStart: 0, serialFactor: 0, serialCount: 0, serialVolumeMl: 0 });
  assert.equal(lab.directValid, false);
  const labOk = AP.calculateLabHelpers({ c1: 500, c2: 100, v2Ml: 10, serialStart: 0, serialFactor: 0, serialCount: 0, serialVolumeMl: 0 });
  assert.equal(labOk.directValid, true);
  assert.equal(labOk.v1Ml, 2);
  assert.equal(labOk.diluentMl, 8);
});

/* ---------------- AE-11 ---------------- */
caso('AE-11: EquipamentosCore.prazo/estado devolvem indefinido/nao_apto sem hoje', () => {
  const EQ = require('../vendor/equipamentos-core.js');
  const eq = {
    id: 'eq1', nome: 'Costal', tipo: 'pulverizador_co2',
    intervalos: { calibracao: 30, verificacao: 0, manutencao: 0 },
    eventos: [{ id: 'ev1', tipo: 'calibracao', data: '2020-01-01', resultado: 'conforme' }]
  };
  const p = EQ.prazo(eq, 'calibracao', undefined);
  assert.equal(p.status, 'indefinido');
  assert.equal(p.dias, null);
  const est = EQ.estado(eq, undefined);
  assert.equal(est.geral, 'nao_apto');
});

/* ---------------- AG-05 ---------------- */
caso('AG-05: tratDoseForaDaBula retorna true para unidades incompatíveis ou desconhecidas', () => {
  const ctx = {
    console, String, Number, Math, Array, Object, RegExp, isFinite, parseFloat,
    DoseCore: require('../vendor/dose-core.js'),
    BioCalculoCampo: require('../vendor/biocalc-campo-core.js')
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(
    ['_calcNum', '_calcDoseUnit', 'doseUnidades', 'doseUnidadeDeclarada', 'doseUnidadeDe', 'tratDoseForaDaBula']
      .map(n => pegaFn(srcApp, n)).join('\n'),
    ctx
  );
  const ref = { origem: 'bula', valor: 0.5, valorMax: 0.8, unidade: 'L/ha' };
  assert.equal(ctx.tratDoseForaDaBula({ dose: '0,6 kg/ha', doseRef: ref }, {}), true, 'kg/ha vs L/ha');
  assert.equal(ctx.tratDoseForaDaBula({ dose: '0,6 mL/L', doseRef: ref }, {}), true, 'mL/L vs L/ha');
  assert.equal(ctx.tratDoseForaDaBula({ dose: '0,6 % v/v', doseRef: ref }, {}), true, '% v/v vs L/ha');
  assert.equal(ctx.tratDoseForaDaBula({ dose: '0,6 L/ha', doseRef: ref }, {}), false, 'dentro da bula');
  assert.equal(ctx.tratDoseForaDaBula({ dose: '600 mL/ha', doseRef: ref }, {}), false, 'conversão válida');
});

/* ---------------- CP-08 ---------------- */
caso('CP-08: partesMistura e _seReceitaDoTexto preservam + em nomes cadastrados', () => {
  const BC = require('../vendor/biocalc-campo-core.js');
  assert.deepEqual(Array.from(BC.partesMistura('Score+')), ['Score+']);
  assert.deepEqual(Array.from(BC.partesMistura('Score+ + Silwet', ['Score+'])), ['Score+', 'Silwet']);
  assert.deepEqual(Array.from(BC.partesMistura('Azox + Cipro + Silwet', ['Azox + Cipro'])), ['Azox + Cipro', 'Silwet']);

  const ctx = {
    console, String, Number, Math, Array, Object, RegExp, isFinite,
    BioCalculoCampo: BC,
    itensLista: () => [{ id: 'i1', nome: 'Score+' }, { id: 'i2', nome: 'Azox + Cipro' }, { id: 'i3', nome: 'Silwet' }],
    itemPorId: id => ({ i1: { id: 'i1', nome: 'Score+' }, i2: { id: 'i2', nome: 'Azox + Cipro' } }[id] || null),
    _seCompUnidadeNormalizar: u => u
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(pegaFn(srcApp, '_seReceitaDoTexto'), ctx);

  const r1 = ctx._seReceitaDoTexto({ produto: 'Score+ + Silwet', dose: '0,5 L/ha + 0,1% v/v' }, { doseUnidade: 'L/ha' });
  assert.equal(r1.erro, undefined, r1.erro);
  assert.equal(r1.comps[0].ref, 'Score+');
  assert.equal(r1.comps[1].ref, 'Silwet');

  const r2 = ctx._seReceitaDoTexto({ produto: 'Azox + Cipro + Silwet', dose: '0,5 L/ha + 0,1% v/v' }, { doseUnidade: 'L/ha' });
  assert.equal(r2.erro, undefined, r2.erro);
  assert.equal(r2.comps[0].ref, 'Azox + Cipro');
  assert.equal(r2.comps[1].ref, 'Silwet');
});

/* ---------------- AA-05 ---------------- */
caso('AA-05: testemunha com adjuvante (0 + 0,5 L/ha) prepara o adjuvante', () => {
  const ctx = {
    console, String, Number, Math, Array, Object, RegExp, isFinite, parseFloat,
    BioCalculoCampo: require('../vendor/biocalc-campo-core.js'),
    itensLista: () => []
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(
    ['_calcNum', '_calcDoseUnit', 'doseUnidades', 'doseUnidadeDeclarada', 'doseUnidadeDe', '_tratSemAplicacao', 'calcMemoria']
      .map(n => pegaFn(srcApp, n)).join('\n'),
    ctx
  );
  const t = { id: 'T2', produto: 'Testemunha + Óleo', dose: '0 + 0,5 L/ha', testemunha: true };
  assert.equal(ctx._tratSemAplicacao(t), false, '_tratSemAplicacao deve ser false');
  assert.equal(ctx._tratSemAplicacao({ id: 'T1', produto: 'Testemunha', dose: '0', testemunha: true }), true);

  const mem = ctx.calcMemoria(
    { id: 's1', doseUnidade: 'L/ha', tratamentos: [t] },
    { volumeCaldaLHa: 200, parcelaComprimento: 10, parcelaLargura: 2, parcelas: 4, frascos: 1, volumeMortoMl: 0, capacidadeFrascoL: 5 }
  );
  assert.equal(mem.tratamentos[0].semPreparo, undefined, 'não pode marcar semPreparo');
  assert.equal(mem.tratamentos[0].erro, undefined, mem.tratamentos[0].erro);
  assert.equal(mem.tratamentos[0].liberado, true, 'deve liberar preparo do adjuvante');
  assert.equal(mem.tratamentos[0].componentes.length, 1);
  assert.equal(mem.tratamentos[0].componentes[0].nome, 'Óleo');
});

/* ---------------- AA-04 ---------------- */
caso('AA-04: _avGravaLocal chama _tcCarimba antes de gravar no localStorage', () => {
  const fn = pegaFn(srcApp, '_avGravaLocal');
  assert.ok(fn.indexOf('_tcCarimba()') > 0 && fn.indexOf('_tcCarimba()') < fn.indexOf('localStorage.setItem'),
    '_tcCarimba deve ser chamado antes de localStorage.setItem');
});

/* ---------------- SY-07 ---------------- */
caso('SY-07: writeReconciled limita lotes a 450 ops (abaixo de 500 do Firestore)', () => {
  const fbSrc = ler('firebase-sync.js');
  assert.ok(/V\.lotes\(todosOps\._pares,\s*450,\s*7500000\)/.test(fbSrc), 'maxOps deve ser 450');
  assert.ok(!/V\.lotes\(todosOps\._pares,\s*4000/.test(fbSrc), 'não deve usar 4000');
});

/* ---------------- SY-10 ---------------- */
caso('SY-10: _mergeAval em leitura dupla honra exclusão mais recente', () => {
  const ctx = { JSON, Object, Array, String, Number, Math, Date, isFinite, console };
  vm.createContext(ctx);
  vm.runInContext('var AV_AVALIADORES=["A","B"];', ctx);
  vm.runInContext(require('./_mescla_campos.cjs')(srcApp), ctx);
  ['_agoraTS', '_mergeCarimbo', '_mescla2', '_vivoTomb', '_mergeTombs', '_varsMapa', '_varsLista', '_celTs', '_celTsLeitor', '_mergeAval',
   'avDupla', 'avAvaliadores', 'avConsolidar', '_avNum', '_avCanon', '_avSoNumeros']
    .forEach(n => vm.runInContext(pegaFn(srcApp, n), ctx));

  const local = {
    _ts: 250, duplaLeitura: true, variaveis: ['v'], notas: {},
    notasMeta: { T1R1: { v: { ts: 250, leit: { A: 250 } } } },
    avaliadores: { A: { nome: 'A', _ts: 250, notas: {} }, B: { nome: 'B', _ts: 50, notas: {} } }
  };
  const cloud = {
    _ts: 300, duplaLeitura: true, variaveis: ['v'], notas: { T1R1: { v: '7' } },
    notasMeta: { T1R1: { v: { ts: 100, leit: { A: 100 } } } },
    avaliadores: { A: { nome: 'A', _ts: 300, notas: { T1R1: { v: '7' } } }, B: { nome: 'B', _ts: 50, notas: {} } }
  };
  const m = ctx._mergeAval(local, cloud);
  assert.equal((m.avaliadores.A.notas.T1R1 || {}).v, undefined, 'exclusão de A em 250 deve vencer valor em 100');
  assert.equal((m.notas.T1R1 || {}).v, undefined, 'nota consolidada não deve ressuscitar 7');
});

/* ---------------- SY-11 ---------------- */
caso('SY-11: trocarSessao limpa estado operacional de FB, timers e _perfisCache', async () => {
  const c = require('./state-harness.cjs').createContext();
  const fb = c.__testFB;
  let authCb;
  c.AGRACTA_FIREBASE_CONFIG = { apiKey: 'k', authDomain: 'd', projectId: 'p', appId: 'a' };
  c.firebase = { apps: [{}], app: () => ({}), auth: () => ({ onAuthStateChanged: fn => { authCb = fn; }, signOut: () => Promise.resolve() }), firestore: () => ({}) };
  fb.ready = true;
  fb.auth = { onAuthStateChanged: fn => { authCb = fn; }, signOut: () => Promise.resolve() };
  c.buildAuthGate = c.showAuthGate = c.hideAuthGate = c.cloudStart = c.authErr = c.authBusy = () => {};
  c.confirm = () => false;
  c.authInit();
  assert.equal(typeof authCb, 'function', 'onAuthStateChanged deve registrar callback');
  authCb({ uid: 'uAna', email: 'ana@x.com', displayName: 'Ana' });
  c._perfisCache = [{ email: 'ana@x.com', nome: 'Ana', active: true }];
  fb.ecoPausado = Date.now();
  fb.ecos = [Date.now()];
  fb.regravacoes = 3;
  fb.lacoCfg = { sig: 'data', n: 9, desde: Date.now() };
  fb.myWrites = { 'ana-w1': 1 };
  fb.retidos = [{ nome: 'Estudo Ana' }];
  fb.descartarAlheio = 'antigo@x.com';
  fb.descartarSeq = 5;
  await c.doLogout();
  assert.equal(fb.ecoPausado, 0);
  assert.equal(fb.ecos.length, 0);
  assert.equal(fb.regravacoes, 0);
  assert.equal(fb.lacoCfg, null);
  assert.deepEqual(Object.keys(fb.myWrites), []);
  assert.equal(fb.retidos.length, 0);
  assert.equal(fb.descartarAlheio, '');
  assert.equal(c._perfisCache.length, 0);
});

/* ---------------- MQ-05 ---------------- */
caso('MQ-05: cloudMerge mescla data[qid].solo chave-a-chave e une analises por id', () => {
  const c = require('./state-harness.cjs').createContext();
  const local = {
    data: {
      Q1: {
        _ts: 200,
        solo: { observado: { classe: 'Latossolo' }, analises: [{ id: 'a2', ts: 200, pH: 5.8 }] },
        estudos: []
      }
    }
  };
  const cloud = {
    data: {
      Q1: {
        _ts: 100,
        solo: { cartografico: { classe: 'Argissolo' }, analises: [{ id: 'a1', ts: 100, pH: 5.2 }] },
        estudos: []
      }
    }
  };
  const m = c.cloudMerge(local, cloud);
  assert.equal(m.data.Q1.solo.observado.classe, 'Latossolo');
  assert.equal(m.data.Q1.solo.cartografico.classe, 'Argissolo');
  const ids = Array.from(m.data.Q1.solo.analises.map(a => a.id)).sort();
  assert.deepEqual(ids, ['a1', 'a2']);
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
