/* Revisão do código (lote 3): acesso, papéis e trilha — o lado do app.
 * As regras do banco estão em tests/revisao-rules.cjs (emulador).
 * Rodar: node tests/test_revisao_lote3.js */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
const app=require('./_fonte_app.cjs')(),sync=fs.readFileSync('firebase-sync.js','utf8');
function pega(src,nome){
  const i=src.indexOf('function '+nome+'(');assert(i>=0,'não achei '+nome);
  let j=i,d=0,viu=false;
  for(;j<src.length;j++){if(src[j]==='{'){d++;viu=true;}else if(src[j]==='}'){d--;if(viu&&d===0){j++;break;}}}
  return src.slice(i,j);
}

/* --- firebase-sync.js num contexto mínimo --- */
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

/* 1. Lápides da biblioteca de randomizações chegam à nuvem e voltam dela. */
const st={data:{__config:{}},randomizacoes:[{id:'R2'}],_deletedRandomizacoes:{R1:1700000000000}};
const flat=F.splitState(st);
ok(flat.config.main.deletedRandomizacoes&&flat.config.main.deletedRandomizacoes.R1===1700000000000,'lápide de randomização vai em config/main');
const volta=F.buildState(flat,{rev:3});
ok(volta._deletedRandomizacoes&&volta._deletedRandomizacoes.R1===1700000000000,'e volta da nuvem para o aparelho');

/* 2. Pacote P2P: ações de papel ficam como estão neste aparelho. */
const FIN={em:'2026-10-16T10:00:00.000Z',por:'dir@x'};
const atual={data:{__config:{restoreGeneration:5},Q1:{_deletedStudies:{X:1},estudos:[
  {id:'S1',cultura:'Soja',finalizacao:FIN,_deletedAvaliacoes:{V1:1}},
  {id:'S2',cultura:'Milho'}]}}};
const recebido={data:{__config:{restoreGeneration:99999999999999},Q1:{_deletedStudies:{X:1,S2:5},estudos:[
  {id:'S1',cultura:'Soja (editada)',_deletedAvaliacoes:{V1:1,V2:9}},
  {id:'S2',cultura:'Milho',finalizacao:FIN,protocoloVivo:{status:'aprovado',versao:1}},
  {id:'S3',cultura:'Trigo',finalizacao:FIN}]}}};
F.p2pSemPapel(recebido,atual);
const [r1,r2,r3]=recebido.data.Q1.estudos;
ok(recebido.data.__config.restoreGeneration===5,'P2P não força restauração');
ok(JSON.stringify(recebido.data.Q1._deletedStudies)==='{"X":1}','P2P não traz lápide de estudo');
ok(r1.finalizacao&&r1.finalizacao.em===FIN.em,'P2P não reabre (a finalização daqui fica)');
ok(JSON.stringify(r1._deletedAvaliacoes)==='{"V1":1}','P2P não traz lápide de avaliação');
ok(r1.cultura==='Soja (editada)','edição comum continua viajando');
ok(!r2.finalizacao&&!r2.protocoloVivo,'P2P não finaliza nem aprova');
ok(!r3.finalizacao&&r3.cultura==='Trigo','estudo novo chega, sem finalização');

/* 3. Item 10: a lista de config/main não cria cadastro. */
const sincroniza=pega(sync,'syncAllowedUsersToMembers');
ok(!/\.set\s*\(/.test(sincroniza),'syncAllowedUsersToMembers não grava members');
ok(/__agractaMembrosPendentes/.test(sincroniza),'só aponta os e-mails sem cadastro');

/* 4. Item 2: login já existente não é sucesso automático. */
const criar=sync.slice(sync.indexOf('window._invocarCriarTecnico'),sync.indexOf('window.redefinirSenhaTecnico'));
const ramo=criar.slice(criar.indexOf("'auth/email-already-in-use'"));
ok(/members'\)\.doc\(email\)\.get\(\)/.test(ramo)&&/confirm\(/.test(ramo),'e-mail com login: confere cadastro e pede confirmação');
ok(!/Conta existente reativada/.test(criar),'não anuncia "conta reativada"');

/* 5. Item 12: "Reabertura" só na trilha, com os dois lados fechados, não reabre. */
const ctx={};vm.createContext(ctx);
['_mergeCarimbo','_mescla2','_vivoTomb','_mergeById','_mergeTombs','_mergeTrilha','_mergeAplicacao','_mergeMemorias','_varsMapa','_varsLista','_celTs','_celTsLeitor','_mergeAval','_mergeCondInicial','_estadoFechamentoPelaTrilha','_mergeLista','_ordenaPor','_mergePerdidas','_mergeRegistrosDoEstudo'].forEach(f=>vm.runInContext(pega(app,f),ctx));
vm.runInContext(require('./_mescla_campos.cjs')(app),ctx);
['avDupla','avAvaliadores','avConsolidar','_avNum'].forEach(f=>vm.runInContext(pega(app,f),ctx));
vm.runInContext("var APL_REGISTROS=[];var AV_AVALIADORES=['A','B'];",ctx);
const eFin={ts:1000,iso:'x',action:'Finalização do Estudo'},eReab={ts:2000,iso:'y',action:'Reabertura do Estudo'};
const base=()=>({id:'S1',tratamentos:[{id:'T1'}],avaliacoes:[],aplicacoes:[]});
const forjado=Object.assign(base(),{_ts:3000,finalizacao:FIN,audit:[eFin,eReab]});
const nuvem=Object.assign(base(),{_ts:1000,finalizacao:FIN,audit:[eFin]});
for(const [a,b] of [[forjado,nuvem],[nuvem,forjado]]){
  const m=ctx._mergeStudy(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));
  ok(m.finalizacao&&m.finalizacao.em===FIN.em,'reabertura só na trilha não apaga a finalização');
}
const reaberto=Object.assign(base(),{_ts:3000,audit:[eFin,eReab]});
for(const [a,b] of [[reaberto,nuvem],[nuvem,reaberto]]){
  const m=ctx._mergeStudy(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));
  ok(m.finalizacao===undefined,'reabertura de verdade (um lado sem finalização) continua valendo');
}

/* 6. Item 25: restauração vinda da nuvem guarda cópia antes. */
ok(/if\(restored\)\{ try\{ safetyBackup\(/.test(pega(app,'cloudApply')),'restauração de outro aparelho: cópia local antes');

/* 7. Item 28: par P2P revalidado quando a presença lida vence (601; era a cada 2 min). */
let adianta=0;class Relogio extends Date{static now(){return Date.now()+adianta;}}
class Em{constructor(){this.l={};}on(k,f){(this.l[k]||=[]).push(f);}emit(k,v){for(const f of this.l[k]||[])f(v);}}
const peers=[],intervals=[],events={};let valido=true;
class Conn extends Em{constructor(p){super();this.peer=p;this.open=false;this.closed=0;this.frames=[];}close(){this.closed++;this.emit('close');}send(f){this.frames.push(f);}}
class Peer extends Em{constructor(id){super();this.id=id;this.conns=[];peers.push(this);}connect(id){const c=new Conn(id);this.conns.push(c);return c;}destroy(){}}
const pc={console,Promise,Date:Relogio,Math,crypto:require('node:crypto').webcrypto,TextEncoder,Uint8Array,Peer,
  document:{hidden:false,addEventListener(){}},
  setInterval:(fn,ms)=>{const t={fn,ms};intervals.push(t);return t;},clearInterval(){},
  setTimeout:()=>({}),clearTimeout(){},addEventListener:(k,f)=>events[k]=f,
  AgractaBundleEngine:{canStart:()=>true,registerPeer:()=>Promise.resolve(),removePeer:()=>Promise.resolve(),
    peerPresenceToken:()=>Promise.resolve('tok-'+'x'.repeat(40)),verifyPeer:()=>Promise.resolve(valido),refreshPeer:()=>Promise.resolve(),getCurrentBundle:()=>Promise.resolve({})}};
pc.window=pc;vm.createContext(pc);vm.runInContext(fs.readFileSync('p2p-sync.js','utf8'),pc);
const flush=async()=>{for(let k=0;k<3;k++){for(let i=0;i<12;i++)await Promise.resolve();await new Promise(r=>setTimeout(r,5));}};
(async()=>{
  events['agracta:cloud-ready']();await flush();const p=peers[0];p.emit('open',p.id);await flush();
  const conn=p.conns[0];conn.open=true;conn.emit('open');
  await flush();
  const des=conn.frames.map(f=>JSON.parse(f.d)).find(m=>m.type==='CHALLENGE');
  const prova=require('node:crypto').createHash('sha256').update(['agracta-p2p-prova-v2','tok-'+'x'.repeat(40),des.nonce,p.id,conn.peer].join('|')).digest('hex');
  conn.emit('data',{t:'MSG',d:JSON.stringify({type:'PROOF',nonce:des.nonce,proof:prova})});await flush();
  ok(pc.AgractaP2P.status().connectedPeers===1,'par autenticado pelo desafio');
  const pres=intervals.find(t=>t.ms===60000);
  adianta+=61000;pres.fn();await flush();
  ok(conn.closed===0,'par ainda válido continua conectado');
  valido=false;adianta+=61000;pres.fn();await flush();
  ok(conn.closed===1,'par que deixou de valer (desativado, fora do horário) é desconectado');
  console.log('revisão (lote 3): '+n+' verificações OK.');
})().catch(e=>{console.error(e);process.exitCode=1;});
