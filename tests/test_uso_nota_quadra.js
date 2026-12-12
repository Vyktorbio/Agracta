/* Uso no navegador (rodada 7): nota de campo, quadra e editor de avaliação.
 *  - criar e editar a nota usam o MESMO formulário, com a foto (trocar/remover);
 *  - o aviso do modo observação não cobre o formulário;
 *  - voltar com a nota sem mudanças fecha sem perguntar; com o GPS gravando o
 *    contorno, pergunta antes de parar;
 *  - editar quadra com o desenho da nota (✕, rótulos em letra normal) e o cartão
 *    da cultura sem o fundo branco do tema claro;
 *  - editor: sem o tracinho que parecia "_" e a hora da leitura cabe na tela.
 * Rodar: node tests/test_uso_nota_quadra.js */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;console.log('  ok    '+m);};
const app=fs.readFileSync('app.js','utf8'),voltar=fs.readFileSync('voltar.js','utf8'),
  css=fs.readFileSync('styles.css','utf8'),tema=fs.readFileSync('theme-2026.css','utf8');
function pega(nome){const i=app.indexOf('function '+nome+'(');assert(i>=0,nome);let j=i,d=0,v=false;
  for(;j<app.length;j++){if(app[j]==='{'){d++;v=true;}else if(app[j]==='}'){d--;if(v&&!d){j++;break;}}}return app.slice(i,j);}

const abrir=pega('openNoteModal'),editar=pega('editarNota'),salvarEd=pega('_salvarNotaEditada');
ok(/function openNoteModal\(lat, lng, noteId\)/.test(abrir)&&/Editar nota de campo/.test(abrir),'o formulário da nota abre para criar e para editar');
ok(/openNoteModal\(n\.lat, n\.lng, n\.id\)/.test(editar)&&!/_formulario\(/.test(editar),'editar usa o mesmo formulário (não o cartão genérico)');
ok(/Foto atual · escolha outra para trocar/.test(abrir),'a foto atual aparece na edição');
ok(/delete n\.fotoLocal/.test(salvarEd)&&/st\.apagar\(n\.id\)/.test(salvarEd),'remover a foto na edição apaga a foto do aparelho');
ok(/_fotoNotaGuardar\(n, foto\)/.test(salvarEd),'trocar a foto na edição guarda a nova');
ok(/scoutingBanner'\); if\(_sb\) _sb\.style\.display='none'/.test(abrir),'o aviso "toque no mapa" some com o formulário aberto');
ok(/scoutingModeActive\) _sb\.style\.display=''/.test(pega('closeNoteModal')),'e volta ao fechar, se o modo continuar');
ok(/typeof w\.notaMudou==='function'\)return w\.notaMudou\(\)/.test(voltar),'voltar pergunta só se a nota mudou');
ok(/m\.gpsWatch&&m\.pts&&m\.pts\.length&&typeof w\.confirm==='function'/.test(voltar),'voltar com o GPS gravando o contorno pergunta antes de parar');

const ed=pega('openE');
ok(/panel-x-tr" onclick="closeEdit\(\)"/.test(ed),'editar quadra tem o ✕');
ok(!/EDITAR QUADRA|NOME DA QUADRA|>SALVAR<|>CANCELAR<|EXCLUIR QUADRA/.test(ed)&&/Editar quadra/.test(ed),'rótulos e botões da quadra em letra normal');
ok(/\.e-cult-row\{background:var\(--gp-s2/.test(css)&&/html\.light \.e-cult-row\{background:#f6f8f7\}/.test(css),'cartão da cultura: fundo branco só no tema claro');
ok(/\.se-section-title::before,\.se-section-title::after\{content:none!important\}/.test(tema),'editor sem o tracinho antes do título da seção');
ok(/se-field" style="min-width:170px"><label>Hora/.test(app),'hora da leitura com largura própria (o "agora" não sai da tela)');

console.log('\nuso (nota, quadra, editor): '+n+' verificações OK.');
