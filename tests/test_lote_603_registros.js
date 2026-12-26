/* Lote 6.0.3 — registros e contas da aplicação no app (testadores 26/12, papéis 2 e 4).
 * D2: nome digitado igual ao de um produto do cadastro, com "+", virava
 *     mistura de dois produtos e o tratamento saía "Não liberado".
 * Rodar: node tests/test_lote_603_registros.js  (precisa de jsdom; sem ele, PULADO)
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

console.log('\n[D2] nome igual ao de um produto do cadastro');
const NOME='Azoxistrobina + Ciproconazol SC Albaugh 02';
w.eval(`ITENS={IREF:{id:'IREF',nome:${JSON.stringify(NOME)},ativos:'Azoxistrobina 200 g/L + Ciproconazol 80 g/L'}};`);
const st={id:'S',codigo:'TESTE-603',numRepeticoes:4,doseUnidade:'mL/ha',protocolo:{tamanhoParcela:'5 x 3',volumeCalda:'200'},
  tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T5',produto:NOME,dose:'300 mL/ha'},{id:'T6',produto:'Texto Livre + Outro',dose:'300 mL/ha'}]};
const cfg=w.calcConfigDoEstudo(st,'Q1');
const mem=w.calcMemoria(st,cfg);
const t5=(mem.tratamentos||[]).find(t=>t.id==='T5')||{};
ok(t5.liberado===true,'T5 liberado (veio '+t5.liberado+(t5.avisos&&t5.avisos.length?': '+t5.avisos.join('; '):'')+')');
ok((t5.componentes||[]).length===1&&t5.componentes[0].nome===NOME,'um componente com o nome inteiro');
ok(t5.componentes&&Math.abs(t5.componentes[0].total-1.8)<1e-6,'1,8 mL para 4 parcelas 5x3 m a 300 mL/ha');
const t6=(mem.tratamentos||[]).find(t=>t.id==='T6')||{};
ok(t6.liberado===false,'texto livre com "+" que não é produto do cadastro continua recusado, sem adivinhar');

console.log('\n[B2] seletor da memória de cálculo não troca de aplicação sozinho');
w.eval(`_b2st={id:'S2',codigo:'TESTE-603',numRepeticoes:4,protocolo:{tamanhoParcela:'5 x 3',volumeCalda:'200'},doseUnidade:'mL/ha',
  tratamentos:[{id:'T1',produto:'Produto A',dose:'100 mL/ha'}],aplicacoes:[{id:'ap1',data:'2026-12-01'},{id:'ap2',data:'2026-12-15'}],audit:[]};
  _calcStudy=function(){return _b2st;};`);
const box=w.document.createElement('div');box.id='calcMemBox';w.document.body.appendChild(box);
w._calcMemSync();
let sel=w.document.getElementById('calcMemAlvo');
ok(sel&&sel.value==='ap2','abre na aplicação mais recente (ap2)');
sel.value='ap1';sel.dispatchEvent(new w.Event('change'));w.eval('_calcMemAlvoSel=document.getElementById("calcMemAlvo").value');
w._calcMemSync();w._calcMemSync();
sel=w.document.getElementById('calcMemAlvo');
ok(sel.value==='ap1','depois de refazer o bloco (cada tecla), continua em ap1');
w.calcGravarMemoria();
const b2=w.eval('_b2st');
ok(!!b2.aplicacoes[0].memoriaCalculo&&!b2.aplicacoes[1].memoriaCalculo,'o cálculo foi gravado em ap1, não em ap2');
const tb2=(w.document.getElementById('stxToast')||{}).textContent||'';
ok(/01\/12\/2026/.test(tb2),'o aviso diz a data da aplicação: "'+tb2+'"');

console.log('\n[B1] fechar aplicação nova com ▶ Iniciar marcado pergunta antes');
let perguntas=[];w.confirm=(t)=>{perguntas.push(t);return false;};
w.eval(`curV='Q1';curSid='S2';data={Q1:{estudos:[_b2st]}};editingAplId='__new__';draftAp={id:'apN',data:'2026-12-26',inicio:{ts:1,data:'2026-12-26',hora:'08:10',clima:{temp:25}}};`);
w.document.getElementById('eeOvl').classList.add('open');
w.closeEventEdit();
ok(perguntas.length===1&&/08:10/.test(perguntas[0]),'pergunta, com a hora do início: "'+(perguntas[0]||'').split('\n')[0]+'"');
ok(w.eval('draftAp&&draftAp.inicio&&draftAp.inicio.hora')==='08:10'&&w.document.getElementById('eeOvl').classList.contains('open'),'Cancelar: o registro e o editor continuam');
w.confirm=(t)=>{perguntas.push(t);return true;};
w.closeEventEdit();
ok(w.eval('draftAp')===null&&!w.document.getElementById('eeOvl').classList.contains('open'),'OK: descarta e fecha');
perguntas=[];w.eval(`editingAplId='__new__';draftAp={id:'apM',data:'2026-12-26'};`);w.closeEventEdit();
ok(perguntas.length===0,'aplicação nova sem ▶ fecha sem perguntar');
w.confirm=()=>true;

console.log('\n[B3] clima digitado fora do possível não grava');
const cond=w.document.createElement('div');w.document.body.appendChild(cond);
cond.innerHTML='<input id="aeCond_temp" value="80"><input id="aeCond_umidade" value="150"><input id="aeCond_vento" value="8-10">';
let pr=w._aplCondProblemas();
ok(pr.length===3,'80 °C, UR 150 e vento "8-10" recusados ('+pr.length+'): '+pr.join(' | '));
w.document.getElementById('aeCond_temp').value='26,5';w.document.getElementById('aeCond_umidade').value='70';w.document.getElementById('aeCond_vento').value='-5';
pr=w._aplCondProblemas();
ok(pr.length===1&&/Vento/.test(pr[0]),'vento -5 recusado, 26,5 °C e 70% passam');
w.document.getElementById('aeCond_vento').value='5';
ok(w._aplCondProblemas().length===0,'valores normais passam');
cond.remove();

console.log('\n[B4] "Janela Ideal BPL" segue o critério da página do clima');
const chuva={data:'26/12/2026 08:00',clima:{fonte:'openmeteo',temp:24,umidade:96,vento:4,chuva:3.2}};
let hb=w.carimboHtml(chuva,'2026-12-26','08:00');
ok(/Fora da Janela/.test(hb)&&!/Janela Ideal/.test(hb),'chuva 3,2 mm e UR 96%: fora da janela');
ok(/chuva/.test(hb)&&/UR/.test(hb),'diz o porquê (chuva, UR)');
const frio={clima:{fonte:'openmeteo',temp:9,umidade:70,vento:3,chuva:0}};
ok(/Fora da Janela/.test(w.carimboHtml(frio,'2026-12-26','06:00')),'9 °C: fora da janela (mínimo 15 °C)');
const bom={clima:{fonte:'openmeteo',temp:24,umidade:70,vento:4,chuva:0}};
ok(/Janela Ideal BPL/.test(w.carimboHtml(bom,'2026-12-26','08:00')),'24 °C, 70%, 4 km/h, sem chuva: janela ideal');
const ap4={condicoes:{temp:26,umidade:95,vento:5,fonte:{temp:'manual',umidade:'manual',vento:'manual'}}};
hb=w.carimboHtml(bom,'2026-12-26','08:00',ap4);
ok(/Fora da Janela/.test(hb)&&/medição manual/.test(hb),'medição manual (UR 95%) vence o modelo');

ok(!erros.length,'nenhum erro de execução no app ('+erros.length+')'+(erros.length?': '+erros[0]:''));
console.log('\nLote 6.0.3 registros: '+n+' verificações, '+falhas+' falhas.');
process.exit(falhas?1:0);
