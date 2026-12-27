/* Relatório: estatística em quadros, sem despejo do motor (uso 13/12/2026).
 *
 * O relatório Word do estudo de campo com 8 avaliações saía com 939 páginas:
 * "Resultados estatísticos completos" era o JSON do motor campo a campo
 * ("Resultados › AV 1 › analise › tabela anova › 1 › F"), e o anexo repetia o
 * histórico inteiro e as notas das parcelas. Agora a estatística vem em
 * quadros (ANOVA, pressupostos, médias com letras, probit, sem a triagem forense) e o
 * anexo não repete o que já tem seção própria. O JSON inteiro segue no R.
 *
 * Rodar: node tests/test_relatorio_estatistica.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const C = require('../vendor/relatorio-core');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; console.log('  ok    ' + m); }

const anova = {
  ok: true,
  analise: {
    tipo_analise: 'ANOVA (uma via) em blocos', transformacao: '√(x) (proporção)', cv_percent: null,
    normalidade: { teste: 'Shapiro-Wilk', p: 0.8465 }, homogeneidade: { teste: 'Levene (mediana)', p: 0.2415 },
    tabela_anova: [
      { fonte: 'F1', gl: 1, sq: 18.88, qm: 18.88, F: 206.03, p: 6.7e-18 },
      { fonte: 'bloco', gl: 3, sq: 0.31, qm: 0.10, F: 7.9, p: 0.0011 },
      { fonte: 'Residual', gl: 3, sq: 0.27, qm: 0.09, F: null, p: null }
    ]
  },
  comparacao_medias: {
    tukey: { ordem: ['T2', 'T1'], medias_exibicao: { T1: 18.27, T2: 2.6375 }, letras: { T1: 'b', T2: 'a' } },
    scott_knott: { medias_exibicao: { T1: 18.27, T2: 2.6375 }, letras: { T1: 'b', T2: 'a' } }
  }
};
const probit = {
  ok: true,
  analise: { tipo_analise: 'Dose-resposta (regressão probit)', unidade: 'ppm', slope: 2.65, slope_se: 0.36, qui_quadrado: 30.62, p_qui_quadrado: 0.2018,
    doses_letais: [{ p: 0.1, dose: 8.5, ic_inf: 4.1, ic_sup: 12.9 }, { p: 0.5, dose: 25.84, ic_inf: 18.27, ic_sup: 33.94 }, { p: 0.9, dose: 78.55, ic_inf: 57.9, ic_sup: 124.67 }] }
};
const forense = { ok: true, aviso: 'Triagem estatística, não prova de fraude.', veredito: { nivel: 'SEM SINAIS RELEVANTES', resumo: 'Os testes executados não acusaram anomalia.' },
  achados: [{ nome: 'Duplicatas', estatistica: 'p=0,033', leitura: 'Dois pares iguais.', executado: true }, { nome: 'Não rodou', executado: false }] };
const tempo = { ok: true, kaplan_meier: { T1: [1, 2] } };

const study = {
  id: 'S01', codigo: 'EST-1', desenho: 'dbc', numRepeticoes: 2,
  avaliacoes: [{ id: 'a1', data: '2026-11-15', variaveis: ['Cercosporiose'], notas: { T1R1: { Cercosporiose: 18 } }, notasMeta: { T1R1: { por: 'M. Souza' } } }],
  audit: [{ action: 'Cadastro', nome: 'Responsável', iso: '2026-10-01' }]
};
const context = {
  schema: 'agracta-relatorio-1', generated: '2026-12-13T11:00:00Z',
  projection: { codigo: 'EST-1', local: 'L', quadra: 'Q', cultura: 'Milho', alvo: 'Cercosporiose', tratamentos: [{ id: 'T1', produto: 'Testemunha', dose: '', metodo: '—', testemunha: true }, { id: 'T2', produto: 'AGX', dose: '1 L/ha', metodo: 'Drone' }], resultados: [] },
  study,
  context: {},
  analysis: {
    motor: 'agracta-26', versao: 1,
    jobs: [
      { jobKey: 'a1|Cercosporiose', avId: 'a1', variavel: 'Cercosporiose', modo: 'analise' },
      { jobKey: 'p1|Mortalidade', variavel: 'Mortalidade', modo: 'analise' },
      { jobKey: '__forense__|Cercosporiose', variavel: 'Cercosporiose', modo: 'forense' },
      { jobKey: '__tempo__|Mortalidade', variavel: 'Mortalidade', modo: 'tempo' }
    ],
    results: { 'a1|Cercosporiose': anova, 'p1|Mortalidade': probit, '__forense__|Cercosporiose': forense, '__tempo__|Mortalidade': tempo }
  },
  forensics: []
};

const ss = C.sections(context, C.data(context));
const sec = t => ss.find(s => s.title === t);
const titulos = ss.map(s => s.title);

console.log('\n1. Quadros no lugar do despejo');
ok(!titulos.includes('Resultados estatísticos completos'), 'sem a seção do despejo campo a campo');
const av = sec('Análise de variância');
ok(av && av.headers.join('|') === 'Avaliação|Fonte|GL|SQ|QM|F|p', 'quadro de ANOVA com GL, SQ, QM, F e p');
ok(av.rows.map(r => r[1]).join(',') === 'Tratamento,Bloco,Resíduo', 'fontes em português');
ok(av.rows[0][6] === '<0,001' && av.rows[1][6] === '0,001', 'p pequeno vira <0,001');
ok(av.rows[2][5] === '' && av.rows[2][6] === '', 'resíduo sem F nem p');
const pr = sec('Pressupostos e transformação');
ok(pr && pr.rows[0][2] === '√(x) (proporção)' && /Shapiro-Wilk p=0,847/.test(pr.rows[0][4]) && /Levene/.test(pr.rows[0][5]), 'pressupostos com teste e p');
ok(pr.rows[0][3] === '—', 'CV ausente vira "—"');
const md = sec('Médias e agrupamentos');
ok(md && md.rows[0][1] === 'T2' && md.rows[0][2] === '2,64' && md.rows[0][3] === 'a' && md.rows[0][4] === 'a', 'médias na escala original, na ordem, com Tukey e Scott-Knott');
const pb = sec('Dose-resposta (probit)');
ok(pb && pb.rows.length === 2 && pb.rows[0][1] === 'CL50' && pb.rows[1][1] === 'CL90', 'probit: CL50 e CL90');
ok(pb.rows[0][2] === '25,84 ppm' && pb.rows[0][3] === '18,27 – 33,94 ppm', 'dose letal com IC 95% e unidade');
ok(!sec('Triagem forense') && !/forense|SEM SINAIS RELEVANTES|não prova de fraude/i.test(JSON.stringify(ss)), 'triagem forense fica no dossiê interno, fora do relatório');
/* Fechamento antigo guarda a triagem dentro do estudo; o pacote para R também sai sem ela e o estudo não é alterado. */
const fechado = JSON.parse(JSON.stringify(context));
fechado.study.estatisticaFinal = { jobs: fechado.analysis.jobs, results: fechado.analysis.results, pendencias: ['Triagem ao longo do tempo · Cercosporiose: ainda não calculada', 'AV 1 (01/12) · Cercosporiose: ainda não calculada'] };
fechado.forensics = { eventos: [{ id: 'a1', achados: [{ texto: 'sinal interno' }] }] };
const antes = JSON.stringify(fechado), saida = JSON.stringify(C.sections(fechado, C.data(fechado))) + JSON.stringify(C.rFiles(fechado, C.data(fechado)));
ok(!/forense|SEM SINAIS|Triagem ao longo|sinal interno/i.test(saida), 'fechamento antigo e pacote para R: sem a triagem');
ok(/AV 1 \(01\/12\) · Cercosporiose/.test(saida) && JSON.stringify(fechado) === antes, 'o resto do fechamento sai, e o estudo não muda');
const dm = sec('Demais resultados estatísticos');
ok(dm && dm.rows.some(r => /Kaplan|kaplan/.test(r[0])) && !dm.rows.some(r => /tabela anova/i.test(r[0])), 'o que não tem quadro fica no registro, o resto não se repete');
ok(titulos.indexOf('Análise de variância') < titulos.indexOf('Dados individuais das parcelas'), 'estatística antes dos dados individuais');

console.log('\n2. Anexo sem repetidos');
const anexo = sec('Anexo completo dos registros do estudo').rows;
ok(!anexo.some(r => /Histórico/.test(r[0])), 'anexo sem o histórico (já tem seção própria)');
ok(!anexo.some(r => /Avaliações › 1 › Notas/.test(r[0])), 'anexo sem as notas (já em Dados individuais)');
ok(anexo.some(r => /notasMeta|Autoria|Avaliações › 1 ›/.test(r[0])), 'o resto da avaliação continua no anexo');
ok(sec('Histórico e finalização').rows.length > 0, 'histórico continua na sua seção');
ok(context.study.audit && context.study.avaliacoes[0].notas, 'o estudo original não é alterado');

console.log('\n3. R continua completo');
const rf = C.rFiles(context, C.data(context));
ok(/tabela_anova/.test(rf.find(f => f.nome === 'registros_completos.json').text), 'JSON completo no pacote para R');

console.log('\n4. Testemunha sem método no relatório');
const integ = fs.readFileSync('integracoes.js', 'utf8');
ok(/metodo:\(\(typeof w\._tratSemAplicacao==='function'&&w\._tratSemAplicacao\(t\)\)\?'—':metodo\(st,qid,t\)\)/.test(integ), 'tratamento sem aplicação sai com "—"');

console.log('\n5. Testemunha "0 ppm" sem dose');
const ct = { projection: { codigo: 'X', tratamentos: [{ id: 'T1', produto: 'Água', dose: '0 ppm', testemunha: true }, { id: 'T2', produto: 'B', dose: '0 ppm' }], resultados: [] }, study: {}, context: {} };
const dz = C.sections(ct, C.data(ct)).find(s => s.title === 'Tratamentos e protocolo').rows.map(r => r[2]);
ok(dz[0] === '—' && dz[1] === '0 ppm', 'testemunha com "0 ppm" vira "—"; tratamento com 0 ppm fica');

console.log('\n6. Tukey é o padrão: Scott-Knott só com letras');
const soTukey = JSON.parse(JSON.stringify(context));
delete soTukey.analysis.results['a1|Cercosporiose'].comparacao_medias.scott_knott;
const mdT = C.sections(soTukey, C.data(soTukey)).find(s => s.title === 'Médias e agrupamentos');
ok(mdT && mdT.headers.join('|') === 'Avaliação|Tratamento|Média|Tukey', 'sem Scott-Knott calculado, só a coluna de Tukey');
ok(mdT.rows.every(r => r.length === 4) && mdT.rows[0][3] === 'a', 'linhas com a letra de Tukey e sem coluna vazia');
ok(md.headers.join('|') === 'Avaliação|Tratamento|Média|Tukey|Scott-Knott', 'estudo antigo com Scott-Knott guardado mantém as duas colunas');

console.log('\n' + n + ' ok');
