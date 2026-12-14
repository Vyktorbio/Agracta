/* CARREGAR OS DADOS DO APARELHO NORMALIZA OS ESTUDOS, NOS DOIS CAMINHOS.
 *
 * Até a 4.7.8 isso morava num override no fim do app.js (`load=function(){
 * _origLoad(); ...normalizeStudy...}`). Na 4.7.9 virou o fim da própria
 * `load`. A ordem importa e foi mantida: o save() da inicialização grava o
 * que estava no aparelho, e só depois os estudos ganham os campos novos.
 *
 * Rodar: node tests/test_load_normaliza.js
 */
'use strict';
const assert=require('node:assert/strict'), vm=require('vm');
const src=require('./_fonte_app.cjs')();
function pega(nome){
  const i=src.indexOf('function '+nome+'(');
  assert.ok(i>=0,'falta a função '+nome);
  let prof=0,abriu=false,j=i;
  for(;j<src.length;j++){
    if(src[j]==='{'){prof++;abriu=true;}
    else if(src[j]==='}'&&--prof===0&&abriu){j++;break;}
  }
  return src.slice(i,j);
}
assert.equal(src.split('function load(').length,2,'uma função load só');

function roda(salvo){
  const gravado=[];
  const ctx={ JSON, Object, Array,
    DD:{Q1:{nome:'Q1'}},
    data:null,
    localStorage:{getItem:k=>k==='iracema-v7'?salvo:null},
    ensureConfig(){},
    save(){ gravado.push(JSON.stringify(ctx.data)); },
    normalizeStudy:s=>Object.assign({normalizado:true},s) };
  ctx.window=ctx;
  vm.createContext(ctx);
  vm.runInContext(pega('load')+'\nload();',ctx);
  return {data:ctx.data, gravado};
}

/* 1. Com dados no aparelho: carrega, grava como estava e normaliza depois. */
let r=roda(JSON.stringify({Q1:{estudos:[{id:'S1'}]}, Q2:{estudos:[{id:'S2'}]}}));
assert.equal(r.data.Q1.estudos[0].normalizado,true,'estudo da quadra conhecida normalizado');
assert.equal(r.data.Q2.estudos[0].normalizado,true,'estudo da quadra criada pelo usuário normalizado');
assert.equal(r.gravado.length,1,'gravou uma vez na inicialização');
assert.ok(!/normalizado/.test(r.gravado[0]),'o que foi gravado é o que estava no aparelho, sem os campos novos');

/* 2. Sem nada no aparelho: começa do padrão e não quebra. */
r=roda(null);
assert.deepEqual(Object.keys(r.data),['Q1']);
assert.deepEqual([...r.data.Q1.estudos],[]);
assert.equal(r.gravado.length,0);

/* 3. Dado corrompido no aparelho: cai no padrão, como sempre caiu. */
r=roda('{quebrado');
assert.deepEqual(Object.keys(r.data),['Q1']);

console.log('Carregar do aparelho: estudos normalizados nos dois caminhos, gravação da inicialização intacta OK.');
