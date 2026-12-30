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
    _doseSerieDoEstudo: () => null, _bioestatSerieNaCurva: () => null, _avTipo: () => 'pct', _avRowKey: (t, r) => t + '|' + r, _bioestatDelineamentoExtras: () => null,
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
  ok(/var cmp=cm\.controle\|\|\(typeof _bioCmpEscolhido==='function'&&_bioCmpEscolhido\(cm\)\)\|\|/.test(est), 'cartão do estudo: o teste escolhido na frente');
  ok((exp.match(/_bioCmpEscolhido\(cm\)/g) || []).length === 2, 'planilha: letras do teste escolhido');
  ok(/_bioestatCovariavelHtml\(a,nf,pf\)/.test(est), 'cartão mostra a covariável');
  const c = { console, esc: s => String(s), _pTxt: t => 'p=' + t };
  vm.createContext(c); vm.runInContext(fn(est, '_bioestatCovariavelHtml'), c);
  const nf = (x, d) => Number(x).toFixed(d).replace('.', ','), pf = x => String(x);
  const h = c._bioestatCovariavelHtml({ covariavel: { nome: 'Severidade (prévia)', inclinacao: 0.72, p_inclinacao: 0.001, cv_sem: 29.46, cv_com: 5.62 } }, nf, pf);
  ok(/Covariável Severidade \(prévia\): inclinação 0,720 \(p=0.001\) · CV sem ela 29,46%, com ela 5,62%/.test(h), 'linha da covariável no cartão');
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

console.log('\n6. Resultado real do motor (DBC, prévia como covariável, SNK escolhido) na tela');
/* Saída de bioengine.decide.analisar para 4 tratamentos × 4 blocos, gerada
   pelo motor desta versão: SNK separa os quatro, o Tukey não. */
const REL = {"ok": true, "deteccao": {"resposta": "Sev", "tipo_resposta": "continua", "detalhe_resposta": "medida contínua, ex.: diâmetro, peso, taxa de crescimento", "desenho": {"tem_dose": false, "n_fatores": 1, "tem_bloco": true, "n_niveis": [4], "balanceado": true}}, "avisos": [], "descritiva": [{"tratamento": "T1", "n": 4, "media": 29.124999999999996, "dp": 8.944038983218562, "ep": 4.472019491609281, "mediana": 29.5, "min": 18.2, "max": 39.3, "cv": 30.70914672349721}, {"tratamento": "T2", "n": 4, "media": 26.4, "dp": 5.422791409105338, "ep": 2.711395704552669, "mediana": 25.35, "min": 21.5, "max": 33.4, "cv": 20.540876549641432}, {"tratamento": "T3", "n": 4, "media": 20.55, "dp": 7.303195647568718, "ep": 3.651597823784359, "mediana": 20.2, "min": 13.5, "max": 28.3, "cv": 35.538664951672594}, {"tratamento": "T4", "n": 4, "media": 17.65, "dp": 8.094648437908427, "ep": 4.047324218954214, "mediana": 17.15, "min": 9.0, "max": 27.3, "cv": 45.862030809679474}], "decisao": "Resposta CONTÍNUA. Verificadas normalidade dos resíduos (Shapiro-Wilk) e homogeneidade de variância (Levene). Pressupostos atendidos → ANOVA paramétrica. Covariável Sev (prévia) no modelo (ANCOVA): uma inclinação comum a todos os tratamentos, e as médias comparadas são as ajustadas para o valor médio da covariável. CV de 36,5% sem a covariável para 9,1% com ela.", "analise": {"tipo_analise": "ANCOVA (uma via) em blocos", "covariavel": {"nome": "Sev (prévia)", "media": 23.28125, "inclinacao": 0.8133996281920346, "ep_inclinacao": 0.06995743610979743, "p_inclinacao": 2.7260127087213385e-06, "significativa": true, "escala": "original", "qme_sem": 72.95618055555555, "qme_com": 4.5855988741369345, "gl_erro_sem": 9, "gl_erro_com": 8, "eficiencia_relativa": 15.909847886397781, "cv_sem": 36.453194009524616, "cv_com": 9.139081984153147, "paralelismo": {"F": 0.6964056338738669, "p": 0.5929757499235908, "gl": 3.0}, "p_tratamento_na_covariavel": 0.9849766815086737, "avisos": []}, "delineamento": "dbc", "formula": "y ~ C(F1) + C(bloco) + covariavel", "transformacao": null, "escala_usada": "original", "normalidade": {"n": 16, "teste": "Shapiro-Wilk", "estatistica": 0.9563752383353443, "p": 0.5967959534457179, "normal": true, "dagostino_p": 0.6750245734459481, "assimetria": -0.20276775421577226, "curtose": -0.9397938134690049}, "homogeneidade": {"k_grupos": 4, "teste": "Levene (mediana)", "estatistica": 0.5149562231031777, "p": 0.6797020401869269, "homogenea": true, "bartlett_p": 0.8800952719720889}, "pressupostos_ok": true, "tabela_anova": [{"fonte": "F1", "gl": 3.0, "sq": 283.94753359813546, "qm": 94.64917786604515, "F": 20.640527107565482, "p": 0.0004019276375090001, "omega2_parcial": 0.7864433756264961, "eta2_parcial": 0.885586111631557}, {"fonte": "bloco", "gl": 3.0, "sq": 6.52800372567802, "qm": 2.1760012418926733, "F": 0.4745293475548978, "p": 0.7085931622392257, "omega2_parcial": null, "eta2_parcial": null}, {"fonte": "Covariável (Sev (prévia))", "gl": 1.0, "sq": 619.9208340069008, "qm": 619.9208340069008, "F": 135.18863097757924, "p": 2.7260127087213372e-06, "omega2_parcial": null, "eta2_parcial": null}, {"fonte": "Residual", "gl": 8.0, "sq": 36.684790993095476, "qm": 4.5855988741369345, "F": null, "p": null, "omega2_parcial": null, "eta2_parcial": null}], "fatores_significativos": {"F1": {"p": 0.0004019276375090001, "significativo": true}}, "mse": 4.5855988741369345, "df_erro": 8, "cv_percent": 9.139081984153147, "n_observacoes": 16, "kruskal": null}, "posteste": "snk", "comparacao_medias": {"snk": {"metodo": "SNK (Student-Newman-Keuls) — médias ajustadas pela covariável", "alfa": 0.05, "medias": {"T1": 28.967403822037802, "T2": 25.38833421243615, "T3": 21.75484819925945, "T4": 17.61441376626665}, "erros_padrao": {"T1": 1.0707863635269672, "T2": 1.0742301346861165, "T3": 1.0757033725129745, "T4": 1.0707049481711368}, "ajustadas": true, "ajustadas_covariavel": true, "balanceado": true, "letras": {"T4": "a", "T3": "b", "T2": "c", "T1": "d"}, "ordem": ["T4", "T3", "T2", "T1"], "comparacoes": [{"g1": "T2", "g2": "T1", "diferenca": 3.5790696096016523, "ep_diferenca": 1.5159799204901756, "amplitude": 2, "q": 3.3388099104501547, "q_critico": 3.26118232289417, "dms": 3.4958559655368258, "p": 0.045894052324870094, "significativo": true, "parado_pela_amplitude_maior": false}, {"g1": "T3", "g2": "T1", "diferenca": 7.212555622778353, "ep_diferenca": 1.518726534333077, "amplitude": 3, "q": 6.716215033131472, "q_critico": 4.04103647198594, "dms": 4.3396764671909285, "p": 0.003652396481708453, "significativo": true, "parado_pela_amplitude_maior": false}, {"g1": "T3", "g2": "T2", "diferenca": 3.633486013176701, "ep_diferenca": 1.5261522742286084, "amplitude": 2, "q": 3.3669806645766704, "q_critico": 3.26118232289417, "dms": 3.5193134553224112, "p": 0.04448905824617999, "significativo": true, "parado_pela_amplitude_maior": false}, {"g1": "T4", "g2": "T1", "diferenca": 11.352990055771151, "ep_diferenca": 1.5142356332595541, "amplitude": 4, "q": 10.60307402474551, "q_critico": 4.528809636592173, "dms": 4.849115515813402, "p": 0.000318555308438051, "significativo": true, "parado_pela_amplitude_maior": false}, {"g1": "T4", "g2": "T2", "diferenca": 7.773920446169499, "ep_diferenca": 1.516524598810394, "amplitude": 3, "q": 7.249459544808182, "q_critico": 4.04103647198594, "dms": 4.3333845590994855, "p": 0.0022872183485957986, "significativo": true, "parado_pela_amplitude_maior": false}, {"g1": "T4", "g2": "T3", "diferenca": 4.140434432992798, "ep_diferenca": 1.5179529457500212, "amplitude": 2, "q": 3.857470381838343, "q_critico": 3.26118232289417, "dms": 3.500405769944891, "p": 0.025940172566099706, "significativo": true, "parado_pela_amplitude_maior": false}], "df_erro": 8.0, "mse": 4.5855988741369345, "medias_exibicao": {"T1": 28.967403822037802, "T2": 25.38833421243615, "T3": 21.75484819925945, "T4": 17.61441376626665}, "escala_teste": "original", "escolhido": true}, "tukey": {"metodo": "Tukey — médias ajustadas pela covariável", "alfa": 0.05, "medias": {"T1": 28.967403822037802, "T2": 25.38833421243615, "T3": 21.75484819925945, "T4": 17.61441376626665}, "erros_padrao": {"T1": 1.0707863635269672, "T2": 1.0742301346861165, "T3": 1.0757033725129745, "T4": 1.0707049481711368}, "ajustadas": true, "ajustadas_covariavel": true, "balanceado": true, "letras": {"T4": "a", "T3": "ab", "T2": "bc", "T1": "c"}, "ordem": ["T4", "T3", "T2", "T1"], "comparacoes": [{"g1": "T1", "g2": "T2", "diferenca": -3.5790696096016523, "ep_diferenca": 1.5159799204901756, "p_bruto": 0.16293374815056794, "ic_inf": -8.433770947124874, "ic_sup": 1.275631727921568, "p": 0.16293374815056794, "significativo": false}, {"g1": "T1", "g2": "T3", "diferenca": -7.212555622778353, "ep_diferenca": 1.518726534333077, "p_bruto": 0.0063042879457883005, "ic_inf": -12.076052584647627, "ic_sup": -2.349058660909079, "p": 0.0063042879457883005, "significativo": true}, {"g1": "T1", "g2": "T4", "diferenca": -11.352990055771151, "ep_diferenca": 1.5142356332595541, "p_bruto": 0.000318555308438051, "ic_inf": -16.202105571584553, "ic_sup": -6.503874539957749, "p": 0.000318555308438051, "significativo": true}, {"g1": "T2", "g2": "T3", "diferenca": -3.633486013176701, "ep_diferenca": 1.5261522742286084, "p_bruto": 0.15853122185334922, "ic_inf": -8.520762808087088, "ic_sup": 1.253790781733687, "p": 0.15853122185334922, "significativo": false}, {"g1": "T2", "g2": "T4", "diferenca": -7.773920446169499, "ep_diferenca": 1.516524598810394, "p_bruto": 0.003969353105262585, "ic_inf": -12.630366035403407, "ic_sup": -2.9174748569355913, "p": 0.003969353105262585, "significativo": true}, {"g1": "T3", "g2": "T4", "diferenca": -4.140434432992798, "ep_diferenca": 1.5179529457500212, "p_bruto": 0.09770521180970904, "ic_inf": -9.001454091912283, "ic_sup": 0.7205852259266861, "p": 0.09770521180970904, "significativo": false}], "df_erro": 8.0, "mse": 4.5855988741369345, "medias_exibicao": {"T1": 28.967403822037802, "T2": 25.38833421243615, "T3": 21.75484819925945, "T4": 17.61441376626665}, "escala_teste": "original"}}};
{
  const src = require('./_fonte_app.cjs')();
  const pega = nome => { const i = src.indexOf('function ' + nome + '('); assert.ok(i >= 0, 'falta ' + nome);
    let j = i, d = 0, viu = false; for (; j < src.length; j++) { if (src[j] === '{') { d++; viu = true; } else if (src[j] === '}') { d--; if (viu && d === 0) { j++; break; } } } return src.slice(i, j); };
  const ctx = { String, Number, Math, isFinite, JSON, parseFloat, parseInt, Object, isNaN, Date, isoToBR: x => x, data: {} };
  ctx.window = ctx; vm.createContext(ctx);
  ['esc', '_bioestatTestes','_bioestatPTexto','_pNum','_bioestatFonte','_bioestatSubdivididaHtml','_bioestatP', '_bioestatRotuloDose', '_bioestatDoseHtml', '_bioestatCurvaContinuaHtml', '_bioestatDecisaoHtml', '_pTxt', '_cvClassePG', '_bioestatResumoCard',
   'studyTestemunha', '_bioestatTestemunhaBase', '_bioCmpEscolhido', '_bioestatCovariavelHtml'].forEach(k => vm.runInContext(pega(k), ctx));
  const h = ctx._bioestatResumoCard({ variavel: 'Sev', date: '2026-11-15', jobKey: 'a1|Sev', avId: 'a1' }, REL);
  ok(/SNK \(Student-Newman-Keuls\) — médias ajustadas pela covariável/.test(h), 'cartão diz que é SNK com médias ajustadas');
  const letra = t => (h.match(new RegExp('>' + t + '</td>[^]*?<b[^>]*>([a-z]+)</b>')) || [])[1];
  ok(letra('T1') === 'd' && letra('T3') === 'b', 'cartão mostra as letras do SNK, não as do Tukey');
  ok(/Covariável Sev \(prévia\): inclinação/.test(h) && /CV sem ela/.test(h), 'cartão mostra a covariável e o CV sem e com ela');
}
{
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<!doctype html><div id="out"></div>');
  const src = fs.readFileSync('estatistica/app.js', 'utf8');
  const pega = nome => { const i = src.indexOf('function ' + nome + '('); assert.ok(i >= 0, 'falta ' + nome);
    let j = i, d = 0, viu = false; for (; j < src.length; j++) { if (src[j] === '{') { d++; viu = true; } else if (src[j] === '}') { d--; if (viu && d === 0) { j++; break; } } } return src.slice(i, j); };
  const ctx = { document: dom.window.document, console, Number, Math, String, Object, JSON, isFinite, ULTIMA_EXECUCAO: { papeis: { fatores: ['tratamento'] } },
    desenharBarras: () => {}, nomesFatoresExibicao: () => ({ F1: 'tratamento' }) };
  vm.createContext(ctx);
  vm.runInContext(src.match(/const el = [^\n]*/)[0].replace('const el', 'var el'), ctx);
  ['secao', 'chip', 'fmt', 'fmtP', 'esc', 'classeCV', 'colunaTestemunha', 'celulaRelativo', 'motivosRelativo', 'tabelaEquivalencia', 'htmlCovariavel', 'renderComparacoes', 'renderAnova']
    .forEach(k => { try { vm.runInContext(pega(k), ctx); } catch (e) { throw new Error(k + ': ' + e.message); } });
  const out = dom.window.document.getElementById('out');
  ctx.renderAnova(out, REL);
  const txt = out.textContent;
  ok(/ANCOVA \(uma via\) em blocos/.test(txt) && /Covariável \(Sev \(prévia\)\)/.test(txt), 'Estatística: ANCOVA e a linha da covariável na tabela');
  ok(/CV sem a covariável/.test(txt) && /Eficiência relativa/.test(txt) && /Inclinação comum aos tratamentos/.test(txt), 'Estatística: quadro da covariável');
  const h3 = [...out.querySelectorAll('h3')].map(x => x.textContent);
  ok(h3.indexOf('SNK (Student-Newman-Keuls) — médias ajustadas pela covariável') >= 0, 'Estatística: SNK como resultado principal');
  const det = out.querySelector('details.analise-secundaria > summary');
  ok(det && /Tukey/.test(det.textContent), 'Estatística: Tukey fica logo abaixo, recolhido, como referência');
}

console.log('\n' + n + ' ok');
