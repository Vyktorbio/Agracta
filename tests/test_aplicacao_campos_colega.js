/* Observação, estádio, data e condições da aplicação não somem quando um colega grava a mesma
 * aplicação depois, sem ter visto (27/12) — app real, relógio virtual e nuvem falsa.
 * As conferências marcadas com [antes falhava] falhavam na 6.4.6. */
'use strict';
const vm=require('vm');
const {mundo,MIN}=require('./_nuvem_simulada.cjs');
console.error=console.warn=function(){};
let f=0,p=0;const ck=(ok,n,x)=>{if(ok){p++;console.log('  ok    '+n);}else{f++;console.log('  FALHA '+n+(x!=null?' ('+x+')':''));}};
const est=z=>z.c.cloudState().data.Q0.estudos[0],ap=z=>est(z).aplicacoes[0];
const muda=(z,js)=>vm.runInContext("(function(){var v=data.Q0.estudos[0].aplicacoes[0];"+js+"v._ts=_agoraTS(v._ts);save();})();",z.c);
const linhas=z=>est(z).audit.filter(e=>e.action==='Observação em conflito');
const inicia=async n=>{const x=await mundo(n,{p2p:false});x.aps.forEach(z=>{z.c._stxToast=()=>{};z.abre();});await x.m.corre(5000);muda(x.aps[0],"v.obs='inicial';v.condicoes={temp:'25'};");await x.m.corre(2*MIN);return x;};
const volta=async(m,b)=>{b.rede(true);b.c.cloudSave();await m.corre(5*MIN);};
const mostra=l=>l.map(z=>JSON.stringify([ap(z).obs,ap(z).obsConflito,ap(z).bbch,ap(z).data,ap(z).hora,ap(z).condicoes])).join(' ');
(async()=>{
 {const {m,N,aps:[a,b,c]}=await inicia(['ana','bia','caio']);
  b.rede(false);await m.corre(1000);muda(a,"v.obs='houve deriva';v.bbch='R1';delete v.condicoes;");await m.corre(2*MIN);
  muda(b,"v.data='2026-12-05';v.hora='07:30';v.consumos=[{chave:'k1',eventoId:'e'}];");await m.corre(MIN);await volta(m,b);
  ck([a,b,c].every(z=>ap(z).obs==='houve deriva'&&ap(z).bbch==='R1'),'[antes falhava] quem corrigiu a data não apaga observação nem estádio',mostra([a,b,c]));
  ck([a,b,c].every(z=>ap(z).data==='2026-12-05'&&ap(z).hora==='07:30'&&ap(z).consumos.length===1),'a data, a hora e a baixa entram',mostra([a,b,c]));
  ck([a,b,c].every(z=>!ap(z).condicoes),'[antes falhava] condição apagada de propósito não volta',mostra([a,b,c]));
  const w=N.c.commits;await m.corre(30*MIN);ck(N.c.commits===w,'nada é regravado depois',N.c.commits-w);}
 {const {m,N,aps:[a,b]}=await inicia(['ana','bia']);
  b.rede(false);await m.corre(1000);muda(a,"v.obs='da ana';");await m.corre(2*MIN);muda(b,"v.obs='da bia';");await m.corre(MIN);await volta(m,b);
  ck([a,b].every(z=>ap(z).obs==='da bia'&&(ap(z).obsConflito||{}).txt==='da ana'&&linhas(z).length===1&&/^Aplicação de /.test(linhas(z)[0].details)&&/da ana/.test(linhas(z)[0].details)),'[antes falhava] os dois escreveram: as duas ficam, com uma linha na trilha',mostra([a,b]));
  muda(a,"v.obs='da bia\\nda ana';delete v.obsConflito;");await m.corre(5*MIN);
  ck([a,b].every(z=>ap(z).obs==='da bia\nda ana'&&!ap(z).obsConflito),'juntada, o aviso some',mostra([a,b]));
  const w=N.c.commits;await m.corre(20*MIN);ck(N.c.commits===w,'nada é regravado depois',N.c.commits-w);}
 {const {m,aps:[a,b]}=await inicia(['ana','bia']);
  muda(a,"v.obs='da ana';");await m.corre(2*MIN);muda(b,"v.obs='corrigida';");await m.corre(5*MIN);
  ck([a,b].every(z=>ap(z).obs==='corrigida'&&!ap(z).obsConflito),'quem viu e corrigiu não gera conflito',mostra([a,b]));}
 console.log(p+' ok, '+f+' falha(s)');process.exit(f?1:0);
})().catch(e=>{console.log('FALHA '+e.stack);process.exit(1);});
