/* INSPEÇÕES DA GARANTIA DA QUALIDADE (vendor/gq-core.js)
 *
 * Plano, registro, achados, declaração e mescla entre aparelhos.
 * Rodar: node tests/test_gq_core.js
 */
'use strict';
const assert = require('node:assert/strict');
const G = require('../vendor/gq-core.js');

const autor = (n, ts) => ({ por: n + '@teste.claude', nome: 'TESTE Claude ' + n, em: '2026-12-19T12:00:00Z', ts: ts || 1000 });
const estudo = { id: 'sTESTE1', codigo: 'TESTE-GQ-01', descricao: 'Estudo de teste', autorEmail: 'diretor@teste.claude' };

/* 1. plano */
assert.throws(() => G.planejar({ tipo: 'estudo' }, autor('gq')), /fase/);
assert.throws(() => G.planejar({ tipo: 'instalacao' }, autor('gq')), /instalação ou o processo/);
assert.throws(() => G.planejar({ tipo: 'xyz', fase: 'aplicacao' }, autor('gq')), /desconhecido/);
assert.throws(() => G.planejar({ tipo: 'estudo', fase: 'aplicacao', prevista: '10/12/2026' }, autor('gq')), /formato/);
const ap = G.planejar({ tipo: 'estudo', fase: 'aplicacao', prevista: '2026-12-10', inspetor: 'TESTE GQ' }, autor('gq'));
assert.equal(ap.tipo, 'estudo'); assert.equal(ap.fase, 'aplicacao'); assert.deepEqual(ap.achados, []);
assert.equal(ap.planejadaPor.por, 'gq@teste.claude');
assert.equal(G.estado(ap, '2026-12-05'), 'planejada');
assert.equal(G.estado(ap, '2026-12-11'), 'atrasada', 'data prevista passou sem inspeção');

/* 2. registro */
assert.throws(() => G.realizar(ap, { data: '2026-12-20' }, autor('gq'), '2026-12-19'), /ainda não chegou/);
assert.throws(() => G.realizar(ap, { data: '2026-12-10', relatoDE: '2026-12-09' }, autor('gq'), '2026-12-19'), /antes da inspeção/);
assert.throws(() => G.novoAchado(ap, { descricao: 'x' }, autor('gq')), /Registre primeiro/);
G.realizar(ap, { data: '2026-12-10', relatoDE: '2026-12-11' }, autor('gq', 2000), '2026-12-19');
assert.equal(G.estado(ap, '2026-12-19'), 'realizada', 'falta o relato à gerência');
assert.throws(() => G.cancelar(ap, 'erro', autor('gq')), /já realizada/);

const ac = G.novoAchado(ap, { descricao: 'Calibração do pulverizador sem registro', gravidade: 'maior', requisito: 'POP 12' }, autor('gq', 2100));
assert.equal(ac.n, 1); assert.equal(G.abertos(ap).length, 1);
const ac2 = G.novoAchado(ap, { descricao: 'Etiqueta ilegível', gravidade: 'observacao' }, autor('gq', 2200));
assert.equal(ac2.n, 2, 'numeração segue dentro da inspeção');
assert.throws(() => G.novoAchado(ap, { descricao: 'x', gravidade: 'gravissimo' }, autor('gq')), /Gravidade/);
assert.throws(() => G.encerrar(ac2, '', autor('gq')), /comentário/);
assert.throws(() => G.responder(ac, { texto: '' }, autor('diretor')), /resposta/);
G.responder(ac, { texto: 'Registro de calibração anexado', acao: 'Treinamento no POP 12' }, autor('diretor', 2300));
G.encerrar(ac, '', autor('gq', 2400));
assert.throws(() => G.responder(ac, { texto: 'de novo' }, autor('diretor')), /encerrado/);
G.encerrar(ac2, 'Sem impacto nos dados', autor('gq', 2500));
assert.equal(G.abertos(ap).length, 0);

/* cancelamento pede motivo */
const col = G.planejar({ tipo: 'estudo', fase: 'colheita', prevista: '2027-01-15' }, autor('gq'));
assert.throws(() => G.cancelar(col, '  ', autor('gq')), /motivo/);

/* 3. declaração */
let gq = { inspecoes: [ap, col] };
let c = G.conferirDeclaracao(estudo, gq, '2026-12-19');
assert.equal(c.pronta, false);
assert.ok(c.bloqueios.some(b => /gerência/.test(b)), 'falta relato à gerência');
assert.ok(c.bloqueios.some(b => /auditoria do relatório/.test(b)), 'sem auditoria do relatório');
assert.ok(c.avisos.some(a => /ainda não realizada/.test(a)), 'colheita ainda planejada');
G.realizar(ap, { data: '2026-12-10', relatoDE: '2026-12-11', relatoGerencia: '2026-12-12' }, autor('gq', 2600), '2026-12-19');
assert.equal(G.estado(ap), 'relatada');
assert.equal(ap.achados.length, 2, 'completar o relato não apaga os achados');
const rel = G.planejar({ tipo: 'estudo', fase: 'relatorio', prevista: '2026-12-18' }, autor('gq'));
G.realizar(rel, { data: '2026-12-18', relatoDE: '2026-12-18', relatoGerencia: '2026-12-19' }, autor('gq'), '2026-12-19');
G.cancelar(col, 'Colheita não faz parte deste estudo', autor('gq'));
gq = { inspecoes: [rel, ap, col] };
c = G.conferirDeclaracao(estudo, gq, '2026-12-19');
assert.equal(c.pronta, true, c.bloqueios.join(' | '));
const linhas = G.linhasDeclaracao(gq);
assert.deepEqual(linhas.map(l => l.data), ['2026-12-10', '2026-12-18'], 'ordem por data; cancelada fica fora');
const txt = G.textoDeclaracao(estudo, gq);
assert.match(txt, /TESTE-GQ-01/);
assert.match(txt, /Aplicação/); assert.match(txt, /Relatório final e dados brutos/);
assert.match(txt, /10\/12\/2026/); assert.match(txt, /reflete os dados brutos/);
assert.doesNotMatch(txt, /Colheita/, 'inspeção cancelada não entra na declaração');
const cont = G.conteudoDeclaracao(estudo, gq);
assert.equal(cont.inspecoes.length, 2); assert.equal(cont.codigo, 'TESTE-GQ-01');

/* independência */
const doDiretor = G.planejar({ tipo: 'processo', escopo: 'Preparo de calda' }, autor('diretor'));
G.realizar(doDiretor, { data: '2026-12-05', relatoDE: '2026-12-05', relatoGerencia: '2026-12-06' }, autor('diretor'), '2026-12-19');
assert.equal(G.semIndependencia(estudo, doDiretor.realizada.registradaPor), true);
for (const [x, re] of [[{ equipe: { responsavel: { email: 'P@x.com' } } }, /responsável/], [{ autorEmail: 'p@x.com' }, /criou/], [{ protocoloVivo: { aprovadoPor: 'p@x.com' } }, /aprovou/],
  [{ finalizacao: { por: 'p@x.com' } }, /finalizou/], [{ avaliacoes: [{ carimbo: { assinatura: { por: 'p@x.com' } } }] }, /assinou avaliação/]]) assert.match(G.conduz(x, 'p@X.com'), re);
assert.equal(G.conduz({ autorEmail: 'q@x.com', avaliacoes: [null, {}] }, 'p@x.com'), ''); assert.equal(G.conduz({ autorEmail: '' }, ''), '');
assert.ok(G.conferirDeclaracao(estudo, { inspecoes: [rel, doDiretor] }, '2026-12-19').avisos.some(a => /independente/.test(a)));
assert.equal(G.rotuloFase(doDiretor), 'Preparo de calda');

/* 4. mescla: dois aparelhos */
const base = JSON.parse(JSON.stringify({ inspecoes: [ap] }));
const A = JSON.parse(JSON.stringify(base)), B = JSON.parse(JSON.stringify(base));
const novaA = G.planejar({ tipo: 'estudo', fase: 'avaliacao' }, autor('gq', 5000)); A.inspecoes.push(novaA);
G.novoAchado(B.inspecoes[0], { descricao: 'Achado do aparelho B', gravidade: 'menor' }, autor('gq', 6000));
const M1 = G.merge(A, B), M2 = G.merge(B, A);
assert.equal(M1.inspecoes.length, 2); assert.equal(M2.inspecoes.length, 2);
const ins1 = M1.inspecoes.find(i => i.id === ap.id);
assert.equal(ins1.achados.length, 3, 'achado de um aparelho não some');
assert.deepEqual(M1.inspecoes.map(i => i.id).sort(), M2.inspecoes.map(i => i.id).sort(), 'converge');
/* resposta registrada num lado não some por edição mais nova do outro */
const X = JSON.parse(JSON.stringify({ inspecoes: [rel] })), Y = JSON.parse(JSON.stringify({ inspecoes: [rel] }));
const ax = G.novoAchado(X.inspecoes[0], { descricao: 'Tabela 3 diverge do bruto', gravidade: 'critico' }, autor('gq', 7000));
Y.inspecoes[0].achados.push(JSON.parse(JSON.stringify(ax))); Y.inspecoes[0]._ts = 7000;
G.responder(Y.inspecoes[0].achados[0], { texto: 'Corrigido' }, autor('diretor', 7100));
X.inspecoes[0].achados[0].gravidade = 'maior'; X.inspecoes[0].achados[0]._ts = 7200;
const MX = G.merge(X, Y);
assert.equal(MX.inspecoes[0].achados[0].gravidade, 'maior');
assert.equal(MX.inspecoes[0].achados[0].resposta.texto, 'Corrigido');
assert.equal(G.merge(undefined, undefined), undefined);
assert.deepEqual(G.merge(null, { inspecoes: [] }), { inspecoes: [] });
/* declaração: a mais nova vence */
assert.equal(G.merge({ inspecoes: [], declaracao: { _ts: 1, v: 'a' } }, { inspecoes: [], declaracao: { _ts: 2, v: 'b' } }).declaracao.v, 'b');

/* resumo */
const r = G.resumo({ inspecoes: [rel, ap, col, novaA] }, '2026-12-19');
assert.equal(r.total, 3); assert.equal(r.canceladas, 1); assert.equal(r.realizadas, 2); assert.equal(r.planejadas, 1);
assert.deepEqual(G.doEstudo({}), { inspecoes: [], declaracao: null });

/* reabrir: o encerramento fica no registro e a mescla respeita a reabertura */
{
  const au = (n, em) => ({ por: n + '@teste.claude', nome: 'TESTE Claude ' + n, em, ts: Date.parse(em) });
  const insp = G.planejar({ tipo: 'estudo', fase: 'aplicacao', prevista: '2026-12-10' }, au('gq', '2026-12-10T10:00:00Z'));
  G.realizar(insp, { data: '2026-12-10' }, au('gq', '2026-12-10T11:00:00Z'), '2026-12-19');
  const ach = G.novoAchado(insp, { descricao: 'TESTE Claude achado' }, au('gq', '2026-12-10T12:00:00Z'));
  assert.throws(() => G.reabrir(ach, 'x', au('gq', '2026-12-10T12:30:00Z')), /não está encerrado/);
  G.responder(ach, { texto: 'feito' }, au('diretor', '2026-12-11T09:00:00Z'));
  G.encerrar(ach, 'ok', au('gq', '2026-12-11T10:00:00Z'));
  const antes = JSON.parse(JSON.stringify({ inspecoes: [insp] }));
  assert.throws(() => G.reabrir(ach, '  ', au('gq', '2026-12-12T10:00:00Z')), /motivo/);
  G.reabrir(ach, 'TESTE Claude: resposta incompleta', au('gq', '2026-12-12T10:00:00Z'));
  assert.equal(ach.encerrado, null);
  assert.equal(ach.reaberturas.length, 1);
  assert.equal(ach.reaberturas[0].encerramento.comentario, 'ok', 'o encerramento antigo fica no registro');
  assert.equal(G.abertos(insp).length, 1, 'reaberto volta a contar como aberto');
  const depois = { inspecoes: [insp] };
  /* o outro aparelho ainda tem o achado encerrado: a reabertura vence */
  const m1 = G.merge(antes, depois), m2 = G.merge(depois, antes);
  assert.equal(m1.inspecoes[0].achados[0].encerrado, undefined);
  assert.equal(m2.inspecoes[0].achados[0].encerrado, undefined);
  assert.equal(m2.inspecoes[0].achados[0].reaberturas.length, 1);
  /* encerrado de novo depois da reabertura: o novo encerramento vence */
  G.encerrar(ach, 'agora sim', au('gq', '2026-12-13T10:00:00Z'));
  const m3 = G.merge(antes, { inspecoes: [insp] });
  assert.equal(m3.inspecoes[0].achados[0].encerrado.comentario, 'agora sim');
}

console.log('OK gq-core: plano, registro, achados, declaração, independência, reabertura e mescla');
