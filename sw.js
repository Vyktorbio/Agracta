/* Service Worker — Agracta
   - HTML (navegação): network-first (sempre pega a versão nova online; cache só como reserva offline)
   - Estáticos (vendor, ícones): cache-first
   - Nunca intercepta o proxy NDVI / tiles do satélite / Copernicus */
var CACHE = 'agracta-app-v659';
var PYO_CACHE = 'agracta-pyodide-v1'; /* Pyodide pesado (~115MB) — cache próprio, persiste entre updates do app */
var ASSETS = [
  './modulos/decimais.js?v=1', './estudos-campo.js?v=10', './culturas.webp', './runtime-status.js?v=659', './uma-aba.js?v=1',
  './tipografia.css?v=4',
  './agroapi.css?v=3', './vendor/agroapi-core.js?v=1', './agroapi.js?v=6',
  './vendor/protocolo-avaliacao-core.js?v=3', './protocolo-avaliacoes.js?v=16', './protocolo-menu.js?v=13', './protocolo-avaliacoes.css?v=5',
  './interface-neutra.css?v=16', './clima-pagina.css?v=12', './clima-pagina.js?v=13',
  './relatorio-estudo.js?v=3', './relatorio-local.html', './relatorio-local.js?v=10', './relatorio-local.css?v=3', './vendor/relatorio-core.js?v=33', './vendor/relatorio-docx.js?v=2',
  './galeria-fotos.js?v=12', './fotos-estudo.js?v=9', './fotos-estudo.css?v=6', './vendor/fotos-core.js?v=3', './vendor/colonia-core.js?v=1', './colonia-medida.js?v=3', './vendor/qrcode-generator.js?v=1', './vendor/etiquetas-core.js?v=4', './etiquetas-qr.js?v=2', './vendor/folhas-campo-core.js?v=5', './vendor/geo-exportar-core.js?v=1', './folhas-campo.js?v=4', './vendor/mapa-calor-core.js?v=1', './mapa-calor.js?v=1', './vendor/conjunta-core.js?v=1', './modulos/analise-conjunta.js?v=1', './vendor/jsqr.min.js?v=1', './galeria-local.html', './galeria-local.js?v=14', './galeria-local.css?v=4', './vendor/fotos-store.js?v=2', './vendor/fotos-drive-core.js?v=1', './fotos-drive.js?v=3', './vendor/fotos-pptx.js?v=5', './vendor/pdf-figura.js?v=1', './vendor/clima-correlacao-core.js?v=1',
  './croqui-parcelas.js?v=18', './mapa-medir.js?v=7', './notas-local.js?v=8', './vendor/reproducao-core.js?v=4', './reproducao-coleta.js?v=3', './croqui-livre.js?v=6', './mapa-inicio.js?v=10', './mapa-tela.js?v=1', './cores-padrao.css?v=6', './agracta-visual.css?v=24', './croqui-parcelas.css?v=11',
  './profundidade.css?v=8',
  './aplicacoes-recolhiveis.js?v=2', './protocolo-vivo.css?v=1',
  './estudo-figuras.js?v=5', './estudo-pagina.js?v=68', './estudo-pagina.css?v=21',
  /* Vista do campo em 3D: carregada sob demanda pelo estudo-pagina.js, nunca
     no index.html. Fica no pre-cache para abrir offline sem pesar o arranque.
     Sem aspas neste comentario: o portao le strings entre aspas como se fossem
     arquivos da lista. */
  './campo-3d.js?v=24', './campo-3d.css?v=12', './campo-3d-exportar.js?v=6', './vendor/mp4-muxer.js?v=1', './campo-3d-realista.js?v=5', './vendor/three-agracta.min.js?v=1',
  './vendor/drone-core.js?v=2', './calculadora-drone.js?v=8', './planejar-campo.js?v=3',
  './', './index.html',
  './integracoes.css?v=11', './integracoes.js?v=49', './integracoes-fontes.js?v=5',
  './vendor/avaliacao-core.js?v=8', './vendor/formulas-core.js?v=1', './vendor/pendencias-core.js?v=5', './vendor/agenda-core.js?v=4', './vendor/aviso-dia-core.js?v=1', './vendor/graus-dia-core.js?v=1', './vendor/conhecimento-core.js?v=4', './vendor/mascara-core.js?v=5', './vendor/croqui-campo-core.js?v=6', './vendor/fontes-core.js?v=1',
 
  /* MANTER igual ao index.html: o pré-cache é por URL, então uma versão
     defasada aqui pré-carrega um arquivo que ninguém mais pede. */
  './styles.css?v=65', './theme-2026.css?v=21', './ui-campo.css?v=27', './modulos/agracta-util.js?v=5', './modulos/agracta-dados.js?v=1', './modulos/solo.js?v=6', './modulos/sync-mescla.js?v=25', './modulos/estatistica-estudo.js?v=42', './modulos/itens.js?v=11', './modulos/calc-aplicacao.js?v=14', './modulos/equipamento.js?v=4', './modulos/equipamentos.js?v=6', './modulos/gestao-trabalho.js?v=8', './modulos/aplicacao-memoria.js?v=14', './modulos/avaliacao.js?v=34', './modulos/escala-diagramatica.js?v=2', './modulos/formulas-avaliacao.js?v=3', './modulos/historico-nota.js?v=4', './modulos/laboratorio.js?v=11', './modulos/backup-exportar.js?v=12', './modulos/registro-bpl.js?v=21', './modulos/hoje-busca.js?v=9', './modulos/janela-ambiental.js?v=9', './modulos/graus-dia.js?v=6', './modulos/avaliacao-conferencia.js?v=14', './modulos/exportar-estudo.js?v=26', './modulos/agenda.js?v=4', './modulos/aviso-celular.js?v=1', './modulos/ndvi-gps.js?v=4', './modulos/notas-campo.js?v=6', './modulos/clima.js?v=4', './modulos/quadra.js?v=5', './modulos/fenologia.js?v=1', './modulos/estudo-modelo.js?v=3', './modulos/identidade.js?v=1', './modulos/trilha-avaliacao.js?v=15', './modulos/delineamento.js?v=7', './modulos/eventos-estudo.js?v=3', './modulos/ficha-pecas.js?v=3', './modulos/painel-estudo.js?v=12', './modulos/protocolo-importar.js?v=5', './modulos/janela-protocolo.js?v=3', './modulos/achados-estudo.js?v=3', './modulos/prancha-estudo.js?v=9', './modulos/croqui-prancha.js?v=2', './modulos/tratamento-mistura.js?v=5', './modulos/avaliacoes-programadas.js?v=5', './modulos/aplicacao-condicoes.js?v=17', './modulos/carimbo-aplicacao.js?v=16', './modulos/admin-conformidade.js?v=4', './modulos/protocolo-planilha.js?v=9', './modulos/ficha-estudo.js?v=23', './modulos/garantia-qualidade.js?v=10', './modulos/sorteio-acoes.js?v=7', './modulos/cadastro-assistente.js?v=4', './modulos/cadastro-tela.js?v=9', './modulos/cadastro-salvar.js?v=12', './modulos/cadastro-ajudantes.js?v=2', './modulos/croqui-onde-estou.js?v=2', './modulos/croqui-editor.js?v=6', './modulos/croqui-mapa.js?v=5', './modulos/mascara-mapa.js?v=3', './modulos/login-acesso.js?v=6', './modulos/editor-quadras.js?v=4', './modulos/locais-quadras.js?v=7', './modulos/locais-tela.js?v=7', './modulos/medir-area.js?v=1', './modulos/mapa-base.js?v=3', './modulos/momento-acompanhamento.js?v=3', './modulos/estudo-agenda-base.js?v=4', './modulos/menu-instalar.js?v=3', './modulos/mapa-desenho.js?v=6', './modulos/janela-cartao-rede.js?v=4', './app.js?v=377',
  './satelites.css?v=4', './vendor/satelites-core.js?v=2', './satelites.js?v=6',
  './vendor/observacao-core.js?v=1', './vendor/eventos-core.js?v=3', './vendor/assinatura-core.js?v=3', './vendor/gq-core.js?v=5', './eventos-app.js?v=9', './trilha-formal.js?v=8',
  './vendor/eppo-core.js?v=1', './vendor/arm-core.js?v=4', './data/eppo.json?v=1', './conhecimento-canonico.js?v=6',
  './vendor/leaflet.js?v=2', './vendor/leaflet.css',
  './vendor/leaflet-rotate.js?v=2',
  './vendor/Leaflet.ImageOverlay.Rotated.js?v=2',
  './vendor/quadras-default.js?v=2', './vendor/biocalc-campo-core.js?v=11', './vendor/aplicacao-core.js?v=3', './vendor/nutricao-core.js?v=2', './vendor/concordancia-core.js', './vendor/dose-core.js?v=11', './vendor/consumo-core.js?v=4', './vendor/protocolo-core.js?v=5', './vendor/protocolo-vivo-core.js?v=7', './vendor/versoes-core.js?v=6', './vendor/campo-inteligente-core.js?v=3', './campo-inteligente.js?v=11', './vendor/fotos-notas-core.js?v=1', './vendor/arena-core.js?v=3', './vendor/bioensaio-core.js?v=5', './vendor/armazenamento-core.js?v=3', './vendor/agrofit-core.js?v=2', './vendor/ativos-en-core.js?v=1', './vendor/bbch-core.js?v=2', './vendor/janela-core.js?v=2', './vendor/acompanhamento-core.js?v=1', './vendor/historico-core.js?v=1', './data/agrofit.json?v=2', './data/agrofit-culturas.json?v=2', './vendor/biocalc-lab-core.js?v=5', './vendor/xlsx.full.min.js', './vendor/jszip.min.js',
  './vendor/firebase-app-compat.js', './vendor/firebase-auth-compat.js',
  './vendor/firebase-firestore-compat.js', './firebase-config.js', './firebase-sync.js?v=70', './backup-cripto.js?v=1',
  './acesso-horario.js?v=17', './vendor/papeis-core.js?v=2', './vendor/equipamentos-core.js?v=1', './vendor/gestao-core.js?v=1', './vendor/historico-nota-core.js?v=3', './papeis-app.js?v=11', './ui-campo.js?v=48', './voltar.js?v=10', './alvos-catalogo.js?v=2',
  './manifest.webmanifest', './icon-192.png?v=3', './icon-512.png?v=3', './apple-touch-icon.png?v=1', './iphone.js?v=1', './pwa-update.js?v=52', './p2p-sync.js?v=7',
  /* Núcleo estatístico auditado + as pranchas de figura do relatório */
  './estatistica.js?v=8', './croqui.html', './prancha.html',
  './fontes/plex.css?v=1', './fontes/IBMPlexSans.woff2', './fontes/IBMPlexSansCondensed-400.woff2', './fontes/IBMPlexSansCondensed-500.woff2', './fontes/IBMPlexSansCondensed-600.woff2',
  './fontes/IBMPlexSerif-400.woff2', './fontes/IBMPlexSerif-400i.woff2', './fontes/IBMPlexMono-400.woff2', './fontes/IBMPlexMono-500.woff2',
  /* Análise probit da bancada (botão Probit na ficha do laboratório) */
  './probit.html', './probit.js?v=4', './probit.css?v=6', './vendor/probit-core.js?v=2',
  /* Shell do BioEstat embutido (estatística). Pyodide pesado fica em cache próprio (runtime, 1º uso). */
  './estatistica/index.html', './estatistica/pacote-reproducao.js?v=bioensaio-auditoria-40', './estatistica/app.js?v=bioensaio-auditoria-46', './estatistica/reproducao/reproduzir.R', './estatistica/reproducao/reproduzir.py', './estatistica/styles.css?v=bioensaio-auditoria-31',
  './estatistica/exemplos.js?v=bioensaio-auditoria-26', './estatistica/motor-worker.js?v=bioensaio-auditoria-31',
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
/* IMPRESSÃO DIGITAL DE CADA ARQUIVO (gerada por: python3 tools/versao_app.py --conferencia).
   Cada versão nova baixava os ~290 arquivos do app de novo (6,3 MB), mesmo com
   só 10 mudados: em sinal fraco, isso ocupava a internet do aparelho por mais
   de um minuto a cada publicação. Agora o arquivo que já está no aparelho é
   reaproveitado, mas SÓ se o conteúdo dele bate com esta lista; o que não bate,
   ou não está na lista, vem da rede como sempre. Lista velha não serve arquivo
   errado: ela só faz baixar de novo (e tests/test_sw_reaproveita.js cobra). */
var CONFERENCIA = {"./modulos/decimais.js?v=1":"aeb37cb859bf8c6a","./estudos-campo.js?v=10":"741855b8f88cdc0c","./culturas.webp":"9cf61aef31bff41f","./runtime-status.js?v=659":"fb3969ed5197ee7b","./uma-aba.js?v=1":"a9ff65bcf4989d3d","./tipografia.css?v=4":"39673f4398afe807","./agroapi.css?v=3":"c46a09c2a47a12e7","./vendor/agroapi-core.js?v=1":"22a2f42d79b1d64d","./agroapi.js?v=6":"3db6d814d88959fb","./vendor/protocolo-avaliacao-core.js?v=3":"6895d11e85cfe343","./protocolo-avaliacoes.js?v=16":"089ceaacc78e5700","./protocolo-menu.js?v=13":"32706e34838a5539","./protocolo-avaliacoes.css?v=5":"d25900441aa0d91f","./interface-neutra.css?v=16":"6d7d34a1e13308fa","./clima-pagina.css?v=12":"8387f1342f9812e5","./clima-pagina.js?v=13":"504f5a4db2e98c37","./relatorio-estudo.js?v=3":"61024128e77e002f","./relatorio-local.html":"d3c84bc0156a94ee","./relatorio-local.js?v=10":"e0ac20138868ec18","./relatorio-local.css?v=3":"6d27347abd4d37d0","./vendor/relatorio-core.js?v=33":"8a2d9d372a4131b2","./vendor/relatorio-docx.js?v=2":"b9a1bab51640dcf7","./galeria-fotos.js?v=12":"9478b72426ab11d6","./fotos-estudo.js?v=9":"b9783394dc50a55c","./fotos-estudo.css?v=6":"dd97f34dec5a29af","./vendor/fotos-core.js?v=3":"9a97a9342f2ab5b1","./vendor/colonia-core.js?v=1":"cc466e0a7086d42e","./colonia-medida.js?v=3":"6166ace374ab5928","./vendor/qrcode-generator.js?v=1":"79ec86f82856005b","./vendor/etiquetas-core.js?v=4":"78625ca09060ee35","./etiquetas-qr.js?v=2":"a59b73e05d090560","./vendor/folhas-campo-core.js?v=5":"a99a3fec46b6a6e8","./vendor/geo-exportar-core.js?v=1":"d62a32fbcc89844f","./folhas-campo.js?v=4":"19c9eeb2bac03b69","./vendor/mapa-calor-core.js?v=1":"4146a266731c148d","./mapa-calor.js?v=1":"727b62b1b15ac174","./vendor/conjunta-core.js?v=1":"5ca4cae30f394951","./modulos/analise-conjunta.js?v=1":"9a25b41561bfd4c0","./vendor/jsqr.min.js?v=1":"3e0bf1b438227021","./galeria-local.html":"8e6e06cc5dd45166","./galeria-local.js?v=14":"0ced391b55c80ba1","./galeria-local.css?v=4":"c6a8822612a11bca","./vendor/fotos-store.js?v=2":"869006e7fb38b37f","./vendor/fotos-drive-core.js?v=1":"fdc38c262162cb35","./fotos-drive.js?v=3":"aae944d1783cdd47","./vendor/fotos-pptx.js?v=5":"7f64cb2036dd21ce","./vendor/pdf-figura.js?v=1":"23fa72e77a699087","./vendor/clima-correlacao-core.js?v=1":"04ba486e59d96456","./croqui-parcelas.js?v=18":"68de44393593371f","./mapa-medir.js?v=7":"baf8833f0d0d8c16","./notas-local.js?v=8":"2709f5251b3ebbe9","./vendor/reproducao-core.js?v=4":"fce973cd1f6ef40b","./reproducao-coleta.js?v=3":"9600e3f845469aa2","./croqui-livre.js?v=6":"f13700cbeebbf20f","./mapa-inicio.js?v=10":"38e624ca02e5663b","./mapa-tela.js?v=1":"77041a630e1de845","./cores-padrao.css?v=6":"7f39ba6442dad516","./agracta-visual.css?v=24":"6a904caa92813498","./croqui-parcelas.css?v=11":"ecb41aa2ffbabecc","./profundidade.css?v=8":"6795093e578d17fe","./aplicacoes-recolhiveis.js?v=2":"cfce9f1766526792","./protocolo-vivo.css?v=1":"653140bade25498e","./estudo-figuras.js?v=5":"e8d319e2dfb87585","./estudo-pagina.js?v=68":"d87e611a528b0457","./estudo-pagina.css?v=21":"88404179f24474f8","./campo-3d.js?v=24":"5bab3f311bd3adb1","./campo-3d.css?v=12":"fd7af951e6d53000","./campo-3d-exportar.js?v=6":"a24a9df5386d0bc8","./vendor/mp4-muxer.js?v=1":"d98e9b56ba235ef5","./campo-3d-realista.js?v=5":"9e1b7e69a0ed46f9","./vendor/three-agracta.min.js?v=1":"21c50a67b818fa70","./vendor/drone-core.js?v=2":"eb00f1eae3e60efc","./calculadora-drone.js?v=8":"4052627f50026a34","./planejar-campo.js?v=3":"227657f45766e9d6","./index.html":"aea4802d54af40a4","./integracoes.css?v=11":"a07e3df6aef39b87","./integracoes.js?v=49":"6e6166dc038b8bd6","./integracoes-fontes.js?v=5":"aab23abb74384145","./vendor/avaliacao-core.js?v=8":"6ae533f9f8992b86","./vendor/formulas-core.js?v=1":"535b81552d541a6e","./vendor/pendencias-core.js?v=5":"35791981895a03f8","./vendor/agenda-core.js?v=4":"538167d2d624f68f","./vendor/aviso-dia-core.js?v=1":"abce64d3af232089","./vendor/graus-dia-core.js?v=1":"d13a58566e0c8af0","./vendor/conhecimento-core.js?v=4":"d37c7cb6157325f6","./vendor/mascara-core.js?v=5":"9e7766b9cce83517","./vendor/croqui-campo-core.js?v=6":"3776060af521919c","./vendor/fontes-core.js?v=1":"39648c546b06cf8d","./styles.css?v=65":"fa6b1e50d586b72f","./theme-2026.css?v=21":"026ec18f243fe037","./ui-campo.css?v=27":"6026d7a5f99625a2","./modulos/agracta-util.js?v=5":"7d7c0974c29b29a3","./modulos/agracta-dados.js?v=1":"46431cf27dd09032","./modulos/solo.js?v=6":"6c6dbe0a4a57d101","./modulos/sync-mescla.js?v=25":"5c8ba4005617a0cf","./modulos/estatistica-estudo.js?v=42":"cf6e6c5bdfbc9c2b","./modulos/itens.js?v=11":"cee5418ca9d2bd69","./modulos/calc-aplicacao.js?v=14":"57b624b2ea928b13","./modulos/equipamento.js?v=4":"234b5ceac6e164cc","./modulos/equipamentos.js?v=6":"21aaf224424f426a","./modulos/gestao-trabalho.js?v=8":"b5a978134e21e8a9","./modulos/aplicacao-memoria.js?v=14":"02d5b04be2bf718d","./modulos/avaliacao.js?v=34":"39001d74b2ef7011","./modulos/escala-diagramatica.js?v=2":"be1fa099659d448e","./modulos/formulas-avaliacao.js?v=3":"9ca53293b1fd3407","./modulos/historico-nota.js?v=4":"5fd47646d333124b","./modulos/laboratorio.js?v=11":"137a46906197cdf4","./modulos/backup-exportar.js?v=12":"0d2964d50b65ade4","./modulos/registro-bpl.js?v=21":"cde465cec6203b65","./modulos/hoje-busca.js?v=9":"2a43bbf6071a2ee1","./modulos/janela-ambiental.js?v=9":"0be1fa95adb1de21","./modulos/graus-dia.js?v=6":"20f3ee0db5bf3b97","./modulos/avaliacao-conferencia.js?v=14":"53580797d6a59a89","./modulos/exportar-estudo.js?v=26":"2ba980c0036aa788","./modulos/agenda.js?v=4":"68328a9cacd60d76","./modulos/aviso-celular.js?v=1":"7adcf5dbdbd31696","./modulos/ndvi-gps.js?v=4":"bd747040f2c5b61a","./modulos/notas-campo.js?v=6":"4bf8721afc79a974","./modulos/clima.js?v=4":"92777342e2c8242a","./modulos/quadra.js?v=5":"17a0b9e6a3dfb9aa","./modulos/fenologia.js?v=1":"f45f2348f0054618","./modulos/estudo-modelo.js?v=3":"4df4a782fd24aa38","./modulos/identidade.js?v=1":"6d4d025919b5ed70","./modulos/trilha-avaliacao.js?v=15":"6bf72eca3cf6b7ac","./modulos/delineamento.js?v=7":"2363edb2037c944e","./modulos/eventos-estudo.js?v=3":"0e03c603c56b088b","./modulos/ficha-pecas.js?v=3":"c3f4136bf230bb24","./modulos/painel-estudo.js?v=12":"11ba897cca04124e","./modulos/protocolo-importar.js?v=5":"2ba38325180cd6c6","./modulos/janela-protocolo.js?v=3":"ec728e26f23dfb25","./modulos/achados-estudo.js?v=3":"918a8e574fc2dc8f","./modulos/prancha-estudo.js?v=9":"6f723202e60909fe","./modulos/croqui-prancha.js?v=2":"96117c3e7c298de2","./modulos/tratamento-mistura.js?v=5":"d1b459bfdb386c37","./modulos/avaliacoes-programadas.js?v=5":"09034d437ee23224","./modulos/aplicacao-condicoes.js?v=17":"5196f9c5f2d82037","./modulos/carimbo-aplicacao.js?v=16":"df999f2dc26e9cb6","./modulos/admin-conformidade.js?v=4":"14278a80a27aed6f","./modulos/protocolo-planilha.js?v=9":"dc9c2304a8a1c044","./modulos/ficha-estudo.js?v=23":"7eece420a08169d2","./modulos/garantia-qualidade.js?v=10":"a1308eb38af7f0ff","./modulos/sorteio-acoes.js?v=7":"2dd9b4f460043507","./modulos/cadastro-assistente.js?v=4":"d7cbe1e5011c5385","./modulos/cadastro-tela.js?v=9":"f54f1a53bc6ead39","./modulos/cadastro-salvar.js?v=12":"b2e2218219b33a80","./modulos/cadastro-ajudantes.js?v=2":"0f41f8845bb39ae0","./modulos/croqui-onde-estou.js?v=2":"b3c5cd969e26916c","./modulos/croqui-editor.js?v=6":"e8892d1059cf9adf","./modulos/croqui-mapa.js?v=5":"95542289b9c9199c","./modulos/mascara-mapa.js?v=3":"7161bd5fee4dcbe4","./modulos/login-acesso.js?v=6":"e76dbd5875765c51","./modulos/editor-quadras.js?v=4":"327b26cd92b03dd7","./modulos/locais-quadras.js?v=7":"eb28470b19652809","./modulos/locais-tela.js?v=7":"3a4973d6d32cfcb8","./modulos/medir-area.js?v=1":"ffb34ce0d7605cc2","./modulos/mapa-base.js?v=3":"86021c634f3f38c5","./modulos/momento-acompanhamento.js?v=3":"eb418b6a18847d01","./modulos/estudo-agenda-base.js?v=4":"9108ee795b51abc3","./modulos/menu-instalar.js?v=3":"1a46d1a58613227d","./modulos/mapa-desenho.js?v=6":"f410bc8e2573f360","./modulos/janela-cartao-rede.js?v=4":"8a6db75995b2479e","./app.js?v=377":"14f169853fcc218b","./satelites.css?v=4":"c9fdb5bcdcc5e874","./vendor/satelites-core.js?v=2":"4a3ba36304eb959b","./satelites.js?v=6":"e58f629107de0ac3","./vendor/observacao-core.js?v=1":"37cd3c41e75e993c","./vendor/eventos-core.js?v=3":"f948a694c3b185ce","./vendor/assinatura-core.js?v=3":"9e281b983378a9ae","./vendor/gq-core.js?v=5":"e8ab2dcd21e356f7","./eventos-app.js?v=9":"324a32b6047aee17","./trilha-formal.js?v=8":"321d019ff3e5a5e8","./vendor/eppo-core.js?v=1":"3b3e440569ac5367","./vendor/arm-core.js?v=4":"d0ab1472857a5ddd","./data/eppo.json?v=1":"01cb32836c589fac","./conhecimento-canonico.js?v=6":"609cb7a27ae8e432","./vendor/leaflet.js?v=2":"db49d009c841f5ca","./vendor/leaflet.css":"337bfca5cabd03b3","./vendor/leaflet-rotate.js?v=2":"f90b3c0fdcdb1878","./vendor/Leaflet.ImageOverlay.Rotated.js?v=2":"5e96c52a3478236c","./vendor/quadras-default.js?v=2":"8418fd6869108381","./vendor/biocalc-campo-core.js?v=11":"b97bac93b3394d02","./vendor/aplicacao-core.js?v=3":"294b65b53ee82077","./vendor/nutricao-core.js?v=2":"eb3ba71d71ac0697","./vendor/concordancia-core.js":"68e2f232caa022b8","./vendor/dose-core.js?v=11":"fd1067d806e51b46","./vendor/consumo-core.js?v=4":"5ec335e8a0057180","./vendor/protocolo-core.js?v=5":"92994e946d045ca9","./vendor/protocolo-vivo-core.js?v=7":"45d3c235f68d12dc","./vendor/versoes-core.js?v=6":"0a9a86a1236df34e","./vendor/campo-inteligente-core.js?v=3":"b9e7d84d328aaf00","./campo-inteligente.js?v=11":"b1968d9a2434ebb2","./vendor/fotos-notas-core.js?v=1":"f40787491b73be67","./vendor/arena-core.js?v=3":"07a8f4e17e6738d2","./vendor/bioensaio-core.js?v=5":"15798ebaf025901a","./vendor/armazenamento-core.js?v=3":"41c2e7b8ef7cee2a","./vendor/agrofit-core.js?v=2":"515fcd76350b66b3","./vendor/ativos-en-core.js?v=1":"e3c23e8256c7181d","./vendor/bbch-core.js?v=2":"a16c22d322fe1240","./vendor/janela-core.js?v=2":"ec7c63a73b1863e2","./vendor/acompanhamento-core.js?v=1":"0a472d0f9b4b4918","./vendor/historico-core.js?v=1":"1c182a8baf04dbac","./data/agrofit.json?v=2":"6ff624124a8ba97f","./data/agrofit-culturas.json?v=2":"332f06707583765c","./vendor/biocalc-lab-core.js?v=5":"3a24b1a9894bbc9f","./vendor/xlsx.full.min.js":"cc015130aa8521e7","./vendor/jszip.min.js":"acc7e41455a80765","./vendor/firebase-app-compat.js":"836e69d5fce244f3","./vendor/firebase-auth-compat.js":"961c9419300b0dd9","./vendor/firebase-firestore-compat.js":"95acd67387dabdc3","./firebase-config.js":"a7ead2e9c735e421","./firebase-sync.js?v=70":"610552be343b04bc","./backup-cripto.js?v=1":"850da7f1dbfd2f0e","./acesso-horario.js?v=17":"351ba91e64794324","./vendor/papeis-core.js?v=2":"ff3628513954b79c","./vendor/equipamentos-core.js?v=1":"6704c1a3968eaec9","./vendor/gestao-core.js?v=1":"60d50eb7bb126bd5","./vendor/historico-nota-core.js?v=3":"16ba299360a23235","./papeis-app.js?v=11":"007b42ffda220038","./ui-campo.js?v=48":"9a7e9efc58e5bfeb","./voltar.js?v=10":"2ced90ca82644bed","./alvos-catalogo.js?v=2":"5d0e38f57feddaed","./manifest.webmanifest":"a59d2dd2e0a4fff2","./icon-192.png?v=3":"71e19407b70438d6","./icon-512.png?v=3":"3b1648d3c71a5092","./apple-touch-icon.png?v=1":"ab1cc7b1c3200517","./iphone.js?v=1":"4c08b9ae8c8b80ad","./pwa-update.js?v=52":"a3569ca1a615b28e","./p2p-sync.js?v=7":"880dffacb1d7e624","./estatistica.js?v=8":"59949431f368ceb0","./croqui.html":"3af1580c0bff192c","./prancha.html":"7c401bb693483c75","./fontes/plex.css?v=1":"784e43a6988ba7fd","./fontes/IBMPlexSans.woff2":"e2291e842cf5af16","./fontes/IBMPlexSansCondensed-400.woff2":"456bf5cda9c0b1f1","./fontes/IBMPlexSansCondensed-500.woff2":"e3b4fd97fd20bc70","./fontes/IBMPlexSansCondensed-600.woff2":"3d72a0923c583035","./fontes/IBMPlexSerif-400.woff2":"cb2c5eee2c0a43ff","./fontes/IBMPlexSerif-400i.woff2":"d3f861b1ca55e50c","./fontes/IBMPlexMono-400.woff2":"7ced53420784c93c","./fontes/IBMPlexMono-500.woff2":"6e618344335cc436","./probit.html":"5be46392fccb8b4b","./probit.js?v=4":"9df70f49a7912570","./probit.css?v=6":"0b67628b269afb3b","./vendor/probit-core.js?v=2":"b3a9db51ba0569c9","./estatistica/index.html":"a344dcb347e522c7","./estatistica/pacote-reproducao.js?v=bioensaio-auditoria-40":"70eff9439dd2f19a","./estatistica/app.js?v=bioensaio-auditoria-46":"c104802c80a7c70d","./estatistica/reproducao/reproduzir.R":"2b8246c4002b2e84","./estatistica/reproducao/reproduzir.py":"c1628939e3a79937","./estatistica/styles.css?v=bioensaio-auditoria-31":"14a0ef9cb1f72970","./estatistica/exemplos.js?v=bioensaio-auditoria-26":"4ec2c9baf8787c80","./estatistica/motor-worker.js?v=bioensaio-auditoria-31":"a0ec81379fc90f03","./estatistica/manifest.webmanifest?v=bioensaio-auditoria-25":"dd33d681f5ada816","./estatistica/lib/xlsx.full.min.js":"c9506197caf809a0","./estatistica/pyodide/pyodide.js":"037907919d58ac79","./estatistica/bioengine/__init__.py":"8dd7629fcab2c754","./estatistica/bioengine/detect.py":"1ebc0321b580ece4","./estatistica/bioengine/diagnostics.py":"38049dc9ec82bb85","./estatistica/bioengine/doseresponse.py":"84651e8ecd56a88d","./estatistica/bioengine/posthoc.py":"473675472417c389","./estatistica/bioengine/anova.py":"80ac30a54ba209ea","./estatistica/bioengine/contrastes.py":"7a86a5967e3fe4ff","./estatistica/bioengine/mistos.py":"f4312608d5a36751","./estatistica/bioengine/equivalencia.py":"ffc81df4dfc4caef","./estatistica/bioengine/dosecontinua.py":"f00a4e78e0723277","./estatistica/bioengine/poder.py":"37ca11d4a4d921ed","./estatistica/bioengine/glmcount.py":"c86359aad3661c71","./estatistica/bioengine/decide.py":"2a08f37d3534732f","./estatistica/bioengine/tempo.py":"09dd4d1ea529d6a0","./estatistica/bioengine/validacao.py":"3d18bbc9d3680521","./estatistica/bioengine/forense.py":"3f05218ffd5f4614","./estatistica/bioengine/efeito.py":"b3591ae61afc9cb7","./estatistica/bioengine/subdividida.py":"a3ba1e68c7d391d8","./modelos/modelo-protocolo.xls":"a7b1b838f14dcf70","./modelos/protocolo-sinergista.xlsx":"1916c77ec5f5aeb5"};
function impressaoDigital(resp){
  return resp.clone().arrayBuffer().then(function(b){ return self.crypto.subtle.digest('SHA-256', b); }).then(function(h){
    return Array.prototype.map.call(new Uint8Array(h).subarray(0, 8), function(x){ return (x < 16 ? '0' : '') + x.toString(16); }).join('');
  });
}
/* O que acabou de baixar bate com a impressão digital desta versão? Durante uma
   publicação o servidor pode entregar arquivo da anterior, e ele ficava guardado
   até a próxima. Se não bate, a instalação falha, a versão ativa segue e o
   navegador tenta de novo. */
function conferirBaixados(c, urls){
  if(!(self.crypto && self.crypto.subtle && typeof Uint8Array === 'function')) return Promise.resolve();
  return Promise.all(urls.filter(function(u){ return CONFERENCIA[u]; }).map(function(u){
    return c.match(u).then(function(r){ return r ? impressaoDigital(r) : null; }).then(function(h){
      if(h && h !== CONFERENCIA[u]) throw new Error('arquivo de outra versão: ' + u);
    });
  }));
}
/* A página só vira a cópia offline se for DESTA versão: a nova pede arquivos que
   só chegam com o pacote dela. Com sinal fraco logo após uma publicação, o
   aparelho trocava a página e ficava sem abrir no campo. */
function paginaDestaVersao(resp){
  return resp.clone().text().then(function(t){
    var m = /runtime-status\.js\?v=(\d+)/.exec(t);
    return !!m && m[1] === CACHE.replace(/\D/g, '');
  }, function(){ return false; });
}
/* Devolve os endereços que ainda precisam vir da rede. */
function reaproveitar(cacheNovo, urls){
  var podeConferir = self.crypto && self.crypto.subtle && typeof Uint8Array === 'function';
  if(!podeConferir) return Promise.resolve(urls);
  return caches.keys().then(function(ks){
    var velhos = ks.filter(function(k){ return /^agracta-app-v/.test(k) && k !== CACHE; });
    if(!velhos.length) return urls;
    return Promise.all(velhos.map(function(k){ return caches.open(k); })).then(function(abertos){
      var faltam = [], i = 0;
      function um(){
        if(i >= urls.length) return null;
        var url = urls[i++], certo = CONFERENCIA[url];
        if(!certo){ faltam.push(url); return um(); }
        return Promise.all(abertos.map(function(c){ return c.match(url); })).then(function(rs){
          rs = rs.filter(function(r){ return r && r.ok && !r.redirected; });
          return Promise.all(rs.map(impressaoDigital)).then(function(hs){
            var n = hs.indexOf(certo);
            if(n < 0){ faltam.push(url); return null; }
            return cacheNovo.put(url, rs[n]);
          });
        }).then(um);
      }
      /* Seis de cada vez: rápido sem encher a memória do celular. */
      return Promise.all([um(), um(), um(), um(), um(), um()]).then(function(){ return faltam; });
    });
  }).catch(function(){ return urls; });
}
self.addEventListener('install', function(e){
  /* Um portal de Wi-Fi pode redirecionar também durante a atualização.
     addAll é atômico: se houver redirecionamento, a versão ativa continua disponível. */
  /* cache:'reload' — a cópia do pré-cache vem SEMPRE da rede. Sem isso o
     navegador podia entregar a cópia que ele guardou (o Pages manda guardar
     10 min) e um arquivo de mesmo endereço, como o runtime-status.js, ficava
     preso na versão anterior dentro do cache da versão nova. */
  e.waitUntil(caches.open(CACHE).then(function(c){
    return reaproveitar(c, ASSETS).then(function(faltam){
      return c.addAll(faltam.map(function(url){ return new Request(url, {redirect:'error', cache:'reload'}); })).then(function(){ return conferirBaixados(c, faltam); });
    });
  }).then(function(){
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
   ficava pendurado (sem falhar) e a tela ficava branca. Passado 1,5 s, se há
   cópia guardada ela abre; a resposta da rede, quando chegar, atualiza o cache
   para a próxima abertura. Sem cópia guardada, espera a rede como antes. Eram
   3,5 s de tela branca a cada abertura em sinal fraco (medido em 26/12/2026). */
var PRAZO_REDE_MS = 1500;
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
          return paginaDestaVersao(resp).then(function(sim){
            return sim ? caches.open(CACHE).then(function(c){ return c.put('./index.html', copy); }) : null;
          }).then(function(){ return resp; }, function(){ return resp; });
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
