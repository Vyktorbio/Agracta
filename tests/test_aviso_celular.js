/* O AVISO NO CELULAR DO QUE VENCE NO DIA.
 *
 * Pedido de uso: "notificação no celular das avaliações e aplicações que vencem
 * no dia, para ninguém esquecer".
 *
 * O QUE ESTE TESTE PROTEGE
 *
 *  1. O TEXTO DIZ O QUE IMPORTA: quantas avaliações, aplicações e visitas de
 *     BBCH, o atrasado junto com o de hoje, as quadras, e nenhum nome de estudo
 *     (a tela bloqueada é vista por qualquer um). Lista velha diz de quando é.
 *  2. UM AVISO POR DIA, a partir das 6 h no fuso de operação, só ligado, e nada
 *     depois de 7 dias sem abrir o app.
 *  3. O WORKER DECIDE IGUAL AO MOTOR. O sw.js tem a decisão escrita de novo
 *     (ele não carrega o motor); aqui as duas são comparadas hora a hora.
 *  4. O WORKER AVISA SOZINHO na sincronização periódica, grava o dia, não repete,
 *     respeita permissão negada, e tocar no aviso abre o Hoje (traz o app para a
 *     frente ou abre com ?hoje=1).
 *  5. A FAXINA DE VERSÕES NÃO APAGA A CAIXA DO AVISO.
 *  6. A PÁGINA: o botão no Hoje pede a permissão, liga, combina a sincronização
 *     periódica, monta a caixa com os pendentes do painel Hoje e avisa uma vez;
 *     desligar desliga também o worker. Sem suporte ou bloqueado, explica.
 *
 * Rodar: node tests/test_aviso_celular.js
 */
'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const C=require('../vendor/aviso-dia-core.js');

let falhas=0, total=0;
async function caso(nome, fn){
  total++;
  try{ await fn(); console.log('  ok   '+nome); }
  catch(e){ falhas++; console.log('  FALHA '+nome+'\n        '+(e&&e.stack||e)); }
}
/* 2026-12-21 10:00 em São Paulo (UTC-3) = 13:00 UTC. */
const espera=ms=>new Promise(r=>setTimeout(r,ms));
const em=(iso,hora)=>new Date(Date.parse(iso+'T00:00:00Z')+(hora+3)*3600e3);

(async function(){
console.log('motor (vendor/aviso-dia-core.js)');

await caso('conta avaliação, aplicação e BBCH, com o atrasado junto', ()=>{
  const t=C.textoParaDia([
    {iso:'2026-12-21',tipo:'av',quadra:'G1'},
    {iso:'2026-12-21',tipo:'av',quadra:'G3'},
    {iso:'2026-12-20',tipo:'apl',quadra:'G1'},
    {iso:'2026-12-21',tipo:'bbch',quadra:'H2'},
    {iso:'2026-12-22',tipo:'av',quadra:'Z9'}          /* amanhã: fora */
  ],'2026-12-21','2026-12-21');
  assert.equal(t.titulo,'Para hoje: 2 avaliações, 1 aplicação e 1 visita de BBCH');
  assert.equal(t.total,4); assert.equal(t.atrasados,1);
  assert.match(t.corpo,/^1 já atrasada\. Quadras G1, G3, H2\. Toque para abrir o Hoje\.$/);
  assert.doesNotMatch(t.corpo,/Z9/);
});
await caso('só atrasado: o título diz atrasado', ()=>{
  const t=C.textoParaDia([{iso:'2026-12-18',tipo:'apl',quadra:'B'},{iso:'2026-12-19',tipo:'apl',quadra:'B'}],'2026-12-21','2026-12-21');
  assert.equal(t.titulo,'Atrasado: 2 aplicações');
  assert.match(t.corpo,/^Quadra B\./);
});
await caso('nada até o dia: sem aviso', ()=>{
  assert.equal(C.textoParaDia([{iso:'2026-12-25',tipo:'av',quadra:'A'}],'2026-12-21','2026-12-21'),null);
  assert.equal(C.textoParaDia([],'2026-12-21'),null);
  assert.equal(C.textoParaDia([{iso:'21/12/2026',tipo:'av'},{iso:'2026-12-21',tipo:'xx'}],'2026-12-21'),null,'data ou tipo inválido não conta');
});
await caso('muitas quadras: quatro e "mais N"', ()=>{
  const it=['A','B','C','D','E','F'].map(q=>({iso:'2026-12-21',tipo:'av',quadra:q}));
  assert.match(C.textoParaDia(it,'2026-12-21').corpo,/Quadras A, B, C, D e mais 2\./);
});
await caso('o texto não leva nome nem código de estudo', ()=>{
  const it=[{iso:'2026-12-21',tipo:'av',quadra:'G1',estudo:'24 SC 193',codigo:'CLIENTE-X'}];
  const est=C.montarEstado(it,'2026-12-21',true,null);
  assert.doesNotMatch(JSON.stringify(est),/24 SC 193|CLIENTE-X/);
});
await caso('estado: texto pronto de hoje e dos próximos 6 dias; dia futuro avisa a data da lista', ()=>{
  const est=C.montarEstado([{iso:'2026-12-23',tipo:'av',quadra:'G1'}],'2026-12-21',true,null);
  assert.deepEqual(Object.keys(est.dias),['2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27']);
  assert.equal(est.dias['2026-12-23'].titulo,'Para hoje: 1 avaliação');
  assert.match(est.dias['2026-12-23'].corpo,/Lista de 21\/12; abra o Agracta para conferir\./);
  assert.equal(est.dias['2026-12-24'].titulo,'Atrasado: 1 avaliação');
  assert.equal(est.fuso,'America/Sao_Paulo'); assert.equal(est.geradoEm,'2026-12-21');
});
await caso('decisão: ligado, a partir das 6 h, uma vez por dia, até 7 dias da lista', ()=>{
  const est=C.montarEstado([{iso:'2026-12-21',tipo:'av',quadra:'G1'}],'2026-12-21',true,null);
  assert.equal(C.deveAvisar(est,em('2026-12-21',5)),null,'5 h: cedo');
  const a=C.deveAvisar(est,em('2026-12-21',6));
  assert.equal(a.iso,'2026-12-21'); assert.equal(a.tag,'agracta-hoje-2026-12-21'); assert.equal(a.titulo,'Para hoje: 1 avaliação');
  assert.equal(C.deveAvisar(Object.assign({},est,{ultimoAviso:'2026-12-21'}),em('2026-12-21',15)),null,'já avisou hoje');
  assert.ok(C.deveAvisar(Object.assign({},est,{ultimoAviso:'2026-12-20'}),em('2026-12-21',15)),'avisou ontem: hoje avisa');
  assert.equal(C.deveAvisar(Object.assign({},est,{ligado:false}),em('2026-12-21',9)),null,'desligado');
  assert.ok(C.deveAvisar(est,em('2026-12-27',9)),'6 dias depois ainda avisa');
  assert.equal(C.deveAvisar(est,em('2026-12-28',9)),null,'7 dias sem abrir: para');
  assert.equal(C.deveAvisar(null,new Date()),null);
});
await caso('a hora é a de São Paulo, não a do aparelho', ()=>{
  /* 02:30 UTC do dia 22 = 23:30 do dia 21 em São Paulo */
  const p=C.partes(new Date(Date.UTC(2026,11,22,2,30)));
  assert.deepEqual(p,{iso:'2026-12-21',hora:23});
});
await caso('último aviso: vale o mais novo dos dois lados', ()=>{
  assert.equal(C.ultimoDe('2026-12-20','2026-12-21'),'2026-12-21');
  assert.equal(C.ultimoDe(null,'2026-12-21'),'2026-12-21');
  assert.equal(C.ultimoDe('lixo',null),null);
});

console.log('worker (sw.js)');

function caixasFalsas(){
  const caixas=new Map();
  const chave=r=>String(r&&r.url?r.url:r);
  return {caixas,
    keys:()=>Promise.resolve([...caixas.keys()]),
    delete:k=>Promise.resolve(caixas.delete(k)),
    open:n=>{ if(!caixas.has(n)) caixas.set(n,new Map()); const m=caixas.get(n);
      return Promise.resolve({match:r=>Promise.resolve(m.get(chave(r))), put:(r,v)=>{ m.set(chave(r),v); return Promise.resolve(); }, addAll:()=>Promise.resolve()}); },
    match:()=>Promise.resolve(undefined)};
}
function carregarSw(opc){
  opc=opc||{};
  const ouvintes={}, mostrados=[], abertos=[], focados=[], mensagens=[];
  const caches=opc.caches||caixasFalsas();
  const clientes=(opc.clientes||[]).map(u=>({url:u, postMessage:m=>mensagens.push([u,m]), focus:()=>{ focados.push(u); return Promise.resolve(); }}));
  const ctx={URL, Promise, console, Intl, Response, Date:opc.Date||Date, caches,
    Notification:opc.permissao?{permission:opc.permissao}:undefined,
    fetch:()=>Promise.reject(new Error('sem rede')),
    self:{addEventListener:(k,f)=>{ ouvintes[k]=f; }, skipWaiting:()=>Promise.resolve(),
      registration:{scope:'https://agracta.com.br/', showNotification:(t,o)=>{ mostrados.push([t,o]); return Promise.resolve(); }},
      clients:{claim:()=>Promise.resolve(), matchAll:()=>Promise.resolve(clientes), openWindow:u=>{ abertos.push(u); return Promise.resolve(); }}}};
  ctx.globalThis=ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('sw.js','utf8'),ctx);
  return {ctx, ouvintes, mostrados, abertos, focados, mensagens, caches};
}
/* A chave é o endereço inteiro, na raiz do app: a página e o worker gravam e
   leem o mesmo. */
const CHAVE_URL='https://agracta.com.br/__aviso-dia.json';
async function guardar(caches,est){
  const c=await caches.open(C.CAIXA);
  await c.put(CHAVE_URL, new Response(JSON.stringify(est)));
}
async function ler(caches){
  const c=await caches.open(C.CAIXA); const r=await c.match(CHAVE_URL); return r?r.clone().json():null;
}

await caso('a decisão do worker é a do motor, hora a hora, por duas semanas', ()=>{
  const sw=carregarSw();
  const base=C.montarEstado([
    {iso:'2026-12-20',tipo:'apl',quadra:'A'},{iso:'2026-12-22',tipo:'av',quadra:'B'},{iso:'2026-12-26',tipo:'bbch',quadra:'C'}
  ],'2026-12-21',true,null);
  const variantes=[base, Object.assign({},base,{ultimoAviso:'2026-12-22'}), Object.assign({},base,{ligado:false}), Object.assign({},base,{fuso:'America/Manaus'})];
  let n=0;
  variantes.forEach(est=>{
    for(let h=0; h<14*24; h++){
      const agora=new Date(Date.UTC(2026,11,20,0)+h*3600e3);
      const m=C.deveAvisar(est,agora), s=sw.ctx.avisoEscolher(JSON.parse(JSON.stringify(est)),agora);
      assert.deepEqual(s?JSON.parse(JSON.stringify(s)):null, m, 'divergiu em '+agora.toISOString());
      n++;
    }
  });
  assert.ok(n>1000);
});
await caso('o worker guarda os mesmos números do motor', ()=>{
  const src=fs.readFileSync('sw.js','utf8');
  assert.match(src,new RegExp("AVISO_CAIXA = '"+C.CAIXA+"'"));
  assert.match(src,new RegExp("AVISO_CHAVE = '"+C.CHAVE.replace(/\./g,'\\.')+"'"));
  assert.match(src,new RegExp('AVISO_HORA = '+C.HORA_MIN+','));
  assert.match(src,new RegExp('AVISO_DIAS = '+C.DIAS+';'));
  assert.match(src,new RegExp("e\\.tag === '"+C.ETIQUETA_SYNC+"'"));
});
await caso('sincronização periódica: avisa uma vez, grava o dia', async ()=>{
  const sw=carregarSw({permissao:'granted'});
  await guardar(sw.caches, C.montarEstado([{iso:'2026-12-21',tipo:'av',quadra:'G1'}],'2026-12-21',true,null));
  const r1=await sw.ctx.avisoDoDia(em('2026-12-21',7));
  assert.equal(r1.iso,'2026-12-21');
  assert.equal(sw.mostrados.length,1);
  assert.equal(sw.mostrados[0][0],'Para hoje: 1 avaliação');
  assert.equal(sw.mostrados[0][1].tag,'agracta-hoje-2026-12-21');
  assert.equal(sw.mostrados[0][1].data.url,'./?hoje=1');
  assert.equal((await ler(sw.caches)).ultimoAviso,'2026-12-21');
  await sw.ctx.avisoDoDia(em('2026-12-21',12));
  assert.equal(sw.mostrados.length,1,'não repete no mesmo dia');
  /* o evento de verdade, pela etiqueta */
  let espera=null;
  sw.ouvintes.periodicsync({tag:'outra', waitUntil:p=>{ espera=p; }});
  assert.equal(espera,null,'etiqueta de outro não faz nada');
  sw.ouvintes.periodicsync({tag:C.ETIQUETA_SYNC, waitUntil:p=>{ espera=p; }});
  assert.ok(espera && typeof espera.then==='function');
  await espera;
});
await caso('permissão negada ou desligado: o worker não avisa', async ()=>{
  const negado=carregarSw({permissao:'denied'});
  await guardar(negado.caches, C.montarEstado([{iso:'2026-12-21',tipo:'av',quadra:'G1'}],'2026-12-21',true,null));
  assert.equal(await negado.ctx.avisoDoDia(em('2026-12-21',9)),null);
  assert.equal(negado.mostrados.length,0);
  const off=carregarSw({permissao:'granted'});
  await guardar(off.caches, C.montarEstado([{iso:'2026-12-21',tipo:'av',quadra:'G1'}],'2026-12-21',false,null));
  assert.equal(await off.ctx.avisoDoDia(em('2026-12-21',9)),null);
  const vazio=carregarSw({permissao:'granted'});
  assert.equal(await vazio.ctx.avisoDoDia(em('2026-12-21',9)),null,'sem caixa: nada, sem erro');
});
await caso('tocar no aviso: app aberto vem para a frente e abre o Hoje', async ()=>{
  const sw=carregarSw({clientes:['https://agracta.com.br/estatistica/index.html','https://agracta.com.br/index.html']});
  let fechado=false, espera=null;
  sw.ouvintes.notificationclick({notification:{tag:'agracta-hoje-2026-12-21', close:()=>{ fechado=true; }}, waitUntil:p=>{ espera=p; }});
  await espera;
  assert.ok(fechado);
  assert.deepEqual(sw.focados,['https://agracta.com.br/index.html']);
  assert.equal(sw.mensagens[0][1].type,'AGR_ABRIR_HOJE');
  assert.equal(sw.abertos.length,0);
});
await caso('tocar no aviso: app fechado abre com ?hoje=1; aviso de outro é ignorado', async ()=>{
  const sw=carregarSw({clientes:[]});
  let espera=null;
  sw.ouvintes.notificationclick({notification:{tag:'agracta-hoje-2026-12-21', close:()=>{}}, waitUntil:p=>{ espera=p; }});
  await espera;
  assert.deepEqual(sw.abertos,['https://agracta.com.br/?hoje=1']);
  espera=null;
  sw.ouvintes.notificationclick({notification:{tag:'outra-coisa', close:()=>{}}, waitUntil:p=>{ espera=p; }});
  assert.equal(espera,null);
});
await caso('a faxina de versões velhas não apaga a caixa do aviso', async ()=>{
  const sw=carregarSw();
  await sw.caches.open('agracta-app-v1'); await sw.caches.open(C.CAIXA);
  let espera=null;
  sw.ouvintes.activate({waitUntil:p=>{ espera=p; }});
  await espera;
  const ks=await sw.caches.keys();
  assert.ok(ks.includes(C.CAIXA),'caixa do aviso ficou');
  assert.ok(!ks.includes('agracta-app-v1'),'versão velha saiu');
});

console.log('página (modulos/aviso-celular.js)');

let JSDOM=null;
try{ JSDOM=require('jsdom').JSDOM; }catch(e){}
if(!JSDOM){ console.log('PULADO: jsdom ausente (npm install)'); }
else{
  /* Monta a página com o motor, o módulo e um painel Hoje de mentira. */
  function pagina(opc){
    opc=opc||{};
    const dom=new JSDOM('<!doctype html><html><body><div id="todayOvl"></div></body></html>',
      {url:'https://agracta.com.br/'+(opc.busca||''), runScripts:'outside-only'});
    const w=dom.window;
    const caches=opc.caches||caixasFalsas();
    const mostrados=[], periodico={registrado:[], removido:[]}, ouvintesSw={}, toasts=[];
    let permissao=opc.permissao||'default';
    w.caches=caches; w.Response=Response;
    if(!opc.semNotificacao){
      w.Notification=function(){};
      Object.defineProperty(w.Notification,'permission',{get:()=>permissao});
      w.Notification.requestPermission=()=>{ permissao=opc.resposta||'granted'; return Promise.resolve(permissao); };
    }
    const reg={scope:'https://agracta.com.br/', showNotification:(t,o)=>{ mostrados.push([t,o]); return Promise.resolve(); },
      periodicSync:opc.semPeriodico?undefined:{register:(t,o)=>{ periodico.registrado.push([t,o]); return Promise.resolve(); }, unregister:t=>{ periodico.removido.push(t); return Promise.resolve(); }}};
    if(!opc.semNotificacao) Object.defineProperty(w.navigator,'serviceWorker',{value:{getRegistration:()=>Promise.resolve(reg),
      addEventListener:(k,f)=>{ ouvintesSw[k]=f; }}});
    const fixo=opc.agora||em('2026-12-21',8).getTime();
    w.eval('(function(){var D=Date;var F='+fixo+';function X(){ if(!arguments.length) return new D(F); return new (Function.prototype.bind.apply(D,[null].concat([].slice.call(arguments))))(); } X.now=function(){return F;}; X.UTC=D.UTC; X.parse=D.parse; X.prototype=D.prototype; window.Date=X;})()');
    w.AGRACTA_TIME_ZONE='America/Sao_Paulo';
    w.todayISO=()=>C.partes(new w.Date()).iso;
    w.fDIso=d=>String(d).slice(0,10);
    w.quadraNome=q=>({q1:'G1',q2:'H3'})[q]||q;
    w.esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
    w.eventos=opc.eventos||[];
    w.collectTodayEvents=lim=>w.eventos.filter(e=>e.diff<=lim);
    w._acompVisitasAte=ate=>(opc.bbch||[]).filter(v=>v.diff<=ate);
    w._stxToast=t=>toasts.push(t);
    w.aberturasHoje=0; w.openToday=()=>{ w.aberturasHoje++; };
    w.renderToday=()=>{};
    w.eval(fs.readFileSync('vendor/aviso-dia-core.js','utf8'));
    w.eval(fs.readFileSync('modulos/aviso-celular.js','utf8'));
    return {w, caches, mostrados, periodico, ouvintesSw, toasts, setPermissao:p=>{ permissao=p; }};
  }
  const ev=(qid,data,tipo,diff,extra)=>Object.assign({qid, diff, ev:{date:data, type:tipo}, study:{codigo:'24 SC 193', nome:'Estudo secreto'}},extra||{});


  await caso('nunca ligado: não cria caixa nem avisa', async ()=>{
    const p=pagina({permissao:'granted', eventos:[ev('q1','2026-12-21','eval',0)]});
    await p.w.avisoCelularAtualizar();
    assert.equal(p.mostrados.length,0);
    assert.equal(p.caches.caixas.size,0);
  });
  await caso('ligar: pede permissão, combina o acordar diário, monta a caixa e avisa uma vez', async ()=>{
    const p=pagina({eventos:[ev('q1','2026-12-21','eval',0), ev('q2','2026-12-20','apl',-1), ev('q1','2026-12-23','eval',2)], bbch:[{qid:'q2',diff:0}]});
    assert.equal(p.w.avisoCelularLigado(),false);
    assert.match(p.w.avisoCelularBotaoHtml(),/Avisar no celular o que vence no dia[\s\S]*desligado/);
    assert.equal(await p.w.avisoCelularAlternar(),true);
    assert.equal(p.w.avisoCelularLigado(),true);
    assert.deepEqual(JSON.parse(JSON.stringify(p.periodico.registrado)),[[C.ETIQUETA_SYNC,{minInterval:12*3600e3}]]);
    assert.equal(p.mostrados.length,1);
    assert.equal(p.mostrados[0][0],'Para hoje: 1 avaliação, 1 aplicação e 1 visita de BBCH');
    assert.match(p.mostrados[0][1].body,/1 já atrasada\. Quadras G1, H3\./);
    assert.doesNotMatch(JSON.stringify(p.mostrados),/24 SC 193|secreto/);
    const est=await ler(p.caches);
    assert.equal(est.ligado,true); assert.equal(est.ultimoAviso,'2026-12-21');
    assert.ok(est.dias['2026-12-23'],'o texto de depois de amanhã já está pronto para o worker');
    assert.match(p.toasts.pop(),/mesmo com o app fechado/);
    assert.match(p.w.avisoCelularBotaoHtml(),/Desligar aviso no celular[\s\S]*mesmo com o app fechado/);
    await p.w.avisoCelularAtualizar();
    assert.equal(p.mostrados.length,1,'segunda passada no mesmo dia não repete');
  });
  await caso('o selo do Hoje chama o aviso, esperando a rajada passar', async ()=>{
    const p=pagina({permissao:'granted', eventos:[ev('q1','2026-12-21','eval',0)]});
    p.w.localStorage.setItem('agracta-aviso-celular','1');
    for(let i=0;i<5;i++) p.w.avisoCelularAgendar();
    await espera(2700); await espera(50);
    assert.equal(p.mostrados.length,1);
  });
  await caso('antes das 6 h: monta a caixa mas não avisa (o worker avisa depois)', async ()=>{
    const p=pagina({permissao:'granted', agora:em('2026-12-21',5).getTime(), eventos:[ev('q1','2026-12-21','eval',0)]});
    p.w.localStorage.setItem('agracta-aviso-celular','1');
    await p.w.avisoCelularAtualizar();
    assert.equal(p.mostrados.length,0);
    const est=await ler(p.caches);
    assert.equal(est.ligado,true); assert.equal(est.ultimoAviso,null);
    /* o worker, às 7 h, lê a mesma caixa e avisa */
    const sw=carregarSw({permissao:'granted', caches:p.caches});
    await sw.ctx.avisoDoDia(em('2026-12-21',7));
    assert.equal(sw.mostrados.length,1);
  });
  await caso('o worker já avisou hoje: a página não repete', async ()=>{
    const caches=caixasFalsas();
    await guardar(caches, C.montarEstado([{iso:'2026-12-21',tipo:'av',quadra:'G1'}],'2026-12-21',true,'2026-12-21'));
    const p=pagina({permissao:'granted', caches, eventos:[ev('q1','2026-12-21','eval',0)]});
    p.w.localStorage.setItem('agracta-aviso-celular','1');
    await p.w.avisoCelularAtualizar();
    assert.equal(p.mostrados.length,0);
  });
  await caso('desligar: grava desligado na caixa e desfaz o acordar diário', async ()=>{
    const p=pagina({permissao:'granted', eventos:[ev('q1','2026-12-21','eval',0)]});
    p.w.localStorage.setItem('agracta-aviso-celular','1');
    assert.equal(await p.w.avisoCelularAlternar(),false);
    await espera(10);
    assert.deepEqual(p.periodico.removido,[C.ETIQUETA_SYNC]);
    assert.equal((await ler(p.caches)).ligado,false);
    const sw=carregarSw({permissao:'granted', caches:p.caches});
    assert.equal(await sw.ctx.avisoDoDia(em('2026-12-21',9)),null);
  });
  await caso('sem acordar diário (iPhone, desktop): liga e diz que avisa com o app aberto', async ()=>{
    const p=pagina({semPeriodico:true});
    assert.equal(await p.w.avisoCelularAlternar(),true);
    assert.match(p.toasts.pop(),/aberto ou em segundo plano/);
  });
  await caso('permissão recusada no pedido: continua desligado', async ()=>{
    const p=pagina({resposta:'denied'});
    assert.equal(await p.w.avisoCelularAlternar(),false);
    assert.equal(p.w.avisoCelularLigado(),false);
    assert.match(p.toasts.pop(),/Sem a permissão/);
  });
  await caso('bloqueado antes ou sem suporte: explica, não pede', async ()=>{
    const b=pagina({permissao:'denied'});
    assert.equal(await b.w.avisoCelularAlternar(),false);
    assert.match(b.toasts.pop(),/bloqueadas neste aparelho/);
    assert.match(b.w.avisoCelularBotaoHtml(),/bloqueado nas configurações/);
    const s=pagina({semNotificacao:true});
    s.w.document.documentElement.classList.add('ios');
    assert.equal(await s.w.avisoCelularAlternar(),false);
    assert.match(s.toasts.pop(),/tela de início/);
  });
  await caso('permissão tirada depois de ligar: conta como desligado, o worker não avisa', async ()=>{
    const p=pagina({permissao:'granted', eventos:[ev('q1','2026-12-21','eval',0)]});
    p.w.localStorage.setItem('agracta-aviso-celular','1');
    p.setPermissao('denied');
    await p.w.avisoCelularAtualizar();
    assert.equal(p.mostrados.length,0);
    assert.equal((await ler(p.caches)).ligado,false);
  });
  await caso('aberto pelo aviso (?hoje=1): abre o Hoje e limpa o endereço', async ()=>{
    const p=pagina({busca:'?hoje=1'});
    await espera(20);
    assert.equal(p.w.aberturasHoje,1);
    assert.equal(p.w.location.search,'');
  });
  await caso('espera o login antes de abrir o Hoje', async ()=>{
    const p=pagina();
    p.w.document.documentElement.classList.add('pre-auth');
    p.ouvintesSw.message({data:{type:'AGR_ABRIR_HOJE'}});
    await espera(20);
    assert.equal(p.w.aberturasHoje,0);
    p.w.document.documentElement.classList.remove('pre-auth');
    await espera(600);
    assert.equal(p.w.aberturasHoje,1);
    p.ouvintesSw.message({data:{type:'OUTRA'}});
    await espera(20);
    assert.equal(p.w.aberturasHoje,1);
  });
}

console.log('no app de verdade (funções do Hoje com um ensaio de teste)');
if(JSDOM){
  /* As funções reais do painel Hoje, tiradas da fonte como o test_agenda_tela
     faz, com um ensaio de teste no aparelho e nada na nuvem. */
  const src=require('./_fonte_app.cjs')();
  const pega=nome=>{
    const m=new RegExp('^function '+nome+'\\(','m').exec(src);
    assert.ok(m,'não achei a função '+nome);
    const i=m.index, fimLinha=src.indexOf('\n',i), linha=src.slice(i,fimLinha);
    const conta=(t,c)=>t.split(c).length-1;
    if(conta(linha,'{')>0 && conta(linha,'{')===conta(linha,'}')) return linha;
    return src.slice(i,src.indexOf('\n}',i)+2);
  };
  await caso('segunda 5/10, 8 h: avisa a aplicação de hoje e a avaliação atrasada, não a de amanhã', async ()=>{
    const dom=new JSDOM('<!doctype html><html><body><button class="btn-today"><span id="todayBadge"></span></button>'+
      '<div class="today-overlay" id="todayOvl"><div id="todayPnl"></div><div id="agendaPanel"></div></div></body></html>',
      {url:'https://agracta.com.br/', runScripts:'outside-only'});
    const w=dom.window, mostrados=[], caches=caixasFalsas();
    w.caches=caches; w.Response=Response;
    w.Notification=function(){}; w.Notification.permission='granted';
    Object.defineProperty(w.navigator,'serviceWorker',{value:{getRegistration:()=>Promise.resolve({showNotification:(t,o)=>{ mostrados.push([t,o]); return Promise.resolve(); }}), addEventListener:()=>{}}});
    const fixo=em('2026-10-05',8).getTime();
    w.eval('(function(){var D=Date;var F='+fixo+';function X(){ if(!arguments.length) return new D(F); return new (Function.prototype.bind.apply(D,[null].concat([].slice.call(arguments))))(); } X.now=function(){return F;}; X.UTC=D.UTC; X.parse=D.parse; X.prototype=D.prototype; window.Date=X;})()');
    w.AvaliacaoCore=require('../vendor/avaliacao-core.js');
    w.PendenciasCore=require('../vendor/pendencias-core.js');
    w.AgendaCore=require('../vendor/agenda-core.js');
    w.eval('var agModo=null, agMesVisto=null, agDiaSel=null, agVerDispensados=false, agO=false, _climaChipUltimo=null;');
    w.AGRACTA_TIME_ZONE='America/Sao_Paulo';
    w.todayISO=()=>'2026-10-05';
    w.normalizeStudy=x=>x; w.studyCultura=(st,q)=>(q&&q.cultura)||'';
    w.quadraNome=q=>({Q1:'Talhão Norte',Q2:'Talhão Sul'}[q]||q);
    w.ic=()=>''; w._stxToast=()=>{}; w.estudoAvisosEstoque=()=>[];
    ['pD','fD','fDIso','isoToBR','addDays','daysBetween','today0','esc','_avCroquiEscJs','_agFormatador','_agDateParts','_agFormatDateTime',
     'studyEventsV2','estudoFinalizado','estudosAtivos','_agEvKey','_agDisp','_agEstaDispensado','_agTotalDispensados','collectTodayEvents',
     'agCalItens','_agCalRotulo','_agCabecaHtml','openToday','renderToday','_hojeClimaHtml','_hojeGuiaParcela','renderTodayCard',
     '_acompCore','_acompVisitasAte','updateTodayBadge'].forEach(n=>w.eval(pega(n)));
    w.eval(fs.readFileSync('vendor/aviso-dia-core.js','utf8'));
    w.eval(fs.readFileSync('modulos/aviso-celular.js','utf8'));
    const trats=[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'Produto A',dose:'1 L/ha'}];
    w.data={
      Q1:{cultura:'Soja',estudos:[{id:'S1',codigo:'AGR-SOJA-01',nome:'Fungicida na ferrugem',dataInicio:'2026-09-21',numAplicacoes:3,intervaloDias:14,
        numRepeticoes:2,tratamentos:trats,aplicacoes:[{id:'P1',data:'2026-09-21',hora:'07:40'}],
        avaliacoes:[{id:'A0',data:'2026-09-28',tipo:'Severidade',variaveis:['Sev'],notas:{T1R1:{Sev:12},T1R2:{Sev:9},T2R1:{Sev:3},T2R2:{Sev:4}}},
                    {id:'A1',data:'2026-10-02',tipo:'Severidade',variaveis:['Sev'],notas:{T1R1:{Sev:10}}},
                    {id:'A2',data:'2026-10-08',tipo:'Severidade',variaveis:[],notas:{}}]}]},
      Q2:{cultura:'Milho',estudos:[{id:'S2',codigo:'AGR-MILHO-02',nome:'Inseticida na lagarta',dataInicio:'2026-09-15',numAplicacoes:2,intervaloDias:20,
        numRepeticoes:2,tratamentos:trats,aplicacoes:[{id:'P2',data:'2026-09-15',hora:'08:00'},{id:'P3',data:'2026-10-05',hora:'08:10'}],
        avaliacoes:[{id:'B1',data:'2026-10-06',tipo:'Lagartas/planta',variaveis:[],notas:{}}]}]}
    };
    w.localStorage.setItem('agracta-aviso-celular','1');
    w.updateTodayBadge();
    assert.equal(w.document.getElementById('todayBadge').textContent,'2','o selo do Hoje: 2 (a aplicação de hoje e a avaliação atrasada)');
    await espera(2700); await espera(50);
    assert.equal(mostrados.length,1,'um aviso');
    assert.equal(mostrados[0][0],'Para hoje: 1 avaliação e 1 aplicação');
    assert.equal(mostrados[0][1].body,'1 já atrasada. Quadra Talhão Norte. Toque para abrir o Hoje.');
    const c=await caches.open(C.CAIXA), est=await (await c.match('https://agracta.com.br/__aviso-dia.json')).json();
    assert.equal(est.dias['2026-10-06'].titulo,'Para hoje: 2 avaliações e 1 aplicação','amanhã, se nada for feito: a de amanhã e as duas de hoje');
    assert.match(est.dias['2026-10-08'].titulo,/3 avaliações/,'dia 8: a avaliação A2 entra');
    assert.doesNotMatch(JSON.stringify(est)+JSON.stringify(mostrados),/AGR-SOJA|AGR-MILHO|Fungicida|Inseticida/,'nenhum estudo na tela bloqueada');
    /* o painel Hoje mostra o botão, ligado */
    w.openToday();
    const b=w.document.querySelector('#todayPnl .hj-aviso');
    assert.ok(b,'o botão está no painel Hoje');
    assert.match(b.textContent,/Desligar aviso no celular/);
    assert.equal(b.getAttribute('onclick'),'avisoCelularAlternar()');
  });
}

console.log('ligação no app');
await caso('o selo do Hoje agenda o aviso e o painel mostra o botão', ()=>{
  const hb=fs.readFileSync('modulos/hoje-busca.js','utf8');
  const selo=hb.slice(hb.indexOf('function updateTodayBadge'));
  assert.match(selo.slice(0,selo.indexOf('\n}')),/avisoCelularAgendar\(\)/);
  assert.match(hb,/avisoCelularBotaoHtml\(\)/);
  const idx=fs.readFileSync('index.html','utf8');
  const iCore=idx.indexOf('vendor/aviso-dia-core.js'), iMod=idx.indexOf('modulos/aviso-celular.js'), iApp=idx.indexOf('src="app.js');
  assert.ok(iCore>0 && iMod>iCore && (iApp<0 || iMod<iApp),'motor antes do módulo, módulo antes do app.js');
});

console.log('\n'+(total-falhas)+'/'+total+' ok');
if(falhas) process.exit(1);
})();
