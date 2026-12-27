/* ACHADOS DO ESTUDO COMPLETO (DEMO-COMPLETO-01, 21/12/2026)
 *
 * 1. Fitotoxicidade com testemunha de média 0: a coluna "vs test." saía com
 *    "+15.637.498.706.147.750%". Com a testemunha em 0 não existe % sobre ela:
 *    sai traço e a nota diz por quê.
 * 2. Razão n/N (Folíolos com pústula): com o par n/N completo em todas as
 *    parcelas o motor usa binomial; quando falta o par em alguma, o motor
 *    recebia o tipo 'razao', não o reconhecia, via inteiros 0–100 e ia para
 *    Poisson. Agora 'razao' é porcentagem para o motor.
 *
 * Rodar: node tests/test_lote_estudo_completo_583.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
function pega(src, nome) {
  const i = src.indexOf('function ' + nome + '('); assert(i >= 0, nome);
  let j = i, d = 0, viu = false;
  for (; j < src.length; j++) { if (src[j] === '{') { d++; viu = true; } else if (src[j] === '}') { d--; if (viu && d === 0) { j++; break; } } }
  return src.slice(i, j);
}

/* 2. tipo da resposta que o Agracta manda ao motor */
const agTipo = new Function(pega(rd('estatistica/app.js'), '_agTipoResp') + '; return _agTipoResp;')();
ok(agTipo('razao') === 'proporcao', "razão n/N vai ao motor como porcentagem, não contagem");
ok(agTipo('pct') === 'proporcao' && agTipo('numero') === 'continua' && agTipo('contagem') === 'contagem', 'os outros tipos seguem iguais');

/* 1. vs test. com testemunha em 0 */
const est = rd('modulos/estatistica-estudo.js');
ok(/var _refZero=_refM!==null&&Math\.abs\(_refM\)<1e-6;/.test(est), 'testemunha com média 0 é reconhecida');
ok(/if\(_refZero\) return '—';/.test(est), 'com a testemunha em 0, a célula vs test. sai com traço');
ok(/testemunha \('\+esc\(refT\)\+'\) com média 0; sem % sobre ela\./.test(est), 'a nota da tabela diz que a testemunha tem média 0');
ok(/!isFinite\(e\.relativo_pct\)\) return '—'/.test(est), 'valor relativo não finito também sai com traço');

/* 3. desfolha não usa escala de folíolo */
const esc = rd('modulos/escala-diagramatica.js');
ok(/if\(\/desfolh\/i\.test\(String\(v\|\|''\)\)\) return false;/.test(esc), 'desfolha (dossel da parcela) não mostra escala de folíolo');

/* cache do motor renovado para buscar o app.js novo */
ok(/app\.js\?v=bioensaio-auditoria-4\d/.test(rd('estatistica/index.html')), 'motor busca o app.js novo');
ok(/MOTOR_CALCULO='agracta-(3[1-9]|[4-9]\d)'/.test(est), 'resultados guardados com a regra antiga são recalculados');

console.log('Achados do estudo completo (583): ' + n + ' verificações OK.');
