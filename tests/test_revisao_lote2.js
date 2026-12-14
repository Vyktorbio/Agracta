/* REVISÃO (Claude Duet), LOTE 2: resultados.
 *  16 — testemunha com AACPD zero não derruba a análise (nem a prancha);
 *   9 — a prancha usa a MESMA testemunha da tela de resultados (studyTestemunha).
 *
 * Rodar: node tests/test_revisao_lote2.js
 */
'use strict';
const fs=require('fs'),vm=require('vm');
const Est=require('../estatistica.js');
let f=0,p=0; const ck=(c,n)=>{ if(c){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} };

console.log('--- 16: testemunha sem doença ---');
const lanc=[];
['T1','T2','T3'].forEach((t,it)=>[1,2,3].forEach(b=>[7,14].forEach(d=>lanc.push({trat:t,bloco:b,tempo:d,valor: t==='T1'?0:(it*2+b+d/7)}))));
let r=null, erro=null;
try{ r=Est.analisar({tratamentos:['T1','T2','T3'],blocos:[1,2,3],tempos:[7,14],lancamentos:lanc,testemunha:'T1',transformacao:'sqrt'}); }catch(e){ erro=e; }
ck(!erro, 'analisar não lança com a AACPD da testemunha em zero'+(erro?' ('+erro.message+')':''));
ck(r && r.eficacia.every(e=>e===null), 'eficácia fica nula em todos');
ck(r && r.semEficacia==='AACPD da testemunha igual a zero. Não é possível calcular a eficácia de Abbott.', 'e o motivo vem junto');
ck(r && !/doen/i.test(r.semEficacia||''), 'mensagem neutra: fitotoxicidade em 0% não vira "testemunha sem doença"');
ck(r && r.anova && r.letras.length===3, 'a ANOVA e as letras continuam');
r=Est.analisar({tratamentos:['T1','T2','T3'],blocos:[1,2,3],tempos:[7,14],
  lancamentos:lanc.map(l=>Object.assign({},l,{valor:l.trat==='T1'?20+l.bloco:l.valor})),testemunha:'T1',transformacao:'sqrt'});
ck(r.semEficacia===null && Number.isFinite(r.eficacia[1]), 'com doença na testemunha, a eficácia volta');

console.log('\n--- 9: a testemunha da prancha ---');
const app=fs.readFileSync('app.js','utf8');
function pega(n){ const i=app.indexOf('function '+n+'('); let j=i,d=0,v=false; for(;j<app.length;j++){ if(app[j]==='{'){d++;v=true;} else if(app[j]==='}'){ d--; if(v&&!d){j++;break;} } } return app.slice(i,j); }
const ctx={}; vm.createContext(ctx); vm.runInContext(pega('studyTestemunha'),ctx);
const s={testemunha:'T5',tratamentos:[{id:'T1',testemunha:true,papelControle:'positivo'},{id:'T2'},{id:'T5',testemunha:true}]};
ck(ctx.studyTestemunha(s)==='T5', 'padrão positivo marcado antes não vira a base');
const corpo=pega('_pranchaPayload');
ck(/studyTestemunha\(s\)/.test(corpo), 'a prancha pede a testemunha ao studyTestemunha');
ck(!/trats\.findIndex\(function\(t\)\{ return !!t\.testemunha; \}\)/.test(corpo), 'e não pega mais a 1ª marcada');
ck(/semTestemunha:\s*_semTest/.test(corpo), 'sem testemunha marcada, a prancha é avisada');
const pr=fs.readFileSync('prancha.html','utf8');
ck(/if\(h\.semTestemunha\) SEM_TESTEMUNHA = true/.test(pr) && /Nenhum tratamento está marcado como testemunha/.test(pr), 'e mostra o aviso');

console.log('\n--- 8: parcela perdida sai das análises ---');
{
  const c2={console}; vm.createContext(c2);
  vm.runInContext(fs.readFileSync('vendor/avaliacao-core.js','utf8'),c2);
  vm.runInContext(pega('_avNota'),c2);
  const st={parcelasPerdidas:[{key:'T1-2',desde:'2026-11-05',motivo:'trator'}]};
  const av=d=>({data:d,variaveis:['Sev'],notas:{'T1-2':{Sev:'12'},'T1-1':{Sev:'9'}}});
  const row={key:'T1-2',tratId:'T1',rep:2};
  ck(c2._avNota(av('2026-11-01'),row,'Sev',st)==='12','leitura de ANTES da perda continua valendo');
  ck(c2._avNota(av('2026-11-10'),row,'Sev',st)==='','leitura de 10/11 (perdida desde 05/11) sai da análise');
  ck(c2._avNota(av('2026-11-10'),{key:'T1-1',tratId:'T1',rep:1},'Sev',st)==='9','as outras parcelas não mudam');
  ck(c2._avNota(av('2026-11-10'),row,'Sev')==='12','sem o estudo (a grade), o valor gravado aparece como está');
  const desfeita={parcelasPerdidas:[{key:'T1-2',desde:'2026-11-05',desfeitaEm:'2026-11-12'}]};
  ck(c2._avNota(av('2026-11-10'),row,'Sev',desfeita)==='12','perda desfeita: a leitura volta');
  for(const nome of ['_bioestatAoa','_pranchaDatas','_pranchaPayload','_bioestatJobAoa','_avMeans','statDBC','buildStudyModelo']){
    ck(/_avNota\([^;]*,(s|study)\)/.test(pega(nome)), nome+' passa o estudo ao _avNota');
  }
  const form=pega('avParcelaPerdida');
  ck(/tem leituras em/.test(form),'o formulário recusa marcar perdida com leitura em avaliação posterior à data');
}

console.log('\n--- 18: série de doses na análise manual ---');
{
  const aoa=pega('_bioestatAoa');
  ck(/serie&&\(t\.papelControle==='sem_alvo'\|\|t\.papelControle==='positivo'\)\) return;/.test(aoa),'padrão positivo e sem alvo ficam fora da tabela, como no job automático');
}

console.log('\n'+(f?f+' FALHA(S)':p+' verificações, nenhuma falha.'));
process.exit(f?1:0);
