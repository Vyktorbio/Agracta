/* Defeitos da rodada de confirmação na 6.4.8 (27/12): registro tardio ao fechar
 * sem Salvar, ordem das avaliações e "(ajustada)" no relatório, nome da parcela,
 * resumo de Estudos e cartões do dossiê.
 * Rodar: node tests/test_rodada_650.js  (precisa de jsdom; sem ele, PULADO) */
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

w.todayISO=()=>'2026-12-27';
console.log('\n[N1] registro tardio também ao fechar sem Salvar');
const lei={T1R1:{Sev:'55'}};
ok(w._avTardioPendente({nova:true},{data:'2026-12-24',notas:lei})===3,'avaliação nova de 24/12 com leitura: 3 dias');
ok(w._avTardioPendente({nova:true},{data:'2026-12-26',notas:lei})===0,'1 dia: não pede');
ok(w._avTardioPendente({nova:true},{data:'2026-12-24',notas:lei,registroTardio:{motivo:'x'}})===0,'com motivo: não pede de novo');
ok(w._avTardioPendente({nova:false,notas:{T1R1:{Sev:'50'}}},{data:'2026-12-20',notas:lei})===0,'correção (a base tinha leitura): não é registro tardio');
ok(w._avTardioPendente({nova:true},{data:'2026-12-24',notas:{T1R1:{Sev:''}}})===0,'sem leitura: não pede');
const src=fs.readFileSync(path.join(__dirname,'..','modulos','trilha-avaliacao.js'),'utf8');
ok(/_avTardioPendente\(b, av\)/.test(src)&&/titulo:'Registro tardio'/.test(src)&&/motivo não informado'\+\(pend\?' \(edição interrompida\)'/.test(src),'fechar sem Salvar pergunta; app caído registra a falta');

console.log('\n[N6] nome da parcela com o rótulo do campo');
ok(w._parcelaNome({tratId:'T1',rep:1,parcela:'1',campo:'1A'})==='T1a (1A)','"T1a (1A)", o rótulo do croqui');
ok(w._parcelaNome({tratId:'T3',rep:4,parcela:'104'})==='T3d (104)','sem rótulo do campo: o número da parcela');
const avs=fs.readFileSync(path.join(__dirname,'..','modulos','avaliacao.js'),'utf8');
ok(/av-auto-parc">'\+esc\(_nmBase/.test(avs),'modo automático: T1a em destaque');
ok(/'parcela_perdida','Parcela '\+nome\+' perdida/.test(avs)&&/'parcela_recuperada','Parcela '\+_nmP\+' voltou/.test(avs),'trilha da perda e da volta com o mesmo nome');

console.log('\n[N4, N5] relatório: avaliações pela data e "(ajustada)" só onde muda');
const R=w.RelatorioCore||require('../vendor/relatorio-core.js');
const st={codigo:'E',numRepeticoes:2,avaliacoes:[{id:'a1',data:'2026-12-19',variaveis:['Sev']},{id:'a3',data:'2026-12-26',variaveis:['Sev']},{id:'a2',data:'2026-12-24',variaveis:['Sev']}],tratamentos:[{id:'T1'},{id:'T2'}]};
const proj={codigo:'E',tratamentos:[{id:'T1'},{id:'T2'}],avaliacoes:[],resultados:[
 {avaliacao:'a3',variavel:'Sev',tratamento:'T1',n:2,media:60},{avaliacao:'a1',variavel:'Sev',tratamento:'T1',n:2,media:64.25},
 {avaliacao:'a1',variavel:'Sev',tratamento:'T2',n:1,media:6},{avaliacao:'a2',variavel:'Sev',tratamento:'T1',n:1,media:55}]};
const an={jobs:[{jobKey:'a1|Sev',variavel:'Sev'}],results:{'a1|Sev':{ok:true,analise:{tabela_anova:[{fonte:'F1',gl:1,sq:1,qm:1,F:2,p:0.01}]},
 comparacao_medias:{ajustadas:{medias_exibicao:{T1:64.25,T2:6.09},letras:{T1:'b',T2:'a'},ordem:['T2','T1']}}}}};
let secs=[];try{secs=(()=>{const c={projection:proj,study:st,analysis:an,context:{}};let d={};try{d=R.data(c);}catch(e){d={parcelas:[],valores:[]};}return R.sections(c,Object.assign({parcelas:[],valores:[],leitores:[],brutos:[]},d));})();}catch(e){console.log(e.message);}
const avSec=secs.find(x=>x.title==='Avaliações');
ok(avSec&&avSec.rows.map(r=>r[1]).join(',')==='19/12/2026,24/12/2026,26/12/2026','avaliações pela data: '+(avSec&&avSec.rows.map(r=>r[1]).join(',')));
const resSec=secs.find(x=>x.title==='Resultados por tratamento e data');
ok(resSec&&/24\/12/.test(JSON.stringify(resSec.rows[2]))&&/26\/12/.test(JSON.stringify(resSec.rows[3])),'resultados na mesma ordem');
const med=secs.find(x=>x.title==='Médias e agrupamentos');
const t1=med&&med.rows.find(r=>r[1]==='T1'), t2=med&&med.rows.find(r=>r[1]==='T2');
ok(t1&&!/ajustada/.test(t1[2])&&t2&&/6,09 \(ajustada\)/.test(t2[2]),'"(ajustada)" só no T2: '+(t1&&t1[2])+' / '+(t2&&t2[2]));

console.log('\n[N2, N3, N7, N8] textos');
const ep=fs.readFileSync(path.join(__dirname,'..','estudo-pagina.js'),'utf8');
ok(/if\(_n>=nTr\)\{ ultima=_ev; break; \}/.test(ep),'dossiê: cartões do topo na avaliação com todos os tratamentos');
const ee=fs.readFileSync(path.join(__dirname,'..','modulos','estatistica-estudo.js'),'utf8');
ok(/Ranking pela média das parcelas lidas/.test(ee)&&/_notaInc\+_notaPerd\+_barsSvg/.test(ee),'ranking diz que usa a média lida com parcela perdida');
const gq=fs.readFileSync(path.join(__dirname,'..','modulos','garantia-qualidade.js'),'utf8');
ok(/gqSemGenteLi/.test(gq)&&!/if\(imp&&window\.AgractaPapeis/.test(gq),'declaração da GQ diz quando ninguém tem o papel');
const ig=fs.readFileSync(path.join(__dirname,'..','integracoes.js'),'utf8');
ok(/atrasado sem início/.test(ig),'resumo de Estudos separa o atrasado sem início');

const css=fs.readFileSync(path.join(__dirname,'..','agracta-visual.css'),'utf8');
ok(/\.av-auto-count\{[^}]*min-width:0/.test(css)&&/\.av-auto-count \.av-auto-input\{[^}]*width:0;/.test(css),'C5: o + da contagem cabe no cartão no celular');

console.log('\n[A1, A2] rodada nova na 6.5.0');
{ const d=w.document, wrap=d.createElement('div'); wrap.id='avGridWrap';
  wrap.innerHTML='<input class="av-cell" data-t="T1R1" data-v="Sev" value="40">';
  const ai=d.createElement('input'); ai.id='avAutoInput'; ai.setAttribute('data-auto-t','T1R1'); ai.setAttribute('data-auto-v','Sev');
  d.body.appendChild(wrap); d.body.appendChild(ai);
  let refez=0; const antes=w._avAutoProgRefresh; w._avAutoProgRefresh=()=>{refez++;};
  w._avEspelhar(wrap.querySelector('.av-cell'));
  ok(ai.value==='40'&&refez===1,'nota da grade aparece no cartão do modo automático e o contador refaz');
  w._avAutoProgRefresh=antes; wrap.remove(); ai.remove(); }
ok(/ev\.momento\|\|ev\.rotuloMomento\|\|d===null/.test(ep),'dossiê: o DAA não sai duas vezes no título do quadro');
console.log('\nRodada 6.5.0: '+(n-falhas)+' de '+n+(falhas?' — FALHOU':' ok'));
process.exit(falhas?1:0);
