/* Observação, tipo, estádio e data da avaliação não somem quando um colega grava a mesma
 * avaliação depois, sem ter visto (27/12) — app real, relógio virtual e nuvem falsa.
 * As conferências marcadas com [antes falhava] falhavam na 6.4.3. */
'use strict';
const vm=require('vm'),fs=require('fs');
const {mundo,MIN}=require('./_nuvem_simulada.cjs');
console.error=console.warn=function(){};
const V='Severidade (%)';
let f=0,p=0;const ck=(ok,n,x)=>{if(ok){p++;console.log('  ok    '+n);}else{f++;console.log('  FALHA '+n+(x!=null?' ('+x+')':''));}};
const est=z=>z.c.cloudState().data.Q0.estudos[0],av=z=>est(z).avaliacoes[0],roda=(z,s)=>vm.runInContext(s,z.c);
const muda=(z,js)=>roda(z,"(function(){var v=data.Q0.estudos[0].avaliacoes[0];"+js+"v._ts=_agoraTS(v._ts);save();})();");
const nota=(z,cel,val)=>muda(z,"v.notas['"+cel+"']=Object.assign({},v.notas['"+cel+"'],{'"+V+"':'"+val+"'});v.notasMeta['"+cel+"']=Object.assign({},v.notasMeta['"+cel+"'],{'"+V+"':{ts:_agoraTS()}});");
const linhas=z=>est(z).audit.filter(e=>e.action==='Observação em conflito');
const inicia=async n=>{const x=await mundo(n,{p2p:false});x.aps.forEach(z=>{['vendor/eventos-core.js','vendor/assinatura-core.js'].forEach(a=>vm.runInContext(fs.readFileSync(a,'utf8'),z.c));z.c._stxToast=()=>{};z.abre();});await x.m.corre(5000);muda(x.aps[0],"v.obs='inicial';");await x.m.corre(2*MIN);return x;};
const volta=async(m,b)=>{b.rede(true);b.c.cloudSave();await m.corre(5*MIN);};
const mostra=l=>l.map(z=>JSON.stringify([av(z).obs,av(z).obsConflito,av(z).tipo,av(z).bbch])).join(' ');
const CENAS={
 async naoTocou(){const {m,N,aps:[a,b,c]}=await inicia(['ana','bia','caio']);
  b.rede(false);await m.corre(1000);muda(a,"v.obs='solo seco';v.tipo='7 DAA';v.bbch='R1';");await m.corre(2*MIN);nota(b,'T1a',33);await m.corre(MIN);await volta(m,b);
  ck([a,b,c].every(z=>av(z).obs==='solo seco'&&av(z).tipo==='7 DAA'&&av(z).bbch==='R1'),'[antes falhava] quem só lançou nota não apaga observação, tipo nem estádio',mostra([a,b,c]));
  ck([a,b,c].every(z=>av(z).notas.T1a[V]==='33'&&!av(z).obsConflito),'a nota entra, sem conflito');
  const w=N.c.commits;await m.corre(30*MIN);ck(N.c.commits===w,'nada é regravado depois',N.c.commits-w);},
 async osDois(){const {m,N,aps:[a,b,c]}=await inicia(['ana','bia','caio']);
  b.rede(false);await m.corre(1000);muda(a,"v.obs='da ana';");await m.corre(2*MIN);muda(b,"v.obs='da bia';");await m.corre(MIN);muda(b,"v.obs='da bia, completa';");await m.corre(MIN);await volta(m,b);
  ck([a,b,c].every(z=>av(z).obs==='da bia, completa'&&(av(z).obsConflito||{}).txt==='da ana'),'[antes falhava] os dois escreveram: vale a mais nova e a outra fica à vista',mostra([a,b,c]));
  ck([a,b,c].every(z=>linhas(z).length===1&&/da bia, completa/.test(linhas(z)[0].details)&&/da ana/.test(linhas(z)[0].details)),'[antes falhava] a trilha guarda os dois textos, uma vez',linhas(a).length);
  let w=N.c.commits;await m.corre(20*MIN);ck(N.c.commits===w,'nada é regravado depois',N.c.commits-w);
  muda(c,"v.obs='da bia, completa\\nda ana';delete v.obsConflito;");await m.corre(5*MIN);
  ck([a,b,c].every(z=>av(z).obs==='da bia, completa\nda ana'&&!av(z).obsConflito),'juntada, o aviso some nos três',mostra([a,b,c]));
  w=N.c.commits;await m.corre(20*MIN);ck(N.c.commits===w,'e nada é regravado',N.c.commits-w);},
 async viu(){const {m,aps:[a,b]}=await inicia(['ana','bia']);
  muda(a,"v.obs='da ana';");await m.corre(2*MIN);b.rede(false);await m.corre(1000);muda(b,"v.obs='corrigida pela bia';");await m.corre(MIN);nota(a,'T1a',5);await m.corre(2*MIN);await volta(m,b);
  ck([a,b].every(z=>av(z).obs==='corrigida pela bia'&&!av(z).obsConflito&&av(z).notas.T1a[V]==='5'),'quem viu e corrigiu não gera conflito',mostra([a,b]));
  muda(b,"v.obs='';");await m.corre(5*MIN);ck([a,b].every(z=>!av(z).obs&&!av(z).obsConflito),'apagada de propósito, não volta',mostra([a,b]));},
 async assinada(){const {m,aps:[a,b]}=await inicia(['ana','bia']);
  a.rede(false);await m.corre(1000);muda(b,"v.obs='da bia';");await m.corre(2*MIN);
  muda(a,"var q=AssinaturaCore.assinar('avaliacao',AssinaturaCore.conteudoAvaliacao(v),{em:new Date().toISOString(),por:'ana@ex.test',nome:'ana'});v.carimbo.assinatura=q;v.carimbo.rubrica=AssinaturaCore.rubricaDe(q);v.carimbo.rubricaEm=q.em;v.carimbo.rubricaPor=q.por;");await m.corre(MIN);await volta(m,a);
  ck([a,b].every(z=>av(z).obs==='da bia'&&!av(z).carimbo.rubrica&&est(z).audit.filter(e=>e.action==='Assinatura anulada').length===1),'[antes falhava] assinada sem ver a observação do colega: a observação fica e a assinatura cai',mostra([a,b]));},
};
(async()=>{const so=process.argv[2];for(const k of Object.keys(CENAS)){if(so&&so!==k)continue;console.log(k);try{await CENAS[k]();}catch(e){f++;console.log('  FALHA '+k+' '+e.stack);}}
 console.log(p+' ok, '+f+' falha(s)');process.exit(f?1:0);})();
