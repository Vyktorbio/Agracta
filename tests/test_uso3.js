'use strict';
/* Terceira rodada de uso (tudo no app, PR #234): o que apareceu e foi corrigido. */
const assert=require('assert'),fs=require('fs');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
const rd=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
const app=rd('app.js'),ui=rd('ui-campo.js'),css=rd('styles.css'),cro=rd('croqui.html'),fon=rd('integracoes-fontes.js'),ci=rd('vendor/campo-inteligente-core.js');
const fn=(src,name)=>{const i=src.indexOf('function '+name+'(');assert.ok(i>=0,name);let d=0,j=src.indexOf('{',i);for(;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'&&--d===0)break;}return src.slice(i,j+1);};

/* IC relativo: limite inferior abaixo de −100% numa variável que não fica negativa */
const relNN=new Function(fn(app,'_relNaoNegativo')+';return _relNaoNegativo;')();
ok(relNN({tipo:'pct'})&&relNN({tipo:'contagem'})&&relNN({tipo:'escala'}),'tipo %/contagem/nota não fica negativo');
ok(relNN({tipo:'continua',aoa:[['h'],[0,0,0,0,0,0,0,0,0,0,0,'3,5'],[0,0,0,0,0,0,0,0,0,0,0,0]]}),'dados todos ≥ 0');
ok(!relNN({tipo:'continua',aoa:[['h'],[0,0,0,0,0,0,0,0,0,0,0,-1]]})&&!relNN({tipo:'continua',aoa:[['h']]})&&!relNN(null),'valor negativo ou sem dados: não limita');
ok(/if\(inf!=null && inf<-100 && _relNaoNegativo\(job\)\) inf=-100/.test(app),'cartão limita o IC inferior a −100%');

/* Cálculo pedido retoma ao reabrir o app (ficava "0 de N" para sempre) */
ok(/_bioSolicitado\[key\]===sig && !estudoFinalizado\(study\)[\s\S]{0,260}_bioestatEnsureStudy\(qid,sid\); _bioestatRefreshOpen/.test(app),'pedido gravado e nada na mesa: retoma');

/* Avaliação com data futura */
ok(/function saveAvaliacao[\s\S]{0,6000}\(no futuro\)\.\\n\\nAvaliação salva é leitura feita/.test(app),'salvar avaliação no futuro pergunta');
ok(/_nP\(_avFut,'avaliação','avaliações'\)\+' com leitura lançada e data futura/.test(app),'integridade aponta avaliação lida no futuro');

/* Excluir estudo segue o papel, como Aprovar e Finalizar */
const sd=fn(app,'_sdExcluirEstudoHtml');
ok(/_papelPode\('excluir'\)/.test(sd)&&/_papelExigeTexto\('excluir'\)/.test(sd),'sem papel: texto no lugar do botão');
ok((app.match(/h\+=_sdExcluirEstudoHtml\(qid,sid\)/g)||[]).length===2&&!/onclick="confirmDeleteStudy\([^)]*\)">Excluir estudo<\/button><\/div>';\s*\n(?!\})/.test(app.replace(sd,'')),'os dois botões de excluir usam o mesmo filtro');

/* Restaurar cópia (menu ativo, ui-campo) checa o papel antes do seletor de arquivo */
ok(/agImportar = function\(\)\{[\s\S]{0,400}_papelPermite\('restaurar'\)\) return;/.test(ui),'agImportar respeita o papel');

/* Escada de doses: múltiplo > 10 é engano (eram doses) */
ok(/_grande=mult\.filter\(function\(x\)\{ return x>10; \}\)/.test(app)&&/Múltiplos são vezes a referência/.test(app),'escada recusa múltiplo > 10×');

/* Desfazer vértice: o original não pode ser o mesmo objeto */
ok(/_geoOriginal\[id\]=JSON\.parse\(JSON\.stringify\(c\)\)/.test(app),'_geoGuardar guarda cópia');

/* Tratamentos sem calda (ppm) */
ok(/trat-sem-vol/.test(app)&&/\.trat-sem-vol \.trat-head,\.trat-sem-vol \.trat-row\{grid-template-columns:50px 1fr 90px\}/.test(css),'sem volume: coluna V. Calda some');
ok(/classList\.toggle\('se-ppm'/.test(app)&&/#seOvl\.se-ppm input\[data-f="volume"\]/.test(css),'editor em ppm esconde volume e veículo');
ok(/"Testemunha":"—"/.test(app),'testemunha sem produto aparece como Testemunha');

/* Nematologia: a situação diz o problema */
ok(/pr=nemProblemas\(a\);[\s\S]{0,120}⚠ /.test(app),'página da nematologia mostra ⚠ do problema');

/* Textos */
ok(/\(av===1\?'avaliação':'avaliações'\)/.test(app)&&/\(itens\.length===1\?'avaliação':'avaliações'\)/.test(ci),'1 avaliação no singular');
ok(/' e sua quadra\.'/.test(app),'excluir local: "e sua quadra"');
ok(/Aplicar tratamento/.test(app)&&/Nenhuma ação/.test(app)&&/Apenas monitorar/.test(app)&&!/>Aplicar Tratamento</.test(app),'rótulos da nota em caixa de frase');
const pq=cro.match(/pQuadra:\s*(n\s*=>[^,]+,?[^\n]*)/);
ok(pq&&/n===1\?"identificada por cor"/.test(pq[1])&&/d\.pQuadra\(QUADRAS\.length\)/.test(cro),'croqui: legenda no singular com uma quadra');
ok(/referencia:'referência'/.test(fon)&&/padrao:'padrão analítico'/.test(fon),'fontes: tipo do item com acento e por extenso');

console.log('test_uso3: '+n+' verificações ok');
