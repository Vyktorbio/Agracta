/* Lê o código do app como os testes o enxergam. Hoje é só o app.js; quando
   partes dele forem para arquivos próprios (pasta modulos/), este é o único
   lugar a mudar para os testes que procuram uma função pelo texto. */
'use strict';
const fs=require('fs'), path=require('path');
module.exports=function fonteApp(){
  return fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
};
