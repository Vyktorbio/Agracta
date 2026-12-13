/* Probit e logit da tela do laboratório (vendor/probit-core.js).
 *  - logit conferido contra máxima verossimilhança independente (scipy,
 *    Nelder-Mead + BFGS, covariância pela hessiana numérica), com e sem
 *    resposta natural; o probit já é conferido contra o PoloPlus pelo validate();
 *  - mortalidade que cai com a dose não devolve dose letal (antes saía DL10 > DL90).
 * Rodar: node tests/test_probit_logit.js */
'use strict';
const assert=require('node:assert/strict'),E=require('../vendor/probit-core.js');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;console.log('  ok    '+m);};
const perto=(a,b,tol)=>Math.abs(a-b)<=tol*Math.max(Math.abs(b),1e-9);
const rows=t=>t.map(([dose,n,r])=>({dose,n,r}));
const v=E.validate();
ok(v.passed,'probit: autoteste contra o PoloPlus (Robertson et al., 2007) aprovado');

const casos=[
  {nome:'Fairfax (sem resposta natural)',d:[[0,30,0],[2,48,12],[3,50,15],[5,50,31],[7,48,31],[10,59,52]],
   a:-2.63595,b:4.26624,C:0,se:[0.42917,0.61161],chi2:3.8529,ld:[[1.2672,0.302,2.0786],[4.1482,2.8674,5.5746],[13.5797,8.7831,46.3386]]},
  {nome:'simulado R2 (resposta natural estimada)',d:[[0,50,2],[0.5,30,1],[1,50,9],[2,50,22],[4,50,29],[8,30,21]],
   a:-1.59123,b:3.04204,C:0.03088,se:[0.28703,0.52014,0.02114],chi2:4.0749,ld:[[0.6321,0.0451,1.2675],[3.3349,1.9235,7.7612],[17.594,7.6268,510.6379]]},
];
for(const c of casos){
  const p=E.analyze([{name:'A',rows:rows(c.d)}],{model:'logit',lds:[10,50,90]}).preps[0];
  ok(perto(p.alpha,c.a,2e-3)&&perto(p.beta,c.b,2e-3)&&Math.abs(p.C-c.C)<2e-4,`logit ${c.nome}: intercepto, inclinação e resposta natural`);
  ok(c.se.every((s,i)=>perto(p.se[i],s,3e-3)),`logit ${c.nome}: erros padrão`);
  ok(perto(p.chi2,c.chi2,2e-3),`logit ${c.nome}: qui-quadrado`);
  ok(p.ld.every((L,i)=>perto(L.dose,c.ld[i][0],2e-3)&&perto(L.limits[0.95].lower,c.ld[i][1],5e-3)&&perto(L.limits[0.95].upper,c.ld[i][2],5e-3)),`logit ${c.nome}: DL10/50/90 e limites de 95%`);
}
// as duas ligações dão a mesma DL50 aproximada e inclinações na razão ~1,7 (logístico × normal)
const pr=E.analyze([{name:'A',rows:rows(casos[0].d)}],{model:'probit'}).preps[0], lo=E.analyze([{name:'A',rows:rows(casos[0].d)}],{model:'logit'}).preps[0];
ok(Math.abs(pr.ld[1].dose/lo.ld[1].dose-1)<0.03,'probit e logit: DL50 quase igual');
ok(lo.beta/pr.beta>1.5&&lo.beta/pr.beta<1.9,'logit: inclinação ~1,6–1,8 vezes a do probit');

for(const model of ['probit','logit']){
  const R=E.analyze([{name:'Invertida',rows:rows([[0,30,0],[1,30,25],[10,30,15],[100,30,5]])}],{model});
  ok(R.preps.length===0&&/inclinação negativa/.test(R.failed[0].error)&&/mortos/.test(R.failed[0].error),`${model}: mortalidade que cai com a dose não devolve dose letal e explica por quê`);
}
const R2=E.analyze([{name:'Boa',rows:rows(casos[0].d)},{name:'Invertida',rows:rows([[0,30,0],[1,30,25],[10,30,15],[100,30,5]])}],{model:'probit'});
ok(R2.preps.length===1&&R2.preps[0].name==='Boa'&&R2.failed.length===1,'com duas preparações, a boa continua analisada');
console.log('\n'+n+' verificações ok');
