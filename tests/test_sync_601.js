/* Sincronização e consumo do banco (601) — app real, vários aparelhos, relógio
 * virtual e um banco falso que cobra como o Firebase (_nuvem_simulada.cjs).
 *
 * 26/12/2026: "A sincronização não funciona perfeitamente" e "O banco de dados
 * está se sobrecarregando rápido". Cada cena abaixo marcada com [601] falhava
 * na 6.0.0. */
'use strict';
const vm=require('vm');
const {mundo,conta,nota,av,indices,ROOT,H,MIN}=require('./_nuvem_simulada.cjs');
console.error=console.warn=function(){};
const V='Severidade (%)';const val=(ap,c,e)=>av(ap,e||0,0).notas[c][V];
const nuv=(N,ap,c)=>{const k=Object.keys(N.docs).find(k=>k.includes('/avaliacoes/')&&N.docs[k].id==='av0_0');return N.docs[k].notas[c][V];};
let f=0,p=0;const ck=(ok,n,x)=>{if(ok){p++;console.log('  ok    '+n);}else{f++;console.log('  FALHA '+n+(x!=null?' ('+x+')':''));}};
const selo=a=>a.selos.filter(s=>s[2]).slice(-1)[0];
function vmr(c,s){vm.runInContext(s,c);}
const CENAS={
 async ouvinteMorto(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);
  // o servidor encerra o ouvinte da raiz do aparelho b (cota, janela de horário, login)
  const o=N.ouv.find(o=>o.ap===b);o.off=true;N.ouv=N.ouv.filter(x=>x!==o);(o.err||(()=>{}))(Object.assign(Error('x'),{code:'resource-exhausted'}));
  nota(a,0,0,'T1a',33);await m.corre(10*MIN);ck(val(b,'T1a')==='33','[601] ouvinte encerrado pelo servidor: aparelho parado na tela recebe em até 10 min',val(b,'T1a'));},
 async leituraFalhaUmaVez(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);
  nota(a,0,0,'T1a',33);const db=b.c.__testFB.db,run=N.espera.bind(N);let cai=true;N.espera=ap=>ap===b&&cai?new Promise((_,no)=>m.depois(()=>no(Object.assign(Error('x'),{code:'unavailable'})),50)):run(ap);
  await m.corre(8000);cai=false;await m.corre(10*MIN);ck(val(b,'T1a')==='33','[601] aviso chegou, a leitura falhou uma vez: tenta de novo sozinho',val(b,'T1a'));},
 async respostaPerdida(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);
  let uma=true;N.depoisDoCommit=async ap=>{if(ap===a&&uma){uma=false;throw Object.assign(Error('x'),{code:'unavailable'});}};
  nota(a,0,0,'T1a',33);await m.corre(5000);const c1=N.c.commits;await m.corre(5*MIN);ck(nuv(N,a,'T1a')==='33'&&!a.c._unsavedChanges,'confirmação perdida: converge',`commits ${c1}->${N.c.commits} pendente ${a.c._unsavedChanges}`);ck(N.c.commits===c1,'e não regrava à toa');},
 async mesmaNotaOffline(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);a.rede(false);b.rede(false);
  /* o editor registra a mudança na trilha ao salvar (registro-bpl.js) */
  const trilha=(ap,de,para)=>ap.c.cloudState().data.Q0.estudos[0].audit.push({ts:ap.c._agoraTS(),user:ap.nome,action:'Edição da Avaliação',details:ap.nome,mudancas:[{parcela:'T1a',variavel:V,de,para}]});
  trilha(a,'7','97.5');nota(a,0,0,'T1a','97.5');await m.corre(5000);trilha(b,'7','22');nota(b,0,0,'T1a',22);nota(b,0,0,'T2a',44);await m.corre(5000);nota(a,0,0,'T3a',55);await m.corre(5000);
  b.rede(true);await m.corre(5000);a.rede(true);await m.corre(3*MIN);
  ck(val(a,'T1a')==='22'&&val(b,'T1a')==='22'&&nuv(N,a,'T1a')==='22','mesma nota sem internet: a mais nova vence nos dois',[val(a,'T1a'),val(b,'T1a'),nuv(N,a,'T1a')]);
  ck(['T2a','T3a'].every((c,i)=>val(a,c)===['44','55'][i]&&val(b,c)===['44','55'][i]),'notas diferentes: ficam as duas',[val(a,'T2a'),val(b,'T3a')]);
  const tr=ap=>ap.c.cloudState().data.Q0.estudos[0].audit.flatMap(e=>(e.mudancas||[]).map(m=>m.para));
  ck([a,b].every(ap=>tr(ap).includes('97.5')&&tr(ap).includes('22')),'a trilha guarda os dois valores, nos dois aparelhos');},
 async velhoSemEdicao(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();await m.corre(5000);
  // enquanto b esteve fechado, a mudou quadras (nome, geometria, cultivar) e apagou uma nota de campo
  const c=a.c;vmr(c,"data.Q2._ts=data.Q3._ts=_agoraTS();QNOME['Q1']='Quadra nova';QNOME_TS['Q1']=_agoraTS();data.Q2.cultivar='BMX';data.Q3.area=9;QGEO['Q5'][0]=[-22.9,-47.9];QGEO_TS['Q5']=_agoraTS();NOTAS_CAMPO=NOTAS_CAMPO.filter(function(n){return n.id!=='N3'});_delNotas.N3=_agoraTS();save();");await m.corre(20000);
  const antes=JSON.stringify(Object.entries(N.docs).filter(([k])=>/quadras|notas_campo/.test(k)));const c0=N.c.commits;N.log=[];
  b.abre();await m.corre(MIN);const depois=JSON.stringify(Object.entries(N.docs).filter(([k])=>/quadras|notas_campo/.test(k)));
  ck(antes===depois,'aparelho velho, sem edição, abre e não regrava quadras',JSON.stringify(N.log.map(l=>l.docs)));
  const e=b.c.cloudState();ck(e.qnome.Q1==='Quadra nova'&&e.data.Q2.cultivar==='BMX'&&e.data.Q3.area===9&&!e.notas_campo.some(n=>n.id==='N3'),'e recebe tudo',JSON.stringify([e.qnome.Q1,e.data.Q2.cultivar,e.data.Q3.area]));},
 async velhoComEdicao(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();await m.corre(5000);
  vmr(a.c,"data.Q2._ts=data.Q3._ts=_agoraTS();data.Q2.cultivar='BMX';data.Q3.area=9;data.Q2.plantio='2026-11-11';save();");nota(a,0,0,'T1a',33);await m.corre(20000);
  b.rede(false);nota(b,1,0,'T1a',77);await m.corre(1000);N.log=[];b.rede(true);b.abre();await m.corre(MIN);
  const q=Object.entries(N.docs).filter(([k])=>k.includes('/quadras/')).map(([,d])=>d).reduce((o,d)=>(o[d.id]=d.data,o),{});
  ck(q.Q2.cultivar==='BMX'&&q.Q3.area===9&&q.Q2.plantio==='2026-11-11','aparelho velho com UMA nota nova não desfaz as quadras do colega',JSON.stringify([q.Q2.cultivar,q.Q2.plantio,q.Q3.area,N.log.map(l=>l.docs)]));
  ck(val(b,'T1a')==='33'&&N.log.length>0,'e a nota do colega continua',val(b,'T1a'));},
 async cotaNoMeio(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);N.cota={gravacoes:N.c.gravacoes};
  nota(a,0,0,'T1a',33);await m.corre(H);ck(a.c._unsavedChanges===true&&val(a,'T1a')==='33','cota esgotada: a nota fica pendente no aparelho',JSON.stringify(selo(a)));const l=N.total();
  N.cota=null;await m.corre(20*MIN);ck(nuv(N,a,'T1a')==='33'&&val(b,'T1a')==='33','quando a cota volta, sobe sozinha',nuv(N,a,'T1a'));},
 async cotaLeitura(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);nota(a,0,0,'T1a',33);await m.corre(200);N.cota={leituras:N.total()+3};
  await m.corre(H);N.cota=null;await m.corre(20*MIN);ck(nuv(N,a,'T1a')==='33'&&val(b,'T1a')==='33','[601] cota de leitura esgotada e renovada: os dois recebem sem tocar',[nuv(N,a,'T1a'),val(b,'T1a')]);},
 async edicaoAbertaLonga(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);
  a.c._avEditing=true;for(let i=0;i<20;i++){const x=av(a,0,0);x.notas.T1a[V]=String(i);x.notasMeta.T1a[V]={ts:a.c._agoraTS()};x._ts=a.c._agoraTS();a.c.setUnsavedChanges(true);await m.corre(MIN);}
  ck(Number(val(b,'T1a'))>10,'[601] avaliação aberta por 20 min: o outro aparelho vai recebendo',val(b,'T1a'));},
 async presoGasta(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);N.zera();N.recusa=ap=>ap===a?Object.assign(Error('Missing or insufficient permissions.'),{code:'permission-denied'}):null;nota(a,0,0,'T1a',33);await m.corre(H);
  ck(N.total()<150,'[601] envio recusado por 1 h gasta pouco',N.total()+' leituras/h');N.recusa=null;await m.corre(20*MIN);ck(nuv(N,a,'T1a')==='33','e sobe quando passa a aceitar',nuv(N,a,'T1a'));},
 async indiceDemais(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);
  N.recusa=(ap,w)=>{for(const x of w){const d=x.fs?N.docs[x.p]:x.d;let n=indices(d||{}).n;if(x.fs)x.fs.forEach(f=>n+=indices({v:f.v===undefined?0:f.v}).n);if(n>40000&&!x.p.includes('/historico/'))return Object.assign(Error('too many index entries for entity '+x.p),{code:'invalid-argument'});}return null;};
  vmr(a.c,"var s9=data.Q4.estudos[0];for(var i=0;i<60;i++)s9.audit.push({ts:_agoraTS()+i,action:'Edição',details:'x'+i,mudancas:Array.from({length:80},function(_,k){return {parcela:'T'+k,variavel:'Sev',de:'1',para:String(k)};})});s9._ts=_agoraTS();save();");nota(a,0,0,'T1a',33);await m.corre(5*MIN);
  ck(nuv(N,a,'T1a')==='33','[601] estudo com índices demais não trava as outras notas',nuv(N,a,'T1a')+' '+JSON.stringify(selo(a)));ck(a.c._unsavedChanges===true,'e ele continua pendente no aparelho');},
 async p2pAutor(){const {m,N,aps}=await mundo(['ana','bia','caio'],{p2p:true,estudos:2,poucas:true});for(const a of aps){a.abre();await m.corre(3000);}await m.corre(MIN);N.log=[];const st=aps[1].c.AgractaP2P.status();for(let i=0;i<6;i++){nota(aps[0],0,0,'T2a',i+60);await m.corre(5000);}await m.corre(20000);
  ck(N.log.every(l=>l.ap==='ana'),'P2P: quem grava na nuvem é quem editou',JSON.stringify(N.log.map(l=>l.ap))+' pares '+st.connectedPeers+' recebidos '+aps[1].c.AgractaP2P.status().receivedCount);ck(aps.every(a=>val(a,'T2a')==='65'),'P2P: todos com a última nota',aps.map(a=>val(a,'T2a')));},
 async nuvemLentaPerdeAviso(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);N.sharedRoot=false;const run=N.espera.bind(N);N.espera=ap=>ap===b?new Promise(ok=>m.depois(ok,4000)):run(ap);
  // a leitura de b passa pelo servidor antes da 2a gravação e a resposta chega depois do aviso
  for(let i=1;i<=6;i++){nota(a,0,0,'T1a',30+i);await m.corre(2500);}await m.corre(5*MIN);ck(val(b,'T1a')==='36','rede lenta: a última gravação não fica para trás',val(b,'T1a'));},

 /* ---- consumo ---- */
 async consumoParado(){const {m,N,aps}=await mundo(['ana','bia','caio','davi','eva'],{notasLongas:true});for(const a of aps){a.abre();await m.corre(3000);}await m.corre(2*MIN);
  ck(aps.every(a=>!a.c.AgractaP2P.status().ready),'[601] banco maior que o pacote P2P: a conexão direta não liga');
  N.zera();await m.corre(H);const c=conta(N);ck(c.leituras<=10&&c.gravacoes===0,'[601] 5 aparelhos abertos 1 h sem uso não gastam (eram 1.350 leituras)',JSON.stringify(c));},
 async consumoP2P(){const {m,N,aps}=await mundo(['ana','bia','caio','davi','eva'],{estudos:2,poucas:true});for(const a of aps){a.abre();await m.corre(3000);}await m.corre(2*MIN);
  ck(aps[0].c.AgractaP2P.status().connectedPeers===4,'banco pequeno: a conexão direta continua');N.zera();await m.corre(H);const c=conta(N);
  ck(c.leituras<=600&&c.gravacoes<=70,'[601] e gasta menos da metade',JSON.stringify(c));ck(aps[0].c.AgractaP2P.status().connectedPeers===4,'sem derrubar ninguém em 1 h');
  /* membro que para de renovar a presença cai quando ela vence */
  const e=aps[4];e.offline=true;await m.corre(10*MIN);ck(aps[0].c.AgractaP2P.status().connectedPeers===3,'quem não renova a presença cai em até 10 min',aps[0].c.AgractaP2P.status().connectedPeers);},
 async segundoPlano(){const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);b.visivel(false);await m.corre(5000);N.zera();
  for(let i=0;i<5;i++){nota(a,0,0,'T1a',40+i);await m.corre(5000);}
  ck(!Object.keys(N.c.porque).some(k=>k.startsWith('leituras:avaliacoes')),'[601] aba em segundo plano não relê a cada gravação',JSON.stringify(N.c.porque));
  b.visivel(true);await m.corre(5000);ck(val(b,'T1a')==='44','e fica em dia ao voltar para a tela',val(b,'T1a'));},
 async historicoEnxuto(){const {m,N,aps:[a]}=await mundo(['ana'],{p2p:false});a.abre();await m.corre(5000);const antes=JSON.parse(JSON.stringify(N.docs)),rev0=N.docs[ROOT].rev;
  const hist=()=>Object.entries(N.docs).filter(([k])=>k.includes('/historico/')&&N.docs[k].rev>rev0).map(([,d])=>d);
  for(let i=0;i<5;i++){const e=a.c.cloudState().data.Q0.estudos[0];e.audit.push({ts:a.c._agoraTS(),user:'Ana',action:'Edição da Avaliação',details:'nota '+i,mudancas:[{parcela:'T1a',variavel:V,de:'1',para:String(i)}]});e._ts=a.c._agoraTS();nota(a,0,0,'T1a',i+60);await m.corre(5000);}
  const h=hist(),kb=h.reduce((s,d)=>s+JSON.stringify(d).length,0)/1024/5;
  ck(h.length>=10&&kb<3,'[601] nota salva guarda no histórico só o que mudou (eram 21 KB por nota)',kb.toFixed(1)+' KB, '+h.length+' registros');
  const flat={};Object.entries(N.docs).forEach(([k,d])=>{const x=k.split('/');if(x.length===4&&x[2]!=='historico')(flat[x[2]]=flat[x[2]]||{})[x[3]]=d;});
  const volta=a.c.VersoesCore.estadoAntesDe(flat,h,rev0+1),K=Object.keys(antes).filter(k=>/\/(estudos|avaliacoes)\//.test(k)),S=a.c.VersoesCore.stable;
  ck(!volta.irrecuperaveis.length&&K.every(k=>{const x=k.split('/');return S(volta.flat[x[2]][x[3]])===S(antes[k]);}),'e o histórico devolve o estado exato de antes, trilha inclusive');},
};
(async()=>{for(const [n,fn] of Object.entries(CENAS)){console.log('\n['+n+']');try{await fn();}catch(e){f++;console.log('  FALHA erro: '+e.stack.slice(0,500));}}
 console.log('');if(f){console.log('FALHA: '+f+' de '+(f+p));process.exit(1);}console.log('Sincronização 601: '+p+' verificações OK.');process.exit(0);})();
