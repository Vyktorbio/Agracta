/* Escolhas do Victor de 27/12: DAA no relatório, motivo do registro tardio da
 * avaliação, nome T3d da parcela, código cego nas exportações e % de controle.
 * Rodar: node tests/test_escolhas_victor.js  (precisa de jsdom; sem ele, PULADO) */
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

console.log('\n[1] DAA no relatório');
const R=w.RelatorioCore||require('../vendor/relatorio-core.js');
const stR={aplicacoes:[{id:'p1',data:'2026-12-01'},{id:'p2',data:'2026-12-08'}],avaliacoes:[{id:'a1',data:'2026-12-15',momento:{valor:7,unidade:'DAT'}}]};
const txtR=JSON.stringify(R.avRotulo?R.avRotulo(stR,'a1'):'');
ok(/7 DAA \(APL 2\)/.test(txtR),'"7 DAA (APL 2)": '+txtR);
stR.finalizacao={em:'2026-12-20'};
ok(/7 DAT/.test(JSON.stringify(R.avRotulo(stR,'a1'))),'estudo finalizado continua "7 DAT"');

console.log('\n[3] nome da parcela');
ok(w._parcelaNome({tratId:'T3',rep:4,campo:'3D'})==='T3d (3D)'&&w._parcelaNome({tratId:'T3',rep:4,parcela:'104'})==='T3d (104)'&&w._parcelaNome({tratId:'T3',rep:4})==='T3d','"T3d (3D)", "T3d (104)" e "T3d"');

console.log('\n[6] código cego na exportação');
w.eval(`ITENS={i1:{id:'i1',nome:'Fungicida X',codigoCego:'CEGO-7',ativos:'azoxistrobina'},i2:{id:'i2',nome:'Adjuvante Y'}};`);
const sx={tratamentos:[]}, t1={id:'T2',produto:'Fungicida X',itemId:'i1',ingredienteAtivo:'azoxistrobina',concentracao:'250'};
const e1=w.tratExportado(sx,t1);
ok(e1.nome==='CEGO-7'&&e1.ia==='—'&&e1.concentracao==='','item cego: código, sem ativo nem concentração');
const t2={id:'T3',produto:'Fungicida X + Adjuvante Y',componentes:[{itemId:'i1',nome:'Fungicida X'},{itemId:'i2',nome:'Adjuvante Y'}]};
ok(w.tratExportado(sx,t2).nome==='CEGO-7 + Adjuvante Y','mistura: só o componente cego vira código');
ok(w.tratExportado({finalizacao:{em:'x'}},t1).nome==='Fungicida X','estudo finalizado sai como foi entregue');

console.log('\n[7] eficácia com testemunha nasce com % de controle');
w.studyTestemunha=s=>s&&s.testemunha||'';
const cf=w._paCfgNova({tipoEstudo:'Eficácia',testemunha:'T1'},'pct');
ok(cf.calculoControle==='auto'&&cf.referencia==='T1','Eficácia com testemunha: % de controle contra T1');
ok(w._paCfgNova({tipoEstudo:'Eficácia',testemunha:'T1'},'escala').calculoControle==='nenhum','escala em notas: sem % de controle');
ok(w._paCfgNova({tipoEstudo:'Seletividade',testemunha:'T1'},'pct').calculoControle==='nenhum','outro tipo de estudo: como antes');

console.log('\n[2] avaliação lançada 2 dias depois pede motivo');
w.eval(`QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};
  data={Q1:{estudos:[{id:'S1',codigo:'TESTE-TARDIO',numRepeticoes:2,tratamentos:[{id:'T1'},{id:'T2'}],aplicacoes:[{id:'ap1',data:'2026-12-01'}],avaliacoes:[{id:'a1',data:'2026-12-10',variaveis:['Sev'],notas:{T1R1:{Sev:'5'}}}],audit:[]}]}};
  curV='Q1';curSid='S1';editingAvId='a1';`);
const vd=w.document.createElement('input'); vd.id='vData'; vd.value='2026-12-10'; w.document.body.appendChild(vd);
w.todayISO=()=>'2026-12-14'; w._avBaseDe=()=>({avid:'a1',notas:{},nova:false}); w.eval('_avGrid=data.Q1.estudos[0].avaliacoes[0];');
let form=null; w._formulario=(o,fn)=>{form=o;};
try{ w.saveAvaliacao(); }catch(e){ erros.push('saveAvaliacao: '+e.message); }
ok(form&&/Registro tardio/.test(form.titulo)&&/4 dias/.test(form.sub),'pede o motivo: '+(form&&form.sub));

ok(!erros.length,'nenhum erro de execução no app ('+erros.length+')'+(erros.length?': '+erros[0]:''));
console.log('\nEscolhas do Victor: '+n+' verificações, '+falhas+' falhas.');
process.exit(falhas?1:0);
