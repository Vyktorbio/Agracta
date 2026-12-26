/* eventos-app.js — liga os eventos formais ao app SEM mexer no app.js
 *
 * O app.js continua exatamente como era: cada ação crítica ainda grava a sua
 * linha em `study.audit` pelo mesmo logStudyAuditInObject. Este módulo só
 * ESCUTA essa chamada e, depois que ela terminou, grava AO LADO um evento
 * formal (vendor/eventos-core.js) num armazenamento próprio do aparelho.
 *
 * CINCO GARANTIAS, porque o objetivo é não estragar o que funciona:
 *
 * 1. O ORIGINAL RODA PRIMEIRO E SEMPRE. A trilha de sempre é gravada antes
 *    de qualquer coisa daqui, e o valor de retorno é o dela.
 * 2. FALHA AQUI NÃO SOBE. Todo o trabalho deste módulo está em try/catch; um
 *    evento recusado ou um armazenamento cheio vira aviso no console, nunca
 *    erro na tela de quem está finalizando um estudo.
 * 3. ARMAZENAMENTO SEPARADO. Os eventos ficam num IndexedDB próprio
 *    (`agracta-eventos`), fora do objeto `data` e do localStorage — o
 *    localStorage tem teto de ~5 milhões de caracteres e é dele que o save do
 *    app depende; os eventos não disputam esse espaço. Não entram no save nem
 *    no merge do app. A gravação é assíncrona e enfileirada, e a tela nunca
 *    espera.
 * 5. NUVEM POR FORA DA FILA. Com sessão e rede, os eventos vão para
 *    workspaces/agracta/eventos — coleção só-de-acréscimo, em que o servidor
 *    recalcula o SHA-256 e recusa id que não bata (firestore.rules). O envio
 *    roda fora da fila local e com tempo limite: rede ruim atrasa a nuvem,
 *    nunca a gravação no aparelho. Os eventos de outros aparelhos descem e
 *    só entram depois de conferido o hash de cada um.
 * 4. DESLIGÁVEL. `localStorage['agracta-eventos-off']='1'` e o módulo não
 *    instala nada. Sem os motores carregados, também não.
 *
 * Mapeamento (ação da trilha → evento):
 *   Finalização do Estudo           → estudo.finalizado   (rubrica: hash do desenho)
 *   Reabertura do Estudo            → estudo.reaberto     (rubrica: reautenticação por senha)
 *   Aprovação do protocolo          → protocolo.aprovado
 *   Emenda ao protocolo             → protocolo.emendado  (de→para: versões)
 *   edição de avaliação ASSINADA    → observacao.corrigida, uma por célula alterada
 *   qualquer outra ação             → nada (continua só na trilha)
 */
(function (root) {
  'use strict';
  var CHAVE_OFF = 'agracta-eventos-off';
  var CHAVE_DISP = 'agracta-dispositivo';

  function txt(v) { return v == null ? '' : String(v).trim(); }
  function ls() { try { return root.localStorage || null; } catch (e) { return null; } }
  function aviso(msg, e) { try { console.warn('[eventos] ' + msg, e || ''); } catch (x) {} }

  function desligado() {
    var s = ls();
    try { return !!(s && s.getItem(CHAVE_OFF) === '1'); } catch (e) { return false; }
  }

  /* ---- armazenamento próprio (IndexedDB) --------------------------------
     Um registro por estudo: { estudo, eventos:[...] }. Tudo enfileirado numa
     promessa só, para duas ações seguidas não lerem o mesmo registro velho. */
  var DB = 'agracta-eventos', STORE = 'registros', _db = null, _fila = Promise.resolve();
  function abrir() {
    if (_db) return _db;
    _db = new Promise(function (res, rej) {
      var idb = root.indexedDB;
      if (!idb) { rej(new Error('sem IndexedDB')); return; }
      var rq = idb.open(DB, 1);
      rq.onupgradeneeded = function () {
        var db = rq.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'estudo' });
      };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
    });
    _db.catch(function () { _db = null; });
    return _db;
  }
  function tx(modo, fn) {
    return abrir().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(STORE, modo), st = t.objectStore(STORE), out;
        fn(st, function (v) { out = v; });
        t.oncomplete = function () { res(out); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error || new Error('transação abortada')); };
      });
    });
  }
  function lerFicha(chaveEstudo) {
    return tx('readonly', function (st, fim) {
      var rq = st.get(chaveEstudo);
      rq.onsuccess = function () {
        var r = rq.result || {};
        fim({ estudo: chaveEstudo, eventos: (r.eventos || []).slice(), enviados: (r.enviados || []).slice() });
      };
    });
  }
  function lerRegistro(chaveEstudo) { return lerFicha(chaveEstudo).then(function (f) { return f.eventos; }); }
  /* `enviados`: ids que já estão na nuvem. Fica na mesma ficha do estudo. */
  function gravarFicha(f) {
    return tx('readwrite', function (st) { st.put({ estudo: f.estudo, eventos: f.eventos, enviados: f.enviados || [] }); });
  }
  function lerTudo() {
    return tx('readonly', function (st, fim) {
      var rq = st.getAll();
      rq.onsuccess = function () {
        var o = {}; (rq.result || []).forEach(function (r) { o[r.estudo] = r.eventos; }); fim(o);
      };
    });
  }
  function lerFichas() {
    return tx('readonly', function (st, fim) {
      var rq = st.getAll();
      rq.onsuccess = function () {
        fim((rq.result || []).map(function (r) { return { estudo: r.estudo, eventos: r.eventos || [], enviados: r.enviados || [] }; }));
      };
    });
  }
  function enfileirar(fn) {
    var p = _fila.then(fn);
    _fila = p.catch(function () {});
    return p;
  }

  function dispositivo() {
    var s = ls(); if (!s) return null;
    try {
      var d = s.getItem(CHAVE_DISP);
      if (!d) {
        d = 'disp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        s.setItem(CHAVE_DISP, d);
      }
      return d;
    } catch (e) { return null; }
  }

  /* ---- contexto do app (lido, nunca escrito) ------------------------------ */
  function qidDoEstudo(study) {
    var d = root.data; if (!d || !study) return null;
    for (var k in d) {
      if (!Object.prototype.hasOwnProperty.call(d, k) || k.indexOf('__') === 0) continue;
      var q = d[k];
      if (q && Array.isArray(q.estudos) && q.estudos.some(function (s) { return s === study || (s && s.id === study.id); })) return k;
    }
    return null;
  }
  function autor() {
    var u = root._authUser, nome = '';
    try { nome = typeof root._currentUserName === 'function' ? String(root._currentUserName() || '') : ''; } catch (e) {}
    /* Mesma regra da trilha: sem nome conhecido fica "Não identificado", que é
       a verdade — e o evento não se perde por isso. */
    /* Papel: o do cadastro (papeis-app.js). Sem o módulo, fica sem papel — e o
       evento nasce com aviso, como antes dos papéis existirem. */
    var papel = null;
    try { papel = root.AgractaPapeis ? root.AgractaPapeis.papel() : null; } catch (e) {}
    return { email: (u && u.email) || null, nome: nome.trim() || 'Não identificado', papel: papel || null };
  }
  /* O papel que a tabela do laboratório exige para a ação, NO MOMENTO do ato.
     Vai gravado no evento: a tabela pode mudar depois, e o evento continua
     dizendo o que valia quando ele nasceu. */
  var ACAO_DO_TIPO = { 'estudo.finalizado': 'finalizar', 'estudo.reaberto': 'reabrir',
    'protocolo.aprovado': 'aprovar', 'protocolo.emendado': 'emendar', 'observacao.corrigida': 'corrigir' };
  function papelExigido(tipo, ctxAcao) {
    var acao = ACAO_DO_TIPO[tipo];
    if (!acao || !root.AgractaPapeis) return null;
    try { return root.AgractaPapeis.exigido(acao, ctxAcao) || null; } catch (e) { return null; }
  }
  function contexto() {
    return { autor: autor(), organizacao: null, dispositivo: dispositivo(),
             fuso: root.AGRACTA_TIME_ZONE || null };
  }

  function parcelaCanonica(p) {
    p = String(p == null ? '' : p);
    return /R\d+$/.test(p) ? p : p + 'R1';
  }
  function valorCanonico(v) {
    var n = root.ObservacaoCore.numero(v);
    if (n !== null) return n;
    v = String(v == null ? '' : v).trim();
    return v === '' ? null : v;
  }

  /* A rubrica do evento aponta para a assinatura do estudo. A assinatura
     SHA-256 (assinatura-core.js) já é 'sha256:<hash>' e entra como está — é o
     que liga o evento formal à assinatura que o app confere. Rubrica desenhada
     antiga (imagem) entra pelo hash, nunca a imagem. */
  function rubricaDe(o) {
    var r = o && o.rubrica;
    if (!r) return 'rubrica-no-estudo';
    r = String(r);
    return r.indexOf('sha256:') === 0 ? r : 'sha256:' + root.EventosCore.sha256(r);
  }

  /* ---- tradução: linha da trilha → pedidos de evento ---------------------- */
  function pedidos(study, action, details, extra, qid) {
    var O = root.ObservacaoCore, kEst = O.chaveEstudo(qid, study.id), E = root.EventosCore;
    var ent = { tipo: 'estudo', id: kEst };
    extra = extra || {};
    switch (action) {
      case 'Finalização do Estudo': {
        var fin = study.finalizacao || {};
        return [{ tipo: 'estudo.finalizado', dados: { entidade: ent,
          rubrica: rubricaDe(fin),
          detalhe: { nResultados: fin.nResultados != null ? fin.nResultados : null,
                     assinatura: (fin.assinatura && fin.assinatura.hash) || null } } }];
      }
      case 'Reabertura do Estudo': {
        var ant = (study.finalizacoesAnteriores || []).slice(-1)[0] || {};
        var m = ant.motivo || (/Motivo: "([^"]*)"/.exec(String(details || '')) || [])[1];
        return [{ tipo: 'estudo.reaberto', dados: { entidade: ent, motivo: m, rubrica: 'reautenticacao-senha' } }];
      }
      case 'Aprovação do protocolo':
        var pv = study.protocoloVivo || {};
        return [{ tipo: 'protocolo.aprovado', dados: { entidade: ent, rubrica: rubricaDe(pv),
          detalhe: { assinatura: (pv.assinatura && pv.assinatura.hash) || null } } }];
      case 'Emenda ao protocolo': {
        var v = /versão (\d+) → (\d+)/.exec(String(details || ''));
        return [{ tipo: 'protocolo.emendado', dados: { entidade: ent, motivo: extra.motivo,
          de: { versao: v ? +v[1] : null }, para: { versao: v ? +v[2] : null },
          detalhe: { emenda: extra.emenda || null, texto: String(details || '') } } }];
      }
    }
    /* Exclusão com motivo vira evento formal (testes de estatística 26/12, item
       30): a linha da trilha do estudo some junto com o estudo excluído. */
    if ((action === 'Remoção de Estudo' || action === 'Remoção de Avaliação' || action === 'Remoção de Aplicação') && extra.motivo) {
      var tipoE = action === 'Remoção de Estudo' ? 'estudo' : (action === 'Remoção de Avaliação' ? 'avaliacao' : 'aplicacao');
      return [{ tipo: 'registro.excluido', dados: {
        entidade: tipoE === 'estudo' ? ent : { tipo: tipoE, id: kEst + '|' + txt(extra.alvo) },
        motivo: extra.motivo, detalhe: { texto: String(details || '') } } }];
    }
    /* Edição de avaliação assinada: só existe motivo quando houve reabertura. */
    var reab = root._avReopen;
    if (extra.motivo && Array.isArray(extra.mudancas) && reab && reab.avid && (!extra.avid || extra.avid === reab.avid)) {
      return extra.mudancas.map(function (c) {
        return { tipo: 'observacao.corrigida', ctxAcao: { proprio: !!reab.proprio }, dados: {
          entidade: { tipo: 'observacao', id: O.idObservacao({ qid: qid, sid: study.id, avaliacao: reab.avid,
            parcela: parcelaCanonica(c.parcela), variavel: c.variavel }) },
          motivo: extra.motivo, de: valorCanonico(c.de), para: valorCanonico(c.para) } };
      }).filter(function (p) { return p.dados.de !== p.dados.para; });
    }
    return [];
  }

  /* Os pedidos são montados NA HORA da chamada (o _avReopen e a finalização
     são lidos agora, antes de o app limpá-los); só a gravação é adiada. */
  function registrar(study, action, details, extra) {
    if (!study || !study.id) return Promise.resolve(0);
    var qid = qidDoEstudo(study);
    var ps = pedidos(study, action, details, extra, qid);
    if (!ps.length) return Promise.resolve(0);
    var O = root.ObservacaoCore, E = root.EventosCore, kEst = O.chaveEstudo(qid, study.id), ctx = contexto();
    ctx.em = new Date().toISOString();
    return enfileirar(function () {
      return lerFicha(kEst).then(function (f) {
        var n = 0;
        ps.forEach(function (p) {
          var ctxP = ctx, ex = papelExigido(p.tipo, p.ctxAcao);
          if (ex && ctx.autor && ctx.autor.papel) ctxP = Object.assign({}, ctx, { papelExigido: ex });
          try { f.eventos = E.anexar(f.eventos, p.tipo, p.dados, ctxP).registro; n++; }
          catch (e) { aviso('evento ' + p.tipo + ' não registrado: ' + (e && e.message), e); }
        });
        return n ? gravarFicha(f).then(function () { return n; }) : 0;
      }).catch(function (e) { aviso('evento não gravado (a trilha foi gravada normalmente)', e); return 0; });
    }).then(function (n) {
      if (n) agendarEnvio();
      return n;
    });
  }

  /* ---- trilha antiga --------------------------------------------------------
     O que aconteceu antes de existir evento formal está só no study.audit.
     Entram as ações CRÍTICAS (não lembrete de agenda nem dose editada), e só o
     que é anterior ao primeiro evento formal não-legado do estudo — o que veio
     depois já tem o seu evento, e importar de novo duplicaria. Os ids são
     determinísticos: importar duas vezes dá o mesmo registro. */
  var CRITICAS = { 'Finalização do Estudo': 1, 'Reabertura do Estudo': 1, 'Aprovação do protocolo': 1, 'Emenda ao protocolo': 1 };
  function importarLegado(study) {
    if (!study || !study.id) return Promise.resolve(0);
    var O = root.ObservacaoCore, E = root.EventosCore, qid = qidDoEstudo(study), kEst = O.chaveEstudo(qid, study.id);
    var audit = (Array.isArray(study.audit) ? study.audit : []).filter(function (a) { return a && CRITICAS[a.action]; });
    if (!audit.length) return Promise.resolve(0);
    return enfileirar(function () {
      return lerFicha(kEst).then(function (f) {
        var corte = f.eventos.filter(function (e) { return !e.legado; })
          .map(function (e) { return Date.parse(e.em) || Infinity; })
          .reduce(function (a, b) { return Math.min(a, b); }, Infinity);
        /* Folga de 2 min: a linha da trilha de sempre é gravada um instante
           ANTES do evento formal da mesma ação — sem a folga, ela entraria de
           novo como legado. */
        var antes = audit.filter(function (a) {
          var t = Number(a.ts) || Date.parse(a.iso || '') || 0;
          return t > 0 && t < corte - 120000;
        });
        if (!antes.length) return 0;
        /* Sem dispositivo: a trilha antiga não é de aparelho nenhum, e o id
           tem de sair igual em qualquer aparelho que a importe — senão dois
           aparelhos geram dois eventos para o mesmo fato. */
        var leg = E.deTrilhaLegada(antes, { estudo: kEst, organizacao: null, dispositivo: null });
        var ja = {}; f.eventos.forEach(function (e) { ja[e.id] = 1; });
        var novos = leg.filter(function (e) { return !ja[e.id]; });
        if (!novos.length) return 0;
        f.eventos = E.merge(f.eventos, novos);
        return gravarFicha(f).then(function () { return novos.length; });
      });
    }).then(function (n) { if (n) agendarEnvio(); return n; },
            function (e) { aviso('trilha antiga não importada', e); return 0; });
  }

  /* ---- nuvem ---------------------------------------------------------------
     Usa a mesma conexão que o firebase-sync.js abriu. Sem Firebase iniciado,
     sem sessão ou sem rede, simplesmente não sincroniza agora. */
  var COLECAO = 'workspaces/agracta/eventos', LIMITE_MS = 20000;
  var _sinc = null, _estado = { ultimoEnvio: null, ultimaLeitura: null, ultimoErro: null, pendentes: null, rejeitados: 0 };
  function nuvem() {
    try {
      var fb = root.firebase;
      if (!fb || !fb.apps || !fb.apps.length) return null;
      var u = fb.auth().currentUser;
      if (!u || !u.email) return null;
      if (root.navigator && root.navigator.onLine === false) return null;
      return { db: fb.firestore(), email: String(u.email).toLowerCase(), fb: fb };
    } catch (e) { return null; }
  }
  function comLimite(p) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { rej(new Error('tempo esgotado')); }, LIMITE_MS);
      p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); });
    });
  }
  function documento(ev, estudo, n) {
    return { schema: 1, estudo: estudo, tipo: ev.tipo, json: root.EventosCore.serializar(ev),
             enviadoPor: n.email, recebidoEm: n.fb.firestore.FieldValue.serverTimestamp() };
  }
  /* Um evento só entra se o conteúdo confere com o id — o mesmo teste que o
     servidor fez ao aceitar; aqui ele protege contra cópia adulterada. */
  function eventoDaNuvem(id, d) {
    var E = root.EventosCore;
    if (!d || typeof d.json !== 'string' || typeof d.estudo !== 'string') return null;
    if (id !== 'ev:' + E.sha256(d.json)) return null;
    var ev; try { ev = JSON.parse(d.json); } catch (e) { return null; }
    ev.id = id;
    if (E.idDe(ev) !== id || E.validar(ev).erros.length) return null;
    /* O autor está DENTRO do json, escrito pelo aparelho; quem enviou é o que o
       servidor conferiu (enviadoPor == e-mail da sessão). Um evento novo cujo
       autor não é quem o enviou — técnico registrando finalização em nome do
       diretor — não entra. Os eventos `legado` vêm da conversão da trilha
       antiga, de autores diversos, e já não contam papel. */
    if (!ev.legado) {
      var autor = String((ev.autor && ev.autor.email) || '').trim().toLowerCase();
      var envio = String(d.enviadoPor || '').trim().toLowerCase();
      if (!autor || autor !== envio) return null;
    }
    return ev;
  }
  function enviarUm(n, ev, estudo) {
    var ref = n.db.doc(COLECAO + '/' + ev.id);
    return comLimite(ref.set(documento(ev, estudo, n))).then(function () { return true; }, function (e) {
      /* Já existe (ex.: a confirmação do envio anterior se perdeu): a regra
         recusa regravar. Confere se o que está lá é este mesmo evento. */
      return comLimite(ref.get()).then(function (snap) {
        if (snap.exists && snap.data().json === root.EventosCore.serializar(ev)) return true;
        throw e;
      });
    });
  }
  function enviar(n) {
    return enfileirar(lerFichas).then(function (fichas) {
      var ok = {}, pend = 0, seq = Promise.resolve();
      fichas.forEach(function (f) {
        var ja = {}; f.enviados.forEach(function (id) { ja[id] = 1; });
        f.eventos.forEach(function (ev) {
          if (ja[ev.id] || ev.legado) return;
          /* Evento de outra pessoa (aparelho compartilhado) espera a sessão dela:
             enviado por esta, os outros aparelhos o recusariam. */
          var dono = String((ev.autor && ev.autor.email) || '').trim().toLowerCase();
          if (dono && n.email && dono !== String(n.email).trim().toLowerCase()) return;
          pend++;
          seq = seq.then(function () {
            return enviarUm(n, ev, f.estudo).then(function () {
              (ok[f.estudo] = ok[f.estudo] || []).push(ev.id); pend--;
            }, function (e) { _estado.ultimoErro = { em: new Date().toISOString(), codigo: (e && (e.code || e.message)) || 'erro' }; });
          });
        });
      });
      return seq.then(function () {
        _estado.pendentes = pend;
        if (!Object.keys(ok).length) return 0;
        _estado.ultimoEnvio = new Date().toISOString();
        return enfileirar(function () {
          return Promise.all(Object.keys(ok).map(function (k) {
            return lerFicha(k).then(function (f) {
              f.enviados = Array.from(new Set(f.enviados.concat(ok[k])));
              return gravarFicha(f);
            });
          }));
        }).then(function () { return Object.keys(ok).reduce(function (a, k) { return a + ok[k].length; }, 0); });
      });
    });
  }
  /* LEITURA INCREMENTAL. Antes cada rodada baixava a coleção INTEIRA (todos
     os eventos de todos os estudos), e a tela da trilha pedia uma rodada a cada
     abertura: a cota de leitura ia embora com o tempo de uso. Agora o aparelho
     guarda até onde já leu (`recebidoEm`, a hora do servidor) e pede só o que
     chegou depois — com 10 min de folga; o merge descarta o repetido. Sem
     cursor, ou com a base local vazia (aparelho novo, dados limpos), lê tudo. */
  var CHAVE_CURSOR = 'agracta-eventos-cursor:', FOLGA_MS = 600000;
  function cursorLer(n) {
    var s = ls(); try { var v = s && Number(s.getItem(CHAVE_CURSOR + n.email)); return isFinite(v) && v > 0 ? v : 0; } catch (e) { return 0; }
  }
  function cursorGravar(n, ms) {
    var s = ls(); try { if (s && ms > cursorLer(n)) s.setItem(CHAVE_CURSOR + n.email, String(ms)); } catch (e) {}
  }
  function msDe(t) {
    try { if (t && typeof t.toMillis === 'function') return t.toMillis(); } catch (e) {}
    if (typeof t === 'number') return t;
    return (t && typeof t.seconds === 'number') ? t.seconds * 1000 : 0;
  }
  function consulta(n) {
    var cur = cursorLer(n);
    var col = n.db.collection(COLECAO);
    if (!cur) return Promise.resolve(col);
    return enfileirar(lerFichas).then(function (fs) {
      if (!fs.length) return col;
      var T = n.fb.firestore.Timestamp;
      var desde = Math.max(0, cur - FOLGA_MS);
      return col.where('recebidoEm', '>', T ? T.fromMillis(desde) : new Date(desde)).orderBy('recebidoEm');
    }, function () { return col; });
  }
  function receber(n) {
    return consulta(n).then(function (q) { return comLimite(q.get()); }).then(function (snap) {
      var porEstudo = {}, rej = 0, maior = 0;
      snap.forEach(function (d) {
        var dd = d.data(), ev = eventoDaNuvem(d.id, dd);
        var t = msDe(dd && dd.recebidoEm); if (t > maior) maior = t;
        if (!ev) { rej++; return; }
        (porEstudo[dd.estudo] = porEstudo[dd.estudo] || []).push(ev);
      });
      _estado.rejeitados = rej;
      if (rej) aviso(rej + (rej===1?' evento da nuvem recusado:':' eventos da nuvem recusados:')+' conteúdo não confere com o id, ou autor diferente de quem enviou');
      return enfileirar(function () {
        return Promise.all(Object.keys(porEstudo).map(function (k) {
          return lerFicha(k).then(function (f) {
            var antes = f.eventos.length;
            f.eventos = root.EventosCore.merge(f.eventos, porEstudo[k]);
            f.enviados = Array.from(new Set(f.enviados.concat(porEstudo[k].map(function (e) { return e.id; }))));
            return gravarFicha(f).then(function () { return f.eventos.length - antes; });
          });
        }));
      }).then(function (ns) {
        if (maior) cursorGravar(n, maior);
        _estado.ultimaLeitura = new Date().toISOString();
        return ns.reduce(function (a, b) { return a + b; }, 0);
      });
    });
  }
  /* Envia o que falta e baixa o que outros aparelhos gravaram. Uma rodada por
     vez; pedir de novo durante uma rodada devolve a mesma promessa. */
  function sincronizar(op) {
    op = op || {};
    if (_sinc) return _sinc;
    var n = nuvem();
    if (!n) return Promise.resolve({ enviados: 0, recebidos: 0, semNuvem: true });
    _sinc = enviar(n).then(function (env) {
      if (op.soEnviar) return { enviados: env, recebidos: 0 };
      return receber(n).then(function (rec) { return { enviados: env, recebidos: rec }; });
    }).catch(function (e) {
      _estado.ultimoErro = { em: new Date().toISOString(), codigo: (e && (e.code || e.message)) || 'erro' };
      aviso('sincronização dos eventos adiada', e);
      return { enviados: 0, recebidos: 0, erro: _estado.ultimoErro };
    }).then(function (r) { _sinc = null; return r; });
    return _sinc;
  }
  var _timerEnvio = null;
  function agendarEnvio() {
    if (_timerEnvio) return;
    _timerEnvio = setTimeout(function () { _timerEnvio = null; sincronizar({ soEnviar: true }); }, 1500);
  }
  /* O Firebase carrega depois deste arquivo: espera ele subir e a sessão
     abrir, e sincroniza a cada login e a cada volta da rede. */
  function ligarNuvem(tentativa) {
    tentativa = tentativa || 0;
    var fb = root.firebase;
    if (!fb || !fb.apps || !fb.apps.length) {
      if (tentativa < 24) setTimeout(function () { ligarNuvem(tentativa + 1); }, 5000);
      return;
    }
    try { fb.auth().onAuthStateChanged(function (u) { if (u) sincronizar(); }); } catch (e) { aviso('sem sessão do Firebase', e); }
    try { root.addEventListener('online', function () { sincronizar(); }); } catch (e) {}
  }

  /* ---- instalação ---------------------------------------------------------- */
  function instalar() {
    if (desligado()) return false;
    if (!root.EventosCore || !root.ObservacaoCore) { aviso('motores ausentes; nada instalado'); return false; }
    var orig = root.logStudyAuditInObject;
    if (typeof orig !== 'function' || orig.__eventos) return false;
    var envolto = function (study, action, details, extra) {
      var ret = orig.apply(this, arguments);           /* 1. o de sempre, primeiro */
      try { registrar(study, action, details, extra); } /* 2. o evento, ao lado, sem esperar */
      catch (e) { aviso('falha ao registrar evento (a trilha foi gravada normalmente)', e); }
      return ret;
    };
    envolto.__eventos = true;
    envolto.original = orig;
    root.logStudyAuditInObject = envolto;
    try { setTimeout(function () { ligarNuvem(0); }, 0); } catch (e) {}
    return true;
  }

  /* Consultas devolvem promessa. `ocioso()` resolve quando a fila esvazia. */
  var api = {
    instalar: instalar,
    registro: function (qid, sid) { return enfileirar(function () { return lerRegistro(root.ObservacaoCore.chaveEstudo(qid, sid)); }); },
    verificar: function (qid, sid) { return api.registro(qid, sid).then(function (r) { return root.EventosCore.verificar(r); }); },
    exportar: function () { return enfileirar(lerTudo); },
    /* Para a tela da trilha: eventos + quais já estão na nuvem. */
    ficha: function (qid, sid) { return enfileirar(function () { return lerFicha(root.ObservacaoCore.chaveEstudo(qid, sid)); }); },
    importarLegado: importarLegado,
    qidDoEstudo: qidDoEstudo,
    sincronizar: sincronizar,
    estado: function () { return JSON.parse(JSON.stringify(_estado)); },
    ocioso: function () { return _fila; }
  };
  root.AgractaEventos = api;
  instalar();
})(typeof window !== 'undefined' ? window : this);
