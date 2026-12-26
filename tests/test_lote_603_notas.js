/* Lote 6.0.3 — perda de nota (testadores 26/12, papel 3).
 * C3: recarregar com a nota ainda no campo perdia essa nota (só o sair do
 *     campo gravava; pagehide/visibilitychange não liam o campo aberto).
 * C4: valor impossível ("150" num %) apagava a nota boa já salva.
 * Rodar: node tests/test_lote_603_notas.js  (precisa de jsdom; sem ele, PULADO)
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
w.alert=()=>{};w.confirm=()=>true;w.navigator.geolocation={watchPosition(){},getCurrentPosition(){}};
const re=/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;let m;
while((m=re.exec(html))){const rel=m[1].split('?')[0];if(/^https?:/.test(rel))continue;const abs=path.join(__dirname,'..',rel);if(!fs.existsSync(abs))continue;
  try{w.eval(fs.readFileSync(abs,'utf8'));}catch(e){console.error(rel,e.message);process.exit(1);} if(/leaflet\.js$/.test(rel))w.LF=w.L;}

function prepara(){
  w.eval(`data={Q1:{estudos:[{id:'S1',codigo:'TESTE-603',tratamentos:[{id:'T1',produto:'A',dose:'1'},{id:'T2',produto:'B',dose:'2'}],numRepeticoes:2,
    avaliacoes:[{id:'AV1',data:'2026-12-19',variaveis:['Severidade (%)'],tipos:{'Severidade (%)':'pct'},notas:{T2R1:{'Severidade (%)':'20'}}}]}]}};
    QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};curV='Q1';curSid='S1';editingAvId='AV1';
    _avGrid={variaveis:['Severidade (%)'],tipos:{'Severidade (%)':'pct'},meta:{},varcfg:{},bruto:{},
      notas:{T1R1:{'Severidade (%)':''},T2R1:{'Severidade (%)':'20'}}};`);
  let wrap=w.document.getElementById('avGridWrap');
  if(!wrap){wrap=w.document.createElement('div');wrap.id='avGridWrap';w.document.body.appendChild(wrap);}
  wrap.innerHTML='';
  const mk=(t,val)=>{const i=w.document.createElement('input');i.className='av-cell';i.setAttribute('data-t',t);i.setAttribute('data-v','Severidade (%)');i.value=val;
    /* com runScripts 'outside-only' o jsdom não roda onfocus/onblur do HTML: liga aqui o mesmo par */
    i.addEventListener('focus',()=>w._avMarcaAntes(i));i.addEventListener('blur',()=>w.avValidateCell(i));wrap.appendChild(i);return i;};
  return {a:mk('T1R1',''),b:mk('T2R1','20')};
}
const nota=t=>w.eval(`(_avGrid.notas['${t}']||{})['Severidade (%)']`);

console.log('\n[C3] sair da página com a nota ainda no campo');
let c=prepara();
c.a.focus(); c.a.value='18';
ok(w.document.activeElement===c.a,'campo T1R1 em foco com 18 digitado');
w.dispatchEvent(new w.Event('pagehide'));
ok(String(nota('T1R1'))==='18','pagehide grava o 18 que estava no campo aberto');
c=prepara(); c.a.focus(); c.a.value='33';
Object.defineProperty(w.document,'visibilityState',{value:'hidden',configurable:true});
w.document.dispatchEvent(new w.Event('visibilitychange'));
ok(String(nota('T1R1'))==='33','trocar de app (visibilitychange) também grava o campo aberto');
Object.defineProperty(w.document,'visibilityState',{value:'visible',configurable:true});

console.log('\n[C4] valor impossível sobre nota salva');
c=prepara();
c.b.focus(); c.b.value='150'; c.b.blur();
ok(String(nota('T2R1'))==='20','150% recusado: a nota 20 salva continua na grade');
ok(c.b.value==='20','o campo volta a mostrar 20');
const toast=(w.document.getElementById('stxToast')||{}).textContent||'';
ok(/passa de 100%/.test(toast)&&/valor anterior \(20\)/.test(toast),'o aviso diz que ficou o valor anterior: "'+toast+'"');
c=prepara(); c.a.focus(); c.a.value='abc'; c.a.blur();
ok(String(nota('T1R1')||'')===''&&c.a.value==='','campo vazio com texto recusado continua vazio');
c=prepara(); c.b.focus(); c.b.value='25'; c.b.blur();
ok(String(nota('T2R1'))==='25','valor válido continua gravando normalmente (20 → 25)');
c.b.focus(); c.b.value='-3'; c.b.blur();
ok(String(nota('T2R1'))==='25'&&c.b.value==='25','depois de corrigido, um recusado volta ao 25, não ao 20');

ok(!erros.length,'nenhum erro de execução no app ('+erros.length+')'+(erros.length?': '+erros[0]:''));
console.log('\nLote 6.0.3 notas: '+n+' verificações, '+falhas+' falhas.');
process.exit(falhas?1:0);
