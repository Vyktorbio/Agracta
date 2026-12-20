/* RODADA 20/12/2026: MODO OFFLINE E DOIS APARELHOS NO MESMO ESTUDO
 *
 * App, mescla e adaptador reais (state-harness) contra um Firestore simulado
 * que pode cair. Aparelho A perde a rede, lança e corrige notas, reabre um
 * achado da GQ e cria uma avaliação. Aparelho B, online, mexe na mesma
 * avaliação. Quando A volta, os dois têm de chegar ao mesmo estado, sem perder
 * nenhum lançamento nem linha da trilha, e a nota mais nova de cada célula vence.
 *
 * Rodar: node tests/test_rodada_offline_dois_aparelhos.js
 */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const {initial,database,client,seed,remote,av,clone,tick}=require('./test_sync_envio_pendente.js');
/* `bruto:{}` vazio é só normalização local da tela; não é dado */
const vazio=v=>v&&typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).length;
const canon=o=>Array.isArray(o)?o.map(canon):(o&&typeof o==='object'?Object.keys(o).sort().filter(k=>!vazio(o[k])).reduce((r,k)=>(r[k]=canon(o[k]),r),{}):o);
const iguais=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
function carregaGq(c){vm.runInContext(fs.readFileSync('vendor/gq-core.js','utf8'),c,{filename:'vendor/gq-core.js'});return c.GqCore;}
const quem=(por,em,ts)=>({por,nome:por.split('@')[0],em,ts});
function estudo(st){return st.data.Q1.estudos[0];}
function nota(c,cell,v,ts,motivo,por){
  const a=av(c.state);a.notas[cell]=a.notas[cell]||{};const de=a.notas[cell].v;
  a.notas[cell].v=v;a.notasMeta[cell]=a.notasMeta[cell]||{};a.notasMeta[cell].v={ts,por};a._ts=ts;
  const s=estudo(c.state);s.audit=s.audit||[];
  s.audit.push({ts,iso:new Date(ts).toISOString(),action:'Edição de avaliação',details:cell+' '+de+' → '+v+(motivo?' · motivo: '+motivo:''),user:por});
  c.c._unsavedChanges=true;
}
(async()=>{
  const base=initial();
  const s0=estudo(base);s0._ts=1;s0.audit=[];
  /* uma inspeção realizada com um achado já encerrado, igual nos dois aparelhos */
  const G0=carregaGq(vm.createContext({}));
  const insp=G0.planejar({tipo:'estudo',fase:'aplicacao',prevista:'2026-12-20',inspetor:'TESTE'},quem('gq@example.test','2026-12-20T09:00:00.000Z',1000));
  G0.realizar(insp,{data:'2026-12-20'},quem('gq@example.test','2026-12-20T09:01:00.000Z',1001),'2026-12-20');
  const ac=G0.novoAchado(insp,{descricao:'TESTE achado',gravidade:'menor'},quem('gq@example.test','2026-12-20T09:02:00.000Z',1002));
  G0.responder(ac,{texto:'TESTE resposta'},quem('de@example.test','2026-12-20T09:03:00.000Z',1003));
  G0.encerrar(ac,'TESTE encerramento',quem('gq@example.test','2026-12-20T09:04:00.000Z',1004));
  s0.gq={inspecoes:[insp]};

  const env=database();let semRedeA=false;
  /* só o aparelho A perde a rede: o B segue falando com o mesmo banco */
  const cai=()=>{if(semRedeA)throw new Error('sem rede');};
  const embrulha=d=>Object.assign({},d,{get:async()=>{cai();return d.get();},collection:n=>{const c=d.collection(n);return Object.assign({},c,{get:async()=>{cai();return c.get();},doc:id=>embrulha(c.doc(id))});}});
  const dbA={doc:p=>embrulha(env.db.doc(p)),runTransaction:async fn=>{cai();return env.db.runTransaction(async tx=>{const v=await fn(tx);cai();return v;});}};
  const A=client(dbA,base,{runtime:true}),B=client(env.db,base,{runtime:true});
  const GA=carregaGq(A.c);carregaGq(B.c);
  seed(env,A.c,A.state);await A.c.cloudPull();await B.c.cloudPull();await tick();
  let f=0;const ok=(cond,msg)=>{if(cond)console.log('  ok    '+msg);else{f++;console.log('  FALHA '+msg);}};

  /* 1. A perde a rede e trabalha */
  semRedeA=true;A.c.navigator.onLine=false;
  nota(A,'T1R1',15,2000,'TESTE leitura errada','a@example.test');
  nota(A,'T1R2',40,9000,'TESTE ajuste tardio','a@example.test');           /* mais nova que a de B */
  const acA=GA.achar(GA.doEstudo(estudo(A.state)),insp.id,ac.id);
  GA.reabrir(acA,'TESTE reaberto sem rede',quem('gq@example.test','2026-12-20T10:00:00.000Z',2100));
  estudo(A.state)._ts=2100;
  const nova=clone(av(A.state));nova.id='A3';nova._ts=2200;nova.notas={T1R1:{v:5}};nova.notasMeta={T1R1:{v:{ts:2200}}};
  estudo(A.state).avaliacoes.push(nova);
  A.c._unsavedChanges=true;
  const commitsAntes=env.commits.length;
  let falhou=false;try{await A.c.cloudSave();}catch(e){falhou=true;}
  await tick();
  ok(env.commits.length===commitsAntes,'sem rede nada chega à nuvem');
  ok(A.c._unsavedChanges===true,'A continua marcado com alterações pendentes (não diz que salvou)');
  ok(av(A.state).notas.T1R1.v===15&&estudo(A.state).avaliacoes.some(x=>x.id==='A3'),'o que A lançou continua no aparelho');
  const selo=String(A.badges.slice(-1)[0]||'');
  ok(/Sem conexão · salvo neste aparelho/.test(selo)&&!/não subiu/.test(selo),'sem rede o selo é calmo e diz que está salvo no aparelho ('+selo+')');

  /* 2. B, online, mexe no mesmo estudo */
  nota(B,'T1R1',20,3000,'TESTE recontagem','b@example.test');                /* mais nova que a de A */
  nota(B,'T1R2',30,3100,'','b@example.test');
  const nB=clone(av(B.state));nB.id='A2';nB._ts=3200;estudo(B.state).avaliacoes.push(nB);
  await B.c.cloudSave();
  ok(av(remote(env,B.c)).notas.T1R1.v===20,'B gravou na nuvem enquanto A estava sem rede');

  /* 3. A volta */
  semRedeA=false;A.c.navigator.onLine=true;
  await A.c.cloudPull();await A.c.cloudSave();await tick();
  await B.c.cloudPull();await A.c.cloudPull();await tick();
  const r=remote(env,A.c);
  ok(av(r).notas.T1R1.v===20,'mesma célula: vence a nota mais nova (B, 20), não a que chegou por último');
  ok(av(r).notas.T1R2.v===40,'mesma célula: a nota offline mais nova de A (40) vence a de B');
  const ids=estudo(r).avaliacoes.map(x=>x.id).sort().join(',');
  ok(ids==='A1,A2,A3','avaliações novas dos dois aparelhos ficam ('+ids+')');
  const det=(estudo(r).audit||[]).map(e=>e.details);
  ok(det.some(d=>/TESTE leitura errada/.test(d))&&det.some(d=>/TESTE ajuste tardio/.test(d))&&det.some(d=>/TESTE recontagem/.test(d)),'a trilha guarda as correções e os motivos dos dois aparelhos ('+det.length+' linhas)');
  const acR=GA.achar(GA.doEstudo(estudo(r)),insp.id,ac.id);
  ok(acR&&!acR.encerrado&&(acR.reaberturas||[]).length===1,'a reabertura feita sem rede chega à nuvem e o achado fica em aberto');
  if(!iguais(A.state.data,B.state.data)&&process.env.DIFF){const ja=JSON.stringify(canon(A.state.data),null,1).split('\n'),jb=JSON.stringify(canon(B.state.data),null,1).split('\n');for(let i=0;i<Math.max(ja.length,jb.length);i++)if(ja[i]!==jb[i]){console.log('A:',ja.slice(i-3,i+5).join('\n'),'\nB:',jb.slice(i-3,i+5).join('\n'));break;}}
  ok(iguais(A.state.data,B.state.data),'os dois aparelhos terminam com os mesmos dados');
  const n=env.commits.length;await A.c.cloudSave();await B.c.cloudSave();await A.c.cloudPull();await B.c.cloudPull();
  ok(env.commits.length===n,'depois de convergir, nenhum aparelho regrava sozinho');
  ok(!A.c._unsavedChanges,'A deixa de mostrar alterações pendentes');

  /* 4. B reabre e reencerra; A, sem ver isso, reabre de novo sem rede */
  semRedeA=true;A.c.navigator.onLine=false;
  const aA=GA.achar(GA.doEstudo(estudo(A.state)),insp.id,ac.id);
  GA.encerrar(aA,'TESTE fechado por A',quem('gq@example.test','2026-12-20T11:00:00.000Z',4000));estudo(A.state)._ts=4000;A.c._unsavedChanges=true;
  try{await A.c.cloudSave();}catch(e){}
  const aB=GA.achar(GA.doEstudo(estudo(B.state)),insp.id,ac.id);
  GA.encerrar(aB,'TESTE fechado por B',quem('gq2@example.test','2026-12-20T11:05:00.000Z',4100));estudo(B.state)._ts=4100;B.c._unsavedChanges=true;
  await B.c.cloudSave();
  semRedeA=false;A.c.navigator.onLine=true;
  await A.c.cloudPull();await A.c.cloudSave();await B.c.cloudPull();await A.c.cloudPull();
  const acF=GA.achar(GA.doEstudo(estudo(remote(env,A.c))),insp.id,ac.id);
  ok(acF&&acF.encerrado&&/fechado por B/.test(acF.encerrado.comentario),'dois encerramentos do mesmo achado: fica o mais recente (B)');
  ok(iguais(A.state.data,B.state.data),'de novo os dois aparelhos convergem');

  /* Mapa: data de satélite sem pixel válido nas quadras não deixa o NDVI vazio */
  const ndvi=fs.readFileSync('modulos/ndvi-gps.js','utf8'),ui=fs.readFileSync('ui-campo.js','utf8');
  ok(/computeQuadraMeans\(function\(ok,msg\)\{[\s\S]{0,200}ndviPularDataSemDado\(dataCena\)/.test(ndvi),'NDVI: imagem sem pixel válido nas quadras chama o pulo de data');
  ok(/window\.ndviPularDataSemDado = function/.test(ui)&&/_pulosSemDado >= 4/.test(ui),'NDVI: pulo automático existe e tem limite');
  ok(/function vazia\(d\)/.test(ui)&&/'sem dado'/.test(ui),'NDVI: a escolha automática evita data sem dado e o chip diz "sem dado"');
  ok(/aria-label="Giro do mapa, em graus"/.test(ui),'régua de giro tem nome acessível');
  console.log(f?'\n'+f+' falha(s)':'\nOffline e dois aparelhos: tudo converge sem perder lançamento nem trilha.');
  process.exitCode=f?1:0;
})().catch(e=>{console.error(e);process.exitCode=1;});
