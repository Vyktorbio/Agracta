/* O clima da aplicação é o do DIA e da HORA da aplicação, não o do registro.
 *
 * Aplicou às 7h e registrou às 17h: gravava o clima das 17h ao lado de "07:00".
 * Corrigir a data sem rede deixava o clima do dia antigo, e nada tentava de novo.
 * Abre o app inteiro (sem nuvem) em jsdom, com relógio e clima de mentira.
 *
 * Rodar: node tests/test_clima_hora_aplicacao.js */
'use strict';
const fs=require('fs'), path=require('path'), {JSDOM,VirtualConsole}=require('jsdom');
const R=path.join(__dirname,'..'), AGORA='2026-12-26T17:00:00-03:00';
let ok=0, falha=0;
const ck=(c,n,x)=>{ if(c){ ok++; console.log('  ok    '+n); }else{ falha++; console.log('  FALHA '+n+(x!==undefined?'  ('+JSON.stringify(x)+')':'')); } };
const espera=ms=>new Promise(r=>setTimeout(r,ms||60));

const PULA=/firebase|p2p-sync|pwa-update|runtime-status|uma-aba|acesso-horario|^https?:|satelites\.js|agroapi\.js/;
const rede={ligada:true, urls:[]};
/* temperatura de cada hora: dia 26 = 10 + hora; outro dia = dia + hora/100 */
const tempDe=(d,i)=>d==='2026-12-26'?10+i:Number(d.slice(8))+i/100;
function responde(u){
  rede.urls.push(u);
  if(!rede.ligada) return Promise.reject(new Error('sem rede'));
  const J=j=>Promise.resolve({ok:true,status:200,json:()=>Promise.resolve(j)});
  const dia=(/(?:start_date|date)=([\d-]+)/.exec(u)||[])[1];
  if(/open-meteo\.com/.test(u)&&/current=/.test(u)) return J({current:{time:'2026-12-26T17:00',temperature_2m:33.1,relative_humidity_2m:35,wind_speed_10m:14,precipitation:0}});
  if(/open-meteo\.com/.test(u)&&/hourly=/.test(u)){
    const vazio=/archive-api/.test(u)&&dia>='2026-12-25', h=[...Array(24).keys()], v=f=>h.map(i=>vazio?null:f(i));
    return J({hourly:{time:h.map(i=>dia+'T'+String(i).padStart(2,'0')+':00'),temperature_2m:v(i=>tempDe(dia,i)),relative_humidity_2m:v(()=>70),wind_speed_10m:v(()=>3),precipitation:v(()=>0),dew_point_2m:[],shortwave_radiation:[]}});
  }
  if(/\/clima\/historico/.test(u)) return J({date:dia,instante:true,hora:'07:05',defasagem_s:300,temp:{value:18.2},humidity:{value:80},wind_speed:{value:2}});
  if(/\/clima\?/.test(u)) return J({time:1,temp:{value:34},humidity:{value:30},wind_speed:{value:12}});
  return Promise.reject(new Error('outro endereço'));
}
async function abreApp(){
  const vc=new VirtualConsole();
  let html=fs.readFileSync(path.join(R,'index.html'),'utf8');
  html=html.replace(/<script([^>]*)src="([^"]+)"([^>]*)><\/script>/g,(m,a,s)=>{ const f=s.replace(/[?#].*/,''); return PULA.test(f)?'':'<script>__carrega("'+f+'")</script>'; }).replace(/<link[^>]+stylesheet[^>]*>/g,'');
  const w=new JSDOM(html,{url:'https://localhost/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
    const D0=w.Date, dif=new D0(AGORA).getTime()-D0.now();
    const D=function(...a){ if(!(this instanceof D)) return new D0(D0.now()+dif).toString(); return a.length?new D0(...a):new D0(D0.now()+dif); };
    D.prototype=D0.prototype; D.now=()=>D0.now()+dif; D.parse=D0.parse; D.UTC=D0.UTC; w.Date=D;
    w.__carrega=f=>{ const s=w.document.createElement('script'); s.textContent=fs.readFileSync(path.join(R,f),'utf8'); w.document.head.appendChild(s); };
    w.matchMedia=()=>({matches:false,addEventListener(){},addListener(){},removeEventListener(){}});
    w.alert=()=>{}; w.confirm=()=>true; w.prompt=()=>null; w.scrollTo=()=>{};
    w.XMLHttpRequest=function(){ throw new Error('sem rede'); }; w.WebSocket=function(){ throw new Error('sem rede'); }; w.EventSource=undefined;
    w.Element.prototype.scrollIntoView=()=>{}; w.HTMLCanvasElement.prototype.getContext=()=>null;
    w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}}; w.IntersectionObserver=class{observe(){}disconnect(){}unobserve(){}};
    w.fetch=u=>responde(String(u));
  }}).window;
  w.AgractaPapeis={exigir:()=>true,permite:()=>({ok:true}),papel:()=>'admin'};
  await espera(300);
  w.ensureQGEO(); w.eval("QGEO=QGEO||{};QGEO['Q9']=[[-22.58,-47.52],[-22.58,-47.519],[-22.579,-47.519],[-22.579,-47.52]];ensureQGEO();");
  return w;
}

(async()=>{
const w=await abreApp(), $=id=>w.document.getElementById(id), Q='Q9';
const st=()=>w.data[Q].estudos[0], ap=()=>st().aplicacoes.slice(-1)[0];
const poe=(id,v)=>{ const e=$(id); e.value=v; ['input','change'].forEach(t=>e.dispatchEvent(new w.Event(t,{bubbles:true}))); };
const clica=re=>[...w.document.querySelectorAll('button')].find(b=>re.test(b.getAttribute('onclick')||'')).click();
const num=x=>x==null?x:Math.round(x*100)/100;
async function estudo(apls,extra){
  rede.ligada=true; rede.urls.length=0;
  try{ $('eeOvl').classList.remove('open'); w._avEditing=false; }catch(e){}
  w.data[Q].estudos=[w.normalizeStudy(Object.assign({id:'z',codigo:'E',desenho:'dbc',randomizado:false,numRepeticoes:4,numAplicacoes:2,intervaloDias:7,dataInicio:'2026-12-10',
    tratamentos:[{id:'T1',produto:'A',dose:'1 L/ha'}],aplicacoes:JSON.parse(JSON.stringify(apls||[])),avaliacoes:[],protocolo:{tamanhoParcela:'5x3 m',volumeCalda:'200 L/ha'}},extra||{}))];
  w.save(); w.openStudyDetail(Q,'z'); await espera();
}
async function corrige(){ w.eval('_aplReopen={id:"'+ap().id+'",motivo:"teste"}'); w.openStudyEditAplicacao(ap().id); await espera(); }
async function salva(){ clica(/^saveAplicacao\(\)$/); await espera(); }

console.log('Aplicação de hoje às 07:00, registrada às 17:00');
await estudo(); w.openStudyEditAplicacao('__new__'); await espera();
poe('aeData','2026-12-26'); await espera(); ck($('aeCond_temp').value==='33,1','sem hora digitada, a tela mostra o clima de agora',$('aeCond_temp').value);
poe('aeCond_umidade','61'); poe('aeHora','07:00'); await espera();
ck($('aeCond_temp').value==='17','com 07:00, a tela troca para o clima das 07:00',$('aeCond_temp').value);
ck($('aeCond_umidade').value==='61','a umidade digitada à mão fica',$('aeCond_umidade').value);
poe('aeHora','16:50'); await espera(); ck($('aeCond_temp').value==='33,1','voltar para a hora de agora traz o clima de agora',$('aeCond_temp').value);
poe('aeHora','07:00'); await espera(); await salva();
let c=ap().carimbo||{};
ck(c.clima&&c.clima.temp===17&&c.clima.hora==='07:00'&&c.clima.data==='2026-12-26','o registro guarda a leitura das 07:00',c.clima);
ck(ap().condicoes&&ap().condicoes.temp===17&&ap().condicoes.umidade===61&&ap().condicoes.fonte.umidade==='manual','as condições também',ap().condicoes);
ck(!('climaPendente' in c),'e nada fica pendente');

console.log('Iniciar com 07:00 digitado');
await estudo(); w.openStudyEditAplicacao('__new__'); await espera(); poe('aeData','2026-12-26'); poe('aeHora','07:00'); await espera();
w.aplMarcarClima('inicio'); await espera(20); $('agFormOk').click(); await espera();
let r=w.eval('draftAp'); ck(r.inicio&&r.inicio.hora==='07:00'&&r.inicio.clima.temp===17,'o início leva o clima das 07:00',r.inicio);

console.log('Iniciar às 17:00 e depois corrigir a hora para 07:00, antes de salvar');
await estudo(); w.openStudyEditAplicacao('__new__'); await espera(); poe('aeData','2026-12-26');
w.aplMarcarClima('inicio'); await espera(); poe('aeHora','07:00'); await espera(); await salva();
ck(ap().inicio.hora==='07:00'&&w._aplClimaIni(ap()).temp===17,'o clima inicial exportado é o das 07:00',[ap().inicio,num(w._aplClimaIni(ap()).temp)]);

console.log('Estação perto: hoje em outra hora lê o histórico da estação');
const macAntes=w._stationMacForQuadra; w._stationMacForQuadra=()=>'AA'; w.eval('_climaStations=[{mac:"AA"}]');
await estudo(); let lido=null; w._carimboClima(Q,'2026-12-26','07:00',x=>{lido=x;}); await espera();
ck(lido&&lido.fonte==='estacao-hora'&&lido.temp===18.2&&lido.hora==='07:05','leitura da estação às 07:05, não a de agora',lido);
ck(rede.urls.some(u=>/clima\/historico.*date=2026-12-26.*hora=07%3A00/.test(u)),'pedida pela data e hora da aplicação');
lido=null; w._carimboClima(Q,'2026-12-26','16:45',x=>{lido=x;}); await espera(); ck(lido&&lido.fonte==='estacao'&&lido.temp===34,'até 30 min vale a leitura de agora',lido);
lido=1; w._carimboClima(Q,'2026-12-26','19:00',x=>{lido=x;}); await espera(); ck(lido===null,'hora que ainda não chegou não recebe o clima de agora',lido);
ck(/Clima\(estação\)/.test(w._carimboTSV({clima:{fonte:'estacao-hora',temp:18.2}})),'a cópia para planilha diz estação');
w._stationMacForQuadra=macAntes; w.eval('_climaStations=[]');
lido=null; w._carimboClima(Q,'2026-12-25','07:00',x=>{lido=x;}); await espera(); ck(lido&&num(lido.temp)===25.07,'dia que o arquivo ainda não tem vem da série de previsão',lido);

console.log('Corrigir a data sem rede');
const cl=(t,h)=>({fonte:'openmeteo',temp:t,umidade:35,vento:14});
const base={id:'a',data:'2026-12-26',hora:'16:50',condicoes:{temp:33.1,umidade:35,vento:7,fonte:{temp:'modelo',umidade:'modelo',vento:'manual'}},
  inicio:{ts:1000000,data:'2026-12-26',hora:'16:50',clima:cl(33.1)}, fim:{ts:4000000,data:'2026-12-26',hora:'17:40',clima:cl(32)},
  pos:{data:'2026-12-26',hora:'16:50',horas:48,chuvaMm:18,choveu:true,primeiraChuvaHoras:3,horaConhecida:true,completa:true,coberturaPct:100,fonte:'ecowitt-historico'},
  carimbo:{ts:1,data:'26/12/2026, 17:00',dataEvento:'2026-12-26',horaEvento:'16:50',clima:Object.assign({data:'2026-12-26'},cl(33.1))}};
await estudo([base]); const nuvem=JSON.parse(JSON.stringify(ap())); rede.ligada=false;
await corrige(); poe('aeData','2026-12-10'); await espera(); await salva();
let a=ap(); c=a.carimbo;
ck(c.dataEvento==='2026-12-10'&&!c.clima&&c.climaPendente===true,'o clima fica pendente, não o do dia antigo',c);
ck(c.climasAnteriores&&c.climasAnteriores[0].temp===33.1,'a leitura antiga vai para o histórico');
ck(a.inicio.clima.temp==null&&a.fim.clima.temp==null,'início e fim também não guardam o clima do dia antigo',[a.inicio.clima,a.fim.clima]);
ck(a.condicoes.temp==null&&a.condicoes.vento===7&&a.condicoes.fonte.vento==='manual','o automático sai e o vento digitado à mão fica',a.condicoes);
ck(!(a.pos)&&a.posAnteriores&&a.posAnteriores[0].chuvaMm===18,'a chuva lida para a data antiga vai para o histórico',a.pos);
ck(/Clima pendente/.test($('sdOvl').textContent),'a ficha diz que o clima está pendente');
let m=w._mergeAplicacao(JSON.parse(JSON.stringify(a)),Object.assign(nuvem,{_ts:1}));
ck(!m.carimbo.clima&&m.carimbo.climaPendente===true,'a mescla com a nuvem não traz de volta o clima do dia antigo',m.carimbo.clima);

console.log('A rede volta');
w.climaBuscarPendentes(); await espera(); ck(ap().carimbo.climaPendente===true,'falhou de novo: segue pendente');
rede.ligada=true; w.eval('_climaTentou={}'); w.climaBuscarPendentes(); await espera();
a=ap(); c=a.carimbo;
ck(c.clima&&num(c.clima.temp)===10.17&&!('climaPendente' in c),'busca sozinha o clima do dia e da hora certos',c.clima);
ck(num(a.inicio.clima.temp)===10.17&&!a.inicio.clima.pendente&&num(a.fim.clima.temp)===10.18,'no início e no fim também, cada um na sua hora',[a.inicio.clima,a.fim.clima]);
ck(a.condicoes.vento===7,'o digitado à mão continua');
m=w._mergeAplicacao(JSON.parse(JSON.stringify(a)),Object.assign(JSON.parse(JSON.stringify(a)),{_ts:1,carimbo:Object.assign({},c,{clima:null,climaPendente:true})}));
ck(num(m.carimbo.clima.temp)===10.17&&!m.carimbo.climaPendente,'a cópia antiga da nuvem não devolve a pendência',m.carimbo);

console.log('Salvar de novo também busca');
await estudo([base]); rede.ligada=false; await corrige(); poe('aeData','2026-12-10'); await espera(); await salva();
rede.ligada=true; await corrige(); await salva();
ck(ap().carimbo.clima&&num(ap().carimbo.clima.temp)===10.17&&num(ap().condicoes.temp)===10.2,'sem mudar a data, o que faltava entra',[ap().carimbo.clima,ap().condicoes]);

console.log('Duas correções seguidas: vale a última');
await estudo([base]); const fila=[]; const real=w._carimboClima; w._carimboClima=(q,d,h,cb)=>{ if(typeof d==='string') fila.push([d,cb]); else (typeof d==='function'?d:cb)(null); };
w._recarimbaEvento(Q,'z','a','apl','2026-12-10','16:50'); w._recarimbaEvento(Q,'z','a','apl','2026-12-12','16:50');
fila.filter(x=>x[0]==='2026-12-12').forEach(x=>x[1]({temp:12})); fila.filter(x=>x[0]==='2026-12-10').forEach(x=>x[1]({temp:10}));
ck(ap().carimbo.clima&&ap().carimbo.clima.temp===12,'a resposta atrasada da data anterior é descartada',ap().carimbo.clima); w._carimboClima=real;

console.log('Pluviômetro anotado pela pessoa');
await estudo([Object.assign({},base,{pos:Object.assign({},base.pos,{fonte:'pluviometro',manual:true})})]);
await corrige(); poe('aeData','2026-12-10'); await espera(); await salva();
ck(ap().pos&&ap().pos.chuvaMm===18,'a leitura anotada fica');
ck(/Leitura feita para 26\/12\/2026 às 16:50/.test($('sdOvl').textContent),'com o aviso da data para a qual foi feita');

console.log('Registro antigo não é recalculado');
const velho={id:'v',data:'2026-12-20',hora:'07:00',condicoes:{temp:33.1,umidade:35,vento:14,fonte:{temp:'modelo',umidade:'modelo',vento:'modelo'}},
  carimbo:{ts:1,data:'x',dataEvento:'2026-12-20',horaEvento:'07:00',clima:cl(33.1)}};
await estudo([velho]); await corrige(); poe('aeObs','corrige só a observação'); await salva();
ck(ap().carimbo.clima.temp===33.1&&ap().condicoes.temp===33.1,'corrigir só a observação não troca o clima gravado',[ap().carimbo.clima,ap().condicoes]);
const semEvento={ts:1,data:'x',clima:cl(33.1)};
await estudo([Object.assign({},velho,{carimbo:semEvento})]); await corrige(); poe('aeObs','x'); await salva();
ck(ap().carimbo.clima&&ap().carimbo.clima.temp===33.1,'nem o do carimbo antigo, sem a data do evento',ap().carimbo);
await estudo([Object.assign({},velho,{carimbo:semEvento})]); rede.ligada=false; await corrige(); poe('aeData','2026-12-10'); await espera(); await salva();
ck(!ap().carimbo.clima&&ap().carimbo.climaPendente===true,'mas corrigir a data dele deixa o clima pendente',ap().carimbo);
await estudo([Object.assign({},velho,{carimbo:Object.assign({},velho.carimbo,{clima:null})})]); rede.urls.length=0;
ck(w.climaBuscarPendentes()===0&&!ap().carimbo.clima,'registro antigo sem clima não é buscado sozinho');
await estudo([Object.assign({},velho,{carimbo:Object.assign({},velho.carimbo,{clima:null,climaPendente:true})})],{finalizacao:{em:1,por:'x'}}); w.eval('_climaTentou={}');
ck(w.climaBuscarPendentes()===0,'estudo finalizado não recebe clima novo');

console.log('\n'+ok+' ok, '+falha+' falha(s)');
process.exit(falha?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
