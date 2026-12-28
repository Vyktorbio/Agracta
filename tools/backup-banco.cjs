#!/usr/bin/env node
/* Backup automático do banco — Agracta (lacuna L6 da validação)
 * ============================================================================
 * Até a versão 472 o único backup era o manual: Menu → Backup (arquivo) →
 * Exportar, no aparelho de alguém. Se ninguém lembrasse, não havia cópia; e a
 * exportação do app não leva o histórico, os eventos nem o cadastro.
 *
 * O Firebase tem backup pronto (exportação gerenciada e backups agendados do
 * Firestore), mas os dois exigem o plano pago (Blaze). Este script faz o
 * mesmo serviço no plano gratuito: lê o banco pela API REST do Firestore com
 * uma conta de serviço SÓ DE LEITURA, cifra tudo (backup-cripto.js) e deixa o
 * arquivo para o GitHub Actions guardar como artefato da execução.
 *
 *   copiar   lê o banco, confere o histórico contra o backup anterior e grava
 *            agracta-banco-AAAA-MM-DD.json (cifrado) na pasta de saída.
 *   abrir    decifra um backup para um JSON legível (uso local, com a senha).
 *
 * COTA. O plano gratuito dá 50 000 leituras por dia para a equipe toda (em
 * 19/10/2026 ela acabou de manhã e ninguém sincronizou). Cada documento lido
 * aqui é uma leitura. Por isso:
 *   - antes de ler, o script CONTA os documentos (a contagem custa 1 leitura
 *     a cada 1 000 documentos) e não começa se passar do limite;
 *   - o histórico, que só cresce, vai inteiro no dia 1º de cada mês (ou no
 *     primeiro backup); nos outros dias vai só o que entrou desde o anterior;
 *   - se no primeiro backup o histórico inteiro não couber no limite, vão os
 *     documentos todos e os registros mais recentes que cabem, com aviso.
 *
 * CONFERÊNCIA DO HISTÓRICO (lacuna L2). As regras do banco exigem o registro
 * do histórico em toda mudança de estudo, aplicação e avaliação, e conferem
 * a ação e a presença do conteúdo anterior. O CONTEÚDO do anterior, a regra
 * não tem como comparar. Este script compara: desfaz, a partir do banco de
 * hoje, cada mudança registrada desde o backup anterior (VersoesCore.
 * estadoAntesDe) e o resultado tem de ser igual ao backup anterior. Um
 * registro que mente sobre o que havia antes aparece aqui como diferença, e a
 * execução falha (o arquivo do backup é gravado do mesmo jeito).
 *
 * O que sai em claro (log e resumo da execução, públicos no repositório):
 * só totais. Nomes de documento e o detalhe da conferência vão dentro do
 * arquivo cifrado.
 *
 * CREDENCIAL (uma das duas):
 *   FIREBASE_CHAVE_SA       JSON da chave da conta de serviço (papel
 *                           "Leitor do Cloud Datastore" — só leitura)
 *   FIREBASE_TOKEN_ACESSO   token pronto (uso local; no emulador, "owner")
 * OUTRAS:
 *   AGRACTA_BACKUP_SENHA    senha do cofre (mínimo 16 caracteres)
 *   AGRACTA_PROJETO         projeto (padrão: "default" do .firebaserc)
 *   AGRACTA_FIRESTORE_URL   outro servidor (o teste usa o emulador)
 *   AGRACTA_BACKUP_LIMITE   máximo de leituras por execução (padrão 15000)
 *   GITHUB_STEP_SUMMARY     resumo da execução
 *
 * USO:
 *   node tools/backup-banco.cjs copiar --saida pasta [--anterior arq.json] [--historico auto|completo|novo]
 *   node tools/backup-banco.cjs abrir arq.json [--saida legivel.json]
 * ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const { tokenDaChave } = require('./regras-banco.cjs');
const Cripto = require('../backup-cripto.js');
const Versoes = require('../vendor/versoes-core.js');

const WORKSPACE = 'workspaces/agracta';
const FORA = ['p2p_signal'];            // presença de sessão: some em minutos, não é dado
const PAGINA = 300;
const LIMITE_PADRAO = 15000;

/* ---- valores do Firestore (REST) → objetos simples ---------------------- */
/* Mesma forma que o SDK devolve em d.data(): número é número, mapa é objeto.
   Data/hora vira texto ISO (só aparece em campos do servidor, como `em`). */
function valor(v) {
  if (!v || typeof v !== 'object') return null;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return !!v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('bytesValue' in v) return v.bytesValue;
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return { latitude: v.geoPointValue.latitude || 0, longitude: v.geoPointValue.longitude || 0 };
  if ('arrayValue' in v) return ((v.arrayValue && v.arrayValue.values) || []).map(valor);
  if ('mapValue' in v) return campos((v.mapValue && v.mapValue.fields) || {});
  return null;
}
function campos(f) {
  const o = {};
  Object.keys(f || {}).forEach(k => { o[k] = valor(f[k]); });
  return o;
}
function idDoNome(nome) { return String(nome).split('/').pop(); }

/* ---- cliente REST ------------------------------------------------------ */
class ErroBanco extends Error {
  constructor(status, corpo, onde) {
    const e = (corpo && corpo.error) || (Array.isArray(corpo) && corpo[0] && corpo[0].error) || {};
    super((onde ? onde + ': ' : '') + 'HTTP ' + status + (e.message ? ' — ' + e.message : ''));
    this.status = status;
  }
}

function banco(fetchFn, token, projeto, baseUrl) {
  const raizDocs = (baseUrl || 'https://firestore.googleapis.com').replace(/\/+$/, '') +
    '/v1/projects/' + projeto + '/databases/(default)/documents';
  let leituras = 0;
  async function chamar(metodo, url, corpo, onde) {
    const r = await fetchFn(url, {
      method: metodo,
      headers: Object.assign({ Authorization: 'Bearer ' + token }, corpo ? { 'Content-Type': 'application/json' } : {}),
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new ErroBanco(r.status, j, onde);
    return j;
  }
  return {
    get leituras() { return leituras; },
    nomeDoc: (rel) => 'projects/' + projeto + '/databases/(default)/documents/' + rel,
    async lerDoc(rel) {
      leituras++;
      try { return campos((await chamar('GET', raizDocs + '/' + rel, null, 'ler ' + rel)).fields); }
      catch (e) { if (e.status === 404) return null; throw e; }
    },
    async colecoes(rel) {
      const out = [];
      let pageToken;
      do {
        const j = await chamar('POST', raizDocs + '/' + rel + ':listCollectionIds',
          Object.assign({ pageSize: 100 }, pageToken ? { pageToken } : {}), 'listar as coleções');
        (j.collectionIds || []).forEach(c => out.push(c));
        pageToken = j.nextPageToken;
      } while (pageToken);
      return out.sort();
    },
    async contar(rel, colecao, filtro) {
      const q = { from: [{ collectionId: colecao }] };
      if (filtro) q.where = filtro;
      const j = await chamar('POST', raizDocs + '/' + rel + ':runAggregationQuery', {
        structuredAggregationQuery: { structuredQuery: q, aggregations: [{ alias: 'n', count: {} }] },
      }, 'contar ' + colecao);
      const f = (((Array.isArray(j) ? j[0] : null) || {}).result || {}).aggregateFields || {};
      const n = f.n ? Number(f.n.integerValue) || 0 : 0;
      leituras += Math.max(1, Math.ceil(n / 1000));
      return n;
    },
    async listar(rel, colecao) {
      const out = {};
      let pageToken;
      do {
        const u = raizDocs + '/' + rel + '/' + colecao + '?pageSize=' + PAGINA + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
        const j = await chamar('GET', u, null, 'ler ' + colecao);
        (j.documents || []).forEach(d => { out[idDoNome(d.name)] = campos(d.fields); leituras++; });
        pageToken = j.nextPageToken;
      } while (pageToken);
      return out;
    },
    /* Registros do histórico com rev > desde, em ordem, página a página. */
    async historicoDesde(rel, desde) {
      const out = {};
      let cursor = null;
      for (;;) {
        const q = {
          from: [{ collectionId: 'historico' }],
          where: { fieldFilter: { field: { fieldPath: 'rev' }, op: 'GREATER_THAN', value: { integerValue: String(desde) } } },
          orderBy: [{ field: { fieldPath: 'rev' }, direction: 'ASCENDING' }, { field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
          limit: PAGINA,
        };
        if (cursor) q.startAt = { values: cursor, before: false };
        const j = await chamar('POST', raizDocs + '/' + rel + ':runQuery', { structuredQuery: q }, 'ler o histórico');
        const docs = (Array.isArray(j) ? j : []).filter(x => x.document).map(x => x.document);
        docs.forEach(d => { out[idDoNome(d.name)] = campos(d.fields); });
        leituras += Math.max(1, docs.length);
        if (docs.length < PAGINA) break;
        const ult = docs[docs.length - 1];
        cursor = [ult.fields.rev, { referenceValue: ult.name }];
      }
      return out;
    },
    /* Os `quantos` registros mais recentes do histórico, do mais novo para trás. */
    async historicoRecente(rel, quantos) {
      const out = {};
      let cursor = null, falta = quantos;
      while (falta > 0) {
        const pedido = Math.min(PAGINA, falta);
        const q = {
          from: [{ collectionId: 'historico' }],
          orderBy: [{ field: { fieldPath: 'rev' }, direction: 'DESCENDING' }, { field: { fieldPath: '__name__' }, direction: 'DESCENDING' }],
          limit: pedido,
        };
        if (cursor) q.startAt = { values: cursor, before: false };
        const j = await chamar('POST', raizDocs + '/' + rel + ':runQuery', { structuredQuery: q }, 'ler o histórico');
        const docs = (Array.isArray(j) ? j : []).filter(x => x.document).map(x => x.document);
        docs.forEach(d => { out[idDoNome(d.name)] = campos(d.fields); });
        leituras += Math.max(1, docs.length);
        falta -= docs.length;
        if (docs.length < pedido) break;
        const ult = docs[docs.length - 1];
        cursor = [ult.fields.rev, { referenceValue: ult.name }];
      }
      return out;
    },
  };
}

/* ---- conferência do histórico ------------------------------------------ */
/* `anterior` e `atual` são conteúdos de backup (decifrados). Desfaz no atual
   tudo o que o histórico diz ter acontecido depois do anterior e compara,
   documento a documento, nas coleções com trilha obrigatória. */
function conferirHistorico(anterior, atual) {
  const P = anterior.rev, regs = Object.values((atual.historico || {}).registros || {})
    .filter(r => r && typeof r.rev === 'number' && r.rev > P);
  const flat = {};
  Versoes.COLECOES_TRILHA.forEach(c => { flat[c] = (atual.colecoes || {})[c] || {}; });
  const volta = Versoes.estadoAntesDe(flat, regs, P + 1);
  const irrec = {};
  volta.irrecuperaveis.forEach(x => { irrec[x.colecao + '/' + x.docId] = 1; });
  const diferentes = [];
  let conferidos = 0;
  Versoes.COLECOES_TRILHA.forEach(c => {
    const antes = (anterior.colecoes || {})[c] || {}, refeito = volta.flat[c] || {};
    const ids = {};
    Object.keys(antes).forEach(k => { ids[k] = 1; });
    Object.keys(refeito).forEach(k => { ids[k] = 1; });
    Object.keys(ids).sort().forEach(id => {
      if (irrec[c + '/' + id]) return;
      conferidos++;
      const a = antes[id], b = refeito[id];
      if (a === undefined || b === undefined || Versoes.stable(a) !== Versoes.stable(b))
        diferentes.push({ colecao: c, docId: id, motivo: a === undefined ? 'não existia no backup anterior'
          : b === undefined ? 'sumiu sem registro de apagar' : 'conteúdo anterior não confere' });
    });
  });
  return { desdeRev: P, ateRev: atual.rev, registros: regs.length, conferidos,
    irrecuperaveis: volta.irrecuperaveis.length, diferentes };
}

/* ---- copiar ------------------------------------------------------------ */
function diaDoArquivo(iso) { return String(iso).slice(0, 10); }

async function copiar(db, opcoes) {
  const limite = opcoes.limite || LIMITE_PADRAO;
  const avisos = [];
  const raiz1 = await db.lerDoc(WORKSPACE);
  if (!raiz1) throw new Error('O banco não tem o espaço de trabalho ' + WORKSPACE + '.');
  const nomes = (await db.colecoes(WORKSPACE)).filter(c => FORA.indexOf(c) < 0);
  const dados = nomes.filter(c => c !== 'historico');

  /* 1. contar antes de gastar */
  const contagem = {};
  let total = 0;
  for (const c of dados) { contagem[c] = await db.contar(WORKSPACE, c); total += contagem[c]; }
  if (total + db.leituras > limite)
    throw new Error('O banco tem ' + total + ' documentos fora do histórico, acima do limite de ' + limite +
      ' leituras por backup. Aumente AGRACTA_BACKUP_LIMITE com cuidado: a cota grátis é de 50 000 leituras por dia para a equipe toda.');

  /* 2. decidir o histórico */
  const anterior = opcoes.anterior || null;
  let modo = opcoes.historico || 'auto';
  if (modo === 'auto') modo = (!anterior || String(opcoes.agora || new Date().toISOString()).slice(8, 10) === '01') ? 'completo' : 'novo';
  if (modo === 'novo' && !anterior) modo = 'completo';
  let nHist = 0, cabem = 0;
  if (nomes.indexOf('historico') >= 0) {
    if (modo === 'completo') {
      nHist = await db.contar(WORKSPACE, 'historico');
      if (total + nHist + db.leituras > limite) {
        if (anterior) {
          avisos.push('Histórico completo (' + nHist + ' registros) passaria do limite de leituras: foi só o que entrou desde o backup anterior.');
          modo = 'novo';
        } else {
          /* margem: a raiz é lida de novo no fim */
          cabem = limite - total - db.leituras - 10;
          if (cabem < 1) throw new Error('Não sobram leituras para o histórico dentro do limite de ' + limite + '.');
          modo = 'recente';
        }
      }
    }
  } else modo = 'vazio';

  /* 3. ler */
  const colecoes = {};
  for (const c of dados) colecoes[c] = await db.listar(WORKSPACE, c);
  let registros = {};
  if (modo === 'completo') registros = await db.listar(WORKSPACE, 'historico');
  else if (modo === 'novo') registros = await db.historicoDesde(WORKSPACE, anterior.rev);
  let desdeRev = modo === 'novo' ? anterior.rev : null;
  if (modo === 'recente') {
    registros = await db.historicoRecente(WORKSPACE, cabem);
    desdeRev = Object.values(registros).reduce((m, r) => (typeof r.rev === 'number' && r.rev < m ? r.rev : m), raiz1.rev || 0);
    avisos.push('O histórico tem ' + nHist + ' registros e não cabe no limite de ' + limite + ' leituras: foram os ' +
      Object.keys(registros).length + ' mais recentes. Os anteriores à revisão ' + desdeRev + ' seguem só no banco.');
  }
  const raiz2 = await db.lerDoc(WORKSPACE);
  const consistente = (raiz1.rev || 0) === ((raiz2 && raiz2.rev) || 0);
  if (!consistente) avisos.push('O banco recebeu gravações durante a cópia (revisão ' + raiz1.rev + ' → ' + (raiz2 && raiz2.rev) +
    '). A cópia vale como backup; a conferência do histórico fica para a próxima.');

  const criadoEm = opcoes.agora || new Date().toISOString();
  const conteudo = {
    formato: 1, projeto: opcoes.projeto, criadoEm, rev: raiz1.rev || 0, consistente, raiz: raiz1,
    colecoes,
    historico: { modo, desdeRev, registros },
    avisos,
  };

  /* 4. conferir o histórico contra o backup anterior */
  if (anterior && consistente && anterior.consistente !== false && modo !== 'vazio') {
    if (anterior.rev > conteudo.rev) avisos.push('O backup anterior é de uma revisão mais nova que o banco de hoje (' +
      anterior.rev + ' > ' + conteudo.rev + '). O banco voltou no tempo? Conferência não feita.');
    else conteudo.auditoria = conferirHistorico(anterior, conteudo);
  } else if (anterior) avisos.push('Conferência do histórico não feita nesta execução.');

  const documentos = Object.keys(colecoes).reduce((n, c) => n + Object.keys(colecoes[c]).length, 0);
  return { conteudo, resumo: {
    data: diaDoArquivo(criadoEm), rev: conteudo.rev, colecoes: Object.keys(colecoes).length, documentos,
    historico: modo, registrosHistorico: Object.keys(registros).length, leituras: db.leituras,
    auditoria: conteudo.auditoria ? { registros: conteudo.auditoria.registros, conferidos: conteudo.auditoria.conferidos,
      irrecuperaveis: conteudo.auditoria.irrecuperaveis, diferentes: conteudo.auditoria.diferentes.length } : null,
    avisos,
  } };
}

function resumoMarkdown(r, arquivo, bytes) {
  const l = ['## Backup do banco — ' + r.data, '',
    '| | |', '|---|---|',
    '| Revisão do banco | ' + r.rev + ' |',
    '| Documentos | ' + r.documentos + ' em ' + r.colecoes + ' coleções |',
    '| Histórico | ' + ({ completo: 'completo', novo: 'só o novo desde o backup anterior', recente: 'só a parte recente', vazio: 'vazio' }[r.historico] || r.historico) +
      ' (' + r.registrosHistorico + ' registros) |',
    '| Leituras gastas | ' + r.leituras + ' |',
    '| Arquivo | ' + arquivo + ' (' + Math.round(bytes / 1024) + ' KB, cifrado) |'];
  if (r.auditoria) l.push('| Conferência do histórico | ' + (r.auditoria.diferentes
    ? '**' + r.auditoria.diferentes + ' diferença(s)** — o detalhe está dentro do backup (abrir com a senha)'
    : 'confere: ' + r.auditoria.conferidos + ' documentos, ' + r.auditoria.registros + ' registros desfeitos') +
    (r.auditoria.irrecuperaveis ? '; ' + r.auditoria.irrecuperaveis + ' grande(s) demais para conferir' : '') + ' |');
  else l.push('| Conferência do histórico | não feita (sem backup anterior que abrisse) |');
  if (r.avisos.length) { l.push('', '**Avisos**', ''); r.avisos.forEach(a => l.push('- ' + a)); }
  return l.join('\n') + '\n';
}

/* ---- linha de comando -------------------------------------------------- */
function projetoPadrao(raiz) {
  try { return JSON.parse(fs.readFileSync(path.join(raiz, '.firebaserc'), 'utf8')).projects.default; }
  catch (e) { return null; }
}
function opcao(args, nome) {
  const i = args.indexOf(nome);
  if (i < 0) return null;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
}

async function principal(argv, env, fetchFn, raiz) {
  const args = argv.slice();
  const saida = opcao(args, '--saida'), arqAnterior = opcao(args, '--anterior'), historico = opcao(args, '--historico');
  const acao = args[0];
  const senha = env.AGRACTA_BACKUP_SENHA || '';
  if (acao === 'abrir') {
    if (!args[1]) { console.error('uso: node tools/backup-banco.cjs abrir arq.json [--saida legivel.json]'); return 2; }
    try {
      const c = await Cripto.decifrar(JSON.parse(fs.readFileSync(args[1], 'utf8')), senha);
      const txt = JSON.stringify(c, null, 2) + '\n';
      if (saida) fs.writeFileSync(saida, txt); else process.stdout.write(txt);
      return 0;
    } catch (e) { console.error(e.message); return 1; }
  }
  if (acao !== 'copiar' || !saida || (historico && ['auto', 'completo', 'novo'].indexOf(historico) < 0)) {
    console.error('uso: node tools/backup-banco.cjs copiar --saida pasta [--anterior arq.json] [--historico auto|completo|novo]');
    return 2;
  }
  if (senha.length < Cripto.SENHA_MINIMA) { console.error('Defina AGRACTA_BACKUP_SENHA (mínimo ' + Cripto.SENHA_MINIMA + ' caracteres).'); return 2; }
  const projeto = env.AGRACTA_PROJETO || projetoPadrao(raiz);
  if (!projeto) { console.error('Sem projeto: defina AGRACTA_PROJETO ou o "default" no .firebaserc.'); return 2; }

  let anterior = null;
  if (arqAnterior && fs.existsSync(arqAnterior)) {
    try {
      anterior = await Cripto.decifrar(JSON.parse(fs.readFileSync(arqAnterior, 'utf8')), senha);
      if (anterior.projeto !== projeto) { console.log('Backup anterior é de outro projeto: ignorado.'); anterior = null; }
    } catch (e) { console.log('Backup anterior não abriu (' + e.message + '): este vai completo e sem conferência.'); }
  }

  let token;
  try {
    if (env.FIREBASE_TOKEN_ACESSO) token = env.FIREBASE_TOKEN_ACESSO;
    else if (env.FIREBASE_CHAVE_SA) ({ token } = await tokenDaChave(env.FIREBASE_CHAVE_SA, fetchFn));
    else { console.error('Sem credencial: defina FIREBASE_CHAVE_SA (JSON da chave) ou FIREBASE_TOKEN_ACESSO.'); return 2; }
  } catch (e) { console.error(e.message); return 1; }

  let r;
  try {
    const db = banco(fetchFn, token, projeto, env.AGRACTA_FIRESTORE_URL);
    r = await copiar(db, { projeto, anterior, historico: historico || 'auto',
      limite: Number(env.AGRACTA_BACKUP_LIMITE) || LIMITE_PADRAO, agora: env.AGRACTA_AGORA || null });
  } catch (e) { console.error('BACKUP NÃO FEITO.\n' + e.message); return 1; }

  const arquivo = 'agracta-banco-' + r.resumo.data + '.json';
  const cifrado = await Cripto.cifrar(r.conteudo, senha, { projeto, criadoEm: r.conteudo.criadoEm, rev: r.conteudo.rev });
  const txt = JSON.stringify(cifrado);
  fs.mkdirSync(saida, { recursive: true });
  fs.writeFileSync(path.join(saida, arquivo), txt);
  const md = resumoMarkdown(r.resumo, arquivo, Buffer.byteLength(txt));
  console.log(md);
  if (env.GITHUB_STEP_SUMMARY) { try { fs.appendFileSync(env.GITHUB_STEP_SUMMARY, md); } catch (e) { /* resumo é cortesia */ } }
  if (r.resumo.auditoria && r.resumo.auditoria.diferentes) {
    console.error('A CONFERÊNCIA DO HISTÓRICO ACHOU ' + r.resumo.auditoria.diferentes + ' DIFERENÇA(S). O backup foi gravado; abra-o com a senha para ver quais.');
    return 3;
  }
  return 0;
}

module.exports = { valor, campos, banco, copiar, conferirHistorico, resumoMarkdown, principal, LIMITE_PADRAO };

if (require.main === module) {
  principal(process.argv.slice(2), process.env, globalThis.fetch, path.join(__dirname, '..'))
    .then(code => process.exit(code), e => { console.error(e && e.stack || e); process.exit(1); });
}
