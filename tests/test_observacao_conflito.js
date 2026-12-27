/* Duas observações escritas sem uma ver a outra: os botões "Juntar as duas" e "Descartar esta",
 * na avaliação e na aplicação, clicados na folha montada pelo app.
 * A mescla que cria o conflito está em test_avaliacao_campos_colega.js e test_aplicacao_campos_colega.js.
 * Rodar: node tests/test_observacao_conflito.js  (precisa de jsdom; sem ele, PULADO)
 */
'use strict';
let n=0,falhas=0;const ok=(c,m)=>{n++;if(c)console.log('  ok    '+m);else{falhas++;console.log('  FALHA '+m);}};
const w=require('./_app_jsdom.cjs')();if(!w){console.log('PULADO: jsdom não está instalado.');process.exit(0);}
process.on('unhandledRejection',e=>{if(!/IndexedDB/.test(String(e))){console.error(e);process.exit(1);}}); /* o jsdom não tem IndexedDB */
let avisos=[];w._stxToast=t=>avisos.push(t);w.alert=t=>avisos.push(String(t));w.confirm=()=>true;w._papelPermite=()=>true;w._papelPermiteMudanca=()=>true;
const doc=w.document;
const base=(extra)=>{w.eval(`QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};localAtivo='l';_authUser={email:'v@x.com',displayName:'V'};
 data={Q1:{cultura:'soja',estudos:[{id:'S1',codigo:'TESTE-OBS',tipoEstudo:'Eficácia',numRepeticoes:2,desenho:'dbc',dataInicio:'2026-12-01',tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'A',dose:'1 L/ha'}],
 aplicacoes:[{id:'p1',data:'2026-12-01',hora:'08:00',bbch:'',obs:'da bia',obsConflito:{txt:'da ana <b>',em:5},_ts:9}],
 avaliacoes:[{id:'a1',data:'2026-12-10',obs:'da bia',obsConflito:{txt:'da ana <b>',em:5},variaveis:['Sev'],tipos:{Sev:'pct'},notas:{T1R1:{Sev:'40'},T2R1:{Sev:'10'},T1R2:{Sev:'42'},T2R2:{Sev:'12'}},_ts:9}],audit:[]}]}};
 curV='Q1';curSid='S1';_avReopen=null;_avBase=null;draftAv=null;draftAp=null;${extra||''}`);return w.eval('data.Q1.estudos[0]');};
const bot=t=>[...doc.querySelectorAll('[data-obs-conflito] button')].find(b=>b.textContent===t);
const toca=t=>w.eval(bot(t).getAttribute('onclick')); /* o jsdom do app não liga o onclick do HTML */
const trilha=()=>w.eval('data.Q1.estudos[0].audit').filter(e=>e.action==='Observação em conflito');

console.log('\n[avaliação]');
for(const junta of [true,false]){
  let s=base();w.openStudyEditAvaliacao('a1');
  ok(/da ana <b>/.test(doc.querySelector('[data-obs-conflito]').textContent)&&!doc.querySelector('[data-obs-conflito] b b'),'a outra observação aparece como texto');
  doc.getElementById('vObs').value='da bia, com mais';
  toca(junta?'Juntar as duas':'Descartar esta');
  const a=w.eval('data.Q1.estudos[0].avaliacoes[0]'),t=trilha(),quer=junta?'da bia, com mais\nda ana <b>':'da bia, com mais';
  ok(a.obs===quer&&!a.obsConflito&&a._ts>9,(junta?'juntar':'descartar')+': fica '+JSON.stringify(a.obs));
  ok(!doc.querySelector('[data-obs-conflito]')&&doc.getElementById('vObs').value===quer,'o aviso some e o campo mostra o que ficou');
  ok(t.length===1&&/da ana/.test(t[0].details)&&(junta?/juntadas/:/descartada/).test(t[0].details)&&t[0].avid==='a1','a trilha guarda o texto');
  ok(a.notas.T1R1.Sev==='40'&&a.notas.T2R2.Sev==='12','as notas não mudam');
}
base("data.Q1.estudos[0].avaliacoes[0].carimbo={rubrica:'V',por:'v@x.com',em:'2026-12-11T10:00:00Z'};");
w.openStudyEditAvaliacao('a1');
ok(doc.querySelector('[data-obs-conflito]')&&!bot('Juntar as duas'),'assinada: mostra o aviso sem os botões');

console.log('\n[aplicação]');
const salva=async()=>{await w.saveAplicacao();await new Promise(r=>setTimeout(r,30));};
(async()=>{
for(const junta of [true,false]){
  base();w.openStudyEditAplicacao('p1');
  toca(junta?'Juntar as duas':'Descartar esta');
  let p=w.eval('data.Q1.estudos[0].aplicacoes[0]');
  ok(p.obsConflito&&p.obs==='da bia','antes de salvar nada muda');
  await salva();p=w.eval('data.Q1.estudos[0].aplicacoes[0]');const t=trilha();
  ok(p.obs===(junta?'da bia\nda ana <b>':'da bia')&&!p.obsConflito,(junta?'juntar':'descartar')+': fica '+JSON.stringify(p.obs)+' '+avisos.slice(-1));
  ok(t.length===1&&/da ana/.test(t[0].details)&&t[0].aplicacao==='p1','a trilha guarda o texto');
}
base();w.openStudyEditAplicacao('p1');toca('Descartar esta');w.closeEventEdit();w.openStudyEditAplicacao('p1');
ok(!!bot('Juntar as duas'),'fechar sem salvar: a escolha não fica valendo');
await salva();ok((w.eval('data.Q1.estudos[0].aplicacoes[0]').obsConflito||{}).txt==='da ana <b>','salvar sem escolher mantém a outra observação à vista');
console.log(`\nObservação em conflito: ${n} verificações, ${falhas} falhas.`);process.exit(falhas?1:0);
})();
