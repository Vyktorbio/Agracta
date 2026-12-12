'use strict';
/* COTA: o cadastro do membro é assinado UMA vez por login.
 * O login chama hideAuthGate mais de uma vez (sessão persistida, retorno do
 * Firebase, troca de aba). Cada chamada cancelava e refazia o onSnapshot do
 * documento do membro — releitura cobrada — e somava mais um ouvinte de
 * visibilitychange. Aqui: N chamadas com o mesmo e-mail = 1 assinatura e 1
 * ouvinte; sair e entrar de novo assina outra vez.
 *
 * Rodar: node tests/test_acesso_ouvintes.js
 */
var fs=require('fs'),vm=require('vm'),path=require('path');
var f=0,p=0; function ck(c,n){ if(c){p++;console.log('  ok   '+n);} else {f++;console.log('  FALHA '+n);} }
function noOp(){}
function elBoneco(){
  var el = {
    id:'', className:'', _html:'', style:{cssText:''}, dataset:{}, value:'', checked:false,
    classList:{ add:noOp, remove:noOp, contains:function(){ return false; }, toggle:noOp },
    appendChild:noOp, removeChild:noOp, insertBefore:noOp, remove:noOp,
    setAttribute:noOp, getAttribute:function(){ return null; }, removeAttribute:noOp,
    addEventListener:noOp, removeEventListener:noOp, focus:noOp, click:noOp,
    querySelector:function(){ return elBoneco(); }, querySelectorAll:function(){ return []; },
    closest:function(){ return null; },
    getBoundingClientRect:function(){ return {left:0,top:0,right:0,bottom:0,width:0,height:0}; },
    onclick:null
  };
  Object.defineProperty(el, 'innerHTML', { get:function(){ return el._html; }, set:function(v){ el._html = v; } });
  Object.defineProperty(el, 'textContent', { get:function(){ return ''; }, set:noOp });
  return el;
}
function docBoneco(){
  var doc = elBoneco();
  doc.documentElement = elBoneco();
  doc.body = elBoneco();
  doc.head = elBoneco();
  doc.readyState = 'complete';
  doc.getElementById = function(){ return null; };
  doc.createElement = function(){ return elBoneco(); };
  doc.querySelector = function(){ return null; };
  doc.querySelectorAll = function(){ return []; };
  doc.addEventListener = noOp;
  return doc;
}


var assinaturas=0, canceladas=0, visib=0;
var fb={ apps:[1],
  firestore:function(){ return { doc:function(){ return { collection:function(){ return { doc:function(){ return {
    onSnapshot:function(ok){ assinaturas++; setTimeout(function(){ ok({exists:true,data:function(){return {};}}); },0); return function(){ canceladas++; }; }
  }; } }; } }; } }; } };
fb.firestore.Timestamp={};
var doc=docBoneco(); doc.addEventListener=function(t){ if(t==='visibilitychange') visib++; };
var win={ console:console, Math:Math, Date:Date, String:String, Number:Number, Object:Object, Array:Array, JSON:JSON, RegExp:RegExp,
  parseInt:parseInt, parseFloat:parseFloat, isNaN:isNaN, Promise:Promise,
  setTimeout:setTimeout, clearTimeout:clearTimeout, setInterval:function(){ return 0; }, clearInterval:noOp,
  document:doc, navigator:{}, location:{href:'https://x/',hostname:'x'},
  fetch:function(){ return Promise.reject(new Error('sem rede')); },
  localStorage:{ getItem:function(){return null;}, setItem:noOp, removeItem:noOp },
  firebase:fb, _authUser:{email:'ana@x.com'},
  hideAuthGate:noOp, showAuthGate:noOp };
win.window=win; win.self=win; win.globalThis=win;
vm.createContext(win);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','acesso-horario.js'),'utf8'),win);
var espera=function(){ return new Promise(function(r){ setTimeout(r,20); }); };
(async function(){
  win.hideAuthGate(); await espera();
  win.hideAuthGate(); await espera();
  win.hideAuthGate(); await espera();
  ck(assinaturas===1, 'três logins seguidos, mesmo e-mail: 1 assinatura do cadastro ('+assinaturas+')');
  ck(canceladas===0, 'nenhuma assinatura cancelada e refeita');
  ck(visib===1, 'um só ouvinte de visibilidade ('+visib+')');
  win.showAuthGate(); win.hideAuthGate(); await espera();
  ck(assinaturas===2 && canceladas===1, 'sair e entrar de novo: assina outra vez');
  win._authUser={email:'bia@x.com'}; win.hideAuthGate(); await espera();
  ck(assinaturas===3 && canceladas===2, 'outro e-mail: troca a assinatura');
  ck(visib===1, 'e o ouvinte de visibilidade continua um só');
  console.log('\n'+(f?f+' FALHA(S)':p+' verificações, nenhuma falha.'));
  process.exit(f?1:0);
})();
