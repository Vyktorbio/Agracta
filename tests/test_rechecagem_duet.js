/* Rechecagem do relatório do Claude Duet com o app rodando (versão 01280c1):
 * os exemplos exatos do relatório no código de hoje, e o que ele achou de novo.
 *  - Achado novo: no 1º login de um técnico, o "Local principal" que o app cria
 *    sozinho ia para o workspace.
 *  - 22: pendência de quem saiu não sobe em nome de quem entrou sem perguntar.
 *  -  4: "2,5 x 6,5 m" e "6,5x2,5".
 * O 3 (Scott-Knott com 10; 10,5; 16; 16,5; 60; 61) está em tests/motor_scott_knott.py.
 * Rodar: node tests/test_rechecagem_duet.js */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;console.log('  ok    '+m);};
const app=require('./_fonte_app.cjs')(),sync=fs.readFileSync('firebase-sync.js','utf8');
function pega(src,nome){
  const i=src.indexOf('function '+nome+'(');assert(i>=0,'não achei '+nome);
  let j=i,d=0,viu=false;
  for(;j<src.length;j++){if(src[j]==='{'){d++;viu=true;}else if(src[j]==='}'){d--;if(viu&&d===0){j++;break;}}}
  return src.slice(i,j);
}
const store={};
const fx={console,Promise,setTimeout,clearTimeout,Date,JSON,Object,Array,String,Number,Math,
  encodeURIComponent,decodeURIComponent,escape,unescape,Buffer,
  btoa:s=>Buffer.from(s,'binary').toString('base64'),
  localStorage:{getItem:k=>store[k]==null?null:store[k],setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}},
  sessionStorage:{getItem:()=>null,setItem:()=>{}},location:{reload(){}},
  document:{querySelector:()=>null,getElementById:()=>null,addEventListener(){},visibilityState:'visible'},
  addEventListener(){},cloudState:()=>null,cloudPull(){},cloudSave(){}};
fx.window=fx;fx.globalThis=fx;vm.createContext(fx);vm.runInContext(sync,fx);
const F=fx.AgractaFirebase;

console.log('--- achado novo: o local padrão do 1º login ---');
const auto={nome:'Local principal',centro:[0,0],zoom:16,_auto:true};
let flat=F.splitState({data:{__config:{}},locais:{iracemapolis:auto},locaists:{},qlocal:{}});
ok(Object.keys(flat.locais).length===0,'o padrão criado pelo app, sem uso, não vai para a nuvem');
flat=F.splitState({data:{__config:{}},locais:{iracemapolis:auto},locaists:{},qlocal:{Q1:'iracemapolis'}});
ok(Object.keys(flat.locais).length===1,'com quadra nele, vai (senão a quadra ficaria sem lugar)');
flat=F.splitState({data:{__config:{}},locais:{iracemapolis:auto},locaists:{iracemapolis:5},qlocal:{}});
ok(Object.keys(flat.locais).length===1,'editado por alguém (com carimbo), vai');
flat=F.splitState({data:{__config:{}},locais:{iracemapolis:{nome:'Local principal'}},locaists:{},qlocal:{}});
ok(Object.keys(flat.locais).length===1,'local antigo, sem a marca, continua indo como sempre');

const c={localStorage:fx.localStorage,_agoraTS:()=>77};vm.createContext(c);
vm.runInContext('var HOME_LOCAL="iracemapolis",LOCAIS=null,LOCAIS_TS=null,QNOME_TS={},QLOCAL_TS={};function ensureCfgTS(){LOCAIS_TS=LOCAIS_TS||{};}function saveCfgTS(){}'
  +pega(app,'_localAutoSemUso')+pega(app,'_localAutoSobrando')+pega(app,'_touchLocal'),c);
ok(c._localAutoSobrando({iracemapolis:auto,L2:{nome:'Fazenda'}},{},{}),'chegaram os lugares da nuvem: o padrão sem uso sai do aparelho');
ok(!c._localAutoSobrando({iracemapolis:auto},{},{}),'sozinho, ele fica (o app não abre sem lugar)');
ok(!c._localAutoSobrando({iracemapolis:auto,L2:{}},{Q9:'iracemapolis'},{}),'com quadra, fica');
vm.runInContext('LOCAIS={iracemapolis:{nome:"x",_auto:true}};_touchLocal("iracemapolis")',c);
ok(!('_auto' in vm.runInContext('LOCAIS.iracemapolis',c)),'renomear/editar tira a marca: vira um lugar de verdade');
ok(/_auto:true\}/.test(pega(app,'ensureLocais'))&&/_localAutoSobrando\(LOCAIS,QLOCAL,LOCAIS_TS\)/.test(pega(app,'ensureLocais')),'ensureLocais marca e limpa o padrão');

console.log('\n--- 22: pendência de outra pessoa ---');
const aviso=pega(sync,'_avisarPendenciaDeOutro');
ok(/window\.confirm\(/.test(aviso),'quem entra é perguntado antes de enviar');
ok(/FB\.descartarAlheio=de/.test(aviso)&&/safetyBackup\(/.test(aviso),'recusar guarda uma cópia e marca para não enviar');
ok(/if\(FB\.descartarAlheio\)\{[^\n]*return Promise\.resolve\(false\);\}/.test(pega(sync,'commitState')),'enquanto não leu a nuvem, nada é enviado');
ok(/var semAlheio=!!FB\.descartarAlheio;FB\.descartarAlheio=null;/.test(sync)
  &&/\(!semAlheio&&typeof cloudMerge==='function'\)\?cloudMerge\(current,r\.state\):r\.state/.test(sync),'e a leitura da nuvem fica com o que está lá, sem mesclar a pendência');
/* rodando o aviso */
{
  const ls={};const L={getItem:k=>ls[k]==null?null:ls[k],setItem:(k,v)=>{ls[k]=String(v);},removeItem:k=>{delete ls[k];}};
  const g={localStorage:L,FB:{},backups:[],toasts:[],PENDENTE_DE_KEY:'agracta-pendente-de'};
  g.window=g;g._unsavedChanges=true;g.safetyBackup=m=>g.backups.push(m);g._stxToast=t=>g.toasts.push(t);
  vm.createContext(g);vm.runInContext(aviso,g);
  L.setItem('agracta-pendente-de','ana@x');g.confirm=()=>false;g._avisarPendenciaDeOutro({email:'beto@x'});
  ok(g.FB.descartarAlheio==='ana@x'&&g.backups.length===1&&L.getItem('agracta-pendente-de')==='ana@x','Cancelar: cópia guardada, nada sobe em nome do Beto, e a marca fica até a leitura que descarta');
  g.FB={};L.setItem('agracta-pendente-de','ana@x');g.confirm=()=>true;g._avisarPendenciaDeOutro({email:'beto@x'});
  ok(!g.FB.descartarAlheio&&g.toasts.length===1,'OK: sobe, e o aviso diz que é em nome de quem entrou');
  g.FB={};L.setItem('agracta-pendente-de','ana@x');g.confirm=()=>{throw new Error('não devia perguntar');};g._avisarPendenciaDeOutro({email:'ana@x'});
  ok(L.getItem('agracta-pendente-de')===null,'a própria pessoa voltando: sobe sem perguntar');
  /* Marca velha de quem já enviou tudo: não pergunta à toa. */
  g.FB={};g._unsavedChanges=false;L.setItem('agracta-pendente-de','ana@x');g.confirm=()=>{throw new Error('não devia perguntar');};g._avisarPendenciaDeOutro({email:'beto@x'});
  ok(L.getItem('agracta-pendente-de')===null&&!g.FB.descartarAlheio,'sem pendência, a marca antiga sai sem pergunta');
}
/* Dono da pendência: registrado quando ela nasce (inclusive offline), não só no "Sair". */
{
  const ls={};const L={getItem:k=>ls[k]==null?null:ls[k],setItem:(k,v)=>{ls[k]=String(v);},removeItem:k=>{delete ls[k];}};
  const g={localStorage:L};g.window=g;vm.createContext(g);
  vm.runInContext(pega(fs.readFileSync('modulos/sync-mescla.js','utf8'),'setUnsavedChanges')+pega(fs.readFileSync('modulos/sync-mescla.js','utf8'),'_registrarDonoDaPendencia'),g);
  g._authUser={email:'Ana@X',offline:true};g.setUnsavedChanges(true);
  ok(L.getItem('agracta-pendente-de')==='ana@x','pendência nova: guarda quem estava logado (sessão offline também)');
  g._authUser={email:'beto@x'};g.setUnsavedChanges(true);
  ok(L.getItem('agracta-pendente-de')==='ana@x','o primeiro dono fica até a pendência acabar');
  g.setUnsavedChanges(false);
  ok(L.getItem('agracta-pendente-de')===null,'tudo enviado: a marca sai');
  g._authUser=null;g.setUnsavedChanges(true);
  ok(L.getItem('agracta-pendente-de')===null,'sem ninguém logado, não inventa dono');
}
{
  const corpo=pega(sync,'trocarSessao');
  ok(/if\(window\._unsavedChanges && anterior\.email\)/.test(corpo),'sessão que acaba sem outra entrar (horário, Firebase) também guarda o dono');
}

console.log('\n--- 4: medidas da parcela (exemplos do relatório) ---');
const d=vm.runInNewContext(pega(app,'_parseParcelaDim')+';[_parseParcelaDim("2,5 x 6,5 m"),_parseParcelaDim("6,5x2,5")]');
ok(d[0].comprimento===6.5&&d[0].largura===2.5,'"2,5 x 6,5 m" = 6,5 × 2,5');
ok(d[1].comprimento===6.5&&d[1].largura===2.5,'"6,5x2,5" = 6,5 × 2,5');

console.log('\nrechecagem do Duet: '+n+' verificações OK.');
