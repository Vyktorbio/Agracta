/* Sobe o app inteiro num DOM de verdade e vê se ele arranca sem estourar.
 *
 * Este teste apontava para "/Users/victorchavesmachado/Documents/projeto
 * bioestat/", uma pasta que não existe mais em máquina nenhuma — então ele
 * falhava SEMPRE, e o "Conferir antes de publicar" dizia NAO SUBA em toda
 * publicação. Um alarme que toca sempre é um alarme que ninguém mais escuta.
 * Agora ele lê a pasta onde ele mesmo está.
 *
 * O jsdom é opcional: sem ele instalado o teste se declara PULADO em vez de
 * falhar, porque não ter a biblioteca não diz nada sobre o app.
 * Para rodar de verdade: npm install jsdom
 */
var fs = require('fs');
var path = require('path');
var jsdom;
try{ jsdom = require('jsdom'); }
catch(e){
  console.log('PULADO: jsdom não está instalado (npm install jsdom para rodar este teste).');
  process.exit(0);
}
var JSDOM = jsdom.JSDOM;

var raiz = path.join(__dirname, '..');
var htmlPath = path.join(raiz, 'index.html');
var html = fs.readFileSync(htmlPath, 'utf8');
var vendorDir = path.join(raiz, 'vendor');
var runtimeErrors = [];

var virtualConsole = new jsdom.VirtualConsole();
virtualConsole.on("error", function(err) {
  console.error("CONSOLE ERROR:", err);
});
virtualConsole.on("jsdomError", function(err) {
  runtimeErrors.push(err.message);
  console.error("JSDOM error:", err.message);
  if (err.stack) console.error(err.stack);
});
virtualConsole.on("log", function(msg) {
  console.log("Console log:", msg);
});

// Set up JSDOM window without loading external network resources (prevent JSDOM network errors)
var dom = new JSDOM(html, {
  runScripts: "outside-only",
  virtualConsole: virtualConsole
});

var window = dom.window;

// Mock APIs that are not implemented in JSDOM or fail
Object.defineProperty(window, 'alert', {
  value: function(msg) { console.log("MOCKED ALERT:", msg); },
  writable: true,
  configurable: true
});
var store = {};
Object.defineProperty(window, 'localStorage', {
  value: {
    getItem: function(key) { return store[key] || null; },
    setItem: function(key, val) { store[key] = String(val); },
    removeItem: function(key) { delete store[key]; },
    clear: function() { store = {}; }
  },
  writable: true,
  configurable: true
});
window.navigator.geolocation = {
  watchPosition: function() {},
  getCurrentPosition: function() {}
};
/* jsdom não tem fetch. Aqui o teste roda sem rede: toda busca falha como falharia
   num aparelho offline — e o app precisa aguentar isso sem erro solto. */
window.fetch = function(){ return Promise.reject(new TypeError('Failed to fetch (teste sem rede)')); };
window.onerror = function(msg, url, line, col, err) {
  runtimeErrors.push(String(msg));
  console.error("WINDOW RUNTIME ERROR:", msg, "at line", line, "col", col);
  if (err) console.error(err.stack);
};

// Helper to execute a JS file inside the JSDOM context
function executeFile(filePath) {
  var code = fs.readFileSync(filePath, 'utf8');
  try {
    dom.window.eval(code);
  } catch (e) {
    console.error("Error executing " + path.basename(filePath) + ":", e.message);
    if (e.stack) console.error(e.stack);
    process.exit(1);
  }
}

/* 1. Carrega os arquivos NA ORDEM QUE O index.html DECLARA.
   ----------------------------------------------------------------------------
   Antes esta lista era escrita à mão e tinha cinco arquivos de vendor. O app.js
   NÃO estava nela. O teste dizia "sobe o app inteiro e vê se ele arranca" e
   nunca carregava o app — a primeira verificação de auditoria estourava em
   `ensureConfig is not defined`, que é uma função do app.js.

   Ninguém viu porque o teste estava PULADO por falta do jsdom, e o portão
   contava pulado como aprovado. Três camadas de silêncio em cima do mesmo
   ponto cego.

   Lendo do index.html, a lista não pode mais envelhecer: arquivo novo entra no
   teste no mesmo commit em que entra no app. */
function scriptsDoIndex(){
  var re = /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi, m, out = [];
  while ((m = re.exec(html)) !== null){
    var p0 = m[1].split('?')[0];
    if (/^https?:/i.test(p0)) continue;          /* CDN: não é nosso código */
    out.push(p0);
  }
  return out;
}
var carregados = 0, ausentes = [];
scriptsDoIndex().forEach(function(rel){
  var abs = path.join(raiz, rel);
  if (!fs.existsSync(abs)){ ausentes.push(rel); return; }
  executeFile(abs);
  carregados++;
  /* O leaflet-rotate espera LF; o index.html real o define entre os scripts. */
  if (/leaflet\.js$/.test(rel)) window.LF = window.L;
});
console.log('Carregados ' + carregados + ' arquivos do index.html.');
if (ausentes.length){
  console.error('ARQUIVO DECLARADO NO index.html E AUSENTE NO DISCO: ' + ausentes.join(', '));
  process.exit(1);
}
if (typeof window.ensureConfig !== 'function'){
  console.error('O app.js nao definiu ensureConfig — o app nao arrancou.');
  process.exit(1);
}

// 2. Extract and run inline script blocks from index.html
var scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
var match;
var count = 0;

while ((match = scriptRegex.exec(html)) !== null) {
  var openingTag = match[0].substring(0, match[0].indexOf('>') + 1);
  var srcMatch = openingTag.match(/src=["'](.*?)["']/i);
  if (srcMatch) {
    // Skip external script files as they are loaded manually above
    continue;
  }
  var code = match[1];
  count++;
  console.log("Running inline script " + count + "...");
  try {
    dom.window.eval(code);
  } catch (e) {
    console.error("Runtime error in script " + count + ":", e.message);
    if (e.stack) console.error(e.stack);
    process.exit(1);
  }
}

console.log("JSDOM execution completed. Checking for errors in window.onload...");
try {
  // Trigger DOMContentLoaded and onload events
  var event = window.document.createEvent("Event");
  event.initEvent("DOMContentLoaded", true, true);
  window.document.dispatchEvent(event);
  
  var loadEvent = window.document.createEvent("Event");
  loadEvent.initEvent("load", true, true);
  window.dispatchEvent(loadEvent);
} catch (e) {
  console.error("Error during load/init trigger:", e.message);
  if (e.stack) console.error(e.stack);
  process.exit(1);
}

// Unit tests for Admin Control, BPL Audit trail, Input validation, and Role-based Merge
try {
  console.log("Running Comprehensive Application Audit Tests...");
  dom.window.eval(`
    (function() {
      // 1. Config initialization and basic access checks
      data = {};
      ensureConfig();
      if (!data.__config) throw new Error("ensureConfig did not initialize __config");
      if ('adminPassword' in data.__config) throw new Error("o painel admin não tem mais senha: ensureConfig não pode criar adminPassword");
      data.__config.adminPassword = 'legado'; ensureConfig();
      if ('adminPassword' in data.__config) throw new Error("ensureConfig deve apagar a senha legada que ainda chega da nuvem");
      data.__config.adminEmail = 'tecnico@agracta.com'; ensureConfig();
      if (data.__config.adminEmail !== 'machadovictorchaves@gmail.com') throw new Error("default admin email incorrect");

      // checkAccess saiu na 20a publicação: era o controle de acesso da época do
      // Supabase. Quem entra hoje é decidido pelos membros do Firestore
      // (firestore.rules). O nome do roster continua valendo para a trilha,
      // conferida logo abaixo.
      data.__config.allowedUsers.push({ email: 'tech@agracta.com', nome: 'John Doe' });

      // 2. Trilha de auditoria: NOME é nome de pessoa, nunca rótulo nem e-mail.
      //
      //    Este bloco esperava 'Administrador' e 'Local/Offline' — as duas
      //    strings que a identidade BPL passou a REJEITAR de propósito, porque
      //    rubrica é o nome de quem assinou, e ninguém se chama Administrador.
      //    O app mudou; o teste não, porque estava pulado por falta do jsdom e o
      //    portão contava pulado como aprovado. Agora ele confere a regra atual.
      _authUser = { email: 'tech@agracta.com' };
      var study = { audit: [] };
      logStudyAuditInObject(study, 'Test Action', 'Test Details');
      if (study.audit[0].user !== 'John Doe') throw new Error("Audit log should resolve tech friendly name");
      if (study.audit[0].por !== 'tech@agracta.com') throw new Error("Audit log should keep the email in 'por'");
      if (study.audit[0].autenticado !== true) throw new Error("Audit log should mark an authenticated session");

      //    Admin sem nome cadastrado: NÃO vira 'Administrador'. Fica
      //    'Não identificado', que é a verdade — e o e-mail continua ao lado,
      //    em 'por', para a rastreabilidade não depender do nome.
      _authUser = { email: 'machadovictorchaves@gmail.com' };
      var studyAdmin = { audit: [] };
      logStudyAuditInObject(studyAdmin, 'Admin Action', 'Admin Details');
      if (studyAdmin.audit[0].user !== 'Não identificado') throw new Error("Admin sem nome cadastrado deve ficar 'Não identificado', não 'Administrador'");
      if (studyAdmin.audit[0].por !== 'machadovictorchaves@gmail.com') throw new Error("O e-mail do admin deve continuar em 'por'");
      if (studyAdmin.audit[0].autenticado !== true) throw new Error("Sessão do admin é autenticada");

      //    Sem sessão (o caso normal no talhão): também 'Não identificado', e a
      //    trilha marca que NÃO houve autenticação. É o que separa uma rubrica
      //    de um carimbo automático.
      _authUser = null;
      var studyOffline = { audit: [] };
      logStudyAuditInObject(studyOffline, 'Offline Action', 'Offline Details');
      if (studyOffline.audit[0].user !== 'Não identificado') throw new Error("Sem sessão deve ficar 'Não identificado', não 'Local/Offline'");
      if (studyOffline.audit[0].por !== null) throw new Error("Sem sessão não há e-mail para gravar");
      if (studyOffline.audit[0].autenticado !== false) throw new Error("Sem sessão a trilha tem de marcar que não houve autenticação");

      //    E o nome declarado NESTE APARELHO vale quando não há sessão: a
      //    alternativa era gravar um rótulo na rubrica de quem trabalhou.
      data.__config.meuNome = 'Maria do Campo';
      var studyLocal = { audit: [] };
      logStudyAuditInObject(studyLocal, 'Local Action', 'Local Details');
      if (studyLocal.audit[0].user !== 'Maria do Campo') throw new Error("Sem sessão, o nome declarado no aparelho vale");
      if (studyLocal.audit[0].autenticado !== false) throw new Error("Ter nome não transforma sessão nenhuma em autenticada");
      data.__config.meuNome = '';

      // 3. Range and input validation (avValidateCell)
      _avGrid = { tipos: { v1: 'pct', v2: 'contagem' } };
      
      // Out-of-range input is REJECTED (never coerced into an invented value)
      var inpPctOver = { getAttribute: function() { return 'v1'; }, value: '150' };
      avValidateCell(inpPctOver);
      if (inpPctOver.value !== '') throw new Error("Percentage > 100 should be rejected");

      var inpPctUnder = { getAttribute: function() { return 'v1'; }, value: '-10' };
      avValidateCell(inpPctUnder);
      if (inpPctUnder.value !== '') throw new Error("Percentage < 0 should be rejected");

      // Count validation (negative and decimals rejected; PT-BR thousands accepted)
      var inpCountNeg = { getAttribute: function() { return 'v2'; }, value: '-5' };
      avValidateCell(inpCountNeg);
      if (inpCountNeg.value !== '') throw new Error("Negative count should be rejected");

      var inpCountDec = { getAttribute: function() { return 'v2'; }, value: '12.8' };
      avValidateCell(inpCountDec);
      if (inpCountDec.value !== '') throw new Error("Count decimal should be rejected, not floored");
      var inpCountMil = { getAttribute: function() { return 'v2'; }, value: '1.200' };
      avValidateCell(inpCountMil);
      if (inpCountMil.value !== '1200') throw new Error("Count 1.200 should read as 1200");

      var inpInvalid = { getAttribute: function() { return 'v2'; }, value: 'abc' };
      avValidateCell(inpInvalid);
      if (inpInvalid.value !== '') throw new Error("Invalid number input should be reset to empty");

      // 4. clearLocalStorageData saiu com o logout do Supabase. O logout do
      //    Firebase guarda os dados no aparelho (local-first) e desautoriza o
      //    aparelho para o modo offline — isso está em test_offline_local.js.

      // 5. Config merge logic role priority (admin vs tech)
      var localConf = {
        data: {
          __config: { adminEmail: 'machadovictorchaves@gmail.com', nota: 'old', allowedUsers: [] }
        }
      };
      var cloudConf = {
        data: {
          __config: { adminEmail: 'machadovictorchaves@gmail.com', nota: 'new', allowedUsers: [{ email: 't1@agracta.com', nome: 'Tech 1' }] }
        }
      };

      // When admin merges, local wins
      _authUser = { email: 'machadovictorchaves@gmail.com' };
      var mergedAdmin = cloudMerge(localConf, cloudConf);
      if (mergedAdmin.data.__config.nota !== 'old') throw new Error("Admin local config should overwrite cloud config");

      // When technician merges, cloud wins
      _authUser = { email: 't1@agracta.com' };
      var mergedTech = cloudMerge(localConf, cloudConf);
      if (mergedTech.data.__config.nota !== 'new') throw new Error("Tech local config should be overwritten by cloud config");

      // Um técnico que grave o próprio e-mail como adminEmail na nuvem não passa
      // a vencer a mescla: quem decide é a conta logada, não o dado sincronizado.
      var cloudTomada = { data: { __config: { adminEmail: 't1@agracta.com', nota: 'da-nuvem', allowedUsers: [] } } };
      var localTec = { data: { __config: { adminEmail: 't1@agracta.com', nota: 'do-tecnico', allowedUsers: [] } } };
      _authUser = { email: 't1@agracta.com' };
      window._adminUnlocked = true;
      var mergedTomada = cloudMerge(localTec, cloudTomada);
      window._adminUnlocked = false;
      if (mergedTomada.data.__config.nota !== 'da-nuvem') throw new Error("adminEmail da nuvem ou painel destravado não podem dar prioridade de admin a um técnico");
    })()
  `);
  console.log("Comprehensive Application Audit Tests PASSED successfully.");
} catch (e) {
  console.error("Audit test failed:", e.message);
  process.exit(1);
}


// Wait a bit and exit
setTimeout(function() {
  if (runtimeErrors.length) {
    console.error('FALHA: erros durante o carregamento/eventos: ' + runtimeErrors.join('; '));
    process.exit(1);
  }
  console.log("Check complete.");
  process.exit(0);
}, 500);
