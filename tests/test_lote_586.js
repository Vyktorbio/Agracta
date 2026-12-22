/* Lote 5.8.6 (22/12/2026): os 8 pontos da conferência de resultados e os
   achados do estudo completo. Confere no código o que cada correção promete. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const R = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* 1. leitura sem resultado calculado é pendente */
const C = require(path.join(R, 'vendor/avaliacao-core.js'));
const st = { tratamentos: [{ id: 'T1' }], numRepeticoes: 1, avaliacoes: [] };
const av = { variaveis: ['P'], tipos: { P: 'contagem' }, varcfg: { P: { sub: 2 } }, notas: {}, bruto: { T1R1: { P: { sub: [3, 4] } } } };
ok(!C.avaliacao(st, av).complete && /resultado não calculado/.test(C.pendentes(st, av)[0].motivo), 'sub-amostras cheias sem resultado ficam pendentes');
av.notas.T1R1 = { P: '3.5' };
ok(C.avaliacao(st, av).complete, 'com o resultado, completa');

/* 2. escala com "nota" no nome guarda a nota */
ok(/fitotox\/i\.test\(name\)\) cfg\.escalaModo='nota'/.test(ler('modulos/avaliacao.js')), 'coluna nova de escala com nota no nome guarda a nota');
ok(/function _paModoPadrao/.test(ler('protocolo-avaliacoes.js')), 'protocolo sugere "manter notas" para variável sem leitura');

/* 3. leitura do mesmo dia sem hora não vira prévia */
ok(/!av\.hora && String\(av\.data\)===String\(_novaData\)/.test(ler('modulos/carimbo-aplicacao.js')), 'carimbo: mesmo dia sem hora não vira prévia');

/* 5 e 7. método do controle */
const est = ler('modulos/estatistica-estudo.js');
const pega = (src, nome) => { const i = src.indexOf('function ' + nome + '('); let p = 0, j = i, a = false;
  for (; j < src.length; j++) { if (src[j] === '{') { p++; a = true; } else if (src[j] === '}' && --p === 0 && a) { j++; break; } } return src.slice(i, j); };
const c = {}; vm.createContext(c);
vm.runInContext(pega(est, '_avEhDensidade') + ';this.d=_avEhDensidade;', c);
ok(c.d('Pústulas/cm²') && c.d('Ovos por folha') && !c.d('Altura (cm)') && !c.d('Produtividade (kg/ha)'), 'densidade por área não é medida');
ok(/Sem cálculo de controle \(seletividade\)/.test(est), 'seletividade sem Abbott');

/* 6. duas testemunhas */
ok(/mais-de-uma-testemunha/.test(ler('modulos/achados-estudo.js')), 'achado de duas testemunhas');

/* 8. dose ao lado do tratamento quando o produto se repete */
ok((est.match(/só a dose os separa/g) || []).length === 2, 'dose nas duas tabelas de resultado');

/* B34: o botão final leva à finalização */
ok(/study-stage-finalizar/.test(ler('modulos/painel-estudo.js')) && /id="study-stage-finalizar"/.test(ler('modulos/ficha-estudo.js')), 'botão final leva à finalização');

/* Distância em km */
const RC = require(path.join(R, 'vendor/reproducao-core.js'));
ok(RC.fmtM(395065) === '395 km' && RC.fmtM(1500) === '1,5 km' && RC.fmtM(12) === '12 m', 'distância em km acima de 1 km');

console.log('Lote 5.8.6: ' + n + ' verificações OK.');
