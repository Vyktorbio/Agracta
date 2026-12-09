'use strict';
/* CADASTRO E PROTOCOLO: QUATRO ACHADOS DE USO (09/12/2026).
 *
 * Um estudo fictício cadastrado do zero, no celular, mostrou:
 *
 *  1. ESCOLHER UM PRODUTO NO AGROFIT APAGAVA O FORMULÁRIO. agrofitEscolher
 *     preenchia os campos e logo chamava _itensPinta(), que redesenhava o
 *     formulário vazio. Agora o rascunho dos campos é guardado antes de cada
 *     redesenho. E "Ingrediente(s) ativo(s)" guarda os nomes; o texto com números
 *     vai para a concentração (antes os dois recebiam o mesmo texto).
 *  2. O PADRÃO (CONTROLE POSITIVO) APARECIA COMO TESTEMUNHA. O dado está certo:
 *     a regra única do app é "marcado como testemunha ⇔ papel ≠ experimental", e
 *     o padrão não entra como base do % de controle. O erro era o rótulo: Calc,
 *     exportações e dossiê escreviam "(test.)"/"Testemunha" para ele.
 *  3. "FALTA PRODUTO" NUNCA SAÍA com a testemunha sem produto, que é o normal.
 *  4. O ASSISTENTE PERDIA A UNIDADE DA DOSE E O "RANDOMIZADO" ao trocar o método
 *     ou mexer na mistura: essas telas liam só os tratamentos antes de redesenhar.
 *
 * O app.js roda inteiro (state-harness) com um DOM de verdade (jsdom) no lugar
 * do stub, para que os redesenhos aconteçam como na tela.
 * Rodar: node tests/test_cadastro_protocolo_uso.js
 */
const assert = require('node:assert/strict');
const fs = require('fs');
const { JSDOM } = require('jsdom');
const c = require('./state-harness.cjs').createContext();
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };

const dom = new JSDOM('<!doctype html><html><body><div id="itensOvl"></div>' +
  '<div class="se-overlay" id="seOvl"><div class="se-panel" id="sePnl"></div></div></body></html>');
c.document = dom.window.document;
c.DoseCore = require('../vendor/dose-core.js');
c.AgrofitCore = require('../vendor/agrofit-core.js');
c.AvaliacaoCore = require('../vendor/avaliacao-core.js');
for (const f of ['_stxToast', 'cloudSave']) c[f] = () => {};

/* ---- 1. Agrofit e o formulário de item novo -------------------------------- */
console.log('\n1. Item novo escolhido no Agrofit');
const doc = c.document, val = (id) => (doc.getElementById(id) || {}).value;
c._agrofitCat = c.AgrofitCore.carregar(JSON.parse(fs.readFileSync('data/agrofit.json', 'utf8')));
const prod = c._agrofitCat.produtos.filter((p) => p.marcas.length && /\d/.test(p.ativos || ''))[0];
ok(!!prod, 'o catálogo tem um produto para escolher: ' + (prod && prod.marcas[0]));
c.ensureItens(); c._itemAberto = '__novo__'; c._itNovoRascunho = null; c._itensPinta();
ok(!!doc.getElementById('itNome'), 'o formulário de item novo está na tela');
doc.getElementById('itNovoCodigo').value = 'COD-PATROC-7';                /* digitado antes de escolher */
c.agrofitEscolher(prod.nr, prod.marcas[0]);
const esperado = c.AgrofitCore.paraItem(prod, prod.marcas[0]);
ok(val('itNome') === esperado.nome, 'depois do redesenho o nome do Agrofit continua no campo (era: vazio)');
ok(val('itNovoRegistro') === esperado.registro && val('itNovoTitular') === esperado.titular,
  'registro e titular continuam no campo: ' + val('itNovoRegistro') + ' · ' + val('itNovoTitular'));
ok(val('itNovoAtivos') === esperado.concentracao, 'a concentração continua no campo');
ok(val('itNovoTipo') === esperado.tipo, 'o tipo do catálogo fica selecionado: ' + val('itNovoTipo'));
ok(val('itNovoCodigo') === 'COD-PATROC-7', 'o código que a pessoa já tinha digitado não se perde');
let gravado = null; const itemNovoReal = c.itemNovo;
c.itemNovo = (d) => { gravado = d; return { id: 'it-x', nome: d.nome }; };
c.itemNovoSalvar();
ok(gravado && gravado.nome === esperado.nome && gravado.registro === esperado.registro, 'salvar grava o item com os dados do Agrofit');
ok(c._itNovoRascunho === null, 'o rascunho é limpo ao salvar');

console.log('\n   Ingrediente ativo x concentração');
c._itemAberto = '__novo__'; c._itNovoRascunho = null; c._agrofitSel = null; c._itensPinta();
doc.getElementById('itNome').value = 'Produto XYZ';
doc.getElementById('itNovoAtivos').value = 'Etiprole 70 g/L + Bifentrina 45 g/L';
c.itemNovoSalvar();
ok(gravado.concentracao === 'Etiprole 70 g/L + Bifentrina 45 g/L', 'a concentração guarda o texto digitado');
ok(gravado.ativos === 'Etiprole + Bifentrina', 'os ativos guardam só os nomes: ' + gravado.ativos);
c._itemAberto = '__novo__'; c._itNovoRascunho = null; c._itensPinta();
doc.getElementById('itNome').value = 'Biológico B';
doc.getElementById('itNovoAtivos').value = 'Bacillus subtilis';
c.itemNovoSalvar();
ok(gravado.ativos === 'Bacillus subtilis', 'sem número reconhecido, os ativos ficam com o texto digitado');
c.itemVoltar();
ok(c._itNovoRascunho === null, 'Cancelar limpa o rascunho');
c.itemNovo = itemNovoReal;

/* ---- 2. papel de controle: rótulo ------------------------------------------ */
console.log('\n2. Padrão (controle positivo) não é rotulado como testemunha');
const est = {
  id: 'S', codigo: 'EST-P', numRepeticoes: 4, tratamentos: [
    { id: 'T1', produto: '', dose: '', testemunha: true, papelControle: 'sem_intervencao' },
    { id: 'T2', produto: 'Padrão Comercial', dose: '1', testemunha: true, papelControle: 'positivo' },
    { id: 'T3', produto: 'Experimental A', dose: '0,5', testemunha: false, papelControle: 'experimental' }]
};
ok(c.studyTestemunha(est) === 'T1', 'a base do % de controle continua sendo T1 (dado intocado)');
ok(c._papelMarca(est, 'T1') === ' (test.)', 'T1 sai como "(test.)"');
ok(c._papelMarca(est, 'T2') === ' (padrão)', 'T2 sai como "(padrão)", não "(test.)"');
ok(c._papelMarca(est, 'T3') === '', 'T3 não leva marca');
ok(c.papelControleRotulo(est.tratamentos[1]) === 'Padrão (controle positivo)', 'o dossiê escreve "Padrão (controle positivo)"');
ok(c.papelControleCurto({ id: 'T9', testemunha: true, papelControle: 'sem_alvo' }) === 'sem alvo', 'testemunha não infestada sai como "sem alvo"');
const ep = fs.readFileSync('estudo-pagina.js', 'utf8');
ok(/w\.papelControleRotulo\(o\)/.test(ep) && /ref\?e\(ref\):t\.testemunha/.test(ep), 'o dossiê usa o papel do tratamento, e só sem ele cai em "Testemunha"');

/* ---- 3. "Falta produto" ----------------------------------------------------- */
console.log('\n3. Testemunha sem produto não deixa o protocolo pendente');
c.normalizeStudy = (s) => s;
est.aplicacoes = []; est.avaliacoes = [];
let wf = c._studyWorkflow('Q', est);
let prot = wf.steps ? wf.steps.filter((s) => s.id === 'protocolo')[0] : null;
const detalhe = (w) => JSON.stringify(w);
ok(!/Falta[^"]*produto/.test(detalhe(wf)), 'T1 testemunha sem produto: o protocolo não diz "Falta produto"');
est.tratamentos[1].produto = '';
wf = c._studyWorkflow('Q', est);
ok(/Falta[^"]*produto/.test(detalhe(wf)), 'o padrão sem produto continua cobrado');
est.tratamentos[1].produto = 'Padrão Comercial';
c.window.studyTestemunha = c.studyTestemunha;
vmRun('protocolo-menu.js');
const diag = c.AgProtocoloMenu.diagnostico('Q', est);
ok(!diag.falta.some((f) => /produto/.test(f.txt)), 'o menu do protocolo também não cobra produto da testemunha');

/* ---- 4. assistente: ler o estudo inteiro antes de redesenhar ---------------- */
console.log('\n4. Unidade da dose e "randomizado" sobrevivem aos redesenhos');
c.data = { Q: { nome: 'Quadra Q', estudos: [] } }; c.curV = 'Q';
c.workingStudy = c.normalizeStudy({ id: 'S2', codigo: 'EST-W', numRepeticoes: 4, numAplicacoes: 1, desenho: 'dbc',
  metodoAplicacao: Object.keys(c.APLIC_METODOS)[0], tratamentos: [{ id: 'T1', produto: '', dose: '', testemunha: true }, { id: 'T2', produto: 'A', dose: '1' }],
  aplicacoes: [], avaliacoes: [] });
c.studyEditStep = 3;
c.renderStudyEditModal();
const pnl = doc.getElementById('sePnl');
ok(!!doc.getElementById('seCodigo') && !!doc.getElementById('seParcelaComp'), 'o cadastro completo está na tela');
const un = doc.getElementById('seDoseUnid'), rnd = doc.getElementById('seRandomizado');
ok(!!un && !!rnd, 'a unidade da dose e o "randomizado" estão na tela');
const unidade = Array.from(un.options).map((o) => o.value).filter((v) => v && v !== un.value)[0];
un.value = unidade; rnd.checked = true;
doc.getElementById('seParcelaComp').value = '5'; doc.getElementById('seParcelaLarg').value = '3';
function confere(acao) {
  ok(c.workingStudy.doseUnidade === unidade && c.workingStudy.randomizado === true,
    acao + ': o estudo guarda ' + unidade + ' e randomizado');
  ok(doc.getElementById('seDoseUnid').value === unidade && doc.getElementById('seRandomizado').checked,
    acao + ': a tela redesenhada continua mostrando os dois');
}
c._seMetodoSync(); confere('trocar o método');
c.seTratCompNovo(1); confere('"+ Item / adjuvante"');
c.seTratCompCancelar(); confere('cancelar o item da mistura');
ok(c.workingStudy.protocolo && c.workingStudy.protocolo.tamanhoParcela === '5x3 m', 'o tamanho da parcela digitado também foi lido');
void pnl;

function vmRun(f) { require('vm').runInContext(fs.readFileSync(f, 'utf8'), c, { filename: f }); }
console.log('\nCadastro e protocolo: ' + n + ' verificações OK.');
