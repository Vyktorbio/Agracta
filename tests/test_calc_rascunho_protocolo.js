/* O RASCUNHO DA CALCULADORA NÃO VENCE O PROTOCOLO.
 *
 * Abrir, fechar, corrigir o estudo e abrir de novo mostrava a parcela, as
 * repetições e a calda antigas, "vindas do protocolo", e a memória gravava 3 mL
 * onde o certo era 15. No laboratório, a fonte de 250 g/L ficava depois de o
 * cadastro passar a 500: o dobro da concentração.
 *
 * Rodar: node tests/test_calc_rascunho_protocolo.js
 */
process.chdir(require('path').join(__dirname,'..'));
const vm=require('vm');
const {JSDOM}=require('jsdom');
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }
const c=require('./state-harness.cjs').createContext();
const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>'), doc=dom.window.document;
c.document=doc; c.getComputedStyle=dom.window.getComputedStyle.bind(dom.window);
c.BioCalculoCampo=require('../vendor/biocalc-campo-core.js'); c.BioCalculoLab=require('../vendor/biocalc-lab-core.js'); c.DoseCore=require('../vendor/dose-core.js');
c.save=c._stxToast=function(){};
c.isQuadraLab=q=>q==='LAB'; c.quadraNome=q=>q;
c.__campo={id:'z',codigo:'E',desenho:'dbc',numRepeticoes:4,numAplicacoes:1,doseUnidade:'L/ha',volumeMorto:0,
  tratamentos:[{id:'T1',produto:'Prod A',dose:'0,5 L/ha'}],protocolo:{tamanhoParcela:'5x3 m',volumeCalda:'200 L/ha'}};
c.__lab={id:'y',codigo:'L',numRepeticoes:4,doseModo:'ppm',labVolumeMl:50,labFonteTipo:'gL',labFonteValor:'250',tratamentos:[{id:'T1',produto:'P',dose:'100'}]};
vm.runInContext(`data={Q1:{estudos:[normalizeStudy(__campo)]},LAB:{estudos:[normalizeStudy(__lab)]}}; var E=data.Q1.estudos[0], L=data.LAB.estudos[0];`,c);
const v=id=>doc.getElementById(id).value, poe=(id,x)=>{ doc.getElementById(id).value=x; };
const abre=()=>c.openCalcAplicacao('Q1','z'), fecha=()=>c.closeCalc();
const total=()=>vm.runInContext(`calcMemoria(E,_calcConfigAtual()).tratamentos[0].componentes[0].total`,c);

console.log('\n--- Campo ---');
abre(); ck(v('calcLen')==='5'&&v('calcPlots')==='4'&&total()===3,'abre com o protocolo: 3 mL'); fecha();
vm.runInContext(`E.protocolo={tamanhoParcela:'10x6 m',volumeCalda:'150 L/ha'}; E.numRepeticoes=5;`,c);
abre();
ck([v('calcLen'),v('calcWid'),v('calcPlots'),v('calcVol')].join()==='10,6,5,150','reaberta com o protocolo novo: '+[v('calcLen'),v('calcWid'),v('calcPlots'),v('calcVol')].join());
ck(Math.abs(total()-15)<1e-9,'a conta é a do protocolo novo: 15 mL (deu '+total()+')');

poe('calcLen','12'); poe('calcDead','300'); poe('calcCap','500'); poe('calcCapUn','mL'); fecha(); abre();
ck(v('calcLen')==='12'&&v('calcDead')==='300'&&v('calcCap')==='500','o que a pessoa digitou fica enquanto o protocolo não muda');
vm.runInContext(`E.protocolo.tamanhoParcela='10x4 m'; E.capacidadeFrasco=2;`,c); fecha(); abre();
ck(v('calcLen')==='10'&&v('calcWid')==='4','parcela mudou no protocolo: comprimento e largura vêm dele');
ck(v('calcCap')==='2'&&v('calcCapUn')==='L','capacidade mudou: número e unidade vêm juntos');
ck(v('calcDead')==='300','o volume morto digitado, que não mudou no protocolo, fica');
fecha(); abre(); ck(v('calcLen')==='10'&&v('calcDead')==='300','e continua assim ao reabrir');
fecha();

console.log('\n--- Laboratório ---');
c.openCalcLab('LAB','y'); ck(v('labPpmValor')==='250','abre com a fonte do cadastro'); c.closeCalcLab();
vm.runInContext(`L.labFonteValor='500'; L.labVolumeMl=100;`,c);
c.openCalcLab('LAB','y');
ck(v('labPpmValor')==='500'&&v('labPpmVol')==='100','reaberta com a fonte e o volume novos: '+v('labPpmValor')+' e '+v('labPpmVol'));
poe('labPpmVol','80'); poe('labPpmFonte','puro'); poe('labPpmPureza','98'); c._labSetTab('ia'); c._labSetTab('ppm');
ck(v('labPpmVol')==='80'&&v('labPpmFonte')==='puro','trocar de aba não perde o que foi digitado');
c.closeCalcLab(); vm.runInContext(`L.labFonteValor='340';`,c); c.openCalcLab('LAB','y');
ck(v('labPpmValor')==='340'&&v('labPpmFonte')==='gL'&&v('labPpmPureza')===''&&v('labPpmVol')==='80','fonte nova no cadastro: valor, tipo e pureza vêm dele; o volume digitado fica');

console.log('\n'+p+' ok'+(f?', '+f+' com falha':''));
process.exit(f?1:0);
