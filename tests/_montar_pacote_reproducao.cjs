/* Ajudante do tests/motor_pacote_reproducao.py: monta o ZIP de reprodução com o
   MESMO código que roda no aparelho (estatistica/pacote-reproducao.js).
   Uso: node tests/_montar_pacote_reproducao.cjs entrada.json saida.zip
   entrada.json = {pacote, parcelas?, versoes?} */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const R = require('../estatistica/pacote-reproducao.js');

const [entrada, saida] = process.argv.slice(2);
const raiz = path.join(__dirname, '..');
const ent = JSON.parse(fs.readFileSync(entrada, 'utf8'));
const motorDir = path.join(raiz, 'estatistica', 'bioengine');
const motor = {};
fs.readdirSync(motorDir).filter(f => f.endsWith('.py')).forEach(f => { motor[f] = fs.readFileSync(path.join(motorDir, f), 'utf8'); });

R.montarZip({
  pacote: ent.pacote,
  parcelas: ent.parcelas || null,
  versoes: ent.versoes || {agracta: {numero: 999, legivel: R.versaoLegivel(999)}, estatistica: 'teste', bibliotecas: {}},
  motor,
  scripts: {
    R: fs.readFileSync(path.join(raiz, 'estatistica', 'reproducao', 'reproduzir.R'), 'utf8'),
    py: fs.readFileSync(path.join(raiz, 'estatistica', 'reproducao', 'reproduzir.py'), 'utf8')
  },
  geradoEm: '2026-12-20T01:00:00.000Z',
  sha256: async b => crypto.createHash('sha256').update(b).digest('hex')
}).then(z => {
  fs.writeFileSync(saida, z.bytes);
  process.stdout.write(z.nome + '\n');
}).catch(e => { console.error(e); process.exit(1); });
