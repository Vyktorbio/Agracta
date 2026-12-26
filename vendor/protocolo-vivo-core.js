/* ============================================================================
   ProtocoloVivoCore — aprovação, emendas e desvios do protocolo (roadmap §6)
   ----------------------------------------------------------------------------
   Até aqui o protocolo era só o estudo sendo editado. Mudar o número de
   repetições depois de começar o ensaio gravava uma linha na trilha e pronto:
   não havia uma VERSÃO aprovada contra a qual a mudança fosse medida, nem a
   diferença entre as duas coisas que a BPL separa com cuidado:

     EMENDA   — mudança PLANEJADA no protocolo, antes de ser executada.
                O protocolo passa a dizer outra coisa, e ganha nova versão.
     DESVIO   — o que foi EXECUTADO saiu do protocolo sem que ele mudasse.
                O protocolo continua igual; o ensaio registra que não o seguiu.

   QUATRO REGRAS

   1. SEM APROVAÇÃO, NADA MUDA. Estudo em rascunho edita como sempre editou.
      Aprovar é um ato explícito, com senha e rubrica, e só dali em diante o
      protocolo passa a ter versão.
   2. APROVADO NÃO SE EDITA EM SILÊNCIO. Mudar um campo do protocolo aprovado
      vira emenda: o que era, o que ficou, quem, quando e POR QUÊ. Sem motivo
      não há emenda — e sem emenda não há alteração.
   3. O RETRATO É DO PROTOCOLO, NÃO DA EXECUÇÃO. Volume morto, frascos e o
      preparo do dia mudam a cada aplicação e não são emenda. Entram só os
      campos que um diretor de estudo assinaria.
   4. MOTOR PURO. Sem DOM, sem armazenamento: recebe o estudo, devolve
      objetos. O app grava; o teste roda no Node.
   ============================================================================ */
(function(root){
  'use strict';
  var VERSAO='1.0.0';

  var CAMPOS=[
    ['tipoEstudo','Tipo de estudo'], ['cultura','Cultura'], ['variedade','Variedade'],
    ['alvo','Alvo'], ['alvoSci','Alvo (nome científico)'],
    ['dataInicio','Início'], ['numAplicacoes','Nº de aplicações'],
    ['intervaloDias','Intervalo entre aplicações (dias)'], ['numRepeticoes','Repetições'],
    ['desenho','Desenho'], ['randomizado','Randomização'],
    ['metodoAplicacao','Método de aplicação'], ['metodoPorTratamento','Método por tratamento'],
    ['doseModo','Definição da dose'], ['doseUnidade','Unidade da dose'],
    ['volumeCalda','Volume de calda'], ['tamanhoParcela','Tamanho da parcela'],
    /* Teste de médias, covariável e fatores da subdividida mudam a análise: com o
       protocolo aprovado, mudar viram emenda (testes de estatística 26/12, item 10). */
    ['estatisticaPlanejada','Análise planejada'], ['fatoresSub','Fatores da subdividida'],
    ['janela','Janela de aplicação declarada'],
    ['avalInicio','Início das avaliações'], ['avalIntervalo','Intervalo das avaliações'],
    ['avalNum','Nº de avaliações'], ['avalMomentos','Momentos de avaliação'],
    ['avalUnidade','Unidade dos momentos'],
    ['tratamentos','Tratamentos'], ['avaliacaoProtocolo','Regras de avaliação']
  ];
  var ROTULO={}; CAMPOS.forEach(function(c){ ROTULO[c[0]]=c[1]; });

  function stable(v){
    if(v===null||typeof v!=='object') return JSON.stringify(v===undefined?null:v);
    if(Array.isArray(v)) return '['+v.map(stable).join(',')+']';
    return '{'+Object.keys(v).sort().filter(function(k){ return v[k]!==undefined; })
      .map(function(k){ return JSON.stringify(k)+':'+stable(v[k]); }).join(',')+'}';
  }
  function clone(v){ return v==null?v:JSON.parse(JSON.stringify(v)); }
  /* Campo técnico (_ts, _ui…) não é protocolo: mudar o carimbo não é emenda. */
  function semTecnico(o){
    if(o===null||typeof o!=='object') return o;
    if(Array.isArray(o)) return o.map(semTecnico);
    var r={}; Object.keys(o).forEach(function(k){ if(k.charAt(0)!=='_') r[k]=semTecnico(o[k]); });
    return r;
  }
  /* Campo vazio do tratamento é o mesmo que campo ausente. O editor do estudo
     grava "" em todo campo do formulário que a pessoa não preencheu (e false na
     caixa desmarcada); um estudo criado pelo agente não tem esses campos. Abrir
     e salvar o editor virava "Tratamento T1 alterado" em todos, sem diferença
     nenhuma (VAL-2026-01, rodada de confirmação de 23/12). */
  function semVazio(o){
    if(o===null||typeof o!=='object'||Array.isArray(o)) return o;
    var r={}; Object.keys(o).forEach(function(k){ var x=o[k];
      if(x&&typeof x==='object'&&!Array.isArray(x)) x=semVazio(x);
      if(x===''||x===null||x===undefined||x===false) return;
      if(typeof x==='object' && (Array.isArray(x)?!x.length:!Object.keys(x).length)) return;
      r[k]=x; });
    return r;
  }
  function vazio(v){ return v==null || v==='' || (typeof v==='object' && !Array.isArray(v) && !Object.keys(v).length); }

  function retrato(s){
    s=s||{}; var r={};
    CAMPOS.forEach(function(c){
      var v=s[c[0]];
      /* Volume de calda mora em protocolo.*: texto da planilha e, quando o
         texto tinha mais de um número, o L/ha confirmado (2ª rodada, QA-03). */
      if(c[0]==='volumeCalda'){ var pr=s.protocolo||{};
        v=[String(pr.volumeCalda==null?'':pr.volumeCalda).trim(), pr.volumeCaldaLHa>0?('confirmado '+pr.volumeCaldaLHa+' L/ha'):'']
          .filter(Boolean).join(' · '); }
      else if(c[0]==='tamanhoParcela') v=String(((s.protocolo||{}).tamanhoParcela)==null?'':(s.protocolo||{}).tamanhoParcela).trim();
      else if(c[0]==='estatisticaPlanejada') v=semVazio(semTecnico(v&&typeof v==='object'?v:{})); 
      else if(c[0]==='tratamentos') v=semTecnico(Array.isArray(v)?v:[]).map(semVazio);
      else if(c[0]==='randomizado'||c[0]==='metodoPorTratamento') v=!!v;
      else if(vazio(v)) v='';
      else v=semTecnico(v);
      r[c[0]]=v;
    });
    return r;
  }

  function txtTrat(t){
    if(!t) return '—';
    var nome=[t.produto,t.dose].filter(function(x){ return x!=null && String(x).trim(); }).join(' ');
    return (t.id||'?')+(nome?(' ('+nome+')'):'')+(t.testemunha?' [testemunha]':'');
  }
  function txt(v){
    if(v===true) return 'sim'; if(v===false) return 'não';
    if(v===''||v==null) return '—';
    if(typeof v==='object') return stable(v);
    return String(v);
  }

  /* Rótulos dos campos do tratamento que o resumo (produto, dose, testemunha)
     não mostra. */
  var CAMPO_TRAT={produto:'produto', dose:'dose', testemunha:'testemunha', papelControle:'papel', doseUnidade:'unidade da dose',
    volumeCalda:'volume de calda', metodo:'método', componentes:'componentes', veiculo:'veículo da calda', itemId:'item do banco', loteRef:'lote',
    descricao:'descrição', obs:'observação', ia:'ingrediente ativo', concentracao:'concentração', formulacao:'formulação',
    adjuvante:'adjuvante', cor:'cor', codigoCego:'código cego', nome:'nome', aplicacao:'método de aplicação'};
  /* "Tratamento T1 alterado: T1 (Testemunha) → T1 (Testemunha)" não dizia o que
     mudou (VAL-2026-01, rodada de confirmação de 23/12). Quando o resumo é o
     mesmo, a linha diz quais campos mudaram e de quê para quê. */
  function difTrat(id, ta, tb){
    var de=txtTrat(ta), para=txtTrat(tb);
    if(de!==para) return {campo:'tratamentos', rotulo:'Tratamento '+id+' alterado', de:de, para:para};
    ta=ta||{}; tb=tb||{};
    var ks={}; Object.keys(ta).concat(Object.keys(tb)).forEach(function(k){ if(stable(ta[k])!==stable(tb[k])) ks[k]=1; });
    var nomes=Object.keys(ks).sort();
    var curto=function(v){ var x=txt(v===undefined?null:v); return x.length>60?(x.slice(0,57)+'…'):x; };
    return {campo:'tratamentos', rotulo:'Tratamento '+id+' alterado ('+nomes.map(function(k){ return CAMPO_TRAT[k]||k; }).join(', ')+')',
      de:nomes.map(function(k){ return (CAMPO_TRAT[k]||k)+' '+curto(ta[k]); }).join('; '),
      para:nomes.map(function(k){ return (CAMPO_TRAT[k]||k)+' '+curto(tb[k]); }).join('; '), campos:nomes};
  }
  /* Emenda gravada antes deste detalhe: refaz só a linha do tratamento cujo
     resumo era igual dos dois lados, a partir dos retratos guardados (o de
     antes na própria emenda; o de depois na emenda seguinte ou no protocolo).
     O registro gravado não muda. */
  function mudancasLegiveis(em, retratoDepois){
    var lista=(em&&em.mudancas)||[];
    if(!em || !em.retratoAnterior || !retratoDepois) return lista;
    var ia={}, ib={};
    ((em.retratoAnterior.tratamentos)||[]).forEach(function(t,i){ ia[(t&&t.id)||('#'+i)]=t; });
    ((retratoDepois.tratamentos)||[]).forEach(function(t,i){ ib[(t&&t.id)||('#'+i)]=t; });
    return lista.map(function(d){
      var m=/^Tratamento (.+) alterado$/.exec(d&&d.rotulo||'');
      if(!m || d.de!==d.para || !ia[m[1]] || !ib[m[1]]) return d;
      var a0=semVazio(ia[m[1]]), b0=semVazio(ib[m[1]]);
      if(stable(a0)===stable(b0)){
        var ks=[]; Object.keys(ia[m[1]]).concat(Object.keys(ib[m[1]])).forEach(function(k){
          if(ks.indexOf(k)<0 && stable(ia[m[1]][k])!==stable(ib[m[1]][k])) ks.push(k); });
        return {campo:'tratamentos', rotulo:'Tratamento '+m[1]+' sem mudança de conteúdo', de:d.de,
          para:d.para+' (o editor gravou em branco: '+ks.map(function(k){ return CAMPO_TRAT[k]||k; }).join(', ')+')', semConteudo:true};
      }
      return difTrat(m[1], a0, b0);
    });
  }
  /* O que a assinatura da aprovação cobre: o retrato e a versão do dia em que
     foi aprovado. Depois de uma emenda o protocolo guarda o retrato novo, e o
     selo comparava a assinatura da v1 com a v2: "conteúdo alterado depois da
     assinatura" em todo estudo emendado (VAL-2026-01). O retrato da aprovação
     está guardado na 1ª emenda. */
  function conteudoAprovado(s){
    var p=s&&s.protocoloVivo; if(!p) return null;
    var e=(s.emendas||[])[0];
    if(e && e.retratoAnterior) return {retrato:e.retratoAnterior, versao:e.versaoDe||1};
    return {retrato:p.retrato||null, versao:p.versao||1};
  }

  /* Diferenças legíveis entre dois retratos. Tratamento é comparado por id:
     "T3 mudou" diz mais que "a lista mudou". */
  function diferencas(a, b){
    a=a||{}; b=b||{}; var out=[];
    CAMPOS.forEach(function(c){
      var k=c[0];
      if(stable(a[k])===stable(b[k])) return;
      if(k!=='tratamentos'){ out.push({campo:k, rotulo:c[1], de:txt(a[k]), para:txt(b[k])}); return; }
      var ia={}, ib={};
      (a[k]||[]).forEach(function(t,i){ ia[(t&&t.id)||('#'+i)]=t; });
      (b[k]||[]).forEach(function(t,i){ ib[(t&&t.id)||('#'+i)]=t; });
      Object.keys(ia).forEach(function(id){
        if(!ib[id]) out.push({campo:k, rotulo:'Tratamento removido', de:txtTrat(ia[id]), para:'—'});
        else if(stable(ia[id])!==stable(ib[id])) out.push(difTrat(id, ia[id], ib[id]));
      });
      Object.keys(ib).forEach(function(id){
        if(!ia[id]) out.push({campo:k, rotulo:'Tratamento incluído', de:'—', para:txtTrat(ib[id])});
      });
      var ordA=Object.keys(ia).filter(function(x){ return ib[x]; }), ordB=Object.keys(ib).filter(function(x){ return ia[x]; });
      if(ordA.join('|')!==ordB.join('|') && !out.some(function(d){ return d.campo==='tratamentos'; }))
        out.push({campo:k, rotulo:'Ordem dos tratamentos', de:ordA.join(', '), para:ordB.join(', ')});
    });
    return out;
  }
  /* O estudo de agora contra o que foi aprovado (ou emendado por último). O selo só
     conferia a assinatura do retrato guardado e dizia "Aprovado" com a dose do estudo
     diferente. Campo vazio no retrato não conta: retrato antigo não tinha todos. */
  function divergencia(s){
    var p=s&&s.protocoloVivo; if(!p||p.status!=='aprovado'||!p.retrato) return [];
    var a=clone(p.retrato), b=retrato(s);
    if(Array.isArray(a.tratamentos)) a.tratamentos=semTecnico(a.tratamentos).map(semVazio);
    CAMPOS.forEach(function(c){ var k=c[0]; if(a[k]===undefined||vazio(a[k])||a[k]===false) a[k]=b[k]; });
    return diferencas(a,b);
  }
  function textoDiferenca(d){ return d.rotulo+': '+d.de+' → '+d.para; }

  function info(s){
    var p=s&&s.protocoloVivo;
    if(!p || p.status!=='aprovado') return {aprovado:false, versao:0, status:'rascunho'};
    return {aprovado:true, versao:p.versao||1, status:'aprovado', em:p.aprovadoEm, por:p.aprovadoPor, nome:p.aprovadoNome,
            emendas:(s.emendas||[]).length, desvios:(s.desvios||[]).length};
  }

  /* Devolve o bloco de aprovação. O app grava e registra na trilha. */
  function aprovar(s, autor){
    autor=autor||{};
    return {status:'aprovado', versao:1, aprovadoEm:autor.em||new Date().toISOString(),
      aprovadoPor:autor.por||'', aprovadoNome:autor.nome||'', rubrica:autor.rubrica||null,
      retrato:retrato(s), motor:VERSAO};
  }

  /* Aplica a emenda NO estudo `s` (o que vai ser gravado). `antes` é o estudo
     como está gravado. Devolve a emenda, ou null se nada do protocolo mudou. */
  function emendar(antes, s, motivo, autor){
    var p=s&&s.protocoloVivo; if(!p || p.status!=='aprovado') return null;
    var dif=diferencas(retrato(antes), retrato(s)); if(!dif.length) return null;
    motivo=String(motivo||'').trim(); if(!motivo) throw new Error('Emenda exige motivo.');
    autor=autor||{};
    var de=p.versao||1, para=de+1;
    var em={n:(s.emendas||[]).length+1, versaoDe:de, versaoPara:para,
      em:autor.em||new Date().toISOString(), por:autor.por||'', nome:autor.nome||'',
      motivo:motivo, mudancas:dif, retratoAnterior:clone(p.retrato||retrato(antes))};
    if(!Array.isArray(s.emendas)) s.emendas=[];
    s.emendas.push(em);
    p.versao=para; p.retrato=retrato(s);
    return em;
  }

  /* Desvio: o protocolo não muda. Descrição é obrigatória; impacto e ação,
     não — mas a ausência deles fica visível no registro. */
  function desvio(dados, autor){
    dados=dados||{}; autor=autor||{};
    var descricao=String(dados.descricao||'').trim();
    if(!descricao) throw new Error('Desvio exige descrição.');
    return {id:dados.id||('dv'+Date.now().toString(36)), data:dados.data||'',
      descricao:descricao, impacto:String(dados.impacto||'').trim(), acao:String(dados.acao||'').trim(),
      registradoEm:autor.em||new Date().toISOString(), por:autor.por||'', nome:autor.nome||''};
  }

  var API={VERSAO:VERSAO, CAMPOS:CAMPOS, ROTULO:ROTULO, retrato:retrato, diferencas:diferencas,
    textoDiferenca:textoDiferenca, info:info, aprovar:aprovar, emendar:emendar, desvio:desvio, stable:stable,
    mudancasLegiveis:mudancasLegiveis, conteudoAprovado:conteudoAprovado, divergencia:divergencia};
  root.ProtocoloVivoCore=API;
  if(typeof module!=='undefined' && module.exports) module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
