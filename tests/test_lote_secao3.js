/* Seção 3 da lista dos testes de uso (26/12).
 * Rodar: node tests/test_lote_secao3.js  (precisa de jsdom; sem ele, PULADO)
 */
'use strict';
const fs=require('fs'),path=require('path');
let jsdom;try{jsdom=require('jsdom');}catch(e){console.log('PULADO: jsdom não está instalado.');process.exit(0);}
let n=0,falhas=0;const ok=(c,m)=>{n++;if(c)console.log('  ok    '+m);else{falhas++;console.log('  FALHA '+m);}};
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const erros=[];const vc=new jsdom.VirtualConsole();vc.on('jsdomError',e=>erros.push(e.message));
const dom=new jsdom.JSDOM(html,{runScripts:'outside-only',virtualConsole:vc,url:'https://agracta.test/'});
const w=dom.window,store={};
Object.defineProperty(w,'localStorage',{value:{getItem:k=>store[k]==null?null:store[k],setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];},clear(){}},configurable:true});
w.alert=()=>{};w.confirm=()=>true;w.prompt=()=>null;w.navigator.geolocation={watchPosition(){},getCurrentPosition(){}};
const re=/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;let m;
while((m=re.exec(html))){const rel=m[1].split('?')[0];if(/^https?:/.test(rel))continue;const abs=path.join(__dirname,'..',rel);if(!fs.existsSync(abs))continue;
  try{w.eval(fs.readFileSync(abs,'utf8'));}catch(e){console.error(rel,e.message);process.exit(1);} if(/leaflet\.js$/.test(rel))w.LF=w.L;}
const PV=w.ProtocoloVivoCore;

console.log('\n[A12] "Equivalente" segue a dose digitada');
w.eval(`workingStudy={tratamentos:[{id:'T1',produto:'X',dose:'1 L/ha'}]};`);
w.tratEquivalenteIA=(t)=>({dose:t.dose}); w.tratEquivalenteIATexto=(ia)=>'eq de '+ia.dose;
const box=w.document.createElement('div'); box.innerHTML='<div class="se-trat"><input data-f="dose" value="1 L/ha"><div class="e-hint se-eq-ia" data-eq-i="0">velho</div></div>'; w.document.body.appendChild(box);
const inp=box.querySelector('input'); inp.value='2 L/ha'; w.seEqIAAtualiza(inp,0);
ok(/eq de 2 L\/ha/.test(box.querySelector('.se-eq-ia').textContent),'mostra o equivalente da dose nova: '+box.querySelector('.se-eq-ia').textContent);
box.remove();

console.log('\n[B11] equipamento Pendente pede confirmação');
w.eval(`QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};
  data={Q1:{estudos:[{id:'S1',codigo:'TESTE-EQ',numRepeticoes:2,tratamentos:[{id:'T1'}],aplicacoes:[{id:'ap1',data:'2026-12-01'}],avaliacoes:[],audit:[]}]}};
  curV='Q1';curSid='S1';editingAplId='ap1';`);
w.equipEstadoEscolhido=()=>({geral:'nao_apto',rotulo:'Pendente',motivos:['calibração vencida'],nome:'Costal 1'});
let perg=''; w.confirm=t=>{perg=t;return false;};
const audAntes=w.eval('data.Q1.estudos[0].audit.length');
try{ w.saveAplicacao(); }catch(e){ erros.push('saveAplicacao: '+e.message); }
ok(/Costal 1: Pendente \(calibração vencida\)/.test(perg)&&w.eval('data.Q1.estudos[0].audit.length')===audAntes,'pergunta e, com Não, não grava: '+perg.slice(0,80));
w.confirm=()=>true;

console.log('\n[F17] assinar sem aplicação registrada pergunta');
w.eval(`data.Q1.estudos[0].aplicacoes=[]; data.Q1.estudos[0].avaliacoes=[{id:'a1',data:'2026-12-10',tipo:'Eficácia',variaveis:['Sev'],notas:{T1R1:{Sev:'4'},T1R2:{Sev:'5'}}}];`);
w._avPendentesAssinatura=()=>[]; let ab=0; w.openRubrica=()=>{ab++;};
let pq=''; w.confirm=t=>{pq=t;return false;};
w.assinarAvaliacao('Q1','S1','a1');
ok(/não tem aplicação registrada/.test(pq)&&ab===0,'pergunta antes de assinar e, com Não, não abre a assinatura');
w.eval("data.Q1.estudos[0].aplicacoes=[{id:'ap1',data:'2026-12-01'}];"); pq='';
w.assinarAvaliacao('Q1','S1','a1');
ok(pq===''&&ab===1,'com aplicação registrada: não pergunta');
w.confirm=()=>true;

console.log('\n[E11] integridade compara parcelas perdidas com a trilha');
w.eval(`data.Q1.estudos[0].parcelasPerdidas=[{key:'T1R2',parcela:'102',desde:'2026-12-05',motivo:'trator'}];
  data.Q1.estudos[0].audit=[{action:'parcela_perdida',details:'Parcela 102 (T1 rep 2) perdida desde 05/12/2026: trator'}];`);
w.ensureLocais=()=>{};
const msg=()=>w.integridadeScan().map(x=>x.msg).join(' | ');
ok(!/perda/.test(msg()),'perda com a sua linha: nada a apontar');
w.eval("data.Q1.estudos[0].audit=[];");
ok(/a trilha não tem a linha dessa perda/.test(msg()),'perda sem linha: aponta');
w.eval("data.Q1.estudos[0].parcelasPerdidas=[]; data.Q1.estudos[0].audit=[{action:'parcela_perdida',details:'Parcela 102 (T1 rep 2) perdida desde 05/12/2026: trator'}];");
ok(/perda de parcela que não está no estudo/.test(msg()),'linha sem perda: aponta');

ok(!erros.length,'nenhum erro de execução no app ('+erros.length+')'+(erros.length?': '+erros[0]:''));
console.log('\nLote seção 3: '+n+' verificações, '+falhas+' falhas.');
process.exit(falhas?1:0);
