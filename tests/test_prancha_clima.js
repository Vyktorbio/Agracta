/* CLIMA NA PRANCHA: as duas folhas que cruzam o clima do período com as
 * avaliações (chuva em barras + resultado em linha; resultado em barras +
 * chuva do intervalo em linha), com a correlação de Pearson e Spearman, nos
 * dois idiomas. Só campo com coordenada; sem internet a folha diz isso.
 *
 * Rodar: node tests/test_prancha_clima.js
 */
var fs = require('fs');
var JSDOM, VirtualConsole;
try{ ({JSDOM, VirtualConsole} = require('jsdom')); }
catch(e){ console.log('PULADO: jsdom não está instalado (npm install jsdom para rodar este teste).'); process.exit(0); }
var falhas = 0, passes = 0;
function ck(ok, nome){ if(ok){ passes++; console.log('  ok    ' + nome); } else { falhas++; console.log('  FALHA ' + nome); } }

var EST_SRC = fs.readFileSync('estatistica.js', 'utf8');
var COR_SRC = fs.readFileSync('vendor/clima-correlacao-core.js', 'utf8');
var HTML = fs.readFileSync('prancha.html', 'utf8')
  .replace(/<script src="estatistica\.js[^"]*"><\/script>/, '')
  .replace(/<script src="vendor\/clima-correlacao-core\.js[^"]*"><\/script>/, '');
ck(/<script src="vendor\/clima-correlacao-core\.js\?v=\d+"><\/script>/.test(fs.readFileSync('prancha.html','utf8')), 'a prancha carrega o núcleo da correlação');

var DATAS = ['2026-10-25','2026-11-01','2026-11-08','2026-11-15','2026-11-22'];
function payload(o){
  o = o || {};
  var base = [[5,12,20,31,44],[3,5,7,9,11],[2,3,4,5,6]];
  return {
    estudo:Object.assign({codigo:'EST-CLIMA', contexto:'campo', ll:[-22.58,-47.52],
      data:{pt:'14/12/2026', en:'2026-12-14'}, variavel:{nome:'Severidade (%)', tipo:'pct', sentido:'menor'},
      delineamento:{blocos:4}, pt:{titulo:'Clima'}, en:{titulo:'Weather'}}, o.estudo||{}),
    tratamentos:[{id:'T1', pt:'Testemunha', en:'Untreated check', testemunha:true},{id:'T2', pt:'Produto A', en:'Product A'},{id:'T3', pt:'Produto B', en:'Product B'}],
    sev: base.map(function(m){ return [0.95,1.05,1,1.02].map(function(f){ return m.map(function(v){ return v*f; }); }); }),
    daa:[0,7,14,21,28], momentos:['0 DAA','7 DAA','14 DAA','21 DAA','28 DAA'],
    avaliacoes: DATAS.map(function(d,i){ return {daa:i*7, data:{pt:d.split('-').reverse().join('/'), en:d}}; }),
    aplicacoes:[{n:1, data:{pt:'20/10/2026', en:'2026-10-20'}}],
    vista:o.vista
  };
}
/* Open-Meteo de mentira: chuva alta nas semanas em que a severidade mais sobe */
function meteo(url){
  var u = new URL(url), ini = u.searchParams.get('start_date'), fim = u.searchParams.get('end_date'), t = [], c = [], tm = [], ur = [];
  for(var d = new Date(ini+'T12:00:00Z'); d <= new Date(fim+'T12:00:00Z'); d = new Date(+d + 864e5)){
    var iso = d.toISOString().slice(0,10), k = t.length;
    t.push(iso); c.push(iso > '2026-11-08' ? (k%2 ? 18 : 0) : (k%5 ? 0 : 4)); tm.push(24 + (k%3)); ur.push(70 + (k%4)*3);
  }
  return {daily:{time:t, precipitation_sum:c, temperature_2m_mean:tm, relative_humidity_2m_mean:ur}};
}
function abre(p, off){
  var erros = [], pedidos = [], vc = new VirtualConsole();
  vc.on('jsdomError', function(e){ erros.push(String((e && e.message) || e)); });
  var dom = new JSDOM(HTML, {url:'https://agracta.test/prancha.html', runScripts:'dangerously', virtualConsole:vc,
    beforeParse: function(w){
      w.TextEncoder = require('util').TextEncoder;
      w.eval(EST_SRC); w.eval(COR_SRC);
      w.fetch = function(u){ pedidos.push(u);
        return off ? Promise.reject(new Error('offline')) : Promise.resolve({ok:true, json:function(){ return Promise.resolve(meteo(u)); }}); };
      w.localStorage.setItem('agracta-prancha-handoff', JSON.stringify(p));
    }});
  return {w:dom.window, erros:erros, pedidos:pedidos};
}
function vista(f, idioma, nome){
  return f.w.eval('(function(){ estado.idioma=' + JSON.stringify(idioma) + '; estado.vista=' + JSON.stringify(nome) + ';' +
    'render(); var f=document.getElementById("folha"); return {txt:f.textContent, svg:f.innerHTML, leg:document.getElementById("legenda-fig").textContent}; })()');
}
var espera = function(){ return new Promise(function(r){ setTimeout(r, 30); }); };
var opcoes = function(f){ return Array.from(f.w.document.querySelectorAll('#g-vista input[value^="clima"]')).map(function(i){ return i.closest('.opt').style.display; }); };

(async function(){
  console.log('\n1. Campo com coordenada: as duas folhas existem e buscam o clima uma vez');
  var f = abre(payload());
  ck(opcoes(f).join() === ',', 'as duas opções de clima aparecem');
  var r = vista(f, 'pt', 'clima-res');
  ck(/Buscando o clima/.test(r.txt), 'enquanto busca, a folha avisa');
  await espera();
  r = vista(f, 'pt', 'clima-res');
  ck(f.pedidos.length === 1 && /archive-api\.open-meteo\.com/.test(f.pedidos[0]) && /start_date=2026-10-18/.test(f.pedidos[0]) && /end_date=2026-11-22/.test(f.pedidos[0]),
     'um pedido ao arquivo, da 1ª avaliação − 7 dias até a última');
  ck(/Severidade.*por avaliação e chuva no intervalo/i.test(r.txt), 'título em português');
  ck(/CORRELAÇÃO COM O CLIMA DO INTERVALO/.test(r.txt) && /Pearson r/.test(r.txt) && /Spearman ρ/.test(r.txt), 'tabela de correlação');
  ck(/Série: T1 · Testemunha/.test(r.txt) && /4 intervalos/.test(r.txt), 'série padrão é a testemunha, 4 intervalos');
  ck(/Chuva acumulada \(mm\)/.test(r.txt) && /\d,\d\d/.test(r.txt), 'rótulos e números com vírgula');
  ck(/ mm</.test(r.svg) && /Chuva no intervalo \(mm\)/.test(r.txt), 'chuva do intervalo rotulada em mm no eixo da direita');
  ck(/chuva acumulada desde a avaliação anterior/.test(r.leg), 'legenda da figura explica a linha');
  var en = vista(f, 'en', 'clima-res');
  ck(/BY ASSESSMENT AND RAIN IN THE INTERVAL/.test(en.txt) && /CORRELATION WITH WEATHER IN THE INTERVAL/.test(en.txt) && /Accumulated rain \(mm\)/.test(en.txt), 'título e tabela em inglês');
  ck(/Series: T1 · Untreated check/.test(en.txt) && !/Chuva|Série/.test(en.txt), 'nada em português na folha em inglês');
  ck(/\d\.\d\d/.test(en.txt) && /Rain since the previous assessment/.test(en.txt), 'ponto decimal e legenda em inglês');
  var ch = vista(f, 'pt', 'clima-chuva');
  ck(/Chuva, temperatura e severidade/i.test(ch.txt) && /Chuva diária \(mm\)/.test(ch.txt) && /Temperatura média \(°C\)/.test(ch.txt) && /A1/.test(ch.txt), 'folha da chuva em barras, com temperatura e aplicação');
  var chEn = vista(f, 'en', 'clima-chuva');
  ck(/Daily rain \(mm\)/.test(chEn.txt) && /Nov 1/.test(chEn.txt) && /RAIN, TEMPERATURE AND .* OVER THE PERIOD/.test(chEn.txt), 'chuva em barras em inglês, datas em inglês');
  f.w.eval('CLIMA.serie="T3"; CLIMA.tabela=0;');
  r = vista(f, 'pt', 'clima-res');
  ck(!/CORRELAÇÃO/.test(r.txt), 'a tabela de correlação pode sair da folha');
  f.w.eval('CLIMA.tabela=1;'); r = vista(f, 'pt', 'clima-res');
  ck(/Série: T3 · Produto B/.test(r.txt), 'a série da correlação troca pelo painel');
  ck(f.pedidos.length === 1, 'trocar idioma e folha não busca de novo');
  ck(!f.erros.length, 'sem erro de script' + (f.erros.length ? ' (' + f.erros[0] + ')' : ''));
  f.w.eval('CLIMA.serie="T1";'); var k = f.w.eval('climaCorrelacao()');
  ck(k.n === 4 && k.cs[0].chave === 'chuva' && k.cs[0].pearson.r > 0.5, 'correlação da chuva positiva com a subida da severidade (r = ' + (k.cs[0].pearson.r||0).toFixed(2) + ')');

  console.log('\n2. Abre direto na folha pedida pelo dossiê');
  var g = abre(payload({vista:'clima-res'}));
  ck(g.w.eval('estado.vista') === 'clima-res' && g.w.document.querySelector('#g-vista input[value="clima-res"]').checked, 'vista inicial clima-res marcada');
  ck(g.w.document.getElementById('grupo-clima').style.display === '', 'painel do clima visível');

  console.log('\n3. Sem internet, laboratório e sem coordenada');
  var h = abre(payload(), true);
  vista(h, 'pt', 'clima-chuva'); await espera();
  r = vista(h, 'pt', 'clima-chuva');
  ck(/Sem conexão com a Open-Meteo/.test(r.txt) && !/CORRELAÇÃO/.test(r.txt), 'offline: a folha diz que precisa de internet');
  ck(h.pedidos.length === 1, 'offline: não fica repetindo o pedido a cada desenho');
  ck(/No connection to Open-Meteo/.test(vista(h, 'en', 'clima-chuva').txt), 'offline em inglês');
  ck(opcoes(abre(payload({estudo:{contexto:'lab'}}))).join() === 'none,none', 'bancada: sem folhas de clima');
  ck(opcoes(abre(payload({estudo:{ll:null}}))).join() === 'none,none', 'quadra sem desenho no mapa: sem folhas de clima');
  var lab = abre(payload({estudo:{contexto:'lab'}, vista:'clima-res'}));
  ck(lab.w.eval('estado.vista') !== 'clima-res', 'bancada ignora a vista de clima pedida');

  console.log('\n' + passes + ' ok, ' + falhas + ' falha(s)');
  process.exit(falhas ? 1 : 0);
})();
