'use strict';
/* Simulador: app real (modulos+app.js+firebase-sync.js+p2p-sync.js) com relógio virtual e um Firestore falso
   que cobra como o Firebase cobra: 1 leitura por documento (mínimo 1 por consulta), 1 por documento lido pelas
   regras em cada pedido, 1 por atualização de ouvinte, 1 por gravação. */
const fs=require('fs'),vm=require('vm'),crypto=require('crypto');
const {createContext}=require('./state-harness.cjs');
const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const ordena=v=>Array.isArray(v)?v.map(ordena):(v&&typeof v==='object'?Object.keys(v).sort().reduce((o,k)=>(o[k]=ordena(v[k]),o),{}):v);
const ROOT='workspaces/agracta';
const DEL=Object.freeze({__deleteField:true}),TS=Object.freeze({__ts:true});
class Mundo{
 constructor(){this.t=Date.parse('2026-12-28T11:00:00Z');this.q=[];this.seq=0;}
 depois(fn,ms){const o={at:this.t+Math.max(0,ms||0),n:++this.seq,fn};this.q.push(o);return o;}
 cancela(o){if(o)o.off=true;}
 async drena(){for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));}
 async corre(ms){const fim=this.t+ms;await this.drena();for(;;){this.q=this.q.filter(o=>!o.off);let m=null;for(const o of this.q)if(!m||o.at<m.at||(o.at===m.at&&o.n<m.n))m=o;
   if(!m||m.at>fim)break;this.q.splice(this.q.indexOf(m),1);this.t=Math.max(this.t,m.at);try{const r=m.fn();if(r&&r.catch)r.catch(()=>{});}catch(e){console.error('timer',e.message);}await this.drena();}
  this.t=fim;}
}
function indices(doc){let n=0,b=0;const nome=120,pai=40;(function anda(o,c){Object.keys(o||{}).forEach(k=>{const v=o[k],cam=c+k.length+1;let tam=typeof v==='string'?Math.min(1500,v.length):8;
  if(v&&typeof v==='object'&&!Array.isArray(v)){n+=2;b+=2*(nome+pai+cam+32+Math.min(1500,JSON.stringify(v).length));anda(v,cam);}
  else{n+=2;b+=2*(nome+pai+cam+32+tam);}});})(doc,0);return {n,b};}
class Nuvem{
 constructor(m){this.m=m;this.docs={};this.ouv=[];this.lat=80;this.zera();this.sharedRoot=true;this.cota=null;}
 zera(){this.c={leituras:0,regras:0,ouvinte:0,gravacoes:0,exclusoes:0,bytes:0,commits:0,porque:{}};}
 total(){return this.c.leituras+this.c.regras+this.c.ouvinte;}
 cobra(tipo,n,quem){this.c[tipo]+=n;const k=tipo+':'+quem;this.c.porque[k]=(this.c.porque[k]||0)+n;}
 espera(ap){return new Promise((ok,no)=>{if(ap.offline)return this.m.depois(()=>no(Object.assign(Error('sem rede'),{code:'unavailable'})),50);this.m.depois(ok,this.lat);});}
 cotaOk(tipo,n){if(this.cota&&this.cota[tipo]!=null){const u=tipo==='gravacoes'?this.c.gravacoes:this.total();if(u+n>this.cota[tipo])throw Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'});}}
 snap(p){const d=this.docs[p];return {id:p.split('/').pop(),exists:!!d,ref:null,data:()=>clone(d||{}),metadata:{hasPendingWrites:false,fromCache:false}};}
 avisa(ps){for(const o of this.ouv.slice()){if(!ps.has(o.p)||o.ap.offline)continue;this.cobra('ouvinte',1,'ouvinte '+o.p.split('/').length);this.m.depois(()=>{if(!o.off){o.visto=true;o.fn(this.snap(o.p));}},this.lat);}}
 db(ap){const N=this,adm=()=>ap.admin;
  const regra=quem=>{if(!adm())N.cobra('regras',1,quem);};
  function ref(p){return {path:p,id:p.split('/').pop(),
    collection(n){return col(p+'/'+n);},
    async get(op){const raiz=p===ROOT,livre=raiz&&N.sharedRoot&&N.ouv.some(o=>o.ap===ap&&o.p===p&&!o.off&&o.visto);
      if(livre&&!ap.offline){await N.m.drena;return N.snap(p);}
      await N.espera(ap);N.cotaOk('leituras',1);const q=raiz?'raiz':p.split('/')[2];N.cobra('leituras',1,q);regra(q);if(N.docs[p])N.c.bytes+=JSON.stringify(N.docs[p]).length;return N.snap(p);},
    async set(d,o){await N.espera(ap);N.cotaOk('gravacoes',1);const q=p.split('/')[2];N.cobra('gravacoes',1,q);regra(q);N.docs[p]=o&&o.merge?{...N.docs[p],...val(d)}:val(d);N.avisa(new Set([p]));},
    async update(d){return this.set(d,{merge:true});},
    async delete(){await N.espera(ap);const q=p.split('/')[2];N.cobra('exclusoes',1,q);regra(q);delete N.docs[p];},
    onSnapshot(a,b,c){const fn=typeof a==='function'?a:b;const o={ap,p,fn,err:typeof a==="function"?b:c};N.ouv.push(o);N.cobra('leituras',1,'ouvinte');regra('ouvinte');N.m.depois(()=>{if(!o.off&&!ap.offline){o.visto=true;fn(N.snap(p));}},N.lat);return ()=>{o.off=true;N.ouv=N.ouv.filter(x=>x!==o);};}
  };}
  const val=d=>{const o={};Object.entries(d).forEach(([k,v])=>{if(v===DEL)return;o[k]=v===TS?N.m.t:clone(v);});return o;};
  const OPS={'==':(a,b)=>a===b,'>':(a,b)=>a>b,'>=':(a,b)=>a>=b,'<':(a,b)=>a<b,'<=':(a,b)=>a<=b};
  function col(cp,f=[],lim=null,ord=null){return {doc(id){return ref(cp+'/'+(id||crypto.randomUUID()));},where(a,b,c){return col(cp,f.concat([[a,b,c]]),lim,ord);},limit(n){return col(cp,f,n,ord);},orderBy(a,b){return col(cp,f,lim,[a,b]);},
    async get(){await N.espera(ap);let ks=Object.keys(N.docs).filter(k=>k.startsWith(cp+'/')&&k.slice(cp.length+1).indexOf('/')<0).filter(k=>f.every(([a,b,c])=>N.docs[k][a]!==undefined&&OPS[b](N.docs[k][a],c)));
      if(ord)ks.sort((x,y)=>(N.docs[x][ord[0]]-N.docs[y][ord[0]])*(ord[1]==='desc'?-1:1));if(lim!=null)ks=ks.slice(0,lim);
      const q=cp.split('/')[2],n=Math.max(1,ks.length);N.cotaOk('leituras',n);N.cobra('leituras',n,q);regra(q);N.c.consultas=(N.c.consultas||0)+1;
      ks.forEach(k=>N.c.bytes+=JSON.stringify(N.docs[k]).length);
      return {size:ks.length,docs:ks.map(k=>N.snap(k)),forEach(fn){ks.forEach(k=>fn(N.snap(k)));}};}};}
  return {doc:ref,collection:col,settings(){},async runTransaction(fn){
    for(let tent=0;tent<5;tent++){const lidos={},w=[];
     const tx={get:async r=>{await N.espera(ap);N.cotaOk('leituras',1);N.cobra('leituras',1,'raiz(tx)');regra('raiz(tx)');lidos[r.path]=JSON.stringify(N.docs[r.path]);return N.snap(r.path);},
       set:(r,d,o)=>{w.push({p:r.path,d:val(d),merge:o&&o.merge});return tx;},delete:r=>{w.push({p:r.path,del:true});return tx;},
       update:(r,...a)=>{const fs_=[];for(let i=0;i<a.length;i+=2)fs_.push({c:a[i].segments,v:a[i+1]===DEL?DEL:clone(a[i+1])});w.push({p:r.path,fs:fs_});return tx;}};
     const v=await fn(tx);await N.espera(ap);
     if(N.antesDoCommit)await N.antesDoCommit(ap,w);
     N.cotaOk('gravacoes',w.length);
     if(N.recusa){const r=N.recusa(ap,w);if(r){N.cobra('regras',3,'commit recusado');throw r;}}
     if(Object.keys(lidos).some(p=>lidos[p]!==JSON.stringify(N.docs[p]))){N.c.colisoes=(N.c.colisoes||0)+1;continue;}
     const dep=new Set([ROOT]);if(!adm())dep.add('membro');w.forEach(x=>{const c=x.p.split('/')[2];if(['estudos','estudos_arquivo','aplicacoes','avaliacoes','lancamentos','randomizacoes'].includes(c))dep.add('h'+x.p);if(c==='estudos')dep.add('pol');});
     N.cobra('regras',dep.size,'commit');
     const antes={};w.forEach(x=>{if(x.p.split('/')[2]==='estudos'&&!x.del&&N.docs[x.p])antes[x.p]=clone(N.docs[x.p]);});const copia=Object.keys(antes).length?clone(N.docs):null;
     w.forEach(x=>{const q=x.p.split('/')[2]||'raiz';if(x.del){delete N.docs[x.p];N.cobra('exclusoes',1,q);}else{N.cobra('gravacoes',1,q);
       if(x.fs){const d=N.docs[x.p];if(!d)throw Object.assign(Error('nf'),{code:'not-found'});x.fs.forEach(f=>{let o=d;f.c.slice(0,-1).forEach(k=>o=o[k]||(o[k]={}));if(f.v===DEL)delete o[f.c.at(-1)];else o[f.c.at(-1)]=clone(f.v);});}
       else N.docs[x.p]=x.merge?{...N.docs[x.p],...x.d}:x.d;}});
     /* A mesma exigência da regra do banco (trilhaSoCresce): linha gravada da trilha continua, igual. */
     const enc=N.semRegraDaTrilha?null:Object.keys(antes).find(p=>{const l=d=>Object.values(((d.data||{}).audit||{})._agractaItems||{}).map(e=>JSON.stringify(ordena(e))),d=new Set(l(N.docs[p]));return l(antes[p]).some(e=>!d.has(e));});
     if(enc){N.docs=copia;N.trilhaRecusada=(N.trilhaRecusada||0)+1;console.log('  TRILHA ENCOLHEU: '+ap.nome+' '+enc);process.exitCode=1;throw Object.assign(Error('trilha'),{code:'permission-denied'});}
     N.c.commits++;(N.log=N.log||[]).push({t:N.m.t,ap:ap.nome,docs:w.filter(x=>x.p!==ROOT&&!x.p.includes('/historico/')).map(x=>x.p.split('/')[2]),bytes:JSON.stringify(w).length});
     N.avisa(new Set(w.map(x=>x.p)));if(N.depoisDoCommit)await N.depoisDoCommit(ap,w);return v;}
    throw Object.assign(Error('contention'),{code:'aborted'});
  }};
 }
 armazenamento(){const r={};Object.entries(this.docs).forEach(([p,d])=>{const c=p.split('/')[2]||'raiz',x=r[c]=r[c]||{docs:0,dado:0,indice:0,entradas:0,maxEnt:0};x.docs++;x.dado+=JSON.stringify(d).length;const i=indices(d);x.indice+=i.b;x.entradas+=i.n;x.maxEnt=Math.max(x.maxEnt,i.n);});return r;}
}
/* malha P2P: liga os aparelhos visíveis */
const malha={};
function classePeer(m){return class{constructor(id){this.h={};this.id=id;m.depois(()=>{if(this.destroyed)return;if(malha[id])this.e('error',{type:'unavailable-id'});else{malha[id]=this;this.e('open',id);}},60);}
 on(k,f){(this.h[k]=this.h[k]||[]).push(f);}e(k,v){(this.h[k]||[]).forEach(f=>f(v));}
 connect(id){const a=con(id),b=con(this.id);function con(peer){return {peer,open:false,h:{},on(k,f){(this.h[k]=this.h[k]||[]).push(f);},e(k,v){(this.h[k]||[]).forEach(f=>f(v));},send(x){const o=this.o,c=clone(x);m.depois(()=>o.open&&o.e('data',c),40);},close(){if(!this.fechou){this.fechou=true;this.open=false;this.e('close');this.o.close();}}};}
  a.o=b;b.o=a;m.depois(()=>{const alvo=malha[id];if(!alvo||alvo===this||this.destroyed){a.e('error',{type:'peer-unavailable'});return;}a.open=b.open=true;alvo.e('connection',b);a.e('open');b.e('open');},60);return a;}
 reconnect(){}destroy(){if(this.destroyed)return;this.destroyed=true;if(malha[this.id]===this)delete malha[this.id];}};}
function aparelho(m,N,nome,op){op=op||{};
 const c=createContext({store:op.store||{'iracema-v7':'{}'},indexedDB:op.indexedDB});
 const ap={nome,c,offline:false,admin:!!op.admin,selos:[]};
 c.setTimeout=(f,ms)=>m.depois(()=>{if(!ap.morto)return f();},ms);c.clearTimeout=o=>m.cancela(o);
 c.setInterval=(f,ms)=>{const h={};(function p(){h.o=m.depois(()=>{if(ap.morto||h.off)return;f();p();},ms);})();return h;};c.clearInterval=h=>{if(h){h.off=true;m.cancela(h.o);}};
 class VD extends Date{constructor(...a){if(a.length)super(...a);else super(m.t);}static now(){return m.t;}}c.Date=VD;
 const ev={},dv={};c.addEventListener=(k,f)=>(ev[k]=ev[k]||[]).push(f);c.dispatchEvent=e=>{(ev[e.type]||[]).slice().forEach(f=>f(e));};
 c.document.addEventListener=(k,f)=>(dv[k]=dv[k]||[]).push(f);c.document.hidden=false;c.document.visibilityState='visible';
 ap.dispara=(k)=>(ev[k]||[]).slice().forEach(f=>f({type:k}));
 ap.visivel=v=>{c.document.hidden=!v;c.document.visibilityState=v?'visible':'hidden';(dv.visibilitychange||[]).slice().forEach(f=>f({}));};
 ap.rede=v=>{ap.offline=!v;c.navigator.onLine=v;ap.dispara(v?'online':'offline');if(v)N.ouv.filter(o=>o.ap===ap).forEach(o=>{N.cobra('leituras',1,'ouvinte volta');m.depois(()=>o.fn(N.snap(o.p)),N.lat);});};
 function FieldPath(){this.segments=Array.from(arguments);}
 c.firebase={firestore:{FieldPath,FieldValue:{serverTimestamp:()=>TS,delete:()=>DEL}}};
 const FB=c.__testFB;FB.ready=true;FB.db=N.db(ap);FB.user={email:nome+'@ex.test',uid:nome,getIdToken:async()=>'x'};FB.sessao={};
 c.fetch=async()=>{await N.espera(ap);N.cobra('leituras',1,'raiz(rest)');const d=N.docs[ROOT];return {ok:true,json:async()=>({fields:{rev:{integerValue:d.rev},writeId:{stringValue:d.writeId}}})};};
 c._authUser={email:nome+'@ex.test',displayName:nome};
 c.render=()=>{};c.enforceAccess=()=>{};c.showAuthGate=()=>{};c.hideAuthGate=()=>{};c.updateAgendaBadge=()=>{};c.enquadrarLocalInicial=()=>{};
 const cb=c.cloudBadge;c.cloudBadge=(k,t)=>{ap.selos.push([m.t,k,t]);};
 c.crypto={getRandomValues:a=>crypto.randomFillSync(a),subtle:crypto.webcrypto.subtle};
 if(op.p2p){c.Peer=classePeer(m);c.Uint8Array=Uint8Array;vm.runInContext(fs.readFileSync('p2p-sync.js','utf8'),c,{filename:'p2p-sync.js'});}
 ap.estado=()=>c.cloudState();ap.abre=()=>c.cloudStart();
 ap.fecha=()=>{ap.morto=true;N.ouv=N.ouv.filter(o=>o.ap!==ap);};
 return ap;}
// Banco fictício do tamanho do atual: 73 quadras, 9 locais, 15 estudos.
function dados(op){op=op||{};const t0=Date.parse('2026-12-01T12:00:00Z');
 const st={data:{__config:{allowedUsers:[{email:'ana@ex.test',nome:'Ana',addedAt:t0}],nomesPorEmail:{}}},qgeo:{},qgeots:{},georef:null,georefts:0,locais:{},qlocal:{},qnome:{},qnomets:{},qlocalts:{},locaists:{},randomizacoes:[],notas_campo:[],itens:{},itensts:{},_deletedItens:{},rev:100};
 for(let i=0;i<9;i++){st.locais['L'+i]={nome:'Local '+i,cidade:'X'};st.locaists['L'+i]=t0;}
 const nE=op.estudos||15,nT=5,nR=4,vars=['Severidade (%)','Fitotoxicidade (%)'];let e=0;
 for(let q=0;q<(op.poucas?12:73);q++){const id='Q'+q;st.data[id]={cultura:'Soja',cultivar:'TMG',plantio:'2026-10-10',area:0.4,estudos:[]};st.qgeo[id]=Array.from({length:12},(_,k)=>[-22.5+k/1e4,-47.5-k/1e4]);st.qgeots[id]=t0;st.qnome[id]='Quadra '+q;st.qnomets[id]=t0;st.qlocal[id]='L'+(q%9);st.qlocalts[id]=t0;
  if(e<nE&&q%4===0){const s={id:'S'+e,codigo:'EST-'+e,nome:'Estudo '+e,_ts:t0,tratamentos:Array.from({length:nT},(_,k)=>({id:'t'+k,nome:'Produto '+k,dose:String(k*100),unidade:'mL/ha',itemId:'I'+k})),repeticoes:nR,randomizado:true,croqui:Array.from({length:nR},(_,b)=>Array.from({length:nT},(_,k)=>'T'+(k+1)+'abcd'[b])),
    audit:Array.from({length:40},(_,k)=>({ts:t0+k*6e4,iso:new Date(t0+k*6e4).toISOString(),user:'Ana',por:'ana@ex.test',action:'Edição da Avaliação',details:'Alteração '+k+' de notas da avaliação de severidade no estudo',mudancas:[{parcela:'T1a',variavel:vars[0],de:'5',para:String(k)}]})),aplicacoes:[],avaliacoes:[]};
   for(let a=0;a<3;a++)s.aplicacoes.push({id:'ap'+e+'_'+a,data:'2026-12-0'+(a+1),_ts:t0,hora:'08:00',carimbo:{ts:t0,gps:{lat:-22.5,lon:-47.5},clima:{t:25,ur:70,v:6}},memoriaCalculo:{linhas:Array.from({length:nT},(_,k)=>({t:k,ml:k*3.2,obs:'cálculo da calda do tratamento'}))}});
   for(let a=0;a<5;a++){const notas={},meta={};for(let k=1;k<=nT;k++)for(const b of 'abcd'){const p='T'+k+b;notas[p]={};meta[p]={};vars.forEach(v=>{notas[p][v]=String((k*7+a)%50);meta[p][v]={ts:t0+a*1e6,por:'ana@ex.test',nome:'Ana'};});}
    s.avaliacoes.push({id:'av'+e+'_'+a,data:'2026-12-1'+a,tipo:'',bbch:'',obs:'',_ts:t0,variaveis:vars.slice(),tipos:{[vars[0]]:'pct',[vars[1]]:'pct'},notas,notasMeta:meta,varcfg:{},carimbo:{ts:t0,gps:{lat:-22.5,lon:-47.5}}});}
   st.data[id].estudos.push(s);e++;}}
 for(let i=0;i<20;i++){st.itens['I'+i]={id:'I'+i,nome:'Produto '+i,tipo:'fungicida',lotes:[{id:'l'+i,codigo:'LT'+i,eventos:[{id:'e'+i,tipo:'recebimento',quantidade:1000,registradoEm:t0}]}]};st.itensts['I'+i]=t0;}
 for(let i=0;i<30;i++)st.notas_campo.push({id:'N'+i,titulo:'Nota '+i,texto:'Observação de campo',_ts:t0,quadra:'Q'+i});
 return st;}
const H=3600e3,MIN=60e3;
function semear(N,ap){const f=ap.c.AgractaFirebase.splitState(ap.estado());N.docs[ROOT]={rev:100,writeId:'w100',syncProtocol:3};Object.entries(f).forEach(([c,ds])=>Object.entries(ds).forEach(([i,d])=>N.docs[ROOT+'/'+c+'/'+i]=clone(d)));}
async function mundo(nomes,op){op=op||{};Object.keys(malha).forEach(k=>delete malha[k]);const m=new Mundo(),N=new Nuvem(m);const base=dados(op);const aps=[];
 for(const n of nomes){const a=aparelho(m,N,n,{p2p:op.p2p!==false});a.c._cloudApplying=true;a.c.setUnsavedChanges(false);a.c.cloudApply(clone(base));a.c._cloudRev=null;a.c.setUnsavedChanges(false);if(!N.docs[ROOT])semear(N,a);aps.push(a);}
 await m.corre(1000);N.zera();return {m,N,aps};}
const conta=N=>({leituras:N.total(),docs:N.c.leituras,regras:N.c.regras,ouvinte:N.c.ouvinte,gravacoes:N.c.gravacoes,exclusoes:N.c.exclusoes,commits:N.c.commits,colisoes:N.c.colisoes||0,KB:Math.round(N.c.bytes/1024)});
const av=(ap,e,k)=>{const q='Q'+e*4;return ap.c.cloudState().data[q].estudos[0].avaliacoes[k||0];};
function nota(ap,e,k,cel,val){const a=av(ap,e,k),v=a.variaveis[0],t=ap.c._agoraTS();a.notas[cel][v]=String(val);a.notasMeta[cel][v]={ts:t,por:ap.nome+'@ex.test',nome:ap.nome};a._ts=t;ap.c.save();}
module.exports={mundo,conta,nota,av,aparelho,clone,indices,ROOT,H,MIN};
