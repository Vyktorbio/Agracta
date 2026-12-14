/* Clima × avaliações: correlação (Pearson e Spearman conferidos contra o
   SciPy), intervalos entre avaliações e o PDF de figura. */
const assert=require('assert');
const C=require('../vendor/clima-correlacao-core.js');
const P=require('../vendor/pdf-figura.js');
const X=require('../vendor/fotos-pptx.js');
let ok=0;const t=(c,m)=>{assert.ok(c,m);ok++;};
const perto=(a,b,tol)=>Math.abs(a-b)<(tol||1e-9);

/* Valores de referência: scipy.stats.pearsonr / spearmanr (1.18). */
const x=[12,40,3,25,60,8,33],y=[1.5,6.2,0.4,3.9,7.1,2.2,3.0];
let r=C.pearson(x,y);
t(perto(r.r,0.9397782616613075)&&perto(r.p,0.0016545508680488852,1e-12)&&r.n===7,'Pearson r e p iguais ao SciPy');
r=C.spearman(x,y);
t(perto(r.r,0.9285714285714288)&&perto(r.p,0.0025194724037946887,1e-12),'Spearman ρ e p iguais ao SciPy');
r=C.spearman([1,2,2,3,4],[2,1,4,4,5]);
t(perto(r.r,0.7631578947368421)&&perto(r.p,0.13333911953180624,1e-12),'Spearman com empates (postos médios) igual ao SciPy');
t(C.pearson([1,2],[3,4]).r===null,'com menos de 3 pares não há r');
t(C.pearson([1,1,1,1],[1,2,3,4]).r===null,'série constante não tem correlação (sem dividir por zero)');
t(C.pearson([1,2,NaN,4,5],[2,4,9,8,10]).n===4,'pares com valor faltante ficam de fora');
t(C.pearson([1,2,3,4],[2,4,6,8]).p===0,'correlação perfeita: p = 0');

/* Intervalos: (data anterior, data] com o clima de cada dia. */
const dias=[];for(let i=0;i<30;i++){const d=new Date(Date.UTC(2026,10,1+i)).toISOString().slice(0,10);dias.push({data:d,chuva:i%3===0?10:0,tmed:20+i*0.1,urmed:70});}
const pts=[{data:'2026-11-01',valor:0},{data:'2026-11-08',valor:5},{data:'2026-11-15',valor:12},{data:'2026-11-22',valor:20}];
const ints=C.intervalos(dias,pts);
t(ints.length===3,'4 avaliações dão 3 intervalos');
t(ints[0].de==='2026-11-01'&&ints[0].ate==='2026-11-08'&&ints[0].dias===7&&ints[0].delta===5,'intervalo 1: 01 a 08/11, 7 dias, variação 5');
/* Dias 02..08/11: índices 1..7, chove nos índices 3 e 6 → 20 mm e 2 dias. */
t(ints[0].chuva===20&&ints[0].diasChuva===2,'chuva do intervalo conta do dia seguinte à avaliação até o dia dela');
t(perto(ints[0].tmed,20.4),'temperatura média do intervalo');
const furado=C.intervalos(dias.filter(d=>d.data<'2026-11-05'||d.data>'2026-11-08'),pts);
t(furado[0].chuva===null&&furado[0].completo===false,'intervalo com menos de 80 % dos dias com clima fica sem clima');
const mesmo=C.intervalos(dias,[{data:'2026-11-01',valor:2},{data:'2026-11-01',valor:4},{data:'2026-11-08',valor:9}]);
t(mesmo.length===1&&mesmo[0].antes===3,'duas leituras no mesmo dia viram a média, sem intervalo de zero dia');
const cs=C.correlacoes(ints);
t(cs.length===4&&cs.every(c=>c.pearson&&c.spearman&&c.curto),'correlação para chuva, dias com chuva, temperatura e UR');
t(cs.find(c=>c.chave==='urmed').pearson.r===null,'UR constante: sem r, sem erro');
t(/forte e positiva/.test(C.leitura({rotulo:'Chuva',pearson:{r:0.8,p:0.01}},6))&&/p < 0,05/.test(C.leitura({rotulo:'Chuva',pearson:{r:0.8,p:0.01}},6)),'leitura em palavras: força, sentido e significância');
t(/não significativa/.test(C.leitura({rotulo:'UR',pearson:{r:-0.4,p:0.3}},5)),'leitura diz quando não é significativa');
t(C.desiguais([{dias:7},{dias:21}])&&!C.desiguais([{dias:7},{dias:8}]),'intervalos desiguais (mais que o dobro) são apontados');

/* PDF: cabeçalho, xref coerente e texto em WinAnsi. */
const jpeg=new Uint8Array([0xFF,0xD8,0xFF,0xD9]);
const pdf=P.build({jpeg,largura:100,altura:50,titulo:'Precipitação diária — 30 dias',subtitulo:'UR ≥ 90 %',rodape:['Agracta']});
const s=Buffer.from(pdf).toString('latin1');
t(s.startsWith('%PDF-1.4')&&s.trimEnd().endsWith('%%EOF'),'PDF começa e termina como PDF');
const sx=+/startxref\n(\d+)/.exec(s)[1];
t(s.slice(sx,sx+4)==='xref','startxref aponta para a tabela xref');
const offs=[...s.slice(sx).matchAll(/(\d{10}) 00000 n/g)].map(m=>+m[1]);
t(offs.length===7&&offs.every((o,i)=>s.slice(o).startsWith((i+1)+' 0 obj')),'cada entrada da xref aponta para o seu objeto');
t(s.includes('Precipita\\347\\343o')&&s.includes('\\227')&&s.includes('>='),'acentos e travessão em WinAnsi; ≥ vira >=');
t(P.quebrar('a '.repeat(200),10,200).length>1,'texto longo quebra em linhas');

/* PPTX de um gráfico: zip com um slide e a imagem. */
const png=new Uint8Array([137,80,78,71,13,10,26,10]);
const z=X.grafico(png,800,400,{titulo:'Clima e Cercosporiose',subtitulo:'EST-1',rodape2:'Agracta'});
t(z&&z.type==='application/vnd.openxmlformats-officedocument.presentationml.presentation','PowerPoint de um gráfico sai como .pptx');

console.log('Clima × avaliações: Pearson e Spearman iguais ao SciPy, intervalos entre avaliações, PDF e PowerPoint da figura OK ('+ok+' verificações).');
