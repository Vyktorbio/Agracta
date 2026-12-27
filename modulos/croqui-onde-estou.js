/* AGRACTA — MAPA: ONDE EU ESTOU (A PARCELA DEBAIXO DOS PÉS)
 *
 * Tirado do app.js na versão 526, sem mudar o corpo de nenhuma função.
 * Andando no ensaio, a pergunta é em qual parcela a pessoa está pisando
 * agora. Aqui moram: os croquis que valem para a busca, ligar e desligar o
 * acompanhamento do GPS, o erro do GPS, achar a parcela a partir da posição
 * (dentro, incerta, no vão ou fora, com a precisão do aparelho), o painel
 * e o desenho na tela.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ============ ONDE EU ESTOU: A PARCELA DEBAIXO DOS PÉS =====================
   O croqui já diz onde cada parcela está. Andando no ensaio, a pergunta é a
   inversa — em qual delas estou pisando agora? —, e ela não é de conforto: a
   parcela não tem placa dizendo qual é. Quem avalia uma parcela pensando que é
   a vizinha lança a nota no tratamento errado, e esse erro não aparece em
   lugar nenhum depois: o dado fica com cara de dado, a estatística roda, e o
   resultado é de outro ensaio.

   A CONTA É DO MOTOR, A TELA É DAQUI. Quem decide o veredito — e quem se
   recusa a escolher uma parcela quando o erro do GPS alcança a vizinha — é o
   `CroquiCore.ondeEstou`. Aqui moram a leitura contínua, o realce no mapa e o
   letreiro.

   TRÊS COISAS QUE ESTE MODO NÃO FAZ, de propósito:
   - não escolhe parcela no empate: mostra as candidatas, na tela e no mapa;
   - não abre avaliação sozinho: ele diz onde você está, não o que fazer;
   - não persegue o mapa a cada leitura. Centraliza UMA vez, na primeira, e
     depois deixa o mapa quieto — no campo a tela puxando sozinha a cada
     segundo tira o mapa da mão de quem está tentando olhar a lavoura. */

var _croquiEu=null;
var _CROQUI_EU_ORDEM={dentro:0, incerta:1, vao:2, fora:3};

/* Os croquis que valem para esta pergunta: só ensaio em andamento e só quem
   tem posição salva e desenho possível. Mesma regra do resto do mapa. */
function croquiEuAlvos(){
  var out=[];
  Object.keys(data||{}).forEach(function(qid){
    if(qid==='__config') return;
    estudosAtivos(qid).forEach(function(st){
      var pos=croquiPos(st); if(!pos) return;
      var g=croquiGrade(st,pos); if(!g.parcelas.length) return;
      out.push({qid:qid, st:st, pos:pos, g:g});
    });
  });
  return out;
}
function croquiEuLigado(){ return !!_croquiEu; }
function croquiEuAlternar(){ if(_croquiEu) croquiEuDesligar(); else croquiEuLigar(); }
function croquiEuLigar(){
  if(_croquiEu) return;
  if(!_map) initMap();
  croquiCss();
  if(!navigator.geolocation){ alert('Este navegador não oferece GPS.'); return; }
  if(location.protocol==='file:'){ alert('Abrindo o arquivo direto (file://) o navegador bloqueia o GPS. Use o app instalado ou o endereço https.'); return; }
  var alvos=croquiEuAlvos();
  if(!alvos.length){
    alert('Nenhum ensaio em andamento tem croqui posicionado no mapa.\n\nPosicione o croqui na ficha do ensaio antes — sem ele não há parcela para localizar.');
    return;
  }
  /* Localizar contra um desenho invisível seria adivinhação: a camada acende
     junto, senão o realce da parcela aparece sozinho no meio do nada. */
  if(!_croquiOn) toggleCroquis();
  _croquiEu={watch:null, camada:LF.layerGroup().addTo(_map), centrou:false, leitura:null,
             alvos:alvos, alvosEm:Date.now()};
  var b=document.getElementById('croquiEuBtn'); if(b) b.classList.add('on');
  croquiEuHud(null);
  try{
    _croquiEu.watch=navigator.geolocation.watchPosition(croquiEuPosicao, croquiEuErro,
      {enableHighAccuracy:true, maximumAge:1000, timeout:20000});
  }catch(e){ croquiEuDesligar(); alert('Falha ao iniciar o GPS: '+((e&&e.message)||e)); }
}
function croquiEuDesligar(){
  if(!_croquiEu) return;
  if(_croquiEu.watch!=null){ try{ navigator.geolocation.clearWatch(_croquiEu.watch); }catch(e){} }
  if(_croquiEu.camada){ try{ _map.removeLayer(_croquiEu.camada); }catch(e){} }
  _croquiEu=null;
  var h=document.getElementById('croquiEuHud'); if(h) h.remove();
  var b=document.getElementById('croquiEuBtn'); if(b) b.classList.remove('on');
}
function croquiEuErro(err){
  if(!_croquiEu) return;
  var c=(err&&err.code)|0;
  if(c===1){ croquiEuDesligar(); alert('Permissão de localização negada. Libere o acesso ao GPS para este site nos ajustes do aparelho.'); return; }
  /* Erro passageiro não encerra o modo: a leitura seguinte costuma vir boa, e
     desligar por causa dela deixaria a pessoa sem nada no meio do ensaio. */
  var t=document.getElementById('croquiEuTxt');
  if(t) t.textContent=(c===2)?'Sem sinal agora — a última leitura continua na tela.':'O GPS demorou; tentando de novo.';
}
/* A LEITURA. Cada posição é comparada com TODOS os croquis em andamento, e
   fica o melhor veredito: estar dentro de um ensaio vale mais que estar perto
   de outro. Ensaios vizinhos no mesmo talhão são o caso comum. */
function croquiEuPosicao(p){
  if(!_croquiEu) return;
  var lat=p.coords.latitude, lng=p.coords.longitude;
  var acc=(p.coords.accuracy==null?0:p.coords.accuracy);
  /* A LISTA DE CROQUIS NÃO SE REFAZ A CADA LEITURA. Montar os alvos normaliza
     cada estudo e refaz a randomização — barato uma vez, caro a cada segundo
     no celular de quem vai passar o dia no talhão. Um ensaio novo aparece no
     máximo oito segundos depois, o que ninguém percebe andando. */
  if(!_croquiEu.alvos || (Date.now()-(_croquiEu.alvosEm||0))>8000){
    _croquiEu.alvos=croquiEuAlvos(); _croquiEu.alvosEm=Date.now();
  }
  var melhor=null;
  _croquiEu.alvos.forEach(function(alvo){
    var r=CroquiCore.ondeEstou(lat,lng,acc,alvo.g,alvo.pos);
    r.alvo=alvo;
    if(!melhor) { melhor=r; return; }
    var a=_CROQUI_EU_ORDEM[r.nivel], b=_CROQUI_EU_ORDEM[melhor.nivel];
    if(a<b || (a===b && r.distancia<melhor.distancia)) melhor=r;
  });
  _croquiEu.leitura={lat:lat, lng:lng, acc:acc};
  croquiEuDesenhar(melhor);
  croquiEuHud(melhor);
  if(!_croquiEu.centrou){
    _croquiEu.centrou=true;
    try{ _map.setView([lat,lng], Math.max(_map.getZoom()||18, 19)); }catch(e){}
  }
}
/* O REALCE, E POR QUE ELE É AZUL.
   A primeira versão acendia a parcela em verde e as candidatas em âmbar. Isso
   deixou de poder ser assim quando a parcela no mapa passou a ser pintada pelo
   ANDAMENTO DA AVALIAÇÃO (croqui-parcelas.js): ali verde já quer dizer
   "concluída" e âmbar já quer dizer "parcial". Duas coisas diferentes com a
   mesma cor, no mesmo desenho, é exatamente o tipo de mentira silenciosa que
   este croqui inteiro existe para evitar — quem olha de relance lê a cor, não
   o letreiro.

   Azul é a cor do GPS neste app desde antes: a bolinha de "você está aqui" e o
   círculo de incerteza são azuis. Então o realce fala azul, e a CERTEZA se
   distingue pela FORMA, não pelo tom: contorno cheio e grosso quando a leitura
   responde; tracejado e apagado quando ela não separa as candidatas. Assim o
   andamento continua dono do verde, do âmbar e do vermelho, e o GPS continua
   dono do azul.

   E O REALCE MORA EM PAINEL PRÓPRIO. A camada do croqui é limpa e redesenhada
   a cada zoom; como as parcelas entram no mapa depois, elas passariam por cima
   do realce e o enterrariam justamente com as cores de andamento. Um painel
   acima do overlay resolve de uma vez, sem depender de quem desenha primeiro. */
var CROQUI_EU_AZUL='#6ec1ff';
function croquiEuPainel(){
  if(!_map||!_map.createPane) return undefined;
  if(!_map.getPane('croquiEu')){
    var pn=_map.createPane('croquiEu');
    pn.style.zIndex=460;                 /* acima do overlayPane (400), abaixo dos marcadores (600) */
    pn.style.pointerEvents='none';       /* o toque continua sendo da parcela, que abre a ficha dela */
  }
  return 'croquiEu';
}
function croquiEuDesenhar(r){
  if(!_croquiEu||!_croquiEu.camada) return;
  var cam=_croquiEu.camada; cam.clearLayers();
  var l=_croquiEu.leitura; if(!l) return;
  var pane=croquiEuPainel();
  if(r&&r.alvo&&r.candidatas&&r.candidatas.length){
    var certeza=(r.nivel==='dentro');
    r.candidatas.forEach(function(cel){
      var soUma=(certeza && cel===r.parcela);
      LF.polygon(CroquiCore.cantosDaParcela(cel,r.alvo.pos),
        {pane:pane, color:CROQUI_EU_AZUL, weight: soUma?3.5:2, opacity: soUma?1:.85,
         dashArray: soUma?null:'5,4',
         fill:true, fillColor:CROQUI_EU_AZUL, fillOpacity: soUma?.30:.08,
         interactive:false}).addTo(cam);
    });
  }
  if(l.acc>0){
    LF.circle([l.lat,l.lng],{pane:pane, radius:l.acc, color:CROQUI_EU_AZUL, weight:1, opacity:.9,
      fillColor:CROQUI_EU_AZUL, fillOpacity:.10, interactive:false}).addTo(cam);
  }
  LF.marker([l.lat,l.lng],{icon:LF.divIcon({className:'gps-dot',html:'<div></div>',iconSize:[20,20],iconAnchor:[10,10]}),zIndexOffset:1400, interactive:false}).addTo(cam);
}
/* O LETREIRO. O nome grande é o que se lê de relance com o celular na mão; o
   resto é o porquê. Quando o sinal não separa as parcelas, o nome grande passa
   a ser a dúvida ("5A ou 3A") — nunca uma das duas, porque escolher em
   silêncio é o erro que este modo existe para evitar. */
function croquiEuHud(r){
  var h=document.getElementById('croquiEuHud');
  if(!h){
    h=document.createElement('div'); h.id='croquiEuHud'; h.className='croqui-eu';
    h.innerHTML='<button class="croqui-eu-x" onclick="croquiEuDesligar()">Parar</button>'
      +'<div class="croqui-eu-nome" id="croquiEuNome">procurando…</div>'
      +'<div class="croqui-eu-txt" id="croquiEuTxt">Aguardando a primeira leitura do GPS.</div>'
      +'<div class="croqui-eu-pe" id="croquiEuPe"></div>';
    document.body.appendChild(h);
  }
  if(!r) return;
  var nome=document.getElementById('croquiEuNome'), txt=document.getElementById('croquiEuTxt'), pe=document.getElementById('croquiEuPe');
  var titulo;
  if(r.nivel==='dentro') titulo=CroquiCore.nomeDaParcela(r.parcela);
  else if(r.nivel==='incerta') titulo=(r.candidatas||[]).slice(0,2).map(CroquiCore.nomeDaParcela).join(' ou ')+((r.candidatas||[]).length>2?' …':'');
  else if(r.nivel==='vao') titulo='no vão';
  else titulo='fora do croqui';
  h.className='croqui-eu '+r.nivel;
  if(nome) nome.textContent=titulo;
  if(txt) txt.textContent=r.texto+((r.alvo&&r.alvo.g&&r.alvo.g.avisoLugar)?(' '+r.alvo.g.avisoLugar):'');
  if(pe&&r.alvo) pe.textContent=(r.alvo.st.codigo||r.alvo.st.nome||r.alvo.st.id)+' · '+quadraNome(r.alvo.qid);
}
