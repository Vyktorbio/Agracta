/* ANÁLISE CONJUNTA: OS ENSAIOS DO MESMO PROTOCOLO VIRAM UMA TABELA SÓ, E A
 * ESTATÍSTICA ABRE NO MODELO MISTO DE VÁRIOS LOCAIS.
 *
 * O que este teste protege:
 *  1. Só junta o mesmo ensaio: mesmo número de tratamentos, mesmo produto e
 *     mesma dose em cada T, blocos ao acaso. "1,5 L/ha" e "1.5 l/ha" são a
 *     mesma dose; outro produto no T3 não entra, e o motivo é dito.
 *  2. Os candidatos vêm da mesma cultura, compatíveis primeiro, e a mesma
 *     proposta comercial é marcada.
 *  3. A avaliação sugerida em cada local é a do mesmo momento (DAA mais
 *     próximo, ou o HAT/DAT declarado igual).
 *  4. A tabela leva o valor de CADA parcela, com o local, e recusa com motivo:
 *     contagem, um local só, tratamento com menos de dois blocos, texto no
 *     lugar de número.
 *  5. Dois ensaios no mesmo local ganham nomes diferentes (quadra).
 *  6. A tela do Agracta: o botão só aparece quando há com quem juntar; a
 *     janela marca os compatíveis, sugere as avaliações e manda para a
 *     estatística o pedido com a tabela e a lista dos ensaios.
 *  7. A estatística recebe o pedido: escolhe "Análise conjunta" no seletor,
 *     cria a coluna local, marca local/bloco/tratamento e o modelo misto.
 *  8. Os arquivos estão no index.html e no pré-cache.
 *
 * Rodar: node tests/test_analise_conjunta.js
 */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs'), path=require('path');
const raiz=path.join(__dirname,'..');
const C=require(path.join(raiz,'vendor/conjunta-core.js'));
let passou=0;
function ok(c,n){ assert.ok(c,n); passou++; console.log('  ok    '+n); }

/* ---------- ensaios de teste ---------- */
function trats(prod3,dose2){
  return [{id:'T1',produto:'Testemunha',dose:'',testemunha:true},{id:'T2',produto:'Produto A',dose:dose2||'1,5 L/ha'},
          {id:'T3',produto:prod3||'Produto B',dose:'2 L/ha'},{id:'T4',produto:'Padrão',dose:'0,5 kg/ha'}];
}
/* valor(t,r,loc): severidade; T1 alta, tratados mais baixos. */
function aval(id,data,valor,opts){
  opts=opts||{};
  const a={id,data,variaveis:['Severidade (%)'],tipos:{'Severidade (%)':opts.tipo||'pct'},notas:{}};
  ['T1','T2','T3','T4'].forEach((t,i)=>{ for(let r=1;r<=4;r++){ const v=valor(i,r); if(v!=null) (a.notas[t+'R'+r]={})['Severidade (%)']=v; } });
  if(opts.momento) a.momento=opts.momento;
  return a;
}
const sev=(base)=>(i,r)=>String(base-i*6+r*0.7).replace('.',',');
function estudo(id,codigo,primeiraAplic,avals,extra){
  return Object.assign({id,codigo,desenho:'dbc',numRepeticoes:4,tratamentos:trats(),aplicacoes:[{data:primeiraAplic}],avaliacoes:avals,protocolo:{proposta:'PC-193'}},extra||{});
}
const A=estudo('sA','193-007','2026-11-01',[aval('a1','2026-11-08',sev(40)),aval('a2','2026-11-15',sev(50))]);
const B=estudo('sB','193-034','2026-11-05',[aval('b1','2026-11-12',sev(30)),aval('b2','2026-11-20',sev(44))]);
const Cc=estudo('sC','193-035','2026-11-03',[aval('c1','2026-11-17',sev(48))],{protocolo:{proposta:''}});
const Dose=estudo('sD','OUTRO-1','2026-11-01',[aval('d1','2026-11-15',sev(45))],{tratamentos:trats(null,'3 L/ha')});
const Prod=estudo('sE','OUTRO-2','2026-11-01',[aval('e1','2026-11-15',sev(45))],{tratamentos:trats('Produto Z')});
const Faixa=estudo('sF','OUTRO-3','2026-11-01',[aval('f1','2026-11-15',sev(45))],{desenho:'faixas'});
const Soja=estudo('sG','SOJA-1','2026-11-01',[aval('g1','2026-11-15',sev(45))]);

/* ---------- 1. o mesmo protocolo ---------- */
console.log('\n1. Só junta o mesmo ensaio');
ok(C.compativel(A,B).ok,'mesmos tratamentos, produtos e doses: compatível');
ok(C.compativel(A,Object.assign({},B,{tratamentos:trats(null,'1.5 l/ha')})).ok,'"1,5 L/ha" e "1.5 l/ha" são a mesma dose');
ok(/dose diferente no T2/.test(C.compativel(A,Dose).motivo),'dose diferente: diz em qual tratamento');
ok(/produto diferente no T3/.test(C.compativel(A,Prod).motivo),'produto diferente: diz em qual tratamento');
ok(!C.compativel(A,Faixa).ok,'faixas não entram');
ok(/3 tratamentos aqui e 4/.test(C.compativel(Object.assign({},A,{tratamentos:trats().slice(0,3)}),B).motivo),'número de tratamentos diferente');
ok(/2 ou mais blocos/.test(C.compativel(A,Object.assign({},B,{numRepeticoes:1})).motivo),'um bloco só não entra');

/* ---------- 2. candidatos ---------- */
console.log('\n2. Candidatos');
const itens=[
  {qid:'q1',sid:'sA',st:A,local:'Iracemápolis',quadra:'A1',cultura:'Milho',proposta:'PC-193'},
  {qid:'q2',sid:'sB',st:B,local:'Rio Verde',quadra:'B2',cultura:'milho',proposta:'pc-193'},
  {qid:'q3',sid:'sC',st:Cc,local:'Cascavel',quadra:'C1',cultura:'Milho',proposta:''},
  {qid:'q4',sid:'sD',st:Dose,local:'Iracemápolis',quadra:'A2',cultura:'Milho',proposta:''},
  {qid:'q5',sid:'sG',st:Soja,local:'Iracemápolis',quadra:'A3',cultura:'Soja',proposta:''}
];
const cands=C.candidatos(itens,itens[0]);
ok(cands.length===3,'a soja fica de fora e o próprio ensaio também');
ok(cands[0].sid==='sB'&&cands[0].mesmaProposta,'compatível da mesma proposta vem primeiro (proposta sem diferença de caixa)');
ok(cands[1].sid==='sC'&&cands[1].ok&&!cands[1].mesmaProposta,'depois o compatível sem proposta');
ok(cands[2].sid==='sD'&&!cands[2].ok&&cands[2].motivo,'o incompatível vai por último, com o motivo');

/* ---------- 3. variáveis e momento ---------- */
console.log('\n3. Variável comum e avaliação do mesmo momento');
ok(C.variaveisComuns([A,B,Cc]).join()==='Severidade (%)','variável com nota em todos');
ok(C.variaveisComuns([A,Object.assign({},B,{avaliacoes:[]})]).length===0,'ensaio sem nota: nenhuma variável comum');
const avA=C.avaliacoesCom(A,'Severidade (%)'), avB=C.avaliacoesCom(B,'Severidade (%)'), avC=C.avaliacoesCom(Cc,'Severidade (%)');
ok(avA.length===2&&avA[1].momento.rotulo==='14 DAA'&&avA[1].n===16,'A: 7 e 14 DAA, 16 notas cada');
ok(C.escolherPadrao(avB,avA[1].momento).id==='b2','B: 14 DAA de A casa com 15 DAA de B (o mais próximo)');
ok(C.escolherPadrao(avB,avA[0].momento).id==='b1','B: 7 DAA casa com 7 DAA');
const hat={unidade:'HAT',valor:24};
const avH1=C.avaliacoesCom({avaliacoes:[aval('h1','2026-11-02',sev(9),{momento:hat})],tratamentos:trats(),numRepeticoes:4},'Severidade (%)');
const avH2=C.avaliacoesCom({avaliacoes:[aval('x1','2026-11-02',sev(9),{momento:{unidade:'HAT',valor:4}}),aval('x2','2026-11-03',sev(9),{momento:hat})],tratamentos:trats(),numRepeticoes:4},'Severidade (%)');
ok(C.escolherPadrao(avH2,avH1[0].momento).id==='x2','HAT declarado: casa pelo mesmo momento');
ok(C.escolherPadrao(C.avaliacoesCom(Object.assign({},B,{aplicacoes:[]}),'Severidade (%)'),{dias:null},1).id==='b2','sem aplicação: mesma posição na lista');

/* ---------- 4. a tabela ---------- */
console.log('\n4. A tabela das parcelas');
const sel=[{st:A,av:avA[1].av,local:'Iracemápolis',quadra:'A1',cultura:'Milho'},{st:B,av:avB[1].av,local:'Rio Verde',quadra:'B2',cultura:'Milho'},{st:Cc,av:avC[0].av,local:'Cascavel',quadra:'C1',cultura:'Milho'}];
const m=C.montar(sel,{variavel:'Severidade (%)',rotuloMomento:'14 DAA'});
ok(m.ok&&!m.erros.length,'três locais compatíveis: sem erro');
ok(m.aoa.length===1+48,'48 parcelas, uma linha cada');
ok(m.aoa[0].join()===C.CABECALHO.join()&&m.aoa[0][0]==='Local','cabeçalho igual ao da estatística de um estudo');
ok(m.aoa[1][0]==='Iracemápolis'&&m.aoa[1][7]==='T1'&&m.aoa[1][8]===1&&m.aoa[1][4]==='14 DAA','a linha leva local, tratamento, bloco e o momento comum');
ok(m.aoa[1][11]===50.7,'vírgula decimal vira número');
ok(new Set(m.aoa.slice(1).map(r=>r[0])).size===3,'três locais na coluna Local');
ok(m.controle==='T1'&&m.tipo==='pct','testemunha e tipo vêm do ensaio');
ok(m.resumo[1].momento==='15 DAA'&&m.resumo[1].data==='20/11/2026','o resumo mostra data e DAA de cada local');
ok(m.avisos.every(a=>!/dias de distância/.test(a)),'14, 15 e 14 DAA: sem aviso de época');
const longe=C.montar([sel[0],{...sel[1],av:avB[0].av}],{variavel:'Severidade (%)'});
ok(longe.avisos.some(a=>/7 dias de distância/.test(a))&&longe.avisos.some(a=>/dois locais/.test(a)),'14 contra 7 DAA: avisa a época; dois locais: avisa a cautela');

console.log('\n   recusas');
ok(/pelo menos mais um local/.test(C.montar([sel[0]],{variavel:'Severidade (%)'}).erros.join()),'um local só: recusa');
const cont=estudo('sK','K','2026-11-01',[aval('k1','2026-11-15',sev(20),{tipo:'contagem'})]);
ok(/contagem/.test(C.montar([sel[0],{st:cont,av:cont.avaliacoes[0]}],{variavel:'Severidade (%)'}).erros.join()),'contagem: recusa, o modelo é gaussiano');
const falta=estudo('sL','L','2026-11-01',[aval('l1','2026-11-15',(i,r)=>i===2&&r>1?null:sev(30)(i,r))]);
const mf=C.montar([sel[0],{st:falta,av:falta.avaliacoes[0],local:'Jataí'}],{variavel:'Severidade (%)'});
ok(!mf.ok&&/Jataí: T3 tem menos de dois blocos/.test(mf.erros.join()),'T3 com um bloco só num local: recusa e diz onde');
const meia=estudo('sM','M','2026-11-01',[aval('m1','2026-11-15',(i,r)=>i===2&&r===4?null:sev(30)(i,r))]);
const mm=C.montar([sel[0],{st:meia,av:meia.avaliacoes[0],local:'Jataí'}],{variavel:'Severidade (%)'});
ok(mm.ok&&mm.avisos.some(a=>/Jataí: 1 parcela sem nota/.test(a)),'uma parcela perdida: segue, com aviso');
const txt=estudo('sN','N','2026-11-01',[aval('n1','2026-11-15',(i,r)=>i===1&&r===2?'n/a':sev(30)(i,r))]);
ok(/não é número em T2 bloco 2/.test(C.montar([sel[0],{st:txt,av:txt.avaliacoes[0],local:'Jataí'}],{variavel:'Severidade (%)'}).erros.join()),'texto no lugar de número: recusa e diz onde');
ok(/produto diferente/.test(C.montar([sel[0],{st:Prod,av:Prod.avaliacoes[0]}],{variavel:'Severidade (%)'}).erros.join()),'outro protocolo: recusa mesmo se chegar até aqui');
const outraT=estudo('sO','O','2026-11-01',[aval('o1','2026-11-15',sev(30))],{tratamentos:trats().map(t=>Object.assign({},t,{testemunha:t.id==='T4'}))});
ok(C.montar([sel[0],{st:outraT,av:outraT.avaliacoes[0]}],{variavel:'Severidade (%)'}).avisos.some(a=>/marca outra testemunha/.test(a)),'testemunha diferente: avisa e vale a do ensaio aberto');

/* ---------- 5. nomes ---------- */
console.log('\n5. Nome de cada local');
ok(C.rotulos([{st:A,local:'Iracemápolis',quadra:'A1'},{st:B,local:'Iracemápolis',quadra:'A2'},{st:Cc,local:'Cascavel',quadra:'C1'}]).join('|')==='Iracemápolis · A1|Iracemápolis · A2|Cascavel','mesmo local: a quadra separa');
ok(C.rotulos([{st:A,local:'X',quadra:'A1'},{st:B,local:'X',quadra:'A1'}]).join('|')==='X · A1 · 193-007|X · A1 · 193-034','mesma quadra: o código separa');

/* ---------- 6 e 7. telas ---------- */
let JSDOM; try{ ({JSDOM}=require('jsdom')); }catch(e){ JSDOM=null; }
if(!JSDOM){ console.log('\nPULADO: jsdom não está instalado (npm install) — as telas não foram testadas.'); process.exit(0); }

console.log('\n6. A tela do Agracta');
const dom=new JSDOM('<!doctype html><body></body>',{url:'https://agracta.test/',runScripts:'outside-only'});
const w=dom.window;
w.eval(fs.readFileSync(path.join(raiz,'vendor/conjunta-core.js'),'utf8'));
let aberto=null;
w.eval(`var data=${JSON.stringify({q1:{cultura:'Milho',estudos:[A]},q2:{cultura:'Milho',estudos:[B]},q3:{cultura:'Milho',estudos:[Cc]},q4:{cultura:'Milho',estudos:[Dose]},q5:{cultura:'Soja',estudos:[Soja]}})};
  var LOCAIS={l1:{nome:'Iracemápolis'},l2:{nome:'Rio Verde'},l3:{nome:'Cascavel'}}, QLOCAL={q1:'l1',q2:'l2',q3:'l3',q4:'l1',q5:'l1'};
  function quadraNome(q){ return {q1:'A1',q2:'B2',q3:'C1',q4:'A2',q5:'A3'}[q]; }
  function studyCultura(s,q){ return (s&&s.cultura)||(q&&q.cultura)||''; }
  function _avSentido(){ return 'menor'; }`);
w._openBioestatFrame=function(m){ aberto=m; };
w.eval(fs.readFileSync(path.join(raiz,'modulos/analise-conjunta.js'),'utf8'));
const btn=w.conjuntaBotaoHtml('q1','sA',w.data.q1.estudos[0]);
ok(/Análise conjunta/.test(btn)&&/2 outros ensaios/.test(btn),'botão aparece com 2 ensaios compatíveis');
ok(w.conjuntaBotaoHtml('q5','sG',w.data.q5.estudos[0])==='','soja sozinha: sem botão');
ok(w.conjuntaBotaoHtml('q1','sA',Object.assign({},A,{desenho:'faixas'}))==='','faixas: sem botão');
w.abrirAnaliseConjunta('q1','sA');
const dlg=w.document.getElementById('cjDialog');
ok(dlg&&/Análise conjunta · 193-007/.test(dlg.textContent),'a janela abre com o código do ensaio');
const marcas=[...dlg.querySelectorAll('input[data-cj]')];
ok(marcas.length===2&&marcas.find(i=>i.dataset.cj==='q2|sB').checked&&!marcas.find(i=>i.dataset.cj==='q3|sC').checked,'mesma proposta marcada; o outro compatível fica à vista, desmarcado');
ok(/dose diferente no T2/.test(dlg.textContent),'o incompatível aparece com o motivo');
const sB=dlg.querySelector('select[data-cjav="q2|sB"]');
ok(sB&&sB.value==='b2'&&/15 DAA/.test(sB.selectedOptions[0].textContent),'avaliação sugerida em Rio Verde: a do mesmo momento');
const c3=dlg.querySelector('input[data-cj="q3|sC"]'); c3.checked=true; c3.dispatchEvent(new w.Event('change'));
ok(/3 locais · 4 tratamentos · 48 parcelas/.test(w.document.getElementById('cjDialog').textContent),'marcar Cascavel: 3 locais, 48 parcelas');
const ana=w.document.getElementById('cjAnalisar');
ok(ana&&!ana.disabled,'sem erro: o botão analisar está ligado');
ana.click();
const pay=JSON.parse(w.localStorage.getItem('agracta-bioestat-handoff'));
ok(aberto==='analise','abre a estatística completa');
ok(pay.conjunta&&pay.conjunta.estudos.length===3&&pay.conjunta.variavel==='Severidade (%)','o pedido leva os três ensaios e a variável');
ok(pay.aoa.length===49&&pay.controle==='T1'&&pay.tipos['Severidade (%)']==='pct'&&pay.delineamento==='dbc','a tabela, a testemunha e o tipo');
ok(/^Conjunta · 193-007 \+ 193-034 \+ 193-035$/.test(pay.titulo),'título com os códigos');
ok(!w.document.getElementById('cjDialog')||!w.document.getElementById('cjDialog').open,'a janela fecha antes da estatística abrir');

console.log('\n7. A estatística recebe a análise conjunta');
const est=new JSDOM(fs.readFileSync(path.join(raiz,'estatistica/index.html'),'utf8'),
  {url:'https://agracta.test/estatistica/index.html?agracta_engine=1',runScripts:'dangerously',pretendToBeVisual:true});
const e=est.window;
e.scrollTo=()=>{}; e.HTMLElement.prototype.scrollIntoView=()=>{}; e.alert=()=>{};
e.loadPyodide=()=>new Promise(()=>{}); e.fetch=()=>new Promise(()=>{});
const sc=e.document.createElement('script'); sc.textContent=fs.readFileSync(path.join(raiz,'estatistica/app.js'),'utf8'); e.document.body.appendChild(sc);
ok(e.__agractaHandoff(pay)===true,'o pedido é aceito');
ok(e.document.getElementById('matriz-estudo').value==='__conjunta'&&/Análise conjunta — 3 locais/.test(e.document.getElementById('matriz-estudo').selectedOptions[0].textContent),'o seletor fica em "Análise conjunta — 3 locais"');
ok(e.eval('matrizLinhasFiltradas().length')===48,'as 48 parcelas dos três locais entram, não só as de um');
ok(!/Todas as datas/.test(e.document.getElementById('matriz-data').textContent),'sem "todas as datas": cada local já vem com uma avaliação');
const cols=e.eval('COLUNAS.map(c=>c.nome)');
ok(cols.includes('local')&&new Set(e.eval('COLUNAS.find(c=>c.nome==="local").valores')).size===3,'coluna local com os três locais');
const pp=e.eval('lerPapeis()');
ok(pp.local==='local'&&pp.bloco==='bloco'&&pp.resposta==='Severidade (%)'&&pp.fatores.join()==='tratamento','papéis: local, bloco, resposta e tratamento');
ok(e.document.getElementById('opt-modelo').value==='misto','modelo misto escolhido');
ok(!e.eval('atualizarPipeline()').bloqueia,'a conferência da análise não bloqueia');
ok(/Análise conjunta: 193-007 · Iracemápolis/.test(e.document.getElementById('audit-registro-bruto').value),'o registro de custódia lista os ensaios');
/* Reescolher no importador mantém a análise conjunta. */
e.eval('usarMatrizNoBioensaio()');
ok(e.eval('lerPapeis()').local==='local'&&e.document.getElementById('opt-modelo').value==='misto','"Usar na análise" de novo: continua conjunta');
/* Um estudo só, como antes: nada de local nem de opção conjunta. */
const um=JSON.parse(JSON.stringify(pay)); delete um.conjunta;
e.__agractaHandoff(um);
ok(![...e.document.getElementById('matriz-estudo').options].some(o=>o.value==='__conjunta')&&!e.eval('COLUNAS.some(c=>c.nome==="local")')&&e.document.getElementById('opt-modelo').value==='auto','pedido de um estudo: o caminho de sempre');

/* ---------- 8. arquivos ---------- */
console.log('\n8. Arquivos publicados');
const idx=fs.readFileSync(path.join(raiz,'index.html'),'utf8'), sw=fs.readFileSync(path.join(raiz,'sw.js'),'utf8');
['vendor/conjunta-core.js','modulos/analise-conjunta.js'].forEach(f=>{
  const mi=idx.match(new RegExp('src="'+f.replace(/[.\/]/g,'\\$&')+'\\?v=(\\d+)"')), ms=sw.match(new RegExp("'\\./"+f.replace(/[.\/]/g,'\\$&')+"\\?v=(\\d+)'"));
  ok(mi&&ms&&mi[1]===ms[1],f+' no index e no pré-cache, mesma versão');
});
ok(idx.indexOf('vendor/conjunta-core.js')<idx.indexOf('modulos/analise-conjunta.js'),'o motor carrega antes da tela');
ok(/conjuntaBotaoHtml\(qid,sid,study\)/.test(fs.readFileSync(path.join(raiz,'modulos/estatistica-estudo.js'),'utf8')),'o botão está no cartão da estatística');

dom.window.close(); est.window.close();
console.log('\n'+passou+' verificações ok');
process.exit(0);
