/* Estudo mudado por duas pessoas (26/12) — app real, relógio virtual e nuvem falsa.
 *
 * Achados da revisão do código de 26/12/2026 (lista única, itens 6 a 9):
 *   DOSE      dose corrigida voltava quando um colega sem sinal gravava outra coisa no estudo;
 *   CADASTRO  cadastro aberto salvava a cópia antiga por cima do desvio e da dose do colega;
 *   NÚMERO    tirar um tratamento: foto, contagem inicial e bancada ficavam com o número
 *             antigo, e a nota lançada sem sinal com o número antigo ia para o vizinho.
 *   APROVADO  rascunho editado sem sinal trocava o protocolo aprovado, e o selo não dizia;
 *   QUADRA    duas quadras com o mesmo nome, criadas sem sinal, viravam uma só.
 * As conferências marcadas com [antes falhava] falhavam na 6.3.2. */
'use strict';
const vm=require('vm');
const {mundo,ROOT,MIN}=require('./_nuvem_simulada.cjs');
console.error=console.warn=function(){};
const V='Severidade (%)';
let f=0,p=0;const ck=(ok,n,x)=>{if(ok){p++;console.log('  ok    '+n);}else{f++;console.log('  FALHA '+n+(x!=null?' ('+x+')':''));}};
const est=ap=>ap.c.cloudState().data.Q0.estudos[0];
const roda=(ap,s)=>vm.runInContext(s,ap.c);
const inicia=async(n,prep)=>{const x=await mundo(n,{p2p:false});x.aps.forEach(a=>a.abre());await x.m.corre(5000);
 roda(x.aps[0],"var s=data.Q0.estudos[0];s.numRepeticoes=1;s.descricao='antiga';s.randomizado=false;s.randomizacao=null;s.aplicacoes=[];s.tratamentos=['T1','T2','T3','T4'].map(function(i){return {id:i,produto:'Prod'+i.slice(1),dose:'300 mL/ha'};});"+(prep||'')+"s._ts=_agoraTS(s._ts);save();");
 await x.m.corre(2*MIN);return x;};
const doses=ap=>est(ap).tratamentos.map(t=>t.dose.split(' ')[0]).join('/');
const muda=(ap,s)=>roda(ap,"(function(){var s=data.Q0.estudos[0];"+s+"s._ts=_agoraTS(s._ts);save();})();");
/* Cadastro como a tela faz: abre, muda o que a pessoa digitou, salva. */
const abre=ap=>{const c=ap.c;roda(ap,"renderStudyEditModal=function(){};syncStudyInputs=function(){};openStudyDetail=function(){};closeStudyEditV2=(function(o){return function(){workingStudy=null;_seBase=null;};})();gerarAvaliacoesAuto=function(){};");c.openStudyEditV2('Q0','S0');};
const digita=(ap,s)=>roda(ap,"(function(){var s=workingStudy;"+s+"})();");
const salva=(ap,resp)=>{const c=ap.c,perg=[];const o=c.confirm;c.confirm=t=>{perg.push(t);return resp!==false;};
 roda(ap,"window._formulario=_formulario=function(o,fn){fn({m:'motivo'});};");c.saveStudyV2();c.confirm=o;return perg.filter(t=>/outro aparelho/.test(t));};
const trilha=ap=>est(ap).audit.slice(-6).map(a=>a.details).join(' | ');

const CENAS={
 async doseSemSinal(){const {m,N,aps:[a,b,c]}=await inicia(['ana','bia','caio']);
  b.rede(false);await m.corre(1000);
  muda(a,"s.tratamentos[2].dose='250 mL/ha';s.descricao='nova';");await m.corre(2*MIN);
  muda(b,"s.desvios=(s.desvios||[]).concat({id:'d1',registradoEm:'2026-12-28T12:00:00Z',descricao:'chuva'});");await m.corre(MIN);
  b.rede(true);b.c.cloudSave();await m.corre(5*MIN);
  ck([a,b,c].every(z=>doses(z)==='300/300/250/300'),'[antes falhava] a dose corrigida fica quando o colega registra um desvio sem sinal',[a,b,c].map(doses).join(' '));
  ck([a,b,c].every(z=>est(z).descricao==='nova'),'[antes falhava] e a descrição');
  ck([a,b,c].every(z=>(est(z).desvios||[]).length===1),'e o desvio fica nos três');
  /* a mais nova continua vencendo no mesmo campo, e campos diferentes se somam */
  b.rede(false);await m.corre(1000);muda(a,"s.codigo='EST-A';s.alvo='ferrugem';");await m.corre(MIN);muda(b,"s.codigo='EST-B';s.cultura='Milho';");await m.corre(MIN);
  b.rede(true);b.c.cloudSave();await m.corre(5*MIN);
  ck([a,b,c].every(z=>est(z).codigo==='EST-B'&&est(z).alvo==='ferrugem'&&est(z).cultura==='Milho'),'mesmo campo: vale o mais novo; campos diferentes: valem os dois',[a,b,c].map(z=>[est(z).codigo,est(z).alvo,est(z).cultura].join(',')).join(' '));
  /* campo apagado de propósito continua apagado */
  muda(a,"s.finalizacao={em:'2026-12-28T12:30:00Z'};");await m.corre(2*MIN);muda(a,"delete s.finalizacao;");await m.corre(MIN);muda(b,"s.alvo='';");await m.corre(5*MIN);
  ck([a,b,c].every(z=>!est(z).finalizacao&&est(z).alvo===''),'campo apagado continua apagado');
  const w=N.c.commits;await m.corre(30*MIN);ck(N.c.commits===w,'nada é regravado depois',N.c.commits-w);},
 async versaoAnterior(){const {m,aps:[a,b]}=await inicia(['ana','bia']);
  /* quem grava sem `_tc` (versão anterior, agente) vale pelo carimbo do estudo, como antes */
  roda(b,"_tcCarimba=function(){};");
  muda(a,"s.descricao='da ana';");await m.corre(MIN);muda(b,"s.tratamentos[0].dose='111 mL/ha';");await m.corre(2*MIN);
  muda(a,"s.alvo='x';");await m.corre(5*MIN);
  ck([a,b].every(z=>doses(z)==='111/300/300/300'&&est(z).descricao==='da ana'&&est(z).alvo==='x'),'com um aparelho na versão anterior, a edição dos dois chega',[a,b].map(z=>doses(z)+est(z).descricao+est(z).alvo).join(' '));},
 async cadastroAberto(){const {m,aps:[a,b]}=await inicia(['ana','bia']);
  abre(a);await m.corre(MIN);
  muda(b,"s.desvios=[{id:'d1',registradoEm:'2026-12-28T12:00:00Z',descricao:'chuva'}];s.tratamentos[2].dose='250 mL/ha';");await m.corre(2*MIN);
  digita(a,"s.descricao='só a descrição';");const q=salva(a);await m.corre(5*MIN);
  ck([a,b].every(z=>doses(z)==='300/300/250/300'),'[antes falhava] cadastro aberto não devolve a dose antiga',[a,b].map(doses).join(' '));
  ck([a,b].every(z=>(est(z).desvios||[]).length===1),'[antes falhava] nem tira o desvio do colega');
  ck([a,b].every(z=>est(z).descricao==='só a descrição'),'e o que a pessoa mudou fica');
  ck(q.length===0,'campos diferentes: não pergunta',q.join());
  ck(!/T3 dose/.test(trilha(a)),'[antes falhava] a trilha não diz que a Ana mudou a dose',trilha(a));
  /* tratamentos diferentes: soma; o mesmo: pergunta */
  abre(a);muda(b,"s.tratamentos[0].dose='100 mL/ha';");await m.corre(2*MIN);
  digita(a,"s.tratamentos[3].dose='400 mL/ha';");const q2=salva(a);await m.corre(5*MIN);
  ck(!q2.length&&[a,b].every(z=>doses(z)==='100/300/250/400'),'[antes falhava] doses de tratamentos diferentes: ficam as duas',[a,b].map(doses).join(' ')+q2.join());
  abre(a);muda(b,"s.tratamentos[0].dose='120 mL/ha';");await m.corre(2*MIN);
  digita(a,"s.tratamentos[0].dose='140 mL/ha';");const q3=salva(a,false);await m.corre(2*MIN);
  ck(q3.length===1&&/tratamento T1/.test(q3[0])&&[a,b].every(z=>doses(z).startsWith('120')),'[antes falhava] a mesma dose mudada pelos dois: pergunta, e "não" não grava',q3.join()+doses(a));
  salva(a,true);await m.corre(5*MIN);
  ck([a,b].every(z=>doses(z).startsWith('140'))&&/120 mL\/ha" → "140/.test(trilha(b)),'"sim" grava, e a trilha guarda os dois valores',trilha(b));},
 async protocoloAprovado(){const {m,N,aps:[a,b]}=await inicia(['ana','bia']);const PV=require('../vendor/protocolo-vivo-core.js');
  a.c.PV_=PV;b.c.PV_=PV;const dv=z=>PV.divergencia(est(z)).map(PV.textoDiferenca);
  b.rede(false);await m.corre(1000);
  muda(a,"s.protocoloVivo=PV_.aprovar(s,{em:'2026-12-28T12:00:00Z',por:'ana'});");await m.corre(MIN);
  muda(b,"s.tratamentos[2].dose='999 mL/ha';s.cultura='Trigo';s.descricao='da bia';");await m.corre(MIN);
  b.rede(true);b.c.cloudSave();await m.corre(5*MIN);
  ck([a,b].every(z=>doses(z)==='300/300/300/300'&&PV.info(est(z)).versao===1&&est(z).cultura!=='Trigo'),'[antes falhava] rascunho editado sem sinal não troca o protocolo já aprovado',[a,b].map(z=>doses(z)+est(z).cultura+PV.info(est(z)).versao).join(' '));
  ck([a,b].every(z=>est(z).descricao==='da bia'&&!dv(z).length),'o que não é do protocolo entra, e o estudo confere com o aprovado',dv(a).join());
  b.rede(false);await m.corre(1000);
  muda(a,"var o=JSON.parse(JSON.stringify(s));s.tratamentos[2].dose='250 mL/ha';PV_.emendar(o,s,'rótulo',{em:'2026-12-28T12:10:00Z'});");await m.corre(MIN);
  muda(b,"s.desvios=[{id:'d3',registradoEm:'2026-12-28T12:20:00Z',descricao:'x'}];s.numRepeticoes=1;");await m.corre(MIN);
  b.rede(true);b.c.cloudSave();await m.corre(5*MIN);
  ck([a,b].every(z=>doses(z)==='300/300/250/300'&&PV.info(est(z)).versao===2&&est(z).emendas.length===1&&est(z).desvios.length===1),'[antes falhava] a emenda não volta atrás');
  const x=JSON.parse(JSON.stringify(est(a)));x.tratamentos[0].dose='999 mL/ha';
  ck(PV.divergencia(x).length===1&&/T1.*999/.test(PV.textoDiferenca(PV.divergencia(x)[0])),'[antes falhava] estudo diferente do aprovado é dito no selo');
  const w=N.c.commits;await m.corre(30*MIN);ck(N.c.commits===w,'nada é regravado depois',N.c.commits-w);},
 async quadraIgual(){const {m,aps:[a,b]}=await inicia(['ana','bia']);
  const cria=(z,loc)=>roda(z,"(function(){var id=novoQuadraId('T9');QGEO[id]=[[-20.1,-50.1],[-20.2,-50.1],[-20.2,-50.2]];QLOCAL[id]='"+loc+"';_touchQLocal(id);QNOME[id]='T9';_touchQNome(id);data[id]={cultura:'',cultivar:'',plantio:'',area:null,estudos:[]};_touchQGEO(id);save();})();");
  a.rede(false);b.rede(false);await m.corre(1000);cria(a,'L1');cria(b,'L2');await m.corre(MIN);a.rede(true);b.rede(true);a.c.cloudSave();b.c.cloudSave();await m.corre(5*MIN);
  const t=z=>{const s=z.c.cloudState();return Object.keys(s.qnome).filter(k=>s.qnome[k]==='T9').map(k=>s.qlocal[k]).sort().join();};
  ck([a,b].every(z=>t(z)==='L1,L2'),'[antes falhava] duas quadras "T9" criadas sem sinal em fazendas diferentes ficam as duas',t(a)+' '+t(b));},
 async removeTratamento(){const {m,N,aps:[a,b]}=await inicia(['ana','bia'],
   "var v=s.avaliacoes[0];s.avaliacoes=[v];v.notas={};v.notasMeta={};v.bruto={};delete v.carimbo;['T1R1','T2R1','T3R1','T4R1'].forEach(function(k,i){v.notas[k]={'"+V+"':String((i+1)*10)};v.notasMeta[k]={'"+V+"':{ts:_agoraTS()}};});v._ts=_agoraTS(v._ts);"+
   "s.condicaoInicial={variaveis:['Vivos'],valores:{T1R1:{Vivos:11},T2R1:{Vivos:22},T3R1:{Vivos:33},T4R1:{Vivos:44}},meta:{}};s.bancada={ts:_agoraTS(),rotacoes:[{data:'2026-12-20',ordem:['T4R1','T3R1','T2R1','T1R1']}]};");
  b.rede(false);await m.corre(1000);
  /* Bia lança no T4 com o número antigo; Ana, depois, tira o T2 no cadastro. */
  const lanca=(cel,val)=>roda(b,"(function(){var s=data.Q0.estudos[0],v=s.avaliacoes[0],t=_agoraTS();v.notas['"+cel+"']['"+V+"']='"+val+"';v.notasMeta['"+cel+"']['"+V+"']={ts:t};v._ts=_agoraTS(v._ts);save();})();");
  lanca('T4R1',45);await m.corre(MIN);
  abre(a);roda(a,"_notasDoTrat=function(){return 0;};");roda(a,"removeTrat(1);");salva(a);await m.corre(2*MIN);
  lanca('T3R1',35);muda(b,"s.desvios=[{id:'d2',registradoEm:'2026-12-28T12:00:00Z',descricao:'vento'}];");await m.corre(MIN);
  b.rede(true);b.c.cloudSave();await m.corre(5*MIN);
  const nt=z=>['T1R1','T2R1','T3R1','T4R1'].map(k=>((est(z).avaliacoes[0].notas||{})[k]||{})[V]||'-').join('/');
  ck([a,b].every(z=>est(z).tratamentos.map(t=>t.id+t.produto).join()==='T1Prod1,T2Prod3,T3Prod4'),'os tratamentos ficam renumerados nos dois',[a,b].map(z=>est(z).tratamentos.map(t=>t.id+t.produto).join()).join(' '));
  ck([a,b].every(z=>nt(z)==='10/35/45/-'),'[antes falhava] as notas lançadas sem sinal, com o número antigo, ficam no produto certo',[a,b].map(nt).join(' '));
  ck([a,b].every(z=>{const x=est(z).condicaoInicial.valores;return x.T2R1.Vivos===33&&x.T3R1.Vivos===44&&!x.T4R1;}),'[antes falhava] a contagem inicial acompanha',JSON.stringify(est(a).condicaoInicial.valores));
  ck([a,b].every(z=>est(z).bancada.rotacoes[0].ordem.join()==='T3R1,T2R1,T1R1'),'[antes falhava] e o arranjo da bancada',est(b).bancada.rotacoes[0].ordem.join());
  ck([a,b].every(z=>(est(z).desvios||[]).length===1),'e o desvio fica');
  const w=N.c.commits;await m.corre(30*MIN);ck(N.c.commits===w,'nada é regravado depois',N.c.commits-w);
  /* fotos */
  const S=require('../vendor/fotos-store.js'),rn=est(a)._renum,ant=new Date(rn[0].em-60000).toISOString();
  const db=S.create(require('fake-indexeddb').indexedDB||new (require('fake-indexeddb').IDBFactory)(),'x',rn);const base={id:'f1',order:1,createdAt:ant,rep:1,date:'2026-12-20'};
  const velho=S.comRenum(Object.assign({},base,{treatment:'T3',plot:'T3R1'}),rn);
  ck(velho.treatment==='T2'&&velho.plot==='T2R1','[antes falhava] a foto do T3 (Prod3) acompanha o número novo',JSON.stringify(velho));
  ck(S.comRenum(Object.assign({},base,{treatment:'T2'}),rn).treatment==='T2 (removido)','[antes falhava] a do tratamento removido não passa para outro produto');
  await db.put([Object.assign({},base,{treatment:'T3',createdAt:new Date(rn[0].em+60000).toISOString()})]);
  const l=await db.list();ck(l[0].treatment==='T3'&&l[0].renum===1,'a foto tirada depois não muda');
  ck(S.comRenum(velho,rn)===velho||S.comRenum(velho,rn).treatment==='T2','a troca não se aplica duas vezes');
  ck(S.comRenum(Object.assign({},base,{treatment:'T3',renum:0,createdAt:new Date(rn[0].em+60000).toISOString()}),rn).treatment==='T2','[antes falhava] foto tirada sem sinal, antes de receber a troca, também acompanha');},
};
(async()=>{const so=process.argv[2];for(const k of Object.keys(CENAS)){if(so&&so!==k)continue;console.log(k);try{await CENAS[k]();}catch(e){f++;console.log('  FALHA '+k+' '+e.stack);}}
 console.log(p+' ok, '+f+' falha(s)');process.exit(f?1:0);})();
