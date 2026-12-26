/*
 * Agracta — sincronização automática P2P pela WebRTC.
 * O Firebase autentica presença e continua como fallback/autoridade; os dados
 * seguem diretamente no DataChannel quando os dois aparelhos estão conectados.
 */
(function(){
  'use strict';
  if(window.AgractaP2P)return;
  var ROOM_PREFIX='agracta-vyktorbio-mesh-v1-slot-',MAX_SLOTS=8;
  /* A presença vale 8 min (firebase-sync.js, _p2pPresenceData): renovar a cada 5. */
  var PRESENCA_RENOVA_MS=5*60*1000,PRESENCA_CONFERE_MS=60*1000;
  var CHUNK_SIZE=16000,MAX_P2P_CHARS=500000,MAX_CHUNKS=Math.ceil(MAX_P2P_CHARS/CHUNK_SIZE)+1,LOCAL_SYNC_COALESCE_MS=60;
  var PEERJS_CDNS=['https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js','https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'];
  var ICE_SERVERS=[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'},{urls:'stun:stun.cloudflare.com:3478'}];
  var p2p={deviceId:'dev_'+Math.random().toString(36).slice(2,10),slotIndex:1,peer:null,peerId:null,sessionToken:'',
    connections:{},authenticated:{},authenticating:{},peerTokens:{},conferirEm:{},incomingBuffers:{},seenMessages:{},ready:false,connecting:false,
    discoveryTimer:null,presenceTimer:null,monitorTimer:null,localTimer:null,generation:0,retryAfter:0,localSeq:0,sentCount:0,receivedCount:0};
  function engine(){return window.AgractaBundleEngine||null;}
  function tokenAleatorio(){
    try{var a=new Uint8Array(24);window.crypto.getRandomValues(a);return Array.prototype.map.call(a,function(x){return ('0'+x.toString(16)).slice(-2);}).join('');}
    catch(e){return p2p.deviceId+'_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2);}
  }
  function loadPeerJsLibrary(){
    if(typeof window.Peer==='function')return Promise.resolve(window.Peer);
    return new Promise(function(resolve){
      var idx=0;
      function next(){
        if(typeof window.Peer==='function')return resolve(window.Peer);
        if(idx>=PEERJS_CDNS.length)return resolve(null);
        var s=document.createElement('script');s.src=PEERJS_CDNS[idx++];s.async=true;
        s.onload=function(){resolve(typeof window.Peer==='function'?window.Peer:null);};
        s.onerror=next;(document.head||document.documentElement).appendChild(s);
      }
      next();
    });
  }
  function activePeerIds(){return Object.keys(p2p.connections).filter(function(k){return p2p.connections[k]&&p2p.connections[k].open&&p2p.authenticated[k];});}
  function sendRawOverConn(conn,obj,allowUnauthenticated){
    if(!conn||!conn.open||(!allowUnauthenticated&&!p2p.authenticated[conn.peer]))return false;
    try{
      /* Rede lenta não pode acumular snapshots na fila do navegador. O Firebase segue automático. */
      if(obj&&obj.type==='BUNDLE_PUSH'&&(Number(conn.bufferSize)>0||(conn.dataChannel&&conn.dataChannel.bufferedAmount>2000000)))return false;
      var raw=JSON.stringify(obj);
      if(raw.length>MAX_P2P_CHARS){
        if(obj&&obj.type==='BUNDLE_PUSH')return sendRawOverConn(conn,{type:'SYNC_HINT',rev:Number((obj.bundle||{}).rev)||0},false);
        return false;
      }
      if(raw.length<=CHUNK_SIZE){conn.send({t:'MSG',d:raw});return true;}
      var id=p2p.deviceId+'_'+Date.now()+'_'+Math.random().toString(36).slice(2,7),total=Math.ceil(raw.length/CHUNK_SIZE);
      if(total>MAX_CHUNKS)return false;
      for(var i=0;i<total;i++)conn.send({t:'CHK',id:id,i:i,n:total,c:raw.slice(i*CHUNK_SIZE,(i+1)*CHUNK_SIZE)});
      return true;
    }catch(e){return false;}
  }
  function broadcastPacket(packet,excludePeerId){
    var ids=activePeerIds(),sent=0;
    ids.forEach(function(id){if(id===excludePeerId)return;if(sendRawOverConn(p2p.connections[id],packet))sent++;});
    if(sent)p2p.sentCount++;return sent;
  }
  function sendBundle(conn,b){
    if(!b||!b.flat)return false;
    var uid=b.local?'local_'+b.sender+'_'+b.seq:'push_'+p2p.deviceId+'_'+b.rev+'_'+(b.writeId||'');
    return sendRawOverConn(conn,{type:'BUNDLE_PUSH',msgUid:uid,sender:p2p.deviceId,bundle:b});
  }
  function sendHello(conn){
    var e=engine();if(!e)return;
    e.getCurrentBundle(false).then(function(b){
      sendRawOverConn(conn,{type:'HELLO',sender:p2p.deviceId,rev:Number((b&&b.rev)||0),writeId:String((b&&b.writeId)||'')});
    }).catch(function(){});
  }
  /* DESAFIO E RESPOSTA. O token da presença nunca viaja pelo canal: quem
     verifica manda um número aleatório e o outro lado responde
     SHA-256(token|número|quem verifica|quem responde). Quem verifica lê o
     token do par no banco (só membro ativo lê) e confere. Antes cada lado
     mandava o PRÓPRIO token ao abrir a conexão, antes de saber quem estava do
     outro lado: quem ocupasse uma vaga pública do PeerJS colhia tokens e,
     com eles, se passava pelo aparelho dono da vaga depois que ele saísse.
     Versão antiga (que manda AUTH) não pareia mais; a nuvem segue sincronizando. */
  function hexDe(buf){
    return Array.prototype.map.call(new Uint8Array(buf),function(x){return ('0'+x.toString(16)).slice(-2);}).join('');
  }
  function sha256Hex(texto){
    try{
      var subtle=window.crypto&&window.crypto.subtle,TE=window.TextEncoder||(typeof TextEncoder==='function'?TextEncoder:null);
      if(!subtle||!TE)return Promise.reject(new Error('sem SHA-256'));
      return Promise.resolve(subtle.digest('SHA-256',new TE().encode(texto))).then(hexDe);
    }catch(e){return Promise.reject(e);}
  }
  function provaDe(token,nonce,verificador,provador){
    return sha256Hex(['agracta-p2p-prova-v2',token,nonce,verificador,provador].join('|'));
  }
  function nonceValido(n){return typeof n==='string'&&/^[0-9a-z_]{16,128}$/.test(n);}
  function recusar(conn){var id=conn&&conn.peer;if(id){delete p2p.authenticating[id];}try{conn.close();}catch(_){}}
  function sendChallenge(conn){
    if(!p2p.ready||!conn||!conn.open||conn.__agractaDesafio||conn.__agractaDesafioUsado)return;
    conn.__agractaDesafio=tokenAleatorio();
    sendRawOverConn(conn,{type:'CHALLENGE',sender:p2p.deviceId,nonce:conn.__agractaDesafio},true);
  }
  function answerChallenge(conn,nonce){
    if(!nonceValido(nonce))return;
    /* Ainda sem presença registrada: responde assim que ela existir. */
    if(!p2p.ready||!p2p.sessionToken||!p2p.peerId){conn.__agractaDesafioPendente=nonce;return;}
    conn.__agractaRespostas=(conn.__agractaRespostas||0)+1;
    if(conn.__agractaRespostas>4){recusar(conn);return;}
    var token=p2p.sessionToken,eu=p2p.peerId,geracao=p2p.generation;
    provaDe(token,nonce,conn.peer,eu).then(function(prova){
      if(geracao!==p2p.generation||p2p.sessionToken!==token||!conn.open)return;
      sendRawOverConn(conn,{type:'PROOF',sender:p2p.deviceId,nonce:nonce,proof:prova},true);
    }).catch(function(){});
  }
  function answerPendingChallenge(conn){
    var n=conn&&conn.__agractaDesafioPendente;
    if(!n)return;
    conn.__agractaDesafioPendente=null;answerChallenge(conn,n);
  }
  function verifyProof(conn,msg){
    var e=engine(),id=conn&&conn.peer,nonce=conn&&conn.__agractaDesafio;
    if(!e||!id||p2p.authenticating[id]||p2p.authenticated[id])return;
    /* Uma resposta por desafio: errou, a conexão cai. */
    if(!nonce||msg.nonce!==nonce||typeof msg.proof!=='string'||!/^[0-9a-f]{64}$/.test(msg.proof)||typeof e.peerPresenceToken!=='function'){recusar(conn);return;}
    conn.__agractaDesafio=null;conn.__agractaDesafioUsado=true;
    p2p.authenticating[id]=true;
    var eu=p2p.peerId,geracao=p2p.generation;
    Promise.resolve(e.peerPresenceToken(id)).then(function(token){
      if(typeof token!=='string'||token.length<32)return false;
      return provaDe(token,nonce,eu,id).then(function(esperada){return esperada===msg.proof?token:false;});
    }).then(function(token){
      delete p2p.authenticating[id];
      if(!token||!conn.open||geracao!==p2p.generation||p2p.connections[id]!==conn){try{conn.close();}catch(_){}return;}
      p2p.authenticated[id]=true;p2p.peerTokens[id]=token;p2p.conferirEm[id]=Date.now()+PRESENCA_CONFERE_MS;sendHello(conn);
    }).catch(function(){recusar(conn);});
  }
  /* A conexão aberta não vale para sempre: membro desativado ou fora do horário
     deixa de renovar a presença (as regras recusam), e aqui ele cai em até
     1 minuto depois que ela expira — sem continuar recebendo o banco.
     CUSTO (601). Cada par era relido a cada 2 min: com 5 aparelhos parados,
     1.350 leituras por hora; com 8, mais de 5.000. A presença diz até quando
     vale (`expiresAt`), então o par só é relido depois disso. */
  function revalidarPares(){
    var e=engine(),agora=Date.now();if(!e)return;
    Object.keys(p2p.authenticated).forEach(function(id){
      var conn=p2p.connections[id],token=p2p.peerTokens[id];
      if(!conn){delete p2p.authenticated[id];delete p2p.peerTokens[id];return;}
      if(!token){delete p2p.authenticated[id];try{conn.close();}catch(_){}return;}
      if(agora<(p2p.conferirEm[id]||0))return;
      /* Uma pergunta por vez; sem resposta, a próxima rodada pergunta de novo. */
      p2p.conferirEm[id]=agora+PRESENCA_CONFERE_MS*2;
      e.verifyPeer(id,token).then(function(ok){
        if(p2p.connections[id]!==conn)return;
        if(ok){
          var ate=typeof ok==='number'?ok:0;
          p2p.conferirEm[id]=Math.max(Date.now()+PRESENCA_CONFERE_MS,Math.min(ate,Date.now()+10*60*1000));
          return;
        }
        delete p2p.authenticated[id];delete p2p.peerTokens[id];
        try{conn.close();}catch(_){}
      }).catch(function(){});
    });
  }
  function handleDecodedMessage(conn,msg){
    if(!msg||!msg.type)return;
    if(msg.type==='CHALLENGE'){answerChallenge(conn,msg.nonce);return;}
    if(msg.type==='PROOF'){verifyProof(conn,msg);return;}
    if(!p2p.authenticated[conn.peer])return;
    if(msg.msgUid){
      if(typeof msg.msgUid!=='string'||msg.msgUid.length>180)return;
      if(p2p.seenMessages[msg.msgUid])return;
      var seen=Object.keys(p2p.seenMessages);if(seen.length>=1000)delete p2p.seenMessages[seen[0]];
      p2p.seenMessages[msg.msgUid]=Date.now();
    }
    var e=engine();
    if(msg.type==='HELLO'||msg.type==='SYNC_CHECK'){
      if(!e)return;
      e.getCurrentBundle(false).then(function(b){
        var myRev=Number((b&&b.rev)||0),peerRev=Number(msg.rev||0);
        if(b&&b.flat&&(myRev>peerRev||(myRev===peerRev&&b.writeId&&msg.writeId&&b.writeId!==msg.writeId)))sendBundle(conn,b);
        else if(peerRev>myRev)sendRawOverConn(conn,{type:'BUNDLE_REQUEST',sender:p2p.deviceId,myRev:myRev,writeId:(b&&b.writeId)||''});
      }).catch(function(){});
      return;
    }
    if(msg.type==='BUNDLE_REQUEST'){
      if(!e)return;
      e.getCurrentBundle(false).then(function(b){
        if(b&&b.flat&&(Number(b.rev)>Number(msg.myRev||0)||(Number(b.rev)===Number(msg.myRev||0)&&b.writeId!==String(msg.writeId||''))))sendBundle(conn,b);
      }).catch(function(){});
      return;
    }
    if(msg.type==='SYNC_HINT'){if(typeof window.cloudPull==='function')window.cloudPull();return;}
    if(msg.type==='BUNDLE_PUSH'&&msg.bundle){
      e&&e.receiveRemoteP2PBundle(msg.bundle).then(function(applied){
        if(applied){p2p.receivedCount++;broadcastPacket(msg,conn.peer);}
      }).catch(function(){});
    }
  }
  function onRawFrameReceived(conn,frame){
    if(!frame||typeof frame!=='object')return;
    if(frame.t==='MSG'&&typeof frame.d==='string'&&frame.d.length<=CHUNK_SIZE){try{handleDecodedMessage(conn,JSON.parse(frame.d));}catch(e){}return;}
    if(frame.t!=='CHK'||!p2p.authenticated[conn.peer]||typeof frame.id!=='string'||!frame.id||frame.id.length>160||!Number.isInteger(frame.i)||
       !Number.isInteger(frame.n)||typeof frame.c!=='string'||frame.n<1||frame.n>MAX_CHUNKS||
       frame.i<0||frame.i>=frame.n||frame.c.length>CHUNK_SIZE)return;
    var bufferId=conn.peer+'|'+frame.id,buf=p2p.incomingBuffers[bufferId];
    if(!buf){if(Object.keys(p2p.incomingBuffers).length>=2)return;buf=p2p.incomingBuffers[bufferId]={total:frame.n,parts:new Array(frame.n),count:0,ts:Date.now()};}
    if(buf.total!==frame.n)return;
    if(buf.parts[frame.i]===undefined){buf.parts[frame.i]=frame.c;buf.count++;}
    if(buf.count===buf.total){var full=buf.parts.join('');delete p2p.incomingBuffers[bufferId];if(full.length>MAX_P2P_CHARS)return;try{handleDecodedMessage(conn,JSON.parse(full));}catch(e){}}
  }
  function sendAuth(conn){
    if(!p2p.ready||!conn||!conn.open)return;
    sendChallenge(conn);answerPendingChallenge(conn);
  }
  function registerConnection(conn){
    if(!conn||!conn.peer||conn.peer===p2p.peerId)return;
    if(!p2p.connections[conn.peer]&&Object.keys(p2p.connections).length>=MAX_SLOTS){try{conn.close();}catch(_){}return;}
    var old=p2p.connections[conn.peer];
    if(old&&old!==conn){try{conn.close();}catch(_){}return;}
    /* Também conta conexões que ainda estão abrindo: não criar outra a cada descoberta. */
    p2p.connections[conn.peer]=conn;
    var deadline=setTimeout(function(){if(!conn.open){remove();try{conn.close();}catch(_){}}},15000);
    function opened(){clearTimeout(deadline);if(p2p.connections[conn.peer]!==conn)return;if(p2p.ready)sendAuth(conn);}
    conn.on('open',opened);conn.on('data',function(data){onRawFrameReceived(conn,data);});
    function remove(){clearTimeout(deadline);if(p2p.connections[conn.peer]!==conn)return;delete p2p.connections[conn.peer];delete p2p.authenticated[conn.peer];delete p2p.authenticating[conn.peer];delete p2p.peerTokens[conn.peer];delete p2p.conferirEm[conn.peer];}
    conn.on('close',remove);conn.on('error',remove);if(conn.open)opened();
  }
  function connectToMeshPeers(){
    if(!p2p.peer||!p2p.ready||p2p.peer.destroyed)return;
    for(var s=1;s<=MAX_SLOTS;s++){
      var id=ROOM_PREFIX+s;if(id===p2p.peerId)continue;
      if(p2p.connections[id])continue;
      try{registerConnection(p2p.peer.connect(id,{reliable:true}));}catch(e){}
    }
  }
  function clearPeerTimers(){clearInterval(p2p.discoveryTimer);clearInterval(p2p.presenceTimer);p2p.discoveryTimer=p2p.presenceTimer=null;}
  function stopMeshNode(){
    clearPeerTimers();clearTimeout(p2p.localTimer);p2p.localTimer=null;
    var e=engine(),id=p2p.peerId,token=p2p.sessionToken,peer=p2p.peer;
    /* Solta a referência ANTES de destroy(): o evento close pode ser síncrono. */
    p2p.generation++;p2p.peer=null;p2p.ready=false;p2p.connecting=false;
    if(id&&token&&e&&e.removePeer)e.removePeer(id,token);
    Object.keys(p2p.connections).forEach(function(k){try{p2p.connections[k].close();}catch(_){}});
    if(peer)try{peer.destroy();}catch(_){}
    p2p.peer=null;p2p.peerId=null;p2p.sessionToken='';p2p.connections={};p2p.authenticated={};p2p.authenticating={};p2p.peerTokens={};p2p.conferirEm={};
    p2p.ready=false;p2p.connecting=false;p2p.incomingBuffers={};p2p.seenMessages={};
  }
  function startMeshNode(slotIdx){
    if(document.hidden||p2p.connecting||p2p.ready||Date.now()<p2p.retryAfter)return;
    var e=engine();if(!e||!e.canStart||!e.canStart())return;
    p2p.connecting=true;p2p.slotIndex=slotIdx||1;var generation=p2p.generation;
    loadPeerJsLibrary().then(function(PeerCtor){
      if(generation!==p2p.generation)return;
      if(!PeerCtor){p2p.connecting=false;p2p.retryAfter=Date.now()+30000;return;}
      var id=p2p.slotIndex<=MAX_SLOTS?ROOM_PREFIX+p2p.slotIndex:ROOM_PREFIX+'dyn-'+p2p.deviceId,peer;
      try{peer=new PeerCtor(id,{config:{iceServers:ICE_SERVERS}});}
      catch(err){p2p.connecting=false;p2p.retryAfter=Date.now()+30000;return;}
      p2p.peer=peer;
      peer.on('open',function(openId){
        if(p2p.peer!==peer)return;
        p2p.peer=peer;p2p.peerId=openId;p2p.sessionToken=tokenAleatorio();
        e.registerPeer(openId,p2p.sessionToken).then(function(){
          if(p2p.peer!==peer)return;
          p2p.ready=true;p2p.connecting=false;p2p.retryAfter=0;connectToMeshPeers();
          Object.keys(p2p.connections).forEach(function(k){sendAuth(p2p.connections[k]);});
          clearPeerTimers();
          p2p.discoveryTimer=setInterval(function(){
            connectToMeshPeers();var now=Date.now();
            Object.keys(p2p.incomingBuffers).forEach(function(k){if(now-p2p.incomingBuffers[k].ts>60000)delete p2p.incomingBuffers[k];});
            Object.keys(p2p.seenMessages).forEach(function(k){if(now-p2p.seenMessages[k]>300000)delete p2p.seenMessages[k];});
          },25000);
          var renovadaEm=Date.now();
          p2p.presenceTimer=setInterval(function(){
            if(!p2p.ready)return;
            if(Date.now()-renovadaEm>=PRESENCA_RENOVA_MS-1000){
              var antes=renovadaEm;renovadaEm=Date.now();
              e.refreshPeer(openId,p2p.sessionToken).catch(function(){renovadaEm=antes;});
            }
            revalidarPares();
          },PRESENCA_CONFERE_MS);
          if(window._unsavedChanges)pushLocalBundle();
        }).catch(function(){if(p2p.peer!==peer)return;stopMeshNode();p2p.retryAfter=Date.now()+30000;});
      });
      peer.on('connection',registerConnection);
      peer.on('error',function(err){
        if(p2p.peer!==peer)return;
        var type=String((err&&err.type)||'');
        if(type==='unavailable-id'){
          var nextSlot=p2p.slotIndex+1;stopMeshNode();
          startMeshNode(nextSlot);return;
        }
        if(!p2p.ready&&p2p.peer===peer){stopMeshNode();p2p.retryAfter=Date.now()+30000;}
      });
      peer.on('disconnected',function(){if(p2p.peer!==peer)return;stopMeshNode();p2p.retryAfter=Date.now()+10000;});
      peer.on('close',function(){if(p2p.peer===peer){stopMeshNode();p2p.retryAfter=Date.now()+10000;}});
    }).catch(function(){if(generation!==p2p.generation)return;p2p.connecting=false;p2p.retryAfter=Date.now()+30000;});
  }
  function pushLocalBundle(){
    clearTimeout(p2p.localTimer);
    p2p.localTimer=setTimeout(function(){
      if(!p2p.ready||!activePeerIds().length)return;
      var e=engine();if(!e)return;
      e.getCurrentBundle(true,p2p.deviceId,++p2p.localSeq).then(function(b){
        if(b&&b.flat)broadcastPacket({type:'BUNDLE_PUSH',msgUid:'local_'+p2p.deviceId+'_'+b.seq,sender:p2p.deviceId,bundle:b});
      }).catch(function(){});
    },LOCAL_SYNC_COALESCE_MS);
  }
  function sendCommittedBundle(){
    if(!p2p.ready||!activePeerIds().length)return;
    var e=engine();if(!e)return;
    e.getCurrentBundle(false).then(function(b){
      if(b&&b.flat)broadcastPacket({type:'BUNDLE_PUSH',msgUid:'push_'+p2p.deviceId+'_'+b.rev+'_'+b.writeId,sender:p2p.deviceId,bundle:b});
    }).catch(function(){});
  }
  function maybeStart(){
    if(document.hidden){if(p2p.peer||p2p.connecting)stopMeshNode();return;}
    var e=engine();if(e&&e.canStart&&e.canStart()){startMeshNode(1);return;}
    if(p2p.peer||p2p.connecting)stopMeshNode();
  }
  function requestSyncFromPeers(){
    if(!p2p.ready)return;
    var e=engine();if(!e)return;
    e.getCurrentBundle(false).then(function(b){
      broadcastPacket({type:'SYNC_CHECK',sender:p2p.deviceId,rev:Number((b&&b.rev)||0),writeId:String((b&&b.writeId)||'')});
    }).catch(function(){});
  }
  function wrapSyncExplicar(){
    if(typeof window.agractaSyncExplicar!=='function'||window.agractaSyncExplicar.__p2pWrapped)return;
    var orig=window.agractaSyncExplicar;
    var wrapped=function(){console.info('[Agracta P2P]',{status:window.AgractaP2P.status()});return orig.apply(this,arguments);};
    wrapped.__p2pWrapped=true;window.agractaSyncExplicar=wrapped;
  }
  window.AgractaP2P={
    status:function(){return {ready:p2p.ready,connecting:p2p.connecting,peerId:p2p.peerId,connectedPeers:activePeerIds().length,
      peers:activePeerIds(),sentCount:p2p.sentCount,receivedCount:p2p.receivedCount};},
    broadcastBundle:function(bundle){if(!bundle||!bundle.flat)return 0;return broadcastPacket({type:'BUNDLE_PUSH',
      msgUid:'push_'+p2p.deviceId+'_'+Number(bundle.rev||0)+'_'+(bundle.writeId||Date.now()),sender:p2p.deviceId,bundle:bundle});},
    requestSyncFromPeers:requestSyncFromPeers,
    reconnect:function(){p2p.retryAfter=0;maybeStart();connectToMeshPeers();}
  };
  window.addEventListener('agracta:cloud-ready',function(){maybeStart();requestSyncFromPeers();});
  window.addEventListener('agracta:sincronizado',sendCommittedBundle);
  window.addEventListener('agracta:local-change',pushLocalBundle);
  window.addEventListener('online',function(){p2p.retryAfter=0;maybeStart();if(p2p.peer&&!p2p.ready)try{p2p.peer.reconnect();}catch(_){}});
  window.addEventListener('pagehide',stopMeshNode);
  window.addEventListener('pageshow',function(){p2p.retryAfter=0;maybeStart();});
  document.addEventListener('visibilitychange',function(){
    if(document.hidden){stopMeshNode();return;}
    if(!document.hidden){maybeStart();if(p2p.ready){var e=engine();if(e)e.refreshPeer(p2p.peerId,p2p.sessionToken).catch(function(){});connectToMeshPeers();requestSyncFromPeers();}}
  });
  p2p.monitorTimer=setInterval(maybeStart,2500);
  wrapSyncExplicar();
})();
