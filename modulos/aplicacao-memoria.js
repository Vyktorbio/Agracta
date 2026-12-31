/* AGRACTA — MEMÓRIA DE CÁLCULO E BAIXA EM LOTE DA APLICAÇÃO
 *
 * Tirado do app.js na versão 488, sem mudar o corpo de nenhuma função.
 * Aqui mora o que a aplicação guarda do que foi preparado: a memória de
 * cálculo (entradas, resultado por componente, avisos e versão do motor),
 * de campo e de laboratório, a herança da calda e da configuração entre
 * aplicações do mesmo estudo, e a baixa em lote ao registrar a aplicação
 * (nunca bloqueia, nunca baixa duas vezes, origem marcada).
 * A aritmética continua nos núcleos de vendor/ (biocalc e consumo-core); a
 * tela de registro da aplicação continua no app.js por enquanto.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; o resto do app é
 * usado quando as funções são chamadas.
 */

/* ===================== MEMÓRIA DE CÁLCULO DA APLICAÇÃO ============================
   Até aqui o cálculo da calda vivia só na tela: era lido, copiado para a área de
   transferência e morria ao fechar o overlay. A aplicação guardava data, BBCH,
   observação e carimbo — nada do que foi efetivamente preparado.

   Isso é um buraco de rastreabilidade: num ensaio sob BPL, cálculo que não fica
   registrado é cálculo que não aconteceu. Quem conferir o estudo daqui a três anos
   não tem como saber com que parcela, que volume morto e que dose a calda foi feita.

   A memória é ESTRUTURA, não texto. Guarda entradas, resultado por componente,
   avisos e a VERSÃO DO MOTOR — sem a versão, um número guardado hoje não teria como
   ser reconferido depois que a fórmula mudasse.

   Uma única função monta a memória, e a tela, a cópia e a gravação leem dela. Antes
   havia três laços separados recalculando a mesma coisa, livres para divergir. ===== */

/* Capacidade do frasco que a tela está mostrando, SEMPRE em litros.
   Existe uma função só porque havia duas leituras: a da tela lia o seletor de
   unidade e a da memória gravada não, e as duas discordavam por um fator de mil
   sem que nada na interface denunciasse. */

function _calcCapAtualL(){
  var raw=_calcVal('calcCap');
  var n=raw===''?0:window.BioCalculoCampo.parseStrictNumber(raw,false);
  /* Campo vazio ou ilegivel significa SEM limite de frasco, e isso e 0. Deixar o
     NaN passar transformava cada cartao de tratamento em erro e ainda gravava o
     NaN na memoria de calculo. */
  if(!(n>0)) return 0;
  return ((_calcVal('calcCapUn')||'L')==='mL') ? n/1000 : n;
}
/* Configuração que a tela da calculadora está mostrando neste instante. */
function _calcConfigAtual(){
  var BC=window.BioCalculoCampo;
  return {
    parcelaComprimento:BC.parseStrictNumber(_calcVal('calcLen'),true),
    parcelaLargura:BC.parseStrictNumber(_calcVal('calcWid'),true),
    parcelas:BC.parseStrictNumber(_calcVal('calcPlots'),true),
    volumeCaldaLHa:BC.parseStrictNumber(_calcVal('calcVol'),true),
    volumeMortoMl:BC.parseStrictNumber(_calcVal('calcDead')||'0',false),
    frascos:BC.parseStrictNumber(_calcVal('calcBottles'),true),
    /* A MESMA leitura de `_calcCompute`: o número vale na unidade escolhida ao
       lado dele. Aqui isso não é cosmético — esta configuração é a que vai para
       a memória COPIADA e para a memória GRAVADA na aplicação. Sem o seletor, a
       tela recusava preparar por não caber no frasco e o registro guardado dizia
       que cabia, com capacidade mil vezes maior. Seletor ausente (tela antiga,
       teste que extrai a função sozinha) continua valendo litros, que é como
       todo estudo já cadastrado está gravado. */
    capacidadeFrascoL:_calcCapAtualL(),
    /* A quadra vai junto porque o metodo depende da categoria dela (campo/bancada). */
    qid:((typeof _calcSel!=='undefined'&&_calcSel)?_calcSel.qid:null),
    /* A barra entra na configuracao so quando foi de fato calibrada; sem leituras
       validas calcBarraCfg devolve null. O typeof guarda quem consome esta funcao
       fora do app inteiro (os testes extraem funcao por funcao). */
    barra:(typeof calcBarraCfg==='function'?calcBarraCfg():null),
    drone:(typeof calcDroneConfig==='function'?calcDroneConfig():null)
  };
}

/* O que a aplicação já sabe sem ninguém digitar nada. Somente leitura: tudo aqui é
   reflexo do estudo, e editar por cima criaria uma segunda verdade sobre a mesma
   aplicação. Quem quiser mudar muda no estudo, que é onde o dado mora. */
/* Bloco herdado da BANCADA. Não existe parcela nem calda aqui: o que a aplicação
   precisa saber é o pote, a fonte do produto e a dose de cada tratamento. */
function aplicacaoHerancaLabHtml(study, qid, ap){
  var LB=window.BioCalculoLab;
  var cfg=calcConfigDoEstudoLab(study, qid);
  var trats=(study.tratamentos||[]);
  if(!trats.length) return '<div class="e-hint" style="margin:2px 0 9px">Este estudo ainda não tem tratamentos. A aplicação vai ficar sem registro do que foi preparado.</div>';
  function f(v,p){ return LB?LB.formatBR(v,p==null?2:p):String(v); }

  var h='<div class="se-section-title">O que vai ser preparado</div>';
  var linha=[];
  if(cfg.volumeMl>0) linha.push((study.tipoEstudo==='Fungo in vitro'?'meio de cultura: ':'pote de ')+f(cfg.volumeMl,0)+' mL');
  linha.push((LB&&LB.FONTES[cfg.fonteTipo]?LB.FONTES[cfg.fonteTipo].rotulo:cfg.fonteTipo)+
             (cfg.fonteTipo!=='puro'&&cfg.fonteValor?(' '+cfg.fonteValor):''));
  if(_calcNum(cfg.pureza)>0) linha.push('pureza '+cfg.pureza+'%');
  linha.push(cfg.doseModo==='ppm'?'dose em ppm':'dose de campo convertida para o pote');
  var _bmH=''; try{ _bmH=bioensaioMetodo(study,qid); }catch(e){}
  if(_bmH==='placa') linha.push('meio envenenado'); else if(_bmH==='potter') linha.push('Torre de Potter');
  h+='<div class="e-hint" style="margin:2px 0 6px">'+esc(linha.join(' · '))+'</div>';

  h+='<div class="ap-her">';
  trats.forEach(function(t){
    h+='<div class="ap-her-r"><span>'+esc(t.id)+(t.produto?' · '+esc(t.produto):'')+'</span>'+
       '<b>'+esc(t.dose||'—')+(cfg.doseModo==='ppm'&&t.dose?' ppm':'')+'</b></div>';
  });
  h+='</div>';

  var falta=calcConfigLabFaltando(cfg);
  if(falta.length){
    h+='<div class="calc-warn">Falta '+esc(falta.join(' e '))+
       ' no cadastro do estudo. Sem isso a aplicação é salva, mas sem memória de cálculo.</div>';
  }else if(ap && ap.memoriaCalculo){
    h+='<div class="calc-ok">Esta aplicação já tem memória de cálculo'+
       ((ap.memoriaCalculo.origem==='conferida')?' conferida na calculadora':' derivada do estudo')+'.</div>';
  }else{
    h+='<div class="e-hint" style="margin:2px 0 0">Ao salvar, a memória de cálculo é gravada automaticamente a partir destes dados — quanto pipetar ou pesar em cada pote.</div>';
  }
  return h;
}

function aplicacaoHerancaHtml(study, qid, ap){
  if(!study) return '';
  /* §7.8/§7-bis. A herança nasceu cega para a categoria e pedia "parcela" e "volume de
     calda" numa bancada — não existe parcela numa placa de Petri. A pergunta vem
     primeiro, como em todo o resto do app. */
  if(typeof isQuadraLab==='function' && isQuadraLab(qid)){
    try{ _calcCss(); }catch(e){}
    if(studyMetodo(study, qid)==='granulado') return arenaDoseHtml(study, qid, 'aplicacao');
    return aplicacaoHerancaLabHtml(study, qid, ap);
  }
  /* As classes deste bloco moram na folha da calculadora, que só é injetada quando a
     calculadora abre. Aqui ela pode nunca ter aberto — _calcCss é idempotente. */
  try{ _calcCss(); }catch(e){}
  var cfg=calcConfigDoEstudo(study, qid);
  var trats=(study.tratamentos||[]);
  if(!trats.length) return '<div class="e-hint" style="margin:2px 0 9px">Este estudo ainda não tem tratamentos. A aplicação vai ficar sem registro do que foi preparado.</div>';
  var BC=window.BioCalculoCampo;
  function f(v,p){ return BC?BC.formatBR(v,p==null?2:p):String(v); }
  var met=(typeof studyMetodo==='function')?studyMetodo(study,qid):null;
  var variam=(typeof studyMetodosVariam==='function')?studyMetodosVariam(study,qid):false;

  var h='<div class="se-section-title">O que vai ser aplicado</div>';
  var linha=[];
  linha.push(trats.length+' '+_nP(trats.length,'tratamento','tratamentos')+'');
  var _npc=Math.max(1,parseInt(study.numRepeticoes)||1); linha.push(_npc+' '+_nP(_npc,'parcela','parcelas')+' cada');
  if(cfg.parcelaComprimento>0&&cfg.parcelaLargura>0) linha.push('parcela '+f(cfg.parcelaComprimento,1)+'×'+f(cfg.parcelaLargura,1)+' m');
  if(cfg.volumeCaldaLHa>0) linha.push(f(cfg.volumeCaldaLHa,0)+' L/ha');
  if(met && !variam && APLIC_METODOS[met]) linha.push(APLIC_METODOS[met]);
  h+='<div class="e-hint" style="margin:2px 0 6px">'+esc(linha.join(' · '))+
     (variam?' · <b>métodos diferentes por tratamento</b>':'')+'</div>';

  h+='<div class="ap-her">';
  trats.forEach(function(t){
    var tm=(variam&&typeof tratMetodo==='function'&&!(typeof _tratSemAplicacao==='function'&&_tratSemAplicacao(t)))?tratMetodo(study,qid,t):null;
    h+='<div class="ap-her-r"><span>'+esc(t.id)+(t.produto?' · '+esc(t.produto):'')+
       (tm?' <span class="calc-met">'+esc(APLIC_METODOS_CURTO[tm]||tm)+'</span>':'')+'</span>'+
       '<b>'+esc(_doseComUnidade(study,t.dose))+'</b></div>';
  });
  h+='</div>';

  /* Sem parcela ou sem volume não há como transformar dose/ha em mililitro de frasco.
     Dizer isso aqui é melhor que gravar depois uma memória de zeros. */
  if(!calcConfigCompleta(cfg)){
    h+='<div class="calc-warn">Falta '+
       esc([(cfg.parcelaComprimento>0&&cfg.parcelaLargura>0)?null:'o tamanho da parcela',
            (cfg.volumeCaldaLHa>0||cfg.volumesPorTratamento)?null:'o volume de calda'].filter(Boolean).join(' e '))+
       ' no protocolo do estudo. Sem isso a aplicação é salva, mas sem memória de cálculo.</div>';
  }else if(ap && ap.memoriaCalculo){
    h+='<div class="calc-ok">Esta aplicação já tem memória de cálculo'+
       ((ap.memoriaCalculo.origem==='conferida')?' conferida na calculadora':' derivada do estudo')+'.</div>';
  }else{
    /* A configuração de voo (carga mínima, vazão, faixa) só existe na calculadora.
       Sem ela a memória automática dos tratamentos de drone sai com pendência. */
    var _temDrone=trats.some(function(t){ return !(typeof _tratSemAplicacao==='function'&&_tratSemAplicacao(t)) && typeof tratMetodo==='function' && tratMetodo(study,qid,t)==='drone'; });
    /* Com a configuração de voo já digitada para este estudo, a memória dos
       tratamentos de drone sai calculada; sem ela, sai sem liberar — e o
       relatório mostraria "carga mínima não confirmada" sem ninguém ter sido avisado. */
    var _cm=(cfg.drone||{}).minimumOperatingMl;
    if(_temDrone && (_cm==null||String(_cm).trim()===''))
      h+='<div class="calc-warn">O drone deste estudo ainda não tem configuração de voo. Preencha em Calculadora › Drone (carga mínima, tanque, velocidade, faixa); sem isso os tratamentos de drone ficam sem preparo liberado.</div>';
    else
      h+='<div class="e-hint" style="margin:2px 0 0">'+(_temDrone
        ? 'A memória de cálculo é gravada ao salvar, com a configuração de voo deste estudo. Vazão e faixa do dia se conferem na calculadora.'
        : 'A memória de cálculo é gravada ao salvar. Para gravar uma memória conferida, use a calculadora.')+'</div>';
  }
  return h;
}


/* ===================== §7.8 — A BANCADA NO MESMO PIPELINE ========================
   A calculadora de laboratório já existia e já usava um motor puro. O que ela NÃO
   fazia era entrar na memória de cálculo: a aplicação de um estudo de bancada ficava
   sem registro nenhum do que foi preparado, enquanto a de campo ganhava o seu.

   Pior: a herança da §7.4 nasceu cega para a categoria. Numa quadra de laboratório
   ela pedia "tamanho da parcela" e "volume de calda" — não existe parcela numa placa
   de Petri. Era a §7-bis reaparecendo dentro do código que eu tinha acabado de
   escrever, o que diz bem por que a fronteira precisa ser explícita em vez de
   presumida.

   Agora são dois motores no MESMO pipeline: mesma forma de memória, mesma marcação de
   origem (derivada/conferida), mesma regra de nunca gravar por cima. O que muda é a
   receita — pote e pipeta em vez de parcela e frasco — e o motor que a calcula. ==== */

function calcConfigDoEstudoLab(study, qid){
  if(!study) return null;
  var LB=window.BioCalculoLab,BC=window.BioCalculoCampo;
  var vazaoPadrao=LB.parseTaxa((study.protocolo||{}).volumeCalda);
  /* A receita pode usar % v/v ou uma taxa diferente em cada tratamento.
     Exigir sempre uma taxa geral deixava a tela calcular, mas impedia que a
     aplicação guardasse exatamente aquela receita. */
  var vazaoPendente=(study.tratamentos||[]).some(function(t){
    var estruturada=Array.isArray(t.componentes)&&t.componentes.length>0;
    var dose=String(t.dose==null?'':t.dose).trim();
    if(t.testemunha&&!estruturada&&(dose===''||LB.parseNum(dose)===0))return false;
    var unidade=['L/ha','mL/ha','g/ha','kg/ha','mg/ha'].indexOf(study.doseUnidade)>=0?study.doseUnidade:'';
    var mix=estruturada?BC.parseStructuredComponents(t.componentes,unidade):BC.parseComponents(t.produto,t.dose,unidade,{umProduto:!!(t.itemId||(t.loteRef&&t.loteRef.itemId))});
    var exigeTaxa=mix.problems.length>0||mix.components.some(function(c){return c.unidade!=='%';});
    var taxa=LB.parseTaxa(t.volume!=null&&String(t.volume).trim()!==''?t.volume:vazaoPadrao);
    return exigeTaxa&&!(taxa>0);
  });
  return {
    volumeMl:window.BioCalculoLab.parseNum(study.labVolumeMl),
    fonteTipo:(['gL','gkg','mae','puro'].indexOf(study.labFonteTipo)>=0?study.labFonteTipo:'gL'),
    fonteValor:(study.labFonteValor||''),
    pureza:(study.labPureza==null?'':study.labPureza),
    densidade:(study.labDensidade==null?'':study.labDensidade),
    /* 'ppm' é dose de bancada; 'campo' é dose de campo convertida para o pote, e aí a
       vazão do protocolo é indispensável — é ela que diz quanto produto há em cada
       mililitro de calda. */
    doseModo:(study.doseModo==='ppm'?'ppm':'campo'),
    vazaoLHa:vazaoPadrao,
    vazaoPendente:vazaoPendente,
    qid:(qid||null),
    origem:'estudo'
  };
}

/* Campo em branco continua valendo o padrão do motor (100% e 1 g/mL). O que não
   vale é um número que o motor recusa: esses dois dizem isso em um lugar só,
   porque a tela e o portão precisam recusar a MESMA entrada. */
function _labPurezaOk(v){
  if(v==null||String(v).trim()==='') return true;
  var p=window.BioCalculoLab.parseNum(v,true);
  return p>0&&p<=100;
}
function _labDensidadeOk(v){
  if(v==null||String(v).trim()==='') return true;
  return window.BioCalculoLab.parseNum(v,true)>0;
}

function calcConfigLabCompleta(cfg){
  if(!cfg || !(cfg.volumeMl>0)) return false;
  /* Reagente puro é 100% por definição e não tem "valor de rótulo"; os outros sem o
     valor da fonte dividiriam por zero e a receita sairia em silêncio, sem número. */
  if(cfg.doseModo==='ppm' && cfg.fonteTipo!=='puro' && !(window.BioCalculoLab.parseNum(cfg.fonteValor)>0)) return false;
  if(cfg.doseModo==='campo' && (cfg.vazaoPendente==null?!(cfg.vazaoLHa>0):cfg.vazaoPendente)) return false;
  /* Pureza e densidade passaram a ser RECUSADAS pelo motor quando zeradas ou
     ilegíveis — antes viravam 100% e 1 g/mL em silêncio. O portão precisa enxergar
     a mesma recusa: sem isso a configuração se declarava completa e a memória era
     gravada com todos os tratamentos em erro, em vez de ficar como pendência. */
  if(!_labPurezaOk(cfg.pureza) || !_labDensidadeOk(cfg.densidade)) return false;
  return true;
}

/* O que falta, em português, para a tela poder dizer onde preencher. */
function calcConfigLabFaltando(cfg){
  var f=[];
  if(!cfg || !(cfg.volumeMl>0)) f.push('o volume do pote');
  if(cfg && cfg.doseModo==='ppm' && cfg.fonteTipo!=='puro' && !(window.BioCalculoLab.parseNum(cfg.fonteValor)>0)) f.push('o valor da fonte do produto');
  if(cfg && cfg.doseModo==='campo' && (cfg.vazaoPendente==null?!(cfg.vazaoLHa>0):cfg.vazaoPendente)) f.push('o volume de calda dos tratamentos por área (ou o padrão do protocolo)');
  if(cfg && !_labPurezaOk(cfg.pureza)) f.push('a pureza do produto (acima de 0% e no máximo 100%)');
  if(cfg && !_labDensidadeOk(cfg.densidade)) f.push('a densidade do produto (maior que zero)');
  return f;
}

/* Testemunha sem aplicacao: o que ela escreve e "0", "0 L/ha", "0%" ou um traco.
   A leitura estrita devolve NaN para qualquer sufixo, e a testemunha passou a
   dar ERRO DE DOSE em vez de dispensar o preparo. Aqui so interessa uma
   pergunta: o numero que esse texto carrega e zero? */
function _doseZerada(texto){
  var t=String(texto==null?'':texto).trim();
  if(t===''||/^[-\u2012-\u2015]$/.test(t)) return true;
  var m=t.match(/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)/);
  if(!m) return false;
  return window.BioCalculoLab.parseNum(m[0])===0;
}

function calcMemoriaLab(study, cfg){
  var LB=window.BioCalculoLab, BC=window.BioCalculoCampo;
  if(!LB||!BC)return {erro:'O motor de cálculo do laboratório não carregou.'};
  if(!study||!(study.tratamentos||[]).length)return {erro:'Estudo sem tratamentos cadastrados.'};
  cfg=cfg||{};
  var mem={motor:'BioCalculoLab',motorVersao:LB.VERSION,contexto:'laboratorio',
    app:(typeof APP_VER!=='undefined'?APP_VER:null),geradoEm:Date.now(),iso:new Date().toISOString(),
    user:(typeof _currentUserName==='function'?(_currentUserName()||'Não identificado'):'Não identificado'),
    estudo:{id:study.id,codigo:study.codigo||null,nome:study.nome||null},entradas:cfg,barra:null,tratamentos:[]};
  (study.tratamentos||[]).forEach(function(t){
    var reg={id:t.id||null,produto:t.produto||null,dose:t.dose==null?null:t.dose,
      doseModo:cfg.doseModo,volumePoteMl:LB.parseNum(cfg.volumeMl),testemunha:!!t.testemunha,
      componentes:[],veiculo:t.veiculo||'Solvente',liberado:false,avisos:[]};
    mem.tratamentos.push(reg);
    var texto=String(t.dose==null?'':t.dose).trim();
    var estruturada=Array.isArray(t.componentes)&&t.componentes.length>0;
    /* Referência estatística não significa testemunha sem aplicação. */
    if(reg.testemunha&&!estruturada&&_doseZerada(texto)){
      reg.semPreparo=true; return;
    }
    try{
      if(!(reg.volumePoteMl>0))throw new Error('Informe um volume final válido, maior que zero.');
      if(cfg.doseModo==='ppm'){
        /* Estudo em ppm com dose escrita em outra unidade ("25 L/ha") não vira
           25 ppm calado (papel 6, F1). */
        if(/[a-zµ%]/i.test(texto.replace(/\s*(?:ppm|mg\s*\/\s*L)\s*$/i,''))) throw new Error('Dose "'+texto+'" não está em ppm (mg/L), e o estudo é em concentração. Corrija a dose no cadastro.');
        var alvo=LB.parseNum(texto.replace(/\s*(?:ppm|mg\s*\/\s*L)\s*$/i,''));
        var r=LB.calcPPM({alvoPpm:alvo,volumeMl:reg.volumePoteMl,
          fonteTipo:cfg.fonteTipo,fonteValor:cfg.fonteValor,pureza:cfg.pureza,densidade:cfg.densidade});
        reg.componentes.push(Object.assign({nome:t.produto||'Produto'},r));
      }else{
        var unidade=['L/ha','mL/ha','g/ha','kg/ha','mg/ha'].indexOf(study.doseUnidade)>=0?study.doseUnidade:'';
        var mix=estruturada?BC.parseStructuredComponents(t.componentes,unidade):BC.parseComponents(t.produto,t.dose,unidade,{umProduto:!!(t.itemId||(t.loteRef&&t.loteRef.itemId))});
        if(mix.problems.length)throw new Error(mix.problems.join(' '));
        if(!mix.components.length)throw new Error('Informe a dose e a unidade de cada componente.');
        var taxa=LB.parseTaxa(t.volume!=null&&String(t.volume).trim()!==''?t.volume:cfg.vazaoLHa);
        reg.volumeCaldaLHa=Number.isFinite(taxa)?taxa:null;
        mix.components.forEach(function(cp){
          var r=LB.calcCampo({dose:cp.valor,unidade:cp.unidade==='%'?'% v/v':cp.unidade,
            vazao:taxa,volumeMl:reg.volumePoteMl,pureza:cfg.pureza,densidade:cfg.densidade});
          reg.componentes.push(Object.assign({id:cp.id||null,itemId:cp.itemId||null,
            doseRef:cp.doseRef||null,loteRef:cp.loteRef||null,nome:cp.nome},r));
        });
      }
      var liquidos=0;
      reg.componentes.forEach(function(r){
        liquidos+=r.produtoMl||0;
        if(r.impossivel)reg.impossivel=true;
        (r.avisos||[]).forEach(function(a){reg.avisos.push(r.nome+': '+a.msg);});
      });
      if(liquidos>reg.volumePoteMl+1e-9)reg.impossivel=true;
      if(reg.impossivel)throw new Error('Preparo inviável: os volumes de produto ultrapassam o volume final. Revise as doses e a concentração da fonte.');
      reg.solventeMl=reg.volumePoteMl-liquidos;
      reg.acao=reg.componentes.length>1?'misturar':reg.componentes[0].acao;
      if(reg.componentes.length===1){
        var unico=reg.componentes[0];
        ['produtoMl','produtoUl','massaMg','concentracaoPpm','concentracaoPct','concentracaoBase','concentracaoUnidade','alvoPpm','sugestaoMae'].forEach(function(k){
          if(unico[k]!=null)reg[k]=unico[k];
        });
      }
      reg.liberado=true;
    }catch(e){reg.erro=e.message||String(e);reg.liberado=false;}
  });
  return mem;
}

/* ===================== §7.4 — A APLICAÇÃO HERDA DO ESTUDO =========================
   Até aqui a memória de cálculo só existia se alguém abrisse a calculadora e
   apertasse "Gravar nesta aplicação". Quem registrasse a aplicação direto — que é o
   caminho normal de quem está no campo com o celular — deixava a aplicação sem
   nenhum registro do que foi preparado.

   O buraco não é de interface: é que a configuração de preparo só existia na TELA.
   Esta função a deriva do ESTUDO, com a mesma ordem de preferência que a calculadora
   usa (protocolo primeiro, cadastro do estudo depois), e sem tocar no DOM. Com ela a
   memória passa a ser calculável sem a calculadora estar aberta — que é exatamente o
   que "o operador não redigita" quer dizer.

   A origem vai marcada. Memória DERIVADA é conta que o app fez sozinho a partir do que
   estava declarado; memória CONFERIDA é a que alguém olhou na calculadora e mandou
   gravar. As duas valem, mas não são a mesma coisa, e um registro BPL que não
   distinguisse as duas estaria afirmando uma conferência que não houve. ============= */
/* "0,5" sozinho não diz se é L/ha ou kg/ha: a lista da aplicação mostra a dose
   como a tabela do estudo mostra. */
function _doseComUnidade(study,d){
  if(d==null||!String(d).trim()) return '—';
  try{ return (typeof doseTextoDe==='function'&&doseTextoDe(study,d))||String(d); }catch(e){ return String(d); }
}
/* Próximo código EST-AAAA-NNNN livre, olhando todos os estudos do aparelho. */
function _codigoEstudoSugerido(){
  try{
    var ano=String(todayISO()).slice(0,4), max=0, re=new RegExp('^EST-'+ano+'-(\\d+)$','i');
    Object.keys(data||{}).forEach(function(q){ ((data[q]&&data[q].estudos)||[]).forEach(function(st){ var m=re.exec(String((st&&st.codigo)||'').trim()); if(m) max=Math.max(max,parseInt(m[1],10)); }); });
    return 'EST-'+ano+'-'+String(max+1).padStart(4,'0');
  }catch(e){ return ''; }
}
function calcConfigDoEstudo(study, qid){
  if(!study) return null;
  var p=(typeof _parseParcelaDim==='function')?_parseParcelaDim((study.protocolo||{}).tamanhoParcela):null;
  /* Volume padrão: protocolo primeiro; senão, só se TODOS os tratamentos concordarem.
     Se divergem, fica 0 — cada tratamento já usa o seu, e um "padrão" inventado aqui
     seria aplicado justamente a quem não declarou nada. */
  var vols=(study.tratamentos||[]).map(function(t){ return _calcNum(t.volume); }).filter(function(n){ return n>0; });
  var uniforme=vols.length>0 && vols.every(function(n){ return n===vols[0]; });
  var resolvido=typeof calcVolumeDoEstudo==='function'?calcVolumeDoEstudo(study):null;
  var pv=resolvido?resolvido.valor:_calcNum((study.protocolo||{}).volumeCalda);
  return {
    parcelaComprimento:(p?p.comprimento:0),
    parcelaLargura:(p?p.largura:0),
    parcelas:Math.max(1,parseInt(study.numRepeticoes)||1),
    volumeCaldaLHa:(resolvido&&resolvido.ambiguo?0:pv>0?pv:(uniforme?vols[0]:0)),
    /* Drone a 10 L/ha e costal a 150 L/ha no mesmo estudo: não há volume geral,
       e não precisa haver — cada tratamento aplicado declarou o seu. */
    volumesPorTratamento:(typeof _calcVolumesPorTratamento==='function'?_calcVolumesPorTratamento(study, pv):null),
    volumeMortoMl:Math.max(0,_numBR(study.volumeMorto,0)),
    frascos:Math.max(1,Math.round(_numBR(study.numFrascos,1))||1),
    capacidadeFrascoL:Math.max(0,_numBR(study.capacidadeFrasco,0)),
    qid:(qid||null),
    drone:(typeof calcDroneConfigDe==='function'?calcDroneConfigDe(qid,study.id):{}),
    origem:'estudo'
  };
}

/* Dá para calcular a partir do que está declarado? Sem parcela ou sem volume não dá:
   a área da parcela é o que transforma dose/ha em mililitro de frasco. Recusar aqui é
   melhor que gravar uma memória de zeros com cara de registro. */
function calcConfigCompleta(cfg){
  return !!(cfg && cfg.parcelaComprimento>0 && cfg.parcelaLargura>0 && (cfg.volumeCaldaLHa>0 || cfg.volumesPorTratamento));
}
/* Todo tratamento que leva calda tem volume próprio, sem ambiguidade? A
   testemunha sem dose não leva calda e não conta. */
function _calcVolumesPorTratamento(study, volDef){
  var trats=(study&&study.tratamentos)||[], n=0;
  for(var i=0;i<trats.length;i++){
    var t=trats[i]||{};
    if(t.testemunha && !(_calcNum(t.dose)>0)) continue;
    var r=(typeof calcVolumeDoTratamento==='function')?calcVolumeDoTratamento(t,volDef):null;
    var v=r?(r.ambiguo?0:r.valor):_calcNum(t.volume);
    if(!(v>0)) return false;
    n++;
  }
  return n>0;
}

/* A memória automática da aplicação. Derivada do estudo, marcada como derivada, e
   gravada só quando ainda não existe nenhuma — jamais por cima de uma conferida. */
/* Tratamento ligado a um item do banco — pelo item ou só pelo lote — é um
   produto só, qualquer que seja o nome: "Azoxistrobina + Ciproconazol SC
   Albaugh 02" com lote escolhido e sem itemId ainda virava dois componentes,
   o segundo sem dose, e a baixa era recusada (TESTE-RODADA-2212, 23/12). */
function _trataUmProduto(t){
  return !!(t && (t.itemId || (t.loteRef && t.loteRef.itemId)));
}
/* Memória gravada antes dessa correção: o tratamento ficou "não prepare" com
   "Sem dose ao lado" e nunca baixa. Refaz SÓ esse tratamento, com as mesmas
   entradas guardadas na memória; os outros ficam como estavam. A memória
   anterior vai para o histórico e a troca entra na trilha. Devolve os ids. */
function aplicacaoMemoriaCorrigeUmProduto(study, qid, ap){
  var mem=ap&&ap.memoriaCalculo, feitos=[];
  if(!mem||mem.contexto==='laboratorio'||!Array.isArray(mem.tratamentos)||!study) return feitos;
  var porId={}; (study.tratamentos||[]).forEach(function(t){ if(t&&t.id) porId[t.id]=t; });
  var alvo=mem.tratamentos.filter(function(r){
    var t=r&&porId[r.id];
    return t && r.liberado===false && !r.semPreparo && _trataUmProduto(t) &&
      !(Array.isArray(t.componentes)&&t.componentes.length) &&
      (r.avisos||[]).some(function(a){ return /^Sem dose ao lado/.test(String(a)); });
  });
  if(!alvo.length) return feitos;
  var cfg=Object.assign({}, mem.entradas||{}, {barra:mem.barra||null});
  var nova=null; try{ nova=calcMemoria(study, cfg); }catch(e){ return feitos; }
  if(!nova||nova.erro) return feitos;
  var antiga=JSON.parse(JSON.stringify(mem));
  alvo.forEach(function(r){
    var n=(nova.tratamentos||[]).filter(function(x){ return x&&x.id===r.id; })[0];
    if(!n||n.liberado!==true||n.erro) return;
    var i=mem.tratamentos.indexOf(r); mem.tratamentos[i]=n; feitos.push(r.id);
  });
  if(!feitos.length) return feitos;
  ap.memoriasAnteriores=(ap.memoriasAnteriores||[]); ap.memoriasAnteriores.push(antiga);
  mem.corrigidaEm=new Date().toISOString();
  try{
    logStudyAuditInObject(study,'aplicacao.memoriaCalculo',
      'Memória de cálculo da aplicação '+((ap.data&&typeof isoToBR==='function'&&isoToBR(ap.data))||ap.data||ap.id)+
      ' refeita para '+feitos.join(', ')+': produto do banco com "+" no nome lido como mistura sem dose. Mesmas entradas; a anterior fica no histórico.',
      {aplicacao:ap.id, origem:'corrigida', tratamentos:feitos});
  }catch(e){}
  return feitos;
}
function aplicacaoMemoriaAuto(study, qid, ap){
  if(!study || !ap) return null;
  if(ap.memoriaCalculo) return null;              /* já há registro: não se sobrescreve */
  /* §7.8 — dois motores, um pipeline. A categoria da quadra escolhe qual. */
  var ehLab=(typeof isQuadraLab==='function' && isQuadraLab(qid));
  /* Grânulos não têm calda nem pipeta: a receita do pote fica em ap.doseArena. */
  if(ehLab && typeof studyMetodo==='function' && studyMetodo(study, qid)==='granulado') return null;
  var cfg=ehLab?calcConfigDoEstudoLab(study, qid):calcConfigDoEstudo(study, qid);
  var completa=ehLab?calcConfigLabCompleta(cfg):calcConfigCompleta(cfg);
  if(!completa) return null;                      /* faltou dado declarado: não se inventa */
  var mem=ehLab?calcMemoriaLab(study, cfg):calcMemoria(study, cfg);
  if(!mem || mem.erro) return null;
  mem.origem='derivada';
  mem.derivadaDe='protocolo e cadastro do estudo';
  return mem;
}

function calcMemoria(study, cfg){
  var BC=window.BioCalculoCampo;
  if(!BC) return {erro:'O motor de cálculo não carregou.'};
  if(!study||!(study.tratamentos||[]).length) return {erro:'Estudo sem tratamentos cadastrados.'};
  cfg=cfg||{};

  /* A calibração da barra não é entrada do cálculo de calda — é registro paralelo, do
     equipamento, e carrega resultado além de entrada. Fica em campo próprio para que
     quem ler a memória não confunda "com que parcela calculei" com "que máquina medi". */
  var barra=cfg.barra||null;
  var entradas={};
  for(var ck in cfg){ if(ck!=='barra' && Object.prototype.hasOwnProperty.call(cfg,ck)) entradas[ck]=cfg[ck]; }

  var mem={
    motor:'BioCalculoCampo',
    motorVersao:(BC.VERSION||'?'),
    app:(typeof APP_VER!=='undefined'?APP_VER:null),
    geradoEm:Date.now(),
    iso:new Date().toISOString(),
    user:(typeof _currentUserName==='function'?(_currentUserName()||'Não identificado'):'Não identificado'),
    estudo:{id:study.id, codigo:(study.codigo||null), nome:(study.nome||null)},
    entradas:entradas,
    barra:barra,
    tratamentos:[]
  };

  (study.tratamentos||[]).forEach(function(t){
    var testemunha=!!t.testemunha;
    /* A memória é o registro BPL do preparo: é o papel que diz, três anos
       depois, com que número se calculou. Ela lia a unidade com o parser de
       TEXTO, que devolve 'L/ha' para qualquer dose escrita só com número —
       então gravava "L/ha" como se fosse dado do estudo, inclusive num estudo
       declarado em g/ha. Agora vale o que o estudo declarou. */
    var dunit=doseUnidadeDe(study,t.dose), dval=_calcNum(t.dose);
    if(dunit==='ppm') dunit=_calcDoseUnit(t.dose);
    var volumeResolvido=typeof calcVolumeDoTratamento==='function'?calcVolumeDoTratamento(t,cfg.volumeCaldaLHa):null;
    var vol=volumeResolvido?(volumeResolvido.ambiguo?0:volumeResolvido.valor):(t.volume?_calcNum(t.volume):cfg.volumeCaldaLHa);
    var reg={id:(t.id||null), produto:(t.produto||null), dose:(t.dose||null),
             /* O metodo vai gravado SEMPRE, divirja ou nao. Na tela ele so aparece
                quando informa; no registro, um calculo sem dizer com que maquina
                seria irreproduzivel tres anos depois. */
             metodo:((typeof tratMetodo==='function')?tratMetodo(study,(cfg.qid||null),t):null),
             doseUnidade:dunit, volumeCaldaLHa:vol, testemunha:testemunha,
             componentes:[], veiculo:null, caldaTotalMl:null, caldaTotalL:null,
             liquidosTotalMl:null, liquidosPct:null, liberado:false, avisos:[]};

    var _temDosePos=String(t.dose==null?'':t.dose).split('+').some(function(p){ return _calcNum(p)>0; }) ||
      (Array.isArray(t.componentes)&&t.componentes.some(function(c){ return c&&Number(c.valor)>0; }));
    /* Testemunha sem dose não gera calda — e isso é resultado, não falta de dado. */
    if(testemunha && !_temDosePos){
      reg.semPreparo=true;
      mem.tratamentos.push(reg);
      return;
    }

    /* Unidade não declarada: a memória registra a PENDÊNCIA. Gravar um preparo
       calculado com unidade adivinhada seria o pior dos dois mundos — a conta
       errada ganharia a autoridade de um registro assinado. */
    if(!dunit && _temDosePos && !(String(t.dose||'').indexOf('+')>=0)){
      if(/\bsementes?\s*\/\s*ha\b/i.test(String(t.dose))){
        reg.erro='Sementes/ha indica densidade de semeadura. Para calcular a calda, informe a dose do produto por área separadamente.';
      }else reg.erro='Unidade da dose não declarada no estudo. "'+String(t.dose||'').trim()+
               '" tanto pode ser L/ha quanto g/ha, e entre as duas há mil vezes de diferença. '+
               'Declare a unidade da dose no cadastro do estudo antes de preparar.';
      reg.liberado=false;
      mem.tratamentos.push(reg);
      return;
    }

    /* QUEM COMPLETA O COMPONENTE SEM UNIDADE É O ESTUDO. `doseUnidadeDe` lê a
       unidade do texto INTEIRO da dose, e num texto de mistura basta um vizinho
       escrever a sua para o componente que não escreveu nenhuma herdar aquela:
       em "1,5 L + 0,2", num estudo declarado em g/ha, o "0,2" virava 0,2 L/ha —
       mil vezes, e líquido no lugar de sólido. A auditoria da declaração já diz
       o contrário: "é ela que passa a completar toda dose escrita sem unidade". */
    /* Nome digitado igual ao de um produto do cadastro ("Azoxistrobina +
       Ciproconazol SC Albaugh 02") é um produto só, como com o vínculo: o "+"
       separava em duas partes com a dose inteira na primeira, e o tratamento
       saía "Não liberado" (testadores 26/12, D2). */
    var _nomeDeItem=false, _itensConhecidos=[];
    try{ if(t.produto&&String(t.produto).indexOf('+')>=0&&typeof itensLista==='function'&&typeof _itemChave==='function'){
      var _kN=_itemChave(t.produto);
      var _itensPlus=itensLista().filter(function(it){ return it&&it.nome&&String(it.nome).indexOf('+')>=0; });
      _nomeDeItem=!!_kN&&_itensPlus.some(function(it){ return _itemChave(it.nome)===_kN; });
      _itensConhecidos=_itensPlus.map(function(it){ return String(it.nome).trim(); }); } }catch(e){ _nomeDeItem=false; }
    var _fbUnidade=doseUnidadeDeclarada(study)||dunit;
    var mix=(Array.isArray(t.componentes)&&t.componentes.length&&BC.parseStructuredComponents)
      ? BC.parseStructuredComponents(t.componentes,_fbUnidade)
      : BC.parseComponents(t.produto, t.dose, _fbUnidade, {umProduto:!!(t.itemId||(t.loteRef&&t.loteRef.itemId)||_nomeDeItem),itensConhecidos:_itensConhecidos});
    var _compsCalc=mix.components||[];
    var _probs=mix.problems||[];
    if(testemunha && _compsCalc.length>1 && _compsCalc.some(function(c){ return c&&c.valor===0; }) && _compsCalc.some(function(c){ return c&&c.valor>0; })){
      _compsCalc=_compsCalc.filter(function(c){ return !(c&&c.valor===0&&!c.erro); });
      _probs=_probs.filter(function(p){ return !/^Dose "0(?:[.,]0+)?[^"]*" não é um número maior que zero\.$/.test(p); });
      mix.problems=_probs;
    }
    _probs.forEach(function(p){ reg.avisos.push(p); });

    var r;
    try{
      r=BC.calculateMixture({components:_compsCalc, carrier:(t.veiculo||'Água'),
        sprayVolume:vol, plotLength:cfg.parcelaComprimento, plotWidth:cfg.parcelaLargura,
        numPlots:cfg.parcelas, numBottles:cfg.frascos,
        deadVolumeMl:cfg.volumeMortoMl, bottleCapacity:cfg.capacidadeFrascoL,
        minimumOperatingMl:typeof calcDroneMinimum==='function'?calcDroneMinimum(study,t,cfg.drone||{},cfg.qid):0});
    }catch(e){
      reg.erro=(e&&e.message)||String(e);
      mem.tratamentos.push(reg);
      return;
    }

    (r.components||[]).forEach(function(c){
      reg.componentes.push({id:c.id||null, itemId:c.itemId||null,
        doseRef:c.doseRef||null, loteRef:c.loteRef||null,
        nome:c.nome, dose:c.dose, unidade:c.unidade,
        perFrasco:c.perBottle, total:c.total, unidadeMassa:c.unit,
        perHa:(c.perHa!=null?c.perHa:null), pctCalda:(c.pctCalda!=null?c.pctCalda:null)});
    });
    if(r.carrier) reg.veiculo={nome:r.carrier.nome, perFrasco:r.carrier.perBottle, total:r.carrier.total};
    if(r.sprayTotalMl!=null){ reg.caldaTotalMl=r.sprayTotalMl; reg.caldaTotalL=r.sprayTotalMl/1000; }
    reg.liquidosTotalMl=r.liquidTotalMl;
    reg.liquidosPct=r.liquidFractionPct;
    reg.liberado=!(mix.problems||[]).length&&!!r.canPrepare;
    if(typeof calcDroneResult==='function'){
      reg.drone=calcDroneResult(study,t,cfg.drone||{},r.sprayTotalMl,cfg);
      if(reg.drone){
        reg.aplicadoMl=r.appliedMl; reg.residualMl=r.residualMl;
        reg.adicionalMinimoMl=r.minimumAdditionMl;
        reg.liberado=reg.liberado&&reg.drone.minimumOperatingMl!==null&&!reg.drone.errors.length;
        reg.aplicacaoConferida=reg.drone.canApply;
        reg.avisos=reg.avisos.concat(reg.drone.errors,reg.drone.pending,reg.drone.warnings);
        if(reg.drone.minimumOperatingMl===null) reg.erro='Carga mínima inicial do drone não confirmada.';
      }
    }
    (r.warnings||[]).forEach(function(w){ reg.avisos.push(w); });
    if(!r.bottleCapacityOk) reg.avisos.push('A calda não cabe nos frascos informados. Mínimo: '+r.minBottles+' '+_nP(r.minBottles,'frasco','frascos')+'.');

    mem.tratamentos.push(reg);
  });
  return mem;
}

/* Texto para a área de transferência, derivado da memória — não um segundo cálculo. */
function calcMemoriaTexto(mem){
  if(!mem||mem.erro) return (mem&&mem.erro)||'';
  /* §7.8 — a memória de bancada tem outra receita (pote e pipeta, não parcela e
     frasco), então tem o seu próprio texto. A forma do registro é a mesma. */
  if(mem.contexto==='laboratorio') return calcMemoriaLabTexto(mem);
  var BC=window.BioCalculoCampo;
  function f(v,p){ return BC?(BC.formatSmartBR?BC.formatSmartBR(v,p==null?3:p):BC.formatBR(v,p==null?2:p)):String(v); }
  function a(v,u){ return BC&&BC.formatAmount?BC.formatAmount(v,u):(f(v)+' '+u); }
  var e=mem.entradas||{};
  var L=['CALCULADORA DE APLICAÇÃO — '+(mem.estudo.codigo||mem.estudo.nome||mem.estudo.id),
    'Parcela '+f(e.parcelaComprimento,1)+'×'+f(e.parcelaLargura,1)+' m · '+e.parcelas+
      ' '+_nP(+e.parcelas||0,'parcela','parcelas')+'/trat. · vol. morto '+f(e.volumeMortoMl,1)+' mL'+
      (e.capacidadeFrascoL>0?(' · frasco '+f(e.capacidadeFrascoL,1)+' L'):''),
    'Trat\tComponente\tDose\tPor frasco\tTotal\tCalda total'];
  mem.tratamentos.forEach(function(t){
    if(t.semPreparo){ L.push((t.id||'')+'\t'+(t.produto||'')+'\t'+(t.dose||'0')+'\t0\t0\t0'); return; }
    if(t.erro){ L.push((t.id||'')+'\t'+(t.produto||'')+'\t'+(t.dose||'')+'\t(erro)'); return; }
    t.componentes.forEach(function(c,i){
      var eq=(c.unidade==='%')?(' ('+a(c.perHa,c.unidadeMassa)+'/ha)')
            :(c.pctCalda!=null?(' ('+f(c.pctCalda,3)+' %)'):'');
      var un=(BC&&BC.doseUnitLabel)?BC.doseUnitLabel(c.unidade):c.unidade;
      L.push((i===0?(t.id||''):'')+'\t'+c.nome+'\t'+f(c.dose,c.unidade==='%'?6:3)+' '+un+eq+
        '\t'+a(c.perFrasco,c.unidadeMassa)+'\t'+a(c.total,c.unidadeMassa)+
        '\t'+(i===0?a(t.caldaTotalMl!=null?t.caldaTotalMl:t.caldaTotalL*1000,'mL'):''));
    });
    if(t.veiculo) L.push('\tCompletar com '+t.veiculo.nome+' até\tq.s.p.\t'+
      a((t.caldaTotalMl!=null?t.caldaTotalMl:t.caldaTotalL*1000)/(e.frascos||1),'mL')+'\t'+
      a(t.caldaTotalMl!=null?t.caldaTotalMl:t.caldaTotalL*1000,'mL')+'\t');
    if(t.liberado===false) L.push('\t⚠ NÃO PREPARAR antes de corrigir os alertas abaixo.');
    if(t.drone){
      L.push('\tDrone: '+t.drone.status+' · vazão requerida '+f(t.drone.requiredFlow)+' L/min · taxa pela medição '+f(t.drone.actualRate)+' L/ha');
      L.push('\tAplicado nas parcelas '+a(t.aplicadoMl,'mL')+' · residual previsto '+a(t.residualMl,'mL'));
    }
    (t.avisos||[]).forEach(function(w){ L.push('\t⚠ '+w); });
  });
  if(mem.barra){
    var b=mem.barra, r=b.resultado||{};
    L.push('');
    L.push((b.equipamento==='co2'?'COSTAL CO₂ E CALIBRAÇÃO':'SIDER E CALIBRAÇÃO')+' — '+b.equipamentoRotulo+' · '+b.metodo);
    L.push(b.bicos+' '+_nP(b.bicos,'bico','bicos')+' · espaçamento '+f(b.espacamentoM,2)+' m · largura '+f(r.larguraM,2)+
           ' m · '+f(b.velocidadeKmH,1)+' km/h · coleta de '+f(b.tempoColetaS,0)+' s'+(b.coletaEm?(' em '+(isoToBR(b.coletaEm)||b.coletaEm)):'')+
           (b.ponta?(' · ponta '+b.ponta):'')+(b.pressao?(' · '+b.pressao):''));
    L.push('Taxa-alvo '+f(b.taxaAlvoLHa,0)+' L/ha · vazão requerida '+f(r.vazaoRequeridaLMin,3)+
           ' L/min · coleta esperada por bico '+f(r.coletaEsperadaPorBicoMl,1)+' mL');
    L.push('Vazão medida '+f(r.vazaoMedidaLMin,3)+' L/min · taxa real '+f(r.taxaRealLHa,1)+
           ' L/ha · desvio '+f(r.desvioPct,1)+'% · CV '+f(r.cvPct,1)+
           '% · velocidade ideal '+f(r.velocidadeIdealKmH,2)+' km/h');
    if(r.caldaAlvoParcelaMl!=null){
      L.push('Por parcela: '+f(r.areaParcelaM2,3)+' m² · calda-alvo '+a(r.caldaAlvoParcelaMl,'mL')+
        (r.passadasPorParcela?(' · '+r.passadasPorParcela+' '+_nP(r.passadasPorParcela,'passada','passadas')+' · '+f(r.tempoPorPassadaS,2)+' s/passada'):
         (r.percursoEquivalenteM!=null?(' · percurso equivalente '+f(r.percursoEquivalenteM,2)+' m · '+f(r.tempoTotalParcelaS,2)+' s'):'')));
    }
    if(b.leituras&&b.leituras.bicos){
      L.push('Bico\t1ª(mL)\t2ª(mL)\t3ª(mL)\tMédia(mL)');
      b.leituras.bicos.forEach(function(lin,i){
        L.push((i+1)+'\t'+lin.join('\t')+'\t'+f((r.mediasPorBicoMl||[])[i],1));
      });
    }else if(b.leituras&&b.leituras.barra){
      L.push('Coleta da barra\t'+b.leituras.barra.join('\t'));
    }
    L.push('Critérios: tolerância de taxa ±'+f(b.toleranciaPct,1)+'% · limite de CV '+f(b.cvLimitePct,1)+'%');
    (b.avisos||[]).forEach(function(a){ L.push('  '+a); });
    L.push('Motor da calibração: '+b.motor+' '+b.motorVersao);
  }
  L.push('');
  L.push('Motor '+mem.motor+' '+mem.motorVersao+' · gerado em '+
         (function(){ try{ return new Date(mem.geradoEm).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}); }catch(_){ return mem.iso; } })()+
         ' por '+mem.user);
  return L.join('\n');
}

function calcMemoriaLabTexto(mem){
  if(!mem||mem.erro)return (mem&&mem.erro)||'';
  var LB=window.BioCalculoLab,f=LB?LB.fmtVivo:String,e=mem.entradas||{};
  var L=['CALCULADORA DE BANCADA — '+(mem.estudo.codigo||mem.estudo.nome||mem.estudo.id),
    'Pote '+f(LB.parseNum(e.volumeMl))+' mL · '+(e.doseModo==='ppm'?'concentração em mg/L (ppm neste módulo)':'dose de campo')];
  mem.tratamentos.forEach(function(t){
    L.push('');L.push((t.id||'')+' · '+(t.produto||'')+' · '+(t.dose==null?'':t.dose));
    if(t.semPreparo){L.push('Testemunha sem aplicação: não preparar.');return;}
    if(t.erro||t.impossivel){L.push('RECEITA NÃO LIBERADA: '+(t.erro||'Preparo inviável.'));return;}
    /* Também lê memórias históricas anteriores à lista de componentes. */
    var comps=t.componentes&&t.componentes.length?t.componentes:[t];
    comps.forEach(function(c){
      L.push((c.nome||t.produto||'Produto')+': '+(c.acao==='pesar'?'PESAR '+f(c.massaMg)+' mg':'PIPETAR '+f(c.produtoUl)+' µL'));
      if(c.alvoPpm!=null)L.push('Alvo: '+f(c.alvoPpm)+' mg/L de i.a.');
      if(c.fonteValor!=null)L.push('Teor da fonte: '+f(c.fonteValor)+' '+c.fonteUnidade);
      else if(c.fontePpm!=null)L.push('Concentração da fonte: '+f(c.fontePpm)+' mg/L');
      if(c.concentracaoPct!=null)L.push('Concentração: '+f(c.concentracaoPct)+' % '+c.concentracaoBase);
      if(c.sugestaoMae)L.push(c.sugestaoMae.msg);
      (c.avisos||[]).forEach(function(a){L.push('⚠ '+(a.msg||a));});
    });
    L.push('COMPLETAR com '+(t.veiculo||'solvente')+' até '+f(t.volumePoteMl||LB.parseNum(e.volumeMl))+' mL de volume final.');
    if(!(t.componentes&&t.componentes.length))(t.avisos||[]).forEach(function(a){L.push('⚠ '+a);});
  });
  L.push('');L.push('Motor '+mem.motor+' '+mem.motorVersao+' · '+mem.iso+' · '+mem.user);
  return L.join('\n');
}

/* ----- Gravar a memória numa aplicação do estudo ----- */
function calcAplicacoesDoEstudo(){
  var st=(typeof _calcStudy==='function')?_calcStudy():null;
  if(!st) return [];
  return (st.aplicacoes||[]).slice().sort(function(a,b){
    return String(b.data||'').localeCompare(String(a.data||''));
  });
}

function calcGravarMemoria(){
  var st=(typeof _calcStudy==='function')?_calcStudy():null;
  if(!st){ alert('Nenhum estudo selecionado.'); return; }
  if(typeof estudoFinalizado==='function' && estudoFinalizado(st)){
    alert('Este estudo está finalizado. Reabra-o antes de gravar um novo cálculo.');
    return;
  }
  var sel=document.getElementById('calcMemAlvo');
  var aid=sel?sel.value:'';
  if(!aid){ alert('Escolha em qual aplicação gravar o cálculo.'); return; }
  var ap=(st.aplicacoes||[]).filter(function(a){ return a.id===aid; })[0];
  if(!ap){ alert('Não encontrei essa aplicação.'); return; }

  var mem=calcMemoria(st, _calcConfigAtual());
  if(mem.erro){ alert(mem.erro); return; }

  /* Já há cálculo gravado: mostra o antes e o depois e pede o motivo
     (escolha 10 do Victor, 27/12). */
  if(ap.memoriaCalculo){
    var dif=calcMemoriaDiferencas(ap.memoriaCalculo,mem);
    _formulario({titulo:'Refazer o cálculo gravado', ok:'Gravar novo cálculo',
      sub:'Aplicação de '+((ap.data&&isoToBR(ap.data))||'sem data')+'. O cálculo anterior fica no histórico.',
      texto:dif.length?('Antes → depois:\n• '+dif.slice(0,12).join('\n• ')+(dif.length>12?('\n• … e mais '+(dif.length-12)):'')):'Nenhum valor muda.',
      campos:[{id:'motivo',rotulo:'Motivo',tipo:'textarea',obrigatorio:true}]},
      function(v){ _calcGravarMemoriaEm(st,ap,mem,v.motivo,dif); return ''; });
    return;
  }
  _calcGravarMemoriaEm(st,ap,mem,'',[]);
}
/* O que muda entre a memória gravada e a nova: as entradas e, por tratamento, a
   dose, a calda e o total de cada produto. */
function calcMemoriaDiferencas(antes,depois){
  var BC=window.BioCalculoCampo, L=[];
  var f=function(v){ return (v==null||v==='')?'—':(typeof v==='number'?(BC&&BC.formatSmartBR?BC.formatSmartBR(v,4):String(v).replace('.',',')):String(v)); };
  /* A conta refeita repete o valor a menos do arredondamento do computador. */
  var ig=function(a,b){ if(a==null||a==='') a=null; if(b==null||b==='') b=null; return a===b||(typeof a==='number'&&typeof b==='number'&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b))); };
  var cmp=function(r,a,b,u){ if(!ig(a,b)) L.push(r+': '+f(a)+' → '+f(b)+(u?(' '+u):'')); };
  var ea=(antes&&antes.entradas)||{}, eb=(depois&&depois.entradas)||{};
  [['parcelaComprimento','Comprimento da parcela','m'],['parcelaLargura','Largura da parcela','m'],['parcelas','Parcelas por tratamento',''],
   ['volumeCaldaLHa','Volume de calda','L/ha'],['volumeMortoMl','Volume morto','mL'],['frascos','Frascos',''],['capacidadeFrascoL','Capacidade do frasco','L']]
    .forEach(function(x){ cmp(x[1],ea[x[0]],eb[x[0]],x[2]); });
  var A=(antes&&antes.tratamentos)||[], B=(depois&&depois.tratamentos)||[], por=function(l,id){ return l.filter(function(t){ return t&&t.id===id; })[0]; };
  var dose=function(t){ return [t.produto,t.dose].filter(Boolean).join(' · ')||'—'; };
  B.forEach(function(t){
    var o=por(A,t.id); if(!o){ L.push(t.id+': entra ('+dose(t)+')'); return; }
    cmp(t.id,dose(o),dose(t),'');
    cmp(t.id+', volume de calda',o.volumeCaldaLHa,t.volumeCaldaLHa,'L/ha');
    cmp(t.id+', calda total',o.caldaTotalMl!=null?o.caldaTotalMl:(o.caldaTotalL!=null?o.caldaTotalL*1000:null),t.caldaTotalMl,'mL');
    var tot=function(c){ return f(c.total)+' '+(c.unidadeMassa||''); }, vistos={};
    (t.componentes||[]).forEach(function(c){
      var a=(o.componentes||[]).filter(function(x,i){ return x&&!vistos[i]&&x.nome===c.nome&&(vistos[i]=1); })[0];
      if(!a) L.push(t.id+', '+c.nome+': — → '+tot(c));
      else if(!ig(a.total,c.total)||a.unidadeMassa!==c.unidadeMassa) L.push(t.id+', '+c.nome+': '+tot(a)+' → '+tot(c));
    });
    (o.componentes||[]).forEach(function(x,i){ if(x&&!vistos[i]) L.push(t.id+', '+x.nome+': '+tot(x)+' → —'); });
    if(!!o.erro!==!!t.erro) L.push(t.id+': '+(t.erro?'passa a não calcular':'passa a calcular'));
  });
  A.forEach(function(o){ if(o&&!por(B,o.id)) L.push(o.id+': sai ('+dose(o)+')'); });
  var ta=((antes&&antes.barra&&antes.barra.resultado)||{}).taxaRealLHa, tb=((depois&&depois.barra&&depois.barra.resultado)||{}).taxaRealLHa;
  cmp('Taxa real da barra',ta,tb,'L/ha');
  return L;
}
function _calcGravarMemoriaEm(st,ap,mem,motivo,dif){
  var aid=ap.id;
  /* Regravar não apaga o anterior: a memória antiga vira histórico. Um cálculo
     refeito depois de mudar a parcela é informação, não correção silenciosa. */
  if(ap.memoriaCalculo){
    ap.memoriasAnteriores=(ap.memoriasAnteriores||[]);
    ap.memoriasAnteriores.push(ap.memoriaCalculo);
  }
  /* Gravada pela calculadora: alguém olhou os números e mandou gravar. É o que
     distingue esta da memória derivada automaticamente ao salvar a aplicação. */
  mem.origem='conferida';
  ap.memoriaCalculo=mem;
  ap._ts=_agoraTS(ap._ts);
  /* §7.3 — o perfil se APRENDE aqui, de uma calibração que já foi julgada boa o
     bastante para ser gravada. Só a configuração; as leituras nunca. */
  try{ if(mem.barra) perfilEquipGravar(mem.barra); }catch(e){}
  try{ if(typeof calcDroneAprender==='function') calcDroneAprender(mem); }catch(e){}

  /* A linha da trilha antes de salvar: depois, ela só ia no salvamento seguinte. */
  var quando=((ap.data&&isoToBR(ap.data))||ap.data||aid);
  try{
    if(typeof logStudyAuditInObject==='function')
      logStudyAuditInObject(st,'aplicacao.memoriaCalculo',
        motivo?('Cálculo de calda refeito na aplicação '+quando+'. '+(dif.length?('Antes → depois: '+dif.join('; ')):'Nenhum valor mudou')+'. Motivo: '+motivo)
              :('Cálculo de calda gravado na aplicação '+quando),
        {aplicacao:aid, motor:mem.motor, motorVersao:mem.motorVersao, motivo:motivo||null});
  }catch(e){}
  try{ save(); }catch(e){}
  try{ if(typeof _stxToast==='function') _stxToast('✓ Cálculo gravado na aplicação de '+quando+(ap.hora?' '+ap.hora:'')); }catch(e){}
  _calcMemSync();
  _calcRefazFicha();
}
/* A ficha do estudo fica aberta atrás da calculadora. Sem refazer, o cartão da
   aplicação mostrava a memória antiga e o aviso de baixa diferente só aparecia
   ao sair do estudo e voltar. A posição da rolagem é mantida. */
function _calcRefazFicha(){
  try{
    var tit=document.querySelector('.fp-tit');
    if(!tit||!_calcSel||curV!==_calcSel.qid||curSid!==_calcSel.sid) return;
    var rol=tit.parentElement;
    while(rol&&rol.scrollHeight<=rol.clientHeight+1) rol=rol.parentElement;
    var y=rol?rol.scrollTop:0;
    openStudyDetail(curV,curSid);
    if(rol) rol.scrollTop=y;
  }catch(e){}
}

/* Estado do bloco de gravação, relido a cada render. */
/* A escolha da aplicação fica: o bloco é refeito a cada tecla da calculadora,
   e o seletor voltava para a primeira aplicação, e o cálculo ia para a
   aplicação errada (testadores 26/12, B2). */
var _calcMemAlvoSel=null;
function _calcMemSync(){
  var box=document.getElementById('calcMemBox');
  if(!box) return;
  var sel=document.getElementById('calcMemAlvo'); if(sel&&sel.value) _calcMemAlvoSel=sel.value;
  box.innerHTML=calcMemoriaBoxHtml();
  var novo=document.getElementById('calcMemAlvo');
  if(novo&&novo.options&&_calcMemAlvoSel&&Array.prototype.some.call(novo.options,function(o){ return o.value===_calcMemAlvoSel; })) novo.value=_calcMemAlvoSel;
}

function calcMemoriaBoxHtml(){
  var aps=calcAplicacoesDoEstudo();
  var h='<div class="calc-memh">Memória de cálculo</div>';
  if(!aps.length){
    return h+'<div class="calc-memmsg">O estudo ainda não tem aplicação cadastrada. '+
           'Crie a aplicação para poder gravar o cálculo nela.</div>';
  }
  var opts=aps.map(function(a){
    var rot=(typeof isoToBR==='function'?(isoToBR(a.data)||a.data||'sem data'):(a.data||'sem data'));
    if(a.bbch) rot+=' · BBCH '+a.bbch;
    if(a.memoriaCalculo) rot+='  ✓';
    return '<option value="'+esc(a.id)+'">'+esc(rot)+'</option>';
  }).join('');
  h+='<div class="calc-memrow"><select id="calcMemAlvo" onchange="_calcMemAlvoSel=this.value">'+opts+'</select>'+
     '<button type="button" onclick="calcGravarMemoria()">Gravar nesta aplicação</button></div>';
  var jaTem=aps.filter(function(a){ return !!a.memoriaCalculo; }).length;
  h+='<div class="calc-memmsg">'+
     (jaTem?(jaTem+' de '+aps.length+' '+_nP(aps.length,'aplicação','aplicações')+' com cálculo gravado.'):'Grave o cálculo na aplicação para guardar o preparo usado.')+'</div>';
  return h;
}

/* Leitura da memória gravada, para a ficha da aplicação e para o relatório. */
function aplicacaoMemoriaResumo(ap){
  var m=ap&&ap.memoriaCalculo;
  if(!m) return null;
  var n=(m.tratamentos||[]).filter(function(t){ return !t.semPreparo && !t.erro; }).length;
  return {quando:m.iso, user:m.user, motor:m.motor+' '+m.motorVersao,
          tratamentos:n, refeito:((ap.memoriasAnteriores||[]).length||0),
          /* Calda gravada sem calibração é meio registro — a ficha da aplicação
             precisa poder dizer qual das duas está ali. */
          barra:(m.barra?{equipamento:m.barra.equipamentoRotulo,
                          taxaRealLHa:(m.barra.resultado||{}).taxaRealLHa,
                          desvioPct:(m.barra.resultado||{}).desvioPct,
                          cvPct:(m.barra.resultado||{}).cvPct}:null)};
}

/* ===================== BAIXA EM LOTE AO REGISTRAR A APLICAÇÃO =====================
   O app já sabia as duas pontas e não ligava uma na outra. A memória de cálculo
   diz quanto de cada componente foi preparado; o tratamento aponta para o lote de
   onde o material saiu; o lote tem saldo somado de eventos imutáveis. Faltava o
   fio: registrar a aplicação não mexia no estoque, então para o saldo bater era
   preciso ir à tela do item e digitar a mesma quantidade de novo. Ninguém digita
   duas vezes — e a cadeia de custódia ficava furada justamente no ponto em que o
   material vira ensaio.

   A ARITMÉTICA NÃO MORA AQUI. Conversão de unidade, saldo e recusas são de
   `vendor/consumo-core.js`; o app faz o que só ele pode fazer — ler os lotes,
   gravar o evento e mostrar o que aconteceu.

   QUATRO REGRAS, e todas existem para o registro não mentir:

   1. NUNCA BLOQUEIA A APLICAÇÃO. A pulverização aconteceu. Se o lote não tem
      saldo, ou a unidade não converte, a baixa não sai — a aplicação sai, com o
      aviso junto. Perder o registro do que foi aplicado por causa do estoque
      seria trocar o dado importante pelo secundário.
   2. NUNCA BAIXA DUAS VEZES. Cada baixa é gravada em `ap.consumos` com a chave
      tratamento|componente|lote. Salvar a aplicação de novo não repete nada, e
      receita ou lote trocado depois da baixa vira aviso, não baixa nova.
   3. ORIGEM VAI MARCADA. O evento nasce `derivada`, e sabe de que aplicação
      veio. Um consumo automático que se pareça com um lançamento conferido à mão
      apagaria a diferença entre o que o app concluiu e o que alguém confirmou.
   4. LOTE VENCIDO É BAIXADO E MARCADO. O material foi usado; calar isso
      reescreveria o ensaio. */

function _consumoNucleo(){
  return (typeof window!=='undefined' && window.ConsumoCore)?window.ConsumoCore:null;
}
/* Leitura não cria campo: uma aplicação que nunca baixou lote nenhum não precisa
   carregar um `consumos:[]` vazio para sempre, no aparelho e na nuvem. */
function aplicacaoConsumos(ap){
  return (ap && Array.isArray(ap.consumos)) ? ap.consumos : [];
}

/* Os lotes que este preparo referencia, do jeito que o motor precisa vê-los:
   saldo já somado, validade e situação.

   A MEMÓRIA ENTRA NA BUSCA, não só o tratamento. Desde o motor de calda 1.1.0 o
   componente gravado carrega o lote que estava valendo na hora do preparo, e o
   tratamento pode ter sido reeditado depois. Procurar só no tratamento faria uma
   baixa legítima ser recusada com "o lote não existe mais" — quando ele existe,
   e é justamente o que foi usado. */
function _consumoLotesDoEstudo(study, ap){
  var lotes={}, refs=[];
  (((study||{}).tratamentos)||[]).forEach(function(t){
    if(t&&t.loteRef) refs.push(t.loteRef);
    ((t&&t.componentes)||[]).forEach(function(c){ if(c&&c.loteRef) refs.push(c.loteRef); });
  });
  ((((ap||{}).memoriaCalculo)||{}).tratamentos||[]).forEach(function(t){
    ((t&&t.componentes)||[]).forEach(function(c){ if(c&&c.loteRef) refs.push(c.loteRef); });
  });
  refs.forEach(function(r){
    if(!r||!r.loteId||lotes[r.loteId]) return;
    var l=null;
    try{ l=itemLotePorId(r.itemId, r.loteId); }catch(e){}
    if(!l) return;
    lotes[r.loteId]={id:l.id, codigo:l.codigo, unidade:l.unidade,
                     saldo:itemLoteSaldo(l), validade:(l.validade||''),
                     situacao:(l.situacao||'ativo')};
  });
  return lotes;
}

/* O plano: o que baixar, o que se recusa a baixar e por quê. Não escreve nada —
   serve tanto para executar quanto para a tela explicar o que aconteceu. */
function consumoPlanoDaAplicacao(study, ap){
  var C=_consumoNucleo();
  if(!C||!study||!ap||!ap.memoriaCalculo) return null;
  var trats=((study.tratamentos)||[]).map(function(t){
    return {id:t.id, loteRef:(t.loteRef||null),
            componentes:((t.componentes)||[]).map(function(c){
              return {id:c.id, nome:c.nome, loteRef:(c.loteRef||null)};
            })};
  });
  return C.planejar({memoria:ap.memoriaCalculo, tratamentos:trats,
                     lotes:_consumoLotesDoEstudo(study, ap), data:(ap.data||''),
                     jaRegistrados:aplicacaoConsumos(ap).map(function(x){ return x.chave; }),
                     jaConsumos:aplicacaoConsumos(ap)});
}

/* Executa o plano. Devolve o que efetivamente foi gravado — e guarda na própria
   aplicação tanto as baixas quanto as recusas, porque um aviso que só existe no
   instante do salvamento não é registro, é notificação. */
function aplicacaoBaixarLotes(study, qid, ap){
  var plano=null, _memCorr=[];
  try{ _memCorr=aplicacaoMemoriaCorrigeUmProduto(study, qid, ap); }catch(e){}
  try{ plano=consumoPlanoDaAplicacao(study, ap); }catch(e){ return null; }
  if(!plano) return null;

  var feitas=[], erros=[];
  plano.baixas.forEach(function(b){
    var obs='Aplicação de '+((typeof isoToBR==='function'&&isoToBR(ap.data))||ap.data||'')+
            ' · '+(study.codigo||study.nome||study.id)+' · tratamento '+(b.tratamentoId||'?');
    if(b.vencido) obs+=' · ATENÇÃO: lote vencido em '+
      ((typeof isoToBR==='function'&&isoToBR(b.validade))||b.validade)+' na data da aplicação';
    var r=null;
    try{
      r=itemLoteEvento(b.itemId, b.loteId, {
        tipo:'consumo', quantidade:b.quantidade, unidade:b.unidade, em:(ap.data||''),
        estudoId:study.id, tratamentoId:(b.tratamentoId||''), componenteId:(b.componenteId||''),
        aplicacaoId:ap.id, origemRegistro:'derivada', destino:(study.codigo||study.nome||''), obs:obs});
    }catch(e){ r={erro:(e&&e.message)||'Falha ao registrar o consumo.'}; }
    if(!r || r.erro){ erros.push({chave:b.chave, nome:b.nome, tratamentoId:b.tratamentoId,
                                  causa:'gravacao', motivo:(r&&r.erro)||'Falha ao registrar o consumo.'}); return; }
    feitas.push({chave:b.chave, itemId:b.itemId, loteId:b.loteId, codigo:b.codigo,
                 tratamentoId:b.tratamentoId, componenteId:b.componenteId, nome:b.nome,
                 quantidade:b.quantidade, unidade:b.unidade,
                 quantidadeOriginal:b.quantidadeOriginal, unidadeOriginal:b.unidadeOriginal,
                 eventoId:(r.evento&&r.evento.id)||null, saldoApos:r.saldo,
                 vencido:!!b.vencido, validade:(b.validade||null),
                 origem:'derivada', em:Date.now()});
  });

  if(feitas.length){
    if(!Array.isArray(ap.consumos)) ap.consumos=[];
    feitas.forEach(function(f){ ap.consumos.push(f); });
    try{
      logStudyAuditInObject(study,'Baixa em lote',
        feitas.length+' '+_nP(feitas.length,'consumo registrado','consumos registrados')+' a partir da memória de cálculo da aplicação '+
        ((ap.data&&isoToBR(ap.data))||ap.data||ap.id),
        {aplicacao:ap.id, origem:'derivada', lotes:feitas.map(function(f){ return f.codigo; }).join(', ')});
    }catch(e){}
  }

  /* As recusas ficam gravadas: quem abrir a aplicação amanhã precisa ver que a
     baixa não saiu, e por quê, sem depender de ter estado na tela na hora. */
  var avisos=plano.recusas.concat(erros, plano.semPreparo||[]).map(function(r){
    return {chave:r.chave, tratamentoId:r.tratamentoId, nome:r.nome, causa:r.causa,
            motivo:r.motivo, em:Date.now()};
  });
  if(avisos.length) ap.consumoAvisos=avisos; else if(ap.consumoAvisos) delete ap.consumoAvisos;

  return {feitas:feitas, avisos:avisos, plano:plano, memoriaCorrigida:_memCorr};
}

/* Bloco no cartão da aplicação. Silencioso quando não há lote nenhum vinculado —
   lote é opcional, e cobrar por um que ninguém cadastrou seria ruído. */
/* BAIXA DIFERENTE DA MEMÓRIA (Victor, 23/12, R8): a quantidade baixada de cada
   componente é conferida contra a que a memória de cálculo da aplicação manda
   hoje. Diferença acima de 1% (ou 0,05 na unidade) vira aviso no cartão; o dado
   é acertado pela pessoa, no lote. Só compara a mesma chave e a mesma unidade. */
function consumoDivergencias(study, ap){
  var C=_consumoNucleo(), cons=aplicacaoConsumos(ap);
  if(!C||!study||!ap||!ap.memoriaCalculo||!cons.length) return [];
  var trats=((study.tratamentos)||[]).map(function(t){
    return {id:t.id, loteRef:(t.loteRef||null),
            componentes:((t.componentes)||[]).map(function(c){ return {id:c.id, nome:c.nome, loteRef:(c.loteRef||null)}; })};
  });
  var pl=null;
  try{ pl=C.planejar({memoria:ap.memoriaCalculo, tratamentos:trats, lotes:_consumoLotesDoEstudo(study, ap), data:(ap.data||''), jaRegistrados:[]}); }catch(e){ return []; }
  var esp={}; ((pl&&pl.baixas)||[]).forEach(function(b){ if(b&&b.chave) esp[b.chave]=b; });
  var out=[];
  cons.forEach(function(c){
    var b=c&&c.chave&&esp[c.chave]; if(!b) return;
    if(String(b.unidade||'')!==String(c.unidade||'')) return;
    var q=+c.quantidade, e=+b.quantidade; if(!isFinite(q)||!isFinite(e)) return;
    if(Math.abs(q-e)>Math.max(0.01*Math.abs(e),0.05))
      out.push({tratamentoId:c.tratamentoId||b.tratamentoId||'', nome:c.nome||b.nome||'', baixado:q, memoria:e, unidade:c.unidade||''});
  });
  return out;
}
function consumoBlocoHtml(ap, study){
  var cons=aplicacaoConsumos(ap), avisos=(ap&&ap.consumoAvisos)||[];
  if(!cons.length && !avisos.length) return '';
  var _div=[]; try{ if(study) _div=consumoDivergencias(study, ap); }catch(e){}
  var h='<div class="lote-bloco"><div class="jan-t">Baixa em lote</div>';
  if(cons.length){
    h+='<div class="jan-resumo">'+esc(cons.length+' baixa'+(cons.length===1?'':'s')+' registrada'+(cons.length===1?'':'s'))+'</div>';
    h+='<div class="jan-det">'+cons.map(function(c){
      return esc((c.nome||'—')+' · '+String(c.quantidade).replace('.',',')+' '+(c.unidade||'')+
                 ' do lote '+(c.codigo||'')+(c.saldoApos!=null?(' · restam '+String(c.saldoApos).replace('.',',')+' '+(c.unidade||'')):''))+
             (c.vencido?' <b class="lote-venc">⚠ lote vencido na data da aplicação</b>':'');
    }).join('<br>')+'</div>';
  }
  if(avisos.length){
    h+='<div class="jan-cob">⚠ '+avisos.map(function(a){
      return esc((a.nome?(a.nome+': '):'')+(a.motivo||''));
    }).join('<br>⚠ ')+'</div>';
    /* `repetida`: a receita ou o lote mudou depois da baixa. Reconferir não muda nada. */
    if(avisos.some(function(a){ return a.causa!=='repetida'; })) h+='<div class="jan-pe">Nada foi baixado nesses casos. Corrija no banco de itens e toque em conferir.</div>';
    if(avisos.some(function(a){ return a.causa==='repetida'; })) h+='<div class="jan-pe">Se o lote usado foi outro, acerte os dois lotes no banco de itens (ajuste com motivo).</div>';
  }
  if(_div.length){
    var _br=function(x){ return String(Math.round(x*100)/100).replace('.',','); };
    h+='<div class="jan-cob">⚠ Baixa diferente da memória de cálculo: '+_div.map(function(d){
      return esc((d.tratamentoId?d.tratamentoId+' · ':'')+d.nome+' '+_br(d.baixado)+' '+d.unidade+' baixados; memória '+_br(d.memoria)+' '+d.unidade);
    }).join('; ')+'. Acerte no lote (ajuste com motivo).</div>';
  }
  if(cons.length) h+='<div class="jan-pe">Derivada da memória de cálculo · o estorno, se for preciso, é um ajuste no lote</div>';
  return h+'</div>';
}

/* Botão de reconferir: útil quando a recusa foi de saldo e o lote acabou de ser
   reposto. Nunca refaz o que já está feito — a chave impede. */
function consumoConferir(qid, sid, apid){
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  var ap=study&&(study.aplicacoes||[]).filter(function(a){return a.id===apid;})[0];
  if(!study||!ap) return;
  if(typeof _bloqueadoPorFinalizacao==='function' && _bloqueadoPorFinalizacao(qid,sid)) return;
  var r=aplicacaoBaixarLotes(study, qid, ap);
  if(r&&r.feitas.length){
    ap._ts=_agoraTS(ap._ts);
    try{ save(); }catch(e){}
    if(typeof _stxToast==='function') _stxToast('✓ '+r.feitas.length+' '+_nP(r.feitas.length,'baixa registrada','baixas registradas')+'');
  }else if(typeof _stxToast==='function'){
    _stxToast((r&&r.avisos.length)?r.avisos[0].motivo:'Nada novo para baixar.');
  }
  try{ openStudyDetail(qid,sid); }catch(e){}
}
