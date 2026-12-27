'use strict';
/* Planilha de verdade nos testes: exporta pela função do app, grava em disco,
 * relê com o SheetJS e importa pelo mesmo caminho da tela (arquivo → prévia →
 * Criar, ou o botão do cadastro). Dados fictícios. */
const fs=require('fs'),os=require('os'),path=require('path'),vm=require('vm');
const XLSX=require('../vendor/xlsx.full.min.js');
const J=x=>JSON.parse(JSON.stringify(x));
exports.XLSX=XLSX; exports.J=J;
exports.pasta=fs.mkdtempSync(path.join(os.tmpdir(),'agracta-planilha-'));
process.on('exit',()=>{try{fs.rmSync(exports.pasta,{recursive:true,force:true});}catch(e){}});
exports.novo=function(estudos,opt){
  const c=require('./state-harness.cjs').createContext(Object.assign({indexedDB:{open(){return {};}}},opt||{}));
  const els={}; c.__els=els; c.avisos=[]; c.toasts=[]; c.alertas=[]; c.copiado='';
  c.document.getElementById=id=>els[id]||null;
  c.alert=m=>c.alertas.push(String(m)); c.confirm=()=>true;
  c.FileReader=function(){ this.readAsArrayBuffer=f=>{ this.result=f.dados; this.onload({target:{result:f.dados}}); }; this.readAsText=f=>{ this.result=f.texto; this.onload({target:{result:f.texto}}); }; };
  c.setTimeout=(f,ms)=>{ if(!(ms>200)) f(); return 0; };
  for(const f of ['eventos-core','assinatura-core','arm-core']) vm.runInContext(fs.readFileSync(path.join(__dirname,'../vendor/'+f+'.js'),'utf8'),c);
  c.XLSX=XLSX; c.__salvo=null; c.Uint8Array=Uint8Array; c.TextDecoder=TextDecoder;
  XLSX.writeFile=(wb,nome,o)=>{ c.__salvo=path.join(exports.pasta,Date.now()+'-'+Math.random().toString(36).slice(2)+'-'+nome); fs.writeFileSync(c.__salvo,XLSX.write(wb,Object.assign({},o,{type:'buffer'}))); };
  c.fetch=u=>Promise.resolve({ok:true,arrayBuffer:()=>Promise.resolve(fs.readFileSync(path.join(__dirname,'..',u)))});
  c._libXLSX=()=>Promise.resolve(XLSX); c._bioestatEnsureStudy=()=>{}; c._stxToast=t=>c.toasts.push(String(t)); c._avisoApp=(t,x)=>c.avisos.push(t+'\n'+x);
  c._stxCopy=t=>{ c.copiado=t; return Promise.resolve(true); };
  for(const f of ['render','renderLeg','updateAgendaBadge','openStudyDetail','renderStudyEditModal','save','_calcCss','quadraCenter']) c[f]=()=>null;
  c.__d={Q1:{cultura:'Soja',estudos:estudos||[]}};
  vm.runInContext("data=__d;QNOME={Q1:'Q1'};QLOCAL={};LOCAIS={};",c);
  return c;
};
/* Baixa pela função do app e devolve o caminho do arquivo. */
exports.baixar=async function(c,fn,sid){ c.__salvo=null; await c[fn||'downloadStudyWorkbook']('Q1',sid||'S1'); if(!c.__salvo) throw new Error('não baixou: '+c.alertas.join(' | ')); return c.__salvo; };
exports.ler=arq=>XLSX.read(fs.readFileSync(arq),{type:'buffer'});
exports.gravar=function(aoa,nome){ const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(aoa),'P'); const f=path.join(exports.pasta,nome||('p'+Math.random().toString(36).slice(2)+'.xlsx')); fs.writeFileSync(f,XLSX.write(wb,{type:'buffer',bookType:'xlsx'})); return f; };
const arquivo=arq=>{ const b=fs.readFileSync(arq); return {name:path.basename(arq),dados:b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}; };
/* Quadra > Planilha > arquivo (ou texto colado) > Criar estudo. */
exports.importar=function(c,arq,texto){
  c.__els.impPreview={innerHTML:''}; c.__els.impQuadra={value:'Q1'}; c.__els.impNovaQuadra={value:''}; c.__els.impText={value:texto||''};
  if(texto!=null) c._impAnalyze(); else c._impLerArquivo(arquivo(arq));
  const previa=c.__els.impPreview.innerHTML.replace(/<[^>]+>/g,' ').replace(/&quot;/g,'"');
  c._impCriar();
  const l=c.__d.Q1.estudos;
  return {previa,estudo:l[l.length-1],avisos:c.avisos.slice(),alertas:c.alertas.slice()};
};
/* Editar estudo > Protocolo da planilha. Devolve o estudo em edição. */
exports.noCadastro=function(c,estudo,arq){
  c.__w=c.normalizeStudy(J(estudo)); vm.runInContext("workingStudy=__w;curV='Q1';curSid=__w.id;",c);
  c._importStudyProtocolLer({value:''},arquivo(arq));
  return vm.runInContext('workingStudy',c);
};
exports.estudo=function(o){
  o=o||{}; const nt=o.nt||4,nr=o.nr||4,V=o.vars||['Severidade'];
  const s=Object.assign({id:'S1',codigo:'EST-1',cultura:'Soja',alvo:'Ferrugem',objetivo:'Ida e volta',numRepeticoes:nr,desenho:'dbc',delineamento:'DBC',dataInicio:'2026-11-01',numAplicacoes:2,intervaloDias:14,doseUnidade:'L/ha',testemunha:'T1',tratamentos:[],aplicacoes:[{id:'p1',data:'2026-11-01'}],avaliacoes:[],audit:[]},o.s||{});
  for(let i=1;i<=nt;i++) s.tratamentos.push({id:'T'+i,produto:i===1?'Testemunha':'Produto '+i,testemunha:i===1,dose:i===1?'':(o.doses?o.doses[i-1]:'0,5'),volume:i===1?'':'150'});
  const a={id:'A1',data:'2026-11-08',variaveis:V.slice(),tipos:{},varcfg:{},notas:{},bruto:{}};
  for(let i=1;i<=nt;i++) for(let r=1;r<=nr;r++){ const n={}; V.forEach((v,j)=>{ n[v]=String(o.val?o.val(i,r,v):i*10+r+j); }); a.notas['T'+i+'R'+r]=n; }
  s.avaliacoes.push(a); return s;
};
exports.notas=function(s){ const o={}; (s.avaliacoes||[]).forEach(a=>Object.keys(a.notas||{}).forEach(k=>Object.keys(a.notas[k]).forEach(v=>{ const x=a.notas[k][v]; if(x!==''&&x!=null) o[a.data+'|'+k+'|'+v]=Number(String(x).replace(',','.')); }))); return o; };
