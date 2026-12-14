/* Bug 14 — trilha obrigatória (vendor/versoes-core.js + firestore.rules).
   O banco exige o registro do histórico `<rev>~<coleção>~<id>` para criar,
   alterar ou apagar dado bruto de estudo. Aqui, sem emulador: a lista de
   coleções é a MESMA nos dois lados, o id é o que a regra monta, e o envio
   nunca passa do limite de registros por transação. O comportamento no banco
   está em tests/trilha-rules.cjs e tests/sync-firestore.cjs (emulador). */
const assert=require('assert/strict');
const fs=require('fs');
const V=require('../vendor/versoes-core.js');
let n=0; function ok(c,m){ assert.ok(c,m); n++; }
function eq(a,b,m){ assert.deepEqual(a,b,m); n++; }

/* A lista das regras é a do motor. Uma coleção a mais num lado só faria o
   banco recusar envios do app (ou deixar uma coleção sem trilha). */
const regras=fs.readFileSync('firestore.rules','utf8');
const m=/function trilhaObrigatoria\(collection\)\s*\{\s*return collection in \[([^\]]*)\]/.exec(regras);
ok(m,'firestore.rules tem trilhaObrigatoria()');
eq(m[1].split(',').map(s=>s.trim().replace(/'/g,'')).sort(),V.COLECOES_TRILHA.slice().sort(),'mesma lista de coleções nas regras e no motor');
ok(/comTrilha\(collection, document, resource == null \? \['criar', 'alterar'\] : \['alterar'\]\);\s*allow delete/.test(regras),'criar e alterar exigem a trilha, com a ação certa');
ok(/pode\('excluir'\)\)\s*&& comTrilha\(collection, document, \['apagar'\]\);/.test(regras),'apagar exige a trilha de apagar');
ok(new RegExp("LIMITE_TRILHA_POR_ENVIO \\("+V.LIMITE_TRILHA_POR_ENVIO+"\\)").test(regras),'o comentário das regras cita o limite em vigor');

/* O id é o que a regra procura: string(rev) + '~' + coleção + '~' + id. */
eq(V.idRegistro(42,'avaliacoes','A-1'),'42~avaliacoes~A-1');
ok(V.trilhaObrigatoria('avaliacoes')&&V.trilhaObrigatoria('estudos')&&V.trilhaObrigatoria('aplicacoes')&&V.trilhaObrigatoria('estudos_arquivo'));
ok(!V.trilhaObrigatoria('locais')&&!V.trilhaObrigatoria('notas_campo')&&!V.trilhaObrigatoria('media'));
ok(V.LIMITE_TRILHA_POR_ENVIO>0&&V.LIMITE_TRILHA_POR_ENVIO+4<=20,'raiz (2), cadastro e política + trilha cabem em 20 get/exists');

/* lotes(): no máximo LIMITE_TRILHA_POR_ENVIO pares marcados por lote, o par
   (dado + registro) nunca se separa, e par sem marca não conta. */
const par=(i,trilha)=>{const p=[{type:'set',data:{i},bytes:10},{type:'set',data:{h:i},bytes:10}];if(trilha)p.trilha=true;return p;};
let pares=[];for(let i=0;i<30;i++)pares.push(par(i,true));
let l=V.lotes(pares,4000,7500000);
eq(l.map(x=>x.length/2),[12,12,6],'30 avaliações viram 3 envios de até 12');
pares=[];for(let i=0;i<30;i++)pares.push(par(i,false));
eq(V.lotes(pares,4000,7500000).length,1,'coleção sem trilha não é dividida pelo limite');
pares=[];for(let i=0;i<40;i++)pares.push(par(i,i%2===0));
l=V.lotes(pares,4000,7500000);
ok(l.every(x=>x.length%2===0),'dado e registro andam juntos');
eq(l.map(x=>x.length/2),[24,16],'só os marcados contam: 12 marcados por envio');
eq(V.lotes([par(1,true),par(2,true),par(3,true)],4000,7500000,2).map(x=>x.length/2),[2,1],'limite explícito');

/* O adaptador: id previsível ao montar e refeito com a revisão de cada fatia. */
const sync=fs.readFileSync('firebase-sync.js','utf8');
ok(/V\.idRegistro\(rev,m\.colecao,m\.docId\)/.test(sync),'queueOps grava o registro no id previsível');
ok(/o\.ref=collectionRef\('historico'\)\.doc\(V\.idRegistro\(fatiaRev,o\.data\.colecao,o\.data\.docId\)\)/.test(sync),'cada fatia refaz o id com a revisão dela');
ok(/V\.trilhaObrigatoria\(m\.colecao\)\)par\.trilha=true/.test(sync),'o par de coleção com trilha vai marcado para lotes()');

console.log('Trilha obrigatória: regras e motor com a mesma lista, id previsível e '+V.LIMITE_TRILHA_POR_ENVIO+' por envio OK ('+n+' conferências).');
