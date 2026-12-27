/* Revisão do zero (20/12/2026), lote 4 (5.7.6): defeitos confirmados na
 * releitura completa do código, trancados aqui.
 *
 * Rodar: node tests/test_revisao_lote_4.js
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

/* ---- DIC não é analisado como DBC na ANOVA rápida ---- */
{
  const codigo = fatia(ler('modulos/estatistica-estudo.js'), 'function statDBC(', '/* POR QUE ESTA AVALIAÇÃO NÃO TEM ESTATÍSTICA.');
  const Y = { T1: [10, 14, 9, 13], T2: [12, 17, 11, 16], T3: [15, 19, 13, 18] };
  const c = {
    Math, String, parseFloat, parseInt, isNaN, Infinity, Object,
    _avRowKey(t, r) { return t + 'R' + r; },
    _avNota(av, row) { return Y[row.tratId][row.rep - 1]; },
    _fpval() { return 0.5; }, _qtukey() { return 3.5; },
    _tukeyLetters() { return {}; }, _avSentido() { return 'menor'; },
    _statDQL() { return null; }, estudoTemReplicacao() { return { ok: true }; }
  };
  vm.createContext(c); vm.runInContext(codigo, c);
  const base = { tratamentos: [{ id: 'T1' }, { id: 'T2' }, { id: 'T3' }], numRepeticoes: 4 };
  const dbc = c.statDBC(Object.assign({ desenho: 'dbc' }, base), {}, 'Sev');
  const dic = c.statDBC(Object.assign({ desenho: 'dic' }, base), {}, 'Sev');
  ok(dbc.dfe === 6 && dbc.dfb === 3, 'DBC: erro com (t−1)(r−1) graus de liberdade');
  ok(dic.dfe === 9 && dic.dfb === 0 && dic.SSb === 0, 'DIC: sem bloco, erro com t(r−1) graus de liberdade');
  ok(Math.abs(dic.SSe - (dbc.SSe + dbc.SSb)) < 1e-9, 'DIC: o que seria "bloco" fica no resíduo');
}

/* ---- Relatório mostra as médias do dado desbalanceado e do Dunn ---- */
{
  global.window = undefined;
  const RC = require('../vendor/relatorio-core.js');
  const src = ler('vendor/relatorio-core.js');
  ok(/tk=cm\.tukey\|\|cm\.ajustadas\|\|\{\}/.test(src), 'Tukey das médias ajustadas (parcela perdida) entra na tabela');
  ok(/dn\.medianas/.test(src) && /\(Dunn\)/.test(src), 'via não paramétrica entra com medianas e letras do Dunn');
  ok(RC && typeof RC === 'object', 'módulo do relatório carrega');
}

/* ---- Dose "1.500" no compositor da mistura ---- */
{
  const codigo = fatia(ler('modulos/tratamento-mistura.js'), 'function _seCompNumero(', 'function _seCompNumeroDaDose(');
  const c = { Number, isFinite, String }; vm.createContext(c); vm.runInContext(codigo, c);
  ok(c._seCompNumero('1.500', 'g/ha') === 1500, '"1.500" g/ha é mil e quinhentos');
  ok(c._seCompNumero('1.500', '% v/v') === 1.5, 'em % o ponto continua decimal');
  ok(c._seCompNumero('0,5', 'L/ha') === 0.5 && c._seCompNumero('1.500,5', 'mL/ha') === 1500.5, 'vírgula decimal e milhar juntos');
}

/* ---- Apagar tratamento também rechaveia as faixas ---- */
{
  const codigo = fatia(ler('modulos/cadastro-salvar.js'), 'function _remapTratIds(', '/* Quantas notas de campo');
  const c = { Object, Array, String, _agoraTS: a => (Number(a) || 0) + 1 }; vm.createContext(c); vm.runInContext(codigo, c);
  const st = { tratamentos: [{ id: 'T1' }, { id: 'T2' }, { id: 'T3' }], avaliacoes: [],
    faixas: [{ tratId: 'T1', qid: 'A' }, { tratId: 'T2', qid: 'B' }, { tratId: 'T3', qid: 'C' }] };
  c._remapTratIds(st, { T1: 'T1', T2: null, T3: 'T2' });
  ok(st.faixas.length === 2 && st.faixas[1].tratId === 'T2' && st.faixas[1].qid === 'C', 'a faixa do T3 vira a do T2 e a do T2 apagado sai');
}

/* ---- Laboratório novo não toma o id de outro laboratório ---- */
{
  const codigo = fatia(ler('modulos/locais-quadras.js'), '/* O id também não pode ser de um laboratório', 'function _homeCentro(');
  const c = { String, Math, QGEO: {}, _delQuadras: {}, data: { Laboratorio: { estudos: [{ id: 's1' }] } } };
  vm.createContext(c); vm.runInContext(codigo, c);
  const id = c.novoQuadraId('Laboratório');
  ok(id !== 'Laboratorio' && id.indexOf('Laboratorio~') === 0, 'nome de lab já usado ganha id novo');
  ok(/^Quadra_9~[a-z0-9]+$/.test(c.novoQuadraId('Quadra 9')), 'nome livre também ganha sufixo: outro aparelho sem sinal pode criar a mesma quadra');
}

/* ---- Tirar a foto da nota pega na sincronização ---- */
{
  const fonte = ler('modulos/sync-mescla.js');
  const codigo = fatia(fonte, 'function _mescla2(', 'function _mergeCampos(') + fatia(fonte, 'function _mergeNota(', '/* Há no estado local algum estudo');
  const c = { _mergeCarimbo(a, b) { return a || b; }, Math }; vm.createContext(c); vm.runInContext(codigo, c);
  const m = c._mergeNota({ id: 'n', _ts: 200, texto: 'x' }, { id: 'n', _ts: 100, texto: 'x', fotoLocal: { nome: 'f.jpg' } });
  ok(!m.fotoLocal, 'foto tirada no lado mais novo não volta do mais velho');
  const t = c._mergeNota({ id: 'n', _ts: 100, fotoLocal: { nome: 'f.jpg' } }, { id: 'n', _ts: 100 });
  ok(t.fotoLocal && t.fotoLocal.nome === 'f.jpg', 'no empate (foto levada para o aparelho) a etiqueta fica');
}

/* ---- Escada de doses sem ruído de ponto flutuante ---- */
{
  const D = require('../vendor/dose-core.js');
  const e = D.escada('0,7', 'L/ha', [1.5, 3]);
  ok(e.degraus[0].valor === 1.05 && e.degraus[1].valor === 2.1, '0,7 × 1,5 = 1,05 (não 1,0499999999999998)');
}

/* ---- Leitura dupla: trilha por avaliador, sem tela de consolidação editável ---- */
{
  const conf = ler('modulos/avaliacao-conferencia.js');
  const codigo = fatia(conf, 'function _avQuemPadrao(', '/* Quem está com a prancheta agora.');
  const notasA = { T1R1: { S: '1' }, T2R1: { S: '2' } }, notasB = { T1R1: { S: '3' }, T2R1: { S: '4' } };
  const c = { Object, String, _avRowsForStudy() { return [{}, {}]; }, avAvaliadores(av) { return av.avaliadores; } };
  vm.createContext(c); vm.runInContext(codigo, c);
  ok(c._avQuemPadrao({}, { avaliadores: { A: { notas: notasA }, B: { notas: notasB } } }) === 'A', 'as duas completas abrem a leitura de A, não a média');

  const trilha = ler('modulos/trilha-avaliacao.js');
  const t = {
    Object, JSON, String, Array,
    avDupla(av) { return !!av.duplaLeitura; },
    isoToBR(x) { return x; }, _nP(n, a, b) { return n === 1 ? a : b; }
  };
  vm.createContext(t);
  vm.runInContext(fatia(trilha, 'function _avDiffCells(', '/* O "ANTES" DA TRILHA') +
    fatia(trilha, 'function _avBaseDe(', '/* Editor fechado (ou trocado por outra avaliação)'), t);
  const av = { id: 'a1', data: '2026-12-20', duplaLeitura: true, notas: { T1R1: { S: '10' } },
    avaliadores: { A: { notas: { T1R1: { S: '10' } } }, B: { notas: {} } } };
  const base = t._avBaseDe(av, false, 'q', 's');
  av.avaliadores.B.notas = { T1R1: { S: '20' } };
  av.notas = { T1R1: { S: '15' } };
  const r = t._avTrilhaResumo(base, av);
  ok(r.mudancas.length === 1 && r.mudancas[0].leitor === 'B' && r.mudancas[0].de === '',
    'a primeira leitura de B é lançamento de B, não correção do valor de A');
  ok(!/10/.test(r.details), 'o resumo não mostra a leitura de A');
  ok(/m\.leitor===_quem/.test(ler('modulos/registro-bpl.js')), 'a pergunta do motivo só conta o que é do avaliador da vez');
}

/* ---- Reabertura não fica armada depois de fechar ---- */
{
  const bpl = ler('modulos/registro-bpl.js');
  const fecha = fatia(bpl, 'function closeEventEdit(){', 'editingAplId=null');
  ok(/_avReopen=null/.test(fecha), 'fechar o editor encerra a reabertura');
  ok(/extra\.avid === reab\.avid/.test(ler('eventos-app.js')), 'evento de correção só sai para a avaliação reaberta');
}

/* ---- Reancorar a agenda não apaga previstas ---- */
{
  const src = ler('campo-inteligente.js');
  const i = src.indexOf('sairam.push(it);'), j = src.indexOf('sairam.forEach(function(it){');
  ok(i > 0 && j > i, 'primeiro tira todas as que mudam de data, depois cria as novas');
}

/* ---- Finalizado e protocolo aprovado na calculadora e na chuva ---- */
{
  const calc = ler('modulos/calc-aplicacao.js');
  ok(/function _calcMudarProtocolo\(/.test(calc) && (calc.match(/_calcMudarProtocolo\(st,/g) || []).length >= 2,
    'volume e unidade da dose passam pela trava do finalizado e pela emenda');
  const jan = ler('modulos/janela-ambiental.js');
  ok((jan.match(/_bloqueadoPorFinalizacao\(qid,sid\)\) return;/g) || []).length >= 2, 'anotar ou buscar chuva respeita o estudo finalizado');
}

/* ---- Segurança: texto digitado no balão do mapa e no link do histórico ---- */
{
  const mapa = ler('modulos/croqui-mapa.js');
  ok(/var nome=esc\(/.test(mapa) && /esc\(p\.produto\)/.test(mapa), 'produto e código da parcela vão escapados no balão');
  ok(/histToggle\(\\''\+_jsArg\(r\.chave\)/.test(ler('modulos/itens.js')), 'o link do histórico usa _jsArg');
}

/* ---- Datas no fuso da operação ---- */
{
  const itens = ler('modulos/itens.js');
  ok(!/new Date\(\)\.toISOString\(\)\.slice\(0,10\)\)/.test(itens.replace(/typeof todayISO==="function"\?todayISO\(\):new Date\(\)\.toISOString\(\)\.slice\(0,10\)/g, '')),
    'lote e eventos do lote usam todayISO');
  ok(/w\.todayISO\(\)/.test(ler('fotos-estudo.js')), 'foto sem avaliação usa a data do fuso da operação');
}

/* ---- Estudo maior que 1 MB continua pendente ---- */
{
  const sync = ler('firebase-sync.js');
  const k = fatia(sync, 'if(FB.retidos&&FB.retidos.length){', 'checkpointPut(current)');
  ok(/setUnsavedChanges\(true\)/.test(k) && /_avisoSync\(/.test(k), 'o documento retido fica pendente e o aviso não some');
  ok(/!window\._agractaLocalAtrasado/.test(sync) && /!window\._agractaLocalAtrasado/.test(ler('app.js')),
    'gravação sem espaço em outra parte do estado não avança o carimbo do aparelho');
}

/* ---- Randomização não se desliga pelo editor depois da execução ---- */
{
  const cad = ler('modulos/cadastro-salvar.js');
  ok(/_rzExecucaoRegistrada\(_old0\)/.test(cad) && /'Randomizado: '/.test(cad), 'o editor recusa e a trilha registra a mudança');
}

/* ---- GQ guarda a inspeção anterior ao corrigir ---- */
{
  const G = require('../vendor/gq-core.js');
  const insp = { id: 'i1', tipo: 'fase' };
  G.realizar(insp, { data: '2026-12-01', resumo: 'primeiro' }, { email: 'a@x', ts: 1 }, '2026-12-20');
  G.realizar(insp, { data: '2026-12-02', resumo: 'segundo' }, { email: 'a@x', ts: 2 }, '2026-12-20');
  ok(insp.realizadaAnteriores && insp.realizadaAnteriores[0].realizada.resumo === 'primeiro', 'o resumo anterior fica guardado');
}

/* ---- Hora da reprodução da coleta no fuso da operação ---- */
{
  ok(/timeZone:'America\/Sao_Paulo'/.test(ler('vendor/reproducao-core.js')), 'CSV da coleta usa o fuso da operação');
  ok(/AgMapaInicio\.pref\(\) === 'local'/.test(ler('ui-campo.js')), 'troca automática de local respeita "Abrir o app em"');
}

console.log('Revisão do zero, lote 4: ' + n + ' verificações ok.');
