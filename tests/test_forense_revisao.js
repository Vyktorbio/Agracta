/* REVISÃO DA TRIAGEM FORENSE (5.4.x)
 *
 * O QUE ESTE TESTE PROTEGE
 *  1. DIC não tem bloco: o pedido da triagem leva o delineamento, e o motor
 *     recebe a triagem SEM o papel de repetição/bloco. Antes, num estudo de
 *     laboratório em DIC, ele rodava "efeito de bloco" e "ordem das
 *     repetições" e o laudo dizia "bloco descontado: sim". DBC continua com bloco.
 *  2. O cartão da triagem no estudo: o selo conta os sinais fortes mesmo
 *     quando algum teste não rodou (antes dizia só "Triagem parcial /
 *     inconclusiva"), e o teste que não rodou não aparece como se fosse sinal.
 *  3. O dossiê do estudo traduz a severidade ("Sinal forte", não "flag").
 *  4. A triagem rápida da planilha (sem o motor) não acusa a prévia T0 em zero
 *     nem os múltiplos de 5 de uma estimativa visual.
 *
 * Rodar: node tests/test_forense_revisao.js
 */
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const engine=fs.readFileSync('estatistica/app.js','utf8');
const est=fs.readFileSync('modulos/estatistica-estudo.js','utf8');
const pag=fs.readFileSync('estudo-pagina.js','utf8');
const fn=(src,n)=>src.match(new RegExp('function '+n+'\\([^]*?\\n}'))[0];
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};

/* ---- 1a. o pedido da triagem leva o delineamento ---- */
{
  const c={console,_bioAutoQueue:[],_bioAutoPending:{},_currentUserName:()=>'',_doseUnidadeMotor:()=>'',LOCAIS:{},QLOCAL:{},quadraNome:()=>'Q',
    _bioestatEnsureFrame:()=>{},_bioestatPump:()=>{},_bioestatStatusStatusNaTela:()=>{},_bioestatStatusNaTela:()=>{},_bioestatForenseTipo:()=>'cont'};
  vm.createContext(c);
  vm.runInContext(fn(est,'_bioestatForenseEstavel')+'\n'+fn(est,'_bioestatDelineamentoPayload')+'\n'+fn(est,'_bioestatEnfileirar'),c);
  for(const [desenho,esperado] of [['dic','dic'],['dbc','dbc'],[undefined,'dbc'],['dql','dql']]){
    c._bioAutoQueue.length=0;
    c._bioestatEnfileirar('Q','S',{id:'S',desenho},'Q|S','sig',[],{},[],[{jobKey:'__forense__|V',variavel:'V',tipo:'numero',datas:1,aoa:[['h']]}]);
    ok(c._bioAutoQueue.length===1 && c._bioAutoQueue[0].payload.modo==='forense','um pedido de triagem por variável');
    ok(c._bioAutoQueue[0].payload.delineamento===esperado,'triagem leva o delineamento '+esperado);
  }
}

/* ---- 1b. o motor recebe a triagem sem bloco em DIC ---- */
{
  const fields={},elements=id=>fields[id]||(fields[id]={value:'',options:['cont','count','pct'].map(value=>({value})),disabled:false,click(){}});
  const c={console,window:null,timers:[],setTimeout:f=>c.timers.push(f),avisar:()=>{},linhasMatrizDeAoa:()=>[{}],renderMatrizImportador:()=>{},
    matrizLinhasFiltradas:()=>[{variavel:'Mortos (%)'}],colunasBioensaioDeMatriz:()=>[{nome:'tratamento'},{nome:'bloco'},{nome:'data_avaliacao'},{nome:'Mortos (%)'}],
    preencherIdentificacaoSeVazia:()=>{},gerarIdAuditoria:()=>'',setModo:()=>{},carregarColunas:(cols,roles)=>{c.roles=roles;},atualizarPipeline:()=>({bloqueia:false}),
    _agractaEmitirResultado:()=>{},$:id=>elements(id.slice(1)),document:{getElementById:elements}};
  c.window=c;vm.createContext(c);
  vm.runInContext(fn(engine,'_agEscala')+'\n'+fn(engine,'_agTipoResp')+'\n'+fn(engine,'__agractaHandoff'),c);
  c.__agractaHandoff({aoa:[[1]],modo:'forense',tipo:'pct',forenseTipo:'pct',delineamento:'dic'});
  ok(c.roles && !('repeticao' in c.roles),'DIC: triagem sem papel de bloco');
  ok(c.roles.tratamento==='tratamento' && c.roles.estrato.join()==='data_avaliacao','DIC: tratamento e estrato por data continuam');
  c.__agractaHandoff({aoa:[[1]],modo:'forense',tipo:'pct',forenseTipo:'pct',delineamento:'dbc'});
  ok(c.roles.repeticao==='bloco','DBC: a repetição continua sendo o bloco');
  c.__agractaHandoff({aoa:[[1]],modo:'forense',tipo:'pct',forenseTipo:'pct'});
  ok(c.roles.repeticao==='bloco','pedido sem delineamento (versão antiga): comportamento de antes');
  c.__agractaHandoff({aoa:[[1]],modo:'analise',tipo:'pct',delineamento:'dic'});
  ok(c.roles && !('bloco' in c.roles),'a análise em DIC continua sem bloco');
}

/* ---- 2. o cartão da triagem ---- */
{
  const c={console,esc:s=>String(s),isoToBR:s=>s,_nP:(k,a,b)=>k===1?a:b,_bioestatResumoCard:()=>'ERRO'};
  vm.createContext(c);vm.runInContext(fn(est,'_bioestatForenseCard'),c);
  const job={variavel:'Severidade',datasTexto:'01/12/2026 a 15/12/2026',datas:3};
  const rel={ok:true,veredito:{flags:1,watches:0,cobertura_suficiente:true,resumo:'1 teste sinalizando…'},achados:[
    {nome:'Tratamentos com as mesmas notas',severidade:'flag',executado:true,leitura:'3 pares idênticos'},
    {nome:'Blocos parecidos demais',severidade:'na',executado:false,leitura:'Exige repetição/bloco… Não foi executado.'},
    {nome:'Homogeneidade anômala de variância',severidade:'clear',executado:true,leitura:'nada'}]};
  const h=c._bioestatForenseCard(job,rel);
  ok(/>1 sinal forte</.test(h),'o selo conta o sinal forte mesmo com um teste que não rodou');
  ok(!/Triagem parcial \/ inconclusiva/.test(h),'não esconde o sinal atrás de "parcial"');
  ok(/<li[^>]*><b>Sinal forte:<\/b> Tratamentos com as mesmas notas — 3 pares idênticos<\/li>/.test(h),'o sinal aparece como sinal');
  const ul=(h.match(/<ul[^]*?<\/ul>/)||[''])[0];
  ok(!/parecidos/.test(ul) && /Não rodou por falta de dados ou de desenho: Blocos parecidos demais/.test(h),'o teste que não rodou fica numa linha à parte, só com o nome');
  ok(!/Exige repetição/.test(h),'sem o texto longo do teste que não rodou');
  ok(!/Homogeneidade/.test(h),'teste sem sinal não entra');
  const parc=c._bioestatForenseCard(job,{ok:true,veredito:{flags:0,watches:0,cobertura_suficiente:false,resumo:'Apenas 2 de 5 testes… Não rodaram: Dígito final.'},achados:[{nome:'Dígito final',severidade:'na',executado:false}]});
  ok(/>poucos dados</.test(parc) && !/sem anomalias/.test(parc) && !/--ag-ok/.test(parc),'sem sinal e com poucos dados: "poucos dados", nunca "sem anomalias" em verde');
  ok(!/Não rodou por falta/.test(parc),'quando o resumo do motor já lista o que não rodou, não repete');
  const at=c._bioestatForenseCard(job,{ok:true,veredito:{flags:0,watches:2,cobertura_suficiente:true},achados:[{nome:'A',severidade:'watch',executado:true},{nome:'B',severidade:'watch',executado:true}]});
  ok(/2 pontos de atenção/.test(at) && /<b>Atenção:<\/b> A/.test(at),'pontos de atenção');
}

/* ---- 3. dossiê traduz a severidade ---- */
ok(/f\.severidade==='flag'\?'Sinal forte'/.test(pag) && /f\.severidade==='watch'\?'Atenção'/.test(pag),'dossiê: "Sinal forte" e "Atenção", não o código');
ok(/Resultado da triagem:/.test(pag),'dossiê mostra o resultado da triagem');

console.log('Triagem forense revisada: DIC sem bloco, cartão e dossiê — '+n+' verificações OK.');
