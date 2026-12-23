/* A PENDÊNCIA DE UMA APLICAÇÃO REGISTRADA ABRE PELA PORTA DA CORREÇÃO.
 *
 * O QUE ESTE TESTE PROTEGE
 *
 * "Aplicação sem horário" e "Aplicação sem data" apontam para uma aplicação
 * que JÁ existe. O toque na pendência abria o editor direto, e o Salvar gravava
 * qualquer mudança — até troca de data — como "Edição de Aplicação", sem
 * motivo. A ficha do estudo só reabre aplicação registrada por "Corrigir",
 * que pede o motivo (BPL). A pendência agora usa a mesma porta.
 *
 * Rodar: node tests/test_pendencia_aplicacao_correcao.js
 */
process.chdir(require('path').join(__dirname,'..'));
const vm=require('vm');
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }

function montar(resp){
  const c=require('./state-harness.cjs').createContext();
  const els={aeData:{value:'2026-12-10'},aeHora:{value:'08:30'},aeObs:{value:''},aeBBCH:{value:''},eePnl:{innerHTML:''},eeOvl:{classList:{add(){},remove(){}}}};
  const origDoc=c.document;
  c.document=new Proxy({},{get(t,k){ if(k==='getElementById') return id=>els[id]||null; if(k==='querySelector') return ()=>null; if(k==='querySelectorAll') return ()=>[]; return origDoc[k];}});
  c.__pr=[]; c.prompt=(m)=>{ c.__pr.push(String(m)); return resp; }; c.confirm=()=>true;
  c.openStudyDetail=function(qid,sid){ c.curV=qid; c.curSid=sid; };
  vm.runInContext(`
var st=normalizeStudy({id:'E1',codigo:'E1',tratamentos:[{id:'T1',produto:'A',testemunha:true},{id:'T2',produto:'B',dose:'1 L/ha'}],numRepeticoes:4,
  aplicacoes:[{id:'ap1',data:'2026-12-09',bbch:'',obs:''}],avaliacoes:[]});
data={Q1:{estudos:[st]}}; curV='Q1'; curSid='E1';`,c);
  return c;
}

console.log('\n--- Pendência de aplicação registrada pede motivo ---');
{
  const c=montar('hora anotada no caderno de campo');
  vm.runInContext(`pendIr('Q1','E1','aplicacao','ap1');`,c);
  ck(c.__pr.some(m=>/motivo da correção/i.test(m)),'abrir pela pendência pede o motivo da correção');
  try{ vm.runInContext(`saveAplicacao();`,c); }catch(e){ /* o redesenho da ficha precisa de módulos fora do arnês */ }
  const t=vm.runInContext(`(st.audit||[]).filter(function(x){return /Aplica/.test(x.action);})`,c);
  ck(t.length===1 && t[0].action==='Correção de Aplicação','o Salvar grava como correção');
  ck(t.length===1 && t[0].motivo==='hora anotada no caderno de campo','com o motivo informado');
  ck(vm.runInContext(`st.aplicacoes[0].hora==='08:30' && st.aplicacoes[0].data==='2026-12-10'`,c),'e a correção vale');
}

console.log('\n--- Sem motivo nada abre ---');
{
  const c=montar(null);
  vm.runInContext(`editingAplId=null; pendIr('Q1','E1','aplicacao','ap1');`,c);
  ck(vm.runInContext(`editingAplId`,c)===null,'cancelar o motivo não abre o editor');
}

console.log('\n--- Estudo finalizado não reabre ---');
{
  const c=montar('qualquer');
  vm.runInContext(`st.finalizacao={em:new Date().toISOString(),nome:'X'}; editingAplId=null; pendIr('Q1','E1','aplicacao','ap1');`,c);
  ck(vm.runInContext(`editingAplId`,c)===null && c.__pr.length===0,'finalizado: nem pede motivo nem abre');
}

console.log('\n--- Aplicação que falta continua abrindo nova ---');
{
  const c=montar('x'); let nova=0; c.quickAddAplicacao=()=>{ nova++; };
  vm.runInContext(`pendIr('Q1','E1','aplicacao','');`,c);
  ck(nova===1 && c.__pr.length===0,'sem id abre aplicação nova, sem motivo');
}

console.log('');
if(f){ console.log('FALHA: '+f+' de '+(f+p)+' checagens'); process.exit(1); }
console.log('todas as '+p+' checagens passaram');
