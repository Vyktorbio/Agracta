/* Acompanhamento da cultura — BBCH observado na quadra (Fase 1) e ligado aos
 * estudos (Fase 3). Trava o motor (observado vence, projeção não anda para trás,
 * desvio só fora da faixa, próxima visita, junção entre aparelhos) e a cola do
 * app (estádio da quadra, merge da sincronização, Agenda, sugestão nos
 * formulários e linha do tempo do dossiê). */
'use strict';
const assert=require('assert'),fs=require('fs');
const A=require('../vendor/acompanhamento-core.js');
const app=require('./_fonte_app.cjs')(),ep=fs.readFileSync('estudo-pagina.js','utf8');
const FEN=new Function(app.match(/var FEN=\{[\s\S]*?\n\};/)[0]+';return FEN;')();
const T=FEN.Soja, P='2026-10-28';
let n=0; const ok=(c,m)=>{assert.ok(c,m);n++;};
const reg=(id,data,bbch,extra)=>Object.assign({id,data,bbch,cultura:'Soja',plantio:P,ts:1,_ts:1},extra||{});

/* 1. Sem registro é a tabela; com registro, o observado vence. */
{
  const vazio={ativo:true,registros:[]};
  const e=A.estadoEm(T,vazio,'Soja',P,'2026-12-12');
  ok(e.fonte==='tabela'&&e.s==='61'&&e.dap===45,'sem visita: tabela (61 aos 45 dias)');
  const ac={ativo:true,registros:[reg('a','2026-12-12','15')]};
  const o=A.estadoEm(T,ac,'Soja',P,'2026-12-12');
  ok(o.fonte==='observado'&&o.s==='15'&&o.l==='Desenv. veg.','no dia da visita: exatamente o observado');
  ok(o.desvio===-5,'15 aos 45 dias: ~5 dias atrasada (a faixa do 15 vai até 40)');
  const antes=A.estadoEm(T,ac,'Soja',P,'2026-12-05');
  ok(antes.fonte==='tabela'&&antes.s==='15','antes da 1ª visita continua a tabela');
}

/* 2. Projeção anda a partir do que se viu e nunca volta. */
{
  const ac={ativo:true,registros:[reg('a','2026-12-12','15')]};
  ok(A.estadoEm(T,ac,'Soja',P,'2026-12-14').s==='15','2 dias depois ainda 15 (a tabela diria 61)');
  ok(A.estadoEm(T,ac,'Soja',P,'2026-12-26').s==='15','atrasada não "floresce" logo depois da visita');
  const p=A.estadoEm(T,ac,'Soja',P,'2027-01-01');
  ok(p.fonte==='projetado'&&p.s==='61','20 dias depois: 61, contado de onde a cultura estava (início do 15)');
  const ad2={ativo:true,registros:[reg('e','2026-11-25','61')]};
  ok(A.estadoEm(T,ad2,'Soja',P,'2026-12-09').s==='61'&&A.estadoEm(T,ad2,'Soja',P,'2026-12-10').s==='71','adiantada: 61 é o começo da floração, 71 quinze dias depois');
  const ad={ativo:true,registros:[reg('b','2026-12-12','65')]};
  ok(A.estadoEm(T,ad,'Soja',P,'2026-12-13').s==='65','observado 65 não "volta" para 61 da tabela');
  ok(A.estadoEm(T,ad,'Soja',P,'2026-12-12').desvio===0,'65 aos 45 dias: dentro da faixa da floração, sem desvio');
  const adi={ativo:true,registros:[reg('c','2026-11-25','61')]};
  ok(A.estadoEm(T,adi,'Soja',P,'2026-11-25').desvio===13,'61 aos 28 dias: ~13 dias adiantada');
}

/* 3. Ciclo: replantio começa do zero; removido não conta; outra cultura não conta. */
{
  const ac={ativo:true,registros:[reg('a','2026-12-01','15'),reg('b','2026-12-08','61',{removido:{em:'x',por:'y'}}),
    reg('c','2026-12-09','71',{cultura:'Milho'}),reg('d','2026-12-10','12',{plantio:'2026-11-30'})]};
  ok(A.doCiclo(ac,'Soja',P).map(r=>r.id).join()==='a','só o registro válido deste ciclo');
  const so={ativo:true,registros:[ac.registros[0]]};
  ok(JSON.stringify(A.estadoEm(T,ac,'Soja',P,'2026-12-08'))===JSON.stringify(A.estadoEm(T,so,'Soja',P,'2026-12-08'))&&A.estadoEm(T,ac,'Soja',P,'2026-12-08').reg.id==='a','removido não entra na conta');
  ok(A.doCiclo(ac,'Soja','2026-11-30').map(r=>r.id).join()==='d','novo plantio: ciclo novo');
}

/* 4. Próxima visita: 7 dias depois da última; sem visita, hoje; desligado ou colhido, nada. */
{
  ok(A.proximaVisita({ativo:true,registros:[reg('a','2026-12-01','15')]},'Soja',P,'2026-12-12')==='2026-12-08','última + 7');
  ok(A.proximaVisita({ativo:true},'Soja',P,'2026-12-12')==='2026-12-12','sem visita: hoje');
  ok(A.proximaVisita({ativo:true},'Soja','2027-01-10','2026-12-12')==='2027-01-10','plantio futuro: no plantio');
  ok(A.proximaVisita({ativo:false,registros:[]},'Soja',P,'2026-12-12')===null,'desligado: sem visita');
  ok(A.proximaVisita({ativo:true,registros:[reg('z','2027-02-20','99')]},'Soja',P,'2027-03-01')===null,'BBCH 99: ciclo encerrado');
  ok(A.proximaVisita({ativo:true,freqDias:10,registros:[reg('a','2026-12-01','15')]},'Soja',P,'2026-12-12')==='2026-12-11','frequência configurada');
}

/* 5. Dois aparelhos: registros se unem; remoção mais nova vence; config pela mais nova. */
{
  const x={ativo:true,cfgTs:5,freqDias:7,registros:[reg('a','2026-12-01','15'),reg('b','2026-12-08','61',{_ts:10})]};
  const y={ativo:false,cfgTs:9,freqDias:7,registros:[reg('c','2026-12-08','60'),reg('b','2026-12-08','61',{_ts:20,removido:{em:'t',por:'p'}})]};
  const j=A.juntar(x,y), ids=j.registros.map(r=>r.id).sort().join();
  ok(ids==='a,b,c','nenhuma visita se perde');
  ok(j.registros.find(r=>r.id==='b').removido,'a remoção (mais nova) vence a versão viva');
  ok(j.ativo===false&&j.cfgTs===9,'ligar/desligar: vale o mais recente');
  ok(JSON.stringify(A.juntar(y,x))===JSON.stringify(A.juntar(y,x))&&A.juntar(y,x).registros.length===3,'ordem dos aparelhos não perde registro');
  ok(A.juntar(null,x)===x&&A.juntar(x,null)===x,'um lado vazio');
}

/* 6. Sincronização real: cloudMerge une as visitas da quadra. */
{
  const {createContext}=require('./state-harness.cjs');
  const c=createContext(); c.render=()=>{};c.updateAgendaBadge=()=>{};c._stxToast=()=>{};
  const base={data:{Q1:{cultura:'Soja',plantio:P,estudos:[]}}};
  const L=JSON.parse(JSON.stringify(base)), C=JSON.parse(JSON.stringify(base));
  L.data.Q1._ts=100; L.data.Q1.acomp={ativo:true,cfgTs:1,registros:[reg('l1','2026-12-01','15')]};
  C.data.Q1._ts=200; C.data.Q1.acomp={ativo:true,cfgTs:1,registros:[reg('c1','2026-12-08','61')]};
  const m=c.cloudMerge(L,C);
  ok(m.data.Q1.acomp.registros.map(r=>r.id).sort().join()==='c1,l1','merge: visita do aparelho mais velho não some');
  ok(typeof c.estadioQuadra==='function'&&typeof c.acompProximaVisita==='function','app expõe o estádio da quadra');
}

/* 7. Cola do app: estádio da quadra em todo lugar, Agenda, Hoje, sugestão e dossiê. */
{
  ok((app.match(/st=gS\(d\.cultura,dap\)/g)||[]).length===0,'mapa e painel não usam mais só a tabela');
  ok(/st=estadioQuadra\(id\)/.test(app)&&/cst=estadioQuadra\(id,null,c\.cultura,c\.plantio\)/.test(app),'mapa, painel e lista de culturas pelo estádio da quadra');
  ok(/m\.acomp=_acompCore\(\)\.juntar\(lq\.acomp,cq\.acomp\)/.test(app),'cloudMerge une o acompanhamento');
  ok(/tipo:'acomp', feito:true/.test(app)&&/tipo:'acomp', feito:false/.test(app),'Agenda recebe visitas feitas e a próxima');
  ok(/TIPOS=\{apl:1, av:1, acomp:1, tarefa:1\}/.test(fs.readFileSync('vendor/agenda-core.js','utf8')),'agenda-core conhece o tipo');
  ok(/BBCH das quadras \('/.test(app),'Hoje lista as visitas vencidas');
  ok(/if\(\(it\.tipo!=='acomp'&&it\.tipo!=='tarefa'\)\|\|it\.feito\) return; if\(it\.iso<hoje\) atrasados\+\+/.test(app),'contadores do Hoje incluem a visita');
  ok(/bbchSugeridoQuadra\(curV,study,ap\.data\|\|todayISO\(\),bbchList\)/.test(app),'aplicação nova: BBCH sugerido');
  ok(/bbchSugeridoQuadra\(curV,study,av\.data\|\|todayISO\(\),bbchList\)/.test(app),'avaliação nova: BBCH sugerido');
  ok(/if\(!st\|\|!st\.fonte\|\|st\.fonte==='tabela'\|\|!st\.s\) return null;/.test(app),'tabela pura não sugere');
  ok(/String\(studyCultura\(study,d\)\|\|''\)!==String\(d\.cultura\|\|''\)\) return null/.test(app),'estudo de outra cultura não herda');
  ok(/acompanhamentoNoPeriodo\(st,s,events\)/.test(ep)&&/tipo:'BBCH da quadra'/.test(ep),'dossiê: visitas na linha do tempo');
  ok(/acomp-wrap/.test(fs.readFileSync('styles.css','utf8')),'estilo do bloco');
  const idx=fs.readFileSync('index.html','utf8'), sw=fs.readFileSync('sw.js','utf8');
  ok(idx.indexOf('vendor/acompanhamento-core.js')>0&&idx.indexOf('vendor/acompanhamento-core.js')<idx.indexOf('src="app.js'),'núcleo carrega antes do app.js');
  ok(/'\.\/vendor\/acompanhamento-core\.js\?v=1'/.test(sw),'núcleo no pré-cache (abre offline)');
}

/* 8. Uso em campo (dez/2026): código da tabela fora da lista, editar a quadra e o botão Hoje. */
{
  const {createContext}=require('./state-harness.cjs');
  const c=createContext();
  const milho=[{code:'09'},{code:'13'},{code:'17'},{code:'19'},{code:'51'}];
  ok(c._bbchDaLista(milho,'18')==='17','tabela 18, lista sem 18: fica o 17');
  ok(c._bbchDaLista(milho,'51')==='51','código que existe fica igual');
  ok(c._bbchDaLista(milho,'05')==='09','abaixo do primeiro: o primeiro da lista');
  ok(c._bbchDaLista(milho,'')===null,'sem código, sem sugestão');
  ok(/sug=_bbchDaLista\(lst,st\.s\)/.test(app),'formulário da visita marca o código da lista');
  ok(/Object\.keys\(prev\)\.forEach\(function\(k\)\{ if\(!\(k in data\[curE\]\)/.test(app),'editar a quadra não apaga as visitas de BBCH');
  ok(/collectTodayEvents\(0\)\.concat\(_acompVisitasAte\(0\)\)/.test(app),'botão Hoje conta a visita vencida');
  ok(/onchange="_acompDataMudou\(/.test(app),'data da visita muda o esperado');
}

console.log('test_acompanhamento: '+n+' verificações ok');
