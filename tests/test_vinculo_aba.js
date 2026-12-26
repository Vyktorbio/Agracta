/* 5.8.0: conta ligada ao cadastro, nome de assinatura por pessoa e uma aba por vez.
 * A parte do banco roda no emulador (tests/vinculo-rules.cjs); aqui, o lado do app.
 * Rodar: node tests/test_vinculo_aba.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }
const ler = f => fs.readFileSync(f, 'utf8');

/* ---- Nome dos outros vem sempre da nuvem (técnico) ---- */
{
  const src = ler('modulos/sync-mescla.js');
  const i = src.indexOf("    if(qid === '__config'){"), j = src.indexOf('      out.data[qid] = cfg;', i);
  const trecho = src.slice(i, j);
  ok(/if\(!ehAdmin\)\{/.test(trecho), 'fora do administrador, o nome dos outros é o da nuvem');
  ok(/k!==_eu && !\(k in cn\)/.test(trecho), 'não cria nome de outra pessoa que a nuvem não tem');
}

/* ---- Vínculo no app ---- */
{
  const fb = ler('firebase-sync.js');
  ok(/if\(!m\.uid&&user\.uid\)\{/.test(fb) && /uidEm:window\.firebase\.firestore\.FieldValue\.serverTimestamp\(\)/.test(fb), 'a primeira entrada grava o próprio vínculo');
  ok(/uid: \(created && uidNovo\) \? uidNovo : FV\.delete\(\)/.test(fb), 'criar acesso liga o login novo ou solta o antigo');
  ok(/if\(!d\|\|!d\.exists\) dados\.semLogin=true;/.test(fb), '"só registrar" marca o cadastro como sem login');
  ok(/membro\.uid && meuUid && membro\.uid !== meuUid/.test(ler('acesso-horario.js')), 'a tela de login explica o cadastro ligado a outra conta');
  ok(/if\(cad && \(cad\.uid \|\| cad\.semLogin !== true\)\) return finishAccount\(false\);/.test(fb), 'cadastro sem login: liberar um login que já existia pede confirmação');
  {
    const h = ler('acesso-horario.js'), i = h.indexOf('  window.agAcessoMotivo = function'), corpo = h.slice(i, h.indexOf('\n  };', i) + 5);
    const w = { _authUser: { uid: 'u1', email_verified: false } }, cx = { window: w, ADMINS: {}, Object, String, normalizar: j => j, dentro: () => true };
    vm.createContext(cx); vm.runInContext(corpo, cx);
    ok(/feito sem login/.test(w.agAcessoMotivo('a@b.c', { active: true, semLogin: true })), 'a tela explica o cadastro sem login');
    ok(!w.agAcessoMotivo('a@b.c', { active: true, semLogin: true, uid: 'u1' }) && !w.agAcessoMotivo('a@b.c', { active: true }), 'quem está ligado, ou é cadastro antigo, não vê o aviso');
  }
  const regras = ler('firestore.rules');
  ok(/function vinculoOk\(\)/.test(regras) && /&& vinculoOk\(\)/.test(regras), 'regra: só a conta ligada passa');
  ok(/function nomesSoDaSessao\(\)/.test(regras), 'regra: nome de assinatura por pessoa');
  ok(/registro\.matches\('\.\*~\.\*'\) \|\| !trilhaObrigatoria/.test(regras), 'regra: histórico avulso fora das coleções com trilha');
  ok(/vinculo-rules\.cjs/.test(ler('package.json')), 'o teste do emulador entra no test:regras');
}

/* ---- Painel Admin: cadastro ativo sem login vinculado ---- */
{
  const h = ler('acesso-horario.js');
  ok(/semLogin:!m\.uid/.test(h), 'a lista lê se o cadastro tem conta ligada');
  const i = h.indexOf('  var _renderOrig = window._renderPerfisList;'), corpo = h.slice(i, h.indexOf('\n  };', i) + 5);
  const linha = () => ({ f: [], appendChild(x) { this.f.push(x); } });
  const box = { children: [linha(), linha(), linha(), linha()] };
  const w = {}, cx = { window: w, DIAS: [], hhmm: String, normalizar: () => ({ on: false, dias: [] }), String,
    document: { getElementById: () => box, createElement: () => ({ style: {} }) } };
  vm.createContext(cx); vm.runInContext(corpo, cx);
  w._renderPerfisList([{ papel: 'admin', active: true, semLogin: true }, { active: true, semLogin: true }, { active: true, semLogin: false }, { active: false, semLogin: true }], {});
  const tem = box.children.map(l => l.f.some(x => /Sem login vinculado/.test(x.textContent || '')));
  ok(JSON.stringify(tem) === '[false,true,false,false]', 'o aviso sai só no cadastro ativo sem login vinculado');
}

/* ---- Uma aba por vez ---- */
{
  const src = ler('uma-aba.js');
  const travas = [];
  let canal = null;
  const store = {};
  function Storage() {}
  Storage.prototype.setItem = function (k, v) { store[k] = String(v); };
  Storage.prototype.removeItem = function (k) { delete store[k]; };
  const ls = new Storage();
  const w = {
    Storage, localStorage: ls,
    navigator: { locks: { request(nome, a, b) { const opc = typeof a === 'function' ? {} : a, cb = typeof a === 'function' ? a : b;
      travas.push({ nome, opc, cb }); return Promise.resolve(cb(opc.ifAvailable ? null : {})); } } },
    location: { reload() {} }
  };
  const d = { body: { appendChild() {} }, documentElement: {}, getElementById() { return null; },
    createElement() { return { style: {}, setAttribute() {} }; }, addEventListener() {} };
  const ctx = { window: w, document: d, BroadcastChannel: function () { canal = this; }, Promise, setTimeout };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  ok(travas.length === 1 && travas[0].opc.ifAvailable === true, 'pede a trava sem esperar');
  return Promise.resolve().then(() => {
    ok(w._agAbaInativa === true, 'sem a trava, a aba fica inativa');
    ls.setItem('iracema-v7', 'velho');
    ok(!('iracema-v7' in store), 'a aba inativa não grava o estado no aparelho');
    ok(/if\(window\._agAbaInativa\)return Promise\.resolve\(false\);/.test(ler('firebase-sync.js')), 'nem o cofre offline, nem a nuvem');
    ok(/uma-aba\.js\?v=/.test(ler('index.html')) && /uma-aba\.js\?v=/.test(ler('sw.js')), 'carregado no app e guardado para offline');
    console.log('Conta ligada, nomes por pessoa e uma aba por vez: ' + n + ' verificações ok.');
  });
}
