/* SEGUNDA RODADA DO ANTIGRAVITY (5.9.5 · agente 1.2.8), conferida pelo
 * fluxo do app ou do agente, não por chamada interna solta.
 *
 * Rodar: node tests/test_qa2_antigravity.js
 */
'use strict';
const fs = require('fs');
let ok = 0, falhas = 0;
const S = t => console.log('\n' + t);
const ck = (cond, nome) => { if (cond) { ok++; console.log('  ok    ' + nome); } else { falhas++; console.log('  FALHA ' + nome); } };
const H = require('./state-harness.cjs');

S('QA-01. Correção de nota: recarregar com o motivo ainda aberto');
(function () {
  const store = { 'iracema-v7': '{}' };
  const c = H.createContext({ store });
  require('./papel-fixture.cjs')(c, 'supervisor');
  c.AvaliacaoCore = require('../vendor/avaliacao-core.js');
  c._avSyncInputs = function () {};
  const av = { id: 'A1', data: '2026-12-10', tipo: '', bbch: '', obs: '', variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: {}, notasMeta: {}, bruto: {}, notas: { T1R1: { Sev: '10' } }, _ts: 1000 };
  c.data = { Q1: { estudos: [{ id: 'S1', codigo: 'QA01', numRepeticoes: 1, desenho: 'dbc', tratamentos: [{ id: 'T1', testemunha: true }], aplicacoes: [], avaliacoes: [av] }] } };
  c.curV = 'Q1'; c.curSid = 'S1';
  let formAberto = null;
  c._formulario = function (o) { formAberto = o; }; /* o campo de motivo abre e fica esperando */
  c.openStudyEditAvaliacao('A1');
  c._avGrid.notas.T1R1.Sev = '15'; c._avTouchCell('T1R1', 'Sev'); c._avPersistNow();
  c.closeEventEdit();
  c.save();
  ck(!!formAberto && /Correção de nota/.test(formAberto.titulo), 'fechar pede o motivo da correção (10 → 15)');
  ck(JSON.parse(store['iracema-v7']).Q1.estudos[0].avaliacoes[0].notas.T1R1.Sev === '15', 'a nota 15 já está gravada no aparelho');
  /* recarrega a página com o campo de motivo aberto, sem responder */
  c._avPendMarcar(true); /* pagehide da recarga */
  const c2 = H.createContext({ store });
  require('./papel-fixture.cjs')(c2, 'supervisor');
  c2.AvaliacaoCore = require('../vendor/avaliacao-core.js');
  c2._avTrilhaRecuperar();
  const est = c2.data.Q1.estudos[0];
  const log = (est.audit || []).concat(est.auditLog || []).map(x => JSON.stringify(x)).join('\n');
  ck(est.avaliacoes[0].notas.T1R1.Sev === '15', 'depois de recarregar a nota 15 continua lá');
  ck(/10/.test(log) && /15/.test(log) && /motivo não informado/.test(log), 'e a trilha registra 10 → 15 com "motivo não informado" (obtido: ' + (log ? log.slice(0, 160) : 'nada na trilha') + ')');
})();
(function () {
  /* Confirmar o motivo: uma linha na trilha, com o motivo, e nada pendente que
     uma recarga registre de novo. Cancelar não existe (semCancelar). */
  const store = { 'iracema-v7': '{}' };
  const c = H.createContext({ store });
  require('./papel-fixture.cjs')(c, 'supervisor');
  c.AvaliacaoCore = require('../vendor/avaliacao-core.js');
  c._avSyncInputs = function () {};
  const av = { id: 'A1', data: '2026-12-10', tipo: '', bbch: '', obs: '', variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: {}, notasMeta: {}, bruto: {}, notas: { T1R1: { Sev: '10' } }, _ts: 1000 };
  c.data = { Q1: { estudos: [{ id: 'S1', codigo: 'QA01', numRepeticoes: 1, desenho: 'dbc', tratamentos: [{ id: 'T1', testemunha: true }], aplicacoes: [], avaliacoes: [av] }] } };
  c.curV = 'Q1'; c.curSid = 'S1';
  let form = null; c._formulario = function (o, cb) { form = { o, cb }; };
  c.openStudyEditAvaliacao('A1');
  c._avGrid.notas.T1R1.Sev = '15'; c._avTouchCell('T1R1', 'Sev'); c._avPersistNow();
  c.closeEventEdit();
  ck(form && form.o.semCancelar, 'o campo de motivo não tem Cancelar');
  form.cb({ m: 'erro de digitação' });
  const est = () => JSON.parse(store['iracema-v7']).Q1.estudos[0];
  const linhas = () => (est().audit || []).filter(x => /15/.test(JSON.stringify(x)));
  ck(linhas().length === 1 && linhas()[0].motivo === 'erro de digitação', 'confirmar: uma linha 10 → 15 com o motivo digitado');
  c._avPendMarcar(true);
  const c2 = H.createContext({ store }); require('./papel-fixture.cjs')(c2, 'supervisor'); c2.AvaliacaoCore = require('../vendor/avaliacao-core.js');
  ck(c2._avTrilhaRecuperar() === 0, 'recarregar depois do motivo não registra de novo');
})();
(function () {
  /* Falha de gravação: o aparelho sem espaço no momento do motivo. A correção
     não pode sumir da trilha quando a página recarregar. */
  const store = { 'iracema-v7': '{}' };
  const c = H.createContext({ store });
  require('./papel-fixture.cjs')(c, 'supervisor');
  c.AvaliacaoCore = require('../vendor/avaliacao-core.js');
  c._avSyncInputs = function () {};
  const av = { id: 'A1', data: '2026-12-10', tipo: '', bbch: '', obs: '', variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: {}, notasMeta: {}, bruto: {}, notas: { T1R1: { Sev: '10' } }, _ts: 1000 };
  c.data = { Q1: { estudos: [{ id: 'S1', codigo: 'QA01', numRepeticoes: 1, desenho: 'dbc', tratamentos: [{ id: 'T1', testemunha: true }], aplicacoes: [], avaliacoes: [av] }] } };
  c.curV = 'Q1'; c.curSid = 'S1';
  let form = null; c._formulario = function (o, cb) { form = { o, cb }; };
  c.openStudyEditAvaliacao('A1');
  c._avGrid.notas.T1R1.Sev = '15'; c._avTouchCell('T1R1', 'Sev'); c._avPersistNow();
  c.closeEventEdit();
  c.save(); /* a nota 15 já está no aparelho */
  const salvar = c.save;
  c.save = function () { c._agractaLocalSaveOk = false; }; /* localStorage cheio: nada gravado */
  form.cb({ m: 'erro de digitação' });
  c.save = salvar;
  c._avPendMarcar(true);
  const c2 = H.createContext({ store }); require('./papel-fixture.cjs')(c2, 'supervisor'); c2.AvaliacaoCore = require('../vendor/avaliacao-core.js');
  const n = c2._avTrilhaRecuperar();
  const est = c2.data.Q1.estudos[0];
  const log = (est.audit || []).map(x => JSON.stringify(x)).join('\n');
  ck(n === 1 && /10/.test(log) && /15/.test(log), 'falha ao gravar o motivo: a recarga ainda registra 10 → 15 na trilha (obtido: ' + n + ' linha(s))');
})();

S('QA-22. Coluna nova ou renomeada com o nome de outra, só mudando a caixa');
(function () {
  const store = { 'iracema-v7': '{}' };
  const c = H.createContext({ store });
  require('./papel-fixture.cjs')(c, 'supervisor');
  c.AvaliacaoCore = require('../vendor/avaliacao-core.js');
  c._avSyncInputs = function () {};
  const av = { id: 'A1', data: '2026-12-10', tipo: '', bbch: '', obs: '', variaveis: ['Severidade', 'Incidência'], tipos: { Severidade: 'pct', 'Incidência': 'pct' }, varcfg: {}, notasMeta: {}, bruto: {}, notas: {}, _ts: 1000 };
  c.data = { Q1: { estudos: [{ id: 'S1', codigo: 'QA22', numRepeticoes: 1, desenho: 'dbc', tratamentos: [{ id: 'T1', testemunha: true }], aplicacoes: [], avaliacoes: [av] }] } };
  c.curV = 'Q1'; c.curSid = 'S1';
  let toast = '';
  c._stxToast = function (t) { toast = t; };
  c.openStudyEditAvaliacao('A1');
  const campo = { value: ' severidade ', style: {}, focus() {} };
  const orig = c.document.getElementById;
  c.document.getElementById = function (id) { return id === 'avColNome' ? campo : orig(id); };
  c.avColConfirm('');
  ck(c._avGrid.variaveis.length === 2 && /Severidade/.test(toast), 'nova coluna "severidade" é recusada e aponta "Severidade" (obtido: ' + c._avGrid.variaveis.join(', ') + ' · ' + toast + ')');
  toast = '';
  c.avRenameCol('Incidência', 'severidade');
  ck(c._avGrid.variaveis.indexOf('severidade') < 0 && /existe/.test(toast), 'renomear Incidência para "severidade" é recusado (obtido: ' + c._avGrid.variaveis.join(', ') + ')');
})();

S('QA-02. Agente: duas baixas ao mesmo tempo (ambiente falso, sem banco)');
const qa02 = (async function () {
  const path = require('path');
  const { carregar } = require('../mcp/app-agracta.cjs');
  const { criarEscrita } = require('../mcp/escrita.cjs');
  const { criarAgracta } = require('../mcp/agracta.cjs');
  const app = carregar();
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const estudo = (id, cod, item, lote) => ({ id, codigo: cod, cultura: 'Soja', dataInicio: '2026-12-08', numRepeticoes: 4, desenho: 'dbc', doseUnidade: 'L/ha',
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'Produto ' + item, dose: '0,5', loteRef: { itemId: item, loteId: lote } }],
    aplicacoes: [{ id: 'ap-' + id, data: '2026-12-08', hora: '08:00', memoriaCalculo: { tratamentos: [{ id: 'T2', liberado: true, componentes: [{ id: 'c1', nome: 'Produto ' + item, total: 3, unidade: 'mL' }] }] } }], avaliacoes: [] });
  /* QA-07: o lote de B venceu antes da aplicação (08/12); o de A não. */
  const item = (id, lote) => ({ id, nome: 'Produto ' + id, unidade: 'mL', lotes: [{ id: lote, codigo: 'LOTE-' + id, unidade: 'mL', situacao: 'ativo', validade: id === 'iB' ? '2026-12-05' : '2027-06-30',
    eventos: [{ id: 'e0', tipo: 'entrada', quantidade: 100, unidade: 'mL', em: '2026-12-01' }] }] });
  const estado = { data: { q1: { cultura: 'Soja', estudos: [estudo('s-a', 'BAIXA-A', 'iA', 'lA'), estudo('s-b', 'BAIXA-B', 'iB', 'lB')] } },
    qlocal: { q1: 'l1' }, qlocalts: {}, qnome: { q1: 'V3' }, qnomets: {}, locais: { l1: { nome: 'Vitrine' } }, locaists: { l1: 1 },
    itens: { iA: item('iA', 'lA'), iB: item('iB', 'lB') }, itensts: { iA: 1, iB: 1 } };
  const flat = app.AgractaFirebase.splitState(clone(estado));
  const docs = (col) => Object.keys(flat[col] || {}).map((id) => Object.assign(clone(flat[col][id]), { _nome: id, _atualizado: 't-' + id }));
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const gravados = {};
  const fb = { comCache: async (k, f) => f(),
    cadastro: async (s) => { await espera(s.email === 'a@exemplo.com' ? 40 : 100); return { nome: s.email }; },
    listar: async (s, col) => { await espera(s.email === 'a@exemplo.com' ? 1 : 10); return docs(col); },
    consultar: async (s, col, where) => docs(col).filter((d) => where.every(([c, op, v]) => op === 'EQUAL' ? d[c] === v
      : op === 'GREATER_THAN_OR_EQUAL' ? d[c] != null && d[c] >= v : op === 'LESS_THAN' ? d[c] != null && d[c] < v : true)),
    gravar: async (s, prep) => { const p = await prep({ rev: 2, revAnterior: 1 }); gravados[s.email] = p.docs; return { rev: 2 }; } };
  const esc = criarEscrita({ fb, app, interno: criarAgracta({ fb, app }).interno, agora: () => Date.now(), fetch: async () => ({ ok: false, json: async () => ({}) }) });
  const sa = { email: 'a@exemplo.com', escrita: true }, sb = { email: 'b@exemplo.com', escrita: true };
  const pa = await esc.baixarEstoque(sa, { estudo: 'BAIXA-A', aplicacao: '1' });
  const pb = await esc.baixarEstoque(sb, { estudo: 'BAIXA-B', aplicacao: '1' });
  ck(pa.baixas[0].lote === 'LOTE-iA' && pb.baixas[0].lote === 'LOTE-iB', 'prévias separadas: A baixa do LOTE-iA, B do LOTE-iB');
  ck(pb.baixas[0].validade === '2026-12-05' && /vencido/i.test(pb.baixas[0].aviso || '') && (pb.lotesVencidos || []).indexOf('LOTE-iB') >= 0,
    'QA-07: a prévia de B diz validade 05/12 e lote vencido na aplicação (obtido: ' + JSON.stringify({ v: pb.baixas[0].validade, a: pb.baixas[0].aviso }) + ')');
  ck(!pa.baixas[0].aviso && !pa.lotesVencidos, 'QA-07: a prévia de A (lote dentro da validade) não traz aviso (obtido: ' + JSON.stringify(pa.baixas[0]) + ')');
  await Promise.all([
    esc.baixarEstoque(sa, { estudo: 'BAIXA-A', aplicacao: '1', confirmar: true, conferencia: pa.conferencia }),
    esc.baixarEstoque(sb, { estudo: 'BAIXA-B', aplicacao: '1', confirmar: true, conferencia: pb.conferencia })]);
  ['a@exemplo.com','b@exemplo.com'].forEach((e) => console.log('    ' + e + ': ' + (gravados[e] || []).map((d) => d.colecao + (JSON.stringify(d.dados).indexOf('Baixa em lote') >= 0 ? '(trilha da baixa)' : '') + (JSON.stringify(d.dados).match(/LOTE-i[AB]/g) || []).join('+')).join(', ')));
  const itensDe = (e) => (gravados[e] || []).filter((d) => d.colecao === 'itens').map((d) => JSON.stringify(d.dados));
  const ia = itensDe('a@exemplo.com'), ib = itensDe('b@exemplo.com');
  const consumo = (arr, lote) => arr.some((x) => x.indexOf('LOTE-' + lote) >= 0 && /"tipo":"consumo"/.test(x.slice(x.indexOf('LOTE-' + lote))) && /"tipo":"consumo"/.test(x));
  ck(ia.length === 1 && consumo(ia, 'iA') && ia[0].indexOf('LOTE-iB') < 0, 'a gravação de A leva só o item de A, com o consumo (obtido: ' + ia.length + ' item(ns)' + (ia.some((x) => x.indexOf('LOTE-iB') >= 0) ? ', com o de B' : '') + ')');
  ck(ib.length === 1 && consumo(ib, 'iB') && ib[0].indexOf('LOTE-iA') < 0, 'a gravação de B leva só o item de B, com o consumo (obtido: ' + ib.length + ' item(ns)' + (ib.some((x) => x.indexOf('LOTE-iA') >= 0) ? ', com o de A' : '') + ')');
  ck(app.ITENS == null || (!app.ITENS.iA && !app.ITENS.iB), 'nenhum banco de itens fica na caixa depois das duas');
})().catch((e) => { falhas++; console.log('  FALHA QA-02 lançou: ' + (e && e.message)); });

S('QA-03. Protocolo aprovado: unidade da dose e volume pela calculadora');
(function () {
  ['unidade', 'volume'].forEach(function (qual) {
    const store = { 'iracema-v7': '{}' };
    const c = H.createContext({ store });
    require('./papel-fixture.cjs')(c, 'diretor'); /* emendar protocolo aprovado é do diretor de estudo */
    c.ProtocoloVivoCore = c.window.ProtocoloVivoCore || require('../vendor/protocolo-vivo-core.js');
    const st = { id: 'S1', codigo: 'QA03', numRepeticoes: 4, desenho: 'dbc', doseUnidade: 'L/ha', protocolo: { volumeCalda: '150 a 200 L/ha', volumeCaldaLHa: 150 },
      tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'Produto X', dose: '0,5' }], aplicacoes: [], avaliacoes: [], _ts: 1000 };
    st.protocoloVivo = c.ProtocoloVivoCore.aprovar(st, { por: 'sup@exemplo.com', nome: 'Supervisor' });
    c.data = { Q1: { estudos: [st] } };
    c._calcSel = { qid: 'Q1', sid: 'S1' };
    c.prompt = () => 'unidade corrigida no protocolo assinado'; /* o motivo da emenda, pelo campo do app */
    if (qual === 'unidade') c.calcConfirmarUnidadeDose('mL/ha'); else c.calcConfirmarVolume('200');
    const mem = c.data.Q1.estudos[0];
    const gravado = JSON.parse(store['iracema-v7'] || '{}');
    const g = gravado.Q1 && gravado.Q1.estudos && gravado.Q1.estudos[0];
    const val = (x) => qual === 'unidade' ? x && x.doseUnidade : x && x.protocolo && x.protocolo.volumeCaldaLHa;
    const esperado = qual === 'unidade' ? 'mL/ha' : 200;
    ck(val(mem) === esperado && (mem.emendas || []).length === 1, qual + ': com o motivo, a emenda 1 entra no estudo (obtido: ' + val(mem) + ', emendas ' + (mem.emendas || []).length + ')');
    ck(mem._ts > 1000, qual + ': o estudo ganha carimbo novo, senão a mescla devolve a versão sem a emenda (obtido: _ts ' + mem._ts + ')');
    ck(val(g) === esperado && g && (g.emendas || []).length === 1, qual + ': e fica gravado no aparelho (obtido: ' + val(g) + ')');
  });
})();

S('QA-06. Padrão positivo criado pelo agente (criar_estudo, ambiente falso)');
const qa06 = (async function () {
  const { carregar } = require('../mcp/app-agracta.cjs');
  const { criarEscrita } = require('../mcp/escrita.cjs');
  const { criarAgracta } = require('../mcp/agracta.cjs');
  const app = carregar();
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const estado = { data: { q1: { cultura: 'Soja', estudos: [] } }, qlocal: { q1: 'l1' }, qlocalts: {}, qnome: { q1: 'V3' }, qnomets: {},
    locais: { l1: { nome: 'Vitrine' } }, locaists: { l1: 1 } };
  const flat = app.AgractaFirebase.splitState(clone(estado));
  const docs = (col) => Object.keys(flat[col] || {}).map((id) => Object.assign(clone(flat[col][id]), { _nome: id, _atualizado: 't-' + id }));
  let gravado = null;
  const fb = { comCache: async (k, f) => f(), cadastro: async () => ({ nome: 'Teste' }), listar: async (s, col) => docs(col),
    consultar: async (s, col, where) => docs(col).filter((d) => where.every(([c, op, v]) => op === 'EQUAL' ? d[c] === v : true)),
    gravar: async (s, prep) => { const p = await prep({ rev: 2, revAnterior: 1 }); gravado = p.docs; return { rev: 2 }; } };
  const esc = criarEscrita({ fb, app, interno: criarAgracta({ fb, app }).interno, agora: () => Date.now(), fetch: async () => ({ ok: false, json: async () => ({}) }) });
  const sessao = { email: 't@exemplo.com', escrita: true };
  const pedido = { quadra: 'V3', codigo: 'QA06', cultura: 'Soja', repeticoes: 4, doseUnidade: 'L/ha',
    tratamentos: [{ produto: 'Testemunha', papel: 'testemunha' }, { produto: 'Produto A', dose: '0,3' }, { produto: 'Produto A', dose: '0,5' },
      { produto: 'Produto A', dose: '0,7' }, { produto: 'Padrão Z', papel: 'positivo' }],
    tamanhoParcela: { comprimento: 5, largura: 3 }, variaveis: [{ nome: 'Severidade (%)', tipo: 'pct' }] };
  const p = await esc.criarEstudo(sessao, pedido);
  ck(p.previa && !(p.avisos || []).some((x) => /T5 sem dose/.test(x)), 'padrão positivo sem dose não é cobrado (dose só no experimental)');
  await esc.criarEstudo(sessao, Object.assign({}, pedido, { confirmar: true, conferencia: p.conferencia }));
  const dEst = (gravado || []).find((d) => d.colecao === 'estudos');
  const fl = { locais: {}, quadras: {}, estudos_arquivo: {}, estudos: {}, aplicacoes: {}, avaliacoes: {}, lancamentos: {}, notas_campo: {}, randomizacoes: {}, itens: {}, equipamentos: {}, tarefas: {}, config: {}, media: {} };
  (gravado || []).forEach((d) => { fl[d.colecao] = fl[d.colecao] || {}; fl[d.colecao][d.id] = d.dados; });
  let st = null;
  try { const s2 = app.AgractaFirebase.buildState(fl, {}); st = Object.values(s2.data || {}).map((q) => (q.estudos || [])[0]).find(Boolean); } catch (e) { st = dEst && dEst.dados; }
  st = st || (dEst && dEst.dados);
  st = app.normalizeStudy(st);
  const t5 = st.tratamentos[4];
  ck(t5.papelControle === 'positivo', 'o app lê o T5 como padrão positivo (obtido: ' + t5.papelControle + ')');
  ck(app.studyTestemunha(st) === 'T1', 'a base do % de controle é o T1, não o padrão (obtido: ' + app.studyTestemunha(st) + ')');
  ck(!/test/i.test(app.papelControleCurto(t5)), 'o rótulo do T5 não diz testemunha (obtido: ' + app.papelControleCurto(t5) + ')');
  ck((app._parseParcelaDim(st.protocolo.tamanhoParcela) || {}).comprimento === 5, 'parcela 5 × 3 m como o app lê (maior = comprimento)');
  /* série de doses: T5 entra na ANOVA (variável em %) */
  st.avaliacoes = [{ id: 'a1', data: '2026-12-08', variaveis: ['Severidade (%)'], tipos: { 'Severidade (%)': 'pct' }, varcfg: {}, notas: {} }];
  st.tratamentos.forEach((t, i) => { for (let r = 1; r <= 4; r++) st.avaliacoes[0].notas[t.id + 'R' + r] = { 'Severidade (%)': String(40 - i * 6 + r) }; });
  app.data = { q1: { cultura: 'Soja', estudos: [st] } }; app.QLOCAL = { q1: 'l1' }; app.LOCAIS = { l1: { nome: 'Vitrine' } };
  const aoa = app._bioestatJobAoa('q1', st, st.avaliacoes[0], 'Severidade (%)');
  ck(aoa.some((l) => l[7] === 'T5'), 'na série de doses o T5 entra na tabela da ANOVA (variável em %)');
  const dup = await esc.criarEstudo(sessao, Object.assign({}, pedido, { codigo: 'QA06B', variaveis: [{ nome: 'Severidade', tipo: 'pct' }, { nome: 'severidade', tipo: 'pct' }] })).then(() => 'aceitou', (e) => 'recusou: ' + e.message);
  ck(/^recusou/.test(dup), 'variável repetida só na caixa (Severidade / severidade) é recusada (obtido: ' + dup + ')');
})().catch((e) => { falhas++; console.log('  FALHA QA-06 lançou: ' + (e && e.stack || e)); });

Promise.all([qa02, qa06]).then(() => { console.log('\n' + ok + ' ok, ' + falhas + ' falha(s)'); process.exit(falhas ? 1 : 0); });
