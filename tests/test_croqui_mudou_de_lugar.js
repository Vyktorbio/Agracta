/* O CROQUI MUDA DE LUGAR DEPOIS DA APLICAÇÃO: AVISAR.
 *
 * O desenho sai da fila das parcelas dividida pelas colunas. Incluir ou tirar
 * tratamento com o campo instalado mantém o número das parcelas, mas empurra
 * parte delas para outro lugar do mapa; "Onde estou" passava a chamar a 4D de
 * 5D, e o motivo dizia "O que já foi aplicado não muda".
 *
 * Rodar: node tests/test_croqui_mudou_de_lugar.js
 */
process.chdir(require('path').join(__dirname,'..'));
const vm=require('vm'),fs=require('fs');
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }

function montar(extra,croqui){
  const c=require('./state-harness.cjs').createContext({formularioReal:true});
  vm.runInContext(fs.readFileSync('vendor/croqui-campo-core.js','utf8'),c);
  const st=Object.assign({id:'E1',codigo:'E1',desenho:'dbc',randomizado:true,numRepeticoes:4,numAplicacoes:1,
    tratamentos:[1,2,3,4].map(i=>({id:'T'+i,produto:'P'+i,dose:i+' L/ha'})),aplicacoes:[{id:'a1',data:'2026-12-01'}],avaliacoes:[],
    protocolo:{tamanhoParcela:'5x3 m'},croqui:Object.assign({lat:-22.58,lng:-47.52,ang:0,colunas:2,serpentina:true},croqui||{})},extra||{});
  c.__estudo=st; c.__forms=[]; c.__toast=[];
  c.syncStudyInputs=c.renderStudyEditModal=c.closeStudyEditV2=c.openStudyDetail=c.save=function(){};
  c._stxToast=m=>c.__toast.push(m);
  c._formulario=(o,ok)=>{ c.__forms.push(o); ok({m:'motivo'}); };
  vm.runInContext(`curV='Q1'; curSid='E1'; data={Q1:{estudos:[normalizeStudy(__estudo)]}}; if(__estudo.randomizado) ensureStudyRandomizacao(data.Q1.estudos[0]);
    function abrir(){ workingStudy=JSON.parse(JSON.stringify(data.Q1.estudos[0])); }
    function salvar(){ saveStudyV2(); __timers.splice(0).forEach(function(t){ if(!t.cancelled&&!t.ms) t.fn(); }); }
    function grade(){ var s=JSON.parse(JSON.stringify(data.Q1.estudos[0])); return croquiGrade(s,croquiPos(s)); }`,c);
  const lugares=()=>{ const o={}; c.__g=vm.runInContext('grade()',c); c.__g.parcelas.forEach(q=>o[q.campo||(q.tratNum+'R'+q.rep)]=q.x+','+q.y); return o; };
  const mudou=(a,b)=>Object.keys(a).filter(k=>b[k]!==undefined&&b[k]!==a[k]).length;
  return {c,roda:s=>vm.runInContext(s,c),lugares,mudou};
}
const AV=/mud(a|ou) de lugar|aparecer em outro lugar/;

console.log('\n--- Incluir tratamento com aplicação registrada ---');
{
  const X=montar(), a=X.lugares();
  X.roda(`abrir(); addTrat(); workingStudy.tratamentos[4].produto='P5'; salvar();`);
  const b=X.lugares();
  ck(X.mudou(a,b)>0,'o desenho muda mesmo: '+X.mudou(a,b)+' de 16');
  const sub=(X.c.__forms[0]||{}).sub||'';
  ck(AV.test(sub),'a confirmação diz que o desenho muda');
  ck(!/já foi aplicado não muda/.test(sub),'e não diz que o que foi aplicado não muda');
  ck(X.c.__g.problemas.some(x=>AV.test(x)),'o croqui avisa depois');
  ck(X.roda(`data.Q1.estudos[0].audit.some(function(x){return /desenho do croqui mudou/.test(x.details||x.detalhes||'');})`),'a trilha registra');
}

console.log('\n--- Onde estou leva o aviso ---');
{
  const X=montar();
  X.roda(`abrir(); addTrat(); salvar();`);
  X.c.__els={}; X.c.document={getElementById:id=>(X.c.__els[id]=X.c.__els[id]||{})};
  X.c.quadraNome=()=>'Q1';
  X.roda(`var g=grade(), q=g.parcelas[15]; croquiEuHud({nivel:'dentro',parcela:q,candidatas:[q],texto:'Você está em '+q.campo+'.',alvo:{g:g,st:data.Q1.estudos[0],qid:'Q1'}});`);
  ck(AV.test(X.c.__els.croquiEuTxt.textContent||''),'o letreiro diz que o desenho mudou: '+X.c.__els.croquiEuTxt.textContent);
}

console.log('\n--- Tirar um e incluir outro no mesmo salvar ---');
{
  const X=montar(), a=X.lugares();
  X.roda(`abrir(); removeTrat(1); addTrat(); salvar();`);
  ck(X.mudou(a,X.lugares())>0 && AV.test(X.c.__forms[0].sub),'mesmo número de parcelas, lugar diferente: avisa');
}

console.log('\n--- Quando nada muda de lugar, não avisa ---');
{
  const X=montar({},{colunas:1}), a=X.lugares();
  X.roda(`abrir(); addTrat(); salvar();`);
  ck(X.mudou(a,X.lugares())===0 && !AV.test(X.c.__forms[0].sub) && !X.c.__g.problemas.length,'uma coluna só: as novas entram no fim');
  const Y=montar();
  Y.roda(`abrir(); workingStudy.tratamentos[1].dose='9 L/ha'; salvar();`);
  ck(/O que já foi aplicado não muda/.test(Y.c.__forms[0].sub) && (Y.lugares(),!Y.c.__g.problemas.length),'só a dose: texto de sempre, croqui sem aviso');
}

console.log('\n--- Sem aplicação não há o que avisar ---');
{
  const X=montar({aplicacoes:[]});
  X.roda(`abrir(); addTrat(); salvar();`); X.lugares();
  ck(!X.c.__forms.length && !X.c.__g.problemas.length && X.roda(`data.Q1.estudos[0].croquiMudouEm===undefined`),'planejamento: sem confirmação e sem aviso');
}

console.log('\n--- Estudo sem sorteio ---');
{
  const X=montar({randomizado:false});
  X.roda(`abrir(); removeTrat(1); addTrat(); salvar();`);
  ck(AV.test(X.c.__forms[0].sub),'tirar do meio também avisa');
}

console.log('\n'+p+' ok'+(f?', '+f+' com falha':''));
process.exit(f?1:0);
