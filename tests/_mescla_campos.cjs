'use strict';
/* Trecho da mescla do estudo (hora por campo, renumeração e _mergeStudy) para os
   testes que extraem funções do app em vez de carregar o app inteiro. */
module.exports=src=>{
  const i=src.indexOf('var _TC_FORA='),k=src.indexOf('function _mergeStudyIgual(');
  if(i<0||k<i) throw new Error('não achei a mescla do estudo');
  let j=k,d=0,v=false;
  for(;j<src.length;j++){if(src[j]==='{'){d++;v=true;}else if(src[j]==='}'){d--;if(v&&d===0){j++;break;}}}
  return src.slice(i,j);
};
