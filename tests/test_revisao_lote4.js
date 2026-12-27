/* Revisão do código (lote 4): campo e telas.
 * Rodar: node tests/test_revisao_lote4.js */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
const app=require('./_fonte_app.cjs')();
function pega(src,nome){
  const i=src.indexOf('function '+nome+'(');assert(i>=0,'não achei '+nome);
  let j=i,d=0,viu=false;
  for(;j<src.length;j++){if(src[j]==='{'){d++;viu=true;}else if(src[j]==='}'){d--;if(viu&&d===0){j++;break;}}}
  return src.slice(i,j);
}
const J=o=>JSON.parse(JSON.stringify(o));

/* 1. Item 6: coluna removida ou renomeada não volta na mescla. */
const ctx={};vm.createContext(ctx);
vm.runInContext(require('./_mescla_campos.cjs')(app),ctx);
['_mergeCarimbo','_mescla2','_mergeTombs','_varsMapa','_varsLista','_celTs','_celTsLeitor','_mergeAval','avDupla','avAvaliadores','avConsolidar','_avNum'].forEach(f=>vm.runInContext(pega(app,f),ctx));
vm.runInContext("var AV_AVALIADORES=['A','B'];",ctx);
const velho={id:'A1',_ts:100,variaveis:['Sev','Inc'],tipos:{Sev:'pct',Inc:'pct'},
  notas:{T1R1:{Sev:'10',Inc:'50'}},notasMeta:{T1R1:{Sev:{ts:90},Inc:{ts:90}}}};
const semInc={id:'A1',_ts:200,variaveis:['Sev'],tipos:{Sev:'pct'},notas:{T1R1:{Sev:'10'}},notasMeta:{T1R1:{Sev:{ts:90}}},_varsDel:[{v:'Inc',ts:200}]};
for(const [a,b] of [[velho,semInc],[semInc,velho]]){
  const m=ctx._mergeAval(J(a),J(b));
  ok(m.variaveis.indexOf('Inc')<0&&!('Inc' in m.notas.T1R1)&&!('Inc' in m.tipos),'coluna removida não volta da outra cópia');
}
const renomeada={id:'A1',_ts:300,variaveis:['Sev (%)','Inc'],tipos:{'Sev (%)':'pct',Inc:'pct'},
  notas:{T1R1:{'Sev (%)':'10',Inc:'50'}},notasMeta:{T1R1:{'Sev (%)':{ts:90},Inc:{ts:90}}},
  _varsDel:[{v:'Sev',ts:300}],_varsAdd:[{v:'Sev (%)',ts:300}]};
for(const [a,b] of [[velho,renomeada],[renomeada,velho]]){
  const m=ctx._mergeAval(J(a),J(b));
  ok(JSON.stringify(m.variaveis.slice().sort())==='["Inc","Sev (%)"]','renomear não duplica a coluna');
  ok(m.notas.T1R1['Sev (%)']==='10'&&!('Sev' in m.notas.T1R1),'valores só no nome novo');
}
/* Célula gravada depois da remoção, num aparelho que não sabia dela: a coluna fica. */
const lancouDepois=J(velho);lancouDepois.notasMeta.T1R1.Inc={ts:500};lancouDepois.notas.T1R1.Inc='60';
ok(ctx._mergeAval(J(lancouDepois),J(semInc)).variaveis.indexOf('Inc')>=0,'leitura posterior à remoção não se perde');
/* Readicionar depois de remover vale. */
const readicionada=J(semInc);readicionada.variaveis.push('Inc');readicionada._varsAdd=[{v:'Inc',ts:400}];
ok(ctx._mergeAval(J(readicionada),J(velho)).variaveis.indexOf('Inc')>=0,'coluna readicionada depois da remoção fica');
ok(/_varsMarca\(a,'_varsDel',name,_tsRen\)/.test(pega(app,'avRenameCol')),'renomear marca o nome antigo em todas as avaliações');
ok(/_avGrid\._varsDel/.test(pega(app,'avDelCol')),'remover marca a lápide');

/* 2. Item 23: documento grande fica de fora; o resto sobe. */
const store={};
const fx={console,Promise,setTimeout,clearTimeout,Date,JSON,Object,Array,String,Number,Math,encodeURIComponent,decodeURIComponent,escape,unescape,Buffer,
  btoa:s=>Buffer.from(s,'binary').toString('base64'),
  localStorage:{getItem:k=>store[k]==null?null:store[k],setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}},
  sessionStorage:{getItem:()=>null,setItem:()=>{}},location:{reload(){}},
  document:{querySelector:()=>null,getElementById:()=>null,addEventListener(){},visibilityState:'visible'},
  addEventListener(){},cloudState:()=>null,cloudPull(){},cloudSave(){}};
fx.window=fx;fx.globalThis=fx;vm.createContext(fx);
vm.runInContext(fs.readFileSync('vendor/versoes-core.js','utf8'),fx);
vm.runInContext(fs.readFileSync('firebase-sync.js','utf8'),fx);
const grande={id:'E1',data:{codigo:'E-GRANDE',audit:'x'.repeat(1100000)}},pequeno={id:'E2',data:{codigo:'E2'}};
const r=fx.AgractaFirebase.semGrandes({estudos:{E1:grande,E2:pequeno},quadras:{}},{estudos:{E1:{id:'E1',data:{codigo:'E-GRANDE'}}},quadras:{}});
ok(r.retidos.length===1&&r.retidos[0].id==='E1','estudo acima de 1 MB é retido');
ok(r.flat.estudos.E2===pequeno,'o resto segue para o envio');
ok(r.flat.estudos.E1.data.audit===undefined,'no envio, o retido fica como está na nuvem');
const sync=fs.readFileSync('firebase-sync.js','utf8');
ok(/if\(!grandeDemais\)_agendarNovaTentativa\(\)/.test(sync),'recusa por tamanho não repete a cada 60 s');

/* 3. Item 15: voltar fecha a folha de cima, não o app. */
function dom(){
  const els={};
  const mk=(id,cls,disp)=>{const e={id,hidden:false,style:{display:disp||''},value:'',classList:{s:new Set(cls||[]),contains(c){return this.s.has(c);},add(c){this.s.add(c);},remove(c){this.s.delete(c);}}};els[id]=e;return e;};
  return {els,mk,getElementById:id=>els[id]||null,addEventListener(){},removeEventListener(){}};
}
const D=dom(),hist=[],ouv={};let voltou=0,perguntou=0,resposta=true;
const W={document:D,history:{state:null,pushState(st){hist.push(st);this.state=st;},back(){voltou++;}},
  addEventListener:(k,f)=>{ouv[k]=f;},getComputedStyle:e=>({display:e.style.display||'block',visibility:'visible'}),
  confirm:()=>{perguntou++;return resposta;}};
W.window=W;
D.mk('sdOvl',['open']);D.mk('seOvl',['open']);D.mk('noteOvl',[],'none');
W.closeStudyDetail=()=>D.els.sdOvl.classList.remove('open');
W.closeStudyEditV2=()=>D.els.seOvl.classList.remove('open');
vm.createContext(W);vm.runInContext(fs.readFileSync('voltar.js','utf8'),W);
ok(W.AgractaVoltar.folhaDoTopo()==='seOvl','edição do estudo está por cima do detalhe');
resposta=false;ouv.popstate();
ok(perguntou===1&&D.els.seOvl.classList.contains('open'),'com rascunho, pergunta; "não" mantém a edição aberta');
resposta=true;ouv.popstate();
ok(!D.els.seOvl.classList.contains('open')&&D.els.sdOvl.classList.contains('open'),'voltar fecha só a folha de cima');
ok(hist.length>=1&&voltou===0,'a guarda é reposta e o app não sai');
ouv.popstate();ouv.popstate();
ok(voltou===1,'sem nenhuma folha aberta, voltar sai como antes');
const voltaSrc=fs.readFileSync('index.html','utf8').match(/<script src="(voltar\.js\?v=\d+)"><\/script>/);
ok(voltaSrc&&fs.readFileSync('sw.js','utf8').includes("'./"+voltaSrc[1]+"'"),'mesma versão carregada e no pré-cache');

/* 4. Item 30 e observações: foto de volta, mesmos nomes ao criar, editar e no balão. */
const criar=pega(app,'openNoteModal'),editar=pega(app,'editarNota'),balao=pega(app,'getNotePopupHtml');
ok(/id="notePhoto"[^>]*accept="image\/\*"[^>]*capture="environment"[^>]*onchange="handleNotePhoto\(event\)"/.test(criar),'campo de foto no formulário da nota');
ok(/notePhotoStatus/.test(criar)&&/notePhotoPreview/.test(criar),'com estado e prévia');
for(const k of ['titulo','categoria','severidade','recomendacao','descricao'])
  ok(criar.indexOf('NOTA_CAMPOS.'+k)>=0&&/openNoteModal\(n\.lat, n\.lng, n\.id\)/.test(editar),'mesmo nome de campo ao criar e editar (é o mesmo formulário): '+k);
ok(/NOTA_CAMPOS\.severidade/.test(balao)&&/NOTA_CAMPOS\.recomendacao/.test(balao),'o balão usa os mesmos nomes');
ok(!/Talhão/.test(criar)&&/Quadra:/.test(criar),'"quadra", como no resto do app');
const ctx2={};vm.createContext(ctx2);
vm.runInContext(pega(app,'_notaRotulo')+'\n'+pega(app,'_notaCategoriasPlanas'),ctx2);
vm.runInContext(app.slice(app.indexOf('var NOTA_CAMPOS='),app.indexOf('function _notaCategoriasPlanas')),ctx2);
ok(ctx2._notaRotulo(ctx2._notaCategoriasPlanas(),'daninha')==='Planta daninha','uma grafia só para cada opção');

/* 5. Itens 37, 29, 35. */
ok(/esc\(_notaRotulo\(NOTA_SEVERIDADES,n\.severidade\)\)/.test(balao)&&/esc\(_notaRotulo\(NOTA_ACOES,n\.recomendacao\)\)/.test(balao),'severidade e ação escapadas no balão');
ok(/if\(err&&err\.code===1\)/.test(pega(app,'measureGpsToggle')),'medir área: só permissão negada desliga o GPS');
ok(!/renderLocalChip\(/.test(app),'chip do local: chama a função que existe');

console.log('revisão (lote 4): '+n+' verificações OK.');
