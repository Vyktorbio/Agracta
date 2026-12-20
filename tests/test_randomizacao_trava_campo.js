/* A JANELA DO SORTEIO NÃO MUDA A ORDEM DE UM CAMPO JÁ INSTALADO.
 *
 * O QUE ESTE TESTE PROTEGE
 *
 * O interruptor da randomização já recusava ligar/desligar depois da primeira
 * aplicação ou leitura ("A ordem das parcelas já está no campo"). A janela do
 * sorteio, ao lado, trocava a ordem do mesmo jeito por três botões — Salvar
 * ordem, Usar salva e Gerar automática — sem motivo, sem trilha, e até com o
 * estudo finalizado. E só de ABRIR a janela o estudo vivo ganhava
 * randomizado=true, que a próxima gravação levava para o banco.
 *
 *  1. Com aplicação/leitura registrada, nenhum dos três botões muda a ordem.
 *  2. Estudo finalizado também não (porta _bloqueadoPorFinalizacao).
 *  3. Antes do campo, muda com motivo e a trilha guarda de → para.
 *  4. Abrir a janela não liga a randomização nem grava sorteio no estudo.
 *
 * Rodar: node tests/test_randomizacao_trava_campo.js
 */
process.chdir(require('path').join(__dirname,'..'));
const vm=require('vm');
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }

function montar(estudo){
  const c=require('./state-harness.cjs').createContext();
  const els={rzText:{value:''},rzErr:{textContent:'',style:{}},rzModal:{style:{},innerHTML:''},rzLibSelect:{value:''}};
  const origDoc=c.document;
  c.document=new Proxy({},{get(t,k){ if(k==='getElementById') return id=>els[id]||null; if(k==='createElement') return ()=>({style:{}}); if(k==='body') return {appendChild(){}}; return origDoc[k];}});
  c.openStudyDetail=function(){};
  c.__al=[]; c.alert=m=>c.__al.push(String(m)); c.__pr=0; c.prompt=()=>{ c.__pr++; return c.__resp; };
  c.__resp='ajuste do planejamento';
  c.__estudo=estudo;
  vm.runInContext(`var st=normalizeStudy(__estudo); data={Q1:{estudos:[st]}};`,c);
  return {c,els};
}
const trats=[{id:'T1',produto:'A',testemunha:true},{id:'T2',produto:'B',dose:'1 L/ha'},{id:'T3',produto:'C',dose:'2 L/ha'}];

console.log('\n--- Com aplicação registrada a ordem não muda ---');
{
  const {c,els}=montar({id:'E1',codigo:'E1',randomizado:true,tratamentos:trats,numRepeticoes:2,aplicacoes:[{id:'ap1',data:'2026-12-09'}],avaliacoes:[]});
  vm.runInContext(`ensureStudyRandomizacao(st); var antes=JSON.stringify(st.randomizacao);`,c);
  vm.runInContext(`openRandomizacaoModal('Q1','E1');`,c); els.rzText.value='T3 T2 T1\nT1 T3 T2';
  vm.runInContext(`saveRandomizacaoModal();`,c);
  ck(vm.runInContext(`JSON.stringify(st.randomizacao)===antes`,c),'Salvar ordem: ordem de antes mantida');
  ck(c.__al.some(m=>/já está no campo/.test(m)),'Salvar ordem: avisa que a ordem já está no campo');
  vm.runInContext(`openRandomizacaoModal('Q1','E1'); resetRandomizacaoAuto();`,c);
  ck(vm.runInContext(`JSON.stringify(st.randomizacao)===antes`,c),'Gerar automática: ordem de antes mantida');
  vm.runInContext(`RZLIB=[{id:'rzX',nome:'Outra',key:_studyProtocolKey(st),texto:'T3 T2 T1\\nT1 T3 T2'}];`,c);
  els.rzLibSelect.value='rzX';
  vm.runInContext(`openRandomizacaoModal('Q1','E1'); applyRandomizacaoLibrary();`,c);
  ck(vm.runInContext(`JSON.stringify(st.randomizacao)===antes`,c),'Usar salva: ordem de antes mantida');
  ck(c.__pr===0,'nenhum motivo é pedido: a mudança é recusada antes');
}

console.log('\n--- Leitura registrada também trava ---');
{
  const {c,els}=montar({id:'E2',codigo:'E2',randomizado:true,tratamentos:trats,numRepeticoes:2,aplicacoes:[],avaliacoes:[{id:'av1',data:'2026-12-16',variaveis:['Sev'],notas:{'T1R1':{Sev:10}}}]});
  vm.runInContext(`ensureStudyRandomizacao(st); var antes=JSON.stringify(st.randomizacao); openRandomizacaoModal('Q1','E2');`,c);
  els.rzText.value='T3 T2 T1\nT1 T3 T2';
  vm.runInContext(`saveRandomizacaoModal();`,c);
  ck(vm.runInContext(`JSON.stringify(st.randomizacao)===antes`,c),'com nota lançada, Salvar ordem não muda nada');
}

console.log('\n--- Estudo finalizado não muda ---');
{
  const {c,els}=montar({id:'E3',codigo:'E3',randomizado:true,tratamentos:trats,numRepeticoes:2,aplicacoes:[],avaliacoes:[]});
  vm.runInContext(`ensureStudyRandomizacao(st); st.finalizacao={em:new Date().toISOString(),nome:'X'}; var antes=JSON.stringify(st.randomizacao); openRandomizacaoModal('Q1','E3');`,c);
  els.rzText.value='T3 T2 T1\nT1 T3 T2';
  vm.runInContext(`saveRandomizacaoModal();`,c);
  ck(vm.runInContext(`JSON.stringify(st.randomizacao)===antes`,c),'finalizado: Salvar ordem não muda nada');
  ck(c.__al.some(m=>/finalizado/i.test(m)),'finalizado: avisa que está somente-leitura');
}

console.log('\n--- Antes do campo: muda com motivo e trilha ---');
{
  const {c,els}=montar({id:'E4',codigo:'E4',randomizado:true,tratamentos:trats,numRepeticoes:2,aplicacoes:[],avaliacoes:[]});
  vm.runInContext(`ensureStudyRandomizacao(st); openRandomizacaoModal('Q1','E4');`,c);
  els.rzText.value='T3 T2 T1\nT1 T3 T2';
  c.__resp=null;
  vm.runInContext(`saveRandomizacaoModal();`,c);
  ck(vm.runInContext(`!st.randomizacao.manual`,c),'cancelar o motivo não muda a ordem');
  c.__resp='ajuste do planejamento';
  vm.runInContext(`saveRandomizacaoModal();`,c);
  ck(vm.runInContext(`randomizacaoToText(st)`,c)==='T3 T2 T1\nT1 T3 T2','com motivo a ordem nova vale');
  const a=vm.runInContext(`(st.audit||[]).filter(function(x){return x.action==='Randomização';}).pop()||null`,c);
  ck(!!a && a.motivo==='ajuste do planejamento','trilha registra o motivo');
  ck(!!a && a.mudancas && a.mudancas.some(m=>m.campo==='Ordem das parcelas' && m.de!==m.para && m.para==='T3 T2 T1\nT1 T3 T2'),'trilha guarda a ordem de antes e a nova');
  const n=vm.runInContext(`st.audit.length`,c), pr=c.__pr;
  vm.runInContext(`openRandomizacaoModal('Q1','E4');`,c); els.rzText.value='T3 T2 T1\nT1 T3 T2';
  vm.runInContext(`saveRandomizacaoModal();`,c);
  ck(vm.runInContext(`st.audit.length`,c)===n && c.__pr===pr,'salvar a mesma ordem não pede motivo nem suja a trilha');
}

console.log('\n--- Abrir a janela é só olhar ---');
{
  const {c}=montar({id:'E5',codigo:'E5',randomizado:false,tratamentos:trats,numRepeticoes:2,aplicacoes:[],avaliacoes:[]});
  vm.runInContext(`openRandomizacaoModal('Q1','E5');`,c);
  ck(vm.runInContext(`st.randomizado===false`,c),'abrir não liga a randomização do estudo');
  ck(vm.runInContext(`!st.randomizacao`,c),'abrir não grava sorteio no estudo');
  ck(vm.runInContext(`closeRandomizacaoModal(); _rzCtx===null`,c),'fechar sem salvar não deixa rastro');
}

console.log('');
if(f){ console.log('FALHA: '+f+' de '+(f+p)+' checagens'); process.exit(1); }
console.log('todas as '+p+' checagens passaram');
