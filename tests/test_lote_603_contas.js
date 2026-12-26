/* Lote 6.0.3 — números e registros errados (testadores 26/12).
 * D3: "Valores completos" contava a variável que não era para avaliar naquela
 *     data ("60 de 60" com 40 lançados) e "Dados individuais" punha "Ausente".
 * Rodar: node tests/test_lote_603_contas.js
 */
'use strict';
const AC=require('../vendor/avaliacao-core.js');
global.ProtocoloAvaliacaoCore=undefined;
const R=require('../vendor/relatorio-core.js');
let n=0,falhas=0;const ok=(c,m)=>{n++;if(c)console.log('  ok    '+m);else{falhas++;console.log('  FALHA '+m);}};

console.log('\n[D3] variável não prevista fora da conta');
const T=['T1','T2','T3','T4','T5'],notas1={},notas2={};
T.forEach(t=>{for(let r=1;r<=4;r++){notas1[t+'R'+r]={'Severidade (%)':'10','Fitotoxicidade (%)':'0'};notas2[t+'R'+r]={'Severidade (%)':'20','Produtividade (kg/ha)':'3000'};}});
delete notas2.T2R3;
const vars=['Severidade (%)','Produtividade (kg/ha)','Fitotoxicidade (%)'];
const st={id:'S',codigo:'TESTE-603',numRepeticoes:4,tratamentos:T.map(t=>({id:t,produto:'P'+t})),
  parcelasPerdidas:[{key:'T2R3',desde:'2026-12-19'}],
  avaliacoes:[
    {id:'a1',data:'2026-12-12',variaveis:vars,tipos:{'Produtividade (kg/ha)':'numero'},varcfg:{'Produtividade (kg/ha)':{naoAvaliar:true}},notas:notas1},
    {id:'a2',data:'2026-12-19',variaveis:vars,tipos:{'Produtividade (kg/ha)':'numero'},varcfg:{'Fitotoxicidade (%)':{naoAvaliar:true}},notas:notas2}]};
const p1=AC.avaliacao(st,st.avaliacoes[0]),p2=AC.avaliacao(st,st.avaliacoes[1]);
ok(p1.filled===40&&p1.total===40&&p1.complete,'AV 1: 40 de 40, completa (veio '+p1.filled+' de '+p1.total+')');
ok(p2.filled===38&&p2.total===38&&p2.complete,'AV 2: 38 de 38 com a parcela perdida (veio '+p2.filled+' de '+p2.total+')');
const meio=JSON.parse(JSON.stringify(st));delete meio.avaliacoes[0].notas.T1R1['Severidade (%)'];
const pm=AC.avaliacao(meio,meio.avaliacoes[0]);
ok(pm.filled===39&&pm.total===40&&!pm.complete,'falta de nota prevista continua pendente: 39 de 40');
const tudoNa={id:'S2',numRepeticoes:1,tratamentos:[{id:'T1'}],avaliacoes:[{id:'x',data:'2026-12-12',variaveis:['A'],varcfg:{A:{naoAvaliar:true}},notas:{}}]};
ok(AC.avaliacao(tudoNa,tudoNa.avaliacoes[0]).complete===true,'avaliação toda não prevista continua contando como concluída (como antes)');
const naTrat={id:'S3',numRepeticoes:2,tratamentos:[{id:'T1'},{id:'T2'}],avaliacoes:[{id:'x',data:'2026-12-12',variaveis:['A'],varcfg:{A:{naTratamentos:['T1']}},notas:{T2R1:{A:'3'},T2R2:{A:'4'}}}]};
const pt=AC.avaliacao(naTrat,naTrat.avaliacoes[0]);
ok(pt.filled===2&&pt.total===2&&pt.complete,'tratamento fora da variável não entra na conta: 2 de 2');

console.log('\n[D3] relatório');
const proj={codigo:'TESTE-603',sid:'S',qid:'Q',tratamentos:st.tratamentos,resultados:[],
  avaliacoes:st.avaliacoes.map(a=>({id:a.id,progresso:AC.avaliacao(st,a)}))};
const ctx={projection:proj,study:st,context:{}};
const secs=R.sections(ctx,R.data(ctx));
const av=secs.find(s=>s.title==='Avaliações');
const l1=av.rows[0].join(' | '),l2=av.rows[1].join(' | ');
ok(/40 de 40/.test(l1)&&/38 de 38/.test(l2),'"Valores completos" diz 40 de 40 e 38 de 38');
ok(!/Produtividade/.test(av.rows[0][2])&&!/Fitotoxicidade/.test(av.rows[1][2]),'a variável não prevista sai da lista da data: "'+av.rows[0][2]+'" / "'+av.rows[1][2]+'"');
const di=secs.find(s=>s.title==='Dados individuais das parcelas');
const prod1=di.rows.filter(r=>/Produtividade/.test(r[0])&&/12\/12|AV ?1|a1/.test(r[0]));
ok(prod1.length>0&&prod1.every(r=>r[5]==='Não prevista'),'Produtividade da AV 1 sai "Não prevista", não "Ausente" ('+(prod1[0]||[])[5]+')');
const prot={...st,avaliacaoProtocolo:{variaveis:[{nome:'Produtividade (kg/ha)',datas:['2026-12-19']}]},avaliacoes:[{...st.avaliacoes[0],varcfg:{}}]};
const d2=R.data({projection:proj,study:prot,context:{}});
ok(d2.observacoes.filter(r=>r.variavel==='Produtividade (kg/ha)').every(r=>r.estado==='nao_prevista'),'avaliação gravada antes do protocolo: a data do protocolo decide');

console.log('\nLote 6.0.3 contas: '+n+' verificações, '+falhas+' falhas.');
process.exit(falhas?1:0);
