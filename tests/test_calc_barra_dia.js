/* A LEITURA DA BARRA VALE PARA O DIA DA COLETA.
 *
 * A coleta ficava guardada no aparelho por estudo, sem data: semanas depois, a
 * aplicação nova abria "✓ 200 L/ha" e a memória levava as leituras da anterior.
 * Agora volta a configuração (bicos, espaçamento, velocidade) e a leitura não.
 *
 * Rodar: node tests/test_calc_barra_dia.js
 */
process.chdir(require('path').join(__dirname,'..'));
const vm=require('vm'),fs=require('fs');
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }
const store={'iracema-v7':'{}'};
/* Abrir a calculadora num dia: aparelho com o mesmo armazenamento. */
function abrir(hoje){
  const c=require('./state-harness.cjs').createContext({store});
  for(const a of ['vendor/biocalc-campo-core.js','vendor/dose-core.js','vendor/aplicacao-core.js']) vm.runInContext(fs.readFileSync(a,'utf8'),c);
  c.todayISO=()=>hoje; c.save=function(){};
  vm.runInContext(`var st=normalizeStudy({id:'E',codigo:'E',numRepeticoes:4,metodoAplicacao:'co2',doseUnidade:'mL/ha',protocolo:{tamanhoParcela:'5x3 m',volumeCalda:'200 L/ha'},tratamentos:[{id:'T1',produto:'A',dose:'500 mL/ha'}]});
    data={Q1:{estudos:[st]}}; _calcSel={qid:'Q1',sid:'E'}; _calcBarraReset(); _calcBarraAberta=true;`,c);
  return s=>vm.runInContext(s,c);
}
const coletar=r=>r(`_calcBarraCampo('bicos','2'); _calcBarraCampo('espacamento','0,5'); _calcBarraCampo('velocidade','3,6'); _calcBarraCampo('tempoS','30'); _calcBarraCampo('taxaAlvo','200');
  for(var i=0;i<2;i++) for(var j=0;j<3;j++) _calcBarraLeitura(i,j,'300');`);

let r=abrir('2026-11-01'); coletar(r);
ck(/200 L\/ha/.test(r('calcBarraResumo()')),'dia da coleta: '+r('calcBarraResumo()'));
ck(r('calcBarraCfg().coletaEm')==='2026-11-01','a memória leva o dia da coleta');
r=abrir('2026-11-01');
ck(r('!!calcBarraCfg()')&&/200 L\/ha/.test(r('calcBarraResumo()')),'reabrir no mesmo dia conserva a coleta');

r=abrir('2026-12-26');
ck(/^não calibrada/.test(r('calcBarraResumo()')),'55 dias depois: '+r('calcBarraResumo()'));
ck(r('calcBarraCfg()')===null,'nada de calibração antiga na memória da aplicação nova');
ck(r(`var b=_calcBarraEstado(); [b.bicos,b.espacamento,b.velocidade,b.taxaAlvo].join('|')`)==='2|0,5|3,6|200','bicos, espaçamento, velocidade e taxa continuam');
ck(/Leituras de 01\/11\/2026 não entram/.test(r('calcBarraHtml()')),'a tela diz de que dia eram as leituras');
r(`_calcBarraCampo('velocidade','4');`);
r=abrir('2026-12-26');
ck(r('calcBarraCfg()')===null,'mexer na configuração hoje não ressuscita a leitura antiga');
coletar(r); ck(r('calcBarraCfg().coletaEm')==='2026-12-26'&&!/não entram/.test(r('calcBarraHtml()')),'coleta nova vale, com a data de hoje');

/* Rascunho gravado pela versão anterior: tem leitura, não tem dia. */
store['agracta-calc-barra-E']=JSON.stringify({bicos:'2',espacamento:'0,5',velocidade:'3,6',tempoS:'30',taxaAlvo:'200',leiturasBico:[['300','300','300'],['300','300','300']]});
r=abrir('2026-12-26');
ck(r('calcBarraCfg()')===null&&/Leituras sem data não entram/.test(r('calcBarraHtml()')),'leitura sem data, de versão antiga, não entra');

console.log('\n'+p+' ok'+(f?', '+f+' com falha':''));
process.exit(f?1:0);
