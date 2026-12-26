/* Visual "Consolidada" (6.1.0): paleta, rótulos do mapa, legenda e tela limpa.
 * Rodar: node tests/test_visual_consolidada.js */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs'), vm=require('vm'), {JSDOM}=require('jsdom');
const ler=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
let n=0; const ok=(c,m)=>{ assert.ok(c,m); n++; };

/* ---------------------------------------------- 1. contraste medido, 2 temas */
const neutra=ler('interface-neutra.css');
const bloco=s=>{ const i=neutra.indexOf(s+'{'); return neutra.slice(i,neutra.indexOf('\n}',i)); };
const lum=h=>{ if(h.length===4) h='#'+[...h.slice(1)].map(c=>c+c).join(''); const v=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4); return .2126*v[0]+.7152*v[1]+.0722*v[2]; };
const raz=(a,b)=>{ const x=lum(a),y=lum(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
const claro=bloco(':root,html.light,html.ag-depth-light'), escuro=bloco('html:not(.light):has(#authGate)');
const tk=(b,k)=>{ const m=b.match(new RegExp('--'+k+':(#[0-9a-f]{3,6})\\b')) || (b===escuro&&claro.match(new RegExp('--'+k+':(#[0-9a-f]{3,6})\\b'))); assert.ok(m,'falta --'+k); return m[1]; };
for(const [nome,b] of [['claro',claro],['escuro',escuro]]){
  for(const t of ['text','text-2','text-3']) for(const f of ['bg','surface','surface-2','surface-3']){
    const r=raz(tk(b,t),tk(b,f)); ok(r>=4.5,nome+': --'+t+' sobre --'+f+' dá '+r.toFixed(2)+':1 (mínimo 4,5)'); }
  for(const f of ['bg','surface']) ok(raz(tk(b,'linha-campo'),tk(b,f))>=3,nome+': contorno de campo sobre --'+f+' tem 3:1');
  for(const [t,f] of [['acao-ink','acao-bg'],['acao-ink','acao-hover'],['skin-selection-ink','skin-selection'],['campo-sol-tinta','campo-sol'],['campo-icone','surface'],['campo-icone','campo-suave'],['text-2','campo-suave']])
    ok(raz(tk(b,t),tk(b,f))>=4.5,nome+': --'+t+' sobre --'+f+' tem 4,5:1');
}

/* ------------------------- 2. rótulo da quadra: placa, só o nome, nome solto */
const mapa=ler('modulos/mapa-desenho.js');
const pega=nome=>{ const i=mapa.indexOf('function '+nome+'('); let j=mapa.indexOf('{',i),p=0; for(;j<mapa.length;j++){ if(mapa[j]==='{')p++; else if(mapa[j]==='}'&&--p===0)break; } return mapa.slice(i,j+1); };
const cx={Math,isFinite,String,Infinity}; vm.createContext(cx); ['_qRotuloModo','_qVao','_qSigla'].forEach(n=>vm.runInContext(pega(n),cx));
const larg={nome:56,sigla:16,l2:115,num:16};
ok(cx._qRotuloModo(260,180,larg)==='q-perto','mapa perto: nome, estádio e DAP');
ok(cx._qRotuloModo(130,130,larg)==='q-nome','quadra média na tela: só o nome e o número de estudos');
ok(cx._qRotuloModo(50,50,larg)==='q-sigla','nome não cabe: sigla e número');
ok(cx._qRotuloModo(30,40,larg)==='q-inicial','quadra pequena: só a sigla');
ok(cx._qRotuloModo(80,40,{nome:120,sigla:0,l2:0,num:16})==='q-corta','sem sigla: nome cortado na borda');
ok(cx._qRotuloModo(30,40,{...larg,al:true})==='q-num'&&cx._qRotuloModo(40,40,{...larg,al:true})==='q-inicial'&&cx._qRotuloModo(14,14,{...larg,al:true})==='q-ponto','atraso não some com o mapa afastado');
ok(cx._qRotuloModo(12,12,larg)==='q-nada','quadra minúscula: sem rótulo, em vez de sair do polígono');
for(let v=0;v<400;v+=3){ const m=cx._qRotuloModo(v,200,larg), usa={'q-perto':115,'q-nome':77,'q-sigla':37,'q-inicial':16,'q-corta':0,'q-num':16,'q-nada':0}[m]; if(usa>Math.max(0,v-10)) ok(false,'rótulo passa da borda com '+v+' px'); }
ok(cx._qVao([{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}],{x:40,y:50},16)===80,'o vão é medido até a borda mais próxima');
ok(cx._qVao([{x:0,y:0},{x:100,y:100},{x:0,y:100}],{x:33,y:66},16)<60,'polígono inclinado conta a largura na altura do nome');
ok(cx._qSigla('V1 Drone',['V1 Drone','V2 Ensaios'])==='V1'&&cx._qSigla('T1 Norte',['T1 Norte','T1 Sul'])===''&&cx._qSigla('Quadra 1',['Quadra 1'])==='','sigla só quando identifica a quadra');
ok(!/\.q-lblbox\{[^}]*background/.test(ler('agracta-visual.css')),'o nome da quadra não tem caixa');
ok(!/class="q-alert"/.test(mapa)&&/q-badge'\+\(hasAlert\?' al':''\)/.test(mapa),'pendência é o selo vermelho, não um círculo piscando em cima do nome');

/* --------------------------------- 3. legenda e tela limpa, no código de verdade */
const dom=new JSDOM('<!doctype html><body><div class="top-bar"></div><div id="map"><i id="q"></i></div></body>',{runScripts:'outside-only',url:'https://x.test/'});
const w=dom.window, d=w.document;
w.eval(ler('vendor/mascara-core.js')); w.eval(ler('mapa-tela.js'));
if(!d.getElementById('mapaFlut')) d.dispatchEvent(new w.Event('DOMContentLoaded'));
w.agMapaLegenda({pendente:2,parcial:1,selecionada:1});
const leg=d.getElementById('mapaLegenda');
ok(!leg.hidden&&leg.querySelectorAll('span').length===2,'a legenda mostra só os estados que estão no mapa');
ok(leg.textContent.includes(w.MascaraCore.CORES.pendente.rotulo.split(' — ')[0]),'com o nome que o motor da máscara dá');
w.agMapaLegenda({}); ok(leg.hidden,'sem quadra pintada por estado (índice de satélite ligado, por exemplo) ela sai');
let abriu=0, medido=0; w._map={invalidateSize(){medido++;},closePopup(){}}; d.getElementById('q').addEventListener('click',()=>abriu++);
const toque=(id,x=5,y=5,x2=x)=>{ const e=d.getElementById(id); e.dispatchEvent(new w.MouseEvent('pointerdown',{bubbles:true,clientX:x,clientY:y})); e.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true,clientX:x2,clientY:y})); };
d.getElementById('mapaFlutLimpa').click(); ok(d.body.classList.contains('map-full'),'o botão liga a tela limpa');
toque('q',5,5,80); ok(w.agTelaLimpaLigada()&&abriu===0,'arrastar o mapa não sai dela nem abre quadra');
toque('q'); ok(!w.agTelaLimpaLigada()&&abriu===0,'um toque volta, sem abrir a quadra que estava embaixo');
toque('q'); ok(abriu===1,'e o toque seguinte abre a quadra, como sempre');
w.agTelaLimpa(true); d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true})); ok(!w.agTelaLimpaLigada(),'Esc também volta');
ok(/w\.agTelaLimpaLigada\(\)/.test(ler('voltar.js')),'e o Voltar do aparelho');
const vis=ler('agracta-visual.css'); const limpa=(vis.match(/body\.map-full :is\([^{]*\{display:none!important\}/)||[''])[0];
for(const s of ['.top-bar','.mapa-flut','#mapaLegenda','#cloudBadge','.q-badge']) ok(limpa.includes(s),'a tela limpa esconde '+s);
ok(/:not\(\.leaflet-right\.leaflet-bottom\)/.test(limpa),'mas a fonte da imagem de satélite fica');

/* ------------------------------------------------ 4. uma regra por peça */
for(const f of ['styles.css','theme-2026.css','ui-campo.css','profundidade.css','interface-neutra.css']){
  const t=ler(f).replace(/\/\*[\s\S]*?\*\//g,'');
  const m=t.match(/\.ag-(?:row|dw-head|dw-body|dw-x|chk|lbl|sub|steps)(?![\w-])[^{}]*\{|\.auth-(?:box|btn|i|l|logo|sub|foot)(?![\w-])[^{}]*\{|\.q-(?:label|lblbox|badge|dot)(?![\w-])[^{}]*\{|#localChip[^{}]*\{|#?\.?clima-?[cC]hip[^{}]*\{/);
  ok(!m,f+' voltou a estilizar '+(m&&m[0])+': a regra dessa peça mora no bloco CONSOLIDADA de agracta-visual.css');
}
/* ------------------------------------------------ 5. ícone é traço, não letra */
ok(!/['"> ][⌂⚑▦◎][<' ]/.test(ler('mapa-inicio.js').replace(/\/\*[\s\S]*?\*\//g,'')),'nenhum caractere no lugar de ícone nas ferramentas do mapa');
console.log('Visual consolidado: contraste nos dois temas, rótulo que cabe na quadra, legenda, tela limpa e uma regra por peça ('+n+' verificações) OK.');
