'use strict';
/* O REGISTRO DA OQ REPETE O RESULTADO DOS TESTES (revisão do código, 26/12/2026).
 *
 * tools/registro-oq.sh passava a saída dos testes das regras por um filtro de cores
 * e lia o código de saída do filtro: o registro dizia "Regras do Firestore: APROVADO"
 * mesmo com o teste reprovado, e o script terminava com sucesso.
 *
 * Aqui roda o script de verdade numa pasta temporária, com o portão e o npm trocados
 * por comandos que passam ou falham. Depois, o conferir.sh de verdade, com uma das
 * conferências dele quebrada: conferência que não rodou não pode sair como ok.
 * Sem rede: o curl também é trocado.
 * Rodar: node tests/test_registro_oq.js */
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const raiz = path.join(__dirname, '..');
let n = 0, falhas = 0;
const ok = (c, m) => { if (c) n++; else { falhas++; console.log('  FALHA ' + m); } };
const pastas = [];
function pasta() { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agracta-oq-')); pastas.push(d); fs.mkdirSync(d + '/bin'); return d; }
function comando(arq, corpo) { fs.writeFileSync(arq, '#!/bin/bash\n' + corpo + '\n'); fs.chmodSync(arq, 0o755); }
function bash(d, args) {
  const r = spawnSync('bash', args, { cwd: d, encoding: 'utf8', timeout: 60000, env: Object.assign({}, process.env, { PATH: d + '/bin:' + process.env.PATH }) });
  return { cod: r.status, saida: String(r.stdout || '') + String(r.stderr || '') };
}

/* ---- 1. registro-oq.sh ---- */
function registro(portao, regras, args) {
  const d = pasta(); fs.mkdirSync(d + '/tools');
  fs.copyFileSync(raiz + '/tools/registro-oq.sh', d + '/tools/registro-oq.sh');
  fs.writeFileSync(d + '/sw.js', "var CACHE='agracta-app-v1';\n");
  comando(d + '/conferir.sh', portao); comando(d + '/bin/npm', regras); comando(d + '/bin/curl', 'exit 1');
  const r = bash(d, ['tools/registro-oq.sh'].concat(args));
  const pr = d + '/registros-validacao', arq = fs.existsSync(pr) ? fs.readdirSync(pr).find((f) => /\.txt$/.test(f)) : null;
  const t = arq ? fs.readFileSync(pr + '/' + arq, 'utf8') : '';
  return { cod: r.cod, texto: t, regras: (/Regras do Firestore\s*: (.*)/.exec(t) || [])[1], portao: (/Portão \(conferir\.sh\)\s*: (.*)/.exec(t) || [])[1] };
}
const VERDE = 'printf "   \\033[0;32mok\\033[0m   x\\n  \\033[0;32m\\033[1mPODE SUBIR.\\033[0m\\n"; exit 0';
const VERMELHO = 'printf "  NAO SUBA.\\n"; exit 1';
const REGRAS = ['--com-regras'];

let r = registro(VERDE, 'echo "FALHOU: técnico conseguiu finalizar estudo"; exit 1', REGRAS);
ok(r.regras === 'REPROVADO', 'regras que falham: o registro diz REPROVADO (disse ' + r.regras + ')');
ok(r.cod !== 0, 'regras que falham: o script sai com erro (saiu com ' + r.cod + ')');
ok(/FALHOU: técnico/.test(r.texto) && r.portao === 'APROVADO', 'e a saída do teste fica no registro, com o portão aprovado');
r = registro(VERDE, 'printf "\\033[0;32mtudo ok\\033[0m\\n"; exit 0', REGRAS);
ok(r.regras === 'APROVADO' && r.cod === 0, 'regras que passam: APROVADO e sai com 0 (' + r.regras + ', ' + r.cod + ')');
ok(/tudo ok/.test(r.texto) && r.texto.indexOf('\x1b') < 0, 'o registro continua sem as cores do Terminal');
r = registro(VERMELHO, 'exit 0', REGRAS);
ok(r.portao === 'REPROVADO' && r.regras === 'APROVADO' && r.cod !== 0, 'portão reprovado: o registro diz e o script sai com erro');
r = registro('echo "FALHA esperava PODE SUBIR"; exit 1', 'exit 0', []);
ok(r.portao === 'REPROVADO' && r.cod !== 0, 'portão que sai com erro reprova, mesmo citando "PODE SUBIR" (' + r.portao + ', ' + r.cod + ')');
r = registro(VERDE, 'exit 1', []);
ok(/^NÃO EXECUTADO/.test(r.regras) && r.cod === 0, 'sem --com-regras: NÃO EXECUTADO, e o resultado é o do portão');
r = registro(VERDE, 'echo "Error: Could not spawn java"; exit 1', REGRAS);
ok(/^NÃO EXECUTADO/.test(r.regras) && r.cod !== 0, 'emulador que não subiu: NÃO EXECUTADO e sai com erro');

/* ---- 2. conferir.sh: conferência que quebra não sai como ok ---- */
function portao(prepara) {
  const d = pasta(); fs.mkdirSync(d + '/tests'); fs.mkdirSync(d + '/estatistica'); fs.mkdirSync(d + '/tools');
  fs.copyFileSync(raiz + '/conferir.sh', d + '/conferir.sh'); fs.copyFileSync(raiz + '/tests/check-assets.cjs', d + '/tests/check-assets.cjs');
  comando(d + '/bin/curl', 'exit 1'); comando(d + '/bin/python3', 'exit 0');
  fs.writeFileSync(d + '/index.html', '<link href="styles.css?v=1"><script src="app.js?v=1"></script>');
  fs.writeFileSync(d + '/sw.js', "var CACHE='agracta-app-v1';\nvar ASSETS=['./styles.css?v=1','./app.js?v=1'];\n");
  fs.writeFileSync(d + '/estatistica/sw.js', "const SHELL=['./app.js?v=1'];\n"); fs.writeFileSync(d + '/estatistica/index.html', '<script src="app.js?v=1"></script>');
  ['app.js', 'estatistica/app.js'].forEach((f) => fs.writeFileSync(d + '/' + f, 'var a=1;\n')); fs.writeFileSync(d + '/styles.css', '');
  ['prancha.html', 'croqui.html'].forEach((f) => fs.writeFileSync(d + '/' + f, '<script>var a=1;</script>'));
  if (prepara) prepara(d);
  return bash(d, ['conferir.sh', '--pull-request']);
}
let p = portao();
ok(p.cod === 0 && /PODE SUBIR/.test(p.saida), 'pasta sadia: PODE SUBIR' + (p.cod ? '\n' + p.saida : ''));
p = portao((d) => fs.writeFileSync(d + '/tests/check-assets.cjs', 'throw new Error("quebrou");\n'));
ok(p.cod !== 0 && !/ok.*todo arquivo pré-carregado existe/.test(p.saida), 'conferência dos arquivos pré-carregados quebrada: não sai como ok (código ' + p.cod + ')');
/* uma pasta no lugar do arquivo faz a leitura dar erro no meio da conferência */
p = portao((d) => { fs.rmSync(d + '/estatistica/index.html'); fs.mkdirSync(d + '/estatistica/index.html'); fs.writeFileSync(d + '/tests/check-assets.cjs', ''); });
ok(p.cod !== 0 && !/ok.*as duas casas/.test(p.saida), 'conferência das versões quebrada: não sai como ok (código ' + p.cod + ')');
p = portao((d) => fs.mkdirSync(d + '/probit.html'));
ok(p.cod !== 0 && !/ok.*tudo o que as telas do app carregam/.test(p.saida), 'conferência do pré-cache quebrada: não sai como ok (código ' + p.cod + ')');

pastas.forEach((d) => fs.rmSync(d, { recursive: true, force: true }));
if (falhas) { console.log(falhas + ' de ' + (n + falhas) + ' FALHARAM'); process.exit(1); }
console.log(n + ' ok');
