/* A SEÇÃO DA GARANTIA DA QUALIDADE NA FICHA DO ESTUDO (modulos/garantia-qualidade.js)
 *
 * - a ficha mostra a seção (e chama gqSecaoHtml antes da trilha);
 * - planejar, registrar a inspeção, achado, resposta e encerramento gravam no
 *   estudo, com trilha e _ts;
 * - a declaração só é assinada quando está pronta, e por quem está logado;
 * - o arquivo para imprimir tem a tabela e as linhas de assinatura;
 * - a mescla do estudo junta as inspeções dos dois aparelhos.
 *
 * Rodar: node tests/test_garantia_qualidade.js
 */
'use strict';
const assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm');

const ficha = fs.readFileSync('modulos/ficha-estudo.js', 'utf8');
assert.ok(ficha.indexOf('gqSecaoHtml(qid,sid,study)') > 0 && ficha.indexOf('gqSecaoHtml') < ficha.indexOf('studyAuditHtml(study)'),
  'a ficha mostra a GQ antes da trilha');
const idx = fs.readFileSync('index.html', 'utf8'), sw = fs.readFileSync('sw.js', 'utf8');
assert.ok(/<script src="vendor\/gq-core\.js\?v=\d+"><\/script>/.test(idx), 'o motor está no index.html');
assert.ok(idx.indexOf('vendor/gq-core.js') < idx.indexOf('modulos/garantia-qualidade.js'), 'o motor carrega antes da tela');
assert.ok(sw.indexOf("'./vendor/gq-core.js?v=") > 0 && sw.indexOf("'./modulos/garantia-qualidade.js?v=") > 0, 'os dois estão no sw.js');

/* ---- contexto mínimo do app ---- */
let forms = [], toasts = [], alerts = [], confirms = [], rubrica = null, aberto = 0, salvo = 0, hoje = '2026-12-19';
const ctx = {
  console, Date, Math, JSON, Object, Array, String, Number, RegExp, isFinite, setTimeout, Blob: function (p) { this.p = p; },
  URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
  _authUser: { email: 'gq@teste.claude' }, data: {}, ts: 100,
  todayISO: () => hoje, isoToBR: (i) => i.slice(8, 10) + '/' + i.slice(5, 7) + '/' + i.slice(0, 4),
  _agFormatDateTime: (v) => String(v), _nP: (n, a, b) => n === 1 ? a : b,
  esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
  _identidadeBPL: (nome, por) => ({ nome: nome || 'Não identificado', email: por }),
  _pvAutor: () => ({ em: '2026-12-19T12:00:00Z', por: ctx._authUser.email, nome: 'TESTE Claude' }),
  _agoraTS: () => ++ctx.ts, save: () => { salvo++; }, openStudyDetail: () => { aberto++; },
  _stxToast: (t) => toasts.push(t), alert: (t) => alerts.push(t), confirm: (t) => { confirms.push(t); return true; },
  _formulario: (o, onOk) => forms.push({ o, onOk }),
  openRubrica: (cb) => { rubrica = cb; },
  _seloAssinatura: (a) => '<div data-selo="' + (a ? a.hash : '') + '"></div>',
  logStudyAuditInObject: (s, acao, det) => { (s.audit = s.audit || []).push({ action: acao, details: det }); },
  document: { getElementById: () => null, createElement: () => ({ style: {}, click() {}, remove() {} }), body: { appendChild() {} } }
};
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['vendor/eventos-core.js', 'vendor/assinatura-core.js', 'vendor/gq-core.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx);
/* O escape de id em onclick é o do app (modulos/agracta-util.js). */
{ const u = fs.readFileSync('modulos/agracta-util.js', 'utf8'), i = u.indexOf('function _jsArg('); vm.runInContext(u.slice(i, u.indexOf('\n', i)), ctx); }
vm.runInContext(`function _estudoDe(qid,sid){ var q=data[qid]||{}; return (q.estudos||[]).find(function(x){ return x&&x.id===sid; }); }
function _assinaturaNova(escopo,conteudo,sig){ return AssinaturaCore.assinar(escopo,conteudo,{por:_authUser.email,nome:'TESTE Claude GQ',significado:sig}); }`, ctx);
vm.runInContext(fs.readFileSync('modulos/garantia-qualidade.js', 'utf8'), ctx);

const s = { id: 'sTESTE', codigo: 'TESTE-GQ-02', autorEmail: 'diretor@teste.claude', audit: [] };
ctx.data.q1 = { estudos: [s] };
function preencher(v) { const f = forms.shift(); assert.ok(f, 'um formulário abriu'); return f.onOk(v); }

/* seção vazia */
let h = ctx.gqSecaoHtml('q1', 'sTESTE', s);
assert.match(h, /Nenhuma inspeção planejada/); assert.match(h, /Planejar inspeção/); assert.match(h, /Declaração da GQ/);

/* planejar: erro aparece no formulário, acerto grava */
ctx.gqPlanejar('q1', 'sTESTE');
assert.match(preencher({ tipo: 'instalacao', fase: '', escopo: '', prevista: '', inspetor: '' }), /instalação ou o processo/);
ctx.gqPlanejar('q1', 'sTESTE');
assert.equal(preencher({ tipo: 'estudo', fase: 'aplicacao', escopo: '', prevista: '2026-12-10', inspetor: 'TESTE GQ' }), '');
assert.equal(s.gq.inspecoes.length, 1); assert.equal(salvo, 1); assert.ok(s._ts > 100);
assert.match(s.audit[0].details, /Inspeção planejada: Inspeção do estudo · Aplicação para 10\/12\/2026/);
const iid = s.gq.inspecoes[0].id;
h = ctx.gqSecaoHtml('q1', 'sTESTE', s);
assert.match(h, /Planejada, data passou/); assert.match(h, /Registrar inspeção feita/);

/* registrar a inspeção feita */
ctx.gqRealizar('q1', 'sTESTE', iid);
assert.match(preencher({ data: '2026-12-20', relatoDE: '', relatoGerencia: '', resumo: '' }), /ainda não chegou/);
ctx.gqRealizar('q1', 'sTESTE', iid);
assert.equal(preencher({ data: '2026-12-10', relatoDE: '2026-12-11', relatoGerencia: '', resumo: 'Aplicação conferida' }), '');
assert.equal(s.gq.inspecoes[0].realizada.registradaPor.por, 'gq@teste.claude');
assert.match(ctx.gqSecaoHtml('q1', 'sTESTE', s), /Realizada, falta relato à gerência/);

/* achado, resposta do diretor, encerramento */
ctx.gqAchado('q1', 'sTESTE', iid);
assert.equal(preencher({ descricao: 'Bico sem registro de vazão', gravidade: 'maior', requisito: 'POP 7' }), '');
const aid = s.gq.inspecoes[0].achados[0].id;
ctx._authUser = { email: 'diretor@teste.claude' };
ctx.gqResponder('q1', 'sTESTE', iid, aid);
assert.equal(preencher({ texto: 'Vazão medida e anexada', acao: '' }), '');
ctx._authUser = { email: 'gq@teste.claude' };
ctx.gqEncerrar('q1', 'sTESTE', iid, aid);
assert.equal(preencher({ comentario: '' }), '');
h = ctx.gqSecaoHtml('q1', 'sTESTE', s);
assert.match(h, /Achado 1<\/b> · Maior: Bico sem registro de vazão/); assert.match(h, /Encerrado pela GQ/);
assert.match(h, /Resposta do DE: Vazão medida e anexada/);

/* declaração ainda não pronta: não assina */
ctx.gqAssinarDeclaracao('q1', 'sTESTE');
assert.match(alerts.pop(), /gerência/); assert.equal(rubrica, null);
/* o papel de GQ, como papeis-app.js entrega */
let gqs = []; ctx.AgractaPapeis = { souGq: () => gqs.indexOf(ctx._authUser.email) >= 0 };

/* completa: relato à gerência + auditoria do relatório */
ctx.gqRealizar('q1', 'sTESTE', iid);
assert.equal(preencher({ data: '2026-12-10', relatoDE: '2026-12-11', relatoGerencia: '2026-12-12', resumo: 'Aplicação conferida' }), '');
assert.equal(s.gq.inspecoes[0].realizada.registradaPor.por, 'gq@teste.claude', 'corrigir a data não troca quem inspecionou');
ctx.gqPlanejar('q1', 'sTESTE');
preencher({ tipo: 'estudo', fase: 'relatorio', escopo: '', prevista: '2026-12-18', inspetor: '' });
const rid = s.gq.inspecoes[1].id;
ctx.gqRealizar('q1', 'sTESTE', rid);
preencher({ data: '2026-12-18', relatoDE: '2026-12-18', relatoGerencia: '2026-12-19', resumo: '' });
ctx.gqAssinarDeclaracao('q1', 'sTESTE');
assert.match(alerts.pop(), /papel de GQ/); assert.equal(rubrica, null, 'sem o papel de GQ não assina');
gqs = ['gq@teste.claude', 'diretor@teste.claude', 'avaliador@teste.claude'];
ctx.gqAssinarDeclaracao('q1', 'sTESTE');
assert.equal(typeof rubrica, 'function', 'abre a confirmação de assinatura de sempre');
rubrica(null);
assert.equal(s.gq.declaracao, undefined, 'sem o toque em Assinar, nada é assinado');
ctx.gqAssinarDeclaracao('q1', 'sTESTE'); rubrica(true);
assert.equal(s.gq.declaracao.assinatura.escopo, 'gq.declaracao');
assert.equal(s.gq.declaracao.assinatura.por, 'gq@teste.claude');
assert.ok(ctx.AssinaturaCore.conferir(s.gq.declaracao.assinatura, ctx.GqCore.conteudoDeclaracao(s, s.gq)).ok);
assert.match(s.audit[s.audit.length - 1].details, /Declaração da GQ assinada \(2 inspeções\)/);
assert.match(ctx.gqSecaoHtml('q1', 'sTESTE', s), /Declaração assinada por TESTE Claude GQ/);

/* quem conduz o estudo não assina, nem com o papel de GQ */
rubrica = null; ctx._authUser = { email: 'diretor@teste.claude' };
ctx.gqAssinarDeclaracao('q1', 'sTESTE');
assert.match(alerts.pop(), /Quem conduz o estudo não assina como GQ: você criou o estudo/); assert.equal(rubrica, null);
ctx._authUser = { email: 'Avaliador@teste.claude' }; s.avaliacoes = [{ id: 'a1', carimbo: { rubrica: 'x', rubricaPor: 'avaliador@teste.claude' } }];
ctx.gqAssinarDeclaracao('q1', 'sTESTE');
assert.match(alerts.pop(), /você assinou avaliação do estudo/); assert.equal(rubrica, null);
delete s.avaliacoes;
ctx._authUser = { email: 'gq@teste.claude' };

/* arquivo para imprimir */
const doc = ctx.gqDeclaracaoHtml(s);
assert.match(doc, /^<!DOCTYPE html>/); assert.match(doc, /TESTE-GQ-02/);
assert.match(doc, /<td>Aplicação<\/td><td>10\/12\/2026<\/td><td>11\/12\/2026<\/td><td>12\/12\/2026<\/td>/);
assert.match(doc, /Assinada eletronicamente por TESTE Claude GQ/);
assert.match(doc, /Nome \(Garantia da Qualidade\)<\/div><div>Assinatura<\/div><div>Data/);
assert.doesNotMatch(doc, /mudaram depois/);
/* mudou uma inspeção depois da assinatura: o arquivo avisa */
s.gq.inspecoes[1].relatoGerencia = '2026-12-18';
assert.match(ctx.gqDeclaracaoHtml(s), /mudaram depois desta assinatura/);

/* mescla do estudo (modulos/sync-mescla.js) chama o motor */
const mescla = fs.readFileSync('modulos/sync-mescla.js', 'utf8');
assert.match(mescla, /m\.gq=GqCore\.merge\(ls\.gq,cs\.gq\)/);

console.log('OK garantia da qualidade: seção, registro, achados, declaração assinada pela pessoa e arquivo para imprimir');
