'use strict';
/* Segunda rodada de uso — bloco E: relatório, textos e rótulos que a pessoa lê. */
const assert=require('assert'),fs=require('fs');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
const R=require('../vendor/relatorio-core.js');

/* #49 Relatório: data, números, unidade, APL/AV, delineamento, responsável, forense, anexo */
ok(/^\d{2}\/\d{2}\/2027 \d{2}:\d{2}$/.test(R.brDataHora('2027-01-06T13:00:13.547Z')),'Gerado em sai em dd/mm/aaaa hh:mm');
ok(R.brNum(8.54400374531753)==='8,54'&&R.brNum(2.5999999999999996)==='2,6'&&R.brNum(48.40764331210191,1)==='48,4','médias com 2 casas e vírgula');
ok(R.varRotulo('Plantas com dano (%)','%')==='Plantas com dano (%)','unidade não dobra');
ok(R.varRotulo('Ovos','')==='Ovos','sem unidade não vira "()"');
ok(R.varRotulo('Desfolha','%')==='Desfolha (%)','unidade entra quando falta');
const st={id:'S1',codigo:'EST-1',desenho:'dbc',numRepeticoes:2,audit:[{user:'Ana Souza',ts:1}],
  tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true,dose:'0'},{id:'T2',produto:'AGX',dose:'1 L/ha'}],
  aplicacoes:[{id:'smxgesd40t5oqyrbqlh',data:'2026-12-09'},{id:'k2',data:'2026-12-17'}],
  avaliacoes:[{id:'auto_2026-12-16',data:'2026-12-16',variaveis:['Plantas com dano (%)']},{id:'auto_2026-12-08',data:'2026-12-08',variaveis:['Plantas com dano (%)']}]};
const proj={codigo:'EST-1',local:'Fazenda',quadra:'Q1',cultura:'Milho',alvo:'Lagarta',inicio:'2026-12-10',desenho:'Blocos ao acaso',finalizado:false,
  tratamentos:[{id:'T1',produto:'Testemunha',dose:'0',metodo:'',testemunha:true},{id:'T2',produto:'AGX',dose:'1 L/ha',metodo:''}],
  avaliacoes:[],resultados:[{avaliacao:'auto_2026-12-08',data:'2026-12-08',variavel:'Plantas com dano (%)',unidade:'%',tratamento:'T2',n:2,media:8.54400374531753,dp:2.5999999999999996,controle:48.40764331210191,eficacia:'previa'}]};
const c={generated:'2027-01-06T13:00:13.547Z',projection:proj,study:st,context:{},
  analysis:{jobs:[{jobKey:'__forense__|Plantas com dano (%)',variavel:'Plantas com dano (%)',modo:'forense'},{jobKey:'auto_2026-12-16|Plantas com dano (%)',avId:'auto_2026-12-16',date:'2026-12-16',variavel:'Plantas com dano (%)',modo:'analise'}],results:{}},
  forensics:{eventos:[{id:'e',achados:[{codigo:'leitura-menor-que-a-anterior'}]}]}};
const ss=R.sections(c,R.data(c));
const sec=t=>ss.find(s=>s.title===t);
const id=sec('Identificação e escopo').rows;const v=k=>(id.find(r=>r[0]===k)||[])[1];
ok(/^06\/01\/2027 /.test(v('Gerado em'))||/^0[67]\/01\/2027 /.test(v('Gerado em')),'Gerado em no relatório');
ok(v('Delineamento')==='Blocos ao acaso','delineamento por extenso, não "dbc"');
ok(/Ana Souza/.test(v('Responsável')),'responsável vem do histórico');
ok(v('Início')==='09/12/2026','início é a 1ª aplicação real');
const apl=sec('Aplicações e condução').rows;
ok(apl[0][0]==='APL 1'&&apl[0][1]==='09/12/2026'&&apl[1][0]==='APL 2','aplicações por número, data BR');
const avs=sec('Avaliações').rows;
ok(avs.some(r=>r[0]==='AV 1 (08/12/2026)'),'avaliação por número e data');
const res=sec('Resultados por tratamento e data').rows[0];
ok(/Prévia/.test(res[0])&&!/\(%\) \(%\)/.test(res[0]),'prévia rotulada, unidade sem duplicar');
ok(res[3]==='8,54'&&res[4]==='2,6'&&res[5]==='48,4%','números legíveis');
const fo=sec('Estatística e investigação forense').rows;
ok(/^Triagem forense ao longo do tempo · /.test(fo[0][0]),'forense sem "__forense__|"');
ok(/^AV 2 \(16\/12\/2026\) · /.test(fo[1][0]),'análise por AV, com data');
const tr=sec('Tratamentos e protocolo').rows;
ok(/testemunha/.test(tr[0][1])&&tr[0][2]==='—','testemunha marcada, sem dose "0"');
ok(R.campoRotulo(st,'/quadra/solo/analises/0/resultados/pH')==='Quadra › Solo › Análises › 1 › Resultados › pH','caminho legível');
ok(R.campoRotulo(st,'/aplicacoes/0/smxgesd40t5oqyrbqlh')==='Aplicações › 1 › APL 1','id de aplicação vira APL');
ok(R.valorRotulo('/eventos/0/achados/0/codigo','leitura-menor-que-a-anterior')==='Leitura menor que a anterior','código interno vira frase');
const anexo=sec('Anexo completo dos registros do estudo').rows;
ok(!anexo.some(r=>/^\//.test(r[0])),'anexo sem caminho JSON cru');
/* o pacote para R continua cru */
const rf=R.rFiles(c,R.data(c));ok(/\/study\//.test(rf.find(f=>f.nome==='metadados.csv').text),'R mantém caminhos');

/* #42/#63 dossiê e gráficos */
const ep=fs.readFileSync(__dirname+'/../estudo-pagina.js','utf8');
ok(/function varUn\(/.test(ep)&&/varUn\(rows\[0\]\.variavel,unit\(rows\[0\]\)\)/.test(ep),'eixo sem "(%) (%)"');
ok(/fact\('Parcela',medida\(p\.tamanhoParcela\)\)/.test(ep)&&/fact\('Início',inicioTexto\(st,s\)\)/.test(ep),'parcela e início reais');
ok(/function niceStep\(/.test(ep)&&!/v=lo\+\(hi-lo\)\*i\/4/.test(ep),'marcas de eixo redondas');
const ns=new Function(ep.match(/function niceStep\([^\n]+/)[0]+';return niceStep;')();
ok(ns(6.164,4)===2&&ns(100,5)===20&&ns(0.37,4)===0.1,'passos 1-2-2,5-5');
ok(/r\.eficacia==='previa'\?' · prévia'/.test(ep),'prévia na legenda do gráfico');
const ig=fs.readFileSync(__dirname+'/../integracoes.js','utf8');
ok(/Testemunha sem produto não é produto/.test(ig)&&/return \{ids:\[\],nome:/.test(ig),'testemunha fora de Produtos');
ok(/atualizadoEm:isoTimestamp\(ultimaMudanca\(st\)\)/.test(ig),'"Atualizado há" conta avaliação e aplicação');
ok(/Prévia \(antes da 1ª aplicação\)/.test(ig)&&/Prévia \(antes da 1ª aplicação\)/.test(fs.readFileSync(__dirname+'/../cliente.js','utf8')),'prévia nas tabelas do dossiê e do portal');
const K=require('../vendor/conhecimento-core.js');
ok(K.relatorioCliente({codigo:'E',tratamentos:[{id:'T1'}],resultados:[{tratamento:'T1',n:1,media:1,eficacia:'previa'}]}).resultados[0].eficacia==='previa','portal recebe a marca da prévia');

/* #64 Fontes sem id interno no texto da opção */
const fo2=fs.readFileSync(__dirname+'/../integracoes-fontes.js','utf8');
ok(!/e\(it\.nome\)\+' · '\+e\(it\.id\)/.test(fo2)&&/fonteItemId/.test(fo2),'seletor mostra nome; código só ao escolher');

/* #47 prancha com tipo Praga */
const pr=fs.readFileSync(__dirname+'/../prancha.html','utf8');
ok(/value="praga"/.test(pr)&&/praga: +\{rot:"Praga — dano ou infestação no campo"/.test(pr),'tipo Praga existe');
const re=new Function('return '+pr.match(/const _PRAGA_RE = (\/[^\n]+\/i);/)[1])();
ok(re.test('Plantas com dano (%) Lagarta-do-cartucho')&&!re.test('Ferrugem asiática'),'detecção de praga');
const _med=new Function('return '+pr.match(/const _MEDIDAS = (\/[^\n]+\/i);/)[1])();
ok(_med.test('Plantas com dano (%)'),'"Plantas com dano" não vira "Severidade"');
ok(_med.test('Percevejos/pano (nº)')&&_med.test('Pulgões/planta')&&!_med.test('Mancha angular'),'contagem de praga não vira "Severidade" (uso 7)');

/* #38–#40 ficha */
const app=fs.readFileSync(__dirname+'/../app.js','utf8');
ok(/function _r1t\(x\)/.test(app)&&/ctrl=\(_c!=null\)\?\(_r1t\(_c\)\+'%'\)/.test(app),'% ctrl com vírgula');
ok(/_avEhPrevia\(study,a\)\);\}\)\.sort/.test(app)&&/\(sem a prévia\)/.test(app),'AUDPC sem a prévia, como a prancha');
ok(/<span class="sd-meta-lbl">1ª aplicação<\/span><span>'\+esc\(isoToBR\(_apl1\|\|study\.dataInicio\)\)/.test(app),'cabeçalho com a 1ª aplicação real');
ok(/c\.sig!==_bioestatSignature\(study\)\) c=null/.test(app),'etapas leem só o cálculo da assinatura atual');
const vbr=new Function(app.match(/function _vBR\(v\)\{[^\n]+/)[0]+';return _vBR;')();
ok(vbr('5.7')==='5,7'&&vbr('10')==='10'&&vbr('—')==='—','média das subamostras com vírgula');
/* Prompts e mensagens (#22–#24, #44–#46) */
const mr=new Function('navigator',app.match(/function _msgRede\(err, oque\)\{[\s\S]*?\n\}/)[0]+';return _msgRede;')({onLine:true});
ok(/^Não consegui falar com o servidor — mapa de solo\./.test(mr(new TypeError('Failed to fetch'),'mapa de solo')),'"Failed to fetch" vira frase');
ok(/^function _formulario\(o, onOk\)/m.test(app)&&/^function _registrarDesvioGravar\(/m.test(app),'desvio por formulário, não prompt()');
ok(!/[^.\w]prompt\(/.test(app.match(/function seEscadaAbrir\(\)\{[\s\S]*?\n\}/)[0].replace(/\/\*[\s\S]*?\*\//g,'')),'escada de doses sem prompt()');
const pa=fs.readFileSync(__dirname+'/../protocolo-avaliacoes.js','utf8');
const tp=new Function(pa.match(/function tipoPeloNome\(n\)\{[\s\S]*?return 'numero';\}/)[0]+';return tipoPeloNome;')();
ok(tp('Plantas com dano (%)')==='pct'&&tp('Mortos/total')!=='pct','tipo da variável pelo nome');
const brf=new Function(pa.match(/function br\(d\)\{[^\n]+/)[0]+';return br;')();
ok(brf('2026-12-09')==='09/12/2026','datas do protocolo em dd/mm/aaaa');
ok(/placeholder="Buscar quadra, estudo, alvo, produto, local, pessoa ou data…"/.test(fs.readFileSync(__dirname+'/../index.html','utf8')),'busca diz o que encontra');
/* Verificação no app: anexo do relatório ainda tinha ponto e ação crua */
ok(R.valorRotulo('/quadra/solo/analises/0/resultados/B','0.25')==='0,25'&&R.valorRotulo('/x/perFrasco','1779.555')==='1779,555','anexo: número com vírgula');
ok(R.valorRotulo('/x/desvioPct','1.4210854715202004e-14')==='0','anexo: resíduo de ponto flutuante vira 0');
ok(R.valorRotulo('/audit/3/action','aplicacao.memoriaCalculo')==='Memória de cálculo'&&R.campoRotulo({},'/audit/3/action')==='Histórico › 4 › Ação','anexo: ação da trilha com nome');
ok(R.valorRotulo('/x/versao','1.2.3')==='1.2.3'&&R.valorRotulo('/x/codigo','EST-2026-0915')==='EST-2026-0915','anexo: códigos e versões intactos');
ok(/\(estado\.andamento \? 'estudos ' : 'estudos finalizados '\)/.test(fs.readFileSync(__dirname+'/../conhecimento-canonico.js','utf8')),'Entre estudos: "dois ou mais estudos"');
ok(/Mortalidade acumulada caiu '\+_mq\.length/.test(app)&&/function _bioPainelPotter[\s\S]{0,1800}_mortalidadeQuedas\(study\)/.test(app),'#56: cartão do Potter avisa queda da mortalidade acumulada');
const swt=fs.readFileSync(__dirname+'/../sw.js','utf8'),eix=fs.readFileSync(__dirname+'/../estatistica/index.html','utf8');
ok(swt.indexOf('./estatistica/app.js?v='+eix.match(/app\.js\?v=([\w-]+)/)[1]+"'")>0,'sw guarda a mesma versão do motor que a página carrega');
const stA={avaliacoes:[{id:'a1',data:'2026-12-09'},{id:'a2',data:'2027-01-06'}]};
ok(R.valorRotulo('/x/jobKey','__forense__|Plantas com dano (%)',stA)==='Triagem forense ao longo do tempo · Plantas com dano (%)','anexo: jobKey forense legível');
ok(R.valorRotulo('/x/jobKey','auto_2027-01-06|Lagartas vivas por planta',stA)==='AV 2 (06/01/2027) · Lagartas vivas por planta'&&R.valorRotulo('/x/avId','auto_2027-01-06',stA)==='AV 2 (06/01/2027)','anexo: avaliação automática pela data');
ok(R.valorRotulo('/x/modo','analise',stA)==='Análise'&&R.valorRotulo('/x/estado','pendente',stA)==='Pendente','anexo: modo e estado com nome');
ok(/^\d\d\/\d\d\/\d{4} \d\d:\d\d$/.test(R.valorRotulo('/audit/2/ts','1796837467433',stA))&&R.valorRotulo('/x/n','1796837467433',stA)==='1796837467433','anexo: carimbo ts vira data e hora; outros números não');
console.log('test_uso2_textos: '+n+' verificações ok');
