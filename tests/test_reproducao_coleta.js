'use strict';
/* Reprodução da coleta no mapa: as notas com local viram paradas na ordem em
 * que foram lançadas, com o intervalo e a distância desde a parada anterior da
 * mesma pessoa e os sinais para a auditoria (longe, salto, volta). A tela
 * repassa a coleta parada por parada no desenho do croqui, mostra o resumo e
 * baixa o CSV e o SVG. Nada disso lê o valor de uma nota.
 *
 *  1. motor: visitas, agrupamento, ordem, sinais, resumo, CSV, SVG, distância;
 *  2. cegamento: os arquivos não leem o valor das notas;
 *  3. ligação: index.html, sw.js, ficha e painel "Notas" do mapa;
 *  4. a tela (jsdom) com o croqui real do motor e as notas de notas-local.js.
 */
const assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const raiz=path.join(__dirname,'..');
let n=0; const ok=(c,m)=>{ assert.ok(c,m); n++; };
const R=require(path.join(raiz,'vendor/reproducao-core.js'));

/* ---------- 1. motor ---------- */
const BASE=Date.UTC(2026,11,20,12,0,0);
const ref={lat:-22.58,lng:-47.51};
const mlng=111320*Math.cos(ref.lat*Math.PI/180);
const L=(e,nn,acc)=>({lat:ref.lat+nn/110540, lng:ref.lng+e/mlng, acc:acc==null?3:acc});
const nota=(o)=>Object.assign({quem:'Ana', variavel:'Sev', veredito:{nivel:'dentro',dist:0}},o);

ok(Math.abs(R.distancia({lat:0,lng:0},{lat:1,lng:0})-111195)<50,'haversine: 1 grau de latitude ~111 km');
ok(Math.abs(R.distancia(L(0,0),L(3,4))-5)<0.05,'5 m num triângulo 3-4-5');
const pj=R.projetar(L(3,4).lat,L(3,4).lng,ref);
ok(Math.abs(pj[0]-3)<1e-6&&Math.abs(pj[1]-4)<1e-6,'projetar volta leste e norte em metros');

let notas=[
  nota({tratId:'T1',rep:1,variavel:'Sev',ts:BASE, loc:L(1,1,4)}),
  nota({tratId:'T1',rep:1,variavel:'Inc',ts:BASE+20000, loc:L(1.2,1,2)}),          /* mesma parada, GPS melhor */
  nota({tratId:'T2',rep:1,ts:BASE+60000, loc:L(4,1)}),                              /* 3 m em 40 s */
  nota({tratId:'T3',rep:1,ts:BASE+70000, loc:L(104,1), veredito:{nivel:'longe',dist:96.5}}), /* 100 m em 10 s */
  nota({tratId:'T1',rep:1,ts:BASE+130000, loc:L(1,1)}),                             /* volta */
  nota({tratId:'T2',rep:1,quem:'Bia',ts:BASE+30000, loc:L(4,1,3)}),
  nota({tratId:'T2',rep:2,quem:'Bia',ts:BASE+40000, loc:{lat:NaN,lng:1}}),           /* local inválido: fora */
  nota({tratId:'T3',rep:2,quem:'Bia',ts:BASE+50000})                                 /* sem local: fora */
];
let vs=R.visitas(notas,{ordemCampo:{T1R1:1,T2R1:2,T3R1:3,T2R2:4}});
ok(vs.length===5,'7 notas com local de 2 pessoas viram 5 paradas (as 2 de T1 seguidas são uma)');
ok(vs.map(v=>v.ordem).join()==='1,2,3,4,5','ordem corrida pela hora');
ok(vs[0].quem==='Ana'&&vs[0].variaveis.join()==='Sev,Inc'&&vs[0].carimbos.length===2,'a parada junta as variáveis');
ok(vs[0].loc.acc===2,'o ponto da parada é a leitura mais precisa');
ok(vs[1].quem==='Bia'&&vs[1].ordemPessoa===1&&vs[1].dtAnterior==null,'a primeira parada de cada pessoa não tem anterior');
const t2=vs.find(v=>v.quem==='Ana'&&v.chave==='T2R1');
ok(t2.ordemPessoa===2&&t2.dtAnterior===40&&Math.abs(t2.distAnterior-2.8)<0.1&&!t2.sinais.length,'intervalo e distância desde o fim da parada anterior; andar 3 m em 40 s não é sinal');
const t3=vs.find(v=>v.chave==='T3R1');
ok(t3.sinais[0].tipo==='longe'&&/a 97 m da parcela/.test(t3.sinais[0].texto),'longe vem primeiro, com a distância');
ok(t3.sinais.some(s=>s.tipo==='salto')&&t3.velocidade>3,'100 m em 10 s, descontada a margem do GPS: salto');
const volta=vs.find(v=>v.chave==='T1R1'&&v.ordemPessoa===4);
ok(volta&&volta.sinais.some(s=>s.tipo==='volta'&&/passo 1/.test(s.texto)),'voltou a T1R1: sinal de volta com o passo da primeira visita');
ok(volta.foraDaOrdem===true&&!t2.foraDaOrdem,'ordem de caminhada: 1→2 segue, 3→1 não');
/* juntar: mesma parcela depois de 20 min é outra parada */
const sep=R.visitas([nota({tratId:'T1',rep:1,ts:BASE,loc:L(0,0)}),nota({tratId:'T1',rep:1,ts:BASE+20*60000,loc:L(0,0)})]);
ok(sep.length===2&&sep[1].sinais[0].tipo==='volta','mais de 10 min na mesma parcela: duas paradas');
/* pior veredito da parada */
const pv=R.visitas([nota({tratId:'T1',rep:1,ts:BASE,loc:L(0,0)}),nota({tratId:'T1',rep:1,ts:BASE+5000,loc:L(0,0,6),veredito:{nivel:'perto',dist:1.2}})]);
ok(pv.length===1&&pv[0].veredito.nivel==='perto','a cor da parada é a pior das notas dela');
ok(R.visitas([]).length===0&&R.visitas(null).length===0,'lista vazia não quebra');

const res=R.resumo(vs,3);
ok(res.visitas===5&&res.notas===6&&res.semLocal===3,'resumo: paradas, notas com local e sem local');
ok(res.dentro===4&&res.longe===1&&res.saltos===1&&res.voltas===1,'resumo: vereditos e sinais');
ok(res.pessoas.join()==='Ana,Bia'&&res.duracaoS===130,'resumo: pessoas e duração do primeiro ao último carimbo');
ok(res.atencao.length===2,'pontos de atenção: as paradas com sinal');
ok(res.comOrdem===3&&res.foraDaOrdem===1,'passagens comparadas com a ordem de caminhada');

const csv=R.csv(vs,{estudo:'EST-01',avaliacao:'Avaliação 1',semLocal:3,versao:'5.6.1',agora:BASE});
ok(csv.charCodeAt(0)===0xfeff&&csv.includes('\r\n'),'CSV com BOM e CRLF, como as etiquetas');
const lin=csv.slice(1).split('\r\n').filter(Boolean);
ok(lin[0]==='# estudo: EST-01'&&lin.some(l=>l.startsWith('# notas sem local')),'cabeçalho do dossiê');
const cab=lin.find(l=>l.startsWith('passo;'));
ok(cab&&!/(^|;)(valor|nota)(;|$)/.test(cab),'nenhuma coluna de valor');
const dados=lin.filter(l=>/^\d/.test(l));
ok(dados.length===6,'uma linha por nota com local');
ok(dados[0].split(';')[16]===''&&dados.find(l=>l.includes('salto: ')),'sinais só na primeira linha da parada');
ok(dados[0].split(';')[8].includes(','),'coordenada com vírgula decimal');

for(const v of vs) v.pt=R.projetar(v.loc.lat,v.loc.lng,ref);
const geo={parcelas:[{chave:'T1R1',rotulo:'101',aneis:[[[0,0],[3,0],[3,5],[0,5]]]},{chave:'T2R1',rotulo:'102',aneis:[[[3,0],[6,0],[6,5],[3,5]]]}]};
const s2=R.svg(geo,vs,2,{titulo:'Coleta'});
ok(s2.startsWith('<svg')&&(s2.match(/<polygon/g)||[]).length>=3,'SVG com as parcelas e o norte');
ok((s2.match(/class="rc-pt"/g)||[]).length===2,'só as paradas até o passo aparecem');
ok(/fill="#9cd2ff"/.test(s2),'a parcela da vez acende');
ok(s2.includes('>101<')&&s2.includes(' m</text>'),'rótulo da parcela e escala');
ok(R.svg(geo,vs,0).indexOf('rc-pt')<0,'passo 0: só o desenho');
ok(R.svg({},[],0)==='','sem nada para desenhar: vazio');
ok(R.fmtS(75)==='1 min 15 s'&&R.fmtS(3700)==='1 h 1 min'&&R.fmtM(4.25)==='4,3 m'&&R.fmtM(96)==='96 m','formatos');

/* ---------- 2. cegamento ---------- */
for(const f of ['vendor/reproducao-core.js','reproducao-coleta.js']){
  const src=fs.readFileSync(path.join(raiz,f),'utf8');
  ok(!/\bav\.notas\b|\.notas\[|\bnotas\s*\[\s*(row|r|key)|_avNota|\.bruto\b/.test(src),f+' não lê o valor das notas');
}

/* ---------- 3. ligação ---------- */
const idx=fs.readFileSync(path.join(raiz,'index.html'),'utf8'), sw=fs.readFileSync(path.join(raiz,'sw.js'),'utf8');
for(const f of ['vendor/reproducao-core.js?v=4',(/reproducao-coleta\.js\?v=\d+/.exec(idx)||['reproducao-coleta.js'])[0]]){
  ok(idx.includes('<script src="'+f+'"></script>'),'index carrega '+f);
  ok(sw.includes("'./"+f+"'"),'sw pré-carrega '+f);
}
ok(idx.indexOf('reproducao-core.js')<idx.indexOf('reproducao-coleta.js')&&idx.indexOf('notas-local.js')<idx.indexOf('reproducao-coleta.js'),'motor antes da tela');
const ficha=fs.readFileSync(path.join(raiz,'modulos/ficha-estudo.js'),'utf8');
ok((ficha.match(/abrirReproducaoColeta\(/g)||[]).length===1,'botão só na ficha de campo (bancada não tem GPS de parcela)');
ok(fs.readFileSync(path.join(raiz,'notas-local.js'),'utf8').includes('data-nm="reproduzir"'),'botão no painel Notas do mapa');

/* ---------- 4. a tela (jsdom) ---------- */
let JSDOM; try{ ({JSDOM}=require('jsdom')); }catch(e){ console.log('PULADO: jsdom ausente (npm install) — a parte da tela não rodou.'); console.log('reprodução da coleta: '+n+' verificações OK (sem a tela).'); process.exit(0); }
const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window;
w.HTMLDialogElement.prototype.showModal=function(){ this.open=true; };
w.HTMLDialogElement.prototype.close=function(){ if(!this.open) return; this.open=false; this.dispatchEvent(new w.Event('close')); };
const baixados=[];
w.Blob=class{ constructor(p,o){ this.parts=p; this.type=o&&o.type; } text(){ return Promise.resolve(this.parts.join('')); } };
w.URL.createObjectURL=(b)=>{ baixados.push(b); return 'blob:x'; }; w.URL.revokeObjectURL=()=>{};
w.HTMLAnchorElement.prototype.click=function(){ baixados[baixados.length-1].nome=this.download; };
w.eval(fs.readFileSync(path.join(raiz,'vendor/croqui-campo-core.js'),'utf8'));
const C=w.CroquiCore;
const POS={lat:-22.58,lng:-47.51,ang:0.3,colunas:2,serpentina:true,espacamento:0,carreador:0};
const ORDEM=[{tratId:'T1',rep:1,parcela:101},{tratId:'T2',rep:1,parcela:102},{tratId:'T2',rep:2,parcela:201},{tratId:'T1',rep:2,parcela:202}];
const ROWS=ORDEM.map(o=>({key:o.tratId+'R'+o.rep,tratId:o.tratId,rep:o.rep,parcela:String(o.parcela),repLabel:o.rep===1?'A':'B'}));
w.croquiPos=()=>POS;
w.croquiGrade=()=>C.grade({tratamentos:2,repeticoes:2,comprimento:5,largura:3,colunas:2,serpentina:true,ordem:ORDEM});
w._avRowsForStudy=()=>ROWS.map(r=>Object.assign({},r));
w.AgractaParcelas={layout(st){ const g=w.croquiGrade(); g.parcelas=g.parcelas.map(p=>{ const r=ROWS.find(x=>x.tratId===p.tratId&&x.rep===p.rep); return Object.assign({},p,{row:r,key:r.key}); }); g.pos=POS; return g; }};
const G=w.croquiGrade();
const centro=(t,r,dx)=>{ const p=G.parcelas.find(q=>q.tratId===t&&q.rep===r); const ll=C.pontoLatLng(p.x+p.w/2+(dx||0),p.y+p.h/2,POS); return {lat:ll[0],lng:ll[1],acc:3,t:0}; };
const meta={
  T1R1:{Sev:{ts:BASE,user:'Ana',loc:centro('T1',1)}, Inc:{ts:BASE+15000,user:'Ana',loc:centro('T1',1)}},
  T2R1:{Sev:{ts:BASE+60000,user:'Ana',loc:centro('T2',1)}},
  T2R2:{Sev:{ts:BASE+120000,user:'Ana',loc:centro('T2',2,40)}},     /* 40 m ao lado: longe */
  T1R2:{Sev:{ts:BASE+180000,user:'Ana'}}                               /* sem local */
};
w.data={q1:{estudos:[
  {id:'s1',codigo:'EST-01',numRepeticoes:2,tratamentos:[{id:'T1'},{id:'T2'}],avaliacoes:[
    {id:'a0',data:'2026-12-10',notasMeta:{T1R1:{Sev:{ts:1,user:'Ana'}}}},
    {id:'a1',data:'2026-12-20',notasMeta:meta,notas:{T1R1:{Sev:'SEGREDO-99'}}}]},
  {id:'s2',codigo:'EST-02',numRepeticoes:1,tratamentos:[{id:'T1'}],avaliacoes:[{id:'b1',data:'2026-12-20',notasMeta:{T1R1:{Sev:{ts:1,user:'Ana'}}}}]}
]}};
w.quadraNome=q=>'Quadra '+q;
w.eval(fs.readFileSync(path.join(raiz,'notas-local.js'),'utf8'));
w.eval(fs.readFileSync(path.join(raiz,'vendor/reproducao-core.js'),'utf8'));
w.eval(fs.readFileSync(path.join(raiz,'reproducao-coleta.js'),'utf8'));
ok(typeof w.abrirReproducaoColeta==='function','a tela registra abrirReproducaoColeta');

/* estudo sem nota com local: explica, não desenha */
w.abrirReproducaoColeta('q1','s2');
let dlg=w.document.getElementById('rcDialog');
ok(dlg&&dlg.open&&/Nenhuma nota deste estudo tem local/.test(dlg.textContent)&&/1 nota sem local/.test(dlg.textContent),'sem local: explica e conta');
dlg.close();

/* acha a quadra sozinho e abre na avaliação com local */
w.abrirReproducaoColeta(null,'s1');
dlg=w.document.getElementById('rcDialog');
const $=id=>dlg.querySelector('#'+id);
ok(dlg.open&&$('rcAv').options.length===1&&$('rcAv').value==='a1','só as avaliações com nota com local');
ok(!dlg.innerHTML.includes('SEGREDO-99'),'o valor da nota nunca aparece');
ok(/Parada 1 de 3/.test($('rcPasso').textContent)&&/101/.test($('rcPasso').textContent)&&/Sev, Inc/.test($('rcPasso').textContent),'abre na primeira parada, com a parcela e as variáveis');
ok(/dentro da parcela/.test($('rcPasso').textContent),'veredito da parada');
ok($('rcMapa').querySelectorAll('.rc-pt').length===1&&$('rcMapa').querySelectorAll('polygon').length>=5,'desenho do croqui com o primeiro ponto');
ok($('rcAnt').disabled===false&&$('rcProx').disabled===false,'controles habilitados');
$('rcProx').onclick();
ok(/Parada 2 de 3/.test($('rcPasso').textContent)&&/45 s e/.test($('rcPasso').textContent),'próxima: intervalo desde o fim da parada anterior');
$('rcFim').onclick();
ok(/Parada 3 de 3/.test($('rcPasso').textContent)&&/da parcela avaliada/.test($('rcPasso').textContent)&&$('rcProx').disabled,'fim: a nota longe aparece com a distância');
ok($('rcMapa').querySelectorAll('.rc-pt').length===3&&$('rcMapa').querySelector('polyline'),'no fim, todos os pontos e o caminho');
ok(/Notas sem local\s*1/.test($('rcResumo').textContent)&&/Longe\s*1/.test($('rcResumo').textContent)&&/Duração\s*2 min/.test($('rcResumo').textContent),'resumo da coleta');
ok($('rcAtencao').querySelectorAll('li').length===1,'um ponto de atenção');
$('rcAtencao').querySelector('[data-rc-ir]').click();
ok(/Parada 3 de 3/.test($('rcPasso').textContent),'Ver leva à parada');
$('rcIni').onclick();
ok(/Antes da primeira nota/.test($('rcPasso').textContent)&&$('rcIni').disabled,'início: antes da primeira nota');
$('rcSlider').value='2'; $('rcSlider').oninput();
ok(/Parada 2 de 3/.test($('rcPasso').textContent),'a barra leva a qualquer parada');
$('rcMapa').querySelector('[data-rc-passo="1"]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
ok(/Parada 1 de 3/.test($('rcPasso').textContent),'tocar num ponto leva à parada dele');

/* filtro por pessoa */
ok($('rcQuem').options.length===2,'pessoas da avaliação');
$('rcQuem').value='Ana'; $('rcQuem').onchange();
ok(/3 paradas com 4 notas com local/.test($('rcMeta').textContent),'filtrar por pessoa');

/* baixar */
$('rcCsv').onclick();
let b=baixados[baixados.length-1];
ok(b.nome==='Agracta-coleta-EST-01-2026-12-20.csv','nome do CSV');
return b.text().then(t=>{
  ok(t.includes('# estudo: EST-01 · Quadra q1')&&t.includes('# notas sem local (fora da reproducao): 1'),'CSV com o estudo e as notas sem local');
  ok((t.match(/\r\n\d/g)||[]).length===4&&!t.includes('SEGREDO'),'CSV: uma linha por nota com local, sem valor');
  $('rcSvg').onclick();
  b=baixados[baixados.length-1];
  ok(b.nome.endsWith('.svg'),'baixa o desenho');
  return b.text();
}).then(t=>{
  ok(t.startsWith('<svg')&&(t.match(/rc-pt/g)||[]).length===3&&t.includes('Coleta · EST-01'),'SVG com o caminho inteiro e o título');
  /* tocar: avança sozinho e para no fim */
  $('rcVel').value='rapida'; $('rcIni').onclick(); $('rcPlay').onclick();
  ok($('rcPlay').textContent==='Pausar','reproduzir vira pausar');
  return new Promise(r=>setTimeout(r,1100));
}).then(()=>{
  ok(/Parada 3 de 3/.test($('rcPasso').textContent)&&$('rcPlay').textContent==='Reproduzir','a reprodução para na última parada');
  dlg.close();
  return new Promise(r=>setTimeout(r,10));
}).then(()=>{
  ok(!w.document.getElementById('rcDialog'),'fechar remove o diálogo');
  console.log('reprodução da coleta: '+n+' verificações OK.');
  process.exit(0);
}).catch(e=>{ console.error(e); process.exit(1); });
