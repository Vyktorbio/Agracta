/* FOLHAS DE CAMPO, KML/GeoJSON E MAPA DE CALOR.
 *
 * O que este teste protege:
 *  1. Folha de coleta: ordem de campo, quebra de bloco, uma coluna por
 *     variável e por subamostra (até caber), área listrada onde a variável não
 *     se avalia, às cegas sem tratamento, várias folhas com cabeçalho e
 *     assinatura só na última, texto escapado.
 *  2. Plano de aplicação: tratamento, produto, dose, calda e as parcelas de
 *     cada um na ordem de campo; campos das condições em branco.
 *  3. Croqui: SVG do croqui quando posicionado; esquema por bloco sem posição.
 *  4. GeoJSON: [lng, lat], anel fechado e anti-horário, MultiPolygon para
 *     parcela de plantas, propriedades. KML: lng,lat,0, escape, pastas.
 *  5. Mapa de calor: quartis tipo 7, parcela fora do padrão pela regra de
 *     Tukey DENTRO do tratamento, zero é nota e vazio não é zero, escala de
 *     uma cor do claro ao escuro, SVG com valor escrito e "!".
 *  6. A tela (jsdom): botões na ficha, folhas impressas na raiz de impressão,
 *     KML do estudo baixado com as parcelas no lugar certo, exportar quadras
 *     do local, mapa de calor mostrando a parcela fora do padrão.
 *  7. Os arquivos estão no index.html e no pré-cache com a mesma versão.
 *
 * Rodar: node tests/test_folhas_mapa_calor.js
 */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs'), path=require('path');
const raiz=path.join(__dirname,'..');
const FC=require(path.join(raiz,'vendor/folhas-campo-core.js'));
const GX=require(path.join(raiz,'vendor/geo-exportar-core.js'));
const MC=require(path.join(raiz,'vendor/mapa-calor-core.js'));

/* ---------- 1. folha de coleta ---------- */
const linhas=[];
['A','B','C','D'].forEach((b,bi)=>['T1','T2','T3'].forEach((t,ti)=>linhas.push({key:t+'R'+(bi+1),ordem:linhas.length+1,campo:String(101+bi*100+ti),bloco:b,tratId:t,produto:t==='T1'?'':'Prod <'+t+'>'})));
let f=FC.coleta({estudo:{codigo:'EST-1',local:'Q3'},avaliacao:{rotulo:'Avaliação 2 · 10/12/2026',data:'10/12/2026'},
  variaveis:[{nome:'Sev',sub:3,na:{}},{nome:'Fito',sub:1,na:{T1R1:true}}],linhas});
assert.equal(f.colunas,4,'Sev com 3 subamostras + Fito');
assert.equal(f.folhas,1);
assert.ok(/<th[^>]*>Sev 1<\/th><th[^>]*>Sev 2<\/th><th[^>]*>Sev 3<\/th><th[^>]*>Fito<\/th>/.test(f.corpo));
assert.equal((f.corpo.match(/class="fc-bloco"/g)||[]).length,3,'três quebras de bloco');
assert.equal((f.corpo.match(/class="fc-na"/g)||[]).length,1,'Fito não se avalia em T1R1');
assert.ok(f.corpo.includes('Prod &lt;T2&gt;'),'produto escapado');
assert.ok(f.corpo.indexOf('>101<')<f.corpo.indexOf('>102<')&&f.corpo.indexOf('>102<')<f.corpo.indexOf('>201<'),'ordem de campo');
assert.ok(f.corpo.includes('fc-ass'),'assinatura');
f=FC.coleta({estudo:{codigo:'E'},variaveis:[{nome:'V',sub:1}],linhas,cego:true});
assert.ok(!f.corpo.includes('Tratamento')&&!f.corpo.includes('Prod'),'às cegas não mostra tratamento nem produto');
assert.ok(f.corpo.includes('Avaliação às cegas'));
f=FC.coleta({estudo:{codigo:'E'},variaveis:[{nome:'V'}],linhas,porFolha:5});
assert.equal(f.folhas,3,'12 parcelas em folhas de 5');
assert.equal((f.corpo.match(/class="fc-ass"/g)||[]).length,1,'assinatura só na última');
assert.ok(f.corpo.includes('Folha 3 de 3'));
const larga=FC.colunas([{nome:'A',sub:10},{nome:'B',sub:10}]);
assert.equal(larga.colunas.length,2,'subamostras que não cabem viram uma coluna por variável');
assert.equal(larga.juntou,true);
f=FC.coleta({estudo:{codigo:'E'},variaveis:[{nome:'A',sub:10},{nome:'B',sub:10}],linhas});
assert.ok(/anote cada subamostra no verso/.test(f.corpo));
f=FC.coleta({estudo:{codigo:'E'},variaveis:[],linhas});
assert.equal(f.colunas,3,'sem variável: três colunas em branco');

/* ---------- 2. plano de aplicação ---------- */
/* Cabeçalho da coleta: a maior palavra da variável cabe na coluna. */
f=FC.coleta({estudo:{codigo:'E'},variaveis:['Severidade de ferrugem (%)','Desfolha (%)','Fitotoxicidade (nota 0-5)','Folíolos com pústula (n/N)','Produtividade (kg/ha)','Pústulas por cm² (contagem)','Altura'].map(nome=>({nome})),
  linhas:linhas.map(l=>Object.assign({},l,{produto:'Azoxistrobina + Ciproconazol SC + Adjuvante óleo mineral'}))});
{ const th=f.corpo.match(/<th style="width:([\d.]+)mm;font-size:([\d.]+)pt">Fitotoxicidade/);
  assert(th&&'Fitotoxicidade'.length*1.5*th[2]/8<=th[1]-2.4&&+th[2]>=7,'nome de variável não parte no meio da palavra'); }
assert(!/font-size/.test(FC.coleta({estudo:{codigo:'E'},variaveis:[{nome:'Severidade'}],linhas}).corpo.match(/<thead>.*?<\/thead>/)[0]),'nome curto fica no tamanho normal');

const pa=FC.aplicacao({estudo:{codigo:'EST-1'},aplicacao:{rotulo:'APL 2'},tratamentos:[
  {id:'T1',testemunha:true,parcelas:['101','201']},{id:'T2',produto:'X & Y',dose:'200 mL/ha',volume:'200 L/ha',parcelas:['102','202']}]});
assert.ok(pa.corpo.includes('Testemunha (sem aplicação)'));
assert.ok(pa.corpo.includes('X &amp; Y')&&pa.corpo.includes('200 mL/ha'));
assert.ok(pa.corpo.includes('102, 202'),'parcelas na ordem de campo');
['Temperatura (°C)','Umidade relativa (%)','Bicos','Pressão','Aplicador'].forEach(c=>assert.ok(pa.corpo.includes(c),c));
assert.ok(pa.corpo.includes('APL 2'));

/* Produto e dose inteiros na coluna Tratamento; linha alta não empurra a folha para outra página */
assert.ok(!/fc-pq\{[^}]*(nowrap|ellipsis)/.test(FC.CSS),'a dose não sai cortada');
{ const comp=(n,prod)=>Array.from({length:n},(_,i)=>({key:'k'+i,ordem:i+1,campo:String(101+i),bloco:1,tratId:'T4',produto:prod}));
  const nv=n=>Array.from({length:n},(_,i)=>({nome:'V'+i}));
  assert.equal(FC.coleta({estudo:{},variaveis:nv(5),linhas:comp(28,'DEMO-A')}).folhas,1,'texto curto: 28 por folha, como antes');
  const longo='DEMO-REF + Adjuvante DEMO óleo mineral com mais um nome comprido · 300 mL/ha + 0,5 % v/v';
  const c5=FC.coleta({estudo:{},variaveis:nv(5),linhas:comp(28,longo)});
  assert.ok(c5.folhas>1&&(c5.corpo.match(/class="fc-pq"/g)||[]).length===28,'linhas altas: menos por folha, nenhuma parcela a menos');
  const larg=x=>+x.corpo.match(/width:([\d.]+)mm">Tratamento/)[1];
  assert.ok(larg(FC.coleta({estudo:{},variaveis:nv(1),linhas:comp(4,longo)}))>larg(c5),'com uma variável só, a sobra vai para o tratamento');
}

/* ---------- 3. croqui ---------- */
let cq=FC.croqui({estudo:{codigo:'E'},svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 400"></svg>'});
assert.equal(cq.deitada,true,'croqui largo sai deitado');
cq=FC.croqui({estudo:{codigo:'E'},blocos:[{rotulo:'Bloco A',parcelas:[{campo:'101',tratId:'T1'}]}],cego:true});
assert.ok(cq.corpo.includes('Bloco A')&&cq.corpo.includes('101')&&!cq.corpo.includes('T1'),'esquema às cegas');
const doc=FC.documento([FC.coleta({estudo:{codigo:'E'},variaveis:[{nome:'V'}],linhas}),pa,cq]);
assert.equal(doc.folhas,3);
assert.ok(/@page deitada\{size:A4 landscape/.test(doc.css));

/* ---------- 4. GeoJSON e KML ---------- */
const horario=[[-22.58,-47.52],[-22.58,-47.51],[-22.59,-47.51],[-22.59,-47.52]]; /* lat,lng no sentido horário visto de cima */
assert.ok(GX.areaSinal(horario.map(p=>p))<0,'o exemplo está no sentido horário');
const feats=[{tipo:'quadra',nome:'Q <3>',aneis:[horario],props:{grupo:'Quadras',cultura:'Soja'}},
  {tipo:'parcela',nome:'101',aneis:[[[-22.581,-47.515],[-22.581,-47.5149],[-22.5811,-47.5149]],[[-22.582,-47.515],[-22.582,-47.5149],[-22.5821,-47.5149]]],props:{grupo:'Parcelas E',tratamento:'T1',ordem:1}},
  {tipo:'parcela',nome:'lixo',aneis:[[[0,0],[0,0]]]},{tipo:'parcela',nome:'fora',aneis:[[[95,0],[1,1],[2,2]]]}];
const gj=JSON.parse(GX.geojson(feats,{nome:'Teste'}));
assert.equal(gj.type,'FeatureCollection'); assert.equal(gj.features.length,2,'anel degenerado e latitude impossível ficam fora');
const q=gj.features[0];
assert.equal(q.geometry.type,'Polygon');
const anel=q.geometry.coordinates[0];
assert.deepEqual(anel[0],anel[anel.length-1],'anel fechado');
assert.equal(anel.length,5);
assert.ok(anel.some(c=>c[0]===-47.52&&c[1]===-22.58)&&anel.every(c=>c[0]<-47&&c[1]>-23&&c[1]<-22),'longitude primeiro');
assert.ok(GX.areaSinal(anel.slice(0,-1).map(c=>[c[1],c[0]]))>0,'anel anti-horário (RFC 7946)');
assert.equal(q.properties.nome,'Q <3>'); assert.equal(q.properties.cultura,'Soja');
assert.equal(gj.features[1].geometry.type,'MultiPolygon','parcela de plantas vira multipolígono');
assert.equal(gj.features[1].properties.ordem,1);
const kml=GX.kml(feats,{nome:'A & B'});
assert.ok(kml.startsWith('<?xml')&&kml.includes('<name>A &amp; B</name>'));
assert.ok(kml.includes('<name>Q &lt;3&gt;</name>'),'nome escapado');
assert.ok(kml.includes('-47.52,-22.58,0'),'KML é lng,lat,0');
assert.ok(kml.includes('<Folder><name>Quadras</name>')&&kml.includes('<Folder><name>Parcelas E</name>'));
assert.ok(kml.includes('<MultiGeometry>'));
assert.ok(kml.includes('<Data name="tratamento"><value>T1</value></Data>'));
assert.equal(GX.nomeArquivo('Ensaio São José/2026','kml'),'Ensaio_Sao_Jose_2026.kml');

/* ---------- 5. mapa de calor ---------- */
assert.equal(MC.quantil([1,2,3,4],.25),1.75,'quantil tipo 7');
const r=MC.resumo([10,12,11,13,40]);
assert.equal(r.mediana,12); assert.deepEqual(r.fora,[40]); assert.equal(r.bigodeMax,13);
const lins=[
  {key:'T1R1',tratId:'T1',rep:1,valor:'80'},{key:'T1R2',tratId:'T1',rep:2,valor:'78'},{key:'T1R3',tratId:'T1',rep:3,valor:'82'},{key:'T1R4',tratId:'T1',rep:4,valor:'79'},
  {key:'T2R1',tratId:'T2',rep:1,valor:'10'},{key:'T2R2',tratId:'T2',rep:2,valor:'9'},{key:'T2R3',tratId:'T2',rep:3,valor:'90'},{key:'T2R4',tratId:'T2',rep:4,valor:'11'},
  {key:'T3R1',tratId:'T3',rep:1,valor:'0'},{key:'T3R2',tratId:'T3',rep:2,valor:''},{key:'T3R3',tratId:'T3',rep:3,valor:'2'}];
const an=MC.analisar(lins,['T1','T2','T3']);
assert.deepEqual(an.fora.map(x=>x.key),['T2R3'],'só o 90 da T2 é estranho; 80 da T1 é normal para a T1');
assert.equal(an.fora[0].lado,'acima');
assert.deepEqual(an.semRegra,['T3'],'com 2 notas a regra não se aplica');
assert.deepEqual(an.vazias,['T3R2']);
assert.equal(an.caixas[2].resumo.min,0,'zero é nota');
assert.equal(an.geral.n,10);
const es=MC.escala(0,90);
assert.equal(es.cor(0),MC.RAMPA[0]); assert.equal(es.cor(90),MC.RAMPA[MC.RAMPA.length-1]);
assert.equal(es.cor(''),null,'vazio não tem cor');
assert.equal(es.tinta(90),'#ffffff'); assert.equal(es.tinta(0),'#15181a');
const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));return c[0]*.299+c[1]*.587+c[2]*.114;};
assert.ok(lum(es.cor(10))>lum(es.cor(50))&&lum(es.cor(50))>lum(es.cor(80)),'do claro ao escuro');
const svg=MC.svgMapa([{key:'T2R3',rotulo:'303',aneis:[[[0,0],[3,0],[3,5],[0,5]]],valor:90,fora:true},{key:'T3R2',rotulo:'<x>',aneis:[[[4,0],[7,0],[7,5],[4,5]]],valor:null}],es,{norte:true});
assert.ok(svg.includes('90 !')&&svg.includes('mc-fora'),'valor e "!" na parcela fora');
assert.ok(svg.includes('stroke-dasharray')&&svg.includes('&lt;x&gt;'),'vazia tracejada, rótulo escapado');
const box=MC.svgCaixas(an);
assert.equal((box.match(/class="mc-caixa"/g)||[]).length,3);
assert.ok(box.includes('fora do padrão'));
assert.ok(MC.svgLegenda(es,'%').includes('90 %'));

/* ---------- 7. ligação no app ---------- */
const idx=fs.readFileSync(path.join(raiz,'index.html'),'utf8'), sw=fs.readFileSync(path.join(raiz,'sw.js'),'utf8');
for(const arq of ['vendor/folhas-campo-core.js','vendor/geo-exportar-core.js','folhas-campo.js','vendor/mapa-calor-core.js','mapa-calor.js']){
  const mm=idx.match(new RegExp('<script src="'+arq.replace(/[.]/g,'\\.')+'\\?v=(\\d+)"'));
  assert.ok(mm,arq+' no index.html'); assert.ok(idx.indexOf(mm[0])>idx.indexOf('<script src="app.js'),arq+' depois do app.js');
  assert.ok(sw.includes("'./"+arq+'?v='+mm[1]+"'"),arq+' no sw.js com a mesma versão');
}
assert.ok(idx.indexOf('vendor/folhas-campo-core.js')<idx.indexOf('folhas-campo.js?')&&idx.indexOf('vendor/mapa-calor-core.js')<idx.indexOf('mapa-calor.js?'),'motor antes da tela');
const ficha=fs.readFileSync(path.join(raiz,'modulos/ficha-estudo.js'),'utf8');
assert.equal((ficha.match(/rotulo:'Folhas de campo'[^\n]*onclick:"abrirFolhasCampo\(/g)||[]).length,1,'Folhas de campo nas ferramentas, em campo e em bancada');
assert.equal((ficha.match(/rotulo:'Mapa de calor'[^\n]*onclick:"abrirMapaCalor\(/g)||[]).length,1,'Mapa de calor nas ferramentas, em campo e em bancada');
assert.ok(fs.readFileSync(path.join(raiz,'ui-campo.js'),'utf8').includes("agAcao(\\'abrirExportarQuadras\\')"),'Exportar quadras na gaveta');
assert.ok(fs.readFileSync(path.join(raiz,'croqui-parcelas.js'),'utf8').includes('data-pc-action="kml"'),'KML no croqui das parcelas');

/* ---------- 6. a tela (jsdom) ---------- */
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window;
w.HTMLDialogElement.prototype.showModal=function(){ this.open=true; };
w.HTMLDialogElement.prototype.close=function(){ if(!this.open) return; this.open=false; this.dispatchEvent(new w.Event('close')); };
const baixados=[];
w.Blob=class{ constructor(p,o){ this.parts=p; this.type=o&&o.type; } text(){ return Promise.resolve(this.parts.join('')); } };
w.URL.createObjectURL=b=>{ baixados.push(b); return 'blob:x'; }; w.URL.revokeObjectURL=()=>{};
w.HTMLAnchorElement.prototype.click=function(){ baixados[baixados.length-1].nome=this.download; };
for(const a of ['vendor/croqui-campo-core.js','vendor/avaliacao-core.js','vendor/folhas-campo-core.js','vendor/geo-exportar-core.js','vendor/mapa-calor-core.js']) w.eval(fs.readFileSync(path.join(raiz,a),'utf8'));
/* 3 tratamentos x 4 blocos, parcela 3 x 5 m, ordem de campo = a lista acima */
const ROWS=linhas.map((l,i)=>({key:l.key,tratId:l.tratId,tratNum:+l.tratId.slice(1),rep:'ABCD'.indexOf(l.bloco)+1,repLabel:l.bloco,campo:l.tratId.slice(1)+l.bloco,parcela:l.campo,label:l.campo,produto:l.produto}));
const notas={}; lins.forEach(l=>{ notas[l.key]={Sev:l.valor}; });
['T1','T2','T3'].forEach(t=>{ notas[t+'R4']=notas[t+'R4']||{Sev:'5'}; });
const estudo={id:'s1',codigo:'EST-01',tratamentos:[{id:'T1'},{id:'T2',produto:'Prod T2',dose:'1 L/ha'},{id:'T3',produto:'Prod T3'}],numRepeticoes:4,
  randomizado:true,croqui:{lat:-22.58,lng:-47.51,ang:0,colunas:3},aplicacoes:[{id:'a1'}],
  avaliacoes:[{id:'av1',data:'2026-12-10',variaveis:['Sev','Obs'],varcfg:{Sev:{sub:2}},notas:notas}]};
w.eval('var data={q1:{cultura:"Soja",estudos:[]},q2:{estudos:[]}},toasts=[],aberta=null,QGEO={q1:[[-22.579,-47.511],[-22.579,-47.509],[-22.581,-47.509],[-22.581,-47.511]],q2:[[-22.5,-47.5],[-22.5,-47.49],[-22.51,-47.49]],q9:[[1,1],[1,2],[2,2]]},_delQuadras={},localAtivo="L1",LOCAIS={L1:{nome:"Fazenda"}};'+
  'function quadrasDoLocal(id){ return id==="L1"?["q1","q2"]:[]; }'+
  'function ensureQGEO(){} function todayISO(){ return "2026-12-09"; } function isoToBR(i){ return i?i.slice(8)+"/"+i.slice(5,7)+"/"+i.slice(0,4):""; }'+
  'function _avRowsForStudy(){ return '+JSON.stringify(ROWS)+'; }'+
  'function quadraNome(q){ return q==="q1"?"Quadra 3":q; } function _stxToast(m){ toasts.push(m); }'+
  'function rotuloDelineamento(){ return "Blocos ao acaso"; } function doseTextoDe(s,d){ return d||""; } function _volumeCaldaTexto(v){ return v||""; }'+
  'function _avNota(a,row,v){ var x=((a.notas||{})[row.key]||{})[v]; return x==null?"":x; }');
w.data.q1.estudos.push(estudo);
/* croqui das parcelas: a geometria real (CroquiCore) com uma grade fixa */
w.AgractaParcelas={
  layout(st){ const pos={lat:-22.58,lng:-47.51,ang:0}; const g=w.CroquiCore.grade({tratamentos:3,repeticoes:4,comprimento:5,largura:3,colunas:3,serpentina:true});
    g.parcelas=g.parcelas.map((p,i)=>Object.assign({},p,{row:ROWS[i],key:ROWS[i].key})); g.pos=pos; return g; },
  figura(st,g,qid){ return {svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 600"><text>CROQUI '+qid+'</text></svg>'}; },
  open(q,s,k){ w.aberta=k; }
};
let impressoes=0; w.print=()=>{ impressoes++; };
w.eval(fs.readFileSync(path.join(raiz,'folhas-campo.js'),'utf8'));
w.eval(fs.readFileSync(path.join(raiz,'mapa-calor.js'),'utf8'));

w.abrirFolhasCampo('q1','s1');
const fd=w.document.getElementById('fcDialog'), $=id=>fd.querySelector('#'+id);
assert.ok(fd.open);
assert.equal($('fcAv').value,'av1','abre na avaliação de hoje em diante');
assert.equal($('fcVars').value,'Sev, Obs','variáveis da avaliação');
assert.equal($('fcNApl').value,'2','próxima aplicação');
assert.match($('fcResumo').textContent,/^1 folha A4\.$/);
$('fcApl').checked=true; $('fcCroqui').checked=true; $('fcApl').onchange();
assert.match($('fcResumo').textContent,/^3 folhas A4\.$/);
$('fcImprimir').onclick();

return new Promise(r=>setTimeout(r,120)).then(()=>{
  assert.equal(impressoes,1,'imprime pelo próprio app');
  const root=w.document.getElementById('fcPrintRoot');
  assert.equal(root.querySelectorAll('.fc-folha').length,3);
  const ths=[...root.querySelectorAll('table.fc-tab')[0].querySelectorAll('th')].map(t=>t.textContent);
  assert.deepEqual(ths.slice(4,7),['Sev 1','Sev 2','Obs'],'subamostras da variável');
  assert.ok(root.textContent.includes('CROQUI q1'),'o croqui posicionado entra como desenho');
  assert.ok(root.textContent.includes('APL 2')&&root.textContent.includes('Prod T2'));
  /* às cegas: sem tratamento; o croqui vira esquema sem tratamento */
  $('fcCego').checked=true; $('fcCego').onchange();
  $('fcImprimir').onclick();
  return new Promise(r=>setTimeout(r,120));
}).then(()=>{
  const root=w.document.getElementById('fcPrintRoot');
  const coleta=root.querySelectorAll('.fc-folha')[0];
  assert.ok(!coleta.textContent.includes('Prod T2')&&!coleta.textContent.includes('Tratamento'),'coleta às cegas');
  assert.ok(!root.textContent.includes('CROQUI q1')&&root.textContent.includes('Bloco A'),'croqui às cegas vira esquema');
  assert.ok(!/fc-esq-p"><b>101<\/b><small>/.test(root.innerHTML),'esquema sem tratamento');
  fd.close();
  assert.equal(w.document.getElementById('fcPrintRoot'),null,'fechar limpa a raiz de impressão');

  /* KML do estudo */
  assert.equal(w.exportarEstudoGeo('q1','s1','kml'),true);
  let b=baixados[baixados.length-1];
  assert.equal(b.nome,'Agracta-EST-01.kml');
  return b.text().then(t=>{
    assert.equal((t.match(/<Placemark>/g)||[]).length,14,'quadra + moldura + 12 parcelas');
    assert.ok(t.includes('<Data name="tratamento"><value>T2</value></Data>'));
    /* a primeira parcela nasce no canto âncora: lng -47.51, lat -22.58 */
    assert.ok(t.includes('-47.51,-22.58,0'),'parcela no lugar do croqui');
    w.exportarEstudoGeo('q1','s1','geojson');
    return baixados[baixados.length-1].text();
  }).then(t=>{
    const g=JSON.parse(t);
    const p=g.features.filter(x=>x.properties.tipo==='parcela');
    assert.equal(p.length,12);
    const c=p[0].geometry.coordinates[0];
    assert.ok(Math.abs(c[0][0]+47.51)<1e-3&&Math.abs(c[0][1]+22.58)<1e-3,'GeoJSON em lng,lat');
    /* quadras do local */
    w.abrirExportarQuadras();
    const gd=w.document.getElementById('fcGeoDialog'), $g=id=>gd.querySelector('#'+id);
    assert.match($g('fcGeoResumo').textContent,/^2 quadras e 12 parcelas de 1 ensaio\.$/);
    $g('fcGeoEsc').value='todas'; $g('fcGeoEsc').onchange();
    assert.match($g('fcGeoResumo').textContent,/^3 quadras/);
    $g('fcGeoEns').checked=false; $g('fcGeoEns').onchange();
    assert.match($g('fcGeoResumo').textContent,/^3 quadras\.$/);
    $g('fcGeoJson').onclick();
    assert.equal(baixados[baixados.length-1].nome,'Agracta-quadras-todas.geojson');
    gd.close();
    /* estudo sem posição não exporta parcelas */
    const semPos=w.AgractaParcelas.layout; w.AgractaParcelas.layout=()=>({parcelas:[]});
    assert.equal(w.exportarEstudoGeo('q1','s1','kml'),false);
    assert.ok(w.toasts.some(x=>/Posicione o croqui/.test(x)));
    w.AgractaParcelas.layout=semPos;

    /* mapa de calor */
    w.abrirMapaCalor('q1','s1');
    const md=w.document.getElementById('mcDialog'), $m=id=>md.querySelector('#'+id);
    assert.ok(md.open);
    assert.equal($m('mcVar').value,'Sev','só variáveis com número');
    assert.equal($m('mcVar').options.length,1);
    assert.equal(md.querySelectorAll('#mcMapa .mc-cel').length,12);
    assert.ok(/norte para cima/.test($m('mcMeta').textContent));
    assert.ok(/1 parcela sem nota/.test($m('mcMeta').textContent));
    assert.equal(md.querySelectorAll('#mcMapa .mc-fora').length,1);
    assert.ok(/302/.test($m('mcFora').textContent)&&/bem acima/.test($m('mcFora').textContent),$m('mcFora').textContent);
    md.querySelector('.mc-cel[data-mc-key="T2R3"]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
    assert.ok(/Sev: 90 · fora do padrão/.test($m('mcInfo').textContent),$m('mcInfo').textContent);
    $m('mcFora').querySelector('[data-mc-abrir]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
    assert.equal(w.aberta,'T2R3','abre a parcela');
    assert.equal(md.open,false);
    /* sem posição: esquema por bloco */
    w.AgractaParcelas.layout=()=>({parcelas:[]});
    w.abrirMapaCalor('q1','s1');
    const md2=w.document.getElementById('mcDialog');
    assert.ok(/Esquema por bloco/.test(md2.querySelector('#mcMeta').textContent));
    assert.equal(md2.querySelectorAll('#mcMapa .mc-cel').length,12);
    md2.close();
    /* sem nota nenhuma */
    w.data.q1.estudos.push({id:'s2',codigo:'E2',tratamentos:[{id:'T1'}],numRepeticoes:1,avaliacoes:[{id:'x',data:'2026-12-01',variaveis:['Sev'],notas:{}}]});
    w.abrirMapaCalor('q1','s2');
    assert.ok(/Ainda não há avaliação com notas/.test(w.document.getElementById('mcDialog').textContent));
    console.log('Folhas de campo, KML/GeoJSON e mapa de calor: coleta na ordem de campo com subamostras e às cegas, plano de aplicação, croqui, GeoJSON lng/lat anti-horário, KML escapado, parcela fora do padrão dentro do tratamento, tela imprime, exporta e mostra o mapa.');
  });
});
