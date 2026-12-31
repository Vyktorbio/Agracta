'use strict';
/* PAINEL DE GESTÃO E TAREFAS POR PESSOA (vendor/gestao-core.js, modulos/gestao-trabalho.js).
 *
 *  1. Quem pode: painel e atribuir para supervisor ou acima; técnico pega o
 *     que está sem dono e cria tarefa só para si.
 *  2. Dono de cada aplicação/avaliação: atribuição > responsável > ninguém.
 *  3. Mescla entre aparelhos: atribuições por chave, equipe e tarefas pela
 *     edição mais nova, histórico unido.
 *  4. Painel: resumo, prazos na janela, andamento, pendências e filtros.
 *  5. Sincronização: coleção `tarefas` vai e volta, cloudMerge junta, a
 *     cópia de segurança leva.
 *  6. Telas (jsdom): painel para supervisor, Minhas tarefas para técnico,
 *     HOJE, AGENDA e o bloco Equipe do estudo.
 *
 * Rodar: node tests/test_gestao.js
 */
const assert = require('node:assert/strict');
const fs = require('fs'), vm = require('vm'), path = require('path');
const { JSDOM } = require('jsdom');
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };
const G = require(path.join(__dirname, '..', 'vendor/gestao-core.js'));

const SUP = { por: 'sup@plantec.com', nome: 'Silva, S.', em: '2026-12-20T10:00:00.000Z' };
const TEC = { por: 'tec@plantec.com', nome: 'Souza, T.', em: '2026-12-20T10:05:00.000Z' };

console.log('\n1. Quem pode');
ok(!G.podeVerPainel('tecnico') && G.podeVerPainel('supervisor') && G.podeVerPainel('diretor') && G.podeVerPainel('admin'), 'painel: supervisor ou acima');
ok(!G.podeAtribuir('tecnico') && !G.podeAtribuir('') && G.podeAtribuir('supervisor'), 'atribuir para outra pessoa: supervisor ou acima');
const tA = G.novaTarefa({ titulo: 'Buscar produto', para: 'tec@plantec.com', paraNome: 'Souza, T.' }, SUP, 1000);
ok(G.podeConcluir(tA, 'tec@plantec.com', 'tecnico') && !G.podeConcluir(tA, 'outro@plantec.com', 'tecnico') && G.podeConcluir(tA, 'x@y.com', 'supervisor'), 'conclui quem tem a tarefa, ou supervisor');
ok(!G.podeCancelar(tA, 'tec@plantec.com', 'tecnico') && G.podeCancelar(tA, 'sup@plantec.com', 'tecnico'), 'cancela quem criou, ou supervisor');
const tSem = G.novaTarefa({ titulo: 'Calibrar costal' }, SUP, 1001);
ok(G.podePegar(tSem, 'tec@plantec.com') && !G.podePegar(tA, 'outro@plantec.com'), 'pega só o que está sem dono');

console.log('\n2. Dono de cada evento');
ok(G.chaveEvento({ type: 'eval', id: 'av1', idx: 2 }) === 'eval#av1' && G.chaveEvento({ type: 'apl', idx: 3 }) === 'apl:3', 'mesma chave das dispensas da agenda');
const st = { id: 's1', codigo: 'E-01', autor: 'Lima, A.', autorEmail: 'Autor@Plantec.com' };
ok(G.donoDoEvento(st, 'apl:1').origem === '' && G.autorDoEstudo(st).email === 'autor@plantec.com', 'sem nada: ninguém; o autor fica disponível');
let txt = G.definirResponsavel(st, 'resp@plantec.com', 'Reis, R.', SUP);
ok(/Responsável pelo estudo: Reis, R\./.test(txt) && st.equipe.por === 'sup@plantec.com', 'responsável grava quem definiu');
ok(G.donoDoEvento(st, 'apl:1').email === 'resp@plantec.com' && G.donoDoEvento(st, 'apl:1').origem === 'responsavel', 'sem atribuição: fica com o responsável');
txt = G.atribuir(st, 'apl:1', 'tec@plantec.com', 'Souza, T.', SUP, 'Aplicação 1/3');
ok(/Aplicação 1\/3: atribuída a Souza, T\./.test(txt) && G.donoDoEvento(st, 'apl:1').origem === 'atribuido', 'atribuição vence o responsável');
txt = G.atribuir(st, 'apl:1', '', '', SUP, 'Aplicação 1/3');
ok(/atribuição retirada \(era Souza, T\.\)/.test(txt) && st.atribuicoes['apl:1'].para === '' && G.donoDoEvento(st, 'apl:1').origem === 'responsavel', 'tirar a atribuição grava a retirada e volta ao responsável');
const st2 = {};
ok(/assumida por Souza/.test(G.atribuir(st2, 'eval#a', 'tec@plantec.com', 'Souza, T.', TEC, 'Avaliação 1')), 'pegar para si diz "assumida"');

console.log('\n3. Mescla entre aparelhos');
const aL = { 'apl:1': { para: 'a@x.com', em: '2026-12-20T10:00:00Z' }, 'apl:2': { para: 'b@x.com', em: '2026-12-20T09:00:00Z' } };
const aN = { 'apl:2': { para: '', em: '2026-12-20T11:00:00Z' }, 'eval#z': { para: 'c@x.com', em: '2026-12-20T08:00:00Z' } };
const jA = G.juntarAtribuicoes(aL, aN);
ok(jA['apl:1'].para === 'a@x.com' && jA['eval#z'].para === 'c@x.com', 'chaves diferentes dos dois lados ficam');
ok(jA['apl:2'].para === '', 'retirada mais nova vence a atribuição antiga');
ok(G.juntarEquipe({ em: '2026-12-20T10:00:00Z', responsavel: { email: 'a@x.com' } }, { em: '2026-12-20T09:00:00Z', responsavel: { email: 'b@x.com' } }).responsavel.email === 'a@x.com', 'equipe: a mais nova vence');
const t1 = JSON.parse(JSON.stringify(tSem)), t2 = JSON.parse(JSON.stringify(tSem));
G.reatribuirTarefa(t1, 'tec@plantec.com', 'Souza, T.', TEC, 2000);
G.concluirTarefa(t2, Object.assign({}, SUP, { em: '2026-12-20T12:00:00.000Z' }), 3000, 'feito');
const jT = G.juntarTarefa(t1, t2);
ok(jT.situacao === 'concluida' && jT.hist.length === 3 && jT.hist.some(h => h.acao === 'pegou') && jT.hist.some(h => h.acao === 'concluida'), 'tarefa: edição mais nova vence, histórico das duas cópias junto');
const jM = G.juntarTarefas({ [t1.id]: t1, x: tA }, { [t2.id]: t2 }, { [t1.id]: 2000 }, { [t2.id]: 3000 });
ok(Object.keys(jM.map).length === 2 && jM.ts[t1.id] === 3000, 'mapa de tarefas junta por id');
ok(G.validarTarefa({ titulo: '' }).length === 1 && G.validarTarefa({ titulo: 'x', prazo: '20/12' }).length === 1 && !G.validarTarefa({ titulo: 'x', prazo: '2026-12-21' }).length, 'tarefa pede título e prazo válido');
const tc = G.cancelarTarefa(JSON.parse(JSON.stringify(tA)), SUP, 5000, 'chuva');
ok(tc.situacao === 'cancelada' && tc.motivoCancelamento === 'chuva' && G.reabrirTarefa(tc, SUP, 6000).situacao === 'aberta' && !tc.motivoCancelamento, 'cancela com motivo e reabre');

console.log('\n4. Painel');
const HOJE = '2026-12-20';
function ev(chave, tipo, iso, realizada, dono, extra) {
  return Object.assign({ chave, tipo, iso, rotulo: (tipo === 'apl' ? 'Aplicação ' : 'Avaliação ') + chave, realizada: !!realizada, dispensado: false, dono: dono || { email: '', nome: '', origem: '' } }, extra || {});
}
const X = { email: 'x@p.com', nome: 'Xavier', origem: 'responsavel' }, Y = { email: 'y@p.com', nome: 'Yara', origem: 'atribuido' };
const entrada = {
  estudos: [
    { qid: 'Q1', sid: 'A', codigo: 'A-01', quadra: 'Q1', localId: 'ira', local: 'Iracemápolis', lab: false, responsavel: { email: 'x@p.com', nome: 'Xavier' }, protocoloAprovado: true,
      eventos: [ev('apl:1', 'apl', '2026-12-18', false, X), ev('eval#1', 'aval', HOJE, false, Y), ev('eval#2', 'aval', '2027-01-09', false, X), ev('apl:0', 'apl', '2026-12-10', true, X)] },
    { qid: 'L1', sid: 'B', codigo: 'B-02', quadra: 'Bancada 1', localId: 'ira', local: 'Iracemápolis', lab: true, responsavel: null, protocoloAprovado: true,
      eventos: [ev('apl:1', 'apl', '2026-12-01', true), ev('eval#9', 'aval', '2026-12-05', true)] },
    { qid: 'Q2', sid: 'C', codigo: 'C-03', quadra: 'Q2', localId: 'lim', local: 'Limeira', lab: false, responsavel: null, protocoloAprovado: false,
      eventos: [ev('apl:1', 'apl', '2026-12-23', false), ev('apl:2', 'apl', '2026-12-25', false, null, { dispensado: true })] }
  ],
  tarefas: [
    Object.assign(G.novaTarefa({ titulo: 'Comprar fita', prazo: '2026-12-19' }, SUP, 1), { id: 'T1' }),
    Object.assign(G.novaTarefa({ titulo: 'Limpar estufa', para: 'y@p.com', paraNome: 'Yara' }, SUP, 2), { id: 'T2' }),
    Object.assign(G.concluirTarefa(G.novaTarefa({ titulo: 'Feita', prazo: HOJE }, SUP, 3), SUP, 4), { id: 'T3' })
  ]
};
const P = G.painel(entrada, HOJE, {}, { dias: 14 });
ok(P.resumo.ativos === 3 && P.resumo.atrasados === 2 && P.resumo.hoje === 1 && P.resumo.proximos === 1, 'resumo: 3 estudos, 2 atrasadas, 1 hoje, 1 nos próximos 14 dias');
ok(P.prazos.length === 4 && !P.prazos.some(it => it.iso === '2027-01-09'), 'prazos: o que passa da janela fica fora');
ok(!P.prazos.some(it => it.chave === 'apl:2' && it.sid === 'C'), 'lembrete dispensado não entra');
ok(P.semData.length === 1 && P.semData[0].tarefaId === 'T2' && P.resumo.tarefasAbertas === 2, 'tarefa sem prazo à parte; concluída não conta');
ok(P.resumo.semDono === 2 && P.resumo.semResponsavel === 2, 'sem dono e estudos sem responsável');
ok(P.andamento[0].sid === 'A' && P.andamento[0].situacao === 'atrasado' && P.andamento[0].aplFeitas === 1 && P.andamento[0].aplTotal === 2, 'andamento: atrasado primeiro, com feitas/planejadas');
ok(P.andamento.find(a => a.sid === 'B').situacao === 'finalizar', 'tudo registrado: falta finalizar');
const tipos = P.pendencias.map(p => p.tipo);
ok(tipos[0] === 'atrasado-sem-dono' && tipos.indexOf('sem-responsavel') >= 0 && tipos.indexOf('protocolo') >= 0 && tipos.indexOf('finalizar') >= 0, 'pendências: atrasada sem dono primeiro, depois responsável, protocolo e finalizar');
const PY = G.painel(entrada, HOJE, { pessoa: 'y@p.com' });
ok(PY.prazos.length === 1 && PY.prazos[0].chave === 'eval#1' && PY.semData.length === 1, 'filtro por pessoa');
const PS = G.painel(entrada, HOJE, { pessoa: '__sem' });
ok(PS.prazos.every(it => !it.dono.email) && PS.andamento.every(a => !a.responsavel), 'filtro sem dono');
ok(G.painel(entrada, HOJE, { tipoQuadra: 'lab' }).andamento.length === 1 && G.painel(entrada, HOJE, { localId: 'lim' }).andamento.length === 1, 'filtro por laboratório e por local');
ok(G.painel(entrada, HOJE, {}, { dias: 30 }).prazos.some(it => it.iso === '2027-01-09'), 'janela de 30 dias');
ok(G.minhas(entrada, 'x@p.com', HOJE, 1).length === 1 && G.minhas(entrada, 'Y@P.com', HOJE, 30).length === 2, 'minhas: do responsável e do atribuído, com prazo');
ok(G.semDono(entrada, HOJE, 0).length === 1 && G.semDono(entrada, HOJE, 0)[0].tarefaId === 'T1', 'sem dono até hoje');
const ps = G.pessoas([{ email: 'Z@p.com', nome: 'Zuleica', papel: 'tecnico', active: false }, { email: 'a@p.com', nome: 'Ana' }], entrada);
ok(ps[0].nome === 'Ana' && ps[ps.length - 1].email === 'z@p.com' && ps.some(p => p.email === 'y@p.com'), 'pessoas: cadastro e quem já aparece no trabalho; inativo no fim');

console.log('\n5. Sincronização');
const c = require('./state-harness.cjs').createContext();
vm.runInContext(fs.readFileSync('vendor/gestao-core.js', 'utf8'), c, { filename: 'vendor/gestao-core.js' });
vm.runInContext(fs.readFileSync('vendor/avaliacao-core.js', 'utf8'), c, { filename: 'vendor/avaliacao-core.js' });
ok(typeof c.ensureTarefas === 'function' && typeof c.abrirGestao === 'function', 'modulos/gestao-trabalho.js entra pelo index.html');
function estado(tar, ts, dados) {
  return { data: dados || { __config: {} }, qgeo: {}, qgeots: {}, georef: null, georefts: 0, locais: {}, qlocal: {}, qnome: {}, qnomets: {}, qlocalts: {}, locaists: {},
    randomizacoes: [], notas_campo: [], itens: {}, itensts: {}, _deletedItens: {}, _deletedQuadras: {}, _deletedLocais: {}, _deletedNotas: {},
    tarefas: tar, tarefasts: ts, rev: 1 };
}
const m = c.cloudMerge(estado({ [t1.id]: t1, L: tA }, { [t1.id]: 2000, L: 1000 }), estado({ [t2.id]: t2, N: tSem }, { [t2.id]: 3000, N: 1001 }));
ok(m.tarefas[t1.id].situacao === 'concluida' && m.tarefas[t1.id].hist.length === 3 && m.tarefas.L && m.tarefas.N, 'cloudMerge junta as tarefas dos dois aparelhos');
const velho = estado(); delete velho.tarefas; delete velho.tarefasts;
ok(!('tarefas' in c.cloudMerge(velho, JSON.parse(JSON.stringify(velho)))), 'aparelho sem tarefas dos dois lados: nada novo no estado');
const flat = c.AgractaFirebase.splitState(m);
ok(Object.keys(flat.tarefas).length === 3 && !('deletedTarefas' in flat.config.main), 'um documento por tarefa; nada novo na configuração');
const volta = c.AgractaFirebase.buildState(flat, { rev: 2 });
ok(volta.tarefas[t1.id].hist.length === 3 && volta.tarefasts[t1.id] === 3000, 'tarefas voltam da nuvem com o histórico');
/* estudos: atribuições de dois aparelhos se juntam */
const sL = { id: 's9', _ts: 10, atribuicoes: { 'apl:1': { para: 'a@x.com', em: '2026-12-20T10:00:00Z' } }, equipe: { em: '2026-12-20T09:00:00Z', responsavel: { email: 'a@x.com' } } };
const sN = { id: 's9', _ts: 20, atribuicoes: { 'apl:2': { para: 'b@x.com', em: '2026-12-20T10:30:00Z' } }, equipe: { em: '2026-12-20T08:00:00Z', responsavel: { email: 'b@x.com' } } };
const ms = c._mergeStudy(sL, sN);
ok(ms.atribuicoes['apl:1'] && ms.atribuicoes['apl:2'] && ms.equipe.responsavel.email === 'a@x.com', 'estudo: atribuições dos dois lados ficam e a equipe mais nova vence, mesmo com o estudo do outro lado mais novo');
c.localStorage.setItem('agracta-tarefas-v1', JSON.stringify({ K: tA })); c.localStorage.setItem('agracta-tarefas-ts-v1', JSON.stringify({ K: 7 }));
c.TAREFAS = null; c.TAREFAS_TS = null;
const cs = c.cloudState();
ok(cs.tarefas && cs.tarefas.K && cs.tarefasts.K === 7, 'cloudState leva as tarefas');
const bk = fs.readFileSync('modulos/backup-exportar.js', 'utf8');
ok((bk.match(/tarefas:\(typeof ensureTarefas/g) || []).length === 2 && /imported\.tarefas/.test(bk) && /snap\.tarefas/.test(bk), 'cópia de segurança e arquivo exportado levam e trazem as tarefas');
ok(fs.readFileSync('firebase-sync.js', 'utf8').indexOf("localStorage.setItem('agracta-tarefas-v1'") >= 0, 'checkpoint offline devolve as tarefas');
const regras = fs.readFileSync('firestore.rules', 'utf8');
ok(/gravavelPelaRegraGenerica/.test(regras) && !/function gravavelPelaRegraGenerica\([^)]*\)\s*\{[^}]*'tarefas'/.test(regras), 'tarefas continua na regra genérica (e delete exige excluir)');

console.log('\n6. Telas');
const dom = new JSDOM('<!doctype html><html><head></head><body><div id="todayOvl"><div id="todayPnl"></div></div><div id="sdOvl"></div></body></html>');
const doc = dom.window.document; c.document = doc;
const alerts = [], toasts = []; let salvos = 0;
c.alert = msg => alerts.push(msg); c._stxToast = msg => toasts.push(msg); c.save = () => { salvos++; };
for (const f of ['cloudSaveSoon', 'updateTodayBadge', 'updateAgendaBadge', 'renderAgenda', 'openStudyDetail']) c[f] = () => {};
c.todayISO = () => HOJE;
c._agoraTS = () => Date.parse('2026-12-20T13:00:00Z');
c.prompt = () => 'ok';
let papel = 'supervisor';
c.AgractaPapeis = { papel: () => papel };
c._authUser = { email: 'sup@plantec.com' };
c._currentUserName = () => (papel === 'tecnico' ? 'Souza, T.' : 'Silva, S.');
c.localStorage.setItem('agracta-gestao-membros', JSON.stringify({ em: Date.now(), lista: [
  { email: 'sup@plantec.com', nome: 'Silva, S.', papel: 'supervisor', active: true },
  { email: 'tec@plantec.com', nome: 'Souza, T.', papel: 'tecnico', active: true }] }));
c.localStorage.setItem('agracta-tarefas-v1', '{}'); c.TAREFAS = null; c.TAREFAS_TS = null;
const est = { id: 'E1', codigo: 'PL-24-001', nome: 'Fungicida soja', dataInicio: '2026-12-15', numAplicacoes: 3, intervaloDias: 7,
  aplicacoes: [], avaliacoes: [{ id: 'av1', data: '2026-12-20', tipo: 'Severidade', variaveis: [] }], autor: 'Lima, A.', autorEmail: 'lima@plantec.com' };
vm.runInContext('data={__config:{}, Q7:{cultura:"Soja", estudos:[]}};', c);
c.data.Q7.estudos.push(est);
const S = () => c.data.Q7.estudos[0];

c.abrirGestao();
const ovl = () => doc.getElementById('gestaoOvl');
ok(ovl() && ovl().style.display === 'flex' && /Gestão do trabalho/.test(ovl().innerHTML), 'supervisor abre o painel');
ok(/Prazos/.test(ovl().innerHTML) && /Andamento dos estudos/.test(ovl().innerHTML) && /Pendências/.test(ovl().innerHTML) && /PL-24-001/.test(ovl().innerHTML), 'quatro blocos com o estudo');
ok(/PL-24-001: sem responsável/.test(ovl().innerHTML), 'pendência: estudo sem responsável');
ok(!/carga/i.test(ovl().innerHTML), 'sem carga da equipe');
c.gestaoEscolherResponsavel('Q7', 'E1');
ok(/Responsável pelo estudo/.test(ovl().innerHTML) && /Souza, T\./.test(ovl().innerHTML) && /Usar quem criou o estudo/.test(ovl().innerHTML), 'escolher responsável lista a equipe e oferece o autor');
c.gestaoEscolher('tec@plantec.com');
ok(S().equipe.responsavel.email === 'tec@plantec.com' && S()._ts > 0 && salvos > 0, 'responsável gravado no estudo, com carimbo');
ok(S().audit.some(a => a.action === 'gestao.responsavel' && /Souza, T\./.test(a.details)), 'e na trilha do estudo');
ok(/Gestão do trabalho/.test(ovl().innerHTML), 'volta ao painel');
c.gestaoEscolherDono('Q7', 'E1', 'eval#av1', 'Avaliação 1');
c.gestaoEscolher('sup@plantec.com');
ok(S().atribuicoes['eval#av1'].para === 'sup@plantec.com' && S().audit.some(a => a.action === 'gestao.atribuir'), 'supervisor atribui a avaliação');
c.gestaoNovaTarefa('Q7', 'E1');
ok(/Tarefa avulsa/.test(ovl().innerHTML) && doc.getElementById('gtTitulo'), 'formulário de tarefa avulsa');
doc.getElementById('gtTitulo').value = 'Separar fungicida'; doc.getElementById('gtPrazo').value = '2026-12-21'; doc.getElementById('gtPara').value = 'tec@plantec.com';
c.gestaoSalvarNovaTarefa();
const lt = c.tarefasLista();
ok(lt.length === 1 && lt[0].para === 'tec@plantec.com' && lt[0].qid === 'Q7' && lt[0].sid === 'E1' && c.localStorage.getItem('agracta-tarefas-v1').indexOf('Separar fungicida') >= 0, 'tarefa criada para a técnica, ligada ao estudo, gravada no aparelho');
c.fecharGestao();

papel = 'tecnico'; c._authUser = { email: 'tec@plantec.com' };
alerts.length = 0;
c.abrirGestao();
ok(alerts.length === 1 && /supervisor ou acima/.test(alerts[0]) && /Minhas tarefas/.test(ovl().innerHTML), 'técnico não vê o painel: vai para Minhas tarefas');
ok(/Separar fungicida/.test(ovl().innerHTML) && /Aplicação 1\/3/.test(ovl().innerHTML), 'Minhas tarefas: a tarefa e o que vem do estudo em que é responsável');
alerts.length = 0;
c.gestaoAtribuirPara('Q7', 'E1', 'apl:2', 'sup@plantec.com', '', 'Aplicação 2/3');
ok(alerts.length === 1 && !(S().atribuicoes['apl:2']), 'técnico não atribui para outra pessoa');
alerts.length = 0;
ok(c.gestaoCriarTarefa({ titulo: 'Para outro', para: 'sup@plantec.com' }) === null && /outra pessoa pede supervisor/.test(alerts[0]), 'nem cria tarefa para outra pessoa');
ok(c.gestaoCriarTarefa({ titulo: 'Para mim', para: 'tec@plantec.com' }) !== null, 'mas cria para si');
/* técnico pega o que está sem dono: tira o responsável para haver algo sem dono */
vm.runInContext('data.Q7.estudos[0].equipe=null;', c);
c.gestaoPegar('Q7', 'E1', 'apl:3', 'Aplicação 3/3');
ok(S().atribuicoes['apl:3'].para === 'tec@plantec.com' && /assumida por Souza/.test(S().audit[S().audit.length - 1].details), 'técnico pega para si o que está sem dono');
const tf = c.tarefasLista().find(t => t.titulo === 'Separar fungicida');
c.gestaoConcluirTarefa(tf.id);
ok(c.tarefasLista().find(t => t.id === tf.id).situacao === 'concluida' && S().audit.some(a => a.action === 'gestao.tarefa' && /concluída/.test(a.details)), 'técnico conclui a própria tarefa, com registro no estudo');

c.renderToday && (() => {
  const h = c.gestaoHojeHtml();
  ok(/Minhas tarefas/.test(h), 'HOJE: a linha Minhas tarefas aparece para quem usa');
})();
const evAv = c.studyEventsV2(S()).find(e => e.type === 'eval');
const cart = c.gestaoCartaoHtml('Q7', S(), evAv);
ok(/Silva, S\./.test(cart) && !/Pegar/.test(cart), 'cartão diz de quem é; técnico não troca o dono');
const evAp1 = c.studyEventsV2(S()).find(e => e.type === 'apl' && e.idx === 1);
ok(/sem dono/.test(c.gestaoCartaoHtml('Q7', S(), evAp1)) && /Pegar/.test(c.gestaoCartaoHtml('Q7', S(), evAp1)), 'sem dono: o técnico vê Pegar');
c.agFiltroPessoa = '__eu';
ok(c.gestaoAgendaPassa({ study: S(), event: c.studyEventsV2(S()).find(e => e.type === 'apl' && e.idx === 3) }) && !c.gestaoAgendaPassa({ study: S(), event: evAv }), 'AGENDA: filtro "só os meus"');
c.agFiltroPessoa = '';
const eq = c.gestaoEstudoHtml('Q7', 'E1', S());
ok(/Equipe/.test(eq) && /Ninguém definido/.test(eq) && /\+ Tarefa avulsa do estudo/.test(eq) && !/Definir/.test(eq), 'ESTUDO: bloco Equipe; técnico não define o responsável');
papel = 'supervisor';
ok(/Usar o autor/.test(c.gestaoEstudoHtml('Q7', 'E1', S())), 'supervisor vê "Usar o autor" no estudo sem responsável');
vm.runInContext('data.Q7.estudos[0].finalizacao={em:"2026-12-20T15:00:00Z"};', c);
alerts.length = 0;
ok(c.gestaoDefinirResponsavelPara('Q7', 'E1', 'sup@plantec.com', '') === false && /finalizado/.test(alerts[0]), 'estudo finalizado: a equipe não muda');

console.log('\n6b. HOJE e AGENDA de verdade, com os ganchos');
vm.runInContext('data.Q7.estudos[0].finalizacao=null; delete data.Q7.estudos[0].finalizacao;', c);
for (const a of ['vendor/agenda-core.js', 'vendor/pendencias-core.js']) vm.runInContext(fs.readFileSync(a, 'utf8'), c, { filename: a });
papel = 'tecnico'; c._authUser = { email: 'tec@plantec.com' };
c.ic = () => ''; c.estadioQuadra = () => null;
let erroHoje = null;
try { c.renderToday(); } catch (e) { erroHoje = e; }
const pnl = doc.getElementById('todayPnl').innerHTML;
ok(!erroHoje && /Minhas tarefas/.test(pnl) && /Para fazer hoje/.test(pnl), 'HOJE desenha a linha Minhas tarefas junto do resto' + (erroHoje ? ' (' + erroHoje.message + ')' : ''));
ok(/gt-cartao/.test(pnl) && /Silva, S\./.test(pnl), 'e o cartão do dia mostra de quem é');
const listaAg = c._agListaHtml();
ok(/De todos/.test(listaAg) && /Só os meus/.test(listaAg) && /gt-cartao/.test(listaAg), 'AGENDA: filtro e dono em cada item');
c.agFiltroPessoa = '__eu';
const soMeus = c._agListaHtml();
ok(/Aplicação 3\/3/.test(soMeus) && !/Avaliação 1/.test(soMeus.replace(/<select[\s\S]*?<\/select>/, '')), 'AGENDA: "só os meus" mostra só o que é da pessoa');
c.agFiltroPessoa = '';

console.log('\n7. Carregamento');
const html = fs.readFileSync('index.html', 'utf8'), sw = fs.readFileSync('sw.js', 'utf8');
ok(html.indexOf('vendor/gestao-core.js') < html.indexOf('modulos/sync-mescla.js'), 'motor carrega antes da mescla');
['vendor/gestao-core.js', 'modulos/gestao-trabalho.js'].forEach(a => {
  const v = (html.match(new RegExp(a.replace(/[.\/]/g, '\\$&') + '\\?v=(\\d+)')) || [])[1];
  ok(v && sw.indexOf('./' + a + '?v=' + v) >= 0, a + ' no pré-cache com a mesma versão');
});
ok(/abrirMinhasTarefas/.test(fs.readFileSync('ui-campo.js', 'utf8')) && /abrirGestao/.test(fs.readFileSync('ui-campo.js', 'utf8')), 'menu: Minhas tarefas e Gestão do trabalho');

console.log('\n' + n + ' verificações ok');
