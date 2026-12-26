'use strict';
/* Ferramentas de escrita do MCP (mcp/escrita.cjs) contra o emulador do
 * Firestore, com as regras de verdade.
 *
 * Confere:
 *   - lancar_notas: prévia não grava; com confirmar grava pela transação do app
 *     (documento + historico/{rev~coleção~id} + raiz rev+1) e as regras aceitam;
 *   - o que foi gravado volta pelo leitor do app (buildState) com o carimbo da
 *     célula, e a mescla do app (cloudMerge) dá a célula ao agente contra uma
 *     cópia antiga do aparelho;
 *   - a trilha do estudo ganha a entrada com origem "agente MCP" e, na correção,
 *     de → para e motivo;
 *   - documento mudado por outro aparelho entre a leitura e a gravação: o banco
 *     recusa (precondição) e nada muda;
 *   - conta que as regras não deixam usar o Agracta não grava, mesmo com escrita
 *     liberada no servidor.
 * Roda no emulador pelo `npm run test:regras`. */
process.env.TZ = 'America/Sao_Paulo';
const fs = require('node:fs');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, getDocs, collection } = require('firebase/firestore');
const { criarFirebase } = require('../mcp/firebase.cjs');
const { criarAgracta } = require('../mcp/agracta.cjs');
const { criarEscrita } = require('../mcp/escrita.cjs');
const app = require('../mcp/app-agracta.cjs').carregar();

const PROJ = 'demo-agracta-integracoes';
const W = 'workspaces/agracta/';
let n = 0;
function ok(c, m) { if (!c) throw new Error('FALHOU: ' + m); n++; console.log('  ok   ' + m); }

function tokenFalso(uid, email) {
  const s = Math.floor(Date.now() / 1000);
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return b({ alg: 'none', typ: 'JWT' }) + '.' + b({ iss: 'https://securetoken.google.com/' + PROJ, aud: PROJ, iat: s, exp: s + 3600,
    auth_time: s, sub: uid, user_id: uid, email, email_verified: true, firebase: { identities: {}, sign_in_provider: 'password' } }) + '.';
}
const CONTAS = { 'rt-ativo': ['u-ativo', 'ativo@example.com'], 'rt-estranho': ['u-estranho', 'estranho@example.com'] };
async function fetchMisto(url, op) {
  if (String(url).indexOf('https://securetoken.googleapis.com/') === 0) {
    const rt = new URLSearchParams(op.body).get('refresh_token');
    const c = CONTAS[rt];
    return { ok: true, status: 200, json: async () => ({ id_token: tokenFalso(c[0], c[1]), refresh_token: rt, expires_in: '3600', user_id: c[0] }) };
  }
  /* Produção (22/12): beginTransaction da API REST volta 403 para o login da
     pessoa. O emulador aceita; aqui ele é recusado como em produção. */
  if (/:beginTransaction$/.test(String(url))) {
    pedidosTransacao++;
    return { ok: false, status: 403, json: async () => ({ error: { code: 403, status: 'PERMISSION_DENIED', message: 'Missing or insufficient permissions.' } }) };
  }
  return fetch(url, op);
}
let pedidosTransacao = 0;
function encodeAgracta(v) {
  if (Array.isArray(v)) { const items = {}; v.forEach((x, i) => { items[String(i)] = encodeAgracta(x); }); return { _agractaArray: true, _agractaLength: v.length, _agractaItems: items }; }
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach((k) => { o[k] = encodeAgracta(v[k]); }); return o; }
  return v;
}

(async () => {
  const env = await initializeTestEnvironment({ projectId: PROJ, firestore: { host: '127.0.0.1', port: 8088, rules: fs.readFileSync('firestore.rules', 'utf8') } });
  try {
    await env.clearFirestore();
    const VAR = 'Severidade (%)';
    const notas = { T1R1: { [VAR]: '40' }, T1R2: { [VAR]: '42' }, T2R1: { [VAR]: '10' } }; // T2R2 vazia
    const estado = {
      data: { q1: { estudos: [{ id: 'sA', codigo: 'EMU-01', cultura: 'Soja', dataInicio: '2026-12-01', intervaloDias: 7, numAplicacoes: 1,
        numRepeticoes: 2, testemunha: 'T1', tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'Produto' }],
        audit: [],
        avaliacoes: [{ id: 'v1', data: '2026-12-08', tipo: 'Prévia', variaveis: [VAR], tipos: { [VAR]: 'pct' }, notas, _ts: 1000 },
          { id: 'v3', data: '2026-12-10', tipo: 'Eficácia', variaveis: [VAR], tipos: { [VAR]: 'pct' }, notas: {}, _ts: 1000 },
          { id: 'vF', data: '2099-01-05', tipo: 'Eficácia', variaveis: [VAR], tipos: { [VAR]: 'pct' }, notas: {}, _ts: 1000 }] }] } },
      qgeo: { q1: [[-22.580, -47.520], [-22.581, -47.520], [-22.581, -47.521], [-22.580, -47.521]] },
      qlocal: { q1: 'l1' }, qnome: { q1: 'Quadra 1' }, locais: { l1: { nome: 'Iracemápolis' } }, locaists: { l1: 1 }
    };
    const flat = app.AgractaFirebase.splitState(estado);
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'workspaces/agracta'), { rev: 1, syncProtocol: 3, writeId: 'x' });
      await setDoc(doc(db, W + 'members/ativo@example.com'), { active: true, uid: 'u-ativo', nome: 'Pessoa Ativa' });
      for (const col of ['estudos', 'quadras', 'locais', 'aplicacoes', 'avaliacoes']) {
        for (const id of Object.keys(flat[col])) await setDoc(doc(db, W + col + '/' + id), encodeAgracta(flat[col][id]));
      }
      /* Finalização anterior no formato antigo, ainda dentro do estudo. */
      await updateDoc(doc(db, W + 'estudos/' + Object.keys(flat.estudos)[0]), { 'data.finalizacoesAnteriores': encodeAgracta([
        { reabertoEm: '2026-12-05T10:00:00.000Z', reabertoPor: 'pessoa@example.com', motivo: 'Reabertura de teste', finalizacao: { em: '2026-12-04T10:00:00.000Z' } }]) });
    });

    const fb = criarFirebase({ projectId: PROJ, apiKey: 'x', fetch: fetchMisto, ttlCacheMs: 0,
      firestoreBase: 'http://127.0.0.1:8088/v1/projects/' + PROJ + '/databases/(default)/documents' });
    const ag = criarAgracta({ fb, app });
    /* Modelo meteorológico de mentira: devolve a hora pedida, com 30 °C às 07h. */
    const pedidosClima = [];
    const fetchClima = async (url) => {
      pedidosClima.push(String(url));
      const u = new URL(url), d = u.searchParams.get('start_date');
      const time = Array.from({ length: 24 }, (_, h) => d + 'T' + String(h).padStart(2, '0') + ':00');
      return { ok: true, json: async () => ({ hourly: { time, temperature_2m: time.map((_, h) => 20 + h / 2 + (h === 7 ? 6.5 : 0)),
        relative_humidity_2m: time.map(() => 80), wind_speed_10m: time.map(() => 4.2), wind_direction_10m: time.map(() => 90), precipitation: time.map(() => 0) } }) };
    };
    const esc = criarEscrita({ fb, app, interno: ag.interno, fetch: fetchClima });
    const ativo = { email: 'ativo@example.com', uid: 'u-ativo', rt: 'rt-ativo', escrita: true };
    /* withSecurityRulesDisabled não devolve o valor da função: guarda por fora. */
    const semRegras = async (fn) => { let r; await env.withSecurityRulesDisabled(async (ctx) => { r = await fn(ctx.firestore()); }); return r; };
    const lerRaiz = () => semRegras(async (db) => (await getDoc(doc(db, 'workspaces/agracta'))).data());

    /* 0. nota é leitura feita: data futura e leitura sem aplicação são recusadas */
    const fut = await esc.lancarNotas(ativo, { estudo: 'EMU-01', avaliacao: 'vF', notas: [{ parcela: 'T1R1', variavel: VAR, valor: 10 }] }).catch((e) => e);
    ok(fut instanceof Error && /05\/01\/2099 ainda não chegou/.test(fut.message), 'lancar_notas recusa avaliação com data futura');
    const futC = await esc.corrigirNota(ativo, { estudo: 'EMU-01', avaliacao: 'vF', motivo: 'Teste de data futura', notas: [{ parcela: 'T1R1', variavel: VAR, valor: 10 }] }).catch((e) => e);
    ok(futC instanceof Error && /ainda não chegou/.test(futC.message), 'corrigir_nota recusa avaliação com data futura');
    const semAp = await esc.lancarNotas(ativo, { estudo: 'EMU-01', avaliacao: 'v3', notas: [{ parcela: 'T1R1', variavel: VAR, valor: 10 }] }).catch((e) => e);
    ok(semAp instanceof Error && /não tem aplicação registrada/.test(semAp.message), 'leitura de eficácia sem aplicação registrada é recusada (prévia passa)');

    /* 1. prévia */
    const pedido = { estudo: 'EMU-01', avaliacao: 'v1', notas: [{ parcela: 'T2R2', variavel: 'Sever', valor: '12,5' }] };
    const pv = await esc.lancarNotas(ativo, pedido);
    ok(pv.previa && !pv.gravado && pv.notas[0].para === '12.5', 'prévia de lancar_notas mostra 12,5 na T2R2 e não grava');
    ok((await lerRaiz()).rev === 1, 'prévia não mexe na raiz');

    /* 2. gravação */
    const gv = await esc.lancarNotas(ativo, Object.assign({ confirmar: true, conferencia: pv.conferencia }, pedido));
    ok(gv.gravado && gv.revisao === 2, 'com confirmar e a conferência, grava na revisão 2 (as regras aceitaram)');
    const raiz = await lerRaiz();
    const arquivo = await semRegras(async (db) => (await getDocs(collection(db, W + 'estudos_arquivo'))).docs.map((d) => d.data()));
    ok(arquivo.length === 1 && arquivo[0].estudoId === 'sA' && arquivo[0].tipo === 'finalizacaoAnterior',
      'finalização anterior no formato antigo vai para estudos_arquivo na gravação do agente (as regras aceitam)');
    ok(raiz.rev === 2 && raiz.updatedBy === 'ativo@example.com' && raiz.syncProtocol === 3 && raiz.writeId !== 'x', 'raiz avançou como o app avança (rev, writeId, quem)');
    const va = await ag.verAvaliacao(ativo, { estudo: 'EMU-01', avaliacao: 'v1' });
    ok(va.parcelas.find((p) => p.chave === 'T2R2').notas[VAR] === 12.5, 'ver_avaliacao lê a nota gravada pelo agente');
    ok(va.situacao === 'concluída', 'avaliação ficou completa');
    const hist = await semRegras(async (db) => {
      const ids = Object.keys(flat.avaliacoes).concat(Object.keys(flat.estudos));
      const out = {};
      for (const id of ids) {
        const col = flat.avaliacoes[id] ? 'avaliacoes' : 'estudos';
        const d = await getDoc(doc(db, W + 'historico/2~' + col + '~' + id));
        if (d.exists()) out[col] = d.data(); else if (!(col in out)) out[col] = null;
      }
      return out;
    });
    ok(hist.avaliacoes && hist.avaliacoes.acao === 'alterar' && hist.avaliacoes.anterior && hist.avaliacoes.por === 'ativo@example.com',
      'historico da avaliação na revisão 2, com o anterior');
    ok(hist.estudos && hist.estudos.acao === 'alterar', 'historico do estudo (trilha) na revisão 2');

    /* 3. o app lê e mescla */
    const docs = {};
    for (const col of ['estudos', 'quadras', 'locais', 'aplicacoes', 'avaliacoes']) docs[col] = await fb.listar(ativo, col);
    const flatRemoto = {};
    Object.keys(docs).forEach((c) => { flatRemoto[c] = {}; docs[c].forEach((d) => { flatRemoto[c][d._nome] = ag.interno.embrulhar(d); }); });
    const remoto = app.AgractaFirebase.buildState(flatRemoto, { rev: 2 });
    const sR = remoto.data.q1.estudos[0], avR = sR.avaliacoes[0];
    ok(avR.notas.T2R2[VAR] === '12.5' && avR.notasMeta.T2R2[VAR].por === 'ativo@example.com' && avR.notasMeta.T2R2[VAR].ts > 0,
      'o app remonta a nota com o carimbo da célula (quem e quando)');
    const entrada = (sR.audit || []).filter((e) => e.origem === 'agente MCP').pop();
    ok(entrada && entrada.avid === 'v1' && entrada.user === 'Pessoa Ativa' && entrada.por === 'ativo@example.com' &&
      entrada.mudancas[0].parcela === 'T2R2' && entrada.mudancas[0].para === '12.5', 'trilha: entrada do agente com nome, e-mail e de → para');
    const local = JSON.parse(JSON.stringify(estado));
    const mesclado = app.cloudMerge(local, remoto);
    ok(mesclado.data.q1.estudos[0].avaliacoes[0].notas.T2R2[VAR] === '12.5', 'mescla do app: a célula do agente vence a cópia antiga do aparelho');
    ok(mesclado.data.q1.estudos[0].avaliacoes[0].notas.T1R1[VAR] === '40', 'mescla do app: as outras células ficam');

    /* 4. correção com motivo */
    const cpv = await esc.corrigirNota(ativo, { estudo: 'EMU-01', avaliacao: 'v1', motivo: 'Digitação: era 14', notas: [{ parcela: 'T2R2', variavel: VAR, valor: 14 }] });
    const cgv = await esc.corrigirNota(ativo, { estudo: 'EMU-01', avaliacao: 'v1', motivo: 'Digitação: era 14', confirmar: true, conferencia: cpv.conferencia,
      notas: [{ parcela: 'T2R2', variavel: VAR, valor: 14 }] });
    ok(cgv.gravado && cgv.notas[0].de === '12.5' && cgv.notas[0].para === '14', 'corrigir_nota grava 12,5 → 14');
    const est = await ag.interno.acervo(ativo);
    const sDoc = est.estudos.find((d) => d.id === 'sA');
    const corr = (sDoc.data.audit || []).filter((e) => e.origem === 'agente MCP').pop();
    ok(corr && corr.motivo === 'Digitação: era 14' && /Correção pelo agente/.test(corr.details), 'trilha da correção guarda o motivo');

    /* 5. outro aparelho grava entre a leitura e a gravação */
    const c2 = await esc._carregar(ativo, 'EMU-01');
    const nomeAv = Object.keys(c2.banco.avaliacoes)[0];
    await env.withSecurityRulesDisabled(async (ctx) => { await updateDoc(doc(ctx.firestore(), W + 'avaliacoes/' + nomeAv), { 'data.obs': 'mudou no aparelho' }); });
    let conflito = null;
    try {
      await fb.gravar(ativo, async () => ({ docs: [{ colecao: 'avaliacoes', id: nomeAv, dados: c2.antes.avaliacoes[nomeAv],
        atualizado: c2.banco.avaliacoes[nomeAv]._atualizado, anterior: { x: 1 } }], porNome: 'Pessoa Ativa', appVersion: '1' }));
    } catch (e) { conflito = e; }
    ok(conflito && conflito.codigo === 'conflito', 'documento mudado depois da leitura: o banco recusa e o agente diz que nada foi gravado');
    const depoisConflito = await semRegras(async (db) => (await getDoc(doc(db, W + 'avaliacoes/' + nomeAv))).data());
    ok(depoisConflito.data.obs === 'mudou no aparelho', 'a mudança do aparelho continua lá');

    /* 5b. outro aparelho grava outro registro entre a leitura e a gravação:
       a raiz mudou de revisão, o commit inteiro é recusado. */
    const revRaizAntes = (await semRegras(async (db) => (await getDoc(doc(db, W.replace(/\/$/, '')))).data())).rev;
    let conflitoRaiz = null;
    try {
      await fb.gravar(ativo, async () => {
        await env.withSecurityRulesDisabled(async (ctx) => { await updateDoc(doc(ctx.firestore(), W.replace(/\/$/, '')), { rev: revRaizAntes + 1, writeId: 'outro-aparelho' }); });
        return { docs: [], porNome: 'Pessoa Ativa', appVersion: '1' };
      });
    } catch (e) { conflitoRaiz = e; }
    ok(conflitoRaiz && conflitoRaiz.codigo === 'conflito', 'outro aparelho gravou depois da leitura da raiz: o banco recusa o commit inteiro');
    const raizDepois = await semRegras(async (db) => (await getDoc(doc(db, W.replace(/\/$/, '')))).data());
    ok(raizDepois.writeId === 'outro-aparelho' && raizDepois.rev === revRaizAntes + 1, 'a gravação do outro aparelho fica como está');
    ok(pedidosTransacao === 0, 'nenhuma gravação usa beginTransaction (recusado em produção)');

    /* 6. desvio */
    const dpv = await esc.registrarDesvio(ativo, { estudo: 'EMU-01', descricao: 'Chuva de 30 mm 2 h após a aplicação', data: '2026-12-01' });
    const dgv = await esc.registrarDesvio(ativo, { estudo: 'EMU-01', descricao: 'Chuva de 30 mm 2 h após a aplicação', data: '2026-12-01', confirmar: true, conferencia: dpv.conferencia });
    ok(dgv.gravado, 'registrar_desvio grava');
    const sD = (await ag.interno.acervo(ativo)).estudos.find((d) => d.id === 'sA').data;
    ok((sD.desvios || []).some((d) => /Chuva de 30 mm/.test(d.descricao)) && sD.audit.some((e) => e.action === 'Desvio de protocolo' && e.origem === 'agente MCP'),
      'desvio no estudo e na trilha');

    /* 7. parcela perdida */
    const ppErro = await esc.declararParcelaPerdida(ativo, { estudo: 'EMU-01', parcela: 'T2R2', desde: '2026-12-08', motivo: 'Alagamento' }).catch((e) => e);
    ok(ppErro && /tem leituras em 08\/12\/2026/.test(ppErro.message), 'parcela perdida recusa quando há leitura a partir da data');
    const pp = { estudo: 'EMU-01', parcela: 'T2R2', desde: '2026-12-09', motivo: 'Alagamento (teste)' };
    const ppv = await esc.declararParcelaPerdida(ativo, pp);
    const ppg = await esc.declararParcelaPerdida(ativo, Object.assign({ confirmar: true, conferencia: ppv.conferencia }, pp));
    ok(ppg.gravado && ppg.parcela === 'T2b', 'declarar_parcela_perdida grava');
    const veP = await ag.verEstudo(ativo, { estudo: 'EMU-01' });
    ok(veP.parcelasPerdidas.some((p) => p.parcela === 'T2b' && p.chave === 'T2R2' && p.desde === '2026-12-09' && /Alagamento/.test(p.motivo)), 'ver_estudo mostra a parcela perdida');

    /* 8. avaliação nova */
    const nvPed = { estudo: 'EMU-01', data: '2026-12-15', tipo: 'Eficácia', bbch: '65' };
    const nv1 = await esc.novaAvaliacao(ativo, nvPed);
    const nv2 = await esc.novaAvaliacao(ativo, nvPed);
    ok(nv1.conferencia === nv2.conferencia, 'nova_avaliacao: duas prévias iguais dão a mesma conferência (id previsível)');
    ok(nv1.avaliacao.herdadas && nv1.avaliacao.variaveis[0] === VAR, 'nova_avaliacao herda as variáveis da anterior');
    const nvg = await esc.novaAvaliacao(ativo, Object.assign({ confirmar: true, conferencia: nv1.conferencia }, nvPed));
    ok(nvg.gravado, 'nova_avaliacao grava (criar com trilha)');
    const nvRep = await esc.novaAvaliacao(ativo, nvPed).catch((e) => e);
    ok(nvRep && /Já existe avaliação em 15\/12\/2026/.test(nvRep.message), 'segunda avaliação na mesma data pede mesmoDia');

    /* 9. aplicação */
    const apSem = await esc.registrarAplicacao(ativo, { estudo: 'EMU-01', data: '2026-12-02', hora: '07:30', bbch: '61' }).catch((e) => e);
    ok(apSem && /pede o motivo do registro tardio/.test(apSem.message), 'aplicação de outro dia sem motivo é recusada');
    const apPed = { estudo: 'EMU-01', data: '2026-12-02', hora: '07:30', bbch: '61', temperatura: '24,5', umidade: 70, vento: 5, motivo: 'Caderno de campo lançado depois' };
    const apv = await esc.registrarAplicacao(ativo, apPed);
    ok(apv.previa && apv.aplicacao.condicoes.temp === 24.5 && apv.aplicacao.n === 1, 'prévia da aplicação: clima como número, 1ª aplicação do estudo');
    const apg = await esc.registrarAplicacao(ativo, Object.assign({ confirmar: true, conferencia: apv.conferencia }, apPed));
    ok(apg.gravado, 'registrar_aplicacao grava (aplicacoes/criar com trilha)');
    const veA = await ag.verEstudo(ativo, { estudo: 'EMU-01' });
    ok(veA.aplicacoes.some((x) => x.data === '2026-12-02' && x.hora === '07:30' && x.temperatura === 24.5), 'ver_estudo mostra a aplicação com hora e clima');
    const sA = (await ag.interno.acervo(ativo)).estudos.find((d) => d.id === 'sA').data;
    ok(sA.audit.some((e) => e.action === 'Registro de Aplicação' && e.motivo === 'Caderno de campo lançado depois' && e.origem === 'agente MCP'), 'trilha da aplicação com motivo e origem');
    const apDup = await esc.registrarAplicacao(ativo, apPed).catch((e) => e);
    ok(apDup && /Já há aplicação registrada/.test(apDup.message), 'a mesma aplicação não entra duas vezes');

    const ap2 = { estudo: 'EMU-01', data: '2026-12-03', hora: '07:10', bbch: '62', motivo: 'Lançado no fim do dia seguinte' };
    const ap2v = await esc.registrarAplicacao(ativo, ap2);
    ok(ap2v.aplicacao.condicoes.temp === 30 && ap2v.aplicacao.condicoes.fonte.temp === 'modelo' && ap2v.aplicacao.condicoes.ventoDir === 'L' &&
      /leitura das 07:00 de 03\/12\/2026/.test(ap2v.clima), 'sem clima dito, vem o do modelo na data e hora da aplicação (07:00 de 03/12)');
    ok(pedidosClima.some((u) => /start_date=2026-12-03&end_date=2026-12-03/.test(u) && /latitude=-22\.58/.test(u)), 'pede o clima do dia da aplicação, no ponto da quadra');
    const ap2g = await esc.registrarAplicacao(ativo, Object.assign({ confirmar: true, conferencia: ap2v.conferencia }, ap2));
    ok(ap2g.gravado, 'prévia e confirmação usam o mesmo clima (a conferência bate)');

    /* com a aplicação registrada, a leitura de eficácia passa */
    const lnv = { estudo: 'EMU-01', avaliacao: '2026-12-15', notas: [{ parcela: 'T1R1', variavel: VAR, valor: 50 }] };
    const lpv = await esc.lancarNotas(ativo, lnv);
    const lgv = await esc.lancarNotas(ativo, Object.assign({ confirmar: true, conferencia: lpv.conferencia }, lnv));
    ok(lgv.gravado && lgv.avaliacaoDepois.situacao === 'parcial', 'lança na avaliação nova; ela fica parcial');

    /* 9c. registro do agente com a data ou a hora mudada no app: o mesmo pedido
       de novo cria outro, não cai em cima (26/12, testadores 2 e 3) */
    const acharDoc = async (col, pred) => {
      const cx = await esc._carregar(ativo, 'EMU-01');
      return Object.keys(cx.banco[col]).find((nome) => pred(cx.banco[col][nome]));
    };
    const docAv15 = await acharDoc('avaliacoes', (d) => d.data && d.data.data === '2026-12-15');
    await env.withSecurityRulesDisabled(async (ctx) => { await updateDoc(doc(ctx.firestore(), W + 'avaliacoes/' + docAv15), { 'data.data': '2026-12-16' }); });
    const nvOutra = await esc.novaAvaliacao(ativo, nvPed);
    const nvOutraG = await esc.novaAvaliacao(ativo, Object.assign({ confirmar: true, conferencia: nvOutra.conferencia }, nvPed));
    const sDepoisNv = (await ag.interno.acervo(ativo)) && (await esc._carregar(ativo, 'EMU-01')).s;
    const av16 = sDepoisNv.avaliacoes.find((x) => x.data === '2026-12-16'), av15 = sDepoisNv.avaliacoes.find((x) => x.data === '2026-12-15');
    ok(nvOutraG.gravado && av16 && av15 && av16.id !== av15.id && av16.notas.T1R1 && String(av16.notas.T1R1[VAR]) === '50',
      'nova_avaliacao de novo na data antiga cria outra; a que mudou de data fica com a nota');
    const docAp3 = await acharDoc('aplicacoes', (d) => d.data && d.data.data === '2026-12-03');
    await env.withSecurityRulesDisabled(async (ctx) => { await updateDoc(doc(ctx.firestore(), W + 'aplicacoes/' + docAp3), { 'data.hora': '08:00', 'data.obs': 'hora corrigida no app' }); });
    const apOutra = await esc.registrarAplicacao(ativo, ap2);
    const apOutraG = await esc.registrarAplicacao(ativo, Object.assign({ confirmar: true, conferencia: apOutra.conferencia }, ap2));
    const apsDia3 = (await esc._carregar(ativo, 'EMU-01')).s.aplicacoes.filter((x) => x.data === '2026-12-03');
    ok(apOutraG.gravado && apsDia3.length === 2 && apsDia3.some((x) => x.hora === '08:00' && x.obs === 'hora corrigida no app'),
      'registrar_aplicacao de novo na hora antiga cria outra; a que mudou de hora fica');
    /* mesmoDia sem hora juntava a nova na avaliação do dia (até assinada) */
    const semHora = await esc.novaAvaliacao(ativo, Object.assign({}, nvPed, { data: '2026-12-16', mesmoDia: true })).catch((e) => e);
    ok(semHora instanceof Error && /pede a hora/.test(semHora.message), 'mesmoDia sem hora é recusado');
    const mdTexto = await esc.novaAvaliacao(ativo, Object.assign({}, nvPed, { data: '2026-12-16', hora: '09:00', mesmoDia: 'true' })).catch((e) => e);
    ok(mdTexto instanceof Error && /mesmoDia: true/.test(mdTexto.message), 'mesmoDia como texto não vale como sim');
    const comHora = await esc.novaAvaliacao(ativo, Object.assign({}, nvPed, { data: '2026-12-16', hora: '09:00', mesmoDia: true }));
    ok(comHora.previa && comHora.avaliacao.hora === '09:00', 'mesmoDia com hora: prévia de avaliação separada');
    /* o carimbo do estudo não muda numa gravação do agente (aparelho sem sinal não perde a edição) */
    const tsEstudo = async () => semRegras(async (db) => (await getDoc(doc(db, W + 'estudos/' + Object.keys((await esc._carregar(ativo, 'EMU-01')).banco.estudos)[0]))).data().data._ts);
    const ts0 = await tsEstudo();
    const lts = { estudo: 'EMU-01', avaliacao: '2026-12-15', notas: [{ parcela: 'T1R1', variavel: VAR, valor: 33 }] };
    const ltsP = await esc.lancarNotas(ativo, lts);
    const ltsG = await esc.lancarNotas(ativo, Object.assign({ confirmar: true, conferencia: ltsP.conferencia }, lts));
    ok(ltsG.gravado && (await tsEstudo()) === ts0, 'lançar nota não renova o carimbo do estudo (a trilha se junta item a item)');

    /* 9b. criar_estudo: estudo novo em rascunho, com sorteio e avaliações programadas */
    const novoPed = { quadra: 'Quadra 1', codigo: 'EMU-NOVO', tipoEstudo: 'Eficácia', cultura: 'Soja', alvo: 'Ferrugem',
      dataInicio: '2027-01-10', numAplicacoes: 2, intervaloAplicacoes: 14, repeticoes: 4, doseUnidade: 'mL/ha',
      tratamentos: [{ produto: 'Testemunha', papel: 'testemunha' }, { produto: 'Fungicida X', dose: '500' }, { produto: 'Fungicida X', dose: '750' }],
      avaliacoes: { inicio: '2027-01-10', intervaloDias: 7, numero: 3 },
      variaveis: [{ nome: 'Severidade (%)' }] };
    const cv = await esc.criarEstudo(ativo, novoPed);
    ok(cv.previa && cv.tratamentos.length === 3 && cv.avaliacoesProgramadas.length === 3, 'criar_estudo: prévia com tratamentos e avaliações programadas');
    const revAntes = (await lerRaiz()).rev;
    const cg = await esc.criarEstudo(ativo, Object.assign({ confirmar: true, conferencia: cv.conferencia }, novoPed));
    ok(cg.gravado && (await lerRaiz()).rev === revAntes + 1, 'criar_estudo grava numa transação (rev +1), com as regras reais');
    const acN = await ag.interno.acervo(ativo);
    const docN = acN.estudos.find((d) => d.data && d.data.codigo === 'EMU-NOVO');
    ok(docN && docN.quadraId === 'q1', 'o estudo novo está na quadra pedida');
    const veN = await ag.verEstudo(ativo, { estudo: 'EMU-NOVO' }).catch((e) => e);
    ok(veN && !veN.message && veN.tratamentos.length === 3, 'ver_estudo lê o estudo criado pelo agente');
    const histN = await semRegras(async (db) => {
      const d = await getDoc(doc(db, W + 'historico/' + (revAntes + 1) + '~estudos~' + docN._nome));
      return d.exists() ? d.data() : null;
    });
    ok(histN && histN.acao === 'criar' && histN.por === 'ativo@example.com', 'histórico registra a criação do estudo, por quem');
    ok(docN && docN.data.audit.some((e) => e.action === 'Criação do Estudo' && e.origem === 'agente MCP'), 'trilha: criação pelo agente');
    ok(docN && !(docN.data.protocoloVivo && docN.data.protocoloVivo.aprovado) && !docN.data.finalizacao, 'protocolo não aprovado, estudo não finalizado');
    const dupN = await esc.criarEstudo(ativo, novoPed).catch((e) => e);
    ok(dupN && /já foi criado/.test(dupN.message), 'o mesmo estudo não é criado duas vezes');

    /* 10. as regras mandam */
    let recusa = null;
    try {
      const est2 = { email: 'estranho@example.com', uid: 'u-estranho', rt: 'rt-estranho', escrita: true };
      await fb.gravar(est2, async () => ({ docs: [], porNome: 'x', appVersion: '1' }));
    } catch (e) { recusa = e; }
    ok(recusa && recusa.codigo === 'recusado', 'conta que não é membro não grava, mesmo com escrita liberada no servidor');

    console.log('\n' + n + ' verificações ok');
  } finally {
    await env.cleanup();
  }
})().catch((e) => { console.error(e); process.exit(1); });
