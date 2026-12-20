'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Emitter{constructor(){this.listeners={};}on(k,f){(this.listeners[k]||=[]).push(f);}emit(k,v){for(const f of this.listeners[k]||[])f(v);}}
const peers=[],intervals=[],timeouts=[],events={},docEvents={};let bundles=0;
class Conn extends Emitter{constructor(peer){super();this.peer=peer;this.open=false;this.closed=0;this.frames=[];}close(){this.closed++;this.open=false;this.emit('close');}send(f){this.sent=(this.sent||0)+1;this.frames.push(f);}}
class Peer extends Emitter{constructor(id){super();this.id=id;this.conns=[];this.destroys=0;peers.push(this);}connect(id){const c=new Conn(id);this.conns.push(c);return c;}destroy(){this.destroys++;assert.ok(this.destroys<3,'destroy não recursa');this.destroyed=true;for(const c of this.conns)c.close();this.emit('close');}}
const TOKEN_REMOTO='r'.repeat(48),meuTokens=[];let tokenNoBanco=TOKEN_REMOTO;
const c={console,Promise,Date,Math,crypto:require('node:crypto').webcrypto,TextEncoder,Uint8Array,Peer,
 document:{hidden:false,addEventListener:(k,f)=>docEvents[k]=f},
 setInterval:(fn,ms)=>{const t={fn,ms};intervals.push(t);return t;},clearInterval:t=>{if(t)t.cancelled=true;},
 setTimeout:(fn,ms)=>{const t={fn,ms};timeouts.push(t);return t;},clearTimeout:t=>{if(t)t.cancelled=true;},
 addEventListener:(k,f)=>events[k]=f,
 AgractaBundleEngine:{canStart:()=>true,peerPresenceToken:()=>Promise.resolve(tokenNoBanco),registerPeer:(id,tok)=>{meuTokens.push(tok);return Promise.resolve();},removePeer:()=>Promise.resolve(),verifyPeer:()=>Promise.resolve(true),refreshPeer:()=>Promise.resolve(),getCurrentBundle:()=>{bundles++;return Promise.resolve({});}}};
c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync('p2p-sync.js','utf8'),c);
const flush=async()=>{for(let k=0;k<3;k++){for(let i=0;i<12;i++)await Promise.resolve();await new Promise(r=>setTimeout(r,5));}};
const sha=t=>require('node:crypto').createHash('sha256').update(t).digest('hex');
const msgs=conn=>conn.frames.filter(f=>f&&f.t==='MSG').map(f=>JSON.parse(f.d));
const prova=(token,nonce,verificador,provador)=>sha(['agracta-p2p-prova-v2',token,nonce,verificador,provador].join('|'));
(async()=>{
 events['agracta:cloud-ready']();await flush();const first=peers[0];
 /* Desafio que chega antes da presença existir é respondido quando ela existe. */
 const cedo=new Conn('agracta-vyktorbio-mesh-v1-slot-dyn-cedo');cedo.open=true;first.emit('connection',cedo);
 cedo.emit('data',{t:'MSG',d:JSON.stringify({type:'CHALLENGE',nonce:'b'.repeat(32)})});await flush();
 assert.ok(!msgs(cedo).some(m=>m.type==='PROOF'),'sem presença registrada, ainda não responde');
 first.emit('open',first.id);await flush();
 assert.ok(msgs(cedo).some(m=>m.type==='PROOF'&&m.nonce==='b'.repeat(32)),'responde assim que a presença existe');
 assert.ok(msgs(cedo).some(m=>m.type==='CHALLENGE'),'e desafia quem chegou antes');
 assert.equal(first.conns.length,7);
 const discover=intervals.find(t=>t.ms===25000);
 for(let i=0;i<30;i++)discover.fn();
 assert.equal(first.conns.length,7,'conexões pendentes não se multiplicam a cada descoberta');
 events['agracta:sincronizado']();events['agracta:local-change']();
 for(const t of timeouts)if(!t.cancelled&&t.ms===60)t.fn();await flush();
 assert.equal(bundles,0,'sem pares autenticados não monta cópias completas do estado');
 /* Desafio e resposta: o token nunca viaja. */
 const meuId=first.id;
 const conn=first.conns[0];conn.open=true;conn.emit('open');await flush();
 const desafio=msgs(conn).find(m=>m.type==='CHALLENGE');
 assert.ok(desafio&&/^[0-9a-f]{48}$/.test(desafio.nonce),'ao abrir, desafia o outro lado');
 assert.ok(!msgs(conn).some(m=>m.type==='AUTH'||'sessionToken' in m),'não manda o próprio token a quem ainda não provou nada');
 /* Protocolo antigo (AUTH com token) não autentica mais. */
 conn.emit('data',{t:'MSG',d:JSON.stringify({type:'AUTH',sessionToken:TOKEN_REMOTO})});await flush();
 assert.equal(c.AgractaP2P.status().connectedPeers,0,'AUTH antigo não autentica');
 /* O outro lado desafia: a resposta é a prova, não o token. */
 const nonceDeles='a'.repeat(32);
 conn.emit('data',{t:'MSG',d:JSON.stringify({type:'CHALLENGE',nonce:nonceDeles})});await flush();
 const resp=msgs(conn).find(m=>m.type==='PROOF');
 assert.ok(resp&&resp.nonce===nonceDeles&&/^[0-9a-f]{64}$/.test(resp.proof),'responde ao desafio com a prova');
 assert.ok(meuTokens.length===1&&meuTokens[0].length>=32,'a presença registrou o token');
 assert.ok(!conn.frames.some(f=>JSON.stringify(f).indexOf(meuTokens[0])>=0),'nenhum quadro leva o token da presença');
 assert.equal(resp.proof,prova(meuTokens[0],nonceDeles,conn.peer,meuId),'a prova amarra token, desafio, quem verifica e quem responde');
 assert.equal(c.AgractaP2P.status().connectedPeers,0,'responder não autentica ninguém');
 /* Prova certa do outro lado: autentica. */
 conn.emit('data',{t:'MSG',d:JSON.stringify({type:'PROOF',nonce:desafio.nonce,proof:prova(TOKEN_REMOTO,desafio.nonce,meuId,conn.peer)})});await flush();
 assert.equal(c.AgractaP2P.status().connectedPeers,1,'prova certa autentica o par');
 /* Prova errada em outra conexão: cai, sem segunda chance. */
 const conn2=first.conns[1];conn2.open=true;conn2.emit('open');await flush();
 const d2=msgs(conn2).find(m=>m.type==='CHALLENGE');
 conn2.emit('data',{t:'MSG',d:JSON.stringify({type:'PROOF',nonce:d2.nonce,proof:prova(TOKEN_REMOTO,d2.nonce,conn2.peer,meuId)})});await flush();
 assert.equal(conn2.closed,1,'prova feita para outro verificador derruba a conexão');
 const conn3=first.conns[2];conn3.open=true;conn3.emit('open');await flush();
 const d3=msgs(conn3).find(m=>m.type==='CHALLENGE');tokenNoBanco='';
 conn3.emit('data',{t:'MSG',d:JSON.stringify({type:'PROOF',nonce:d3.nonce,proof:prova(TOKEN_REMOTO,d3.nonce,meuId,conn3.peer)})});await flush();
 assert.equal(conn3.closed,1,'sem presença válida no banco o par não entra');
 tokenNoBanco=TOKEN_REMOTO;
 for(const n of [NaN,1.5])assert.doesNotThrow(()=>conn.emit('data',{t:'CHK',id:'ruim',i:0,n,c:'x'}));
 const sent=conn.sent;conn.bufferSize=1;
 assert.equal(c.AgractaP2P.broadcastBundle({flat:{},rev:1}),0,'fila ocupada não acumula snapshots');
 assert.equal(conn.sent,sent);conn.bufferSize=0;conn.dataChannel={bufferedAmount:3000000};
 assert.equal(c.AgractaP2P.broadcastBundle({flat:{},rev:1}),0,'buffer cheio preserva memória');
 conn.dataChannel.bufferedAmount=0;assert.equal(c.AgractaP2P.broadcastBundle({flat:{},rev:1}),1);
 events.pagehide();assert.equal(first.destroys,1,'fechar libera o peer sem recursão');
 assert.equal(c.AgractaP2P.status().ready,false);
 events.pageshow();await flush();const second=peers[1];second.emit('error',{type:'server-error'});
 assert.equal(second.destroys,1,'falha antes de abrir libera recursos do peer');
 c.document.hidden=true;docEvents.visibilitychange();const before=peers.length;
 intervals.find(t=>t.ms===2500).fn();await flush();assert.equal(peers.length,before,'segundo plano não recria conexões');
 console.log('P2P: 30 descobertas sem crescimento, liberação sem recursão, falha de partida e suspensão OK.');
})().catch(e=>{console.error(e);process.exitCode=1;});
