/* Registro, assinatura e trilha (lista única da revisão de 26/12, gravidade 2).
 * Rodar: node tests/test_lote_652_registro.js  (precisa de jsdom; sem ele, PULADO)
 */
'use strict';
const fs=require('fs'),path=require('path');
let jsdom;try{jsdom=require('jsdom');}catch(e){console.log('PULADO: jsdom não está instalado.');process.exit(0);}
let n=0,falhas=0;const ok=(c,m)=>{n++;if(c)console.log('  ok    '+m);else{falhas++;console.log('  FALHA '+m);}};
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const vc=new jsdom.VirtualConsole();
const dom=new jsdom.JSDOM(html,{runScripts:'outside-only',virtualConsole:vc,url:'https://agracta.test/'});
const w=dom.window,store={};
Object.defineProperty(w,'localStorage',{value:{getItem:k=>store[k]==null?null:store[k],setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];},clear(){}},configurable:true});
let perguntas=[];w.alert=()=>{};w.confirm=t=>{perguntas.push(t);return false;};w.prompt=()=>null;w.navigator.geolocation={watchPosition(){},getCurrentPosition(){}};
const re=/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;let m;
while((m=re.exec(html))){const rel=m[1].split('?')[0];if(/^https?:/.test(rel))continue;const abs=path.join(__dirname,'..',rel);if(!fs.existsSync(abs))continue;
  try{w.eval(fs.readFileSync(abs,'utf8'));}catch(e){console.error(rel,e.message);process.exit(1);} if(/leaflet\.js$/.test(rel))w.LF=w.L;}
const PV=w.ProtocoloVivoCore,AC=w.AssinaturaCore;
let avisos=[];w._stxToast=t=>avisos.push(t);
let pedidos=[];w._formulario=(o,cb)=>{pedidos.push({o,cb});};
const base=()=>{w.eval(`QLOCAL={Q1:'l'};LOCAIS={l:{nome:'Agracta Vitrine'}};QNOME={Q1:'Q1'};
  data={Q1:{cultura:'soja',estudos:[{id:'S1',codigo:'TESTE-652',tipoEstudo:'Eficácia',numRepeticoes:2,desenho:'dbc',dataInicio:'2026-12-01',tratamentos:[{id:'T1',produto:'Testemunha',testemunha:true},{id:'T2',produto:'A'}],
    aplicacoes:[],avaliacoes:[{id:'a1',data:'2026-12-10',variaveis:['Sev'],tipos:{Sev:'pct'},notas:{T1R1:{Sev:'40'},T1R2:{Sev:'42'},T2R1:{Sev:'5'},T2R2:{Sev:'6'}}}],audit:[]}]}};
  curV='Q1';curSid='S1';editingAvId=null;_avReopen=null;`);avisos=[];pedidos=[];perguntas=[];return w.eval('data.Q1.estudos[0]');};
const assina=a=>{a.carimbo={rubrica:'x',rubricaNome:'Fulano',assinatura:AC.assinar('avaliacao',AC.conteudoAvaliacao(a),{nome:'Fulano',por:'f@x.test'})};a.carimbo.rubrica=AC.rubricaDe(a.carimbo.assinatura);};

console.log('\n[finalização] assinatura que não confere aparece na revisão');
let s=base();assina(s.avaliacoes[0]);
let rev=w._studyFinalizationReview('Q1',s);
ok(!rev.issues.some(x=>/Assinatura não confere/.test(x)),'assinatura íntegra não acusa');
s.avaliacoes[0].notas.T1R1.Sev='41';rev=w._studyFinalizationReview('Q1',s);
ok(rev.issues.some(x=>/Assinatura não confere.*10\/12\/2026/.test(x)),'nota mudada depois de assinar impede o "pronto"');

console.log('\n[tipo do estudo] não mexe em avaliação assinada');
s=base();s.avaliacoes[0].variaveis=['Mortalidade (%)'];s.avaliacoes[0].notas={T1R1:{'Mortalidade (%)':'10'}};assina(s.avaliacoes[0]);
s.tipoEstudo='Mortalidade';w._sentidoDoTipo(s);
ok(AC.conferir(s.avaliacoes[0].carimbo.assinatura,AC.conteudoAvaliacao(s.avaliacoes[0])).ok,'assinatura continua conferindo');
delete s.avaliacoes[0].carimbo;w._sentidoDoTipo(s);
ok(s.avaliacoes[0].varcfg['Mortalidade (%)'].sentido==='maior','sem assinatura, o sentido continua sendo preenchido');

console.log('\n[protocolo aprovado] renomear coluna e trocar o tipo viram emenda');
const aprova=st=>{st.avaliacaoProtocolo={variaveis:[{nome:'Sev',tipo:'pct',datas:[],cfg:{}}]};st.protocoloVivo=PV.aprovar(st,{em:'2026-12-01T10:00:00Z',por:'d@x.test',nome:'Diretor'});};
s=base();aprova(s);ok(PV.info(s).aprovado,'protocolo aprovado no teste');
w.openStudyEditAvaliacao('a1');pedidos=[];
let papel=false;w._papelPermite=()=>papel;
w.avRenameCol('Sev','Severidade');
ok(!pedidos.length&&s.avaliacoes[0].variaveis[0]==='Sev','sem papel, nada muda');
papel=true;w.avRenameCol('Sev');
ok(pedidos.length===1&&pedidos[0].o.campos.some(c=>c.id==='m'&&c.obrigatorio),'com papel, pede o motivo da emenda');
pedidos[0].cb({n:'Severidade',m:'nome errado'});s=w.eval('data.Q1.estudos[0]');
ok(s.emendas&&s.emendas.length===1&&s.emendas[0].motivo==='nome errado'&&s.avaliacaoProtocolo.variaveis[0].nome==='Severidade','renomear registra a emenda 1');
ok(s.audit.some(e=>e.action==='Emenda ao protocolo'&&e.motivo==='nome errado'),'emenda na trilha');
pedidos=[];w.avTipoCol('Severidade');ok(pedidos.length===1&&s.avaliacaoProtocolo.variaveis[0].tipo==='pct','trocar o tipo pede motivo antes');
pedidos[0].cb({m:'é medida livre'});ok(s.emendas.length===2&&s.avaliacaoProtocolo.variaveis[0].tipo==='numero','trocar o tipo registra a emenda 2');

console.log('\n[data] avaliação sem data não é gravada');
s=base();w.openStudyEditAvaliacao('a1');w.document.getElementById('vData').value='';w.saveAvaliacao();
ok(s.avaliacoes[0].data==='2026-12-10'&&avisos.some(t=>/Informe a data/.test(t)),'Salvar para e pede a data');

console.log('\n[coluna] × pergunta antes de apagar notas');
perguntas=[];w.avDelCol('Sev');
ok(perguntas.length===1&&/4 notas/.test(perguntas[0])&&w.eval('_avGrid.variaveis').indexOf('Sev')>=0,'cancelar mantém a coluna: '+(perguntas[0]||'').split('\n').pop());

console.log('\n[leitura dupla] desligar em razão n/N mantém as médias');
s=base();let a=s.avaliacoes[0];a.variaveis=['Inc'];a.tipos={Inc:'razao'};a.varcfg={Inc:{N:20}};a.bruto={};a.duplaLeitura=true;
a.avaliadores={A:{nome:'A',notas:{T1R1:{Inc:'10'}},bruto:{T1R1:{Inc:{n:'2',N:'20'}}}},B:{nome:'B',notas:{T1R1:{Inc:'20'}},bruto:{T1R1:{Inc:{n:'4',N:'20'}}}}};
a.notas={T1R1:{Inc:'15'}};
w.openStudyEditAvaliacao('a1');w.avToggleDupla();w.eval('_avSyncInputs()');
a=w.eval('data.Q1.estudos[0].avaliacoes[0]');
ok(!a.duplaLeitura&&String(w.eval('_avGrid.notas.T1R1.Inc'))==='15','a média 15 continua ('+w.eval('_avGrid.notas.T1R1&&_avGrid.notas.T1R1.Inc')+')');
ok(w.eval('data.Q1.estudos[0].audit').some(e=>e.action==='Leitura dupla'&&/desligada/.test(e.details)),'desligar entra na trilha');
w.eval("_avWriteBruto('T1R1','Inc','n','4')");ok(String(w.eval('_avGrid.notas.T1R1.Inc'))==='20','leitura nova recalcula');
w.eval("_avWriteBruto('T1R1','Inc','n','')");ok(w.eval('_avGrid.notas.T1R1.Inc')==='','apagar a leitura limpa a nota');

console.log('\n[histórico] primeira leitura de B é lançamento');
const st={audit:[{action:'Registro de Avaliação',avid:'a1',ts:1},{action:'Edição de Avaliação',avid:'a1',ts:2,mudancas:[{parcela:'T1R1',variavel:'Sev',leitor:'A',de:'',para:'20'}]},
  {action:'Edição de Avaliação',avid:'a1',ts:3,mudancas:[{parcela:'T1R1',variavel:'Sev',leitor:'B',de:'',para:'22'}]},{action:'Edição de Avaliação',avid:'a1',ts:4,motivo:'erro',mudancas:[{parcela:'T1R1',variavel:'Sev',leitor:'B',de:'22',para:'21'}]}]};
const hn=w.HistoricoNotaCore.daNota(st,'a1','T1R1','Sev',{});
ok(hn.mudancas.length===1&&hn.mudancas[0].de==='22','só a correção de B conta ('+hn.mudancas.length+')');

console.log('\n[assinada] corrigir e fechar sem Salvar gera o evento formal');
s=base();assina(s.avaliacoes[0]);let visto=null;const orig=w.logStudyAuditInObject;
w.eval("var _vistoReab=[];var _origLog=logStudyAuditInObject;logStudyAuditInObject=function(st,a,d,x){_vistoReab.push([a,_avReopen&&_avReopen.avid,d]);return _origLog(st,a,d,x);};");
w.eval("_avReopen={avid:'a1',motivo:'erro de digitação'};");w.openStudyEditAvaliacao('a1',null,true);
w.eval("_avGrid.notas.T1R1.Sev='44';data.Q1.estudos[0].avaliacoes[0].notas=_avGrid.notas;_avTrilhaPendente();");
visto=w.eval('_vistoReab').filter(x=>x[0]==='Edição de Avaliação')[0];
ok(visto&&visto[1]==='a1','a reabertura está à vista na hora da linha');
ok(visto&&/Assinatura de Fulano.*deixou de valer/.test(visto[2]),'a linha diz de quem era a assinatura');
ok(w.eval('_avReopen')===null,'e é limpa depois');

console.log('\n[relógio] trilha usa a hora corrigida');
w.agAcessoRelogio=()=>({desvioMs:7200000});const e1={audit:[{action:'Finalização do Estudo',ts:Date.now()+9e6}]};
w.logStudyAuditInObject(e1,'Reabertura do Estudo','x');const u=e1.audit[1];
ok(Math.abs(Date.parse(u.iso)-Date.now()-7200000)<5000&&!!u.horaAparelho,'hora corrigida, com a do aparelho ao lado');
ok(w._estadoFechamentoPelaTrilha(e1.audit)==='aberto','reabrir depois de finalizar deixa aberto, mesmo com relógio errado');

console.log('\n[mescla] duas avaliações da mesma data');
s=base();s.avaliacoes.push({id:'a2',data:'2026-12-10',variaveis:['Fito'],notas:{T1R1:{Fito:'0'}},obs:'chuva'});s.avaliacoes[0].obs='orvalho';w.eval('_avEditing=false');w._dedupeAvaliacoes(s);
ok(s.avaliacoes.length===2,'observações diferentes não se fundem');
s=base();s.avaliacoes[0].notasMeta={T1R1:{Sev:{ts:5}}};s.avaliacoes.push({id:'a2',data:'2026-12-10',variaveis:['Fito'],notas:{T1R1:{Fito:'0'}},notasMeta:{T1R1:{Fito:{ts:9}}}});w._dedupeAvaliacoes(s);
ok(s.avaliacoes.length===1&&s.avaliacoes[0].notasMeta.T1R1.Fito&&s.avaliacoes[0].notasMeta.T1R1.Sev,'fusão guarda a hora das duas notas');

console.log('\nLote 652, registro: '+n+' verificações, '+falhas+' falhas.');process.exit(falhas?1:0);
