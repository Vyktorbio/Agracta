/* 6.5.7: três textos do relatório (reteste do Gemini, 28/12) — estado sem rótulo, data crua no gráfico e
 * objetivo da planilha no lugar da descrição editada.
 * Rodar: node tests/test_lote_657.js */
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const C=require('../vendor/relatorio-core'),EQ=require('../vendor/equipamentos-core');
let n=0,falhas=0;const ok=(c,m)=>{n++;if(c)console.log('  ok    '+m);else{falhas++;console.log('  FALHA '+m);}};
const ler=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function fn(src,nome){const i=src.indexOf('function '+nome+'(');if(i<0)throw new Error('sem '+nome);let d=0;
 for(let k=src.indexOf('{',i);k<src.length;k++){if(src[k]==='{')d++;else if(src[k]==='}'&&!--d)return src.slice(i,k+1);}}

console.log('\n[estado] nome em português no relatório');
ok(C.valorRotulo('/x/estado','sem_variacao')==='Sem variação','sem_variacao sai "Sem variação"');
const crus=Object.keys(EQ.ESTADOS).filter(k=>C.valorRotulo('/aplicacoes/0/condicoes/equipamentoFicha/estado',k)!==EQ.ESTADOS[k]);
ok(!crus.length,'situação do equipamento na aplicação sai como na ficha ('+crus+')');
ok(C.valorRotulo('/local/estado','SP')==='SP','estado que não é código fica como está');

const estudo=(o)=>Object.assign({id:'S1',codigo:'TESTE-657',numRepeticoes:2,desenho:'dbc',tratamentos:[{id:'T1'}],aplicacoes:[{id:'p1',data:'2026-12-02',condicoes:{equipamentoFicha:{estado:'nao_apto'}}}],
 avaliacoes:[{id:'auto_2026-12-09',data:'2026-12-09',momento:{valor:7,unidade:'DAT'},variaveis:['Severidade'],tipos:{Severidade:'pct'},notas:{T1R1:{Severidade:10},T1R2:{Severidade:12}}}],
 estatisticaFinal:{pendencias:[{jobKey:'auto_2026-12-09|Severidade',estado:'sem_variacao'}]}},o);
const contexto=st=>({schema:'agracta-relatorio-1',owner:'u',generated:'2026-12-28T02:00:00Z',study:st,projection:{qid:'Q',sid:'S1',codigo:'TESTE-657',local:'L',quadra:'Q',tratamentos:[{id:'T1',produto:'A'}],
 avaliacoes:[],resultados:[{avaliacao:'auto_2026-12-09',data:'2026-12-09',variavel:'Severidade',unidade:'%',tratamento:'T1',n:2,media:11,dp:1},{avaliacao:'auto_2026-12-09',data:'2026-12-09',variavel:'Severidade',unidade:'%',tratamento:'T2',n:4,media:15.75,dp:1}]}});
const secoes=st=>{const c=contexto(st);return C.sections(c,C.data(c));};
const objetivo=st=>secoes(st)[0].rows.find(r=>r[0]==='Objetivo')[1];
const html=C.html(secoes(estudo({descricao:'x'})));
ok(!/sem_variacao|nao_apto/.test(html)&&/Sem variação/.test(html),'o relatório inteiro não traz o código do estado');

console.log('\n[objetivo] vale a descrição que a pessoa editou');
ok(objetivo(estudo({descricao:'Editado',objetivo:'Da planilha'}))==='Editado','os dois existem: sai a descrição');
ok(objetivo(estudo({descricao:'',objetivo:'Antigo'}))==='Antigo','estudo antigo só com objetivo: continua saindo');
ok(objetivo(estudo({descricao:'  '}))==='Não registrado','sem nenhum: "Não registrado"');
const X=ler('modulos/exportar-estudo.js'),P=ler('protocolo-menu.js');
ok(!/objetivo\s*\|\|\s*\w+\.descricao/.test(X+P+ler('vendor/relatorio-core.js')),'nenhuma saída lê o objetivo antes da descrição');
ok((X.match(/s\.descricao\|\|s\.objetivo/g)||[]).length===4,'as quatro planilhas usam a mesma ordem');
{const campos={};const c={document:{getElementById:id=>campos[id]||null},LAB_COMBINAVEIS:[],workingStudy:null};vm.createContext(c);
 let corpo=fn(ler('modulos/cadastro-salvar.js'),'syncStudyInputs');corpo=corpo.slice(0,corpo.indexOf('/* identificação do estudo'))+'}';vm.runInContext(corpo,c);
 const digita=(st,v)=>{c.workingStudy=st;campos.seDescricao={value:v};c.syncStudyInputs();return st;};
 ok(objetivo(estudo(digita({descricao:'Da planilha',objetivo:'Da planilha'},'')))==='Não registrado','descrição apagada: o objetivo antigo não volta');
 ok(objetivo(estudo(digita({descricao:'Da planilha',objetivo:'Da planilha'},'Novo')))==='Novo','descrição trocada: sai a nova');
 const velho=digita({descricao:'',objetivo:'Antigo'},'');ok(velho.objetivo==='Antigo','salvar estudo antigo sem descrição não perde o objetivo');}

(async()=>{
console.log('\n[gráfico do relatório] data em dd/mm/aaaa');
const textos=[],els={},el=id=>els[id]||(els[id]={id,hidden:false,checked:false,textContent:'',innerHTML:'',insertAdjacentHTML(p,h){this.innerHTML+=h;}});
const g=new Proxy({},{get:(o,k)=>k==='fillText'?t=>textos.push(String(t)):()=>{},set:()=>true});
let ouvir=null;const loc={origin:'x'},pai={};
const w={RelatorioCore:C,FotosStore:{create:async()=>({list:async()=>[]})},indexedDB:{},location:loc,parent:pai,setTimeout,Blob,TextEncoder,Uint8Array,
 URL:{createObjectURL:()=>'blob:x',revokeObjectURL(){}},addEventListener:(t,f)=>{if(t==='message')ouvir=f;},print(){},
 document:{title:'',getElementById:el,querySelectorAll:()=>[],createElement:()=>({getContext:()=>g,toBlob:cb=>cb(new Blob(['x']))})}};w.window=w;
vm.runInNewContext(ler('relatorio-local.js'),w);
await ouvir({origin:'x',source:pai,data:{type:'agracta:report-context',context:contexto(estudo({descricao:'x'}))}});
await els.prepare.onclick();
const legenda=(/<figcaption>(.*?)<\/figcaption>/.exec(els.report.innerHTML)||[])[1]||'';
ok(textos[0]==='Severidade · AV 1 · 7 DAA (09/12/2026)','título: '+textos[0]);
ok(/^Severidade por tratamento · AV 1 · 7 DAA \(09\/12\/2026\)\. /.test(legenda),'legenda: '+legenda);
ok(!textos.concat(legenda).some(t=>/\d{4}-\d{2}-\d{2}/.test(t)),'nenhuma data crua no gráfico');
ok(textos.includes('11 % (n=2)'),'valores do gráfico iguais');
ok(textos.includes('15,75 % (n=4)')&&!textos.some(t=>/\d\.\d/.test(t)),'[6.5.8] decimal com vírgula, mesmas casas');
{
 const p=ler('prancha.html');
 const testar=new Function('estado',p.slice(p.indexOf('const numRot ='),p.indexOf('};',p.indexOf('const numRot ='))+2)
   +p.slice(p.indexOf('function fmt('),p.indexOf('/* p nulo'))+';return [numRot(-68.75),fmt(2.675),fmt(-0.001)].join("|")');
 ok(testar({idioma:'pt'})==='-68,8|2,68|0,00' && testar({idioma:'en'})==='-68.8|2.68|0.00','folha de gráficos: vírgula em PT, ponto em EN');
}
ok(C.avTitulo({avaliacoes:[{data:'2026-12-09'}]},'av-0','2026-12-09')==='09/12/2026','avaliação antiga sem id: a data');
console.log('\n'+n+' verificações, '+falhas+' falha(s)');process.exit(falhas?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
