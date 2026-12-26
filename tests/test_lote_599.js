/* LOTE 5.9.9 (agente 1.2.11): achados da rodada de confirmação na 5.9.8 (23/12),
 * conferidos pelo fluxo do app e do agente.
 *   F1  nova_avaliacao do agente aceitava "Severidade (%)" e "severidade  (%)".
 *   O1  emenda do VAL-2026-01: "Tratamento T1 alterado: T1 → T1" e selo da
 *       aprovação dizendo "conteúdo alterado" depois de qualquer emenda.
 *   O2  avaliação marcada Prévia deixava de ser prévia em silêncio quando a
 *       1ª aplicação era registrada com data anterior a ela; a hora escondia o DAA.
 *   O3  o eixo do gráfico dizia "14 DAA" e a lista "7 DAA (APL 2)".
 *
 * Rodar: node tests/test_lote_599.js
 */
'use strict';
process.chdir(require('path').join(__dirname, '..'));
const vm = require('vm');
let ok = 0, falhas = 0;
const S = t => console.log('\n' + t);
const ck = (cond, nome) => { if (cond) { ok++; console.log('  ok    ' + nome); } else { falhas++; console.log('  FALHA ' + nome); } };
const H = require('./state-harness.cjs');
const clone = (x) => JSON.parse(JSON.stringify(x));

/* Agente com banco falso (mesmo arnês do QA-02/QA-06). */
function agente(estudos) {
  const { carregar } = require('../mcp/app-agracta.cjs');
  const { criarEscrita } = require('../mcp/escrita.cjs');
  const { criarAgracta } = require('../mcp/agracta.cjs');
  const app = carregar();
  const estado = { data: { q1: { cultura: 'Soja', estudos } }, qlocal: { q1: 'l1' }, qlocalts: {}, qnome: { q1: 'V2' }, qnomets: {},
    locais: { l1: { nome: 'Vitrine' } }, locaists: { l1: 1 } };
  const flat = app.AgractaFirebase.splitState(clone(estado));
  const docs = (col) => Object.keys(flat[col] || {}).map((id) => Object.assign(clone(flat[col][id]), { _nome: id, _atualizado: 't-' + id }));
  const g = { docs: null };
  const fb = { comCache: async (k, f) => f(), cadastro: async () => ({ nome: 'Teste' }), listar: async (s, col) => docs(col),
    consultar: async (s, col, where) => docs(col).filter((d) => where.every(([c, op, v]) => op === 'EQUAL' ? d[c] === v
      : op === 'GREATER_THAN_OR_EQUAL' ? d[c] != null && d[c] >= v : op === 'LESS_THAN' ? d[c] != null && d[c] < v : true)),
    gravar: async (s, prep) => { const p = await prep({ rev: 2, revAnterior: 1 }); g.docs = p.docs; return { rev: 2 }; } };
  const esc = criarEscrita({ fb, app, interno: criarAgracta({ fb, app }).interno, agora: () => Date.now(), fetch: async () => ({ ok: false, json: async () => ({}) }) });
  return { esc, g, sessao: { email: 't@exemplo.com', escrita: true } };
}
const erroDe = async (p) => { try { await p; return ''; } catch (e) { return String(e && e.message || e); } };

S('F1. Agente: nova_avaliacao com nome de variável repetido');
const f1 = (async function () {
  const est = { id: 's-f1', codigo: 'F1-599', cultura: 'Soja', numRepeticoes: 2, desenho: 'dbc', dataInicio: '2026-12-01',
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'A', dose: '1' }], aplicacoes: [],
    avaliacoes: [{ id: 'av1', data: '2026-12-01', tipo: 'Prévia', variaveis: ['Severidade (%)'], tipos: { 'Severidade (%)': 'pct' }, notas: {} }] };
  const { esc, sessao } = agente([est]);
  const e1 = await erroDe(esc.novaAvaliacao(sessao, { estudo: 'F1-599', data: '2026-12-05', variaveis: ['Desfolha (%)', 'desfolha  (%)'] }));
  ck(/repetida/i.test(e1), 'duas pedidas que só diferem na caixa e no espaço são recusadas (obtido: ' + (e1 || 'aceitou') + ')');
  const e2 = await erroDe(esc.novaAvaliacao(sessao, { estudo: 'F1-599', data: '2026-12-05', variaveis: ['severidade  (%)'] }));
  ck(/já tem a variável "Severidade \(%\)"/.test(e2), 'parecida com a do estudo: recusa e diz o nome a usar (obtido: ' + (e2 || 'aceitou') + ')');
  const e3 = await erroDe(esc.novaAvaliacao(sessao, { estudo: 'F1-599', data: '2026-12-05', variaveis: ['Severídade (%)'] }));
  ck(/já tem a variável/.test(e3), 'acento a mais também conta como o mesmo nome (obtido: ' + (e3 || 'aceitou') + ')');
  const p = await esc.novaAvaliacao(sessao, { estudo: 'F1-599', data: '2026-12-05', variaveis: ['Severidade (%)', 'Desfolha (%)'] });
  ck(p && p.previa && !/repetid/i.test(JSON.stringify(p)), 'nome igual ao do estudo e um novo: prévia normal');
})().catch((e) => { falhas++; console.log('  FALHA F1 lançou: ' + (e && e.stack)); });

S('O1. Emenda: tratamento "alterado" sem diferença e selo da aprovação');
(function () {
  const PV = require('../vendor/protocolo-vivo-core.js');
  const A = require('../vendor/assinatura-core.js');
  const antes = { numRepeticoes: 4, tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'Produto VAL A', dose: '0,5' }] };
  /* O editor grava "" em campo não preenchido e false na caixa desmarcada. */
  const depois = clone(antes); depois.numRepeticoes = 5;
  depois.tratamentos.forEach((t) => { t.obs = ''; t.descricao = ''; t.aplicacao = { metodo: '' }; });
  depois.tratamentos[1].testemunha = false;
  const dif = PV.diferencas(PV.retrato(antes), PV.retrato(depois));
  ck(dif.length === 1 && dif[0].campo === 'numRepeticoes', 'repetições 4 → 5 com campos em branco do editor: só "Repetições" na emenda (obtido: ' + dif.map(PV.textoDiferenca).join(' | ') + ')');
  const mud = clone(antes); mud.tratamentos[1].doseUnidade = 'mL/ha';
  const d2 = PV.diferencas(PV.retrato(antes), PV.retrato(mud));
  ck(d2.length === 1 && /T2 alterado \(unidade da dose\)/.test(d2[0].rotulo) && /mL\/ha/.test(d2[0].para), 'mudança fora do resumo diz o campo: ' + (d2[0] ? PV.textoDiferenca(d2[0]) : '—'));
  /* Emenda gravada antes (como a do VAL-2026-01): a tela refaz a linha. */
  const em = { mudancas: [{ campo: 'tratamentos', rotulo: 'Tratamento T1 alterado', de: 'T1 (Testemunha) [testemunha]', para: 'T1 (Testemunha) [testemunha]' }],
    retratoAnterior: { tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }] } };
  const leg = PV.mudancasLegiveis(em, { tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true, obs: '' }] });
  ck(/sem mudança de conteúdo/.test(leg[0].rotulo) && /em branco: observação/.test(leg[0].para), 'emenda antiga: "' + PV.textoDiferenca(leg[0]) + '"');
  /* Selo: aprovar, assinar, emendar; a assinatura confere com o que foi aprovado. */
  const s = clone(antes);
  s.protocoloVivo = PV.aprovar(s, { por: 'a@x.com', nome: 'Técnico A', em: '2026-12-23T03:03:00.000Z' });
  s.protocoloVivo.assinatura = A.assinar('protocolo.aprovado', A.conteudoProtocolo(s.protocoloVivo), { por: 'a@x.com', nome: 'Técnico A' });
  const s2 = clone(s); s2.numRepeticoes = 5;
  PV.emendar(s, s2, 'teste', { por: 'a@x.com', nome: 'Técnico A' });
  ck(s2.protocoloVivo.versao === 2, 'a emenda leva à versão 2');
  ck(!A.conferir(s2.protocoloVivo.assinatura, A.conteudoProtocolo(s2.protocoloVivo)).ok, 'antes: a v1 assinada contra o retrato da v2 não conferia (era o alarme falso)');
  ck(A.conferir(s2.protocoloVivo.assinatura, PV.conteudoAprovado(s2)).ok, 'agora: a assinatura confere com o retrato aprovado (v1, guardado na 1ª emenda)');
  const s3 = clone(s2); s3.emendas[0].retratoAnterior.numRepeticoes = 3;
  ck(!A.conferir(s3.protocoloVivo.assinatura, PV.conteudoAprovado(s3)).ok, 'retrato aprovado mexido depois: o selo continua acusando');
  const c = H.createContext(); require('./papel-fixture.cjs')(c, 'supervisor');
  c.ProtocoloVivoCore = PV; c.AssinaturaCore = A;
  const html = c.protocoloVivoHtml('Q1', 'S1', Object.assign(s2, { id: 'S1', codigo: 'VAL' }));
  ck(/Assinatura eletrônica/.test(html) && !/Conteúdo alterado/.test(html), 'tela do protocolo v2: selo ✓, sem "conteúdo alterado"');
  ck(/Aprovação assinada na versão 1/.test(html), 'e diz que a assinatura é da versão 1');
})();

S('O2. Prévia que deixa de ser prévia (app e agente) e DAA no rótulo');
(function () {
  const c = H.createContext();
  require('./papel-fixture.cjs')(c, 'supervisor');
  c.AvaliacaoCore = require('../vendor/avaliacao-core.js');
  const els = { aeData: { value: '2026-12-10' }, aeHora: { value: '08:50' }, aeObs: { value: '' }, aeBBCH: { value: '' }, eePnl: { innerHTML: '' }, eeOvl: { classList: { add() {}, remove() {} } } };
  const origDoc = c.document;
  c.document = new Proxy({}, { get(t, k) { if (k === 'getElementById') return (id) => els[id] || null; if (k === 'querySelector') return () => null; if (k === 'querySelectorAll') return () => []; return origDoc[k]; } });
  const avisos = []; c.confirm = (m) => { avisos.push(String(m)); return true; };
  c.todayISO = () => '2026-12-10';
  c.openStudyDetail = function () {}; c.closeEventEdit = function () {};
  vm.runInContext(`
var st=normalizeStudy({id:'E1',codigo:'MCP',numRepeticoes:2,dataInicio:'2026-12-12',tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'A',dose:'1 L/ha'}],
  aplicacoes:[],avaliacoes:[{id:'av1',data:'2026-12-11',hora:'17:30',tipo:'Prévia',variaveis:['Sev'],tipos:{Sev:'pct'},notas:{T1R1:{Sev:'1'}}}]});
data={Q1:{estudos:[st]}}; curV='Q1'; curSid='E1'; editingAplId='__new__'; draftAp={id:'apX',data:'',bbch:'',obs:''};`, c);
  ck(c._avEhPrevia(c.data.Q1.estudos[0], c.data.Q1.estudos[0].avaliacoes[0]), 'sem aplicação, a marcada Prévia é prévia');
  try { c.saveAplicacao(); } catch (e) { /* redesenho fora do arnês */ }
  const est = c.data.Q1.estudos[0];
  ck(avisos.some((m) => /deixa de ser prévia/.test(m) && /11\/12\/2026 17:30/.test(m)), 'registrar a APL de 10/12 avisa que a Prévia de 11/12 deixa de ser prévia (avisos: ' + avisos.map((m) => m.slice(0, 70)).join(' | ') + ')');
  const linha = (est.audit || []).concat(est.auditLog || []).map((x) => JSON.stringify(x)).find((x) => /deixou de ser prévia/.test(x));
  ck(!!linha, 'e deixa a linha na trilha');
  ck(!c._avEhPrevia(est, est.avaliacoes[0]), 'depois da aplicação ela conta como avaliação após aplicação');
  ck(c.avRotuloMomento(est, est.avaliacoes[0]) === '1 DAA', 'rótulo: "1 DAA" (obtido: ' + c.avRotuloMomento(est, est.avaliacoes[0]) + ')');
  const pv = { id: 'av0', data: '2026-12-09', tipo: 'Prévia', variaveis: ['Sev'], notas: {} };
  ck(c.avRotuloMomento(est, pv) === 'Prévia (09/12)', 'a prévia de verdade: "Prévia (09/12)", não "-1 DAA" (obtido: ' + c.avRotuloMomento(est, pv) + ')');
})();
const o2a = (async function () {
  const est = { id: 's-o2', codigo: 'O2-599', cultura: 'Soja', numRepeticoes: 2, desenho: 'dbc', dataInicio: '2026-12-12',
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'A', dose: '1' }], aplicacoes: [],
    avaliacoes: [{ id: 'av1', data: '2026-12-11', hora: '17:30', tipo: 'Prévia', variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: { T1R1: { Sev: '1' } } }] };
  const { esc, sessao } = agente([est]);
  const p = await esc.registrarAplicacao(sessao, { estudo: 'O2-599', data: '2026-12-10', hora: '08:50', motivo: 'registro tardio de teste' });
  ck(p && p.previa && p.deixaDeSerPrevia && p.deixaDeSerPrevia.avaliacoes.indexOf('2026-12-11') >= 0, 'agente: a prévia de registrar_aplicacao traz deixaDeSerPrevia (obtido: ' + JSON.stringify(p && p.deixaDeSerPrevia) + ')');
})().catch((e) => { falhas++; console.log('  FALHA O2 agente lançou: ' + (e && e.stack)); });

S('O3. Rótulo único: lista e eixo do gráfico');
(function () {
  const c = H.createContext();
  const st = c.normalizeStudy({ id: 'D1', codigo: 'DEMO', numRepeticoes: 1, dataInicio: '2026-12-04',
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'A', dose: '1' }],
    aplicacoes: [{ id: 'a1', data: '2026-12-04' }, { id: 'a2', data: '2026-12-11' }],
    avaliacoes: [{ id: 'v1', data: '2026-12-11', momento: { valor: 7, unidade: 'DAT' }, variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: { T1R1: { Sev: '10' }, T2R1: { Sev: '5' } } },
      { id: 'v2', data: '2026-12-18', momento: { valor: 7, unidade: 'DAT' }, variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: { T1R1: { Sev: '20' }, T2R1: { Sev: '6' } } }] });
  ck(c.avRotuloMomento(st, st.avaliacoes[1]) === '7 DAA (APL 2)', 'lista/painel: "7 DAA (APL 2)" (obtido: ' + c.avRotuloMomento(st, st.avaliacoes[1]) + ')');
  ck(c.avRotuloMomento(st, st.avaliacoes[0]) === '7 DAA', 'a da APL 1 fica "7 DAA"');
  const svg = c._progressSvg(st, 'Sev', st.avaliacoes, 'T1', st.tratamentos);
  ck(/>7 DAA \(APL 2\)<\/text>/.test(svg) && !/>14 DAA</.test(svg), 'eixo do gráfico termina em "7 DAA (APL 2)", não "14 DAA"');
})();

Promise.all([f1, o2a]).then(() => {
  console.log('\n' + ok + ' ok, ' + falhas + ' falha(s)');
  process.exit(falhas ? 1 : 0);
});
