/* AGRACTA — LABORATÓRIO: BANCADA, ARENA E BIOENSAIOS
 *
 * Tirado do app.js na versão 490, sem mudar o corpo de nenhuma função.
 * Aqui mora o que é próprio do ensaio de laboratório: a bancada (os potes,
 * suas rotações e a grade), a arena em que cada pote é uma parcela, a
 * condição inicial das parcelas (D0) e os gráficos da arena, e os bioensaios
 * de bancada (Potter e placa) com o painel de resultados, as curvas e o texto
 * que vai para o laudo.
 * As contas continuam em vendor/arena-core.js e vendor/bioensaio-core.js; aqui
 * é a tela e a ligação com o estudo.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define constantes e funções; não
 * lê o aparelho.
 */

/* ============ BANCADA: OS POTES DO LABORATÓRIO ============
   Relato de uso: "no laboratório eu uso potes, por que croqui? No campo sim, mas
   no lab? Seria legal abrir uma grade com os tratamentos, assim a gente avalia e
   já anota no lugar certo, já que eu faço rotações randomizadas com os potes".

   Croqui é coisa de CAMPO: parcela com metragem, posicionada no mapa, percorrida
   num sentido. No laboratório a unidade experimental é o POTE, a bancada é uma
   grade, e a posição NÃO é fixa: os potes são girados de lugar de tempos em
   tempos, justamente para que a posição na bancada (luz, corrente de ar, borda)
   não vire efeito de tratamento. Pedir "Conferir croqui" ali era cobrar uma
   etapa que não existe.

   O que a bancada guarda, em st.bancada:
     colunas   — largura da grade, como a bandeja/prateleira é de verdade;
     rotacoes  — [{data, ordem:[chave do pote,...]}], uma por rodízio.
   A nota continua presa ao POTE (chave tratamento+repetição), nunca à posição:
   girar os potes muda onde cada um está, não de quem é o dado. Por isso a
   posição de uma avaliação é a da rotação vigente NA DATA DELA — quem abre a
   leitura do dia 20 vê a bancada como ela estava no dia 20. */
var BANCADA_CORES=['#34d178','#d99a2b','#7a5cd6','#2f9bbf','#e5484d','#c05fb0','#8fb339','#e07b39','#4f7fd9','#a1887f','#3fb6a8','#b0a338'];
function studyEhBancada(qid){ try{ return typeof isQuadraLab==='function'&&!!isQuadraLab(qid); }catch(e){ return false; } }
function _bancadaRotacoes(st){
  var b=st&&st.bancada, r=(b&&Array.isArray(b.rotacoes))?b.rotacoes:[];
  return r.filter(function(x){ return x&&Array.isArray(x.ordem); });
}
/* Largura padrão: um tratamento por coluna, que é como a bancada costuma ser
   montada — cada linha uma repetição. Com muitos tratamentos, até 8 colunas,
   senão a grade não cabe na tela do celular. */
function bancadaColunas(st){
  var n=((st&&st.tratamentos)||[]).length*Math.max(1,parseInt(st&&st.numRepeticoes)||1);
  var c=parseInt(((st&&st.bancada)||{}).colunas);
  if(!(c>0)) c=Math.min(Math.max(((st&&st.tratamentos)||[]).length,1),8);
  return Math.max(1,Math.min(c,Math.max(n,1),12));
}
/* A rotação vigente numa data: a última feita ATÉ ela. Sem data, a mais nova.
   Devolve {rot, n} (n começa em 1) ou null, que é a ordem inicial. */
function bancadaRotacaoEm(st,dataISO){
  var rs=_bancadaRotacoes(st), achou=null;
  rs.forEach(function(r,i){ if(!dataISO||!r.data||String(r.data)<=String(dataISO)) achou={rot:r,n:i+1}; });
  return achou;
}
/* Os potes na ordem em que estão na bancada (linha a linha). A rotação guarda
   chaves; pote que sumiu (tratamento apagado) sai, pote novo (repetição
   acrescentada depois) entra no fim — nunca se perde nem se inventa um pote. */
/* 09/12/2026, quando a posição inicial passou a ser a do sorteio. */
var BANCADA_SORTEIO_DESDE=Date.UTC(2026,11,10);
function bancadaPotes(st,dataISO){
  var copia=JSON.parse(JSON.stringify(st||{}));
  /* Estudo randomizado começava com a bancada EM ORDEM (A1–A4 = T1, A5–B2 = T2…):
     cada tratamento numa faixa, e o efeito de posição (luz, borda, corrente de
     ar) confundido com o tratamento. A posição inicial passa a ser a do sorteio.
     Estudo que já tem leitura ou rodízio fica como estava: os potes já foram
     montados na ordem que a tela mostrava. */
  /* "Já montado" é ter leitura ou rodízio de ANTES do sorteio existir no app.
     Olhar só se havia nota fazia o mapa mudar de ordem com a primeira leitura:
     quem montou pelo mapa achava outro pote na posição. */
  var _antes=function(t){ return !(Number(t)>=BANCADA_SORTEIO_DESDE); };
  var _jaMontado=_bancadaRotacoes(st).some(function(r){ return _antes(r&&(r.ts||Date.parse(r.iso||r.em||'')||(r.data?Date.parse(r.data+'T12:00:00Z'):0))); }) ||
    ((st&&st.avaliacoes)||[]).some(function(a){
      if(!a||!a.notas||!Object.keys(a.notas).length) return false;
      var t=0, m=a.notasMeta||{};
      Object.keys(m).forEach(function(k){ Object.keys(m[k]||{}).forEach(function(v){ var x=_celTs(m[k][v]); if(x&&(!t||x<t)) t=x; }); });
      return _antes(t||(a.data?Date.parse(a.data+'T12:00:00Z'):0));
    });
  var rows=_avRowsForStudy(copia,!!(st&&st.randomizado&&!_jaMontado)), porChave={};
  rows.forEach(function(r){ porChave[r.key]=r; });
  var vig=bancadaRotacaoEm(st,dataISO), out=[], usado={};
  if(vig) vig.rot.ordem.forEach(function(k){ if(porChave[k]&&!usado[k]){ usado[k]=1; out.push(porChave[k]); } });
  rows.forEach(function(r){ if(!usado[r.key]){ usado[r.key]=1; out.push(r); } });
  return {potes:out, rotacao:vig, colunas:bancadaColunas(st)};
}
/* Sorteio de verdade (crypto quando há), Fisher–Yates. Com mais de dois potes
   não se aceita devolver a MESMA disposição: seria um rodízio que não rodou. */
function bancadaSortear(chaves,anterior){
  var rnd=function(n){
    try{ if(window.crypto&&crypto.getRandomValues){ var a=new Uint32Array(1); crypto.getRandomValues(a); return a[0]%n; } }catch(e){}
    return Math.floor(Math.random()*n);
  };
  var out=chaves.slice();
  for(var t=0;t<8;t++){
    for(var i=out.length-1;i>0;i--){ var j=rnd(i+1), x=out[i]; out[i]=out[j]; out[j]=x; }
    if(out.length<3||!anterior||out.join('|')!==anterior.join('|')) break;
  }
  return out;
}
function _bancadaEstudo(qid,sid){ var q=data[qid]||{}; return (q.estudos||[]).find(function(x){ return x.id===sid; }); }
function _bancadaPosicao(i,cols){ var lin=Math.floor(i/cols); return (lin<26?String.fromCharCode(65+lin):('L'+(lin+1)))+(i%cols+1); }
/* A grade em si, usada pela tela da bancada e pela avaliação. `estado(row)`
   devolve a classe de progresso ('' quando não há avaliação em jogo). */
function bancadaGradeHtml(st,b,opts){
  opts=opts||{};
  var cols=b.colunas, h='<div class="bancada-scroll"><div class="av-croqui-grid bancada-grid" style="--croqui-cols:'+cols+'">';
  b.potes.forEach(function(r,i){
    var cor=BANCADA_CORES[((r.tratNum||1)-1)%BANCADA_CORES.length], est=opts.estado?opts.estado(r):'planned';
    var pos=_bancadaPosicao(i,cols);
    h+='<button type="button" class="av-croqui-parcela bancada-pote '+est+(opts.selecionado===r.key?' selected':'')+'" style="--pote-cor:'+cor+'"'+
       ' onclick="'+opts.onclick.replace(/\{KEY\}/g,_avCroquiEscJs(r.key))+'"'+
       ' title="'+esc(pos+' · pote '+(r.campo||r.label)+' · '+r.tratId+(r.produto?' · '+r.produto:''))+'">'+
       '<span class="pos">'+esc(pos)+'</span><span class="n">'+esc(r.tratId)+'</span><span class="p">'+esc(_repDisplay(r.rep))+(_tratDoseCurta(st,r.tratId)?' · '+esc(_tratDoseCurta(st,r.tratId)):(r.produto?' · '+esc(r.produto):''))+'</span></button>';
  });
  return h+'</div></div>';
}
/* Numa série de doses do mesmo produto, o que distingue T2 de T6 é a DOSE: o
   nome truncado ("AGX…") era igual em todos os potes. */
function _tratDoseCurta(st,tid){
  var t=((st&&st.tratamentos)||[]).find(function(x){ return x&&x.id===tid; });
  if(!t||t.testemunha||!String(t.dose||'').trim()) return '';
  var dt=function(x){ try{ return doseTextoDe(st,x.dose)||String(x.dose); }catch(e){ return String(x.dose); } };
  var d=dt(t);
  /* A mesma dose em outro produto (Metaldeído 10 kg/ha e Fosfato férrico
     10 kg/ha): só a dose deixava os dois potes iguais. Aí o produto entra. */
  var outro=((st&&st.tratamentos)||[]).some(function(x){ return x&&x!==t&&!x.testemunha&&String(x.dose||'').trim()&&dt(x)===d&&String(x.produto||'').trim()!==String(t.produto||'').trim(); });
  if(!outro||!String(t.produto||'').trim()) return d;
  /* No pote cabem ~14 letras: o nome do produto vem primeiro (é ele que
     separa os dois), na forma curta. */
  return String(t.produto).trim().split(/\s+/)[0]+' '+d;
}
function _bancadaRotuloRotacao(b){
  return b.rotacao?('Rotação '+b.rotacao.n+(b.rotacao.rot.data?' · '+(isoToBR(b.rotacao.rot.data)||b.rotacao.rot.data):'')):'Posição inicial';
}
/* A avaliação que um toque no pote abre: a mais recente até hoje, senão a
   primeira programada — a mesma escolha que o croqui de campo faz. */
function _bancadaAvaliacaoDaVez(st){
  var avs=(st.avaliacoes||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||''))||String(a.hora||'').localeCompare(String(b.hora||'')); });
  var hoje=todayISO(), feitas=avs.filter(function(a){ return a.data&&a.data<=hoje; });
  return feitas[feitas.length-1]||avs[0]||null;
}
var _bancadaVer=null; /* rotação que a tela está mostrando (null = a vigente) */
function openBancada(qid,sid,ver){
  var st=_bancadaEstudo(qid,sid); if(!st) return;
  normalizeStudy(st);
  _bancadaVer=(ver==null?null:ver);
  var rs=_bancadaRotacoes(st), fin=estudoFinalizado(st);
  var dataVer=(_bancadaVer!=null&&rs[_bancadaVer])?rs[_bancadaVer].data:null;
  var b=(_bancadaVer!=null&&rs[_bancadaVer])?(function(){ var x=bancadaPotes({tratamentos:st.tratamentos,numRepeticoes:st.numRepeticoes,bancada:{colunas:bancadaColunas(st),rotacoes:rs.slice(0,_bancadaVer+1)}},null); return x; })():bancadaPotes(st,null);
  var av=_bancadaAvaliacaoDaVez(st), q=_avCroquiEscJs(qid), s=_avCroquiEscJs(sid);
  var ov=document.getElementById('studyParcelasOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='studyParcelasOvl'; ov.className='study-parcelas-ovl'; ov.onclick=function(e){ if(e.target===ov) closeStudyParcelas(); }; document.body.appendChild(ov); }
  var h='<div class="study-parcelas-box bancada-box"><div class="study-parcelas-head"><div><span>Bancada do laboratório</span><b>'+esc(st.codigo||st.nome||st.id)+'</b><small>'+esc(quadraNome(qid))+' · '+b.potes.length+' potes · '+esc(_bancadaRotuloRotacao(b))+'</small></div><button type="button" onclick="closeStudyParcelas()" aria-label="Fechar bancada" title="Fechar">×</button></div>';
  h+='<div class="bancada-bar">';
  if(rs.length){
    h+='<label>Ver<select onchange="openBancada(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',this.value===\'\'?null:+this.value)"><option value="">Atual</option>'+
       rs.map(function(r,i){ return '<option value="'+i+'"'+(_bancadaVer===i?' selected':'')+'>Rotação '+(i+1)+(r.data?' · '+esc(isoToBR(r.data)||r.data):'')+'</option>'; }).join('')+'</select></label>';
  }
  if(!fin) h+='<span class="bancada-cols"><span>Colunas</span><button type="button" aria-label="Menos colunas" onclick="bancadaMudaColunas(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',-1)">−</button><b>'+b.colunas+'</b><button type="button" aria-label="Mais colunas" onclick="bancadaMudaColunas(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',1)">+</button></span>';
  h+='</div>';
  h+=bancadaGradeHtml(st,b,{onclick:"bancadaAbrePote('"+q+"','"+s+"','{KEY}')"});
  h+='<div class="study-parcelas-note">'+(av?'Toque num'+(_ueNome(st,q)==='placa'?'a placa':' pote')+' para lançar a nota na avaliação de <b>'+esc(isoToBR(av.data)||av.data||'')+'</b>. ':'Cadastre uma avaliação para lançar notas tocando nos '+_ueNome(st,q,true)+'. ')+
     'A nota é do pote, não do lugar: girar a bancada não mexe em nenhum dado já lançado.</div>';
  h+='<div class="study-parcelas-actions">'+
     (!fin&&rs.length&&_bancadaVer==null?'<button type="button" class="secondary" onclick="bancadaDesfazRotacao(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Desfazer última</button>':'')+
     (!fin?'<button type="button" onclick="bancadaNovaRotacao(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\')">Nova rotação</button>':'')+
     '<button type="button" class="secondary" onclick="closeStudyParcelas()">Fechar</button></div></div>';
  ov.innerHTML=h; ov.style.display='flex';
}
function _bancadaGravou(qid,sid){
  /* hora própria do arranjo: sem ela, a mescla empatava e a rotação voltava (603) */
  try{ var _sb=_bancadaEstudo(qid,sid); if(_sb&&_sb.bancada) _sb.bancada.ts=_agoraTS(_sb.bancada.ts); }catch(e){}
  try{ save(); }catch(e){}
  try{ if(typeof curV!=='undefined'&&curV===qid&&curSid===sid) openStudyDetail(qid,sid); }catch(e){}
}
function bancadaMudaColunas(qid,sid,d){
  var st=_bancadaEstudo(qid,sid); if(!st) return;
  if(!st.bancada||typeof st.bancada!=='object') st.bancada={};
  st.bancada.colunas=Math.max(1,Math.min(12,bancadaColunas(st)+d));
  _bancadaGravou(qid,sid); openBancada(qid,sid,_bancadaVer);
}
function bancadaNovaRotacao(qid,sid){
  var st=_bancadaEstudo(qid,sid); if(!st||estudoFinalizado(st)) return;
  var atual=bancadaPotes(st,null), chaves=atual.potes.map(function(r){ return r.key; });
  if(chaves.length<2) return;
  if(!confirm('Sortear uma nova posição para os '+chaves.length+' potes?\n\nA posição de agora fica no histórico, e as notas já lançadas não mudam.')) return;
  if(!st.bancada||typeof st.bancada!=='object') st.bancada={};
  if(!Array.isArray(st.bancada.rotacoes)) st.bancada.rotacoes=[];
  st.bancada.rotacoes.push({data:todayISO(), ordem:bancadaSortear(chaves,chaves)});
  _bancadaGravou(qid,sid); openBancada(qid,sid,null);
  try{ _stxToast('Nova rotação sorteada: mude os potes de lugar conforme a grade.'); }catch(e){}
}
function bancadaDesfazRotacao(qid,sid){
  var st=_bancadaEstudo(qid,sid); if(!st||estudoFinalizado(st)) return;
  var rs=(st.bancada&&st.bancada.rotacoes)||[]; if(!rs.length) return;
  if(!confirm('Desfazer a rotação '+rs.length+'? A bancada volta à posição anterior.')) return;
  rs.pop();
  _bancadaGravou(qid,sid); openBancada(qid,sid,null);
}
function bancadaAbrePote(qid,sid,key){
  var st=_bancadaEstudo(qid,sid); if(!st) return;
  var av=_bancadaAvaliacaoDaVez(st);
  if(!av){ try{ _stxToast('Cadastre uma avaliação para lançar notas nos potes.'); }catch(e){} return; }
  closeStudyParcelas();
  pendIr(qid,sid,'avaliacao',av.id,key);
}
/* A grade DENTRO da avaliação: a bancada como estava na data desta leitura,
   com o progresso de cada pote. Tocar leva ao campo de nota daquele pote. */
function bancadaAvaliacaoHtml(st,vars){
  var av=(typeof draftAv!=='undefined'&&draftAv)||((st.avaliacoes||[]).find(function(a){ return a.id===editingAvId; }))||null;
  var b=bancadaPotes(st,av&&av.data||null);
  if(!b.potes.length) return '';
  var n={done:0,partial:0,empty:0};
  var estado=function(r){ var x=_avCroquiStatus(r,vars); n[x]=(n[x]||0)+1; return x; };
  var h='<div class="av-croqui bancada-av"><div class="av-croqui-head"><span class="av-croqui-title">Bancada · '+esc(_bancadaRotuloRotacao(b))+'</span><span class="av-croqui-sub">'+b.potes.length+' '+_ueNome(st,(typeof curV!=='undefined'?curV:''),true)+'</span><button type="button" class="av-croqui-toggle" onclick="toggleAvCroqui()">'+(_avCroquiOpen?'Ocultar':'Mostrar')+'</button></div>';
  if(!_avCroquiOpen) return h+'</div>';
  h+='<div class="av-croqui-body">'+bancadaGradeHtml(st,b,{estado:estado,selecionado:_avCroquiKey,onclick:"avCroquiSelect('{KEY}')"});
  h+='<div class="av-croqui-legend"><span><i class="empty"></i> '+n.empty+' pendente'+(n.empty===1?'':'s')+'</span><span><i class="partial"></i> '+n.partial+' parcia'+(n.partial===1?'l':'is')+'</span><span><i class="done"></i> '+n.done+' concluído'+(n.done===1?'':'s')+'</span></div>'+
     '<div class="av-croqui-hint">'+(_ueNome(st,(typeof curV!=='undefined'?curV:''))==='placa'?'Toque numa placa para ir à nota dela.':'Toque num pote para ir à nota dele.')+'</div></div></div>';
  return h;
}
function closeStudyParcelas(){var o=document.getElementById('studyParcelasOvl');if(o)o.style.display='none';}
function openStudyParcelas(qid,sid){
  if(studyEhBancada(qid)) return openBancada(qid,sid);
  if(window.AgractaParcelas)return window.AgractaParcelas.open(qid,sid);
  var q=data[qid]||{},st=(q.estudos||[]).find(function(x){return x.id===sid;});if(!st)return;
  st=normalizeStudy(st);var rows=_avRowsForStudy(st,true),by={},ord=[];
  rows.forEach(function(r){var n=Number(r.rep)||1;if(!by[n]){by[n]=[];ord.push(n);}by[n].push(r);});
  var ov=document.getElementById('studyParcelasOvl');if(!ov){ov=document.createElement('div');ov.id='studyParcelasOvl';ov.className='study-parcelas-ovl';ov.onclick=function(e){if(e.target===ov)closeStudyParcelas();};document.body.appendChild(ov);}
  var dim=(st.protocolo||{}).tamanhoParcela||'',h='<div class="study-parcelas-box"><div class="study-parcelas-head"><div><span>Planejamento de campo</span><b>'+esc(st.codigo||st.nome||st.id)+'</b><small>'+esc(quadraNome(qid))+' · '+rows.length+' parcelas'+(dim?' · '+esc(_parcelaDimTexto(dim)):'')+'</small></div><button type="button" onclick="closeStudyParcelas()" aria-label="Fechar croqui" title="Fechar">×</button></div>';
  h+='<div class="study-parcelas-note">Croqui operacional por bloco. A sequência segue '+(st.randomizado?'a ordem randomizada salva':'a ordem dos tratamentos; ative a randomização se este não for o plano de campo')+'.</div><div class="study-parcelas-grid">';
  ord.forEach(function(rep){var set=by[rep],cols=Math.min(Math.max(set.length,1),6);h+='<section><h4>Bloco / repetição '+esc(_repDisplay(rep))+'</h4><div class="av-croqui-grid" style="--croqui-cols:'+cols+'">';set.forEach(function(r){h+='<div class="av-croqui-parcela planned" title="'+esc((r.produto||'')+' · '+(r.campo||r.label||r.key))+'"><span class="n">'+esc(r.campo||r.label||r.key)+'</span><span class="p">'+esc(r.tratId)+(r.produto?' · '+esc(r.produto):'')+'</span></div>';});h+='</div></section>';});
  h+='</div><div class="study-parcelas-actions">'+(!estudoFinalizado(st)?'<button type="button" onclick="closeStudyParcelas();openRandomizacaoModal(\''+_avCroquiEscJs(qid)+'\',\''+_avCroquiEscJs(sid)+'\')">Conferir randomização</button>':'')+'<button type="button" class="secondary" onclick="closeStudyParcelas()">Fechar</button></div></div>';
  ov.innerHTML=h;ov.style.display='flex';
}

/* ===================== ARENA — pote = parcela (vendor/arena-core.js) ==============
   Bioensaio de bancada com planta e organismo no pote. A unidade experimental
   é declarada uma vez no estudo; a dose oficial fica em kg/ha e ArenaCore diz o
   que a mão põe em cada pote. Aqui só a tela e a gravação. */
function _arenaNum(v){ var n=parseFloat(String(v==null?'':v).replace(',','.')); return isFinite(n)?n:null; }
function _arenaBR(x,c){ if(x==null||!isFinite(x)) return '—'; return Number(x).toLocaleString('pt-BR',{maximumFractionDigits:(c==null?2:c)}); }
function arenaDoEstudo(study){ return (study&&study.arena&&typeof study.arena==='object')?study.arena:{}; }
function arenaEditorHtml(s){
  var a=arenaDoEstudo(s), circ=(a.forma==='circular'), v=function(x){ return esc(x==null?'':String(x)); };
  /* Pellet, distribuição dos grânulos e ponto de infestação são da arena de
     moluscicida (grânulos à mão). Num Potter de lagarta eram ruído (uso 2, #53):
     ficam no DOM, escondidos, para não perder o que já foi preenchido. */
  var gran=(s&&s.metodoAplicacao==='granulado'), esc_=gran?'':' style="display:none"';
  var h='<div class="se-section-title">Unidade experimental (arena)</div>';
  h+='<div class="e-hint" style="margin:2px 0 8px">Pote, bandeja ou placa com planta e organismo — cada um é uma parcela. Preencha o que se aplica; em branco não entra em conta nenhuma.</div>';
  h+='<div class="se-row">';
  h+='<div class="se-field"><label>Forma</label><select id="seArForma" onchange="_seArenaDica()"><option value="retangular"'+(circ?'':' selected')+'>Retangular</option><option value="circular"'+(circ?' selected':'')+'>Circular</option></select></div>';
  h+='<div class="se-field"><label>Comprimento (cm)</label><input type="text" inputmode="decimal" id="seArComp" value="'+v(a.comprimentoCm)+'" placeholder="37" oninput="_seArenaDica()"></div>';
  h+='<div class="se-field"><label>Largura (cm)</label><input type="text" inputmode="decimal" id="seArLarg" value="'+v(a.larguraCm)+'" placeholder="22" oninput="_seArenaDica()"></div>';
  h+='<div class="se-field"><label>Diâmetro (cm)</label><input type="text" inputmode="decimal" id="seArDiam" value="'+v(a.diametroCm)+'" placeholder="só circular" oninput="_seArenaDica()"></div>';
  h+='</div><div class="se-row">';
  h+='<div class="se-field"><label>Organismos por unidade</label><input type="text" inputmode="decimal" id="seArOrg" value="'+v(a.organismosPorUnidade)+'" placeholder="1" oninput="_seArenaDica()"></div>';
  h+='<div class="se-field"><label>Organismo</label><input type="text" id="seArOrgNome" value="'+v(a.organismo)+'" placeholder="'+(gran?'lesma':'lagarta 2º ínstar')+'"></div>';
  h+='<div class="se-field"'+esc_+'><label>Peso médio do pellet (mg) <span style="opacity:.6">grânulos</span></label><input type="text" inputmode="decimal" id="seArPellet" value="'+v(a.pesoPelletMg)+'" placeholder="pese 100 e divida" oninput="_seArenaDica()"></div>';
  h+='</div>';
  h+='<div class="se-field"><label>Substrato</label><input type="text" id="seArSubstrato" value="'+v(a.substrato)+'" placeholder="'+(gran?'solo de campo peneirado e homogeneizado; volume de água inicial padronizado':'disco de folha sobre ágar; dieta artificial')+'"></div>';
  h+='<div class="se-field"'+esc_+'><label>Distribuição dos grânulos</label><input type="text" id="seArPosicoes" value="'+v(a.posicoes)+'" placeholder="posições predeterminadas P1–P7"></div>';
  h+='<div class="se-field"'+esc_+'><label>Ponto de infestação</label><input type="text" id="seArInfest" value="'+v(a.pontoInfestacao)+'" placeholder="X central padronizado"></div>';
  h+='<div class="e-hint" id="seArDica" style="margin:-2px 0 8px">'+_arenaDicaTexto(a)+'</div>';
  return h;
}
function _arenaDicaTexto(a){
  if(!window.ArenaCore) return '';
  var ar=ArenaCore.area(a), d=ArenaCore.densidade(a), t=[];
  if(ar.m2!=null) t.push('Área: <b>'+_arenaBR(ar.m2,4)+' m²</b>'); else t.push('Área: '+esc(ar.motivo));
  if(d.porM2!=null) t.push('densidade: <b>'+_arenaBR(d.porM2,1)+' '+esc(a.organismo||'organismos')+'/m²</b>');
  if(ar.m2!=null) t.push('1 kg/ha = <b>'+_arenaBR(ar.m2*100,2)+' mg</b> por unidade');
  return t.join(' · ');
}
function _arenaLerCampos(get){
  function tx(id){ var e=get(id); return e?String(e.value||'').trim():''; }
  function nm(id){ var x=_arenaNum(tx(id)); return (x!=null&&x>=0)?x:null; }
  var o={forma:tx('seArForma')==='circular'?'circular':'retangular',
    comprimentoCm:nm('seArComp'), larguraCm:nm('seArLarg'), diametroCm:nm('seArDiam'),
    organismosPorUnidade:nm('seArOrg'), organismo:tx('seArOrgNome'), pesoPelletMg:nm('seArPellet'),
    substrato:tx('seArSubstrato'), posicoes:tx('seArPosicoes'), pontoInfestacao:tx('seArInfest')};
  Object.keys(o).forEach(function(k){ if(o[k]===''||o[k]==null) delete o[k]; });
  return o;
}
function _seArenaDica(){
  var d=document.getElementById('seArDica'); if(!d) return;
  d.innerHTML=_arenaDicaTexto(_arenaLerCampos(function(id){ return document.getElementById(id); }));
}
function arenaLerEditor(el){ return _arenaLerCampos(el); }
function arenaResumoTexto(study){
  var a=arenaDoEstudo(study), t=[];
  if(!Object.keys(a).length || !window.ArenaCore) return '';
  if(a.forma==='circular'&&a.diametroCm) t.push('Ø '+_arenaBR(a.diametroCm,1)+' cm');
  else if(a.comprimentoCm&&a.larguraCm) t.push(_arenaBR(a.comprimentoCm,1)+' × '+_arenaBR(a.larguraCm,1)+' cm');
  var ar=ArenaCore.area(a); if(ar.m2!=null) t.push(_arenaBR(ar.m2,4)+' m²');
  if(a.organismosPorUnidade!=null){
    var d=ArenaCore.densidade(a);
    t.push(_arenaBR(a.organismosPorUnidade,0)+' '+(a.organismo||'organismo')+'/unidade'+(d.porM2!=null?(' ≈ '+_arenaBR(d.porM2,1)+'/m²'):''));
  }
  if(a.pesoPelletMg) t.push('pellet '+_arenaBR(a.pesoPelletMg,2)+' mg');
  if(a.substrato) t.push(a.substrato);
  if(a.posicoes) t.push(a.posicoes);
  if(a.pontoInfestacao) t.push('infestação: '+a.pontoInfestacao);
  return t.join(' · ');
}
/* Primeiro número da dose ("7", "7 kg/ha", "7 + 0,2%" → 7). "1.500 g/ha" é mil e
   quinhentos, como na calculadora de campo: o pote recebia mil vezes menos. */
function _arenaDoseValor(raw){
  var p=String(raw==null?'':raw).split(/\s\+\s/)[0], m=p.match(/-?\d+(?:\.\d{3})+(?!\d)(?:,\d+)?|-?\d+(?:[.,]\d+)?/);
  return m?_arenaNum(_numMilhar(m[0])):null;
}
function arenaDoseTabela(study, qid){
  if(!window.ArenaCore||!study) return null;
  var a=arenaDoEstudo(study);
  var linhas=(study.tratamentos||[]).map(function(t){
    var un=(typeof doseUnidadeDe==='function')?doseUnidadeDe(study,t.dose):'';
    var r=ArenaCore.doseNaArena(_arenaDoseValor(t.dose), un, a);
    return {id:t.id, produto:t.produto||'', dose:t.dose||'', unidade:un, testemunha:!!t.testemunha,
      mg:r.mg, pellets:r.pellets, pelletsArred:r.pelletsArred, doseEfetiva:r.doseEfetiva,
      desvioPct:r.desvioPct, motivo:r.motivo, avisos:r.avisos};
  });
  return {em:new Date().toISOString(), motor:'ArenaCore', motorVersao:ArenaCore.VERSAO,
    area:ArenaCore.area(a).m2, pesoPelletMg:a.pesoPelletMg==null?null:a.pesoPelletMg, linhas:linhas};
}
/* Tabela do que vai em cada pote. Na aplicação, é o que a mão precisa ver. */
function arenaDoseHtml(study, qid, onde){
  var tb=arenaDoseTabela(study, qid); if(!tb) return '';
  var h='<div class="se-section-title">'+(onde==='aplicacao'?'O que vai em cada pote':'Dose no pote')+'</div>';
  if(tb.area==null) return h+'<div class="calc-warn">⚠ Declare as medidas da arena no cadastro do estudo (etapa de preparo). Sem área, a dose por hectare não vira quantidade no pote.</div>';
  var semPeso=tb.pesoPelletMg==null;
  if(typeof _avCss==='function') _avCss();
  h+='<div class="av-scroll"><table class="av-table"><thead><tr><th>Trat.</th><th>Dose</th><th>mg / pote</th><th>Pellets</th><th>Dose efetiva</th></tr></thead><tbody>';
  tb.linhas.forEach(function(l){
    var nome=_arenaTratCelula(l.id,l.produto,!!l.testemunha);
    if(l.mg==null){
      h+='<tr>'+nome+'<td>'+esc(l.dose||'—')+'</td><td colspan="3" style="opacity:.75">'+esc((l.testemunha&&!l.dose)?'sem aplicação':(l.motivo||'—'))+'</td></tr>';
      return;
    }
    h+='<tr>'+nome+'<td>'+esc(l.dose)+(l.unidade&&!/[a-zA-Z]/.test(l.dose)?' '+esc(l.unidade):'')+'</td>'+
       '<td>'+_arenaBR(l.mg,2)+'</td>'+
       '<td>'+(l.pelletsArred==null?'—':('<b>'+l.pelletsArred+'</b> <small style="opacity:.7">('+_arenaBR(l.pellets,2)+')</small>'))+'</td>'+
       '<td>'+(l.doseEfetiva==null?'—':(_arenaBR(l.doseEfetiva,2)+' '+esc(l.unidade)+(l.desvioPct!=null&&Math.abs(l.desvioPct)>=0.5?' <small style="opacity:.7">('+(l.desvioPct>0?'+':'')+_arenaBR(l.desvioPct,0)+'%)</small>':'')))+'</td></tr>';
  });
  h+='</tbody></table></div>';
  var av=[], desv=[];
  tb.linhas.forEach(function(l){ (l.avisos||[]).forEach(function(x){ if(/desviam a dose/.test(x)) desv.push(l.id); else av.push(l.id+': '+x); }); });
  if(desv.length) av.unshift(desv.join(', ')+': pellets inteiros desviam a dose em mais de 10% (ver a coluna "Dose efetiva")');
  if(semPeso) h+='<div class="calc-warn">⚠ Falta o peso médio do pellet (cadastro do estudo). A massa por pote já está certa; o nº de pellets depende dele — pese 100 pellets e divida por 100.</div>';
  if(av.length) h+='<div class="calc-warn">⚠ '+esc(av.join(' · '))+'</div>';
  h+='<div class="e-hint" style="margin:4px 0 0">Área '+_arenaBR(tb.area,4)+' m²'+(semPeso?'':' · pellet '+_arenaBR(tb.pesoPelletMg,2)+' mg')+
     '. O número entre parênteses é o exato; o pote recebe o inteiro, e a dose efetiva mostra o efeito do arredondamento.'+
     (onde==='aplicacao'?' Ao salvar, esta tabela fica gravada na aplicação.':'')+'</div>';
  return h;
}
/* As variáveis do ensaio de arena de uma vez, com tipo, N e sentido certos. */
function avConjuntoArena(){
  var itens=(CATALOGO_AVAL['Moluscicida em arena']||[]);
  if(!_avGrid.varcfg) _avGrid.varcfg={};
  itens.forEach(function(it){
    if(_avGrid.variaveis.indexOf(it.nome)<0){ _avGrid.variaveis.push(it.nome); (_avGrid._varsAdd=_avGrid._varsAdd||{})[it.nome]=_agoraTS(); }
    _avGrid.tipos[it.nome]=it.tipo;
    var cfg={};
    if(it.tipo==='razao'&&it.N>0) cfg.N=it.N;
    if(it.tipo==='escala'){ cfg.escalaMax=it.escalaMax||4; if(it.escalaMin) cfg.escalaMin=it.escalaMin; if(it.escalaNome) cfg.escalaNome=it.escalaNome; }
    if(it.sentido==='maior') cfg.sentido='maior';
    _avGrid.varcfg[it.nome]=cfg;
  });
  renderAvGrid();
}

/* ===================== CONDIÇÃO INICIAL DAS PARCELAS (D0) =====================
   Peso e tamanho do organismo, estádio e nº de folhas da planta: são da PARCELA,
   medidos uma vez antes do tratamento — não uma leitura diária. Ficam em
   study.condicaoInicial = {variaveis:[nome], valores:{parcela:{var:valor}},
   meta:{parcela:{var:{em,por}}}}. Medida se faz: nada vem pré-preenchido. */
var CONDICAO_INICIAL_ARENA=['Peso da lesma (g)','Comprimento da lesma (mm)','Estádio da soja','Nº de folhas da soja'];
function condicaoInicialHtml(qid,sid,study){
  var ci=study.condicaoInicial||{}, vars=ci.variaveis||[], fin=estudoFinalizado(study);
  var arena=(study.tipoEstudo==='Moluscicida em arena');
  if(!vars.length && !arena && !(study.arena&&Object.keys(study.arena).length)) return '';
  var h='<div class="sd-section" id="study-condicao-inicial"><div class="sd-section-title">Condição inicial '+(_ueNome(study,qid)==='parcela'?'das parcelas':_ueNome(study,qid)==='placa'?'das placas':'dos potes')+' (D0)</div>';
  if(!vars.length){
    h+='<div class="e-hint" style="margin:2px 0 8px">Medidas antes do tratamento, para conferir se os tratamentos começaram iguais.</div>';
    if(!fin){
      if(arena) h+='<button class="btn-sm" onclick="condicaoInicialDefinir(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',1)">Usar: '+esc(CONDICAO_INICIAL_ARENA.join(', '))+'</button> ';
      h+='<button class="btn-sm" onclick="condicaoInicialDefinir(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',0)">Escolher variáveis</button>';
    }
    return h+'</div>';
  }
  var rows=_avRowsForStudy(study,true), val=ci.valores||{};
  var cheias=0; rows.forEach(function(r){ vars.forEach(function(v){ var x=(val[r.key]||{})[v]; if(x!==''&&x!=null) cheias++; }); });
  /* resumo por tratamento e desbalanço */
  var res=window.ArenaCore?ArenaCore.condicaoInicial(val,rows,vars):null;
  if(res){
    var numericas=vars.filter(function(v){ return res.geral[v]&&res.geral[v].n>0; });
    if(numericas.length){
      h+='<div class="av-scroll"><table class="av-table"><thead><tr><th>Trat.</th>'+numericas.map(function(v){ return '<th>'+esc(v)+'</th>'; }).join('')+'</tr></thead><tbody>';
      (study.tratamentos||[]).forEach(function(t){
        var pt=res.porTratamento[t.id]||{};
        h+='<tr><td>'+esc(t.id)+'</td>'+numericas.map(function(v){ var c=pt[v];
          return '<td>'+(c?(_arenaBR(c.media,2)+(c.dp!=null?' <small style="opacity:.7">± '+_arenaBR(c.dp,2)+'</small>':'')+(c.n<rows.length/((study.tratamentos||[]).length||1)?' <small style="opacity:.7">(n='+c.n+')</small>':'')):'—')+'</td>'; }).join('')+'</tr>';
      });
      h+='</tbody></table></div>';
    }
    if(res.avisos.length) h+='<div class="calc-warn">⚠ Os tratamentos não começaram iguais: '+esc(res.avisos.join(' · '))+'. Não impede o ensaio — fica registrado para a análise.</div>';
  }
  h+='<details'+(cheias<rows.length*vars.length?' open':'')+' style="margin-top:6px"><summary style="cursor:pointer;font-size:12px">Lançar por parcela · '+cheias+' de '+(rows.length*vars.length)+' medidas</summary>';
  h+='<div class="av-scroll"><table class="av-table"><thead><tr><th>Parcela</th>'+vars.map(function(v){ return '<th>'+esc(v)+'</th>'; }).join('')+'</tr></thead><tbody>';
  rows.forEach(function(r){
    h+='<tr><td>'+(r.parcela?('<b>'+esc(String(r.parcela))+'</b> · '):'')+esc(r.label||r.key)+'</td>'+vars.map(function(v){
      var x=(val[r.key]||{})[v];
      return '<td><input class="calc-inp" style="min-width:64px" '+(fin?'disabled ':'')+'value="'+esc(x==null?'':String(x))+'" '+
        'onchange="condicaoInicialSet(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',\''+_jsArg(r.key)+'\','+esc(JSON.stringify(v)).replace(/"/g,'&quot;')+',this.value)"></td>';
    }).join('')+'</tr>';
  });
  h+='</tbody></table></div>';
  if(!fin) h+='<button class="btn-sm" style="margin-top:6px" onclick="condicaoInicialDefinir(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',0)">Mudar variáveis</button>';
  h+='</details></div>';
  return h;
}
function condicaoInicialDefinir(qid,sid,padraoArena,_txtPronto){
  var st=_estudoDe(qid,sid); if(!st) return;
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  var ci=st.condicaoInicial||{variaveis:[],valores:{},meta:{}};
  var lista;
  if(padraoArena) lista=CONDICAO_INICIAL_ARENA.slice();
  else{
    /* O exemplo era sempre de lesma e soja, mesmo num bioensaio de lagarta. */
    var _exCI=(st.tipoEstudo==='Moluscicida em arena')?'Peso da lesma (g), Comprimento da lesma (mm), Estádio da soja, Nº de folhas da soja'
      :(isQuadraLab(qid)?'Peso da larva (mg), Ínstar, Idade da criação (dias)':'Estande (plantas/m), Altura de plantas (cm), Estádio (BBCH)');
    /* Campo do app, não prompt() do navegador (validação 23/12). */
    if(_txtPronto==null){
      _formulario({titulo:'Variáveis da condição inicial', sub:'Separadas por vírgula. Tirar uma da lista não apaga o que já foi medido nela.', ok:'Salvar',
        campos:[{id:'t', rotulo:'Variáveis', tipo:'textarea', valor:(ci.variaveis||[]).join(', '), dica:'Ex.: '+_exCI}]},
        function(v){ setTimeout(function(){ condicaoInicialDefinir(qid,sid,0,v.t); },0); return ''; });
      return;
    }
    var txt=_txtPronto;
    lista=String(txt).split(',').map(function(x){ return x.trim(); }).filter(Boolean);
  }
  var antes=(ci.variaveis||[]).join(', ');
  ci.variaveis=lista.filter(function(v,i){ return lista.indexOf(v)===i; });
  if(!ci.valores) ci.valores={}; if(!ci.meta) ci.meta={};
  st.condicaoInicial=ci;
  logStudyAuditInObject(st,'Condição inicial — variáveis',(antes||'—')+' → '+(ci.variaveis.join(', ')||'—'));
  st._ts=_agoraTS(st._ts); save();
  openStudyDetail(qid,sid);
  setTimeout(function(){ var el=document.getElementById('study-condicao-inicial'); if(el&&el.scrollIntoView) el.scrollIntoView({block:'start'}); },60);
}
function condicaoInicialSet(qid,sid,key,v,valor){
  var st=_estudoDe(qid,sid); if(!st) return;
  if(_bloqueadoPorFinalizacao(qid,sid)) return;
  var ci=st.condicaoInicial||(st.condicaoInicial={variaveis:[v],valores:{},meta:{}});
  if(!ci.valores) ci.valores={}; if(!ci.meta) ci.meta={};
  valor=String(valor==null?'':valor).trim();
  var antes=(ci.valores[key]||{})[v];
  if((antes==null?'':String(antes))===valor) return;
  (ci.valores[key]=ci.valores[key]||{})[v]=valor;
  (ci.meta[key]=ci.meta[key]||{})[v]={em:new Date().toISOString(),por:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''};
  /* Corrigir uma medida já lançada fica na trilha; o primeiro lançamento não
     polui a trilha com 48 linhas. */
  if(antes!=null && antes!=='') logStudyAuditInObject(st,'Condição inicial corrigida',key+' · '+v+': '+antes+' → '+(valor||'(vazio)'));
  st._ts=_agoraTS(st._ts); save();
}

/* ===================== GRÁFICOS DA ARENA ==========================================
   Três perguntas do ensaio, uma curva cada, todas em 0–100% e em dias:
   a planta foi protegida (dano)? o organismo morreu (sobrevivência)? a isca foi
   comida (pellets atacados)? E no fim, a tabela por tratamento contra a
   testemunha INFESTADA. As contas são de vendor/arena-core.js. */
function arenaPontos(study){
  var avs=(study.avaliacoes||[]).filter(function(a){ return a&&a.data&&(a.variaveis||[]).length; })
    .sort(function(a,b){ return String(a.data).localeCompare(String(b.data))||String(a.hora||'').localeCompare(String(b.hora||'')); });
  if(!avs.length) return [];
  var t0=study.avalInicio||avs[0].data, d0=new Date(t0+'T00:00:00');
  return avs.map(function(a){
    var daa=Math.max(0,Math.round((new Date(a.data+'T00:00:00')-d0)/864e5));
    var m=avMomento(a,daa);
    return {dia:m.dias, rotulo:m.explicito?m.rotulo:('D'+daa), medias:_avMeans(study,a)};
  });
}
function _arenaCor(i){ var p=['#1f8a52','#2f85c9','#d69431','#9b59b6','#e0566b','#16a085','#c0392b','#f39c12','#27ae60','#8e44ad','#d35400','#7f8c8d']; return p[i%p.length]; }
/* A primeira coluna das tabelas da arena. O nome do produto ia na mesma linha
   do id e passava por cima das colunas ao lado; agora vai embaixo, dentro da
   coluna, quebrando linha quando é longo. */
function _arenaTratCelula(id, produto, testemunha){
  return '<td class="av-tname av-trat"><b>'+esc(id)+'</b>'+
    (produto?'<small>'+esc(produto)+'</small>':'')+
    (testemunha?'<small class="av-trat-tag">testemunha</small>':'')+'</td>';
}
function _arenaLinhaSvg(serie, trats, test, rotuloY){
  var W=520,Hh=210,pl=34,pr=12,pt=10,pb=26, dias=[];
  trats.forEach(function(t){ (serie[t.id]||[]).forEach(function(p){ dias.push(p.dia); }); });
  if(!dias.length) return '';
  var d0=Math.min.apply(null,dias), d1=Math.max.apply(null,dias); if(d1<=d0) d1=d0+1;
  function X(d){ return pl+(W-pl-pr)*(d-d0)/(d1-d0); } function Y(y){ return pt+(Hh-pt-pb)*(1-Math.max(0,Math.min(100,y))/100); }
  var h='<svg width="100%" viewBox="0 0 '+W+' '+Hh+'" role="img" aria-label="'+esc(rotuloY)+' por tratamento ao longo dos dias" style="background:var(--gp-s1,#fff);border:1px solid var(--gp-line,#e2e8e3);border-radius:8px;margin-top:2px">';
  [0,25,50,75,100].forEach(function(g){ var y=Y(g);
    h+='<line x1="'+pl+'" y1="'+y.toFixed(1)+'" x2="'+(W-pr)+'" y2="'+y.toFixed(1)+'" stroke="'+(g===0?'#c9d4cc':'#eef2ee')+'" stroke-width="1"/>';
    h+='<text x="'+(pl-4)+'" y="'+(y+3).toFixed(1)+'" font-size="9" text-anchor="end" fill="#8a948e">'+g+'%</text>'; });
  var passo=Math.max(1,Math.ceil((d1-d0)/10));
  for(var d=Math.ceil(d0);d<=d1;d+=passo) h+='<text x="'+X(d).toFixed(1)+'" y="'+(Hh-9)+'" font-size="9" text-anchor="middle" fill="#8a948e">D'+_fmtMom(d)+'</text>';
  var leg='';
  trats.forEach(function(t,ti){
    var xs=serie[t.id]||[]; if(!xs.length) return;
    /* a testemunha é a linha escura tracejada; nenhum tratamento pode ter a cor dela */
    var col=(t.id===test)?'#222':_arenaCor(ti);
    var dd=xs.map(function(p,k){ return (k?'L':'M')+X(p.dia).toFixed(1)+' '+Y(p.y).toFixed(1); }).join(' ');
    h+='<path d="'+dd+'" fill="none" stroke="'+col+'" stroke-width="2" stroke-linejoin="round"'+(t.id===test?' stroke-dasharray="5 3"':'')+'/>';
    xs.forEach(function(p){
      h+='<circle cx="'+X(p.dia).toFixed(1)+'" cy="'+Y(p.y).toFixed(1)+'" r="3.2" fill="'+col+'" stroke="#fff" stroke-width="1.5">'+
         '<title>'+esc(t.id+(t.produto?' · '+t.produto:'')+' — '+(p.rotulo||('D'+_fmtMom(p.dia)))+': '+_arenaBR(p.y,1)+'%')+'</title></circle>';
    });
    leg+='<span style="display:inline-flex;align-items:center;gap:4px;margin:0 8px 2px 0;font-size:10px;color:var(--gp-text,#26312b)"><span'+(t.id===test?' class="ag-chart-test"':'')+' style="width:12px;height:3px;background:'+col+';display:inline-block;border-radius:2px"></span>'+esc(t.id)+(t.id===test?' (testemunha)':'')+'</span>';
  });
  return h+'</svg><div style="margin:4px 0 2px;line-height:1.8">'+leg+'</div>';
}
function arenaGraficosHtml(study, qid){
  if(!window.ArenaCore) return '';
  if(study.tipoEstudo!=='Moluscicida em arena' && studyMetodo(study,qid)!=='granulado') return '';
  var pts=arenaPontos(study); if(!pts.length) return '';
  var trats=study.tratamentos||[], test=(typeof studyTestemunha==='function')?studyTestemunha(study):'';
  var cv=ArenaCore.curvas(pts,trats), H='';
  if(cv.dano) H+='<div class="res-title">Dano na planta × dias <small style="opacity:.7">('+esc(cv.dano.variavel)+')</small></div>'+_arenaLinhaSvg(cv.dano.series,trats,test,'Dano');
  if(cv.sobrevivencia) H+='<div class="res-title">Sobrevivência do organismo × dias <small style="opacity:.7">(100 − '+esc(cv.sobrevivencia.variavel)+')</small></div>'+_arenaLinhaSvg(cv.sobrevivencia.series,trats,test,'Sobrevivência');
  if(cv.consumo) H+='<div class="res-title">Pellets atacados × dias <small style="opacity:.7">(mordidos + desintegrados, sobre o total contado)</small></div>'+_arenaLinhaSvg(cv.consumo.series,trats,test,'Pellets atacados');
  if(!H) return '<div class="sd-section"><div class="sd-section-title">Gráficos da arena</div><div class="e-hint">As curvas aparecem quando houver avaliação com <b>Consumo foliar (%)</b>, <b>Lesma morta</b> ou as contagens de <b>pellets</b> — use "+ variáveis do ensaio de arena" na avaliação.</div></div>';
  var R=ArenaCore.resumo(cv,trats,test||null), tn={};
  trats.forEach(function(t){ tn[t.id]=t; });
  var ult=pts[pts.length-1];
  if(typeof _avCss==='function') _avCss();
  var tb='<div class="res-title">Resultado no fim do ensaio <small style="opacity:.7">('+esc(ult.rotulo)+')</small></div>';
  tb+='<div class="av-scroll"><table class="av-table"><thead><tr><th>Trat.</th><th>Dano final</th><th>AACPD</th><th>Proteção</th><th>Mortalidade</th><th>Abbott</th><th>≤50% vivos</th><th>Pellets atacados</th></tr></thead><tbody>';
  function pc(x){ return x==null?'—':_arenaBR(x,1)+'%'; }
  R.linhas.forEach(function(l){
    var t=tn[l.id]||{};
    tb+='<tr'+(l.testemunha?' style="font-weight:700"':'')+'>'+_arenaTratCelula(l.id,t.produto,l.testemunha)+
        '<td>'+pc(l.danoFinal)+'</td><td>'+(l.aacpd==null?'—':_arenaBR(l.aacpd,1))+'</td><td>'+pc(l.protecao)+'</td>'+
        '<td>'+pc(l.mortalidadeFinal)+'</td><td>'+pc(l.abbott)+'</td><td>'+(l.dia50==null?'—':'D'+_fmtMom(l.dia50))+'</td><td>'+pc(l.pelletsAtacados)+'</td></tr>';
  });
  tb+='</tbody></table></div>';
  tb+='<div class="e-hint" style="margin:4px 0 0">'+(R.semTestemunha
      ?'⚠ Nenhum tratamento marcado como testemunha: proteção e Abbott ficam em branco. Marque a <b>testemunha infestada</b> (com organismo, sem produto) no cadastro.'
      :'Base da proteção e do Abbott: <b>'+esc(test)+'</b>, a primeira testemunha marcada — deve ser a <b>infestada</b>. A testemunha sem organismo não se marca como testemunha.')+
     ' Proteção = redução da AACPD de dano frente à testemunha. "≤50% vivos" é o primeiro dia em que a média de sobreviventes chegou à metade — leitura, não interpolação.</div>';
  return '<div class="sd-section" id="study-arena-graficos"><div class="sd-section-title">Gráficos da arena</div>'+H+tb+'</div>';
}

/* ===================== BIOENSAIOS DE BANCADA (vendor/bioensaio-core.js) ==============
   Torre de Potter (Entomologia) e crescimento micelial em placa (Fitopatologia).
   O método NÃO é mais uma pergunta: sai do tipo do estudo numa quadra de
   laboratório. O protocolo é escrito UMA vez, aqui; a primeira avaliação nasce
   com as variáveis certas e o N de cada arena; o resumo — mortalidade, Abbott,
   validade da testemunha, IOBC, inibição do crescimento, IVCM, fim pela borda,
   CL50/CE50 — sai sozinho, com a referência de cada conta ao lado.
   ===================================================================================== */
function bioensaioMetodo(study, qid){
  if(!window.BioensaioCore||!study) return '';
  var lab=false, met=null;
  try{ lab=(typeof isQuadraLab==='function')&&!!isQuadraLab(qid); }catch(e){}
  try{ met=lab?studyMetodo(study,qid):null; }catch(e){}
  var m=BioensaioCore.metodoDoEstudo(study, lab, met);
  /* Torre de Potter é bioensaio de inseto (mortos/N). Na Fitopatologia a folha
     destacada e o fungo in vivo medem doença (severidade, lesões): herdar o
     protocolo de mortalidade pedia "critério de morte" e "organismos por arena"
     para um fungo. Lá só a placa in vitro tem protocolo próprio. */
  try{ if(m==='potter' && lab && estudoLabTipo(qid,study)==='Fitopatologia') m=''; }catch(e){}
  return m;
}
function _bioBR(x,c){ return (x==null||!isFinite(x))?'—':Number(x).toLocaleString('pt-BR',{maximumFractionDigits:(c==null?1:c)}); }

/* ---------- protocolo (editor do estudo) ---------- */
function _bioCampoHtml(k, rot, val, ph, dica, texto){
  return '<div class="se-field"><label>'+rot+'</label><input type="text" id="seBio_'+k+'" value="'+
    esc(val==null?'':(typeof val==='number'?String(val).replace('.',','):String(val)))+'" placeholder="'+esc(ph||'')+'"'+
    (dica?' oninput="_seBioDica()"':'')+(texto?'':' inputmode="decimal"')+'></div>';
}
function bioensaioEditorHtml(s){
  var m=bioensaioMetodo(s, curV); if(!m) return '';
  var def=BioensaioCore.METODOS[m], b=((s.bioensaio&&s.bioensaio[m])||{}), P=BioensaioCore.protocolo(s,m);
  function v(k){ return (b[k]==null||b[k]==='')?'':b[k]; }
  function pd(k){ var x=def.parametros[k].padrao; return (x==null||x==='')?'':String(x).replace('.',','); }
  var h='<div class="se-section-title">'+esc(def.rotulo)+' <span style="font-weight:400;opacity:.7">· protocolo do bioensaio</span></div>';
  h+='<input type="hidden" id="seBioMetodo" value="'+esc(m)+'">';
  if(m==='potter'){
    h+='<div class="e-hint" style="margin:2px 0 8px">Vale para todas as leituras. O N de cada arena é o <b>nº de organismos por unidade</b>, logo abaixo.</div>';
    var _vias=BioensaioCore.VIAS||{pulverizacao:'Pulverização em Torre de Potter'};
    h+='<div class="se-field"><label>Via de exposição</label><select id="seBio_via">'+Object.keys(_vias).map(function(k){
      return '<option value="'+k+'"'+(P.via===k?' selected':'')+'>'+esc(_vias[k])+'</option>'; }).join('')+'</select>'+
      '<div class="e-hint">Volume, pressão e depósito valem para a Torre; nas outras vias, deixe-os em branco e descreva o preparo em Critério de morte ou nas observações.</div></div>';
    h+='<div class="se-row">'+_bioCampoHtml('volumeMl','Volume pulverizado (mL)',v('volumeMl'),pd('volumeMl'))+
       _bioCampoHtml('pressaoKpa','Pressão (kPa)',v('pressaoKpa'),'ex.: 68,9')+'</div>';
    h+='<div class="se-row">'+_bioCampoHtml('depositoAlvo','Depósito alvo (mg/cm²)',v('depositoAlvo'),'do POP do laboratório',true)+
       _bioCampoHtml('depositoTolPct','Tolerância (%)',v('depositoTolPct'),pd('depositoTolPct'),true)+'</div>';
    h+='<div class="se-row">'+_bioCampoHtml('pesoAntesG','Calibração: massa antes (g)',v('pesoAntesG'),'0,0000',true)+
       _bioCampoHtml('pesoDepoisG','massa depois (g)',v('pesoDepoisG'),'0,0000',true)+
       _bioCampoHtml('superficieCm','Ø da superfície pesada (cm)',v('superficieCm'),'= Ø da arena',true)+'</div>';
    h+='<div class="e-hint" id="seBioDica" style="margin:-2px 0 8px">'+_bioDicaTexto(m,P)+'</div>';
    var cat=P.categoria;
    h+='<div class="se-row"><div class="se-field"><label>O organismo é</label><select id="seBio_categoria">'+
       '<option value="praga"'+(cat!=='inimigo'?' selected':'')+'>Praga (alvo do produto)</option>'+
       '<option value="inimigo"'+(cat==='inimigo'?' selected':'')+'>Inimigo natural (seletividade · IOBC)</option></select></div>'+
       _bioCampoHtml('estagio','Estágio',v('estagio'),'adultos, ninfas, larvas L2…',false,true)+'</div>';
    h+=_bioCampoHtml('criterio','Critério de morte',v('criterio'),pd('criterio'),false,true);
    h+='<div class="se-row">'+_bioCampoHtml('limiteTestemunha','Mortalidade máxima da testemunha (%)',v('limiteTestemunha'),pd('limiteTestemunha'))+
       '<div class="se-field"><label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;font-size:13px"><input type="checkbox" id="seBio_moribundoMorto"'+(P.moribundoMorto?' checked':'')+' style="width:auto"> Moribundo conta como morto</label></div></div>';
    h+='<div class="e-hint" style="margin:-2px 0 8px">Testemunha acima do limite invalida a leitura; entre 5% e o limite, a eficácia é corrigida por Abbott.</div>';
  }else{
    h+='<div class="e-hint" style="margin:2px 0 8px">Anote o diâmetro da colônia em cruz; média, crescimento e inibição são calculados. O Ø da placa serve de escala na medição por foto.</div>';
    h+='<div class="se-row">'+_bioCampoHtml('placaMm','Ø interno da placa (mm)',v('placaMm'),pd('placaMm'))+
       _bioCampoHtml('discoMm','Disco de micélio (mm)',v('discoMm'),pd('discoMm'))+
       _bioCampoHtml('bordaPct','Fim: testemunha chega a (% da placa)',v('bordaPct'),pd('bordaPct'))+'</div>';
    h+='<div class="se-row">'+_bioCampoHtml('meio','Meio de cultura',v('meio'),pd('meio'),false,true)+
       _bioCampoHtml('temperaturaC','Temperatura (°C)',v('temperaturaC'),pd('temperaturaC'))+
       _bioCampoHtml('fotoperiodo','Fotoperíodo',v('fotoperiodo'),'12 h luz / 12 h escuro',false,true)+'</div>';
    h+=_bioCampoHtml('isolado','Isolado / espécie',v('isolado'),'ex.: Sclerotinia sclerotiorum, isolado SS-12',false,true);
  }
  return h;
}
function _bioDicaTexto(m,P){
  if(m!=='potter'||!window.BioensaioCore) return '';
  var dep=BioensaioCore.depositoPotter(P.pesoAntesG,P.pesoDepoisG,P.superficieCm||P.arenaDiametroCm);
  if(dep.mgCm2==null) return 'Depósito: '+esc(dep.motivo)+' — pese a superfície antes e depois da pulverização.';
  var al=BioensaioCore.depositoNoAlvo(dep.mgCm2,P.depositoAlvo,P.depositoTolPct);
  return 'Depósito: <b>'+_bioBR(dep.mgCm2,2)+' mg/cm²</b>'+(al?(al.dentro?' ✓ dentro do alvo':' ⚠ '+_bioBR(al.desvioPct,1)+'% do alvo — recalibre a torre'):'');
}
function _bioLerCampos(get, metodo){
  var def=window.BioensaioCore&&BioensaioCore.METODOS[metodo]; if(!def) return null;
  var o={};
  Object.keys(def.parametros).forEach(function(k){
    var e=get('seBio_'+k); if(!e) return;
    var pd=def.parametros[k].padrao;
    if(typeof pd==='boolean'){ o[k]=!!e.checked; return; }
    var t=String(e.value==null?'':e.value).trim(); if(t==='') return;
    if(typeof pd==='number'||pd===null){ var n=_arenaNum(t); if(n!=null&&n>=0) o[k]=n; }
    else o[k]=t;
  });
  return o;
}
function _seBioDica(){
  var d=document.getElementById('seBioDica'), mEl=document.getElementById('seBioMetodo'); if(!d||!mEl) return;
  var s=JSON.parse(JSON.stringify(workingStudy||{})); s.bioensaio=s.bioensaio||{};
  s.bioensaio[mEl.value]=_bioLerCampos(function(id){ return document.getElementById(id); }, mEl.value)||{};
  try{ if(document.getElementById('seArForma')) s.arena=_arenaLerCampos(function(id){ return document.getElementById(id); }); }catch(e){}
  d.innerHTML=_bioDicaTexto(mEl.value, BioensaioCore.protocolo(s, mEl.value));
}
/* Grava só o método que está na tela; o do outro método (se o tipo do estudo mudou)
   fica guardado, para não sumir com o que alguém escreveu. */
function bioensaioLerEditor(get, atual){
  var mEl=get('seBioMetodo'), m=mEl&&mEl.value, out=JSON.parse(JSON.stringify((atual&&typeof atual==='object')?atual:{}));
  if(!m) return out;
  var o=_bioLerCampos(get,m); if(o) out[m]=o;
  return out;
}
function bioensaioResumoTexto(study, qid){
  var m=bioensaioMetodo(study, qid==null?curV:qid); if(!m) return '';
  var P=BioensaioCore.protocolo(study,m), t=[];
  if(m==='potter'){
    if(P.via && P.via!=='pulverizacao' && BioensaioCore.VIAS) t.push(BioensaioCore.VIAS[P.via]);
    if(P.volumeMl!=null && (!P.via||P.via==='pulverizacao')) t.push(_bioBR(P.volumeMl,2)+' mL');
    if(P.pressaoKpa!=null) t.push(_bioBR(P.pressaoKpa,1)+' kPa');
    var dep=BioensaioCore.depositoPotter(P.pesoAntesG,P.pesoDepoisG,P.superficieCm||P.arenaDiametroCm);
    if(dep.mgCm2!=null) t.push('depósito '+_bioBR(dep.mgCm2,2)+' mg/cm²'+(P.depositoAlvo?' (alvo '+_bioBR(P.depositoAlvo,2)+')':''));
    if(P.individuosPorArena) t.push(_bioBR(P.individuosPorArena,0)+' '+(P.organismo||'indivíduos')+'/arena');
    if(P.estagio) t.push(P.estagio);
    t.push(P.categoria==='inimigo'?'inimigo natural':'praga');
    t.push('testemunha até '+_bioBR(P.limiteTestemunha,0)+'%');
  }else{
    t.push('placa Ø '+_bioBR(P.placaMm,0)+' mm'); t.push('disco '+_bioBR(P.discoMm,1)+' mm');
    if(P.meio) t.push(P.meio); if(P.temperaturaC!=null) t.push(_bioBR(P.temperaturaC,1)+' °C');
    if(P.fotoperiodo) t.push(P.fotoperiodo); if(P.isolado) t.push(P.isolado);
  }
  return t.join(' · ');
}

/* ---------- avaliação: nasce com o protocolo ---------- */
/* A PRIMEIRA avaliação de um bioensaio nascia vazia e cada leitura pedia para
   criar a coluna à mão — nome, tipo, sub-amostras, N. Agora o esquema vem do
   método (e as seguintes herdam dele, como sempre). */
function bioensaioSemente(study, qid){
  var m=bioensaioMetodo(study,qid); if(!m) return null;
  var P=BioensaioCore.protocolo(study,m), out={metodo:m, variaveis:[], tipos:{}, varcfg:{}};
  BioensaioCore.variaveisIniciais(m,P).forEach(function(v){
    out.variaveis.push(v.nome); out.tipos[v.nome]=v.tipo;
    var c={}; if(v.sub) c.sub=v.sub; if(v.N) c.N=v.N; if(v.sentido) c.sentido=v.sentido;
    out.varcfg[v.nome]=c;
  });
  return out.variaveis.length?out:null;
}
/* O N declarado uma vez (organismos por arena) vale de padrão em toda leitura em
   que a mortalidade n/N ainda não tenha N padrão próprio. */
function bioensaioPadraoN(study, qid, grid){
  if(!grid) return;
  var m=bioensaioMetodo(study,qid); if(m!=='potter') return;
  var P=BioensaioCore.protocolo(study,m); if(!(P.individuosPorArena>0)) return;
  (grid.variaveis||[]).forEach(function(v){
    if(_avTipo(grid,v)!=='razao' || BioensaioCore.papelDaVariavel('potter',v)!=='mortalidade') return;
    if(!grid.varcfg||typeof grid.varcfg!=='object') grid.varcfg={};
    var c=grid.varcfg[v]||{};
    if(!(_numBR(c.N,0)>0)) grid.varcfg[v]=Object.assign({},c,{N:Math.round(P.individuosPorArena)});
  });
}
/* Diâmetro da colônia: o que o editor de sub-amostras precisa saber da placa. */
function _avBioPlaca(v){
  try{
    var st=_avStudy(); if(!st||bioensaioMetodo(st,curV)!=='placa') return null;
    if(BioensaioCore.papelDaVariavel('placa',v)!=='diametro') return null;
    return BioensaioCore.protocolo(st,'placa');
  }catch(e){ return null; }
}
function avSubTomouPlaca(){
  if(!_avSubCtx) return;
  var P=_avBioPlaca(_avSubCtx.v); if(!P||!(P.placaMm>0)) return;
  var cfg=_avCfg(_avGrid,_avSubCtx.v);
  for(var i=0;i<cfg.sub;i++) _avWriteBruto(_avSubCtx.key,_avSubCtx.v,'s'+i,String(P.placaMm));
  _avPersistNow(); _avSubRender();
}

/* ---------- os dados do ensaio, lidos da grade ---------- */
function _bioDias(study, av){
  var base=study.avalInicio||study.dataInicio||'', daa=null;
  try{ if(base&&av.data) daa=Math.round((new Date(av.data+'T00:00:00')-new Date(base+'T00:00:00'))/864e5); }catch(e){}
  var m=avMomento(av, daa==null?0:daa);
  return {dias:m.dias, rotulo:(m.explicito?m.rotulo:(daa!=null?(daa+' DAA'):(isoToBR(av.data)||av.data||'')))};
}
function _bioTestemunha(study){
  /* a infestada (sem intervenção) vem antes da não infestada / do padrão */
  var ts=study.tratamentos||[], t=ts.filter(function(x){ return x&&x.testemunha&&x.papelControle!=='sem_alvo'&&x.papelControle!=='positivo'; })[0]||ts.filter(function(x){ return x&&x.testemunha; })[0];
  if(t) return t.id;
  var z=ts.filter(function(x){ var d=_arenaDoseValor(x&&x.dose); return x && d===0; })[0];
  return z?z.id:'';
}
function bioensaioDados(study, qid){
  var m=bioensaioMetodo(study,qid); if(!m) return null;
  var P=BioensaioCore.protocolo(study,m), papel=(m==='placa')?'diametro':'mortalidade', nomeVar=null;
  (study.avaliacoes||[]).forEach(function(av){ (av.variaveis||[]).forEach(function(v){
    if(!nomeVar && BioensaioCore.papelDaVariavel(m,v)===papel) nomeVar=v; }); });
  var serie=null; try{ serie=_doseSerieDoEstudo(study); }catch(e){}
  var test=_bioTestemunha(study);
  var trats=(study.tratamentos||[]).filter(function(t){ return t&&t.id; }).map(function(t){
    var d=(serie&&serie.doses[t.id]!=null)?serie.doses[t.id]:_arenaDoseValor(t.dose);
    var nm=(typeof tratExportado==='function')?tratExportado(study,t).nome:(typeof tratProdutoNome==='function'?tratProdutoNome(t,!!(study&&study.finalizacao)):(t.produto||''));
    return {id:t.id, nome:nm||'', dose:d, doseTexto:(typeof _doseVirgula==='function'?_doseVirgula(t.dose||''):(t.dose||'')), testemunha:t.id===test};
  });
  var ds={metodo:m, prot:P, testemunha:test, variavel:nomeVar, tratamentos:trats, serie:serie, leituras:[]};
  if(!nomeVar){ ds.vazio=true; return ds; }
  var rows=_avRowsForStudy(study,false);
  (study.avaliacoes||[]).forEach(function(av){
    if(!av||(av.variaveis||[]).indexOf(nomeVar)<0) return;
    if(av.duplaLeitura && typeof AvaliacaoCore!=='undefined' && AvaliacaoCore.emCegamento(study,av)){
      ds.cegamento=true;
      return;
    }
    var tipo=_avTipo(av,nomeVar), parcelas=[];
    rows.forEach(function(rw){
      var cel=_avCel(av,rw.key,nomeVar,false), nota=_avNota(av,rw,nomeVar,study);
      if(m==='potter'){
        if(tipo!=='razao'||!cel) return;
        if(cel.n==null||String(cel.n).trim()==='') return;
        var N=(cel.N==null||String(cel.N).trim()==='')?((av.varcfg&&av.varcfg[nomeVar]&&av.varcfg[nomeVar].N)||''):cel.N;
        parcelas.push({tratId:rw.tratId, rep:rw.rep, n:cel.n, N:N});
      }else{
        var sub=(cel&&Array.isArray(cel.sub))?cel.sub.filter(function(x){ return x!=null&&String(x).trim()!==''; }):[];
        if(!sub.length && (nota==null||String(nota).trim()==='')) return;
        parcelas.push({tratId:rw.tratId, rep:rw.rep, sub:sub, valor:nota});
      }
    });
    if(!parcelas.length) return;
    var d=_bioDias(study,av);
    ds.leituras.push({avId:av.id, jobKey:(av.id||av.data)+'|'+nomeVar, rotulo:d.rotulo, dias:d.dias, data:av.data, parcelas:parcelas});
  });
  ds.leituras.sort(function(a,b){ return (a.dias||0)-(b.dias||0); });
  if(!ds.leituras.length) ds.vazio=true;
  return ds;
}
/* O que o motor estatístico já calculou para esta leitura (CL50/CE50 com IC). */
/* "calculando…" só quando o motor está mesmo rodando. Sem pedido, nada calcula
   — o cartão dizia "calculando" para sempre e a pessoa esperava (uso 2, #55). */
function _bioPendTxt(qid, sid){
  var c=null; try{ c=_bioAutoCache[qid+'|'+sid]; }catch(e){}
  return (c&&c.status==='loading')?'calculando no motor estatístico…':'ainda não calculado — toque em “Iniciar cálculos estatísticos”, na seção Estatística';
}
function _bioMotor(qid, sid, jobKey){
  try{ var c=_bioAutoCache[qid+'|'+sid]; var r=c&&c.results&&c.results[jobKey]; return r||null; }catch(e){ return null; }
}

/* TL50/TL90 do motor "Mortalidade no tempo" (Kaplan-Meier + log-rank). */
function _bioTL50(rel, study){
  if(!rel) return {pendente:true};
  if(!rel.ok) return {erro:rel.erro||'não foi possível analisar'};
  var km=rel.kaplan_meier||{}, curvas=km.curvas||[];
  if(!curvas.length) return null;
  var eixo=null; try{ eixo=_bioestatEixoTempo(study); }catch(e){}
  var un=(eixo&&eixo.unidade==='HAT')?'h':'d';
  var lr=km.logrank&&km.logrank.p!=null?km.logrank:null;
  return {un:un, linhas:curvas.map(function(c){ return {tratId:String(c.tratamento), lt50:(c.LT50==null?null:Number(c.LT50)), lt90:(c.LT90==null?null:Number(c.LT90)), mortes:c.mortes, n:c.n}; }), logrank:lr};
}
/* ---------- o que o painel e o laudo leem do mesmo jeito ---------- */
/* Série de um gráfico de linha: por tratamento, o campo de cada leitura. */
function _bioSeries(R, trats, campo){
  var s={};
  trats.forEach(function(t){ s[t.id]=R.leituras.map(function(L){
    var l=L.linhas.filter(function(x){ return x.tratId===t.id; })[0];
    return (l&&l[campo]!=null)?{x:L.dias, y:l[campo], rotulo:L.rotulo}:null; }).filter(Boolean); });
  return s;
}
function _bioXRotulos(R){ return R.leituras.map(function(L){ return {x:L.dias, rot:L.rotulo}; }); }
/* Dose letal de probabilidade p (0,5 → CL50) na análise binomial do motor. */
function _bioDL(a, p){ return ((a&&a.doses_letais)||[]).filter(function(x){ return Math.abs(x.p-p)<1e-9; })[0]||null; }
function _bioPontosPotter(a){ return ((a&&a.tabela_doses)||[]).filter(function(t){ return t.dose>0; }).map(function(t){ return {dose:t.dose, y:100*(t.prop_obs||0)}; }); }
/* CE50 absoluta (metade do crescimento da testemunha) da curva contínua. */
function _bioCE50(a){ return ((a&&a.doses_efetivas_absolutas)||[]).filter(function(q){ return q.nivel===50; })[0]||null; }
/* Pontos da curva de dose da placa: crescimento (Ø − disco) de cada placa tratada. */
function _bioPontosPlaca(Lf, trats, P){
  var pts=[];
  ((Lf&&Lf.parcelas)||[]).forEach(function(p){
    var t=trats.filter(function(x){ return x.id===p.tratId; })[0]; if(!t||!(t.dose>0)) return;
    var dm=(p.sub&&p.sub.length)?BioensaioCore.diametroMedio(p.sub):BioensaioCore.num(p.valor);
    if(dm!=null) pts.push({dose:t.dose, y:BioensaioCore.crescimento(dm,P.discoMm)}); });
  return pts;
}
/* ---------- gráficos ---------- */
/* Marcas do eixo em números redondos: 0, 30, 60, 90 mm — e não 23, 45, 68. */
function _bioMarcas(yMax){
  var passos=[1,2,2.5,5,10,15,20,25,30,50,100,200,250,500], m=null;
  for(var i=0;i<passos.length;i++){ var n=yMax/passos[i]; if(n<=6 && Math.abs(n-Math.round(n))<1e-9){ m=passos[i]; break; } }
  if(!m){ for(var j=0;j<passos.length;j++){ if(yMax/passos[j]<=6){ m=passos[j]; break; } } }
  if(!m) m=yMax/4;
  var out=[]; for(var v=0; v<=yMax+1e-9; v+=m) out.push(v);
  if(out[out.length-1]<yMax-1e-9) out.push(yMax);
  return out;
}
/* rótulo do eixo x colado na borda sai inteiro: âncora no início ou no fim */
function _bioAncora(x, x0, x1){ return (x<=x0+1e-9)?'start':((x>=x1-1e-9)?'end':'middle'); }
/* Abertura do SVG: na tela ele se ajusta à largura; no LAUDO (o.arquivo) ele é
   um arquivo autônomo — namespace, tamanho fixo e fundo branco —, porque vira
   imagem no DOCX e no PDF. */
function _bioSvgAbre(W, H, o, rotulo){
  if(o&&o.arquivo) return '<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="Arial, Helvetica, sans-serif"><rect width="'+W+'" height="'+H+'" fill="#ffffff"/>';
  return '<svg width="100%" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(rotulo||'')+'" style="background:var(--gp-s1,#fff);border:1px solid var(--gp-line,#e2e8e3);border-radius:8px;margin-top:2px;max-width:640px;display:block">';
}
function _bioLinhaSvg(series, trats, test, o){
  var W=520,Hh=220,pl=40,pr=12,pt=12,pb=30, xs=[];
  trats.forEach(function(t){ (series[t.id]||[]).forEach(function(p){ xs.push(p.x); }); });
  if(!xs.length) return '';
  var x0=Math.min.apply(null,xs), x1=Math.max.apply(null,xs); if(x1<=x0){ x0=x0-1; x1=x1+1; }
  var yMax=o.yMax||100;
  function X(v){ return pl+(W-pl-pr)*(v-x0)/(x1-x0); } function Y(y){ return pt+(Hh-pt-pb)*(1-Math.max(0,Math.min(yMax,y))/yMax); }
  /* no arquivo a legenda vai DENTRO do desenho: 4 tratamentos por linha */
  var comDado=trats.filter(function(t){ return (series[t.id]||[]).length; });
  var linhasLeg=o.arquivo?Math.ceil(comDado.length/4):0, HT=Hh+(linhasLeg?(8+linhasLeg*16):0);
  var h=_bioSvgAbre(W, HT, o, o.titulo);
  _bioMarcas(yMax).forEach(function(g){ var y=Y(g);
    h+='<line x1="'+pl+'" y1="'+y.toFixed(1)+'" x2="'+(W-pr)+'" y2="'+y.toFixed(1)+'" stroke="'+(g===0?'#c9d4cc':'#eef2ee')+'"/>';
    h+='<text x="'+(pl-4)+'" y="'+(y+3).toFixed(1)+'" font-size="9" text-anchor="end" fill="#8a948e">'+_bioBR(g,1)+(o.yUnid||'')+'</text>'; });
  if(o.ref && o.ref.y!=null){ var yr=Y(o.ref.y);
    h+='<line x1="'+pl+'" y1="'+yr.toFixed(1)+'" x2="'+(W-pr)+'" y2="'+yr.toFixed(1)+'" stroke="#b91c1c" stroke-dasharray="4 3"/>'+
       '<text x="'+(W-pr)+'" y="'+(yr-3).toFixed(1)+'" font-size="9" text-anchor="end" fill="#b91c1c">'+esc(o.ref.rot||'')+'</text>'; }
  (o.xRotulos||[]).forEach(function(r){ h+='<text x="'+X(r.x).toFixed(1)+'" y="'+(Hh-12)+'" font-size="9" text-anchor="'+_bioAncora(r.x,x0,x1)+'" fill="#8a948e">'+esc(r.rot)+'</text>'; });
  if(o.xTitulo) h+='<text x="'+((pl+W-pr)/2)+'" y="'+(Hh-1)+'" font-size="9" text-anchor="middle" fill="#8a948e">'+esc(o.xTitulo)+'</text>';
  var leg='';
  trats.forEach(function(t,ti){
    var ps=series[t.id]||[]; if(!ps.length) return;
    var col=(t.id===test)?'#222':_arenaCor(ti);
    h+='<path d="'+ps.map(function(p,k){ return (k?'L':'M')+X(p.x).toFixed(1)+' '+Y(p.y).toFixed(1); }).join(' ')+'" fill="none" stroke="'+col+'" stroke-width="2" stroke-linejoin="round"'+(t.id===test?' stroke-dasharray="5 3"':'')+'/>';
    /* no arquivo do laudo, sem <title>: dica de mouse não existe numa imagem */
    ps.forEach(function(p){ h+='<circle cx="'+X(p.x).toFixed(1)+'" cy="'+Y(p.y).toFixed(1)+'" r="3.2" fill="'+col+'" stroke="#fff" stroke-width="1.5">'+(o.arquivo?'':'<title>'+esc(t.id+(t.nome?' · '+t.nome:'')+' — '+(p.rotulo||'')+': '+_bioBR(p.y,1)+(o.yUnid||''))+'</title>')+'</circle>'; });
    leg+='<span style="display:inline-flex;align-items:center;gap:4px;margin:0 8px 2px 0;font-size:10px;color:var(--gp-text,#26312b)"><span style="width:12px;height:3px;background:'+col+';display:inline-block;border-radius:2px"></span>'+esc(t.id)+(t.id===test?' (testemunha)':'')+'</span>';
  });
  if(o.arquivo){
    comDado.forEach(function(t,k){
      var ti=trats.indexOf(t), col=(t.id===test)?'#222':_arenaCor(ti), lx=pl+(k%4)*120, ly=Hh+14+Math.floor(k/4)*16;
      h+='<line x1="'+lx+'" y1="'+(ly-3)+'" x2="'+(lx+14)+'" y2="'+(ly-3)+'" stroke="'+col+'" stroke-width="3"'+(t.id===test?' stroke-dasharray="4 2"':'')+'/>'+
         '<text x="'+(lx+18)+'" y="'+ly+'" font-size="10" fill="#26312b">'+esc(t.id+(t.id===test?' (testemunha)':''))+'</text>';
    });
    return h+'</svg>';
  }
  return h+'</svg><div style="margin:4px 0 2px;line-height:1.8">'+leg+'</div>';
}
/* Curva de dose: pontos observados e a curva ajustada pelo motor, dose em log. */
function _bioDoseSvg(pontos, curva, o){
  var ps=(pontos||[]).filter(function(p){ return p.dose>0&&p.y!=null&&isFinite(p.y); });
  var cs=(curva||[]).filter(function(p){ return p.dose>0&&p.y!=null&&isFinite(p.y); });
  if(ps.length<2 && cs.length<2) return '';
  var W=520,Hh=220,pl=40,pr=12,pt=12,pb=30, lx=ps.concat(cs).map(function(p){ return Math.log10(p.dose); });
  var x0=Math.min.apply(null,lx), x1=Math.max.apply(null,lx); if(x1<=x0){ x0-=1; x1+=1; }
  var yMax=o.yMax||100;
  function X(d){ return pl+(W-pl-pr)*(Math.log10(d)-x0)/(x1-x0); } function Y(y){ return pt+(Hh-pt-pb)*(1-Math.max(0,Math.min(yMax,y))/yMax); }
  var h=_bioSvgAbre(W, Hh, o, o.titulo||'Curva de dose');
  _bioMarcas(yMax).forEach(function(g){ var y=Y(g);
    h+='<line x1="'+pl+'" y1="'+y.toFixed(1)+'" x2="'+(W-pr)+'" y2="'+y.toFixed(1)+'" stroke="'+(g===0?'#c9d4cc':'#eef2ee')+'"/>';
    h+='<text x="'+(pl-4)+'" y="'+(y+3).toFixed(1)+'" font-size="9" text-anchor="end" fill="#8a948e">'+_bioBR(g,1)+(o.yUnid||'')+'</text>'; });
  for(var e=Math.ceil(x0);e<=Math.floor(x1);e++){ var xe=pl+(W-pl-pr)*(e-x0)/(x1-x0);
    h+='<text x="'+xe.toFixed(1)+'" y="'+(Hh-12)+'" font-size="9" text-anchor="'+_bioAncora(e,x0,x1)+'" fill="#8a948e">'+_bioBR(Math.pow(10,e),4)+'</text>'; }
  h+='<text x="'+((pl+W-pr)/2)+'" y="'+(Hh-1)+'" font-size="9" text-anchor="middle" fill="#8a948e">'+esc(o.xTitulo||'dose (escala log)')+'</text>';
  if(cs.length>1) h+='<path d="'+cs.map(function(p,k){ return (k?'L':'M')+X(p.dose).toFixed(1)+' '+Y(p.y).toFixed(1); }).join(' ')+'" fill="none" stroke="#1f8a52" stroke-width="2"/>';
  ps.forEach(function(p){ h+='<circle cx="'+X(p.dose).toFixed(1)+'" cy="'+Y(p.y).toFixed(1)+'" r="3.4" fill="#2f85c9" stroke="#fff" stroke-width="1.5">'+(o.arquivo?'':'<title>'+esc(_bioBR(p.dose,4)+': '+_bioBR(p.y,1)+(o.yUnid||''))+'</title>')+'</circle>'; });
  if(o.marca && o.marca.dose>0 && Math.log10(o.marca.dose)>=x0 && Math.log10(o.marca.dose)<=x1){
    var xm=X(o.marca.dose);
    h+='<line x1="'+xm.toFixed(1)+'" y1="'+pt+'" x2="'+xm.toFixed(1)+'" y2="'+(Hh-pb)+'" stroke="#b91c1c" stroke-dasharray="4 3"/>'+
       '<text x="'+(xm+3).toFixed(1)+'" y="'+(pt+9)+'" font-size="9" fill="#b91c1c">'+esc(o.marca.rot||'')+'</text>';
  }
  return h+'</svg>';
}
function _bioCurvaBinomial(rel){
  /* a curva ajustada do motor: P = C + (1 − C)·F(b0 + b1·log10 dose) */
  var a=rel&&rel.analise; if(!a||a.slope==null||a.intercepto==null) return [];
  var C=(a.resposta_natural&&a.resposta_natural.metodo!=='ausente'&&a.resposta_natural.C)||0;
  var ds=(a.tabela_doses||[]).filter(function(t){ return t.dose>0; }).map(function(t){ return t.dose; });
  if(ds.length<2) return [];
  var lo=Math.log10(Math.min.apply(null,ds))-0.3, hi=Math.log10(Math.max.apply(null,ds))+0.3, out=[];
  function F(z){ if(a.link==='probit'){ var t=1/(1+0.2316419*Math.abs(z)), d=0.3989423*Math.exp(-z*z/2), p=d*t*(0.3193815+t*(-0.3565638+t*(1.781478+t*(-1.821256+t*1.330274)))); return z>0?1-p:p; } return 1/(1+Math.exp(-z)); }
  for(var i=0;i<=60;i++){ var x=lo+(hi-lo)*i/60; out.push({dose:Math.pow(10,x), y:100*(C+(1-C)*F(a.intercepto+a.slope*x))}); }
  return out;
}

/* ---------- o painel ---------- */
function _bioRefsHtml(chaves){
  var refs=BioensaioCore.refsDe(chaves); if(!refs.length) return '';
  return '<details class="bio-refs" style="margin-top:8px"><summary style="font-size:10.5px;color:var(--gp-text-2,#486053);cursor:pointer">Referências ('+refs.length+')</summary>'+
    '<ol style="margin:5px 0 0;padding-left:18px;font-size:10px;color:var(--gp-text-2,#5f6f66);line-height:1.5">'+refs.map(function(r){ return '<li>'+esc(r.abnt)+'</li>'; }).join('')+'</ol></details>';
}
function _bioChip(txt, cor){
  var c={ok:['#e8f5ec','#1f6f43'],alerta:['#fff6e0','#8a6d18'],erro:['#fdeaea','#a33']}[cor||'ok'];
  return '<span style="display:inline-block;margin:0 5px 4px 0;padding:2px 7px;border-radius:999px;font-size:10.5px;background:'+c[0]+';color:'+c[1]+'">'+txt+'</span>';
}
/* Mais de um produto no ensaio: a dose sozinha ("10") não diz de quem é. */
function _bioDoseCel(trats, t){
  var nomes={}; (trats||[]).forEach(function(x){ if(x&&x.nome&&!x.testemunha) nomes[x.nome]=1; });
  var multi=Object.keys(nomes).length>1;
  return esc(t.doseTexto||'')+(multi&&t.nome&&!t.testemunha?' <small style="color:var(--gp-text-3,#8a948e)">'+esc(t.nome)+'</small>':'');
}
function _bioPainelPotter(qid, sid, study, ds, R, refs){
  var H='', test=ds.testemunha, trats=ds.tratamentos;
  if(R.deposito && R.deposito.mgCm2!=null){
    var al=R.depositoNoAlvo;
    H+=_bioChip('Depósito '+_bioBR(R.deposito.mgCm2,2)+' mg/cm²'+(al?(al.dentro?' ✓':' ⚠ '+_bioBR(al.desvioPct,1)+'%'):''), al&&!al.dentro?'alerta':'ok');
  }
  R.leituras.forEach(function(L){
    var v=L.validade, cor=(v.estado==='invalido')?'erro':(v.estado==='sem'?'alerta':'ok');
    H+=_bioChip(esc(L.rotulo)+': testemunha '+(L.testemunhaMort==null?'—':_bioBR(L.testemunhaMort,1)+'%')+(v.estado==='invalido'?' ✗ repetir':(v.estado==='sem'?'':' ✓')), cor);
  });
  /* #56 (no cartão): mortalidade acumulada que cai entre leituras — inseto morto
     não revive. O aviso ao salvar some depois; o cartão continua dizendo. */
  try{
    var _mq=(typeof _mortalidadeQuedas==='function')?_mortalidadeQuedas(study):[];
    if(_mq.length){ var _q0=_mq[0];
      H+=_bioChip('⚠ Mortalidade acumulada caiu '+_mq.length+' vez'+(_mq.length===1?'':'es')+' entre leituras (ex.: '+esc(_q0.parcela)+' '+esc(_momRot(_q0.avDe))+' '+_bioBR(_q0.de,1)+' → '+esc(_momRot(_q0.avPara))+' '+_bioBR(_q0.para,1)+') — confira digitação ou troca de potes','alerta'); }
  }catch(e){}
  /* uma coluna por leitura: mortalidade e eficácia de Abbott */
  H+='<div class="av-scroll" style="margin-top:4px"><table class="av-table"><thead><tr><th>Trat.</th><th>Dose</th>';
  R.leituras.forEach(function(L){ H+='<th>'+esc(L.rotulo)+'<br><small style="font-weight:400">mort. · Abbott</small></th>'; });
  if(R.prot.categoria==='inimigo') H+='<th>IOBC<br><small style="font-weight:400">'+esc(R.final?R.final.rotulo:'')+'</small></th>';
  H+='</tr></thead><tbody>';
  trats.forEach(function(t){
    H+='<tr'+(t.id===test?' style="font-weight:700"':'')+'><td class="av-tname">'+esc(t.id)+(t.id===test?' ●':'')+'</td><td>'+_bioDoseCel(trats,t)+'</td>';
    R.leituras.forEach(function(L){
      var l=L.linhas.filter(function(x){ return x.tratId===t.id; })[0]||{};
      var inval=(L.validade.estado==='invalido');
      H+='<td title="'+esc((l.mortos!=null?(l.mortos+' de '+l.avaliados+' em '+l.arenas+' '+_nP(l.arenas,'arena','arenas')+''):'sem leitura'))+'">'+
        (l.mortalidade==null?'—':_bioBR(l.mortalidade,1)+'%')+
        (t.id===test?'':' · '+(l.abbott==null?'—':(inval?'<s>':'')+_bioBR(l.abbott,1)+'%'+(inval?'</s>':'')))+'</td>';
    });
    if(R.prot.categoria==='inimigo'){
      var lf=R.final?R.final.linhas.filter(function(x){ return x.tratId===t.id; })[0]:null;
      /* Leitura inválida não classifica: a classe IOBC sairia da mesma
         eficácia que a tabela risca. */
      var _fInv=!!(R.final&&R.final.validade&&R.final.validade.estado==='invalido');
      H+='<td>'+(_fInv&&t.id!==test?'<span style="color:var(--gp-text-3,#8a948e)">repetir</span>':((lf&&lf.iobc)?(lf.iobc.classe+' · '+esc(lf.iobc.rotulo)):'—'))+'</td>';
    }
    H+='</tr>';
  });
  H+='</tbody></table></div>';
  H+='<div class="e-hint" style="margin:3px 0 0">Eficácia de Abbott: (tratado − testemunha) ÷ (100 − testemunha). Leitura com testemunha acima do limite sai riscada.</div>';
  /* curva de mortalidade no tempo */
  if(R.leituras.length>1) H+='<div class="res-title">Mortalidade × tempo</div>'+_bioLinhaSvg(_bioSeries(R,trats,'mortalidade'), trats, test, {yMax:100, yUnid:'%', titulo:'Mortalidade por tratamento ao longo das leituras',
    xRotulos:_bioXRotulos(R)});
  /* TL50 e TL90: em quanto tempo metade (e 90%) dos indivíduos morre, por
     tratamento — da curva de sobrevivência de Kaplan & Meier (1958) que o motor
     "Mortalidade no tempo" já ajusta; o log-rank (Mantel, 1966) compara as
     curvas inteiras, não só a última leitura. */
  if(R.leituras.length>1){
    var tl=_bioTL50(_bioMotor(qid,sid,'__tempo__|'+ds.variavel), study);
    if(tl && tl.linhas){
      H+='<div class="res-title">TL50 e TL90 </div><div class="av-scroll"><table class="av-table"><thead><tr><th>Trat.</th><th>TL50</th><th>TL90</th><th>mortos/N</th></tr></thead><tbody>'+
        tl.linhas.map(function(l){ return '<tr><td class="av-tname">'+esc(l.tratId)+(l.tratId===test?' ●':'')+'</td><td>'+(l.lt50==null?'não chegou':_bioBR(l.lt50,1)+' '+tl.un)+'</td><td>'+(l.lt90==null?'não chegou':_bioBR(l.lt90,1)+' '+tl.un)+'</td><td style="color:var(--gp-text-2,#7a877f)">'+(l.mortes==null?'—':(l.mortes+'/'+l.n))+'</td></tr>'; }).join('')+
        '</tbody></table></div>'+(tl.logrank?'<div class="e-hint" style="margin:3px 0 0">'+(tl.logrank.por_arena?'Log-rank por arena F('+tl.logrank.gl+'; '+tl.logrank.gl_erro+') = '+_bioBR(tl.logrank.F,2):'Log-rank χ²('+tl.logrank.gl+') = '+_bioBR(tl.logrank.qui2,2))+', p '+(tl.logrank.p<0.001?'< 0,001':'= '+_bioBR(tl.logrank.p,3))+(tl.logrank.significativo?' — as curvas diferem':' — sem diferença entre as curvas')+' (Mantel, 1966). "Não chegou": o tratamento não atingiu a mortalidade no período lido.</div>':'');
      refs.push('kaplanMeier1958','mantel1966');
    }else if(tl && tl.pendente){
      H+='<div class="e-hint" style="margin:6px 0 0">TL50: '+_bioPendTxt(qid,sid)+'</div>';
    }
  }
  /* CL50/CL90 — do motor estatístico, leitura a leitura */
  if(ds.serie){
    var linhas='', ultimoRel=null, ultimoRot='';
    ds.leituras.forEach(function(L){
      var rel=_bioMotor(qid,sid,L.jobKey), a=rel&&rel.ok&&rel.analise;
      if(!a||!a.doses_letais){ linhas+='<tr><td class="av-tname">'+esc(L.rotulo)+'</td><td colspan="4" style="color:var(--gp-text-3,#8a948e)">'+(rel&&rel.ok===false?esc(rel.erro||'sem curva'):_bioPendTxt(qid,sid))+'</td></tr>'; return; }
      function cl(p){ var d=_bioDL(a,p); if(!d) return '—';
        return _bioBR(d.dose,3)+' <small style="color:var(--gp-text-2,#7a877f)">('+(d.ic_inf!=null?_bioBR(d.ic_inf,3)+'–'+_bioBR(d.ic_sup,3):'IC não estimável')+')</small>'; }
      var rn=a.resposta_natural||{};
      linhas+='<tr><td class="av-tname">'+esc(L.rotulo)+'</td><td>'+cl(0.5)+'</td><td>'+cl(0.9)+'</td><td>'+_bioBR(a.slope,2)+' ± '+_bioBR(a.slope_se,2)+'</td><td>'+
        (a.p_qui_quadrado==null?'—':('χ² por repetição p='+_bioBR(a.p_qui_quadrado,3)))+(rn.metodo==='estimada'?(' · C='+_bioBR(100*rn.C,1)+'%'):'')+'</td></tr>';
      ultimoRel=rel; ultimoRot=L.rotulo;
    });
    H+='<div class="res-title">CL50 e CL90 <small style="opacity:.7">('+esc(ds.serie.unidade||'dose')+')</small></div>'+
       '<div class="av-scroll"><table class="av-table"><thead><tr><th>Leitura</th><th>CL50 (IC 95%)</th><th>CL90 (IC 95%)</th><th>Inclinação</th><th>Aderência · resp. natural</th></tr></thead><tbody>'+linhas+'</tbody></table></div>';
    if(ultimoRel){
      var a2=ultimoRel.analise, pts=_bioPontosPotter(a2), c50=_bioDL(a2,0.5);
      H+='<div class="res-title">Curva de dose-resposta <small style="opacity:.7">('+esc(ultimoRot)+')</small></div>'+
        _bioDoseSvg(pts, _bioCurvaBinomial(ultimoRel), {yMax:100, yUnid:'%', xTitulo:'concentração ('+(ds.serie.unidade||'dose')+', escala log)', marca:c50?{dose:c50.dose, rot:'CL50 '+_bioBR(c50.dose,3)}:null})+
        '<div class="e-hint" style="margin:3px 0 0">Pontos: mortalidade observada em cada concentração. Curva: o modelo com a resposta natural da testemunha (C) — a CL50 é a concentração que mata 50% além da mortalidade natural, por isso ela cruza a curva um pouco acima de 50%.</div>';
      refs.push('robertson2007','finney1971');
    }
  }else if(trats.length>2){
    H+='<div class="e-hint" style="margin:6px 0 0">CL50 aparece quando os tratamentos formam uma série de concentrações do mesmo produto (3 ou mais níveis, mesma unidade).</div>';
  }
  return H;
}
function _bioPainelPlaca(qid, sid, study, ds, R, refs){
  var H='', test=ds.testemunha, trats=ds.tratamentos, P=R.prot, F=R.final;
  if(R.fim) H+=_bioChip('Fim do ensaio: '+esc(R.fim.rotulo)+' — testemunha na borda', 'ok');
  else if(R.leituras.length){
    var ul=R.leituras[R.leituras.length-1];
    H+=_bioChip('Testemunha em '+_bioBR(ul.testemunhaDiametro,1)+' de '+_bioBR(P.placaMm,0)+' mm — siga as leituras até '+_bioBR(P.bordaPct,0)+'% da placa', 'alerta');
  }
  if(F){
    H+='<div class="res-title">'+esc(F.rotulo)+(R.fim?' · leitura final':' · última leitura')+'</div>';
    H+='<div class="av-scroll"><table class="av-table"><thead><tr><th>Trat.</th><th>Dose</th><th>Ø médio (mm)</th><th>Crescimento (mm)</th><th>Inibição</th><th>IVCM</th><th>Taxa radial</th></tr></thead><tbody>';
    trats.forEach(function(t){
      var l=F.linhas.filter(function(x){ return x.tratId===t.id; })[0]||{}, pt=R.porTratamento[t.id]||{};
      H+='<tr'+(t.id===test?' style="font-weight:700"':'')+'><td class="av-tname">'+esc(t.id)+(t.id===test?' ●':'')+'</td><td>'+_bioDoseCel(trats,t)+'</td>'+
        '<td>'+_bioBR(l.diametro,1)+(l.dpDiametro!=null?' <small style="color:var(--gp-text-2,#7a877f)">± '+_bioBR(l.dpDiametro,1)+'</small>':'')+'</td>'+
        '<td>'+_bioBR(l.crescimento,1)+'</td><td>'+(t.id===test?'—':(l.inibicao==null?'—':_bioBR(l.inibicao,1)+'%'))+'</td>'+
        '<td>'+_bioBR(pt.ivcm,2)+'</td><td>'+(pt.taxa?_bioBR(pt.taxa.mmDia,2)+' mm/dia':'—')+'</td></tr>';
    });
    H+='</tbody></table></div>';
    H+='<div class="e-hint" style="margin:3px 0 0">Ø médio = média da cruz em cada placa. Crescimento = Ø − disco de '+_bioBR(P.discoMm,1)+' mm. Inibição = (testemunha − tratado) ÷ testemunha. IVCM = Σ(D − D anterior) ÷ dias.</div>';
  }
  if(R.leituras.length>1) H+='<div class="res-title">Crescimento da colônia × dias</div>'+_bioLinhaSvg(_bioSeries(R,trats,'diametro'), trats, test, {yMax:P.placaMm||90, yUnid:' mm', titulo:'Diâmetro médio da colônia por tratamento',
    ref:{y:P.placaMm, rot:'borda da placa'}, xTitulo:'dias após a repicagem', xRotulos:_bioXRotulos(R)});
  /* CE50 — curva de dose do motor sobre o crescimento (sem o disco) */
  if(ds.serie){
    var Lf=null; ds.leituras.forEach(function(L){ if(F && L.avId===F.avId) Lf=L; });
    var rel=Lf?_bioMotor(qid,sid,Lf.jobKey):null, a=rel&&rel.ok&&rel.analise;
    if(a && a.doses_efetivas_absolutas){
      var ce=_bioCE50(a);
      var un=ds.serie.unidade||'', cls=(ce&&ce.dose!=null)?BioensaioCore.classeEdgington(ce.dose, un):null;
      H+='<div class="res-title">CE50 <small style="opacity:.7">('+esc(F.rotulo)+' · curva log-logística sobre o crescimento)</small></div>';
      if(ce && ce.dose!=null){
        H+='<div style="font-size:12px;margin:2px 0 4px"><b>CE50 = '+_bioBR(ce.dose,4)+' '+esc(un)+'</b> <small style="color:var(--gp-text-2,#7a877f)">(IC 95% '+(ce.ic_inf!=null?_bioBR(ce.ic_inf,4)+'–'+_bioBR(ce.ic_sup,4):'não estimável')+')</small>'+
          (ce.extrapolado?' '+_bioChip('fora das concentrações testadas','alerta'):'')+'</div>';
        if(cls && cls.classe) H+=_bioChip(esc(cls.rotulo), cls.classe<=2?'ok':'alerta');
        else if(cls && cls.motivo) H+='<div class="e-hint">'+esc(cls.motivo)+'</div>';
      }else if(ce){
        H+='<div class="e-hint">CE50 não sai: '+esc(ce.motivo||'a curva não chega a 50% de redução')+'.</div>';
      }
      var curva=(a.curva||[]).map(function(q){ return {dose:q.dose, y:q.ajustado}; });
      H+=_bioDoseSvg(_bioPontosPlaca(Lf,trats,P), curva, {yMax:Math.max(P.placaMm||90, 1), yUnid:' mm', xTitulo:'concentração ('+un+', escala log)', marca:(ce&&ce.dose)?{dose:ce.dose, rot:'CE50 '+_bioBR(ce.dose,3)}:null});
      refs.push('edgington1971');
    }else if(Lf){
      H+='<div class="e-hint" style="margin:6px 0 0">'+(rel&&rel.ok===false?('CE50: '+esc(rel.erro||'a curva não fechou')):('CE50: '+_bioPendTxt(qid,sid)))+'</div>';
    }
  }else if(trats.length>2){
    /* Dizer POR QUE não saiu: o caso comum é a escada de um produto com um
       padrão ao lado, e a frase genérica fazia parecer que faltava dose. */
    var _prods={}, _ordP=[];
    (study.tratamentos||[]).forEach(function(t){
      if(!t||t.testemunha) return;
      var v=(typeof _calcNum==='function')?_calcNum(t.dose):parseFloat(String(t.dose||'').replace(',','.'));
      if(!(v>0)) return;
      var nm=String(t.produto||'').trim()||t.id, k=nm.toLowerCase();
      if(!_prods[k]){ _prods[k]={nome:nm, niv:{}}; _ordP.push(k); }
      _prods[k].niv[v]=1;
    });
    var _msg='CE50 aparece quando os tratamentos formam uma série de concentrações do mesmo produto (4 ou mais níveis positivos, mesma unidade).';
    if(_ordP.length>1){
      var _desc=_ordP.map(function(k){ var n=Object.keys(_prods[k].niv).length; return _prods[k].nome+' ('+n+' '+(n===1?'concentração':'concentrações')+')'; });
      _msg='Sem CE50: a curva pede um produto só, e este estudo tem '+_desc.join(', ')+'. A comparação entre os tratamentos continua valendo.';
    }
    H+='<div class="e-hint" style="margin:6px 0 0">'+esc(_msg)+'</div>';
  }
  return H;
}
function bioensaioPainelHtml(qid, sid, study){
  var ds=null; try{ ds=bioensaioDados(study,qid); }catch(e){ ds=null; }
  if(!ds) return '';
  var def=BioensaioCore.METODOS[ds.metodo];
  var H='<div class="sd-section" id="study-bioensaio"><div class="sd-section-title">'+esc(def.rotulo)+' <span style="font-weight:400;color:var(--gp-text-3,#8a948e)">· resultado automático</span></div>';
  var prot=bioensaioResumoTexto(study,qid);
  if(prot) H+='<div class="e-hint" style="margin:0 0 6px">Protocolo: '+esc(prot)+'</div>';
  if(ds.vazio){
    if(ds.cegamento) return H+'<div class="e-hint">Resultados ocultos enquanto houver leitura dupla em andamento.</div></div>';
    return H+'<div class="e-hint">As contas aparecem quando houver leitura com <b>'+(ds.metodo==='placa'?'Diâmetro da colônia (mm)':'Mortalidade (mortos/N)')+'</b>.</div></div>';
  }
  var R=BioensaioCore.resumo(ds), refs=(def.refs||[]).slice();
  (R.refs||[]).forEach(function(x){ refs.push(x.chave); });
  H+=(ds.metodo==='potter')?_bioPainelPotter(qid,sid,study,ds,R,refs):_bioPainelPlaca(qid,sid,study,ds,R,refs);
  if(R.avisos.length) H+='<ul style="margin:6px 0 0;padding-left:16px;font-size:10.5px;color:var(--ag-warn,#8a6d18);line-height:1.5">'+R.avisos.map(function(a){ return '<li>'+esc(a)+'</li>'; }).join('')+'</ul>';
  return H+_bioRefsHtml(refs)+'</div>';
}

/* ===== O BIOENSAIO NO LAUDO ==================================================
   O painel acima só existia na tela do estudo: o laudo exportado (Word, PDF,
   Markdown) levava as médias descritivas e o anexo e deixava de fora justamente
   o resultado do bioensaio — mortalidade com Abbott, validade da testemunha,
   TL50, CL50/CE50 e os gráficos. Aqui o mesmo resumo vira seções do laudo
   (tabelas em texto) e figuras (SVG autônomo, que o relatório desenha como
   imagem). Os números do motor vêm do que foi PRESERVADO no fechamento — ou do
   que já está calculado, se o estudo segue aberto: exportar não recalcula
   nada, e o que faltar sai dito como faltando, com o motivo. */
function bioensaioRelatorio(qid, study, analise, finalizado){
  var ds=null; try{ ds=bioensaioDados(study,qid); }catch(e){ ds=null; }
  if(!ds) return null;
  var def=BioensaioCore.METODOS[ds.metodo], P=ds.prot||{}, test=ds.testemunha, trats=ds.tratamentos, tit=def.rotulo;
  var res=(analise&&analise.results)||{}, noManifesto={}, refs=(def.refs||[]).slice(), secoes=[], figuras=[];
  ((analise&&analise.jobs)||[]).forEach(function(j){ noManifesto[j.jobKey]=1; });
  function motor(k){ return res[k]||null; }
  /* por que um número do motor não está no laudo — dito, e não em branco */
  function motivo(k){
    var rel=motor(k);
    if(rel&&rel.ok) return 'o motor não ajustou curva nesta leitura';
    if(rel) return rel.erro||'o motor estatístico não conseguiu calcular';
    if(!analise) return finalizado?'o fechamento deste estudo não preservou as análises do motor':'motor estatístico indisponível nesta versão';
    if(!noManifesto[k]) return 'leitura sem análise automática (repetições ou tratamentos insuficientes)';
    return finalizado?'não estava calculado no fechamento do estudo':'o motor estatístico ainda calculava quando o laudo foi gerado';
  }
  function n(x,c){ return _bioBR(x,c); }
  function nomeT(id){ return id+(id===test?' (testemunha)':''); }
  function figura(svg, legenda){
    if(!svg) return;
    var m=/width="(\d+)" height="(\d+)"/.exec(svg);
    figuras.push({svg:svg, legenda:legenda, largura:m?Number(m[1]):520, altura:m?Number(m[2]):240});
  }
  /* protocolo: o que foi declarado uma vez */
  var prot=[['Método', tit+' — '+def.descricao]];
  if(ds.metodo==='potter'){
    var dep=BioensaioCore.depositoPotter(P.pesoAntesG,P.pesoDepoisG,P.superficieCm||P.arenaDiametroCm);
    var al=(dep.mgCm2!=null)?BioensaioCore.depositoNoAlvo(dep.mgCm2,P.depositoAlvo,P.depositoTolPct):null;
    prot.push(['Organismo', (P.organismo||'Não registrado')+(P.estagio?' · '+P.estagio:'')]);
    prot.push(['Categoria', P.categoria==='inimigo'?'Inimigo natural (classes IOBC)':'Praga']);
    prot.push(['Indivíduos por arena', P.individuosPorArena!=null?n(P.individuosPorArena,0):'Não registrado']);
    prot.push(['Critério de morte', (P.criterio||'Não registrado')+(P.moribundoMorto?' · moribundo conta como morto':' · moribundo conta como vivo')]);
    prot.push(['Volume pulverizado', P.volumeMl!=null?n(P.volumeMl,2)+' mL':'Não registrado']);
    prot.push(['Pressão', P.pressaoKpa!=null?n(P.pressaoKpa,1)+' kPa':'Não registrada']);
    prot.push(['Depósito', dep.mgCm2==null?'Não pesado':(n(dep.mgCm2,2)+' mg/cm²'+(P.depositoAlvo?(' · alvo '+n(P.depositoAlvo,2)+' mg/cm² ± '+n(P.depositoTolPct,0)+'%'+(al?(al.dentro?' · dentro':' · fora ('+n(al.desvioPct,1)+'%)'):'')):''))]);
    prot.push(['Mortalidade máxima da testemunha', n(P.limiteTestemunha,0)+'%']);
  }else{
    prot.push(['Placa (diâmetro interno)', n(P.placaMm,0)+' mm']);
    prot.push(['Disco de micélio', P.discoMm!=null?n(P.discoMm,1)+' mm':'Não registrado']);
    prot.push(['Meio de cultura', P.meio||'Não registrado']);
    prot.push(['Temperatura', P.temperaturaC!=null?n(P.temperaturaC,1)+' °C':'Não registrada']);
    if(P.fotoperiodo) prot.push(['Fotoperíodo', P.fotoperiodo]);
    prot.push(['Isolado / espécie', P.isolado||'Não registrado']);
    prot.push(['Fim do ensaio', 'quando a testemunha chegar a '+n(P.bordaPct,0)+'% da placa']);
  }
  prot.push(['Variável lida', ds.variavel||'Nenhuma leitura ainda']);
  prot.push(['Testemunha', test||'Nenhum tratamento marcado']);
  if(ds.serie) prot.push(['Série de concentrações', ds.serie.niveis+' níveis ('+(ds.serie.unidade||'dose')+')']);
  secoes.push({title:tit+' · protocolo', text:'Declarado uma vez no protocolo do estudo. As contas a seguir são automáticas, cada uma com a sua referência.', headers:['Item','Registro'], rows:prot});
  if(ds.vazio){
    secoes.push({title:tit+' · resultados', text:'Sem leitura de '+(ds.metodo==='placa'?'diâmetro da colônia':'mortalidade (mortos/N)')+' registrada até a exportação.', headers:[], rows:[]});
  }else{
    var R=BioensaioCore.resumo(ds);
    (R.refs||[]).forEach(function(x){ refs.push(x.chave); });
    if(ds.metodo==='potter') _bioLaudoPotter(R);
    else _bioLaudoPlaca(R);
    if(R.avisos.length) secoes.push({title:tit+' · avisos', text:'Pontos a conferir antes de assinar o laudo.', headers:['Aviso'], rows:R.avisos.map(function(a){ return [a]; })});
  }
  var lista=BioensaioCore.refsDe(refs);
  if(lista.length) secoes.push({title:tit+' · referências', text:'Fontes das fórmulas e dos critérios usados nas seções do bioensaio (ABNT).', headers:['Referência'], rows:lista.map(function(r){ return [r.abnt]; })});
  return {versao:1, metodo:ds.metodo, titulo:tit, variavel:ds.variavel||'', secoes:secoes, figuras:figuras};

  function _bioLaudoPotter(R){
    var inimigo=(R.prot.categoria==='inimigo');
    var cab=['Leitura','Tratamento','Dose','Mortos / avaliados','Arenas','Mortalidade (%)','Eficácia Abbott (%)'].concat(inimigo?['Classe IOBC']:[]), linhas=[];
    R.leituras.forEach(function(L){
      var inval=(L.validade.estado==='invalido');
      trats.forEach(function(t){
        var l=L.linhas.filter(function(x){ return x.tratId===t.id; })[0]||{};
        var ef=(t.id===test)?'—':(l.abbott==null?'—':n(l.abbott,1)+(inval?' (leitura inválida)':''));
        linhas.push([L.rotulo, nomeT(t.id), t.doseTexto||'—', l.mortos!=null?(l.mortos+' / '+l.avaliados):'—', l.arenas||'—', l.mortalidade==null?'—':n(l.mortalidade,1), ef]
          .concat(inimigo?[(l.iobc&&t.id!==test&&!inval)?(l.iobc.classe+' · '+l.iobc.rotulo):'—']:[]));
      });
    });
    secoes.push({title:tit+' · mortalidade e eficácia', text:'Mortalidade = mortos ÷ avaliados, somados nas arenas. Eficácia = Abbott (1925) / Schneider-Orelli (1947): (tratado − testemunha) ÷ (100 − testemunha). '+
      'Leitura com a testemunha acima de '+n(R.prot.limiteTestemunha,0)+'% não sustenta eficácia (WHO, 2016) e sai marcada como inválida.'+
      (inimigo?' Classe IOBC de laboratório (Hassan, 1994; Sterk et al., 1999): 1 inócuo (< 30%), 2 levemente nocivo (30–79%), 3 moderadamente nocivo (80–99%), 4 nocivo (> 99%).':''),
      headers:cab, rows:linhas});
    secoes.push({title:tit+' · validade da testemunha', text:'Critério da WHO (2016): até 5% dispensa correção; acima disso a eficácia é corrigida por Abbott; acima do limite do protocolo a leitura é repetida.',
      headers:['Leitura','Mortalidade da testemunha (%)','Situação'], rows:R.leituras.map(function(L){ return [L.rotulo, n(L.testemunhaMort,1), L.validade.texto]; })});
    if(R.leituras.length>1){
      figura(_bioLinhaSvg(_bioSeries(R,trats,'mortalidade'), trats, test, {yMax:100, yUnid:'%', xRotulos:_bioXRotulos(R), arquivo:true}),
        'Mortalidade (%) por tratamento ao longo das leituras ('+R.leituras.map(function(L){ return L.rotulo; }).join(', ')+'). Linha tracejada: testemunha.');
      /* TL50 e TL90 — só quando o estudo tem o job de sobrevivência no tempo */
      var kT='__tempo__|'+ds.variavel;
      if(noManifesto[kT]||res[kT]){
        var tl=_bioTL50(motor(kT), study);
        if(tl && tl.linhas){
          secoes.push({title:tit+' · TL50 e TL90', text:'Tempo até 50% e 90% de mortalidade, da curva de sobrevivência de Kaplan & Meier (1958), interpolado entre leituras. "Não atingiu": o tratamento não chegou a essa mortalidade no período lido.'+
            (tl.logrank?(' Log-rank (Mantel, 1966)'+(tl.logrank.por_arena?', com a variação entre arenas no erro: F('+tl.logrank.gl+'; '+tl.logrank.gl_erro+') = '+n(tl.logrank.F,2):': χ²('+tl.logrank.gl+') = '+n(tl.logrank.qui2,2))+', p '+(tl.logrank.p<0.001?'< 0,001':'= '+n(tl.logrank.p,3))+(tl.logrank.significativo?' — as curvas de sobrevivência diferem.':' — sem diferença entre as curvas.')):''),
            headers:['Tratamento','TL50','TL90','Mortos / N'],
            rows:tl.linhas.map(function(l){ return [nomeT(l.tratId), l.lt50==null?'Não atingiu':n(l.lt50,1)+' '+tl.un, l.lt90==null?'Não atingiu':n(l.lt90,1)+' '+tl.un, l.mortes==null?'—':(l.mortes+' / '+l.n)]; })});
          refs.push('kaplanMeier1958','mantel1966');
        }else{
          secoes.push({title:tit+' · TL50 e TL90', text:'TL50 fora deste laudo: '+(tl&&tl.erro?tl.erro:motivo(kT))+'.', headers:[], rows:[]});
        }
      }
    }
    if(ds.serie){
      var linhasCL=[], ultimo=null;
      ds.leituras.forEach(function(L){
        var rel=motor(L.jobKey), a=rel&&rel.ok&&rel.analise;
        if(!a||!a.doses_letais){ linhasCL.push([L.rotulo, 'Fora do laudo: '+motivo(L.jobKey), '—', '—', '—']); return; }
        function cl(p){ var d=_bioDL(a,p); return d?(n(d.dose,3)+' ('+(d.ic_inf!=null?n(d.ic_inf,3)+'–'+n(d.ic_sup,3):'IC não estimável')+')'):'—'; }
        var rn=a.resposta_natural||{};
        linhasCL.push([L.rotulo, cl(0.5), cl(0.9), n(a.slope,2)+' ± '+n(a.slope_se,2),
          (a.p_qui_quadrado==null?'—':'χ² por repetição p = '+n(a.p_qui_quadrado,3))+(rn.metodo==='estimada'?' · C = '+n(100*rn.C,1)+'%':'')]);
        ultimo={rel:rel, L:L};
      });
      secoes.push({title:tit+' · CL50 e CL90', text:'Concentração letal em '+(ds.serie.unidade||'dose')+', com intervalo de confiança de 95% (Fieller), por máxima verossimilhança com a mortalidade natural da testemunha dentro do modelo (Robertson et al., 2007; Finney, 1971). C = resposta natural estimada.',
        headers:['Leitura','CL50 (IC 95%)','CL90 (IC 95%)','Inclinação ± EP','Aderência · resposta natural'], rows:linhasCL});
      if(ultimo){
        var a2=ultimo.rel.analise, c50=_bioDL(a2,0.5);
        figura(_bioDoseSvg(_bioPontosPotter(a2), _bioCurvaBinomial(ultimo.rel), {yMax:100, yUnid:'%', xTitulo:'concentração ('+(ds.serie.unidade||'dose')+', escala log)', marca:c50?{dose:c50.dose, rot:'CL50 '+n(c50.dose,3)}:null, arquivo:true}),
          'Curva de dose-resposta em '+ultimo.L.rotulo+': pontos = mortalidade observada em cada concentração; linha = modelo com a resposta natural da testemunha; tracejado = CL50.');
        refs.push('robertson2007','finney1971');
      }
    }
  }
  function _bioLaudoPlaca(R){
    var F=R.final;
    if(F){
      secoes.push({title:tit+' · '+(R.fim?'leitura final':'última leitura')+' ('+F.rotulo+')',
        text:(R.fim?R.fim.texto:'A testemunha ainda não chegou a '+n(P.bordaPct,0)+'% da placa: o ensaio segue e esta é a última leitura registrada.')+
          ' Ø médio = média da cruz em cada placa. Crescimento = Ø − disco de '+n(P.discoMm,1)+' mm. Inibição = (testemunha − tratado) ÷ testemunha, sobre o crescimento (Vincent, 1947). IVCM = Σ(D − D anterior) ÷ dias (Oliveira, 1991). Taxa radial = inclinação do raio no tempo.',
        headers:['Tratamento','Dose','Placas','Ø médio (mm)','DP (mm)','Crescimento (mm)','Inibição (%)','IVCM','Taxa radial (mm/dia)'],
        rows:trats.map(function(t){
          var l=F.linhas.filter(function(x){ return x.tratId===t.id; })[0]||{}, pt=R.porTratamento[t.id]||{};
          return [nomeT(t.id), t.doseTexto||'—', l.placas||'—', n(l.diametro,1), n(l.dpDiametro,1), n(l.crescimento,1), t.id===test?'—':n(l.inibicao,1), n(pt.ivcm,2), pt.taxa?n(pt.taxa.mmDia,2):'—'];
        })});
    }
    if(R.leituras.length>1){
      var todas=[];
      R.leituras.forEach(function(L){ trats.forEach(function(t){
        var l=L.linhas.filter(function(x){ return x.tratId===t.id; })[0]||{};
        todas.push([L.rotulo, nomeT(t.id), l.placas||'—', n(l.diametro,1), n(l.crescimento,1), t.id===test?'—':n(l.inibicao,1)]);
      }); });
      secoes.push({title:tit+' · todas as leituras', text:'Diâmetro médio, crescimento e inibição em cada leitura.', headers:['Leitura','Tratamento','Placas','Ø médio (mm)','Crescimento (mm)','Inibição (%)'], rows:todas});
      figura(_bioLinhaSvg(_bioSeries(R,trats,'diametro'), trats, test, {yMax:P.placaMm||90, yUnid:' mm', ref:{y:P.placaMm, rot:'borda da placa'}, xTitulo:'dias após a repicagem', xRotulos:_bioXRotulos(R), arquivo:true}),
        'Diâmetro médio da colônia (mm) por tratamento ao longo das leituras. Linha vermelha: borda da placa de '+n(P.placaMm,0)+' mm; tracejado preto: testemunha.');
    }
    if(ds.serie && F){
      var Lf=null; ds.leituras.forEach(function(L){ if(L.avId===F.avId) Lf=L; });
      if(Lf && (noManifesto[Lf.jobKey]||res[Lf.jobKey])){
        var rel=motor(Lf.jobKey), a=rel&&rel.ok&&rel.analise, ce=a?_bioCE50(a):null, un=ds.serie.unidade||'';
        if(a && a.doses_efetivas_absolutas){
          var linhasCE=[];
          if(ce && ce.dose!=null){
            var cls=BioensaioCore.classeEdgington(ce.dose, un);
            linhasCE.push(['CE50', n(ce.dose,4)+' '+un]);
            linhasCE.push(['IC 95%', ce.ic_inf!=null?(n(ce.ic_inf,4)+' a '+n(ce.ic_sup,4)+' '+un):'não estimável']);
            linhasCE.push(['Dentro das concentrações testadas', ce.extrapolado?'Não — extrapolada':'Sim']);
            linhasCE.push(['Classe (Edgington et al., 1971)', cls&&cls.classe?cls.rotulo:((cls&&cls.motivo)||'—')]);
          }else linhasCE.push(['CE50', 'não sai: '+((ce&&ce.motivo)||'a curva não chega a 50% de redução')]);
          secoes.push({title:tit+' · CE50 ('+F.rotulo+')', text:'Concentração que reduz à metade o crescimento da testemunha, pela curva log-logística de 4 parâmetros ajustada ao crescimento (Ø − disco).', headers:['Item','Resultado'], rows:linhasCE});
          figura(_bioDoseSvg(_bioPontosPlaca(Lf,trats,P), (a.curva||[]).map(function(q){ return {dose:q.dose, y:q.ajustado}; }),
            {yMax:Math.max(P.placaMm||90,1), yUnid:' mm', xTitulo:'concentração ('+un+', escala log)', marca:(ce&&ce.dose)?{dose:ce.dose, rot:'CE50 '+n(ce.dose,3)}:null, arquivo:true}),
            'Curva de dose em '+F.rotulo+': pontos = crescimento (Ø − disco) de cada placa; linha = curva log-logística; tracejado = CE50.');
          refs.push('edgington1971');
        }else{
          secoes.push({title:tit+' · CE50', text:'CE50 fora deste laudo: '+motivo(Lf.jobKey)+'.', headers:[], rows:[]});
        }
      }
    }
  }
}
