/* AGRACTA — EVENTOS DE UM ESTUDO
 *
 * Tirado do app.js na versão 507, sem mudar o corpo de nenhuma função.
 * Aqui moram: quando uma avaliação conta como registrada, a lista de
 * eventos do estudo que a agenda e a linha do tempo usam, o que o estoque
 * tem a dizer sobre o que ainda vai ser feito, as observações de campo
 * que caem dentro do estudo, o próximo evento e a próxima ação.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho nem a nuvem.
 */
/* ============ EVENTOS DE UM ESTUDO (para agenda e timeline) ============ */
function _avTemNota(a){ /* avaliação foi REGISTRADA quando tem ao menos uma nota de parcela preenchida */
  if(!a||!a.notas) return false;
  for(var k in a.notas){ var r=a.notas[k]; if(r&&typeof r==='object'){ for(var v in r){ var x=r[v]; if(x!=null&&String(x).trim()!=='') return true; } } }
  return false;
}
function studyEventsV2(study){
  var out=[];
  /* Aplicações programadas (baseado em dataInicio + intervalo) */
  var start=pD(isoToBR(study.dataInicio))||pD(study.dataInicio);
  if(start&&!isNaN(start)){
    var n=Math.max(1,parseInt(study.numAplicacoes)||1);
    var iv=parseInt(study.intervaloDias)||0;
    /* QUAL APLICAÇÃO REGISTRADA CUMPRE QUAL PLANEJADA.
       Antes: "existe registro a até 2 dias da data planejada". Chuva que atrasava
       a aplicação 3 dias deixava a planejada pendente PARA SEMPRE — atrasada na
       agenda e a quadra vermelha no mapa, com a aplicação feita e registrada.
       Agora cada planejada tem a sua janela: de um pouco antes dela (metade do
       intervalo, no mínimo 2 dias) até o início da janela da próxima; a última
       vai até o fim. Cada registro cumpre UMA planejada só (o mais cedo da
       janela), então uma reaplicação na mesma janela não adianta a seguinte. */
    var folga=Math.max(2,Math.floor(iv/2)), usados={};
    var regs=(study.aplicacoes||[]).map(function(a,ri){ return {ri:ri,d:pD(isoToBR(a.data))||pD(a.data)}; })
      .filter(function(r){ return r.d&&!isNaN(r.d); }).sort(function(a,b){ return a.d-b.d; });
    for(var i=0;i<n;i++){
      var dt=(iv>0)?addDays(start,i*iv):new Date(start);
      var ini=addDays(dt,-folga), fim=(iv>0&&i<n-1)?addDays(addDays(start,(i+1)*iv),-folga):null;
      var realizada=null;
      for(var rj=0;rj<regs.length;rj++){
        var rg=regs[rj]; if(usados[rg.ri]) continue;
        if(daysBetween(ini,rg.d)>=0&&(!fim||daysBetween(rg.d,fim)>0)){ realizada=rg; usados[rg.ri]=1; break; }
      }
      out.push({
        type:'apl',
        idx:i+1,
        total:n,
        date:dt,
        realizada:!!realizada
      });
    }
  }
  /* Avaliações programadas (as que ainda não foram feitas).
     O número segue a DATA, só na tela (Victor, 23/12, R21): a Prévia de 22/12
     criada depois das automáticas saía "Avaliação 5". O id não muda. Estudo
     finalizado fica como estava (ordem de criação). */
  var _fin=false; try{ _fin=(typeof estudoFinalizado==='function')&&estudoFinalizado(study); }catch(e){}
  var _ordAv=(study.avaliacoes||[]).slice();
  if(!_fin) _ordAv.sort(function(a,b){ return String((a&&a.data)||'').localeCompare(String((b&&b.data)||'')); });
  (study.avaliacoes||[]).forEach(function(a,i){
    var _n=_ordAv.indexOf(a)+1;
    var d=pD(isoToBR(a.data))||pD(a.data);
    if(d&&!isNaN(d)){
      var progresso=AvaliacaoCore.avaliacao(study,a);
      out.push({
        type:'eval',
        idx:_n||(i+1),
        id:a.id,
        date:d,
        tipo:a.tipo||"",
        progresso:progresso,
        realizada:progresso.complete
      });
    }
  });
  return out.sort(function(a,b){return a.date-b.date});
}

/* O QUE O ESTOQUE TEM A DIZER SOBRE O QUE AINDA VAI SER FEITO.
   ------------------------------------------------------------------------------
   A agenda sabia de aplicação e avaliação, e nada mais. Mas "o lote vence antes da
   próxima aplicação" e "o saldo não cobre o que falta" são fatos que o app já podia
   deduzir — e que só aparecem no dia em que faltou produto no campo, que é tarde.

   ISTO NÃO VIRA EVENTO DA AGENDA, de propósito. Evento é coisa que se FAZ numa data,
   e é sobre eles que o "próximo evento" e o alerta da quadra se apoiam. Um aviso de
   estoque entrando ali empurraria a aplicação de amanhã para o segundo lugar da
   lista. Ele é uma leitura à parte, exibida junto de quem decide.

   E ELE SÓ FALA DO QUE SABE. A necessidade por aplicação vem da BAIXA JÁ REGISTRADA
   numa aplicação anterior — nunca de estimativa. Sem nenhuma aplicação registrada,
   o app não tem como saber quanto se gasta por vez, e então não diz nada: um número
   inventado aqui viraria compra errada. */
function estudoAvisosEstoque(study, qid){
  var out=[];
  if(!study || estudoFinalizado(study)) return out;

  /* Próxima aplicação programada e quantas ainda faltam. */
  var proxima=null, ultima=null, faltam=0;
  try{
    var evs=studyEventsV2(study);
    evs.forEach(function(e){
      if(e.type!=='apl' || e.realizada) return;
      faltam++;
      if(!proxima || e.date<proxima) proxima=e.date;
      if(!ultima || e.date>ultima) ultima=e.date;
    });
  }catch(e){}
  if(!faltam) return out;

  /* Quanto cada lote já saiu por aplicação, segundo o que foi REGISTRADO. */
  var porLote={};
  (study.aplicacoes||[]).forEach(function(ap){
    (aplicacaoConsumos(ap)||[]).forEach(function(c){
      if(!c||!c.loteId) return;
      var r=porLote[c.loteId]||(porLote[c.loteId]={qtd:0, aplicacoes:{}, unidade:c.unidade,
                                                   codigo:c.codigo, itemId:c.itemId, nome:c.nome});
      r.qtd+=(Number(c.quantidade)||0);
      r.aplicacoes[ap.id]=1;
    });
  });

  /* Lotes vinculados aos tratamentos — inclusive os que nunca foram baixados,
     porque validade vencendo vale mesmo sem consumo nenhum. */
  var vinculados={};
  (study.tratamentos||[]).forEach(function(t){
    var refs=[];
    if(t&&t.loteRef) refs.push(t.loteRef);
    ((t&&t.componentes)||[]).forEach(function(c){ if(c&&c.loteRef) refs.push(c.loteRef); });
    refs.forEach(function(r){ if(r&&r.loteId) vinculados[r.loteId]=r; });
  });
  Object.keys(porLote).forEach(function(id){ if(!vinculados[id]) vinculados[id]={loteId:id, itemId:porLote[id].itemId}; });

  function br(d){ try{ return isoToBR(d)||d; }catch(e){ return d; } }
  function n(v){ return String(Math.round(v*1000000)/1000000).replace('.',','); }

  Object.keys(vinculados).forEach(function(loteId){
    var ref=vinculados[loteId], lote=null;
    try{ lote=itemLotePorId(ref.itemId, loteId); }catch(e){}
    if(!lote) return;
    var rot=(lote.codigo||loteId), saldo=itemLoteSaldo(lote);

    if(lote.situacao==='encerrado' || saldo<=0){
      out.push({codigo:'lote-sem-saldo', severidade:'conferir',
        texto:'O lote '+rot+' está '+(lote.situacao==='encerrado'?'encerrado':'sem saldo')+
              ', e este estudo ainda tem '+faltam+' '+_nP(faltam,'aplicação programada','aplicações programadas')+'.'});
      return;
    }

    /* Validade: o que importa não é vencer, é vencer ANTES DO USO PREVISTO — e o
       uso previsto vai até a ÚLTIMA aplicação programada, não até a próxima. Um
       lote que vence entre a segunda e a terceira aplicação inviabiliza o estudo
       do mesmo jeito, e descobrir isso na véspera da terceira não ajuda ninguém. */
    if(lote.validade && ultima){
      var venc=pD(isoToBR(lote.validade))||pD(lote.validade);
      if(venc && !isNaN(venc) && venc<ultima){
        var antesDaProxima=(proxima && venc<proxima);
        out.push({codigo:'lote-vence-antes', severidade:'conferir',
          texto:'O lote '+rot+' vence em '+br(lote.validade)+', antes da '+
                (antesDaProxima?'próxima':'última')+' aplicação programada ('+
                br(fDIso(antesDaProxima?proxima:ultima))+').'});
      }
    }

    /* Saldo × o que falta, e SÓ com base no que já foi gasto de verdade. */
    var r=porLote[loteId];
    if(!r) return;
    var nAps=Object.keys(r.aplicacoes).length;
    if(!nAps) return;
    var porAplicacao=r.qtd/nAps, precisa=porAplicacao*faltam;
    if(precisa-saldo>0.0000001){
      out.push({codigo:'saldo-nao-cobre', severidade:'conferir',
        texto:'O lote '+rot+' tem '+n(saldo)+' '+(r.unidade||lote.unidade||'')+
              ' e as '+faltam+' '+_nP(faltam,'aplicação','aplicações')+' que faltam pedem cerca de '+n(precisa)+' '+
              (r.unidade||lote.unidade||'')+' — média de '+n(porAplicacao)+' por aplicação, '+
              'medida '+(nAps===1?'na única já registrada.':'nas '+nAps+' já registradas.')});
    }
  });

  return out;
}
/* AS OBSERVAÇÕES DE CAMPO QUE CAEM DENTRO DESTE ESTUDO.
   ------------------------------------------------------------------------------
   A nota de scouting já nasce sabendo em que quadra está — o app resolve isso pela
   geometria no momento em que ela é criada. O que faltava era o caminho de volta: o
   cartão do estudo não sabia que alguém tinha registrado "mancha de ferrugem no
   canto leste" no meio do ensaio.

   E esse é justamente o contexto que falta quando uma avaliação sai fora da curva.
   O dado estava lá, a duas telas de distância, e ninguém cruzava.

   O RECORTE É QUADRA + PERÍODO DO ENSAIO, e é isso que torna a lista útil em vez de
   ruído: a quadra tem observações de anos, e só as do intervalo do estudo explicam
   alguma coisa sobre ele. Sem data de início declarada, não há período — e aí é
   melhor não listar nada do que listar a história inteira da quadra. */
function notasDoEstudo(qid, study){
  if(!qid || !study) return [];
  try{ if(typeof ensureNotas==='function') ensureNotas(); }catch(e){}
  var todas=(typeof NOTAS_CAMPO!=='undefined' && NOTAS_CAMPO)?NOTAS_CAMPO:[];
  if(!todas.length) return [];

  var ini=String(study.dataInicio||'').slice(0,10);
  if(!ini) return [];
  /* O fim é a última coisa datada do estudo — avaliação ou aplicação —, e nunca
     antes do início. Um ensaio ainda em andamento não tem fim: vale até hoje. */
  var fim=ini;
  (study.aplicacoes||[]).concat(study.avaliacoes||[]).forEach(function(e){
    var d=String((e&&e.data)||'').slice(0,10);
    if(d && d>fim) fim=d;
  });
  try{ var hoje=todayISO(); if(!estudoFinalizado(study) && hoje>fim) fim=hoje; }catch(e){}

  return todas.filter(function(n){
    if(!n || (typeof _delNotas!=='undefined' && _delNotas && _delNotas[n.id])) return false;
    if(n.quadraId!==qid) return false;
    var d=String(n.criadoEm||'').slice(0,10);
    return !!d && d>=ini && d<=fim;
  }).sort(function(a,b){ return String(b.criadoEm||'').localeCompare(String(a.criadoEm||'')); })
    .map(function(n){
      /* A página do estudo lê `foto`; a foto agora mora no aparelho. Cópia, para
         a imagem nunca voltar ao estado que sincroniza. */
      var f=(typeof _fotoNota==='function')?_fotoNota(n):null;
      if(!f || n.foto) return n;
      var c={}, k; for(k in n) c[k]=n[k]; c.foto=f; return c;
    });
}
function nextEventV2(study){
  var evs=studyEventsV2(study);
  var now=today0();
  for(var i=0;i<evs.length;i++){
    var diff=daysBetween(now,evs[i].date);
    if(diff>=-1&&!evs[i].realizada){
      return {ev:evs[i],diff:diff};
    }
  }
  return null;
}

/* A próxima AÇÃO do estudo: aplicação atrasada vem antes de qualquer data
   futura. nextEventV2 pula o que venceu há mais de um dia, e o estudo com as
   três aplicações vencidas e não registradas mandava "Abrir avaliação" de uma
   data que só chega daqui a dias. Avaliação vencida e não feita também entra,
   como na agenda. */
function nextAcaoV2(study){
  try{
    var evs=studyEventsV2(study), now=today0();
    for(var i=0;i<evs.length;i++){
      /* Mesma ordem da agenda: avaliação atrasada também vem antes da data
         futura. A página mandava para a Avaliação 2 de 30/12 com a 1 atrasada
         4 dias na agenda (testes do agente, 26/12). */
      var e=evs[i]; if((e.type!=='apl'&&e.type!=='eval')||e.realizada) continue;
      var d=daysBetween(now,e.date); if(d<-1) return {ev:e,diff:d};
      break;
    }
  }catch(err){}
  return nextEventV2(study);
}
