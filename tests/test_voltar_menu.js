/* VOLTAR COM O MENU ABERTO FECHA SÓ O MENU
 *
 * O Menu não estava na lista do voltar: com ele aberto, o voltar do Android
 * fechava a tela de trás ou saía do app. Clima, Equipamentos e Gestão do
 * trabalho também faltavam.
 *
 * Rodar: node tests/test_voltar_menu.js
 */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),{JSDOM}=require('jsdom');
const ler=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const dom=new JSDOM('<!doctype html><body><div id="estudosCampo" class="open"></div><aside id="agMenuDrawer" class="on"></aside>'+
  '<section id="climaPaginaOvl" hidden></section><div id="equipOvl" style="display:none"><button aria-label="Fechar">×</button></div></body>',{url:'https://x.test/',runScripts:'outside-only'});
const w=dom.window,d=w.document,feito=[];
w.agMenu=v=>{feito.push('menu');d.getElementById('agMenuDrawer').classList.toggle('on',v);};
w.fecharEstudosCampo=()=>{feito.push('estudos');d.getElementById('estudosCampo').classList.remove('open');};
w.fecharClimaPagina=()=>{feito.push('clima');d.getElementById('climaPaginaOvl').hidden=true;};
d.querySelector('#equipOvl button').onclick=()=>{feito.push('equipamentos');d.getElementById('equipOvl').style.display='none';};
w.eval(ler('voltar.js'));
const volta=()=>w.dispatchEvent(new w.PopStateEvent('popstate'));
volta();assert.deepEqual(feito,['menu'],'primeiro toque: só o Menu');
volta();assert.deepEqual(feito,['menu','estudos'],'segundo toque: a tela de trás');
d.getElementById('climaPaginaOvl').hidden=false;volta();assert.equal(feito.at(-1),'clima','a página do clima fecha pelo voltar');
d.getElementById('agMenuDrawer').classList.add('on');d.getElementById('equipOvl').style.display='block';
assert.equal(w.AgractaVoltar.folhaDoTopo(),'equipOvl','janela aberta por cima do Menu vem antes dele');
volta();assert.equal(feito.at(-1),'equipamentos','e fecha sozinha');assert.ok(d.getElementById('agMenuDrawer').classList.contains('on'),'sem levar o Menu');
assert.match(ler('ui-campo.js'),/!topo \|\| topo === 'agMenuDrawer'/,'Esc segue a mesma ordem');
console.log('Voltar com o Menu aberto: uma tela de cada vez OK.');
