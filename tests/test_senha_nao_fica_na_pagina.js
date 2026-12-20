/* O CAMPO DE SENHA NÃO FICA NA PÁGINA DEPOIS DE USADO.
 *
 * O portão de login e a caixa de confirmação com senha só sumiam da vista
 * (classe 'on' tirada, display:none). O <input type=password> continuava no
 * DOM com o que foi digitado, ou com o que o gerenciador de senhas do
 * navegador preencheu sozinho (autocomplete=current-password), durante todo o
 * uso do app. Qualquer leitura da página (extensão, ferramenta de teste,
 * leitor de tela, um script injetado) levava a senha junto, e o navegador de
 * testes passou a esconder todas as páginas do Agracta por isso (20/12).
 *
 * O QUE ESTE TESTE PROTEGE
 *  1. Depois do hideAuthGate não sobra campo de senha nem valor dele; o
 *     #authGate continua na página (o CSS usa :has(#authGate)).
 *  2. Mostrar de novo monta o formulário inteiro, vazio.
 *  3. A caixa de senha da exclusão/assinatura sai inteira ao fechar, tanto no
 *     Cancelar quanto depois de confirmar.
 *  4. Nenhum campo de senha visível ou escondido fica na página depois disso.
 *
 * Rodar: node tests/test_senha_nao_fica_na_pagina.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');

const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { runScripts: 'outside-only' });
const w = dom.window;
w.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
w.cloudInit = () => true;
w._authUser = { email: 'teste@exemplo.com' };
w.AgractaFirebase = { status: () => ({ user: { email: 'teste@exemplo.com' } }) };
w.alert = () => { throw new Error('não devia alertar'); };
w.eval(fs.readFileSync(path.join(__dirname, '..', 'modulos', 'login-acesso.js'), 'utf8'));
w._authUser = { email: 'teste@exemplo.com' }; // o módulo declara var _authUser=null
const d = w.document;
const senhas = () => d.querySelectorAll('input[type=password]');

/* 1 e 2: portão de login */
w.showAuthGate();
const gate = d.getElementById('authGate');
assert.ok(gate.classList.contains('on'), 'o portão aparece');
assert.ok(d.getElementById('authPass'), 'o campo de senha existe enquanto o portão aparece');
d.getElementById('authEmail').value = 'teste@exemplo.com';
d.getElementById('authPass').value = 'segredo-preenchido';
w.hideAuthGate();
assert.ok(d.getElementById('authGate'), 'o #authGate continua na página');
assert.ok(!gate.classList.contains('on'), 'o portão some');
assert.equal(senhas().length, 0, 'nenhum campo de senha depois de esconder o portão');
assert.ok(!d.body.innerHTML.includes('segredo-preenchido'), 'o valor não fica em lugar nenhum');
assert.equal(d.getElementById('authEmail'), null, 'o formulário inteiro sai');

w.showAuthGate();
assert.ok(d.getElementById('authPass') && d.getElementById('authBtn'), 'mostrar de novo remonta o formulário');
assert.equal(d.getElementById('authPass').value, '', 'remontado vazio');
w.authErr('mensagem'); w.authBusy(true); w.hideAuthGate();
w.authErr('depois de esconder'); w.authBusy(false); // não quebra sem o formulário
assert.equal(senhas().length, 0);

/* 3: caixa de senha (exclusão, assinatura com senha) */
let chamou = 0;
w.requireDeletePassword('Excluir o estudo X', () => { chamou++; }, { title: 'Confirmar' });
assert.ok(d.getElementById('deletePwdInput'), 'a caixa pede a senha');
d.getElementById('deletePwdInput').value = 'outro-segredo';
w.deletePasswordClose();
assert.equal(senhas().length, 0, 'Cancelar tira o campo de senha da página');
assert.ok(!d.body.innerHTML.includes('outro-segredo'));
assert.equal(chamou, 0);

w.requireDeletePassword('Excluir o estudo Y', () => { chamou++; }, {});
assert.equal(d.getElementById('deletePwdInput').value, '', 'reaberta, vem vazia');
assert.equal(d.getElementById('deletePwdModal').style.display, 'flex');
/* Confirmar: o firebase-sync lê o campo, confere e chama deletePasswordClose
   antes do callback (firebase-sync.js, deletePasswordConfirm). */
d.getElementById('deletePwdInput').value = 'mais-um';
const cb = w._deletePwdCb; w.deletePasswordClose(); cb();
assert.equal(chamou, 1);
assert.equal(senhas().length, 0, 'depois de confirmar não sobra campo de senha');

/* 4: o firebase-sync confirma lendo o campo antes de fechar */
const fsync = fs.readFileSync(path.join(__dirname, '..', 'firebase-sync.js'), 'utf8');
const i = fsync.indexOf('window.deletePasswordConfirm=function');
assert.ok(i > 0);
const corpo = fsync.slice(i, fsync.indexOf('};', i));
assert.ok(corpo.indexOf("getElementById('deletePwdInput')") < corpo.indexOf('deletePasswordClose()'),
  'a senha é lida antes de a caixa ser apagada');

console.log('ok: senha não fica na página');
