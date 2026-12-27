'use strict';
/* 2ª rodada do Antigravity, QA-13 a QA-17: com duas aplicações, "7 DAT" da 1ª
   (11/12) e "7 DAT" da 2ª (18/12) têm de se distinguir no relatório como já se
   distinguem na prancha e na planilha: "7 DAT (APL 2)". Rodar:
   node tests/test_qa2_rotulos_apl.js */
const RC = require('../vendor/relatorio-core.js');
let ok = 0, falhas = 0;
const ck = (c, m) => { if (c) { ok++; console.log('  ok    ' + m); } else { falhas++; console.log('  FALHA ' + m); } };
const st = { id: 'S1', codigo: 'APL2', tratamentos: [{ id: 'T1' }], numRepeticoes: 1,
  aplicacoes: [{ id: 'p1', data: '2026-12-04' }, { id: 'p2', data: '2026-12-11' }],
  avaliacoes: [
    { id: 'a1', data: '2026-12-11', momento: { valor: 7, unidade: 'DAT' }, variaveis: ['Sev'] },
    { id: 'a2', data: '2026-12-18', momento: { valor: 7, unidade: 'DAT' }, variaveis: ['Sev'] },
    { id: 'a3', data: '2026-12-12', momento: { valor: 24, unidade: 'HAT' }, variaveis: ['Sev'] }] };
const ctx = { schema: 'agracta-relatorio-1', generated: '2026-12-23T12:00:00Z', projection: { codigo: 'APL2', tratamentos: [], resultados: [] }, context: {}, forensics: [],
  study: st, analysis: { motor: 'x', versao: 1, jobs: [], results: {} } };
const sec = RC.sections(ctx, RC.data(ctx));
const avs = (sec.find(x => /^Avaliações/.test(x.title || '')) || { rows: [] }).rows.map(r => r[0]);
ck(avs.some(x => /^AV 1 · 7 DAA \(11\/12\/2026\)$/.test(x)), 'AV de 11/12: 7 DAA da APL 1 (escolha do Victor, 27/12), sem marca (obtido: ' + avs.join(' | ') + ')');
ck(avs.some(x => /^AV 3 · 7 DAA \(APL 2\) \(18\/12\/2026\)$/.test(x)), 'AV de 18/12: "7 DAA (APL 2)"');
ck(avs.some(x => /^AV 2 · 24 HAT \(APL 2\) \(12\/12\/2026\)$/.test(x)), 'AV de 12/12: "24 HAT (APL 2)"');
const um = JSON.parse(JSON.stringify(st)); um.aplicacoes = um.aplicacoes.slice(0, 1);
const sec1 = RC.sections(Object.assign({}, ctx, { study: um }), RC.data(Object.assign({}, ctx, { study: um })));
const avs1 = (sec1.find(x => /^Avaliações/.test(x.title || '')) || { rows: [] }).rows.map(r => r[0]);
ck(avs1.every(x => !/APL/.test(x)), 'com uma aplicação o rótulo fica como era');
/* QA-16: parcela perdida desde 12/12 com uma nota antiga na célula. */
const sp = JSON.parse(JSON.stringify(st));
sp.avaliacoes[0].notas = { T1R1: { Sev: '20' } }; sp.avaliacoes[1].notas = { T1R1: { Sev: '35' } };
sp.parcelasPerdidas = [{ key: 'T1R1', desde: '2026-12-12' }];
const cp = Object.assign({}, ctx, { study: sp, projection: { codigo: 'APL2', tratamentos: [{ id: 'T1' }], resultados: [] } });
const dp = RC.data(cp), obs = dp.observacoes.filter(r => r.variavel === 'Sev');
const o11 = obs.find(r => r.avaliacao_id === 'a1'), o18 = obs.find(r => r.avaliacao_id === 'a2'), o12 = obs.find(r => r.avaliacao_id === 'a3');
ck(o11 && o11.estado === 'registrado' && o11.valor === 20, 'QA-16: antes de perder (11/12) a leitura vale (obtido: ' + (o11 && o11.estado) + ')');
ck(o18 && o18.estado === 'perdida' && o18.valor === null && o18.valor_original === '35', 'QA-16: depois (18/12) estado "perdida", sem valor; a nota antiga fica só em valor_original');
ck(o12 && o12.estado === 'perdida' && o12.valor === null, 'QA-16: sem nota na data e perdida: "perdida", não "ausente" (obtido: ' + (o12 && o12.estado) + ')');
const tab = (RC.sections(cp, dp).find(x => /Dados individuais/.test(x.title || '')) || { rows: [] }).rows;
ck(tab.some(r => r[5] === 'Parcela perdida' && r[4] === '—'), 'QA-16: no relatório a linha diz "Parcela perdida" e não mostra o 35');
/* QA-21: o momento pode trazer "(APL 2)"; posto entre parênteses virava
   "(7 DAT (APL 2))" no rodapé da prancha. */
const prancha = require('fs').readFileSync(require('path').join(__dirname, '..', 'prancha.html'), 'utf8');
ck(!/\(\$\{rotMom\(/.test(prancha), 'prancha: nenhum momento entre parênteses (evita "(7 DAT (APL 2))")');
console.log('\n' + ok + ' ok, ' + falhas + ' falha(s)');
if (falhas) process.exit(1);
