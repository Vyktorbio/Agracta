/* O MAPA CONTA O QUE ESTÁ RODANDO — TAMBÉM NO LABORATÓRIO.
 *
 * Relato de uso: "lá no laboratório ainda mostra a bolinha de 6 no mapa, mas
 * eu já finalizei os estudos".
 *
 * A quadra de campo já tinha a regra: o badge do rótulo lê `estudosAtivos`, e
 * ensaio encerrado sai da conta. O laboratório não tem polígono — ele é um
 * pino 🧪 com o nome ao lado — e o número desse pino ficou para trás, somando
 * `data[id].estudos` inteiro. Seis ensaios terminados continuavam pedindo
 * atenção de um lugar onde não há mais nada a fazer.
 *
 * Três coisas deste conserto moram aqui: o número do pino, o mesmo número na
 * ficha do laboratório, e o alerta vermelho — cujo filtro de finalizado tinha
 * se perdido no override v2 do `quadraHasAlert` (na 4.7.9 o override foi
 * fundido no original e sobrou uma função só, que lê `estudosAtivos`).
 *
 * Rodar: node tests/test_lab_mapa_finalizados.js
 */
'use strict';
const assert=require('node:assert/strict'), fs=require('fs'), vm=require('vm');
const src=require('./_fonte_app.cjs')();

/* Recorta uma função inteira da fonte, contando chaves. */
function fatia(marca){
  const i=src.indexOf(marca);
  assert.ok(i>=0,'não achei "'+marca+'" em app.js');
  let prof=0,abriu=false,j=src.indexOf('{',i);
  for(;j<src.length;j++){
    if(src[j]==='{'){prof++;abriu=true;}
    else if(src[j]==='}'&&--prof===0&&abriu){j++;break;}
  }
  return src.slice(i,j);
}

const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const estudoFinalizado=s=>!!(s&&s.finalizacao&&s.finalizacao.em);

/* ------------------------------------------------------- 1. o pino no mapa ---
   Roda a função de verdade e lê o HTML que ela entrega ao divIcon. O ic() e a
   tabela de cores entram de verdade, tirados da fonte: o pino desenha o ícone
   e veste a cor da especialidade, e stub nenhum provaria isso. */
const IC=fatia('function ic(n,sz){');
/* O pino veste a cor e o desenho do laboratório (labTipoCor e labTipoIcone de verdade). */

function pinoHtml(estudos,labTipo){
  let html=null;
  const marcador={on(){return marcador;},addTo(){return marcador;}};
  const ctx={ console, String, Number, Math, Object, Array,
    esc, estudoFinalizado,
    data:{LAB1:{tipo:'lab',labTipo:labTipo||'',estudos:estudos,ponto:[-21.1,-47.8]}},
    quadraPonto:()=>[-21.1,-47.8],
    quadraNome:()=>'Lab. Entomologia',
    quadraLabTipo:qid=>((ctx.data[qid]||{}).labTipo||''),
    quadraLabCorTipo:qid=>((ctx.data[qid]||{}).labTipo||''),
    estudosAtivos:qid=>((ctx.data[qid]||{}).estudos||[]).filter(s=>!estudoFinalizado(s)),
    editMode:false, editId:null, scoutingModeActive:false, _measure:null,
    _qLayer:{}, selectQuadra(){}, showD(){}, _touchQGEO(){}, saveQGEO(){}, save(){},
    LF:{ marker(){return marcador;},
         divIcon(o){ html=o.html; return o; } }
  };
  ctx.window=ctx; ctx.globalThis=ctx;
  vm.createContext(ctx);
  vm.runInContext('var ic;\n'+IC+';\n'+fatia('function labTipoCor(t){')+'\n'+fatia('function labTipoIcone(t){')+'\n'+
    fatia('function renderQuadraLab(id){'),ctx);
  ctx.renderQuadraLab('LAB1');
  assert.ok(html!=null,'a função chegou a montar o ícone do pino');
  return html;
}
/* O QUE SE MEDE É O RÓTULO, NÃO O HTML INTEIRO. O ícone do pino é um SVG, e
   todo caminho de SVG é cheio de número: procurar "6" no HTML inteiro acharia
   um "6" do desenho do microscópio e o teste passaria a mentir nos dois
   sentidos. O número dos estudos mora no .lab-pin-t, e é lá que se olha. */
function rotulo(html){
  const m=html.match(/<div class="lab-pin-t">([\s\S]*?)<\/div>\s*$/);
  assert.ok(m,'achei o rótulo do pino no HTML');
  return m[1];
}

const findo=n=>({id:'S'+n,codigo:'24-0'+n,finalizacao:{em:'2026-09-01T12:00:00Z',por:'Victor'}});
const seisFinalizados=[1,2,3,4,5,6].map(findo);

const soFim=pinoHtml(seisFinalizados);
assert.match(soFim,/lab-pin-b/,'o pino continua no mapa — o laboratório não some por ter acabado o trabalho');
assert.match(rotulo(soFim),/Lab\. Entomologia/,'com o nome dele');
assert.ok(!/<b/.test(rotulo(soFim)),
  'SEIS ENSAIOS FINALIZADOS NÃO SÃO SEIS ENSAIOS: sem nada rodando, o pino não mostra número nenhum');
assert.ok(!/6/.test(rotulo(soFim)),'e muito menos o "6" do relato');

const misto=pinoHtml(seisFinalizados.concat([{id:'S7',codigo:'24-118'},{id:'S8',codigo:'24-119'}]));
assert.match(rotulo(misto),/<b[^>]*>2<\/b>/,'com dois rodando no meio dos seis encerrados, o pino diz 2');

const vivos=pinoHtml([{id:'S1',codigo:'24-118'}]);
assert.match(rotulo(vivos),/<b[^>]*>1<\/b>/,'e um estudo em andamento continua contando, como sempre contou');

/* ---------------------------------------------------- 2. a ficha do lab ---
   O painel do laboratório dizia "ESTUDOS 6" logo acima de uma lista que já
   contava só os vivos ("ESTUDOS (0)"). Duas contas para o mesmo fato. */
const FICHA=src.slice(src.indexOf("var _lab=isQuadraLab(id)"),
                      src.indexOf("/* ESTUDOS: EM ANDAMENTO PRIMEIRO"));
assert.ok(FICHA.length>400,'achei a ficha da quadra dentro de showD');
const LINHA=FICHA.split('\n').find(l=>l.indexOf('>Estudos<')>=0);
assert.ok(LINHA,'achei a linha do contador de estudos do laboratório');
assert.match(LINHA,/estudosAtivos\(id\)\.length/,
  'a ficha do laboratório conta os EM ANDAMENTO, a mesma conta do pino e da lista abaixo dela');

/* ------------------------------------------------- 3. o alerta vermelho ---
   O mapa olha todos os eventos pendentes do estudo ativo, sem esconder atraso
   antigo quando também existe um evento futuro. */
const ALERTA=fatia('function quadraHasAlert(qid){');
assert.equal(src.split('function quadraHasAlert(').length,2,'um alerta só no app');
assert.match(ALERTA,/estudosAtivos\(qid\)/,'o alerta pula o finalizado');
assert.match(ALERTA,/studyEventsV2\(/,'usa os eventos v2 sem o corte do cartão');

const ev=(dias, realizada=false, type='eval')=>({type,realizada,date:new Date(2026,11,15+dias)});
const antigo=ev(-21), futuro=ev(5), hoje=ev(0);
const comEventos=(events)=>({id:'S9',codigo:'24-118',events});
const ctxA={ console, Array, Object, estudoFinalizado,
  normalizeStudy:s=>s,
  studyEventsV2:s=>s.events||[hoje],
  today0:()=>new Date(2026,11,15),
  daysBetween:(a,b)=>Math.round((b-a)/86400000),
  data:{ LAB1:{estudos:seisFinalizados},
         Q9:{estudos:[comEventos([hoje])]} } };
ctxA.window=ctxA; ctxA.globalThis=ctxA;
vm.createContext(ctxA);
vm.runInContext(fatia('function estudosAtivos(qid){')+'\n'+ALERTA,ctxA);
assert.equal(ctxA.quadraHasAlert('LAB1'),false,'estudo finalizado não alerta');
for (const [label,events,want] of [
  ['avaliação hoje',[hoje],true],
  ['avaliação atrasada 21 dias e outra daqui a 5 dias',[antigo,futuro],true],
  ['aplicação atrasada 40 dias',[ev(-40,false,'apl')],true],
  ['atraso já concluído e evento distante',[ev(-21,true),futuro],false],
  ['prazo em dois dias',[ev(2)],true],
  ['prazo em três dias',[ev(3)],false],
  ['sem evento',[],false]
]){
  ctxA.data.Q9.estudos=[comEventos(events)];
  assert.equal(ctxA.quadraHasAlert('Q9'),want,label);
}
console.log('Mapa: estudos finalizados, atrasos antigos e janela futura de 2 dias OK.');
