/* O NÚMERO DO TRATAMENTO DA PLANILHA MANDA, E CAMPO VAZIO FICA VAZIO
 *   node tests/test_planilha_tratamentos.js
 * Com o 3 faltando, o 4 virava T3 e as notas dele iam para um T4 que não existia;
 * testemunha com "-" sumia e o Prod A recebia as notas dela; "Cultivar:" vazio
 * virava "Equipamento:". */
'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),P=require('./_planilha_real.cjs'),X=P.XLSX;
let n=0; const ok=(c,m)=>{ assert.ok(c,m); n++; console.log('  ok   '+m); };
const N=[[80.5,81,82,83],[20,21.25,22,23],[10,11,12,13],[5,6,7,8]];
const OK=[['Testemunha',''],['Prod A','0,5 L/ha'],['Prod B','1,25 L/ha'],['Prod C','2 L/ha']];
/* modelos/modelo-protocolo.xls preenchido; ele vem com zeros na grade. */
function modelo(trats,notas,o){ o=o||{};
  const wb=X.read(fs.readFileSync(path.join(__dirname,'../modelos/modelo-protocolo.xls'))),ws=wb.Sheets[wb.SheetNames[0]];
  const put=(r,c,v)=>{ ws[X.utils.encode_cell({r,c})]=typeof v==='number'?{t:'n',v}:{t:'s',v}; };
  put(4,1,'EST-M'); put(6,3,'Soja'); put(8,3,'05/12/2026'); put(11,3,4); if(o.nt) put(10,3,o.nt); put(15,11,'AVALIAÇÃO Severidade 12/12/2026');
  trats.forEach((t,i)=>{ if(!t) return; put(17+i,1,t[0]); put(17+i,4,t[1]); put(17+i,6,2); put(17+i,7,14); });
  notas.forEach((l,i)=>(l||[]).forEach((x,k)=>put(17+i,12+k,x)));
  if(o.mexe) o.mexe(ws,put);
  const f=path.join(P.pasta,'m'+Math.random().toString(36).slice(2)+'.xlsx'); fs.writeFileSync(f,X.write(wb,{type:'buffer',bookType:'xlsx'})); return f; }
const lido=s=>s.tratamentos.map(t=>{ const l=[1,2,3,4].map(r=>{ for(const a of s.avaliacoes){ const x=(a.notas||{})[t.id+'R'+r]; if(x&&x.Severidade!=null) return x.Severidade; } return '.'; }); return t.id+':'+(t.produto||'?')+'='+l.join(','); }).join(' | ');
const orfas=s=>{ const ids=s.tratamentos.map(t=>t.id); return Object.keys(P.notas(s)).filter(k=>ids.indexOf(k.split('|')[1].replace(/R\d+$/,''))<0); };
const T=(i,j)=>'T'+i+':'+OK[(j||i)-1][0]+'='+N[(j||i)-1].join(',');
const imp=f=>P.importar(P.novo(),f);

let r=imp(modelo(OK,N,{nt:4}));
ok(lido(r.estudo)===[T(1),T(2),T(3),T(4)].join(' | ')&&!/⚠/.test(r.previa),'planilha completa: tudo no lugar, sem aviso');
r=imp(modelo(OK.slice(0,3),N.slice(0,3)));
ok(r.estudo.tratamentos.length===3&&!orfas(r.estudo).length&&!/⚠/.test(r.previa),'linhas do modelo não usadas no fim não viram tratamento');
for(const nt of [0,3,4]){
  r=imp(modelo([OK[0],OK[1],null,OK[3]],[N[0],N[1],null,N[3]],{nt}));
  ok(lido(r.estudo)===[T(1),T(2),'T3:?=.,.,.,.',T(4)].join(' | ')&&!orfas(r.estudo).length,'linha 3 em branco (informado: '+nt+'): o 4 segue T4 com as notas dele, e o T3 fica sem nota');
  ok(/Tratamento sem produto na planilha: T3/.test(r.previa),'e a prévia avisa');
}
r=imp(modelo([OK[0],OK[1],OK[3]],[N[0],N[1],N[3]],{mexe:(ws,put)=>{ put(19,0,4); put(19,11,4); for(const l of [20,21,22]) put(l,0,''); }}));
ok(lido(r.estudo)===[T(1),T(2),'T3:?=.,.,.,.',T(4)].join(' | ')&&/sem produto na planilha: T3/.test(r.previa),'numerada 1, 2, 4: o 4 é T4');
r=imp(modelo([OK[0],OK[1],null,OK[3]],[N[0],N[1],null,N[3]],{mexe:(ws,put)=>put(19,0,'')}));
ok(lido(r.estudo)===[T(1),T(2),'T3:?=.,.,.,.',T(4)].join(' | '),'linha 3 sem nem o número: a tabela continua');
r=imp(modelo([['-','-'],OK[1],OK[2],OK[3]],N,{nt:4}));
ok(lido(r.estudo)===['T1:?='+N[0].join(','),T(2),T(3),T(4)].join(' | ')&&/sem produto na planilha: T1/.test(r.previa),'testemunha com "-": fica no T1 com as notas dela');
r=imp(modelo([null,OK[1],OK[2]],N.slice(0,3)));
ok(/^T1:\?=80.5/.test(lido(r.estudo))&&/sem produto na planilha: T1/.test(r.previa),'linha com nota e sem produto não some');
r=imp(P.gravar([['Número de Estudo','X'],['Tratamentos','Nome comercial','Dose (L/ha)'],['T1','Testemunha','-'],['T2','A','0,5'],['T4','B','1']]));
ok(r.estudo.tratamentos.map(t=>t.id+t.produto).join()==='T1Testemunha,T2A,T3,T4B','planilha comum com T1, T2, T4');
r=imp(P.gravar([['Número de Estudo','X'],['Nº','Tratamentos','Dose (L/ha)'],[101,'Testemunha',''],[102,'A','0,5'],[103,'B','1']]));
ok(r.estudo.tratamentos.map(t=>t.id).join()==='T1,T2,T3'&&/com saltos/.test(r.previa),'numeração 101, 102: fica T1 a T3, com aviso');
r=imp(P.gravar([['Número de Estudo','X'],['Nº','Tratamentos','Dose (L/ha)'],[1,'Testemunha',''],[1,'A','0,5'],[2,'B','1']]));
ok(r.estudo.tratamentos.map(t=>t.id+t.produto).join()==='T1Testemunha,T2A,T3B'&&/repetida/.test(r.previa),'número repetido: nenhum id em dobro, com aviso');
{ const vazia=P.novo(); const p=vazia._importParse(X.utils.sheet_to_json(P.ler(path.join(__dirname,'../modelos/modelo-protocolo.xls')).Sheets.Sheet1,{header:1,blankrows:false,defval:''}));
  ok(p.tratamentos.length===6&&!p.warnings.some(w=>/sem produto/.test(w)),'modelo em branco segue mostrando as linhas numeradas'); }
{ const c=P.novo(),w=P.noCadastro(c,P.estudo({s:{avaliacoes:[]}}),modelo([OK[0],OK[1],null,OK[3]],[N[0],N[1],null,N[3]]));
  w.avaliacoes=w.avaliacoes.filter(a=>a.id!=='A1');
  ok(lido(w)===[T(1),T(2),'T3:?=.,.,.,.',T(4)].join(' | ')&&/sem produto na planilha: T3/.test(c.avisos.join()),'mesma regra em Editar estudo, com aviso'); }

r=imp(modelo(OK,N));
const pr=r.estudo.protocolo, cheios=Object.keys(pr).filter(k=>pr[k]).sort().join();
ok(cheios==='cultura'&&r.estudo.variedade===''&&r.estudo.tratamentos[0].volume==='','campo vazio na planilha fica vazio, e não com o rótulo do vizinho');
r=imp(modelo(OK,N,{mexe:(ws,put)=>{ put(3,5,'M6410'); put(9,7,'DIC'); put(5,7,'150'); put(7,3,'Ferrugem'); }}));
ok(r.estudo.variedade==='M6410'&&r.estudo.protocolo.delineamento==='DIC'&&r.estudo.protocolo.volumeCalda==='150'&&r.estudo.alvo==='Ferrugem','campo preenchido continua lido');
console.log('test_planilha_tratamentos: '+n+' ok');
