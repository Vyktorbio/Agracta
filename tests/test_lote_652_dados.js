/* Planilha, dose, estoque, solo e bancada (lista única da revisão de 26/12).
 * Rodar: node tests/test_lote_652_dados.js  (precisa de jsdom; sem ele, PULADO)
 */
'use strict';
const w=require('./_app_jsdom.cjs')();
if(!w){console.log('PULADO: jsdom não está instalado.');process.exit(0);}
let n=0,falhas=0;const ok=(c,m)=>{n++;if(c)console.log('  ok    '+m);else{falhas++;console.log('  FALHA '+m);}};
let avisos=[];w._avisoApp=(t,x)=>avisos.push(t+': '+x);w._stxToast=t=>avisos.push(t);w.alert=t=>avisos.push(t);
let pedidos=[];w._formulario=(o,cb)=>pedidos.push({o,cb});
const grade=(aoa,l,c,vs)=>{while(aoa.length<=l)aoa.push([]);vs.forEach((v,i)=>{aoa[l][c+i]=v;});};

console.log('\n[planilha] DAT, DAE, data impossível');
ok(w._protoDataDA('7','T','2026-12-01',14,{numAplicacoes:3})==='2026-12-08','7 DAT conta da primeira aplicação');
ok(w._protoDataDA('14','B','2026-12-01',14,{numAplicacoes:3})==='2026-12-29','14 DAB conta da aplicação B');
ok(w._protoDataDA('30','E','2026-12-01',14,{numAplicacoes:3})==='','30 DAE sem data de emergência não inventa data');
ok(w._protoDataDA('30','E','2026-12-01',14,{numAplicacoes:3,emergencia:'2026-11-01'})==='2026-12-01','30 DAE conta da emergência');
ok(w._protoIso('31/02/2026')===''&&w._protoIso('12/25/2026')===''&&w._protoIso('29/02/2028')==='2028-02-29','31/02 e mês 25 não são data; 29/02 de bissexto é');
ok(w._impDateISO('31/02/2026')===''&&w._impDateISO('01/03/2026')==='2026-03-01','o mesmo na criação do estudo');
ok(w._protoVariableTitle('AVALIAÇÃO — Produtividade (kg/ha) · 10/12/2026',0)==='Produtividade (kg/ha)','a barra do nome da variável fica');

console.log('\n[planilha] seis repetições, nota em texto e testemunha');
const mod=(reps)=>{const a=[],larg=reps+4;grade(a,0,0,['Data de início (1ª aplicação)','31/02/2026']);grade(a,1,0,['Número de Repetições:',reps]);
  grade(a,4,0,['Nº','Tratamentos','Ingrediente Ativo','Concentração','Dose (L/ha)','g i.a.','Nº de Aplicações','Intervalo','Volume','Adjuvante']);
  grade(a,5,0,[1,'Controle','','','','',2,14,150,'']);grade(a,6,0,[2,'Prod A','ia','','0,5','',2,14,150,'']);
  [['Sev (%)','10/12/2026'],['Peso (kg/ha)','20/12/2026']].forEach((v,b)=>{const c=11+b*larg;grade(a,3,c,['AVALIAÇÃO — '+v[0]+' · '+v[1]]);
    grade(a,4,c,['Trat.'].concat('abcdefgh'.slice(0,reps).split(''),['média','E%','']));
    [1,2].forEach(t=>grade(a,4+t,c,[t].concat(Array.from({length:reps},(_,i)=>b*100+t*10+i),[99,88,'a'])));});return a;};
let a6=mod(6);a6[6][14]='NA';a6[6][15]=105;
let p=w.parseStudyProtocolRows(a6,'t');
ok(p.avaliacoes.length===2,'duas avaliações, sem avaliação inventada da média ('+p.avaliacoes.length+')');
const s0=p.avaliacoes[0].notas;
ok(String(s0.T1R6['Sev (%)'])==='15'&&String(p.avaliacoes[1].notas.T2R6['Peso (kg/ha)'])==='125','a 6ª repetição entra na avaliação certa');
ok(!s0.T2R3&&!s0.T2R4&&/NA/.test(p.avisoGrade)&&/105/.test(p.avisoGrade),'"NA" e 105% ficam fora, com aviso: '+p.avisoGrade);
ok(p.avisos.some(x=>/não existe/.test(x)&&/31\/02\/2026/.test(x)),'data impossível avisada');
ok(w.parseStudyProtocolRows(mod(4),'t').avaliacoes[1].notas.T2R4['Peso (kg/ha)']===123,'o modelo de 4 repetições continua igual');

console.log('\n[planilha] exportar e ler de volta');
w.eval(`QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};data={Q1:{cultura:'soja',estudos:[]}};`);
const est={id:'S1',codigo:'TESTE-X',numRepeticoes:4,desenho:'dbc',dataInicio:'2026-12-01',doseUnidade:'L/ha',aplicacoes:[],audit:[],
  tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'Prod A',ingredienteAtivo:'azoxistrobina',concentracao:'250 g/L',dose:'0,5',concentracaoAtivo:'125',adjuvante:'Óleo 0,5%',volume:'150'}],
  avaliacoes:Array.from({length:23},(_,i)=>({id:'a'+i,data:'2026-12-'+String(i+2).padStart(2,'0'),variaveis:['Sev (%)'],tipos:{},notas:{T1R1:{'Sev (%)':'40'},T2R1:{'Sev (%)':'5'}}}))};
w.eval('data.Q1.estudos').push(est);
const tsv=w.buildStudyModelo('Q1',est,{paraColar:true}),lin=tsv.split('\n').map(x=>x.split('\t'));
const t2=lin.find(r=>r[1]==='Prod A');
ok(t2&&t2[2]==='azoxistrobina'&&/250/.test(t2[3])&&t2[5]==='125'&&/Óleo/.test(t2[9]),'ativo, concentração, g i.a. e adjuvante saem: '+(t2||[]).slice(0,10).join(' | '));
ok((tsv.match(/AVALIAÇÃO —/g)||[]).length===23,'as 23 avaliações saem, sem corte em 20');
ok(w.parseStudyProtocolRows(lin,'t').avaliacoes.length===23,'e voltam');

console.log('\n[ARM] mistura');
const arm=w.ArmCore||w.ARMCore;
const e=arm.montar({estudo:{codigo:'X',reps:1,doseUnidade:'L/ha'},tratamentos:[{num:1,id:'T1',produto:'A + B',dose:'0,5 + 0,3 L/ha'},{num:2,id:'T2',produto:'C',dose:'1.000 mL/ha'}],
  parcelas:[{key:'T1R1',tratId:'T1',tratNum:1,rep:1},{key:'T2R1',tratId:'T2',tratNum:2,rep:1}],avaliacoes:[],aplicacoes:[]});
const tr=e.abas.find(x=>x.nome==='Tratamentos').aoa;
ok(tr[1][5]===null&&tr[1][6]==='0,5 + 0,3 L/ha'&&tr[2][5]===1000,'mistura fica em texto e 1.000 é mil');
ok(e.avisos.some(x=>/Tratamento 1: dose de mistura/.test(x)),'com aviso');

console.log('\n[CSV] texto que viraria fórmula');
const csvE=w.EtiquetasCore.csv([{tipo:'x',codigo:'=1+1',linhas:['-2,5','@a','','']}]);
ok(/'=1\+1/.test(csvE)&&/;-2,5;'@a/.test(csvE),'= e @ com apóstrofo, número negativo igual');

console.log('\n[número] ponto de milhar digitado');
ok(w._arenaDoseValor('1.500 g/ha')===1500&&w._arenaDoseValor('0.125 L')===0.125&&w._arenaDoseValor('7 + 0,2%')===7,'arena: 1.500 é mil e quinhentos');
ok(w._itemNumero('1.500')===1500&&w._itemNumero(1.125)===1.125&&w._itemNumero('1,5')===1.5,'lote: idem, e número gravado não muda');
ok(w.doseTextoDe({doseUnidade:'L/ha'},'1,5 + 0,2%')==='1,5 L/ha + 0,2%','rótulo sem "% L/ha"');
ok((w.DoseCore.ativosDe('glifosato 480 g/L (48% m/v)')[0]||{}).valor===480,'480 g/L (48% m/v) usa o g/L');

console.log('\n[chuva] janela aberta, e aplicação do mesmo dia');
const hoje=w.todayISO();
w.eval('data.Q1.estudos')[0].aplicacoes=[{id:'p1',data:hoje,hora:'00:00'}];pedidos=[];w.eval("curV='Q1';curSid='S1';");
w.posManual('Q1','S1','p1');pedidos[0].cb({mm:'0',horas:'48',primeira:'',obs:''});
let pos=w.eval('data.Q1.estudos[0].aplicacoes[0].pos');
ok(pos&&pos.completa===false&&!/^não choveu/.test(w.posResumo(pos)),'0 mm no dia: '+(pos&&w.posResumo(pos)));
const sj={aplicacoes:[{id:'x1',data:'2026-12-01'},{id:'x2',data:'2026-12-15',hora:'15:00'}]};
ok(w.janelaAplicacaoAnterior(sj,{data:'2026-12-15',hora:'08:00'}).id==='x1','leitura da manhã usa a aplicação anterior');
ok(w.janelaAplicacaoAnterior(sj,{data:'2026-12-15',hora:'17:00'}).id==='x2','leitura da tarde usa a do dia');

console.log('\n[estoque] solução-mãe');
const memM={contexto:'laboratorio',entradas:{fonteTipo:'mae'},tratamentos:[{id:'T1',produtoMl:5,liberado:true}]},tl=[{id:'T1',loteRef:{itemId:'i',loteId:'l'}}],lt={l:{id:'l',saldo:997,unidade:'mL'}};
let pl=w.ConsumoCore.planejar({memoria:memM,tratamentos:tl,lotes:lt});
ok(!pl.baixas.length&&/solução-mãe/.test((pl.semPreparo[0]||{}).motivo||''),'não baixa mL de solução do lote do produto, e diz por quê');
memM.entradas.fonteTipo='gL';ok(w.ConsumoCore.consumosDaMemoria(memM).length===1,'nas outras fontes a baixa continua');

console.log('\n[solo] abaixo do limite de detecção');
const campos={soloAnData:'2026-12-01',soloAnLab:'L',soloAnProf:'20'};let val='<0,12';
w._soloVal=k=>k==='soloAn_B'?val:(campos[k]||'');w.soloCancelarAnalise=()=>{};
avisos=[];w.soloSalvarAnalise('Q1');let an=w.eval('data.Q1.solo.analises')[0];
ok(an.resultados.B===0.12&&an.abaixoDoLimite[0]==='B','"<0,12" guarda o limite, marcado');
avisos=[];val='n.d.';w.soloSalvarAnalise('Q1');ok(w.eval('data.Q1.solo.analises').length===1&&avisos.some(x=>/Não é número/.test(x)),'outro texto é recusado');

console.log('\n[bancada] a posição não muda com a primeira nota');
const b={id:'B1',randomizado:true,numRepeticoes:4,desenho:'dic',tratamentos:['T1','T2','T3','T4'].map(id=>({id,produto:id})),avaliacoes:[]};
const o1=w.bancadaPotes(b).potes.map(x=>x.key).join();
b.avaliacoes=[{id:'a',data:'2026-12-20',notas:{T1R1:{M:'1'}},notasMeta:{T1R1:{M:{ts:Date.UTC(2026,11,20)}}}}];
const o2=w.bancadaPotes(b).potes.map(x=>x.key).join();
b.avaliacoes[0].notasMeta.T1R1.M.ts=Date.UTC(2026,10,1);b.avaliacoes[0].data='2026-11-01';
const o3=w.bancadaPotes(b).potes.map(x=>x.key).join();
ok(o1===o2,'mesma ordem antes e depois da nota');ok(o3!==o1&&/^T1R1,T1R2/.test(o3),'bancada montada antes do sorteio continua em ordem');

console.log('\n[estatística] testemunha do estudo na curva de tempo, e o que invalida o cálculo guardado');
w.eval("_bioestatPump=function(){};_bioestatEnsureFrame=function(){};_bioestatStatusNaTela=function(){};_bioAutoQueue=[];");
const sv={id:'V1',codigo:'V',numRepeticoes:2,desenho:'dic',doseUnidade:'L/ha',tratamentos:[{id:'T1',produto:'A'},{id:'T2',produto:'B'},{id:'T3',produto:'Testemunha',testemunha:true}],avaliacoes:[],aplicacoes:[{id:'p',data:'2026-12-01'}]};
w._bioestatEnfileirar('Q1','V1',sv,'Q1|V1','s',[],{},[{jobKey:'k',variavel:'Mortos',unidade:'dias',aoa:[]}],[]);
const it=w.eval('_bioAutoQueue')[0];ok(it&&it.payload.modo==='tempo'&&it.payload.controle==='T3','a curva de tempo recebe a testemunha do estudo (T3), não o 1º tratamento');
sv.tratamentos[2].testemunha=false;ok(w._bioestatTestemunhaBase(sv)==='','sem testemunha marcada, nenhuma é inventada');sv.tratamentos[2].testemunha=true;
const sg=()=>w._bioestatSignature(sv),g0=sg();sv.doseUnidade='mL/ha';const g1=sg();sv.doseUnidade='L/ha';sv.aplicacoes[0].data='2026-12-05';const g2=sg();sv.aplicacoes[0].data='2026-12-01';
ok(g1!==g0,'mudar a unidade da dose refaz o cálculo');ok(g2!==g0,'mudar a data da aplicação refaz o cálculo');ok(sg()===g0,'sem mudança, o guardado vale');

console.log('\nLote 652, dados: '+n+' verificações, '+falhas+' falhas.');process.exit(falhas?1:0);
