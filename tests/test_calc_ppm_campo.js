/* ESTUDO EM PPM NÃO VIRA RECEITA EM L/HA NA CALCULADORA DE CAMPO.
 *
 * O QUE ESTE TESTE PROTEGE
 *
 * Um bioensaio de bancada em ppm aberto na calculadora de aplicação (campo)
 * tinha a dose lida como L/ha: "100 ppm" saía "Prod 1,2 L" por frasco — uma
 * receita errada com cara de certa. A calculadora de campo não calcula ppm;
 * agora ela diz isso e aponta a de laboratório, sem receita nenhuma.
 *
 * Rodar: node tests/test_calc_ppm_campo.js
 */
process.chdir(require('path').join(__dirname,'..'));
const fs=require('fs'),vm=require('vm');
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }

function rodar(doseModo,lab){
  const c=require('./state-harness.cjs').createContext();
  vm.runInContext(fs.readFileSync('vendor/biocalc-campo-core.js','utf8'),c,{filename:'vendor/biocalc-campo-core.js'});
  const els={calcResults:{innerHTML:''},calcLen:{value:'10'},calcWid:{value:'3'},calcPlots:{value:'4'},calcVol:{value:'200'},calcDead:{value:'0'},calcBottles:{value:'1'}};
  const origDoc=c.document;
  c.document=new Proxy({},{get(t,k){ if(k==='getElementById') return id=>els[id]||origDoc.getElementById(id); if(k==='querySelector') return ()=>null; return origDoc[k];}});
  c.__modo=doseModo;
  if(lab!=null) c.isQuadraLab=()=>lab;
  vm.runInContext(`
var st=normalizeStudy({id:'E1',codigo:'LAB1',doseModo:__modo,tratamentos:[{id:'T1',produto:'Test',testemunha:true,dose:'0'},{id:'T2',produto:'Prod',dose:__modo==='ppm'?'100':'1 L/ha'}],numRepeticoes:4,aplicacoes:[],avaliacoes:[]});
data={LAB:{estudos:[st]}}; _calcSel={qid:'LAB',sid:'E1'}; _calcAba='T2'; _calcCompute();`,c);
  return els.calcResults.innerHTML;
}

console.log('\n--- Estudo em ppm ---');
{
  const h=rodar('ppm',true), txt=h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  ck(/calculadora de laborat/i.test(txt),'aponta a calculadora de laboratório');
  ck(!/PREPARAR|Por frasco|L\/ha/.test(txt),'nenhuma receita, nenhum L/ha');
  ck(/openCalcLab\('LAB','E1'\)/.test(h),'quadra de laboratório: botão abre a calculadora de laboratório neste estudo');
}
{
  const h=rodar('ppm',false);
  ck(!/openCalcLab/.test(h) && /calculadora de laborat/i.test(h),'quadra de campo: explica sem botão que não abriria nada');
}

console.log('\n--- Estudo de campo segue igual ---');
{
  const txt=rodar('campo',false).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  ck(/PREPARAR/.test(txt) && /Por frasco/.test(txt),'dose por área continua com receita');
}

console.log('');
if(f){ console.log('FALHA: '+f+' de '+(f+p)+' checagens'); process.exit(1); }
console.log('todas as '+p+' checagens passaram');
