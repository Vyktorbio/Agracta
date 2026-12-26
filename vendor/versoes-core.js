/* ============================================================================
   VersoesCore — o histórico de versões que o servidor guarda
   ----------------------------------------------------------------------------
   Na época do Supabase, cada gravação deixava a versão anterior numa tabela
   que o cliente não conseguia reescrever (app_state_history). A migração para o
   Firebase levou o dado e deixou esse histórico para trás: o botão "Histórico
   da nuvem" passou a abrir só os backups do próprio aparelho, e os documentos
   de conformidade continuaram citando uma proteção que não existia mais.

   Este motor devolve essa proteção, do jeito que o Firestore permite sem
   Cloud Functions: toda gravação leva junto, NO MESMO LOTE, um registro por
   documento alterado com o conteúdo ANTERIOR dele. As regras do banco aceitam
   criar esse registro e recusam editar ou apagar — para qualquer pessoa,
   inclusive o administrador pelo app. O carimbo de hora é o do servidor, não o
   do aparelho, e o autor é o e-mail da sessão, conferido pela regra.

   QUATRO REGRAS

   1. GUARDA O ANTERIOR, NÃO O NOVO. O novo já está no documento vivo. Com o
      anterior de cada mudança, a cadeia inteira se reconstrói: o estado antes
      da gravação R é o estado atual com todas as gravações >= R desfeitas, da
      mais nova para a mais velha.
   2. CRIAR TAMBÉM É EVENTO. Um documento novo entra com anterior nulo. Sem
      isso, restaurar para antes dele não saberia que ele tem de sumir, e
      ninguém saberia pelo servidor quem o criou e quando.
   3. O QUE NÃO CABE É DITO, NÃO CORTADO. O Firestore recusa documento acima de
      1 MiB. Um anterior grande demais vai marcado `grande:true`, sem conteúdo,
      e a restauração lista esse documento como irrecuperável em vez de fingir
      que voltou.
   4. MOTOR PURO. Sem Firestore, sem DOM. Recebe objetos, devolve objetos, e
      por isso o teste roda no Node.
   ============================================================================ */
(function(root){
  'use strict';

  var VERSAO='1.3.0';
  /* Folga sob o limite de 1 MiB do Firestore para o envelope do registro. */
  var MAX_ANTERIOR_BYTES=900000;

  /* TRILHA OBRIGATÓRIA (bug 14, 14/12/2026). Nestas coleções — dado bruto de
     estudo — o banco só aceita criar, alterar ou apagar um documento se, no
     MESMO envio, existir o registro do histórico com o id previsível abaixo.
     A regra confere com existsAfter(), e o Firestore aceita no máximo 20
     get/exists por transação (as repetidas no mesmo documento ficam em cache
     e não contam): a raiz (antes e depois), o cadastro e a política de papéis
     já gastam 4. Cada envio leva no máximo LIMITE_TRILHA_POR_ENVIO documentos
     destas coleções (lotes() divide), com folga para o que a regra ganhar
     depois. O emulador não aplica esse limite: o teste não pegaria o estouro. */
  var COLECOES_TRILHA=['estudos','estudos_arquivo','aplicacoes','avaliacoes','lancamentos','randomizacoes'];
  var LIMITE_TRILHA_POR_ENVIO=12;
  function trilhaObrigatoria(colecao){ return COLECOES_TRILHA.indexOf(colecao)>=0; }
  /* `<rev>~<coleção>~<id>`. O id do documento já é um id válido do Firestore
     (sem barra), e nenhuma coleção tem `~` no nome: o id não é ambíguo. */
  function idRegistro(rev, colecao, docId){ return String(rev)+'~'+colecao+'~'+docId; }

  function stable(v){
    if(v===null||typeof v!=='object') return JSON.stringify(v);
    if(Array.isArray(v)) return '['+v.map(stable).join(',')+']';
    return '{'+Object.keys(v).sort().map(function(k){
      return JSON.stringify(k)+':'+stable(v[k]);
    }).join(',')+'}';
  }
  function clone(v){ return v==null?v:JSON.parse(JSON.stringify(v)); }
  function bytes(v){
    try{ return new TextEncoder().encode(JSON.stringify(v)).length; }
    catch(e){ return JSON.stringify(v).length*2; }
  }

  /* As mudanças entre o que o servidor tinha (prev) e o que vai (next), por
     coleção. Mesma comparação do firebase-sync: só entra o que mudou. */
  function mudancas(prev, next, colecoes){
    prev=prev||{}; next=next||{};
    var out=[];
    (colecoes||Object.keys(next)).forEach(function(c){
      var n=next[c]||{}, p=prev[c]||{};
      Object.keys(n).forEach(function(id){
        if(!p[id]) out.push({colecao:c, docId:id, acao:'criar', anterior:null, novo:n[id]});
        else if(stable(p[id])!==stable(n[id])) out.push({colecao:c, docId:id, acao:'alterar', anterior:p[id], novo:n[id]});
      });
      Object.keys(p).forEach(function(id){
        if(!n[id]) out.push({colecao:c, docId:id, acao:'apagar', anterior:p[id], novo:null});
      });
    });
    return out;
  }

  /* GRAVAR SÓ O QUE MUDOU ====================================================
     Um estudo carrega a estatística congelada e as finalizações anteriores
     (com rubricas desenhadas antigas): passa de 400 KB. Lançar UMA nota põe
     uma linha na trilha do estudo, e regravar o documento inteiro — mais a
     cópia inteira dele no histórico — mandava ~1 MB por salvamento. No 4G do
     campo isso passava do prazo de envio e o aparelho ficava em "alterações
     aguardando envio" para sempre.

     `campos` devolve os caminhos que mudaram entre o que o servidor tem e o
     que vai. Desce em mapas que existem dos dois lados (até `prof` níveis);
     o resto é folha. Cada item: {caminho, ausente (sai do documento), valor,
     anterior, anteriorAusente}. Nome de campo vazio ou reservado ('__') não é
     caminho válido no Firestore: aí o pai inteiro vira a folha.

     LISTA QUE SÓ CRESCE (601). A trilha do estudo é uma lista, e lista era
     folha: cada linha nova regravava a trilha inteira e punha a trilha inteira
     anterior no histórico. Na nuvem a lista é um mapa numerado
     (firestoreEncode), então o caminho desce até o item: sobe a linha nova, e o
     histórico guarda só que ela não existia. Quando muda metade da lista ou
     mais (reordenação), ela volta a ir inteira. */
  function listaNuvem(v){ return !!v && typeof v==='object' && !Array.isArray(v) && v._agractaArray===true && !!v._agractaItems && typeof v._agractaItems==='object'; }
  function camposLista(p, n, caminho){
    var ip=p._agractaItems, it=n._agractaItems, ks={}, out=[];
    Object.keys(ip).forEach(function(k){ ks[k]=1; });
    Object.keys(it).forEach(function(k){ ks[k]=1; });
    var todos=Object.keys(ks);
    if(!todos.every(nomeOk)) return null;
    todos.forEach(function(k){
      var temP=Object.prototype.hasOwnProperty.call(ip,k), temN=Object.prototype.hasOwnProperty.call(it,k);
      if(temP && temN && stable(ip[k])===stable(it[k])) return;
      out.push({caminho:caminho.concat(['_agractaItems',k]), ausente:!temN, valor:temN?it[k]:null,
                anterior:temP?ip[k]:null, anteriorAusente:!temP});
    });
    if(out.length*2>=todos.length) return null;
    if(p._agractaLength!==n._agractaLength)
      out.push({caminho:caminho.concat(['_agractaLength']), ausente:false, valor:n._agractaLength,
                anterior:p._agractaLength, anteriorAusente:false});
    return out;
  }
  function mapa(v){ return v!==null && typeof v==='object' && !Array.isArray(v) && v._agractaArray!==true; }
  function nomeOk(k){ return k!=='' && k.indexOf('__')!==0; }
  function campos(prev, next, prof){
    prof=prof==null?3:prof;
    var out=[];
    (function anda(p, n, caminho, nivel){
      var ks={};
      Object.keys(p).forEach(function(k){ ks[k]=1; });
      Object.keys(n).forEach(function(k){ ks[k]=1; });
      Object.keys(ks).sort().forEach(function(k){
        var temP=Object.prototype.hasOwnProperty.call(p,k), temN=Object.prototype.hasOwnProperty.call(n,k);
        var c=caminho.concat([k]);
        if(temP && temN && stable(p[k])===stable(n[k])) return;
        if(temP && temN && nivel<prof && mapa(p[k]) && mapa(n[k]) &&
           Object.keys(p[k]).concat(Object.keys(n[k])).every(nomeOk)){
          anda(p[k], n[k], c, nivel+1); return;
        }
        if(temP && temN && listaNuvem(p[k]) && listaNuvem(n[k])){
          var itens=camposLista(p[k], n[k], c);
          if(itens){ out.push.apply(out, itens); return; }
        }
        out.push({caminho:c, ausente:!temN, valor:temN?n[k]:null,
                  anterior:temP?p[k]:null, anteriorAusente:!temP});
      });
    })(prev||{}, next||{}, [], 1);
    return out;
  }
  /* O documento depois de aplicar os campos — o que o Firestore faz num update. */
  function aplicarCampos(doc, lista, usarAnterior){
    var out=clone(doc)||{};
    (lista||[]).forEach(function(x){
      var cam=x.caminho, o=out;
      for(var i=0;i<cam.length-1;i++){ if(!mapa(o[cam[i]]) && !listaNuvem(o[cam[i]])) o[cam[i]]={}; o=o[cam[i]]; }
      var k=cam[cam.length-1];
      var some=usarAnterior?x.anteriorAusente:x.ausente;
      if(some) delete o[k]; else o[k]=clone(usarAnterior?x.anterior:x.valor);
    });
    return out;
  }

  /* O registro que vai para `historico`. `em` e `por` quem preenche é o
     chamador: o carimbo é o serverTimestamp, que só existe no SDK.
     Mudança gravada por campos (`m.campos`) guarda só o ANTERIOR desses campos:
     anterior = {_parcial:true, campos:[{c:'["data","audit"]', v:...} | {c, ausente:true}]}.
     Cabe nas chaves que a regra do banco aceita (vai dentro de `anterior`), e o
     caminho vai como texto JSON porque o Firestore não aceita lista dentro de lista. */
  function registro(m, rev, maxBytes){
    var lim=(maxBytes==null?MAX_ANTERIOR_BYTES:maxBytes);
    var r={rev:rev, colecao:m.colecao, docId:m.docId, acao:m.acao, anterior:null};
    var ant=m.anterior;
    if(m.campos && m.acao==='alterar'){
      ant={_parcial:true, campos:m.campos.map(function(x){
        return x.anteriorAusente?{c:JSON.stringify(x.caminho), ausente:true}:{c:JSON.stringify(x.caminho), v:x.anterior};
      })};
    }
    if(ant!=null){
      if(bytes(ant)>lim) r.grande=true;
      else r.anterior=clone(ant);
    }
    return r;
  }
  function desfazParcial(doc, ant){
    return aplicarCampos(doc, (ant.campos||[]).map(function(x){
      return {caminho:JSON.parse(x.c), anteriorAusente:!!x.ausente, anterior:x.v};
    }), true);
  }

  /* Divide em lotes que o Firestore aceita: até 500 escritas, um pedido de
     tamanho razoável e até LIMITE_TRILHA_POR_ENVIO pares marcados
     `par.trilha=true` (documento de coleção com trilha obrigatória). Cada mudança anda COLADA ao seu registro de histórico —
     um lote que gravasse o dado e deixasse o histórico para o próximo abriria
     uma janela em que a alteração existe e o anterior dela não. */
  function lotes(pares, maxOps, maxBytes, maxTrilha){
    maxOps=maxOps||450; maxBytes=maxBytes||8000000; maxTrilha=maxTrilha||LIMITE_TRILHA_POR_ENVIO;
    var out=[], atual=[], ops=0, tam=0, trilha=0;
    (pares||[]).forEach(function(p){
      var n=p.length, b=0, t=p.trilha===true?1:0;
      p.forEach(function(o){ b+=o.bytes!=null?o.bytes:bytes(o.data||null); });
      if(atual.length && (ops+n>maxOps || tam+b>maxBytes || trilha+t>maxTrilha)){ out.push(atual); atual=[]; ops=0; tam=0; trilha=0; }
      p.forEach(function(o){ atual.push(o); });
      ops+=n; tam+=b; trilha+=t;
    });
    if(atual.length) out.push(atual);
    return out;
  }

  /* Lista plana de registros → uma linha por gravação, da mais nova para a
     mais velha. É o que a tela mostra. */
  function porGravacao(lista){
    var g={};
    (lista||[]).forEach(function(r){
      if(!r || r.rev==null) return;
      var x=g[r.rev]||(g[r.rev]={rev:r.rev, em:null, por:'', porNome:'', total:0, colecoes:{}, grandes:0});
      x.total++;
      x.colecoes[r.colecao]=(x.colecoes[r.colecao]||0)+1;
      if(r.grande) x.grandes++;
      var t=emMs(r.em);
      if(t!=null && (x.em==null || t>x.em)) x.em=t;
      if(r.por && !x.por) x.por=r.por;
      if(r.porNome && !x.porNome) x.porNome=r.porNome;
    });
    return Object.keys(g).map(function(k){ return g[k]; })
      .sort(function(a,b){ return b.rev-a.rev; });
  }
  function emMs(v){
    if(v==null) return null;
    if(typeof v==='number') return v;
    if(typeof v.toMillis==='function') return v.toMillis();
    if(typeof v.seconds==='number') return v.seconds*1000+Math.round((v.nanoseconds||0)/1e6);
    var t=Date.parse(v); return isNaN(t)?null:t;
  }

  /* O estado ANTES da gravação `rev`: o atual com toda gravação >= rev
     desfeita, da mais nova para a mais velha. Devolve também o que não pôde
     voltar, com nome — restauração parcial calada seria pior que nenhuma. */
  function estadoAntesDe(flat, lista, rev){
    var out=clone(flat)||{}, irrecuperaveis=[];
    var alvo=(lista||[]).filter(function(r){ return r && r.rev>=rev; })
      .sort(function(a,b){ return b.rev-a.rev; });
    alvo.forEach(function(r){
      var c=out[r.colecao]||(out[r.colecao]={});
      if(r.acao==='criar'){ delete c[r.docId]; return; }
      if(r.grande || r.anterior==null || (r.anterior._parcial===true && !c[r.docId])){
        irrecuperaveis.push({colecao:r.colecao, docId:r.docId, rev:r.rev});
        return;
      }
      c[r.docId]=r.anterior._parcial===true?desfazParcial(c[r.docId], r.anterior):clone(r.anterior);
    });
    return {flat:out, irrecuperaveis:irrecuperaveis, desfeitos:alvo.length};
  }

  /* Resumo legível de uma gravação: "2 estudos · 5 avaliações". */
  var NOMES={locais:['local','locais'], quadras:['quadra','quadras'], estudos:['estudo','estudos'], estudos_arquivo:['finalização arquivada','finalizações arquivadas'],
    aplicacoes:['aplicação','aplicações'], avaliacoes:['avaliação','avaliações'],
    lancamentos:['lançamento','lançamentos'], notas_campo:['nota de campo','notas de campo'],
    randomizacoes:['sorteio','sorteios'], itens:['item','itens'], config:['configuração','configurações'],
    media:['parte de foto','partes de foto']};
  function resumo(g){
    return Object.keys(g.colecoes||{}).sort().map(function(c){
      var n=g.colecoes[c], nm=NOMES[c]||[c,c];
      return n+' '+(n===1?nm[0]:nm[1]);
    }).join(' · ');
  }

  var API={VERSAO:VERSAO, MAX_ANTERIOR_BYTES:MAX_ANTERIOR_BYTES, stable:stable,
    COLECOES_TRILHA:COLECOES_TRILHA, LIMITE_TRILHA_POR_ENVIO:LIMITE_TRILHA_POR_ENVIO,
    trilhaObrigatoria:trilhaObrigatoria, idRegistro:idRegistro,
    mudancas:mudancas, campos:campos, aplicarCampos:aplicarCampos, registro:registro, lotes:lotes, porGravacao:porGravacao,
    estadoAntesDe:estadoAntesDe, resumo:resumo, emMs:emMs, bytes:bytes};
  root.VersoesCore=API;
  if(typeof module!=='undefined' && module.exports) module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
