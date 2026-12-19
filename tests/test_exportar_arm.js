/* Exportar para o ARM (GDM Solutions) — vendor/arm-core.js + downloadStudyARM
 *
 *   node tests/test_exportar_arm.js
 *
 * O ARM recebe dados colados pela coluna "Plot". O que tem de valer:
 *   - Plot no padrão do ARM: 101, 102… por repetição, NA ORDEM DO CAMPO;
 *   - cada nota na linha da parcela certa (tratamento e repetição), ausente
 *     em branco e nunca zero;
 *   - uma coluna por avaliação × variável, em ordem de data, e a mesma ordem
 *     na aba de cabeçalhos;
 *   - sugestão de Rating Type só nos casos claros;
 *   - a planilha abre de volta no SheetJS com as abas e as datas certas.
 */
'use strict';
const assert = require('assert'), fs = require('fs');
const A = require('../vendor/arm-core.js');
const XLSX = require('../vendor/xlsx.full.min.js');
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };

console.log('\nMotor: peças');
const num = A.numerarParcelas([{rep:1},{rep:1},{rep:2},{rep:1},{rep:2}]);
ok(num.map(p => p.plot).join(',') === '101,102,201,103,202', 'Plot = repetição × 100 + posição no campo');
const muitos = A.numerarParcelas(Array.from({length:120}, () => ({rep:1})));
ok(muitos[0].plot === 1001 && muitos[119].plot === 1120, 'repetição com mais de 99 parcelas passa para milhar');
ok(A.sugerirRatingType('Severidade de ferrugem (%)') === 'PESSEV', 'severidade -> PESSEV');
ok(A.sugerirRatingType('Incidência') === 'PESINC', 'incidência -> PESINC');
ok(A.sugerirRatingType('Fitotoxicidade') === 'PHYGEN', 'fitotoxicidade -> PHYGEN');
ok(A.sugerirRatingType('Eficácia de controle') === 'CONTRO', 'controle -> CONTRO');
ok(A.sugerirRatingType('Nº de lagartas') === '', 'contagem sem regra clara fica em branco');
ok(A.sugerirUnidade('pct') === '%' && A.sugerirUnidade('contagem') === '' && A.sugerirUnidade('escala','nota') === '', 'unidade: % só onde é porcentagem');
ok(A.serialExcel('2024-01-01') === 45292 && A.serialExcel('2026-03-12') === 46093, 'data vira número de série do Excel, sem fuso');
const sv = A.separarValorUnidade('1,5 L/ha', 'mL/ha');
ok(sv.valor === 1.5 && sv.unidade === 'L/ha', 'dose "1,5 L/ha" separa valor e unidade');
ok(A.separarValorUnidade('200', 'mL/ha').unidade === 'mL/ha', 'dose sem unidade herda a do estudo');
ok(A.codigoAplicacao(0) === 'A' && A.codigoAplicacao(25) === 'Z' && A.codigoAplicacao(26) === 'AA', 'código de aplicação A…Z, AA');
ok(A.num('12,5') === 12.5 && A.num('') === null && A.num('x') === null && A.num(0) === 0, 'nota: vírgula aceita, vazio e texto não viram número, zero é zero');

console.log('\nNo app: estudo DBC randomizado');
const c = require('./state-harness.cjs').createContext();
const trats = [{id:'T1', produto:'Testemunha', testemunha:true}, {id:'T2', produto:'Fungicida X', concentracao:'250 g/L', dose:'0,5 L/ha', ingredienteAtivo:'Azoxistrobina'}, {id:'T3', produto:'Fungicida Y', dose:'300'}];
const s = c.normalizeStudy({ id:'E1', codigo:'24 SC 900', cultura:'Soja', alvoSci:'Phakopsora pachyrhizi', desenho:'dbc', tratamentos:trats, numRepeticoes:4,
  randomizado:true, doseUnidade:'mL/ha', aplicacoes:[{data:'2026-01-10', bbch:'R1', inicio:{hora:'08:00', clima:{temp:25, umidade:70, vento:4}}}], avaliacoes:[] });
const rz = c.ensureStudyRandomizacao(s);
/* Notas que dizem de onde vieram: tratamento*10 + repetição. Assim qualquer
   troca de linha aparece. A parcela T3 rep 2 fica sem nota. */
const notas = {};
rz.ordem.forEach(p => { if (!(p.tratId === 'T3' && p.rep === 2)) notas[p.tratId + 'R' + p.rep] = { 'Severidade (%)': String(Number(p.tratId.slice(1)) * 10 + p.rep).replace('.', ',') }; });
s.avaliacoes = [
  { id:'a2', data:'2026-02-01', variaveis:['Severidade (%)'], tipos:{'Severidade (%)':'pct'}, notas:notas, bbch:'R5.1' },
  { id:'a1', data:'2026-01-20', variaveis:['Fitotoxicidade', 'Planejada'], tipos:{}, notas:{ T1R1:{Fitotoxicidade:'0'}, T2R1:{Fitotoxicidade:'5'} } },
];
c.data = { Q1: { estudos:[s] } };
const ent = c._armEntrada('Q1', s, (nome, tipo) => ({ soja:'GLXMA', 'phakopsora pachyrhizi':'PHAKPA' })[String(nome).toLowerCase()] || null);
const res = A.montar(ent);
const aba = nome => res.abas.find(a => a.nome === nome).aoa;

const colar = aba('Colar no ARM');
ok(colar[0][0] === 'Plot' && colar[0][1] === 'Trt', 'a aba de colar começa com Plot e Trt');
ok(colar.length === 1 + 12, '12 parcelas (3 tratamentos × 4 repetições)');
ok(res.colunas === 2, 'duas colunas: fitotoxicidade (20/01) e severidade (01/02); a variável sem nota ficou de fora');
ok(/Fitotoxicidade/.test(colar[0][2]) && /Severidade/.test(colar[0][3]), 'colunas em ordem de data');
ok(res.avisos.some(a => /Planejada/.test(a)), 'a variável sem nota vira aviso, não coluna vazia');
/* Ordem do campo: os Plots da repetição 1 seguem a ordem do sorteio. */
const rep1 = rz.ordem.filter(p => p.rep === 1).map(p => p.tratNum);
const linhasRep1 = colar.slice(1).filter(l => Math.floor(l[0] / 100) === 1).sort((a, b) => a[0] - b[0]).map(l => l[1]);
ok(JSON.stringify(rep1) === JSON.stringify(linhasRep1), 'Plot 101, 102, 103 seguem a ordem do sorteio no campo');
let certos = 0, vazio = null;
colar.slice(1).forEach(l => {
  const rep = Math.floor(l[0] / 100), esperado = l[1] * 10 + rep;
  if (l[1] === 3 && rep === 2) vazio = l[3]; else if (l[3] === esperado) certos++;
});
ok(certos === 11, 'cada nota de severidade está na linha da sua parcela (tratamento e repetição)');
ok(vazio === null, 'parcela sem nota sai em branco, não zero');
const fito = colar.slice(1).filter(l => l[2] != null);
ok(fito.length === 2 && fito.some(l => l[1] === 1 && l[2] === 0 && Math.floor(l[0] / 100) === 1), 'nota zero continua zero');

const cab = aba('Cabeçalhos');
const linhaCab = rot => cab.find(l => l[0].indexOf(rot) === 0);
ok(linhaCab('Rating Type')[1] === 'PHYGEN' && linhaCab('Rating Type')[2] === 'PESSEV', 'Rating Type sugerido na mesma ordem das colunas');
ok(linhaCab('Rating Date')[2].v === A.serialExcel('2026-02-01') && linhaCab('Rating Date')[2].z === 'dd/mm/yyyy', 'data da avaliação como data do Excel');
ok(linhaCab('Pest Code')[1] == null && linhaCab('Pest Code')[2] === 'PHAKPA', 'código EPPO do alvo só na coluna que é sobre o alvo');
ok(linhaCab('Crop Code')[1] === 'GLXMA', 'código EPPO da cultura');
ok(linhaCab('Crop Stage')[2] === 'R5.1', 'BBCH / estádio da avaliação');

const tr = aba('Tratamentos');
ok(tr[1][1] === 'CHK' && tr[2][1] == null, 'testemunha marcada como CHK');
ok(tr[2][3] === 250 && tr[2][4] === 'g/L' && tr[2][5] === 0.5 && tr[2][6] === 'L/ha', 'concentração e dose separadas em valor e unidade');
ok(tr[3][5] === 300 && tr[3][6] === 'mL/ha', 'dose sem unidade usa a unidade do estudo');
const ap = aba('Aplicações');
ok(ap[1][0] === 'A' && ap[1][2] === 'R1' && ap[1][5] === 25 && ap[1][6] === 70, 'aplicação A com BBCH e clima');
const ens = aba('Ensaio');
ok(ens.find(l => l[0] === 'Experimental Design')[1] === 'Randomized Complete Block (RCB)', 'delineamento no nome do ARM');
const parc = aba('Parcelas');
ok(parc.length === 13 && parc.slice(1).every(l => typeof l[3] === 'string' && l[3].length), 'aba Parcelas leva o código de campo do Agracta');

console.log('\nNo app: quadrado latino e subdividida');
const t4 = [1, 2, 3, 4].map(i => ({ id:'T' + i, produto:'P' + i }));
const q = c.normalizeStudy({ id:'Q', desenho:'dql', tratamentos:t4, avaliacoes:[], aplicacoes:[] });
c.data.Q2 = { estudos:[q] };
const rq = A.montar(c._armEntrada('Q2', q, null));
const pq = rq.abas.find(a => a.nome === 'Parcelas').aoa;
ok(pq[0].indexOf('Coluna (quadrado latino)') >= 0 && pq.length === 17, 'quadrado latino 4×4: 16 parcelas com a coluna do quadrado');
ok(rq.abas.find(a => a.nome === 'Ensaio').aoa.find(l => l[0] === 'Experimental Design')[1] === 'Latin Square', 'delineamento Latin Square');
const sp = c.normalizeStudy({ id:'SP', desenho:'subdividida', numRepeticoes:3, fatoresSub:{a:'Cultivar', b:'Dose'},
  tratamentos:[['A1','B1'],['A1','B2'],['A2','B1'],['A2','B2']].map((x, i) => ({ id:'T' + (i + 1), produto:'P', nivelA:x[0], nivelB:x[1] })), avaliacoes:[], aplicacoes:[] });
c.data.Q3 = { estudos:[sp] };
const rs = A.montar(c._armEntrada('Q3', sp, null));
const ts = rs.abas.find(a => a.nome === 'Tratamentos').aoa;
ok(ts[0].indexOf('Cultivar') >= 0 && ts[0].indexOf('Dose') >= 0 && ts[1].indexOf('A1') >= 0, 'subdividida: tratamentos levam os níveis dos fatores');
ok(rs.abas.find(a => a.nome === 'Parcelas').aoa[0].indexOf('Parcela principal no bloco') >= 0, 'subdividida: aba Parcelas diz a parcela principal');
ok(rs.colunas === 0 && rs.avisos.some(a => /randomização/.test(a)), 'estudo sem nota: sai só a randomização, com aviso');

console.log('\nA planilha abre de volta');
c.XLSX = XLSX;
const wb = c._armWorkbook(res);
const buf = XLSX.write(wb, { type:'buffer', bookType:'xlsx' });
const wb2 = XLSX.read(buf, { type:'buffer' });
ok(['Leia-me', 'Colar no ARM', 'Cabeçalhos', 'Parcelas', 'Tratamentos', 'Aplicações', 'Ensaio'].every(x => wb2.SheetNames.indexOf(x) >= 0), 'as sete abas existem');
const ws = wb2.Sheets['Colar no ARM'];
ok(ws.A1.v === 'Plot' && typeof ws.A2.v === 'number' && ws.A2.v >= 101, 'Plot numérico no arquivo');
const d = XLSX.SSF.parse_date_code(wb2.Sheets['Cabeçalhos'].C2.v);
ok(d.y === 2026 && d.m === 2 && d.d === 1, 'a data volta como 01/02/2026');

console.log('\nLigado no app');
const idx = fs.readFileSync('index.html', 'utf8'), sw = fs.readFileSync('sw.js', 'utf8'), app = require('./_fonte_app.cjs')();
const vArm = (idx.match(/vendor\/arm-core\.js\?v=(\d+)/) || [])[1];
ok(vArm && new RegExp('vendor\\/arm-core\\.js\\?v=' + vArm + "'").test(sw), 'arm-core.js no index e no cache do service worker, na mesma versão');
ok(/onclick="downloadStudyARM\(/.test(app), 'botão "Baixar para o ARM" na janela de planilhas');

console.log('\n' + n + ' verificações ok');
