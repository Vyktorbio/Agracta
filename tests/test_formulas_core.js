/* COLUNAS CALCULADAS — O MOTOR (vendor/formulas-core.js)
 *
 * - a linguagem: colunas entre colchetes, + − * / ^, funções com ponto e
 *   vírgula, vírgula decimal;
 * - erros ditos em português, sem calcular nada calado;
 * - produtividade corrigida para 13% de umidade, conferida à mão;
 * - coluna vazia, divisão por zero e umidade fora de 0 a 100 deixam vazio;
 * - uma calculada usando outra, e a recusa da fórmula em roda;
 * - renomear coluna dentro da fórmula.
 *
 * Rodar: node tests/test_formulas_core.js
 */
'use strict';
const assert = require('node:assert/strict');
const F = require('../vendor/formulas-core.js');

const val = (expr, cols) => {
  const a = F.analisar(expr);
  assert.ok(a.ok, 'fórmula válida: ' + expr + ' — ' + a.erro);
  return F.avaliar(a.ast, (n) => (cols || {})[n]);
};

/* 1. a linguagem */
assert.equal(val('1 + 2 * 3').valor, 7);
assert.equal(val('(1 + 2) * 3').valor, 9);
assert.equal(val('2 ^ 3 ^ 2').valor, 512, 'potência associa à direita');
assert.equal(val('-2 ^ 2').valor, -4);
assert.equal(val('10 / 4').valor, 2.5);
assert.equal(val('0,5 + 0.25').valor, 0.75, 'vírgula e ponto decimais');
assert.equal(val('[A] * 2', { A: '3,5' }).valor, 7, 'coluna com vírgula decimal');
assert.equal(val('media([A]; [B]; 6)', { A: 2, B: 4 }).valor, 4);
assert.equal(val('soma(1; 2; 3)').valor, 6);
assert.equal(val('min(3; 1; 2) + max(3; 1; 2)').valor, 4);
assert.equal(val('raiz(16) + abs(-2)').valor, 6);
assert.equal(val('arred(2,345; 2)').valor, 2.35);
assert.ok(Math.abs(val('log(1000)').valor - 3) < 1e-12);
assert.ok(Math.abs(val('ln(exp(2))').valor - 2) < 1e-12);
assert.equal(val('MÉDIA(2; 4)').valor, 3, 'nome de função sem diferença de maiúscula e com acento');
assert.deepEqual(F.analisar('[Peso (g)] / [Nº de vagens] + [Peso (g)]').refs, ['Peso (g)', 'Nº de vagens'], 'colunas usadas, sem repetir');

/* 2. erros: dizer o que está errado, não calcular */
const erro = (e) => { const a = F.analisar(e); assert.equal(a.ok, false, 'devia recusar: ' + e); return a.erro; };
assert.match(erro(''), /vazia/);
assert.match(erro('2 +'), /terminou/);
assert.match(erro('2 + * 3'), /Não esperava/);
assert.match(erro('(2 + 3'), /parêntese/);
assert.match(erro('2 + 3)'), /parêntese fechando/);
assert.match(erro('[A] [B]'), /operador/);
assert.match(erro('[Peso'), /colchete/);
assert.match(erro('[]'), /vazios/);
assert.match(erro('2 % 3'), /Símbolo/);
assert.match(erro('Peso * 2'), /Função desconhecida.*entre colchetes/);
assert.match(erro('raiz(4; 9)'), /raiz pede 1 valor/);
assert.match(erro('min(1,2)'), /ponto e vírgula/, 'min(1,2) seria min(1,2 decimal): avisa, não calcula');
assert.match(erro('arred(2,5)'), /arred pede 2 valores/);

/* 3. vazio com motivo, nunca um número inventado */
assert.deepEqual(val('[A] + 1', { A: '' }), { valor: null, motivo: 'falta A' });
assert.deepEqual(val('[A] + 1', {}), { valor: null, motivo: 'falta A' });
assert.equal(val('[A] + 1', { A: 'abc' }).motivo, 'falta A', 'texto não é número');
assert.equal(val('[A] / [B]', { A: 1, B: 0 }).motivo, 'divisão por zero');
assert.equal(val('raiz([A])', { A: -1 }).motivo, 'raiz de número negativo');
assert.equal(val('ln(0)').motivo, 'logaritmo de zero ou negativo');
assert.equal(val('umid(100; 100; 13)').motivo, 'umidade 100% fora de 0 a 100');
assert.equal(val('umid(100; -1; 13)').valor, null);
assert.equal(val('umid(100; 12; 100)').motivo, 'umidade-alvo fora de 0 a 100');
assert.equal(val('(-8) ^ 0,5').valor, null, 'potência sem resultado real');

/* 4. produtividade corrigida, conferida à mão
   4500 g a 18,2% de umidade, corrigida para 13%:
     4500 × (100 − 18,2) / (100 − 13) = 4231,034 g = 4,231034 kg
   em 12 m² colhidos: 4,231034 × 10 000 / 12 = 3525,86 kg/ha = 58,76 sc/ha */
let p = F.produtividade({ massa: 'Peso da parcela (g)', unidadeMassa: 'g', umidadeColuna: 'Umidade (%)', alvo: 13, area: 12, saida: 'kg/ha' });
assert.ok(p.ok);
assert.equal(p.formula, 'umid([Peso da parcela (g)]; [Umidade (%)]; 13) / 1000 * 10000 / 12');
assert.equal(p.nome, 'Produtividade corrigida (kg/ha)');
assert.match(p.descricao, /13% de umidade.*12 m²/);
const cols = { 'Peso da parcela (g)': '4500', 'Umidade (%)': '18,2' };
let r = F.calcularParcela({ X: { formula: p.formula, casas: p.casas } }, (n) => cols[n]).X;
assert.equal(r.valor, '3525.9', 'kg/ha com 1 casa');
p = F.produtividade({ massa: 'Peso da parcela (g)', unidadeMassa: 'g', umidadeColuna: 'Umidade (%)', area: 12, saida: 'sc/ha' });
assert.equal(F.calcularParcela({ X: { formula: p.formula, casas: p.casas } }, (n) => cols[n]).X.valor, '58.76', 'sc/ha com saca de 60 kg');
p = F.produtividade({ massa: 'Massa (kg)', unidadeMassa: 'kg', umidadeFixa: '15,5', area: '10,8', saida: 't/ha' });
assert.equal(p.formula, 'umid([Massa (kg)]; 15,5; 13) * 10000 / 10,8 / 1000', 'kg por parcela e umidade única');
r = F.calcularParcela({ X: { formula: p.formula, casas: p.casas } }, () => '5');
assert.equal(r.X.valor, String(F.arredonda(5 * 84.5 / 87 * 10000 / 10.8 / 1000, 2)));
p = F.produtividade({ massa: 'Produtividade (kg/ha)', unidadeMassa: 'kg/ha', umidadeColuna: 'U', alvo: 14 });
assert.equal(p.formula, 'umid([Produtividade (kg/ha)]; [U]; 14)', 'já por hectare: só a correção');
assert.equal(F.calcularParcela({ X: { formula: p.formula, casas: 1 } }, (n) => ({ 'Produtividade (kg/ha)': 3000, U: 14 })[n]).X.valor, '3000', 'na umidade-alvo, nada muda');
/* o que falta no modelo é dito */
assert.match(F.produtividade({}).erro, /massa/);
assert.match(F.produtividade({ massa: 'P', umidadeColuna: 'U' }).erro, /área/);
assert.match(F.produtividade({ massa: 'P', area: 10 }).erro, /umidade/);
assert.match(F.produtividade({ massa: 'P', umidadeColuna: 'U', area: 10, alvo: 100 }).erro, /umidade-alvo/);
assert.match(F.produtividade({ massa: 'P', umidadeColuna: 'U', area: 10, saida: 'sc/ha', saca: 0 }).erro, /saca/);
assert.equal(F.calcularParcela({ X: { formula: F.produtividade({ massa: 'P', umidadeColuna: 'U', area: 12 }).formula } }, (n) => ({ P: '4500' })[n]).X.motivo, 'falta U', 'umidade não lançada: vazio, com o motivo');

/* 5. várias calculadas: ordem e roda */
let o = F.ordem({ C: '[B] * 2', B: '[A] + 1' });
assert.deepEqual(o.ordem, ['B', 'C'], 'B antes de C, que usa B');
r = F.calcularParcela({ C: { formula: '[B] * 2' }, B: { formula: '[A] + 1' } }, (n) => ({ A: '1' })[n]);
assert.equal(r.B.valor, '2'); assert.equal(r.C.valor, '4', 'C usa o B recém-calculado');
o = F.ordem({ A: '[B] + 1', B: '[A] * 2', C: '[x]' });
assert.ok(o.ciclo, 'roda detectada');
assert.match(o.erros.A, /roda/); assert.match(o.erros.B, /roda/); assert.equal(o.erros.C, undefined);
r = F.calcularParcela({ A: { formula: '[A] + 1' } }, () => 1);
assert.equal(r.A.valor, ''); assert.match(r.A.motivo, /roda/, 'fórmula que usa a si mesma');
r = F.calcularParcela({ A: { formula: '2 +' } }, () => 1);
assert.equal(r.A.valor, ''); assert.match(r.A.motivo, /terminou/, 'fórmula quebrada não calcula');

/* 6. arredondamento e nomes */
assert.equal(F.arredonda(2.345, 2), 2.35);
assert.equal(F.arredonda(-0.0001, 2), 0, 'sem "-0"');
assert.equal(F.arredonda(1 / 3), 0.33, '2 casas por padrão');
assert.equal(F.calcularParcela({ X: { formula: '1/3', casas: 0 } }, () => null).X.valor, '0');
assert.equal(F.renomearRef('umid([Peso (g)]; [U]; 13) / [Peso (g)]', 'Peso (g)', 'Massa (g)'), 'umid([Massa (g)]; [U]; 13) / [Massa (g)]');
assert.equal(F.renomearRef('[Peso (g)2] + [Peso (g)]', 'Peso (g)', 'M'), '[Peso (g)2] + [M]', 'só o nome inteiro');
assert.equal(F.usa('[A] + [B]', 'B'), true);
assert.equal(F.usa('[A] + [BB]', 'B'), false);
assert.equal(F.usa('2 +', 'B'), false);

console.log('Motor das colunas calculadas: linguagem, erros, produtividade corrigida a 13%, ordem e roda OK.');
