/* Uso 6 — tudo o que não é estudo: navegação, usabilidade, textos e botões.
 * Cada bloco trava um achado desta rodada. */
const assert=require('assert'),fs=require('fs'),vm=require('vm');
const app=require('./_fonte_app.cjs')(),css=fs.readFileSync('styles.css','utf8'),mi=fs.readFileSync('mapa-inicio.js','utf8');
const fn=(src,name)=>{const i=src.indexOf('function '+name+'(');assert.ok(i>=0,name);let d=0,j=src.indexOf('{',i);for(;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'&&--d===0)break;}return src.slice(i,j+1);};

/* 1. Alvos de toque: os × dos painéis tinham 10–21 px. */
assert.match(css,/\.ag-pnl-x,\.it-x,\.ag-close\{min-width:40px;min-height:40px/);
assert.match(css,/\.gr-x,\.measure-x\{min-width:40px;min-height:40px/);
['avalRecModal','chModal','integModal','armModal','bkpModal'].forEach(m=>assert.ok(app.indexOf('<button class="ag-pnl-x" aria-label="Fechar" onclick="document.getElementById(\\\''+m+'\\\')')>=0,m+' com × grande e nomeado'));
assert.match(app,/\.solo-rf\{[^}]*min-height:34px/);
assert.match(fs.readFileSync('agracta-visual.css','utf8'),/#climaChip::before\{content:"";position:absolute;inset:-4px 0 -10px\}/);   /* 30 px + 14 = 44 px de toque */
assert.match(app,/\.croqui-x\{[^}]*min-width:40px/);

/* 2. Esc: fecha Clima, Notas no mapa e o painel da quadra (só leitura), mas não por
      baixo de uma folha de estudo aberta. */
assert.match(mi,/climaPanel[\s\S]*toggleClima/);
assert.match(mi,/notasMapaPanel[\s\S]*AgNotasLocal\.fechar/);
assert.match(mi,/dOvl[\s\S]*!d\.querySelector\('\.sd-overlay\.open,\.se-overlay\.open,dialog\[open\]'\)[\s\S]*closeDetail/);
assert.match(fn(app,'buildEditPanel'),/AgNotasLocal\.fechar\(\)/,'Editar quadras fecha as Notas no mapa');

/* 3. Avisos no painel do app, não em alert(): instalar e local criado, com o
      caminho de hoje ("Mapa", não "Ferramentas do mapa (o botão de camadas)"). */
assert.match(fn(app,'_avisoApp'),/_formulario\(\{titulo:titulo, texto:texto, ok:'Entendi', semCancelar:true/);
assert.match(fn(app,'_formulario'),/o\.texto[\s\S]*white-space:pre-line/);
assert.match(fn(app,'_formulario'),/o\.semCancelar\?'':/);
assert.ok(!/alert\('Instalar no Android/.test(app));
assert.ok(!/Ferramentas do mapa \(o botão de camadas\)/.test(app));
assert.match(fn(app,'installApp'),/display-mode: standalone/);

/* 4. Busca de endereço: vazio e sem internet respondem. */
const geo=fn(app,'geocodeGo');
assert.match(geo,/Digite um endereço ou cidade para buscar/);
assert.match(geo,/navigator\.onLine===false/);

/* 5. Textos: acentos no "Copiar" do estudo e no banco de itens; sem "(s)". */
['Estudo (código)','Descrição','Início','Repetições','MATRIZ DE RESULTADOS (tratamento × repetição)','RESUMO — média por avaliação','ESTATÍSTICA — comparação de médias','sem variação residual: teste F não calculável'].forEach(t=>assert.ok(app.indexOf(t)>=0,t));
assert.ok(!/' ja digitado'/.test(app)&&app.indexOf("' já digitado'")>=0);
assert.ok(app.indexOf("parcela(s) cada")<0);
assert.ok(app.indexOf('>Desagrupar</button>')>=0,'localidade: "Desagrupar", não "Desfazer"');

/* 6. Armazenamento: nenhuma chave do app aparece crua. */
const AC=require('../vendor/armazenamento-core.js');
['agracta-calc-barra-smxgea3q9sk7o7o6vaa','agracta-perfil-equip-v1','agracta-qualquer-coisa-nova','iracema-x'].forEach(k=>assert.notEqual(AC.classificar(k).rotulo,k,k));
assert.equal(AC.classificar('agracta-perfil-equip-v1').rotulo,'Perfis de equipamento');
assert.equal(AC.classificar('outro-site-chave').rotulo,'outro-site-chave','chave de fora do app continua com o próprio nome');

/* 7. Resultados: abas numa linha que rola no celular; cartões com o início real. */
assert.match(fs.readFileSync('integracoes.css','utf8'),/\.con-shell nav\{flex-wrap:nowrap;overflow-x:auto/);
assert.match(fs.readFileSync('integracoes.js','utf8'),/Início previsto em/);
assert.match(app,/início previsto /);

/* 8. Painel das notas: título claro sobre o painel sempre escuro (não var(--text)). */
assert.match(app,/\.croqui-title\{[^}]*color:#e8efe9/);

/* 9. Resultados: cartão de atrasados legível no escuro, selo sem quebra, laboratório sem "· data" solto. */
{const ic=fs.readFileSync('integracoes.css','utf8'),ij=fs.readFileSync('integracoes.js','utf8');
 assert.match(ic,/html:not\(\.light\) \.con-overlay \.con-resumo>div\.alerta\{/);
 assert.match(ic,/\.con-selo\{[^}]*white-space:nowrap/);
 assert.match(ij,/\[rotulo\(x\.s\.ambiente==='laboratorio'\?\(x\.s\.labTipo\|\|'Laboratório'\):x\.s\.cultura\),dataBR\(x\.av\.data\)\]\.filter\(Boolean\)/);
 /* 10. Ficha: um botão de protocolo e sem "Próxima atividade" repetindo a próxima ação. */
 assert.match(app,/if\(ne && !_fin && !_studyWorkflowHtml\.mostrouEvento\)/);
 assert.match(fs.readFileSync('protocolo-menu.js','utf8'),/nb\.innerHTML = [^\n]*'<span>Protocolo<\/span>';[\s\S]{0,300}b\.style\.setProperty\('display', 'none', 'important'\)/);}

/* 11. Mapa: um carregador AMD na página não impede o Leaflet de criar L (v451 não abria no iPhone). */
{const ix=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8');
 const i=ix.indexOf("w.define=undefined"),j=ix.indexOf('vendor/leaflet.js?v=2'),k=ix.indexOf('Leaflet.ImageOverlay.Rotated.js?v=2'),r=ix.indexOf('w.define=w.__agAmd');
 assert.ok(i>0&&i<j&&j<k&&k<r,'define escondido só durante o Leaflet');
 assert.match(ix,/agracta-leaflet-recarga/);
 ['vendor/leaflet.js?v=2','vendor/leaflet-rotate.js?v=2','vendor/Leaflet.ImageOverlay.Rotated.js?v=2'].forEach(f=>assert.ok(sw.includes("'./"+f+"'"),f));
 assert.match(fs.readFileSync('vendor/Leaflet.ImageOverlay.Rotated.js','utf8'),/if \(typeof L !== 'undefined'\) \{/);}

console.log('Uso 6: toques, Esc, avisos no app, busca de endereço, acentos, armazenamento, abas e início real OK.');
