/* COLUNAS CALCULADAS NA GRADE DE AVALIAÇÃO (modulos/formulas-avaliacao.js)
 *
 * Num aparelho de teste, com o código do app inteiro:
 *  1. o modelo "Produtividade corrigida" cria a coluna (e as de entrada que
 *     faltam), grava a fórmula em varcfg e vai para a trilha;
 *  2. o valor de cada parcela sai das colunas digitadas, a cada gravação, e
 *     vazio quando falta a umidade;
 *  3. a célula calculada não é campo de digitar, e o modo automático a pula;
 *  4. fórmula livre: erro dito antes de gravar, coluna inexistente recusada,
 *     edição da fórmula recalcula e vai para a trilha;
 *  5. renomear a coluna de entrada troca o nome dentro da fórmula; remover
 *     avisa antes e a calculada esvazia;
 *  6. a estatística recebe a calculada como medida; a triagem forense a deixa
 *     de fora; a exportação para o ARM descreve a fórmula;
 *  7. o index.html e o sw.js carregam os dois arquivos.
 * Só dados de teste.
 *
 * Rodar: node tests/test_formulas_avaliacao.js
 */
var fs=require('fs'), vm=require('vm'), path=require('path');
var AG=path.join(__dirname,'..')+path.sep;
var db={ doc:function(){ return {collection:function(){ return {get:function(){return Promise.resolve({forEach:function(){}});},doc:function(){return {};}}; },get:function(){return Promise.resolve({exists:false,data:function(){return {};}});},onSnapshot:function(){return function(){};}}; }, settings:function(){}, batch:function(){ return {set:function(){},delete:function(){},update:function(){},commit:function(){return Promise.resolve();}}; } };
function FieldPath(){}
function elStub(){ return new Proxy(function(){}, { get:function(t,k){ if(k==='style')return {}; if(k==='classList')return {add:function(){},remove:function(){},toggle:function(){},contains:function(){return false;}}; if(k==='value'||k==='textContent'||k==='innerHTML')return ''; if(k==='children'||k==='childNodes')return []; return elStub(); }, set:function(){return true;}, apply:function(){return elStub();} }); }
function aparelho(estado){
  var store={};
  var c={console:{log:function(){},warn:function(){},error:function(){}},Promise:Promise,setTimeout:function(){ return 1; },clearTimeout:function(){},setInterval:function(){},clearInterval:function(){},
    Date:Date,JSON:JSON,Object:Object,Array:Array,String:String,Number:Number,Math:Math,RegExp:RegExp,Error:Error,isNaN:isNaN,isFinite:isFinite,parseInt:parseInt,parseFloat:parseFloat,Map:Map,Set:Set,Symbol:Symbol,
    encodeURIComponent:encodeURIComponent,decodeURIComponent:decodeURIComponent,escape:escape,unescape:unescape,Buffer:Buffer,alert:function(){},confirm:function(){return true;},prompt:function(){return '';}};
  c.window=c; c.globalThis=c; c.self=c;
  c.btoa=function(s){return Buffer.from(s,'binary').toString('base64');}; c.atob=function(s){return Buffer.from(s,'base64').toString('binary');};
  c.localStorage={getItem:function(k){return store[k]==null?null:store[k];},setItem:function(k,v){store[k]=String(v);},removeItem:function(k){delete store[k];}};
  c.sessionStorage={getItem:function(){return null;},setItem:function(){}};
  c.location={reload:function(){},href:'',search:'',hash:'',origin:'http://x'};
  c.navigator={onLine:true,userAgent:'node',serviceWorker:{register:function(){return Promise.resolve();},addEventListener:function(){}}};
  c.document=new Proxy({},{get:function(t,k){ if(k==='createElement'||k==='getElementById'||k==='querySelector'||k==='createElementNS')return function(){return elStub();}; if(k==='querySelectorAll'||k==='getElementsByClassName'||k==='getElementsByTagName')return function(){return [];}; if(k==='addEventListener'||k==='removeEventListener')return function(){}; if(k==='visibilityState')return 'visible'; if(k==='cookie')return ''; return elStub(); }});
  c.addEventListener=function(){}; c.removeEventListener=function(){}; c.requestAnimationFrame=function(){}; c.dispatchEvent=function(){}; c.CustomEvent=function(n,o){this.detail=o&&o.detail;};
  c.matchMedia=function(){return {matches:false,addListener:function(){},addEventListener:function(){}};};
  c.fetch=function(){return Promise.resolve({ok:true,json:function(){return Promise.resolve({});}});};
  c.firebase={apps:[1],app:function(){return {};},initializeApp:function(){return {};},
    auth:function(){ return {setPersistence:function(){},onAuthStateChanged:function(cb){ cb({uid:'u-teste',email:'teste@teste.claude',emailVerified:true}); },signOut:function(){return Promise.resolve();}}; },
    firestore:function(){return db;}};
  c.firebase.auth.Auth={Persistence:{LOCAL:1,NONE:0}};
  c.firebase.firestore.FieldValue={serverTimestamp:function(){return 'ts';},delete:function(){return {__del:1};}};
  c.firebase.firestore.FieldPath=FieldPath;
  c.AGRACTA_FIREBASE_CONFIG={apiKey:'x',authDomain:'d',projectId:'p',appId:'a'};
  vm.createContext(c);
  ['vendor/avaliacao-core.js','vendor/formulas-core.js','vendor/arm-core.js'].forEach(function(f){ vm.runInContext(fs.readFileSync(AG+f,'utf8'),c,{filename:f}); });
  vm.runInContext(require('./_fonte_app.cjs')(),c,{filename:'app.js'});
  vm.runInContext(fs.readFileSync(AG+'firebase-sync.js','utf8'),c,{filename:'firebase-sync.js'});
  require('./_formulario_prompt.cjs')(c);   /* nome novo da coluna: campo do app, respondido pelo prompt do teste */
  vm.runInContext('data='+JSON.stringify(estado)+';',c);
  return c;
}
var falhas=0; function eq(a,b,msg){ var ok=(String(a)===String(b)); console.log((ok?'  ok   ':'  FALHA ')+msg+(ok?'':'  (esperado '+b+', veio '+a+')')); if(!ok) falhas++; }
function R(js){ return vm.runInContext(js,A); }

var estudo={id:'S',codigo:'TESTE-PROD-01',numRepeticoes:2,protocolo:{tamanhoParcela:'5 x 3 m'},
  tratamentos:[{id:'T1',produto:'Testemunha TESTE'},{id:'T2',produto:'Produto TESTE'}],audit:[],
  avaliacoes:[{id:'A1',data:'2026-03-05',tipo:'Produção',variaveis:['Peso da parcela (g)'],tipos:{'Peso da parcela (g)':'numero'},varcfg:{'Peso da parcela (g)':{sentido:'maior'}},notas:{}}]};
var A=aparelho({Q1:{cultura:'soja',estudos:[estudo]}});
R("LOCAIS={L1:{nome:'E'}}; QLOCAL={Q1:'L1'}; curV='Q1'; curSid='S'; editingAvId='A1';"+
  "_avGrid={variaveis:['Peso da parcela (g)'],tipos:{'Peso da parcela (g)':'numero'},notas:{},meta:{},varcfg:{'Peso da parcela (g)':{sentido:'maior'}},bruto:{}};");
R("document={getElementById:function(){return null;},querySelector:function(){return null;},querySelectorAll:function(){return [];},createElement:function(){return {style:{},setAttribute:function(){},appendChild:function(){}};},addEventListener:function(){},body:{appendChild:function(){}},head:{appendChild:function(){}}}; renderAvGrid=function(){}; window.__toasts=[]; _stxToast=function(t){ window.__toasts.push(t); };");
var rows=JSON.parse(R("JSON.stringify(_avRowsForStudy(_avStudy(),false).map(function(r){return r.key;}))"));
eq(rows.length,4,'2 tratamentos × 2 repetições = 4 parcelas');

console.log('\n[1] modelo da produtividade corrigida');
R("avFormulaNova();");
eq(R("_avForm.prod.massa"),'Peso da parcela (g)','a coluna de massa já existente é a sugerida');
eq(R("_avForm.prod.umidade"),'__novo__','sem coluna de umidade, sugere criar uma');
eq(R("_avForm.prod.area"),'15','a área sugerida vem do tamanho da parcela do protocolo (5 x 3 m)');
R("_avForm.prod.area='12'; avFormConfirmar();");
var N='Produtividade corrigida (kg/ha)';
eq(R("_avGrid.variaveis.join('|')"),'Peso da parcela (g)|Umidade dos grãos (%)|'+N,'entram a umidade (para lançar) e a calculada');
eq(R("_avGrid.varcfg['"+N+"'].formula"),'umid([Peso da parcela (g)]; [Umidade dos grãos (%)]; 13) / 1000 * 10000 / 12','a fórmula fica gravada na variável');
eq(R("_avGrid.tipos['"+N+"']"),'numero','a calculada é uma medida (número)');
eq(R("_avGrid.varcfg['"+N+"'].sentido"),'maior','maior produtividade = melhor');
eq(R("_avGrid.tipos['Umidade dos grãos (%)']"),'pct','umidade em %');
eq(R("/Coluna calculada/.test(JSON.stringify(data.Q1.estudos[0].audit))"),'true','vai para a trilha do estudo');
eq(R("_avEhFormula(data.Q1.estudos[0].avaliacoes[0],'"+N+"')"),'true','a avaliação gravada leva a fórmula (autosave)');

console.log('\n[2] cálculo por parcela');
var k1=rows[0], k2=rows[1];
R("_avSetCell('"+k1+"','Peso da parcela (g)','4500');");
eq(R("_avGrid.notas['"+k1+"']['"+N+"']||''"),'','sem umidade, a calculada fica vazia');
eq(R("_avFormulaMotivo['"+k1+"']['"+N+"']"),'falta Umidade dos grãos (%)','e diz o que falta');
R("_avSetCell('"+k1+"','Umidade dos grãos (%)','18,2');");
eq(R("_avGrid.notas['"+k1+"']['"+N+"']"),'3525.9','4500 g a 18,2% em 12 m² = 3525,9 kg/ha a 13%');
eq(R("!!(_avGrid.meta['"+k1+"']['"+N+"']&&_avGrid.meta['"+k1+"']['"+N+"'].ts)"),'true','a célula calculada ganha carimbo, como qualquer célula (mescla entre aparelhos)');
eq(R("data.Q1.estudos[0].avaliacoes[0].notas['"+k1+"']['"+N+"']"),'3525.9','e chega à avaliação gravada');
R("_avSetCell('"+k1+"','Umidade dos grãos (%)','13');");
eq(R("_avGrid.notas['"+k1+"']['"+N+"']"),'3750','umidade já em 13%: só a conversão de área (4,5 kg em 12 m²)');
R("_avSetCell('"+k2+"','Peso da parcela (g)','4000'); _avSetCell('"+k2+"','Umidade dos grãos (%)','120');");
eq(R("_avGrid.notas['"+k2+"']['"+N+"']||''"),'','umidade 120% é recusada na digitação; a calculada não inventa');
R("_avGrid.notas['"+k2+"']['Umidade dos grãos (%)']='15'; _avSyncInputs();");
eq(R("_avGrid.notas['"+k2+"']['"+N+"']"),String(Math.round(4*85/87*10000/12*10)/10),'gravação pelo caminho do Salvar também recalcula');

console.log('\n[3] a célula não se digita');
var html=R("_avCellHtml(_avRowsForStudy(_avStudy(),false)[0],'"+N+"')");
eq(/<input/.test(html),false,'a célula calculada não tem campo de digitar');
eq(/av-formula/.test(html)&&/3\.750|3750/.test(html.replace(/\./g,'')),true,'mostra o valor');
eq(R("_avAutoSteps().filter(function(s){return s.v==='"+N+"';}).length"),0,'o modo automático pula a calculada');
eq(R("_avAutoSteps().length"),8,'e passa pelas duas colunas digitadas nas 4 parcelas');
R("_avAuto.on=true; _avAuto.pos=0;");
eq((R("renderAvAutoBox()").match(/av-auto-vars[\s\S]*?<\/b><\/div><\/div>/)||[''])[0].split('<b>').length-1,2,'a faixa de variáveis do modo automático mostra só as duas colunas digitadas');
R("_avAuto.on=false;");
eq(/cfg\.tipo==='pct' && !\/%\/\.test\(v\)/.test(fs.readFileSync(AG+'modulos/avaliacao.js','utf8')),true,'cabeçalho: coluna de % cujo nome já tem "%" não ganha outro "%"');
R("avTipoCol('"+N+"');");
eq(R("_avGrid.tipos['"+N+"']"),'numero','trocar o tipo da calculada é recusado');

console.log('\n[4] fórmula livre');
R("avFormulaNova(); _avForm.modo='livre'; _avForm.livre={nome:'Massa seca (g)',formula:'[Peso da parcela (g)] * (1 - [Umidade dos grãos (%)]/100',casas:'1',sentido:'maior'};");
eq(R("_avFormMontar().erro"),'Faltou fechar um parêntese.','erro de digitação aparece antes de gravar');
R("_avForm.livre.formula='[Peso da parcela] * 2';");
eq(/Não há coluna "Peso da parcela"/.test(R("_avFormMontar().erro")),true,'coluna que não existe é recusada');
R("_avForm.livre.formula='[Massa seca (g)] + 1';");
eq(R("_avFormMontar().erro"),'A fórmula não pode usar a própria coluna.','nem a própria coluna');
R("_avForm.livre.nome='"+N+"'; _avForm.livre.formula='1';");
eq(/Já existe/.test(R("_avFormMontar().erro")),true,'nome repetido é recusado');
R("_avForm.livre.nome='Massa seca (g)'; _avForm.livre.formula='[Peso da parcela (g)] * (1 - [Umidade dos grãos (%)]/100)'; avFormConfirmar();");
eq(R("_avGrid.notas['"+k1+"']['Massa seca (g)']"),'3915','4500 × (1 − 0,13) = 3915 g');
R("avFormulaEditar('Massa seca (g)'); _avForm.livre.formula='[Peso da parcela (g)] * (100 - [Umidade dos grãos (%)]) / 100 / 1000'; _avForm.livre.casas='3'; avFormConfirmar();");
eq(R("_avGrid.notas['"+k1+"']['Massa seca (g)']"),'3.915','trocar a fórmula recalcula');
eq(R("/Fórmula de variável/.test(JSON.stringify(data.Q1.estudos[0].audit))"),'true','e a troca vai para a trilha');

console.log('\n[5] renomear e remover a coluna de entrada');
R("prompt=function(){ return 'Massa colhida (g)'; }; avRenameCol('Peso da parcela (g)');");
eq(R("_avGrid.varcfg['"+N+"'].formula.indexOf('[Massa colhida (g)]')>=0"),'true','o nome novo entra na fórmula');
eq(R("_avGrid.varcfg['Massa seca (g)'].formula.indexOf('[Peso da parcela (g)]')"),'-1','em todas as fórmulas');
R("_avSyncInputs();");
eq(R("_avGrid.notas['"+k1+"']['"+N+"']"),'3750','e a conta continua saindo');
var perguntas=0; R("confirm=function(t){ window.__pergunta=t; return false; };");
R("avDelCol('Umidade dos grãos (%)');");
eq(R("_avGrid.variaveis.indexOf('Umidade dos grãos (%)')>=0"),'true','remover a coluna usada pela fórmula pergunta antes (e "não" mantém)');
eq(/Produtividade corrigida/.test(R("window.__pergunta")),true,'a pergunta diz quem usa a coluna');
R("confirm=function(){ return true; }; avDelCol('Umidade dos grãos (%)'); _avSyncInputs();");
eq(R("_avGrid.notas['"+k1+"']['"+N+"']"),'','sem a umidade, a calculada esvazia (não fica o número velho)');
eq(R("_avFormulaMotivo['"+k1+"']['"+N+"']"),'falta Umidade dos grãos (%)','e diz por quê');

console.log('\n[6] estatística, triagem forense e ARM');
/* um estudo completo para a estatística: 2 tratamentos × 2 repetições */
R("var _e=data.Q1.estudos[0], _a=_e.avaliacoes[0]; _a.variaveis=['Peso (g)','U (%)','Prod']; _a.tipos={'Peso (g)':'numero','U (%)':'pct',Prod:'numero'};"+
  "_a.varcfg={Prod:{formula:'umid([Peso (g)]; [U (%)]; 13) / 1000 * 10000 / 12',casas:1,sentido:'maior'}}; _a.notas={};"+
  JSON.stringify(rows)+".forEach(function(k,i){ _a.notas[k]={'Peso (g)':String(4000+i*250),'U (%)':'15',Prod:String(1000+i)}; });");
var jobs=JSON.parse(R("JSON.stringify(_bioestatJobs('Q1',data.Q1.estudos[0]).map(function(j){return {v:j.variavel,t:j.tipo,c:!!j.calculada};}))"));
var jp=jobs.filter(function(j){return j.v==='Prod';})[0];
eq(!!jp,true,'a calculada entra na análise estatística');
eq(jp&&jp.t,'numero','como medida contínua');
eq(jp&&jp.c,true,'marcada como calculada');
var forense=JSON.parse(R("JSON.stringify(_bioestatJobsForense('Q1',data.Q1.estudos[0]).map(function(j){return j.variavel;}))"));
eq(forense.indexOf('Prod'),-1,'a triagem forense deixa a calculada de fora');
eq(forense.indexOf('Peso (g)')>=0,true,'e tria as colunas digitadas');
var desc=R("ArmCore.montar({estudo:{codigo:'TESTE'},tratamentos:[{num:1,id:'T1'},{num:2,id:'T2'}],parcelas:"+JSON.stringify(rows.map(function(k,i){return {key:k,tratId:i%2?'T2':'T1',tratNum:i%2?2:1,rep:i<2?1:2};}))+
  ",avaliacoes:[{data:'2026-03-05',variaveis:[{nome:'Produtividade corrigida (kg/ha)',tipo:'numero',formula:'umid([P]; [U]; 13)',valores:"+JSON.stringify(rows.reduce(function(o,k,i){o[k]=1000+i;return o;},{}))+"}]}]}).abas.map(function(a){return JSON.stringify(a.aoa);}).join('')");
eq(/calculada pela fórmula umid/.test(desc),true,'a exportação para o ARM descreve a fórmula');
eq(/"kg\/ha"/.test(desc),true,'e sugere a unidade kg/ha pelo nome');

console.log('\n[7] carregamento');
var idx=fs.readFileSync(AG+'index.html','utf8'), sw=fs.readFileSync(AG+'sw.js','utf8');
eq(/<script src="vendor\/formulas-core\.js\?v=\d+"><\/script>/.test(idx),true,'o motor está no index.html');
eq(idx.indexOf('vendor/formulas-core.js')<idx.indexOf('modulos/formulas-avaliacao.js'),true,'o motor carrega antes da tela');
eq(idx.indexOf('modulos/avaliacao.js')<idx.indexOf('modulos/formulas-avaliacao.js')&&idx.indexOf('modulos/formulas-avaliacao.js')<idx.indexOf('app.js?v='),true,'a tela carrega depois da grade e antes do app.js');
eq(sw.indexOf("'./vendor/formulas-core.js?v=")>0&&sw.indexOf("'./modulos/formulas-avaliacao.js?v=")>0,true,'os dois estão no pré-cache (funciona sem sinal)');
var modSrc=fs.readFileSync(AG+'modulos/formulas-avaliacao.js','utf8');
eq(/localStorage|getItem\(/.test(modSrc.replace(/\/\*[\s\S]*?\*\//g,'')),false,'a tela não lê o aparelho');

console.log('\n[8] a janela, num DOM de verdade');
(function(){
  var JSDOM; try{ JSDOM=require('jsdom').JSDOM; }catch(e){ console.log('PULADO: jsdom não está instalado (npm install jsdom para rodar esta parte).'); return; }
  var dom=new JSDOM('<!doctype html><html><head></head><body><fieldset id="avFs"><div id="avGridWrap"></div></fieldset></body></html>',{url:'https://agracta.test',runScripts:'dangerously'}); /* os onclick/onchange da janela rodam */
  var w=dom.window, d=w.document;
  w.eval(fs.readFileSync(AG+'vendor/formulas-core.js','utf8'));
  w.eval(fs.readFileSync(AG+'modulos/formulas-avaliacao.js','utf8'));
  w.esc=function(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  w._vBR=function(x){ return String(x).replace('.',','); };
  w.eval("var _avGrid={variaveis:['Peso (g)','Umidade (%)'],tipos:{'Peso (g)':'numero','Umidade (%)':'pct'},notas:{T1R1:{'Peso (g)':'4500','Umidade (%)':'18.2'}},meta:{},varcfg:{},bruto:{}}; var editingAvId='A1';");
  var st={id:'S',protocolo:{tamanhoParcela:'6 x 2 m'},avaliacoes:[],audit:[]};
  var rows=[{key:'T1R1',tratId:'T1',rep:1,label:'T1A'},{key:'T2R1',tratId:'T2',rep:1,label:'T2A'}];
  w._avStudy=function(){ return st; }; w._avRowsForStudy=function(){ return rows; };
  w._avNota=function(g,rw,v){ var x=(g.notas[rw.key]||{})[v]; return x==null?'':x; };
  w._parseParcelaDim=function(t){ var m=/([\d,.]+)\s*x\s*([\d,.]+)/.exec(t||''); return m?{comprimento:+m[1].replace(',','.'),largura:+m[2].replace(',','.')}:null; };
  w._avCss=function(){}; w._avSyncInputs=function(){}; w._agoraTS=function(){ return 1; }; w._avTouchCell=function(){};
  var gravou=0, desenhou=0, toasts=[]; w._avPersistNow=function(){ gravou++; }; w.renderAvGrid=function(){ desenhou++; }; w._stxToast=function(t){ toasts.push(t); };
  w.logStudyAuditInObject=function(s,a,det){ s.audit.push({action:a,details:det}); }; w.estudoFinalizado=function(){ return false; };
  w.confirm=function(){ return true; };
  w.avFormulaNova();
  var m=d.getElementById('avFormModal');
  eq(!!m&&m.style.display,'flex','a janela abre');
  eq(d.getElementById('avfMassa').value,'Peso (g)','a massa vem da coluna existente');
  eq(d.getElementById('avfUmid').value,'Umidade (%)','a umidade também');
  eq(d.getElementById('avfArea').value,'12','a área vem do protocolo (6 x 2 m)');
  eq(/umid\(\[Peso \(g\)\]; \[Umidade \(%\)\]; 13\) \/ 1000 \* 10000 \/ 12/.test(d.getElementById('avfPrev').textContent),true,'a prévia mostra a fórmula');
  eq(/T1A: 3525,9/.test(d.getElementById('avfPrev').textContent),true,'e o valor de uma parcela já lançada');
  var sel=d.getElementById('avfSaida'); sel.value='sc/ha'; sel.dispatchEvent(new w.Event('change'));
  eq(!!d.getElementById('avfSaca'),true,'sacas/ha mostra o peso da saca');
  var area=d.getElementById('avfArea'); area.value=''; area.dispatchEvent(new w.Event('input'));
  eq(/área colhida/.test(d.getElementById('avfPrev').textContent),true,'sem área, a prévia diz o que falta');
  d.querySelector('.avcol-ok').click();
  eq(_len(w._avGrid.variaveis),2,'com erro, nada é gravado');
  area=d.getElementById('avfArea'); area.value='12'; area.dispatchEvent(new w.Event('input'));
  var um=d.getElementById('avfUmid'); um.value='__fixa__'; um.dispatchEvent(new w.Event('change'));
  var uf=d.getElementById('avfUmidFixa'); eq(!!uf,true,'umidade única pede o valor');
  uf.value='14'; uf.dispatchEvent(new w.Event('input'));
  d.querySelector('.avcol-ok').click();
  eq(w._avGrid.variaveis.join('|'),'Peso (g)|Umidade (%)|Produtividade corrigida (sc/ha)','confirmar cria a coluna');
  eq(w._avGrid.varcfg['Produtividade corrigida (sc/ha)'].formula,'umid([Peso (g)]; 14; 13) / 1000 * 10000 / 12 / 60','com a umidade única na fórmula');
  eq(m.style.display,'none','e fecha a janela');
  eq(gravou>0&&desenhou>0,true,'grava e redesenha a grade');
  eq(w._avGrid.notas.T1R1['Produtividade corrigida (sc/ha)'],String(Math.round(4.5*86/87*10000/12/60*100)/100),'a parcela já sai calculada');
  /* fórmula livre pelos botões das colunas */
  w.avFormulaNova(); d.querySelectorAll('.avf-aba')[1].click();
  d.getElementById('avfNome').value='Dobro'; d.getElementById('avfNome').dispatchEvent(new w.Event('input'));
  d.querySelector('.avf-col[data-col="Peso (g)"]').click();
  var ex=d.getElementById('avfExpr'); eq(ex.value,'[Peso (g)]','tocar na coluna escreve o nome entre colchetes');
  ex.value=ex.value+' * 2'; ex.dispatchEvent(new w.Event('input'));
  d.querySelector('.avcol-ok').click();
  eq(w._avGrid.notas.T1R1.Dobro,'9000','fórmula livre gravada e calculada');
  /* travada: não abre */
  d.getElementById('avFs').disabled=true; w.avFormulaNova();
  eq(toasts[toasts.length-1],'Avaliação travada. Destrave para editar.','grade travada não abre a janela');
  function _len(a){ return a.length; }
})();

if(falhas){ console.log('\n'+falhas+' falha(s).'); process.exitCode=1; }
else console.log('\nColunas calculadas na grade: modelo de produtividade, cálculo por parcela, fórmula livre, renomear/remover, estatística, forense e ARM OK.');
