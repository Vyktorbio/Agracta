/* 6.5.5: itens da revisão que tocam nota, assinatura, trilha ou estoque e só tinham sido lidos no código.
 * Rodar: node tests/test_lote_655.js  (precisa de jsdom; sem ele, PULADO)
 */
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
let n=0,falhas=0;const ok=(c,m)=>{n++;if(c)console.log('  ok    '+m);else{falhas++;console.log('  FALHA '+m);}};
const w=require('./_app_jsdom.cjs')();if(!w){console.log('PULADO: jsdom não está instalado.');process.exit(0);}
let avisos=[],form=null;w._stxToast=t=>avisos.push(t);w.alert=t=>avisos.push(String(t));w.confirm=()=>true;w._formulario=(o,cb)=>{form=cb;};
const clone=x=>JSON.parse(JSON.stringify(x));
const base=()=>{w.eval(`QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};localAtivo='l';_authUser={email:'v@x.com',displayName:'V'};
 data={Q1:{cultura:'soja',estudos:[{id:'S1',codigo:'TESTE-655',tipoEstudo:'Eficácia',numRepeticoes:2,desenho:'dbc',dataInicio:'2026-12-01',tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'A',dose:'1 L/ha'}],
 aplicacoes:[],avaliacoes:[{id:'a1',data:'2026-12-10',variaveis:['Sev'],tipos:{Sev:'pct'},notas:{T1R1:{Sev:'40'},T2R1:{Sev:'10'}}}],audit:[]}]}};`);return w.eval('data.Q1.estudos[0]');};

process.on('unhandledRejection',e=>{if(!/IndexedDB/.test(String(e))){console.error(e);process.exit(1);}}); /* o jsdom não tem IndexedDB */
(async()=>{
console.log('\n[backup] importar que falha no meio');
base();w._papelPermite=()=>true;w._papelPermiteMudanca=()=>true;w.safetyBackup=()=>true;avisos=[];
const novo={_iracema:1,locais:{z:{nome:'Outro local'}},data:{Q1:{cultura:'milho',estudos:[{id:'S9',codigo:'OUTRO',tratamentos:[],avaliacoes:[],aplicacoes:[]}]}}};
w.FileReader=function(){this.readAsText=function(){this.onload({target:{result:JSON.stringify(novo)}});};};
const real=w.saveLocais;let vez=0;w.saveLocais=function(){if(++vez===1)throw new Error('falha no meio');return real.apply(this,arguments);};
await w.importData({target:{files:[{name:'b.json'}],value:'x'}});
ok(vez>=1&&w.eval("data.Q1.cultura")==='soja'&&w.eval("LOCAIS.l.nome")==='Agracta Vitrine'&&!w.eval("LOCAIS.z")&&w.eval("data.Q1.estudos[0].avaliacoes[0].notas.T1R1.Sev")==='40','estudo e notas voltam ao que eram');
ok(/falha no meio/.test(avisos.join())&&/Nada foi alterado/.test(avisos.join()),'o aviso diz que nada mudou');
w.saveLocais=real;

console.log('\n[garantia da qualidade] trocar a resposta guarda a ação anterior');
let s=base();s.gq={inspecoes:[{id:'i1',fase:'campo',data:'2026-12-10',achados:[{id:'h1',n:1,gravidade:'menor',descricao:'Falta rubrica',resposta:{texto:'Texto velho',acao:'Ação velha',em:'2026-12-11',por:'v@x.com'}}]}]};
w.gqResponder('Q1','S1','i1','h1');const e=form&&form({texto:'Texto novo',acao:'Ação nova'});
const linha=JSON.stringify(w.eval("data.Q1.estudos[0].audit"));
ok(!e&&/Texto novo/.test(linha)&&/antes: Texto velho/.test(linha)&&/Ação velha/.test(linha),'a trilha tem a resposta e a ação de antes ('+(e||'')+')');

console.log('\n[aparelhos ligados sem internet] o que não subiu continua pendente');
const fonte=fs.readFileSync(path.join(__dirname,'../firebase-sync.js'),'utf8');
const i=fonte.indexOf('receiveRemoteP2PBundle:function'),j=fonte.indexOf('{',i);let d=0,k=j;for(;;k++){if(fonte[k]==='{')d++;else if(fonte[k]==='}'&&!--d)break;}
const recebe=(pend,igual)=>{let p=pend;const st={v:1};
  const g={CFG:{projectId:'p'},FB:{user:{uid:'u'},lastRev:5,ready:true},COLLECTIONS:['estudos'],_p2pSeenSeq:{},clone,_p2pSemPapel(){},buildState:()=>st,stateForCommit:()=>null,localState:()=>st,
   splitState:()=>({estudos:{}}),sameWritable:()=>igual,cloudMerge:a=>a,_ordemEstavel:a=>a,setUnsavedChanges:v=>{p=v;},cloudApply(){p=false;},checkpointPut:()=>Promise.resolve(),checkpointFalhou(){},salvarCacheRemoto(){},commitState:()=>Promise.resolve(),cloudBadge(){},Promise,Number,String,Object,Array,isFinite};
  g.window={get _unsavedChanges(){return p;},cloudSaveSoon:()=>Promise.resolve(true)};vm.createContext(g);
  const f=vm.runInContext('('+'function(bundle)'+fonte.slice(j,k+1)+')',g);f({projectId:'p',rev:5,writeId:'w',local:true,sender:'a',seq:1,flat:{estudos:{}}});return p;};
ok(recebe(true,true)===true,'mesmo rascunho nos dois aparelhos: segue pendente');
ok(recebe(false,true)===false,'nada pendente antes: continua sem pendência');
ok(recebe(false,false)===true,'rascunho novo do colega: passa a pendente aqui');

console.log('\n[leitura dupla] ligada numa avaliação nova, antes da primeira nota (tela, 27/12)');
s=base();w.eval("curV='Q1';curSid='S1';_avReopen=null;_avBase=null;draftAv=null");
const doc=w.document,setN=(k,x)=>{w.eval(`_avSetCell('${k}','Sev','${x}')`);w.eval('_avPersistNow()');};
w.openStudyEditAvaliacao('__new__');doc.getElementById('vData').value='2026-12-20';w.avToggleDupla();
ok(/leitura dupla/.test(doc.getElementById('avDadosTx').textContent)&&!!doc.querySelector('.av-dupla'),'a tela mostra os dois avaliadores');
ok(doc.getElementById('vData').value==='2026-12-20'&&w.eval('data.Q1.estudos[0].avaliacoes.length')===1,'a data digitada fica e nada entra no estudo ainda');
w.avNomeAvaliador('A','Ana');w.avNomeAvaliador('B','Bia');
w.eval('_avGrid.notas={}');setN('T1R1','40');w.renderAvGrid();w.avTrocarQuem('B');
ok(!((w.eval('_avGrid.notas.T1R1')||{}).Sev),'B não vê a nota de A');
setN('T1R1','50');w.renderAvGrid();
let nv=w.eval('data.Q1.estudos[0].avaliacoes[1]');
ok(nv&&nv.duplaLeitura&&nv.avaliadores.A.notas.T1R1.Sev==='40'&&nv.avaliadores.B.notas.T1R1.Sev==='50'&&nv.avaliadores.A.nome==='Ana'&&nv.avaliadores.B.nome==='Bia','cada leitura fica com o seu avaliador');
w.saveAvaliacao();nv=w.eval('data.Q1.estudos[0].avaliacoes[1]');
ok(nv&&String(nv.notas.T1R1.Sev)==='45','a nota do estudo é a média (45)');
ok(w.eval('data.Q1.estudos[0].audit').filter(e=>e.action==='Leitura dupla'&&/ligada/.test(e.details)).length===1,'a trilha registra uma vez');
base();w.eval("_avBase=null;draftAv=null");w.openStudyEditAvaliacao('__new__');w.avToggleDupla();w.closeEventEdit();
ok(w.eval('data.Q1.estudos[0].avaliacoes.length')===1&&!w.eval('data.Q1.estudos[0].audit').some(e=>e.action==='Leitura dupla'),'cancelar não deixa avaliação nem linha na trilha');

console.log('\n[tela] a folha abre no alto e a triagem sem alerta fica neutra');
const ov=doc.getElementById('eeOvl');base();w.eval("_avBase=null");ov.classList.remove('open');
let topo=300;Object.defineProperty(ov,'scrollTop',{get:()=>topo,set:v=>{if(ov.classList.contains('open'))topo=v;},configurable:true}); /* escondida, o navegador ignora */
w.openStudyEditAvaliacao('a1');await new Promise(r=>setTimeout(r,60));
ok(topo===0,'rolagem de antes não volta');delete ov.scrollTop;
ok(doc.getElementById('avForenseLive').classList.contains('av-tri-calma'),'sem alerta: sem a cor de aviso');

console.log('\n[configuração] dois aparelhos do administrador com perfis de equipamento diferentes');
const adm=w.isAdmin,cfgDe=(perfil,nome)=>({data:{__config:{adminEmail:'x',meuNome:nome,allowedUsers:[],delUsers:{},nomesPorEmail:{},perfisEquip:perfil}}});
for(const ehAdm of [true,false]){
  w.isAdmin=()=>ehAdm;
  const ap=[cfgDe({drone:{speed:'20',em:9},barra:{bicos:4,em:2}},'Ana'),cfgDe({drone:{speed:'18',em:5},trator:{bicos:8,em:3}},'Bia')];
  let nuvem=clone(ap[0]),grava=0;
  for(let v=0;v<20;v++){const a=v%2?0:1,m=clone(w.cloudMerge(clone(ap[a]),clone(nuvem)));ap[a]=m;if(JSON.stringify(m.data.__config.perfisEquip)!==JSON.stringify(nuvem.data.__config.perfisEquip)||m.data.__config.meuNome!==nuvem.data.__config.meuNome){grava++;nuvem=clone(m);}}
  const f=nuvem.data.__config.perfisEquip;
  ok(grava<=1,(ehAdm?'administrador':'técnico')+': para de regravar ('+grava+' gravação)');
  ok(f.drone.speed==='20'&&f.barra&&f.trator,(ehAdm?'administrador':'técnico')+': vale o perfil mais novo de cada máquina e nenhum some');
}
w.isAdmin=()=>true;ok(w.cloudMerge(cfgDe({},''),cfgDe({},'Ana')).data.__config.meuNome==='','nome antigo limpo pelo administrador continua limpo');w.isAdmin=adm;

console.log('\n[estatística] texto do p e do caso sem resíduo');
ok(w.eval("_pTxt('<0,001')")==='p<0,001'&&w.eval("_pTxt('&lt;0,001')")==='p&lt;0,001'&&w.eval("_pTxt('0,032')")==='p=0,032','p<0,001 sai sem o sinal de igual');
const semR=d=>{const x=base();x.desenho=d;x.avaliacoes[0].notas={T1R1:{Sev:'40'},T1R2:{Sev:d==='dic'?'40':'45'},T2R1:{Sev:'10'},T2R2:{Sev:d==='dic'?'10':'15'}};return w.statDBC(x,x.avaliacoes[0],'Sev').semResiduo;};
ok(/tratamento e bloco/.test(semR('dbc'))&&/Descontado o tratamento,/.test(semR('dic')),'com bloco diferente, o texto não diz que as repetições são iguais');

{const x=base();x.avaliacoes[0].notas={T1R1:{Sev:'40'},T1R2:{Sev:'45'},T2R1:{Sev:'10'},T2R2:{Sev:'15'}};
const c=w._bioestatRapidoCard({avId:'a1',variavel:'Sev',date:'2026-12-10'},x,true);
ok(/42,5/.test(c)&&/12,5/.test(c)&&/sem teste F/.test(c),'sem resíduo: as médias continuam na tela');
x.avaliacoes.push({id:'a2',data:'2026-12-15',variaveis:['Sev'],tipos:{Sev:'pct'},notas:{T1R1:{Sev:'50'},T1R2:{Sev:'50'},T2R1:{Sev:'20'},T2R2:{Sev:'20'}}},{id:'a3',data:'2026-12-20',variaveis:['Sev'],tipos:{Sev:'pct'},notas:{T1R1:{Sev:'95'}}});
const g=w.studyChartsHtml(x,'Q1');ok(/1 data incompleta ficou fora da curva/.test(g)&&!/>95</.test(g.split('ao longo do tempo')[1]),'data com uma parcela só não entra na curva');
x.avaliacoes.splice(1,1);ok(/Há data incompleta na curva/.test(w.studyChartsHtml(x,'Q1')),'sem duas completas, a curva avisa');}

console.log('\n[avaliação] valor gravado fora da lista não some ao corrigir uma nota');
s=base();s.avaliacoes[0].tipo='Severidade (%)';s.avaliacoes[0].bbch='V6x';w.eval("curV='Q1';curSid='S1';_avBase=null;draftAv=null");w.openStudyEditAvaliacao('a1');
ok(doc.getElementById('vTipo').value==='Severidade (%)','o tipo vindo da planilha continua escolhido');
ok(!doc.getElementById('vBBCH')||doc.getElementById('vBBCH').value==='V6x','o estádio fora da lista continua escolhido');

console.log('\n[relatório] hora no fuso da operação');
{const R=require('../vendor/relatorio-core.js');ok(R.brDataHora('2026-12-27T18:25:00.000Z')==='27/12/2026 15:25','18:25 UTC sai 15:25');}

console.log('\nLote 6.5.5: '+n+' verificações, '+falhas+' falhas.');process.exit(falhas?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
