/* Rodada de confirmação de 21/12 (5.8.0): "Não converge: data.brutoJson".
   O bruto (sub-amostras) e o varcfg vão para a nuvem como texto JSON. A mescla
   une os dois lados na ordem de quem é mais novo, e o mesmo bruto saía como
   outro texto a cada volta: o documento nunca convergia. Agora o texto sai com
   as chaves em ordem. */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const src=fs.readFileSync('firebase-sync.js','utf8');
function pega(n){const i=src.indexOf('function '+n+'(');if(i<0)throw new Error('não achei '+n);let j=i,d=0,v=false;for(;j<src.length;j++){if(src[j]==='{'){d++;v=true;}else if(src[j]==='}'){d--;if(v&&d===0){j++;break;}}}return src.slice(i,j);}
const ctx={JSON};vm.createContext(ctx);
vm.runInContext(pega('clone')+';'+pega('stable'),ctx);
const a={T2R3:{'Fitotoxicidade':{n:[1,2]}},T4R1:{'Folíolos com pústula':{n:3,N:10,x:undefined}}};
const b={T4R1:{'Folíolos com pústula':{N:10,n:3}},T2R3:{'Fitotoxicidade':{n:[1,2]}}};
const sa=ctx.stable(ctx.clone(a)), sb=ctx.stable(ctx.clone(b));
assert.equal(sa,sb,'mesmo bruto em outra ordem, mesmo texto');
assert.deepEqual(JSON.parse(sa),JSON.parse(JSON.stringify(b)),'o texto volta ao mesmo bruto (sem undefined)');
assert.ok(/brutoJson=stable\(clone\(av\.bruto\)\)/.test(src),'o bruto vai com as chaves em ordem');
assert.ok(/varcfgJson=stable\(clone\(av\.varcfg\)\)/.test(src),'o varcfg vai com as chaves em ordem');
console.log('ok - bruto e varcfg vão para a nuvem com as chaves em ordem');
