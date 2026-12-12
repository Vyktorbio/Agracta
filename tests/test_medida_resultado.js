/* Medida (altura em cm, produtividade, peso) não é dano: sem "%" na célula
   vazia, sem eficácia nem % de controle. O resultado é a diferença sobre a
   testemunha, com sinal, no gráfico, na tabela, no relatório e no portal do
   cliente. Uso em campo, 12/2026. */
'use strict';
const assert=require('assert'),fs=require('fs');
const {createContext}=require('./state-harness.cjs');
const c=createContext();
let n=0; const ok=(v,m)=>{ assert.ok(v,m); n++; };

const ALT='Altura de plantas (cm)';
const st={id:'S1',tratamentos:[{id:'T1',testemunha:true},{id:'T2'},{id:'T3'}],numRepeticoes:2,avaliacoes:[]};
const av={id:'a1',data:'2026-12-10',variaveis:[ALT,'Severidade (%)'],tipos:{},varcfg:{},notas:{
  T1R1:{[ALT]:'100','Severidade (%)':'40'},T1R2:{[ALT]:'100','Severidade (%)':'40'},
  T2R1:{[ALT]:'120','Severidade (%)':'10'},T2R2:{[ALT]:'120','Severidade (%)':'10'},
  T3R1:{[ALT]:'90','Severidade (%)':'20'},T3R2:{[ALT]:'90','Severidade (%)':'20'}}};
st.avaliacoes.push(av);

/* 1. Placeholder da célula */
ok(c._avPlaceholder({tipo:'pct'},ALT)==='cm','altura: a célula vazia mostra cm, não %');
ok(c._avPlaceholder({tipo:'pct'},'Severidade (%)')==='%','severidade continua com %');
ok(c._avPlaceholder({tipo:'numero'},'Produtividade (kg/ha)')==='kg/ha','produtividade: kg/ha');
ok(c._avPlaceholder({tipo:'numero'},'Peso de mil grãos')==='valor','medida sem unidade: "valor"');
ok(c._avPlaceholder({tipo:'pct'},'Nota (0–9)')==='%','faixa no nome não vira unidade');

/* 2. Método: medida → diferença sobre a testemunha */
const mA=c._avMetodoEficacia(st,av,ALT), mS=c._avMetodoEficacia(st,av,'Severidade (%)');
ok(mA.metodo==='ganho','altura não usa Abbott');
ok(/testemunha/.test(mA.rotulo)&&!/Abbott|efic/i.test(mA.rotulo),'rótulo da altura fala de testemunha, não de eficácia');
ok(mS.metodo==='abbott','severidade continua no Abbott');
const g2=c._avEficacia(st,av,ALT,'T2',100,120,mA), g3=c._avEficacia(st,av,ALT,'T3',100,90,mA);
ok(Math.abs(g2-20)<1e-9,'T2 ficou 20% acima da testemunha');
ok(Math.abs(g3+10)<1e-9,'T3 ficou 10% abaixo (com sinal)');
ok(c._avEficacia(st,av,ALT,'T2',0,120,mA)===null,'testemunha zero: sem conta');
const avN={id:'a2',data:'2026-12-20',variaveis:['Produtividade'],tipos:{Produtividade:'numero'},varcfg:{},notas:{}};
ok(c._avMetodoEficacia(st,avN,'Produtividade').metodo==='ganho','tipo número também é medida');

/* 3. Tela de resultados da avaliação */
const html=c.avResultHtml(st,av);
const blocoAlt=html.slice(html.indexOf(ALT), html.indexOf('Severidade'));
ok(/diferença sobre a testemunha/.test(blocoAlt)&&!/controle|efic/i.test(blocoAlt.replace(/não há eficácia nem % de controle/,'')),'tabela da altura sem controle/eficácia');
ok(/\+20%/.test(blocoAlt)&&/-10%|−10%/.test(blocoAlt),'tabela com sinal');
ok(/% ctrl/.test(html.slice(html.indexOf('Severidade'))),'severidade mantém % ctrl');

/* 4. Gráfico de barras com sinal */
const svg=c._barsSvgLivre([{label:'T2',val:20},{label:'T3',val:-10}]);
ok(/\+20%/.test(svg)&&/-10%/.test(svg),'barras com + e −');
ok(!/>100%</.test(svg),'escala da medida não é 0–100');

/* 5. Sem AACPD para medida */
const av2=JSON.parse(JSON.stringify(av)); av2.id='a3'; av2.data='2026-12-20';
st.avaliacoes.push(av2);
const aud=c.studyAudpcHtml(st);
ok(aud.indexOf(ALT)<0,'altura fora da AACPD');
ok(aud.indexOf('Severidade')>=0,'severidade continua na AACPD');

/* 6. Página do estudo, relatório e portal do cliente */
const ep=fs.readFileSync('estudo-pagina.js','utf8'), rc=fs.readFileSync('vendor/relatorio-core.js','utf8'),
      cl=fs.readFileSync('cliente.js','utf8'), cc=fs.readFileSync('vendor/conhecimento-core.js','utf8');
ok(/function rotuloControle\(rows\)\{return ehGanho\(rows\)\?'Diferença sobre a testemunha \(%\)'/.test(ep),'página do estudo: rótulo do gráfico');
ok(/r\.eficacia==='ganho'\?\(ref\.media>0\?/.test(ep),'trocar a testemunha recalcula a diferença, não o Abbott');
ok(/r\.eficacia==='ganho'\?\(r\.controle>0\?'\+':''\)\+brNum\(r\.controle,1\)\+'% sobre a testemunha'/.test(rc),'relatório: diferença sobre a testemunha');
ok(/ref\.eficacia==='ganho'\?'Diferença sobre a testemunha':'Controle'/.test(cl),'portal do cliente: cabeçalho certo');
ok(/r\.eficacia==='previa'\|\|r\.eficacia==='ganho'\)x\.eficacia=r\.eficacia/.test(cc),'projeção do cliente leva o método');

console.log('test_medida_resultado: '+n+' verificações ok');
