'use strict';
/* Segunda rodada de uso — bloco F: mapa, locais, notas de campo e acabamento. */
const assert=require('assert'),fs=require('fs');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
const rd=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
const app=require('./_fonte_app.cjs')();

/* #1 #5 #16 contraste */
ok(!/color:#eaf0ea;text-transform/.test(rd('mapa-inicio.js')),'"Abrir o app em": texto segue o tema');
const neu=rd('interface-neutra.css');
ok(/\.ag-row\.on \.ag-chk\{border-color:var\(--acao-bg\);background:var\(--acao-bg\)\}\s*\.ag-row\.on \.ag-chk::after\{transform:translateX\(20px\);background:#fff\}/.test(rd('agracta-visual.css')),'chave ligada com botão visível');
ok(/html \.loc-cancel\{background:var\(--gp-s2/.test(neu),'"Cancelar" legível');

/* #4 uma folha por vez, Esc fecha */
const mi=rd('mapa-inicio.js');
ok(/closest\('#agDrawer \.ag-row'\)/.test(mi)&&/e\.key !== 'Escape'/.test(mi),'folhas não empilham; Esc fecha a de cima');

/* #6 #7 #8 nota de campo */
ok(!/NÚCLEO REGISTRADOR/.test(app)&&/'Editar nota de campo':'Nova nota de campo'/.test(app),'título da nota sem jargão');
ok(/criadoHora:/.test(app)&&/autor:\(typeof _currentUserName/.test(app),'nota grava hora e autor');
ok(/isoToBR\(n\.criadoEm\)\|\|n\.criadoEm\|\|''\)\+\(n\.criadoHora/.test(app),'popup com data dd/mm/aaaa');
ok(/^function editarNota\(noteId\)/m.test(app)&&/onclick="editarNota\(/.test(app),'nota tem Editar');
ok(/Notas de campo pedindo aplicação/.test(app),'nota "Aplicar tratamento" vira pendência no Hoje');
const npa=new Function('NOTAS_CAMPO','ensureNotas','_delNotas',app.match(/function _notasPedindoAcao\(\)\{[\s\S]*?\n\}/)[0]+';return _notasPedindoAcao;')(
  [{id:'a',recomendacao:'aplicar'},{id:'b',recomendacao:'aplicar',resolvido:true},{id:'c',recomendacao:'monitorar'},{id:'d',recomendacao:'aplicar'}],function(){}, {d:1});
ok(npa().map(x=>x.id).join()==='a','só as abertas, não excluídas, que pedem aplicação');
ok(/function openToday\(\)\{[\s\S]{0,200}_map\.closePopup\(\);[\s\S]{0,300}renderToday\(\);/.test(app),'popup da nota fecha ao abrir o Hoje');

/* #9 #10 #11 croqui */
const cq=rd('croqui.html');
ok(/quadrasN:n=>n===1\?"quadra":"quadras"/.test(cq)&&/quadrasN:n=>n===1\?"field block":"field blocks"/.test(cq),'plural de quadra');
ok(/frase:\(n,a,p\)=>n===1\?`da quadra/.test(cq),'"das 1 quadras" não sai mais');
ok(/dataNdvi: \(typeof ndviDate!=='undefined'&&ndviDate\) \? \{/.test(app)&&/semNdvi:"sem cena NDVI carregada/.test(cq),'sem cena NDVI a legenda não inventa a data');
ok(/_PINT_ARQ = \{ pt:\{tratamento:"estudo-cultura"/.test(cq),'arquivo diz o que pinta');
ok(!/lugaresDaSelecao\(\)\.length===1 \? lugaresDaSelecao\(\)\[0\] : ""/.test(cq),'nome da fazenda não se repete na legenda');

/* #13 edição de quadra */
ok(/^function geoDesfazer\(\)/m.test(app)&&/Desfazer \('\+_geoUndo\[editId\]\.length/.test(app),'desfazer na edição de quadra');
ok(/m\.on\('contextmenu',_remover\)/.test(app),'toque longo remove vértice no celular');
ok(/'Geometria da quadra alterada'/.test(app)&&/try\{ _geoRegistrarTrilha\(\); \}catch\(e\)\{\}/.test(app),'mudança de geometria entra na trilha do estudo');

/* #14 #15 #17 locais */
ok(!/'local'\+\([^)]*\?'is':''\)|'local'\+\([^)]*\?'':'is'\)/.test(app),'sem "localis"');
ok(!/digitando o nome\)\. Não dá/.test(app)&&!/Bosqueiro\) sem mexer/.test(app),'ajuda de locais correta, sem exemplo interno');
ok(/if\(!temEstudo && !_nuvemConectada\(\)\)\{/.test(app),'local sem estudo exclui sem nuvem, digitando o nome');

/* #18 localidade no menu */
ok(/ag-localidade[\s\S]{0,420}' locais'\) \+ ' · ' \+ nq/.test(rd('ui-campo.js')),'menu agrupa por localidade, com a conta de locais e quadras');

/* #19 #20 quadra e solo */
ok(/"Citros","Estufas","Pousio"\]/.test(app)&&/FEN\.Citros=FEN\.CITROS/.test(app),'culturas sem caixa alta, antigas valem');
ok(/aHa\.toFixed\(2\)\.replace\('\.',','\)\+" ha"/.test(app),'área com vírgula');
ok(/\/\\blab\/i\.test\(atual\.laboratorio\)\?'':'Laboratório '/.test(app),'sem "Lab Lab"');

/* #22 alvo pelo catálogo */
ok(/list="seAlvoDl"/.test(app)&&/^function seAlvoCatalogo\(\)/m.test(app),'alvo sugere e preenche o nome científico');

/* #32 #36 dose e parcela */
ok(/doseTextoDe\(study,t\.dose\):t\.dose\)\|\|'—'\)\+\(vol\?\(' · calda '/.test(app),'preparo mostra a dose com unidade');
const pm=rd('protocolo-menu.js');
const med=new Function(pm.match(/function medida\(v\) \{[\s\S]*?\n  \}/)[0]+';return medida;')();
ok(med('6x3.5 m')==='6 × 3,5 m'&&med('6x3.5')==='6 × 3,5 m','parcela sem "m m"');

/* #61 Hoje e a barra */
ok(/\.today-overlay\{bottom:calc\(64px \+ env\(safe-area-inset-bottom,0px\)\)!important\}/.test(rd('ui-campo.css')),'Hoje não cobre a barra');
ok(/tbr\.__fechaHoje/.test(app),'tocar outro botão da barra fecha o Hoje');

/* #71 diagnóstico e exemplo de nome */
ok(!/Machado, V\. C\./.test(app),'exemplo de nome sem pessoa real');
ok(/acoes\.style\.cssText='display:flex;gap:8px'/.test(rd('runtime-status.js')),'janela de diagnóstico com estilo');
console.log('test_uso2_visual: '+n+' verificações ok');
