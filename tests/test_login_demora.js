'use strict';
/* LOGIN COM O SERVIDOR LENTO (603). O app fica escondido até o servidor do
 * Google responder. Sem nada escrito, eram segundos de tela em branco e, aos
 * 10 s, a tela de login para quem já tinha entrado (medido em 26/12/2026).
 * Rodar: node tests/test_login_demora.js */
const fs=require('fs'),vm=require('vm'),path=require('path');
const SRC=fs.readFileSync(path.join(__dirname,'..','acesso-horario.js'),'utf8');
let f=0,n=0;const ok=(c,m)=>{n++;if(!c)f++;console.log((c?'  ok    ':'  FALHA ')+m);};
function pagina(op){op=op||{};const els={},ag=[];let t=0,seq=0;const store={};
 if(op.confiavel)store['agracta-trusted-device']=JSON.stringify({v:2,uid:'u1',email:'ana@ex.test'});
 const classes=()=>{const s=new Set();return {add:c=>s.add(c),remove:c=>s.delete(c),contains:c=>s.has(c),toggle(){}};};
 const el=()=>{let html='',id='';const o={style:{},classList:classes(),children:[],appendChild(c){o.children.push(c);if(c.id)els[c.id]=c;},setAttribute(){},addEventListener(){},querySelector(){return null;},querySelectorAll(){return [];},remove(){delete els[id];}};
  Object.defineProperty(o,'id',{get:()=>id,set:v=>{id=v;}});Object.defineProperty(o,'className',{get:()=>'',set:v=>v.split(' ').forEach(c=>o.classList.add(c))});
  /* trocar o HTML tira os filhos e cria os que têm id */
  Object.defineProperty(o,'innerHTML',{get:()=>html,set:v=>{o.children.forEach(c=>delete els[c.id]);(html.match(/id="(\w+)"/g)||[]).forEach(x=>delete els[x.slice(4,-1)]);Object.keys(els).forEach(k=>{if(els[k].dono===o)delete els[k];});html=v;(v.match(/id="(\w+)"/g)||[]).forEach(x=>{const e=el();e.id=x.slice(4,-1);e.dono=o;els[e.id]=e;});}});return o;};
 const doc={documentElement:el(),body:el(),head:el(),createElement:el,getElementById:i=>els[i]||null,addEventListener(){},querySelector(){return null;},querySelectorAll(){return [];}};
 doc.documentElement.classList.add('pre-auth');
 const c={console,JSON,Date,Math,Object,Array,String,Number,Promise,isNaN,isFinite,parseInt,RegExp,document:doc,navigator:{onLine:true},location:{href:'https://x/'},
  localStorage:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}},
  setTimeout:(fn,ms)=>{const o={t:t+(ms||0),fn,s:seq++};ag.push(o);return o;},setInterval:(fn,ms)=>{const o={t:t+ms,fn,ms,s:seq++};ag.push(o);return o;},addEventListener(){},fetch:()=>new Promise(()=>{})};
 c.clearTimeout=c.clearInterval=o=>{if(o)o.fora=true;};c.window=c;c.globalThis=c;
 const ev={login:0,offline:0};
 c._authCss=()=>{};c.showAuthGate=()=>{ev.login++;let g=els.authGate;if(!g){g=el();g.id='authGate';doc.body.appendChild(g);}g.innerHTML='<form id="formLogin"></form>';g.classList.add('on');};
 c.hideAuthGate=()=>{const g=els.authGate;if(g){g.classList.remove('on');g.innerHTML='';}};
 c._agBotaoOffline=()=>{ev.offline++;};
 vm.createContext(c);vm.runInContext(SRC,c);
 const corre=ms=>{const fim=t+ms;for(;;){const p=ag.filter(o=>!o.fora&&o.t<=fim).sort((a,b)=>a.t-b.t||a.s-b.s)[0];if(!p)break;t=p.t;if(p.ms)p.t+=p.ms;else p.fora=true;p.fn();}t=fim;};
 return {c,els,ev,corre,vendo:()=>!!(els.authGate&&els.authGate.classList.contains('on')),espera:()=>!!els.acEspera,pre:()=>doc.documentElement.classList.contains('pre-auth')};}

console.log('\nAparelho autorizado, servidor lento');
let p=pagina({confiavel:true});p.corre(300);ok(!p.vendo(),'resposta rápida: nada pisca na tela');
p.corre(700);ok(p.vendo()&&p.espera(),'1 s: a espera aparece escrita, no lugar da tela em branco');ok(p.pre(),'e o app continua escondido');
ok(!p.els.acEsperaLogin,'ainda sem botões');p.corre(3500);ok(!!p.els.acEsperaLogin&&p.ev.offline===1,'depois de 4 s: abrir com os dados do aparelho, ou e-mail e senha');
p.corre(9000);ok(p.ev.login===0&&p.espera(),'passados 10 s, quem já entrou não vê a tela de login');ok(p.ev.offline===1,'o botão entra uma vez só');
p.c._authUser={email:'ana@ex.test'};p.c._agractaLeituraOk=Date.now();p.c.hideAuthGate();p.corre(600);
ok(!p.vendo()&&!p.pre(),'o servidor respondeu: a espera some e o app abre');
console.log('\nResposta antes de 1 s');
p=pagina({confiavel:true});p.corre(400);p.c._authUser={email:'ana@ex.test'};p.c._agractaLeituraOk=Date.now();p.c.hideAuthGate();p.corre(3000);ok(!p.vendo()&&!p.pre()&&p.ev.login===0,'abre direto');
console.log('\nPede e-mail e senha durante a espera');
p=pagina({confiavel:true});p.corre(5000);p.els.acEsperaLogin.onclick();p.corre(8000);ok(p.ev.login===1&&!!p.els.formLogin&&!p.espera(),'a tela de login fica, sem ser trocada pela espera');
console.log('\nAparelho nunca autorizado');
p=pagina({});p.corre(6000);ok(p.espera()&&!p.els.acEsperaLogin&&p.ev.offline===0,'só a espera, sem entrada pelo aparelho');p.corre(5000);ok(p.ev.login===1&&!!p.els.formLogin,'aos 10 s, a tela de login, como antes');
p=pagina({});p.corre(200);p.c.showAuthGate();p.corre(4000);ok(!!p.els.formLogin&&!p.espera(),'servidor diz que não há sessão: login na hora');
console.log('\n'+(n-f)+' ok, '+f+' falha(s)');process.exit(f?1:0);
