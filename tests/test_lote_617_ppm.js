/* Escada de doses em estudo de laboratório em ppm (papel 6, F1, 26/12).
 * A escada gravava o componente em ppm, mas a receita mostrava "L/ha" escolhido,
 * porque a lista de unidades só tinha as de campo; qualquer edição na linha
 * trocava a unidade. Os textos da escada também só falavam de L/ha (F2).
 * Rodar: node tests/test_lote_617_ppm.js  (precisa de jsdom; sem ele, PULADO)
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

w.eval(`ITENS={IA:{id:'IA',nome:'Fungicida DEMO A',tipo:'fungicida'}};
  workingStudy={id:'S6',codigo:'TESTE-617',doseModo:'ppm',numRepeticoes:4,tratamentos:[]};`);
const r=w.tratEscadaCriar(w.eval('workingStudy'),'IA',100,'ppm',[0.25,0.5,1,2,4],{comTestemunha:true});
ok(!r.erro&&r.criados.length===6,'escada cria testemunha + 5 doses');
const t2=w.eval('workingStudy.tratamentos[1]');
const c2=(t2.componentes||[])[0]||{};
ok(c2.unidade==='ppm'&&Number(c2.valor)===25,'componente gravado 25 ppm ('+c2.valor+' '+c2.unidade+')');
const opts=w._seCompUnidadeOptions(c2.unidade);
ok(/<option value="ppm" selected>/.test(opts),'a receita mostra ppm escolhido');
ok(!/L\/ha/.test(opts)&&/mg\/L/.test(opts),'no modo ppm a lista é de concentração (ppm, mg/L…), sem L/ha');
ok(w._seCompUnidadeNormalizar('mg/L')==='mg/L'&&w._seCompUnidadeNormalizar('ppm')==='ppm','ppm e mg/L são unidades reconhecidas na receita');
ok(w._seCompUnidadePadrao('IA')==='ppm','componente novo nasce em ppm');
{ const rr=w._seReceitaDoTexto({produto:'IA',dose:'25 ppm'},w.eval('workingStudy')); ok(rr&&rr.erro&&/ppm/.test(rr.erro),'texto em ppm não vira receita por área: '+(rr&&rr.erro)); }
w.eval("workingStudy.doseModo='campo'");
const of=w._seCompUnidadeOptions('ppm');
ok(/<option value="ppm" selected>/.test(of)&&/L\/ha/.test(of),'estudo de campo com unidade ppm gravada: a lista mantém ppm');
ok(/<option value="L\/ha" selected>/.test(w._seCompUnidadeOptions('L/ha')),'campo continua com L/ha');

console.log('\n[conta de laboratório] dose fora de ppm não vira ppm calada');
const stL={id:'SL',codigo:'TESTE-617',doseModo:'ppm',numRepeticoes:4,tratamentos:[{id:'T1',produto:'Testemunha',dose:'0 ppm',testemunha:true},{id:'T2',produto:'A',dose:'25 ppm'},{id:'T3',produto:'A',dose:'25 L/ha'}]};
const mem=w.calcMemoriaLab(stL,{doseModo:'ppm',volumeMl:'100',fonteTipo:'gL',fonteValor:'250',pureza:'100',densidade:'1'});
const m2=(mem.tratamentos||[]).find(x=>x.id==='T2')||{}, m3=(mem.tratamentos||[]).find(x=>x.id==='T3')||{};
ok(m2.liberado===true&&Number(m2.alvoPpm)===25,'25 ppm calculado como 25 ppm ('+(m2.erro||m2.alvoPpm)+')');
ok(m3.liberado===false&&/não está em ppm/.test(m3.erro||''),'"25 L/ha" num estudo em ppm é recusado: '+(m3.erro||''));

console.log('\n[A1] × do cadastro pergunta se algo mudou');
let perg=0; w.confirm=()=>{perg++;return false;};
w.eval(`data=data||{};data.Q9={estudos:[],cultura:'soja'};QLOCAL=QLOCAL||{};QLOCAL.Q9='l';LOCAIS=LOCAIS||{};LOCAIS.l=LOCAIS.l||{nome:'Agracta Vitrine'};QNOME=QNOME||{};QNOME.Q9='Q9';`);
w.openNewStudy('Q9');
ok(w.seFecharPerguntando()===true&&perg===0,'sem mudança: fecha sem perguntar');
w.openNewStudy('Q9');
const cod=w.document.getElementById('seCodigo')||w.document.querySelector('#sePnl input');
cod.value='TESTE-A1-'+Date.now();
ok(w.seFecharPerguntando()===false&&perg===1&&w.document.getElementById('seOvl').classList.contains('open'),'digitou algo: pergunta, e Cancelar mantém o cadastro aberto');
w.confirm=()=>{perg++;return true;};
ok(w.seFecharPerguntando()===true&&!w.document.getElementById('seOvl').classList.contains('open'),'OK: fecha');
w.confirm=()=>true;

ok(!erros.length,'nenhum erro de execução no app ('+erros.length+')'+(erros.length?': '+erros[0]:''));
console.log('\nLote 6.1.7 ppm: '+n+' verificações, '+falhas+' falhas.');
process.exit(falhas?1:0);
