/* Atualização automática que chega à revisão (auditoria 01/12/2026, M1).
 *
 * O workflow do Agrofit falhou toda semana desde 14/09/2026: o GitHub recusava
 * a PR ("GitHub Actions is not permitted to create or approve pull requests").
 * Como a branch era criada ANTES da PR e tinha o número da execução no nome,
 * cada semana deixou uma automation/agrofit-<id> para trás, e o catálogo não
 * mudou. O EPPO tinha o mesmo passo.
 *
 * tools/abrir-revisao.sh é o passo único dos dois. Aqui ele roda de verdade,
 * contra um remoto git local e um `gh` falso, nos três casos:
 *   1. o GitHub recusa a PR  → falha com o link para abrir à mão e a chave a ligar;
 *   2. não há PR aberta      → abre a PR e pede o CI;
 *   3. já há PR aberta       → só reescreve a branch, e pede o CI de novo.
 * Em todos, a branch é UMA, fixa.
 *
 * Rodar: node tests/test_abrir_revisao.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }
const RAIZ = process.cwd();
const SCRIPT = path.join(RAIZ, 'tools/abrir-revisao.sh');

/* ---- os dois workflows usam o passo único ---- */
for (const [arq, branch, arquivos] of [
  ['.github/workflows/atualizar-agrofit.yml', 'automation/agrofit', 'data/agrofit.json data/agrofit-culturas.json sw.js runtime-status.js index.html pwa-update.js'],
  ['.github/workflows/atualizar-eppo.yml', 'automation/eppo', 'data/eppo.json sw.js runtime-status.js index.html pwa-update.js'],
]) {
  const wf = fs.readFileSync(arq, 'utf8');
  ok(wf.includes('bash tools/abrir-revisao.sh ' + branch + ' ') && wf.trimEnd().endsWith(arquivos),
    arq + ': usa tools/abrir-revisao.sh com a branch fixa ' + branch);
  ok(!/GITHUB_RUN_ID/.test(wf), arq + ': a branch não leva mais o número da execução');
  ok(/^\s*actions: write/m.test(wf), arq + ': pode pedir o CI da PR');
}
ok(/workflow_dispatch:/.test(fs.readFileSync('.github/workflows/conferir-integracoes.yml', 'utf8')),
  'o CI aceita ser pedido por workflow_dispatch');

/* ---- cenário: remoto local + clone + gh falso ---- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agracta-revisao-'));
const git = (cwd, ...a) => {
  const r = spawnSync('git', a, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, 'git ' + a.join(' ') + ': ' + r.stderr);
  return r.stdout.trim();
};
try {
  const remoto = path.join(tmp, 'remoto.git'), clone = path.join(tmp, 'clone'), bin = path.join(tmp, 'bin');
  git(tmp, 'init', '-q', '--bare', '-b', 'main', remoto);
  git(tmp, 'clone', '-q', remoto, clone);
  git(clone, 'config', 'user.name', 'teste'); git(clone, 'config', 'user.email', 't@example.test');
  fs.mkdirSync(path.join(clone, 'data'));
  fs.writeFileSync(path.join(clone, 'data/cat.json'), '{"p":1}');
  fs.writeFileSync(path.join(clone, 'sw.js'), "var CACHE = 'agracta-app-v1';");
  fs.writeFileSync(path.join(clone, 'corpo.md'), 'corpo');
  git(clone, 'add', '-A'); git(clone, 'commit', '-q', '-m', 'base'); git(clone, 'push', '-q', 'origin', 'main');

  /* gh falso: registra cada chamada; o comportamento vem do ambiente */
  fs.mkdirSync(bin);
  const log = path.join(tmp, 'gh.log');
  fs.writeFileSync(path.join(bin, 'gh'), [
    '#!/usr/bin/env bash',
    'echo "$*" >> "$GH_LOG"',
    'case "$1 $2" in',
    '  "pr list") echo "${GH_ABERTAS:-0}";;',
    '  "pr create") [ "${GH_RECUSA:-0}" = 1 ] && { echo "GitHub Actions is not permitted to create or approve pull requests" >&2; exit 1; }; echo "https://github.com/x/y/pull/9";;',
    '  "workflow run") exit 0;;',
    'esac',
  ].join('\n'), { mode: 0o755 });

  function roda(env, conteudo) {
    git(clone, 'checkout', '-q', 'main');
    if (conteudo) {
      fs.writeFileSync(path.join(clone, 'data/cat.json'), conteudo);
      fs.writeFileSync(path.join(clone, 'sw.js'), "var CACHE = 'agracta-app-v2';");
    }
    fs.writeFileSync(log, '');
    const resumo = path.join(tmp, 'resumo.md'); fs.writeFileSync(resumo, '');
    const r = spawnSync('bash', [SCRIPT, 'automation/cat', 'Atualizar catálogo', 'corpo.md', 'Atualizar catálogo', 'data/cat.json', 'sw.js'], {
      cwd: clone, encoding: 'utf8',
      env: Object.assign({}, process.env, env, { PATH: bin + path.delimiter + process.env.PATH, GH_LOG: log,
        GITHUB_STEP_SUMMARY: resumo, GITHUB_REPOSITORY: 'Vyktorbio/Agracta', GITHUB_SERVER_URL: 'https://github.com' }),
    });
    return { status: r.status, saida: r.stdout + r.stderr, gh: fs.readFileSync(log, 'utf8'), resumo: fs.readFileSync(resumo, 'utf8') };
  }
  const branchesRemotas = () => git(clone, 'ls-remote', '--heads', 'origin').split('\n').filter(Boolean).map(l => l.split('refs/heads/')[1]).sort();
  const conteudoRemoto = () => git(clone, 'show', 'origin/automation/cat:data/cat.json');

  /* 0. nada mudou: nada acontece */
  let r = roda({}, null);
  ok(r.status === 0 && r.gh === '' && branchesRemotas().join() === 'main', 'sem mudança: nenhuma branch, nenhuma chamada ao GitHub');

  /* 1. GitHub recusa a PR */
  r = roda({ GH_RECUSA: '1' }, '{"p":2}');
  ok(r.status === 1, 'PR recusada: a execução falha (fica vermelha, não some)');
  ok(r.resumo.includes('https://github.com/Vyktorbio/Agracta/compare/main...automation/cat?expand=1'), 'o resumo traz o link para abrir a PR à mão');
  ok(r.resumo.includes('Allow GitHub Actions to create and approve pull requests'), 'e diz qual chave ligar');
  ok(/::error::/.test(r.saida), 'o log marca o erro com a explicação');
  ok(branchesRemotas().join() === 'automation/cat,main', 'a atualização fica numa branch fixa');
  ok(!/workflow run/.test(r.gh), 'sem PR, não pede CI');

  /* 2. semana seguinte, com a chave ligada: reaproveita a mesma branch e abre a PR */
  r = roda({}, '{"p":3}');
  ok(r.status === 0, 'PR aberta: sucesso');
  ok(/pr create --title Atualizar catálogo --body-file corpo.md --head automation\/cat --base main/.test(r.gh), 'abre a PR da branch fixa para o main');
  ok(/workflow run conferir-integracoes\.yml --ref automation\/cat/.test(r.gh), 'e pede o CI, que PR do Actions não dispara sozinha');
  ok(branchesRemotas().join() === 'automation/cat,main', 'continua uma branch só, sem acumular uma por semana');
  ok(conteudoRemoto() === '{"p":3}', 'com o dado mais novo');

  /* 3. PR já aberta: só atualiza */
  r = roda({ GH_ABERTAS: '1' }, '{"p":4}');
  ok(r.status === 0 && !/pr create/.test(r.gh), 'PR já aberta: não abre outra');
  ok(conteudoRemoto() === '{"p":4}', 'a PR aberta passa a mostrar o dado de hoje');
  ok(/workflow run conferir-integracoes\.yml/.test(r.gh), 'e o CI é pedido de novo para o commit novo');
  const msgs = git(clone, 'log', '--format=%s', 'origin/automation/cat');
  ok(msgs.split('\n').length === 2 && msgs.startsWith('Atualizar catálogo'), 'a branch é o main mais um commit, não uma pilha de execuções');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('Revisão automática: ' + n + ' verificações OK.');
