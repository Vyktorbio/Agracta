/* AGRACTA — SORTEIO DAS PARCELAS E DELINEAMENTO
 *
 * Tirado do app.js na versão 506, sem mudar o corpo de nenhuma função.
 * Aqui moram os modelos padrão de randomização (da planilha
 * Randomizacoes_ordem_final.xlsx), as letras e códigos de campo das
 * repetições (9B), o que falta para o delineamento existir, o quadrado
 * latino e a parcela subdividida, a conferência da ordem contra o
 * delineamento, o sorteio com semente, o texto da randomização (ida e
 * volta), as opções da biblioteca de randomizações salvas e as linhas de
 * parcela que a avaliação usa (_avRowsForStudy, _avNota, _avStudy).
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções, as letras e os
 * modelos; não lê o aparelho nem a nuvem.
 */
/* Modelos padrao importados de Randomizacoes_ordem_final.xlsx.
   Cada token e tratamento+repeticao de campo (ex.: 9B). T2 e T15 tinham uma
   duplicidade obvia na planilha; aqui ficam corrigidos para manter 1 vez/trat/rep. */
var REP_LETTERS='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
var RANDOMIZACAO_MODELOS={
  2:'1A 2A 1B 2B 1C 2C 1D 2D'.split(' '),
  3:'1A 2A 3A 2B 1B 3B 2C 3C 1C 2D 1D 3D'.split(' '),
  4:'1A 2A 3A 4A 3B 1B 4B 2B 3C 1C 4C 2C 1D 2D 3D 4D'.split(' '),
  5:'1A 2A 3A 4A 5A 1B 3B 5B 4B 2B 3C 5C 2C 1C 4C 2D 5D 1D 3D 4D'.split(' '),
  6:'1A 2A 3A 4A 5A 6A 1B 2B 3B 6B 4B 5B 6C 2C 4C 1C 3C 5C 2D 4D 6D 1D 5D 3D'.split(' '),
  7:'1A 2A 3A 4A 5A 6A 7A 2B 3B 1B 7B 5B 6B 4B 7C 3C 6C 2C 4C 5C 1C 3D 7D 6D 1D 4D 5D 2D'.split(' '),
  8:'1A 2A 3A 4A 5A 6A 7A 8A 1B 3B 4B 7B 5B 2B 6B 8B 3C 5C 1C 7C 2C 8C 6C 4C 2D 5D 3D 1D 8D 6D 4D 7D'.split(' '),
  9:'1A 2A 3A 4A 5A 6A 7A 8A 9A 2B 5B 1B 9B 6B 3B 8B 4B 7B 8C 6C 1C 9C 4C 2C 5C 3C 7C 1D 6D 4D 8D 3D 7D 2D 9D 5D'.split(' '),
  10:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 4B 2B 5B 3B 1B 9B 6B 8B 10B 7B 8C 6C 4C 7C 2C 10C 5C 9C 3C 1C 6D 7D 2D 4D 8D 1D 10D 5D 3D 9D'.split(' '),
  11:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 4B 2B 7B 11B 3B 9B 1B 10B 5B 8B 6B 10C 7C 4C 11C 8C 2C 5C 1C 6C 3C 9C 5D 1D 8D 4D 6D 10D 3D 7D 2D 11D 9D'.split(' '),
  12:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 12A 3B 4B 9B 1B 11B 2B 7B 12B 8B 5B 10B 6B 7C 4C 9C 11C 1C 10C 5C 3C 12C 6C 8C 2C 5D 1D 7D 4D 6D 10D 2D 9D 3D 12D 8D 11D'.split(' '),
  13:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 12A 13A 2B 5B 7B 11B 3B 1B 12B 4B 8B 10B 13B 9B 6B 10C 7C 11C 1C 3C 13C 5C 12C 6C 2C 9C 4C 8C 3D 10D 6D 1D 13D 7D 4D 2D 11D 9D 5D 8D 12D'.split(' '),
  14:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 12A 13A 14A 1B 7B 9B 6B 4B 13B 3B 10B 14B 2B 11B 8B 12B 5B 10C 6C 13C 1C 11C 4C 9C 7C 12C 14C 3C 8C 5C 2C 10D 6D 11D 4D 1D 5D 2D 12D 13D 3D 8D 14D 7D 9D'.split(' '),
  15:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 12A 13A 14A 15A 5B 8B 4B 1B 13B 7B 14B 3B 15B 10B 2B 11B 9B 12B 6B 15C 5C 10C 8C 14C 9C 13C 1C 3C 2C 4C 7C 12C 6C 11C 10D 3D 9D 2D 8D 5D 15D 6D 11D 4D 12D 1D 14D 7D 13D'.split(' '),
  16:'1A 2A 3A 4A 5A 6A 7A 8A 9A 10A 11A 12A 13A 14A 15A 16A 8B 6B 11B 3B 16B 1B 2B 5B 4B 12B 14B 9B 15B 13B 7B 10B 14C 9C 11C 6C 16C 2C 10C 1C 3C 15C 8C 13C 7C 5C 12C 4C 10D 1D 9D 2D 6D 14D 7D 4D 15D 3D 13D 11D 16D 12D 5D 8D'.split(' ')
};
function _repLetter(rep){
  rep=Math.max(1,parseInt(rep)||1);
  var s='', n=rep;
  while(n>0){ n--; s=REP_LETTERS[n%26]+s; n=Math.floor(n/26); }
  return s||'A';
}
function _repDisplay(rep){ return _repLetter(rep).toLowerCase(); }
function _repIndex(label){
  var s=String(label||'').toUpperCase(), n=0;
  for(var i=0;i<s.length;i++){ var p=REP_LETTERS.indexOf(s[i]); if(p<0)return 0; n=n*26+p+1; }
  return n;
}
function _parseCampoCode(tok){
  var m=String(tok||'').trim().toUpperCase().match(/^(\d+)\s*([A-Z]+)$/);
  return m?{tratNum:parseInt(m[1]),rep:_repIndex(m[2]),repLabel:m[2]}:null;
}
function _campoCode(tratNum,rep){ return String(tratNum)+_repLetter(rep); }
/* O NOME DA PARCELA NA TELA: "T3d", com o número do campo ao lado quando há
   (escolha do Victor, 27/12: um nome só, em todo lugar). "T3d (3D)", "T3d (104)".
   A chave gravada (T3R4), o croqui e as planilhas não mudam. */
function _parcelaNome(r){
  if(!r) return '';
  /* O número ao lado é o rótulo do campo, o mesmo do croqui e da estaca
     ("T1a (1A)"); sem ele, o número da parcela (N6). */
  var t=String(r.tratId||'')+_repDisplay(r.rep), f=String(r.campo||r.parcela||'');
  return (f && f.toLowerCase()!==t.toLowerCase())?(t+' ('+f+')'):t;
}
function _studyProtocolKey(s){
  s=normalizeStudy(s);
  var k=(s.tratamentos||[]).map(function(t){return t.id;}).join(',')+'|rep='+Math.max(1,parseInt(s.numRepeticoes)||1);
  /* Só os delineamentos novos ganham sufixo: a chave dos estudos DBC/DIC
     existentes (e das randomizações salvas na biblioteca) não muda. */
  if(s.desenho==='dql') k+='|dql';
  if(s.desenho==='subdividida') k+='|sub='+(s.tratamentos||[]).map(function(t){ return (t.nivelA||'')+'/'+(t.nivelB||''); }).join(',');
  return k;
}
/* ===== QUADRADO LATINO E PARCELA SUBDIVIDIDA ===============================
   Quadrado latino (DQL): t tratamentos em t linhas × t colunas; cada
   tratamento uma vez em cada linha e uma vez em cada coluna. No app a linha é
   a repetição (rep) e a coluna vai em colQL. O sorteio parte do quadrado
   cíclico e embaralha linhas, colunas e tratamentos (como o design.lsd do
   agricolae).
   Parcela subdividida (DBC): em cada bloco, sorteia-se a ordem das parcelas
   principais (níveis de A) e, dentro de cada uma, a ordem das subparcelas
   (níveis de B). As subparcelas de uma parcela principal ficam juntas. */
function _niveisSub(s){
  var A=[],B=[];
  (s.tratamentos||[]).forEach(function(t){ if(!t||!t.id) return;
    if(t.nivelA && A.indexOf(t.nivelA)<0) A.push(t.nivelA);
    if(t.nivelB && B.indexOf(t.nivelB)<0) B.push(t.nivelB); });
  return {A:A,B:B};
}
/* O que falta para o delineamento existir. '' = pronto. */
function delineamentoPendencia(s){
  s=normalizeStudy(s);
  var ts=(s.tratamentos||[]).filter(function(t){ return t&&t.id; });
  if(s.desenho==='dql'){
    if(s.randomizacao&&s.randomizacao.semCroqui) return 'Falta a ordem das parcelas do quadrado latino. Cole em Randomização a ordem instalada no campo.';
    if(ts.length<3) return 'O quadrado latino precisa de ao menos 3 tratamentos.';
    if(ts.length>12) return 'Quadrado latino com mais de 12 tratamentos fica grande demais para o campo ('+ts.length+'×'+ts.length+' parcelas).';
    return '';
  }
  if(s.desenho==='subdividida'){
    var semNivel=ts.filter(function(t){ return !t.nivelA||!t.nivelB; }).map(function(t){ return t.id; });
    if(semNivel.length) return 'Falta o nível de '+s.fatoresSub.a+' ou de '+s.fatoresSub.b+' em '+semNivel.join(', ')+'.';
    var nv=_niveisSub(s), vistos={}, dup=[];
    if(nv.A.length<2||nv.B.length<2) return 'Cada fator precisa de ao menos 2 níveis.';
    ts.forEach(function(t){ var k=t.nivelA+'\u0000'+t.nivelB; if(vistos[k]) dup.push(t.id); vistos[k]=1; });
    if(dup.length) return 'Combinação repetida de níveis em '+dup.join(', ')+'.';
    if(ts.length!==nv.A.length*nv.B.length) return 'Faltam combinações: com '+nv.A.length+' níveis de '+s.fatoresSub.a+' e '+nv.B.length+' de '+s.fatoresSub.b+' são '+(nv.A.length*nv.B.length)+' tratamentos; há '+ts.length+'.';
    if(Math.max(1,parseInt(s.numRepeticoes)||1)<2) return 'A parcela subdividida precisa de ao menos 2 blocos.';
    return '';
  }
  return '';
}
/* Confere a ordem contra o delineamento. '' = vale. */
function _rzConfereDesenho(s,ordem){
  if(s.desenho==='dql'){
    var t=(s.tratamentos||[]).length, porLinha={}, porCol={};
    for(var i=0;i<ordem.length;i++){
      var p=ordem[i], c=parseInt(p.colQL), r=parseInt(p.rep);
      if(!(c>=1&&c<=t)) return 'Falta a coluna do quadrado latino em '+(p.campo||p.tratId)+'.';
      var kl=r+'|'+c; if(porLinha[kl]) return 'Duas parcelas na mesma linha e coluna ('+kl+').'; porLinha[kl]=1;
      var kc=c+'|'+p.tratId; if(porCol[kc]) return p.tratId+' aparece duas vezes na coluna '+c+'. No quadrado latino cada tratamento entra uma vez em cada coluna.'; porCol[kc]=1;
    }
    return '';
  }
  if(s.desenho==='subdividida'){
    var nivelA={}; (s.tratamentos||[]).forEach(function(t){ if(t) nivelA[t.id]=t.nivelA; });
    var reps=Math.max(1,parseInt(s.numRepeticoes)||1);
    for(var r2=1;r2<=reps;r2++){
      var seq=ordem.filter(function(p){ return parseInt(p.rep)===r2; }).sort(function(a,b){ return a.parcela-b.parcela; }).map(function(p){ return nivelA[p.tratId]; });
      var fechados={};
      for(var k=0;k<seq.length;k++){
        if(k>0 && seq[k]!==seq[k-1]){ fechados[seq[k-1]]=1; if(fechados[seq[k]]) return 'No bloco '+r2+' as subparcelas de '+seq[k]+' estão separadas. Na parcela subdividida elas ficam juntas, dentro da parcela principal.'; }
      }
    }
    return '';
  }
  return '';
}
/* SORTEIO COM SEMENTE INDEPENDENTE (rodada da 4.7.8). Os sorteios do quadrado
   latino e da subdividida usavam sementes vizinhas (base+101, base+202…, ou
   base + bloco×7919) no mesmo gerador xorshift, que mistura mal sementes
   próximas: os primeiros números saíam quase iguais. Na subdividida 4×4 os
   blocos alternavam T1–T4 e T4–T1, e em 4.000 estudos só 12 das 64 ordens
   possíveis de dois blocos apareciam. Aqui cada sorteio tem a sua chave, a
   chave passa por um hash, e o gerador (mulberry32) espalha bem a semente.
   O DBC e o DIC continuam com o gerador de antes: as randomizações já
   geradas para eles não mudam. */
function _rndSemente(chave){
  var a=_hashSeed(String(chave))>>>0;
  return function(){
    a=(a+0x6D2B79F5)>>>0; var t=a;
    t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
function _embaralhar(arr,chave){
  var a=arr.slice(), rnd=_rndSemente(chave);
  for(var i=a.length-1;i>0;i--){ var j=Math.floor(rnd()*(i+1)), t=a[i]; a[i]=a[j]; a[j]=t; }
  return a;
}
function _rzDQL(s,ids,base){
  var t=ids.length, idx=[]; for(var i=0;i<t;i++) idx.push(i);
  var rp=_embaralhar(idx,base+'|dql|linhas'), cp=_embaralhar(idx,base+'|dql|colunas'), sp=_embaralhar(idx,base+'|dql|tratamentos'), ordem=[], parcela=1;
  for(var r=0;r<t;r++) for(var c=0;c<t;c++){
    var tn=sp[(rp[r]+cp[c])%t]+1;
    ordem.push({parcela:parcela++,tratId:ids[tn-1],tratNum:tn,rep:r+1,repLabel:_repLetter(r+1),campo:_campoCode(tn,r+1),colQL:c+1});
  }
  return ordem;
}
function _rzSubdividida(s,ids,reps,base){
  var nv=_niveisSub(s), byA={}, ordem=[], parcela=1;
  (s.tratamentos||[]).forEach(function(t){ if(t&&t.id){ (byA[t.nivelA]=byA[t.nivelA]||[]).push(t.id); } });
  for(var r=1;r<=reps;r++){
    _embaralhar(nv.A,base+'|sub|bloco'+r).forEach(function(a,ia){
      _embaralhar(byA[a]||[],base+'|sub|bloco'+r+'|principal|'+a).forEach(function(tid){
        var tn=ids.indexOf(tid)+1;
        ordem.push({parcela:parcela++,tratId:tid,tratNum:tn,rep:r,repLabel:_repLetter(r),campo:_campoCode(tn,r),parcelaPrincipal:ia+1});
      });
    });
  }
  return ordem;
}
function _randomizacaoValida(ordem,nTrat,reps){
  if(!ordem||ordem.length!==nTrat*reps)return false;
  for(var r=1;r<=reps;r++){
    var seen={};
    ordem.forEach(function(p){ if(parseInt(p.rep)===r) seen[p.tratNum||0]=(seen[p.tratNum||0]||0)+1; });
    for(var t=1;t<=nTrat;t++){ if(seen[t]!==1)return false; }
  }
  return true;
}
function _modeloRandomizacao(s,ids,reps){
  var tokens=RANDOMIZACAO_MODELOS[ids.length];
  if(!tokens)return null;
  var ordem=[], parcela=1, ok=true;
  tokens.forEach(function(tok){
    if(!ok)return;
    var p=_parseCampoCode(tok);
    if(!p||p.tratNum<1||p.tratNum>ids.length){ ok=false; return; }
    if(p.rep<=reps){
      ordem.push({parcela:parcela++,tratId:ids[p.tratNum-1],tratNum:p.tratNum,rep:p.rep,repLabel:_repLetter(p.rep),campo:_campoCode(p.tratNum,p.rep)});
    }
  });
  if(!ok||!_randomizacaoValida(ordem,ids.length,reps))return null;
  return {key:_studyProtocolKey(s),ordem:ordem,geradaEm:todayISO(),modelo:'planilha',nome:'T'+ids.length,reps:'A-'+_repLetter(reps)};
}
function _hashSeed(str){
  var h=2166136261>>>0;
  for(var i=0;i<String(str).length;i++){ h^=String(str).charCodeAt(i); h=Math.imul(h,16777619)>>>0; }
  return h||123456789;
}
function _seedRand(seed){
  var x=seed>>>0;
  return function(){ x^=x<<13; x^=x>>>17; x^=x<<5; return ((x>>>0)/4294967296); };
}
function _shuffleCopy(arr,seed){
  var a=arr.slice(), rnd=_seedRand(seed);
  for(var i=a.length-1;i>0;i--){ var j=Math.floor(rnd()*(i+1)), t=a[i]; a[i]=a[j]; a[j]=t; }
  return a;
}
function buildRandomizacao(s){
  s=normalizeStudy(s);
  var ids=(s.tratamentos||[]).map(function(t){return t.id;});
  var reps=Math.max(1,parseInt(s.numRepeticoes)||1), ordem=[], parcela=1;
  if((s.desenho==='dql'||s.desenho==='subdividida') && !delineamentoPendencia(s)){
    var _b=_hashSeed((s.id||'estudo')+'|'+_studyProtocolKey(s));
    /* `semente` e `gerador` ficam registrados: com eles e a lista de
       tratamentos, qualquer pessoa refaz o mesmo sorteio. */
    return {key:_studyProtocolKey(s),ordem:(s.desenho==='dql'?_rzDQL(s,ids,_b):_rzSubdividida(s,ids,reps,_b)),geradaEm:todayISO(),modelo:'gerada',desenho:s.desenho,semente:_b,gerador:'mulberry32/fnv1a-v2'};
  }
  var modelo=(s.desenho==='dql'||s.desenho==='subdividida')?null:_modeloRandomizacao(s,ids,reps);
  if(modelo) return modelo;
  var base=_hashSeed((s.id||'estudo')+'|'+_studyProtocolKey(s));
  for(var r=1;r<=reps;r++){
    _shuffleCopy(ids,base+r*9973).forEach(function(tid){
      var tratNum=ids.indexOf(tid)+1;
      ordem.push({parcela:parcela++,tratId:tid,tratNum:tratNum,rep:r,repLabel:_repLetter(r),campo:_campoCode(tratNum,r)});
    });
  }
  return {key:_studyProtocolKey(s),ordem:ordem,geradaEm:todayISO(),modelo:'gerada'};
}
/* DEPOIS DA EXECUÇÃO, A ORDEM DAS PARCELAS É FATO DE CAMPO. Incluir ou tirar
   um tratamento, ou mudar o número de repetições, trocava a chave e o app
   sorteava tudo de novo em silêncio: o croqui instalado e os números das
   parcelas mudavam sem trilha, justo o que o interruptor e a janela do sorteio
   já recusavam (revisão 20/12). Agora, com aplicação ou leitura registrada, as
   parcelas que existem ficam onde estão; as novas entram no fim, e a trilha
   registra o ajuste. */
function _rzAjustarAposExecucao(s, antiga, key, reps){
  var ts=s.tratamentos||[], ids=ts.map(function(t){ return t.id; });
  var tem={}, maxP=parseInt(antiga.maiorParcela)||0, ordem=[], fora=0;
  /* O número do código de campo (o 4 de "4A") é o da estaca, não o do
     tratamento: depois que um tratamento sai, o T3 pode estar na 4A. */
  var maxC=parseInt(antiga.maiorCampo)||0, numCampo={};
  antiga.ordem.forEach(function(p){
    if(!p) return;
    var rep=parseInt(p.rep)||1, nc=parseInt(p.campo,10)||p.tratNum||0;
    if(nc>maxC) maxC=nc;
    if(numCampo[p.tratId]===undefined && nc) numCampo[p.tratId]=nc;
    if(ids.indexOf(p.tratId)<0 || rep>reps){ fora++; return; }
    ordem.push(p); tem[p.tratId+'R'+rep]=1;
    if((parseInt(p.parcela)||0)>maxP) maxP=parseInt(p.parcela)||0;
  });
  var novas=[];
  ts.forEach(function(t,i){
    for(var r=1;r<=reps;r++){
      if(tem[t.id+'R'+r]) continue;
      var p={parcela:++maxP,tratId:t.id,tratNum:i+1,rep:r,repLabel:_repLetter(r),campo:_campoCode(numCampo[t.id]||(numCampo[t.id]=++maxC),r)};
      ordem.push(p); novas.push(t.id+_repDisplay(r));
    }
  });
  var rz=Object.assign({},antiga,{key:key,ordem:ordem});
  try{
    logStudyAuditInObject(s,'Randomização','Ordem das parcelas mantida depois da execução (mudou a lista de tratamentos ou de repetições): '+
      (novas.length?('parcelas novas no fim: '+novas.join(', ')):'nenhuma parcela nova')+(fora?('; '+fora+' parcela(s) de tratamento ou repetição que saiu'):'')+'.',
      {mudancas:[{campo:'Chave da randomização',de:String(antiga.key||''),para:key}]});
  }catch(e){}
  return rz;
}
/* A chave só guarda a lista de ids. Tirar o T2 e incluir outro no mesmo salvar
   volta à lista T1…T4: a chave fica igual e o tratamento novo ficava sem
   parcela. Aqui se confere parcela por parcela. */
function _rzFaltaParcela(s, reps){
  var tem={}, falta=false;
  ((s.randomizacao&&s.randomizacao.ordem)||[]).forEach(function(p){ if(p) tem[p.tratId+'R'+(parseInt(p.rep)||1)]=1; });
  (s.tratamentos||[]).forEach(function(t){ for(var r=1;r<=reps;r++) if(t&&!tem[t.id+'R'+r]) falta=true; });
  return falta;
}
/* ESTUDO QUE CHEGOU PRONTO (planilha com nota): a ordem do campo existe, mas não
   veio. As parcelas ficam na ordem do cadastro, com a marca de que falta a
   verdadeira. Um sorteio daqui entraria na análise do quadrado latino com
   colunas inventadas. */
function _rzSemCroqui(s){
  s=normalizeStudy(s);
  var ordem=[], reps=Math.max(1,parseInt(s.numRepeticoes)||1), n=0;
  for(var r=1;r<=reps;r++) (s.tratamentos||[]).forEach(function(t,i){
    ordem.push({parcela:++n,tratId:t.id,tratNum:i+1,rep:r,repLabel:_repLetter(r),campo:_campoCode(i+1,r)}); });
  return {key:_studyProtocolKey(s),ordem:ordem,geradaEm:todayISO(),modelo:'importada',semCroqui:true};
}
/* conferir: só ao salvar o cadastro. Abrir um estudo não refaz sorteio gravado. */
function ensureStudyRandomizacao(s, conferir){
  s=normalizeStudy(s);
  var key=_studyProtocolKey(s), reps=Math.max(1,parseInt(s.numRepeticoes)||1), falta=conferir===true && _rzFaltaParcela(s,reps);
  if(s.randomizacao && Array.isArray(s.randomizacao.ordem) && s.randomizacao.ordem.length &&
     typeof _rzExecucaoRegistrada==='function' && _rzExecucaoRegistrada(s)){
    if(s.randomizacao.key!==key || falta) s.randomizacao=_rzAjustarAposExecucao(s, s.randomizacao, key, reps);
    return s.randomizacao;
  }
  var novo=(s.desenho==='dql'||s.desenho==='subdividida');
  var hasModelo=!novo && !!RANDOMIZACAO_MODELOS[(s.tratamentos||[]).length] && reps<=4;
  if(!s.randomizacao || falta || s.randomizacao.key!==key || !Array.isArray(s.randomizacao.ordem) || (hasModelo && !s.randomizacao.manual && s.randomizacao.modelo!=='planilha')
     || (novo && !delineamentoPendencia(s) && _rzConfereDesenho(s,s.randomizacao.ordem))){
    s.randomizacao=buildRandomizacao(s);
  }
  return s.randomizacao;
}
function randomizacaoToText(s){
  s=normalizeStudy(s); var rz=ensureStudyRandomizacao(s), reps=Math.max(1,parseInt(s.numRepeticoes)||1), ids=(s.tratamentos||[]).map(function(t){return t.id;}), lines=[];
  if(rz.textoManual) return rz.textoManual;
  for(var r=1;r<=reps;r++){
    var a=rz.ordem.filter(function(p){return parseInt(p.rep)===r;}).sort(function(a,b){return a.parcela-b.parcela;}).map(function(p){
      if(rz.modelo==='planilha'||p.campo){
        var tn=p.tratNum||ids.indexOf(p.tratId)+1;
        return p.campo||_campoCode(tn,p.rep);
      }
      return p.tratId;
    });
    lines.push(a.join(' '));
  }
  return lines.join('\n');
}
function parseRandomizacaoText(s,text){
  var r=_parseRandomizacaoTextBase(s,text);
  s=normalizeStudy(s);
  if(!r.ok || (s.desenho!=='dql' && s.desenho!=='subdividida')) return r;
  var pend=delineamentoPendencia(Object.assign({},s,{randomizacao:null})); if(pend) return {ok:false,msg:pend};
  /* Quadrado latino: em cada linha (repetição), a posição é a coluna. */
  if(s.desenho==='dql'){
    var pos={};
    r.randomizacao.ordem.slice().sort(function(a,b){ return a.parcela-b.parcela; }).forEach(function(p){
      pos[p.rep]=(pos[p.rep]||0)+1; p.colQL=pos[p.rep]; });
  }
  var erro=_rzConfereDesenho(s,r.randomizacao.ordem);
  if(erro) return {ok:false,msg:erro};
  r.randomizacao.desenho=s.desenho;
  return r;
}
function _parseRandomizacaoTextBase(s,text){
  s=normalizeStudy(s);
  var ids=(s.tratamentos||[]).map(function(t){return t.id;}), idSet={}, reps=Math.max(1,parseInt(s.numRepeticoes)||1), total=ids.length*reps;
  ids.forEach(function(id){ idSet[id.toUpperCase()]=id; });
  if(!ids.length) return {ok:false,msg:'Cadastre os tratamentos antes.'};
  var raw=String(text||'').trim(), campoTokens=raw.toUpperCase().match(/\b\d+\s*[A-Z]+\b/g)||[];
  if(campoTokens.length){
    if(campoTokens.length!==total) return {ok:false,msg:'A randomização precisa ter '+total+' parcelas ('+ids.length+' tratamentos × '+reps+' repetições).'};
    var campoOrdem=[], campoSeen={}, campoParcela=1;
    for(var c=0;c<campoTokens.length;c++){
      var cp=_parseCampoCode(campoTokens[c]);
      if(!cp||cp.tratNum<1||cp.tratNum>ids.length) return {ok:false,msg:'Parcela não reconhecida: '+campoTokens[c]+'. Use tratamento 1 a '+ids.length+' com repetição A, B, C...'};
      if(cp.rep<1||cp.rep>reps) return {ok:false,msg:'A repetição '+cp.repLabel+' não existe neste protocolo. Ajuste o Nº de repetições ou remova essa repetição.'};
      var ckey=cp.tratNum+'|'+cp.rep;
      if(campoSeen[ckey]) return {ok:false,msg:'Parcela repetida: '+_campoCode(cp.tratNum,cp.rep)+'.'};
      campoSeen[ckey]=1;
      campoOrdem.push({parcela:campoParcela++,tratId:ids[cp.tratNum-1],tratNum:cp.tratNum,rep:cp.rep,repLabel:_repLetter(cp.rep),campo:_campoCode(cp.tratNum,cp.rep)});
    }
    if(!_randomizacaoValida(campoOrdem,ids.length,reps)) return {ok:false,msg:'A ordem precisa conter cada tratamento exatamente uma vez em cada repetição.'};
    return {ok:true,randomizacao:{key:_studyProtocolKey(s),ordem:campoOrdem,geradaEm:todayISO(),manual:true,textoManual:raw,modelo:'manual-campo'}};
  }
  var lines=String(text||'').split(/\n+/).map(function(l){return l.replace(/^\s*(rep(?:eti[cç][aã]o)?|r)\s*\d+\s*[:;,\-]\s*/i,'').trim();}).filter(Boolean);
  var byLine=lines.map(function(l){ return (l.match(/[A-Za-z]*\d+/g)||[]).map(function(tok){
    tok=tok.toUpperCase(); if(/^T\d+$/.test(tok)) return tok; if(/^\d+$/.test(tok)) return 'T'+tok; return tok;
  }); });
  var ordem=[], parcela=1, i,j;
  function checkRep(tokens,rep){
    if(tokens.length!==ids.length) return 'A repetição '+rep+' tem '+tokens.length+' tratamentos; esperado '+ids.length+'.';
    var seen={}, out=[];
    for(var k=0;k<tokens.length;k++){
      var tid=idSet[tokens[k]];
      if(!tid) return 'Tratamento não reconhecido: '+tokens[k]+'. Use '+ids.join(', ')+'.';
      if(seen[tid]) return 'Tratamento repetido na repetição '+rep+': '+tid+'.';
      seen[tid]=1; out.push(tid);
    }
    for(var m=0;m<ids.length;m++){ if(!seen[ids[m]]) return 'Faltou '+ids[m]+' na repetição '+rep+'.'; }
    return out;
  }
  if(byLine.length===reps && byLine.every(function(a){return a.length>0;})){
    for(i=0;i<reps;i++){
      var lineOk=checkRep(byLine[i],i+1); if(typeof lineOk==='string') return {ok:false,msg:lineOk};
      lineOk.forEach(function(tid){ var tn=ids.indexOf(tid)+1; ordem.push({parcela:parcela++,tratId:tid,tratNum:tn,rep:i+1,repLabel:_repLetter(i+1),campo:_campoCode(tn,i+1)}); });
    }
  }else{
    var flat=[]; byLine.forEach(function(a){ flat=flat.concat(a); });
    if(flat.length!==total) return {ok:false,msg:'A randomização precisa ter '+total+' parcelas ('+ids.length+' tratamentos × '+reps+' repetições).'};
    for(i=0;i<reps;i++){
      var chunk=flat.slice(i*ids.length,(i+1)*ids.length), ok=checkRep(chunk,i+1); if(typeof ok==='string') return {ok:false,msg:ok};
      for(j=0;j<ok.length;j++){ var tn2=ids.indexOf(ok[j])+1; ordem.push({parcela:parcela++,tratId:ok[j],tratNum:tn2,rep:i+1,repLabel:_repLetter(i+1),campo:_campoCode(tn2,i+1)}); }
    }
  }
  return {ok:true,randomizacao:{key:_studyProtocolKey(s),ordem:ordem,geradaEm:todayISO(),manual:true,textoManual:String(text||'').trim()}};
}
function _rzLibCompat(study){
  var key=_studyProtocolKey(study);
  return normalizeRZLib(RZLIB).filter(function(x){return x.key===key;});
}
function _rzLibOptions(study){
  var arr=_rzLibCompat(study);
  if(!arr.length) return '<option value="">Nenhuma salva para este protocolo</option>';
  return arr.map(function(x){ return '<option value="'+esc(x.id)+'">'+esc(x.nome)+' · '+esc(x.key)+'</option>'; }).join('');
}
function _avRowKey(tratId,rep){ return String(tratId)+'R'+String(rep); }
function _avRowsForStudy(st,randomOrder){
  st=normalizeStudy(st);
  var ts=st.tratamentos||[], reps=Math.max(1,parseInt(st.numRepeticoes)||1), byId={}, out=[];
  ts.forEach(function(t){ byId[t.id]=t; });
  if(randomOrder && st.randomizado){
    ensureStudyRandomizacao(st).ordem.forEach(function(p){
      var t=byId[p.tratId]||{id:p.tratId};
      var rep=parseInt(p.rep)||1, campo=p.campo||_campoCode(p.tratNum||ts.indexOf(t)+1,rep);
      /* Número do tratamento de agora: o gravado na parcela envelhece quando um
         tratamento sai, e a planilha do ARM juntava dois no mesmo número. */
      var tratNum=ts.indexOf(t)+1||p.tratNum||0;
      out.push({key:_avRowKey(p.tratId,rep),tratId:p.tratId,tratNum:tratNum,rep:rep,repLabel:p.repLabel||_repLetter(rep),repDisplay:_repDisplay(rep),campo:campo,parcela:p.parcela,label:campo,nome:(typeof _parcelaNome==='function'?_parcelaNome({tratId:p.tratId,rep:rep,parcela:p.parcela,campo:campo}):campo),produto:t.produto||''});
    });
    return out;
  }
  ts.forEach(function(t,i){
    for(var r=1;r<=reps;r++){
      out.push({key:_avRowKey(t.id,r),tratId:t.id,tratNum:i+1,rep:r,repLabel:_repLetter(r),repDisplay:_repDisplay(r),campo:_campoCode(i+1,r),parcela:'',label:t.id+_repDisplay(r),nome:t.id+_repDisplay(r),produto:t.produto||''});
    }
  });
  return out;
}
/* O NOME DA PARCELA PARA GENTE LER. A chave interna é T1R1 (tratamento +
   "R" + número da repetição) e é ela que fica gravada nas notas e na trilha.
   Mostrá-la crua fazia a mesma parcela ter cinco nomes: "T1a" na grade,
   "T1R1" na trilha, "B1" no dossiê (rodada 20/12, A15/A35). Quem mostra
   parcela usa o nome da grade; a chave gravada não muda. Sem efeito
   colateral: não sorteia nem grava nada. */
function _parcelaRotulos(st){
  var m={};
  try{ (_avRowsForStudy(st,false)||[]).forEach(function(r){ if(r&&r.key) m[r.key]=r.nome||r.label||r.key; }); }catch(e){}
  return m;
}
function _parcelaRotulo(st,key,mapa){
  var m=mapa||_parcelaRotulos(st);
  return Object.prototype.hasOwnProperty.call(m,key)?m[key]:key;
}
/* `st` (opcional): quem monta dado para ANÁLISE passa o estudo, e a parcela
   perdida a partir da data desta avaliação sai como dado ausente — antes só a
   grade a escondia, e a leitura de uma data intermediária continuava nas
   médias, na AACPD, no Abbott e na prancha (revisão, item 8). */
function _avNota(a,row,v,st){
  // Consultas do estudo. A grade de entrada trabalha com a cópia do leitor ativo.
  if(st && a && a.duplaLeitura && AvaliacaoCore.emCegamento(st,a))return '';
  if(typeof AvaliacaoCore!=='undefined'&&AvaliacaoCore.naoAplicavel(a,row,v))return '';
  if(st&&typeof AvaliacaoCore!=='undefined'&&AvaliacaoCore.perdida&&AvaliacaoCore.perdida(st,row,a))return '';
  var notas=(a&&a.notas)||{}, rr=notas[row.key]||{}, val=rr[v];
  if((val===''||val==null) && row.rep===1 && notas[row.tratId]) val=notas[row.tratId][v]; /* compat. notas antigas por tratamento */
  return val==null?'':val;
}
function _avStudy(){ var q=data[curV]||{}; return (q.estudos||[]).find(function(s){return s.id===curSid;}); }
