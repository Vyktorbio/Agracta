/* A trilha do estudo só cresce (escolha 5 do Victor, 27/12): o banco recusa o estudo em que
 * uma linha gravada mudou ou sumiu. Aqui, o outro lado: nenhum caminho do app pode ser
 * recusado por isso. A nuvem falsa cobra a mesma exigência em todos os testes que a usam. */
'use strict';
const vm=require('vm');
const {mundo,MIN,ROOT}=require('./_nuvem_simulada.cjs');
console.error=console.warn=function(){};
let f=0,p=0;const ck=(ok,n,x)=>{if(ok){p++;console.log('  ok    '+n);}else{f++;console.log('  FALHA '+n+(x!=null?' ('+x+')':''));}};
const roda=(z,s)=>vm.runInContext(s,z.c),est=z=>z.c.cloudState().data.Q0.estudos[0];
const linha=(z,txt)=>roda(z,"(function(){var s=data.Q0.estudos[0];logStudyAuditInObject(s,'Edição de Avaliação','"+txt+"');s._ts=_agoraTS(s._ts);save();})();");
const tem=(z,txt)=>est(z).audit.filter(e=>e.details===txt).length;
(async()=>{
 {const {m,N,aps:[a,b]}=await mundo(['ana','bia'],{p2p:false});a.abre();b.abre();await m.corre(5000);
  b.rede(false);await m.corre(1000);linha(b,'da bia, sem sinal');await m.corre(MIN);linha(a,'da ana, depois');await m.corre(2*MIN);
  b.rede(true);b.c.cloudSave();await m.corre(5*MIN);
  ck([a,b].every(z=>tem(z,'da bia, sem sinal')===1&&tem(z,'da ana, depois')===1),'linha mais antiga que chega depois entra no lugar dela, e as duas ficam');
  /* Restaurar uma cópia antiga com uma linha nova do colega que este aparelho ainda não viu. */
  const copia=JSON.stringify(a.c.cloudState());await m.corre(MIN);a.rede(false);await m.corre(1000);linha(b,'da bia, durante a restauração');await m.corre(2*MIN);
  a.c._copia=copia;roda(a,"(function(){var st=JSON.parse(_copia);st.data.Q0.estudos[0].nome='Da cópia';data=st.data;var g=_restoreGeneration(cloudState());data.__config.restoreGeneration=Math.max(Date.now(),g)+1;logStudyAuditInObject(data.Q0.estudos[0],'Restauração de dados','cópia');data.Q0.estudos[0]._ts=_agoraTS(data.Q0.estudos[0]._ts);save();setUnsavedChanges(true);})();");
  a.rede(true);a.c.cloudSave();await m.corre(6*MIN);
  ck(!N.trilhaRecusada,'[antes falhava] a restauração não é recusada',N.trilhaRecusada);
  ck([a,b].every(z=>est(z).nome==='Da cópia'&&tem(z,'da bia, durante a restauração')===1&&tem(z,'cópia')===1),'[antes falhava] restaurado, com a linha do colega na trilha',[a,b].map(z=>est(z).nome+tem(z,'da bia, durante a restauração')+tem(z,'cópia')).join(' '));}
 {const {aps:[a]}=await mundo(['ana'],{p2p:false});const g=a.c._mergeTrilha;
  const n={ts:1,iso:'i',action:'a',details:'d',por:'x@ex.test'},l={ts:1,iso:'i',action:'a',details:'d',por:'outro'};
  ck(JSON.stringify(g([l],[n]))===JSON.stringify([n]),'[antes falhava] a linha da nuvem fica como está');
  ck(g([l],[n,Object.assign({},n,{motivo:'m'})]).length===2,'[antes falhava] duas linhas da nuvem com o mesmo texto e conteúdo diferente ficam as duas');
  ck(g([n,n],[n]).length===1&&g([l,l],[]).length===1,'a mesma linha vista de dois aparelhos é uma só');}
 console.log(p+' ok, '+f+' falha(s)');process.exit(f?1:0);
})();
