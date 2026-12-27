/* ============================================================================
   HistoricoNotaCore — histórico de UMA nota (parcela × variável × avaliação)
   ----------------------------------------------------------------------------
   Pedido de uso (14/12/2026): "Histórico por nota, não só por ensaio. O ODK
   registra valor anterior, valor novo e motivo. Imagina clicar numa nota e ver
   «15 → 18 · correção de digitação», sem vasculhar a trilha inteira. Eu pediria
   motivo só ao corrigir uma avaliação concluída."

   DE ONDE VEM
   A trilha do estudo (`study.audit`) já guarda, em cada edição de avaliação,
   `mudancas: [{parcela, variavel, de, para}]` (a chave da linha da grade, o
   nome da coluna, o valor antes e depois) e o `motivo` quando a avaliação
   ASSINADA foi reaberta. Faltava dizer DE QUAL avaliação era a edição: desde a
   5.6.x a entrada leva `avid`. Entrada antiga, sem `avid`, não dá para atribuir
   a uma avaliação e fica de fora (contada em `semAvaliacao`).

   O motivo é obrigatório só para corrigir avaliação assinada (concluída): é a
   reabertura que pede (modulos/trilha-avaliacao.js, reabrirAvaliacao). Edição
   de avaliação ainda não assinada não pede motivo.

   A renomeação de coluna ("Correção do nome de variável", '"A" -> "B"') é
   seguida: o histórico de "B" inclui o que foi gravado como "A" antes dela.

   O MOTOR NÃO GRAVA. Sem DOM: recebe o estudo, devolve a lista.
   ============================================================================ */
(function (root) {
  'use strict';

  var ACOES_AVALIACAO = { 'Edição de Avaliação': 1, 'Registro de Avaliação': 1 };

  function txt(v) { return v == null ? '' : String(v); }
  function vazio(v) { return txt(v).trim() === ''; }
  /* Número com vírgula, como o resto do app. */
  function valorBR(v) {
    var s = txt(v);
    return /^-?\d+\.\d+$/.test(s) ? s.replace('.', ',') : s;
  }

  function porTempo(a, b) { return (Number(a.ts) || 0) - (Number(b.ts) || 0); }

  /* Renomeações de coluna, em ordem: [{de, para, ts}] */
  function renomeacoes(study) {
    var out = [];
    ((study && study.audit) || []).forEach(function (e) {
      if (!e || e.action !== 'Correção do nome de variável') return;
      var m = /^"(.*)" -> "(.*)"/.exec(txt(e.details));
      if (m) out.push({ de: m[1], para: m[2], ts: Number(e.ts) || 0 });
    });
    return out.sort(porTempo);
  }
  /* Nomes que a coluna `variavel` teve, com o instante até quando valeu cada
     um. Volta pela cadeia de renomeações: B <- A <- … */
  function nomesDaColuna(study, variavel) {
    var ren = renomeacoes(study), nomes = [{ nome: variavel, ate: Infinity }], atual = variavel, limite = Infinity;
    for (var i = ren.length - 1; i >= 0; i--) {
      var r = ren[i];
      if (r.ts <= limite && r.para === atual) {
        nomes.push({ nome: r.de, ate: r.ts });
        atual = r.de; limite = r.ts;
      }
    }
    return nomes;
  }
  function nomeValeEm(nomes, nome, ts) {
    /* O nome vale até a renomeação seguinte; o atual vale sempre. */
    for (var i = 0; i < nomes.length; i++) {
      if (nomes[i].nome === nome && (nomes[i].ate === Infinity || (Number(ts) || 0) <= nomes[i].ate)) return true;
    }
    return false;
  }

  function entradasDaAvaliacao(study, avid) {
    return ((study && study.audit) || []).filter(function (e) {
      return e && ACOES_AVALIACAO[e.action] && e.avid === avid;
    }).slice().sort(porTempo);
  }

  /* O histórico de uma nota.
     opts.atual: o valor que a nota tem agora (para o "lançada" quando nada mudou).
     opts.pendente: {de, para, motivo} — o que foi mudado nesta edição e ainda
       não foi salvo (a tela compara o que abriu com o que está na grade).
     Devolve {lancamento, mudancas, incompleto, semAvaliacao}:
       lancamento: {valor, ts, user, por} — o primeiro valor que a nota teve
         (ts/user só quando se sabe: do registro da avaliação ou da edição que
         preencheu a célula vazia);
       mudancas: [{de, para, motivo, ts, user, por, interrompida, pendente}]
         só as trocas de um valor por outro (inclui apagar: para '');
       incompleto: houve edição desta avaliação que mudou mais células do que a
         trilha guardou, e esta nota pode estar entre as que ficaram de fora;
       semAvaliacao: edições antigas de avaliação sem `avid` neste estudo. */
  function daNota(study, avid, parcela, variavel, opts) {
    opts = opts || {};
    var nomes = nomesDaColuna(study, variavel);
    var ents = entradasDaAvaliacao(study, avid);
    var registro = null, trocas = [], incompleto = false;
    ents.forEach(function (e) {
      if (e.action === 'Registro de Avaliação') { if (!registro) registro = e; return; }
      var lista = Array.isArray(e.mudancas) ? e.mudancas : [];
      var tot = Number(e.total_mudancas) || 0;
      var achou = false;
      lista.forEach(function (m) {
        if (!m || m.obs || m.campo) return;
        /* Leitura dupla: cada avaliador vê só o histórico das próprias notas. */
        if (opts.leitor && m.leitor && m.leitor !== opts.leitor) return;
        if (txt(m.parcela) !== txt(parcela)) return;
        if (!nomeValeEm(nomes, txt(m.variavel), e.ts)) return;
        achou = true;
        trocas.push({
          de: txt(m.de), para: txt(m.para), motivo: e.motivo || '', leitor: txt(m.leitor),
          ts: Number(e.ts) || 0, user: e.user || '', por: e.por || '',
          interrompida: /^Edição interrompida|^Fechada sem tocar/.test(txt(e.details))
        });
      });
      if (!achou && tot > lista.length) incompleto = true;
    });
    if (opts.pendente && txt(opts.pendente.de) !== txt(opts.pendente.para)) {
      trocas.push({ de: txt(opts.pendente.de), para: txt(opts.pendente.para), motivo: opts.pendente.motivo || '',
        ts: Date.now(), user: '', por: '', pendente: true });
    }

    var lancamento = null, mudancas = [];
    if (trocas.length && !vazio(trocas[0].de)) {
      /* O primeiro "de" é o valor com que a nota foi lançada. */
      lancamento = { valor: trocas[0].de,
        ts: registro ? Number(registro.ts) || 0 : 0,
        user: registro ? registro.user || '' : '', por: registro ? registro.por || '' : '' };
    }
    var jaLeu = {};
    trocas.forEach(function (t) {
      var L = t.leitor || '', primeira = !jaLeu[L]; jaLeu[L] = 1; delete t.leitor;
      if (!lancamento && vazio(t.de) && !vazio(t.para)) {
        /* Célula vazia preenchida: é o lançamento, não uma correção. */
        lancamento = { valor: t.para, ts: t.ts, user: t.user, por: t.por, pendente: !!t.pendente };
        return;
      }
      /* Leitura dupla: a primeira leitura do outro avaliador é lançamento dele. */
      if (L && primeira && vazio(t.de) && !vazio(t.para)) return;
      mudancas.push(t);
    });
    if (!lancamento && !trocas.length && !vazio(opts.atual)) {
      lancamento = { valor: txt(opts.atual),
        ts: registro ? Number(registro.ts) || 0 : 0,
        user: registro ? registro.user || '' : '', por: registro ? registro.por || '' : '' };
    }
    var semAvaliacao = ((study && study.audit) || []).filter(function (e) {
      return e && e.action === 'Edição de Avaliação' && !e.avid;
    }).length;
    return { lancamento: lancamento, mudancas: mudancas, incompleto: incompleto, semAvaliacao: semAvaliacao };
  }

  /* As notas desta avaliação que já mudaram depois de lançadas (para marcar a
     célula na grade). Chave: parcela + '\u0001' + variavel (nome ATUAL). */
  function celulasMudadas(study, avid, variaveisAtuais, leitor) {
    var out = {}, ents = entradasDaAvaliacao(study, avid);
    var nomesPor = {};
    (variaveisAtuais || []).forEach(function (v) { nomesPor[v] = nomesDaColuna(study, v); });
    ents.forEach(function (e) {
      if (e.action !== 'Edição de Avaliação' || !Array.isArray(e.mudancas)) return;
      e.mudancas.forEach(function (m) {
        if (!m || m.obs || m.campo || vazio(m.de)) return; /* preencher célula vazia não é correção */
        if (leitor && m.leitor && m.leitor !== leitor) return;
        Object.keys(nomesPor).forEach(function (v) {
          if (nomeValeEm(nomesPor[v], txt(m.variavel), e.ts)) {
            var k = txt(m.parcela) + '\u0001' + v;
            out[k] = (out[k] || 0) + 1;
          }
        });
      });
    });
    return out;
  }

  /* «15 → 18 · correção de digitação» */
  function rotulo(m) {
    var de = vazio(m.de) ? '(vazio)' : valorBR(m.de), para = vazio(m.para) ? '(apagada)' : valorBR(m.para);
    return de + ' → ' + para + (m.motivo ? ' · ' + m.motivo : '');
  }

  var API = {
    daNota: daNota, celulasMudadas: celulasMudadas, rotulo: rotulo, valorBR: valorBR,
    nomesDaColuna: nomesDaColuna, entradasDaAvaliacao: entradasDaAvaliacao
  };
  root.HistoricoNotaCore = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
