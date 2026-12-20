/* DOSE EDITADA NA CALCULADORA PASSA PELA MESMA PORTA DO CADASTRO.
 *
 * O QUE ESTE TESTE PROTEGE
 *
 * A calculadora de aplicação deixa corrigir a dose de um componente sem sair
 * dela. Ela gravava t.componentes[].valor e t.dose direto: protocolo APROVADO
 * mudava sem emenda, sem papel e sem motivo, e a trilha só dizia o valor novo.
 * O cadastro (cadastro-salvar.js) nunca deixou isso passar.
 *
 *  1. Protocolo aprovado: sem papel 'emendar' nada muda; com papel, pede motivo,
 *     vira EMENDA e o protocolo sobe de versão. Sem motivo nada muda.
 *  2. Aplicação registrada (protocolo não aprovado): pede motivo.
 *  3. A trilha guarda de → para.
 *  4. Estudo finalizado: o desenho da calculadora NÃO dispara alert (era um por
 *     tratamento/componente a cada redesenho); o aviso fica só na ação de editar.
 *
 * Rodar: node tests/test_calc_dose_emenda.js
 */
process.chdir(require('path').join(__dirname,'..'));
const fs=require('fs'),vm=require('vm');
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }

function montar(opts){
  const c=require('./state-harness.cjs').createContext();
  for(const fl of ['vendor/protocolo-vivo-core.js','vendor/biocalc-campo-core.js']) vm.runInContext(fs.readFileSync(fl,'utf8'),c,{filename:fl});
  c.__al=[]; c.alert=m=>c.__al.push(String(m)); c.__pr=0; c.prompt=()=>{ c.__pr++; return c.__resp; }; c.__resp='erro de digitação no protocolo';
  c.__papel=[]; c.AgractaPapeis={exigir:(a)=>{ c.__papel.push(a); return c.__podeEmendar; }}; c.__podeEmendar=true;
  c.__opts=opts;
  vm.runInContext(`
var st=normalizeStudy({id:'E1',codigo:'E1',tratamentos:[
 {id:'T1',produto:'Testemunha',testemunha:true},
 {id:'T2',produto:'Prod',dose:'1 L/ha',componentes:[{id:'c1',nome:'Prod',valor:1,unidade:'L/ha'}]}],
 numRepeticoes:4,aplicacoes:__opts.aplicacoes||[],avaliacoes:[]});
data={Q1:{estudos:[st]}};
if(__opts.aprovar) st.protocoloVivo=ProtocoloVivoCore.aprovar(st,{nome:'X'});
_calcSel={qid:'Q1',sid:'E1'};`,c);
  return c;
}
const val=c=>vm.runInContext(`st.tratamentos[1].componentes[0].valor`,c);
const dose=c=>vm.runInContext(`st.tratamentos[1].dose`,c);
const ult=(c,a)=>vm.runInContext(`(st.audit||[]).filter(function(x){return x.action===${JSON.stringify(a)};}).pop()||null`,c);

console.log('\n--- Protocolo aprovado vira emenda ---');
{
  const c=montar({aprovar:true}); c.__podeEmendar=false;
  vm.runInContext(`calcCompEditar('T2','c1','valor','2');`,c);
  ck(val(c)===1 && dose(c)==='1 L/ha','sem papel de emendar, a dose não muda');
  ck(c.__papel.includes('emendar'),'o papel exigido é emendar');
  c.__podeEmendar=true; c.__resp=null;
  vm.runInContext(`calcCompEditar('T2','c1','valor','2');`,c);
  ck(val(c)===1 && dose(c)==='1 L/ha','cancelar o motivo desfaz a edição');
  c.__resp='   ';
  vm.runInContext(`calcCompEditar('T2','c1','valor','2');`,c);
  ck(val(c)===1 && dose(c)==='1 L/ha','motivo em branco desfaz a edição');
  ck(vm.runInContext(`(st.emendas||[]).length===0 && st.protocoloVivo.versao===1`,c),'sem motivo, nenhuma emenda');
  c.__resp='erro de digitação no protocolo';
  vm.runInContext(`calcCompEditar('T2','c1','valor','2');`,c);
  ck(val(c)===2 && /2 L\/ha/.test(dose(c)),'com motivo a dose nova vale');
  ck(vm.runInContext(`st.emendas.length===1 && st.emendas[0].motivo==='erro de digitação no protocolo' && st.protocoloVivo.versao===2`,c),'emenda 1 registrada, protocolo na versão 2');
  ck(vm.runInContext(`ProtocoloVivoCore.diferencas(st.protocoloVivo.retrato, ProtocoloVivoCore.retrato(st)).length===0`,c),'retrato do protocolo acompanha a dose nova');
  const a=ult(c,'Dose editada no preparo');
  ck(!!a && a.motivo==='erro de digitação no protocolo' && a.emenda===1,'trilha da dose leva motivo e número da emenda');
  ck(!!a && a.mudancas && a.mudancas[0].de==='1 L/ha' && a.mudancas[0].para==='2 L/ha','trilha guarda de → para');
  ck(!!ult(c,'Emenda ao protocolo'),'trilha registra a emenda ao protocolo');
}

console.log('\n--- Aplicação registrada pede motivo ---');
{
  const c=montar({aplicacoes:[{id:'ap1',data:'2026-12-09'}]});
  c.__resp=null;
  vm.runInContext(`calcCompEditar('T2','c1','valor','3');`,c);
  ck(c.__pr===1 && val(c)===1,'pediu motivo; cancelado, nada mudou');
  c.__resp='frasco recalculado';
  vm.runInContext(`calcCompEditar('T2','c1','valor','3');`,c);
  const a=ult(c,'Dose editada no preparo');
  ck(val(c)===3 && !!a && a.motivo==='frasco recalculado' && a.mudancas[0].de==='1 L/ha','com motivo grava, e a trilha tem motivo e valor antigo');
}

console.log('\n--- Planejamento (sem aprovação, sem aplicação) segue direto ---');
{
  const c=montar({});
  vm.runInContext(`calcCompEditar('T2','c1','valor','1,5');`,c);
  const a=ult(c,'Dose editada no preparo');
  ck(c.__pr===0 && val(c)===1.5,'não pede motivo');
  ck(!!a && a.mudancas[0].de==='1 L/ha' && a.mudancas[0].para==='1,5 L/ha','trilha ainda guarda de → para');
  const n=vm.runInContext(`st.audit.length`,c);
  vm.runInContext(`calcCompEditar('T2','c1','valor','1,5');`,c);
  ck(vm.runInContext(`st.audit.length`,c)===n,'o mesmo valor não gera trilha');
}

console.log('\n--- Estudo finalizado: desenho calado, edição avisa ---');
{
  const c=montar({});
  vm.runInContext(`st.finalizacao={em:new Date().toISOString(),nome:'X'};`,c);
  const els={calcResults:{innerHTML:''},calcLen:{value:'10'},calcWid:{value:'3'},calcPlots:{value:'4'},calcVol:{value:'200'},calcDead:{value:'0'},calcBottles:{value:'1'}};
  const origDoc=c.document;
  c.document=new Proxy({},{get(t,k){ if(k==='getElementById') return id=>els[id]||origDoc.getElementById(id); if(k==='querySelector') return ()=>null; return origDoc[k];}});
  c.__al=[];
  for(let i=0;i<5;i++) vm.runInContext(`_calcFinalizado();`,c);
  vm.runInContext(`_calcAba='__todos'; _calcCompute();`,c);
  ck(c.__al.length===0,'redesenhar a calculadora de um estudo finalizado não abre alert');
  ck(vm.runInContext(`_calcFinalizado()`,c)===true,'_calcFinalizado continua dizendo que está finalizado');
  vm.runInContext(`calcCompEditar('T2','c1','valor','9');`,c);
  ck(c.__al.length===1 && /finalizado/i.test(c.__al[0]) && val(c)===1,'editar avisa uma vez e não muda a dose');
}

console.log('');
if(f){ console.log('FALHA: '+f+' de '+(f+p)+' checagens'); process.exit(1); }
console.log('todas as '+p+' checagens passaram');
