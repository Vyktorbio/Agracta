/* Conferências que existiam sem teste que as defendesse (revisão de 26/12, 6.18):
 * estragar cada uma de propósito deixava todos os testes verdes.
 * Rodar: node tests/test_estragos.js
 */
'use strict';
process.env.TZ='America/Sao_Paulo';
const crypto=require('crypto');
let n=0,falhas=0;const ok=(c,m)=>{n++;if(c)console.log('  ok    '+m);else{falhas++;console.log('  FALHA '+m);}};
const clone=x=>JSON.parse(JSON.stringify(x));

(async()=>{
  console.log('\n[assinatura] o que ela cobre');
  const A=require('../vendor/assinatura-core.js');
  const av={id:'a1',data:'2026-12-10',variaveis:['S'],notas:{T1R1:{S:'10'}},bruto:{T1R1:{S:{sub:['9','11']}}}},as=A.assinar('avaliacao',A.conteudoAvaliacao(av),{nome:'X'});
  const av2=clone(av);av2.bruto.T1R1.S.sub=['5','15'];
  ok(A.conferir(as,A.conteudoAvaliacao(av)).ok&&!A.conferir(as,A.conteudoAvaliacao(av2)).ok,'sub-amostra trocada com a mesma média derruba a assinatura da avaliação');
  const st={id:'s',codigo:'E',tratamentos:[],avaliacoes:[av],desvios:[{id:'d1',descricao:'chuva'}]},fs=A.assinar('estudo.finalizacao',A.conteudoFinalizacao(st),{nome:'X'});
  const st2=clone(st);st2.desvios=[];
  ok(A.conferir(fs,A.conteudoFinalizacao(st)).ok&&!A.conferir(fs,A.conteudoFinalizacao(st2)).ok,'desvio tirado depois derruba a assinatura da finalização');

  console.log('\n[nuvem] banco que muda no meio da leitura');
  {const {initial,database,client,seed,root}=require('./test_sync_envio_pendente.js');
   const cheio=initial();cheio.notas_campo=[{id:'N0',titulo:'antes',_ts:10}];
   const env=database();let vezes=0;const docDe=env.db.doc.bind(env.db);
   env.db.doc=c=>{const d=docDe(c);if(c!==root)return d;const g=d.get.bind(d);
     return Object.assign(Object.create(d),{get:async(...x)=>{vezes++;if(vezes===2){{const k=Object.keys(env.docs).find(x=>x.startsWith(root+'/notas_campo/'));env.docs[k]=JSON.parse(JSON.stringify(env.docs[k]).replace('antes','depois'));};env.docs[root].rev++;env.docs[root].writeId='colega-no-meio';}return g(...x);}});};
   const c=client(env.db,initial());seed(env,c.c,cheio);vezes=0;
   await c.c.cloudPull();
   const nf=(c.c.__testFB.remoteFlat||{}).notas_campo||{};
   ok(vezes>=4&&JSON.stringify(nf||'').indexOf('depois')>0,'lê de novo e fica com a versão nova ('+vezes+' leituras da raiz)');}

  const w=require('./_app_jsdom.cjs')();
  if(w){
    console.log('\n[estoque] lote encerrado');
    w.eval("ITENS={i1:{id:'i1',nome:'P',lotes:[{id:'l1',codigo:'L',unidade:'mL',situacao:'encerrado',eventos:[{tipo:'recebimento',quantidade:10,impacto:10}]}]}};");
    const r=w.itemLoteEvento('i1','l1',{tipo:'consumo',quantidade:1,unidade:'mL'});
    ok(r&&/encerrado/.test(r.erro||'')&&w.eval('ITENS.i1.lotes[0].eventos.length')===1,'baixa em lote encerrado é recusada');
    console.log('\n[backup] importar traz os locais');
    w.eval("LOCAIS={antigo:{nome:'Antigo'}};QLOCAL={};_papelPermite=function(){return true;};_papelPermiteMudanca=function(){return true;};safetyBackup=function(a,b,c){if(c)c(true);return true;};requireDeletePassword=function(a,b){b('teste');};");
    w._formulario=(o,cb)=>cb({m:'teste',s:'x'});w.confirm=()=>true;
    const bk={_iracema:true,v:6,data:{Q9:{cultura:'soja',estudos:[]}},qgeo:{},locais:{novo:{nome:'Local do backup'}},qlocal:{Q9:'novo'},qnome:{Q9:'Q9'}};
    w.FileReader=function(){this.readAsText=()=>{this.onload({target:{result:JSON.stringify(bk)}});};};
    await w.importData({target:{value:'x',files:[{name:'b.json',size:10}]}});await new Promise(r=>setTimeout(r,30));
    ok(w.eval("!!(LOCAIS.novo&&LOCAIS.novo.nome==='Local do backup'&&data.Q9&&QLOCAL.Q9==='novo')"),'os locais do arquivo entram com as quadras');
    bk.data={Q8:{cultura:'milho',estudos:[]}};bk.locais={ruim:{nome:'Ruim'}};w.eval("var _saveLocaisDe=saveLocais;saveLocais=function(){if(LOCAIS.ruim)throw new Error('falha no meio');return _saveLocaisDe();};");
    await w.importData({target:{value:'x',files:[{name:'c.json',size:10}]}});await new Promise(r=>setTimeout(r,30));
    ok(w.eval("!!(data.Q9&&!data.Q8&&LOCAIS.novo&&!LOCAIS.ruim)"),'falha no meio da importação: volta ao que estava');
  }else console.log('  (estoque e backup: jsdom não está instalado)');

  console.log('\n[agente] login');
  const {criarOAuth}=require('../mcp/oauth.cjs'),{criarFirebase}=require('../mcp/firebase.cjs');
  let t=Date.UTC(2026,11,27);const agora=()=>t,V='https://claude.ai/volta';
  const fb0={conferirToken:async()=>({email:'v@x.com',uid:'u'}),cadastro:async()=>null,podeUsar:async()=>true};
  const o=criarOAuth({segredo:'segredo-de-teste-com-mais-de-32-caracteres!!',fb:fb0,agora,contas:()=>'v@x.com',escrita:()=>'v@x.com'});
  const cid=o.registrar({client_name:'C',redirect_uris:[V]}).json.client_id,ver='abc'.repeat(15),cc=crypto.createHash('sha256').update(ver).digest('base64url');
  const q={response_type:'code',client_id:cid,redirect_uri:V,code_challenge:cc,code_challenge_method:'S256'};
  ok(!!o.iniciar(Object.assign({},q,{redirect_uri:'https://outro.exemplo/volta'})).erro,'/autorizar recusa endereço de volta não registrado');
  const novo=async()=>new URL((await o.concluir({pedido:o.iniciar(q).pedido,idToken:'x',refreshToken:'rt'})).redirecionar).searchParams.get('code');
  const troca=(code,u)=>o.token({grant_type:'authorization_code',client_id:cid,code,redirect_uri:u,code_verifier:ver});
  ok(troca(await novo(),'https://outro.exemplo/volta').status===400,'/token recusa endereço de volta diferente');
  const tk=troca(await novo(),V);ok(tk.status===200,'com o endereço certo, conecta');
  const ren=()=>o.token({grant_type:'refresh_token',client_id:cid,refresh_token:tk.json.refresh_token}).status;
  ok(ren()===200,'a permissão renova dentro do prazo');t+=400*864e5;ok(ren()!==200,'permissão vencida não renova');t=Date.UTC(2026,11,27);
  const {privateKey,publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048}),jwk=Object.assign(publicKey.export({format:'jwk'}),{kid:'k1',alg:'RS256'});
  const idt=x=>{const s=Math.floor(t/1000),b=y=>Buffer.from(JSON.stringify(y)).toString('base64url'),c=b({alg:'RS256',kid:'k1'})+'.'+b(Object.assign({iss:'https://securetoken.google.com/p',aud:'p',iat:s,auth_time:s,exp:s+3600,sub:'u',email:'v@x.com'},x));
    return c+'.'+crypto.sign('RSA-SHA256',Buffer.from(c),privateKey).toString('base64url');};
  const F=criarFirebase({projectId:'p',apiKey:'k',agora,chavesPublicas:[jwk],fetch:async()=>({ok:true,status:200,json:async()=>({id_token:'i',user_id:'OUTRO',expires_in:'3600'})})});
  const recusa=async(f,re)=>{try{await f();return false;}catch(e){return re.test(e.message);}};
  ok((await F.conferirToken(idt({}))).uid==='u','login certo passa');
  ok(await recusa(()=>F.conferirToken(idt({aud:'outro'})),/outro projeto/),'login de outro projeto é recusado');
  ok(await recusa(()=>F.conferirToken(idt({exp:Math.floor(t/1000)-10})),/vencido/),'login vencido é recusado');
  ok(await recusa(()=>F.podeUsar({email:'v@x.com',uid:'u',rt:'rt'}),/outra conta/)||(await F.podeUsar({email:'v@x.com',uid:'u',rt:'rt'}).catch(()=>false))===false,'token renovado de outra conta não serve');

  console.log('\n[agente] gravação');
  const {criarBancada}=require('./mcp-bancada.cjs'),S='Severidade (%)',D='2026-12-17',b=await criarBancada();
  const gravou=r=>!!(r.final&&r.final.dados&&r.final.dados.gravado);
  await b.gravar('criar_estudo',{quadra:'V2 Ensaios',codigo:'E1',cultura:'Soja',dataInicio:'2026-12-10',numAplicacoes:1,repeticoes:4,doseUnidade:'mL/ha',tamanhoParcela:{comprimento:5,largura:3},
    tratamentos:[{produto:'Testemunha',papel:'testemunha'},{produto:'P2',dose:'100'}],avaliacoes:{inicio:D,intervaloDias:7,numero:1},variaveis:[{nome:S}]});
  b.mudarEstudo('E1',s=>{s.janela={ventoMax:10,tempMax:30,urMin:55,bbchMin:60,bbchMax:65};});
  let r=await b.gravar('registrar_aplicacao',{estudo:'E1',data:'2026-12-10',hora:'08:30',motivo:'registro tardio',vento:22,temperatura:36,umidade:30,bbch:'71'});
  const ap=b.estudo('E1').aplicacoes[0];
  ok(/fora/.test(r.previa.texto)&&/vento/i.test(r.previa.texto)&&gravou(r)&&ap.janela&&ap.janela.dentro===false&&ap.janela.desvios.length===4,'aplicação fora da janela: a prévia diz e a conferência fica gravada ('+((ap.janela||{}).desvios||[]).length+' desvios)');
  ok(b.estudo('E1').audit.some(e=>/Fora da janela do protocolo/.test(e.details||'')),'e entra na trilha');
  const nota={estudo:'E1',avaliacao:D,notas:[{parcela:'T1R1',variavel:S,valor:40}]};
  let pv=await b.chamar('lancar_notas',nota);
  b.mudarEstudo('E1',s=>{const x=s.avaliacoes.find(a=>a.data===D);x.notas=x.notas||{};x.notas.T1R2={[S]:'33'};x._ts=Date.now()+1000;});
  r=await b.chamar('lancar_notas',Object.assign({},nota,{confirmar:true,conferencia:pv.dados.conferencia}));
  ok(!gravou({final:r})&&!r.dados.gravado&&/mudou desde/.test(r.texto),'mudança no app entre a prévia e o OK: pede prévia de novo');
  b.mudarEstudo('E1',s=>{s.parcelasPerdidas=[{key:'T1R1',tratId:'T1',rep:1,data:'2026-12-12',motivo:'x'}];s._ts=Date.now()+2000;});
  r=await b.chamar('lancar_notas',nota);ok(r.erro&&/perdida/.test(r.texto),'nota em parcela perdida é recusada');
  b.mudarEstudo('E1',s=>{s.finalizacao={em:new Date().toISOString(),por:'x',rubrica:'x'};s.status='finalizado';s._ts=Date.now()+3000;});
  r=await b.chamar('lancar_notas',Object.assign({},nota,{notas:[{parcela:'T2R1',variavel:S,valor:5}]}));ok(r.erro&&/finaliz/i.test(r.texto),'estudo finalizado é recusado');
  await b.fechar();
  console.log('\nEstragos: '+n+' verificações, '+falhas+' falhas.');process.exit(falhas?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
