/* AGRACTA — ACHADOS DO ESTUDO E FOLHA FORENSE
 *
 * Tirado do app.js na versão 511, sem mudar o corpo de nenhuma função.
 * Aqui moram: o catálogo de culturas registradas do Agrofit (carregado sob
 * demanda) e os achados de produto x cultura, o verificador de desenho no
 * cartão do estudo, os achados de domínio e temporais do estudo, os
 * valores fora do domínio da variável, os achados de execução de um
 * registro, o registro da folha forense e a autoria BPL do estudo.
 * Tudo aqui APONTA e nunca altera nem acusa.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e o estado vazio
 * do catálogo do Agrofit; não lê o aparelho nem a nuvem.
 */
/* Um registro da folha forense: o que aconteceu, quando aconteceu, quando foi
   digitado, onde, com que clima e por quem foi assinado. As DUAS datas saem
   juntas de propósito — é a diferença entre elas que um auditor procura. */
/* Achados de EXECUÇÃO de um registro — o que a folha forense não enxergava.
   Cada um nasce de dado que o app já grava sozinho, e por isso não depende de
   ninguém lembrar de anotar nada.

   A REGRA DA §12 VALE INTEIRA AQUI: isto APONTA, nunca altera, e nunca acusa.
   "Lote vencido na data" é um fato conferível; "fraude" seria uma conclusão que
   o programa não tem como sustentar. A severidade separa o que exige resposta
   ('conferir') do que é só contexto ('nota') — e não existe nota 96/100, porque
   score dá aparência de validação científica absoluta ao que é uma contagem. */
/* ===== PRODUTO x CULTURA REGISTRADA ========================================
   O catálogo do Agrofit sabe, por registro, para quais culturas o MAPA aprovou
   cada produto. Isso responde uma pergunta que o app não sabia fazer: o produto
   deste ensaio tem registro para a cultura deste estudo?

   O achado é NOTA, não "conferir". Ensaio de registro existe justamente para
   gerar dado de cultura ainda não registrada — tratar isso como erro seria
   brigar com a finalidade do trabalho. O que o app faz é não deixar passar
   despercebido, e deixar registrado que se sabia.

   Item sem número de registro não gera achado NENHUM. O experimental do
   patrocinador não tem registro por definição, e ausência de registro não é
   ausência de conformidade. ============================================== */
var _agrofitCult=null, _agrofitCultCarregando=false;
function _agrofitCultCarregar(aoPronto){
  if(_agrofitCult||_agrofitCultCarregando) return;
  if(typeof AgrofitCore==='undefined') return;
  _agrofitCultCarregando=true;
  fetch('data/agrofit-culturas.json?v=2').then(function(r){
    if(!r.ok) throw new Error('HTTP '+r.status);
    return r.json();
  }).then(function(j){
    _agrofitCult=AgrofitCore.carregarCulturas(j);
    _agrofitCultCarregando=false;
    if(_agrofitCult && typeof aoPronto==='function') aoPronto();
  }).catch(function(){ _agrofitCultCarregando=false; /* sem rede: simplesmente não há achado */ });
}
/* Achados de registro para os tratamentos do estudo. Devolve [] enquanto o
   arquivo não chegou — ausência de dado nunca vira afirmação. */
function agrofitAchadosCultura(qid, study){
  if(!_agrofitCult || typeof AgrofitCore==='undefined') return [];
  var q=(typeof data!=='undefined'&&data)?(data[qid]||{}):{};
  var escrita=(typeof studyCultura==='function')?studyCultura(study,q):'';
  if(!escrita) return [];
  /* O NOME PRECISA SER RESOLVIDO ANTES DE COMPARAR. A cultura é campo de texto
     livre, e a lista do MAPA está em português: "Soybean" não bate com nada e
     o app dizia que o produto NÃO tem registro para aquela cultura — quando
     tem, para "Soja". Achado falso mata a confiança na ferramenta inteira, e
     este nascia de uma letra diferente.
     Sem resolver, o app CALA sobre registro e diz apenas que não reconhece a
     cultura — não reconhecer não é o mesmo que estar errado. */
  var B=(typeof window!=='undefined')?window.BBCHCore:null;
  var cultura=(B&&B.canonica)?B.canonica(escrita):escrita;
  if(!cultura){
    /* Só vale dizer isso quando havia o que conferir: um estudo sem produto
       registrado não perde nada por a cultura não ser reconhecida. */
    var temReg=((study||{}).tratamentos||[]).some(function(t){
      return ((typeof tratComponentes==='function')?tratComponentes(t):[]).some(function(c){
        var it=null; try{ it=(c.itemId&&typeof itemPorId==='function')?itemPorId(c.itemId):null; }catch(e){}
        return !!(it&&String(it.registro||'').trim());
      });
    });
    if(!temReg) return [];
    return [{codigo:'cultura-nao-reconhecida', severidade:'nota',
      texto:'Não reconheço a cultura "'+escrita+'". Sem isso não confiro o registro dos produtos '+
            'no Agrofit nem ofereço os estádios BBCH. Se for uma das culturas conhecidas, '+
            'escreva o nome em português (ex.: "Soja" em vez de "Soybean").',
      tratamentos:[]}];
  }
  var out=[], vistos={};
  ((study||{}).tratamentos||[]).forEach(function(t){
    if(!t||!t.id) return;
    var comps=(typeof tratComponentes==='function')?tratComponentes(t):[];
    comps.forEach(function(c){
      var it=null;
      try{ it=(c.itemId && typeof itemPorId==='function')?itemPorId(c.itemId):null; }catch(e){}
      var reg=it&&String(it.registro||'').trim();
      if(!reg) return;                       /* sem registro: nada a dizer */
      var r=AgrofitCore.registradoPara(_agrofitCult, reg, cultura);
      if(!r.conhecido || r.registrado!==false) return;
      var chave=reg+'|'+t.id;
      if(vistos[chave]) return; vistos[chave]=1;
      out.push({codigo:'produto-sem-registro-para-cultura', severidade:'nota',
        texto:(it.nome||c.nome||t.id)+' (registro '+reg+') não tem '+cultura+
              ' entre as culturas registradas no Agrofit.',
        tratamentos:[t.id]});
    });
  });
  return out;
}
/* Bloco do verificador de desenho no cartão do estudo.
   A aritmética é de `vendor/protocolo-core.js`; aqui só se pinta. Silencioso
   quando não há nada a dizer — um verificador que fala sempre vira decoração. */
function protocoloVerificaHtml(study, _pvQid){
  /* Dispara o carregamento das culturas na primeira vez e repinta o estudo
     quando ele chegar — o cartão não tem campo de digitação, então repintar
     aqui não arranca nada de ninguém (ver a lição da busca do Agrofit). */
  _agrofitCultCarregar(function(){
    if(_estudoNaTela(_pvQid,(study||{}).id)) openStudyDetail(curV, curSid);
  });
  var P=(typeof window!=='undefined')?window.ProtocoloCore:null;
  if(!P||!study) return '';
  var achados=[];
  try{ achados=P.verificar(study)||[]; }catch(e){ return ''; }
  /* O achado de registro entra na MESMA lista: para quem lê, "o desenho tem uma
     pergunta" e "o produto não tem registro para esta cultura" são a mesma
     conferência, feita antes de instalar. */
  try{ achados=achados.concat(agrofitAchadosCultura(_pvQid, study)||[]); }catch(e){}
  if(!achados.length) return '';
  var conferir=achados.filter(function(a){ return a.severidade==='conferir'; });
  var notas=achados.filter(function(a){ return a.severidade!=='conferir'; });
  function linha(a){
    return '<div>'+(a.severidade==='conferir'?'⚠ ':'· ')+esc(a.texto)+'</div>';
  }
  var h='<div class="lote-bloco"><div class="jan-t">Conferência do desenho</div>';
  if(conferir.length) h+='<div class="jan-cob">'+conferir.map(linha).join('')+'</div>';
  if(notas.length) h+='<div class="jan-det">'+notas.map(linha).join('')+'</div>';
  h+='<div class="jan-pe">'+esc(P.resumo(achados))+'</div>';
  return h+'</div>';
}

/* Achados de DOMÍNIO e TEMPORAIS (§12) — o que o dado diz sobre si mesmo.
   Estes não precisam de nenhum registro novo: são comparações entre campos que
   já estão gravados. Ficam à parte dos achados de execução porque nascem do
   ESTUDO, não do evento isolado — "avaliação antes da aplicação" só existe
   quando se olha os dois. */
function _forenseAchadosEstudo(study, qid){
  var out=[];
  if(!study) return out;
  function br(d){ try{ return isoToBR(d)||d; }catch(e){ return d; } }
  function dia(x){ return String((x&&x.data)||'').slice(0,10); }
  var hoje=''; try{ hoje=todayISO(); }catch(e){}

  var aps=(study.aplicacoes||[]).filter(dia).slice().sort(function(a,b){ return dia(a).localeCompare(dia(b)); });
  var avs=(study.avaliacoes||[]).filter(dia).slice().sort(function(a,b){ return dia(a).localeCompare(dia(b)); });

  /* Avaliação antes de qualquer aplicação: ou a data está errada, ou a leitura é
     de pré-tratamento e deveria estar declarada como tal. */
  if(aps.length){
    var primeira=dia(aps[0]);
    avs.forEach(function(a){
      /* Declarada como prévia, ser anterior à aplicação é o esperado. */
      if(dia(a)<primeira && String(a.tipo||'')!=='Prévia') out.push({codigo:'avaliacao-antes-da-aplicacao', severidade:'conferir',
        texto:'A avaliação de '+br(dia(a))+' é anterior à primeira aplicação ('+br(primeira)+').'});
    });
  }

  /* Duas testemunhas, ou um controle positivo marcado como testemunha: o % de
     controle usa só uma delas e o resto vira "testemunha" nas tabelas sem
     ninguém saber (3D-DEMO-07, 21/12). Aponta; o cadastro é de quem conduz. */
  /* Padrão (controle positivo) e testemunha sem alvo também levam a marca de
     testemunha no protocolo; o que conta aqui é a testemunha de verdade. */
  var _tst=(study.tratamentos||[]).filter(function(t){ return t&&t.testemunha&&t.papelControle!=='positivo'&&t.papelControle!=='sem_alvo'; });
  if(_tst.length>1){
    var _base=''; try{ _base=studyTestemunha(study)||''; }catch(e){}
    out.push({codigo:'mais-de-uma-testemunha', severidade:'conferir',
      texto:_tst.length+' tratamentos marcados como testemunha ('+_tst.map(function(t){ return t.id; }).join(', ')+')'+(_base?'. O % de controle usa '+_base+'.':'.')});
  }
  _tst.forEach(function(t){
    var nome=String((t.produto||'')+' '+(t.nome||'')+' '+(t.descricao||''));
    if(t.papelControle!=='positivo' && /controle\s+positivo|padr[ãa]o\s+(?:comercial|de\s+refer)|refer[êe]ncia\s+comercial/i.test(nome))
      out.push({codigo:'controle-positivo-como-testemunha', severidade:'conferir',
        texto:t.id+' parece controle positivo ('+String(t.produto||t.nome||'').trim()+') e está marcado como testemunha.'});
  });

  /* Aplicação antes do plantio. */
  var plantio=''; try{ plantio=String(studyPlantio(study)||'').slice(0,10); }catch(e){}
  if(plantio) aps.forEach(function(a){
    if(dia(a)<plantio) out.push({codigo:'aplicacao-antes-do-plantio', severidade:'conferir',
      texto:'A aplicação de '+br(dia(a))+' é anterior ao plantio ('+br(plantio)+').'});
  });

  /* Data no futuro. Evento programado é agenda; evento REGISTRADO com data
     futura é digitação. Só conta o que tem registro. */
  if(hoje) aps.concat(avs).forEach(function(e){
    if(dia(e)>hoje && (e.carimbo||(e.notas&&Object.keys(e.notas).length)))
      out.push({codigo:'data-no-futuro', severidade:'conferir',
        texto:'Há registro com data no futuro ('+br(dia(e))+').'});
  });

  /* BBCH retrocedendo: a planta não volta de estádio. */
  var comBbch=aps.concat(avs).filter(function(e){ return e && e.bbch!=='' && e.bbch!=null; })
    .sort(function(a,b){ return dia(a).localeCompare(dia(b)); });
  for(var i=1;i<comBbch.length;i++){
    var ant=parseInt(comBbch[i-1].bbch,10), at=parseInt(comBbch[i].bbch,10);
    if(isFinite(ant)&&isFinite(at)&&at<ant)
      out.push({codigo:'bbch-retrocedendo', severidade:'conferir',
        texto:'BBCH retrocede de '+ant+' ('+br(dia(comBbch[i-1]))+') para '+at+' ('+br(dia(comBbch[i]))+').'});
  }

  /* Leitura que DIMINUI numa variável que não diminui (mortos, severidade…): o
     mesmo aviso que a grade dá em vermelho na hora do lançamento, agora na folha.
     Pela mesma conta (AvaliacaoCore.quedas), contado por variável, com um exemplo
     para quem for conferir — vinte quedas são um achado com vinte ocorrências. */
  if(typeof AvaliacaoCore!=='undefined' && AvaliacaoCore.quedas){
    var porVar={}, ordemV=[];
    avs.forEach(function(a){
      AvaliacaoCore.quedas(study, a).forEach(function(qd){
        if(!porVar[qd.v]){ porVar[qd.v]={n:0, ex:qd}; ordemV.push(qd.v); }
        porVar[qd.v].n++;
      });
    });
    ordemV.forEach(function(v){
      var o=porVar[v], ex=o.ex, nf=function(x){ return String(Math.round(x*100)/100).replace('.',','); };
      out.push({codigo:'leitura-menor-que-a-anterior', severidade:'conferir',
        texto:o.n+' '+_nP(o.n,'leitura','leituras')+' de "'+v+'" '+_nP(o.n,'menor','menores')+' que a da avaliação anterior na mesma parcela, numa variável que não diminui'+
          ' (ex.: '+ex.row+', '+nf(ex.antes)+' em '+br(ex.data)+' e '+nf(ex.agora)+' em '+br(ex.dataAgora)+').'});
    });
  }

  return out;
}

/* Valores fora do domínio da própria variável. A tela já valida na digitação;
   isto pega o que entrou por outro caminho — importação, sincronização de uma
   versão antiga, edição fora do formulário. Conta em vez de listar célula a
   célula: vinte achados iguais são um achado com vinte ocorrências. */
function _forenseDominio(av){
  var out=[];
  if(!av || !av.notas) return out;
  var fora={};
  (av.variaveis||[]).forEach(function(v){
    var cfg=null; try{ cfg=_avCfg(av,v); }catch(e){ return; }
    if(!cfg) return;
    Object.keys(av.notas).forEach(function(k){
      var raw=(av.notas[k]||{})[v];
      if(raw==null||String(raw).trim()==='') return;
      var n=parseFloat(String(raw).replace(',','.'));
      if(!isFinite(n)) return;
      var m='';
      if(n<0) m='negativo';
      else if(cfg.tipo==='pct' && n>100) m='acima de 100%';
      else if(cfg.tipo==='escala' && cfg.escalaModo==='nota' && n>cfg.escalaMax) m='acima do máximo da escala ('+cfg.escalaMax+')';
      else if(cfg.tipo==='escala' && cfg.escalaModo==='nota' && n<(cfg.escalaMin||0)) m='abaixo do mínimo da escala ('+cfg.escalaMin+')';
      else if(cfg.tipo==='escala' && cfg.escalaModo!=='nota' && n>100) m='índice acima de 100%';
      /* Com sub-amostras a nota da parcela é a MÉDIA: 11,5 de (12+11)/2 é a conta certa, não erro.
         Com leitura dupla também: a parcela guarda a média dos dois avaliadores. */
      else if(cfg.tipo==='contagem' && !((parseInt(cfg.sub,10)||1)>1) && !av.duplaLeitura && Math.abs(n-Math.round(n))>1e-9) m='contagem fracionada';
      if(!m) return;
      var ch=v+'|'+m;
      fora[ch]=fora[ch]||{v:v, m:m, n:0};
      fora[ch].n++;
    });
  });
  Object.keys(fora).forEach(function(ch){
    var d=fora[ch];
    out.push({codigo:'valor-fora-do-dominio', severidade:'conferir',
      texto:d.n+' '+_nP(d.n,'valor','valores')+' '+d.m+' na variável "'+d.v+'".'});
  });
  return out;
}
function _forenseAchados(r){
  var out=[];
  if(!r) return out;
  _forenseDominio(r).forEach(function(a){ out.push(a); });

  (r.consumos||[]).forEach(function(c){
    if(c && c.vencido) out.push({
      codigo:'lote-vencido', severidade:'conferir',
      texto:'Lote '+(c.codigo||'?')+' ('+(c.nome||'?')+') estava vencido em '+
            ((typeof isoToBR==='function'&&isoToBR(c.validade))||c.validade||'?')+
            ', data desta aplicação.'
    });
  });

  (r.consumoAvisos||[]).forEach(function(a){
    if(a) out.push({
      codigo:'baixa-recusada', severidade:'conferir',
      texto:'Baixa em lote não registrada'+(a.nome?(' ('+a.nome+')'):'')+': '+(a.motivo||'')
    });
  });

  var p=r.pos;
  if(p && !p.erro && p.chuvaMm!=null && p.choveu && p.primeiraChuvaHoras!=null && p.primeiraChuvaHoras<=6){
    out.push({
      codigo:'chuva-apos-aplicacao', severidade:'conferir',
      texto:'Choveu '+String(p.chuvaMm).replace('.',',')+' mm nas '+p.horas+' h seguintes, '+
            'a primeira '+String(p.primeiraChuvaHoras).replace('.',',')+' h depois da aplicação — '+
            'considerar lavagem ao interpretar o resultado.'+
            (p.horaConhecida?'':' A aplicação não registrou hora, então a janela conta o dia inteiro.')
    });
  }
  /* A janela do protocolo, já conferida e GRAVADA no salvar da aplicação
     (janelaRegistro): o desvio vai para a mesma lista das outras ocorrências,
     uma linha por aplicação, com o que saiu da faixa e o motivo registrado.
     Nada é recalculado aqui — vale o que se gravou no dia. Item sem registro
     (aplicação lançada depois, sem clima) é lacuna: falta de informação, nunca
     "fora da janela" por suposição.
     `desvios` em lista separa este registro do `av.janela` da avaliação, que é
     o resumo de clima entre aplicação e leitura e tem outro formato. */
  var jr=r.janela;
  if(jr && Array.isArray(jr.desvios)){
    var txts=function(xs){ return xs.map(function(a){ return String((a&&a.texto)||'').trim(); }).filter(Boolean); };
    var dv=txts(jr.desvios);
    if(dv.length){
      var jus=String(jr.justificativa||'').trim();
      out.push({
        codigo:'fora-da-janela', severidade:'conferir',
        texto:dv.join(' ')+
              (jus?(' Justificativa registrada: '+jus+(/[.!?]$/.test(jus)?'':'.')):' Sem justificativa registrada.')
      });
    }
    var lac=(jr.lacunas||[]).map(function(a){ return String((a&&a.rotulo)||'').trim(); }).filter(Boolean);
    if(lac.length){
      var nomes=lac.map(function(x){ return x.replace(/^(O|A|Os|As)\s+/,''); });
      var lista=nomes.length>1?(nomes.slice(0,-1).join(', ')+' e '+nomes[nomes.length-1]):nomes[0];
      out.push({
        codigo:'janela-sem-informacao', severidade:'nota',
        texto:'Sem registro de '+lista+' nesta aplicação. '+(nomes.length>1?'Esses itens':'Esse item')+
              ' da janela do protocolo não '+(nomes.length>1?'puderam':'pôde')+' ser '+(nomes.length>1?'conferidos':'conferido')+
              ': é falta de informação, não desvio.'
      });
    }
  }

  /* Janela ainda aberta não é achado: é leitura incompleta, e dizer isso evita
     que alguém leia "0 mm" como "não choveu". */
  if(p && !p.erro && p.completa===false) out.push({
    codigo:'chuva-janela-aberta', severidade:'nota',
    texto:'A janela de chuva desta aplicação ainda não fechou; o total é parcial.'
  });
  if(p && !p.erro && p.coberturaPct!=null && p.coberturaPct<100) out.push({
    codigo:'chuva-cobertura-parcial', severidade:'nota',
    texto:'A estação tinha leitura em '+(p.diasComLeitura||0)+' de '+(p.dias||0)+
          ' dias da janela ('+p.coberturaPct+'%).'
  });

  return out;
}
function _forenseDe(r, tipo){
  if(!r) return null;
  var c=r.carimbo||{};
  var mom=''; try{ if(r.momento){ var m=avMomento(r,null); if(m&&m.explicito) mom=m.rotulo; } }catch(e){}
  var ident=_identidadeBPL(c.rubricaNome,c.rubricaPor);
  return {
    tipo:tipo,
    evento:((typeof isoToBR==='function'?isoToBR(r.data):r.data)||''),
    hora:(r.hora||c.horaEvento||''),
    momento:mom,
    registro:(c.data||''),
    /* separadas, sempre: onde o ENSAIO está × onde o AVALIADOR estava */
    centro:(c.centro&&c.centro.length===2?{lat:c.centro[0], lng:c.centro[1]}:null),
    gps:(c.gps?{lat:c.gps.lat, lng:c.gps.lng, acc:c.gps.acc}:null),
    distancia:((c.gps && c.centro && c.centro.length===2)
      ? (function(){ try{ return Math.round(measureDistance([c.centro[0],c.centro[1]],[c.gps.lat,c.gps.lng])); }catch(e){ return null; } })()
      : null),
    clima:(c.clima?{fonte:(c.clima.fonte||''), temp:c.clima.temp, umidade:c.clima.umidade,
                    vento:c.clima.vento, hora:(c.clima.hora||'')}:null),
    ndvi:(c.ndvi&&c.ndvi.ndvi!=null?c.ndvi.ndvi:null),
    assinada:!!c.rubrica,
    assinadaPor:ident.nome,
    assinadaEmail:ident.email,
    assinadaEm:(c.rubricaEm||null),
    /* §12 — a execução também tem achados, e até aqui a folha não os via.
       Estes três nascem de dado que o app passou a gravar sozinho: de que lote o
       material saiu, se aquele lote estava vencido no dia, o que se recusou a
       baixar e o que caiu do céu depois. Vão como CONTAGEM E CLASSIFICAÇÃO — nunca
       como acusação, e nunca como score: "conferir", jamais "fraudado". */
    achados:_forenseAchados(r)
  };
}
function _autorBPL(study){
  study=study||{};
  var id=_identidadeBPL(study.autor,study.autorEmail);
  /* Se o estudo já aponta para uma conta específica, nunca atribuir a autoria a
     quem apenas abriu a folha. Sem nome cadastrado, a saída honesta é
     "Não identificado" + o ID técnico; depois que o cadastro for preenchido a
     mesma folha passa a resolver essa pessoa. */
  if(id.nome!=='Não identificado' || String(study.autor||study.autorEmail||'').trim()) return id;
  var nome='',email='';
  try{ nome=(typeof _currentUserName==='function'&&_currentUserName())||''; }catch(e){}
  try{ email=(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''; }catch(e){}
  return _identidadeBPL(nome,email);
}
