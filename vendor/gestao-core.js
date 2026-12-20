/* ============================================================================
   GestaoCore — painel de gestão do trabalho e tarefas por pessoa
   ----------------------------------------------------------------------------
   Pedido de uso (14/12/2026): "Tem que ser algo pensado para quem administra o
   trabalho e os ensaios, pois o Estudos e resultados mostra só ensaios". Plano
   aprovado em 15/12/2026, SEM carga da equipe: o painel mostra quem é o
   responsável por cada coisa e filtra por pessoa, mas não conta nem compara o
   volume de trabalho de cada um.

   O QUE MORA ONDE
   - Responsável do estudo: `study.equipe = {responsavel:{email,nome}, em, por,
     porNome}`. Vai com o estudo (coleção `estudos`), sem coleção nova.
   - Quem faz cada aplicação ou avaliação planejada: `study.atribuicoes[chave]`,
     com a MESMA chave das dispensas da agenda (`eval#<id>` ou `apl:<n>`).
     Tirar a atribuição grava `para:''` (não apaga a chave): assim a mescla
     entre aparelhos sabe que alguém tirou, em vez de trazer a antiga de volta.
   - Tarefa avulsa (sem ser aplicação nem avaliação): coleção global `tarefas`,
     um documento por tarefa, como as fichas de equipamento. Tarefa não se
     apaga: conclui ou cancela, com quem e quando no histórico dela.

   QUEM PODE (decisões aprovadas em 15/12/2026)
   - Ver o painel e atribuir para outra pessoa: supervisor ou acima.
   - Técnico pega para si uma tarefa sem dono e cria tarefa para si mesmo.
   - Concluir uma tarefa avulsa: quem é o dono dela, ou supervisor ou acima.
   Fixo aqui, fora da tabela de papéis: a tabela do banco (politica/papeis) só
   aceita as sete ações dela, e nada disto muda o que o banco deixa gravar.

   O MOTOR NÃO GRAVA. Sem DOM e sem Firestore: recebe o estado, devolve listas.
   A tela (modulos/gestao-trabalho.js) monta a entrada e grava.
   ============================================================================ */
(function (root) {
  'use strict';
  var VERSAO = '1.0.0';
  var NIVEL = { tecnico: 1, supervisor: 2, diretor: 3, admin: 4 };
  var HIST_MAX = 40;

  function txt(v) { return v == null ? '' : String(v).trim(); }
  function email(v) { var e = txt(v).toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : ''; }
  function nivel(p) { return NIVEL[txt(p).toLowerCase()] || 1; }
  function podeVerPainel(papel) { return nivel(papel) >= NIVEL.supervisor; }
  function podeAtribuir(papel) { return nivel(papel) >= NIVEL.supervisor; }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function emMs(v) { var t = Date.parse(txt(v)); return isNaN(t) ? 0 : t; }

  /* Datas como 'AAAA-MM-DD'. A diferença em dias não depende de fuso. */
  function isoOk(s) { return /^\d{4}-\d{2}-\d{2}$/.test(txt(s)); }
  function dias(de, ate) {
    if (!isoOk(de) || !isoOk(ate)) return null;
    return Math.round((Date.parse(ate + 'T00:00:00Z') - Date.parse(de + 'T00:00:00Z')) / 864e5);
  }

  /* A mesma chave de _agEvKey (modulos/estudo-agenda-base.js). */
  function chaveEvento(ev) {
    if (!ev) return '';
    return (ev.type === 'eval' && ev.id != null && ev.id !== '') ? ('eval#' + ev.id) : (ev.type + ':' + ev.idx);
  }

  function autorOk(a) {
    a = a || {};
    return { por: email(a.por), nome: txt(a.nome), em: txt(a.em) || new Date().toISOString() };
  }

  /* ---- responsável do estudo -------------------------------------------- */
  function responsavel(study) {
    var e = study && obj(study.equipe) && obj(study.equipe.responsavel) ? study.equipe.responsavel : null;
    if (!e || !email(e.email)) return null;
    return { email: email(e.email), nome: txt(e.nome) };
  }
  /* Grava no estudo. `para` vazio tira o responsável. Devolve o texto da trilha. */
  function definirResponsavel(study, para, paraNome, autor) {
    var a = autorOk(autor), antes = responsavel(study), e = email(para);
    study.equipe = { responsavel: e ? { email: e, nome: txt(paraNome) } : null, em: a.em, por: a.por, porNome: a.nome };
    var de = antes ? (antes.nome || antes.email) : '';
    var pra = e ? (txt(paraNome) || e) : '';
    if (!e) return 'Responsável retirado' + (de ? ' (era ' + de + ')' : '') + '.';
    return 'Responsável pelo estudo: ' + pra + (de && antes.email !== e ? ' (antes: ' + de + ')' : '') + '.';
  }
  /* Quem criou o estudo, para "usar o autor" nos estudos antigos. */
  function autorDoEstudo(study) {
    var e = email(study && study.autorEmail);
    return e ? { email: e, nome: txt(study.autor) } : null;
  }

  /* ---- atribuição de aplicação/avaliação -------------------------------- */
  function atribuicao(study, chave) {
    var m = study && obj(study.atribuicoes) ? study.atribuicoes : null;
    var a = m && obj(m[chave]) ? m[chave] : null;
    if (!a || !email(a.para)) return null;
    return { email: email(a.para), nome: txt(a.paraNome), em: txt(a.em), por: email(a.por), porNome: txt(a.porNome) };
  }
  function atribuir(study, chave, para, paraNome, autor, rotulo) {
    if (!chave) return '';
    var a = autorOk(autor), antes = atribuicao(study, chave), e = email(para);
    if (!obj(study.atribuicoes)) study.atribuicoes = {};
    study.atribuicoes[chave] = { para: e, paraNome: e ? txt(paraNome) : '', em: a.em, por: a.por, porNome: a.nome };
    var r = txt(rotulo) || chave;
    var de = antes ? (antes.nome || antes.email) : '';
    if (!e) return r + ': atribuição retirada' + (de ? ' (era ' + de + ')' : '') + '.';
    var ehPropria = a.por && a.por === e;
    return r + ': ' + (ehPropria && !de ? 'assumida por ' : 'atribuída a ') + (txt(paraNome) || e) +
      (de && antes.email !== e ? ' (antes: ' + de + ')' : '') + '.';
  }
  /* Quem faz: a atribuição; sem ela, o responsável do estudo; sem os dois, ninguém. */
  function donoDoEvento(study, chave) {
    var a = atribuicao(study, chave);
    if (a) return { email: a.email, nome: a.nome, origem: 'atribuido' };
    var r = responsavel(study);
    if (r) return { email: r.email, nome: r.nome, origem: 'responsavel' };
    return { email: '', nome: '', origem: '' };
  }

  /* ---- mescla entre aparelhos ------------------------------------------- */
  /* O estudo se junta campo a campo pela edição mais nova (_mergeStudy), e o
     mapa inteiro iria do lado vencedor: duas pessoas atribuindo eventos
     diferentes ao mesmo tempo perdiam uma das duas. Aqui vale chave a chave. */
  function juntarEquipe(a, b) {
    if (!obj(a)) return obj(b) ? b : (a || b || null);
    if (!obj(b)) return a;
    return emMs(a.em) > emMs(b.em) ? a : b;
  }
  function juntarAtribuicoes(a, b) {
    a = obj(a) ? a : {}; b = obj(b) ? b : {};
    var out = {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (k) {
      if (out[k]) return;
      var x = obj(a[k]) ? a[k] : null, y = obj(b[k]) ? b[k] : null;
      if (!x || !y) { out[k] = x || y; if (!out[k]) delete out[k]; return; }
      out[k] = emMs(x.em) > emMs(y.em) ? x : y;
    });
    return out;
  }

  /* ---- tarefa avulsa ----------------------------------------------------- */
  var SITUACOES = ['aberta', 'concluida', 'cancelada'];
  function novoId(agora) {
    return 't' + Number(agora || Date.now()).toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function _hist(t, acao, autor, extra) {
    if (!Array.isArray(t.hist)) t.hist = [];
    var h = { acao: acao, em: autor.em, por: autor.por, nome: autor.nome };
    if (extra) Object.keys(extra).forEach(function (k) { if (extra[k] != null && extra[k] !== '') h[k] = extra[k]; });
    t.hist.push(h);
    if (t.hist.length > HIST_MAX) t.hist = t.hist.slice(t.hist.length - HIST_MAX);
  }
  function _carimbar(t, autor, agora) {
    t._ts = Math.max(Number(agora) || 0, (Number(t._ts) || 0) + 1);
    t.atualizadaEm = autor.em;
  }
  function validarTarefa(c) {
    var erros = [];
    if (!txt(c && c.titulo)) erros.push('Escreva o que é para fazer.');
    if (txt(c && c.titulo).length > 160) erros.push('O título passa de 160 letras.');
    if (c && txt(c.prazo) && !isoOk(c.prazo)) erros.push('Prazo inválido.');
    return erros;
  }
  function novaTarefa(c, autor, agora) {
    var a = autorOk(autor), t = {
      id: novoId(agora), titulo: txt(c.titulo).slice(0, 160), prazo: isoOk(c.prazo) ? txt(c.prazo) : '',
      para: email(c.para), paraNome: email(c.para) ? txt(c.paraNome) : '',
      qid: txt(c.qid), sid: txt(c.sid), obs: txt(c.obs).slice(0, 600),
      situacao: 'aberta', criadaEm: a.em, criadaPor: a.por, criadaPorNome: a.nome
    };
    _hist(t, 'criada', a, { para: t.para });
    _carimbar(t, a, agora);
    return t;
  }
  function reatribuirTarefa(t, para, paraNome, autor, agora) {
    var a = autorOk(autor), e = email(para);
    var de = t.para;
    t.para = e; t.paraNome = e ? txt(paraNome) : '';
    _hist(t, e ? (a.por === e && !de ? 'pegou' : 'atribuida') : 'sem dono', a, { para: e, de: de });
    _carimbar(t, a, agora);
    return t;
  }
  function concluirTarefa(t, autor, agora, obs) {
    var a = autorOk(autor);
    t.situacao = 'concluida'; t.concluidaEm = a.em; t.concluidaPor = a.por; t.concluidaPorNome = a.nome;
    _hist(t, 'concluida', a, { obs: txt(obs).slice(0, 300) });
    _carimbar(t, a, agora);
    return t;
  }
  function reabrirTarefa(t, autor, agora) {
    var a = autorOk(autor);
    t.situacao = 'aberta'; delete t.concluidaEm; delete t.concluidaPor; delete t.concluidaPorNome;
    delete t.canceladaEm; delete t.canceladaPor; delete t.motivoCancelamento;
    _hist(t, 'reaberta', a);
    _carimbar(t, a, agora);
    return t;
  }
  function cancelarTarefa(t, autor, agora, motivo) {
    var a = autorOk(autor);
    t.situacao = 'cancelada'; t.canceladaEm = a.em; t.canceladaPor = a.por; t.motivoCancelamento = txt(motivo).slice(0, 300);
    _hist(t, 'cancelada', a, { obs: t.motivoCancelamento });
    _carimbar(t, a, agora);
    return t;
  }
  /* Quem pode mexer na tarefa. `eu` = e-mail da sessão; `papel` = papel dela. */
  function podeConcluir(t, eu, papel) {
    eu = email(eu);
    return podeAtribuir(papel) || (!!eu && (email(t && t.para) === eu || (!email(t && t.para) && email(t && t.criadaPor) === eu)));
  }
  function podeCancelar(t, eu, papel) {
    eu = email(eu);
    return podeAtribuir(papel) || (!!eu && email(t && t.criadaPor) === eu);
  }
  function podePegar(t, eu) { return !!email(eu) && !email(t && t.para) && txt(t && t.situacao) === 'aberta'; }

  /* Duas cópias da mesma tarefa: a edição mais nova vence; o histórico das duas
     se une (ninguém perde o registro de quem fez o quê). */
  function juntarTarefa(a, b) {
    if (!obj(a)) return obj(b) ? b : null;
    if (!obj(b)) return a;
    var novo = (Number(a._ts) || 0) > (Number(b._ts) || 0) ? a : b, velho = novo === a ? b : a;
    var out = {}; Object.keys(novo).forEach(function (k) { out[k] = novo[k]; });
    var vistos = {}, hist = [];
    [velho.hist, novo.hist].forEach(function (l) {
      (Array.isArray(l) ? l : []).forEach(function (h) {
        if (!obj(h)) return;
        var k = txt(h.em) + '|' + txt(h.acao) + '|' + txt(h.por) + '|' + txt(h.para);
        if (vistos[k]) return; vistos[k] = 1; hist.push(h);
      });
    });
    hist.sort(function (x, y) { return emMs(x.em) - emMs(y.em); });
    out.hist = hist.slice(Math.max(0, hist.length - HIST_MAX));
    return out;
  }
  function juntarTarefas(local, nuvem, tsLocal, tsNuvem) {
    local = obj(local) ? local : {}; nuvem = obj(nuvem) ? nuvem : {};
    tsLocal = obj(tsLocal) ? tsLocal : {}; tsNuvem = obj(tsNuvem) ? tsNuvem : {};
    var map = {}, ts = {};
    Object.keys(local).concat(Object.keys(nuvem)).forEach(function (id) {
      if (map[id]) return;
      var j = juntarTarefa(local[id], nuvem[id]);
      if (!j) return;
      map[id] = j;
      ts[id] = Math.max(Number(tsLocal[id]) || 0, Number(tsNuvem[id]) || 0, Number(j._ts) || 0);
    });
    return { map: map, ts: ts };
  }

  /* ---- o trabalho: entrada → itens --------------------------------------
     entrada = {
       estudos: [{ qid, quadra, localId, local, lab, sid, codigo, nome,
                   responsavel:{email,nome}|null, protocoloAprovado,
                   eventos:[{ chave, tipo:'apl'|'aval', iso, rotulo, realizada,
                              dispensado, dono:{email,nome,origem} }] }],
       tarefas: [tarefa avulsa] }
     Um item é uma coisa por fazer, com data e dono. */
  function itens(entrada, hoje, opts) {
    opts = opts || {};
    var out = [], porSid = {};
    ((entrada && entrada.estudos) || []).forEach(function (e) {
      porSid[e.qid + '|' + e.sid] = e;
      (e.eventos || []).forEach(function (ev) {
        if (ev.realizada) return;
        if (ev.dispensado && !opts.comDispensados) return;
        out.push({
          origem: 'estudo', tipo: ev.tipo, iso: ev.iso, diff: dias(hoje, ev.iso), rotulo: ev.rotulo,
          qid: e.qid, quadra: e.quadra, localId: e.localId, local: e.local, lab: !!e.lab,
          sid: e.sid, estudo: e.codigo || e.nome || '', chave: ev.chave,
          dono: ev.dono || { email: '', nome: '', origem: '' }, dispensado: !!ev.dispensado
        });
      });
    });
    ((entrada && entrada.tarefas) || []).forEach(function (t) {
      if (!t || t.situacao !== 'aberta') return;
      var e = porSid[t.qid + '|' + t.sid] || null;
      out.push({
        origem: 'avulsa', tipo: 'avulsa', iso: isoOk(t.prazo) ? t.prazo : '', diff: isoOk(t.prazo) ? dias(hoje, t.prazo) : null,
        rotulo: t.titulo, qid: t.qid || (e && e.qid) || '', quadra: e ? e.quadra : (t.quadra || ''),
        localId: e ? e.localId : '', local: e ? e.local : '', lab: e ? !!e.lab : false,
        sid: t.sid || '', estudo: e ? (e.codigo || e.nome || '') : '', tarefaId: t.id,
        dono: email(t.para) ? { email: email(t.para), nome: txt(t.paraNome), origem: 'atribuido' } : { email: '', nome: '', origem: '' }
      });
    });
    out.sort(ordemItem);
    return out;
  }
  /* Com data antes; sem data no fim; empate: avulsa depois. */
  function ordemItem(a, b) {
    var x = a.iso || '9999-99-99', y = b.iso || '9999-99-99';
    if (x !== y) return x < y ? -1 : 1;
    if (a.origem !== b.origem) return a.origem === 'estudo' ? -1 : 1;
    return txt(a.estudo + a.rotulo).localeCompare(txt(b.estudo + b.rotulo), 'pt-BR');
  }

  /* filtros = { pessoa: ''|e-mail|'__sem', localId: '', tipoQuadra: ''|'campo'|'lab' } */
  function passaFiltro(it, f) {
    f = f || {};
    if (f.pessoa === '__sem' && it.dono && it.dono.email) return false;
    if (f.pessoa && f.pessoa !== '__sem' && (!it.dono || it.dono.email !== email(f.pessoa))) return false;
    if (f.localId && it.localId !== f.localId) return false;
    if (f.tipoQuadra === 'lab' && !it.lab) return false;
    if (f.tipoQuadra === 'campo' && (it.lab || (it.origem === 'avulsa' && !it.qid))) return false;
    return true;
  }
  function estudoPassa(e, f) {
    f = f || {};
    if (f.localId && e.localId !== f.localId) return false;
    if (f.tipoQuadra === 'lab' && !e.lab) return false;
    if (f.tipoQuadra === 'campo' && e.lab) return false;
    if (f.pessoa === '__sem') return !e.responsavel;
    if (f.pessoa) {
      var p = email(f.pessoa);
      if (e.responsavel && e.responsavel.email === p) return true;
      return (e.eventos || []).some(function (ev) { return !ev.realizada && ev.dono && ev.dono.email === p; });
    }
    return true;
  }

  /* As coisas de uma pessoa: o que é dela, até `ate` dias à frente (atrasado sempre). */
  function minhas(entrada, eu, hoje, ate) {
    eu = email(eu); if (!eu) return [];
    var lim = ate == null ? 7 : ate;
    return itens(entrada, hoje).filter(function (it) {
      return it.dono && it.dono.email === eu && (it.diff == null || it.diff <= lim);
    });
  }
  /* O que ninguém pegou: sem atribuição e sem responsável no estudo. */
  function semDono(entrada, hoje, ate) {
    var lim = ate == null ? 7 : ate;
    return itens(entrada, hoje).filter(function (it) {
      return !(it.dono && it.dono.email) && (it.diff == null || it.diff <= lim);
    });
  }

  /* ---- o painel ---------------------------------------------------------
     Quatro blocos (plano aprovado): resumo, prazos, andamento e pendências. */
  function painel(entrada, hoje, filtros, opts) {
    opts = opts || {}; filtros = filtros || {};
    var janela = Number(opts.dias) > 0 ? Number(opts.dias) : 14;
    var todos = itens(entrada, hoje).filter(function (it) { return passaFiltro(it, filtros); });
    var estudos = ((entrada && entrada.estudos) || []).filter(function (e) { return estudoPassa(e, filtros); });

    var prazos = todos.filter(function (it) { return it.diff != null && it.diff <= janela; });
    var semData = todos.filter(function (it) { return it.diff == null; });
    var atrasados = todos.filter(function (it) { return it.diff != null && it.diff < 0; });

    var andamento = estudos.map(function (e) {
      var evs = e.eventos || [], ap = evs.filter(function (v) { return v.tipo === 'apl'; }), av = evs.filter(function (v) { return v.tipo === 'aval'; });
      var pend = evs.filter(function (v) { return !v.realizada && !v.dispensado && isoOk(v.iso); })
        .sort(function (a, b) { return a.iso < b.iso ? -1 : (a.iso > b.iso ? 1 : 0); });
      var atr = pend.filter(function (v) { return dias(hoje, v.iso) < 0; }).length;
      var tudoFeito = evs.length > 0 && evs.every(function (v) { return v.realizada; });
      return {
        qid: e.qid, sid: e.sid, estudo: e.codigo || e.nome || '', quadra: e.quadra, local: e.local, lab: !!e.lab,
        responsavel: e.responsavel || null,
        aplFeitas: ap.filter(function (v) { return v.realizada; }).length, aplTotal: ap.length,
        avFeitas: av.filter(function (v) { return v.realizada; }).length, avTotal: av.length,
        atrasados: atr, proximo: pend.length ? { iso: pend[0].iso, rotulo: pend[0].rotulo } : null,
        situacao: tudoFeito ? 'finalizar' : (atr ? 'atrasado' : 'em dia')
      };
    }).sort(function (a, b) {
      var o = { atrasado: 0, finalizar: 1, 'em dia': 2 };
      if (o[a.situacao] !== o[b.situacao]) return o[a.situacao] - o[b.situacao];
      var x = a.proximo ? a.proximo.iso : '9999', y = b.proximo ? b.proximo.iso : '9999';
      return x < y ? -1 : (x > y ? 1 : a.estudo.localeCompare(b.estudo, 'pt-BR'));
    });

    var pend = [];
    estudos.forEach(function (e) {
      var rot = e.codigo || e.nome || 'Estudo sem código';
      if (!e.responsavel) pend.push({ tipo: 'sem-responsavel', texto: rot + ': sem responsável', qid: e.qid, sid: e.sid });
      var evs = e.eventos || [];
      if (evs.length && evs.every(function (v) { return v.realizada; }))
        pend.push({ tipo: 'finalizar', texto: rot + ': tudo registrado, falta finalizar', qid: e.qid, sid: e.sid });
      if (!e.protocoloAprovado) {
        var perto = evs.some(function (v) { return v.realizada || (isoOk(v.iso) && dias(hoje, v.iso) <= 7); });
        if (perto) pend.push({ tipo: 'protocolo', texto: rot + ': protocolo ainda não aprovado', qid: e.qid, sid: e.sid });
      }
    });
    atrasados.forEach(function (it) {
      if (it.dono && it.dono.email) return;
      pend.push({ tipo: 'atrasado-sem-dono', texto: (it.estudo ? it.estudo + ': ' : '') + it.rotulo + ' atrasada, sem dono',
        qid: it.qid, sid: it.sid, chave: it.chave, tarefaId: it.tarefaId });
    });
    var ordemP = { 'atrasado-sem-dono': 0, 'sem-responsavel': 1, protocolo: 2, finalizar: 3 };
    pend.sort(function (a, b) { return ordemP[a.tipo] - ordemP[b.tipo] || a.texto.localeCompare(b.texto, 'pt-BR'); });

    return {
      resumo: {
        ativos: estudos.length,
        atrasados: atrasados.length,
        hoje: todos.filter(function (it) { return it.diff === 0; }).length,
        proximos: todos.filter(function (it) { return it.diff != null && it.diff > 0 && it.diff <= janela; }).length,
        semDono: todos.filter(function (it) { return !(it.dono && it.dono.email) && (it.diff == null || it.diff <= janela); }).length,
        semResponsavel: estudos.filter(function (e) { return !e.responsavel; }).length,
        tarefasAbertas: todos.filter(function (it) { return it.origem === 'avulsa'; }).length
      },
      prazos: prazos, semData: semData, andamento: andamento, pendencias: pend, janela: janela
    };
  }

  /* Pessoas para escolher: o cadastro de membros e quem já aparece no trabalho. */
  function pessoas(membros, entrada) {
    var m = {};
    function por(e, nome, extra) {
      e = email(e); if (!e) return;
      if (!m[e]) m[e] = { email: e, nome: '', papel: '', ativo: true };
      if (!m[e].nome && txt(nome)) m[e].nome = txt(nome);
      if (extra) Object.keys(extra).forEach(function (k) { if (extra[k] != null) m[e][k] = extra[k]; });
    }
    (Array.isArray(membros) ? membros : []).forEach(function (x) {
      if (!x) return;
      por(x.email, x.nome, { papel: txt(x.papel), ativo: x.active !== false && x.ativo !== false });
    });
    ((entrada && entrada.estudos) || []).forEach(function (e) {
      if (e.responsavel) por(e.responsavel.email, e.responsavel.nome);
      (e.eventos || []).forEach(function (v) { if (v.dono && v.dono.origem === 'atribuido') por(v.dono.email, v.dono.nome); });
    });
    ((entrada && entrada.tarefas) || []).forEach(function (t) { por(t.para, t.paraNome); });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) {
      if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
      return (a.nome || a.email).localeCompare(b.nome || b.email, 'pt-BR');
    });
  }

  var API = {
    VERSAO: VERSAO, SITUACOES: SITUACOES,
    podeVerPainel: podeVerPainel, podeAtribuir: podeAtribuir, dias: dias, chaveEvento: chaveEvento,
    responsavel: responsavel, definirResponsavel: definirResponsavel, autorDoEstudo: autorDoEstudo,
    atribuicao: atribuicao, atribuir: atribuir, donoDoEvento: donoDoEvento,
    juntarEquipe: juntarEquipe, juntarAtribuicoes: juntarAtribuicoes,
    validarTarefa: validarTarefa, novaTarefa: novaTarefa, reatribuirTarefa: reatribuirTarefa,
    concluirTarefa: concluirTarefa, reabrirTarefa: reabrirTarefa, cancelarTarefa: cancelarTarefa,
    podeConcluir: podeConcluir, podeCancelar: podeCancelar, podePegar: podePegar,
    juntarTarefa: juntarTarefa, juntarTarefas: juntarTarefas,
    itens: itens, passaFiltro: passaFiltro, minhas: minhas, semDono: semDono, painel: painel, pessoas: pessoas
  };
  root.GestaoCore = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
