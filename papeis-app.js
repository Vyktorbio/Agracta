/* papeis-app.js — liga os papéis (vendor/papeis-core.js) ao app
 *
 * Três coisas, sem reescrever o app.js:
 *
 *   1. SABE O PAPEL DE QUEM ESTÁ LOGADO E A TABELA EM VIGOR. Escuta o próprio
 *      cadastro (members/{email}.papel) e a tabela (politica/papeis) no banco.
 *      Mudou no Painel Admin, vale na hora. Sem rede, vale o último lido neste
 *      aparelho; nunca lido, técnico com a tabela padrão.
 *
 *   2. AVISA ANTES DE TENTAR. AgractaPapeis.exigir('finalizar') é chamado no
 *      começo de cada ação crítica do app.js. Isso importa mais do que parece:
 *      o banco recusa a gravação de quem não pode, e uma gravação recusada
 *      volta a ser tentada a cada sincronização — o aparelho ficaria preso.
 *      A tela barra antes, e diz o que a ação pede.
 *
 *   3. DÁ AO ADMINISTRADOR AS DUAS ESCOLHAS NO PAINEL ADMIN: o papel de cada
 *      pessoa (na linha dela, na lista de contas) e a tabela "quem pode o quê".
 *
 * Sem o motor, as ações críticas aguardam a verificação de acesso.
 */
(function (w) {
  'use strict';
  var ROOT = 'workspaces/agracta';
  var CACHE = 'agracta-papel-cache';
  var ADMINS = { 'machadovictorchaves@gmail.com': 1 };
  var estado = { email: '', papel: null, gq: false, politica: null, unsubM: null, unsubP: null };

  function core() { return w.PapeisCore; }
  function db() {
    try { if (w.firebase && w.firebase.apps && w.firebase.apps.length) return w.firebase.firestore(); } catch (e) {}
    return null;
  }
  function emailAtual() {
    var u = w._authUser;
    return String((u && u.email) || '').trim().toLowerCase();
  }
  function toast(t) { if (typeof w._stxToast === 'function') w._stxToast(t); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---- cache neste aparelho (trabalho offline) ---------------------------- */
  function lerCache() {
    try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (e) { return null; }
  }
  function gravarCache() {
    try {
      localStorage.setItem(CACHE, JSON.stringify({ email: estado.email, papel: estado.papel, gq: estado.gq, politica: estado.politica }));
    } catch (e) {}
  }

  /* ---- 1. papel e tabela em vigor ----------------------------------------- */
  function papelDoCadastro(p) {
    var normalizado=core().normalizarPapel(p);
    return normalizado==='admin'?'tecnico':normalizado;
  }
  function papel() {
    var C = core(), e = emailAtual();
    if (!C) return null;
    if (Object.prototype.hasOwnProperty.call(ADMINS,e)) return 'admin';
    if (e && estado.email === e && estado.papel) return papelDoCadastro(estado.papel);
    var c = lerCache();
    if (e && c && c.email === e) return papelDoCadastro(c.papel);
    return 'tecnico';
  }
  function politica() {
    var C = core();
    if (!C) return null;
    var e = emailAtual();
    if (e && e === estado.email && estado.politica) return C.normalizarPolitica(estado.politica);
    var c = lerCache();
    return C.normalizarPolitica(e && c && c.email === e && c.politica);
  }

  function vigiar() {
    var e = emailAtual(), d = db();
    if (e === estado.email && (!e || estado.unsubM)) return;
    /* Invalida inclusive entregas já enfileiradas (A → B → A). */
    var sessao = {};
    estado.sessao = sessao;
    function atual() { return estado.sessao === sessao && emailAtual() === e; }
    try { if (estado.unsubM) estado.unsubM(); } catch (x) {}
    try { if (estado.unsubP) estado.unsubP(); } catch (x) {}
    estado.email = e; estado.papel = null; estado.gq = false; estado.politica = null;
    estado.unsubM = estado.unsubP = null;
    if (!e || !d) return;
    var c = lerCache();
    if (c && c.email === e) { estado.papel = c.papel; estado.gq = c.gq === true; estado.politica = c.politica; }
    /* Sem rede, o Firestore responde do cache local — e um documento que nunca
       foi baixado chega como exists=false. Isso não é "o cadastro diz técnico":
       é "não sei". Tratar como técnico sobrescrevia o papel guardado no aparelho
       e a pessoa perdia, offline, o que podia fazer online. Só o servidor
       (fromCache=false) decide que o cadastro não existe. */
    function doCache(doc) { return !!(doc && doc.metadata && doc.metadata.fromCache); }
    estado.unsubM = d.doc(ROOT).collection('members').doc(e).onSnapshot(function (doc) {
      if (!atual() || (!(doc && doc.exists) && doCache(doc))) return;
      var m = (doc && doc.exists) ? (doc.data() || {}) : {};
      estado.papel = m.papel || 'tecnico'; estado.gq = m.gq === true;
      gravarCache();
    }, function () { /* sem leitura: fica o último conhecido */ });
    estado.unsubP = d.doc(ROOT).collection('politica').doc('papeis').onSnapshot(function (doc) {
      if (!atual() || (!(doc && doc.exists) && doCache(doc))) return;
      estado.politica = (doc && doc.exists) ? (doc.data() || {}) : {};
      gravarCache();
      pintarPolitica();
    }, function () {});
  }
  /* O login acontece em firebase-sync.js; aqui só se percebe que mudou. */
  setInterval(vigiar, 2000);
  if (typeof w.addEventListener === 'function') w.addEventListener('focus', vigiar);

  function permite(acao, ctx) {
    var C = core();
    if (!C) return { ok: false, papel: null, exige: null, motivo: 'Não foi possível verificar seu papel. Reabra o aplicativo.' };
    return C.pode(papel(), acao, politica(), ctx);
  }
  function exigido(acao, ctx) {
    var C = core();
    return C ? C.exigido(acao, politica(), ctx) : null;
  }
  /* Para o app.js: true segue, false já avisou a pessoa. */
  function exigir(acao, ctx) {
    var r;
    try { r = permite(acao, ctx); } catch (e) { w.alert('Não foi possível verificar seu papel.'); return false; }
    if (r.ok) return true;
    w.alert(r.motivo + '\n\nOs papéis são definidos pelo administrador, no Painel Admin.');
    return false;
  }

  /* Reabrir com o papel guardado neste aparelho, já trocado no Painel Admin,
     deixava o estudo reaberto só na tela e finalizado na nuvem (validação
     23/12, OBS-M/DESV-02). Para estas ações o papel é lido no servidor antes.
     Sem servidor não segue: a senha também só é conferida na nuvem. */
  function conferirNoServidor(acao, ctx) {
    var e = emailAtual(), d = db();
    if (Object.prototype.hasOwnProperty.call(ADMINS, e)) return Promise.resolve(exigir(acao, ctx));
    if (!e || !d) { w.alert('Sem conexão com a nuvem para conferir seu papel. Tente de novo com internet.'); return Promise.resolve(false); }
    var ref = d.doc(ROOT);
    return Promise.all([
      ref.collection('members').doc(e).get({ source: 'server' }),
      ref.collection('politica').doc('papeis').get({ source: 'server' })
    ]).then(function (r) {
      if (emailAtual() !== e) return false;
      var m = (r[0] && r[0].exists) ? (r[0].data() || {}) : {};
      estado.email = e; estado.papel = m.papel || 'tecnico'; estado.gq = m.gq === true;
      estado.politica = (r[1] && r[1].exists) ? (r[1].data() || {}) : {};
      gravarCache();
      return exigir(acao, ctx);
    }, function () {
      w.alert('Sem conexão com a nuvem para conferir seu papel. Tente de novo com internet.');
      return false;
    });
  }

  /* ---- Garantia da Qualidade ----------------------------------------------
     Papel à parte: não sobe com técnico < supervisor < diretor, e nem o
     administrador o tem sem marcar. `members/{email}.gq`, só pelo Painel Admin. */
  function souGq() {
    var e = emailAtual();
    if (!e) return false;
    if (estado.email === e) return estado.gq === true;
    var c = lerCache();
    return !!(c && c.email === e && c.gq === true);
  }
  function conferirGq() {
    var e = emailAtual(), d = db();
    if (!e || !d) { w.alert('Sem conexão com a nuvem para conferir seu papel. Tente de novo com internet.'); return Promise.resolve(false); }
    return d.doc(ROOT).collection('members').doc(e).get({ source: 'server' }).then(function (doc) {
      if (emailAtual() !== e) return false;
      if (estado.email === e) { estado.gq = !!(doc && doc.exists && (doc.data() || {}).gq === true); gravarCache(); }
      if (souGq()) return true;
      w.alert('Só quem tem o papel de GQ assina a declaração. O administrador marca a pessoa no Painel Admin.');
      return false;
    }, function () { w.alert('Sem conexão com a nuvem para conferir seu papel. Tente de novo com internet.'); return false; });
  }
  /* Há alguém ativo com o papel? null = não deu para saber. */
  function haGq() {
    var d = db();
    if (!d) return Promise.resolve(null);
    return d.doc(ROOT).collection('members').where('gq', '==', true).limit(5).get({ source: 'server' }).then(function (q) {
      var ha = false; q.forEach(function (x) { if ((x.data() || {}).active !== false) ha = true; }); return ha;
    }, function () { return null; });
  }

  /* ---- 3. Painel Admin ---------------------------------------------------- */
  var CORES = 'background:var(--surface);color:var(--text);border:1px solid var(--linha-campo);border-radius:8px;padding:0 8px;min-height:40px;font-size:14px';

  function opcoes(sel) {
    var C = core();
    return C.PAPEIS.map(function (p) {
      return '<option value="' + p + '"' + (p === sel ? ' selected' : '') + '>' + C.ROTULO_PAPEL[p] + '</option>';
    }).join('');
  }

  /* Papel na linha de cada pessoa. A lista é desenhada por app.js e
     acesso-horario.js; aqui só se acrescenta uma linha a cada conta. */
  var _renderAntes = w._renderPerfisList;
  w._renderPerfisList = function (arr, disabledSet) {
    if (typeof _renderAntes === 'function') _renderAntes(arr, disabledSet);
    var C = core(), box = document.getElementById('admPerfisList');
    if (!C || !box) return;
    var linhas = box.children;
    (arr || []).forEach(function (p, i) {
      if (!linhas[i]) return;
      if (p.papel === 'admin') { linhas[i].appendChild(linhaGq(i, p)); return; }
      var atual = C.normalizarPapel(p.papelEquipe);
      var div = document.createElement('div');
      div.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:7px;font-size:14px;color:var(--text-2)';
      div.innerHTML = '<span>Papel</span><select id="pp_' + i + '" onchange="AgractaPapeis._salvarPapel(' + i + ')" style="' + CORES + ';flex:1">' +
        opcoes(atual) + '</select>';
      linhas[i].appendChild(div);
      linhas[i].appendChild(linhaGq(i, p));
    });
    pintarPolitica();
  };

  function linhaGq(i, p) {
    var l = document.createElement('label');
    l.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:7px;min-height:32px;font-size:14px;color:var(--text-2);cursor:pointer';
    l.innerHTML = '<input type="checkbox" id="pg_' + i + '"' + (p.gq === true ? ' checked' : '') + ' onchange="AgractaPapeis._salvarGq(' + i + ')" style="width:auto">' +
      '<span>Garantia da Qualidade: assina a declaração da GQ</span>';
    return l;
  }
  function _salvarGq(i) {
    var p = (w._perfisCache || [])[i], cx = document.getElementById('pg_' + i), d = db();
    if (!p || !cx) return;
    if (!d) { cx.checked = p.gq === true; toast('Sem conexão.'); return; }
    var novo = !!cx.checked;
    cx.disabled = true;
    d.doc(ROOT).collection('members').doc(String(p.email).toLowerCase()).set({
      gq: novo, email: String(p.email).toLowerCase(), updatedAt: w.firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true }).then(function () {
      p.gq = novo; cx.disabled = false;
      toast((p.nome || p.email) + (novo ? ': agora é GQ' : ': não é mais GQ'));
    }).catch(function (err) {
      cx.disabled = false; cx.checked = !novo;
      toast('Erro ao salvar o papel: ' + ((err && err.message) || err));
    });
  }

  function _salvarPapel(i) {
    var p = (w._perfisCache || [])[i], sel = document.getElementById('pp_' + i), d = db();
    if (!p || !sel) return;
    if (!d) { toast('Sem conexão.'); return; }
    var novo = sel.value, antes = core().normalizarPapel(p.papelEquipe);
    if (core().PAPEIS.indexOf(novo) < 0) return;
    sel.disabled = true;
    d.doc(ROOT).collection('members').doc(String(p.email).toLowerCase()).set({
      papel: novo,
      updatedAt: w.firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true }).then(function () {
      p.papelEquipe = novo; sel.disabled = false;
      toast((p.nome || p.email) + ': ' + core().ROTULO_PAPEL[novo].toLowerCase());
    }).catch(function (err) {
      sel.disabled = false; sel.value = antes;
      toast('Erro ao salvar o papel: ' + ((err && err.message) || err));
    });
  }

  /* A tabela "quem pode o quê", logo abaixo da lista de contas. */
  function pintarPolitica() {
    var C = core(), lista = document.getElementById('admPerfisList');
    if (!C || !lista || !Object.prototype.hasOwnProperty.call(ADMINS,emailAtual())) return;
    var box = document.getElementById('admPapeisPolitica');
    if (!box) {
      box = document.createElement('div');
      box.id = 'admPapeisPolitica';
      box.style.cssText = 'margin-top:10px;border:1px solid var(--border);border-radius:14px;padding:14px;background:var(--surface);text-align:left';
      lista.parentNode.insertBefore(box, lista.nextSibling);
    }
    var pol = politica();
    box.innerHTML =
      '<div style="font-weight:600;font-size:16px;color:var(--text);margin-bottom:3px">Quem pode o quê</div>' +
      '<div style="font-size:14px;color:var(--text-2);line-height:1.45;margin-bottom:8px">Papel mínimo de cada ação. ' +
        'Técnico &lt; supervisor &lt; diretor; o administrador pode tudo. ' +
        '<b>Banco</b>: o servidor recusa quem não pode. <b>Tela</b>: o app barra e o evento formal registra o papel. ' +
        'Vale na hora para todos os aparelhos.</div>' +
      C.ACOES.map(function (a) {
        return '<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--border)">' +
          '<div style="flex:1;min-width:0;font-size:14px;color:var(--text)">' + esc(a.rotulo) + '</div>' +
          '<span style="font-size:13px;font-weight:600;padding:2px 7px;border-radius:6px;' +
            (a.servidor ? 'background:var(--ag-ok-bg);color:var(--ag-ok);border:1px solid var(--ag-ok-line)">Banco' : 'background:var(--ag-info-bg);color:var(--ag-info);border:1px solid var(--ag-info-line)">Tela') + '</span>' +
          '<select id="ppol_' + a.id + '" style="' + CORES + ';width:112px">' + opcoes(pol.minimo[a.id]) + '</select>' +
        '</div>';
      }).join('') +
      '<label style="display:flex;align-items:flex-start;gap:7px;margin-top:8px;font-size:14px;color:var(--text);cursor:pointer">' +
        '<input type="checkbox" id="ppol_propria"' + (pol.corrigirPropria ? ' checked' : '') + ' style="width:auto;margin-top:2px">' +
        '<span>Técnico pode corrigir a avaliação que <b>ele mesmo</b> assinou (sempre com motivo)</span></label>' +
      '<button onclick="AgractaPapeis._salvarPolitica()" style="width:100%;background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:8px;padding:8px;font-weight:700;margin-top:8px;cursor:pointer">Salvar tabela</button>';
  }

  function _salvarPolitica() {
    var C = core(), d = db(), e = emailAtual();
    if (!C || !d) { toast('Sem conexão.'); return; }
    var minimo = {};
    C.ACOES.forEach(function (a) {
      var s = document.getElementById('ppol_' + a.id);
      minimo[a.id] = s ? s.value : a.padrao;
    });
    var nova = { minimo: minimo, corrigirPropria: !!(document.getElementById('ppol_propria') || {}).checked };
    var erros = C.validarPolitica(nova);
    if (erros.length) { w.alert('A tabela não foi salva:\n• ' + erros.join('\n• ')); return; }
    if (!w.confirm('Salvar a tabela? Ela passa a valer na hora, em todos os aparelhos.')) return;
    d.doc(ROOT).collection('politica').doc('papeis').set({
      schema: 1, minimo: minimo, corrigirPropria: nova.corrigirPropria,
      atualizadoEm: w.firebase.firestore.FieldValue.serverTimestamp(), atualizadoPor: e
    }).then(function () {
      toast('Tabela de papéis salva.');
    }).catch(function (err) {
      toast('Erro ao salvar a tabela: ' + ((err && err.message) || err));
    });
  }

  w.AgractaPapeis = {
    papel: papel, politica: politica, permite: permite, exigido: exigido, exigir: exigir, conferirNoServidor: conferirNoServidor,
    souGq: souGq, conferirGq: conferirGq, haGq: haGq, _salvarGq: _salvarGq,
    _salvarPapel: _salvarPapel, _salvarPolitica: _salvarPolitica, _vigiar: vigiar
  };
})(window);
