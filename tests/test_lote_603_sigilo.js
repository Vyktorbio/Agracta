/* Lote 6.0.3 — sigilo do código cego (testadores 26/12, papel 4, D1).
 * T5 com nome digitado igual ao do item cego: o relatório trocava o nome
 * inteiro por "DEMO-REF", mas o "Preparo da calda" (memória de cálculo)
 * mostrava "Azoxistrobina 1,8 mL", e a prancha de gráficos escrevia o nome
 * inteiro do produto. Na prancha muda só o texto do nome.
 * Rodar: node tests/test_lote_603_sigilo.js  (precisa de jsdom; sem ele, PULADO)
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
const R=require('../vendor/relatorio-core.js');
const NOME='Azoxistrobina + Ciproconazol SC Albaugh 02';
w.eval(`ITENS={IREF:{id:'IREF',nome:${JSON.stringify(NOME)},ativos:'Azoxistrobina 200 g/L + Ciproconazol 80 g/L',codigoCego:'DEMO-REF',
    vinculosHistoricos:[{qid:'Q1',estudoId:'S4',tratamentoId:'T2',componenteId:''}]}};
  QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};
  data={Q1:{cultura:'soja',estudos:[{id:'S4',codigo:'TESTE-603-SIGILO',numRepeticoes:2,desenho:'dbc',dataInicio:'2026-12-05',
    tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:${JSON.stringify(NOME)},dose:'0,3'},{id:'T3',produto:'Produto Aberto',dose:'1'}],
    aplicacoes:[{id:'ap1',data:'2026-12-05',memoriaCalculo:{contexto:'campo',tratamentos:[
      {id:'T1',testemunha:true,semPreparo:true,componentes:[]},
      {id:'T2',metodo:'co2',volumeCaldaLHa:200,caldaTotalMl:1200,liberado:true,componentes:[{nome:'Azoxistrobina',perFrasco:1.8,unidadeMassa:'mL'},{nome:'Ciproconazol',perFrasco:0.7,unidadeMassa:'mL'}]},
      {id:'T3',metodo:'co2',volumeCaldaLHa:200,caldaTotalMl:1200,liberado:true,componentes:[{nome:'Produto Aberto',perFrasco:6,unidadeMassa:'mL'}]}]}}],
    avaliacoes:[{id:'a1',data:'2026-12-12',variaveis:['Severidade (%)'],tipos:{'Severidade (%)':'pct'},
      notas:{T1R1:{'Severidade (%)':'40'},T1R2:{'Severidade (%)':'44'},T2R1:{'Severidade (%)':'10'},T2R2:{'Severidade (%)':'12'},T3R1:{'Severidade (%)':'20'},T3R2:{'Severidade (%)':'22'}}}]}]}};`);
const st=w.eval('data.Q1.estudos[0]'), q=w.eval('data.Q1');
const pj=w.agConhecimento.projetar('Q1',st,q);
ok((pj.tratamentos.find(t=>t.id==='T2')||{}).produto==='DEMO-REF','a projeção já protege T2 como DEMO-REF');

console.log('\n[relatório] Preparo da calda');
const ctx=w.AgEstudoPagina.exportar(st,pj);
const sec=R.sections(ctx,R.data(ctx)).find(s=>s.title==='Preparo da calda');
ok(!!sec,'a seção Preparo da calda existe');
const linhas=(sec?sec.rows:[]).map(r=>r.join(' | '));
const t2=linhas.find(l=>/\| T2 \|/.test(l))||'';
ok(!/Azoxistrobina|Ciproconazol/i.test(t2),'T2 não mostra o ativo: "'+t2+'"');
ok(/DEMO-REF 1,8 mL/.test(t2)&&/0,7 mL/.test(t2),'T2 mostra o código cego com as quantidades');
ok(linhas.some(l=>/Produto Aberto 6 mL/.test(l)),'produto sem código cego continua com o nome');
const tudo=JSON.stringify(ctx);
ok(!/Azoxistrobina|Ciproconazol|Albaugh/i.test(tudo),'nada do relatório inteiro traz o ativo ou o nome do produto cego');
ok(st.aplicacoes[0].memoriaCalculo.tratamentos[1].componentes[0].nome==='Azoxistrobina','o estudo gravado não muda (só a cópia do relatório)');

console.log('\n[prancha] nome do tratamento');
const p=w._pranchaPayload('Q1','S4','Severidade (%)');
const pt2=(p&&p.tratamentos||[]).find(t=>t.id==='T2')||{};
ok(pt2.pt==='DEMO-REF'&&pt2.en==='DEMO-REF','a prancha escreve DEMO-REF: "'+pt2.pt+'"');
ok(!/Azoxistrobina|Ciproconazol|Albaugh/i.test(JSON.stringify(p.tratamentos)),'nenhum campo de tratamento da prancha traz o ativo');
ok((p.tratamentos.find(t=>t.id==='T3')||{}).pt==='Produto Aberto','tratamento sem código cego segue igual');
ok(pt2.dose===0.3||pt2.doseTxt!=null,'dose continua na prancha');

console.log('\n[fotos e slides] nome do tratamento');
const fc=w._fotosContexto('Q1','S4');
ok(fc&&(fc.tratamentos.find(t=>t.id==='T2')||{}).produto==='DEMO-REF','lista de tratamentos das fotos usa DEMO-REF');
ok(fc&&!/Azoxistrobina|Ciproconazol|Albaugh/i.test(JSON.stringify(fc.parcelas)),'nenhuma parcela das fotos traz o nome do produto cego');

ok(!erros.length,'nenhum erro de execução no app ('+erros.length+')'+(erros.length?': '+erros[0]:''));
console.log('\nLote 6.0.3 sigilo: '+n+' verificações, '+falhas+' falhas.');
process.exit(falhas?1:0);
