/* RESTAURAR POR ARQUIVO NÃO ENCOLHE A TRILHA
 *   node tests/test_importar_backup_trilha.js
 * O arquivo trazia a trilha do dia do backup: correção e exclusão feitas depois
 * sumiam, e a restauração não era registrada. Restaurar no aparelho já fazia certo. */
'use strict';
const assert=require('assert'),vm=require('vm'),P=require('./_planilha_real.cjs');
let n=0; const ok=(c,m)=>{ assert.ok(c,m); n++; console.log('  ok   '+m); };
const dorme=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const s=P.estudo({nt:2}); s.audit=[{ts:1,action:'Criação do Estudo',details:'x'}];
  const p=P.estudo({nt:2,s:{id:'S2',codigo:'EST-2'}}); p.audit=[{ts:1,action:'Criação do Estudo',details:'y'}];
  const c=P.novo([s,p]); for(const e of c.__d.Q1.estudos) c.normalizeStudy(e);
  c._papelPermite=()=>true; c._papelPermiteMudanca=()=>true; c.safetyBackup=()=>true; c.cloudState=()=>({data:P.J(c.__d)});
  c._restoreGeneration=()=>1; c._markStateRestored=()=>{}; c.Blob=function(){}; 
  const backup=JSON.stringify({_iracema:true,data:c.__d});
  const vivo=()=>vm.runInContext('data',c).Q1.estudos;
  vivo()[0].avaliacoes[0].notas.T1R1.Severidade='77';
  c.logStudyAuditInObject(vivo()[0],'Correção de nota','T1a: 11 → 77'); c.logStudyAuditInObject(vivo()[0],'Avaliação excluída','AV 2');
  const importa=async t=>{ c.alertas.length=0; await c.importData({target:{files:[{name:'backup.json',texto:t}],value:'x'}}); await dorme(20); };
  await importa(backup);
  let a=vivo()[0];
  ok(a.avaliacoes[0].notas.T1R1.Severidade==='11'&&/importado com sucesso/.test(c.alertas.join()),'os dados voltam aos do arquivo');
  ok(a.audit.map(e=>e.action).join()==='Criação do Estudo,Correção de nota,Avaliação excluída,Restauração de dados','a trilha mantém o que houve depois do backup e registra a restauração');
  ok(/Backup importado do arquivo backup\.json/.test(a.audit[3].details),'a linha diz o arquivo');
  ok(vivo()[1].audit.length===1,'estudo igual ao do arquivo não ganha linha');
  await importa(backup); ok(vivo()[0].audit.length===4,'importar de novo o mesmo arquivo não repete nem perde linha');
  const antigo=P.J(JSON.parse(backup).data); await importa(JSON.stringify(antigo)); ok(vivo()[0].audit.length>=4,'vale também para o formato antigo, só com os dados');
  antigo.Q9={estudos:'lixo'}; const antes=vivo()[0].audit.length; await importa(JSON.stringify(antigo)); ok(vivo()[0].audit.length>=antes&&Array.isArray(vm.runInContext('data',c).Q9.estudos),'quadra com lista de estudos inválida não derruba a trilha');
  console.log('test_importar_backup_trilha: '+n+' ok');
})().catch(e=>{ console.error(e); process.exit(1); });
