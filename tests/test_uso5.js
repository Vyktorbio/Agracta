/* Uso 5 — varredura de todos os menus e um estudo grande com cenas incomuns
 * (10 tratamentos × 6 repetições, mistura de tanque, duas testemunhas, escala 0–9).
 * Cada bloco trava um achado desta rodada. */
const assert=require('assert'),fs=require('fs'),vm=require('vm');
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('styles.css','utf8');
const fn=(src,name)=>{const i=src.indexOf('function '+name+'(');assert.ok(i>=0,name);let d=0,j=src.indexOf('{',i);for(;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'&&--d===0)break;}return src.slice(i,j+1);};
const ctx={console};vm.createContext(ctx);
['_nP','_gpsErroTexto','_numBR','_avEscalaDoNome','_seTratMisturaNua','_seTratMisturaComUnidade'].forEach(n=>vm.runInContext(fn(app,n),ctx));

/* 1. Plurais: "3 avaliações", "1 avaliação" — não "avaliação(ões)". */
assert.equal(ctx._nP(1,'avaliação','avaliações'),'avaliação');
assert.equal(ctx._nP(3,'avaliação','avaliações'),'avaliações');
assert.equal(ctx._nP(0,'parcela','parcelas'),'parcelas');
assert.ok(!/' avaliação\(ões\)|' aplicação\(ões\)|' valor\(es\) lançado/.test(app),'sem "(ões)" nas frases convertidas');

/* 2. GPS: a causa em português, não "Timeout expired (precisa de https/app)". */
assert.match(ctx._gpsErroTexto({code:1}),/sem permissão/);
assert.match(ctx._gpsErroTexto({code:3}),/sem sinal/);
assert.match(ctx._gpsErroTexto({code:2}),/indisponível/);
assert.ok(!/precisa de https\/app/.test(app),'mensagem antiga do GPS saiu');

/* 3. Menu: Esc fecha os painéis, "Meu nome" usa o formulário do app, Armazenamento
      soma linhas de mesmo rótulo e Backups mostram o ano quando não é o corrente. */
assert.match(fs.readFileSync('mapa-inicio.js','utf8'),/body>div\[id\$="Modal"\],body>div\[id\$="Ovl"\]/);
assert.match(fn(app,'definirMeuNome'),/_formulario\(/);
assert.match(fn(app,'openArmazenamento'),/_porRot/);
assert.match(app,/getFullYear\(\)===new Date\(\)\.getFullYear\(\)/);

/* 4. Visual: Planilhas legível no tema escuro, "Ir até" não cobre as folhas,
      T1…T10 legível no tema claro. */
assert.match(css,/\.ndvi-modal-box\{background:var\(--surface/);
assert.match(css,/body:has\(\.se-overlay\.open\) #navHud/);
assert.match(css,/html\.light \.se-trat-id\{color:#1d7f4e\}/);

/* 5. Agenda: com dois estudos na mesma quadra, o lembrete diz de qual estudo é. */
assert.match(fn(app,'_agItemHtml'),/e\.study\.codigo,e\.study\.nome/);

/* 6. Mistura de tanque: "0,5 + 0,4" com L/ha escolhido vira "0,5 L/ha + 0,4 L/ha";
      parte que já tem unidade fica; o seletor não trava a mistura de números soltos. */
assert.equal(ctx._seTratMisturaNua('0,5 + 0,4'),true);
assert.equal(ctx._seTratMisturaNua('0,5 L/ha + 0,4 L/ha'),false);
assert.equal(ctx._seTratMisturaComUnidade('0,5 + 0,4','L/ha'),'0,5 L/ha + 0,4 L/ha');
assert.equal(ctx._seTratMisturaComUnidade('1,5 + 0,2%','L/ha'),'1,5 L/ha + 0,2%');
assert.match(fn(app,'_seTratUnidadeSelect'),/atual===null&&!_seTratMisturaNua\(t\.dose\)/);

/* 7. Planilhas de estudo grande: o painel avisa e desliga o que não cabe; Baixar
      recusa mais de 4 repetições em vez de cortar E e F; Copiar leva todas. */
const painel=fn(app,'showStudyWorkbookFormats');
assert.match(painel,/_agrNaoCabe=\(_nT>7\|\|_nR>4\)/);
assert.match(painel,/_sinNaoCabe=\(_nT>9\)/);
assert.match(app,/espaço para até 4 repetições \(o estudo tem/);
assert.ok(!/Use o modelo Agracta para estudos maiores/.test(app),'Sinergista não manda mais para um modelo que também não cabe');
const modelo=fn(app,'buildStudyModelo');
assert.match(modelo,/_nRp=Math\.max\(4,reps\)/);
assert.match(modelo,/for\(var rp=1;rp<=_nRp;rp\+\+\)/);

/* 8. Escala com a faixa no nome: "(0–9)" vale quando não há configuração. */
assert.deepEqual(JSON.parse(JSON.stringify(ctx._avEscalaDoNome('Mancha-alvo (0–9)'))),{min:0,max:9});
assert.deepEqual(JSON.parse(JSON.stringify(ctx._avEscalaDoNome('Fitotox 1 a 9'))),{min:1,max:9});
assert.equal(ctx._avEscalaDoNome('Desfolha (%)'),null);
vm.runInContext(fn(app,'_avCfg'),Object.assign(ctx,{_avTipo:()=>'escala'}));
let c=ctx._avCfg({},'Mancha-alvo (0–9)');assert.equal(c.escalaMax,9);assert.equal(c.escalaMin,0);
c=ctx._avCfg({varcfg:{'Mancha-alvo (0–9)':{escalaMax:5}}},'Mancha-alvo (0–9)');assert.equal(c.escalaMax,5,'configuração explícita continua mandando');
c=ctx._avCfg({},'Nota de escala');assert.equal(c.escalaMax,4,'sem faixa no nome, o padrão continua 0–4');

/* 9. Dossiê: "(nº)" é a unidade da contagem; escala segue índice (%). */
const ig=fs.readFileSync('integracoes.js','utf8');const ictx={};vm.createContext(ictx);vm.runInContext(fn(ig,'_unNome'),ictx);
assert.equal(ictx._unNome('Percevejos/pano (nº)','contagem'),'nº');
assert.equal(ictx._unNome('Mancha-alvo (0–9)','escala'),'');
assert.equal(ictx._unNome('Produtividade (kg/ha)','numero'),'kg/ha');
const ep=fs.readFileSync('estudo-pagina.js','utf8');assert.match(ep,/function tipoRot\(r\)/);assert.ok(!/·\s*numero\s*·/.test(ep));

console.log('Uso 5: plurais, GPS, menus, temas, agenda, mistura de tanque, planilhas 10×6, escala 0–9 e unidades do dossiê OK.');
