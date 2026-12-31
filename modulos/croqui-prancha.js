/* AGRACTA — CROQUI, MOLDURA DAS PRANCHAS E PROBIT
 *
 * Tirado do app.js na versão 513, sem mudar o corpo de nenhuma função.
 * Aqui moram: o recorte do solo e o pacote de dados da folha vetorial do
 * croqui (as quadras para o relatório), abrir o croqui, a moldura em que
 * as pranchas e o Probit abrem, o texto do Probit a partir do estudo da
 * bancada, abrir o Probit e fechar a moldura.
 * Os ouvintes de visibilidade e de mensagens das pranchas ficam no app.js.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho nem a nuvem.
 */
/* ======================= CROQUI — prancha de figura do mapa =======================
   Monta a folha vetorial das quadras para o relatório. A geometria sai do QGEO
   (lat/lng); a projeção para metro acontece dentro do croqui.html. Cada quadra
   é pintada pelo estudo que abriga — ou pela cultura, quando não há estudo. */
/* Recorte do solo que a folha do croqui precisa. Fora daqui o croqui não sabe
   nada sobre Embrapa nem SoilGrids — ele recebe classe, ordem e composição. */
function _croquiSolo(id){
  var cart=(typeof soloDaQuadra==='function')?soloDaQuadra(id):null;
  var ob=(typeof soloObservado==='function')?soloObservado(id):null;
  if(!cart && !ob) return null;
  var classe=(ob&&ob.classe)||((cart&&!cart.semCobertura)?cart.classe:null);
  if(!classe) return null;
  var ordem=(ob&&ob.classe)?(typeof _soloOrdemDe==='function'?_soloOrdemDe(ob.classe):null):(cart&&cart.ordem);
  return {
    classe:classe, ordem:ordem||null,
    sigla:(cart&&cart.sigla)||null,
    cor:(typeof soloCor==='function'?soloCor(ordem):null),
    escala:(cart&&cart.escala)||null,
    fonte:(ob&&ob.classe)?'campo':'mapa',
    unidades:((cart&&cart.unidades)||[]).map(function(u){
      return {sigla:u.sigla||null, classe:u.classe||null, ordem:u.ordem||null,
              pct:(u.pct!=null?u.pct:null), cor:(typeof soloCor==='function'?soloCor(u.ordem):null)};
    })
  };
}

function _croquiPayload(){
  try{ if(typeof ensureLocais==='function') ensureLocais(); }catch(e){}
  var geo = (typeof QGEO!=='undefined' && QGEO) ? QGEO : (window.DEFAULT_QGEO||{});
  var ids = Object.keys(geo).filter(function(id){
    return Array.isArray(geo[id]) && geo[id].length>=3 && !(typeof _delQuadras!=='undefined' && _delQuadras && _delQuadras[id]);
  }).sort();
  if(!ids.length) return null;

  function _ativos(id){
    if(typeof estudosAtivos==='function') return estudosAtivos(id);
    return ((data[id]||{}).estudos||[]).filter(function(s){
      if(!s) return false;
      if(typeof estudoFinalizado==='function') return !estudoFinalizado(s);
      return !(s.finalizado||s.finalizacao);
    });
  }

  var quadras = ids.map(function(id){
    var q = data[id]||{};
    var est = _ativos(id).find(function(s){ return s && (s.codigo||s.nome); });
    var rot = est ? (est.codigo||est.nome) : (q.cultura||'');
    /* Quadra sem lugar resolvido pertence a onde se está trabalhando — inventar
       um "Sem lugar" fazia a folha exibir uma segunda localidade que não existe.
       Com um único lugar cadastrado, nunca há o que separar. */
    var locId = (typeof QLOCAL!=='undefined' && QLOCAL && QLOCAL[id]) || null;
    if(!locId || !(typeof LOCAIS!=='undefined' && LOCAIS && LOCAIS[locId])) locId = localAtivo;
    var _umSo = (typeof LOCAIS!=='undefined' && LOCAIS && Object.keys(LOCAIS).length <= 1);
    if(_umSo) locId = localAtivo;
    var locNome = (typeof LOCAIS!=='undefined' && LOCAIS && LOCAIS[locId] && LOCAIS[locId].nome) || '';
    return { key: id,                       /* id bruto: único. É a chave. */
             id: quadraNome(id) || id,       /* nome de exibição: PODE repetir entre lugares */
             latlng: geo[id],
             trat: rot || null,
             local: locNome,
             localAtivo: (locId === localAtivo),
             ndvi: (typeof ndviMeans!=='undefined' && ndviMeans && ndviMeans[id]!=null) ? ndviMeans[id] : null,
             /* O croqui pinta por ordem do SiBCS e monta a composição pedológica
                da área a partir de `unidades` — que já vem calculada da consulta,
                não é conta refeita lá. Observado em campo vence o mapa também aqui. */
             solo: _croquiSolo(id) };
  });

  /* metadados do cabeçalho: o primeiro estudo encontrado dá o tom da folha */
  var estudo=null, qEst=null;
  ids.some(function(id){
    var e=_ativos(id).find(function(s){ return s && (s.codigo||s.nome); });
    if(e){ estudo=e; qEst=id; return true; } return false;
  });
  var loc = (typeof LOCAIS!=='undefined' && typeof QLOCAL!=='undefined' && LOCAIS[QLOCAL[qEst||ids[0]]]) || {};
  var hoje = new Date();
  var dd = function(n){ return (n<10?'0':'')+n; };
  var iso = hoje.getFullYear()+'-'+dd(hoje.getMonth()+1)+'-'+dd(hoje.getDate());
  var br  = dd(hoje.getDate())+'/'+dd(hoje.getMonth()+1)+'/'+hoje.getFullYear();
  var autor=''; try{ autor=(typeof _currentUserName==='function'?_currentUserName():'')||''; }catch(e){}
  var titulo = estudo ? (estudo.nome||estudo.codigo||'') : 'Croqui das quadras';
  /* Cultura só entra no subtítulo quando a folha INTEIRA é de uma cultura só.
     Antes saía a cultura de q0 — a primeira quadra com estudo —, então nomear
     a A1 com uma cultura carimbava aquela cultura por cima de uma folha com
     trinta quadras de culturas diferentes. Quadra de laboratório não conta:
     não tem planta plantada, e um lab no meio da seleção zerava o subtítulo. */
  var _culturas = {};
  ids.forEach(function(id){
    if(typeof isQuadraLab==='function' && isQuadraLab(id)) return;
    var c = String((data[id]||{}).cultura||'').trim();
    if(c) _culturas[c]=1;
  });
  var _cKeys = Object.keys(_culturas);
  var cultura = (_cKeys.length===1) ? _cKeys[0] : '';
  var localNome = loc.nome||'';

  /* Camadas que existem no app e podem entrar na folha. O NDVI é um
     imageOverlay com caixa lat/lng e pode ser embutido. A antiga imagem aérea
     operacional deixou de fazer parte do pacote público; a folha usa os tiles
     autorizados abaixo quando precisa de fundo. */
  var camadaNdvi=null;
  try{
    if(typeof ndviOverlay!=='undefined' && ndviOverlay && ndviOverlay._url){
      var b=ndviOverlay.getBounds();
      camadaNdvi={ url:ndviOverlay._url,
                   sul:b.getSouth(), oeste:b.getWest(), norte:b.getNorth(), leste:b.getEast(),
                   indice:(typeof ndviIndex!=='undefined'?ndviIndex:null),
                   data:(typeof ndviDate!=='undefined'?ndviDate:null) };
    }
  }catch(e){ camadaNdvi=null; }
  var camadaBase=null;
  /* Satélite DE VERDADE: só a FONTE dos tiles (Esri World Imagery, que serve com CORS e por
     isso pode ir ao canvas). A caixa NÃO vem daqui: o croqui troca de local e de seleção, e
     uma bbox cravada aqui traria a imagem de um lugar por cima das quadras de outro. Quem
     monta o mosaico é o croqui, a partir das quadras que estiverem selecionadas lá. */
  var camadaSat={ url:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
                  atrib:'Esri, Maxar' };

  return {
    camadaNdvi: camadaNdvi,
    camadaBase: camadaBase,
    camadaSat: camadaSat,
    estudo: {
      codigo: estudo ? (estudo.codigo||estudo.nome||'') : (localNome||'AGRACTA'),
      autor: autor, datum: 'SIRGAS 2000 (WGS 84)',
      data: { pt: br, en: iso },
      /* Sem cena NDVI carregada não há data de cena: antes caía na data de hoje,
         e a legenda afirmava "Sentinel-2 · <hoje>" sobre quadras todas cinza. */
      dataNdvi: (typeof ndviDate!=='undefined'&&ndviDate) ? { pt:(isoToBR(ndviDate)||ndviDate), en:ndviDate } : null,
      pt: { titulo: titulo, local: localNome, cultura: cultura, safra: '' },
      en: { titulo: titulo, local: localNome, cultura: cultura, safra: '' }
    },
    quadras: quadras
  };
}
function openCroqui(){
  var p=null;
  try{ p=_croquiPayload(); }catch(e){ p=null; }
  if(!p){ alert('Não há quadras desenhadas para montar o croqui.'); return; }
  try{ localStorage.setItem('agracta-croqui-handoff', JSON.stringify(p)); }
  catch(e){ alert('Não foi possível preparar os dados do croqui.'); return; }
  _openPranchaFrame('croqui.html', 'Croqui das quadras');
}
/* Overlay das pranchas — mesmo padrão do BioEstat, folha própria. */
function _openPranchaFrame(src, titulo){
  var ov=document.getElementById('prOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='prOvl'; ov.style.cssText='position:fixed;inset:0;z-index:4000;background:#f2f3f1;display:flex;flex-direction:column'; document.body.appendChild(ov); }
  ov.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:var(--gp-s2,#101613);border-bottom:1px solid var(--gp-line,#26322b);color:var(--gp-text-2,#e8efe9);font:700 13px system-ui;flex:0 0 auto">'+
    '<span>'+esc(titulo)+'</span>'+
    '<button onclick="closePrancha()" style="background:var(--gp-s2,#222);color:var(--gp-text-2,#ccc);border:none;border-radius:8px;padding:7px 12px;min-width:44px;min-height:44px;font-weight:800;cursor:pointer">Fechar</button>'+
  '</div>'+
  '<iframe id="prFrame" title="'+esc(titulo)+'" src="'+src+'?t='+Date.now()+'" style="flex:1 1 auto;width:100%;border:0;background:var(--gp-s2,#f2f3f1)"></iframe>';
  ov.style.display='flex';
  /* Esc fecha, com o foco na moldura ou dentro da prancha (mesma origem). */
  function _esc(e){ if(e.key==='Escape'&&ov.style.display!=='none'){ e.preventDefault(); try{ closePrancha(); }catch(_){} } }
  if(!ov._escLigado){ document.addEventListener('keydown',_esc); ov._escLigado=true; }
  var fr=document.getElementById('prFrame');
  if(fr) fr.addEventListener('load',function(){ try{ fr.contentWindow.addEventListener('keydown',_esc); }catch(e){} });
}
/* Análise probit da bancada (probit.html). Mesma moldura das pranchas; os
   dados digitados lá ficam só neste aparelho, como rascunho da página. */
/* O Probit abria sempre com o "Exemplo do livro" — num laboratório que já tem
   o bioensaio lido, era preciso redigitar dose, testados e mortos (uso 2, #57).
   Agora leva a última leitura do estudo aberto (ou do primeiro estudo do
   laboratório que tenha série de doses e mortalidade n/N) no formato PoloPlus.
   O probit.html lê o pacote uma vez e o apaga. */
function _probitTextoDoEstudo(qid, study){
  var ds=null; try{ ds=bioensaioDados(study,qid); }catch(e){ return ''; }
  if(!ds||ds.vazio||ds.metodo!=='potter'||!ds.leituras.length||(ds.cegamento&&!ds.leituras.length)) return '';
  var L=ds.leituras[ds.leituras.length-1], porT={};
  L.parcelas.forEach(function(p){
    var n=_numBR(p.n,NaN), N=_numBR(p.N,NaN); if(!isFinite(n)||!isFinite(N)||N<=0) return;
    var o=porT[p.tratId]||(porT[p.tratId]={n:0,N:0}); o.n+=n; o.N+=N;
  });
  /* Uma curva por PRODUTO. Antes tudo o que tinha dose entrava na mesma
     curva: num estudo com a escada do AGX e, ao lado, o padrão a 50 ppm e dois
     experimentais a 100 ppm, esses três viravam pontos da curva do AGX e a
     CL50 saía errada. Produto com uma dose só não forma curva e fica de fora. */
  var test=null, grupos={}, ordem=[];
  ds.tratamentos.forEach(function(t){
    var o=porT[t.id]; if(!o) return;
    if(t.testemunha){ test=o; return; }
    var d=t.dose; if(d==null||!isFinite(d)||!(d>0)) return;
    var nome=String(t.nome||'Produto').trim()||'Produto', k=nome.toLowerCase();
    if(!grupos[k]){ grupos[k]={nome:nome, linhas:[]}; ordem.push(k); }
    grupos[k].linhas.push({d:d, txt:String(d).replace('.',',')+' '+o.N+' '+o.n});
  });
  var blocos=ordem.map(function(k){ return grupos[k]; }).filter(function(g){
    var niv={}; g.linhas.forEach(function(x){ niv[x.d]=1; }); return Object.keys(niv).length>=2;
  });
  if(!blocos.length) return '';
  var un=(ds.serie&&ds.serie.unidade)||(study.doseModo==='ppm'?'ppm':(study.doseUnidade||''));
  return '='+(study.codigo||study.id)+' · '+L.rotulo+(un?' ('+un+')':'')+'\n'+blocos.map(function(g){
    var ls=g.linhas.slice().sort(function(a,b){ return a.d-b.d; }).map(function(x){ return x.txt; });
    if(test) ls.unshift('0 '+test.N+' '+test.n);
    return '*'+g.nome+'\n'+ls.join('\n');
  }).join('\n');
}
function abrirProbit(qid){
  var txt='';
  try{
    var ests=((data[qid]||{}).estudos||[]).slice();
    if(typeof curSid!=='undefined'&&curSid) ests.sort(function(a,b){ return (b.id===curSid)-(a.id===curSid); });
    for(var i=0;i<ests.length && !txt;i++) txt=_probitTextoDoEstudo(qid,ests[i]);
    if(txt) localStorage.setItem('agracta-probit-handoff', JSON.stringify({ts:Date.now(), data:txt}));
    else localStorage.removeItem('agracta-probit-handoff');
  }catch(e){}
  _openPranchaFrame('probit.html', 'Probit e logit');
}
function closePrancha(){ var ov=document.getElementById('prOvl'); if(ov){ var f=document.getElementById('prFrame'); if(f) f.src='about:blank'; ov.style.display='none'; } }
