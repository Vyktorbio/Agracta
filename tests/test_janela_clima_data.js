/* A conferência da janela do protocolo usa o clima DA APLICAÇÃO.
 *
 * O QUE ESTE TESTE PROTEGE
 *
 * Uma aplicação lançada com data passada (30/11) e 26 °C digitados era
 * conferida — e gravada — com os 32,8 °C que a estação marcava na hora do
 * lançamento. Virava "fora da janela" sem ter saído dela.
 *
 *  1. O que foi digitado nas condições vale primeiro.
 *  2. O clima da estação (que é o de AGORA) só entra quando a aplicação é de
 *     hoje e nada foi digitado. No laboratório, nunca.
 *  3. Na primeira aplicação do estudo não existe intervalo desde a anterior:
 *     a conferência não cobra isso. Sem data, continua lacuna.
 *
 * Rodar: node tests/test_janela_clima_data.js
 */
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const src=fs.readFileSync('app.js','utf8');
function fn(nome){const i=src.indexOf('function '+nome+'(');assert.ok(i>=0,nome);let d=0;for(let k=src.indexOf('{',i);k<src.length;k++){if(src[k]==='{')d++;else if(src[k]==='}'&&--d===0)return src.slice(i,k+1);}}
const ctx={};vm.createContext(ctx);
vm.runInContext(['pD','isoToBR','daysBetween','_janelaIntervalo','_janelaEhPrimeira','_janelaParaConferir','_janelaClimaEfetivo'].map(fn).join('\n'),ctx);
const J=require('../vendor/janela-core.js');
let passou=0;
function ck(ok,n){ assert.ok(ok,n); passou++; console.log('  ok    '+n); }

const estacao={fonte:'estacao',temp:32.8,umidade:56,vento:1};
const HOJE='2026-12-14';

console.log('\n--- 1. digitado vale primeiro ---');
let c=ctx._janelaClimaEfetivo({}, estacao, '2026-11-30', HOJE, {temp:26,umidade:70,vento:6}, false);
ck(c.temp===26 && c.umidade===70 && c.vento===6 && c.fonte==='manual','aplicação passada com 26 °C digitado usa 26 °C');
c=ctx._janelaClimaEfetivo({}, estacao, HOJE, HOJE, {temp:24}, false);
ck(c.temp===24,'mesmo hoje, o digitado ganha da estação');
ck(c.umidade===null && c.vento===null,'o que não foi digitado fica sem valor (vira lacuna, não vira estação)');

console.log('\n--- 2. estação só quando é hoje ---');
ck(ctx._janelaClimaEfetivo({}, estacao, '2026-11-30', HOJE, null, false)===null,'data passada sem nada digitado: sem clima, não o de agora');
ck(ctx._janelaClimaEfetivo({}, estacao, HOJE, HOJE, null, false)===estacao,'aplicação de hoje sem nada digitado: clima da estação');
ck(ctx._janelaClimaEfetivo({}, estacao, '', HOJE, null, false)===estacao,'sem data ainda: trata como agora');
ck(ctx._janelaClimaEfetivo({}, estacao, HOJE, HOJE, null, true)===null,'laboratório: a estação não descreve a sala');
ck(ctx._janelaClimaEfetivo({}, estacao, HOJE, HOJE, {aplicador:'X'}, false)===estacao,'condição sem clima (só aplicador) não bloqueia a estação');

console.log('\n--- o caso que apareceu no uso ---');
const jan={bbchMin:61,bbchMax:69,intervaloMin:12,intervaloMax:16,tempMax:30,urMin:50,ventoMax:10};
const study={aplicacoes:[]}, ap={id:'a1',data:'2026-11-30'};
c=ctx._janelaClimaEfetivo(ap, estacao, ap.data, HOJE, {temp:26,umidade:70,vento:6}, false);
let r=J.verificar(ctx._janelaParaConferir(jan, study, ap, ap.data),{bbch:'61',intervaloDias:ctx._janelaIntervalo(study,ap,ap.data),temp:c.temp,ur:c.umidade,vento:c.vento});
ck(r.desvios.length===0,'26 °C digitado em 30/11: sem desvio de temperatura (antes: 32,8 °C fora da janela)');
ck(r.lacunas.length===0,'primeira aplicação: nenhuma lacuna de intervalo');

console.log('\n--- 3. intervalo na primeira e na segunda ---');
ck(ctx._janelaEhPrimeira(study, ap, '2026-11-30')===true,'sem outra antes: é a primeira');
ck(ctx._janelaEhPrimeira(study, ap, '')===false,'sem data não se sabe');
const j2=ctx._janelaParaConferir(jan, study, ap, '');
ck(j2.intervaloMin===12,'sem data, a conferência mantém o intervalo (continua lacuna)');
const s2={aplicacoes:[{id:'a1',data:'2026-11-30'}]}, ap2={id:'a2',data:'2026-12-14'};
ck(ctx._janelaEhPrimeira(s2, ap2, ap2.data)===false,'com aplicação anterior registrada não é a primeira');
const j3=ctx._janelaParaConferir(jan, s2, ap2, ap2.data);
ck(j3.intervaloMin===12 && j3.intervaloMax===16,'e o intervalo volta a ser conferido');
r=J.verificar(j3,{bbch:'65',intervaloDias:ctx._janelaIntervalo(s2,ap2,ap2.data),temp:26,ur:70,vento:6});
ck(r.dentro===true && r.achados.length===0,'14 dias depois, dentro de 12–16: conforme');
ck(jan.intervaloMin===12,'a janela do protocolo não é alterada (o que se grava é a declarada)');

console.log('\n'+passou+' conferências passaram');
