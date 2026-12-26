'use strict';
/* NOME COM APÓSTROFO OU ASPAS (revisão do código, 26/12/2026).
 *
 * "Grãos d'água (g)" criado pela tela deixava a coluna sem conserto: renomear,
 * trocar o tipo, abrir as sub-amostras e apagar davam erro. O mesmo valia para o
 * código de quadra, estudo, local, item e equipamento com apóstrofo ou aspas.
 *
 * O app inteiro (index.html de verdade) é montado no jsdom, sem rede, e os botões
 * são tocados. Cada botão tem de chamar a função com o código igual ao gravado, e
 * o nome tem de aparecer na tela como foi escrito.
 * Rodar: node tests/test_nomes_com_aspas.js */
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
let JSDOM, ResourceLoader, VirtualConsole, IDBFactory;
try { ({ JSDOM, ResourceLoader, VirtualConsole } = require('jsdom')); ({ IDBFactory } = require('fake-indexeddb')); }
catch (e) { console.log('PULADO: jsdom ou fake-indexeddb não está instalado (npm install para rodar este teste).'); process.exit(0); }
let n = 0; const falhas = [];
const ok = (c, m) => { if (c) n++; else { falhas.push(m); console.log('  FALHA ' + m); } };
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const raiz = path.join(__dirname, '..');
process.on('uncaughtException', () => {}); process.on('unhandledRejection', () => {});

const COLUNAS = ["Grãos d'água (g)", 'Altura "média" (cm)', 'Peso \\ parcela (g)', 'Altura & massa <25 cm', '&#39;Vigor&#39;'];
/* o código usado em todas as telas: apóstrofo, aspas, barra invertida, & e < */
const id = (x) => x + "~d'Água \"B\" \\ C & <D> &#39;";

async function abre(dados, extra) {
  const erros = [];
  class Local extends ResourceLoader {
    fetch(url) {
      const u = new URL(url); if (u.hostname !== 'agracta.test') return null;
      if (/\.css$/.test(u.pathname) || /firebase-(app|auth|firestore)-compat/.test(u.pathname)) return Promise.resolve(Buffer.from(''));
      const f = path.join(raiz, decodeURIComponent(u.pathname));
      return fs.existsSync(f) ? Promise.resolve(fs.readFileSync(f)) : null;
    }
  }
  const vc = new VirtualConsole(); vc.on('jsdomError', (e) => erros.push(String((e.detail && e.detail.message) || e.message).slice(0, 200)));
  const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8').replace(/<style[\s\S]*?<\/style>/g, '');
  const dom = new JSDOM(html, { url: 'https://agracta.test/', runScripts: 'dangerously', resources: new Local(), pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.localStorage.setItem('iracema-v7', JSON.stringify(dados));
      for (const k in (extra || {})) w.localStorage.setItem(k, JSON.stringify(extra[k]));
      w.localStorage.setItem('agracta-papel-cache', JSON.stringify({ email: 'd@teste.com', papel: 'diretor', politica: null }));
      w.indexedDB = new IDBFactory(); w.alert = () => {}; w.confirm = () => true; w.prompt = () => null;
      w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {}, removeListener() {} }); w.scrollTo = () => {};
      w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.structuredClone = structuredClone; w.fetch = () => Promise.reject(Error('sem rede'));
      w.Element.prototype.scrollIntoView = () => {}; w.HTMLCanvasElement.prototype.getContext = () => null;
      if (!w.crypto.subtle) Object.defineProperty(w.crypto, 'subtle', { value: require('crypto').webcrypto.subtle });
    } });
  const w = dom.window;
  await new Promise((r) => { if (w.document.readyState === 'complete') r(); else w.addEventListener('load', r); setTimeout(r, 30000); });
  await dorme(200);
  w._authUser = { email: 'd@teste.com', displayName: 'Diretora', uid: 'd' };
  /* só desenho e cálculo demorado, para o teste andar */
  ['_bioTempoRealPedir', '_bioestatEnsureStudy', 'avForenseCompletaAgendar', 'avForenseCompletaPintar', 'render', 'renderLeg', 'updateAgendaBadge', 'enforceAccess', '_stxToast']
    .forEach((f) => { if (typeof w[f] === 'function') w[f] = () => {}; });
  return { w, d: w.document, erros, g: (s) => w.eval(s) };
}

/* Toca em cada botão do HTML com as funções do app trocadas por gravadores e
   devolve o que cada uma recebeu. */
function toques(w, html) {
  const cx = w.document.createElement('div'); cx.innerHTML = html;
  const chamadas = [], erros = [];
  const gravador = (nome) => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : gravador(nome + '.' + String(k)), set: () => true,
    apply: (t, eu, args) => { chamadas.push({ f: nome, args }); return gravador(nome); } });
  const escopo = new Proxy({}, { has: () => true, get: (t, k) => k === Symbol.unscopables ? undefined : gravador(String(k)), set: () => true });
  cx.querySelectorAll('*').forEach((el) => Array.from(el.attributes).forEach((a) => {
    if (!/^on/.test(a.name)) return;
    try { new Function('escopo_', 'with(escopo_){' + a.value + '\n}').call({ value: '', checked: false, open: false }, escopo); }
    catch (e) { erros.push(a.name + '="' + a.value.slice(0, 90) + '": ' + e.message); }
  }));
  return { cx, chamadas, erros };
}
/* Todo código que chega a uma função é um dos esperados, e cada esperado chega. */
function confere(tela, w, html, esperados) {
  const t = toques(w, html), vistos = {};
  const maus = [];
  t.chamadas.forEach((c) => c.args.forEach((a) => {
    if (typeof a !== 'string' || a.indexOf('~d') < 0) return;
    const e = esperados.find((x) => x === a); if (e) vistos[e] = 1; else maus.push(c.f + '(' + a + ')');
  }));
  ok(!t.erros.length, tela + ': nenhum botão com erro' + (t.erros.length ? ' (' + t.erros.length + '): ' + t.erros[0] : ''));
  ok(!maus.length, tela + ': o código chega igual' + (maus.length ? ': ' + maus[0] : ''));
  esperados.forEach((e) => ok(vistos[e], tela + ': há botão para ' + e.split('~')[0]));
  return t.cx;
}

const Q = id('Q'), S = id('S'), AP = id('AP'), AV = id('AV'), L1 = id('L1'), L2 = id('L2'), IT = id('IT'), LO = id('LO'), DS = id('DS'), EQ = id('EQ'), EV = id('EV'), SA = id('SA'), CP = id('CP'), NT = id('NT');
const ensaio = () => ({ id: S, codigo: "EST d'Ana \"1\" & <2>", cultura: 'Soja', numRepeticoes: 2, intervaloDias: 7, numAplicacoes: 1, dataInicio: '2026-12-01', doseUnidade: 'L/ha',
  protocolo: { tamanhoParcela: '5 x 3', volumeCalda: '200' },
  tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: "Pó d'Ouro", dose: '0,5 L/ha', volume: '200 L/ha',
    componentes: [{ id: CP, nome: "Pó d'Ouro", valor: 0.5, unidade: 'L/ha' }] }],
  aplicacoes: [{ id: AP, data: '2026-12-01', hora: '08:00', condicoes: { equipamentoId: EQ } }], audit: [],
  avaliacoes: [{ id: AV, data: '2026-12-08', variaveis: [], tipos: {}, varcfg: {}, notas: {}, bruto: {}, notasMeta: {} }] });

(async () => {
  /* ================= 1. colunas da avaliação, pela tela ================= */
  const a = await abre({ Q1: { cultura: 'Soja', estudos: [Object.assign(ensaio(), { id: 'S1', avaliacoes: [{ id: 'A1', data: '2026-12-08', variaveis: [], tipos: {}, varcfg: {}, notas: {}, bruto: {}, notasMeta: {} }] })] } });
  a.g("curV='Q1';curSid='S1'"); a.w.openStudyEditAvaliacao('A1'); await dorme(60);
  const vars = () => JSON.parse(a.g('JSON.stringify(_avGrid.variaveis)'));
  const botao = (fn) => Array.from(a.d.querySelectorAll('#avGridWrap [onclick]')).find((b) => b.getAttribute('onclick').indexOf(fn) === 0);
  const toca = (fn) => { a.erros.length = 0; const b = botao(fn); if (!b) return 'sem botão'; b.click(); return a.erros[0] || ''; };
  for (const nome of COLUNAS) {
    a.g('_avGrid.variaveis=[' + JSON.stringify(nome) + '];_avGrid.tipos={};_avGrid.tipos[' + JSON.stringify(nome) + ']="contagem";_avGrid.varcfg={};_avGrid.varcfg[' + JSON.stringify(nome) + ']={sub:3}');
    a.w.renderAvGrid();
    ok(a.d.querySelector('.av-col span').textContent.indexOf(nome) === 0, nome + ': o cabeçalho mostra o nome como foi escrito');
    let e = toca('avOpenSub'); const m = a.d.getElementById('avSubModal');
    ok(!e && m && m.textContent.indexOf(nome) >= 0, nome + ': as sub-amostras abrem com o nome certo' + (e ? ' (' + e + ')' : ''));
    if (m) { a.w._avSubCtx = null; m.remove(); }
    e = toca('avAcumulaCol'); ok(!e && a.g('typeof _avGrid.varcfg[' + JSON.stringify(nome) + '].acumula') === 'boolean', nome + ': o aviso de queda liga' + (e ? ' (' + e + ')' : ''));
    e = toca('avTipoCol'); ok(!e && a.g('_avGrid.tipos[' + JSON.stringify(nome) + ']') === 'numero', nome + ': o tipo troca' + (e ? ' (' + e + ')' : ''));
    e = toca('avRenameCol'); const campo = a.d.getElementById('agF_n');
    ok(!e && campo && campo.value === nome, nome + ': renomear abre com o nome atual' + (e ? ' (' + e + ')' : ''));
    if (campo) { campo.value = nome + ' 2'; a.d.getElementById('agFormOk').click(); await dorme(5); }
    ok(vars().length === 1 && vars()[0] === nome + ' 2', nome + ': renomeia: ' + JSON.stringify(vars()));
    if (campo) campo.id = 'usado';
    e = toca('avDelCol'); ok(!e && vars().length === 0, nome + ': a coluna sai' + (e ? ' (' + e + ')' : ''));
  }
  /* chave da parcela */
  a.g("_avGrid.variaveis=['Vigor'];_avGrid.tipos={Vigor:'contagem'};_avGrid.varcfg={}"); 
  const linhas = [{ key: id('T1') + 'R1', tratId: 'T1', rep: 1, label: 'T1A', campo: '1A', repDisplay: 'A' }], original = a.w._avRowsForStudy;
  a.w._avRowsForStudy = () => linhas; a.g('_avAuto.on=false'); a.w.renderAvGrid();
  confere('grade', a.w, a.d.getElementById('avGridWrap').innerHTML, [id('T1') + 'R1']);
  a.g('_avAuto.on=true;_avAuto.pos=0'); a.w.renderAvGrid();
  confere('modo automático', a.w, a.d.getElementById('avGridWrap').innerHTML, [id('T1') + 'R1']);
  a.w._avRowsForStudy = original; a.g('_avAuto.on=false');
  a.w.close();

  /* ================= 2. códigos nas outras telas ================= */
  const dados = {}; dados[Q] = { cultura: "Soja d'água <1>", cultivar: 'BMX "Desafio" & <2>', area: '1<2', plantio: '2026-10-01', estudos: [ensaio()],
    solo: { analises: [{ id: SA, data: '2026-09-01', laboratorio: "Solo d'Oeste", profundidade: '20', resultados: { P: 10, K: 2, Ca: 20, Mg: 8, H_Al: 30, pH: 5 } }], calagem: { V2: 70, PRNT: 90 } } };
  const b = await abre(dados), w = b.w, d = b.d, st = () => b.g('data')[Q].estudos[0];
  const de = (elem) => { const x = d.getElementById(elem); return x ? x.innerHTML : ''; };

  w.showD(Q); let cx = confere('ficha da quadra', w, de('dPnl'), [Q, S, SA]);
  ok(cx.querySelector('.study-card-v2-codigo').textContent === ensaio().codigo, 'cartão do estudo: o nome aparece como foi escrito');
  /* tocar de verdade no cartão e no resultado da busca abre o estudo certo */
  const abertos = []; w.openStudyDetail = (q, s) => abertos.push([q, s]);
  b.erros.length = 0; d.querySelector('#dPnl .study-card-v2').click();
  w.renderSearchResults("d'ana"); cx = confere('busca', w, de('searchResults'), [Q, S]);
  ok(Array.from(cx.querySelectorAll('.search-item-id')).some((x) => x.textContent === ensaio().codigo), 'busca: o nome aparece como foi escrito');
  d.querySelector('#searchResults .search-item.estudo').click();
  ok(!b.erros.length && abertos.length === 2 && abertos.every((x) => x[0] === Q && x[1] === S), 'cartão e busca abrem o estudo certo: ' + JSON.stringify(abertos) + (b.erros[0] || ''));

  w.openE(Q); w.showStudyExportModal(Q, st(), '', ''); confere('copiar estudo', w, de('stxModal'), [Q, S]);
  w.showStudyWorkbookFormats(Q, S); confere('planilhas', w, de('stxWorkbookModal'), [Q, S]);
  w.openBancada(Q, S); confere('bancada', w, de('studyParcelasOvl'), [Q, S]);
  confere('graus-dia', w, w.grausDiaSecaoHtml(Q, S, st()), [Q, S]);
  confere('chuva depois da aplicação', w, w.posBlocoHtml(Q, S, st().aplicacoes[0]), [Q, S, AP]);
  confere('ambiente da avaliação', w, w.janelaBlocoHtml(Q, S, st().avaliacoes[0]), [Q, S, AV]);
  confere('solo', w, w.soloBlocoHtml(Q), [Q, SA]);
  confere('calagem', w, w.soloCalagemHtml(Q) + w.soloCalagemSaidaHtml(Q) + w.soloRecomendacaoHtml(Q) + w.soloPropHtml(Q), [Q]);
  d.body.insertAdjacentHTML('beforeend', '<div id="soloAnForm"></div><div id="soloObsForm"></div>');
  const f1 = d.getElementById('soloAnForm'), f2 = d.getElementById('soloObsForm');
  w._soloAnFormPinta(Q, dados[Q].solo.analises[0]); w.soloEditarObservado(Q);
  confere('formulários do solo', w, de('soloAnForm') + de('soloObsForm'), [Q, SA]); f1.remove(); f2.remove();
  cx = confere('nota de campo', w, w.getNotePopupHtml({ id: NT, titulo: "Pé d'água", categoria: 'Tipo <3 "x"', foto: 'data:image/png;base64,AA' }), [NT]);
  ok(cx.textContent.indexOf('Tipo <3 "x"') >= 0, 'nota de campo: a categoria aparece como foi escrita');

  /* cadastro e calculadora: componente da receita */
  w.openStudyEditV2(Q, S); b.g('studyEditStep=3'); w.renderStudyEditModal();
  const modal = Array.from(d.querySelectorAll('[onchange*="seTratCompEditar"]'))[0];
  ok(modal, 'cadastro: o componente aparece'); if (modal) confere('cadastro', w, modal.closest('.tr-rec').innerHTML, [CP]);
  const dica = Array.from(d.querySelectorAll('div')).filter((x) => /^Vem da quadra/.test(x.textContent)).pop();
  ok(dica && dica.textContent.indexOf('Soja d\'água <1> · BMX "Desafio" & <2>') >= 0, 'cadastro: cultura e cultivar da quadra aparecem como foram escritos: ' + (dica && dica.textContent.slice(0, 80)));
  w.openCalcAplicacao(Q, S); w.calcAba('T2');
  confere('calculadora', w, de('calcOvl'), [CP]);
  const lab = w.isQuadraLab; w.isQuadraLab = () => true; confere('estudo em ppm', w, w.calcEstudoPpmHtml(st(), Q), [Q, S]); w.isQuadraLab = lab;

  /* locais */
  w._L = {}; w._L[L1] = { nome: "Sítio d'Ana <1>", localidade: "Olhos d'Água", centro: [-22, -47], zoom: 15 }; w._L[L2] = { nome: 'Fazenda "B" & C', localidade: "Olhos d'Água", centro: [-22, -47], zoom: 15 };
  b.g('LOCAIS=_L'); w.gerenciarLocais(); cx = confere('locais', w, de('locManage'), [L1, L2]);
  ok(cx.textContent.indexOf("Sítio d'Ana <1>") >= 0 && cx.textContent.indexOf('Fazenda "B" & C') >= 0, 'locais: os nomes aparecem como foram escritos');
  b.erros.length = 0; Array.from(d.querySelectorAll('#locManage button')).find((x) => x.textContent === 'Renomear').click();
  confere('renomear local', w, de('locModal'), [L1]);
  const inp = d.getElementById('locRenInp'); if (inp) { inp.value = "Sítio d'Eva"; w.render = () => {}; Array.from(d.querySelectorAll('#locModal button')).find((x) => x.textContent === 'Salvar').click(); }
  ok(!b.erros.length && b.g('LOCAIS')[L1].nome === "Sítio d'Eva", 'locais: o nome novo é gravado no local certo ' + (b.erros[0] || ''));
  w.openLocalMenu(); ok(Array.from(d.querySelectorAll('#localMenu [data-go]')).some((x) => x.getAttribute('data-go') === L1), 'menu de locais: o código chega inteiro');
  w.openE(Q); ok(Array.from(d.querySelectorAll('option')).some((x) => x.value === L1), 'editar quadra: o local aparece na lista com o código inteiro');
  w.ndviMeansT = {}; w.ndviMeansT[Q] = 0.5; if (!d.getElementById('ndviRank')) d.body.insertAdjacentHTML('beforeend', '<div id="ndviRank"></div>');
  b.g('ndviMeans=ndviMeansT'); w.renderNdviRank(); confere('ranking NDVI', w, de('ndviRank'), [Q]);

  /* itens e equipamentos */
  w._I = {}; w._I[IT] = { id: IT, nome: "Óleo d'Oliva", tipo: 'adjuvante', doses: [{ id: DS, valor: 1, unidade: 'L/ha', situacao: 'ativa' }], lotes: [{ id: LO, codigo: 'L<1>', recebidoEm: '2026-11-01', unidade: 'L', eventos: [] }] };
  b.g('ITENS=_I;ITENS_TS={}'); confere('ficha do item', w, w._itemFichaHtml(IT), [IT, DS, LO]);
  b.w.__lo = LO; b.g('_loteAberto=__lo'); confere('lote aberto', w, w._itemLotesHtml(w._I[IT]), [IT, LO]); b.g('_loteAberto=null');
  w.abrirItens ? w.abrirItens() : w.openItens(); confere('lista de itens', w, d.querySelector('#itensOvl,.it-ovl').innerHTML, [IT]);
  confere('histórico do produto', w, w._histListaHtml({ ensaios: [{ qid: Q, sid: S, codigo: 'E', doses: [] }] }), [Q, S]);
  w._M = { candidatos: [{ chave: id('CH'), nome: "Pó d'Ouro", simples: 1, finalizadosSimples: 0, ocorrencias: 1, nEstudos: 1, grafias: ["Pó d'Ouro"], emMistura: 0, finalizadosMistura: 0 }], finalizados: 0, ligaveis: 1 };
  b.g('_migResumo=_M'); confere('produtos já digitados', w, w._migracaoHtml(), [id('CH')]);
  w._E = {}; w._E[EQ] = { id: EQ, nome: "Balança d'água", tipo: 'balanca', eventos: [{ id: EV, tipo: 'calibracao', data: '2026-12-01', ts: 1 }] };
  b.g('EQUIP=_E'); w.abrirEquipamentos(); confere('equipamentos', w, de('equipOvl'), [EQ]);
  confere('ficha do equipamento', w, w._eqFichaHtml(w._E[EQ]), [EQ, EV, Q, S]);

  /* ================= 3. casa da estatística ================= */
  const est = new JSDOM(fs.readFileSync(path.join(raiz, 'estatistica/index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ''), { url: 'https://agracta.test/estatistica/', runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const ew = est.window; ew.HTMLCanvasElement.prototype.getContext = () => null; ew.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); ew.fetch = () => Promise.reject(Error('sem rede'));
  ew.Element.prototype.scrollIntoView = () => {};
  ew.eval(fs.readFileSync(path.join(raiz, 'estatistica/app.js'), 'utf8') + ';window._t={secao,blocoRanking,renderComparacaoCurvas,renderRelatorio};');
  const T = ew._t, P = "Pó d'Ouro <WG> & \"cia\"", saida = () => ew.document.createElement('div');
  ok(T.secao('Dose-resposta — ' + P, '').querySelector('h3').textContent === 'Dose-resposta — ' + P, 'estatística: o título da seção aparece como foi escrito');
  let o = saida(); o.innerHTML = T.blocoRanking('Eficácia', [{ tratamento: P, valor: 80 }], '%'); ok(o.querySelector('li').textContent.indexOf(P + ' — ') === 0, 'estatística: ranking: ' + o.textContent);
  o = saida(); T.renderComparacaoCurvas(o, { paralelismo: { testado: true, erro: 'coluna ' + P }, referencia: P, razoes: [{ grupo: P, lc50: 1, rr: 1, referencia: true }] }, 'mg <i.a.>/L');
  ok(o.textContent.indexOf('Referência (RR=1): ' + P) >= 0 && o.textContent.indexOf('mg <i.a.>/L') >= 0, 'estatística: produto de referência e unidade aparecem como foram escritos: ' + o.textContent.slice(0, 200));
  try { T.renderRelatorio({ ok: true, deteccao: { tipo_resposta: 'contínua', detalhe_resposta: 'Coluna ' + P, desenho: {} }, decisao: 'Fator ' + P, avisos: ['Nível ' + P], analise: {} }); } catch (e) {}
  const tx = ew.document.body.textContent;
  ok(tx.indexOf('Coluna ' + P) >= 0 && tx.indexOf('Fator ' + P) >= 0 && tx.indexOf('Nível ' + P) >= 0, 'estatística: detecção, decisão e avisos mostram o nome como foi escrito');

  if (falhas.length) { console.log(falhas.length + ' de ' + (n + falhas.length) + ' FALHARAM'); process.exit(1); }
  console.log(n + ' ok'); process.exit(0);
})().catch((e) => { console.log('FALHA ' + (e && e.stack || e)); process.exit(1); });
