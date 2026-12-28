/* Backup automático do banco (473) — peças sem emulador.
   O caminho completo contra o Firestore emulado está em
   tests/backup-banco-emulador.cjs (npm run test:regras). */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const B = require('../tools/backup-banco.cjs');
const C = require('../backup-cripto.js');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

(async () => {
  // 1. valores da API REST viram o que o SDK devolve
  const doc = B.campos({
    s: { stringValue: 'a' }, i: { integerValue: '12' }, d: { doubleValue: 1.5 }, b: { booleanValue: true },
    z: { nullValue: null }, t: { timestampValue: '2026-12-14T10:00:00Z' },
    m: { mapValue: { fields: { x: { integerValue: '1' } } } }, vazio: { mapValue: {} },
    l: { arrayValue: { values: [{ stringValue: 'q' }, { integerValue: '2' }] } }, lv: { arrayValue: {} },
  });
  assert.deepEqual(doc, { s: 'a', i: 12, d: 1.5, b: true, z: null, t: '2026-12-14T10:00:00Z', m: { x: 1 }, vazio: {}, l: ['q', 2], lv: [] }); n++;

  // 2. cofre: ida e volta, senha errada, senha curta, cabeçalho autenticado
  const SENHA = 'uma-senha-longa-de-teste';
  const cab = { projeto: 'p', criadoEm: '2026-12-14T06:00:00.000Z', rev: 7 };
  const arq = await C.cifrar({ ola: 'mundo', n: [1, 2] }, SENHA, cab, { voltas: 100000 });
  ok(C.ehBackupCifrado(arq), 'reconhece o arquivo');
  ok(!JSON.stringify(arq).includes('mundo'), 'conteúdo não fica em claro');
  assert.deepEqual(await C.decifrar(arq, SENHA), { ola: 'mundo', n: [1, 2] }); n++;
  await assert.rejects(C.decifrar(arq, 'outra-senha-longa-errada'), /Senha errada/); n++;
  await assert.rejects(C.decifrar(Object.assign({}, arq, { criadoEm: '2020-01-01' }), SENHA), /alterado/); n++;
  await assert.rejects(C.cifrar({}, 'curta', cab), /16 caracteres/); n++;
  ok(!C.ehBackupCifrado({ _iracema: true }), 'backup do aparelho não é confundido');

  // 3. conferência do histórico: registro verdadeiro confere, mentiroso não
  const anterior = { rev: 5, colecoes: { avaliacoes: { a: { x: 1 }, apagada: { y: 1 } }, estudos: { e: { k: 'v' } } } };
  const atual = (ant) => ({ rev: 8, colecoes: { avaliacoes: { a: { x: 2 }, nova: { z: 1 } }, estudos: { e: { k: 'v' } } },
    historico: { registros: {
      r1: { rev: 6, colecao: 'avaliacoes', docId: 'a', acao: 'alterar', anterior: ant },
      r2: { rev: 7, colecao: 'avaliacoes', docId: 'nova', acao: 'criar', anterior: null },
      r3: { rev: 8, colecao: 'avaliacoes', docId: 'apagada', acao: 'apagar', anterior: { y: 1 } },
      velho: { rev: 3, colecao: 'avaliacoes', docId: 'a', acao: 'alterar', anterior: { x: 0 } },
    } } });
  let a = B.conferirHistorico(anterior, atual({ x: 1 }));
  assert.equal(a.registros, 3, 'só registros depois do backup anterior'); n++;
  assert.deepEqual(a.diferentes, []); n++;
  a = B.conferirHistorico(anterior, atual({ x: 9 }));
  assert.deepEqual(a.diferentes.map(d => d.docId), ['a']); n++;
  const semRegistro = atual({ x: 1 }); delete semRegistro.historico.registros.r3;
  a = B.conferirHistorico(anterior, semRegistro);
  assert.equal(a.diferentes[0].motivo, 'sumiu sem registro de apagar'); n++;
  const grande = atual(null); grande.historico.registros.r1.grande = true;
  a = B.conferirHistorico(anterior, grande);
  ok(a.irrecuperaveis === 1 && a.diferentes.length === 0, 'grande demais fica contado à parte, não como diferença');

  // 4. limite de leituras: conta antes e não lê nada se passar
  let listou = false;
  const falso = { leituras: 0, lerDoc: async () => ({ rev: 3 }), colecoes: async () => ['avaliacoes', 'historico', 'p2p_signal'],
    contar: async () => 9000, listar: async () => { listou = true; return {}; }, historicoDesde: async () => ({}) };
  await assert.rejects(B.copiar(falso, { projeto: 'p', limite: 5000 }), /limite de 5000/); n++;
  ok(!listou, 'nada lido além da contagem');
  let pedidos = 0;
  falso.historicoRecente = async (rel, k) => { pedidos = k; return { a: { rev: 3 }, b: { rev: 2 } }; };
  const p1 = await B.copiar(falso, { projeto: 'p', limite: 15000, historico: 'completo' });
  ok(listou && p1.conteudo.historico.modo === 'recente' && p1.conteudo.historico.desdeRev === 2, 'primeiro backup com histórico grande leva os documentos e a parte recente');
  ok(pedidos > 0 && 9000 + pedidos < 15000, 'a parte recente cabe no limite');
  ok(/tem 9000 registros/.test(p1.resumo.avisos.join(' ')) && /só a parte recente \(2 registros\)/.test(B.resumoMarkdown(p1.resumo, 'x', 1)), 'o resumo diz que o histórico não foi inteiro');
  const r = await B.copiar(falso, { projeto: 'p', limite: 15000, anterior: { rev: 2, colecoes: {} }, agora: '2026-12-01T06:00:00Z' });
  ok(r.conteudo.historico.modo === 'novo' && /passaria do limite/.test(r.resumo.avisos.join(' ')), 'dia 1º com histórico grande cai para o novo, com aviso');
  ok(!('p2p_signal' in r.conteudo.colecoes), 'presença de sessão fica de fora');

  // 5. o agendamento e o app
  const wf = fs.readFileSync('.github/workflows/backup-banco.yml', 'utf8');
  ok(/schedule:/.test(wf) && /tools\/backup-banco\.cjs copiar/.test(wf), 'roda todo dia com a ferramenta');
  ok(/retention-days: 90/.test(wf) && /secrets\.FIREBASE_BACKUP_LEITURA/.test(wf) && /secrets\.AGRACTA_BACKUP_SENHA/.test(wf), 'guarda 90 dias, credencial só de leitura e senha em segredo');
  ok(!/contents:\s*write|id-token/.test(wf), 'o job não escreve no repositório');
  const app = require('./_fonte_app.cjs')(), sw = fs.readFileSync('sw.js', 'utf8'), sync = fs.readFileSync('firebase-sync.js', 'utf8');
  ok(/lido && lido\._agractaBackupBanco/.test(app) && /_abrirBackupDoBanco/.test(app), 'Importar reconhece o backup do banco');
  ok(/type="password" autocomplete="off"/.test(app.slice(app.indexOf('function _pedirSenhaBackup'))), 'senha do backup em campo de senha');
  ok(/window\.agractaEstadoDoBanco=function/.test(sync), 'a montagem da sincronização fica disponível');
  const v = (app.match(/backup-cripto\.js\?v=\d+/) || [])[0];
  ok(v && sw.includes("'./" + v + "'"), 'o cofre está no pré-cache com o mesmo ?v= (abre offline)');

  console.log('Backup do banco: ' + n + ' conferências OK');
})().catch(e => { console.error(e); process.exit(1); });
