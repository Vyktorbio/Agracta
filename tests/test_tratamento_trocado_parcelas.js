/* TIRAR UM TRATAMENTO E INCLUIR OUTRO NO MESMO SALVAR.
 *
 * A chave do sorteio é a lista de ids (T1…T4) mais as repetições. Tirar o T2
 * renumera os outros e incluir um novo volta à mesma lista: a chave ficava
 * igual, o sorteio velho era mantido e o tratamento novo ficava sem parcela
 * (12 de 16), sem aviso. Depois da aplicação, em dois salvares, a parcela nova
 * repetia o código de uma instalada (duas "4A").
 *
 * Rodar: node tests/test_tratamento_trocado_parcelas.js
 */
process.chdir(require('path').join(__dirname,'..'));
const vm=require('vm');
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }

function montar(extra){
  const c=require('./state-harness.cjs').createContext();
  const st=Object.assign({id:'E1',codigo:'E1',desenho:'dbc',randomizado:true,numRepeticoes:4,numAplicacoes:1,
    tratamentos:[1,2,3,4].map(i=>({id:'T'+i,produto:'P'+i,dose:'1 L/ha'})),aplicacoes:[],avaliacoes:[]},extra||{});
  c.__estudo=st;
  /* A tela não existe aqui: o que se testa é o caminho tirar, incluir e salvar. */
  c.syncStudyInputs=c.renderStudyEditModal=c.closeStudyEditV2=c.openStudyDetail=c.save=function(){};
  c.prompt=()=>'motivo'; c.confirm=()=>true;
  vm.runInContext(`curV='Q1'; curSid='E1'; data={Q1:{estudos:[normalizeStudy(__estudo)]}}; ensureStudyRandomizacao(data.Q1.estudos[0]);
    function abrir(){ workingStudy=JSON.parse(JSON.stringify(data.Q1.estudos[0])); }
    function incluir(n){ addTrat(); workingStudy.tratamentos[workingStudy.tratamentos.length-1].produto=n; }
    function salvar(){ saveStudyV2(); if(__timers.length) __timers.splice(0).forEach(function(t){ if(!t.cancelled&&!t.ms) t.fn(); }); }
    function linhas(){ return _avRowsForStudy(JSON.parse(JSON.stringify(data.Q1.estudos[0])),true).map(function(r){ return {t:r.tratId,n:r.tratNum,r:r.rep,campo:r.label,parcela:r.parcela,prod:r.produto}; }); }`,c);
  return {c,roda:s=>vm.runInContext(s,c),linhas:()=>JSON.parse(vm.runInContext('JSON.stringify(linhas())',c))};
}
const cadaUmUmaVez=(L,nT,nR)=>{ const m={}; L.forEach(x=>{ m[x.t+'R'+x.r]=(m[x.t+'R'+x.r]||0)+1; }); return L.length===nT*nR && Object.keys(m).length===nT*nR; };
const repetidos=L=>L.map(x=>x.campo).filter((x,i,a)=>a.indexOf(x)!==i);

console.log('\n--- Sem aplicação: tira o T2 e inclui outro, um salvar ---');
{
  const X=montar(), antes=X.linhas().map(x=>x.campo).join(' ');
  X.roda(`abrir(); removeTrat(1); incluir('NOVO'); salvar();`);
  const L=X.linhas();
  ck(X.roda(`data.Q1.estudos[0].tratamentos.map(function(t){return t.produto;}).join()`)==='P1,P3,P4,NOVO','o cadastro salvou os quatro tratamentos');
  ck(cadaUmUmaVez(L,4,4),'16 parcelas, cada tratamento uma vez por bloco (deu '+L.length+')');
  ck(L.map(x=>x.campo).join(' ')===antes,'o croqui é o mesmo modelo de quatro tratamentos');
  ck(L.every(x=>x.campo===x.t.slice(1)+'ABCD'[x.r-1]),'o código da parcela é o do tratamento de agora');
}

console.log('\n--- Salvar sem trocar tratamento não refaz o sorteio ---');
{
  const X=montar();
  const a=X.roda(`JSON.stringify(data.Q1.estudos[0].randomizacao)`);
  X.roda(`abrir(); workingStudy.descricao='x'; salvar();`);
  ck(X.roda(`JSON.stringify(data.Q1.estudos[0].randomizacao)`)===a,'mesma randomização, sem mudar nada');
}

console.log('\n--- Abrir um estudo já gravado com falta não mexe no sorteio ---');
{
  const X=montar();
  X.roda(`var s=data.Q1.estudos[0]; s.randomizacao.ordem=s.randomizacao.ordem.filter(function(p){return p.tratId!=='T4';}); var a=JSON.stringify(s.randomizacao); ensureStudyRandomizacao(s);`);
  ck(X.roda(`JSON.stringify(s.randomizacao)===a`),'abrir não recalcula');
  X.roda(`abrir(); salvar();`);
  ck(cadaUmUmaVez(X.linhas(),4,4),'salvar o cadastro completa');
}

console.log('\n--- Com aplicação: tira e inclui no mesmo salvar ---');
{
  const X=montar({aplicacoes:[{id:'a1',data:'2026-12-01'}]}), antes=X.linhas();
  X.roda(`abrir(); removeTrat(1); incluir('NOVO'); salvar();`);
  const L=X.linhas();
  ck(cadaUmUmaVez(L,4,4),'o tratamento novo tem as 4 parcelas (total '+L.length+')');
  const ficam=antes.filter(x=>x.prod!=='P2');
  ck(ficam.every(a=>L.some(b=>b.parcela===a.parcela&&b.campo===a.campo&&b.prod===a.prod&&b.r===a.r)),'as parcelas instaladas mantêm número, código e produto');
  const novas=L.filter(x=>x.prod==='NOVO');
  ck(novas.map(x=>x.campo).join()==='5A,5B,5C,5D','as novas usam o próximo número livre: '+novas.map(x=>x.campo).join());
  ck(novas.every(n=>!antes.some(a=>a.parcela===n.parcela)),'e não repetem o número de parcela instalada');
  ck(!repetidos(L).length,'nenhum código repetido');
  ck(L.every(x=>x.n===Number(x.t.slice(1))),'o número do tratamento acompanha o tratamento de agora');
}

console.log('\n--- Com aplicação: tira num salvar, inclui no outro ---');
for(const qual of [1,3]){
  const X=montar({aplicacoes:[{id:'a1',data:'2026-12-01'}]}), antes=X.linhas();
  X.roda(`abrir(); removeTrat(${qual}); salvar(); abrir(); incluir('NOVO'); salvar();`);
  const L=X.linhas(), novas=L.filter(x=>x.prod==='NOVO');
  ck(cadaUmUmaVez(L,4,4)&&!repetidos(L).length,'sai o T'+(qual+1)+': 16 parcelas, sem código repetido ('+(repetidos(L).join()||'nenhum')+')');
  ck(novas.every(n=>!antes.some(a=>a.campo===n.campo||a.parcela===n.parcela)),'sai o T'+(qual+1)+': a nova não usa o número da que saiu');
}

console.log('\n--- Com aplicação: mais uma repetição segue o número da estaca ---');
{
  const X=montar({aplicacoes:[{id:'a1',data:'2026-12-01'}]});
  X.roda(`abrir(); removeTrat(1); salvar(); abrir(); workingStudy.numRepeticoes=5; salvar();`);
  const L=X.linhas();
  ck(L.filter(x=>x.r===5).map(x=>x.prod+':'+x.campo).sort().join()==='P1:1E,P3:3E,P4:4E','P3 em 3A a 3D ganha a 3E');
}

console.log('\n'+p+' ok'+(f?', '+f+' com falha':''));
process.exit(f?1:0);
