/* Progresso operacional: consulta pura, sem criar notas, datas ou randomização. */
(function(root){
'use strict';
function lista(a){return Array.isArray(a)?a:[];}
function numero(v){
  if(v==null||typeof v==='boolean'||typeof v==='object'||String(v).trim()==='')return null;
  var n=Number(String(v).trim().replace(',','.'));return isFinite(n)?n:null;
}
function valor(m,row,v){
  m=m||{};var x=(m[row.key]||{})[v];
  if((x==null||x==='')&&row.rep===1)x=(m[row.tratId]||{})[v];
  return x;
}
function linhas(st){
  var out=[],reps=Math.max(1,parseInt(st.numRepeticoes,10)||1);
  lista(st.tratamentos).forEach(function(t){if(t)for(var r=1;r<=reps;r++)out.push({key:String(t.id)+'R'+r,tratId:t.id,rep:r});});
  return out;
}
/* A mesma herança da grade, sem escrever campos na avaliação consultada. */
function esquema(st,av){
  av=av||{};if(lista(av.variaveis).length||av.protocoloIgnorar)return av;
  if(!av.protocoloIgnorar && st.avaliacaoProtocolo && typeof ProtocoloAvaliacaoCore!=='undefined')return Object.assign({},av,ProtocoloAvaliacaoCore.snapshot(st.avaliacaoProtocolo,av));
  var avs=lista(st.avaliacoes),idx=avs.indexOf(av);
  var prev=avs.map(function(a,i){return {a:a,i:i};}).filter(function(x){
    return x.a&&x.a!==av&&lista(x.a.variaveis).length&&(x.i<idx||String(x.a.data||'')<=String(av.data||''));
  }).sort(function(x,y){return String(x.a.data||'').localeCompare(String(y.a.data||''))||x.i-y.i;});
  if(!prev.length)return av;
  var fonte=prev[prev.length-1].a;
  return Object.assign({},av,{variaveis:fonte.variaveis,tipos:fonte.tipos,varcfg:fonte.varcfg});
}
function naoAplicavel(av,row,v){
  var c=(av&&av.varcfg||{})[v]||{};
  return c.naoAvaliar===true||(c.naTratamentos||[]).indexOf(row.tratId)>=0;
}
/* PARCELA PERDIDA (uso em campo, 12/2026): trator, gado, falha de estande,
   alagamento. A partir da data declarada a parcela sai da conta — não fica
   "pendente" para sempre nem trava a assinatura; na análise ela é dado
   ausente. Antes da data, as leituras dela continuam valendo. Desfazer grava
   desfeitaEm (a trilha guarda as duas coisas). */
function perdida(st,row,av){
  var L=lista(st&&st.parcelasPerdidas),key=String(row&&row.key!=null?row.key:row),d=String((av&&av.data)||'');
  for(var i=0;i<L.length;i++){var p=L[i];
    if(p&&String(p.key)===key&&!p.desfeitaEm&&(!p.desde||!d||String(p.desde)<=d)&&(!p.ate||!d||d<String(p.ate)))return p;}
  return null;
}
/* LEITURA DUPLA É PARA ESTIMATIVA. Medida (produtividade, altura, massa:
   variável do tipo número) sai de balança ou régua e é lida uma vez; exigir o
   2º avaliador nela deixava a avaliação pendente para sempre (rodada de 21/12).
   varcfg.leituraUnica marca qualquer outra variável do mesmo jeito. */
function duplaVale(av,v){
  if(!av||!av.duplaLeitura)return false;
  var c=(av.varcfg||{})[v]||{};
  if(c.leituraUnica===true)return false;
  return (av.tipos||{})[v]!=='numero';
}
function celulaSimples(notas,bruto,cfg,tipo,row,v){
  var nota=numero(valor(notas,row,v)),sub=Math.max(1,Math.round(numero(cfg.sub)||1));
  // Registros antigos só têm a nota derivada: continuam legíveis e contáveis.
  if(!bruto||typeof bruto!=='object')return {iniciada:nota!==null,completa:nota!==null};
  /* A leitura de campo completa não basta: a célula só está completa com o
     RESULTADO (a nota derivada) gravado. Sub-amostras cheias com o resultado
     vazio contavam como completas, e a avaliação saía concluída e assinável
     com a coluna vazia na análise (pústulas/cm² do DEMO-COMPLETO-01, 21/12). */
  if(tipo==='razao'){
    var n=numero(bruto.n),N=numero(bruto.N);
    // N pode vir pré-preenchido: sozinho não representa uma leitura feita.
    return {iniciada:n!==null,completa:n!==null&&N!==null&&n>=0&&N>0&&n<=N&&nota!==null};
  }
  if(tipo==='escala'||sub>1){
    var xs=lista(bruto.sub).slice(0,sub),cheias=xs.filter(function(x){return numero(x)!==null;}).length;
    return {iniciada:cheias>0,completa:cheias===sub&&nota!==null};
  }
  return {iniciada:nota!==null,completa:nota!==null};
}
function celula(av,row,v,somenteLeitor){
  if(naoAplicavel(av,row,v))return {iniciada:false,completa:true,na:true};
  var cfg=(av.varcfg||{})[v]||{},tipo=(av.tipos||{})[v];
  if(duplaVale(av,v)&&!somenteLeitor){
    var leitores=av.avaliadores||{},ini=0,comp=0;
    ['A','B'].forEach(function(k){
      var lk=leitores[k]||{},bl=valor(lk.bruto,row,v),ba=valor(av.bruto,row,v);
      var brk=(bl&&typeof bl==='object')?bl:((ba&&typeof ba==='object')?ba:null);
      var ck=celulaSimples(lk.notas,brk,cfg,tipo,row,v);
      if(ck.iniciada)ini++;
      if(ck.completa)comp++;
    });
    return {iniciada:ini>0,completa:comp===2};
  }
  return celulaSimples(av.notas,valor(av.bruto,row,v),cfg,tipo,row,v);
}
/* Variável que não se avalia nesta parcela (não prevista na data ou no
   tratamento) não entra na conta: o relatório dizia "60 de 60" com 40 valores
   lançados (testadores 26/12, D3). */
function parcela(av,row,vars,somenteLeitor){
  var total=0,filled=0,started=0,na=0;
  lista(vars).forEach(function(v){var c=celula(av||{},row,v,somenteLeitor);if(c.na){na++;return;}total++;if(c.completa)filled++;if(c.iniciada)started++;});
  return {total:total,filled:filled,started:started,pending:total-filled,na:na,
    state:(total||na)&&filled===total?'done':started?'partial':'empty'};
}
function avaliacao(st,av){
  var src=esquema(st,av),total=0,filled=0,started=0,na=0,counts={done:0,partial:0,empty:0,perdidas:0};
  linhas(st).forEach(function(r){if(perdida(st,r,av)){counts.perdidas++;return;}var p=parcela(src,r,src.variaveis);total+=p.total;filled+=p.filled;started+=p.started;na+=p.na;counts[p.state]++;});
  var complete=(total>0||na>0)&&filled===total;
  return {total:total,filled:filled,started:started,pending:total-filled,complete:complete,naoPrevistas:na,
    pct:total?Math.floor(filled/total*100):0,state:complete?'done':started?'partial':'empty',parcelas:counts};
}
function estudo(st){
  var out={total:0,filled:0,started:0,pending:0,concluidas:0,parciais:0,vazias:0,avaliacoes:0,semGrade:0};
  lista(st.avaliacoes).forEach(function(av){if(!av)return;var p=avaliacao(st,av);out.avaliacoes++;
    out.total+=p.total;out.filled+=p.filled;out.started+=p.started;out.pending+=p.pending;
    if(!p.total)out.semGrade++;if(p.complete)out.concluidas++;else if(p.started)out.parciais++;else out.vazias++;
  });
  out.complete=out.avaliacoes>0&&out.concluidas===out.avaliacoes;
  out.pct=out.total?Math.floor(out.filled/out.total*100):0;
  if(!out.complete&&out.pct===100)out.pct=99;
  return out;
}
/* ===== NÃO DIMINUI: a leitura de hoje abaixo da avaliação anterior =========
   Pedido de quem usa: "dei 30% de severidade e no dia seguinte coloco 29%", "morreram
   30 insetos hoje e amanhã coloco que tem 25". Numa variável que ACUMULA — morto não
   volta a viver, lesão não some da folha —, leitura menor que a anterior na mesma
   parcela é, quase sempre, digitação na parcela errada ou no campo errado.
   APONTA E DEIXA GRAVAR: há explicação legítima (folha com lesão que caiu, inseto
   morto levado por formiga, estimativa visual que oscila um ponto), e quem está no
   campo é quem sabe. Nada aqui altera a nota. */
/* Pelo NOME, quando ninguém disse nada: morte, doença, dano, germinação. Fica de
   fora o que pode cair de verdade — população viva, fitotoxicidade que regride,
   paralisia que passa, eficácia que perde residual. */
var ACUMULA_RE=/mort|[óo]bit|sever|incid|doen[çc]|desfolh|necros|les[ãaõo]|dano|acumul|germin|emerg|infec|ferrug|manch|o[íi]dio|m[íi]ldio|podrid/i;
function acumulaPorNome(v){return ACUMULA_RE.test(String(v==null?'':v));}
/* A escolha explícita da avaliação vence; senão vale a da avaliação anterior mais
   recente que tenha uma — quem ligou ou desligou o aviso não precisa repetir a cada
   data, nem quando o protocolo refaz a configuração —; senão, o nome. */
function acumula(st,av,v){
  var c=((av&&av.varcfg)||{})[v]||{};
  if(c.acumula===true||c.acumula===false)return c.acumula;
  var d=String((av&&av.data)||''),achou=null;
  lista(st&&st.avaliacoes).forEach(function(a,i){
    if(!a||a===av||(av&&av.id&&a.id===av.id))return;
    var ca=(a.varcfg||{})[v]||{};
    if(ca.acumula!==true&&ca.acumula!==false)return;
    var da=String(a.data||'');
    if(d&&da>d)return;
    if(!achou||da>achou.d||(da===achou.d&&i>achou.i))achou={d:da,i:i,x:ca.acumula};
  });
  return achou?achou.x:acumulaPorNome(v);
}
/* A leitura ANTERIOR da mesma parcela e variável: a avaliação mais recente antes
   desta que tem número para ela (a que pulou a parcela não conta; a de antes dela,
   sim). "Antes" é pela data; no mesmo dia, pela ordem em que foram lançadas.
   `ref` = {id, data} da avaliação aberta, que pode ainda nem estar na lista. */
function anterior(st,ref,row,v){
  var avs=lista(st&&st.avaliacoes),d=String((ref&&ref.data)||''),id=ref&&ref.id,idx=-1,melhor=null;
  if(!d||!row)return null;
  avs.forEach(function(a,i){if(a&&id&&a.id===id)idx=i;});
  avs.forEach(function(a,i){
    if(!a||!a.data||(id&&a.id===id))return;
    var da=String(a.data);
    if(da>d||(da===d&&idx>=0&&i>idx))return;
    if(lista(a.variaveis).indexOf(v)<0||naoAplicavel(a,row,v)||emCegamento(st,a))return;
    var n=numero(valor(a.notas,row,v));
    if(n===null)return;
    if(!melhor||da>melhor.data||(da===melhor.data&&i>melhor.i))melhor={data:da,n:n,avId:a.id,i:i};
  });
  return melhor?{data:melhor.data,n:melhor.n,avId:melhor.avId}:null;
}
/* Uma célula: o valor de agora é MENOR que a leitura anterior, numa variável que não
   diminui? null quando não há o que comparar (sem número, sem anterior, ou variável
   que pode cair). */
function queda(st,ref,av,row,v,agora){
  if(!acumula(st,av,v))return null;
  var n=numero(agora);if(n===null)return null;
  var a=anterior(st,ref,row,v);if(!a)return null;
  return n<a.n-1e-9?{antes:a.n,agora:n,data:a.data,avId:a.avId}:null;
}
/* Todas as quedas de uma avaliação — a caixa de triagem e o dossiê contam por aqui. */
function quedas(st,av,ref){
  if(emCegamento(st,av))return [];
  var out=[];av=av||{};ref=ref||{id:av.id,data:av.data};
  linhas(st||{}).forEach(function(row){
    if(perdida(st,row,ref.data?ref:av))return;
    lista(av.variaveis).forEach(function(v){
      if(naoAplicavel(av,row,v))return;
      var q=queda(st,ref,av,row,v,valor(av.notas,row,v));
      if(q)out.push({row:row.key,tratId:row.tratId,rep:row.rep,v:v,antes:q.antes,agora:q.agora,
        data:q.data,avId:q.avId,dataAgora:String(ref.data||'')});
    });
  });
  return out;
}
/* QUAIS CAMPOS FALTAM, E POR QUÊ. "Parcial · 8 campos pendentes" não dizia
   quais eram: quem preenchia com zero a célula que via vazia continuava com
   os mesmos 8, porque o que faltava estava em outra variável, no N da razão,
   numa sub-amostra ou na leitura do 2º avaliador. Mesma regra de `celula` —
   a lista e a contagem nunca discordam. */
function motivo(av,row,v){
  var cfg=(av.varcfg||{})[v]||{},tipo=(av.tipos||{})[v],bruto=valor(av.bruto,row,v);
  var sub=Math.max(1,Math.round(numero(cfg.sub)||1));
  if(duplaVale(av,v)){
    var leitores=av.avaliadores||{},faltam=[];
    ['A','B'].forEach(function(k){
      var lk=leitores[k]||{},bl=valor(lk.bruto,row,v),ba=valor(av.bruto,row,v);
      var brk=(bl&&typeof bl==='object')?bl:((ba&&typeof ba==='object')?ba:null);
      if(!celulaSimples(lk.notas,brk,cfg,tipo,row,v).completa)faltam.push(k);
    });
    if(faltam.length)return 'falta a leitura completa do avaliador '+faltam.join(' e ')+' (dupla leitura)';
  }
  if(bruto&&typeof bruto==='object'){
    if(tipo==='razao'){
      var n=numero(bruto.n),N=numero(bruto.N);
      if(n===null&&N===null)return 'vazio (n e N)';
      if(n===null)return 'falta o n (afetados)';
      if(N===null||!(N>0))return 'falta o N (avaliados)';
      if(n>N)return 'n maior que N';
      if(numero(valor(av.notas,row,v))===null)return 'leitura feita, resultado não calculado: abra e salve a avaliação';
      return 'n/N inválido';
    }
    if(tipo==='escala'||sub>1){
      var xs=lista(bruto.sub).slice(0,sub),cheias=xs.filter(function(x){return numero(x)!==null;}).length;
      if(cheias===sub&&numero(valor(av.notas,row,v))===null)return 'leitura feita, resultado não calculado: abra e salve a avaliação';
      return sub>1?('sub-amostras: '+cheias+' de '+sub+' preenchidas'):'vazio';
    }
  }
  if(tipo==='razao')return 'vazio (n e N)';
  return 'vazio';
}
function pendentes(st,av){
  var src=esquema(st,av||{}),out=[];
  linhas(st).forEach(function(r){if(perdida(st,r,av))return;lista(src.variaveis).forEach(function(v){
    if(!celula(src,r,v).completa)out.push({key:r.key,tratId:r.tratId,rep:r.rep,variavel:v,motivo:motivo(src,r,v)});
  });});
  return out;
}
/* A consolidação preserva uma leitura isolada. Não a expor, nem por
   diferença entre agregados, enquanto houver pares obrigatórios em aberto.
   Conferir a avaliação inteira antes de aplicar filtros de consulta. */
function emCegamento(st,av){
  if(!av || !av.duplaLeitura)return false;
  var src=esquema(st,av), vars=lista(src.variaveis).filter(function(v){return duplaVale(src,v);});
  return linhas(st).some(function(row){
    return !perdida(st,row,src) && vars.some(function(v){return !celula(src,row,v).completa;});
  });
}
var api={emCegamento:emCegamento,naoAplicavel:naoAplicavel,duplaVale:duplaVale,perdida:perdida,pendentes:pendentes,numero:numero,valor:valor,linhas:linhas,esquema:esquema,parcela:parcela,avaliacao:avaliacao,estudo:estudo,
  acumula:acumula,acumulaPorNome:acumulaPorNome,anterior:anterior,queda:queda,quedas:quedas};
if(typeof module==='object'&&module.exports)module.exports=api;
root.AvaliacaoCore=api;
})(typeof self!=='undefined'?self:this);
