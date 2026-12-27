/* OS PEDAÇOS DO app.js EM modulos/ CARREGAM NA ORDEM CERTA E NÃO SE REPETEM.
 *
 * Desde a 480 o app.js é dividido aos poucos em arquivos da pasta modulos/.
 * Cada um é script clássico (tudo continua global) e precisa:
 *   - carregar ANTES do app.js no index.html;
 *   - estar na lista do sw.js, senão o app aberto sem rede fica sem ele;
 *   - não declarar de novo uma função que já existe em outro pedaço (a
 *     segunda apagaria a primeira sem aviso).
 *
 * Rodar: node tests/test_modulos.js
 */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs'), vm=require('vm');
const fonte=require('./_fonte_app.cjs');
const idx=fs.readFileSync('index.html','utf8'), sw=fs.readFileSync('sw.js','utf8');
const arquivos=fonte.arquivos();
assert.ok(arquivos.includes('modulos/agracta-util.js'),'os utilitários estão no index.html');
assert.equal(arquivos[arquivos.length-1],'app.js');

const posApp=idx.indexOf('<script src="app.js');
assert.ok(posApp>0,'o index.html carrega o app.js');
for(const f of arquivos.slice(0,-1)){
  const p=idx.indexOf('<script src="'+f);
  assert.ok(p>0&&p<posApp,f+' carrega antes do app.js');
  const v=(idx.slice(p).match(/^<script src="[^"?]+\?v=([^"]+)"/)||[])[1];
  assert.ok(v,f+' tem ?v= no index.html');
  assert.ok(sw.indexOf("'./"+f+'?v='+v+"'")>=0,f+' está no sw.js com a mesma versão do index.html');
}

/* Uma declaração por função em todos os pedaços juntos. */
const vistas=new Map(), repetidas=[];
for(const f of arquivos){
  fs.readFileSync(f,'utf8').split('\n').forEach((l,i)=>{
    const m=/^function\s+([A-Za-z_$][\w$]*)\s*\(/.exec(l); if(!m) return;
    if(vistas.has(m[1])) repetidas.push(m[1]+' ('+vistas.get(m[1])+' e '+f+':'+(i+1)+')');
    else vistas.set(m[1],f+':'+(i+1));
  });
}
assert.deepEqual(repetidas,[],'funções declaradas em mais de um pedaço: '+repetidas.join(', '));

/* Os utilitários rodam sozinhos, sem nada do app: é a promessa do arquivo. */
const ctx={window:{},console,Intl,Date,Math,String,Number,JSON,Object,Array,RegExp,isNaN,document:{}};
ctx.window=ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('modulos/agracta-util.js','utf8'),ctx);
assert.equal(ctx.esc('<a href="x">'),'&lt;a href=&quot;x&quot;&gt;');
assert.equal(ctx.isoToBR('2026-12-14'),'14/12/2026');
assert.equal(ctx.fD(ctx.pD('2026-12-14')),'14/12/2026');
assert.equal(ctx.daysBetween(ctx.pD('2026-12-01'),ctx.pD('2026-12-14')),13);
assert.match(ctx.todayISO(),/^\d{4}-\d{2}-\d{2}$/);
assert.equal(ctx._nP(1,'dia','dias'),'dia');
assert.match(ctx.ic('lock',12),/^<svg class="ic" width="12"/);
assert.match(ctx.uid(),/^s/);

/* Os dados de base também rodam sozinhos: só conteúdo, sem tela. */
assert.ok(arquivos.indexOf('modulos/agracta-dados.js')>=0,'os dados de base estão no index.html');
const dctx={Object,Array,Math}; vm.createContext(dctx);
vm.runInContext(fs.readFileSync('modulos/agracta-dados.js','utf8')+'\n;this.__d={P:P,QPOS:QPOS,FEN:FEN,CC:CC,CL:CL,DD:DD};',dctx);
const d=dctx.__d;
assert.ok(Object.keys(d.P).length>=30,'desenho das quadras');
assert.deepEqual(Object.keys(d.QPOS).sort(),Object.keys(d.P).sort(),'cada quadra desenhada tem posição de rótulo');
assert.equal(d.FEN.Citros,d.FEN.CITROS,'grafia nova de Citros aponta para a fenologia antiga');
assert.ok(d.FEN.Trigo&&d.FEN.Trigo.length>3,'extensão por grupo BBCH preenche culturas novas');
assert.ok(d.CL.indexOf('Trigo')>=0&&d.CC.Trigo,'cultura nova entra na lista e ganha cor');
assert.equal(d.CL.indexOf('Soja'),0,'a lista começa pelas culturas de sempre');
assert.deepEqual(Object.keys(d.DD),[],'nenhum dado operacional no pacote público');

/* Solo e nutrição carregam sozinhos: as funções só usam o app.js quando são
   chamadas. Se alguma linha passar a depender do app.js na carga (como
   SOLO_PROXY=NDVI_PROXY, que por isso mora junto do NDVI_PROXY, hoje em
   modulos/ndvi-gps.js), quebra aqui. */
assert.ok(arquivos.indexOf('modulos/solo.js')>=0,'solo e nutrição estão no index.html');
const guardado={};
const sctx={Object,Array,Math,JSON,Date,String,Number,RegExp,parseFloat,isNaN,
  localStorage:{getItem:k=>(k in guardado?guardado[k]:null),setItem:(k,v)=>{guardado[k]=String(v);}}};
sctx.window=sctx; vm.createContext(sctx);
vm.runInContext(fs.readFileSync('modulos/solo.js','utf8'),sctx);
for(const fn of ['consultarSolo','soloBlocoHtml','soloAnaliseHtml','soloCalagem','soloRecomendar','soloCarregarMapa','toggleSoloLayer'])
  assert.equal(typeof sctx[fn],'function',fn+' existe em modulos/solo.js');
assert.equal(sctx._soloRecorte,false,'o recorte pelas quadras começa desligado');
assert.ok(!/^var SOLO_PROXY\s*=/m.test(fs.readFileSync('modulos/solo.js','utf8')),'SOLO_PROXY fica junto do NDVI_PROXY, fora do solo.js');
const app=fs.readFileSync('app.js','utf8');
const ndviGps=fs.readFileSync('modulos/ndvi-gps.js','utf8');
assert.ok(ndviGps.indexOf('var NDVI_PROXY=')>=0&&ndviGps.indexOf('var SOLO_PROXY=NDVI_PROXY;')>ndviGps.indexOf('var NDVI_PROXY='),'SOLO_PROXY vem depois de NDVI_PROXY, em modulos/ndvi-gps.js');

/* Nuvem e mescla carregam sozinhas e antes do firebase-sync.js, que as chama.
   Na carga só leem o localStorage: a edição pendente e as lápides de quadra/local. */
assert.ok(arquivos.indexOf('modulos/sync-mescla.js')>=0,'nuvem e mescla estão no index.html');
assert.ok(idx.indexOf('modulos/sync-mescla.js')<idx.indexOf('firebase-sync.js'),'a mescla carrega antes do firebase-sync.js');
const g2={'iracema-unsaved':'true','iracema-delq-v1':'{"Q9":1}'};
const mctx={Object,Array,Math,JSON,Date,String,Number,RegExp,parseFloat,isNaN,
  localStorage:{getItem:k=>(k in g2?g2[k]:null),setItem:(k,v)=>{g2[k]=String(v);}}};
mctx.window=mctx; vm.createContext(mctx);
vm.runInContext(fs.readFileSync('modulos/sync-mescla.js','utf8'),mctx);
for(const fn of ['cloudState','cloudBadge','cloudApply','cloudMerge','_mergeAval','_mergeStudy','_mergeAplicacao','_mergeTrilha','saveDelTombs'])
  assert.equal(typeof mctx[fn],'function',fn+' existe em modulos/sync-mescla.js');
assert.equal(mctx._unsavedChanges,true,'a edição pendente do aparelho é lida na carga');
assert.deepEqual(JSON.parse(JSON.stringify(mctx._delQuadras)),{Q9:1},'as lápides de quadra são lidas na carga');
assert.equal(mctx._cloudApplying,false,'nada está sendo aplicado ao carregar');

/* A estatística do estudo carrega sozinha: na carga só lê os pedidos de cálculo
   guardados. Os dois ouvintes do motor (segundo plano e mensagens do iframe)
   ficam no app.js, para a ordem dos ouvintes do app não mudar. */
assert.ok(arquivos.indexOf('modulos/estatistica-estudo.js')>=0,'a estatística do estudo está no index.html');
const g3={'agracta-bio-solicitado':'{"Q1|s1":1}'};
const ectx={Object,Array,Math,JSON,Date,String,Number,RegExp,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:k=>(k in g3?g3[k]:null),setItem:(k,v)=>{g3[k]=String(v);}}};
ectx.window=ectx; vm.createContext(ectx);
const estat=fs.readFileSync('modulos/estatistica-estudo.js','utf8');
vm.runInContext(estat,ectx);
for(const fn of ['statDBC','buildStudyRecord','_tukeyLetters','_ptukey','_bioestatAoa','_pranchaDatas','_bioestatEnsureStudy','_bioestatPump','_bioestatResumoCard','_bioestatIntegratedHtml','studyTestemunha','_avEficacia','studyAudpcHtml','studyChartsHtml'])
  assert.equal(typeof ectx[fn],'function',fn+' existe em modulos/estatistica-estudo.js');
assert.deepEqual(JSON.parse(JSON.stringify(ectx._bioSolicitado)),{'Q1|s1':1},'os pedidos de cálculo guardados são lidos na carga');
assert.equal(ectx._bioEngineReady,false,'o motor começa desligado');
assert.match(ectx.MOTOR_CALCULO,/^agracta-\d+$/,'a versão do cálculo continua declarada');
assert.ok(!/addEventListener\('(message|visibilitychange)'/.test(estat),'os ouvintes do motor não vieram para o módulo');
assert.ok(/window\.addEventListener\('message'/.test(app)&&/addEventListener\('visibilitychange',function\(\)\{ if\(document\.hidden\) _bioestatLiberarMotor/.test(app),'os ouvintes do motor continuam no app.js');
const ft=ectx._ptukey(3.5,3,12); assert.ok(ft>0.9&&ft<0.96,'Tukey embutido responde igual: '+ft);

/* Itens, doses e Agrofit carregam sozinhos: na carga só leem as lápides de
   itens apagados; o banco de itens em si é lido na primeira vez que é usado. */
assert.ok(arquivos.indexOf('modulos/itens.js')>=0,'itens e Agrofit estão no index.html');
const g4={'agracta-itens-del-v1':'{"i9":1}','agracta-itens-v1':'{"i1":{"id":"i1","nome":"X"}}'};
const ictx={Object,Array,Math,JSON,Date,String,Number,RegExp,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:k=>(k in g4?g4[k]:null),setItem:(k,v)=>{g4[k]=String(v);}}};
ictx.window=ictx; vm.createContext(ictx);
vm.runInContext(fs.readFileSync('modulos/itens.js','utf8'),ictx);
for(const fn of ['ensureItens','saveItens','itensLista','itemNovo','_itemFichaHtml','_migracaoHtml','migracaoCandidatos','itemMatrizDose','itemOndeFoiUsado','tratLigarItem','agrofitBusca','agrofitLigarAplicar'])
  assert.equal(typeof ictx[fn],'function',fn+' existe em modulos/itens.js');
assert.equal(ictx.ITENS,null,'o banco de itens só é lido quando usado');
assert.deepEqual(JSON.parse(JSON.stringify(ictx._delItens)),{i9:1},'as lápides de itens são lidas na carga');
assert.equal(vm.runInContext('ensureItens().i1.nome',ictx),'X','o banco de itens é lido do aparelho quando pedido');

/* A calculadora de aplicação carrega sozinha: na carga só lê do aparelho se o
   detalhe e a configuração da calculadora estavam abertos. */
assert.ok(arquivos.indexOf('modulos/calc-aplicacao.js')>=0,'a calculadora de aplicação está no index.html');
const g5={'agracta-calc-cfg-aberta':'1','agracta-calc-detalhe':'1'};
const cctx={Object,Array,Math,JSON,Date,String,Number,RegExp,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:k=>(k in g5?g5[k]:null),setItem:(k,v)=>{g5[k]=String(v);}}};
cctx.window=cctx; vm.createContext(cctx);
vm.runInContext(fs.readFileSync('modulos/calc-aplicacao.js','utf8'),cctx);
for(const fn of ['openCalcAplicacao','openCalcLab','_calcRenderShell','_calcCompute','_labCompute','doseUnidadeDe','doseTextoDe','volumeCaldaDoEstudo','calcVolumeDoTratamento','aplicMetodosDe','studyMetodo','tratMetodo','studyMetodosUsados'])
  assert.equal(typeof cctx[fn],'function',fn+' existe em modulos/calc-aplicacao.js');
assert.equal(cctx._calcCfgAberta,true,'a configuração aberta da calculadora é lida na carga');
assert.equal(cctx._calcDetalhe,true,'o detalhe aberto da calculadora é lido na carga');
assert.equal(cctx._calcSel,null,'nenhum estudo escolhido ao carregar');
assert.deepEqual(Object.keys(cctx.APLIC_METODOS),['tractor','co2','drone','atomizer','lab','granulado'],'o catálogo de métodos continua o mesmo');

/* Equipamento e barra carregam sozinhos: na carga só definem constantes e
   funções, sem ler o aparelho; a barra começa fechada e vazia. */
assert.ok(arquivos.indexOf('modulos/equipamento.js')>arquivos.indexOf('modulos/calc-aplicacao.js'),'o equipamento carrega depois da calculadora');
let lidas6=0;
const qctx={Object,Array,Math,JSON,Date,String,Number,RegExp,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas6++;return null;},setItem:()=>{}}};
qctx.window=qctx; vm.createContext(qctx);
vm.runInContext(fs.readFileSync('modulos/equipamento.js','utf8'),qctx);
for(const fn of ['_perfisEquip','perfilEquipGravar','perfilEquipUsar','perfilEquipOfertaHtml','_parseBicos','calcBarraTaxa','calcBarraOperacao','calcBarraParcela','calcBarraAvisos','calcBarraResumo','calcBarraHtml','calcBarraCfg'])
  assert.equal(typeof qctx[fn],'function',fn+' existe em modulos/equipamento.js');
assert.equal(lidas6,0,'o equipamento não lê o aparelho ao carregar');
assert.equal(qctx.PERFIL_EQUIP_KEY,'agracta-perfil-equip-v1','a chave dos perfis continua a mesma');
assert.deepEqual(Object.keys(qctx.CALC_BARRA_EQUIP),['tractor','co2'],'as duas máquinas da barra continuam as mesmas');
assert.equal(qctx._calcBarra,null,'nenhuma barra aberta ao carregar');
assert.equal(qctx._calcBarraAberta,false,'a barra começa fechada');

/* A memória de cálculo e a baixa em lote carregam sozinhas: na carga só
   definem funções, sem ler o aparelho. */
assert.ok(arquivos.indexOf('modulos/aplicacao-memoria.js')>arquivos.indexOf('modulos/equipamento.js'),'a memória de cálculo carrega depois do equipamento');
let lidas7=0;
const apctx={Object,Array,Math,JSON,Date,String,Number,RegExp,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas7++;return null;},setItem:()=>{}}};
apctx.window=apctx; vm.createContext(apctx);
vm.runInContext(fs.readFileSync('modulos/aplicacao-memoria.js','utf8'),apctx);
for(const fn of ['_calcConfigAtual','aplicacaoHerancaHtml','aplicacaoHerancaLabHtml','calcConfigDoEstudo','calcConfigDoEstudoLab','calcMemoria','calcMemoriaLab','calcMemoriaTexto','calcGravarMemoria','calcMemoriaBoxHtml','aplicacaoMemoriaResumo','aplicacaoConsumos','consumoPlanoDaAplicacao','aplicacaoBaixarLotes','consumoBlocoHtml','consumoConferir'])
  assert.equal(typeof apctx[fn],'function',fn+' existe em modulos/aplicacao-memoria.js');
assert.equal(lidas7,0,'a memória de cálculo não lê o aparelho ao carregar');

/* A tela de avaliação carrega sozinha: na carga só define constantes, estado
   vazio e funções, sem ler o aparelho. Os ouvintes de topo da avaliação
   continuam no app.js. */
assert.ok(arquivos.indexOf('modulos/avaliacao.js')>arquivos.indexOf('modulos/aplicacao-memoria.js'),'a avaliação carrega depois da memória de cálculo');
let lidas8=0;
const avctx={Object,Array,Math,JSON,Date,String,Number,RegExp,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas8++;return null;},setItem:()=>{}}};
avctx.window=avctx; vm.createContext(avctx);
vm.runInContext(fs.readFileSync('modulos/avaliacao.js','utf8'),avctx);
for(const fn of ['_avTipo','renderAvGrid','_avGravaLocal','_avGravaLocalJa','_avPersistNow','openStudyEditAvaliacao'])
  assert.equal(typeof avctx[fn],'function',fn+' existe em modulos/avaliacao.js');
assert.equal(lidas8,0,'a avaliação não lê o aparelho ao carregar');
assert.deepEqual(Object.keys(avctx.AV_TIPOS),['pct','numero','contagem','razao','escala'],'os tipos de variável continuam os mesmos');
assert.equal(avctx._avGravaTimer,null,'nenhuma gravação pendente ao carregar');
assert.deepEqual(JSON.parse(JSON.stringify(avctx._avGrid)),{variaveis:[],notas:{},tipos:{},meta:{},varcfg:{},bruto:{}},'a grade começa vazia');
const appFonte=fs.readFileSync('app.js','utf8');
assert.ok(appFonte.indexOf('if(!window.__avFichaEv)')>=0&&appFonte.indexOf('!window.__avGravaEv')>=0,'os ouvintes de topo da avaliação ficam no app.js');

/* O laboratório (bancada, arena, D0 e bioensaios) carrega sozinho: na carga
   só define constantes e funções, sem ler o aparelho. */
assert.ok(arquivos.indexOf('modulos/laboratorio.js')>arquivos.indexOf('modulos/avaliacao.js'),'o laboratório carrega depois da avaliação');
let lidas9=0;
const labctx={Object,Array,Math,JSON,Date,String,Number,RegExp,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas9++;return null;},setItem:()=>{}}};
labctx.window=labctx; vm.createContext(labctx);
vm.runInContext(fs.readFileSync('modulos/laboratorio.js','utf8'),labctx);
for(const fn of ['studyEhBancada','bancadaPotes','openBancada','openStudyParcelas','arenaDoEstudo','arenaEditorHtml','condicaoInicialHtml','arenaGraficosHtml','bioensaioMetodo','bioensaioDados','bioensaioPainelHtml','bioensaioRelatorio'])
  assert.equal(typeof labctx[fn],'function',fn+' existe em modulos/laboratorio.js');
assert.equal(lidas9,0,'o laboratório não lê o aparelho ao carregar');
assert.equal(labctx._bancadaVer,null,'nenhum pote aberto ao carregar');

assert.ok(arquivos.indexOf('modulos/backup-exportar.js')>arquivos.indexOf('modulos/laboratorio.js'),'os backups carregam depois do laboratório');
let lidas10=0;
const bkctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas10++;return null;},setItem:()=>{}}};
bkctx.window=bkctx; vm.createContext(bkctx);
vm.runInContext(fs.readFileSync('modulos/backup-exportar.js','utf8'),bkctx);
for(const fn of ['safetySnap','safetyBackup','safetyApply','safetyRestoreAt','openBackups','openCloudHistory','cloudHistoryRestore','integridadeScan','openIntegridade','openArmazenamento','exportData','importData','_libSob','_loadSheetJS','_pedirSenhaBackup','_abrirBackupDoBanco'])
  assert.equal(typeof bkctx[fn],'function',fn+' existe em modulos/backup-exportar.js');
assert.equal(lidas10,0,'os backups não leem o aparelho ao carregar');
assert.equal(bkctx._safetyView.length,0,'nenhum backup listado ao carregar');

assert.ok(arquivos.indexOf('modulos/registro-bpl.js')>arquivos.indexOf('modulos/backup-exportar.js'),'o registro BPL carrega depois dos backups');
let lidas11=0;
const rgctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas11++;return null;},setItem:()=>{}}};
rgctx.window=rgctx; vm.createContext(rgctx);
vm.runInContext(fs.readFileSync('modulos/registro-bpl.js','utf8'),rgctx);
for(const fn of ['estudoFinalizado','finalizarEstudo','reabrirEstudo','protocoloVivoHtml','aprovarProtocolo','registrarDesvio','openRubrica','journalAval','journalGetAll','exportAvalJournal','openAvalRecovery','saveAvaliacao','assinarAvaliacao','closeEventEdit'])
  assert.equal(typeof rgctx[fn],'function',fn+' existe em modulos/registro-bpl.js');
assert.equal(lidas11,0,'o registro BPL não lê o aparelho ao carregar');
assert.equal(rgctx._rubricaCb,null,'nenhuma assinatura aberta ao carregar');

assert.ok(arquivos.indexOf('modulos/hoje-busca.js')>arquivos.indexOf('modulos/registro-bpl.js'),'o painel Hoje carrega depois do registro BPL');
let lidas12=0;
const hjctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas12++;return null;},setItem:()=>{}}};
hjctx.window=hjctx; vm.createContext(hjctx);
vm.runInContext(fs.readFileSync('modulos/hoje-busca.js','utf8'),hjctx);
for(const fn of ['openToday','closeToday','collectTodayEvents','renderToday','renderTodayCard','goToStudy','quickRegisterAplicacao','quickRegisterAvaliacao','openSearch','closeSearch','onSearchInput','renderSearchResults','jumpToQuadra','jumpToStudy','injectTopbarButtons','updateTodayBadge'])
  assert.equal(typeof hjctx[fn],'function',fn+' existe em modulos/hoje-busca.js');
assert.equal(lidas12,0,'o painel Hoje não lê o aparelho ao carregar');
assert.equal(hjctx._searchTimer,null,'nenhuma busca pendente ao carregar');

assert.ok(arquivos.indexOf('modulos/janela-ambiental.js')>arquivos.indexOf('modulos/hoje-busca.js'),'a janela ambiental carrega depois do painel Hoje');
let lidas13=0;
const jactx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas13++;return null;},setItem:()=>{}}};
jactx.window=jactx; vm.createContext(jactx);
vm.runInContext(fs.readFileSync('modulos/janela-ambiental.js','utf8'),jactx);
for(const fn of ['posDaAplicacao','consultarPos','posResumo','posRessalvas','posBlocoHtml','posManual','posBuscar','janelaAplicacaoAnterior','janelaDaAvaliacao','consultarJanela','janelaResumo','janelaCobertura'])
  assert.equal(typeof jactx[fn],'function',fn+' existe em modulos/janela-ambiental.js');
assert.equal(lidas13,0,'a janela ambiental não lê o aparelho ao carregar');
assert.equal(jactx.POS_HORAS_PADRAO,48,'a chuva depois da aplicação olha 48 horas por padrão');
assert.deepEqual(Object.keys(jactx._posEstado).concat(Object.keys(jactx._janelaEstado)),[],'nenhuma consulta pendente ao carregar');

assert.ok(arquivos.indexOf('modulos/avaliacao-conferencia.js')>arquivos.indexOf('modulos/janela-ambiental.js'),'a conferência da avaliação carrega depois da janela ambiental');
let lidas14=0;
const cfctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas14++;return null;},setItem:()=>{}}};
cfctx.window=cfctx; vm.createContext(cfctx);
vm.runInContext(fs.readFileSync('modulos/avaliacao-conferencia.js','utf8'),cfctx);
for(const fn of ['avDupla','avAvaliadores','avConsolidar','avToggleDupla','avTrocarQuem','avDuplaHtml','avConcordancia','_avLegendaHtml','avAcumulaCol','avTriagemImediata','avForenseCompletaAgendar','avForenseCompletaPintar','avForenseCompletaStatus'])
  assert.equal(typeof cfctx[fn],'function',fn+' existe em modulos/avaliacao-conferencia.js');
assert.equal(lidas14,0,'a conferência da avaliação não lê o aparelho ao carregar');
assert.equal(cfctx._avQuem,null,'nenhum avaliador escolhido ao carregar');
assert.equal(cfctx._avFcT,null,'nenhuma triagem forense agendada ao carregar');
assert.ok(app.indexOf("ev.target.closest('#avGridWrap')")>=0,'o ouvinte da triagem imediata continua no app.js');

assert.ok(arquivos.indexOf('modulos/exportar-estudo.js')>arquivos.indexOf('modulos/avaliacao-conferencia.js'),'o exportar carrega depois da conferência da avaliação');
let lidas15=0;
const exctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas15++;return null;},setItem:()=>{}}};
exctx.window=exctx; vm.createContext(exctx);
vm.runInContext(fs.readFileSync('modulos/exportar-estudo.js','utf8'),exctx);
for(const fn of ['buildStudyModelo','copyStudyModelo','copyStudyDados','buildStudySinergista','downloadStudySinergista','showStudyWorkbookFormats','downloadStudyWorkbook','downloadStudyARM','studyExport','showStudyExportModal'])
  assert.equal(typeof exctx[fn],'function',fn+' existe em modulos/exportar-estudo.js');
assert.equal(lidas15,0,'o exportar não lê o aparelho ao carregar');
assert.ok(/^function showD\(/m.test(fs.readFileSync('modulos/quadra.js','utf8')),'o painel da quadra (showD) mora em modulos/quadra.js, fora do exportar');

assert.ok(arquivos.indexOf('modulos/agenda.js')>arquivos.indexOf('modulos/exportar-estudo.js'),'a agenda carrega depois do exportar');
let lidas16=0;
const agctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas16++;return null;},setItem:()=>{}}};
agctx.window=agctx; vm.createContext(agctx);
vm.runInContext(fs.readFileSync('modulos/agenda.js','utf8'),agctx);
for(const fn of ['toggleAgenda','agSetModo','agCalItens','renderAgenda','agMes','agMesHoje','agDia','abrirAgendaNoDia','closeAgendaAndOpen','updateAgendaBadge'])
  assert.equal(typeof agctx[fn],'function',fn+' existe em modulos/agenda.js');
assert.equal(lidas16,0,'a agenda não lê o aparelho ao carregar');
assert.equal(agctx.agModo,null,'nenhum modo de agenda escolhido ao carregar');
assert.ok(/^var data=\{\},agO=false/m.test(app),'a variável da agenda aberta continua no app.js');

assert.ok(arquivos.indexOf('modulos/ndvi-gps.js')>arquivos.indexOf('modulos/agenda.js'),'o NDVI e o GPS carregam depois da agenda');
let lidas17=0;
const ngctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  location:{hostname:'agracta.com.br'},
  localStorage:{getItem:()=>{lidas17++;return null;},setItem:()=>{}}};
ngctx.window=ngctx; vm.createContext(ngctx);
vm.runInContext(fs.readFileSync('modulos/ndvi-gps.js','utf8'),ngctx);
for(const fn of ['proxyFetch','ndviToggleZonas','computeQuadraMeans','renderNdviRank','ndviBBox','ndviToggleProbe','onProbeClick','gpsBest','autoLocateOnOpen','locateMe','navStartQuadra','navStart','navStop','ndviSetOpacity','ndviLoadImage','ndviSerie','showSerieModal','serieSvg'])
  assert.equal(typeof ngctx[fn],'function',fn+' existe em modulos/ndvi-gps.js');
assert.equal(lidas17,0,'o NDVI e o GPS não leem o aparelho ao carregar');
assert.ok(/^https:\/\//.test(ngctx.NDVI_PROXY)&&ngctx.SOLO_PROXY===ngctx.NDVI_PROXY,'fora do localhost o proxy é o da nuvem, e o do solo é o mesmo');
assert.equal(ngctx._navWatch,null,'nenhuma navegação ligada ao carregar');
assert.ok(/^function deleteQuadraFromEdit\(/m.test(app),'apagar a quadra na edição continua no app.js');

assert.ok(arquivos.indexOf('modulos/notas-campo.js')>arquivos.indexOf('modulos/ndvi-gps.js'),'as notas de campo carregam depois do NDVI e do GPS');
let lidas18=0;
const ncctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas18++;return null;},setItem:()=>{}}};
ncctx.window=ncctx; vm.createContext(ncctx);
vm.runInContext(fs.readFileSync('modulos/notas-campo.js','utf8'),ncctx);
for(const fn of ['loadNotas','saveNotas','ensureNotas','_fotoNotaGuardar','baixarFotoNota','toggleScoutingMode','onMapClickScouting','scoutingUseGPS','findQuadraContaining','openNoteModal','closeNoteModal','handleNotePhoto','resizeImage','saveNoteForm','renderNotas','getNotePopupHtml','editarNota','_salvarNotaEditada','irParaNota','toggleNoteResolved','deleteNote'])
  assert.equal(typeof ncctx[fn],'function',fn+' existe em modulos/notas-campo.js');
assert.equal(lidas18,0,'as notas de campo não leem o aparelho ao carregar');
assert.equal(ncctx.NOTAS_CAMPO,null,'a lista de notas só é lida quando alguém pede');
assert.equal(ncctx.scoutingModeActive,false,'o modo observação começa desligado');
assert.ok(/^function toggleToolDock\(/m.test(app)&&/^try\{ toggleToolDock\(false\); \}catch\(e\)\{\}/m.test(app),'a gaveta de ferramentas e o seu estado inicial continuam no app.js');

assert.ok(arquivos.indexOf('modulos/clima.js')>arquivos.indexOf('modulos/ndvi-gps.js'),'o clima carrega depois do NDVI, de onde copia o proxy');
let lidas19=0;
const clctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  NDVI_PROXY:'https://proxy.exemplo',
  localStorage:{getItem:()=>{lidas19++;return null;},setItem:()=>{}}};
clctx.window=clctx; vm.createContext(clctx);
vm.runInContext(fs.readFileSync('modulos/clima.js','utf8'),clctx);
for(const fn of ['_climaStationForCoord','climaMatch','toggleClima','buildClimaPanel','_climaMapCoord','climaLocalLoad','climaLocalRender','climaChipPinta','climaChipAtualiza','climaChipIniciar','climaFonteSet','climaInit','climaLoad','sunriseSunset','_kmEntre','climaRender'])
  assert.equal(typeof clctx[fn],'function',fn+' existe em modulos/clima.js');
assert.equal(lidas19,0,'o clima não lê o aparelho ao carregar');
assert.equal(clctx.CLIMA_PROXY,'https://proxy.exemplo','o proxy do clima copia o do NDVI');
assert.equal(clctx.CLIMA_STATION_RADIUS_KM,10,'raio da estação continua 10 km');
assert.ok(clctx._climaTimer===null&&clctx._climaChipTimer===null&&clctx._climaChipUltimo===null,'nenhum relógio do clima ligado e nenhuma leitura ao carregar');

assert.ok(arquivos.indexOf('modulos/quadra.js')>arquivos.indexOf('modulos/clima.js'),'a quadra carrega depois do clima');
let lidas20=0;
const qdctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas20++;return null;},setItem:()=>{}}};
qdctx.window=qdctx; vm.createContext(qdctx);
vm.runInContext(fs.readFileSync('modulos/quadra.js','utf8'),qdctx);
for(const fn of ['quadraAreaHa','quadraCenter','_parseParcelaDim','_parcelaDimTexto','quadraDims','showD','toggleEstudosFinalizados','renderStudyCard','closeDetail','getCulturas','ecReadRows','renderEcRows','ecAddRow','ecDelRow','openE','closeEdit','saveE','deleteStudy'])
  assert.equal(typeof qdctx[fn],'function',fn+' existe em modulos/quadra.js');
assert.equal(lidas20,0,'a quadra não lê o aparelho ao carregar');
assert.equal(qdctx._qFinAberto,false,'o histórico de finalizados começa recolhido');
assert.ok(Array.isArray(qdctx._ecRows)&&qdctx._ecRows.length===0,'nenhuma linha de cultura em edição ao carregar');
assert.equal(qdctx._parseParcelaDim('5,5x4').largura,4,'a medida da parcela continua lida igual');
assert.ok(/^function deleteQuadraFromEdit\(/m.test(app),'apagar a quadra continua no app.js');

assert.ok(arquivos.indexOf('modulos/fenologia.js')>arquivos.indexOf('modulos/quadra.js'),'a fenologia carrega depois da quadra');
let lidas21=0;
const fnctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas21++;return null;},setItem:()=>{}}};
fnctx.window=fnctx; vm.createContext(fnctx);
vm.runInContext(fs.readFileSync('modulos/fenologia.js','utf8'),fnctx);
for(const fn of ['_nucleoBBCH','bbchListDaQuadra','getBBCHList','getBBCHOrigem','bbchAvisoHtml','getBBCHInfo','bbchRotulo','studyCultura','studyVariedade','_plantioISO','studyPlantio'])
  assert.equal(typeof fnctx[fn],'function',fn+' existe em modulos/fenologia.js');
assert.equal(lidas21,0,'a fenologia não lê o aparelho ao carregar');
assert.ok(!/^function (getBBCHList|studyCultura)\(/m.test(app),'as escalas da tela e a identificação do ensaio não estão mais no app.js');

assert.ok(arquivos.indexOf('modulos/estudo-modelo.js')>arquivos.indexOf('modulos/fenologia.js'),'o modelo do estudo carrega depois da fenologia');
let lidas22=0;
const emctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas22++;return null;},setItem:()=>{}}};
emctx.window=emctx; vm.createContext(emctx);
vm.runInContext(fs.readFileSync('modulos/estudo-modelo.js','utf8'),emctx);
for(const fn of ['newStudy','newTratamento','_fundeAval','_dedupeAvaliacoes','_numBR','normalizeStudy'])
  assert.equal(typeof emctx[fn],'function',fn+' existe em modulos/estudo-modelo.js');
assert.equal(lidas22,0,'o modelo do estudo não lê o aparelho ao carregar');
assert.ok(Array.isArray(emctx.TIPOS_AVALIACAO)&&emctx.TIPOS_AVALIACAO.length>0,'os tipos de avaliação estão no modelo');
assert.equal(emctx._numBR('1,5'),1.5,'número com vírgula continua lido igual');
assert.ok(/^function _avHoraAgora\(/m.test(app),'carimbar a hora da avaliação continua no app.js');

assert.ok(arquivos.indexOf('modulos/identidade.js')>arquivos.indexOf('modulos/estudo-modelo.js'),'quem assina carrega depois do modelo do estudo');
let lidas23=0;
const idctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas23++;return null;},setItem:()=>{}}};
idctx.window=idctx; vm.createContext(idctx);
vm.runInContext(fs.readFileSync('modulos/identidade.js','utf8'),idctx);
for(const fn of ['_identidadeEhEmail','_identidadeNomeValido','_nomeCadastradoPorEmail','_identidadeBPL','_currentUserName','_nomeParaAssinatura','_gravarNomeAssinatura','definirMeuNome','_definirMeuNomeAplicar'])
  assert.equal(typeof idctx[fn],'function',fn+' existe em modulos/identidade.js');
assert.equal(lidas23,0,'quem assina não lê o aparelho ao carregar');
assert.equal(idctx._identidadeEhEmail('a@b.com'),true,'e-mail continua reconhecido como e-mail');

assert.ok(arquivos.indexOf('modulos/trilha-avaliacao.js')>arquivos.indexOf('modulos/identidade.js'),'a trilha carrega depois de quem assina');
let lidas24=0;
const trctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas24++;return null;},setItem:()=>{}}};
trctx.window=trctx; vm.createContext(trctx);
vm.runInContext(fs.readFileSync('modulos/trilha-avaliacao.js','utf8'),trctx);
for(const fn of ['_trilhaAcaoRotulo','logStudyAuditInObject','_avDiffCells','_avPendLer','_avPendGravar','_avBaseGuardar','_avBaseSoltar','_avPendMarcar','_avTrilhaRecuperar','_avBaseDe','_avValorBR','_avDiffBruto','_avTrilhaResumo','_avTrilhaPendente','reabrirAvaliacao','studyAuditHtml'])
  assert.equal(typeof trctx[fn],'function',fn+' existe em modulos/trilha-avaliacao.js');
assert.equal(lidas24,0,'a trilha não lê o aparelho ao carregar');
assert.ok(trctx._avBase===null&&trctx._avReopen===null,'nenhuma avaliação aberta nem reaberta ao carregar');
assert.equal(trctx._AV_TRILHA_KEY,'agracta-av-trilha-pendente','a chave do pendente no aparelho não muda');
assert.ok(/^if\(typeof window!=='undefined' && !window\.__avTrilhaEv\)\{/m.test(app),'os ouvintes de sair e voltar à página continuam no app.js');

let lidas25=0;
const dlctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas25++;return null;},setItem:()=>{}}};
dlctx.window=dlctx; vm.createContext(dlctx);
vm.runInContext(fs.readFileSync('modulos/delineamento.js','utf8'),dlctx);
for(const fn of ['_repLetter','_repDisplay','_repIndex','_parseCampoCode','_campoCode','_studyProtocolKey','_niveisSub','delineamentoPendencia','_rzConfereDesenho','_rzDQL','_rzSubdividida','_randomizacaoValida','_modeloRandomizacao','_hashSeed','_seedRand','_shuffleCopy','buildRandomizacao','ensureStudyRandomizacao','randomizacaoToText','parseRandomizacaoText','_parseRandomizacaoTextBase','_rzLibCompat','_rzLibOptions','_avRowKey','_avRowsForStudy','_avNota','_avStudy'])
  assert.equal(typeof dlctx[fn],'function',fn+' existe em modulos/delineamento.js');
assert.equal(lidas25,0,'o sorteio das parcelas não lê o aparelho ao carregar');
assert.equal(dlctx._repLetter(1),'A'); assert.equal(dlctx._repLetter(27),'AA'); assert.equal(dlctx._repIndex('AA'),27);
assert.equal(dlctx._campoCode(9,2),'9B','o código de campo continua tratamento + letra da repetição');
assert.equal(dlctx._avRowKey('T1',3),'T1R3','a chave da parcela na avaliação não muda');
assert.ok(dlctx.RANDOMIZACAO_MODELOS&&Object.keys(dlctx.RANDOMIZACAO_MODELOS).length>0,'os modelos padrão da planilha vieram junto');

let lidas26=0;
const evctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas26++;return null;},setItem:()=>{}}};
evctx.window=evctx; vm.createContext(evctx);
vm.runInContext(fs.readFileSync('modulos/eventos-estudo.js','utf8'),evctx);
for(const fn of ['_avTemNota','studyEventsV2','estudoAvisosEstoque','notasDoEstudo','nextEventV2','nextAcaoV2'])
  assert.equal(typeof evctx[fn],'function',fn+' existe em modulos/eventos-estudo.js');
assert.equal(lidas26,0,'os eventos do estudo não leem o aparelho ao carregar');
assert.equal(evctx._avTemNota({notas:{}}),false,'avaliação sem nota não conta como registrada');
assert.equal(evctx._avTemNota({notas:{T1R1:{v1:'3'}}}),true,'uma nota preenchida já conta como registrada');

let lidas27=0;
const pectx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas27++;return null;},setItem:()=>{}}};
pectx.window=pectx; vm.createContext(pectx);
vm.runInContext(fs.readFileSync('modulos/painel-estudo.js','utf8'),pectx);
for(const fn of ['_studyRandomOk','_protocoloStatusCurto','_studyWorkflow','studyGoStage','_studyWorkflowHtml','avRotuloMomento','_pendOpts','pendenciasDoEstudo','pendRetomada','pendIr','pendListaHtml'])
  assert.equal(typeof pectx[fn],'function',fn+' existe em modulos/painel-estudo.js');
assert.equal(lidas27,0,'a jornada do estudo e as pendências não leem o aparelho ao carregar');

let lidas28=0;
const prctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas28++;return null;},setItem:()=>{}}};
prctx.window=prctx; vm.createContext(prctx); vm.runInContext(fs.readFileSync('modulos/agracta-util.js','utf8'),prctx);
vm.runInContext(fs.readFileSync('modulos/protocolo-importar.js','utf8'),prctx);
for(const fn of ['_protoNorm','_protoEmpty','_protoNum','_protoIso','_protoAddDays','_clipToAoa','_protoRowsText','_protoValue','_protoSchedule','_protoVariableTitle','_protoDateTitle','_protoClima','parseStudyProtocolRows','_mergeProtocolAvaliacoes','_mergeProtocolClima','applyStudyProtocol','importStudyProtocolPaste','importStudyProtocolFile','_importStudyProtocolLer'])
  assert.equal(typeof prctx[fn],'function',fn+' existe em modulos/protocolo-importar.js');
assert.equal(lidas28,0,'o protocolo inteligente não lê o aparelho ao carregar');
assert.equal(JSON.stringify(prctx._clipToAoa('a\tb\n"x\ty"\tz')),JSON.stringify([['a','b'],['x\ty','z']]),'texto colado do Excel respeita aspas com TAB');
assert.equal(prctx._protoAddDays('2026-12-01',7),'2026-12-08','o calendário do protocolo soma dias igual');

let lidas29=0;
const jpctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas29++;return null;},setItem:()=>{}}};
jpctx.window=jpctx; vm.createContext(jpctx);
vm.runInContext(fs.readFileSync('modulos/janela-protocolo.js','utf8'),jpctx);
for(const fn of ['janelaToggle','_janelaDoEstudo','_janelaIntervalo','_janelaEhPrimeira','_janelaParaConferir','_janelaClimaEfetivo','_janelaClimaDaTela','janelaConfereHtml','_janelaAoMudar','_janelaRepinta','janelaRegistro','janelaCampoHtml','janelaDaTela'])
  assert.equal(typeof jpctx[fn],'function',fn+' existe em modulos/janela-protocolo.js');
assert.equal(lidas29,0,'a janela do protocolo na tela não lê o aparelho ao carregar');
assert.ok(jpctx._janelaAberta===false&&jpctx._janelaCtx===null,'a janela começa fechada e sem clima guardado');

let lidas30=0;
const acctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas30++;return null;},setItem:()=>{}}};
acctx.window=acctx; vm.createContext(acctx);
vm.runInContext(fs.readFileSync('modulos/achados-estudo.js','utf8'),acctx);
for(const fn of ['_agrofitCultCarregar','agrofitAchadosCultura','protocoloVerificaHtml','_forenseAchadosEstudo','_forenseDominio','_forenseAchados','_forenseDe','_autorBPL'])
  assert.equal(typeof acctx[fn],'function',fn+' existe em modulos/achados-estudo.js');
assert.equal(lidas30,0,'os achados do estudo não leem o aparelho ao carregar');
assert.ok(acctx._agrofitCult===null&&acctx._agrofitCultCarregando===false,'o catálogo de culturas do Agrofit só carrega quando pedido');

let lidas31=0;
const pcctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas31++;return null;},setItem:()=>{}}};
pcctx.window=pcctx; vm.createContext(pcctx);
vm.runInContext(fs.readFileSync('modulos/prancha-estudo.js','utf8'),pcctx);
for(const fn of ['_pranchaNomeEN','_pnum','_pranchaPayload','openPranchaEstudo'])
  assert.equal(typeof pcctx[fn],'function',fn+' existe em modulos/prancha-estudo.js');
assert.equal(lidas31,0,'a prancha do estudo não lê o aparelho ao carregar');
assert.equal(pcctx._pranchaMetVaria,false,'a prancha começa sem métodos que variam');
assert.ok(pcctx._pnum('1,5')===1.5&&pcctx._pnum('')===null,'o número da aplicação na prancha continua lendo vírgula e vazio');

let lidas32=0;
const cpctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas32++;return null;},setItem:()=>{}}};
cpctx.window=cpctx; vm.createContext(cpctx);
vm.runInContext(fs.readFileSync('modulos/croqui-prancha.js','utf8'),cpctx);
for(const fn of ['_croquiSolo','_croquiPayload','openCroqui','_openPranchaFrame','_probitTextoDoEstudo','abrirProbit','closePrancha'])
  assert.equal(typeof cpctx[fn],'function',fn+' existe em modulos/croqui-prancha.js');
assert.equal(lidas32,0,'o croqui e a moldura das pranchas não leem o aparelho ao carregar');
assert.ok(/^window\.addEventListener\('message',function\(ev\)\{/m.test(app),'o ouvinte de mensagens das pranchas continua no app.js');

let lidas33=0;
const tmctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas33++;return null;},setItem:()=>{}}};
tmctx.window=tmctx; vm.createContext(tmctx);
vm.runInContext(fs.readFileSync('modulos/tratamento-mistura.js','utf8'),tmctx);
for(const fn of ['seTratCompNovo','seTratCompCancelar','seTratCompItemNovoSalvar','seTratCompConfirmar','seTratCompEditar','seTratCompRemover','seTratCompLote','seAlvoCatalogo','seEscadaAbrir','seTratItem','seTratDose','seTratLote','seTratUnidade','seTratDoseDigitada'])
  assert.equal(typeof tmctx[fn],'function',fn+' existe em modulos/tratamento-mistura.js');
assert.equal(lidas33,0,'a mistura e a unidade do tratamento não leem o aparelho ao carregar');
assert.equal(tmctx._seTratDoseComUnidade('500','mg/ha'),'500 mg/ha','a dose recebe a unidade escolhida igual');
assert.equal(tmctx._seCompNumero('1,5'),1.5,'o componente lê vírgula igual');
{ const _ca=fs.readFileSync('modulos/cadastro-assistente.js','utf8');
  assert.ok(/^var _seCompNovoIdx=null;/m.test(_ca)&&/^var workingStudy=null;/m.test(_ca),'o estudo em edição e o estado do compositor ficam declarados no assistente do cadastro (desde a 522)'); }

let lidas34=0;
const aprctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas34++;return null;},setItem:()=>{}}};
aprctx.window=aprctx; vm.createContext(aprctx);
vm.runInContext(fs.readFileSync('modulos/avaliacoes-programadas.js','utf8'),aprctx);
for(const fn of ['_parseMomentos','_instanteMomento','_gerarAvalMomentos','gerarAvaliacoesAuto','_tratDiferencas'])
  assert.equal(typeof aprctx[fn],'function',fn+' existe em modulos/avaliacoes-programadas.js');
assert.equal(lidas34,0,'as avaliações programadas não leem o aparelho ao carregar');
{ const m=aprctx._parseMomentos('2h, 1d, 2d','dias');
  assert.ok(m.length===3&&m[0].unidade==='HAT'&&m[0].valor===2&&m[2].unidade==='DAT'&&m[2].dias===2,'horas e dias misturados continuam lidos igual'); }

{ let lidas35=0;
const aplcctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas35++;return null;},setItem:()=>{}}};
aplcctx.window=aplcctx; vm.createContext(aplcctx);
vm.runInContext(fs.readFileSync('modulos/aplicacao-condicoes.js','utf8'),aplcctx);
for(const fn of ['_nextAplData','_aplRenderClimaBox','aplMarcarClima','_aplCondInicial','_aplCondHtml','_aplCondLer','_aplDiff','corrigirAplicacao','openStudyEditAplicacao','_aplDataMudou'])
  assert.equal(typeof aplcctx[fn],'function',fn+' existe em modulos/aplicacao-condicoes.js');
assert.equal(lidas35,0,'a tela da aplicação não lê o aparelho ao carregar');
assert.equal(aplcctx.editingAplId,null,'nenhuma aplicação aberta ao carregar');
assert.equal(aplcctx.draftAp,null,'nenhum rascunho de aplicação ao carregar');
assert.equal(aplcctx._aplGrausDir(0),'N'); assert.equal(aplcctx._aplGrausDir(200),'S'); assert.equal(aplcctx._aplGrausDir(-45),'NO');
assert.equal(aplcctx._aplValorBR('2026-12-15'),'15/12/2026'); assert.equal(aplcctx._aplValorBR('2.5'),'2,5'); assert.equal(aplcctx._aplValorBR(''),'(vazio)');
assert.equal(aplcctx._aplFonteClima({fonte:'estacao_x'}),'estacao'); assert.equal(aplcctx._aplFonteClima(null),'modelo');
}
{ let lidas36=0;
const carctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas36++;return null;},setItem:()=>{}}};
carctx.window=carctx; vm.createContext(carctx);
vm.runInContext(fs.readFileSync('modulos/carimbo-aplicacao.js','utf8'),carctx);
for(const fn of ['_carimboFind','_carimboSet','_carimboLoc','_carimboClima','_carimboNdvi','carimbar','_recarimbaEvento','_carimboQuando','_carimboTSV','carimboHtml','saveAplicacao'])
  assert.equal(typeof carctx[fn],'function',fn+' existe em modulos/carimbo-aplicacao.js');
assert.equal(lidas36,0,'o carimbo não lê o aparelho ao carregar');
assert.equal(carctx.APP_VER,'matriz','marca do app no carimbo');
assert.equal(carctx._lastGps,null,'sem GPS guardado ao carregar');
assert.equal(carctx._carimboQuando(null,'2026-12-15','08:30:00'),'2026-12-15 08:30');
assert.equal(carctx._carimboQuando({dataEvento:'2026-12-14'},'2026-12-15',''),'2026-12-14');
assert.equal(carctx._carimboTSV(null),'');
}
{ let lidas37=0;
const admctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas37++;return null;},setItem:()=>{}}};
admctx.window=admctx; vm.createContext(admctx);
vm.runInContext(fs.readFileSync('modulos/admin-conformidade.js','utf8'),admctx);
for(const fn of ['ensureISMS','openComplianceISMS','saveISMS','exportISMS','openAdminPanel','showAdminDashboard','closeAdminDashboard','renderAdminDashboard','_genSenhaTec','adminGenSenha','criarAcessoTecnico','_renderPerfisList','_esquecerDoRoster','addAllowedUser','removeAllowedUser'])
  assert.equal(typeof admctx[fn],'function',fn+' existe em modulos/admin-conformidade.js');
assert.equal(lidas37,0,'o painel do administrador não lê o aparelho ao carregar');
assert.equal(admctx._ISMS_FIELDS.length,9,'campos do ISMS'); assert.equal(admctx._ISMS_MAPA.length,11,'quadro de conformidade');
{ const sx=admctx._genSenhaTec(); assert.ok(/^[A-HJ-NP-Za-km-z2-9]{10}$/.test(sx),'senha gerada sem letras ambíguas'); }
}
{ let lidas38=0;
const ppctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas38++;return null;},setItem:()=>{}}};
ppctx.window=ppctx; vm.createContext(ppctx); vm.runInContext(fs.readFileSync('modulos/agracta-util.js','utf8'),ppctx);
vm.runInContext(fs.readFileSync('modulos/protocolo-planilha.js','utf8'),ppctx);
for(const fn of ['_impNorm','_impAoaFromText','_impFindVal','_impDateISO','_impTratamentos','_importParse','openImportProtocolo','closeImport','_impFromFile','_impLerArquivo','_impAnalyze','_impRun','_impCriar'])
  assert.equal(typeof ppctx[fn],'function',fn+' existe em modulos/protocolo-planilha.js');
assert.equal(lidas38,0,'a importação da planilha não lê o aparelho ao carregar');
assert.equal(ppctx._impParsed,null); assert.equal(ppctx._impQid,''); assert.equal(ppctx._impRawAoa,null);
assert.equal(ppctx._impNorm(' Código do Ensaio: '),'codigo do ensaio','rótulo lido sem acento e sem dois-pontos');
assert.equal(ppctx._impDateISO('15/12/2026'),'2026-12-15');
assert.equal(ppctx._impFindVal([['Cultura:','Soja']],['cultura']),'Soja','valor ao lado do rótulo');
}
{ let lidas39=0;
const fectx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas39++;return null;},setItem:()=>{}}};
fectx.window=fectx; vm.createContext(fectx);
vm.runInContext(fs.readFileSync('modulos/ficha-estudo.js','utf8'),fectx);
for(const fn of ['openStudyDetail','backToQuadra','closeStudyDetail'])
  assert.equal(typeof fectx[fn],'function',fn+' existe em modulos/ficha-estudo.js');
assert.equal(lidas39,0,'a ficha do estudo não lê o aparelho ao carregar');
assert.equal(fectx._origemEstudos,null,'nenhuma lista de origem ao carregar');
{ let aberta=null; const cls={remove:()=>{}};
  fectx.document={getElementById:()=>({classList:cls})}; fectx.abrirEstudosCampo=t=>{aberta=t;}; fectx.curSid='S1';
  fectx._origemEstudos={tela:'lista'}; vm.runInContext('closeStudyDetail(true)',fectx);
  assert.equal(aberta,'lista','fechar a ficha volta à lista de onde veio'); assert.equal(fectx._origemEstudos,null); }
}
{ let lidas40=0;
const sactx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas40++;return null;},setItem:()=>{}}};
sactx.window=sactx; vm.createContext(sactx);
vm.runInContext(fs.readFileSync('modulos/sorteio-acoes.js','utf8'),sactx);
for(const fn of ['toggleStudyRandomizado','openRandomizacaoModal','closeRandomizacaoModal','saveRandomizacaoModal','saveRandomizacaoLibrary','applyRandomizacaoLibrary','deleteRandomizacaoLibrary','resetRandomizacaoAuto','quickAddAplicacao','quickAddAvaliacao','removeAplicacao','removeAvaliacaoV2','confirmDeleteStudy'])
  assert.equal(typeof sactx[fn],'function',fn+' existe em modulos/sorteio-acoes.js');
assert.equal(lidas40,0,'o sorteio e as ações rápidas não leem o aparelho ao carregar');
assert.equal(sactx._rzCtx,null,'janela do sorteio fechada ao carregar');
{ let pediu=0; sactx._bloqueadoPorFinalizacao=()=>true; sactx.requireDeletePassword=()=>{pediu++;};
  vm.runInContext("confirmDeleteStudy('Q1','S1')",sactx);
  assert.equal(pediu,0,'estudo finalizado não chega a pedir a senha de exclusão'); }
}
{ let lidas41=0;
const caactx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas41++;return null;},setItem:()=>{}}};
caactx.window=caactx; vm.createContext(caactx);
vm.runInContext(fs.readFileSync('modulos/cadastro-assistente.js','utf8'),caactx);
for(const fn of ['_seCompUnidadeNormalizar','_seCompUnidadeOptions','_seCompUnidadePadrao','_itemDoseUnidadeOptions','_seWizardNav','_seStudyGo','_seWizardActions','_ueNome','_seWizardSummary','openStudyEditV2','openNewStudy','_seTrocaContagem','_capFrascoL','_capFrascoLimiteL','_capFrascoUnidadeInicial','_capFrascoNumero','_capFrascoTexto','_seCapDica'])
  assert.equal(typeof caactx[fn],'function',fn+' existe em modulos/cadastro-assistente.js');
assert.equal(lidas41,0,'o assistente do cadastro não lê o aparelho ao carregar');
assert.equal(caactx.workingStudy,null,'nenhum estudo em edição ao carregar');
assert.equal(caactx.studyEditStep,1,'o assistente começa na primeira etapa');
assert.equal(caactx.STUDY_EDIT_STEPS.join('|'),'Protocolo|Execução|Delineamento|Programação');
assert.equal(caactx.CAP_FRASCO_LIMITE_L.drone,100);
vm.runInContext(fs.readFileSync('modulos/estudo-modelo.js','utf8'),caactx);
assert.equal(caactx._capFrascoL('500 mL','L'),0.5,'mL escrito no campo vale mais que o seletor');
assert.equal(caactx._capFrascoL('500','mL'),0.5); assert.equal(caactx._capFrascoL('2','L'),2);
assert.equal(caactx._capFrascoTexto(0.5),'500 mL'); assert.equal(caactx._capFrascoTexto(2.5),'2,5 L');
}
{ let lidas42=0;
const ctctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas42++;return null;},setItem:()=>{}}};
ctctx.window=ctctx; vm.createContext(ctctx);
vm.runInContext(fs.readFileSync('modulos/cadastro-tela.js','utf8'),ctctx);
assert.equal(typeof ctctx.renderStudyEditModal,'function','renderStudyEditModal existe em modulos/cadastro-tela.js');
assert.equal(lidas42,0,'a tela do cadastro não lê o aparelho ao carregar');
assert.ok(!/^function renderStudyEditModal\(/m.test(app),'a tela do cadastro saiu do app.js');
}
{ let lidas43=0;
const csctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  _agoraTS:a=>(Number(a)||0)+1,
  localStorage:{getItem:()=>{lidas43++;return null;},setItem:()=>{}}};
csctx.window=csctx; vm.createContext(csctx);
vm.runInContext(fs.readFileSync('modulos/cadastro-salvar.js','utf8'),csctx);
for(const fn of ['addTrat','_remapTratIds','_notasDoTrat','removeTrat','syncStudyInputs','seTrocarTipoLab','_seSyncTudo','syncTratInputs','saveStudyV2','closeStudyEditV2'])
  assert.equal(typeof csctx[fn],'function',fn+' existe em modulos/cadastro-salvar.js');
assert.equal(lidas43,0,'tratamentos e salvar o estudo não leem o aparelho ao carregar');
assert.equal(csctx.LAB_TIPO_OPCOES.length,7,'lista de ensaios do laboratório');
{ const st={avaliacoes:[{notas:{T1R1:5,T2R1:7},bruto:{T2R2:1}}],testemunha:'T2',randomizacao:{ordem:[{tratId:'T1'},{tratId:'T2'}]}};
  csctx._remapTratIds(st,{T1:null,T2:'T1'});
  assert.deepEqual(JSON.parse(JSON.stringify(st.avaliacoes[0].notas)),{T1R1:7},'nota do tratamento renomeado vai junto e a do removido some');
  assert.equal(st.testemunha,'T1'); assert.equal(st.randomizacao.ordem.length,1); assert.equal(st.randomizacao.ordem[0].tratId,'T1'); }
}
{ let lidas44=0;
const cajctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas44++;return null;},setItem:()=>{}}};
cajctx.window=cajctx; vm.createContext(cajctx);
vm.runInContext(fs.readFileSync('modulos/cadastro-ajudantes.js','utf8'),cajctx);
for(const fn of ['_seQuadrasPorLocal','_seFaixasRender','_seFaixasLer','_seMetodoSync','_seDesenhoSync','_seFeriadosTexto','_seFeriadosAtualizar','_seDoseModoSync'])
  assert.equal(typeof cajctx[fn],'function',fn+' existe em modulos/cadastro-ajudantes.js');
assert.equal(lidas44,0,'os ajudantes do cadastro não leem o aparelho ao carregar');
assert.equal(cajctx._seFeriadosTexto('2026-12-25',7,3,'Aplicação'),'','sem a agenda carregada não há aviso');
assert.ok(/document\.addEventListener\('input',function\(e\)\{\s*var t=e\.target; if\(t && \/\^\(seDataInicio/.test(app),'o ouvinte que refaz o aviso de feriados continua no app.js');
}
{ let lidas45=0;
const coectx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas45++;return null;},setItem:()=>{}}};
coectx.window=coectx; vm.createContext(coectx);
vm.runInContext(fs.readFileSync('modulos/croqui-onde-estou.js','utf8'),coectx);
for(const fn of ['croquiEuAlvos','croquiEuLigado','croquiEuAlternar','croquiEuLigar','croquiEuDesligar','croquiEuErro','croquiEuPosicao','croquiEuPainel','croquiEuDesenhar','croquiEuHud'])
  assert.equal(typeof coectx[fn],'function',fn+' existe em modulos/croqui-onde-estou.js');
assert.equal(lidas45,0,'o Onde eu estou não lê o aparelho ao carregar');
assert.equal(coectx._croquiEu,null,'começa desligado');
assert.equal(coectx.croquiEuLigado(),false,'e diz que está desligado');
assert.deepEqual(JSON.parse(JSON.stringify(coectx._CROQUI_EU_ORDEM)),{dentro:0,incerta:1,vao:2,fora:3},'a ordem das leituras não mudou');
assert.ok(!/\nvar _croquiEu=/.test(app),'a variável do Onde eu estou saiu do app.js');
}
{ let lidas46=0;
const cedctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas46++;return null;},setItem:()=>{}}};
cedctx.window=cedctx; vm.createContext(cedctx);
vm.runInContext(fs.readFileSync('modulos/croqui-editor.js','utf8'),cedctx);
for(const fn of ['croquiCss','croquiEditRedraw','croquiEditPanel','croquiSetColunas','croquiSetSerpentina','croquiSetVao','croquiToggleAjustes','abrirCroquiEditor','croquiAncorarNoGps','croquiEnquadrar','fecharCroquiEditor','salvarCroqui','removerCroqui','posicionarCroquiDoEstudo'])
  assert.equal(typeof cedctx[fn],'function',fn+' existe em modulos/croqui-editor.js');
assert.equal(lidas46,0,'o editor do croqui não lê o aparelho ao carregar');
assert.ok(!/\nfunction abrirCroquiEditor\(/.test(app),'o editor do croqui saiu do app.js');
assert.ok(/\nfunction render\(\)\{/.test(fs.readFileSync('modulos/mapa-desenho.js','utf8')),'o render() continua fora do editor do croqui (mora em modulos/mapa-desenho.js)');
}
{ let lidas47=0;
const cmactx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas47++;return null;},setItem:()=>{}}};
cmactx.window=cmactx; vm.createContext(cmactx);
vm.runInContext(fs.readFileSync('modulos/croqui-mapa.js','utf8'),cmactx);
for(const fn of ['quadraEixo','quadraCentro','croquiPos','_croquiLivreLimpo','croquiGrade','_croquiMetrosPorPixel','_croquiFonte','croquiDesenhar','croquiEnsureLayer','renderCroquis','toggleCroquis','addCroquiControl'])
  assert.equal(typeof cmactx[fn],'function',fn+' existe em modulos/croqui-mapa.js');
assert.equal(lidas47,0,'o croqui no mapa não lê o aparelho ao carregar');
assert.ok(/\nvar _croquiOn=\(function\(\)\{ try\{ return localStorage\.getItem\(CROQUI_ON_KEY\)/.test(app),'a leitura do liga e desliga do croqui continua no app.js');
assert.ok(!/\nfunction croquiDesenhar\(/.test(app),'o desenho do croqui saiu do app.js');
}
{ let lidas48=0;
const mmactx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas48++;return null;},setItem:()=>{}}};
mmactx.window=mmactx; vm.createContext(mmactx);
vm.runInContext(fs.readFileSync('modulos/mascara-mapa.js','utf8'),mmactx);
for(const fn of ['_mascaraContagem','_mascaraPrazos','_mascaraAndamento','_mascaraEstilo','_mascaraFill','toggleMascara','buildMascaraPanel','_mascaraLegendaHtml','_mascaraPainelValor','mascaraPct','mascaraSetOpacPct','mascaraSetOpac'])
  assert.equal(typeof mmactx[fn],'function',fn+' existe em modulos/mascara-mapa.js');
assert.equal(lidas48,0,'a máscara não lê o aparelho ao carregar');
assert.equal(mmactx._mascaraPrazoCache,null,'sem prazos guardados ao carregar');
assert.deepEqual(Array.from(mmactx._mascaraPolys),[],'sem quadras pintadas ao carregar');
mmactx.mascaraOpac=1; mmactx.MASCARA_OPAC_MAX=2;
assert.equal(mmactx.mascaraPct(),50,'o fator 1 fica no meio do controle');
mmactx.MASCARA_OPAC_PADRAO=0.6; assert.equal(mmactx.mascaraPctPadrao(),30,'o padrão de fábrica se lê 30%');
assert.ok(/\nvar mascaraOpac=MASCARA_OPAC_PADRAO;\ntry\{\n  var _mo=parseFloat\(localStorage\.getItem\(MASCARA_OPAC_KEY\)\)/.test(app),'a leitura da regulagem da máscara continua no app.js');
}
{ let lidas49=0;
const lacctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas49++;return null;},setItem:()=>{}}};
lacctx.window=lacctx; vm.createContext(lacctx);
vm.runInContext(fs.readFileSync('modulos/login-acesso.js','utf8'),lacctx);
for(const fn of ['authBusy','authErr','buildAuthGate','showAuthGate','hideAuthGate','enforceAccess','deletePasswordCss','_papelPermite','_papelPermiteMudanca','_papelPode','_papelExigeTexto','requireDeletePassword','deletePasswordBusy','deletePasswordClose'])
  assert.equal(typeof lacctx[fn],'function',fn+' existe em modulos/login-acesso.js');
assert.equal(lidas49,0,'o login não lê o aparelho ao carregar');
assert.equal(lacctx._authUser,null,'ninguém logado ao carregar');
assert.equal(lacctx._appStarted,false,'o app ainda não começou ao carregar');
assert.equal(lacctx._deletePwdCb,null,'nenhuma exclusão esperando senha ao carregar');
assert.ok(!/\nvar _authUser=/.test(app),'o estado do login saiu do app.js');
}
{ let lidas50=0;
const edqctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas50++;return null;},setItem:()=>{}}};
edqctx.window=edqctx; vm.createContext(edqctx);
vm.runInContext(fs.readFileSync('modulos/editor-quadras.js','utf8'),edqctx);
for(const fn of ['toggleQuadraEdit','editExitCleanup','selectQuadra','_geoGuardar','geoDesfazer','_geoRegistrarTrilha','drawVertexHandles','novaQuadraTipo','criarQuadraLab','labOndeFica','labPontoGps','labFinalizar','startDrawQuadra','finishDrawQuadra','drawCantoGps','endDraw','cancelDrawQuadra','deleteQuadra','trocarTipoQuadra','buildEditPanel'])
  assert.equal(typeof edqctx[fn],'function',fn+' existe em modulos/editor-quadras.js');
assert.equal(lidas50,0,'o editor das quadras não lê o aparelho ao carregar');
assert.equal(edqctx.editMode,false,'começa fora da edição');
assert.equal(edqctx.drawMode,false,'e sem desenhar');
assert.deepEqual(Array.from(edqctx.drawPts),[],'sem pontos desenhados');
assert.ok(!/\nvar editMode=/.test(app),'o estado do editor saiu do app.js');
assert.ok(/setInterval\(function\(\)\{try\{if\(editMode\|\|drawMode\)return;render\(\)/.test(app),'o relógio que redesenha o mapa continua no app.js e respeita a edição');
}
{ let lidas51=0;
const lqdctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas51++;return null;},setItem:()=>{}}};
lqdctx.window=lqdctx; vm.createContext(lqdctx);
vm.runInContext(fs.readFileSync('modulos/locais-quadras.js','utf8'),lqdctx);
for(const fn of ['ensureCfgTS','saveCfgTS','loadLocais','saveLocais','loadQLocal','saveQLocal','loadQNome','saveQNome','quadraNome','novoQuadraId','quadraTipo','isQuadraLab','quadraLabTipo','estudoLabTipo','quadraPonto','setQuadraTipo','ensureLocais','_resolveLocalAtivo','quadrasDoLocal','quadrasAtivas','enquadrarLocalInicial','flyToLocal','setLocalAtivo','_localAplicaTroca'])
  assert.equal(typeof lqdctx[fn],'function',fn+' existe em modulos/locais-quadras.js');
assert.equal(lidas51,0,'locais e tipo da quadra não leem o aparelho ao carregar');
assert.equal(lqdctx.HOME_LOCAL,'iracemapolis','o local de origem continua o mesmo');
assert.equal(lqdctx.LOCAIS,null,'os locais só são lidos quando alguém pede');
assert.equal(lqdctx._mapInitialLocalPending,true,'o mapa ainda vai enquadrar o local inicial');
assert.deepEqual(Array.from(lqdctx.LAB_TIPOS),['Entomologia','Fitopatologia'],'as áreas do laboratório não mudaram');
lqdctx.data={q1:{tipo:'lab'},q2:{}};
assert.equal(lqdctx.isQuadraLab('q1'),true,'quadra de laboratório reconhecida');
assert.equal(lqdctx.quadraTipo('q2'),'campo','e a sem tipo é de campo');
assert.ok(!/\nvar LOCAIS_KEY=/.test(app),'os locais saíram do app.js');
}
{ let lidas52=0;
const ltlctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas52++;return null;},setItem:()=>{}}};
ltlctx.window=ltlctx; vm.createContext(ltlctx);
vm.runInContext(fs.readFileSync('modulos/locais-tela.js','utf8'),ltlctx);
for(const fn of ['buildLocalChip','toggleLocalMenu','openLocalMenu','closeLocalMenu','_locNorm','diagnosticarLugares','fundirLugaresDuplicados','excluirLocal','_localidadeDe','abrirLocalidade','salvarLocalidade','separarDaLocalidade','desfazerLocalidade','gerenciarLocais','abrirNovoLocal','geocodeGo','criarLocal','renomearLocal','salvarRenomearLocal'])
  assert.equal(typeof ltlctx[fn],'function',fn+' existe em modulos/locais-tela.js');
assert.equal(lidas52,0,'a tela do local não lê o aparelho ao carregar');
assert.equal(ltlctx._locNorm('  São Paulo '),'sao paulo','o nome do lugar é comparado sem acento nem espaço sobrando');
assert.ok(!/\nfunction buildLocalChip\(/.test(app),'a tela do local saiu do app.js');
}
{ let lidas53=0;
const mdactx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas53++;return null;},setItem:()=>{}}};
mdactx.window=mdactx; vm.createContext(mdactx);
vm.runInContext(fs.readFileSync('modulos/medir-area.js','utf8'),mdactx);
for(const fn of ['measureCss','toggleMeasure','openMeasure','closeMeasure','measureRenderPanel','measureSetMode','measureOnClick','measureGpsToggle','measureStopGps','measureUndo','measureClear','measureDraw','measureDistance','measureStats','fmtHa','fmtM2','fmtDist'])
  assert.equal(typeof mdactx[fn],'function',fn+' existe em modulos/medir-area.js');
assert.equal(lidas53,0,'a medição não lê o aparelho ao carregar');
assert.equal(mdactx._measure.open,false,'a medição começa fechada');
assert.equal(mdactx.fmtHa(25000),'2,5 ha','hectare em português');
assert.equal(mdactx.fmtDist(1500),'1,5 km','distância em quilômetro');
assert.ok(!/\nvar _measure=/.test(app),'a medição saiu do app.js');
}
{ let lidas54=0;
const mbsctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas54++;return null;},setItem:()=>{}}};
mbsctx.window=mbsctx; vm.createContext(mbsctx);
vm.runInContext(fs.readFileSync('modulos/mapa-base.js','utf8'),mbsctx);
for(const fn of ['_adj','_mmm','_mv','_basis','_homography','buildH','loadGeoref','saveGeoref','pxToLL','geoBounds','polyCentroid','initMap','haCorners','haRotPos','haUpdate','haRemove','haCss','toggleHaRef','addRotateControl','addMapCtlToggle','addMenuControl','grMeters','loadQGEO','saveQGEO','loadQGEOTS','saveQGEOTS','_touchQGEO','loadGeorefTS','saveGeorefTS','_touchGeoref','_mergeQGEO','_mergeMapTS','buildQGEOfromP','ensureQGEO'])
  assert.equal(typeof mbsctx[fn],'function',fn+' existe em modulos/mapa-base.js');
assert.equal(lidas54,0,'a base do mapa não lê o aparelho ao carregar');
assert.equal(mbsctx.IMG_W,1280,'largura da imagem de referência');
assert.equal(mbsctx._map,null,'o mapa começa sem montar');
assert.equal(mbsctx.QGEO,null,'a geometria das quadras começa vazia');
assert.equal(JSON.stringify(mbsctx.polyCentroid([[0,0],[0,2],[2,2],[2,0]])),'[1,1]','centro do quadrado');
assert.equal(mbsctx.grMeters(0).mlat,110540,'metros por grau de latitude');
assert.ok(!/\nvar QGEO_KEY=/.test(app),'a base do mapa saiu do app.js');
}
{ let lidas55=0;
const macctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas55++;return null;},setItem:()=>{}}};
macctx.window=macctx; vm.createContext(macctx);
vm.runInContext(fs.readFileSync('modulos/momento-acompanhamento.js','utf8'),macctx);
for(const fn of ['avMomento','_fmtMom','addDays','cDAP','gS','gC','_acompCore','_plantioIsoQ','estadioQuadra','acompDaQuadra','acompAtivo','acompProximaVisita','_acompSet','acompLigar','acompAbrirRegistro','acompCancelar','acompSalvar','acompRemover','_acompFonteTexto','_acompDesvioTexto','_bbchDaLista','bbchSugeridoQuadra','_bbchSugAtualiza','_acompDataMudou','acompHtml'])
  assert.equal(typeof macctx[fn],'function',fn+' existe em modulos/momento-acompanhamento.js');
assert.equal(lidas55,0,'o momento e o acompanhamento não leem o aparelho ao carregar');
assert.equal(macctx._acompForm,null,'nenhum registro de acompanhamento aberto ao carregar');
const m4=macctx.avMomento({momento:{valor:'4',unidade:'HAT'}},0);
assert.equal(m4.rotulo+'|'+m4.explicito,'4 HAT|true','4 horas depois da aplicação');
assert.equal(macctx.avMomento({},7).rotulo,'7 DAA','sem momento declarado vale o DAA da data');
assert.ok(!/\nfunction avMomento\(/.test(app),'o momento e o acompanhamento saíram do app.js');
}
{ let lidas56=0;
const eabctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas56++;return null;},setItem:()=>{}}};
eabctx.window=eabctx; vm.createContext(eabctx);
vm.runInContext(fs.readFileSync('modulos/estudo-agenda-base.js','utf8'),eabctx);
for(const fn of ['studyEvents','nextEvent','_agEvKey','_agDisp','_agEstaDispensado','_agAcharEstudo','_agTotalDispensados','_agSalvar','agDispensar','agRestaurar','agLimparHoje','agToggleDispensados','agLimparTudo','allUpcomingEvents','estudosAtivos','_refazTelasDoEstudo','quadraHasAlert'])
  assert.equal(typeof eabctx[fn],'function',fn+' existe em modulos/estudo-agenda-base.js');
assert.equal(lidas56,0,'os eventos do estudo e a agenda não leem o aparelho ao carregar');
assert.equal(eabctx.agVerDispensados,false,'a agenda começa sem mostrar os dispensados');
assert.equal(eabctx._agEvKey({type:'eval',id:'a7',idx:3}),'eval#a7','avaliação dispensada pelo id, não pela posição');
assert.equal(eabctx._agEvKey({type:'app',idx:2}),'app:2','aplicação dispensada pelo número');
assert.ok(!/\nfunction studyEvents\(/.test(app),'os eventos do estudo saíram do app.js');
assert.ok(app.indexOf('/* ============ STUDY UTILS ============ */')>app.indexOf('function save(){'),'o marcador STUDY UTILS continua logo depois do save() no app.js');
}
{ let lidas57=0;
const minctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas57++;return null;},setItem:()=>{}}};
minctx.window=minctx; vm.createContext(minctx);
vm.runInContext(fs.readFileSync('modulos/menu-instalar.js','utf8'),minctx);
for(const fn of ['_menuCss','closeMainMenu','_mainMenuOutside','isStandalone','isiOS','_avisoApp','installApp','forcarAtualizacao','isAdmin','toggleMainMenu'])
  assert.equal(typeof minctx[fn],'function',fn+' existe em modulos/menu-instalar.js');
assert.equal(lidas57,0,'o menu e a instalação não leem o aparelho ao carregar');
assert.ok(/Adicionar à Tela de Início/.test(minctx.INSTALAR_IOS_TXT),'os passos do iPhone continuam no texto');
assert.equal(minctx.isAdmin(),false,'sem conta logada ninguém é admin');
assert.ok(/\nvar _deferredPrompt=null;\nwindow\.addEventListener\('beforeinstallprompt'/.test(app),'o pedido de instalação continua guardado pelo app.js na carga');
assert.ok(!/\nfunction toggleMainMenu\(/.test(app),'o menu saiu do app.js');
}
{ let lidas58=0;
const mdsctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  localStorage:{getItem:()=>{lidas58++;return null;},setItem:()=>{}}};
mdsctx.window=mdsctx; vm.createContext(mdsctx);
vm.runInContext(fs.readFileSync('modulos/mapa-desenho.js','utf8'),mdsctx);
for(const fn of ['_rrRenderSoon','renderQuadraLab','_labRotulosDesempatar','render','renderLeg'])
  assert.equal(typeof mdsctx[fn],'function',fn+' existe em modulos/mapa-desenho.js');
assert.equal(lidas58,0,'o desenho do mapa não lê o aparelho ao carregar');
assert.equal(mdsctx.renderLeg(),undefined,'a legenda continua vazia');
assert.ok(!/\nfunction render\(\)\{/.test(app),'o desenho do mapa saiu do app.js');
}
{ let lidas59=0;
const jcrctx={Object,Array,Math,JSON,Date,String,Number,RegExp,Promise,parseFloat,parseInt,isNaN,isFinite,
  navigator:{onLine:true},
  localStorage:{getItem:()=>{lidas59++;return null;},setItem:()=>{}}};
jcrctx.window=jcrctx; vm.createContext(jcrctx);
vm.runInContext(fs.readFileSync('modulos/janela-cartao-rede.js','utf8'),jcrctx);
for(const fn of ['janelaBlocoHtml','janelaBuscar','_msgRede'])
  assert.equal(typeof jcrctx[fn],'function',fn+' existe em modulos/janela-cartao-rede.js');
assert.equal(lidas59,0,'a janela do cartão e a frase de rede não leem o aparelho ao carregar');
assert.ok(/^Servidor sem resposta/.test(jcrctx._msgRede(new Error('Failed to fetch'))),'Failed to fetch vira uma frase em português');
assert.equal(jcrctx._msgRede(new Error('outro erro')),'outro erro','os outros erros passam como estão');
assert.ok(/\nwindow\._msgRede=_msgRede;/.test(app),'o app.js continua publicando _msgRede na janela');
assert.ok(!/\nfunction janelaBlocoHtml\(/.test(app),'o bloco da janela saiu do app.js');
}
{ /* PASSO 62: estilos antigos sem uso apagados do styles.css */
const css=fs.readFileSync('styles.css','utf8');
for(const c of ['study-next','next-apl','next-eval','next-today','next-overdue','study-timeline','tl-item'])
  assert.ok(!new RegExp('\\.'+c+'\\b').test(css),'o estilo .'+c+' saiu do styles.css');
assert.ok(/\.study-meta b\{/.test(css) && /\.panel-btns\{/.test(css),'os estilos vizinhos continuam no styles.css');
}
console.log('Módulos: '+arquivos.length+' arquivos, todos antes do app.js e no sw.js, sem função repetida; utilitários, dados de base, solo, mescla, estatística do estudo, itens, calculadora, equipamento, memória de cálculo, avaliação e laboratório, backups, registro BPL, painel Hoje, janela ambiental, conferência da avaliação, exportar, agenda, NDVI e GPS, notas de campo, clima, quadra, fenologia, modelo do estudo, quem assina, trilha, sorteio das parcelas, eventos do estudo, jornada e pendências, protocolo inteligente, janela do protocolo, achados e folha forense, prancha do estudo, croqui e Probit, mistura do tratamento, avaliações programadas, condições da aplicação, carimbo e salvar a aplicação, admin e conformidade, protocolo da planilha, ficha do estudo, sorteio e ações rápidas, assistente do cadastro, tela do cadastro, tratamentos e salvar o estudo, ajudantes do cadastro, onde eu estou, editor do croqui, croqui no mapa, máscara das quadras, login, editor das quadras, locais e tipo da quadra, tela do local, medir área, base do mapa, momento e acompanhamento da cultura, eventos do estudo e lembretes da agenda, menu e instalação do app, desenho do mapa, janela no cartão e frase de erro de rede rodam sozinhos OK.');
