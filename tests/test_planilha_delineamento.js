/* DELINEAMENTO, IDA E VOLTA DA PLANILHA
 *   node tests/test_planilha_delineamento.js
 * DIC exportado e importado voltava DBC, e o F ia de 9,8 para 639,6. */
'use strict';
const assert=require('assert'),P=require('./_planilha_real.cjs');
let n=0; const ok=(c,m)=>{ assert.ok(c,m); n++; console.log('  ok   '+m); };
const SEV=[[40,44,48,60],[20,25,28,39],[15,21,26,33],[10,16,19,30]];
const val=(i,r,v)=>v==='Massa'?[1.571,0.125,12.875,2.5][r-1]+i:SEV[i-1][r-1];
const vaiVolta=async(o,colar)=>{ const s=P.estudo(Object.assign({vars:['Severidade','Massa'],val},o)),c=P.novo([s]); let r;
  const nova=()=>{ c.__d.Q1.estudos[0].codigo='EST-1 (origem)'; }; /* código repetido não cria estudo (27/12) */
  if(colar){ c.copyStudyModelo('Q1','S1'); nova(); r=P.importar(c,null,c.copiado); } else { const arq=await P.baixar(c); nova(); r=P.importar(c,arq); }
  return {c,s:c.normalizeStudy(P.J(s)),v:c.normalizeStudy(r.estudo),r}; };
(async()=>{
  console.log('Delineamento');
  const F=(c,s)=>{ const x=c.statDBC(s,s.avaliacoes[0],'Severidade'); return x&&[x.dfb,x.dfe,+x.F.toFixed(3),JSON.stringify(x.letras)].join(' '); };
  for(const [d,txt,rot] of [['dbc','DBC','DBC'],['dic','DIC','DIC'],['dic','','DIC sem texto'],['dbc','','DBC sem texto']]){
    const {c,s,v,r}=await vaiVolta({s:{desenho:d,delineamento:txt}});
    ok(v.desenho===d&&c._bioestatDelineamentoPayload(v)===d&&F(c,v)===F(c,s),rot+': mesmo desenho, F e letras ('+F(c,v)+')');
    assert.ok(!/Delineamento não/.test(r.previa));
  }
  { const {c,v}=await vaiVolta({s:{desenho:'dic',delineamento:'DIC'}}); ok(!v.randomizado&&!v.randomizacao,'DIC importado não ganha sorteio'); 
    const novo=c.normalizeStudy({id:'N',desenho:'dic',numRepeticoes:4,tratamentos:[{id:'T1'},{id:'T2'},{id:'T3'},{id:'T4'}]}); ok(c.buildRandomizacao(novo).modelo==='planilha','DIC novo segue no modelo da Plantec'); }
  {
    const {c,s,v,r}=await vaiVolta({s:{desenho:'dql',delineamento:'DQL',randomizado:true}});
    ok(v.desenho==='dql'&&c._bioestatDelineamentoPayload(v)==='dql','quadrado latino volta quadrado latino');
    ok(F(c,v)===null&&/ordem das parcelas/.test(c.estudoTemReplicacao(v,v.avaliacoes[0],'Severidade').motivo)&&!v.randomizacao.ordem.some(p=>p.colQL),'sem a ordem do campo não há análise com coluna inventada');
    ok(/Cole em Randomização/.test(r.avisos.join()),'e o aviso diz o que falta');
    ok(c.ensureStudyRandomizacao(v).semCroqui===true,'abrir o estudo não sorteia por cima');
    const real=c.ensureStudyRandomizacao(s), p=c.parseRandomizacaoText(v,c.randomizacaoToText(s));
    ok(p.ok,'colar a ordem do campo é aceito'); 
    let pediu=null; c._formulario=(o,f)=>{ pediu=o.titulo; f({m:'croqui do campo'}); }; c.closeRandomizacaoModal=()=>{};
    c._bloqueadoPorFinalizacao=()=>false;
    c._rzMotivoParaMudar('Q1',v.id,v,'Salvar a ordem',()=>{ v.randomizacao=p.randomizacao; });
    ok(pediu==='Salvar a ordem'&&F(c,v)===F(c,s)&&F(c,v)!==null&&real.ordem.every(x=>x.colQL),'com ela, F igual ao do estudo original');
    pediu=null; c._rzMotivoParaMudar('Q1',v.id,v,'De novo',()=>{ pediu='mudou'; }); ok(pediu===null,'depois disso a ordem volta a ficar travada');
  }
  { const s={desenho:'subdividida',delineamento:'Parcelas subdivididas (DBC)'}; const {c,v,r}=await vaiVolta({s});
    ok(v.desenho==='subdividida'&&/Falta o nível/.test(c.delineamentoPendencia(v))&&/informe os níveis/.test(r.avisos.join()),'subdividida volta subdividida e pede os níveis'); }
  { const {c,v}=await vaiVolta({s:{desenho:'faixas',delineamento:'DBC'}}); ok(v.desenho==='faixas'&&F(c,v)===null,'faixas não volta como blocos'); }
  { const c=P.novo(); const D=c._protoDesenho;
    ok(D('Delineamento inteiramente casualizado')==='dic'&&D('Blocos casualizados')==='dbc'&&D('Quadrado Latino 4x4')==='dql'&&D('DBC em parcelas subdivididas')==='subdividida'&&D('DBC')==='dbc'&&D('Lattice')===''&&D('')==='','nomes por extenso');
    const r=P.importar(c,P.gravar([['Número de Estudo','X','Delineamento estatístico','Lattice 3x3'],['Nº','Tratamentos','Dose (L/ha)'],[1,'Testemunha',''],[2,'A',1]]));
    ok(r.estudo.desenho==='dbc'&&/Delineamento não reconhecido: "Lattice 3x3"/.test(r.previa),'nome desconhecido: aviso na prévia'); }
  { const c=P.novo([P.estudo({s:{desenho:'dic',delineamento:'DIC'}})]), f=await P.baixar(c), w=P.noCadastro(c,P.estudo(),f);
    ok(w.desenho==='dic'&&w.delineamento==='DIC'&&w.audit.some(e=>/Delineamento: Blocos ao acaso \(DBC\) -> Inteiramente casualizado \(DIC\)/.test(e.details)),'no cadastro o seletor acompanha, com linha na trilha'); }
  console.log('test_planilha_delineamento: '+n+' ok');
})().catch(e=>{ console.error(e); process.exit(1); });
