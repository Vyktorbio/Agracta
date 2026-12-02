/* O Painel Admin abre só para a conta do administrador (auditoria 01/12/2026, A2).
 *
 * Antes havia uma senha de painel cujo hash SHA-256, sem sal, estava fixo neste
 * repositório público e era aceito sempre — mesmo depois de trocar a senha. As
 * senhas antigas apareciam em texto, o hash sincronizava para toda a equipe, o
 * campo aceitava colar o próprio hash e destravar regravava o adminEmail
 * sincronizado. Este teste impede que qualquer peça disso volte e confere o
 * comportamento do openAdminPanel com e sem a conta do administrador.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const app = fs.readFileSync('app.js', 'utf8');
let n = 0;
function ok(cond, msg) { assert.ok(cond, msg); n++; }

/* 1. Nada da senha antiga sobrevive no código publicado. */
for (const proibido of [
  '21ecaab54a2b091391b1fb10eaf969fabbee7cdad3724f3371ae4dc72b4dad0f',
  'mPskeYv', 'mPsk3Yv', 'admin123',
  'confirmAdminAuth', 'saveAdminSettings', 'adminAuthPass', 'id="admPass"',
  'function sha256(',
]) {
  ok(!app.includes(proibido), 'app.js ainda contém: ' + proibido);
}
ok(!/adminPassword\s*=/.test(app), 'app.js não pode voltar a gravar adminPassword');
ok(!/_adminUnlocked\)\s*isAdmin\s*=\s*true/.test(app), 'painel destravado não pode virar prioridade de admin na mescla');
ok(!/cq\s*&&\s*cq\.adminEmail/.test(app), 'o adminEmail da nuvem não pode decidir quem é admin na mescla');
ok(!/destrave o Painel com a senha/i.test(app), 'mensagens não podem mais falar em senha do painel');

/* 2. openAdminPanel: abre só para o administrador, sem pedir senha. */
function trecho(ini, fim) {
  const i = app.indexOf(ini), j = app.indexOf(fim, i);
  assert.ok(i >= 0 && j > i, 'não achei o trecho ' + ini);
  return app.slice(i, j);
}
const codigo =
  trecho('function ensureConfig(){', 'function load(){') + '\n' +
  trecho('function isAdmin(){', 'function toggleMainMenu(){') + '\n' +
  trecho('function openAdminPanel(){', 'function showAdminDashboard(){');

function contexto(email) {
  const c = {
    alertas: [], aberto: 0, data: { __config: { adminPassword: 'legado', adminEmail: 'tecnico@example.test' } },
    _authUser: email == null ? null : { email },
  };
  c.window = c;
  c.alert = (m) => c.alertas.push(String(m));
  c.showAdminDashboard = () => { c.aberto++; };
  vm.createContext(c);
  vm.runInContext(codigo, c);
  return c;
}

let c = contexto('machadovictorchaves@gmail.com');
c.openAdminPanel();
ok(c.aberto === 1, 'o administrador logado abre o painel direto');
ok(c.alertas.length === 0, 'sem pedir senha nem mostrar recusa');
ok(c._adminUnlocked === true, 'e a sessão fica marcada como admin');
ok(!('adminPassword' in c.data.__config), 'a senha legada é apagada dos dados');
ok(c.data.__config.adminEmail === 'machadovictorchaves@gmail.com', 'o adminEmail volta para o fixo');

c = contexto('tecnico@example.test');
c.openAdminPanel();
ok(c.aberto === 0, 'técnico não abre o painel');
ok(c._adminUnlocked !== true, 'nem destrava a sessão');
ok(c.alertas.length === 1 && c.alertas[0].includes('tecnico@example.test'), 'e é avisado com a conta em que entrou');

c = contexto(null);
c.openAdminPanel();
ok(c.aberto === 0 && c.alertas.length === 1, 'sem login, o painel não abre e há aviso');

console.log('Painel Admin sem senha: ' + n + ' verificações OK.');
