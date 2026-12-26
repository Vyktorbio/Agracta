/* Revisão geral do código (20/12/2026), lote 2: defeitos confirmados na leitura
 * de sincronização, registro BPL e estatística, trancados aqui.
 *
 * Rodar: node tests/test_revisao_lote_2.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }
function fatia(fonte, ini, fim) {
  const i = fonte.indexOf(ini), j = fonte.indexOf(fim, i + ini.length);
  assert.ok(i >= 0 && j > i, 'não achei o trecho ' + ini);
  return fonte.slice(i, j);
}
const ler = f => fs.readFileSync(f, 'utf8');

/* ---- Campo apagado não volta na mescla ---- */
{
  const codigo = fatia(ler('modulos/sync-mescla.js'), 'function _mescla2(', 'function _mergeCampos(');
  const c = { _mergeCarimbo(a, b) { return a || b; }, Math };
  vm.createContext(c); vm.runInContext(codigo, c);
  const local = { id: 'av1', _ts: 2000, data: '2026-12-20' };
  const nuvem = { id: 'av1', _ts: 1000, data: '2026-12-20', hora: '08:00', momento: { valor: 24, unidade: 'HAT' }, obs: 'x' };
  const m = c._mescla2(local, nuvem, 2000, 1000);
  ok(!('hora' in m) && !('momento' in m), 'hora e momento limpos no lado mais novo não voltam do mais velho');
  ok(m.obs === 'x', 'campo fora da lista continua somando os dois lados');
  const m2 = c._mescla2(nuvem, local, 1000, 2000);
  ok(!('hora' in m2) && !('momento' in m2), 'vale nos dois sentidos');
  const m3 = c._mescla2({ _ts: 3000, hora: '09:00' }, nuvem, 3000, 1000);
  ok(m3.hora === '09:00' && !('momento' in m3), 'valor novo continua vencendo');
}

/* ---- Recusar a pendência de outra pessoa não a sobe ---- */
{
  const sync = ler('firebase-sync.js'), mescla = ler('modulos/sync-mescla.js');
  ok(/if\(semAlheio\)window\._cloudSemUniao=true;/.test(sync) && /finally\{window\._cloudSemUniao=false;\}/.test(sync),
    'a leitura que recusou a pendência alheia avisa o cloudApply');
  ok(/var _soAqui=!\(typeof window!=='undefined'&&window\._cloudSemUniao\)/.test(mescla),
    'com o aviso, o cloudApply não mescla de volta o que só existe aqui');
}

/* ---- Parcela perdida e "não se avalia" não são nota faltando ---- */
{
  const fonte = ler('modulos/estatistica-estudo.js');
  const codigo = fatia(fonte, 'function _avCelulaFora(', '/* Avaliações da variável que têm alguma nota');
  const notas = { T1R1: { Sev: '10' }, T1R2: { Sev: '12' }, T2R1: { Sev: '30' } };
  const c = {
    window: {}, isNaN, parseFloat, parseInt, Math, String,
    _avRowKey(t, r) { return t + 'R' + r; },
    _avNota(av, row, v) { return (av.notas[row.key] || {})[v]; }
  };
  c.window.AvaliacaoCore = {
    naoAplicavel() { return false; },
    perdida(st, row) { return row.key === 'T2R2' ? { key: 'T2R2' } : null; }
  };
  vm.createContext(c); vm.runInContext(codigo, c);
  const st = { tratamentos: [{ id: 'T1' }, { id: 'T2' }], numRepeticoes: 2 };
  ok(c._avNotasFaltando(st, { notas }, 'Sev') === 0, 'a parcela perdida não deixa a avaliação incompleta');
  c.window.AvaliacaoCore.perdida = () => null;
  ok(c._avNotasFaltando(st, { notas }, 'Sev') === 1, 'sem a perda, a nota que falta continua contando');
  ok((fonte.match(/_avCelulaFora\(/g) || []).length >= 4, 'pendência, prancha e AACPD usam a mesma regra');
}

/* ---- Apagar tratamento rechaveia tudo que é por parcela ---- */
{
  const codigo = fatia(ler('modulos/cadastro-salvar.js'), 'function _remapTratIds(', '/* Quantas notas de campo');
  const c = { Object, Array, String, Math, Number, parseInt, Date, isFinite }; vm.createContext(c); require('./_agora_ts.js')(vm, c);
  vm.runInContext(fatia(ler('modulos/sync-mescla.js'), 'function _celTs(', '/* LEITURA DUPLA: hora em que') + codigo, c);
  /* a parcela que saiu fica vazia, com a hora da troca: ausente, a nuvem devolvia a nota (26/12) */
  const vazia = l => !l || Object.values(l).every(x => x === '');
  const st = {
    tratamentos: [{ id: 'T1' }, { id: 'T2' }, { id: 'T3' }],
    parcelasPerdidas: [{ key: 'T3R2', desde: '2026-11-05' }, { key: 'T2R1', desde: '2026-11-05' }],
    avaliacoes: [{
      notas: { T1R1: { S: 1 }, T2R1: { S: 2 }, T3R1: { S: 3 } },
      notasMeta: { T3R1: { S: { por: 'a' } } },
      avaliadores: { A: { notas: { T2R1: { S: 2 }, T3R1: { S: 3 } } }, B: { notas: { T3R1: { S: 4 } }, bruto: { T3R1: { S: 'x' } } } }
    }]
  };
  c._remapTratIds(st, { T1: 'T1', T2: null, T3: 'T2' });
  const a = st.avaliacoes[0];
  ok(a.notas.T2R1.S === 3 && vazia(a.notas.T3R1), 'notas rechaveadas (como antes)');
  ok(a.notasMeta.T2R1.S.por === 'a' && !a.notasMeta.T3R1.S.por, 'a meta das notas acompanha');
  ok(a.avaliadores.A.notas.T2R1.S === 3 && vazia(a.avaliadores.A.notas.T3R1), 'a grade do avaliador A acompanha, e a do apagado sai');
  ok(a.avaliadores.B.notas.T2R1.S === 4 && a.avaliadores.B.bruto.T2R1.S === 'x', 'a do avaliador B também');
  ok(st.parcelasPerdidas.length === 1 && st.parcelasPerdidas[0].key === 'T2R2', 'a parcela perdida acompanha o tratamento; a do apagado sai');
}

/* ---- Depois da execução, a ordem das parcelas não é sorteada de novo ---- */
{
  const fonte = ler('modulos/delineamento.js');
  const codigo = fatia(fonte, "var REP_LETTERS=", 'function _parseCampoCode(') +
    fatia(fonte, 'function _campoCode(', '\n') + '\n' +
    fatia(fonte, 'function _studyProtocolKey(', 'function ') +
    fatia(fonte, 'function _rzAjustarAposExecucao(', 'function randomizacaoToText(');
  const trilha = [];
  const c = {
    Math, parseInt, String, Object, Array,
    normalizeStudy(s) { return s; },
    _rzExecucaoRegistrada() { return true; },
    logStudyAuditInObject(st, a, d, x) { trilha.push({ a, d, x }); },
    buildRandomizacao() { throw new Error('não devia sortear de novo'); },
    delineamentoPendencia() { return null; }, _rzConfereDesenho() { return false; }
  };
  vm.createContext(c); vm.runInContext(codigo, c);
  const ordem = [
    { parcela: 1, tratId: 'T2', tratNum: 2, rep: 1, campo: '2A' }, { parcela: 2, tratId: 'T1', tratNum: 1, rep: 1, campo: '1A' },
    { parcela: 3, tratId: 'T1', tratNum: 1, rep: 2, campo: '1B' }, { parcela: 4, tratId: 'T2', tratNum: 2, rep: 2, campo: '2B' }
  ];
  const st = { tratamentos: [{ id: 'T1' }, { id: 'T2' }, { id: 'T3' }], numRepeticoes: 2, randomizado: true,
    randomizacao: { key: 'T1,T2|rep=2', ordem: ordem.slice(), modelo: 'gerada' } };
  const rz = c.ensureStudyRandomizacao(st);
  ok(rz.ordem.slice(0, 4).map(p => p.tratId + p.rep).join() === 'T21,T11,T12,T22', 'as parcelas instaladas ficam onde estavam');
  ok(rz.ordem.length === 6 && rz.ordem[4].tratId === 'T3' && rz.ordem[4].parcela === 5, 'o tratamento novo entra no fim');
  ok(rz.key === 'T1,T2,T3|rep=2', 'a chave passa a ser a do estudo de agora');
  ok(trilha.length === 1 && /mantida depois da execução/.test(trilha[0].d), 'o ajuste vai para a trilha');
  c.ensureStudyRandomizacao(st);
  ok(trilha.length === 1, 'reabrir não registra de novo');
}

/* ---- Coluna de avaliação assinada não muda por fora ---- */
{
  const codigo = fatia(ler('modulos/avaliacao.js'), 'function _avColunaBloqueio(', 'function avRenameCol(');
  const c = { _avReopen: null, estudoFinalizado(s) { return !!(s.finalizacao && s.finalizacao.em); } };
  vm.createContext(c); vm.runInContext(codigo, c);
  const st = { avaliacoes: [{ id: 'a1', variaveis: ['Sev'], carimbo: { rubrica: 'x' } }, { id: 'a2', variaveis: ['Sev'] }] };
  ok(/assinada/.test(c._avColunaBloqueio(st, 'Sev')), 'avaliação assinada com a coluna: recusa');
  ok(c._avColunaBloqueio(st, 'Outra') === '', 'coluna sem avaliação assinada: segue');
  c._avReopen = { avid: 'a1' };
  ok(c._avColunaBloqueio(st, 'Sev') === '', 'a avaliação reaberta com motivo não bloqueia a si mesma');
  ok(/finalizado/.test(c._avColunaBloqueio({ finalizacao: { em: 'x' }, avaliacoes: [] }, 'Sev')), 'estudo finalizado: recusa');
  ok(/porParcela\(x\.notas\); porParcela\(x\.bruto\);/.test(ler('modulos/avaliacao.js')), 'renomear passa também pelas grades dos avaliadores');
}

/* ---- Estudo finalizado: a avaliação abre só para leitura ---- */
{
  const av = ler('modulos/avaliacao.js');
  ok(/var locked=finalizado \|\| \(signed && !forceUnlock && !reopened\);/.test(av), 'finalizado trava o editor, assinado ou não');
  ok(/estudoFinalizado\(study\)\) return; \/\* estudo travado/.test(av), 'a gravação automática não escreve em estudo finalizado');
  ok(/estudoFinalizado\(_st\)\)\{[^}]*reabra o estudo/.test(ler('modulos/trilha-avaliacao.js')), 'reabrir avaliação recusa em estudo finalizado');
  ok(/else if\(_avReopen && _avReopen\.avid===av\.id\)\{[\s\S]{0,400}_avBaseGuardar\(_avBase\);/.test(av),
    'reabrir depois de abrir guarda a reabertura no aparelho (para a recuperação apagar a assinatura)');
}

/* ---- Estatística e relatório ---- */
{
  ok(/w\.studyTestemunha\(st\)/.test(ler('integracoes.js')), 'o dossiê usa a mesma testemunha-base do resto do app');
  const ex = ler('modulos/exportar-estudo.js');
  ok(/function _bioestatCacheAtual\(/.test(ex) && /_bioestatLetters\(qid,s,av,v\)\{\s*\n\s*var c=_bioestatCacheAtual/.test(ex),
    'saídas rápidas só usam resultado calculado com os dados de agora');
  const rel = ler('vendor/relatorio-core.js');
  ok(/pv\?'':txt\(\(tk\.letras/.test(rel), 'o relatório não mostra letras na prévia');
  ok(/previas:_pv/.test(ler('estudo-pagina.js')), 'a página do estudo diz ao relatório quais avaliações são prévia');
}

/* ---- Avaliações do mesmo dia não viram uma só no motor ---- */
{
  const codigo = fatia(ler('modulos/estatistica-estudo.js'), 'function _bioestatDataRotulo(', 'function _bioestatEixoTempo(');
  const c = { String, isoToBR(d) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; } };
  vm.createContext(c); vm.runInContext(codigo, c);
  const a1 = { id: 'a1', data: '2026-12-02', momento: { valor: 1, unidade: 'HAT' } }, a2 = { id: 'a2', data: '2026-12-02', momento: { valor: 2.5, unidade: 'HAT' } },
        a3 = { id: 'a3', data: '2026-12-05' }, a4 = { id: 'a4', data: '2026-12-05', hora: '14:30' };
  const st = { avaliacoes: [a1, a2, a3, a4, { id: 'a5', data: '2026-12-09' }] };
  ok(c._bioestatDataRotulo(st, a1) === '02/12/2026 · 1 HAT' && c._bioestatDataRotulo(st, a2) === '02/12/2026 · 2,5 HAT', 'mesmo dia: o momento separa as leituras');
  ok(c._bioestatDataRotulo(st, a4) === '05/12/2026 · 14:30' && /^05\/12\/2026 · AV \d$/.test(c._bioestatDataRotulo(st, a3)), 'sem momento: a hora, ou o número da avaliação');
  ok(c._bioestatDataRotulo(st, st.avaliacoes[4]) === '09/12/2026', 'dia com uma avaliação só: a data de sempre');
  ok((ler('modulos/estatistica-estudo.js').match(/_bioestatDataRotulo\(study,a\)|_bioestatDataRotulo\(study,av\)/g) || []).length === 2, 'a tabela da análise e a da triagem usam o rótulo');
}

/* ---- Carimbo de mescla com a hora do servidor ---- */
{
  ok(!/ITENS_TS\[id\]=Date\.now\(\)/.test(ler('modulos/itens.js')) && !/_delItens\[id\]=Date\.now\(\)/.test(ler('modulos/itens.js')), 'itens');
  ok(!/a\._ts=Date\.now\(\)|novo\._ts=Date\.now\(\)/.test(ler('protocolo-avaliacoes.js')), 'esquema de avaliação do protocolo');
  ok(/closeEventEdit\(\)/.test(fatia(ler('modulos/ndvi-gps.js'), 'function navStart(', 'function _navHud(')), 'navegar fecha o editor pelo caminho de sempre');
}
console.log('Revisão, lote 2: ' + n + ' verificações ok.');
