/* Casos que apagavam ou trocavam dado (revisão do código 26/12): nota de 3
 * casas, duas avaliações no mesmo dia, CSV do Excel em português; e a janela do
 * protocolo na régua e no selo da aplicação.
 * Rodar: node tests/test_lote_apaga_dado.js  (precisa de jsdom; sem ele, PULADO)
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
const avisos=[]; w._stxToast=t=>avisos.push(t); w._avAviso=t=>avisos.push(t);

console.log('\n[1] nota com 3 casas');
const L=(v,i,a)=>JSON.stringify(w._avLerDigitado(v,i,a));
ok(L('3,456',false)==='{"n":3.456}','"3,456" digitado é 3,456');
ok(/ambíguo/.test(L('3.456',false)),'"3.456" digitado continua ambíguo');
ok(L('3.456',false,['3.456'])==='{"n":3.456}','"3.456" já gravado relê como 3,456');
ok(L('1.200',true)==='{"n":1200}','contagem "1.200" segue 1200');
w.eval(`_avGrid={notas:{T1R1:{Sev:'3.456'},T1R2:{Sev:'3.175'}},tipos:{},variaveis:['Sev'],bruto:{}};`);
const wrap=w.document.createElement('div'); wrap.id='avGridWrap';
wrap.innerHTML='<input class="av-cell" data-t="T1R1" data-v="Sev" value="3.456"><input class="av-cell" data-t="T1R2" data-v="Sev" value="3.175"><input class="av-cell" data-t="T2R1" data-v="Sev" value="abc">';
w.eval(`_avGrid.notas.T2R1={Sev:'12'};`);
w.document.body.appendChild(wrap);
w._avSyncInputs();
const g=w.eval('JSON.stringify(_avGrid.notas)');
ok(/"T1R1":\{"Sev":"3.456"\}/.test(g)&&/"T1R2":\{"Sev":"3.175"\}/.test(g),'abrir e salvar sem mexer mantém 3,456 e a média 3,175: '+g);
ok(/"T2R1":\{"Sev":"12"\}/.test(g)&&wrap.children[2].value==='12','valor inválido digitado sobre nota salva: fica a nota anterior');
ok(avisos.some(a=>/Ficou o valor anterior/.test(a)),'o aviso diz que ficou o anterior');
const c=w.document.createElement('input'); c.className='av-cell'; c.setAttribute('data-t','T3R1'); c.setAttribute('data-v','Sev'); c.value='0,125'; wrap.appendChild(c);
w._avPersistNow=()=>w._avSyncInputs();
w.avValidateCell(c);
ok(w.eval('_avGrid.notas.T3R1&&_avGrid.notas.T3R1.Sev')==='0.125'&&c.value==='0.125','digitar 0,125 grava 0,125 (antes ficava vazio)');
wrap.remove();

console.log('\n[2] duas avaliações no mesmo dia');
const nota=v=>({T1R1:{Sev:v}});
let s={avaliacoes:[{id:'a1',data:'2026-12-10',variaveis:['Sev'],notas:nota('10')},{id:'a2',data:'2026-12-10',variaveis:['Sev'],notas:nota('30')}]};
w._dedupeAvaliacoes(s);
ok(s.avaliacoes.length===2,'notas diferentes: ficam as duas');
s={avaliacoes:[{id:'a1',data:'2026-12-10',variaveis:['Sev'],notas:nota('10'),carimbo:{rubrica:{hash:'x'}}},{id:'a2',data:'2026-12-10',variaveis:['Sev'],notas:{T1R2:{Sev:'5'}}}]};
w._dedupeAvaliacoes(s);
ok(s.avaliacoes.length===2&&!s.avaliacoes[0].notas.T1R2,'uma assinada: ficam as duas e a assinada não muda');
s={avaliacoes:[{id:'a1',data:'2026-12-10',variaveis:['Sev'],notas:nota('10')},{id:'a2',data:'2026-12-10',variaveis:['Sev'],notas:{T1R1:{Sev:'10'},T1R2:{Sev:'5'}}}]};
w._dedupeAvaliacoes(s);
ok(s.avaliacoes.length===1&&s.avaliacoes[0].notas.T1R2.Sev==='5','cópia do mesmo aparelho sem conflito: continua fundindo');

console.log('\n[3] CSV do Excel em português');
if(!w.XLSX) w.eval(fs.readFileSync(path.join(__dirname,'..','vendor','xlsx.full.min.js'),'utf8'));
let aoa=null; const _al=[]; w.alert=t=>_al.push(t); w._impRun=x=>{aoa=x;};
const txt='Início;05/12/2026\nDose;0,5\nNota;80,5;21,25\n';
w.TextDecoder=TextDecoder; const u8=new TextEncoder().encode(txt);
const FR=function(){}; FR.prototype.readAsArrayBuffer=function(){ this.onload({target:{result:u8.buffer}}); }; w.FileReader=FR;
w._impLerArquivo({name:'modelo.csv'});
const s3=JSON.stringify(aoa);
w.alert=()=>{};
ok(/"05\/12\/2026"/.test(s3)&&/"0,5"/.test(s3)&&/"80,5","21,25"/.test(s3),'data e decimais chegam como digitados: '+s3+(_al.length?' '+_al[0]:''));

console.log('\n[4] texto da janela');
const J=w.JanelaCore.verificar({urMin:55,urMax:95,tempMin:10,tempMax:30},{temp:null,ur:null});
ok(J.lacunas.some(l=>/A temperatura não foi registrada/.test(l.texto))&&J.lacunas.some(l=>/A umidade relativa não foi registrada/.test(l.texto)),'"A temperatura não foi registrada"');

console.log('\n[5] janela do protocolo na régua e no selo');
const st={id:'S1',janela:{urMin:55,urMax:95}};
const Lim=w._aplLimitesEstudo(st);
ok(Lim.urMin===55&&Lim.urMax===95&&Lim.protocolo,'limites do estudo: UR 55 a 95%');
w.eval('_janelaCtx={study:'+JSON.stringify(st)+'}');
ok(w._aplLimites('umidade').tx==='55 a 95 %','régua mostra 55 a 95 %');
const jn=w._carimboJanela({temp:22,umidade:93,vento:3,chuva:0},{},st);
ok(jn&&jn.ok,'UR 93% dentro da janela do protocolo: selo ideal');
const jn2=w._carimboJanela({temp:22,umidade:93,vento:3,chuva:0},{},{});
ok(jn2&&!jn2.ok,'sem janela no protocolo: limite geral (93% fora)');

ok(!erros.length,'nenhum erro de execução no app ('+erros.length+')'+(erros.length?': '+erros[0]:''));
console.log('\nLote apaga dado: '+n+' verificações, '+falhas+' falhas.');
process.exit(falhas?1:0);
