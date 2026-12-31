/* Agracta — adaptador Firebase + operação local-first.
 *
 * O estado ativo continua sendo gravado imediatamente no aparelho. O Firestore
 * recebe uma versão normalizada por entidade e sincroniza entre aparelhos.
 * O cofre offline e a fila de alterações pertencem ao próprio Agracta: não
 * ativamos o IndexedDB interno do Firestore, que pode quebrar ao retomar uma
 * aba suspensa. Este arquivo é a única camada de nuvem: a do Supabase, que ele
 * substituía na carga, saiu do app.js na 20a publicação.
 */
(function(){
  'use strict';

  var CFG=window.AGRACTA_FIREBASE_CONFIG||{};
  var FB={
    app:null,auth:null,db:null,user:null,unsub:null,
    ready:false,pulling:false,pushing:false,resyncing:false,remoteFlat:null,
    lastRev:0,timer:null,checkpointTimer:null,checkpointPending:null,
    checkpointWaiters:[],checkpointChain:Promise.resolve(),pendingWrites:0,
    queuedState:null,pushPromise:null
  };
  var ROOT='workspaces/agracta';
  var ADMIN_EMAILS={
    'machadovictorchaves@gmail.com':true
  };
  var COLLECTIONS=['locais','quadras','estudos_arquivo','estudos','aplicacoes','avaliacoes','lancamentos','notas_campo','randomizacoes','itens','equipamentos','tarefas','config','media'];
  /* `media` (fotos das notas em fatias de base64) é só LEITURA desde a 14a
     publicação: a foto mora no aparelho (vendor/fotos-notas-core.js). As fatias
     antigas continuam sendo lidas, para cada aparelho migrar as suas, mas o app
     nunca mais grava, reescreve ou apaga nada ali — nem cria cópia delas no
     histórico. */
  var COLLECTIONS_GRAVACAO=COLLECTIONS.filter(function(c){return c!=='media';});
  var CHECKPOINT_DB='agracta-local-first',CHECKPOINT_STORE='snapshots',CHECKPOINT_KEY='active';
  var LOCAL_STATE_TS_KEY='agracta-local-state-ts';
  var TRUST_KEY='agracta-trusted-device',TRUST_VERSION=2;

  function configured(){
    return !!(CFG.apiKey&&CFG.authDomain&&CFG.projectId&&CFG.appId&&window.firebase);
  }
  function isFirebaseAdminEmail(email){
    return typeof email==='string' && Object.prototype.hasOwnProperty.call(ADMIN_EMAILS,email.trim().toLowerCase());
  }
  function clone(v){
    if(v==null)return v;
    return JSON.parse(JSON.stringify(v));
  }
  function clean(v){
    if(v===undefined)return null;
    if(v===null||typeof v==='string'||typeof v==='number'||typeof v==='boolean')return v;
    if(Array.isArray(v))return v.map(clean);
    if(typeof v==='object'){
      var o={};
      Object.keys(v).forEach(function(k){if(v[k]!==undefined)o[k]=clean(v[k]);});
      return o;
    }
    return String(v);
  }
  function stable(v){
    if(v===null||typeof v!=='object')return JSON.stringify(v);
    if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
    return '{'+Object.keys(v).sort().map(function(k){return JSON.stringify(k)+':'+stable(v[k]);}).join(',')+'}';
  }
  /* Mesmo estado? Na abertura, o cofre (IndexedDB) é comparado com o estado
     inteiro do aparelho. stable(clean()) dos dois lados custava ~200 ms num
     celular de entrada (auditoria 01/12/2026, M2). O cofre é gravado a partir
     do mesmo cloudState(), na mesma ordem de chaves, então o JSON nativo quase
     sempre já resolve. JSON igual é estado igual; só quando difere (ordem de
     chave trocada, por exemplo) cai na comparação que ignora a ordem. */
  function mesmoEstado(a,b){
    try{ if(JSON.stringify(a)===JSON.stringify(b)) return true; }catch(e){}
    return stable(clean(a))===stable(clean(b));
  }
  /* Firestore não aceita arrays diretamente dentro de outros arrays.
     O Agracta usa matrizes em geometrias/randomizações; por isso, arrays são
     representados como mapas numerados na nuvem e restaurados ao ler. */
  function firestoreEncode(v){
    if(Array.isArray(v)){
      var items={};
      v.forEach(function(x,i){items[String(i)]=firestoreEncode(x);});
      return {_agractaArray:true,_agractaLength:v.length,_agractaItems:items};
    }
    if(v&&typeof v==='object'){
      var o={};
      Object.keys(v).forEach(function(k){o[k]=firestoreEncode(v[k]);});
      return o;
    }
    return v;
  }
  function firestoreDecode(v){
    if(v&&typeof v==='object'&&v._agractaArray===true&&v._agractaItems){
      var a=[],n=Number(v._agractaLength)||0;
      for(var i=0;i<n;i++)a.push(firestoreDecode(v._agractaItems[String(i)]));
      return a;
    }
    if(v&&typeof v==='object'){
      var o={};
      Object.keys(v).forEach(function(k){o[k]=firestoreDecode(v[k]);});
      return o;
    }
    return v;
  }
  /* Nome de campo aceito pelo Firestore: não pode ser vazio nem reservado ('__...').
     Ponto e espaço são válidos aqui porque gravamos com set() de documento inteiro,
     que trata as chaves literalmente (não como field path). */
  function campoSeguro(k){
    k=String(k==null?'':k);
    return k!==''&&k.indexOf('__')!==0;
  }
  function docId(raw){
    var s=unescape(encodeURIComponent(String(raw)));
    return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  /* "TEM ALGUMA COISA AQUI?" — e a resposta decide se um estado e preservado ou
     atropelado.
     ----------------------------------------------------------------------------
     Ela olhava so estudos, cultura, itens, notas e randomizacoes. NAO olhava o
     mapa: quadras desenhadas, locais cadastrados, imagem georreferenciada. Um dia
     inteiro desenhando a fazenda contava como NADA -- e isso quebrava em tres
     lugares, o ultimo deles apagando dado de verdade:

       1. hasLocalRecords/offlineAccessAllowed: quem mapeou a fazenda ontem nao
          conseguia abrir o app offline hoje, no campo. "Nao ha nada neste
          aparelho."
       2. A restauracao do cofre era pulada: o checkpoint com o mapa era ignorado
          e o app abria vazio.
       3. O PIOR, na primeira sincronizacao apos o login: se a NUVEM tem so o
          mapa, `meaningful(r.state)` dava false, o MERGE era pulado, e o estado
          local subia por cima. E queueOps apaga da nuvem tudo que existia no
          snapshot lido e nao existe no local -- ou seja, as quadras do colega
          desapareciam. Silencioso e sem volta pelo app.

     Agora conta o trabalho de mapa. Continua exigindo alguma coisa: workspace
     recem-criado tem `locais` com o unico local padrao e nada mais, e isso segue
     valendo nada -- e por isso que a contagem de locais pede MAIS de um, em vez
     de qualquer um. */
  function meaningful(st){
    if(!st)return false;
    if(Object.keys(st.itens||{}).length)return true;
    if(Object.keys(st.equipamentos||{}).length)return true;
    if(Object.keys(st.tarefas||{}).length)return true;
    if((st.notas_campo||[]).length||(st.randomizacoes||[]).length)return true;
    /* Mapa desenhado e trabalho, e trabalho que ninguem refaz de cabeca. */
    if(Object.keys(st.qgeo||{}).length)return true;
    if(st.georef&&(st.georef.corners||[]).length)return true;
    if(Object.keys(st.locais||{}).length>1)return true;
    /* Lista de autorizados: perde-la e tirar o acesso das pessoas. O padrao e
       vazio, entao ter alguem aqui e declaracao de alguem. */
    try{ if((((st.data||{}).__config||{}).allowedUsers||[]).length)return true; }catch(e){}
    var d=st.data||{},yes=false;
    Object.keys(d).some(function(qid){
      if(qid==='__config')return false;
      var q=d[qid]||{};
      if((q.estudos||[]).length||q.cultura||q.cultivar||q.plantio){yes=true;return true;}
      return false;
    });
    return yes;
  }
  function localState(){
    try{return typeof cloudState==='function'?clone(cloudState()):null;}catch(e){return null;}
  }
  /* O lugar ativo NAO entra em cloudState() de proposito: ele e do APARELHO, nao
     da organizacao. Sincroniza-lo faria o tecnico que troca de talhao no celular
     arrastar a tela de quem esta no escritorio. Mas ele precisa sobreviver a
     restauracao do cofre, senao o aparelho volta com todos os dados e sem saber
     onde a pessoa estava — e cai num lugar arbitrario. Por isso viaja junto do
     checkpoint, que e local, e nao dentro do estado que sobe. */
  function localAtivoAtual(){
    try{return localStorage.getItem('iracema-local-ativo')||'';}catch(e){return '';}
  }

  function checkpointOpen(){
    return new Promise(function(resolve,reject){
      if(!window.indexedDB){reject(new Error('IndexedDB indisponível'));return;}
      var req=indexedDB.open(CHECKPOINT_DB,1);
      req.onupgradeneeded=function(e){
        var db=e.target.result;
        if(!db.objectStoreNames.contains(CHECKPOINT_STORE))db.createObjectStore(CHECKPOINT_STORE);
      };
      req.onsuccess=function(){resolve(req.result);};
      req.onerror=function(){reject(req.error);};
    });
  }
  function checkpointWrite(record){
    /* Aba que não está trabalhando (uma-aba.js) não grava o cofre: o estado dela
       pode ser mais velho que o da aba ativa. */
    if(window._agAbaInativa)return Promise.resolve(false);
    return checkpointOpen().then(function(db){
      return new Promise(function(resolve,reject){
        var done=false;
        function close(){try{db.close();}catch(e){}}
        try{
          var tx=db.transaction(CHECKPOINT_STORE,'readwrite');
          tx.objectStore(CHECKPOINT_STORE).put(record,CHECKPOINT_KEY);
          tx.oncomplete=function(){
            if(done)return;done=true;close();
            /* O carimbo do localStorage só acompanha o checkpoint quando a
               última gravação síncrona do estado ativo não falhou. Se ela
               falhou por quota, deixar o carimbo antigo é proposital: na
               próxima abertura o checkpoint mais novo será restaurado. */
            /* _agractaLocalAtrasado: outra gravação (notas, quadras, locais, itens,
               equipamentos, tarefas) ficou sem espaço nesta sessão; o carimbo
               antigo faz a próxima abertura restaurar este cofre, que está completo. */
            if(window._agractaLocalSaveOk!==false && !window._agractaLocalAtrasado){
              try{localStorage.setItem(LOCAL_STATE_TS_KEY,String(record.savedAt));}catch(e){}
            }
            resolve(true);
          };
          tx.onerror=function(){if(done)return;done=true;var e=tx.error||new Error('Falha ao gravar o cofre offline.');close();reject(e);};
          tx.onabort=function(){if(done)return;done=true;var e=tx.error||new Error('Gravação offline interrompida.');close();reject(e);};
        }catch(e){close();reject(e);}
      });
    });
  }
  /* ===== "SALVO NESTE APARELHO" SÓ DEPOIS DE GRAVADO ======================
     O selo dizia "Sem conexão · salvo neste aparelho" sem olhar se alguma das
     duas gravações locais tinha dado certo. Com o armazenamento rápido sem
     espaço e o cofre (IndexedDB) indisponível, a edição ficava só na memória e
     o selo jurava o contrário (achado do Dots, mensagem 11, na 5.7.2).

     Cada edição ganha um número de revisão. Ela conta como salva neste
     aparelho quando o armazenamento rápido gravou a MESMA edição, ou quando o
     cofre confirmou ESTA revisão. Confirmação de revisão antiga que chega
     depois de uma edição nova não vale para a nova. Enquanto o cofre não
     responde, o selo diz "salvando"; se os dois falharam, o selo de falha
     fica, e o aviso de rede não o cobre (ver cloudBadge). */
  function localNovaRevisao(){
    FB.localSeq=(FB.localSeq||0)+1;
    FB.local={rev:FB.localSeq,
      ls:(window._agractaLocalSaveOk!==false && !window._agractaLocalAtrasado),
      cofre:'pendente'};
    return FB.localSeq;
  }
  function localEstado(){
    var l=FB.local;
    if(!l||l.ls||l.cofre==='ok')return 'ok';
    return l.cofre==='pendente'?'pendente':'falhou';
  }
  function localCofre(rev,ok){
    if(!FB.local||rev!==FB.local.rev)return; /* confirmação de revisão velha */
    var antes=localEstado();
    FB.local.cofre=ok?'ok':'falhou';
    if(localEstado()!==antes){
      try{ if(window._cbUltimo && (typeof document==='undefined' || !document.hidden))
        cloudBadge(window._cbUltimo[0],window._cbUltimo[1]); }catch(_e){}
    }
  }
  window.agractaLocalEstado=localEstado;
  function checkpointFlush(){
    clearTimeout(FB.checkpointTimer);FB.checkpointTimer=null;
    var pending=FB.checkpointPending;
    if(!pending)return FB.checkpointChain;
    var rev=FB.checkpointPendingRev;
    FB.checkpointPending=null;
    var waiters=FB.checkpointWaiters.splice(0,FB.checkpointWaiters.length);
    /* Serializa as transações: um checkpoint antigo nunca pode terminar depois
       do novo e sobrescrevê-lo. */
    var run=FB.checkpointChain.catch(function(){}).then(function(){return checkpointWrite(pending);});
    FB.checkpointChain=run;
    run.then(function(v){if(v!==false)localCofre(rev,true);checkpointOk();waiters.forEach(function(w){w.resolve(v);});},
             function(e){localCofre(rev,false);waiters.forEach(function(w){w.reject(e);});});
    return run;
  }
  /* ===== A FALHA DO COFRE OFFLINE PRECISA APARECER ==========================
     Seis pontos mandavam esta falha so para o console. O estado da nuvem
     continua salvo, entao nao ha perda de dado — mas o COFRE deste aparelho
     fica defasado, e isso so se descobre no campo, sem sinal, que e o pior
     lugar possivel para descobrir.

     O mesmo erro ja aparecia na tela no caminho puramente offline ("falha ao
     salvar neste aparelho"); era so aqui que ficava mudo. Silencio e a unica
     resposta que ninguem consegue interpretar.

     Nao muda NADA do que se le ou se grava: so troca o silencio por um aviso,
     e o aviso some sozinho quando o proximo checkpoint der certo. */
  function checkpointFalhou(e){
    console.error('[Agracta offline] checkpoint:',e);
    FB.cofreDefasado=true;
    /* Em pagehide/visibilitychange a pagina esta indo embora: pintar selo ali
       nao adianta, mas registrar que o cofre ficou para tras adianta. */
    try{ if(typeof document==='undefined' || !document.hidden)
      cloudBadge('offline',(typeof _unsavedChanges!=='undefined' && _unsavedChanges)
        ? '=⌁ o cofre offline deste aparelho não atualizou · a edição ainda não subiu'
        : '=⌁ nuvem em dia · o cofre offline deste aparelho não atualizou'); }catch(_e){}
  }
  function checkpointOk(){
    if(!FB.cofreDefasado) return;
    FB.cofreDefasado=false;
    /* Sem rede e com edição por subir, "saved" escondia o aviso de que nada
       subiu ainda. Volta o aviso de rede (que só diz "salvo" se gravou). */
    var semRede=(typeof _unsavedChanges!=='undefined' && _unsavedChanges &&
      typeof navigator!=='undefined' && navigator.onLine===false);
    try{ if(typeof document==='undefined' || !document.hidden)
      semRede ? cloudBadge('offline','=⌁ Sem conexão · salvo neste aparelho · sobe sozinho quando a rede voltar')
              : cloudBadge('saved'); }catch(_e){}
  }
  function checkpointPut(st,immediate){
    if(!st)return Promise.resolve(false);
    FB.checkpointPending={savedAt:Date.now(),state:clean(st),localAtivo:localAtivoAtual()};
    FB.checkpointPendingRev=localNovaRevisao();
    var promise=new Promise(function(resolve,reject){FB.checkpointWaiters.push({resolve:resolve,reject:reject});});
    clearTimeout(FB.checkpointTimer);
    if(immediate)checkpointFlush();
    else FB.checkpointTimer=setTimeout(checkpointFlush,90);
    return promise;
  }
  function checkpointGet(){
    return checkpointOpen().then(function(db){
      return new Promise(function(resolve){
        var tx=db.transaction(CHECKPOINT_STORE,'readonly');
        var req=tx.objectStore(CHECKPOINT_STORE).get(CHECKPOINT_KEY);
        req.onsuccess=function(){var v=req.result||null;db.close();resolve(v);};
        req.onerror=function(){db.close();resolve(null);};
      });
    }).catch(function(){return null;});
  }
  /* ===== ARMAZENAMENTO CHEIO NAO PODE DESFAZER TRABALHO ======================
     Com o armazenamento rapido (localStorage) cheio, save() falha e a edicao
     so fica na memoria e no cofre (IndexedDB). Na abertura seguinte o app lia
     o localStorage — a copia de ANTES da edicao — e tentava devolver o cofre
     para ele. Sem espaco, falhava calado, e o app abria com a copia velha:
     estudos finalizados voltavam abertos, a cada recarga.

     Agora, quando o cofre e mais novo e nao cabe no localStorage, ele entra
     direto na memoria, PELO MERGE (uniao: nada do que esta na memoria nem no
     cofre se perde), e a uniao sobe para a nuvem. O localStorage deixa de ser
     condicao para o dado existir. */
  function aplicarCofreNaMemoria(snap,tentativas){
    tentativas=tentativas||0;
    if(typeof window.cloudApply!=='function'||typeof window.cloudState!=='function'||
       (typeof document!=='undefined'&&document.readyState==='loading')){
      if(tentativas<50)setTimeout(function(){aplicarCofreNaMemoria(snap,tentativas+1);},200);
      return false;
    }
    try{
      var st=clone(snap.state);
      /* A revisao do cofre pode ser menor que a da nuvem ja lida; o cofre nao e
         leitura velha da nuvem, e trabalho deste aparelho — nao pode ser
         descartado pela protecao de "estado mais antigo". */
      delete st.rev;
      if(typeof setUnsavedChanges==='function')setUnsavedChanges(true);
      window.cloudApply(st);
      FB.cofreNaMemoria=true;
      cloudBadge('offline','=⚠ armazenamento do aparelho cheio · dados abertos pelo cofre offline');
      return true;
    }catch(e){console.error('[Agracta offline] cofre na memória:',e);return false;}
  }
  function restoreCheckpointToLocal(st,savedAt,localAtivo){
    if(!st)return false;
    try{
      /* Backups completos repetidos são a causa mais comum de quota cheia.
         O checkpoint já é o backup de recuperação mais novo; abre espaço antes
         de tentar devolver o estado ativo ao armazenamento síncrono. */
      try{localStorage.removeItem('iracema-safety');}catch(e){}
      if(st.data)localStorage.setItem('iracema-v7',JSON.stringify(st.data));
      if(st.qgeo)localStorage.setItem('iracema-qgeo-v1',JSON.stringify(st.qgeo));
      if(st.qgeots)localStorage.setItem('iracema-qgeots-v1',JSON.stringify(st.qgeots));
      if(st.georef)localStorage.setItem('iracema-georef-v1',JSON.stringify(st.georef));
      if(st.georefts!=null)localStorage.setItem('iracema-georefts-v1',String(st.georefts));
      if(st.locais)localStorage.setItem('iracema-locais-v1',JSON.stringify(st.locais));
      if(st.qlocal)localStorage.setItem('iracema-qlocal-v1',JSON.stringify(st.qlocal));
      if(st.qnome)localStorage.setItem('iracema-qnome-v1',JSON.stringify(st.qnome));
      if(st.qnomets)localStorage.setItem('iracema-qnomets-v1',JSON.stringify(st.qnomets));
      if(st.qlocalts)localStorage.setItem('iracema-qlocalts-v1',JSON.stringify(st.qlocalts));
      if(st.locaists)localStorage.setItem('iracema-locaists-v1',JSON.stringify(st.locaists));
      if(st.randomizacoes)localStorage.setItem('iracema-randomizacoes-v1',JSON.stringify(st.randomizacoes));
      if(st.notas_campo)localStorage.setItem('iracema-notas-v1',JSON.stringify(st.notas_campo));
      if(st._deletedQuadras)localStorage.setItem('iracema-delq-v1',JSON.stringify(st._deletedQuadras));
      if(st._deletedLocais)localStorage.setItem('iracema-dell-v1',JSON.stringify(st._deletedLocais));
      if(st._deletedNotas)localStorage.setItem('iracema-deln-v1',JSON.stringify(st._deletedNotas));
      if(st.itens)localStorage.setItem('agracta-itens-v1',JSON.stringify(st.itens));
      if(st.itensts)localStorage.setItem('agracta-itens-ts-v1',JSON.stringify(st.itensts));
      if(st._deletedItens)localStorage.setItem('agracta-itens-del-v1',JSON.stringify(st._deletedItens));
      if(st.equipamentos)localStorage.setItem('agracta-equip-v1',JSON.stringify(st.equipamentos));
      if(st.equipamentosts)localStorage.setItem('agracta-equip-ts-v1',JSON.stringify(st.equipamentosts));
      if(st._deletedEquipamentos)localStorage.setItem('agracta-equip-del-v1',JSON.stringify(st._deletedEquipamentos));
      if(st.tarefas)localStorage.setItem('agracta-tarefas-v1',JSON.stringify(st.tarefas));
      if(st.tarefasts)localStorage.setItem('agracta-tarefas-ts-v1',JSON.stringify(st.tarefasts));
      if(st._deletedRandomizacoes)localStorage.setItem('iracema-randomizacoes-del-v1',JSON.stringify(st._deletedRandomizacoes));
      /* Devolve o lugar em que a pessoa estava. So quando ele ainda existe entre
         os lugares restaurados: apontar para um lugar apagado faria o app cair no
         mesmo palpite que esta restauracao existe para evitar. */
      if(localAtivo&&st.locais&&st.locais[localAtivo])localStorage.setItem('iracema-local-ativo',localAtivo);
      localStorage.setItem('iracema-unsaved','true');
      localStorage.setItem(LOCAL_STATE_TS_KEY,String(savedAt||Date.now()));
      window._agractaLocalSaveOk=true;
      return true;
    }catch(e){window._agractaLocalSaveOk=false;return false;}
  }
  try{
    if(!window._agAbaInativa&&sessionStorage.getItem('agracta-idb-restored')!=='1'){
      checkpointGet().then(function(snap){
        /* Segunda aba não grava nada no aparelho: restaurar aqui recarregava a página sem parar. */
        if(!window._agAbaInativa&&snap&&snap.state&&meaningful(snap.state)){
          var temLocal=!!localStorage.getItem('iracema-v7');
          var localTs=parseInt(localStorage.getItem(LOCAL_STATE_TS_KEY)||'0',10)||0;
          var atual=localState(),iguais=false;
          try{iguais=mesmoEstado(atual,snap.state);}catch(e){}
          if(iguais){
            try{localStorage.setItem(LOCAL_STATE_TS_KEY,String(snap.savedAt||localTs||Date.now()));}catch(e){}
            sessionStorage.setItem('agracta-idb-restored','1');
            return;
          }
          if(!temLocal || (snap.savedAt||0)>localTs){
            if(restoreCheckpointToLocal(snap.state,snap.savedAt,snap.localAtivo)){
              sessionStorage.setItem('agracta-idb-restored','1');
              location.reload();
            }else aplicarCofreNaMemoria(snap);
          }
        }
      });
    }
  }catch(e){}

  var originalSave=window.save;
  if(typeof originalSave==='function'){
    window.save=function(){
      var out=originalSave.apply(this,arguments);
      checkpointPut(localState()).catch(checkpointFalhou);
      return out;
    };
  }

  /* O SDK do Firestore nao entrega a quem grava o erro de cota, de rede ou de
     login: guarda o lote, tenta de novo e so escreve a queixa no console. O
     Firestore traz a propria copia do logger (firebase.onLog nao chega nele),
     entao a escuta e no console: le a linha do SDK, guarda a hora da ultima
     queixa de cada tipo e entrega a mensagem ao console como sempre. */
  function _registraQueixa(txt){
    var t=String(txt||''),tipo='';
    if(/resource-exhausted|quota exceeded/i.test(t))tipo='cota';
    else if(/unauthenticated/i.test(t))tipo='login';
    else if(/permission-denied|insufficient permissions/i.test(t))tipo='permissao';
    else if(/could not reach cloud firestore|transport errored|unavailable/i.test(t))tipo='rede';
    if(!tipo)return;
    FB.queixas=FB.queixas||{};FB.queixas[tipo]=Date.now();FB.ultimaQueixa=t.slice(0,300);
  }
  function _escutarQueixasDoSdk(){
    if(FB.escutaSdk||typeof console==='undefined')return;
    FB.escutaSdk=true;
    ['error','warn'].forEach(function(nivel){
      var orig=console[nivel];
      if(typeof orig!=='function')return;
      console[nivel]=function(){
        try{
          var a0=arguments[0];
          if(typeof a0==='string'&&a0.indexOf('@firebase/firestore')>=0)
            _registraQueixa(Array.prototype.slice.call(arguments,1).join(' '));
        }catch(e){}
        return orig.apply(console,arguments);
      };
    });
  }
  function firebaseInit(){
    if(FB.ready)return FB;
    if(!configured())return null;
    _escutarQueixasDoSdk();
    try{
      FB.app=window.firebase.apps&&window.firebase.apps.length?window.firebase.app():window.firebase.initializeApp(CFG);
      FB.auth=window.firebase.auth();
      FB.db=window.firebase.firestore();
      try{FB.db.settings({ignoreUndefinedProperties:true,merge:true});}catch(e){}
      /* Não habilitar enablePersistence() aqui. O SDK do Firestore mantém outra
         base IndexedDB e outra fila além do cofre local do Agracta. Em Chrome /
         WebKit essa persistência pode ficar inválida depois que a aba volta do
         segundo plano (INTERNAL ASSERTION FAILED: Unexpected state). Com o cache
         padrão em memória, uma tentativa sem rede continua marcada como pendente
         pelo Agracta e é reenviada a partir do checkpoint quando a conexão volta. */
      try{FB.auth.setPersistence(window.firebase.auth.Auth.Persistence.LOCAL);}catch(e){}
      FB.ready=true;
      return FB;
    }catch(e){
      console.error('[Agracta Firebase] inicialização:',e);
      return null;
    }
  }
  /* REGISTRO DAS IDAS AO LOGIN. A tela de login pisca por um segundo e a frase
     dela não dá para ler; aqui fica, neste aparelho, a hora e o motivo das
     últimas 30 vezes. Para conferir: agractaLoginRegistro() no console, ou
     localStorage 'agracta-login-registro'. Não sai do aparelho. */
  var LOGIN_LOG_KEY='agracta-login-registro';
  function _registrarLogin(motivo){
    try{
      var l=JSON.parse(localStorage.getItem(LOGIN_LOG_KEY)||'[]');if(!Array.isArray(l))l=[];
      l.push({em:new Date().toISOString(),motivo:String(motivo||''),email:String((FB.user&&FB.user.email)||'')});
      localStorage.setItem(LOGIN_LOG_KEY,JSON.stringify(l.slice(-30)));
    }catch(e){}
  }
  window.agractaLoginRegistro=function(){try{return JSON.parse(localStorage.getItem(LOGIN_LOG_KEY)||'[]');}catch(e){return [];}};
  function trustedDevice(){
    try{
      var t=JSON.parse(localStorage.getItem(TRUST_KEY)||'null');
      if(!t||t.v!==TRUST_VERSION||!t.uid||!t.email||!t.authenticatedAt)return null;
      return t;
    }catch(e){return null;}
  }
  function rememberTrustedUser(user,nome){
    if(!user||!user.uid||!user.email)return null;
    var old=trustedDevice()||{};
    var t={
      v:TRUST_VERSION,uid:String(user.uid),email:String(user.email).trim().toLowerCase(),
      name:String(nome||user.displayName||(trustedForUser(user)&&old.name)||'').trim(),authenticatedAt:Date.now()
    };
    try{localStorage.setItem(TRUST_KEY,JSON.stringify(t));}catch(e){return null;}
    return t;
  }
  function trustedForUser(user){
    var t=trustedDevice();
    return !!(t&&user&&String(t.uid)===String(user.uid)&&t.email===String(user.email||'').trim().toLowerCase());
  }
  /* APARELHO AUTORIZADO. O modo offline existe para quem JÁ ENTROU: o técnico que
     autenticou de manhã e passa o dia no talhão sem sinal. Não é porta lateral para
     quem nunca entrou: sem a marca de um login real (rememberTrustedUser, gravada só
     depois de ler o workspace), offline mostra a tela de login. Sair apaga a marca.

     O QUE ISTO NÃO RESOLVE, e é honesto dizer: os dados continuam em localStorage,
     em claro. Quem tiver o aparelho desbloqueado e abrir o inspetor do navegador lê
     tudo, com ou sem portão. Fechar isso exige cifrar o armazenamento local, que é
     outra decisão. */
  function offlineAccessAllowed(){return !!(trustedDevice()&&hasLocalRecords());}
  /* txt é EMENDADO ao texto do selo offline, que já diz "sessão local · sem
     sincronização" (cloudBadge, no app.js): passe só o que falta dizer, ou nada. */
  function startLocal(txt){
    if(!window._appStarted)window._appStarted=true;
    window._cloudInitDone=true;
    try{hideAuthGate();}catch(e){}
    try{cloudBadge('offline','=↻ salvando neste aparelho…');}catch(e){}
    checkpointPut(localState(),true).then(function(){
      try{cloudBadge('offline',txt||'=⌁ sessão local · sem sincronização');}catch(e){}
    }).catch(function(e){
      try{cloudBadge('error','— falha ao salvar neste aparelho');}catch(_e){}
      console.error('[Agracta offline] checkpoint:',e);
    });
  }
  function hasLocalRecords(){return meaningful(localState());}
  function addOfflineButton(){
    var box=document.querySelector('.auth-box');
    var trust=trustedDevice();
    if(!box||document.getElementById('authOfflineBtn')||!trust||!hasLocalRecords())return;
    var nome=String(trust.name||'').trim();
    try{if(!nome&&typeof window._currentUserName==='function')nome=String(window._currentUserName()||'').trim();}catch(e){}
    var nomeWrap=null;
    if(!nome){
      nomeWrap=document.createElement('label');
      nomeWrap.id='authOfflineNameWrap';
      nomeWrap.style.cssText='display:block;margin-top:14px;text-align:left;color:#5c6b62;font:650 12px/1.35 system-ui,sans-serif';
      nomeWrap.innerHTML='Seu nome no registro BPL<input id="authOfflineName" type="text" autocomplete="name" maxlength="120" placeholder="Ex.: Sobrenome, N. N. — CRBio-00" style="display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:12px 13px;border:1px solid var(--gp-line,#cfd8d1);border-radius:12px;background:var(--gp-s1,#fff);color:var(--gp-text,#26352c);font:600 14px system-ui,sans-serif;outline:none"><small style="display:block;margin-top:5px;color:var(--gp-text-2,#7a887f);font-weight:500">Fica salvo neste aparelho e aparece no lugar do e-mail.</small>';
    }
    var b=document.createElement('button');
    b.id='authOfflineBtn';b.type='button';b.className='auth-btn';
    b.style.cssText='margin-top:9px;background:#eef2ee;color:#35443b;border:1px solid #cfd8d1';
    b.textContent='Entrar sem conexão neste aparelho';
    b.onclick=function(){
      var n=nome;
      if(!n){var inp=document.getElementById('authOfflineName');n=String((inp&&inp.value)||'').trim();}
      if(!n||n.length<3){try{authErr('Informe o nome da pessoa responsável antes de continuar offline.');}catch(e){}var el=document.getElementById('authOfflineName');if(el)el.focus();return;}
      window._authUser={id:trust.uid,uid:trust.uid,email:trust.email,email_verified:true,
        displayName:n,name:n,offline:true};
      try{if(typeof window._gravarNomeAssinatura==='function')window._gravarNomeAssinatura(n);}catch(e){}
      rememberTrustedUser({uid:trust.uid,email:trust.email,displayName:n},n);
      startLocal();
    };
    var foot=box.querySelector('.auth-foot');
    if(nomeWrap)box.insertBefore(nomeWrap,foot||null);
    box.insertBefore(b,foot||null);
  }
  window._agBotaoOffline=addOfflineButton; /* também na espera do login (acesso-horario.js) */
  var originalBuildAuthGate=window.buildAuthGate;
  window.buildAuthGate=function(){
    if(typeof originalBuildAuthGate==='function')originalBuildAuthGate();
    addOfflineButton();
  };
  var originalShowAuthGate=window.showAuthGate;
  window.showAuthGate=function(){
    if(typeof originalShowAuthGate==='function')originalShowAuthGate();
    setTimeout(addOfflineButton,0);
  };

  /* Uma promessa de uma sessão não pode validar ou gravar pela seguinte,
     mesmo se a mesma conta entrar de novo antes da resposta. */
  function conferirSessao(sessao){
    if(sessao!==FB.sessao)throw new Error('Sessão encerrada');
  }
  function trocarSessao(user){
    var anterior=FB.user;
    FB.sessao={};
    FB.user=user;
    if(!anterior)return;
    if(FB.unsub){try{FB.unsub();}catch(e){}FB.unsub=null;}
    clearTimeout(window._fbPullTimer);clearTimeout(FB.timer);_zerarEspera();
    clearTimeout(FB.releTimer);clearTimeout(FB.reassinaTimer);FB.releTimer=FB.reassinaTimer=null;
    FB.releituras=FB.reassinaturas=0;FB.vistoNaNuvem=null;
    FB.timer=FB.pullPromise=FB.pushPromise=FB.queuedState=FB.writePlan=null;
    FB.pushing=FB.pulling=FB.lerDepois=window._cloudSavingActive=false;
    FB.pendingWrites=0;FB.revAvisado='';FB.recusaTentada=0;
    FB.ecoPausado=0;FB.ecos=[];FB.regravacoes=0;FB.lacoCfg=null;
    FB.myWrites={};FB.retidos=[];FB._p2pSeenCloud={};
    FB.colegaVisto='';FB.pendenteDesde=0;FB.descartarAlheio='';FB.descartarSeq=0;
    window._agractaLeituraOk=0;
    if(!user||user.uid!==anterior.uid||user.email!==anterior.email){
      /* Também quando a sessão acaba sem outra entrar (janela de horário,
         Firebase encerrou): a pendência continua sendo de quem saiu. */
      if(window._unsavedChanges && anterior.email){
        try{if(!localStorage.getItem(PENDENTE_DE_KEY))localStorage.setItem(PENDENTE_DE_KEY,anterior.email.toLowerCase());}catch(e){}
      }
      if(user && !trustedForUser(user)){
        try{localStorage.removeItem(TRUST_KEY);}catch(e){}
      }
      window._perfisCache=[];
      try{if(typeof _limpaAvisoSync==='function')_limpaAvisoSync();}catch(e){}
      apagarCacheRemoto();
    }
  }
  function onFirebaseUser(user){
    trocarSessao(user);
    var sessao=FB.sessao;
    window._authUser=user?{
      id:user.uid,uid:user.uid,email:user.email||'',email_verified:!!user.emailVerified,
      displayName:user.displayName||'',name:user.displayName||''
    }:null;
    if(user){
      _avisarPendenciaDeOutro(user);
      if(trustedForUser(user)){
        try{hideAuthGate();}catch(e){}
      }else{
        _registrarLogin('entrada: aparelho sem a marca de autorizado, verificando');
        try{buildAuthGate();showAuthGate();authErr('Verificando permissão de acesso…');authBusy(true);}catch(e){}
      }
      if(!window._appStarted)window._appStarted=true;
      /* Carrega o nome administrado no roster mesmo para usuários que nunca
         abriram o Painel Admin. Assim a primeira avaliação da sessão já é
         atribuída à pessoa, não ao e-mail. */
      try{
        var email=String(user.email||'').toLowerCase().trim();
        if(email&&FB.db) FB.db.doc(ROOT).collection('members').doc(email).get().then(function(doc){
          if(sessao!==FB.sessao||!doc||!doc.exists)return;
          var m=doc.data()||{}, nome=String(m.nome||'').trim();
          /* Vínculo da conta: a primeira entrada grava o uid no próprio cadastro
             (firestore.rules, vinculoProprio). Daí em diante só esta conta usa o
             cadastro, mesmo que alguém crie outra senha para o mesmo e-mail.
             Recusado (cadastro "sem login" e e-mail não verificado), segue sem. */
          if(!m.uid&&user.uid){
            try{doc.ref.update({uid:user.uid,uidEm:window.firebase.firestore.FieldValue.serverTimestamp()}).catch(function(){});}catch(_e){}
          }
          if(nome&&window._authUser){window._authUser.displayName=nome;window._authUser.name=nome;}
          var arr=window._perfisCache||[];
          var p=arr.find(function(x){return x&&x.email&&String(x.email).toLowerCase().trim()===email;});
          if(p){p.nome=nome||p.nome;p.active=m.active!==false;}
          else arr.push({email:email,nome:nome,active:m.active!==false});
          window._perfisCache=arr;
        }).catch(function(){});
      }catch(e){}
      cloudStart();
    }
  }

  window._saveOwnDisplayName=function(nome){
    nome=String(nome||'').trim();
    if(!nome||!FB.user||typeof FB.user.updateProfile!=='function')return Promise.resolve(false);
    var sessao=FB.sessao;
    return FB.user.updateProfile({displayName:nome}).then(function(){
      if(sessao!==FB.sessao)return false;
      if(window._authUser){window._authUser.displayName=nome;window._authUser.name=nome;}
      return true;
    }).catch(function(){return false;});
  };
  window.authInit=function(){
    if(!firebaseInit()){
      buildAuthGate();showAuthGate();
      try{authErr(offlineAccessAllowed()
        ? 'Sem conexão com o login. Use a entrada offline deste aparelho.'
        : 'Sem conexão com o login. Este aparelho precisa entrar online ao menos uma vez.');}catch(e){}
      return;
    }
    buildAuthGate();
    FB.auth.onAuthStateChanged(function(user){
      if(user)onFirebaseUser(user);
      else{
        if(FB.user)_registrarLogin('sessão do Firebase encerrada no aparelho');
        trocarSessao(null);window._authUser=null;
        /* O modo local continua disponível no botão, mas a tela de login precisa
           aparecer para que o usuário consiga retomar a sincronização. */
        showAuthGate();
      }
    });
  };
  window.doLogin=function(){
    if(!firebaseInit()){authErr('Firebase ainda não configurado.');return;}
    var email=((document.getElementById('authEmail')||{}).value||'').trim();
    var pass=(document.getElementById('authPass')||{}).value||'';
    if(!email||!pass){authErr('Preencha e-mail e senha.');return;}
    authErr('');authBusy(true);
    FB.auth.signInWithEmailAndPassword(email,pass).then(function(){
      authBusy(false);
    }).catch(function(err){
      authBusy(false);
      var msg=(err&&(/invalid-credential|wrong-password|user-not-found/.test(err.code||'')))?'E-mail ou senha incorretos.':
        ((err&&err.code==='auth/too-many-requests')?'Muitas tentativas. Aguarde alguns minutos.':'Não foi possível entrar: '+(err.message||err));
      authErr(msg);
    });
  };
  /* SAIR COM PENDÊNCIA. Antes saía sem tentar enviar: o que ficou no aparelho
     subia no próximo login com o nome de quem entrasse (histórico e updatedBy
     de outra pessoa). Agora tenta enviar (até 10 s); se sobrar pendência,
     pergunta, e guarda de quem ela é para avisar no próximo login. */
  var PENDENTE_DE_KEY='agracta-pendente-de';
  window.doLogout=function(){
    if(typeof closeMainMenu==='function')closeMainMenu();
    var quem=String((FB.user&&FB.user.email)||'').toLowerCase();
    if(!window._unsavedChanges){try{localStorage.removeItem(PENDENTE_DE_KEY);}catch(_e){}_sairAgora();return Promise.resolve(true);}
    var tentativa=(window._unsavedChanges&&FB.user&&FB.db&&(typeof navigator==='undefined'||navigator.onLine!==false)&&typeof window.cloudSave==='function')
      ?_comPrazo(Promise.resolve(window.cloudSave()),10000).catch(function(){return false;}):Promise.resolve(false);
    if(window._unsavedChanges&&typeof _stxToast==='function')try{_stxToast('Enviando o que falta antes de sair…');}catch(_e){}
    return tentativa.then(function(){
      if(window._unsavedChanges){
        var ok=typeof window.confirm!=='function'||window.confirm(
          'Há alterações deste aparelho que ainda não subiram para a nuvem.\n\n'+
          'Se sair agora, elas ficam guardadas aqui e sobem no próximo login — registradas em nome de quem entrar.\n\nSair mesmo assim?');
        if(!ok)return false;
        try{if(quem)localStorage.setItem(PENDENTE_DE_KEY,quem);}catch(_e){}
      }else{try{localStorage.removeItem(PENDENTE_DE_KEY);}catch(_e){}}
      _sairAgora();
      return true;
    });
  };
  function _sairAgora(){
    if(FB.unsub){try{FB.unsub();}catch(_e){}FB.unsub=null;}
    checkpointPut(localState(),true).catch(checkpointFalhou);
    try{localStorage.removeItem(TRUST_KEY);}catch(e){}
    if(FB.auth)FB.auth.signOut();
    trocarSessao(null);window._authUser=null;
    showAuthGate();
  }
  /* Entrou outra pessoa num aparelho com pendência de quem saiu: avisa. */
  function _avisarPendenciaDeOutro(user){
    try{
      var de=localStorage.getItem(PENDENTE_DE_KEY)||'',eu=String((user&&user.email)||'').toLowerCase();
      if(!de)return;
      /* Nada pendente (já subiu): não há o que perguntar. */
      if(de===eu||!window._unsavedChanges){localStorage.removeItem(PENDENTE_DE_KEY);return;}
      /* As regras só aceitam histórico em nome de quem está logado, então não
         há como enviar "em nome de" quem saiu. Quem entrou decide: enviar em
         seu nome, ou deixar de fora (uma cópia de segurança guarda o que era
         do outro, e o aparelho fica com o que está na nuvem). */
      var enviar=typeof window.confirm!=='function'||window.confirm(
        'Este aparelho tem alterações de '+de+' que ainda não subiram para a nuvem.\n\n'+
        'OK: enviar agora, registradas em SEU nome.\n'+
        'Cancelar: não enviar. Uma cópia de segurança guarda essas alterações e o aparelho fica com o que está na nuvem.');
      if(!enviar){
        FB.descartarAlheio=de;FB.descartarSeq=FB.localSeq||0;
        try{if(typeof window.safetyBackup==='function')window.safetyBackup('alterações de '+de+' não enviadas');}catch(_e){}
        return; /* a marca só sai depois da leitura que descartou */
      }
      if(typeof _stxToast==='function')_stxToast('As alterações de '+de+' vão subir em seu nome.');
      localStorage.removeItem(PENDENTE_DE_KEY);
    }catch(_e){}
  }

  /* Arquivo de finalizações anteriores: só recebe itens (BPL — nada sai).
     Junta sem perder: o que veio no documento do estudo (aparelho em versão
     antiga ainda grava ali) e o que está em `estudos_arquivo`, sem repetir,
     em ordem de reabertura. */
  function _chaveArquivo(item){
    item=item||{};
    return String(item.reabertoEm||'')+'|'+String(item.reabertoPor||'')+'|'+String(item.motivo||'').slice(0,60);
  }
  function _arquivoFinalizacoes(){
    var vistos={},out=[];
    Array.prototype.forEach.call(arguments,function(lista){
      (Array.isArray(lista)?lista:[]).forEach(function(item){
        if(!item||typeof item!=='object')return;
        var k=_chaveArquivo(item);if(vistos[k])return;vistos[k]=1;out.push(item);
      });
    });
    return out.sort(function(a,b){return String(a.reabertoEm||'').localeCompare(String(b.reabertoEm||''));});
  }
  function _semLapideVazia(o){
    if(!o||typeof o!=='object')return o;
    Object.keys(o).forEach(function(k){
      var v=o[k];
      if(k.indexOf('_deleted')===0&&v&&typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).length)delete o[k];
    });
    return o;
  }
  /* Carimbo no documento sem campo null, como a mescla o devolve
     (_mergeCarimbo descarta null). O carimbo nasce com gps/clima/ndvi null e
     a nuvem guardava os 11 campos; a mescla voltava com menos e o aparelho
     regravava as avaliações sem ninguém editar (5.6.3, "data.carimbo:
     objeto{10} → objeto{11}"). O grupo da rubrica fica: ali null é a
     invalidação ao reabrir, que a mescla respeita. */
  var _RUBRICA_CAMPOS={rubrica:1,rubricaPor:1,rubricaNome:1,rubricaEm:1,rubricaSignificado:1,assinatura:1};
  function _comCarimboCanonico(r){
    if(!r||!r.carimbo||typeof r.carimbo!=='object')return r;
    var c=r.carimbo,o={},mudou=false;
    Object.keys(c).forEach(function(k){if(c[k]==null&&!_RUBRICA_CAMPOS[k])mudou=true;else o[k]=c[k];});
    if(!mudou)return r;
    var out={};Object.keys(r).forEach(function(k){out[k]=r[k];});out.carimbo=o;
    return out;
  }
  /* Lápide de quadra nunca vale para `__config` (ver cloudMerge). */
  function _semConfig(t){
    if(!t||typeof t!=='object')return {};
    if(!Object.prototype.hasOwnProperty.call(t,'__config'))return t;
    var o={};Object.keys(t).forEach(function(k){if(k!=='__config')o[k]=t[k];});return o;
  }
  function splitState(st){
    var flat={};
    COLLECTIONS.forEach(function(c){flat[c]={};});
    st=st||{};
    flat.config.main=clean({
      data:(st.data&&st.data.__config)||{},
      georef:st.georef||null,georefts:st.georefts||0,
      deletedQuadras:_semConfig(st._deletedQuadras),
      deletedLocais:st._deletedLocais||{},
      deletedNotas:st._deletedNotas||{},
      deletedItens:st._deletedItens||{},
      /* Remoções da biblioteca de randomizações: sem isto a lápide ficava só no
         aparelho que excluiu, e outro aparelho devolvia a randomização à nuvem. */
      deletedRandomizacoes:st._deletedRandomizacoes||{}
    });
    /* Lápides das fichas de equipamento (5.4.6) só entram quando existem.
       Um campo vazio novo na configuração fazia versões diferentes do app
       discordarem do mesmo documento: a nova escrevia `{}`, a antiga apagava,
       e a configuração era regravada sem ninguém editar. buildState aceita a
       ausência (vira `{}`). */
    if(Object.keys(st._deletedEquipamentos||{}).length)
      flat.config.main.deletedEquipamentos=clean(st._deletedEquipamentos);
    /* O banco de itens e global para a organizacao. Cada item ocupa um documento:
       alterar uma dose ou um lote nao regrava o catalogo inteiro, e dois aparelhos
       que criam itens diferentes podem sincronizar sem se atropelar. */
    Object.keys(st.itens||{}).forEach(function(id){
      if((st._deletedItens||{})[id] && (((st.itensts||{})[id]||0)<=(st._deletedItens||{})[id])) return;
      flat.itens[docId(id)]=clean({id:id,value:st.itens[id],ts:(st.itensts||{})[id]||0});
    });
    /* Fichas de equipamento: um documento por aparelho, como os itens. */
    Object.keys(st.equipamentos||{}).forEach(function(id){
      if((st._deletedEquipamentos||{})[id] && (((st.equipamentosts||{})[id]||0)<=(st._deletedEquipamentos||{})[id])) return;
      flat.equipamentos[docId(id)]=clean({id:id,value:st.equipamentos[id],ts:(st.equipamentosts||{})[id]||0});
    });
    /* Tarefas avulsas (modulos/gestao-trabalho.js): uma por documento. Não têm
       lápide: tarefa não se apaga, conclui ou cancela. */
    Object.keys(st.tarefas||{}).forEach(function(id){
      if(!st.tarefas[id])return;
      flat.tarefas[docId(id)]=clean({id:id,value:st.tarefas[id],ts:(st.tarefasts||{})[id]||0});
    });
    Object.keys(st.locais||{}).forEach(function(id){
      /* "Local principal" que o app criou sozinho e ninguém usou: fica no aparelho. */
      var Lv=st.locais[id];
      if(Lv&&Lv._auto&&!((st.locaists||{})[id])&&!Object.keys(st.qlocal||{}).some(function(q){return st.qlocal[q]===id;}))return;
      flat.locais[docId(id)]=clean({id:id,value:st.locais[id],ts:(st.locaists||{})[id]||0});
    });
    Object.keys(st.data||{}).forEach(function(qid){
      if(qid==='__config')return;
      if(qid==='__isms'){
        flat.quadras[docId('__isms')]=clean({id:'__isms',data:clone(st.data[qid]||{})});
        return;
      }
      var q=clone(st.data[qid]||{}),studies=q.estudos||[];
      delete q.estudos;
      /* Lápide vazia não é gravada (ver cloudMerge): `{}` de um lado e
         ausente do outro nunca convergia (quadras na 5.6.1, estudos na 5.6.2). */
      _semLapideVazia(q);
      flat.quadras[docId(qid)]=clean({
        id:qid,data:q,geo:(st.qgeo||{})[qid]||null,
        geoTs:(st.qgeots||{})[qid]||0,
        nome:(st.qnome||{})[qid]||qid,nomeTs:(st.qnomets||{})[qid]||0,
        localId:(st.qlocal||{})[qid]||'iracemapolis',localTs:(st.qlocalts||{})[qid]||0
      });
      studies.forEach(function(s,si){
        if(!s||!s.id)return;
        var study=clone(s),apps=study.aplicacoes||[],avs=study.avaliacoes||[];
        delete study.aplicacoes;delete study.avaliacoes;
        _semLapideVazia(study);
        /* O arquivo de finalizações anteriores sai do documento do estudo: cada
           reabertura guarda a finalização inteira (com rubrica desenhada antiga,
           ~110 KB) e ele só cresce — algumas reaberturas levariam o estudo além
           de 1 MB, que o Firestore recusa, e aí nada mais sobe. Uma finalização
           arquivada por documento. `estudos_arquivo` vem antes de `estudos` na
           gravação: o arquivo existe no servidor antes de sair do estudo. */
        var arq=_arquivoFinalizacoes(study.finalizacoesAnteriores);
        delete study.finalizacoesAnteriores;
        arq.forEach(function(item){
          var chave=s.id+'|fin|'+_chaveArquivo(item);
          flat.estudos_arquivo[docId(chave)]=clean({chave:chave,estudoId:s.id,tipo:'finalizacaoAnterior',
            reabertoEm:item.reabertoEm||'',data:item});
        });
        flat.estudos[docId(s.id)]=clean({id:s.id,quadraId:qid,order:si,data:study});
        apps.forEach(function(a,ai){
          if(a&&a.id)flat.aplicacoes[docId(a.id)]=clean({id:a.id,estudoId:s.id,order:ai,data:_comCarimboCanonico(a)});
        });
        avs.forEach(function(a,vi){
          if(!a||!a.id)return;
          var av=_comCarimboCanonico(clone(a)),notas=av.notas||{},metas=av.notasMeta||{};
          delete av.notas;delete av.notasMeta;
          /* bruto (sub-amostras / razão n-N) e varcfg são indexados por NOME DE VARIÁVEL, que é
             texto livre — e o Firestore recusa campo vazio ou com prefixo '__', derrubando o batch
             inteiro. Vão como string JSON: nome de variável nenhum vira nome de campo. */
          var brutoJson='',varcfgJson='';
          /* Com as chaves em ordem: a mescla une os dois lados na ordem de quem é
             mais novo, e o mesmo bruto saía como outro texto a cada volta. O
             documento nunca convergia ("Não converge: data.brutoJson", rodada de
             21/12 na 5.8.0). */
          try{ if(av.bruto&&Object.keys(av.bruto).length) brutoJson=stable(clone(av.bruto)); }catch(e){}
          try{ if(av.varcfg&&Object.keys(av.varcfg).length) varcfgJson=stable(clone(av.varcfg)); }catch(e){}
          delete av.bruto; delete av.varcfg;
          if(brutoJson) av.brutoJson=brutoJson;
          if(varcfgJson) av.varcfgJson=varcfgJson;
          var avKey=s.id+'|'+a.id;
          /* notas/notasMeta vão DENTRO do doc da avaliação: 1 documento por avaliação em vez de
             1 por célula. readRemote() lê a coleção inteira a cada pull, então cada célula solta
             custava uma leitura por sincronização — era o que estourava a cota diária.
             Os docs antigos de 'lancamentos' ficam órfãos e o próprio queueOps os apaga.
             Parcela/variável agora são NOMES DE CAMPO; as que o Firestore recusa (vazias ou
             começando com '__') continuam indo como doc solto, senão o batch inteiro falharia. */
          var notasOk={},metasOk={};
          Object.keys(notas).forEach(function(parcela){
            Object.keys(notas[parcela]||{}).forEach(function(variavel){
              var meta=(metas[parcela]&&metas[parcela][variavel])||null;
              if(campoSeguro(parcela)&&campoSeguro(variavel)){
                (notasOk[parcela]=notasOk[parcela]||{})[variavel]=notas[parcela][variavel];
                if(meta)(metasOk[parcela]=metasOk[parcela]||{})[variavel]=meta;
                return;
              }
              var key=avKey+'|'+parcela+'|'+variavel;
              flat.lancamentos[docId(key)]=clean({
                key:key,avaliacaoKey:avKey,parcela:parcela,variavel:variavel,
                valor:notas[parcela][variavel],meta:meta
              });
            });
          });
          /* LEITURA DUPLA (26/12): a leitura apagada não tem média, e a célula ficava
             sem a hora na nuvem. Sem a hora, o outro aparelho não sabia que foi
             apagada e o valor antigo ficava. */
          if(av.avaliadores)Object.keys(metas).forEach(function(parcela){
            Object.keys(metas[parcela]||{}).forEach(function(variavel){
              if(!campoSeguro(parcela)||!campoSeguro(variavel)||(metasOk[parcela]||{})[variavel]||(notas[parcela]||{})[variavel]!==undefined)return;
              if(!Object.keys(av.avaliadores).some(function(q){return (((av.avaliadores[q]||{}).notas||{})[parcela]||{})[variavel]!==undefined;}))return;
              (metasOk[parcela]=metasOk[parcela]||{})[variavel]=metas[parcela][variavel];
            });
          });
          flat.avaliacoes[docId(avKey)]=clean({
            key:avKey,id:a.id,estudoId:s.id,order:vi,data:av,
            notas:notasOk,notasMeta:metasOk
          });
        });
      });
    });
    (st.notas_campo||[]).forEach(function(n,ni){
      if(!n||!n.id)return;
      /* A foto nunca sobe: fica no aparelho. Só a etiqueta `fotoLocal` viaja. */
      var note=clone(n);
      delete note.foto;
      flat.notas_campo[docId(n.id)]=clean({id:n.id,order:ni,data:note});
    });
    (st.randomizacoes||[]).forEach(function(r,ri){
      if(r&&r.id)flat.randomizacoes[docId(r.id)]=clean({id:r.id,order:ri,data:r});
    });
    COLLECTIONS.forEach(function(c){
      Object.keys(flat[c]).forEach(function(id){flat[c][id]=firestoreEncode(flat[c][id]);});
    });
    return flat;
  }

  function blankState(){
    return {data:{},qgeo:{},qgeots:{},georef:null,georefts:0,locais:{},qlocal:{},qnome:{},
      qnomets:{},qlocalts:{},locaists:{},randomizacoes:[],notas_campo:[],
      itens:{},itensts:{},_deletedItens:{},
      equipamentos:{},equipamentosts:{},_deletedEquipamentos:{},
      tarefas:{},tarefasts:{},
      _deletedQuadras:{},_deletedLocais:{},_deletedNotas:{},_deletedRandomizacoes:{},rev:0};
  }
  function buildState(flat,meta){
    var decoded={};
    COLLECTIONS.forEach(function(c){
      decoded[c]={};
      Object.keys((flat&&flat[c])||{}).forEach(function(id){decoded[c][id]=firestoreDecode(flat[c][id]);});
    });
    flat=decoded;
    var st=blankState(),studies={},avs={},notes={},media={};
    var cfg=flat.config.main||{};
    st.data.__config=clone(cfg.data||{});
    st.georef=clone(cfg.georef||null);st.georefts=cfg.georefts||0;
    st._deletedQuadras=_semConfig(clone(cfg.deletedQuadras||{}));
    st._deletedLocais=clone(cfg.deletedLocais||{});
    st._deletedNotas=clone(cfg.deletedNotas||{});
    st._deletedItens=clone(cfg.deletedItens||{});
    st._deletedEquipamentos=clone(cfg.deletedEquipamentos||{});
    st._deletedRandomizacoes=clone(cfg.deletedRandomizacoes||{});
    Object.keys(flat.itens).forEach(function(k){
      var r=flat.itens[k]; if(!r||!r.id)return;
      st.itens[r.id]=clone(r.value||{});st.itensts[r.id]=r.ts||0;
    });
    Object.keys(flat.equipamentos||{}).forEach(function(k){
      var r=flat.equipamentos[k]; if(!r||!r.id)return;
      st.equipamentos[r.id]=clone(r.value||{});st.equipamentosts[r.id]=r.ts||0;
    });
    Object.keys(flat.tarefas||{}).forEach(function(k){
      var r=flat.tarefas[k]; if(!r||!r.id)return;
      st.tarefas[r.id]=clone(r.value||{});st.tarefasts[r.id]=r.ts||0;
    });
    Object.keys(flat.locais).forEach(function(k){var r=flat.locais[k];st.locais[r.id]=clone(r.value||{});st.locaists[r.id]=r.ts||0;});
    Object.keys(flat.quadras).forEach(function(k){
      var r=flat.quadras[k];
      if(r&&r.id==='__isms'){st.data.__isms=clone(r.data||{});return;}
      var q=clone(r.data||{});q.estudos=[];st.data[r.id]=q;
      if(r.geo)st.qgeo[r.id]=clone(r.geo);st.qgeots[r.id]=r.geoTs||0;
      st.qnome[r.id]=r.nome||r.id;st.qnomets[r.id]=r.nomeTs||0;
      st.qlocal[r.id]=r.localId||'iracemapolis';st.qlocalts[r.id]=r.localTs||0;
    });
    Object.keys(flat.estudos).forEach(function(k){
      var r=flat.estudos[k],s=clone(r.data||{});s.id=r.id;s.aplicacoes=[];s.avaliacoes=[];
      studies[r.id]={row:r,value:s};
      /* Estudo cujo documento de quadra sumiu (qualquer membro apaga uma
         quadra) não some junto: sem isto o próximo aparelho com papel de
         excluir que gravasse apagava o estudo, que só ele podia apagar. */
      if(!st.data[r.quadraId]&&r.quadraId!=null&&r.quadraId!==''&&r.quadraId!=='__config')st.data[r.quadraId]={estudos:[]};
      if(st.data[r.quadraId])st.data[r.quadraId].estudos.push({order:r.order||0,value:s});
    });
    /* Lápide de quadra que ainda tem estudo na nuvem não vale. Qualquer membro
       grava config/main (o técnico exclui quadra vazia), mas só quem pode
       excluir apaga estudo — e quem exclui uma quadra com estudos apaga os
       estudos no mesmo envio. Lápide com estudo vivo é de quem não podia:
       aplicá-la fazia o aparelho do supervisor apagar os estudos na mescla.
       A lápide que ESTE aparelho pôs continua valendo (vem do estado local). */
    delete st._deletedQuadras.__isms;
    Object.keys(st._deletedQuadras).forEach(function(qid){
      var q=st.data[qid];
      if(qid!=='__config'&&q&&(q.estudos||[]).length)delete st._deletedQuadras[qid];
    });
    Object.keys(st.data).forEach(function(qid){
      if(qid!=='__config')st.data[qid].estudos=(st.data[qid].estudos||[]).sort(_porOrdem).map(function(x){return x.value;});
    });
    var arquivo={};
    Object.keys(flat.estudos_arquivo||{}).forEach(function(k){
      var r=flat.estudos_arquivo[k];
      if(r&&r.tipo==='finalizacaoAnterior'&&r.data)(arquivo[r.estudoId]=arquivo[r.estudoId]||[]).push(clone(r.data));
    });
    Object.keys(studies).forEach(function(id){
      var s=studies[id].value,junto=_arquivoFinalizacoes(s.finalizacoesAnteriores,arquivo[id]);
      if(junto.length)s.finalizacoesAnteriores=junto;
    });
    Object.keys(flat.aplicacoes).forEach(function(k){
      var r=flat.aplicacoes[k],s=studies[r.estudoId];
      if(s)s.value.aplicacoes.push({order:r.order||0,value:clone(r.data||{})});
    });
    Object.keys(flat.avaliacoes).forEach(function(k){
      var r=flat.avaliacoes[k],s=studies[r.estudoId];
      if(!s)return;
      var a=clone(r.data||{});a.id=r.id;a.notas=clone(r.notas||{});a.notasMeta=clone(r.notasMeta||{});
      if(a.brutoJson!=null){ try{ a.bruto=JSON.parse(a.brutoJson)||{}; }catch(e){ a.bruto={}; } delete a.brutoJson; }
      if(a.varcfgJson!=null){ try{ a.varcfg=JSON.parse(a.varcfgJson)||{}; }catch(e){ a.varcfg={}; } delete a.varcfgJson; }
      avs[r.key]=a;
      s.value.avaliacoes.push({order:r.order||0,value:a});
    });
    Object.keys(studies).forEach(function(id){
      var s=studies[id].value;
      s.aplicacoes.sort(_porOrdem);
      s.aplicacoes=s.aplicacoes.map(function(x){return x.value;});
      s.avaliacoes.sort(_porOrdem);
      s.avaliacoes=s.avaliacoes.map(function(x){return x.value;});
    });
    /* compat: células no formato antigo (1 doc por lançamento). Só preenchem o que o doc da
       avaliação ainda não trouxe — o formato novo tem prioridade durante a transição. */
    Object.keys(flat.lancamentos).forEach(function(k){
      var r=flat.lancamentos[k],a=avs[r.avaliacaoKey];
      if(!a)return;
      var row=(a.notas[r.parcela]=a.notas[r.parcela]||{});
      /* O valor e a autoria são um único lançamento. */
      if(Object.prototype.hasOwnProperty.call(row,r.variavel))return;
      row[r.variavel]=r.valor;
      if(r.meta){
        var mrow=(a.notasMeta[r.parcela]=a.notasMeta[r.parcela]||{});
        if(!mrow[r.variavel])mrow[r.variavel]=clone(r.meta);
      }
    });
    Object.keys(flat.media).forEach(function(k){
      var r=flat.media[k];(media[r.noteId]=media[r.noteId]||[])[r.part||0]=r.data||'';
    });
    Object.keys(flat.notas_campo).forEach(function(k){
      var r=flat.notas_campo[k],n=clone(r.data||{});n.id=r.id;
      /* Foto antiga ainda no servidor: entrega para o app migrar para o aparelho. */
      if(media[r.id]&&!(n.fotoLocal))n.foto=media[r.id].join('');
      notes[r.id]={order:r.order||0,value:n};
    });
    st.notas_campo=Object.keys(notes).map(function(id){return notes[id];}).sort(function(a,b){return a.order-b.order;}).map(function(x){return x.value;});
    st.randomizacoes=Object.keys(flat.randomizacoes).map(function(k){return flat.randomizacoes[k];}).sort(function(a,b){return (a.order||0)-(b.order||0);}).map(function(r){return clone(r.data||{});});
    st.rev=(meta&&meta.rev)||0;
    return st;
  }

  function collectionRef(name){return FB.db.doc(ROOT).collection(name);}
  function remoteToken(meta){return stable(meta||{});}
  function syncConflict(){
    var e=new Error('A nuvem mudou durante a sincronização.');
    e.code='agracta/conflict';return e;
  }
  function readCollection(name){
    return _comPrazo(collectionRef(name).get({source:'server'}),12000).then(function(snap){
      var out={};snap.forEach(function(d){out[d.id]=d.data();});return out;
    });
  }
  function rememberRemote(r){
    FB.remoteFlat=r.flat;FB.lastRev=r.meta.rev||0;
    FB.lastSeenWrite=r.meta.writeId||'';FB.remoteToken=remoteToken(r.meta);
  }
  /* ===== LER SÓ O QUE MUDOU (49a publicação) ================================
     19/10/2026: "não subiu (resource-exhausted)" — a cota diária de leituras
     do plano gratuito do Firebase acabou de manhã e ninguém sincronizava. A
     causa: cada gravação de qualquer pessoa fazia CADA aparelho aberto reler
     o banco INTEIRO (as 12 coleções), e cada abertura do app também. Com a
     equipe lançando junto, eram centenas de documentos lidos por nota lançada.

     Agora o aparelho lê só o que mudou desde a revisão que ele já tem:
       1. cada envio grava, na MESMA transação, um registro em `historico` por
          documento alterado, com o `rev` daquele envio (versoes-core.js);
       2. de posse da revisão L e vendo a raiz em R, o aparelho consulta
          historico com L < rev <= R, e relê só os documentos citados;
       3. a cópia do servidor que ele já tem fica guardada no aparelho
          (IndexedDB, chave 'remoto'), então abrir o app também não relê tudo.

     NA DÚVIDA, LÊ TUDO, como antes. Volta à leitura completa quando:
       - falta registro de alguma revisão entre L e R (envio de app antigo,
         envio que caiu no modo sem histórico, faxina das fotos antigas);
       - o registro cita coleção que não é de dado, ou vem malformado;
       - são revisões ou registros demais (sairia mais caro que ler tudo);
       - a consulta é recusada pelo servidor (regra, índice);
       - a última leitura completa deste aparelho tem mais de 24 h — rede de
         segurança contra qualquer divergência que a regra acima não pegue. */
  var REMOTO_KEY='remoto',REMOTO_VERSAO=1;
  var INCR_MAX_REVS=200,INCR_MAX_REGISTROS=1500,COMPLETA_VALE_MS=24*60*60*1000;
  function _contaDocs(flat){
    var n=0;COLLECTIONS.forEach(function(c){n+=Object.keys((flat||{})[c]||{}).length;});return n;
  }
  function _cacheRemotoLer(){
    return checkpointOpen().then(function(db){
      return new Promise(function(resolve){
        try{
          var tx=db.transaction(CHECKPOINT_STORE,'readonly');
          var req=tx.objectStore(CHECKPOINT_STORE).get(REMOTO_KEY);
          req.onsuccess=function(){var v=req.result||null;db.close();resolve(v);};
          req.onerror=function(){db.close();resolve(null);};
        }catch(e){try{db.close();}catch(_e){}resolve(null);}
      });
    }).catch(function(){return null;});
  }
  function _cacheRemotoGravar(valor){
    return checkpointOpen().then(function(db){
      return new Promise(function(resolve){
        try{
          var tx=db.transaction(CHECKPOINT_STORE,'readwrite'),st=tx.objectStore(CHECKPOINT_STORE);
          if(valor)st.put(valor,REMOTO_KEY);else st.delete(REMOTO_KEY);
          tx.oncomplete=function(){db.close();resolve(true);};
          tx.onerror=tx.onabort=function(){db.close();resolve(false);};
        }catch(e){try{db.close();}catch(_e){}resolve(false);}
      });
    }).catch(function(){return false;});
  }
  /* Uma gravação por vez; se pedirem outra no meio, grava só a mais nova. */
  function salvarCacheRemoto(){
    if(!FB.user||!FB.remoteFlat||!(FB.lastRev>0))return Promise.resolve(false);
    FB.cacheRemotoPendente=true;
    if(FB.cacheRemotoGravando)return FB.cacheRemotoGravando;
    var run=Promise.resolve().then(function laco(){
      if(!FB.cacheRemotoPendente||!FB.user||!FB.remoteFlat)return true;
      FB.cacheRemotoPendente=false;
      var v={versao:REMOTO_VERSAO,email:FB.user.email||'',projeto:CFG.projectId||'',
        rev:FB.lastRev,writeId:FB.lastSeenWrite||'',completaEm:FB.completaEm||0,
        savedAt:Date.now(),flat:FB.remoteFlat};
      return _cacheRemotoGravar(v).then(laco);
    }).finally(function(){FB.cacheRemotoGravando=null;});
    FB.cacheRemotoGravando=run;
    return run;
  }
  function apagarCacheRemoto(){
    FB.remoteFlat=null;FB.remoteToken=null;FB.lastRev=0;FB.lastSeenWrite='';
    FB.completaEm=0;FB.cacheRemotoTentado=false;FB.cacheRemotoPendente=false;
    return _cacheRemotoGravar(null);
  }
  /* Só na primeira leitura da sessão, e só se for do MESMO login e projeto. */
  async function carregarCacheRemoto(){
    if(FB.remoteFlat||FB.cacheRemotoTentado)return;
    FB.cacheRemotoTentado=true;
    var v=await _cacheRemotoLer();
    if(FB.remoteFlat||!v||v.versao!==REMOTO_VERSAO||!v.flat||!(Number(v.rev)>0))return;
    if(!FB.user||v.email!==(FB.user.email||'')||v.projeto!==(CFG.projectId||''))return;
    FB.remoteFlat=v.flat;FB.lastRev=Number(v.rev);FB.lastSeenWrite=v.writeId||'';
    FB.remoteToken=null;FB.completaEm=Number(v.completaEm)||0;
  }
  /* null = não dá para ler só a diferença com segurança: o chamador lê tudo. */
  async function lerIncremental(de,ate){
    if(!(de>0)||!(ate>de)||ate-de>INCR_MAX_REVS)return null;
    var lim=Math.min(INCR_MAX_REGISTROS,Math.max(50,_contaDocs(FB.remoteFlat)));
    var snap;
    try{
      snap=await _comPrazo(collectionRef('historico').where('rev','>',de).where('rev','<=',ate)
        .limit(lim).get({source:'server'}),12000);
    }catch(e){
      /* Recusa da consulta (regra, índice) não é falta de rede: lê tudo. */
      var c=String((e&&e.code)||'');
      if(/permission-denied|failed-precondition|invalid-argument|unimplemented/.test(c))return null;
      throw e;
    }
    var regs=[];snap.forEach(function(d){regs.push(d.data()||{});});
    if(regs.length>=lim)return null;
    var revs={},alvo={},lista=[];
    for(var i=0;i<regs.length;i++){
      var r=regs[i],rv=Number(r.rev);
      if(!(rv>de&&rv<=ate)||COLLECTIONS_GRAVACAO.indexOf(r.colecao)<0||typeof r.docId!=='string'||!r.docId)return null;
      revs[rv]=1;
      var k=r.colecao+'/'+r.docId;
      if(!alvo[k]){alvo[k]=1;lista.push({c:r.colecao,id:r.docId});}
    }
    for(var v=de+1;v<=ate;v++)if(!revs[v])return null;
    var docs=await Promise.all(lista.map(function(x){
      return _comPrazo(collectionRef(x.c).doc(x.id).get({source:'server'}),12000);
    }));
    var flat={};COLLECTIONS.forEach(function(c){flat[c]=Object.assign({},FB.remoteFlat[c]||{});});
    lista.forEach(function(x,j){
      var s=docs[j];
      if(s&&s.exists)flat[x.c][x.id]=s.data();else delete flat[x.c][x.id];
    });
    FB.ultimaIncremental={revs:ate-de,registros:regs.length,documentos:lista.length};
    return flat;
  }
  async function readRemote(force){
    if(!firebaseInit()||!FB.user)throw new Error('sem login');
    var sessao=FB.sessao;
    FB.pulling=true;
    try{
      await carregarCacheRemoto();
      conferirSessao(sessao);
      for(var attempt=0;attempt<5;attempt++){
        var root=await _comPrazo(FB.db.doc(ROOT).get({source:'server'}),12000);
        conferirSessao(sessao);
        var meta=root.exists?root.data():{};
        /* A raiz é barata; só relê as coleções quando a versão mudou. O carimbo
           também detecta os revs repetidos publicados por clientes antigos. */
        if(!force&&FB.remoteFlat&&remoteToken(meta)===FB.remoteToken)
          return {flat:FB.remoteFlat,meta:meta,state:buildState(FB.remoteFlat,meta)};
        var flat=null,modo='completa',rev=Number(meta.rev)||0;
        var completaVencida=!(FB.completaEm>0)||(Date.now()-FB.completaEm)>COMPLETA_VALE_MS;
        if(FB.remoteFlat&&!completaVencida){
          /* A mesma revisão, com o mesmo writeId, é a cópia que já temos. */
          if(rev===FB.lastRev&&meta.writeId&&meta.writeId===FB.lastSeenWrite){flat=FB.remoteFlat;modo='cache';}
          else if(rev>FB.lastRev){flat=await lerIncremental(FB.lastRev,rev);if(flat)modo='incremental';}
        }
        if(!flat){
          var all=await Promise.all(COLLECTIONS.map(readCollection));
          flat={};COLLECTIONS.forEach(function(c,i){flat[c]=all[i]||{};});
        }
        var end=await _comPrazo(FB.db.doc(ROOT).get({source:'server'}),12000);
        conferirSessao(sessao);
        if(remoteToken(meta)!==remoteToken(end.exists?end.data():{}))continue;
        var r={flat:flat,meta:meta,state:buildState(flat,meta)};
        rememberRemote(r);
        FB.ultimaLeitura=modo;
        if(modo==='completa')FB.completaEm=Date.now();
        salvarCacheRemoto();
        return r;
      }
      throw syncConflict();
    }finally{if(sessao===FB.sessao)FB.pulling=false;}
  }
  /* Mesmo número (estudo criado pelo agente): o id desempata, igual em todo aparelho. */
  function _porOrdem(a,b){
    var x=String((a.value||{}).id||''),y=String((b.value||{}).id||'');
    return (a.order-b.order)||(x<y?-1:x>y?1:0);
  }
  /* ORDEM SEM REGRAVAR OS VIZINHOS (26/12). `order` era a posição na lista:
     incluir ou tirar um estudo no começo da quadra renumerava, regravava e punha
     no histórico todos os outros, sem nada ter mudado neles. Se os que já estão
     na nuvem continuam na mesma sequência, cada um fica com o número que tem, e
     só o novo recebe um que caiba no lugar dele. Fora disso, renumera como antes. */
  function _ordemEstavel(next,prev){
    var GRUPO={estudos:'quadraId',aplicacoes:'estudoId',avaliacoes:'estudoId',notas_campo:null,randomizacoes:null};
    Object.keys(GRUPO).forEach(function(c){
      var n=next[c]||{},p=(prev&&prev[c])||{},k=GRUPO[c],grupos={};
      Object.keys(n).forEach(function(id){var g=k?String(n[id][k]):'';(grupos[g]=grupos[g]||[]).push(id);});
      Object.keys(grupos).forEach(function(g){
        var ids=grupos[g].sort(function(a,b){return n[a].order-n[b].order;}),nova=[],i,ult=null,ultId='';
        for(i=0;i<ids.length;i++){
          var a=p[ids[i]],o=(a&&(!k||String(a[k])===g)&&typeof a.order==='number'&&isFinite(a.order))?a.order:null;
          if(o!==null){var idv=String(n[ids[i]].id||'');if(ult!==null&&!(o>ult||(o===ult&&idv>ultId)))return;ult=o;ultId=idv;}
          nova.push(o);
        }
        if(ult===null)return; /* grupo novo: fica a posição */
        for(i=0;i<ids.length;i++){
          if(nova[i]!==null)continue;
          var antes=i?nova[i-1]:null,dep=null,j;
          for(j=i+1;j<ids.length&&dep===null;j++)dep=nova[j];
          nova[i]=dep===null?Math.floor(antes)+1:(antes===null?Math.ceil(dep)-(j-i-1):(antes+dep)/2);
          if((antes!==null&&!(nova[i]>antes))||(dep!==null&&!(nova[i]<dep)))return;
        }
        ids.forEach(function(id,x){n[id].order=nova[x];});
      });
    });
    return next;
  }
  function sameWritable(a,b){
    return COLLECTIONS_GRAVACAO.every(function(c){return stable(a[c]||{})===stable(b[c]||{});});
  }
  function queueOps(next,prev,rev){
    prev=prev||{};var ops=[],pares=[],V=window.VersoesCore;
    FB.historicoAtivo=!!V;
    if(FB.historicoAtivo){
      var porNome=(typeof window._currentUserName==='function'?window._currentUserName():(FB.user.displayName||''))||'';
      V.mudancas(prev,next,COLLECTIONS_GRAVACAO).forEach(function(m){
        var w=opEscrita(m.colecao,m.docId,m.anterior,m.novo);
        if(w.campos)m.campos=w.campos;
        var reg=V.registro(m,rev);
        reg.em=window.firebase.firestore.FieldValue.serverTimestamp();
        reg.por=FB.user.email||'';reg.porNome=String(porNome).slice(0,120);
        if(w.op.bytes==null)w.op.bytes=w.op.data?V.bytes(w.op.data):64;
        /* Id previsível (bug 14): o banco exige este registro, no mesmo envio,
           para estudos, avaliações, aplicações e o arquivo de finalizações. O
           `rev` muda por fatia; writeReconciled refaz o id junto com ele. */
        var refHist=typeof V.idRegistro==='function'?collectionRef('historico').doc(V.idRegistro(rev,m.colecao,m.docId)):collectionRef('historico').doc();
        ops.push(w.op,{type:'set',ref:refHist,data:reg,historico:true});
        var opHist=ops[ops.length-1];
        opHist.bytes=reg.anterior?V.bytes(reg.anterior)+256:256;
        var par=[w.op,opHist];
        if(typeof V.trilhaObrigatoria==='function'&&V.trilhaObrigatoria(m.colecao))par.trilha=true;
        if(m.colecao==='quadras'&&m.docId==='X19pc21z')par.trilha=true;
        pares.push(par);
      });
    }else{
      COLLECTIONS_GRAVACAO.forEach(function(c){
        var n=next[c]||{},p=prev[c]||{};
        Object.keys(n).forEach(function(id){
          if(!p[id]||stable(p[id])!==stable(n[id])){
            var op=opEscrita(c,id,p[id],n[id]).op;
            if(op.bytes==null&&V)op.bytes=op.data?V.bytes(op.data):64;
            ops.push(op);pares.push([op]);
          }
        });
        Object.keys(p).forEach(function(id){
          if(!n[id]){
            var del={type:'delete',ref:collectionRef(c).doc(id),bytes:64};
            ops.push(del);pares.push([del]);
          }
        });
      });
    }
    try{Object.defineProperty(ops,'_pares',{value:pares,enumerable:false});}catch(_e){ops._pares=pares;}
    return ops;
  }
  async function writeReconciled(st){
    var sessao=FB.sessao;
    for(var attempt=0;attempt<6;attempt++){
      conferirSessao(sessao);
      var r=await readRemote(attempt>0);
      conferirSessao(sessao);
      var merged=typeof cloudMerge==='function'?cloudMerge(st,r.state):st;
      var next=_ordemEstavel(splitState(merged),r.flat),newRev=(Number(r.meta.rev)||0)+1;
      /* DOCUMENTO GRANDE DEMAIS FICA DE FORA, O RESTO SOBE. O Firestore recusa
         documento acima de 1 MiB e recusa a transação INTEIRA: um estudo com
         trilha enorme impedia que qualquer outra coisa do aparelho subisse, e a
         nova tentativa a cada 60 s gastava leituras para sempre. O documento
         retido continua no aparelho e o selo avisa qual é. */
      var envio=_semGrandes(next,r.flat);
      if(!isFirebaseAdminEmail(FB.user&&FB.user.email)){
        var qEnv=Object.assign({},envio.flat.quadras||{});
        if(r.flat&&r.flat.quadras&&r.flat.quadras['X19pc21z'])qEnv['X19pc21z']=clone(r.flat.quadras['X19pc21z']);
        else delete qEnv['X19pc21z'];
        envio.flat=Object.assign({},envio.flat,{quadras:qEnv});
      }
      /* Mesma mudança só na configuração, gravação após gravação: é laço,
         venha de onde vier (ver _configEmLaco). A configuração fica como está
         na nuvem; o resto sobe normalmente. */
      var _sigCfg=_configEmLaco(envio.flat,r.flat);
      if(_sigCfg){
        envio.flat=Object.assign({},envio.flat,{config:r.flat.config||{}});
      }
      var todosOps=queueOps(envio.flat,r.flat,newRev);
      FB.writePlan={next:envio.flat,ops:todosOps};FB.pendingWrites=todosOps.length;
      FB.retidos=envio.retidos;
      if(!todosOps.length){
        merged.rev=r.meta.rev||0;
        return {state:merged,flat:next,rev:merged.rev,written:false};
      }
      cloudBadge('saving','· '+todosOps.length+(todosOps.length===1?' alteração':' alterações'));
      try{
        var V=window.VersoesCore;
        var fatias=(V&&typeof V.lotes==='function'&&todosOps._pares)?V.lotes(todosOps._pares,450,7500000):[todosOps];
        var curMeta=r.meta,confirmado=false,lastWriteId='';
        for(var fi=0;fi<fatias.length;fi++){
          var ops=fatias[fi],fatiaRev=(Number(curMeta.rev)||0)+1;
          var writeId=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
          ops.forEach(function(o){
            if(o&&o.type==='set'&&o.data&&o.data.rev!=null&&o.data.colecao&&o.data.acao){
              o.data.rev=fatiaRev;
              /* O id do registro leva a revisão da fatia: é o que a regra procura. */
              if(o.historico&&V&&typeof V.idRegistro==='function')
                o.ref=collectionRef('historico').doc(V.idRegistro(fatiaRev,o.data.colecao,o.data.docId));
            }
          });
          /* Dados, histórico e revisão são uma única gravação por lote. Se outro aparelho
             avançou a raiz, relê e refaz o merge antes de tentar novamente. */
          await FB.db.runTransaction(async function(tx){
            var root=await tx.get(FB.db.doc(ROOT)),meta=root.exists?root.data():{};
            conferirSessao(sessao);
            if(fi===0&&!confirmado){if(remoteToken(meta)!==remoteToken(curMeta))throw syncConflict();}
            else if(confirmado){if(remoteToken(meta)!==remoteToken(curMeta))throw syncConflict();}
            else{if(Number(meta.rev||0)!==Number(curMeta.rev||0)||(meta.writeId||'')!==(curMeta.writeId||''))throw syncConflict();}
            ops.forEach(function(o){naBatch(tx,o);});
            tx.set(FB.db.doc(ROOT),{
              rev:fatiaRev,writeId:writeId,syncProtocol:3,
              updatedAt:window.firebase.firestore.FieldValue.serverTimestamp(),
              updatedBy:FB.user.email||'',
              updatedByName:(typeof window._currentUserName==='function'?window._currentUserName():(FB.user.displayName||'')),
              /* Qual versão do app gravou. Um aparelho com versão mais antiga
                 que esta não regrava por cima sozinho (ver _ecoRecusado). */
              appVersion:_minhaVersao(),
              schema:2
            },{merge:true});
          });
          conferirSessao(sessao);
          newRev=fatiaRev;lastWriteId=writeId;
          curMeta={rev:fatiaRev,writeId:writeId,syncProtocol:3,schema:2};confirmado=false;
          FB.myWrites=FB.myWrites||{};FB.myWrites[writeId]=1;
          if(fi+1<fatias.length){
            try{
              var confF=await _comPrazo(FB.db.doc(ROOT).get({source:'server'}),12000),cmF=confF.exists?confF.data():{};
              if(cmF.rev===fatiaRev&&cmF.writeId===writeId){curMeta=cmF;confirmado=true;}
            }catch(_e){}
          }
        }
        merged.rev=newRev;
        /* Fotos antigas são só leitura e ficam no cache de leitura até a
           próxima revisão. Não comparar essas fatias com o estado gravável. */
        FB.remoteFlat=Object.assign({},envio.flat,{media:r.flat.media||{}});
        FB.lastRev=newRev;FB.lastSeenWrite=lastWriteId;FB.remoteToken=null;
        salvarCacheRemoto();
        try{
          var confirmed=await _comPrazo(FB.db.doc(ROOT).get({source:'server'}),12000),cm=confirmed.exists?confirmed.data():{};
          if(sessao!==FB.sessao)return;
          if(cm.rev===newRev&&cm.writeId===lastWriteId)FB.remoteToken=remoteToken(cm);
          else FB.lerDepois=true;
        }catch(_e){if(sessao===FB.sessao)FB.lerDepois=true;}
        return {state:merged,flat:next,rev:newRev,written:true};
      }catch(e){
        if(e.code==='agracta/conflict')continue;
        /* Uma gravação concorrente pode fazer a regra de revisão recusar antes
           do retry do SDK. Só repetir se o servidor comprovar revisão diferente;
           uma recusa com a mesma revisão continua sendo recusa de permissão. */
        if(e.code==='permission-denied'){
          try{
            var latest=await _comPrazo(FB.db.doc(ROOT).get({source:'server'}),12000);
            if(remoteToken(latest.exists?latest.data():{})!==remoteToken(r.meta))continue;
          }catch(_readError){}
        }
        throw e;
      }
    }
    throw syncConflict();
  }
  /* ===== ECO: DOIS APARELHOS REGRAVANDO UM AO OUTRO ==========================
     Rodada no navegador da 4.7.8 (14/12): o histórico da nuvem mostrou 49
     gravações em 12 minutos alternando os mesmos resumos ("7 avaliações · 1
     configuração", "3 avaliações · 9 estudos · 5 quadras"), sem ninguém
     editando. Abas abertas em versões diferentes do app (publicavam-se várias
     por hora) normalizavam o mesmo dado de jeitos diferentes: cada leitura
     achava a nuvem "diferente" do que a mescla local produzia e regravava, o
     outro lado lia e regravava de volta. Cada volta gasta cota de gravação e
     empurra as edições reais para fora da lista do histórico.

     Eco é a gravação que nasce SÓ da leitura: este aparelho não tinha edição
     pendente, leu a nuvem, e a mescla saiu diferente dela. Duas regras:
     1. Quem gravou por último usava versão MAIS NOVA do app que a deste
        aparelho: este não regrava por cima. Avisa para atualizar.
     2. Qualquer versão: mais de ECO_MAX ecos em ECO_JANELA_MS é um laço. Os
        ecos param e o selo diz por quê. Uma edição de verdade sobe normalmente
        (cloudSaveSoon zera a pausa). */
  var ECO_MAX=3,ECO_JANELA_MS=3*60*1000;
  function _minhaVersao(){
    var v=parseInt(window.AgractaRuntime&&window.AgractaRuntime.version,10);
    return isFinite(v)?v:0;
  }
  function _ecoRecusado(meta){
    meta=meta||{};
    var deles=parseInt(meta.appVersion,10),minha=_minhaVersao();
    if(isFinite(deles)&&minha&&deles>minha){
      FB.versaoNovaNaNuvem=deles;
      _avisoSync('=⚠ Outro aparelho usa uma versão mais nova do Agracta · atualize este para continuar salvando · toque');
      /* Uma vez por sessão: oferece a versão nova (o painel do pwa-update.js). */
      if(!FB.atualizacaoPedida&&typeof window.agractaSolicitarAtualizacao==='function'){
        FB.atualizacaoPedida=true;try{window.agractaSolicitarAtualizacao();}catch(_e){}
      }
      return true;
    }
    var agora=Date.now();
    if(FB.ecoPausado)return true;
    FB.ecos=(FB.ecos||[]).filter(function(t){return agora-t<ECO_JANELA_MS;});
    if(FB.ecos.length>=ECO_MAX){
      FB.ecoPausado=agora;
      console.warn('[Agracta Firebase] laço de regravação interrompido: '+FB.ecos.length+' ecos em '+Math.round(ECO_JANELA_MS/60000)+' min');
      _avisoSync('=⚠ Este aparelho e outro estavam regravando os mesmos dados sem parar · parei · atualize o app nas outras abas e aparelhos · toque');
      return true;
    }
    FB.ecos.push(agora);
    return false;
  }

  /* ===== "ESTUDO SALVO!" E NADA NA NUVEM ======================================
     Na mesma rodada, uma descrição salva às 17:24 nunca apareceu no histórico
     e nenhum selo avisou: "salvando" e "salvo" são invisíveis de propósito, e
     uma leitura começando escondia um aviso de erro que ainda valia.
     Agora (1) o aviso de envio que não subiu fica até um envio dar certo
     (_avisoSync / window._agSyncAviso, respeitado pelo cloudBadge), e (2) uma
     edição que não sobe em PENDENTE_AVISO_MS vira aviso visível, qualquer que
     seja o motivo, e tenta de novo. */
  var PENDENTE_AVISO_MS=60000;
  function _avisoSync(txt){
    window._agSyncAviso=txt;
    try{cloudBadge('error',txt);}catch(_e){}
  }
  function _limpaAvisoSync(){
    if(!window._agSyncAviso)return;
    window._agSyncAviso='';
    try{cloudBadge('saved');}catch(_e){}
  }
  function _horaCurta(t){
    try{var d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}catch(_e){return '';}
  }
  /* AVALIAÇÃO ABERTA POR MUITO TEMPO (601). As notas só subiam ao fechar ou
     salvar: uma leitura de 1 h não aparecia em nenhum outro aparelho nesse
     tempo. Com a grade aberta e notas por subir, sobe a cada 3 min. */
  var ABERTA_SOBE_MS=3*60*1000;
  function _subirAberta(){
    if(!window._unsavedChanges||!window._avEditing||!FB.user||FB.pushing||FB.tentarEm>Date.now()||
       (typeof navigator!=='undefined'&&navigator.onLine===false)){FB.abertaDesde=0;return;}
    if(!FB.abertaDesde){FB.abertaDesde=Date.now();return;}
    if(Date.now()-FB.abertaDesde<ABERTA_SOBE_MS)return;
    FB.abertaDesde=0;
    if(typeof window.cloudSave==='function')window.cloudSave();
  }
  function _conferePendente(){
    _subirAberta();
    if(!window._unsavedChanges){FB.pendenteDesde=0;return;}
    if(!FB.user||!FB.pendenteDesde)return;
    if(Date.now()-FB.pendenteDesde<PENDENTE_AVISO_MS)return;
    if(FB.ecoPausado||FB.versaoNovaNaNuvem)return;
    /* Com a próxima tentativa marcada, vale o motivo da última recusa. */
    if(!FB.espera&&!(FB.tentarEm>Date.now()&&window._agSyncAviso))_avisoSync('=⚠ Alterações de '+_horaCurta(FB.pendenteDesde)+' ainda não subiram · salvas neste aparelho · toque para tentar de novo');
    if(!FB.pushing&&!(FB.tentarEm>Date.now())&&typeof window.cloudSave==='function')window.cloudSave();
  }
  window.agractaConferePendente=_conferePendente;
  window.agractaSyncAvisoToque=function(){
    if(FB.versaoNovaNaNuvem){
      if(typeof window.agractaSolicitarAtualizacao==='function')window.agractaSolicitarAtualizacao();
      return;
    }
    if(FB.ecoPausado){
      try{alert('Este aparelho e outro estavam gravando os mesmos dados um por cima do outro, sem ninguém editar. Isso costuma acontecer quando há abas ou aparelhos com versões diferentes do Agracta abertos ao mesmo tempo.\n\nAtualize o app nas outras abas e aparelhos. O que você editar aqui continua subindo normalmente.');}catch(_e){}
      FB.ecoPausado=0;FB.ecos=[];_limpaAvisoSync();
      return;
    }
    _zerarEspera();
    if(typeof window.cloudSave==='function')window.cloudSave();
  };
  var REGRAVA_MAX=4;
  /* LAÇO SÓ NA CONFIGURAÇÃO. Em 19/12 (5.4.6) um aparelho regravou
     config/main ~30 vezes por minuto, sempre só ela, sem ninguém editar.
     Configuração (usuários, perfis, lápides) não muda 8 vezes por minuto nos
     mesmos campos por edição de gente. Se as últimas gravações mexeram SÓ na
     configuração e sempre nos mesmos campos, segura a configuração por 5 min,
     avisa e registra em Versão e diagnóstico quais campos eram. */
  var LACO_CFG_N=8,LACO_CFG_JANELA=60000,LACO_CFG_PAUSA=5*60000;
  function _camposConfig(a,b){
    var x=(a&&a.main)||{},y=(b&&b.main)||{},ks={},out=[];
    Object.keys(x).forEach(function(k){ks[k]=1;});Object.keys(y).forEach(function(k){ks[k]=1;});
    Object.keys(ks).sort().forEach(function(k){
      var vx=x[k]===undefined?null:x[k],vy=y[k]===undefined?null:y[k];
      if(stable(vx)===stable(vy))return;
      if(k==='data'&&vx&&vy&&typeof vx==='object'&&typeof vy==='object'){
        var ss={};Object.keys(vx).forEach(function(j){ss[j]=1;});Object.keys(vy).forEach(function(j){ss[j]=1;});
        Object.keys(ss).sort().forEach(function(j){
          if(stable(vx[j]===undefined?null:vx[j])!==stable(vy[j]===undefined?null:vy[j]))out.push('data.'+j);
        });
      }else out.push(k);
    });
    return out;
  }
  function _configEmLaco(next,prev){
    var agora=Date.now();
    var outro=COLLECTIONS_GRAVACAO.some(function(c){
      return c!=='config'&&stable(next[c]||{})!==stable(prev[c]||{});
    });
    var campos=_camposConfig(next.config,prev.config);
    if(outro||!campos.length)return null;
    var sig=campos.join(',');
    if(FB.lacoCfg&&FB.lacoCfg.bloqueio===sig&&agora<FB.lacoCfg.ate)return sig;
    var L=FB.lacoCfg;
    if(!L||L.sig!==sig||agora-L.desde>LACO_CFG_JANELA)L=FB.lacoCfg={sig:sig,n:0,desde:agora};
    L.n++;
    if(L.n<LACO_CFG_N)return null;
    L.bloqueio=sig;L.ate=agora+LACO_CFG_PAUSA;
    console.warn('[Agracta Firebase] configuração regravada em sequência, campos:',sig);
    try{if(window.AgractaRuntime&&typeof window.AgractaRuntime.report==='function')
      window.AgractaRuntime.report('sincronização','Configuração regravada '+L.n+' vezes em 1 min sem outra mudança. Campos: '+sig,'firebase-sync');}catch(_e){}
    _avisoSync('=⚠ Este aparelho estava regravando a configuração sem parar · parei · atualize o app · toque');
    return sig;
  }
  /* Onde dois retratos graváveis diferem: "colecao/doc" e, na configuração,
     os campos de primeiro nível. Só para o diagnóstico. */
  function _resumoValor(v){
    if(v===undefined)return 'ausente';
    if(v===null)return 'null';
    if(typeof v==='number'&&!isFinite(v))return String(v);
    if(Array.isArray(v))return 'lista['+v.length+']';
    if(typeof v==='object')return 'objeto{'+Object.keys(v).length+'}';
    var t=JSON.stringify(v);return typeof v+' '+(t.length>24?t.slice(0,24)+'…':t);
  }
  function _caminhoDiferente(x,y,pref,nivel){
    if(stable(x===undefined?null:x)===stable(y===undefined?null:y))return '';
    var obj=function(v){return v&&typeof v==='object';};
    /* Um lado vazio e o outro não: o objeto inteiro sumiu (ou surgiu). Diz
       isso, em vez do primeiro campo em ordem alfabética. */
    if(obj(x)&&obj(y)&&(Object.keys(x).length===0)!==(Object.keys(y).length===0))
      return (pref||'(documento)')+': '+_resumoValor(x)+' → '+_resumoValor(y);
    if(nivel<8&&obj(x)&&obj(y)&&Array.isArray(x)===Array.isArray(y)){
      var ks={};Object.keys(x).forEach(function(k){ks[k]=1;});Object.keys(y).forEach(function(k){ks[k]=1;});
      var lista=Object.keys(ks).sort();
      for(var i=0;i<lista.length;i++){
        var k=lista[i],cam=pref?pref+'.'+k:k,temX=Object.prototype.hasOwnProperty.call(x,k),temY=Object.prototype.hasOwnProperty.call(y,k);
        /* null de um lado e campo ausente do outro: o stable() acima os iguala
           na folha, mas o documento muda. Diz o campo. */
        if(temX!==temY)return cam+': '+(temX?_resumoValor(x[k]):'ausente')+' → '+(temY?_resumoValor(y[k]):'ausente');
        var r=_caminhoDiferente(x[k],y[k],cam,nivel+1);
        if(r)return r;
      }
    }
    return (pref||'(documento)')+': '+_resumoValor(x)+' → '+_resumoValor(y);
  }
  function _diferencasGravaveis(a,b){
    var out=[];
    COLLECTIONS_GRAVACAO.forEach(function(c){
      var x=a[c]||{},y=b[c]||{},ids={};
      Object.keys(x).forEach(function(k){ids[k]=1;});Object.keys(y).forEach(function(k){ids[k]=1;});
      Object.keys(ids).forEach(function(id){
        if(stable(x[id]===undefined?null:x[id])===stable(y[id]===undefined?null:y[id]))return;
        var campos=[];
        if(c==='config'&&x[id]&&y[id]&&typeof x[id]==='object'&&typeof y[id]==='object'){
          var ks={};Object.keys(x[id]).forEach(function(k){ks[k]=1;});Object.keys(y[id]).forEach(function(k){ks[k]=1;});
          /* Na configuração, cada campo de primeiro nível que difere vai com o
             caminho até a folha (20/12, 5.6.6: só dizia "data"). */
          Object.keys(ks).sort().forEach(function(k){
            var temX=Object.prototype.hasOwnProperty.call(x[id],k),temY=Object.prototype.hasOwnProperty.call(y[id],k);
            if(temX!==temY){campos.push(k+': '+(temX?_resumoValor(x[id][k]):'ausente')+' → '+(temY?_resumoValor(y[id][k]):'ausente'));return;}
            var cam=_caminhoDiferente(x[id][k],y[id][k],k,1);
            if(cam)campos.push(cam);
          });
        }else{
          /* Fora da configuração, o documento sozinho não diz o que deixou de
             convergir. Vai o primeiro campo diferente, com o tipo e o começo de
             cada lado, para o registro de Versão e diagnóstico. */
          var cam=_caminhoDiferente(x[id],y[id],'',0);
          if(cam)campos.push(cam);
        }
        out.push(c+'/'+id+(campos.length?' ('+campos.slice(0,6).join(', ')+')':''));
      });
    });
    return out.slice(0,8);
  }
  function commitState(st){
    if(window._agAbaInativa)return Promise.resolve(false);
    /* Quem entrou recusou enviar o que era de outra pessoa: nada sobe até a leitura
       que troca o aparelho pelo que está na nuvem (rede ruim adiava a leitura, e o
       envio saía em nome de quem recusou). */
    if(FB.descartarAlheio){try{if(typeof cloudPull==='function')setTimeout(function(){cloudPull();},0);}catch(_e){}return Promise.resolve(false);}
    if(!firebaseInit()||!FB.user){
      cloudBadge('offline','=↻ salvando neste aparelho…');
      return checkpointPut(st,true).then(function(){cloudBadge('offline','=⌁ sessão local · sem sincronização');return false;},function(e){
        cloudBadge('error','— falha ao salvar neste aparelho');throw e;
      });
    }
    if(FB.pushing){FB.queuedState=st;return FB.pushPromise||Promise.resolve(false);}
    var sessao=FB.sessao;
    FB.pushing=true;window._cloudSavingActive=true;
    FB.writePlan=null;
    /* Os prazos avisam sem liberar um segundo envio. A leitura de colegas
       continua disponível durante uma conexão lenta. */
    var watchdog=setTimeout(function(){
      if(sessao===FB.sessao && FB.pushing){
        window._cloudSavingActive=false;
        if(!FB.espera)FB.espera={desde:Date.now()};
        window._syncParado=true;_pintaEspera();
      }
    },15000);
    var parado=setTimeout(function(){
      if(sessao===FB.sessao && FB.pushing){window._cloudSavingActive=false;setUnsavedChanges(true);_entraEmEspera();}
    },90000);
    function settled(){
      clearTimeout(watchdog);clearTimeout(parado);
      if(sessao!==FB.sessao)return;
      _saiDaEspera();
      FB.pushing=false;window._cloudSavingActive=false;FB.pushPromise=null;
    }
    FB.pushPromise=writeReconciled(st).then(function(result){
      settled();
      if(sessao!==FB.sessao)return false;
      /* Inclui a leitura estacionada durante uma edição e tudo o que foi
         digitado enquanto a transação aguardava. Mantém também fotos locais. */
      var latest=stateForCommit()||FB.queuedState||st;FB.queuedState=null;
      var current=typeof cloudMerge==='function'?cloudMerge(latest,result.state):result.state;
      current.rev=Math.max(result.rev,latest.rev||0);
      var proximo=_ordemEstavel(splitState(current),result.flat);
      var changed=!sameWritable(proximo,result.flat);
      /* FREIO DA REGRAVAÇÃO EM SEQUÊNCIA. Depois de gravar, se a mescla com o
         que está na memória ainda sai diferente do que acabou de subir, grava
         de novo. Isso costuma convergir em uma ou duas voltas; se algum campo
         nunca converge, o aparelho regravava a configuração dezenas de vezes
         por minuto (19/12, 5.4.6) sem ninguém editar, gastando a cota diária
         do banco. Passou de REGRAVA_MAX voltas seguidas sem edição: para, diz
         no selo e registra em Versão e diagnóstico QUAL documento e campo não
         convergem. Uma edição de verdade (cloudSaveSoon) libera de novo. */
      if(changed){
        FB.regravacoes=(FB.regravacoes||0)+1;
        if(FB.regravacoes>REGRAVA_MAX){
          var dif=_diferencasGravaveis(proximo,result.flat);
          FB.regravacoes=0;FB.ecoPausado=Date.now();
          console.warn('[Agracta Firebase] regravação em sequência interrompida:',dif.join(', '));
          try{if(window.AgractaRuntime&&typeof window.AgractaRuntime.report==='function')
            window.AgractaRuntime.report('sincronização','Regravação em sequência interrompida. Não converge: '+(dif.join(', ')||'?'),'firebase-sync');}catch(_e){}
          changed=false;
          setUnsavedChanges(false);cloudApply(current);
          window._cloudRev=current.rev;FB.pendingWrites=0;FB.writePlan=null;
          setUnsavedChanges(true);
          _avisoSync('=⚠ Este aparelho estava regravando a configuração sem parar · parei · atualize o app · toque');
          checkpointPut(current).catch(checkpointFalhou);
          clearTimeout(FB.timer);FB.timer=null;
          return true;
        }
      }else FB.regravacoes=0;
      setUnsavedChanges(false);cloudApply(current);
      window._cloudRev=current.rev;FB.pendingWrites=0;FB.writePlan=null;
      _zerarEspera();
      setUnsavedChanges(changed);
      if(!changed){FB.pendenteDesde=0;if(!FB.versaoNovaNaNuvem&&!FB.ecoPausado)_limpaAvisoSync();}
      cloudBadge(changed?'saving':'saved');
      if(FB.retidos&&FB.retidos.length){
        /* O documento grande ficou só neste aparelho: ele continua PENDENTE.
           Antes o app marcava "tudo salvo" (a comparação via o documento no
           estado completo), e o aviso sumia na próxima sincronização; sair da
           conta ou limpar o aparelho perdia o estudo. */
        var _r=FB.retidos[0];
        setUnsavedChanges(true);
        _avisoSync('=⚠ não subiu: '+_r.nome+(_r.indices?' tem campos demais para o banco':' passou de 1 MB ('+_r.kb+' KB)')+(FB.retidos.length>1?' e mais '+(FB.retidos.length-1):'')+' · o resto subiu · salvo neste aparelho');
      }
      checkpointPut(current).catch(checkpointFalhou);
      if(result.written){
        try{window.dispatchEvent(new CustomEvent('agracta:sincronizado',{detail:{state:result.state,rev:result.rev}}));}catch(_e){}
      }
      clearTimeout(FB.timer);FB.timer=null;
      if(changed)return commitState(current);
      if(FB.lerDepois){
        FB.lerDepois=false;
        FB.timer=setTimeout(function(){window.cloudResync();},250);
      }
      return true;
    }).catch(function(e){
      settled();
      if(sessao!==FB.sessao)return false;
      setUnsavedChanges(true);
      console.error('[Agracta Firebase] gravação:',e);
      var cod=(e&&(e.code||e.name))||'erro',plan=FB.writePlan||{ops:[],next:null};
      var grandeDemais=cod==='invalid-argument'?_documentoGrandeDemais(plan.next):null;
      if(!FB.semParcial&&!grandeDemais&&plan.ops.some(function(o){return o.type==='update';})&&
         (cod==='not-found'||cod==='invalid-argument'||cod==='failed-precondition')){
        FB.semParcial={em:Date.now(),codigo:cod};
        return commitState(stateForCommit()||st);
      }
      if(cod==='invalid-argument'&&!grandeDemais&&!FB.semIndice&&/index/i.test(String((e&&e.message)||''))){
        FB.semIndice=true;
        return commitState(stateForCommit()||st);
      }
      /* Uma recusa não autoriza reenviar sem histórico. O dado fica pendente. */
      if(grandeDemais)
        _avisoSync('=⚠ não subiu: '+grandeDemais.nome+' passou de 1 MB ('+grandeDemais.kb+' KB) · salvo neste aparelho');
      else if(cod==='resource-exhausted')
        _avisoSync('=⚠ O banco atingiu o limite diário de gravações · salvo neste aparelho · sobe sozinho quando o limite renovar');
      /* Sem rede no aparelho (modo avião, campo sem sinal) não é falha: é o caso
         normal do campo. O selo vermelho com código técnico ("não subiu (unavailable)")
         assustava sem dizer nada útil; o dado está salvo e sobe sozinho quando a rede
         volta (evento online + nova tentativa abaixo). Rodada 20/12/2026. */
      else if(typeof navigator!=='undefined'&&navigator.onLine===false)
        cloudBadge('offline','=⌁ Sem conexão · salvo neste aparelho · sobe sozinho quando a rede voltar');
      else _avisoSync('=⚠ não subiu ('+cod+') · salvo neste aparelho · toque para tentar de novo');
      /* Tentar de novo não encolhe o documento: sem nova tentativa automática. */
      if(!grandeDemais)_agendarNovaTentativa();
      throw e;
    });
    FB.pushPromise.catch(function(){});
    return FB.pushPromise;
  }

  /* SÓ O QUE MUDOU SOBE (vendor/versoes-core.js, `campos`). Documento grande
     que já existe no servidor vai por update() dos campos alterados, não por
     set() do documento inteiro: lançar uma nota num estudo de 400 KB mandava
     ~1 MB por salvamento e estourava o prazo de envio no 4G. Vale a partir de
     1 KB (601): o registro do histórico guarda só os campos que mudaram, e ele
     fica para sempre. Com 16 KB, cada nota salva guardava de novo a avaliação
     inteira. Quando muda quase tudo, vai inteiro. Se o servidor recusar o update (documento
     apagado por outro aparelho, caminho inesperado), `FB.semParcial` volta
     ao set() inteiro pelo resto da sessão — nunca deixa de salvar por isso. */
  var PARCIAL_MIN_BYTES=1024;
  function opEscrita(c,id,prevDoc,nextDoc){
    var ref=collectionRef(c).doc(id),V=window.VersoesCore;
    if(!nextDoc)return {op:{type:'delete',ref:ref,bytes:64},campos:null};
    if(prevDoc&&V&&typeof V.campos==='function'&&!FB.semParcial&&V.bytes(nextDoc)>=PARCIAL_MIN_BYTES){
      var cs=V.campos(prevDoc,nextDoc),tam=V.bytes(nextDoc);
      if(cs.length){
        var b=0;cs.forEach(function(x){b+=(x.ausente?32:V.bytes(x.valor))+V.bytes(x.caminho);});
        if(b<tam*0.8)return {op:{type:'update',ref:ref,campos:cs,bytes:b+64},campos:cs};
      }
    }
    return {op:{type:'set',ref:ref,data:nextDoc},campos:null};
  }
  function naBatch(batch,o){
    if(o.type==='delete')return batch.delete(o.ref);
    if(o.type==='update'){
      var fs=window.firebase.firestore,args=[o.ref];
      o.campos.forEach(function(x){
        args.push(new (Function.prototype.bind.apply(fs.FieldPath,[null].concat(x.caminho)))());
        args.push(x.ausente?fs.FieldValue.delete():x.valor);
      });
      return batch.update.apply(batch,args);
    }
    return batch.set(o.ref,o.data);
  }
  var LIMITE_DOC_BYTES=1000000;
  /* ÍNDICES DEMAIS (601). O Firestore cria dois índices para cada campo de
     cada mapa e recusa documento com mais de 40.000, bem antes de 1 MB: um
     estudo com umas 40 correções grandes na trilha já passa. A recusa derruba a
     transação inteira, e nada mais do aparelho subia. Como no documento grande,
     ele fica de fora e o resto sobe. Só vale depois de o servidor recusar por
     isso (FB.semIndice): com o índice desses campos desligado no banco
     (firestore.indexes.json), o limite deixa de existir. */
  var LIMITE_INDICES=39000;
  function _entradasIndice(v){
    var n=0;
    (function anda(o){Object.keys(o).forEach(function(k){n+=2;if(o[k]&&typeof o[k]==='object'&&!Array.isArray(o[k]))anda(o[k]);});})(v||{});
    return n;
  }
  function _semGrandes(next,remoto){
    var V=window.VersoesCore,retidos=[],flat=next;
    if(!V||typeof V.bytes!=='function')return {flat:next,retidos:retidos};
    Object.keys(next).forEach(function(c){
      Object.keys(next[c]||{}).forEach(function(id){
        var doc=next[c][id],b=V.bytes(doc),indices=!!FB.semIndice&&b<=LIMITE_DOC_BYTES&&_entradasIndice(doc)>LIMITE_INDICES;
        if(b<=LIMITE_DOC_BYTES&&!indices)return;
        if(flat===next){flat=Object.assign({},next);}
        if(flat[c]===next[c])flat[c]=Object.assign({},next[c]);
        var antigo=remoto&&remoto[c]&&remoto[c][id];
        if(antigo)flat[c][id]=antigo;else delete flat[c][id];
        var d=doc||{},cod=(d.data&&d.data.codigo)||d.id||d.key||id;
        retidos.push({colecao:c,id:id,kb:Math.round(b/1024),indices:indices,
          nome:(c==='estudos'?'o estudo ':c==='avaliacoes'?'a avaliação ':c+' ')+String(cod).slice(0,40)});
      });
    });
    return {flat:flat,retidos:retidos};
  }
  function _documentoGrandeDemais(flat){
    var V=window.VersoesCore,pior=null;
    if(!V||!flat)return null;
    Object.keys(flat).forEach(function(c){
      Object.keys(flat[c]||{}).forEach(function(id){
        var b=V.bytes(flat[c][id]);
        if(b>1000000&&(!pior||b>pior.b)){
          var d=flat[c][id]||{},cod=(d.data&&d.data.codigo)||d.id||d.key||id;
          pior={b:b,colecao:c,id:id,kb:Math.round(b/1024),
            nome:(c==='estudos'?'o estudo ':c==='avaliacoes'?'a avaliação ':c+' ')+String(cod).slice(0,40)};
        }
      });
    });
    return pior;
  }
  /* Envio que falhou tenta de novo sozinho enquanto houver edição pendente.
     COM ESPERA CRESCENTE (601): 1, 2, 5, 10 e 15 min. Com 60 s fixos, mais a
     conferência de 20 em 20 s, um aparelho com envio recusado gastava 1.185
     leituras por hora sem subir nada: num dia de tela aberta, mais da metade da
     cota da equipe. Edição nova, volta da rede, volta ao app e toque no selo
     tentam na hora e zeram a espera. */
  var TENTATIVAS_MS=[60000,120000,300000,600000,900000];
  function _agendarNovaTentativa(){
    if(FB.retryTimer)return;
    var i=Math.min(FB.falhas||0,TENTATIVAS_MS.length-1),ms=TENTATIVAS_MS[i];
    FB.falhas=(FB.falhas||0)+1;FB.tentarEm=Date.now()+ms;
    var sessao=FB.sessao;
    FB.retryTimer=setTimeout(function(){
      FB.retryTimer=null;FB.tentarEm=0;
      if(sessao!==FB.sessao||!FB.user)return;
      if(window._unsavedChanges&&typeof window.cloudSave==='function')window.cloudSave();
    },ms);
  }
  function _zerarEspera(){
    clearTimeout(FB.retryTimer);FB.retryTimer=null;FB.falhas=0;FB.tentarEm=0;
  }

  /* ===== RECEBER TAMBÉM TENTA DE NOVO (601) ===================================
     O aviso de gravação nova chega uma vez. Se a leitura que ele pedia
     falhasse, ou se o servidor encerrasse o ouvinte (cota, janela de horário,
     login), o aparelho parado na tela não recebia mais nada até alguém sair e
     voltar ao app — e o selo não dizia. Agora a leitura que falhou volta
     sozinha, com espera crescente, e o ouvinte encerrado é ligado de novo. */
  var RELER_MS=[5000,15000,60000,180000,300000];
  function _telaOculta(){return typeof document!=='undefined'&&document.visibilityState==='hidden';}
  /* A nuvem mostrou ao ouvinte uma revisão que este aparelho ainda não leu? */
  function _faltaLer(){
    var d=FB.vistoNaNuvem;if(!d)return false;
    var rev=Number(d.rev)||0,minha=Number(FB.lastRev)||0;
    return rev>minha||(rev===minha&&!!d.writeId&&d.writeId!==FB.lastSeenWrite&&!(FB.myWrites&&FB.myWrites[d.writeId]));
  }
  function _agendarLeitura(falhou){
    if(FB.releTimer||!FB.user||(!falhou&&!_faltaLer()))return;
    var sessao=FB.sessao,i=Math.min(FB.releituras||0,RELER_MS.length-1);
    FB.releituras=(FB.releituras||0)+1;
    FB.releTimer=setTimeout(function(){
      FB.releTimer=null;
      /* Fora da tela não lê: a volta ao app confere (visibilitychange). */
      if(sessao!==FB.sessao||!FB.user||_telaOculta())return;
      if(FB.pushing){FB.lerDepois=true;return;}
      window.cloudPull();
    },falhou?RELER_MS[i]:1000);
  }
  var REASSINA_MS=[30000,60000,120000,300000,600000];
  function _reassinarDepois(){
    if(FB.reassinaTimer||!FB.user)return;
    var sessao=FB.sessao,i=Math.min(FB.reassinaturas||0,REASSINA_MS.length-1);
    FB.reassinaturas=(FB.reassinaturas||0)+1;
    FB.reassinaTimer=setTimeout(function(){
      FB.reassinaTimer=null;
      if(sessao!==FB.sessao||!FB.user||FB.unsub||_telaOculta())return;
      window.cloudSubscribe();
    },REASSINA_MS[i]);
  }
  /* A leitura de conferência não pode travar a gravação: sem resposta em 12 s
     conta como sem conexão (a edição fica no aparelho e tenta de novo). */
  function _comPrazo(p,ms){
    return new Promise(function(ok,falha){
      var t=setTimeout(function(){var e=new Error('sem resposta do servidor');e.code='deadline-exceeded';falha(e);},ms);
      p.then(function(v){clearTimeout(t);ok(v);},function(e){clearTimeout(t);falha(e);});
    });
  }

  /* ===== ENVIO PARADO: DIZER POR QUE, E RECEBER MESMO ASSIM ====================
     O motivo vem de duas fontes: a queixa que o SDK escreve no console
     (_escutarQueixasDoSdk guarda a hora da ultima de cada tipo) e a leitura
     direta da raiz pela REST, que devolve o erro por inteiro. */
  var QUEIXA_VALE_MS=10*60*1000, ESPERA_CONFERE_MS=60000;
  function _queixaRecente(tipo){
    var t=(FB.queixas||{})[tipo]||0;
    return t>0&&(Date.now()-t)<QUEIXA_VALE_MS;
  }
  /* 'cota' | 'rede' | 'travado' (o servidor responde e o envio deste aparelho
     nao anda) | '' (ainda nao se sabe) */
  function _motivo(){
    if(_queixaRecente('cota')||FB.leituraRest==='resource-exhausted')return 'cota';
    if(typeof navigator!=='undefined'&&navigator.onLine===false)return 'rede';
    if(FB.leituraRest==='rede')return 'rede';
    if(FB.leituraRest==='ok')return 'travado';
    if(_queixaRecente('rede'))return 'rede';
    return '';
  }
  /* O MOTIVO VEM PRIMEIRO. No celular o selo tinha uma linha de 52% da tela com
     reticências, e o motivo, no fim da frase, sumia: "88 alterações aguardando o
     s..." (29/09, já com a versão nova). */
  function _pintaEspera(){
    if(!FB.espera)return;
    var n=FB.pendingWrites||0,m=_motivo(),g=n+' alterações guardadas neste aparelho';
    if(m==='cota')cloudBadge('error','=⚠ Servidor sem cota (Firebase) · '+g+' · toque');
    else if(m==='rede')cloudBadge('offline','=⌁ Sem conexão com o servidor · '+g);
    else if(m==='travado')cloudBadge('error','=⚠ Servidor não confirma o envio · '+g+' · toque');
    else cloudBadge('offline','='+n+' alterações aguardando o servidor · toque');
  }
  /* O que o servidor disse, por extenso, para quem precisa ver (ou mandar print). */
  function _detalheTecnico(){
    var q=FB.ultimaQueixa?String(FB.ultimaQueixa).replace(/^Firestore \([^)]*\):\s*/,'').slice(0,220):'nenhuma queixa do servidor registrada';
    return '\n\nDetalhe técnico: '+q+(FB.leituraRest?(' · leitura direta: '+FB.leituraRest):'');
  }
  function _entraEmEspera(){
    if(!FB.espera)FB.espera={desde:Date.now()};
    window._syncParado=true;
    _pintaEspera();
    _conferirColegaEmEspera();
  }
  function _saiDaEspera(){
    if(FB.esperaTimer){clearTimeout(FB.esperaTimer);FB.esperaTimer=null;}
    FB.espera=null;FB.leituraRest='';window._syncParado=false;
  }
  /* A raiz como ESTA NO SERVIDOR. Com uma gravacao nossa pendente, toda leitura
     pelo SDK devolve a raiz com o NOSSO rev/writeId por cima (compensacao de
     latencia), e o ouvinte da raiz ignora tudo enquanto `hasPendingWrites`: a
     gravacao do colega fica invisivel. A conferencia antes de gravar via o
     proprio rev pendente como "revisao nova" e relia o banco INTEIRO a cada
     tentativa. Pela REST sai o servidor puro, em 1 leitura — e o erro vem por
     inteiro: RESOURCE_EXHAUSTED e cota. */
  function _raizNoServidor(){
    var u=(FB.auth&&FB.auth.currentUser)||FB.user;
    if(!u||typeof u.getIdToken!=='function'||typeof fetch!=='function'||!CFG.projectId){
      var sem=new Error('sem leitura direta');sem.code='indisponivel';return Promise.reject(sem);
    }
    return u.getIdToken().then(function(tk){
      return fetch('https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(CFG.projectId)+
        '/databases/(default)/documents/'+ROOT,{headers:{Authorization:'Bearer '+tk},cache:'no-store'});
    }).then(function(r){
      return r.json().catch(function(){return {};}).then(function(j){
        var er=(j&&j.error)||{};
        if(!r.ok){
          var e=new Error(er.message||('HTTP '+r.status));
          e.code=String(er.status||'').toLowerCase().replace(/_/g,'-')||('http-'+r.status);throw e;
        }
        var f=(j&&j.fields)||{};
        function val(x){return !x?null:(x.stringValue!=null?x.stringValue:(x.integerValue!=null?x.integerValue:(x.doubleValue!=null?x.doubleValue:null)));}
        return {rev:Number(val(f.rev))||0,writeId:String(val(f.writeId)||'')};
      });
    });
  }
  /* A cada minuto com o envio parado (e a tela a vista): 1 leitura da raiz.
     Gravacao alheia nova -> le e mescla, como sempre; o que a mescla tiver para
     subir espera o lote parado em `queuedState`. Sem gravacao alheia, nada e
     relido. */
  function _conferirColegaEmEspera(){
    if(FB.esperaTimer){clearTimeout(FB.esperaTimer);FB.esperaTimer=null;}
    if(!FB.espera||!FB.pushing)return;
    FB.esperaTimer=setTimeout(_conferirColegaEmEspera,ESPERA_CONFERE_MS);
    if(FB.conferindoRest)return;
    if(typeof document!=='undefined'&&document.visibilityState==='hidden')return;
    FB.conferindoRest=true;
    _raizNoServidor().then(function(d){
      FB.conferindoRest=false;FB.leituraRest='ok';
      var wid=d.writeId;
      if(wid&&!(FB.myWrites&&FB.myWrites[wid])&&wid!==FB.lastSeenWrite&&wid!==FB.colegaVisto&&
         FB.espera&&typeof window.cloudPull==='function'){
        FB.colegaVisto=wid;
        return Promise.resolve(window.cloudPull()).then(_pintaEspera,_pintaEspera);
      }
      _pintaEspera();
    },function(e){
      FB.conferindoRest=false;
      var c=String((e&&e.code)||'');
      /* fetch que nem chega ao servidor rejeita com TypeError: e rede */
      FB.leituraRest=c==='resource-exhausted'?c:(((e&&e.name==='TypeError')||/network|unavailable/i.test(c))?'rede':'');
      _pintaEspera();
    });
  }
  /* BACKUP AUTOMATICO DO BANCO (473). O arquivo diario do GitHub Actions
     (tools/backup-banco.cjs) guarda as colecoes do Firestore como estao no
     servidor. Para importar no app, a mesma montagem que a sincronizacao usa
     transforma as colecoes no estado do aparelho: o que volta e exatamente o
     que um aparelho veria ao ler o banco naquela revisao. */
  window.agractaEstadoDoBanco=function(colecoes,meta){return buildState(colecoes||{},meta||{});};
  /* Toque no selo com o envio parado: explica o motivo e, quando o problema e
     deste aparelho (o servidor responde e o envio nao anda), oferece recarregar.
     Nada se perde: o app sobe de novo a partir do cofre, rele a nuvem, mescla e
     reenvia — o lote preso na memoria do SDK some junto com a pagina. */
  window.agractaSyncExplicar=function(){
    var n=FB.pendingWrites||0,m=_motivo();
    if(m==='cota'){
      alert('O servidor recusou a gravação por COTA: o limite diário do plano gratuito acabou. Ele renova entre 4h e 5h (Brasília).\n\n'+
        'Nada se perde: as '+n+' alterações estão guardadas neste aparelho e sobem sozinhas depois. Não limpe os dados do navegador.\n\n'+
        'Para não parar mais, o administrador pode ativar o plano Blaze no Firebase.'+_detalheTecnico());
      return;
    }
    if(m==='rede'){
      alert('Sem conexão com o servidor.\n\nAs '+n+' alterações estão guardadas neste aparelho e sobem sozinhas quando a conexão voltar.'+_detalheTecnico());
      return;
    }
    if(confirm((m==='travado'?'O servidor responde, mas o envio deste aparelho não anda.':'O servidor ainda não confirmou o envio.')+
      '\n\nRecarregar o app refaz a conexão e reenvia as '+n+' alterações. Nada se perde: está tudo guardado neste aparelho.'+_detalheTecnico()+'\n\nRecarregar agora?')){
      try{if(typeof window.save==='function')window.save();}catch(e){}
      checkpointPut(localState(),true).then(function(){location.reload();},function(){location.reload();});
    }
  };

  /* ===== NUNCA GRAVAR POR CIMA DO QUE NAO FOI LIDO ===========================
     commitState grava cada documento que mudou em relacao a ULTIMA LEITURA
     deste aparelho. Se outro aparelho gravou depois dela, este gravava a sua
     copia do estudo por cima — e um estudo finalizado no computador voltava
     aberto porque o celular, com a copia de antes, mexeu em qualquer coisa nele.

     Antes de gravar: uma leitura do documento raiz (1 leitura, nao o banco
     inteiro). Revisao nova na nuvem -> le tudo, MESCLA com o aparelho (uniao) e
     grava a uniao. Sem conexao para conferir -> NAO grava: a edicao fica no
     aparelho e no cofre e sobe quando a conexao voltar. */
  /* O QUE GRAVAR: o estado local MAIS o remoto que chegou durante uma edição e ficou
     PENDENTE (cloudApply adia a aplicação enquanto uma quadra/avaliação está aberta).
     Sem isto, qualquer decisão tomada com localState() puro via o trabalho do colega
     só no pendente, e não no local — e tratava essa AUSÊNCIA como edição deste aparelho.
     O caso concreto: o pull durante a edição gravava o estado mesclado, e logo depois
     a "edição pendente segue sozinha" comparava o local (sem o colega) com o que acabara
     de subir e enviava a diferença — apagando do servidor, em segundos, o que o outro
     técnico tinha acabado de salvar. O merge é o mesmo do pull (união com lápides). */
  function stateForCommit(){
    var st=localState(),p=window._cloudPending;
    if(st&&p&&typeof cloudMerge==='function'){
      try{st=cloudMerge(st,clone(p));}catch(e){console.error('[Agracta Firebase] merge do pendente:',e);}
    }
    return st;
  }
  /* writeId identifica também gravações de clientes legados que repetiam rev.
     A transação atual sempre avança a revisão a partir da raiz do servidor. */
  function gravacaoAlheia(d){
    d=d||{};var rev=d.rev||0,wid=d.writeId||'';
    if(!wid)return rev>(FB.lastRev||0);
    if(FB.myWrites&&FB.myWrites[wid])return rev>(FB.lastRev||0);
    return wid!==FB.lastSeenWrite;
  }

  /* Token de login para o proxy de NDVI, clima e solo — o ndvi-proxy.py confere se
     quem pede é membro ativo. O SDK devolve o token guardado e só renova perto de
     vencer; forcar=true pede um novo (o app faz isso uma vez quando o proxy diz 401). */
  window.agractaTokenLogin=function(forcar){
    var u=(FB.auth&&FB.auth.currentUser)||FB.user;
    if(!u||typeof u.getIdToken!=='function')return Promise.resolve(null);
    return u.getIdToken(!!forcar).catch(function(){return null;});
  };
  window.cloudInit=function(){return firebaseInit();};
  /* uma-aba.js: antes de passar o trabalho para outra aba, o cofre fica em dia. */
  window.agCheckpointAgora=function(){try{return checkpointPut(localState(),true);}catch(e){return Promise.resolve(false);}};
  window.cloudSaveSoon=function(){
    if(window._cloudApplying)return Promise.resolve(false);
    setUnsavedChanges(true);
    if(!FB.pendenteDesde)FB.pendenteDesde=Date.now();
    /* Edição de verdade sobe mesmo com os ecos pausados. */
    FB.ecoPausado=0;FB.ecos=[];FB.regravacoes=0;
    _zerarEspera();
    var localPromise=checkpointPut(localState());
    /* O P2P envia o estado depois que o checkpoint local foi concluído. */
    localPromise.then(function(){try{window.dispatchEvent(new CustomEvent('agracta:local-change'));}catch(_e){}},function(){});
    if(!FB.user){
      cloudBadge('offline','=↻ salvando neste aparelho…');
      localPromise.then(function(){cloudBadge('offline','=⌁ sessão local · sem sincronização');},function(e){
        /* O armazenamento rápido pode ter gravado esta mesma edição: aí ela
           está salva, e só o cofre ficou para trás. */
        if(localEstado()==='ok') cloudBadge('offline','=⌁ sessão local · salvo neste aparelho · o cofre offline não atualizou');
        else cloudBadge('error','— falha ao salvar neste aparelho');
        console.error('[Agracta offline] checkpoint:',e);
      });
      return localPromise;
    }
    clearTimeout(FB.timer);FB.timer=setTimeout(function(){cloudSave();},700);
    return localPromise;
  };
  window.cloudSave=function(){
    clearTimeout(FB.timer);
    if(window._cloudApplying)return Promise.resolve(false);
    /* A geração da restauração viaja no estado, inclusive após reabrir offline. */
    window._cloudReplace=false;
    var st=stateForCommit();if(!st)return Promise.resolve(false);
    return commitState(st);
  };
  window.cloudSyncNow=function(){return cloudSave();};

  /* ===== Canal P2P autenticado: Firestore continua sendo a autoridade =====
     A presença curta é autorizada pelas mesmas regras de workspace. O token
     aleatório fica na presença (só membro ativo lê) e não viaja pelo canal:
     o par prova que o conhece respondendo a um desafio (p2p-sync.js). Sem uma
     presença válida o par não recebe dados. */
  var _p2pSeenSeq={},P2P_TETO=470000,_p2pTam=null,_p2pTamEm=0;
  function _p2pCabe(){
    if(!FB.remoteFlat)return false;
    if(_p2pTam==null||Date.now()-_p2pTamEm>10*60*1000){
      _p2pTamEm=Date.now();
      try{_p2pTam=JSON.stringify(Object.assign({},FB.remoteFlat,{media:{}})).length;}catch(e){_p2pTam=Infinity;}
    }
    return _p2pTam<=P2P_TETO;
  }
  function _p2pPresenceRef(peerId){
    if(!FB.db||!peerId)return null;
    return FB.db.doc(ROOT).collection('p2p_signal').doc(String(peerId));
  }
  function _p2pPresenceData(peerId,token){
    return {peerId:String(peerId),token:String(token),email:String((FB.user&&FB.user.email)||'').toLowerCase(),
      uid:String((FB.user&&FB.user.uid)||''),projectId:String(CFG.projectId||''),
      expiresAt:Date.now()+8*60*1000,updatedAt:window.firebase.firestore.FieldValue.serverTimestamp()};
  }
  window.AgractaBundleEngine={
    /* O pacote P2P tem teto de 500 mil caracteres (p2p-sync.js). Banco maior que
       isso só trocava "há novidade" entre os aparelhos, o que o aviso do próprio
       banco já faz, e gastava leituras e gravações de presença o dia todo (601). */
    canStart:function(){return !!(firebaseInit()&&FB.user&&FB.db&&_p2pCabe());},
    registerPeer:function(peerId,token){
      var ref=_p2pPresenceRef(peerId);
      if(!ref||!FB.user)return Promise.reject(new Error('P2P exige login autorizado'));
      return ref.set(_p2pPresenceData(peerId,token),{merge:true});
    },
    refreshPeer:function(peerId,token){
      var ref=_p2pPresenceRef(peerId);
      if(!ref||!FB.user)return Promise.reject(new Error('P2P sem sessão'));
      return ref.set(_p2pPresenceData(peerId,token),{merge:true});
    },
    removePeer:function(peerId,token){
      var ref=_p2pPresenceRef(peerId);
      if(!ref||!FB.user)return Promise.resolve(false);
      return ref.get({source:'server'}).then(function(s){
        if(s.exists&&(s.data()||{}).token===token)return ref.delete().then(function(){return true;});
        return false;
      }).catch(function(){return false;});
    },
    verifyPeer:function(peerId,token){
      var ref=_p2pPresenceRef(peerId);
      if(!ref||!FB.user)return Promise.resolve(false);
      return ref.get({source:'server'}).then(function(s){
        var v=s.exists?(s.data()||{}):{};
        /* Devolve até quando a presença vale: antes disso o par não é relido. */
        return (s.exists&&v.peerId===String(peerId)&&v.token===String(token)&&
          v.projectId===String(CFG.projectId||'')&&Number(v.expiresAt)>Date.now()&&v.uid&&v.email)?Number(v.expiresAt):false;
      }).catch(function(){return false;});
    },
    /* Token da presença válida do par, lido no banco, para conferir a resposta
       ao desafio (p2p-sync.js). O token não viaja pelo canal: só a prova. */
    peerPresenceToken:function(peerId){
      var ref=_p2pPresenceRef(peerId);
      if(!ref||!FB.user)return Promise.resolve('');
      return ref.get({source:'server'}).then(function(s){
        var v=s.exists?(s.data()||{}):{};
        var ok=s.exists&&v.peerId===String(peerId)&&typeof v.token==='string'&&v.token.length>=32&&
          v.projectId===String(CFG.projectId||'')&&Number(v.expiresAt)>Date.now()&&v.uid&&v.email;
        return ok?v.token:'';
      }).catch(function(){return '';});
    },
    getCurrentBundle:function(local,sender,seq){
      if(!FB.user)return Promise.resolve(null);
      var st=null;
      if(local)st=stateForCommit()||localState();
      else if(FB.remoteFlat)st=buildState(FB.remoteFlat,{rev:FB.lastRev||0});
      var flat=st?splitState(st):null;
      return Promise.resolve({projectId:String(CFG.projectId||''),rev:Number(FB.lastRev||window._cloudRev||0),
        writeId:String(FB.lastSeenWrite||''),flat:flat,local:!!local,
        sender:String(sender||''),seq:Number(seq)||0});
    },
    receiveRemoteP2PBundle:function(bundle){
      /* Retrato da nuvem com o aparelho online: o pacote é só um aviso. Lê do
         Firestore, que é a cópia conferida pelas regras. */
      if(bundle&&!bundle.local&&FB.user&&(typeof navigator==='undefined'||navigator.onLine!==false)&&typeof window.cloudPull==='function'){
        try{window.cloudPull();}catch(_e){}
        return Promise.resolve(false);
      }
      if(!FB.user||!bundle||bundle.projectId!==String(CFG.projectId||'')||
         !bundle.flat||typeof bundle.flat!=='object')return Promise.resolve(false);
      var rev=Number(bundle.rev),wid=String(bundle.writeId||''),local=!!bundle.local;
      if(!isFinite(rev)||rev<Number(FB.lastRev||0)||(!local&&(!(rev>0)||!wid)))return Promise.resolve(false);
      if(!COLLECTIONS.every(function(c){return bundle.flat[c]&&typeof bundle.flat[c]==='object'&&!Array.isArray(bundle.flat[c]);}))
        return Promise.resolve(false);
      if(local){
        var sender=String(bundle.sender||''),seq=Number(bundle.seq)||0;
        if(!sender||!(seq>0)||seq<=(_p2pSeenSeq[sender]||0))return Promise.resolve(false);
        _p2pSeenSeq[sender]=seq;
      }else{
        if(rev===Number(FB.lastRev||0)&&wid===String(FB.lastSeenWrite||''))return Promise.resolve(false);
        var vistosCloud=FB._p2pSeenCloud||(FB._p2pSeenCloud={});
        if(vistosCloud[wid])return Promise.resolve(false);
        var chavesCloud=Object.keys(vistosCloud);
        if(chavesCloud.length>=200)delete vistosCloud[chavesCloud[0]];
        vistosCloud[wid]=Date.now();
      }
      var remote;
      try{remote=buildState(bundle.flat,{rev:rev,writeId:wid});}
      catch(e){return Promise.resolve(false);}
      var current=stateForCommit()||localState();
      _p2pSemPapel(remote,current);
      var flatBefore=splitState(current),flatIncoming=clone(bundle.flat);
      var incomingDiffers=!sameWritable(flatBefore,flatIncoming);
      var merged=typeof cloudMerge==='function'?cloudMerge(current,remote):remote;
      /* Pacote P2P (local ou retrato offline) não é leitura autenticada do
         Firestore: nunca avança rev, remoteFlat nem lastSeenWrite. */
      merged.rev=Number(current.rev)||0;
      var flatMerged=_ordemEstavel(splitState(merged),flatIncoming),changed=!sameWritable(flatMerged,flatIncoming);
      /* Pacote de colega sem internet não é a nuvem: o pendente daqui continua pendente,
         mesmo quando os dois aparelhos já têm o mesmo rascunho. */
      var pendente=!!window._unsavedChanges;
      setUnsavedChanges(false);cloudApply(merged);setUnsavedChanges(changed||FB.pushing||incomingDiffers||pendente);
      checkpointPut(merged).catch(checkpointFalhou);
      if(local)return incomingDiffers?Promise.resolve(window.cloudSaveSoon?window.cloudSaveSoon():false).then(function(){return true;}):Promise.resolve(true);
      if(incomingDiffers||changed)return commitState(merged).then(function(){return true;});
      return Promise.resolve(true);
    }
  };
  /* O pacote P2P chega de qualquer membro conectado e o que ele trouxer sobe
     depois com a credencial de QUEM RECEBE. Ações que pedem papel (finalizar,
     aprovar, excluir, restaurar) ficam como estão neste aparelho: chegam pela
     nuvem, gravadas por quem as fez. Lançamentos, avaliações e edições comuns
     — que qualquer membro já grava — continuam viajando offline. Também evita
     que o aparelho do técnico trave tentando subir a finalização do diretor. */
  var _P2P_CAMPOS_ESTUDO=['finalizacao','protocoloVivo','_deletedAvaliacoes','_deletedAplicacoes','estatisticaFinal','audit','auditLog'];
  function _p2pSemPapel(remote,current){
    if(!remote||!remote.data)return remote;
    var cd=(current&&current.data)||{},porId={};
    Object.keys(cd).forEach(function(qid){
      if(qid==='__config'||qid==='__isms')return;
      ((cd[qid]&&cd[qid].estudos)||[]).forEach(function(s){if(s&&s.id)porId[s.id]=s;});
    });
    if(cd.__isms!=null)remote.data.__isms=clone(cd.__isms);else delete remote.data.__isms;
    var cfgR=remote.data.__config||(remote.data.__config={}),cfgC=cd.__config||{};
    ['restoreGeneration','nomesPorEmail','nomesPorEmailTS','allowedUsers','delUsers','adminPasswordHash','adminPasswordSalt'].forEach(function(k){
      if(cfgC[k]!=null)cfgR[k]=clone(cfgC[k]);else delete cfgR[k];
    });
    /* Lápides são exclusão: só chegam pela nuvem. */
    ['_deletedQuadras','_deletedLocais','_deletedItens','_deletedEquipamentos','_deletedRandomizacoes'].forEach(function(k){
      remote[k]=clone((current&&current[k])||{});
    });
    Object.keys(remote.data).forEach(function(qid){
      if(qid==='__config'||qid==='__isms')return;
      var q=remote.data[qid];if(!q||typeof q!=='object')return;
      var qc=cd[qid];
      if(qc&&qc._deletedStudies)q._deletedStudies=clone(qc._deletedStudies);else delete q._deletedStudies;
      (q.estudos||[]).forEach(function(s){
        if(!s||!s.id)return;
        var c=porId[s.id]||{};
        _P2P_CAMPOS_ESTUDO.forEach(function(k){
          if(c[k]!=null)s[k]=clone(c[k]);else delete s[k];
        });
      });
    });
    return remote;
  }
  function _agractaAcessoBanner(email){
    try{
      if(document.getElementById('acessoBanner')) return;
      var d=document.createElement('div'); d.id='acessoBanner';
      d.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:5000;background:#3a2a12;color:#ffe7c4;border-top:2px solid #c79a4a;padding:12px 14px;box-shadow:0 -6px 24px rgba(0,0,0,.45);font:13px/1.45 -apple-system,system-ui,sans-serif';
      d.innerHTML='<div style="max-width:560px;margin:0 auto;display:flex;gap:10px;align-items:flex-start">'+
        '<div style="flex:1"><b>Seu acesso ainda não foi liberado.</b><br>Peça ao administrador para adicionar o e-mail <b>'+String(email||'(seu e-mail)').replace(/[<>&]/g,'')+'</b> no <b>Painel Admin</b>. Até lá, os dados da equipe não aparecem neste aparelho.</div>'+
        '<button id="acessoBannerOk" style="background:#5a4520;color:var(--ag-warn,#ffe7c4);border:none;border-radius:8px;padding:8px 12px;font-weight:800;cursor:pointer;white-space:nowrap">OK</button>'+
      '</div>';
      document.body.appendChild(d);
      var b=document.getElementById('acessoBannerOk'); if(b) b.onclick=function(){ var x=document.getElementById('acessoBanner'); if(x) x.remove(); };
    }catch(e){}
  }
  /* O banco só diz "permissão negada". O próprio cadastro pode ser lido mesmo
     fora do horário (firestore.rules), então o app descobre o motivo — e-mail
     não cadastrado, conta inativa ou fora do horário pela hora do servidor — e
     escreve isso na tela de login, onde quem administra consegue ler. */
  function _explicarRecusa(){
    var email=String((FB.user&&FB.user.email)||'').trim().toLowerCase();
    if(!email||!FB.db||typeof window.agAcessoMotivo!=='function')return;
    FB.db.doc(ROOT).collection('members').doc(email).get().then(function(doc){
      var motivo=window.agAcessoMotivo(email,(doc&&doc.exists)?(doc.data()||{}):null);
      var g=document.getElementById('authGate');
      if(motivo&&g&&g.classList.contains('on')&&FB.user&&String(FB.user.email||'').toLowerCase()===email)
        authErr(motivo+' Fale com o administrador.');
    }).catch(function(){});
  }
  window.cloudPull=function(){
    if(!FB.user){showAuthGate();return Promise.resolve(false);}
    if(FB.pullPromise)return FB.pullPromise;
    cloudBadge('saving');
    var sessao=FB.sessao,leu=false;
    var pulling=readRemote().then(async function(r){
      if(sessao!==FB.sessao)return false;
      /* Só um login que também conseguiu ler o workspace autoriza a futura
         entrada offline. Conta inativa/sem permissão não transforma o aparelho
         em confiável apenas por existir no Firebase Auth. */
      rememberTrustedUser(FB.user,(window._authUser&&window._authUser.displayName)||'');
      window._cloudInitDone=true;
      /* O banco aceitou: as regras conferem membro ativo E janela de horário pela
         hora do servidor. O acesso-horario.js usa isto para abrir a tela sem
         esperar o cadastro e para não deixar o relógio do celular derrubar a
         sessão que o banco acabou de aceitar. */
      window._agractaLeituraOk=Date.now();
      FB.recusaTentada=0;
      clearTimeout(FB.releTimer);FB.releTimer=null;FB.releituras=0;
      var current=stateForCommit();
      /* Havia edição deste aparelho esperando? Sem ela, a diferença entre a
         mescla e a nuvem não é trabalho de ninguém: é eco (ver _ecoRecusado). */
      var tinhaEdicao=!!window._unsavedChanges;
      /* Quem entrou recusou enviar a pendência de outra pessoa: vale a nuvem. */
      var semAlheio=!!FB.descartarAlheio;FB.descartarAlheio=null;
      if(semAlheio)try{
        localStorage.removeItem(PENDENTE_DE_KEY);
        /* O que foi editado entre a recusa e esta leitura sai junto: fica a cópia e o aviso. */
        if((FB.localSeq||0)>(FB.descartarSeq||0)){
          window.safetyBackup('edições feitas antes da primeira leitura da nuvem');
          _stxToast('O que você editou antes desta sincronização ficou em Cópias de segurança. Confira e lance de novo se precisar.');
        }
      }catch(_e){}
      var merged=(!semAlheio&&typeof cloudMerge==='function')?cloudMerge(current,r.state):r.state;
      merged.rev=r.meta.rev||0;
      var changed=!sameWritable(_ordemEstavel(splitState(merged),r.flat),r.flat);
      if(changed&&!tinhaEdicao&&!FB.pushing&&_ecoRecusado(r.meta))changed=false;
      /* Recusou a pendência alheia: a nuvem entra INTEIRA. Sem o aviso, o
         cloudApply via o registro que só existe aqui (o da outra pessoa), mesclava
         de volta e subia em nome de quem acabou de entrar. */
      if(semAlheio)window._cloudSemUniao=true;
      try{setUnsavedChanges(false);cloudApply(merged);}finally{window._cloudSemUniao=false;}
      setUnsavedChanges(changed||FB.pushing);
      checkpointPut(merged).catch(checkpointFalhou);
      try{syncAllowedUsersToMembers();}catch(e){}
      try{authBusy(false);authErr('');hideAuthGate();}catch(e){}
      /* Uma leitura durante o envio recebe o colega sem aguardar a própria
         promessa de escrita. O envio ativo refaz a comparação ao concluir. */
      if(FB.pullPromise===pulling)FB.pullPromise=null;
      if(changed&&!FB.pushing)await commitState(merged);
      else if(!FB.pushing)cloudBadge('saved');
      try{window.dispatchEvent(new CustomEvent('agracta:cloud-ready'));}catch(_e){}
      leu=true;
      return true;
    }).catch(function(e){
      if(sessao!==FB.sessao)return false;
      cloudBadge('offline','=⌁ usando dados do aparelho · sem sincronização');
      console.error('[Agracta Firebase] leitura:',e);
      if(e && (e.code==='permission-denied' || /permission|insufficient/i.test(String((e&&e.message)||e)))){
        /* RECUSA PASSAGEIRA NÃO É RECUSA. Relato de uso (13/10/2026): "quando ele
           entra no celular dele, o meu fica indo pra tela de login e voltando" —
           também na conta do administrador, que as regras nunca recusam. Uma
           única "permissão negada" (o crachá de login sendo renovado na hora da
           leitura) apagava a marca do aparelho e mostrava o login; a leitura
           seguinte dava certo e escondia de novo. Num aparelho que JÁ estava
           autorizado, renova o crachá e lê outra vez antes de concluir. Se a
           recusa se repetir, é de verdade: login, como sempre. */
        if(trustedForUser(FB.user)&&!FB.recusaTentada){
          FB.recusaTentada=Date.now();
          _registrarLogin('recusa passageira: renovando o login e lendo de novo');
          var _releia=function(){setTimeout(function(){window.cloudPull();},1500);};
          try{
            var _u=(FB.auth&&FB.auth.currentUser)||FB.user;
            if(_u&&typeof _u.getIdToken==='function')Promise.resolve(_u.getIdToken(true)).then(_releia,_releia);
            else _releia();
          }catch(_e){_releia();}
          return false;
        }
        FB.recusaTentada=0;
        _registrarLogin('banco recusou a leitura'+(e&&e.code?' ('+e.code+')':''));
        try{
          localStorage.removeItem(TRUST_KEY);
          window._agractaLeituraOk=0;
          showAuthGate();authBusy(false);
          authErr('Este acesso não está liberado para os dados do Agracta. Fale com o administrador.');
          _agractaAcessoBanner((FB.user&&FB.user.email)||'');
          _explicarRecusa();
        }catch(_e){}
      }else if(!trustedForUser(FB.user)){
        _registrarLogin('leitura falhou num aparelho ainda não autorizado'+(e&&e.code?' ('+e.code+')':''));
        try{showAuthGate();authBusy(false);authErr('Não foi possível validar este aparelho. Conecte-se à internet e tente novamente.');}catch(_e){}
      }else _agendarLeitura(true);
      return false;
    }).finally(function(){
      if(FB.pullPromise===pulling)FB.pullPromise=null;
      /* Gravação que chegou enquanto esta leitura ainda respondia. */
      if(leu&&sessao===FB.sessao&&!FB.pullPromise)_agendarLeitura(false);
    });
    FB.pullPromise=pulling;
    return pulling;
  };
  /* Resync barato: 1 leitura (o doc raiz) para conferir o 'rev' e só então decidir.
     Antes isto chamava cloudPull() direto, e cloudPull relê todas as coleções INTEIRAS.
     Como ele dispara a cada foco na aba e a cada volta de rede, o banco inteiro era
     relido dezenas de vezes por dia por aparelho — foi o que estourou a cota. */
  window.cloudResync=function(){
    if(!FB.user){showAuthGate();return;}
    if(!FB.unsub&&FB.assinou)window.cloudSubscribe();
    if(window._unsavedChanges){cloudSave();return;}
    if(!FB.db||FB.resyncing){return;}
    FB.resyncing=true;
    _comPrazo(FB.db.doc(ROOT).get({source:'server'}),12000).then(function(snap){
      FB.resyncing=false;
      var dR=(snap&&snap.exists&&snap.data())||null;
      if(dR&&((typeof gravacaoAlheia==='function')?gravacaoAlheia(dR):((dR.rev||0)>FB.lastRev)))cloudPull();
      else cloudBadge('saved');
    }).catch(function(e){
      FB.resyncing=false;
      cloudBadge('offline','=⌁ usando dados do aparelho · sem sincronização');
      console.error('[Agracta Firebase] resync:',e);
      if(!/permission-denied/.test(String((e&&e.code)||'')))_agendarLeitura(true);
    });
  };
  window.cloudSubscribe=function(){
    if(!FB.user||!FB.db)return;
    if(FB.unsub){FB.unsub();FB.unsub=null;}
    clearTimeout(FB.reassinaTimer);FB.reassinaTimer=null;FB.assinou=true;
    var sessao=FB.sessao;
    FB.unsub=FB.db.doc(ROOT).onSnapshot({includeMetadataChanges:true},function(snap){
      if(!snap.exists||snap.metadata.hasPendingWrites)return;
      if(!snap.metadata.fromCache)FB.reassinaturas=0;
      var d=snap.data()||{},rev=d.rev||0,aviso=(d.writeId||'')+'|'+rev;
      FB.vistoNaNuvem={rev:rev,writeId:d.writeId||''};
      /* `lastRev` so muda quando a leitura ACONTECE (readRemote). Marca-lo aqui
         fazia a conferencia antes de gravar achar que o aparelho ja tinha lido
         uma revisao que ainda estava a caminho. */
      if(!((typeof gravacaoAlheia==='function')?gravacaoAlheia(d):(rev>(FB.lastRev||0))))return;
      if(FB.pushing){FB.lerDepois=true;return;}
      /* Aba em segundo plano (ou a segunda aba, que não trabalha: uma-aba.js)
         não relê a cada gravação dos colegas: ao voltar para a tela, o
         cloudResync confere a revisão e lê o que faltou. */
      if(_telaOculta()||window._agAbaInativa)return;
      if(aviso!==FB.revAvisado){
        FB.revAvisado=aviso;clearTimeout(window._fbPullTimer);window._fbPullTimer=setTimeout(cloudPull,250);
      }
    },function(e){
      /* O SDK não reabre um ouvinte encerrado com erro. */
      if(sessao!==FB.sessao)return;
      FB.unsub=null;
      console.warn('[Agracta Firebase] aviso em tempo real encerrado:',(e&&e.code)||e);
      cloudBadge('offline','=⌁ usando dados do aparelho · sem sincronização');
      _reassinarDepois();
    });
  };
  window.cloudStart=function(){
    if(!FB.user){startLocal('— entre para sincronizar');return;}
    var sessao=FB.sessao;
    cloudPull().then(function(){if(sessao===FB.sessao)cloudSubscribe();});
    if(!window.__firebaseNet){
      window.__firebaseNet=true;
      try{setInterval(_conferePendente,20000);}catch(_e){}
      window.addEventListener('online',function(){_zerarEspera();cloudResync();});
      window.addEventListener('offline',function(){cloudBadge('offline','=⌁ salvo no aparelho · aguardando conexão');});
      document.addEventListener('visibilitychange',function(){
        if(document.visibilityState==='visible'){_zerarEspera();cloudResync();}
        else {checkpointPut(localState(),true).catch(checkpointFalhou);if(window._unsavedChanges)cloudSave();}
      });
      window.addEventListener('pagehide',function(){checkpointPut(localState(),true).catch(checkpointFalhou);if(window._unsavedChanges)cloudSave();});
    }
  };
  window.cloudApplyPending=function(){
    if(window._cloudPending&&!window._qEditing&&!window._avEditing&&!(typeof _campoAberto==='function'&&_campoAberto())){
      var p=window._cloudPending;window._cloudPending=null;cloudApply(p);
    }
  };

  window.deletePasswordConfirm=function(){
    var pass=(document.getElementById('deletePwdInput')||{}).value||'',err=document.getElementById('deletePwdErr');
    if(!pass){if(err)err.textContent='Digite a senha.';return;}
    if(!FB.user||!FB.auth){if(err)err.textContent='Entre na nuvem antes de confirmar.';return;}
    deletePasswordBusy(true);if(err)err.textContent='';
    var cred=window.firebase.auth.EmailAuthProvider.credential(FB.user.email,pass);
    FB.user.reauthenticateWithCredential(cred).then(function(){
      deletePasswordBusy(false);
      var cb=window._deletePwdCb;deletePasswordClose();if(typeof cb==='function')cb();
    }).catch(function(){
      deletePasswordBusy(false);if(err)err.textContent='Senha incorreta ou sessão expirada.';
    });
  };

  /* ---- Histórico de versões: leitura e restauração ----
     A tela mora no app.js (openCloudHistory); aqui ficam só as duas leituras
     que precisam do Firestore. */
  function lerHistorico(consulta){
    return consulta.get().then(function(snap){
      var out=[];snap.forEach(function(d){var r=d.data()||{};r._id=d.id;out.push(r);});return out;
    });
  }
  window.AgractaVersoes={
    disponivel:function(){return !!(firebaseInit()&&FB.user&&window.VersoesCore);},
    /* As gravações mais recentes, agrupadas. `limite` conta REGISTROS, não
       gravações: uma gravação grande ocupa muitos. */
    listar:function(limite,antesDe){
      if(!firebaseInit()||!FB.user)return Promise.reject(new Error('sem login'));
      limite=limite||600;
      /* PÁGINAS. 600 registros cobriam só uns 12 minutos durante um laço de
         regravação (rodada de 14/12), e o que vinha antes ficava fora de vista.
         `antesDe` pede a página seguinte: só gravações com rev menor. A última
         gravação de uma página cheia pode ter vindo cortada, então ela sai desta
         página e volta inteira na próxima (`maisAntigas` diz de onde seguir). */
      var q=collectionRef('historico');
      if(antesDe)q=q.where('rev','<',antesDe);
      return lerHistorico(q.orderBy('rev','desc').limit(limite))
        .then(function(l){
          var grupos=window.VersoesCore.porGravacao(l),mais=null;
          if(l.length>=limite&&grupos.length){
            if(grupos.length>1)grupos=grupos.slice(0,-1);
            mais=grupos[grupos.length-1].rev;
          }
          try{Object.defineProperty(grupos,'maisAntigas',{value:mais,enumerable:false});}catch(_e){grupos.maisAntigas=mais;}
          return grupos;
        });
    },
    /* Estado completo como estava ANTES da gravação `rev`, já no formato que
       safetyApply() entende. Lê o estado vivo do servidor na hora, não o cache. */
    estadoAntesDe:function(rev){
      if(!firebaseInit()||!FB.user)return Promise.reject(new Error('sem login'));
      return Promise.all([
        readRemote(),
        lerHistorico(collectionRef('historico').where('rev','>=',rev))
      ]).then(function(r){
        var res=window.VersoesCore.estadoAntesDe(r[0].flat,r[1],rev);
        return {state:buildState(res.flat,r[0].meta),irrecuperaveis:res.irrecuperaveis,desfeitos:res.desfeitos};
      });
    },
    /* Registros de UM documento — base do "o que mudou neste estudo". */
    doDocumento:function(colecao,docId){
      if(!firebaseInit()||!FB.user)return Promise.reject(new Error('sem login'));
      return lerHistorico(collectionRef('historico').where('docId','==',docId))
        .then(function(l){return l.filter(function(x){return x.colecao===colecao;})
          .sort(function(a,b){return b.rev-a.rev;});});
    }
  };

  /* ---- Fotos antigas na coleção `media` ----
     Desde a 14a publicação a foto da nota mora no aparelho, e o app não grava
     mais nada em `media`. As fatias antigas continuam lá. Aqui elas são
     contadas e, sob pedido do administrador, apagadas — SÓ as que já estão
     salvas neste aparelho ou que são de notas já excluídas. Foto que só
     existe no servidor fica: apagá-la seria perdê-la. */
  window.AgractaFotosAntigas={
    /* excluidas: notas com LÁPIDE. Nota que este aparelho só não conhece
       (criada noutro, ainda não sincronizada) NÃO conta como excluída. */
    contar:function(seguras, excluidas){
      if(!firebaseInit()||!FB.user)return Promise.reject(new Error('sem login'));
      var ok={},del={};(seguras||[]).forEach(function(id){ok[id]=1;});(excluidas||[]).forEach(function(id){del[id]=1;});
      return collectionRef('media').get().then(function(snap){
        var out={apagaveis:[],chars:0,notas:{},pendentes:{},charsPendentes:0,total:0};
        snap.forEach(function(d){
          var r=d.data()||{},id=r.noteId,t=String(r.data||'').length;out.total++;
          if(ok[id]||del[id]){out.apagaveis.push(d.id);out.chars+=t;out.notas[id]=1;}
          else{out.pendentes[id]=1;out.charsPendentes+=t;}
        });
        out.nNotas=Object.keys(out.notas).length;out.nPendentes=Object.keys(out.pendentes).length;
        return out;
      });
    },
    apagar:function(ids){
      if(!firebaseInit()||!FB.user)return Promise.reject(new Error('sem login'));
      var lotes=[];for(var i=0;i<(ids||[]).length;i+=400)lotes.push(ids.slice(i,i+400));
      return lotes.reduce(function(p,l){return p.then(function(){
        return FB.db.runTransaction(async function(tx){
          var root=FB.db.doc(ROOT),snap=await tx.get(root),meta=snap.exists?snap.data():{};
          l.forEach(function(id){tx.delete(collectionRef('media').doc(id));});
          tx.set(root,{
            rev:(Number(meta.rev)||0)+1,syncProtocol:3,
            writeId:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),
            updatedAt:window.firebase.firestore.FieldValue.serverTimestamp(),
            updatedBy:FB.user.email||'',schema:2
          },{merge:true});
        }).then(function(){FB.remoteToken=null;});
      });},Promise.resolve()).then(function(){return (ids||[]).length;});
    }
  };

  var esc = window.esc || function(s){ return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };
  var originalIsAdmin=window.isAdmin;
  window.isAdmin=function(){
    /* A sessão Firebase ativa prevalece sobre qualquer identidade local antiga. */
    if(FB.user)return isFirebaseAdminEmail(FB.user.email);
    return typeof originalIsAdmin==='function' ? originalIsAdmin() : false;
  };
  var originalOpenAdminPanel=window.openAdminPanel;
  window.openAdminPanel=function(){
    if(FB.user&&isFirebaseAdminEmail(FB.user.email)){
      window._adminUnlocked=true;
      if(typeof showAdminDashboard==='function')showAdminDashboard();
      return;
    }
    if(typeof originalOpenAdminPanel==='function')originalOpenAdminPanel();
  };

  var _membrosSincronizados = null;
  function syncAllowedUsersToMembers(){
    if(!FB.db || !FB.user) return;
    if(!isFirebaseAdminEmail(FB.user.email)) return;
    var users = [];
    try {
      users = data.__config.allowedUsers || [];
    } catch(e){}
    if(!users.length) return;
    /* Rodava a cada leitura da nuvem (cada onSnapshot) e relia a coleção inteira
       de membros: N leituras cobradas por sync, só no aparelho do administrador.
       Agora: uma vez por sessão, e de novo só se a lista de e-mails mudar. */
    var assinatura = FB.user.email + '|' + users.map(function(u){ return (u && u.email ? String(u.email).trim().toLowerCase() : ''); }).sort().join(',');
    if(_membrosSincronizados === assinatura) return;
    _membrosSincronizados = assinatura;
    FB.db.doc(ROOT).collection('members').get().then(function(snap){
      var existing = {};
      snap.forEach(function(d){ existing[d.id.toLowerCase()] = true; });
      /* NÃO cria cadastro. A lista allowedUsers mora em config/main, que qualquer
         membro grava; criar members/<e-mail> a partir dela fazia o aparelho do
         administrador liberar, com a credencial dele, o e-mail que um técnico
         pusesse na lista. O cadastro nasce só do gesto explícito do administrador
         (Adicionar técnico). Aqui só se aponta o que está na lista sem cadastro. */
      var pendentes = [];
      users.forEach(function(u){
        if(!u || !u.email) return;
        var email = String(u.email).trim().toLowerCase();
        if(email && !existing[email]) pendentes.push(email);
      });
      window.__agractaMembrosPendentes = pendentes;
      if(pendentes.length) console.warn('[Agracta Firebase] E-mails na lista sem cadastro (não liberados automaticamente):', pendentes.join(', '));
    }).catch(function(err){
      _membrosSincronizados = null; /* tenta de novo na próxima leitura */
      console.error('[Agracta Firebase] Erro ao listar membros para sincronização:', err);
    });
  }

  window._invocarCriarTecnico = function(email, nome, senha, isReset){
    if(!firebaseInit() || !FB.db || !FB.auth || !FB.user){
      if(typeof _adminMsg === 'function') _adminMsg('Sem conexão com o Firebase.', true);
      return;
    }
    if(!isFirebaseAdminEmail(FB.user.email)){
      if(typeof _adminMsg === 'function') _adminMsg('Somente o administrador pode criar acessos.', true);
      return;
    }
    email = (email || '').trim().toLowerCase();
    nome = (nome || '').trim();

    var btn = document.getElementById('addUsrBtn');
    if(btn && !isReset){
      btn.disabled = true;
      btn.textContent = 'Processando…';
    }
    if(!isReset && typeof _adminMsg === 'function') _adminMsg('Processando acesso…', false);

    if(isReset){
      FB.auth.sendPasswordResetEmail(email).then(function(){
        if(typeof _stxToast === 'function') _stxToast('E-mail de redefinição enviado para ' + email);
        if(typeof _adminMsg === 'function') _adminMsg('E-mail de redefinição enviado.', false);
      }).catch(function(err){
        var msg = 'Erro ao enviar e-mail de redefinição: ' + (err.message || err);
        if(typeof _adminMsg === 'function') _adminMsg(msg, true);
        if(typeof _stxToast === 'function') _stxToast(msg);
      });
      return;
    }

    var pass = senha || (typeof _genSenhaTec === 'function' ? _genSenhaTec() : Math.random().toString(36).slice(-10));
    var secAppName = 'TempRegister_' + Date.now();
    var secApp = window.firebase.initializeApp(CFG, secAppName);
    var secAuth = secApp.auth();
    function closeSecondary(){
      try{secAuth.signOut().catch(function(){});}catch(e){}
      try{secApp.delete();}catch(e){}
    }
    var uidNovo = null;
    function finishAccount(created){
      /* Login criado aqui: o cadastro já nasce ligado a ele (uid). Login que já
         existia: o vínculo antigo sai, e a próxima entrada grava o da conta que
         o administrador acabou de liberar. */
      var FV = window.firebase.firestore.FieldValue;
      return FB.db.doc(ROOT).collection('members').doc(email).set({
        email: email,
        nome: nome,
        active: true,
        semLogin: false,
        uid: (created && uidNovo) ? uidNovo : FV.delete(),
        updatedAt: FV.serverTimestamp()
      }, {merge: true}).then(function(){
        try {
          if(typeof ensureConfig === 'function') ensureConfig();
          var arr = data.__config.allowedUsers || (data.__config.allowedUsers = []);
          var f = arr.find(function(u){ return u && u.email && u.email.toLowerCase().trim() === email; });
          if(f){ if(nome) f.nome = nome; } else { arr.push({email: email, nome: nome, addedAt: Date.now()}); }
          if(data.__config.delUsers) delete data.__config.delUsers[email];
          if(typeof save === 'function') save();
          if(typeof cloudSave === 'function') cloudSave();
        } catch(e){}
        window._ultimoAcessoCriado = {
          email: email,
          senha: created ? pass : '(login já existente — use “redefinir senha”)',
          criado: created
        };
        if(typeof _adminMsg === 'function'){
          _adminMsg(created ? 'Conta criada com sucesso no Firebase.' : 'Acesso liberado para um login que já existia.', false);
        }
        if(typeof renderAdminDashboard === 'function') renderAdminDashboard();
      });
    }
    try{secAuth.setPersistence(window.firebase.auth.Auth.Persistence.NONE);}catch(e){}
    secAuth.createUserWithEmailAndPassword(email, pass).then(function(userCreds){
      var user = userCreds.user;
      uidNovo = (user && user.uid) || null;
      if(user && typeof user.updateProfile === 'function'){
        return user.updateProfile({displayName:nome}).then(function(){return true;});
      }
      return true;
    }).then(function(){
      closeSecondary();
      return finishAccount(true);
    }).catch(function(err){
      closeSecondary();
      if(err && err.code === 'auth/email-already-in-use'){
        /* Login já existente NÃO é sucesso: quem criou essa conta antes (pelo
           portal do cliente, por exemplo) entraria no workspace com a senha dele.
           Reativa sem perguntar só quem já tem cadastro aqui (técnico que saiu e
           volta). Para um e-mail novo, o administrador confirma sabendo disso. */
        return FB.db.doc(ROOT).collection('members').doc(email).get().then(function(m){
          /* Cadastro "sem criar login" nunca teve login nosso: também pergunta. */
          var cad = (m && m.exists && m.data && m.data()) || null;
          if(cad && (cad.uid || cad.semLogin !== true)) return finishAccount(false);
          var ok = typeof window.confirm === 'function' && window.confirm(
            'Já existe um login com ' + email + ', que não foi criado por este painel.\n\n' +
            'Quem criou esse login entra no Agracta com a senha que escolheu. ' +
            'Confirme só se você sabe que o login é da própria pessoa.\n\nLiberar mesmo assim?');
          if(!ok){
            var recusa = new Error('Acesso não liberado: o e-mail já tinha login fora do painel.');
            recusa.code = 'agracta/login-existente-recusado';
            throw recusa;
          }
          return finishAccount(false);
        });
      }
      throw err;
    }).catch(function(err){
      if(btn && !isReset){
        btn.disabled = false;
        btn.textContent = 'Criar acesso do técnico';
      }
      if(typeof _adminMsg === 'function') _adminMsg(err && err.code === 'agracta/login-existente-recusado' ? err.message : 'Erro ao criar acesso: ' + (err.message || err), true);
    });
  };

  window.redefinirSenhaTecnico=function(i){
    var p=(window._perfisCache||[])[i];
    if(!p)return;
    if(!confirm('Enviar um link de redefinição de senha para '+p.email+'?'))return;
    window._invocarCriarTecnico(p.email,p.nome||'','',true);
  };

  window.alternarAcessoTecnico = function(i, isOff){
    var p = (window._perfisCache || [])[i];
    if(!p) return;
    var shouldBeActive = !!isOff;
    if(!confirm((shouldBeActive ? 'REATIVAR' : 'DESATIVAR') + ' o acesso de ' + (p.nome || p.email) + '?\n\n' + (shouldBeActive ? 'A pessoa volta a entrar no app.' : 'A pessoa deixa de entrar no app (a conta e todo o histórico são mantidos).'))) return;
    if(!firebaseInit() || !FB.db){
      if(typeof _stxToast === 'function') _stxToast('Sem conexão.');
      return;
    }
    if(typeof _stxToast === 'function') _stxToast(shouldBeActive ? 'Reativando…' : 'Desativando…');
    FB.db.doc(ROOT).collection('members').doc(p.email.toLowerCase()).set({
      active: shouldBeActive,
      updatedAt: window.firebase.firestore.FieldValue.serverTimestamp()
    }, {merge: true}).then(function(){
      if(typeof _stxToast === 'function') _stxToast(shouldBeActive ? 'Acesso reativado' : 'Acesso desativado');
      _carregarPerfis();
    }).catch(function(err){
      if(typeof _stxToast === 'function') _stxToast('Erro: ' + (err.message || err));
    });
  };

  /* APAGAR O CADASTRO =========================================================
     Relato de uso: "quero excluir e-mails de registro de pessoas, lá no painel
     admin". O botão nasceu chamando a função de servidor do Supabase; na
     migração ela ficou para trás, e o botão terminava sempre em "Sem conexão."
     depois das duas perguntas.

     O app não apaga a conta de login de outra pessoa: no Firebase isso exige o
     SDK de administrador, num servidor. O que ele apaga é o CADASTRO
     (members/<e-mail>), e é o cadastro que dá acesso: as firestore.rules
     recusam tudo a quem não tem um, e só administrador grava ali. A conta de
     login continua existindo, sem abrir nada.

     APAGAR NÃO É DESATIVAR. Desativar mantém o cadastro (nome, horário) e dá
     para reativar: é o caminho para quem trabalhou no ensaio. Apagar tira o
     cadastro da lista: é para cadastro de teste, e-mail errado, gente que não
     devia estar aqui.

     O QUE NÃO SE PERDE. A trilha BPL não depende do cadastro: cada avaliação e
     cada aplicação guardam o nome e o e-mail de quem assinou dentro do próprio
     registro. O aviso promete só o que é verdade.

     E O E-MAIL SAI TAMBÉM DO ROSTER LOCAL (_esquecerDoRoster), com lápide:
     allowedUsers sincroniza por união, e sem a lápide o e-mail voltaria de
     outro aparelho — e syncAllowedUsersToMembers recriaria o cadastro. */
  window.apagarContaTecnico = function(i){
    var p = (window._perfisCache || [])[i];
    if(!p) return;
    var email = String(p.email || '').trim().toLowerCase();
    if(!email) return;
    var toast = function(t){ if(typeof _stxToast === 'function') _stxToast(t); };
    /* Administrador vem das regras, não do cadastro: apagar o dele não tira
       acesso nenhum. A lista nem mostra o botão nessa linha. */
    if(p.papel === 'admin' || isFirebaseAdminEmail(email)){ toast('Administrador não se apaga por aqui.'); return; }
    var quem = (p.nome || '') + (p.nome ? ' ' : '') + '<' + email + '>';
    if(!confirm('APAGAR o cadastro de ' + quem + '?\n\n' +
      'A pessoa deixa de entrar e, para voltar, precisa ser cadastrada de novo. ' +
      'O que ela lançou continua com o nome dela: a trilha de auditoria não é tocada.\n\n' +
      'Para só tirar o acesso, use DESATIVAR.')) return;
    /* Segunda pergunta, com o e-mail digitado: a primeira é fácil de confirmar no
       impulso, e esta lista é de gente — errar a linha apaga a pessoa errada. */
    /* Campo do app, não prompt() do navegador (validação 23/12). */
    var apagar = function(conf){
      if(String(conf).trim().toLowerCase() !== email){ toast('E-mail não confere — nada foi apagado.'); return; }
      if(!firebaseInit() || !FB.db){ toast('Sem conexão.'); return; }
      toast('Apagando…');
      FB.db.doc(ROOT).collection('members').doc(email).delete().then(function(){
        if(typeof _esquecerDoRoster === 'function') _esquecerDoRoster(email);
        toast('Cadastro de ' + (p.nome || email) + ' apagado.');
        if(typeof window._carregarPerfis === 'function') window._carregarPerfis();
      }).catch(function(err){
        toast('Erro: ' + ((err && err.message) || err));
      });
    };
    if(typeof window._formulario === 'function'){
      window._formulario({titulo:'Apagar cadastro', sub:'Para confirmar, digite o e-mail que será apagado: ' + email, ok:'Apagar',
        campos:[{id:'e', rotulo:'E-mail', obrigatorio:true}]},
        function(v){
          if(String(v.e||'').trim().toLowerCase() !== email) return 'E-mail não confere.';
          apagar(v.e); return '';
        });
      return;
    }
    var conf = prompt('Para confirmar, digite o e-mail que será apagado:\n\n' + email);
    if(conf === null) return;
    apagar(conf);
  };

  window.salvarNomePerfil = function(i){
    var p = (window._perfisCache || [])[i];
    if(!p || !firebaseInit() || !FB.db) return;
    var inp = document.getElementById('pf_' + i);
    var nome = inp ? inp.value.trim() : '';
    if(inp) inp.disabled = true;
    FB.db.doc(ROOT).collection('members').doc(p.email.toLowerCase()).set({
      nome: nome,
      updatedAt: window.firebase.firestore.FieldValue.serverTimestamp()
    }, {merge: true}).then(function(){
      if(inp) inp.disabled = false;
      p.nome = nome;
      try {
        if(typeof ensureConfig === 'function') ensureConfig();
        var arr = window.data.__config.allowedUsers || (window.data.__config.allowedUsers = []);
        var f = arr.find(function(u){ return u && u.email && u.email.toLowerCase().trim() === p.email.toLowerCase().trim(); });
        if(f){ f.nome = nome; } else { arr.push({email: p.email, nome: nome, addedAt: Date.now()}); }
        if(typeof save === 'function') save();
        if(typeof cloudSave === 'function') cloudSave();
      } catch(e){}
      if(typeof _stxToast === 'function') _stxToast('Nome salvo: ' + (nome || '(vazio)'));
    }).catch(function(err){
      if(inp) inp.disabled = false;
      if(typeof _stxToast === 'function') _stxToast('Erro ao salvar nome: ' + (err.message || err));
    });
  };

  window._carregarPerfis = function(){
    var box = document.getElementById('admPerfisList');
    if(!box) return;
    if(!firebaseInit() || !FB.db){
      box.innerHTML = '<div style="color:var(--ag-err,#ff8a8a);font-size:12px;text-align:center;padding:8px">Sem conexão.</div>';
      return;
    }
    FB.db.doc(ROOT).collection('members').get().then(function(snap){
      var arr = [];
      snap.forEach(function(d){
        var mData = d.data();
        arr.push({
          email: mData.email || d.id,
          nome: mData.nome || '',
          active: mData.active !== false,
          papelEquipe: mData.papel || '', gq: mData.gq === true
        });
      });
      Object.keys(ADMIN_EMAILS).forEach(function(adminEmail){
        var found=arr.find(function(x){return x.email.toLowerCase()===adminEmail;});
        if(found)found.papel='admin';
        else arr.push({
          email:adminEmail,
          nome:adminEmail==='machadovictorchaves@gmail.com'?'Administrador Principal':'Administrador',
          active:true,
          papel:'admin'
        });
      });
      arr.sort(function(a, b){
        if(a.papel !== b.papel) return a.papel === 'admin' ? -1 : 1;
        return (a.email || '').localeCompare(b.email || '');
      });
      window._perfisCache = arr;
      if(!arr.length){
        box.innerHTML = '<div style="color:var(--gp-text-3,#8aa88a);font-size:12px;text-align:center;padding:8px">Nenhuma conta ainda. Crie a primeira abaixo.</div>';
        return;
      }
      var disabledSet = {};
      arr.forEach(function(x){
        if(!x.active) disabledSet[x.email.toLowerCase()] = 1;
      });
      if(typeof _renderPerfisList === 'function') _renderPerfisList(arr, disabledSet);
    }).catch(function(err){
      box.innerHTML = '<div style="color:var(--ag-err,#ff8a8a);font-size:12px;text-align:center;padding:8px">Erro ao ler contas: '+esc(err.message || err)+'</div>';
    });
  };

  var originalAddAllowedUser=window.addAllowedUser;
  if(typeof originalAddAllowedUser==='function'){
    window.addAllowedUser=function(){
      var email=((document.getElementById('addUsrEmail')||{}).value||'').trim().toLowerCase();
      var nome=((document.getElementById('addUsrNome')||{}).value||'').trim();
      var out=originalAddAllowedUser.apply(this,arguments);
      var registered=false;
      try{
        registered=(data.__config.allowedUsers||[]).some(function(u){
          return u&&String(u.email||'').trim().toLowerCase()===email;
        });
      }catch(e){}
      if(email&&nome&&registered&&FB.user&&FB.db){
        /* "Só registrar" não cria login: marca semLogin para que só uma entrada
           com e-mail verificado (Google) possa se ligar a este cadastro. Num
           cadastro que já existe, não mexe no vínculo. */
        var ref=FB.db.doc(ROOT).collection('members').doc(email);
        ref.get().then(function(d){
          var dados={email:email,nome:nome,active:true,updatedAt:window.firebase.firestore.FieldValue.serverTimestamp()};
          if(!d||!d.exists) dados.semLogin=true;
          return ref.set(dados,{merge:true});
        }).catch(function(e){console.error('[Agracta Firebase] membro:',e);});
      }
      return out;
    };
  }
  var originalRemoveAllowedUser=window.removeAllowedUser;
  if(typeof originalRemoveAllowedUser==='function'){
    window.removeAllowedUser=function(idx){
      var u=null;
      try{u=data.__config.allowedUsers[idx];}catch(e){}
      var email=(u&&u.email||'').trim().toLowerCase();
      var out=originalRemoveAllowedUser.apply(this,arguments);
      var stillRegistered=true;
      try{
        stillRegistered=(data.__config.allowedUsers||[]).some(function(x){
          return x&&String(x.email||'').trim().toLowerCase()===email;
        });
      }catch(e){}
      if(email&&!stillRegistered&&FB.user&&FB.db){
        FB.db.doc(ROOT).collection('members').doc(email).set({
          email:email,active:false,updatedAt:window.firebase.firestore.FieldValue.serverTimestamp()
        },{merge:true}).catch(function(e){console.error('[Agracta Firebase] membro:',e);});
      }
      return out;
    };
  }

  function safetyArchive(snap){
    var record={_agractaSafety:true,ts:snap.ts,snapshot:clone(snap)};
    return checkpointOpen().then(function(db){return new Promise(function(resolve,reject){
      var tx=db.transaction(CHECKPOINT_STORE,'readwrite'),os=tx.objectStore(CHECKPOINT_STORE);
      os.put(record,'backup:'+snap.ts);var req=os.getAll();
      req.onsuccess=function(){(req.result||[]).filter(function(r){return r&&r._agractaSafety;}).sort(function(a,b){return b.ts-a.ts;}).slice(10).forEach(function(r){os.delete('backup:'+r.ts);});};
      tx.oncomplete=function(){db.close();resolve(true);};tx.onerror=tx.onabort=function(){db.close();reject(tx.error||new Error('Falha ao guardar backup.'));};
    });});
  }
  function safetyArchives(){
    return checkpointOpen().then(function(db){return new Promise(function(resolve,reject){
      var tx=db.transaction(CHECKPOINT_STORE,'readonly'),req=tx.objectStore(CHECKPOINT_STORE).getAll();
      req.onsuccess=function(){resolve((req.result||[]).filter(function(r){return r&&r._agractaSafety;}).sort(function(a,b){return b.ts-a.ts;}).map(function(r){return r.snapshot;}));};
      req.onerror=function(){reject(req.error);};tx.oncomplete=tx.onabort=function(){db.close();};
    });});
  }
  window.AgractaFirebase={
    configured:configured,
    status:function(){return {configured:configured(),user:FB.user&&FB.user.email,ready:FB.ready,rev:FB.lastRev,pendingWrites:FB.pendingWrites,leitura:FB.ultimaLeitura||'',incremental:FB.ultimaIncremental||null};},
    pull:cloudPull,push:cloudSave,checkpoint:checkpointGet,
    flushLocal:function(){return checkpointPut(localState(),true);},
    offlineAccessAllowed:offlineAccessAllowed,trustedDevice:trustedDevice,
    splitState:splitState,buildState:buildState,saveBackup:safetyArchive,listBackups:safetyArchives,
    p2pSemPapel:_p2pSemPapel,semGrandes:_semGrandes
  };
})();
