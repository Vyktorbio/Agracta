/* PAPÉIS DAS COLUNAS QUE O AGRACTA MANDA PARA A ESTATÍSTICA
 *
 * Uso da estatística completa a partir de um estudo de campo (Desfolha (%)):
 *  - a coluna "produto" virava um SEGUNDO fator ao lado de "tratamento"; a
 *    testemunha vem sem produto e a análise recusava ("Há resposta observada
 *    sem produto");
 *  - trocar de aba (Geral → Tempo → Geral) readivinhava os papéis: "Desfolha (%)"
 *    não casava com nenhum padrão e a resposta caía no "tempo" (7 em toda linha)
 *    — médias 7, DP 0; a Validação dizia "variância zero";
 *  - a tabela da ANOVA chamava o fator de "F1".
 * E o croqui: com o satélite indisponível, cada desenho recomeçava o download —
 * laço sem fim, folha presa em "carregando…", e a legenda dizia "imagem aérea"
 * sobre papel branco.
 *
 * Rodar: node tests/test_estatistica_papeis_agracta.js
 */
var fs = require('fs'), vm = require('vm');
var falhas = 0, passes = 0;
function ck(ok, nome){ if(ok){ passes++; console.log('  ok    ' + nome); } else { falhas++; console.log('  FALHA ' + nome); } }
function eq(a, b, nome){ ck(a === b, nome + (a === b ? '' : '  (veio ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b) + ')')); }
function pega(src, nome){
  var i = src.indexOf('function ' + nome + '('), p = 0, j = i, a = false;
  if(i < 0) throw new Error('não achei ' + nome);
  for(; j < src.length; j++){ if(src[j] === '{'){ p++; a = true; } else if(src[j] === '}' && --p === 0 && a){ j++; break; } }
  return src.slice(i, j);
}
var src = fs.readFileSync('estatistica/app.js', 'utf8');

function colunas(){
  return [
    {nome:'tratamento', valores:['T1','T1','T2','T2']},
    {nome:'bloco', valores:['1','2','1','2']},
    {nome:'Desfolha (%)', valores:['4.3','5.2','3.4','2.8']},
    {nome:'produto', valores:['','','Padrão','Padrão']},
    {nome:'estudo', valores:['E','E','E','E']},
    {nome:'data_avaliacao', valores:['02/12/2026','02/12/2026','02/12/2026','02/12/2026']},
    {nome:'tempo', valores:['7','7','7','7']}
  ];
}
function ctx(varSel, agResp){
  var c = { COLUNAS: colunas(), window: {__agractaResposta: agResp || ''},
    document: { getElementById: function(id){ return id === 'matriz-variavel' && varSel != null ? {value: varSel} : null; } } };
  vm.createContext(c);
  vm.runInContext(pega(src, 'ehNumerica') + pega(src, 'adivinharPapeis') + pega(src, 'adivinharPapeisValidacao'), c);
  return c;
}

console.log('\n1. Análise geral');
var c1 = ctx('Desfolha (%)', 'Desfolha (%)'), p1 = c1.adivinharPapeis();
eq(p1['Desfolha (%)'], 'resposta', 'a variável do estudo é a resposta');
eq(p1.tempo, 'ignorar', 'o tempo não é a resposta');
eq(p1.produto, 'ignorar', '"produto" ao lado de "tratamento" é descrição, não 2º fator');
eq(p1.tratamento, 'fator', 'tratamento continua fator');
var c2 = ctx(null, ''), p2 = c2.adivinharPapeis();
eq(p2['Desfolha (%)'], 'resposta', 'sem dica do Agracta, "desfolha" também é reconhecida como resposta');
var c3 = ctx(null, '');
c3.COLUNAS = c3.COLUNAS.map(function(c){ return c.nome === 'Desfolha (%)' ? {nome:'Leitura X', valores:c.valores} : c; });
var p3 = c3.adivinharPapeis();
eq(p3.tempo, 'ignorar', 'na falta de resposta reconhecida, o tempo não é escolhido');
eq(p3['Leitura X'], 'resposta', 'a resposta cai na coluna numérica que não é tempo nem data');

console.log('\n2. Validação');
var pv = ctx('Desfolha (%)', 'Desfolha (%)').adivinharPapeisValidacao();
eq(pv['Desfolha (%)'], 'resposta', 'a validação também analisa a variável do estudo');
ck(pv.tempo !== 'resposta', 'e não o tempo');

console.log('\n3. Tabela da ANOVA');
var ra = pega(src, 'renderAnova');
ck(/F\(\\d\+\)/.test(ra) && /ULTIMA_EXECUCAO/.test(ra), 'F1, F2… são trocados pelo nome do fator registrado na execução');

console.log('\n4. Croqui sem satélite');
var cq = fs.readFileSync('croqui.html', 'utf8');
var gs = pega(cq, 'garanteSat');
ck(/_satFalhou === chave\) return/.test(gs), 'falhou para a caixa: não baixa de novo a cada desenho');
ck(/navigator\.onLine === false/.test(gs), 'sem internet: avisa sem tentar');
ck(/addEventListener\("online"/.test(cq), 'a conexão voltando libera nova tentativa');
var tl = pega(cq, 'textoLegenda');
ck(/temFoto/.test(tl) && /!temFoto\) \? d\.croqui/.test(tl), 'sem foto de fundo a legenda diz croqui, não imagem aérea');
ck(/pNdviSem/.test(tl), 'NDVI sem cena: a legenda não afirma Sentinel-2');

console.log('\n' + passes + ' verificações, ' + falhas + ' falha(s).');
process.exit(falhas ? 1 : 0);
