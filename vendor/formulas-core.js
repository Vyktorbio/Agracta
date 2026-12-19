/* ============================================================================
   FormulasCore — colunas calculadas por fórmula na grade de avaliação
   ----------------------------------------------------------------------------
   Pedido (comparação com concorrentes, 14/12/2026): o ARM tem fórmulas e a
   conversão de produtividade, o Labii tem campos calculados e o QuickTrials
   tem variáveis derivadas, até sem sinal. No Agracta o técnico calculava a
   produtividade corrigida fora do app, numa planilha, e digitava o resultado.

   O QUE É UMA COLUNA CALCULADA. Uma variável da avaliação cujo valor na
   parcela sai das OUTRAS colunas da mesma parcela, por uma expressão:

       umid([Peso da parcela (g)]; [Umidade (%)]; 13) / 1000 * 10000 / 12

   O valor calculado é gravado em notas[parcela][variável], como o índice de
   McKinney e a razão n/N já são: a estatística, a AACPD, a prancha e o
   % de controle leem dali e não precisam saber que veio de uma conta.
   A expressão fica em varcfg[variável].formula, e a avaliação seguinte a
   herda junto com o resto da configuração.

   A LINGUAGEM (pequena de propósito, sem eval):
     números        12   0,5   0.5   (vírgula ou ponto decimal)
     colunas        [Nome da coluna]  — o nome exato, entre colchetes
     operações      +  -  *  /  ^  e parênteses
     funções        separadas por ponto e vírgula, como na planilha em português
                    min(a; b; …)  max(…)  media(…)  soma(…)
                    raiz(x)  abs(x)  ln(x)  log(x) (base 10)  exp(x)
                    arred(x; casas)
                    umid(massa; umidade; alvo) — massa corrigida para a
                      umidade-alvo: massa × (100 − umidade) / (100 − alvo)

   NADA SE INVENTA. Coluna de entrada vazia deixa a calculada vazia, e o
   motivo diz qual faltou. Divisão por zero, raiz de negativo e umidade fora
   de 0 a 100 também deixam vazio, com o motivo — nunca um número de mentira.

   Motor puro: sem DOM, sem Firestore, testável no Node.
   ============================================================================ */
(function (root) {
  'use strict';
  var VERSAO = '1.0.0';

  /* ------------------------------------------------------------ análise */
  function Erro(msg, pos) { var e = new Error(msg); e.pos = pos; return e; }

  function tokens(txt) {
    var s = String(txt == null ? '' : txt), out = [], i = 0;
    while (i < s.length) {
      var c = s.charAt(i);
      if (/\s/.test(c)) { i++; continue; }
      if (c === '[') {
        var f = s.indexOf(']', i + 1);
        if (f < 0) throw Erro('Faltou fechar o colchete da coluna que começa em "' + s.slice(i, i + 20) + '".', i);
        var nome = s.slice(i + 1, f).trim();
        if (!nome) throw Erro('Colchetes vazios: escreva o nome da coluna dentro de [ ].', i);
        out.push({ t: 'ref', v: nome, pos: i }); i = f + 1; continue;
      }
      if (/[0-9]/.test(c) || ((c === ',' || c === '.') && /[0-9]/.test(s.charAt(i + 1)))) {
        var m = /^[0-9]*(?:[.,][0-9]+)?/.exec(s.slice(i));
        var txtN = m[0];
        /* "1.000" e "1,5" são decimais; ponto de milhar não existe aqui */
        var n = Number(txtN.replace(',', '.'));
        if (!isFinite(n)) throw Erro('Número inválido: ' + txtN, i);
        out.push({ t: 'num', v: n, pos: i }); i += txtN.length; continue;
      }
      if (/[A-Za-zÀ-ÿ_]/.test(c)) {
        var mi = /^[A-Za-zÀ-ÿ_][A-Za-zÀ-ÿ_0-9]*/.exec(s.slice(i));
        out.push({ t: 'id', v: mi[0].toLowerCase(), pos: i }); i += mi[0].length; continue;
      }
      if ('+-*/^();'.indexOf(c) >= 0) { out.push({ t: c, pos: i }); i++; continue; }
      if (c === ',') throw Erro('Use ponto e vírgula (;) para separar os valores de uma função, como na planilha.', i);
      throw Erro('Símbolo não reconhecido: "' + c + '".', i);
    }
    return out;
  }

  var FUNCOES = {
    min: { min: 2 }, max: { min: 2 }, media: { min: 2 }, soma: { min: 2 },
    raiz: { n: 1 }, abs: { n: 1 }, ln: { n: 1 }, log: { n: 1 }, exp: { n: 1 },
    arred: { n: 2 }, umid: { n: 3 }
  };
  var SINONIMOS = { 'média': 'media', mean: 'media', sum: 'soma', sqrt: 'raiz', round: 'arred' };

  function analisar(expr) {
    var tk, p = 0;
    try { tk = tokens(expr); } catch (e) { return { ok: false, erro: e.message, refs: [] }; }
    if (!tk.length) return { ok: false, erro: 'A fórmula está vazia.', refs: [] };
    function olha() { return tk[p]; }
    function pega(t) {
      var x = tk[p];
      if (!x || x.t !== t) throw Erro(t === ')' ? 'Faltou fechar um parêntese.' : 'Esperava "' + t + '".', x ? x.pos : -1);
      p++; return x;
    }
    function soma() {
      var a = produto();
      while (olha() && (olha().t === '+' || olha().t === '-')) { var op = tk[p++].t; a = { k: 'op', op: op, a: a, b: produto() }; }
      return a;
    }
    function produto() {
      var a = unario();
      while (olha() && (olha().t === '*' || olha().t === '/')) { var op = tk[p++].t; a = { k: 'op', op: op, a: a, b: unario() }; }
      return a;
    }
    function unario() {
      if (olha() && olha().t === '-') { p++; return { k: 'neg', a: unario() }; }
      if (olha() && olha().t === '+') { p++; return unario(); }
      return potencia();
    }
    function potencia() {
      var a = primario();
      if (olha() && olha().t === '^') { p++; return { k: 'op', op: '^', a: a, b: unario() }; }
      return a;
    }
    function primario() {
      var x = olha();
      if (!x) throw Erro('A fórmula terminou no meio de uma conta.', -1);
      if (x.t === 'num') { p++; return { k: 'num', v: x.v }; }
      if (x.t === 'ref') { p++; return { k: 'ref', v: x.v }; }
      if (x.t === '(') { p++; var e = soma(); pega(')'); return e; }
      if (x.t === 'id') {
        p++;
        var nome = SINONIMOS[x.v] || x.v, def = FUNCOES[nome];
        if (!def) throw Erro('Função desconhecida: ' + x.v + '. As que existem: ' + Object.keys(FUNCOES).join(', ') + '. Nome de coluna vai entre colchetes: [' + x.v + '].', x.pos);
        pega('(');
        var args = [];
        if (olha() && olha().t !== ')') {
          args.push(soma());
          while (olha() && olha().t === ';') { p++; args.push(soma()); }
        }
        pega(')');
        if (def.n != null && args.length !== def.n) throw Erro(nome + ' pede ' + def.n + (def.n === 1 ? ' valor' : ' valores') + ', separados por ponto e vírgula.', x.pos);
        /* "min(1,2)" vira min(1,2 = um vírgula dois): com um valor só, a vírgula
           foi quase certamente separador — avisa em vez de calcular calado. */
        if (def.min != null && args.length < def.min) throw Erro(nome + ' pede ao menos ' + def.min + ' valores, separados por ponto e vírgula (;). A vírgula é a casa decimal.', x.pos);
        return { k: 'fn', f: nome, args: args };
      }
      throw Erro('Não esperava "' + x.t + '" aqui.', x.pos);
    }
    var ast;
    try {
      ast = soma();
      if (p < tk.length) throw Erro(tk[p].t === ')' ? 'Tem um parêntese fechando sem ter aberto.' : 'Sobrou algo depois do fim da conta: falta um operador (+ − × ÷)?', tk[p].pos);
    } catch (e) { return { ok: false, erro: e.message, refs: [] }; }
    return { ok: true, ast: ast, refs: refsDe(ast) };
  }

  function refsDe(ast) {
    var out = [];
    (function anda(n) {
      if (!n) return;
      if (n.k === 'ref') { if (out.indexOf(n.v) < 0) out.push(n.v); return; }
      if (n.k === 'op') { anda(n.a); anda(n.b); return; }
      if (n.k === 'neg') { anda(n.a); return; }
      if (n.k === 'fn') n.args.forEach(anda);
    })(ast);
    return out;
  }

  /* ------------------------------------------------------------ cálculo */
  function Vazio(motivo) { this.motivo = motivo; }

  function numero(x) {
    if (x == null) return null;
    if (typeof x === 'number') return isFinite(x) ? x : null;
    var s = String(x).trim();
    if (!s) return null;
    s = s.replace(/\s/g, '');
    if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  /* valorDe(nome) devolve o valor da coluna na parcela (número, texto ou vazio). */
  function avaliar(ast, valorDe) {
    function ok(n, onde) {
      if (typeof n !== 'number' || !isFinite(n)) throw new Vazio(onde || 'a conta não deu um número');
      return n;
    }
    function ev(n) {
      if (n.k === 'num') return n.v;
      if (n.k === 'ref') {
        var v = numero(valorDe(n.v));
        if (v === null) throw new Vazio('falta ' + n.v);
        return v;
      }
      if (n.k === 'neg') return -ev(n.a);
      if (n.k === 'op') {
        var a = ev(n.a), b = ev(n.b);
        if (n.op === '+') return a + b;
        if (n.op === '-') return a - b;
        if (n.op === '*') return a * b;
        if (n.op === '/') { if (b === 0) throw new Vazio('divisão por zero'); return a / b; }
        return ok(Math.pow(a, b), 'potência sem resultado real');
      }
      var xs = n.args.map(ev);
      switch (n.f) {
        case 'min': return Math.min.apply(null, xs);
        case 'max': return Math.max.apply(null, xs);
        case 'soma': return xs.reduce(function (s, x) { return s + x; }, 0);
        case 'media': return xs.reduce(function (s, x) { return s + x; }, 0) / xs.length;
        case 'raiz': if (xs[0] < 0) throw new Vazio('raiz de número negativo'); return Math.sqrt(xs[0]);
        case 'abs': return Math.abs(xs[0]);
        case 'ln': if (xs[0] <= 0) throw new Vazio('logaritmo de zero ou negativo'); return Math.log(xs[0]);
        case 'log': if (xs[0] <= 0) throw new Vazio('logaritmo de zero ou negativo'); return Math.log(xs[0]) / Math.LN10;
        case 'exp': return ok(Math.exp(xs[0]), 'exponencial grande demais');
        case 'arred':
          var c = Math.max(0, Math.min(10, Math.round(xs[1]))), f = Math.pow(10, c);
          return Math.round(xs[0] * f) / f;
        case 'umid':
          var massa = xs[0], u = xs[1], alvo = xs[2];
          if (!(u >= 0 && u < 100)) throw new Vazio('umidade ' + String(u).replace('.', ',') + '% fora de 0 a 100');
          if (!(alvo >= 0 && alvo < 100)) throw new Vazio('umidade-alvo fora de 0 a 100');
          return massa * (100 - u) / (100 - alvo);
      }
      throw new Vazio('função desconhecida');
    }
    try {
      var r = ev(ast);
      if (typeof r !== 'number' || !isFinite(r)) return { valor: null, motivo: 'a conta não deu um número' };
      return { valor: r, motivo: '' };
    } catch (e) {
      if (e instanceof Vazio) return { valor: null, motivo: e.motivo };
      throw e;
    }
  }

  function arredonda(x, casas) {
    var c = (casas == null || !isFinite(casas)) ? 2 : Math.max(0, Math.min(6, Math.round(casas)));
    var f = Math.pow(10, c), r = Math.round(x * f) / f;
    return r === 0 ? 0 : r; /* sem "-0" */
  }

  /* ------------------------------------------------ várias fórmulas juntas */
  /* defs = {nome: expr}. Uma calculada pode usar outra: a ordem sai daqui.
     Fórmula que depende de si mesma (direto ou em roda) é recusada. */
  function ordem(defs) {
    var nomes = Object.keys(defs || {}), refs = {}, erros = {};
    nomes.forEach(function (n) {
      var a = analisar(defs[n]);
      if (!a.ok) erros[n] = a.erro;
      refs[n] = a.ok ? a.refs.filter(function (r) { return Object.prototype.hasOwnProperty.call(defs, r); }) : [];
    });
    var feito = {}, andando = {}, out = [], ciclo = null;
    function visita(n, pilha) {
      if (feito[n]) return;
      if (andando[n]) { if (!ciclo) ciclo = pilha.slice(pilha.indexOf(n)).concat([n]); return; }
      andando[n] = true;
      refs[n].forEach(function (r) { visita(r, pilha.concat([n])); });
      andando[n] = false; feito[n] = true; out.push(n);
    }
    nomes.forEach(function (n) { visita(n, []); });
    if (ciclo) ciclo.forEach(function (n) { erros[n] = erros[n] || ('A fórmula entra em roda: ' + ciclo.join(' → ') + '.'); });
    return { ordem: out, erros: erros, ciclo: ciclo };
  }

  /* Calcula as colunas de fórmula de UMA parcela.
     formulas = {nome: {formula, casas}}; valorDe(nome) lê a coluna digitada.
     Devolve {nome: {valor: '12.34' | '', motivo}}. */
  function calcularParcela(formulas, valorDe) {
    var defs = {}; Object.keys(formulas || {}).forEach(function (n) { defs[n] = formulas[n].formula; });
    var o = ordem(defs), res = {};
    function ler(nome) {
      if (Object.prototype.hasOwnProperty.call(res, nome)) return res[nome].valor;
      return valorDe(nome);
    }
    o.ordem.forEach(function (n) {
      if (o.erros[n]) { res[n] = { valor: '', motivo: o.erros[n] }; return; }
      var a = analisar(defs[n]), r = avaliar(a.ast, ler);
      res[n] = r.valor === null ? { valor: '', motivo: r.motivo } : { valor: String(arredonda(r.valor, formulas[n].casas)), motivo: '' };
    });
    return res;
  }

  /* ------------------------------------------------ renomear e consultar */
  function escRegex(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function renomearRef(expr, antigo, novo) {
    return String(expr || '').replace(new RegExp('\\[\\s*' + escRegex(antigo) + '\\s*\\]', 'g'), '[' + novo + ']');
  }
  function usa(expr, nome) {
    var a = analisar(expr);
    return !!(a.ok && a.refs.indexOf(nome) >= 0);
  }

  /* ---------------------------------------- produtividade corrigida (modelo) */
  /* A conta que o técnico fazia na planilha, montada como fórmula que fica à
     vista na coluna:
       massa corrigida = massa × (100 − umidade) / (100 − umidade-alvo)
       kg/ha = massa corrigida em kg × 10 000 / área colhida em m²
       sc/ha = kg/ha ÷ peso da saca (60 kg)
     A umidade pode ser uma coluna (medida por parcela) ou um número só (uma
     leitura para o lote). A área é a área COLHIDA — normalmente a área útil,
     sem as bordaduras —, não a área total da parcela. */
  var UNIDADES_MASSA = { g: 'g por parcela', kg: 'kg por parcela', 'kg/ha': 'kg/ha (já por hectare)' };
  var SAIDAS = { 'kg/ha': 'kg/ha', 'sc/ha': 'sacas/ha', 't/ha': 't/ha' };

  function numTxt(x) { return String(x).replace('.', ','); }

  function produtividade(o) {
    o = o || {};
    var massa = String(o.massa || '').trim(), un = o.unidadeMassa || 'g', saida = o.saida || 'kg/ha';
    var alvo = numero(o.alvo == null ? 13 : o.alvo), saca = numero(o.saca == null ? 60 : o.saca), area = numero(o.area);
    if (!massa) return { ok: false, erro: 'Escolha a coluna da massa colhida.' };
    if (!UNIDADES_MASSA[un]) return { ok: false, erro: 'Unidade da massa desconhecida.' };
    if (!SAIDAS[saida]) return { ok: false, erro: 'Unidade do resultado desconhecida.' };
    if (alvo === null || !(alvo >= 0 && alvo < 100)) return { ok: false, erro: 'A umidade-alvo precisa estar entre 0 e 100%.' };
    var umidRef;
    if (o.umidadeColuna) umidRef = '[' + String(o.umidadeColuna).trim() + ']';
    else {
      var uf = numero(o.umidadeFixa);
      if (uf === null || !(uf >= 0 && uf < 100)) return { ok: false, erro: 'Informe a coluna da umidade ou uma umidade única entre 0 e 100%.' };
      umidRef = numTxt(uf);
    }
    if (un !== 'kg/ha' && (area === null || !(area > 0))) return { ok: false, erro: 'Informe a área colhida da parcela, em m².' };
    if (saida === 'sc/ha' && (saca === null || !(saca > 0))) return { ok: false, erro: 'Informe o peso da saca, em kg.' };
    var expr = 'umid([' + massa + ']; ' + umidRef + '; ' + numTxt(alvo) + ')';
    if (un === 'g') expr += ' / 1000';
    if (un !== 'kg/ha') expr += ' * 10000 / ' + numTxt(area);
    if (saida === 'sc/ha') expr += ' / ' + numTxt(saca);
    if (saida === 't/ha') expr += ' / 1000';
    var nome = 'Produtividade corrigida (' + saida + ')';
    var desc = 'Produtividade corrigida para ' + numTxt(alvo) + '% de umidade, em ' + SAIDAS[saida] +
      (un !== 'kg/ha' ? ', com área colhida de ' + numTxt(area) + ' m² por parcela' : '') +
      (saida === 'sc/ha' ? ' e saca de ' + numTxt(saca) + ' kg' : '') + '.';
    return { ok: true, formula: expr, nome: nome, descricao: desc, casas: saida === 'kg/ha' ? 1 : 2 };
  }

  var API = {
    VERSAO: VERSAO, FUNCOES: Object.keys(FUNCOES), UNIDADES_MASSA: UNIDADES_MASSA, SAIDAS: SAIDAS,
    analisar: analisar, avaliar: avaliar, arredonda: arredonda, ordem: ordem,
    calcularParcela: calcularParcela, renomearRef: renomearRef, usa: usa,
    produtividade: produtividade, numero: numero
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.FormulasCore = API;
})(typeof window !== 'undefined' ? window : this);
