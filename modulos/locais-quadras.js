/* AGRACTA — LOCAIS E TIPO DA QUADRA
 *
 * Tirado do app.js na versão 532, sem mudar o corpo de nenhuma função.
 * Aqui moram: os locais georreferenciados (carregar e salvar no aparelho, os
 * carimbos que fazem a edição mais nova vencer na mescla, os locais criados
 * sozinhos e sem uso), o local ativo e como ele é resolvido quando o id some
 * (pelo nome salvo, pela evidência das quadras), voar até o local, os nomes
 * das quadras e o tipo da quadra (campo ou laboratório, com as áreas do lab).
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ===== LOCAIS — múltiplos locais georreferenciados (mundo todo) ===== */
var LOCAIS_KEY="iracema-locais-v1", QLOCAL_KEY="iracema-qlocal-v1", LOCAL_ATIVO_KEY="iracema-local-ativo", QNOME_KEY="iracema-qnome-v1";
/* A preferencia de lugar guardava so o ID -- e o id e justamente a parte
   INSTAVEL desta base: local recriado ganha id novo, duplicata fundida faz o
   id perdedor desaparecer, e nos dois casos a preferencia vira orfa em
   silencio. O NOME e o que o usuario escolheu de verdade e o que sobrevive
   aos dois casos; guardamos os dois e o nome resgata quando o id morre. */
var LOCAL_ATIVO_NOME_KEY="iracema-local-ativo-nome";
var HOME_LOCAL="iracemapolis";
var LOCAIS=null, QLOCAL=null, localAtivo=null, _locPick=null, QNOME=null;
/* Carimbos de config (renomear/mover quadra, renomear local): a edição mais nova vence no merge */
var QNOMETS_KEY="iracema-qnomets-v1", QLOCALTS_KEY="iracema-qlocalts-v1", LOCAISTS_KEY="iracema-locaists-v1";
var QNOME_TS=null, QLOCAL_TS=null, LOCAIS_TS=null;
function ensureCfgTS(){
  function ld(k){ try{ var s=localStorage.getItem(k); return s?(JSON.parse(s)||{}):{};}catch(e){ return {}; } }
  if(!QNOME_TS||typeof QNOME_TS!=='object') QNOME_TS=ld(QNOMETS_KEY);
  if(!QLOCAL_TS||typeof QLOCAL_TS!=='object') QLOCAL_TS=ld(QLOCALTS_KEY);
  if(!LOCAIS_TS||typeof LOCAIS_TS!=='object') LOCAIS_TS=ld(LOCAISTS_KEY);
}
function saveCfgTS(){ try{ localStorage.setItem(QNOMETS_KEY,JSON.stringify(QNOME_TS||{})); localStorage.setItem(QLOCALTS_KEY,JSON.stringify(QLOCAL_TS||{})); localStorage.setItem(LOCAISTS_KEY,JSON.stringify(LOCAIS_TS||{})); }catch(e){} }
function _touchQNome(id){ ensureCfgTS(); QNOME_TS[id]=_agoraTS(QNOME_TS[id]); saveCfgTS(); }
function _touchQLocal(id){ ensureCfgTS(); QLOCAL_TS[id]=_agoraTS(QLOCAL_TS[id]); saveCfgTS(); }
function _touchLocal(id){ ensureCfgTS(); LOCAIS_TS[id]=_agoraTS(LOCAIS_TS[id]); saveCfgTS(); if(LOCAIS&&LOCAIS[id]) delete LOCAIS[id]._auto; }
function loadLocais(){ try{ var s=localStorage.getItem(LOCAIS_KEY); return s?JSON.parse(s):null; }catch(e){ return null; } }
function saveLocais(){ try{ localStorage.setItem(LOCAIS_KEY, JSON.stringify(LOCAIS)); }catch(e){ window._agractaLocalAtrasado=true; } if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }
function loadQLocal(){ try{ var s=localStorage.getItem(QLOCAL_KEY); return s?JSON.parse(s):null; }catch(e){ return null; } }
function saveQLocal(){ try{ localStorage.setItem(QLOCAL_KEY, JSON.stringify(QLOCAL)); }catch(e){ window._agractaLocalAtrasado=true; } if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }
/* Nome de exibição da quadra (permite mesmo nome em locais diferentes; o id interno é único) */
function loadQNome(){ try{ var s=localStorage.getItem(QNOME_KEY); return s?JSON.parse(s):null; }catch(e){ return null; } }
function saveQNome(){ try{ localStorage.setItem(QNOME_KEY, JSON.stringify(QNOME)); }catch(e){ window._agractaLocalAtrasado=true; } if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }
function quadraNome(id){ if(!QNOME){ QNOME=loadQNome()||{}; } return (QNOME[id]!=null && QNOME[id]!=='') ? QNOME[id] : id; }
/* O id também não pode ser de um laboratório (que mora só em `data`, sem
   polígono): um lab novo com o nome padrão pegava o id do lab de outro local e
   apagava os estudos dele neste aparelho. */
function novoQuadraId(nome){ var b=String(nome||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9_-]+/g,'_').replace(/^_+|_+$/g,'')||'Q';
  function usado(k){ return !!((QGEO&&QGEO[k]) || (_delQuadras&&_delQuadras[k]) || (typeof data==='object'&&data&&data[k])); }
  /* Sempre com sufixo: dois aparelhos sem sinal que criavam a quadra "T9" em
     fazendas diferentes davam o mesmo id, e na volta da rede sobrava uma só. */
  var k; do{ k=b+'~'+Math.random().toString(36).slice(2,8); }while(usado(k)); return k; }
function _homeCentro(){ try{ if(_geo&&_geo.corners){ var c=_geo.corners; return [ (c[0][0]+c[2][0])/2, (c[0][1]+c[2][1])/2 ]; } }catch(e){} return ESTACAO_CENTER.slice(); }

/* ===== TIPO DA QUADRA: 'campo' (padrão) ou 'lab' =====
   Mora em data[qid].tipo. Não precisou de schema novo: o documento da quadra
   na nuvem leva o objeto data[qid] inteiro (splitState, firebase-sync.js) —
   sincroniza e faz merge de graça. Ausente = 'campo', então quadra antiga
   continua exatamente como está. Uma quadra de LAB não tem polígono; guarda
   um ponto (data[qid].ponto) só para poder ser tocada no mapa. */
function quadraTipo(id){ var d=(typeof data!=='undefined'&&data[id])||{}; return d.tipo==='lab'?'lab':'campo'; }
function isQuadraLab(id){ return quadraTipo(id)==='lab'; }

/* Áreas internas do laboratório (só para escolher o método do ensaio):
     Entomologia   — bioensaio de mortalidade (tratamento x repetição x avaliação)
     Fitopatologia — fungos in vitro (crescimento micelial) e in vivo (severidade) */
var LAB_TIPOS=['Entomologia','Fitopatologia'];
/* LABORATÓRIO ÚNICO. O laboratório não tem mais especialidade na tela: qualquer
   laboratório faz todos os ensaios de bancada, e o TIPO DE ESTUDO decide o método
   (mortalidade × crescimento/severidade). A Nematologia (fila de amostras) saiu
   do app; dados antigos ficam guardados como estão. Internamente a área
   (Entomologia/Fitopatologia) continua existindo só para escolher o método. */
function quadraLabTipo(id){
  var d=(typeof data!=='undefined'&&data[id])||{};
  if(d.tipo!=='lab') return '';
  return LAB_COMBINAVEIS.indexOf(d.labTipo)>=0?d.labTipo:'Entomologia';
}
function labTipoCor(t){ return '#21a86b'; }
var LAB_MISTO='Entomologia+Fitopatologia', LAB_COMBINAVEIS=['Entomologia','Fitopatologia'];
function quadraLabTipos(id){ return isQuadraLab(id)?LAB_COMBINAVEIS.slice():[]; }
function quadraLabRotulo(id){ return isQuadraLab(id)?'Laboratório':''; }
/* Área interna de um estudo: o tipo de estudo manda; "Folha destacada" e "Outro"
   existem nas duas, aí vale a área gravada no estudo (labArea). */
var TIPO_LAB_AREA={'Mortalidade':'Entomologia','Moluscicida em arena':'Entomologia','Fungo in vitro':'Fitopatologia','Fungo in vivo':'Fitopatologia'};
function estudoLabTipo(qid, st){
  if(st && TIPO_LAB_AREA[st.tipoEstudo]) return TIPO_LAB_AREA[st.tipoEstudo];
  if(st && LAB_COMBINAVEIS.indexOf(st.labArea)>=0) return st.labArea;
  return quadraLabTipo(qid);
}
function quadraLabCorTipo(id){ return ''; }
var LAB_ICONES={};
function labTipoIcone(t){ return 'ciliado'; }
function quadraPonto(id){
  var d=(typeof data!=='undefined'&&data[id])||{};
  if(d.ponto&&d.ponto.length===2&&isFinite(d.ponto[0])&&isFinite(d.ponto[1])) return [Number(d.ponto[0]),Number(d.ponto[1])];
  return null;
}
/* Troca o tipo de uma quadra existente. Campo -> lab só é permitido quando não
   há polígono desenhado: a geometria é o dado mais caro da quadra e some sem
   volta, então em vez de apagar calado a função recusa e explica. */
function setQuadraTipo(id,tipo){
  if(!data[id]) return false;
  var novo=(tipo==='lab')?'lab':'campo';
  if(novo===quadraTipo(id)) return true;
  ensureQGEO();
  if(novo==='lab' && QGEO && QGEO[id] && QGEO[id].length>=3){
    alert('A quadra "'+quadraNome(id)+'" tem polígono desenhado no mapa.\n\nApague os vértices antes de transformá-la em laboratório — assim a geometria não se perde sem querer.');
    return false;
  }
  if(novo==='lab'){
    data[id].tipo='lab';
    if(!quadraPonto(id)){ try{ var c=_map?_map.getCenter():null; data[id].ponto=c?[c.lat,c.lng]:_homeCentro(); }catch(e){ data[id].ponto=_homeCentro(); } }
  }else{
    /* vazio, e não ausente: a mescla traria os dois de volta da nuvem */
    data[id].tipo=''; data[id].ponto=null;
  }
  data[id]._ts=_agoraTS(data[id]._ts);
  _touchQGEO(id); saveQGEO(); save();
  return true;
}
function _localAutoSemUso(id,locais,qlocal,ts){
  var L=locais&&locais[id]; if(!L||!L._auto||(ts&&ts[id])) return false;
  return !Object.keys(qlocal||{}).some(function(q){ return qlocal[q]===id; });
}
function _localAutoSobrando(locais,qlocal,ts){
  return Object.keys(locais||{}).length>1 && _localAutoSemUso(HOME_LOCAL,locais,qlocal,ts);
}
function ensureLocais(){
  if(!LOCAIS) LOCAIS=loadLocais()||{};
  if(!QLOCAL) QLOCAL=loadQLocal()||{};
  if(!QNOME) QNOME=loadQNome()||{};
  /* só cria o local padrão se NÃO existir NENHUM (assim dá pra excluir o de Iracemápolis) */
  if(Object.keys(LOCAIS).length===0) LOCAIS[HOME_LOCAL]={nome:"Local principal", centro:_homeCentro(), zoom:ESTACAO_ZOOM, _auto:true};
  /* O "Local principal" criado aqui é só para o app não abrir sem lugar. Ele
     não sobe para a nuvem (splitState) enquanto ninguém o editar nem puser
     quadra nele, e sai daqui quando a nuvem traz os lugares de verdade. Antes,
     o primeiro login de um técnico gravava esse padrão no workspace. */
  if(_localAutoSobrando(LOCAIS,QLOCAL,LOCAIS_TS)){ delete LOCAIS[HOME_LOCAL]; try{ localStorage.setItem(LOCAIS_KEY, JSON.stringify(LOCAIS)); }catch(e){} }
  var fallback = LOCAIS[HOME_LOCAL] ? HOME_LOCAL : Object.keys(LOCAIS)[0];
  var changed=false;
  if(QGEO && fallback){ Object.keys(QGEO).forEach(function(id){ if(!QLOCAL[id] || !LOCAIS[QLOCAL[id]]){ QLOCAL[id]=fallback; changed=true; } }); }
  localAtivo=_resolveLocalAtivo(localAtivo);
  /* PADRÃO NÃO É EDIÇÃO. Num aparelho novo, as quadras de fábrica ganham o
     "Local principal" automático só para o mapa ter onde mostrá-las. Isso
     chamava saveQLocal → cloudSaveSoon e marcava "alteração pendente" sem
     ninguém editar (rodada 20/12, A4): o selo dizia que havia o que subir e a
     primeira leitura da nuvem virava mescla em vez de troca. Fica gravado no
     aparelho; quando a nuvem trouxer os lugares de verdade, ela manda. Ligar
     a um lugar de verdade continua subindo como antes. */
  if(changed){
    if(LOCAIS[fallback] && LOCAIS[fallback]._auto){ try{ localStorage.setItem(QLOCAL_KEY, JSON.stringify(QLOCAL)); }catch(e){} }
    else saveQLocal();
  }
  return LOCAIS;
}
/* Em que lugar o app abre.
   ------------------------------------------------------------------------------
   Esta conta é feita DUAS vezes por abertura, e é daí que vinha o bug: uma na
   partida, com o que o aparelho tinha guardado, e outra quando a nuvem chega com
   os lugares de verdade. Na partida de um aparelho zerado — instalação nova,
   armazenamento limpo pelo navegador, ou logout, que apaga tudo — os lugares
   ainda não existem, então `ensureLocais` cria o "Local principal" e escolhe ele.

   Até aqui, tudo bem. O problema era a segunda vez: como `localAtivo` já estava
   preenchido (com aquele padrão), a preferência gravada NUNCA mais era
   consultada, e o padrão recém-criado não existia na nuvem — então o app caía em
   `Object.keys(LOCAIS)[0]`, que não é "o primeiro lugar" no sentido de nenhum
   critério: é a ordem em que as chaves entraram no objeto. O usuário abria o app
   e se via num lugar que nunca escolheu, sem explicação nenhuma na tela.

   A ORDEM ABAIXO É A CORREÇÃO, e cada degrau tem uma razão:

   1. A PREFERÊNCIA GRAVADA VENCE, sempre que o lugar ainda existir. Só duas
      coisas escrevem essa chave — `setLocalAtivo`, que é o usuário tocando no
      lugar, e o reparo de lugares duplicados. Nenhuma delas é palpite do
      programa, e por isso ela vale mais que o que estiver na variável.
   2. O que já está ativo na sessão, se for válido.
   3. O lugar padrão, quando existe.
   4. E só então a primeira chave — que é arbitrária, e está aqui apenas para o
      app nunca abrir sem lugar nenhum. Este degrau NÃO grava a preferência: se
      ele decidisse, a escolha do usuário seria apagada por um palpite, e o erro
      viraria permanente. É exatamente o que acontecia antes. */
function _localAtivoSalvo(){
  try{ return localStorage.getItem(LOCAL_ATIVO_KEY)||''; }catch(e){ return ''; }
}

/* O QUARTO DEGRAU, quando os três de cima não decidiram.
   ------------------------------------------------------------------------------
   Ele era `Object.keys(LOCAIS)[0]` — a ordem em que as chaves entraram no objeto,
   que não é critério nenhum. O relato voltou: "por que ele sempre vai pro
   Picolini? eu uso muito Iracemápolis". E voltou porque a correção anterior
   dependia de HOME_LOCAL ainda existir: quem apagou o Iracemápolis original e
   criou outro no lugar ficou com um id novo, o degrau 3 passou a apontar para um
   lugar que não existe mais, e a decisão caiu de novo no acaso da ordem das
   chaves.

   Este degrau agora decide por EVIDÊNCIA, não por acaso: onde o usuário mexeu
   por último. É um fato registrado — o carimbo de gravação dos estudos —, não um
   palpite sobre preferência. Se ninguém mexeu em lugar nenhum, desempata por
   quantidade de quadras e, em último caso, por nome. Qualquer coisa menos a
   ordem do objeto, que muda sozinha entre aparelhos e não se explica a ninguém.

   Continua valendo o que a correção anterior estabeleceu: ESTE DEGRAU NÃO GRAVA
   a preferência. Se gravasse, o palpite apagaria a escolha do usuário e o erro
   viraria permanente. */
function _localPorEvidencia(){
  try{
    if(!LOCAIS || !Object.keys(LOCAIS).length) return null;
    var rec={}, nq={};
    function conta(q){
      if(!q || q==='__config') return;
      var loc=(QLOCAL && QLOCAL[q]) || HOME_LOCAL;
      if(!LOCAIS[loc]) return;
      nq[loc]=(nq[loc]||0)+1;
      var d=(typeof data!=='undefined' && data) ? data[q] : null;
      ((d&&d.estudos)||[]).forEach(function(st){
        var ts=Number(st&&st._ts)||0;
        if(ts>(rec[loc]||0)) rec[loc]=ts;
      });
    }
    var visto={};
    if(typeof QGEO!=='undefined' && QGEO) Object.keys(QGEO).forEach(function(q){ if(!visto[q]){visto[q]=1; conta(q);} });
    if(typeof data!=='undefined' && data) Object.keys(data).forEach(function(q){ if(!visto[q]){visto[q]=1; conta(q);} });
    var ids=Object.keys(LOCAIS);
    ids.sort(function(a,b){
      var ra=rec[a]||0, rb=rec[b]||0;
      if(rb!==ra) return rb-ra;                       /* mexeu por último */
      var qa=nq[a]||0, qb=nq[b]||0;
      if(qb!==qa) return qb-qa;                       /* mais quadras */
      var na=String((LOCAIS[a]&&LOCAIS[a].nome)||a), nb=String((LOCAIS[b]&&LOCAIS[b].nome)||b);
      var c=na.localeCompare(nb,'pt-BR');
      return c || String(a).localeCompare(String(b));  /* nome, depois id: sempre igual */
    });
    return ids[0]||null;
  }catch(e){ return null; }
}

/* O RESGATE PELO NOME.
   ------------------------------------------------------------------------------
   O relato voltou uma terceira vez, agora já com a evidência no lugar do acaso:
   "ainda vai pro Picolini e dá a mensagem". Se a mensagem apareceu, a preferência
   gravada NÃO foi encontrada — e a pessoa jurava ter escolhido o lugar.

   As duas rodadas anteriores consertaram quem DECIDE. O que estava errado é o
   que se GRAVA: só o id. E o id é a parte instável desta base — local apagado e
   recriado ganha id novo, e `fundirLugaresDuplicados` faz o id perdedor sumir
   (o próprio código documenta que o merge entre aparelhos já criou dois
   "Iracemápolis"). Nos dois casos a escolha do usuário continuava gravada,
   apontando para um id que não existe mais, e o app ia adivinhar.

   O nome é o que a pessoa escolheu de verdade e é o que sobrevive aos dois casos.
   Quando o id morre mas existe um lugar com o mesmo nome, isso NÃO é palpite: é a
   mesma escolha sob um id novo. Por isso este degrau — e só ele, entre os que não
   são o id exato — pode regravar a preferência: sem regravar, o resgate teria de
   acontecer de novo a cada abertura, e uma fusão futura o quebraria outra vez.

   Nome repetido desempata por quantidade de quadras, a mesma regra que
   `fundirLugaresDuplicados` usa para escolher o sobrevivente. */
function _localAtivoNomeSalvo(){
  try{ return localStorage.getItem(LOCAL_ATIVO_NOME_KEY)||''; }catch(e){ return ''; }
}
function _localPorNomeSalvo(){
  var nome=_locNorm(_localAtivoNomeSalvo());
  if(!nome || !LOCAIS) return null;
  var cands=Object.keys(LOCAIS).filter(function(id){
    return _locNorm((LOCAIS[id]&&LOCAIS[id].nome)||'')===nome;
  });
  if(!cands.length) return null;
  if(cands.length===1) return cands[0];
  cands.sort(function(a,b){
    var qa=0, qb=0;
    try{ qa=quadrasDoLocal(a).length; qb=quadrasDoLocal(b).length; }catch(e){}
    return qb-qa || String(a).localeCompare(String(b));
  });
  return cands[0];
}

/* Por que o app abriu onde abriu. Só para a tela poder explicar quando foi
   palpite — quem escolheu não precisa de aviso. */
var _localMotivo='';
function _resolveLocalAtivo(atual){
  if(!LOCAIS) return atual;
  var salvo=_localAtivoSalvo();
  if(salvo && LOCAIS[salvo]){
    _localMotivo='escolha';
    /* Preferência antiga guardou só o id (era o que existia). Anotar o nome agora,
       enquanto o id ainda é válido, é o que protege da PRÓXIMA vez que ele mudar
       -- e é registro do que a pessoa já escolheu, não palpite sobre o que ela quer. */
    if(!_localAtivoNomeSalvo()){
      try{ localStorage.setItem(LOCAL_ATIVO_NOME_KEY, (LOCAIS[salvo]&&LOCAIS[salvo].nome)||''); }catch(e){}
    }
    return salvo;
  }
  var porNome=_localPorNomeSalvo();
  if(porNome){
    _localMotivo='escolha';
    /* Regrava o id: a escolha é a mesma, só o id mudou. Ver o comentário acima. */
    try{ localStorage.setItem(LOCAL_ATIVO_KEY, porNome); }catch(e){}
    return porNome;
  }
  if(atual && LOCAIS[atual]){ _localMotivo='sessao'; return atual; }
  if(LOCAIS[HOME_LOCAL]){ _localMotivo='padrao'; return HOME_LOCAL; }
  var ev=_localPorEvidencia();
  if(ev){ _localMotivo='evidencia'; return ev; }
  _localMotivo='evidencia';
  return Object.keys(LOCAIS)[0];
}
/* Enumera as quadras do local. Percorre QGEO (quadras de campo, que existem por
   terem geometria) E data (para alcançar as de LABORATÓRIO, que não têm polígono
   e portanto não têm entrada em QGEO). Sem isso a quadra de lab some de tudo:
   mapa, contagens, checagem de nome repetido e mudança de local. */
function quadrasDoLocal(id){
  ensureLocais(); var out=[], visto={};
  function add(q){ if(visto[q]) return; if((QLOCAL[q]||HOME_LOCAL)!==id) return; visto[q]=1; out.push(q); }
  if(QGEO) Object.keys(QGEO).forEach(add);
  if(typeof data!=='undefined'&&data) Object.keys(data).forEach(function(q){
    if(q==='__config') return;
    if(_delQuadras&&_delQuadras[q]) return;   /* respeita a lápide de exclusão */
    if(QGEO&&QGEO[q]) return;                 /* já entrou pelo laço de cima */
    if(!isQuadraLab(q)) return;               /* sem geometria e sem ser lab: resto órfão, fica fora */
    add(q);
  });
  return out;
}
function quadrasAtivas(){ return quadrasDoLocal(localAtivo); }
function novoLocalId(){ return 'loc'+Date.now().toString(36)+Math.floor(Math.random()*1000); }
/* Aguarda geometria real na primeira sincronização; não recentraliza a cada atualização. */
var _mapInitialLocalPending=true;
function enquadrarLocalInicial(){
  if(!_mapInitialLocalPending||!_map)return;
  ensureLocais();
  var loc=LOCAIS[localAtivo];if(!loc)return;
  var temQuadra=quadrasDoLocal(localAtivo).some(function(q){
    return (QGEO&&QGEO[q]&&QGEO[q].length)||quadraPonto(q);
  });
  var centro=loc.centro;
  var temCentro=Array.isArray(centro)&&centro.length===2&&centro.every(Number.isFinite)&&
    (centro[0]!==ESTACAO_CENTER[0]||centro[1]!==ESTACAO_CENTER[1]);
  if(!temQuadra&&!temCentro)return;
  _map.invalidateSize();
  /* Na abertura o mapa já nasce no lugar, sem voo. O voo saía do Brasil inteiro
     (zoom 4) e baixava as imagens de satélite de cada zoom do caminho: cerca de
     390 pedidos por abertura para usar 35 (medido em 26/12/2026). Trocar de local
     pelo menu continua voando. */
  flyToLocal(localAtivo,true);
  _mapInitialLocalPending=false;
}
function flyToLocal(id,semVoo){
  if(!_map) initMap(); ensureLocais(); var Lc=LOCAIS[id]; if(!Lc) return;
  var qs=quadrasDoLocal(id);
  if(qs.length){ var b=99,s=999,e=-99,n=-999;
    qs.forEach(function(q){
      var pts=QGEO[q]||[];
      if(!pts.length){ var pl=quadraPonto(q); if(pl) pts=[pl]; } /* lab: entra pelo ponto */
      pts.forEach(function(p){ if(p[0]<b)b=p[0]; if(p[0]>n)n=p[0]; if(p[1]<s)s=p[1]; if(p[1]>e)e=p[1]; });
    });
    if(b<=n&&s<=e&&(n-b)<0.25&&(e-s)<0.25){
      /* só enquadra nas quadras se elas estiverem juntas (< ~27 km). Se uma quadra
         estiver fora do lugar, o bounds fica gigante e afastaria o zoom — nesse caso
         caímos no centro cadastrado do local (abaixo). */
      try{ if(_map.getBearing) _map.setBearing(0); }catch(e0){}
      if(semVoo){ try{ _map.fitBounds([[b,s],[n,e]],{padding:[60,60],maxZoom:18,animate:false}); return; }catch(e1){} }
      try{ _map.flyToBounds([[b,s],[n,e]],{padding:[60,60],maxZoom:18,duration:0.8}); return; }
      catch(e2){ try{ _map.fitBounds([[b,s],[n,e]],{padding:[60,60],maxZoom:18}); return; }catch(e3){} }
    }
  }
  try{ if(_map.getBearing) _map.setBearing(0); }catch(eb){}
  var z=Math.min(SAT_MAX_ZOOM, Lc.zoom||16);
  if(semVoo){ try{ _map.setView(Lc.centro||ESTACAO_CENTER, z, {animate:false}); return; }catch(e6){} }
  try{ _map.flyTo(Lc.centro||ESTACAO_CENTER, z, {duration:0.8}); }
  catch(e4){ try{ _map.setView(Lc.centro||ESTACAO_CENTER, z); }catch(e5){} }
}
/* Grava a preferência de lugar e CONFERE que ficou gravada. Devolve false quando
   o armazenamento recusou (cota cheia, modo privativo, storage bloqueado) — que é
   uma coisa que o usuário precisa saber, não um detalhe para engolir. */
function _localGravaPreferencia(id){
  var nome=(LOCAIS&&LOCAIS[id]&&LOCAIS[id].nome)||'';
  try{
    localStorage.setItem(LOCAL_ATIVO_KEY, id);
    localStorage.setItem(LOCAL_ATIVO_NOME_KEY, nome);
    return localStorage.getItem(LOCAL_ATIVO_KEY)===id;
  }catch(e){ return false; }
}

/* TROCAR DE LUGAR AGORA versus DECLARAR ONDE EU TRABALHO — são duas coisas, e
   tratá-las como uma só foi a causa real do "ele sempre volta pro Picolini".

   O GPS troca o lugar quando você chega numa fazenda. Isso é sobre HOJE. Mas a
   troca chamava `setLocalAtivo`, que GRAVA a preferência — então o palpite do
   GPS sobrescrevia, em cada abertura, a escolha que a pessoa tinha feito à mão.
   Nenhum conserto no lado de quem LÊ a preferência poderia funcionar, porque o
   problema estava em quem a ESCREVIA.

   `setLocalAtivoSessao` faz tudo o que a troca precisa fazer na tela e não
   encosta na preferência. É o que o GPS usa. `setLocalAtivo` continua sendo o
   toque do usuário, e só ele grava. */
function setLocalAtivoSessao(id){
  ensureLocais(); if(!LOCAIS[id]) return false;
  localAtivo=id;
  _localAplicaTroca(id);
  return true;
}
function setLocalAtivo(id){
  ensureLocais(); if(!LOCAIS[id]) return;
  localAtivo=id;
  /* Gravação conferida, não tentada. Este `try` engolia calado a falha de cota:
     o app trocava de lugar na tela, nada era gravado, e na abertura seguinte a
     pessoa voltava para o lugar errado sem nenhuma pista do motivo. Se não deu
     para gravar, quem precisa saber é o usuário — ele é que vai reabrir o app. */
  if(!_localGravaPreferencia(id)){
    try{ if(typeof _stxToast==='function')
      _stxToast('Troquei de lugar agora, mas NÃO consegui guardar essa escolha neste aparelho — o armazenamento recusou. Na próxima abertura o app pode voltar para outro lugar.', 7000);
    }catch(e){}
  }
  _localAplicaTroca(id);
}
/* Tudo o que a tela precisa refazer quando o lugar muda. Não sabe, e não deve
   saber, se a troca foi escolha ou GPS. */
function _localAplicaTroca(id){
  _mapInitialLocalPending=false;
  ndviMeans=null; if(ndviOverlay&&_map){ try{_map.removeLayer(ndviOverlay);}catch(e){} ndviOverlay=null; }
  closeLocalMenu();
  flyToLocal(id); render(); buildLocalChip(); if(typeof renderNdviRank==='function') renderNdviRank();
  /* o chip do clima acompanha o local: trocar de lugar troca a estação. climaMac
     zera junto, senão o painel continuaria aberto na estação do local anterior. */
  climaMac=null;
  _climaWhere=null;
  _climaWhereGPS=false;
  if(typeof climaChipAtualiza==='function'){ try{ climaChipAtualiza(); }catch(e){} }
  var cp=document.getElementById('climaPanel');
  if(cp&&cp.style.display==='block'){
    try{ buildClimaPanel(); climaModeInit(); }catch(e){}
  }
  var p=document.getElementById('ndviPanel'); if(p&&p.style.display==='block'){ try{ ndviLoadDates(); }catch(e){} if(ndviIndex&&ndviDate) setTimeout(function(){ try{ndviLoadImage();}catch(e){} },350); }
}
