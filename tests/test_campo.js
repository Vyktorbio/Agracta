'use strict';
/* Uso em campo real (fazenda nova, offline, semanas de ensaio): o que
   apareceu e foi corrigido. */
const assert=require('assert'),fs=require('fs');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
const rd=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
const app=require('./_fonte_app.cjs')(),css=rd('styles.css'),vis=rd('agracta-visual.css'),cro=rd('croqui-parcelas.js'),rec=rd('aplicacoes-recolhiveis.js');
const fn=(src,name)=>{const i=src.indexOf('function '+name+'(');assert.ok(i>=0,name);let d=0,j=src.indexOf('{',i);for(;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'&&--d===0)break;}return src.slice(i,j+1);};

/* Feriados nacionais (agenda-core) */
const AG=require('../vendor/agenda-core.js');
ok(AG.pascoa(2026)==='2026-04-05'&&AG.pascoa(2027)==='2027-03-28','Páscoa (Meeus)');
ok(/Carnaval/.test(AG.feriado('2027-02-08'))&&/Carnaval/.test(AG.feriado('2027-02-09')),'Carnaval móvel');
ok(/Sexta/.test(AG.feriado('2026-04-03'))&&/Corpus/.test(AG.feriado('2026-06-04')),'Sexta-feira Santa e Corpus Christi');
ok(/Natal/.test(AG.feriado('2026-12-25'))&&/Confraterniza|Ano/.test(AG.feriado('2027-01-01')),'fixos');
ok(!AG.feriado('2023-11-20')&&AG.feriado('2024-11-20'),'Consciência Negra só a partir de 2024');
ok(AG.diaSemExpediente('2026-12-27')==='domingo'&&!AG.diaSemExpediente('2026-12-26')&&!AG.diaSemExpediente('2026-12-28'),'domingo sim, sábado não');

/* Assistente: aviso de avaliação/aplicação em feriado */
ok(/function _seFeriadosTexto\(/.test(app)&&/id="seAplFeriados"/.test(app)&&/id="seAvalFeriados"/.test(app),'assistente avisa feriado');
ok(/Ajuste a data ou o intervalo, ou confirme que haverá equipe/.test(app),'texto do aviso');
ok(/ag-feriado/.test(app)&&/agc-dia\.feriado/.test(vis),'agenda e calendário marcam feriado');

/* Avaliação vazia reprogramada: nem data futura, nem hora, nem assinatura */
const sav=fn(app,'saveAvaliacao');
ok(/if\(_temLeitura && _vdEl/.test(sav),'confirmação de data futura só com leitura');
ok(/_temLeitura && typeof openRubrica==='function'/.test(sav),'assinatura só com leitura');
ok(/_temLeitura && !av\.hora/.test(sav)&&/if\(!_temLeitura && _autoAntes && av\.hora===_horaAntes\)\{ delete av\.hora;/.test(sav),'hora automática só com leitura');
ok(/hora:av\.hora\|\|''/.test(fn(app,'_avBaseDe'))&&/Hora: /.test(fn(app,'_avTrilhaResumo')),'trilha registra mudança de hora');

/* Clima: fim manual e exportação */
const ci=new Function(fn(app,'_aplClimaIni')+';return _aplClimaIni;')();
ok(ci({inicio:{clima:{temp:27}}}).temp===27,'início da estação');
const man=ci({condicoes:{temp:'27',umidade:'68',vento:'6'}});
ok(man.fonte==='manual'&&+man.temp===27&&+man.umidade===68,'sem estação: campos manuais');
ok(/Condições no fim/.test(fn(app,'_aplMarcarSeguir')),'fim sem rede pede condições');

/* Autosave com teto: digitação rápida não adia a gravação para sempre */
ok(/_avGravaDesde/.test(fn(app,'_avGravaLocalLogo'))&&/4000/.test(fn(app,'_avGravaLocalLogo')),'grava no máximo em 4 s');

/* Canto da quadra pelo GPS */
ok(/function drawCantoGps\(/.test(app)&&/function drawDesfazerPonto\(/.test(app),'GPS e desfazer');
ok(/do último canto/.test(fn(app,'drawCantoGps')),'recusa canto repetido');

/* Folha alta da avaliação alcançável no celular; selo offline abaixo das folhas */
ok(/:is\(#eeOvl,#seOvl\)\.se-overlay\{align-items:flex-start!important\}/.test(vis)&&/:is\(#eePnl,#sePnl\)\.se-panel\{margin-top:auto!important\}/.test(vis),'folha da avaliação rola até o topo');
ok(/#cloudBadge\.cb-offline\{z-index:950!important\}/.test(css),'selo offline não cobre o SALVAR');

/* PARCELA PERDIDA */
const AV=require('../vendor/avaliacao-core.js');
const st={numRepeticoes:2,tratamentos:[{id:'T1'},{id:'T2'}],parcelasPerdidas:[{key:'T2R2',desde:'2026-11-27',motivo:'trator'}]};
const notas={T1R1:{X:1},T1R2:{X:2},T2R1:{X:3}};
const depois={data:'2026-12-04',variaveis:['X'],notas}, antes={data:'2026-11-20',variaveis:['X'],notas};
ok(AV.perdida(st,{key:'T2R2'},depois)&&!AV.perdida(st,{key:'T2R2'},antes),'vale a partir da data');
ok(AV.avaliacao(st,depois).complete&&AV.avaliacao(st,depois).parcelas.perdidas===1,'perdida não deixa a avaliação parcial');
ok(!AV.avaliacao(st,antes).complete&&AV.pendentes(st,antes).length===1,'antes da perda continua pendente');
ok(AV.pendentes(st,depois).length===0,'sai das pendências');
const st2=JSON.parse(JSON.stringify(st)); st2.parcelasPerdidas[0].desfeitaEm='2026-12-05T10:00:00Z';
ok(!AV.perdida(st2,{key:'T2R2'},depois),'desfeita volta ao ensaio');
global.window=global; global.AvaliacaoCore=AV;
const PC=require('../vendor/pendencias-core.js');
ok(PC.parcelasPendentes(st,depois,{}).length===0,'pendencias-core pula perdida');
ok(/AvaliacaoCore\.perdida\(_avStudy\(\),rw,_avRefPerda\(\)\)\)return;/.test(fn(app,'_avAutoSteps')),'modo automático pula perdida');
ok(/function avParcelaPerdida\(/.test(app)&&/parcela_perdida/.test(app)&&/Esta parcela tem leituras nesta avaliação/.test(app),'marcar perdida pede motivo, audita e não apaga leitura');
ok(/function avParcelaRecuperar\(/.test(app)&&/desfeitaEm=new Date/.test(app),'desfazer fica na trilha');
ok(/perdida:'Perdida'/.test(cro)&&/'perdida'/.test(cro),'croqui físico mostra perdida');

/* Continuar avaliação: primeira sub-amostra vazia, não a amostra 1 */
ok(/if\(vazio>=0\) idx=vazio;/.test(fn(app,'avCroquiSelect')),'retoma na primeira sub-amostra vazia');

/* "Falta 1 parcela" */
ok(/\(pend\.length===1\?'Falta ':'Faltam '\)/.test(rd('vendor/pendencias-core.js')),'pendencias: singular');
ok(/\(n>1\?'Faltam ':'Falta '\)/.test(app),'cartão Hoje: singular');

/* Chuva do pluviômetro (fazenda sem estação) */
ok(/function posManual\(/.test(app)&&/fonte:'pluviometro'/.test(app),'chuva manual');
ok(/Anotar chuva \(pluviômetro\)/.test(fn(app,'posBlocoHtml')),'botão sem estação');
ok(/pos-lavou/.test(rec)&&/chuva logo depois/.test(rec),'aplicação recolhida avisa a lavagem');

/* Colheita: produtividade */
const pc=new Function(fn(app,'_pctCtrl')+';return _pctCtrl;')();
ok(Math.abs(pc(2900,3770,'maior','numero')-30)<1e-9,'produtividade: ganho sobre a testemunha');
ok(pc(2900,3770,'maior','pct')===null,'pct maior segue Abbott limitado');
ok(/ganho sobre a testemunha/.test(app),'rótulo do ranking');
const re=new Function(app.match(/var _AV_MAIOR_MELHOR=[^;]+;/)[0]+';return _AV_MAIOR_MELHOR;')();
ok(re.test('Produtividade (kg/ha)')&&re.test('Peso de 100 grãos (g)')&&!re.test('Ferrugem asiática'),'sentido maior pelo nome');
ok(/if\(window\._avColTipo==='numero' && !window\._avColSubTocado\) o\.sub=1;/.test(app),'medida livre começa com 1 sub-amostra');

/* Versões */
const idx=rd('index.html'),sw=rd('sw.js');
/* Versões amarradas entre si, não a um número: o número fixo quebrava a cada publicação. */
(function(){var va=(idx.match(/app\.js\?v=(\d+)/)||[])[1],vc=(sw.match(/agracta-app-v(\d+)/)||[])[1];
ok(va&&+va>=258&&sw.indexOf('app.js?v='+va)>=0&&vc&&+vc>=418&&rd('pwa-update.js').indexOf('sw.js?v='+vc)>=0,'versões');})();
console.log('test_campo: '+n+' ok');
