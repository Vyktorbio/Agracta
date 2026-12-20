/* Regressões da rodada de sincronização de dezembro/2026 (S1–S5).
 *
 * Cada bloco é um defeito em que a mescla entre aparelhos (ou a restauração
 * de uma cópia) desfazia o que alguém tinha feito:
 *
 *   S1  previstas vazias que saíram da agenda voltavam da nuvem (sem lápide);
 *   S2  sorteio da biblioteca restaurado por cópia sumia na mescla seguinte
 *       (a cópia não levava o mapa de lápides dos sorteios);
 *   S3  leitura dupla: apagar ou corrigir a leitura de um avaliador não
 *       propagava — valor preenchido vencia o vazio, e o conjunto seguia o
 *       carimbo da avaliação, que sobe quando QUALQUER avaliador grava;
 *   S4  a baixa em lote (`ap.consumos`) sumia quando outro aparelho editava a
 *       aplicação depois — e o próximo salvar baixava o lote de novo;
 *   S5  dois aparelhos baixando o mesmo lote: o catálogo levava o item inteiro
 *       do mais novo e o evento do outro sumia da cadeia de custódia.
 *
 * Rodar: node tests/test_sync_rodada_dezembro.js
 */
'use strict';
const fs = require('fs');
const assert = require('assert');
const clone = x => JSON.parse(JSON.stringify(x));
function novoCtx(){
  const c = require('./state-harness.cjs').createContext();
  require('./papel-fixture.cjs')(c, 'supervisor');
  c.render = () => {}; c.enforceAccess = () => {}; c.buildLocalChip = () => {}; c.updateAgendaBadge = () => {};
  c.QGEO = {G1:[[0,0],[0,1],[1,0]]}; c.QGEO_TS = {G1:1}; c.QLOCAL = {G1:'L'}; c.QNOME = {G1:'G1'}; c.LOCAIS = {L:{nome:'M'}};
  c.NOTAS_CAMPO = []; c.RZLIB = []; c._delQuadras = {}; c._delLocais = {}; c._delNotas = {};
  return c;
}
let n = 0;
function ok(cond, msg){ assert.ok(cond, msg); n++; }
/* os objetos vêm do contexto vm (outro realm): compara pelo JSON */
function igual(a, b, msg){ assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg); }

/* ---------- S1: previstas vazias trocadas de data não voltam ---------- */
{
  const c = novoCtx();
  const s = {id:'S', codigo:'S', aplicacoes:[], avaliacoes:[], avalInicio:'2026-12-01', avalIntervalo:7, avalNum:3, _ts:1};
  c.gerarAvaliacoesAuto(s);
  c.data = {__config:{}, G1:{cultura:'Soja', estudos:[s]}};
  const nuvem = clone(c.cloudState()); nuvem.rev = 5;
  s.avalInicio = '2026-12-10'; c.gerarAvaliacoesAuto(s); s._ts = Date.now() + 10;
  ok(s._deletedAvaliacoes && s._deletedAvaliacoes['auto_2026-12-01'], 'S1: a prevista que saiu da agenda ganha lápide');
  ok(!s._deletedAvaliacoes['auto_2026-12-10'], 'S1: a prevista regerada não fica com lápide');
  const m = c.cloudMerge(clone(c.cloudState()), nuvem);
  const ids = m.data.G1.estudos[0].avaliacoes.map(a => a.id).sort();
  igual(ids, ['auto_2026-12-10','auto_2026-12-17','auto_2026-12-24'], 'S1: previstas antigas voltaram da nuvem: ' + ids); n++;

  /* Mesma agenda salva de novo: nenhuma lápide nova (as ids são as mesmas). */
  const s2 = {id:'S2', aplicacoes:[], avaliacoes:[], avalInicio:'2026-12-01', avalIntervalo:7, avalNum:2, _ts:1};
  c.gerarAvaliacoesAuto(s2); c.gerarAvaliacoesAuto(s2);
  ok(!Object.keys(s2._deletedAvaliacoes || {}).length, 'S1: salvar a mesma agenda não cria lápide');

  /* Outro aparelho preencheu a prevista antiga (sem sinal): a edição dele, mais
     nova que a cópia vista vazia aqui, sobrevive à lápide. */
  const s3 = {id:'S3', aplicacoes:[], avaliacoes:[], avalInicio:'2026-12-01', avalIntervalo:7, avalNum:1, _ts:1};
  c.gerarAvaliacoesAuto(s3);
  const outra = clone(s3.avaliacoes[0]); outra.variaveis = ['Sev']; outra.notas = {T1R1:{Sev:3}}; outra._ts = s3.avaliacoes[0]._ts + 5000;
  s3.avalInicio = '2026-12-05'; c.gerarAvaliacoesAuto(s3);
  const viva = c._mergeById(s3.avaliacoes, [outra], c._mergeAval, s3._deletedAvaliacoes);
  ok(viva.some(a => a.id === 'auto_2026-12-01' && a.notas.T1R1.Sev === 3), 'S1: a lápide automática não apaga prevista preenchida noutro aparelho');
}

/* ---------- S2: sorteio restaurado por cópia não some ---------- */
{
  const c = novoCtx(); c.alert = () => {};
  c.data = {__config:{}, G1:{cultura:'Soja', estudos:[]}};
  c.RZLIB = c.normalizeRZLib([{id:'RZ1', nome:'Sorteio 1', updatedAt:1000, key:'k1', texto:'T1 T2'}]);
  const snap = c.safetySnap();
  ok(Object.prototype.hasOwnProperty.call(snap, '_deletedRandomizacoes'), 'S2: a cópia local leva as lápides dos sorteios');
  c.RZLIB = c.RZLIB.filter(r => r.id !== 'RZ1'); c._delRZ.RZ1 = c._agoraTS(); c.saveDelRZ();
  ok(c.safetyApply(snap), 'S2: restaurou');
  ok(!c._delRZ.RZ1, 'S2: a lápide do sorteio restaurado sai');
  const st = clone(c.cloudState());
  ok(c.cloudMerge(st, clone(st)).randomizacoes.some(r => r.id === 'RZ1'), 'S2: sorteio restaurado sobrevive à mescla seguinte');

  /* Cópia antiga, sem o mapa: a lápide dos sorteios que ela traz também sai. */
  const velha = clone(snap); delete velha._deletedRandomizacoes;
  c.RZLIB = []; c._delRZ.RZ1 = c._agoraTS(); c.saveDelRZ();
  ok(c.safetyApply(velha) && !c._delRZ.RZ1, 'S2: cópia sem o mapa de lápides também restaura o sorteio');

  /* exportar e cópia local continuam com os mesmos campos */
  const src = fs.readFileSync('modulos/backup-exportar.js', 'utf8');
  ok(/exportData[\s\S]*_deletedRandomizacoes:\(typeof _delRZ/.test(src), 'S2: exportar leva as lápides dos sorteios');
  ok(/imported\._deletedRandomizacoes/.test(src), 'S2: importar arquivo aplica as lápides dos sorteios');
}

/* ---------- S3: leitura dupla com carimbo por avaliador ---------- */
{
  const c = novoCtx();
  const nuvem = {id:'AV1', data:'2026-12-10', variaveis:['Sev'], tipos:{}, notas:{P1:{Sev:5}, P2:{Sev:7}}, notasMeta:{},
    duplaLeitura:true, avaliadores:{A:{nome:'Ana', notas:{P1:{Sev:5}, P2:{Sev:7}}, bruto:{}, _ts:900}, B:{nome:'', notas:{}, bruto:{}}}, _ts:1000};
  /* A apaga a leitura de P1 (parcela errada). */
  const local = clone(nuvem); local.avaliadores.A.notas.P1.Sev = ''; local.avaliadores.A._ts = 2000; c.avConsolidar(local); local._ts = 2000;
  let m = c._mergeAval(clone(local), clone(nuvem));
  assert.strictEqual(m.avaliadores.A.notas.P1.Sev, '', 'S3: apagar a leitura de A não propagou'); n++;
  ok(!m.notas.P1, 'S3: a média deixa de ter a leitura apagada');
  m = c._mergeAval(clone(nuvem), clone(local));
  assert.strictEqual(m.avaliadores.A.notas.P1.Sev, '', 'S3: apagar converge na ordem inversa'); n++;

  /* A corrige 5 -> 3 num celular; B lança a dele noutro celular, depois. */
  const ap1 = clone(nuvem); ap1.avaliadores.A.notas.P1.Sev = 3; ap1.avaliadores.A._ts = 2000; c.avConsolidar(ap1); ap1._ts = 2000;
  const ap2 = clone(nuvem); ap2.avaliadores.B.notas = {P1:{Sev:4}, P2:{Sev:6}}; ap2.avaliadores.B._ts = 3000; c.avConsolidar(ap2); ap2._ts = 3000;
  for (const [a, b] of [[ap2, ap1], [ap1, ap2]]) {
    m = c._mergeAval(clone(a), clone(b));
    assert.strictEqual(m.avaliadores.A.notas.P1.Sev, 3, 'S3: correção de A revertida pela leitura de B'); n++;
    assert.strictEqual(m.avaliadores.B.notas.P1.Sev, 4, 'S3: leitura de B perdida'); n++;
    assert.strictEqual(m.notas.P1.Sev, 3.5, 'S3: média errada'); n++;
    assert.strictEqual(m.avaliadores.A.nome, 'Ana', 'S3: nome do avaliador perdido'); n++;
  }

  /* Dado antigo, sem carimbo nenhum: a união de antes continua valendo. */
  const lg = clone(nuvem); delete lg.avaliadores.A._ts;
  const lg2 = clone(lg); lg2.avaliadores.B.notas = {P1:{Sev:4}}; lg2._ts = 2000;
  m = c._mergeAval(clone(lg2), clone(lg));
  ok(m.avaliadores.A.notas.P1.Sev === 5 && m.avaliadores.B.notas.P1.Sev === 4, 'S3: sem carimbo, união como antes');
  ok(!('_ts' in m.avaliadores.A), 'S3: sem carimbo, a mescla não inventa carimbo');
  /* Carimbado contra sem carimbo: vence inteiro só quando é mais novo que a avaliação do outro lado. */
  const lg3 = clone(lg); lg3.avaliadores.A.notas.P1.Sev = ''; lg3.avaliadores.A._ts = 1500; lg3._ts = 1500;
  m = c._mergeAval(clone(lg3), clone(lg));
  ok(m.avaliadores.A.notas.P1.Sev === '' && m.avaliadores.A._ts === 1500, 'S3: carimbado e mais novo que a avaliação sem carimbo vence');

  /* Quem grava o mapa de um avaliador carimba. */
  const fonteAv = fs.readFileSync('modulos/avaliacao.js', 'utf8');
  const fonteReg = fs.readFileSync('modulos/registro-bpl.js', 'utf8');
  const fonteConf = fs.readFileSync('modulos/avaliacao-conferencia.js', 'utf8');
  ok(/avAvaliadores\(av\)\[_q2\]\._ts=_agoraTS\(\)/.test(fonteAv), 'S3: gravação automática carimba o avaliador');
  ok(/avAvaliadores\(av\)\[_quem\]\._ts=_agoraTS\(\)/.test(fonteReg), 'S3: Salvar carimba o avaliador');
  ok(/avAvaliadores\(av\)\[atual\]\._ts=_agoraTS\(\)/.test(fonteConf) && /avaliadores\.A\._ts=_agoraTS\(\)/.test(fonteConf),
     'S3: trocar de avaliador e ligar a leitura dupla carimbam');
}

/* ---------- S4: baixa em lote não some da aplicação ---------- */
{
  const c = novoCtx();
  const base = {id:'AP1', data:'2026-12-10', obs:'', memoriaCalculo:{tratamentos:[]}, _ts:1000};
  const nuvem = clone(base); nuvem.consumos = [{chave:'T2|C1|L1', loteId:'L1', quantidade:0.5, unidade:'L', eventoId:'ev1'}]; nuvem._ts = 2000;
  const b = clone(base); b.obs = 'vento fraco'; b._ts = 3000;
  for (const [x, y] of [[b, nuvem], [nuvem, b]]) {
    const m = c._mergeAplicacao(clone(x), clone(y));
    ok(m.obs === 'vento fraco', 'S4: a edição mais nova continua vencendo');
    ok(Array.isArray(m.consumos) && m.consumos.length === 1 && m.consumos[0].chave === 'T2|C1|L1', 'S4: a baixa registrada sumiu da aplicação');
  }
  /* Os dois lados com baixas: união, sem repetir a mesma. */
  const l2 = clone(nuvem); l2.consumos.push({chave:'T3|C1|L1', eventoId:'ev2'}); l2._ts = 4000;
  const m2 = c._mergeAplicacao(clone(l2), clone(nuvem));
  igual(m2.consumos.map(x => x.chave), ['T2|C1|L1', 'T3|C1|L1'], 'S4: união das baixas'); n++;
  ok(!('consumos' in c._mergeAplicacao(clone(b), clone(base))), 'S4: aplicação sem baixa não ganha lista vazia');
}

/* ---------- S5: eventos de lote dos dois aparelhos ---------- */
{
  const c = novoCtx();
  const item = {nome:'Fungicida X', lotes:[{id:'L1', codigo:'L1', unidade:'L', situacao:'ativo',
    eventos:[{id:'e0', tipo:'recebimento', quantidade:5, impacto:5, saldoApos:5, registradoEm:100}]}]};
  const base = {data:{__config:{}}, itens:{I1:item}, itensts:{I1:1000}};
  const A = clone(base); A.itens.I1.lotes[0].eventos.push({id:'eA', tipo:'consumo', quantidade:2, impacto:-2, saldoApos:3, registradoEm:200}); A.itensts.I1 = 2000;
  const B = clone(base); B.itens.I1.lotes[0].eventos.push({id:'eB', tipo:'consumo', quantidade:3, impacto:-3, saldoApos:2, registradoEm:300}); B.itensts.I1 = 2100;
  B.itens.I1.nome = 'Fungicida X (renomeado)';
  for (const [x, y] of [[B, A], [A, B]]) {
    const m = c.cloudMerge(clone(x), clone(y)), lote = m.itens.I1.lotes[0];
    igual(lote.eventos.map(e => e.id), ['e0', 'eA', 'eB'], 'S5: evento de lote perdido na mescla'); n++;
    igual(lote.eventos.map(e => e.saldoApos), [5, 3, 0], 'S5: saldo depois de cada evento refeito em ordem'); n++;
    ok(lote.situacao === 'esgotado' && c.itemLoteSaldo(lote) === 0, 'S5: situação do lote refeita como itemLoteEvento');
    ok(m.itens.I1.nome === 'Fungicida X (renomeado)', 'S5: campos do item seguem a edição mais nova');
  }
  /* Lote que só um lado tem entra; sem evento novo, nada é reescrito. */
  const C2 = clone(A); C2.itens.I1.lotes.push({id:'L2', codigo:'L2', unidade:'L', eventos:[]}); C2.itensts.I1 = 1500;
  const m3 = c.cloudMerge(clone(A), clone(C2));
  ok(m3.itens.I1.lotes.map(l => l.id).join() === 'L1,L2', 'S5: lote criado no outro aparelho entra');
  const m4 = c.cloudMerge(clone(A), clone(A));
  igual(m4.itens.I1, A.itens.I1, 'S5: sem diferença, o item não muda'); n++;
}

console.log('Sincronização (rodada de dezembro, S1–S5): ' + n + ' verificações OK.');
