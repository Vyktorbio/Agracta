/* AGRACTA — CHUVA DEPOIS DA APLICAÇÃO E JANELA AMBIENTAL
 *
 * Tirado do app.js na versão 494, sem mudar o corpo de nenhuma função.
 * Aqui mora o que responde "o que aconteceu entre a aplicação e a
 * avaliação": a chuva nas horas depois da aplicação (consulta à estação,
 * resumo, ressalvas e o registro manual) e a janela ambiental gravada na
 * avaliação (chuva, temperatura e cobertura dos dias da estação desde a
 * aplicação anterior).
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções, uma constante e
 * estados vazios; não lê o aparelho.
 */

/* ===================== CHUVA DEPOIS DA APLICAÇÃO =================================
   A janela ambiental responde "o que aconteceu ENTRE a aplicação e a avaliação".
   Falta a pergunta que decide se a aplicação valeu: choveu LOGO DEPOIS? Produto
   lavado três horas após a pulverização não é produto que não funcionou — e sem
   esse dado o ensaio conclui a coisa errada com toda a confiança do mundo.

   O carimbo já guarda o instante e o clima da hora da pulverização; a estação já
   guarda o histórico. O que faltava era o fio: nada olhava para as horas
   SEGUINTES.

   A conta mora no proxy (`/clima/pos`), pela mesma razão da janela: são N
   chamadas à Ecowitt, o fan-out é dele, e o cache aproveita entre estudos da
   mesma estação. Aqui fica o que só o app pode fazer — guardar o que foi lido.

   E vale o mesmo que vale para a janela: FICA GRAVADA, não recalculada. A leitura
   muda quando a Ecowitt reprocessa, num registro BPL vale o que foi lido quando se
   registrou, e a aplicação precisa abrir offline. Reconsultar não apaga: a
   anterior vira histórico.

   DUAS DECLARAÇÕES ACOMPANHAM O NÚMERO, SEMPRE. Se a aplicação não tem hora, a
   conta é do dia inteiro — e "choveu 12 mm depois de pulverizar" vira "choveu
   12 mm no dia em que se pulverizou", que é outra frase. E se a janela ainda não
   fechou, 0 mm não é resposta: é uma janela aberta. ============================= */

var _posSeq=0, _posEstado={};      /* chave -> 'buscando' | 'erro' | null */
var POS_HORAS_PADRAO=48;

function posDaAplicacao(ap){ return (ap&&ap.pos)||null; }
function _posChave(qid, sid, apid){ return 'pos|'+qid+'|'+sid+'|'+apid; }

function consultarPos(qid, sid, ap, horas, forcar, cb){
  cb=cb||function(){};
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  if(!study||!ap||!ap.data){ cb(null); return; }
  if(ap.pos && !forcar){ cb(ap.pos); return; }

  /* Numa bancada não chove. Oferecer isso ali seria a §7-bis de novo. */
  if(typeof isQuadraLab==='function' && isQuadraLab(qid)){
    cb({erro:'Aplicação de bancada não tem chuva depois.'}); return;
  }
  var mac=(typeof _stationMacForQuadra==='function')?_stationMacForQuadra(qid):null;
  if(!mac){ cb({erro:'Esta quadra não tem estação meteorológica associada.'}); return; }

  var h=Math.max(1,parseInt(horas||POS_HORAS_PADRAO,10)||POS_HORAS_PADRAO);
  var chave=_posChave(qid,sid,ap.id), seq=++_posSeq;
  _posEstado[chave]='buscando';
  var dataPed=ap.data, horaPed=ap.hora||null;
  var url=NDVI_PROXY+'/clima/pos?mac='+encodeURIComponent(mac)+
          '&data='+encodeURIComponent(ap.data)+
          (ap.hora?('&hora='+encodeURIComponent(String(ap.hora).slice(0,5))):'')+
          '&horas='+encodeURIComponent(h);
  proxyFetch(url).then(function(r){ return r.json(); }).then(function(d){
    if(seq!==_posSeq && _posEstado[chave]!=='buscando') return;
    if(!d || d.error){ _posEstado[chave]='erro'; cb({erro:(d&&d.error)||'Não foi possível ler a chuva depois da aplicação.'}); return; }
    _posEstado[chave]=null;
    /* a rede demorou: grava no registro de agora, não na cópia de antes (603) */
    ap=_carimboFind(qid,sid,ap.id,'apl')||ap;
    /* a data ou a hora mudou enquanto a leitura vinha: ela é da data antiga */
    if(ap.data!==dataPed || (ap.hora||null)!==horaPed){ cb({erro:'A data da aplicação mudou. Consulte a chuva de novo.'}); return; }
    var p={
      data:ap.data, hora:(ap.hora||null), horas:d.horas,
      horaConhecida:!!d.hora_conhecida, completa:!!d.completa,
      dias:d.dias, diasComLeitura:d.dias_com_leitura, coberturaPct:d.cobertura_pct,
      diasSemLeitura:(d.dias_sem_leitura||[]),
      chuvaMm:d.chuva_mm, choveu:d.choveu,
      primeiraChuvaHoras:d.primeira_chuva_horas,
      fonte:d.fonte, mac:mac, ts:Date.now(), iso:new Date().toISOString(),
      app:(typeof APP_VER!=='undefined'?APP_VER:null)
    };
    if(ap.pos){ ap.posAnteriores=(ap.posAnteriores||[]); ap.posAnteriores.push(ap.pos); }
    ap.pos=p;
    ap._ts=_agoraTS(ap._ts);
    try{ save(); }catch(e){}
    cb(p);
  }).catch(function(){
    _posEstado[chave]='erro';
    cb({erro:'Servidor de clima sem resposta.'});
  });
}

/* Uma linha, do jeito que se lê em voz alta: "18 mm nas 48 h seguintes — a
   primeira chuva 3,2 h depois". */
function posResumo(p){
  if(!p||p.erro) return (p&&p.erro)||'';
  var horas=p.horas+' h';
  if(p.chuvaMm==null) return 'sem leitura da estação nas '+horas+' seguintes';
  function n(v){ return (v==null||!isFinite(v))?null:String(Number(v).toFixed(1)).replace('.',','); }
  var parcial=!p.completa || p.coberturaPct<100;
  if(!p.choveu) return parcial?'sem chuva nas leituras disponíveis — janela de '+horas+' parcial':'não choveu nas '+horas+' seguintes';
  var s=n(p.chuvaMm)+' mm '+(parcial?'nas leituras disponíveis — janela de '+horas+' parcial':'nas '+horas+' seguintes');
  if(p.primeiraChuvaHoras!=null) s+=' — a primeira chuva '+n(p.primeiraChuvaHoras)+' h depois';
  return s;
}

/* As ressalvas não são rodapé: cada uma muda como se lê o número de cima. */
function posRessalvas(p){
  if(!p||p.erro) return [];
  var r=[];
  if(!p.completa) r.push('A janela ainda não fechou: o total acima é parcial e vai mudar.');
  if(!p.horaConhecida) r.push('A aplicação não registrou hora, então a conta é do DIA INTEIRO — '+
    'a chuva que caiu antes de pulverizar está incluída.');
  if(p.coberturaPct<100){
    if(!p.diasComLeitura) r.push('A estação não tinha leitura em nenhum dia desta janela — nada acima pôde ser calculado.');
    else r.push('Atenção: '+p.diasComLeitura+' de '+p.dias+' dias com leitura ('+p.coberturaPct+'%). '+
                'A chuva dos dias sem leitura não entra no total.');
  }
  return r;
}

function posBlocoHtml(qid, sid, ap){
  if(!ap||!ap.data) return '';
  if(typeof isQuadraLab==='function' && isQuadraLab(qid)) return '';
  var p=posDaAplicacao(ap);
  var chave=_posChave(qid,sid,ap.id), estado=_posEstado[chave];

  /* Fazenda sem estação (o caso comum no campo): o pluviômetro da sede é a
     fonte. Sem isso, "choveu 20 mm 2 h depois" ficava só no caderno. */
  var _temEst=(typeof _stationMacForQuadra==='function')&&!!_stationMacForQuadra(qid);
  var _fin=false; try{ var _stF=((data[qid]||{}).estudos||[]).filter(function(s){return s&&s.id===sid;})[0]; _fin=!!(_stF && typeof estudoFinalizado==='function' && estudoFinalizado(_stF)); }catch(e){}
  if(_fin && !p) return ''; /* finalizado: só mostra o que já foi gravado */
  if(_fin) _temEst=false;
  var _pluvBtn=_fin?'':'<button class="jan-btn'+(_temEst?' mini':'')+'" onclick="posManual(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',\''+_jsArg(ap.id)+'\')">'+(p?'Corrigir leitura do pluviômetro':'Anotar chuva (pluviômetro)')+'</button>';
  if(!p){
    if(estado==='buscando') return '<div class="jan-linha">Lendo a chuva depois da aplicação…</div>';
    return '<div class="jan-linha">'+
      (_temEst?('<button class="jan-btn" onclick="posBuscar(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',\''+_jsArg(ap.id)+'\')">'+
      'Choveu depois? (48 h)</button>'):'')+_pluvBtn+
      (estado==='erro'?'<span class="jan-erro">falhou na última tentativa</span>':'')+'</div>';
  }

  var lavou=(p.chuvaMm!=null && p.choveu && p.primeiraChuvaHoras!=null && p.primeiraChuvaHoras<=6);
  var h='<div class="jan-bloco'+(lavou?' pos-lavou':'')+'"><div class="jan-t">Chuva depois desta aplicação</div>'+
        '<div class="jan-resumo">'+esc(posResumo(p))+'</div>';
  /* Chuva nas primeiras horas não é detalhe do rodapé: é a explicação mais
     provável de um resultado ruim, e quem lê o cartão precisa tropeçar nela. */
  if(lavou) h+='<div class="jan-det pos-alerta">⚠ Chuva nas primeiras horas depois da aplicação — '+
    'considere a possibilidade de lavagem ao interpretar este ensaio.</div>';
  var res=posRessalvas(p);
  if(p.data && (p.data!==ap.data || (p.hora||'')!==(ap.hora||''))) res.unshift('Leitura feita para '+
    (((typeof isoToBR==='function')&&isoToBR(p.data))||p.data)+(p.hora?(' às '+p.hora):'')+', antes da correção da data ou da hora.');
  if(res.length) h+='<div class="jan-cob">⚠ '+res.map(esc).join('<br>⚠ ')+'</div>';
  if(p.fonte==='pluviometro'){
    h+='<div class="jan-pe">Pluviômetro · anotado'+(p.por?(' por '+esc(p.por)):'')+' em '+esc((function(){ try{ return new Date(p.ts).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}); }catch(e){ return p.iso; } })())+
       (p.obs?(' · '+esc(p.obs)):'')+_pluvBtn+'</div>';
    return h+'</div>';
  }
  h+='<div class="jan-pe">Estação · lido em '+
     esc((function(){ try{ return new Date(p.ts).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}); }catch(e){ return p.iso; } })())+
     (_fin?'':
     '<button class="jan-btn mini" onclick="posBuscar(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',\''+_jsArg(ap.id)+'\',24,1)">24 h</button>'+
     '<button class="jan-btn mini" onclick="posBuscar(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',\''+_jsArg(ap.id)+'\',48,1)">48 h</button>'+
     '<button class="jan-btn mini" onclick="posBuscar(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',\''+_jsArg(ap.id)+'\',72,1)">72 h</button>')+
     '</div>';
  return h+'</div>';
}

/* Chuva anotada à mão (pluviômetro). Mesmo formato do que vem da estação,
   para o alerta de lavagem e o relatório lerem igual; fonte diz a origem. */
function posManual(qid, sid, apid){
  if(typeof _bloqueadoPorFinalizacao==='function' && _bloqueadoPorFinalizacao(qid,sid)) return; /* estudo finalizado não recebe chuva nova */
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  var ap=study&&(study.aplicacoes||[]).filter(function(a){return a.id===apid;})[0];
  if(!ap) return;
  var p0=(ap.pos&&ap.pos.fonte==='pluviometro')?ap.pos:null;
  function br(v){ return v==null?'':String(v).replace('.',','); }
  _formulario({titulo:'Chuva depois da aplicação', sub:'Aplicação de '+isoToBR(ap.data)+(ap.hora?(' às '+ap.hora):'')+'. Leitura do pluviômetro.', ok:'Gravar',
    campos:[{id:'mm',rotulo:'Chuva (mm)',obrigatorio:true,valor:p0?br(p0.chuvaMm):'',placeholder:'0 se não choveu'},
            {id:'horas',rotulo:'Janela (horas depois da aplicação)',obrigatorio:true,valor:p0?p0.horas:48},
            {id:'primeira',rotulo:'Começou a chover quantas horas depois?',valor:p0?br(p0.primeiraChuvaHoras):'',placeholder:'ex.: 2,5',dica:'Até 6 h depois o app avisa possível lavagem.'},
            {id:'obs',rotulo:'Observação',valor:p0?(p0.obs||''):'',placeholder:'ex.: pancada forte, enxurrada no bloco 2'}]},
    function(v){
      var mm=_numBR(v.mm,NaN), hs=parseInt(v.horas,10), pr=(v.primeira===''?null:_numBR(v.primeira,NaN));
      if(!isFinite(mm)||mm<0||mm>500) return 'Chuva em mm, entre 0 e 500.';
      if(!(hs>=1&&hs<=240)) return 'Janela entre 1 e 240 horas.';
      if(pr!=null&&(!isFinite(pr)||pr<0||pr>hs)) return 'A primeira chuva tem de cair dentro da janela (0 a '+hs+' h).';
      if(mm>0&&pr==null) return 'Choveu: informe quantas horas depois começou.';
      var quem=(typeof _authUser!=='undefined'&&_authUser&&(_authUser.displayName||_authUser.email))||'';
      /* A janela só fecha quando o tempo passa: anotar 0 mm no dia da aplicação
         dizia "não choveu nas 48 h seguintes". Sem hora, conta do fim do dia. */
      var ini=_agLocalEpoch(ap.data,ap.hora||'23:59'), fechou=isFinite(ini)?Date.now()>=ini+hs*3600000:false;
      var p={data:ap.data,hora:(ap.hora||null),horas:hs,horaConhecida:!!ap.hora,completa:fechou,dias:null,diasComLeitura:null,coberturaPct:100,
             chuvaMm:mm,choveu:mm>0,primeiraChuvaHoras:(mm>0?pr:null),fonte:'pluviometro',manual:true,obs:v.obs||'',por:quem,
             ts:Date.now(),iso:new Date().toISOString(),app:(typeof APP_VER!=='undefined'?APP_VER:null)};
      if(ap.pos){ ap.posAnteriores=(ap.posAnteriores||[]); ap.posAnteriores.push(ap.pos); }
      ap.pos=p; ap._ts=_agoraTS(ap._ts);
      try{ logStudyAuditInObject(study,'chuva_pos_aplicacao','Aplicação de '+isoToBR(ap.data)+': '+posResumo(p)+' (pluviômetro)'); }catch(e){}
      try{ save(); }catch(e){}
      try{ openStudyDetail(qid,sid); }catch(e){}
    });
}
function posBuscar(qid, sid, apid, horas, forcar){
  if(typeof _bloqueadoPorFinalizacao==='function' && _bloqueadoPorFinalizacao(qid,sid)) return;
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  var ap=study&&(study.aplicacoes||[]).filter(function(a){return a.id===apid;})[0];
  if(!ap) return;
  _posEstado[_posChave(qid,sid,apid)]='buscando';
  try{ openStudyDetail(qid,sid); }catch(e){}
  consultarPos(qid, sid, ap, horas||POS_HORAS_PADRAO, !!forcar, function(r){
    if(r&&r.erro && typeof _stxToast==='function') _stxToast(r.erro);
    try{ openStudyDetail(qid,sid); }catch(e){}
  });
}

/* ===================== JANELA AMBIENTAL (roadmap §9) =============================
   O carimbo guarda o INSTANTE de cada evento: fazia 26 °C e 60% de UR quando se
   aplicou. Isso responde "em que condição foi aplicado" e não responde a outra
   pergunta, que é a que explica o resultado do ensaio:

       o que aconteceu ENTRE a aplicação e esta avaliação?

   Choveu 72 mm dois dias depois da aplicação? Passou de 31 °C na semana do
   florescimento? Ficou quinze dias sem chuva? É isso que separa "o produto não
   funcionou" de "o produto foi lavado", e nenhum instante isolado diz.

   A janela vai GRAVADA na avaliação, não recalculada a cada abertura. Duas razões:
   a leitura de uma estação pode mudar quando a Ecowitt reprocessa, e o que vale num
   registro BPL é o que foi lido quando se registrou; e a avaliação precisa poder ser
   lida offline, no campo, sem rede.

   COBERTURA VAI JUNTO, SEMPRE. Uma média de 11 dias apresentada como "os 14 dias da
   janela" é mentira — e é o tipo de mentira que passa despercebida porque o número
   parece limpo. ================================================================== */

var _janelaSeq=0, _janelaEstado={};   /* chave -> 'buscando' | 'erro' | null */

/* A aplicação que precede esta avaliação. É dela que a janela parte: o intervalo que
   interessa é o que o tratamento passou exposto, não o calendário inteiro do estudo. */
function janelaAplicacaoAnterior(study, av){
  if(!study||!av||!av.data) return null;
  var ord=function(l){ return l.sort(function(a,b){ return (String(a.data)+String(a.hora||'')).localeCompare(String(b.data)+String(b.hora||'')); }); };
  var antes=ord((study.aplicacoes||[]).filter(function(a){ return a.data && a.data<av.data; }));
  /* No mesmo dia, só a aplicação feita antes da leitura; sem as duas horas, vale a
     de dia anterior. A aplicação da tarde escondia o intervalo desde a anterior. */
  var noDia=ord((study.aplicacoes||[]).filter(function(a){ return a.data===av.data; }));
  var antesNoDia=noDia.filter(function(a){ return a.hora && av.hora && String(a.hora)<=String(av.hora); });
  if(antesNoDia.length) return antesNoDia[antesNoDia.length-1];
  if(antes.length) return antes[antes.length-1];
  return noDia.length?noDia[noDia.length-1]:null;
}

function janelaDaAvaliacao(av){ return (av&&av.janela)||null; }
function _janelaChave(qid, sid, avid){ return qid+'|'+sid+'|'+avid; }

/* Busca e grava. Só grava se ainda não houver — uma janela regravada depois mudaria
   o registro do que foi lido no dia, que é justamente o que ele existe para guardar.
   `forcar` é para o botão de reconsultar, e aí a anterior vira histórico. */
function consultarJanela(qid, sid, av, forcar, cb){
  cb=cb||function(){};
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  if(!study||!av||!av.data){ cb(null); return; }
  if(av.janela && !forcar){ cb(av.janela); return; }

  var ap=janelaAplicacaoAnterior(study, av);
  if(!ap){ cb({erro:'Esta avaliação não tem aplicação anterior no estudo — sem ponto de partida para a janela.'}); return; }
  if(ap.data===av.data){ cb({erro:'A avaliação é do mesmo dia da aplicação: não há intervalo a resumir.'}); return; }

  var mac=(typeof _stationMacForQuadra==='function')?_stationMacForQuadra(qid):null;
  if(!mac){ cb({erro:'Esta quadra não tem estação meteorológica associada.'}); return; }

  var chave=_janelaChave(qid,sid,av.id), seq=++_janelaSeq;
  _janelaEstado[chave]='buscando';
  var url=NDVI_PROXY+'/clima/janela?mac='+encodeURIComponent(mac)+
          '&de='+encodeURIComponent(ap.data)+'&ate='+encodeURIComponent(av.data);
  proxyFetch(url).then(function(r){ return r.json(); }).then(function(d){
    if(seq!==_janelaSeq && _janelaEstado[chave]!=='buscando') return;
    if(!d || d.error){ _janelaEstado[chave]='erro'; cb({erro:(d&&d.error)||'Não foi possível montar a janela.'}); return; }
    _janelaEstado[chave]=null;
    var j={
      de:ap.data, ate:av.data, aplicacao:ap.id,
      dias:d.dias, diasComLeitura:d.dias_com_leitura, coberturaPct:d.cobertura_pct,
      diasSemLeitura:(d.dias_sem_leitura||[]),
      chuvaMm:d.chuva_mm, diasComChuva:d.dias_com_chuva,
      tempMedia:d.temp_media, tempMax:d.temp_max, tempMin:d.temp_min,
      urMedia:d.ur_media, ventoMedio:d.vento_medio, rajadaMax:d.rajada_max,
      radiacaoMedia:d.radiacao_media,
      /* Dia a dia da estação: os graus-dia e o estresse saem dele com a base do
         estudo (modulos/graus-dia.js). Gravado junto, pela mesma razão da janela. */
      diario:(Array.isArray(d.diario)?d.diario.map(function(x){
        /* Só o que as contas usam, com nomes curtos: o estudo inteiro viaja num
           documento só, e uma janela de 60 dias não pode pesar o dobro. */
        return {data:x.data, tmax:x.temp_max, tmin:x.temp_min, ur:x.ur, chuva:x.chuva};
      }):null),
      fonte:d.fonte, mac:mac, ts:Date.now(), iso:new Date().toISOString(),
      app:(typeof APP_VER!=='undefined'?APP_VER:null)
    };
    /* Reconsultar não apaga: a leitura anterior vira histórico, como a memória de
       cálculo já faz. Uma janela refeita depois de a estação reprocessar é
       informação, não correção silenciosa. */
    av=_carimboFind(qid,sid,av.id,'aval')||av; /* idem (603) */
    if(av.janela){ av.janelasAnteriores=(av.janelasAnteriores||[]); av.janelasAnteriores.push(av.janela); }
    av.janela=j;
    av._ts=_agoraTS(av._ts);
    try{ save(); }catch(e){}
    cb(j);
  }).catch(function(){
    _janelaEstado[chave]='erro';
    cb({erro:'Servidor de clima sem resposta.'});
  });
}

/* Uma linha, do jeito que se lê em voz alta: "14 dias, 72 mm, média 24,6 °C..." */
function janelaResumo(j){
  if(!j||j.erro) return (j&&j.erro)||'';
  function n(v,d){ return (v==null||!isFinite(v))?null:String(Number(v).toFixed(d==null?1:d)).replace('.',','); }
  var p=[];
  p.push(j.dias+' dia'+(j.dias===1?'':'s'));
  if(n(j.chuvaMm)!=null) p.push(n(j.chuvaMm)+' mm');
  if(n(j.tempMedia)!=null) p.push('média '+n(j.tempMedia)+' °C');
  if(n(j.tempMax)!=null) p.push('máx '+n(j.tempMax)+' °C');
  if(j.diasComChuva!=null) p.push(j.diasComChuva+' dia'+(j.diasComChuva===1?'':'s')+' com chuva');
  return p.join(' · ');
}

/* A cobertura não é rodapé: quando a estação faltou, isso muda como se lê o número
   de cima. Por isso ela sai como frase, e não como percentual solto. */
function janelaCobertura(j){
  if(!j||j.erro) return '';
  if(j.coberturaPct>=100) return '';
  if(!j.diasComLeitura) return 'A estação não tinha leitura em nenhum dia desta janela — os valores acima não puderam ser calculados.';
  return 'Atenção: '+j.diasComLeitura+' de '+j.dias+' dias com leitura ('+j.coberturaPct+'%). '+
         'Os números acima descrevem só esses dias — a chuva dos '+(j.dias-j.diasComLeitura)+
         ' dias sem leitura não entra no total.';
}
