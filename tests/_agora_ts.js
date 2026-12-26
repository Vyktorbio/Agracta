/* Os testes que recortam funções do app.js precisam também do _agoraTS (a hora
   do carimbo de mescla, corrigida pelo relógio do servidor). Recorta a função
   de verdade — não um substituto — e a instala no contexto do teste. */
'use strict';
const fs = require('fs'), path = require('path');
const src = require('./_fonte_app.cjs')();
const m = /function _agoraTS\(ant\)\{[\s\S]*?\n\}/.exec(src);
if (!m) throw new Error('não achei _agoraTS no app.js');
module.exports = function instala(vm, ctx) { vm.runInContext(m[0], ctx); return ctx; };
