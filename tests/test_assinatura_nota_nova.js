/* Avaliação assinada sem sinal e corrigida em outro aparelho (escolha do Victor, 27/12:
 * "Vale a nota nova") — app real, relógio virtual e nuvem falsa.
 * A nota mais nova fica, a assinatura cai, a trilha guarda quem assinou e os dois valores,
 * e quem assinou é avisado. Estudo finalizado não muda sozinho.
 * As conferências marcadas com [antes falhava] falhavam na 6.4.2. */
'use strict';
const vm=require('vm'),fs=require('fs');
const {mundo,MIN}=require('./_nuvem_simulada.cjs');
console.error=console.warn=function(){};
const V='Severidade (%)';
let f=0,p=0;const ck=(ok,n,x)=>{if(ok){p++;console.log('  ok    '+n);}else{f++;console.log('  FALHA '+n+(x!=null?' ('+x+')':''));}};
const est=z=>z.c.cloudState().data.Q0.estudos[0],av=z=>est(z).avaliacoes[0];
const roda=(z,s)=>vm.runInContext(s,z.c);
const inicia=async n=>{const x=await mundo(n,{p2p:false});x.aps.forEach(z=>{['vendor/eventos-core.js','vendor/assinatura-core.js'].forEach(a=>vm.runInContext(fs.readFileSync(a,'utf8'),z.c));
  z.avisos=[];z.c._stxToast=t=>z.avisos.push(t);z.abre();});await x.m.corre(5000);
 roda(x.aps[0],"var s=data.Q0.estudos[0],v=s.avaliacoes[0];s.avaliacoes=[v];v.notas={};v.notasMeta={};v.bruto={};v.variaveis=['"+V+"'];v.carimbo={gps:{lat:1}};['T1R1','T2R1'].forEach(function(k,i){v.notas[k]={'"+V+"':String((i+1)*10)};v.notasMeta[k]={'"+V+"':{ts:_agoraTS()}};});v._ts=_agoraTS(v._ts);s._ts=_agoraTS(s._ts);save();");
 await x.m.corre(2*MIN);return x;};
const nota=(z,cel,val)=>roda(z,"(function(){var v=data.Q0.estudos[0].avaliacoes[0],t=_agoraTS();v.notas['"+cel+"']={'"+V+"':'"+val+"'};v.notasMeta['"+cel+"']={'"+V+"':{ts:t}};v._ts=_agoraTS(v._ts);save();})();");
const assina=(z,quem)=>roda(z,"(function(){var a=data.Q0.estudos[0].avaliacoes[0],q=AssinaturaCore.assinar('avaliacao',AssinaturaCore.conteudoAvaliacao(a),{em:new Date().toISOString(),por:'"+quem+"@ex.test',nome:'"+quem+"'});"+
 "a.carimbo=a.carimbo||{};a.carimbo.assinatura=q;a.carimbo.rubrica=AssinaturaCore.rubricaDe(q);a.carimbo.rubricaEm=q.em;a.carimbo.rubricaPor=q.por;a.carimbo.rubricaNome=q.nome;a._ts=_agoraTS(a._ts);save();})();");
const n1=z=>av(z).notas.T1R1[V],ass=z=>!!(av(z).carimbo.rubrica||av(z).carimbo.assinatura);
const linhas=z=>est(z).audit.filter(e=>e.action==='Assinatura anulada');
const confere=z=>{const a=av(z);return a.carimbo.assinatura&&z.c.AssinaturaCore.conferir(a.carimbo.assinatura,z.c.AssinaturaCore.conteudoAvaliacao(a)).ok;};

const CENAS={
 async corrigidaAntes(){const {m,N,aps:[a,b,c]}=await inicia(['ana','bia','caio']);
  a.rede(false);await m.corre(1000);nota(b,'T1R1',12);await m.corre(2*MIN);assina(a,'ana');await m.corre(MIN);
  a.rede(true);a.c.cloudSave();await m.corre(5*MIN);
  ck([a,b,c].every(z=>n1(z)==='12'),'a nota corrigida fica nos três',[a,b,c].map(n1).join('/'));
  ck([a,b,c].every(z=>!ass(z)),'[antes falhava] a assinatura cai nos três',[a,b,c].map(ass).join('/'));
  ck([a,b,c].every(z=>linhas(z).length===1&&/ana/.test(linhas(z)[0].details)&&/T1R1 · Severidade \(%\): 10 → 12/.test(linhas(z)[0].details)),'[antes falhava] a trilha diz quem assinou e os dois valores, uma vez só',JSON.stringify(linhas(a).map(e=>e.details)));
  ck(a.avisos.filter(t=>/assinatura caiu/.test(t)).length===1&&!b.avisos.some(t=>/assinatura caiu/.test(t)),'[antes falhava] só quem assinou é avisado, uma vez',a.avisos.join('|'));
  ck([a,b,c].every(z=>av(z).carimbo.gps),'o resto do carimbo fica');
  const w=N.c.commits;await m.corre(30*MIN);ck(N.c.commits===w,'nada é regravado depois',N.c.commits-w);
  assina(a,'ana');await m.corre(5*MIN);ck([a,b,c].every(z=>ass(z)&&confere(z))&&linhas(b).length===1,'assinada de novo, vale e confere nos três');},
 async corrigidaDepois(){const {m,aps:[a,b]}=await inicia(['ana','bia']);
  b.rede(false);await m.corre(1000);assina(a,'ana');await m.corre(2*MIN);nota(b,'T1R1',13);await m.corre(MIN);
  b.rede(true);b.c.cloudSave();await m.corre(5*MIN);
  ck([a,b].every(z=>n1(z)==='13'&&!ass(z)&&linhas(z).length===1),'[antes falhava] corrigida depois, sem sinal: vale a nota nova e a assinatura cai',[a,b].map(z=>n1(z)+ass(z)+linhas(z).length).join(' '));
  ck(a.avisos.some(t=>/assinatura caiu/.test(t)),'[antes falhava] quem assinou é avisado');},
 async semMudanca(){const {m,N,aps:[a,b]}=await inicia(['ana','bia']);
  a.rede(false);await m.corre(1000);
  roda(b,"(function(){var v=data.Q0.estudos[0].avaliacoes[0];v.obs='só observação';v._ts=_agoraTS(v._ts);save();})();");await m.corre(MIN);
  assina(a,'ana');await m.corre(MIN);a.rede(true);a.c.cloudSave();await m.corre(5*MIN);
  ck([a,b].every(z=>ass(z)&&confere(z)&&!linhas(z).length),'nenhuma nota mudou: a assinatura fica e confere',[a,b].map(z=>ass(z)+'/'+confere(z)).join(' '));
  const w=N.c.commits;await m.corre(20*MIN);ck(N.c.commits===w,'nada é regravado depois',N.c.commits-w);},
 /* A assinatura nova cobre hora, observação e leituras A e B: ida e volta pela nuvem confere, e a mudança a derruba. */
 async cobreMais(){const {m,aps:[a,b]}=await inicia(['ana','bia']);
  roda(a,"(function(){var v=data.Q0.estudos[0].avaliacoes[0];v.hora='09:10';v.obs='solo seco';v.momento={valor:7,unidade:'DAT'};v.avaliadores={A:{nome:'Ana',notas:{T1R1:{'"+V+"':'10'}},bruto:{},_ts:_agoraTS()},B:{nome:'',notas:{},bruto:{}}};v._ts=_agoraTS(v._ts);save();})();");await m.corre(2*MIN);
  b.rede(false);await m.corre(1000);assina(a,'ana');await m.corre(2*MIN);
  ck(av(a).carimbo.assinatura.v===2&&confere(a),'assinada com o conteúdo novo');
  roda(b,"(function(){var v=data.Q0.estudos[0].avaliacoes[0];v.obs='solo úmido';v._ts=_agoraTS(v._ts);save();})();");await m.corre(MIN);
  b.rede(true);b.c.cloudSave();await m.corre(5*MIN);
  ck([a,b].every(z=>av(z).obs==='solo úmido'&&!ass(z)&&linhas(z).length===1&&/observação: solo seco → solo úmido/.test(linhas(z)[0].details)),'observação corrigida em outro aparelho derruba a assinatura nova',[a,b].map(z=>av(z).obs+ass(z)+linhas(z).map(e=>e.details)).join(' | '));
  assina(b,'bia');await m.corre(5*MIN);ck([a,b].every(z=>ass(z)&&confere(z)),'assinada de novo, confere depois de passar pela nuvem');},
 async finalizado(){const {m,aps:[a,b]}=await inicia(['ana','bia']);
  b.rede(false);await m.corre(1000);assina(a,'ana');roda(a,"(function(){var s=data.Q0.estudos[0];s.finalizacao={em:new Date().toISOString(),por:'ana@ex.test'};s._ts=_agoraTS(s._ts);save();})();");await m.corre(2*MIN);
  nota(b,'T1R1',14);await m.corre(MIN);b.rede(true);b.c.cloudSave();await m.corre(5*MIN);
  ck([a,b].every(z=>est(z).finalizacao&&est(z).finalizacao.em&&ass(z)&&!confere(z)&&!linhas(z).length),'estudo finalizado não reabre: a assinatura fica, e o selo diz que o conteúdo mudou',[a,b].map(z=>!!est(z).finalizacao+'/'+ass(z)+'/'+confere(z)).join(' '));},
};
(async()=>{const so=process.argv[2];for(const k of Object.keys(CENAS)){if(so&&so!==k)continue;console.log(k);try{await CENAS[k]();}catch(e){f++;console.log('  FALHA '+k+' '+e.stack);}}
 console.log(p+' ok, '+f+' falha(s)');process.exit(f?1:0);})();
