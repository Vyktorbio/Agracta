/* AGRACTA — MODELO DO ESTUDO
 *
 * Tirado do app.js na versão 503, sem mudar o corpo de nenhuma função.
 * Aqui mora a forma de um estudo: a estrutura comentada, os tipos de
 * avaliação, criar um estudo novo e um tratamento, juntar avaliações
 * repetidas, ler números no formato brasileiro e normalizar um estudo lido
 * (normalizeStudy), que acerta campos antigos sem perder o que foi gravado.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e a lista de tipos
 * de avaliação; não lê o aparelho.
 */

/* ============ NOVO SISTEMA DE ESTUDOS ============
  Estrutura de um estudo:
  {
    id:"s...",
    codigo:"EST-2026-0847",        // Código destacado
    descricao:"Avaliação de ...",   // Objetivo/descrição (livre)
    dataInicio:"2026-04-01",        // 1ª aplicação (ISO)
    intervaloDias:14,               // Intervalo entre aplicações
    numAplicacoes:3,
    tratamentos:[                   // Tabela de tratamentos
      {id:"T1", produto:"...", dose:"0.5 L/ha", volume:"200 L/ha", obs:""},
      ...
    ],
    numRepeticoes:4,                // Padrão, editável
    aplicacoes:[                    // Histórico de aplicações realizadas
      {id, data:"ISO", bbch:"65", obs:""}
    ],
    avaliacoes:[                    // Histórico de avaliações
      {id, data:"ISO", tipo:"Severidade", bbch:"71", obs:""}
    ]
  }
*/

var TIPOS_AVALIACAO = [
  "Prévia",
  "Incidência",
  "Severidade",
  "Fitotoxicidade",
  "Produção",
  "Stand de plantas",
  "Altura",
  "População de insetos",
  "Eficácia",
  "Outro"
];

function newStudy(){
  var _autor='';
  var _autorEmail='';
  try{ _autor=_currentUserName()||''; }catch(e){}
  try{ _autorEmail=(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''; }catch(e){}
  return {
    id:uid(),
    /* Responsável capturado na criação. Sem isto, a folha BPL usava o nome de
       quem ABRIU o documento depois, que pode ser outra pessoa. */
    autor:_autor,
    autorEmail:_autorEmail,
    codigo:"",
    descricao:"",
    tipoEstudo:"",        /* dirige o catálogo de variáveis da avaliação */
    dataInicio:"",
    intervaloDias:14,
    numAplicacoes:1,
    tratamentos:[],
    numRepeticoes:4,
    volumeMorto:0,        /* mL — calda que fica no pulverizador/mangueira */
    numFrascos:1,         /* frascos por preparo de calda */
    capacidadeFrasco:0,   /* L — 0 = não confere capacidade */
    /* JANELA DO PROTOCOLO: em que condições a aplicação DEVIA acontecer.
       Objeto vazio = nada declarado, e aí o app se cala como sempre fez.
       Ver vendor/janela-core.js. */
    janela:{},
    /* preparo no laboratório (só usado quando a quadra é do tipo 'lab') */
    labVolumeMl:50,       /* mL — volume do pote; 50 = falcon */
    labFonteTipo:'gL',    /* gL | gkg | mae | puro */
    labFonteValor:'',     /* valor do rótulo / ppm da solução-mãe */
    labPureza:'',         /* % — vazio = 100 */
    labDensidade:'',      /* g/mL — vazio = 1,00 (obrigatória para g/kg) */
    /* Como a dose dos tratamentos é definida. Declarado UMA vez no cadastro em
       vez de adivinhado a cada leitura: é o que faz o rótulo do gráfico e da
       tabela dizerem "500 mL/ha" em vez de chutar L/ha, e o que decide qual
       receita a calculadora do laboratório abre. */
    doseModo:'campo',     /* campo | ppm */
    /* '' | L/ha | mL/ha | g/ha | kg/ha | mg/ha — só vale em doseModo 'campo'.
       VAZIO É ESTADO LEGÍTIMO: quer dizer "ninguém declarou ainda", e não se
       resolve por chute. O padrão era 'L/ha', e o chute não ficava no rótulo:
       o motor de campo lê L/ha como valor×1000 em mL de LÍQUIDO, então um
       tratamento escrito só como "10", pensado em g/ha, virava 10.000 mL/ha —
       mil vezes maior e sólido virando líquido. Agora quem não declarou é
       PERGUNTADO antes de calcular. Ver doseUnidadePendente(). */
    doseUnidade:'',
    /* ===== DESENHO EXPERIMENTAL ==========================================
       'dbc'    — blocos ao acaso dentro de UMA quadra. É tudo que existia.
       'faixas' — cada tratamento ocupa uma FAIXA/área própria, possivelmente
                  em quadras diferentes (o caso do Bosqueiro: item de teste em
                  1 ha, produto do produtor em 1 ha, testemunha em 6 plantas).

       Em faixas o tratamento NÃO é repetido: ele aparece uma vez, num pedaço
       contíguo de terra. Medir vinte pontos dentro da faixa não gera vinte
       repetições — gera vinte medidas do mesmo pedaço, e a diferença entre
       faixas carrega solo, declive e bordadura junto com o produto. Isso é
       pseudorreplicação, e p-valor tirado dali não quer dizer o que parece.

       Trechos transversais ajudam a descrever o gradiente; não recriam a
       randomização de tratamentos. `faixas[]` amarra tratamento -> quadra,
       e os trechos permanecem registrados como subamostras descritivas. */
    /* Método de aplicação (§7.2). Vazio = deriva do protocolo/categoria; ver
       studyMetodo(). metodoPorTratamento é a DECLARAÇÃO de que os tratamentos
       divergem — sem ela, um método guardado num tratamento não volta a valer. */
    metodoAplicacao:'',
    metodoPorTratamento:false,
    desenho:'dbc',        /* dbc | dic | faixas | dql (quadrado latino) | subdividida */
    faixas:[],            /* [{tratId, qid, areaHa}] — só em desenho 'faixas' */
    testemunha:'',
    aplicacoes:[],
    avaliacoes:[],
    avalInicio:"",
    avalIntervalo:7,
    avalNum:0,
    /* bancada conta em horas: 'horas' + a lista de momentos, no lugar do "a cada X" */
    avalUnidade:"dias",
    avalHora0:"",
    avalMomentos:"",
    randomizado:false,
    randomizacao:null,
    protocolo:null,
    protocoloOrigem:null,
    audit:[]
  };
}

function newTratamento(numero){
  return {
    id:"T"+numero,
    produto:"",
    ingredienteAtivo:"",
    concentracao:"",
    concentracaoAtivo:"",
    dose:"",
    volume:"",
    adjuvante:"",
    obs:""
  };
}

/* Junta uma avaliação duplicada (mesma data) noutra, sem perder NENHUMA nota (valor preenchido vence). */
function _fundeAval(keep, extra){
  if(!keep||!extra) return;
  if(extra.variaveis&&extra.variaveis.length){ var seen={}; keep.variaveis=(keep.variaveis||[]).concat(extra.variaveis).filter(function(v){ if(seen[v])return false; seen[v]=1; return true; }); }
  keep.tipos=Object.assign({}, extra.tipos||{}, keep.tipos||{});
  keep.varcfg=Object.assign({}, extra.varcfg||{}, keep.varcfg||{});
  /* bruto das sub-amostras/razão: célula preenchida vence célula vazia (não perde na fusão) */
  var eb=extra.bruto||{}; if(!keep.bruto)keep.bruto={};
  for(var kb in eb){ var er2=eb[kb]||{}, kr2=keep.bruto[kb]||(keep.bruto[kb]={});
    for(var vb in er2){ if(kr2[vb]==null) kr2[vb]=er2[vb]; } }
  var en=extra.notas||{}; if(!keep.notas)keep.notas={};
  for(var k in en){ var er=en[k]||{}; var kr=keep.notas[k]||(keep.notas[k]={}); for(var v2 in er){ var ev=er[v2]; if(ev!=null&&String(ev).trim()!=='' && (kr[v2]==null||String(kr[v2]).trim()==='')) kr[v2]=ev; } }
  var em=extra.notasMeta||{}; if(!keep.notasMeta)keep.notasMeta={};
  /* a hora de cada nota vem com a nota: por variável, não pela parcela inteira */
  for(var k2 in em){ var mk=keep.notasMeta[k2]||(keep.notasMeta[k2]={}), me=em[k2]||{}; for(var v3 in me){ if(mk[v3]==null) mk[v3]=me[v3]; } }
  if(!keep.tipo&&extra.tipo)keep.tipo=extra.tipo;
  if(!keep.bbch&&extra.bbch)keep.bbch=extra.bbch;
  if(!keep.obs&&extra.obs)keep.obs=extra.obs;
  if(!keep.carimbo&&extra.carimbo)keep.carimbo=extra.carimbo;
  if(extra.realizada)keep.realizada=true;
  if(extra.auto===false)keep.auto=false;
}
/* Duas avaliações só são a MESMA quando nada nelas briga: nenhuma assinada (a
   assinatura cobre o conteúdo; fundir muda o conteúdo e ela deixa de conferir)
   e nenhuma célula preenchida nas duas com valor diferente. Senão são leituras
   distintas no mesmo dia, e fundir apagava a segunda nota em silêncio (revisão
   do código 26/12; testes de estatística, item 37). */
function _avalBrigam(a,b){
  function assinada(x){ return !!(x&&x.carimbo&&(x.carimbo.rubrica||x.carimbo.assinatura)); }
  if(assinada(a)||assinada(b)) return true;
  function cheio(v){ return v!=null&&String(v).trim()!==''; }
  /* Observação, tipo ou estádio diferentes: a fusão ficava com um e perdia o
     outro. Leitura dupla guarda a grade de cada avaliador: não se funde. */
  if(['obs','tipo','bbch'].some(function(c){ return cheio(a[c])&&cheio(b[c])&&String(a[c]).trim()!==String(b[c]).trim(); })) return true;
  function lida(x){ var l=x.avaliadores||{}; return Object.keys(l).some(function(q){ var n=(l[q]&&l[q].notas)||{}; return Object.keys(n).some(function(p){ return Object.keys(n[p]||{}).some(function(v){ return cheio(n[p][v]); }); }); }); }
  if(lida(a)||lida(b)) return true;
  var na=a.notas||{}, nb=b.notas||{};
  for(var k in nb){ var ra=na[k]||{}, rb=nb[k]||{};
    for(var v in rb){ if(cheio(rb[v])&&cheio(ra[v])&&String(rb[v]).trim()!==String(ra[v]).trim()) return true; } }
  var ba=a.bruto||{}, bb=b.bruto||{};
  for(var k2 in bb){ var xa=ba[k2]||{}, xb=bb[k2]||{};
    for(var v2 in xb){ if(xa[v2]!=null&&xb[v2]!=null&&JSON.stringify(xa[v2])!==JSON.stringify(xb[v2])) return true; } }
  return false;
}
/* Remove avaliações DUPLICADAS por data (vêm de aparelhos diferentes com ids diferentes; o merge mantinha
   as duas, inflando a contagem — ex.: 36 em vez de 6). Junta os dados; não perde nenhuma nota. */
function _dedupeAvaliacoes(s){
  if(!s||!Array.isArray(s.avaliacoes)||s.avaliacoes.length<2) return;
  if(window._avEditing) return; /* não mexe enquanto uma avaliação está aberta */
  var byKey={}, order=[], dup=false;
  s.avaliacoes.forEach(function(a){
    /* A data sozinha não identifica mais a avaliação: um knockdown lê 1, 2, 4 e
       24 HAT no mesmo dia, e fundir por data juntava as quatro numa só — perda
       silenciosa, antes mesmo de qualquer gráfico. Quem declara HAT/DAT entra na
       chave; quem não declara continua fundindo por data, como sempre. */
    var _m=(a&&a.momento)?avMomento(a,null):null;
    var _mk=(_m&&_m.explicito)?('|'+_m.chave):'';
    /* Sem momento declarado, a HORA ainda separa: duas leituras no mesmo dia —
       uma de manhã e outra à tarde — são duas avaliações, e fundi-las apagava a
       segunda em silêncio. Sem momento e sem hora, funde por data como sempre. */
    if(!_mk && a && a.hora) _mk='|h:'+String(a.hora).slice(0,5);
    var key=(a&&a.data)?('d:'+a.data+_mk):('id:'+((a&&a.id)||Math.random())); /* sem data => não funde */
    if(byKey[key] && _avalBrigam(byKey[key], a)) key+='|id:'+((a&&a.id)||Math.random());
    if(!byKey[key]){ byKey[key]=a; order.push(key); }
    else { dup=true; _fundeAval(byKey[key], a); }
  });
  if(dup) s.avaliacoes=order.map(function(k){return byKey[k];});
}
/* Número vindo de input/legado: aceita vírgula decimal; vazio/inválido => fallback. */
/* Número DIGITADO com ponto de milhar: "1.500" é mil e quinhentos, "0.125" segue
   decimal. Só para o que a pessoa escreveu; valor já gravado como número não passa
   por aqui (3.456 é decimal). */
function _numMilhar(v){
  var t=String(v==null?'':v).trim().replace(/\s+/g,'');
  return /^[+-]?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(t)?t.replace(/\./g,''):t;
}
function _numBR(v,fallback){
  if(typeof v==='number') return isFinite(v)?v:fallback;
  // Um único separador continua decimal. Só remover agrupamentos completos.
  var t=String(v==null?'':v).trim();
  if(/^[+-]?\d{1,3}(?:\.\d{3})+,\d+$/.test(t))t=t.replace(/\./g,'');
  else if(/^[+-]?\d{1,3}(?:,\d{3})+\.\d+$/.test(t))t=t.replace(/,/g,'');
  if(!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(t))return fallback;
  var n=Number(t.replace(',','.'));
  return isFinite(n)?n:fallback;
}
function normalizeStudy(s){
  /* Garante que todos os campos existem mesmo em estudos antigos */
  if(!s)return newStudy();
  if(!s.id)s.id=uid();
  if(typeof s.codigo!=="string")s.codigo=s.nome||"";
  if(typeof s.descricao!=="string")s.descricao="";
  if(typeof s.tipoEstudo!=="string")s.tipoEstudo="";
  /* identificação: vazio = herda da quadra na hora de desenhar a figura */
  ["alvo","alvoSci","cultura","variedade","plantio"].forEach(function(k){
    if(typeof s[k]!=="string") s[k]=(s[k]==null?"":String(s[k]));
  });
  if(typeof s.dataInicio!=="string")s.dataInicio="";
  if(typeof s.intervaloDias!=="number")s.intervaloDias=parseInt(s.intervaloDias)||14;
  if(typeof s.numAplicacoes!=="number")s.numAplicacoes=parseInt(s.numAplicacoes)||1;
  if(!Array.isArray(s.tratamentos))s.tratamentos=[];
  if(typeof s.numRepeticoes!=="number")s.numRepeticoes=parseInt(s.numRepeticoes)||4;
  /* preparo de calda (alimenta a calculadora de aplicação) — aceita vírgula do teclado BR */
  if(typeof s.volumeMorto!=="number")s.volumeMorto=_numBR(s.volumeMorto,0);
  if(typeof s.numFrascos!=="number")s.numFrascos=Math.max(1,Math.round(_numBR(s.numFrascos,1))||1);
  if(typeof s.capacidadeFrasco!=="number")s.capacidadeFrasco=_numBR(s.capacidadeFrasco,0);
  /* laboratório: estudo antigo não tem os campos — entra com o padrão do falcon.
     Fonte/pureza/densidade ficam como TEXTO (vazio = "não informado", que é
     diferente de zero: o núcleo trata vazio como 100% / 1,00 g/mL). */
  if(typeof s.labVolumeMl!=="number")s.labVolumeMl=_numBR(s.labVolumeMl,50)||50;
  if(['gL','gkg','mae','puro'].indexOf(s.labFonteTipo)<0)s.labFonteTipo='gL';
  if(s.labFonteValor==null)s.labFonteValor='';
  if(s.labPureza==null)s.labPureza='';
  if(s.labDensidade==null)s.labDensidade='';
  /* Dose: estudo antigo não declarou nada. Em vez de cravar L/ha, LÊ a unidade
     que os tratamentos já escreveram — se todos concordam, é ela. Assim um
     estudo velho todo em mL/ha não passa a se anunciar como L/ha. A unidade do
     estudo é só o padrão: dose que traz a própria unidade continua mandando. */
  if(!APLIC_METODOS[s.metodoAplicacao]) s.metodoAplicacao='';
  s.metodoPorTratamento=!!s.metodoPorTratamento;
  /* Desenho: estudo antigo não declarou nada e é DBC, que é o que sempre foi. */
  if(['faixas','dbc','dic','dql','subdividida'].indexOf(s.desenho)<0) s.desenho='dbc';
  /* Quadrado latino e subdividida SÃO o sorteio: sem ele o delineamento não
     existe, então o estudo é sempre randomizado (croqui, ficha e análise). */
  if(s.desenho==='dql'||s.desenho==='subdividida') s.randomizado=true;
  /* Quadrado latino: tantas repetições (linhas) quantos tratamentos. */
  if(s.desenho==='dql'){
    var _nT=(s.tratamentos||[]).filter(function(t){ return t&&t.id; }).length;
    if(_nT>=3) s.numRepeticoes=_nT;
  }
  /* Parcela subdividida: cada tratamento é uma combinação de um nível da
     parcela principal (A) com um da subparcela (B). */
  if(s.desenho==='subdividida'){
    var _fs=(s.fatoresSub&&typeof s.fatoresSub==='object')?s.fatoresSub:{};
    s.fatoresSub={a:String(_fs.a||'').trim()||'Parcela principal', b:String(_fs.b||'').trim()||'Subparcela'};
    (s.tratamentos||[]).forEach(function(t){ if(!t) return;
      t.nivelA=String(t.nivelA==null?'':t.nivelA).trim(); t.nivelB=String(t.nivelB==null?'':t.nivelB).trim(); });
  }
  if(!Array.isArray(s.faixas)) s.faixas=[];
  /* Faixa só sobrevive se apontar para um tratamento que existe: apagar um
     tratamento não pode deixar faixa órfã amarrando uma quadra a nada. */
  if(s.desenho==='faixas'){
    var _ids={}; (s.tratamentos||[]).forEach(function(t){ if(t&&t.id) _ids[t.id]=1; });
    s.faixas=s.faixas.filter(function(f){ return f && f.tratId && _ids[f.tratId]; })
                     .map(function(f){ return {tratId:f.tratId, qid:f.qid||'', areaHa:(f.areaHa!=null&&f.areaHa!==''?Number(f.areaHa):null)}; });
  }else if(s.faixas.length){ s.faixas=[]; }
  if(s.doseModo!=='ppm' && s.doseModo!=='campo') s.doseModo='campo';
  if(['L/ha','mL/ha','g/ha','kg/ha','mg/ha'].indexOf(s.doseUnidade)<0){
    var _un={};
    if(typeof _calcDoseUnit==='function'){
      (s.tratamentos||[]).forEach(function(t){
        if(!t||t.testemunha) return;
        var raw=String(t.dose||'');
        if(/[a-zA-Z]/.test(raw)) _un[_calcDoseUnit(raw)]=1;   /* só conta quem escreveu unidade */
      });
    }
    var _uk=Object.keys(_un);
    /* Sem acordo entre os tratamentos, fica VAZIA. Cravar 'L/ha' aqui era o
       chute que se disfarçava de dado: o estudo passava a "declarar" uma
       unidade que ninguém escolheu, e ela ia junto para a figura e para a
       conta da calda. Vazio faz a pergunta aparecer na hora de calcular. */
    s.doseUnidade=(_uk.length===1)?_uk[0]:'';
  }
  if(typeof s.testemunha!=="string")s.testemunha="";
  /* Testemunhas múltiplas: flag por tratamento (t.testemunha). Migra a testemunha primária antiga. */
  s.tratamentos.forEach(function(t){ if(t) t.testemunha=!!t.testemunha; });
  if(s.testemunha && !s.tratamentos.some(function(t){return t&&t.testemunha;})){ var _pt=s.tratamentos.find(function(t){return t&&t.id===s.testemunha;}); if(_pt) _pt.testemunha=true; } /* só semeia a testemunha legada se NADA estiver marcado — antes re-marcava o T1 toda vez (bug) */
  /* Momento explícito da avaliação: OPCIONAL. Vazio/ausente = derivar da data,
     que é como tudo que já existe funciona. Só sobrevive se estiver completo e
     for um número — meio preenchido vira ausente, para não inventar um eixo. */
  (s.avaliacoes||[]).forEach(function(a){
    if(!a) return;
    var m=a.momento;
    if(!m || (m.unidade!=='HAT' && m.unidade!=='DAT')){ if(m) delete a.momento; return; }
    var v=parseFloat(String(m.valor).replace(',','.'));
    if(!isFinite(v)){ delete a.momento; return; }
    a.momento={valor:v, unidade:m.unidade};
  });
  if(typeof s.avalInicio!=="string")s.avalInicio="";
  if(typeof s.avalIntervalo!=="number")s.avalIntervalo=parseInt(s.avalIntervalo)||7;
  if(typeof s.avalNum!=="number")s.avalNum=parseInt(s.avalNum)||0;
  /* Programação em HORAS (bancada). Em dias tudo segue como sempre foi. */
  if(s.avalUnidade!=='horas') s.avalUnidade='dias';
  if(typeof s.avalMomentos!=="string") s.avalMomentos=(s.avalMomentos==null?'':String(s.avalMomentos));
  if(typeof s.avalHora0!=="string") s.avalHora0='';
  if(!s.protocolo||typeof s.protocolo!=="object")s.protocolo=null;
  if(!s.protocoloOrigem||typeof s.protocoloOrigem!=="object")s.protocoloOrigem=null;
  s.randomizado=!!s.randomizado;
  if(!s.randomizacao||typeof s.randomizacao!=="object")s.randomizacao=null;
  if(!Array.isArray(s.aplicacoes))s.aplicacoes=[];
  /* Converte avaliacoes antigas (array de strings ISO) para novo formato */
  if(Array.isArray(s.avaliacoes)){
    s.avaliacoes=s.avaliacoes.map(function(a){
      if(typeof a==="string")return {id:uid(),data:a,tipo:"",bbch:"",obs:""};
      if(!a.id)a.id=uid();
      if(!a.tipo)a.tipo="";
      if(!a.bbch)a.bbch="";
      if(!a.obs)a.obs="";
      if(!Array.isArray(a.variaveis))a.variaveis=[];
      if(!a.notas||typeof a.notas!=="object")a.notas={};
      if(!a.tipos||typeof a.tipos!=="object")a.tipos={};
      if(!a.notasMeta||typeof a.notasMeta!=="object")a.notasMeta={};
      if(!a.varcfg||typeof a.varcfg!=="object")a.varcfg={}; /* sub-amostras / N padrão / escala por variável */
      if(!a.bruto||typeof a.bruto!=="object")a.bruto={};    /* dado bruto: sub-amostras e n/N por parcela */
      return a;
    });
  }else s.avaliacoes=[];
  _dedupeAvaliacoes(s); /* corrige duplicatas de avaliação acumuladas no merge entre aparelhos */
  /* depois das avaliações já normalizadas: completa o sentido que ninguém declarou */
  _sentidoDoTipo(s);
  if(!Array.isArray(s.audit)) s.audit=[];
  return s;
}
