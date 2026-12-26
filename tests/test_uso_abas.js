/* Uso no navegador (rodada 8): abas de baixo, menu e o voltar.
 *  - o voltar do Android fechava nada e SAÍA do app com a Agenda aberta e com as
 *    janelas criadas na hora (formulário curto, calculadora, cópias, foto…);
 *  - fechar com o mesmo ✕ redondo na Agenda e no Menu;
 *  - × dos lembretes da Agenda com toque de 44 px;
 *  - cartões de Resultados sem a faixa clara no tema escuro.
 * Rodar: node tests/test_uso_abas.js */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;console.log('  ok    '+m);};
const voltar=fs.readFileSync('voltar.js','utf8'),app=require('./_fonte_app.cjs')(),
  css=fs.readFileSync('styles.css','utf8'),ui=fs.readFileSync('ui-campo.css','utf8'),integ=fs.readFileSync('integracoes.css','utf8');

/* rodando o voltar num DOM mínimo */
function mundo(abertos){
  const els={},ouv={};let saiu=0;const cliques=[];
  for(const [id,o] of Object.entries(abertos)) els[id]=Object.assign({hidden:false,style:{display:o.display||'block'},classList:{contains:c=>(o.classes||[]).includes(c)},
    querySelectorAll:()=>(o.botoes||[]).map(t=>({textContent:t,getAttribute:()=>null,click:()=>cliques.push(id+':'+t)})),parentNode:{removeChild:()=>cliques.push(id+':removido')}},o);
  const w={history:{state:null,pushState(){},back(){saiu++;}},addEventListener:(t,f)=>{ouv[t]=f;},getComputedStyle:e=>({display:e.style.display,visibility:'visible'}),confirm:()=>true,
    toggleAgenda(){cliques.push('toggleAgenda');}};
  const d={getElementById:id=>els[id]||null,addEventListener(){},removeEventListener(){}};
  vm.runInNewContext(voltar,{window:w,document:d});
  return {voltar(){ouv.popstate();},saiu:()=>saiu,cliques,topo:()=>w.AgractaVoltar.folhaDoTopo()};
}
let m=mundo({agendaPanel:{classes:['open']}});
m.voltar();
ok(m.saiu()===0&&m.cliques.includes('toggleAgenda'),'Agenda aberta: voltar fecha a Agenda e não sai do app');
m=mundo({calcOvl:{botoes:['Calcular','✕']}});
m.voltar();
ok(m.saiu()===0&&m.cliques.includes('calcOvl:✕'),'janela criada na hora: voltar toca no ✕ dela');
m=mundo({agFormOvl:{botoes:['Salvar','Cancelar']}});
m.voltar();
ok(m.cliques.includes('agFormOvl:Cancelar'),'formulário curto: voltar toca em Cancelar');
m=mundo({photoFullOvl:{botoes:[]}});
m.voltar();
ok(m.cliques.includes('photoFullOvl:removido'),'sem botão de fechar: a janela sai da tela');
m=mundo({agFormOvl:{botoes:['Cancelar']},eOvl:{classes:['open']}});
ok(m.topo()==='agFormOvl','a janela criada na hora fica por cima das folhas');
m=mundo({});m.voltar();
ok(m.saiu()===1,'nada aberto: voltar sai como antes');

ok(/class="panel-x-tr" onclick="closeToday\(\)" aria-label="Fechar a agenda" title="Fechar">✕</.test(app),'Agenda fecha com o ✕');
ok(/\.ag-close\{width:30px!important;height:30px!important[^}]*border-radius:50%/.test(css)&&/\.ag-close::before\{content:'';position:absolute;inset:-7px/.test(css),'✕ redondo da Agenda, com toque de 44 px');
ok(/\.ag-x\{[^}]*width:38px;height:38px/.test(require('fs').readFileSync(__dirname+'/../agracta-visual.css','utf8')),'× dos lembretes de 38 px');
ok(/:is\([^)]*\.ag-x,[^)]*\)::before\{content:"";position:absolute;inset:-3px\}/.test(require('fs').readFileSync(__dirname+'/../agracta-visual.css','utf8')),'e com toque de 44 px');
ok(/\.ag-dw-x\{[^}]*width:36px;height:36px;[^}]*border-radius:50%[^}]*\}\s*(?:[^}]*\}\s*)??\.ag-dw-x::before\{content:"";position:absolute;inset:-5px\}/.test(require('fs').readFileSync(__dirname+'/../agracta-visual.css','utf8')),'Menu com o mesmo ✕ redondo');
ok(/html:not\(\.light\) \.con-overlay \.con-cartao-faixa\{background:hsl\(var\(--tom\) 26% 17%\)/.test(integ),'Resultados: faixa da cultura escura no tema escuro');
ok(/html:not\(\.light\) \.con-overlay \.con-selo\.em-execucao/.test(integ),'e os selos também');
console.log('\nuso (abas e voltar): '+n+' verificações OK.');
