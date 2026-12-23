/* Quarto lote da rodada (23/12/2026): decisões do Victor e achados da validação.
 *
 *  1. "-0" na média ajustada do cartão (Desfolha do TESTE-MCP-01).
 *  2. Agente: baixar_estoque dá a baixa pendente de uma aplicação registrada,
 *     com prévia e conferência, igual ao "conferir baixa em lote".
 *  3. Cartão da aplicação avisa baixa diferente da memória de cálculo.
 *  4. Janelas de texto do navegador (prompt) trocadas por campos do app.
 *
 * Rodar: node tests/test_lote_2312.js
 */
'use strict';
process.env.TZ = 'America/Sao_Paulo';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
let n = 0;
function ok(c, nome) { assert.ok(c, nome); n++; console.log('  ok   ' + nome); }
const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

/* ---------- 1. sem "-0" ---------- */
{
  const est = ler('modulos/estatistica-estudo.js');
  const linhas = est.split('\n').filter((l) => /var nf=function\(x,d\)/.test(l) && /Math\.round\(Math\.abs\(Number\(x\)\)/.test(l));
  ok(linhas.length === 3, 'os três formatadores dos cartões tiram o "-0"');
  const f = new Function(linhas[0].trim() + '; return nf;')();
  ok(f(-0.00001, 2) === '0', '-0,00001 com 2 casas sai "0"');
  ok(f(-0.4, 1) === '-0,4', '-0,4 continua negativo');
  ok(f(3.456, 2) === '3,46', 'número comum continua igual');
}

/* ---------- 4. nenhum prompt() de digitação no app ---------- */
{
  const arquivos = fs.readdirSync(path.join(RAIZ, 'modulos')).filter((f) => /\.js$/.test(f)).map((f) => 'modulos/' + f);
  const sobra = [];
  arquivos.forEach((f) => {
    ler(f).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).split('\n').forEach((l, i) => {
      const s = l.replace(/\/\/.*$/, '').replace(/'[^'\n]*'/g, "''");
      if (/(^|[^.\w])(window\.)?prompt\(/.test(s) && !/Copie as credenciais|_deferredPrompt/.test(s)) sobra.push(f + ':' + (i + 1));
    });
  });
  /* _nomeParaAssinatura fica como último recurso (o nome vem no cartão da senha);
     admin-conformidade só MOSTRA as credenciais para copiar, sem digitação. */
  ok(sobra.every((x) => /identidade\.js|admin-conformidade\.js/.test(x)), 'nenhuma digitação em prompt() fora das reservas: ' + sobra.join(', '));
  const login = ler('modulos/login-acesso.js');
  ok(/deletePwdMotivo/.test(login) && /deletePwdNome/.test(login), 'o cartão da senha tem motivo e nome');
  const reg = ler('modulos/registro-bpl.js');
  ok(/motivo:\{rotulo:'Motivo da reabertura'\}/.test(reg), 'reabrir estudo pede o motivo no cartão da senha');
  ok(/aoCancelar/.test(reg), 'formulário do app avisa quando é cancelado');
}

/* ---------- 2 e 3. agente: baixa pendente; cartão: baixa diferente ---------- */
const { carregar } = require(path.join(RAIZ, 'mcp/app-agracta.cjs'));
const { criarEscrita } = require(path.join(RAIZ, 'mcp/escrita.cjs'));
const { criarAgracta } = require(path.join(RAIZ, 'mcp/agracta.cjs'));
const app = carregar();
const clone = (x) => JSON.parse(JSON.stringify(x));
const mem = { tratamentos: [{ id: 'T2', liberado: true, componentes: [{ id: 'c1', nome: 'Produto A', total: 3, unidade: 'mL' }] }] };
const alvo = { id: 's-b', codigo: 'BAIXA-01', cultura: 'Soja', dataInicio: '2026-12-08', numRepeticoes: 4, desenho: 'dbc', doseUnidade: 'L/ha',
  tratamentos: [{ id: 'T1', produto: 'Testemunha', testemunha: true }, { id: 'T2', produto: 'Produto A', dose: '0,5', loteRef: { itemId: 'i1', loteId: 'l1' } }],
  aplicacoes: [{ id: 'ap1', data: '2026-12-08', hora: '08:00', memoriaCalculo: mem }], avaliacoes: [] };
const item = { id: 'i1', nome: 'Produto A', unidade: 'mL', lotes: [{ id: 'l1', codigo: 'LOTE-A', unidade: 'mL', situacao: 'ativo',
  eventos: [{ id: 'e0', tipo: 'entrada', quantidade: 100, unidade: 'mL', em: '2026-12-01' }] }] };
const estado = { data: { q1: { cultura: 'Soja', estudos: [alvo] } }, qlocal: { q1: 'l1' }, qlocalts: {}, qnome: { q1: 'V3' }, qnomets: {},
  locais: { l1: { nome: 'Vitrine' } }, locaists: { l1: 1 }, itens: { i1: item }, itensts: { i1: 1 } };
const flat = app.AgractaFirebase.splitState(clone(estado));
const docs = (col) => Object.keys(flat[col] || {}).map((id) => Object.assign(clone(flat[col][id]), { _nome: id, _atualizado: 't-' + id }));
const gravados = [];
const fb = { comCache: async (k, f) => f(), cadastro: async () => ({ nome: 'Teste' }), listar: async (s, col) => docs(col),
  consultar: async (s, col, where) => docs(col).filter((d) => where.every(([c, op, v]) => op === 'EQUAL' ? d[c] === v
    : op === 'GREATER_THAN_OR_EQUAL' ? d[c] != null && d[c] >= v : op === 'LESS_THAN' ? d[c] != null && d[c] < v : true)),
  gravar: async (s, prep) => { const p = await prep({ rev: 2, revAnterior: 1 }); gravados.push(...p.docs); return { rev: 2 }; } };
const esc = criarEscrita({ fb, app, interno: criarAgracta({ fb, app }).interno, agora: () => Date.now(), fetch: async () => ({ ok: false, json: async () => ({}) }) });
const sessao = { email: 't@exemplo.com', escrita: true };
(async () => {
  const p = await esc.baixarEstoque(sessao, { estudo: 'BAIXA-01', aplicacao: '1' });
  ok(p.previa && !p.gravado && gravados.length === 0, 'primeiro a prévia, nada gravado');
  ok(p.baixas && p.baixas.length === 1 && p.baixas[0].quantidade === 3 && p.baixas[0].lote === 'LOTE-A', 'a prévia diz o que sai: 3 mL do LOTE-A');
  ok(app.ITENS == null || !app.ITENS.i1, 'o banco de itens não fica na caixa depois da chamada');
  const r = await esc.baixarEstoque(sessao, { estudo: 'BAIXA-01', aplicacao: '1', confirmar: true, conferencia: p.conferencia });
  ok(r.gravado, 'com a conferência, grava');
  const docItem = gravados.find((d) => d.colecao === 'itens');
  ok(docItem && /"tipo":"consumo","em":"2026-12-08","quantidade":3/.test(JSON.stringify(docItem.dados)), 'o lote ganha o evento de consumo de 3 mL');
  const docAp = gravados.find((d) => d.colecao === 'aplicacoes');
  ok(docAp && JSON.stringify(docAp.dados).indexOf('LOTE-A') >= 0, 'a aplicação guarda a baixa feita');
  const docEst = gravados.find((d) => d.colecao === 'estudos');
  ok(docEst && JSON.stringify(docEst.dados).indexOf('Baixa em lote') >= 0, 'a trilha do estudo registra a baixa');
  await assert.rejects(() => esc.baixarEstoque(sessao, { estudo: 'BAIXA-01', aplicacao: '9' }), /Não achei/);
  ok(true, 'aplicação que não existe é recusada');

  /* 3. cartão: baixa de 2 mL onde a memória manda 3 mL */
  app.ITENS = clone(estado.itens); app.ITENS_TS = {};
  const st = clone(alvo); const ap = st.aplicacoes[0];
  const ch = app.consumoPlanoDaAplicacao(st, ap).baixas[0].chave;
  ap.consumos = [{ chave: ch, tratamentoId: 'T2', nome: 'Produto A', quantidade: 2, unidade: 'mL', codigo: 'LOTE-A' }];
  const dv = app.consumoDivergencias(st, ap);
  ok(dv.length === 1 && dv[0].baixado === 2 && dv[0].memoria === 3, 'baixa de 2 mL com memória de 3 mL vira aviso');
  ok(/Baixa diferente da memória de cálculo/.test(app.consumoBlocoHtml(ap, st)), 'o cartão mostra o aviso');
  ap.consumos[0].quantidade = 3;
  ok(app.consumoDivergencias(st, ap).length === 0, 'baixa igual à memória não avisa');
  app.ITENS = null; app.ITENS_TS = null;

  /* 5. restauração não apaga a trilha (validação 23/12, DESV-01) */
  {
    const fonte = ler('modulos/backup-exportar.js');
    const ini = fonte.indexOf('function _trilhaNaRestauracao(');
    let d = 0, j = fonte.indexOf('{', ini);
    for (; j < fonte.length; j++) { if (fonte[j] === '{') d++; else if (fonte[j] === '}' && --d === 0) break; }
    const ctx = { data: null, _agoraTS: () => 99, logStudyAuditInObject: (s, a, det) => { (s.audit = s.audit || []).push({ ts: 9e12, action: a, details: det }); } };
    const f = new Function('ctx', 'with(ctx){ ' + fonte.slice(ini, j + 1) + '; return _trilhaNaRestauracao; }')(ctx);
    const reg = { ts: 1, action: 'Registro de Avaliação', details: 'AV2' };
    const rem = { ts: 2, action: 'Remoção de Avaliação', details: 'Data: 22/12/2026' };
    ctx.data = { Q: { estudos: [{ id: 'E', avaliacoes: [], audit: [reg, rem] }] } };
    const antigo = { Q: { estudos: [{ id: 'E', avaliacoes: [{ id: 'AV2' }], audit: [reg] }] } };
    f(antigo, 'Dados voltaram para antes da gravação 48601 do histórico da nuvem.');
    const aud = antigo.Q.estudos[0].audit.map((e) => e.action);
    ok(aud.join('|') === 'Registro de Avaliação|Remoção de Avaliação|Restauração de dados', 'a remoção continua na trilha e a restauração entra nela');
    ok(/48601/.test(antigo.Q.estudos[0].audit[2].details), 'a entrada diz de qual gravação voltou');
    ok(/_trilhaNaRestauracao\(snap\.data,rotulo\)/.test(fonte) && /safetyApply\(r\.state,'Dados voltaram/.test(fonte), 'histórico da nuvem e cópias locais passam por ela');
  }

  /* 6. exclusão de avaliação assinada, finalização com pendência, papel no servidor */
  {
    const sor = ler('modulos/sorteio-acoes.js'), bpl = ler('modulos/registro-bpl.js'), pap = ler('papeis-app.js');
    ok(/Avaliação assinada'\+[\s\S]*motivo:\{rotulo:'Motivo da exclusão'\}/.test(sor) && /if\(_ass&&!motivo\) return;/.test(sor), 'excluir avaliação assinada avisa e pede motivo');
    ok(/Motivo: "'\+motivo\+'"/.test(sor), 'o motivo da exclusão vai para a trilha');
    ok(/motivo:_comPend\?\{rotulo:'Justificativa para finalizar com pendências'\}/.test(bpl) && /if\(_comPend&&!justificativa\) return;/.test(bpl), 'finalizar com pendência pede justificativa');
    ok(/Finalizado com pendências\. Justificativa/.test(bpl), 'a justificativa vai para a trilha');
    ok(/function conferirNoServidor/.test(pap) && /source: 'server'/.test(pap), 'papel lido no servidor');
    ok(/conferirNoServidor\('reabrir'\)/.test(bpl) && /conferirNoServidor\('finalizar'\)/.test(bpl), 'antes de reabrir e de finalizar');
  }

  /* 7. textos menores: R2, R4, R10, R20 */
  {
    ok(/faltas\.push\('variável de avaliação'\)/.test(ler('modulos/painel-estudo.js')), 'protocolo não fica "Completo" com avaliação sem variável');
    ok(!/a próxima é a/.test(ler('modulos/hoje-busca.js')) && !/a próxima é a/.test(ler('vendor/pendencias-core.js')), '"a próxima é a 1" saiu');
    ok(/function _avStepFeito/.test(ler('modulos/avaliacao.js')), 'modo automático conta média lançada direto na grade');
    ok(/Clima disponível até/.test(ler('estudo-pagina.js')), 'dossiê diz até que dia há clima');
  }
  console.log('\nLote 23/12: ' + n + ' ok');
})().catch((e) => { console.error(e); process.exit(1); });
