/* AGRACTA — TELA DA APLICAÇÃO: ESTADO, CLIMA, CONDIÇÕES E CORREÇÃO
 *
 * Tirado do app.js na versão 516, sem mudar o corpo de nenhuma função.
 * Aqui moram: qual aplicação ou avaliação está aberta e os rascunhos ainda
 * não salvos, a data padrão da próxima aplicação, a caixa de clima de
 * início e fim, as condições da aplicação (vento, céu, temperatura e de
 * onde veio cada valor), a correção de uma aplicação já salva com o motivo
 * na trilha e a abertura da tela (openStudyEditAplicacao).
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ============ EDIT APLICAÇÃO INDIVIDUAL ============ */
var editingAplId=null;
var editingAvId=null;
var draftAp=null; /* aplicação nova pendente, não salva ainda */
var draftAv=null; /* avaliação nova pendente, não salva ainda */

function _nextAplData(study){ /* data padrão da nova aplicação = próxima aplicação PROGRAMADA ainda não registrada (em vez de "hoje") */
  try{ var evs=(typeof studyEventsV2==='function')?studyEventsV2(study):[];
    for(var i=0;i<evs.length;i++){ var e=evs[i];
      if(e.type==='apl' && !e.realizada && e.date && e.date.getFullYear){
        var d=e.date, m=d.getMonth()+1, day=d.getDate();
        return d.getFullYear()+'-'+(m<10?'0':'')+m+'-'+(day<10?'0':'')+day;
      }
    }
  }catch(e){}
  return todayISO();
}
/* ===== Janela da aplicação: clima inicial/final + tempo (BPL / modelo) ===== */
function _aplAtual(){
  try{ var q=data[curV], st=(q&&q.estudos||[]).find(function(s){return s.id===curSid;}); if(!st) return null;
    if(editingAplId==='__new__') return draftAp;
    return (st.aplicacoes||[]).find(function(a){return a.id===editingAplId;})||null;
  }catch(e){ return null; }
}
/* Clima inicial para exportar: o da estação/modelo no ▶ Iniciar; sem rede
   (clima_falhou), o que a pessoa mediu e digitou em "Condições e execução".
   Antes a planilha saía com T/UR/vento iniciais em branco nesse caso.
   Rodada 5.9.9 (F1): medição manual digitada vale sobre o modelo e a estação.
   O registro automático segue junto em .modelo, para ser mostrado como
   referência, nunca no lugar do que a pessoa mediu. */
function _aplClimaIni(a){
  var tem=function(c){ return c && (c.temp!=null || c.umidade!=null || c.vento!=null); };
  var ci=a&&a.inicio&&a.inicio.clima, cc=a&&a.carimbo&&a.carimbo.clima;
  var base=(tem(ci)&&!ci.clima_falhou)?ci:(tem(cc)?cc:(tem(ci)?ci:null));
  var co=a&&a.condicoes, num=function(x){ var n=parseFloat(String(x==null?'':x).replace(',','.')); return isFinite(n)?n:null; };
  var manual=!!co&&['temp','umidade','vento'].some(function(k){ return co[k]!=null && co[k]!=='' && (!co.fonte || !co.fonte[k] || co.fonte[k]==='manual'); });
  if(manual){
    var o={fonte:'manual', data:(a&&a.data)||'', hora:(a&&a.hora)||(base&&base.hora)||'', temp:num(co.temp), umidade:num(co.umidade), vento:num(co.vento)};
    if(base) o.modelo=base;
    return o;
  }
  if(base) return base;
  if(co && (co.temp!=null||co.umidade!=null||co.vento!=null)) return {fonte:'manual', temp:num(co.temp), umidade:num(co.umidade), vento:num(co.vento)};
  return ci||cc||{};
}
function _aplDur(ap){ try{ if(ap&&ap.inicio&&ap.fim&&ap.inicio.ts&&ap.fim.ts){ var ms=ap.fim.ts-ap.inicio.ts; if(ms>=0){ var min=Math.round(ms/60000); return min>=60?(Math.floor(min/60)+'h'+(min%60?(' '+(min%60)+'min'):'')):(min+'min'); } } }catch(e){} return ''; }
function _aplRenderClimaBox(){
  var box=document.getElementById('aplClimaBox'); if(!box) return; var ap=_aplAtual();
  var _hoje=(typeof todayISO==='function')?todayISO():'';
  var _labIF=false; try{ _labIF=isQuadraLab(curV); }catch(e){}
  /* na bancada o clima da estação não descreve a sala: só a hora */
  /* O que cada momento gravou: a hora está no relógio; aqui, o dia (quando não é
     hoje: "08:14" de uma aplicação de ontem se lê como sendo de hoje) e o clima. */
  function ln(rot,o){ if(!o) return ''; var cl=_labIF?{}:(o.clima||{}), p=[];
    if(o.data&&o.data!==_hoje) p.push((typeof isoToBR==='function'&&isoToBR(o.data))||o.data);
    if(cl.temp!=null) p.push(String(cl.temp).replace('.',',')+' °C');
    if(cl.umidade!=null) p.push('UR '+Math.round(cl.umidade)+' %');
    if(cl.vento!=null) p.push('vento '+String(cl.vento).replace('.',',')+' km/h');
    if(cl.fonte==='manual') p.push('medição manual');
    if(cl.pendente) p.push('clima pendente');
    else if(cl.clima_falhou) p.push(rot==='Início'?'sem rede, condições iniciais nos campos abaixo':'sem clima, só horário');
    return p.length?'<div><b>'+rot+'</b> '+esc(p.join(' · '))+'</div>':''; }
  var dur=_aplDur(ap), ini=ap&&ap.inicio, fim=ap&&ap.fim, corre='';
  if(ini&&ini.ts&&!fim){ var _m=Math.round((Date.now()-ini.ts)/60000); if(_m>=0&&_m<720) corre=_m>=60?(Math.floor(_m/60)+'h'+(_m%60?' '+(_m%60)+'min':'')):_m+'min'; }
  var cel=function(r,v){ return '<div>'+r+'<b>'+esc(v||'–')+'</b></div>'; };
  var pe=ln('Início',ini)+ln('Fim',fim);
  /* Nada marcado ainda: uma linha só diz o que os botões fazem. */
  if(!ini&&!fim) pe='<div>'+(_labIF?'Toque em Iniciar e Terminar na hora: a hora de cada momento fica gravada.':'Toque em Iniciar e Terminar na hora: a hora e o clima de cada momento ficam gravados.')+'</div>';
  box.innerHTML='<div class="ap-relogio">'+cel('Início',ini&&ini.hora)+cel('Fim',fim&&fim.hora)+cel(dur||!corre?'Duração':'Decorrido',dur||corre)+'</div>'+(pe?'<div class="ap-nota">'+pe+'</div>':'');
  var bi=document.getElementById('aplIniBtn'), bf=document.getElementById('aplFimBtn');
  if(bi&&bi.classList) bi.classList.toggle('pri',!ini);
  if(bf&&bf.classList) bf.classList.toggle('pri',!!ini&&!fim);
}
function aplMarcarClima(qual){
  var ap=_aplAtual(); if(!ap){ if(typeof _stxToast==='function')_stxToast('Abra a aplicação primeiro'); return; }
  if(qual==='fim' && !ap.inicio){ if(typeof _stxToast==='function')_stxToast('Marque o Início primeiro'); return; }
  /* A data que manda é a DO FORMULÁRIO — mesmo antes de salvar. Marcar "agora" numa
     aplicação de ontem gravava a hora de quem digita e o clima de hoje: nem o
     horário nem o tempo eram os da pulverização. Em dia passado a hora é
     perguntada, e o clima vem daquele instante na estação. */
  var _elD=document.getElementById('aeData');
  var hoje=(typeof todayISO==='function')?todayISO():'';
  var dia=String((_elD&&_elD.value)||ap.data||hoje).slice(0,10);
  /* ▶/⏹ é "AGORA". O formulário nasce com a data PLANEJADA (amanhã, por exemplo):
     carimbar a hora de agora nessa data gravava a aplicação no futuro, com o ts
     de hoje discordando da própria data. Data futura: o carimbo é de hoje, e a
     data do formulário acompanha — perguntando antes. */
  if(dia && hoje && dia>hoje){
    var _brD=((typeof isoToBR==='function')&&isoToBR(dia))||dia, _brH=((typeof isoToBR==='function')&&isoToBR(hoje))||hoje;
    if(!confirm('A data desta aplicação está em '+_brD+' (planejada, no futuro).\n\n'+(qual==='inicio'?'Iniciar':'Terminar')+' agora registra a aplicação com a data de hoje, '+_brH+'.\n\nOK = mudar a data para hoje · Cancelar = não marcar')) return;
    dia=hoje; if(_elD) _elD.value=hoje;
  }
  var now=new Date(), hora=_agNowHHMM();
  var passado=!!(dia && hoje && dia<hoje);
  /* A hora de início digitada no campo é a do campo. Se ela difere da hora de
     agora (aplicação de hoje lançada depois), pergunta, sugerindo a do campo,
     em vez de gravar a hora de quem digita. */
  var _elH=document.getElementById('aeHora'), _hc=(qual==='inicio'&&_elH)?String(_elH.value||'').slice(0,5):'';
  function _min(hh){ var m=String(hh||'').match(/^(\d{1,2}):(\d{2})/); return m?(+m[1]*60+(+m[2])):NaN; }
  var _difere=!!(_hc && Math.abs(_min(_hc)-_min(hora))>10);
  /* Campo do app, não prompt() do navegador: o controle remoto pelo celular
     não digita na janela nativa (validação 23/12). */
  if(passado || _difere){
    var _sug=_hc||(ap[qual]&&ap[qual].hora)||hora;
    _formulario({titulo:'Hora do '+(qual==='inicio'?'início':'fim'),
      sub:(passado?('Aplicação de '+(((typeof isoToBR==='function')&&isoToBR(dia))||dia)+'. '):'')+'Hora em que foi o '+(qual==='inicio'?'início':'fim')+'.', ok:'Gravar',
      campos:[{id:'hora', rotulo:'Hora (HH:MM)', valor:_sug, obrigatorio:true}]},
      function(v){
        var _r=String(v.hora||'').trim().replace(/[hH]/,':');
        var _m=_r.match(/^(\d{1,2}):(\d{2})$/);
        if(!_m || +_m[1]>23 || +_m[2]>59) return 'Hora inválida. Use HH:MM.';
        _aplMarcarSeguir(qual, ap, dia, now, passado, _difere, (_m[1].length<2?'0':'')+_m[1]+':'+_m[2]);
        return '';
      });
    return;
  }
  _aplMarcarSeguir(qual, ap, dia, now, passado, _difere, hora);
}
function _aplMarcarSeguir(qual, ap, dia, now, passado, _difere, hora){
  var ts=now.getTime();
  if(passado || _difere){ var _ep=_agLocalEpoch(dia,hora); if(isFinite(_ep))ts=_ep; }
  var btn=document.getElementById(qual==='inicio'?'aplIniBtn':'aplFimBtn'); if(btn){ btn.disabled=true; btn._txt=btn.innerHTML; btn.textContent='Clima…'; }
  /* O clima vem da rede. Se o editor fechar antes, a sincronização troca os
     dados: grava no registro de agora, e não na cópia de antes (603). */
  var _q0=curV, _s0=curSid;
  function done(cl){
    if(ap!==draftAp) ap=_carimboFind(_q0,_s0,ap.id,'apl')||ap;
    ap._ts=_agoraTS(ap._ts);
    ap[qual]={ ts:ts, data:dia, hora:hora, clima: cl?{fonte:cl.fonte, temp:cl.temp, umidade:cl.umidade, vento:cl.vento, vpd:cl.vpd, chuva:cl.chuva}:{clima_falhou:true} };
    /* A hora respondida na pergunta vale também para o campo: é um início só. */
    if(qual==='inicio'){ var _eh=document.getElementById('aeHora'); if(_eh && (!_eh.value || _difere || passado)) _eh.value=hora; }
    if(qual==='inicio' && cl){ window._aplClimaPedido=dia+'|'+hora; try{ _aplCondLimpaAuto(); _aplCondPreencherClima(cl); }catch(e){} }
    if(btn){ btn.disabled=false; if(btn._txt)btn.innerHTML=btn._txt; }
    _aplRenderClimaBox();
    /* salva já (o horário/clima é dado de campo no momento — não pode depender de lembrar de Salvar) */
    try{ if(typeof save==='function') save(); if(typeof setUnsavedChanges==='function')setUnsavedChanges(true); if(typeof cloudSaveSoon==='function')cloudSaveSoon(); }catch(e){}
    /* Fim antes do início: a duração saía vazia, sem dizer por quê. */
    if(ap.inicio&&ap.fim&&ap.inicio.ts&&ap.fim.ts&&ap.fim.ts<ap.inicio.ts && typeof _avisoApp==='function')
      _avisoApp('Confira o horário','Fim ('+(isoToBR(ap.fim.data)||'')+' '+ap.fim.hora+') antes do início ('+(isoToBR(ap.inicio.data)||'')+' '+ap.inicio.hora+'). Marque de novo o horário errado.');
    if(typeof _stxToast==='function')_stxToast((qual==='inicio'?'Início':'Fim')+' registrado · '+hora+(cl&&cl.temp!=null?(' · '+cl.temp+'°C'):''));
    /* Sem rede no FIM: as condições iniciais têm os campos de "Condições e
       execução", as finais não tinham onde ir — e a BPL pede as duas. Pergunta
       o que foi medido agora (termo-higrômetro, anemômetro). Tudo opcional. */
    if(qual==='fim' && !cl && typeof _formulario==='function'){
      _formulario({titulo:'Condições no fim ('+hora+')', sub:'Sem rede para buscar o clima. Digite o que mediu agora no campo; em branco fica sem.', ok:'Gravar',
        campos:[{id:'temp',rotulo:'Temperatura (°C)',placeholder:'ex.: 29'},{id:'umidade',rotulo:'Umidade relativa (%)',placeholder:'ex.: 61'},{id:'vento',rotulo:'Vento (km/h)',placeholder:'ex.: 8'}]},
        function(v){
          var n=function(x){ x=String(x||'').replace(',','.').trim(); if(!x) return null; var f=parseFloat(x); return isFinite(f)?f:NaN; };
          var t=n(v.temp), u=n(v.umidade), ve=n(v.vento);
          if([t,u,ve].some(function(x){ return x!==null && isNaN(x); })) return 'Use só números (vírgula ou ponto).';
          if(u!==null && (u<0||u>100)) return 'Umidade vai de 0 a 100%.';
          if(t===null && u===null && ve===null) return '';
          var ap2=_aplAtual(); if(!ap2||!ap2.fim) return '';
          ap2.fim.clima={fonte:'manual', temp:t, umidade:u, vento:ve}; ap2._ts=_agoraTS(ap2._ts);
          _aplRenderClimaBox();
          try{ if(typeof save==='function') save(); if(typeof setUnsavedChanges==='function')setUnsavedChanges(true); }catch(e){}
          return '';
        });
    }
  }
  try{ _carimboClima(curV, dia, ((passado||_difere)?hora:null), function(cl){ done(cl); }); }catch(e){ done(null); }
}
/* ===== CONDIÇÕES E EXECUÇÃO DA APLICAÇÃO + CORREÇÃO COM MOTIVO ===============
   Achados de uso (09/12/2026), registrando uma aplicação no campo:
   - sem rede, a aplicação ficava sem clima nenhum: não havia onde digitar a
     temperatura, a UR e o vento medidos com o termo-higrômetro e o anemômetro;
   - aplicador, equipamento, bicos e pressão (o que o relatório BPL pede) não
     tinham campo;
   - "Hora" e "▶ Iniciar" eram duas horas para a mesma coisa, e o Iniciar
     gravava a hora de quem digita, não a do campo;
   - aplicação registrada não podia ser corrigida, só excluída.
   O que veio da estação entra marcado como tal; o que a pessoa digita vira
   "medição manual". Corrigir pede motivo e grava de -> para na trilha. */
var _aplBase=null, _aplReopen=null;
var APL_COND_CAMPOS=[
  ['temp','Temperatura (°C)','num'],['umidade','Umidade relativa (%)','num'],
  ['vento','Vento (km/h)','num'],['ventoDir','Direção do vento','dir'],['ceu','Céu','ceu'],
  ['aplicador','Aplicador','txt'],['equipamento','Equipamento','txt'],
  ['bicos','Bicos / pontas','txt'],['pressao','Pressão de trabalho','txt'],
  /* bancada: o que a Torre de Potter registra (o depósito pesado por área) */
  ['deposito','Depósito (mg/cm²)','num']];
var APL_DIRS=['N','NE','L','SE','S','SO','O','NO'];
var APL_CEU=[['limpo','Céu limpo'],['poucas','Poucas nuvens'],['parcial','Parcialmente nublado'],['nublado','Nublado'],['garoa','Garoa']];
var APL_FONTE_ROT={estacao:'estação',modelo:'modelo meteorológico',manual:'medição manual',anterior:'da aplicação anterior',protocolo:'do protocolo',ficha:'da ficha do equipamento'};
function _aplGrausDir(g){ g=parseFloat(g); if(!isFinite(g)) return ''; return APL_DIRS[Math.round((((g%360)+360)%360)/45)%8]; }
function _aplFonteClima(cl){ return (cl&&String(cl.fonte||'').indexOf('estacao')===0)?'estacao':'modelo'; }
function _aplCondInicial(study, ap){
  var vals={}, fonte={};
  var c=ap&&ap.condicoes;
  if(c){ APL_COND_CAMPOS.forEach(function(f){ if(c[f[0]]!=null&&c[f[0]]!==''){ vals[f[0]]=c[f[0]]; fonte[f[0]]=(c.fonte&&c.fonte[f[0]])||'manual'; } }); return {vals:vals,fonte:fonte}; }
  /* Quem aplica, com que equipamento, bico e pressão quase sempre se repete:
     vem da aplicação anterior deste estudo, marcado como tal. */
  var ant=(study.aplicacoes||[]).filter(function(a){ return a&&a.id!==(ap&&ap.id)&&a.condicoes; })
    .sort(function(a,b){ return String(b.data||'').localeCompare(String(a.data||'')); })[0];
  ['aplicador','equipamento','bicos','pressao'].forEach(function(k){ if(ant&&ant.condicoes[k]){ vals[k]=ant.condicoes[k]; fonte[k]='anterior'; } });
  if(!vals.equipamento){
    var eq=(study.protocolo&&study.protocolo.equipamento)||'';
    /* Torre de Potter só no bioensaio de Potter: a placa (meio envenenado) e a
       folha destacada não passam pela torre. */
    if(!eq){ try{ var _usados=(!isQuadraLab(curV)&&typeof studyMetodosUsados==='function')?studyMetodosUsados(study,curV):[];
      if(_usados.length) eq=_usados.map(function(m){ return APLIC_METODOS[m]; }).join(' + ');
      else{ var _bm=isQuadraLab(curV)?bioensaioMetodo(study,curV):''; if(!isQuadraLab(curV)||_bm==='potter'||_bm==='granulado') eq=APLIC_METODOS[studyMetodo(study,curV)]||''; } }catch(e){} }
    if(eq){ vals.equipamento=eq; fonte.equipamento='protocolo'; }
  }
  /* O clima marcado no ▶ Iniciar é o do momento da aplicação. */
  var ci=ap&&ap.inicio&&ap.inicio.clima;
  try{ if(isQuadraLab(curV)) ci=null; }catch(e){}   /* bancada: a sala, não a estação */
  if(ci&&!ci.clima_falhou){
    if(ci.temp!=null){ vals.temp=Math.round(ci.temp*10)/10; fonte.temp=_aplFonteClima(ci); }
    if(ci.umidade!=null){ vals.umidade=Math.round(ci.umidade); fonte.umidade=_aplFonteClima(ci); }
    if(ci.vento!=null){ vals.vento=Math.round(ci.vento*10)/10; fonte.vento=_aplFonteClima(ci); }
  }
  return {vals:vals,fonte:fonte};
}
/* "Medição manual" é do que se mede (clima, céu, depósito). Aplicador, equipamento,
   bico e pressão digitados não são medição: sem marca (rodada 5.9.9, N4). As
   outras origens (da aplicação anterior, do protocolo, da ficha) continuam. */
var APL_COND_MEDIDA={temp:1,umidade:1,vento:1,ventoDir:1,ceu:1,deposito:1};
function _aplCondRotFonte(k,f){ if(!f) return ''; if(f==='manual'&&!APL_COND_MEDIDA[k]) return ''; return (k==='temp'||k==='umidade'||k==='vento'?'':' · ')+(APL_FONTE_ROT[f]||f); }
function _aplCondTag(k,f){ return '<span id="aeCondF_'+k+'" style="font-weight:400;opacity:.7;text-transform:none;letter-spacing:0">'+esc(_aplCondRotFonte(k,f))+'</span>'; }
function _aplCondHtml(study, ap){
  var ini=_aplCondInicial(study, ap), v=ini.vals, fo=ini.fonte;
  function campo(f){
    var k=f[0], val=(v[k]==null?'':String(v[k])), at=' id="aeCond_'+k+'" data-fonte="'+esc(fo[k]||'')+'" oninput="_aplCondManual(this)" onchange="_aplCondManual(this)"';
    var inp;
    /* Valor gravado fora da lista (agente, planilha) continua escolhido. */
    var fora=(val && ((f[2]==='dir'&&APL_DIRS.indexOf(val)<0)||(f[2]==='ceu'&&!APL_CEU.some(function(c){ return c[0]===val; }))))?'<option value="'+esc(val)+'" selected>'+esc(val)+'</option>':'';
    if(f[2]==='dir') inp='<select'+at+'><option value="">—</option>'+fora+APL_DIRS.map(function(d){ return '<option'+(d===val?' selected':'')+'>'+d+'</option>'; }).join('')+'</select>';
    else if(f[2]==='ceu') inp='<select'+at+'><option value="">—</option>'+fora+APL_CEU.map(function(c){ return '<option value="'+c[0]+'"'+(c[0]===val?' selected':'')+'>'+esc(c[1])+'</option>'; }).join('')+'</select>';
    else inp='<input type="text"'+(f[2]==='num'?' inputmode="decimal"':'')+at+' value="'+esc(f[2]==='num'?val.replace('.',','):val)+'">';
    /* Equipamento: a escolha opcional de um aparelho da ficha (modulos/equipamentos.js). */
    if(k==='equipamento'){ try{ if(typeof equipSeletorHtml==='function') inp+=equipSeletorHtml(study, ap); }catch(e){} }
    return '<div class="se-field"><label>'+esc(f[1])+_aplCondTag(k,fo[k])+'</label>'+inp+'</div>';
  }
  /* Temperatura, UR e vento: valor, de onde veio e a régua do limite. */
  function medida(f){
    var k=f[0], m=/^(.*) \((.*)\)$/.exec(f[1])||[0,f[1],''], val=(v[k]==null?'':String(v[k]).replace('.',','));
    return '<div class="ap-cond"><div class="ap-cond-t"><label for="aeCond_'+k+'">'+esc(m[1])+_aplCondTag(k,fo[k])+'</label><div class="ap-val"><input type="text" inputmode="decimal" id="aeCond_'+k+'" data-fonte="'+esc(fo[k]||'')+'" oninput="_aplCondManual(this)" onchange="_aplCondManual(this)" value="'+esc(val)+'"><span>'+esc(m[2])+'</span></div></div><div id="apRegua_'+k+'"></div></div>';
  }
  var h='<div class="se-section-title">Condições e execução</div><div class="ap-nota">Clima digitado fica marcado como medição manual.</div>';
  /* Bancada não tem vento, céu nem bico: perguntar isso no laboratório era
     ruído (uso 2, #53). Fica sala, quem aplicou, o equipamento, a pressão e o
     depósito pesado. */
  var _lab=false; try{ _lab=isQuadraLab(curV); }catch(e){}
  if(_lab){
    h+='<div class="se-row">'+campo(APL_COND_CAMPOS[0])+campo(APL_COND_CAMPOS[1])+'</div>';
    h+='<div class="se-row">'+campo(APL_COND_CAMPOS[5])+campo(APL_COND_CAMPOS[6])+'</div>';
    /* pressão e depósito pesado são da Torre de Potter */
    var _bmC=''; try{ _bmC=bioensaioMetodo(study,curV); }catch(e){}
    if(_bmC==='potter') h+='<div class="se-row">'+campo(APL_COND_CAMPOS[8])+campo(APL_COND_CAMPOS[9])+'</div>';
    return h;
  }
  h+='<div class="ap-conds">'+[0,1,2].map(function(i){ return medida(APL_COND_CAMPOS[i]); }).join('')+'</div>';
  h+='<div class="se-row">'+campo(APL_COND_CAMPOS[3])+campo(APL_COND_CAMPOS[4])+'</div>';
  h+='<div class="se-row">'+campo(APL_COND_CAMPOS[5])+campo(APL_COND_CAMPOS[6])+'</div>';
  h+='<div class="se-row">'+campo(APL_COND_CAMPOS[7])+campo(APL_COND_CAMPOS[8])+'</div>';
  return h;
}
/* RÉGUA: onde o valor está em relação ao limite de pulverização. Os limites são os
   mesmos da página do clima e do quadro "Agora" (agClimaLimites); a régua só
   mostra, não bloqueia nem grava nada. Fora da escala, a marca para na ponta. */
/* A janela do protocolo do estudo vence o limite geral: com UR 55 a 95% no
   protocolo, a régua mostrava 50 a 90% (revisão do código 26/12). */
function _aplLimitesEstudo(study){
  var L=Object.assign({ventoMax:10,urMin:50,urMax:90,tempMin:15,tempMax:30,chuvaMax:0.2},(typeof window!=='undefined'&&window.agClimaLimites)||{});
  var j=(study&&study.janela)||{}, proto=false;
  ['tempMin','tempMax','urMin','urMax','ventoMax'].forEach(function(k){
    var n=parseFloat(String(j[k]==null?'':j[k]).replace(',','.')); if(isFinite(n)){ L[k]=n; proto=true; } });
  L.protocolo=proto; return L;
}
function _aplEstudoAberto(){
  try{ if(typeof _janelaCtx!=='undefined'&&_janelaCtx&&_janelaCtx.study) return _janelaCtx.study; }catch(e){}
  try{ return ((data[curV]||{}).estudos||[]).find(function(s){ return s.id===curSid; })||null; }catch(e){ return null; }
}
function _aplLimites(k){
  var L=_aplLimitesEstudo(_aplEstudoAberto());
  return {temp:{e:[5,40],l:[L.tempMin,L.tempMax],tx:L.tempMin+' a '+L.tempMax+' °C'},
          umidade:{e:[20,100],l:[L.urMin,L.urMax],tx:L.urMin+' a '+L.urMax+' %'},
          vento:{e:[0,20],l:[0,L.ventoMax],tx:'até '+L.ventoMax+' km/h'}}[k];
}
function _aplReguas(){
  ['temp','umidade','vento'].forEach(function(k){
    var el=document.getElementById('aeCond_'+k), rg=document.getElementById('apRegua_'+k); if(!el||!rg) return;
    var r=_aplLimites(k), n=_numBR(String(el.value||''),NaN), tem=isFinite(n), fora=tem&&(n<r.l[0]||n>r.l[1]);
    var pct=function(v){ return Math.max(0,Math.min(100,(v-r.e[0])/(r.e[1]-r.e[0])*100)); };
    rg.innerHTML='<div class="ap-regua" aria-hidden="true"><i class="z" style="left:'+pct(r.l[0])+'%;width:'+(pct(r.l[1])-pct(r.l[0]))+'%"></i>'+(tem?'<i class="v" style="left:'+pct(n)+'%"></i>':'')+'</div>'+
      '<div class="ap-regua-n"><span>Limite: '+esc(r.tx)+'</span>'+(tem?'<span class="fp-selo '+(fora?'aviso':'ok')+'">'+(fora?'Fora do limite':'Dentro')+'</span>':'')+'</div>';
    var c=rg.parentNode; if(c&&c.classList) c.classList.toggle('fora',!!fora);
  });
}
/* " 2 de 3": a posição pela data, contra o número de aplicações do protocolo. */
function _aplNumero(study,ap){
  var l=(study.aplicacoes||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||'')); }), i=l.map(function(a){ return a.id; }).indexOf(ap.id);
  if(i<0) return ''; var n=Math.max(1,parseInt(study.numAplicacoes)||1);
  return ' '+(i+1)+(n>1&&n>=i+1?' de '+n:'');
}
function _aplCondManual(el){
  if(!el) return;
  el.setAttribute('data-fonte', String(el.value||'').trim()?'manual':'');
  var k=String(el.id||'').replace('aeCond_',''), t=document.getElementById('aeCondF_'+k);
  if(t) t.textContent=String(el.value||'').trim()?_aplCondRotFonte(k,'manual'):'';
  /* Temperatura, UR e vento digitados mudam a conferência da janela. */
  if(k==='temp'||k==='umidade'||k==='vento'){ try{ _aplReguas(); }catch(e){} try{ _janelaAoMudar(); }catch(e){} }
}
/* Clima chegou depois de a folha abrir: preenche só o que ainda está vazio. */
function _aplCondPreencherClima(cl){
  if(!cl) return;
  var f=_aplFonteClima(cl);
  [['temp',cl.temp,1],['umidade',cl.umidade,0],['vento',cl.vento,1],['ventoDir',_aplGrausDir(cl.vento_dir),null]].forEach(function(x){
    var el=document.getElementById('aeCond_'+x[0]); if(!el||String(el.value||'').trim()||x[1]==null||x[1]==='') return;
    el.value=(x[2]==null)?x[1]:String(Math.round(x[1]*Math.pow(10,x[2]))/Math.pow(10,x[2])).replace('.',',');
    el.setAttribute('data-fonte',f);
    var t=document.getElementById('aeCondF_'+x[0]); if(t) t.textContent=_aplCondRotFonte(x[0],f);
  });
  try{ _aplReguas(); }catch(e){}
}
/* Troca de data ou hora: o clima que veio da estação ou do modelo sai; o que a
   pessoa digitou fica. */
function _aplCondLimpaAuto(){
  ['temp','umidade','vento','ventoDir'].forEach(function(k){
    var el=document.getElementById('aeCond_'+k); if(!el) return;
    var f=el.getAttribute('data-fonte'); if(f&&f!=='manual'){ el.value=''; el.removeAttribute('data-fonte'); var t=document.getElementById('aeCondF_'+k); if(t) t.textContent=''; }
  });
  try{ _aplReguas(); }catch(e){}
}
/* Clima digitado fora do possível não grava: 80 °C, UR 150% e vento -5 eram
   aceitos, e "8-10" virava 8 (testadores 26/12, B3). Mesmas faixas do aviso
   do fim da aplicação. */
var APL_COND_FAIXA={temp:[-10,55,'Temperatura','°C'],umidade:[0,100,'Umidade','%'],vento:[0,150,'Vento','km/h']};
function _aplCondProblemas(){
  var out=[];
  Object.keys(APL_COND_FAIXA).forEach(function(k){
    var el=document.getElementById('aeCond_'+k); if(!el) return;
    var raw=String(el.value||'').trim(); if(!raw) return;
    var fx=APL_COND_FAIXA[k];
    if(!/^-?\d+(?:[.,]\d+)?$/.test(raw)){ out.push(fx[2]+': "'+raw+'" não é um número. Digite um valor só.'); return; }
    var n=parseFloat(raw.replace(',','.'));
    if(n<fx[0]||n>fx[1]) out.push(fx[2]+': '+raw.replace('.',',')+' '+fx[3]+' fora de '+fx[0]+' a '+fx[1]+' '+fx[3]+'.');
  });
  return out;
}
function _aplCondLer(){
  var out={}, fonte={}, algum=false;
  APL_COND_CAMPOS.forEach(function(f){
    var el=document.getElementById('aeCond_'+f[0]); if(!el) return;
    var raw=String(el.value||'').trim(); if(!raw) return;
    var val=raw;
    if(f[2]==='num'){ var n=_numBR(raw,NaN); if(!isFinite(n)) return; val=n; }
    out[f[0]]=val; fonte[f[0]]=el.getAttribute('data-fonte')||'manual'; algum=true;
  });
  /* Aparelho da ficha escolhido: grava o id e o retrato dele no dia. */
  try{ if(typeof equipCondLer==='function' && equipCondLer(out, fonte)) algum=true; }catch(e){}
  if(!algum) return null;
  out.fonte=fonte; return out;
}
function _aplCondTexto(c){
  if(!c) return '';
  var p=[], cl=[];
  if(c.temp!=null) cl.push(String(c.temp).replace('.',',')+' °C');
  if(c.umidade!=null) cl.push(String(c.umidade).replace('.',',')+'% UR');
  if(c.vento!=null||c.ventoDir) cl.push('vento '+(c.vento!=null?String(c.vento).replace('.',',')+' km/h':'')+(c.ventoDir?(' '+c.ventoDir):''));
  if(c.ceu){ var ce=APL_CEU.filter(function(x){ return x[0]===c.ceu; })[0]; cl.push((ce?ce[1]:c.ceu).toLowerCase()); }
  if(cl.length){
    var fs={}; ['temp','umidade','vento'].forEach(function(k){ if(c.fonte&&c.fonte[k]) fs[APL_FONTE_ROT[c.fonte[k]]||c.fonte[k]]=1; });
    p.push(cl.join(' · ')+(Object.keys(fs).length?(' ('+Object.keys(fs).join(', ')+')'):''));
  }
  if(c.aplicador) p.push('aplicador '+c.aplicador);
  if(c.equipamento) p.push(c.equipamento);
  if(c.bicos) p.push('bicos '+c.bicos);
  if(c.pressao) p.push(String(c.pressao));
  if(c.deposito!=null&&c.deposito!=='') p.push('depósito '+String(c.deposito).replace('.',',')+' mg/cm²');
  return p.join(' · ');
}
/* Sem leitura de estação, a conferência da janela usa a medição manual. */
function _aplCondClima(c){
  if(!c||(c.temp==null&&c.umidade==null&&c.vento==null)) return null;
  return {fonte:'manual', temp:(c.temp!=null?c.temp:null), umidade:(c.umidade!=null?c.umidade:null), vento:(c.vento!=null?c.vento:null)};
}
function _aplValorBR(v){ v=(v==null?'':String(v)); if(v==='') return '(vazio)'; if(/^\d{4}-\d{2}-\d{2}$/.test(v)) return v.slice(8,10)+'/'+v.slice(5,7)+'/'+v.slice(0,4); return /^-?\d+(\.\d+)?$/.test(v)?v.replace('.',','):v; }
/* O que mudou na aplicação desde que a folha abriu (data, hora, BBCH, início,
   fim, condições). Obs entra só como "alteradas", como sempre foi. */
function _aplDiff(base, ap){
  var out=[];
  function cmp(campo,a,b){ a=(a==null?'':String(a)); b=(b==null?'':String(b)); if(a!==b) out.push({campo:campo,de:a,para:b}); }
  cmp('Data',base.data,ap.data); cmp('Hora de início',base.hora,ap.hora); cmp('BBCH',base.bbch,ap.bbch);
  cmp('Início (▶)',base.inicio&&base.inicio.hora,ap.inicio&&ap.inicio.hora);
  cmp('Fim (⏹)',base.fim&&base.fim.hora,ap.fim&&ap.fim.hora);
  var cb=base.condicoes||{}, ca=ap.condicoes||{};
  APL_COND_CAMPOS.forEach(function(f){ cmp(f[1],cb[f[0]],ca[f[0]]); });
  if(String(base.obs||'')!==String(ap.obs||'')) out.push({campo:'Obs',de:'',para:'',obs:true});
  return out;
}
function _aplDiffTexto(m){
  if(!m.length) return 'Nenhuma alteração de conteúdo';
  /* A mesma mudança vinha duas vezes ("Temperatura (°C): 25 -> 26" do campo e
     da condição); sai uma vez (testadores 26/12, E14). */
  var vis={};
  return m.map(function(c){ return c.obs?'Obs alteradas':(c.campo+': '+_aplValorBR(c.de)+' -> '+_aplValorBR(c.para)); })
    .filter(function(t){ if(vis[t]) return false; vis[t]=1; return true; }).join('; ');
}
/* Corrigir uma aplicação registrada: pede o motivo antes de abrir. */
function corrigirAplicacao(id){
  var qid=curV, sid=curSid;
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  _formulario({titulo:'Corrigir aplicação', sub:'Exigência BPL: o motivo fica na trilha.', ok:'Abrir para corrigir',
    campos:[{id:'m', rotulo:'Motivo da correção', tipo:'textarea', obrigatorio:true}]},
    function(v){ _aplReopen={id:id, motivo:v.m}; openStudyEditAplicacao(id); return ''; });
}
/* Fechou sem Salvar: o ▶ Iniciar e o ⏹ Terminar já gravaram na hora. Se
   mudaram, isso entra na trilha (com o motivo, se era uma correção). */
function _aplTrilhaPendente(){
  var b=_aplBase, r=_aplReopen; _aplBase=null; _aplReopen=null;
  if(!b||!editingAplId||editingAplId==='__new__') return false;
  var q=data[curV], study=q&&(q.estudos||[]).find(function(s){ return s.id===curSid; });
  var ap=study&&(study.aplicacoes||[]).find(function(a){ return a.id===b.id; });
  if(!ap) return false;
  var m=_aplDiff(b, ap).filter(function(c){ return c.campo==='Início (▶)'||c.campo==='Fim (⏹)'; });
  if(!m.length) return false;
  var cor=!!(r&&r.id===ap.id);
  logStudyAuditInObject(study, cor?'Correção de Aplicação':'Edição de Aplicação',
    'APL de '+((typeof isoToBR==='function'&&isoToBR(ap.data))||ap.data||'sem data')+', fechada sem tocar em Salvar: '+_aplDiffTexto(m),
    cor?{motivo:r.motivo, mudancas:m, total_mudancas:m.length}:{mudancas:m, total_mudancas:m.length});
  ap._ts=_agoraTS(ap._ts); save();
  return true;
}
/* Observação escrita por dois aparelhos sem um ver o outro (sync-mescla.js): a escolha vale ao salvar. */
var _aplObsResolvida=null;
function _aplObsConflito(junta){
  var s=_estudoDe(curV,curSid), ap=s&&(s.aplicacoes||[]).find(function(a){ return a&&a.id===editingAplId; }), q=ap&&ap.obsConflito, x=document.getElementById('aeObs'), b=document.getElementById('aeObsConf');
  if(!q||!x) return;
  if(junta) x.value=[x.value.trim(),q.txt].filter(Boolean).join('\n');
  _aplObsResolvida={id:ap.id,junta:junta,txt:q.txt};
  if(b) b.textContent=junta?'As duas observações foram juntadas. Salve para gravar.':'A outra observação será descartada ao salvar. O texto fica na trilha.';
}
function openStudyEditAplicacao(aid){
  editingAplId=aid;editingAvId=null;draftAv=null;
  var q=data[curV],study=(q.estudos||[]).find(function(s){return s.id===curSid});
  if(!study){draftAp=null;return;}
  var ap;
  if(aid==="__new__"){
    ap=draftAp||{id:uid(),data:_nextAplData(study),bbch:"",obs:""};
    draftAp=ap;
  }else{
    draftAp=null;
    ap=study.aplicacoes.find(function(a){return a.id===aid});
  }
  if(!ap)return;
  if(_aplReopen && _aplReopen.id!==ap.id) _aplReopen=null;
  _aplBase=JSON.parse(JSON.stringify(ap));
  var _cor=!!_aplReopen;
  var bbchList=bbchListDaQuadra(curV, studyCultura(study,q));

  var h=_folhaCab('Aplicação'+(aid==="__new__"?' (nova)':(_aplNumero(study,ap)+(_cor?' — correção':''))),study,curV,'Fechar aplicação');
  /* Data E hora. Sem a hora, uma aplicação de ontem só podia receber a MÉDIA do
     dia — que mistura a madrugada com a tarde e não é a condição em que se
     aplicou. Com a hora, o carimbo busca a leitura daquele instante na estação. */
  if(_cor) h+='<div class="av-previa-dica aviso">Correção de aplicação registrada. <b>Motivo:</b> '+esc(_aplReopen.motivo)+'<br><span style="opacity:.8">Ao salvar, a trilha guarda o que mudou (de → para) com este motivo.</span></div>';
  h+='<div class="se-row">';
  h+='<div class="se-field"><label>Data</label><input type="date" id="aeData" value="'+esc(ap.data)+'" onchange="_bbchSugAtualiza(\'aeBBCH\',\'aeData\',\'aeBBCHSug\');_aplDataMudou()"></div>';
  /* Uma hora só: a de INÍCIO. O ▶ Iniciar usa a que estiver aqui e, vazio o
     campo, preenche-o com a que marcar. */
  h+='<div class="se-field"><label>Hora de início</label><input type="time" id="aeHora" value="'+esc(ap.hora||(ap.inicio&&ap.inicio.hora)||'')+'" onchange="_aplDataMudou()"></div>';
  h+='</div>';
  h+='<div class="ap-nota">'+(isQuadraLab(curV)?'Hora em que o tratamento começou.':'Hora em que a pulverização começou. O clima da estação é o desse horário.')+'</div>';
  if(bbchList){
    h+=bbchAvisoHtml(studyCultura(study,q));
    var _sgA=(aid==="__new__"&&!ap.bbch)?bbchSugeridoQuadra(curV,study,ap.data||todayISO(),bbchList):null;
    h+='<div class="se-field"><label>Estádio BBCH no momento</label><select id="aeBBCH" onchange="_janelaAoMudar()"'+(_sgA?' data-sugerido="'+esc(_sgA.code)+'"':'')+'><option value="">—</option>';
    if(ap.bbch && !bbchList.some(function(b){ return b.code===ap.bbch; })) h+='<option value="'+esc(ap.bbch)+'" selected>'+esc(ap.bbch)+'</option>';
    bbchList.forEach(function(b){
      h+='<option value="'+esc(b.code)+'"'+(b.code===(ap.bbch||(_sgA&&_sgA.code))?' selected':'')+'>'+esc(b.label)+(b.equiv?' ('+esc(b.equiv)+')':'')+'</option>';
    });
    h+='</select><div id="aeBBCHSug" class="bbch-sug"'+(_sgA?'':' style="display:none"')+'>'+(_sgA?esc(_sgA.texto):'')+'</div></div>';
  }
  /* §7.4 — o que a aplicação já sabe do estudo, sem ninguém redigitar. */
  try{ h+=aplicacaoHerancaHtml(study, curV, ap); }catch(e){}
  var weatherHtml = '<div id="aeWeatherAlert">' +
    'Obtendo condições meteorológicas atuais para a janela BPL…' +
    '</div>';
  h+=weatherHtml;
  /* Janela da aplicação: clima INICIAL e FINAL (BPL / preenche o modelo) + tempo de aplicação */
  h+='<div class="ap-tempo"><div id="aplClimaBox"></div>'+
    '<div class="ap-botoes"><button type="button" id="aplIniBtn" class="fp-bt" onclick="aplMarcarClima(\'inicio\')">'+ic('tocar',20)+'<span>Iniciar</span></button><button type="button" id="aplFimBtn" class="fp-bt" onclick="aplMarcarClima(\'fim\')">'+ic('parar',20)+'<span>Terminar</span></button></div></div>';
  try{ h+=_aplCondHtml(study, ap); }catch(e){}
  _aplObsResolvida=null;
  if(ap.obsConflito&&ap.obsConflito.txt) h+='<div id="aeObsConf" data-obs-conflito="1" class="av-previa-dica aviso"><b>Outra observação, escrita em outro aparelho:</b> '+esc(ap.obsConflito.txt)+
    '<div style="margin-top:7px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn-sm" onclick="_aplObsConflito(true)">Juntar as duas</button><button type="button" class="btn-sm" onclick="_aplObsConflito(false)">Descartar esta</button></div></div>';
  h+='<div class="se-field"><label>Observações</label><textarea id="aeObs" rows="4" placeholder="Ocorrências, deriva, interrupções...">'+esc(ap.obs||"")+'</textarea></div>';
  h+='<div class="se-actions"><button class="btn-save" onclick="saveAplicacao()">'+(_cor?'Salvar correção':'Salvar aplicação')+'</button><button class="btn-cancel" onclick="closeEventEdit()">Cancelar</button></div>';

  document.getElementById("eePnl").innerHTML=h;
  _aplRenderClimaBox(); _aplReguas();
  if(typeof fpTopo==="function") fpTopo(document.getElementById("eeOvl"),"");
  window._avEditing=true; document.getElementById("eeOvl").classList.add("open");
  
  /* A janela do protocolo entra ANTES do clima chegar: BBCH e intervalo já dão
     para conferir sem rede, e quem está sem sinal no campo precisa ver isso. */
  try{ _janelaRepinta(study, ap, null); }catch(e){}
  window._aplClimaAgora=null; window._aplClimaPedido=null;
  _carimboClima(curV, function(cl){
    /* Clima chegou: refaz a conferência agora com temperatura, UR e vento. */
    try{ _janelaRepinta(study, ap, cl); }catch(e){}
    /* Laboratório: a temperatura e a UR são as da sala, não as da estação lá
       fora. Preencher com o clima do campo gravava um dado falso como medição. */
    var _labAp=false; try{ _labAp=isQuadraLab(curV); }catch(e){}
    if(_labAp){ var _elW=document.getElementById('aeWeatherAlert'); if(_elW) _elW.innerHTML=''; return; }
    var el = document.getElementById('aeWeatherAlert');
    if(!el) return;
    if(!cl){
      /* Com as condições já preenchidas (o modelo da data da aplicação), pedir
         para preencher contradiz a tela (rodada 22/12). */
      var _cheias=false; try{ _cheias=['temp','umidade','vento'].every(function(k){ var x=document.getElementById('aeCond_'+k); return x&&String(x.value||'').trim(); }); }catch(e){}
      el.innerHTML = _cheias ? '<span class="bpl-warn">Sem leitura de clima agora.</span>' : '<span class="bpl-warn">Sem clima agora: preencha as condições abaixo.</span>';
      return;
    }
    /* O CLIMA DE AGORA, DITO COMO DE AGORA. A data da aplicação nova vem da
       próxima programada (pode ser daqui a dois dias); o quadro verde "Janela
       Ideal" sobre o tempo de hoje parecia falar daquele dia. E o critério é o
       mesmo da página do clima — antes eram dois, e o mesmo céu saía "ideal"
       aqui e "fora" lá. */
    var L=window.agClimaLimites||{ventoMax:10,urMin:50,urMax:90,tempMin:15,tempMax:30,chuvaMax:0.2};
    var av=(typeof window.agClimaAvaliarHora==='function')
      ? window.agClimaAvaliarHora({temp:cl.temp,ur:cl.umidade,vento:cl.vento,chuva:cl.chuva})
      : {ok:true,falhas:[]};
    var br=function(v,d){ return (v==null||!isFinite(v))?'—':Number(v).toFixed(d).replace('.',','); };
    var _h=(cl.hora&&String(cl.hora).indexOf('T')>=0)?String(cl.hora).split('T')[1].slice(0,5):'';
    var html='<div class="'+(av.ok?'bpl-ok':'bpl-bad')+' ap-agora"><i aria-hidden="true"></i><span>'+
      'Agora'+(_h?(' ('+_h+')'):'')+': '+(av.ok?'dentro dos limites de pulverização':('fora dos limites — '+esc(av.falhas.join(' · '))))+'</span></div>';
    html+='<div class="bpl-vals">'+
      '<span>Temp. <strong>'+br(cl.temp,1)+' °C</strong></span>'+
      '<span>UR <strong>'+(cl.umidade!=null?Math.round(cl.umidade)+' %':'—')+'</strong></span>'+
      '<span>Vento <strong>'+br(cl.vento,1)+' km/h</strong></span></div>';
    html+='<div class="ap-nota">Limites: vento ≤ '+L.ventoMax+' km/h · UR '+L.urMin+'–'+L.urMax+' % · '+L.tempMin+'–'+L.tempMax+' °C · sem chuva.'+
      '<span id="aeWeatherNota"></span></div>';
    el.innerHTML = html;
    window._aplClimaAgora=cl;
    _aplDataMudou();
  });
}
/* A data muda depois que o clima chegou: a nota e o preenchimento seguem a
   data que está na tela, não a que veio quando a ficha abriu. Trocar 16/12
   por hoje deixava "A aplicação é de 16/12" e os campos vazios. */
function _aplDataMudou(){
  var el=document.getElementById('aeData'), nota=document.getElementById('aeWeatherNota'); if(!el) return;
  var d=el.value, hoje=(typeof todayISO==='function')?todayISO():'', ap=_aplAtual();
  var hr=((document.getElementById('aeHora')||{}).value||'').slice(0,5)||null;
  var lab=false; try{ lab=isQuadraLab(curV); }catch(e){}
  /* O clima é o do dia e da hora da APLICAÇÃO (Victor, 21/12: "tem que buscar o
     clima do dia, da hora da aplicação"). O de agora só serve se ela é de agora:
     outro dia, ou hoje em outra hora, busca a leitura daquele instante. */
  var outra=!!(d&&hoje&&(d<hoje||_climaOutraHora(d,hr))), quando=(d===hoje?'hoje':isoToBR(d))+(hr?(' às '+hr):'');
  var tok=outra?(d+'|'+(hr||'')):'agora', antes=window._aplClimaPedido||null;
  var ci=ap&&ap.inicio&&ap.inicio.clima; if(ci&&ci.clima_falhou) ci=null;
  if(nota) nota.textContent=(d&&d!==hoje)?(' A aplicação é de '+isoToBR(d)+': o clima dela entra ao tocar em Iniciar.'):'';
  /* A conferência da janela não usa o clima de agora numa aplicação de outra hora. */
  try{ if(_janelaCtx) _janelaCtx.clima=outra?null:(window._aplClimaAgora||null); }catch(e){}
  /* Aberta para corrigir sem mexer na data nem na hora: o que está gravado fica,
     só o vazio é buscado. Mudou: o automático sai e entra o da data e hora certas. */
  var mesma=!antes&&!!(_aplBase&&_aplBase.condicoes&&String(_aplBase.data||'')===d&&String(_aplBase.hora||'').slice(0,5)===(hr||''));
  if(!lab && d && (antes?(antes!==tok&&antes!==d+'|'+hr):!mesma)) _aplCondLimpaAuto();
  if(!lab && d===hoje && !outra){
    if(ci&&ap.inicio.data===d) try{ _aplCondPreencherClima(ci); }catch(e){}
    else if(window._aplClimaAgora) try{ _aplCondPreencherClima(window._aplClimaAgora); }catch(e){}
  }
  if(!lab && outra && typeof _carimboClima==='function'){
    var falta=['temp','umidade','vento'].some(function(k){ var x=document.getElementById('aeCond_'+k); return !x||!String(x.value||'').trim(); });
    window._aplClimaPedido=tok;
    if(ci&&ap.inicio.data===d&&ap.inicio.hora===hr){   /* já lido no ▶ Iniciar */
      try{ _aplCondPreencherClima(ci); }catch(e){}
      if(nota) nota.textContent=' A aplicação é de '+quando+'.';
    }else if(!falta){
      if(nota) nota.textContent=' A aplicação é de '+quando+'.';
    }else{
      if(nota) nota.textContent=' A aplicação é de '+quando+': buscando o clima dela…';
    try{ _carimboClima(curV, d, hr, function(cl){
      if(window._aplClimaPedido!==tok) return;   /* a data ou a hora mudou de novo */
      var n2=document.getElementById('aeWeatherNota');
      if(!cl){ if(n2) n2.textContent=' A aplicação é de '+quando+': '+(d===hoje?'sem clima dessa hora':'sem clima desse dia')+'; preencha as condições.'; return; }
      try{ _aplCondPreencherClima(cl); }catch(e){}
      var _hc=cl.hora?String(cl.hora).slice(-5):'';
      if(n2) n2.textContent=' Condições preenchidas com o clima de '+(d===hoje?'hoje':isoToBR(d))+(_hc&&cl.instante!==false&&hr?(' às '+_hc):' (média do dia)')+'.';
    }); }catch(e){}
    }
  }else if(!lab) window._aplClimaPedido='agora';
  /* A data decide se o clima de agora vale e qual é o intervalo: reconfere. */
  try{ _janelaAoMudar(); }catch(e){}
}
