'use strict';
/* Ferramentas de escrita do MCP na bancada (tests/mcp-bancada.cjs: o servidor de
 * verdade com um Firestore de mentira que confere as precondições). Repete os
 * achados de gravidade 1 da lista única dos testadores (26/12/2026). Sem as
 * regras do banco: essas ficam em tests/mcp-escrita-rules.cjs (emulador). */
process.env.TZ = 'America/Sao_Paulo';
const { criarBancada } = require('./mcp-bancada.cjs');
let n = 0, f = 0;
function check(c, m) { if (c) { n++; console.log('  ok   ' + m); } else { f++; console.log('  FALHA ' + m); } }
const S = 'Severidade (%)', D = '2026-12-17';
const fim = (r) => r.final || r.previa;
const gravou = (r) => !!(r.final && r.final.dados && r.final.dados.gravado);

async function estudo(vars, nt, extra) {
  const b = await criarBancada(extra && extra.bancada);
  const g = await b.gravar('criar_estudo', Object.assign({ quadra: (extra && extra.quadra) || 'V2 Ensaios', codigo: 'E1', cultura: 'Soja', dataInicio: '2026-12-10', numAplicacoes: 1,
    repeticoes: 4, doseUnidade: 'mL/ha', tamanhoParcela: { comprimento: 5, largura: 3 },
    tratamentos: Array.from({ length: nt || 3 }, (_, i) => (i ? { produto: 'P' + (i + 1), dose: String(100 * i) } : { produto: 'Testemunha', papel: 'testemunha' })),
    avaliacoes: { inicio: D, intervaloDias: 7, numero: 1 }, variaveis: vars || [{ nome: S }] }, (extra && extra.estudo) || {}));
  if (!gravou(g)) throw new Error('criar_estudo: ' + fim(g).texto);
  const ap = await b.gravar('registrar_aplicacao', { estudo: 'E1', data: '2026-12-10', hora: '08:30', motivo: 'registro tardio de teste' });
  if (!gravou(ap)) throw new Error('registrar_aplicacao: ' + fim(ap).texto);
  b.av = () => b.estudo('E1').avaliacoes.find((a) => a.data === D);
  b.l = (notas) => b.gravar('lancar_notas', { estudo: 'E1', avaliacao: D, notas: [].concat(notas) });
  b.c = (notas) => b.gravar('corrigir_nota', { estudo: 'E1', avaliacao: D, motivo: 'erro de digitação', notas: [].concat(notas) });
  return b;
}

(async () => {
  let b, r;
  console.log('[2] nova_avaliacao não cai em cima da avaliação que mudou de data');
  b = await estudo();
  await b.gravar('nova_avaliacao', { estudo: 'E1', data: '2026-12-20' });
  b.mudarEstudo('E1', (s) => { const a = s.avaliacoes.find((x) => x.data === '2026-12-20'); a.data = '2026-12-21'; a._ts = Date.now(); });
  await b.gravar('lancar_notas', { estudo: 'E1', avaliacao: '2026-12-21', notas: [{ parcela: 'T1R1', variavel: S, valor: 40 }] });
  r = await b.gravar('nova_avaliacao', { estudo: 'E1', data: '2026-12-20' });
  const avs = b.estudo('E1').avaliacoes;
  check(gravou(r) && avs.some((a) => a.data === '2026-12-20') && avs.some((a) => a.data === '2026-12-21' && a.notas.T1R1 && a.notas.T1R1[S] === '40'),
    'a avaliação nova entra e a de 21/12 fica com a nota');
  await b.fechar();

  console.log('[3] registrar_aplicacao não cai em cima da aplicação que mudou de hora');
  b = await estudo();
  b.mudarEstudo('E1', (s) => { const a = s.aplicacoes[0]; a.hora = '10:30'; a.obs = 'corrigida no app'; a._ts = Date.now(); });
  r = await b.gravar('registrar_aplicacao', { estudo: 'E1', data: '2026-12-10', hora: '08:30', motivo: 'outra aplicação' });
  const aps = b.estudo('E1').aplicacoes;
  check(gravou(r) && aps.length === 2 && aps.some((a) => a.hora === '10:30' && a.obs === 'corrigida no app'), 'duas aplicações; a das 10:30 fica como estava');
  await b.fechar();

  console.log('[4] mesmoDia sem hora não junta na avaliação do dia');
  b = await estudo();
  await b.gravar('nova_avaliacao', { estudo: 'E1', data: '2026-12-20', variaveis: [S] });
  r = await b.gravar('nova_avaliacao', { estudo: 'E1', data: '2026-12-20', variaveis: ['Altura (cm)'], mesmoDia: true });
  check(r.previa.erro && /pede a hora/.test(r.previa.texto) && b.estudo('E1').avaliacoes.filter((a) => a.data === '2026-12-20').every((a) => (a.variaveis || []).indexOf('Altura (cm)') < 0),
    'recusado, e a avaliação do dia não ganha a coluna');
  r = await b.gravar('nova_avaliacao', { estudo: 'E1', data: '2026-12-20', hora: '15:00', variaveis: ['Altura (cm)'], mesmoDia: true });
  check(gravou(r) && b.estudo('E1').avaliacoes.filter((a) => a.data === '2026-12-20').length === 2, 'com hora, outra avaliação no mesmo dia');
  await b.fechar();

  console.log('[5] rótulo do croqui depois de remover tratamento');
  b = await estudo(null, 4);
  b.mudarEstudo('E1', (s) => {
    const m = { T2: null }; s.tratamentos.splice(1, 1); s.tratamentos.forEach((t, i) => { m[t.id] = 'T' + (i + 1); });
    b.app._remapTratIds(s, m); s.tratamentos.forEach((t, i) => { t.id = 'T' + (i + 1); }); b.app.ensureStudyRandomizacao(s); s._ts = Date.now();
  });
  await b.l({ parcela: '3A', variavel: S, valor: 33 });
  const certo = b.app._avRowsForStudy(b.estudo('E1'), true).find((c) => c.campo === '3A').key;
  check(Object.keys(b.av().notas).join() === certo, '"3A" cai na parcela que o croqui do app chama de 3A (' + certo + ')');
  await b.fechar();

  console.log('[6] n maior que o N padrão');
  b = await estudo([{ nome: 'Incidência', tipo: 'razao', N: 20 }]);
  r = await b.l({ parcela: 'T1R1', variavel: 'Incidência', n: 25 });
  check(r.previa.erro && /n \(25\) maior que N \(20\)/.test(r.previa.texto), 'recusado: n (25) maior que N (20)');
  r = await b.l({ parcela: 'T1R1', variavel: 'Incidência', n: 15 });
  r = await b.c({ parcela: 'T1R1', variavel: 'Incidência', n: 5, N: 10 });
  check(gravou(r) && b.av().bruto.T1R1['Incidência'].n === '5' && b.av().bruto.T1R1['Incidência'].N === '10', 'correção de 15/20 para 5/10 grava');
  await b.fechar();

  console.log('[7] coluna calculada refeita');
  b = await estudo([{ nome: 'Peso (g)', tipo: 'numero' }, { nome: 'Umidade (%)', tipo: 'numero' }]);
  b.mudarEstudo('E1', (s) => {
    const a = s.avaliacoes[0], P = 'Produtividade'; a.variaveis = ['Peso (g)', 'Umidade (%)', P];
    a.tipos = { 'Peso (g)': 'numero', 'Umidade (%)': 'numero', [P]: 'numero' }; a.varcfg = { [P]: { formula: '[Peso (g)]*(100-[Umidade (%)])/87', casas: 2 } };
    a.notas = { T1R1: { 'Peso (g)': '1000', 'Umidade (%)': '13', [P]: '1000' } }; a._ts = Date.now();
  });
  r = await b.c({ parcela: 'T1R1', variavel: 'Peso (g)', valor: 2000 });
  check(gravou(r) && b.av().notas.T1R1.Produtividade === '2000' && (r.previa.dados.calculadas || []).some((x) => x.variavel === 'Produtividade' && x.para === '2000'),
    'Produtividade 1000 → 2000, e a prévia mostra a coluna calculada');
  await b.fechar();

  console.log('[8] estudo de laboratório calculado como laboratório');
  b = await estudo(null, 3, { quadra: 'V4 Laboratório', estudo: { quadra: 'V4 Laboratório' } });
  b.mudarEstudo('E1', (s) => { s.labVolumeMl = '100'; s.protocolo = Object.assign({}, s.protocolo || {}, { volumeCalda: '150' }); });
  r = await b.gravar('registrar_aplicacao', { estudo: 'E1', data: '2026-12-11', hora: '08:30', motivo: 'registro tardio de teste' });
  const mem = b.estudo('E1').aplicacoes.find((a) => a.data === '2026-12-11').memoriaCalculo;
  check(gravou(r) && mem && mem.contexto === 'laboratorio', 'memória de cálculo no contexto de laboratório');
  await b.fechar();

  console.log('[9] gravação do agente não renova o carimbo do estudo');
  b = await estudo();
  const ts0 = b.estudo('E1')._ts;
  await b.l({ parcela: 'T1R1', variavel: S, valor: 10 });
  await b.gravar('registrar_desvio', { estudo: 'E1', descricao: 'Chuva forte', data: '2026-12-11' });
  check(b.estudo('E1')._ts === ts0, 'carimbo do estudo igual depois de nota e desvio');
  await b.fechar();

  console.log('[10] carimbo da célula maior que o do banco');
  b = await estudo();
  const futuro = Date.now() + 10 * 60 * 1000;
  b.mudarEstudo('E1', (s) => { const a = s.avaliacoes[0]; a.variaveis = [S]; a.tipos = { [S]: 'pct' }; a.notas = { T1R1: { [S]: '80' } }; a.notasMeta = { T1R1: { [S]: { ts: futuro } } }; a._ts = futuro; });
  r = await b.c({ parcela: 'T1R1', variavel: S, valor: 8 });
  const av10 = b.av();
  check(gravou(r) && av10.notas.T1R1[S] === '8' && av10.notasMeta.T1R1[S].ts > futuro && av10._ts > futuro, 'correção 80 → 8 com carimbo depois do relógio adiantado');
  await b.fechar();

  console.log('\n' + n + ' ok, ' + f + ' falha(s)');
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
