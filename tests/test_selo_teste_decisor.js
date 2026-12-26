/* O selo e as planilhas mostram o p do teste que DECIDIU as letras.
 * Lista da estatística de 26/12/2026, itens 6 e 14. Rodar: node tests/test_selo_teste_decisor.js */
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const src=require('./_fonte_app.cjs')();
function pega(n){ let i=src.indexOf('function '+n+'('); assert.ok(i>=0,n); let k=src.indexOf('{',i),p=0; for(let j=k;j<src.length;j++){ if(src[j]==='{')p++; else if(src[j]==='}'&&--p===0) return src.slice(i,j+1); } }
const c={esc:s=>String(s),Math,Number,String,isFinite,RegExp};vm.createContext(c);
vm.runInContext(['_pTxt','_pNum','_bioestatTestes','_bioestatP','_bioestatPTexto','_bioestatFonte','_bioestatSubdivididaHtml'].map(pega).join('\n'),c);
const tab=p=>[{fonte:'F1',p},{fonte:'Residual',p:null}];

/* Kruskal-Wallis + Dunn: vale o p dos postos, nos dois sentidos */
let r={analise:{tabela_anova:tab(0.3405),kruskal:{H:13.07,p:0.01096}},comparacao_medias:{dunn:{letras:{}}}};
assert.equal(c._bioestatP(r),0.01096);
assert.equal(c._bioestatPTexto(r),'Kruskal-Wallis p=0,011');
r={analise:{tabela_anova:tab(0.028),kruskal:{p:0.121}},comparacao_medias:{controle:{metodo:'Dunn — controle / Holm'}}};
assert.equal(c._bioestatP(r),0.121);
/* Tukey: continua o F, mesmo com o Kruskal presente (equivalência) */
r={analise:{tabela_anova:tab(0.028),kruskal:{p:0.121}},comparacao_medias:{tukey:{}}};
assert.equal(c._bioestatP(r),0.028);
assert.equal(c._bioestatP({analise:{}}),null);
assert.equal(c._bioestatP(null),null);
/* Subdividida (dados oats do R): os três efeitos */
r={analise:{tabela_anova:[{fonte:'bloco',p:null},{fonte:'F1',p:0.272},{fonte:'Erro a'},{fonte:'F2',p:2.5e-12},{fonte:'F1:F2',p:0.932},{fonte:'Erro b'}],fatores_nomes:{F1:'Cultivar',F2:'N'}},
   comparacao_medias:{tukey:{},subdividida:{interacao_significativa:false,nota:'Compare os efeitos principais.',
     efeito_parcela:{ordem:['V1'],medias:{V1:104.5},letras:{V1:'a'}},efeito_subparcela:{ordem:['0,6'],medias:{'0,6':123.4},letras:{'0,6':'a'}}}}};
assert.equal(c._bioestatP(r),2.5e-12);
assert.equal(c._bioestatPTexto(r),'parcela p=0,272 · subparcela p<0,001 · interação p=0,932');
const h=c._bioestatSubdivididaHtml(r.comparacao_medias.subdividida,r.analise,x=>String(x),false);
assert.match(h,/Cultivar/);assert.match(h,/123\.4/);assert.match(h,/>a</);
assert.equal(c._bioestatSubdivididaHtml(null,{},String,false),'');

/* p com três casas; nada de "p=0" nem "p=0,1" para 0,0585 */
assert.equal(c._pNum(0.0585),'0,059');
assert.equal(c._pNum(0.03),'0,030');
assert.equal(c._pNum(0.0496),'0,0496');
assert.equal(c._pNum(0.0502),'0,0502');
assert.equal(c._pNum(0.05),'0,050');
assert.equal(c._pNum(0.0004),'<0,001');
assert.equal(c._pNum(null),'—');
assert.doesNotMatch(src,/_r1t\((be|st)\.p\)/,'p com uma casa voltou às planilhas');
/* nomes internos do motor não vão para a tela */
assert.equal(c._bioestatFonte('F1'),'Tratamento');
assert.equal(c._bioestatFonte('bloco'),'Bloco');
assert.equal(c._bioestatFonte('F1:F2',{F1:'Cultivar',F2:'N'}),'Cultivar × N');
assert.equal(c._bioestatFonte('Covariável (estande)'),'Covariável (estande)');
console.log('ok — selo e planilhas com o p do teste que decidiu');
