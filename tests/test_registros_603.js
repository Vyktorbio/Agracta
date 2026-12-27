/* Registros que não ficavam gravados (603) — app real, vários aparelhos,
 * relógio virtual e nuvem falsa (_nuvem_simulada.cjs).
 *
 * Achados do teste de uso de 26/12/2026 na 6.0.0:
 *   C2  o motivo da correção de nota sumia da trilha;
 *   C1  a parcela recuperada voltava a "perdida" depois da sincronização.
 * E o mesmo defeito em outros registros: formulário ou consulta que segura uma
 * cópia do estudo enquanto espera, e gravação que empata com a da nuvem.
 * As conferências marcadas com [603] falhavam na 6.0.1. */
'use strict';
const fs=require('fs'),vm=require('vm');
const {mundo,ROOT,MIN}=require('./_nuvem_simulada.cjs');
console.error=console.warn=function(){};
const V='Severidade (%)';
let f=0,p=0;const ck=(ok,n,x)=>{if(ok){p++;console.log('  ok    '+n);}else{f++;console.log('  FALHA '+n+(x!=null?' ('+x+')':''));}};
const est=ap=>ap.c.cloudState().data.Q0.estudos[0];
const nuvEst=N=>{const k=Object.keys(N.docs).find(k=>k.startsWith(ROOT+'/estudos/')&&N.docs[k].data&&N.docs[k].data.id==='S0');return N.docs[k].data;};
/* Listas vão codificadas para a nuvem; aqui basta procurar o texto. */
const naNuvem=(N,t)=>JSON.stringify(nuvEst(N)).includes(t);
const roda=(ap,s)=>vm.runInContext(s,ap.c);
const fonte=(arq,nome)=>{const s=fs.readFileSync(arq,'utf8'),i=s.indexOf('function '+nome+'(');let j=s.indexOf('\n}',i);return s.slice(i,j+2);};

/* Tela de mentira: elementos guardam valor, e o formulário do app é o de verdade. */
function tela(ap){const c=ap.c,els={};ap.els=els;
 const el=id=>({id,value:'',textContent:'',innerHTML:'',style:{},options:[],classList:{add(){},remove(){},toggle(){},contains(){return false;}},appendChild(){},focus(){},querySelector(){return null;},querySelectorAll(){return [];},setAttribute(){},getAttribute(){return null;},addEventListener(){},remove(){}});
 c.document.getElementById=id=>els[id]||(els[id]=el(id));
 for(const v of ['avaliacao-core','protocolo-vivo-core'])vm.runInContext(fs.readFileSync('vendor/'+v+'.js','utf8'),c,{filename:v});
 roda(ap,fonte('modulos/registro-bpl.js','_formulario'));
 for(const k of ['_avSyncInputs','avTriagemImediata','avForenseCompletaAgendar','carimbar','_recarimbaEvento','openStudyDetail','openRubrica','_stxToast','journalAval','updateTodayBadge','renderAvGrid','_calcRenderShell','renderAgenda','renderToday'])c[k]=()=>{};
 c.curV='Q0';c.curSid='S0';c.alert=t=>{ap.alerta=t;};
 ap.preenche=v=>{Object.keys(v).forEach(k=>{c.document.getElementById('agF_'+k).value=v[k];});};
 ap.ok=()=>c.document.getElementById('agFormOk').onclick();
 ap.aberto=()=>!!els.agFormOvl&&els.agFormOvl.style.display==='flex';}
/* Abre a avaliação, troca uma nota e deixa a gravação automática correr. */
function corrige(ap,avid,cel,val){const c=ap.c,a=est(ap).avaliacoes.find(x=>x.id===avid);
 c.editingAvId=avid;c.draftAv=null;c._avEditing=true;c._avBase=c._avBaseDe(a,false,'Q0','S0');c._avBaseGuardar(c._avBase);
 const cp=x=>JSON.parse(JSON.stringify(x||{}));
 c._avGrid={variaveis:a.variaveis.slice(),notas:cp(a.notas),tipos:cp(a.tipos),meta:cp(a.notasMeta),varcfg:cp(a.varcfg),bruto:cp(a.bruto)};
 c._avGrid.notas[cel][V]=String(val);(c._avGrid.meta[cel]=c._avGrid.meta[cel]||{})[V]={ts:c._agoraTS(),por:ap.nome+'@ex.test'};
 c.document.getElementById('vData').value=a.data;c.document.getElementById('vHora').value=a.hora||'';
 c._avPersistNow();}
const correcao=(s,cel,val)=>(s.audit||[]).find(e=>(e.mudancas||[]).some(m=>m&&m.parcela===cel&&String(m.para)===String(val)));
const dois=async()=>{const x=await mundo(['ana','bia'],{p2p:false});x.aps.forEach(tela);x.aps.forEach(a=>a.abre());await x.m.corre(5000);return x;};

const CENAS={
 async motivoNoSalvar(){const {m,N,aps:[a,b]}=await dois();
  corrige(a,'av0_0','T1a',59);await m.corre(5000);a.c.saveAvaliacao();
  ck(a.aberto(),'correção pelo Salvar abre o campo do motivo');
  await m.corre(20000); /* a pessoa digita; a nota sobe enquanto isso */
  a.preenche({m:'releitura da parcela'});a.ok();await m.corre(MIN);
  const e=correcao(est(a),'T1a',59);
  ck(e&&e.motivo==='releitura da parcela','[603] correção pelo Salvar: linha e motivo na trilha do aparelho',e&&e.motivo);
  ck(naNuvem(N,'releitura da parcela'),'[603] e na nuvem');
  const e2=correcao(est(b),'T1a',59);ck(e2&&e2.motivo==='releitura da parcela','[603] e no outro aparelho');
  ck(est(a).audit.filter(x=>(x.mudancas||[]).some(y=>y&&y.para==='59')).length===1,'uma linha só');
  ck(est(b).avaliacoes[0].notas.T1a[V]==='59','e a nota nova está nos dois');},
 async motivoNoFechar(){const {m,N,aps:[a,b]}=await dois();
  corrige(a,'av0_0','T1a',61);await m.corre(5000);a.c.closeEventEdit();
  ck(a.aberto(),'correção sem tocar em Salvar abre o campo do motivo');
  await m.corre(20000);a.preenche({m:'erro de digitacao'});a.ok();await m.corre(MIN);
  const e=correcao(est(a),'T1a',61);ck(e&&e.motivo==='erro de digitacao','[603] correção pelo Cancelar: linha e motivo na trilha',e&&e.motivo);
  ck(naNuvem(N,'erro de digitacao')&&correcao(est(b),'T1a',61),'[603] na nuvem e no outro aparelho');},
 async motivoComColegaGravando(){const {m,N,aps:[a,b]}=await dois();
  corrige(a,'av0_0','T1a',62);a.c.saveAvaliacao();await m.corre(5000);
  /* com o campo aberto, o colega muda outra nota do mesmo estudo */
  const x=est(b).avaliacoes[1];x.notas.T2a[V]='33';x.notasMeta.T2a[V]={ts:b.c._agoraTS()};x._ts=b.c._agoraTS();b.c.save();await m.corre(20000);
  a.preenche({m:'motivo com colega'});a.ok();await m.corre(MIN);
  ck((correcao(est(b),'T1a',62)||{}).motivo==='motivo com colega','[603] colega grava com o campo aberto: o motivo entra nos dois');
  ck(est(a).avaliacoes[1].notas.T2a[V]==='33','e a nota do colega chega depois de fechar o campo',est(a).avaliacoes[1].notas.T2a[V]);},
 async recarregaComCampoAberto(){const {m,aps:[a]}=await dois();
  corrige(a,'av0_0','T1a',63);a.c.saveAvaliacao();await m.corre(5000);
  /* recarga: outra sessão do app abre com o que ficou guardado no aparelho */
  const pend=JSON.parse(a.c.localStorage.getItem('agracta-av-trilha-pendente')||'{}');
  ck(!!(pend.av0_0&&pend.av0_0.base),'[603] recarregar com o campo do Salvar aberto: a correção continua pendente de registro');
  a.c._avAba='outra';a.c._avTrilhaRecuperar('av0_0');
  const e=correcao(est(a),'T1a',63);ck(e&&/não informado/.test(e.motivo||''),'[603] e a abertura seguinte registra a falta do motivo',e&&e.motivo);},
 async recuperaParcela(){const {m,N,aps:[a,b]}=await dois();
  a.c.editingAvId='av0_0';a.c.document.getElementById('vData').value='2026-12-10';a.c._avGrid={notas:{},bruto:{},variaveis:[],tipos:{}};
  const linha=a.c._avRowsForStudy(est(a),false)[3].key,linha2=a.c._avRowsForStudy(est(a),false)[5].key;
  a.c.avParcelaPerdida(linha);a.preenche({motivo:'trator',desde:'2026-12-10'});a.ok();await m.corre(MIN);
  ck((est(b).parcelasPerdidas||[]).length===1,'primeira parcela perdida chega ao outro aparelho');
  a.c.avParcelaPerdida(linha2);a.preenche({motivo:'alagada',desde:'2026-12-10'});a.ok();await m.corre(MIN);
  ck((est(a).parcelasPerdidas||[]).length===2&&(est(b).parcelasPerdidas||[]).length===2,'[603] a segunda parcela perdida fica',(est(a).parcelasPerdidas||[]).length+'/'+(est(b).parcelasPerdidas||[]).length);
  a.c.avParcelaRecuperar(linha);a.preenche({motivo:'engano'});a.ok();await m.corre(MIN);
  const viva=(ap,k)=>!ap.c.AvaliacaoCore.perdida(est(ap),{key:k},{data:'2026-12-12'});
  ck(viva(a,linha)&&viva(b,linha),'[603] parcela recuperada continua recuperada nos dois',[viva(a,linha),viva(b,linha)]);
  ck(!viva(a,linha2)&&!viva(b,linha2),'[603] e a outra continua perdida');
  await m.corre(MIN);const c0=N.c.commits;await m.corre(10*MIN);ck(N.c.commits===c0,'sem regravar depois');},
 /* Sequência inteira do papel 5 (GQ), com a avaliação aberta: marca uma segunda
    parcela, recupera a primeira e lança a nota nela. */
 async recuperaELancaNaMesmaEdicao(){const {m,N,aps:[a,b]}=await dois();const c=a.c;
  const L=c._avRowsForStudy(est(a),false),A=L[3].key,B=L[5].key;
  const abre=()=>{const x=est(a).avaliacoes[0],cp=y=>JSON.parse(JSON.stringify(y||{}));c.editingAvId=x.id;c.draftAv=null;c._avEditing=true;c._avBase=c._avBaseDe(x,false,'Q0','S0');c._avBaseGuardar(c._avBase);
   c._avGrid={variaveis:x.variaveis.slice(),notas:cp(x.notas),tipos:cp(x.tipos),meta:cp(x.notasMeta),varcfg:cp(x.varcfg),bruto:cp(x.bruto)};c.document.getElementById('vData').value=x.data;};
  [A,B].forEach(k=>est(a).avaliacoes.forEach(x=>{delete x.notas[k];delete x.notasMeta[k];}));
  abre();c.avParcelaPerdida(A);a.preenche({motivo:'gado',desde:'2026-12-10'});a.ok();c.saveAvaliacao();await m.corre(MIN);
  abre();c.avParcelaPerdida(B);await m.corre(5000);a.preenche({motivo:'trator',desde:'2026-12-10'});a.ok();await m.corre(5000);
  c.avParcelaRecuperar(A);a.preenche({motivo:'engano'});a.ok();await m.corre(5000);
  c._avGrid.notas[A]={[V]:'9'};c._avGrid.meta[A]={[V]:{ts:c._agoraTS(),por:'ana@ex.test'}};c._avPersistNow();c.saveAvaliacao();await m.corre(3*MIN);
  const perd=(ap,k)=>!!ap.c.AvaliacaoCore.perdida(est(ap),{key:k},{data:'2026-12-10'}),nt=ap=>((est(ap).avaliacoes[0].notas[A]||{})[V]);
  ck(!perd(a,A)&&!perd(b,A),'[603] recuperada na mesma edição continua no ensaio, nos dois',[perd(a,A),perd(b,A)]);
  ck(perd(a,B)&&perd(b,B),'[603] e a segunda perdida continua perdida, nos dois',[perd(a,B),perd(b,B)]);
  ck(nt(a)==='9'&&nt(b)==='9','a nota lançada nela fica e entra na conta',nt(a)+'/'+nt(b));},
 async assinaturaDepoisDaLinha(){const {m,aps:[a]}=await dois();
  let naHora=null;a.c.assinarAvaliacao=()=>{naHora=!!correcao(est(a),'T1a',58);};a.c._avPendentesAssinatura=()=>[];est(a).avaliacoes[0].carimbo={};
  corrige(a,'av0_0','T1a',58);a.c.saveAvaliacao();await m.corre(8000);ck(naHora===null,'com o motivo em aberto, a assinatura não abre');
  a.preenche({m:'releitura'});a.ok();await m.corre(MIN);ck(naHora===true,'[603] a assinatura só abre com a correção já na trilha',naHora);},
 async parcelasEmDoisAparelhos(){const {m,aps:[a,b]}=await dois();a.rede(false);b.rede(false);
  [[a,3,'trator'],[b,6,'gado']].forEach(([ap,i,mot])=>{ap.c.editingAvId='av0_0';ap.c.document.getElementById('vData').value='2026-12-10';ap.c._avGrid={notas:{},bruto:{},variaveis:[],tipos:{}};
   ap.c.avParcelaPerdida(ap.c._avRowsForStudy(est(ap),false)[i].key);ap.preenche({motivo:mot,desde:'2026-12-10'});ap.ok();});
  /* um deles ainda muda outra coisa do estudo: o lado mais novo não apaga o outro */
  await m.corre(1000);const s=est(b);s.obs='x';s._ts=b.c._agoraTS();b.c.save();await m.corre(5000);
  a.rede(true);await m.corre(5000);b.rede(true);await m.corre(3*MIN);
  const t=ap=>(est(ap).parcelasPerdidas||[]).map(x=>x.motivo).sort().join();ck(t(a)==='gado,trator'&&t(b)==='gado,trator','[603] parcelas marcadas sem internet em dois aparelhos: ficam as duas',t(a)+' | '+t(b));},
 async parcelaDeTratamentoApagado(){const {aps:[a]}=await dois();
  /* o tratamento saiu do estudo num aparelho; o outro ainda tem a lista de antes */
  const base={id:'S',_ts:1,parcelasPerdidas:[{key:'T2R1',em:'2026-12-01T10:00:00.000Z',motivo:'gado',desde:'2026-12-01'},{key:'T3R2',em:'2026-12-01T11:00:00.000Z',motivo:'trator',desde:'2026-12-01'}]};
  const novo={id:'S',_ts:2,_perdidasFora:['2026-12-01T10:00:00.000Z'],parcelasPerdidas:[{key:'T2R2',em:'2026-12-01T11:00:00.000Z',_ts:2,motivo:'trator',desde:'2026-12-01'}]};
  const j=x=>JSON.stringify(x.parcelasPerdidas.map(y=>y.key)),r1=a.c._mergeStudy(JSON.parse(JSON.stringify(novo)),JSON.parse(JSON.stringify(base))),r2=a.c._mergeStudy(JSON.parse(JSON.stringify(base)),JSON.parse(JSON.stringify(novo)));
  ck(j(r1)==='["T2R2"]'&&j(r2)==='["T2R2"]','a parcela do tratamento apagado não volta, e a renumerada fica com a chave nova',j(r1)+' '+j(r2));},
 async desviosEmDoisAparelhos(){const {m,aps:[a,b]}=await dois();a.rede(false);b.rede(false);
  roda(a,"_registrarDesvioGravar('Q0','S0','chuva na aplicacao','2026-12-02','nenhum')");await m.corre(3000);
  roda(b,"_registrarDesvioGravar('Q0','S0','bico trocado','2026-12-03','')");await m.corre(3000);
  a.rede(true);await m.corre(5000);b.rede(true);await m.corre(3*MIN);
  const t=ap=>(est(ap).desvios||[]).map(x=>x.descricao).sort().join();ck(t(a)==='bico trocado,chuva na aplicacao'&&t(b)===t(a),'[603] desvios registrados em dois aparelhos: ficam os dois',t(a)+' | '+t(b));},
 async ordemDasParcelas(){const {m,aps:[a,b]}=await dois();
  const s=est(a);s.aplicacoes=[];s.avaliacoes=[];a.c._rzExecucaoRegistrada=()=>false;const antes=!!s.randomizado;
  a.c.toggleStudyRandomizado('Q0','S0');await m.corre(5000);a.preenche({m:'instalado na ordem do cadastro'});a.ok();await m.corre(MIN);
  ck(!!est(a).randomizado===!antes&&!!est(b).randomizado===!antes,'[603] ligar ou desligar a randomização fica nos dois',[antes,est(a).randomizado,est(b).randomizado]);},
 async lembreteERotacao(){const {m,aps:[a,b]}=await dois();
  roda(a,"agDispensar('Q0','S0','apl:1','1ª')");await m.corre(MIN);roda(a,"agDispensar('Q0','S0','apl:2','2ª')");await m.corre(MIN);
  ck((est(a).dispensados||[]).length===2&&(est(b).dispensados||[]).length===2,'[603] segundo lembrete dispensado fica',(est(a).dispensados||[]).length+'/'+(est(b).dispensados||[]).length);
  roda(a,"agRestaurar('Q0','S0','apl:1')");await m.corre(MIN);ck((est(a).dispensados||[]).length===1&&(est(b).dispensados||[]).length===1,'[603] lembrete trazido de volta fica',(est(a).dispensados||[]).length+'/'+(est(b).dispensados||[]).length);
  a.c.openBancada=()=>{};roda(a,"bancadaMudaColunas('Q0','S0',-1)");await m.corre(MIN);const c1=est(a).bancada.colunas;roda(a,"bancadaMudaColunas('Q0','S0',-1)");await m.corre(MIN);
  ck(est(a).bancada.colunas===c1-1&&est(b).bancada.colunas===c1-1,'[603] arranjo da bancada fica',est(a).bancada.colunas+'/'+est(b).bancada.colunas);},
 async lembreteNaoLevaProtocolo(){const {m,aps:[a,b]}=await dois();b.rede(false);
  const s=est(a);s.numAplicacoes=7;s._ts=a.c._agoraTS();a.c.save();await m.corre(5000);
  roda(b,"agDispensar('Q0','S0','apl:1','1ª')");await m.corre(1000);b.rede(true);await m.corre(3*MIN);
  ck(est(a).numAplicacoes===7&&est(b).numAplicacoes===7&&(est(a).dispensados||[]).length===1,'dispensar um lembrete num aparelho atrasado não desfaz o protocolo',est(a).numAplicacoes);},
 async chuvaBuscada(){const {m,aps:[a,b]}=await dois();
  a.c._stationMacForQuadra=()=>'m';a.c.isQuadraLab=()=>false;let solta;a.c.proxyFetch=()=>new Promise(r=>{solta=()=>r({json:async()=>({horas:48,chuva_mm:12,choveu:true,cobertura_pct:100,dias:2})});});
  a.c.consultarPos('Q0','S0',est(a).aplicacoes[0],48,true,()=>{});
  /* a rede demora; nisso uma nota sobe e os dados são trocados pela mescla */
  const x=est(a).avaliacoes[2];x.notas.T1a[V]='12';x.notasMeta.T1a[V]={ts:a.c._agoraTS()};x._ts=a.c._agoraTS();a.c.save();await m.corre(8000);solta();await m.corre(MIN);
  ck((est(a).aplicacoes[0].pos||{}).chuvaMm===12&&(est(b).aplicacoes[0].pos||{}).chuvaMm===12,'[603] chuva depois da aplicação: a leitura que demorou fica gravada',JSON.stringify(est(a).aplicacoes[0].pos||null));},
 async campoEsquecidoAberto(){const {m,N,aps:[a,b]}=await dois();
  a.c._formulario({titulo:'x',campos:[{id:'m',rotulo:'m'}]},()=>'');
  const x=est(b).avaliacoes[1];x.notas.T2a[V]='41';x.notasMeta.T2a[V]={ts:b.c._agoraTS()};x._ts=b.c._agoraTS();b.c.save();await m.corre(MIN);
  N.zera();await m.corre(10*MIN);ck(N.total()<20,'campo esquecido aberto não gasta leitura',N.total());
  a.c._agFormCancel();await m.corre(5000);ck(est(a).avaliacoes[1].notas.T2a[V]==='41','fechou o campo, o que chegou entra',est(a).avaliacoes[1].notas.T2a[V]);},
};
(async()=>{const so=process.argv[2];for(const k of Object.keys(CENAS)){if(so&&so!==k)continue;console.log('\n'+k);try{await CENAS[k]();}catch(e){f++;console.log('  FALHA '+k+' ERRO '+(e&&e.stack||e).toString().split('\n').slice(0,4).join(' | '));}}
 console.log('\n'+p+' ok, '+f+' falha(s)');process.exit(f?1:0);})();
