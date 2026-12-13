/* Textos de tela curtos, sem citação de autor e ano (13/12/2026).
 * As referências ficam nos laudos e relatórios; na tela, uma frase que explique.
 * Rodar: node tests/test_textos_enxutos.js */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;console.log('  ok    '+m);};
const ph=fs.readFileSync('probit.html','utf8'),pj=fs.readFileSync('probit.js','utf8'),app=fs.readFileSync('app.js','utf8'),
  ea=fs.readFileSync('estatistica/app.js','utf8'),dr=fs.readFileSync('estatistica/bioengine/doseresponse.py','utf8'),tf=fs.readFileSync('trilha-formal.js','utf8');
/* probit: PoloPlus só na aba Validação e em comentários */
const semComent=s=>s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/^\s*\/\/.*$/mg,'');
ok(!/PoloPlus/.test(ph),'probit.html sem "PoloPlus"');
ok(!/PoloPlus/.test(semComent(pj)),'probit.js sem "PoloPlus" na tela');
ok(/<h1>Probit e logit<\/h1>/.test(ph)&&/Uma linha por dose/.test(ph),'título e dica dos dados curtos');
/* avisos do motor sem citação */
const avisos=(dr.match(/avisos\.append\([\s\S]*?\)\)?\n/g)||[]).join('');
ok(avisos.length>0&&!/et al\.|Finney|WHO|PoloPlus/.test(avisos),'avisos da dose-resposta sem citação');
ok(!/\(Finney, 1971\)|Wheeler et al|Edgington et al\., 1971\)\. S/.test(ea),'dicas da análise sem citação');
/* telas do app */
for(const t of ['margin:3px 0 0">Mortalidade = mortos','Kaplan &amp; Meier, 1958','Grover &amp; Moore','fora do repositório','Os cálculos estatísticos iniciam por este botão','Finalizar pede senha e assinatura eletrônica (SHA-256)','Desvio é quando a EXECUÇÃO','como no PoloPlus"'])
  ok(app.indexOf(t)<0,'app.js sem "'+t+'"');
ok(!/passam a aparecer aqui/.test(tf),'trilha formal vazia em uma frase');
/* o app inteiro: voz impessoal e sem explicação de bastidor */
const todos=fs.readdirSync('.').filter(x=>/\.js$/.test(x)).map(x=>semComent(fs.readFileSync(x,'utf8'))).join('\n');
ok(!/[Nn]ão consegui /.test(todos),'nenhuma mensagem em primeira pessoa ("Não consegui…")');
for(const t of ['quem decide é você','vence o mapa','e não o mapa','caixa-preta','Quanta tinta','qualquer lugar do mundo','NAQUELE horário','vira a receita do pote','Progresso conta avaliação LANÇADA','Preço ausente não é custo zero','não comprovam fraude','confere com o próprio código SHA-256','Produto L4','Detecções VIIRS','Open-Meteo precisa','Backups (restaurar)'])
  ok(todos.indexOf(t)<0,'app sem "'+t+'"');
/* prancha, croqui, galeria, relatório: uma frase por dica */
const pr=fs.readFileSync('prancha.html','utf8'),cq=fs.readFileSync('croqui.html','utf8'),gl=fs.readFileSync('galeria-local.html','utf8'),rl=fs.readFileSync('relatorio-local.html','utf8');
for(const t of ['folha do dia a dia','nada aqui tranca','para o auditor, não','corrija lá e vale','recalcular num subgrupo escolhido a dedo','sugeriria uma precisão','AVALIAÇÃO EM FOCO','a AACPD é uma integral'])
  ok(semComent(pr).indexOf(t)<0,'prancha sem "'+t+'"');
ok(/minmax\(0,1fr\)/.test(pr),'prancha não vaza para a direita no celular');
ok(/!\/\\\(\\s\*%\\s\*\\\)\/\.test\(MED\.pt\)/.test(pr),'eixo não repete "(%)" quando o nome já traz');
ok(cq.indexOf('sem pixelar')<0&&cq.indexOf('Esri/Maxar')<0,'croqui sem nota técnica');
ok(gl.indexOf('A sequência abaixo é a ordem')<0&&rl.indexOf('reflete os dados disponíveis')<0,'galeria e relatório em uma frase');
for(const t of ['Não é escolha de rótulo','que este motor calcula mas esta tela ainda não expõe','Não é chute que resolve','lido pela mesma forma canônica','A janela declarada de um protocolo vive no estudo','Ausências não são representadas como zero'])
  ok(todos.indexOf(t)<0,'app sem "'+t+'"');
/* laudos mantêm as referências */
ok(/EDGINGTON, L\. V\./.test(app)||/Edgington et al\., 1971/.test(app),'laudo continua citando as referências');
console.log('\n'+n+' verificações ok');
