/* ETIQUETAS QR: O QUE SE IMPRIME É O QUE SE LÊ, E A LEITURA ABRE A PARCELA CERTA.
 *
 * O que este teste protege:
 *  1. O texto do QR vai e volta sem perder nada, mesmo com "|" e acento nos ids.
 *  2. O QR desenhado pelo gerador (vendor/qrcode-generator.js) é lido de volta
 *     pelo leitor do iPhone (vendor/jsqr.min.js): gerador e leitor concordam.
 *  3. Etiqueta de outro estudo não abre parcela nenhuma do estudo aberto.
 *  4. Código digitado (número de campo, 1A) acha a parcela; código repetido avisa.
 *  5. Frasco sai com N cópias por parcela; repetição filtra; "às cegas" tira o
 *     tratamento e o produto.
 *  6. As folhas respeitam o "começar na etiqueta nº".
 *  7. A tela: o botão Ler QR leva à ficha da parcela (avCroquiSelect) e a
 *     impressão monta as folhas na raiz de impressão.
 *  8. Os arquivos estão no index.html e no pré-cache com a mesma versão.
 *
 * Rodar: node tests/test_etiquetas_qr.js
 */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs'), path=require('path');
const raiz=path.join(__dirname,'..');
const C=require(path.join(raiz,'vendor/etiquetas-core.js'));
const qrcode=require(path.join(raiz,'vendor/qrcode-generator.js'));
const jsQR=require(path.join(raiz,'vendor/jsqr.min.js'));

/* ---------- 1. texto do QR ---------- */
const p=C.payload({tipo:'estaca',qid:'Q|7',sid:'est ação/1',key:'T1R2'});
assert.ok(p.startsWith('AGRQ1|E|'),p);
assert.deepEqual(C.ler(p),{tipo:'estaca',qid:'Q|7',sid:'est ação/1',key:'T1R2'});
const pf=C.payload({tipo:'frasco',qid:'q1',sid:'s1',key:'T2R1',n:3});
assert.deepEqual(C.ler(pf),{tipo:'frasco',qid:'q1',sid:'s1',key:'T2R1',n:'3'});
assert.equal(C.ler('https://exemplo.com'),null,'QR de fora não é etiqueta');
assert.equal(C.ler('AGRQ1|X|a|b|c'),null,'tipo desconhecido');
assert.equal(C.ler('AGRQ1|P|a||c'),null,'sem estudo');
assert.equal(C.ler('AGRQ1|P|a|%E0|c'),null,'texto quebrado não derruba');
assert.equal(C.ler('  '+C.payload({tipo:'parcela',qid:'a',sid:'b',key:'c'})+'\n').key,'c','espaço do leitor Bluetooth não atrapalha');

/* ---------- 2. gerador e leitor concordam ---------- */
function ler(texto){
  const m=C.matriz(texto,qrcode), n=m.length, esc=6, borda=4, lado=(n+2*borda)*esc;
  const px=new Uint8ClampedArray(lado*lado*4).fill(255);
  for(let r=0;r<n;r++) for(let c=0;c<n;c++) if(m[r][c])
    for(let y=0;y<esc;y++) for(let x=0;x<esc;x++){ const i=(((r+borda)*esc+y)*lado+((c+borda)*esc+x))*4; px[i]=px[i+1]=px[i+2]=0; }
  const r=jsQR(px,lado,lado); return r&&r.data;
}
for(const t of [p,pf,C.payload({tipo:'parcela',qid:'-NcXyZ_quadra-01',sid:'s3f1c2a9e-8b7d-4c6e-9f10-2a3b4c5d6e7f',key:'T12R4'}),C.payload({tipo:'frasco',qid:'Q12',sid:'s3f1c2a9e-8b7d-4c6e-9f10-2a3b4c5d6e7f',key:'T12R4',n:12})])
  assert.equal(ler(t),t,'o QR impresso volta igual: '+t);
const svg=C.svg(p,qrcode);
assert.ok(/^<svg [^>]*viewBox="0 0 \d+ \d+"/.test(svg)&&svg.includes('<path d="M'),'SVG do QR');

/* ---------- 3 e 4. achar a parcela ---------- */
const rows=[
  {key:'T1R1',tratId:'T1',rep:1,repDisplay:'a',campo:'1A',parcela:'101',produto:'Produto X'},
  {key:'T2R1',tratId:'T2',rep:1,repDisplay:'a',campo:'2A',parcela:'102',produto:'Produto Y'},
  {key:'T1R2',tratId:'T1',rep:2,repDisplay:'b',campo:'1B',parcela:'201',produto:'Produto X'},
  {key:'T2R2',tratId:'T2',rep:2,repDisplay:'b',campo:'2B',parcela:'101',produto:'Produto Y'} /* número repetido de propósito */
];
const atual={qid:'q1',sid:'s1'};
let a=C.achar(rows,C.payload({tipo:'estaca',qid:'q1',sid:'s1',key:'T1R2'}),atual);
assert.ok(a.ok&&a.row.key==='T1R2'&&a.via==='qr');
a=C.achar(rows,C.payload({tipo:'estaca',qid:'q1',sid:'OUTRO',key:'T1R2'}),atual);
assert.equal(a.ok,false); assert.equal(a.motivo,'outro_estudo'); assert.equal(a.lido.sid,'OUTRO');
a=C.achar(rows,C.payload({tipo:'estaca',qid:'q9',sid:'s1',key:'T1R2'}),atual);
assert.equal(a.motivo,'outro_estudo','mesmo id de estudo em outra quadra também é outro estudo');
a=C.achar(rows,C.payload({tipo:'estaca',qid:'q1',sid:'s1',key:'T9R9'}),atual);
assert.equal(a.motivo,'nao_achou');
a=C.achar(rows,'201',atual); assert.ok(a.ok&&a.row.key==='T1R2'&&a.via==='codigo','número de campo digitado');
a=C.achar(rows,' 2a ',atual); assert.ok(a.ok&&a.row.key==='T2R1','código 1A digitado, sem caixa');
a=C.achar(rows,'101',atual); assert.equal(a.motivo,'ambiguo'); assert.equal(a.candidatos.length,2);
assert.equal(C.achar(rows,'',atual).motivo,'vazio');
assert.equal(C.achar(rows,'999',atual).motivo,'nao_achou');

/* ---------- 5. montar ---------- */
const est={qid:'q1',sid:'s1',codigo:'EST-01',local:'Quadra 3',unidade:'parcela'};
let e=C.montar(rows,est,{tipo:'estaca'});
assert.equal(e.length,4);
assert.equal(e[0].codigo,'101'); assert.ok(e[0].linhas.some(l=>/^T1 · rep a \(1A\)$/.test(l))); assert.ok(e[0].linhas.includes('Produto X'));
assert.ok(e[0].linhas.includes('Quadra 3'));
assert.deepEqual(C.ler(e[0].qr),{tipo:'estaca',qid:'q1',sid:'s1',key:'T1R1'});
e=C.montar(rows,est,{tipo:'parcela',mostrarTrat:false});
assert.ok(e.every(x=>!x.linhas.some(l=>/T1|T2|Produto/.test(l))),'às cegas: sem tratamento nem produto');
e=C.montar(rows,est,{tipo:'frasco',copias:3,rep:'2'});
assert.equal(e.length,6,'2 parcelas da rep 2 × 3 frascos');
assert.deepEqual(e.map(x=>x.n),[1,2,3,1,2,3]);
assert.ok(e[1].linhas.includes('Frasco 2 de 3'));
assert.equal(C.ler(e[1].qr).n,'2');
e=C.montar(rows,est,{tipo:'frasco',copias:1});
assert.ok(e.every(x=>x.n===null&&!C.ler(x.qr).n),'um frasco por parcela não leva número');
assert.equal(C.montar(rows,{qid:'q',sid:'s',unidade:'pote'},{tipo:'parcela'})[0].linhas[0],'Pote','bancada: a unidade é o pote');
assert.equal(C.montar([{key:'T1R1',tratId:'T1',rep:1,campo:'1A'}],est,{})[0].codigo,'1A','sem número de campo, o código 1A');

/* ---------- 6. folhas ---------- */
const m=C.modelo('a4-3x8');
const muitas=Array.from({length:30},(_,i)=>({tipo:'parcela',codigo:String(i),linhas:[],qr:'x'+i}));
let f=C.paginas(muitas,m,1); assert.deepEqual(f.map(x=>x.length),[24,6]);
assert.deepEqual([f[0][0].x,f[0][0].y],[0,0.5]); assert.deepEqual([f[0][4].x,f[0][4].y],[70,37.5]);
f=C.paginas(muitas,m,20); assert.deepEqual(f.map(x=>x.length),[5,24,1],'começa na 20ª da primeira folha');
assert.equal(f[0][0].x,70); assert.equal(f[0][0].y,0.5+6*37); assert.equal(f[1][0].y,0.5,'a segunda folha começa do topo');
assert.equal(C.paginas(muitas,m,999)[0].length,1,'"começar" além da folha vai para a última etiqueta');
assert.equal(C.modelo('nao-existe').id,'a4-3x8'); assert.equal(C.modeloPadrao('estaca').id,'a4-2x5'); assert.equal(C.modeloPadrao('frasco').id,'a4-4x10');
C.MODELOS.forEach(x=>{
  assert.ok(x.margem.left+x.cols*x.etq.w+(x.cols-1)*x.vao.x<=x.pagina.w+1e-9,x.id+' cabe na largura');
  assert.ok(x.margem.top+x.linhas*x.etq.h+(x.linhas-1)*x.vao.y<=x.pagina.h+1e-9,x.id+' cabe na altura');
});
const h=C.html(C.montar(rows,est,{tipo:'estaca'}),C.modelo('termica-50x30'),{},qrcode);
assert.ok(h.css.includes('@page{size:50mm 30mm;margin:0}')); assert.equal(h.folhas,4); assert.equal(h.paginas.length,4);
assert.equal((h.corpo.match(/class="etq-folha"/g)||[]).length,4);
assert.ok(!h.css.includes('dashed')&&C.html([],m,{contorno:true},qrcode).css.includes('dashed'),'linha de corte só quando pedida');
assert.ok(C.html([{tipo:'parcela',codigo:'<b>',linhas:['a&b'],qr:'q'}],m,{},qrcode).corpo.includes('&lt;b&gt;'),'texto escapado');

/* Código e dose inteiros em todos os modelos (saíam com reticências) */
assert.ok(!/ellipsis|nowrap/.test(h.css),'a etiqueta não corta texto');
C.MODELOS.forEach(x=>{
  const pad=Math.max(1.2,Math.min(3,x.etq.h*0.06)), qr=Math.min(x.etq.h-2*pad,x.etq.w*0.46);
  const e=C.montar([{key:'k',campo:'T4-R4',tratId:'T4',rep:4,produto:'DEMO-REF + Adjuvante DEMO óleo mineral',dose:'300 mL/ha + 0,5 % v/v'}],est,{tipo:x.para,copias:4})[0];
  const k=C.caber(e,x.etq.w-3*pad-qr,x.etq.h-2*pad,Math.max(3.2,Math.min(14,(x.etq.h-2*pad)*0.28)),Math.max(1.9,Math.min(3.6,(x.etq.h-2*pad)*0.08)));
  assert.ok(k.altura<=x.etq.h-2*pad+0.01&&k.linha>=1.6&&k.cod>k.linha,x.id+': produto, dose e código cabem');
  assert.ok(C.html([e],x,{},qrcode).corpo.includes('300\u00a0mL/ha + 0,5\u00a0% v/v'),'dose inteira, número junto da unidade');
});
const curta=C.montar([{key:'k',parcela:101,tratId:'T1',rep:1}],est,{tipo:'estaca'});
assert.ok(!/style="font-size/.test(C.html(curta,C.modelo('a4-2x5'),{},qrcode).corpo),'texto curto fica no tamanho de sempre');

/* ---------- CSV ---------- */
const csv=C.csv([{tipo:'frasco',codigo:'1;2',linhas:['a "b"'],qr:'AGRQ1|F|q|s|k|1'}]);
assert.ok(csv.startsWith('\ufefftipo;codigo;'));
assert.ok(csv.includes('frasco;"1;2";"a ""b""";;;;AGRQ1|F|q|s|k|1\r\n'),csv);

/* ---------- 8. ligação no app ---------- */
const idx=fs.readFileSync(path.join(raiz,'index.html'),'utf8'), sw=fs.readFileSync(path.join(raiz,'sw.js'),'utf8');
for(const arq of ['vendor/qrcode-generator.js','vendor/etiquetas-core.js','etiquetas-qr.js']){
  const mm=idx.match(new RegExp('<script src="'+arq.replace(/[.]/g,'\\.')+'\\?v=(\\d+)"'));
  assert.ok(mm,arq+' no index.html'); assert.ok(idx.indexOf(mm[0])>idx.indexOf('<script src="app.js'),arq+' depois do app.js');
  assert.ok(sw.includes("'./"+arq+'?v='+mm[1]+"'"),arq+' no sw.js com a mesma versão');
}
assert.ok(idx.indexOf('vendor/qrcode-generator.js')<idx.indexOf('vendor/etiquetas-core.js')&&idx.indexOf('vendor/etiquetas-core.js')<idx.indexOf('etiquetas-qr.js?'),'gerador, motor e tela, nessa ordem');
const jv=(fs.readFileSync(path.join(raiz,'etiquetas-qr.js'),'utf8').match(/JSQR_SRC='(vendor\/jsqr\.min\.js\?v=\d+)'/)||[])[1];
assert.ok(jv&&sw.includes("'./"+jv+"'"),'o leitor do iPhone está no pré-cache com a versão que a tela pede');
assert.ok(!idx.includes('jsqr.min.js'),'o leitor só carrega quando o aparelho não tem BarcodeDetector');
for(const lic of ['vendor/jsqr.LICENSE','vendor/qrcode-generator.LICENSE']) assert.ok(fs.existsSync(path.join(raiz,lic)),lic);
const ficha=fs.readFileSync(path.join(raiz,'modulos/ficha-estudo.js'),'utf8');
assert.equal((ficha.match(/rotulo:'Etiquetas QR'[^\n]*onclick:"abrirEtiquetasQR\(/g)||[]).length,1,'botão Etiquetas QR nas ferramentas, em campo e em bancada');
const av=fs.readFileSync(path.join(raiz,'modulos/avaliacao.js'),'utf8');
assert.ok(/onclick="avLerQR\(\)">[^\n]*<b>Ler QR</.test(av),'botão Ler QR na grade');

/* ---------- 7. a tela (jsdom) ---------- */
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window;
w.HTMLDialogElement.prototype.showModal=function(){ this.open=true; };
w.HTMLDialogElement.prototype.close=function(){ if(!this.open) return; this.open=false; this.dispatchEvent(new w.Event('close')); };
w.eval(fs.readFileSync(path.join(raiz,'vendor/qrcode-generator.js'),'utf8'));
w.eval(fs.readFileSync(path.join(raiz,'vendor/etiquetas-core.js'),'utf8'));
const estudo={id:'s1',codigo:'EST-01',tratamentos:[{id:'T1'},{id:'T2'}],numRepeticoes:2};
w.eval('var data={q1:{estudos:[]}},curV="q1",curSid="s1",_avCroquiOpen=false,selecionada=null,toasts=[];'+
  'function _avStudy(){ return data.q1.estudos[0]; }'+
  'function _avRowsForStudy(){ return '+JSON.stringify(rows)+'; }'+
  'function _ueNome(){ return "parcela"; } function quadraNome(q){ return "Quadra 3"; }'+
  'function avCroquiSelect(k){ selecionada=k; } function _stxToast(m){ toasts.push(m); }');
w.data.q1.estudos.push(estudo);
w.data.q9={estudos:[{id:'s7',codigo:'OUTRO-07'}]};
let impressoes=0; w.print=()=>{ impressoes++; };
w.eval(fs.readFileSync(path.join(raiz,'etiquetas-qr.js'),'utf8'));

w.avLerQR();
const dlg=w.document.getElementById('qrlDialog');
assert.ok(dlg&&dlg.open,'a leitura abre');
w._etqLidoParaTeste(C.payload({tipo:'estaca',qid:'q9',sid:'s7',key:'T1R1'}),'camera');
assert.equal(w.selecionada,null,'outro estudo não abre parcela');
assert.ok(/outro estudo: OUTRO-07 \(Quadra 3\)/.test(w.document.getElementById('qrlStatus').textContent),w.document.getElementById('qrlStatus').textContent);
w._etqLidoParaTeste('nada a ver','camera');
assert.ok(/não é uma etiqueta do Agracta/.test(w.document.getElementById('qrlStatus').textContent));
w._etqLidoParaTeste('999','digitado');
assert.ok(/Nenhuma parcela com o código "999"/.test(w.document.getElementById('qrlStatus').textContent));
w._etqLidoParaTeste(C.payload({tipo:'frasco',qid:'q1',sid:'s1',key:'T2R2',n:2}),'camera');
assert.equal(w.selecionada,'T2R2','o frasco abre a ficha da parcela dele');
assert.equal(w._avCroquiOpen,true,'o croqui reabre para mostrar a ficha');
assert.equal(dlg.open,false,'a leitura fecha depois de achar');
assert.ok(w.toasts.some(t=>/^Parcela 101 · T2 · rep b$/.test(t)),w.toasts.join(' | '));

w.abrirEtiquetasQR('q1','s1');
const edlg=w.document.getElementById('etqDialog'), $=id=>edlg.querySelector('#'+id);
assert.ok(edlg.open);
assert.equal($('etqModelo').value,'a4-3x8');
assert.match($('etqResumo').textContent,/^4 etiquetas em 1 folha\.$/);
$('etqTipo').value='frasco'; $('etqTipo').onchange();
assert.equal($('etqModelo').value,'a4-4x10'); assert.equal($('etqCopiasL').hidden,false);
$('etqCopias').value='3'; $('etqCopias').onchange();
assert.match($('etqResumo').textContent,/^12 etiquetas/);
$('etqImprimir').onclick();
return new Promise(r=>setTimeout(r,120)).then(()=>{
  assert.equal(impressoes,1,'imprime pelo próprio app');
  const root=w.document.getElementById('etqPrintRoot');
  assert.equal(root.querySelectorAll('.etq').length,12);
  assert.ok(/@media print\{[^]*body>\*:not\(#etqPrintRoot\)\{display:none!important\}/.test(w.document.getElementById('etqPrintCss').textContent));
  edlg.close();
  assert.equal(w.document.getElementById('etqPrintRoot'),null,'fechar limpa a raiz de impressão');
  assert.equal(w.document.getElementById('etqPrintCss'),null,'e o estilo de impressão');
  console.log('Etiquetas QR: texto do QR vai e volta, gerador e leitor concordam, outro estudo não abre parcela, digitado acha a parcela, frasco com cópias, folhas e "começar na nº", leitura abre a ficha e impressão monta as folhas.');
});
