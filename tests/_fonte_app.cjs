/* Lê o código do app como os testes o enxergam: os arquivos de modulos/ na
   ordem em que o index.html os carrega, seguidos do app.js, num texto só.
   Desde a 480 o app.js começou a ser dividido em arquivos dessa pasta; os
   testes que procuram uma função pelo texto passam por aqui e continuam
   achando a função, more ela onde morar. Um pedaço novo em modulos/ só
   precisa entrar no index.html. */
'use strict';
const fs=require('fs'), path=require('path');
const RAIZ=path.join(__dirname,'..');
function arquivosDoApp(){
  const html=fs.readFileSync(path.join(RAIZ,'index.html'),'utf8');
  const mods=[], r=/<script[^>]+src="(modulos\/[^"?#]+\.js)[^"]*"/g; let m;
  while((m=r.exec(html))) if(mods.indexOf(m[1])<0) mods.push(m[1]);
  return mods.concat(['app.js']);
}
module.exports=function fonteApp(){
  return arquivosDoApp().map(f=>fs.readFileSync(path.join(RAIZ,f),'utf8')).join('\n');
};
module.exports.arquivos=arquivosDoApp;
