/* AGRACTA — CONFERÊNCIA DA AVALIAÇÃO: DOIS AVALIADORES, NÃO DIMINUI E TRIAGEM
 *
 * Tirado do app.js na versão 495, sem mudar o corpo de nenhuma função.
 * Aqui mora o que confere a leitura enquanto ela é lançada: os dois
 * avaliadores (leitura dupla, troca de avaliador, consolidação e
 * concordância), a legenda da escala, o "não diminui" (a leitura abaixo da
 * avaliação anterior), a triagem imediata da grade e a triagem forense
 * completa durante o lançamento.
 *
 * Os ouvintes de topo da triagem imediata (digitar na grade, trocar a data)
 * e o que lembra quais detalhes ficaram abertos continuam no app.js, no
 * mesmo lugar, para a ordem dos ouvintes não mudar.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções, constantes e
 * estados vazios; não lê o aparelho.
 */

/* ===================== DOIS AVALIADORES (roadmap §10) ============================
   Severidade de doença, nota de fitotoxicidade, escala de dano: são leituras humanas,
   e leitura humana varia. Dois avaliadores olhando a mesma parcela dão números
   diferentes — e a pergunta de um ensaio sob BPL não é "qual dos dois está certo", é
   "o quanto eles concordam, e o que isso faz com o resultado".

   A LEITURA É CEGA, DE VERDADE. Enquanto A avalia, os valores de B não são
   escurecidos nem escondidos por CSS: eles não são renderizados. Cegamento que se
   derrota rolando a tela ou abrindo o inspetor não é cegamento — é um enfeite que faz
   o estudo parecer mais rigoroso do que é, que é pior que não ter.

   O VALOR CONSOLIDADO É A MÉDIA DOS DOIS, e vai marcado como derivado. Ele é o que
   alimenta a estatística, o gráfico e a AACPD; as duas leituras originais ficam
   guardadas, porque é delas que sai a concordância e é a elas que se volta quando
   alguém contesta um número três anos depois. ==================================== */

var AV_AVALIADORES=['A','B'];

function avDupla(av){ return !!(av && av.duplaLeitura); }
function avAvaliadores(av){
  if(!av) return null;
  if(!av.avaliadores) av.avaliadores={};
  AV_AVALIADORES.forEach(function(k){
    if(!av.avaliadores[k]) av.avaliadores[k]={nome:'', notas:{}};
    if(!av.avaliadores[k].notas) av.avaliadores[k].notas={};
    if(!av.avaliadores[k].bruto) av.avaliadores[k].bruto={};
  });
  return av.avaliadores;
}
/* O dado BRUTO (sub-amostras, n/N, notas de escala) também é de UM avaliador.
   Antes ele era um só para os dois: B abria a grade e via as sub-amostras de A
   já preenchidas — o cegamento caía — e o que B digitava apagava o bruto de A. */
function avBrutoVisivel(av){
  if(!avDupla(av)) return (av&&av.bruto)||{};
  var q=avQuemAtivo(); if(!q) return (av&&av.bruto)||{};
  return avAvaliadores(av)[q].bruto;
}
/* Quem pega a prancheta ao REABRIR uma avaliação de leitura dupla. Sem ninguém
   escolhido a grade escrevia na visão consolidada, e o que se digitava sumia ao
   tocar em A ou B (uma leitura inteira de A perdida assim). Continua quem não
   terminou: A primeiro, depois B; com as duas completas, abre a consolidação. */
var _avQuemDe=null;
function _avQuemPadrao(study,av){
  var n=0; try{ n=_avRowsForStudy(study,false).length; }catch(e){}
  function cheio(k){ var m=avAvaliadores(av)[k].notas||{}, c=0;
    Object.keys(m).forEach(function(key){ var r=m[key]||{}; if(Object.keys(r).some(function(v){ return r[v]!=null&&String(r[v]).trim()!==''; })) c++; });
    return n>0 && c>=n; }
  if(!cheio('A')) return 'A';
  if(!cheio('B')) return 'B';
  /* As duas completas: abre a leitura de A, não a consolidação. A consolidação
     é a média e não é de ninguém: editada, a tela regravava a média com o
     bruto de B e o que se digitava sumia na próxima consolidação. Revisão do
     zero, 20/12. */
  return 'A';
}
/* Quem está com a prancheta agora. Vazio = visão consolidada, que só se abre depois
   de as duas leituras existirem. */
var _avQuem=null;
function avQuemAtivo(){ return _avQuem; }
function avSetQuem(k){ _avQuem=(AV_AVALIADORES.indexOf(k)>=0)?k:null; }

/* O mapa de notas que a grade deve mostrar E escrever. Com um avaliador ativo, é o
   dele e só o dele — é aqui que o cegamento acontece, na origem do dado, não na
   pintura. */
function avNotasVisiveis(av){
  if(!avDupla(av)) return (av&&av.notas)||{};
  var q=avQuemAtivo();
  if(!q) return (av&&av.notas)||{};
  return avAvaliadores(av)[q].notas;
}

/* Consolidação: média das duas leituras, parcela a parcela, variável a variável.
   Parcela que só um avaliou fica com o valor dele — descartá-la perderia dado real,
   e inventar a segunda leitura seria muito pior. O que ficou com uma leitura só vai
   contado, para o relatório poder dizer. */
function avConsolidar(av){
  if(!avDupla(av)) return null;
  var A=avAvaliadores(av).A.notas, B=avAvaliadores(av).B.notas;
  var out={}, so=0, dois=0;
  var chaves={};
  [A,B].forEach(function(m){ for(var k in m) chaves[k]=1; });
  for(var k in chaves){
    var ra=A[k]||{}, rb=B[k]||{}, vars={}, linha={};
    for(var v in ra) vars[v]=1;
    for(var v2 in rb) vars[v2]=1;
    for(var v3 in vars){
      var a=_avNum(ra[v3]), b=_avNum(rb[v3]);
      if(a!=null&&b!=null){ linha[v3]=Math.round(((a+b)/2)*1000)/1000; dois++; }
      else if(a!=null){ linha[v3]=a; so++; }
      else if(b!=null){ linha[v3]=b; so++; }
    }
    if(Object.keys(linha).length) out[k]=linha;
  }
  /* O carimbo "em" só muda quando a consolidação muda. A mescla da
     sincronização (sync-mescla.js) chama avConsolidar a cada volta; com
     Date.now() sempre novo o documento nunca convergia e o freio da
     regravação parava a sincronização ("Não converge: notasOrigem.em"). */
  /* A comparação não pode depender da ORDEM das chaves: a mescla une os dois
     lados na ordem de quem é mais novo, e o Firestore devolve os mapas em outra
     ordem. Com JSON.stringify puro, a mesma consolidação parecia nova a cada
     volta e o carimbo trocava sem parar (rodada de 20/12, na 5.7.5). */
  /* Também não pode depender de linhas vazias nem de valores que não são
     número: a mescla monta uma linha para cada parcela que aparece no bruto ou
     nos carimbos das células, mesmo sem nota, e a consolidação não guarda linha
     vazia. A diferença voltava a cada volta e o carimbo trocava sem parar
     (rodada de 21/12, na 5.8.0). */
  var ant=av.notasOrigem, igual=false;
  try{ igual=!!ant && ant.tipo==='media-dois-avaliadores' && ant.comDuas===dois && ant.comUma===so &&
    _avCanon(_avSoNumeros(av.notas||{}))===_avCanon(out); }catch(e){ igual=false; }
  av.notas=out;
  av.notasOrigem={tipo:'media-dois-avaliadores', comDuas:dois, comUma:so, em:(igual&&ant.em)?ant.em:Date.now()};
  return av.notasOrigem;
}
/* Só as células com número, sem linha vazia: a forma que avConsolidar grava. */
function _avSoNumeros(notas){
  var o={};
  Object.keys(notas||{}).forEach(function(k){
    var r=notas[k], l={};
    if(!r||typeof r!=='object') return;
    Object.keys(r).forEach(function(v){ var n=_avNum(r[v]); if(n!=null) l[v]=n; });
    if(Object.keys(l).length) o[k]=l;
  });
  return o;
}
/* JSON com as chaves em ordem: dois objetos iguais dão o mesmo texto. */
function _avCanon(x){
  if(x===null||typeof x!=='object') return JSON.stringify(x===undefined?null:x);
  if(Array.isArray(x)) return '['+x.map(_avCanon).join(',')+']';
  return '{'+Object.keys(x).sort().map(function(k){ return JSON.stringify(k)+':'+_avCanon(x[k]); }).join(',')+'}';
}
function _avNum(v){
  if(v===''||v==null) return null;
  var n=(typeof v==='number')?v:Number(String(v).replace(',','.'));
  return isFinite(n)?n:null;
}

/* Escala da variável, do tipo que o estudo já declarou. Nota de classe é ORDINAL e
   pede kappa; severidade em % e contagem são contínuas e pedem ICC. Adivinhar isso
   pelos valores daria kappa em severidade, que não significa nada. */
function avEscalaDaVariavel(av, v){
  var t=(av&&av.tipos&&av.tipos[v])||'pct';
  return (t==='escala')?'ordinal':'continua';
}

/* A concordância de uma variável. Delegada ao motor puro; aqui só se junta o que a
   avaliação sabe. */
/* ---- Controles na tela ---- */

/* Ligar/desligar a leitura dupla. Desligar NÃO apaga o que os dois já leram: o dado
   fica guardado e volta se religar. Apagar leitura de campo por causa de um toque
   numa chave seria imperdoável. */
/* Ligar a leitura dupla ou trocar de avaliador REABRE o formulário. Sem isto a
   data, a hora e a observação que a pessoa acabou de digitar voltavam ao que
   estava gravado (a data de 13/12 voltava para 18/12, a hora sumia). */
var _AV_CAB=['vData','vMomVal','vMomUn','vHora','vTipo','vBBCH','vObs'];
function _avCabGuardar(){ var o={}; _AV_CAB.forEach(function(id){ var el=document.getElementById(id); if(el) o[id]=el.value; }); return o; }
function _avCabRestaurar(o){ if(!o) return; _AV_CAB.forEach(function(id){ var el=document.getElementById(id); if(el && o[id]!=null && el.value!==o[id]){ el.value=o[id]; try{ el.dispatchEvent(new Event('change',{bubbles:true})); }catch(e){} } }); }
/* Tira o foco do campo da grade ANTES de trocar quem lê. O campo que some da
   tela com o foco dentro dispara o blur depois, com a grade já do outro
   avaliador — e a gravação automática lia a tabela antiga e punha o valor de A
   na leitura de B ("Desfolha 13" de A aparecia na grade de B). */
function _avSoltarFoco(){ try{ var ae=document.activeElement, p=document.getElementById('eePnl'); if(ae&&p&&p.contains(ae)&&ae.blur) ae.blur(); }catch(e){} }
function avToggleDupla(){
  var av=_avEditando(); if(!av) return;
  _avSoltarFoco();
  try{ _avSyncInputs(); }catch(e){}
  av.duplaLeitura=!av.duplaLeitura;
  av._ts=_agoraTS(av._ts); /* sem a hora, desligar voltava atrás na sincronização */
  /* Rascunho: a trilha registra quando a avaliação entrar no estudo. */
  if(editingAvId!=='__new__') _avDuplaTrilha(((data[curV]||{}).estudos||[]).filter(function(s){return s.id===curSid;})[0],av);
  if(av.duplaLeitura){
    avAvaliadores(av);
    /* A primeira leitura já feita vira a de A: ela existe e é de alguém. */
    var _copiouA=!Object.keys(av.avaliadores.A.notas).length && av.notas && Object.keys(av.notas).length;
    if(_copiouA){
      av.avaliadores.A.notas=JSON.parse(JSON.stringify(av.notas));
      if(!Object.keys(av.avaliadores.A.bruto||{}).length && av.bruto) av.avaliadores.A.bruto=JSON.parse(JSON.stringify(av.bruto));
      av.avaliadores.A._ts=_agoraTS(av.avaliadores.A._ts); /* carimbo do avaliador (sync-mescla.js, _mergeAval) */
    }
    if(typeof _avBase!=='undefined' && _avBase && _avBase.avid===av.id && !_avBase.porLeitor){
      var _clBase=function(x){ return x==null?x:JSON.parse(JSON.stringify(x)); };
      _avBase.porLeitor=_copiouA
        ? { A:{notas:_clBase(_avBase.notas||{}), bruto:_clBase(_avBase.bruto||{})}, B:{notas:{}, bruto:{}} }
        : { A:{notas:_clBase((av.avaliadores.A||{}).notas||{}), bruto:_clBase((av.avaliadores.A||{}).bruto||{})},
            B:{notas:_clBase((av.avaliadores.B||{}).notas||{}), bruto:_clBase((av.avaliadores.B||{}).bruto||{})} };
      if(typeof _avBaseGuardar==='function') try{ _avBaseGuardar(_avBase); }catch(e){}
    }
    avSetQuem('A');
  }else{
    avSetQuem(null);
  }
  try{ save(); }catch(e){}
  _avReabrirMesma(av);
}
function avTrocarQuem(k){
  var av=_avEditando(); if(!av) return;
  _avSoltarFoco();
  /* Salva o que está na tela ANTES de trocar, senão a leitura de A se perde ao
     passar a prancheta para B. */
  try{ _avSyncInputs(); }catch(e){}
  var atual=avQuemAtivo();
  if(atual && avDupla(av)){ avAvaliadores(av)[atual].notas=JSON.parse(JSON.stringify(_avGrid.notas||{})); avAvaliadores(av)[atual].bruto=JSON.parse(JSON.stringify(_avGrid.bruto||{})); avAvaliadores(av)[atual]._ts=_agoraTS(avAvaliadores(av)[atual]._ts); avConsolidar(av); try{ save(); }catch(e){} }
  avSetQuem(k);
  _avReabrirMesma(av);
}
function avNomeAvaliador(k, nome){
  var av=_avEditando(); if(!av) return;
  var _nm=String(nome||'').trim(); if(avAvaliadores(av)[k].nome===_nm) return;
  avAvaliadores(av)[k].nome=_nm; av._ts=_agoraTS(av._ts);
  try{ save(); }catch(e){}
}
function _avEditando(){
  var q=data[curV]||{}, st=(q.estudos||[]).filter(function(s){return s.id===curSid;})[0];
  if(!st) return null;
  /* Avaliação nova ainda não está no estudo: é o rascunho. Sem isto a caixa
     "Leitura dupla" ficava marcada e a avaliação seguia com uma leitura só. */
  if(editingAvId==='__new__') return draftAv||null;
  return (st.avaliacoes||[]).filter(function(a){return a.id===editingAvId;})[0]||null;
}
/* Reabre a mesma avaliação; o rascunho continua rascunho até ter leitura ou Salvar. */
function _avReabrirMesma(av){ var _cab=_avCabGuardar(); openStudyEditAvaliacao(editingAvId==='__new__'?'__new__':av.id); _avCabRestaurar(_cab); }
function _avDuplaTrilha(st,av){
  try{ logStudyAuditInObject(st,'Leitura dupla','AV de '+((typeof isoToBR==='function'&&isoToBR(av.data))||av.data||'sem data')+': '+(av.duplaLeitura?'ligada':'desligada (as leituras dos dois avaliadores ficam guardadas)'),{avid:av.id}); }catch(e){}
}

/* O bloco na tela da avaliação. Fora da leitura dupla é uma linha só; dentro, a
   troca de prancheta e a concordância. */
function avDuplaHtml(study, av){
  if(!av) return '';
  var h='<div class="se-section-title">Leitura</div>';
  if(!avDupla(av)){
    return h+'<div class="se-field"><label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;color:var(--gp-text-2,#c8d8c8);font-size:13px">'+
      '<input type="checkbox" onchange="avToggleDupla()" style="width:auto"> Leitura dupla (dois avaliadores)</label>'+
      '<div class="e-hint">Dois avaliadores leem '+((typeof _ueNome==='function'&&_ueNome(study,curV)==='pote')?'os mesmos potes':'as mesmas '+(typeof _ueNome==='function'?_ueNome(study,curV,true):'parcelas'))+' sem ver a leitura do outro; vale a média.</div></div>';
  }
  var ad=avAvaliadores(av), q=avQuemAtivo()||'A';
  h+='<div class="se-field"><label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;color:var(--gp-text-2,#c8d8c8);font-size:13px">'+
     '<input type="checkbox" checked onchange="avToggleDupla()" style="width:auto"> Leitura dupla (dois avaliadores)</label></div>';
  h+='<div class="av-dupla">';
  AV_AVALIADORES.forEach(function(k){
    var n=Object.keys(ad[k].notas||{}).length;
    h+='<button type="button" class="av-quem'+(k===q?' on':'')+'" onclick="avTrocarQuem(\''+k+'\')">'+
       k+(ad[k].nome?(' · '+esc(ad[k].nome)):'')+'<i>'+(n?(n+' parcela'+(n===1?'':'s')):'sem leitura')+'</i></button>';
  });
  h+='</div>';
  h+='<div class="se-row">';
  AV_AVALIADORES.forEach(function(k){
    h+='<div class="se-field"><label>Nome do avaliador '+k+'</label>'+
       '<input type="text" value="'+esc(ad[k].nome||'')+'" onchange="avNomeAvaliador(\''+k+'\',this.value)" placeholder="quem leu"></div>';
  });
  h+='</div>';
  h+='<div class="e-hint">A grade abaixo é a leitura de <b>'+esc(q+(ad[q].nome?(' · '+ad[q].nome):''))+'</b>. '+
     'A leitura do outro avaliador não é carregada nesta tela — é assim que a leitura fica cega de verdade.</div>';

  /* Concordância: só quando há as duas leituras. Antes disso não há o que comparar,
     e mostrar o quadro vazio sugeriria que faltou calcular. */
  var temA=Object.keys(ad.A.notas||{}).length, temB=Object.keys(ad.B.notas||{}).length;
  if(temA && temB && !AvaliacaoCore.emCegamento(study,av)){
    h+='<div class="av-conc"><div class="av-conc-t">Concordância entre os avaliadores</div>';
    (av.variaveis||[]).forEach(function(v){
      var r=avConcordancia(study, av, v);
      if(!r || r.erro){ h+='<div class="av-conc-l"><b>'+esc(v)+'</b> — '+esc((r&&r.erro)||'sem cálculo')+'</div>'; return; }
      h+='<div class="av-conc-l"><b>'+esc(v)+'</b> ('+esc(r.escala)+', '+r.n+' parcela'+(r.n===1?'':'s')+')</div>';
      (r.leitura||[]).forEach(function(t){ h+='<div class="av-conc-v">'+esc(t)+'</div>'; });
      (r.avisos||[]).forEach(function(t){ h+='<div class="av-conc-a">⚠ '+esc(t)+'</div>'; });
    });
    h+='<div class="e-hint" style="margin:6px 0 0">O valor que vai para a estatística é a <b>média dos dois</b>. As duas leituras originais ficam guardadas — é delas que sai este quadro.</div>';
    h+='</div>';
  }
  return h;
}

function avConcordancia(study, av, v){
  if(AvaliacaoCore.emCegamento(study,av))return {erro:'Aguardando o fim da leitura dupla.'};
  var C=(typeof window!=='undefined')?window.ConcordanciaCore:null;
  if(!C) return {erro:'O motor de concordância não carregou. Recarregue o app.'};
  if(!avDupla(av)) return {erro:'Esta avaliação não está em leitura dupla.'};
  var ad=avAvaliadores(av);
  var linhas=(typeof _avRowsForStudy==='function')?_avRowsForStudy(study,false):[];
  var chaves=linhas.map(function(r){ return r.key; });
  function so(mapa){ var o={}; chaves.forEach(function(k){ o[k]=(mapa[k]||{})[v]; }); return o; }
  var r=C.concordancia(so(ad.A.notas), so(ad.B.notas), chaves,
                       {escala:avEscalaDaVariavel(av,v)});
  r.variavel=v;
  r.nomeA=(ad.A.nome||'Avaliador A');
  r.nomeB=(ad.B.nome||'Avaliador B');
  return r;
}

/* Legenda sempre ao alcance da leitura, inclusive na ficha e no modo guiado. */
function _avDerSuf(cfg){return cfg.tipo==='razao'||(cfg.tipo==='escala'&&cfg.escalaModo!=='nota')?'%':'';}
function _avLegendaHtml(src,v){
 var c=_avCfg(src,v);if(c.tipo!=='escala')return '';
 return '<div class="av-scale-legend"><b>'+esc(v)+' · notas '+c.escalaMin+'–'+c.escalaMax+'</b><br>'+esc(c.escalaLegenda||'Legenda não cadastrada: configure no protocolo.')+'<br>'+esc(c.escalaModo==='nota'?'Resultado em notas, sem conversão percentual.':'Resultado derivado: índice percentual de McKinney.')+'</div>';
}
/* ===== NÃO DIMINUI: a leitura abaixo da avaliação anterior ===================
   Pedido de quem usa: "dei 30% de severidade e no dia seguinte coloco 29%",
   "morreram 30 insetos hoje e amanhã coloco que tem 25". Não bloqueia: o número
   fica vermelho, a célula diz qual era a leitura anterior e a triagem lista. A
   conta é do AvaliacaoCore (queda/anterior/acumula), a mesma do dossiê.

   O valor anterior SÓ aparece quando há queda. Mostrar a leitura passada antes
   de a pessoa estimar a de hoje ancoraria a estimativa — e estimativa visual
   ancorada na anterior é justamente o que a triagem forense procura. */
function _avRefAtual(){
 var st=_avStudy();if(!st)return null;
 var av=(editingAvId==='__new__')?draftAv:(st.avaliacoes||[]).find(function(a){return a.id===editingAvId;});
 var vd=document.getElementById('vData');
 return {id:(av&&av.id)||null,data:(vd&&vd.value)||(av&&av.data)||''};
}
/* A grade aberta no formato de avaliação que o AvaliacaoCore entende. */
function _avComoAvaliacao(){
 var r=_avRefAtual()||{};
 return {id:r.id,data:r.data,variaveis:_avGrid.variaveis||[],notas:_avGrid.notas||{},varcfg:_avGrid.varcfg||{},tipos:_avGrid.tipos||{}};
}
function _avAcumula(v){
 if(typeof AvaliacaoCore==='undefined'||!AvaliacaoCore.acumula)return false;
 return AvaliacaoCore.acumula(_avStudy(),_avComoAvaliacao(),v);
}
function _avFmtNum(n){ return (Math.round(n*100)/100).toLocaleString('pt-BR'); }
/* Liga/desliga o aviso de queda da coluna. Fica gravado na avaliação, e as
   próximas herdam a escolha (AvaliacaoCore.acumula). */
function avAcumulaCol(v){
 var atual=_avAcumula(v);
 if(!_avGrid.varcfg||typeof _avGrid.varcfg!=='object')_avGrid.varcfg={};
 _avGrid.varcfg[v]=Object.assign({},_avGrid.varcfg[v]||{},{acumula:!atual});
 _avPersistNow();renderAvGrid();
 _avAviso(!atual?v+': avisa quando a leitura ficar menor que na avaliação anterior.':v+': sem aviso de queda — a variável pode diminuir.');
}
/* Pinta de vermelho cada leitura abaixo da anterior e devolve a lista, sem
   repetir a célula que aparece na tabela e na ficha. Campo simples compara o
   que está DIGITADO (aviso na hora); razão, escala e sub-amostra comparam o
   resultado já calculado (ao sair do campo; no modo automático, a cada tecla). */
function _avMarcarQuedas(){
 var w=document.getElementById('avGridWrap'),out={};
 var st=_avStudy();if(!w||!st||typeof AvaliacaoCore==='undefined'||!AvaliacaoCore.queda)return [];
 var ref=_avRefAtual(),av=_avComoAvaliacao(),porKey={};
 _avRowsForStudy(st,false).forEach(function(r){porKey[r.key]=r;});
 function calculado(t,v){ return (_avGrid.notas[t]&&_avGrid.notas[t][v]!=null)?_avGrid.notas[t][v]:''; }
 function confere(el,t,v,agora){
  var row=porKey[t],q=row?AvaliacaoCore.queda(st,ref,av,row,v,agora):null;
  el.classList.toggle('av-queda',!!q);
  if(q){ el.setAttribute('title','Menor que na avaliação de '+(isoToBR(q.data)||q.data)+' ('+_avFmtNum(q.antes)+'). Confira — o valor fica gravado.'); out[t+'|'+v]={row:row,v:v,q:q}; }
  else if(el.hasAttribute('data-queda'))el.removeAttribute('title');
  if(q)el.setAttribute('data-queda','1');else el.removeAttribute('data-queda');
  return q;
 }
 Array.prototype.forEach.call(w.querySelectorAll('.av-cell[data-t][data-v]'),function(inp){
  var t=inp.getAttribute('data-t'),v=inp.getAttribute('data-v'),b=inp.getAttribute('data-b');
  if(b==='N')return;                                   /* N é o tamanho da amostra, não leitura */
  confere(inp,t,v,b?calculado(t,v):inp.value);
 });
 Array.prototype.forEach.call(w.querySelectorAll('.av-der[data-dt][data-dv],.av-subbtn[data-dt][data-dv]'),function(el){
  confere(el,el.getAttribute('data-dt'),el.getAttribute('data-dv'),calculado(el.getAttribute('data-dt'),el.getAttribute('data-dv')));
 });
 /* a ficha da parcela: a linha embaixo dos campos */
 var fq=w.querySelector('[data-ficha-queda]');
 if(fq){
  var fk=fq.getAttribute('data-ficha-queda'),fl=Object.keys(out).filter(function(k){return out[k].row.key===fk;}).map(function(k){return out[k];});
  fq.textContent=fl.length?fl.map(function(x){return x.v+': '+_avFmtNum(x.q.agora)+' — menor que '+_avFmtNum(x.q.antes)+' em '+(isoToBR(x.q.data)||x.q.data);}).join(' · ')+'. Confira; o valor fica gravado.':'';
 }
 /* o modo automático: o campo grande e a linha que explica, embaixo dele */
 var auto=document.getElementById('avAutoInput'),msg=document.getElementById('avAutoQueda');
 if(auto){
  var a=null;try{a=_avAutoState();}catch(e){}
  var qa=a?confere(auto,a.row.key,a.v,a.campo?calculado(a.row.key,a.v):auto.value):null;
  if(msg)msg.textContent=qa?('Menor que na avaliação de '+(isoToBR(qa.data)||qa.data)+' ('+_avFmtNum(qa.antes)+' → '+_avFmtNum(qa.agora)+'). Confira a parcela; o valor fica gravado.'):'';
 }
 return Object.keys(out).map(function(k){return out[k];});
}
/* Triagem local imediata: alertas para revisão, nunca correção automática. */
function avTriagemImediata(inp){
 var box=document.getElementById('avForenseLive');if(!box)return;
 /* Sem variável na grade não há o que triar: "sem alerta" e "em dia" numa
    avaliação vazia diziam que algo tinha sido conferido. */
 var _semVar=!((_avGrid&&_avGrid.variaveis)||[]).length;
 box.style.display=_semVar?'none':'';
 if(_semVar)return;
 var alerts=[],rows=_avRowsForStudy(_avStudy(),false);
 if(inp&&inp.dataset){var v=inp.dataset.v, cfg=v?_avCfg(_avGrid,v):null,n=AvaliacaoCore.numero(inp.value);
  if(cfg&&n!==null){
   if(n<0||(cfg.tipo==='pct'&&_avTetoPct(v)&&n>100)||(cfg.tipo==='escala'&&(n<cfg.escalaMin||n>cfg.escalaMax)))alerts.push(v+': valor fora dos limites declarados; confira antes de confirmar.');
   if((cfg.tipo==='contagem'||cfg.tipo==='escala')&&n%1!==0)alerts.push(v+': confira a nota/contagem fracionada.');
  }
 }
 if(typeof _forenseAchados==='function')_forenseAchados(_avGrid).forEach(function(f){if(f.texto)alerts.push(f.texto);});
 (_avGrid.variaveis||[]).forEach(function(v){
  var xs=rows.filter(function(r){return !AvaliacaoCore.naoAplicavel(_avGrid,r,v);}).map(function(r){return {row:r,n:AvaliacaoCore.numero(_avNota(_avGrid,r,v))};}).filter(function(x){return x.n!==null;});
  if(xs.length<5)return;
  var sorted=xs.map(function(x){return x.n;}).sort(function(a,b){return a-b;}),med=sorted[Math.floor(sorted.length/2)],dev=sorted.map(function(n){return Math.abs(n-med);}).sort(function(a,b){return a-b;}),mad=dev[Math.floor(dev.length/2)];
  /* Dentro do MESMO tratamento, cada parcela contra as outras repetições dele.
     Contra o conjunto todo, a testemunha de um ensaio bom "destoava" em 3 de
     cada 4 grades de insetos; e com a maioria igual (15 zeros e um 90) o MAD
     era zero e nada saía (testes de estatística 26/12, item 35). Sem variação
     entre as outras repetições, vale um piso pelo tipo da nota. */
  var _cfgT=_avCfg(_avGrid,v)||{}, _tp=_cfgT.tipo||((_avGrid.tipos||{})[v])||'pct';
  var porT={}; xs.forEach(function(x){ var t=x.row.tratId||'?'; (porT[t]=porT[t]||[]).push(x); });
  var fora=[];
  Object.keys(porT).forEach(function(t){ var g=porT[t]; if(g.length<3) return;
   g.forEach(function(x,i){
    /* contagem varia em proporção da média: compara na escala do log */
    var tr=_tp==='contagem'?function(n){return Math.log(1+Math.max(0,n));}:function(n){return n;}, xv=tr(x.n);
    var ou=g.filter(function(_,k){return k!==i;}).map(function(y){return tr(y.n);}).sort(function(a,b){return a-b;});
    var h=Math.floor(ou.length/2), m=ou.length%2?ou[h]:(ou[h-1]+ou[h])/2;
    var dv=ou.map(function(n){return Math.abs(n-m);}).sort(function(a,b){return a-b;}), md=dv.length%2?dv[h]:(dv[h-1]+dv[h])/2;
    var piso=_tp==='escala'?1:(_tp==='contagem'?0.6:(_tp==='pct'?10:Math.max(Math.abs(m)*0.1,1e-9)));
    var esc_=Math.max(1.4826*md,piso);
    if(Math.abs(xv-m)>5*esc_) fora.push((x.row.nome||x.row.label||x.row.key)+' '+(typeof _avFmtNum==='function'?_avFmtNum(x.n):x.n));
   });
  });
  if(fora.length)alerts.push(v+': '+fora.join(', ')+(fora.length===1?' destoa':' destoam')+' das outras repetições do mesmo tratamento. Confira.');
 });
 /* As quedas vão primeiro: são o erro mais provável de digitação no campo. */
 var qs=[];try{qs=_avMarcarQuedas();}catch(e){}
 var imed=box.querySelector('[data-tri="imediata"]'),comp=box.querySelector('[data-tri="completa"]');
 if(!imed){box.innerHTML='<div class="av-tri-imed" data-tri="imediata"></div><div class="av-tri-comp" data-tri="completa"></div>';imed=box.querySelector('[data-tri="imediata"]');}
 var qh='';
 if(qs.length){
  /* Uma linha curta; a lista das parcelas só aparece se pedir (com 40 quedas virava um parágrafo vermelho). */
  var ex=qs.map(function(x){return '<li>'+esc(x.v)+' · '+esc(x.row.nome||x.row.label||x.row.key)+': '+_avFmtNum(x.q.agora)+' ('+_avFmtNum(x.q.antes)+' em '+esc(isoToBR(x.q.data)||x.q.data)+')</li>';});
  qh='<div class="av-tri-q">Menor que na avaliação anterior ('+qs.length+') — confira as parcelas marcadas com ↗. O valor fica gravado.'+
     '<details class="av-tri-qd"'+(qs.length<=3?' open':'')+'><summary>'+(qs.length===1?'Ver a parcela':'Ver as '+qs.length+' parcelas')+'</summary><ul>'+ex.join('')+'</ul></details></div>';
 }
 imed.innerHTML=qh+esc(alerts.length?'Triagem imediata: '+alerts.join(' '):'Triagem imediata: sem alerta de dispersão.');
 imed.setAttribute('data-alerta',(alerts.length||qs.length)?'1':'');
 _avTriCor(box);
}
/* Sem alerta, a caixa fica neutra: a cor de aviso é só para o que há a conferir. */
function _avTriCor(box){ box.classList.toggle('av-tri-calma',!box.querySelector('[data-alerta="1"]')); }

/* ===== A TRIAGEM FORENSE COMPLETA, DURANTE O LANÇAMENTO ======================
   Pedido de quem usa: "o motor de triagem forense funcionar também na avaliação
   em tempo real". É o MESMO motor da página do estudo — forense.py no Pyodide, num
   worker, que não trava a tela —, uma triagem por variável com todas as avaliações
   juntas, sobre o que já está lançado. Não há conta nova aqui: a grade só pede o
   cálculo (_bioestatEnsureStudy) e mostra o que volta.

   Roda alguns segundos depois que a pessoa para de digitar. Dado novo muda a
   assinatura: o cálculo velho que esperava na fila é descartado, e o último
   resultado fica à vista, marcado, até o novo chegar — nada pisca a cada tecla.

   LEITURA DUPLA NÃO MOSTRA. A triagem lê a avaliação consolidada, e com dois
   avaliadores isso inclui a leitura do outro: "duplicata na parcela 3A" contaria
   a quem está com a prancheta algo do que o outro anotou. Ali ela aparece depois,
   na página do estudo, com as duas leituras fechadas. */
var _avFcT=null, _avFcUltimo={}, _avFcJobs={sig:null,jobs:[]};
function _avGradeAberta(){
 var ov=document.getElementById('eeOvl');
 return !!(ov&&ov.classList.contains('open')&&editingAvId&&document.getElementById('avGridWrap')&&curV&&curSid);
}
function _avDuplaAberta(){
 var st=_avStudy();if(!st)return false;
 var av=(editingAvId==='__new__')?draftAv:(st.avaliacoes||[]).find(function(a){return a.id===editingAvId;});
 return typeof avDupla==='function'&&avDupla(av);
}
function avForenseCompletaAgendar(atraso){
 clearTimeout(_avFcT);
 _avFcT=setTimeout(function(){
  if(!_avGradeAberta()||_avDuplaAberta())return;
  avForenseCompletaPintar();
 },atraso==null?3500:atraso);
}
/* Uma linha por variável desta avaliação: o veredito do motor e os achados que
   pedem conferência. Inconclusivo por falta de dado não entra na lista — aparece
   como "parcial". */
function _avFcResumo(v,j,rel){
 var ve=rel.veredito||{},flags=ve.flags||0,watches=ve.watches||0;
 var achados=(rel.achados||[]).filter(function(a){return a.severidade&&a.severidade!=='clear'&&a.severidade!=='ok'&&a.severidade!=='na';});
 var rot=flags?(flags+' '+_nP(flags,'sinal forte','sinais fortes')+''):(watches?(watches+' '+_nP(watches,'ponto','pontos')+' de atenção'):(ve.cobertura_suficiente===false?'poucos dados para triar':'sem anomalias'));
 if(ve.cobertura_suficiente===false&&(flags||watches))rot+=' · triagem parcial (poucos dados ainda)';
 var lis=achados.slice(0,4).map(function(a){return esc(a.nome)+(a.leitura?' — '+esc(String(a.leitura).replace(/\.\s*$/,'')):'');}).join('; ');
 return '<b'+((flags||watches)?' data-alerta="1"':'')+'>'+esc(v)+'</b>'+(j.datas>1?' ('+j.datas+' avaliações)':'')+': '+(flags?'<span class="av-tri-q">'+esc(rot)+'</span>':esc(rot))+(lis?' — '+lis+'.':'');
}
function avForenseCompletaPintar(){
 var box=document.getElementById('avForenseLive');if(!box)return;
 var el=box.querySelector('[data-tri="completa"]');if(!el)return;
 if(!_avGradeAberta()){el.innerHTML='';return;}
 if(_avDuplaAberta()){el.innerHTML='<b>Triagem forense completa</b><small>Leitura dupla: ela aparece na página do estudo, depois das duas leituras. Aqui revelaria algo da leitura do outro avaliador.</small>';return;}
 var st=_avStudy();if(!st){el.innerHTML='';return;}
 var key=curV+'|'+curSid,c=_bioAutoCache[key],sig=_bioestatSignature(st),jobs=[];
 /* a lista de trabalhos só muda quando o dado muda: guardada pela assinatura
    (o modo automático repinta a cada "Salvar e próximo") */
 if(_avFcJobs.sig===key+'|'+sig)jobs=_avFcJobs.jobs;
 else{try{jobs=_bioestatJobsForense(curV,st);}catch(e){}_avFcJobs={sig:key+'|'+sig,jobs:jobs};}
 var porVar={};jobs.forEach(function(j){porVar[j.variavel]=j;});
 var aguarda=0,itens=[],pendente=false,falha=false,rodando=!!(c&&c.sig===sig&&c.status==='loading');
 /* tempo real: dado novo sem cálculo é pedido sozinho, então já é "calculando" */
 var _pedir=!!(jobs.length&&(!c||c.sig!==sig||c.status==='empty'));
 if(_pedir) rodando=true;
 (_avGrid.variaveis||[]).forEach(function(v){
  var j=porVar[v];
  if(!j&&typeof _avEhFormula==='function'&&_avEhFormula(_avGrid,v)){itens.push('<li><b>'+esc(v)+'</b>: calculada por fórmula, fica fora da triagem; as colunas que entram na conta são triadas.</li>');return;}
  if(!j){itens.push('<li><b>'+esc(v)+'</b>: começa quando houver ao menos 2 tratamentos com 2 repetições lançados.</li>');return;}
  var r=(c&&c.sig===sig&&c.results)?c.results[j.jobKey]:null,velho=false;
  if(r&&r.ok)_avFcUltimo[key+'|'+v]=r;
  if(!r){pendente=true;r=_avFcUltimo[key+'|'+v]||null;velho=!!r;}
  if(!r){if(!rodando){aguarda++;return;}itens.push('<li><b>'+esc(v)+'</b>: calculando…</li>');return;}
  if(!r.ok){falha=true;itens.push('<li><b data-alerta="1">'+esc(v)+'</b>: não rodou — '+esc(r.erro||'motor indisponível')+'</li>');return;}
  itens.push('<li>'+_avFcResumo(v,j,r)+(velho?' <i>(antes da última nota; recalculando)</i>':'')+'</li>');
 });
 var acao='';
 var alvo=esc(JSON.stringify(curV))+','+esc(JSON.stringify(curSid));
 if(falha||(c&&c.sig===sig&&c.status==='erro')) acao='<button type="button" onclick="_bioestatRepetir('+alvo+')">Tentar novamente</button>';
 else if(_pedir) _bioTempoRealPedir(curV,curSid);
 el.innerHTML='<b>Triagem forense completa</b>'+
  /* Nada pedido ainda: uma linha ("Ainda não executada") no lugar de "aguarda solicitação" repetido por variável. */
  (itens.length?'<ul>'+itens.join('')+'</ul>':' ')+'<small data-fc-status></small>'+
  acao;
 _avTriCor(box);
 avForenseCompletaStatus(pendente);
}
/* Só a linha de status — o motor avisa a cada poucos segundos enquanto sobe e
   calcula, e remontar a lista inteira a cada aviso seria trabalho à toa. */
function avForenseCompletaStatus(pendente){
 var box=document.getElementById('avForenseLive'),s=box&&box.querySelector('[data-fc-status]');if(!s)return;
 var key=curV+'|'+curSid,c=_bioAutoCache[key],t=null;
 try{if(c&&c.status==='loading')t=_bioestatStatusTexto(key);}catch(e){}
 s.textContent=t?(t.txt+(t.sub?' '+t.sub:'')):(c&&c.status==='loading'
  ?'Análise completa em andamento no aparelho…'
  :pendente?'Recalcula sozinha com as notas lançadas.'
  :'Triagem completa em dia. Sinal é indício para conferir, não prova de erro.');
}
