/* Trilha e integridade (testes de estatística 26/12, itens 10, 25, 26, 29, 30).
 * Rodar: node tests/test_lote_trilha.js  (precisa de jsdom; sem ele, PULADO)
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
const PV=w.ProtocoloVivoCore;

console.log('\n[10] análise e parcela no protocolo');
const a={estatisticaPlanejada:{posteste:'tukey'},protocolo:{tamanhoParcela:'5 x 3'}}, b={estatisticaPlanejada:{posteste:'scott-knott'},protocolo:{tamanhoParcela:'4 x 3'}};
const dif=PV.diferencas(PV.retrato(a),PV.retrato(b)).map(d=>d.campo);
ok(dif.indexOf('estatisticaPlanejada')>=0&&dif.indexOf('tamanhoParcela')>=0,'teste de médias e parcela entram nas diferenças do protocolo ('+dif.join(', ')+')');
ok(PV.diferencas(PV.retrato({}),PV.retrato({estatisticaPlanejada:{},protocolo:{}})).length===0,'vazio e ausente são iguais');

console.log('\n[10] mudar delineamento com notas lançadas pede motivo e vai à trilha');
let pedidos=[];w._formulario=(o,cb)=>{pedidos.push(o);};
w.eval(`QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};
  data={Q1:{cultura:'soja',estudos:[{id:'S1',codigo:'TESTE-TRILHA',numRepeticoes:2,desenho:'dbc',dataInicio:'2026-12-01',tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'A',dose:'1 L/ha'}],
    aplicacoes:[],avaliacoes:[{id:'a1',data:'2026-12-10',variaveis:['Sev'],notas:{T1R1:{Sev:'40'}}}],audit:[]}]}};
  curV='Q1';curSid='S1';`);
w.openStudyEditV2('Q1','S1');
const _sel=w.document.getElementById('seDesenho'); if(_sel){ if(!Array.from(_sel.options).some(o=>o.value==='dic')){const o=w.document.createElement('option');o.value='dic';_sel.appendChild(o);} _sel.value='dic'; }
w.eval("workingStudy.desenho='dic';");
const _sync=w.syncStudyInputs; if(!_sel) w.syncStudyInputs=function(){};
try{ w.saveStudyV2(); }catch(e){ erros.push('saveStudyV2: '+e.message); }
ok(pedidos.length===1&&/Delineamento: dbc -> dic/.test(pedidos[0].texto||''),'pede motivo, com "Delineamento: dbc -> dic" ('+(pedidos[0]&&pedidos[0].texto||'nada').split('\n')[1]+')');
try{ w.saveStudyV2({exec:'erro de cadastro'}); }catch(e){ erros.push('saveStudyV2(2): '+e.message); }
const au=w.eval('data.Q1.estudos[0].audit').slice(-3).map(x=>x.details+' | '+(x.motivo||'')).join(' / ');
ok(/Delineamento: dbc -> dic/.test(au)&&/erro de cadastro/.test(au),'trilha tem a mudança e o motivo: '+au.slice(0,140));
pedidos=[];w.openStudyEditV2('Q1','S1');
try{ w.saveStudyV2(); }catch(e){ erros.push('saveStudyV2(3): '+e.message); }
ok(pedidos.length===0,'abrir e salvar sem mudar nada não pede motivo ('+(pedidos[0]&&pedidos[0].texto||'')+')');

w.syncStudyInputs=_sync;

ok(!erros.length,'nenhum erro de execução no app ('+erros.length+')'+(erros.length?': '+erros[0]:''));
console.log('\nLote trilha: '+n+' verificações, '+falhas+' falhas.');
process.exit(falhas?1:0);
