/* ESCOLHAS DO VICTOR (27/12): CONFERÊNCIA DO CADASTRO E LUGAR DO CROQUI NOVO.
 *
 * 1. Código repetido não salva. Data invertida, uma repetição só e dose vazia
 *    pedem confirmação, uma vez.
 * 2. O croqui novo nasce num lugar livre da quadra; sem lugar, fica onde nascia,
 *    com o aviso de sobreposição. A ordem das parcelas não muda.
 *
 * Rodar: node tests/test_escolhas_cadastro.js
 */
process.chdir(require('path').join(__dirname,'..'));
const vm=require('vm'),fs=require('fs');
let f=0,p=0;
function ck(ok,n){ if(ok){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} }

function montar(){
  const c=require('./state-harness.cjs').createContext({formularioReal:true});
  vm.runInContext(fs.readFileSync('vendor/croqui-campo-core.js','utf8'),c);
  c.__alertas=[]; c.__perg=[]; c.__resp=true; c.__saves=0;
  c.alert=m=>c.__alertas.push(m); c.confirm=m=>{ c.__perg.push(m); return c.__resp; };
  c.syncStudyInputs=c.renderStudyEditModal=c.closeStudyEditV2=c.openStudyDetail=c._stxToast=function(){};
  c.save=()=>{ c.__saves++; };
  c.quadraNome=q=>q==='Q1'?'Talhão 1':'Talhão 2';
  c._formulario=(o,ok)=>ok({m:'motivo'});
  vm.runInContext(`curV='Q2'; data={Q1:{estudos:[normalizeStudy({id:'A',codigo:'EST-01',numRepeticoes:4,tratamentos:[{id:'T1',produto:'P',dose:'1 L/ha'}]})]},Q2:{estudos:[]}};
    function novo(o){ workingStudy=normalizeStudy(Object.assign({id:'N'+Math.random(),codigo:'EST-02',desenho:'dbc',numRepeticoes:4,numAplicacoes:1,plantio:'2026-10-01',dataInicio:'2026-11-01',avalInicio:'2026-11-08',
      tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'P',dose:'1 L/ha'}],aplicacoes:[],avaliacoes:[]},o||{})); curSid=workingStudy.id; }
    function salvar(){ saveStudyV2(); __timers.splice(0).forEach(function(t){ if(!t.cancelled&&!t.ms) t.fn(); }); }`,c);
  return {c,roda:s=>vm.runInContext(s,c),qtd:()=>vm.runInContext('data.Q2.estudos.length',c)};
}

console.log('\n--- Código repetido ---');
{
  const X=montar();
  X.roda(`novo({codigo:' est-01 '}); salvar();`);
  ck(X.qtd()===0 && /já é de outro estudo, na quadra Talhão 1/.test(X.c.__alertas[0]||''),'não salva, em outra quadra e com outra caixa: '+X.c.__alertas[0]);
  X.roda(`novo(); salvar();`);
  ck(X.qtd()===1 && !X.c.__perg.length && X.c.__alertas.length===1,'cadastro certo salva sem pergunta');
  X.roda(`workingStudy=JSON.parse(JSON.stringify(data.Q2.estudos[0])); workingStudy.codigo='EST-01'; salvar();`);
  ck(X.roda('data.Q2.estudos[0].codigo')==='EST-02','trocar para um código que já existe também não');
  X.roda(`data.Q2.estudos[0].codigo='EST-01'; workingStudy=JSON.parse(JSON.stringify(data.Q2.estudos[0])); workingStudy.descricao='x'; salvar();`);
  ck(X.roda('data.Q2.estudos[0].descricao')==='x','estudo antigo já repetido continua editável');
}

console.log('\n--- Avisos que pedem confirmação ---');
{
  const X=montar(); X.c.__resp=false;
  X.roda(`novo({dataInicio:'2026-09-20',avalInicio:'2026-09-10',numRepeticoes:1,tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'P',dose:''},{id:'T3',produto:'R',dose:' ',testemunha:true,papelControle:'positivo'}]}); salvar();`);
  const t=X.c.__perg[0]||'';
  ck(X.c.__perg.length===1 && X.qtd()===0,'uma pergunta só, e "não" não salva');
  ck(/aplicação \(20\/09\/2026\) antes do plantio \(01\/10\/2026\)/.test(t),'aplicação antes do plantio');
  ck(/avaliação \(10\/09\/2026\) antes da 1ª aplicação/.test(t),'avaliação antes da aplicação');
  ck(/Só 1 repetição/.test(t),'uma repetição');
  ck(/Sem dose: T2, T3\./.test(t),'dose vazia; a testemunha não conta, o padrão positivo conta');
  X.c.__resp=true; X.roda('salvar();');
  ck(X.qtd()===1,'"sim" salva');
  X.c.__perg.length=0;
  X.roda(`workingStudy=JSON.parse(JSON.stringify(data.Q2.estudos[0])); workingStudy.descricao='y'; salvar();`);
  ck(!X.c.__perg.length && X.roda('data.Q2.estudos[0].descricao')==='y','aceito uma vez, não pergunta de novo');
  X.c.__perg.length=0; X.roda(`novo({codigo:'FX',desenho:'faixas',numRepeticoes:1}); salvar();`);
  ck(!X.c.__perg.some(x=>/repetição/.test(x)),'faixas com uma repetição é normal: sem aviso');
}

console.log('\n--- Lugar do croqui novo ---');
{
  const X=montar(), {c,roda}=X;
  /* Quadra de 100 x 60 m; croqui de 4 x 4 parcelas de 5 x 3 m em 2 colunas: 6 x 40 m. */
  roda(`ensureQGEO=function(){}; var LA=-22.58, LO=-47.52, my=110540, mx=111320*Math.cos(LA*Math.PI/180);
    function pt(x,y){ return [LA+y/my,LO+x/mx]; }
    QGEO={Q2:[pt(0,0),pt(100,0),pt(100,60),pt(0,60)]};
    function est(id,croqui,o){ return normalizeStudy(Object.assign({id:id,codigo:id,desenho:'dbc',randomizado:true,numRepeticoes:4,tratamentos:[1,2,3,4].map(function(i){return {id:'T'+i,produto:'P'+i,dose:'1 L/ha'};}),protocolo:{tamanhoParcela:'5x3 m'},croqui:croqui||null},o||{})); }
    function meio(x,y){ var st=est('z'),pos={lat:LA,lng:LO,ang:0,colunas:2,serpentina:true,espacamento:0,carreador:0},g=croquiGrade(st,pos),l=CroquiCore.centroLocal(g),c=pt(x-l[0],y-l[1]); pos.lat=c[0];pos.lng=c[1]; return pos; }
    function tenta(){ var st=est('NOVO'),pos=meio(50,30),g=croquiGrade(st,pos),a=JSON.stringify(g.parcelas); var ok=croquiLugarLivre(g,'Q2',pos,'NOVO');
      var c=CroquiCore.centro(g,pos); return {ok:ok,x:(c[1]-LO)*mx,y:(c[0]-LA)*my,sobre:croquiSobre(g,'Q2',pos,'NOVO'),igual:a===JSON.stringify(croquiGrade(st,pos).parcelas),dentro:CroquiCore.cantosDoConjunto(g,pos).every(function(q){var x=(q[1]-LO)*mx,y=(q[0]-LA)*my;return x>-0.1&&x<100.1&&y>-0.1&&y<60.1;})}; }`);
  let r=roda('data.Q2.estudos=[]; tenta()');
  ck(r.ok && Math.abs(r.x-50)<0.01 && Math.abs(r.y-30)<0.01,'quadra vazia: no meio, como antes');
  r=roda(`data.Q2.estudos=[est('TESTE-X',meio(50,30))]; tenta()`);
  ck(r.ok && !r.sobre.length && r.dentro && Math.abs(r.x-50)>=8-0.05,'meio ocupado: ao lado, com 2 m de folga e dentro da quadra (x='+r.x.toFixed(1)+')');
  ck(r.igual,'a ordem e o desenho das parcelas não mudam');
  r=roda(`data.Q2.estudos=[est('F',meio(50,30),{finalizacao:{em:'2026-12-01'}})]; tenta()`);
  ck(r.ok && Math.abs(r.x-50)<0.01,'estudo finalizado não ocupa lugar');
  r=roda(`data.Q2.estudos=[]; for(var i=0;i<13;i++) data.Q2.estudos.push(est('C'+i,meio(4+i*7.5,30))); data.Q2.estudos.push(est('L',null)); tenta()`);
  ck(!r.ok && r.sobre.length>0 && Math.abs(r.x-50)<0.01,'sem lugar: fica no meio e acusa '+r.sobre.join(', '));
  /* o aviso na tela */
  const el={}; c.document={getElementById:()=>({querySelector:s=>(el[s]=el[s]||{}),querySelectorAll:()=>[]})};
  roda(`_croquiEdit={qid:'Q2',sid:'NOVO',pos:meio(50,30)}; croquiEditPanel(croquiGrade(est('NOVO'),_croquiEdit.pos));`);
  ck(/Sobreposto a C\d+(, C\d+)*\. Arraste para o lugar certo\./.test(el['.croqui-info'].innerHTML),'o painel avisa: '+(/Sobreposto[^<]*/.exec(el['.croqui-info'].innerHTML)||[''])[0]);
  ck(/if\(!draft\) croquiLugarLivre\(g0,qid,pos,sid\)/.test(fs.readFileSync('modulos/croqui-editor.js','utf8')),'o editor procura o lugar ao abrir pela primeira vez');
}
console.log('\n--- Importar planilha com código que já existe ---');
{
  const P=require('./_planilha_real.cjs'), c=P.novo([P.estudo()]);
  c.copyStudyModelo('Q1','S1'); const r=P.importar(c,null,c.copiado);
  ck(c.__d.Q1.estudos.length===1 && /já é de outro estudo/.test(r.alertas.join()),'não cria o segundo');
  c.__d.Q1.estudos[0].codigo='EST-1 (origem)'; P.importar(c,null,c.copiado);
  ck(c.__d.Q1.estudos.length===2,'com o código livre, cria');
}

console.log('\n--- Números e textos da lista dos testadores (B12, B13, B14, F12, clima) ---');
{
  const X=montar(), {c,roda}=X;
  ck(/morto 450,5 mL/.test(c.calcCfgResumo({len:5,wid:3,plots:4,vol:200,dead:450.5})),'B13: resumo da calculadora com 450,5 mL, sem arredondar');
  const cl={temp:21.4,umidade:71.6,vpd:0.86,vento:8.7,chuva:0.3,fonte:'openmeteo'};
  const t=c.carimboHtml({clima:cl,ndvi:{ndvi:0.713}},'2026-12-26','08:00').replace(/<[^>]+>/g,' ');
  ck(/21,4 °C/.test(t)&&/VPD 0,86/.test(t)&&/8,7 km\/h/.test(t)&&/0,3 mm/.test(t)&&/NDVI 0,71/.test(t)&&!/\d\.\d/.test(t),'B14: carimbo com vírgula: '+t.replace(/\s+/g,' ').slice(0,90));
  ck(!/\d\.\d/.test(c._carimboTSV({clima:cl})),'e na cópia para planilha: '+c._carimboTSV({clima:cl}).trim());
  ck(c.climaMotivo('Daily API request limit exceeded. Please try again tomorrow.')==='Previsão indisponível: limite de consultas do serviço de clima. Tente de novo amanhã.','limite do serviço de clima em português');
  ck(/em um minuto/.test(c.climaMotivo('Minutely API request limit exceeded. Please try again in one minute.'))&&!/[Ii]nvalid/.test(c.climaMotivo('Invalid latitude')),'outros motivos também');
  const el={innerHTML:''}; c.document={getElementById:()=>el};
  c.quadraNome=q=>'Labin';
  roda(`LOCAIS={L1:{nome:'Iracemápolis'},L2:{nome:'Rio Claro'}}; QLOCAL={Q1:'L1',Q2:'L2'}; data.Q2.estudos=[normalizeStudy({id:'u',codigo:'TESTE-USUARIO-1',tratamentos:[]})];
    getCulturas=getCulturas||function(){return [];}; renderSearchResults('labin');`);
  ck(/Labin<\/span>[\s\S]*?Iracemápolis/.test(el.innerHTML)&&/Rio Claro/.test(el.innerHTML),'F12: quadras de mesmo nome saem com o local');
  roda(`renderSearchResults('usuário 1');`);
  ck(/TESTE-USUARIO-1/.test(el.innerHTML)&&/Labin · Rio Claro/.test(el.innerHTML),'"usuário 1" acha TESTE-USUARIO-1');
}
console.log('\n'+p+' ok, '+f+' falhas'); process.exit(f?1:0);
