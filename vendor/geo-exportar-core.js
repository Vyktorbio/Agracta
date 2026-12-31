/* ============================================================================
   GeoExportarCore — quadras e parcelas em KML e GeoJSON
   ----------------------------------------------------------------------------
   Para levar a área ao GPS de mão, ao Google Earth, ao QGIS ou ao programa do
   drone. Antes o croqui saía só como imagem (PNG/SVG).

   Este motor NÃO toca o DOM nem grava nada. Recebe as feições já em
   [lat, lng] (a tela tira das quadras e do croqui posicionado) e devolve o
   texto do arquivo.

   TRÊS REGRAS
   1. GEOJSON É [lng, lat]. O app guarda [lat, lng]; o padrão (RFC 7946) pede
      longitude primeiro. Trocar a ordem põe Iracemápolis no oceano Índico.
   2. O ANEL FECHA E GIRA NO SENTIDO DO PADRÃO. Primeiro ponto repetido no
      fim, anel de fora no sentido anti-horário (regra da mão direita). O
      QGIS aceita o contrário, mas há leitores que não.
   3. NADA DE FORA ENTRA NO XML SEM ESCAPE. Nome de quadra e produto vêm do
      cadastro: "&" e "<" no nome quebrariam o KML inteiro.
   ========================================================================== */
(function(raiz){
  'use strict';
  var VERSION='1.0.0';

  function num(v){ var n=typeof v==='number'?v:parseFloat(v); return isFinite(n)?n:null; }
  function ponto(p){
    if(!p||p.length<2) return null;
    var la=num(p[0]), lo=num(p[1]);
    if(la===null||lo===null||Math.abs(la)>90||Math.abs(lo)>180) return null;
    return [la,lo];
  }
  /* Arredonda em 8 casas (~1 mm): o arquivo não carrega lixo de ponto flutuante. */
  function r8(v){ return Math.round(v*1e8)/1e8; }

  /* Um anel limpo: pontos válidos, sem repetidos seguidos, fechado. Menos de
     três pontos distintos não é área: volta null. */
  function anelLimpo(anel){
    var out=[];
    (anel||[]).forEach(function(p){
      var q=ponto(p); if(!q) return;
      var u=out[out.length-1];
      if(u&&u[0]===q[0]&&u[1]===q[1]) return;
      out.push(q);
    });
    if(out.length>1){ var a=out[0], b=out[out.length-1]; if(a[0]===b[0]&&a[1]===b[1]) out.pop(); }
    if(out.length<3) return null;
    return out;
  }
  /* Área com sinal em graus² (lng como x, lat como y): > 0 é anti-horário. */
  function areaSinal(anel){
    var s=0;
    for(var i=0;i<anel.length;i++){ var a=anel[i], b=anel[(i+1)%anel.length]; s+=a[1]*b[0]-b[1]*a[0]; }
    return s/2;
  }
  function antiHorario(anel){ return areaSinal(anel)<0?anel.slice().reverse():anel; }

  /* Normaliza uma feição: {nome, tipo, aneis:[[ [lat,lng], ... ], ...], props}.
     Cada anel é uma parte (parcela de plantas tem um círculo por planta). */
  function feicao(f){
    if(!f) return null;
    var aneis=(f.aneis||[]).map(anelLimpo).filter(Boolean).map(antiHorario);
    if(!aneis.length) return null;
    return {nome:String(f.nome==null?'':f.nome), tipo:String(f.tipo||''), aneis:aneis, props:f.props||{}};
  }
  function feicoes(lista){ return (lista||[]).map(feicao).filter(Boolean); }

  function propsLimpas(f){
    var o={nome:f.nome, tipo:f.tipo};
    Object.keys(f.props||{}).forEach(function(k){
      var v=f.props[k];
      if(v==null||v==='') return;
      o[k]=(typeof v==='number'||typeof v==='boolean')?v:String(v);
    });
    return o;
  }

  function geojson(lista, meta){
    var fs=feicoes(lista);
    var out={type:'FeatureCollection', features:fs.map(function(f){
      var polys=f.aneis.map(function(a){
        var c=a.map(function(p){ return [r8(p[1]),r8(p[0])]; });
        c.push(c[0].slice());
        return [c];
      });
      return {type:'Feature', properties:propsLimpas(f),
        geometry:polys.length===1?{type:'Polygon',coordinates:polys[0]}:{type:'MultiPolygon',coordinates:polys}};
    })};
    if(meta&&meta.nome) out.name=String(meta.nome);
    return JSON.stringify(out,null,1)+'\n';
  }

  function xml(s){ return String(s==null?'':s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;'); }
  /* Cores KML são aabbggrr. Contorno forte e preenchimento leve: no Google
     Earth a parcela fica visível sem esconder a imagem. */
  var ESTILOS={
    quadra:  {linha:'ff00d7ff', fundo:'2600d7ff', larg:2},
    ensaio:  {linha:'ffffffff', fundo:'00ffffff', larg:2},
    parcela: {linha:'ffffffff', fundo:'33ffffff', larg:1}
  };
  function kml(lista, meta){
    var fs=feicoes(lista), nome=(meta&&meta.nome)||'Agracta';
    var tipos=Object.create(null); fs.forEach(function(f){ tipos[f.tipo]=1; });
    var estilos=Object.keys(tipos).map(function(t){
      var e=Object.prototype.hasOwnProperty.call(ESTILOS,t)?ESTILOS[t]:ESTILOS.quadra;
      return '<Style id="'+xml('ag-'+(t||'area'))+'"><LineStyle><color>'+e.linha+'</color><width>'+e.larg+'</width></LineStyle><PolyStyle><color>'+e.fundo+'</color></PolyStyle></Style>';
    }).join('');
    function pm(f){
      var props=propsLimpas(f);
      var dados=Object.keys(props).filter(function(k){ return k!=='nome'; }).map(function(k){
        return '<Data name="'+xml(k)+'"><value>'+xml(props[k])+'</value></Data>';
      }).join('');
      var geo=f.aneis.map(function(a){
        var c=a.concat([a[0]]).map(function(p){ return r8(p[1])+','+r8(p[0])+',0'; }).join(' ');
        return '<Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>'+c+'</coordinates></LinearRing></outerBoundaryIs></Polygon>';
      });
      return '<Placemark><name>'+xml(f.nome)+'</name><styleUrl>#'+xml('ag-'+(f.tipo||'area'))+'</styleUrl>'+
        (dados?'<ExtendedData>'+dados+'</ExtendedData>':'')+
        (geo.length===1?geo[0]:'<MultiGeometry>'+geo.join('')+'</MultiGeometry>')+'</Placemark>';
    }
    /* Uma pasta por grupo (quadras; parcelas de cada ensaio): no Google Earth
       dá para ligar e desligar o ensaio inteiro. */
    var grupos=[], porGrupo=Object.create(null);
    fs.forEach(function(f){
      var g=String((f.props&&f.props.grupo)||(f.tipo==='quadra'?'Quadras':'Área'));
      if(!porGrupo[g]){ porGrupo[g]=[]; grupos.push(g); }
      porGrupo[g].push(f);
    });
    var corpo=grupos.map(function(g){ return '<Folder><name>'+xml(g)+'</name>'+porGrupo[g].map(pm).join('')+'</Folder>'; }).join('');
    return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>'+xml(nome)+'</name>'+
      (meta&&meta.descricao?'<description>'+xml(meta.descricao)+'</description>':'')+estilos+corpo+'</Document></kml>\n';
  }

  /* Nome de arquivo sem acento nem caractere que o Windows recusa. */
  function nomeArquivo(base, ext){
    var s=String(base||'agracta').normalize?String(base||'agracta').normalize('NFD').replace(/[\u0300-\u036f]/g,''):String(base||'agracta');
    s=s.replace(/[^\w.-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,80)||'agracta';
    return s+'.'+ext;
  }

  var API={VERSION:VERSION, feicoes:feicoes, geojson:geojson, kml:kml, nomeArquivo:nomeArquivo, areaSinal:areaSinal};
  if(typeof module!=='undefined' && module.exports) module.exports=API;
  if(raiz) raiz.GeoExportarCore=API;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this));
