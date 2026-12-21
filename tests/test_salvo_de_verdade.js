/* "Salvo neste aparelho" só quando foi gravado de verdade.
 *
 * Achado do Dots (mensagem 11 do Doc, na 5.7.2): com o armazenamento rápido
 * (localStorage) sem espaço, o cofre (IndexedDB) indisponível e o aparelho sem
 * rede, a edição ficava só na memória, mas o selo dizia
 * "Sem conexão · salvo neste aparelho · sobe sozinho quando a rede voltar".
 *
 * Os três casos que ele pediu:
 *  (a) uma das gravações falha e a outra salva  -> diz "salvo" (e só depois)
 *  (b) as duas falham                           -> aviso de falha que o aviso
 *                                                  de rede não cobre
 *  (c) a confirmação de uma revisão antiga chega depois da edição nova
 *                                               -> não vale para a nova
 *
 * Rodar: node tests/test_salvo_de_verdade.js
 */
var fs=require('fs'),vm=require('vm');
var fsync=fs.readFileSync('firebase-sync.js','utf8');
var mescla=fs.readFileSync('modulos/sync-mescla.js','utf8');
function pega(src,n){
  var i=src.indexOf('function '+n+'(');
  if(i<0) throw new Error('não achei '+n);
  var j=i,d=0,v=false;
  for(;j<src.length;j++){ if(src[j]==='{'){d++;v=true;} else if(src[j]==='}'){d--;if(v&&d===0){j++;break;}} }
  return src.slice(i,j);
}
var falhas=0,passou=0;
function ck(ok,n){ if(ok){passou++;console.log('  ok    '+n);}else{falhas++;console.log('  FALHA '+n);} }

var EL={style:{}};
var ctx={
  console:{error:function(){}},
  setTimeout:setTimeout, clearTimeout:clearTimeout, Promise:Promise,
  document:{hidden:false,
    getElementById:function(id){ return id==='cloudBadge'?(ctx._temSelo?EL:null):(id==='cloudBadgeCss'?{}:null); },
    createElement:function(){ return EL; },
    head:{appendChild:function(){}}, body:{appendChild:function(){ ctx._temSelo=true; }}},
  clean:function(s){ return s; }, localAtivoAtual:function(){ return null; },
  _unsavedChanges:true,
  navigator:{onLine:false}
};
ctx.window=ctx;
vm.createContext(ctx);
vm.runInContext([
  'var FB={checkpointChain:Promise.resolve(),checkpointWaiters:[]};',
  'var GRAVACOES=[];',
  /* checkpointWrite falso: cada gravação espera o teste dizer se deu certo. */
  'function checkpointWrite(rec){ return new Promise(function(res,rej){ GRAVACOES.push({rec:rec,ok:function(){res(true);},erro:function(){rej(new Error("IndexedDB indisponível"));}}); }); }',
  pega(fsync,'localNovaRevisao'), pega(fsync,'localEstado'), pega(fsync,'localCofre'),
  'window.agractaLocalEstado=localEstado;',
  pega(fsync,'checkpointFlush'), pega(fsync,'checkpointFalhou'), pega(fsync,'checkpointOk'),
  pega(fsync,'checkpointPut'), pega(mescla,'cloudBadge')
].join('\n'),ctx);

function selo(){ return EL.style.display==='none' ? '' : String(EL.textContent||''); }
function espera(){ return new Promise(function(r){ setImmediate(r); }); }
function editar(lsOk){
  ctx._agractaLocalSaveOk=lsOk;
  var p=ctx.checkpointPut({x:Math.random()},true);
  p.catch(function(e){ ctx.checkpointFalhou(e); });
  return p;
}
function semRede(){ ctx.cloudBadge('offline','=⌁ Sem conexão · salvo neste aparelho · sobe sozinho quando a rede voltar'); }

(async function(){
  console.log('\n--- (a) armazenamento rápido falha, cofre salva ---');
  ctx._unsavedChanges=true;
  editar(false); await espera();
  semRede();
  ck(/salvando neste aparelho…/.test(selo()) && !/salvo neste/.test(selo()),'antes do cofre responder diz "salvando": '+selo());
  ctx.GRAVACOES.shift().ok(); await espera(); await espera();
  ck(ctx.agractaLocalEstado()==='ok','o cofre confirmou esta revisão');
  ck(/Sem conexão · salvo neste aparelho/.test(selo()),'e só agora o selo diz "salvo": '+selo());

  console.log('\n--- (a) armazenamento rápido salva, cofre falha ---');
  editar(true); await espera();
  semRede();
  ck(/salvo neste aparelho/.test(selo()),'o armazenamento rápido já gravou esta edição: '+selo());
  ctx.GRAVACOES.shift().erro(); await espera(); await espera();
  ck(ctx.agractaLocalEstado()==='ok','continua salva neste aparelho');
  ck(/cofre offline/.test(selo()) && !/nuvem em dia/.test(selo()),'o aviso do cofre não diz "nuvem em dia" com a edição ainda sem subir: '+selo());

  console.log('\n--- (b) as duas falham ---');
  editar(false); await espera();
  ctx.GRAVACOES.shift().erro(); await espera(); await espera();
  ck(ctx.agractaLocalEstado()==='falhou','estado: falhou');
  ck(/não foi salva neste aparelho/.test(selo()) && EL.className.indexOf('cb-error')>=0,'aparece o aviso de falha: '+selo());
  semRede();
  ck(/não foi salva neste aparelho/.test(selo()) && !/salvo neste/.test(selo()),'o aviso de rede não cobre a falha: '+selo());
  ctx.cloudBadge('offline','=⌁ salvo no aparelho · aguardando conexão');
  ck(/não foi salva neste aparelho/.test(selo()),'nem o aviso do evento "offline" do navegador');
  ctx.cloudBadge('saving');
  ck(/não foi salva neste aparelho/.test(selo()),'nem o "salvando na nuvem"');
  ctx._unsavedChanges=false; ctx.cloudBadge('saved');
  ck(selo()==='','quando a nuvem recebe a edição, o aviso sai');
  ctx._unsavedChanges=true;

  console.log('\n--- (c) confirmação antiga chegando depois da edição nova ---');
  editar(false); await espera();            /* revisão 1, gravação em andamento */
  var r1=ctx.GRAVACOES.shift();
  editar(false); await espera();            /* revisão 2, esperando na fila */
  semRede();
  r1.ok(); await espera(); await espera();  /* o cofre confirma a revisão 1 */
  ck(ctx.agractaLocalEstado()==='pendente','a confirmação da revisão 1 não vale para a 2');
  ck(/salvando neste aparelho…/.test(selo()) && !/salvo neste/.test(selo()),'o selo segue "salvando": '+selo());
  await espera(); await espera();
  ck(ctx.GRAVACOES.length===1,'a revisão 2 só começa a gravar depois da 1');
  ctx.GRAVACOES.shift().erro(); await espera(); await espera();
  ck(ctx.agractaLocalEstado()==='falhou','a revisão 2 falhou: estado "falhou"');
  ck(/não foi salva neste aparelho/.test(selo()),'e o aviso de falha aparece: '+selo());

  console.log('\n--- falha antiga não derruba revisão nova que salvou ---');
  editar(false); await espera();
  var a=ctx.GRAVACOES.shift();
  editar(true); await espera();             /* nova edição, armazenamento rápido gravou */
  a.erro(); await espera(); await espera();
  ck(ctx.agractaLocalEstado()==='ok','a falha da revisão velha não marca a nova como perdida');
  await espera(); if(ctx.GRAVACOES.length) ctx.GRAVACOES.shift().ok(); await espera();

  console.log('\n--- o caminho real usa as revisões ---');
  ck(/FB\.checkpointPendingRev=localNovaRevisao\(\)/.test(fsync),'checkpointPut numera cada edição');
  ck(/localCofre\(rev,false\)/.test(fsync) && /localCofre\(rev,true\)/.test(fsync),'checkpointFlush confirma ou derruba a revisão que gravou');

  console.log('');
  if(falhas){ console.log('FALHOU: '+falhas+' de '+(falhas+passou)); process.exit(1); }
  console.log('todas as '+passou+' checagens passaram');
})().catch(function(e){ console.log('FALHA erro '+e.stack); process.exit(1); });
