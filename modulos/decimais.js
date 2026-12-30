/* Só para saída. Não arredondar notas, operandos, coordenadas ou doses. */
var AgractaDecimais = (function(){
  'use strict';
  var formatos = new Map();
  function arredondar(valor, casas){
    if(casas == null) casas = 2;
    if(valor == null || typeof valor === 'boolean' || String(valor).trim() === '' || !Number.isFinite(Number(valor))) return null;
    var n = Number(valor), fator = Math.pow(10, casas);
    var esc = Math.abs(n) * fator;
    if(esc >= Number.MAX_SAFE_INTEGER) return n;
    // Mesma tolerância histórica junto ao meio (68,7499999999999 → 68,8).
    // Não reduzir a precisão dos inteiros grandes para 12 algarismos.
    var meio = Math.floor(esc) + 0.5;
    if(esc < 1e11 && Number(esc.toPrecision(12)) === meio) esc = meio;
    var r = Math.round(esc) / fator;
    return r === 0 ? 0 : n < 0 ? -r : r;
  }
  function formatar(valor, casas, idioma, fixas, agrupar){
    if(casas == null) casas = 2;
    var r = arredondar(valor, casas);
    if(r === null) return '—';
    var local = /^en(?:-|$)/i.test(idioma) ? 'en-US' : 'pt-BR';
    var chave = [local, casas, !!fixas, !!agrupar].join('/');
    if(!formatos.has(chave)){
      formatos.set(chave, new Intl.NumberFormat(local, {
        minimumFractionDigits: fixas ? casas : 0,
        maximumFractionDigits: casas,
        useGrouping: !!agrupar
      }));
    }
    return formatos.get(chave).format(r);
  }
  return {arredondar:arredondar, formatar:formatar};
})();
if(typeof module === 'object' && module.exports) module.exports = AgractaDecimais;
