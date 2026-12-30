'use strict';
/* Testes dedicados das 3 pendências corrigidas sobre a main (0745cd0):
 *   1. Ranking de eficácia em prancha.html (secRanking e ordenaIdx): maior % primeiro.
 *   2. XLSX compatível com openpyxl (modulos/exportar-estudo.js): 0 atributos `level=` em <col>.
 *   3. Histórico e leituras do MCP (mcp/escrita.cjs + mcp/firebase.cjs): diff parcial,
 *      reaproveitamento validado por rev da raiz, reversibilidade BPL e invalidação concorrente.
 *
 * Rodar: node tests/test_pendencias_658.js
 */
process.env.TZ = 'America/Sao_Paulo';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { criarBancada } = require('./mcp-bancada.cjs');

const RAIZ = path.join(__dirname, '..');
const ler = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
const clone = (x) => JSON.parse(JSON.stringify(x));

let ok = 0, falhas = 0;
const S = (t) => console.log('\n' + t);
const ck = (cond, msg) => {
  if (cond) { ok++; console.log('  ok    ' + msg); }
  else { falhas++; console.log('  FALHA ' + msg); }
};

/* ---------------------------------------------------------------- 1. RANKING --- */
function extrairRankingPrancha() {
  const html = ler('prancha.html');
  const mSec = html.match(/function secRanking\([\s\S]*?\n\}/);
  const mOrd = html.match(/function ordenaIdx\([\s\S]*?\n\}/);
  if (!mSec || !mOrd) throw new Error('secRanking ou ordenaIdx não encontrado em prancha.html');
  return mSec[0] + '\n' + mOrd[0];
}

function rodarSecRanking(cfg) {
  const ctx = {
    Math, Number, String, Array, Object,
    estado: {
      bv: { serie: cfg.serie, letras: false },
      sel: { ordem: cfg.ordem || 'cadastro', manual: null },
      idioma: 'pt',
      fig: { n: false }
    },
    avalIdx: () => 0,
    EFIC: cfg.efic,
    mSEV: cfg.sev.map((v) => [v]),
    TRAT: cfg.trat,
    _TRAT0: cfg.trat,
    LETRAS: cfg.trat.map(() => ''),
    meiaBarra: () => null,
    MENOS_MELHOR: cfg.menosMelhor,
    PCT_VAR: true,
    TINTA: '#111',
    tetoEixo: () => 100,
    fmtEixo: (v) => String(v),
    fmtD: (v) => String(v).replace('.', ','),
    txt: (x, y, s) => `<text x="${x}" y="${y}">${s}</text>`,
    _nObs: () => 4
  };
  vm.createContext(ctx);
  vm.runInContext(extrairRankingPrancha(), ctx);
  const svg = ctx.secRanking(0, 0, 800, 260).svg;
  const itens = [];
  const re = /<text x="[^"]+" y="([^"]+)">([^<]+)<\/text>/g;
  let m;
  while ((m = re.exec(svg))) itens.push({ y: Number(m[1]), texto: m[2] });
  const linhas = itens.filter((it) => /^T\d+ ·/.test(it.texto)).sort((a, b) => a.y - b.y);
  const ordemIds = linhas.map((it) => it.texto.split(' ')[0]);
  const valores = itens.filter((it) => /^\d+(?:,\d+)?%$/.test(it.texto) && it.y < Math.max(...itens.map((z) => z.y))).sort((a, b) => a.y - b.y).map((it) => it.texto);
  return { ordemIds, valores, ordenaIdx: (arr) => ctx.ordenaIdx(arr) };
}

S('1. Ranking de eficácia em prancha.html (secRanking e ordenaIdx)');
(() => {
  const trat = [
    { id: 'T1', pt: 'Testemunha', en: 'Untreated', cor: '#999', testemunha: true, doseTxt: '' },
    { id: 'T2', pt: 'Produto Fraco', en: 'Weak', cor: '#0a0', testemunha: false, doseTxt: '100 mL/ha' },
    { id: 'T3', pt: 'Produto Medio', en: 'Mid', cor: '#00a', testemunha: false, doseTxt: '200 mL/ha' },
    { id: 'T4', pt: 'Produto Forte', en: 'Strong', cor: '#a00', testemunha: false, doseTxt: '300 mL/ha' }
  ];
  // Doença (MENOS_MELHOR = true): menor severidade = maior eficácia (sem testemunha, como figuraSoEficacia)
  const rEf = rodarSecRanking({ serie: 'efic', menosMelhor: true, trat: trat.slice(1), sev: [40, 20, 4.7], efic: [0, 50, 88.3] });
  ck(rEf.ordemIds.join(',') === 'T4,T3,T2',
    'eficácia em doença põe 88,3% (T4) primeiro e 0% (T2) por último (obtido: ' + rEf.ordemIds.join(', ') + ')');
  ck(rEf.valores.join(',') === '88,3%,50%,0%',
    'valores no SVG seguem decrescentes: 88,3%, 50%, 0% (obtido: ' + rEf.valores.join(', ') + ')');

  // Severidade bruta (MENOS_MELHOR = true): menor leitura continua primeiro
  const rSev = rodarSecRanking({ serie: 'sev', menosMelhor: true, trat, sev: [40, 35, 20, 4.7], efic: [0, 12.5, 50, 88.3] });
  ck(rSev.ordemIds.join(',') === 'T4,T3,T2,T1',
    'leitura de doença continua menor primeiro (obtido: ' + rSev.ordemIds.join(', ') + ')');

  // Mortalidade (MENOS_MELHOR = false): maior primeiro em ambas
  const rMort = rodarSecRanking({ serie: 'sev', menosMelhor: false, trat, sev: [5, 30, 60, 90], efic: [0, 26.3, 57.9, 89.5] });
  const rMortEf = rodarSecRanking({ serie: 'efic', menosMelhor: false, trat, sev: [5, 30, 60, 90], efic: [0, 26.3, 57.9, 89.5] });
  ck(rMort.ordemIds.join(',') === 'T4,T3,T2,T1' && rMortEf.ordemIds.join(',') === 'T4,T3,T2,T1',
    'mortalidade mantém maior primeiro na leitura e na eficácia');

  // ordenaIdx com modo="efic" e valor null em doença (MENOS_MELHOR = true)
  const rOrd = rodarSecRanking({ serie: 'efic', ordem: 'efic', menosMelhor: true, trat, sev: [0, 40, 20, 4.7], efic: [null, 0, 50, 88.3] });
  const idx = rOrd.ordenaIdx([0, 1, 2, 3]);
  ck(idx.join(',') === '3,2,1,0',
    'ordenaIdx(efic) em doença põe 88,3% primeiro e null por último (obtido: ' + idx.join(',') + ')');
})();

/* ------------------------------------------------------------------ 2. XLSX --- */
async function testarXlsx() {
  S('2. XLSX compatível com openpyxl (0 atributos level= em <col>)');
  const XLSX = require(path.join(RAIZ, 'vendor/xlsx.full.min.js'));
  const JSZip = require(path.join(RAIZ, 'vendor/jszip.min.js'));
  const expSrc = ler('modulos/exportar-estudo.js');
  const mFn = expSrc.match(/function _xlsLimparCols\([\s\S]*?\n\}/);
  ck(!!mFn, '_xlsLimparCols existe em modulos/exportar-estudo.js');
  ck(/_xlsLimparCols\(wb\);\s*XLSX\.writeFile\(wb,/.test(expSrc), 'downloadStudyWorkbook chama _xlsLimparCols(wb) antes de XLSX.writeFile');
  ck(/XLSX\.writeFile\(_xlsLimparCols\(_armWorkbook\(res\)\),/.test(expSrc), 'exportação ARM chama _xlsLimparCols antes de XLSX.writeFile');

  const ctx = { Array, Object };
  vm.createContext(ctx);
  vm.runInContext(mFn[0], ctx);

  const modelo = fs.readFileSync(path.join(RAIZ, 'modelos/modelo-protocolo.xls'));
  const wbAntes = XLSX.read(modelo, { type: 'buffer', cellFormula: true, cellStyles: true, cellDates: true });
  const bufAntes = XLSX.write(wbAntes, { type: 'buffer', bookType: 'xlsx', cellStyles: true });
  const zipAntes = await JSZip.loadAsync(bufAntes);
  const xmlAntes = await zipAntes.file('xl/worksheets/sheet1.xml').async('string');
  const nAntes = (xmlAntes.match(/ level="/g) || []).length;
  ck(nAntes === 257, 'antes da limpeza, o SheetJS emite 257 atributos level= (obtido: ' + nAntes + ')');

  const wbDepois = XLSX.read(modelo, { type: 'buffer', cellFormula: true, cellStyles: true, cellDates: true });
  ctx._xlsLimparCols(wbDepois);
  const bufDepois = XLSX.write(wbDepois, { type: 'buffer', bookType: 'xlsx', cellStyles: true });
  const zipDepois = await JSZip.loadAsync(bufDepois);
  const folhas = Object.keys(zipDepois.files).filter((k) => /^xl\/worksheets\/.*\.xml$/.test(k));
  let totalLevel = 0, totalOutline = 0;
  for (const f of folhas) {
    const x = await zipDepois.file(f).async('string');
    totalLevel += (x.match(/ level="/g) || []).length;
    totalOutline += (x.match(/ outlineLevel="/g) || []).length;
  }
  const colsDepois = (wbDepois.Sheets[wbDepois.SheetNames[0]]['!cols'] || []);
  ck(totalLevel === 0 && totalOutline === 0, 'após _xlsLimparCols, 0 atributos level= e 0 outlineLevel= (obtido: ' + totalLevel + '/' + totalOutline + ')');
  ck(colsDepois.length === 257 && colsDepois[0].width > 0, 'as 257 colunas e larguras originais permanecem intactas');
}

/* ------------------------------------------------------------------- 3. MCP --- */
async function testarMcp() {
  S('3. Histórico e leituras do MCP em 10 correções sequenciais');
  const b = await criarBancada();
  const FB = require(path.join(RAIZ, 'mcp/firebase.cjs'));
  const VersoesCore = require(path.join(RAIZ, 'vendor/versoes-core.js'));
  const SEV = 'Severidade (%)', D = '2026-12-17';

  await b.gravar('criar_estudo', {
    quadra: 'V2 Ensaios', codigo: 'HIST-01', cultura: 'Soja', dataInicio: '2026-12-10',
    numAplicacoes: 1, repeticoes: 4, doseUnidade: 'mL/ha', tamanhoParcela: { comprimento: 5, largura: 3 },
    tratamentos: [
      { produto: 'Testemunha', papel: 'testemunha' },
      { produto: 'Produto A', dose: '250' },
      { produto: 'Produto B', dose: '500' },
      { produto: 'Padrão C', dose: '400', papel: 'positivo' }
    ],
    avaliacoes: { inicio: D, intervaloDias: 7, numero: 1 },
    variaveis: [{ nome: SEV }]
  });
  await b.gravar('registrar_aplicacao', { estudo: 'HIST-01', data: '2026-12-10', hora: '08:30', motivo: 'registro inicial' });
  const notasIni = [];
  for (let t = 1; t <= 4; t++) for (let r = 1; r <= 4; r++) notasIni.push({ parcela: 'T' + t + 'R' + r, variavel: SEV, valor: t * 10 + r });
  await b.gravar('lancar_notas', { estudo: 'HIST-01', avaliacao: D, notas: notasIni });

  // Captura baseline exato antes das 10 correções
  const bytesBanco = () => {
    let tot = 0;
    b.banco.forEach((v, k) => { tot += Buffer.byteLength(k, 'utf8') + Buffer.byteLength(JSON.stringify(v.fields), 'utf8'); });
    return tot;
  };
  const lerDocMap = (col) => {
    const o = {};
    b.banco.forEach((v, k) => {
      if (k.indexOf(col + '/') === 0) o[k.slice(col.length + 1)] = FB.decodificar({ mapValue: { fields: v.fields } });
    });
    return o;
  };
  const revAntes = b.rev();
  const bytesAntes = bytesBanco();
  const leiturasAntes = b.leituras();
  const histAntes = new Set([...b.banco.keys()].filter((k) => k.indexOf('historico/') === 0));
  const notaAntes = b.estudo('HIST-01').avaliacoes.find((a) => a.data === D).notas.T2R2[SEV];
  const trilhaAntes = clone(b.estudo('HIST-01').audit);

  // 10 correções sequenciais na mesma nota (prévia + confirmação)
  for (let i = 1; i <= 10; i++) {
    const val = 22 + i;
    const res = await b.gravar('corrigir_nota', {
      estudo: 'HIST-01', avaliacao: D, motivo: 'ajuste sequencial ' + i,
      notas: [{ parcela: 'T2R2', variavel: SEV, valor: val }]
    });
    if (!res.final || !res.final.dados || !res.final.dados.gravado) {
      throw new Error('correção ' + i + ' falhou: ' + ((res.final && res.final.texto) || (res.previa && res.previa.texto)));
    }
  }

  const deltaBytes = bytesBanco() - bytesAntes;
  const deltaLeituras = b.leituras() - leiturasAntes;
  const novosHistChaves = [...b.banco.keys()].filter((k) => k.indexOf('historico/') === 0 && !histAntes.has(k));
  const novosHist = novosHistChaves.map((k) => FB.desembrulhar(FB.decodificar({ mapValue: { fields: b.banco.get(k).fields } })));
  const novosHistBrutos = novosHistChaves.map((k) => FB.decodificar({ mapValue: { fields: b.banco.get(k).fields } }));

  console.log('  info  10 correções: +' + (deltaBytes / 1024).toFixed(1) + ' kB, ' + novosHist.length + ' registros em historico, ' + deltaLeituras + ' leituras');
  ck(novosHist.length === 20, 'exatamente 20 novos registros em historico (2 por correção: estudos + avaliacoes)');
  ck(novosHist.every((h) => h.por === 'victor@exemplo.com' && h.porNome === 'Victor Teste' && h.acao === 'alterar' && h.rev > revAntes),
    'todos os registros preservam por, porNome, acao e rev sequencial');
  ck(novosHist.some((h) => h.colecao === 'estudos' && h.anterior && h.anterior._parcial === true),
    'historico de estudos grava diff parcial (_parcial: true)');
  ck(novosHist.some((h) => h.colecao === 'avaliacoes' && h.anterior && h.anterior._parcial === true),
    'historico de avaliacoes grava diff parcial (_parcial: true)');
  ck(deltaBytes < 45 * 1024, 'crescimento nas 10 correções < 45 kB (obtido: ' + (deltaBytes / 1024).toFixed(1) + ' kB vs ~396 kB antes)');
  ck(deltaLeituras <= 60, 'leituras simuladas nas 10 correções <= 60 (obtido: ' + deltaLeituras + ' vs ~180 antes)');

  // Reversibilidade BPL com VersoesCore.estadoAntesDe
  const flatAtual = {};
  ['estudos', 'avaliacoes', 'aplicacoes', 'lancamentos'].forEach((c) => { flatAtual[c] = lerDocMap(c); });
  const voltado = VersoesCore.estadoAntesDe(flatAtual, novosHistBrutos, revAntes + 1);
  ck(voltado.irrecuperaveis.length === 0, 'estadoAntesDe desfaz as 10 correções sem documento irrecuperável');
  const flatEst = { estudos: voltado.flat.estudos, avaliacoes: voltado.flat.avaliacoes, aplicacoes: voltado.flat.aplicacoes, lancamentos: voltado.flat.lancamentos,
    quadras: lerDocMap('quadras'), locais: lerDocMap('locais'), estudos_arquivo: {}, notas_campo: {}, randomizacoes: {}, itens: {}, equipamentos: {}, tarefas: {}, config: {}, media: {} };
  const stVolta = b.app.AgractaFirebase.buildState(flatEst, {});
  const sVolta = b.app.normalizeStudy(stVolta.data.q1.estudos[0]);
  const avVolta = sVolta.avaliacoes.find((a) => a.data === D);
  ck(avVolta.notas.T2R2[SEV] === notaAntes, 'nota restaurada volta exatamente para ' + notaAntes + ' (obtido: ' + avVolta.notas.T2R2[SEV] + ')');
  ck(sVolta.audit.length === trilhaAntes.length && JSON.stringify(sVolta.audit) === JSON.stringify(trilhaAntes),
    'trilha audit restaurada volta exatamente ao estado anterior às 10 correções');

  // Regressão mcp-escrita-rules.cjs:266: edição direta no banco SEM avançar rev na raiz
  const avChave = [...b.banco.keys()].find((k) => {
    if (k.indexOf('avaliacoes/') !== 0) return false;
    const d = FB.decodificar({ mapValue: { fields: b.banco.get(k).fields } });
    return d && d.data && d.data.data === D;
  });
  const avDocAtual = b.banco.get(avChave);
  const avDataClone = JSON.parse(JSON.stringify(avDocAtual.fields));
  avDataClone.data.mapValue.fields.data = { stringValue: '2026-12-18' };
  b.banco.set(avChave, { fields: avDataClone, updateTime: new Date(Date.now() + 5000).toISOString() });
  const nvSemBump = await b.chamar('nova_avaliacao', { estudo: 'HIST-01', data: D });
  ck(!nvSemBump.erro && nvSemBump.dados && nvSemBump.dados.previa === true,
    'edição externa sem avançar rev é vista imediatamente pela próxima prévia (sem cache obsoleto)');
  // Reverte a data da avaliação para seguir com o teste de conflito
  b.banco.set(avChave, avDocAtual);

  // Consistência concorrente: alteração externa entre prévia e confirmação
  const pv = await b.chamar('corrigir_nota', { estudo: 'HIST-01', avaliacao: D, motivo: 'teste conflito', notas: [{ parcela: 'T2R2', variavel: SEV, valor: 55 }] });
  ck(!pv.erro && pv.dados && pv.dados.previa === true, 'prévia antes da edição externa criada');
  b.mudarEstudo('HIST-01', (s) => {
    const av = s.avaliacoes.find((x) => x.data === D);
    av.notas.T1R1[SEV] = '99';
    av._ts = Date.now() + 1000;
  });
  const conf = await b.chamar('corrigir_nota', {
    estudo: 'HIST-01', avaliacao: D, motivo: 'teste conflito', confirmar: true, conferencia: pv.dados.conferencia,
    notas: [{ parcela: 'T2R2', variavel: SEV, valor: 55 }]
  });
  ck(!conf.erro && conf.dados && conf.dados.gravado === false && conf.dados.previa === true && /mudou desde/.test(conf.texto),
    'edição externa invalida cache de prévia e devolve prévia nova sem gravar por cima');

  await b.fechar();
}

(async () => {
  await testarXlsx();
  await testarMcp();
  console.log('\n' + ok + ' ok, ' + falhas + ' falha(s)');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
