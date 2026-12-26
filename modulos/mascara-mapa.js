/* AGRACTA — MAPA: MÁSCARA DAS QUADRAS (A COR DIZ O ESTADO DO LANÇAMENTO)
 *
 * Tirado do app.js na versão 529, sem mudar o corpo de nenhuma função.
 * Aqui moram: a contagem do que já foi lançado em cada quadra, os prazos, o
 * andamento, o estilo da máscara, o liga e desliga, o painel com a legenda e
 * o controle que desliza a opacidade sem redesenhar o mapa.
 *
 * A regulagem do aparelho (MASCARA_OPAC_KEY, MASCARA_OPAC_MAX e mascaraOpac)
 * continua no app.js, porque lê o aparelho ao carregar.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ============ MÁSCARA DAS QUADRAS — a cor diz o estado do lançamento ============
   O mapa pintava a cor da CULTURA. Saber que a quadra é de soja, olhando o
   mapa, é informação que o rótulo já dá; o que o rótulo não dava é onde falta
   trabalho. A máscara passa a responder isso, com o mesmo vocabulário do
   croqui da avaliação: pendente, parcial, concluída.

   Quem classifica é o motor puro (vendor/mascara-core.js); aqui só se conta,
   lendo o MESMO lugar de onde a grade de avaliação lê (_avNota por parcela e
   variável). Sem o motor carregado, o mapa volta à cor da cultura — a máscara
   é leitura, e leitura que falta não pode apagar a quadra da tela. */
function _mascaraContagem(qid){
  var out={done:0,partial:0,empty:0};
  var estudos=((data[qid]||{}).estudos)||[];
  for(var i=0;i<estudos.length;i++){
    var st=(typeof normalizeStudy==='function')?normalizeStudy(estudos[i]):estudos[i];
    if(!st) continue;
    var avs=st.avaliacoes||[], rows=_avRowsForStudy(st,false);
    if(!avs.length||!rows.length) continue;
    /* ESTUDO FINALIZADO NÃO ENTRA NA CONTA — nem como pendente, nem como
       concluído. Ele já contou como 'done', e o efeito era uma quadra onde só
       há ensaio encerrado sair VERDE, como se estivesse toda avaliada e em dia.
       Verde é o fim de um trabalho, não a ausência dele: a quadra sem nada
       rodando tem de parecer o que é — fora de estudo, como as que nunca
       tiveram um. As lacunas que ficaram também não são trabalho pendente, e
       pintá-las de amarelo para sempre ensinaria a ignorar o amarelo. */
    if((typeof estudoFinalizado==='function')&&estudoFinalizado(st)) continue;
    for(var r=0;r<rows.length;r++){
      var previstos=0, lancados=0, iniciados=0;
      for(var a=0;a<avs.length;a++){
        /* parcela perdida a partir da data desta avaliação: fora da conta, como no
           croqui e em AvaliacaoCore.avaliacao. Antes a quadra nunca ficava verde
           (achados do Antigravity, 23/12). */
        if(AvaliacaoCore.perdida && AvaliacaoCore.perdida(st,rows[r],avs[a])) continue;
        var fonte=AvaliacaoCore.esquema(st,avs[a]);
        var progresso=AvaliacaoCore.parcela(fonte,rows[r],fonte.variaveis);
        previstos+=progresso.total; lancados+=progresso.filled; iniciados+=progresso.started;
      }
      if(!previstos) continue;
      var chave=lancados===previstos?'done':iniciados?'partial':'empty';
      if(chave) out[chave]++;
    }
  }
  return out;
}
/* Estilo da máscara de uma quadra. Devolve null quando o motor não carregou,
   e aí render() mantém o comportamento antigo. */
/* A cor da quadra mostra execução real, derivada dos dados sincronizados.
   Prazos e atrasos continuam na agenda e nos alertas; não mudam o progresso. */
var _mascaraPrazoCache=null;
function _mascaraPrazos(){
  if(_mascaraPrazoCache) return _mascaraPrazoCache;
  var m={};
  try{ allUpcomingEvents(4).forEach(function(e){ if(m[e.qid]==null||e.diff<m[e.qid]) m[e.qid]=e.diff; }); }catch(e){}
  return (_mascaraPrazoCache=m);
}
function _mascaraAndamento(qid){
  var estudos=((data[qid]||{}).estudos)||[], ativos=estudosAtivos(qid), c=_mascaraContagem(qid);
  var aplicado=0, previsto=0;
  ativos.forEach(function(st){
    previsto+=Math.max(1,parseInt(st.numAplicacoes)||1);
    aplicado+=Math.min(Math.max(1,parseInt(st.numAplicacoes)||1),(st.aplicacoes||[]).filter(function(ap){return ap&&ap.data;}).length);
  });
  return {temEstudo:ativos.length>0,
    temFinalizado:estudos.some(function(st){return estudoFinalizado(st);}),
    iniciado:aplicado>0||c.done>0||c.partial>0,
    coletaCompleta:ativos.length>0&&aplicado>=previsto&&c.done>0&&!c.partial&&!c.empty&&
      ativos.every(function(st){return AvaliacaoCore.estudo(st).complete;})};
}
function _mascaraEstilo(qid,selecionada){
  if(typeof MascaraCore!=='object'||!MascaraCore) return null;
  try{
    return MascaraCore.estilo(MascaraCore.estadoAndamento(_mascaraAndamento(qid),{selecionada:!!selecionada}));
  }
  catch(e){ return null; }
}

/* As quadras pintadas pela máscara, para o controle deslizar sem redesenhar o
   mapa inteiro a cada pixel: render() refaz polígono, rótulo, nota e croqui, e
   fazer isso a cada evento do controle engasga o dedo no aparelho. Aqui só se
   troca o preenchimento do que já está na tela. */
var _mascaraPolys=[];
/* O preenchimento que ESTE polígono deve ter agora. O realce do ponteiro soma
   a partir daqui, e o mouseout volta para cá: guardar o número calculado no
   fecho deixaria o realce devolvendo a opacidade de antes do ajuste. */
function _mascaraFill(poly){
  var base=(poly&&poly._mfBase!=null)?poly._mfBase:0.26;
  /* Teto em 1, o máximo que um preenchimento pode ter. Era 0,95, um resto de
     quando o controle só descia: uma reserva para o satélite nunca sumir de
     todo. Com o controle subindo a pedido de quem olha, essa reserva virava
     teimosia — quem pede tinta no talo está dizendo que ali quer ler estado,
     não imagem, e é uma escolha que se desfaz arrastando de volta. */
  return poly&&poly._mfMask?Math.max(0,Math.min(1,base*mascaraOpac)):base;
}
/* O PAINEL. Mora no mesmo lugar e na mesma folha do painel de índices (o
   .ndvi-panel), porque é o mesmo gesto — abrir pelo menu do mapa, deslizar,
   fechar — e inventar uma caixa nova para ele só acrescentaria um vocabulário
   a mais para a mesma coisa.

   A LEGENDA MOSTRA O AJUSTE ACONTECENDO. Sem ela, para ver o efeito era
   preciso fechar o painel e procurar uma quadra de cada estado na tela; com
   ela, as quatro cores da máscara estão ali do lado do controle, pintadas com
   a opacidade do momento, sobre o mesmo verde escuro do satélite. */
function toggleMascara(force){
  var p=document.getElementById('mascaraPanel');
  var aberto=p&&p.style.display==='block';
  var quer=(force!==undefined)?!!force:!aberto;
  if(!quer){ if(p) p.style.display='none'; return; }
  buildMascaraPanel();
}
function _mascaraPct(){ return mascaraPct(); }
function buildMascaraPanel(){
  var p=document.getElementById('mascaraPanel');
  if(!p){ p=document.createElement('div'); p.id='mascaraPanel'; p.className='ndvi-panel'; document.body.appendChild(p); }
  /* Os três painéis do menu do mapa dividem o mesmo canto da tela. Abrir um
     esconde os outros — esconder é só a vista: o NDVI que estava ligado
     continua ligado no mapa, e tocar no índice de novo traz o painel de volta. */
  var _np=document.getElementById('ndviPanel'); if(_np) _np.style.display='none';
  var _cp=document.getElementById('climaPanel'); if(_cp) _cp.style.display='none';
  p.innerHTML='<div class="gr-head"><div class="gr-title">'+ic('contrast',14)+' MÁSCARA DAS QUADRAS</div>'+
      '<button class="gr-x" onclick="toggleMascara(false)" aria-label="Fechar" title="Fechar">×</button></div>'+
    '<div class="masc-sub">Cor por cima do satélite, dentro das quadras.</div>'+
    '<label class="gr-ctl"><span>Opacidade</span>'+
      '<input type="range" id="mascOpacRange" min="0" max="100" step="5" value="'+mascaraPct()+'" '+
      'oninput="mascaraSetOpacPct(this.value)" aria-label="Opacidade da máscara das quadras">'+
      '<b id="mascOpacVal" class="masc-val">'+_mascaraPct()+'%</b></label>'+
    _mascaraLegendaHtml()+
    '<div class="masc-zero">Em 0% fica só o contorno da quadra — o toque para abrir a ficha continua funcionando. Em 100% a quadra fica sólida.</div>'+
    '<button class="ndvi-clear-btn" onclick="mascaraSetOpacPct(mascaraPctPadrao());buildMascaraPanel()">'+ic('refresh',14)+' Voltar ao padrão ('+mascaraPctPadrao()+'%)</button>';
  p.style.display='block';
}
/* As cores saem do motor (MascaraCore.CORES), não de uma cópia à mão: uma
   segunda tabela aqui sairia do lugar assim que a primeira mudasse. */
function _mascaraLegendaHtml(){
  if(typeof MascaraCore!=='object'||!MascaraCore||!MascaraCore.CORES) return '';
  var ordem=MascaraCore.ORDEM_ANDAMENTO||['pendente','parcial','avaliada','fora'], C=MascaraCore.CORES, h='';
  for(var i=0;i<ordem.length;i++){
    var c=C[ordem[i]]; if(!c) continue;
    h+='<div class="masc-item"><i class="masc-sw" data-base="'+c.preenchimento+'" data-cor="'+c.cor+'" '+
       'style="background:'+_mascaraSwBg(c.cor,c.preenchimento)+'"></i>'+
       '<span>'+esc(c.rotulo)+'</span></div>';
  }
  return '<div class="masc-leg">'+h+'</div>';
}
/* A amostra é um quadradinho chapado sobre o fundo do painel, não um polígono
   sobre o satélite: o preenchimento vira alfa do fundo dela.

   O ALFA VAI NO FUNDO, NÃO NA OPACIDADE DO ELEMENTO. Com opacity a borda
   desbotava junto, e em 0% a legenda inteira sumia — uma fileira de rótulos
   sem nada ao lado, parecendo defeito. Com o alfa no fundo, a borda fica, e em
   0% restam quatro quadradinhos vazios: exatamente o que o mapa mostra nessa
   posição, que é só o contorno da quadra. */
function _mascaraSwBg(cor,base){
  var m=/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(cor||''));
  /* O alfa da amostra é o MESMO preenchimento que a quadra vai ter no mapa —
     agora que a régua mede opacidade de verdade, normalizar por 0,50 faria a
     legenda mostrar o dobro do que o mapa pinta. */
  var a=Math.max(0,Math.min(1,base*mascaraOpac));
  if(!m) return 'rgba(154,160,166,'+a.toFixed(3)+')';
  return 'rgba('+parseInt(m[1],16)+','+parseInt(m[2],16)+','+parseInt(m[3],16)+','+a.toFixed(3)+')';
}
/* Chamado a cada passo do controle: troca o número e repinta as amostras sem
   remontar o painel (remontar no oninput derruba o foco do controle e trava o
   arrasto no meio). */
function _mascaraPainelValor(){
  var v=document.getElementById('mascOpacVal'); if(v) v.textContent=_mascaraPct()+'%';
  var sw=document.querySelectorAll('#mascaraPanel .masc-sw');
  for(var i=0;i<sw.length;i++){
    var base=parseFloat(sw[i].getAttribute('data-base'));
    if(isFinite(base)) sw[i].style.background=_mascaraSwBg(sw[i].getAttribute('data-cor'),base);
  }
}
/* O NÚMERO NA TELA É A OPACIDADE, NÃO UMA PORCENTAGEM DO PADRÃO.
   Relato de uso: "de 0 a 200%, mas podemos trocar pra mostrar 100% lá".

   Está certo: 200% não é número de opacidade. O curso do controle continua o
   mesmo — de nada até a máscara sólida — só a régua que o mede muda de escala,
   e passa a medir a coisa certa. Como os estados de trabalho nascem em 0,50, o
   fator vezes 0,50 dá justamente o número que aparece dividido por cem:

     mostra    0%      50%           100%
     fator     0       1             2
     pendente  0,00    0,50          1,00   <- some/sólida

   O padrão de fábrica é 30% (fator 0,6).
   Ou seja, o que se lê na régua É o preenchimento da quadra que tem trabalho.
   "Fora do estudo" continua sendo a fração dela (32% do que estiver ali), que
   é o que o fator existe para preservar.

   O que está GUARDADO no aparelho continua sendo o fator, de propósito: quem
   já tinha regulado não pode ter o ajuste relido como outro número. */
function mascaraPct(){ return Math.round(mascaraOpac*100/MASCARA_OPAC_MAX); }
function mascaraPctPadrao(){ return Math.round(MASCARA_OPAC_PADRAO*100/MASCARA_OPAC_MAX); }
function mascaraSetOpacPct(p){
  var n=parseFloat(p);
  if(!isFinite(n)) return;
  mascaraSetOpac(Math.max(0,Math.min(100,n))*MASCARA_OPAC_MAX/100);
}
function mascaraSetOpac(v){
  var n=parseFloat(v);
  if(!isFinite(n)) return;
  mascaraOpac=Math.max(0,Math.min(MASCARA_OPAC_MAX,n));
  try{ localStorage.setItem(MASCARA_OPAC_KEY,String(mascaraOpac)); }catch(e){}
  for(var i=0;i<_mascaraPolys.length;i++){
    var q=_mascaraPolys[i];
    try{ q.setStyle({fillOpacity:_mascaraFill(q)}); }catch(e){}
  }
  _mascaraPainelValor();
}
