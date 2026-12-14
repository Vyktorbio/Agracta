/* Portal do patrocinador retirado (13/12/2026), a pedido.
 *  - sem página, script, tela de Administração, núcleo nem cache do portal;
 *  - regras sem clientPortals (cai no "nega tudo");
 *  - o campo "Patrocinador do estudo" continua na ficha (é dado do estudo).
 * Rodar: node tests/test_sem_portal.js */
'use strict';
const assert=require('node:assert/strict'),fs=require('fs');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;console.log('  ok    '+m);};
const ler=f=>fs.readFileSync(f,'utf8');
for(const f of ['cliente.html','cliente.js','integracoes-clientes.js','vendor/portal-core.js'])
  ok(!fs.existsSync(f),f+' não existe mais');
const idx=ler('index.html'),sw=ler('sw.js'),app=require('./_fonte_app.cjs')(),ui=ler('ui-campo.js'),ig=ler('integracoes.js'),rules=ler('firestore.rules'),cc=ler('vendor/conhecimento-core.js');
ok(!/integracoes-clientes|portal-core/.test(idx),'index.html não carrega o portal');
ok(!/cliente\.html|cliente\.js|integracoes-clientes|portal-core|\|cliente\|/.test(sw),'service worker não guarda o portal');
ok(!/abrirPatrocinadores/.test(app+ui+ig),'sem tela Patrocinadores no Menu');
ok(!/agClientes/.test(ig)&&!/aba==='clientes'/.test(ig),'Análise de resultados sem a aba do portal');
ok(!/relatorioCliente/.test(cc),'sem a projeção do relatório para o portal');
ok(!/match \/clientPortals|isPortalClient/.test(rules),'regras sem acesso de fora (clientPortals nega tudo)');
ok(/match \/\{document=\*\*\} \{\s*allow read, write: if false;/.test(rules),'o "nega tudo" continua no fim das regras');
ok(/\['cliente','Patrocinador do estudo'\]/.test(ig),'campo Patrocinador do estudo continua na ficha');
ok(!/portal-rules\.cjs/.test(ler('package.json')),'teste de regras do portal fora do npm run test:regras');
console.log('\n'+n+' verificações ok');
