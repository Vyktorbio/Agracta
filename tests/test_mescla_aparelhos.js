/* Junção entre aparelhos (26/12) — app real, relógio virtual e nuvem falsa.
 *
 * Achados do teste do agente de 26/12/2026 (testes-mcp, itens 10 e 11) e um
 * terceiro da mesma família, achado ao repetir os dois:
 *   10  correção feita depois da nota de um celular adiantado voltava ao valor antigo;
 *   11  leitura dupla: o mapa do avaliador mais novo vencia inteiro e a leitura
 *       lançada em outro aparelho sumia;
 *   T   tirar um tratamento renumera as parcelas, e a nota de cada uma voltava
 *       a ser a da parcela antiga.
 * As conferências marcadas com [antes falhava] falhavam na 6.1.1. */
'use strict';
const vm=require('vm');
const {mundo,ROOT,MIN}=require('./_nuvem_simulada.cjs');
console.error=console.warn=function(){};
const V='Severidade (%)';
let f=0,p=0;const ck=(ok,n,x)=>{if(ok){p++;console.log('  ok    '+n);}else{f++;console.log('  FALHA '+n+(x!=null?' ('+x+')':''));}};
const J=x=>JSON.parse(JSON.stringify(x));
const est=ap=>ap.c.cloudState().data.Q0.estudos[0];
const roda=(ap,s)=>vm.runInContext(s,ap.c);
const nuvAv=(N,id)=>{const k=Object.keys(N.docs).find(k=>k.startsWith(ROOT+'/avaliacoes/')&&JSON.stringify(N.docs[k]).includes('"'+id+'"'));return JSON.stringify(N.docs[k]);};
/* Aparelho adiantado: o relógio dele e o carimbo, sem medição da hora do servidor. */
const adianta=(ap,ms)=>{ap.c.agAcessoRelogio=()=>({desvioMs:ms,conferido:false});};
const abre=(ap,avid,quem)=>{const c=ap.c,a=est(ap).avaliacoes.find(x=>x.id===avid);
 c.document.getElementById=()=>null;c.curV='Q0';c.curSid='S0';c.editingAvId=avid;c.draftAv=null;
 c.avSetQuem(quem||null);const L=quem?c.avAvaliadores(a)[quem]:a;
 c._avGrid={variaveis:a.variaveis.slice(),notas:J(L.notas||{}),tipos:J(a.tipos||{}),meta:J(a.notasMeta||{}),varcfg:J(a.varcfg||{}),bruto:J(L.bruto||{})};return a;};
/* Lança como a grade lança: nota, carimbo da célula e gravação automática. */
const lanca=(ap,avid,cel,val,quem)=>{abre(ap,avid,quem);const c=ap.c;
 (c._avGrid.notas[cel]=c._avGrid.notas[cel]||{})[V]=String(val);c._avTouchCell(cel,V);c._avPersistNow();c.avSetQuem(null);c.save();};
const n1=(ap,cel,i)=>((est(ap).avaliacoes[i||0].notas||{})[cel]||{})[V];
const leit=(ap,q,cel)=>((est(ap).avaliacoes[0].avaliadores[q].notas||{})[cel]||{})[V];
const inicia=async n=>{const x=await mundo(n,{p2p:false});x.aps.forEach(a=>a.abre());await x.m.corre(5000);return x;};
const dupla=async(x)=>{const a=est(x.aps[0]).avaliacoes[0],c=x.aps[0].c;a.duplaLeitura=true;a.notas={};a.notasMeta={};a.avaliadores={A:{nome:'Ana',notas:{},bruto:{}},B:{nome:'Bia',notas:{},bruto:{}}};a._ts=c._agoraTS();c.save();await x.m.corre(MIN);
 lanca(x.aps[0],'av0_0','T1a',40,'A');await x.m.corre(MIN);};

const CENAS={
 async relogioAdiantado(){const x=await inicia(['ana','bia','caio']),{m,N,aps:[a,b,c]}=x;
  adianta(a,10*MIN);lanca(a,'av0_0','T1a',80);await m.corre(MIN);
  ck(n1(b,'T1a')==='80'&&n1(c,'T1a')==='80','nota do celular 10 min adiantado chega aos outros');
  lanca(b,'av0_0','T1a',8);await m.corre(2*MIN);
  a.c.save();a.c.cloudSave();c.c.save();c.c.cloudSave();await m.corre(5*MIN);
  ck([a,b,c].every(z=>n1(z,'T1a')==='8'),'[antes falhava] a correção de depois fica nos três aparelhos',[a,b,c].map(z=>n1(z,'T1a')).join('/'));
  ck(nuvAv(N,'av0_0').includes('"8"'),'[antes falhava] e na nuvem');},
 async relogioAdiantadoOutrosCampos(){const x=await inicia(['ana','bia']),{m,aps:[a,b]}=x;
  adianta(a,10*MIN);
  roda(a,"var s=data.Q0.estudos[0];s.numAplicacoes=7;s._ts=_agoraTS(s._ts);s.avaliacoes[1].obs='antiga';s.avaliacoes[1]._ts=_agoraTS();s.avaliacoes[2]._ts=_agoraTS();save();");
  await m.corre(MIN);
  roda(b,"var s=data.Q0.estudos[0];s.numAplicacoes=4;s._ts=_agoraTS(s._ts);var v=s.avaliacoes[1];v.obs='nova';v._ts=_agoraTS(v._ts);_markDeleted(s,'_deletedAvaliacoes','av0_2');s.avaliacoes=s.avaliacoes.filter(function(q){return q.id!=='av0_2';});save();");
  await m.corre(2*MIN);a.c.save();a.c.cloudSave();await m.corre(5*MIN);
  ck([a,b].every(z=>est(z).numAplicacoes===4),'[antes falhava] campo do estudo corrigido depois fica',[a,b].map(z=>est(z).numAplicacoes).join('/'));
  ck([a,b].every(z=>est(z).avaliacoes.find(q=>q.id==='av0_1').obs==='nova'),'[antes falhava] observação corrigida depois fica');
  ck([a,b].every(z=>!est(z).avaliacoes.some(q=>q.id==='av0_2')),'[antes falhava] avaliação excluída depois não volta');},
 async duplaDoisAparelhos(){const x=await inicia(['ana','caio','bia']),{m,aps:[a,b,c]}=x;await dupla(x);
  /* A sem sinal lança T2a; noutro aparelho a leitura de A em T1a é corrigida. */
  a.rede(false);lanca(a,'av0_0','T2a',9,'A');await m.corre(MIN);
  lanca(b,'av0_0','T1a',44,'A');await m.corre(MIN);lanca(c,'av0_0','T2a',20,'B');await m.corre(MIN);
  a.rede(true);a.c.cloudSave();await m.corre(5*MIN);
  ck([a,b,c].every(z=>leit(z,'A','T2a')==='9'),'[antes falhava] leitura lançada antes, sem sinal, fica',[a,b,c].map(z=>leit(z,'A','T2a')).join('/'));
  ck([a,b,c].every(z=>leit(z,'A','T1a')==='44'),'a correção do outro aparelho fica');
  ck([a,b,c].every(z=>leit(z,'B','T2a')==='20'&&n1(z,'T2a')===14.5),'a leitura de B fica e a média é a dos dois',n1(a,'T2a'));},
 async duplaDepois(){const x=await inicia(['ana','caio']),{m,aps:[a,b]}=x;await dupla(x);
  a.rede(false);await m.corre(1000);lanca(b,'av0_0','T1a',44,'A');await m.corre(MIN);
  lanca(a,'av0_0','T2a',9,'A');await m.corre(MIN);a.rede(true);a.c.cloudSave();await m.corre(5*MIN);
  ck([a,b].every(z=>leit(z,'A','T1a')==='44'),'[antes falhava] correção não é desfeita por leitura posterior em outra parcela',[a,b].map(z=>leit(z,'A','T1a')).join('/'));
  ck([a,b].every(z=>leit(z,'A','T2a')==='9'),'e a leitura posterior fica');
  /* apagar continua valendo nos dois, mesmo com a outra ponta lançando depois */
  a.rede(false);await m.corre(1000);lanca(b,'av0_0','T1a','','A');await m.corre(MIN);lanca(a,'av0_0','T3a',5,'A');await m.corre(MIN);
  a.rede(true);a.c.cloudSave();await m.corre(5*MIN);
  ck([a,b].every(z=>!leit(z,'A','T1a')),'[antes falhava] leitura apagada continua apagada',[a,b].map(z=>leit(z,'A','T1a')).join('/'));
  ck([a,b].every(z=>leit(z,'A','T3a')==='5'&&leit(z,'A','T2a')==='9'),'e as outras ficam');
  const w=x.N.c.commits;await m.corre(30*MIN);ck(x.N.c.commits===w,'nada é regravado depois',x.N.c.commits-w);},
 async tiraTratamento(){const x=await inicia(['ana','bia']),{m,aps:[a,b]}=x;
  roda(a,"var s=data.Q0.estudos[0],v=s.avaliacoes[0];s.tratamentos=['T1','T2','T3','T4'].map(function(i){return {id:i,nome:'P'+i};});v.notas={};v.notasMeta={};"+
   "['T1R1','T2R1','T3R1','T4R1'].forEach(function(k,i){v.notas[k]={'Severidade (%)':String((i+1)*10)};v.notasMeta[k]={'Severidade (%)':{ts:_agoraTS()-i*1000}};});delete v.notas.T3R1['Severidade (%)'];delete v.notasMeta.T3R1;v._ts=_agoraTS();s._ts=_agoraTS();save();");
  await m.corre(MIN);
  ck(n1(b,'T4R1')==='40','quatro tratamentos nos dois aparelhos');
  roda(a,"var s=data.Q0.estudos[0];_remapTratIds(s,{T1:'T1',T2:null,T3:'T2',T4:'T3'});s.tratamentos=s.tratamentos.filter(function(t){return t.id!=='T2';});s.tratamentos.forEach(function(t,i){t.id='T'+(i+1);});s._ts=_agoraTS();save();");
  await m.corre(5*MIN);b.c.save();b.c.cloudSave();await m.corre(5*MIN);
  const r=z=>['T1R1','T2R1','T3R1','T4R1'].map(k=>n1(z,k)||'-').join('/');
  ck(r(a)==='10/-/40/-','[antes falhava] tirar o T2: cada nota segue o seu tratamento',r(a));
  ck(r(b)==='10/-/40/-','[antes falhava] e no outro aparelho',r(b));},
 async tiraTratamentoDupla(){const x=await inicia(['ana','bia']),{m,N,aps:[a,b]}=x;
  roda(a,"var s=data.Q0.estudos[0],v=s.avaliacoes[0];s.tratamentos=['T1','T2','T3'].map(function(i){return {id:i,nome:'P'+i};});v.duplaLeitura=true;v.notas={};v.notasMeta={};v.avaliadores={A:{nome:'',notas:{},bruto:{}},B:{nome:'',notas:{},bruto:{}}};v._ts=_agoraTS();s._ts=_agoraTS();save();");
  ['T1R1','T2R1','T3R1'].forEach((k,i)=>{lanca(a,'av0_0',k,(i+1)*10,'A');});await m.corre(MIN);
  ['T1R1','T3R1'].forEach((k,i)=>{lanca(b,'av0_0',k,12+i*20,'B');});await m.corre(MIN);
  roda(a,"var s=data.Q0.estudos[0];_remapTratIds(s,{T1:'T1',T2:null,T3:'T2'});s.tratamentos=[{id:'T1',nome:'PT1'},{id:'T2',nome:'PT3'}];s._ts=_agoraTS();save();");
  await m.corre(5*MIN);b.c.save();b.c.cloudSave();await m.corre(5*MIN);
  const r=z=>['T1R1','T2R1','T3R1'].map(k=>(leit(z,'A',k)||'-')+'+'+(leit(z,'B',k)||'-')+'='+(n1(z,k)==null?'-':n1(z,k))).join(' ');
  ck(r(a)==='10+12=11 30+32=31 -+-=-','[antes falhava] leitura dupla: as duas leituras seguem o tratamento',r(a));
  ck(r(b)===r(a),'[antes falhava] e no outro aparelho',r(b));
  const w=N.c.commits;await m.corre(30*MIN);ck(N.c.commits===w,'nada é regravado depois',N.c.commits-w);},
 async tiraTratamentoBruto(){const x=await inicia(['ana','bia']),{m,aps:[a,b]}=x;
  roda(a,"var s=data.Q0.estudos[0],v=s.avaliacoes[0];s.tratamentos=['T1','T2','T3'].map(function(i){return {id:i,nome:'P'+i};});v.notas={};v.notasMeta={};v.bruto={};"+
   "['T1R1','T2R1'].forEach(function(k,i){v.notas[k]={'Severidade (%)':String((i+1)*10)};v.bruto[k]={'Severidade (%)':{sub:[String((i+1)*10)]}};v.notasMeta[k]={'Severidade (%)':{ts:_agoraTS()}};});v.notas.T3R1={'Severidade (%)':'30'};v.notasMeta.T3R1={'Severidade (%)':{ts:_agoraTS()}};v._ts=_agoraTS();s._ts=_agoraTS();save();");
  await m.corre(MIN);
  roda(a,"var s=data.Q0.estudos[0];_remapTratIds(s,{T1:'T1',T2:null,T3:'T2'});s.tratamentos=[{id:'T1',nome:'PT1'},{id:'T2',nome:'PT3'}];s._ts=_agoraTS();save();");
  await m.corre(5*MIN);b.c.save();b.c.cloudSave();await m.corre(5*MIN);
  const br=z=>JSON.stringify((est(z).avaliacoes[0].bruto.T2R1||{})[V]);
  ck([a,b].every(z=>n1(z,'T2R1')==='30'&&br(z)===undefined),'[antes falhava] a sub-amostra do tratamento que saiu não fica na parcela',[a,b].map(z=>n1(z,'T2R1')+' '+br(z)).join(' | '));
  ck([a,b].every(z=>n1(z,'T1R1')==='10'&&est(z).avaliacoes[0].bruto.T1R1),'e a do que ficou continua');},
};
(async()=>{const so=process.argv[2];for(const k of Object.keys(CENAS)){if(so&&so!==k)continue;console.log(k);try{await CENAS[k]();}catch(e){f++;console.log('  FALHA '+k+' '+e.stack);}}
 console.log(p+' ok, '+f+' falha(s)');process.exit(f?1:0);})();
