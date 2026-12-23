/* ACHADOS DO ANTIGRAVITY (leitura do código 5.8.8–5.9.4), conferidos um a um.
 *
 * Cada bloco reproduz um achado. Os que eram defeito falhavam antes da
 * correção; os que não procedem ficam aqui como prova de que não procedem.
 *
 * Rodar: node tests/test_achados_antigravity.js
 */
'use strict';
const fs = require('fs'), vm = require('vm');
let ok = 0, falhas = 0;
const S = t => console.log('\n' + t);
const ck = (cond, nome) => { if (cond) { ok++; console.log('  ok    ' + nome); } else { falhas++; console.log('  FALHA ' + nome); } };

S('1. Carimbo da avaliação (_avSigCarimbo)');
(function () {
  const c = require('./state-harness.cjs').createContext();
  require('./papel-fixture.cjs')(c, 'supervisor');
  c.AvaliacaoCore = require('../vendor/avaliacao-core.js');
  /* a grade de verdade lê os campos da tela; aqui a tela é de mentira */
  c._avSyncInputs = function () {};
  const av0 = { id: 'A1', data: '2026-12-10', tipo: '', variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: {}, notasMeta: {}, bruto: {}, notas: { T1R1: { Sev: '10' } }, obs: '', bbch: '', _ts: 1000 };
  const est = () => ({ id: 'S1', codigo: 'E1', numRepeticoes: 1, desenho: 'dbc', tratamentos: [{ id: 'T1', testemunha: true }], aplicacoes: [], avaliacoes: [JSON.parse(JSON.stringify(av0))] });
  c.data = { Q1: { estudos: [est()] } }; c.curV = 'Q1'; c.curSid = 'S1';
  const av = () => c.data.Q1.estudos[0].avaliacoes[0];
  const abre = () => { try { c.closeEventEdit && c.closeEventEdit(); } catch (e) {} c.openStudyEditAvaliacao('A1'); };
  /* A tem a cópia antiga; B já corrigiu a data da avaliação (carimbo 2000) */
  abre();
  c._avPersistNow(); /* sair de uma célula sem mudar nada */
  ck(av()._ts === 1000, 'abrir e sair do campo sem mudar nada não recarimba (obtido: _ts ' + av()._ts + ')');
  const b = JSON.parse(JSON.stringify(av0)); b.data = '2026-12-11'; b._ts = 2000;
  const m = c._mergeAval(JSON.parse(JSON.stringify(av())), b);
  ck(m.data === '2026-12-11', 'na mescla a data corrigida em B vence a cópia antiga de A (obtido: ' + m.data + ')');
  /* A → B → A pelo caminho de verdade (_avSetCell): cada célula editada grava a
     hora dela em notasMeta, e a mescla de notas é por célula. Não procede. */
  /* o que _avSetCell faz ao mudar a célula (a tela aqui é de mentira) */
  const digita = (v) => { c._avGrid.notas.T1R1.Sev = v; c._avTouchCell('T1R1', 'Sev'); c._avPersistNow(); };
  digita('12');
  const tsA = av()._ts;
  const nb = est(); nb.avaliacoes[0].notas.T1R1.Sev = '15'; nb.avaliacoes[0].notasMeta = { T1R1: { Sev: { ts: tsA + 1, user: 'B' } } }; nb.avaliacoes[0]._ts = tsA + 1;
  c.data = { Q1: { estudos: [nb] } };
  abre();
  digita('12');
  const vB = JSON.parse(JSON.stringify(nb.avaliacoes[0])); vB.notas.T1R1.Sev = '15';
  vB.notasMeta = { T1R1: { Sev: { ts: tsA + 1, user: 'B' } } };
  const m2 = c._mergeAval(JSON.parse(JSON.stringify(av())), vB);
  ck(m2.notas.T1R1.Sev === '12', 'A → B → A: o 12 de A vence o 15 de B na mescla (não procede: obtido ' + m2.notas.T1R1.Sev + ')');
})();

/* contexto do app inteiro, para os blocos que usam funções do app */
function app() {
  const c = require('./state-harness.cjs').createContext();
  require('./papel-fixture.cjs')(c, 'supervisor');
  c.AvaliacaoCore = require('../vendor/avaliacao-core.js');
  return c;
}
const notasDe = (vals) => { const n = {}; Object.keys(vals).forEach(t => vals[t].forEach((x, r) => { n[t + 'R' + (r + 1)] = Object.assign(n[t + 'R' + (r + 1)] || {}, { Sev: String(x) }); })); return n; };

S('2. Tukey-Kramer: letras e DMS com parcela perdida');
(function () {
  const Est = require('../estatistica.js');
  /* DBC 4 × 4, T4 perdida no bloco 4. T1 e T4 não diferem (4,20 ≤ DMS do par 4,54),
     mas as letras por intervalos davam T1 "a" e T4 "b". */
  const Y = [[10.5, 11.1, 10.2, 10.4], [13.1, 11.4, 11, 13.2], [13.6, 11.5, 16.7, 17], [17.4, 11.8, 14, 12.8]];
  const A = Est.anovaDBC(Y, { perdidas: [[3, 3]] });
  const q = Est.qTukey(A.k, A.glErro), dms = (i, j) => q * Math.sqrt(A.QMerro * A.vDif[i][j] / 2);
  const L = Est.letrasDaAnova(A, true), erradas = [];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const igual = Math.abs(A.mediasTrat[i] - A.mediasTrat[j]) <= dms(i, j) + 1e-12;
    const divide = [...L[i]].some(x => L[j].includes(x));
    if (igual !== divide) erradas.push('T' + (i + 1) + '×T' + (j + 1));
  }
  ck(!erradas.length, 'cada par com letra em comum ⇔ não difere pelo Tukey-Kramer (obtido: ' + (erradas.join(', ') || 'nenhum') + ')');
  ck(Math.abs(dms(0, 3) - dms(0, 1)) > 0.1, 'a DMS muda de par para par quando há parcela perdida');
  /* 400 ensaios sorteados (3 a 8 tratamentos, 3 ou 4 blocos, 1 ou 2 perdidas):
     a regra vale em todos, nos dois sentidos de "melhor" */
  let semente = 7; const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  let casos = 0, quebras = 0;
  for (let it = 0; it < 400; it++) {
    const k = 3 + Math.floor(rnd() * 6), r = 3 + Math.floor(rnd() * 2), Y = [];
    for (let i = 0; i < k; i++) { Y.push([]); for (let b = 0; b < r; b++) Y[i].push(10 + i * rnd() * 2 + rnd() * 3); }
    const perd = [[k - 1, r - 1]]; if (rnd() < 0.5) perd.push([0, 0]);
    let B; try { B = Est.anovaDBC(Y, { perdidas: perd }); } catch (e) { continue; }
    if (B.semResiduo) continue;
    const qq = Est.qTukey(B.k, B.glErro), d2 = (i, j) => qq * Math.sqrt(B.QMerro * B.vDif[i][j] / 2);
    [true, false].forEach(cres => {
      const LL = Est.letrasDaAnova(B, cres); casos++;
      for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) {
        if ((Math.abs(B.mediasTrat[i] - B.mediasTrat[j]) <= d2(i, j) + 1e-12) !== [...LL[i]].some(x => LL[j].includes(x))) { quebras++; return; }
      }
    });
  }
  ck(casos > 300 && quebras === 0, 'em ' + casos + ' casos sorteados, letra em comum ⇔ não difere (quebras: ' + quebras + ')');
  const R = analisarComPerdida(Est);
  ck(Array.isArray(R.dmsFaixa) && R.dmsFaixa[0] < R.dmsFaixa[1], 'analisar devolve a faixa de DMS do Tukey-Kramer (a folha dizia uma DMS só, a de grade completa)');
})();
function analisarComPerdida(Est) {
  const tempos = [7, 14], lanc = [], trs = ['T1', 'T2', 'T3'];
  const sv = { T1: [[20, 40], [22, 44], [19, 39], [21, 41]], T2: [[8, 15], [9, 16], [7, 14], [8, 15]], T3: [[4, 7], [5, 8], [4, 6], [0, 0]] };
  trs.forEach(t => sv[t].forEach((s, b) => s.forEach((v, k) => lanc.push({ trat: t, bloco: b + 1, tempo: tempos[k], valor: v }))));
  return Est.analisar({ tratamentos: trs, blocos: [1, 2, 3, 4], tempos, lancamentos: lanc, testemunha: 'T1', transformacao: 'sqrt', perdidas: [{ trat: 'T3', bloco: 4 }] });
}

S('3. AACPD com parcelas perdidas em datas diferentes (não procede no app)');
(function () {
  const c = app();
  /* A perda vale da data declarada em diante: a última data da série já tem
     todas as perdidas. A união que vai para a AACPD é a dessa data, que já
     passou pela conferência de grau de liberdade. */
  const mk = (id, reps, perdidas, vals) => ({ id, codigo: id, nome: id, numRepeticoes: reps, desenho: 'dbc', dataInicio: '2026-12-01',
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'A', dose: '1' }, { id: 'T3', produto: 'B', dose: '1' }],
    parcelasPerdidas: perdidas, aplicacoes: [{ id: 'ap1', data: '2026-12-01' }],
    avaliacoes: vals.map((v, k) => ({ id: 'a' + k, data: ['2026-12-08', '2026-12-15', '2026-12-22'][k], variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: {}, notas: notasDe(v) })) });
  const v3 = [{ T1: [10, 12, 11], T2: [5, 6, 4], T3: [3, 2, 4] }, { T1: [20, 22, 21], T2: [8, 9, 7], T3: [5, 4, 6] }, { T1: [30, 33, 31], T2: [12, 13, 11], T3: [7, 6, 8] }];
  const sA = mk('A3x3', 3, [{ key: 'T2R2', desde: '2026-12-15' }, { key: 'T3R1', desde: '2026-12-22' }], v3);
  const v2 = v3.slice(0, 2).map(v => ({ T1: v.T1.slice(0, 2), T2: v.T2.slice(0, 2), T3: v.T3.slice(0, 2) }));
  const sB = mk('B3x2', 2, [{ key: 'T2R2', desde: '2026-12-08' }, { key: 'T3R1', desde: '2026-12-15' }], v2);
  c.data = { Q1: { cultura: 'soja', estudos: [sA, sB] } };
  const pA = c._pranchaPayload('Q1', 'A3x3', 'Sev');
  const uniao = new Set(pA.perdidas.map(x => x[0] + ':' + x[1]));
  const ultima = pA.perdidas.filter(x => x[2] === pA.daa.length - 1).map(x => x[0] + ':' + x[1]);
  ck(!pA.erro && uniao.size === ultima.length && ultima.every(x => uniao.has(x)), '3×3, perdidas desde a 2ª e a 3ª data: a união é a perda da última data');
  const dB = c._pranchaDiag('Q1', 'B3x2').find(d => d.variavel === 'Sev');
  ck(dB && dB.datas === 1, '3×2 (exemplo do achado): a 2ª data, com as duas perdidas e sem GL no resíduo, sai da série; a AACPD não recebe a união que quebraria');
  const Est = require('../estatistica.js');
  let lancou = false; try { Est.analisar({ tratamentos: ['T1', 'T2', 'T3'], blocos: [1, 2], tempos: [0, 7], testemunha: 'T1', transformacao: 'sqrt', perdidas: [{ trat: 'T2', bloco: 2 }, { trat: 'T3', bloco: 1 }],
    lancamentos: [].concat(...['T1', 'T2', 'T3'].map((t, i) => [1, 2].map(b => [0, 7].map(d => ({ trat: t, bloco: b, tempo: d, valor: 10 + i + b + d })))).flat()) }); } catch (e) { lancou = true; }
  ck(lancou, 'o núcleo recusa a união impossível (só aconteceria com dado montado à mão)');
})();

S('4. Notas iguais em todas as parcelas (sem variação) no relatório e na planilha');
(function () {
  const c = app();
  const st = { id: 'S1', codigo: 'SV', nome: 'SV', numRepeticoes: 2, desenho: 'dbc', dataInicio: '2026-12-01', aplicacoes: [{ id: 'ap1', data: '2026-12-01' }],
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'A', dose: '1' }],
    avaliacoes: [{ id: 'a1', data: '2026-12-08', variaveis: ['Fito'], tipos: { Fito: 'escala' }, varcfg: {}, notas: { T1R1: { Fito: '0' }, T1R2: { Fito: '0' }, T2R1: { Fito: '0' }, T2R2: { Fito: '0' } } }] };
  c.data = { Q1: { cultura: 'soja', estudos: [st] } }; c.QLOCAL = { Q1: 'L1' }; c.LOCAIS = { L1: { nome: 'Teste' } };
  const jobs = c._bioestatJobs('Q1', st);
  const semVar = { ok: false, erro: 'Sem variação residual estimável (todas as notas iguais)' };
  const results = {}; jobs.forEach(j => { results[j.jobKey] = semVar; });
  c._bioAutoCache['Q1|S1'] = { sig: c._bioestatSignature(st), results };
  const linhas = c._bioestatStatSheet('Q1', st).slice(1);
  const status = [...new Set(linhas.map(l => l[6]))];
  ck(jobs.length > 0 && status.length === 1 && status[0] === 'SEM_VARIACAO', 'planilha: status SEM_VARIACAO (obtido: ' + status.join(', ') + ')');
  const RC = require('../vendor/relatorio-core.js');
  const ctxRel = { schema: 'agracta-relatorio-1', generated: '2026-12-23T12:00:00Z', projection: { codigo: 'SV', tratamentos: [], resultados: [] }, context: {}, forensics: [],
    study: JSON.parse(JSON.stringify(st)), analysis: { motor: 'x', versao: 1, jobs: jobs.map(j => ({ jobKey: j.jobKey, avId: j.avId, variavel: j.variavel, modo: 'analise' })), results } };
  const sec = RC.sections(ctxRel, RC.data(ctxRel));
  const est = (sec || []).find(x => /Estatística e investigação forense/.test(x.title || ''));
  const sit = est ? est.rows.map(r => r[1]) : [];
  ck(sit.length && sit.every(x => /^Sem variação/.test(x)), 'relatório: situação "Sem variação…" (obtido: ' + (sit[0] || '?') + ')');
})();

S('5. Covariável numa série de doses cuja variável vai para ANOVA (5.9.4)');
(function () {
  const c = app();
  const st = { id: 'S1', codigo: 'DOSE', numRepeticoes: 2, desenho: 'dbc', dataInicio: '2026-12-01', aplicacoes: [{ id: 'ap1', data: '2026-12-01' }],
    estatisticaPlanejada: { covariavel: { modo: 'variavel', variavel: 'Estande' } },
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'Produto X', dose: '100 mL/ha' }, { id: 'T3', produto: 'Produto X', dose: '200 mL/ha' }, { id: 'T4', produto: 'Produto X', dose: '400 mL/ha' }],
    avaliacoes: [
      { id: 'a0', data: '2026-11-30', variaveis: ['Estande'], tipos: { Estande: 'contagem' }, varcfg: {}, notas: { T1R1: { Estande: '30' }, T1R2: { Estande: '28' }, T2R1: { Estande: '31' }, T2R2: { Estande: '27' }, T3R1: { Estande: '29' }, T3R2: { Estande: '30' }, T4R1: { Estande: '26' }, T4R2: { Estande: '29' } } },
      { id: 'a1', data: '2026-12-08', variaveis: ['Severidade'], tipos: { Severidade: 'pct' }, varcfg: {}, notas: { T1R1: { Severidade: '40' }, T1R2: { Severidade: '42' }, T2R1: { Severidade: '20' }, T2R2: { Severidade: '22' }, T3R1: { Severidade: '12' }, T3R2: { Severidade: '10' }, T4R1: { Severidade: '5' }, T4R2: { Severidade: '6' } } }] };
  c.data = { Q1: { cultura: 'soja', estudos: [st] } }; c.QLOCAL = { Q1: 'L1' }; c.LOCAIS = { L1: { nome: 'Teste' } };
  const s = c.data.Q1.estudos[0];
  ck(!!c._doseSerieDoEstudo(s) && !c._bioestatSerieNaCurva('Q1', s, s.avaliacoes[1], 'Severidade'), 'cenário: série de doses, e Severidade (%) vai para ANOVA, não para a curva');
  const h = c._bioestatJobAoa('Q1', s, s.avaliacoes[1], 'Severidade')[0];
  ck(h.indexOf('Dose') < 0 && h.indexOf('Covariavel') >= 0, 'a tabela leva a covariável planejada (obtido: ' + h.slice(-3).join(', ') + ')');
})();

S('6. DAT/HAT com várias aplicações');
(function () {
  const c = app();
  const st = { id: 'S1', codigo: 'HAT', numRepeticoes: 1, aplicacoes: [{ id: 'p1', data: '2026-12-01' }, { id: 'p2', data: '2026-12-02' }], tratamentos: [{ id: 'T1', testemunha: true }], avaliacoes: [] };
  const av = { id: 'h24', data: '2026-12-02', momento: { unidade: 'HAT', valor: 24 } };
  const d = c.pD(c.isoToBR(av.data)), ap = c._aplicacoesOrdem(st);
  const m = c._momentoNaSerie(st, c.avMomento(av, null), d, ap[0]);
  ck(!/APL 2/.test(m.rotulo), '24 HAT da APL 1 lido no dia da APL 2 conta da APL 1 (obtido: ' + m.rotulo + ')');
  const av4 = { id: 'h4', data: '2026-12-02', momento: { unidade: 'HAT', valor: 4 } };
  ck(/APL 2/.test(c._momentoNaSerie(st, c.avMomento(av4, null), d, ap[0]).rotulo), '4 HAT no dia da APL 2 continua da APL 2');
  const sn = { id: 'S2', aplicacoes: [{ id: 'p1', data: '2026-12-01' }, { id: 'p2', data: '2026-12-08' }], avaliacoes: [
    { id: 'x1', data: '2026-12-08', variaveis: ['Sev'], momento: { unidade: 'DAT', valor: 7 } },
    { id: 'x2', data: '2026-12-15', variaveis: ['Sev'], momento: { unidade: 'DAT', valor: 7 } }] };
  const rows = c._sinergistaAssessments(sn).rows;
  ck(rows.length === 2, 'planilha do protocolo: 7 DAT da APL 1 e 7 DAT da APL 2 em linhas separadas (obtido: ' + rows.length + ' linha)');
})();

S('7. Parcela perdida no mapa e na grade da ficha');
(function () {
  const c = app();
  const st = { id: 'S1', codigo: 'MP', numRepeticoes: 2, desenho: 'dbc', dataInicio: '2026-12-01',
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'A', dose: '1' }],
    parcelasPerdidas: [{ key: 'T2R2', desde: '2026-12-05', motivo: 'trator' }], aplicacoes: [],
    avaliacoes: [{ id: 'a1', data: '2026-12-08', variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: {}, notas: { T1R1: { Sev: '10' }, T1R2: { Sev: '12' }, T2R1: { Sev: '4' }, T2R2: { Sev: '90' } } }] };
  /* máscara: a perdida ficou sem nota (o caso real) */
  const semNota = JSON.parse(JSON.stringify(st)); delete semNota.avaliacoes[0].notas.T2R2;
  c.data = { Q1: { estudos: [semNota] } }; c.curV = 'Q1'; c.curSid = 'S1';
  const m = c._mascaraContagem('Q1');
  ck(m.done === 3 && !m.partial && !m.empty, 'máscara: quadra avaliada conta 3 parcelas feitas e não espera a perdida (obtido: ' + JSON.stringify(m) + ')');
  /* grade da ficha: a perdida tem uma nota antiga (90) que não vale mais */
  c.data = { Q1: { estudos: [st] } };
  const h = c.avGridHtml(c.data.Q1.estudos[0].avaliacoes[0]);
  const linhaT2 = (h.match(/<tr><td class="av-tname"[^>]*>T2<\/td>[\s\S]*?<\/tr>/) || [''])[0];
  ck(/perdida/i.test(linhaT2) && !/>90</.test(linhaT2), 'grade da ficha marca a parcela perdida no lugar da nota antiga');
  ck(/>4<\/td><\/tr>/.test(linhaT2), 'e a média de T2 sai só da parcela lida (4) (obtido: ' + (linhaT2.match(/font-weight:700">([^<]*)</) || [])[1] + ')');
})();

S('8. Portão: sintaxe dos módulos e do agente');
(function () {
  const sh = fs.readFileSync('conferir.sh', 'utf8');
  const lacos = (sh.match(/^\s*for f in [^;]*;/gm) || []).join(' ');
  ck(/modulos\/\*\.js/.test(lacos) && /mcp\/\*\.cjs/.test(lacos) && /node --check "\$f"/.test(sh), 'a checagem de sintaxe passa por modulos/*.js e mcp/*.cjs (obtido: ' + lacos.replace(/\s+/g, ' ') + ')');
})();

S('9. Avaliação às cegas com os modelos da Plantec (só confere; delineamento intocado)');
(function () {
  const c = app();
  const trats = [1, 2, 3, 4].map(n => ({ id: 'T' + n, produto: 'P' + n, dose: n > 1 ? String(n) : '', testemunha: n === 1 }));
  const st = { id: 'S1', codigo: 'CEGO', numRepeticoes: 4, desenho: 'dbc', randomizado: true, tratamentos: trats, aplicacoes: [], avaliacoes: [] };
  c.data = { Q1: { estudos: [st] } };
  const antes = JSON.stringify(c.ensureStudyRandomizacao(c.data.Q1.estudos[0]).ordem);
  const rows = c._avRowsForStudy(JSON.parse(JSON.stringify(c.data.Q1.estudos[0])), true);
  const codigos = rows.map(r => String(r.parcela));
  ck(new Set(codigos).size === rows.length && new Set(rows.map(r => r.key)).size === rows.length, 'cada código da folha cega aponta para uma parcela só (16 códigos, 16 chaves)');
  ck(JSON.stringify(c.ensureStudyRandomizacao(c.data.Q1.estudos[0]).ordem) === antes, 'ler a ordem para a folha não muda a randomização gravada');
  const repA = rows.filter(r => r.rep === 1).map(r => r.parcela + '=' + r.tratId).join(' ');
  ck(repA === '1=T1 2=T2 3=T3 4=T4', 'FATO DO MODELO (não muda): na repetição A a parcela N é o tratamento N (' + repA + ')');
})();

S('10. Folha de gráficos (prancha): clima da aplicação e ingrediente ativo pelos campos de hoje');
(function () {
  const c = app();
  const notas = notasDe({ T1: [20, 22], T2: [8, 9] });
  const st = { id: 'S1', codigo: 'PR', nome: 'PR', numRepeticoes: 2, desenho: 'dbc', dataInicio: '2026-12-01',
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'Fungicida X', dose: '500 mL/ha', ingredienteAtivo: 'Azoxistrobina' }],
    aplicacoes: [{ id: 'ap1', data: '2026-12-01', inicio: { clima: { fonte: 'manual', temp: 24.5, umidade: 71, vento: 0 } } }],
    avaliacoes: [{ id: 'a1', data: '2026-12-08', variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: {}, notas },
                 { id: 'a2', data: '2026-12-15', variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: {}, notas: notasDe({ T1: [30, 33], T2: [10, 11] }) }] };
  c.data = { Q1: { cultura: 'soja', estudos: [st] } };
  const p = c._pranchaPayload('Q1', 'S1', 'Sev');
  const ap = (p.aplicacoes || [])[0] || {};
  ck(ap.temp === 24.5 && ap.ur === 71 && ap.vento === 0, 'clima da APL 1 na folha (antes: temp ' + ap.temp + ', UR ' + ap.ur + ', vento ' + ap.vento + ')');
  const t2 = (p.tratamentos || []).find(t => t.id === 'T2') || {};
  ck(t2.ia === 'Azoxistrobina', 'ingrediente ativo do T2 na folha (obtido: ' + t2.ia + ')');
})();

console.log('\n' + ok + ' ok, ' + falhas + ' falha(s)');
process.exit(falhas ? 1 : 0);
