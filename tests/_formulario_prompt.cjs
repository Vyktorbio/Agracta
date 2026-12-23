'use strict';
/* Os motivos e nomes que eram prompt() do navegador viraram campos do app
   (_formulario, lote 23/12). Nos testes de fluxo, cada campo é respondido pelo
   mesmo ctx.prompt de sempre: null cancela, campo obrigatório vazio é recusado
   com alert, e o erro devolvido pelo OK vira alert. O formulário em si é
   testado em tests/test_lote_2312.js. */
module.exports = function (context) {
  context._formulario = function (o, onOk) {
    var v = {}, campos = (o && o.campos) || [];
    for (var i = 0; i < campos.length; i++) {
      var c = campos[i], r = null;
      try { r = context.prompt(c.rotulo || o.titulo || '', c.valor == null ? '' : c.valor); } catch (e) { r = null; }
      if (r == null) { if (o && typeof o.aoCancelar === 'function') o.aoCancelar(); return; }
      if (c.obrigatorio && !String(r).trim()) {
        context.alert('Preencha ' + (c.rotulo || 'o campo') + '.');
        if (o && typeof o.aoCancelar === 'function') o.aoCancelar();
        return;
      }
      v[c.id] = r;
    }
    var err = onOk(v);
    if (err) context.alert(err);
  };
  if (context.window && context.window !== context) context.window._formulario = context._formulario;
  return context;
};
