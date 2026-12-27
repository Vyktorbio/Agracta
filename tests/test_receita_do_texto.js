/* DO TEXTO À RECEITA: NENHUM COMPONENTE SOME, NENHUMA UNIDADE MUDA.
 *
 * Ao acrescentar um item, o tratamento digitado vira receita. A conversão
 * pegava só a primeira dose: "Sankari + Silwet", "1,5 L/ha + 0,2%" perdia o
 * 0,2% e a calculadora liberava o preparo sem o Silwet. E reduzia toda unidade
 * a "/ha": 500 mL/100 L virava 500 mL/ha (3 mL em vez de 6).
 *
 * Rodar: node tests/test_receita_do_texto.js
 */
process.chdir(require('path').join(__dirname,'..'));
const vm=require('vm'),fs=require('fs');
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }

const c=require('./state-harness.cjs').createContext();
vm.runInContext(fs.readFileSync('vendor/biocalc-campo-core.js','utf8'),c);
vm.runInContext(fs.readFileSync('vendor/dose-core.js','utf8'),c);
c.renderStudyEditModal=c._seSyncTudo=c.save=function(){};
c.__al=[]; c.alert=m=>c.__al.push(String(m));
const campos={}; c.document={getElementById:id=>campos[id]||null};
vm.runInContext(`ITENS={}; var adj=itemNovo({nome:'Adjuvante Z',tipo:'adjuvante'}), sank=itemNovo({nome:'Sankari',tipo:'teste'}), duplo=itemNovo({nome:'Azoxi + Cipro SC',tipo:'teste'});`,c);

/* Preenche o compositor e confirma, como a pessoa faz. */
function acrescentar(trat,estudo){
  c.__t=Object.assign({id:'T1'},trat); c.__e=Object.assign({id:'E',doseUnidade:''},estudo||{});
  c.__al.length=0;
  campos.seCompItem0={value:vm.runInContext('adj.id',c)}; campos.seCompValor0={value:'0,3'}; campos.seCompUnidade0={value:'L/ha'};
  vm.runInContext(`workingStudy=__e; workingStudy.tratamentos=[__t]; seTratCompConfirmar(0);`,c);
  return {t:c.__t, comps:(c.__t.componentes||[]).map(x=>x.nome+'='+x.valor+' '+x.unidade), al:c.__al.slice()};
}

console.log('\n--- Mistura digitada ---');
{
  const r=acrescentar({produto:'Sankari + Silwet',dose:'1,5 L/ha + 0,2%'});
  ck(r.comps.join('; ')==='Sankari=1.5 L/ha; Silwet=0.2 % v/v; Adjuvante Z=0.3 L/ha','os dois produtos seguem, com a sua dose: '+r.comps.join('; '));
  const m=c.BioCalculoCampo.calculateMixture({components:c.BioCalculoCampo.parseStructuredComponents(r.t.componentes,'').components,carrier:'Água',sprayVolume:200,plotLength:5,plotWidth:3,numPlots:4,numBottles:1,deadVolumeMl:0,bottleCapacity:0});
  ck(m.components.length===3&&Math.abs(m.components[1].total-2.4)<1e-9,'o Silwet entra na calda: 2,4 mL');
  const n=acrescentar({produto:'A + B',dose:'1,5 + 0,4'},{doseUnidade:'L/ha'});
  ck(n.comps.slice(0,2).join('; ')==='A=1.5 L/ha; B=0.4 L/ha','sem unidade escrita, vale a declarada no estudo');
}

console.log('\n--- Quando não dá para converter com certeza ---');
for(const [t,e,re,n] of [
  [{produto:'P',dose:'500 mL/100 L'},null,/500 mL\/100 L/,'500 mL/100 L'],
  [{produto:'P',dose:'200 g i.a./ha'},null,/200 g i\.a\.\/ha/,'200 g i.a./ha'],
  [{produto:'P',dose:'2 mL/L'},null,/2 mL\/L/,'2 mL/L'],
  [{produto:'P',dose:'10 mg/L'},null,/10 mg\/L/,'10 mg/L'],
  [{produto:'P',dose:'100 ppm'},null,/100 ppm/,'100 ppm'],
  [{produto:'P',dose:'250'},{doseModo:'ppm',doseUnidade:'g/ha'},/ppm/,'estudo em ppm'],
  [{produto:'P',dose:'1,5'},null,/sem unidade/,'número sem unidade e estudo sem unidade'],
  [{produto:'A + B',dose:'1 L/ha'},null,/falta a dose de B/,'dois produtos, uma dose'],
  [{produto:'A',dose:'1 L/ha + 0,2%'},null,/mais doses do que produtos/,'um produto, duas doses'],
  [{produto:'Azoxi + Cipro SC',dose:'1 L/ha + 0,2%'},null,/mais doses do que produtos/,'produto do banco com + no nome, duas doses']]){
  const antes=JSON.stringify(Object.assign({id:'T1'},t)), r=acrescentar(t,e), d=JSON.parse(JSON.stringify(r.t));
  if(!(d.componentes||[]).length) delete d.componentes;
  ck(JSON.stringify(d)===antes,n+': o tratamento fica como estava');
  ck(r.al.length===1&&re.test(r.al[0])&&!/\n/.test(r.al[0]),n+': diz por quê em uma linha: '+(r.al[0]||'nada'));
}

console.log('\n--- O que já convertia certo continua ---');
{
  let r=acrescentar({produto:'P',dose:'0,5 L/ha'}); ck(r.comps[0]==='P=0.5 L/ha'&&!r.al.length,'0,5 L/ha');
  r=acrescentar({produto:'P',dose:'1.500 g/ha'}); ck(r.comps[0]==='P=1500 g/ha','1.500 g/ha');
  r=acrescentar({produto:'P',dose:'500 mg/ha'}); ck(r.comps[0]==='P=500 mg/ha','500 mg/ha');
  r=acrescentar({produto:'P',dose:''},{doseUnidade:'g/ha'}); ck(r.comps[0]==='P=null g/ha','sem dose escrita: a linha nasce sem valor');
  r=acrescentar({produto:'Azoxi + Cipro SC',dose:'300 mL/ha'}); ck(r.comps[0]==='Azoxi + Cipro SC=300 mL/ha','produto do banco com + no nome é um só');
  const id=vm.runInContext('sank.id',c);
  r=acrescentar({produto:'Sankari + Silwet',dose:'1,5 L/ha + 0,2%',itemId:id,loteRef:{itemId:id,loteId:'L1'},doseRef:{valor:1.5}});
  ck(r.t.componentes[0].itemId===id&&r.t.componentes[0].loteRef.loteId==='L1'&&!r.t.componentes[1].loteRef&&!r.t.itemId,'item e lote ficam no produto certo');
}

console.log('\n'+p+' ok'+(f?', '+f+' com falha':''));
process.exit(f?1:0);
