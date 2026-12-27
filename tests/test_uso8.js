/* Uso 8 — detalhes menores que tinham passado: datas ISO no histórico,
 * plurais "(s)", contraste nos dois temas, textos cortados e rótulos.
 * Cada bloco trava um achado desta rodada, pelo comportamento quando a
 * função roda isolada e pelo texto/CSS quando é só apresentação. */
const assert=require('assert'),fs=require('fs'),vm=require('vm');
const rd=f=>fs.readFileSync(f,'utf8');
const app=require('./_fonte_app.cjs')(),ep=rd('estudo-pagina.js'),epc=rd('estudo-pagina.css'),integ=rd('integracoes.js');
const sty=rd('styles.css'),neu=rd('interface-neutra.css'),cores=rd('cores-padrao.css'),cp=rd('croqui-parcelas.js');
const fn=(src,name)=>{const i=src.indexOf('function '+name+'(');assert.ok(i>=0,name);let d=0,j=src.indexOf('{',i);for(;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'&&--d===0)break;}return src.slice(i,j+1);};
let n=0; const ok=(c,m)=>{assert.ok(c,m);n++;};

/* 1. Trilha de auditoria: a tela converte datas ISO e "->"; o gravado não muda. */
{
  const ctx={};vm.createContext(ctx);
  vm.runInContext(fn(app,'isoToBR')+';'+fn(app,'_trilhaTextoBR')+';this.t=_trilhaTextoBR;this.i=isoToBR;',ctx);
  ok(ctx.t('Data: 2026-12-02 -> 2026-12-09')==='Data: 02/12/2026 → 09/12/2026','data e seta convertidas');
  ok(ctx.t('carimbo 2026-12-09T10:00:00Z')==='carimbo 2026-12-09T10:00:00Z','carimbo ISO com hora fica como está');
  ok(ctx.t(null)===''&&ctx.t('sem data')==='sem data','vazio e texto sem data');
  ok(/esc\(_trilhaTextoBR\(entry\.details\)\)/.test(app),'a trilha exibe pelo conversor');
  ok(/'AV registrada para a data '\+\(isoToBR\(av\.data\)\|\|av\.data\)/.test(app),'registro de avaliação já grava dd/mm/aaaa');
  ok(/'Início: ' \+ \(isoToBR\(old\.dataInicio\)/.test(app),'edição do início em dd/mm/aaaa');
  ok(!/changes\.push\('Data: '\+base\.data\+' -> '/.test(app),'sem "Data: ISO -> ISO"');
  ok(/quando=\(\(ap\.data&&isoToBR\(ap\.data\)\)/.test(app)&&/'Cálculo de calda gravado na aplicação '\+quando/.test(app),'memória de cálculo com data BR');
  ok(/'Data: ' \+ \(isoToBR\(ap\.data\)\|\|ap\.data\)/.test(app)&&/'Data: ' \+ \(isoToBR\(av\.data\)\|\|av\.data\)/.test(app),'exclusões com data BR');
}

/* 2. Plurais: nada de "(s)" nos textos corrigidos. */
{
  const P=require('../vendor/protocolo-core.js');
  ok(P.resumo([{severidade:'conferir'}])==='1 ponto · 1 a conferir','1 ponto');
  ok(P.resumo([{severidade:'x'},{severidade:'conferir'},{severidade:'y'}])==='3 pontos · 1 a conferir','3 pontos');
  const proib=[['app.js',/já registrada\(s\)|'Bico\(s\) |parcela\(s\)\/trat|incompleto\(s\)|variável\(is\)/],
    ['notas-local.js',/nota\(s\) com local/],['campo-3d.js',/trecho\(s\)/],['satelites.js',/linha\(s\) com defeito/],
    ['eventos-app.js',/evento\(s\) da nuvem/],['relatorio-local.js',/Gráfico\(s\) do bioensaio/]];
  proib.forEach(([f,re])=>ok(!re.test(rd(f)),f+' sem plural com parênteses'));
  ok(/count\.calculado\+\(count\.calculado===1\?' calculado':' calculados'\)/.test(ep),'dossiê: "1 calculado"');
  ok(/s\.resultados\.length===1\?' resultado':' resultados'/.test(integ),'Resultados: "1 resultado"');
  for(const f of ['satelites.js','eventos-app.js','notas-local.js','campo-3d.js','relatorio-local.js','vendor/protocolo-core.js'])
    new vm.Script(rd(f),{filename:f});
  ok(true,'arquivos com plural novo continuam válidos');
}

/* 3. Contraste no tema escuro: o neutro redefine o destaque; nada preto sobre escuro. */
{
  const escuro=neu.slice(neu.indexOf('html:not(.light):has(#authGate){'));
  const bloco=escuro.slice(0,escuro.indexOf('}'));
  ok(/--accent:#7fe0ac/.test(bloco)&&/--accent-d:#eef4f0/.test(bloco)&&/--accent-deep:#0c1a12/.test(bloco),'accent definido no escuro');
  ok(/\.ndvi-panel \.gr-title\{color:var\(--gp-text,#15171a\)!important\}/.test(sty),'título do Clima/NDVI segue o tema');
  ok(/\.ndvi-panel \.gr-ctl select\{background:var\(--surface,#fff\)!important;color:var\(--text,#16201b\)!important/.test(sty),'seletor do Clima segue o tema');
  ok(/\.fen-item\.on \.fen-code[^{]*\{color:var\(--skin-selection-ink,#fff\)!important\}/.test(neu),'chip BBCH selecionado usa a tinta de seleção');
  ok(!/:is\(\.fen-code,\.fen-dap\)\)\{color:#fff!important\}/.test(neu),'sem o branco fixo que vencia');
  ok(/\.search-item-tag\{background:var\(--surface-3,#eef1ef\);color:var\(--text,#28312c\)\}/.test(sty),'etiqueta da busca legível');
}

/* 4. Contraste no tema claro e no dossiê. */
{
  const claro=cores.slice(cores.indexOf('html.light{'));
  ok(/--ag-ok:#15803d/.test(claro)&&/--ag-warn:#b45309/.test(claro),'verde e âmbar 700 no claro');
  ok(/html\.light \.panel-sbox \.panel-scode,html\.light \.panel-sbox \.panel-slbl\{filter:brightness\(\.55\)/.test(sty),'selo da fase escurece no claro');
  ok(/\.con-shell \.ep-analysis-counts\[role="status"\]\{[^}]*color:var\(--text\)/.test(epc),'contagem do dossiê vence o âmbar do role=status');
  const calcCss=app.slice(app.indexOf("'.calc-memh{"),app.indexOf("'.calc-memh{")+3000);
  ok(!/[^-]color:#9fb1a5/.test(calcCss)&&/color:var\(--text-2,#9fb1a5\)/.test(calcCss),'cinzas da calculadora seguem o tema');
}

/* 5. Espaço duplo e texto cortado. */
{
  ok(/'<li><b>'\+dataBR\(a\.data\)\+\(a\.hora\?' '\+e\(a\.hora\):''\)\+' · '/.test(integ),'linha do tempo sem espaço duplo quando não há hora');
  const ctx={};vm.createContext(ctx);
  vm.runInContext(fn(app,'_cortaPalavra')+';this.c=_cortaPalavra;',ctx);
  ok(ctx.c('Bioensaio de mortalidade de Spodoptera frugiperda (L2) por ingestão de dieta',70)==='Bioensaio de mortalidade de Spodoptera frugiperda (L2) por ingestão…','corta na palavra');
  ok(ctx.c('curto',70)==='curto','texto curto inteiro');
  ok(/esc\(_cortaPalavra\(r\.s\.descricao,70\)\)/.test(app),'busca usa o corte por palavra');
  ok(/\.calc-cfgr\{[^}]*overflow-wrap:anywhere/.test(app)&&!/\.calc-cfgr\{[^}]*text-overflow:ellipsis/.test(app),'resumo da calculadora quebra linha');
  ok(/:is\(\.study-workflow-copy,\.fp-tx\) :is\(b,small\)\{[^}]*overflow-wrap:anywhere/.test(require('fs').readFileSync('agracta-visual.css','utf8')),'situação das etapas aparece inteira, uma etapa por linha');
  ok(/\.se-wizard-step:not\(\.active\) b\{display:none\}/.test(sty),'assistente de edição: só a etapa atual com nome no celular');
  ok(/title="'\+n\+'\. '\+label\+'" aria-label="Etapa '\+n\+': '\+label\+'"/.test(app),'etapa sem nome visível tem title e aria-label');
}

/* 6. Medida da parcela em português. */
{
  const ctx={};vm.createContext(ctx);
  vm.runInContext(fn(app,'_parseParcelaDim')+';'+fn(app,'_parcelaDimTexto')+';this.d=_parcelaDimTexto;',ctx);
  ok(ctx.d('6x2.5 m')==='6 × 2,5 m','6x2.5 m → 6 × 2,5 m');
  ok(ctx.d('2,5 X 10')==='10 × 2,5 m','maior lado primeiro');
  ok(ctx.d('6,5 x 2,5 m')==='6,5 × 2,5 m','6,5 x 2,5 m: as duas vírgulas (antes 6,5 × 2)');
  ok(ctx.d('2,5 x 6,5 m')==='6,5 × 2,5 m','2,5 x 6,5 m (antes 6 × 2,5)');
  ok(ctx.d('6,5x2,5')==='6,5 × 2,5 m','6,5x2,5 sem espaço');
  ok(ctx.d('livre')==='livre'&&ctx.d('')==='','texto não reconhecido fica como está');
  ok(/esc\(_parcelaDimTexto\(dim\)\)/.test(app),'cabeçalho do planejamento formata');
  ok(/dimTxt\(\(st\.protocolo\|\|\{\}\)\.tamanhoParcela\)/.test(cp),'croqui (SVG e cabeçalho) formata');
  ok(/id="seParcelaComp" value="'\+\(_pDim\?String\(_pDim\.comprimento\)\.replace\('\.',','\)/.test(app),'campo de edição com vírgula');
}

/* 7. Rótulos: maiúscula, nomes inteiros, sem repetição. */
{
  ok(/>‹ Anterior<\/button>/.test(app)&&/>Próximo ›<\/button>/.test(app)&&!/>‹ anterior</.test(app),'navegação da calculadora com maiúscula');
  ok(/rotulo:'Calculadora'/.test(app)&&!/>Calc<\/button>/.test(app),'"Calculadora", não "Calc"');
  ok(/aria-label="Análise de resultados">Resultados<\/button>/.test(app),'"Resultados" com nome completo no aria-label');
  ok(/esc\(focus\.marca\|\|'Próxima ação'\)/.test(app)&&!/title:'Próxima ação: /.test(app),'cartão sem "Próxima ação:" repetido');
  ok(/title:'Aplicação '\+next\.ev\.idx\+' de '\+next\.ev\.total/.test(app),'"Aplicação 2 de 3"');
  ok(/isQuadraLab\(r\.qid\)\)\?'Laboratório':''/.test(app),'quadra de laboratório na busca diz "Laboratório"');
}

console.log('test_uso8: '+n+' verificações ok');
