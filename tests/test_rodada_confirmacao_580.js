/* Rodada de confirmação da 5.8.0 no navegador (21/12): o que apareceu fora a
   regravação sem fim (testes próprios). Textos com "1" no plural, o título do
   card do modo automático sumindo no fundo claro e o croqui marcando outra
   parcela que não a do passo. */
'use strict';
const fs=require('fs');
let f=0,p=0; const ok=(c,n)=>{ if(c){p++;console.log('  ok    '+n);} else {f++;console.log('  FALHA '+n);} };
const rd=x=>fs.readFileSync(x,'utf8');
ok(/_prog\.pending===1\?' campo pendente':' campos pendentes'/.test(rd('modulos/ficha-estudo.js')),'"1 campo pendente" na lista de avaliações');
const est=rd('modulos/estatistica-estudo.js');
ok(/_falt===1\?' — falta 1 nota'/.test(est),'"falta 1 nota" na grade incompleta');
ok(!/' · uma data'/.test(est)&&/' · sem curva no tempo'/.test(est),'folha de gráficos sem "1 data · uma data"');
ok((est.match(/===1\?'falta ':'faltam '/g)||[]).length>=2,'ranking incompleto: "falta 1 nota"');
ok(/===1\?'falta ':'faltam '/.test(rd('modulos/exportar-estudo.js')),'exportação: "falta 1 nota"');
ok((rd('modulos/prancha-estudo.js').match(/x\.faltam===1\?'falta ':'faltam '/g)||[]).length===2,'prancha: "falta 1"');
const py=rd('estatistica/bioengine/forense.py');
ok(/'Falta' if faltam == 1 else 'Faltam'/.test(py),'triagem: "Falta 1 de 6 valores"');
ok(/testes \{_pl\(executados, 'produziu', 'produziram'\)\}/.test(py),'triagem: "1 de 5 testes produziu"');
ok(/bioensaio-v(8[5-9]|9[0-9]|[1-9][0-9]{2})-agracta/.test(rd('estatistica/sw.js')),'o cache da estatística troca para buscar o motor novo');
ok(/_avCroquiKey=a\.row\.key;/.test(rd('modulos/avaliacao.js')),'modo automático: o croqui marca a parcela do passo');
ok(/\.av-auto-box \.av-auto-main\{color:var\(--text\)!important\}/.test(rd('interface-neutra.css')),'título do card automático segue o tema');
console.log('\n'+p+' ok, '+f+' falha(s)'); if(f) process.exit(1);
