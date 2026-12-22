/* Rodada de uso de 22/12 (segundo lote, 5.9.2 · agente 1.2.6).
 * Rodar: node tests/test_rodada_2212_b.js */
'use strict';
const fs = require('fs'), path = require('path');
let ok = 0, falha = 0;
function check(c, m) { if (c) { ok++; console.log('  ok    ' + m); } else { falha++; console.log('  FALHA ' + m); } }
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

(async () => {
  console.log('\n[R1] equivalente em i.a. com dois ativos sem parêntese');
  global.window = global; require('../vendor/dose-core.js');
  const D = global.window.DoseCore;
  const r = D.equivalentesIA(0.5, 'L/ha', 'Ativo fictício X 200 g/L + Ativo fictício Y 80 g/L');
  check(r.itens && r.itens.length === 2, 'os dois ativos entram (antes só o primeiro)');
  check(r.itens && r.itens[1].valor === 40 && /Y/.test(r.itens[1].ia), 'o segundo: 0,5 L/ha × 80 g/L = 40 g i.a./ha, com o nome');
  const um = D.equivalentesIA(0.5, 'L/ha', '500 g/L');
  check(um.itens.length === 1 && um.itens[0].ia === '' && um.itens[0].valor === 250, 'ativo único sem nome continua igual');

  console.log('\n[R16] cópia curta do agente confere a revisão do banco');
  const { criarFirebase } = require('../mcp/firebase.cjs');
  let t = 1e12, rev = 10, raizLidas = 0;
  const fb = criarFirebase({
    projectId: 'p', apiKey: 'k', agora: () => t,
    fetch: async (url) => {
      if (/securetoken/.test(url)) return { ok: true, status: 200, json: async () => ({ id_token: 'x', user_id: 'u', expires_in: 3600 }) };
      raizLidas++;
      return { ok: true, status: 200, json: async () => ({ fields: { rev: { integerValue: String(rev) } } }) };
    }
  });
  const sessao = { uid: 'u', rt: 'r', email: 'a@b' };
  let chamadas = 0;
  const fn = async () => { chamadas++; return 'v' + rev; };
  check(await fb.comCache('c', fn, sessao) === 'v10' && chamadas === 1, '1ª leitura vai ao banco');
  t += 5000;
  check(await fb.comCache('c', fn, sessao) === 'v10' && chamadas === 1, 'em 15 s usa a cópia sem ler nada');
  t += 20000;
  check(await fb.comCache('c', fn, sessao) === 'v10' && chamadas === 1, 'depois de 15 s, revisão igual: segue a cópia');
  rev = 11; t += 20000;
  check(await fb.comCache('c', fn, sessao) === 'v11' && chamadas === 2, 'o app gravou (revisão nova): lê de novo');
  check(await fb.comCache('sem', fn) === 'v11', 'sem sessão, comportamento antigo');

  console.log('\n[fonte] textos e contas da tela');
  const av = ler('modulos/avaliacao.js');
  check(/x==='perdida'\)perdidas\+\+/.test(av), 'R15 croqui: parcela perdida não conta como pendente');
  check(/_avSigCarimbo\[av\.id\]===_sAv && av\._ts\) return/.test(av), 'R14 grade: sem mudança não recarimba a avaliação');
  const pr = ler('prancha.html');
  check(/const _perdTxt/.test(pr) && (pr.match(/_perdTxt\(true\)/g) || []).length >= 5, 'R17 prancha: legenda diz média de mínimos quadrados com parcela perdida');
  const it = ler('integracoes.js');
  check(!/' · momento não declarado'/.test(it) && /r\.daa\+' DAA'/.test(it), 'R19 dossiê: DAA no lugar de "momento não declarado"');
  check(/_loteEstudoCodigo/.test(ler('modulos/itens.js')), 'R7 histórico do lote: código do estudo, não o id');
  check(/!!progresso\.complete/.test(ler('modulos/painel-estudo.js')), 'R5 finalização: não diz "Pronto para revisar" com avaliação pendente');
  check(!/'previsão'\)\+'\) '/.test(ler('modulos/carimbo-aplicacao.js')), 'R6 clima de modelo não se chama previsão');
  check(/Sem leitura de clima agora\./.test(ler('modulos/aplicacao-condicoes.js')), 'R12 aplicação: não pede preencher o que já está preenchido');
  check(/situacao: 'não aprovado'/.test(ler('mcp/agracta.cjs')), 'R9 agente: protocolo não aprovado aparece em ver_estudo');

  console.log('\n' + ok + ' ok, ' + falha + ' falha(s)');
  process.exit(falha ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
