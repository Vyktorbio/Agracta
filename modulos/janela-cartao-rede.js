/* AGRACTA — JANELA NO CARTÃO DA AVALIAÇÃO E FRASE DE ERRO DE REDE
 *
 * Tirado do app.js na versão 540, sem mudar o corpo de nenhuma função.
 * Aqui moram: o bloco da janela ambiental no cartão da avaliação (nasce
 * fechado como um resumo de uma linha), buscar a janela na estação, e a
 * frase que traduz "Failed to fetch" para o que a pessoa no campo precisa
 * ouvir.
 *
 * A linha window._msgRede=_msgRede continua no app.js.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho nem a nuvem.
 */
/* Bloco da janela no cartão da avaliação. Nasce fechado como um resumo de uma linha:
   a leitura de relance é "14 dias, 72 mm, média 24,6" — o resto se abre. */
function janelaBlocoHtml(qid, sid, av){
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  if(!study) return '';
  var j=janelaDaAvaliacao(av);
  var chave=_janelaChave(qid,sid,av.id);
  var estado=_janelaEstado[chave];

  if(!j){
    var ap=janelaAplicacaoAnterior(study, av);
    if(!ap || ap.data===av.data) return '';   /* sem intervalo, não há o que oferecer */
    if(estado==='buscando') return '<div class="jan-linha">Montando a janela ambiental…</div>';
    return '<div class="jan-linha">'+
      '<button class="jan-btn" onclick="janelaBuscar(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',\''+_jsArg(av.id)+'\')">'+
      'Ambiente desde a aplicação de '+esc(isoToBR(ap.data)||ap.data)+'</button>'+
      (estado==='erro'?'<span class="jan-erro">falhou na última tentativa</span>':'')+'</div>';
  }

  var h='<div class="jan-bloco"><div class="jan-t">Ambiente entre a aplicação de '+
        esc(isoToBR(j.de)||j.de)+' e esta avaliação</div>'+
        '<div class="jan-resumo">'+esc(janelaResumo(j))+'</div>';
  var det=[];
  if(j.tempMin!=null) det.push('mín '+String(j.tempMin).replace('.',',')+' °C');
  if(j.urMedia!=null) det.push('UR média '+String(j.urMedia).replace('.',',')+'%');
  if(j.rajadaMax!=null) det.push('rajada máx '+String(j.rajadaMax).replace('.',',')+' km/h');
  if(j.radiacaoMedia!=null) det.push('radiação média '+String(j.radiacaoMedia).replace('.',',')+' W/m²');
  if(det.length) h+='<div class="jan-det">'+esc(det.join(' · '))+'</div>';
  /* Graus-dia e estresse do intervalo, do dia a dia gravado (modulos/graus-dia.js). */
  try{ if(typeof grausDiaJanelaHtml==='function') h+=grausDiaJanelaHtml(qid, sid, j); }catch(e){}
  var cob=janelaCobertura(j);
  if(cob) h+='<div class="jan-cob">⚠ '+esc(cob)+'</div>';
  h+='<div class="jan-pe">'+esc((j.fonte==='ecowitt-historico'?'Estação ':'')+'· lido em '+
     (function(){ try{ return new Date(j.ts).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}); }catch(e){ return j.iso; } })())+
     '<button class="jan-btn mini" onclick="janelaBuscar(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\',\''+_jsArg(av.id)+'\',1)">reconsultar</button></div>';
  return h+'</div>';
}

function janelaBuscar(qid, sid, avid, forcar){
  var study=(data[qid]&&(data[qid].estudos||[]).filter(function(s){return s.id===sid;})[0])||null;
  var av=study&&(study.avaliacoes||[]).filter(function(a){return a.id===avid;})[0];
  if(!av) return;
  _janelaEstado[_janelaChave(qid,sid,avid)]='buscando';
  try{ openStudyDetail(qid,sid); }catch(e){}
  consultarJanela(qid, sid, av, !!forcar, function(r){
    if(r&&r.erro && typeof _stxToast==='function') _stxToast(r.erro);
    try{ openStudyDetail(qid,sid); }catch(e){}
  });
}


/* Solo da quadra, análise de solo, calagem, recomendação e a camada de solo no
   mapa moram em modulos/solo.js, carregado antes deste arquivo. */

/* A chuva depois da aplicação mora em modulos/janela-ambiental.js. */

/* O banco de itens e doses, os lotes, o histórico entre ensaios, o Agrofit no cadastro
   e a migração dos produtos digitados moram em modulos/itens.js. */

/* Os dois avaliadores (leitura dupla, consolidação e concordância) moram em
   modulos/avaliacao-conferencia.js. */

/* A janela ambiental entre a aplicação e a avaliação mora em modulos/janela-ambiental.js. */


/* "Failed to fetch" é o que o navegador diz quando não há rede (ou o servidor
   não atende), em inglês e sem dizer o que fazer (uso 2, #2, #66). Traduz para
   o que a pessoa no campo precisa ouvir; outros erros passam como estão. */
function _msgRede(err, oque){
  var m=String((err&&err.message)||err||'');
  var semRede=(typeof navigator!=='undefined'&&navigator.onLine===false);
  if(semRede || /failed to fetch|networkerror|load failed|network request failed|err_internet|err_network/i.test(m))
    return (semRede?'Sem internet':'Servidor sem resposta')+(oque?(' — '+oque):'')+'. '+(semRede?'Tente de novo quando houver sinal.':'Confira a internet e tente de novo em instantes.');
  return m||'Não foi possível concluir.';
}
