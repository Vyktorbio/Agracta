/* O SHELL OFFLINE É O APP, E SÓ O APP.
 *
 * O QUE ESTE TESTE PROTEGE
 *
 * A navegação é "rede primeiro, guarda a resposta como index.html para o offline".
 * Sem conferir a resposta, qualquer página virava o app offline: um 404 (endereço
 * digitado errado) ou a página de login de um Wi-Fi com portal cativo — que chega
 * REDIRECIONADA e com status 200. No campo, sem sinal, o app abria essa página.
 *
 * Regras: só a página do próprio app, com resposta ok, não redirecionada e de mesma
 * origem, é guardada; sem rede, a navegação devolve o shell guardado.
 *
 * Rodar: node tests/test_sw_shell_offline.js
 */
'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');

function carregarSW(addAll=()=>Promise.resolve()){
  const guardado=new Map(), ouvintes={};
  const caches={
    open:()=>Promise.resolve({ put:(k,v)=>{ guardado.set(String(k.url||k),v); return Promise.resolve(); },
                               match:k=>Promise.resolve(guardado.get(String(k.url||k))), addAll }),
    match:k=>Promise.resolve(guardado.get(String(k.url||k))),
    keys:()=>Promise.resolve([]), delete:()=>Promise.resolve(true)
  };
  let proxima=null;
  const ctx={URL,Promise,console,caches,setTimeout,clearTimeout,
    Request:class extends Request{constructor(url,options){super(new URL(url,"https://agracta.test/"),options);}},
    fetch:()=>proxima==='pendurada'?new Promise(()=>{}):proxima?Promise.resolve(proxima):Promise.reject(new Error('sem rede')),
    self:{addEventListener:(k,f)=>{ouvintes[k]=f;},skipWaiting:()=>Promise.resolve(),
          clients:{claim:()=>Promise.resolve()},registration:{scope:'https://agracta.test/'}}};
  ctx.self.caches=caches; ctx.globalThis=ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('sw.js','utf8'),ctx);
  return {
    ctx,
    guardado,
    instalar(){ let pronto; ouvintes.install({waitUntil:p=>{pronto=p;}}); return pronto; },
    rede(resp){ proxima=resp; },
    async navegar(caminho){
      let p; ouvintes.fetch({request:{url:'https://agracta.test'+caminho,method:'GET',mode:'navigate'},respondWith:x=>{p=x;}});
      const r=await p; await new Promise(res=>setImmediate(res)); return r;
    }
  };
}
function resposta(corpo,o){ o=o||{};
  return {ok:(o.status||200)<300,status:o.status||200,redirected:!!o.redirected,type:o.type||'basic',corpo,clone(){return this;},text(){return Promise.resolve(String(this.corpo)+' runtime-status.js?v='+(/agracta-app-v(\d+)/.exec(require('fs').readFileSync('sw.js','utf8'))||[])[1]);}}; }

(async()=>{
  let f=0; const ck=(ok,n)=>{ console.log((ok?'  ok    ':'  FALHA ')+n); if(!ok) f++; };
  const shell=()=>{ const v=sw.guardado.get('./index.html'); return v&&v.corpo; };

  var sw=carregarSW();
  sw.rede(resposta('APP')); await sw.navegar('/');
  ck(shell()==='APP','a página do app, íntegra, vira o shell offline');

  sw.rede(resposta('PAGINA 404',{status:404})); await sw.navegar('/agracta-digitado-errado');
  ck(shell()==='APP','um 404 NÃO substitui o shell');

  sw.rede(resposta('LOGIN DO WI-FI DA FAZENDA',{redirected:true})); await sw.navegar('/');
  ck(shell()==='APP','a página de portal cativo (redirecionada, status 200) NÃO substitui o shell');

  sw.rede(resposta('OUTRA PAGINA DO SITE')); await sw.navegar('/docs/');
  ck(shell()==='APP','outra página do site NÃO substitui o shell');

  sw.rede(null); const off=await sw.navegar('/');
  ck(off&&off.corpo==='APP','sem rede, a navegação abre o app guardado');

  for(const pagina of ['prancha','croqui','galeria-local','relatorio-local','probit']){
    const caminho='/'+pagina+'.html';
    sw.rede(resposta(pagina)); await sw.navegar(caminho+'?estudo=1');
    for(const opcoes of [{redirected:true},{status:404},{type:'cors'}]){
      sw.rede(resposta('resposta inválida',opcoes)); await sw.navegar(caminho);
      sw.rede(null);
      assert.equal((await sw.navegar(caminho+'?estudo=2')).corpo,pagina,caminho);
    }
    sw.rede(resposta(pagina+' atualizada')); await sw.navegar(caminho);
    sw.rede(null); assert.equal((await sw.navegar(caminho)).corpo,pagina+' atualizada');
  }
  ck(shell()==='APP','documentos independentes preservam sua cópia válida e o shell');

  const atualizar=carregarSW(async pedidos=>{
    assert.ok(pedidos.some(p=>p.url==='https://agracta.test/croqui.html'));
    assert.ok(pedidos.every(p=>p.redirect==='error'),'pré-cache recusa redirecionamentos');
    throw new TypeError('redirecionamento durante o download');
  });
  await assert.rejects(atualizar.instalar(),/redirecionamento durante o download/);
  await carregarSW().instalar();

  /* Sinal fraco: a rede não responde nem falha. Com shell guardado, ele abre
     no prazo, em vez de a tela ficar branca. */
  const lento=carregarSW();
  lento.rede(resposta('APP')); await lento.navegar('/');
  lento.ctx.PRAZO_REDE_MS=30;
  lento.rede('pendurada');
  const t0=Date.now(), r=await lento.navegar('/');
  ck(r&&r.corpo==='APP'&&Date.now()-t0<2000,'rede pendurada: o shell guardado abre no prazo');

  if(f){ console.log('\n'+f+' falha(s).'); process.exitCode=1; }
  else console.log('Shell offline: só o app entra; 404, portal cativo e outras páginas ficam de fora.');
})().catch(e=>{ console.error(e); process.exitCode=1; });
