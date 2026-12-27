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
ok(/#ec-tools button\.btn-sm\{[^}]*width:38px!important;height:38px!important/.test(ler('agracta-visual.css'))&&/\.mapa-flut\{[^}]*top:calc\(58px/.test(ler('agracta-visual.css')),'Buscar termina (12+38 px) antes do botão da localização (58 px)');
{ /* laboratório dentro da quadra: um nome só, ou os dois sem se cobrir */
  const el=(l,t,r,b,filhos)=>{const s=new Set();return {classList:{add:c=>s.add(c),remove:(...c)=>c.forEach(x=>s.delete(x)),contains:c=>s.has(c)},querySelector:q=>(filhos||{})[q]||null,getBoundingClientRect:()=>({left:l,top:t,right:r,bottom:b})};};
  const pino=el(0,0,0,0,{'.lab-pin-b':el(100,100,128,128),'.lab-pin-t':el(133,105,260,123)});
  const sem=el(0,0,0,0,{'.q-lblbox':el(40,106,200,122)}), com=el(0,0,0,0,{'.q-lblbox':el(40,106,200,122),'.q-badge':{}}), longe=el(0,0,0,0,{'.q-lblbox':el(400,400,480,416)});
  const c2={document:{querySelectorAll:q=>/q-label/.test(q)?[sem,com,longe]:[pino]},parseInt}; vm.createContext(c2); vm.runInContext(pega('_labRotulosDesempatar')+';_labRotulosDesempatar()',c2);
  ok(sem.classList.contains('q-coberta')&&com.classList.contains('q-acima')&&!longe.classList.contains('q-coberta')&&!longe.classList.contains('q-acima'),'pino sobre o nome: sem estudo some o da quadra, com estudo ele sobe');
}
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
/* ------------------------------- 6. texto claro fixo não volta às janelas do tema
   Rodada de uso de 26/12: doses da folha de aplicação, seletor da memória de
   cálculo e "Anotar chuva" saíam quase brancos sobre branco, porque o estilo
   escrito no JS tinha a cor do tema escuro. Painéis de vidro escuro sobre o mapa
   (croqui, medir) ficam de fora: lá o fundo é escuro nos dois temas. */
for(const f of ['modulos/calc-aplicacao.js','modulos/itens.js','modulos/locais-tela.js','modulos/gestao-trabalho.js','modulos/menu-instalar.js','modulos/avaliacao.js','modulos/login-acesso.js','campo-inteligente.js']){
  for(const m of ler(f).matchAll(/(\.[\w-][^{}'"]*)\{([^{}]*)\}/g)){
    const c=m[2].match(/(?:^|;)color:(#[0-9a-f]{3,6})\b/i); if(!c) continue;
    ok(lum(c[1].length===4||c[1].length===7?c[1]:'#000000')<.3||/background:#/.test(m[2]),f+': '+m[1].slice(0,60)+' tem texto claro fixo ('+c[1]+')');
  }
}
ok(/html body :is\(#eePnl,#sePnl\)\.se-panel\{max-height:none!important\}/.test(vis),'no celular o fundo do cadastro cresce com o formulário, como na avaliação');
ok(/html body \.se-overlay\{padding-bottom:0!important\}/.test(vis),'e a barra de salvar encosta na borda');

/* ------------------------------------------------ 7. parte 2: estudo, agenda e croqui */
const croq=ler('croqui-parcelas.css');
for(const s of ['empty','partial','done']){
  const [cl,es]=['',''].map((_,i)=>{ const b=croq.match(i?/html:not\(\.light\)\{(--pc[^}]*)\}/:/:root\{(--pc[^}]*)\}/)[1]; return {f:b.match(new RegExp('--pc-f-'+s+':(#[0-9a-f]+)'))[1],l:b.match(new RegExp('--pc-l-'+s+':(#[0-9a-f]+)'))[1]}; });
  ok(lum(cl.f)>.8&&lum(es.f)<.1,'croqui: fundo da parcela '+s+' é claro no dia e escuro na noite');
  ok(new RegExp('\\.pc-cell\\.'+s+' polygon\\{fill:var\\(--pc-f-'+s+'\\);stroke:var\\(--pc-l-'+s+'\\)').test(croq)&&new RegExp('\\.av-croqui-parcela\\.'+s+'[^{]*\\{border-color:var\\(--pc-l-'+s).test(croq),'croqui no mapa, esquema e avaliação usam a mesma cor: '+s);
}
ok(/\.pc-cell\.selected polygon\{fill:var\(--campo-sol\)/.test(croq)&&/\.av-croqui-parcela\.selected\{[^}]*background:var\(--campo-sol\)/.test(croq)&&!/#2263ce/.test(croq),'parcela escolhida é o amarelo da seleção em todo lugar');
ok(/apaga\.disabled = !feitas/.test(ler('croqui-livre.js'))&&!/livre-acao="limpar" style=/.test(ler('croqui-livre.js')),'"Apagar parcelas livres" só fica vermelho e ligado quando há o que apagar');
ok(!/ag-item-date" style=/.test(ler('modulos/agenda.js')),'agenda: a cor do prazo vem do tema, não do código');
ok(/\.agc-pt\.apl\{border-radius:50%\}/.test(vis)&&/\.agc-pt\.atrasado\{border-color:var\(--ag-err\);background/.test(vis),'agenda: círculo é aplicação, quadrado é avaliação, cheio é atrasado ou feito');
for(const f of ['styles.css','theme-2026.css','ui-campo.css','profundidade.css','interface-neutra.css']){
  const m=ler(f).replace(/\/\*[\s\S]*?\*\//g,'').match(/\.(?:ag-item|agc-|hj-|today-card|today-sum|ag-modo|av-croqui-(?:head|parcela|legend))[^{}]*\{/);
  ok(!m,f+' voltou a estilizar '+(m&&m[0])+': agenda e croqui têm um bloco só');
}

/* ------------------------------------------------ 8. parte 3: dossiê e relatório */
const epj=ler('estudo-pagina.js'),epc=ler('estudo-pagina.css'),R=require('../vendor/relatorio-core.js');
const paleta=ler('prancha.html').match(/PALETA_TRAT = \[([^\]]*)\]/)[1].match(/#[0-9a-f]{6}/g);
for(const c of paleta.slice(0,6)) ok(epj.match(/var colors=\[([^\]]*)\]/)[1].includes(c),'dossiê usa a cor da figura exportada: '+c);
ok(!/#[0-9a-f]{6}/i.test(epc.replace(/\/\*[\s\S]*?\*\//g,'').replace(/--ep-s\d:#[0-9a-f]{6}/g,'').replace(/\.ep-photo[^{]*\{[^}]*\}/g,'').replace(/::backdrop\{[^}]*\}/g,'')),'dossiê só com cor do tema');
const tab=R.html([{title:'T',text:'',headers:['Avaliação e variável','Tratamento','Rep.','Valor'],rows:[['AV 1','T1',1,'1,5'],['AV 2','T1',1,'20'],['AV 1','T2',1,'—']]}]);
ok((tab.match(/class="grupo"/g)||[]).length===2&&tab.indexOf('T2')<tab.indexOf('AV 2'),'relatório: a avaliação vira linha de grupo, com todas as suas linhas juntas');
ok((tab.match(/<td/g)||[]).length===9&&/<td class="num">1,5</.test(tab)&&!/<th class="num">Rep/.test(tab),'nenhuma linha some, e só número de medida vai para a direita');
ok(/beforeprint/.test(epj),'imprimir o dossiê abre as dobras');

/* ------------------------------------------------ 9. defeitos vistos pelos testadores */
const nav=vis.match(/\.ec-navigation\{position:sticky[^}]*\}/)[0],navB=vis.match(/\.ec-navigation button\{position:relative[^}]*\}/)[0];
ok(/padding:22px 12px 0/.test(nav)&&/gap:3px/.test(nav)&&/height:40px/.test(navB)&&/padding:0 12px/.test(navB),'a barra de dentro das telas tem as medidas da barra do mapa');
ok(/\.ec-navigation button\[aria-current\]\{background:var\(--campo-sol\);color:var\(--campo-sol-tinta\)\}/.test(vis)&&!/#096441|#ffd332/.test(vis),'item escolhido: o mesmo amarelo com letra escura em toda tela');
ok(/\.con-acoes \.con-mais\{[^}]*padding:0!important/.test(vis),'"Abrir" e "Finalizar" não esticam por causa do ⋯');
ok(/\.av-auto-box\{display:grid;grid-template-columns:minmax\(0,1fr\)/.test(vis),'modo automático não passa da largura do celular');
const avi=ler('pwa-update.js');
ok(/panel\.style\.top=pedido\?[^;]*:'auto'/.test(avi)&&/panel\.style\.bottom=pedido\?'auto':/.test(avi),'aviso de versão que aparece sozinho não cobre Buscar nem o local');

/* ------------------------------------------------ 10. ajustes vistos na conferência em tela */
ok(!/#sdPnl\{/.test(ler('theme-2026.css')),'as medidas da ficha do estudo moram num lugar só');
const fol=vis.match(/#sdPnl\{padding:0 (\d+)px/)[1], cab=vis.match(/@media[^{]*\{[^@]*#sdPnl \.sd-header\{margin:0 -(\d+)px/);
ok(cab&&fol===cab[1],'celular: o cabeçalho da ficha não passa da folga lateral (sem rolagem de lado)');
const jp=ler('modulos/janela-protocolo.js');
ok(!/#[0-9a-f]{6}['"]/i.test(jp.slice(jp.indexOf('function janelaConfereHtml'),jp.indexOf('var _janelaCtx')))&&/\.jan-conf\.aviso\{[^}]*var\(--ag-warn-bg\)/.test(vis),'quadro "Fora da janela do protocolo" usa as cores do tema');
ok(/body:has\(:is\(\.today-overlay\.open,\.con-overlay:not\(\[hidden\]\)\)\) \.top-bar::before\{/.test(vis),'celular: sem faixa do mapa atrás da barra de baixo');
ok(/\.pc-arrow\{[^}]*stroke-width:1\.6;stroke-opacity:\.6/.test(croq),'as setas do percurso não escondem o nome da parcela');
{ /* nome do laboratório cortado na borda do mapa: vira para a esquerda */
  const el=(l,r,filhos,ext)=>{const s=new Set();return Object.assign({classList:{add:c=>s.add(c),remove:(...c)=>c.forEach(x=>s.delete(x)),contains:c=>s.has(c)},querySelector:q=>(filhos||{})[q]||null,getBoundingClientRect:()=>({left:l,top:105,right:r,bottom:123,width:r-l})},ext);};
  const roda=(x,larg)=>{ let p; const t={querySelector:()=>null,getBoundingClientRect:()=>p.classList.contains('lab-pin-esq')?{left:x-larg-6,right:x-6,top:105,bottom:123}:{left:x+33,right:x+33+larg,top:105,bottom:123}};
    p=el(x,x,{'.lab-pin-b':el(x,x+28),'.lab-pin-t':t},{closest:()=>el(0,390)});
    const c=vm.createContext({document:{querySelectorAll:q=>/q-label/.test(q)?[]:[p]},parseInt}); vm.runInContext(pega('_labRotulosDesempatar')+';_labRotulosDesempatar()',c); return p.classList; };
  ok(!roda(100,150).contains('lab-pin-esq'),'nome que cabe fica à direita');
  ok(roda(260,150).contains('lab-pin-esq'),'nome cortado na borda vai para a esquerda');
  const nao=roda(200,300); ok(!nao.contains('lab-pin-esq')&&!nao.contains('lab-pin-oculto'),'sem lugar inteiro de nenhum lado, continua à direita e à vista');
}
ok(vis.lastIndexOf('#estudosCampo .ec-navigation button{flex:1;flex-direction:column')>vis.indexOf('.ec-navigation button{position:relative')&&!/#estudosCampo nav button\{/.test(vis),'celular: a barra dentro de Estudos põe o texto dentro do botão (mesma força da regra do computador)');
ok(!/ag-so-celular/.test(vis+ler('ui-campo.js')),'Menu: Clima fica no mesmo grupo das outras linhas');
{ /* cadastro: um botão cheio por etapa */
  const cad=ler('modulos/cadastro-tela.js');
  ok(/html body #sePnl \.se-add-trat\{[^}]*background:var\(--surface\)!important;color:var\(--campo-icone\)!important/.test(vis),'cadastro: acrescentar item, tratamento e escada ficam no contorno');
  ok(/#sePnl\{--gp-green-deep:var\(--acao-bg\)\}/.test(vis),'cadastro: "Abrir .xls/.xlsx" usa o verde de ação, não o preto');
  ok(/#sePnl \.se-banco\{[^}]*height:44px!important/.test(vis)&&/class="btn-sm se-banco"/.test(cad),'cadastro: o botão do banco de itens tem 44 px de toque');
}

ok(/:where\(html:not\(\.light\)\) \.btn-sm\{[^}]*background:var\(--surface-3\)!important;color:var\(--text\)!important/.test(vis),'tema escuro: botão pequeno não fica branco');
ok(/#sePnl \.se-codigo-input::placeholder\{color:var\(--gp-text-3\)!important/.test(vis),'cadastro: o código sugerido não parece já preenchido');
ok(/:is\(\.search-count,\.search-empty\)\{[^}]*background:var\(--surface\);color:var\(--text\)/.test(vis),'Buscar: a contagem tem fundo próprio sobre o mapa');

{ /* Buscar: traço, barra e espaço valem o mesmo; quadra repetida diz o local */
  const b=ler('modulos/hoje-busca.js'), el={innerHTML:''};
  const c=vm.createContext({document:{getElementById:()=>el},normStr:s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),esc:String,_jsArg:String,_cortaPalavra:String,isoToBR:String,
    LOCAIS:{l1:{nome:'Sítio 1'},l2:{nome:'Sítio 2'}},QLOCAL:{q1:'l1',q2:'l2'},quadraNome:()=>'A1',getCulturas:()=>[],isQuadraLab:()=>false,normalizeStudy:s=>s,
    data:{q1:{estudos:[{id:'s1',codigo:'TESTE-USUARIO-1'}]},q2:{estudos:[]}}});
  vm.runInContext(b.slice(b.indexOf('function renderSearchResults('),b.indexOf('function jumpToQuadra(')),c);
  c.renderSearchResults('usuário 1'); ok(/TESTE-USUARIO-1/.test(el.innerHTML),'Buscar: "usuário 1" acha TESTE-USUARIO-1');
  c.renderSearchResults('A1'); ok(/Sítio 1/.test(el.innerHTML)&&/Sítio 2/.test(el.innerHTML),'Buscar: a quadra diz o local');
}

console.log('Visual consolidado: contraste nos dois temas, rótulo que cabe na quadra, legenda, tela limpa e uma regra por peça ('+n+' verificações) OK.');
