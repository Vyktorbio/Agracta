/* Regressões da página de leitura: médias, datas, sentido, cegamento e mutações. */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs');
let JSDOM;try{({JSDOM}=require('jsdom'));}catch{console.log('PULADO: jsdom não está instalado.');process.exit(0);}
(async()=>{
const dom=new JSDOM('<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>',{url:'https://agracta.test',runScripts:'outside-only'}),w=dom.window,d=w.document;
['vendor/conhecimento-core.js','vendor/avaliacao-core.js','integracoes.js','estudo-pagina.js'].forEach(p=>w.eval(fs.readFileSync(p,'utf8')));
const src=fs.readFileSync('app.js','utf8');w.eval(src.match(/function _avNota\([^]*?\n}/)[0]);
w.ITENS={};w.QLOCAL={Q1:'l'};w.LOCAIS={l:{nome:'Iracemápolis'}};w.save=()=>{throw Error('Leitura não salva')};let opened=0;w.openStudyDetail=()=>opened++;
const s={id:'S1',codigo:'SC 024 193',cultura:'Soja',alvo:'Phakopsora pachyrhizi',numRepeticoes:4,dataInicio:'2026-08-01',desenho:'dbc',metodoAplicacao:'co2',tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'Experimental A',dose:'1,5 L/ha'},{id:'T3',produto:'Padrão de referência',dose:'0,6 L/ha'}],avaliacoes:['2026-08-15','2026-08-22','2026-09-05'].map((data,i)=>({id:'A'+i,data,variaveis:['Severidade','Produção'],tipos:{Severidade:'pct',Produção:'contagem'},varcfg:{Produção:{sentido:'maior',unidade:'kg/ha'}},notas:Object.fromEntries(['T1','T2','T3'].flatMap((t,j)=>[1,2,3,4].map(r=>[t+'R'+r,{Severidade:[25,5,10][j]*i+r-1,Produção:1000+j*100+r}])))}))};
w.data={Q1:{estudos:[s]}};const before=JSON.stringify(w.data);
const q=x=>d.querySelector(x),qa=x=>Array.from(d.querySelectorAll(x)),change=(sel,val)=>{q(sel).value=val;q(sel).dispatchEvent(new w.Event('change',{bubbles:true}));};
w.abrirConhecimento({aba:'estudos'});q('.con-acoes [data-con="estudo"]').click();await new Promise(r=>setTimeout(r,0));assert.equal(opened,0);assert(q('.ep-page'));assert.equal(qa('.ep-line circle').length,9);assert.match(q('.ep-ranking li b').textContent,/T2/);assert.match(q('.ep-ranking li strong').textContent,/11,5/);assert.match(q('.ep-caption').textContent,/05\/09\/2026/);
// Duas datas futuras sem variáveis não podem desaparecer do denominador.
s.avaliacoes.push({id:'F1',variaveis:[],notas:{}},{id:'F2',variaveis:[],notas:{}});
w.abrirConhecimento({qid:'Q1',sid:'S1'});
assert.equal(q('.ep-progress progress').value,60);
assert.match(q('.ep-progress').textContent,/avaliações cadastradas concluídas/);
s.avaliacoes.splice(-2);w.abrirConhecimento({qid:'Q1',sid:'S1'});
// Reutiliza a prancha do estudo correto, inclusive se o overlay já existia.
const openedCharts=[];w.openPranchaEstudo=(...args)=>openedCharts.push(args);
const overlay=d.createElement('div');overlay.id='prOvl';d.body.prepend(overlay);
q('[data-ep-action="charts"]').click();assert.deepEqual(openedCharts[0],['Q1','S1','Severidade']);assert.equal(overlay.style.zIndex,'4001');assert(q('.ep-page'));assert.equal(JSON.stringify(w.data),before);
// Cada imagem possui download próprio, sem chamar a prancha estatística.
// Barras, evolução, ranking e o clima do período (campo): cada um com PNG, SVG, PowerPoint e PDF.
assert.equal(qa('[data-ep-action="figure"][data-ep-format="png"]').length,4);
assert.equal(qa('[data-ep-action="figure"][data-ep-format="pptx"]').length,4);
assert.equal(qa('[data-ep-action="figure"][data-ep-format="pdf"]').length,4);
assert(q('.ep-clima [data-ep="climaSerie"]'),'campo: cartão Clima e avaliações com a série da correlação');
const figures=[];w.AgractaFiguras={baixar:async(card,meta,format)=>figures.push({card,meta,format})};
q('[data-ep-kind="ranking"][data-ep-format="png"]').click();
await new Promise(r=>setTimeout(r,0));
assert.equal(figures[0].meta.tipo,'ranking');assert.equal(figures[0].meta.avaliacao,'A2');assert.equal(figures[0].meta.variavel,'Severidade');
assert.equal(figures[0].format,'png');assert.equal(openedCharts.length,1);assert.equal(JSON.stringify(w.data),before);
assert.match(figures[0].card.querySelector('[role="status"]').textContent,/Download iniciado/);
// Falha de exportação é visível e devolve o botão para tentar novamente.
w.AgractaFiguras.baixar=async()=>{throw Error('Falha simulada de imagem');};
q('[data-ep-kind="ranking"][data-ep-format="png"]').click();await new Promise(r=>setTimeout(r,0));
assert.match(figures[0].card.querySelector('[role="status"]').textContent,/Falha simulada/);
assert.equal(q('[data-ep-kind="ranking"][data-ep-format="png"]').disabled,false);
let exportado;w.abrirRelatorioEstudo=c=>exportado=c;
q('[data-ep-action="report"]').click();assert.equal(exportado.study.id,'S1');assert.equal(exportado.projection.sid,'S1');assert.equal(JSON.stringify(w.data),before);
change('[data-ep="assessment"]','A0');assert.deepEqual(qa('.ep-rank').map(x=>x.textContent),['1','1','1']);
change('[data-ep="variable"]',qa('[data-ep="variable"] option')[1].value);assert.match(q('.ep-ranking li b').textContent,/T3/);q('[data-ep-action="charts"]').click();assert.deepEqual(openedCharts[1],['Q1','S1','Produção']);assert.equal(JSON.stringify(w.data),before);
change('[data-ep="variable"]',qa('[data-ep="variable"] option')[0].value);
if(process.env.EP_PREVIEW){for(const file of ['integracoes.css','estudo-pagina.css']){const style=d.createElement('style');style.textContent=fs.readFileSync(file,'utf8');d.head.appendChild(style);}fs.writeFileSync(process.env.EP_PREVIEW,dom.serialize());}
s.avaliacoes[2].data='';w.abrirConhecimento({qid:'Q1',sid:'S1'});assert.equal(qa('.ep-line circle').length,6);assert.match(q('.ep-line').closest('.ep-chart').textContent,/sem data/);
s.avaliacoes=[];w.abrirConhecimento({qid:'Q1',sid:'S1'});assert.match(q('#ep-charts-body').textContent,/Ainda não há resultados/);
s.codigo='<img src=x onerror=alert(1)>';w.abrirConhecimento({qid:'Q1',sid:'S1'});assert.equal(qa('.ep-page img').length,0);
// Uma repetição e grade parcial produzem valores descritivos e Abbott.
w.eval(src.match(/function _pctCtrl\([^]*?\n}/)[0]);
s.codigo='Ensaio único';s.numRepeticoes=1;s.avaliacoes=[{id:'U1',data:'2026-09-10',variaveis:['Severidade'],tipos:{Severidade:'pct'},notas:{T1R1:{Severidade:40},T2R1:{Severidade:10},T3R1:{Severidade:0}}}];
const single=JSON.stringify(w.data);w.abrirConhecimento({qid:'Q1',sid:'S1'});
assert.equal(qa('.ep-grouped .ep-bar').length,3);assert.deepEqual(qa('.ep-grouped .ep-bar').map(x=>Number(x.dataset.value)),[40,10,0]);
assert.match(q('.ep-grouped figcaption').textContent,/Uma repetição/);
change('[data-ep="barMetric"]','controle');assert.deepEqual(qa('.ep-grouped .ep-bar').map(x=>Number(x.dataset.value)),[75,100]);
q('.ep-grouped .ep-bar').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));assert.match(q('.ep-bar-detail').textContent,/Abbott: 75 %.*n = 1/);
assert.equal(JSON.stringify(w.data),single);
s.tratamentos[0].testemunha=false;
const noReference=JSON.stringify(s);w.abrirConhecimento({qid:'Q1',sid:'S1'});
assert.equal(qa('.ep-grouped .ep-bar').length,0);
change('[data-ep="reference"]','T1');
assert.deepEqual(qa('.ep-grouped .ep-bar').map(x=>Number(x.dataset.value)),[75,100]);
assert.equal(JSON.stringify(s),noReference,'referência do gráfico não altera estudo');
change('[data-ep="reference"]','');s.tratamentos[0].testemunha=true;
s.numRepeticoes=4;w.abrirConhecimento({qid:'Q1',sid:'S1'});assert.deepEqual(qa('.ep-grouped .ep-bar').map(x=>Number(x.dataset.n)),[1,1]);
s.avaliacoes[0].notas.T1R1.Severidade=0;w.abrirConhecimento({qid:'Q1',sid:'S1'});assert.equal(qa('.ep-grouped .ep-bar').length,0);assert.equal(qa('.ep-bar-missing').length,3);
// Páginas de alvo mantêm um gráfico independente por estudo.
const other=JSON.parse(JSON.stringify(s));other.id='S2';other.codigo='Outro estudo';w.data.Q1.estudos.push(other);
w.abrirConhecimento({aba:'alvos'});q('[data-con="selecionar"]').click();await new Promise(r=>setTimeout(r,0));assert.equal(qa('.ep-comparison').length,2);
// Exportação preserva cegamento e não inclui o acervo de outro estudo.
s.tratamentos[1].produto='SEGREDO PRODUTO';s.tratamentos[1].itemId='blind';s.tratamentos[1].ia='SEGREDO ATIVO';
w.ITENS.blind={id:'blind',nome:'SEGREDO PRODUTO',ativos:'SEGREDO ATIVO',codigoCego:'SC CEGO'};
s.access_token='NAO_EXPORTAR_TOKEN';s.protocolo={observacao:'SEGREDO PRODUTO e SEGREDO ATIVO'};
other.descricao='DADOS OUTRO ESTUDO';w.abrirConhecimento({qid:'Q1',sid:'S1'});
let bioArgs=null;w.bioensaioRelatorio=(qid,st,an,fin)=>{bioArgs={qid,sid:st.id,fin};return {metodo:'potter',secoes:[{title:'Torre de Potter · mortalidade e eficácia',text:'SEGREDO PRODUTO a 10 ppm',headers:['Tratamento'],rows:[['T2 · SEGREDO ATIVO']]}],figuras:[{svg:'<svg xmlns="http://www.w3.org/2000/svg"><text>SEGREDO PRODUTO</text></svg>',legenda:'SEGREDO PRODUTO no tempo',largura:520,altura:240}]};};
const unchanged=JSON.stringify(w.data);q('[data-ep-action="report"]').click();
assert.deepEqual(bioArgs,{qid:'Q1',sid:'S1',fin:false});assert.match(exportado.bioensaio.secoes[0].text,/SC CEGO a 10 ppm/);assert.match(exportado.bioensaio.figuras[0].svg,/<text>SC CEGO<\/text>/);
const serialized=JSON.stringify(exportado);assert(!serialized.includes('SEGREDO'));assert(!serialized.includes('NAO_EXPORTAR_TOKEN'));assert(!serialized.includes('DADOS OUTRO ESTUDO'));assert(serialized.includes('SC CEGO'));assert.equal(JSON.stringify(w.data),unchanged);
w.close();console.log('Barras agrupadas: uma repetição, zero, Abbott, grade parcial e estudos separados OK.');console.log('Página do estudo: abertura, médias, última data, empates, sentido, valores zero, ausência de data, XSS e leitura sem mutação OK.');
})().catch(e=>{console.error(e);process.exit(1)});
