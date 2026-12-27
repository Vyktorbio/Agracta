/* AGRACTA — GRAUS-DIA E ÍNDICES DE ESTRESSE NO CLIMA DO ESTUDO
 *
 * Pedido de uso: "calcular graus-dia e índices de estresse a partir do clima do
 * estudo, para explicar atraso de sintoma ou de estádio".
 *
 * Duas portas, as duas lendo o dia a dia da estação da quadra:
 *
 *  - NO CARTÃO DA AVALIAÇÃO, dentro da janela ambiental: graus-dia, DPV, maior
 *    sequência seca e dias de calor e de frio ENTRE a aplicação anterior e a
 *    leitura. Vêm do dia a dia que a janela já GRAVA na avaliação; nada novo é
 *    consultado. Janela gravada antes desta versão não tem o dia a dia: o cartão
 *    diz isso e o "reconsultar" resolve.
 *  - NA FICHA DO ESTUDO, seção "Graus-dia e estresse": tudo desde o plantio (ou
 *    desde a 1ª aplicação, sem plantio), e os graus-dia acumulados até cada
 *    avaliação, ao lado do estádio registrado. É aí que se vê se o estádio
 *    "atrasado" chegou com os graus-dia de sempre.
 *
 * A seção do estudo NÃO GRAVA o clima: é consulta, refeita a cada pedido (o
 * proxy guarda 6 h). O clima que vira registro continua sendo o da janela,
 * gravado na avaliação. O que se grava no estudo é só a base escolhida pelo
 * técnico (study.grausDia), com trilha, porque muda o número de todo mundo.
 *
 * As contas e as fontes moram em vendor/graus-dia-core.js (motor puro).
 *
 * Script clássico, carregado antes do app.js: tudo é global. Ao carregar, este
 * arquivo só define funções e estados vazios; não lê o aparelho nem a nuvem.
 */

var _gdEstudo={}, _gdEstado={};   /* qid|sid -> resultado da consulta | 'buscando' | 'erro' */
var GD_MAX_DIAS=180;              /* o mesmo limite da janela no proxy */

function _gdCore(){ return window.GrausDiaCore||null; }
/* Estilo da tabela, posto pela própria seção (as caixas reusam a janela ambiental). */
function _gdCss(){
  if(typeof document==='undefined' || document.getElementById('grausDiaCss')) return;
  var s=document.createElement('style'); s.id='grausDiaCss';
  s.textContent='.gd-tabela-rolagem{overflow-x:auto;margin-top:8px}'+
    '.gd-tabela{border-collapse:collapse;font-size:12px;min-width:100%}'+
    '.gd-tabela th,.gd-tabela td{padding:4px 8px;text-align:left;border-bottom:1px solid rgba(127,144,133,.25);white-space:nowrap}'+
    '.gd-tabela th{font-weight:600;opacity:.8}.gd-tabela td:nth-child(3),.gd-tabela td:nth-child(4){text-align:right}'+
    '.gd-fontes{display:block;line-height:1.45}.gd-nota{opacity:.75}';
  (document.head||document.body).appendChild(s);
}
function _gdChave(qid, sid){ return qid+'|'+sid; }
function _gdN(v, dec){
  if(v==null||!isFinite(v)) return '—';
  var s=Number(v).toFixed(dec==null?1:dec);
  var p=s.split('.'); p[0]=p[0].replace(/\B(?=(\d{3})+(?!\d))/g,'.');
  return p.join(',');
}
/* Temperatura-base: "10" e "15,6", sem casa decimal à toa. */
function _gdT(v){ return (v==null||!isFinite(v))?'—':String(Math.round(Number(v)*10)/10).replace('.',','); }
function _gdBR(iso){ try{ return isoToBR(iso)||iso; }catch(e){ return iso; } }

/* Data de hoje no fuso de operação (São Paulo), como AAAA-MM-DD. */
function _gdHoje(){
  try{ return new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}); }
  catch(e){ var d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
}

/* A base que vale para o estudo: a que o técnico gravou ou, sem ela, a sugerida
   para a cultura. null quando não há nenhuma (cultura sem base conhecida). */
function grausDiaBase(study, qid){
  var C=_gdCore(); if(!C||!study) return null;
  var g=study.grausDia;
  if(g && g.tb!=null && g.tb!==''){
    var b=C.normalizarBase({tb:g.tb, tB:g.tB, metodo:g.metodo});
    if(b){ b.fonte='definida no estudo'+(g.por?(' por '+g.por):''); b.sugerida=false; return b; }
  }
  var cult=''; try{ cult=studyCultura(study, data[qid]); }catch(e){ cult=study.cultura||''; }
  var s=C.baseDaCultura(cult);
  if(!s) return null;
  var met=(g&&g.metodo==='media')?'media':'ometto';
  return C.normalizarBase({tb:s.tb, tB:s.tB, metodo:met, fonte:s.fonte, cultura:s.cultura, sugerida:true});
}

function grausDiaBaseTexto(b){
  if(!b) return 'sem temperatura-base';
  return 'Tb '+_gdT(b.tb)+' °C'+(b.tB!=null?(' · TB '+_gdT(b.tB)+' °C'):'')+' · '+
         (b.metodo==='media'?'média com cortes':'Ometto')+
         (b.sugerida&&b.cultura?(' · sugerida para '+b.cultura):'');
}

/* Uma linha, para ler em voz alta: "182 graus-dia · DPV médio 1,2 kPa · ..." */
function grausDiaResumoTexto(r){
  if(!r) return '';
  var p=[];
  if(r.base && r.gd!=null) p.push(_gdN(r.gd)+' graus-dia');
  if(r.dpvMedio!=null) p.push('DPV médio '+_gdN(r.dpvMedio,2)+' kPa (máx '+_gdN(r.dpvMax,2)+')');
  if(r.maiorSecaDias!=null) p.push((r.maiorSecaEncostaEmFalha?'pelo menos ':'')+r.maiorSecaDias+' dia'+(r.maiorSecaDias===1?'':'s')+' seguido'+(r.maiorSecaDias===1?'':'s')+' sem chuva');
  if(r.diasAcimaTB!=null) p.push(r.diasAcimaTB+' dia'+(r.diasAcimaTB===1?'':'s')+' acima de '+_gdT(r.base.tB)+' °C');
  if(r.diasAbaixoTb!=null && r.diasAbaixoTb>0) p.push(r.diasAbaixoTb+' dia'+(r.diasAbaixoTb===1?'':'s')+' com mínima abaixo de '+_gdT(r.base.tb)+' °C');
  return p.join(' · ');
}

/* Dias sem leitura não entram nos graus-dia: a frase diz quantos e o que isso
   faz com o número (só pode ser maior, nunca menor). */
function grausDiaCoberturaTexto(r){
  if(!r || !r.diasSemTemperatura || !r.diasSemTemperatura.length) return '';
  var n=r.diasSemTemperatura.length;
  if(!r.diasComTemperatura) return 'A estação não tem máxima e mínima em nenhum dia do período: graus-dia e DPV não puderam ser calculados.';
  return n+' de '+r.dias+' dias sem máxima e mínima da estação. Os graus-dia desses dias não entram, então o total real é maior que o mostrado.';
}

/* Linha que entra no bloco da janela ambiental do cartão da avaliação. */
function grausDiaJanelaHtml(qid, sid, j){
  var C=_gdCore(); if(!C||!j||j.erro) return '';
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  if(!study) return '';
  if(!Array.isArray(j.diario))
    return '<div class="jan-det gd-linha">Graus-dia: esta janela foi lida antes de o app guardar o dia a dia — toque em reconsultar para calcular.</div>';
  var b=grausDiaBase(study, qid);
  var r=C.resumo(j.diario, b, j.de, j.ate);
  var h='<div class="jan-det gd-linha"><b>Graus-dia e estresse:</b> '+esc(grausDiaResumoTexto(r)||'sem máxima e mínima da estação no intervalo')+
        (b?'':' <span class="gd-nota">(sem temperatura-base: defina em Graus-dia e estresse, na ficha)</span>')+'</div>';
  var cob=grausDiaCoberturaTexto(r);
  if(cob && r.diasComTemperatura) h+='<div class="jan-cob">⚠ '+esc(cob)+'</div>';
  /* Desde o plantio até esta leitura, quando a seção do estudo já foi calculada. */
  var e=_gdEstudo[_gdChave(qid,sid)];
  if(e && e.acumulado && e.acumulado[j.ate] && e.base){
    var a=e.acumulado[j.ate];
    h+='<div class="jan-det gd-linha">Desde '+(e.origem==='plantio'?'o plantio':'a 1ª aplicação')+' até esta leitura: '+
       esc(_gdN(a.gd))+' graus-dia em '+a.dias+' dias'+(a.diasSemLeitura?(' ('+a.diasSemLeitura+' sem leitura)'):'')+'</div>';
  }
  return h;
}

/* De onde a seção do estudo parte e até onde vai. */
function grausDiaPeriodo(study, qid){
  var C=_gdCore(); if(!C||!study) return null;
  var plantio=''; try{ plantio=studyPlantio(study, data[qid]); }catch(e){ plantio=study.plantio||''; }
  var hoje=_gdHoje(), fim=C.somaDias(hoje,-1);         /* até ontem: o dia de hoje ainda não fechou */
  var fin=false; try{ fin=estudoFinalizado(study); }catch(e){}
  if(fin){
    var ult=(study.avaliacoes||[]).map(function(a){return String(a.data||'').slice(0,10);})
      .filter(function(d){return C.valida(d)&&d<=fim;}).sort();
    if(ult.length) fim=ult[ult.length-1];
  }
  var ini='', origem='';
  if(C.valida(plantio) && plantio<=fim){ ini=plantio; origem='plantio'; }
  else{
    var aps=(study.aplicacoes||[]).map(function(a){return String(a.data||'').slice(0,10);})
      .filter(function(d){return C.valida(d)&&d<=fim;}).sort();
    if(aps.length){ ini=aps[0]; origem='aplicacao'; }
  }
  if(!ini) return {erro: C.valida(plantio)?'O plantio é depois de ontem: ainda não há dias fechados para somar.':'Sem data de plantio nem aplicação registrada: não há de onde começar a contar.'};
  var consultaDe=ini, cortado=false;
  if(C.diasEntre(ini, fim)+1>GD_MAX_DIAS){ consultaDe=C.somaDias(fim, -(GD_MAX_DIAS-1)); cortado=true; }
  return {inicio:ini, origem:origem, de:consultaDe, ate:fim, cortado:cortado};
}

/* Consulta a estação do período inteiro e monta o resultado (não grava). */
function grausDiaBuscar(qid, sid){
  var C=_gdCore(); if(!C) return;
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  if(!study) return;
  var chave=_gdChave(qid,sid);
  var mac=(typeof _stationMacForQuadra==='function')?_stationMacForQuadra(qid):null;
  if(!mac){ _gdEstado[chave]='erro'; try{ _stxToast('Esta quadra não tem estação meteorológica associada.'); }catch(e){} return; }
  var per=grausDiaPeriodo(study, qid);
  if(!per || per.erro){ _gdEstado[chave]='erro'; try{ _stxToast((per&&per.erro)||'Período inválido.'); }catch(e){} return; }
  _gdEstado[chave]='buscando';
  try{ openStudyDetail(qid,sid); }catch(e){}
  var url=NDVI_PROXY+'/clima/janela?mac='+encodeURIComponent(mac)+
          '&de='+encodeURIComponent(per.de)+'&ate='+encodeURIComponent(per.ate);
  return proxyFetch(url).then(function(r){ return r.json(); }).then(function(d){
    if(!d || d.error || !Array.isArray(d.diario)){
      _gdEstado[chave]='erro';
      try{ _stxToast((d&&d.error)||'O servidor de clima não devolveu o dia a dia.'); }catch(e){}
    } else {
      _gdEstado[chave]=null;
      _gdEstudo[chave]={periodo:per, diario:d.diario, fonte:d.fonte, mac:mac, ts:Date.now(),
                        diasSemLeitura:(d.dias_sem_leitura||[])};
      grausDiaRecalcular(qid, sid);
    }
    try{ openStudyDetail(qid,sid); }catch(e){}
  }).catch(function(){
    _gdEstado[chave]='erro';
    try{ _stxToast('Servidor de clima sem resposta.'); }catch(e){}
    try{ openStudyDetail(qid,sid); }catch(e){}
  });
}

/* Refaz as contas sobre o dia a dia já lido (troca de base não consulta de novo). */
function grausDiaRecalcular(qid, sid){
  var C=_gdCore(); var e=_gdEstudo[_gdChave(qid,sid)]; if(!C||!e) return;
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  if(!study) return;
  var b=grausDiaBase(study, qid), p=e.periodo;
  e.base=b; e.origem=p.origem;
  e.resumo=C.resumo(e.diario, b, p.de, p.ate);
  var datas=(study.avaliacoes||[]).map(function(a){return String(a.data||'').slice(0,10);})
    .filter(function(d){ return C.valida(d) && d>=p.de && d<=p.ate; });
  e.acumulado=b?C.acumulado(e.diario, b, p.de, datas):{};
}

function grausDiaSecaoHtml(qid, sid, study){
  var C=_gdCore(); if(!C||!study) return '';
  if(typeof isQuadraLab==='function' && isQuadraLab(qid)) return '';   /* bancada não tem clima de campo */
  try{ _gdCss(); }catch(x){}
  var mac=(typeof _stationMacForQuadra==='function')?_stationMacForQuadra(qid):null;
  var chave=_gdChave(qid,sid), e=_gdEstudo[chave], estado=_gdEstado[chave];
  var b=grausDiaBase(study, qid);
  var fin=false; try{ fin=estudoFinalizado(study); }catch(x){}
  var h='<div class="sd-section gd-secao"><div class="sd-section-title">Graus-dia e estresse'+
        (fin?'':' <button class="sd-add" onclick="grausDiaEditarBase(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Base</button>')+'</div>';
  h+='<div class="jan-det">'+esc(grausDiaBaseTexto(b))+(b&&b.fonte?(' — '+esc(b.fonte)):'')+'</div>';
  if(!b) h+='<div class="jan-det">Sem temperatura-base sugerida para esta cultura: toque em Base e informe a Tb da cultivar. DPV e sequência seca saem mesmo sem ela.</div>';
  if(!mac){ return h+'<div class="sd-empty">Esta quadra não tem estação meteorológica associada.</div></div>'; }
  var per=grausDiaPeriodo(study, qid);
  if(!per || per.erro) return h+'<div class="sd-empty">'+esc((per&&per.erro)||'')+'</div></div>';
  if(estado==='buscando') return h+'<div class="jan-linha">Lendo '+(C.diasEntre(per.de,per.ate)+1)+' dias da estação…</div></div>';
  if(!e){
    return h+'<div class="jan-linha"><button class="jan-btn" onclick="grausDiaBuscar(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">'+
      'Calcular desde '+(per.origem==='plantio'?'o plantio':'a 1ª aplicação')+' ('+esc(_gdBR(per.inicio))+')</button>'+
      (estado==='erro'?'<span class="jan-erro">falhou na última tentativa</span>':'')+'</div></div>';
  }
  var r=e.resumo, p=e.periodo;
  h+='<div class="jan-bloco"><div class="jan-t">De '+esc(_gdBR(p.de))+' a '+esc(_gdBR(p.ate))+' ('+r.dias+' dias)</div>'+
     '<div class="jan-resumo">'+esc(grausDiaResumoTexto(r)||'sem máxima e mínima da estação no período')+'</div>';
  if(p.cortado) h+='<div class="jan-cob">⚠ '+esc('O '+(p.origem==='plantio'?'plantio':'início')+' foi em '+_gdBR(p.inicio)+'. A leitura da estação cobre no máximo '+GD_MAX_DIAS+' dias, então a conta começa em '+_gdBR(p.de)+' e os graus-dia acumulados abaixo partem daí.')+'</div>';
  var cob=grausDiaCoberturaTexto(r); if(cob) h+='<div class="jan-cob">⚠ '+esc(cob)+'</div>';
  /* Acumulado até cada avaliação, ao lado do estádio registrado. */
  var avs=(study.avaliacoes||[]).slice().sort(function(a,c){return String(a.data||'').localeCompare(String(c.data||''));});
  var linhas=[];
  avs.forEach(function(a,i){
    var d=String(a.data||'').slice(0,10), ac=e.acumulado&&e.acumulado[d];
    if(!ac) return;
    var est=''; try{ if(a.bbch) est=bbchRotulo(studyCultura(study,data[qid]), a.bbch); }catch(x){ est=a.bbch||''; }
    linhas.push('<tr><td>AV '+(i+1)+'</td><td>'+esc(_gdBR(d))+'</td><td>'+ac.dias+'</td><td>'+esc(_gdN(ac.gd))+
      (ac.diasSemLeitura?(' <small>('+ac.diasSemLeitura+' sem leitura)</small>'):'')+'</td><td>'+esc(est||'—')+'</td></tr>');
  });
  if(linhas.length){
    h+='<div class="gd-tabela-rolagem"><table class="gd-tabela"><thead><tr><th>Avaliação</th><th>Data</th><th>Dias</th><th>Graus-dia</th><th>Estádio registrado</th></tr></thead><tbody>'+
       linhas.join('')+'</tbody></table></div>';
  }
  var C2=C.FONTES;
  h+='<div class="jan-pe gd-fontes">Graus-dia: '+esc(b&&b.metodo==='media'?C2.media:C2.ometto)+'. DPV: '+esc(C2.fao56)+
     ', com a UR média do dia. Sequência seca: '+esc(C2.cdd)+' (dia com menos de 1 mm). Dia sem leitura não conta e interrompe a sequência.</div>';
  h+='<div class="jan-pe">Estação · lido em '+esc((function(){ try{ return new Date(e.ts).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}); }catch(x){ return ''; } })())+
     '<button class="jan-btn mini" onclick="grausDiaBuscar(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">recalcular</button></div>';
  return h+'</div></div>';
}

/* Troca da base no estudo. Grava em study.grausDia com trilha: muda o número que
   todo mundo vê. Tb vazia volta para a sugerida da cultura; TB vazia com Tb
   preenchida quer dizer "sem limite superior". */
function grausDiaEditarBase(qid, sid){
  var C=_gdCore(); if(!C) return;
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  if(!study) return;
  try{ if(_bloqueadoPorFinalizacao(qid,sid)) return; }catch(e){}
  var g=study.grausDia||{}, atual=grausDiaBase(study, qid), proprio=(g.tb!=null&&g.tb!=='');
  var cult=''; try{ cult=studyCultura(study, data[qid]); }catch(e){}
  var sug=C.baseDaCultura(cult);
  function br(v){ return v==null||v===''?'':String(v).replace('.',','); }
  _formulario({titulo:'Temperatura-base dos graus-dia',
    sub:(sug?('Sugerida para '+sug.cultura+': Tb '+br(sug.tb)+' °C'+(sug.tB!=null?(', TB '+br(sug.tB)+' °C'):'')+' ('+sug.fonte+').'):'Sem base sugerida para "'+(cult||'cultura não informada')+'".')+
        ' Cultivar e região mudam a base: use a do protocolo ou da literatura da cultivar.',
    ok:'Gravar',
    campos:[
      {id:'tb', rotulo:'Tb, temperatura basal inferior (°C)', valor:proprio?br(g.tb):'', placeholder:(sug?br(sug.tb):'ex.: 10'), dica:'Vazio = usar a sugerida da cultura (Tb e TB).'},
      {id:'tB', rotulo:'TB, temperatura basal superior (°C)', valor:proprio?br(g.tB):'', placeholder:'vazio = sem limite superior', dica:'Só vale com a Tb preenchida.'},
      {id:'metodo', rotulo:'Método', tipo:'select', obrigatorio:true, valor:(atual&&atual.metodo)||'ometto',
       opcoes:[['ometto','Ometto (1981), padrão'],['media','Média com cortes (McMaster & Wilhelm, 1997)']]},
      /* Mudar a base muda os graus-dia de todas as avaliações: é dado do
         estudo, e a trilha pede o porquê (rodada de 21/12). */
      {id:'motivo', rotulo:'Motivo', placeholder:'ex.: Tb do protocolo, cultivar precoce', dica:'Obrigatório para mudar a base.'}
    ]},
    function(v){
      var tb=(v.tb===''?null:_numBR(v.tb,NaN)), tB=(v.tB===''?null:_numBR(v.tB,NaN));
      if(tb!=null && (!isFinite(tb)||tb<-10||tb>40)) return 'Tb em °C, entre −10 e 40.';
      if(tB!=null && (!isFinite(tB)||tB<0||tB>55)) return 'TB em °C, entre 0 e 55.';
      if(tB!=null && tb==null) return 'Informe a Tb junto com a TB (ou deixe as duas vazias para usar a sugerida).';
      if(tb!=null && tB!=null && !(tB>tb)) return 'A TB tem de ser maior que a Tb.';
      var met=(v.metodo==='media')?'media':'ometto';
      var quem=(typeof _authUser!=='undefined'&&_authUser&&(_authUser.displayName||_authUser.email))||'';
      var novo=null;
      if(tb!=null) novo={tb:tb, tB:tB, metodo:met};
      else if(met==='media') novo={tb:null, tB:null, metodo:met};
      var antes=grausDiaBaseTexto(atual);
      var depois=grausDiaBaseTexto(grausDiaBase({grausDia:novo, cultura:study.cultura}, qid));
      if(depois===antes) return;
      var motivo=String(v.motivo||'').trim();
      if(motivo.length<3) return 'Informe o motivo da mudança.';
      if(novo){ novo.por=quem; novo.em=new Date().toISOString(); study.grausDia=novo; }
      else delete study.grausDia;
      study._ts=_agoraTS(study._ts);
      try{ logStudyAuditInObject(study,'graus_dia_base','Base dos graus-dia: '+antes+' -> '+depois,{motivo:motivo}); }catch(e){}
      try{ save(); }catch(e){}
      grausDiaRecalcular(qid, sid);
      try{ openStudyDetail(qid,sid); }catch(e){}
    });
}
