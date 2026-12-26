/* Lote 5.8.7 (22/12/2026): rodada de conferência da 5.8.6 no app publicado.
   Confere no código o que cada correção promete. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const R = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const pega = (src, nome) => { const i = src.indexOf('function ' + nome + '('); let p = 0, j = i, a = false;
  for (; j < src.length; j++) { if (src[j] === '{') { p++; a = true; } else if (src[j] === '}' && --p === 0 && a) { j++; break; } } return src.slice(i, j); };

/* R1/R2: variável não lida na data não vira "aguardando cálculo · 0 de 0" */
const est = ler('modulos/estatistica-estudo.js');
const fp = pega(est, '_bioestatPendentes');
ok(/_protocoloNaoAvalia\(study,av,v\)/.test(fp) && /_avCelulaFora/.test(fp) && /if\(!_alguma\) return;/.test(fp), 'pendências pulam combinação sem nenhuma célula avaliada');

/* R10: curva no tempo em DAA */
const ps = pega(est, '_progressSvg');
ok(/_pranchaBase\(study\)/.test(ps) && / DAA(<\/text>|')/.test(ps), 'curva no tempo conta DAA desde a 1ª aplicação');

/* R4: rótulos da trilha */
const tr = ler('modulos/trilha-avaliacao.js');
ok(/'gestao\.responsavel':'Responsável do estudo'/.test(tr) && /'gestao\.atribuir':'Atribuição de tarefa'/.test(tr), 'trilha com nome legível');

/* R13: n/N em % no dossiê */
const integ = ler('integracoes.js');
const c = {}; vm.createContext(c);
vm.runInContext(pega(integ, '_unNome') + ';this.u=_unNome;', c);
ok(c.u('Folíolos com pústula (n/N)', 'razao') === '' && c.u('Altura (cm)', 'numero') === 'cm', 'razão n/N fica em %');

/* R14: padrão positivo não é testemunha; mistura sem nome repetido */
ok(/t\.papelControle==='positivo'\|\|t\.papelControle==='sem_alvo'\)\?false:/.test(integ), 'positivo e sem alvo não são testemunha no dossiê');
ok(/if\(nomes\.indexOf\(nome\)<0\)nomes\.push\(nome\)/.test(integ) && /if\(!it&&\(c\.id\|\|cs\.length===1\)\)/.test(integ), 'mistura não repete o código do produto');

/* R12: produto repetido leva a dose */
const ep = ler('estudo-pagina.js');
const d = { state: { s: { tratamentos: [{ id: 'T2', produto: 'A', dose: '500 mL/ha' }, { id: 'T3', produto: 'A', dose: '750 mL/ha' }, { id: 'T4', produto: 'B', dose: '1 L/ha' }] } } };
vm.createContext(d); vm.runInContext('var state=this.state;' + pega(ep, 'prodRot') + ';this.p=prodRot;', d);
ok(d.p(d.state.s.tratamentos[0]) === 'A 500 mL/ha' && d.p(d.state.s.tratamentos[2]) === 'B', 'dose só quando o produto se repete');

/* R15: coluna de letras diz Holm */
ok(/comHolm\?'Tukey \/ Holm':'Tukey'/.test(ler('vendor/relatorio-core.js')), 'relatório diz o teste que deu as letras');

/* Victor, 22/12: parcela perdida por Tukey-Kramer */
const ph = ler('estatistica/bioengine/posthoc.py');
ok(/'Tukey-Kramer — médias ajustadas'/.test(ph) && !/_ajuste_p\(pvals, 'holm'\)/.test(ph), 'desbalanceado por Tukey-Kramer');
ok(!/p\.adjust\(pv, "holm"\)/.test(ler('estatistica/reproducao/reproduzir.R')), 'script R faz o mesmo');
ok(/MOTOR_CALCULO='agracta-(3[3-9]|[4-9]\d)'/.test(est), 'motor novo recalcula');

/* R16: aplicação com lote vinculado depois mostra a baixa pendente */
ok(/Baixa pendente: /.test(ler('modulos/ficha-estudo.js')) && /consumoPlanoDaAplicacao\(study,a\)/.test(ler('modulos/ficha-estudo.js')), 'baixa pendente aparece na aplicação');
/* Folha de coleta com dose no produto repetido */
ok(/function prodComDose/.test(ler('folhas-campo.js')), 'folha de coleta separa pela dose');

console.log('Lote 5.8.7: ' + n + ' ok');
