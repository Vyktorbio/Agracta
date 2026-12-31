/* QA-3 (correções dos achados remanescentes sobre a 6.5.8):
 * um bloco de teste específico para cada correção aplicada.
 *
 * Rodar: node tests/test_qa3_antigravity.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { JSDOM } = require('jsdom');

const RAIZ = path.join(__dirname, '..');
const ler = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));

let ok = 0, falhas = 0;
const S = (t) => console.log('\n' + t);
const ck = (cond, msg) => {
  if (cond) { ok++; console.log('  ok    ' + msg); }
  else { falhas++; console.log('  FALHA ' + msg); }
};

/* ------------------------------------------------------------------ QA-04 --- */
S('QA-04. OAuth: escopo e flag w seguem MCP_ESCRITA em concluir e refresh_token');
const tQa04 = (async () => {
  const { criarOAuth } = require('../mcp/oauth.cjs');
  let listaEscrita = '';
  const fb = {
    conferirToken: async () => ({ email: 'tec@exemplo.com', uid: 'u1' }),
    cadastro: async () => ({ uid: 'u1', active: true }),
    podeUsar: async () => true
  };
  const oauth = criarOAuth({
    segredo: 'segredo-qa04-com-mais-de-32-caracteres-seguros!',
    contas: () => 'tec@exemplo.com',
    escrita: () => listaEscrita,
    fb,
    agora: () => 1798500000000
  });
  const reg = oauth.registrar({ client_name: 'QA', redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] }).json;
  async function conectar(scope) {
    const ver = 'verificador-pkce-com-mais-de-43-caracteres-0123456789';
    const cc = crypto.createHash('sha256').update(ver).digest('base64url');
    const req = { client_id: reg.client_id, redirect_uri: reg.redirect_uris[0], response_type: 'code', code_challenge: cc, code_challenge_method: 'S256', state: 'st1' };
    if (scope !== undefined) req.scope = scope;
    const ini = oauth.iniciar(req);
    const fim = await oauth.concluir({ pedido: ini.pedido, idToken: 'tok', refreshToken: 'rt-1' });
    const code = new URL(fim.redirecionar).searchParams.get('code');
    return oauth.token({ grant_type: 'authorization_code', code, redirect_uri: reg.redirect_uris[0], client_id: reg.client_id, code_verifier: ver }).json;
  }

  const tLeitura = await conectar();
  ck(tLeitura.scope === 'agracta.leitura', 'conta fora de MCP_ESCRITA recebe só agracta.leitura (obtido: ' + tLeitura.scope + ')');
  ck(oauth.sessaoDe('Bearer ' + tLeitura.access_token).escrita === false, 'sessão de leitura não tem escrita');

  listaEscrita = 'tec@exemplo.com';
  ck(oauth.sessaoDe('Bearer ' + tLeitura.access_token).escrita === false, 'token antigo continua sem escrita mesmo após entrar em MCP_ESCRITA');
  const tRenAntigo = oauth.token({ grant_type: 'refresh_token', refresh_token: tLeitura.refresh_token, client_id: reg.client_id }).json;
  ck(tRenAntigo.scope === 'agracta.leitura' && oauth.sessaoDe('Bearer ' + tRenAntigo.access_token).escrita === false, 'refresh do token de leitura continua só leitura');

  const tSoLeituraAutorizada = await conectar('agracta.leitura');
  ck(tSoLeituraAutorizada.scope === 'agracta.leitura' && oauth.sessaoDe('Bearer ' + tSoLeituraAutorizada.access_token).escrita === false,
    'conta autorizada em MCP_ESCRITA pedindo agracta.leitura não recebe escrita automaticamente (obtido: ' + tSoLeituraAutorizada.scope + ')');

  const rEscalonar = oauth.token({ grant_type: 'refresh_token', refresh_token: tSoLeituraAutorizada.refresh_token, client_id: reg.client_id, scope: 'agracta.leitura agracta.escrita' });
  ck(rEscalonar.status === 400 && rEscalonar.json && rEscalonar.json.error === 'invalid_scope',
    'refresh tentando escalonar token somente leitura para escrita é recusado com invalid_scope (obtido: ' + rEscalonar.status + ' ' + (rEscalonar.json && rEscalonar.json.error) + ')');

  const tEscrita = await conectar('agracta.leitura agracta.escrita');
  ck(tEscrita.scope === 'agracta.leitura agracta.escrita', 'nova conexão em MCP_ESCRITA pedindo escrita recebe agracta.escrita (obtido: ' + tEscrita.scope + ')');
  ck(oauth.sessaoDe('Bearer ' + tEscrita.access_token).escrita === true, 'nova sessão em MCP_ESCRITA tem escrita');

  const rReduzir = oauth.token({ grant_type: 'refresh_token', refresh_token: tEscrita.refresh_token, client_id: reg.client_id, scope: 'agracta.leitura' });
  ck(rReduzir.status === 200 && rReduzir.json.scope === 'agracta.leitura' && oauth.sessaoDe('Bearer ' + rReduzir.json.access_token).escrita === false,
    'refresh reduzindo token de escrita para agracta.leitura rebaixa para somente leitura');

  const verInv = 'verificador-pkce-com-mais-de-43-caracteres-0123456789';
  const ccInv = crypto.createHash('sha256').update(verInv).digest('base64url');
  const iniInv = oauth.iniciar({ client_id: reg.client_id, redirect_uri: reg.redirect_uris[0], response_type: 'code', code_challenge: ccInv, code_challenge_method: 'S256', state: 'stInv', scope: 'agracta.admin' });
  const uInv = iniInv && iniInv.redirecionar ? new URL(iniInv.redirecionar) : null;
  ck(!!uInv && uInv.searchParams.get('error') === 'invalid_scope',
    'oauth.iniciar com escopo desconhecido redireciona com error=invalid_scope');

  const tEscrita2 = await conectar('agracta.leitura agracta.escrita');
  listaEscrita = '';
  const tRevogado = oauth.token({ grant_type: 'refresh_token', refresh_token: tEscrita2.refresh_token, client_id: reg.client_id }).json;
  ck(tRevogado.scope === 'agracta.leitura', 'refresh após remoção de MCP_ESCRITA remove agracta.escrita do escopo (obtido: ' + tRevogado.scope + ')');
  ck(oauth.sessaoDe('Bearer ' + tRevogado.access_token).escrita === false, 'sessão renovada após revogação fica só leitura');

  listaEscrita = 'tec@exemplo.com';
  ck(oauth.sessaoDe('Bearer ' + tRevogado.access_token).escrita === false, 'mesmo readicionando em MCP_ESCRITA, token renovado revogado exige reconexão');
})().catch((e) => { falhas++; console.log('  FALHA QA-04 lançou: ' + (e && e.stack || e)); });

/* ------------------------------------------------------------------ QA-05 --- */
S('QA-05. MCP corrigir_nota: bloqueia avaliação assinada por rubrica ou assinatura SHA-256');
const tQa05 = (async () => {
  const { carregar } = require('../mcp/app-agracta.cjs');
  const { criarEscrita } = require('../mcp/escrita.cjs');
  const { criarAgracta } = require('../mcp/agracta.cjs');
  const app = carregar();
  const baseAv = (id, carimbo) => ({
    id, data: '2026-12-10', variaveis: ['Severidade (%)'], tipos: { 'Severidade (%)': 'pct' }, varcfg: {},
    notas: { T1R1: { 'Severidade (%)': '10' } }, carimbo, _ts: 100
  });
  const estado = {
    data: {
      q1: {
        cultura: 'Soja',
        estudos: [{
          id: 's1', codigo: 'QA05', cultura: 'Soja', dataInicio: '2026-12-01', numRepeticoes: 1, desenho: 'dbc',
          tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }],
          aplicacoes: [{ id: 'ap1', data: '2026-12-01' }],
          avaliacoes: [
            baseAv('av-rub', { rubrica: 'assinatura-legada' }),
            baseAv('av-sha', { assinatura: { hash: 'abc123', por: 'dir@exemplo.com' } }),
            baseAv('av-aberta', {})
          ]
        }]
      }
    },
    qlocal: { q1: 'l1' }, qlocalts: {}, qnome: { q1: 'Q1' }, qnomets: {},
    locais: { l1: { nome: 'Local' } }, locaists: { l1: 1 }
  };
  const flat = app.AgractaFirebase.splitState(clone(estado));
  const docs = (col) => Object.keys(flat[col] || {}).map((id) => Object.assign(clone(flat[col][id]), { _nome: id, _atualizado: 't-' + id }));
  let gravado = null;
  const fb = {
    comCache: async (k, f) => f(),
    cadastro: async () => ({ nome: 'Supervisor Teste' }),
    listar: async (s, col) => docs(col),
    consultar: async (s, col, where) => docs(col).filter((d) => where.every(([c, op, v]) => op === 'EQUAL' ? d[c] === v : true)),
    gravar: async (s, prep) => { const p = await prep({ rev: 2, revAnterior: 1 }); gravado = p.docs; return { rev: 2 }; }
  };
  const esc = criarEscrita({ fb, app, interno: criarAgracta({ fb, app }).interno, agora: () => Date.parse('2026-12-29T12:00:00Z'), fetch: async () => ({ ok: false, json: async () => ({}) }) });
  const sessao = { email: 'sup@exemplo.com', escrita: true };

  let eRub = null;
  try { await esc.corrigirNota(sessao, { estudo: 'QA05', avaliacao: 'av-rub', motivo: 'erro de digitacao', notas: [{ parcela: 'T1R1', variavel: 'Severidade (%)', valor: 12 }] }); } catch (e) { eRub = e; }
  ck(eRub && eRub.codigo === 'travado', 'avaliação com carimbo.rubrica é recusada como travada');

  let eSha = null;
  try { await esc.corrigirNota(sessao, { estudo: 'QA05', avaliacao: 'av-sha', motivo: 'erro de digitacao', notas: [{ parcela: 'T1R1', variavel: 'Severidade (%)', valor: 12 }] }); } catch (e) { eSha = e; }
  ck(eSha && eSha.codigo === 'travado', 'avaliação assinada só com carimbo.assinatura (SHA-256) é recusada como travada');

  const prev = await esc.corrigirNota(sessao, { estudo: 'QA05', avaliacao: 'av-aberta', motivo: 'erro de digitacao', notas: [{ parcela: 'T1R1', variavel: 'Severidade (%)', valor: 12 }] });
  const conf = await esc.corrigirNota(sessao, { estudo: 'QA05', avaliacao: 'av-aberta', motivo: 'erro de digitacao', confirmar: true, conferencia: prev.conferencia, notas: [{ parcela: 'T1R1', variavel: 'Severidade (%)', valor: 12 }] });
  ck(prev.previa === true && conf.gravado === true && !!gravado, 'avaliação não assinada aceita correção com motivo');
})().catch((e) => { falhas++; console.log('  FALHA QA-05 lançou: ' + (e && e.stack || e)); });

/* ------------------------------------------------------------------ QA-06 --- */
S('QA-06. Controle positivo não vaza como testemunha (Sinergista, ARM, Folhas) e rótulos de papel');
(() => {
  const C = require('./state-harness.cjs').createContext();
  const st = {
    id: 'S1', codigo: 'QA06', cultura: 'Soja', numRepeticoes: 2, desenho: 'dbc', doseUnidade: 'L/ha',
    tratamentos: [
      { id: 'T1', produto: 'Testemunha', testemunha: true, papelControle: 'sem_intervencao' },
      { id: 'T2', produto: 'Produto A', dose: '0,5', papelControle: 'experimental' },
      { id: 'T5', produto: 'Padrão Comercial', dose: '0,4', testemunha: true, papelControle: 'positivo' }
    ],
    avaliacoes: [], aplicacoes: []
  };
  C.data = { Q1: { cultura: 'Soja', estudos: [st] } };
  C.QLOCAL = { Q1: 'L1' }; C.LOCAIS = { L1: { nome: 'Estação' } };

  const cel = C._sinergistaDynamicCells('Q1', st);
  ck(cel.C14 === 'UNTREATED', 'Sinergista: T1 (sem_intervencao) sai UNTREATED (obtido: ' + cel.C14 + ')');
  ck(cel.C16 === 'Padrão Comercial', 'Sinergista: T5 (positivo) preserva nome comercial (obtido: ' + cel.C16 + ')');

  const arm = C._armEntrada('Q1', st);
  const aT1 = arm.tratamentos.find((t) => t.id === 'T1');
  const aT5 = arm.tratamentos.find((t) => t.id === 'T5');
  ck(aT1.testemunha === true && aT5.testemunha === false, 'ARM: T1 é testemunha e T5 (positivo) não é (obtido: T1=' + aT1.testemunha + ', T5=' + aT5.testemunha + ')');

  const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' });
  const w = dom.window;
  const stFolha = {
    id: 'S1', codigo: 'QA06-F', numRepeticoes: 2, desenho: 'dbc', testemunha: 'T1',
    tratamentos: [
      { id: 'T1', produto: '', testemunha: true, papelControle: 'sem_intervencao' },
      { id: 'T5', produto: '', testemunha: true, papelControle: 'positivo' }
    ],
    avaliacoes: [], aplicacoes: []
  };
  w.data = { Q1: { cultura: 'Soja', estudos: [stFolha] } };
  w._avRowsForStudy = () => [{ key: 'T1R1', tratId: 'T1', rep: 1, campo: '101' }, { key: 'T5R1', tratId: 'T5', rep: 1, campo: '102' }];
  w.eval(ler('vendor/folhas-campo-core.js'));
  const origApl = w.FolhasCampoCore.aplicacao;
  let recebido = null;
  w.FolhasCampoCore.aplicacao = function (d) { recebido = d; return origApl.call(this, d); };
  w.eval(ler('folhas-campo.js'));
  /* abre diálogo e chama o HTML gerado com montarAplicacao via botão de imprimir */
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.print = () => {};
  w.abrirFolhasCampo('Q1', 'S1');
  const fd = w.document.getElementById('fcDialog');
  fd.querySelector('#fcApl').checked = true;
  fd.querySelector('#fcImprimir').onclick();
  const fT1 = recebido && recebido.tratamentos.find((t) => t.id === 'T1');
  const fT5 = recebido && recebido.tratamentos.find((t) => t.id === 'T5');
  const htmlApl = w.FolhasCampoCore.aplicacao(recebido).corpo;
  ck(fT1 && fT1.testemunha === true && fT5 && fT5.testemunha === false, 'Folhas de campo: T1 testemunha=true, T5 (positivo) testemunha=false');
  ck((htmlApl.match(/Testemunha \(sem aplicação\)/g) || []).length === 1, 'Folhas de campo: apenas T1 sai como "Testemunha (sem aplicação)"');
  dom.window.close();

  const RC = require('../vendor/relatorio-core.js');
  ck(RC.valorRotulo('/tratamentos/0/papelControle', 'sem_intervencao') === 'Testemunha (sem intervenção)', 'RelatorioCore traduz sem_intervencao');
  ck(RC.valorRotulo('/tratamentos/0/papelControle', 'sem_alvo') === 'Testemunha não infestada', 'RelatorioCore traduz sem_alvo');
  ck(RC.valorRotulo('/tratamentos/0/papelControle', 'positivo') === 'Padrão (controle positivo)', 'RelatorioCore traduz positivo');
  ck(RC.valorRotulo('/tratamentos/0/papelControle', 'experimental') === 'Experimental', 'RelatorioCore traduz experimental');
})();

/* ------------------------------------------------------------------ QA-08 --- */
S('QA-08. _avSigCarimbo detecta mutação in-place de _ts (simples e leitura dupla)');
(() => {
  const H = require('./state-harness.cjs');
  const c = H.createContext();
  require('./papel-fixture.cjs')(c, 'supervisor');
  c.AvaliacaoCore = require('../vendor/avaliacao-core.js');
  c._avSyncInputs = function () {};
  const av0 = { id: 'A1', data: '2026-12-10', tipo: '', variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: {}, notasMeta: {}, bruto: {}, notas: { T1R1: { Sev: '10' } }, obs: '', bbch: '', _ts: 100 };
  c.data = { Q1: { estudos: [{ id: 'S1', codigo: 'QA08', numRepeticoes: 1, desenho: 'dbc', tratamentos: [{ id: 'T1', testemunha: true }], aplicacoes: [], avaliacoes: [clone(av0)] }] } };
  c.curV = 'Q1'; c.curSid = 'S1';
  const av = () => c.data.Q1.estudos[0].avaliacoes[0];
  c.openStudyEditAvaliacao('A1');
  c._avPersistNow();
  const ts1 = av()._ts;
  c._avPersistNow();
  ck(av()._ts === ts1, 'repetir _avPersistNow sem mudança não recarimba (ts=' + ts1 + ')');

  /* mutação in-place simulando mescla remota mais nova (20, _ts = 9999999999999) */
  av().notas = { T1R1: { Sev: '20' } };
  av()._ts = 9999999999999;
  c._avGrid.notas = { T1R1: { Sev: '10' } };
  c._avPersistNow();
  ck(av()._ts > 9999999999999, 'ciclo A(10) -> B(20 in-place) -> A(10) recarimba av._ts (obtido: ' + av()._ts + ')');

  /* leitura dupla */
  const avD0 = { id: 'A2', data: '2026-12-11', tipo: '', duplaLeitura: true, variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: {}, notasMeta: {}, bruto: {}, notas: { T1R1: { Sev: '10' } }, avaliadores: { A: { notas: { T1R1: { Sev: '10' } }, bruto: {}, _ts: 200 }, B: { notas: {}, bruto: {}, _ts: 0 } }, obs: '', bbch: '', _ts: 200 };
  c.data.Q1.estudos[0].avaliacoes.push(avD0);
  c.openStudyEditAvaliacao('A2');
  c.avSetQuem('A');
  c._avPersistNow();
  const avD = c.data.Q1.estudos[0].avaliacoes[1];
  avD.avaliadores.A.notas = { T1R1: { Sev: '25' } };
  avD.avaliadores.A._ts = 9999999999999;
  avD._ts = 9999999999999;
  c._avGrid.notas = { T1R1: { Sev: '10' } };
  c._avPersistNow();
  ck(avD.avaliadores.A._ts > 9999999999999 && avD._ts > 9999999999999, 'leitura dupla: mutação in-place de _ts também recarimba leitor e avaliação');
})();

/* ------------------------------------------------------------------ QA-09 --- */
S('QA-09. prancha.html: _TRAT0 em _perdAACPD e fallback descritivo sem crash');
(() => {
  const handoff = {
    estudo: { codigo: 'QA09', delineamento: { dic: false } },
    tratamentos: [{ id: 'T1', nome: 'Testemunha', testemunha: true }, { id: 'T2', nome: 'A' }, { id: 'T3', nome: 'B' }],
    blocos: [1, 2],
    daa: [7, 14],
    /* cada data perde 1 parcela (glErro=1 em cada data), mas a união na AACPD perde 2 (glErro=0) */
    sev: [
      [[null, 30], [22, 32]],
      [[10, 15], [12, null]],
      [[5, 8], [6, 9]]
    ],
    perdidas: [[0, 0, 0], [1, 1, 1]]
  };
  const erros = [];
  const dom = new JSDOM(ler('prancha.html'), {
    url: 'http://127.0.0.1/prancha.html',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    beforeParse(w) {
      w.TextEncoder = TextEncoder;
      w.TextDecoder = TextDecoder;
      w.localStorage.setItem('agracta-prancha-handoff', JSON.stringify(handoff));
      w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });
      w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
      w.addEventListener('error', (ev) => erros.push(ev.error || ev.message));
    }
  });
  const w = dom.window;
  const ctxP = dom.getInternalVMContext();
  try {
    vm.runInContext(ler('estatistica.js'), ctxP);
    vm.runInContext(ler('vendor/clima-correlacao-core.js'), ctxP);
    const scripts = [...w.document.querySelectorAll('script:not([src])')];
    scripts.forEach((sc) => vm.runInContext(sc.textContent, ctxP));
  } catch (e) {
    erros.push(e);
  }
  ck(!erros.length, 'prancha.html abre sem erro com AACPD inestimável (erros: ' + erros.map(String).join('; ') + ')');
  const res = vm.runInContext('analiseAACPD()', ctxP);
  ck(res && res.anova === null && res.semTeste === 'parcela-perdida', 'analiseAACPD devolve fallback descritivo parcela-perdida');
  const msgPT = vm.runInContext('estado.idioma="pt"; motivoSemTeste()', ctxP);
  const msgEN = vm.runInContext('estado.idioma="en"; motivoSemTeste()', ctxP);
  ck(/Parcelas perdidas/.test(msgPT) && /Missing plots/.test(msgEN), 'motivoSemTeste explica parcela-perdida em PT e EN');
  const perd = vm.runInContext('(()=>{const orig=TRAT;TRAT=[_TRAT0[0]];try{return _perdAACPD();}finally{TRAT=orig;}})()', ctxP);
  ck(perd.length === 2 && perd[0].trat === 'T1' && perd[1].trat === 'T2', '_perdAACPD usa _TRAT0 mesmo quando TRAT está fatiado (obtido: ' + JSON.stringify(perd) + ')');
  const naDataDeg = vm.runInContext('(()=>{PERDIDAS.push([2,0,0]);try{return analiseNaData(0);}finally{PERDIDAS.pop();}})()', ctxP);
  ck(naDataDeg && naDataDeg.anova === null && naDataDeg.semTeste === 'parcela-perdida', 'analiseNaData devolve fallback parcela-perdida sem lançar exceção');
  dom.window.close();
})();

/* ------------------------------------------------------------------ QA-15 --- */
S('QA-15. XLSX downloadStudyWorkbook prioriza campos editados do estudo sobre protocolo legado');
const tQa15 = (async () => {
  const C = require('./state-harness.cjs').createContext();
  const XLSX = require('../vendor/xlsx.full.min.js');
  const modeloBuf = fs.readFileSync(path.join(RAIZ, 'modelos/modelo-protocolo.xls'));
  let savedWb = null;
  C.window = C;
  C.XLSX = Object.assign({}, XLSX, { writeFile: (wb) => { savedWb = wb; } });
  C._libXLSX = async () => {};
  C._bioestatEnsureStudy = () => {};
  C._bioestatManifesto = () => [];
  C._bioestatSignature = () => 'sig';
  C._bioAutoCache = {};
  C.fetch = async () => ({ ok: true, arrayBuffer: async () => modeloBuf.buffer.slice(modeloBuf.byteOffset, modeloBuf.byteOffset + modeloBuf.byteLength) });
  C.quadraCenter = () => [-23.1, -51.2];
  C.soloClasseRelatorio = () => '';
  C._stxToast = () => {};
  C.alert = (m) => { throw new Error('alert inesperado: ' + m); };
  const st = {
    id: 'S1', codigo: 'QA15', descricao: 'Objetivo Editado', objetivo: 'Objetivo Antigo',
    cultura: 'Soja', variedade: 'BMX Fibra', plantio: '2026-11-10',
    numRepeticoes: 2, numAplicacoes: 1, desenho: 'dbc', dataInicio: '2026-12-01',
    protocolo: { cultivar: 'Antiga', plantio: '2026-10-01', cultura: 'Milho Antigo', tamanhoParcela: '5x3 m' },
    tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true, papelControle: 'sem_intervencao' }, { id: 'T2', produto: 'A', dose: '1 L/ha' }],
    aplicacoes: [], avaliacoes: []
  };
  C.data = { Q1: { cultura: 'Soja', estudos: [st] } };
  C.QLOCAL = { Q1: 'L1' }; C.LOCAIS = { L1: { nome: 'Estação' } };
  await C.downloadStudyWorkbook('Q1', 'S1');
  ck(!!savedWb, 'downloadStudyWorkbook gerou workbook');
  const ws = savedWb && savedWb.Sheets[savedWb.SheetNames[0]];
  const v = (addr) => ws && ws[addr] ? ws[addr].v : '';
  ck(v('B3') === 'Objetivo Editado', 'B3 usa descrição editada (obtido: ' + v('B3') + ')');
  ck(v('F4') === 'BMX Fibra', 'F4 usa variedade editada sobre protocolo.cultivar (obtido: ' + v('F4') + ')');
  ck(v('F5') === '10/11/2026', 'F5 usa plantio editado sobre protocolo.plantio (obtido: ' + v('F5') + ')');
  ck(v('D7') === 'Soja', 'D7 usa cultura editada sobre protocolo.cultura (obtido: ' + v('D7') + ')');
})().catch((e) => { falhas++; console.log('  FALHA QA-15 lançou: ' + (e && e.stack || e)); });

/* ------------------------------------------------------------------ QA-20 --- */
S('QA-20. relatorio-local.js: legendas das fotos formatadas sem avId nem data ISO crua');
const tQa20 = (async () => {
  const C = require('../vendor/relatorio-core.js');
  const els = {};
  const el = (id) => els[id] || (els[id] = { id, hidden: false, checked: id === 'include-photos', textContent: '', innerHTML: '', disabled: false, insertAdjacentHTML(p, h) { this.innerHTML += h; } });
  const g = new Proxy({}, { get: () => () => {}, set: () => true });
  let ouvir = null;
  const pai = {};
  const fotos = [
    { id: 'f1', blob: new Blob(['a']), treatment: 'T1', rep: 1, plot: '101', date: '2026-12-08', assessment: 'av-7a' },
    { id: 'f2', blob: new Blob(['b']), treatment: 'T2', rep: 2, plot: '102', date: '2026-12-09', assessment: '' }
  ];
  class FakeImage {
    constructor() { this.naturalWidth = 100; this.naturalHeight = 80; }
    set src(_) { setImmediate(() => this.onload && this.onload()); }
  }
  const w = {
    RelatorioCore: C,
    FotosStore: { create: () => ({ list: async () => fotos }) },
    indexedDB: {}, location: { origin: 'http://x' }, parent: pai, setTimeout, Blob, TextEncoder, Uint8Array, Image: FakeImage,
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    addEventListener: (t, f) => { if (t === 'message') ouvir = f; },
    print() {},
    document: { title: '', getElementById: el, querySelectorAll: () => [], createElement: () => ({ getContext: () => g, toBlob: (cb) => cb(new Blob(['img'])) }) }
  };
  w.window = w;
  vm.runInNewContext(ler('relatorio-local.js'), w);
  const ctx = {
    schema: 'agracta-relatorio-1', owner: 'u', generated: '2026-12-28T02:00:00Z',
    study: { id: 'S1', codigo: 'QA20', numRepeticoes: 2, desenho: 'dbc', tratamentos: [{ id: 'T1' }, { id: 'T2' }], avaliacoes: [{ id: 'av-7a', data: '2026-12-08', momento: { valor: 7, unidade: 'DAT' }, variaveis: ['Sev'], notas: {} }] },
    projection: { qid: 'Q', sid: 'S1', codigo: 'QA20', local: 'L', quadra: 'Q', tratamentos: [{ id: 'T1', produto: 'Testemunha' }, { id: 'T2', produto: 'Prod X' }], avaliacoes: [], resultados: [] }
  };
  await ouvir({ origin: 'http://x', source: pai, data: { type: 'agracta:report-context', context: ctx } });
  await els.prepare.onclick();
  const caps = [...els.report.innerHTML.matchAll(/<figcaption>(.*?)<\/figcaption>/g)].map((m) => m[1]);
  ck(caps.length === 2, 'duas legendas de foto renderizadas (obtido: ' + caps.length + ')');
  ck(/AV 1/.test(caps[0]) && /08\/12\/2026/.test(caps[0]) && !/av-7a/.test(caps[0]) && !/2026-12-08/.test(caps[0]),
    'foto 1 usa rótulo AV 1 e data dd/mm/aaaa sem avId nem ISO (obtido: ' + caps[0] + ')');
  ck(/09\/12\/2026/.test(caps[1]) && /Avaliação não vinculada/.test(caps[1]) && !/2026-12-09/.test(caps[1]),
    'foto 2 sem avaliação usa data dd/mm/aaaa sem ISO (obtido: ' + caps[1] + ')');
})().catch((e) => { falhas++; console.log('  FALHA QA-20 lançou: ' + (e && e.stack || e)); });

/* ------------------------------------------------------------------ QA-22 --- */
S('QA-22. protocolo-avaliacoes.js (variável duplicada) e croqui-prancha.js (estudos finalizados)');
(() => {
  /* protocolo-avaliacoes.js */
  const dom = new JSDOM('<body></body>', { runScripts: 'outside-only' });
  const w = dom.window;
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.requestAnimationFrame = () => 0;
  w.esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  w.AV_TIPO_LABEL = { pct: '%', numero: 'número', escala: 'escala', contagem: 'contagem' };
  w.studyTestemunha = () => 'T1'; w.estudoFinalizado = () => false; w._currentUserName = () => 'Teste';
  w.logStudyAuditInObject = () => {}; w.save = () => {}; w.openStudyDetail = () => {};
  w.data = { Q: { estudos: [{ id: 'S', numRepeticoes: 1, tratamentos: [{ id: 'T1', testemunha: true }], avaliacoes: [], avaliacaoProtocolo: { variaveis: [{ nome: 'Severidade', tipo: 'pct', cfg: {} }, { nome: 'Incidência', tipo: 'pct', cfg: {} }] } }] } };
  for (const f of ['vendor/protocolo-avaliacao-core.js', 'vendor/avaliacao-core.js', 'protocolo-avaliacoes.js']) w.eval(ler(f));
  w.openProtocoloAvaliacoes('Q', 'S');
  const d = w.document.getElementById('paModal');
  const inp = d.querySelector('#paNovaVar');
  const add = d.querySelector('[data-action="add"]');
  inp.value = ' severidade '; add.click();
  ck(d.querySelectorAll('[data-rule]').length === 2 && /Severidade/.test(d.querySelector('#paErro').textContent), 'recusa " severidade " duplicando "Severidade"');
  inp.value = 'Incidencia'; add.click();
  ck(d.querySelectorAll('[data-rule]').length === 2 && /Incidência/.test(d.querySelector('#paErro').textContent), 'recusa "Incidencia" duplicando "Incidência" (sem acento)');
  inp.value = 'Desfolha'; add.click();
  ck(d.querySelectorAll('[data-rule]').length === 3, 'aceita nova variável distinta "Desfolha"');
  dom.window.close();

  /* modulos/croqui-prancha.js */
  const c = {
    window: {}, console, Date, Object, Array, String, Number, Math, JSON,
    QGEO: {
      Q1: [[-23, -51], [-23, -51.001], [-23.001, -51.001]],
      Q2: [[-23.002, -51], [-23.002, -51.001], [-23.003, -51.001]]
    },
    LOCAIS: { L1: { nome: 'Fazenda' } },
    QLOCAL: { Q1: 'L1', Q2: 'L1' },
    localAtivo: 'L1',
    data: {
      Q1: { cultura: 'Soja', estudos: [{ id: 's1', codigo: 'EST-FIM', finalizacao: { em: '2026-12-01' } }, { id: 's2', codigo: 'EST-ATIVO' }] },
      Q2: { cultura: 'Milho', estudos: [{ id: 's3', codigo: 'EST-SO-FIM', finalizado: true }] }
    },
    quadraNome: (id) => id,
    estudoFinalizado: (s) => !!(s && (s.finalizado || s.finalizacao)),
    estudosAtivos: (id) => ((c.data[id] || {}).estudos || []).filter((s) => s && !(s.finalizado || s.finalizacao)),
    soloDaQuadra: () => null, soloObservado: () => null, isQuadraLab: () => false
  };
  vm.createContext(c);
  vm.runInContext(ler('modulos/croqui-prancha.js'), c);
  const pl = c._croquiPayload();
  const q1 = pl.quadras.find((q) => q.key === 'Q1');
  const q2 = pl.quadras.find((q) => q.key === 'Q2');
  ck(q1.trat === 'EST-ATIVO', 'croqui-prancha: Q1 ignora EST-FIM e usa EST-ATIVO (obtido: ' + q1.trat + ')');
  ck(pl.estudo && pl.estudo.pt && pl.estudo.pt.titulo === 'EST-ATIVO', 'croqui-prancha: cabeçalho usa estudo ativo (obtido: ' + (pl.estudo && pl.estudo.pt && pl.estudo.pt.titulo) + ')');
  ck(q2.trat === 'Milho', 'croqui-prancha: Q2 só com finalizado cai para cultura "Milho" (obtido: ' + q2.trat + ')');
})();

Promise.all([tQa04, tQa05, tQa15, tQa20]).then(() => {
  console.log('\n' + ok + ' ok, ' + falhas + ' falha(s)');
  process.exit(falhas ? 1 : 0);
});
