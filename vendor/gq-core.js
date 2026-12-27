/* ============================================================================
   GqCore — inspeções da Garantia da Qualidade (BPL) de um estudo
   ----------------------------------------------------------------------------
   A BPL pede três coisas da GQ em cada estudo (Princípios BPL da OCDE, 2.2;
   NIT-DICLA-035):

   1. PLANO. A GQ inspeciona as fases críticas do estudo (e, quando for o caso,
      a instalação e os processos), em datas que ela mesma planeja.
   2. REGISTRO. Cada inspeção tem data, fase, quem inspecionou e o que achou.
      O resultado vai por escrito ao Diretor de Estudo e à gerência, e a data
      desse relato fica registrada. O Diretor responde a cada achado.
   3. DECLARAÇÃO. No relatório final entra a declaração da GQ: tipos de
      inspeção, datas, fases inspecionadas e as datas em que o resultado foi
      relatado ao Diretor e à gerência. Ela também confirma que o relatório
      reflete os dados brutos — por isso pede a auditoria do relatório.

   QUEM ASSINA É GENTE. Este motor PREPARA a declaração e diz o que ainda falta
   para ela; a assinatura é de quem responde pela GQ, no app (assinatura
   eletrônica por SHA-256, feita pela própria pessoa) ou no papel impresso.

   INDEPENDÊNCIA. A GQ não pode ser quem conduz o estudo. Quem conduz não assina
   a declaração (escolha do Victor, 27/12). Na inspeção e no achado o motor só
   avisa, e o aviso fica no registro.

   NADA SE APAGA. Inspeção errada é cancelada com motivo; achado é encerrado,
   não removido. Cada registro tem `_ts` para a mescla entre aparelhos
   (merge), que junta por id e deixa vencer a edição mais nova de cada um.

   Motor puro: sem DOM, sem Firestore, testável no Node.
   ============================================================================ */
(function (root) {
  'use strict';
  var VERSAO = '1.0.0';

  var TIPOS = {
    estudo: 'Inspeção do estudo',
    instalacao: 'Inspeção da instalação',
    processo: 'Inspeção de processo'
  };
  /* Fases críticas de um ensaio de campo ou de bancada. `relatorio` é a
     auditoria do relatório final contra os dados brutos. */
  var FASES = {
    protocolo: 'Protocolo e emendas',
    implantacao: 'Implantação e marcação das parcelas',
    preparo: 'Preparo da calda e do item-teste',
    aplicacao: 'Aplicação',
    avaliacao: 'Avaliação',
    colheita: 'Colheita',
    bancada: 'Montagem e leitura na bancada',
    dados: 'Dados brutos',
    relatorio: 'Relatório final e dados brutos',
    outra: 'Outra'
  };
  var GRAVIDADES = {
    critico: 'Crítico',
    maior: 'Maior',
    menor: 'Menor',
    observacao: 'Observação'
  };
  var ESTADOS = {
    planejada: 'Planejada',
    atrasada: 'Planejada, data passou',
    realizada: 'Realizada, falta relatar',
    relatada: 'Realizada e relatada',
    cancelada: 'Cancelada'
  };

  function txt(v) { return v == null ? '' : String(v).trim(); }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function lista(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; }
  function dataValida(d) { return /^\d{4}-\d{2}-\d{2}$/.test(txt(d)); }
  function email(e) { var t = txt(e).toLowerCase(); return t.indexOf('@') > 0 ? t : ''; }
  function br(iso) { var t = txt(iso); return dataValida(t) ? t.slice(8, 10) + '/' + t.slice(5, 7) + '/' + t.slice(0, 4) : '—'; }
  function novoId(prefixo) {
    return prefixo + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function quem(autor) {
    autor = obj(autor);
    return { por: email(autor.por), nome: txt(autor.nome), em: txt(autor.em) || new Date().toISOString() };
  }
  function ts(autor) { var n = Number(obj(autor).ts); return isFinite(n) && n > 0 ? n : Date.now(); }

  /* ---- leitura segura do que está gravado no estudo --------------------- */
  function doEstudo(study) {
    var g = obj(obj(study).gq);
    return { inspecoes: lista(g.inspecoes), declaracao: g.declaracao && typeof g.declaracao === 'object' ? g.declaracao : null };
  }

  /* ---- 1. plano ---------------------------------------------------------- */
  /* dados: {tipo, fase, escopo, prevista, inspetor}. Devolve a inspeção nova ou
     lança o erro em português, para o formulário mostrar. */
  function planejar(dados, autor) {
    dados = obj(dados);
    var tipo = txt(dados.tipo) || 'estudo';
    if (!TIPOS[tipo]) throw new Error('Tipo de inspeção desconhecido.');
    var fase = txt(dados.fase);
    if (tipo === 'estudo' && !FASES[fase]) throw new Error('Escolha a fase do estudo que será inspecionada.');
    if (tipo !== 'estudo' && fase && !FASES[fase]) fase = 'outra';
    var prevista = txt(dados.prevista);
    if (prevista && !dataValida(prevista)) throw new Error('A data prevista não está no formato de data.');
    var escopo = txt(dados.escopo);
    if (tipo !== 'estudo' && !escopo) throw new Error('Diga o que será inspecionado (a instalação ou o processo).');
    if (fase === 'outra' && !escopo) throw new Error('Diga qual é a fase inspecionada.');
    return {
      id: novoId('gq'),
      tipo: tipo,
      fase: fase || null,
      escopo: escopo,
      prevista: prevista || null,
      inspetor: txt(dados.inspetor),
      planejadaPor: quem(autor),
      achados: [],
      _ts: ts(autor)
    };
  }

  /* ---- 2. registro ------------------------------------------------------- */
  /* dados: {data, relatoDE, relatoGerencia, resumo}. Muda a inspeção no lugar e
     a devolve. A data do relato pode vir depois (completar). */
  function realizar(insp, dados, autor, hoje) {
    dados = obj(dados);
    if (!insp || insp.cancelada) throw new Error('Esta inspeção foi cancelada.');
    var d = txt(dados.data), rde = txt(dados.relatoDE), rge = txt(dados.relatoGerencia);
    hoje = txt(hoje);
    if (!dataValida(d)) throw new Error('Informe a data em que a inspeção foi feita.');
    if (hoje && d > hoje) throw new Error('A data da inspeção ainda não chegou.');
    [[rde, 'ao Diretor de Estudo'], [rge, 'à gerência']].forEach(function (p) {
      if (!p[0]) return;
      if (!dataValida(p[0])) throw new Error('A data do relato ' + p[1] + ' não está no formato de data.');
      if (p[0] < d) throw new Error('O relato ' + p[1] + ' não pode ser antes da inspeção.');
      if (hoje && p[0] > hoje) throw new Error('A data do relato ' + p[1] + ' ainda não chegou.');
    });
    /* Corrigir uma inspeção já feita guarda o registro anterior inteiro (o
       resumo também): antes só as datas antigas iam para a trilha e o resumo
       anterior se perdia. */
    if (insp.realizada) {
      insp.realizadaAnteriores = Array.isArray(insp.realizadaAnteriores) ? insp.realizadaAnteriores : [];
      insp.realizadaAnteriores.push({ realizada: JSON.parse(JSON.stringify(insp.realizada)), relatoDE: insp.relatoDE || null,
        relatoGerencia: insp.relatoGerencia || null, ateTs: ts(autor) });
    }
    insp.realizada = { data: d, resumo: txt(dados.resumo), registradaPor: quem(autor) };
    insp.relatoDE = rde || null;
    insp.relatoGerencia = rge || null;
    insp._ts = ts(autor);
    return insp;
  }

  function cancelar(insp, motivo, autor) {
    if (!insp) throw new Error('Inspeção não encontrada.');
    if (insp.realizada) throw new Error('Inspeção já realizada não se cancela; registre um achado ou uma correção.');
    var m = txt(motivo);
    if (!m) throw new Error('O motivo do cancelamento é obrigatório.');
    insp.cancelada = { motivo: m, por: quem(autor) };
    insp._ts = ts(autor);
    return insp;
  }

  function novoAchado(insp, dados, autor) {
    dados = obj(dados);
    if (!insp || insp.cancelada) throw new Error('Esta inspeção foi cancelada.');
    if (!insp.realizada) throw new Error('Registre primeiro que a inspeção foi feita.');
    var desc = txt(dados.descricao);
    if (!desc) throw new Error('Descreva o achado.');
    var g = txt(dados.gravidade) || 'menor';
    if (!GRAVIDADES[g]) throw new Error('Gravidade desconhecida.');
    if (!Array.isArray(insp.achados)) insp.achados = [];
    var n = insp.achados.reduce(function (m, a) { return Math.max(m, Number(a && a.n) || 0); }, 0) + 1;
    var a = { id: novoId('ac'), n: n, descricao: desc, gravidade: g, requisito: txt(dados.requisito),
      registradoPor: quem(autor), _ts: ts(autor) };
    insp.achados.push(a);
    insp._ts = ts(autor);
    return a;
  }

  /* Resposta do Diretor de Estudo (ou de quem ele indicar): o que foi feito. */
  function responder(achado, dados, autor) {
    dados = obj(dados);
    if (!achado) throw new Error('Achado não encontrado.');
    if (achado.encerrado) throw new Error('Este achado já foi encerrado pela GQ.');
    var r = txt(dados.texto);
    if (!r) throw new Error('Escreva a resposta ao achado.');
    achado.resposta = { texto: r, acao: txt(dados.acao), por: quem(autor) };
    achado._ts = ts(autor);
    return achado;
  }

  /* A GQ confere a resposta e encerra. Sem resposta, encerra só com motivo. */
  function encerrar(achado, comentario, autor) {
    if (!achado) throw new Error('Achado não encontrado.');
    if (achado.encerrado) throw new Error('Este achado já foi encerrado.');
    var c = txt(comentario);
    if (!achado.resposta && !c) throw new Error('Sem resposta do Diretor de Estudo, o encerramento pede um comentário.');
    achado.encerrado = { comentario: c, por: quem(autor) };
    achado._ts = ts(autor);
    return achado;
  }

  /* Reabrir: o encerramento não some. Vai para `reaberturas`, com o motivo e
     quem reabriu, e o achado volta a pedir resposta e encerramento. */
  function reabrir(achado, motivo, autor) {
    if (!achado) throw new Error('Achado não encontrado.');
    if (!achado.encerrado) throw new Error('Este achado não está encerrado.');
    var m = txt(motivo);
    if (!m) throw new Error('Escreva o motivo para reabrir o achado.');
    if (!Array.isArray(achado.reaberturas)) achado.reaberturas = [];
    achado.reaberturas.push({ motivo: m, encerramento: achado.encerrado, por: quem(autor) });
    achado.encerrado = null;
    achado._ts = ts(autor);
    return achado;
  }

  function achar(gq, inspId, achadoId) {
    var i = lista(obj(gq).inspecoes).filter(function (x) { return x.id === inspId; })[0] || null;
    if (!achadoId) return i;
    return i ? (lista(i.achados).filter(function (a) { return a.id === achadoId; })[0] || null) : null;
  }

  /* ---- estado e resumo --------------------------------------------------- */
  function estado(insp, hoje) {
    if (!insp) return null;
    if (insp.cancelada) return 'cancelada';
    if (insp.realizada) return (insp.relatoDE && insp.relatoGerencia) ? 'relatada' : 'realizada';
    hoje = txt(hoje);
    return (insp.prevista && hoje && insp.prevista < hoje) ? 'atrasada' : 'planejada';
  }
  function abertos(insp) {
    return lista(insp && insp.achados).filter(function (a) { return !a.encerrado; });
  }
  function rotuloFase(insp) {
    if (!insp) return '';
    if (insp.fase === 'outra' || (!insp.fase && insp.escopo)) return insp.escopo || FASES.outra;
    return FASES[insp.fase] || insp.escopo || '';
  }
  /* Ordem de leitura: pela data feita, senão pela prevista; sem data, no fim. */
  function ordenar(insps) {
    function chave(i) { return (i.realizada && i.realizada.data) || i.prevista || '9999-99-99'; }
    return lista(insps).slice().sort(function (a, b) {
      var x = chave(a), y = chave(b);
      return x < y ? -1 : x > y ? 1 : String(a.id).localeCompare(String(b.id));
    });
  }
  function resumo(gq, hoje) {
    var r = { total: 0, planejadas: 0, atrasadas: 0, realizadas: 0, semRelato: 0, canceladas: 0, achadosAbertos: 0, achados: 0 };
    lista(obj(gq).inspecoes).forEach(function (i) {
      var e = estado(i, hoje);
      if (e === 'cancelada') { r.canceladas++; return; }
      r.total++;
      if (e === 'planejada') r.planejadas++;
      else if (e === 'atrasada') { r.planejadas++; r.atrasadas++; }
      else { r.realizadas++; if (e === 'realizada') r.semRelato++; }
      r.achados += lista(i.achados).length;
      r.achadosAbertos += abertos(i).length;
    });
    return r;
  }

  /* Quem conduz o estudo não deveria inspecioná-lo. Compara o e-mail do
     responsável do estudo (autorEmail, capturado na criação) com o de quem
     registrou a inspeção. */
  function semIndependencia(study, pessoa) { return !!conduz(study, pessoa); }
  /* O que a pessoa fez no estudo, ou '' para quem não o conduz. */
  function conduz(study, pessoa) {
    var s = obj(study), p = email(pessoa && (pessoa.por || pessoa));
    if (!p) return '';
    var eq = obj(s.equipe), pv = obj(s.protocoloVivo);
    if (email(obj(eq.responsavel).email) === p) return 'é responsável pelo estudo';
    if (email(s.autorEmail) === p) return 'criou o estudo';
    if (email(pv.aprovadoPor) === p) return 'aprovou o protocolo';
    if (email(obj(s.finalizacao).por) === p) return 'finalizou o estudo';
    var ass = lista(s.avaliacoes).some(function (a) { var c = obj(obj(a).carimbo); return email(obj(c.assinatura).por || c.rubricaPor) === p; });
    return ass ? 'assinou avaliação do estudo' : '';
  }

  /* ---- 3. declaração ----------------------------------------------------- */
  /* O conteúdo que a assinatura cobre: o estudo e cada inspeção realizada, com
     tipo, fase, data e as duas datas de relato. Achados e respostas ficam no
     registro da GQ; a declaração não os lista (é o que a BPL pede). */
  function linhasDeclaracao(gq) {
    return ordenar(lista(obj(gq).inspecoes).filter(function (i) { return i.realizada && !i.cancelada; }))
      .map(function (i) {
        return { id: i.id, tipo: i.tipo, tipoRotulo: TIPOS[i.tipo] || i.tipo, fase: rotuloFase(i),
          data: i.realizada.data, relatoDE: i.relatoDE || null, relatoGerencia: i.relatoGerencia || null };
      });
  }
  function conteudoDeclaracao(study, gq) {
    study = obj(study);
    return { estudo: study.id || null, codigo: study.codigo || null,
      inspecoes: linhasDeclaracao(gq).map(function (l) {
        return { id: l.id, tipo: l.tipo, fase: l.fase, data: l.data, relatoDE: l.relatoDE, relatoGerencia: l.relatoGerencia };
      }) };
  }

  /* O que impede a declaração de ser assinada (bloqueios) e o que convém olhar
     antes (avisos). A tela mostra os dois; quem decide assinar é a pessoa. */
  function conferirDeclaracao(study, gq, hoje) {
    var bloqueios = [], avisos = [];
    var ins = lista(obj(gq).inspecoes).filter(function (i) { return !i.cancelada; });
    var feitas = ins.filter(function (i) { return i.realizada; });
    if (!feitas.length) bloqueios.push('Nenhuma inspeção realizada ainda.');
    feitas.forEach(function (i) {
      var nome = rotuloFase(i) + ' (' + br(i.realizada.data) + ')';
      if (!i.relatoDE) bloqueios.push(nome + ': falta a data do relato ao Diretor de Estudo.');
      if (!i.relatoGerencia) bloqueios.push(nome + ': falta a data do relato à gerência.');
      var ab = abertos(i);
      if (ab.length) avisos.push(nome + ': ' + ab.length + (ab.length === 1 ? ' achado em aberto.' : ' achados em aberto.'));
      if (semIndependencia(study, i.realizada.registradaPor)) avisos.push(nome + ': registrada pelo responsável do estudo — a GQ precisa ser independente de quem conduz o estudo.');
    });
    var hojeT = txt(hoje);
    ins.filter(function (i) { return !i.realizada; }).forEach(function (i) {
      avisos.push(rotuloFase(i) + ': planejada' + (i.prevista ? ' para ' + br(i.prevista) : '') +
        (i.prevista && hojeT && i.prevista < hojeT ? ', a data passou' : '') + ' e ainda não realizada.');
    });
    if (feitas.length && !feitas.some(function (i) { return i.tipo === 'estudo' && i.fase === 'relatorio'; })) {
      bloqueios.push('Falta a auditoria do relatório final e dos dados brutos: é ela que permite à GQ confirmar que o relatório reflete os dados brutos.');
    }
    return { pronta: !bloqueios.length, bloqueios: bloqueios, avisos: avisos };
  }

  /* Texto da declaração, em português, pronto para o relatório e para imprimir. */
  function textoDeclaracao(study, gq) {
    study = obj(study);
    var cod = txt(study.codigo) || txt(study.id) || 'sem código';
    var linhas = linhasDeclaracao(gq);
    /* Sem inspeção realizada o texto não afirma inspeção (testadores 26/12, E8). */
    if (!linhas.length) return 'DECLARAÇÃO DA GARANTIA DA QUALIDADE — RASCUNHO\n\nEstudo: ' + cod +
      (txt(study.descricao) ? ' — ' + txt(study.descricao) : '') + '\n\n' +
      'Nenhuma inspeção da Unidade de Garantia da Qualidade foi realizada neste estudo até agora. Esta declaração não pode ser emitida.\n';
    var t = 'DECLARAÇÃO DA GARANTIA DA QUALIDADE\n\nEstudo: ' + cod +
      (txt(study.descricao) ? ' — ' + txt(study.descricao) : '') + '\n\n' +
      'Este estudo foi inspecionado pela Unidade de Garantia da Qualidade de acordo com os Princípios das Boas Práticas de Laboratório. ' +
      'As inspeções, as fases inspecionadas e as datas em que os resultados foram relatados ao Diretor de Estudo e à gerência estão abaixo.\n\n';
    linhas.forEach(function (l, k) {
      t += (k + 1) + '. ' + l.tipoRotulo + ' — ' + l.fase + '\n' +
        '   Inspeção: ' + br(l.data) + ' · Relatado ao Diretor de Estudo: ' + br(l.relatoDE) +
        ' · Relatado à gerência: ' + br(l.relatoGerencia) + '\n';
    });
    t += '\nA Garantia da Qualidade declara que o relatório final descreve com exatidão os métodos e os procedimentos do estudo ' +
      'e reflete os dados brutos.\n';
    return t;
  }

  /* ---- mescla entre aparelhos -------------------------------------------- */
  function maisNovo(a, b) {
    if (!a) return b; if (!b) return a;
    var ta = Number(a._ts) || 0, tb = Number(b._ts) || 0;
    return ta > tb ? a : b; /* empate: o segundo (a nuvem, como no app) */
  }
  function porId(la, ca, juntar) {
    var m = {}, ordem = [];
    lista(ca).forEach(function (x) { if (!x.id) return; if (!m[x.id]) ordem.push(x.id); m[x.id] = x; });
    lista(la).forEach(function (x) {
      if (!x.id) return;
      if (!m[x.id]) { ordem.push(x.id); m[x.id] = x; } else m[x.id] = juntar(x, m[x.id]);
    });
    return ordem.map(function (id) { return m[id]; });
  }
  function emDe(x) { return (x && x.por && x.por.em) || ''; }
  function juntarAchado(l, c) {
    var v = maisNovo(l, c), o = {}, k;
    for (k in v) o[k] = v[k];
    /* resposta e encerramento são registros: não somem porque o outro lado é mais novo */
    if (!o.resposta && (l.resposta || c.resposta)) o.resposta = (l.resposta || c.resposta);
    /* reaberturas: junta as dos dois lados; o encerramento que vale é o mais
       recente, e só se nenhuma reabertura veio depois dele */
    var vistas = {}, reab = [];
    lista(l.reaberturas).concat(lista(c.reaberturas)).forEach(function (r) {
      var k = emDe(r) + '|' + txt(r && r.motivo);
      if (!vistas[k]) { vistas[k] = 1; reab.push(r); }
    });
    reab.sort(function (a, b) { return emDe(a) < emDe(b) ? -1 : emDe(a) > emDe(b) ? 1 : 0; });
    if (reab.length) o.reaberturas = reab; else delete o.reaberturas;
    var enc = [l.encerrado, c.encerrado].filter(Boolean)
      .sort(function (a, b) { return emDe(a) < emDe(b) ? 1 : emDe(a) > emDe(b) ? -1 : 0; })[0] || null;
    var ultReab = reab.length ? emDe(reab[reab.length - 1]) : '';
    o.encerrado = enc && (!ultReab || emDe(enc) > ultReab) ? enc : null;
    if (!o.encerrado) delete o.encerrado;
    return o;
  }
  function juntarInspecao(l, c) {
    var v = maisNovo(l, c), o = {}, k;
    for (k in v) o[k] = v[k];
    if (!o.realizada && (l.realizada || c.realizada)) o.realizada = (l.realizada || c.realizada);
    if (!o.cancelada && (l.cancelada || c.cancelada)) o.cancelada = (l.cancelada || c.cancelada);
    ['relatoDE', 'relatoGerencia'].forEach(function (f) { if (!o[f] && (l[f] || c[f])) o[f] = l[f] || c[f]; });
    o.achados = porId(l.achados, c.achados, juntarAchado);
    /* Histórico de correções da inspeção: soma os dois lados, sem repetir. */
    var ant = [], vistos = {};
    [].concat(l.realizadaAnteriores || [], c.realizadaAnteriores || []).forEach(function (x) {
      var k = JSON.stringify(x); if (!vistos[k]) { vistos[k] = 1; ant.push(x); }
    });
    if (ant.length) o.realizadaAnteriores = ant.sort(function (a, b) { return (a.ateTs || 0) - (b.ateTs || 0); });
    return o;
  }
  /* la: o deste aparelho; ca: o da nuvem. */
  function merge(la, ca) {
    if (!la && !ca) return undefined;
    la = obj(la); ca = obj(ca);
    var out = { inspecoes: porId(la.inspecoes, ca.inspecoes, juntarInspecao) };
    var d = maisNovo(la.declaracao || null, ca.declaracao || null);
    if (d) out.declaracao = d;
    return out;
  }

  var API = {
    VERSAO: VERSAO, TIPOS: TIPOS, FASES: FASES, GRAVIDADES: GRAVIDADES, ESTADOS: ESTADOS,
    doEstudo: doEstudo, planejar: planejar, realizar: realizar, cancelar: cancelar,
    novoAchado: novoAchado, responder: responder, encerrar: encerrar, reabrir: reabrir, achar: achar,
    estado: estado, abertos: abertos, rotuloFase: rotuloFase, ordenar: ordenar, resumo: resumo,
    semIndependencia: semIndependencia, conduz: conduz, linhasDeclaracao: linhasDeclaracao,
    conteudoDeclaracao: conteudoDeclaracao, conferirDeclaracao: conferirDeclaracao,
    textoDeclaracao: textoDeclaracao, merge: merge, dataBR: br
  };
  root.GqCore = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
