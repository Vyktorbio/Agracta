/* A estatística que o motor calculou e a tela não mostrava.
 *
 * O QUE ESTE TESTE PROTEGE
 *
 * O cartão de resumo (`_bioestatResumoCard`) lia meia dúzia de chaves do
 * relatório do motor e descartava o resto — em silêncio, que é o modo caro de
 * errar: quem olha a tela não tem como saber que existia mais.
 *
 *   1. DOSE-RESPOSTA. `decide.py` roteia série de doses para probit/logit e
 *      devolve CL50/CL90 com intervalo de Fieller, inclinação, aderência e
 *      razão de potência. Essa rota NÃO devolve descritiva nem normalidade —
 *      então o cartão renderizava uma tabela de médias VAZIA e, pior, dois ✗
 *      vermelhos de pressuposto, porque `undefined` caía no mesmo ramo de
 *      "reprovado". Afirmar que o pressuposto falhou num teste que nunca
 *      rodou desqualifica um resultado que estava certo.
 *   2. DECISÃO e AVISOS. O motor escreve por que escolheu aquele teste e o que
 *      teve de contornar. Isso saía só na planilha — e é justamente o que se
 *      precisa para defender o número numa auditoria.
 *   3. COMPARAÇÃO CONTRA CONTROLE. Com comparação contra testemunha o
 *      relatório traz apenas `comparacao_medias.controle`; a chave não estava
 *      na lista lida, então Dunnett rodava e sumia.
 *
 * Rodar: node tests/test_estatistica_render.js
 */
var fs=require('fs'),vm=require('vm');
var src=require('./_fonte_app.cjs')();

function pega(nome){
  var i=src.indexOf('function '+nome+'(');
  if(i<0) throw new Error('não achei a função '+nome+' em app.js');
  var j=i,d=0,viu=false;
  for(;j<src.length;j++){
    if(src[j]==='{'){d++;viu=true;}
    else if(src[j]==='}'){d--;if(viu&&d===0){j++;break;}}
  }
  return src.slice(i,j);
}
var falhas=0,passou=0;
function ck(ok,n){ if(ok){passou++;console.log('  ok    '+n);}else{falhas++;console.log('  FALHA '+n);} }

var ctx={ String:String, Number:Number, Math:Math, isFinite:isFinite, JSON:JSON,
          parseFloat:parseFloat, parseInt:parseInt, Object:Object, isNaN:isNaN,
          Date:Date, isoToBR:function(x){return x;} };
ctx.window=ctx; ctx.self=ctx;
vm.createContext(ctx);
['esc','_bioestatTestes','_bioestatPTexto','_pNum','_bioestatFonte','_bioestatSubdivididaHtml','_bioestatP','_bioestatRotuloDose','_bioestatDoseHtml','_bioestatCurvaContinuaHtml','_bioestatDecisaoHtml','_pTxt','_cvClassePG','_bioestatResumoCard',
 'studyTestemunha','_bioestatTestemunhaBase']
  .forEach(function(n){ vm.runInContext(pega(n),ctx); });

var job={variavel:'Mortalidade',date:'2026-09-09',jobKey:'av1|Mortalidade'};

/* ---------------------------------------------- 1. curva única de dose ---- */
console.log('\nDose-resposta de curva única');
var relDose={ok:true,
  decisao:'Resposta BINOMIAL com preditor de DOSE (4 níveis). Escolhida análise de DOSE-RESPOSTA.',
  avisos:['Mortalidade natural corrigida por Abbott.'],
  analise:{tipo_analise:'Dose-resposta (regressão probit)',link:'probit',escala_dose:'log10',
    slope:2.145,slope_se:0.312,qui_quadrado:1.84,gl:2,p_qui_quadrado:0.398,
    heterogeneo:false,abbott_aplicado:true,
    doses_letais:[{p:0.5,dose:12.34,ic_inf:9.8,ic_sup:15.6},
                  {p:0.9,dose:48.2,ic_inf:null,ic_sup:null}]}};
var c1=ctx._bioestatResumoCard(job,relDose,'Q1','s1');
ck(/CL50/.test(c1),'a CL50 aparece na tela');
ck(/12,34/.test(c1),'a estimativa da CL50 aparece');
ck(/9,8 – 15,6/.test(c1),'o intervalo de Fieller aparece');
ck(/CL90/.test(c1)&&/não estimável/.test(c1),'CL90 sem IC diz que não é estimável, não fica em branco');
ck(/inclinação 2,145/.test(c1)&&/±0,312/.test(c1),'inclinação e erro-padrão aparecem');
ck(/aderência por repetição χ²\(2\)/.test(c1),'o qui-quadrado de aderência aparece');
ck(/Abbott/.test(c1),'a correção de Abbott fica registrada na tela');
ck(!/Pressupostos:/.test(c1),'não inventa pressuposto reprovado onde nenhum teste rodou');
ck(!/<tbody><\/tbody>/.test(c1),'não sobra tabela de médias vazia');
ck(/Como esta análise foi decidida/.test(c1),'o log de decisão está na tela');
ck(/DOSE-RESPOSTA/.test(c1),'o texto da decisão do motor está na tela');
ck(/Abbott\./.test(c1),'os avisos do motor estão na tela');
ck(/_bioestatBaixarJson/.test(c1),'oferece o relatório completo em JSON');
ck(!/_bioestatBaixarJson/.test(ctx._bioestatResumoCard(job,relDose)),'sem estudo identificado, não oferece o JSON');

/* --------------------------------------------------- 2. várias curvas ---- */
console.log('\nDose-resposta com comparação de curvas');
var relMulti={ok:true,analise:{tipo_analise:'Dose-resposta (múltiplas curvas)',
  curvas:[{grupo:'Produto A',link:'logit',slope:1.9,doses_letais:[{p:0.5,dose:8,ic_inf:6,ic_sup:11}]},
          {grupo:'Produto B',link:'logit',slope:2.1,doses_letais:[{p:0.5,dose:24,ic_inf:19,ic_sup:31}]}],
  comparacao:{unidade:'g/ha',referencia:'Produto A',
    paralelismo:{qui2:0.42,gl:1,p:0.517,paralelo:true},
    diferenca_potencia:{qui2:18.3,gl:1,p:0.00002,difere:true},
    razoes:[{grupo:'Produto A',lc50:8,rr:1,ic_inf:1,ic_sup:1,referencia:true,significativo:false},
            {grupo:'Produto B',lc50:24,rr:3,ic_inf:2.1,ic_sup:4.3,referencia:false,significativo:true}]}}};
var c2=ctx._bioestatResumoCard(job,relMulti,'Q1','s1');
ck(/Produto A/.test(c2)&&/Produto B/.test(c2),'as duas curvas aparecem');
ck(/g\/ha/.test(c2),'a unidade da dose acompanha a estimativa');
ck(/paralelismo/.test(c2),'o teste de paralelismo aparece');
ck(/Razão de potência/.test(c2)&&/3×/.test(c2),'a razão de potência aparece');
ck(/referência Produto A/.test(c2),'a curva de referência fica declarada');

/* ------------------------------------------------ 3. contra o controle ---- */
console.log('\nComparação contra a testemunha');
var relCtl={ok:true,decisao:'ANOVA em blocos; comparação contra o controle.',
  descritiva:[{tratamento:'Test.',media:40,dp:5,n:4},{tratamento:'T2',media:12,dp:3,n:4}],
  analise:{tipo_analise:'ANOVA em blocos',mse:9,tabela_anova:[{fonte:'Tratamento',gl:1,sq:1568,qm:1568,F:174,p:0.0001}],
    normalidade:{teste:'Shapiro-Wilk',p:0.31,normal:true},
    homogeneidade:{teste:'Levene',p:0.62,homogenea:true}},
  comparacao_medias:{controle:{metodo:'Dunnett — vs. controle',ajustadas:true,
    medias:{'Test.':40,T2:12},erros_padrao:{'Test.':1.5,T2:1.5},
    letras:{'Test.':'a',T2:'b'},ordem:['Test.','T2']}}};
var c3=ctx._bioestatResumoCard(job,relCtl,'Q1','s1');
ck(/Dunnett/.test(c3),'o método contra o controle aparece (antes sumia)');
ck(/>b</.test(c3),'as letras do teste contra o controle chegam à tabela');
ck(/Shapiro-Wilk/.test(c3)&&/Levene/.test(c3),'os pressupostos testados continuam na tela');
ck(/Tabela ANOVA/.test(c3),'a tabela ANOVA continua disponível');
ck(/CV residual/.test(c3),'o CV residual continua na tela');
ck(/CV residual [\d,]+% \((baixo|médio|alto|muito alto)\)/.test(c3) && /Pimentel-Gomes \(2009\)/.test(c3),'e vem classificado por Pimentel-Gomes (2009)');

/* ---------------------- 3b. Robertson et al. (2007) e a curva contínua ---- */
console.log('\nResposta natural estimada, g de Fieller, RR90 e curva contínua');
var relNat={ok:true,analise:{tipo_analise:'Dose-resposta (regressão probit)',link:'probit',slope:2.1,slope_se:0.3,
  qui_quadrado:1.2,gl:3,p_qui_quadrado:0.75,heterogeneo:false,abbott_aplicado:false,
  resposta_natural:{metodo:'estimada',C:0.083,C_ep:0.021},
  doses_letais:[{p:0.5,dose:10,ic_inf:8,ic_sup:12.5,g:0.04,ic_confiavel:true},{p:0.9,dose:40,ic_inf:20,ic_sup:300,g:0.62,ic_confiavel:false}]}};
var cN=ctx._bioestatResumoCard(job,relNat,'Q1','s1');
ck(/resposta natural estimada C=8,3%/.test(cN)&&/testemunha no modelo/.test(cN),'resposta natural estimada aparece com o erro-padrão');
ck(!/Abbott sobre a testemunha/.test(cN),'e não é mais chamada de Abbott');
ck(/g=0,62, pouco útil/.test(cN),'CL com g ≥ 0,5: o IC sai marcado como pouco útil (Finney, 1971)');
var relRR={ok:true,analise:{tipo_analise:'Dose-resposta (múltiplas curvas)',curvas:[{grupo:'S',doses_letais:[{p:0.5,dose:8}]},{grupo:'R',doses_letais:[{p:0.5,dose:24}]}],
  comparacao:{referencia:'S',paralelismo:{p:0.6,gl:1,qui2:0.3,paralelo:true},
    razoes:[{grupo:'S',lc50:8,rr:1,ic_inf:1,ic_sup:1,referencia:true,significativo:false},
            {grupo:'R',lc50:24,rr:3,ic_inf:2.2,ic_sup:4.1,referencia:false,significativo:true,lc90:60,rr90:2.6,ic90_inf:1.7,ic90_sup:4,significativo90:true}]}}};
ck(/RR90 2,6× \(difere\)/.test(ctx._bioestatResumoCard(job,relRR,'Q1','s1')),'razão de resistência também na CL90');
var relCurva={ok:true,analise:{tipo_analise:'Curva de dose — log-logística de 4 parâmetros (resposta contínua)',unidade:'ppm',r2:0.98,
  parametros:{patamar_dose_zero_d:83,patamar_dose_alta_c:0.5,inclinacao_b:1.2},
  doses_efetivas:[{nivel:50,dose:1.3,ic_inf:1,ic_sup:1.7}],doses_efetivas_absolutas:[{nivel:50,dose:1.35,ic_inf:1,ic_sup:1.8},{nivel:90,dose:null,motivo:'a curva não chega a 90% de redução da testemunha'}]}};
var cC=ctx._bioestatResumoCard(job,relCurva,'Q1','s1');
ck(/Curva de dose/.test(cC)&&/CE50 \(vs testemunha\)/.test(cC)&&/1,35 ppm/.test(cC),'curva contínua: CE50 contra a testemunha');
ck(/não chega a 90%/.test(cC),'CE que não existe diz o motivo');

/* ----------------------------------------------------- 4. não regride ---- */
console.log('\nO que já funcionava continua funcionando');
var relTukey={ok:true,descritiva:[{tratamento:'T1',media:10,dp:7,n:4}],analise:{mse:4},
  comparacao_medias:{ajustadas:{metodo:'Holm',ajustadas:true,medias:{T1:12},erros_padrao:{T1:.5},ordem:['T1']}}};
var c4=ctx._bioestatResumoCard(job,relTukey,'Q1','s1');
ck(/Média ajustada/.test(c4)&&/±EP/.test(c4)&&/±0,5/.test(c4),'média ajustada e erro-padrão do modelo');
var c5=ctx._bioestatResumoCard(job,{ok:false,erro:'grade furada'},'Q1','s1');
ck(/grade furada/.test(c5),'relatório com erro continua dizendo o motivo');

/* ------------------------------------- 5. quanto, e não só se ---- */
console.log('\nTamanho do efeito no cartão');
var relEf={ok:true,
  descritiva:[{tratamento:'Test',media:41.8,dp:2,n:4},{tratamento:'T2',media:32.2,dp:2,n:4},{tratamento:'T4',media:39.5,dp:2,n:4}],
  analise:{tipo_analise:'ANOVA em blocos',mse:4.3,cv_percent:5.9,
    tabela_anova:[{fonte:'F1',gl:2,sq:200,qm:100,F:23,p:0.0004,omega2_parcial:0.7412},{fonte:'bloco',gl:3,sq:17,qm:5.7,F:1.3,p:0.33,omega2_parcial:null},{fonte:'Residual',gl:6,sq:26,qm:4.3}]},
  comparacao_medias:{tukey:{metodo:'Tukey HSD — erro do modelo',ajustadas:true,medias:{Test:41.8,T2:32.2,T4:39.5},erros_padrao:{Test:1,T2:1,T4:1},
    letras:{T2:'a',T4:'b',Test:'b'},ordem:['T2','T4','Test'],
    efeito_testemunha:{testemunha:'Test',metodo:'IC de Fieller no valor crítico de Tukey',nivel:0.95,motivo:null,tratamentos:{
      T2:{relativo_pct:-22.79,relativo_ic_inf:-32.1,relativo_ic_sup:-12.57,relativo_motivo:null},
      T4:{relativo_pct:-5.55,relativo_ic_inf:-15.62,relativo_ic_sup:4.47,relativo_motivo:null}}}}}};
var cE=ctx._bioestatResumoCard(job,relEf,'Q1','s1');
ck(/<th>vs test\.<\/th>/.test(cE),'a tabela de médias ganha a coluna vs test.');
ck(/−22,8%/.test(cE)&&/\(−32,1% a −12,6%\)/.test(cE),'com o % e o intervalo');
ck(/\+4,5%/.test(cE),'o limite positivo vem com sinal');
ck(/ref\./.test(cE),'a testemunha aparece como referência');
ck(/IC sem 0% = diferença detectada/.test(cE),'e a leitura do intervalo vem escrita');
ck(/ω²p/.test(cE)&&/0,74/.test(cE)&&/Olejnik/.test(cE),'a ANOVA do cartão mostra o ω² parcial');
var relDun=JSON.parse(JSON.stringify(relCtl));
relDun.comparacao_medias.controle.contra_controle=true; relDun.comparacao_medias.controle.controle='Test.';
relDun.comparacao_medias.controle.comparacoes=[{g1:'Test.',g2:'T2',diferenca:-28,relativo_pct:-70,relativo_ic_inf:-78.2,relativo_ic_sup:-60.1,relativo_motivo:null}];
var cDun=ctx._bioestatResumoCard(job,relDun,'Q1','s1');
ck(/−70%/.test(cDun)&&/\(−78,2% a −60,1%\)/.test(cDun),'contra a testemunha (Dunnett): o % do par chega ao cartão');
ck(!/vs test\./.test(ctx._bioestatResumoCard(job,relTukey,'Q1','s1')),'sem testemunha, o cartão fica como era');
var relGlm={ok:true,analise:{tipo_analise:'GLM Poisson (contagem)',medias_estimadas:{Test:30,T2:14},ordem:['T2','Test'],letras:{T2:'a',Test:'b'},
  efeito_testemunha:{testemunha:'Test',metodo:'razão de taxas',nivel:0.95,motivo:null,tratamentos:{T2:{relativo_pct:-53.4,relativo_ic_inf:-67.9,relativo_ic_sup:-32.5,relativo_motivo:null}}}}};
ck(/−53,4%/.test(ctx._bioestatResumoCard(job,relGlm,'Q1','s1')),'contagem: a razão de taxas contra a testemunha também');

/* A testemunha que viaja ao motor: só a marcada de verdade */
function est(trs,extra){ return Object.assign({tratamentos:trs},extra||{}); }
ck(ctx._bioestatTestemunhaBase(est([{id:'T1'},{id:'T2',testemunha:true}]))==='T2','a testemunha marcada vai ao motor');
ck(ctx._bioestatTestemunhaBase(est([{id:'T1'},{id:'T2'}]))==='','sem marcação, nada vai — o 1º tratamento não vira testemunha');
ck(ctx._bioestatTestemunhaBase(est([{id:'T1',testemunha:true,papelControle:'positivo'},{id:'T2'}]))==='','controle positivo não é base do %');
ck(ctx._bioestatTestemunhaBase(est([{id:'P',testemunha:true,papelControle:'positivo'},{id:'T0',testemunha:true}]))==='T0','com positivo e testemunha, vai a testemunha');

console.log('\n'+passou+' conferência(s) ok, '+falhas+' falha(s).');
process.exit(falhas?1:0);
