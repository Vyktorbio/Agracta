/* O que não mudou não é gravado de novo (26/12) — app real, relógio virtual e
 * nuvem falsa. Vistos uma vez no teste de uso de 26/12:
 *   - o app regravou 9 estudos logo depois de entrar um estudo novo na quadra;
 *   - passar pelo lançamento automático sem mudar nota gravou a avaliação. */
'use strict';
const vm=require('vm');
const {mundo,ROOT,MIN}=require('./_nuvem_simulada.cjs');
console.error=console.warn=function(){};
let f=0,p=0;const ck=(ok,n,x)=>{if(ok){p++;console.log('  ok    '+n);}else{f++;console.log('  FALHA '+n+(x!=null?' ('+x+')':''));}};
const J=x=>JSON.parse(JSON.stringify(x));
const roda=(ap,s)=>vm.runInContext(s,ap.c);
const inicia=async n=>{const x=await mundo(n,{p2p:false});x.aps.forEach(a=>a.abre());await x.m.corre(5000);return x;};
const ordem=ap=>ap.c.cloudState().data.Q0.estudos.map(s=>s.id).join(',');
const quais=N=>(N.log||[]).reduce((a,l)=>a.concat(l.docs),[]);
const zera=N=>{N.zera();N.log=[];};
const novo=(id,onde)=>"var b=JSON.parse(JSON.stringify(data.Q0.estudos[0]));b.id='"+id+"';b.codigo='"+id+"';b.aplicacoes=[];b.avaliacoes=[];b.audit=[];b._ts=_agoraTS();data.Q0.estudos.splice("+onde+",0,b);save();";
const CENAS={
 async ordemDosEstudos(){const x=await inicia(['ana','bia']),{m,N,aps:[a,b]}=x;
  for(let i=1;i<6;i++)roda(a,novo('N'+i,'data.Q0.estudos.length'));await m.corre(MIN);
  const est=()=>quais(N).filter(c=>c==='estudos').length;
  /* o agente cria com o número 0, igual ao do primeiro da quadra */
  N.antesDoCommit=async(ap,w)=>{w.forEach(o=>{if(/\/estudos\/[^/]*$/.test(o.p)&&o.d&&o.d.id==='AGENTE')o.d.order=0;});};
  zera(N);roda(b,novo('AGENTE','data.Q0.estudos.length'));await m.corre(MIN);N.antesDoCommit=null;
  a.c.cloudPull();b.c.cloudPull();await m.corre(MIN);
  ck(est()===1,'estudo novo com número repetido: grava só ele',est());
  zera(N);roda(a,"data.Q0.estudos[2].obs='x';data.Q0.estudos[2]._ts=_agoraTS();save();");await m.corre(MIN);
  ck(est()===1,'e a edição seguinte grava só o estudo editado',est());
  zera(N);const pr=ordem(a).split(',')[0];roda(a,"_markDeleted(data.Q0,'_deletedStudies','"+pr+"');data.Q0.estudos=data.Q0.estudos.filter(function(s){return s.id!=='"+pr+"';});save();");await m.corre(MIN);
  ck(est()<=1,'tirar o primeiro não regrava os outros',est());
  ck(ordem(a)===ordem(b)&&!ordem(b).includes(pr+',')&&ordem(b).split(',').length===6,'e a ordem é a mesma nos dois',ordem(a)+' | '+ordem(b));
  zera(N);roda(a,"data.Q0.estudos.reverse();data.Q0._ts=_agoraTS();save();");await m.corre(MIN);
  ck(ordem(a)===ordem(b),'mudar a ordem de verdade continua igual nos dois',ordem(a)+' | '+ordem(b));
  zera(N);await m.corre(30*MIN);ck((N.c.gravacoes||0)===0,'nada é regravado depois',N.c.gravacoes);},
 async avaliacaoSemMudanca(){const x=await inicia(['ana']),{m,aps:[a]}=x,c=a.c,V='Mortos',els={};
  c.document.getElementById=id=>els[id]||(els[id]={id,value:'',style:{},options:[],classList:{add(){},remove(){},toggle(){},contains(){return false;}},querySelectorAll:()=>[],querySelector:()=>null,appendChild(){},setAttribute(){},focus(){}});
  c.document.querySelectorAll=()=>[];c.document.querySelector=()=>null;
  for(const k of ['renderAvGrid','avTriagemImediata','avForenseCompletaAgendar','_avSyncInputs','alert'])c[k]=()=>{};
  /* a 2ª avaliação ainda não tem o N; a grade o herda da 1ª ao abrir */
  roda(a,"var s=data.Q0.estudos[0];[0,1].forEach(function(i){var v=s.avaliacoes[i];v.variaveis.push('Mortos');v.tipos.Mortos='razao';v._ts=_agoraTS();});s.avaliacoes[0].bruto={T1a:{Mortos:{n:'3',N:'20'}}};s._ts=_agoraTS();save();");
  await m.corre(MIN);c.curV='Q0';c.curSid='S0';
  const av=()=>c.cloudState().data.Q0.estudos[0].avaliacoes[1];
  const abre=()=>{els.vData={value:av().data};c.openStudyEditAvaliacao('av0_1');els.vData={value:av().data};};
  abre();ck(roda(a,"_avGrid.bruto.T1a.Mortos.N")==='20','a grade abre com o N herdado');
  const antes=JSON.stringify(av());c._avPersistNow();c._avPersistNow();
  ck(av()._ts===JSON.parse(antes)._ts,'passar pelos campos sem mudar nada não carimba a avaliação');
  roda(a,"_avGrid.notas.T1a['Severidade (%)']='77';_avTouchCell('T1a','Severidade (%)');_avPersistNow();");
  ck(av()._ts>JSON.parse(antes)._ts&&av().notas.T1a['Severidade (%)']==='77','a primeira mudança carimba');
  ck(av().bruto.T1a.Mortos.N==='20','e leva o N herdado');
  const t=av()._ts;await m.corre(1000);
  roda(a,"_avGrid.notas.T1a['Severidade (%)']="+JSON.stringify(JSON.parse(antes).notas.T1a['Severidade (%)'])+";_avTouchCell('T1a','Severidade (%)');_avPersistNow();");
  ck(av()._ts>t,'voltar ao valor de antes também é edição');
  /* reabrir no meio da edição não apaga a pendência */
  const t2=av()._ts;await m.corre(1000);roda(a,"_avGrid.notas.T2a['Severidade (%)']='12';_avTouchCell('T2a','Severidade (%)');");
  roda(a,"data.Q0.estudos[0].avaliacoes[1].notas=JSON.parse(JSON.stringify(_avGrid.notas));");abre();c._avPersistNow();
  ck(av()._ts>t2&&av().notas.T2a['Severidade (%)']==='12','reabrir no meio da edição: a mudança ainda carimba');},
};
(async()=>{for(const k of Object.keys(CENAS)){console.log(k);try{await CENAS[k]();}catch(e){f++;console.log('  FALHA '+k+' '+e.stack);}}
 console.log(p+' ok, '+f+' falha(s)');process.exit(f?1:0);})();
