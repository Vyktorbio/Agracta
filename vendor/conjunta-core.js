/* ============================================================================
   ConjuntaCore — análise conjunta dos ensaios do mesmo protocolo
   ----------------------------------------------------------------------------
   O mesmo protocolo costuma ser conduzido em dois, três ou mais locais. Cada
   ensaio tem a sua ANOVA; a pergunta do patrocinador é outra: o produto
   funciona em geral, e a diferença se repete de um local para outro?

   O motor estatístico já sabe responder (bioengine/mistos.py: modelo misto com
   local, bloco dentro do local e tratamento × local aleatórios, teste da
   interação e leitura local a local). Faltava juntar os ensaios numa tabela
   só, do jeito certo. É isto que este motor faz. Ele NÃO toca o DOM, NÃO
   grava nada e NÃO calcula estatística: monta e confere a tabela.

   QUATRO REGRAS
   1. SÓ JUNTA O QUE É O MESMO ENSAIO. Mesmos tratamentos (número, produto e
      dose) e blocos ao acaso nos dois lados. Tratamento T3 com outro produto
      é outro protocolo, e somar os dois daria uma média que não existe.
   2. UMA AVALIAÇÃO POR LOCAL, ESCOLHIDA À VISTA. As datas nunca coincidem
      entre locais; o alinhamento é pelo momento (DAA, HAT ou DAT declarado).
      O padrão sugerido é o mesmo momento do ensaio aberto; quem decide vê a
      data e o DAA de cada local antes de mandar.
   3. O DADO É O DA PARCELA. Vai o valor de cada parcela, não a média do
      local: o modelo precisa dos blocos para separar erro de interação.
   4. RECUSA COM MOTIVO. Contagem (o modelo misto é gaussiano), um local só,
      tratamento com menos de dois blocos num local: diz o quê e onde.
   ========================================================================== */
(function(raiz){
  'use strict';
  var VERSION='1';
  var CABECALHO=['Local','Quadra','Cultura','Estudo','Data_avaliacao','Tipo','BBCH','Tratamento','Repeticao','Produto','Variavel','Valor'];

  function lista(x){ return Array.isArray(x)?x:[]; }
  function txt(v){ return String(v==null?'':v); }
  function normal(s){
    s=txt(s);
    if(s.normalize) s=s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    return s.toLowerCase().replace(/\s+/g,' ').trim();
  }
  /* Dose "1,5 L/ha" e "1.5 l/ha" são a mesma dose. */
  function normalDose(s){ return normal(s).replace(/(\d),(\d)/g,'$1.$2').replace(/\s*\/\s*/g,'/'); }
  function num(v){
    if(typeof v==='number') return isFinite(v)?v:NaN;
    var t=txt(v).trim().replace(',','.');
    if(t==='') return NaN;
    return /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t)?parseFloat(t):NaN;
  }
  function desenhoDe(st){ var d=txt(st&&st.desenho).toLowerCase(); return d||'dbc'; }
  function repsDe(st){ return Math.max(1,parseInt(st&&st.numRepeticoes)||1); }
  function tratsDe(st){ return lista(st&&st.tratamentos).filter(function(t){ return t&&t.id; }); }
  function codigoDe(st){ return txt(st&&(st.codigo||st.nome||st.id)); }

  function isoDe(d){
    d=txt(d).trim();
    if(/^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0,10);
    var m=/^(\d{2})\/(\d{2})\/(\d{4})/.exec(d);
    return m?(m[3]+'-'+m[2]+'-'+m[1]):'';
  }
  function br(iso){ iso=isoDe(iso); return iso?(iso.slice(8,10)+'/'+iso.slice(5,7)+'/'+iso.slice(0,4)):''; }
  function dias(a,b){
    var x=Date.parse(isoDe(a)+'T00:00:00Z'), y=Date.parse(isoDe(b)+'T00:00:00Z');
    return (isFinite(x)&&isFinite(y))?Math.round((y-x)/864e5):null;
  }
  /* DAA conta da primeira aplicação registrada — a mesma âncora do relatório
     e da aba Entre estudos. Sem aplicação, o momento fica desconhecido. */
  function primeiraAplicacao(st){
    var ds=lista(st&&st.aplicacoes).map(function(a){ return isoDe(a&&a.data); }).filter(Boolean).sort();
    return ds[0]||'';
  }
  /* Momento da avaliação: o declarado (HAT/DAT) manda; sem ele, DAA da data. */
  function momentoDe(av,st){
    var m=av&&av.momento, v=m?num(m.valor):NaN;
    if(m&&(m.unidade==='HAT'||m.unidade==='DAT')&&isFinite(v)){
      var r=(Math.round(v*100)/100).toString().replace('.',',');
      return {chave:m.unidade+':'+v, rotulo:r+' '+m.unidade, dias:m.unidade==='HAT'?v/24:v, explicito:true};
    }
    var p=primeiraAplicacao(st), d=p?dias(p,av&&av.data):null;
    if(d==null) return {chave:'', rotulo:'', dias:null, explicito:false};
    return {chave:'DAA:'+d, rotulo:d+' DAA', dias:d, explicito:false};
  }

  /* ---------- 1. o mesmo protocolo? ---------- */
  function assinatura(st){
    return tratsDe(st).map(function(t){ return {id:txt(t.id), produto:normal(t.produto), dose:normalDose(t.dose)}; });
  }
  function compativel(base,outro){
    if(desenhoDe(base)!=='dbc') return {ok:false, motivo:'só blocos ao acaso (DBC) entram na análise conjunta'};
    if(desenhoDe(outro)!=='dbc') return {ok:false, motivo:'delineamento diferente de blocos ao acaso'};
    var a=assinatura(base), b=assinatura(outro);
    if(a.length<2) return {ok:false, motivo:'o ensaio precisa de 2 ou mais tratamentos'};
    if(a.length!==b.length) return {ok:false, motivo:a.length+' tratamentos aqui e '+b.length+' lá'};
    var mb={}; b.forEach(function(t){ mb[t.id]=t; });
    for(var i=0;i<a.length;i++){
      var x=a[i], y=mb[x.id];
      if(!y) return {ok:false, motivo:'o tratamento '+x.id+' não existe lá'};
      if(x.produto!==y.produto) return {ok:false, motivo:'produto diferente no '+x.id};
      if(x.dose!==y.dose) return {ok:false, motivo:'dose diferente no '+x.id};
    }
    if(repsDe(outro)<2) return {ok:false, motivo:'o ensaio precisa de 2 ou mais blocos'};
    return {ok:true, motivo:''};
  }
  /* itens: [{qid, sid, st, local, quadra, cultura, proposta}]. Devolve os outros
     ensaios da MESMA cultura, compatíveis primeiro. Cultura vazia não exclui. */
  function candidatos(itens, base){
    var cb=normal(base.cultura), pb=normal(base.proposta);
    return lista(itens).filter(function(it){
      if(!it||!it.st) return false;
      if(it.qid===base.qid&&it.sid===base.sid) return false;
      var c=normal(it.cultura);
      return !cb||!c||c===cb;
    }).map(function(it){
      var r=compativel(base.st,it.st), p=normal(it.proposta);
      return {qid:it.qid, sid:it.sid, st:it.st, local:txt(it.local), quadra:txt(it.quadra), cultura:txt(it.cultura),
              codigo:codigoDe(it.st), ok:r.ok, motivo:r.motivo, mesmaProposta:!!(pb&&p&&p===pb)};
    }).sort(function(x,y){
      if(x.ok!==y.ok) return x.ok?-1:1;
      if(x.mesmaProposta!==y.mesmaProposta) return x.mesmaProposta?-1:1;
      return x.codigo.localeCompare(y.codigo,'pt-BR',{numeric:true});
    });
  }

  /* ---------- 2. variáveis e avaliações ---------- */
  function preenchida(v){ return txt(v).trim()!==''; }
  function notaPadrao(av,row,v){
    var n=(av&&av.notas)||{}, r=n[row.key]||{}, x=r[v];
    if((x==null||x==='')&&row.rep===1&&n[row.tratId]) x=n[row.tratId][v];
    return x==null?'':x;
  }
  function contar(st,av,v,nota){
    var n=0, f=nota||notaPadrao, R=repsDe(st);
    tratsDe(st).forEach(function(t){
      for(var r=1;r<=R;r++) if(preenchida(f(av,{key:t.id+'R'+r,tratId:t.id,rep:r},v,st))) n++;
    });
    return n;
  }
  function avaliacoesCom(st,v,nota){
    return lista(st&&st.avaliacoes).filter(function(a){ return a&&lista(a.variaveis).indexOf(v)>=0; }).map(function(a){
      var m=momentoDe(a,st);
      return {id:txt(a.id||a.data), data:isoDe(a.data), dataBR:br(a.data), momento:m, n:contar(st,a,v,nota), av:a};
    }).filter(function(x){ return x.n>0; }).sort(function(x,y){ return x.data.localeCompare(y.data); });
  }
  /* Variáveis com ao menos uma nota em TODOS os ensaios — na ordem do primeiro. */
  function variaveisComuns(sts,nota){
    var ordem=[], conta={};
    lista(sts).forEach(function(st,i){
      var vistas={};
      lista(st&&st.avaliacoes).forEach(function(a){
        lista(a&&a.variaveis).forEach(function(v){
          if(vistas[v]) return;
          if(contar(st,a,v,nota)>0){ vistas[v]=1; if(i===0) ordem.push(v); conta[v]=(conta[v]||0)+1; }
        });
      });
    });
    return ordem.filter(function(v){ return conta[v]===lista(sts).length; });
  }
  /* Avaliação sugerida num local: mesmo momento declarado; senão o DAA mais
     próximo; senão a mesma posição na lista. */
  function escolherPadrao(avs,ref,posicao){
    avs=lista(avs); if(!avs.length) return null;
    if(ref&&ref.chave){
      for(var i=0;i<avs.length;i++) if(avs[i].momento.chave===ref.chave) return avs[i];
    }
    if(ref&&ref.dias!=null){
      var melhor=null, dist=Infinity;
      avs.forEach(function(a){ if(a.momento.dias==null) return; var d=Math.abs(a.momento.dias-ref.dias); if(d<dist){ dist=d; melhor=a; } });
      if(melhor) return melhor;
    }
    var p=Math.max(0,Math.min(avs.length-1,parseInt(posicao)||0));
    return avs[p];
  }

  /* ---------- 3. o nome de cada local ---------- */
  /* O modelo trata cada ensaio como um ambiente. Dois ensaios na mesma fazenda
     ainda são dois ambientes (outra quadra, outra data): o nome ganha a quadra
     e, se ainda repetir, o código do estudo. */
  function rotulos(itens){
    var base=lista(itens).map(function(it){ return txt(it.local).trim()||txt(it.quadra).trim()||codigoDe(it.st); });
    function conta(a){ var c={}; a.forEach(function(x){ c[x]=(c[x]||0)+1; }); return c; }
    var c1=conta(base), r=base.map(function(b,i){ var it=itens[i]; return c1[b]>1&&txt(it.quadra).trim()&&b!==txt(it.quadra).trim()?(b+' · '+txt(it.quadra).trim()):b; });
    var c2=conta(r);
    return r.map(function(b,i){ return c2[b]>1?(b+' · '+codigoDe(itens[i].st)):b; });
  }

  /* ---------- 4. a tabela ---------- */
  /* sel: [{st, av, local, quadra, cultura}] — o primeiro é o ensaio aberto.
     op: {variavel, nota(av,row,v,st), tipo(av,v), rotuloMomento}. */
  function montar(sel,op){
    op=op||{}; sel=lista(sel);
    var v=txt(op.variavel), nota=op.nota||notaPadrao, tipoDe=op.tipo||function(a){ return (a&&a.tipos&&a.tipos[v])||'pct'; };
    var erros=[], avisos=[], resumo=[];
    if(!v) erros.push('Escolha a variável.');
    if(sel.length<2) erros.push('Marque pelo menos mais um local além deste ensaio.');
    sel.forEach(function(s,i){ if(!s||!s.st||!s.av) erros.push('Falta a avaliação de '+(s&&s.st?codigoDe(s.st):('local '+(i+1)))+'.'); });
    if(erros.length) return {ok:false, erros:erros, avisos:avisos, aoa:[CABECALHO.slice()], resumo:resumo};

    var base=sel[0].st;
    sel.slice(1).forEach(function(s){ var c=compativel(base,s.st); if(!c.ok) erros.push(codigoDe(s.st)+': '+c.motivo+'.'); });

    var tipos={}; sel.forEach(function(s){ tipos[tipoDe(s.av,v)]=1; });
    var tl=Object.keys(tipos);
    if(tipos.contagem) erros.push('"'+v+'" é contagem. O modelo misto da análise conjunta é para medida e porcentagem; contagem precisa de outro modelo.');
    else if(tl.length>1) erros.push('"'+v+'" foi lançada com tipos diferentes entre os locais ('+tl.join(', ')+').');

    var nomes=rotulos(sel), rotMom=txt(op.rotuloMomento)||'Avaliação conjunta';
    var aoa=[CABECALHO.slice()], trats=tratsDe(base);
    sel.forEach(function(s,i){
      var st=s.st, R=repsDe(st), porTrat={}, n=0, ruins=[];
      var produto={}; tratsDe(st).forEach(function(t){ produto[t.id]=txt(t.produto); });
      trats.forEach(function(t){
        porTrat[t.id]=0;
        for(var r=1;r<=R;r++){
          var raw=nota(s.av,{key:t.id+'R'+r,tratId:t.id,rep:r},v,st);
          if(!preenchida(raw)) continue;
          var x=num(raw);
          if(!isFinite(x)){ ruins.push(t.id+' bloco '+r); continue; }
          porTrat[t.id]++; n++;
          aoa.push([nomes[i], txt(s.quadra), txt(s.cultura), codigoDe(st), rotMom, txt(s.av.tipo), txt(s.av.bbch),
                    t.id, r, produto[t.id]||txt(t.produto), v, x]);
        }
      });
      if(ruins.length) erros.push(nomes[i]+': valor que não é número em '+ruins.slice(0,4).join(', ')+(ruins.length>4?' e mais '+(ruins.length-4):'')+'.');
      var poucos=trats.filter(function(t){ return porTrat[t.id]<2; }).map(function(t){ return t.id; });
      if(poucos.length) erros.push(nomes[i]+': '+poucos.join(', ')+(poucos.length===1?' tem':' têm')+' menos de dois blocos com nota nesta avaliação.');
      var faltam=trats.length*R-n;
      if(faltam>0&&!poucos.length) avisos.push(nomes[i]+': '+faltam+' '+(faltam===1?'parcela sem nota':'parcelas sem nota')+'; o modelo usa as que têm.');
      resumo.push({local:nomes[i], codigo:codigoDe(st), data:s.av.data?br(s.av.data):'', momento:momentoDe(s.av,st).rotulo, n:n, blocos:R});
    });

    /* Momentos muito diferentes: não recusa (é decisão de quem conhece o
       ensaio), mas diz, porque a interação passa a misturar local e época. */
    var ds=sel.map(function(s){ return momentoDe(s.av,s.st).dias; }).filter(function(d){ return d!=null; });
    if(ds.length===sel.length){
      var amp=Math.max.apply(null,ds)-Math.min.apply(null,ds);
      if(amp>3) avisos.push('As avaliações estão a até '+Math.round(amp)+' dias de distância no momento (DAA). A diferença entre locais passa a incluir a época da avaliação.');
    } else avisos.push('Algum local não tem aplicação registrada; o momento da avaliação não pôde ser conferido.');

    var tb=lista(base.tratamentos).filter(function(t){ return t&&t.testemunha; }).map(function(t){ return t.id; });
    sel.slice(1).forEach(function(s){
      var to=lista(s.st.tratamentos).filter(function(t){ return t&&t.testemunha; }).map(function(t){ return t.id; });
      if(to.join('|')!==tb.join('|')) avisos.push(codigoDe(s.st)+' marca outra testemunha; vale a deste ensaio ('+(tb.join(', ')||'nenhuma')+').');
    });
    if(sel.length===2) avisos.push('Com dois locais, a variação entre locais fica mal estimada. Use o resultado com cautela.');

    return {ok:!erros.length, erros:erros, avisos:avisos, aoa:aoa, resumo:resumo, locais:nomes,
            tipo:tl.length===1?tl[0]:'', controle:tb.length===1?tb[0]:''};
  }

  var API={VERSION:VERSION, CABECALHO:CABECALHO, normal:normal, compativel:compativel, candidatos:candidatos,
           avaliacoesCom:avaliacoesCom, variaveisComuns:variaveisComuns, escolherPadrao:escolherPadrao,
           momentoDe:momentoDe, rotulos:rotulos, montar:montar};
  if(typeof module!=='undefined'&&module.exports) module.exports=API;
  if(raiz) raiz.ConjuntaCore=API;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this));
