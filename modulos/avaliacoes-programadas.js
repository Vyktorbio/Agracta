/* AGRACTA — AVALIAÇÕES PROGRAMADAS PELO PROTOCOLO (CADASTRO DO ESTUDO)
 *
 * Tirado do app.js na versão 515, sem mudar o corpo de nenhuma função.
 * Aqui moram: ler a lista de momentos misturando horas e dias ("2h, 1d,
 * 2d"), o instante de cada momento a partir da data e da hora zero,
 * gerar as avaliações do estudo (por momentos ou por 1ª data + intervalo +
 * número de vezes, sem repetir data já existente) e o de→para dos
 * tratamentos que vai para a trilha quando o protocolo muda.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho nem a nuvem.
 */
/* Gera datas de avaliação a partir do protocolo (1ª data + a cada X dias + N vezes).
   Aditivo por data; reprograma só os placeholders auto AINDA vazios (não apaga avaliação com dados). */
/* Lista de momentos, MISTURANDO unidades: "2h, 1d, 2d, 3d".
   É assim que o choque é lido de verdade — knockdown 2 horas depois e, a partir
   daí, leitura diária. Forçar a agenda inteira em horas ou inteira em dias
   obrigava a escrever "48, 72" para dizer "2 e 3 dias", e o eixo saía em horas.

   Sufixo: h/hat = horas; d/dat/dia = dias. Número solto usa a unidade padrão do
   estudo. Separadores: vírgula, ponto e vírgula ou espaço. MEIA HORA COM PONTO
   ("0.5h"), porque a vírgula aqui separa um momento do outro. */
function _parseMomentos(txt, unidadePadrao){
  var padrao=(unidadePadrao==='horas')?'HAT':'DAT';
  var vistos={}, out=[];
  /* "2 hat" e "1 dia" são a mesma coisa que "2hat" e "1dia" — sem colar o
     sufixo antes de separar, o espaço no meio jogava a unidade fora e a leitura
     virava a unidade padrão, calada. */
  String(txt||'')
    .replace(/(\d)\s+(h|hat|hs|horas?|d|dat|daa|dias?)\b/gi, '$1$2')
    .split(/[;,\s]+/).forEach(function(tok){
    if(!tok) return;
    var m=String(tok).match(/^(\d+(?:\.\d+)?)\s*(h|hat|hs|hora|horas|d|dat|daa|dia|dias)?$/i);
    if(!m) return;
    var v=parseFloat(m[1]); if(!isFinite(v)||v<0) return;
    var u=padrao;
    if(m[2]) u=/^(h|hat|hs|hora|horas)$/i.test(m[2])?'HAT':'DAT';
    if(u==='HAT' && v>8760) return;
    if(u==='DAT' && v>365) return;
    var k=u+':'+v; if(vistos[k]) return; vistos[k]=1;
    out.push({valor:v, unidade:u, dias:(u==='HAT'?v/24:v)});
  });
  return out.sort(function(a,b){ return a.dias-b.dias; });
}
/* Instante = dia do tratamento + hora zero + o deslocamento do momento. */
function _instanteMomento(dataISO, hora0, mom){
  var hora=(hora0&&/^\d{1,2}:\d{2}/.test(hora0))?hora0.slice(0,5):'08:00';
  if(/^\d:\d{2}$/.test(hora))hora='0'+hora;
  var base=_agLocalEpoch(String(dataISO),hora); if(!isFinite(base))return null;
  var p=_agDateParts(base+mom.dias*86400000); if(!p)return null;
  return { data:p.year+'-'+p.month+'-'+p.day, hora:p.hour+':'+p.minute };
}
/* BANCADA: uma avaliação por MOMENTO, não por data.
   O gerador de campo indexa por data — assim 2, 12 e 24 HAT viram uma só,
   porque as três caem no mesmo dia. Aqui a chave é o momento, e cada avaliação
   nasce com momento:{valor,unidade} preenchido, que é o que o gráfico, a
   deduplicação e o eixo do tempo consomem. */
function _gerarAvalMomentos(s){
  var start=s.avalInicio||s.dataInicio; if(!start) return 0;
  var moms=_parseMomentos(s.avalMomentos, s.avalUnidade); if(!moms.length) return 0;
  var tem={}, ids=new Set();
  s.avaliacoes.forEach(function(a){
    if(a) ids.add(a.id);
    var m=a&&a.momento;
    if(m&&(m.unidade==='HAT'||m.unidade==='DAT')) tem[m.unidade+':'+m.valor]=true;
  });
  var add=0;
  moms.forEach(function(mo){
    var k=mo.unidade+':'+mo.valor;
    if(tem[k]) return;
    var q=_instanteMomento(start, s.avalHora0, mo); if(!q) return;
    /* id determinístico pelo MOMENTO: dois aparelhos geram o mesmo id e o merge não duplica */
    var _avid='auto_'+mo.unidade.toLowerCase()+String(mo.valor).replace('.','_');
    /* A leitura pode ter mudado de data ou momento sem perder o ID original. */
    if(ids.has(_avid)) return;
    ids.add(_avid);
    if(s._deletedAvaliacoes) delete s._deletedAvaliacoes[_avid];
    s.avaliacoes.push({id:_avid, data:q.data, hora:q.hora, momento:{valor:mo.valor, unidade:mo.unidade},
      tipo:'', bbch:'', obs:'', variaveis:[], tipos:{}, notas:{}, auto:true, _ts:_agoraTS()});
    tem[k]=true; add++;
  });
  return add;
}
/* QUEM PODE TIRAR PREVISTA. Tirar uma avaliação que já está na nuvem é
   "excluir" para o banco, e a regra pede o papel (supervisor, por padrão).
   O técnico que mudava a data de início ou o intervalo tinha o envio inteiro
   recusado, e o aparelho ficava tentando de novo sem subir mais nada
   (revisão 20/12). Sem o papel, as previstas vazias antigas ficam; as novas
   entram ao lado e quem pode excluir tira as que sobraram. */
function _podeTirarPrevistas(){
  /* Sem sessão não há envio ao banco: nada a recusar. */
  try{ if(!window._authUser) return true; }catch(e){}
  try{ if(window.AgractaPapeis && typeof window.AgractaPapeis.permite==='function') return !!window.AgractaPapeis.permite('excluir').ok; }catch(e){ return false; }
  return true;
}
function gerarAvaliacoesAuto(s){
  if(!s) return 0;
  if(!Array.isArray(s.avaliacoes)) s.avaliacoes=[];
  var _tirados=[], _pode=(typeof _podeTirarPrevistas==='function')?_podeTirarPrevistas():true;
  s.avaliacoes=s.avaliacoes.filter(function(a){
    /* Um registro parcial pode ter leituras mesmo sem a lista de variáveis.
       Não remover nem propagar exclusão, inclusive quando a nota é zero. */
    var vazio=(!a.variaveis||!a.variaveis.length)&&!a.obs&&!a.tipo&&!a.bbch&&
      !a.carimbo&&!a.assinatura&&!a.duplaLeitura&&
      ![a.notas,a.bruto,a.notasMeta,a.avaliadores,a.varcfg,a.tipos].some(function(m){
        return m && Object.keys(m).length>0;
      });
    if(a.auto && vazio && _pode){ if(a.id) _tirados.push(a); return false; }
    return true;
  });
  var add=_gerarAvaliacoesAutoGrade(s);
  /* LÁPIDE das previstas vazias que saíram da agenda. Sem ela, a cópia da nuvem
     (que ainda tem as previstas da agenda antiga) as trazia de volta no merge por
     id. As regeradas com o mesmo id já tiveram a lápide limpa no gerador.
     O carimbo é o _ts da própria prevista, não a hora atual: a lápide derruba só
     a cópia que este aparelho viu vazia. Se outro aparelho preencheu a mesma
     prevista sem sinal, a edição dele (_ts maior) sobrevive — o dado não some. */
  if(_tirados.length){
    var _ficou={}; s.avaliacoes.forEach(function(a){ if(a&&a.id) _ficou[a.id]=1; });
    _tirados.forEach(function(a){
      if(_ficou[a.id]) return;
      if(!s._deletedAvaliacoes||typeof s._deletedAvaliacoes!=='object') s._deletedAvaliacoes={};
      var t=Math.max(Number(a._ts)||0,1);
      if(!((Number(s._deletedAvaliacoes[a.id])||0)>=t)) s._deletedAvaliacoes[a.id]=t;
    });
  }
  return add;
}
function _gerarAvaliacoesAutoGrade(s){
  /* Bancada programa por LISTA DE MOMENTOS — em horas (2, 12, 24, 36, 72) ou em
     dias (1, 3, 7), que também não são regulares ali. A grade "a cada X" é do
     campo. Sem lista escrita, cai na grade, para não travar quem já usava. */
  if(_parseMomentos(s.avalMomentos, s.avalUnidade).length) return _gerarAvalMomentos(s);
  var start=s.avalInicio||s.dataInicio, iv=parseInt(s.avalIntervalo)||0, n=parseInt(s.avalNum)||0;
  if(!start||n<=0) return 0;
  /* Agenda reancorada na 1ª aplicação real (campo-inteligente.js): as previstas
     andam junto. Sem isto, salvar o estudo recriaria as datas antigas. */
  var _desl=parseInt(s.avalDeslocamento)||0;
  if(_desl) start=_isoShift(start,_desl);
  var temData={}, ids=new Set();
  s.avaliacoes.forEach(function(a){ ids.add(a.id); if(a.data) temData[a.data]=true; });
  var add=0;
  for(var i=0;i<n;i++){
    var d=(iv>0)?_isoShift(start,i*iv):start;
    /* avaliação já feita na data ORIGINAL do horário cobre o horário deslocado */
    if(temData[d]||(_desl&&temData[_isoShift(d,-_desl)])) continue;
    var _avid='auto_'+d;
    /* o id é determinístico por data, então ele SEMPRE colide com uma exclusão anterior da
       mesma data. Limpa a lápide local e carimba _ts para o merge saber que esta é nova. */
    /* A leitura pode ter mudado de data ou momento sem perder o ID original. */
    if(ids.has(_avid)) continue;
    ids.add(_avid);
    if(s._deletedAvaliacoes) delete s._deletedAvaliacoes[_avid];
    s.avaliacoes.push({id:_avid,data:d,tipo:'',bbch:'',obs:'',variaveis:[],tipos:{},notas:{},auto:true,_ts:_agoraTS()}); /* id determinístico por data: 2 aparelhos geram o MESMO id -> o merge não duplica */
    temData[d]=true; add++;
  }
  return add;
}
/* De→para de tratamentos para a trilha: "Tratamentos/Protocolo modificados" não
   dizia o que mudou, e é justamente a mudança de dose que se quer reler depois. */
function _tratDiferencas(antes, depois){
  antes=antes||[]; depois=depois||[];
  var out=[], porId={};
  antes.forEach(function(t,i){ if(t) porId[t.id||('#'+i)]=t; });
  var vistos={};
  depois.forEach(function(t,i){
    if(!t) return; var id=t.id||('#'+i); vistos[id]=1;
    var a=porId[id];
    if(!a){ out.push(id+' incluído ('+(t.produto||'—')+' '+(t.dose||'')+')'); return; }
    /* Volume de calda, testemunha, veículo e o método de aplicação (que mora em
       t.aplicacao.metodo) também contam: mudados depois da aplicação passavam
       como "detalhes internos", sem motivo pedido. */
    function _cmp(x){ return x==null?'':(typeof x==='boolean'?(x?'sim':'não'):String(x)); }
    var _metA=(a.aplicacao&&a.aplicacao.metodo)||a.metodo, _metD=(t.aplicacao&&t.aplicacao.metodo)||t.metodo;
    [['produto','produto'],['dose','dose'],['nome','nome'],['momento','momento'],['obs','obs'],['volume','volume de calda'],['veiculo','veículo'],['testemunha','testemunha']].forEach(function(c){
      var va=_cmp(a[c[0]]), vd=_cmp(t[c[0]]);
      if(c[0]==='testemunha'){ va=a.testemunha?'sim':'não'; vd=t.testemunha?'sim':'não'; }
      if(va!==vd) out.push(id+' '+c[1]+': "'+(va||'—')+'" → "'+(vd||'—')+'"');
    });
    if(_cmp(_metA)!==_cmp(_metD)) out.push(id+' método: "'+(_cmp(_metA)||'—')+'" → "'+(_cmp(_metD)||'—')+'"');
    var ra=JSON.stringify(a.componentes||a.receita||null), rd=JSON.stringify(t.componentes||t.receita||null);
    if(ra!==rd && String(a.dose||'')===String(t.dose||'')) out.push(id+' receita alterada');
  });
  Object.keys(porId).forEach(function(id){ if(!vistos[id]) out.push(id+' removido ('+(porId[id].produto||'—')+')'); });
  return out;
}
