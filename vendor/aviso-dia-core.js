/* ============================================================================
   AvisoDiaCore — o aviso no celular do que vence no dia, sem tela
   ----------------------------------------------------------------------------
   Pedido de uso: "notificação no celular das avaliações e aplicações que vencem
   no dia, para ninguém esquecer".

   O aviso pode sair de dois lugares: da página aberta (ou parada em segundo
   plano) e do service worker, quando o navegador acorda o app fechado (Android,
   app instalado, "sincronização periódica"). O service worker não lê os estudos:
   eles moram no localStorage da página, que ele não enxerga. Por isso a página
   deixa pronto, numa caixa do CacheStorage que os dois leem, o TEXTO do aviso de
   cada um dos próximos dias. O worker só escolhe o do dia e mostra.

   Motor puro: entra a lista de pendentes {iso, tipo, quadra} e a data; sai o
   estado que vai para a caixa e a decisão de avisar. Não lê estudo, não grava.

   SEIS REGRAS

   1. SÓ O QUE ESTÁ PENDENTE. Feito não avisa; lembrete dispensado não avisa
      (quem monta a lista já tira os dois).
   2. ATRASADO CONTA. O que venceu ontem e não foi feito é trabalho de hoje, como
      no painel HOJE.
   3. UM AVISO POR DIA, a partir das 6 h no fuso de operação. Página e worker
      gravam o dia do último aviso na mesma caixa, e o aviso tem a etiqueta do
      dia: se os dois chegarem juntos, o segundo substitui o primeiro em silêncio.
   4. LISTA VELHA DIZ QUE É VELHA. O texto dos dias depois do dia em que a lista
      foi montada avisa a data dela: alguém pode ter feito a avaliação em outro
      aparelho. Depois de 7 dias sem abrir o app, não avisa mais nada.
   5. NADA DE NOME DE ESTUDO NA TELA BLOQUEADA. O aviso diz quantas e em quais
      quadras; o estudo (código do cliente) fica dentro do app.
   6. DATA É TEXTO 'AAAA-MM-DD' no fuso de operação (America/Sao_Paulo), como
      na agenda: a conta de dias é feita em UTC sobre a data civil.
   ============================================================================ */
(function(raiz){
  'use strict';
  var VERSION='1.0.0';
  var FUSO='America/Sao_Paulo';
  var HORA_MIN=6;           /* a partir de que hora o aviso do dia pode sair */
  var DIAS=7;               /* quantos dias à frente o texto fica pronto */
  var TIPOS=['av','apl','bbch'];
  var NOMES={av:['avaliação','avaliações'], apl:['aplicação','aplicações'], bbch:['visita de BBCH','visitas de BBCH']};

  function valida(iso){ return typeof iso==='string' && /^\d{4}-\d{2}-\d{2}$/.test(iso); }
  function utc(iso){ var p=iso.split('-'); return Date.UTC(+p[0], +p[1]-1, +p[2]); }
  function somaDias(iso,n){
    var d=new Date(utc(iso)+n*864e5);
    return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');
  }
  function diasEntre(a,b){ return Math.round((utc(b)-utc(a))/864e5); }
  function br(iso){ var p=iso.split('-'); return p[2]+'/'+p[1]; }

  /* Data e hora no fuso de operação. Sem Intl (worker muito velho), cai na hora
     do aparelho, que no Brasil é a mesma. */
  function partes(agora, fuso){
    var d=agora instanceof Date?agora:new Date(agora==null?Date.now():agora), o={};
    try{
      new Intl.DateTimeFormat('en-CA',{timeZone:fuso||FUSO,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'})
        .formatToParts(d).forEach(function(p){ if(p.type!=='literal') o[p.type]=p.value; });
      return {iso:o.year+'-'+o.month+'-'+o.day, hora:+o.hour%24};
    }catch(e){
      return {iso:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'), hora:d.getHours()};
    }
  }

  function conta(n,tipo){ var nm=NOMES[tipo]; return n+' '+(n===1?nm[0]:nm[1]); }
  function junta(partesTxt){
    if(partesTxt.length<2) return partesTxt.join('');
    return partesTxt.slice(0,-1).join(', ')+' e '+partesTxt[partesTxt.length-1];
  }

  /* Só os itens que servem: data válida, tipo conhecido. A quadra vira texto curto. */
  function limpa(itens){
    return (itens||[]).filter(function(it){
      return it && valida(it.iso) && TIPOS.indexOf(it.tipo)>=0;
    }).map(function(it){
      return {iso:it.iso, tipo:it.tipo, quadra:String(it.quadra==null?'':it.quadra).slice(0,40)};
    });
  }

  /* O texto do aviso de um dia, com a lista montada em `gerado`. null = nada a avisar.
     Conta tudo que tem data até o dia: o que é do dia e o que já venceu. */
  function textoParaDia(itens, dia, gerado){
    if(!valida(dia)) return null;
    gerado=valida(gerado)?gerado:dia;
    var pend=limpa(itens).filter(function(it){ return it.iso<=dia; });
    if(!pend.length) return null;
    var n={av:0,apl:0,bbch:0}, atrasados=0, quadras=[];
    pend.forEach(function(it){
      n[it.tipo]++;
      if(it.iso<dia) atrasados++;
      if(it.quadra && quadras.indexOf(it.quadra)<0) quadras.push(it.quadra);
    });
    var lista=TIPOS.filter(function(t){ return n[t]; }).map(function(t){ return conta(n[t],t); });
    var soAtraso=(atrasados===pend.length);
    var titulo=soAtraso?('Atrasado: '+junta(lista)):('Para hoje: '+junta(lista));
    var corpo=[];
    if(atrasados && !soAtraso) corpo.push(atrasados===1?'1 já atrasada.':(atrasados+' já atrasadas.'));
    if(quadras.length){
      var q=quadras.slice(0,4).join(', ');
      if(quadras.length>4) q+=' e mais '+(quadras.length-4);
      corpo.push((quadras.length===1?'Quadra ':'Quadras ')+q+'.');
    }
    if(dia>gerado) corpo.push('Lista de '+br(gerado)+'; abra o Agracta para conferir.');
    else corpo.push('Toque para abrir o Hoje.');
    return {titulo:titulo, corpo:corpo.join(' '), total:pend.length, atrasados:atrasados};
  }

  /* O estado que vai para a caixa compartilhada: ligado, de quando é a lista, o
     dia do último aviso e o texto pronto de cada dia (hoje e os próximos). */
  function montarEstado(itens, hoje, ligado, ultimoAviso, fuso){
    var est={versao:1, ligado:!!ligado, fuso:fuso||FUSO, geradoEm:hoje,
             ultimoAviso:valida(ultimoAviso)?ultimoAviso:null, dias:{}};
    if(!valida(hoje)) return est;
    for(var i=0;i<DIAS;i++){
      var d=somaDias(hoje,i), t=textoParaDia(itens,d,hoje);
      if(t) est.dias[d]={titulo:t.titulo, corpo:t.corpo};
    }
    return est;
  }

  /* Junta o dia do último aviso de dois lados (a caixa e o aparelho): vale o mais novo. */
  function ultimoDe(a,b){
    a=valida(a)?a:null; b=valida(b)?b:null;
    if(!a) return b; if(!b) return a;
    return a>b?a:b;
  }

  /* Decide se o aviso de agora sai. Devolve {iso, titulo, corpo, tag} ou null. */
  function deveAvisar(estado, agora){
    if(!estado || !estado.ligado || !estado.dias) return null;
    var p=partes(agora, estado.fuso);
    if(p.hora<HORA_MIN) return null;
    if(estado.ultimoAviso && estado.ultimoAviso>=p.iso) return null;
    if(valida(estado.geradoEm) && diasEntre(estado.geradoEm,p.iso)>=DIAS) return null;
    var t=estado.dias[p.iso];
    if(!t || !t.titulo) return null;
    return {iso:p.iso, titulo:String(t.titulo), corpo:String(t.corpo||''), tag:'agracta-hoje-'+p.iso};
  }

  var API={VERSION:VERSION, FUSO:FUSO, HORA_MIN:HORA_MIN, DIAS:DIAS,
           CAIXA:'agracta-aviso', CHAVE:'./__aviso-dia.json', ETIQUETA_SYNC:'agracta-aviso-dia',
           valida:valida, somaDias:somaDias, diasEntre:diasEntre, partes:partes,
           textoParaDia:textoParaDia, montarEstado:montarEstado, ultimoDe:ultimoDe,
           deveAvisar:deveAvisar};
  if(typeof module!=='undefined' && module.exports) module.exports=API;
  if(raiz) raiz.AvisoDiaCore=API;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this));
