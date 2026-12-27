/* Lote 6.0.3 — relatório, dossiê e trilha (testadores 26/12, papéis 4 e 5).
 * Anexo com chave crua; "7 DAT" no dossiê; desvios e emendas fora do corpo;
 * declaração da GQ afirmando inspeção que não houve; média ajustada sem
 * rótulo (D4); variável toda igual como erro (D6) e despejo técnico (D7);
 * trilha sem dizer qual avaliação ou aplicação (E5); próxima ação animada (E13).
 * Rodar: node tests/test_lote_603_relatorio.js  (parte com jsdom; sem ele, só o núcleo)
 */
'use strict';
const fs=require('fs'),path=require('path');
let n=0,falhas=0;const ok=(c,m)=>{n++;if(c)console.log('  ok    '+m);else{falhas++;console.log('  FALHA '+m);}};
const R=require('../vendor/relatorio-core.js');
require('../vendor/gq-core.js');const G=global.GqCore||require('../vendor/gq-core.js');

console.log('\n[anexo] sem chave crua');
ok(R.campoRotulo({},'study/tratamentos/0/papelControle')==='Estudo › Tratamentos › 1 › Papel no ensaio','papelControle vira "Papel no ensaio"');
ok(R.campoRotulo({},'study/aplicacoes/0/metodoAplicacao').endsWith('Método de aplicação'),'metodoAplicacao vira "Método de aplicação"');
ok(R.valorRotulo('study/aplicacoes/0/metodoAplicacao','co2',{})==='Costal CO₂','co2 vira "Costal CO₂"');
ok(R.valorRotulo('study/desenho','dbc',{})==='Blocos ao acaso (DBC)','dbc vira "Blocos ao acaso (DBC)"');
ok(/^\d{2}\/\d{2}\/\d{4}/.test(R.valorRotulo('study/_ts','1798300000000',{})),'_ts em milissegundos vira data');
ok(/^\d{2}\/\d{2}\/\d{4}/.test(R.valorRotulo('study/finalizacao/rubricaEm','1798300000000',{})),'rubricaEm em milissegundos vira data');
ok(R.campoRotulo({},'study/algumCampoNovo')==='Estudo › Algum campo novo','chave desconhecida em camelCase vira palavras');

console.log('\n[relatório] desvios, emendas, GQ, média ajustada, sem variação');
const st={id:'S',codigo:'TESTE-603',numRepeticoes:2,tratamentos:[{id:'T1'},{id:'T2'}],avaliacoes:[{id:'a1',data:'2026-12-12',variaveis:['Sev'],notas:{}}],
  desvios:[{id:'dv1',data:'2026-12-14',descricao:'2ª aplicação no dia 16 por chuva',impacto:'Nenhum',registradoEm:'2026-12-16T12:00:00Z',nome:'Ana'}],
  emendas:[{n:1,versaoDe:1,versaoPara:2,motivo:'Dose corrigida',mudancas:[{campo:'dose',rotulo:'Dose',de:'1',para:'2'}],em:'2026-12-10T10:00:00Z',nome:'Ana'}],
  gq:{inspecoes:[{id:'i1',tipo:'estudo',fase:'aplicacao',realizada:{data:'2026-12-15'},relatoDE:'2026-12-16',relatoGerencia:'2026-12-17'}]}};
const an={jobs:[{jobKey:'a1|Sev',avId:'a1',variavel:'Sev',modo:'analise'},{jobKey:'a1|Fito',avId:'a1',variavel:'Fito',modo:'analise'}],
  results:{'a1|Sev':{ok:true,analise:{tabela_anova:[{fonte:'F1',gl:1,sq:10,qm:10,F:20,p:0.01},{fonte:'Residual',gl:2,sq:1,qm:0.5}]},comparacao_medias:{ajustadas:{metodo:'tukey-kramer',medias_exibicao:{T1:44.646,T2:20},letras:{T1:'a',T2:'b'},ordem:['T1','T2']}}},
    'a1|Fito':{ok:false,erro:'Sem variação residual estimável: todas as parcelas iguais.'}}};
const proj={codigo:'TESTE-603',sid:'S',qid:'Q',tratamentos:st.tratamentos,resultados:[],avaliacoes:[]};
const secs=R.sections({projection:proj,study:st,context:{},analysis:an},R.data({projection:proj,study:st,context:{}}));
const sec=t=>secs.find(s=>s.title===t);
ok(sec('Desvios do protocolo')&&/dia 16 por chuva/.test(sec('Desvios do protocolo').rows[0].join(' '))&&/14\/12\/2026/.test(sec('Desvios do protocolo').rows[0][0]),'seção "Desvios do protocolo" com o texto e a data do fato');
ok(sec('Emendas ao protocolo')&&/Dose: 1 → 2/.test(sec('Emendas ao protocolo').rows[0].join(' ')),'seção "Emendas ao protocolo" com de → para');
ok(sec('Inspeções da Garantia da Qualidade')&&/15\/12\/2026/.test(sec('Inspeções da Garantia da Qualidade').rows[0].join(' ')),'seção da GQ com a inspeção realizada');
const med=sec('Médias e agrupamentos');
ok(med&&med.rows.some(r=>/44,65 \(ajustada\)/.test(r.join(' ')))&&/mínimos quadrados/.test(med.text),'média ajustada marcada "(ajustada)" e explicada');
/* com transformação a média mostrada é a das parcelas lidas: sem o rótulo */
const an2=JSON.parse(JSON.stringify(an));an2.results['a1|Sev'].analise.transformacao='raiz(x+0,5)';
const med2=R.sections({projection:proj,study:st,context:{},analysis:an2},R.data({projection:proj,study:st,context:{}})).find(s=>s.title==='Médias e agrupamentos');
ok(med2&&!/\(ajustada\)/.test(JSON.stringify(med2.rows))&&/média mostrada é a das parcelas lidas/.test(med2.text),'com transformação, média lida sem o rótulo "(ajustada)"');
ok(sec('Variáveis sem variação')&&sec('Variáveis sem variação').rows.length===1,'variável toda igual: uma linha em "Variáveis sem variação"');
const demais=sec('Demais resultados estatísticos');
ok(!demais||!demais.rows.some(r=>/Fito/.test(r.join(' '))),'e nada dela despejado em "Demais resultados"');

console.log('\n[GQ] declaração sem inspeção');
const t0=G.textoDeclaracao({codigo:'X'},{inspecoes:[]});
ok(/RASCUNHO/.test(t0)&&!/foi inspecionado/.test(t0),'sem inspeção: rascunho, não afirma inspeção');
const t1=G.textoDeclaracao({codigo:'X'},st.gq);
ok(/foi inspecionado/.test(t1)&&!/RASCUNHO/.test(t1),'com inspeção: texto de sempre');

console.log('\n[item 29] tipo pelo nome no cadastro');
const _pa=fs.readFileSync(path.join(__dirname,'..','protocolo-avaliacoes.js'),'utf8');
const tp=new Function(_pa.match(/function tipoPeloNome\(n\)\{[\s\S]*?return 'numero';\}/)[0]+';return tipoPeloNome;')();
ok(tp('Nota de fitotoxicidade (0-5)')==='escala','"Nota de fitotoxicidade (0-5)" é escala, não contagem ('+tp('Nota de fitotoxicidade (0-5)')+')');
ok(tp('Nº de lagartas')==='contagem'&&tp('N° de ovos')==='contagem'&&tp('No. de plantas')==='contagem','"Nº", "N°" e "No." continuam contagem');
ok(tp('Notas gerais')!=='contagem','"Notas gerais" não é contagem');

let jsdom;try{jsdom=require('jsdom');}catch(e){console.log('\n(jsdom ausente: parte do app PULADA)');console.log('\nLote 6.0.3 relatório: '+n+' verificações, '+falhas+' falhas.');process.exit(falhas?1:0);}
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const erros=[];const vc=new jsdom.VirtualConsole();vc.on('jsdomError',e=>erros.push(e.message));
const dom=new jsdom.JSDOM(html,{runScripts:'outside-only',virtualConsole:vc,url:'https://agracta.test/'});
const w=dom.window,store={};
Object.defineProperty(w,'localStorage',{value:{getItem:k=>store[k]==null?null:store[k],setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];},clear(){}},configurable:true});
w.alert=()=>{};w.confirm=()=>true;w.navigator.geolocation={watchPosition(){},getCurrentPosition(){}};
const re=/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;let m;
while((m=re.exec(html))){const rel=m[1].split('?')[0];if(/^https?:/.test(rel))continue;const abs=path.join(__dirname,'..',rel);if(!fs.existsSync(abs))continue;
  try{w.eval(fs.readFileSync(abs,'utf8'));}catch(e){console.error(rel,e.message);process.exit(1);} if(/leaflet\.js$/.test(rel))w.LF=w.L;}

console.log('\n[dossiê] momento com a aplicação, desvios, histórico com detalhes');
w.eval(`QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};todayISO=function(){return '2026-12-26';};
  data={Q1:{cultura:'soja',estudos:[{id:'S6',codigo:'TESTE-603-DOS',numRepeticoes:2,desenho:'dbc',dataInicio:'2026-12-01',
   tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'Produto A',dose:'1'}],
   aplicacoes:[{id:'ap1',data:'2026-12-04'},{id:'ap2',data:'2026-12-11'}],
   desvios:[{id:'dv1',data:'2026-12-14',descricao:'Aplicação atrasou por chuva',impacto:'Nenhum'}],
   audit:[{ts:1,iso:'2026-12-16T12:00:00Z',user:'Ana',action:'Correção de Aplicação',details:'APL 1 de 04/12/2026: Temperatura (°C): 25 -> 26',motivo:'digitação'}],
   avaliacoes:[{id:'a1',data:'2026-12-18',momento:{valor:7,unidade:'DAT'},variaveis:['Sev'],tipos:{Sev:'pct'},notas:{T1R1:{Sev:'40'},T1R2:{Sev:'42'},T2R1:{Sev:'10'},T2R2:{Sev:'12'}}}]}]}};`);
const stD=w.eval('data.Q1.estudos[0]');
const rot=w.avRotuloMomento(stD,stD.avaliacoes[0]);
const pj=w.agConhecimento.projetar('Q1',stD,w.eval('data.Q1'));
const r0=pj.resultados.find(r=>r.avaliacao==='a1')||{};
ok(r0.rotuloMomento===rot&&/APL 2/.test(rot),'dossiê usa o rótulo da tela: "'+r0.rotuloMomento+'"');
const pg=w.AgEstudoPagina.render(pj,{tabela:'',contexto:'',integracoes:'',custos:''});
const htmlP=typeof pg==='string'?pg:(w.document.querySelector('.ep-page')||{}).outerHTML||'';
ok(/Desvios e emendas do protocolo/.test(htmlP)&&/Aplicação atrasou por chuva/.test(htmlP),'dossiê tem a seção de desvios com o texto');
ok(/digitação/.test(htmlP)&&/25 -&gt; 26|25 -> 26/.test(htmlP),'histórico do dossiê mostra de → para e o motivo');

console.log('\n[trilha] qual avaliação e qual aplicação');
const base=w._avBaseDe({id:'a1',data:'2026-12-18',notas:{T1R1:{Sev:'40'}},variaveis:['Sev']},false,'Q1','S6');
const res=w._avTrilhaResumo(base,{id:'a1',data:'2026-12-18',notas:{T1R1:{Sev:'41'}},variaveis:['Sev','Fito'],obs:'chuva forte'});
ok(/^AV de 18\/12\/2026/.test(res.details),'edição diz a avaliação: "'+res.details.slice(0,60)+'…"');
ok(/Variável nova: Fito/.test(res.details)&&/Observação: — -> "chuva forte"/.test(res.details),'diz a variável nova e a observação de → para');

console.log('\n[E13] próxima ação');
ok(w._semAssinar(stD).length===1,'avaliação lançada sem assinatura é contada');

console.log('\n[GQ] arquivo para imprimir');
const hg=w.gqDeclaracaoHtml({codigo:'X',gq:{inspecoes:[]}});
ok(/RASCUNHO/.test(hg)&&!/Assinatura<\/div>/.test(hg)&&!/foi inspecionado/.test(hg),'sem inspeção: rascunho, sem linhas de assinatura');

console.log('\n[C7] "Fitotoxicidade (0-5)" vira escala 0–5');
const cbox=w.document.createElement('div');cbox.id='avColModal';cbox.innerHTML='<input id="avColNome"><div id="avColOpts"></div>';w.document.body.appendChild(cbox);
w.eval("window._avColTipo='pct';window._avColOpts={sub:1,N:20,escalaMax:4,sentido:'menor'};window._avColTipoEscolhido=false;window._avColEscTocada=false;window._avColTipoAntesDaSugestao=null;");
w.document.getElementById('avColNome').value='Fitotoxicidade (0-5)';w._avColSugereTipo();
ok(w.eval('window._avColTipo')==='escala'&&w.eval('window._avColOpts.escalaMax')===5&&w.eval('window._avColOpts.escalaMin')===0,'tipo escala, de 0 a 5 ('+w.eval('window._avColTipo')+', máx '+w.eval('window._avColOpts.escalaMax')+')');
w.document.getElementById('avColNome').value='Fitotoxicidade';w._avColSugereTipo();
ok(w.eval('window._avColTipo')==='pct','apagando a faixa do nome, volta ao tipo anterior');
cbox.remove();

console.log('\n[A10, A9] sentido e método no protocolo');
ok(w._AV_MAIOR_MELHOR.test('Produtividade (kg/ha)'),'Produtividade é "maior é melhor" pelo nome');
const _pa2=fs.readFileSync(path.join(__dirname,'..','protocolo-avaliacoes.js'),'utf8');
ok(/_AV_MAIOR_MELHOR\.test\(String\(r\.nome/.test(_pa2),'o protocolo usa o nome quando o sentido não foi declarado');
const _pm=w.AgProtocoloMenu&&w.AgProtocoloMenu.diagnostico?w.AgProtocoloMenu:null;
ok(!!w.APLIC_METODOS&&w.APLIC_METODOS.co2&&w.APLIC_METODOS.co2!=='co2','"co2" tem nome para a tela ('+(w.APLIC_METODOS&&w.APLIC_METODOS.co2)+')');

console.log('\n[C9] trilha da razão n/N');
const bN=w._avBaseDe({id:'a2',data:'2026-12-18',notas:{T1R2:{Inc:''}},bruto:{},variaveis:['Inc']},false,'Q1','S6');
const rN=w._avTrilhaResumo(bN,{id:'a2',data:'2026-12-18',notas:{T1R2:{Inc:'95'}},bruto:{T1R2:{Inc:{n:19,N:20}}},variaveis:['Inc']});
ok(/T1R2 · Inc: \(vazio\) -> 95 \(19\/20\)/.test(rN.details),'mostra o 19/20 além do %: "'+rN.details+'"');

console.log('\n[próxima ação] avaliação atrasada antes da futura');
const stN={id:'SN',numRepeticoes:1,tratamentos:[{id:'T1'}],aplicacoes:[{id:'ap1',data:'2026-12-10'}],
  avaliacoes:[{id:'auto_2026-12-22',data:'2026-12-22',auto:true,variaveis:[],notas:{}},{id:'auto_2026-12-30',data:'2026-12-30',auto:true,variaveis:[],notas:{}}]};
const nx=w.nextAcaoV2(stN);
ok(nx&&nx.ev.type==='eval'&&nx.ev.id==='auto_2026-12-22'&&nx.diff<0,'aponta a de 22/12, atrasada ('+(nx&&nx.ev.id)+', '+(nx&&nx.diff)+' dias)');

console.log('\n[36] trilha com antes e depois de N, escala e subamostras');
{ const base={data:'2026-12-09',hora:'',momento:'',notas:{T1R1:{Sev:'4'}},bruto:{T1R1:{Sev:{sub:['3','5']}}},variaveis:['Sev'],varcfg:{Sev:{N:20,escalaMax:5}},tipos:{Sev:'escala'}};
  const av={data:'2026-12-09',notas:{T1R1:{Sev:'4'}},bruto:{T1R1:{Sev:{sub:['3','6']}}},variaveis:['Sev'],varcfg:{Sev:{N:25,escalaMax:9}},tipos:{Sev:'escala'}};
  const r=w._avTrilhaResumo(base,av);
  ok(/Sev \(N\): 20 -> 25/.test(r.details)&&/escala máx\.\): 5 -> 9/.test(r.details),'coluna: N e escala com antes e depois');
  ok(/subamostra 2: 5 -> 6/.test(r.details),'subamostra com antes e depois: '+r.details.slice(0,160)); }

ok(!erros.length,'nenhum erro de execução no app ('+erros.length+')'+(erros.length?': '+erros[0]:''));
console.log('\nLote 6.0.3 relatório: '+n+' verificações, '+falhas+' falhas.');
process.exit(falhas?1:0);
