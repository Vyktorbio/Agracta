/* A MESMA APLICAÇÃO NÃO BAIXA O MESMO PRODUTO DUAS VEZES.
 *
 * A baixa era reconhecida por tratamento + componente + lote. Transformar a
 * dose digitada em receita, ou trocar o lote do tratamento depois de aplicado,
 * muda essa chave: corrigir só a observação da aplicação baixava 3 mL de novo.
 * Produto novo na receita continua baixando. Baixa gravada não é tocada.
 *
 * Rodar: node tests/test_baixa_repetida.js
 */
process.chdir(require('path').join(__dirname,'..'));
const vm=require('vm'),fs=require('fs');
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }

function montar(){
  const c=require('./state-harness.cjs').createContext();
  for(const a of ['vendor/biocalc-campo-core.js','vendor/dose-core.js','vendor/consumo-core.js']) vm.runInContext(fs.readFileSync(a,'utf8'),c);
  c.renderStudyEditModal=c._seSyncTudo=c.save=c.openStudyDetail=function(){};
  c.__toast=[]; c._stxToast=m=>c.__toast.push(m);
  vm.runInContext(`ITENS={};
    var A=itemNovo({nome:'Prod A'}), Z=itemNovo({nome:'Adj',tipo:'adjuvante'});
    var L1=itemLoteNovo(A.id,{codigo:'L1',quantidade:'1000',unidade:'mL'}), L2=itemLoteNovo(A.id,{codigo:'L2',quantidade:'1000',unidade:'mL'}), LZ=itemLoteNovo(Z.id,{codigo:'LZ',quantidade:'500',unidade:'mL'});
    var st=normalizeStudy({id:'E',codigo:'E',numRepeticoes:4,numAplicacoes:1,doseUnidade:'mL/ha',protocolo:{tamanhoParcela:'5x3 m',volumeCalda:'200 L/ha'},
      tratamentos:[{id:'T1',testemunha:true,produto:'Testemunha'},{id:'T2',produto:'Prod A',dose:'500 mL/ha'},{id:'T3',produto:'Prod A',dose:'1000 mL/ha'}],aplicacoes:[{id:'a1',data:'2026-12-26'}],avaliacoes:[]});
    data={Q1:{estudos:[st]}}; var ap=st.aplicacoes[0], T2=st.tratamentos[1], T3=st.tratamentos[2];
    [T2,T3].forEach(function(t){ tratLigarItem(t,A.id,null); tratLigarLote(t,L1.id); });
    T2.dose='500 mL/ha'; T3.dose='1000 mL/ha';
    ap.memoriaCalculo=aplicacaoMemoriaAuto(st,'Q1',ap); aplicacaoBaixarLotes(st,'Q1',ap);
    function saldo(i,l){ return itemLoteSaldo(itemLotePorId(i.id,l.id)); }
    function virarReceita(t,comAdj){ var it=t.itemId, lr=t.loteRef; tratCompAdicionar(t,it,500,'mL/ha',null).loteRef=lr; delete t.itemId; delete t.loteRef;
      if(comAdj){ var k=tratCompAdicionar(t,Z.id,0.2,'% v/v',null); k.loteRef={itemId:Z.id,loteId:LZ.id,codigo:'LZ'}; } }`,c);
  return {c,r:s=>vm.runInContext(s,c)};
}
const base='saldo(A,L1)';

{ const X=montar(); ck(X.r(base)===991&&X.r('ap.consumos.length')===2,'primeira baixa: 3 + 6 mL do L1'); }

console.log('\n--- A dose digitada vira receita ---');
{
  const X=montar(), antes=X.r('JSON.stringify(ap.consumos)');
  X.r(`virarReceita(T2,true);`);
  ck(X.r(`(consumoPlanoDaAplicacao(st,ap).baixas||[]).length`)===0,'a ficha não mostra baixa pendente');
  X.r(`var r=aplicacaoBaixarLotes(st,'Q1',ap);`);
  ck(X.r(base)===991,'o L1 não é baixado de novo (saldo '+X.r(base)+')');
  ck(X.r('JSON.stringify(ap.consumos)')===antes,'a baixa gravada fica como estava');
  ck(X.r('(ap.consumoAvisos||[]).length')===0,'mesmo lote e mesma quantidade: sem aviso');
}

console.log('\n--- O lote do tratamento é trocado ---');
{
  const X=montar();
  X.r(`tratLigarLote(T2,L2.id); aplicacaoBaixarLotes(st,'Q1',ap);`);
  ck(X.r(base)===991&&X.r('saldo(A,L2)')===1000,'nem L1 nem L2 mudam ('+X.r(base)+' e '+X.r('saldo(A,L2)')+')');
  const av=JSON.parse(X.r('JSON.stringify(ap.consumoAvisos||[])'));
  ck(av.length===1&&av[0].causa==='repetida'&&/3 mL do lote L1/.test(av[0].motivo)&&/L2/.test(av[0].motivo),'avisa: '+(av[0]||{}).motivo);
  ck(/não foi baixado de novo/i.test(X.r('consumoBlocoHtml(ap,st)'))&&!/toque em conferir/.test(X.r('consumoBlocoHtml(ap,st)')),'o cartão mostra o aviso, sem mandar conferir');
  X.r(`consumoConferir('Q1','E','a1');`);
  ck(X.r('saldo(A,L2)')===1000,'"conferir baixa em lote" também não baixa');
}

console.log('\n--- Memória regravada com outra quantidade ---');
{
  const X=montar();
  X.r(`virarReceita(T2,false); T2.componentes[0].valor=700; _tratSincronizaTexto(T2); ap.memoriaCalculo=null; ap.memoriaCalculo=aplicacaoMemoriaAuto(st,'Q1',ap); aplicacaoBaixarLotes(st,'Q1',ap);`);
  ck(X.r(base)===991&&/pede 4,2 mL/.test(X.r('(ap.consumoAvisos||[{motivo:""}])[0].motivo')),'não baixa a diferença sozinho; o aviso diz 3 e 4,2 mL');
}

console.log('\n--- O que continua baixando ---');
{
  const X=montar();
  X.r(`virarReceita(T2,true); ap.memoriaCalculo=null; ap.memoriaCalculo=aplicacaoMemoriaAuto(st,'Q1',ap); aplicacaoBaixarLotes(st,'Q1',ap);`);
  ck(X.r('saldo(Z,LZ)')<500&&X.r(base)===991,'adjuvante acrescentado sai do lote dele; o Prod A não repete');
  const C=X.c.ConsumoCore, mem={tratamentos:[{id:'T1',componentes:[{id:'c1',nome:'P',total:3,unidadeMassa:'mL',loteRef:{itemId:'i',loteId:'x',codigo:'X'}},{id:'c2',nome:'P',total:2,unidadeMassa:'mL',loteRef:{itemId:'i',loteId:'y',codigo:'Y'}}]}]};
  const lotes={x:{id:'x',codigo:'X',unidade:'mL',saldo:10},y:{id:'y',codigo:'Y',unidade:'mL',saldo:10}};
  const pl=C.planejar({memoria:mem,tratamentos:[],lotes,data:'',jaRegistrados:['T1|c1|x'],jaConsumos:[{chave:'T1|c1|x',tratamentoId:'T1',itemId:'i',nome:'P',loteId:'x',quantidade:3,unidade:'mL'}]});
  ck(pl.baixas.length===1&&pl.baixas[0].loteId==='y','mesmo produto em dois lotes da receita: o segundo, que faltava, sai');
}

console.log('\n'+p+' ok'+(f?', '+f+' com falha':''));
process.exit(f?1:0);
