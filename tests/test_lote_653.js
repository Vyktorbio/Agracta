/* Suspeitas da revisão de 26/12 confirmadas e corrigidas na 6.5.3.
 * Rodar: node tests/test_lote_653.js  (precisa de jsdom; sem ele, PULADO)
 */
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
let n=0,falhas=0;const ok=(c,m)=>{n++;if(c)console.log('  ok    '+m);else{falhas++;console.log('  FALHA '+m);}};
const w=require('./_app_jsdom.cjs')();if(!w){console.log('PULADO: jsdom não está instalado.');process.exit(0);}
let avisos=[];w._stxToast=t=>avisos.push(t);w.alert=t=>avisos.push(String(t));let form=null;w._formulario=(o,cb)=>{form=cb;};
const base=()=>{w.eval(`QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};localAtivo='l';
 data={Q1:{cultura:'soja',estudos:[{id:'S1',codigo:'TESTE-653',tipoEstudo:'Eficácia',numRepeticoes:2,desenho:'dbc',dataInicio:'2026-12-01',tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'A',dose:'1'},{id:'T3',produto:'B',dose:'2'}],
 aplicacoes:[{id:'p1',data:'2026-12-02'}],avaliacoes:[{id:'a1',data:'2026-12-10',variaveis:['Sev'],tipos:{Sev:'pct'},notas:{T1R1:{Sev:'40'},T1R2:{Sev:'40'},T2R1:{Sev:'10'},T2R2:{Sev:'10'},T3R1:{Sev:'20'},T3R2:{Sev:'20'}}}],audit:[]}]}};curV='Q1';curSid='S1';`);avisos=[];return w.eval('data.Q1.estudos[0]');};
const clone=x=>JSON.parse(JSON.stringify(x));

console.log('\n[planilha] célula longa');
const t=w._bioestatExcelJson({x:'a'.repeat(50000)});ok(t.length<32767&&/cortado/.test(t),'resultado maior que a célula do Excel sai cortado e avisado');
ok(w._bioestatExcelJson({x:1})==='{"x":1}','resultado comum sai inteiro');

console.log('\n[registro] % de controle pela referência escolhida');
let s=base();s.avaliacoes[0].varcfg={Sev:{referencia:'T3'}};
let r=w.buildStudyRecord('Q1',s).text,l=r.split('\n').find(x=>/^Sev\tT2/.test(x));
ok(/\(50%\)/.test(l||''),'T2 (10) contra a referência T3 (20): 50%, como na tela ('+(l||'')+')');
s=base();r=w.buildStudyRecord('Q1',s).text;l=r.split('\n').find(x=>/^Sev\tT2/.test(x));ok(/\(75%\)/.test(l||''),'sem referência, contra a testemunha: 75%');

console.log('\n[locais] fusão igual em dois aparelhos');
const funde=ativo=>{w.eval(`LOCAIS={b:{nome:'Fazenda'},a:{nome:'Fazenda'}};QLOCAL={};data={};localAtivo='${ativo}';fundirLugaresDuplicados(true);`);return w.eval("Object.keys(LOCAIS).join()");};
ok(funde('a')===funde('b'),'empate decide pelo id, não pelo local aberto no aparelho');

console.log('\n[tarefa] formulário aberto enquanto um colega muda');
w.eval("TAREFAS={t1:{id:'t1',titulo:'X',situacao:'aberta',para:'v@x.com',criadaPor:'v@x.com',historico:[],_ts:1}};TAREFAS_TS={t1:1};_authUser={email:'v@x.com'};");
w.gestaoConcluirTarefa('t1');w.eval("TAREFAS={t1:{id:'t1',titulo:'X',situacao:'cancelada',para:'v@x.com',criadaPor:'v@x.com',historico:[{tipo:'cancelada'}],_ts:9}};");
const m1=form({obs:''});ok(/já foi cancelada/.test(m1||'')&&w.eval("TAREFAS.t1.situacao")==='cancelada','cancelada no meio: não vira concluída');
w.eval("TAREFAS={t1:{id:'t1',titulo:'X',situacao:'aberta',para:'v@x.com',criadaPor:'v@x.com',historico:[],_ts:1}};");
w.gestaoConcluirTarefa('t1');w.eval("TAREFAS={t1:{id:'t1',titulo:'Título novo',situacao:'aberta',para:'v@x.com',criadaPor:'v@x.com',historico:[],_ts:9}};");
form({obs:''});ok(w.eval("TAREFAS.t1.titulo+TAREFAS.t1.situacao")==='Título novoconcluida','edição do colega não se perde ao concluir');

console.log('\n[croqui] estudo finalizado');
s=base();s.croqui={lat:1,lng:1};s.finalizacao={em:'2026-12-20',por:'x'};s.status='finalizado';w.confirm=()=>true;
w.eval("_croquiEdit={qid:'Q1',sid:'S1',pos:{lat:2,lng:2}};");w.removerCroqui();w.salvarCroqui();
ok(w.eval("data.Q1.estudos[0].croqui.lat")===1&&/finalizado/.test(avisos.join()),'não salva nem remove');w.eval("_croquiEdit=null;");

console.log('\n[avaliação] herança do N e média da grade');
s=base();s.avaliacoes=[{id:'n2',data:'2026-12-20',variaveis:['M'],bruto:{T1R1:{M:{N:'30'}}}},{id:'n1',data:'2026-12-10',variaveis:['M'],bruto:{T1R1:{M:{N:'10'}}}},{id:'n3',data:'2026-12-15',variaveis:['M']}];
const g={variaveis:['M'],tipos:{M:'razao'},bruto:{}};w._avHerdarN(s,s.avaliacoes[2],g);
ok(((g.bruto.T1R1||{}).M||{}).N==='10','N vem da avaliação anterior pela data, não da última da lista');
s=base();Object.assign(s.avaliacoes[0],{tipos:{Sev:'medida'},notas:{T1R1:{Sev:'0,125'},T1R2:{Sev:'0,127'},T2R1:{Sev:'3'},T2R2:{Sev:'4'}}});
const gr=w.avGridHtml(s.avaliacoes[0]);
ok(/0,126/.test(gr)&&/3,5/.test(gr),'média da grade acompanha as casas das notas (0,126; 3,5)');

console.log('\n[sincronização] exclusão de outro aparelho com dado daqui');
s=base();let copias=[];w.safetyBackup=mo=>{copias.push(mo);return true;};
const junto=clone(w.eval('data'));junto.Q1.estudos[0].avaliacoes=[];w._avisaExcluidoFora(w.eval('data'),junto);
ok(copias.length===1&&/TESTE-653, avaliação de 10\/12\/2026/.test(avisos.join()),'guarda cópia e diz o que saiu');
copias=[];avisos=[];w._avisaExcluidoFora(w.eval('data'),clone(w.eval('data')));ok(!copias.length&&!avisos.length,'sem exclusão, nada aparece');
const so=w.localStorage.setItem;w.localStorage.setItem=(k,v)=>{if(k==='iracema-v7')throw new Error('cota');return so.call(w.localStorage,k,v);};
w.eval("_agractaLocalSaveOk=true;_unsavedChanges=false;");w.cloudApply(Object.assign(clone(w.cloudState()),{rev:99}));
ok(w._agractaLocalSaveOk===false,'aparelho sem espaço ao receber a nuvem: a próxima abertura usa o cofre');w.localStorage.setItem=so;

console.log('\n[cadastro] etapas, resumo e g i.a./ha (tela, 27/12)');
s=base();Object.assign(s.tratamentos[1],{concentracao:'250 g/L',dose:'200 mL/ha'});Object.assign(s.tratamentos[2],{concentracao:'750 g/kg',dose:'1,5 kg/ha'});
ok(JSON.stringify(s.tratamentos.map(t=>w._giaPlanilha(s,t)))==='["",50,1125]','planilha leva g i.a./ha de produto digitado com concentração (50 e 1125)');
const passos=()=>[...w.document.querySelectorAll('.se-wizard-step')].map(b=>b.disabled?'x':'o').join('');
w.openStudyEditV2('Q1','S1');ok(passos()==='oooo'&&[...w.document.querySelectorAll('.se-wizard-actions button')].some(b=>b.textContent==='Salvar'),'estudo que já existe: quatro etapas abertas e Salvar em qualquer uma');
w.openNewStudy('Q1');ok(passos()==='oxxx','estudo novo começa só com a etapa 1');
w.eval("workingStudy.codigo='X';");w.document.querySelectorAll('#seOvl input').forEach(i=>{if(/cod/i.test(i.id))i.value='X';});
w._seStudyGo(4);w.document.getElementById('seAvalNum').value='3';w._seResumoVivo();
ok(/3 avaliações/.test(w.document.querySelector('.se-wizard-summary').textContent),'resumo acompanha o número de avaliações digitado');
w._seStudyGo(1);ok(passos()==='oooo','voltar à etapa 1 não tranca as já vistas');

console.log('\n[agenda] tarefa avulsa com prazo; [cálculo] ficha atrás da calculadora');
s=base();const amh=new Date(Date.now()+864e5),amhI=amh.getFullYear()+'-'+String(amh.getMonth()+1).padStart(2,'0')+'-'+String(amh.getDate()).padStart(2,'0');
w.eval("TAREFAS={a:{id:'a',titulo:'BUSCAR',situacao:'aberta',prazo:'"+amhI+"',para:'v@x.com',historico:[],_ts:1},b:{id:'b',titulo:'ALHEIA',situacao:'aberta',prazo:'"+amhI+"',para:'z@x.com',historico:[],_ts:1},c:{id:'c',titulo:'FEITA',situacao:'concluida',prazo:'"+amhI+"',para:'v@x.com',historico:[],_ts:1}};_authUser={email:'v@x.com'};");
ok(w.agCalItens().filter(i=>i.tipo==='tarefa').map(i=>i.tarefa.titulo).join()==='BUSCAR','calendário leva só a tarefa aberta de quem olha');
const lst=w._agListaHtml();ok(/BUSCAR/.test(lst)&&!/ALHEIA|FEITA/.test(lst),'a Lista mostra a mesma tarefa');
w.agSetModo&&w.eval("agMesVisto=null;agDiaSel=null;");w._agMesHtml();w.eval("agDiaSel='"+amhI+"'");ok(/BUSCAR/.test(w._agMesHtml()),'o dia do prazo mostra a tarefa');
w.openStudyDetail('Q1','S1');w.eval("_calcSel={qid:'Q1',sid:'S1'};");w.eval("data.Q1.estudos[0].codigo='REFEITO';");w._calcRefazFicha();
ok(/REFEITO/.test(w.document.querySelector('.sd-codigo').textContent),'gravar o cálculo refaz a ficha aberta');

console.log('\n[relatório] rótulos');
const R=require('../vendor/relatorio-core.js'),fonte=fs.readFileSync(path.join(__dirname,'../vendor/relatorio-core.js'),'utf8');
ok(/tractor:'Trator'/.test(fonte)&&/lab:'Torre de Potter'/.test(fonte)&&!!R,'equipamento sai com nome, não com a chave');

console.log('\n[estatística] CSV com aspas');
const ap=fs.readFileSync(path.join(__dirname,'../estatistica/app.js'),'utf8'),pega=nm=>{const i=ap.indexOf('function '+nm+'(');let d=0,j=ap.indexOf('{',i);for(let k=j;;k++){if(ap[k]==='{')d++;else if(ap[k]==='}'&&!--d)return ap.slice(i,k+1);}};
const cx={};vm.createContext(cx);vm.runInContext(['detectarSeparador','parseTexto'].map(pega).join('\n')+'\n'+ap.slice(ap.indexOf('function separarLinha('),ap.indexOf('function parseTexto(')),cx);
ok(JSON.stringify(cx.parseTexto('a,b,c\n"1,5","x ""y""",3'))==='[["a","b","c"],["1,5","x \\"y\\"","3"]]','separador dentro das aspas não quebra a coluna');
ok(JSON.stringify(cx.parseTexto('a;b\n1,5;2'))==='[["a","b"],["1,5","2"]]','sem aspas, igual a antes');

console.log('\nLote 6.5.3: '+n+' verificações, '+falhas+' falhas.');process.exit(falhas?1:0);
