'use strict';
/* ANÁLISE: PRÉVIA NO DIA DA APLICAÇÃO SEM % DE CONTROLE NEM TUKEY; SUBAMOSTRA
   DESTOANTE COM ALERTA NA HORA; CV ALTO COM A PARCELA QUE MAIS PESA.
 *
 * Achados de uso (09/12/2026):
 *
 *  11. A PRÉVIA FEITA NO DIA DA 1ª APLICAÇÃO, antes de pulverizar, saía com %
 *      de controle e letras de Tukey, como resultado. A prévia só era
 *      reconhecida com data ANTERIOR à aplicação. Agora também a do mesmo dia
 *      com hora anterior ao início, e a marcada "Prévia" no tipo. Na prévia o
 *      teste continua, lido como "as parcelas partiram iguais?".
 *  12. "45" NO LUGAR DE "4,5" NUMA SUBAMOSTRA passou calado e levou o CV a 46%.
 *      A regra antiga (média ± 2,5 DP) nunca dispara com 3 a 8 amostras. Agora
 *      compara com a mediana das outras, pede confirmação ao sair da parcela, e
 *      o CV > 30% aponta a parcela que mais pesa no erro.
 *
 * Rodar: node tests/test_analise_previa_subamostra.js
 */
const assert = require('node:assert/strict');
const fs = require('fs');
const c = require('./state-harness.cjs').createContext();
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };
const esc = s => String(s);

/* Estudo: 3 tratamentos × 3 blocos; 1ª aplicação em 20/11 às 09:00. */
const trat = ['T1', 'T2', 'T3'];
function notas(vals) { const o = {}; trat.forEach((t, i) => [1, 2, 3].forEach((r, j) => { o[t + 'R' + r] = { Sev: vals[i][j] }; })); return o; }
const plano = [[10, 11, 12], [10, 12, 11], [11, 10, 12]];
function av(id, data, extra) { return Object.assign({ id, data, variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas: notas(plano) }, extra || {}); }
const study = {
  id: 'S', codigo: 'EST', numRepeticoes: 3, tratamentos: trat.map((id, i) => ({ id, produto: 'P' + i, testemunha: i === 0, papelControle: i === 0 ? 'testemunha' : 'experimental' })),
  aplicacoes: [{ id: 'A1', data: '2026-11-20', hora: '09:00', inicio: { hora: '09:10' } }, { id: 'A2', data: '2026-11-27' }],
  avaliacoes: []
};
const eh = a => c._avEhPrevia(study, a);

console.log('\n11. Prévia');
ok(c.TIPOS_AVALIACAO[0] === 'Prévia', 'tipo de avaliação tem "Prévia"');
ok(eh(av('a', '2026-11-19')), 'data anterior à 1ª aplicação: prévia (como antes)');
ok(eh(av('b', '2026-11-20', { hora: '07:30' })), 'mesmo dia, lida antes do início (09:10): prévia');
ok(!eh(av('c', '2026-11-20', { hora: '15:00' })), 'mesmo dia, lida depois do início: não é prévia');
ok(!eh(av('d', '2026-11-20')), 'mesmo dia sem hora: não presume prévia');
ok(eh(av('e', '2026-11-20', { tipo: 'Prévia' })), 'mesmo dia marcada "Prévia": prévia');
ok(!eh(av('f', '2026-11-27', { tipo: 'Prévia' })), 'marcada "Prévia" depois da 1ª aplicação: não vale (já houve produto)');
const semApl = Object.assign({}, study, { aplicacoes: [] });
ok(c._avEhPrevia(semApl, av('g', '2026-11-19', { tipo: 'Prévia' })) && !c._avEhPrevia(semApl, av('h', '2026-11-19')),
  'sem aplicação registrada ainda: a marcação "Prévia" basta');
ok(c._avHoraPrimeiraAplicacao(study, c._avBaseAplicacao(study)) === '09:10', 'hora de início vem do ▶ Iniciar da 1ª aplicação');

const previa = av('PV', '2026-11-20', { hora: '07:30' });
const depois = av('D7', '2026-11-27', { notas: notas([[30, 32, 31], [5, 6, 4], [9, 45, 10]]) });
study.avaliacoes = [previa, depois];
ok(c._avMetodoEficacia(study, previa, 'Sev').metodo === 'previa', 'a prévia do dia não tem método de eficácia');
ok(c._avEficacia(study, previa, 'Sev', 'T2', 10, 11) === null, 'sem % de controle na prévia');
const cont = av('C', '2026-11-27', { tipos: { Sev: 'contagem' } }), pvc = av('PC', '2026-11-20', { hora: '08:00', tipos: { Sev: 'contagem' } });
study.avaliacoes.push(cont, pvc);
ok(c._avPreviaDe(study, cont, 'Sev') === pvc && c._avMetodoEficacia(study, cont, 'Sev').metodo === 'ht', 'contagem posterior usa a prévia do dia (Henderson & Tilton)');
ok(c._avPreviaDe(study, pvc, 'Sev') === null, 'a prévia não tem prévia');
study.avaliacoes = [previa, depois];

const cardPv = c._bioestatRapidoCard({ avId: 'PV', variavel: 'Sev', date: '2026-11-20' }, study);
ok(/· prévia/.test(cardPv) && /Prévia \(antes da 1ª aplicação\)/.test(cardPv), 'cartão da prévia diz que é prévia e o que se espera');
ok(!/<th>Grupo<\/th>/.test(cardPv) && !/Tukey 5%/.test(cardPv), 'cartão da prévia: sem letras de Tukey');
ok(/partida homogênea|partiram diferentes/.test(cardPv), 'o teste vira leitura de partida');
const cardD = c._bioestatRapidoCard({ avId: 'D7', variavel: 'Sev', date: '2026-11-27' }, study);
ok(/<th>Grupo<\/th>/.test(cardD) && /Tukey 5%/.test(cardD) && !/· prévia/.test(cardD), 'avaliação depois da aplicação: letras como sempre');
ok(!/prévia imediata/.test(cardD), '"prévia imediata" virou "resultado imediato" (não confunde com a prévia)');

const snap = c._statSnapshot(study);
const iPv = snap.itens.find(i => i.avId === 'PV'), iD = snap.itens.find(i => i.avId === 'D7');
ok(iPv && iPv.previa === true && Object.keys(iPv.stat.letras).length === 0, 'retrato da finalização: prévia marcada e sem letras');
ok(iD && !iD.previa && Object.keys(iD.stat.letras).length === 3, 'retrato: as demais seguem com letras');

study.avaliacoes = [previa];
const pr0 = c._pranchaDatas(study, 'Sev', study.tratamentos, 3, c._pranchaBase(study).data);
study.avaliacoes = [previa, depois];
const pr = c._pranchaDatas(study, 'Sev', study.tratamentos, 3, c._pranchaBase(study).data);
ok(pr.usadas.length === 1 && pr.usadas[0].av.id === 'D7', 'prancha: a prévia do dia (DAA 0) não entra como resultado');
ok(pr0.usadas.length === 1 && pr0.usadas[0].av.id === 'PV', 'prancha: só com a prévia, ela ainda aparece (nada some calado)');

const semHora = av('SH', '2026-11-20');
ok(c._avDiaAplicacaoSemHora(study, semHora) && !c._avDiaAplicacaoSemHora(study, previa) && !c._avDiaAplicacaoSemHora(study, depois),
  'dia da 1ª aplicação sem hora: o app pergunta "é prévia?" em vez de presumir');
ok(!c._avDiaAplicacaoSemHora(study, av('HT', '2026-11-20', { momento: { valor: 1, unidade: 'HAT' } })), 'com momento declarado (1 HAT) não pergunta: é resultado');
study.avaliacoes.push(semHora);
ok(/stat-previa-q/.test(c._bioestatRapidoCard({ avId: 'SH', variavel: 'Sev', date: '2026-11-20' }, study)), 'cartão estatístico pergunta também');
study.avaliacoes = [previa, depois];

console.log('\n12. CV alto e subamostra destoante');
const st = c.statDBC(study, depois, 'Sev');
ok(st.cv > 30, 'o 45 leva o CV acima de 30% (' + Math.round(st.cv) + '%)');
ok(st.maiorResiduo.tratId === 'T3' && st.maiorResiduo.rep === 2 && st.maiorResiduo.valor === 45, 'maior resíduo aponta T3, bloco 2');
const alerta = c._statCvAlerta(study, st);
ok(/muito alto/.test(alerta) && /T3b \(bloco B, campo 3B\)/.test(alerta) && /45 contra média/.test(alerta) && /% do erro/.test(alerta), 'alerta de CV cita a parcela: ' + alerta.slice(0, 70) + '…');
ok(c._statCvAlerta(study, c.statDBC(study, previa, 'Sev')) === '', 'CV baixo: sem alerta');
ok(/stat-cv-alerta/.test(cardD), 'o alerta aparece no cartão de resultado');

const o = c._avSubOutlierInfo(['4,1', '4,6', '45']);
ok(o && o.i === 2 && o.msg === '⚠ Confira: 45 (amostra 3) contra 4,1 e 4,6 nesta parcela.', 'com 3 subamostras o 45 é pego: ' + (o && o.msg));
ok(c._avSubOutlierInfo(['4', '5', '6']) === null && c._avSubOutlierInfo(['0', '0', '12']) === null, 'variação normal (e amostra doente entre sadias) não alarma');
ok(c._avSubOutlierInfo(['40', '45', '4']) === null, 'amostra baixa não alarma: folha sadia entre doentes é comum');
ok(c._avSubOutlierInfo(['10', '11', '9', '10', '12', '10', '11', '9', '10', '60']).i === 9, 'muitas amostras: continua pegando');

c._avGrid = { variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: { Sev: { sub: 3 } }, notas: {}, bruto: { T3R2: { Sev: { sub: ['4,1', '4,6', '45'] } } } };
let perguntas = 0, resposta = false;
c.confirm = () => { perguntas++; return resposta; };
ok(c._avSubConfirma('T3R2', 'Sev') === false && perguntas === 1, 'sair da parcela pede confirmação; Cancelar volta para corrigir');
resposta = true;
ok(c._avSubConfirma('T3R2', 'Sev') === true && c._avSubConfirma('T3R2', 'Sev') === true && perguntas === 2, 'OK mantém e não pergunta de novo pelos mesmos valores');
c._avGrid.bruto.T3R2.Sev.sub = ['4,1', '4,6', '4,5'];
ok(c._avSubConfirma('T3R2', 'Sev') === true && perguntas === 2, 'corrigido: segue sem perguntar');

const src = fs.readFileSync('app.js', 'utf8');
ok(/_avAutoConfereSaida\(a\)\) return;/.test(src) && /delta>0 && !_avAutoConfereSaida\(a\)/.test(src), 'modo automático confere ao deixar a última amostra');
ok(/av-previa-tag/.test(src), 'lista de avaliações do estudo marca a prévia');
const ep = fs.readFileSync('estudo-pagina.js', 'utf8');
ok(/r\.eficacia==='previa'\|\|r\.eficacia==='nenhum'/.test(ep) && /item\.previa/.test(ep), 'dossiê: troca de testemunha não recalcula controle na prévia; retrato marca a prévia');

console.log('\n' + n + ' verificações ok');
