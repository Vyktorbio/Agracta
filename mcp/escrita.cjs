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
const { ErroAgracta } = require('./firebase.cjs');

const ORIGEM = 'agente MCP';
const COLECOES = ['estudos', 'aplicacoes', 'avaliacoes', 'lancamentos'];

function lista(v) { return Array.isArray(v) ? v : []; }
function texto(v) { return v == null ? '' : String(v).trim(); }
function normal(v) { return texto(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' '); }
function compacto(v) { return normal(v).replace(/[\s._-]+/g, ''); }
function clone(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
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

function criarEscrita({ fb, app, interno, agora, teto }) {
  agora = agora || (() => Date.now());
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
    return () => { c.n += n; };
  }

  function exigirEscrita(sessao) {
    if (!sessao || !sessao.escrita) {
      throw new ErroAgracta('Esta conexão do agente só lê. Para gravar, a conta precisa estar liberada para escrita no servidor ' +
        'e o conector precisa ser conectado de novo (desconectar e conectar), para a permissão nova valer.', 'sem_escrita');
    }
  }

  /* ---------- carregar o estudo direto do banco (sem cópia curta) ---------- */
  async function carregar(sessao, chave) {
    const ac = await interno.acervo(sessao);
    const ref = interno.acharDoc(ac, chave);
    const [docs, aps, avs, lancs] = await Promise.all([
      fb.consultar(sessao, 'estudos', [['id', 'EQUAL', ref.id]]),
      fb.consultar(sessao, 'aplicacoes', [['estudoId', 'EQUAL', ref.id]]),
      fb.consultar(sessao, 'avaliacoes', [['estudoId', 'EQUAL', ref.id]]),
      fb.consultar(sessao, 'lancamentos', [['avaliacaoKey', 'GREATER_THAN_OR_EQUAL', ref.id + '|'], ['avaliacaoKey', 'LESS_THAN', ref.id + '|\uf8ff']])
    ]);
    const doc = docs.find((d) => d._nome === ref._nome) || docs[0];
    if (!doc) throw new ErroAgracta('O estudo ' + chave + ' não está mais no banco.', 'nao_encontrado');
    const r = interno.remontar(ac, doc, aps, avs, lancs);
    const st = r.st;
    const qd = st.data[r.qid];
    const i = lista(qd.estudos).findIndex((x) => x && x.id === doc.id);
    const s = app.normalizeStudy(qd.estudos[i]);
    qd.estudos[i] = s;
    /* Documento do banco por nome, com o updateTime da leitura (precondição). */
    const banco = {};
    COLECOES.forEach((c) => { banco[c] = {}; });
    banco.estudos[doc._nome] = doc;
    aps.forEach((d) => { banco.aplicacoes[d._nome] = d; });
    avs.forEach((d) => { banco.avaliacoes[d._nome] = d; });
    lancs.forEach((d) => { banco.lancamentos[d._nome] = d; });
    const antes = app.AgractaFirebase.splitState(st);
    return { ac, st, qid: r.qid, s, banco, antes };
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
    COLECOES.forEach((col) => {
      const a = c.antes[col] || {}, d = depois[col] || {};
      Object.keys(a).forEach((id) => {
        if (!d[id]) throw new ErroAgracta('A mudança apagaria ' + col + '/' + id + '; o agente não apaga registro.', 'pedido');
      });
      Object.keys(d).forEach((id) => {
        if (a[id] && estavel(a[id]) === estavel(d[id])) return;
        const noBanco = c.banco[col][id];
        const anterior = noBanco ? interno.embrulhar(noBanco) : null;
        const reg = app.VersoesCore.registro({ colecao: col, docId: id, acao: noBanco ? 'alterar' : 'criar', anterior }, 0);
        docs.push({ colecao: col, id, dados: d[id], atualizado: noBanco ? noBanco._atualizado : '',
          anterior: reg.anterior == null ? null : reg.anterior, grande: !!reg.grande });
      });
    });
    return docs;
  }
  /* O código da prévia cobre O QUE muda (o resumo que a pessoa ouviu) e A
     VERSÃO de cada documento lido. Carimbos de hora ficam fora: mudam a cada
     chamada sem mudar nada do que foi combinado. */
  function conferencia(docs, resumo, email) {
    return crypto.createHash('sha256').update(estavel([email, resumo, docs.map((d) => [d.colecao, d.id, d.atualizado])])).digest('base64url').slice(0, 16);
  }

  /* Prévia ou gravação. `mudar(c, avisos)` muda o estudo na caixa e devolve
     {resumo, celulas}. */
  async function executar(sessao, a, chaveEstudo, mudar) {
    exigirEscrita(sessao);
    const c = await carregar(sessao, chaveEstudo);
    if (app.estudoFinalizado(c.s)) {
      throw new ErroAgracta('O estudo ' + (c.s.codigo || c.s.id) + ' está finalizado. Para mudar, ele precisa ser reaberto no app, com motivo.', 'travado');
    }
    const nome = await nomeDe(sessao);
    let saida;
    comoPessoa(sessao, nome, (avisos) => { saida = mudar(c, avisos); });
    const depois = app.AgractaFirebase.splitState(c.st);
    const docs = planoDe(c, depois);
    if (!docs.length) return Object.assign({ gravado: false, mudou: false }, saida.resumo, { aviso: 'Nada a mudar.' });
    const cod = conferencia(docs, saida.resumo, sessao.email);
    if (!a.confirmar || texto(a.conferencia) !== cod) {
      return Object.assign({ gravado: false, previa: true }, saida.resumo, {
        conferencia: cod,
        aviso: (a.confirmar && texto(a.conferencia) !== cod
          ? 'O estudo mudou desde a prévia, ou o código não confere. Esta é a prévia nova. '
          : '') + 'Nada foi gravado. Repita para a pessoa o que vai mudar; com o OK dela, chame de novo com confirmar: true e esta conferência.'
      });
    }
    const debitar = contar(sessao.email, Math.max(1, saida.celulas || 1));
    const r = await fb.gravar(sessao, async () => ({ docs, porNome: nome, appVersion: VERSAO }));
    debitar();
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
    if (!xs.length) xs = avs.filter((x) => texto(x.data).slice(0, 10) === k.slice(0, 10));
    if (!xs.length) throw new ErroAgracta('Não achei a avaliação ' + k + '.', 'nao_encontrado');
    if (xs.length > 1) throw new ErroAgracta('Há ' + xs.length + ' avaliações em ' + k + '. Use o id: ' + xs.map((x) => x.id).join(', ') + '.', 'pedido');
    return xs[0];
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
        if (av.carimbo && av.carimbo.rubrica) {
          throw new ErroAgracta('A avaliação de ' + texto(av.data).slice(0, 10) + ' está assinada. Mudança em avaliação assinada só no app: reabrir com motivo e assinar de novo.', 'travado');
        }
        const dupla = app.avDupla(av);
        let leitor = texto(a.leitor).toUpperCase();
        if (dupla && ['A', 'B'].indexOf(leitor) < 0) throw new ErroAgracta('Esta avaliação tem leitura dupla. Diga de quem é a leitura: leitor A ou B.', 'pedido');
        if (!dupla) leitor = '';
        const base = app._avBaseDe(av, false, c.qid, s.id);
        if (dupla) app.avSetQuem(leitor);
        const fonteNotas = dupla ? app.avNotasVisiveis(av) : (av.notas || {});
        const fonteBruto = dupla ? app.avBrutoVisivel(av) : (av.bruto || {});
        app._avGrid = { variaveis: lista(av.variaveis).slice(), notas: clone(fonteNotas || {}), tipos: av.tipos || {},
          meta: clone(av.notasMeta || {}), varcfg: av.varcfg || {}, bruto: clone(fonteBruto || {}) };
        app._avHerdarN(s, av, app._avGrid);
        const G = app._avGrid;
        const rows = app._avRowsForStudy(s, false), rot = app._parcelaRotulos(s);
        const linhas = [], erros = [];
        itens.forEach((it, idx) => {
          const onde = 'Nota ' + (idx + 1) + ': ';
          try {
            const row = acharParcela(s, rows, rot, it.parcela);
            const v = acharVar(av, it.variavel);
            const rotulo = rot[row.key] || row.key;
            if (app.AvaliacaoCore.perdida(s, row, av)) throw new ErroAgracta(rotulo + ' está declarada perdida nesta data.', 'pedido');
            if (app.AvaliacaoCore.naoAplicavel && app.AvaliacaoCore.naoAplicavel(av, row, v)) throw new ErroAgracta(v + ' não se aplica a ' + rotulo + '.', 'pedido');
            if (typeof app._avEhFormula === 'function' && app._avEhFormula(G, v)) throw new ErroAgracta(v + ' é coluna calculada; não se lança.', 'pedido');
            const cfg = app._avCfg(G, v);
            const antes = valorTexto((G.notas[row.key] || {})[v]);
            const brutoAntes = clone(((G.bruto || {})[row.key] || {})[v] || null);
            const temAntes = antes.trim() !== '' || (brutoAntes && ((brutoAntes.sub || []).some((x) => texto(x) !== '') || texto(brutoAntes.n) !== ''));
            if (modo === 'lancar' && temAntes) throw new ErroAgracta(rotulo + ' · ' + v + ' já tem valor (' + (antes || 'sub-amostras') + '). Para trocar, use corrigir_nota com motivo.', 'pedido');
            if (modo === 'corrigir' && !temAntes) throw new ErroAgracta(rotulo + ' · ' + v + ' está vazia; use lancar_notas.', 'pedido');
            const n0 = avisos.length;
            if (cfg.tipo === 'razao') {
              if (it.n == null) throw new ErroAgracta(v + ' é razão n/N: mande n (e N, se não for o padrão).', 'pedido');
              if (it.N != null) app._avWriteBruto(row.key, v, 'N', String(it.N), false);
              app._avWriteBruto(row.key, v, 'n', String(it.n), false);
              const cel = ((G.bruto || {})[row.key] || {})[v] || {};
              if (texto(cel.N) === '') throw new ErroAgracta(v + ': falta o N (avaliados) de ' + rotulo + '.', 'pedido');
            } else if (app._avUsaBruto(cfg)) {
              const subs = lista(it.subamostras).length ? lista(it.subamostras) : (it.valor != null && cfg.sub === 1 ? [it.valor] : null);
              if (!subs) throw new ErroAgracta(v + ' tem ' + cfg.sub + ' sub-amostras: mande subamostras (lista com ' + cfg.sub + ' valores).', 'pedido');
              if (subs.length > cfg.sub) throw new ErroAgracta(v + ' tem ' + cfg.sub + ' sub-amostras; vieram ' + subs.length + '.', 'pedido');
              subs.forEach((x, i) => { app._avWriteBruto(row.key, v, 's' + i, x == null ? '' : String(x), false); });
            } else {
              if (it.valor == null || texto(it.valor) === '') throw new ErroAgracta('Falta o valor de ' + rotulo + ' · ' + v + '.', 'pedido');
              const inteiro = cfg.tipo === 'contagem' && !app._avEhMedidaLivre(v);
              const lido = app._avLerDigitado(String(it.valor), inteiro);
              if (lido.erro) throw new ErroAgracta(lido.erro, 'pedido');
              if (cfg.tipo === 'pct' && lido.n > 100 && app._avTetoPct(v)) throw new ErroAgracta(v + ': ' + lido.n + '% passa de 100%.', 'pedido');
              if (!G.notas[row.key]) G.notas[row.key] = {};
              const novo = String(lido.n);
              if (valorTexto(G.notas[row.key][v]) !== novo) { G.notas[row.key][v] = novo; app._avTouchCell(row.key, v); }
            }
            if (avisos.length > n0) throw new ErroAgracta(avisos.slice(n0).join(' '), 'pedido');
            const depois = valorTexto((G.notas[row.key] || {})[v]);
            const brutoDepois = ((G.bruto || {})[row.key] || {})[v] || null;
            linhas.push({ parcela: rotulo, variavel: v, de: antes === '' ? null : antes, para: depois === '' ? null : depois,
              bruto: brutoDepois && (brutoDepois.sub || brutoDepois.n != null) ? clone(brutoDepois) : undefined, leitor: leitor || undefined });
          } catch (e) {
            if (!(e instanceof ErroAgracta)) throw e;
            erros.push(onde + e.message);
          }
        });
        if (erros.length) throw new ErroAgracta('Nada foi gravado. ' + erros.join(' | '), 'pedido');
        /* Copia de volta como _avPersistNow, sem tela. */
        av.notasMeta = G.meta || {};
        if (dupla) {
          const L = app.avAvaliadores(av)[leitor];
          L.notas = G.notas; L.bruto = G.bruto || {}; L._ts = app._agoraTS();
          app.avConsolidar(av);
        } else {
          av.notas = G.notas; av.bruto = G.bruto || {};
        }
        av._ts = app._agoraTS();
        const r = app._avTrilhaResumo(base, av);
        if (r.mudou) {
          app.logStudyAuditInObject(s, r.acao, (modo === 'corrigir' ? 'Correção pelo agente: ' : 'Lançamento pelo agente: ') + r.details,
            { avid: av.id, mudancas: r.mudancas && r.mudancas.length ? r.mudancas.slice(0, 80) : null,
              total_mudancas: r.mudancas ? r.mudancas.length : r.total, motivo: motivo || null, origem: ORIGEM });
          s._ts = app._agoraTS();
        }
        let p = null; try { p = app.AvaliacaoCore.avaliacao(s, av); } catch (e) { p = null; }
        return { celulas: linhas.length, resumo: { estudo: s.codigo || s.id, avaliacao: av.id, data: texto(av.data).slice(0, 10),
          leitor: leitor || undefined, motivo: motivo || undefined, notas: linhas,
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
      const quando = texto(a.data).slice(0, 10);
      const dv = { id: 'dv' + agora().toString(36), data: quando || app.todayISO(), descricao: desc,
        impacto: texto(a.impacto) || 'não avaliado', acao: texto(a.acao), registradoEm: new Date(agora()).toISOString(),
        por: sessao.email, origem: ORIGEM };
      if (!Array.isArray(s.desvios)) s.desvios = [];
      s.desvios.push(dv);
      app.logStudyAuditInObject(s, 'Desvio de protocolo', (quando ? (app.isoToBR(quando) + ' — ') : '') + desc + ' · Impacto: ' + dv.impacto, { origem: ORIGEM });
      s._ts = app._agoraTS();
      return { celulas: 1, resumo: { estudo: s.codigo || s.id, desvio: { data: dv.data, descricao: desc, impacto: dv.impacto, acao: dv.acao || undefined } } };
    });
  }

  return {
    lancarNotas: notasTool('lancar'),
    corrigirNota: notasTool('corrigir'),
    registrarDesvio,
    _carregar: carregar
  };
}

module.exports = { criarEscrita, ORIGEM };
