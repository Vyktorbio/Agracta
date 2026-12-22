/* Rodada de uso de 22/12/2026: o que gravava errado na nuvem.
 *
 *  1. Produto do banco de itens com " + " no nome (formulado "Azoxistrobina +
 *     Ciproconazol SC") era partido em dois componentes; o segundo ficava sem
 *     dose, o tratamento saía "não prepare" e o lote não era baixado.
 *  2. Tratamento com lote vinculado e preparo recusado na memória: o cartão da
 *     aplicação não dizia que a baixa não saiu.
 *  3. Agente MCP gravava o estudo com order 0 (a caixa remonta só aquele estudo),
 *     trocando a ordem da quadra; cada aparelho aberto regravava a ordem certa
 *     (eco) até parar com "regravando sem parar".
 *
 * Rodar: node tests/test_rodada_2212.js
 */
'use strict';
process.env.TZ = 'America/Sao_Paulo';
const assert = require('assert');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
let n = 0;
function ok(c, nome) { assert.ok(c, nome); n++; console.log('  ok   ' + nome); }

/* ---------- 1. produto do banco é um produto só ---------- */
global.window = global;
require(path.join(RAIZ, 'vendor/biocalc-campo-core.js'));
const BC = global.BioCalculoCampo;
const NOME = 'Azoxistrobina + Ciproconazol SC Albaugh 02';
const livre = BC.parseComponents(NOME, '300 mL/ha', 'L/ha');
ok(livre.problems.length > 0 && livre.components.length === 1, 'texto livre com "+" e uma dose continua recusado (sem adivinhar)');
const doBanco = BC.parseComponents(NOME, '300 mL/ha', 'L/ha', { umProduto: true });
ok(doBanco.problems.length === 0, 'item do banco: sem aviso de mistura');
ok(doBanco.components.length === 1 && doBanco.components[0].nome === NOME, 'item do banco: um componente com o nome inteiro');
ok(doBanco.components[0].valor === 300 && doBanco.components[0].unidade === 'mL/ha', 'item do banco: dose 300 mL/ha');
const mistura = BC.parseComponents('Sankari + Silwet', '1,5 L + 0,033%', 'L/ha', { umProduto: true });
ok(mistura.components.length === 2, 'duas doses continuam sendo mistura, mesmo com item');
const res = BC.calculateMixture({ components: doBanco.components, carrier: 'Água', sprayVolume: 200, plotLength: 5, plotWidth: 3, numPlots: 4, numBottles: 1, deadVolumeMl: 0, bottleCapacity: 0 });
ok(Math.abs(res.components[0].total - 1.8) < 1e-9, 'preparo de 4 parcelas 5x3 m a 300 mL/ha = 1,8 mL');

/* ---------- 2. preparo recusado com lote vinculado é dito ---------- */
require(path.join(RAIZ, 'vendor/consumo-core.js'));
const C = global.ConsumoCore;
const plano = C.planejar({
  memoria: { tratamentos: [
    { id: 'T2', liberado: true, componentes: [{ nome: 'A', total: 3, unidade: 'mL' }] },
    { id: 'T3', liberado: false, produto: NOME, avisos: ['Sem dose ao lado: "Ciproconazol".'] }] },
  tratamentos: [{ id: 'T2', loteRef: { itemId: 'i1', loteId: 'l1' }, componentes: [] },
                { id: 'T3', loteRef: { itemId: 'i2', loteId: 'l2' }, componentes: [] }],
  lotes: { l1: { id: 'l1', codigo: 'L1', unidade: 'mL', saldo: 100 }, l2: { id: 'l2', codigo: 'L2', unidade: 'mL', saldo: 100 } },
  data: '2026-12-08', jaRegistrados: [] });
ok(plano.baixas.length === 1 && plano.baixas[0].tratamentoId === 'T2', 'só o liberado baixa');
ok(plano.recusas.length === 0, 'preparo recusado não é recusa de lote');
ok(plano.semPreparo.length === 1 && /T3/.test(plano.semPreparo[0].motivo) && /Nada foi baixado/.test(plano.semPreparo[0].motivo), 'o T3 sai em semPreparo, com motivo');
const fonteMem = require('fs').readFileSync(path.join(RAIZ, 'modulos/aplicacao-memoria.js'), 'utf8');
ok(/plano\.recusas\.concat\(erros, plano\.semPreparo/.test(fonteMem), 'o cartão da aplicação mostra o semPreparo junto das recusas');

/* ---------- 3. agente MCP guarda a ordem do estudo na quadra ---------- */
delete global.window; delete global.BioCalculoCampo; delete global.ConsumoCore;
const { carregar } = require(path.join(RAIZ, 'mcp/app-agracta.cjs'));
const { criarEscrita } = require(path.join(RAIZ, 'mcp/escrita.cjs'));
const { criarAgracta } = require(path.join(RAIZ, 'mcp/agracta.cjs'));
const app = carregar();
const clone = (x) => JSON.parse(JSON.stringify(x));
const VAR = 'Severidade (%)';
const alvo = { id: 's-alvo', codigo: 'ALVO-01', cultura: 'Soja', dataInicio: '2026-12-08', numRepeticoes: 4, desenho: 'dbc', doseUnidade: 'L/ha',
  tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'P', dose: '0,5' }],
  aplicacoes: [{ id: 'ap1', data: '2026-12-08', hora: '08:00' }],
  avaliacoes: [{ id: 'av1', data: '2026-12-15', variaveis: [VAR], tipos: { [VAR]: 'pct' }, notas: {} }] };
const outro = (id) => ({ id, codigo: id, cultura: 'Soja', numRepeticoes: 4, tratamentos: [{ id: 'T1', produto: 'X', testemunha: true }] });
const estado = { data: { q1: { cultura: 'Soja', estudos: [outro('s-a'), outro('s-b'), alvo] } }, qlocal: { q1: 'l1' }, qlocalts: {},
  qnome: { q1: 'V3' }, qnomets: {}, locais: { l1: { nome: 'Vitrine' } }, locaists: { l1: 1 }, itens: {}, itensts: {} };
const flat = app.AgractaFirebase.splitState(clone(estado));
const docAlvo = Object.keys(flat.estudos).find((k) => flat.estudos[k].id === 's-alvo');
const ordemNoBanco = flat.estudos[docAlvo].order;
ok(ordemNoBanco === 2, 'no banco o estudo é o terceiro da quadra (order 2)');
const docs = (col) => Object.keys(flat[col] || {}).map((id) => Object.assign(clone(flat[col][id]), { _nome: id, _atualizado: 't-' + id }));
const gravados = [];
const fb = { comCache: async (k, f) => f(), cadastro: async () => ({ nome: 'Teste' }), listar: async (s, col) => docs(col),
  consultar: async (s, col, where) => docs(col).filter((d) => where.every(([c, op, v]) => op === 'EQUAL' ? d[c] === v
    : op === 'GREATER_THAN_OR_EQUAL' ? d[c] != null && d[c] >= v : op === 'LESS_THAN' ? d[c] != null && d[c] < v : true)),
  gravar: async (s, prep) => { const p = await prep({ rev: 2, revAnterior: 1 }); gravados.push(...p.docs); return { rev: 2 }; } };
const esc = criarEscrita({ fb, app, interno: criarAgracta({ fb, app }).interno, agora: () => Date.now(), fetch: async () => ({ ok: false, json: async () => ({}) }) });
const sessao = { email: 't@exemplo.com', escrita: true };
(async () => {
  const args = { estudo: 'ALVO-01', avaliacao: 'av1', notas: [{ parcela: 'T1R1', variavel: 'Sev', valor: 8 }] };
  const p = await esc.lancarNotas(sessao, args);
  await esc.lancarNotas(sessao, Object.assign({}, args, { confirmar: true, conferencia: p.conferencia }));
  const est = gravados.find((d) => d.colecao === 'estudos');
  ok(est && est.dados.id === 's-alvo', 'o agente grava o documento do estudo');
  ok(est.dados.order === ordemNoBanco, 'com a ordem do banco (2), não 0');
  console.log('\nRodada 22/12: ' + n + ' ok');
})().catch((e) => { console.error(e); process.exit(1); });
