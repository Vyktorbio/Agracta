/* IMPORTAR A PLANILHA NUM ESTUDO QUE JÁ EXISTE
 *   node tests/test_planilha_assinada.js
 * As notas da planilha entravam na avaliação assinada, a assinatura deixava de
 * conferir e a trilha não dizia que notas entraram. */
'use strict';
const assert=require('assert'),P=require('./_planilha_real.cjs');
let n=0; const ok=(c,m)=>{ assert.ok(c,m); n++; console.log('  ok   '+m); };
const S='Severidade';
const plan=(vari)=>{ const L=()=>Array(20).fill(''),a=[['Número de Estudo','EST-1','','Data de início (1ª aplicação)','01/11/2026'],['Cultura','Soja','','Número de repetições',4]],g=L(),g2=L();
  g[11]='AVALIAÇÃO '+vari+' 08/11/2026'; g[19]=''; a.push(g,g2);
  [[9,9,9,9],[7,7,7,7]].forEach((x,i)=>{ const l=L(); l[11]=i+1; x.forEach((v,k)=>l[12+k]=v); a.push(l); });
  a.push(['Nº','Tratamentos','Ingrediente ativo','Concentração','Dose'],[1,'Testemunha'],[2,'Prod A','','','0,5 L/ha']); return P.gravar(a,'campo-'+vari+'.xlsx'); };
const estudo=()=>{ const s=P.estudo({nt:2,vars:[S]}); s.avaliacoes[0].notas={T1R1:{[S]:'80'},T2R1:{[S]:'20'}}; return s; };
const assina=(c,a)=>{ const A=c.AssinaturaCore,z=A.assinar('avaliacao',A.conteudoAvaliacao(a),{por:'d@x.com',nome:'Diretora',significado:'x'}); a.carimbo={rubrica:A.rubricaDe(z),assinatura:z,rubricaNome:'Diretora'}; };
const confere=(c,a)=>c.AssinaturaCore.conferir(a.carimbo.assinatura,c.AssinaturaCore.conteudoAvaliacao(a)).ok;
const trilha=w=>w.audit.filter(e=>e.action==='Notas importadas da planilha');

for(const vari of ['Vigor',S]){
  const c=P.novo(), s=c.normalizeStudy(estudo()); assina(c,s.avaliacoes[0]); assert.ok(confere(c,s.avaliacoes[0]));
  const w=P.noCadastro(c,s,plan(vari)), a=w.avaliacoes.find(x=>x.data==='2026-11-08');
  ok(JSON.stringify(a.notas)===JSON.stringify(s.avaliacoes[0].notas)&&a.variaveis.join()===S,'assinada não recebe nota ('+vari+')');
  ok(confere(c,a),'a assinatura continua conferindo');
  ok(/Avaliação assinada não recebeu as notas da planilha: 08\/11\/2026/.test(c.avisos.join()),'o aviso diz qual avaliação');
  ok(!trilha(w).length,'e a trilha não diz que entrou nota');
}
{
  const c=P.novo(), w=P.noCadastro(c,estudo(),plan('Vigor')), t=trilha(w), a=w.avaliacoes.find(x=>x.data==='2026-11-08');
  ok(a.notas.T2R4.Vigor===7&&a.notas.T1R1[S]==='80','sem assinatura, as notas entram e as que havia ficam');
  ok(t.length===1&&t[0].avid==='A1'&&/08\/11\/2026: 8 notas \(Vigor\)\. Variável nova: Vigor\. Origem: campo-Vigor\.xlsx/.test(t[0].details),'a trilha diz avaliação, variável, quantidade e arquivo');
  ok(t[0].mudancas.length===8&&t[0].total_mudancas===8&&t[0].mudancas.every(m=>m.variavel==='Vigor'&&m.de===''&&m.para===(m.parcela[1]==='1'?'9':'7')),'com cada nota que entrou');
  ok(!c.avisos.length,'sem nada a conferir, sem aviso');
}
{ /* nota diferente na mesma parcela: outra avaliação, e nenhuma das duas se perde */
  const c=P.novo(), w=P.noCadastro(c,estudo(),plan(S)), t=trilha(w), d=w.avaliacoes.filter(x=>x.data==='2026-11-08');
  ok(d.length===2&&d[0].notas.T1R1[S]==='80'&&!d[0].notas.T1R2&&d[1].notas.T1R1[S]===9,'nota diferente da lançada entra como outra avaliação');
  ok(t.length===1&&t[0].mudancas.length===8&&t[0].avid===d[1].id&&/diferente da lançada: 08\/11\/2026/.test(c.avisos.join()),'com aviso e trilha');
  const c2=P.novo(), w2=P.noCadastro(c2,w,plan(S));
  ok(w2.avaliacoes.filter(x=>x.data==='2026-11-08').length===2&&trilha(w2).length===1&&!c2.avisos.length,'importar o mesmo arquivo de novo não repete');
}
{ /* mesma nota na parcela já lançada: completa a avaliação que existe */
  const c=P.novo(), s=estudo(); s.avaliacoes[0].notas={T1R1:{[S]:'9'},T2R1:{[S]:'7'}}; const w=P.noCadastro(c,s,plan(S)), t=trilha(w);
  ok(w.avaliacoes.filter(x=>x.data==='2026-11-08').length===1&&t.length===1&&t[0].mudancas.length===6&&!t[0].mudancas.some(m=>m.parcela==='T1R1'||m.parcela==='T2R1')&&!/Variável nova/.test(t[0].details),'na mesma variável, só as parcelas vazias recebem e só elas vão à trilha');
}
{
  const c=P.novo(), s=P.J(estudo()); s.avaliacoes=[]; const w=P.noCadastro(c,s,plan(S));
  ok(trilha(w).length===1&&trilha(w)[0].mudancas.length===8,'avaliação que nasce da planilha também entra na trilha');
  const r=P.importar(P.novo(),plan(S)); ok(trilha(r.estudo).length===1&&trilha(r.estudo)[0].mudancas.length===8,'e no estudo criado da planilha');
}
console.log('test_planilha_assinada: '+n+' ok');
