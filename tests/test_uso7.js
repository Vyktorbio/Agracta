/* Uso 7 — o que ainda não tinha sido usado: dossiê na mesa, Ver no campo 3D,
 * gráficos, clima completo, drone, importar planilha, impressão, satélites e
 * Embrapa, estatística. Cada bloco trava um achado desta rodada, pelo
 * comportamento sempre que a função dá para rodar isolada. */
const assert=require('assert'),fs=require('fs'),vm=require('vm');
const rd=f=>fs.readFileSync(f,'utf8');
const app=require('./_fonte_app.cjs')(),c3=rd('campo-3d.js'),ep=rd('estudo-pagina.js'),pr=rd('prancha.html');
const fn=(src,name)=>{const i=src.indexOf('function '+name+'(');assert.ok(i>=0,name);let d=0,j=src.indexOf('{',i);for(;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'&&--d===0)break;}return src.slice(i,j+1);};
let n=0; const ok=(c,m)=>{assert.ok(c,m);n++;};

/* 1. Ver no campo abre na última avaliação COM valor, não na última agendada. */
{
  const ctx={};vm.createContext(ctx);
  vm.runInContext(fn(c3,'instanteInicial')+';this.f=instanteInicial;',ctx);
  const leValor=(av,t,r,v)=>(av.vals||{})[t+r]==null?null:av.vals[t+r];
  ctx.leValor=leValor;
  const m={variavel:'v',grade:[{tratId:'T1',rep:1},{tratId:'T2',rep:1}],avs:[
    {daa:-2,av:{vals:{T11:3}}},{daa:3,av:{vals:{T21:1}}},{daa:10,av:{vals:{}}}]};
  ok(ctx.f(m)===3,'abre em 3 DAA (10 DAA está vazia)');
  m.avs.forEach(x=>x.av.vals={}); ok(ctx.f(m)===10,'sem nenhum valor, fica na última');
  ok(ctx.f({avs:[],grade:[]})===0,'sem avaliação, 0');
  ok(/estado\.t=instanteInicial\(modelo\(estado\.st,estado\.variavel/.test(c3),'trocar a variável também vai para a última com valor');
}

/* 2. DAA da 1ª aplicação feita, igual ao _pranchaBase do app. */
{
  const ctx={};vm.createContext(ctx);
  vm.runInContext(fn(c3,'baseDAA')+';this.b=baseDAA;',ctx);
  ok(ctx.b({dataInicio:'2026-12-26',aplicacoes:[{data:'2027-01-04'},{data:'2026-12-28'}]})==='2026-12-28','3D: 1ª aplicação');
  ok(ctx.b({dataInicio:'2026-12-26',aplicacoes:[]})==='2026-12-26','3D: sem aplicação, início previsto');
  ok(!/diasEntre\(st\.dataInicio/.test(c3),'3D não conta mais do início previsto');
  const c2={};vm.createContext(c2);
  vm.runInContext(fn(ep,'baseDAA')+';this.b=baseDAA;',c2);
  ok(c2.b({aplicacoes:[{data:'2026-12-28'}]},{inicio:'2026-12-26'})==='2026-12-28','dossiê: 1ª aplicação');
  ok(/daa\(baseDAA\(st,s\),ultima\.data\)/.test(ep),'destaque do dossiê usa a mesma base');
}

/* 3. Prancha: contagem de praga com o próprio nome, sem "(%)"; marcas redondas. */
{
  const med=new Function('return '+pr.match(/const _MEDIDAS = (\/[^\n]+\/i);/)[1])();
  ok(med.test('Percevejos/pano (nº)')&&med.test('Pulgões/planta')&&med.test('Plantas com dano (%)'),'contagem é medida');
  ok(!med.test('Mancha angular')&&!med.test('Ferrugem asiática'),'alvo de doença continua virando Severidade');
  ok(/const USUF = \(PCT_VAR && /.test(pr)&&!/eixoSev:`\$\{MED\.pt\} \(%\)`/.test(pr),'eixo só leva (%) quando a variável é %');
  const ctx={};vm.createContext(ctx);
  vm.runInContext(fn(pr,'passoEixo')+';this.p=passoEixo;',ctx);
  ok(ctx.p(84)===10&&ctx.p(43)===5&&ctx.p(100)===10&&ctx.p(6)===1&&ctx.p(132)===20,'passo redondo');
  ok(Math.ceil(84/ctx.p(84))*ctx.p(84)===90,'teto 85 vira 90 com marcas de 10');
  ok((pr.match(/const nDiv = Math\.max\(1, Math\.round\(topoY \/ passoEixo\(topoY\)\)\);/g)||[]).length===2,'as duas folhas de barras usam o passo');
}

/* 4. Impressão do dossiê: html/body soltam a altura travada do mapa. */
ok(/@media print\{html:has\(\.ep-page\),html:has\(\.ep-page\) body\{height:auto!important;max-height:none!important;overflow:visible!important\}/.test(rd('estudo-pagina.css')),'dossiê imprime inteiro');

/* 5. Clima completo: fecha o cartão pequeno e o Esc fecha a página. */
ok(/climaPanel[\s\S]{0,80}style\.display==='block'[\s\S]{0,60}toggleClima\(\)/.test(fn(rd('clima-pagina.js'),'abrir')),'abrir a página fecha o cartão');
ok(/climaPaginaOvl[\s\S]{0,120}fecharClimaPagina\(\)/.test(rd('mapa-inicio.js')),'Esc fecha a página do clima');

/* 6. Drone: estudo só de drone sem a seção de barra; plural de passada. */
{
  const h=fn(app,'calcBarraHtml');
  ok(/_trB\.every\(function\(t\)\{ return tratMetodo\(_stB,_qB,t\)==='drone'; \}\)\) return '';/.test(h),'barra some quando todos são drone');
  ok(!/passada\(s\)/.test(rd('calculadora-drone.js')),'sem "passada(s)"');
}

/* 7. Importar planilha: tem porta, lê planilha comum e não cria estudo vazio. */
{
  ok(/onclick="openImportProtocolo\(\\''\+_jsArg\(id\)\+'\\'\)"[^>]*>Planilha<\/button>/.test(app),'botão PLANILHA na quadra');
  const ctx={};vm.createContext(ctx);
  vm.runInContext(['_impNorm','_protoEmpty','_protoCelula','_protoDoseUnidade','_protoDose','_protoLinhaPulada','_impTratamentos'].map(f=>fn(app,f)).join(';')+';this.t=_impTratamentos;',ctx);
  const r=ctx.t([['Número de Estudo:','X'],[],['Tratamentos','Nome comercial','Dose (L/ha)'],['T1','Testemunha','-'],['T2','Fungicida X','0,5'],['T3','Fungicida Y','0,6 kg/ha']]);
  ok(r.rows.length===3,'lê T1..T3');
  ok(r.rows[1].produto==='Fungicida X'&&r.rows[1].dose==='0,5 L/ha','produto da coluna Nome comercial e unidade do cabeçalho');
  ok(r.rows[0].dose===''&&r.rows[2].dose==='0,6 kg/ha','"-" vira vazio; dose com unidade fica como está');
  const casa=ctx.t([['Nº','Tratamentos','Dose'],['1','Testemunha',''],['2','Produto A','1 L/ha']]);
  ok(casa.rows.length===2&&casa.rows[1].produto==='Produto A','o modelo da casa continua lido');
  ok(/if\(!tr\.length\)\{ alert\('Não li nenhum tratamento/.test(fn(app,'_impCriar')),'0 tratamentos não cria estudo');
  ok(/TextDecoder\('utf-8',\{fatal:true\}\)[\s\S]*windows-1252/.test(fn(app,'_impLerArquivo')),'CSV decodificado (UTF-8, recuo 1252)');
}

/* 8. Satélites e Embrapa: erro de rede em português. */
ok(/Sem internet agora: as consultas da Embrapa precisam de conexão/.test(rd('agroapi.js')),'Embrapa offline');
{
  const s=rd('satelites.js');const ctx={navigator:{onLine:true}};vm.createContext(ctx);
  vm.runInContext(fn(s,'msgErro')+';this.m=msgErro;',ctx);
  ok(!/fetch/i.test(ctx.m(new TypeError('Failed to fetch'))),'Failed to fetch traduzido');
  ok(ctx.m(new Error('Camada sem dados neste período.'))==='Camada sem dados neste período.','mensagem própria passa');
  ctx.navigator.onLine=false; ok(/Sem internet/.test(ctx.m(new Error('x'))),'offline explícito');
}

/* 9. Estatística: concordância de número, sem "(s)". */
{
  const ea=rd('estatistica/app.js');
  const ctx={};vm.createContext(ctx);vm.runInContext(ea.match(/function pl\([^\n]+/)[0]+';this.pl=pl;',ctx);
  ok(ctx.pl(1,'linha','linhas')==='linha'&&ctx.pl(2,'linha','linhas')==='linhas'&&ctx.pl('1','a','b')==='a','pl()');
  const vis=ea.split('\n').filter(l=>/[a-zà-ú]\((s|es|is|ões)\)(?=[ ,.\/`'"])/.test(l)&&!/^\s*(\/\/|\/\*|\*)/.test(l));
  ok(vis.length===0,'estatistica/app.js sem "(s)": '+vis.slice(0,2).join(' | '));
  ['forense.py','anova.py','doseresponse.py'].forEach(f=>{const py=rd('estatistica/bioengine/'+f);
    const linhas=py.split('\n').filter(l=>/"[^"]*[a-zà-ú]\((s|es|is|ões)\)(?=[ ,.\/"])/.test(l)&&!/^\s*#/.test(l));
    ok(linhas.length===0,f+' sem "(s)" em texto: '+linhas.slice(0,2).join(' | '));});
  ok(!/menor\(es\)/.test(app),'aviso de leitura menor sem "(es)"');
}

/* 10. Quadra: copiar estudo com área de toque decente. */
ok(/aria-label="Copiar estudo '\+esc\(code\)\+'"[^>]*min-width:40px;min-height:36px/.test(app),'copiar estudo 40×36');

console.log('test_uso7: '+n+' verificações ok');
