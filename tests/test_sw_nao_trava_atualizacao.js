/* A VERSÃO NOVA CONSEGUE ASSUMIR.
 *
 * O QUE ESTE TESTE PROTEGE
 *
 * O navegador só deixa a versão nova do service worker assumir quando a antiga
 * não tem nenhum evento pendente (pedido em andamento ou espera de fundo). No
 * uso real o aviso ficava em "Aplicando atualização…" e só fechar o app
 * resolvia: a versão antiga ficava ocupada sem prazo com
 *   1. pedidos a outros domínios (clima, mapas, endereço), que passavam pelo
 *      worker sem nunca entrar no cache;
 *   2. a espera de fundo da rede depois de abrir a página pela cópia guardada.
 *
 * Regras: pedido a outro domínio não passa pelo worker; a espera de fundo
 * termina no prazo mesmo com a rede pendurada; arquivos do próprio app
 * continuam passando pelo cache; o aviso travado não oferece "Recarregar".
 *
 * Rodar: node tests/test_sw_nao_trava_atualizacao.js
 * (SW_ARQUIVO=outro.js roda as mesmas regras em outra versão do sw.js)
 */
'use strict';
const fs=require('node:fs'), vm=require('node:vm');
const arquivo=process.env.SW_ARQUIVO||'sw.js';

function carregarSW(){
  const ouvintes={}, guardado=new Map();
  const caches={
    open:()=>Promise.resolve({put:(k,v)=>{guardado.set(String(k.url||k),v);return Promise.resolve();},
      match:k=>Promise.resolve(guardado.get(String(k.url||k))),addAll:()=>Promise.resolve()}),
    match:k=>Promise.resolve(guardado.get(String(k.url||k))),
    keys:()=>Promise.resolve([]),delete:()=>Promise.resolve(true)
  };
  let proxima=null;
  const ctx={URL,Promise,console,caches,setTimeout,clearTimeout,Request,
    fetch:()=>proxima==='pendurada'?new Promise(()=>{}):proxima?Promise.resolve(proxima):Promise.reject(new Error('sem rede')),
    self:{addEventListener:(k,f)=>{ouvintes[k]=f;},skipWaiting:()=>Promise.resolve(),
      clients:{claim:()=>Promise.resolve()},registration:{scope:'https://agracta.test/'}}};
  ctx.globalThis=ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(arquivo,'utf8'),ctx);
  return {ctx,rede(r){proxima=r;},
    evento(url,mode){
      const ev={respondeu:null,esperas:[]};
      ouvintes.fetch({request:{url,method:'GET',mode:mode||'cors'},
        respondWith:p=>{ev.respondeu=p;},waitUntil:p=>{ev.esperas.push(p);}});
      return ev;
    }};
}
const resposta=c=>({ok:true,status:200,redirected:false,type:'basic',corpo:c,clone(){return this;},text(){return Promise.resolve(String(this.corpo)+' runtime-status.js?v='+(/agracta-app-v(\d+)/.exec(require('fs').readFileSync('sw.js','utf8'))||[])[1]);}});
const termina=(p,ms)=>Promise.race([Promise.resolve(p).then(()=>true,()=>true),new Promise(r=>setTimeout(()=>r(false),ms))]);

(async()=>{
  let f=0; const ck=(ok,n)=>{console.log((ok?'  ok    ':'  FALHA ')+n); if(!ok) f++;};

  let sw=carregarSW(); sw.rede('pendurada');
  const fora=['https://api.open-meteo.com/v1/forecast?latitude=-22','https://gibs.earthdata.nasa.gov/tile/1/2/3.jpg',
    'https://nominatim.openstreetmap.org/search?q=x','https://planetarycomputer.microsoft.com/api/stac'];
  ck(fora.every(u=>{const ev=sw.evento(u); return !ev.respondeu&&!ev.esperas.length;}),
    'pedido a outro domínio não passa pelo worker (não o deixa ocupado)');

  sw=carregarSW(); sw.rede(resposta('JS'));
  const proprio=sw.evento('https://agracta.test/app.js?v=303');
  ck(!!proprio.respondeu&&(await proprio.respondeu).corpo==='JS','arquivo do próprio app continua passando pelo cache');

  sw=carregarSW(); sw.rede(resposta('APP'));
  await sw.evento('https://agracta.test/','navigate').respondeu; await new Promise(r=>setImmediate(r));
  sw.ctx.PRAZO_REDE_MS=20; sw.ctx.PRAZO_FUNDO_MS=60;
  sw.rede('pendurada');
  const nav=sw.evento('https://agracta.test/','navigate');
  const abriu=await termina(nav.respondeu,1000);
  const soltou=nav.esperas.length>0&&(await termina(Promise.all(nav.esperas),1500));
  ck(abriu,'rede pendurada: a página abre pela cópia guardada');
  ck(soltou,'rede pendurada: a espera de fundo termina no prazo e solta o worker');

  const aviso=fs.readFileSync('pwa-update.js','utf8');
  const travado=(aviso.match(/function stuck\(\)\{[\s\S]*?\n  \}/)||[''])[0];
  ck(travado&&travado.indexOf('location.reload')<0&&/feche o Agracta/i.test(travado),
    'aviso travado pede para fechar e abrir o app, sem o "Recarregar" que congelava');

  /* Teste no ar da 5.4.3 (19/12): o aviso desistia em 10 s, o worker antigo
     ainda podia ficar ocupado até 20 s, e a versão nova assumia sem a página
     recarregar. O prazo da página cobre o do worker e, passado o prazo, a
     página continua esperando a ativação. */
  const swSrc=fs.readFileSync('sw.js','utf8');
  const fundo=+((swSrc.match(/PRAZO_FUNDO_MS\s*=\s*(\d+)/)||[])[1]||0), ativar=+((aviso.match(/PRAZO_ATIVAR_MS=(\d+)/)||[])[1]||0);
  ck(fundo>0&&ativar>fundo,'a página espera a ativação mais que o worker antigo pode ficar ocupado ('+ativar+' > '+fundo+' ms)');
  ck(travado&&!/return;\s*\n\s*reloadAfterActivate\s*=\s*false;/.test(travado),'passado o prazo, a página continua esperando e recarrega quando a versão nova assumir');
  if(f){console.log('\n'+f+' falha(s).'); process.exitCode=1;}
  else console.log('Atualização: o worker antigo não fica ocupado sem prazo.');
  setTimeout(()=>process.exit(process.exitCode||0),50);
})().catch(e=>{console.error(e);process.exit(1);});
