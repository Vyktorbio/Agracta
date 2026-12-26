'use strict';
/* CELULAR: SELO SOBRE O SALVAR, MISTURA SÓ COM ITEM DO BANCO, FRASCO "2000".
 *
 * Achados de uso (09/12/2026), num celular de 412 px:
 *
 *  1. O SELO DE SINCRONIZAÇÃO (fixo no rodapé, z 1250) cobria a linha de botões
 *     das folhas: SALVAR/CANCELAR da quadra, Iniciar/Terminar da aplicação. E o
 *     painel "Editar quadras" (#edPanel, z 1200) ficava por cima do formulário da
 *     quadra. Agora o app marca body.ag-folha-aberta quando uma folha cobre a
 *     tela, e body.ag-folha-topo-livre quando ela deixa o fundo escurecido à vista
 *     no topo; o CSS sobe o selo para lá e esconde o #edPanel.
 *  2. A MISTURA SÓ ACEITAVA ITEM DO BANCO, e com o banco vazio mandava sair do
 *     estudo. Agora o compositor tem "+ Cadastrar novo item…", sem perder a dose
 *     já digitada.
 *  3. A CAPACIDADE DO FRASCO "2000" VIRAVA 2000 L. Agora há seletor de unidade
 *     (mL de partida para costal e bancada), e salvar acima do que cabe no
 *     equipamento do método pede confirmação.
 *
 * Rodar: node tests/test_celular_folhas.js
 */
const assert = require('node:assert/strict');
const fs = require('fs');
const { JSDOM } = require('jsdom');
const c = require('./state-harness.cjs').createContext();
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };

const dom = new JSDOM('<!doctype html><html><body>' +
  '<div class="overlay" id="eOvl" style="position:fixed;z-index:999;display:none"></div>' +
  '<div class="se-overlay" id="sdOvl" style="position:fixed;z-index:1100;display:none"></div>' +
  '<div id="edPanel" class="gr-panel" style="position:fixed;z-index:1200"></div>' +
  '<div id="cloudBadge" class="cloud-badge" style="position:fixed;z-index:1250"></div>' +
  '<div class="se-overlay" id="seOvl"><div class="se-panel" id="sePnl"></div></div></body></html>');
const W = dom.window, doc = W.document;
c.document = doc; c.getComputedStyle = W.getComputedStyle.bind(W);
c.window.innerWidth = 412; c.window.innerHeight = 860;
c.DoseCore = require('../vendor/dose-core.js');
c.BioCalculoCampo = require('../vendor/biocalc-campo-core.js');
for (const f of ['_stxToast', 'cloudSave']) c[f] = () => {};

/* ---- 1. folha aberta -------------------------------------------------------- */
console.log('\n1. Selo e painel de edição com folha aberta');
const tela = { top: 0, left: 0, right: 412, bottom: 860, width: 412, height: 860 };
for (const id of ['eOvl', 'sdOvl']) doc.getElementById(id).getBoundingClientRect = () => tela;
doc.getElementById('edPanel').getBoundingClientRect = () => ({ top: 700, left: 36, right: 376, bottom: 840, width: 340, height: 140 });
const conteudo = doc.createElement('div');                 /* "conteúdo" de uma página cheia */
let topo = null;                                           /* o que está no topo da tela */
doc.elementsFromPoint = () => [doc.getElementById('cloudBadge'), topo].filter(Boolean);
ok(c._agFolhaAberta() === null, 'sem folha aberta: nada marcado (o #edPanel não conta como folha)');
c._agFolhaMarcar();
ok(!doc.body.classList.contains('ag-folha-aberta'), 'sem folha: o <body> fica sem a classe');

doc.getElementById('eOvl').style.display = 'flex'; topo = doc.getElementById('eOvl');
ok(c._agFolhaAberta() === doc.getElementById('eOvl'), 'formulário da quadra aberto é reconhecido como folha');
c._agFolhaMarcar();
ok(doc.body.classList.contains('ag-folha-aberta') && doc.body.classList.contains('ag-folha-topo-livre'),
  'folha que sobe do rodapé: ag-folha-aberta e ag-folha-topo-livre (o selo vai para o topo)');
doc.getElementById('eOvl').style.display = 'none';

doc.getElementById('sdOvl').style.display = 'flex'; topo = conteudo;
c._agFolhaMarcar();
ok(doc.body.classList.contains('ag-folha-aberta') && !doc.body.classList.contains('ag-folha-topo-livre'),
  'página cheia (detalhe do estudo, "‹ voltar" no topo): o selo fica no rodapé');
doc.getElementById('sdOvl').style.display = 'none';
c._agFolhaMarcar();
ok(!doc.body.classList.contains('ag-folha-aberta'), 'fechou a folha: a classe sai');

const css = fs.readFileSync('agracta-visual.css', 'utf8');
ok(/body\.ag-folha-topo-livre #cloudBadge\.cloud-badge\{top:[^}]*bottom:auto!important\}/.test(css), 'o CSS sobe o selo só com o topo livre');
ok(/body\.ag-folha-aberta #edPanel\{display:none!important\}/.test(css), 'o CSS esconde o #edPanel com folha aberta');

/* ---- 2. mistura com cadastro rápido ----------------------------------------- */
console.log('\n2. Mistura: cadastrar item sem sair do estudo');
c.ITENS = {}; c._delItens = {};
const itensAntes = c.itensLista().length;
ok(itensAntes === 0, 'banco de itens vazio');
c.data = { Q: { nome: 'Quadra Q', estudos: [] } }; c.curV = 'Q';
c.workingStudy = c.normalizeStudy({ id: 'S', codigo: 'EST-M', numRepeticoes: 4, numAplicacoes: 1, desenho: 'dbc', metodoAplicacao: 'co2',
  tratamentos: [{ id: 'T1', produto: '', dose: '', testemunha: true }, { id: 'T2', produto: 'Fungicida A', dose: '0,5 L/ha' }], aplicacoes: [], avaliacoes: [] });
c.studyEditStep = 3; c.renderStudyEditModal();
let alertou = null; c.alert = (m) => { alertou = m; };
c.seTratCompNovo(1);
ok(alertou === null, 'banco vazio não manda mais sair do estudo (era: alerta "Cadastre um item no banco…")');
ok(!!doc.getElementById('seCompNovoNome1'), 'o compositor já abre no cadastro rápido');
doc.getElementById('seCompValor1').value = '0,25';
doc.getElementById('seCompNovoNome1').value = 'Óleo mineral';
doc.getElementById('seCompNovoTipo1').value = 'adjuvante';
c.seTratCompItemNovoSalvar(1);
const novo = c.itensLista().filter((it) => it.nome === 'Óleo mineral')[0];
ok(!!novo && novo.tipo === 'adjuvante', 'o item foi para o Banco de itens como adjuvante');
ok(doc.getElementById('seCompItem1').value === novo.id, 'e já fica escolhido no compositor');
ok(doc.getElementById('seCompValor1').value === '0,25', 'a dose já digitada não se perde');
ok(!doc.getElementById('seCompNovoNome1'), 'o mini-formulário fecha');
const opcoes = Array.from(doc.getElementById('seCompItem1').options).map((o) => o.value);
ok(opcoes.indexOf('__novo__') >= 0, 'a lista sempre oferece "+ Cadastrar novo item…"');
c.seTratCompItemMudou(1, '__novo__');
ok(!!doc.getElementById('seCompNovoNome1'), 'escolher essa opção abre o cadastro rápido');
doc.getElementById('seCompNovoNome1').value = 'óleo MINERAL';
c.seTratCompItemNovoSalvar(1);
ok(c.itensLista().length === 1 && doc.getElementById('seCompItem1').value === novo.id, 'mesmo nome usa o item que já existe, sem duplicar');
c.seTratCompConfirmar(1);
const t2 = c.workingStudy.tratamentos[1];
ok(c.tratComponentes(t2).some((k) => k.itemId === novo.id), 'confirmar põe o item na receita do tratamento');

/* ---- 3. capacidade do frasco ------------------------------------------------ */
console.log('\n3. Capacidade do frasco com unidade');
ok(c._capFrascoL('2000', 'mL') === 2, '"2000" com mL no seletor são 2 L');
ok(c._capFrascoL('2000') === 2000, 'número puro sem seletor continua litro (estudos antigos)');
ok(c._capFrascoL('2 L', 'mL') === 2 && Math.abs(c._capFrascoL('500 mL', 'L') - 0.5) < 1e-12, 'unidade escrita vale mais que o seletor');
ok(c._capFrascoUnidadeInicial({ metodoAplicacao: 'co2', capacidadeFrasco: 0 }, 'Q') === 'mL', 'costal sem valor: o seletor abre em mL');
ok(c._capFrascoUnidadeInicial({ metodoAplicacao: 'tractor', capacidadeFrasco: 0 }, 'Q') === 'L', 'trator sem valor: abre em L');
ok(c._capFrascoUnidadeInicial({ metodoAplicacao: 'co2', capacidadeFrasco: 2 }, 'Q') === 'L', 'valor gravado de 2 L abre em L');
ok(c._capFrascoNumero(0.2, 'mL') === '200' && c._capFrascoNumero(2, 'L') === '2', 'o número mostrado acompanha a unidade');
ok(c._capFrascoLimiteL({ metodoAplicacao: 'co2' }, 'Q') === 30 && c._capFrascoLimiteL({ metodoAplicacao: 'tractor' }, 'Q') === 5000, 'limite por método: costal 30 L, trator 5000 L');

c.studyEditStep = 4; c.renderStudyEditModal();
const cap = doc.getElementById('seCapFrasco'), un = doc.getElementById('seCapUnid');
ok(!!cap && !!un && un.value === 'mL', 'o cadastro mostra o seletor, em mL para costal');
cap.value = '2000'; c.syncStudyInputs();
ok(c.workingStudy.capacidadeFrasco === 2, 'digitar 2000 com mL grava 2 L (era: 2000 L)');
un.value = 'L'; cap.value = '2000';
let perguntou = null; c.confirm = (m) => { perguntou = m; return false; };
c._bloqueadoPorFinalizacao = () => false;
c.saveStudyV2();
ok(/2000 L/.test(perguntou || '') && /até 30 L/.test(perguntou), 'salvar 2000 L num costal pergunta antes');
ok(c.data.Q.estudos.length === 0 && c.studyEditStep === 4, 'respondendo "não", nada é gravado e a tela volta à etapa do frasco');
const ficha = require('./_fonte_app.cjs')();
ok(/'frasco '\+_br\(study\.capacidadeFrasco\)\+' L'\+\(study\.capacidadeFrasco>_capFrascoLimiteL\(study,qid\)\?' ⚠ confira a unidade'/.test(ficha), 'a ficha do estudo marca capacidade antiga acima do limite');

console.log('\nCelular: ' + n + ' verificações OK.');
