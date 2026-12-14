/* Estudo de campo com drone e costal no mesmo estudo (uso 13/12/2026).
 *
 * EST-2026-1500: 8 tratamentos, T1 testemunha sem aplicação, T2/T4/T6 de drone
 * a 10 L/ha e T3/T5/T7/T8 de costal CO2 a 150 L/ha. Quatro coisas estavam erradas:
 *   1. "Falta o volume de calda no protocolo": cada tratamento tinha o seu, mas
 *      sem volume geral a configuração era dada por incompleta e a aplicação
 *      saía sem memória de cálculo.
 *   2. A testemunha (sem dose, não pulverizada) aparecia com o selo "costal CO2".
 *   3. "Equipamento" vinha "Trator — sider", máquina que o estudo não usa.
 *   4. A ficha dizia "Protocolo · Conferido" e a revisão, logo abaixo,
 *      "Protocolo não foi aprovado no app".
 *
 * Rodar: node tests/test_drone_costal.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const app = fs.readFileSync('app.js', 'utf8');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; console.log('  ok    ' + m); }
function fatia(ini) {
  const i = app.indexOf(ini);
  assert.ok(i >= 0, 'não achei ' + ini);
  const j = app.indexOf('\nfunction ', i + ini.length);
  const k = app.indexOf('\n/*', i + ini.length);
  const fim = [j, k].filter(x => x > i).sort((a, b) => a - b)[0];
  return app.slice(i, fim);
}

const ctx = { window: {}, console };
ctx.window = ctx;
vm.createContext(ctx);
const fontes = [
  'var APLIC_METODOS=',
  'function aplicMetodosDe(',
  'function aplicMetodoValido(',
  'function aplicMetodoDoTexto(',
  'function studyMetodo(',
  'function tratMetodo(',
  'function studyMetodosVariam(',
  'function _tratSemAplicacao(',
  'function studyMetodosUsados(',
  'function calcConfigCompleta(',
  'function _calcVolumesPorTratamento(',
  'function _protocoloStatusCurto(',
];
let codigo = 'function isQuadraLab(q){ return q==="LAB"; }\n' +
  'function _calcNum(v){ var n=parseFloat(String(v==null?"":v).replace(",",".")); return isFinite(n)?n:0; }\n' +
  'function calcVolumeDoTratamento(t,d){ var v=_calcNum(t.volume); return v>0?{valor:v}:{valor:d}; }\n' +
  'var APLIC_METODOS_CURTO={};\n';
fontes.forEach(f => { codigo += fatia(f) + '\n'; });
vm.runInContext(codigo, ctx);

const estudo = {
  metodoPorTratamento: true, metodoAplicacao: 'tractor', protocolo: {},
  tratamentos: [
    { id: 'T1', produto: 'Testemunha', dose: '', testemunha: true, aplicacao: { metodo: 'co2' } },
    { id: 'T2', produto: 'Padrão', dose: '0,5', volume: '10', aplicacao: { metodo: 'drone' } },
    { id: 'T3', produto: 'Padrão', dose: '0,5', volume: '150', aplicacao: { metodo: 'co2' } },
    { id: 'T4', produto: 'AGX', dose: '1,0', volume: '10', aplicacao: { metodo: 'drone' } },
  ],
};

console.log('Testemunha sem dose não tem método');
ok(ctx._tratSemAplicacao(estudo.tratamentos[0]) === true, 'T1 testemunha sem dose não é pulverizada');
ok(ctx._tratSemAplicacao(estudo.tratamentos[1]) === false, 'T2 é pulverizado');
ok(ctx._tratSemAplicacao({ testemunha: true, dose: '0,5' }) === false, 'testemunha com dose (padrão) é pulverizada');
ok(/_tratSemAplicacao\(t\)\)\)\?tratMetodo\(study,qid,t\):null/.test(app), 'a lista "O que vai ser aplicado" não põe selo na testemunha');

console.log('Equipamento: os métodos realmente usados');
ok(ctx.studyMetodosUsados(estudo, 'QA1').join() === 'co2,drone', 'costal e drone, sem o trator padrão (veio ' + ctx.studyMetodosUsados(estudo, 'QA1').join() + ')');
ok(ctx.studyMetodosUsados({ tratamentos: estudo.tratamentos }, 'QA1').length === 0, 'sem métodos por tratamento a lista fica vazia');
ok(/_usados\.map\(function\(m\)\{ return APLIC_METODOS\[m\]; \}\)\.join\(' \+ '\)/.test(app), 'Equipamento vem "Costal pressurizado a CO₂ + Drone"');
const soDrone = { metodoPorTratamento: true, tratamentos: [estudo.tratamentos[0], estudo.tratamentos[1], estudo.tratamentos[3]] };
ok(ctx.studyMetodosVariam(soDrone, 'QA1') === false, 'testemunha "costal" não faz um estudo só de drone parecer misto');
ok(ctx.studyMetodosVariam(estudo, 'QA1') === true, 'drone e costal variam');

console.log('Volume por tratamento completa a configuração');
ok(ctx._calcVolumesPorTratamento(estudo, 0) === true, 'todos os pulverizados têm volume próprio');
const semVol = { tratamentos: [estudo.tratamentos[1], { id: 'T5', dose: '1', volume: '' }] };
ok(ctx._calcVolumesPorTratamento(semVol, 0) === false, 'um pulverizado sem volume: incompleto');
ok(ctx._calcVolumesPorTratamento(semVol, 150) === true, 'com volume do protocolo, completo');
ok(ctx.calcConfigCompleta({ parcelaComprimento: 5, parcelaLargura: 3, volumeCaldaLHa: 0, volumesPorTratamento: true }) === true, 'parcela + volumes por tratamento = completa');
ok(ctx.calcConfigCompleta({ parcelaComprimento: 5, parcelaLargura: 3, volumeCaldaLHa: 0 }) === false, 'sem volume nenhum continua incompleta');
ok(/volumesPorTratamento:\(typeof _calcVolumesPorTratamento==='function'\?_calcVolumesPorTratamento\(study, pv\)/.test(app), 'calcConfigDoEstudo declara os volumes por tratamento');
ok(/O drone deste estudo ainda não tem configuração de voo/.test(app) && /com a configuração de voo deste estudo/.test(app), 'a aplicação avisa da pendência do drone');

console.log('Protocolo: completo não é aprovado');
ok(ctx._protocoloStatusCurto({}) === 'Completo · não aprovado', 'sem aprovação');
ctx.ProtocoloVivoCore = { info: () => ({ aprovado: true, versao: 2 }) };
ok(ctx._protocoloStatusCurto({}) === 'Aprovado · v2', 'aprovado mostra a versão');
ok(!/:'Conferido'\};/.test(app), '"Conferido" saiu do cartão do protocolo');

console.log('Estatística e triagem forense em tempo real');
ok(/!\(c&&c\.sig===sig&&c\.manual\) && !estudoFinalizado\(study\)\)\{\n    _bioSolicitado\[key\]=sig; _bioSolicitadoGravar\(\);/.test(app), 'ficha de estudo em andamento pede o cálculo sozinha quando o dado muda');
ok(/else if\(_pedir\) _bioTempoRealPedir\(curV,curSid\);/.test(app), 'grade da avaliação pede a triagem completa sozinha');
ok(!/Executar triagem completa/.test(app), 'sem botão "Executar triagem completa"');

console.log('Cartão forense e protocolo no tema escuro');
const card = fatia('function _bioestatForenseCard(');
ok(/var\(--ag-'\+_k\+'-bg\)/.test(card) && !/#f7fbf8|#fff7f7|#fffdf3/.test(card), 'cartão da triagem forense usa as cores do tema (era branco fixo)');
ok(/pv-rascunho"><b>Não aprovado<\/b>/.test(app), 'seção Protocolo diz "Não aprovado", como o menu e a ficha');

console.log('Laboratório de mortalidade');
ok(/if\(x && isQuadraLab\(curV\) && x\.value\)\{ workingStudy\.dataInicio=x\.value; workingStudy\.numAplicacoes=1; \}/.test(app), 'bancada: o Dia do tratamento vira a data da aplicação (a ficha pedia avaliar antes de aplicar)');
ok(/if\(isQuadraLab\(qid\)\) _rotApl1='Tratamento'/.test(app), 'ficha da bancada diz "Tratamento", não "1ª aplicação"');
ok(/_bancadaP\?\(d\.datas\+' '\+_nP\(d\.datas,'leitura','leituras'\)\+\(d\.datas>1\?' · curva no tempo':''\)\)/.test(app), 'folha de gráficos da bancada sem "AACPD"');

ok(/_pTxt\(pf\(p\)\)\+\(p<\.05/.test(app) && /'log-rank '\+_pTxt\(pf\(lr\.p\)\)/.test(app), 'selo do cartão diz "p<0,001", não "p=<0,001"');

console.log('\n' + n + ' ok');
