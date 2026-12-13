/* Segundo uso exaustivo (09/12/2026) — laboratório.
 *
 *   #55 cartão do Potter dizia "calculando" sem nada calculando;
 *   #57 Probit abria sempre no exemplo do livro;
 *   #58 "1.000,0x" na solução-mãe e "0,1 ppm mg/L";
 *   #51 todo estudo nascia DBC, sem escolha de DIC;
 *   #53 via de exposição só pulverização;
 *   #62 cartão de laboratório dizia "parcelas" e "Cultura não informada".
 *
 * Rodar: node tests/test_uso2_laboratorio.js
 */
'use strict';
const assert = require('assert'), fs = require('fs');
const c = require('./state-harness.cjs').createContext();
let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ok   ' + msg); };

console.log('\n#55 "calculando" só quando calcula');
c._bioAutoCache['L|S'] = { status: 'idle', results: {} };
ok(/Iniciar cálculos estatísticos/.test(c._bioPendTxt('L', 'S')), 'parado: diz para tocar Iniciar cálculos');
c._bioAutoCache['L|S'].status = 'loading';
ok(/calculando/.test(c._bioPendTxt('L', 'S')), 'rodando: calculando');

console.log('\n#58 solução-mãe');
const src = fs.readFileSync('vendor/biocalc-lab-core.js', 'utf8');
ok(!/fmtVivo\(fator\)\+"x/.test(src) && /"× \(/.test(src), 'fator sai inteiro, com ×');

console.log('\n#51 delineamento');
const st = c.normalizeStudy({ id: 'S', codigo: 'X', desenho: 'dic', tratamentos: [], avaliacoes: [], aplicacoes: [] });
ok(st.desenho === 'dic', 'DIC sobrevive à normalização');
ok(c.normalizeStudy({ id: 'S2', desenho: 'qualquer' }).desenho === 'dbc', 'valor estranho vira DBC, como antes');
const est = fs.readFileSync('estatistica/app.js', 'utf8');
ok(/payload\.delineamento === 'dic'\) delete papeis\.bloco/.test(est), 'motor tira o bloco no DIC');
ok(/delineamento:\(study\.desenho==='dic'\?'dic':'dbc'\)/.test(fs.readFileSync('app.js', 'utf8')), 'app manda o delineamento ao motor');
ok(/if\(isQuadraLab\(curV\)\)\{ if\(workingStudy\.desenho!=='dic'\) workingStudy\.desenho='dbc';/.test(fs.readFileSync('app.js', 'utf8')), 'na bancada o DIC escolhido não volta a DBC ao adicionar tratamento');

console.log('\n#53 via de exposição');
const BC = require('../vendor/bioensaio-core.js');
const P = BC.protocolo({ bioensaio: { potter: { via: 'ingestao' } } }, 'potter');
ok(P.via === 'ingestao', 'ingestão gravada');
ok(BC.protocolo({ bioensaio: { potter: { via: 'xyz' } } }, 'potter').via === 'pulverizacao', 'via desconhecida volta para pulverização');

console.log('\n#57 Probit com os dados do estudo');
c.data = { Lab: { tipo: 'lab', labTipo: 'Entomologia', estudos: [] } };
c.bioensaioDados = () => ({ metodo: 'potter', serie: { unidade: 'ppm' }, leituras: [{ rotulo: '72 HAT', parcelas: [
  { tratId: 'T1', n: 1, N: 10 }, { tratId: 'T1', n: 0, N: 10 }, { tratId: 'T2', n: 4, N: 10 }, { tratId: 'T2', n: 5, N: 10 }, { tratId: 'T3', n: 9, N: 10 }] }],
  tratamentos: [{ id: 'T1', testemunha: true, nome: 'Testemunha' }, { id: 'T2', dose: 0.5, nome: 'AGX' }, { id: 'T3', dose: 2, nome: 'AGX' }] });
const txt = c._probitTextoDoEstudo('Lab', { codigo: 'EST-1' });
ok(/^=EST-1 · 72 HAT \(ppm\)\n\*AGX\n0 20 1\n0,5 20 9\n2 10 9$/.test(txt), 'formato PoloPlus: dose, testados, mortos (somando repetições)');
c.bioensaioDados = () => ({ metodo: 'potter', serie: null, leituras: [{ rotulo: '96 HAT', parcelas: [
  { tratId: 'T1', n: 0, N: 10 }, { tratId: 'T2', n: 3, N: 10 }, { tratId: 'T3', n: 8, N: 10 }, { tratId: 'T4', n: 10, N: 10 }, { tratId: 'T5', n: 4, N: 10 }] }],
  tratamentos: [{ id: 'T1', testemunha: true, nome: 'Testemunha' }, { id: 'T2', dose: 1, nome: 'AGX' }, { id: 'T3', dose: 10, nome: 'AGX' },
    { id: 'T4', dose: 50, nome: 'Padrão' }, { id: 'T5', dose: 100, nome: 'Produto B' }] });
const mix = c._probitTextoDoEstudo('Lab', { codigo: 'EST-2', doseModo: 'ppm' });
ok(mix === '=EST-2 · 96 HAT (ppm)\n*AGX\n0 10 0\n1 10 3\n10 10 8', 'produto de dose única não entra na curva de outro produto');

console.log('\n#62 cartão de laboratório');
const ig = fs.readFileSync('integracoes.js', 'utf8');
ok(/lab\?\(s\.tipoEstudo==='Fungo in vitro'\?'placas':'potes'\):'parcelas'/.test(ig) && /Fila de amostras/.test(ig), 'potes (placas no in vitro) e fila de amostras');

console.log('\nUso 12: fim de estudo, IOBC, nematologia, importação');
const A = fs.readFileSync('app.js', 'utf8');
ok(/_fInv&&t\.id!==test\?'<span[^>]*>repetir<\/span>'/.test(A), 'IOBC não classifica leitura com testemunha acima do limite');
ok(/Sem ranking: a testemunha passou do limite/.test(A) && /studyChartsHtml\(study,qid\)/.test(A), 'ranking não usa leitura inválida');
ok(/String\(a\.origem\|\|''\)\.trim\(\)===origem/.test(A), 'fila de nematologia: mesmo DAA em outra origem não é duplicata');
ok(/function _nemRenderDepois\(\)\{ setTimeout\(_nemRender,0\); \}/.test(A), 'fila redesenha fora do blur');
ok(/function _avTipoLeitura\(tipo\)/.test(A) && /onchange="_avTipoLeitura\(this\.value\)"/.test(A), 'leitura de colheita troca as colunas herdadas');
ok(/else if\(a\.tipo==='numero'\) presets=\[\];/.test(A), 'medida livre sem atalhos de %');
ok(/cols\.nome!=null && cols\.nome!==cols\.produto && \/\^\\d\+\$\/\.test\(v1\)/.test(A), 'importação: nº puro na coluna Tratamentos com produto noutra coluna');
console.log('\nUso 13: guardas de dados assinados, integridade, desvio, recuperação');
ok(/Este desvio já está registrado com a mesma data\./.test(A), 'desvio repetido (mesma descrição e data) é recusado');
ok(/a randomização agora mudaria o croqui/.test(A), 'randomização não liga nem desliga com execução');
ok(/a assinatura não confere/.test(A) && /AssinaturaCore\.conteudoAvaliacao\(a\)/.test(A), 'integridade confere a assinatura das avaliações');
ok(/em repetição acima das .{0,12} do estudo — fora de todas as contas/.test(A), 'integridade acusa parcela acima das R');
ok(/codigo:\(study&&\(study\.codigo\|\|study\.nome\)\)\|\|''/.test(A), 'recuperação de avaliações grava o código do estudo');
ok(/function _notasFinalizacao\(/.test(A), 'notas da finalização agrupadas');
ok(/function leituraInvalida\(/.test(fs.readFileSync('estudo-pagina.js', 'utf8')), 'dossiê marca leitura inválida');
console.log('\nLaboratório com Entomologia e Fitopatologia juntas');
c.data = c.data || {};
const LM = c.data;
LM.LX = { tipo: 'lab', labTipo: 'Fitopatologia', estudos: [{ id: 'a', codigo: 'F1' }] };
ok(c.quadraLabTipos('LX').join() === 'Fitopatologia', 'lab de uma área só, como antes');
c._touchQGEO = () => {}; c.saveQGEO = () => {}; c.save = () => {};
ok(c.setQuadraLabTipo('LX', c.LAB_MISTO) === true, 'vira misto');
ok(c.quadraLabTipos('LX').join() === 'Entomologia,Fitopatologia' && LM.LX.labTipo === 'Fitopatologia', 'guarda as duas; a de antes segue primeira');
ok(LM.LX.estudos[0].labArea === 'Fitopatologia', 'estudo que já existia fica marcado na área de antes');
ok(c.estudoLabTipo('LX', { labArea: 'Entomologia' }) === 'Entomologia' && c.estudoLabTipo('LX', {}) === 'Fitopatologia', 'cada estudo usa a sua área; sem área, a primeira');
c.alert = () => {};
ok(c.setQuadraLabTipo('LX', 'Entomologia') === false && c.quadraLabTipos('LX').length === 2, 'não sai do misto com estudo da outra área');
LM.LN = { tipo: 'lab', labTipo: 'Nematologia', estudos: [{ id: 'n', codigo: 'N1' }] };
ok(c.setQuadraLabTipo('LN', c.LAB_MISTO) === false, 'nematologia com estudos não vira misto');
c.TIPOS_POR_LAB = c.TIPOS_POR_LAB || { Entomologia: ['Mortalidade', 'Folha destacada'], Fitopatologia: ['Fungo in vitro', 'Folha destacada'] };
ok(c.estudoLabTipo('LX', { tipoEstudo: 'Fungo in vitro' }) === 'Fitopatologia' && c.estudoLabTipo('LX', { tipoEstudo: 'Folha destacada' }) === 'Fitopatologia', 'sem área: tipo exclusivo decide; tipo das duas fica na primeira');
LM.LX.labTipo = 'Entomologia';
ok(c.estudoLabTipo('LX', { tipoEstudo: 'Fungo in vitro' }) === 'Fitopatologia', 'importado como Fungo in vitro num lab que começa em Entomologia');
LM.LX.labTipo = 'Fitopatologia';
ok(/estudoLabTipo\(curV,s\), _tipos=/.test(A) && /function seTrocarLabArea\(/.test(A), 'formulário oferece os tipos da área escolhida');
console.log('\nPlaca in vitro e aplicação de bancada');
ok(/var _placaVitro=isQuadraLab\(curV\) && s\.tipoEstudo==='Fungo in vitro';/.test(A) && /Concentração no meio de cultura \(ppm\)\./.test(A), 'placa: dose sempre em ppm, sem "dose de campo"');
ok(/'Bancada · '\+nparcelas\+' '\+_ueNome\(study,qid,true\)/.test(A), 'planejamento conta placas, não potes');
ok(/study\.tipoEstudo==='Fungo in vitro'\?'meio ':'pote '/.test(A), 'preparo: volume de meio na placa');
ok(/if\(_bmH==='placa'\) linha\.push\('meio envenenado'\); else if\(_bmH==='potter'\) linha\.push\('Torre de Potter'\);/.test(A), 'aplicação da placa não diz Torre de Potter');
ok(/if\(_bmC==='potter'\) h\+='<div class="se-row">'\+campo\(APL_COND_CAMPOS\[8\]\)/.test(A), 'pressão e depósito só na Torre de Potter');
ok(/if\(_labAp\)\{ var _elW=/.test(A) && /if\(isQuadraLab\(curV\)\) ci=null;/.test(A), 'bancada: temperatura e UR não vêm da estação lá fora');
ok(/estudoLabTipo\(curV,study\)==='Fitopatologia'\)\?\['Incidência','Severidade','Eficácia','Outro'\]/.test(A), 'fitopatologia sem "População de insetos"');
ok(/var _tLbl=function\(t\)\{ if\(!_keysDose\) return String\(t\);/.test(A), 'curva de dose: tratamento em número brasileiro');
console.log('\nBusca e relatório do laboratório');
ok(/var _labHit=false; try\{ _labHit=!!\(q&&isQuadraLab\(qid\)&&normStr\(quadraLabRotulo\(qid\)\)/.test(A) && /s\.tipoEstudo,_area,s\.alvo/.test(A), 'busca acha a área do lab e dos estudos');
const RC = fs.readFileSync('vendor/relatorio-core.js', 'utf8');
ok(/lab\?\['Área do laboratório',s\.labTipo\]:\['Cultura',s\.cultura\]/.test(RC) && /\[lab\?'Laboratório':'Quadra',s\.quadra\]/.test(RC), 'relatório de laboratório sem "Cultura" e "Quadra"');
ok(/if\(bm==='placa'\) return 'Meio envenenado';/.test(ig), 'método do tratamento na bancada: meio envenenado, Potter, grânulos');
console.log('\nPlaca: dose brasileira e inibição igual à da bancada');
ok(c.doseTextoDe({}, '0.1') === '0,1', 'sem unidade: número com vírgula');
ok(/function _doseVirgula\(s\)/.test(A) && /doseTexto:\(typeof _doseVirgula==='function'\?_doseVirgula\(t\.dose\|\|''\)/.test(A), 'painel da placa recebe a dose com vírgula');
if (c.BioensaioCore || (c.window && c.window.BioensaioCore)) {
  const stP = { tipoEstudo: 'Fungo in vitro', tratamentos: [{ id: 'T1' }, { id: 'T2' }], avaliacoes: [] };
  const avP = { id: 'a', variaveis: ['Diâmetro da colônia (mm)'], tipos: { 'Diâmetro da colônia (mm)': 'numero' }, varcfg: {} };
  const met = c._avMetodoEficacia(stP, avP, 'Diâmetro da colônia (mm)');
  ok(met.metodo === 'inibicao', 'diâmetro da colônia: inibição, não "diferença sobre a testemunha"');
  ok(Math.abs(c._avEficacia(stP, avP, 'Diâmetro da colônia (mm)', 'T2', 30.875, 27, met) - 15) < 0.1, 'inibição sobre o crescimento (Ø − disco): 15%, igual ao painel');
} else ok(/metodo:'inibicao'/.test(A), 'diâmetro da colônia: inibição');
const EP = fs.readFileSync('estudo-pagina.js', 'utf8');
ok(/r\.eficacia==='inibicao'\?\(ref\.media-\(r\.discoMm\|\|0\)>0/.test(EP) && /' · Inibição '/.test(EP), 'dossiê: inibição com o disco descontado');
ok(/'As mesmas placas na posição da bancada\.'/.test(EP) && /'Placas':'Potes'/.test(EP) && /'Volume de meio':'Volume do pote'/.test(EP), 'dossiê fala de placas e meio');
ok(/quadraLabTipo\(qid\)==='Nematologia'\) return;/.test(A) && /'Volume de meio \(mL\)':'Volume do pote \(mL\)';/.test(A), 'calc lab: sem nematologia, volume de meio na placa');
ok(/Condição inicial '\+\(_ueNome\(study,qid\)==='parcela'/.test(A) && /sala fora da temperatura/.test(A) && /'os mesmos potes'/.test(A), 'bancada: D0, desvio e leitura dupla falam de potes e placas');
ok(/box\.style\.display=_semVar\?'none':'';/.test(A), 'avaliação sem variável não mostra triagem "em dia"');
ok(/if\(_labT==='Nematologia' && !\(\(d\.estudos\|\|\[\]\)\.length\)\) h\+=nemPainel\(id\);/.test(A) && /if\(_nem && _tt\)\{ var _pc=/.test(A), 'nematologia: uma lista de estudos, barra no cartão');
ok(/\('Avaliação'\+\(e\.ev\.idx\?' '\+e\.ev\.idx:''\)/.test(A), 'agenda: cartão de avaliação com o número');
ok(/if\(pts\.length>=2 && !\(_placaVar && v===_placaVar\)\)/.test(A), 'placa: sem segunda curva do diâmetro em Gráficos');
ok(/Calcula a análise e a triagem forense com os dados lançados até agora\./.test(A) && !/<p>Roda junto com os cálculos estatísticos\.<\/p>/.test(A), 'análise: uma linha de dica, sem seção de triagem vazia');
console.log('\nGráficos só com leitura lançada');
{
  const stG = { id: 'G', tipoEstudo: 'Fungo in vivo', tratamentos: [{ id: 'T1', produto: 'Testemunha' }, { id: 'T2', produto: 'A' }], testemunha: 'T1',
    avaliacoes: [{ id: 'a1', data: '2026-12-08', variaveis: ['Severidade'] }, { id: 'a2', data: '2026-12-15', variaveis: ['Severidade'] }] };
  const means = { a1: { T1: { Severidade: 20 }, T2: { Severidade: 6 } }, a2: {} };
  const old = c._avMeans; c._avMeans = (s, a) => means[a.id] || {};
  try {
    const H = c.studyChartsHtml(stG, null);
    ok(/ranking em 08\/12\/2026/.test(H) && !/15\/12\/2026/.test(H), 'ranking na última leitura com valor, não na avaliação vazia');
    ok(c.studyAudpcHtml(stG) === '', 'AUDPC some com uma data só de valor');
  } finally { c._avMeans = old; }
}
console.log('\n' + n + ' verificações ok');
