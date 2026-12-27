/* O app inteiro num DOM de teste (jsdom), sem rede e sem nuvem. Devolve a janela,
   ou null quando o jsdom não está instalado (o teste sai como PULADO). */
'use strict';
const fs=require('fs'),path=require('path');
module.exports=function(){
  let jsdom;try{jsdom=require('jsdom');}catch(e){return null;}
  const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  const dom=new jsdom.JSDOM(html,{runScripts:'outside-only',virtualConsole:new jsdom.VirtualConsole(),url:'https://agracta.test/'});
  const w=dom.window,store={};
  Object.defineProperty(w,'localStorage',{value:{getItem:k=>store[k]==null?null:store[k],setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];},clear(){}},configurable:true});
  w.fetch=()=>Promise.reject(new Error('sem rede'));w.alert=()=>{};w.confirm=()=>true;w.prompt=()=>null;w.navigator.geolocation={watchPosition(){},getCurrentPosition(){}};
  const re=/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;let m;
  while((m=re.exec(html))){const rel=m[1].split('?')[0];if(/^https?:/.test(rel))continue;const abs=path.join(__dirname,'..',rel);if(!fs.existsSync(abs))continue;
    w.eval(fs.readFileSync(abs,'utf8'));if(/leaflet\.js$/.test(rel))w.LF=w.L;}
  return w;
};
