/* AGRACTA — EQUIPAMENTO E CALIBRAÇÃO DA BARRA
 *
 * Tirado do app.js na versão 487, sem mudar o corpo de nenhuma função.
 * Aqui moram os perfis de equipamento (a configuração habitual de cada
 * máquina, aprendida da última calibração válida e oferecida de novo, sem
 * nunca pré-preencher leituras) e a barra: coleta bico a bico ou da barra
 * inteira, vazão e taxa reais, desvio da meta, velocidade que fecharia a meta
 * e o CV entre bicos.
 * A aritmética continua em vendor/aplicacao-core.js (equipmentOperation); aqui
 * é a tela, o estado da barra e a ligação com a calculadora e o estudo.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define constantes e funções; o
 * resto do app é usado quando as funções são chamadas.
 */

/* ===================== PERFIS DE EQUIPAMENTO (roadmap §7.3) =======================
   Nenhuma tela de cadastro. O perfil é APRENDIDO: toda calibração válida gravada numa
   aplicação vira a configuração habitual daquele equipamento, e o estudo seguinte com
   a mesma máquina recebe a oferta de reusá-la.

   UMA LINHA DURA: o perfil devolve CONFIGURAÇÃO — bicos, espaçamento, largura, tempo
   de coleta, critérios. NUNCA as leituras. Pré-preencher coleta seria forjar medição:
   apareceriam na tela números que ninguém coletou, com cara de que alguém coletou. A
   configuração se herda; a medida se faz.

   E a oferta é datada e explícita. "Usar a configuração de 12/08" é uma escolha
   registrada; um preenchimento silencioso seria o mesmo default chumbado que já se
   corrigiu uma vez nesta calculadora. ============================================= */

var PERFIL_EQUIP_KEY='agracta-perfil-equip-v1';

/* O perfil mora em dois lugares: no aparelho (abre offline) e na configuração
   sincronizada (data.__config.perfisEquip), para a máquina calibrada no celular
   ser oferecida também no computador. Vale o mais novo de cada máquina. */
function _perfisEquip(){
  var loc={}, nuv={}, out={};
  try{ loc=JSON.parse(localStorage.getItem(PERFIL_EQUIP_KEY)||'{}')||{}; }catch(e){}
  try{ nuv=(data&&data.__config&&data.__config.perfisEquip)||{}; }catch(e){}
  [loc,nuv].forEach(function(src){
    Object.keys(src||{}).forEach(function(k){
      var p=src[k];
      if(p&&typeof p==='object'&&(!out[k]||(Number(p.em)||0)>(Number(out[k].em)||0))) out[k]=p;
    });
  });
  return out;
}
function _perfisEquipGuardar(todos){
  try{ localStorage.setItem(PERFIL_EQUIP_KEY, JSON.stringify(todos)); }catch(e){}
  try{
    if(typeof ensureConfig==='function') ensureConfig();
    if(data&&data.__config) data.__config.perfisEquip=JSON.parse(JSON.stringify(todos));
  }catch(e){}
}
/* Drone: mesma regra — só configuração de voo, nunca vazão medida nem faixa
   validada. Quem chama é calcDroneAprender, de um preparo conferido. */
function perfilEquipGravarDrone(conf){
  if(!conf||typeof conf!=='object'||!Object.keys(conf).length) return null;
  var todos=_perfisEquip(), p={em:Date.now()};
  ['minimumOperatingMl','tankCapacity','speed','width','height','minFlow','maxFlow'].forEach(function(f){
    if(conf[f]!=null&&conf[f]!=='') p[f]=conf[f];
  });
  todos.drone=p;
  _perfisEquipGuardar(todos);
  return p;
}
function perfilEquipDe(metodo){
  var p=_perfisEquip()[metodo];
  return (p&&typeof p==='object')?p:null;
}
/* Grava o perfil a partir de uma calibração VÁLIDA já registrada. Só configuração. */
function perfilEquipGravar(barra){
  if(!barra || !barra.equipamento) return null;
  var todos=_perfisEquip();
  todos[barra.equipamento]={
    bicos:barra.bicos, espacamentoM:barra.espacamentoM, larguraManualM:barra.larguraManualM,
    velocidadeKmH:barra.velocidadeKmH, tempoColetaS:barra.tempoColetaS,
    metodo:barra.metodo, toleranciaPct:barra.toleranciaPct, cvLimitePct:barra.cvLimitePct,
    ponta:barra.ponta||null, pressao:barra.pressao||null,
    /* Guardado só para a oferta poder se datar e o operador julgar se ainda vale. */
    em:Date.now(),
    cvPct:((barra.resultado||{}).cvPct!=null?barra.resultado.cvPct:null)
  };
  _perfisEquipGuardar(todos);
  return todos[barra.equipamento];
}
/* Aplica o perfil na barra corrente. As LEITURAS ficam onde estão — intocadas. */
function perfilEquipUsar(){
  var b=_calcBarraEstado();
  var p=perfilEquipDe((b.equipamento==='tractor')?'tractor':'co2');
  if(!p){ if(typeof _stxToast==='function') _stxToast('Sem calibração anterior deste equipamento.'); return; }
  if(p.bicos!=null) b.bicos=p.bicos;
  if(p.espacamentoM!=null) b.espacamento=p.espacamentoM;
  if(p.larguraManualM!=null) b.larguraManual=p.larguraManualM;
  if(p.velocidadeKmH!=null) b.velocidade=p.velocidadeKmH;
  if(p.tempoColetaS!=null) b.tempoS=p.tempoColetaS;
  if(p.toleranciaPct!=null) b.tolerancia=p.toleranciaPct;
  if(p.cvLimitePct!=null) b.cvLimite=p.cvLimitePct;
  _calcBarraSalvar();
  _calcBarraSync();
  if(typeof _stxToast==='function') _stxToast('✓ Configuração da última calibração');
}
/* A oferta. Só aparece quando há perfil E a coleta ainda não começou: oferecer
   configuração no meio de uma calibração em andamento seria convidar a apagá-la. */
function perfilEquipOfertaHtml(b){
  b=b||_calcBarraEstado();
  var p=perfilEquipDe((b.equipamento==='tractor')?'tractor':'co2');
  if(!p) return '';
  var op=calcBarraOperacao(b);
  if(op && op.calibration && (op.calibration.completed||0)>0) return '';
  var quando=''; try{ quando=new Date(p.em).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}); }catch(e){}
  var det=[];
  if(p.bicos!=null) det.push(p.bicos+' '+_nP(p.bicos,'bico','bicos')+'');
  if(p.espacamentoM) det.push(String(p.espacamentoM).replace('.',',')+' m');
  if(p.velocidadeKmH) det.push(String(p.velocidadeKmH).replace('.',',')+' km/h');
  if(p.tempoColetaS) det.push(p.tempoColetaS+' s');
  return '<div class="calc-barrahint">Última calibração deste equipamento'+(quando?(' em '+esc(quando)):'')+
         (det.length?(' — '+esc(det.join(' · '))):'')+
         ' <button type="button" class="calc-perfil" onclick="perfilEquipUsar()">usar esta configuração</button>'+
         '<br>Só a configuração. As coletas continuam sendo medidas agora.</div>';
}

/* ===================== BARRA E CALIBRAÇÃO ========================================
   A calculadora acima responde metade da pergunta: quanta calda preparar e quanto
   produto pôr em cada frasco. A outra metade é a que o auditor faz depois — a
   máquina que saiu com essa calda entregou mesmo a taxa escrita no protocolo?

   Isso não se responde de cabeça: mede-se. Coleta-se o que cada bico despeja num
   tempo cronometrado e daí saem, por álgebra fechada, a vazão real, a taxa real em
   L/ha, o desvio contra a meta, a velocidade que fecharia a meta com a vazão que a
   máquina de fato tem, e o CV entre bicos.

   O CV é o número que a média esconde. Quatro bicos coletando 300, 500, 500 e 700 mL
   dão a mesma média de 500 do conjunto perfeito — e a mesma taxa "certa" em L/ha.
   Mas um terço da faixa recebeu 40% menos que a dose e outro terço recebeu 40% mais.
   O ensaio inteiro passa a medir dose que ninguém aplicou.

   A aritmética inteira vem de vendor/aplicacao-core.js (equipmentOperation, que por
   sua vez chama calculateCalibration). Aqui não se recalcula nada: monta-se o estado
   mínimo que o motor pede, lê-se o resultado e traduz-se para a linguagem visual do
   Agracta. Motor duplicado é motor livre para divergir — foi exatamente esse o erro
   que a memória de cálculo veio corrigir em _calcCopy.

   O que fica guardado: configuração, leituras e resultado entram na memória de
   cálculo da aplicação, junto com a calda. Calda sem a calibração da máquina que a
   aplicou é meio registro. ======================================================== */

/* Duas maquinas, e elas nao fazem a mesma coisa.
     - COSTAL A CO2: e o pulverizador de pesquisa. Cada bico e coletado num copo, e
       daquilo sai o CV ENTRE BICOS, que e a uniformidade da faixa.
     - SIDER: e a maquina usual de campo. Nao se coleta bico a bico nela; o calculo
       que interessa e o de sempre — taxa x velocidade x largura da vazao requerida,
       e a barra inteira se confere em tres coletas quando se quer confirmar.
   A aritmetica do motor e a mesma para as duas (equipmentOperation trata "tractor" e
   "co2" pelo mesmo caminho). O que muda e o que a tela OFERECE e como nomeia o
   resultado — e e ai que mora a diferenca que importa no campo. */
var CALC_BARRA_EQUIP={tractor:'Trator — sider', co2:'Costal pressurizado a CO₂'};

/* Coleta bico a bico so existe no costal. No sider a leitura e sempre da barra
   inteira, entao o metodo nao e escolha: e consequencia da maquina. */
function _calcBarraMetodo(b){
  b=b||_calcBarraEstado();
  if(b.equipamento==='tractor') return 'barra';
  return (b.metodo==='barra')?'barra':'individual';
}
var _calcBarra=null;         /* configuração corrente, por estudo */
/* Nasce fechada: quem abre a calculadora quer a calda. A calibração é ato separado,
   feito na máquina, e não deve empurrar os tratamentos para fora da tela. */
var _calcBarraAberta=false;

/* Le "4 bicos x 0,5 m", "6 bicos espacados 50 cm", "4 x 0,5 m" ou so "4".
   A planilha de protocolo tem UMA celula para bicos e espacamento, entao ela chega
   como texto livre. O que for lido aparece na tela e continua editavel: derivar sem
   mostrar a derivacao seria trocar um campo errado por um numero errado invisivel. */
function _parseBicos(str){
  var s=String(str||'').toLowerCase().replace(/\s+/g,' ');
  if(!s.trim()) return null;
  var out={bicos:null, espacamento:null};
  /* Espacamento e o numero que vem com unidade de comprimento. */
  var e=s.match(/(\d+(?:[.,]\d+)?)\s*(cm|mm|m)(?![a-z])/);
  if(e){
    var v=parseFloat(e[1].replace(',','.'));
    if(isFinite(v)&&v>0) out.espacamento=(e[2]==='cm')?v/100:((e[2]==='mm')?v/1000:v);
  }
  /* Contagem: o numero colado em "bico"; senao, o primeiro inteiro que nao faz
     parte do espacamento ja lido. */
  var b=s.match(/(\d+)\s*bico/);
  if(b) out.bicos=parseInt(b[1],10);
  else{
    var span=e?[e.index,e.index+e[0].length]:null;
    var re=/\d+(?:[.,]\d+)?/g, m;
    while((m=re.exec(s))){
      if(span && m.index>=span[0] && m.index<span[1]) continue;
      if(/[.,]/.test(m[0])) continue;          /* decimal solto nao e contagem de bico */
      var n=parseInt(m[0],10);
      if(n>0&&n<=200){ out.bicos=n; break; }
      break;
    }
  }
  return (out.bicos||out.espacamento)?out:null;
}

/* A CLASSIFICACAO e do catalogo de metodos (aplicMetodoDoTexto); aqui so se decide o
   que ESTA TELA sabe calibrar. Sider e costal passam; drone, atomizador e Potter viram
   aviso nominal — calcular calado uma largura de barra para uma maquina que nao tem
   barra daria numero plausivel e sem uso. */
var _CALC_BARRA_FORA={drone:'drone', atomizer:'atomizador', lab:'Torre de Potter'};
function _calcBarraEquip(txt){
  var m=aplicMetodoDoTexto(txt);
  if(m==='tractor'||m==='co2') return {chave:m};
  if(m) return {chave:null, naoSuportado:_CALC_BARRA_FORA[m]};
  return {chave:null};
}

/* O que o protocolo do estudo ja sabe sobre a maquina. A planilha foi preenchida uma
   vez; pedir de novo na calculadora seria o operador redigitar o que o app tem. */
function _calcBarraProto(){
  var st=null; try{ st=(typeof _calcStudy==='function')?_calcStudy():null; }catch(e){}
  var p=(st&&st.protocolo)||{};
  /* O metodo DECLARADO manda sobre a frase do protocolo: se o operador disse que o
     estudo e de drone, a barra nao pode continuar achando que e trator porque a
     planilha escreveu "pulverizador". */
  var qid=null; try{ qid=(typeof _calcSel!=='undefined'&&_calcSel)?_calcSel.qid:null; }catch(e){}
  var decl=(st&&typeof studyMetodo==='function')?studyMetodo(st, qid):null;
  var eq=decl?((decl==='tractor'||decl==='co2')?{chave:decl}:{chave:null, naoSuportado:_CALC_BARRA_FORA[decl]})
            :_calcBarraEquip(p.equipamento);
  var bic=_parseBicos(p.bicos);
  return {
    equipamento:eq.chave, naoSuportado:eq.naoSuportado||null,
    equipamentoTexto:(p.equipamento||''),
    bicos:(bic&&bic.bicos)||null, espacamento:(bic&&bic.espacamento)||null,
    /* Ponta e pressao nao entram na aritmetica, mas sao contexto obrigatorio de um
       registro de calibracao: "4 L/min" sem dizer com que ponta e a que pressao nao
       se reproduz. Vao para a memoria sem virar campo na tela. */
    ponta:(p.ponta||''), pressao:(p.pressao||''), distanciaBico:(p.distanciaBico||'')
  };
}

/* Nada de valor inventado. Um "4 bicos, 5 km/h" que ninguem corrigiu nao deixa a tela
   vazia — produz uma taxa real PLAUSIVEL e falsa, que e muito pior. Sem o dado, o
   campo nasce em branco e o aviso diz o que falta. O tempo de coleta e a excecao:
   30 s e convencao de metodo, nao medida de maquina nenhuma. */
function _calcBarraPadrao(){
  var pr=_calcBarraProto();
  return {equipamento:(pr.equipamento||'co2'),
          bicos:(pr.bicos==null?'':pr.bicos),
          espacamento:(pr.espacamento==null?'':pr.espacamento),
          larguraManual:'', velocidade:'', tempoS:30,
          metodo:'individual', taxaAlvo:'',
          tolerancia:5, cvLimite:10, leiturasBico:[], leiturasBarra:['','',''],
          dia:'', antigas:''};   /* dia da coleta; dia das leituras deixadas de fora */
}

/* Chave por estudo: calibração é da máquina naquele ensaio. Misturar a coleta de um
   estudo com a de outro seria pior que não guardar nada. */
function _calcBarraChave(){
  var s=null; try{ s=(typeof _calcStudy==='function')?_calcStudy():null; }catch(e){}
  return 'agracta-calc-barra-'+((s&&s.id)||'geral');
}

/* CONFIGURAÇÃO VOLTA; LEITURA DE OUTRO DIA NÃO, como no drone. A coleta ficava
   no aparelho sem data, e semanas depois a aplicação nova nascia "✓ calibrada"
   com ela, também na memória de cálculo (revisão 26/12). Pontas, espaçamento,
   velocidade e limites continuam; as leituras são do dia em que foram feitas. */
function _calcBarraHoje(){
  try{ if(typeof todayISO==='function') return todayISO(); }catch(e){}
  var d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function _calcBarraLeiturasDoDia(b){
  if(b.dia===_calcBarraHoje()) return b;
  var tem=[].concat.apply([],(Array.isArray(b.leiturasBico)?b.leiturasBico:[]).concat(b.leiturasBarra||[])).some(function(v){ return String(v==null?'':v).trim()!==''; });
  b.antigas=tem?(b.dia||'sem data'):'';
  b.leiturasBico=[]; b.leiturasBarra=['','','']; b.dia='';
  return b;
}
function _calcBarraEstado(){
  if(_calcBarra) return _calcBarra;
  var b=_calcBarraPadrao();
  try{
    var raw=localStorage.getItem(_calcBarraChave());
    if(raw){ var o=JSON.parse(raw)||{}; for(var k in b){ if(o[k]!==undefined && o[k]!==null) b[k]=o[k]; } }
  }catch(e){}
  _calcBarra=_calcBarraLeiturasDoDia(b);
  return _calcBarra;
}
function _calcBarraSalvar(){
  try{ localStorage.setItem(_calcBarraChave(), JSON.stringify(_calcBarraEstado())); }catch(e){}
}
/* Trocar de estudo tem de largar a barra do anterior, senão a coleta de um ensaio
   apareceria calibrando outro. */
function _calcBarraReset(){ _calcBarra=null; }

/* A matriz mostrada acompanha o nº de bicos SEM truncar o que já foi digitado: quem
   errou o número de bicos e corrigiu de volta reencontra a coleta que fez. Só as n
   primeiras linhas são exibidas e entram no cálculo; o resto fica dormindo. */
function _calcBarraLinhas(b){
  b=b||_calcBarraEstado();
  var n=Math.max(1,Math.round(_calcNum(b.bicos))||1);
  var m=Array.isArray(b.leiturasBico)?b.leiturasBico:[];
  var out=[];
  for(var i=0;i<n;i++){
    var r=m[i]||[];
    out.push([r[0]==null?'':String(r[0]), r[1]==null?'':String(r[1]), r[2]==null?'':String(r[2])]);
  }
  return out;
}

/* Taxa-alvo: o campo próprio manda; vazio, cai no volume de calda padrão da
   calculadora — que é onde o protocolo já foi digitado uma vez. Repetir o número em
   dois lugares é convidar os dois a divergirem. */
function calcBarraTaxa(b){
  b=b||_calcBarraEstado();
  var t=_calcNum(b.taxaAlvo);
  if(t>0) return t;
  var v=0; try{ v=_calcNum(_calcVal('calcVol')); }catch(e){}
  return v>0?v:0;
}

/* Estado mínimo que equipmentOperation pede. Só o equipamento escolhido é montado:
   o motor lê state[state.equipment] e mais nada. */
function calcBarraOperacao(b){
  var AC=window.AplicacaoCore; if(!AC) return null;
  b=b||_calcBarraEstado();
  var eq=(b.equipamento==='tractor')?'tractor':'co2';
  var st={equipment:eq, prep:{targetRate:calcBarraTaxa(b)}};
  st[eq]={
    nozzles:Math.max(1,Math.round(_calcNum(b.bicos))||1),
    spacing:_calcNum(b.espacamento),
    manualWidth:_calcNum(b.larguraManual),
    speed:_calcNum(b.velocidade),
    sampleSeconds:_calcNum(b.tempoS),
    method:(_calcBarraMetodo(b)==='barra')?'whole':'individual',
    calibration:{individual:_calcBarraLinhas(b), whole:(b.leiturasBarra||['','',''])}
  };
  try{ return AC.equipmentOperation(st); }catch(e){ return null; }
}

/* Traduz a calibração para a parcela que já está no alto da calculadora. Não cria
   outro modo nem outra geometria: usa comprimento × largura, taxa e a faixa do
   costal CO₂ para dizer quanto deve cair e quanto tempo o percurso leva. */
function calcBarraParcela(op,b){
  b=b||_calcBarraEstado();
  var comprimento=_calcNum(_calcVal('calcLen')), largura=_calcNum(_calcVal('calcWid'));
  var taxa=calcBarraTaxa(b), faixa=op&&op.width>0?op.width:0, velocidade=op&&op.speed>0?op.speed:0;
  if(!(comprimento>0&&largura>0&&taxa>0)) return null;
  var area=comprimento*largura;
  var razao=faixa>0?largura/faixa:null;
  var arred=razao!=null?Math.round(razao):null;
  var passadas=(razao!=null&&arred>=1&&Math.abs(razao-arred)<=0.02)?arred:null;
  var tempoPassada=velocidade>0?comprimento/(velocidade/3.6):null;
  var percursoEquiv=faixa>0?area/faixa:null;
  return {
    areaM2:area, caldaAlvoMl:taxa*area*0.1,
    faixaM:faixa||null, relacaoFaixa:razao, passadas:passadas,
    tempoPassadaS:tempoPassada,
    percursoEquivalenteM:percursoEquiv,
    tempoTotalS:(velocidade>0&&percursoEquiv!=null)?percursoEquiv/(velocidade/3.6):null
  };
}

/* Os limites de aceitação são do protocolo, não do programa: ficam editáveis e
   ficam gravados. Um "±5%" que o Agracta escolheu sozinho não é critério de ensaio. */
function _calcBarraTol(b){ var v=_calcNum(b.tolerancia); return v>0?v:5; }
function _calcBarraCv(b){ var v=_calcNum(b.cvLimite); return v>0?v:10; }

function calcBarraAvisos(op, b){
  var A=[]; if(!op) return A;
  b=b||_calcBarraEstado();
  var AC=window.AplicacaoCore;
  function f(v,d){ return AC?AC.formatNumber(v,d==null?2:d):String(v); }
  var cal=op.calibration||{};
  var tol=_calcBarraTol(b), cvLim=_calcBarraCv(b);

  if(cal.negativeCount>0)
    A.push({k:'erro', t:cal.negativeCount+' '+_nP(cal.negativeCount,'leitura','leituras')+' de coleta com valor negativo. Leitura negativa não entra na média e bloqueia a calibração — corrija o valor.'});
  /* Zero é MEDIDA, não célula vazia: bico entupido tem coleta zero e essa é a
     informação. Por isso ele entra na média, na vazão e no CV — e vira erro, não
     "leitura faltando". */
  if((cal.zeroNozzles||[]).length)
    A.push({k:'erro', t:(cal.zeroNozzles.length===1?'O bico '+cal.zeroNozzles[0]+' coletou':'Os bicos '+cal.zeroNozzles.join(', ')+' coletaram')+' 0 mL — sem vazão. Verifique entupimento, filtro e registro antes de aplicar.'});
  if(!cal.valid)
    A.push({k:'aviso', t:'Calibração incompleta: '+(cal.completed||0)+' de '+(cal.requiredInputs||0)+' leituras preenchidas. A taxa real ainda não pode ser confirmada.'});
  else if(!(cal.totalFlow>0))
    A.push({k:'erro', t:'Todas as leituras são zero: não há vazão medida. Verifique pressão, bomba e registro antes de aplicar.'});

  /* O CV entre BICOS e o CV entre REPETICOES sao o mesmo calculo medindo coisas
     diferentes. Dizer "CV das coletas" nos dois casos faria o sider parecer uniforme
     quando ninguem mediu uniformidade nenhuma nele. */
  var porBico=(_calcBarraMetodo(b)!=='barra');
  if(cal.valid && cal.cv!=null){
    if(cal.cv<=cvLim)
      A.push({k:'ok', t:'CV de '+f(cal.cv,1)+'% '+(porBico?'entre os bicos':'entre as três coletas da barra')+' (limite '+f(cvLim,1)+'%).'});
    else if(porBico)
      A.push({k:'erro', t:'CV de '+f(cal.cv,1)+'% entre os bicos, acima do limite de '+f(cvLim,1)+'%. A média pode fechar e a faixa não: parte da parcela recebe mais que a dose e parte recebe menos. Revise bicos, pressão e coleta.'});
    else
      A.push({k:'erro', t:'CV de '+f(cal.cv,1)+'% entre as três coletas, acima do limite de '+f(cvLim,1)+'%. A máquina não repetiu a mesma vazão de uma passada para a outra. Revise pressão, bomba e a própria coleta antes de confiar na taxa.'});
  }
  if(op.deviationPct!=null){
    var ab=Math.abs(op.deviationPct);
    if(ab<=tol) A.push({k:'ok', t:'Taxa real a '+f(op.deviationPct,1)+'% da meta (tolerância ±'+f(tol,1)+'%).'});
    else if(ab<=tol*2) A.push({k:'aviso', t:'Desvio de taxa de '+f(op.deviationPct,1)+'%, acima da tolerância de ±'+f(tol,1)+'%. Ajuste a velocidade ou a vazão.'});
    else A.push({k:'erro', t:'Desvio de taxa de '+f(op.deviationPct,1)+'%, acima do dobro da tolerância. Não liberar sem recalibrar.'});
  }
  if(!(op.width>0)) A.push({k:'aviso', t:'Largura de trabalho zero: informe bicos e espaçamento, ou a largura da barra.'});
  if(!(op.speed>0)) A.push({k:'aviso', t:'Sem velocidade não há taxa em L/ha — a vazão sozinha não diz quanto o alvo recebe.'});
  if(!(calcBarraTaxa(b)>0)) A.push({k:'aviso', t:'Sem taxa-alvo (L/ha) não há contra o que comparar a vazão medida.'});
  var pp=calcBarraParcela(op,b);
  if(b.equipamento==='co2'&&pp&&pp.relacaoFaixa!=null&&!pp.passadas)
    A.push({k:'aviso', t:'A largura da parcela não é múltipla da faixa do costal ('+
      f(pp.faixaM,2)+' m). Defina no campo “Largura da barra” a faixa efetivamente aplicada para o volume e o percurso fecharem.'});
  return A;
}

/* Uma linha para o cabeçalho fechado — o estado da calibração tem de ser legível
   sem abrir a seção, senão ninguém lembra de conferir. */
function calcBarraResumo(op, b){
  b=b||_calcBarraEstado();
  op=op||calcBarraOperacao(b);
  if(!op) return 'motor não carregado';
  var AC=window.AplicacaoCore;
  var BC=window.BioCalculoCampo;
  function f(v,d){ return BC&&BC.formatSmartBR?BC.formatSmartBR(v,d==null?2:d):(AC?AC.formatNumber(v,d==null?2:d):String(v)); }
  var cal=op.calibration||{};
  if(!cal.valid) return 'não calibrada — '+(cal.completed||0)+'/'+(cal.requiredInputs||0)+' leituras';
  var avisos=calcBarraAvisos(op,b);
  var pior=avisos.some(function(a){return a.k==='erro';})?'⚠ ':(avisos.some(function(a){return a.k==='aviso';})?'• ':'✓ ');
  var p=[];
  if(op.actualRate!=null) p.push(f(op.actualRate,0)+' L/ha');
  if(op.deviationPct!=null) p.push('desvio '+f(op.deviationPct,1)+'%');
  if(cal.cv!=null) p.push('CV '+f(cal.cv,1)+'%');
  return pior+p.join(' · ');
}

function calcBarraSaidaHtml(){
  var b=_calcBarraEstado();
  var op=calcBarraOperacao(b);
  if(!op) return '<div class="calc-terr">⚠ O motor de aplicação (AplicacaoCore) não carregou. Recarregue o app.</div>';
  var AC=window.AplicacaoCore;
  var BC=window.BioCalculoCampo;
  function f(v,d){ return BC&&BC.formatSmartBR?BC.formatSmartBR(v,d==null?3:d):(AC?AC.formatNumber(v,d==null?2:d):String(v)); }
  function a(v,u){ return BC&&BC.formatAmount?BC.formatAmount(v,u):(f(v)+' '+u); }
  function ou(v,fmt){ return (v==null||!isFinite(v))?'—':fmt; }
  var cal=op.calibration||{};
  var h='<div class="calc-kv">'+
    '<span>Largura de trabalho</span><b>'+ou(op.width, f(op.width,2)+' m')+'</b>'+
    '<span>Vazão requerida</span><b>'+(op.requiredFlow>0?f(op.requiredFlow,3)+' L/min':'—')+'</b>'+
    '<span>Coleta esperada / bico</span><b>'+ou(op.requiredCollectionPerNozzleMl||null, a(op.requiredCollectionPerNozzleMl,'mL'))+'</b>'+
    '<span>Coleta esperada / barra</span><b>'+ou(op.requiredCollectionTotalMl||null, a(op.requiredCollectionTotalMl,'mL'))+'</b>'+
    '<span>Vazão medida</span><b>'+(op.measuredFlow>0?f(op.measuredFlow,3)+' L/min':'—')+'</b>'+
    '<span>Vazão por bico</span><b>'+(cal.perNozzleFlow>0?f(cal.perNozzleFlow,3)+' L/min':'—')+'</b>'+
    '<span>Taxa real</span><b>'+ou(op.actualRate, f(op.actualRate,1)+' L/ha')+'</b>'+
    '<span>Desvio da meta</span><b>'+ou(op.deviationPct, f(op.deviationPct,1)+' %')+'</b>'+
    '<span>Velocidade ideal</span><b>'+ou(op.idealSpeed, f(op.idealSpeed,2)+' km/h')+'</b>'+
    '<span>'+(_calcBarraMetodo(b)==='barra'?'CV entre repetições':'CV entre bicos')+'</span><b>'+ou(cal.cv, f(cal.cv,1)+' %')+'</b>'+
  '</div>';
  var pp=calcBarraParcela(op,b);
  if(b.equipamento==='co2'&&pp){
    var percurso=pp.passadas
      ? (pp.passadas+' passada'+(pp.passadas===1?'':'s')+' de '+f(_calcNum(_calcVal('calcLen')),2)+' m'+
         (pp.tempoPassadaS!=null?(' · '+f(pp.tempoPassadaS,2)+' s por passada'):'') )
      : (pp.percursoEquivalenteM!=null?('percurso equivalente '+f(pp.percursoEquivalenteM,2)+' m'):'faixa ainda não definida');
    h+='<div class="calc-prep"><span>Por parcela</span><b>'+a(pp.caldaAlvoMl,'mL')+'</b><small>'+f(pp.areaM2,3)+' m² · '+esc(percurso)+
       (pp.tempoTotalS!=null&&!pp.passadas?(' · '+f(pp.tempoTotalS,2)+' s na velocidade informada'):'')+'</small></div>';
  }
  /* O mesmo número com dois significados. Entre bicos, o CV mede UNIFORMIDADE DA
     FAIXA: alto quer dizer que parte da parcela recebe mais dose que a outra. Entre
     repetições da barra inteira, mede REPETIBILIDADE da máquina: alto quer dizer que a
     mesma máquina entregou diferente a cada passada. Chamar os dois de "CV das
     coletas" faria o sider parecer uniforme quando ninguém mediu uniformidade. */
  if(_calcBarraMetodo(b)==='barra' && cal.cv!=null)
    h+='<div class="calc-barrahint">Este CV é entre as três coletas da barra inteira — mede a repetibilidade da máquina, <b>não</b> a uniformidade entre bicos. Para uniformidade, é preciso coletar bico a bico.</div>';
  if(op.idealSpeed!=null && isFinite(op.idealSpeed))
    h+='<div class="calc-barrahint">Velocidade ideal = a que entrega a taxa-alvo com a vazão atual da máquina, sem trocar bico.</div>';
  calcBarraAvisos(op,b).forEach(function(a){
    h+='<div class="'+(a.k==='erro'?'calc-terr':(a.k==='ok'?'calc-ok':'calc-warn'))+'">'+
       (a.k==='erro'?'⚠ ':(a.k==='ok'?'✓ ':'• '))+esc(a.t)+'</div>';
  });
  return h;
}

function calcBarraHtml(){
  /* Estudo SÓ de drone: a seção de barra/costal não tem o que calibrar, e o aviso
     dela ("esta tela ainda não expõe") ficou velho — o drone tem a própria
     configuração de voo, com vazão medida, logo acima (uso 7). Estudo misto
     (T1–T2 drone, T3 trator) continua com a barra para quem usa barra. */
  try{
    var _stB=(typeof _calcStudy==='function')?_calcStudy():null, _qB=(typeof _calcSel!=='undefined'&&_calcSel)?_calcSel.qid:null;
    var _trB=(_stB&&_stB.tratamentos)||[];
    if(_trB.length && typeof calcDroneHtml==='function' && _trB.every(function(t){ return tratMetodo(_stB,_qB,t)==='drone'; })) return '';
  }catch(e){}
  var b=_calcBarraEstado();
  var op=calcBarraOperacao(b);
  var AC=window.AplicacaoCore;
  var BC=window.BioCalculoCampo;
  function f(v,d){ return BC&&BC.formatSmartBR?BC.formatSmartBR(v,d==null?3:d):(AC?AC.formatNumber(v,d==null?2:d):String(v)); }
  var _titBarra=b.equipamento==='co2'?'COSTAL CO₂ E CALIBRAÇÃO':'SIDER E CALIBRAÇÃO';
  var h='<div class="calc-barrah" onclick="_calcBarraToggle()">'+
        '<span>'+(_calcBarraAberta?'▾':'▸')+' '+_titBarra+'</span>'+
        '<span class="calc-barrares">'+esc(calcBarraResumo(op,b))+'</span></div>';
  if(!_calcBarraAberta) return h;

  function opt(v,rot,atual){ return '<option value="'+esc(v)+'"'+(String(atual)===String(v)?' selected':'')+'>'+esc(rot)+'</option>'; }
  function campo(rot,chave,step,extra,estr){
    return '<div class="calc-f"><span class="calc-lab">'+esc(rot)+'</span>'+
      '<input class="calc-inp" type="text" inputmode="decimal" value="'+esc(b[chave])+'" '+(extra||'')+
      ' on'+(estr?'change':'input')+'="_calcBarraCampo(\''+chave+'\',this.value'+(estr?',1':'')+')"></div>';
  }
  h+='<div class="calc-grid">'+
    '<div class="calc-f"><span class="calc-lab">Equipamento</span>'+
      '<select class="calc-sel" onchange="_calcBarraCampo(\'equipamento\',this.value,1)">'+
      Object.keys(CALC_BARRA_EQUIP).map(function(k){ return opt(k,CALC_BARRA_EQUIP[k],b.equipamento); }).join('')+'</select></div>'+
    /* O sider não escolhe método: nele não se coleta bico a bico. Oferecer a escolha
       seria oferecer uma medição que ninguém faz nessa máquina. */
    (b.equipamento==='tractor' ? '' :
      '<div class="calc-f"><span class="calc-lab">Método de coleta</span>'+
      '<select class="calc-sel" onchange="_calcBarraCampo(\'metodo\',this.value,1)">'+
      opt('individual','Bico a bico',_calcBarraMetodo(b))+opt('barra','Barra inteira',_calcBarraMetodo(b))+'</select></div>')+
    campo('Nº de bicos','bicos','1','min="1"',true)+
    campo('Espaçamento entre bicos (m)','espacamento','0.01','')+
    campo('Largura da barra (m)','larguraManual','0.01','placeholder="0 = bicos × espaçamento"')+
    campo('Velocidade (km/h)','velocidade','0.1','')+
    campo('Tempo de coleta (s)','tempoS','1','')+
    campo('Taxa-alvo (L/ha)','taxaAlvo','1','placeholder="vazio = volume padrão"')+
    campo('Tolerância de taxa (±%)','tolerancia','0.5','')+
    campo('Limite de CV (%)','cvLimite','0.5','')+
  '</div>';

  /* De onde veio o que já está preenchido. Mesma regra do "✓ Parcela do protocolo"
     lá em cima: derivar é bom, derivar sem dizer de onde é que não. */
  var pr=_calcBarraProto(), proc=[];
  if(pr.equipamentoTexto) proc.push(pr.equipamentoTexto);
  if(pr.bicos!=null) proc.push(pr.bicos+' '+_nP(pr.bicos,'bico','bicos')+'');
  if(pr.espacamento!=null) proc.push(f(pr.espacamento,2)+' m entre bicos');
  if(pr.ponta) proc.push('ponta '+pr.ponta);
  if(pr.pressao) proc.push(pr.pressao);
  if(proc.length) h+='<div class="calc-barrahint">✓ Do protocolo: '+esc(proc.join(' · '))+' — confira e ajuste se preciso.</div>';
  try{ h+=perfilEquipOfertaHtml(b); }catch(e){}
  if(pr.naoSuportado) h+='<div class="calc-warn">• O protocolo diz '+esc(pr.naoSuportado)+'. Estes números são para barra ou costal: não use para esse equipamento.</div>';

  var alvo=(op&&op.requiredCollectionPerNozzleMl>0&&isFinite(op.requiredCollectionPerNozzleMl))
    ? ('Meta por bico: '+f(op.requiredCollectionPerNozzleMl,1)+' mL em '+f(_calcNum(b.tempoS),0)+' s.')
    : 'Preencha bicos, espaçamento, velocidade e taxa-alvo para saber quanto cada bico deveria coletar.';
  h+='<div class="calc-barrahint">'+esc(alvo)+' Anote o que cada bico realmente coletou — inclusive o zero.</div>';
  if(b.antigas) h+='<div class="calc-warn">• Leituras '+esc(b.antigas==='sem data'?b.antigas:('de '+isoToBR(b.antigas)))+' não entram: a coleta vale para o dia em que foi feita.</div>';

  /* Sem nº de bicos declarado não se desenha a matriz. Uma linha solta convidaria a
     medir "o bico", e a coleta entraria como se a barra tivesse um bico só. */
  if(_calcBarraMetodo(b)!=='barra' && !(_calcNum(b.bicos)>0)){
    h+='<div class="calc-warn">• Informe o nº de bicos para abrir a planilha de coleta.</div>'+
       '<div id="calcBarraOut">'+calcBarraSaidaHtml()+'</div>';
    return h;
  }

  if(_calcBarraMetodo(b)==='barra'){
    h+='<div class="calc-mix"><div class="calc-mixh" style="grid-template-columns:minmax(0,1fr) repeat(3,minmax(0,1fr))">'+
       '<span>Barra inteira</span><span>1ª (mL)</span><span>2ª (mL)</span><span>3ª (mL)</span></div>'+
       '<div class="calc-mixr" style="grid-template-columns:minmax(0,1fr) repeat(3,minmax(0,1fr))"><span>Coleta</span>'+
       [0,1,2].map(function(j){
         return '<input class="calc-inp calc-barrainp" type="text" inputmode="decimal" value="'+esc((b.leiturasBarra||[])[j]||'')+
                '" oninput="_calcBarraLeitura(0,'+j+',this.value)">';
       }).join('')+'</div></div>';
  }else{
    var linhas=_calcBarraLinhas(b);
    h+='<div class="calc-mix"><div class="calc-mixh" style="grid-template-columns:minmax(0,.7fr) repeat(3,minmax(0,1fr)) minmax(0,.8fr)">'+
       '<span>Bico</span><span>1ª (mL)</span><span>2ª (mL)</span><span>3ª (mL)</span><span>Média</span></div>';
    linhas.forEach(function(r,i){
      var med=(op&&op.calibration&&(op.calibration.means||[])[i]);
      h+='<div class="calc-mixr" style="grid-template-columns:minmax(0,.7fr) repeat(3,minmax(0,1fr)) minmax(0,.8fr)">'+
         '<span>'+(i+1)+'</span>'+
         [0,1,2].map(function(j){
           return '<input class="calc-inp calc-barrainp" type="text" inputmode="decimal" value="'+esc(r[j])+
                  '" oninput="_calcBarraLeitura('+i+','+j+',this.value)">';
         }).join('')+
         '<b>'+((med==null)?'—':f(med,1))+'</b></div>';
    });
    h+='</div>';
  }

  h+='<div id="calcBarraOut">'+calcBarraSaidaHtml()+'</div>';
  return h;
}

/* Duas sincronizações, de propósito. A seção inteira só é redesenhada quando muda a
   ESTRUTURA (nº de bicos, método, equipamento); digitar uma leitura redesenha apenas
   a saída, senão o campo perderia o foco a cada tecla. */
function _calcBarraSync(){
  var box=document.getElementById('calcBarraBox'); if(!box) return;
  box.innerHTML=calcBarraHtml();
}
function _calcBarraOutSync(){
  var out=document.getElementById('calcBarraOut');
  if(out) out.innerHTML=calcBarraSaidaHtml();
  var res=document.querySelector('#calcBarraBox .calc-barrares');
  if(res) res.textContent=calcBarraResumo();
  try{ _calcMemSync(); }catch(e){}
}
function _calcBarraToggle(){ _calcBarraAberta=!_calcBarraAberta; _calcBarraSync(); }

function _calcBarraCampo(chave, valor, estrutural){
  var b=_calcBarraEstado();
  b[chave]=valor;
  _calcBarraSalvar();
  if(estrutural) _calcBarraSync(); else _calcBarraOutSync();
}
function _calcBarraLeitura(i, j, valor){
  var b=_calcBarraEstado();
  if(_calcBarraMetodo(b)==='barra'){
    if(!Array.isArray(b.leiturasBarra)) b.leiturasBarra=['','',''];
    b.leiturasBarra[j]=valor;
  }else{
    if(!Array.isArray(b.leiturasBico)) b.leiturasBico=[];
    while(b.leiturasBico.length<=i) b.leiturasBico.push(['','','']);
    if(!Array.isArray(b.leiturasBico[i])) b.leiturasBico[i]=['','',''];
    b.leiturasBico[i][j]=valor;
  }
  b.dia=_calcBarraHoje(); b.antigas='';
  _calcBarraSalvar();
  _calcBarraOutSync();
  /* A média do bico fica na mesma linha da leitura: recalcular sem repintá-la
     deixaria um número velho ao lado do valor novo. */
  if(_calcBarraMetodo(b)!=='barra'){
    var op=calcBarraOperacao(b), AC=window.AplicacaoCore;
    var med=op&&op.calibration&&(op.calibration.means||[])[i];
    var linha=document.querySelectorAll('#calcBarraBox .calc-mix .calc-mixr')[i];
    var alvo=linha?linha.querySelector('b'):null;
    if(alvo) alvo.textContent=(med==null)?'—':(AC?AC.formatNumber(med,1):String(med));
  }
}

/* O que vai para a memória de cálculo. Só entra barra que foi de fato calibrada:
   bloco vazio num registro BPL sugere calibração que não houve, e sugerir isso é
   pior do que omitir. */
function calcBarraCfg(){
  var b=_calcBarraEstado();
  var op=calcBarraOperacao(b);
  if(!op||!op.calibration||!op.calibration.valid) return null;
  var AC=window.AplicacaoCore;
  var cal=op.calibration;
  var pp=calcBarraParcela(op,b);
  return {
    motor:'AplicacaoCore', motorVersao:(AC&&AC.VERSION)||'?',
    equipamento:((b.equipamento==='tractor')?'tractor':'co2'),
    equipamentoRotulo:(CALC_BARRA_EQUIP[b.equipamento]||CALC_BARRA_EQUIP.co2),
    bicos:Math.max(1,Math.round(_calcNum(b.bicos))||1),
    espacamentoM:_calcNum(b.espacamento),
    larguraManualM:_calcNum(b.larguraManual),
    velocidadeKmH:_calcNum(b.velocidade),
    tempoColetaS:_calcNum(b.tempoS),
    metodo:(_calcBarraMetodo(b)==='barra')?'barra inteira':'bico a bico',
    /* Ponta e pressao nao entram em conta nenhuma, mas "4 L/min" sem dizer com que
       ponta e a que pressao nao se reproduz. Vem do protocolo, nao vira campo. */
    ponta:(_calcBarraProto().ponta||null),
    pressao:(_calcBarraProto().pressao||null),
    taxaAlvoLHa:calcBarraTaxa(b),
    toleranciaPct:_calcBarraTol(b), cvLimitePct:_calcBarraCv(b),
    coletaEm:(b.dia||null),
    leituras:(_calcBarraMetodo(b)==='barra')?{barra:(b.leiturasBarra||[]).slice(0,3)}:{bicos:_calcBarraLinhas(b)},
    resultado:{
      larguraM:op.width, velocidadeKmH:op.speed,
      vazaoMedidaLMin:op.measuredFlow, vazaoRequeridaLMin:op.requiredFlow,
      vazaoPorBicoLMin:cal.perNozzleFlow,
      coletaEsperadaBarraMl:op.requiredCollectionTotalMl,
      coletaEsperadaPorBicoMl:op.requiredCollectionPerNozzleMl,
      taxaRealLHa:op.actualRate, desvioPct:op.deviationPct,
      velocidadeIdealKmH:op.idealSpeed, cvPct:cal.cv,
      areaParcelaM2:pp?pp.areaM2:null,
      caldaAlvoParcelaMl:pp?pp.caldaAlvoMl:null,
      passadasPorParcela:pp?pp.passadas:null,
      tempoPorPassadaS:pp?pp.tempoPassadaS:null,
      percursoEquivalenteM:pp?pp.percursoEquivalenteM:null,
      tempoTotalParcelaS:pp?pp.tempoTotalS:null,
      mediasPorBicoMl:(cal.means||[]).slice()
    },
    avisos:calcBarraAvisos(op,b).map(function(a){ return a.k+': '+a.t; })
  };
}
