/* Agracta MCP — o login do agente (OAuth 2.1 com PKCE), sem banco próprio.
 *
 * O agente (Claude, ChatGPT...) segue o login padrão de conectores:
 *   1. registra-se em /registrar e recebe um client_id;
 *   2. abre /autorizar no navegador; a página entra com a conta do Agracta
 *      (Google ou e-mail e senha, o mesmo login do app);
 *   3. o servidor confere a conta e devolve um código ao agente;
 *   4. o agente troca o código por uma permissão em /token.
 *
 * Nada disso fica guardado no servidor: client_id, pedido, código e permissões
 * são caixas fechadas (AES-256-GCM) com a senha MCP_SEGREDO, que só o servidor
 * conhece. Trocar MCP_SEGREDO no Render desliga todos os agentes de uma vez.
 *
 * Só entra quem está em MCP_CONTAS (lista de e-mails) E passa nas regras do
 * Agracta agora (administrador, ou membro ativo com a conta vinculada), como o
 * app confere.
 */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ErroAgracta } = require('./firebase.cjs');

const DURACAO = { pedido: 15 * 60, codigo: 5 * 60, acesso: 60 * 60, renovar: 30 * 24 * 3600 };

function criarCofre(segredo) {
  if (!segredo || String(segredo).length < 32) {
    throw new Error('MCP_SEGREDO precisa ter pelo menos 32 caracteres.');
  }
  const chave = crypto.createHash('sha256').update('agracta-mcp|' + segredo).digest();
  function fechar(tipo, obj, segundos, agora) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', chave, iv);
    c.setAAD(Buffer.from(tipo));
    const corpo = Buffer.from(JSON.stringify(Object.assign({}, obj, { exp: Math.floor(agora / 1000) + segundos })));
    const ct = Buffer.concat([c.update(corpo), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64url');
  }
  function abrir(tipo, texto, agora) {
    try {
      const b = Buffer.from(String(texto || ''), 'base64url');
      if (b.length < 29) return null;
      const d = crypto.createDecipheriv('aes-256-gcm', chave, b.subarray(0, 12));
      d.setAAD(Buffer.from(tipo));
      d.setAuthTag(b.subarray(12, 28));
      const obj = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
      if (!(obj.exp > Math.floor(agora / 1000))) return null;
      return obj;
    } catch (e) { return null; }
  }
  return { fechar, abrir };
}

function redirectValido(u) {
  try {
    const x = new URL(u);
    if (x.hash) return false;
    if (x.protocol === 'https:') return true;
    return x.protocol === 'http:' && (x.hostname === 'localhost' || x.hostname === '127.0.0.1' || x.hostname === '[::1]');
  } catch (e) { return false; }
}

function criarOAuth(op) {
  const agora = op.agora || (() => Date.now());
  const cofre = criarCofre(op.segredo);
  const fb = op.fb;
  const contasPermitidas = () => String(op.contas() || '').split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
  const usados = new Map(); // código já trocado -> expira (ms)
  const rtUsados = new Map(); // refresh_token já rotacionado -> expira (ms)
  const revogadas = new Map(); // família revogada -> expira (ms)
  const arquivoEstado = op.arquivoEstado === false
    ? null
    : (op.arquivoEstado || process.env.MCP_ESTADO_ARQUIVO ||
       path.join(os.tmpdir(), 'agracta-mcp-oauth-' + crypto.createHash('sha256').update(String(op.segredo)).digest('hex').slice(0, 16) + '.json'));

  function limparExpirados(t) {
    for (const [k, ate] of usados) if (ate < t) usados.delete(k);
    for (const [k, ate] of rtUsados) if (ate < t) rtUsados.delete(k);
    for (const [k, ate] of revogadas) if (ate < t) revogadas.delete(k);
  }
  function carregarEstado(t) {
    if (!arquivoEstado) return;
    try {
      const d = JSON.parse(fs.readFileSync(arquivoEstado, 'utf8'));
      if (d && typeof d === 'object') {
        const merge = (mapa, obj) => {
          if (!obj || typeof obj !== 'object') return;
          Object.keys(obj).forEach((k) => {
            const ate = Number(obj[k]);
            if (isFinite(ate) && ate >= t) mapa.set(k, Math.max(mapa.get(k) || 0, ate));
          });
        };
        merge(usados, d.usados);
        merge(rtUsados, d.rtUsados);
        merge(revogadas, d.revogadas);
      }
    } catch (e) { /* arquivo ainda não existe ou ilegível: mantém memória */ }
    limparExpirados(t);
  }
  function salvarEstado(t) {
    if (!arquivoEstado) return;
    limparExpirados(t);
    try {
      fs.mkdirSync(path.dirname(arquivoEstado), { recursive: true });
      const paraObj = (m) => { const o = {}; for (const [k, v] of m) o[k] = v; return o; };
      const tmp = arquivoEstado + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({ usados: paraObj(usados), rtUsados: paraObj(rtUsados), revogadas: paraObj(revogadas) }), { mode: 0o600 });
      fs.renameSync(tmp, arquivoEstado);
    } catch (e) { /* sem permissão de disco: mantém proteção em memória */ }
  }
  function rtIdDe(r, bruto) {
    return (r && r.j) ? String(r.j) : ('leg:' + crypto.createHash('sha256').update(String(bruto || '')).digest('hex').slice(0, 24));
  }
  function famDe(r, bruto) {
    return (r && r.fam) ? String(r.fam) : ('leg:' + crypto.createHash('sha256').update(String(bruto || '')).digest('hex').slice(0, 24));
  }
  carregarEstado(agora());

  function permitida(email) { return contasPermitidas().indexOf(String(email || '').toLowerCase()) >= 0; }
  /* Escrita: lista própria (MCP_ESCRITA). Sem ela, ninguém grava pelo agente. A
     permissão emitida guarda se o consentimento já falava de gravação (w): uma
     conexão feita quando o agente só lia continua só lendo até reconectar. */
  const contasEscrita = () => String((op.escrita && op.escrita()) || '').split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
  function podeGravar(email) { return permitida(email) && contasEscrita().indexOf(String(email || '').toLowerCase()) >= 0; }
  const ESCOPOS_VALIDOS = ['agracta.leitura', 'agracta.escrita'];
  function lerEscopos(bruto) {
    const txt = bruto == null ? '' : String(bruto).trim();
    if (!txt) return { ok: true, escrita: true };
    const partes = txt.split(/\s+/);
    if (!partes.every((x) => ESCOPOS_VALIDOS.indexOf(x) >= 0)) return { ok: false, escrita: false };
    return { ok: true, escrita: partes.indexOf('agracta.escrita') >= 0 };
  }

  function metadados(base) {
    return {
      issuer: base,
      authorization_endpoint: base + '/autorizar',
      token_endpoint: base + '/token',
      registration_endpoint: base + '/registrar',
      revocation_endpoint: base + '/revogar',
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['agracta.leitura', 'agracta.escrita']
    };
  }
  function recurso(base) {
    return { resource: base + '/mcp', authorization_servers: [base], scopes_supported: ['agracta.leitura', 'agracta.escrita'], bearer_methods_supported: ['header'] };
  }

  /* RFC 7591. O client_id é a própria lista de endereços de volta, fechada. */
  function registrar(corpo) {
    const uris = corpo && corpo.redirect_uris;
    if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every((u) => typeof u === 'string' && redirectValido(u))) {
      return { status: 400, json: { error: 'invalid_redirect_uri', error_description: 'redirect_uris precisa ser uma lista de endereços https (ou localhost).' } };
    }
    const nome = String((corpo && corpo.client_name) || 'Agente').slice(0, 80);
    const clientId = cofre.fechar('cliente', { r: uris, n: nome }, 10 * 365 * 24 * 3600, agora());
    return { status: 201, json: {
      client_id: clientId, client_id_issued_at: Math.floor(agora() / 1000), client_name: nome, redirect_uris: uris,
      token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code']
    } };
  }
  function cliente(clientId) { return cofre.abrir('cliente', clientId, agora()); }
  function idCurto(clientId) { return crypto.createHash('sha256').update(String(clientId)).digest('base64url').slice(0, 22); }

  /* GET /autorizar: confere o pedido e devolve o "pedido fechado" que a página de
     login carrega até o fim. Erro antes de conhecer o endereço de volta não
     redireciona: vira página de erro (RFC 6749 §4.1.2.1). */
  function iniciar(q) {
    const c = cliente(q.client_id);
    if (!c) return { erro: 'Agente desconhecido. Remova o conector e adicione de novo.' };
    if (!q.redirect_uri || c.r.indexOf(q.redirect_uri) < 0) return { erro: 'Endereço de volta não registrado para este agente.' };
    const volta = (err, desc) => ({ redirecionar: q.redirect_uri + (q.redirect_uri.indexOf('?') >= 0 ? '&' : '?') +
      new URLSearchParams(Object.assign({ error: err, error_description: desc }, q.state ? { state: q.state } : {})).toString() });
    if (q.response_type !== 'code') return volta('unsupported_response_type', 'Só response_type=code.');
    if (!q.code_challenge || q.code_challenge_method !== 'S256') return volta('invalid_request', 'PKCE S256 obrigatório.');
    const esc = lerEscopos(q.scope);
    if (!esc.ok) return volta('invalid_scope', 'Escopo desconhecido. Use agracta.leitura e/ou agracta.escrita.');
    const pedido = cofre.fechar('pedido', { c: idCurto(q.client_id), r: q.redirect_uri, cc: q.code_challenge, s: q.state || '', w: esc.escrita ? 1 : 0 }, DURACAO.pedido, agora());
    let destino = '';
    try { destino = new URL(q.redirect_uri).host; } catch (e) { destino = ''; }
    return { pedido, agente: c.n, destino, escrita: esc.escrita };
  }

  /* POST /autorizar/concluir: a página manda o token de login e o refresh token. */
  async function concluir(f) {
    const p = cofre.abrir('pedido', f.pedido, agora());
    if (!p) return { erro: 'O pedido de conexão venceu. Volte ao agente e conecte de novo.' };
    let conta;
    try { conta = await fb.conferirToken(f.idToken); } catch (e) { return { erro: e.message || 'Login inválido.' }; }
    if (!permitida(conta.email)) {
      return { erro: 'A conta ' + conta.email + ' não está liberada para o agente do Agracta. Nesta fase só a conta do administrador conecta.' };
    }
    if (!f.refreshToken || typeof f.refreshToken !== 'string') return { erro: 'Login incompleto. Tente de novo.' };
    /* O mesmo que o app confere, com o PRÓPRIO token de quem entrou: as regras
       deixam esta conta usar o Agracta (administrador, ou membro ativo dentro da
       janela com a conta vinculada)? O administrador pode não ter cadastro em
       members, por isso a pergunta é às regras e não ao cadastro. */
    const sessao = { email: conta.email, uid: conta.uid, rt: f.refreshToken };
    let cad, pode;
    try { cad = await fb.cadastro(sessao); pode = await fb.podeUsar(sessao); } catch (e) { return { erro: e.message || 'Não consegui ler o Agracta.' }; }
    if (cad && cad.uid && cad.uid !== conta.uid) return { erro: 'O cadastro de ' + conta.email + ' está vinculado a outra conta de login.' };
    if (!pode) {
      return { erro: 'As regras do Agracta não deixaram a conta ' + conta.email + ' ler agora. Elas pedem membro ativo, dentro da janela de horário, com a conta vinculada ao cadastro.' };
    }
    const querEscrita = p.w !== 0;
    const codigo = cofre.fechar('codigo', { c: p.c, r: p.r, cc: p.cc, e: conta.email, u: conta.uid, rt: f.refreshToken, w: (querEscrita && podeGravar(conta.email)) ? 1 : 0,
      j: crypto.randomBytes(12).toString('base64url') }, DURACAO.codigo, agora());
    return { redirecionar: p.r + (p.r.indexOf('?') >= 0 ? '&' : '?') + new URLSearchParams(Object.assign({ code: codigo }, p.s ? { state: p.s } : {})).toString() };
  }

  function emitir(sessao, cid, fam) {
    const familia = fam || crypto.randomBytes(12).toString('base64url');
    const rtJ = crypto.randomBytes(12).toString('base64url');
    const t = agora();
    return {
      access_token: cofre.fechar('acesso', { e: sessao.email, u: sessao.uid, rt: sessao.rt, w: sessao.w ? 1 : 0, fam: familia }, DURACAO.acesso, t),
      token_type: 'Bearer', expires_in: DURACAO.acesso, scope: sessao.w ? 'agracta.leitura agracta.escrita' : 'agracta.leitura',
      refresh_token: cofre.fechar('renovar', { e: sessao.email, u: sessao.uid, rt: sessao.rt, c: cid, w: sessao.w ? 1 : 0, j: rtJ, fam: familia }, DURACAO.renovar, t)
    };
  }
  function erroToken(error, desc) { return { status: 400, json: { error, error_description: desc } }; }

  function token(f) {
    const t = agora();
    carregarEstado(t);
    if (!f.client_id || !cliente(f.client_id)) return { status: 401, json: { error: 'invalid_client' } };
    const cid = idCurto(f.client_id);
    if (f.grant_type === 'authorization_code') {
      const c = cofre.abrir('codigo', f.code, t);
      if (!c || c.c !== cid) return erroToken('invalid_grant', 'Código inválido ou vencido.');
      if (usados.has(c.j)) return erroToken('invalid_grant', 'Código já usado.');
      if (f.redirect_uri !== c.r) return erroToken('invalid_grant', 'redirect_uri diferente do pedido.');
      const desafio = crypto.createHash('sha256').update(String(f.code_verifier || '')).digest('base64url');
      if (!f.code_verifier || desafio !== c.cc) return erroToken('invalid_grant', 'PKCE não confere.');
      if (!permitida(c.e)) return erroToken('invalid_grant', 'Conta não liberada.');
      usados.set(c.j, t + DURACAO.codigo * 1000);
      salvarEstado(t);
      return { status: 200, json: emitir({ email: c.e, uid: c.u, rt: c.rt, w: c.w }, cid) };
    }
    if (f.grant_type === 'refresh_token') {
      const r = cofre.abrir('renovar', f.refresh_token, t);
      if (!r || r.c !== cid) return erroToken('invalid_grant', 'Permissão inválida ou vencida. Conecte de novo.');
      const fam = famDe(r, f.refresh_token);
      if (revogadas.has(fam)) return erroToken('invalid_grant', 'Permissão revogada. Conecte de novo.');
      const rtId = rtIdDe(r, f.refresh_token);
      if (rtUsados.has(rtId)) {
        revogadas.set(fam, t + DURACAO.renovar * 1000);
        salvarEstado(t);
        return erroToken('invalid_grant', 'Reuso detectado; sessão revogada. Conecte de novo.');
      }
      if (!permitida(r.e)) return erroToken('invalid_grant', 'Conta não liberada.');
      let querEscrita = !!r.w;
      if (f.scope != null && String(f.scope).trim() !== '') {
        const esc = lerEscopos(f.scope);
        if (!esc.ok) return erroToken('invalid_scope', 'Escopo desconhecido. Use agracta.leitura e/ou agracta.escrita.');
        if (esc.escrita && !r.w) return erroToken('invalid_scope', 'A permissão original é somente leitura; reconecte para pedir escrita.');
        querEscrita = esc.escrita;
      }
      rtUsados.set(rtId, t + DURACAO.renovar * 1000);
      salvarEstado(t);
      return { status: 200, json: emitir({ email: r.e, uid: r.u, rt: r.rt, w: querEscrita && r.w && podeGravar(r.e) ? 1 : 0 }, cid, fam) };
    }
    return erroToken('unsupported_grant_type', 'Só authorization_code e refresh_token.');
  }

  /* RFC 7009: revoga a família do refresh_token ou access_token informado. */
  function revogar(f) {
    const t = agora();
    carregarEstado(t);
    const bruto = f && typeof f.token === 'string' ? f.token : '';
    if (bruto) {
      const r = cofre.abrir('renovar', bruto, t);
      const a = r ? null : cofre.abrir('acesso', bruto, t);
      const obj = r || a;
      if (obj) {
        const fam = obj.fam ? String(obj.fam) : (r ? famDe(r, bruto) : '');
        if (fam) {
          revogadas.set(fam, t + DURACAO.renovar * 1000);
          salvarEstado(t);
        }
      }
    }
    return { status: 200, json: {} };
  }

  /* Cabeçalho Authorization: Bearer <permissão> -> sessão, ou null. */
  function sessaoDe(cabecalho) {
    const m = /^Bearer\s+(\S+)$/i.exec(String(cabecalho || ''));
    if (!m) return null;
    const t = agora();
    carregarEstado(t);
    const a = cofre.abrir('acesso', m[1], t);
    if (!a || !permitida(a.e)) return null;
    if (a.fam && revogadas.has(a.fam)) return null;
    /* Grava só com as duas coisas: conta na lista de escrita agora e permissão
       emitida depois do consentimento que fala de gravação. */
    return { email: a.e, uid: a.u, rt: a.rt, escrita: !!a.w && podeGravar(a.e) };
  }

  return { metadados, recurso, registrar, iniciar, concluir, token, revogar, sessaoDe, permitida, podeGravar };
}

module.exports = { criarOAuth, criarCofre, redirectValido, ErroAgracta };
