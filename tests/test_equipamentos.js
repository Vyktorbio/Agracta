/* FICHAS DE EQUIPAMENTO: REGISTRO QUE NÃO SE PERDE, ESTADO NA DATA CERTA, E NUNCA TRAVA.
 *
 * O que este teste protege:
 *  1. O cadastro: nome obrigatório, intervalos do tipo como sugestão, intervalo
 *     inválido recusado, edição grava o de -> para no histórico.
 *  2. Registros: calibração pede resultado, data futura é recusada, "próxima"
 *     precisa ser depois; anular pede motivo e não apaga.
 *  3. Estado: sem registro, vencida, vence logo, em dia, não conforme, fora de
 *     uso por ocorrência — e o estado NA DATA da aplicação, não o de hoje.
 *  4. Junção de duas cópias: registros se unem por id, anulação vale dos dois
 *     lados, lápide só apaga a versão anterior a ela.
 *  5. Sincronização: cloudMerge junta as fichas; a nuvem guarda um documento por
 *     aparelho e devolve fichas, carimbos e lápides; o backup leva as fichas.
 *  6. Aplicação: sem ficha cadastrada nada aparece nem é exigido; com ficha
 *     vencida o seletor avisa e a aplicação grava o id e o retrato do dia.
 *  7. Uso nos estudos e ficha para imprimir (com escape).
 *  8. Arquivos no index.html e no pré-cache, menu ligado.
 *
 * Rodar: node tests/test_equipamentos.js
 */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const raiz=path.join(__dirname,'..');
const C=require(path.join(raiz,'vendor/equipamentos-core.js'));
const quem={por:'tec@plantec.com',nome:'Técnico',ts:1000};
const at=(ts)=>Object.assign({},quem,{ts});

/* ---------- 1. cadastro ---------- */
assert.throws(()=>C.novo({nome:'  '},quem),/nome/);
const bal=C.novo({nome:'Balança analítica',tipo:'balanca',patrimonio:'PT-0042'},quem);
assert.deepEqual(bal.intervalos,{calibracao:365,verificacao:30,manutencao:0},'intervalos sugeridos pelo tipo');
assert.equal(bal.eventos.length,1); assert.equal(bal.eventos[0].tipo,'cadastro');
const outro=C.novo({nome:'Peneira',tipo:'xyz'},quem);
assert.equal(outro.tipo,'outro','tipo desconhecido vira outro');
assert.throws(()=>C.novo({nome:'X',intervalos:{calibracao:'1,5'}},quem),/inteiro/);
assert.equal(C.novo({nome:'X',tipo:'balanca',intervalos:{verificacao:''}},quem).intervalos.verificacao,0,'campo vazio = não exigido');
const ed=C.atualizar(bal,{local:'Sala de pesagem',intervalos:{calibracao:180,verificacao:30,manutencao:0},motivo:'POP-012 rev. 3'},at(1100));
assert.equal(ed.mudancas.length,2);
assert.equal(ed.eq.local,'Sala de pesagem');
const evEd=ed.eq.eventos.filter(e=>e.tipo==='edicao')[0];
assert.ok(evEd && evEd.motivo==='POP-012 rev. 3' && evEd.mudancas.some(m=>m.de==='365'&&m.para==='180'),'edição registra de -> para');
assert.equal(C.atualizar(ed.eq,{local:'Sala de pesagem'},at(1200)).mudancas.length,0,'sem mudança, sem registro');
assert.throws(()=>C.atualizar(bal,{nome:''},quem),/nome/);

/* ---------- 2. registros ---------- */
const hoje='2026-12-19';
assert.throws(()=>C.registrar(bal,{tipo:'calibracao',data:'2026-12-01'},quem,hoje),/resultado/);
assert.throws(()=>C.registrar(bal,{tipo:'calibracao',data:'2026-12-20',resultado:'conforme'},quem,hoje),/não chegou/);
assert.throws(()=>C.registrar(bal,{tipo:'calibracao',data:'2026-12-01',resultado:'conforme',proxima:'2026-11-01'},quem,hoje),/depois/);
assert.throws(()=>C.registrar(bal,{tipo:'manutencao',data:'2026-12-01'},quem,hoje),/Descreva/);
assert.throws(()=>C.registrar(bal,{tipo:'edicao',data:'2026-12-01'},quem,hoje),/desconhecido/);
assert.throws(()=>C.registrar(bal,{tipo:'situacao',data:'2026-12-01',situacao:'fora'},quem,hoje),/motivo/);

/* ---------- 3. estado ---------- */
let e=C.estado(bal,hoje);
assert.equal(e.geral,'nao_apto','balança sem calibração nem verificação');
assert.deepEqual(e.motivos,['Calibração sem registro','Verificação sem registro']);
assert.equal(C.estado(outro,hoje).geral,'apto','tipo sem intervalo não exige nada');
let b=C.registrar(bal,{tipo:'calibracao',data:'2026-03-10',resultado:'conforme',certificado:'RBC 1234',executante:'Lab X'},at(2000),hoje).eq;
b=C.registrar(b,{tipo:'verificacao',data:'2026-12-10',resultado:'conforme'},at(2001),hoje).eq;
e=C.estado(b,hoje);
assert.equal(e.prazos.calibracao.vence,'2027-03-10'); assert.equal(e.prazos.calibracao.status,'em_dia');
assert.equal(e.prazos.verificacao.vence,'2027-01-09'); assert.equal(e.prazos.verificacao.status,'em_dia');
assert.equal(e.geral,'apto');
assert.equal(C.estado(b,'2027-01-02').prazos.verificacao.status,'vence_logo');
assert.equal(C.estado(b,'2027-01-02').geral,'atencao');
assert.equal(C.estado(b,'2027-01-10').prazos.verificacao.status,'vencida');
assert.equal(C.estado(b,'2027-01-10').geral,'nao_apto');
/* estado NA DATA: em novembro a verificação de dezembro ainda não existia */
assert.equal(C.estado(b,'2026-11-20').prazos.verificacao.status,'sem_registro');
const ret=C.retrato(b,'2026-12-15');
assert.equal(ret.estado,'apto'); assert.equal(ret.calibracaoAte,'2027-03-10'); assert.equal(ret.certificado,'RBC 1234');
/* "próxima" informada vence no lugar do intervalo */
const bp=C.registrar(bal,{tipo:'calibracao',data:'2026-12-01',resultado:'ajustado',proxima:'2027-06-01'},at(2100),hoje).eq;
assert.equal(C.estado(bp,hoje).prazos.calibracao.vence,'2027-06-01');
/* não conforme */
const bnc=C.registrar(b,{tipo:'verificacao',data:'2026-12-18',resultado:'nao_conforme',descricao:'100 g leu 100,9 g'},at(2200),hoje).eq;
assert.equal(C.estado(bnc,hoje).prazos.verificacao.status,'nao_conforme');
assert.equal(C.estado(bnc,hoje).geral,'nao_apto');
/* anular volta ao registro anterior, e o anulado continua na ficha */
const idNc=bnc.eventos[bnc.eventos.length-1].id;
assert.throws(()=>C.anular(bnc,idNc,' ',quem),/motivo/);
const ban=C.anular(bnc,idNc,'Massa padrão errada',at(2300)).eq;
assert.equal(C.estado(ban,hoje).geral,'apto');
assert.equal(ban.eventos.length,bnc.eventos.length,'anular não apaga');
assert.throws(()=>C.anular(ban,idNc,'de novo',quem),/já foi anulado/);
assert.throws(()=>C.anular(ban,ban.eventos[0].id,'x',quem),/Cadastro/);
/* ocorrência que tira de uso */
const oc=C.registrar(b,{tipo:'ocorrencia',data:'2026-12-18',descricao:'Display apagando',situacao:'fora'},at(2400),hoje).eq;
assert.equal(C.situacao(oc,hoje),'fora');
assert.equal(C.estado(oc,hoje).geral,'fora_de_uso');
assert.equal(C.estado(oc,'2026-12-17').geral,'apto','antes da ocorrência estava em uso');
const volta=C.registrar(oc,{tipo:'situacao',data:'2026-12-19',situacao:'ativo',descricao:'Display trocado'},at(2500),hoje).eq;
assert.equal(C.estado(volta,hoje).geral,'apto');

/* ---------- 4. junção de duas cópias ---------- */
const celA=C.registrar(b,{tipo:'manutencao',data:'2026-12-15',descricao:'Limpeza'},at(3000),hoje).eq;
let celB=C.registrar(b,{tipo:'verificacao',data:'2026-12-16',resultado:'conforme'},at(3001),hoje).eq;
celB=C.atualizar(celB,{local:'Bancada 2'},at(3002)).eq;
const j=C.juntar(celA,celB);
assert.equal(j.eventos.length,b.eventos.length+3,'manutenção de um e verificação+edição do outro, todas');
assert.equal(j.local,'Bancada 2','dado mais novo vence');
const idCal=b.eventos.filter(x=>x.tipo==='calibracao')[0].id;
const anA=C.anular(celA,idCal,'Certificado de outro aparelho',at(3100)).eq;
const j2=C.juntar(anA,celB);
assert.ok(j2.eventos.filter(x=>x.id===idCal)[0].anulado,'anulação de um lado vale na junção');
assert.ok(C.juntar(celB,anA).eventos.filter(x=>x.id===idCal)[0].anulado,'nos dois sentidos');
const jm=C.juntarMapa({E1:celA,E2:outro},{E1:celB,E3:bal},{E1:3000,E2:50},{E1:3002,E3:10},{E2:60,E3:5});
assert.deepEqual(Object.keys(jm.map).sort(),['E1','E3'],'lápide posterior apaga E2; recriado depois da lápide (E3) fica');
assert.equal(jm.map.E1.eventos.length,j.eventos.length);
assert.equal(jm.ts.E1,3002);

/* ---------- 5. sincronização ---------- */
function ctxBase(){
  const store={};
  const c={console,Promise,setTimeout,clearTimeout,Date,JSON,Object,Array,String,Number,Math,RegExp,Error,isNaN,parseInt,parseFloat,
    encodeURIComponent,decodeURIComponent,escape,unescape,Buffer,alert(){},confirm(){return true;},prompt(){return '';},
    setInterval(){},clearInterval(){}};
  c.window=c; c.globalThis=c; c.self=c;
  c.btoa=s=>Buffer.from(s,'binary').toString('base64'); c.atob=s=>Buffer.from(s,'base64').toString('binary');
  c.localStorage={getItem:k=>store[k]==null?null:store[k],setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
  c.sessionStorage={getItem(){return null;},setItem(){}};
  c.location={reload(){},href:'',search:'',hash:''};
  c.navigator={onLine:true,userAgent:'node',serviceWorker:{register(){return Promise.resolve();},addEventListener(){}}};
  c.addEventListener=function(){}; c.removeEventListener=function(){};
  c.requestAnimationFrame=function(){};
  c.matchMedia=()=>({matches:false,addListener(){},addEventListener(){}});
  c.fetch=()=>Promise.resolve({json:()=>Promise.resolve({})});
  c._store=store;
  return c;
}
function elStub(){
  return new Proxy(function(){},{get(t,k){
    if(k==='style') return {}; if(k==='classList') return {add(){},remove(){},toggle(){},contains(){return false;}};
    if(k==='value'||k==='textContent'||k==='innerHTML') return ''; if(k==='children'||k==='childNodes') return [];
    return elStub(); },set(){return true;},apply(){return elStub();}});
}
const ctx=ctxBase();
const els={};
ctx.document=new Proxy({},{get(t,k){
  if(k==='getElementById') return id=>els[id]||null;
  if(k==='createElement'||k==='querySelector'||k==='createElementNS') return ()=>elStub();
  if(k==='querySelectorAll'||k==='getElementsByClassName'||k==='getElementsByTagName') return ()=>[];
  if(k==='addEventListener'||k==='removeEventListener') return ()=>{};
  if(k==='body'||k==='documentElement'||k==='head') return elStub();
  if(k==='visibilityState') return 'visible'; if(k==='cookie') return '';
  return elStub(); }});
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(raiz,'vendor/equipamentos-core.js'),'utf8'),ctx,{filename:'equipamentos-core.js'});
vm.runInContext(require('./_fonte_app.cjs')(),ctx,{filename:'app.js'});
vm.runInContext(fs.readFileSync(path.join(raiz,'firebase-sync.js'),'utf8'),ctx,{filename:'firebase-sync.js'});
assert.equal(typeof ctx.equipLista,'function','modulos/equipamentos.js entra pelo index.html');

function estado(eqs,ts,del){
  return {data:{__config:{}},qgeo:{},qgeots:{},georef:null,georefts:0,locais:{},qlocal:{},qnome:{},qnomets:{},qlocalts:{},locaists:{},
    randomizacoes:[],notas_campo:[],itens:{},itensts:{},_deletedItens:{},_deletedQuadras:{},_deletedLocais:{},_deletedNotas:{},
    equipamentos:eqs,equipamentosts:ts,_deletedEquipamentos:del||{},rev:1};
}
const L=estado({E1:celA,E2:outro},{E1:3000,E2:50},{});
const N=estado({E1:celB,E3:bal},{E1:3002,E3:10},{E2:60});
const m=ctx.cloudMerge(L,N);
assert.equal(m.equipamentos.E1.eventos.length,j.eventos.length,'cloudMerge une os registros das duas cópias');
assert.ok(!m.equipamentos.E2,'lápide da nuvem apaga'); assert.ok(m.equipamentos.E3);
assert.equal(m._deletedEquipamentos.E2,60);
/* estado sem fichas (aparelho antigo) não ganha campo nenhum */
const velho=estado(); delete velho.equipamentos; delete velho.equipamentosts; delete velho._deletedEquipamentos;
const semFicha=ctx.cloudMerge(velho,JSON.parse(JSON.stringify(velho)));
assert.ok(!('equipamentos' in semFicha),'aparelho sem fichas dos dois lados: nada novo no estado');

const flat=ctx.AgractaFirebase.splitState(m);
assert.equal(Object.keys(flat.equipamentos).length,2,'um documento por aparelho');
assert.deepEqual(JSON.parse(JSON.stringify(flat.config.main.deletedEquipamentos)),{E2:60},'lápides vão no config');
const volta2=ctx.AgractaFirebase.buildState(flat,{rev:2});
assert.equal(volta2.equipamentos.E1.eventos.length,j.eventos.length,'fichas voltam da nuvem com os registros');
assert.equal(volta2.equipamentosts.E1,3002); assert.equal(volta2._deletedEquipamentos.E2,60);
/* Sem lápide, a configuração fica igual à das versões anteriores (sem o
   campo): um `{}` novo fazia versões diferentes regravarem o mesmo documento. */
const semLapide=Object.assign({},m,{_deletedEquipamentos:{}});
const flatSem=ctx.AgractaFirebase.splitState(semLapide);
assert.ok(!('deletedEquipamentos' in flatSem.config.main),'lápide vazia não entra na configuração');
const flatAusente=ctx.AgractaFirebase.splitState(Object.assign({},m,{_deletedEquipamentos:undefined}));
assert.ok(!('deletedEquipamentos' in flatAusente.config.main),'sem lápides: configuração como a das versões antigas');
const voltaSem=ctx.AgractaFirebase.buildState(flatSem,{rev:3});
assert.deepEqual(JSON.parse(JSON.stringify(voltaSem._deletedEquipamentos)),{},'ausência volta como nenhuma lápide');
assert.equal(JSON.stringify(ctx.AgractaFirebase.splitState(voltaSem).config.main),JSON.stringify(flatSem.config.main),'ida e volta estável');
const fsync=fs.readFileSync(path.join(raiz,'firebase-sync.js'),'utf8');
assert.ok(fsync.indexOf("localStorage.setItem('agracta-equip-v1'")>=0,'checkpoint offline devolve as fichas');

/* cloudState e aplicação do estado */
ctx.EQUIP=null; ctx.EQUIP_TS=null;
ctx.localStorage.setItem('agracta-equip-v1',JSON.stringify({E9:bal})); ctx.localStorage.setItem('agracta-equip-ts-v1',JSON.stringify({E9:10}));
const cs=ctx.cloudState();
assert.ok(cs.equipamentos && cs.equipamentos.E9,'cloudState leva as fichas'); assert.equal(cs.equipamentosts.E9,10);
const bk=fs.readFileSync(path.join(raiz,'modulos/backup-exportar.js'),'utf8');
assert.equal((bk.match(/equipamentos:\(typeof ensureEquip/g)||[]).length,2,'cópia de segurança e arquivo exportado levam as fichas');
assert.ok(/imported\.equipamentos/.test(bk)&&/snap\.equipamentos/.test(bk),'e trazem de volta ao restaurar');

/* ---------- 6. na aplicação ---------- */
function fakeEl(v){ const attrs={}; return {value:v||'',textContent:'',innerHTML:'',setAttribute(k,x){attrs[k]=x;},getAttribute(k){return attrs[k]==null?null:attrs[k];}}; }
ctx.EQUIP={}; ctx.EQUIP_TS={}; ctx._delEquip={};
const study={id:'S1',aplicacoes:[]};
assert.equal(ctx.equipSeletorHtml(study,{id:'A1',data:'2026-12-19'}),'','sem ficha cadastrada, nada aparece');
els.aeData=fakeEl('2027-01-15');
assert.equal(ctx.equipCondLer({}),false,'sem seletor, nada é lido');
ctx.EQUIP={E1:Object.assign({},b,{id:'E1'})}; ctx.EQUIP_TS={E1:2001};
const sh=ctx.equipSeletorHtml(study,{id:'A1',data:'2027-01-15'});
assert.ok(/aeEquipId/.test(sh)&&/Balança analítica \(PT-0042\)/.test(sh),'seletor lista o aparelho');
assert.ok(/Pendente/.test(sh),'com o estado na data da aplicação');
/* escolhido e vencido: avisa, grava e não trava */
els.aeEquipId=fakeEl('E1'); els.aeEquipAviso=fakeEl(); els.aeCond_equipamento=fakeEl(); els.aeCondF_equipamento=fakeEl();
ctx.equipEscolher(els.aeEquipId);
assert.equal(els.aeCond_equipamento.value,'Balança analítica (PT-0042)','escolher preenche o campo de texto');
assert.equal(els.aeCond_equipamento.getAttribute('data-fonte'),'ficha');
assert.ok(/Aviso: Verificação vencida em 09\/01\/2027/.test(els.aeEquipAviso.innerHTML),'avisa o vencimento');
assert.ok(/segue normalmente/.test(els.aeEquipAviso.innerHTML),'e diz que não impede');
const cond=ctx._aplCondLer();
assert.ok(cond,'aplicação grava as condições');
assert.equal(cond.equipamentoId,'E1');
assert.equal(cond.equipamentoFicha.estado,'nao_apto','retrato do dia vai junto');
assert.equal(cond.equipamentoFicha.data,'2027-01-15');
assert.equal(cond.equipamento,'Balança analítica (PT-0042)'); assert.equal(cond.fonte.equipamento,'ficha');
/* id da aplicação anterior vem como sugestão */
const sh2=ctx.equipSeletorHtml({aplicacoes:[{id:'A0',data:'2027-01-01',condicoes:{equipamentoId:'E1'}}]},{id:'A2',data:'2027-01-20'});
assert.ok(/value="E1" selected/.test(sh2),'repete o aparelho da aplicação anterior');
const ac=fs.readFileSync(path.join(raiz,'modulos/aplicacao-condicoes.js'),'utf8');
assert.ok(/equipSeletorHtml\(study, ap\)/.test(ac),'o seletor entra no campo Equipamento');

/* ---------- 7. uso e impressão ---------- */
const dados={__config:{},Q1:{estudos:[{id:'S1',codigo:'PLT-26-01',aplicacoes:[
  {id:'A1',data:'2026-12-15',condicoes:{equipamentoId:'E1',equipamentoFicha:{estado:'apto'}},memoriaCalculo:{barra:{resultado:{cvPct:4.2,desvioPct:-1.1}}}},
  {id:'A2',data:'2026-12-16',condicoes:{equipamentoId:'E7'}},{id:'A3',data:'2026-12-17'}]}]}};
const us=C.usos(dados,'E1');
assert.equal(us.length,1); assert.equal(us[0].estudo,'PLT-26-01'); assert.equal(us[0].barra.cvPct,4.2);
ctx.data=dados; ctx.EQUIP={E1:b,E2:outro};
assert.equal(ctx.equipPodeExcluir('E1'),false,'com registro ou uso, não exclui');
assert.equal(ctx.equipPodeExcluir('E2'),true,'cadastro vazio pode sair');
const ruim=C.atualizar(b,{obs:'<img src=x onerror=alert(1)>'},at(4000)).eq;
const f=C.fichaHtml(ruim,{hoje,usos:us,geradoEm:'19/12/2026',por:'Técnico'});
assert.ok(f.corpo.indexOf('<img')<0&&f.corpo.indexOf('&lt;img')>=0,'ficha escapa o texto');
assert.ok(/RBC 1234/.test(f.corpo)&&/PLT-26-01/.test(f.corpo)&&/CV 4,2%/.test(f.corpo),'ficha traz certificado e uso');
const fa=C.fichaHtml(ban,{hoje});
assert.ok(/class="an"/.test(fa.corpo)&&/Massa padrão errada/.test(fa.corpo),'registro anulado aparece riscado com o motivo');

/* ---------- 8. arquivos ---------- */
const html=fs.readFileSync(path.join(raiz,'index.html'),'utf8'), sw=fs.readFileSync(path.join(raiz,'sw.js'),'utf8');
['vendor/equipamentos-core.js','modulos/equipamentos.js'].forEach(function(a){
  const r=new RegExp('src="'+a.replace(/[.\/]/g,'\\$&')+'\\?v=(\\d+)"'), mh=html.match(r);
  assert.ok(mh,a+' no index.html');
  assert.ok(sw.indexOf("'./"+a+'?v='+mh[1]+"'")>=0,a+' no pré-cache com a mesma versão');
});
assert.ok(html.indexOf('vendor/equipamentos-core.js')<html.indexOf('modulos/sync-mescla.js'),'motor carrega antes da mescla');
assert.ok(/abrirEquipamentos/.test(fs.readFileSync(path.join(raiz,'ui-campo.js'),'utf8')),'menu Dados → Equipamentos');
assert.ok(/agracta-equip/.test(fs.readFileSync(path.join(raiz,'vendor/armazenamento-core.js'),'utf8')),'armazenamento reconhece as fichas');

console.log('ok - fichas de equipamento');
