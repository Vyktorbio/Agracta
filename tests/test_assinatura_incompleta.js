/* AVALIAÇÃO INCOMPLETA NÃO É ASSINADA (Victor, 21/12: "Bloquear").
 *
 * Antes o app pedia a assinatura logo depois de salvar qualquer nota, sem
 * conferir se a avaliação estava completa, e a tela de assinar só mostrava a
 * data: a Prévia do DEMO-COMPLETO-01 ficou assinada com 10 campos pendentes.
 * Agora a assinatura é recusada enquanto houver campo pendente, com a lista do
 * que falta; parcela perdida e variável não avaliada saem da conta.
 *
 * Rodar: node tests/test_assinatura_incompleta.js
 */
'use strict';
const assert = require('node:assert/strict');
const ctx = require('./state-harness.cjs').createContext();
ctx.AssinaturaCore = require('../vendor/assinatura-core.js');
ctx.EventosCore = require('../vendor/eventos-core.js');
ctx.AvaliacaoCore = require('../vendor/avaliacao-core.js');
ctx.save = ctx.cloudSave = ctx.openStudyDetail = () => {};
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const avisos = []; ctx.alert = (m) => avisos.push(String(m));
ctx._authUser = { uid: 'a', email: 'a@x.com', displayName: 'Ana' };
function estudo(notas, extra) {
  const av = Object.assign({ id: 'v', data: '2026-12-18', variaveis: ['Sev'], tipos: { Sev: 'pct' }, notas, carimbo: {} }, extra || {});
  const st = { id: 's', numRepeticoes: 2, tratamentos: [{ id: 'T1' }, { id: 'T2' }], avaliacoes: [av], parcelasPerdidas: [] };
  ctx.data = { q: { estudos: [st] } };
  return { st, av };
}

/* incompleta: 1 de 4 parcelas sem nota */
let { av, st } = estudo({ T1R1: { Sev: '10' }, T1R2: { Sev: '12' }, T2R1: { Sev: '3' } });
avisos.length = 0;
ctx.assinarAvaliacao('q', 's', 'v');
ctx.rubricaConfirm();
ok(!av.carimbo.assinatura && !av.carimbo.rubrica, 'avaliação com campo pendente não é assinada');
ok(avisos.length === 1 && /Assinatura bloqueada: 1 campo pendente/.test(avisos[0]) && /T2R2|T2b/.test(avisos[0]) && /Sev: vazio/.test(avisos[0]),
  'o aviso diz quantos campos faltam e quais');

/* parcela perdida sai da conta: assina */
st.parcelasPerdidas.push({ key: 'T2R2', desde: '2026-12-17', motivo: 'trator' });
avisos.length = 0;
ctx.assinarAvaliacao('q', 's', 'v');
ctx.rubricaConfirm();
ok(av.carimbo.assinatura && av.carimbo.assinatura.por === 'a@x.com' && !avisos.length, 'com a parcela perdida declarada, a avaliação completa é assinada');

/* variável marcada como não avaliada sai da conta */
({ av } = estudo({ T1R1: { Sev: '10' }, T1R2: { Sev: '12' }, T2R1: { Sev: '3' }, T2R2: { Sev: '4' } },
  { variaveis: ['Sev', 'Desfolha'], tipos: { Sev: 'pct', Desfolha: 'pct' }, varcfg: { Desfolha: { naoAvaliar: true } } }));
avisos.length = 0;
ctx.assinarAvaliacao('q', 's', 'v');
ctx.rubricaConfirm();
ok(av.carimbo.assinatura && !avisos.length, 'variável marcada como não avaliada não trava a assinatura');

/* ficou incompleta entre abrir e confirmar: recusa */
({ av } = estudo({ T1R1: { Sev: '10' }, T1R2: { Sev: '12' }, T2R1: { Sev: '3' }, T2R2: { Sev: '4' } }));
avisos.length = 0;
ctx.assinarAvaliacao('q', 's', 'v');
ctx.data.q.estudos[0].avaliacoes[0].variaveis.push('Fito');
ctx.rubricaConfirm();
ok(!av.carimbo.assinatura, 'mudou antes de confirmar: não assina');

const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'modulos', 'registro-bpl.js'), 'utf8');
ok(/!_avPendentesAssinatura\((curV,curSid|_qv,_qs),av\)\.length\) assinarAvaliacao/.test(src), 'ao salvar avaliação incompleta, o app não pede assinatura');
ok(/Motivo obrigatório \(BPL\)/.test(src) && /titulo:'Correção de nota'[\s\S]{0,400}semCancelar:true[\s\S]{0,200}obrigatorio:true/.test(src), 'correção de nota já lançada pede o motivo em campo obrigatório do app (antes: prompt até 3 vezes)');

console.log('Assinatura de avaliação incompleta: ' + n + ' verificações OK.');
