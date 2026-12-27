/* Graus-dia e índices de estresse no clima do estudo.
 *
 * O QUE ESTE TESTE PROTEGE
 *
 * Pedido de uso: "calcular graus-dia e índices de estresse a partir do clima do
 * estudo, para explicar atraso de sintoma ou de estádio".
 *
 *  1. AS FÓRMULAS SÃO AS DA FONTE. Os cinco casos de Ometto (1981) com valores
 *     feitos à mão, e cada caso conferido contra a integral que ele resume
 *     (temperatura em linha reta da mínima à máxima, limitada a TB), em passos
 *     de 0,001 °C. A média com cortes de McMaster & Wilhelm (1997). O DPV contra
 *     a tabela e o exemplo 3 do FAO-56. A sequência seca pela regra da ETCCDI.
 *  2. DIA SEM LEITURA NÃO VIRA ZERO, e sequência seca não atravessa buraco.
 *  3. A JANELA GRAVA O DIA A DIA e o cartão da avaliação mostra os graus-dia do
 *     intervalo com a base do estudo. Janela antiga, sem o dia a dia, diz como
 *     resolver em vez de mostrar zero.
 *  4. A SEÇÃO DO ESTUDO parte do plantio (ou da 1ª aplicação), vai até ontem,
 *     respeita o limite de 180 dias da estação e mostra o acumulado até cada
 *     avaliação ao lado do estádio. Não grava clima no estudo.
 *  5. TROCAR A BASE grava study.grausDia com trilha, recusa base impossível e
 *     não mexe em estudo finalizado.
 *
 * Rodar: node tests/test_graus_dia.js
 */
'use strict';
var fs=require('fs'), vm=require('vm'), path=require('path');
var RAIZ=path.join(__dirname,'..');
var C=require('../vendor/graus-dia-core.js');

var f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }
function eq(a,b,n){ var ok=JSON.stringify(a)===JSON.stringify(b); ck(ok,n+(ok?'':' (obtido '+JSON.stringify(a)+', esperado '+JSON.stringify(b)+')')); }
function perto(a,b,tol,n){ var ok=(a!=null&&Math.abs(a-b)<=tol); ck(ok,n+(ok?'':' (obtido '+a+', esperado ~'+b+')')); }

/* Integral de referência: média de min(T,TB) − Tb, com T uniforme de Tm a TM e
   zero abaixo de Tb. É o que as fórmulas de Ometto resumem. */
function integral(TM,Tm,Tb,TB){
  if(TB==null) TB=Infinity;
  var n=Math.max(1,Math.round((TM-Tm)/0.001)), s=0;
  for(var i=0;i<n;i++){ var T=Tm+(i+0.5)*(TM-Tm)/n; s+=Math.max(0,Math.min(T,TB)-Tb); }
  return s/n;
}

console.log('\n--- Ometto (1981): os cinco casos, à mão ---');
perto(C.gdOmetto(30,20,10,35),15,1e-12,'caso 1: Tb ≤ Tm < TM ≤ TB → (30−20)/2 + 20 − 10 = 15');
perto(C.gdOmetto(20,5,10,35),100/30,1e-12,'caso 2: Tm < Tb < TM ≤ TB → 10² / (2·15) = 3,333');
eq(C.gdOmetto(8,2,10,35),0,'caso 3: TM ≤ Tb → 0');
perto(C.gdOmetto(34,20,10,30),460/28,1e-12,'caso 4: Tb ≤ Tm < TB < TM → [2·14·10 + 14² − 4²] / 28 = 16,43');
perto(C.gdOmetto(34,6,10,30),10,1e-12,'caso 5: Tm < Tb < TB < TM → [24² − 4²] / 56 = 10');
perto(C.gdOmetto(36,32,10,30),20,1e-12,'dia inteiro acima de TB → TB − Tb = 20');
perto(C.gdOmetto(30,20,10,null),15,1e-12,'sem TB, o caso 1 continua 15');
perto(C.gdOmetto(40,30,10,null),25,1e-12,'sem TB, nada é cortado');
perto(C.gdOmetto(20,30,10,35),15,1e-12,'máxima e mínima trocadas: o dia é o mesmo');

console.log('\n--- Ometto contra a integral, 2.000 dias sorteados ---');
var semente=7; function rnd(){ semente=(semente*16807)%2147483647; return semente/2147483647; }
var pior=0;
for(var k=0;k<2000;k++){
  var Tm=-5+rnd()*35, TM=Tm+rnd()*25, Tb=rnd()*20, TB=(rnd()<0.3)?null:Tb+5+rnd()*25;
  pior=Math.max(pior,Math.abs(C.gdOmetto(TM,Tm,Tb,TB)-integral(TM,Tm,Tb,TB)));
}
ck(pior<1e-4,'nenhum dia difere da integral em mais de 0,0001 GD (pior: '+pior.toExponential(2)+')');

console.log('\n--- McMaster & Wilhelm (1997), média com cortes ---');
perto(C.gdMedia(30,20,10,35),15,1e-12,'dentro dos limites: média − Tb = 15');
perto(C.gdMedia(34,6,10,30),10,1e-12,'34 vira 30 e 6 vira 10: (30+10)/2 − 10 = 10');
perto(C.gdMedia(8,2,10,30),0,1e-12,'dia frio: 0, nunca negativo');
perto(C.gdDia(34,6,{tb:10,tB:30,metodo:'media'}),10,1e-12,'gdDia escolhe o método pela base');
perto(C.gdDia(34,20,{tb:10,tB:30}),460/28,1e-12,'e Ometto é o padrão');
eq(C.gdDia(null,20,{tb:10}),null,'sem máxima, o dia não tem graus-dia (não é zero)');
eq(C.gdDia(30,20,null),null,'sem base, também não');

console.log('\n--- DPV pelo FAO-56 ---');
perto(C.eSat(20),2.338,0.0005,'e°(20 °C) = 2,338 kPa (FAO-56, tabela 2.3)');
perto(C.eSat(30),4.243,0.0005,'e°(30 °C) = 4,243 kPa');
perto((C.eSat(24.5)+C.eSat(15))/2,2.39,0.005,'exemplo 3 do FAO-56: es de 24,5/15 °C = 2,39 kPa');
perto(C.dpvDia(30,20,70),(4.2431+2.3383)/2*0.3,0.001,'DPV de 30/20 °C com UR 70% = 0,987 kPa');
eq(C.dpvDia(30,20,null),null,'sem UR, sem DPV');
eq(C.dpvDia(30,20,130),null,'UR impossível, sem DPV');

console.log('\n--- Base sugerida pela cultura ---');
eq(C.baseDaCultura('Milho 2ª safra').tb,10,'"Milho 2ª safra" é milho: Tb 10');
eq(C.baseDaCultura('milho').tB,30,'milho com TB 30 (corte 86 °F)');
eq(C.baseDaCultura('Soja').tb,10,'soja Tb 10');
eq(C.baseDaCultura('Soja').tB,null,'soja sem TB sugerida');
eq(C.baseDaCultura('Algodão').tb,15.6,'algodão Tb 15,6 (60 °F)');
eq(C.baseDaCultura('Cana-de-açúcar').tB,38,'cana 18/38');
eq(C.baseDaCultura('Café'),null,'café: sem base sugerida, o técnico informa');
eq(C.baseDaCultura(''),null,'sem cultura, sem base');
ck(/AE428/.test(C.baseDaCultura('soja').fonte),'a base sugerida diz de onde veio');
eq(C.normalizarBase({tb:'10,5',tB:'8'}).tB,null,'TB menor que Tb é descartada');

console.log('\n--- Resumo de um período: dia sem leitura não vira zero ---');
/* 01 a 07/12. 03/12 sem leitura nenhuma; 05/12 só com chuva. Base 10/30, Ometto.
     01: 30/20 → 15        UR 70   chuva 0
     02: 34/20 → 16,4286   UR 60   chuva 0
     03: — sem leitura —
     04: 20/5  → 3,3333    UR 80   chuva 0,4
     05: só chuva 12 mm
     06: 28/18 → 13        UR 50   chuva 0
     07: 26/16 → 11        UR 55   chuva 0
   GD = 58,76 (5 de 7 dias com temperatura). */
var DIARIO=[
  {data:'2026-12-01',temp_max:30,temp_min:20,ur:70,chuva:0},
  {data:'2026-12-02',temp_max:34,temp_min:20,ur:60,chuva:0},
  {data:'2026-12-04',temp_max:20,temp_min:5,ur:80,chuva:0.4},
  {data:'2026-12-05',temp_max:null,temp_min:null,ur:null,chuva:12},
  {data:'2026-12-06',temp_max:28,temp_min:18,ur:50,chuva:0},
  {data:'2026-12-07',temp_max:26,temp_min:16,ur:55,chuva:0}
];
var B={tb:10,tB:30,metodo:'ometto'};
var r=C.resumo(DIARIO,B,'2026-12-01','2026-12-07');
eq(r.dias,7,'7 dias, as duas pontas');
eq(r.diasComTemperatura,5,'5 com máxima e mínima');
eq(r.diasSemTemperatura,['2026-12-03','2026-12-05'],'os dois sem temperatura vão nomeados');
perto(r.gd,58.8,1e-9,'GD = 15 + 16,43 + 3,33 + 13 + 11 = 58,8');
eq(r.gdCompleto,false,'e o total se declara incompleto');
eq(r.diasAcimaTB,1,'1 dia com máxima acima de 30 (o de 34)');
eq(r.diasAbaixoTb,1,'1 dia com mínima abaixo de 10 (o de 5)');
eq(r.diasComDpv,5,'DPV nos 5 dias com temperatura e UR');
/* Sequência seca (chuva < 1 mm): 01-02 (2 dias), buraco no 03, 04 (1 dia, 0,4 mm conta
   como seco), 05 chuva 12, 06-07 (2 dias). A maior é 2; a de 01-02 encosta no buraco. */
eq(r.maiorSecaDias,2,'maior sequência seca = 2 dias (o buraco do dia 03 interrompe)');
var r2=C.resumo([{data:'2026-12-01',chuva:0},{data:'2026-12-02',chuva:0},{data:'2026-12-03',chuva:0}],B,'2026-12-01','2026-12-05');
eq(r2.maiorSecaDias,3,'três dias secos lidos seguidos');
eq(r2.maiorSecaEncostaEmFalha,true,'e como o dia 04 não foi lido, é "pelo menos 3"');
eq(r2.gd,0,'sem temperatura nenhuma, graus-dia 0 com 0 dias contados');
eq(r2.diasComTemperatura,0,'e o resumo diz que nenhum dia teve temperatura');
var r3=C.resumo([{data:'2026-12-01',chuva:5},{data:'2026-12-02',chuva:0},{data:'2026-12-03',chuva:3}],B,'2026-12-01','2026-12-03');
eq([r3.maiorSecaDias,r3.maiorSecaEncostaEmFalha],[1,false],'sequência cercada de chuva lida é exata');
var r4=C.resumo(DIARIO,null,'2026-12-01','2026-12-07');
eq([r4.gd,r4.diasAbaixoTb,r4.diasAcimaTB],[null,null,null],'sem base: sem graus-dia nem dias de calor e frio');
ck(r4.dpvMedio!=null && r4.maiorSecaDias===2,'mas DPV e sequência seca saem');

console.log('\n--- Acumulado até cada avaliação ---');
var ac=C.acumulado(DIARIO,B,'2026-12-01',['2026-12-02','2026-12-07','2026-12-04']);
perto(ac['2026-12-02'].gd,31.4,1e-9,'até 02/12: 31,4');
eq(ac['2026-12-02'].dias,2,'em 2 dias');
perto(ac['2026-12-04'].gd,34.8,1e-9,'até 04/12: 34,8, o dia 03 sem leitura não soma');
eq(ac['2026-12-04'].diasSemLeitura,1,'e diz que 1 dia ficou sem leitura');
perto(ac['2026-12-07'].gd,58.8,1e-9,'até 07/12: o total do período');

/* ===================== tela ===================== */
var src={};
['modulos/janela-ambiental.js','modulos/graus-dia.js','modulos/janela-cartao-rede.js'].forEach(function(a){ src[a]=fs.readFileSync(path.join(RAIZ,a),'utf8'); });

var pedidos=[], pendentes=[];
function fetchFake(url){ pedidos.push(url); return new Promise(function(res,rej){ pendentes.push({res:res,rej:rej}); }); }
function responde(obj){ pendentes.shift().res({ok:true,json:function(){return Promise.resolve(obj);}}); }
function gira(){ return new Promise(function(r){ setImmediate(function(){ setImmediate(r); }); }); }

var salvou=0, toasts=[], trilha=[], formulario=null, bloqueado=false;
var ctx={
  console:console, Promise:Promise, Date:Date, String:String, Number:Number, Math:Math, JSON:JSON,
  isFinite:isFinite, Object:Object, Array:Array, setImmediate:setImmediate, encodeURIComponent:encodeURIComponent,
  parseInt:parseInt, NaN:NaN, Infinity:Infinity,
  fetch:fetchFake, proxyFetch:fetchFake, NDVI_PROXY:'https://proxy.test', APP_VER:'teste',
  _jsArg:function(v){ return String(v==null?'':v).replace(/[\\'"&<>\r\n\u2028\u2029]/g,function(c){ return '\\u'+('000'+c.charCodeAt(0).toString(16)).slice(-4); }); },
  esc:function(v){ return String(v==null?'':v).replace(/</g,'&lt;'); },
  isoToBR:function(d){ var x=String(d||'').split('-'); return x.length===3?(x[2]+'/'+x[1]+'/'+x[0]):d; },
  save:function(){ salvou++; }, _stxToast:function(m){ toasts.push(m); },
  _stationMacForQuadra:function(qid){ return (qid==='Q1'||qid==='LAB')?'AA:BB':null; },
  isQuadraLab:function(qid){ return qid==='LAB'; },
  openStudyDetail:function(){},
  studyCultura:function(s,q){ return String((s&&s.cultura)||'').trim()||String((q&&q.cultura)||'').trim(); },
  studyPlantio:function(s,q){ return String((s&&s.plantio)||'').trim()||String((q&&q.plantio)||'').trim(); },
  estudoFinalizado:function(s){ return !!(s&&s.finalizacao&&s.finalizacao.em); },
  bbchRotulo:function(c,b){ return 'BBCH '+b; },
  _bloqueadoPorFinalizacao:function(){ return bloqueado; },
  _formulario:function(o,ok){ formulario={o:o,ok:ok}; },
  _numBR:function(v,d){ var x=Number(String(v).replace(',','.')); return isFinite(x)?x:d; },
  logStudyAuditInObject:function(s,a,d){ trilha.push([a,d]); },
  _authUser:{displayName:'Técnico Teste'},
  GrausDiaCore:C
};
ctx.window=ctx; ctx.globalThis=ctx;
vm.createContext(ctx); require('./_agora_ts.js')(vm, ctx);
ctx._carimboFind=function(){ return null; }; /* registro procurado de novo depois da rede: aqui é o mesmo */
Object.keys(src).forEach(function(a){ vm.runInContext(src[a], ctx, {filename:a}); });
/* "Hoje" fixo: 08/12/2026 em São Paulo → a seção vai até 07/12. */
vm.runInContext('_gdHoje=function(){ return "2026-12-08"; };', ctx);

function monta(){
  ctx.data={
    Q1:{cultura:'Milho', estudos:[{id:'s1', cultura:'', plantio:'2026-12-01',
      aplicacoes:[{id:'ap1',data:'2026-12-02'}],
      avaliacoes:[{id:'av1',data:'2026-12-04',bbch:'14'},{id:'av2',data:'2026-12-07',bbch:'16'},{id:'av0',data:'2026-11-20'}]}]},
    Q2:{estudos:[{id:'s2',cultura:'Soja',plantio:'2026-12-01',aplicacoes:[],avaliacoes:[]}]},
    LAB:{estudos:[{id:'sl',cultura:'Soja',aplicacoes:[],avaliacoes:[]}]}
  };
  return ctx.data.Q1.estudos[0];
}
var JANELA={dias:6,dias_com_leitura:5,cobertura_pct:83,dias_sem_leitura:['2026-12-03'],chuva_mm:12.4,dias_com_chuva:2,
  temp_media:24,temp_max:34,temp_min:5,ur_media:63,fonte:'ecowitt-historico',diario:DIARIO.slice(1)};

(async function(){
console.log('\n--- A janela grava o dia a dia e o cartão mostra os graus-dia ---');
var st=monta(), av=st.avaliacoes[1];
var cb=null; ctx.consultarJanela('Q1','s1',av,false,function(x){cb=x;});
eq(pedidos.length,1,'a janela consulta a estação');
ck(/de=2026-12-02&ate=2026-12-07/.test(pedidos[0]),'da aplicação de 02/12 à avaliação de 07/12');
responde(JANELA); await gira();
ck(Array.isArray(av.janela.diario) && av.janela.diario.length===5,'o dia a dia ficou gravado na avaliação');
var html=ctx.janelaBlocoHtml('Q1','s1',av);
ck(/Graus-dia e estresse:/.test(html),'o cartão traz a linha de graus-dia');
/* Base sugerida do milho (10/30, Ometto), de 02 a 07/12: 16,43 + 3,33 + 13 + 11 = 43,8 */
ck(/43,8 graus-dia/.test(html),'43,8 graus-dia no intervalo, com a base sugerida do milho (herdada da quadra)');
ck(/dias? sem máxima e mínima/.test(html),'e avisa os dias sem leitura');
ck(/DPV médio/.test(html),'traz o DPV');
var velha={de:'2026-12-02',ate:'2026-12-07',dias:6,diasComLeitura:6,coberturaPct:100,chuvaMm:1,tempMedia:20,fonte:'ecowitt-historico',ts:1};
st.avaliacoes[0].janela=velha;
ck(/reconsultar para calcular/.test(ctx.janelaBlocoHtml('Q1','s1',st.avaliacoes[0])),'janela antiga, sem o dia a dia: diz para reconsultar, não mostra zero');

console.log('\n--- A seção do estudo: período ---');
var per=ctx.grausDiaPeriodo(st,'Q1');
eq([per.inicio,per.origem,per.de,per.ate,per.cortado],['2026-12-01','plantio','2026-12-01','2026-12-07',false],'do plantio até ontem');
var semPl=JSON.parse(JSON.stringify(st)); semPl.plantio=''; ctx.data.Q1.plantio='';
eq(ctx.grausDiaPeriodo(semPl,'Q1').origem,'aplicacao','sem plantio, parte da 1ª aplicação');
var velho=JSON.parse(JSON.stringify(st)); velho.plantio='2025-12-01';
var pv=ctx.grausDiaPeriodo(velho,'Q1');
eq([pv.cortado,pv.de,C.diasEntre(pv.de,pv.ate)+1],[true,'2026-06-11',180],'plantio de um ano atrás: só os últimos 180 dias, declarado');
var fin=JSON.parse(JSON.stringify(st)); fin.finalizacao={em:'2026-12-07T10:00:00Z'};
eq(ctx.grausDiaPeriodo(fin,'Q1').ate,'2026-12-07','estudo finalizado vai até a última avaliação');
ck(!!ctx.grausDiaPeriodo({plantio:'',aplicacoes:[],avaliacoes:[]},'Q2').erro,'sem plantio nem aplicação: diz que não há de onde começar');

console.log('\n--- A seção do estudo: consulta e acumulado até cada avaliação ---');
pedidos.length=0;
var h0=ctx.grausDiaSecaoHtml('Q1','s1',st);
ck(/Calcular desde o plantio \(01\/12\/2026\)/.test(h0),'antes de consultar: botão "Calcular desde o plantio"');
ck(/Tb 10 °C · TB 30 °C · Ometto · sugerida para Milho/.test(h0),'mostra a base e de onde ela veio');
eq(pedidos.length,0,'abrir a ficha não consulta nada');
var salvouAntes=salvou;
ctx.grausDiaBuscar('Q1','s1');
ck(/Lendo 7 dias da estação/.test(ctx.grausDiaSecaoHtml('Q1','s1',st)),'enquanto lê: "Lendo 7 dias da estação…"');
ck(/de=2026-12-01&ate=2026-12-07/.test(pedidos[0]),'consulta do plantio a ontem');
responde({dias:7,dias_sem_leitura:['2026-12-03'],fonte:'ecowitt-historico',diario:DIARIO}); await gira();
var h1=ctx.grausDiaSecaoHtml('Q1','s1',st);
ck(/58,8 graus-dia/.test(h1),'58,8 graus-dia no período');
ck(/<td>AV 2<\/td><td>04\/12\/2026<\/td><td>4<\/td><td>34,8 <small>\(1 sem leitura\)<\/small><\/td><td>BBCH 14<\/td>/.test(h1),'AV de 04/12: 4 dias, 34,8 GD, 1 sem leitura, BBCH 14');
ck(/<td>AV 3<\/td><td>07\/12\/2026<\/td><td>7<\/td><td>58,8/.test(h1),'AV de 07/12: 7 dias, 58,8 GD');
ck(!/20\/11\/2026/.test(h1),'avaliação antes do plantio fica fora da tabela');
ck(/Ometto \(1981\)/.test(h1) && /FAO-56/.test(h1) && /ETCCDI/.test(h1),'as fontes vão no pé da seção');
eq(salvou,salvouAntes,'consultar não grava nada no estudo');
ck(/Desde o plantio até esta leitura: 58,8 graus-dia em 7 dias/.test(ctx.janelaBlocoHtml('Q1','s1',av)),'e o cartão da avaliação passa a dizer o acumulado desde o plantio');
eq(ctx.grausDiaSecaoHtml('LAB','sl',ctx.data.LAB.estudos[0]),'','bancada: a seção não aparece');
ck(/não tem estação/.test(ctx.grausDiaSecaoHtml('Q2','s2',ctx.data.Q2.estudos[0])),'quadra sem estação: diz isso');

console.log('\n--- Trocar a base ---');
ctx.grausDiaEditarBase('Q1','s1');
ck(formulario && /Sugerida para Milho: Tb 10 °C, TB 30 °C/.test(formulario.o.sub),'o formulário mostra a sugerida e a fonte');
eq(formulario.ok({tb:'12',tB:'8',metodo:'ometto'}),'A TB tem de ser maior que a Tb.','TB menor que Tb é recusada');
eq(formulario.ok({tb:'',tB:'30',metodo:'ometto'}).slice(0,20),'Informe a Tb junto c','TB sem Tb é recusada');
eq(formulario.ok({tb:'99',tB:'',metodo:'ometto'}),'Tb em °C, entre −10 e 40.','Tb impossível é recusada');
eq(st.grausDia,undefined,'nada foi gravado nas recusas');
var s0=salvou;
eq(formulario.ok({tb:'8',tB:'',metodo:'media'}),'Informe o motivo da mudança.','mudar a base sem motivo é recusado');
eq(st.grausDia,undefined,'sem motivo nada é gravado');
formulario.ok({tb:'8',tB:'',metodo:'media',motivo:'Base do protocolo do cliente'});
eq([st.grausDia.tb,st.grausDia.tB,st.grausDia.metodo,st.grausDia.por],[8,null,'media','Técnico Teste'],'grava Tb 8, sem TB, média com cortes, e quem');
eq(salvou,s0+1,'salva');
ck(trilha.length===1 && trilha[0][0]==='graus_dia_base' && /Tb 10 °C · TB 30 °C · Ometto · sugerida para Milho -> Tb 8 °C · média com cortes/.test(trilha[0][1]),'e a trilha diz de qual base para qual');
/* Média com cortes, Tb 8, sem TB: (30+20)/2−8=17; (34+20)/2−8=19; (20+8)/2−8=6; (28+18)/2−8=15; (26+16)/2−8=13 → 70 */
ck(/70,0 graus-dia/.test(ctx.grausDiaSecaoHtml('Q1','s1',st)),'a seção recalcula com a base nova sem consultar de novo (70,0)');
ctx.grausDiaEditarBase('Q1','s1');
formulario.ok({tb:'',tB:'',metodo:'ometto',motivo:'Volta para a sugerida'});
eq(st.grausDia,undefined,'Tb vazia e Ometto: volta para a sugerida e apaga o campo');
eq(trilha.length,2,'com trilha');
var tAntes=trilha.length; ctx.grausDiaEditarBase('Q1','s1'); formulario.ok({tb:'',tB:'',metodo:'ometto'});
eq(trilha.length,tAntes,'gravar a mesma base não suja a trilha');
bloqueado=true; formulario=null; ctx.grausDiaEditarBase('Q1','s1');
eq(formulario,null,'estudo finalizado: o formulário nem abre');
bloqueado=false;
var semBase=ctx.data.Q2.estudos[0]; semBase.cultura='Café';
ck(/Sem temperatura-base sugerida/.test(ctx.grausDiaSecaoHtml('Q2','s2',semBase)),'café sem base: a seção pede a Tb');

console.log('\n--- A ficha chama a seção, e o app carrega os arquivos ---');
var ficha=fs.readFileSync(path.join(RAIZ,'modulos/ficha-estudo.js'),'utf8');
ck(/grausDiaSecaoHtml\(qid, sid, study\)/.test(ficha),'a ficha do estudo desenha a seção');
var idx=fs.readFileSync(path.join(RAIZ,'index.html'),'utf8'), sw=fs.readFileSync(path.join(RAIZ,'sw.js'),'utf8');
['vendor/graus-dia-core.js','modulos/graus-dia.js'].forEach(function(a){
  ck(idx.indexOf('src="'+a+'?v=')>=0,'index.html carrega '+a);
  ck(sw.indexOf("'./"+a+'?v=')>=0,'sw.js guarda '+a+' para abrir sem rede');
});
ck(idx.indexOf('vendor/graus-dia-core.js')<idx.indexOf('modulos/graus-dia.js'),'o motor carrega antes da tela');

console.log('');
if(f){ console.log('FALHA: '+f+' de '+(f+p)+' checagens'); process.exit(1); }
console.log('todas as '+p+' checagens passaram');
})().catch(function(e){ console.error(e); process.exit(1); });
