/* AGRACTA — A JANELA DO PROTOCOLO, NA TELA
 *
 * Tirado do app.js na versão 510, sem mudar o corpo de nenhuma função.
 * Aqui moram: abrir e fechar a janela no cadastro do estudo, a janela do
 * estudo, o intervalo desde a aplicação anterior registrada, se é a
 * primeira aplicação, o clima que descreve esta aplicação, o confronto
 * pintado na tela (e o repinte só desse bloco), o registro que fica
 * gravado na aplicação, os campos da janela no cadastro e a leitura deles.
 * As regras da janela em si continuam em modulos/janela-ambiental.js.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e duas variáveis
 * de tela (_janelaAberta fechada, _janelaCtx vazio); não lê o aparelho nem
 * a nuvem.
 */
/* ===== A JANELA DO PROTOCOLO, NA TELA =====================================
   Declarar é opcional e o bloco nasce FECHADO. Um protocolo que não declara
   janela continua funcionando como sempre — e um campo a mais sempre aberto,
   em branco na maioria dos estudos, seria só ruído no cadastro.

   Campo vazio NÃO é zero. "vento até 0 km/h" reprovaria toda aplicação já
   feita, então o vazio significa "não confiro isto". */
var _janelaAberta=false;
function janelaToggle(){ try{ _seSyncTudo(); }catch(e){} _janelaAberta=!_janelaAberta; try{ renderStudyEditModal(); }catch(e){} }
/* ===== A CONFERÊNCIA NO MOMENTO DA APLICAÇÃO ==============================
   Aqui a janela declarada encontra o que está acontecendo. Três fontes:
   o estádio que a pessoa acabou de escolher na tela, o clima do carimbo, e o
   intervalo desde a aplicação anterior — que o app calcula sozinho, porque
   ninguém deveria ter que contar dias na mão.

   O aviso genérico de bula (temp<30, UR>50, vento<10) continua existindo para
   quem não declarou nada. Declarado, é o PROTOCOLO que manda: é ele que o
   ensaio tem de cumprir, e não a recomendação média. */
function _janelaDoEstudo(study){
  var J=(typeof window!=='undefined')?window.JanelaCore:null;
  var j=(study&&study.janela)||{};
  return (J&&J.temJanela(j))?j:null;
}
/* Dias entre esta aplicação e a anterior REGISTRADA. Null quando é a primeira
   ou quando falta data — e null vira lacuna, não desvio. */
function _janelaIntervalo(study, ap, dataTexto){
  var d=null; try{ d=pD(isoToBR(dataTexto))||pD(dataTexto); }catch(e){}
  if(!d||isNaN(d)) return null;
  var antes=((study||{}).aplicacoes||[]).filter(function(a){
    if(!a||a.id===((ap||{}).id)) return false;
    var ad=null; try{ ad=pD(isoToBR(a.data))||pD(a.data); }catch(e){}
    return ad && !isNaN(ad) && ad<d;
  }).map(function(a){ try{ return pD(isoToBR(a.data))||pD(a.data); }catch(e){ return null; } })
    .filter(Boolean).sort(function(x,y){ return y-x; });
  if(!antes.length) return null;
  return daysBetween(antes[0], d);
}
/* Pinta o confronto. Devolve '' quando não há janela declarada — silêncio é o
   comportamento de quem não pediu conferência. */
/* É a primeira aplicação do estudo? Só quando a data é válida e nenhuma outra
   aplicação registrada vem antes dela. Sem data não se sabe — aí continua
   lacuna. */
function _janelaEhPrimeira(study, ap, dataTexto){
  var d=null; try{ d=pD(isoToBR(dataTexto))||pD(dataTexto); }catch(e){}
  if(!d||isNaN(d)) return false;
  return !((study||{}).aplicacoes||[]).some(function(a){
    if(!a||a.id===((ap||{}).id)) return false;
    var ad=null; try{ ad=pD(isoToBR(a.data))||pD(a.data); }catch(e){}
    return ad && !isNaN(ad) && ad<d;
  });
}
/* Na primeira aplicação não existe "intervalo desde a anterior": cobrar isso
   gerava a lacuna "não registrado" em todo estudo novo. A janela GRAVADA segue
   a do protocolo; só a conferência deixa o intervalo de fora. */
function _janelaParaConferir(jan, study, ap, dataTexto){
  if(!jan||!_janelaEhPrimeira(study, ap, dataTexto)) return jan;
  var c={}; Object.keys(jan).forEach(function(k){ if(k!=='intervaloMin'&&k!=='intervaloMax') c[k]=jan[k]; });
  return c;
}
/* O clima que descreve ESTA aplicação. O que a pessoa digitou nas condições
   vale primeiro. O clima da estação (que é o de agora) só entra quando a
   aplicação é de hoje e nada foi digitado — antes, uma aplicação lançada com
   data passada era conferida e gravada com o clima do momento do lançamento.
   No laboratório a estação lá fora nunca descreve a sala. */
function _janelaClimaEfetivo(ap, climaEstacao, dataTexto, hojeISO, manual, ehLab){
  if(manual && (manual.temp!=null || manual.umidade!=null || manual.vento!=null)){
    return {fonte:'manual', temp:(manual.temp!=null?manual.temp:null), umidade:(manual.umidade!=null?manual.umidade:null), vento:(manual.vento!=null?manual.vento:null)};
  }
  if(!climaEstacao || ehLab) return null;
  var d=String(dataTexto||'');
  if(d && hojeISO && d!==hojeISO) return null;
  return climaEstacao;
}
function _janelaClimaDaTela(ap, clima, dataTexto){
  var manual=null; try{ manual=_aplCondLer(); }catch(e){}
  if(!manual && !document.getElementById('aeCond_temp')) manual=(ap&&ap.condicoes)||null;
  var hoje=''; try{ hoje=(typeof todayISO==='function')?todayISO():''; }catch(e){}
  var lab=false; try{ lab=isQuadraLab(curV); }catch(e){}
  return _janelaClimaEfetivo(ap, clima, dataTexto, hoje, manual, lab);
}
function janelaConfereHtml(study, ap, clima){
  var J=(typeof window!=='undefined')?window.JanelaCore:null;
  var jan=_janelaDoEstudo(study);
  if(!J||!jan) return '';
  function val(id){ var e=document.getElementById(id); return e?e.value:''; }
  var _dt=val('aeData') || (ap&&ap.data) || '';
  clima=_janelaClimaDaTela(ap, clima, _dt);
  var obs={
    bbch: val('aeBBCH') || (ap&&ap.bbch) || '',
    intervaloDias: _janelaIntervalo(study, ap, _dt),
    temp:(clima&&clima.temp), ur:(clima&&clima.umidade), vento:(clima&&clima.vento)
  };
  var r=J.verificar(_janelaParaConferir(jan, study, ap, _dt), obs);
  var cor = r.desvios.length ? ['#2a210c','#6b531b','#ffd98a']
          : (r.lacunas.length ? ['#101c26','#2b4c66','#a9d3f0']
                              : ['#0f1d14','#245a36','#9fe0b6']);
  var h='<div id="aeJanela" style="margin-bottom:12px;padding:10px;border-radius:10px;font-size:12px;line-height:1.5;'+
        'background:'+cor[0]+';border:1px solid '+cor[1]+';color:'+cor[2]+'">'+
        '<b>'+(r.desvios.length?'⚠ Fora da janela do protocolo':(r.lacunas.length?'ℹ Janela do protocolo':'✓ Dentro da janela do protocolo'))+'</b>'+
        '<div style="font-size:11px;opacity:.85;margin-top:2px">'+esc(J.resumo(jan))+'</div>';
  r.achados.forEach(function(a){ h+='<div style="margin-top:5px">• '+esc(a.texto)+'</div>'; });
  if(r.desvios.length){
    /* O desvio não impede salvar — pede motivo. Ensaio existe para sair do
       padrão; o que não pode é sair sem registro de por quê. */
    var jus=(ap&&ap.janela&&ap.janela.justificativa)||'';
    h+='<div style="margin-top:8px"><label style="display:block;font-size:10px;letter-spacing:.6px;text-transform:uppercase;opacity:.8;margin-bottom:3px">Por que fora da janela</label>'+
       '<textarea id="aeJanelaJus" rows="2" style="width:100%;box-sizing:border-box;padding:7px 8px;border-radius:8px;'+
       'border:1px solid '+cor[1]+';background:rgba(0,0,0,.25);color:inherit;font:inherit" '+
       'placeholder="ex.: chuva prevista para os 3 dias seguintes; aplicado com vento acima do previsto">'+esc(jus)+'</textarea></div>';
  }
  return h+'</div>';
}
/* O último clima obtido para esta tela. Guardado porque a conferência é
   refeita quando a pessoa muda o estádio, e nessa hora não há por que pedir o
   clima de novo — a rede pode nem existir. */
var _janelaCtx=null;
function _janelaAoMudar(){
  if(!_janelaCtx) return;
  try{ _janelaRepinta(_janelaCtx.study, _janelaCtx.ap, _janelaCtx.clima); }catch(e){}
}
/* Repinta só o bloco da janela — sem tocar no resto do formulário, que tem
   campos sendo digitados. */
function _janelaRepinta(study, ap, clima){
  _janelaCtx={study:study, ap:ap, clima:clima};
  var box=document.getElementById('aeJanela');
  var novo=janelaConfereHtml(study, ap, clima);
  if(!box){
    if(!novo) return;
    var alvo=document.getElementById('aeWeatherAlert');
    if(alvo && alvo.insertAdjacentHTML) alvo.insertAdjacentHTML('afterend', novo);
    return;
  }
  if(!novo){ box.remove(); return; }
  box.outerHTML=novo;
}
/* O que fica GRAVADO na aplicação. A conferência vira registro: quem audita
   depois precisa ver a janela que valia, o que ocorreu e o motivo — não só o
   resultado. */
function janelaRegistro(study, ap, clima){
  var J=(typeof window!=='undefined')?window.JanelaCore:null;
  var jan=_janelaDoEstudo(study);
  if(!J||!jan) return null;
  function val(id){ var e=document.getElementById(id); return e?e.value:''; }
  var _dt=val('aeData') || (ap&&ap.data) || '';
  clima=_janelaClimaDaTela(ap, clima, _dt);
  var obs={
    bbch: val('aeBBCH') || (ap&&ap.bbch) || '',
    intervaloDias: _janelaIntervalo(study, ap, _dt),
    temp:(clima&&clima.temp), ur:(clima&&clima.umidade), vento:(clima&&clima.vento)
  };
  var r=J.verificar(_janelaParaConferir(jan, study, ap, _dt), obs);
  var jusEl=document.getElementById('aeJanelaJus');
  return {
    janela:jan, observado:obs, dentro:r.dentro,
    desvios:r.desvios.map(function(a){ return {campo:a.campo, texto:a.texto}; }),
    lacunas:r.lacunas.map(function(a){ return {campo:a.campo, texto:a.texto}; }),
    justificativa:(jusEl?String(jusEl.value||'').trim():((ap&&ap.janela&&ap.janela.justificativa)||'')),
    conferidoEm:Date.now()
  };
}

function janelaCampoHtml(s){
  var J=(typeof window!=='undefined')?window.JanelaCore:null;
  var j=(s&&s.janela)||{};
  var res=(J&&J.resumo)?J.resumo(j):'';
  var h='<div class="se-field" style="margin-top:2px">'+
    '<div onclick="janelaToggle()" style="display:flex;justify-content:space-between;align-items:center;cursor:pointer;'+
    'padding:8px 10px;border:1px solid var(--border,#26322b);border-radius:9px;background:var(--surface-2,#0c1210)">'+
    '<span style="font-size:11.5px">'+(res
      ? ('<b style="color:var(--marca-tinta,#7fbf98)">Janela do protocolo:</b> '+esc(res))
      : '<span style="color:var(--gp-text-3,#8a948e)">Janela do protocolo — em que condições a aplicação deve acontecer <b>(opcional)</b></span>')+
    '</span><span style="font-size:11px;color:var(--gp-text-3,#8a948e);white-space:nowrap;margin-left:8px">'+
    (_janelaAberta?'▾ fechar':'✎ declarar')+'</span></div>';
  if(!_janelaAberta) return h+'</div>';
  /* A chave vem EXPLÍCITA. Derivá-la do id por manipulação de string
     funcionava e era o tipo de coisa que quebra em silêncio na primeira
     renomeação — o campo apareceria vazio sem ninguém entender por quê. */
  function um(rot,chave,un,ph){
    return '<div class="se-field"><label>'+esc(rot)+(un?(' ('+un+')'):'')+'</label>'+
      '<input type="text" inputmode="decimal" id="seJan_'+chave+'" value="'+
      esc(j[chave]!=null?j[chave]:'')+'" placeholder="'+esc(ph||'sem limite')+'"></div>';
  }
  function par(rot,cMin,cMax,un,ph1,ph2){
    return '<div class="se-row" style="margin-top:6px">'+
      um(rot+' — mínimo',cMin,un,ph1)+um(rot+' — máximo',cMax,un,ph2)+'</div>';
  }
  h+='<div style="border:1px solid var(--border,#26322b);border-top:0;border-radius:0 0 9px 9px;padding:9px 10px;margin-top:-1px">'+
     '<div style="font-size:11px;color:var(--gp-text-3,#8a948e);line-height:1.5;margin-bottom:4px">'+
     'Deixe em branco o que não quiser conferir. Na hora da aplicação o app compara o que aconteceu com o que está aqui — '+
     '<b>aponta, não impede</b>: sair da janela é decisão sua, e fica registrada com o motivo.</div>'+
     par('Estádio BBCH','bbchMin','bbchMax','','ex.: 61','ex.: 69')+
     par('Intervalo desde a anterior','intervaloMin','intervaloMax','dias','ex.: 14','ex.: 21')+
     par('Temperatura','tempMin','tempMax','°C','','ex.: 30')+
     par('Umidade relativa','urMin','urMax','%','ex.: 50','')+
     '<div class="se-row" style="margin-top:6px">'+um('Vento — máximo','ventoMax','km/h','ex.: 10')+
     '<div class="se-field"></div></div>'+
     '</div>';
  return h+'</div>';
}
/* Lê a janela da tela. Só existe quando algum campo foi preenchido. */
function janelaDaTela(){
  var J=(typeof window!=='undefined')?window.JanelaCore:null;
  if(!J) return {};
  function v(k){ var e=document.getElementById('seJan_'+k); return e?e.value:''; }
  var bruto={};
  ['bbchMin','bbchMax','intervaloMin','intervaloMax','tempMin','tempMax','urMin','urMax','ventoMax']
    .forEach(function(k){ bruto[k]=v(k); });
  return J.normalizar(bruto);
}
