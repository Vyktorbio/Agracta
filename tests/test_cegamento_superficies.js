/* Regressão transversal de cegamento e XSS em desvios/emendas (Onda 1 / PR 1).
 * Cobre 20 defeitos únicos confirmados na auditoria v6.5.9 (8e6868f):
 *   FE-01, FE-02, FE-03/PR-01, FE-04, FE-05, FE-06, FE-07/RE-03, RE-01,
 *   EX-01/RE-02, CR-01, CR-02/DC-01, CR-03, CR-04, AA-01/DC-07, AA-02,
 *   AG-03, AG-04, GF-03, GF-04/BP-03, PR-05.
 *
 * Rodar: node tests/test_cegamento_superficies.js (precisa de jsdom; sem ele, PULADO)
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

let jsdom;
try { jsdom = require('jsdom'); }
catch (e) { console.log('PULADO: jsdom não está instalado.'); process.exit(0); }

const RAIZ = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
const erros = [];
const vc = new jsdom.VirtualConsole();
vc.on('jsdomError', (e) => erros.push(e.message));
const dom = new jsdom.JSDOM(html, { runScripts: 'outside-only', virtualConsole: vc, url: 'https://agracta.test/' });
const w = dom.window;
const store = {};
Object.defineProperty(w, 'localStorage', {
  value: {
    getItem: (k) => (store[k] == null ? null : store[k]),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { Object.keys(store).forEach((k) => delete store[k]); }
  },
  configurable: true
});
w.alert = () => {};
w.confirm = () => true;
w.prompt = () => null;
w.print = () => {};
w.navigator.geolocation = { watchPosition() {}, getCurrentPosition() {} };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  this.dispatchEvent(new w.Event('close'));
};
if (!w.Element.prototype.scrollIntoView) w.Element.prototype.scrollIntoView = function () {};

const re = /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;
let m;
while ((m = re.exec(html))) {
  const rel = m[1].split('?')[0];
  if (/^https?:/.test(rel)) continue;
  const abs = path.join(RAIZ, rel);
  if (!fs.existsSync(abs)) continue;
  w.eval(fs.readFileSync(abs, 'utf8'));
  if (/leaflet\.js$/.test(rel)) w.LF = w.L;
}

let total = 0, falhas = 0;
function ok(cond, msg) {
  total++;
  if (cond) console.log('  ok    ' + msg);
  else { falhas++; console.log('  FALHA ' + msg); }
}

w.eval(fs.readFileSync(path.join(RAIZ, 'vendor/relatorio-core.js'), 'utf8'));
const R = w.RelatorioCore;
const AvC = w.AvaliacaoCore;
const EtC = w.EtiquetasCore;
const EvC = w.EventosCore;
const ObsC = w.ObservacaoCore;

/* ---- Cenário base 100% fictício ---- */
const SEGREDO = 'Produto A & B Secreto';
const ATIVO = 'AtivoSecretoAlfa';
const CEGO = 'COD-99 <img src=x onerror="window.__xss_fe01=1">';
const SEGREDO_MIX = 'SegredoMistura999';
const SEGREDO_DEL = 'SegredoDeletado888';

function seedBase() {
  w.eval(`
    _authUser = { uid: 'u1', email: 'qa@example.test', displayName: 'QA' };
    document.documentElement.classList.remove('pre-auth');
    QLOCAL = { Q1: 'L1', QLAB: 'L1' };
    LOCAIS = { L1: { id: 'L1', nome: 'Fazenda Fictícia' } };
    QNOME = { Q1: 'Q1', QLAB: 'Bancada 1' };
    _delItens = { IDEL: { id: 'IDEL', deleted: true } };
    ITENS = {
      IC1: { id: 'IC1', nome: ${JSON.stringify(SEGREDO)}, codigoCego: 'COD-99', ativos: ${JSON.stringify(ATIVO + ' 400 g/L')}, concentracao: '400 g/L', registro: 'REG-SECRET-1', formulacao: 'SC', tipo: 'teste',
             lotes: [{ id: 'LT1', codigo: 'LOTE-REAL-1' }] },
      IMIX: { id: 'IMIX', nome: ${JSON.stringify(SEGREDO_MIX)}, codigoCego: 'CEGO-MIX', ativos: 'AtivoMixProibido',
              vinculosHistoricos: [{ qid: 'Q1', estudoId: 'S1', tratamentoId: 'T3', componenteId: '' }] },
      IDEL: { id: 'IDEL', nome: ${JSON.stringify(SEGREDO_DEL)}, codigoCego: 'CEGO-DEL', ativos: 'AtivoDelProibido',
              lotes: [{ id: 'LTD', codigo: 'LOTE-DEL-77' }] },
      IADJ: { id: 'IADJ', nome: 'Adjuvante Neutro', tipo: 'adjuvante', ativos: '' }
    };
    data = {
      Q1: {
        cultura: 'Soja', tipo: 'campo',
        estudos: [{
          id: 'S1', codigo: 'EST-CEGO-1', cultura: 'Soja', desenho: 'dbc', numRepeticoes: 2, numAplicacoes: 1, dataInicio: '2026-12-01', testemunha: 'T1',
          tratamentos: [
            { id: 'T1', produto: 'Testemunha', dose: '0', testemunha: true },
            { id: 'T2', itemId: 'IC1', produto: ${JSON.stringify(SEGREDO)}, produtoOriginal: 'SecretoOriginal 250 SC', ia: ${JSON.stringify(ATIVO)}, concentracao: '400 g/L', concentracaoAtivo: '200', dose: '0,5 L/ha' },
            { id: 'T3', produto: 'Mistura X', dose: '1 L/ha', componentes: [{ nome: ${JSON.stringify(SEGREDO_MIX)}, ia: 'AtivoMixProibido' }, { nome: 'Adjuvante Neutro', itemId: 'IADJ' }] },
            { id: 'T4', itemId: 'IDEL', produto: ${JSON.stringify(SEGREDO_DEL)}, ia: 'AtivoDelProibido', dose: '0,3 L/ha' },
            { id: 'T5', itemId: 'IC1', produto: '', ingredienteAtivo: ${JSON.stringify(ATIVO)}, concentracaoAtivo: '200', dose: '0,2 L/ha' }
          ],
          aplicacoes: [{
            id: 'ap1', data: '2026-12-01',
            consumos: [
              { id: 'c1', itemId: 'IC1', loteId: 'LT-SUMIDO', loteCodigo: 'LOTE-SECRETO-77', quantidade: 10, unidade: 'mL' },
              { id: 'c2', itemId: 'IDEL', loteId: 'LTD', loteCodigo: 'LOTE-DEL-77', quantidade: 5, unidade: 'mL' }
            ]
          }],
          desvios: [{ data: '2026-12-02', descricao: 'Aplicado ' + ${JSON.stringify(SEGREDO)} + ' e ' + ${JSON.stringify(SEGREDO.toLowerCase())} + ' (CompSecretaX)', impacto: 'baixo', nome: 'QA' }],
          emendas: [{ n: 1, versaoDe: 1, versaoPara: 2, motivo: 'Ajuste de ' + ${JSON.stringify(SEGREDO)}, nome: 'QA', em: '2026-12-03' }],
          avaliacoes: [{
            id: 'av1', data: '2026-12-08', variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: {}, duplaLeitura: true,
            notas: { T1R1: { Sev: '77' }, T2R1: { Sev: '85' } },
            bruto: { T1R1: { Sev: { sub: ['77', '78'] } } },
            avaliadores: { A: { nome: 'Alice', notas: { T1R1: { Sev: '77' }, T2R1: { Sev: '85' } }, bruto: {} }, B: { nome: 'Bob', notas: {}, bruto: {} } }
          }],
          audit: [{ ts: Date.parse('2026-12-08T10:00:00Z'), user: 'Alice', action: 'Correção de nota', avid: 'av1', motivo: 'erro digitação secreto',
                    details: 'T2R1 · Sev: 73 -> 85 · ' + ${JSON.stringify(SEGREDO)}, mudancas: [{ parcela: 'T2R1', variavel: 'Sev', de: '73', para: '85' }] }]
        }]
      },
      QLAB: {
        tipo: 'lab', cultura: 'Soja',
        estudos: [
          {
            id: 'SL1', codigo: 'LAB-POTTER', tipoEstudo: 'Mortalidade', desenho: 'dic', numRepeticoes: 2, testemunha: 'T1',
            tratamentos: [
              { id: 'T1', produto: 'Testemunha', dose: '0', testemunha: true },
              { id: 'T2', itemId: 'IC1', produto: ${JSON.stringify(SEGREDO)}, dose: '10 ppm' },
              { id: 'T3', itemId: 'IC1', produto: ${JSON.stringify(SEGREDO)}, dose: '100 ppm' }
            ],
            avaliacoes: [{
              id: 'avl1', data: '2026-12-08', variaveis: ['Mortalidade (mortos/N)'], tipos: { 'Mortalidade (mortos/N)': 'razao' },
              varcfg: { 'Mortalidade (mortos/N)': { N: 20 } }, duplaLeitura: true,
              notas: { T1R1: { 'Mortalidade (mortos/N)': '5' }, T2R1: { 'Mortalidade (mortos/N)': '87.5' }, T3R1: { 'Mortalidade (mortos/N)': '95' } },
              bruto: { T1R1: { 'Mortalidade (mortos/N)': { n: 1, N: 20 } }, T2R1: { 'Mortalidade (mortos/N)': { n: 17, N: 20 } }, T3R1: { 'Mortalidade (mortos/N)': { n: 19, N: 20 } } },
              avaliadores: { A: { nome: 'Alice', notas: { T2R1: { 'Mortalidade (mortos/N)': '87.5' } } }, B: { nome: 'Bob', notas: {} } }
            }]
          },
          {
            id: 'SL2', codigo: 'LAB-PLACA', tipoEstudo: 'Fungo in vitro', desenho: 'dic', numRepeticoes: 1, testemunha: 'T1',
            tratamentos: [
              { id: 'T1', produto: 'Testemunha', dose: '0', testemunha: true },
              { id: 'T2', itemId: 'IC1', produto: ${JSON.stringify(SEGREDO)}, dose: '10 ppm' }
            ],
            avaliacoes: [{
              id: 'avl2', data: '2026-12-08', variaveis: ['Diâmetro da colônia (mm)'], tipos: { 'Diâmetro da colônia (mm)': 'escala' },
              varcfg: { 'Diâmetro da colônia (mm)': { sub: 2 } }, duplaLeitura: true,
              notas: { T1R1: { 'Diâmetro da colônia (mm)': '45' }, T2R1: { 'Diâmetro da colônia (mm)': '19' } },
              bruto: { T1R1: { 'Diâmetro da colônia (mm)': { sub: ['44', '46'] } }, T2R1: { 'Diâmetro da colônia (mm)': { sub: ['18', '20'] } } },
              avaliadores: { A: { nome: 'Alice', notas: { T1R1: { 'Diâmetro da colônia (mm)': '45' } } }, B: { nome: 'Bob', notas: {} } }
            }]
          }
        ]
      }
    };
  `);
}

(async () => {
  seedBase();
  const q1 = w.data.Q1, s1 = q1.estudos[0];

  console.log('\n[1] FE-01 (XSS) & FE-02 (rawTable) & FE-07/RE-03 (protectedReport)');
  // Injeta payload XSS em codigoCego somente para este check
  w.ITENS.IC1.codigoCego = CEGO;
  w.abrirConhecimento({ qid: 'Q1', sid: 'S1' });
  const ovHtml = w.document.querySelector('#conhecimentoOvl').innerHTML;
  ok(!/<img[^>]+onerror/i.test(ovHtml) && !w.__xss_fe01, 'FE-01: desvios/emendas não injetam HTML/JS de codigoCego');
  w.ITENS.IC1.codigoCego = 'COD-99';

  w.abrirConhecimento({ qid: 'Q1', sid: 'S1' });
  const rawHtml = w.document.querySelector('#ep-raw-body').innerHTML;
  ok(!/73|85|77|erro digitação secreto/i.test(rawHtml) && /leitura dupla em andamento/i.test(rawHtml), 'FE-02: rawTable oculta notas e correções durante emCegamento');
  const devHtml = w.document.querySelector('#conhecimentoOvl').innerHTML;
  ok(!devHtml.includes(SEGREDO) && !devHtml.toLowerCase().includes(SEGREDO.toLowerCase()) && !devHtml.includes('Produto A &amp; B Secreto'), 'FE-07: desvios/emendas mascaram & e caixa diferente');

  const pj1 = w.agConhecimento.projetar('Q1', s1, q1);
  const expCtx = w.AgEstudoPagina.exportar(s1, pj1);
  const expStr = JSON.stringify(expCtx);
  ok(!/SecretoOriginal|produto a & b secreto|AtivoSecretoAlfa|erro digitação secreto|LOTE-SECRETO-77|LOTE-DEL-77|"77"|"85"|"Alice"|"Bob"/i.test(expStr), 'RE-01/RE-03: exportContext remove notas, avaliadores, bruto, audit, loteCodigo, produtoOriginal e caixa');

  console.log('\n[2] RE-01 (RelatorioCore direto em emCegamento)');
  const rawCtx = { projection: pj1, study: s1, context: {}, analysis: null };
  const rd = R.data(rawCtx);
  const secs = R.sections(rawCtx, rd);
  const rfs = R.rFiles(rawCtx, rd);
  ok(rd.avaliadores.length === 0 && rd.subamostras.length === 0 && rd.observacoes.every((o) => o.estado === 'em_cegamento' && o.valor === null && o.valor_original === ''), 'RE-01: RelatorioCore.data() não vaza notas/avaliadores/bruto');
  ok(!/"77"|"85"|Alice|Bob|erro digitação secreto/.test(JSON.stringify(secs)), 'RE-01: sections() (HTML/DOCX/MD) não vaza emCegamento nem autor do audit');
  ok(!/"77"|"85"|Alice|Bob|erro digitação secreto/.test(JSON.stringify(rfs)), 'RE-01: rFiles() (ZIP R) não vaza emCegamento');
  const rdExp = R.data(expCtx);
  ok(!/LOTE-SECRETO-77|LOTE-DEL-77|Alice|Bob|"77"|"85"/.test(JSON.stringify(R.sections(expCtx, rdExp))) && !/LOTE-SECRETO-77|LOTE-DEL-77|Alice|Bob|"77"|"85"/.test(JSON.stringify(R.rFiles(expCtx, rdExp))), 'RE-01/BP-03: exportContext + RelatorioCore não vaza notas, audit nem loteCodigo');

  console.log('\n[3] FE-03/PR-01 (Potter) & FE-04 (Placa)');
  const pot = w.data.QLAB.estudos[0];
  const dsPot = w.bioensaioDados(pot, 'QLAB');
  const htmlPot = w.bioensaioPainelHtml('QLAB', 'SL1', pot);
  ok(dsPot.leituras.length === 0 && dsPot.cegamento === true, 'FE-03: bioensaioDados (Potter) oculta leituras em emCegamento');
  ok(!/87[.,]5|86[.,]8|17\/20/.test(htmlPot) && /leitura dupla/i.test(htmlPot), 'FE-03: bioensaioPainelHtml oculta mortalidade/Abbott');
  ok(w._probitTextoDoEstudo('QLAB', pot) === '', 'PR-01: _probitTextoDoEstudo retorna vazio em emCegamento');

  const plc = w.data.QLAB.estudos[1];
  const dsPlc = w.bioensaioDados(plc, 'QLAB');
  ok(dsPlc.leituras.length === 0 && !/44|46|18|20/.test(JSON.stringify(dsPlc)), 'FE-04: bioensaioDados (Placa) oculta cel.sub em emCegamento');

  console.log('\n[4] FE-05 (studyAuditHtml) & FE-06 (trilha-formal.js)');
  const audHtml = w.studyAuditHtml(s1);
  ok(!/73|85|erro digitação secreto/.test(audHtml) && /oculta durante a leitura dupla/i.test(audHtml), 'FE-05: studyAuditHtml oculta trilha durante emCegamento');
  const ev = EvC.criar('observacao.corrigida', { entidade: { tipo: 'observacao', id: ObsC.idObservacao({ qid: 'Q1', sid: 'S1', avaliacao: 'av1', parcela: 'T2R1', variavel: 'Sev' }) }, de: 73, para: 85, motivo: 'motivo secreto' },
    { autor: { email: 'a@x.test', nome: 'Ana', papel: 'supervisor' }, organizacao: 'org', em: '2026-12-08T10:00:00Z' });
  const tfHtml = w.AgractaTrilhaFormal.renderizar({ eventos: [ev], enviados: [ev.id] }, { ok: true, problemas: [] }, { cegamento: true });
  ok(!/73|85|motivo secreto/.test(tfHtml), 'FE-06: trilha-formal.renderizar oculta de/para/motivo em cegamento');
  ok(/Trilha formal oculta/i.test(audHtml), 'FE-06: wrapper instalar() oculta trilha formal quando estudo está em emCegamento');

  console.log('\n[5] EX-01/RE-02 (Protocolo Sinergista)');
  const sinTsv = w.buildStudySinergista('Q1', s1);
  ok(!/Produto A & B Secreto|AtivoSecretoAlfa|REG-SECRET-1|400 g\/L|SegredoMistura999/i.test(sinTsv) && sinTsv.includes('COD-99'), 'EX-01/RE-02: Sinergista mascara I5/K5/I7/C/D/E/G/K para itens com codigoCego');

  console.log('\n[6] CR-01 (croqui-parcelas.js)');
  w.avQuemAtivo = () => null;
  w.AgractaParcelas.open('Q1', 'S1', 'T1R1');
  const cpHtml = w.document.querySelector('#parcelasCampoDialog').innerHTML;
  ok(!/>77</.test(cpHtml) && !/Sev: 77/.test(cpHtml) && /Leitura dupla em andamento/i.test(cpHtml), 'CR-01: croqui-parcelas oculta notas em emCegamento sem leitor ativo');
  w.AgractaParcelas.close();

  console.log('\n[7] CR-02/DC-01 (Etiquetas QR & Core)');
  const etqsCegas = EtC.montar([{ key: 'T1R1', tratId: 'T1', rep: 1, campo: '1A', parcela: '', produto: 'SecretProd' }], { qid: 'Q1', sid: 'S1', codigo: 'E1' }, { tipo: 'parcela', mostrarTrat: false });
  ok(!/T1R1|1A|SecretProd/.test(etqsCegas[0].qr) && etqsCegas[0].codigo === '#1', 'DC-01: EtiquetasCore gera QR opaco e código neutro #1 no modo às cegas');
  const ach = EtC.achar([{ key: 'T1R1', tratId: 'T1', rep: 1, campo: '1A', parcela: '' }], etqsCegas[0].qr, { qid: 'Q1', sid: 'S1' });
  ok(ach.ok && ach.row.key === 'T1R1', 'DC-01: EtiquetasCore.achar decodifica QR cego de volta para T1R1');
  w.abrirEtiquetasQR('Q1', 'S1');
  const etqDlg = w.document.querySelector('#etqDialog');
  ok(etqDlg.querySelector('#etqTrat').checked === false, 'CR-02: etqTrat inicia desmarcado quando estudo está em emCegamento');
  etqDlg.querySelector('#etqTrat').checked = true;
  etqDlg.querySelector('#etqTrat').dispatchEvent(new w.Event('change'));
  ok(!etqDlg.querySelector('#etqPrev').innerHTML.includes(SEGREDO) && etqDlg.querySelector('#etqPrev').innerHTML.includes('COD-99'), 'CR-02: prévia QR mascara codigoCego mesmo com etqTrat marcado');
  etqDlg.close();

  console.log('\n[8] CR-03 (Folhas de campo + KML/GeoJSON)');
  const fcDoc = w.AgractaFolhasCampo ? null : null;
  w.abrirFolhasCampo('Q1', 'S1');
  const fcDlg = w.document.querySelector('#fcDialog');
  fcDlg.querySelector('#fcApl').checked = true;
  fcDlg.querySelector('#fcApl').dispatchEvent(new w.Event('change'));
  ok(!fcDlg.querySelector('#fcPrev').innerHTML.includes(SEGREDO), 'CR-03: folhas de coleta/aplicação não vazam produto cegado');
  fcDlg.close();
  // Testa geoEstudo diretamente (jsdom 24 Blob não implementa .text())
  const origLayout = w.AgractaParcelas.layout;
  w.AgractaParcelas.layout = () => ({ livre: false, pos: { lat: -22, lng: -47, ang: 0 }, parcelas: [{ key: 'T2R1', x: 0, y: 0, w: 2, h: 2, ordem: 1, row: { key: 'T2R1', tratId: 'T2', rep: 1, campo: '2A', parcela: '101' } }] });
  const fsGeo = w.AgractaFolhasCampo.geoEstudo('Q1', s1);
  const geoRead = JSON.stringify(fsGeo);
  ok(!geoRead.includes(SEGREDO) && geoRead.includes('COD-99'), 'CR-03: GeoJSON/geoEstudo de parcelas mascara codigoCego');
  w.AgractaParcelas.layout = origLayout;

  console.log('\n[9] CR-04 (Mapa de calor)');
  const mcSt = JSON.parse(JSON.stringify(s1));
  mcSt.avaliacoes[0].duplaLeitura = false;
  w.data.Q1.estudos.push(mcSt);
  mcSt.id = 'S1_MC';
  w.abrirMapaCalor('Q1', 'S1_MC');
  const mcDlg = w.document.querySelector('#mcDialog');
  const cel2 = mcDlg.querySelector('.mc-cel[data-mc-key="T2R1"]');
  if (cel2) cel2.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(!mcDlg.querySelector('#mcInfo').innerHTML.includes(SEGREDO) && mcDlg.querySelector('#mcInfo').innerHTML.includes('COD-99'), 'CR-04: mapa-calor #mcInfo mascara codigoCego');
  mcDlg.close();
  w.data.Q1.estudos.pop();

  console.log('\n[10] AA-01/DC-07 (AvaliacaoCore subamostras dupla leitura) & AA-02 (avToggleDupla)');
  const avSub = {
    id: 'avSub', data: '2026-12-08', duplaLeitura: true, variaveis: ['Sev'], tipos: { Sev: 'pct' }, varcfg: { Sev: { sub: 3 } },
    notas: {}, bruto: { T1R1: { Sev: { sub: ['10', '', ''] } } },
    avaliadores: {
      A: { notas: { T1R1: { Sev: '10' } }, bruto: { T1R1: { Sev: { sub: ['10', '', ''] } } } },
      B: { notas: { T1R1: { Sev: '20' } }, bruto: { T1R1: { Sev: { sub: ['20', '', ''] } } } }
    }
  };
  const stSub = { tratamentos: [{ id: 'T1' }], numRepeticoes: 1, avaliacoes: [avSub] };
  ok(AvC.emCegamento(stSub, avSub) === true && AvC.avaliacao(stSub, avSub).complete === false, 'AA-01/DC-07: dupla leitura com subamostras 1/3 permanece emCegamento e incompleta');
  const resumoAA02 = w._avTrilhaResumo({ avid: 'avX', nova: false, data: '2026-12-08', notas: { T1R1: { Sev: '25' } }, bruto: {}, porLeitor: null },
    { id: 'avX', data: '2026-12-08', duplaLeitura: true, variaveis: ['Sev'], notas: { T1R1: { Sev: '32.5' } }, avaliadores: { A: { notas: { T1R1: { Sev: '25' } }, bruto: {} }, B: { notas: { T1R1: { Sev: '40' } }, bruto: {} } } });
  ok(!(resumoAA02.mudancas || []).some((x) => x.leitor === 'B' && String(x.de) === '25'), 'AA-02: _avTrilhaResumo não compara nota inicial de B com nota de A nem média');

  console.log('\n[11] AG-03 (busca) & AG-04 (tratProdutoNome mistura)');
  const resSearch = w.document.createElement('div');
  resSearch.id = 'searchResults';
  w.document.body.appendChild(resSearch);
  w.renderSearchResults(SEGREDO);
  ok(!resSearch.textContent.includes('EST-CEGO-1'), 'AG-03: busca não localiza estudo cego pelo nome comercial');
  resSearch.remove();
  ok(w.tratProdutoNome({ id: 'TX', produto: SEGREDO + ' + Adjuvante Neutro', componentes: [{ itemId: 'IC1', nome: SEGREDO }, { itemId: 'IADJ', nome: 'Adjuvante Neutro' }] }, false) === 'COD-99 + Adjuvante Neutro', 'AG-04: tratProdutoNome mascara componente cegado em misturas');

  console.log('\n[12] GF-03 (fotos-estudo fail-closed) & GF-04/BP-03 (integracoes mistura/_delItens/loteCodigo)');
  const origProj = w.agConhecimento.projetar;
  w.agConhecimento.projetar = () => { throw new Error('falha simulada'); };
  const fcErr = w._fotosContexto('Q1', 'S1');
  w.agConhecimento.projetar = origProj;
  const fcProj = JSON.stringify({ parcelas: fcErr.parcelas, tratamentos: fcErr.tratamentos });
  ok(!fcProj.includes(SEGREDO) && !fcProj.includes(SEGREDO_DEL) && fcProj.includes('COD-99'), 'GF-03: fotos-estudo falha fechado se projetar lançar erro');
  ok(!JSON.stringify(pj1).includes(SEGREDO_MIX) && !JSON.stringify(pj1).includes('AtivoMixProibido'), 'GF-04/BP-03: integracoes mascara mistura sem c.id via vinculosHistoricos');
  ok(!JSON.stringify(pj1).includes(SEGREDO_DEL) && !JSON.stringify(pj1).includes('LOTE-SECRETO-77') && !JSON.stringify(pj1).includes('LOTE-DEL-77'), 'BP-03: integracoes mascara item em _delItens e loteCodigo de item cegado');

  console.log('\n[13] PR-05 (prancha-estudo e _pranchaVariaveis)');
  ok(!w._pranchaVariaveis(s1).includes('Sev'), 'PR-05: _pranchaVariaveis ignora avaliação em emCegamento');
  ok(w._pranchaNomeCego('Q1', s1, q1, s1.tratamentos[4]) === 'COD-99', 'PR-05: _pranchaNomeCego detecta codigoCego mesmo com t.produto vazio');
  const prCego = w._pranchaPayload('Q1', 'S1', 'Sev');
  ok(!!(prCego && prCego.erro && /leitura dupla/i.test(prCego.erro)), 'PR-05: _pranchaPayload bloqueia leitura dupla em andamento');
  const prSt = JSON.parse(JSON.stringify(s1));
  prSt.avaliacoes[0].duplaLeitura = false;
  ['T1','T2','T3','T4','T5'].forEach((t, ti) => [1, 2].forEach((r) => {
    prSt.avaliacoes[0].notas[t + 'R' + r] = { Sev: String(10 + ti * 10 + r) };
  }));
  prSt.id = 'S1_PR';
  w.data.Q1.estudos.push(prSt);
  const pl = w._pranchaPayload('Q1', 'S1_PR', 'Sev');
  ok(!!(pl && pl.bpl) && !JSON.stringify(pl.bpl.trilha).includes(SEGREDO) && JSON.stringify(pl.bpl.trilha).includes('COD-99'), 'PR-05: prancha bpl.trilha mascara nome comercial cegado');
  w.data.Q1.estudos.pop();

  ok(erros.length === 0, 'Zero erros de execução jsdom (' + erros.length + ')' + (erros.length ? ': ' + erros[0] : ''));
  console.log('\nCegamento transversal (PR 1): ' + total + ' verificações, ' + falhas + ' falhas.');
  w.close();
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
