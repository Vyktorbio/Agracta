/* LOTE 6.0.0: achados da rodada de confirmação na 5.9.9 (26/12), no estudo
 * de teste TESTE-RODADA-2612 (dados fictícios).
 *   F1  dossiê mostrava o clima do modelo (22,7 °C) no lugar da medição
 *       digitada (26 °C) que a trilha grava; o relatório não dizia o clima.
 *   N1  emenda: campo cru "veiculo".
 *   N2  eixo do gráfico da tela "7 DAA → 7 DAA (APL 2)" (o exportado não muda).
 *   N3  "Falta variável de avaliação" abria o cadastro do protocolo.
 *   N4  "medição manual" em aplicador, bicos e pressão.
 *   N5  relatório: contexto repetido no anexo, mapa de solos campo a campo,
 *       vértices da quadra, chaves cruas ("versao", "[]").
 * Rodar: node tests/test_lote_600.js
 */
'use strict';
process.chdir(require('path').join(__dirname, '..'));
const fs = require('fs');
let ok = 0, falhas = 0;
const S = t => console.log('\n' + t);
const ck = (cond, nome) => { if (cond) { ok++; console.log('  ok    ' + nome); } else { falhas++; console.log('  FALHA ' + nome); } };
const H = require('./state-harness.cjs');

/* A aplicação do TESTE-RODADA-2612: digitado 26 °C, 70%, 5 km/h; o carimbo
   trouxe depois o modelo da hora (22,7 °C, 96%, 13,1 km/h). */
const apl = () => ({ id: 'ap1', data: '2026-12-15', hora: '08:00',
  carimbo: { clima: { fonte: 'openmeteo-hora', hora: '08:00', temp: 22.7, umidade: 96, vento: 13.1, chuva: 0.6, histor: true, instante: true } },
  condicoes: { temp: 26, umidade: 70, vento: 5, ventoDir: 'N', ceu: 'limpo', aplicador: 'TESTE', bicos: 'XR 110015', pressao: '2 bar',
    fonte: { temp: 'manual', umidade: 'manual', vento: 'manual', ventoDir: 'manual', ceu: 'manual', aplicador: 'manual', bicos: 'manual', pressao: 'manual' } } });

S('F1. Medição manual vale sobre o modelo');
const c = H.createContext();
require('vm').runInContext(fs.readFileSync('vendor/avaliacao-core.js', 'utf8'), c, { filename: 'vendor/avaliacao-core.js' });
(function () {
  const ci = c._aplClimaIni(apl());
  ck(ci.fonte === 'manual' && ci.temp === 26 && ci.umidade === 70 && ci.vento === 5, 'planilha e prancha: 26 °C, 70%, 5 km/h, medição manual (obtido: ' + JSON.stringify([ci.fonte, ci.temp, ci.umidade, ci.vento]) + ')');
  ck(ci.modelo && ci.modelo.temp === 22.7, 'o modelo segue junto, só como referência');
  const soModelo = apl(); soModelo.condicoes.fonte.temp = 'modelo'; soModelo.condicoes.fonte.umidade = 'modelo'; soModelo.condicoes.fonte.vento = 'modelo';
  ck(c._aplClimaIni(soModelo).temp === 22.7, 'nada digitado (só o que veio do modelo): continua o automático');
  const semFonte = apl(); delete semFonte.condicoes.fonte;
  ck(c._aplClimaIni(semFonte).temp === 26, 'registro antigo sem marca de fonte: o digitado vale');
  ck(c._aplClimaIni({ inicio: { clima: { temp: 27 } } }).temp === 27, 'sem condições digitadas: o do ▶ Iniciar');
})();
(function () {
  const R = require('../vendor/relatorio-core.js');
  const st = { id: 's', codigo: 'X', numRepeticoes: 1, tratamentos: [{ id: 'T1' }], aplicacoes: [apl()], avaliacoes: [] };
  const ctx = { projection: { codigo: 'X', tratamentos: [{ id: 'T1', produto: 'Testemunha', dose: '', metodo: '' }], resultados: [], avaliacoes: [] }, study: st, context: null };
  const ss = R.sections(ctx, R.data(ctx));
  const ap = ss.find(x => x.title === 'Aplicações e condução');
  const cel = ap && ap.rows[0][4];
  ck(ap && ap.headers[4] === 'Condições', 'relatório: coluna Condições na aplicação');
  ck(/^26 °C · 70% UR · vento 5 km\/h N · medição manual/.test(cel || ''), 'relatório: a medição digitada primeiro (obtido: ' + cel + ')');
  ck(/referência automática, modelo meteorológico: 22,7 °C/.test(cel || ''), 'relatório: o modelo aparece identificado como referência');
})();
(function () {
  let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('  (jsdom ausente: dossiê não conferido)'); return; }
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://agracta.test', runScripts: 'outside-only' }), w = dom.window;
  ['vendor/dose-core.js', 'vendor/ativos-en-core.js', 'vendor/conhecimento-core.js', 'vendor/avaliacao-core.js', 'integracoes.js'].forEach(p => w.eval(fs.readFileSync(p, 'utf8')));
  w.QLOCAL = { Q1: 'l' }; w.LOCAIS = { l: { nome: 'L' } }; w.ITENS = {}; w.quadraNome = id => id;
  const st = { id: 'S1', codigo: 'TESTE', numRepeticoes: 1, tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }], aplicacoes: [apl()], avaliacoes: [] };
  const p = w.agConhecimento.projetar('Q1', st, { cultura: 'Soja', estudos: [st] });
  const cl = p.aplicacoes[0].clima;
  ck(cl && cl.temp === 26 && cl.ur === 70 && cl.vento === 5 && cl.fonte === 'Medição manual', 'dossiê: 26 °C, 70%, 5 km/h, medição manual (obtido: ' + JSON.stringify(cl && [cl.temp, cl.ur, cl.vento, cl.fonte]) + ')');
  ck(cl && cl.referencia && cl.referencia.temp === 22.7 && cl.referencia.fonte === 'openmeteo-hora', 'dossiê: o modelo vai como referência identificada');
})();

S('N1. Emenda: "veículo da calda", não "veiculo"');
(function () {
  const PV = require('../vendor/protocolo-vivo-core.js');
  const antes = { tratamentos: [{ id: 'T1', produto: 'A', dose: '1' }] }, depois = { tratamentos: [{ id: 'T1', produto: 'A', dose: '1', veiculo: '' }] };
  const em = { mudancas: [{ campo: 'tratamentos', rotulo: 'Tratamento T1 alterado', de: 'T1', para: 'T1' }], retratoAnterior: antes };
  const ls = PV.mudancasLegiveis(em, depois);
  const txt = JSON.stringify(ls);
  ck(/veículo da calda/.test(txt) && !/: veiculo\)/.test(txt), 'campo com nome legível (obtido: ' + txt.slice(0, 200) + ')');
})();

S('N2. Eixo do gráfico da tela diz de qual aplicação é a 1ª ponta');
(function () {
  const st = c.normalizeStudy({ id: 'D1', codigo: 'DEMO', numRepeticoes: 1, dataInicio: '2026-12-04',
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'A', dose: '1' }],
    aplicacoes: [{ id: 'a1', data: '2026-12-04' }, { id: 'a2', data: '2026-12-11' }],
    avaliacoes: [{ id: 'v1', data: '2026-12-11', momento: { valor: 7, unidade: 'DAT' }, variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: { T1R1: { Sev: '10' }, T2R1: { Sev: '5' } } },
      { id: 'v2', data: '2026-12-18', momento: { valor: 7, unidade: 'DAT' }, variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: { T1R1: { Sev: '20' }, T2R1: { Sev: '6' } } }] });
  const svg = c._progressSvg(st, 'Sev', st.avaliacoes, 'T1', st.tratamentos);
  ck(/>7 DAA \(APL 1\)<\/text>/.test(svg) && />7 DAA \(APL 2\)<\/text>/.test(svg), 'pontas "7 DAA (APL 1)" e "7 DAA (APL 2)"');
  const um = c.normalizeStudy(Object.assign({}, st, { aplicacoes: [{ id: 'a1', data: '2026-12-04' }],
    avaliacoes: st.avaliacoes.map(a => Object.assign({}, a, { momento: null })) }));
  const svg1 = c._progressSvg(um, 'Sev', um.avaliacoes, 'T1', um.tratamentos);
  ck(!/APL 1/.test(svg1), 'uma aplicação só: sem "(APL 1)"');
  const prancha = fs.readFileSync('modulos/prancha-estudo.js', 'utf8') + fs.readFileSync('modulos/croqui-prancha.js', 'utf8');
  ck(!/\(APL 1\)/.test(prancha), 'gráficos exportados (prancha) sem mudança');
})();

S('N3. Só falta variável: o botão abre a avaliação');
(function () {
  const st = c.normalizeStudy({ id: 'S3', codigo: 'N3', numRepeticoes: 2, desenho: 'dbc',
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'A', dose: '1' }],
    avaliacoes: [{ id: 'auto_2026-12-29', data: '2026-12-29', variaveis: [], notas: {} }, { id: 'auto_2026-12-22', data: '2026-12-22', variaveis: [], notas: {} }] });
  const w3 = c._studyWorkflow('Q', st);
  ck(w3.protocolo.semVariavel === 'auto_2026-12-22', 'aponta a avaliação mais cedo sem variável');
  const h = c._studyWorkflowHtml('Q', 'S3', st);
  ck(/Abrir avaliação/.test(h) && /openStudyEditAvaliacao\(&#39;auto_2026-12-22&#39;\)|openStudyEditAvaliacao\('auto_2026-12-22'\)/.test(h) && !/Editar protocolo/.test(h), 'botão "Abrir avaliação", não "Editar protocolo"');
  const st2 = c.normalizeStudy(Object.assign({}, st, { codigo: '' }));
  ck(c._studyWorkflow('Q', st2).protocolo.semVariavel == null, 'faltando outra coisa também: continua o cadastro do protocolo');
})();

S('N4. "Medição manual" só no que se mede');
(function () {
  ck(c._aplCondRotFonte('temp', 'manual') === ' · medição manual', 'temperatura digitada: medição manual');
  ck(c._aplCondRotFonte('aplicador', 'manual') === '' && c._aplCondRotFonte('bicos', 'manual') === '' && c._aplCondRotFonte('pressao', 'manual') === '', 'aplicador, bicos e pressão: sem marca');
  ck(c._aplCondRotFonte('aplicador', 'anterior') === ' · da aplicação anterior', 'origem "da aplicação anterior" continua');
})();

S('N5. Relatório sem o registro cru repetido');
(function () {
  const R = require('../vendor/relatorio-core.js');
  const st = { id: 's', codigo: 'X', numRepeticoes: 1, tratamentos: [{ id: 'T1' }], aplicacoes: [apl()], avaliacoes: [], protocolo: { tamanhoParcela: '5x3 m' } };
  const context = { local: { id: 'locmxnle5ij171', nome: 'Agracta Vitrine' }, quadra: { id: 'V3', nome: 'V3', tipo: '', solo: { cartografico: { iso: '2026-12-14T18:16:00Z', ts: 1, escalaN: 250000, app: 'matriz', semCobertura: false, camada: 'geonode:x', classe: 'LVef3 - LATOSSOLO', Ordem: 'Latossolo', titulo: 'Mapa de solos do PR', escala: '1:250.000', unidades: [{ classe: 'LVef3' }] } } },
    geometria: [[-23.19, -51.17], [-23.19, -51.18], [-23.2, -51.18]] };
  const ctx = { projection: { codigo: 'X', tratamentos: [{ id: 'T1', produto: 'Testemunha', dose: '', metodo: '' }], resultados: [], avaliacoes: [] }, study: st, context,
    analysis: { versao: 1, geradoEm: '2026-12-26T18:50:00Z', motor: 'agracta-36', assinatura: 2288902280, pendencias: [], indisponiveis: [], jobs: [], results: {} } };
  const ss = R.sections(ctx, R.data(ctx));
  const sec = t => ss.find(x => x.title === t);
  const cx = sec('Contexto, ambiente e custos').rows, anexo = sec('Anexo completo dos registros do estudo').rows;
  ck(!anexo.some(r => /^Contexto/.test(r[0])), 'anexo sem o contexto (já na seção própria)');
  ck(!cx.some(r => /iso|escalaN|semCobertura|camada|unidades|Identificador/i.test(r[0])), 'contexto sem campos internos do mapa de solos nem ids');
  ck(cx.some(r => /Classe/.test(r[0]) && /LVef3/.test(r[1])) && cx.some(r => /Geometria/.test(r[0]) && /3 vértices/.test(r[1])), 'fica a classe do solo e o número de vértices');
  ck(!cx.some(r => String(r[1]).trim() === ''), 'sem linhas vazias');
  const dm = sec('Demais resultados estatísticos').rows;
  ck(dm.some(r => r[0] === 'Versão') && dm.some(r => r[0] === 'Código de conferência da análise') && dm.some(r => r[0] === 'Pendências' && r[1] === 'Nenhuma'), 'meta da análise com nomes legíveis e "Nenhuma" no lugar de "[]"');
  ck(sec('Protocolo registrado').rows.some(r => r[0] === 'Tamanho da parcela'), '"Tamanho da parcela", não "tamanhoParcela"');
  const rf = R.rFiles(ctx, R.data(ctx)), meta = rf.find(f => f.nome === 'metadados.csv').text;
  ck(/semCobertura/.test(meta) && /geometria/.test(meta), 'o pacote para R continua com o registro integral');
})();

console.log('\n' + ok + ' ok, ' + falhas + ' falha(s)');
process.exit(falhas ? 1 : 0);
