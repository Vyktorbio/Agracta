/* AGRACTA — FENOLOGIA NA TELA E IDENTIFICAÇÃO DO ENSAIO
 *
 * Tirado do app.js na versão 502, sem mudar o corpo de nenhuma função.
 * As escalas BBCH em si moram em vendor/bbch-core.js; aqui mora a ponte
 * que depende do aparelho: a lista de estádios da quadra (laboratório ou
 * campo), de onde vem a escala, o aviso para as telas, o rótulo de um
 * estádio gravado, e a cultura, a variedade e o plantio efetivos do
 * ensaio (a quadra é só o padrão).
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho.
 */

/* ============ ESCALAS BBCH POR CULTURA ============
  Fontes:
  - Soja: Munger et al. 1998 (BBCH) + Fehr & Caviness 1977 (V/R)
  - Algodão: Munger et al. 1998
  - Café: Arcila-Pulgarín et al. 2002
  - Milho: Weber & Bleiholder 1990; Lancashire et al. 1991
  - Feijão/Tomate/Cana/outros: Monografia BBCH geral (Hack et al. 1992; Meier 2001)
*/

/* ===== FENOLOGIA — PONTE PARA O MOTOR ======================================
   As escalas BBCH moraram aqui dentro por muito tempo, e cresceram: são 28
   escalas, 120 culturas e 654 estádios. Isso é CONTEÚDO, não interface, e
   conteúdo que não se consegue testar fora do navegador é conteúdo que ninguém
   confere. Mudaram de endereço para vendor/bbch-core.js — nenhum estádio foi
   alterado na mudança.

   O que ficou aqui é o que depende do aparelho: saber se a quadra é de
   laboratório e pintar o aviso na tela. Estas funções continuam existindo com
   os mesmos nomes porque a interface inteira as chama assim. ================= */
function _nucleoBBCH(){
  return (typeof window!=='undefined' && window.BBCHCore) ? window.BBCHCore
       : (typeof BBCHCore!=='undefined' ? BBCHCore : null);
}
/* §7-bis. O BBCH estava guardado POR ACIDENTE: só não aparecia no laboratório
   porque a lista vinha vazia sem cultura. Uma quadra convertida de campo que
   tivesse mantido data[qid].cultura voltava a mostrar fenologia de planta num
   ensaio de placa. Guarda acidental é guarda que volta a falhar quando o dado
   reaparece — então a pergunta é explícita: existe planta aqui? */
function bbchListDaQuadra(qid, cultura){
  if(typeof isQuadraLab==='function' && isQuadraLab(qid)) return null;
  return getBBCHList(cultura);
}
function getBBCHList(cultura){
  var N=_nucleoBBCH(); return N?N.listaDe(cultura):null;
}
/* De onde vem a escala desta cultura, e em que NÍVEL: própria, do grupo que a
   norma define, ou a escala geral da BBCH. O nível é o que a tela mostra e o
   que a folha precisa saber para não apresentar uma coisa como se fosse outra. */
function getBBCHOrigem(cultura){
  var N=_nucleoBBCH(); return N?N.origemDe(cultura):null;
}
/* Aviso para as telas que oferecem o seletor. Escala própria não gera aviso:
   nada a dizer é melhor que um aviso que se aprende a ignorar. */
function bbchAvisoHtml(cultura){
  var o=getBBCHOrigem(cultura);
  if(!o || o.propria) return '';
  var cor = (o.nivel==='geral') ? ['#2a210c','#6b531b','#ffd98a'] : ['#101c26','#2b4c66','#a9d3f0'];
  return '<div style="margin:-4px 0 8px;padding:8px 10px;border-radius:9px;font-size:11px;line-height:1.5;'+
    'background:'+cor[0]+';border:1px solid '+cor[1]+';color:'+cor[2]+'">'+
    (o.nivel==='geral'?'⚠ ':'ℹ ')+'<b>'+esc(cultura)+':</b> '+esc(o.rotulo)+'. '+esc(o.nota)+'</div>';
}
function getBBCHInfo(cultura,code){
  var N=_nucleoBBCH(); return N?N.infoDe(cultura,code):null;
}

/* Como um estádio GRAVADO se apresenta hoje. Existe porque a limpeza do mapa
   deixou registros órfãos: um ensaio de eucalipto que gravou "89" o fez quando o
   app servia a escala do citros. O código continua guardado — apagá-lo seria
   reescrever o passado — mas ele não pode mais aparecer como se fosse
   interpretável. Sem escala, a tela diz que não há escala; com escala emprestada,
   diz de quem é a fase. Silêncio aqui viraria "BBCH 89" sozinho, que o leitor
   completa sozinho e erra. */
function bbchRotulo(cultura, code){
  if(!code) return '';
  var o=(typeof getBBCHOrigem==='function')?getBBCHOrigem(cultura):null;
  if(!o) return 'BBCH '+code+' · sem escala para '+(cultura||'esta cultura');
  var info=getBBCHInfo(cultura,code);
  if(!info) return 'BBCH '+code+' · fora da escala de '+(cultura||'esta cultura');
  /* O sufixo só entra na ESCALA GERAL, onde os rótulos são genéricos e o leitor
     precisa saber disso para não ler "Floração" como fenologia daquela espécie.
     No grupo ele não entra: a escala do grupo É a escala daquela cultura segundo
     a norma, e repetir isso em todo registro vira ruído que se aprende a pular. */
  return 'BBCH '+code+' · '+info.fase+(o.nivel==='geral'?' (escala geral)':'');
}

/* Identificação efetiva do ensaio. A quadra é somente o padrão geográfico;
   quando o estudo declara outra cultura/variedade/plantio, é esse contexto que
   deve aparecer no painel, no BBCH, nas planilhas e nas figuras. Centralizar a
   regra evita o erro perigoso de cadastrar soja numa quadra de café e continuar
   recebendo a escala fenológica do café durante aplicação e avaliação. */
function studyCultura(study,q){
  return String((study&&study.cultura)||'').trim() || String((q&&q.cultura)||'').trim();
}
function studyVariedade(study,q){
  return String((study&&study.variedade)||'').trim() || String((q&&q.cultivar)||'').trim();
}
function _plantioISO(v){ v=String(v==null?'':v).trim(); if(!v) return ''; var i=''; try{ i=_impDateISO(v); }catch(e){} return i||v; }
function studyPlantio(study,q){
  /* O plantio era texto livre "dd/mm/aaaa" e era gravado assim. Quem compara
     datas (forense: "aplicação antes do plantio") comparava esse texto com ISO e
     acusava TODAS as aplicações. Sai sempre em ISO; o que não é data sai como está. */
  var r=String((study&&study.plantio)||'').trim() || String((q&&q.plantio)||'').trim();
  return _plantioISO(r);
}
