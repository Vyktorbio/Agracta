/* LAÇO DE REGRAVAÇÃO ENTRE DOIS APARELHOS (rodada da 4.7.8, 14/12)
 *
 * O histórico da nuvem mostrou 49 gravações em 12 minutos alternando os mesmos
 * resumos, sem ninguém editando: dois aparelhos (abas em versões diferentes do
 * app) normalizavam o mesmo dado de jeitos diferentes, e cada leitura regravava
 * o que o outro tinha acabado de gravar. Aqui a "versão diferente" é simulada
 * por uma mescla que sempre carimba o campo `normalizadoPor` com o nome do
 * aparelho. Confere:
 *  1. o laço para sozinho depois de poucos ecos e o selo diz por quê;
 *  2. uma edição de verdade sobe mesmo com os ecos pausados;
 *  3. aparelho com versão mais antiga que a da última gravação não regrava;
 *  4. a gravação leva a versão do app na raiz;
 *  5. envio que falha deixa o aviso no selo até um envio dar certo;
 *  6. edição que não sobe em 1 minuto vira aviso visível.
 *
 * Rodar: node tests/test_sync_eco_laco.js
 */
'use strict';
const assert=require('node:assert/strict');
const {initial,database,client,seed,av,edit,root,tick}=require('./test_sync_envio_pendente.js');

function marcaVersao(ap,versao){ap.c.AgractaRuntime={version:String(versao)};}
/* Mescla "de outra versão": sempre deixa a sua marca no estudo, sem _ts novo. */
function mesclaQueMarca(ap,nome){
  const original=ap.c.cloudMerge;
  ap.c.cloudMerge=function(l,c){const r=original(l,c);r.data.Q1.estudos[0].normalizadoPor=nome;return r;};
}
async function pullsAlternados(a,b,n){for(let i=0;i<n;i++){await b.c.cloudPull();await tick();await a.c.cloudPull();await tick();}}

(async()=>{
  /* 1 e 2: laço entre dois aparelhos da mesma versão */
  {
    const env=database(),a=client(env.db,initial()),b=client(env.db,initial());seed(env,a.c,initial());
    marcaVersao(a,542);marcaVersao(b,542);
    await a.c.cloudPull();await b.c.cloudPull();await tick();
    mesclaQueMarca(a,'A');mesclaQueMarca(b,'B');
    const antes=env.commits.length;
    await pullsAlternados(a,b,12);
    const ecos=env.commits.length-antes;
    assert.ok(ecos>0,'o cenário reproduz o laço (houve eco)');
    assert.ok(ecos<=8,'o laço para sozinho: '+ecos+' gravações em 24 leituras (sem a trava seriam 24)');
    const depois=env.commits.length;await pullsAlternados(a,b,5);
    assert.equal(env.commits.length,depois,'depois da pausa, nenhuma leitura regrava');
    const pausado=[a,b].find(ap=>ap.c.__testFB.ecoPausado);
    assert.ok(pausado,'um dos aparelhos registrou a pausa');
    assert.ok(/regravando os mesmos dados/.test(pausado.c._agSyncAviso||''),'o selo explica o laço');
    /* edição de verdade sobe */
    edit(pausado,'T1R1',77,9000);pausado.c.cloudSaveSoon();await pausado.c.cloudSave();await tick();
    const r=env.docs[root+'/avaliacoes/'+Object.keys(env.docs).filter(k=>k.startsWith(root+'/avaliacoes/'))[0].split('/').pop()];
    assert.equal(r.notas.T1R1.v,77,'edição feita com os ecos pausados chegou à nuvem');
  }
  /* 3 e 4: versão mais antiga não regrava por cima da mais nova */
  {
    const env=database(),novo=client(env.db,initial()),velho=client(env.db,initial());seed(env,novo.c,initial());
    marcaVersao(novo,542);marcaVersao(velho,530);
    await novo.c.cloudPull();await velho.c.cloudPull();await tick();
    edit(novo,'T1R1',5,500);await novo.c.cloudSave();await tick();
    assert.equal(env.docs[root].appVersion,542,'a raiz guarda a versão do app que gravou');
    mesclaQueMarca(velho,'velho');
    let pediuAtualizar=0;velho.c.agractaSolicitarAtualizacao=()=>{pediuAtualizar++;};
    const antes=env.commits.length;
    await velho.c.cloudPull();await tick();await velho.c.cloudPull();await tick();
    assert.equal(env.commits.length,antes,'aparelho com versão antiga não regrava a gravação da versão nova');
    assert.equal(velho.c.__testFB.versaoNovaNaNuvem,542);
    assert.ok(/versão mais nova/.test(velho.c._agSyncAviso||''),'o selo pede para atualizar');
    assert.equal(pediuAtualizar,1,'oferece a atualização uma vez só');
    /* a edição de verdade do aparelho velho ainda sobe (não perde dado) */
    edit(velho,'T1R2',8,600);velho.c.cloudSaveSoon();await velho.c.cloudSave();await tick();
    assert.equal(env.commits.length,antes+1,'edição de verdade do aparelho velho sobe');
  }
  /* 5: aviso de envio que falhou não some na leitura seguinte */
  {
    const env=database(),a=client(env.db,initial());seed(env,a.c,initial());marcaVersao(a,542);
    const pintados=[];a.c.cloudBadge=(k,t)=>pintados.push([k,t]);
    await a.c.cloudPull();await tick();
    edit(a,'T1R1',9,700);env.beforeCommit=async()=>{throw Object.assign(new Error('cota'),{code:'resource-exhausted'});};
    await assert.rejects(a.c.cloudSave());
    assert.ok(/limite diário de gravações/.test(a.c._agSyncAviso),'falta de cota diz o motivo');
    env.beforeCommit=null;await a.c.cloudSave();await tick();
    assert.equal(a.c._agSyncAviso,'','envio que deu certo tira o aviso');
  }
  /* 6: edição que não sobe em 1 minuto vira aviso, qualquer que seja o motivo */
  {
    const env=database(),a=client(env.db,initial());seed(env,a.c,initial());marcaVersao(a,542);
    await a.c.cloudPull();await tick();
    a.c.cloudSave=()=>Promise.resolve(false); /* envio que some em silêncio */
    edit(a,'T1R1',3,800);a.c.cloudSaveSoon();
    a.c.__testFB.pendenteDesde=Date.now()-61000;
    a.c.agractaConferePendente();
    assert.ok(/ainda não subiram/.test(a.c._agSyncAviso||''),'edição parada há mais de 1 min aparece no selo');
    a.c._unsavedChanges=false;a.c.agractaConferePendente();
    assert.equal(a.c.__testFB.pendenteDesde,0,'sem pendência, o relógio zera');
  }
  console.log('Laço de regravação para sozinho; versão antiga não regrava a nova; edição real sobe; aviso de envio parado fica visível: OK.');
})().catch(e=>{console.error(e);process.exitCode=1;});
