/* DOSE COM UNIDADE, IDA E VOLTA: exportar, gravar em disco, reler, importar e comparar
 *   node tests/test_planilha_dose.js
 * A dose saía sem unidade e voltava "g/ha" em tudo: 0,5 L/ha virava 0,5 g/ha. */
'use strict';
const assert=require('assert'),P=require('./_planilha_real.cjs');
let n=0; const ok=(c,m)=>{ assert.ok(c,m); n++; console.log('  ok   '+m); };
/* dose como se lê; o adjuvante em % não leva a unidade do estudo */
const TD=(c,s,d)=>c.doseTextoDe(s,d).replace(/%\s+m?[Lkg]+\/ha/g,'%');
const SEV=[[40,44,48,60],[20,25,28,39],[15,21,26,33],[10,16,19,30]];
const val=(i,r,v)=>v==='Massa'?[1.571,0.125,12.875,2.5][r-1]+i:SEV[i-1][r-1];
const vaiVolta=async(o,colar)=>{ const s=P.estudo(Object.assign({vars:['Severidade','Massa'],val},o)),c=P.novo([s]); let r;
  if(colar){ c.copyStudyModelo('Q1','S1'); r=P.importar(c,null,c.copiado); } else r=P.importar(c,await P.baixar(c));
  return {c,s:c.normalizeStudy(P.J(s)),v:c.normalizeStudy(r.estudo),r}; };
(async()=>{
  console.log('Doses com unidade');
  for(const colar of [false,true]) for(const [un,doses] of [['L/ha',['','0,5','1.125','1,5 + 0,2%']],['mL/ha',['','500','1.000','0.125']],['g/ha',['','250','12.5 g/ha','300']],['L/ha',['','0,5 kg/ha','2','100 mL/ha']]]){
    const {c,s,v,r}=await vaiVolta({doses,s:{doseUnidade:un}},colar), como=colar?'colada':'arquivo';
    const D=e=>JSON.stringify(e.tratamentos.map(t=>TD(c,e,t.dose)));
    assert.strictEqual(D(v),D(s),un+' '+como);
    ok(!/sem unidade/.test(r.previa),un+' ('+como+'): '+s.tratamentos.slice(1).map(t=>TD(c,s,t.dose)).join(' | '));
    assert.deepStrictEqual(P.notas(v),P.notas(s),'notas e variáveis '+como);
    assert.deepStrictEqual([v.numRepeticoes,v.numAplicacoes,v.intervaloDias,v.dataInicio,v.codigo],[4,2,14,'2026-11-01','EST-1']);
  }
  ok(true,'32 notas de 2 variáveis iguais, com 3 casas, nas 8 voltas');
  { const {v}=await vaiVolta({doses:['0','1','10','100'],s:{doseModo:'ppm',doseUnidade:''}}); ok(v.doseModo==='ppm'&&v.tratamentos[3].dose==='100','estudo em ppm volta em ppm'); }
  { const {v,r,c}=await vaiVolta({doses:['','0,5','1','2'],s:{doseUnidade:''}});
    ok(v.tratamentos[1].dose==='0,5'&&c.doseUnidadeDeclarada(v)===''&&c.doseUnidadePendente(v),'sem unidade declarada, volta sem unidade');
    ok(/Dose sem unidade na planilha: T2, T3, T4/.test(r.previa),'e a prévia avisa'); }
  {
    const pl=cab=>P.gravar([['Número de Estudo','X'],['Nº','Tratamentos','Ingrediente ativo','Concentração',cab],[1,'Testemunha','','',''],[2,'Prod A','','',0.5],[3,'Prod B','','',1.125],[4,'Prod C','','','2 kg/ha']]);
    let r=P.importar(P.novo(),pl('Dose\n(g/ha) (ml/ha)'));
    ok(r.estudo.tratamentos.map(t=>t.dose).join('|')==='|0,5|1,125|2 kg/ha'&&/sem unidade na planilha: T2, T3\./.test(r.previa),'cabeçalho com duas unidades não inventa g/ha');
    r=P.importar(P.novo(),pl('Dose (L/ha)'));
    ok(r.estudo.tratamentos.map(t=>t.dose).join('|')==='|0,5 L/ha|1,125 L/ha|2 kg/ha'&&!/sem unidade/.test(r.previa),'cabeçalho com uma unidade continua valendo');
    const w=P.noCadastro(P.novo(),P.estudo({s:{avaliacoes:[]}}),pl('Dose (mL/ha)'));
    ok(w.tratamentos[1].dose==='0,5 mL/ha','no cadastro a unidade do cabeçalho também entra');
    r=P.importar(P.novo(),P.gravar([['Número de Estudo','X'],['Nº','Tratamentos','Dose (g/ha ou mL/ha)'],[1,'Test',''],[2,'A',5]]));
    ok(r.estudo.tratamentos[1].dose==='5','"(g/ha ou mL/ha)" também são duas');
  }

  console.log('test_planilha_dose: '+n+' ok');
})().catch(e=>{ console.error(e); process.exit(1); });
