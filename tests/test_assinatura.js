/* ASSINATURA ELETRÔNICA POR SHA-256 (no lugar da rubrica desenhada)
 *
 * A assinatura é o SHA-256 do conteúdo assinado + quem, quando e o significado.
 * Mudou o dado depois de assinado? A conferência acusa. Mexeram em quem/quando?
 * Também acusa. Rodar: node tests/test_assinatura.js
 */
'use strict';
const assert=require('node:assert/strict'),crypto=require('crypto'),fs=require('fs');
const A=require('../vendor/assinatura-core.js'),E=require('../vendor/eventos-core.js');

/* O SHA-256 é o de verdade: confere com o do Node. */
assert.equal(E.sha256('abc'),crypto.createHash('sha256').update('abc').digest('hex'));

const av={id:'AV1',data:'2026-09-24',variaveis:['Sev'],tipos:{},notas:{T1R1:{Sev:'12'},T2R1:{Sev:'30'}},carimbo:{},_ts:1};
const quem={por:'ana@x',nome:'Machado, A.',significado:'Conferido e assinado',em:'2026-09-25T10:00:00.000Z'};
const s=A.assinar('avaliacao',A.conteudoAvaliacao(av),quem);
assert.equal(s.alg,'SHA-256');assert.match(s.hash,/^[0-9a-f]{64}$/);assert.match(s.conteudoHash,/^[0-9a-f]{64}$/);
assert.equal(A.rubricaDe(s),'sha256:'+s.hash);assert(A.ehEletronica(A.rubricaDe(s)));assert(!A.ehEletronica('data:image/png;base64,AAA'));
assert.equal(A.curto(s.hash),s.hash.slice(0,16).replace(/(.{4})(?=.)/g,'$1 '));

/* Determinística: mesma entrada, mesmo hash; ordem das chaves não importa. */
const av2={_ts:9,carimbo:{rubrica:'x'},notas:{T2R1:{Sev:'30'},T1R1:{Sev:'12'}},tipos:{},variaveis:['Sev'],data:'2026-09-24',id:'AV1'};
assert.equal(A.assinar('avaliacao',A.conteudoAvaliacao(av2),quem).hash,s.hash,'carimbo, _ts e ordem não mudam o hash');

/* Confere enquanto nada muda. */
assert.deepEqual(A.conferir(s,A.conteudoAvaliacao(av)),{ok:true,motivo:null});
/* Nota alterada depois de assinada. */
const mexida=JSON.parse(JSON.stringify(av));mexida.notas.T1R1.Sev='13';
assert.equal(A.conferir(s,A.conteudoAvaliacao(mexida)).motivo,'conteudo');
/* Troca de quem assinou ou de quando. */
assert.equal(A.conferir(Object.assign({},s,{nome:'Outra pessoa'}),A.conteudoAvaliacao(av)).motivo,'cabecalho');
assert.equal(A.conferir(Object.assign({},s,{em:'2026-09-26T10:00:00.000Z'}),A.conteudoAvaliacao(av)).motivo,'cabecalho');
assert.equal(A.conferir(null,{}).motivo,'invalida');

/* Finalização: cobre a estatística congelada e cada avaliação. */
const st={id:'S1',codigo:'E1',tratamentos:[{id:'T1'}],numRepeticoes:3,estatisticaFinal:{itens:[{p:0.01}]},avaliacoes:[av]};
const f=A.assinar('estudo.finalizacao',A.conteudoFinalizacao(st),quem);
assert(A.conferir(f,A.conteudoFinalizacao(st)).ok);
const st2=JSON.parse(JSON.stringify(st));st2.avaliacoes[0].notas.T2R1.Sev='31';
assert.equal(A.conferir(f,A.conteudoFinalizacao(st2)).motivo,'conteudo','nota mudada depois da finalização');
const st3=JSON.parse(JSON.stringify(st));st3.estatisticaFinal.itens[0].p=0.5;
assert.equal(A.conferir(f,A.conteudoFinalizacao(st3)).motivo,'conteudo','estatística congelada mexida');

/* Finalização vincula também aplicação, protocolo e plano, sem outro formulário. */
assert.equal(f.v,3);assert.equal(s.v,2);
for(const change of [x=>x.aplicacoes=[{data:'2026-11-06',dose:'2 L/ha'}],x=>x.protocoloVivo={versao:2},x=>x.numAplicacoes=3]){
 const altered=JSON.parse(JSON.stringify(st));change(altered);
 assert.equal(A.conferir(f,A.conteudoFinalizacao(altered)).motivo,'conteudo');
}
assert.equal(A.conferir({...f,v:1},A.conteudoFinalizacao(st)).motivo,'cabecalho','não permite rebaixar o escopo de uma assinatura v2');
const oldContent={estudo:'S1',codigo:'E1',tratamentos:st.tratamentos,numRepeticoes:3,estatisticaFinal:st.estatisticaFinal,
 avaliacoes:[{id:av.id,hash:crypto.createHash('sha256').update(E.estavel((({mais,...v1})=>v1)(A.conteudoAvaliacao(av)))).digest('hex')}]};
const hash=x=>crypto.createHash('sha256').update(E.estavel(x)).digest('hex');
const oldHeader={escopo:'estudo.finalizacao',conteudoHash:hash(oldContent),em:quem.em,por:quem.por,nome:quem.nome,significado:quem.significado};
const legacy={alg:'SHA-256',v:1,...oldHeader,hash:hash(oldHeader)};
assert.equal(A.conferir(legacy,A.conteudoFinalizacao(st)).ok,true,'assinatura antiga confere com o escopo original');
const applied={...st,aplicacoes:[{data:'2026-11-06',_ts:1}]};
const bound=A.assinar('estudo.finalizacao',A.conteudoFinalizacao(applied),quem);
applied.aplicacoes[0]._ts=2;assert.equal(A.conferir(bound,A.conteudoFinalizacao(applied)).ok,true,'carimbo técnico de merge não invalida aplicação');

/* Versão do conteúdo (escolha do Victor, 27/12). Assinaturas feitas pela 6.4.3, gravadas aqui como eram:
   valem pelo que cobriam. */
{const F={"st":{"id":"S9","codigo":"E9","tratamentos":[{"id":"T1","dose":"1"}],"numRepeticoes":4,"estatisticaFinal":{"itens":[{"p":0.02}]},"numAplicacoes":2,"desenho":"dbc","cultura":"Soja","parcelasPerdidas":[{"key":"T1R2","motivo":"chuva"}],"aplicacoes":[{"id":"p","data":"2026-12-01"}],"avaliacoes":[{"id":"V9","data":"2026-12-10","hora":"09:10","obs":"solo seco","tipo":"","bbch":"R1","variaveis":["Sev"],"tipos":{},"varcfg":{},"notas":{"T1R1":{"Sev":"12"}},"bruto":{"T1R1":{"Sev":["11","13"]}}}]},"av":{"alg":"SHA-256","v":1,"escopo":"avaliacao","conteudoHash":"a23976f78991a4df86a374feb072a54c60aad830443a10e8d00ce4204aefddca","em":"2026-12-20T10:00:00.000Z","por":"ana@ex.test","nome":"Ana","significado":"Conferido","hash":"bf9ee414b604a14187224aefd213ef1158774c89b8187caf1b5cc2afa246795d"},"fin":{"alg":"SHA-256","v":2,"escopo":"estudo.finalizacao","conteudoHash":"713a9c328a8d3202cb094a3ea0c5fef08ba83f011e5b8880c4f5883171013d2c","em":"2026-12-20T10:00:00.000Z","por":"ana@ex.test","nome":"Ana","significado":"Conferido","hash":"30ffd191284174b2bae798609734c8025f8cd7e2712e852c1af959c1707ab83b"}};
 const cp=o=>JSON.parse(JSON.stringify(o)),av=o=>A.conferir(F.av,A.conteudoAvaliacao(o.avaliacoes[0])),fin=o=>A.conferir(F.fin,A.conteudoFinalizacao(o));
 assert(F.av.v===1&&F.fin.v===2&&av(F.st).ok&&fin(F.st).ok,'assinaturas antigas continuam valendo');
 let m=cp(F.st);m.avaliacoes[0].obs='outra';m.avaliacoes[0].hora='10:00';m.parcelasPerdidas=[];m.estatisticaPlanejada={posteste:'snk'};assert(av(m).ok&&fin(m).ok,'o que elas não cobriam não as derruba');
 m=cp(F.st);m.avaliacoes[0].notas.T1R1.Sev='13';assert(!av(m).ok&&!fin(m).ok,'a nota, sim');
 /* As novas cobrem mais. */
 const q={em:quem.em,por:quem.por,nome:quem.nome},na=A.assinar('avaliacao',A.conteudoAvaliacao(F.st.avaliacoes[0]),q),nf=A.assinar('estudo.finalizacao',A.conteudoFinalizacao(F.st),q);
 for(const [nome,muda,naAv] of [['hora',x=>x.avaliacoes[0].hora='10:00',1],['observação',x=>x.avaliacoes[0].obs='outra',1],['momento',x=>x.avaliacoes[0].momento={valor:7,unidade:'DAT'},1],
  ['leitura B',x=>x.avaliacoes[0].avaliadores={B:{nome:'Bia',notas:{T1R1:{Sev:'11'}}}},1],['parcela perdida',x=>x.parcelasPerdidas=[]],['teste de médias',x=>x.estatisticaPlanejada={posteste:'snk'}],['cultura',x=>x.cultura='Milho']]){
  const x=cp(F.st);muda(x);assert.equal(A.conferir(nf,A.conteudoFinalizacao(x)).motivo,'conteudo','finalização cobre '+nome);
  assert.equal(A.conferir(na,A.conteudoAvaliacao(x.avaliacoes[0])).ok,!naAv,'avaliação e '+nome);}
 /* Vazio e ausente são o mesmo, e o carimbo da mescla não conta. */
 m=cp(F.st);m.avaliacoes[0].avaliadores={A:{nome:'',notas:{},bruto:{},_ts:5},B:null};m.estatisticaPlanejada=null;assert(A.conferir(na,A.conteudoAvaliacao(m.avaliacoes[0])).ok&&A.conferir(nf,A.conteudoFinalizacao(m)).ok,'vazio não derruba');
 assert.equal(A.conferir({...na,v:1},A.conteudoAvaliacao(F.st.avaliacoes[0])).motivo,'cabecalho','não se rebaixa a versão');}

/* Protocolo: cobre o retrato aprovado. */
const pv={versao:1,retrato:{tratamentos:[{id:'T1',dose:'1 L/ha'}]}};
const p=A.assinar('protocolo.aprovado',A.conteudoProtocolo(pv),quem);
assert(A.conferir(p,A.conteudoProtocolo(pv)).ok);
assert.equal(A.conferir(p,A.conteudoProtocolo({versao:1,retrato:{tratamentos:[{id:'T1',dose:'2 L/ha'}]}})).motivo,'conteudo');

/* No app: sem desenho, e os três pontos assinam por SHA-256. */
const app=require('./_fonte_app.cjs')(),html=fs.readFileSync('index.html','utf8');
assert(!/rubricaCanvas|_rubricaCompacta/.test(app+html),'o desenho saiu');
assert(/assinatura-core\.js\?v=\d+/.test(html),'motor carregado');
for(const esc of ["'estudo.finalizacao'","'protocolo.aprovado'","'avaliacao'"])assert(app.includes('_assinaturaNova('+esc),'assina '+esc);
console.log('Assinatura SHA-256: hash real, determinística, acusa conteúdo e cabeçalho alterados; finalização, protocolo e avaliação assinam sem desenho OK.');
