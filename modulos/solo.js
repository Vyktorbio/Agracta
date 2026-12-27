/* AGRACTA — SOLO E NUTRIÇÃO
 *
 * Tirado do app.js na versão 482, sem mudar o corpo de nenhuma função:
 * - classe de solo da quadra pelos levantamentos da Embrapa (SiBCS), com cache,
 *   propriedades estimadas e o solo observado em campo;
 * - análise de solo do laboratório, calagem e recomendação (a conta mora em
 *   vendor/nutricao-core.js; aqui ficam a ponte e a tela);
 * - a camada de solo no mapa, com recorte pelas quadras e legenda.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o mesmo
 * nome. As funções usam coisas do app.js (data, _map, proxyFetch, save) só quando
 * são chamadas, nunca ao carregar. A única ligação na carga era SOLO_PROXY, que
 * copia NDVI_PROXY; desde a versão 498 as duas moram em modulos/ndvi-gps.js.
 */

/* ===================== SOLO — classe pedológica da quadra (Embrapa / SiBCS) =========
   O solo era o único dado de caracterização que continuava sendo digitado à mão, a
   cada protocolo, como "solo argiloso". Sem procedência, sem poder cruzar com
   resultado nenhum. Como a quadra já tem polígono, dá para perguntar aos
   levantamentos pedológicos oficiais em vez de redigitar.

   Duas honestidades que este bloco precisa manter, porque o dado é cartográfico:

   1) ESCALA. O mapa nacional é 1:5.000.000 — diz a região, não o talhão. Só alguns
      estados têm 1:250.000. A ficha mostra sempre a escala REAL da resposta e avisa
      quando ela é grosseira, em vez de exibir uma classe com ar de verdade medida.
   2) CARTOGRÁFICO ≠ OBSERVADO. `cartografico` vem do mapa e pode ser reconsultado à
      vontade; `observado` é a análise de campo/laboratório e o mapa nunca a
      sobrescreve. Quem abre uma trincheira sabe mais que o levantamento.

   Quadra de laboratório não tem polígono e é pulada, como o NDVI já faz. ===== */
/* SOLO_PROXY (o mesmo proxy do NDVI) é declarado em modulos/ndvi-gps.js, logo depois de NDVI_PROXY. */
var SOLO_CACHE_KEY='agracta-solo-v1', SOLO_CACHE_TTL=30*24*3600*1000;  /* solo não muda */
var SOLO_WMS='https://geoinfo.dados.embrapa.br/geoserver/ows';
var _soloSeq=0, _soloEstado={};         /* qid -> 'buscando' | 'erro' | null */

/* Cor por ordem do SiBCS — a mesma lógica aditiva de CC/FEN lá no topo do arquivo. */
var SOLO_CORES={Latossolo:'#b5502e',Argissolo:'#c8763c',Nitossolo:'#9c3b2a',
  Neossolo:'#c9a227',Cambissolo:'#8a6d3b',Gleissolo:'#4a7c8c',Planossolo:'#7d8a9c',
  Plintossolo:'#a05a5a',Luvissolo:'#b08d57',Chernossolo:'#4a4a3a',
  Espodossolo:'#6b5b7b',Organossolo:'#3d3226',Vertissolo:'#5a5a4a',_:'#8a7f6a'};
function soloCor(ordem){ return SOLO_CORES[ordem]||SOLO_CORES._; }

/* ----- Estado guardado em data[qid].solo — sem schema novo -----
   o documento da quadra na nuvem leva o objeto data[qid] inteiro (splitState,
   firebase-sync.js): sincroniza de graça, e o merge é chave-a-chave. Mesmo caminho que data[qid].tipo usou. */
function soloDaQuadra(id){ var d=(typeof data!=='undefined'&&data[id])||{}; return (d.solo&&d.solo.cartografico)||null; }
function soloObservado(id){ var d=(typeof data!=='undefined'&&data[id])||{}; return (d.solo&&d.solo.observado)||null; }

function _soloGeom(id){
  ensureQGEO();
  var pts=QGEO&&QGEO[id]; if(!pts||pts.length<3) return null;
  var ring=pts.map(function(p){return [p[1],p[0]];}); ring.push(ring[0]);  /* GeoJSON é lng,lat */
  return {type:'Polygon', coordinates:[ring]};
}

/* Cache local por coordenada arredondada (~110 m), no molde do cache de datas do
   NDVI em ui-campo.js. Serve para quadra nova em região já consultada não precisar
   de rede — e para o app de campo responder offline. */
function _soloChaveCoord(ctr){ return ctr?((+ctr[0]).toFixed(3)+'|'+(+ctr[1]).toFixed(3)):null; }
function _soloLerCache(k){
  if(!k) return null;
  try{
    var c=JSON.parse(localStorage.getItem(SOLO_CACHE_KEY)||'null');
    if(c&&c[k]&&(Date.now()-c[k].ts)<SOLO_CACHE_TTL) return c[k].val;
  }catch(e){}
  return null;
}
function _soloGravarCache(k,val){
  if(!k||!val) return;
  try{
    var c=JSON.parse(localStorage.getItem(SOLO_CACHE_KEY)||'null')||{};
    c[k]={ts:Date.now(), val:val};
    var ks=Object.keys(c);
    if(ks.length>60){ ks.sort(function(a,b){return c[a].ts-c[b].ts;}); delete c[ks[0]]; }
    localStorage.setItem(SOLO_CACHE_KEY, JSON.stringify(c));
  }catch(e){}
}

/* PONTO ÚNICO DE ESCRITA do registro de solo.
   Três vezes neste módulo o objeto foi montado do zero e apagou em silêncio a
   metade que não vinha daquela operação — a mesma armadilha do saveE(). Em vez de
   lembrar de carregar tudo adiante em cada lugar, só se aplica o pedaço que mudou:
   o que não veio no patch permanece por construção. */
function _soloSet(id, patch){
  if(!data[id]) return;
  var solo=data[id].solo||{};
  for(var k in patch){ if(Object.prototype.hasOwnProperty.call(patch,k)) solo[k]=patch[k]; }
  data[id].solo=solo;
  data[id]._ts=_agoraTS(data[id]._ts);
  try{ save(); }catch(e){}
}
function _soloGravar(id, cart){ _soloSet(id, {cartografico:cart}); }

/* Consulta a classe pedológica da quadra. Molde do _carimboNdvi: pede, valida os
   dois níveis (r.ok e d.error) e chama de volta — nunca falha em silêncio. */
function consultarSolo(id, cb, forcar){
  cb=cb||function(){};
  if(typeof isQuadraLab==='function' && isQuadraLab(id)){ cb(null); return; }
  var geom=_soloGeom(id);
  if(!geom){ cb(null); return; }
  if(!forcar && soloDaQuadra(id)){ cb(soloDaQuadra(id)); return; }

  var ctr=quadraCenter(id), chave=_soloChaveCoord(ctr);
  if(!forcar){
    var doCache=_soloLerCache(chave);
    if(doCache){ _soloGravar(id, doCache); cb(doCache); return; }
  }

  var seq=++_soloSeq;
  _soloEstado[id]='buscando';
  try{ if(curV===id && typeof showD==='function') showD(id); }catch(e){}

  proxyFetch(SOLO_PROXY+'/solo?geom='+encodeURIComponent(JSON.stringify(geom)))
    .then(function(r){ if(r&&r.ok===false) throw new Error('o servidor respondeu '+r.status); return r.json(); })
    .then(function(d){
      if(seq!==_soloSeq) return;                    /* resposta atrasada de outra quadra */
      if(!d||d.error) throw new Error((d&&d.error)||'resposta vazia');
      var cart={
        fonte:d.fonte||'embrapa-wfs', camada:d.camada||null, titulo:d.titulo||null,
        classe:d.classe||null, ordem:d.ordem||null, sigla:d.sigla||null,
        escala:d.escala||null, escalaN:d.escalaN||null, sibcs:d.sibcs||null,
        unidades:d.unidades||[], metodo:d.metodo||null,
        semCobertura:!!d.semCobertura,
        /* procedência, na forma do carimbo: quando foi consultado e por qual versão */
        ts:Date.now(), iso:new Date().toISOString(), app:(typeof APP_VER!=='undefined'?APP_VER:null)
      };
      _soloEstado[id]=null;
      _soloGravarCache(chave, cart);
      _soloGravar(id, cart);
      try{ if(curV===id && typeof showD==='function') showD(id); }catch(e){}
      cb(cart);
    })
    .catch(function(err){
      if(seq!==_soloSeq) return;
      _soloEstado[id]={erro:_msgRede(err,'a consulta de solo não carregou')};
      try{ if(curV===id && typeof showD==='function') showD(id); }catch(e){}
      cb(null);
    });
}

/* Botão da ficha: reconsulta ignorando cache. Só o cartográfico é refeito. */
function soloAtualizar(id){ consultarSolo(id, null, true); }

/* Polígono editado ⇒ a classe pode ter mudado de unidade. Reconsulta e marca
   `revisadoEm`, sem tocar no `ts` original — a mesma regra de imutabilidade que
   _recarimbaEvento usa: o registro original é histórico, não se reescreve. */
function soloRevisar(id){
  var ant=soloDaQuadra(id);
  if(!ant) return;
  consultarSolo(id, function(novo){
    if(!novo) return;
    novo.ts=ant.ts; novo.iso=ant.iso;         /* preserva o primeiro registro */
    novo.revisadoEm=Date.now();
    _soloGravar(id, novo);
  }, true);
}

/* ----- Ficha do solo dentro do painel da quadra ----- */
function _soloCss(){
  if(document.getElementById('soloCss')) return;
  var s=document.createElement('style'); s.id='soloCss';
  s.textContent='.solo-box{margin-top:12px;border-top:1px solid var(--gp-line,rgba(255,255,255,.09));padding-top:10px;font:12px system-ui,sans-serif}'+
   '.solo-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px}'+
   '.solo-h b{font-size:10px;letter-spacing:.8px;color:var(--gp-text-3,#727c75);font-weight:700}'+
   '.solo-rf{background:none;border:1px solid var(--gp-line,rgba(255,255,255,.14));color:var(--gp-text-2,#b9c6bd);border-radius:8px;padding:6px 12px;min-height:34px;font-size:12px;font-weight:700;cursor:pointer}'+ /* 20 px de altura e letra de 10 px: difícil de tocar no campo (Uso 6) */
   '.solo-rf:hover{color:var(--gp-text,#e9ede9);border-color:rgba(255,255,255,.3)}'+
   '.solo-cl{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:var(--gp-text,#e9ede9);line-height:1.3}'+
   '.solo-dot{flex:none;width:10px;height:10px;border-radius:3px}'+
   '.solo-meta{margin-top:5px;display:flex;gap:12px;flex-wrap:wrap;font-size:10.5px;color:var(--gp-text-3,#727c75)}'+
   '.solo-meta b{color:var(--gp-text,#c9d2cb);font-weight:700}'+
   '.solo-src{display:inline-block;border-radius:999px;padding:1px 7px;font-size:9.5px;font-weight:700;letter-spacing:.3px;border:1px solid}'+
   '.solo-src.ok{color:var(--campo-icone);border-color:rgba(127,201,154,.4);background:rgba(127,201,154,.1)}'+
   '.solo-src.no{color:var(--ag-warn);border-color:rgba(201,169,127,.4);background:rgba(201,169,127,.1)}'+
   '.solo-av{margin-top:7px;border-radius:8px;padding:7px 9px;font-size:11px;line-height:1.45;border:1px solid}'+
   '.solo-av.grossa{color:var(--ag-warn);border-color:rgba(216,187,122,.32);background:rgba(216,187,122,.08)}'+
   '.solo-av.mix{color:var(--ag-info);border-color:rgba(158,196,224,.32);background:rgba(158,196,224,.08)}'+
   '.solo-un{margin-top:5px;display:flex;flex-direction:column;gap:3px}'+
   '.solo-ui{display:flex;align-items:center;gap:7px;font-size:11px;color:var(--gp-text-2,#a8b3aa)}'+
   '.solo-ui i{flex:none;width:8px;height:8px;border-radius:2px;font-style:normal}'+
   '.solo-ui b{color:var(--gp-text,#e9ede9);font-weight:700;min-width:34px}'+
   '.solo-est{color:var(--gp-text-3,#727c75);font-size:11.5px}'+
   '.solo-sub{margin-top:10px;padding-top:9px;border-top:1px dashed var(--gp-line,rgba(255,255,255,.09))}'+
   '.solo-grid{margin-top:6px;display:grid;grid-template-columns:repeat(auto-fit,minmax(78px,1fr));gap:6px}'+
   '.solo-card{background:rgba(255,255,255,.035);border:1px solid var(--gp-line,rgba(255,255,255,.08));border-radius:8px;padding:6px 8px}'+
   '.solo-card .lab{font-size:9.5px;letter-spacing:.3px;color:var(--gp-text-3,#727c75);font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
   '.solo-card .val{font-size:14px;font-weight:700;color:var(--gp-text,#e9ede9);margin-top:2px}'+
   '.solo-card .val small{font-size:9.5px;font-weight:600;color:var(--gp-text-3,#727c75)}'+
   '.solo-card .der{font-size:9px;color:var(--gp-text-3,#727c75);margin-top:2px}'+
   '.solo-form{margin-top:8px}'+
   '.solo-f{margin-bottom:7px}'+
   '.solo-f label{display:block;font-size:9.5px;letter-spacing:.5px;color:var(--gp-text-3,#727c75);font-weight:700;margin-bottom:3px}'+
   '.solo-f input,.solo-f select{width:100%;box-sizing:border-box;background:rgba(0,0,0,.25);border:1px solid var(--gp-line,rgba(255,255,255,.14));border-radius:7px;color:var(--gp-text,#e9ede9);padding:7px 8px;font-size:12.5px;font-family:inherit}'+
   '.solo-fb{display:flex;gap:6px;margin-top:9px}'+
   '.solo-ok{background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:7px;padding:6px 13px;font-size:11px;font-weight:700;cursor:pointer}'+
   '.solo-ok:hover{background:#246a31}';
  document.head.appendChild(s);
}

function soloBlocoHtml(id){
  if(typeof isQuadraLab==='function' && isQuadraLab(id)) return '';
  _soloCss();
  var est=_soloEstado[id], s=soloDaQuadra(id);
  var h='<div class="solo-box"><div class="solo-h"><b>Solo</b>';
  if(!est || !est.erro) h+='<button class="solo-rf" onclick="soloAtualizar(\''+_jsArg(id)+'\')">'+(s?'Reconsultar':'Consultar')+'</button>';
  h+='</div>';

  /* Estados explicam o que está acontecendo em vez de sumir — o chip do clima
     ensinou que sumir vira "o app está quebrado" na cabeça de quem usa. */
  if(est==='buscando') return h+'<div class="solo-est">Consultando solo…</div></div>';
  if(est&&est.erro) return h+'<div class="solo-est">Solo indisponível — '+esc(est.erro)+
    ' <button class="solo-rf" onclick="soloAtualizar(\''+_jsArg(id)+'\')">Tentar de novo</button></div></div>';
  if(!s) return h+'<div class="solo-est">Ainda não consultado.</div>'+soloObsHtml(id)+soloAnaliseHtml(id)+soloCalagemHtml(id)+soloRecomendacaoHtml(id)+'</div>';
  if(s.semCobertura) return h+'<div class="solo-est">Sem cobertura pedológica mapeada para esta coordenada.</div>'+
    '<div class="solo-meta"><span>Consultado em <b>'+esc(_soloQuando(s))+'</b></span></div>'+
    soloObsHtml(id)+soloAnaliseHtml(id)+soloCalagemHtml(id)+soloRecomendacaoHtml(id)+'</div>';

  h+='<div class="solo-cl"><span class="solo-dot" style="background:'+soloCor(s.ordem)+'"></span>'+esc(s.classe||'—')+'</div>';
  h+='<div class="solo-meta">';
  if(s.ordem) h+='<span>Ordem <b>'+esc(s.ordem)+'</b></span>';
  if(s.sigla) h+='<span>Unidade <b>'+esc(s.sigla)+'</b></span>';
  if(s.escala) h+='<span>Escala <b>'+esc(s.escala)+'</b></span>';
  if(s.sibcs) h+='<span>SiBCS <b>'+esc(s.sibcs)+'</b></span>';
  h+='<span class="solo-src ok">Embrapa</span>';
  h+='</div>';

  /* 1:1.000.000 ou pior não caracteriza talhão. Dizer isso é o mínimo para o dado
     não ser usado como se fosse análise. */
  if(s.escalaN && s.escalaN>=1000000) h+='<div class="solo-av grossa">⚠ Escala '+esc(s.escala)+
    ' — indicativo regional, não caracterização de talhão. Confirme por análise de campo.</div>';

  var un=s.unidades||[];
  if(un.length>1){
    h+='<div class="solo-av mix">⚠ A quadra atravessa '+un.length+' unidades pedológicas. '+
       'A média do ensaio vai misturar solos diferentes.</div><div class="solo-un">';
    un.forEach(function(u){
      h+='<div class="solo-ui"><i style="background:'+soloCor(u.ordem)+'"></i><b>'+(u.pct!=null?u.pct+'%':'—')+'</b>'+
         esc(u.sigla?(u.sigla+' · '+(u.classe||'')):(u.classe||'—'))+'</div>';
    });
    h+='</div>';
  }

  h+='<div class="solo-meta" style="margin-top:6px"><span>Consultado em <b>'+esc(_soloQuando(s))+'</b></span>';
  if(s.titulo) h+='<span>Fonte <b>'+esc(s.titulo)+'</b></span>';
  if(s.revisadoEm) h+='<span>Revisado após edição do polígono</span>';
  h+='</div>';

  h+=soloObsHtml(id);
  h+=soloAnaliseHtml(id);
  h+=soloCalagemHtml(id);
  h+=soloRecomendacaoHtml(id);
  return h+'</div>';
}
function _soloQuando(s){
  try{ return new Date(s.ts).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}); }catch(e){ return '—'; }
}

/* Texto curto para o relatório e para quem só quer a classe. */
function soloTexto(id){
  var s=soloDaQuadra(id);
  if(!s||s.semCobertura||!s.classe) return '';
  return s.classe;
}

/* Classe de solo para o relatório. Precedência: o que foi DIGITADO no protocolo
   vence sempre — quem preencheu à mão viu a área, e um dado cartográfico derivado
   não tem autoridade para apagar isso. O automático só ocupa a célula que hoje sai
   vazia. Observado em campo vence o cartográfico pela mesma razão. */
function soloClasseRelatorio(id, proto){
  var manual=proto&&proto.classeSolo;
  if(manual&&String(manual).trim()) return String(manual).trim();
  var ob=soloObservado(id);
  if(ob&&ob.classe&&String(ob.classe).trim()) return String(ob.classe).trim();
  return soloTexto(id);
}

/* ----- Propriedades edáficas estimadas (SoilGrids) -----
   Estimativa de modelo global, NÃO análise de solo. A tela tem de dizer isso: um
   número com cara de laudo, sem laudo por trás, é exatamente o tipo de dado que
   volta como conclusão errada num relatório. Servem para caracterizar o ambiente
   do ensaio — nunca para embasar recomendação de adubação. */
var _soloPropSeq=0, _soloPropEstado={};
function _soloPropValidar(pr){
  if(!pr||typeof pr!=='object') return false;
  if(pr.semCobertura) return true;
  var p=pr.propriedades;
  if(!p||typeof p!=='object') return false;
  var lim={clay:[0,100],sand:[0,100],silt:[0,100],phh2o:[2,12],soc:[0,1000],mo:[0,1724],cec:[0,200],bdod:[0.2,2.5]};
  var algum=false, invalido=false;
  Object.keys(lim).forEach(function(k){
    if(!p[k])return;
    var n=Number(p[k].valor), r=lim[k];
    if(!isFinite(n)||n<r[0]||n>r[1]) invalido=true;
    else algum=true;
  });
  var frac=['clay','sand','silt'];
  if(frac.every(function(k){return p[k]&&isFinite(Number(p[k].valor));})){
    var soma=frac.reduce(function(a,k){return a+Number(p[k].valor);},0);
    if(soma<85||soma>115) invalido=true;
  }
  return algum&&!invalido;
}
function soloPropriedades(id){
  var d=(typeof data!=='undefined'&&data[id])||{}, pr=(d.solo&&d.solo.propriedades)||null;
  /* Versões antigas aceitaram o índice da banda WMS como valor (0,1% para
     argila/areia/silte). Nunca volta a mostrar nem reutilizar esse registro. */
  return _soloPropValidar(pr)?pr:null;
}

function consultarSoloPropriedades(id, cb, forcar){
  cb=cb||function(){};
  if(typeof isQuadraLab==='function' && isQuadraLab(id)){ cb(null); return; }
  var ctr=quadraCenter(id);
  if(!ctr){ cb(null); return; }
  if(!forcar && soloPropriedades(id)){ cb(soloPropriedades(id)); return; }

  var seq=++_soloPropSeq;
  _soloPropEstado[id]='buscando';
  try{ if(curV===id && typeof showD==='function') showD(id); }catch(e){}

  proxyFetch(SOLO_PROXY+'/solo/propriedades?lat='+ctr[0].toFixed(6)+'&lng='+ctr[1].toFixed(6))
    .then(function(r){ if(r&&r.ok===false) throw new Error('o servidor respondeu '+r.status); return r.json(); })
    .then(function(d){
      if(seq!==_soloPropSeq) return;
      if(!d||d.error) throw new Error((d&&d.error)||'resposta vazia');
      var pr={
        fonte:d.fonte||'soilgrids', referencia:d.referencia||null,
        estimativa:true, profundidade:d.profundidade||null,
        propriedades:d.propriedades||{}, textura:d.textura||null,
        semCobertura:!!d.semCobertura,
        ts:Date.now(), iso:new Date().toISOString(), app:(typeof APP_VER!=='undefined'?APP_VER:null)
      };
      if(!_soloPropValidar(pr)) throw new Error('a estimativa recebida é inconsistente; tente novamente');
      _soloPropEstado[id]=null;
      _soloSet(id, {propriedades:pr});
      try{ if(curV===id && typeof showD==='function') showD(id); }catch(e){}
      cb(pr);
    })
    .catch(function(err){
      if(seq!==_soloPropSeq) return;
      _soloPropEstado[id]={erro:_msgRede(err,'a consulta de solo não carregou')};
      try{ if(curV===id && typeof showD==='function') showD(id); }catch(e){}
      cb(null);
    });
}
function soloPropAtualizar(id){ consultarSoloPropriedades(id, null, true); }

function soloPropHtml(id){
  var est=_soloPropEstado[id], pr=soloPropriedades(id);
  var h='<div class="solo-sub"><div class="solo-h"><b>Propriedades estimadas</b>';
  if(est!=='buscando') h+='<button class="solo-rf" onclick="soloPropAtualizar(\''+_jsArg(id)+'\')">'+(pr?'Reconsultar':'Consultar')+'</button>';
  h+='</div>';
  if(est==='buscando') return h+'<div class="solo-est">Consultando propriedades…</div></div>';
  if(est&&est.erro) return h+'<div class="solo-est">Propriedades indisponíveis — '+esc(est.erro)+'</div></div>';
  if(!pr) return h+'<div class="solo-est">Ainda não consultadas.</div></div>';
  if(pr.semCobertura) return h+'<div class="solo-est">Sem estimativa disponível para esta coordenada.</div></div>';

  var ordem=['clay','sand','silt','phh2o','soc','mo','cec','bdod'];
  h+='<div class="solo-grid">';
  ordem.forEach(function(k){
    var v=pr.propriedades[k]; if(!v) return;
    h+='<div class="solo-card"><div class="lab">'+esc(v.rotulo||k)+'</div><div class="val">'+
       esc(String(v.valor).replace('.',','))+(v.unidade?' <small>'+esc(v.unidade)+'</small>':'')+'</div>'+
       (v.derivada?'<div class="der">'+esc(v.derivada)+'</div>':'')+'</div>';
  });
  h+='</div>';
  if(pr.textura) h+='<div class="solo-meta" style="margin-top:6px"><span>Textura <b>'+esc(pr.textura)+'</b></span></div>';
  /* O aviso não é decorativo: é o que impede o número de ser lido como laudo. */
  h+='<div class="solo-av grossa">⚠ Estimativa de modelo global ('+esc(pr.referencia||'SoilGrids')+
     (pr.profundidade?', '+esc(pr.profundidade):'')+') — <b>não substitui análise de solo</b> '+
     'e não deve embasar recomendação de adubação.</div>';
  h+='<div class="solo-meta" style="margin-top:5px"><span>Consultado em <b>'+esc(_soloQuando(pr))+'</b></span>'+
     '<span class="solo-src no">estimativa</span></div>';
  return h+'</div>';
}

/* ----- Solo observado: o que a pessoa viu, e que o mapa nunca sobrescreve -----
   A análise completa de fertilidade é outro módulo (banco de análises). Aqui fica
   só a caracterização de campo: classe observada, textura, quem viu e quando. */
var SOLO_TEXTURAS=['','arenosa','média','argilosa','muito argilosa','siltosa','orgânica'];
function soloEditarObservado(id){
  var ob=soloObservado(id)||{};
  var alvo=document.getElementById('soloObsForm');
  if(!alvo) return;
  var opts=SOLO_TEXTURAS.map(function(t){
    return '<option value="'+esc(t)+'"'+(ob.textura===t?' selected':'')+'>'+esc(t||'—')+'</option>';
  }).join('');
  alvo.innerHTML=
    '<div class="solo-f"><label>Classe observada</label>'+
    '<input id="soloObsClasse" type="text" placeholder="ex.: Latossolo Vermelho" value="'+esc(ob.classe||'')+'"></div>'+
    '<div class="solo-f"><label>Textura</label><select id="soloObsTextura">'+opts+'</select></div>'+
    '<div class="solo-f"><label>Data da observação</label>'+
    '<input id="soloObsData" type="date" value="'+esc(ob.data||'')+'"></div>'+
    '<div class="solo-f"><label>Observação</label>'+
    '<input id="soloObsNota" type="text" placeholder="trincheira, tradagem, laudo…" value="'+esc(ob.nota||'')+'"></div>'+
    '<div class="solo-fb"><button class="solo-ok" onclick="soloSalvarObservado(\''+_jsArg(id)+'\')">Salvar</button>'+
    '<button class="solo-rf" onclick="soloCancelarObservado()">Cancelar</button>'+
    (ob.classe?'<button class="solo-rf" onclick="soloApagarObservado(\''+_jsArg(id)+'\')">Apagar</button>':'')+'</div>';
  alvo.style.display='block';
}
function soloCancelarObservado(){
  var alvo=document.getElementById('soloObsForm');
  if(alvo){ alvo.style.display='none'; alvo.innerHTML=''; }
}
function _soloVal(id){ var el=document.getElementById(id); return el?String(el.value||'').trim():''; }
function soloSalvarObservado(id){
  if(!data[id]) return;
  var classe=_soloVal('soloObsClasse');
  var ant=data[id].solo||{};
  var obAnt=ant.observado||{};
  /* Autoria e carimbo seguem a regra BPL: `user` é o nome da pessoa (o que vira
     assinatura), e o registro original nunca é reescrito — edição marca revisão. */
  var ob={
    classe:classe, textura:_soloVal('soloObsTextura'), data:_soloVal('soloObsData'),
    nota:_soloVal('soloObsNota'), fonte:'manual',
    user:(typeof _currentUserName==='function'?(_currentUserName()||'Não identificado'):'Não identificado'),
    ts:(obAnt.ts||Date.now()), iso:(obAnt.iso||new Date().toISOString()),
    app:(typeof APP_VER!=='undefined'?APP_VER:null)
  };
  if(obAnt.ts) ob.revisadoEm=Date.now();
  _soloSet(id, {observado:(classe?ob:null)});
  soloCancelarObservado();
  try{ if(typeof _stxToast==='function') _stxToast(classe?'Solo observado salvo':'Solo observado removido'); }catch(e){}
  try{ if(curV===id && typeof showD==='function') showD(id); }catch(e){}
}
function soloApagarObservado(id){
  var el=document.getElementById('soloObsClasse'); if(el) el.value='';
  soloSalvarObservado(id);
}
function soloObsHtml(id){
  var ob=soloObservado(id);
  var h='<div class="solo-sub"><div class="solo-h"><b>Observado em campo</b>'+
        '<button class="solo-rf" onclick="soloEditarObservado(\''+_jsArg(id)+'\')">'+(ob&&ob.classe?'Editar':'Registrar')+'</button></div>';
  if(ob&&ob.classe){
    h+='<div class="solo-cl" style="font-size:12.5px"><span class="solo-dot" style="background:'+soloCor(_soloOrdemDe(ob.classe))+'"></span>'+esc(ob.classe)+'</div>';
    h+='<div class="solo-meta">';
    if(ob.textura) h+='<span>Textura <b>'+esc(ob.textura)+'</b></span>';
    if(ob.data) h+='<span>Em <b>'+esc(_soloDataBR(ob.data))+'</b></span>';
    if(ob.user) h+='<span>Por <b>'+esc(ob.user)+'</b></span>';
    h+='<span class="solo-src ok">campo</span></div>';
    if(ob.nota) h+='<div class="solo-meta"><span>'+esc(ob.nota)+'</span></div>';
    if(ob.revisadoEm) h+='<div class="solo-meta"><span>Revisado depois do primeiro registro</span></div>';
  }else{
    h+='<div class="solo-est">Nada registrado.</div>';
  }
  return h+'<div id="soloObsForm" class="solo-form" style="display:none"></div></div>';
}
function _soloDataBR(iso){
  if(!iso) return '';
  var p=String(iso).split('-');
  return p.length===3?(p[2]+'/'+p[1]+'/'+p[0]):String(iso);
}
/* Mesma leitura de ordem do SiBCS que o proxy faz, para o ponto colorido do
   observado combinar com o do cartográfico. */
function _soloOrdemDe(txt){
  var n=String(txt||'').toLowerCase()
    .replace(/[áàâã]/g,'a').replace(/[éê]/g,'e').replace(/í/g,'i')
    .replace(/[óôõ]/g,'o').replace(/[úü]/g,'u').replace(/ç/g,'c');
  var ordens=Object.keys(SOLO_CORES);
  for(var i=0;i<ordens.length;i++){
    if(ordens[i]!=='_' && n.indexOf(ordens[i].toLowerCase())>=0) return ordens[i];
  }
  return null;
}

/* ===================== ANÁLISE DE SOLO E RECOMENDAÇÃO ==============================
   O solo cartográfico diz a CLASSE (Latossolo, Argissolo…). Ele não serve para
   recomendar adubação: é interpolação de mapa, não medição. Quem recomenda é a
   análise de fertilidade do laboratório. Por isso as duas coisas vivem separadas,
   e só a análise alimenta o cálculo.

   A análise pertence a um EVENTO DATADO, não à quadra: `analises` é uma lista, cada
   entrada com data, laboratório e profundidade. Assim dá para ver a evolução de pH,
   V% e P ao longo dos anos, e a recomendação sempre diz de qual análise saiu.

   Os índices derivados (SB, CTC, V%, m%) são CALCULADOS, nunca digitados. Um laudo
   pode trazê-los, mas se a pessoa digitar Ca, Mg, K e também um V% que não fecha com
   eles, o app teria dois números discordando sem saber qual vale. Calcular sempre
   elimina a dúvida — e a trilha mostra a conta. ===== */

/* Unidade de cada entrada do laudo. Fixa a unidade na tela e nos testes: laudo em
   mmolc/dm³ e laudo em cmolc/dm³ diferem por um fator 10, e trocar isso em silêncio
   erra a calagem por dez vezes. */
var SOLO_ANALISE_CAMPOS=[
  {k:'pH',  rot:'pH (CaCl₂)', un:'',           passo:'0.1'},
  {k:'MO',  rot:'Matéria orgânica', un:'g/dm³',passo:'1'},
  {k:'P',   rot:'P (resina)', un:'mg/dm³',     passo:'1'},
  {k:'K',   rot:'K',          un:'mmolc/dm³',  passo:'0.1'},
  {k:'Ca',  rot:'Ca',         un:'mmolc/dm³',  passo:'1'},
  {k:'Mg',  rot:'Mg',         un:'mmolc/dm³',  passo:'1'},
  {k:'HAl', rot:'H+Al',       un:'mmolc/dm³',  passo:'1'},
  {k:'Al',  rot:'Al',         un:'mmolc/dm³',  passo:'0.1'},
  {k:'S',   rot:'S',          un:'mg/dm³',     passo:'1'},
  {k:'B',   rot:'B',          un:'mg/dm³',     passo:'0.01'},
  {k:'Cu',  rot:'Cu',         un:'mg/dm³',     passo:'0.1'},
  {k:'Fe',  rot:'Fe',         un:'mg/dm³',     passo:'1'},
  {k:'Mn',  rot:'Mn',         un:'mg/dm³',     passo:'0.1'},
  {k:'Zn',  rot:'Zn',         un:'mg/dm³',     passo:'0.1'}
];

function soloAnalises(id){
  var d=(typeof data!=='undefined'&&data[id])||{};
  var a=(d.solo&&d.solo.analises)||[];
  /* Mais recente primeiro: é a que vale para recomendar. */
  return a.slice().sort(function(x,y){ return String(y.data||'').localeCompare(String(x.data||'')); });
}
function soloAnaliseAtual(id){ var a=soloAnalises(id); return a.length?a[0]:null; }

/* Índices derivados. Definições universais de química de solo, não tabela de
   recomendação: SB é a soma das bases, T a CTC a pH 7, V% a saturação por bases e
   m% a saturação por alumínio. */

/* ===================== NUTRIÇÃO — PONTE PARA O MOTOR ==============================
   A aritmética de calagem e recomendação mora em vendor/nutricao-core.js, extraída
   daqui sem uma linha alterada. O que ficou no app é o que depende do aparelho: ler o
   pacote de tabelas do localStorage e pintar a tela.

   Estas funções continuam existindo com os mesmos nomes porque a interface inteira as
   chama assim; elas apenas delegam. Reimplementar a conta aqui seria criar um segundo
   motor livre para divergir do primeiro — que é exatamente o erro que a memória de
   cálculo veio corrigir na calculadora. ============================================ */
function _nucleoNutricao(){
  var N=(typeof window!=='undefined')?window.NutricaoCore:null;
  if(!N) throw new Error('O motor de nutrição (NutricaoCore) não carregou. Recarregue o app.');
  return N;
}
function soloIndices(res){ return _nucleoNutricao().soloIndices(res); }
/* O pacote é a única coisa que o motor não busca sozinho: ele mora no aparelho. */

/* ----- Calagem pelo método da saturação por bases -----
   NC (t/ha) = (V2 − V1) × T / (10 × PRNT%)
   Fórmula agronômica publicada e reproduzida há décadas em material de extensão.
   O V2 (saturação desejada) depende da cultura e vem de tabela de recomendação —
   por isso ele é INFORMADO, não embutido: assim o cálculo funciona sem depender de
   nenhuma publicação, e quem tem a tabela licenciada usa o valor dela. */
function soloCalagem(res, V2, PRNT, profundidadeCm){
  var ind=soloIndices(res);
  V2=Number(V2); PRNT=Number(PRNT);
  if(ind.T==null||ind.V==null) return {erro:'Faltam Ca, Mg, K ou H+Al para calcular a CTC.'};
  if(!isFinite(V2)||V2<=0||V2>100) return {erro:'Informe a saturação por bases desejada (V2), de 1 a 100%.'};
  if(!isFinite(PRNT)||PRNT<=0||PRNT>100) return {erro:'Informe o PRNT do calcário, de 1 a 100%.'};
  /* A conta usa V e T sem arredondar; os inteiros são só da tela (0,11 t/ha
     no lugar de 0,056 em dose pequena). */
  var SB=Number(res.Ca)+Number(res.Mg)+Number(res.K), T=SB+Number(res.HAl), V=100*SB/T;
  if(V2<=V) return {nc:0, V1:ind.V, V2:V2, T:ind.T, PRNT:PRNT,
                        nota:'A saturação atual já está em ou acima da desejada — não há necessidade de calagem.'};
  var nc=(V2-V)*T/(10*PRNT);
  /* A fórmula é para 0-20 cm. Outra profundidade escala proporcionalmente — e o
     ajuste vai dito na trilha, para ninguém aplicar dose de 40 cm achando que é padrão. */
  var prof=Number(profundidadeCm);
  var fator=(isFinite(prof)&&prof>0)?(prof/20):1;
  return {nc:Math.round(nc*fator*100)/100, ncBase:Math.round(nc*100)/100,
          V1:Math.round(V*100)/100, V2:V2, T:Math.round(T*100)/100, PRNT:PRNT,
          profundidade:(isFinite(prof)&&prof>0)?prof:20, fator:fator};
}

/* A trilha não é enfeite: é o que separa "o Agracta mandou passar 2,3 t/ha" de uma
   conta conferível. Sem ela o número não tem como ser auditado, e num ensaio sob BPL
   número sem origem não vale. */
function soloCalagemTrilha(c){
  if(!c||c.erro) return [];
  var L=[];
  L.push('Método da saturação por bases');
  L.push('NC (t/ha) = (V2 − V1) × T ÷ (10 × PRNT)');
  L.push('V1 (atual) = '+c.V1+'%   ·   V2 (desejada) = '+c.V2+'%');
  L.push('T (CTC a pH 7) = '+c.T+' mmolc/dm³   ·   PRNT = '+c.PRNT+'%');
  if(c.nc===0){ L.push(c.nota||'Sem necessidade de calagem.'); return L; }
  L.push('NC = ('+c.V2+' − '+c.V1+') × '+c.T+' ÷ (10 × '+c.PRNT+') = '+c.ncBase+' t/ha  (0–20 cm)');
  if(c.fator!==1) L.push('Ajuste para '+c.profundidade+' cm: '+c.ncBase+' × '+(Math.round(c.fator*100)/100)+' = '+c.nc+' t/ha');
  return L;
}

/* ----- Análise de solo na ficha da quadra ----- */
var _soloAnEdit=null;   /* id da análise em edição, ou 'nova' */

function soloAnaliseHtml(id){
  var lista=soloAnalises(id), atual=lista[0]||null;
  var h='<div class="solo-sub"><div class="solo-h"><b>Análise de solo</b>'+
        '<button class="solo-rf" onclick="soloNovaAnalise(\''+_jsArg(id)+'\')">+ Lançar</button></div>';

  if(!lista.length){
    h+='<div class="solo-est">Nenhuma análise de solo lançada.</div>';
    return h+'<div id="soloAnForm" class="solo-form" style="display:none"></div></div>';
  }

  var ind=soloIndices(atual.resultados);
  h+='<div class="solo-meta"><span>Coleta <b>'+esc(_soloDataBR(atual.data))+'</b></span>';
  /* "Lab Lab Solo Piracicaba": o rótulo só entra quando o nome não diz que é laboratório */
  if(atual.laboratorio) h+='<span>'+(/\blab/i.test(atual.laboratorio)?'':'Laboratório ')+'<b>'+esc(atual.laboratorio)+'</b></span>';
  if(atual.profundidade) h+='<span>Prof. <b>'+esc(atual.profundidade)+' cm</b></span>';
  h+='<span class="solo-src ok">laudo</span></div>';

  h+='<div class="solo-grid">';
  SOLO_ANALISE_CAMPOS.forEach(function(c){
    var v=atual.resultados&&atual.resultados[c.k];
    if(v===''||v==null) return;
    h+='<div class="solo-card"><div class="lab">'+esc(c.rot)+'</div><div class="val">'+
       esc(((atual.abaixoDoLimite||[]).indexOf(c.k)>=0?'<':'')+String(v).replace('.',','))+(c.un?' <small>'+esc(c.un)+'</small>':'')+'</div></div>';
  });
  /* Derivados aparecem separados dos medidos: são conta, não leitura de laboratório. */
  [['SB',ind.SB,'mmolc/dm³'],['CTC (T)',ind.T,'mmolc/dm³'],['V%',ind.V,'%'],['m%',ind.m,'%']].forEach(function(x){
    if(x[1]==null) return;
    h+='<div class="solo-card" style="border-style:dashed"><div class="lab">'+esc(x[0])+'</div><div class="val">'+
       esc(String(x[1]).replace('.',','))+' <small>'+esc(x[2])+'</small></div><div class="der">calculado</div></div>';
  });
  h+='</div>';

  h+='<div class="solo-fb" style="margin-top:8px">'+
     '<button class="solo-rf" onclick="soloEditarAnalise(\''+_jsArg(id)+'\',\''+_jsArg(atual.id)+'\')">Editar</button>';
  if(lista.length>1) h+='<button class="solo-rf" onclick="soloHistoricoAnalises(\''+_jsArg(id)+'\')">Histórico ('+lista.length+')</button>';
  h+='</div>';
  h+='<div id="soloAnHist"></div>';
  h+='<div id="soloAnForm" class="solo-form" style="display:none"></div>';
  return h+'</div>';
}

function soloNovaAnalise(id){ _soloAnEdit='nova'; _soloAnFormPinta(id, null); }
function soloEditarAnalise(id, aid){
  var a=soloAnalises(id).filter(function(x){return x.id===aid;})[0]||null;
  _soloAnEdit=aid; _soloAnFormPinta(id, a);
}
function soloCancelarAnalise(){
  _soloAnEdit=null;
  var el=document.getElementById('soloAnForm');
  if(el){ el.style.display='none'; el.innerHTML=''; }
}

function _soloAnFormPinta(id, a){
  var alvo=document.getElementById('soloAnForm'); if(!alvo) return;
  a=a||{};
  var r=a.resultados||{};
  var h='<div class="solo-f"><label>Data da coleta</label><input id="soloAnData" type="date" value="'+esc(a.data||'')+'"></div>'+
        '<div class="solo-f"><label>Laboratório</label><input id="soloAnLab" type="text" value="'+esc(a.laboratorio||'')+'"></div>'+
        '<div class="solo-f"><label>Profundidade (cm)</label><input id="soloAnProf" type="number" inputmode="numeric" step="1" placeholder="20" value="'+esc(a.profundidade||'')+'"></div>'+
        '<div class="solo-grid">';
  SOLO_ANALISE_CAMPOS.forEach(function(c){
    h+='<div class="solo-f" style="margin:0"><label>'+esc(c.rot)+(c.un?' ('+esc(c.un)+')':'')+'</label>'+
       '<input id="soloAn_'+esc(c.k)+'" type="text" inputmode="decimal" value="'+esc(r[c.k]!=null?(((a.abaixoDoLimite||[]).indexOf(c.k)>=0?'<':'')+r[c.k]):'')+'"></div>';
  });
  h+='</div><div class="solo-fb"><button class="solo-ok" onclick="soloSalvarAnalise(\''+_jsArg(id)+'\')">Salvar</button>'+
     '<button class="solo-rf" onclick="soloCancelarAnalise()">Cancelar</button>';
  if(a.id) h+='<button class="solo-rf" onclick="soloApagarAnalise(\''+_jsArg(id)+'\',\''+_jsArg(a.id)+'\')">Apagar</button>';
  h+='</div>';
  alvo.innerHTML=h; alvo.style.display='block';
}

/* Conferência de UNIDADE antes de gravar o laudo. Os campos pedem mmolc/dm³, mas muitos
   laboratórios laudam em cmolc/dm³ (fator 10) e o K costuma vir em mg/dm³ (fator 39,1).
   Digitado sem converter, cmolc dá calagem 10× MENOR; K em mg/dm³ infla a soma de bases e
   o app diz que não precisa de calcário. Não bloqueia (solo arenoso existe): mostra a
   suspeita e pergunta. Limiares folgados para não incomodar laudo correto:
   CTC (Ca+Mg+K+H+Al) abaixo de 15 mmolc/dm³ ou K acima de 15 mmolc/dm³. */
function soloUnidadeSuspeita(res){
  res=res||{}; var avisos=[];
  function n(k){ var v=res[k]; return (v===''||v==null||!isFinite(Number(v)))?null:Number(v); }
  var Ca=n('Ca'), Mg=n('Mg'), K=n('K'), HAl=n('HAl');
  if(Ca!=null&&Mg!=null&&K!=null&&HAl!=null){
    var T=Ca+Mg+K+HAl;
    if(T>0 && T<15) avisos.push('A CTC deu '+(Math.round(T*10)/10)+' mmolc/dm³ — valor típico de laudo em cmolc/dm³. Se for o caso, multiplique Ca, Mg, K, H+Al e Al por 10; sem isso a calagem sai 10 vezes menor.');
  }
  if(K!=null && K>15) avisos.push('K = '+K+' mmolc/dm³ é muito alto — parece mg/dm³. Nesse caso divida por 39,1 (ex.: 120 mg/dm³ = 3,1 mmolc/dm³); sem isso a saturação por bases fica inflada e a calagem pode sumir.');
  return avisos;
}
function soloSalvarAnalise(id){
  if(!data[id]) return;
  var dataColeta=_soloVal('soloAnData');
  if(!dataColeta){ alert('Informe a data da coleta — sem ela a análise não entra no histórico nem serve de procedência.'); return; }
  var res={}, algum=false, limite=[], ruins=[];
  SOLO_ANALISE_CAMPOS.forEach(function(c){
    var v=_soloVal('soloAn_'+c.k);
    if(v==='') return;
    /* "<0,12" do laudo é abaixo do limite de detecção: vale o limite, marcado com
       "<". Outro texto era gravado vazio, e a recomendação dizia "suficiente". */
    var m=/^<\s*(\d+(?:[.,]\d+)?)$/.exec(v), x=Number((m?m[1]:v).replace(',','.'));   /* "5,2" do teclado decimal */
    if(!isFinite(x)||x<0){ ruins.push(c.rot+': "'+v+'"'); return; }
    res[c.k]=x; if(m) limite.push(c.k); algum=true;
  });
  if(ruins.length){ alert('Não é número:\n• '+ruins.join('\n• ')+'\n\nUse número, ou "<0,12" para abaixo do limite de detecção.'); return; }
  if(!algum){ alert('Preencha ao menos um resultado do laudo.'); return; }
  var _susp=soloUnidadeSuspeita(res);
  if(_susp.length && !confirm('Confira as unidades do laudo:\n\n• '+_susp.join('\n\n• ')+'\n\nSalvar assim mesmo?')) return;

  var lista=((data[id].solo||{}).analises||[]).slice();
  var antiga=lista.filter(function(x){ return x.id===_soloAnEdit; })[0]||null;
  var reg={
    id:(antiga?antiga.id:(typeof uid==='function'?uid():'a'+Date.now())),
    data:dataColeta, laboratorio:_soloVal('soloAnLab'),
    profundidade:(_soloVal('soloAnProf')?Number(_soloVal('soloAnProf')):20),
    resultados:res, abaixoDoLimite:(limite.length?limite:null), fonte:'laudo',
    user:(typeof _currentUserName==='function'?(_currentUserName()||'Não identificado'):'Não identificado'),
    ts:(antiga?antiga.ts:Date.now()), iso:(antiga?antiga.iso:new Date().toISOString()),
    app:(typeof APP_VER!=='undefined'?APP_VER:null)
  };
  if(antiga) reg.revisadoEm=Date.now();
  lista=lista.filter(function(x){ return x.id!==reg.id; });
  lista.push(reg);
  _soloSet(id, {analises:lista});
  soloCancelarAnalise();
  try{ if(typeof _stxToast==='function') _stxToast('Análise salva'); }catch(e){}
  try{ if(curV===id && typeof showD==='function') showD(id); }catch(e){}
}

function soloApagarAnalise(id, aid){
  if(!data[id]) return;
  if(!confirm('Apagar esta análise? O histórico dela é perdido.')) return;
  var lista=((data[id].solo||{}).analises||[]).filter(function(x){ return x.id!==aid; });
  _soloSet(id, {analises:lista});
  soloCancelarAnalise();
  try{ if(curV===id && typeof showD==='function') showD(id); }catch(e){}
}

/* Evolução: o valor de hoje só significa alguma coisa comparado com o de antes. */
function soloHistoricoAnalises(id){
  var alvo=document.getElementById('soloAnHist'); if(!alvo) return;
  if(alvo.innerHTML){ alvo.innerHTML=''; return; }
  var lista=soloAnalises(id);
  var h='<div style="margin-top:8px;overflow-x:auto"><table style="border-collapse:collapse;font-size:11px;white-space:nowrap">'+
        '<tr><th style="text-align:left;padding:3px 8px 3px 0;color:var(--gp-text-3,#727c75)">Coleta</th>';
  ['pH','MO','P','K','V%'].forEach(function(t){
    h+='<th style="text-align:right;padding:3px 8px;color:var(--gp-text-3,#727c75)">'+esc(t)+'</th>';
  });
  h+='</tr>';
  lista.forEach(function(a){
    var ind=soloIndices(a.resultados), r=a.resultados||{};
    function cel(v){ return '<td style="text-align:right;padding:3px 8px;color:var(--gp-text,#e9ede9)">'+
      (v==null||v===''?'—':esc(String(v).replace('.',',')))+'</td>'; }
    h+='<tr><td style="padding:3px 8px 3px 0;color:var(--gp-text-2,#a8b3aa)">'+esc(_soloDataBR(a.data))+'</td>'+
       cel(r.pH)+cel(r.MO)+cel(r.P)+cel(r.K)+cel(ind.V)+'</tr>';
  });
  alvo.innerHTML=h+'</table></div>';
}

/* ----- Calagem na ficha ----- */
var _soloCalMostra={};
function soloCalagemHtml(id){
  var a=soloAnaliseAtual(id);
  if(!a) return '';
  var ind=soloIndices(a.resultados);
  var h='<div class="solo-sub"><div class="solo-h"><b>Calagem</b></div>';
  if(ind.T==null||ind.V==null){
    return h+'<div class="solo-est">Faltam Ca, Mg, K ou H+Al no laudo para calcular a CTC.</div></div>';
  }
  var cfg=(data[id].solo&&data[id].solo.calagem)||{};
  h+='<div class="solo-grid">'+
     '<div class="solo-f" style="margin:0"><label>V% DESEJADA</label><input id="soloCalV2" type="number" step="1" inputmode="numeric" value="'+esc(cfg.V2!=null?cfg.V2:'')+'" oninput="soloCalcular(\''+_jsArg(id)+'\')"></div>'+
     '<div class="solo-f" style="margin:0"><label>PRNT (%)</label><input id="soloCalPrnt" type="number" step="1" inputmode="numeric" value="'+esc(cfg.PRNT!=null?cfg.PRNT:'')+'" oninput="soloCalcular(\''+_jsArg(id)+'\')"></div>'+
     '</div>';
  h+='<div id="soloCalOut">'+soloCalagemSaidaHtml(id)+'</div>';
  /* O V2 vem da tabela da cultura, que é conteúdo de publicação. Pedir em vez de
     embutir mantém o cálculo funcionando sem depender de nenhuma obra — e quem tem
     a tabela licenciada usa o valor dela. */
  h+='<div class="solo-est" style="margin-top:6px">A saturação desejada (V2) depende da cultura e vem da tabela de recomendação que você usa.</div>';
  return h+'</div>';
}

function soloCalagemSaidaHtml(id){
  var a=soloAnaliseAtual(id); if(!a) return '';
  var cfg=(data[id].solo&&data[id].solo.calagem)||{};
  if(cfg.V2==null||cfg.PRNT==null) return '<div class="solo-est">Informe V2 e PRNT para calcular.</div>';
  var c=soloCalagem(a.resultados, cfg.V2, cfg.PRNT, a.profundidade);
  if(c.erro) return '<div class="solo-est">'+esc(c.erro)+'</div>';
  var h='<div class="solo-cl" style="margin-top:6px"><span class="solo-dot" style="background:#8a7f6a"></span>'+
        (c.nc>0?('Calcário: <b>'+String(c.nc).replace('.',',')+' t/ha</b>'):'Sem necessidade de calagem')+'</div>';
  if(c.nota) h+='<div class="solo-est">'+esc(c.nota)+'</div>';
  h+='<div class="solo-fb" style="margin-top:6px"><button class="solo-rf" onclick="soloToggleCalculo(\''+_jsArg(id)+'\')">'+
     (_soloCalMostra[id]?'Ocultar cálculo':'Mostrar cálculo')+'</button></div>';
  if(_soloCalMostra[id]){
    h+='<div class="solo-av mix" style="font-family:ui-monospace,monospace;font-size:10.5px;line-height:1.6">'+
       soloCalagemTrilha(c).map(function(l){ return esc(l); }).join('<br>')+'</div>';
  }
  return h;
}

function soloCalcular(id){
  if(!data[id]) return;
  var v2=_soloVal('soloCalV2'), prnt=_soloVal('soloCalPrnt');
  var cfg={V2:(v2!==''?Number(v2):null), PRNT:(prnt!==''?Number(prnt):null)};
  _soloSet(id, {calagem:cfg});
  var out=document.getElementById('soloCalOut');
  if(out) out.innerHTML=soloCalagemSaidaHtml(id);
}
function soloToggleCalculo(id){
  _soloCalMostra[id]=!_soloCalMostra[id];
  var out=document.getElementById('soloCalOut');
  if(out) out.innerHTML=soloCalagemSaidaHtml(id);
}

/* ----- Pacote de tabelas de recomendação -----
   O motor é do Agracta; as TABELAS não. Elas ficam num arquivo separado que o app
   carrega e que nunca é versionado — exatamente como ndvi-credenciais.json e
   ecowitt-credenciais.json já fazem neste projeto.

   A razão é concreta, não jurídica: este repositório é PÚBLICO e o site sai dele.
   Tabela colada dentro do app.js seria publicada para o mundo junto com o código.
   Num arquivo à parte, fora do versionamento, o exemplar comprado continua sendo
   uso pessoal de quem o comprou.

   Efeito colateral bom: trocando o pacote, o mesmo motor atende CQFS-RS/SC ou a 5ª
   Aproximação de Minas, em vez de assumir São Paulo como universal. */
var SOLO_PACOTE_KEY='agracta-solo-tabelas-v1';
var _soloPacote=null;

function soloPacote(){
  if(_soloPacote) return _soloPacote;
  try{
    var t=localStorage.getItem(SOLO_PACOTE_KEY);
    if(t) _soloPacote=JSON.parse(t);
  }catch(e){ _soloPacote=null; }
  return _soloPacote;
}
function soloPacoteNome(){ var p=soloPacote(); return p?(p.nome||'pacote sem nome'):null; }

/* Valida antes de aceitar: pacote malformado que entra em silêncio vira
   recomendação errada, que é pior que recomendação nenhuma. */
function soloPacoteValidar(obj){
  if(!obj||typeof obj!=='object') return 'Arquivo não é um pacote de tabelas.';
  if(!Array.isArray(obj.culturas)||!obj.culturas.length) return 'O pacote não traz nenhuma cultura.';
  for(var i=0;i<obj.culturas.length;i++){
    var c=obj.culturas[i];
    if(!c||!c.nome) return 'Cultura sem nome na posição '+(i+1)+'.';
    if(c.V2!=null&&(!isFinite(Number(c.V2))||Number(c.V2)<=0||Number(c.V2)>100))
      return 'V2 inválido em "'+c.nome+'" (esperado 1 a 100).';
  }
  return null;
}
function soloPacoteCarregar(texto){
  var obj;
  try{ obj=JSON.parse(texto); }catch(e){ return 'Não foi possível ler o arquivo como JSON: '+(e&&e.message||e); }
  var erro=soloPacoteValidar(obj);
  if(erro) return erro;
  _soloPacote=obj;
  try{ localStorage.setItem(SOLO_PACOTE_KEY, JSON.stringify(obj)); }catch(e){
    return 'O pacote é válido, mas não coube no armazenamento deste aparelho.';
  }
  return null;
}
function soloPacoteRemover(){
  _soloPacote=null;
  try{ localStorage.removeItem(SOLO_PACOTE_KEY); }catch(e){}
}
function soloPacoteCulturas(){
  var p=soloPacote(); if(!p) return [];
  return p.culturas.map(function(c){
    return {nome:c.nome, finalidade:c.finalidade||'', rotulo:c.nome+(c.finalidade?' · '+c.finalidade:'')};
  });
}
function _soloPacoteCultura(nome, finalidade){
  return _nucleoNutricao().culturaDoPacote(soloPacote(), nome, finalidade);
}

/* ----- Motor de recomendação -----
   Classifica o teor do laudo na faixa da tabela, escolhe a dose pela produtividade
   esperada e devolve TUDO com a trilha: qual faixa, por que, qual linha da tabela.
   Sem a trilha o número não é conferível, e num ensaio sob BPL isso não vale. */

/* Faixa: a primeira cujo 'ate' cobre o valor. A última pode vir sem 'ate' — é o
   "acima de tudo". */
function _soloFaixa(faixas, valor){
  if(!Array.isArray(faixas)||valor==null||!isFinite(valor)) return null;
  for(var i=0;i<faixas.length;i++){
    var f=faixas[i];
    if(f.ate==null) return f;
    if(valor<=Number(f.ate)) return f;
  }
  return faixas[faixas.length-1]||null;
}
/* Dose: a linha da menor produtividade que ATENDE a esperada. Acima da última
   linha da tabela, usa a última — e a trilha diz que extrapolou, porque
   extrapolar tabela de adubação em silêncio é o tipo de coisa que vira erro caro. */
function _soloDose(linhas, produtividade){
  if(!Array.isArray(linhas)||!linhas.length) return null;
  /* null e '' viram 0 no Number(), e 0 é finito: sem esta guarda, "não informei a
     produtividade" passaria como "produtividade zero" e pegaria calada a menor dose
     da tabela, sem avisar ninguém. */
  var alvo=(produtividade===''||produtividade==null)?NaN:Number(produtividade);
  if(!isFinite(alvo)||alvo<=0) return {dose:linhas[0].dose, linha:linhas[0], semProdutividade:true};
  var ordenadas=linhas.slice().sort(function(a,b){ return Number(a.produtividade)-Number(b.produtividade); });
  for(var i=0;i<ordenadas.length;i++){
    if(alvo<=Number(ordenadas[i].produtividade)) return {dose:ordenadas[i].dose, linha:ordenadas[i]};
  }
  var ult=ordenadas[ordenadas.length-1];
  return {dose:ult.dose, linha:ult, extrapolou:true};
}

function soloRecomendar(analise, cultura, finalidade, produtividade){
  var pac=soloPacote();
  if(!pac) return {erro:'Nenhum pacote de tabelas carregado.'};
  var c=_soloPacoteCultura(cultura, finalidade);
  if(!c) return {erro:'A cultura "'+cultura+'" não está no pacote carregado.'};
  if(!analise||!analise.resultados) return {erro:'Sem análise de solo lançada.'};

  var r=analise.resultados, out={cultura:c.nome, finalidade:c.finalidade||'', 
        produtividade:produtividade, pacote:(pac.nome||''), fonte:(pac.fonte||''),
        itens:[], trilha:[], V2:(c.V2!=null?Number(c.V2):null)};

  out.trilha.push('Pacote: '+(pac.nome||'sem nome')+(pac.versao?(' ('+pac.versao+')'):''));
  out.trilha.push('Cultura: '+c.nome+(c.finalidade?(' · '+c.finalidade):''));
  if(produtividade!=null&&produtividade!=='') out.trilha.push('Produtividade esperada: '+produtividade+' '+(c.unidadeProdutividade||'t/ha'));

  /* Nitrogênio: não sai da análise de solo. Vem de produtividade esperada e do
     histórico — por isso é tratado à parte, e a trilha diz isso em voz alta. */
  if(c.N){
    var linhasN=c.N.cobertura||[];
    var dN=_soloDose(linhasN, produtividade);
    var totalN=(Number(c.N.plantio)||0)+(dN?Number(dN.dose)||0:0);
    if(totalN>0){
      out.itens.push({nutriente:'N', dose:totalN, unidade:(c.N.unidade||'kg/ha'),
                      detalhe:(c.N.plantio?('plantio '+c.N.plantio+' + cobertura '+(dN?dN.dose:0)):null)});
      out.trilha.push('N — não é estimado pela análise de solo; vem da produtividade esperada e do histórico da gleba.');
      if(c.N.plantio) out.trilha.push('   plantio '+c.N.plantio+' + cobertura '+(dN?dN.dose:0)+' = '+totalN+' kg/ha de N');
      if(dN&&dN.extrapolou) out.trilha.push('   ATENÇÃO: produtividade acima da última linha da tabela — dose extrapolada.');
    }
  }

  /* P e K saem do teor medido, classificado na faixa da tabela. */
  [['P2O5','P'],['K2O','K']].forEach(function(par){
    var chave=par[0], bloco=c[chave];
    if(!bloco) return;
    var criterio=bloco.criterio||par[1];
    var valor=(r[criterio]!=null&&r[criterio]!=='')?Number(r[criterio]):null;
    if(valor==null){
      out.trilha.push(chave+' — sem '+criterio+' no laudo; não calculado.');
      return;
    }
    var f=_soloFaixa(bloco.faixas, valor);
    if(!f){ out.trilha.push(chave+' — o teor de '+criterio+' não caiu em nenhuma faixa da tabela.'); return; }
    var d=_soloDose(f.doses, produtividade);
    if(!d){ out.trilha.push(chave+' — a faixa "'+(f.classe||'')+'" não traz dose.'); return; }
    out.itens.push({nutriente:chave, dose:Number(d.dose), unidade:(bloco.unidade||'kg/ha'),
                    classe:(f.classe||null), teor:valor, criterio:criterio});
    out.trilha.push(chave+' — '+criterio+' medido '+valor+' → classe "'+(f.classe||'—')+'"'+
                    (f.ate!=null?(' (até '+f.ate+')'):' (acima da última faixa)')+
                    ' → '+d.dose+' '+(bloco.unidade||'kg/ha'));
    if(d.extrapolou) out.trilha.push('   ATENÇÃO: produtividade acima da última linha — dose extrapolada.');
    if(d.semProdutividade) out.trilha.push('   Sem produtividade esperada informada: usada a primeira linha da tabela.');
  });

  /* Micronutrientes: aplicam quando o teor está ABAIXO do limite da tabela. */
  (c.micro||[]).forEach(function(mi){
    var crit=mi.criterio||mi.nutriente;
    var valor=(r[crit]!=null&&r[crit]!=='')?Number(r[crit]):null;
    if(valor==null||!isFinite(valor)) return; /* sem número não é "suficiente" */
    if(valor<Number(mi.abaixoDe)){
      out.itens.push({nutriente:mi.nutriente, dose:Number(mi.dose), unidade:(mi.unidade||'kg/ha'), micro:true});
      out.trilha.push(mi.nutriente+' — teor '+valor+' abaixo de '+mi.abaixoDe+' → '+mi.dose+' '+(mi.unidade||'kg/ha'));
    }else{
      out.trilha.push(mi.nutriente+' — teor '+valor+' suficiente (limite '+mi.abaixoDe+'); sem aplicação.');
    }
  });

  if(out.V2!=null) out.trilha.push('V% desejada para esta cultura, segundo o pacote: '+out.V2+'%');
  return out;
}

/* ----- Recomendação na ficha da quadra ----- */
var _soloRecMostra={};

function soloRecomendacaoHtml(id){
  var a=soloAnaliseAtual(id);
  var h='<div class="solo-sub"><div class="solo-h"><b>Recomendação</b>'+
        '<button class="solo-rf" onclick="soloAbrirPacote()">'+(soloPacote()?'Trocar tabelas':'Carregar tabelas')+'</button></div>';

  if(!soloPacote()){
    h+='<div class="solo-est">Nenhuma tabela de recomendação carregada.</div>';
    return h+'<div id="soloPacForm" class="solo-form" style="display:none"></div></div>';
  }
  if(!a){
    h+='<div class="solo-est">Lance uma análise de solo — é ela que embasa a recomendação, não o mapa.</div>';
    return h+'<div id="soloPacForm" class="solo-form" style="display:none"></div></div>';
  }

  var cfg=(data[id].solo&&data[id].solo.rec)||{};
  var culturas=soloPacoteCulturas();
  var opts='<option value="">—</option>'+culturas.map(function(c){
    var v=c.nome+'|'+c.finalidade;
    return '<option value="'+esc(v)+'"'+(cfg.chave===v?' selected':'')+'>'+esc(c.rotulo)+'</option>';
  }).join('');

  h+='<div class="solo-grid">'+
     '<div class="solo-f" style="margin:0"><label>Cultura</label><select id="soloRecCult" onchange="soloRecalcular(\''+_jsArg(id)+'\')">'+opts+'</select></div>'+
     '<div class="solo-f" style="margin:0"><label>Produtividade esperada</label><input id="soloRecProd" type="text" inputmode="decimal" value="'+esc(cfg.produtividade!=null?cfg.produtividade:'')+'" oninput="soloRecalcular(\''+_jsArg(id)+'\')"></div>'+
     '</div>';
  h+='<div id="soloRecOut">'+soloRecSaidaHtml(id)+'</div>';
  h+='<div class="solo-meta" style="margin-top:6px"><span>Tabelas <b>'+esc(soloPacoteNome())+'</b></span></div>';
  h+='<div id="soloPacForm" class="solo-form" style="display:none"></div>';
  return h+'</div>';
}

function soloRecSaidaHtml(id){
  var cfg=(data[id].solo&&data[id].solo.rec)||{};
  if(!cfg.chave) return '<div class="solo-est">Escolha a cultura para calcular.</div>';
  var partes=String(cfg.chave).split('|');
  var rec=soloRecomendar(soloAnaliseAtual(id), partes[0], partes[1], cfg.produtividade);
  if(rec.erro) return '<div class="solo-est">'+esc(rec.erro)+'</div>';
  var h='';
  if(rec.itens.length){
    h+='<div class="solo-grid">';
    rec.itens.forEach(function(it){
      h+='<div class="solo-card"><div class="lab">'+esc(it.nutriente)+
         (it.classe?' <span style="opacity:.7">'+esc(it.classe)+'</span>':'')+'</div>'+
         '<div class="val">'+esc(String(it.dose).replace('.',','))+' <small>'+esc(it.unidade)+'</small></div>'+
         (it.detalhe?'<div class="der">'+esc(it.detalhe)+'</div>':'')+'</div>';
    });
    h+='</div>';
  }else{
    h+='<div class="solo-est">A tabela não devolveu dose para esta combinação.</div>';
  }
  h+='<div class="solo-fb" style="margin-top:6px"><button class="solo-rf" onclick="soloToggleRec(\''+_jsArg(id)+'\')">'+
     (_soloRecMostra[id]?'Ocultar cálculo':'Mostrar cálculo')+'</button></div>';
  if(_soloRecMostra[id]){
    h+='<div class="solo-av mix" style="font-family:ui-monospace,monospace;font-size:10.5px;line-height:1.6">'+
       rec.trilha.map(function(l){ return esc(l); }).join('<br>')+'</div>';
  }
  /* Recomendação de tabela não é ordem de serviço: a tabela é média regional, e a
     área tem histórico que ela não conhece. */
  h+='<div class="solo-av grossa">⚠ Recomendação calculada a partir do pacote de tabelas e da análise informada. '+
     'Confira contra o histórico da área antes de aplicar.</div>';
  return h;
}

function soloRecalcular(id){
  if(!data[id]) return;
  var el=document.getElementById('soloRecCult');
  var prod=_soloVal('soloRecProd');
  var cfg={chave:(el?el.value:''), produtividade:(prod!==''?Number(prod.replace(',','.')):null)};
  _soloSet(id, {rec:cfg});

  /* O V2 da cultura vem do pacote: escolher a cultura já preenche a calagem. É o
     que torna a coisa automática — sem isso o número teria de ser copiado à mão da
     tabela para o campo, que é justamente o passo que se queria eliminar. */
  if(cfg.chave){
    var partes=String(cfg.chave).split('|');
    var c=_soloPacoteCultura(partes[0], partes[1]);
    if(c&&c.V2!=null){
      var cal=(data[id].solo&&data[id].solo.calagem)||{};
      if(cal.V2!==Number(c.V2)){
        cal.V2=Number(c.V2);
        cal.V2De=(soloPacoteNome()||'pacote');   /* de onde veio, para a trilha */
        _soloSet(id, {calagem:cal});
        var elV2=document.getElementById('soloCalV2'); if(elV2) elV2.value=c.V2;
        var outCal=document.getElementById('soloCalOut'); if(outCal) outCal.innerHTML=soloCalagemSaidaHtml(id);
      }
    }
  }
  var out=document.getElementById('soloRecOut');
  if(out) out.innerHTML=soloRecSaidaHtml(id);
}
function soloToggleRec(id){
  _soloRecMostra[id]=!_soloRecMostra[id];
  var out=document.getElementById('soloRecOut');
  if(out) out.innerHTML=soloRecSaidaHtml(id);
}

/* Carregar o pacote: arquivo ou colar. Nada vai para o repositório. */
function soloAbrirPacote(){
  var alvo=document.getElementById('soloPacForm'); if(!alvo) return;
  if(alvo.style.display==='block'){ alvo.style.display='none'; alvo.innerHTML=''; return; }
  alvo.innerHTML=
    '<div class="solo-f"><label>ARQUIVO DE TABELAS (.json)</label>'+
    '<input id="soloPacFile" type="file" accept=".json,application/json" onchange="soloPacoteDoArquivo(this)"></div>'+
    '<div class="solo-f"><label>Ou cole o conteúdo</label>'+
    '<input id="soloPacTexto" type="text" placeholder=\'{"nome":"...","culturas":[...]}\'></div>'+
    '<div class="solo-fb"><button class="solo-ok" onclick="soloPacoteDoTexto()">Carregar</button>'+
    '<button class="solo-rf" onclick="soloAbrirPacote()">Fechar</button>'+
    (soloPacote()?'<button class="solo-rf" onclick="soloPacoteApagar()">Remover</button>':'')+'</div>'+
    '<div class="solo-est" style="margin-top:6px">O pacote fica só neste aparelho. Não é enviado nem versionado.</div>';
  alvo.style.display='block';
}
function soloPacoteDoArquivo(input){
  var f=input&&input.files&&input.files[0]; if(!f) return;
  var fr=new FileReader();
  fr.onload=function(){ _soloPacoteAplica(String(fr.result||'')); };
  fr.onerror=function(){ alert('Não foi possível ler o arquivo.'); };
  fr.readAsText(f);
}
function soloPacoteDoTexto(){ _soloPacoteAplica(_soloVal('soloPacTexto')); }
function _soloPacoteAplica(texto){
  if(!texto){ alert('Escolha um arquivo ou cole o conteúdo.'); return; }
  var erro=soloPacoteCarregar(texto);
  if(erro){ alert(erro); return; }
  try{ if(typeof _stxToast==='function') _stxToast('Tabelas carregadas: '+soloPacoteNome()); }catch(e){}
  try{ if(curV && typeof showD==='function') showD(curV); }catch(e){}
}
function soloPacoteApagar(){
  if(!confirm('Remover o pacote de tabelas deste aparelho?')) return;
  soloPacoteRemover();
  try{ if(curV && typeof showD==='function') showD(curV); }catch(e){}
}

/* ----- Camada Solo no mapa -----
   Desenhada como IMAGEM sobre o mapa, e não como tile, pelo mesmo motivo do NDVI:
   para recortar pelas quadras é preciso ler os pixels num canvas, e canvas que
   recebeu imagem de outro domínio fica "sujo" — o navegador proíbe exportá-lo.
   Vindo pelo proxy a imagem é mesma-origem e o recorte funciona.

   O mapa inteiro é a leitura padrão. O recorte pelas quadras é uma escolha de
   visualização e não pode ligar sozinho: do contrário a pessoa pede "mapa de
   solos" e recebe somente manchas dentro dos polígonos, como se não existisse
   levantamento ao redor. A preferência fica neste aparelho. */
var SOLO_RECORTE_PREF_KEY='agracta-solo-recorte';
function _soloRecorteInicial(){
  try{ return localStorage.getItem(SOLO_RECORTE_PREF_KEY)==='1'; }catch(e){ return false; }
}
var _soloLayer=null, _soloRecorte=_soloRecorteInicial(), _soloOpacidade=0.55, _soloMapaLigada=false;
var _soloMapaSeq=0, _soloObjURL=null, _soloMoveT=null, _soloCamadaMapa=null;

function soloLayerAtiva(){ return !!_soloMapaLigada; }
function soloRecorteAtivo(){ return !!_soloRecorte; }

function toggleSoloLayer(){
  if(!_map) initMap();
  soloBindMove();
  if(_soloMapaLigada){
    soloLimpar();
    try{ if(typeof _stxToast==='function') _stxToast('Camada de solo desligada'); }catch(e){}
  }else soloCarregarMapa(false);
  return !!_soloMapaLigada;
}

function soloLimpar(){
  _soloMapaLigada=false;
  _soloMapaSeq++;
  if(_soloLayer){ try{ _map.removeLayer(_soloLayer); }catch(e){} _soloLayer=null; }
  if(_soloObjURL){ try{ URL.revokeObjectURL(_soloObjURL); }catch(e){} _soloObjURL=null; }
  _soloCamadaMapa=null;
  try{ soloMapaLegendaEsconder(); }catch(e){}
  try{ if(typeof agSincronizarGaveta==='function') agSincronizarGaveta(); }catch(e){}
}

/* Liga/desliga o recorte. Se a camada está no mapa, redesenha na hora. */
function soloSetRecorte(v){
  _soloRecorte=!!v;
  try{ localStorage.setItem(SOLO_RECORTE_PREF_KEY,_soloRecorte?'1':'0'); }catch(e){}
  if(_soloMapaLigada) soloCarregarMapa(true);
}
function soloSetOpacidade(v){
  _soloOpacidade=parseFloat(v);
  if(_soloLayer) _soloLayer.setOpacity(_soloOpacidade);
}

function _soloMapaFalhou(msg,seq){
  if(seq!==_soloMapaSeq)return;
  if(!_soloLayer){_soloMapaLigada=false;try{soloMapaLegendaEsconder();}catch(e){}}
  try{ if(typeof agSincronizarGaveta==='function') agSincronizarGaveta(); }catch(e){}
  try{ if(typeof _stxToast==='function') _stxToast(/^(Sem internet|Não consegui)/.test(String(msg))?String(msg):('Solo: '+msg)); }catch(e){}
}
function _soloMapaLegendaCss(){
  if(document.getElementById('soloMapaLegendaCss'))return;
  var s=document.createElement('style');s.id='soloMapaLegendaCss';
  s.textContent='.solo-map-legend{position:fixed;right:calc(12px + env(safe-area-inset-right,0px));bottom:calc(82px + env(safe-area-inset-bottom,0px));z-index:880;width:min(270px,72vw);border:1px solid rgba(255,255,255,.18);border-radius:12px;background:rgba(15,21,18,.94);color:#e8efe9;box-shadow:0 10px 32px rgba(0,0,0,.42);font:600 11px/1.35 system-ui,sans-serif;overflow:hidden;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}'+
   '.solo-map-legend button{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;border:0;background:transparent;color:inherit;padding:9px 11px;font:800 11px system-ui;cursor:pointer;text-align:left}.solo-map-legend button small{font-size:9px;color:#9eaaa2;font-weight:650}'+
   '.solo-map-legend-body{max-height:38vh;overflow:auto;padding:0 8px 8px;background:#fff}.solo-map-legend-body img{display:block;width:100%;height:auto}.solo-map-legend.collapsed .solo-map-legend-body{display:none}@media(max-width:620px){.solo-map-legend{right:8px;bottom:calc(76px + env(safe-area-inset-bottom,0px));width:min(230px,68vw)}}';
  document.head.appendChild(s);
}
function soloMapaLegendaAlternar(){var el=document.getElementById('soloMapaLegenda');if(el)el.classList.toggle('collapsed');}
function soloMapaLegendaEsconder(){var el=document.getElementById('soloMapaLegenda');if(el)el.remove();}
function soloMapaLegendaMostrar(camada){
  if(!camada)return;
  _soloMapaLegendaCss();
  var el=document.getElementById('soloMapaLegenda');
  /* Na primeira abertura a legenda aparece de verdade. Depois o usuário pode
     recolhê-la; recargas ao mover o mapa preservam o estado escolhido. */
  if(!el){el=document.createElement('aside');el.id='soloMapaLegenda';el.className='solo-map-legend';document.body.appendChild(el);}
  var src=SOLO_PROXY+'/solo/legenda?camada='+encodeURIComponent(camada);
  el.innerHTML='<button type="button" onclick="soloMapaLegendaAlternar()"><span>Legenda do solo</span><small>Embrapa · abrir/fechar</small></button><div class="solo-map-legend-body"><img src="'+esc(src)+'" alt="Legenda oficial da camada pedológica da Embrapa"></div>';
}

function soloCarregarMapa(silencioso){
  if(!_map) initMap();
  _soloMapaLigada=true;
  try{ if(typeof agSincronizarGaveta==='function') agSincronizarGaveta(); }catch(e){}
  if(!silencioso){try{if(typeof _stxToast==='function')_stxToast('Carregando mapa de solos…');}catch(e){}}
  var bb=ndviBBox(), w=bb[0], s=bb[1], e=bb[2], n=bb[3];
  var seq=++_soloMapaSeq;
  proxyFetch(SOLO_PROXY+'/solo/mapa?bbox='+bb.join(',')+'&width='+ndviPx(bb))
    .then(function(r){
      if(r.ok){
        try{_soloCamadaMapa=r.headers&&r.headers.get?r.headers.get('X-Solo-Camada'):null;}catch(e){_soloCamadaMapa=null;}
        return r.blob();
      }
      return r.json().then(function(j){ throw new Error(j.error||('o servidor respondeu '+r.status)); });
    })
    .then(function(blob){
      if(seq!==_soloMapaSeq) return;               /* já pediram outro pedaço do mapa */
      var bu=URL.createObjectURL(blob), img=new Image();
      img.onerror=function(){
        try{ URL.revokeObjectURL(bu); }catch(er){}
        _soloMapaFalhou('a imagem do mapa não abriu.',seq);
      };
      img.onload=function(){
        if(seq!==_soloMapaSeq||!_soloMapaLigada){ try{ URL.revokeObjectURL(bu); }catch(er){} return; }
        var iw=img.naturalWidth||1024, ih=img.naturalHeight||1024, url=bu;
        if(_soloRecorte){
          try{
            var cv=document.createElement('canvas'); cv.width=iw; cv.height=ih;
            var ctx=cv.getContext('2d'); ctx.beginPath();
            var houve=false;
            quadrasAtivas().forEach(function(id){
              var pp=QGEO[id]; if(!pp||pp.length<3) return;
              houve=true;
              pp.forEach(function(pt,i){
                var px=(pt[1]-w)/(e-w)*iw, py=(n-pt[0])/(n-s)*ih;
                if(i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
              });
              ctx.closePath();
            });
            /* Sem quadra nenhuma o clip vazio apagaria a imagem inteira e pareceria
               que a consulta falhou. Melhor mostrar o mapa inteiro. */
            if(houve){ ctx.clip(); ctx.drawImage(img,0,0); url=cv.toDataURL('image/png'); }
          }catch(err){ url=bu; }
        }
        if(_soloLayer){ try{ _map.removeLayer(_soloLayer); }catch(er){} }
        if(_soloObjURL){ try{ URL.revokeObjectURL(_soloObjURL); }catch(er){} _soloObjURL=null; }
        _soloLayer=LF.imageOverlay(url,[[s,w],[n,e]],{opacity:_soloOpacidade,
                     attribution:'Solos © Embrapa GeoInfo'}).addTo(_map);
        _soloLayer.bringToFront();
        /* ...MAS O ÍNDICE FICA POR CIMA DO SOLO. Os dois são imagem no mesmo
           painel e os dois se trazem para a frente ao carregar; como cada um
           recarrega sozinho depois de arrastar o mapa, com os dois ligados
           quem ficava em cima era quem a rede respondesse por último — a
           pilha trocava sem ninguém tocar em nada. A ordem passa a ser a
           mesma que render() já declara para a cor da quadra: o índice manda,
           porque ali a cor É uma medida do satélite; o solo é classificação e
           vem logo abaixo. */
        try{ if(ndviOverlay) ndviOverlay.bringToFront(); }catch(er){}
        if(url===bu) _soloObjURL=bu; else { try{ URL.revokeObjectURL(bu); }catch(er){} }
        try{ soloMapaLegendaMostrar(_soloCamadaMapa); }catch(er){}
        if(!silencioso){try{if(typeof _stxToast==='function')_stxToast('Camada de solo ligada');}catch(er){}}
        try{ if(typeof agSincronizarGaveta==='function') agSincronizarGaveta(); }catch(er){}
      };
      img.src=bu;
    })
    .catch(function(err){
      if(seq!==_soloMapaSeq) return;
      _soloMapaFalhou(_msgRede(err,'o mapa de solos não carregou'),seq);
    });
}

/* Recarrega ao mover o mapa, como o NDVI faz — a imagem cobre só o que está
   visível, então sem isto ela ficaria "presa" no enquadramento antigo. */
function soloOnMove(){
  if(!_soloMapaLigada||!_soloLayer) return;
  clearTimeout(_soloMoveT);
  _soloMoveT=setTimeout(function(){ if(_soloMapaLigada) soloCarregarMapa(true); }, 700);
}
/* Amarra uma vez só, no mesmo molde do NDVI — sem a trava, cada abertura da
   camada empilharia mais um ouvinte e o mapa recarregaria N vezes por arrasto. */
function soloBindMove(){
  if(_map && !_map.__soloMove){ _map.__soloMove=true; _map.on('moveend', soloOnMove); }
}
