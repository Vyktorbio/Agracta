/* Trilha e integridade (testes de estatística 26/12, itens 10, 25, 26, 29, 30).
 * Rodar: node tests/test_lote_trilha.js  (precisa de jsdom; sem ele, PULADO)
 */
'use strict';
const fs=require('fs'),path=require('path');
let jsdom;try{jsdom=require('jsdom');}catch(e){console.log('PULADO: jsdom não está instalado.');process.exit(0);}
let n=0,falhas=0;const ok=(c,m)=>{n++;if(c)console.log('  ok    '+m);else{falhas++;console.log('  FALHA '+m);}};
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const erros=[];const vc=new jsdom.VirtualConsole();vc.on('jsdomError',e=>erros.push(e.message));
const dom=new jsdom.JSDOM(html,{runScripts:'outside-only',virtualConsole:vc,url:'https://agracta.test/'});
const w=dom.window,store={};
Object.defineProperty(w,'localStorage',{value:{getItem:k=>store[k]==null?null:store[k],setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];},clear(){}},configurable:true});
w.alert=()=>{};w.confirm=()=>true;w.prompt=()=>null;w.navigator.geolocation={watchPosition(){},getCurrentPosition(){}};
const re=/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;let m;
while((m=re.exec(html))){const rel=m[1].split('?')[0];if(/^https?:/.test(rel))continue;const abs=path.join(__dirname,'..',rel);if(!fs.existsSync(abs))continue;
  try{w.eval(fs.readFileSync(abs,'utf8'));}catch(e){console.error(rel,e.message);process.exit(1);} if(/leaflet\.js$/.test(rel))w.LF=w.L;}
const PV=w.ProtocoloVivoCore;

console.log('\n[10] análise e parcela no protocolo');
const a={estatisticaPlanejada:{posteste:'tukey'},protocolo:{tamanhoParcela:'5 x 3'}}, b={estatisticaPlanejada:{posteste:'scott-knott'},protocolo:{tamanhoParcela:'4 x 3'}};
const dif=PV.diferencas(PV.retrato(a),PV.retrato(b)).map(d=>d.campo);
ok(dif.indexOf('estatisticaPlanejada')>=0&&dif.indexOf('tamanhoParcela')>=0,'teste de médias e parcela entram nas diferenças do protocolo ('+dif.join(', ')+')');
ok(PV.diferencas(PV.retrato({}),PV.retrato({estatisticaPlanejada:{},protocolo:{}})).length===0,'vazio e ausente são iguais');

console.log('\n[10] mudar delineamento com notas lançadas pede motivo e vai à trilha');
let pedidos=[];w._formulario=(o,cb)=>{pedidos.push(o);};
w.eval(`QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};
  data={Q1:{cultura:'soja',estudos:[{id:'S1',codigo:'TESTE-TRILHA',numRepeticoes:2,desenho:'dbc',dataInicio:'2026-12-01',tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'A',dose:'1 L/ha'}],
    aplicacoes:[],avaliacoes:[{id:'a1',data:'2026-12-10',variaveis:['Sev'],notas:{T1R1:{Sev:'40'}}}],audit:[]}]}};
  curV='Q1';curSid='S1';`);
w.openStudyEditV2('Q1','S1');
const _sel=w.document.getElementById('seDesenho'); if(_sel){ if(!Array.from(_sel.options).some(o=>o.value==='dic')){const o=w.document.createElement('option');o.value='dic';_sel.appendChild(o);} _sel.value='dic'; }
w.eval("workingStudy.desenho='dic';");
const _sync=w.syncStudyInputs; if(!_sel) w.syncStudyInputs=function(){};
try{ w.saveStudyV2(); }catch(e){ erros.push('saveStudyV2: '+e.message); }
ok(pedidos.length===1&&/Delineamento: dbc -> dic/.test(pedidos[0].texto||''),'pede motivo, com "Delineamento: dbc -> dic" ('+(pedidos[0]&&pedidos[0].texto||'nada').split('\n')[1]+')');
try{ w.saveStudyV2({exec:'erro de cadastro'}); }catch(e){ erros.push('saveStudyV2(2): '+e.message); }
const au=w.eval('data.Q1.estudos[0].audit').slice(-3).map(x=>x.details+' | '+(x.motivo||'')).join(' / ');
ok(/Delineamento: dbc -> dic/.test(au)&&/erro de cadastro/.test(au),'trilha tem a mudança e o motivo: '+au.slice(0,140));
pedidos=[];w.openStudyEditV2('Q1','S1');
try{ w.saveStudyV2(); }catch(e){ erros.push('saveStudyV2(3): '+e.message); }
ok(pedidos.length===0,'abrir e salvar sem mudar nada não pede motivo ('+(pedidos[0]&&pedidos[0].texto||'')+')');

w.syncStudyInputs=_sync;

console.log('\n[25] correção de mais de 80 notas fica toda na trilha');
const mud=[];for(let i=0;i<96;i++)mud.push({parcela:'T1R'+i,variavel:'Sev',de:'10',para:'11'});for(let i=0;i<30;i++)mud.push({parcela:'T2R'+i,variavel:'Sev',de:'',para:'5'});
const mt=w._avMudancasTrilha(mud);
ok(mt.filter(x=>x.de!=='').length===96,'as 96 correções ficam ('+mt.filter(x=>x.de!=='').length+')');

console.log('\n[26] assinar avaliação deixa linha na trilha');
w.eval(`data.Q1.estudos[0].avaliacoes=[{id:'a2',data:'2026-12-11',variaveis:['Sev'],notas:{T1R1:{Sev:'40'},T1R2:{Sev:'41'},T2R1:{Sev:'10'},T2R2:{Sev:'12'}}}];`);
const _or=w.openRubrica; w.openRubrica=function(cb){ cb(true); };
const _pa=w._avPendentesAssinatura; w._avPendentesAssinatura=function(){ return []; };
w.assinarAvaliacao('Q1','S1','a2');
const ult=w.eval('data.Q1.estudos[0].audit').slice(-1)[0]||{};
ok(ult.action==='Assinatura de avaliação'&&/AV de 11\/12\/2026/.test(ult.details)&&/SHA-256/.test(ult.details),'linha "Assinatura de avaliação": '+(ult.details||'').slice(0,80));
w.openRubrica=_or; w._avPendentesAssinatura=_pa;

console.log('\n[29] verificação de integridade vê a assinatura da finalização quebrada');
w.eval(`(function(){ var st=data.Q1.estudos[0]; st.finalizacao={em:'2026-12-20T10:00:00Z',assinatura:AssinaturaCore.assinar('estudo.finalizacao',AssinaturaCore.conteudoFinalizacao(st),{por:'a@b',nome:'Ana',significado:'x'})};
  st.numRepeticoes=3; })();`);
const sc=w.integridadeScan().map(x=>x.msg).join(' | ');
ok(/assinatura da finalização não confere/.test(sc),'aponta a finalização quebrada');
w.eval("data.Q1.estudos[0].finalizacao=null; data.Q1.estudos[0].numRepeticoes=2;");

console.log('\n[30] excluir pede motivo, que vai à trilha e vira evento');
let pedido=null; w.requireDeletePassword=function(label,cb,opts){ pedido=opts; cb('aplicação em duplicidade'); };
w.eval(`data.Q1.estudos[0].aplicacoes=[{id:'ap9',data:'2026-12-05'}]; curV='Q1'; curSid='S1';`);
w._papelPermite=function(){return true;}; w.safetyBackup=function(){}; w.openStudyDetail=function(){};
w.removeAplicacao('ap9');
const ra=w.eval('data.Q1.estudos[0].audit').slice(-1)[0]||{};
ok(pedido&&pedido.motivo&&ra.action==='Remoção de Aplicação'&&ra.motivo==='aplicação em duplicidade'&&/Motivo/.test(ra.details),'aplicação: pede motivo e grava "'+ra.details+'"');
pedido=null; w.eval(`data.Q1.estudos[0].avaliacoes.push({id:'a3',data:'2026-12-12',variaveis:[],notas:{}});`);
w.removeAvaliacaoV2('a3');
const rv=w.eval('data.Q1.estudos[0].audit').slice(-1)[0]||{};
ok(pedido&&pedido.motivo&&rv.action==='Remoção de Avaliação'&&rv.motivo==='aplicação em duplicidade','avaliação não assinada também pede motivo');

console.log('\n[28] linha de correção apagada da trilha do estudo: a trilha formal não fica "Íntegra"');
const E=w.EventosCore, ctxE={autor:{email:'a@b',nome:'Ana',papel:'supervisor'},organizacao:null,em:'2026-12-20T10:00:00Z'};
let reg=[]; reg=E.anexar(reg,'observacao.corrigida',{entidade:{tipo:'observacao',id:'obs1'},motivo:'erro de digitação',de:40,para:45},ctxE).registro;
const stC={id:'S9',audit:[{action:'Correção de Avaliação',motivo:'erro de digitação',mudancas:[{parcela:'T1R1',variavel:'Sev',de:'40',para:'45'}]}]};
ok(w.AgractaTrilhaFormal.confereComTrilha(reg,stC).length===0,'com a linha: confere');
stC.audit[0].mudancas[0].para='44';
const pr=w.AgractaTrilhaFormal.confereComTrilha(reg,stC);
ok(pr.length===1&&/linha apagada ou alterada/.test(pr[0].problema),'linha reescrita (45 → 44): aponta');
stC.audit=[];
ok(w.AgractaTrilhaFormal.confereComTrilha(reg,stC).length===1,'linha apagada: aponta');

console.log('\n[34] desfazer a perda numa avaliação posterior não mexe nas de antes');
const AC=w.AvaliacaoCore;
w.eval(`data.Q1.estudos[0].parcelasPerdidas=[{key:'T1R2',desde:'2026-12-10',motivo:'trator'}];
  data.Q1.estudos[0].avaliacoes=[{id:'b1',data:'2026-12-10',variaveis:['Sev'],notas:{},carimbo:{rubrica:{hash:'x'}}},{id:'b2',data:'2026-12-20',variaveis:['Sev'],notas:{}}];
  editingAvId='b2'; curV='Q1'; curSid='S1';`);
w._avRefPerda=()=>({data:'2026-12-20'}); w.renderAvGrid=()=>{}; w.save=()=>{}; let _cf=''; let _fc=null; w._formulario=(o,ok)=>{_cf=o.sub;_fc=o.campos;ok({motivo:'estande recuperado'});};
w._avStudy=()=>w.eval('data.Q1.estudos[0]');
w.avParcelaRecuperar('T1R2');
const stP=w.eval('data.Q1.estudos[0]');
ok(AC.perdida(stP,{key:'T1R2'},{data:'2026-12-10'})&&!AC.perdida(stP,{key:'T1R2'},{data:'2026-12-20'}),'perdida em 10/12 (assinada), de volta em 20/12');
ok(_fc[0].obrigatorio&&stP.audit.slice(-1)[0].motivo==='estande recuperado','recuperar pede o motivo, e ele vai para a trilha');
ok(/10\/12\/2026 \(assinada\)/.test(_cf)&&/a partir de 20\/12\/2026/.test(_cf),'a pergunta diz onde continua perdida: '+_cf.slice(0,90));
w.confirm=()=>true;

console.log('\n[35] triagem imediata: compara dentro do tratamento');
w.eval(`data.Q1.estudos[0].tratamentos=[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'A'},{id:'T3',produto:'B'},{id:'T4',produto:'C'}]; data.Q1.estudos[0].numRepeticoes=4; data.Q1.estudos[0].parcelasPerdidas=[];`);
w._avStudy=()=>w.eval('data.Q1.estudos[0]'); w._avMarcarQuedas=()=>[];
const boxT=w.document.createElement('div'); boxT.id='avForenseLive'; w.document.body.appendChild(boxT);
const grade=(f)=>{const n={};['T1','T2','T3','T4'].forEach((t,i)=>{for(let r=1;r<=4;r++)n[t+'R'+r]={Fito:String(f(i,r))};});w.eval('_avGrid='+JSON.stringify({variaveis:['Fito'],tipos:{Fito:'pct'},varcfg:{},bruto:{},notas:n}));w.avTriagemImediata();return boxT.textContent;};
const t1=grade((i,r)=>(i===2&&r===3)?90:0);
ok(/destoa/.test(t1),'15 zeros e um 90: aponta a parcela ('+t1.slice(0,90)+')');
const t2=grade((i,r)=>i===0?[78,82,85,80][r-1]:[3,5,2,4][r-1]);
ok(!/destoa/.test(t2),'testemunha alta e tratados baixos: sem alerta ('+t2.slice(0,60)+')');
boxT.remove();

ok(!erros.length,'nenhum erro de execução no app ('+erros.length+')'+(erros.length?': '+erros[0]:''));
console.log('\nLote trilha: '+n+' verificações, '+falhas+' falhas.');
process.exit(falhas?1:0);
