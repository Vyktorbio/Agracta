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
  r = await b.l({ parcela: 'T2R1', variavel: 'Incidência', n: 3, avaliados: 12 });
  check(gravou(r) && b.av().bruto.T2R1['Incidência'].N === '12', 'avaliados vale como N');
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

  console.log('[14] datas e horas que não existem');
  b = await estudo();
  for (const [ferr, args] of [['registrar_desvio', { descricao: 'teste', data: '2026-02-31' }], ['declarar_parcela_perdida', { parcela: 'T2R1', desde: '2026-13-45', motivo: 'pisoteada' }],
    ['declarar_parcela_perdida', { parcela: 'T2R2', desde: '2099-01-01', motivo: 'pisoteada' }], ['nova_avaliacao', { data: '2026-02-31' }],
    ['nova_avaliacao', { data: '2026-12-21', hora: '25:99' }], ['registrar_aplicacao', { data: '2026-12-11', hora: '25:99', motivo: 'registro tardio' }],
    ['ver_avaliacao', null]]) {
    if (!args) continue;
    r = await b.gravar(ferr, Object.assign({ estudo: 'E1' }, args));
    check(r.previa.erro, ferr + ' ' + JSON.stringify(args) + ' recusado');
  }
  console.log('[15] perda com leitura parcial no bruto');
  b.mudarEstudo('E1', (s) => { const a = s.avaliacoes[0]; a.variaveis = [S, 'Pústulas']; a.tipos = { [S]: 'pct', 'Pústulas': 'numero' }; a.varcfg = { 'Pústulas': { sub: 4 } };
    a.bruto = { T3R1: { 'Pústulas': { s0: '5' } } }; a._ts = Date.now(); });
  r = await b.gravar('declarar_parcela_perdida', { estudo: 'E1', parcela: 'T3R1', desde: '2026-12-15', motivo: 'pisoteada' });
  check(r.previa.erro && /tem leituras/.test(r.previa.texto), 'recusada: a parcela tem 1 de 4 sub-amostras');
  console.log('[16, 29] tipo da variável nova pelo nome');
  r = await b.gravar('nova_avaliacao', { estudo: 'E1', data: '2026-12-22', variaveis: ['Mortos (n/N)', 'Fitotoxicidade (nota 0-5)', 'Número de pústulas'] });
  const tipos = r.previa.dados && r.previa.dados.avaliacao.tipos;
  check(tipos && tipos['Mortos (n/N)'] === 'razao' && tipos['Fitotoxicidade (nota 0-5)'] === 'escala' && tipos['Número de pústulas'] === 'contagem', 'razão, escala e contagem');
  r = await b.gravar('nova_avaliacao', { estudo: 'E1', data: '2026-12-23', variaveis: ['Nota de fitotoxicidade'] });
  check(r.previa.erro && /escala sem faixa/.test(r.previa.texto), '"Nota de fitotoxicidade" é escala (não contagem) e pede a faixa');
  await b.fechar();

  console.log('[18, 19] decimal do JSON e nota vazia');
  b = await estudo([{ nome: 'Lagartas', tipo: 'contagem' }, { nome: S }]);
  r = await b.l({ parcela: 'T1R1', variavel: 'Lagartas', valor: 12.375 });
  check(r.previa.erro, 'contagem 12.375 (número) recusada, não vira 12375');
  r = await b.l({ parcela: 'T1R1', variavel: S, valor: 12.5 });
  check(gravou(r) && b.av().notas.T1R1[S] === '12.5', '% 12.5 (número) grava 12,5');
  r = await b.c({ parcela: 'T1R1', variavel: S, valor: '' });
  check(r.previa.erro, 'corrigir para vazio é recusado');
  await b.fechar();
  b = await estudo([{ nome: 'Incidência', tipo: 'razao', N: 20 }]);
  await b.l({ parcela: 'T1R1', variavel: 'Incidência', n: 5 });
  r = await b.c({ parcela: 'T1R1', variavel: 'Incidência', n: '' });
  check(r.previa.erro && /ficaria vazia/.test(r.previa.texto), 'corrigir n para vazio é recusado (o agente não apaga)');
  await b.fechar();

  console.log('[20, 21] número da APL e hora da aplicação');
  b = await estudo();
  await b.gravar('registrar_aplicacao', { estudo: 'E1', data: '2026-12-20', hora: '08:00', motivo: 'registro tardio' });
  await b.gravar('registrar_aplicacao', { estudo: 'E1', data: '2026-12-15', hora: '08:00', motivo: 'registro tardio' });
  const ve = await b.chamar('ver_estudo', { estudo: 'E1' });
  check(ve.dados.aplicacoes.map((x) => x.n + ':' + x.data).join(',') === '1:2026-12-10,2:2026-12-15,3:2026-12-20', 'ver_estudo numera as APL pela data');
  r = await b.gravar('registrar_aplicacao', { estudo: 'E1' });
  check(r.previa.erro && /Diga a hora/.test(r.previa.texto), 'aplicação de hoje sem hora pede a hora');
  console.log('[26] duas avaliações na mesma data');
  await b.gravar('nova_avaliacao', { estudo: 'E1', data: '2026-12-21' });
  await b.gravar('nova_avaliacao', { estudo: 'E1', data: '2026-12-21', hora: '15:00', mesmoDia: true });
  r = await b.chamar('ver_avaliacao', { estudo: 'E1', avaliacao: '2026-12-21' });
  check(r.erro && /Diga qual avaliação/.test(r.texto), 'ver_avaliacao pede o id');
  console.log('[28] confirmação com campo trocado');
  const pv = await b.chamar('nova_avaliacao', { estudo: 'E1', data: '2026-12-22', obs: 'a' });
  r = await b.chamar('nova_avaliacao', { estudo: 'E1', data: '2026-12-22', obs: 'b', confirmar: true, conferencia: pv.dados.conferencia });
  check(!r.erro && !r.dados.gravado && r.dados.previa, 'obs trocada na confirmação: prévia nova, nada gravado');
  await b.fechar();

  console.log('[23] tetos e lote');
  b = await estudo();
  const lote = Array.from({ length: 21 }, (_, i) => ({ jsonrpc: '2.0', id: i, method: 'tools/call', params: { name: 'listar_estudos', arguments: {} } }));
  r = await b.rpc(lote);
  check(r.corpo && r.corpo.error && /mais de 20/.test(r.corpo.error.message), 'lote com 21 pedidos recusado');
  await b.fechar();
  b = await criarBancada({ tetoLeituras: 5 });
  let barrou = 0;
  for (let i = 0; i < 4; i++) { const x = await b.chamar('agenda', { dias: 30 }); if (x.erro && /teto/.test(x.texto)) barrou++; }
  const lidas1 = b.leituras();
  await b.chamar('agenda', { dias: 30 });
  check(barrou > 0 && b.leituras() === lidas1, 'depois do teto, a chamada seguinte não lê o banco');
  await b.fechar();

  console.log('[24] página de login mostra o destino');
  b = await criarBancada();
  const reg = await (await fetch(b.base + '/registrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: ['https://outro.exemplo.com/volta'] }) })).json();
  const q = new URLSearchParams({ response_type: 'code', client_id: reg.client_id, redirect_uri: 'https://outro.exemplo.com/volta', code_challenge: 'x'.repeat(43), code_challenge_method: 'S256', state: 's' });
  const html = await (await fetch(b.base + '/autorizar?' + q)).text();
  check(/outro\.exemplo\.com/.test(html) && /Não é um endereço do Claude/.test(html), 'mostra outro.exemplo.com e avisa que não é do Claude');
  await b.fechar();

  console.log('[27, 30] estudo novo: ordem na quadra e limite de avaliações');
  b = await estudo();
  const g2 = await b.gravar('criar_estudo', { quadra: 'V2 Ensaios', codigo: 'E2', cultura: 'Soja', dataInicio: '2026-12-10', numAplicacoes: 1, repeticoes: 4,
    tratamentos: [{ produto: 'Testemunha', papel: 'testemunha' }, { produto: 'P2', dose: '100' }], avaliacoes: { inicio: D, intervaloDias: 7, numero: 1 }, variaveis: [{ nome: S }] });
  const ord = [...b.banco].filter(([k]) => /^estudos\//.test(k)).map(([, d]) => Number((d.fields.order || {}).integerValue || 0)).sort();
  check(gravou(g2) && ord.join() === '0,1', 'o segundo estudo da quadra entra com ordem 1');
  r = await b.gravar('criar_estudo', { quadra: 'V2 Ensaios', codigo: 'E3', cultura: 'Soja', dataInicio: '2026-12-10', numAplicacoes: 1, repeticoes: 4,
    tratamentos: [{ produto: 'Testemunha', papel: 'testemunha' }, { produto: 'P2', dose: '100' }], avaliacoes: { inicio: D, intervaloDias: 7, numero: 13 }, variaveis: [{ nome: S }] });
  check(r.previa.erro && /0 a 12/.test(r.previa.texto), 'mais de 12 avaliações recusado');
  await b.fechar();

  console.log('[31] esquema das ferramentas');
  b = await estudo();
  r = await b.chamar('listar_estudos', { situacao: 'finalizada' });
  check(r.erro && /situacao: use/.test(r.texto), 'situacao fora da lista recusada');
  r = await b.chamar('listar_estudos', { quadra: 'V3' });
  check(r.erro && /Argumento desconhecido: quadra/.test(r.texto), 'argumento desconhecido recusado');
  r = await b.chamar('nova_avaliacao', { estudo: 'E1', data: '2026-12-22', confirmar: 'false' });
  check(r.erro && /confirmar deve ser true ou false/.test(r.texto), 'confirmar como texto recusado');
  r = await b.chamar('lancar_notas', { estudo: 'E1', avaliacao: D, notas: [null] });
  check(r.erro && /notas\[1\] deve ser objeto/.test(r.texto), 'notas: [null] tem mensagem, não erro interno');
  console.log('[33, 45, 50] correção sem mudança, leitor em avaliação simples, célula repetida, tipo Prévia');
  await b.l({ parcela: 'T1R1', variavel: S, valor: 40 });
  const rev0 = b.rev();
  r = await b.c({ parcela: 'T1R1', variavel: S, valor: 40 });
  check(r.previa.erro && /Nada a mudar/.test(r.previa.texto) && b.rev() === rev0, '40 para 40: nada a mudar, revisão igual');
  r = await b.gravar('lancar_notas', { estudo: 'E1', avaliacao: D, leitor: 'B', notas: [{ parcela: 'T2R1', variavel: S, valor: 10 }] });
  check(r.previa.erro && /não é de leitura dupla/.test(r.previa.texto), 'leitor B em avaliação simples recusado');
  r = await b.c([{ parcela: 'T1R1', variavel: S, valor: 50 }, { parcela: 'T1R1', variavel: S, valor: 60 }]);
  check(r.previa.erro && /duas vezes/.test(r.previa.texto), 'mesma célula duas vezes recusada');
  r = await b.chamar('nova_avaliacao', { estudo: 'E1', data: '2026-12-22', tipo: 'previa' });
  check(!r.erro && r.dados.avaliacao.tipo === 'Prévia', 'tipo "previa" vira "Prévia"');
  console.log('[37] valores impossíveis');
  r = await b.chamar('registrar_aplicacao', { estudo: 'E1', data: '2026-12-11', hora: '08:00', motivo: 'registro tardio', temperatura: 999 });
  check(r.erro && /fora do possível/.test(r.texto), 'temperatura 999 recusada');
  r = await b.chamar('registrar_aplicacao', { estudo: 'E1', data: '2026-12-11', hora: '08:00', motivo: 'registro tardio', bbch: 'abc' });
  check(r.erro && /BBCH/.test(r.texto), 'BBCH "abc" recusado');
  console.log('[40, 41, 43] leituras');
  r = await b.chamar('resumo_resultados', { estudo: 'E1', variavel: 'xyz' });
  check(r.erro && /Nenhuma avaliação tem a variável/.test(r.texto), 'resumo com variável que não existe diz que não existe');
  r = await b.chamar('listar_estudos', { busca: 'V2 Ensaios' });
  check(!r.erro && r.dados.total === 1, 'busca acha pela quadra');
  await b.gravar('registrar_desvio', { estudo: 'E1', descricao: 'Chuva forte', data: '2026-12-11' });
  r = await b.chamar('ver_estudo', { estudo: 'E1' });
  check(!r.erro && (r.dados.desvios || []).some((d) => d.descricao === 'Chuva forte'), 'ver_estudo traz os desvios');
  r = await b.chamar('ver_avaliacao', { estudo: 'E1', avaliacao: '2026-12-179' });
  check(r.erro, 'data "2026-12-179" não acha 17/12');
  console.log('[6.4.5] hora por campo da avaliação');
  {
    const T0 = Date.now() - 60000;
    b.mudarEstudo('E1', (st) => { const av = st.avaliacoes.find((x) => x.data.slice(0, 10) === D); av.obs = 'obs do colega'; av._ts = T0; av._tc = { _: T0, b: T0 - 5000, c: { obs: T0 } }; });
    r = await b.l({ parcela: 'T3R4', variavel: S, valor: 12 });
    const av = b.av();
    check(gravou(r) && av._tc && Number(av._tc._) === Number(av._ts) && Number(av._tc.c.obs) === T0 && Number(av._tc.b) === T0 - 5000 && av.obs === 'obs do colega',
      'nota do agente renova a hora da avaliação e mantém a hora do campo do colega');
  }
  console.log('[44] nota antiga guardada por tratamento');
  b.mudarEstudo('E1', (st) => { const av = st.avaliacoes.find((x) => x.data.slice(0, 10) === D); av.notas.T3 = { [S]: 40 }; });
  r = await b.l({ parcela: 'T3R1', variavel: S, valor: 44 });
  check(r.previa.erro && /já tem valor \(40\)/.test(r.previa.texto), 'lancar_notas não grava por cima da nota antiga (40)');
  console.log('[47, 48] criar_estudo');
  r = await b.chamar('criar_estudo', { quadra: 'V2 Ensaios', codigo: 'POS-01', tratamentos: [{ produto: 'A', dose: '1 L/ha' }, { produto: 'Ref', papel: 'positivo', dose: '1 L/ha' }] });
  check(!r.erro && (r.dados.avisos || []).some((x) => /contra T2/.test(x)), 'sem testemunha: aviso diz contra T2');
  r = await b.chamar('criar_estudo', { quadra: 'V2 Ensaios', codigo: 'PRE-01', plantio: '2026-11-01',
    tratamentos: [{ produto: 'Testemunha', papel: 'testemunha' }, { produto: 'A', dose: '1 L/ha', ingredienteAtivo: 'Azoxistrobina', obs: 'lote piloto' }],
    variaveis: [{ nome: 'Severidade (%)' }] });
  const t2p = !r.erro && r.dados.tratamentos[1];
  check(t2p && t2p.ingredienteAtivo === 'Azoxistrobina' && t2p.obs === 'lote piloto' && r.dados.detalhes.plantio === '2026-11-01' && r.dados.cultura === 'Soja', 'prévia mostra ingrediente ativo, obs e plantio; cultura vem da quadra');
  r = await b.chamar('criar_estudo', { quadra: 'V2 Ensaios', codigo: 'LAB-01', metodoAplicacao: 'lab', tratamentos: [{ produto: 'Testemunha', papel: 'testemunha' }, { produto: 'A', dose: '1 L/ha' }] });
  check(r.erro && /laboratório/.test(r.texto), 'método lab em quadra de campo recusado');
  const comData = (d) => b.chamar('criar_estudo', { quadra: 'V2 Ensaios', codigo: 'DAT-01', dataInicio: '2026-12-10', numAplicacoes: 1, avaliacoes: { inicio: D, intervaloDias: 7, numero: 2 },
    tratamentos: [{ produto: 'Testemunha', papel: 'testemunha' }, { produto: 'A', dose: '1 L/ha' }], variaveis: [{ nome: S }, { nome: 'Estande', datas: [d] }] });
  r = await comData('2027-02-01');
  check(r.erro && /Estande: 01\/02\/2027 não está na agenda/.test(r.texto), 'data de variável fora da agenda recusada, com a agenda na mensagem');
  r = await comData('2026-12-24');
  check(!r.erro, 'data de variável na agenda aceita');
  console.log('[32] rede caindo na gravação');
  b.falhar = (url) => { if (/:commit$/.test(url)) throw new Error('rede caiu'); return null; };
  r = await b.c({ parcela: 'T1R1', variavel: S, valor: 41 });
  b.falhar = null;
  check(r.final && r.final.erro && /pode ter entrado/.test(r.final.texto), 'diz que a gravação pode ter entrado, não "erro interno"');
  await b.fechar();

  console.log('[49] falha passageira do login do Google');
  let relogio = Date.now();
  b = await criarBancada({ relogio: () => relogio });
  await b.chamar('listar_estudos', {});
  relogio += 3400 * 1000; // o token do Google venceu (o do agente não): precisa renovar
  b.falhar = (url, o, resp) => (/securetoken/.test(url) ? resp(503, {}) : null);
  r = await b.chamar('listar_estudos', {});
  check(r.erro && /não precisa reconectar/.test(r.texto), '503 do Google não manda reconectar');
  b.falhar = null;
  console.log('[grav. 4] pedido grande demais');
  const grande = await fetch(b.base + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + b.token }, body: 'x'.repeat(210000) });
  check(grande.status === 413 && /grande demais/.test(await grande.text()), 'pedido de 210 KB responde 413 com mensagem');
  console.log('[revisão 2] permissão antiga depois da troca de senha');
  {
    const tokVelho = await b.conectar('rt-victor');
    await b.chamar('listar_estudos', {}, tokVelho);
    const tokNovo = await b.conectar('rt-victor-2');
    delete b.contas['rt-victor']; // a troca de senha desfaz o refresh token antigo
    relogio += 3400 * 1000; // dentro da validade da permissão do agente, fora da do token do Google
    const novo = await b.chamar('listar_estudos', {}, tokNovo);
    const velho = await b.chamar('listar_estudos', {}, tokVelho);
    check(!novo.erro && velho.erro && /Conecte de novo/.test(velho.texto), 'permissão antiga não usa o login da conexão nova');
  }
  await b.fechar();

  console.log('\n' + n + ' ok, ' + f + ' falha(s)');
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
