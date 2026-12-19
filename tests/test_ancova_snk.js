/* COVARIÁVEL (ANCOVA) E TESTE SNK — TELAS E CAMINHO DO ESTUDO (5.5.4)
 *
 * O QUE ESTE TESTE PROTEGE
 *  1. Cadastro do estudo: "Teste de médias" e "Covariável" vão e voltam de
 *     estudo.estatisticaPlanejada; o padrão (Tukey, sem covariável) não grava nada.
 *  2. De onde vem a covariável de cada avaliação: a prévia da MESMA variável,
 *     ou a primeira leitura de outra (estande). A prévia e a própria leitura
 *     de origem ficam sem covariável; quadrado latino e subdividida também.
 *  3. A tabela que vai ao motor ganha a coluna Covariavel com o valor da
 *     parcela, e o pedido leva o teste escolhido e o nome da covariável.
 *  4. A Estatística lê a coluna, marca o papel e manda o nome ao motor; na
 *     análise conjunta, não.
 *  5. O teste escolhido vem na frente no cartão e no relatório, que ganha a
 *     coluna SNK.
 *
 * Os números do motor estão em tests/motor_ancova_snk.py.
 * Rodar: node tests/test_ancova_snk.js
 */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('node:assert/strict');
const est = fs.readFileSync('modulos/estatistica-estudo.js', 'utf8');
const cad = fs.readFileSync('modulos/cadastro-tela.js', 'utf8');
const sal = fs.readFileSync('modulos/cadastro-salvar.js', 'utf8');
const eng = fs.readFileSync('estatistica/app.js', 'utf8');
const html = fs.readFileSync('estatistica/index.html', 'utf8');
const exp = fs.readFileSync('modulos/exportar-estudo.js', 'utf8');
const fn = (src, n) => { const m = src.match(new RegExp('function ' + n + '\\([^]*?\\n}')); assert.ok(m, 'falta ' + n); return m[0]; };
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ok    ' + m); };

console.log('\n1. Cadastro do estudo');
{
  const els = {};
  const c = { esc: s => String(s).replace(/"/g, '&quot;'), document: { getElementById: id => els[id] || null } };
  vm.createContext(c);
  vm.runInContext(fn(cad, '_seVariaveisDoEstudo') + '\n' + fn(cad, '_seAnaliseEstatHtml') + '\n' + fn(cad, '_seAnaliseEstatLer'), c);
  const s = { avaliacoes: [{ variaveis: ['Severidade', 'Estande'] }, { variaveis: ['Severidade'] }] };
  const h = c._seAnaliseEstatHtml(s);
  ok(/id="seTesteMedias"/.test(h) && /value="snk"/.test(h) && /value="scott_knott"/.test(h), 'teste de médias com Tukey, SNK e Scott-Knott');
  ok(/value="tukey" selected/.test(h) && /value="" selected>Nenhuma/.test(h), 'padrão: Tukey e sem covariável');
  ok(/value="previa"/.test(h) && /value="var:Estande"/.test(h) && /value="var:Severidade"/.test(h), 'covariável: prévia ou uma variável do estudo');
  ok((h.match(/var:Severidade/g) || []).length === 1, 'variável repetida em duas avaliações aparece uma vez');
  ok(/antes da aplicação/.test(h), 'a dica diz para usar medida tomada antes da aplicação');
  const ws = { estatisticaPlanejada: { posteste: 'snk' } };
  els.seTesteMedias = { value: 'tukey' }; els.seCovariavel = { value: '' };
  c._seAnaliseEstatLer(ws);
  ok(!('estatisticaPlanejada' in ws), 'voltar ao padrão apaga o campo (o estudo fica igual ao de antes)');
  els.seTesteMedias = { value: 'snk' }; els.seCovariavel = { value: 'var:Estande' };
  c._seAnaliseEstatLer(ws);
  ok(ws.estatisticaPlanejada.posteste === 'snk' && ws.estatisticaPlanejada.covariavel.modo === 'variavel' && ws.estatisticaPlanejada.covariavel.variavel === 'Estande', 'SNK com estande grava os dois');
  els.seTesteMedias = { value: 'qualquer' }; els.seCovariavel = { value: 'previa' };
  c._seAnaliseEstatLer(ws);
  ok(ws.estatisticaPlanejada.posteste === 'tukey' && ws.estatisticaPlanejada.covariavel.modo === 'previa', 'valor desconhecido vira Tukey; prévia grava o modo');
  const h2 = c._seAnaliseEstatHtml({ avaliacoes: [], estatisticaPlanejada: { posteste: 'scott_knott', covariavel: { modo: 'variavel', variavel: 'Stand' } } });
  ok(/value="scott_knott" selected/.test(h2) && /value="var:Stand" selected/.test(h2), 'escolha gravada volta marcada, mesmo sem avaliação ainda');
  ok(/_seAnaliseEstatLer\(workingStudy\)/.test(sal), 'salvar o cadastro lê a análise planejada');
  ok(/h\+=_seAnaliseEstatHtml\(s\);/.test(cad), 'a seção entra no cadastro');
}

console.log('\n2. De onde vem a covariável');
const ctxEst = (extra) => {
  const c = Object.assign({ console, isoToBR: d => d.split('-').reverse().join('/'),
    _avEhPrevia: (st, av) => av.tipo === 'Prévia' }, extra || {});
  vm.createContext(c);
  vm.runInContext(['_bioestatPlano', '_bioestatPosteste', '_bioestatCovariavelFonte', '_bioestatCovariavelNome', '_bioCmpEscolhido'].map(k => fn(est, k)).join('\n'), c);
  return c;
};
const PV = { id: 'p', data: '2026-11-01', tipo: 'Prévia', variaveis: ['Severidade'] };
const E1 = { id: 'e', data: '2026-11-02', variaveis: ['Estande'] };
const A1 = { id: 'a1', data: '2026-11-15', variaveis: ['Severidade', 'Estande'] };
const A2 = { id: 'a2', data: '2026-11-25', variaveis: ['Severidade'] };
{
  const c = ctxEst();
  const st = { desenho: 'dbc', avaliacoes: [A2, A1, PV, E1], estatisticaPlanejada: { posteste: 'snk', covariavel: { modo: 'previa' } } };
  const f = c._bioestatCovariavelFonte(st, A1, 'Severidade');
  ok(f && f.av === PV && f.variavel === 'Severidade' && f.rotulo === 'Severidade (prévia)', 'prévia da mesma variável');
  ok(c._bioestatCovariavelFonte(st, PV, 'Severidade') === null, 'a prévia não tem covariável');
  ok(c._bioestatCovariavelFonte(st, A1, 'Estande') === null, 'variável sem prévia fica sem covariável');
  st.estatisticaPlanejada.covariavel = { modo: 'variavel', variavel: 'Estande' };
  const g = c._bioestatCovariavelFonte(st, A2, 'Severidade');
  ok(g && g.av === E1 && g.rotulo === 'Estande (02/11/2026)', 'outra variável: a primeira leitura dela, com a data');
  ok(c._bioestatCovariavelFonte(st, E1, 'Estande') === null && c._bioestatCovariavelFonte(st, A1, 'Estande') === null, 'a própria variável de origem não se ajusta por ela');
  for (const d of ['dql', 'subdividida', 'faixas']) ok(c._bioestatCovariavelFonte(Object.assign({}, st, { desenho: d }), A2, 'Severidade') === null, d + ': sem covariável');
  ok(c._bioestatCovariavelFonte({ avaliacoes: [A1] }, A1, 'Severidade') === null, 'estudo sem plano: nada muda');
  ok(c._bioestatPosteste(st) === 'snk' && c._bioestatPosteste({}) === 'tukey' && c._bioestatPosteste({ estatisticaPlanejada: { posteste: 'duncan' } }) === 'tukey', 'teste do estudo, Tukey quando não há');
  ok(c._bioestatCovariavelNome(st, { avId: 'a2', variavel: 'Severidade' }) === 'Estande (02/11/2026)', 'nome da covariável para o pedido');
  const cm = { tukey: { m: 't' }, snk: { m: 's', escolhido: true } };
  ok(c._bioCmpEscolhido(cm) === cm.snk && c._bioCmpEscolhido({ tukey: {} }) === null && c._bioCmpEscolhido({ scott_knott: { escolhido: true } }).escolhido, 'o escolhido vem na frente');
}

console.log('\n3. A tabela e o pedido que vão ao motor');
{
  const notas = { p: { 'T1|1': '20', 'T1|2': '30', 'T2|1': '22', 'T2|2': '' }, a1: { 'T1|1': '40', 'T1|2': '55', 'T2|1': '12', 'T2|2': '15' } };
  const c = ctxEst({ data: { Q: {} }, LOCAIS: {}, QLOCAL: {}, quadraNome: () => 'Q', studyCultura: () => 'Soja',
    _doseSerieDoEstudo: () => null, _avTipo: () => 'pct', _avRowKey: (t, r) => t + '|' + r, _bioestatDelineamentoExtras: () => null,
    _avNota: (av, k) => (notas[av.id] || {})[k.key] });
  vm.runInContext(fn(est, '_bioestatJobAoa'), c);
  const st = { id: 'S', codigo: 'S1', desenho: 'dbc', numRepeticoes: 2, tratamentos: [{ id: 'T1' }, { id: 'T2' }],
    avaliacoes: [PV, A1], estatisticaPlanejada: { covariavel: { modo: 'previa' } } };
  const aoa = c._bioestatJobAoa('Q', st, A1, 'Severidade');
  const iC = aoa[0].indexOf('Covariavel');
  ok(iC === aoa[0].length - 1, 'coluna Covariavel no fim do cabeçalho');
  ok(aoa.slice(1).map(r => r[iC]).join(',') === '20,30,22,', 'valor da prévia de cada parcela; parcela sem prévia vai vazia (o motor recusa dizendo qual)');
  const semPlano = c._bioestatJobAoa('Q', Object.assign({}, st, { estatisticaPlanejada: undefined }), A1, 'Severidade');
  ok(semPlano[0].indexOf('Covariavel') < 0 && semPlano[0].length === aoa[0].length - 1, 'sem plano, a tabela é a de antes');
  ok(c._bioestatJobAoa('Q', st, PV, 'Severidade')[0].indexOf('Covariavel') < 0, 'a prévia vai sem covariável');
}
{
  const c = { console, _bioAutoQueue: [], _bioAutoPending: {}, _currentUserName: () => '', _doseUnidadeMotor: () => '', LOCAIS: {}, QLOCAL: {}, quadraNome: () => 'Q',
    _bioestatEnsureFrame: () => {}, _bioestatPump: () => {}, _bioestatStatusNaTela: () => {}, _bioestatForenseTipo: () => 'cont',
    _avSentido: () => 'menor', _avCfgDoEstudo: () => null, _bioestatTestemunhaBase: () => 'T1', _bioestatDelineamentoPayload: () => 'dbc',
    _bioestatAoaCrescimento: a => a, isoToBR: d => d, _avEhPrevia: (st, av) => av.tipo === 'Prévia' };
  vm.createContext(c);
  vm.runInContext(['_bioestatPlano', '_bioestatPosteste', '_bioestatCovariavelFonte', '_bioestatCovariavelNome', '_bioestatEnfileirar'].map(k => fn(est, k)).join('\n'), c);
  const st = { id: 'S', desenho: 'dbc', avaliacoes: [PV, A1], estatisticaPlanejada: { posteste: 'snk', covariavel: { modo: 'previa' } } };
  c._bioestatEnfileirar('Q', 'S', st, 'Q|S', 'sig', [{ jobKey: 'a1|Severidade', avId: 'a1', variavel: 'Severidade', tipo: 'pct', aoa: [['h']] }], {}, [], []);
  const p = c._bioAutoQueue[0].payload;
  ok(p.posteste === 'snk' && p.covariavelNome === 'Severidade (prévia)', 'o pedido leva o teste e o nome da covariável');
}

console.log('\n4. A Estatística recebe a covariável');
{
  const c = { console };
  vm.createContext(c);
  vm.runInContext(['normCab', 'valorLinha', 'numBR', 'textoLimpo', 'linhasMatrizDeAoa', 'colunasBioensaioDeMatriz'].map(k => fn(eng, k)).join('\n'), c);
  const cab = ['Tratamento', 'Repeticao', 'Variavel', 'Valor', 'Covariavel'];
  const lin = c.linhasMatrizDeAoa([cab, ['T1', 1, 'Sev', '40', '20'], ['T2', 1, 'Sev', '12', '22,5']]);
  ok(lin[1].covariavel === '22,5', 'a linha guarda a covariável');
  const cols = c.colunasBioensaioDeMatriz(lin, 'Sev', false);
  const cc = cols.find(x => x.nome === 'covariavel');
  ok(cc && cc.valores.join('|') === '20|22,5', 'coluna covariavel com os valores');
  const sem = c.colunasBioensaioDeMatriz(c.linhasMatrizDeAoa([cab.slice(0, 4), ['T1', 1, 'Sev', '40']]), 'Sev', false);
  ok(!sem.some(x => x.nome === 'covariavel'), 'sem covariável no pedido, sem coluna');
}
{
  const fields = {}, elements = id => fields[id] || (fields[id] = { value: '', options: ['cont', 'tukey', 'snk', 'scott_knott'].map(value => ({ value })), disabled: false, click() {} });
  const c = { console, window: null, timers: [], setTimeout: f => c.timers.push(f), avisar: () => {}, linhasMatrizDeAoa: () => [{}], renderMatrizImportador: () => {},
    matrizLinhasFiltradas: () => [{ variavel: 'Sev' }], colunasBioensaioDeMatriz: () => [{ nome: 'tratamento' }, { nome: 'bloco' }, { nome: 'Sev' }, { nome: 'covariavel' }],
    preencherIdentificacaoSeVazia: () => {}, gerarIdAuditoria: () => '', setModo: () => {}, carregarColunas: (cols, roles) => { c.roles = roles; }, atualizarPipeline: () => ({ bloqueia: false }),
    _agractaEmitirResultado: () => {}, $: id => elements(id.slice(1)), document: { getElementById: elements } };
  c.window = c; vm.createContext(c);
  vm.runInContext(fn(eng, '_agEscala') + '\n' + fn(eng, '_agTipoResp') + '\n' + fn(eng, '__agractaHandoff'), c);
  c.__agractaHandoff({ aoa: [[1]], modo: 'analise', tipo: 'pct', delineamento: 'dbc', posteste: 'snk', covariavelNome: 'Severidade (prévia)' });
  ok(c.roles.covariavel === 'covariavel' && c.__agractaCovNome === 'Severidade (prévia)', 'papel da covariável marcado e nome guardado');
  ok(fields['opt-posteste'].value === 'snk', 'o teste do estudo vem marcado');
  c.__agractaHandoff({ aoa: [[1]], modo: 'analise', tipo: 'pct', delineamento: 'dbc', conjunta: { estudos: [] } });
  ok(!('covariavel' in c.roles) && c.__agractaCovNome === '', 'análise conjunta não leva covariável');
  ok(/opcoes\.nome_covariavel=window\.__agractaCovNome/.test(eng), 'o nome vai ao motor nas opções');
  ok(/\["covariavel","Covariável \(ANCOVA/.test(eng), 'papel Covariável na lista de papéis');
  ok(/<option value="snk">SNK \(Student-Newman-Keuls\)<\/option>/.test(html), 'SNK no seletor do teste de médias');
  ok(/"scott_knott","snk","dunn"/.test(eng) && /\["scott_knott","snk"\]\.forEach/.test(eng), 'o teste escolhido vem primeiro no resultado');
  ok(/function htmlCovariavel\(c\)/.test(eng) && /if\(a\.covariavel\) h\+=htmlCovariavel\(a\.covariavel\)/.test(eng), 'resultado mostra inclinação e CV sem e com a covariável');
}

console.log('\n5. Cartão, planilha e relatório');
{
  ok(/var cmp=cm\.controle\|\|_bioCmpEscolhido\(cm\)\|\|/.test(est), 'cartão do estudo: o teste escolhido na frente');
  ok((exp.match(/_bioCmpEscolhido\(cm\)/g) || []).length === 2, 'planilha: letras do teste escolhido');
  ok(/_bioestatCovariavelHtml\(a,nf,pf\)/.test(est), 'cartão mostra a covariável');
  const c = { console, esc: s => String(s), _pTxt: t => 'p=' + t };
  vm.createContext(c); vm.runInContext(fn(est, '_bioestatCovariavelHtml'), c);
  const nf = (x, d) => Number(x).toFixed(d).replace('.', ','), pf = x => String(x);
  const h = c._bioestatCovariavelHtml({ covariavel: { nome: 'Severidade (prévia)', inclinacao: 0.72, p_inclinacao: 0.001, cv_sem: 29.4, cv_com: 5.6 } }, nf, pf);
  ok(/Covariável Severidade \(prévia\): inclinação 0,720 \(p=0.001\) · CV sem ela 29,4%, com ela 5,6%/.test(h), 'linha da covariável no cartão');
  ok(c._bioestatCovariavelHtml({}, nf, pf) === '', 'sem covariável, nada');
}
{
  const C = require('../vendor/relatorio-core');
  const rel = { ok: true, analise: { tipo_analise: 'ANCOVA (uma via) em blocos', covariavel: { nome: 'Severidade (prévia)' }, normalidade: {}, homogeneidade: {},
    tabela_anova: [{ fonte: 'F1', gl: 1, sq: 1, qm: 1, F: 9, p: 0.01 }, { fonte: 'Covariável (Severidade (prévia))', gl: 1, sq: 5, qm: 5, F: 40, p: 0.0001 }, { fonte: 'Residual', gl: 5, sq: 1, qm: 0.2, F: null, p: null }] },
    comparacao_medias: { snk: { escolhido: true, ordem: ['T2', 'T1'], medias_exibicao: { T1: 40, T2: 12 }, letras: { T1: 'b', T2: 'a' } },
      tukey: { ordem: ['T2', 'T1'], medias_exibicao: { T1: 40, T2: 12 }, letras: { T1: 'b', T2: 'ab' } } } };
  const context = { schema: 'agracta-relatorio-1', generated: '2026-12-19T12:00:00Z', projection: { codigo: 'S1', tratamentos: [], resultados: [] },
    study: { id: 'S', codigo: 'S1', desenho: 'dbc', numRepeticoes: 2, avaliacoes: [{ id: 'a1', data: '2026-11-15', variaveis: ['Sev'] }] }, context: {},
    analysis: { motor: 'agracta-30', versao: 1, jobs: [{ jobKey: 'a1|Sev', avId: 'a1', variavel: 'Sev', modo: 'analise' }], results: { 'a1|Sev': rel } }, forensics: [] };
  const ss = C.sections(context, C.data(context));
  const md = ss.find(s => s.title === 'Médias e agrupamentos');
  ok(md && md.headers.join('|') === 'Avaliação|Tratamento|Média|Tukey|SNK', 'relatório com a coluna SNK ao lado do Tukey');
  ok(md.rows[0][4] === 'a' && md.rows[1][4] === 'b' && md.rows[0][3] === 'ab', 'letras de cada teste na sua coluna');
  ok(/ajustadas pela covariável/.test(md.text), 'o texto diz que as médias são ajustadas pela covariável');
  const av = ss.find(s => s.title === 'Análise de variância');
  ok(av && av.rows.some(r => /Covariável/.test(r[1])), 'a linha da covariável aparece na ANOVA do relatório');
}

console.log('\n' + n + ' ok');
