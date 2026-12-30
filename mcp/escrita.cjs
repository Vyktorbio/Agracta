/* Agracta MCP — ferramentas de ESCRITA (fase 1 do plano de 21/12/2026).
 *
 * Plano aprovado por Victor: https://claude.ai/artifact/CWJfWr6U87x25zwfNhh78X
 *
 * Regras que valem para todas:
 *   - Só grava quem está em MCP_ESCRITA E conectou depois que o consentimento
 *     passou a falar de gravação (sessao.escrita, ver oauth.cjs).
 *   - Prévia primeiro: sem `confirmar: true` nada é gravado; a resposta diz o que
 *     mudaria e traz um código de conferência. A gravação só acontece com o mesmo
 *     código: se o estudo mudou entre a prévia e a confirmação, volta prévia nova.
 *   - A mudança é feita pelo código do app, na caixa (app-agracta.cjs): mesmas
 *     funções de lançamento, carimbo por célula, trilha do estudo. A gravação no
 *     banco é a transação do app (firebase.cjs, gravar), com precondição.
 *   - Fica de fora: assinar, aprovar protocolo, finalizar, reabrir, apagar.
 *     Avaliação assinada e estudo finalizado recusam qualquer mudança.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ErroAgracta, desembrulhar } = require('./firebase.cjs');

const ORIGEM = 'agente MCP';
const COLECOES = ['estudos_arquivo', 'estudos', 'aplicacoes', 'avaliacoes', 'lancamentos'];

function lista(v) { return Array.isArray(v) ? v : []; }
function texto(v) { return v == null ? '' : String(v).trim(); }
/* Carimbo maior que o que substitui. Com o app da 6.1.6, _agoraTS(anterior) já
   faz isso; antes dela o argumento é ignorado e o +1 garante. */
function carimbo(app, anterior) {
  const ant = Number(anterior) || 0;
  return Math.max(Number(app._agoraTS(ant || undefined)) || Date.now(), ant + 1);
}
function normal(v) { return texto(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' '); }
function compacto(v) { return normal(v).replace(/[\s._-]+/g, ''); }
function clone(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
/* Data e hora que existem no calendário e no relógio: só o formato deixava
   passar 31/02, 2026-13-45 e 25:99 (testadores, 26/12). */
function isoValida(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(new Date(d + 'T12:00:00Z')) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d; }
/* Número do JSON vira texto com vírgula decimal: o leitor do app lê "12.375"
   como milhar (12375), certo para o que se digita, errado para 12.375 do JSON. */
function numTexto(x) { return typeof x === 'number' ? String(x).replace('.', ',') : String(x); }
/* BBCH: estádio de 00 a 99 (ou faixa, 61-65). */
function bbchValido(b) { const m = /^(\d{1,2})(?:\s*[-–a]\s*(\d{1,2}))?$/.exec(String(b).trim()); return !!m && (!m[2] || Number(m[2]) >= Number(m[1])); }
function horaValida(h) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(h); }
function estavel(v) {
  if (Array.isArray(v)) return '[' + v.map(estavel).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + estavel(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}

function versaoDoApp() {
  try {
    const t = fs.readFileSync(path.join(__dirname, '..', 'runtime-status.js'), 'utf8');
    const m = /VERSION\s*=\s*'(\d+)'/.exec(t);
    return m ? m[1] : '';
  } catch (e) { return ''; }
}

function criarEscrita({ fb, app, interno, agora, teto, fetch: fetchFn }) {
  agora = agora || (() => Date.now());
  fetchFn = fetchFn || globalThis.fetch;
  const TETO = teto || 500;
  const VERSAO = versaoDoApp();
  const gastos = new Map(); // email -> {dia, n}

  function contar(email, n) {
    const dia = new Date(agora() - 3 * 3600 * 1000).toISOString().slice(0, 10);
    let c = gastos.get(email);
    if (!c || c.dia !== dia) { c = { dia, n: 0 }; gastos.set(email, c); }
    if (c.n + n > TETO) {
      throw new ErroAgracta('O agente chegou ao teto de ' + TETO + ' gravações de hoje (células e registros). Volta amanhã, ou lance pelo app.', 'teto');
    }
    /* Reserva já: duas confirmações juntas passavam as duas do teto. Devolve se
       a gravação não acontecer. */
    c.n += n;
    let devolvido = false;
    return () => { if (!devolvido) { devolvido = true; c.n = Math.max(0, c.n - n); } };
  }

  function exigirEscrita(sessao) {
    if (!sessao || !sessao.escrita) {
      throw new ErroAgracta('Esta conexão do agente só lê. Para gravar, a conta precisa estar liberada para escrita no servidor ' +
        'e o conector precisa ser conectado de novo (desconectar e conectar), para a permissão nova valer.', 'sem_escrita');
    }
  }

  /* Id previsível (a prévia e a confirmação falam do mesmo documento) e livre:
     um registro do agente que teve a data ou a hora mudada no app guarda o id
     antigo, e o mesmo pedido de novo caía no mesmo documento, apagando o
     registro (achado dos testadores, 26/12). Pula para o próximo id livre. */
  function idLivre(prefixo, partes, tamanho, ocupados) {
    for (let k = 0; k < 1000; k++) {
      const id = prefixo + crypto.createHash('sha256').update(partes.concat(k ? ['#' + k] : []).join('|')).digest('hex').slice(0, tamanho);
      if (!ocupados.has(id)) return id;
    }
    throw new ErroAgracta('Não achei um id livre para o registro novo.', 'banco');
  }
  function idsDe(c, col, listaNoEstudo) {
    const ids = new Set();
    lista(listaNoEstudo).forEach((x) => { if (x && x.id) ids.add(String(x.id)); });
    Object.keys((c.banco && c.banco[col]) || {}).forEach((nome) => {
      const d = c.banco[col][nome];
      ids.add(String(nome));
      if (d && d.id) ids.add(String(d.id));
      const parte = String(nome).split(/__|~|\//).pop();
      if (parte) ids.add(parte);
    });
    Object.keys((c.antes && c.antes[col]) || {}).forEach((nome) => { ids.add(String(nome)); const d = c.antes[col][nome]; if (d && d.id) ids.add(String(d.id)); });
    return ids;
  }

  /* ---------- caches locais validados pela revisão da raiz ---------- */
  const CACHE_MS = 5 * 60 * 1000, CACHE_MAX = 50;
  const previas = new Map();
  const estudosRecentes = new Map();
  function anexarMeta(obj, nome, atualizado) {
    Object.defineProperty(obj, '_nome', { value: nome, enumerable: false, configurable: true });
    Object.defineProperty(obj, '_atualizado', { value: atualizado || '', enumerable: false, configurable: true });
    return obj;
  }
  function clonarBanco(banco) {
    const out = {};
    COLECOES.forEach((col) => {
      out[col] = {};
      Object.keys((banco && banco[col]) || {}).forEach((nome) => {
        const d = banco[col][nome];
        out[col][nome] = anexarMeta(JSON.parse(JSON.stringify(d)), d._nome || nome, d._atualizado || '');
      });
    });
    return out;
  }
  function guardarMapa(mapa, chave, valor) {
    const agoraMs = agora();
    for (const [k, v] of mapa) if (!v || agoraMs >= v.ate) mapa.delete(k);
    if (mapa.size >= CACHE_MAX && !mapa.has(chave)) mapa.delete(mapa.keys().next().value);
    mapa.set(chave, valor);
  }
  function montarContexto(ac, docNome, banco, raiz) {
    const doc = banco.estudos && banco.estudos[docNome];
    if (!doc) return null;
    const aps = Object.keys(banco.aplicacoes || {}).map((k) => banco.aplicacoes[k]);
    const avs = Object.keys(banco.avaliacoes || {}).map((k) => banco.avaliacoes[k]);
    const lancs = Object.keys(banco.lancamentos || {}).map((k) => banco.lancamentos[k]);
    const r = interno.remontar(ac, doc, aps, avs, lancs);
    const st = r.st;
    const qd = st.data[r.qid];
    const i = lista(qd.estudos).findIndex((x) => x && x.id === doc.id);
    const s = app.normalizeStudy(qd.estudos[i]);
    qd.estudos[i] = s;
    const antes = manterOrdem(banco, app.AgractaFirebase.splitState(st));
    return { ac, st, qid: r.qid, s, banco, antes, docNome, raiz };
  }

  /* ---------- carregar o estudo direto do banco (reaproveita só se rev bater) ---------- */
  async function carregar(sessao, chave, op) {
    const ac = await interno.acervo(sessao);
    const ref = interno.acharDoc(ac, chave);
    const raiz = typeof fb.lerRaiz === 'function' ? await fb.lerRaiz(sessao) : null;
    const conf = op && op.conferencia ? texto(op.conferencia) : '';
    const agoraMs = agora();
    if (raiz && conf) {
      const snap = previas.get(sessao.email + '|' + conf);
      if (snap && agoraMs < snap.ate && snap.studyId === ref.id && snap.rev === raiz.rev) {
        const ctx = montarContexto(ac, snap.docNome, clonarBanco(snap.banco), raiz);
        if (ctx) return ctx;
      }
    }
    if (raiz) {
      const rec = estudosRecentes.get(sessao.email + '|' + ref.id);
      if (rec && agoraMs < rec.ate && rec.rev === raiz.rev) {
        const ctx = montarContexto(ac, rec.docNome, clonarBanco(rec.banco), raiz);
        if (ctx) return ctx;
      }
    }
    let doc = null;
    const [docDireto, aps, avs, lancs] = await Promise.all([
      typeof fb.lerDoc === 'function' ? fb.lerDoc(sessao, 'estudos/' + ref._nome) : Promise.resolve(null),
      fb.consultar(sessao, 'aplicacoes', [['estudoId', 'EQUAL', ref.id]]),
      fb.consultar(sessao, 'avaliacoes', [['estudoId', 'EQUAL', ref.id]]),
      fb.consultar(sessao, 'lancamentos', [['avaliacaoKey', 'GREATER_THAN_OR_EQUAL', ref.id + '|'], ['avaliacaoKey', 'LESS_THAN', ref.id + '|\uf8ff']])
    ]);
    doc = docDireto;
    if (!doc) {
      const docs = await fb.consultar(sessao, 'estudos', [['id', 'EQUAL', ref.id]]);
      doc = docs.find((d) => d._nome === ref._nome) || docs[0];
    }
    if (!doc) throw new ErroAgracta('O estudo ' + chave + ' não está mais no banco.', 'nao_encontrado');
    const temFinEmb = !!(doc.data && Array.isArray(doc.data.finalizacoesAnteriores) && doc.data.finalizacoesAnteriores.length > 0);
    const arqs = temFinEmb ? await fb.consultar(sessao, 'estudos_arquivo', [['estudoId', 'EQUAL', ref.id]]) : [];
    /* Documento do banco por nome, com o updateTime da leitura (precondição). */
    const banco = {};
    COLECOES.forEach((c) => { banco[c] = {}; });
    banco.estudos[doc._nome] = doc;
    aps.forEach((d) => { banco.aplicacoes[d._nome] = d; });
    avs.forEach((d) => { banco.avaliacoes[d._nome] = d; });
    lancs.forEach((d) => { banco.lancamentos[d._nome] = d; });
    lista(arqs).forEach((d) => { banco.estudos_arquivo[d._nome] = d; });
    return montarContexto(ac, doc._nome, banco, raiz);
  }
  /* A caixa remonta SÓ este estudo: na quadra dela ele é o único, e o
     splitState o grava como order 0. No banco ele tem a posição dele entre os
     estudos da quadra (o app ordena por ela). Gravar 0 trocava a ordem da quadra,
     e cada aparelho aberto regravava a ordem certa logo depois: um eco por
     gravação do agente, até o app parar e avisar "regravando sem parar"
     (rodada de 22/12). O estudo que já existe guarda a ordem do banco. */
  function manterOrdem(banco, flat) {
    Object.keys((flat && flat.estudos) || {}).forEach((id) => {
      const noBanco = banco.estudos[id];
      if (noBanco && noBanco.order != null && flat.estudos[id]) flat.estudos[id].order = noBanco.order;
    });
    return flat;
  }

  /* ---------- identidade de quem grava, dentro da caixa ---------- */
  async function nomeDe(sessao) {
    try {
      const c = await fb.comCache('cadastro|' + sessao.email, () => fb.cadastro(sessao));
      return texto(c && (c.nome || c.displayName)) || sessao.email;
    } catch (e) { return sessao.email; }
  }
  /* Roda `fn` com o app "logado" como a pessoa. Síncrono do começo ao fim:
     nenhuma outra chamada entra na caixa no meio. */
  function comoPessoa(sessao, nome, fn) {
    const guarda = { _authUser: app._authUser, _currentUserName: app._currentUserName, _avGrid: app._avGrid, _avAviso: app._avAviso };
    app._authUser = { email: sessao.email, displayName: nome };
    app._currentUserName = () => nome;
    const avisos = [];
    app._avAviso = (m) => { avisos.push(String(m)); };
    try { return fn(avisos); } finally {
      Object.keys(guarda).forEach((k) => { app[k] = guarda[k]; });
      try { app.avSetQuem(null); } catch (e) { /* sem leitura dupla */ }
    }
  }

  /* ---------- o que muda no banco ---------- */
  function planoDe(c, depois) {
    const docs = [];
    (c.colecoes || COLECOES).forEach((col) => {
      const a = c.antes[col] || {}, d = depois[col] || {};
      Object.keys(a).forEach((id) => {
        if (!d[id]) throw new ErroAgracta('A mudança apagaria ' + col + '/' + id + '; o agente não apaga registro.', 'pedido');
      });
      Object.keys(d).forEach((id) => {
        const noBanco = c.banco[col] && c.banco[col][id];
        /* Finalização anterior no formato antigo (dentro do estudo): o
           splitState a passa para estudos_arquivo e tira do estudo. Sem gravar
           o arquivo, ela sumia na primeira gravação do agente. O arquivo é
           registro: cria-se se não existe, nunca se reescreve. */
        if (col === 'estudos_arquivo') {
          if (noBanco) return;
        } else if (a[id] && estavel(a[id]) === estavel(d[id])) return;
        const anterior = noBanco ? interno.embrulhar(noBanco) : null;
        const acao = noBanco ? 'alterar' : 'criar';
        let reg = null;
        if (noBanco && typeof app.VersoesCore.campos === 'function') {
          const cs = app.VersoesCore.campos(anterior, d[id]);
          if (cs.length) {
            const cand = app.VersoesCore.registro({ colecao: col, docId: id, acao, anterior, campos: cs }, 0);
            if (!cand.grande && cand.anterior && app.VersoesCore.bytes(cand.anterior) < app.VersoesCore.bytes(anterior) * 0.8) {
              reg = cand;
            }
          }
        }
        if (!reg) reg = app.VersoesCore.registro({ colecao: col, docId: id, acao, anterior }, 0);
        docs.push({ colecao: col, id, dados: d[id], atualizado: noBanco ? noBanco._atualizado : '',
          anterior: reg.anterior == null ? null : reg.anterior, grande: !!reg.grande });
      });
    });
    return docs;
  }
  /* O código da prévia cobre O QUE muda (o resumo que a pessoa ouviu) e A
     VERSÃO de cada documento lido. Carimbos de hora ficam fora: mudam a cada
     chamada sem mudar nada do que foi combinado. */
  function conferencia(docs, resumo, email, pedido) {
    return crypto.createHash('sha256').update(estavel([email, resumo, pedido || null, docs.map((d) => [d.colecao, d.id, d.atualizado])])).digest('base64url').slice(0, 16);
  }
  /* O pedido inteiro entra na conferência: campo que a prévia não mostrava
     (descrição, plantio, obs...) podia ser trocado na confirmação. */
  function pedidoDe(a) {
    const p = Object.assign({}, a || {});
    delete p.confirmar; delete p.conferencia;
    return p;
  }

  /* Prévia ou gravação. `mudar(c, avisos)` muda o estudo na caixa e devolve
     {resumo, celulas}. */
  async function executar(sessao, a, chaveEstudo, mudar) {
    exigirEscrita(sessao);
    const c = await carregar(sessao, chaveEstudo, { conferencia: a && a.confirmar ? texto(a.conferencia) : '' });
    if (app.estudoFinalizado(c.s)) {
      throw new ErroAgracta('O estudo ' + (c.s.codigo || c.s.id) + ' está finalizado. Para mudar, ele precisa ser reaberto no app, com motivo.', 'travado');
    }
    return aplicar(sessao, a, c, mudar);
  }
  async function aplicar(sessao, a, c, mudar, ajustar) {
    const nome = await nomeDe(sessao);
    let saida;
    /* Várias funções do app leem a variável global `data` (quadras), como
       isQuadraLab: sem ela o estudo de laboratório era calculado como de campo
       (baixa de 1,8 mL no lugar de 0,2 mL). */
    const dataAntes = app.data;
    app.data = (c.st && c.st.data) || {};
    /* Hora por campo (app 6.4.5 e 6.4.7): retrato antes, carimbo depois, como o app
       ao salvar. Sem isso a avaliação e a aplicação gravadas pelo agente tinham uma
       hora só, e o texto de um colega sem sinal (obs, tipo, BBCH, data, hora) se perdia. */
    try {
      if (typeof app._tcRetrato === 'function') app._tcRetrato(app.data);
      comoPessoa(sessao, nome, (avisos) => { saida = mudar(c, avisos); });
      if (typeof app._tcCarimba === 'function') app._tcCarimba();
    } finally { app.data = dataAntes; }
    const depois = manterOrdem(c.banco, app.AgractaFirebase.splitState(c.st));
    if (ajustar) ajustar(depois);
    const docs = planoDe(c, depois);
    if (!docs.length) return Object.assign({ gravado: false, mudou: false }, saida.resumo, { aviso: 'Nada a mudar.' });
    const cod = conferencia(docs, saida.resumo, sessao.email, pedidoDe(a));
    if (!a.confirmar || texto(a.conferencia) !== cod) {
      if (c.raiz && c.docNome && c.s && c.s.id && (!c.colecoes || c.colecoes.indexOf('itens') < 0)) {
        guardarMapa(previas, sessao.email + '|' + cod, {
          rev: c.raiz.rev, studyId: c.s.id, docNome: c.docNome, banco: clonarBanco(c.banco), ate: agora() + CACHE_MS
        });
      }
      return Object.assign({ gravado: false, previa: true }, saida.resumo, {
        conferencia: cod,
        aviso: (a.confirmar && texto(a.conferencia) !== cod
          ? 'O estudo mudou desde a prévia, ou o código não confere. Esta é a prévia nova. '
          : '') + 'Nada foi gravado. Repita para a pessoa o que vai mudar; com o OK dela, chame de novo com confirmar: true e esta conferência.'
      });
    }
    const devolver = contar(sessao.email, Math.max(1, saida.celulas || 1));
    let r;
    try { r = await fb.gravar(sessao, async () => ({ docs, porNome: nome, appVersion: VERSAO }), c.raiz); } catch (e) {
      devolver();
      previas.delete(sessao.email + '|' + texto(a.conferencia));
      if (c.s && c.s.id) estudosRecentes.delete(sessao.email + '|' + c.s.id);
      throw e;
    }
    previas.delete(sessao.email + '|' + cod);
    if (r.commitTime && c.docNome && c.s && c.s.id && (!c.colecoes || c.colecoes.indexOf('itens') < 0)) {
      const bancoNovo = clonarBanco(c.banco);
      docs.forEach((d) => {
        if (!bancoNovo[d.colecao]) return;
        const tsDoc = (r.tempos && r.tempos[d.colecao + '/' + d.id]) || r.commitTime;
        bancoNovo[d.colecao][d.id] = anexarMeta(desembrulhar(d.dados), d.id, tsDoc);
      });
      guardarMapa(estudosRecentes, sessao.email + '|' + c.s.id, {
        rev: r.rev, studyId: c.s.id, docNome: c.docNome, banco: bancoNovo, ate: agora() + CACHE_MS
      });
    }
    return Object.assign({ gravado: true }, saida.resumo, { revisao: r.rev,
      aviso: 'Gravado no Agracta com a sua conta; aparece no app na próxima sincronização. A trilha do estudo registra origem "' + ORIGEM + '".' });
  }

  /* ---------- achar avaliação, parcela e variável ---------- */
  function acharAv(s, chave) {
    const avs = lista(s.avaliacoes);
    const k = texto(chave);
    if (!k) throw new ErroAgracta('Diga qual avaliação: id ou data (AAAA-MM-DD). O estudo tem: ' +
      avs.map((x) => texto(x.data).slice(0, 10) + ' (' + x.id + ')').join(', ') + '.', 'pedido');
    let xs = avs.filter((x) => x.id === k);
    if (!xs.length && /^\d{4}-\d{2}-\d{2}$/.test(k)) xs = avs.filter((x) => texto(x.data).slice(0, 10) === k);
    if (!xs.length) throw new ErroAgracta('Não achei a avaliação ' + k + '. Use o id ou a data no formato AAAA-MM-DD.', 'nao_encontrado');
    if (xs.length > 1) throw new ErroAgracta('Há ' + xs.length + ' avaliações em ' + k + '. Use o id: ' + xs.map((x) => x.id).join(', ') + '.', 'pedido');
    return xs[0];
  }
  /* Parcelas com o código de campo do croqui instalado. _avRowsForStudy(s,
     false) refaz o código pela posição do tratamento: depois de remover um
     tratamento (o app renumera os seguintes e mantém o croqui), "3A" caía na
     parcela vizinha (testadores, 26/12). O croqui usa o código guardado no
     sorteio; sem sorteio guardado, vale o da posição. */
  function parcelasDe(s) {
    const rows = app._avRowsForStudy(s, false);
    const ordem = s && s.randomizacao && Array.isArray(s.randomizacao.ordem) ? s.randomizacao.ordem : null;
    if (!ordem || !ordem.length) return rows;
    const campo = {};
    ordem.forEach((x) => { if (x && x.tratId != null) campo[x.tratId + 'R' + (parseInt(x.rep, 10) || 1)] = x.campo || null; });
    rows.forEach((r) => { r.campo = Object.prototype.hasOwnProperty.call(campo, r.key) ? campo[r.key] : null; });
    return rows;
  }
  function acharParcela(s, rows, rot, p) {
    const alvo = compacto(p);
    if (!alvo) throw new ErroAgracta('Parcela vazia.', 'pedido');
    const achou = rows.filter((r) => [r.key, rot[r.key], r.parcela, r.label, r.campo,
      r.tratId + 'R' + r.rep, r.tratId + 'R' + (r.repDisplay || r.rep), r.tratId + (r.repDisplay || '')]
      .some((x) => x != null && compacto(x) === alvo));
    if (achou.length === 1) return achou[0];
    if (achou.length > 1) throw new ErroAgracta('A parcela "' + p + '" é ambígua: ' + achou.map((r) => rot[r.key] || r.key).join(', ') + '.', 'pedido');
    throw new ErroAgracta('Não achei a parcela "' + p + '". Parcelas: ' + rows.slice(0, 40).map((r) => rot[r.key] || r.key).join(', ') + (rows.length > 40 ? '…' : '') + '.', 'pedido');
  }
  function acharVar(av, v) {
    const vs = lista(av.variaveis);
    const alvo = normal(v);
    let xs = vs.filter((x) => normal(x) === alvo);
    if (!xs.length) xs = vs.filter((x) => normal(x).indexOf(alvo) === 0);
    if (!xs.length) xs = vs.filter((x) => normal(x).indexOf(alvo) >= 0);
    if (xs.length === 1) return xs[0];
    if (xs.length > 1) throw new ErroAgracta('A variável "' + v + '" é ambígua: ' + xs.join('; ') + '.', 'pedido');
    throw new ErroAgracta('A avaliação não tem a variável "' + v + '". Variáveis: ' + vs.join('; ') + '.', 'pedido');
  }

  /* ---------- notas: lançar e corrigir ---------- */
  function valorTexto(x) { return x == null ? '' : String(x); }
  function notasTool(modo) {
    return async function (sessao, a) {
      a = a || {};
      const itens = lista(a.notas);
      if (!itens.length) throw new ErroAgracta('Mande ao menos uma nota: {parcela, variavel, valor} (ou subamostras, ou n e N).', 'pedido');
      if (itens.length > 200) throw new ErroAgracta('No máximo 200 notas por chamada.', 'pedido');
      const motivo = texto(a.motivo);
      if (modo === 'corrigir' && motivo.length < 5) throw new ErroAgracta('Correção pede motivo (BPL): diga por que a nota muda.', 'pedido');
      return executar(sessao, a, a.estudo, (c, avisos) => {
        const s = c.s, av = acharAv(s, a.avaliacao);
        if (av.carimbo && (av.carimbo.rubrica || (av.carimbo.assinatura && typeof av.carimbo.assinatura === 'object' && Object.keys(av.carimbo.assinatura).length > 0))) {
          throw new ErroAgracta('A avaliação de ' + texto(av.data).slice(0, 10) + ' está assinada. Mudança em avaliação assinada só no app: reabrir com motivo e assinar de novo.', 'travado');
        }
        /* Nota é leitura feita: avaliação com data depois de hoje é agenda. */
        const dataAvN = texto(av.data).slice(0, 10), hojeN = app.todayISO();
        if (/^\d{4}-\d{2}-\d{2}$/.test(dataAvN) && hojeN && dataAvN > hojeN) {
          throw new ErroAgracta('A avaliação de ' + app.isoToBR(dataAvN) + ' ainda não chegou (hoje: ' + app.isoToBR(hojeN) + '). Nota só em avaliação com data até hoje.', 'pedido');
        }
        /* Leitura sem aplicação registrada é prévia (o app pergunta; aqui recusa). */
        if (modo === 'lancar' && !lista(s.aplicacoes).length && texto(av.tipo) !== 'Prévia') {
          throw new ErroAgracta('O estudo não tem aplicação registrada. Leitura antes da aplicação: marque a avaliação como Prévia no app. Aplicação já feita: registre antes (registrar_aplicacao).', 'pedido');
        }
        const dupla = app.avDupla(av);
        let leitor = texto(a.leitor).toUpperCase();
        if (dupla && ['A', 'B'].indexOf(leitor) < 0) throw new ErroAgracta('Esta avaliação tem leitura dupla. Diga de quem é a leitura: leitor A ou B.', 'pedido');
        if (!dupla && leitor) throw new ErroAgracta('Esta avaliação não é de leitura dupla: mande sem leitor.', 'pedido');
        if (!dupla) leitor = '';
        /* Avaliação da agenda ainda sem variáveis: herda o esquema da anterior,
           como o app faz ao abrir (só nomes, tipos e configuração). */
        if (!lista(av.variaveis).length) {
          const h = app.AvaliacaoCore.esquema(s, av) || {};
          if (lista(h.variaveis).length) { av.variaveis = h.variaveis.slice(); av.tipos = clone(h.tipos || {}); av.varcfg = clone(h.varcfg || {}); }
        }
        const base = app._avBaseDe(av, false, c.qid, s.id);
        if (dupla) app.avSetQuem(leitor);
        const fonteNotas = dupla ? app.avNotasVisiveis(av) : (av.notas || {});
        const fonteBruto = dupla ? app.avBrutoVisivel(av) : (av.bruto || {});
        const metaAntes = clone(av.notasMeta || {}), avTsAntes = Number(av._ts) || 0;
        const tocadas = [];
        app._avGrid = { variaveis: lista(av.variaveis).slice(), notas: clone(fonteNotas || {}), tipos: av.tipos || {},
          meta: clone(av.notasMeta || {}), varcfg: av.varcfg || {}, bruto: clone(fonteBruto || {}) };
        app._avHerdarN(s, av, app._avGrid);
        const G = app._avGrid;
        const rows = parcelasDe(s), rot = app._parcelaRotulos(s);
        const linhas = [], erros = [], vistas = new Set();
        let mudouAlgo = false;
        itens.forEach((it, idx) => {
          const onde = 'Nota ' + (idx + 1) + ': ';
          try {
            const row = acharParcela(s, rows, rot, it.parcela);
            const v = acharVar(av, it.variavel);
            const rotulo = rot[row.key] || row.key;
            if (vistas.has(row.key + '|' + v)) throw new ErroAgracta(rotulo + ' · ' + v + ' veio duas vezes nesta chamada.', 'pedido');
            vistas.add(row.key + '|' + v);
            if (app.AvaliacaoCore.perdida(s, row, av)) throw new ErroAgracta(rotulo + ' está declarada perdida nesta data.', 'pedido');
            if (app.AvaliacaoCore.naoAplicavel && app.AvaliacaoCore.naoAplicavel(av, row, v)) throw new ErroAgracta(v + ' não se aplica a ' + rotulo + '.', 'pedido');
            if (typeof app._avEhFormula === 'function' && app._avEhFormula(G, v)) throw new ErroAgracta(v + ' é coluna calculada; não se lança.', 'pedido');
            const cfg = app._avCfg(G, v);
            let antes = valorTexto((G.notas[row.key] || {})[v]);
            /* Nota antiga guardada por tratamento (notas.T1): a tela mostra, então conta como valor. */
            if (antes.trim() === '') {
              try { const velho = app._avNota(G, row, v, s); if (velho != null && texto(velho) !== '') antes = valorTexto(velho); } catch (e) { /* sem nota */ }
            }
            const brutoAntes = clone(((G.bruto || {})[row.key] || {})[v] || null);
            const temAntes = antes.trim() !== '' || (brutoAntes && ((brutoAntes.sub || []).some((x) => texto(x) !== '') || texto(brutoAntes.n) !== ''));
            if (modo === 'lancar' && temAntes) throw new ErroAgracta(rotulo + ' · ' + v + ' já tem valor (' + (antes || 'sub-amostras') + '). Para trocar, use corrigir_nota com motivo.', 'pedido');
            if (modo === 'corrigir' && !temAntes) throw new ErroAgracta(rotulo + ' · ' + v + ' está vazia; use lancar_notas.', 'pedido');
            const n0 = avisos.length;
            /* "avaliados" = N: há cliente que recusa n e N no mesmo objeto (só muda a caixa). */
            if (it.avaliados != null) {
              if (it.N != null && texto(it.N) !== texto(it.avaliados)) throw new ErroAgracta(onde + 'N e avaliados diferentes; mande um só.', 'pedido');
              it = Object.assign({}, it, { N: it.avaliados });
            }
            if (cfg.tipo === 'razao') {
              if (it.n == null) throw new ErroAgracta(v + ' é razão n/N: mande n (e N, se não for o padrão).', 'pedido');
              /* N novo menor que o n antigo (15/20 para 5/10): o n sai antes. */
              if (it.N != null) { app._avWriteBruto(row.key, v, 'n', '', false); app._avWriteBruto(row.key, v, 'N', numTexto(it.N), false); }
              app._avWriteBruto(row.key, v, 'n', numTexto(it.n), false);
              const cel = ((G.bruto || {})[row.key] || {})[v] || {};
              if (texto(it.n) !== '' && texto(cel.n) === '') throw new ErroAgracta(v + ': n "' + it.n + '" inválido em ' + rotulo + ' (número inteiro, 0 ou mais).', 'pedido');
              if (texto(cel.N) === '') throw new ErroAgracta(v + ': falta o N (avaliados) de ' + rotulo + '.', 'pedido');
              if (Number(String(cel.N).replace(',', '.')) === 0) throw new ErroAgracta(v + ': N (avaliados) não pode ser 0 em ' + rotulo + '.', 'pedido');
              /* O N padrão entra depois da comparação do app: confere aqui. */
              const nN = Number(String(cel.n).replace(',', '.')), NN = Number(String(cel.N).replace(',', '.'));
              if (texto(cel.n) !== '' && isFinite(nN) && isFinite(NN) && nN > NN) {
                throw new ErroAgracta(v + ': n (' + cel.n + ') maior que N (' + cel.N + ') em ' + rotulo + '.', 'pedido');
              }
            } else if (app._avUsaBruto(cfg)) {
              const subs = lista(it.subamostras).length ? lista(it.subamostras) : (it.valor != null && cfg.sub === 1 ? [it.valor] : null);
              if (!subs) throw new ErroAgracta(v + ' tem ' + cfg.sub + ' sub-amostras: mande subamostras (lista com ' + cfg.sub + ' valores).', 'pedido');
              if (subs.length > cfg.sub) throw new ErroAgracta(v + ' tem ' + cfg.sub + ' sub-amostras; vieram ' + subs.length + '.', 'pedido');
              if (modo === 'corrigir' && subs.some((x) => x == null || texto(x) === '')) {
                throw new ErroAgracta(v + ': mande todas as sub-amostras com valor. O agente não apaga sub-amostra; apagar é no app.', 'pedido');
              }
              subs.forEach((x, i) => { app._avWriteBruto(row.key, v, 's' + i, x == null ? '' : numTexto(x), false); });
            } else {
              if (it.valor == null || texto(it.valor) === '') throw new ErroAgracta('Falta o valor de ' + rotulo + ' · ' + v + '.', 'pedido');
              const inteiro = cfg.tipo === 'contagem' && !app._avEhMedidaLivre(v);
              const lido = app._avLerDigitado(numTexto(it.valor), inteiro);
              if (lido.erro) throw new ErroAgracta(lido.erro, 'pedido');
              if (cfg.tipo === 'pct' && lido.n > 100 && app._avTetoPct(v)) throw new ErroAgracta(v + ': ' + lido.n + '% passa de 100%.', 'pedido');
              if (!G.notas[row.key]) G.notas[row.key] = {};
              const novo = String(lido.n);
              if (valorTexto(G.notas[row.key][v]) !== novo) { G.notas[row.key][v] = novo; app._avTouchCell(row.key, v); }
            }
            if (avisos.length > n0) throw new ErroAgracta(avisos.slice(n0).join(' '), 'pedido');
            const depois = valorTexto((G.notas[row.key] || {})[v]);
            const brutoDepois = ((G.bruto || {})[row.key] || {})[v] || null;
            const temBruto = !!brutoDepois && Object.keys(brutoDepois).some((k) => k !== 'N' &&
              (Array.isArray(brutoDepois[k]) ? brutoDepois[k].some((x) => x != null && texto(x) !== '') : brutoDepois[k] != null && texto(brutoDepois[k]) !== ''));
            if (depois.trim() === '' && !temBruto) {
              throw new ErroAgracta(rotulo + ' · ' + v + ' ficaria vazia. O agente não apaga nota; apagar é no app.', 'pedido');
            }
            if (antes !== depois || estavel(brutoAntes || null) !== estavel(brutoDepois || null)) mudouAlgo = true;
            tocadas.push([row.key, v]);
            linhas.push({ parcela: rotulo, variavel: v, de: antes === '' ? null : antes, para: depois === '' ? null : depois,
              bruto: brutoDepois && (brutoDepois.sub || brutoDepois.n != null) ? clone(brutoDepois) : undefined, leitor: leitor || undefined });
          } catch (e) {
            if (!(e instanceof ErroAgracta)) throw e;
            erros.push(onde + e.message);
          }
        });
        if (erros.length) throw new ErroAgracta('Nada foi gravado. ' + erros.join(' | '), 'pedido');
        /* 40 para 40 dizia "gravado", subia a revisão e não deixava linha na
           trilha (testadores, 26/12). */
        if (!mudouAlgo) throw new ErroAgracta('Nada a mudar: os valores mandados são os que já estão gravados.', 'pedido');
        /* Colunas calculadas refeitas como o app faz ao salvar (_avFormulasRecalc). */
        const calculadas = [];
        const formulas = typeof app._avFormulasDe === 'function' ? (app._avFormulasDe(G) || {}) : {};
        const nomesF = Object.keys(formulas);
        if (nomesF.length && typeof app._avFormulasRecalc === 'function') {
          const antesF = {};
          rows.forEach((r) => nomesF.forEach((v) => { antesF[r.key + '|' + v] = valorTexto((G.notas[r.key] || {})[v]); }));
          const guardaSt = app._avStudy;
          app._avStudy = () => s;
          try { app._avFormulasRecalc(); } finally { app._avStudy = guardaSt; }
          rows.forEach((r) => nomesF.forEach((v) => {
            const d = valorTexto((G.notas[r.key] || {})[v]), a0 = antesF[r.key + '|' + v];
            if (d !== a0) { tocadas.push([r.key, v]); calculadas.push({ parcela: rot[r.key] || r.key, variavel: v, de: a0 === '' ? null : a0, para: d === '' ? null : d }); }
          }));
        }
        /* Carimbo da célula maior que o que já estava no banco: com o relógio de
           um aparelho adiantado, a correção do agente perdia na mescla. */
        tocadas.forEach(([k, v]) => {
          const m = ((G.meta || {})[k] || {})[v];
          const t0 = Number((((metaAntes || {})[k] || {})[v] || {}).ts) || 0;
          if (m && typeof m === 'object' && !(Number(m.ts) > t0)) m.ts = t0 + 1;
        });
        /* Copia de volta como _avPersistNow, sem tela. */
        av.notasMeta = G.meta || {};
        if (dupla) {
          const L = app.avAvaliadores(av)[leitor];
          const lTs = Number(L._ts) || 0;
          L.notas = G.notas; L.bruto = G.bruto || {}; L._ts = carimbo(app, lTs);
          app.avConsolidar(av);
        } else {
          av.notas = G.notas; av.bruto = G.bruto || {};
        }
        av._ts = carimbo(app, avTsAntes);
        const r = app._avTrilhaResumo(base, av);
        if (r.mudou) {
          app.logStudyAuditInObject(s, r.acao, (modo === 'corrigir' ? 'Correção pelo agente: ' : 'Lançamento pelo agente: ') + r.details,
            { avid: av.id, mudancas: r.mudancas && r.mudancas.length ? r.mudancas.slice(0, 80) : null,
              total_mudancas: r.mudancas ? r.mudancas.length : r.total, motivo: motivo || null, origem: ORIGEM });
          /* O carimbo do estudo (s._ts) não muda: trilha, desvios, perdas, aplicações e
             avaliações se juntam item a item no app. Renovar o carimbo fazia esta
             gravação vencer, na mescla, a edição de um aparelho sem sinal (dose,
             emenda), achado dos testadores (26/12). */
        }
        let p = null; try { p = app.AvaliacaoCore.avaliacao(s, av); } catch (e) { p = null; }
        return { celulas: linhas.length, resumo: { estudo: s.codigo || s.id, avaliacao: av.id, data: texto(av.data).slice(0, 10),
          leitor: leitor || undefined, motivo: motivo || undefined, notas: linhas, calculadas: calculadas.length ? calculadas : undefined,
          avaliacaoDepois: p ? { situacao: p.complete ? 'concluída' : 'parcial', camposPendentes: p.pending } : undefined } };
      });
    };
  }

  /* ---------- desvio de protocolo / observação na trilha ---------- */
  async function registrarDesvio(sessao, a) {
    a = a || {};
    const desc = texto(a.descricao);
    if (desc.length < 5) throw new ErroAgracta('Descreva o desvio ou a observação.', 'pedido');
    return executar(sessao, a, a.estudo, (c) => {
      const s = c.s;
      const quando = a.data == null ? app.todayISO() : texto(a.data);
      if (quando && !isoValida(quando)) throw new ErroAgracta('Data inválida: use AAAA-MM-DD, de um dia que existe.', 'pedido');
      if (quando && quando > app.todayISO()) throw new ErroAgracta('A data do desvio ainda não chegou.', 'pedido');
      const igual = (x) => texto(x).replace(/\s+/g, ' ').toLowerCase();
      if (lista(s.desvios).some((d) => igual(d.descricao) === igual(desc) && texto(d.data) === quando)) {
        throw new ErroAgracta('Este desvio já está registrado com a mesma data.', 'pedido');
      }
      const dv = app.ProtocoloVivoCore.desvio({ data: quando, descricao: desc, impacto: texto(a.impacto), acao: texto(a.acao) },
        { em: new Date(agora()).toISOString(), por: sessao.email, nome: app._currentUserName() });
      dv.origem = ORIGEM;
      if (!Array.isArray(s.desvios)) s.desvios = [];
      s.desvios.push(dv);
      app.logStudyAuditInObject(s, 'Desvio de protocolo', (quando ? (app.isoToBR(quando) + ' — ') : '') + desc + ' · Impacto: ' + (dv.impacto || 'não avaliado'), { origem: ORIGEM });
      /* O carimbo do estudo (s._ts) não muda: trilha, desvios, perdas, aplicações e
             avaliações se juntam item a item no app. Renovar o carimbo fazia esta
             gravação vencer, na mescla, a edição de um aparelho sem sinal (dose,
             emenda), achado dos testadores (26/12). */
      return { celulas: 1, resumo: { estudo: s.codigo || s.id, desvio: { data: dv.data, descricao: desc, impacto: dv.impacto || 'não avaliado', acao: dv.acao || undefined } } };
    });
  }

  /* ---------- parcela perdida (como avParcelaPerdida no app) ---------- */
  async function declararParcelaPerdida(sessao, a) {
    a = a || {};
    const motivo = texto(a.motivo), desde = texto(a.desde);
    if (motivo.length < 3) throw new ErroAgracta('Diga o motivo da perda (ex.: pisoteada pelo trator).', 'pedido');
    if (!isoValida(desde)) throw new ErroAgracta('Diga desde quando (AAAA-MM-DD, de um dia que existe), normalmente a data da avaliação em que ela foi perdida.', 'pedido');
    if (desde > app.todayISO()) throw new ErroAgracta('A data da perda ainda não chegou: perda registrada é algo que já aconteceu.', 'pedido');
    return executar(sessao, a, a.estudo, (c) => {
      const s = c.s;
      const rows = parcelasDe(s), rot = app._parcelaRotulos(s);
      const row = acharParcela(s, rows, rot, a.parcela);
      const rotulo = rot[row.key] || row.key;
      if (app.AvaliacaoCore.perdida(s, row, { data: desde })) throw new ErroAgracta(rotulo + ' já está declarada perdida nessa data.', 'pedido');
      const comLeitura = lista(s.avaliacoes).filter((av) => {
        if (!av || !av.data || av.data < desde) return false;
        const linhas = [av.notas || {}].concat(av.avaliadores ? ['A', 'B'].map((k) => (av.avaliadores[k] || {}).notas || {}) : []);
        if (linhas.some((m) => { const r = m[row.key] || {}; return Object.keys(r).some((k) => r[k] != null && texto(r[k]) !== ''); })) return true;
        /* Leitura parcial fica só no bruto (1 de 4 sub-amostras, n sem N), como
           o app confere na avaliação aberta (_avRowTemLeitura). O N sozinho é o
           padrão da coluna, não leitura. */
        const brutos = [av.bruto || {}].concat(av.avaliadores ? ['A', 'B'].map((k) => (av.avaliadores[k] || {}).bruto || {}) : []);
        return brutos.some((m) => { const r = m[row.key] || {};
          return Object.keys(r).some((v) => { const cel = r[v] || {};
            return Object.keys(cel).some((k) => k !== 'N' && (Array.isArray(cel[k]) ? cel[k].some((x) => x != null && texto(x) !== '') : cel[k] != null && texto(cel[k]) !== '')); }); });
      }).map((av) => app.isoToBR(av.data));
      if (comLeitura.length) {
        throw new ErroAgracta(rotulo + ' tem leituras em ' + comLeitura.join(', ') + ', a partir de ' + app.isoToBR(desde) +
          '. Apague-as no app antes, ou use uma data depois delas.', 'pedido');
      }
      if (!Array.isArray(s.parcelasPerdidas)) s.parcelasPerdidas = [];
      s.parcelasPerdidas.push({ key: row.key, tratId: row.tratId, rep: row.rep, parcela: row.parcela || row.campo || null, desde, motivo,
        por: app._currentUserName() || sessao.email, em: new Date(agora()).toISOString(), origem: ORIGEM });
      app.logStudyAuditInObject(s, 'parcela_perdida', 'Parcela ' + (rot[row.key] || row.parcela || row.key) + ' (' + row.tratId + ' rep ' + (row.repDisplay || row.rep) +
        ') perdida desde ' + app.isoToBR(desde) + ': ' + motivo, { origem: ORIGEM });
      /* O carimbo do estudo (s._ts) não muda: trilha, desvios, perdas, aplicações e
             avaliações se juntam item a item no app. Renovar o carimbo fazia esta
             gravação vencer, na mescla, a edição de um aparelho sem sinal (dose,
             emenda), achado dos testadores (26/12). */
      return { celulas: 1, resumo: { estudo: s.codigo || s.id, parcela: rotulo, tratamento: row.tratId, repeticao: row.rep, desde, motivo } };
    });
  }

  /* ---------- aplicação (como "Registrar aplicação" no app) ----------
     Fica de fora nesta fase: a estação meteorológica (o clima vem do que a pessoa
     disser e, no resto, do modelo na data e hora da aplicação), o GPS do carimbo
     e a baixa de estoque dos lotes. A baixa acontece quando a aplicação é aberta e salva no
     app (ela não repete o que já foi baixado). */
  /* Clima da DATA e da HORA da aplicação, como o carimbo do app faz no
     fallback (Open-Meteo, leitura horária mais próxima da hora). Dia recente
     vem do endpoint de previsão (que guarda os dias passados); mais antigo, do
     arquivo. Guardado por 1 h: a prévia e a confirmação veem o mesmo número. */
  const climaCache = new Map();
  function centro(q) {
    const g = q && Array.isArray(q.geo) ? q.geo : null;
    const pts = g && g.length ? g : (q && q.data && Array.isArray(q.data.ponto) ? [q.data.ponto] : []);
    const ok = pts.filter((p) => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]));
    if (!ok.length) return null;
    return [ok.reduce((t, p) => t + Number(p[0]), 0) / ok.length, ok.reduce((t, p) => t + Number(p[1]), 0) / ok.length];
  }
  async function climaDaHora(q, dataAp, hora) {
    const c = centro(q);
    if (!c) return { erro: 'a quadra não tem posição no mapa' };
    const chave = c[0].toFixed(3) + ',' + c[1].toFixed(3) + '|' + dataAp + '|' + hora;
    const ja = climaCache.get(chave);
    if (ja && agora() < ja.ate) return ja.valor;
    const dias = Math.round((Date.parse(app.todayISO() + 'T12:00:00Z') - Date.parse(dataAp + 'T12:00:00Z')) / 86400000);
    const base = dias <= 60 ? 'https://api.open-meteo.com/v1/forecast' : 'https://archive-api.open-meteo.com/v1/archive';
    const url = base + '?latitude=' + c[0].toFixed(4) + '&longitude=' + c[1].toFixed(4) + '&start_date=' + dataAp + '&end_date=' + dataAp +
      '&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,precipitation&temperature_unit=celsius' +
      '&precipitation_unit=mm&wind_speed_unit=kmh&timezone=America%2FSao_Paulo';
    let valor;
    try {
      const r = await fetchFn(url);
      const j = r && r.ok ? await r.json() : null;
      const hh = j && j.hourly;
      if (!hh || !lista(hh.time).length) throw new Error('sem dados');
      const alvo = Date.parse(dataAp + 'T' + (hora || '12:00') + ':00Z');
      let iB = 0, dB = Infinity;
      hh.time.forEach((t, i) => { const d = Math.abs(Date.parse(t + ':00Z') - alvo); if (d < dB) { dB = d; iB = i; } });
      const g = (k) => (lista(hh[k])[iB] == null ? null : Number(hh[k][iB]));
      valor = { hora: String(hh.time[iB]).slice(11, 16), temp: g('temperature_2m'), umidade: g('relative_humidity_2m'), vento: g('wind_speed_10m'),
        ventoGraus: g('wind_direction_10m'), chuva: g('precipitation') };
    } catch (e) { valor = { erro: 'o modelo meteorológico não respondeu' }; }
    /* Falha momentânea fica pouco (o bastante para a prévia e a confirmação
       falarem do mesmo clima); antes ficava 1 hora. */
    climaCache.set(chave, { valor, ate: agora() + (valor.erro ? 2 * 60 : 3600) * 1000 });
    return valor;
  }

  function horaSP() { return new Date(agora() - 3 * 3600 * 1000).toISOString().slice(11, 16); }
  async function registrarAplicacao(sessao, a) {
    a = a || {};
    const hoje = app.todayISO();
    const dataAp = a.data == null ? hoje : texto(a.data);
    if (!isoValida(dataAp)) throw new ErroAgracta('Data inválida: use AAAA-MM-DD, de um dia que existe.', 'pedido');
    if (dataAp > hoje) throw new ErroAgracta('A data da aplicação ainda não chegou: aplicação registrada é algo que já aconteceu.', 'pedido');
    /* Hora de agora refeita na confirmação mudava a conferência quando o minuto
       virava: a hora vem dita, e a mensagem diz a de agora. */
    if ((a.hora == null || texto(a.hora) === '') && dataAp === hoje) {
      throw new ErroAgracta('Diga a hora da aplicação (HH:MM). Agora são ' + horaSP() + '.', 'pedido');
    }
    const hora = texto(a.hora);
    if (hora && !horaValida(hora)) throw new ErroAgracta('Hora inválida: use HH:MM, de 00:00 a 23:59.', 'pedido');
    if (dataAp === hoje && hora) {
      const m = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
      if (m(hora) > m(horaSP()) + 5) throw new ErroAgracta('A hora da aplicação (' + hora + ') ainda não chegou: agora são ' + horaSP() + '.', 'pedido');
    }
    const motivo = texto(a.motivo);
    if (dataAp < hoje && motivo.length < 5) {
      throw new ErroAgracta('Registro de aplicação de outro dia (' + app.isoToBR(dataAp) + ') pede o motivo do registro tardio (BPL).', 'pedido');
    }
    exigirEscrita(sessao);
    /* Clima: o que a pessoa disser vale (medição manual); o que ela não disser
       vem do modelo meteorológico, na data e hora da aplicação. Bancada não tem. */
    const ac0 = await interno.acervo(sessao);
    const doc0 = interno.acharDoc(ac0, a.estudo);
    const q0 = ac0.quadras.find((x) => x.id === doc0.quadraId);
    const lab = !!(q0 && q0.data && q0.data.tipo === 'lab');
    const disse = ['temperatura', 'umidade', 'vento'].some((k) => a[k] != null && texto(a[k]) !== '');
    const pedeModelo = !lab && ['temperatura', 'umidade', 'vento'].some((k) => a[k] == null || texto(a[k]) === '');
    const modelo = pedeModelo ? await climaDaHora(q0, dataAp, hora || '12:00') : null;
    return executar(sessao, a, a.estudo, (c) => {
      const s = c.s;
      const quando = (d, h) => String(d || '') + ' ' + String(h || '99:99');
      if (lista(s.aplicacoes).some((x) => x && texto(x.data).slice(0, 10) === dataAp && (!hora || !x.hora || x.hora === hora))) {
        throw new ErroAgracta('Já há aplicação registrada em ' + app.isoToBR(dataAp) + (hora ? ' às ' + hora : '') + '. Confira em ver_estudo.', 'pedido');
      }
      const id = idLivre('ap', [s.id, dataAp, hora], 16, idsDe(c, 'aplicacoes', s.aplicacoes));
      if (texto(a.bbch) && !bbchValido(a.bbch)) throw new ErroAgracta('BBCH "' + a.bbch + '" inválido: de 00 a 99, ou uma faixa (61-65).', 'pedido');
      const ap = { id, data: dataAp, bbch: texto(a.bbch), obs: texto(a.obs) };
      if (hora) ap.hora = hora;
      const cond = {}, fonte = {};
      [['temp', a.temperatura], ['umidade', a.umidade], ['vento', a.vento]].forEach(([k, v]) => {
        if (v == null || texto(v) === '') return;
        const n = Number(String(v).replace(',', '.'));
        if (!isFinite(n)) throw new ErroAgracta(k + ': "' + v + '" não é número.', 'pedido');
        /* Faixas possíveis em campo: 999 °C ou umidade 500% passavam. */
        const faixa = { temp: [-10, 55, 'temperatura (°C)'], umidade: [0, 100, 'umidade (%)'], vento: [0, 150, 'vento (km/h)'] }[k];
        if (n < faixa[0] || n > faixa[1]) throw new ErroAgracta(faixa[2] + ' ' + n + ' fora do possível (' + faixa[0] + ' a ' + faixa[1] + ').', 'pedido');
        cond[k] = n; fonte[k] = 'manual';
      });
      [['ventoDir', a.ventoDir], ['ceu', a.ceu], ['aplicador', a.aplicador], ['equipamento', a.equipamento]].forEach(([k, v]) => {
        if (texto(v)) { cond[k] = texto(v); fonte[k] = 'manual'; }
      });
      if (modelo && !modelo.erro) {
        if (cond.temp == null && modelo.temp != null) { cond.temp = modelo.temp; fonte.temp = 'modelo'; }
        if (cond.umidade == null && modelo.umidade != null) { cond.umidade = modelo.umidade; fonte.umidade = 'modelo'; }
        if (cond.vento == null && modelo.vento != null) { cond.vento = modelo.vento; fonte.vento = 'modelo'; }
        if (cond.ventoDir == null && modelo.ventoGraus != null) { const d = app._aplGrausDir(modelo.ventoGraus); if (d) { cond.ventoDir = d; fonte.ventoDir = 'modelo'; } }
      }
      if (Object.keys(cond).length) { cond.fonte = fonte; ap.condicoes = cond; }
      /* Avaliação com nota antes da 1ª aplicação vira leitura prévia: o app avisa
         e deixa linha na trilha; aqui vai na prévia e na trilha. */
      const apQ = quando(dataAp, hora);
      const antesDeOutra = lista(s.aplicacoes).some((o) => o && o.data && quando(o.data, o.hora) <= apQ);
      const primAnt = lista(s.aplicacoes).filter((o) => o && o.data).map((o) => quando(o.data, o.hora)).sort()[0] || '';
      const viraPrevia = antesDeOutra ? [] : lista(s.avaliacoes).filter((av) => {
        if (!av || !av.data) return false;
        const tem = Object.keys(av.notas || {}).some((k) => { const r = av.notas[k] || {}; return Object.keys(r).some((x) => r[x] != null && String(r[x]) !== ''); });
        /* Mesmo dia sem hora: a análise não presume prévia (pergunta no app). */
        if (!av.hora && String(av.data) === String(dataAp) && String(av.tipo || '') !== 'Prévia') return false;
        const avQ = quando(av.data, av.hora || '00:00');
        return tem && avQ < apQ && (!primAnt || avQ >= primAnt);
      });
      /* Marcada "Prévia" e de data depois desta, que vira a 1ª aplicação: deixa
         de ser prévia (ganha % de controle e letras). Vai na prévia e na trilha,
         como no app (rodada de confirmação, 23/12). */
      const deixaPrevia = antesDeOutra ? [] : lista(s.avaliacoes).filter((av) => av && av.data && String(av.tipo || '') === 'Prévia' &&
        String(av.data) > String(dataAp) && (!primAnt || quando(av.data, av.hora || '00:00') < primAnt));
      if (!Array.isArray(s.aplicacoes)) s.aplicacoes = [];
      s.aplicacoes.push(ap);
      /* Janela declarada no protocolo: conferida e guardada na aplicação, como no app
         (modulos/janela-protocolo.js). Aponta, não impede. */
      let foraJanela = [];
      const jan = app.janelaRegistro(s, ap, { fonte: 'registro', temp: cond.temp, umidade: cond.umidade, vento: cond.vento });
      if (jan) { ap.janela = jan; foraJanela = lista(jan.desvios).map((d) => d.texto); }
      let memoria = false;
      try {
        const mem = app.aplicacaoMemoriaAuto(s, c.qid, ap);
        if (mem) {
          ap.memoriaCalculo = mem; memoria = true;
          app.logStudyAuditInObject(s, 'aplicacao.memoriaCalculo', 'Memória de cálculo derivada do estudo ao salvar a aplicação ' + app.isoToBR(ap.data),
            { aplicacao: ap.id, origem: 'derivada', motor: mem.motor, motorVersao: mem.motorVersao });
        }
      } catch (e) { memoria = false; }
      ap._ts = carimbo(app, ap._ts);
      let det = 'APL registrada para a data ' + app.isoToBR(ap.data) + (ap.hora ? ' às ' + ap.hora : '') + (ap.bbch ? ' (BBCH ' + ap.bbch + ')' : '');
      try { const ct = app._aplCondTexto(ap.condicoes); if (ct) det += ' · ' + ct; } catch (e) { /* sem condições */ }
      if (foraJanela.length) det += ' · Fora da janela do protocolo: ' + foraJanela.join(' ');
      app.logStudyAuditInObject(s, 'Registro de Aplicação', 'Pelo agente: ' + det, { motivo: motivo || null, origem: ORIGEM });
      if (viraPrevia.length) {
        app.logStudyAuditInObject(s, 'Leitura prévia', viraPrevia.length + (viraPrevia.length === 1 ? ' avaliação com notas ficou' : ' avaliações com notas ficaram') +
          ' antes da aplicação de ' + app.isoToBR(ap.data) + (ap.hora ? ' às ' + ap.hora : '') + ' e ' + (viraPrevia.length === 1 ? 'passou' : 'passaram') +
          ' a ser leitura prévia (sem % de controle nem letras): ' + viraPrevia.map((av) => app.isoToBR(av.data) + (av.hora ? ' ' + av.hora : '')).join(', ') + '.',
          { aplicacao: ap.id, origem: ORIGEM });
      }
      if (deixaPrevia.length) {
        app.logStudyAuditInObject(s, 'Leitura prévia', deixaPrevia.length + (deixaPrevia.length === 1 ? ' avaliação marcada Prévia ficou' : ' avaliações marcadas Prévia ficaram') +
          ' depois da aplicação de ' + app.isoToBR(ap.data) + (ap.hora ? ' às ' + ap.hora : '') + ' e ' + (deixaPrevia.length === 1 ? 'deixou' : 'deixaram') +
          ' de ser prévia (passa' + (deixaPrevia.length === 1 ? '' : 'm') + ' a ter % de controle e letras): ' + deixaPrevia.map((av) => app.isoToBR(av.data) + (av.hora ? ' ' + av.hora : '')).join(', ') + '.',
          { aplicacao: ap.id, origem: ORIGEM });
      }
      /* O carimbo do estudo (s._ts) não muda: trilha, desvios, perdas, aplicações e
             avaliações se juntam item a item no app. Renovar o carimbo fazia esta
             gravação vencer, na mescla, a edição de um aparelho sem sinal (dose,
             emenda), achado dos testadores (26/12). */
      const n = lista(s.aplicacoes).filter((x) => x && x.data).sort((p, q) => quando(p.data, p.hora).localeCompare(quando(q.data, q.hora))).indexOf(ap) + 1;
      return { celulas: 1, resumo: { estudo: s.codigo || s.id,
        aplicacao: { n, data: dataAp, hora: ap.hora || '', bbch: ap.bbch, condicoes: ap.condicoes || null, obs: ap.obs || undefined, motivo: motivo || undefined },
        clima: lab ? 'bancada: sem clima de campo' : (modelo && modelo.erro
          ? ('modelo meteorológico: ' + modelo.erro + (disse ? '; ficou o que foi dito' : ''))
          : (modelo ? ('modelo meteorológico (Open-Meteo), leitura das ' + modelo.hora + ' de ' + app.isoToBR(dataAp) + (disse ? '; o que foi dito vale como medição manual' : '')) : 'medição manual (o que foi dito)')),
        memoriaDeCalculo: memoria ? 'derivada do estudo, como o app faz' : 'não derivada (falta dado no estudo); confira no app',
        janelaDoProtocolo: jan ? (foraJanela.length ? { fora: foraJanela, aviso: 'A aplicação fica registrada fora da janela, sem justificativa. A justificativa é escrita no app, na aplicação. Repita isso para a pessoa antes do OK.' }
          : 'dentro da janela' + (lista(jan.lacunas).length ? '; sem dado para conferir: ' + jan.lacunas.map((l) => l.campo).join(', ') : '')) : undefined,
        leituraPrevia: viraPrevia.length ? viraPrevia.map((av) => av.data) : undefined,
        deixaDeSerPrevia: deixaPrevia.length ? { avaliacoes: deixaPrevia.map((av) => av.data),
          aviso: 'Marcada Prévia, fica depois desta aplicação: passa a ter % de controle e letras. Repita isso para a pessoa antes do OK.' } : undefined,
        pendenteNoApp: 'Baixa de estoque dos lotes: baixar_estoque (ou conferir baixa em lote no app). A estação meteorológica e o GPS não são lidos pelo agente.' } };
    });
  }

  /* ---------- avaliação nova (como "+ Avaliação" no app) ---------- */
  async function novaAvaliacao(sessao, a) {
    a = a || {};
    const dataAv = texto(a.data).slice(0, 10);
    if (!isoValida(dataAv) || texto(a.data).length > 10) throw new ErroAgracta('Diga a data da avaliação (AAAA-MM-DD, de um dia que existe).', 'pedido');
    if (a.hora != null && texto(a.hora) !== '' && !horaValida(texto(a.hora))) throw new ErroAgracta('Hora inválida: use HH:MM, de 00:00 a 23:59.', 'pedido');
    return executar(sessao, a, a.estudo, (c) => {
      const s = c.s;
      if (dataAv > app.todayISO()) throw new ErroAgracta('A data ainda não chegou; avaliação futura é a agenda do protocolo.', 'pedido');
      const mesmaData = lista(s.avaliacoes).filter((x) => texto(x.data).slice(0, 10) === dataAv);
      if (mesmaData.length && a.mesmoDia !== true) {
        throw new ErroAgracta('Já existe avaliação em ' + app.isoToBR(dataAv) + ' (' + mesmaData.map((x) => x.id).join(', ') +
          '). Lance nela com lancar_notas, ou mande mesmoDia: true com a hora (HH:MM) para criar outra no mesmo dia.', 'pedido');
      }
      /* O app junta avaliações do mesmo dia sem hora (e sem momento) numa só:
         a nova sem hora caía dentro da que já existe, até assinada. */
      if (mesmaData.length) {
        const h = texto(a.hora).slice(0, 5);
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(h)) {
          throw new ErroAgracta('Outra avaliação no mesmo dia pede a hora (HH:MM), para não se juntar à de ' + app.isoToBR(dataAv) + '.', 'pedido');
        }
        if (mesmaData.some((x) => !x.momento && texto(x.hora).slice(0, 5) === h)) {
          throw new ErroAgracta('Já existe avaliação em ' + app.isoToBR(dataAv) + ' às ' + h + '. Use outra hora.', 'pedido');
        }
      }
      /* Id previsível: a prévia e a confirmação precisam falar do mesmo documento. */
      const id = idLivre('av', [s.id, dataAv, texto(a.hora), texto(a.tipo), mesmaData.length], 16, idsDe(c, 'avaliacoes', s.avaliacoes));
      /* Só "Prévia" conta como prévia na análise: "previa" ou "PRÉVIA" passavam. */
      const tipoAv = /^pr[eé]via$/i.test(texto(a.tipo)) ? 'Prévia' : texto(a.tipo);
      if (texto(a.bbch) && !bbchValido(a.bbch)) throw new ErroAgracta('BBCH "' + a.bbch + '" inválido: de 00 a 99, ou uma faixa (61-65).', 'pedido');
      const av = { id, data: dataAv, hora: texto(a.hora), tipo: tipoAv, bbch: texto(a.bbch), obs: texto(a.obs), notas: {} };
      if (!av.hora) delete av.hora;
      const h = app.AvaliacaoCore.esquema(s, av) || {};
      const pedidas = lista(a.variaveis).map(texto).filter(Boolean);
      /* Nome repetido sem olhar caixa, acento e espaços, como no app (5.9.8):
         "Severidade (%)" e "severidade  (%)" viravam duas colunas. Entre as
         pedidas é recusa; parecido com uma variável que o estudo já tem, a
         recusa diz qual nome usar (rodada de confirmação, 23/12). */
      if (pedidas.length) {
        const chave = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
        const vistas = {};
        pedidas.forEach((v) => {
          const k = chave(v);
          if (vistas[k] != null) throw new ErroAgracta('Variável repetida: "' + vistas[k] + '" e "' + v + '" são o mesmo nome. Mande só uma.', 'pedido');
          vistas[k] = v;
        });
        const doEstudo = [];
        lista(s.avaliacoes).forEach((x) => lista(x && x.variaveis).forEach((v) => { if (doEstudo.indexOf(v) < 0) doEstudo.push(v); }));
        lista((s.avaliacaoProtocolo || {}).variaveis).forEach((v) => { if (v && v.nome && doEstudo.indexOf(v.nome) < 0) doEstudo.push(v.nome); });
        pedidas.forEach((v) => {
          if (doEstudo.indexOf(v) >= 0) return;
          const igual = doEstudo.filter((e) => chave(e) === chave(v))[0];
          if (igual) throw new ErroAgracta('O estudo já tem a variável "' + igual + '". Use o mesmo nome, sem mudar maiúscula, acento ou espaços.', 'pedido');
        });
      }
      if (pedidas.length) {
        av.variaveis = pedidas;
        av.tipos = {}; av.varcfg = {};
        pedidas.forEach((v) => {
          if (h.tipos && h.tipos[v]) av.tipos[v] = h.tipos[v];
          else {
            /* Variável nova: tipo pelo nome, como o editor do protocolo (sem
               isso virava %, e "nota 0-5" aceitava 70). */
            const t = tipoPeloNome(v);
            av.tipos[v] = t;
            if (t === 'escala') {
              const dn = app._avEscalaDoNome(v);
              if (!dn || !isFinite(Number(dn.max))) throw new ErroAgracta(v + ': escala sem faixa. Diga a faixa no nome, como "(nota 0-5)", ou crie a variável no app.', 'pedido');
              av.varcfg[v] = { escalaMin: Number(dn.min) || 0, escalaMax: Number(dn.max), escalaModo: /\bnotas?\b|fitotox/i.test(v) ? 'nota' : 'indice' };
            }
          }
          if (h.varcfg && h.varcfg[v]) av.varcfg[v] = clone(h.varcfg[v]);
        });
      } else if (lista(h.variaveis).length) {
        av.variaveis = h.variaveis.slice(); av.tipos = clone(h.tipos || {}); av.varcfg = clone(h.varcfg || {});
      } else {
        throw new ErroAgracta('O estudo não tem avaliação anterior para herdar as variáveis: diga quais variáveis.', 'pedido');
      }
      const base = app._avBaseDe(av, true, c.qid, s.id);
      if (!Array.isArray(s.avaliacoes)) s.avaliacoes = [];
      s.avaliacoes.push(av);
      av._ts = app._agoraTS();
      const r = app._avTrilhaResumo(base, av);
      app.logStudyAuditInObject(s, r.acao, 'Pelo agente: ' + r.details, { avid: av.id, origem: ORIGEM });
      /* O carimbo do estudo (s._ts) não muda: trilha, desvios, perdas, aplicações e
             avaliações se juntam item a item no app. Renovar o carimbo fazia esta
             gravação vencer, na mescla, a edição de um aparelho sem sinal (dose,
             emenda), achado dos testadores (26/12). */
      return { celulas: 1, resumo: { estudo: s.codigo || s.id, avaliacao: { data: dataAv, hora: av.hora || '', tipo: av.tipo, bbch: av.bbch, obs: av.obs || undefined, variaveis: av.variaveis,
        tipos: av.tipos, herdadas: !pedidas.length } } };
    });
  }

  /* ---------- criar estudo (protocolo em rascunho) ----------
     Fase 2 do plano, pedida por Victor em 22/12 ("Cria um estudo com mcp",
     "O segundo"): o estudo nasce como o cadastro do app o salva (newStudy,
     tratamentos, delineamento, sorteio pela semente do estudo, avaliações
     programadas, regras de avaliação do protocolo) e fica em RASCUNHO: o
     protocolo não é aprovado nem assinado aqui. Prévia e confirmação como as
     outras ferramentas. */
  /* Na prévia, o papel no nome do cadastro do app (sem_intervencao é a testemunha). */
  const PAPEL_ROTULO = { sem_intervencao: 'testemunha', positivo: 'padrão (positivo)', sem_alvo: 'sem alvo', experimental: 'experimental' };
  const PAPEIS = { testemunha: 'sem_intervencao', sem_intervencao: 'sem_intervencao', positivo: 'positivo', padrao: 'positivo',
    sem_alvo: 'sem_alvo', experimental: 'experimental', tratamento: 'experimental' };
  const TIPOS_VAR = ['pct', 'numero', 'contagem', 'razao', 'escala'];
  /* Como o editor do protocolo (protocolo-avaliacoes.js, tipoPeloNome). */
  function tipoPeloNome(n) {
    n = String(n || '');
    if (/n\s*\/\s*N|mortos\s*\/|raz[aã]o/i.test(n)) return 'razao';
    if (/%|porcent/i.test(n)) return 'pct';
    /* "Nº", "N°", "No." ou "No " no começo; "Nota..." não é contagem. */
    if (/^n(?:[º°]|o\.|o\s|\.)|\bn[º°]\s|contagem|n[uú]mero de/i.test(n)) return 'contagem';
    if (/\bnota\b|escala/i.test(n)) return 'escala';
    return 'numero';
  }
  function inteiro(v, def, min, max, nome) {
    if (v == null || v === '') return def;
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) throw new ErroAgracta(nome + ' deve ser um número inteiro de ' + min + ' a ' + max + '.', 'pedido');
    return n;
  }
  async function criarEstudo(sessao, a) {
    exigirEscrita(sessao);
    a = a || {};
    /* Sem quadra, a resposta é a lista de quadras, como resposta normal e não
       como erro: o conector do Claude sumia com a ferramenta depois de uma
       chamada assim (22/12). Nada é gravado. */
    if (!texto(a.quadra)) {
      const acQ = await interno.acervo(sessao);
      return { gravado: false, pergunta: 'Em qual quadra fica o estudo?',
        quadras: acQ.quadras.map((q) => ({ id: q.id, nome: q.nome || q.id, local: interno.nomeLocal(acQ, q) || '' })) };
    }
    const codigo = texto(a.codigo);
    if (!codigo) throw new ErroAgracta('Diga o código do estudo (por exemplo EST-2026-0901).', 'pedido');
    const ac = await interno.acervo(sessao, a.confirmar === true);
    const igual = ac.estudos.filter((d) => normal(d.data && d.data.codigo) === normal(codigo));
    const q = interno.acharQuadra(ac, a.quadra);
    const id0 = 's' + crypto.createHash('sha256').update([sessao.email, q.id, normal(codigo)].join('|')).digest('hex').slice(0, 20);
    if (igual.some((d) => d.id === id0)) throw new ErroAgracta('O estudo ' + codigo + ' já foi criado. Para mudar o protocolo, use o app.', 'pedido');
    if (igual.length) throw new ErroAgracta('Já existe um estudo com o código ' + codigo + '. Use outro código.', 'pedido');
    /* Estudo do agente que mudou de código no app guarda o id: o código antigo
       de novo não pode cair em cima dele. */
    const id = idLivre('s', [sessao.email, q.id, normal(codigo)], 20, new Set(ac.estudos.map((d) => String(d.id))));

    const trs = lista(a.tratamentos);
    if (trs.length < 2) throw new ErroAgracta('Mande ao menos 2 tratamentos: {produto, dose, papel} (papel: testemunha, positivo, sem_alvo ou experimental).', 'pedido');
    if (trs.length > 30) throw new ErroAgracta('No máximo 30 tratamentos.', 'pedido');
    const reps = inteiro(a.repeticoes, 4, 1, 12, 'Repetições');
    const desenho = texto(a.delineamento).toLowerCase() || 'dbc';
    if (['dbc', 'dic'].indexOf(desenho) < 0) throw new ErroAgracta('Delineamento: dbc (blocos ao acaso) ou dic (inteiramente casualizado). Faixas, quadrado latino e subdividida ficam no app.', 'pedido');
    const tipoEstudo = texto(a.tipoEstudo);
    const tipos = lista(app.TIPOS_ESTUDO);
    if (tipoEstudo && tipos.indexOf(tipoEstudo) < 0) throw new ErroAgracta('Tipo de estudo: ' + tipos.join(', ') + '.', 'pedido');
    const doseUnidade = texto(a.doseUnidade);
    const unidades = app.doseUnidades();
    if (doseUnidade && unidades.indexOf(doseUnidade) < 0) throw new ErroAgracta('Unidade da dose: ' + unidades.join(', ') + ' (ou vazio, se não declarada).', 'pedido');
    const metodo = texto(a.metodoAplicacao);
    const metodos = Object.keys(app.APLIC_METODOS || {});
    if (metodo && metodos.indexOf(metodo) < 0) throw new ErroAgracta('Método de aplicação: ' + metodos.join(', ') + '.', 'pedido');
    ['dataInicio', 'plantio'].forEach((k) => { if (texto(a[k]) && !isoValida(texto(a[k]))) throw new ErroAgracta(k + ' deve ser AAAA-MM-DD.', 'pedido'); });
    const pa = a.avaliacoes || {};
    if (texto(pa.inicio) && !isoValida(texto(pa.inicio))) throw new ErroAgracta('avaliacoes.inicio deve ser AAAA-MM-DD.', 'pedido');
    const numAp = inteiro(a.numAplicacoes, 1, 1, 20, 'Número de aplicações');
    const intAp = inteiro(a.intervaloAplicacoes, numAp > 1 ? 14 : 0, 0, 120, 'Intervalo entre aplicações (dias)');
    /* 12, como o cadastro do app: mais que isso vira um commit que as regras do
       banco não aceitam (limite de consultas por gravação). */
    const numAv = inteiro(pa.numero, 0, 0, 12, 'Número de avaliações');
    const intAv = inteiro(pa.intervaloDias, 7, 1, 120, 'Intervalo entre avaliações (dias)');
    const vars = lista(a.variaveis);
    if (vars.length > 20) throw new ErroAgracta('No máximo 20 variáveis.', 'pedido');

    const base = interno.remontarQuadra(ac, q);
    /* Regras do cadastro do app para bancada e campo (testadores, 26/12). */
    const qd = base.st.data[base.qid] || {};
    const ehLab = qd.tipo === 'lab';
    if (ehLab && metodo && ['lab', 'granulado'].indexOf(metodo) < 0) throw new ErroAgracta('Quadra de laboratório: método lab (Potter) ou granulado.', 'pedido');
    if (!ehLab && (metodo === 'lab' || metodo === 'granulado')) throw new ErroAgracta('Método ' + metodo + ' é de laboratório; esta quadra é de campo (tractor, co2, drone ou atomizer).', 'pedido');
    if (ehLab && numAp > 1) throw new ErroAgracta('Quadra de laboratório: uma aplicação só, como no cadastro do app.', 'pedido');
    const c = { st: base.st, qid: base.qid, banco: {}, antes: app.AgractaFirebase.splitState(base.st) };
    COLECOES.forEach((col) => { c.banco[col] = {}; });
    const daQuadra = ac.estudos.filter((d) => d.quadraId === q.id);
    const ordem = Math.max(daQuadra.length, ...daQuadra.map((d) => (Number(d.order) || 0) + 1));
    let docEstudo = '';
    return aplicar(sessao, a, c, (cc, avisos) => {
      const s = app.newStudy();
      s.id = id;
      s.codigo = codigo;
      s.descricao = texto(a.descricao);
      s.tipoEstudo = tipoEstudo;
      ['cultura', 'variedade', 'alvo'].forEach((k) => { if (texto(a[k])) s[k] = texto(a[k]); });
      if (texto(a.alvoCientifico)) s.alvoSci = texto(a.alvoCientifico);
      if (texto(a.plantio)) s.plantio = texto(a.plantio);
      /* Como o app ao abrir estudo novo: fotografa cultura, variedade e plantio
         da quadra (trocar a quadra depois não muda o estudo). */
      if (!texto(s.cultura) && texto(qd.cultura)) s.cultura = texto(qd.cultura);
      if (!texto(s.variedade) && texto(qd.cultivar)) s.variedade = texto(qd.cultivar);
      if (!texto(s.plantio) && texto(qd.plantio)) s.plantio = texto(qd.plantio);
      if (ehLab && !metodo) s.metodoAplicacao = 'lab';
      if (a.volumeCalda != null && texto(a.volumeCalda) !== '') {
        const vc = Number(String(a.volumeCalda).replace(',', '.'));
        if (!(vc > 0) || vc > 5000) throw new ErroAgracta('Volume de calda: número em L/ha, maior que zero.', 'pedido');
        s.protocolo = Object.assign({}, s.protocolo || {}, { volumeCalda: String(vc).replace('.', ',') });
      } else avisos.push('Sem volume de calda: a memória de cálculo da aplicação e a baixa de estoque não saem até ele ser posto no app.');
      s.dataInicio = texto(a.dataInicio);
      s.numAplicacoes = numAp; s.intervaloDias = intAp;
      s.numRepeticoes = reps;
      s.desenho = desenho; s.delineamento = desenho === 'dic' ? 'DIC' : 'DBC';
      s.randomizado = a.randomizado !== false;
      s.doseUnidade = doseUnidade;
      if (metodo) s.metodoAplicacao = metodo;
      const tp = a.tamanhoParcela || {};
      const comp = Number(String(tp.comprimento == null ? '' : tp.comprimento).replace(',', '.'));
      const larg = Number(String(tp.largura == null ? '' : tp.largura).replace(',', '.'));
      if (a.tamanhoParcela != null && !(comp > 0 && larg > 0)) throw new ErroAgracta('Tamanho da parcela: comprimento e largura, os dois maiores que zero (em metros).', 'pedido');
      if (comp > 0 && larg > 0) s.protocolo = Object.assign({}, s.protocolo || {}, { tamanhoParcela: Math.max(comp, larg) + 'x' + Math.min(comp, larg) + ' m' });
      s.tratamentos = trs.map((t, i) => {
        const nt = app.newTratamento(i + 1);
        nt.produto = texto(t.produto);
        if (!nt.produto) throw new ErroAgracta('Tratamento ' + (i + 1) + ' sem produto (para a testemunha, escreva "Testemunha").', 'pedido');
        nt.ingredienteAtivo = texto(t.ingredienteAtivo);
        nt.dose = texto(t.dose);
        if (nt.dose) {
          const m = /^\s*(-?)\s*(\d+(?:[.,]\d+)?)/.exec(nt.dose);
          if (!m || m[1] || !(Number(m[2].replace(',', '.')) > 0)) throw new ErroAgracta('Dose do tratamento ' + (i + 1) + ' ("' + nt.dose + '"): comece pelo número, maior que zero (ex.: 0,5 ou 500 mL/ha).', 'pedido');
          if (!doseUnidade && !/[a-zµ%]/i.test(nt.dose.slice(m[0].length))) avisos.push(nt.id + ': dose sem unidade (doseUnidade vazia).');
        }
        nt.obs = texto(t.obs);
        const papel = PAPEIS[normal(t.papel).replace(/[\s-]+/g, '_')] || (t.papel ? null : 'experimental');
        if (!papel) throw new ErroAgracta('Papel do tratamento ' + (i + 1) + ': testemunha, positivo, sem_alvo ou experimental.', 'pedido');
        nt.papelControle = papel;
        nt.testemunha = papel !== 'experimental';
        if (papel === 'experimental' && !nt.dose) avisos.push(nt.id + ' sem dose.');
        return nt;
      });
      const testemunhas = s.tratamentos.filter((t) => t.papelControle === 'sem_intervencao');
      if (!testemunhas.length) {
        const outra = s.tratamentos.find((t) => t.testemunha);
        avisos.push(outra ? 'Nenhuma testemunha sem intervenção: o % de controle sai contra ' + outra.id + ' (' + (outra.papelControle === 'positivo' ? 'padrão' : 'sem alvo') + '), como no app.'
          : 'Nenhuma testemunha: o % de controle fica sem base.');
      }
      if (testemunhas.length > 1) avisos.push(testemunhas.length + ' testemunhas: o % de controle usa ' + testemunhas[0].id + '.');
      s.testemunha = app.studyTestemunha(s);
      if (texto(pa.inicio)) s.avalInicio = texto(pa.inicio);
      if (texto(pa.inicio) && texto(s.dataInicio) && texto(pa.inicio) < texto(s.dataInicio)) avisos.push('A 1ª avaliação (' + app.isoToBR(pa.inicio) + ') vem antes da 1ª aplicação (' + app.isoToBR(s.dataInicio) + '); se for prévia, use o tipo Prévia.');
      if (texto(s.plantio) && texto(s.dataInicio) && s.plantio > s.dataInicio) avisos.push('Plantio (' + app.isoToBR(s.plantio) + ') depois da 1ª aplicação.');
      s.avalIntervalo = intAv; s.avalNum = numAv;
      /* Regras de avaliação do protocolo (variáveis, tipo, escala, cálculo de
         controle), validadas pelo mesmo núcleo do app. */
      if (vars.length) {
        const ref = s.testemunha || '';
        const p = { variaveis: vars.map((v, i) => {
          const nome = texto(v.nome);
          if (!nome) throw new ErroAgracta('Variável ' + (i + 1) + ' sem nome.', 'pedido');
          const tipo = texto(v.tipo) || tipoPeloNome(nome);
          if (TIPOS_VAR.indexOf(tipo) < 0) throw new ErroAgracta(nome + ': tipo ' + TIPOS_VAR.join(', ') + '.', 'pedido');
          const cfg = {};
          if (v.sub != null) cfg.sub = inteiro(v.sub, 1, 1, 50, nome + ': sub-amostras');
          if (tipo === 'razao') cfg.N = inteiro(v.N, 0, 0, 100000, nome + ': N');
          if (tipo === 'escala') {
            const dn = app._avEscalaDoNome(nome);
            cfg.escalaMin = v.escalaMin != null ? Number(v.escalaMin) : (dn ? dn.min : 0);
            cfg.escalaMax = v.escalaMax != null ? Number(v.escalaMax) : (dn ? dn.max : NaN);
            cfg.escalaModo = texto(v.escalaModo) === 'indice' ? 'indice' : (texto(v.escalaModo) === 'nota' || /\bnotas?\b|fitotox/i.test(nome) ? 'nota' : 'indice');
            cfg.escalaLegenda = texto(v.legenda);
            if (!cfg.escalaLegenda) throw new ErroAgracta(nome + ': escala pede a legenda (uma nota e o significado por linha).', 'pedido');
          }
          if (texto(v.sentido) === 'maior') cfg.sentido = 'maior';
          const semControle = (tipo === 'escala' && cfg.escalaModo === 'nota') || v.calculoControle === 'nenhum' || !ref;
          cfg.calculoControle = semControle ? 'nenhum' : 'auto';
          if (!semControle) {
            cfg.referencia = texto(v.referencia) || ref;
            if (!s.tratamentos.some((t) => t.id === cfg.referencia)) throw new ErroAgracta(nome + ': referência ' + cfg.referencia + ' não é tratamento do estudo.', 'pedido');
          }
          const datas = lista(v.datas).map(texto).filter(Boolean);
          const r = { nome, tipo, cfg };
          if (datas.length) r.datas = datas;
          return r;
        }) };
        try { app.ProtocoloAvaliacaoCore.preparar(s, p, []); } catch (e) { throw new ErroAgracta('Regras de avaliação: ' + e.message, 'pedido'); }
        s.avaliacaoProtocolo = p;
      }
      app.gerarAvaliacoesAuto(s);
      /* Data de variável que não cai em nenhuma avaliação da agenda nunca seria
         avaliada, e a avaliação sem variável nenhuma aparecia como concluída. */
      const agenda = lista(s.avaliacoes).map((v) => v.data).filter(Boolean);
      lista((s.avaliacaoProtocolo || {}).variaveis).forEach((r) => {
        const fora = lista(r.datas).filter((d) => agenda.indexOf(d) < 0);
        if (fora.length) throw new ErroAgracta(r.nome + ': ' + fora.map((d) => app.isoToBR(d)).join(', ') + ' não está na agenda de avaliações (' + (agenda.map((d) => app.isoToBR(d)).join(', ') || 'vazia') + ').', 'pedido');
      });
      if (s.randomizado) app.ensureStudyRandomizacao(s);
      else s.randomizacao = null;
      app.logStudyAuditInObject(s, 'Criação do Estudo', 'Pelo agente: código "' + s.codigo + '", ' + s.tratamentos.length + ' tratamentos, ' +
        s.numRepeticoes + ' repetições, ' + s.delineamento + (s.randomizado ? ', sorteado' : '') + '. Protocolo em rascunho (não aprovado).', { origem: ORIGEM });
      s._ts = app._agoraTS(); /* estudo novo: o carimbo nasce aqui */
      cc.st.data[cc.qid].estudos.push(s);
      /* O nome do documento é o id codificado: procurar o id em claro no nome
         falhava, e o estudo novo entrava com ordem 0 (testadores, 26/12). */
      const flatNovo = app.AgractaFirebase.splitState(cc.st).estudos || {};
      docEstudo = Object.keys(flatNovo).find((k) => flatNovo[k] && flatNovo[k].id === id) || '';
      const rot = (() => { try { return app._parcelaRotulos(s); } catch (e) { return {}; } })();
      const croqui = s.randomizacao && lista(s.randomizacao.ordem).length
        ? [...new Set(s.randomizacao.ordem.map((o) => o.rep))].map((r) => 'Bloco ' + r + ': ' +
          s.randomizacao.ordem.filter((o) => o.rep === r).sort((x, y) => x.parcela - y.parcela).map((o) => o.campo || rot[o.tratId + 'R' + o.rep] || o.tratId).join(' ')).slice(0, 12)
        : [];
      return { celulas: 1 + lista(s.avaliacoes).length, resumo: {
        estudo: s.codigo, id: s.id, quadra: q.nome || q.id, local: interno.nomeLocal(ac, q) || '',
        tipo: s.tipoEstudo, cultura: s.cultura || '', alvo: s.alvo || '', delineamento: s.delineamento, repeticoes: s.numRepeticoes,
        sorteado: !!s.randomizado,
        /* Até 4 repetições o app usa o modelo padrão da planilha
           (Randomizacoes_ordem_final): o bloco A sai em ordem 1, 2, 3… e o mesmo
           número de tratamentos dá sempre o mesmo croqui. Dizer isso, para não
           parecer sorteio viciado (22/12). */
        randomizacao: !s.randomizado ? 'sem sorteio (ordem sequencial)'
          : (s.randomizacao && s.randomizacao.modelo === 'planilha' ? 'modelo padrão da planilha (bloco A em ordem; mesmo croqui para o mesmo número de tratamentos)' : 'sorteio pela semente do estudo'),
        tamanhoParcela: (s.protocolo && s.protocolo.tamanhoParcela) || '',
        tratamentos: s.tratamentos.map((t) => ({ id: t.id, produto: t.produto, dose: t.dose ? (app.doseTextoDe(s, t.dose) || t.dose) : '',
          papel: PAPEL_ROTULO[t.papelControle] || t.papelControle,
          ingredienteAtivo: t.ingredienteAtivo || undefined, obs: t.obs || undefined })),
        aplicacoes: { inicio: s.dataInicio || '', numero: s.numAplicacoes, intervaloDias: s.intervaloDias },
        avaliacoesProgramadas: lista(s.avaliacoes).map((x) => texto(x.data).slice(0, 10)),
        variaveis: s.avaliacaoProtocolo ? s.avaliacaoProtocolo.variaveis.map((v) => v.nome + ' (' + v.tipo + (v.cfg.calculoControle === 'auto' ? ', controle vs ' + v.cfg.referencia : '') + ')') : [],
        /* Tudo o que vai gravado, não só o resumo (testadores, 26/12). */
        detalhes: {
          descricao: s.descricao || undefined, variedade: s.variedade || undefined, plantio: s.plantio || undefined,
          volumeCalda: (s.protocolo && s.protocolo.volumeCalda) ? s.protocolo.volumeCalda + ' L/ha' : undefined,
          metodoAplicacao: (s.protocolo && s.protocolo.metodoAplicacao) || s.metodoAplicacao || undefined,
          variaveis: s.avaliacaoProtocolo ? s.avaliacaoProtocolo.variaveis.map((v) => {
            const c = v.cfg || {}, o = { nome: v.nome, tipo: v.tipo };
            if (c.N != null) o.N = c.N;
            if (c.sub != null) o.subamostras = c.sub;
            if (v.tipo === 'escala') { o.escala = (c.escalaMin || 0) + ' a ' + c.escalaMax + ' (' + (c.escalaModo || 'indice') + ')'; o.legenda = c.escalaLegenda || ''; }
            if (c.sentido) o.sentido = c.sentido;
            if (lista(v.datas).length) o.datas = v.datas.slice();
            return o;
          }) : []
        },
        croqui, protocolo: 'rascunho: aprovar e assinar ficam no app', avisos
      } };
    }, (depois) => {
      /* Ordem do estudo na quadra: depois dos que já existem. */
      const d = (depois.estudos || {})[docEstudo];
      if (!d) throw new ErroAgracta('Não achei o documento do estudo novo para pôr a ordem na quadra. Nada foi gravado.', 'banco');
      d.order = ordem;
    });
  }

  /* ---------- baixa de estoque de uma aplicação registrada ----------
     A mesma do botão "conferir baixa em lote" do app (Victor, 23/12): baixa dos
     lotes o que a memória de cálculo da aplicação manda e ainda não saiu, com a
     linha "Baixa em lote" na trilha. Nunca refaz o que já saiu (a chave impede)
     e não estorna nem ajusta: ajuste de lote é no app, com motivo. */
  async function baixarEstoque(sessao, a) {
    a = a || {};
    exigirEscrita(sessao);
    const c = await carregar(sessao, a.estudo);
    if (app.estudoFinalizado(c.s)) throw new ErroAgracta('O estudo ' + (c.s.codigo || c.s.id) + ' está finalizado.', 'travado');
    const aps = lista(c.s.aplicacoes).filter((x) => x && x.data)
      .sort((p, q) => (texto(p.data) + ' ' + texto(p.hora || (p.inicio && p.inicio.hora) || '99:99')).localeCompare(texto(q.data) + ' ' + texto(q.hora || (q.inicio && q.inicio.hora) || '99:99')));
    const k = texto(a.aplicacao);
    if (!k) throw new ErroAgracta('Diga qual aplicação: número (1, 2…), id ou data (AAAA-MM-DD). O estudo tem: ' +
      aps.map((x, i) => 'APL ' + (i + 1) + ' ' + texto(x.data).slice(0, 10)).join(', ') + '.', 'pedido');
    let ap = aps.find((x) => x.id === k) || (/^\d+$/.test(k) ? aps[Number(k) - 1] : null);
    if (!ap) { const xs = aps.filter((x) => texto(x.data).slice(0, 10) === k.slice(0, 10)); if (xs.length > 1) throw new ErroAgracta('Há mais de uma aplicação em ' + k + '; use o número (APL n).', 'pedido'); ap = xs[0]; }
    if (!ap) throw new ErroAgracta('Não achei a aplicação ' + k + '.', 'nao_encontrado');
    const nAp = aps.indexOf(ap) + 1;
    if (!ap.memoriaCalculo) throw new ErroAgracta('A APL ' + nAp + ' não tem memória de cálculo; sem ela não há o que baixar. Abra a aplicação no app e salve.', 'pedido');
    /* O banco de itens entra na caixa só para esta gravação. */
    const docsItens = await fb.listar(sessao, 'itens');
    const flatI = { locais: {}, quadras: {}, estudos_arquivo: {}, estudos: {}, aplicacoes: {}, avaliacoes: {}, lancamentos: {}, notas_campo: {}, randomizacoes: {}, itens: {}, equipamentos: {}, tarefas: {}, config: {}, media: {} };
    docsItens.forEach((d) => { flatI.itens[d._nome] = d; c.banco.itens = c.banco.itens || {}; c.banco.itens[d._nome] = d; });
    const stI = app.AgractaFirebase.buildState(interno.embrulhar(flatI), {});
    c.st.itens = stI.itens || {}; c.st.itensts = stI.itensts || {};
    c.colecoes = COLECOES.concat(['itens']);
    c.antes = manterOrdem(c.banco, app.AgractaFirebase.splitState(c.st));
    /* O app guarda o banco de itens em variáveis globais. Duas baixas ao mesmo
       tempo (outra sessão, ou a mesma pessoa duas vezes) cruzavam essas variáveis
       entre um await e outro: a segunda via os itens da primeira (2ª rodada do
       Antigravity, QA-02). Agora elas só valem dentro do passo síncrono da
       mudança e voltam ao que eram na mesma volta. */
    return await aplicar(sessao, a, c, (cc) => {
      const guarda = { ITENS: app.ITENS, ITENS_TS: app.ITENS_TS };
      app.ITENS = cc.st.itens; app.ITENS_TS = cc.st.itensts;
      try {
        const s = cc.s;
        const nTrilha = lista(s.audit).length;
        const r = app.aplicacaoBaixarLotes(s, cc.qid, ap);
        if (!r) throw new ErroAgracta('Não consegui montar a baixa da APL ' + nAp + '.', 'banco');
        /* Tratamento com produto e sem lote ligado: a baixa não sai, e antes nada
           avisava (testadores, 26/12). */
        const semLote = lista(s.tratamentos).filter((t) => t && texto(t.produto) && t.papelControle !== 'sem_intervencao' && !(t.loteRef && t.loteRef.loteId)).map((t) => t.id);
        if (!r.feitas.length) {
          const motivo = r.avisos.length ? ': ' + r.avisos.map((x) => (x.tratamentoId ? x.tratamentoId + ' · ' : '') + (x.nome ? x.nome + ': ' : '') + (x.motivo || '')).join('; ')
            : (lista(ap.consumos).length ? ' (as baixas já saíram)' : (semLote.length ? ' (sem lote ligado: ' + semLote.join(', ') + '; ligue o lote no tratamento, no app)' : ' (nenhuma quantidade na memória de cálculo)'));
          throw new ErroAgracta('Nada a baixar na APL ' + nAp + motivo + '.', 'pedido');
        }
        /* A linha da baixa na trilha diz que foi o agente. */
        lista(s.audit).slice(nTrilha).forEach((e) => { if (e && typeof e === 'object') e.origem = ORIGEM; });
        ap._ts = carimbo(app, ap._ts);
        cc.st.itens = app.ITENS; cc.st.itensts = app.ITENS_TS;
        return { celulas: r.feitas.length, resumo: { estudo: s.codigo || s.id,
          aplicacao: { n: nAp, data: texto(ap.data).slice(0, 10) },
          /* Validade e aviso de lote vencido, como no app (QA-07): a prévia tem
             que dizer isso antes do OK. */
          baixas: r.feitas.map((f) => Object.assign({ tratamento: f.tratamentoId, item: f.nome, quantidade: f.quantidade, unidade: f.unidade, lote: f.codigo, saldoDepois: f.saldoApos },
            f.validade ? { validade: texto(f.validade).slice(0, 10) } : {},
            f.vencido ? { aviso: 'Lote vencido na data da aplicação' + (f.validade ? ' (validade ' + texto(f.validade).slice(0, 10) + ')' : '') + '.' } : {})),
          lotesVencidos: r.feitas.some((f) => f.vencido) ? r.feitas.filter((f) => f.vencido).map((f) => f.codigo) : undefined,
          naoBaixado: (r.avisos.length || semLote.length) ? r.avisos.map((x) => ({ tratamento: x.tratamentoId, item: x.nome, motivo: x.motivo }))
            .concat(semLote.filter((id) => !r.feitas.some((f) => f.tratamentoId === id) && !r.avisos.some((x) => x.tratamentoId === id)).map((id) => ({ tratamento: id, motivo: 'sem lote ligado no tratamento' }))) : undefined,
          memoriaRefeita: (r.memoriaCorrigida && r.memoriaCorrigida.length) ? { tratamentos: r.memoriaCorrigida,
            motivo: 'Produto do banco com "+" no nome estava como mistura sem dose; refeito com as mesmas entradas, a anterior fica no histórico.' } : undefined } };
      } finally {
        app.ITENS = guarda.ITENS; app.ITENS_TS = guarda.ITENS_TS;
      }
    });
  }

  return {
    criarEstudo,
    baixarEstoque,
    lancarNotas: notasTool('lancar'),
    corrigirNota: notasTool('corrigir'),
    registrarDesvio,
    declararParcelaPerdida,
    novaAvaliacao,
    registrarAplicacao,
    _carregar: carregar
  };
}

module.exports = { criarEscrita, ORIGEM };
