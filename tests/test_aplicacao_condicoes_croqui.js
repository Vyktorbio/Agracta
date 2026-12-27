'use strict';
/* APLICAÇÃO: CONDIÇÕES E EXECUÇÃO, UMA HORA DE INÍCIO, CORREÇÃO COM MOTIVO;
   CROQUI SEM POSIÇÃO EM ESQUEMA POR BLOCO.
 *
 * Achados de uso (09/12/2026), registrando uma aplicação no campo:
 *
 *  1. SEM REDE, A APLICAÇÃO FICAVA SEM CLIMA, e aplicador, equipamento, bicos e
 *     pressão não tinham onde entrar. Agora há "Condições e execução": o que a
 *     estação traz entra marcado "estação"; o que se digita, "medição manual";
 *     aplicador/equipamento/bicos/pressão vêm da aplicação anterior.
 *  2. "HORA" E "▶ INICIAR" ERAM DUAS HORAS. Agora é uma, a de início; o Iniciar
 *     sugere a do campo quando ela difere da hora de agora.
 *  3. APLICAÇÃO REGISTRADA NÃO SE CORRIGIA, SÓ SE EXCLUÍA. Agora ✎ pede o motivo
 *     e a trilha grava de -> para com ele, inclusive se a folha fecha sem Salvar
 *     depois de um ▶/⏹.
 *  4. O CROQUI SEM POSIÇÃO ERA UMA FILEIRA T1A, T1B… na ordem do cadastro. Agora
 *     é um esquema por bloco, na ordem do sorteio, e avisa bloco em T1→Tn.
 *  5. O PAINEL DA FOLHA NO CELULAR cortava o conteúdo em 88dvh sem rolagem: o
 *     resto vazava para fora do fundo branco.
 *
 * Rodar: node tests/test_aplicacao_condicoes_croqui.js
 */
const assert = require('node:assert/strict');
const fs = require('fs');
const { JSDOM } = require('jsdom');
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };

/* =========================== APLICAÇÃO (app.js) =========================== */
const c = require('./state-harness.cjs').createContext();
const dom = new JSDOM('<!doctype html><html><body><div id="eeOvl"><div id="eePnl"></div></div></body></html>');
const doc = dom.window.document;
c.document = doc;
let toasts = [], prompts = [], respostas = [], alerts = [], climaCb = null, salvos = 0;
c.prompt = (msg, def) => { prompts.push({ msg, def }); return respostas.length ? respostas.shift() : null; };
c.alert = m => alerts.push(m);
c._stxToast = m => toasts.push(m);
c._carimboClima = function () { climaCb = arguments[arguments.length - 1]; };
for (const f of ['_janelaRepinta', '_aplRenderClimaBox', 'openStudyDetail', 'carimbar', '_recarimbaEvento',
  'aplicacaoBaixarLotes', 'cloudSave', 'cloudSaveSoon', 'cloudApplyPending', 'updateTodayBadge', 'updateAgendaBadge', 'setUnsavedChanges']) c[f] = () => {};
c.save = () => { salvos++; };
c.bbchListDaQuadra = () => null;
c.aplicacaoHerancaHtml = () => '';
c.aplicacaoMemoriaAuto = () => null;
c.janelaRegistro = () => null;
c._bloqueadoPorFinalizacao = () => false;
c.todayISO = () => '2026-12-09';
c._agNowHHMM = () => '15:40';

const study = {
  id: 'S1', codigo: 'EST-T', tratamentos: [{ id: 'T1' }, { id: 'T2' }], numRepeticoes: 2, avaliacoes: [],
  aplicacoes: [
    { id: 'A1', data: '2026-11-20', hora: '08:00', bbch: '', obs: '',
      condicoes: { aplicador: 'J. Pereira', equipamento: 'Costal CO2', bicos: 'TT 110.02', pressao: '2,5 bar', temp: 24, fonte: { temp: 'manual' } } },
    { id: 'A2', data: '2026-12-09', bbch: '', obs: '' }
  ]
};
c.data = { Q1: { nome: 'Q1', estudos: [study] } };
c.curV = 'Q1'; c.curSid = 'S1';
const $ = id => doc.getElementById(id);
const ultimo = () => (study.audit || [])[(study.audit || []).length - 1] || {};

console.log('\n1. Condições e execução');
c.openStudyEditAplicacao('A2');
ok($('aeCond_temp') && $('aeCond_vento') && $('aeCond_ventoDir') && $('aeCond_ceu') && $('aeCond_pressao'), 'folha tem os campos de condições e execução');
ok($('aeCond_aplicador').value === 'J. Pereira' && $('aeCond_aplicador').getAttribute('data-fonte') === 'anterior',
  'aplicador vem da aplicação anterior, marcado "anterior"');
ok(/da aplicação anterior/.test($('aeCondF_bicos').textContent), 'a etiqueta mostra de onde veio o valor');
ok(/Hora de início/.test($('eePnl').innerHTML) && !/<label>Hora<\/label>/.test($('eePnl').innerHTML), 'uma hora só: "Hora de início"');
ok($('aeCond_temp').value === '', 'temperatura vazia até haver medição');
climaCb({ fonte: 'estacao-inmet', temp: 27.36, umidade: 61.4, vento: 5.04, vento_dir: 95 });
ok($('aeCond_temp').value === '27,4' && $('aeCond_temp').getAttribute('data-fonte') === 'estacao', 'aplicação de hoje: clima da estação entra, marcado "estação"');
ok($('aeCond_ventoDir').value === 'L', 'direção do vento em graus vira ponto cardeal (95° → L)');
$('aeCond_vento').value = '6,5'; c._aplCondManual($('aeCond_vento'));
ok($('aeCond_vento').getAttribute('data-fonte') === 'manual' && /medição manual/.test($('aeCondF_vento').textContent), 'digitar troca a fonte para "medição manual"');
const lido = c._aplCondLer();
ok(lido.vento === 6.5 && lido.temp === 27.4 && lido.fonte.vento === 'manual' && lido.fonte.temp === 'estacao', 'leitura: número BR vira número, cada campo com sua fonte');
const txt = c._aplCondTexto(lido);
ok(/27,4 °C/.test(txt) && /vento 6,5 km\/h L/.test(txt) && /estação, medição manual|medição manual, estação/.test(txt) && /aplicador J\. Pereira/.test(txt),
  'texto das condições: valores em BR e as fontes');
ok(JSON.stringify(c._aplCondClima({ vento: 6.5 })) === JSON.stringify({ fonte: 'manual', temp: null, umidade: null, vento: 6.5 }),
  'sem estação, a janela confere com a medição manual');
ok(c._aplCondClima({ aplicador: 'x' }) === null, 'sem temperatura, UR nem vento: nada para a janela');

console.log('\n2. Clima de outro dia não entra como "de agora"');
study.aplicacoes.push({ id: 'A3', data: '2026-12-01', bbch: '', obs: '' });
c.openStudyEditAplicacao('A3');
climaCb({ fonte: 'estacao-inmet', temp: 30, umidade: 40, vento: 3 });
ok($('aeCond_temp').value === '', 'aplicação de 01/12: o clima de hoje não preenche as condições');
c.closeEventEdit();

console.log('\n3. ▶ Iniciar usa a hora do campo');
c.openStudyEditAplicacao('A2');
$('aeHora').value = '07:15';
respostas = ['07:15']; prompts = [];
c.aplMarcarClima('inicio');
ok(prompts.length === 1 && prompts[0].def === '07:15', 'hora do campo difere da de agora: pergunta, sugerindo a do campo');
climaCb({ fonte: 'modelo', temp: 22, umidade: 80, vento: 2 });
const a2 = study.aplicacoes.find(a => a.id === 'A2');
ok(a2.inicio && a2.inicio.hora === '07:15', 'início gravado com a hora do campo, não a de quem digita');
c.closeEventEdit();
ok(ultimo().action === 'Edição de Aplicação' && /APL de [0-9/]*, fechada sem tocar em Salvar: Início \(▶\): \(vazio\) -> 07:15/.test(ultimo().details),
  'fechou sem Salvar depois do ▶: a mudança entra na trilha');

c.openStudyEditAplicacao('A2');
$('aeHora').value = ''; respostas = []; prompts = [];
c.aplMarcarClima('inicio');
ok(prompts.length === 0, 'campo vazio: não pergunta, marca agora');
climaCb(null);
ok($('aeHora').value === '15:40', 'e preenche a hora de início com a marcada');
c.closeEventEdit();

console.log('\n4. Corrigir com motivo');
alerts = []; respostas = ['   ']; $('eePnl').innerHTML = '';
c.corrigirAplicacao('A1');
ok(alerts.length === 1 && $('eePnl').innerHTML === '' && !c._aplReopen, 'motivo vazio: recusa, nada abre');
respostas = [null]; c.corrigirAplicacao('A1');
ok($('eePnl').innerHTML === '' && !c._aplReopen, 'cancelar o motivo não abre nada');
respostas = ['Vento anotado errado na prancheta'];
c.corrigirAplicacao('A1');
ok(/Aplicação 1( de \d)? — correção/.test($('eePnl').innerHTML) && /Vento anotado errado/.test($('eePnl').innerHTML), 'abre "Aplicação — correção" com o motivo à vista');
ok(/Salvar correção/.test($('eePnl').innerHTML), 'botão vira "Salvar correção"');
$('aeCond_vento').value = '4,2'; c._aplCondManual($('aeCond_vento'));
$('aeCond_aplicador').value = 'J. Pereira';
c.saveAplicacao();
const ent = ultimo();
ok(ent.action === 'Correção de Aplicação', 'trilha: ação "Correção de Aplicação"');
const ej = JSON.stringify(ent);
ok(/Vento \(km\/h\): \(vazio\) -> 4,2/.test(ej), 'trilha: de -> para, em BR');
ok(!/Motivo: Vento anotado errado/.test(ent.details||'') && /"motivo":"Vento anotado errado na prancheta"/.test(ej), 'trilha: motivo só no campo estruturado (a trilha o mostra uma vez, não duas)');
ok(/"total_mudancas":1/.test(ej) && !/Aplicador/.test(ej), 'só o que mudou: aplicador igual não entra');
ok(toasts.includes('✓ Correção salva na trilha'), 'aviso diz que a correção foi para a trilha');
ok(!c._aplReopen && !c._aplBase, 'estado da correção limpo depois de salvar');
ok(study.aplicacoes.find(a => a.id === 'A1').condicoes.fonte.vento === 'manual', 'a correção guarda a fonte do valor');

console.log('\n5. Diff e texto');
const d = c._aplDiff({ data: '2026-01-01', obs: 'a', condicoes: { pressao: '2.5' } }, { data: '2026-01-02', obs: 'b', condicoes: { pressao: '3' } });
ok(d.length === 3 && d.some(x => x.obs), 'diff: data, condição e obs');
ok(c._aplDiffTexto(d) === 'Data: 01/01/2026 -> 02/01/2026; Pressão de trabalho: 2,5 -> 3; Obs alteradas', 'texto do diff');
ok(c._aplValorBR('J. Pereira') === 'J. Pereira' && c._aplValorBR('6.5') === '6,5' && c._aplValorBR('') === '(vazio)', 'vírgula só em número');
ok(c._aplDiffTexto([]) === 'Nenhuma alteração de conteúdo', 'sem mudança: diz que não houve');

console.log('\n6. Linha da aplicação e trilha');
const src = require('./_fonte_app.cjs')();
ok(/corrigirAplicacao\(/.test(src) && /Corrigir aplicação APL/.test(src), 'linha da aplicação tem ✎ Corrigir');

/* =============================== CROQUI ================================ */
console.log('\n7. Croqui sem posição: esquema por bloco');
const fn = name => { const s = src.indexOf('function ' + name + '('); const e = src.indexOf('\nfunction ', s + 1); return src.slice(s, e < 0 ? src.length : e); };
const cd = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://agracta.test', runScripts: 'outside-only' }), w = cd.window, dd = w.document;
w.HTMLElement.prototype.scrollIntoView = function () {};
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w._authUser = { uid: 't' }; w.normalizeStudy = s => s; w._repLetter = r => 'ABCD'[r - 1]; w._repDisplay = w._repLetter;
w._campoCode = (t, r) => t + w._repLetter(r); w.ensureStudyRandomizacao = s => s.randomizacao; w._parseParcelaDim = () => null;
['croquiPos', 'croquiGrade', '_avRowKey', '_avRowsForStudy'].forEach(name => w.eval(fn(name)));
w.eval(fs.readFileSync('vendor/croqui-campo-core.js', 'utf8'));
const ordem = [[1, 2, 3], [3, 1, 2]];
const st = { id: 'S', codigo: 'C', numRepeticoes: 2, randomizado: true, protocolo: {}, tratamentos: [1, 2, 3].map(i => ({ id: 'T' + i })), avaliacoes: [],
  randomizacao: { ordem: ordem.flatMap((b, r) => b.map((t, i) => ({ parcela: r * 3 + i + 1, rep: r + 1, tratNum: t, tratId: 'T' + t, campo: t + 'AB'[r] }))) } };
w.data = { Q: { estudos: [st] } }; w.quadraNome = () => 'Q'; w.todayISO = () => '2026-12-09'; w.avQuemAtivo = () => null; w.estudoFinalizado = () => false;
w.agConhecimento = { projetar: () => null };
w.eval(fs.readFileSync('vendor/avaliacao-core.js', 'utf8'));
w.eval(fs.readFileSync('croqui-parcelas.js', 'utf8'));
w.AgractaParcelas.open('Q', 'S');
const blocos = [...dd.querySelectorAll('.pc-esquema .pc-bloco')];
ok(blocos.length === 2, 'um grupo por bloco');
ok([...blocos[1].querySelectorAll('[data-pc-pick] b')].map(b => b.textContent).join(' ') === '3B 1B 2B', 'bloco B na ordem do sorteio, não do cadastro');
ok(/em ordem T1→T3/.test(blocos[0].textContent) && !/em ordem/.test(blocos[1].textContent), 'bloco em T1→Tn ganha aviso para conferir');
ok(/na ordem do sorteio de cada bloco/.test(dd.querySelector('.pc-esquema .pc-hint').textContent), 'rodapé explica: sem escala, ordem do sorteio');
ok(dd.querySelectorAll('[data-pc-pick]').length === 6, 'as seis parcelas continuam selecionáveis');
st.randomizado = false; w.AgractaParcelas.open('Q', 'S');
ok(!/em ordem T1/.test(dd.querySelector('.pc-esquema').textContent) && /ordem do cadastro/.test(dd.querySelector('.pc-esquema').textContent),
  'estudo sem sorteio: sem aviso, e diz que é a ordem do cadastro');

/* ================================ CSS ================================== */
console.log('\n8. Painel da folha no celular');
const vis = fs.readFileSync('agracta-visual.css', 'utf8');
ok(/@media\s*\(max-width:\s*720px\)\s*\{[^}]*#eePnl(?:,#sePnl\))?\.se-panel\s*\{\s*max-height:\s*none\s*!important/.test(vis), 'celular: o painel da folha não corta o conteúdo em 88dvh');
const pcss = fs.readFileSync('croqui-parcelas.css', 'utf8');
ok(/\.pc-bloco\b/.test(pcss) && /\.pc-bloco-rot\b/.test(pcss), 'estilos do esquema por bloco');

console.log('\n' + n + ' verificações ok');
