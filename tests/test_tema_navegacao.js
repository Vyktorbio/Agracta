/* A navegação acompanha o tema.
 *
 * A gaveta era preta nos DOIS temas: no modo dia ela chegava como um bloco
 * preto do lado direito. Depois ganhou um bloco escuro e outro claro, com as
 * cores repetidas à mão nos dois, e cada tela nova tinha de lembrar dos dois.
 *
 * Desde a 6.1.0 ela não tem cor própria: superfície, texto e linha saem dos
 * tokens do tema. O que este teste guarda: (1) menus e gavetas usam os tokens;
 * (2) nenhuma folha volta a pintá-los com cor escrita à mão; (3) os tokens do
 * dia são claros e os da noite, escuros.
 *
 * Rodar: node tests/test_tema_navegacao.js
 */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs');
const css=fs.readFileSync('interface-neutra.css','utf8'), visual=fs.readFileSync('agracta-visual.css','utf8');
const corpo=(t,sel)=>{ const i=t.indexOf(sel+'{'); assert.ok(i>=0,'falta a regra '+sel); return t.slice(i+sel.length+1,t.indexOf('}',i)); };

/* 1. a navegação veste os tokens */
const nav=corpo(css,'html :is(.main-menu,.loc-menu,.ag-drawer)');
assert.match(nav,/background:var\(--gp-bg\)!important/,'fundo da gaveta é o fundo do tema');
assert.match(nav,/color:var\(--gp-text\)!important/,'texto da gaveta é o texto do tema');
assert.match(corpo(visual,'.ag-row'),/background:var\(--gp-s1\);color:var\(--gp-text\)/,'linha da gaveta também');
assert.match(corpo(visual,'.ag-row.on'),/background:var\(--campo-suave\)/,'e a linha ligada, que é o estado que mais se olha');

/* 2. nenhuma folha pinta a gaveta com cor escrita à mão */
for(const f of fs.readdirSync('.').filter(f=>f.endsWith('.css'))){
  const t=fs.readFileSync(f,'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
  for(const m of t.matchAll(/([^{}]*\.ag-(?:drawer|row|dw-head|dw-body)(?![\w-])[^{}]*)\{([^{}]*)\}/g)){
    if(/::after|ec-navigation/.test(m[1])) continue;   /* a bolinha branca do interruptor e o trilho do computador, iguais nos dois temas */
    assert.ok(!/background(?:-color)?:\s*(?:#|rgb)/.test(m[2]),f+': '+m[1].trim().slice(0,90)+' tem fundo fixo; no outro tema a gaveta sai errada');
  }
}

/* 3. o dia é claro e a noite é escura */
const luz=hex=>{ let n=hex.slice(1); if(n.length===3) n=[...n].map(c=>c+c).join('');
  const v=[0,2,4].map(i=>parseInt(n.slice(i,i+2),16)/255); return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2]; };
const cor=(b,k)=>{ const m=b.match(new RegExp(k+':(#[0-9a-f]{3,6})','i')); assert.ok(m,'falta '+k); return luz(m[1]); };
const dia=corpo(css,':root,html.light,html.ag-depth-light'), noite=corpo(css,'html:not(.light):has(#authGate)');
assert.ok(cor(dia,'--bg')>.85&&cor(dia,'--surface')>.85&&cor(dia,'--text')<.2,'tema dia: superfície clara, texto escuro');
assert.ok(cor(noite,'--bg')<.2&&cor(noite,'--surface')<.2&&cor(noite,'--text')>.85,'tema noite: superfície escura, texto claro');
assert.match(dia,/--gp-bg:var\(--bg\)/,'os nomes --gp-* seguem os mesmos valores');

/* 4. o véu só apaga um pouco o que está atrás */
const alfa=Number((corpo(css,'html .ag-drawer-bg').match(/rgba\([^)]*?,\s*([\d.]+)\)/)||[])[1]);
assert.ok(alfa>0&&alfa<.4,'véu translúcido (alfa '+alfa+')');

/* 5. a coluna da mesa saiu do app, e da folha também */
assert.ok(!/\.ag-mesa/.test(css+visual),'nenhuma regra de tema aponta para a coluna removida');

/* 6. publicação */
const html=fs.readFileSync('index.html','utf8'), sw=fs.readFileSync('sw.js','utf8');
const pedido=(html.match(/interface-neutra\.css\?v=\d+/)||[])[0];
assert.ok(pedido,'o index.html precisa pedir a folha');
assert.ok(sw.includes(pedido),'o sw.js precisa pré-carregar exatamente "'+pedido+'"');
console.log('Tema da navegação: gaveta e menus vestem os tokens do tema, claros no dia e escuros na noite OK.');
