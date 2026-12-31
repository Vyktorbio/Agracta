/* ============================================================================
   ArmCore — o ensaio do Agracta no jeito que o ARM (GDM Solutions) recebe
   ----------------------------------------------------------------------------
   O pedido era "exportar em EDE". O EDE não tem especificação pública: o
   próprio ARM monta o arquivo a partir de tabelas de definição (.tbe) que vêm
   dentro do programa, e a GDM, na página de perguntas frequentes do ARM, chama
   o EDE de formato obsoleto. Inventar um .ede a partir de palpite daria um
   arquivo que o ARM recusa, ou pior, aceita errado.

   O que a GDM documenta é COLAR dados de planilha na tela de avaliações do
   ARM ("Entering Trial Data into ARM"): o bloco leva uma coluna com o título
   "Plot", e o ARM casa cada linha com a parcela certa, em qualquer ordem. Com
   "Plot" e "Trt" juntos numa coluna vazia, o ARM percebe que a randomização é
   outra e oferece atualizar o croqui. É esse o caminho deste motor.

   A planilha sai com seis abas:
     Leia-me     o passo a passo no ARM
     Colar no ARM   Plot, Trt e uma coluna por avaliação × variável
     Cabeçalhos  os campos do cabeçalho de cada coluna (data, BBCH, unidade,
                 código EPPO da cultura e do alvo), na mesma ordem
     Parcelas    Plot, Trt e Rep em ordem de campo (a randomização)
     Tratamentos e Aplicações  para conferir com as tabelas do ARM
     Ensaio      a descrição do local e do delineamento

   QUATRO REGRAS
   1. PLOT É NÚMERO DO ARM. O ARM numera as parcelas por repetição: 101, 102…
      na primeira, 201, 202… na segunda, na ordem do campo. O código de campo
      do Agracta ("3B") vai junto, numa coluna própria, para ninguém perder a
      correspondência.
   2. CÓDIGO DO ARM SÓ QUANDO HÁ CERTEZA. Rating Type e unidade saem como
      SUGESTÃO apenas nos casos claros (severidade, incidência, controle,
      fitotoxicidade, %); o resto fica em branco para a pessoa escolher na
      lista do ARM. Código EPPO só sai se a tabela conferida o tem.
   3. AUSENTE É VAZIO. Parcela sem nota fica sem valor, nunca zero.
   4. MOTOR PURO. Sem DOM, sem Firebase: recebe o ensaio já lido e devolve as
      abas como matrizes. Por isso o teste roda no Node.
   ============================================================================ */
(function(root){
  'use strict';

  var VERSAO='1.0.0';

  function txt(v){
    var s=String(v==null?'':v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'').trim();
    if(s.length>32767) return s.slice(0,32700)+' … [cortado: '+s.length+' caracteres]';
    return s;
  }
  function num(v){
    if(typeof v==='number') return isFinite(v)?v:null;
    var t=txt(v).replace(/\s/g,'').replace(',','.');
    if(t===''||!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return null;
    var n=parseFloat(t); return isFinite(n)?n:null;
  }
  function semAcento(s){ s=txt(s); return (s.normalize?s.normalize('NFD').replace(/[̀-ͯ]/g,''):s).toLowerCase(); }

  /* Data ISO (aaaa-mm-dd) -> célula de data do Excel. Número de série, e não
     objeto Date: o Date passa pelo fuso do aparelho e, em UTC-3, a meia-noite
     de 12/03 vira 11/03 21h na planilha. */
  function serialExcel(iso){
    var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(txt(iso));
    if(!m) return null;
    var ms=Date.UTC(+m[1],+m[2]-1,+m[3]);
    if(!isFinite(ms)) return null;
    return Math.round(ms/86400000)+25569;
  }
  function celData(iso){
    var s=serialExcel(iso);
    return s==null?(txt(iso)||null):{t:'n',v:s,z:'dd/mm/yyyy'};
  }

  /* Número da parcela no ARM: centena = repetição, unidade = posição no campo
     dentro dela. Repetição com mais de 99 parcelas passa para milhar. */
  function numerarParcelas(parcelas){
    var porRep={}, maior=0;
    (parcelas||[]).forEach(function(p){ var r=parseInt(p.rep,10)||1; porRep[r]=(porRep[r]||0)+1; if(porRep[r]>maior) maior=porRep[r]; });
    var base=maior>99?1000:100, pos={};
    return (parcelas||[]).map(function(p){
      var r=parseInt(p.rep,10)||1; pos[r]=(pos[r]||0)+1;
      return Object.assign({},p,{plot:r*base+pos[r], rep:r});
    });
  }

  /* SUGESTÕES de cabeçalho. Só os casos sem ambiguidade. */
  function sugerirRatingType(nome,tipo){
    var n=semAcento(nome);
    if(/fitotox|fitotoxic|injuria|seletividade|phyto/.test(n)) return 'PHYGEN';
    if(/efic|controle|control/.test(n)) return 'CONTRO';
    if(/incid/.test(n)) return 'PESINC';
    if(/sever/.test(n)) return 'PESSEV';
    return '';
  }
  function sugerirUnidade(tipo,escalaModo){
    if(tipo==='pct'||tipo==='razao') return '%';
    if(tipo==='escala') return escalaModo==='nota'?'':'%';
    return '';
  }
  /* Medida com a unidade no nome: "Produtividade corrigida (kg/ha)" → kg/ha. */
  function unidadeDoNome(nome){
    var m=/\((kg\/ha|sc\/ha|t\/ha|g|kg|cm|mm|m)\)\s*$/i.exec(txt(nome));
    return m?m[1].toLowerCase():'';
  }
  function descreverEscala(v){
    var t=v.tipo||'pct';
    if(v.formula) return 'calculada pela fórmula '+v.formula;
    if(t==='pct') return 'porcentagem (0 a 100)';
    if(t==='razao') return 'razão n/N em porcentagem'+(v.N?' (N = '+v.N+')':'');
    if(t==='escala'){
      if(v.escalaModo==='nota') return 'nota da escala '+(v.escalaMin||0)+' a '+(v.escalaMax||'')+(v.escalaNome?' ('+v.escalaNome+')':'');
      return 'índice de McKinney (0 a 100), das notas '+(v.escalaMin||0)+' a '+(v.escalaMax||'')+(v.escalaNome?' ('+v.escalaNome+')':'');
    }
    if(t==='contagem') return 'contagem';
    return t;
  }
  /* Rating type sobre o alvo? Fitotoxicidade e produtividade não têm praga. */
  function levaAlvo(rt,nome){
    if(rt==='PHYGEN') return false;
    if(/produtiv|rendimento|peso|massa|altura|estande|yield/.test(semAcento(nome))) return false;
    return true;
  }

  function nomeDelineamento(d){
    return ({dbc:'Randomized Complete Block (RCB)', dic:'Completely Random (CRD)', dql:'Latin Square',
             subdividida:'Split-Plot (RCB)', faixas:'Strip (faixas)'})[d] || 'Randomized Complete Block (RCB)';
  }

  /* "250 g/L" -> {valor:250, unidade:'g/L'}; texto sem número fica inteiro na unidade. */
  function separarValorUnidade(raw,unidadePadrao){
    var t=txt(raw);
    if(!t) return {valor:null, unidade:''};
    /* "1.000 mL/ha" é mil, como a calculadora lê; "0.125" segue decimal. */
    if(typeof raw!=='number') t=t.replace(/^([+-]?[1-9]\d{0,2}(?:\.\d{3})+)(?=,|[^\d.]|$)/,function(n){ return n.replace(/\./g,''); });
    var m=/^([+-]?\d+(?:[.,]\d+)?)\s*(.*)$/.exec(t);
    if(!m) return {valor:null, unidade:t};
    /* Mistura ("0,5 + 0,3 L/ha"): não há um número só. A dose inteira fica no texto. */
    if(/\+\s*\d/.test(m[2])) return {valor:null, unidade:txt(raw)+(/[a-z%]/i.test(t)?'':(txt(unidadePadrao)?' '+txt(unidadePadrao):'')), mistura:true};
    return {valor:num(m[1]), unidade:txt(m[2])||txt(unidadePadrao)};
  }

  /* -------------------------------------------------------------- montar
     entrada:
       estudo       {codigo, titulo, cultura, culturaEppo, variedade, alvo,
                     alvoSci, alvoEppo, desenho, reps, plantio, local,
                     municipio, uf, latitude, longitude, tamanhoParcela,
                     responsavel, fatorA, fatorB, doseUnidade}
       tratamentos  [{num, id, produto, ingredienteAtivo, concentracao, dose,
                      testemunha, nivelA, nivelB}]
       parcelas     [{key, tratId, tratNum, rep, campo, colQL,
                      parcelaPrincipal}]  — na ordem do campo
       avaliacoes   [{data, bbch, momento, previa, variaveis:[{nome, tipo,
                      escalaMin, escalaMax, escalaModo, escalaNome, N, sub, formula,
                      valores:{key:valor}}]}]
       aplicacoes   [{data, bbch, horaInicio, horaFim, temp, umidade, vento}]
     devolve {abas:[{nome, aoa, larguras}], avisos:[], colunas:n} */
  function montar(entrada){
    entrada=entrada||{};
    var est=entrada.estudo||{}, avisos=[];
    var trats=(entrada.tratamentos||[]).slice();
    var parcelas=numerarParcelas(entrada.parcelas||[]);
    if(!parcelas.length) throw new Error('O estudo não tem parcelas (tratamentos e repetições).');

    /* Uma coluna do ARM por avaliação × variável, em ordem de data. Coluna
       sem nenhuma nota não vai: no ARM ela seria um cabeçalho vazio, e uma
       avaliação planejada não é dado. */
    var colunas=[];
    (entrada.avaliacoes||[]).slice().sort(function(a,b){ return txt(a.data).localeCompare(txt(b.data)); }).forEach(function(a){
      (a.variaveis||[]).forEach(function(v){
        var vals=v.valores||{}, tem=parcelas.some(function(p){ return num(vals[p.key])!=null; });
        if(!tem){ avisos.push('Sem nota: '+v.nome+' em '+(a.data||'data não informada')+' — a coluna ficou de fora.'); return; }
        var texto=parcelas.some(function(p){ var x=vals[p.key]; return txt(x)!=='' && num(x)==null; });
        if(texto) avisos.push(v.nome+' em '+(a.data||'?')+': há célula com texto, que foi deixada em branco (o ARM só recebe número).');
        colunas.push({av:a, v:v});
      });
    });
    if(!colunas.length) avisos.push('Nenhuma avaliação com nota: a aba "Colar no ARM" leva só Plot e Trt (serve para passar a randomização).');

    /* ---- Colar no ARM ---- */
    var colar=[['Plot','Trt'].concat(colunas.map(function(c,i){ return (i+1)+'. '+c.v.nome+' '+txt(c.av.data); }))];
    parcelas.forEach(function(p){
      colar.push([p.plot, p.tratNum].concat(colunas.map(function(c){ return num((c.v.valores||{})[p.key]); })));
    });

    /* ---- Cabeçalhos ---- */
    var cab=[['Campo do ARM (o que preencher)'].concat(colunas.map(function(c,i){ return 'Coluna '+(i+1); }))];
    function linha(rotulo,fn){ cab.push([rotulo].concat(colunas.map(fn))); }
    linha('Rating Date (data da avaliação)', function(c){ return celData(c.av.data); });
    linha('Rating Type (sugestão; conferir na lista do ARM)', function(c){ return sugerirRatingType(c.v.nome,c.v.tipo)||null; });
    linha('Rating Unit (sugestão)', function(c){ return sugerirUnidade(c.v.tipo,c.v.escalaModo)||(c.v.tipo==='numero'?unidadeDoNome(c.v.nome):'')||null; });
    linha('Part Rated (escolher na lista do ARM)', function(){ return null; });
    linha('Pest Code (EPPO)', function(c){ return levaAlvo(sugerirRatingType(c.v.nome,c.v.tipo),c.v.nome)?(txt(est.alvoEppo)||null):null; });
    linha('Pest Name', function(c){ return levaAlvo(sugerirRatingType(c.v.nome,c.v.tipo),c.v.nome)?(txt(est.alvoSci)||txt(est.alvo)||null):null; });
    linha('Crop Code (EPPO)', function(){ return txt(est.culturaEppo)||null; });
    linha('Crop Name', function(){ return txt(est.cultura)||null; });
    linha('Crop Stage Majority (BBCH)', function(c){ return txt(c.av.bbch)||null; });
    linha('Description (nome no Agracta)', function(c){ return c.v.nome; });
    linha('Number of Subsamples', function(c){ var s=parseInt(c.v.sub,10); return s>1?s:null; });
    linha('Escala no Agracta', function(c){ return descreverEscala(c.v); });
    linha('Momento (HAT/DAT, se declarado)', function(c){ var m=c.av.momento; return m&&m.valor!=null?(m.valor+' '+m.unidade):null; });
    linha('Leitura prévia (antes da aplicação)', function(c){ return c.av.previa?'sim':null; });
    if(!txt(est.culturaEppo)&&txt(est.cultura)) avisos.push('Cultura "'+est.cultura+'" sem código EPPO conferido: preencha o Crop Code no ARM.');
    if(!txt(est.alvoEppo)&&(txt(est.alvoSci)||txt(est.alvo))) avisos.push('Alvo "'+(est.alvoSci||est.alvo)+'" sem código EPPO conferido: preencha o Pest Code no ARM.');

    /* ---- Parcelas ---- */
    var temQL=parcelas.some(function(p){ return p.colQL!=null; }), temPP=parcelas.some(function(p){ return p.parcelaPrincipal!=null; });
    var parc=[['Plot','Trt','Rep','Parcela no Agracta','Produto'].concat(temQL?['Coluna (quadrado latino)']:[]).concat(temPP?['Parcela principal no bloco']:[])];
    var porTrat={}; trats.forEach(function(t){ porTrat[t.id]=t; });
    parcelas.forEach(function(p){
      var t=porTrat[p.tratId]||{};
      parc.push([p.plot,p.tratNum,p.rep,txt(p.campo)||null,txt(t.produto)||null].concat(temQL?[p.colQL==null?null:p.colQL]:[]).concat(temPP?[p.parcelaPrincipal==null?null:p.parcelaPrincipal]:[]));
    });

    /* ---- Tratamentos ---- */
    var sub=est.desenho==='subdividida';
    var tr=[['Trt No.','Type','Treatment Name','Form Conc','Form Conc Unit','Rate','Rate Unit','Ingrediente ativo'].concat(sub?[txt(est.fatorA)||'Fator A (parcela principal)',txt(est.fatorB)||'Fator B (subparcela)']:[])];
    trats.forEach(function(t){
      var cc=separarValorUnidade(t.concentracao,''), dd=separarValorUnidade(t.dose,est.doseUnidade);
      if(cc.mistura||dd.mistura) avisos.push('Tratamento '+t.num+': '+[dd.mistura?'dose de mistura ('+dd.unidade+')':'',cc.mistura?'concentração de mistura ('+cc.unidade+')':''].filter(Boolean).join(' e ')+'. Rate e Form Conc ficam em branco: no ARM, lance um componente por linha.');
      tr.push([t.num, t.testemunha?'CHK':null, txt(t.produto)||(t.testemunha?'Testemunha':null), cc.valor, cc.unidade||null,
               t.testemunha&&dd.valor==null?null:dd.valor, dd.unidade||null, txt(t.ingredienteAtivo)||null]
        .concat(sub?[txt(t.nivelA)||null,txt(t.nivelB)||null]:[]));
    });

    /* ---- Aplicações ---- */
    var apl=[['Application Code','Application Date','Crop Stage (BBCH)','Início','Fim','Air Temperature (°C)','Relative Humidity (%)','Wind Velocity (km/h)']];
    (entrada.aplicacoes||[]).slice().sort(function(a,b){ return txt(a.data).localeCompare(txt(b.data)); }).forEach(function(a,i){
      apl.push([codigoAplicacao(i), celData(a.data), txt(a.bbch)||null, txt(a.horaInicio)||null, txt(a.horaFim)||null, num(a.temp), num(a.umidade), num(a.vento)]);
    });

    /* ---- Ensaio ---- */
    var ens=[['Campo','Valor'],
      ['Trial ID', txt(est.codigo)||null],
      ['Título / objetivo', txt(est.titulo)||null],
      ['Experimental Design', nomeDelineamento(est.desenho)],
      ['Replications', parseInt(est.reps,10)||null],
      ['Número de tratamentos', trats.length],
      ['Plot Size', txt(est.tamanhoParcela)||null],
      ['Crop', txt(est.cultura)||null],
      ['Crop Code (EPPO)', txt(est.culturaEppo)||null],
      ['Variety', txt(est.variedade)||null],
      ['Planting Date', celData(est.plantio)],
      ['Pest / alvo', txt(est.alvoSci)||txt(est.alvo)||null],
      ['Pest Code (EPPO)', txt(est.alvoEppo)||null],
      ['Local', txt(est.local)||null],
      ['City', txt(est.municipio)||null],
      ['State', txt(est.uf)||null],
      ['Latitude', num(est.latitude)],
      ['Longitude', num(est.longitude)],
      ['Investigator', txt(est.responsavel)||null],
      ['Gerado pelo Agracta em', celData(est.hoje)]
    ];

    var leia=[
      ['Exportação do Agracta para o ARM (GDM Solutions)'],
      [''],
      ['1. No ARM, crie o ensaio com os mesmos tratamentos e repetições (aba Tratamentos e aba Ensaio).'],
      ['2. Randomização: copie as colunas Plot e Trt da aba Parcelas e cole numa coluna vazia das avaliações. O ARM percebe a ordem diferente e pergunta se atualiza o croqui; responda Sim.'],
      ['3. Cabeçalhos: crie no ARM uma coluna de avaliação para cada "Coluna" da aba Cabeçalhos, na mesma ordem, e preencha data, Rating Type, unidade, parte avaliada e códigos pelas listas do ARM.'],
      ['4. Dados: na aba "Colar no ARM", copie a partir do título Plot até o fim e cole com o cursor na primeira coluna de avaliação. O ARM casa cada linha pela coluna Plot, em qualquer ordem.'],
      ['5. Confira no ARM (Tools > Validate Trial) antes de mandar o ensaio adiante.'],
      [''],
      ['Rating Type e unidade são sugestões só nos casos claros (severidade, incidência, controle, fitotoxicidade). O resto fica em branco para escolher na lista do ARM.'],
      ['Parcela sem nota fica em branco, nunca zero. Os números de Plot seguem o padrão do ARM: 101, 102… na repetição 1, 201… na 2, na ordem do campo.'],
      ['Por que não é um arquivo .ede: o formato EDE não é público. O ARM gera o EDE a partir de tabelas de definição internas, e a própria GDM chama o EDE de formato obsoleto.']
    ];
    if(avisos.length){ leia.push(['']); leia.push(['Avisos desta exportação:']); avisos.forEach(function(a){ leia.push(['- '+a]); }); }

    return {versao:VERSAO, colunas:colunas.length, avisos:avisos, parcelas:parcelas,
      abas:[{nome:'Leia-me',aoa:leia},{nome:'Colar no ARM',aoa:colar},{nome:'Cabeçalhos',aoa:cab},{nome:'Parcelas',aoa:parc},
            {nome:'Tratamentos',aoa:tr},{nome:'Aplicações',aoa:apl},{nome:'Ensaio',aoa:ens}]};
  }
  /* A, B, … Z, AA, AB … — o código de aplicação do ARM. */
  function codigoAplicacao(i){ var s=''; i=i+1; while(i>0){ var r=(i-1)%26; s=String.fromCharCode(65+r)+s; i=Math.floor((i-1)/26); } return s; }

  var API={VERSAO:VERSAO, montar:montar, numerarParcelas:numerarParcelas, sugerirRatingType:sugerirRatingType,
    sugerirUnidade:sugerirUnidade, serialExcel:serialExcel, separarValorUnidade:separarValorUnidade,
    nomeDelineamento:nomeDelineamento, codigoAplicacao:codigoAplicacao, num:num};
  root.ArmCore=API;
  if(typeof module!=='undefined' && module.exports) module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
