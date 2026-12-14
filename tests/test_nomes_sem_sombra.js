/* NENHUM NOME DE TOPO DO app.js É FUNÇÃO E VARIÁVEL AO MESMO TEMPO.
 *
 * O app.js é um script clássico: tudo o que ele declara no topo vira global.
 * Quando o mesmo nome aparece como `function x(){}` e como `var x=...`, a
 * função é içada primeiro e a atribuição da variável a apaga assim que a linha
 * roda. Foi o que aconteceu com `_labPick`: era a marca de "tocar no mapa para
 * pôr o laboratório" (var, false) e também a função do seletor de estudo da
 * calculadora do laboratório. Depois de carregar, `_labPick` valia false e
 * trocar o estudo no seletor dava erro, sem nada acontecer na tela.
 *
 * A função do seletor passou a se chamar `_labEscolherEstudo`. Este teste
 * impede que outro nome caia na mesma armadilha, e também que uma função do
 * topo seja trocada depois por atribuição (os antigos overrides).
 *
 * Rodar: node tests/test_nomes_sem_sombra.js
 */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs'), vm=require('vm');
const src=require('./_fonte_app.cjs')();
const linhas=src.split('\n');

/* Funções declaradas no topo: começam na coluna zero. */
const funcoes=new Set();
for(const l of linhas){ const m=/^function\s+([A-Za-z_$][\w$]*)\s*\(/.exec(l); if(m) funcoes.add(m[1]); }

/* Variáveis declaradas no topo: linha que começa com `var `. Pega cada nome
   seguido de `=`, `,` ou `;` fora de parênteses e colchetes da mesma linha. */
const variaveis=new Map();
linhas.forEach((l,i)=>{
  if(!/^var\s/.test(l)) return;
  let prof=0, corpo='';
  for(const c of l.slice(4)){
    if('([{'.includes(c)) prof++;
    else if(')]}'.includes(c)) prof--;
    else if(prof===0) corpo+=c; else continue;
    if(prof===0 && ')]}'.includes(c)) corpo+=' ';
  }
  const re=/(?:^|,)\s*([A-Za-z_$][\w$]*)\s*(?==|,|;|$)/g; let m;
  while((m=re.exec(corpo))) if(!variaveis.has(m[1])) variaveis.set(m[1],i+1);
});

const sombra=[...funcoes].filter(n=>variaveis.has(n));
assert.deepEqual(sombra,[],'nomes que são função e variável no topo do app.js: '+sombra.join(', '));
/* E nenhuma função do topo é trocada depois por atribuição (`x=function(){}`
   numa linha do topo). Esse "override" fazia o arquivo ter duas versões da
   mesma coisa, e quem lia a de cima lia código que não rodava. Na 4.7.9 os
   quatro que restavam (cartão do estudo, alerta da quadra, carregar e
   desenhar o mapa) foram fundidos ou retirados. */
const trocadas=[];
linhas.forEach((l,i)=>{ const m=/^([A-Za-z_$][\w$]*)\s*=(?!=)/.exec(l); if(m&&funcoes.has(m[1])) trocadas.push(m[1]+' (linha '+(i+1)+')'); });
assert.deepEqual(trocadas,[],'funções do topo do app.js trocadas depois por atribuição: '+trocadas.join(', '));
assert.ok(!/^var _orig[A-Z]/m.test(src),'sem guardar a versão antiga para sobrescrever');
assert.ok(funcoes.size>1500,'achei as funções do app.js ('+funcoes.size+')');
assert.ok(variaveis.has('_labPick')&&variaveis.has('data'),'achei as variáveis do app.js');

/* E o seletor de estudo da calculadora do laboratório chama uma função de verdade. */
assert.match(src,/onchange="_labEscolherEstudo\(this\.value\)"/,'o seletor chama _labEscolherEstudo');
const ctx={_labSel:null,_labRenderShell(){ ctx.renders=(ctx.renders||0)+1; }};
vm.createContext(ctx);
vm.runInContext(linhas.find(l=>l.startsWith('var _labPend=null'))+'\n'+linhas.find(l=>l.startsWith('function _labEscolherEstudo(')),ctx);
assert.equal(typeof ctx._labEscolherEstudo,'function');
ctx._labEscolherEstudo('Q7|S2');
assert.deepEqual({...ctx._labSel},{qid:'Q7',sid:'S2'},'trocar o estudo no seletor muda o estudo da calculadora');
assert.equal(ctx.renders,1,'e redesenha a calculadora');

console.log('Nomes do topo do app.js sem sombra entre função e variável, nenhuma função sobrescrita; seletor de estudo do laboratório funciona OK.');
