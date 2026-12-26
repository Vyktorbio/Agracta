/* Service Worker — Agracta
   - HTML (navegação): network-first (sempre pega a versão nova online; cache só como reserva offline)
   - Estáticos (vendor, ícones): cache-first
   - Nunca intercepta o proxy NDVI / tiles do satélite / Copernicus */
var CACHE = 'agracta-app-v610';
var PYO_CACHE = 'agracta-pyodide-v1'; /* Pyodide pesado (~115MB) — cache próprio, persiste entre updates do app */
var ASSETS = [
  './estudos-campo.js?v=9', './culturas.webp', './runtime-status.js?v=610', './uma-aba.js?v=1',
  './tipografia.css?v=4',
  './agroapi.css?v=3', './vendor/agroapi-core.js?v=1', './agroapi.js?v=6',
  './vendor/protocolo-avaliacao-core.js?v=3', './protocolo-avaliacoes.js?v=10', './protocolo-menu.js?v=9', './protocolo-avaliacoes.css?v=3',
  './interface-neutra.css?v=14', './clima-pagina.css?v=12', './clima-pagina.js?v=12',
  './relatorio-estudo.js?v=3', './relatorio-local.html', './relatorio-local.js?v=6', './relatorio-local.css?v=2', './vendor/relatorio-core.js?v=19', './vendor/relatorio-docx.js?v=2',
  './galeria-fotos.js?v=11', './fotos-estudo.js?v=7', './fotos-estudo.css?v=6', './vendor/fotos-core.js?v=3', './vendor/colonia-core.js?v=1', './colonia-medida.js?v=3', './vendor/qrcode-generator.js?v=1', './vendor/etiquetas-core.js?v=2', './etiquetas-qr.js?v=2', './vendor/folhas-campo-core.js?v=3', './vendor/geo-exportar-core.js?v=1', './folhas-campo.js?v=3', './vendor/mapa-calor-core.js?v=1', './mapa-calor.js?v=1', './vendor/conjunta-core.js?v=1', './modulos/analise-conjunta.js?v=1', './vendor/jsqr.min.js?v=1', './galeria-local.html', './galeria-local.js?v=13', './galeria-local.css?v=4', './vendor/fotos-store.js?v=1', './vendor/fotos-drive-core.js?v=1', './fotos-drive.js?v=2', './vendor/fotos-pptx.js?v=5', './vendor/pdf-figura.js?v=1', './vendor/clima-correlacao-core.js?v=1',
  './croqui-parcelas.js?v=17', './mapa-medir.js?v=7', './notas-local.js?v=8', './vendor/reproducao-core.js?v=3', './reproducao-coleta.js?v=2', './croqui-livre.js?v=5', './mapa-inicio.js?v=10', './mapa-tela.js?v=1', './cores-padrao.css?v=6', './agracta-visual.css?v=15', './croqui-parcelas.css?v=9',
  './profundidade.css?v=6',
  './aplicacoes-recolhiveis.js?v=2', './protocolo-vivo.css?v=1',
  './estudo-figuras.js?v=5', './estudo-pagina.js?v=58', './estudo-pagina.css?v=20',
  /* Vista do campo em 3D: carregada sob demanda pelo estudo-pagina.js, nunca
     no index.html. Fica no pre-cache para abrir offline sem pesar o arranque.
     Sem aspas neste comentario: o portao le strings entre aspas como se fossem
     arquivos da lista. */
  './campo-3d.js?v=23', './campo-3d.css?v=12', './campo-3d-exportar.js?v=6', './vendor/mp4-muxer.js?v=1', './campo-3d-realista.js?v=5', './vendor/three-agracta.min.js?v=1',
  './vendor/drone-core.js?v=2', './calculadora-drone.js?v=7', './planejar-campo.js?v=2',
  './', './index.html',
  './integracoes.css?v=11', './integracoes.js?v=43', './integracoes-fontes.js?v=5',
  './vendor/avaliacao-core.js?v=6', './vendor/formulas-core.js?v=1', './vendor/pendencias-core.js?v=5', './vendor/agenda-core.js?v=3', './vendor/aviso-dia-core.js?v=1', './vendor/graus-dia-core.js?v=1', './vendor/conhecimento-core.js?v=4', './vendor/mascara-core.js?v=5', './vendor/croqui-campo-core.js?v=6', './vendor/fontes-core.js?v=1',
 
  /* MANTER igual ao index.html: o pré-cache é por URL, então uma versão
     defasada aqui pré-carrega um arquivo que ninguém mais pede. */
  './styles.css?v=63', './theme-2026.css?v=19', './ui-campo.css?v=26', './modulos/agracta-util.js?v=4', './modulos/agracta-dados.js?v=1', './modulos/solo.js?v=2', './modulos/sync-mescla.js?v=15', './modulos/estatistica-estudo.js?v=28', './modulos/itens.js?v=6', './modulos/calc-aplicacao.js?v=8', './modulos/equipamento.js?v=1', './modulos/equipamentos.js?v=3', './modulos/gestao-trabalho.js?v=5', './modulos/aplicacao-memoria.js?v=7', './modulos/avaliacao.js?v=18', './modulos/escala-diagramatica.js?v=2', './modulos/formulas-avaliacao.js?v=1', './modulos/historico-nota.js?v=2', './modulos/laboratorio.js?v=5', './modulos/backup-exportar.js?v=7', './modulos/registro-bpl.js?v=11', './modulos/hoje-busca.js?v=4', './modulos/janela-ambiental.js?v=4', './modulos/graus-dia.js?v=3', './modulos/avaliacao-conferencia.js?v=6', './modulos/exportar-estudo.js?v=16', './modulos/agenda.js?v=2', './modulos/aviso-celular.js?v=1', './modulos/ndvi-gps.js?v=3', './modulos/notas-campo.js?v=3', './modulos/clima.js?v=3', './modulos/quadra.js?v=2', './modulos/fenologia.js?v=1', './modulos/estudo-modelo.js?v=1', './modulos/identidade.js?v=1', './modulos/trilha-avaliacao.js?v=9', './modulos/delineamento.js?v=4', './modulos/eventos-estudo.js?v=2', './modulos/ficha-pecas.js?v=1', './modulos/painel-estudo.js?v=10', './modulos/protocolo-importar.js?v=2', './modulos/janela-protocolo.js?v=1', './modulos/achados-estudo.js?v=2', './modulos/prancha-estudo.js?v=7', './modulos/croqui-prancha.js?v=2', './modulos/tratamento-mistura.js?v=3', './modulos/avaliacoes-programadas.js?v=5', './modulos/aplicacao-condicoes.js?v=8', './modulos/carimbo-aplicacao.js?v=7', './modulos/admin-conformidade.js?v=2', './modulos/protocolo-planilha.js?v=2', './modulos/ficha-estudo.js?v=17', './modulos/garantia-qualidade.js?v=5', './modulos/sorteio-acoes.js?v=3', './modulos/cadastro-assistente.js?v=1', './modulos/cadastro-tela.js?v=3', './modulos/cadastro-salvar.js?v=5', './modulos/cadastro-ajudantes.js?v=1', './modulos/croqui-onde-estou.js?v=1', './modulos/croqui-editor.js?v=2', './modulos/croqui-mapa.js?v=4', './modulos/mascara-mapa.js?v=3', './modulos/login-acesso.js?v=5', './modulos/editor-quadras.js?v=3', './modulos/locais-quadras.js?v=3', './modulos/locais-tela.js?v=3', './modulos/medir-area.js?v=1', './modulos/mapa-base.js?v=2', './modulos/momento-acompanhamento.js?v=2', './modulos/estudo-agenda-base.js?v=2', './modulos/menu-instalar.js?v=3', './modulos/mapa-desenho.js?v=2', './modulos/janela-cartao-rede.js?v=2', './app.js?v=374',
  './satelites.css?v=4', './vendor/satelites-core.js?v=2', './satelites.js?v=6',
  './vendor/observacao-core.js?v=1', './vendor/eventos-core.js?v=3', './vendor/assinatura-core.js?v=2', './vendor/gq-core.js?v=3', './eventos-app.js?v=8', './trilha-formal.js?v=7',
  './vendor/eppo-core.js?v=1', './vendor/arm-core.js?v=2', './data/eppo.json?v=1', './conhecimento-canonico.js?v=6',
  './vendor/leaflet.js?v=2', './vendor/leaflet.css',
  './vendor/leaflet-rotate.js?v=2',
  './vendor/Leaflet.ImageOverlay.Rotated.js?v=2',
  './vendor/quadras-default.js?v=2', './vendor/biocalc-campo-core.js?v=11', './vendor/aplicacao-core.js?v=2', './vendor/nutricao-core.js', './vendor/concordancia-core.js', './vendor/dose-core.js?v=10', './vendor/consumo-core.js?v=2', './vendor/protocolo-core.js?v=5', './vendor/protocolo-vivo-core.js?v=5', './vendor/versoes-core.js?v=5', './vendor/campo-inteligente-core.js?v=3', './campo-inteligente.js?v=8', './vendor/fotos-notas-core.js?v=1', './vendor/arena-core.js?v=3', './vendor/bioensaio-core.js?v=5', './vendor/armazenamento-core.js?v=3', './vendor/agrofit-core.js?v=2', './vendor/ativos-en-core.js?v=1', './vendor/bbch-core.js?v=2', './vendor/janela-core.js?v=1', './vendor/acompanhamento-core.js?v=1', './vendor/historico-core.js?v=1', './data/agrofit.json?v=2', './data/agrofit-culturas.json?v=2', './vendor/biocalc-lab-core.js?v=5', './vendor/xlsx.full.min.js', './vendor/jszip.min.js',
  './vendor/firebase-app-compat.js', './vendor/firebase-auth-compat.js',
  './vendor/firebase-firestore-compat.js', './firebase-config.js', './firebase-sync.js?v=64', './backup-cripto.js?v=1',
  './acesso-horario.js?v=12', './vendor/papeis-core.js?v=2', './vendor/equipamentos-core.js?v=1', './vendor/gestao-core.js?v=1', './vendor/historico-nota-core.js?v=2', './papeis-app.js?v=9', './ui-campo.js?v=44', './voltar.js?v=7', './alvos-catalogo.js?v=2',
  './manifest.webmanifest', './icon-192.png?v=3', './icon-512.png?v=3', './apple-touch-icon.png?v=1', './iphone.js?v=1', './pwa-update.js?v=51', './p2p-sync.js?v=6',
  /* Núcleo estatístico auditado + as pranchas de figura do relatório */
  './estatistica.js?v=7', './croqui.html', './prancha.html',
  './fontes/plex.css?v=1', './fontes/IBMPlexSans.woff2', './fontes/IBMPlexSansCondensed-400.woff2', './fontes/IBMPlexSansCondensed-500.woff2', './fontes/IBMPlexSansCondensed-600.woff2',
  './fontes/IBMPlexSerif-400.woff2', './fontes/IBMPlexSerif-400i.woff2', './fontes/IBMPlexMono-400.woff2', './fontes/IBMPlexMono-500.woff2',
  /* Análise probit da bancada (botão Probit na ficha do laboratório) */
  './probit.html', './probit.js?v=3', './probit.css?v=6', './vendor/probit-core.js?v=2',
  /* Shell do BioEstat embutido (estatística). Pyodide pesado fica em cache próprio (runtime, 1º uso). */
  './estatistica/index.html', './estatistica/pacote-reproducao.js?v=bioensaio-auditoria-39', './estatistica/app.js?v=bioensaio-auditoria-40', './estatistica/reproducao/reproduzir.R', './estatistica/reproducao/reproduzir.py', './estatistica/styles.css?v=bioensaio-auditoria-31',
  './estatistica/exemplos.js?v=bioensaio-auditoria-25', './estatistica/motor-worker.js?v=bioensaio-auditoria-26',
  './estatistica/manifest.webmanifest?v=bioensaio-auditoria-25', './estatistica/lib/xlsx.full.min.js',
  './estatistica/pyodide/pyodide.js',
  './estatistica/bioengine/__init__.py', './estatistica/bioengine/detect.py', './estatistica/bioengine/diagnostics.py',
  './estatistica/bioengine/doseresponse.py', './estatistica/bioengine/posthoc.py', './estatistica/bioengine/anova.py',
  './estatistica/bioengine/contrastes.py', './estatistica/bioengine/mistos.py', './estatistica/bioengine/equivalencia.py',
  './estatistica/bioengine/dosecontinua.py', './estatistica/bioengine/poder.py', './estatistica/bioengine/glmcount.py',
  './estatistica/bioengine/decide.py', './estatistica/bioengine/tempo.py', './estatistica/bioengine/validacao.py',
  './estatistica/bioengine/forense.py', './estatistica/bioengine/efeito.py', './estatistica/bioengine/subdividida.py',
  './modelos/modelo-protocolo.xls', './modelos/protocolo-sinergista.xlsx'
];
self.addEventListener('install', function(e){
  /* Um portal de Wi-Fi pode redirecionar também durante a atualização.
     addAll é atômico: se houver redirecionamento, a versão ativa continua disponível. */
  /* cache:'reload' — a cópia do pré-cache vem SEMPRE da rede. Sem isso o
     navegador podia entregar a cópia que ele guardou (o Pages manda guardar
     10 min) e um arquivo de mesmo endereço, como o runtime-status.js, ficava
     preso na versão anterior dentro do cache da versão nova. */
  var pedidos = ASSETS.map(function(url){ return new Request(url, {redirect:'error', cache:'reload'}); });
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(pedidos); }).then(function(){
    /* Primeira instalação assume o cliente atual. Em atualizações, espera o técnico aplicar. */
    if(!self.registration.active) return self.skipWaiting();
  }));
});
self.addEventListener('message', function(e){
  if(e.data && e.data.type === 'AGR_ACTIVATE_UPDATE') self.skipWaiting();
  /* A página pergunta a versão do worker em espera para não oferecer como
     "nova" a versão que ela mesma já está rodando (pwa-update.js). */
  if(e.data && e.data.type === 'AGR_VERSAO' && e.ports && e.ports[0]){
    try{ e.ports[0].postMessage({cache: CACHE}); }catch(err){}
  }
});
/* AVISO NO CELULAR DO QUE VENCE NO DIA.
   Pedido de uso: "notificação no celular das avaliações e aplicações que vencem
   no dia, para ninguém esquecer". Os estudos moram no localStorage da página,
   que este worker não enxerga; a página (modulos/aviso-celular.js, com o
   vendor/aviso-dia-core.js) deixa o texto de cada dia pronto na caixa
   'agracta-aviso'. Aqui só se escolhe o do dia e se mostra, quando o navegador
   acorda o app fechado (sincronização periódica: Android, app instalado).
   A decisão é a mesma do AvisoDiaCore.deveAvisar; o teste confere as duas.
   A caixa tem nome próprio, fora do prefixo 'agracta-app-v': a faxina das
   versões velhas não a apaga. */
var AVISO_CAIXA = 'agracta-aviso', AVISO_CHAVE = './__aviso-dia.json', AVISO_HORA = 6, AVISO_DIAS = 7;
function avisoPartes(agora, fuso){
  var o = {};
  try{
    new Intl.DateTimeFormat('en-CA', {timeZone: fuso || 'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', hourCycle:'h23'})
      .formatToParts(agora).forEach(function(p){ if(p.type !== 'literal') o[p.type] = p.value; });
    return {iso: o.year + '-' + o.month + '-' + o.day, hora: +o.hour % 24};
  }catch(err){
    return {iso: agora.getFullYear() + '-' + String(agora.getMonth() + 1).padStart(2, '0') + '-' + String(agora.getDate()).padStart(2, '0'), hora: agora.getHours()};
  }
}
function avisoEscolher(est, agora){
  if(!est || !est.ligado || !est.dias) return null;
  var p = avisoPartes(agora, est.fuso);
  if(p.hora < AVISO_HORA) return null;
  if(est.ultimoAviso && est.ultimoAviso >= p.iso) return null;
  if(/^\d{4}-\d{2}-\d{2}$/.test(est.geradoEm || '') &&
     Math.round((Date.parse(p.iso + 'T00:00:00Z') - Date.parse(est.geradoEm + 'T00:00:00Z')) / 864e5) >= AVISO_DIAS) return null;
  var t = est.dias[p.iso];
  if(!t || !t.titulo) return null;
  return {iso: p.iso, titulo: String(t.titulo), corpo: String(t.corpo || ''), tag: 'agracta-hoje-' + p.iso};
}
function avisoDoDia(agora){
  if(!self.registration || !self.registration.showNotification) return Promise.resolve(null);
  if(typeof Notification !== 'undefined' && Notification.permission && Notification.permission !== 'granted') return Promise.resolve(null);
  /* A chave é o endereço inteiro: a página grava pelo endereço dela (a raiz do
     app), e um endereço relativo aqui seria resolvido a partir do sw.js. */
  var chave = new URL(AVISO_CHAVE, self.registration.scope).href;
  return caches.open(AVISO_CAIXA).then(function(c){
    return c.match(chave).then(function(r){ return r ? r.json() : null; }).then(function(est){
      var a = avisoEscolher(est, agora || new Date());
      if(!a) return null;
      /* Grava o dia ANTES de mostrar: se a página avisar ao mesmo tempo, a
         etiqueta do dia faz o segundo aviso substituir o primeiro em silêncio. */
      est.ultimoAviso = a.iso;
      return c.put(chave, new Response(JSON.stringify(est), {headers: {'Content-Type': 'application/json'}})).then(function(){
        return self.registration.showNotification(a.titulo, {body: a.corpo, tag: a.tag, renotify: false,
          icon: './icon-192.png?v=3', badge: './icon-192.png?v=3', data: {url: './?hoje=1'}});
      }).then(function(){ return a; });
    });
  }).catch(function(){ return null; });
}
self.addEventListener('periodicsync', function(e){
  if(e.tag === 'agracta-aviso-dia') e.waitUntil(avisoDoDia());
});
/* Tocar no aviso abre o Agracta no painel Hoje: se o app já está aberto, ele
   vem para a frente e abre o Hoje; senão, abre com ?hoje=1. */
self.addEventListener('notificationclick', function(e){
  if(!e.notification || !/^agracta-hoje-/.test(e.notification.tag || '')) return;
  e.notification.close();
  var raiz = new URL('./', self.registration.scope);
  e.waitUntil(self.clients.matchAll({type: 'window'}).then(function(cs){
    for(var i = 0; i < cs.length; i++){
      var u = new URL(cs[i].url);
      if(u.origin === raiz.origin && (u.pathname === raiz.pathname || u.pathname === raiz.pathname + 'index.html')){
        try{ cs[i].postMessage({type: 'AGR_ABRIR_HOJE'}); }catch(err){}
        return cs[i].focus ? cs[i].focus() : null;
      }
    }
    return self.clients.openWindow ? self.clients.openWindow(new URL('./?hoje=1', self.registration.scope).href) : null;
  }));
});
/* CADA MÓDULO LIMPA SÓ A PRÓPRIA CASA.
   O CacheStorage é da ORIGEM, não do escopo: este service worker e o da
   estatística (/estatistica/sw.js) enxergam exatamente a mesma lista de
   caches. Enquanto a faxina era "apague tudo que não seja meu", os dois se
   apagavam: abrir a estatística jogava fora o cache do app, e abrir o app
   jogava fora o da estatística — junto com os ~115MB do Pyodide, que levam
   uma conexão boa para voltar. Nada disso dá erro na tela; aparece no
   talhão, sem sinal, quando o app não abre.
   Agora a faxina é por PREFIXO: cada um só apaga as versões velhas de si
   mesmo. O PYO_CACHE já fica de fora do prefixo de propósito (é 'pyodide',
   não 'app'), e o teste continua guardando os dois. */
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.map(function(k){
      if(/^agracta-app-v/.test(k) && k!==CACHE && k!==PYO_CACHE) return caches.delete(k);
    }));
  }).then(function(){ return self.clients.claim(); }));
});
function documentoValido(resp){
  return resp && resp.ok && !resp.redirected && resp.type === 'basic';
}
/* SINAL FRACO. Rede primeiro, mas com prazo: com uma barra de sinal o pedido
   ficava pendurado (sem falhar) e a tela ficava branca. Passados 3,5 s, se há
   cópia guardada ela abre; a resposta da rede, quando chegar, atualiza o cache
   para a próxima abertura. Sem cópia guardada, espera a rede como antes. */
var PRAZO_REDE_MS = 3500;
/* PRAZO DE FUNDO. Depois de responder com a cópia guardada, o worker ainda
   espera a rede para atualizar o cache. Essa espera também tem limite: enquanto
   ela dura, o navegador conta o worker como ocupado e NÃO deixa a versão nova
   assumir — era o "Aplicando atualização…" que não terminava. Passado o prazo,
   a atualização do cache fica para a próxima abertura. */
var PRAZO_FUNDO_MS = 20000;
function redeComPrazo(e, rede, reserva){
  var redeOk = rede.then(function(r){ return r; });
  if(e.waitUntil) e.waitUntil(Promise.race([
    redeOk.catch(function(){}),
    new Promise(function(res){ setTimeout(res, PRAZO_FUNDO_MS); })
  ]));
  return new Promise(function(resolve, reject){
    var feito = false;
    var t = setTimeout(function(){
      reserva().then(function(r){ if(r && !feito){ feito = true; resolve(r); } });
    }, PRAZO_REDE_MS);
    redeOk.then(function(r){ clearTimeout(t); if(!feito){ feito = true; resolve(r); } }, function(err){
      clearTimeout(t);
      reserva().then(function(r){ if(feito) return; feito = true; if(r) resolve(r); else reject(err); });
    });
  });
}
self.addEventListener('fetch', function(e){
  if(e.request.method !== 'GET') return;
  var u = new URL(e.request.url);
  /* Online sempre (sem cache): proxy NDVI, tiles do satélite e Copernicus */
  if(u.port === '8799' || u.hostname.indexOf('onrender.com') >= 0 ||
     u.hostname.indexOf('googleapis.com') >= 0 || u.hostname.indexOf('firebaseio.com') >= 0 ||
     u.hostname.indexOf('arcgisonline') >= 0 || u.hostname.indexOf('google.com') >= 0 || u.hostname.indexOf('dataspace') >= 0 ||
     u.hostname.indexOf('embrapa.br') >= 0) return;  /* GeoInfo: tiles e consulta de solo */
  /* OUTROS DOMÍNIOS FICAM COM O NAVEGADOR. Clima, mapas da NASA, endereço e
     afins nunca entram no cache (só guardamos resposta de mesma origem), mas
     passavam pelo worker e um pedido lento o deixava ocupado sem prazo. Com o
     worker ocupado, a versão nova baixava e não conseguia assumir. Agora só
     os arquivos do próprio Agracta passam por aqui. */
  var origem = (self.location && self.location.origin) || (self.registration && new URL(self.registration.scope).origin);
  if(origem && u.origin !== origem) return;
  /* BioEstat embutido — Pyodide pesado (~115MB): cache PRÓPRIO persistente. 1º uso baixa (precisa de net), depois offline. */
  if(u.pathname.indexOf('/estatistica/pyodide/') >= 0){
    e.respondWith(caches.open(PYO_CACHE).then(function(c){
      return c.match(e.request).then(function(r){
        return r || fetch(e.request).then(function(resp){ if(resp && resp.ok) c.put(e.request, resp.clone()); return resp; });
      });
    }));
    return;
  }
  /* Resto do BioEstat (shell + motor .py): cache-first, runtime-cache o que faltar (NÃO cai no index do Agracta). */
  if(u.pathname.indexOf('/estatistica/') >= 0){
    e.respondWith(caches.open(CACHE).then(function(c){
      return c.match(e.request).then(function(r){
        if(r) return r;
        return fetch(e.request).then(function(resp){
          if(resp && resp.ok) c.put(e.request, resp.clone());
          return resp;
        }).catch(function(){
          return c.match(e.request, {ignoreSearch:true}).then(function(r2){
            return r2 || caches.match(e.request, {ignoreSearch:true});
          });
        });
      });
    }));
    return;
  }
  /* Folhas de figura: são documento próprio, NÃO o shell do app. Abertas em
     iframe elas chegam com mode==='navigate' e caíam no ramo do index abaixo,
     que grava a resposta na chave './index.html' — ou seja, abrir a prancha
     sobrescrevia o app no cache. Rede primeiro, cache só como reserva offline,
     cada uma na sua própria chave. */
  if(/\/(prancha|croqui|galeria-local|relatorio-local|probit)\.html$/.test(u.pathname)){
    var chave = u.origin + u.pathname;
    e.respondWith(redeComPrazo(e,
      fetch(e.request).then(function(resp){
        if(documentoValido(resp)){ var cp=resp.clone(); return caches.open(CACHE).then(function(c){ return c.put(chave, cp); }).then(function(){ return resp; }, function(){ return resp; }); }
        return resp;
      }),
      function(){ return caches.match(chave); }));
    return;
  }
  var isHTML = e.request.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('index.html');
  if(isHTML){
    e.respondWith(redeComPrazo(e,
      fetch(e.request).then(function(resp){
        /* Só a PRÓPRIA página do app, íntegra, vira o shell offline. Um 404 (endereço
           digitado errado) ou a página de login de um Wi-Fi com portal cativo (resposta
           redirecionada, status 200) era gravado como index.html, e offline no campo o
           app abria essa página no lugar do Agracta. */
        var raiz = new URL('./', self.registration.scope).pathname;
        var ehApp = (u.pathname === raiz || u.pathname === raiz + 'index.html');
        if(ehApp && documentoValido(resp)){
          var copy = resp.clone();
          return caches.open(CACHE).then(function(c){ return c.put('./index.html', copy); }).then(function(){ return resp; }, function(){ return resp; });
        }
        return resp;
      }),
      function(){ return caches.match('./index.html').then(function(r){ return r || caches.match('./'); }); }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function(r){
    return r || fetch(e.request).then(function(resp){
      if(documentoValido(resp)){
        var cp=resp.clone();
        caches.open(CACHE).then(function(c){ c.put(e.request, cp); });
      }
      return resp;
    });
  }));
});
