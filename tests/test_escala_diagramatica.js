/* ESCALA DIAGRAMÁTICA NA GRADE DE AVALIAÇÃO (modulos/escala-diagramatica.js)
 *
 * Pedido de uso: a imagem da escala diagramática ao lado da nota, para os
 * avaliadores estimarem parecido. O que este teste garante:
 *   1. os níveis do catálogo são os publicados (Godoy et al. 2006; Lavilla et
 *      al. 2022) e cada figura cobre a área do nível, com tolerância de 0,5%
 *      relativo (mínimo 0,05 ponto);
 *   2. a figura é sempre a mesma (semente fixa) — o avaliador não vê folha
 *      diferente a cada abertura;
 *   3. escala própria do protocolo: níveis lidos com vírgula, fora de 0–100 saem;
 *   4. a grade mostra o painel só onde há escala, oferece a escolha só em coluna
 *      de doença, nunca em avaliação travada, e escolher não mexe em nota lançada;
 *   5. a ficha da parcela traz a faixa pequena; o protocolo grava a escolha e ela
 *      passa às avaliações pelo snapshot; a prancha cita a escala na legenda.
 *
 * Rodar: node tests/test_escala_diagramatica.js
 */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs');
const ED=require('../modulos/escala-diagramatica.js');

/* 1. níveis publicados e área de cada figura */
assert.deepEqual(ED.ESCALAS.godoy2006.niveis,[0.6,2,7,18,42,78.5],'Godoy, Koga e Canteri (2006), Fitopatologia Brasileira 31:63-68');
assert.deepEqual(ED.ESCALAS.lavilla2022.niveis,[1,4.5,17.5,50,82.2,95,99],'Lavilla, Ivancovich e Díaz-Paleo (2022), Agronomía Mesoamericana 33:43338');
for(const k of Object.keys(ED.ESCALAS)){
  const e=ED.ESCALAS[k];
  assert.ok(e.ref&&/\d{4}/.test(e.ref)&&e.curto,'escala '+k+' cita a fonte');
  for(const p of e.niveis){
    const r=ED.lesoes(p,e.estilo,e.id), tol=Math.max(0.05,p*0.005);
    assert.ok(Math.abs(r.cobertura-p)<=tol, k+' '+p+'%: a figura cobre '+r.cobertura.toFixed(2)+'%');
    assert.ok(r.lesoes.length>0);
    for(const [x,y] of r.lesoes) assert.ok(ED.dentro(x,y),'toda lesão nasce dentro da folha');
  }
}
/* níveis maiores, mais área: a série é crescente como a escala */
const cob=ED.ESCALAS.godoy2006.niveis.map(p=>ED.lesoes(p,'pontos','godoy2006').cobertura);
assert.ok(cob.every((c,i)=>i===0||c>cob[i-1]));

/* 2. mesma figura sempre (o cache é limpo por um módulo novo) */
delete require.cache[require.resolve('../modulos/escala-diagramatica.js')];
const ED2=require('../modulos/escala-diagramatica.js');
assert.deepEqual(ED2.lesoes(18,'pontos','godoy2006').lesoes, ED.lesoes(18,'pontos','godoy2006').lesoes,'semente fixa');
const svg=ED.svgNivel(7,'pontos','godoy2006',50);
assert.match(svg,/^<svg [^>]*viewBox="0 0 100 150"/);assert.match(svg,/aria-label="Folha com 7% de área doente"/);
assert.notEqual(svg.match(/clipPath id="([^"]+)"/)[1], ED.svgNivel(7,'pontos','godoy2006',50).match(/clipPath id="([^"]+)"/)[1],'cada figura tem o próprio recorte (grade e ficha na mesma página)');

/* 3. configuração da coluna */
assert.equal(ED.daConfig({}),null);
assert.equal(ED.daConfig({diagramatica:'godoy2006'}).id,'godoy2006','aceita o id em texto');
assert.equal(ED.daConfig({diagramatica:{id:'godoy2006'}}).niveis.length,6);
assert.equal(ED.daConfig({diagramatica:{id:'nao-existe'}}),null);
assert.deepEqual(ED.niveisLimpos('1; 3,5; 6 12;120;0;3,5'),[1,3.5,6,12],'vírgula decimal; fora de 0–100 e repetido saem');
const pers=ED.daConfig({diagramatica:{id:'personalizada',niveis:[25,'5',1],estilo:'manchas',ref:'Autor (2010)'}});
assert.deepEqual(pers.niveis,[1,5,25]);assert.equal(pers.estilo,'manchas');assert.equal(pers.curto,'Autor (2010)');
assert.equal(ED.daConfig({diagramatica:{id:'personalizada',niveis:[]}}),null);
assert.equal(ED.daConfig({diagramatica:{id:'personalizada',niveis:[2,8],estilo:'outro'}}).estilo,'pontos');
assert.equal(ED.fmtPct(78.5),'78,5%');assert.equal(ED.fmtPct(2),'2%');

/* 4. tela */
let JSDOM; try{ ({JSDOM}=require('jsdom')); }catch(e){ console.log('Escala diagramática: núcleo OK. PULADO o resto: jsdom não está instalado (npm install jsdom).'); process.exit(0); }
const dom=new JSDOM('<!doctype html><html><head></head><body><fieldset id="avFs"><div id="avGridWrap"></div></fieldset></body></html>',{runScripts:'outside-only'}), w=dom.window, d=w.document;
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
w.esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
w.eval(fs.readFileSync('modulos/escala-diagramatica.js','utf8'));
w.eval('var _avGrid={variaveis:["Severidade","Altura (cm)","Nota de escala","Desfolha"],notas:{T1R1:{Severidade:"12"}},tipos:{"Altura (cm)":"numero","Nota de escala":"escala"},varcfg:{"Nota de escala":{escalaMin:0,escalaMax:6}},bruto:{}};');
w._avTipo=(g,v)=>(g.tipos&&g.tipos[v])||'pct';
w._avCfg=(g,v)=>{const c=(g.varcfg||{})[v]||{};return {tipo:w._avTipo(g,v),escalaMin:c.escalaMin||0,escalaMax:c.escalaMax||4};};
let renders=0, syncs=0; w.renderAvGrid=()=>{renders++;}; w._avSyncInputs=()=>{syncs++;};
const notasAntes=JSON.stringify(w._avGrid.notas);
const G=()=>w._avGrid, vs=()=>G().variaveis;

let html=w.avDiagramaticaHtml(G(),vs());
assert.ok(!/class="av-diag"/.test(html),'sem escala configurada, nenhum painel');
assert.match(html,/Mostrar escala diagramática · Severidade/,'coluna de severidade: oferece escolher');
assert.ok(!/Altura|Desfolha/.test(html),'altura (número) e desfolha (nome que não é de doença) não recebem oferta');
assert.ok(d.getElementById('avDiagCss'),'o estilo entra uma vez na página');

/* escolher pela janela */
w.avDiagEscolher('Severidade');
const dlg=d.getElementById('avDiagDlg');assert.ok(dlg.open);
dlg.querySelector('#avDiagSel').value='godoy2006';dlg.querySelector('#avDiagOk').click();
assert.ok(!dlg.open);assert.deepEqual(JSON.parse(JSON.stringify(G().varcfg.Severidade)),{diagramatica:{id:'godoy2006'}});
assert.equal(renders,1);assert.equal(syncs,1,'o que foi digitado vai para a memória antes de redesenhar');
assert.equal(JSON.stringify(G().notas),notasAntes,'escolher escala não muda nota lançada');
html=w.avDiagramaticaHtml(G(),vs());
const box=d.createElement('div');box.innerHTML=html;
const painel=box.querySelector('details.av-diag');
assert.ok(painel&&painel.open,'painel aberto na grade');
assert.equal(painel.querySelectorAll('figure svg').length,6);
assert.deepEqual(Array.from(painel.querySelectorAll('figcaption')).map(x=>x.textContent),['0,6%','2%','7%','18%','42%','78,5%']);
assert.match(painel.textContent,/Godoy et al\. \(2006\)/);assert.match(painel.textContent,/Fitopatologia Brasileira/);
assert.match(painel.textContent,/pode cair entre eles/,'diz que a nota não precisa ser um dos níveis');
assert.ok(!/Mostrar escala diagramática · Severidade/.test(html),'com escala, a oferta some');

/* recolher fica recolhido no próximo desenho da grade */
painel.open=false;w.avDiagToggle(painel);
box.innerHTML=w.avDiagramaticaHtml(G(),vs());assert.equal(box.querySelector('details.av-diag').open,false);
painel.open=true;w.avDiagToggle(painel);box.innerHTML=w.avDiagramaticaHtml(G(),vs());assert.equal(box.querySelector('details.av-diag').open,true);

/* coluna de NOTA com 6 níveis para notas 0–6: cada figura é uma nota */
w.avDiagAplicar('Nota de escala',{id:'godoy2006'});
assert.equal(G().varcfg['Nota de escala'].escalaMax,6,'o resto da configuração da coluna fica');
box.innerHTML=w.avDiagramaticaHtml(G(),vs());
const pNota=box.querySelector('details[data-diag-var="Nota de escala"]');
assert.deepEqual(Array.from(pNota.querySelectorAll('figcaption')).map(x=>x.textContent).slice(0,2),['nota 10,6%','nota 22%']);

/* escala própria: menos de dois níveis não grava */
w.avDiagEscolher('Severidade');
dlg.querySelector('#avDiagSel').value='personalizada';dlg.querySelector('#avDiagSel').onchange.call(dlg.querySelector('#avDiagSel'));
assert.equal(dlg.querySelector('#avDiagPers').hidden,false);
dlg.querySelector('#avDiagNiveis').value='5';dlg.querySelector('#avDiagOk').click();
assert.ok(dlg.open);assert.match(dlg.querySelector('#avDiagErro').textContent,/dois níveis/);
assert.equal(G().varcfg.Severidade.diagramatica.id,'godoy2006','nada mudou');
dlg.querySelector('#avDiagNiveis').value='1; 5; 15,5; 40';dlg.querySelector('#avDiagRef').value='Autor et al. (2015)';dlg.querySelector('#avDiagOk').click();
assert.deepEqual(JSON.parse(JSON.stringify(G().varcfg.Severidade.diagramatica)),{id:'personalizada',niveis:[1,5,15.5,40],estilo:'pontos',ref:'Autor et al. (2015)'});
/* "Nenhuma" tira a escala */
w.avDiagEscolher('Severidade');dlg.querySelector('#avDiagSel').value='';dlg.querySelector('#avDiagOk').click();
assert.equal(G().varcfg.Severidade.diagramatica,undefined);

/* ficha da parcela: faixa pequena só da coluna com escala */
w.avDiagAplicar('Severidade',{id:'lavilla2022'});
assert.equal(w.avDiagramaticaFaixa(G(),'Altura (cm)'),'');
box.innerHTML=w.avDiagramaticaFaixa(G(),'Severidade');
assert.equal(box.querySelectorAll('.av-diag-mini figure').length,7);

/* avaliação travada: mostra as figuras, mas não deixa trocar */
d.getElementById('avFs').disabled=true;
box.innerHTML=w.avDiagramaticaHtml(G(),vs());
assert.ok(box.querySelector('details.av-diag'),'travada ainda mostra a escala');
assert.ok(!box.querySelector('button'),'travada: sem botão de trocar nem de escolher');
assert.equal(w.avDiagAplicar('Severidade',null),false);assert.equal(G().varcfg.Severidade.diagramatica.id,'lavilla2022');
d.getElementById('avFs').disabled=false;

/* 5. ligações com o resto do app */
const fonte=require('./_fonte_app.cjs')();
assert.match(fonte,/function renderAvGrid\(\)[\s\S]*?avDiagramaticaHtml\(_avGrid,vs\)/,'a grade desenha o painel');
assert.match(fonte,/function _avFichaHtml\([\s\S]*?avDiagramaticaFaixa\(_avGrid,v\)/,'a ficha desenha a faixa');
const idx=fs.readFileSync('index.html','utf8');
assert.ok(idx.indexOf('modulos/escala-diagramatica.js')>idx.indexOf('modulos/avaliacao.js'),'carrega depois da avaliação');

/* protocolo: a escolha passa às avaliações pelo snapshot */
const PAC=require('../vendor/protocolo-avaliacao-core.js');
const snap=PAC.snapshot({variaveis:[{nome:'Severidade',tipo:'pct',cfg:{diagramatica:{id:'godoy2006'}}}]},{data:'2026-12-01'});
assert.deepEqual(snap.varcfg.Severidade.diagramatica,{id:'godoy2006'});

/* editor do protocolo */
const dom2=new JSDOM('<body>',{runScripts:'outside-only'}),p=dom2.window;
p.HTMLDialogElement.prototype.showModal=function(){this.open=true;};p.HTMLDialogElement.prototype.close=function(){this.open=false;};p.requestAnimationFrame=()=>0;
p.esc=w.esc;
p.data={Q:{estudos:[{id:'S',numRepeticoes:1,tratamentos:[{id:'T1',testemunha:true},{id:'T2'}],avaliacoes:[{id:'a',data:'2026-12-01',variaveis:['Severidade'],tipos:{Severidade:'pct'},notas:{T2R1:{Severidade:'4'}}}]}]}};
p.AV_TIPO_LABEL={pct:'%',numero:'número',escala:'escala'};p.studyTestemunha=()=>'T1';p.estudoFinalizado=()=>false;p._currentUserName=()=>'Teste';p.logStudyAuditInObject=()=>{};let saves=0;p.save=()=>saves++;p.openStudyDetail=()=>{};
for(const f of ['modulos/escala-diagramatica.js','vendor/protocolo-avaliacao-core.js','vendor/avaliacao-core.js','protocolo-avaliacoes.js']) p.eval(fs.readFileSync(f,'utf8'));
p.openProtocoloAvaliacoes('Q','S');
const m=p.document.getElementById('paModal');
assert.equal(m.querySelector('[data-pa="diagId"]').value,'','abre sem escala');
m.querySelector('[data-pa="calculoControle"]').value='nenhum';m.querySelector('#paMotivo').value='Escala diagramática na grade';m.querySelector('[data-av="a"]').checked=true;
m.querySelector('[data-pa="diagId"]').value='personalizada';m.querySelector('[data-pa="diagNiveis"]').value='3';
m.querySelector('[data-action="review"]').click();
assert.match(m.querySelector('#paErro').textContent,/pelo menos dois níveis/,'escala própria incompleta é recusada');
m.querySelector('[data-pa="diagId"]').value='godoy2006';
m.querySelector('[data-action="review"]').click();assert.ok(m.querySelector('[data-action="save"]'),m.querySelector('#paErro').textContent);
m.querySelector('[data-action="save"]').click();assert.equal(saves,1,m.querySelector('#paErro').textContent);
const est=p.data.Q.estudos[0];
assert.deepEqual(JSON.parse(JSON.stringify(est.avaliacaoProtocolo.variaveis[0].cfg.diagramatica)),{id:'godoy2006'});
assert.deepEqual(JSON.parse(JSON.stringify(est.avaliacoes[0].varcfg.Severidade.diagramatica)),{id:'godoy2006'},'a avaliação escolhida recebe a escala');
assert.equal(est.avaliacoes[0].notas.T2R1.Severidade,'4','a leitura fica como estava');
p.openProtocoloAvaliacoes('Q','S');
assert.equal(p.document.getElementById('paModal').querySelector('[data-pa="diagId"]').value,'godoy2006','reabre com a escala gravada');

/* prancha: a legenda cita a escala */
assert.match(fs.readFileSync('modulos/prancha-estudo.js','utf8'),/EscalaDiagramatica\.daConfig\(/);

dom.window.close();dom2.window.close();
console.log('Escala diagramática: níveis publicados, área exata de cada figura, figura fixa, escala própria, painel na grade e na ficha, travada sem troca, protocolo e prancha OK.');
