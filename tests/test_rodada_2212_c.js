/* Rodada de confirmação de 22/12 (terceiro lote, 5.9.3 · agente 1.2.7).
 * Rodar: node tests/test_rodada_2212_c.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let ok = 0, falha = 0;
function check(c, m) { if (c) { ok++; console.log('  ok    ' + m); } else { falha++; console.log('  FALHA ' + m); } }
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
function fn(src, nome) {
  const i = src.indexOf('function ' + nome + '(');
  if (i < 0) throw new Error('sem ' + nome);
  let d = 0, j = src.indexOf('{', i);
  for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); } }
}

console.log('\n[fito todo zero] "sem variação" é resultado, não falha de cálculo');
const est = ler('modulos/estatistica-estudo.js');
const ctx = {};
vm.runInNewContext(fn(est, '_bioestatSemVariacao') + fn(est, '_bioestatEstadoResultado') + fn(est, '_bioestatConclusivo') +
  ';this.S=_bioestatSemVariacao;this.E=_bioestatEstadoResultado;this.C=_bioestatConclusivo;', ctx);
const semVar = { ok: false, erro: 'Sem variação residual estimável. Apresente médias e dados individuais; não há base para teste F ou letras.' };
check(ctx.E(semVar) === 'sem_variacao' && ctx.C(semVar), 'notas iguais: estado próprio, conta como concluída');
check(ctx.E({ ok: false, erro: 'tempo esgotado' }) === 'erro' && !ctx.C({ ok: false, erro: 'x' }), 'falha de verdade continua erro');
check(ctx.E({ ok: true }) === 'calculado' && ctx.E(null) === 'pendente', 'calculado e pendente iguais');
check(/!_semVar\(rr\[j\.jobKey\]\)/.test(ler('modulos/painel-estudo.js')), 'etapa Análise não acusa falha por sem variação');
check(/_bioestatSemVariacao\(res\[k\]\)/.test(est), 'cartão "verificação terminou com erro" não conta sem variação');

console.log('\n[série de doses] padrão fora do motor aparece no cartão');
check(/fora desta análise: série de doses\./.test(est) && /_cvR=''; _foraTxt=/.test(est), 'aviso nomeia o tratamento fora e tira o CV da prévia, que conta todos');

console.log('\n[aviso da folha] some de verdade e dura o bastante para ler');
const util = ler('modulos/agracta-util.js');
const timers = [];
const el = { style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
const doc = { getElementById: () => el, createElement: () => el, body: { appendChild() {} } };
const c2 = { document: doc, window: {}, setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout() {} };
c2.window = c2;
vm.runInNewContext(fn(util, '_stxToast') + ';this.T=_stxToast;', c2);
c2.T('⚠ Parcela perdida: T3 bloco 4', 5000);
check(el.style.opacity === '1' && el.style.visibility === 'visible' && !el.attrs['aria-hidden'], 'aparece visível');
check(timers[0].ms === 5000, 'respeita o tempo pedido');
timers[0].f(); timers[1].f();
check(el.style.opacity === '0' && el.style.visibility === 'hidden' && el.attrs['aria-hidden'] === 'true', 'depois some da página (não fica para o leitor de tela)');
check(/Math\.max\(4000, _av\.length\*60\)/.test(ler('modulos/prancha-estudo.js')), 'aviso da folha fica de 4 a 12 s');

console.log('\n[agente] variável pelo começo do nome');
const ag = ler('mcp/agracta.cjs');
const c3 = {};
vm.runInNewContext("function texto(v){return v==null?'':String(v).trim();}" + fn(ag, 'normal') +
  'class ErroAgracta extends Error{}' + fn(ag, 'variaveisPedidas') + ';this.V=variaveisPedidas;', c3);
const nomes = ['Severidade de ferrugem (%)', 'Desfolha (%)', 'Severidade foliar'];
check(c3.V(nomes, '').length === 3, 'sem pedido: todas');
check(c3.V(nomes, 'desfolha')[0] === 'Desfolha (%)', 'começo do nome, sem maiúscula');
check(c3.V(nomes, 'Severidade de ferrugem (%)').length === 1, 'nome exato');
let amb = ''; try { c3.V(nomes, 'Severidade'); } catch (e) { amb = e.message; }
check(/Mais de uma variável/.test(amb), 'ambíguo: diz quais');
check(c3.V(nomes, 'Altura').length === 0 && /A avaliação não tem a variável/.test(ag), 'inexistente: ver_avaliacao responde com as variáveis que há');

console.log('\n' + ok + ' ok, ' + falha + ' falha(s)');
process.exit(falha ? 1 : 0);
