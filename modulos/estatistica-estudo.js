/* AGRACTA — ESTATÍSTICA DO ESTUDO
 *
 * Tirado do app.js na versão 484, sem mudar o corpo de nenhuma função.
 * Aqui mora a conta que o app faz sobre um estudo:
 *   - exportar o estudo para planilha (buildStudyRecord) e a ANOVA DBC com
 *     Tukey embutida, com as funções especiais (_lgamma, _betai, _ptukey);
 *   - a tabela que vai para o BioEstat e para o motor em Python (_bioestatAoa,
 *     eixo do tempo, série de doses) e as datas das pranchas;
 *   - o motor do estudo: fila de trabalhos, cache no IndexedDB, prazos de cada
 *     etapa, liberação do motor ocioso e os cartões da análise na tela;
 *   - testemunha, % de controle, eficácia (Abbott e outras), AUDPC e gráficos.
 * Os dois ouvintes do motor (aba em segundo plano e mensagens do iframe)
 * continuam no app.js, no mesmo lugar, para não mudar a ordem dos ouvintes.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só lê o localStorage (os pedidos de
 * cálculo já feitos); o resto do app.js é usado quando as funções são chamadas.
 */

/* ===================== EXPORTAR ESTUDO p/ planilha + NDVI do período ===================== */
var _stxText='';
function _isoShift(iso,days){
  /* Data agronômica é data de calendário, não instante. Construir meia-noite no
     fuso local e depois chamar toISOString recuava um dia em fusos a leste de
     Greenwich (01/07 virava 30/06). A conta inteira fica em UTC para preservar
     o AAAA-MM-DD em qualquer aparelho. */
  var d=new Date(String(iso||'')+'T00:00:00Z');
  if(isNaN(d)) return iso;
  d.setUTCDate(d.getUTCDate()+(parseInt(days)||0));
  return d.toISOString().slice(0,10);
}
function _stxCopyFallback(text){ try{ var ta=document.createElement('textarea'); ta.value=text; ta.style.cssText='position:fixed;opacity:0'; document.body.appendChild(ta); ta.focus(); ta.select(); var ok=document.execCommand('copy'); document.body.removeChild(ta); return ok; }catch(e){ return false; } }
function _stxCopy(text){ try{ if(navigator.clipboard&&navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function(){return true;},function(){return _stxCopyFallback(text);}); }catch(e){} return Promise.resolve(_stxCopyFallback(text)); }
/* ===================== ESTATÍSTICA — ANOVA (DBC) + Tukey HSD + letrinhas ===================== */
function _lgamma(x){ var c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5]; var y=x,t=x+5.5; t-=(x+0.5)*Math.log(t); var sm=1.000000000190015; for(var j=0;j<6;j++){y++;sm+=c[j]/y;} return -t+Math.log(2.5066282746310005*sm/x); }
function _betacf(a,b,x){ var FPMIN=1e-30,qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap; if(Math.abs(d)<FPMIN)d=FPMIN; d=1/d; var h=d; for(var m=1;m<=240;m++){ var m2=2*m,aa=m*(b-m)*x/((qam+m2)*(a+m2)); d=1+aa*d; if(Math.abs(d)<FPMIN)d=FPMIN; c=1+aa/c; if(Math.abs(c)<FPMIN)c=FPMIN; d=1/d; h*=d*c; aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2)); d=1+aa*d; if(Math.abs(d)<FPMIN)d=FPMIN; c=1+aa/c; if(Math.abs(c)<FPMIN)c=FPMIN; d=1/d; var del=d*c; h*=del; if(Math.abs(del-1)<3e-7)break; } return h; }
function _betai(a,b,x){ if(x<=0)return 0; if(x>=1)return 1; var bt=Math.exp(_lgamma(a+b)-_lgamma(a)-_lgamma(b)+a*Math.log(x)+b*Math.log(1-x)); return x<(a+1)/(a+b+2) ? bt*_betacf(a,b,x)/a : 1-bt*_betacf(b,a,1-x)/b; }
function _fpval(F,d1,d2){ if(!(F>0)||!isFinite(F))return 1; return _betai(d2/2,d1/2,d2/(d2+d1*F)); }
function _erfc(x){ var z=Math.abs(x),t=1/(1+0.5*z); var r=t*Math.exp(-z*z-1.26551223+t*(1.00002368+t*(0.37409196+t*(0.09678418+t*(-0.18628806+t*(0.27886807+t*(-1.13520398+t*(1.48851587+t*(-0.82215223+t*0.17087277))))))))); return x>=0?r:2-r; }
function _ncdf(x){ return 1-0.5*_erfc(x/Math.SQRT2); }
/* A integral do Tukey é a conta mais pesada da tela do estudo: abrir a página
   refazia a mesma busca do valor crítico para cada variável × avaliação e
   travava o celular por mais de 10 s (medido em 26/12/2026). Os números não
   mudam: a grade fixa em u é calculada uma vez (_prange) e o valor crítico de
   um par (tratamentos, GL do erro) fica guardado (_qtukey). test_abertura_leve_2.js
   compara bit a bit com a conta original. */
function _prange(w,k){ if(w<=0)return 0; var lo=-8,hi=8,n=240,h=(hi-lo)/n,sum=0,g=_prange._g; if(!g){ var SQ=Math.sqrt(2*Math.PI); g=_prange._g={d:[],p:[]}; for(var j=0;j<=n;j++){ var v=lo+j*h; g.d.push(Math.exp(-v*v/2)/SQ); g.p.push(_ncdf(v)); } } for(var i=0;i<=n;i++){ var u=lo+i*h,f=g.d[i]*Math.pow(g.p[i]-_ncdf(u-w),k-1),wg=(i===0||i===n)?1:(i%2?4:2); sum+=wg*f; } return Math.min(1,Math.max(0,k*sum*h/3)); }
function _ptukey(q,k,nu){ if(nu>2000) return _prange(q,k); var c=(nu/2)*Math.log(nu/2)-_lgamma(nu/2), lo=1e-4, hi=Math.max(3,1+10/Math.sqrt(Math.max(1,nu))), n=160; if(nu<=2||q>25){ var mid=Math.min(hi,14/Math.max(q,1)), s2=function(a,b){ var h2=(b-a)/n, sm=0; for(var j=0;j<=n;j++){ var s0=a+j*h2, d0=Math.exp(Math.log(2)+c+(nu-1)*Math.log(s0)-nu*s0*s0/2), f0=_prange(q*s0,k)*d0, w0=(j===0||j===n)?1:(j%2?4:2); sm+=w0*f0; } return sm*h2/3; }; return Math.min(1,Math.max(0,s2(1e-12,mid)+(mid<hi?s2(mid,hi):0))); } var h=(hi-lo)/n, sum=0; for(var i=0;i<=n;i++){ var s=lo+i*h, dens=Math.exp(Math.log(2)+c+(nu-1)*Math.log(s)-nu*s*s/2), f=_prange(q*s,k)*dens, wg=(i===0||i===n)?1:(i%2?4:2); sum+=wg*f; } return Math.min(1,Math.max(0,sum*h/3)); }
/* q a 5% com 1 GL no erro, k de 2 a 20 (R/SciPy): a busca para em 30 e erra em poucos GL. */
function _qtukey(k,nu,alpha){ if(alpha===undefined) alpha=0.05; if(typeof alpha!=='number'||!isFinite(alpha)||alpha<=0||alpha>=1) throw new Error('_qtukey: alpha precisa estar entre 0 e 1'); if(!(k>=2)||!(nu>=1)) throw new Error('_qtukey: k >= 2 e nu >= 1'); var memo=_qtukey._m||(_qtukey._m={}),ch=k+'|'+nu+'|'+alpha; if(memo[ch]!==undefined) return memo[ch]; var target=1-alpha,lo=0.1,hi=30; if(nu===1&&alpha===0.05&&k<=20) return (memo[ch]=[17.9693,26.9755,32.8187,37.0815,40.4076,43.1186,45.3973,47.3566,49.0710,50.5922,51.9574,53.1939,54.3230,55.3607,56.3202,57.2119,58.0441,58.8241,59.5576][k-2]); if(_ptukey(hi,k,nu)<target){ while(_ptukey(hi,k,nu)<target&&hi<1e6){ lo=hi; hi*=2; } } for(var it=0;it<60;it++){ var mid=(lo+hi)/2; if(_ptukey(mid,k,nu)<target) lo=mid; else hi=mid; } return (memo[ch]=(lo+hi)/2); }
function _tukeyLetters(order, tMean, hsd){ var n=order.length, m=order.map(function(id){return tMean[id];}); var ivs=[], lastB=-1; for(var a=0;a<n;a++){ var b=a; while(b+1<n && Math.abs(m[a]-m[b+1])<=hsd+1e-9) b++; if(b>lastB){ ivs.push([a,b]); lastB=b; } } var lt=order.map(function(){return '';}); ivs.forEach(function(iv,ki){ var ch=ki<26?String.fromCharCode(97+ki):ki<52?String.fromCharCode(39+ki):'('+(ki+1)+')'; for(var x=iv[0];x<=iv[1];x++) lt[x]+=ch; }); var out={}; order.forEach(function(id,i){ out[id]=lt[i]; }); return out; }
/* ANOVA em blocos casualizados (DBC, blocos=repetições) + Tukey 5% p/ UMA avaliação+variável. null se desbalanceado/insuficiente. */
/* ===== O ESTUDO TEM REPLICAÇÃO DE VERDADE? =================================
   Esta função é o portão. Ela decide, olhando o dado REGISTRADO e não o que o
   usuário gostaria, se cabe inferência (ANOVA, Tukey, p-valor) ou se a folha
   tem de sair como demonstração descritiva.

   DBC: sempre replicado — o delineamento já nasce com blocos.
   Faixas únicas por tratamento: os trechos são subamostras, independentemente
   da quantidade. Não existe replicação da unidade que recebeu o tratamento.

   Devolve {ok, motivo, blocos, desenho, rotulo} — o rotulo é o que sai impresso
   na folha, para o leitor saber o que está olhando sem precisar perguntar. */
function estudoTemReplicacao(s, av, v){
  s = normalizeStudy(s);
  var trats=(s.tratamentos||[]).filter(function(t){ return t && t.id; });
  if(s.desenho==='dql'||s.desenho==='subdividida'){
    var _pd=delineamentoPendencia(s), _rr=Math.max(1, parseInt(s.numRepeticoes)||1);
    return { ok:!_pd, blocos:_rr, desenho:s.desenho,
             rotulo:s.desenho==='dql'?('quadrado latino '+trats.length+'×'+trats.length):('parcelas subdivididas em '+_rr+' blocos'),
             motivo:_pd||'' };
  }
  if(s.desenho!=='faixas'){
    var r=Math.max(1, parseInt(s.numRepeticoes)||1);
    var _dic=(s.desenho==='dic');
    return { ok:(r>=2 && trats.length>=2), blocos:r, desenho:_dic?'dic':'dbc',
             rotulo:_dic?('inteiramente casualizado, '+r+' repetições'):(r+' blocos ao acaso'),
             motivo:(r>=2&&trats.length>=2)?'':'delineamento precisa de 2+ tratamentos e 2+ repetições' };
  }
  /* Em faixas, conta quantos trechos de fato têm nota para CADA tratamento —
     não o que foi planejado, o que foi medido. */
  var reps=Math.max(1, parseInt(s.numRepeticoes)||1), minCheios=Infinity;
  trats.forEach(function(t){
    var n=0;
    for(var r=1;r<=reps;r++){
      var raw=av?_avNota(av,{key:_avRowKey(t.id,r),tratId:t.id,rep:r},v,s):null;
      if(raw!=null && raw!=='' && !isNaN(parseFloat(String(raw).replace(',','.')))) n++;
    }
    if(n<minCheios) minCheios=n;
  });
  if(!isFinite(minCheios)) minCheios=0;
  if(trats.length<2)
    return { ok:false, blocos:minCheios, desenho:'faixas', rotulo:'faixa única',
             motivo:'só há um tratamento — não há o que comparar' };
  return { ok:false, blocos:minCheios, desenho:'faixas', rotulo:minCheios+' trechos por faixa · descritivo',
           motivo:'Cada tratamento ocupa uma faixa única. Medir mais pontos dentro da MESMA faixa não cria repetição independente. '+
                  'Os trechos são subamostras; para inferência, planeje unidades independentes com tratamentos randomizados em cada bloco.' };
}
/* QUADRADO LATINO, a análise rápida. Mesmo retorno do statDBC, com a coluna
   tirada do erro: SQ total = trat + linha + coluna + erro, gl do erro
   (t-1)(t-2). A coluna de cada parcela vem do sorteio (colQL). */
function _statDQL(s, av, v){
  var ts=(s.tratamentos||[]).map(function(t){return t.id;}), t=ts.length, r=Math.max(1,parseInt(s.numRepeticoes)||1);
  if(t<3 || r!==t || delineamentoPendencia(s)) return null;
  var rz=null; try{ rz=ensureStudyRandomizacao(s); }catch(e){ return null; }
  var col={}; ((rz&&rz.ordem)||[]).forEach(function(p){ if(p&&p.colQL) col[p.tratId+'|'+parseInt(p.rep)]=parseInt(p.colQL); });
  var Y={}, C={}, all=[], ok=true;
  ts.forEach(function(tid){ Y[tid]=[]; C[tid]=[]; for(var rep=1;rep<=r;rep++){
    var raw=_avNota(av,{key:_avRowKey(tid,rep),tratId:tid,rep:rep},v,s), x=parseFloat(String(raw==null?'':raw).replace(',','.')), c=col[tid+'|'+rep];
    if(isNaN(x)||!c) ok=false; Y[tid].push(x); C[tid].push(c); all.push(x); } });
  if(!ok) return null;
  var N=t*r, grand=all.reduce(function(a,b){return a+b;},0)/N, tM={}, lM=[], cM=[], j;
  ts.forEach(function(tid){ tM[tid]=Y[tid].reduce(function(a,b){return a+b;},0)/r; });
  for(j=0;j<r;j++){ var sl=0; ts.forEach(function(tid){ sl+=Y[tid][j]; }); lM.push(sl/t); }
  for(j=1;j<=t;j++){ var sc=0, nc=0; ts.forEach(function(tid){ for(var k=0;k<r;k++) if(C[tid][k]===j){ sc+=Y[tid][k]; nc++; } }); if(nc!==t) return null; cM.push(sc/t); }
  var SSt=0; ts.forEach(function(tid){ SSt+=Math.pow(tM[tid]-grand,2); }); SSt*=r;
  var SSb=0; lM.forEach(function(m){ SSb+=Math.pow(m-grand,2); }); SSb*=t;
  var SSc=0; cM.forEach(function(m){ SSc+=Math.pow(m-grand,2); }); SSc*=t;
  var SStot=0; all.forEach(function(x){ SStot+=Math.pow(x-grand,2); });
  var SSe=Math.max(0,SStot-SSt-SSb-SSc), dft=t-1, dfb=t-1, dfc=t-1, dfe=(t-1)*(t-2);
  var MSt=SSt/dft, MSe=SSe/dfe, sentido='menor'; try{ sentido=_avSentido(av,v); }catch(e){}
  var order=ts.slice().sort(function(a,b){return sentido==='maior'?(tM[b]-tM[a]):(tM[a]-tM[b]);});
  var base={ t:t,r:r,N:N, grand:grand, dft:dft,dfb:dfb,dfc:dfc,dfe:dfe, SSt:SSt,SSb:SSb,SSc:SSc,SSe:SSe,SStot:SStot, MSt:MSt,MSe:MSe,
             tMean:tM, order:order, sentido:sentido, delineamento:'dql', rotuloAnova:'ANOVA-DQL' };
  if(SStot<=0 || SSe<=SStot*1e-9)
    return Object.assign(base,{ F:null,p:null,cv:null,q:null,hsd:null,letras:{},sig:false,
      semResiduo:SStot<=0?'Todas as parcelas deram o mesmo valor. Sem nenhuma variação não há o que comparar.'
                         :'Não sobra variação residual depois de tirar tratamento, linha e coluna: o teste F não pode ser calculado.' });
  var F=MSt/MSe, p=_fpval(F,dft,dfe), cv=grand!==0?Math.sqrt(MSe)/Math.abs(grand)*100:null;
  var q=_qtukey(t,dfe,0.05), hsd=q*Math.sqrt(MSe/r);
  return Object.assign(base,{ F:F,p:p,cv:cv,q:q,hsd:hsd, letras:_tukeyLetters(order,tM,hsd), sig:(p<0.05) });
}
function statDBC(s, av, v){
  var ts=(s.tratamentos||[]).map(function(t){return t.id;}), r=Math.max(1,parseInt(s.numRepeticoes)||1), t=ts.length;
  /* Quadrado latino tem conta própria; a parcela subdividida (erro a e erro b)
     só sai na estatística completa: um DBC por cima dela daria o erro errado. */
  if(s.desenho==='dql') return _statDQL(s, av, v);
  if(s.desenho==='subdividida') return null;
  if(t<2 || r<2) return null;
  /* Ensaio em faixas sem trechos: devolve NULO em vez de um p-valor bonito.
     O motor daria conta de calcular — o problema é que o número não
     significaria o que o leitor vai achar que significa. Quem chama já sabe
     lidar com nulo (a folha cai no descritivo e explica). */
  if(s.desenho==='faixas'){
    var _rep=estudoTemReplicacao(s, av, v);
    if(!_rep.ok) return null;
  }
  var Y={}, all=[], ok=true;
  ts.forEach(function(tid){ Y[tid]=[]; for(var rep=1;rep<=r;rep++){ var raw=_avNota(av,{key:_avRowKey(tid,rep),tratId:tid,rep:rep},v,s); var x=parseFloat(String(raw==null?'':raw).replace(',','.')); if(isNaN(x)) ok=false; Y[tid].push(x); all.push(x); } });
  if(!ok) return null; /* precisa estar tudo preenchido (balanceado) */
  var N=t*r, grand=all.reduce(function(a,b){return a+b;},0)/N;
  var tM={}; ts.forEach(function(tid){ tM[tid]=Y[tid].reduce(function(a,b){return a+b;},0)/r; });
  var bM=[],j; for(j=0;j<r;j++){ var sb=0; ts.forEach(function(tid){ sb+=Y[tid][j]; }); bM.push(sb/t); }
  var SSt=0; ts.forEach(function(tid){ SSt+=Math.pow(tM[tid]-grand,2); }); SSt*=r;
  /* DIC não tem bloco: a repetição é só um número, então nada sai do erro por
     ela e o erro fica com t(r−1) graus de liberdade. Antes o DIC era lido como
     DBC, tirava uma soma de quadrados de "bloco" que não existe e mostrava
     diferença onde o motor não acha. */
  var _dic=(s.desenho==='dic');
  if(_dic){ bM=[]; for(j=0;j<r;j++) bM.push(grand); }
  var SSb=0; for(j=0;j<r;j++) SSb+=Math.pow(bM[j]-grand,2); SSb*=t;
  var SStot=0; all.forEach(function(x){ SStot+=Math.pow(x-grand,2); });
  var SSe=Math.max(0,SStot-SSt-SSb), dft=t-1, dfb=_dic?0:r-1, dfe=_dic?t*(r-1):(t-1)*(r-1);
  var MSt=SSt/dft, MSe=dfe>0?SSe/dfe:0, F=MSe>0?MSt/MSe:Infinity, p=_fpval(F,dft,dfe);
  /* ===== SEM VARIACAO RESIDUAL NAO EXISTE TESTE =============================
     Caso real de bancada: testemunha 0/0/0 e produto 10/10/10. As repeticoes
     concordam perfeitamente dentro de cada tratamento, entao SSe = 0.

     O que acontecia: F virava Infinity, `_fpval` devolvia 1 — "nao
     significativo" — e a DMS virava ZERO, o que faz o Tukey separar QUALQUER
     diferenca. O cartao mostrava "p=1 · ns" ao lado das letras "a" e "b". Duas
     respostas contrarias no mesmo lugar, justamente quando o produto funcionou
     perfeitamente. E o agronomo le as letras.

     Nem "significativo" nem "nao significativo" e verdade aqui: o teste F NAO
     PODE SER CALCULADO sem termo de erro. Dizer p=1 e pior que calar, porque
     sugere evidencia de que nao ha diferenca — quando a diferenca e total.

     O limiar e RELATIVO porque residuo quase-zero de arredondamento e o mesmo
     problema pelo outro lado: com valores na casa de 1e12, sobra ruido de ponto
     flutuante e o F explode para 1e8, saindo "significativo" a partir de nada. */
  var _semResiduo=null;
  if(SStot<=0)
    _semResiduo='Todas as parcelas deram o mesmo valor. Sem nenhuma variação não há o que comparar.';
  else if(SSe<=SStot*1e-9)
    _semResiduo=(_dic?'Descontado o tratamento':'Descontados tratamento e bloco')+', as parcelas não variam: não há variação residual, '+
                'e sem ela o teste F não pode ser calculado. As médias abaixo estão certas; a comparação '+
                'estatística é que não existe com este dado.';
  if(_semResiduo){
    var _tM={}; ts.forEach(function(tid){ _tM[tid]=Y[tid].reduce(function(a,b){return a+b;},0)/r; });
    var _sent='menor'; try{ _sent=_avSentido(av,v); }catch(e){}
    var _ord=ts.slice().sort(function(a,b){ return _sent==='maior'?(_tM[b]-_tM[a]):(_tM[a]-_tM[b]); });
    return { t:t,r:r,N:N, grand:grand, dft:dft,dfb:dfb,dfe:dfe,
             SSt:SSt,SSb:SSb,SSe:SSe,SStot:SStot, MSt:MSt,MSe:MSe,
             F:null, p:null, cv:null, q:null, hsd:null,
             tMean:_tM, letras:{}, order:_ord, sentido:_sent, sig:false,
             semResiduo:_semResiduo, rotuloAnova:_dic?'ANOVA-DIC':'' };
  }
  var cv=grand!==0?Math.sqrt(MSe)/Math.abs(grand)*100:null;
  var q=_qtukey(t,dfe,0.05), hsd=q*Math.sqrt(MSe/r);
  var sentido='menor';try{sentido=_avSentido(av,v);}catch(e){}
  var order=ts.slice().sort(function(a,b){return sentido==='maior'?(tM[b]-tM[a]):(tM[a]-tM[b]);});
  /* A parcela que mais pesa no erro: resíduo do DBC, y − média do tratamento −
     média do bloco + média geral. Um erro de digitação aparece aqui primeiro. */
  var maiorRes=null;
  ts.forEach(function(tid){ for(var jj=0;jj<r;jj++){ var e=Y[tid][jj]-tM[tid]-bM[jj]+grand;
    if(!maiorRes||Math.abs(e)>Math.abs(maiorRes.residuo)) maiorRes={tratId:tid, rep:jj+1, valor:Y[tid][jj], mediaTrat:tM[tid], residuo:e}; } });
  if(maiorRes) maiorRes.pctErro=SSe>0?(maiorRes.residuo*maiorRes.residuo/SSe*100):null;
  return { t:t,r:r,N:N, grand:grand, dft:dft,dfb:dfb,dfe:dfe, SSt:SSt,SSb:SSb,SSe:SSe,SStot:SStot, MSt:MSt,MSe:MSe, F:F,p:p,cv:cv, q:q,hsd:hsd, tMean:tM, letras:_tukeyLetters(order,tM,hsd), order:order, sentido:sentido, rotuloAnova:_dic?'ANOVA-DIC':'', sig:(p<0.05), maiorResiduo:maiorRes };
}
/* POR QUE ESTA AVALIAÇÃO NÃO TEM ESTATÍSTICA.
   `statDBC` devolve `null` para tudo que não dá pra analisar: grade com buraco,
   faixa sem trecho, menos de dois tratamentos. Isso está certo — mas quem chamava
   traduzia o nulo em silêncio: o cartão sumia da tela e a pessoa ficava sem saber
   se faltava dado, se o app tinha falhado, ou se aquela avaliação simplesmente
   não rendia análise.

   Aqui o motivo vira NOME e ENDEREÇO: qual tratamento, em qual bloco. É a
   diferença entre "não deu" e "falta a nota do T3 no bloco 2" — a segunda a
   pessoa resolve em trinta segundos, no mesmo dia, com a parcela ainda de pé. */
function statPendencia(s, av, v){
  s=normalizeStudy(s);
  var trats=(s.tratamentos||[]).filter(function(t){ return t && t.id; });
  var reps=Math.max(1, parseInt(s.numRepeticoes)||1);
  var base={ ok:false, faltam:[], total:0, celulas:trats.length*reps, variavel:v };
  if(trats.length<2)
    return Object.assign(base,{ motivo:'o estudo tem '+trats.length+' tratamento: não há o que comparar.' });
  if(reps<2)
    return Object.assign(base,{ motivo:'o estudo está cadastrado com 1 repetição. Sem repetição não existe termo de erro, e qualquer p-valor sairia medindo o acaso.' });
  /* Faixa sem trecho tem motivo PRÓPRIO, mais específico que "falta nota" — e ele
     já está escrito, com a saída, em estudoTemReplicacao(). */
  if(s.desenho==='faixas'){
    var rep=null; try{ rep=estudoTemReplicacao(s,av,v); }catch(e){}
    if(rep && !rep.ok) return Object.assign(base,{ motivo:rep.motivo, desenho:rep.rotulo });
  }
  if(s.desenho==='dql'||s.desenho==='subdividida'){
    var _pd=delineamentoPendencia(s);
    if(_pd) return Object.assign(base,{ motivo:_pd });
  }
  var faltam=[], total=0;
  trats.forEach(function(t){
    var blocos=[];
    for(var r=1;r<=reps;r++){
      var row={key:_avRowKey(t.id,r),tratId:t.id,rep:r};
      if(av && typeof _avCelulaFora==='function' && _avCelulaFora(s,av,row,v)) continue;
      var raw=av?_avNota(av,row,v,s):null;
      var n=parseFloat(String(raw==null?'':raw).replace(',','.'));
      if(raw==null||raw===''||isNaN(n)) blocos.push(r);
    }
    if(blocos.length){ faltam.push({trat:t.id, blocos:blocos}); total+=blocos.length; }
  });
  if(!total && s.desenho==='subdividida')
    return Object.assign(base,{ motivo:'a parcela subdividida é analisada na estatística completa, com erro a e erro b; o resultado aparece aqui assim que o cálculo terminar.' });
  if(!total) return { ok:true, faltam:[], total:0, celulas:trats.length*reps, variavel:v, motivo:'' };
  return { ok:false, faltam:faltam, total:total, celulas:trats.length*reps, variavel:v,
           motivo:(total>1?'faltam ':'falta ')+total+' nota'+(total>1?'s':'')+' para a grade fechar.' };
}
/* O mesmo em uma frase, para caber num cartão. */
function statPendenciaTexto(p){
  if(!p) return '';
  if(p.ok) return '';
  if(!p.faltam.length) return p.motivo||'';
  var pedacos=p.faltam.slice(0,4).map(function(f){
    return f.trat+' (bloco'+(f.blocos.length>1?'s':'')+' '+f.blocos.join(', ')+')';
  });
  var resto=p.faltam.length-pedacos.length;
  return p.motivo+' Falta em '+pedacos.join(', ')+(resto>0?(' e mais '+resto+' tratamento'+(resto>1?'s':'')):'')+'.';
}
function buildStudyRecord(qid,s){
  var q=data[qid]||{};
  var locNome=(LOCAIS&&QLOCAL&&LOCAIS[QLOCAL[qid]]&&LOCAIS[QLOCAL[qid]].nome)||(LOCAIS&&LOCAIS[HOME_LOCAL]&&LOCAIS[HOME_LOCAL].nome)||'';
  var aHa=quadraAreaHa(qid), dim=quadraDims(qid), ctr=quadraCenter(qid);
  var L=[]; function add(k,v){ L.push(k+'\t'+(v==null?'':String(v))); }
  add('Local',locNome); add('Quadra',quadraNome(qid));
  add('Cultura',studyCultura(s,q)); add('Cultivar',studyVariedade(s,q));
  add('Estudo (código)',s.codigo||''); if(s.descricao) add('Descrição',s.descricao);
  add('Início',isoToBR(s.dataInicio)||''); add('Nº de aplicações',s.numAplicacoes);
  add('Intervalo (dias)',s.intervaloDias); add('Repetições',s.numRepeticoes);
  add('Tratamentos',s.tratamentos.length); add('Parcelas (trat. × rep.)', s.tratamentos.length*s.numRepeticoes);
  add('Área (ha)', aHa!=null?aHa.toFixed(2):''); if(dim) add('Dimensões C x L (m)', Math.round(dim.comprimento)+' x '+Math.round(dim.largura));
  if(ctr) add('Coordenadas (lat, lng)', ctr[0].toFixed(6)+', '+ctr[1].toFixed(6));
  function byData(a,b){ return (a.data||'').localeCompare(b.data||''); }
  if(s.tratamentos.length){ L.push(''); L.push('TRATAMENTOS'); L.push('#\tProduto\tDose\tV.Calda\tTestemunha\tObs');
    s.tratamentos.forEach(function(t){ L.push((t.id||'')+'\t'+(typeof tratNomeExportado==='function'?tratNomeExportado(s,t):(t.produto||''))+'\t'+(t.dose||'')+'\t'+(t.volume||'')+'\t'+(isTestemunha(s,t.id)?(studyTestemunha(s)===t.id?'sim (ref)':'sim'):'')+'\t'+(t.obs||'')); }); }
  if(s.aplicacoes.length){ L.push(''); L.push('APLICAÇÕES'); L.push('Data\tBBCH\tObs');
    s.aplicacoes.slice().sort(byData).forEach(function(a){ L.push((isoToBR(a.data)||'')+'\t'+(a.bbch||'')+'\t'+(a.obs||'')); var ct=_carimboTSV(a.carimbo,a.data,a.hora); if(ct)L.push(ct); }); }
  /* AVALIAÇÕES: só as datas/metadados + carimbo (os valores por parcela vão na MATRIZ — sem duplicar) */
  var _avsM=s.avaliacoes.slice().sort(byData).filter(function(a){return a.variaveis&&a.variaveis.length;});
  if(s.avaliacoes.length){ L.push(''); L.push('AVALIAÇÕES (datas e carimbo)'); L.push('Data\tTipo\tBBCH\tObs');
    s.avaliacoes.slice().sort(byData).forEach(function(a){
      L.push((isoToBR(a.data)||'')+'\t'+(a.tipo||'')+'\t'+(a.bbch||'')+'\t'+(a.obs||''));
      var ct=_carimboTSV(a.carimbo,a.data,a.hora); if(ct)L.push(ct);
    }); }
  /* lista de variáveis na ordem que aparecem */
  var _vars=[]; _avsM.forEach(function(a){ (a.variaveis||[]).forEach(function(v){ if(_vars.indexOf(v)<0)_vars.push(v); }); });
  /* MATRIZ tratamento × repetição (colável no Excel), AGRUPADA POR VARIÁVEL */
  if(_avsM.length){
    L.push(''); L.push('MATRIZ DE RESULTADOS (tratamento × repetição)');
    var _reps=Math.max(1,parseInt(s.numRepeticoes)||1), _hdr='Trat'; for(var _r=1;_r<=_reps;_r++) _hdr+='\t'+_repLetter(_r);
    _vars.forEach(function(v){
      _avsM.forEach(function(a){
        if((a.variaveis||[]).indexOf(v)<0) return;
        L.push(''); L.push(v+' — '+(isoToBR(a.data)||''));
        L.push(_hdr);
        (s.tratamentos||[]).forEach(function(t){
          var line=t.id+_papelMarca(s,t.id);
          for(var r=1;r<=_reps;r++){ var val=_avNota(a,{key:_avRowKey(t.id,r),tratId:t.id,rep:r},v,s); line+='\t'+(val==null?'':val); }
          L.push(line);
        });
      });
    });
  }
  /* RESUMO consolidado: média de cada avaliação (+ % controle) e AUDPC numa tabela só, agrupado por variável */
  var _test=studyTestemunha(s), _avsR=_avsM;
  if(_avsR.length){
    /* médias POR AVALIAÇÃO (não por data): duas avaliações no mesmo dia se sobrescreviam e a 1ª sumia do resumo e do AUDPC */
    var _meansAv=_avsR.map(function(a){ return _avMeans(s,a); });
    /* A AACPD do registro segue a da tela (studyAudpcHtml): sem a prévia, sem
       data de grade incompleta, e só onde a tela calcula (nada de escala em
       nota, medida ou variável de sentido 'maior'). Antes as duas davam
       números diferentes para o mesmo estudo. */
    var _bv={}; _avsR.forEach(function(a,ai){ if(!a.data)return;
      var _pvR=false; try{ _pvR=(typeof _avEhPrevia==='function') && _avEhPrevia(s,a); }catch(e){}
      if(_pvR) return;
      (a.variaveis||[]).forEach(function(v){
        try{ if(_avNotasFaltando(s,a,v)>0) return; }catch(e){}
        (_bv[v]=_bv[v]||[]).push({date:a.data,m:_meansAv[ai]}); }); });
    function _semAudpc(v){
      try{
        var _ac=_avCfgDoEstudo(s,v), _ar=(_ac&&_ac.varcfg||{})[v]||{};
        if(_ar.calculoControle==='nenhum'||(_avTipo(_ac,v)==='escala'&&_ar.escalaModo==='nota')) return true;
        if(_avSentido(_ac,v)==='maior') return true;
        if(s.tipoEstudo==='Fungo in vitro' && window.BioensaioCore && BioensaioCore.papelDaVariavel('placa',v)==='diametro') return true;
      }catch(e){}
      return false;
    }
    function _audpc(v,tr){ return _audpcPorDia(_bv[v], v, tr); }
    L.push(''); L.push('RESUMO — média por avaliação · (% controle vs testemunha '+_test+'; em medida como altura ou produtividade, ± % sobre a testemunha) · AACPD');
    var _rh='Variável\tTrat'; _avsR.forEach(function(a){ _rh+='\t'+(isoToBR(a.data)||''); }); _rh+='\tAACPD';
    L.push(_rh);
    _vars.forEach(function(v){
      s.tratamentos.forEach(function(t){
        var isT=(t.id===_test), line=v+'\t'+t.id+_papelMarca(s,t.id);
        _avsR.forEach(function(a,ai){
          var mm=_meansAv[ai], mv=mm[t.id]&&mm[t.id][v], _rf=((a.varcfg||{})[v]||{}).referencia||_test, tm=mm[_rf]&&mm[_rf][v];
          var cell=(mv!=null?String(_avMediaTxt(mv)):'');
          if(t.id!==_rf){ var _c=_avEficacia(s,a,v,t.id,tm,mv); if(_c!=null) cell+=' ('+(_avEhMedida(a,v)&&_c>0?'+':'')+_r1t(_c)+'%)'; }
          line+='\t'+cell;
        });
        var _med=_avsR.some(function(a){ return (a.variaveis||[]).indexOf(v)>=0 && _avEhMedida(a,v); });
        if(!_med && _semAudpc(v)) _med=true;
        var au=_med?null:_audpc(v,t.id), _rfA=((_avCfgDoEstudo(s,v)||{}).varcfg||{})[v], _rfA=(_rfA&&_rfA.referencia)||_test, tau=_med?null:_audpc(v,_rfA), ac=(au!=null?String(Math.round(au)):'');
        if(t.id!==_rfA && tau!=null && tau>0 && au!=null) ac+=' ('+_r1t((tau-au)/tau*100)+'%)';
        line+='\t'+ac;
        L.push(line);
      });
    });
  }
  /* ESTATÍSTICA — ANOVA-DBC + Tukey 5% por avaliação/variável (médias + letras + F/p/CV) */
  if(_avsM.length){
    L.push(''); L.push('ESTATÍSTICA — comparação de médias (motor BioEstat; ANOVA-DBC rápida como reserva). Mesma letra = não difere.');
    _vars.forEach(function(v){
      _avsM.forEach(function(a){
        if((a.variaveis||[]).indexOf(v)<0) return;
        var be=(typeof _bioestatResumo==='function')?_bioestatResumo(qid,s,a,v):null;
        L.push('');
        var _pvT=false; try{ _pvT=_avEhPrevia(s,a); }catch(e){}
        if(be){
          L.push(v+' — '+(isoToBR(a.data)||'')+(_pvT?' (prévia)':'')+'\t'+(be.metodo||'comparação')+(be.p!=null?'\t'+(be.pTexto||_pTxt(_pNum(be.p))):'')+(be.tipo?'\t'+be.tipo:'')+(be.transform?'\ttransf: '+be.transform:'')+'\t(motor BioEstat)'+(_pvT?'\t'+_statPreviaTxt(be.p):''));
          L.push('Trat\tProduto\tMédia\tGrupo');
          (be.order||[]).forEach(function(tid){ var t=(s.tratamentos||[]).find(function(x){return x.id===tid;})||{}; var mv=be.vals&&be.vals[tid]; L.push(tid+_papelMarca(s,tid)+'\t'+(typeof tratNomeExportado==='function'?tratNomeExportado(s,t):(t.produto||''))+'\t'+(mv!=null?_avMediaTxt(mv):'')+'\t'+(_pvT?'':(be.letras[tid]||''))); });
          return;
        }
        var st=(typeof statDBC==='function')?statDBC(s,a,v):null;
        if(!st){ L.push(v+' — '+(isoToBR(a.data)||'')+'\t(insuficiente ou desbalanceado para ANOVA)'); return; }
        if(st.semResiduo){ L.push(v+' — '+(isoToBR(a.data)||'')+'\tsem variação residual: teste F não calculável'); }
        else L.push(v+' — '+(isoToBR(a.data)||'')+(_pvT?' (prévia)':'')+'\tF='+_r1t(st.F)+'\t'+_pTxt(_pNum(st.p))+'\tCV='+_avMediaTxt(st.cv)+'%\t'+(_pvT?_statPreviaTxt(st.p):(st.sig?'significativo':'ns'))+'\t('+(st.rotuloAnova||'ANOVA-DBC')+' rápida — motor não rodou)');
        L.push('Trat\tProduto\tMédia\tLetra');
        (st.order||(s.tratamentos||[]).map(function(t){return t.id;})).forEach(function(tid){
          var t=(s.tratamentos||[]).find(function(x){return x.id===tid;})||{};
          L.push(tid+_papelMarca(s,tid)+'\t'+(typeof tratNomeExportado==='function'?tratNomeExportado(s,t):(t.produto||''))+'\t'+_avMediaTxt(st.tMean[tid])+'\t'+(_pvT?'':(st.letras[tid]||'')));
        });
      });
    });
  }
  var ds=[]; if(s.dataInicio)ds.push(s.dataInicio);
  (s.aplicacoes||[]).forEach(function(a){ if(a.data)ds.push(a.data); });
  (s.avaliacoes||[]).forEach(function(a){ if(a.data)ds.push(a.data); });
  ds=ds.filter(Boolean).sort();
  var today=todayISO(), from, to;
  if(ds.length){ from=ds[0]; to=_isoShift(ds[ds.length-1],15); if(to>today)to=today; if(from>=to)from=_isoShift(to,-45); }
  else { from=_isoShift(today,-180); to=today; }
  return { text:L.join('\n'), from:from, to:to };
}
function studyFetchNdvi(qid,from,to,cb){
  ensureQGEO(); var pts=QGEO&&QGEO[qid]; if(!pts){ cb(null,'sem geometria'); return; }
  var ring=pts.map(function(p){return [p[1],p[0]];}); ring.push(ring[0]);
  var geom={type:'Polygon',coordinates:[ring]};
  proxyFetch(NDVI_PROXY+'/stats?index=NDVI&from='+from+'&to='+to+'&geom='+encodeURIComponent(JSON.stringify(geom)))
   .then(function(r){return r.json();}).then(function(arr){ if(arr&&arr.error){cb(null,arr.error);return;} cb(arr||[]); })
   .catch(function(){ cb(null,'Servidor NDVI fora do ar (pode estar acordando ~50s).'); });
}

/* ===================== ANÁLISE ESTATÍSTICA (BioEstat embutido em estatistica/) =====================
   Monta a matriz longa (Tratamento/Repeticao/Variavel/Valor + contexto) da avaliação do estudo,
   passa via localStorage e abre o BioEstat num iframe. Modo 'analise' (Geral) ou 'forense'. */
/* ===== O EIXO DO TEMPO DO ESTUDO ==========================================
   Bioensaio de bancada lê em HORAS — knockdown a 2, 12 e 24 HAT — e as três
   leituras caem no MESMO DIA. Pela data elas são o mesmo ponto: a tabela que
   ia para o motor levava `Data_avaliacao` e mais nada, então as três viravam
   36 linhas indistinguíveis e o modo Tempo ficava sem o eixo que é a razão de
   ele existir. O dado sempre esteve lá, em `momento:{valor,unidade}`.

   A unidade sai como o ensaio foi lido: se TODA avaliação declara HAT, o eixo
   vai em horas (é assim que se lê uma CL/TL de choque); senão vai em dias,
   contados da primeira avaliação — que é o que o campo espera.

   Devolve null quando não há eixo: um ponto só não é tempo, e mandar a coluna
   assim mesmo faria o motor aceitar uma curva de um ponto. */
/* O RÓTULO DA AVALIAÇÃO QUE VAI PARA O MOTOR. É a data; quando duas ou mais
   avaliações caem no mesmo dia (bioensaio lido a 1, 2 e 4 HAT), a data sozinha
   as juntava: a triagem forense via o mesmo pote três vezes como duplicata
   exata, o filtro de data do "Configurar análise" punha três observações por
   tratamento × bloco na ANOVA e as medidas repetidas perdiam o tempo
   (revisão 20/12). Só nesses dias o rótulo ganha o momento (ou a hora, ou o
   número da avaliação); nos outros continua a data de sempre. */
function _bioestatDataRotulo(study, a){
  var base=(typeof isoToBR==='function'&&isoToBR(a&&a.data))||(a&&a.data)||'';
  if(!a||!a.data) return base;
  var mesmas=((study&&study.avaliacoes)||[]).filter(function(x){ return x&&x.data===a.data; });
  if(mesmas.length<2) return base;
  var m=a.momento;
  if(m&&m.valor!=null&&m.valor!==''&&m.unidade) return base+' · '+String(m.valor).replace('.',',')+' '+m.unidade;
  if(a.hora) return base+' · '+String(a.hora).slice(0,5);
  var ord=((study&&study.avaliacoes)||[]).filter(Boolean).slice().sort(function(x,y){ return String(x.data||'').localeCompare(String(y.data||'')); });
  return base+' · AV '+(ord.indexOf(a)+1);
}
function _bioestatEixoTempo(study){
  var avs=(study&&study.avaliacoes||[]).filter(Boolean);
  if(avs.length<2) return null;
  var datas=avs.map(function(a){ return pD(isoToBR(a.data))||pD(a.data); });
  var base=null; datas.forEach(function(d){ if(d&&(!base||d<base)) base=d; });
  var soHAT=avs.every(function(a){
    return a.momento && a.momento.unidade==='HAT' &&
           isFinite(parseFloat(String(a.momento.valor).replace(',','.')));
  });
  /* Com várias aplicações, "7 DAT" e "2 HAT" contam da aplicação anterior à
     leitura: 7 DAT da 1ª e 7 DAT da 2ª viravam o mesmo tempo e o modelo no
     tempo juntava as duas leituras (rodada de 22/12). Depois da 1ª aplicação,
     o tempo passa a contar da 1ª: soma-se a distância entre as aplicações. */
  var apls=_aplicacoesOrdem(study);
  var mapa={}, distintos={};
  avs.forEach(function(a,i){
    var ref=_aplRefMomento(apls, datas[i], avMomento(a,null)), off=ref>0?daysBetween(apls[0],apls[ref]):0;
    var v;
    if(soHAT) v=avMomento(a,null).valor+off*24;
    else if(a.momento && (a.momento.unidade==='HAT'||a.momento.unidade==='DAT')) v=avMomento(a,null).dias+off;
    else v=(datas[i]&&base)?daysBetween(base,datas[i]):0;
    if(!isFinite(v)) v=0;
    mapa[a.id||a.data]=v; distintos[String(v)]=1;
  });
  if(Object.keys(distintos).length<2) return null;
  return { valores:mapa, unidade:(soHAT?'HAT':'dias') };
}
/* n de mortos/afetados e N de avaliados existem só na variável do tipo RAZÃO
   (app.js: "Lança n (mortos/afetados) e N (avaliados)"). O modo Tempo conta
   SOBREVIVENTES, então o que viaja é N e N-n. */
function _bioestatContagem(av,v,key){
  if(_avTipo(av,v)!=='razao') return null;
  /* Leitura dupla: a nota é a média dos dois avaliadores, mas av.bruto guarda o
     n/N de quem gravou por último. Mandar esse n/N faria o motor (GLM binomial)
     analisar a leitura de UM avaliador. Sem o par, ele usa a nota consolidada. */
  if(typeof avDupla==='function'&&avDupla(av)) return null;
  var cel=_avCel(av,key,v,false); if(!cel) return null;
  var n=_numBR(cel.n,NaN), N=_numBR(cel.N,NaN);
  if(!isFinite(n)||!isFinite(N)||!(N>0)) return null;
  if(n<0) n=0; if(n>N) n=N;
  return { total:N, vivos:N-n };
}
/* Quadrado latino e parcela subdividida mandam ao motor o que o DBC não
   precisa: a COLUNA de cada parcela (a linha é a repetição) e o nível de cada
   fator. Sem essas colunas a análise cairia num DBC comum, com o erro errado. */
function _bioestatDelineamentoExtras(study){
  if(!study) return null;
  if(study.desenho==='dql'){
    var rz=null; try{ rz=ensureStudyRandomizacao(study); }catch(e){}
    var col={}; ((rz&&rz.ordem)||[]).forEach(function(p){ if(p&&p.colQL) col[p.tratId+'|'+parseInt(p.rep)]=p.colQL; });
    return {header:['Coluna'], valores:function(t,r){ var c=col[t.id+'|'+r]; return [c==null?'':'C'+c]; }};
  }
  if(study.desenho==='subdividida'){
    return {header:['FatorA','FatorB'], valores:function(t){ return [String(t.nivelA||'').trim(), String(t.nivelB||'').trim()]; }};
  }
  return null;
}
function _bioestatDelineamentoPayload(study){
  return ['dic','dql','subdividida'].indexOf(study&&study.desenho)>=0?study.desenho:'dbc';
}
function _bioestatAoa(qid, study){
  var q=data[qid]||{};
  var loc=(typeof LOCAIS!=='undefined' && typeof QLOCAL!=='undefined' && LOCAIS[QLOCAL[qid]])||{};
  var locNome=loc.nome||'';
  var qn=(typeof quadraNome==='function')?quadraNome(qid):qid;
  var reps=Math.max(1,parseInt(study.numRepeticoes)||1);
  var trats=study.tratamentos||[];
  /* A mesma dose que o cartão manda ao motor automático vai também neste
     caminho, que é o da tela de estatística completa. Fossem tabelas
     diferentes, a análise manual e a automática partiriam de dados diferentes —
     e a divergência apareceria só no relatório. */
  var serie=null; try{ serie=_doseSerieDoEstudo(study); }catch(e){}
  var eixo=null; try{ eixo=_bioestatEixoTempo(study); }catch(e){}
  var temRazao=(study.avaliacoes||[]).some(function(a){
    return (a.variaveis||[]).some(function(v){ return _avTipo(a,v)==='razao'; });
  });
  var header=['Local','Quadra','Cultura','Estudo','Data_avaliacao','Tipo','BBCH','Tratamento','Repeticao','Produto','Variavel','Valor'];
  if(serie) header.push('Dose');
  if(eixo) header.push('Tempo');
  if(temRazao) header.push('N_total','N_vivos');
  var _dx=_bioestatDelineamentoExtras(study);
  if(_dx) header=header.concat(_dx.header);
  var rows=[header];
  (study.avaliacoes||[]).forEach(function(a){
    (a.variaveis||[]).forEach(function(v){
      trats.forEach(function(t){
        /* Série de doses: padrão positivo e testemunha sem alvo não têm dose, e
           o motor recusava a tabela inteira ("resposta observada sem dose"). O
           job automático (_bioestatJobAoa) já os deixava de fora. */
        if(serie&&(t.papelControle==='sem_alvo'||t.papelControle==='positivo')) return;
        for(var r=1;r<=reps;r++){
          var key=_avRowKey(t.id,r);
          var val=_avNota(a,{key:key,tratId:t.id,rep:r},v,study);
          if(val==null||String(val).trim()==='') continue;
          var linha=[locNome, qn, studyCultura(study,q), (study.codigo||study.nome||study.id), (typeof _bioestatDataRotulo==='function'?_bioestatDataRotulo(study,a):(isoToBR(a.data)||a.data||'')), (a.tipo||''), (a.bbch||''), t.id, r, (t.produto||''), v, val];
          if(serie) linha.push(serie.doses[t.id]!=null?serie.doses[t.id]:'');
          if(eixo){ var tv=eixo.valores[a.id||a.data]; linha.push(tv==null?'':tv); }
          if(temRazao){
            var c=_bioestatContagem(a,v,key);
            linha.push(c?c.total:'', c?c.vivos:'');
          }
          if(_dx) linha=linha.concat(_dx.valores(t,r));
          rows.push(linha);
        }
      });
    });
  });
  return rows;
}
function openBioestat(qid, sid, modo){
  var q=data[qid]||{}, s=(q.estudos||[]).find(function(x){return x.id===sid;});
  if(!s){ alert('Estudo não encontrado.'); return; }
  s=(typeof normalizeStudy==='function')?normalizeStudy(s):s;
  if(s.desenho==='faixas'&&modo!=='forense'){
    alert('Faixas únicas por tratamento permitem descrição, mas os trechos não são repetições independentes. Consulte as médias e os dados individuais na avaliação.');
    return;
  }
  var aoa=_bioestatAoa(qid, s);
  if(aoa.length<2){ alert('Esta avaliação ainda não tem valores preenchidos para analisar.'); return; }
  var resp=''; try{ resp=(typeof _currentUserName==='function'?_currentUserName():'')||(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''; }catch(e){}
  var tipo=''; (s.avaliacoes||[]).some(function(a){ if(a.tipo){ tipo=a.tipo; return true; } return false; });
  var doseUnit=_doseUnidadeMotor(s);
  var loc=(typeof LOCAIS!=='undefined'&&typeof QLOCAL!=='undefined'&&LOCAIS[QLOCAL[qid]])||{};
  var payload={ aoa:aoa, modo:(modo||'analise'), titulo:(s.codigo||s.nome||s.id),
    responsavel:resp, tipo:tipo, doseUnit:doseUnit, local:(loc.nome||''),
    quadra:(typeof quadraNome==='function'?quadraNome(qid):qid), delineamento:_bioestatDelineamentoPayload(s), fatoresSub:(s.desenho==='subdividida'?(s.fatoresSub||null):null) };
  var controles=(s.tratamentos||[]).filter(function(t){return !!t.testemunha;});
  payload.controle=controles.length===1?controles[0].id:'';
  /* Croqui e versão para o ZIP de reprodução da estatística: a ordem das
     parcelas no campo (posição e código) e a versão do Agracta. Só lê o que o
     estudo já guarda; não sorteia nem regrava a randomização. */
  try{
    var rzG=s.randomizacao, idsT=(s.tratamentos||[]).map(function(t){ return t.id; });
    if(rzG && Array.isArray(rzG.ordem)) payload.parcelas=rzG.ordem.filter(function(p){ return p && p.tratId!=null; }).map(function(p){
      var tn=p.tratNum||idsT.indexOf(p.tratId)+1, rep=parseInt(p.rep,10);
      return {tratamento:String(p.tratId), repeticao:String(rep), posicao:p.parcela!=null?p.parcela:'',
        campo:String(p.campo||(typeof _campoCode==='function'?_campoCode(tn,rep):'')), coluna:p.colQL!=null?p.colQL:''};
    });
  }catch(e){}
  try{ var rtV=parseInt(window.AgractaRuntime&&window.AgractaRuntime.version,10); if(isFinite(rtV)) payload.versaoAgracta=rtV; }catch(e){}
  payload.tipos={};payload.sentidos={};
  /* O tipo de cada variável sai da avaliação mais RECENTE, e razão n/N vence:
     a prévia (AV1) lida antes de o protocolo virar n/N mandava "contagem", e a
     análise abria em Poisson/binomial negativa enquanto o painel usava binomial
     (estudo completo, 21/12). */
  (s.avaliacoes||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||'')); }).forEach(function(av){(av.variaveis||[]).forEach(function(v){
    var t=_avTipo(av,v); if(payload.tipos[v]!=='razao') payload.tipos[v]=t;
    payload.sentidos[v]=_avSentido(av,v)==='maior';
  });});
  try{ localStorage.setItem('agracta-bioestat-handoff', JSON.stringify(payload)); }
  catch(e){ alert('Não foi possível preparar os dados para a análise.'); return; }
  _openBioestatFrame(modo);
}
/* =================== GRÁFICOS DO ESTUDO — prancha de resultados ===================
   Monta a folha de figuras a partir das avaliações reais. Com duas ou mais
   avaliações a análise sai sobre a AACPD; com uma só não há área sob a curva e
   ela recai sobre a severidade daquela data. Exige a grade completa (todo
   tratamento x bloco x avaliação preenchido). Quando falta
   algo, diz o que falta em vez de desenhar um gráfico pela metade. */
/* Variáveis (alvos) que têm ao menos UMA nota lançada — variável declarada e vazia
   só enche o menu e sempre falhou na hora de montar a folha. */
function _pranchaVariaveis(s){
  var c={}, A=(typeof AvaliacaoCore!=='undefined'?AvaliacaoCore:(typeof window!=='undefined'&&window.AvaliacaoCore));
  (s.avaliacoes||[]).forEach(function(a){
    if(!a||(a.duplaLeitura&&A&&typeof A.emCegamento==='function'&&A.emCegamento(s,a))) return;
    var notas=a.notas||{};
    (a.variaveis||[]).forEach(function(v){
      var tem=false;
      for(var k in notas){ var r=notas[k]; if(r&&r[v]!=null&&String(r[v]).trim()!==''){ tem=true; break; } }
      if(tem) c[v]=(c[v]||0)+1;
    });
  });
  return Object.keys(c).sort(function(x,y){ return c[y]-c[x]; });
}
/* Data-base do DAA. Antes exigia aplicação registrada ou início programado e, sem
   isso, a prancha inteira morria — mesmo com avaliações datadas. Agora cai para a
   1ª avaliação e diz de onde veio, pra o rótulo não mentir "dias após a aplicação". */
function _pranchaBase(s){
  var base=null;
  (s.aplicacoes||[]).forEach(function(a){ var d=pD(isoToBR(a.data))||pD(a.data); if(d && (!base || d<base)) base=d; });
  if(base) return {data:base, fonte:'aplicacao'};
  base=pD(isoToBR(s.dataInicio))||pD(s.dataInicio);
  if(base) return {data:base, fonte:'inicio'};
  (s.avaliacoes||[]).forEach(function(a){ var d=pD(isoToBR(a.data))||pD(a.data); if(d && (!base || d<base)) base=d; });
  return base?{data:base, fonte:'avaliacao'}:{data:null, fonte:''};
}
/* Datas utilizáveis de uma variável.
   Duas teimosias antigas viravam "não dá pra gerar":
     - avaliação no dia da aplicação (DAA 0) era descartada junto com a pré-aplicação;
     - UMA célula vazia em UMA data bloqueava a folha inteira.
   Agora a pré-aplicação (DAA<0) continua fora (é linha de base, não resultado), o DAA 0
   entra quando não há nada depois, e a data incompleta é DESCARTADA com aviso — só falha
   quando não sobra nenhuma data com a grade cheia. */
/* AVALIAÇÃO INCOMPLETA (rodada da 4.7.8). A folha de gráficos já deixava de
   fora a data com grade incompleta, mas a AACPD, o ranking e a exportação para
   o ARM usavam a média do que estava lançado: uma AV 2 com metade das notas
   entrava na curva, o ranking escolhia justamente essa data e as contagens de
   avaliações não batiam entre as telas. Esta é a régua única: quantas notas
   faltam na grade da variável (em faixas, quantos tratamentos sem nenhum
   trecho lido, a mesma regra de _pranchaDatas). 0 = completa. */
/* CÉLULA QUE NÃO FALTA. Parcela perdida (a partir da data declarada) e
   variável marcada como "não se avalia" neste tratamento ficam vazias por
   definição. Contá-las como nota faltando deixava toda avaliação depois da
   perda "incompleta": fora da AACPD e da prancha, e a pendência pedindo a
   nota da parcela perdida (revisão 20/12). */
function _avCelulaFora(s, av, row, v){
  try{
    var C=(typeof window!=='undefined'&&window.AvaliacaoCore)||(typeof AvaliacaoCore!=='undefined'?AvaliacaoCore:null);
    if(!C) return false;
    return !!(C.naoAplicavel(av,row,v) || C.perdida(s,row,av));
  }catch(e){ return false; }
}
function _avNotasFaltando(s, av, v){
  if(!s||!av||!v) return 0;
  var trats=(s.tratamentos||[]).filter(function(t){ return t&&t.id; }), reps=Math.max(1,parseInt(s.numRepeticoes)||1);
  var faixa=(s.desenho==='faixas'), faltam=0;
  trats.forEach(function(t){
    var lidos=0, vazios=0, conta=0;
    for(var r=1;r<=reps;r++){
      var row={key:_avRowKey(t.id,r),tratId:t.id,rep:r};
      if(typeof _avCelulaFora==='function' && _avCelulaFora(s,av,row,v)) continue;
      conta++;
      var raw=_avNota(av,row,v,s);
      if(isNaN(parseFloat(String(raw==null?'':raw).replace(',','.')))) vazios++; else lidos++;
    }
    if(faixa){ if(conta && !lidos) faltam++; } else faltam+=vazios;
  });
  return faltam;
}
/* Avaliações da variável que têm alguma nota lançada mas não todas. */
function _avIncompletas(s, v){
  return (s&&s.avaliacoes||[]).filter(function(a){
    if(!a||(a.variaveis||[]).indexOf(v)<0) return false;
    var m=_avMeans(s,a); if(!Object.keys(m).some(function(k){ return m[k]&&m[k][v]!=null; })) return false;
    return _avNotasFaltando(s,a,v)>0;
  });
}
/* O protocolo de avaliação diz em que datas cada variável é lida. A marca
   naoAvaliar vai para a avaliação quando a grade abre; uma avaliação gravada
   antes do protocolo não a tem, então a regra do protocolo é lida também. */
function _protocoloNaoAvalia(st, av, v){
  if(!av) return false;
  if((((av.varcfg||{})[v])||{}).naoAvaliar===true) return true;
  if(av.protocoloIgnorar || !st || !st.avaliacaoProtocolo || !av.data) return false;
  var r=((st.avaliacaoProtocolo.variaveis)||[]).find(function(x){ return x && x.nome===v; });
  return !!(r && Array.isArray(r.datas) && r.datas.length && r.datas.indexOf(av.data)<0);
}
/* Aplicações do estudo em ordem, e a que um momento declarado conta. "7 DAT"
   lido no dia da 2ª aplicação é o 7 DAT da 1ª: vale a aplicação que fica
   exatamente N dias antes; senão, a última até a data da leitura. */
function _aplicacoesOrdem(s){
  return (s&&s.aplicacoes||[]).map(function(a){ return pD(isoToBR(a.data))||pD(a.data); })
    .filter(function(x){ return x && !isNaN(x); }).sort(function(a,b){ return a-b; });
}
function _aplRefMomento(apls, d, mom){
  if(!d || !apls.length) return -1;
  if(mom && mom.unidade==='DAT'){
    for(var i=apls.length-1;i>=0;i--){ if(daysBetween(apls[i], d)===mom.valor) return i; }
  }
  /* HAT também conta da aplicação que fica à distância certa: "24 HAT" lido no
     dia da 2ª aplicação (um dia depois da 1ª) é o 24 HAT da 1ª, não da 2ª
     (achados do Antigravity, 23/12). Sem a hora da aplicação, a leitura cai no
     dia floor(h/24) depois dela, ou no seguinte se passou da meia-noite. */
  if(mom && mom.unidade==='HAT' && isFinite(mom.valor) && mom.valor>=0){
    var dd=Math.floor(mom.valor/24);
    for(var k=0;k<2;k++) for(var j=apls.length-1;j>=0;j--){ if(daysBetween(apls[j], d)===dd+k) return j; }
  }
  var ref=-1; apls.forEach(function(x,i){ if(x<=d) ref=i; });
  return ref;
}
/* MOMENTO DECLARADO COM VÁRIAS APLICAÇÕES. "7 DAT" é relativo à aplicação
   anterior à leitura: com duas aplicações, 11/12 (7 DAT da 1ª) e 18/12 (7 DAT
   da 2ª) tinham a mesma chave, a folha juntava as duas e o tempo das duas era
   7 dias (rodada de 22/12). Aqui o eixo vai em dias desde a 1ª aplicação, como
   a AACPD. DAT: os dias vêm da data da leitura. HAT: soma as horas à data da
   aplicação anterior. Depois da 1ª aplicação, o rótulo diz qual: "7 DAT (APL 2)".
   Sem aplicação, como era. */
function _momentoNaSerie(s, mom, d, base){
  if(!mom || !mom.explicito || !base || !d) return mom;
  var apls=_aplicacoesOrdem(s), ref=_aplRefMomento(apls, d, mom);
  if(ref<=0) return mom;
  var off=daysBetween(base, apls[ref]);
  if(mom.unidade==='DAT'){
    var dias=daysBetween(base, d);
    return Object.assign({}, mom, { dias:dias, chave:mom.chave+'@'+ref, rotulo:mom.rotulo+' (APL '+(ref+1)+')' });
  }
  var dh=off+mom.dias;
  return Object.assign({}, mom, { dias:dh, chave:mom.chave+'@'+ref, rotulo:mom.rotulo+' (APL '+(ref+1)+')' });
}
function _pranchaDatas(s, variavel, trats, reps, base){
  var todas=[], cegamento=0, _AvC=(typeof AvaliacaoCore!=='undefined'?AvaliacaoCore:(typeof window!=='undefined'&&window.AvaliacaoCore));
  (s.avaliacoes||[]).forEach(function(a){
    var d=pD(isoToBR(a.data))||pD(a.data); if(!d||isNaN(d)) return;
    if((a.variaveis||[]).indexOf(variavel)<0) return;
    if(a.duplaLeitura&&_AvC&&typeof _AvC.emCegamento==='function'&&_AvC.emCegamento(s,a)){ cegamento++; return; }
    /* Data em que o protocolo não avalia esta variável: não é data da série
       (nem "completa", nem "faltando"). Estudo completo, 20/12. */
    if(typeof _protocoloNaoAvalia==='function' && _protocoloNaoAvalia(s,a,variavel)) return;
    var daa=(base?daysBetween(base,d):0);
    var _pv=false; try{ _pv=_avEhPrevia(s,a); }catch(e){}
    todas.push({ av:a, daa:daa, data:d, mom:_momentoNaSerie(s, avMomento(a, daa), d, base), previa:_pv });
  });
  /* Ordena pelo MOMENTO, não pela data: quatro leituras do mesmo dia (1, 2, 4 e
     24 HAT) têm a mesma data e só o momento as separa. */
  todas.sort(function(x,y){ return (x.mom.dias-y.mom.dias) || (x.data-y.data); });
  /* A prévia é linha de base e fica fora, inclusive a do DIA da aplicação
     (_avEhPrevia: tipo "Prévia" ou hora antes de aplicar). O 0 DAA que não é
     prévia entra, como na AACPD: a folha dizia 6 datas e a AACPD contava 7 no
     mesmo estudo (CAMPO-02, 21/12). */
  var pos=todas.filter(function(x){ return x.mom.dias>=0 && !x.previa; });
  var usadas=pos;
  if(!usadas.length) usadas=todas;
  /* Deduplica pela CHAVE do momento. Antes era pelo DAA inteiro, e uma sequência
     de knockdown 1h/2h/4h/24h caía toda em DAA 0: as três primeiras sumiam da
     folha em silêncio. Com HAT declarado cada uma tem chave própria; sem HAT
     declarado a chave continua sendo o DAA, exatamente como era. */
  var vistos={}, unicas=[];
  usadas.forEach(function(x){ if(!vistos[x.mom.chave]){ vistos[x.mom.chave]=1; unicas.push(x); } });
  var completas=[], parciais=[];
  /* EM FAIXAS a grade "cheia" é outra coisa. Os trechos são subamostras da
     mesma faixa e a folha usa a MÉDIA deles (ver _pranchaPayload): a data
     serve quando todo tratamento tem ao menos um trecho lido. Um trecho que
     faltou num tratamento muda quantos entram na média dele, não invalida a
     data — e o número de trechos de cada um vai impresso na folha.
     `faltam` aqui conta TRATAMENTOS sem trecho nenhum. */
  var faixa=(s.desenho==='faixas');
  /* Célula fora (parcela perdida ou "não se avalia"). Tratamento fora em toda
     data da série (ex.: não se avalia esta variável) sai da folha desta
     variável; a testemunha nunca sai. Nos outros, a célula fora é parcela
     perdida: a data entra, e a folha faz a ANOVA sem ela (mínimos quadrados,
     Tukey-Kramer), desde que cada tratamento e cada bloco tenham parcela lida
     e sobre grau de liberdade no resíduo. Nota que falta (não declarada fora)
     continua deixando a data incompleta. Faixas e uma repetição: como antes. */
  var _fora=function(x,t,r){ return typeof _avCelulaFora==='function' && _avCelulaFora(s,x.av,{key:_avRowKey(t.id,r),tratId:t.id,rep:r},variavel); };
  var semAvaliar=[];
  if(!faixa && reps>=2 && unicas.length){
    var _idT=(typeof studyTestemunha==='function')?studyTestemunha(s):null;
    var fica=trats.filter(function(t){
      if(t.id===_idT) return true;
      var todaFora=unicas.every(function(x){ for(var r=1;r<=reps;r++) if(!_fora(x,t,r)) return false; return true; });
      if(todaFora) semAvaliar.push(t.id);
      return !todaFora;
    });
    if(fica.length>=2) trats=fica; else semAvaliar=[];
  }
  var dic=(s.desenho==='dic');
  unicas.forEach(function(x){
    var faltam=0, fora=0, perd=[];
    trats.forEach(function(t, ti){
      var lidos=0, conta=0;
      for(var r=1;r<=reps;r++){
        var row={key:_avRowKey(t.id,r),tratId:t.id,rep:r};
        if(_fora(x,t,r)){ if(!faixa){ fora++; perd.push([ti,r-1]); } continue; }
        conta++;
        var raw=_avNota(x.av,row,variavel,s);
        if(isNaN(parseFloat(String(raw==null?'':raw).replace(',','.')))){ if(!faixa) faltam++; }
        else lidos++;
      }
      if(faixa && conta && !lidos) faltam++;
    });
    var estimavel=false;
    if(!faltam && perd.length && reps>=2 && s.desenho!=='dql' && s.desenho!=='subdividida'){
      var k=trats.length, n=k*reps-perd.length;
      var lidoT=trats.map(function(_,ti){ return perd.filter(function(c){ return c[0]===ti; }).length<reps; });
      var lidoB=[]; for(var b=0;b<reps;b++) lidoB.push(perd.filter(function(c){ return c[1]===b; }).length<k);
      estimavel = lidoT.every(Boolean) && (dic || lidoB.every(Boolean)) && (n-k-(dic?0:reps-1))>=1;
    }
    x.fora=fora; x.perdidas=(estimavel?perd:[]);
    x.faltam=(estimavel?0:faltam+fora);
    (x.faltam?parciais:completas).push(x);
  });
  /* Dado degenerado: doença que não ocorreu (tudo zero) ou nota igual em todo mundo. A ANOVA
     divide por zero (QMerro=0 -> F e CV viram NaN), o Abbott divide pela testemunha zerada e
     as barras saem sem escala — a folha abria EM BRANCO. Melhor não oferecer e dizer por quê. */
  var vals=[];
  completas.forEach(function(x){ trats.forEach(function(t){ for(var r=1;r<=reps;r++){
    if(!faixa && _fora(x,t,r)) continue;
    var vv=parseFloat(String(_avNota(x.av,{key:_avRowKey(t.id,r),tratId:t.id,rep:r},variavel,s)||'').replace(',','.'));
    if(isFinite(vv)) vals.push(vv);
  } }); });
  var mx=vals.length?Math.max.apply(null,vals):0, mn=vals.length?Math.min.apply(null,vals):0;
  var degenerado = completas.length ? (mx===mn ? (mx===0?'zero':'iguais') : '') : '';
  return {usadas:completas, parciais:parciais, candidatas:unicas.length, comData:todas.length,
          descartadasPreAplicacao:(pos.length?todas.length-pos.length:0), degenerado:degenerado,
          trats:trats, semAvaliar:semAvaliar, cegamento:cegamento};
}
/* "falta 1 nota e 1 parcela perdida": a folha somava as duas e dizia "faltam 2
   notas" onde a ficha dizia "falta 1". */
function _pranchaFaltaTxt(total,fora){
  var n=Math.max(0,(total||0)-(fora||0)), f=fora||0, p=[];
  if(n) p.push((n===1?'falta ':'faltam ')+n+' '+_nP(n,'nota','notas'));
  if(f) p.push(f+' '+_nP(f,'parcela perdida ou não avaliada','parcelas perdidas ou não avaliadas'));
  return p.join(' e ');
}
/* Situação de cada variável (alvo) do estudo: o que dá pra gerar e, quando não dá, por quê. */
function _pranchaDiag(qid, sid){
  var q=data[qid]||{}, s=(q.estudos||[]).find(function(x){ return x && x.id===sid; });
  if(!s) return [];
  s=normalizeStudy(s);
  var trats=(s.tratamentos||[]).filter(function(t){ return t && t.id; });
  var reps=Math.max(1, parseInt(s.numRepeticoes)||1);
  var base=_pranchaBase(s);
  return _pranchaVariaveis(s).map(function(v){
    var o={variavel:v, datas:0, parciais:0, ok:false, motivo:''};
    if(trats.length<2){ o.motivo='precisa de ao menos 2 tratamentos'; return o; }
    /* Uma repetição não impede a FIGURA, só o teste: a folha sai descritiva
       (ver SEM_REP na prancha), e o botão diz isso antes de abrir. */
    /* Faixa única por tratamento também: os trechos são subamostras, e a
       folha sai com a média deles, descritiva (ver _pranchaPayload). */
    o.faixa=(s.desenho==='faixas');
    o.descritivo=(reps<2 || o.faixa);
    var dd=_pranchaDatas(s, v, trats, reps, base.data);
    o.datas=dd.usadas.length; o.parciais=dd.parciais.length;
    if(!dd.usadas.length){
      var _falt=dd.parciais.map(function(x){return x.faltam;}).reduce(function(a,b){return a+b;},0);
      var _fora=dd.parciais.map(function(x){return x.fora||0;}).reduce(function(a,b){return a+b;},0);
      o.motivo = dd.parciais.length
        ? (o.faixa
            ? ('nenhuma data com trecho lido em todos os tratamentos ('+dd.parciais.length+' '+_nP(dd.parciais.length,'data','datas')+' com tratamento sem trecho)')
            : (_fora && _fora===_falt
                ? ('parcela perdida ou tratamento que não se avalia sem estimativa possível em '+dd.parciais.length+' '+_nP(dd.parciais.length,'data','datas'))
                : ('grade incompleta em '+dd.parciais.length+' '+_nP(dd.parciais.length,'data','datas')+' — '+_pranchaFaltaTxt(_falt,_fora))))
        : 'sem avaliação com data utilizável';
      return o;
    }
    if(dd.degenerado){
      o.motivo = (dd.degenerado==='zero')
        ? 'sem ocorrência — todas as notas são zero, não há o que plotar'
        : 'sem variação — a nota é igual em todas as parcelas';
      return o;
    }
    o.ok=true;
    return o;
  });
}

function _openBioestatFrame(modo){
  var ov=document.getElementById('bioOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='bioOvl'; ov.style.cssText='position:fixed;inset:0;z-index:4000;background:#0a110a;display:flex;flex-direction:column'; document.body.appendChild(ov); }
  ov.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:var(--gp-s2,#101613);border-bottom:1px solid var(--gp-line,#26322b);color:var(--gp-text-2,#e8efe9);font:700 13px system-ui;flex:0 0 auto">'+
    '<span>'+(modo==='forense'?'Triagem forense':'Análise estatística')+'</span>'+
    '<button onclick="closeBioestat()" style="background:var(--gp-s2,#222);color:var(--gp-text-2,#ccc);border:none;border-radius:8px;padding:7px 12px;font-weight:800;cursor:pointer">Fechar</button>'+
  '</div>'+
  '<iframe id="bioFrame" title="Análise bioestatística" src="estatistica/index.html'+(modo==='forense'?'#forense':'')+'" style="flex:1 1 auto;width:100%;border:0;background:var(--gp-s2,#0a110a)"></iframe>';
  ov.style.display='flex';
}
function closeBioestat(){ var ov=document.getElementById('bioOvl'); if(ov){ var f=document.getElementById('bioFrame'); if(f) f.src='about:blank'; ov.style.display='none'; } }
var _bioAutoCache={}, _bioAutoQueue=[], _bioAutoPending={}, _bioAutoBusy=null, _bioEngineReady=false;
/* ===== QUANDO O ENSAIO É UMA SÉRIE DE DOSES ================================
   O motor estatístico do Agracta tem análise de dose-resposta completa —
   Abbott, GLM, intervalo de Fieller, comparação de curvas — e ela nunca rodou,
   porque a tabela mandada para ele não levava a DOSE.

   Ligar a dose sem critério seria pior que deixar desligado. Num rastreio de
   trinta produtos diferentes, cada um na sua dose, existe um número na coluna
   "dose" e ele NÃO forma curva nenhuma: ajustar uma CL50 ali produz um número
   plausível e sem sentido, com intervalo de confiança e tudo. Número errado com
   aparência de resultado e o pior tipo de erro, porque ninguem revisa.

   Serie de doses e uma coisa especifica: O MESMO item, em doses diferentes.
   Entao a dose so viaja quando isso se verifica:

     - os tratamentos com dose positiva apontam para o MESMO item (ou, sem
       vinculo de item, para o mesmo texto de produto);
     - ha ao menos TRES niveis de dose distintos — com dois pontos passa uma
       reta por qualquer lugar, e a curva nao tem o que dizer;
     - a unidade de dose e a mesma em todos, senao 1 L/ha e 1 g/ha entrariam
       como o mesmo "1".

   A testemunha (dose zero ou marcada como tal) entra junto: ela e o controle
   que o Abbott usa, e o motor a reconhece pela dose 0. ======================= */
function _doseSerieDoEstudo(study){
  var trats=((study||{}).tratamentos||[]).filter(function(t){ return t&&t.id&&t.papelControle!=='sem_alvo'&&t.papelControle!=='positivo'; });
  if(trats.length<3) return null;
  var itens={}, unidades={}, niveis={}, doses={}, comDose=0;
  var testemunha=''; try{ testemunha=studyTestemunha(study)||''; }catch(e){}
  trats.forEach(function(t){
    var ehTest=!!t.testemunha || t.id===testemunha;
    var v=(typeof _calcNum==='function')?_calcNum(t.dose):parseFloat(String(t.dose||'').replace(',','.'));
    if(!(v>0)){ if(ehTest) doses[t.id]=0; return; }   /* testemunha vale como dose 0 */
    doses[t.id]=v; comDose++;
    /* identidade do item: o vínculo estruturado primeiro; sem ele, o texto. */
    var comps=(typeof tratComponentes==='function')?tratComponentes(t):[];
    var id=(comps.length===1&&comps[0].itemId)?('i:'+comps[0].itemId)
          :('p:'+String(t.produto||'').trim().toLowerCase());
    itens[id]=1;
    var u=''; try{ u=(typeof doseUnidadeDe==='function')?doseUnidadeDe(study,t.dose):''; }catch(e){}
    if(!u && typeof _calcDoseUnit==='function'){ try{ u=_calcDoseUnit(t.dose); }catch(e){} }
    unidades[String(u||'').toLowerCase()]=1;
    niveis[v]=1;
  });
  if(comDose<3) return null;                       /* menos de 3 doses: sem curva */
  if(Object.keys(itens).length!==1) return null;   /* produtos diferentes: rastreio, nao curva */
  if(Object.keys(unidades).length!==1) return null;/* unidades misturadas */
  if(Object.keys(niveis).length<3) return null;    /* doses repetidas nao sao niveis */
  var un=Object.keys(unidades)[0];
  return {doses:doses, unidade:un, niveis:Object.keys(niveis).length, item:Object.keys(itens)[0]};
}

/* ===== ANÁLISE PLANEJADA NO CADASTRO (5.5.4) =============================
   estudo.estatisticaPlanejada = {posteste:'tukey'|'snk'|'scott_knott',
   covariavel:{modo:'previa'} | {modo:'variavel', variavel:'Estande'}}.
   Entra na assinatura do cache (_bioestatSignature já leva o campo), então
   mudar o teste ou a covariável recalcula o estudo em andamento. */
function _bioestatPlano(study){
  var ep=study&&study.estatisticaPlanejada;
  return (ep&&typeof ep==='object')?ep:{};
}
function _bioestatPosteste(study){
  var pt=_bioestatPlano(study).posteste;
  return (pt==='snk'||pt==='scott_knott')?pt:'tukey';
}
/* De onde vem a covariável desta avaliação/variável: a leitura prévia da
   MESMA variável, ou a primeira leitura de outra (estande). As prévias e a
   própria leitura que serve de covariável ficam sem: elas são a base. */
function _bioestatCovariavelFonte(study,av,v,qid){
  var cv=_bioestatPlano(study).covariavel; if(!cv||!av) return null;
  if(study.desenho==='dql'||study.desenho==='subdividida'||study.desenho==='faixas') return null;
  /* O motor não leva covariável em razão (x de n, GLM binomial) nem na curva de
     dose (série de doses, e a placa numa série de concentrações, que é a mesma
     série): a coluna fazia essas análises saírem com erro. Ficam como antes. */
  try{ if(typeof _avTipo==='function'&&_avTipo(av,v)==='razao') return null; }catch(e){}
  /* Série de doses só barra a covariável na variável que vai mesmo para a curva.
     Desde a 5.9.4 a variável de série que não é razão (ou placa de 4+ níveis)
     vai para ANOVA + Tukey, e ali a ANCOVA planejada vale (achados, 23/12). */
  try{
    if(typeof _doseSerieDoEstudo==='function'&&_doseSerieDoEstudo(study)){
      if(typeof _bioestatSerieNaCurva!=='function') return null;
      var _qid=qid; if(!_qid&&typeof data!=='undefined'&&data){ Object.keys(data).some(function(k){ var q=data[k]; if(q&&(q.estudos||[]).indexOf(study)>=0){ _qid=k; return true; } return false; }); }
      if(_bioestatSerieNaCurva(_qid,study,av,v)) return null;
    }
  }catch(e){ return null; }
  var avs=(study.avaliacoes||[]).slice();
  var temVar=function(x,nome){ return !!(x&&(x.variaveis||[]).indexOf(nome)>=0); };
  var ehPrevia=function(x){ try{ return _avEhPrevia(study,x); }catch(e){ return false; } };
  var porData=function(a,b){ return String(a.data||'').localeCompare(String(b.data||'')); };
  if(ehPrevia(av)) return null;
  if(cv.modo==='previa'){
    var pv=avs.filter(function(x){ return x!==av&&temVar(x,v)&&ehPrevia(x); }).sort(porData);
    return pv.length?{av:pv[pv.length-1],variavel:v,rotulo:v+' (prévia)'}:null;
  }
  if(cv.modo==='variavel'&&cv.variavel){
    if(cv.variavel===v) return null;
    var pr=avs.filter(function(x){ return temVar(x,cv.variavel); }).sort(porData)[0];
    if(!pr||pr===av) return null;
    return {av:pr,variavel:cv.variavel,rotulo:cv.variavel+' ('+((typeof isoToBR==='function'&&isoToBR(pr.data))||pr.data||'1ª leitura')+')'};
  }
  return null;
}
function _bioestatCovariavelNome(study,job){
  try{ var av=(study.avaliacoes||[]).find(function(x){ return x&&x.id===job.avId; });
       var f=_bioestatCovariavelFonte(study,av,job.variavel); return f?f.rotulo:''; }catch(e){ return ''; }
}
/* O teste escolhido no cadastro vem na frente; sem escolha, o de sempre. */
function _bioCmpEscolhido(cm){
  if(!cm) return null;
  if(cm.snk&&cm.snk.escolhido) return cm.snk;
  if(cm.scott_knott&&cm.scott_knott.escolhido) return cm.scott_knott;
  return null;
}
function _bioestatCovariavelHtml(a,nf,pf){
  var c=a&&a.covariavel; if(!c) return '';
  var h='Covariável '+esc(c.nome||'')+': inclinação '+nf(c.inclinacao,3)+' ('+_pTxt(pf(c.p_inclinacao))+')';
  if(c.cv_sem!=null&&c.cv_com!=null) h+=' · CV sem ela '+nf(c.cv_sem,2)+'%, com ela '+nf(c.cv_com,2)+'%';
  return '<div style="font-size:10px;color:var(--gp-text-2,#728078);margin-top:1px">'+h+'</div>';
}
/* Série de doses: a dose só vai ao motor quando a análise desta variável É a
   curva — x de n (CL50 por probit/logit) ou diâmetro de placa com 4+
   concentrações (CE50). Padrão positivo e referência sem alvo não têm dose e
   ficam fora só da curva. Nas outras variáveis a análise é comparação de médias
   por tratamento (ANOVA + Tukey) e eles entram, como em qualquer ensaio. */
function _bioestatSerieNaCurva(qid,study,av,v){
  var serie=null; try{ serie=_doseSerieDoEstudo(study); }catch(e){}
  if(!serie) return null;
  try{
    if(typeof _avTipo==='function'&&_avTipo(av,v)==='razao'&&!(typeof avDupla==='function'&&avDupla(av))) return serie;
  }catch(e){}
  try{
    if(typeof bioensaioMetodo==='function'&&bioensaioMetodo(study,qid)==='placa'&&
       BioensaioCore.papelDaVariavel('placa',v)==='diametro'&&serie.niveis>=4) return serie;
  }catch(e){}
  return null;
}
function _bioestatJobAoa(qid,study,av,v){
  var q=data[qid]||{}, loc=(typeof LOCAIS!=='undefined'&&typeof QLOCAL!=='undefined'&&LOCAIS[QLOCAL[qid]])||{};
  /* A DOSE só entra quando o ensaio É uma série de doses — ver
     `_doseSerieDoEstudo`. Com ela na tabela, o motor estatístico roteia para
     dose-resposta e devolve CL50/CE50 com intervalo de Fieller. Sem série, a
     coluna não existe e nada muda: rastreio de produtos diferentes continua
     saindo como comparação de médias, que é o que ele é. */
  var serie=_bioestatSerieNaCurva(qid,study,av,v);
  /* n de afetados e N de avaliados só existem em variável do tipo RAZÃO, e são
     exatamente o que a dose-resposta binomial pede (x de n). Sem eles o motor
     ainda ajusta a curva sobre a proporção, mas perde o peso amostral — então
     eles vão quando existem, e a coluna some quando não. */
  var tipo=(typeof _avTipo==='function')?_avTipo(av,v):'pct';
  var comNN=(tipo==='razao'); /* comparação de produtos também precisa do tamanho amostral */
  /* Leitura dupla: av.bruto é o n/N de UM avaliador (o último que gravou) e a
     nota é a média dos dois. Sem as colunas, o motor analisa a nota consolidada. */
  if(comNN&&typeof avDupla==='function'&&avDupla(av)) comNN=false;
  var header=['Local','Quadra','Cultura','Estudo','Data_avaliacao','Tipo','BBCH','Tratamento','Repeticao','Produto','Variavel','Valor'];
  if(serie) header.push('Dose');
  if(comNN) header=header.concat(['Afetados','N_total']);
  var _dx=_bioestatDelineamentoExtras(study);
  if(_dx) header=header.concat(_dx.header);
  var _cov=(typeof _bioestatCovariavelFonte==='function')?_bioestatCovariavelFonte(study,av,v,qid):null;
  if(_cov) header.push('Covariavel');
  var rows=[header];
  var reps=Math.max(1,parseInt(study.numRepeticoes)||1);
  (study.tratamentos||[]).forEach(function(t){ if(serie&&(t.papelControle==='sem_alvo'||t.papelControle==='positivo'))return;for(var r=1;r<=reps;r++){
    var key=_avRowKey(t.id,r);
    var raw=_avNota(av,{key:key,tratId:t.id,rep:r},v,study);
    if(raw==null||String(raw).trim()===''||isNaN(parseFloat(String(raw).replace(',','.'))))continue;
    var linha=[loc.nome||'',quadraNome(qid),studyCultura(study,q),study.codigo||study.id,(typeof _bioestatDataRotulo==='function'?_bioestatDataRotulo(study,av):(isoToBR(av.data)||av.data||'')),av.tipo||v,av.bbch||'',t.id,r,t.produto||'',v,raw];
    if(serie) linha.push(serie.doses[t.id]!=null?serie.doses[t.id]:'');
    if(comNN){
      var cel=(typeof _avCel==='function')?_avCel(av,key,v,false):null;
      var nn=(cel&&cel.n!=null&&cel.n!=='')?cel.n:'';
      var NN=(cel&&cel.N!=null&&cel.N!=='')?cel.N:'';
      /* Parcela sem o par completo entra sem os dois: meia informação faria o
         motor pesar essa linha como se n fosse a contagem inteira. */
      if(nn===''||NN===''){ nn=''; NN=''; }
      linha.push(nn, NN);
    }
    if(_dx) linha=linha.concat(_dx.valores(t,r));
    if(_cov){ var _cx=_avNota(_cov.av,{key:key,tratId:t.id,rep:r},_cov.variavel,study);
      linha.push((_cx==null||isNaN(parseFloat(String(_cx).replace(',','.'))))?'':_cx); }
    rows.push(linha);
  }});
  return rows;
}
/* Versão da casca do motor estatístico. Subir aqui força o navegador a buscar
   o estatistica/index.html novo — e com ele o app.js e os .py novos. */
var MOTOR_VERSAO='agracta-30'; /* 30: razão n/N sem par completo vai como % (não Poisson). 29: aviso de blocos baixos, DBC mantido (sem mudar o cálculo). */
/* MOTOR_VERSAO fazia DUAS coisas, e elas não andam juntas:
   (1) trocar a URL da engrenagem, para o navegador buscar a casca nova;
   (2) entrar na assinatura do cache, invalidando o que está guardado.

   Publicar tela nova no motor exige (1). Mas (1) arrastava (2) junto, e o
   resultado apareceu no campo: subir de agracta-12 para -13 -- que só
   acrescentou telas de planejamento, equivalência e curva -- apagou a
   estatística guardada de TODO aparelho. Quem abriu um estudo viu o painel
   sem gráfico nenhum, esperando o Pyodide recalcular do zero, minutos com a
   tela ocupada. Nada estava quebrado; estava recalculando o que já sabia.

   Então a assinatura passa a usar este outro número, que só muda quando o
   CÁLCULO muda -- rota diferente, fórmula diferente, correção de conta.
   Mexer só na tela do motor não mexe aqui.

   A versão 14 corrige a natureza da variável e os papéis forenses.
   A versão 16 tria cada VARIÁVEL uma vez, com todas as avaliações juntas.
   A versão 17 segue Robertson et al. (2007) na dose-resposta — resposta natural
   estimada com a testemunha no modelo, heterogeneidade só quando significativa —
   e leva a placa numa série de concentrações para a curva de dose (CE50).
   A versão 19 corrige a dose letal: ela é a estimativa pontual (theta - b0)/b1,
   como no PoloPlus, e não o centro do intervalo de Fieller, que só coincide
   com ela quando g = 0 (a DL90 do Schaefer, no livro, saía 19,4 em vez de 10,8).
   A versão 20 devolve o tamanho do efeito ao lado do p (ω² parcial, CV%, % contra
   a testemunha com IC de Fieller) e a interação tratamento × local.
   Resultados em cache precisam ser recalculados; fechamentos permanecem preservados. */
var MOTOR_CALCULO='agracta-41'; /* 41: log-rank com a variação entre arenas no erro; doses em ordem de número. 40: textos da triagem com vírgula decimal e parcelas perdidas ditas. 39: triagem forense 2.1 (uma parcela conta uma vez entre datas, cópia de data e de repetição); SNK na subdividida; testemunha do estudo na sobrevivência; CL extrapolada avisada. 38: Tukey no dado transformado em contagem e x de n (era GLM) e no DIC (era Dunn); tratamento sem variação fora do erro; homogeneidade não testada com 2 repetições. 37: notas todas iguais sem teste F; letras na mesma ordem em toda abertura; o p é o do teste que decidiu. 36: covariável planejada também na série de doses quando a variável vai para ANOVA; letras do Tukey-Kramer por insere-e-absorve. 35: série de doses — padrão positivo e referência sem alvo fora só da curva; na comparação de médias (ANOVA + Tukey) entram. 34: tempo de DAT/HAT conta da aplicação certa com várias aplicações. 33: parcela perdida compara por Tukey-Kramer (era t com Holm). 32: densidade por área (pústulas/cm²) com % de controle; seletividade sem controle. 31: razão n/N nunca vai como contagem (Poisson). 30: triagem forense em DIC sem papel de bloco (sem efeito de bloco nem ordem das repetições). 29: estrato sem variação (prévia T0 em zero) fica fora também dos testes de dígito, arredondamento, variância e extremos. 28: triagem forense não conta estrato sem variação (T0) como duplicidade. 27: Tukey é o teste de médias padrão; Scott-Knott só quando escolhido. 26: avisos da dose-resposta sem citação. 25: heterogeneidade como o PoloPlus (h > 1). 24: probit com covariância observada (EP e limites do PoloPlus). 22: contagem por média de subamostras vai como contínua; unidade da dose pelo estudo. 23: Scott-Knott com sigma0 por subgrupo, Henderson-Tilton com T0 da parcela, escala % declarada, parcela perdida fora */
/* O pedido de cálculo vale para ESTES dados (assinatura) e sobrevive a fechar o
   app: sem isto, reabrir escondia a estatística já calculada e guardada até
   alguém apertar o botão de novo. Mudou o dado, muda a assinatura e o pedido
   deixa de valer sozinho. */
var _bioSolicitado=(function(){ try{ return JSON.parse(localStorage.getItem('agracta-bio-solicitado')||'{}')||{}; }catch(e){ return {}; } })();
function _bioSolicitadoGravar(){ try{ localStorage.setItem('agracta-bio-solicitado',JSON.stringify(_bioSolicitado)); }catch(e){} }
function iniciarCalculosEstatisticos(qid,sid){
 var s=_estudoDe(qid,sid);if(!s||estudoFinalizado(s))return;
 _bioSolicitado[qid+'|'+sid]=_bioestatSignature(s);_bioSolicitadoGravar();
 _bioestatEnsureStudy(qid,sid);_bioestatRefreshOpen(_bioAutoCache[qid+'|'+sid]);
}
/* TEMPO REAL. O cálculo pesado esperava o toque em "Iniciar cálculos
   estatísticos" e, a cada nota nova, o pedido caducava e o botão voltava.
   Agora o estudo em andamento recalcula sozinho quando o dado muda: a ficha
   pede ao abrir/repintar, e a avaliação pede 1,5 s depois da última nota
   (sem isso cada "Salvar e próximo" largaria uma rodada inteira no motor).
   Estudo finalizado não recalcula: vale o que foi assinado. */
var _bioTempoRealT={};
function _bioTempoRealPedir(qid,sid,espera){
 var key=qid+'|'+sid;
 if(_bioTempoRealT[key]) clearTimeout(_bioTempoRealT[key]);
 _bioTempoRealT[key]=setTimeout(function(){
  delete _bioTempoRealT[key];
  var s=_estudoDe(qid,sid); if(!s||estudoFinalizado(s)) return;
  var sig=_bioestatSignature(s), c=_bioAutoCache[key];
  if(c&&c.sig===sig&&c.manual) return;
  _bioSolicitado[key]=sig; _bioSolicitadoGravar();
  _bioestatEnsureStudy(qid,sid); _bioestatRefreshOpen(_bioAutoCache[key]);
  try{ if(typeof avForenseCompletaPintar==='function') avForenseCompletaPintar(); }catch(e){}
 }, espera==null?1500:espera);
}
function _bioBotaoCalcular(qid,sid){return '<button type="button" class="btn-sm" onclick="iniciarCalculosEstatisticos('+esc(JSON.stringify(qid))+','+esc(JSON.stringify(sid))+')">Iniciar cálculos estatísticos</button>';}
function _bioestatJobs(qid,study){
  var jobs=[];
  if(study.desenho==='faixas') return jobs;
  (study.avaliacoes||[]).forEach(function(av){ (av.variaveis||[]).forEach(function(v){
    /* O protocolo não avalia esta variável nesta data: nada a analisar. */
    if(typeof _protocoloNaoAvalia==='function' && _protocoloNaoAvalia(study,av,v)) return;
    var aoa=_bioestatJobAoa(qid,study,av,v), groups={};
    aoa.slice(1).forEach(function(r){groups[r[7]]=(groups[r[7]]||0)+1;});
    if(Object.keys(groups).filter(function(k){return groups[k]>=2;}).length<2)return;
    var job={jobKey:(av.id||av.data)+'|'+v,avId:av.id,date:av.data,variavel:v,tipo:_avTipo(av,v),aoa:aoa};
    /* coluna calculada por fórmula (produtividade corrigida…): entra na análise como medida */
    if(typeof _avEhFormula==='function'&&_avEhFormula(av,v)) job.calculada=true;
    /* Contagem com subamostras: o valor da parcela é a MÉDIA das amostras (0,8
       lagarta/planta), e o modelo de contagem do motor exige inteiros — toda
       análise saía "Erro de cálculo: Uma contagem precisa conter inteiros".
       Média de contagens é uma medida contínua: vai como número. */
    if(job.tipo==='contagem' && aoa.slice(1).some(function(r){ var x=parseFloat(String(r[11]).replace(',','.')); return isFinite(x)&&Math.abs(x-Math.round(x))>1e-9; })) job.tipo='numero';
    /* Placa numa série de concentrações: a pergunta é a CE50, não quais doses
       diferem. Vai para a curva de dose sobre o CRESCIMENTO (diâmetro − disco),
       que é onde "metade da testemunha" tem sentido (Edgington et al., 1971).
       A curva de 4 parâmetros pede 4 concentrações positivas; com menos, fica a
       comparação de médias. */
    try{
      if(bioensaioMetodo(study,qid)==='placa' && BioensaioCore.papelDaVariavel('placa',v)==='diametro'){
        var _ser=_doseSerieDoEstudo(study);
        if(_ser && _ser.niveis>=4){ job.modelo='curva'; job.desconto=BioensaioCore.protocolo(study,'placa').discoMm||0; }
      }
    }catch(e){}
    jobs.push(job);
  }); });
  return jobs;
}
/* ===== A TRIAGEM FORENSE É POR VARIÁVEL, NÃO POR DATA =====================
   Triar avaliação por avaliação custava duas vezes. Poder: uma avaliação com
   5 tratamentos × 4 repetições tem 20 valores, pouco para dígito final,
   arredondamento e duplicata, que ficavam inconclusivos. Alarme: N triagens
   independentes somam N chances de falso positivo no mesmo estudo.
   Aqui cada variável é triada UMA vez, com todas as avaliações juntas; o motor
   trata cada data como um estrato (cada uma com a sua escala e os seus grupos)
   e soma o volume entre elas. Só entram as células que a análise já aceitou.
   `celulas` evita recalcular _bioestatJobs quando quem chama já tem. */
function _bioestatJobsForense(qid,study,celulas){
  var porVar={}, ordem=[];
  (celulas||_bioestatJobs(qid,study)).forEach(function(j){
    if(!j||!j.aoa||!j.aoa.length) return;
    /* Valor calculado não foi digitado: dígito final, arredondamento e
       duplicata não dizem nada sobre ele. A triagem olha as colunas de entrada. */
    if(j.calculada) return;
    if(!porVar[j.variavel]){ porVar[j.variavel]=[]; ordem.push(j.variavel); }
    porVar[j.variavel].push(j);
  });
  return ordem.map(function(v){
    var cs=porVar[v], linhas=[], datas={};
    cs.forEach(function(cj){ cj.aoa.slice(1).forEach(function(r){ linhas.push(r); }); if(cj.date) datas[cj.date]=1; });
    var ds=Object.keys(datas).sort(), br=function(x){ return isoToBR(x)||x; };
    return {jobKey:'__forense__|'+v, variavel:v, tipo:cs[0].tipo, datas:ds.length,
            datasTexto:ds.length>1?(br(ds[0])+' a '+br(ds[ds.length-1])):(ds.length?br(ds[0]):''),
            n:linhas.length, aoa:[cs[0].aoa[0]].concat(linhas)};
  });
}
/* ===== O CARTÃO DE TEMPO NASCE SOZINHO ====================================
   O painel calcula UMA avaliação por vez: cada cartão é um par (avaliação,
   variável). Sobrevivência no tempo é o contrário disso — ela precisa das
   leituras TODAS juntas —, então nunca teve como virar cartão, e sobrava só o
   caminho manual: abrir "Configurar análise", trocar para a aba Tempo, mandar
   rodar. Três botões para a análise que é a razão de existir do bioensaio.

   Este job é do estudo inteiro: uma variável, todas as avaliações. Só nasce
   quando há eixo de tempo e contagem de verdade — variável razão n/N, porque
   sobrevivência se conta em indivíduos, não em porcentagem. */
function _bioestatTempoAoa(qid,study,v){
  var aoa=_bioestatAoa(qid,study), cab=aoa[0];
  var iV=cab.indexOf('Variavel'), iT=cab.indexOf('Tempo'),
      iNT=cab.indexOf('N_total'), iNV=cab.indexOf('N_vivos');
  if(iV<0||iT<0||iNT<0||iNV<0) return null;
  var linhas=aoa.slice(1).filter(function(r){
    return r[iV]===v && r[iT]!=='' && r[iNT]!=='' && r[iNV]!=='';
  });
  var tempos={}, trats={};
  linhas.forEach(function(r){ tempos[String(r[iT])]=1; trats[String(r[7])]=1; });
  /* Curva pede ao menos dois pontos no tempo e dois tratamentos para comparar. */
  if(Object.keys(tempos).length<2 || Object.keys(trats).length<2) return null;
  return [cab].concat(linhas);
}
function _bioestatJobsTempo(qid,study){
  var out=[];
  if(!study || study.desenho==='faixas') return out;
  var eixo=null; try{ eixo=_bioestatEixoTempo(study); }catch(e){}
  if(!eixo) return out;
  var vars={};
  /* Sobrevivência no tempo é de quem MORRE: insetos mortos, knockdown,
     óbitos. Razão n/N também é incidência (folíolos com pústula, plantas com
     sintoma), e ali "vivos" não existe: o cartão dizia "mortalidade do
     controle 95%" e os "vivos" aumentavam de uma data para a outra (estudo
     completo, 20/12). Só variável que diz morte ou sobrevivência vira tempo. */
  var MORTE=/mortal|mort[oa]s?\b|morte|[óo]bito|sobreviv|vivos?\b|knock|derrub|paralis|letal/i;
  (study.avaliacoes||[]).forEach(function(av){ (av.variaveis||[]).forEach(function(v){
    if(_avTipo(av,v)==='razao' && MORTE.test(String(v))) vars[v]=1;
  }); });
  Object.keys(vars).forEach(function(v){
    var aoa=null; try{ aoa=_bioestatTempoAoa(qid,study,v); }catch(e){}
    if(aoa) out.push({jobKey:'__tempo__|'+v, variavel:v, unidade:eixo.unidade, aoa:aoa});
  });
  return out;
}
/* Conclusão da fila não significa sucesso científico. Cada retorno tem estado próprio. */
/* Notas todas iguais (ex.: fito 0 em todas as parcelas): o motor responde
   ok:false "Sem variação residual estimável". É resultado, não falha de
   cálculo — a tela dizia "Revisar falha de cálculo" (rodada 22/12). */
function _bioestatSemVariacao(r){ return !!(r && r.ok===false && /Sem varia[çc][ãa]o residual estim[áa]vel/i.test(String(r.erro||''))); }
function _bioestatEstadoResultado(r){
  if(!r) return 'pendente';
  if(r.ok===true) return 'calculado';
  if(_bioestatSemVariacao(r)) return 'sem_variacao';
  return 'erro';
}
function _bioestatConclusivo(r){ var e=_bioestatEstadoResultado(r); return e==='calculado'||e==='sem_variacao'; }
function _bioestatManifesto(qid,s){
  var out=[];
  var cel=_bioestatJobs(qid,s);
  cel.forEach(function(j){out.push({jobKey:j.jobKey,avId:j.avId||'',date:j.date||'',variavel:j.variavel,modo:'analise'});});
  _bioestatJobsForense(qid,s,cel).forEach(function(j){out.push({jobKey:j.jobKey,variavel:j.variavel,datas:j.datas,modo:'forense'});});
  _bioestatJobsTempo(qid,s).forEach(function(j){out.push({jobKey:j.jobKey,variavel:j.variavel,unidade:j.unidade,modo:'tempo'});});
  return out;
}
function _bioestatSnapshotAvancado(qid,s){
  var sig=_bioestatSignature(s), c=_bioAutoCache[qid+'|'+s.id], results={}, jobs=_bioestatManifesto(qid,s);
  if(c&&c.sig===sig) jobs.forEach(function(j){if(c.results[j.jobKey])results[j.jobKey]=c.results[j.jobKey];});
  var pendencias=jobs.filter(function(j){var _e=_bioestatEstadoResultado(results[j.jobKey]);return _e!=='calculado'&&_e!=='sem_variacao';}).map(function(j){return {jobKey:j.jobKey,estado:_bioestatEstadoResultado(results[j.jobKey]),motivo:(results[j.jobKey]||{}).erro||'Não calculado no fechamento'};});
  var indisponiveis=_bioestatPendentes(qid,s).map(function(j){return {avId:j.avId||'',date:j.date||'',variavel:j.variavel,motivo:'Sem comparação estatística: faltam repetições ou delineamento. As médias continuam valendo.'};});
  return JSON.parse(JSON.stringify({versao:1,geradoEm:new Date().toISOString(),motor:MOTOR_CALCULO,assinatura:sig,jobs:jobs,results:results,pendencias:pendencias,indisponiveis:indisponiveis,completo:jobs.length>0&&!pendencias.length&&!indisponiveis.length}));
}
/* "Tentar de novo" recomeça também o MOTOR: a página nova esquece o Python que
   não subiu e o worker que travou. Antes o botão recusava enquanto o estudo
   estava "carregando" — justamente quando ele mais fazia falta. */
function _bioestatRepetir(qid,sid){
  var s=_estudoDe(qid,sid), key=qid+'|'+sid;
  if(!s||estudoFinalizado(s))return;
  _bioestatReiniciarMotor();
  _bioestatDescartarFila(key);
  delete _bioAutoCache[key];
  _bioestatEnsureStudy(qid,sid);
  _bioestatPump();   /* o trabalho de outro estudo que estava na mesa volta a andar */
  _bioestatRefreshOpen(_bioAutoCache[key]);
}
function _bioestatSignature(study){
  var slim={motor:MOTOR_CALCULO,config:study.estatisticaPlanejada,protocolo:study.protocolo,desenho:study.desenho,r:study.numRepeticoes,t:(study.tratamentos||[]).map(function(t){return [t.id,t.produto,t.dose,t.testemunha,t.papelControle,t.nivelA,t.nivelB];}),fs:study.fatoresSub,pp:study.parcelasPerdidas,
    /* A unidade da dose sai escrita no resultado ("CE50 … L/ha") e a data da
       aplicação decide o que é prévia: mudou uma delas, o guardado não vale. */
    du:(typeof _doseUnidadeMotor==='function'?_doseUnidadeMotor(study):''),ap:(study.aplicacoes||[]).map(function(x){return [x&&x.id,x&&x.data,x&&x.hora,x&&x.horaInicio];}),
    a:(study.avaliacoes||[]).map(function(a){return [a.id,a.data,a.tipo,a.tipos,a.varcfg,a.momento,a.variaveis,a.notas,a.bruto].concat(a.duplaLeitura ? [AvaliacaoCore.emCegamento(study,a)] : []);})};
  return String(_hashSeed(JSON.stringify(slim)));
}
function _bioestatEnsureFrame(){
  var f=document.getElementById('bioEngineFrame');
  if(f)return f;
  f=document.createElement('iframe'); f.id='bioEngineFrame'; f.title='Motor estatístico Agracta';
  f.style.cssText='position:fixed;width:1px;height:1px;left:-9999px;top:-9999px;border:0;opacity:0;pointer-events:none';
  _bioEngineReady=false; _bioMotorEst.abrindo=0; _bioMotorEst.pronto=false;
  /* Pronto quando a página do motor diz "olá" (já escuta) ou termina de
     carregar — o que vier primeiro. Um iframe que não é mais o da vez não
     manda em nada. */
  f.onload=function(){ if(document.getElementById('bioEngineFrame')===f) _bioestatMotorAberto(); };
  /* O iframe do motor vinha SEM versão na URL. Como o navegador guarda o
     estatistica/index.html, uma correção no motor não chegava a quem já tinha
     aberto o app uma vez — seguia rodando o Python velho, calado. */
  f.src='estatistica/index.html?agracta_engine=1&v='+MOTOR_VERSAO;
  document.body.appendChild(f);
  _bioestatPrimeiroUso();
  _bioestatVigiar();
  return f;
}
function _bioestatMotorAberto(){
  if(_bioEngineReady) return;
  _bioEngineReady=true;
  _bioestatPump();
}
/* Primeiro uso neste aparelho? O Pyodide (~115 MB) fica no cache do service
   worker depois da primeira vez; sem ele, a espera é download, e a tela diz
   isso em vez de só "carregando". Sem Cache Storage, não se afirma nada. */
function _bioestatPrimeiroUso(){
  try{
    if(typeof caches==='undefined'||!caches||!caches.match){ _bioMotorEst.primeiroUso=null; return; }
    caches.match(new URL('estatistica/pyodide/pyodide.asm.wasm', location.href).href)
      .then(function(r){ _bioMotorEst.primeiroUso=!r; _bioestatStatusNaTela(); }, function(){ _bioMotorEst.primeiroUso=null; });
  }catch(e){ _bioMotorEst.primeiroUso=null; }
}
/* ===== CACHE DA ESTATÍSTICA NO APARELHO (IndexedDB, por assinatura) =======
   `_bioAutoCache` só existia em memória: fechar o app jogava fora minutos de
   Pyodide e o estudo reabria recalculando tudo do zero — no celular, com a
   tela travada durante isso. A assinatura do estudo já diz quando o resultado
   continua valendo (`_bioestatSignature` cobre desenho, repetições,
   tratamentos, avaliações e notas, mais a versão do motor), então o resultado
   passa a sobreviver ao fechamento. Dado mudou → assinatura muda → o cache
   antigo é ignorado e recalculado. Best-effort: sem IndexedDB nada muda. */
var _BIOC_DB='agracta-bioestat', _BIOC_STORE='cache', _BIOC_MAX=60;
function _biocOpen(){
  return new Promise(function(res,rej){
    try{
      if(typeof indexedDB==='undefined'||!indexedDB){ rej('sem indexedDB'); return; }
      var rq=indexedDB.open(_BIOC_DB,1);
      rq.onupgradeneeded=function(e){ var db=e.target.result; if(!db.objectStoreNames.contains(_BIOC_STORE)){ var os=db.createObjectStore(_BIOC_STORE,{keyPath:'k'}); os.createIndex('ts','ts'); } };
      rq.onsuccess=function(){ res(rq.result); };
      rq.onerror=function(){ rej(rq.error); };
    }catch(e){ rej(e); }
  });
}
function _biocLer(key){
  return _biocOpen().then(function(db){
    return new Promise(function(res){
      try{
        var tx=db.transaction(_BIOC_STORE,'readonly'), rq=tx.objectStore(_BIOC_STORE).get(key);
        rq.onsuccess=function(){ res(rq.result||null); };
        rq.onerror=function(){ res(null); };
        tx.oncomplete=function(){ try{db.close();}catch(_){} };
      }catch(e){ try{db.close();}catch(_){} res(null); }
    });
  }, function(){ return null; });
}
function _biocGravar(key,sig,results){
  try{
    _biocOpen().then(function(db){
      try{
        var tx=db.transaction(_BIOC_STORE,'readwrite'), os=tx.objectStore(_BIOC_STORE);
        os.put({k:key,sig:sig,ts:Date.now(),motor:MOTOR_CALCULO,results:results});
        /* poda pelo mais antigo: isto é conveniência de abertura, não arquivo.
           O que precisa durar está no estudo e na planilha exportada. */
        var cq=os.count(); cq.onsuccess=function(){ var n=cq.result; if(n>_BIOC_MAX){ var sobra=n-_BIOC_MAX; var cur=os.index('ts').openCursor(); cur.onsuccess=function(e){ var c=e.target.result; if(c&&sobra>0){ c.delete(); sobra--; c.continue(); } }; } };
        tx.oncomplete=function(){ try{db.close();}catch(_){} };
        tx.onerror=function(){ try{db.close();}catch(_){} };
      }catch(_){ try{db.close();}catch(__){} }
    }, function(){});
  }catch(e){}
}
/* Só grava cache PRONTO. Meio cálculo gravado reabriria como relatório
   completo com cartões faltando — e ninguém teria como saber disso. */
function _bioestatPersistir(c){
  if(!c||c.status!=='ready'||!c.results||!c.qid||!c.sid) return;
  /* Relatório com erro ou retorno inválido não vira cache reutilizável. */
  var ks=Object.keys(c.results);
  for(var i=0;i<ks.length;i++){ if(!_bioestatConclusivo(c.results[ks[i]])) return; }
  _biocGravar(c.qid+'|'+c.sid, c.sig, c.results);
}
function _bioestatEnsureStudy(qid,sid){
  var q=data[qid]||{}, study=(q.estudos||[]).find(function(s){return s.id===sid;}); if(!study)return;
  study=normalizeStudy(study);
  var key=qid+'|'+sid, sig=_bioestatSignature(study), jobs=_bioestatJobs(qid,study), c=_bioAutoCache[key];
  var manual=_bioSolicitado[key]===sig;
  var jobsT=manual?_bioestatJobsTempo(qid,study):[], jobsF=_bioestatJobsForense(qid,study,jobs);
  if(!manual)jobs=[];
  /* 'erro' também para aqui: refazer é do botão "Tentar de novo". Se cada
     repintura tentasse de novo, um erro no preparo virava laço sem fim. */
  if(c&&c.sig===sig&&c.manual===manual&&(c.status==='loading'||c.status==='ready'||c.status==='erro'))return;
  /* análise por avaliação/variável; triagem forense e curva de sobrevivência
     uma por variável, porque ambas são do estudo inteiro e não de uma data */
  var total=jobs.length+jobsF.length+jobsT.length;
  /* Os dados mudaram: o que esperava na fila era de uma grade que não existe
     mais. Ficava lá, e o motor calculava cada um só para jogar fora — a cada
     nota lançada, mais uma rodada inteira na frente da que importa. */
  _bioestatDescartarFila(key);
  c=_bioAutoCache[key]={sig:sig,manual:manual,status:total?'loading':'empty',done:0,total:total,results:{},qid:qid,sid:sid};
  if(!total)return;
  var seguiu=false;
  function seguir(sav){
    if(seguiu||_bioAutoCache[key]!==c) return;   /* outro cálculo já tomou o lugar deste */
    seguiu=true;
    if(sav&&sav.sig===sig&&sav.motor===MOTOR_CALCULO&&sav.results){
      var res=sav.results, n=0;
      jobs.forEach(function(j){ if(_bioestatConclusivo(res[j.jobKey]))n++; });
      jobsF.forEach(function(j){ if(_bioestatConclusivo(res[j.jobKey]))n++; });
      jobsT.forEach(function(j){ if(_bioestatConclusivo(res[j.jobKey]))n++; });
      if(n>=total){ c.results=res; c.done=n; c.status='ready'; _bioestatRefreshOpen(c); return; }
    }
    /* Erro ao montar os trabalhos morria calado dentro da promessa, com o
       estudo marcado "carregando" para sempre. Agora vira cartão com motivo. */
    try{ _bioestatEnfileirar(qid,sid,study,key,sig,jobs,c,jobsT,jobsF); }
    catch(e){
      console.error('[bioestat] preparo das análises',e);
      _bioestatDescartarFila(key);
      c.status='erro'; c.erro='Não foi possível preparar as análises deste estudo ('+String((e&&e.message)||e)+').';
      _bioestatRefreshOpen(c);
    }
  }
  /* Antes de acordar o Pyodide: o resultado desta MESMA assinatura pode estar
     guardado do uso anterior. Estando completo, o estudo abre com a
     estatística já na tela e nada roda. O cache em disco é conveniência: se o
     IndexedDB não responder (acontece com o armazenamento do aparelho cheio),
     o cálculo segue em 4 s em vez de esperar para sempre. */
  var prazo=setTimeout(function(){ seguir(null); },4000);
  _biocLer(key).then(function(sav){ clearTimeout(prazo); seguir(sav); }, function(){ clearTimeout(prazo); seguir(null); });
}
function _bioestatDescartarFila(key){
  for(var i=_bioAutoQueue.length-1;i>=0;i--){
    if(_bioAutoQueue[i].key===key){ delete _bioAutoPending[_bioAutoQueue[i].requestId]; _bioAutoQueue.splice(i,1); }
  }
}
/* Tipo de dado da triagem forense a partir do TIPO DECLARADO da coluna.
   · contagem de organismo/lesão -> 'count' (índice de Poisson);
   · contagem de estrutura da planta (estande, vagens, grãos) -> 'cont': ela é regulada pelo
     manejo ou pelo desenvolvimento, subdispersa por natureza, e o teste de Poisson acusaria
     dado honesto;
   · estimativa visual (% de severidade/incidência) e escala de notas -> 'pct': o motor não
     pontua dígito/arredondamento, porque preferir nós de 5 e 10 é o viés normal de quem estima
     a olho (marcava ~100% dos estudos de severidade honestos);
   · resto -> 'cont'. Errar para 'cont' só perde um teste; errar para 'count' cria alarme. */
function _bioestatForenseTipo(j){
  var nome=String((j&&j.variavel)||'').toLowerCase(), tipo=(j&&j.tipo)||'';
  if(tipo==='contagem'){
    var organismo=/inset|lagart|percevej|pulg|ovos|ninf|adult|[áa]caro|mosca|trips|cigarr|besour|les[õo]|col[ôo]n|p[úu]stul|esporo|nemat|daninha|invasor/.test(nome);
    var regulada=/stand|estande|plantas|vagens|gr[ãa]os|espiga|perfilh|\bnós\b|n[úu]mero de n[óo]s|folhas|ramos|flores|frutos|sementes/.test(nome);
    return (regulada && !organismo) ? 'cont' : 'count';
  }
  if(tipo==='escala') return 'pct';
  /* Coluna em % com nome de doença ("Ferrugem asiática", "Oídio") também é
     estimativa visual: na rodada da 4.7.8 a ferrugem em % passava como
     contínua e o teste de dígito acusava a estimativa honesta. */
  var doenca=/ferrug|o[íi]dio|m[íi]ldio|antracnos|cercospor|septori|brusone|giberel|helminto|mofo|podrid|ramul[áa]ria|requeima|pinta preta|crestament|ascoquit|ferrugem|mela|carv[ãa]o|bacterios|virose|doen[çc]a/.test(nome);
  if(tipo==='pct' && ((typeof _avEhPercentual==='function'?_avEhPercentual(nome):/sever|incid|%/.test(nome)) || doenca)
     && !(typeof _avEhMedidaLivre==='function'&&_avEhMedidaLivre(nome))) return 'pct';
  /* A coluna declarada em % é nota a olho mesmo sem "%" no nome: "Controle",
     "Necrose", "Clorose" e "Vigor" iam como medida, e quem arredonda parte das
     notas para 5 saía INVESTIGAR em todos os estudos. Ficam fora a medida com
     unidade (altura, kg/ha) e o organismo contado numa coluna de %. */
  if(tipo==='pct' && !(typeof _avEhMedidaLivre==='function'&&_avEhMedidaLivre(nome))
     && !/inset|lagart|percevej|pulg|ovos|ninf|adult|[áa]caro|mosca|trips|cigarr|besour|nemat|esporo|n[úu]mero/.test(nome)) return 'pct';
  return 'cont';
}
/* Contagem que não muda de uma data para outra (estande, vagens): notas iguais em
   duas avaliações pedem conferência, mas não são sinal forte de cópia. */
function _bioestatForenseEstavel(j){
  return !!(j&&j.tipo==='contagem'&&_bioestatForenseTipo(j)==='cont')||/estande|\bstand\b/i.test(String((j&&j.variavel)||''));
}
/* A testemunha que vai ao motor para o "% contra a testemunha" ao lado das
   letras. Só a marcada de verdade: nunca o 1º tratamento por falta de marca
   (o fallback de studyTestemunha), nem controle positivo ou referência sem alvo.
   O teste continua "todos entre si"; ela só dá a base do %. */
function _bioestatTestemunhaBase(study){
  var id=studyTestemunha(study), t=(study.tratamentos||[]).find(function(x){ return x&&x.id===id; });
  return (t&&t.testemunha&&t.papelControle!=='positivo'&&t.papelControle!=='sem_alvo')?String(id):'';
}
/* Monta e enfileira os jobs. Separado de `_bioestatEnsureStudy` só porque a
   consulta ao cache em disco é assíncrona e precisa vir antes. */
function _bioestatEnfileirar(qid,sid,study,key,sig,jobs,c,jobsT,jobsF){
  var resp=''; try{resp=_currentUserName();}catch(e){}
  var doseUnit=_doseUnidadeMotor(study);
  function _ftipo(j){ return _bioestatForenseTipo(j); }
  var loc=((LOCAIS[QLOCAL[qid]]||{}).nome||''), qn=quadraNome(qid), tit=study.codigo||study.id;
  jobs.forEach(function(j,i){
    [['analise',j.jobKey,'']].forEach(function(m,mi){
      var fjob={jobKey:m[1],avId:j.avId,date:j.date,variavel:j.variavel,tipo:j.tipo};
      var req=key+'|'+sig+'|'+i+'-'+mi+'|'+Date.now();
      /* Sentido da variável, para o motor pôr a letra 'a' no MELHOR tratamento.
         Sem isto ele cravava "maior média = a", e numa folha de severidade a
         testemunha — o pior — saía com 'a', contradizendo a prancha. */
      var _mm=true; try{
        var _avJ=(study.avaliacoes||[]).find(function(x){ return x && x.id===j.avId; });
        _mm=(_avSentido(_avJ||_avCfgDoEstudo(study,j.variavel), j.variavel)==='maior');
      }catch(e){}
      var item={requestId:req,key:key,sig:sig,job:fjob,payload:{requestId:req,aoa:(j.modelo==='curva'?_bioestatAoaCrescimento(j.aoa,j.desconto):j.aoa),modo:m[0],titulo:tit,
        responsavel:resp,tipo:j.tipo,doseUnit:doseUnit,forenseTipo:m[2],local:loc,quadra:qn,
        maiorMelhor:_mm, modelo:(j.modelo||''), controle:_bioestatTestemunhaBase(study), delineamento:_bioestatDelineamentoPayload(study), fatoresSub:(study.desenho==='subdividida'?(study.fatoresSub||null):null),
        posteste:(typeof _bioestatPosteste==='function'?_bioestatPosteste(study):'tukey'),
        covariavelNome:(typeof _bioestatCovariavelNome==='function'?_bioestatCovariavelNome(study,j):'')}};
      _bioAutoQueue.push(item);_bioAutoPending[req]=item;
    });
  });
  /* Triagem forense: uma por variável, com todas as avaliações (estratos por data). */
  (jobsF||[]).forEach(function(j,i){
    var req=key+'|'+sig+'|F'+i+'|'+Date.now();
    var item={requestId:req,key:key,sig:sig,job:{jobKey:j.jobKey,variavel:j.variavel,tipo:j.tipo,datas:j.datas,datasTexto:j.datasTexto},
      /* O delineamento vai junto (revisão da triagem, 5.4.x): sem ele o motor
         tratava a repetição do DIC como BLOCO, rodava "efeito de bloco" e
         "ordem das repetições" num ensaio que não tem bloco e dizia "bloco
         descontado: sim" no laudo de um estudo de laboratório. */
      payload:{requestId:req,aoa:j.aoa,modo:'forense',titulo:tit,responsavel:resp,tipo:j.tipo,
               doseUnit:doseUnit,forenseTipo:_ftipo(j),forenseEstavel:(typeof _bioestatForenseEstavel==='function'&&_bioestatForenseEstavel(j)),local:loc,quadra:qn,
               delineamento:_bioestatDelineamentoPayload(study)}};
    _bioAutoQueue.push(item);_bioAutoPending[req]=item;
  });
  /* A curva de sobrevivência vai por último: ela é a mais cara e as prévias de
     cada data já estarão na tela enquanto ela roda. */
  (jobsT||[]).forEach(function(j,i){
    var req=key+'|'+sig+'|T'+i+'|'+Date.now();
    var _mm=true; try{ _mm=(_avSentido(_avCfgDoEstudo(study,j.variavel), j.variavel)==='maior'); }catch(e){}
    var item={requestId:req,key:key,sig:sig,job:{jobKey:j.jobKey,variavel:j.variavel,unidade:j.unidade},
      payload:{requestId:req,aoa:j.aoa,modo:'tempo',titulo:tit,responsavel:resp,
               tipo:j.variavel,doseUnit:doseUnit,local:loc,quadra:qn,maiorMelhor:_mm,controle:_bioestatTestemunhaBase(study)}};
    _bioAutoQueue.push(item);_bioAutoPending[req]=item;
  });
  _bioestatEnsureFrame(); _bioestatPump(); _bioestatStatusNaTela();
}
/* Diâmetro da colônia → crescimento (diâmetro − disco), só na cópia que vai para a
   curva: a triagem forense e a grade continuam com o dado como foi lido. */
function _bioestatAoaCrescimento(aoa, disco){
  if(!Array.isArray(aoa)||!aoa.length) return aoa;
  var h=aoa[0], iv=h.indexOf('Valor'), ivar=h.indexOf('Variavel'), k=Number(disco)||0;
  if(iv<0) return aoa;
  return [h.slice()].concat(aoa.slice(1).map(function(r){
    var x=r.slice(), n=parseFloat(String(x[iv]).replace(',','.'));
    if(isFinite(n)) x[iv]=Math.round(Math.max(0,n-k)*1000)/1000;
    if(ivar>=0) x[ivar]='Crescimento micelial (mm)';
    return x;
  }));
}
/* O MOTOR SAI DA MEMÓRIA QUANDO NÃO TEM O QUE FAZER.
   O iframe do motor nascia ao abrir o primeiro estudo e nunca mais saía: o
   Python (medido: ~150 MB, mais a página do motor) ficava preso até fechar o
   app, somado ao mapa, ao NDVI e às fotos. No celular é assim que o sistema
   mata a página — a "tela preta, some tudo e tem que abrir de novo". Fila vazia
   por 45 s, ou app em segundo plano sem cálculo em andamento: o iframe sai, e
   com ele o worker do Python. O que já foi calculado fica no cache (memória e
   IndexedDB); precisando de novo, o motor volta sozinho. */
var _bioLiberarT=null, _BIO_OCIOSO_MS=45000;
function _bioestatDestruirFrame(){
  var f=document.getElementById('bioEngineFrame');
  if(f){
    try{ f.src='about:blank'; }catch(e){}
    try{ if(f.parentNode) f.parentNode.removeChild(f); }catch(e){}
  }
  _bioEngineReady=false; _bioAtual=null; _bioAutoBusy=null; _bioMotorEst.pronto=false;
}
function _bioestatLiberarMotor(){
  clearTimeout(_bioLiberarT); _bioLiberarT=null;
  if(_bioAutoBusy||_bioAutoQueue.length) return false;
  if(!document.getElementById('bioEngineFrame')) return false;
  _bioestatDestruirFrame();
  return true;
}
function _bioestatAgendarLiberacao(){
  clearTimeout(_bioLiberarT);
  _bioLiberarT=setTimeout(_bioestatLiberarMotor,_BIO_OCIOSO_MS);
}


/* ===== CADA ETAPA DO MOTOR COM O SEU PRAZO ==================================
   Relato de 29/09: "fica sempre carregando verificações avançadas no aparelho
   e não para". O painel tinha UM prazo para tudo — 70 s por trabalho, contados
   do envio —, e é o primeiro trabalho que sobe o motor: no primeiro uso são
   ~115 MB de Python para baixar, e num celular a partida passa de um minuto
   mesmo com tudo guardado. Estourado o prazo, o app desistia do trabalho e
   mandava o próximo para a mesma página, que ainda subia: as respostas
   voltavam trocadas de avaliação. E nada na tela dizia se o motor baixava,
   calculava ou tinha parado.

   Agora a página do motor avisa a cada 4 s em que pé está, e cada etapa tem o
   seu prazo — contado só com o app na tela (celular em segundo plano congela a
   página e o motor juntos; voltar dele não é "motor mudo"):
     abrir a página do motor ............ 60 s   senão reabre uma vez
     o motor confirmar o trabalho ....... 20 s   senão reabre e reenvia uma vez
     silêncio com trabalho na mesa ...... 45 s   idem
     carregar o motor (1º uso baixa) .... 20 min com o progresso na tela
     calcular UMA análise ............... 150 s  ela sai com erro; o motor
                                                 recomeça limpo para as outras
   O que não deu vira cartão com o motivo e "Tentar de novo" — nunca mais um
   "carregando" sem fim. */
var _BIO_ABRIR_MS=60000, _BIO_RECEBIDO_MS=20000, _BIO_SILENCIO_MS=45000, _BIO_PARTIDA_MS=20*60000, _BIO_CALCULO_MS=150000, _BIO_TICK_MS=3000;
var _bioMotorEst={abrindo:0, reaberturas:0, primeiroUso:null, pronto:false};
var _bioAtual=null, _bioVigiaT=null, _bioVigiaUlt=0;
function _bioestatVigiar(){
  if(_bioVigiaT) return;
  _bioVigiaUlt=Date.now();
  _bioVigiaT=setInterval(_bioestatVigia,_BIO_TICK_MS);
}
/* O relógio da vigia anda no máximo dois tiques por vez: tique atrasado é
   página congelada (segundo plano) ou linha de execução presa — nenhum dos
   dois é o motor demorando. */
function _bioestatVigia(){
  var agora=Date.now(), dt=Math.min(2*_BIO_TICK_MS, Math.max(0, agora-_bioVigiaUlt));
  _bioVigiaUlt=agora;
  if(document.hidden) dt=0;
  if(!_bioAutoBusy && !_bioAutoQueue.length){ clearInterval(_bioVigiaT); _bioVigiaT=null; return; }
  if(!document.getElementById('bioEngineFrame')){ _bioestatPump(); return; }
  if(!_bioEngineReady){
    _bioMotorEst.abrindo+=dt;
    if(_bioMotorEst.abrindo>_BIO_ABRIR_MS) _bioestatMotorFalhou('abrir');
    else _bioestatStatusNaTela();
    return;
  }
  var a=_bioAtual;
  if(!a){ _bioestatPump(); return; }
  a.silencio+=dt; a.naFase+=dt; if(a.fase!=='calculando') a.partida+=dt;
  if(a.fase==='enviado' && a.naFase>_BIO_RECEBIDO_MS) _bioestatMotorFalhou('surdo');
  else if(a.silencio>_BIO_SILENCIO_MS) _bioestatMotorFalhou('mudo');
  else if(a.fase!=='calculando' && a.partida>_BIO_PARTIDA_MS) _bioestatMotorFalhou('partida');
  else if(a.fase==='calculando' && a.naFase>_BIO_CALCULO_MS) _bioestatMotorFalhou('calculo');
  else _bioestatStatusNaTela();
}
/* O aviso da página do motor sobre o trabalho que está com ela. */
function _bioestatSinal(d){
  var a=_bioAtual;
  if(!a||!d||String(d.requestId||'')!==String(_bioAutoBusy||'')) return;
  a.silencio=0;
  var fase=d.fase||a.fase;
  if(fase==='recebido'&&a.fase!=='enviado') fase=a.fase;   /* a etapa não volta atrás */
  if(fase!==a.fase){ a.fase=fase; a.naFase=0; }
  if(fase==='calculando') _bioMotorEst.pronto=true;
  if(d.msg!=null) a.msg=String(d.msg);
  if(d.sub!=null) a.sub=String(d.sub);
  _bioMotorEst.reaberturas=0;
  _bioestatStatusNaTela();
}
function _bioestatMotivo(tipo){
  if(tipo==='abrir') return 'O motor estatístico não abriu neste aparelho. No primeiro uso ele precisa de internet para baixar o módulo estatístico.';
  if(tipo==='surdo') return 'O motor estatístico abriu, mas não respondeu. Se é o primeiro uso neste aparelho, ele precisa de internet para baixar o módulo estatístico.';
  if(tipo==='mudo') return 'O motor estatístico parou de responder no meio do trabalho.';
  if(tipo==='partida') return 'O motor estatístico não terminou de carregar em '+Math.round(_BIO_PARTIDA_MS/60000)+' min — internet lenta ou pouca memória livre no aparelho. O que já foi baixado fica guardado.';
  return 'Tempo esgotado: esta análise passou de '+Math.round(_BIO_CALCULO_MS/1000)+' s calculando no aparelho.';
}
/* Um trabalho que o motor não vai devolver sai com o motivo, contando como
   feito — é isso que deixa o estudo sair de "carregando". */
function _bioestatFalharItem(item,motivo){
  var c=_bioAutoCache[item.key];
  if(c&&c.sig===item.sig&&!c.results[item.job.jobKey]){
    c.results[item.job.jobKey]={ok:false,erro:motivo};
    c.done++; if(c.done>=c.total){ c.status='ready'; _bioestatPersistir(c); }
  }
  delete _bioAutoPending[item.requestId];
}
function _bioestatFalharFila(motivo,key){
  var tocados={};
  for(var i=_bioAutoQueue.length-1;i>=0;i--){
    var it=_bioAutoQueue[i]; if(key&&it.key!==key) continue;
    _bioAutoQueue.splice(i,1); _bioestatFalharItem(it,motivo); tocados[it.key]=1;
  }
  Object.keys(tocados).forEach(function(k){ _bioestatRefreshOpen(_bioAutoCache[k]); });
}
function _bioestatMotorFalhou(tipo){
  var a=_bioAtual, item=a&&a.item, motivo=_bioestatMotivo(tipo);
  try{ console.warn('[bioestat] motor ('+tipo+'): '+motivo); }catch(e){}
  if(tipo==='abrir'){
    _bioestatDestruirFrame();
    if(_bioMotorEst.reaberturas<1){ _bioMotorEst.reaberturas++; _bioestatPump(); return; }
    _bioMotorEst.reaberturas=0;
    _bioestatFalharFila(motivo);
    return;
  }
  if((tipo==='surdo'||tipo==='mudo') && item && !item.reenviado){
    /* segunda chance numa página nova, com o mesmo número de trabalho */
    item.reenviado=true;
    _bioestatDestruirFrame();
    _bioAutoQueue.unshift(item);
    _bioestatPump();
    return;
  }
  _bioestatDestruirFrame();
  if(item) _bioestatFalharItem(item,motivo);
  /* Página que não escuta não vai escutar o próximo, e motor que não sobe em
     20 min também não. Já uma análise lenta, ou um motor que emudeceu uma vez,
     não condena as outras: elas seguem num motor novo. */
  if(tipo==='surdo'||tipo==='partida') _bioestatFalharFila(motivo);
  if(item) _bioestatRefreshOpen(_bioAutoCache[item.key]);
  _bioestatPump();
}
/* Motor novo a pedido ("Tentar de novo"). O trabalho que estava na mesa, se
   ainda vale, volta para a frente da fila em vez de sumir. */
function _bioestatReiniciarMotor(){
  var a=_bioAtual, it=a&&a.item;
  if(!it&&!document.getElementById('bioEngineFrame')) return;
  _bioestatDestruirFrame();
  _bioMotorEst.reaberturas=0;
  if(it){
    var c=_bioAutoCache[it.key];
    if(c&&c.sig===it.sig&&!c.results[it.job.jobKey]) _bioAutoQueue.unshift(it);
    else delete _bioAutoPending[it.requestId];
  }
}
function _bioDur(ms){
  var s=Math.round((ms||0)/1000); if(s<5) return '';
  return ' · '+(s<60?(s+' s'):(Math.floor(s/60)+' min'+(s%60?(' '+(s%60)+' s'):'')));
}
/* O que a linha de status diz, a partir do estado REAL do motor. */
function _bioestatStatusTexto(key){
  var c=_bioAutoCache[key];
  if(!c) return {txt:'Preparando as verificações avançadas no aparelho…', sub:''};
  if(c.status!=='loading') return null;
  var prontas=c.done+' de '+c.total+' prontas', a=_bioAtual, meu=!!(a&&a.item&&a.item.key===key);
  var baixando=_bioMotorEst.primeiroUso===true;
  var subCarga=baixando
    ? 'Primeiro uso neste aparelho: o módulo estatístico (cerca de 115 MB) é baixado uma vez e fica guardado. Com internet lenta leva alguns minutos; no Wi-Fi é bem mais rápido. A prévia acima já pode ser usada.'
    : 'O motor estatístico sobe no aparelho e calcula sem internet. A prévia acima já pode ser usada.';
  if(!document.getElementById('bioEngineFrame')||!_bioEngineReady)
    return {txt:'Abrindo o motor estatístico no aparelho…'+_bioDur(_bioMotorEst.abrindo), sub:subCarga};
  if(!meu) return {txt:'Na fila do motor estatístico… '+prontas, sub:'Outra análise está sendo calculada antes destas.'};
  /* motor já de pé nesta página: entre um trabalho e o próximo continua "calculando" */
  if(a.fase==='calculando'||(_bioMotorEst.pronto&&(a.fase==='enviado'||a.fase==='recebido'))) return {txt:'Calculando no aparelho… '+prontas, sub:'A prévia acima já pode ser usada; ela será substituída pelo relatório completo.'};
  /* a etapa que o motor informa, sem repetir o título ("Carregando motor estatístico") */
  var etapa=[/^carregando (o )?motor estat/i.test(a.msg||'')?'':a.msg,a.sub].filter(Boolean).join(' — ').replace(/…/g,'').replace(/\.$/,'');
  return {txt:(baixando?'Baixando o módulo estatístico':'Carregando o motor estatístico')+'…'+_bioDur(a.partida)+(etapa?(' ('+etapa+')'):''), sub:subCarga};
}
function _bioestatStatusNaTela(){
  /* a linha de status da triagem na grade de avaliação, se ela estiver aberta */
  try{ if(typeof avForenseCompletaStatus==='function') avForenseCompletaStatus(); }catch(e){}
  try{
    var el=document.getElementById('bioAutoStatus'); if(!el) return;
    var qid=el.getAttribute('data-qid'), sid=el.getAttribute('data-sid'); if(qid==null||sid==null) return;
    var s=_bioestatStatusTexto(qid+'|'+sid); if(!s) return;
    var h=esc(s.txt)+(s.sub?'<small>'+esc(s.sub)+'</small>':'');
    if(el.innerHTML!==h) el.innerHTML=h;
  }catch(e){}
}
function _bioestatPump(){
  clearTimeout(_bioLiberarT);
  if(!_bioAutoBusy && !_bioAutoQueue.length){ if(document.getElementById('bioEngineFrame')) _bioestatAgendarLiberacao(); return; }
  if(_bioAutoBusy||!_bioAutoQueue.length)return;
  var f=document.getElementById('bioEngineFrame');
  /* Motor fora da memória (ou reaberto): volta sozinho, e o trabalho espera na
     fila até a página nova dizer que escuta. Antes ele saía da fila ANTES de
     conferir o iframe — e sumia sem resposta nenhuma. */
  if(!f){ _bioestatEnsureFrame(); return; }
  _bioestatVigiar();
  if(!_bioEngineReady||!f.contentWindow)return;
  var item=_bioAutoQueue.shift(), c=_bioAutoCache[item.key];
  /* órfão: a grade mudou e este cálculo foi substituído */
  if(!c||c.sig!==item.sig||c.results[item.job.jobKey]){ delete _bioAutoPending[item.requestId]; _bioestatPump(); return; }
  _bioAutoBusy=item.requestId;
  _bioAtual={item:item, fase:'enviado', naFase:0, silencio:0, partida:0, msg:'', sub:''};
  try{ f.contentWindow.postMessage({type:'agracta:bioestat-run',payload:item.payload},window.location.origin); }
  catch(e){ console.error('[bioestat] envio ao motor',e); _bioestatMotorFalhou('surdo'); return; }
  _bioestatStatusNaTela();
}
/* O p do TESTE QUE DECIDIU as letras. Antes era sempre o F do primeiro termo da
   ANOVA: o selo dizia "ns" com letras diferentes (Kruskal-Wallis p = 0,011),
   "significativo" com tudo "a", e na parcela subdividida só lia a parcela
   principal (26/12/2026). */
function _bioestatTestes(rel){
  var a=rel&&rel.analise||{}, cm=rel&&rel.comparacao_medias||{}, tab=a.tabela_anova||[];
  function pDe(re){ for(var i=0;i<tab.length;i++) if(tab[i].p!=null&&re.test(String(tab[i].fonte||''))) return tab[i].p; return null; }
  if(cm.subdividida) return [{nome:'parcela',p:pDe(/^f1$/i)},{nome:'subparcela',p:pDe(/^f2$/i)},{nome:'interação',p:pDe(/^f1:f2$/i)}].filter(function(t){ return t.p!=null; });
  var porPostos=!!(cm.dunn&&!cm.tukey&&!cm.ajustadas||cm.controle&&/dunn/i.test(String(cm.controle.metodo||'')));
  if(porPostos&&a.kruskal&&a.kruskal.p!=null) return [{nome:'Kruskal-Wallis',p:a.kruskal.p}];
  var p=pDe(/f1|trat/i);
  return p==null?[]:[{nome:'',p:p}];
}
/* Na subdividida, o menor dos três: há algum efeito? O texto diz qual. */
function _bioestatP(rel){
  var t=_bioestatTestes(rel); return t.length?Math.min.apply(null,t.map(function(x){ return x.p; })):null;
}
function _bioestatPTexto(rel){
  return _bioestatTestes(rel).map(function(t){ return (t.nome?t.nome+' ':'')+_pTxt(_pNum(t.p)); }).join(' · ');
}
/* p com 3 casas. Com uma casa, 0,0585 saía "0,1" e 0,03 saía "0" nas planilhas.
   Colado no limite (0,0496), mais uma casa, para não ler "0,050 significativo". */
function _pNum(p){
  if(p==null||!isFinite(p)) return '—';
  if(p<0.001) return '<0,001';
  var s=Number(p).toFixed(3); if(s==='0.050'&&p!==0.05) s=Number(p).toFixed(4);
  return s.replace('.',',');
}
/* Nome do termo da ANOVA para quem lê: "F1" é nome interno do motor. */
function _bioestatFonte(f,nomes){
  f=String(f==null?'':f); nomes=nomes||{};
  if(f==='F1') return nomes.F1||'Tratamento';
  if(f==='F1:F2'&&nomes.F1&&nomes.F2) return nomes.F1+' × '+nomes.F2;
  if(/^F\d+$/.test(f)) return nomes[f]||f;
  if(/^bloco$/i.test(f)) return 'Bloco';
  if(/^residual$/i.test(f)) return 'Erro';
  return f;
}
/* ===== O QUE O MOTOR CALCULAVA E A TELA JOGAVA FORA ========================
   Quase nunca era o motor que deixava de calcular: era este cartão, que lia
   meia dúzia de chaves do relatório e ignorava o resto. Três blocos inteiros
   nasciam prontos no objeto e não chegavam a olho nenhum:

     - a CURVA DE DOSE-RESPOSTA. Num ensaio de série de doses o motor devolve
       CL50/CL90 com intervalo de Fieller, inclinação, aderência e razão de
       potência — e o cartão mostrava uma TABELA VAZIA com dois ✗ vermelhos de
       pressuposto, porque essa rota não devolve descritiva nem normalidade e
       `undefined` caía no mesmo ramo de "falhou". Pior que omitir: afirmava
       que os pressupostos falharam num teste que nunca rodou;
     - a DECISÃO e os AVISOS. O motor explica qual teste escolheu, por quê, e o
       que teve de contornar. Isso existia só na planilha exportada — e é
       exatamente o que se precisa para defender o número numa auditoria;
     - a comparação CONTRA CONTROLE (`comparacao_medias.controle`), que não
       estava na lista de chaves lidas: Dunnett rodava e sumia.
   ========================================================================= */

/* p=0,5 → "CL50"; p=0,9 → "CL90". */
function _bioestatRotuloDose(p){
  var pct=Math.round(Number(p)*1000)/10;
  return 'CL'+String(pct).replace('.',',');
}
/* Aceita os DOIS formatos que `decide.py` devolve: curva única (doses_letais
   na raiz da análise) e várias curvas (`curvas` + `comparacao`). */
function _bioestatDoseHtml(a,nf,pf){
  var curvas=(a&&a.curvas)||(a&&a.doses_letais?[a]:null);
  if(!curvas||!curvas.length) return '';
  var un=(a.unidade||(a.comparacao&&a.comparacao.unidade))||'';
  var blocos=curvas.map(function(c){
    /* Um CL50 sem intervalo parece exato. Quando Fieller não fecha, isso é
       resultado — e tem de aparecer escrito, não como célula em branco. */
    var linhas=(c.doses_letais||[]).map(function(d){
      var ic=(d.ic_inf!=null&&d.ic_sup!=null)?(nf(d.ic_inf,3)+' – '+nf(d.ic_sup,3)):'não estimável';
      /* g de Fieller: a partir de 0,5 o intervalo existe mas não serve (Finney, 1971) */
      if(d.ic_confiavel===false && d.ic_inf!=null) ic+=' · g='+nf(d.g,2)+', pouco útil';
      return '<tr><td class="av-tname">'+esc(_bioestatRotuloDose(d.p))+'</td><td>'+nf(d.dose,3)+(un?(' '+esc(un)):'')+'</td><td style="color:var(--gp-text-2,#7a877f)">'+esc(ic)+'</td></tr>';
    }).join('');
    var meta=[];
    if(c.slope!=null) meta.push('inclinação '+nf(c.slope,3)+(c.slope_se!=null?(' ±'+nf(c.slope_se,3)):''));
    if(c.link) meta.push('ligação '+c.link);
    if(c.p_qui_quadrado!=null) meta.push('aderência por repetição χ²'+(c.gl!=null?('('+c.gl+')'):'')+'='+nf(c.qui_quadrado,2)+' '+_pTxt(pf(c.p_qui_quadrado)));
    if(c.heterogeneo) meta.push('heterogênea (h='+nf(c.heterogeneidade_h,2)+') — IC alargado por '+(c.criterio_ic||'t de Student'));
    var rn=c.resposta_natural||null;
    if(rn && rn.metodo==='estimada') meta.push('resposta natural estimada C='+nf((rn.C||0)*100,1)+'%'+(rn.C_ep!=null?(' ±'+nf(rn.C_ep*100,1)):'')+' (testemunha no modelo)');
    else if(rn && rn.metodo==='declarada') meta.push('resposta natural declarada C='+nf((rn.C||0)*100,1)+'%');
    else if(c.abbott_aplicado) meta.push('Abbott sobre a testemunha');
    return '<div style="margin-top:6px">'+
      (curvas.length>1?'<div style="font-size:10.5px;color:var(--gp-text-2,#486053)"><b>'+esc(c.grupo||'curva')+'</b></div>':'')+
      (linhas?'<div class="av-scroll" style="margin-top:3px"><table class="av-table"><thead><tr><th>Dose letal</th><th>Estimativa</th><th>IC 95% (Fieller)</th></tr></thead><tbody>'+linhas+'</tbody></table></div>':'')+
      (meta.length?'<div style="font-size:10px;color:var(--gp-text-2,#728078);margin-top:2px">'+esc(meta.join(' · '))+'</div>':'')+'</div>';
  }).join('');
  var cmp=a.comparacao||null, cmpHtml='';
  if(cmp){
    var par=cmp.paralelismo||{}, pot=cmp.diferenca_potencia||{}, l=[];
    if(par.p!=null) l.push('paralelismo χ²('+par.gl+')='+nf(par.qui2,2)+' '+_pTxt(pf(par.p))+(par.paralelo?' — curvas paralelas':' — inclinações diferentes'));
    if(par.erro) l.push('paralelismo não testado: '+String(par.erro));
    if(pot.p!=null) l.push('potência χ²('+pot.gl+')='+nf(pot.qui2,2)+' '+_pTxt(pf(pot.p))+(pot.difere?' — potências diferentes':' — sem diferença de potência'));
    var rz=(cmp.razoes||[]).map(function(r){
      /* RR90 junto: com inclinações diferentes a razão muda com a dose, e a
         resistência pode aparecer só na CL90 (Robertson & Preisler, 1992) */
      var r90=(r.rr90!=null&&!r.referencia)?(' · RR90 '+nf(r.rr90,2)+'× ('+(r.significativo90?'difere':'ns')+')'):'';
      return '<tr><td class="av-tname">'+esc(r.grupo)+'</td><td>'+nf(r.lc50,3)+'</td><td>'+nf(r.rr,2)+'×</td><td style="color:var(--gp-text-2,#7a877f)">'+nf(r.ic_inf,2)+' – '+nf(r.ic_sup,2)+'</td><td>'+(r.referencia?'referência':(r.significativo?'difere':'ns'))+esc(r90)+'</td></tr>';
    }).join('');
    cmpHtml='<div style="margin-top:7px;border-top:1px dashed var(--gp-line,#d9e5dc);padding-top:6px">'+
      '<div style="font-size:10.5px;color:var(--gp-text-2,#486053)"><b>Comparação de curvas</b>'+(cmp.referencia?(' <span style="font-weight:400;color:var(--gp-text-3,#8a948e)">· referência '+esc(cmp.referencia)+'</span>'):'')+'</div>'+
      (l.length?'<div style="font-size:10px;color:var(--gp-text-2,#728078);margin-top:2px">'+esc(l.join(' · '))+'</div>':'')+
      (rz?'<div class="av-scroll" style="margin-top:4px"><table class="av-table"><thead><tr><th>Grupo</th><th>CL50</th><th>Razão de potência</th><th>IC 95%</th><th></th></tr></thead><tbody>'+rz+'</tbody></table></div>':'')+
    '</div>';
  }
  return '<div style="margin-top:7px;padding:7px 9px;border:1px solid var(--gp-line,#d9e5dc);border-radius:8px;background:var(--gp-s1,#fff)">'+
    '<div style="font-size:10.5px;color:var(--gp-text,#26352c)"><b>Curva de dose-resposta</b>'+(a.escala_dose?(' <span style="font-weight:400;color:var(--gp-text-3,#8a948e)">· dose em '+esc(a.escala_dose)+'</span>'):'')+'</div>'+
    blocos+cmpHtml+'</div>';
}
/* Curva de dose de resposta CONTÍNUA (log-logística de 4 parâmetros): as doses
   efetivas relativas e — para resposta que cai, como o crescimento micelial — a
   CE absoluta, que é a CE50 da fitopatologia (Edgington et al., 1971). */
function _bioestatCurvaContinuaHtml(a,nf,variavel){
  if(!a||!a.doses_efetivas) return '';
  var un=a.unidade?(' '+a.unidade):'';
  var lin=function(q,rot){
    var ic=(q.ic_inf!=null&&q.ic_sup!=null)?(nf(q.ic_inf,3)+' – '+nf(q.ic_sup,3)):(q.motivo||'não estimável');
    return '<tr><td class="av-tname">'+esc(rot)+'</td><td>'+(q.dose!=null?nf(q.dose,4)+esc(un):'—')+'</td><td style="color:var(--gp-text-2,#7a877f)">'+esc(ic)+(q.extrapolado?' · fora do testado':'')+'</td></tr>';
  };
  var rel=(a.doses_efetivas||[]).map(function(q){ return lin(q,'DE'+nf(q.nivel,0)+' (relativa)'); }).join('');
  var abs=(a.doses_efetivas_absolutas||[]).map(function(q){ return lin(q,'CE'+nf(q.nivel,0)+' (vs testemunha)'); }).join('');
  var ce50=(a.doses_efetivas_absolutas||[]).filter(function(q){ return q.nivel===50&&q.dose!=null; })[0];
  /* A classe de fungitoxicidade só vale para crescimento em placa e com a
     concentração declarada; saía até em severidade de campo sem unidade. */
  var cls=(ce50&&a.unidade&&/mic[eé]li|col[oô]nia|placa|in vitro/i.test(String(variavel||''))&&window.BioensaioCore)?BioensaioCore.classeEdgington(ce50.dose,a.unidade):null;
  var p=a.parametros||{};
  return '<div style="margin-top:7px;padding:7px 9px;border:1px solid var(--gp-line,#d9e5dc);border-radius:8px;background:var(--gp-s1,#fff)">'+
    '<div style="font-size:10.5px;color:var(--gp-text,#26352c)"><b>Curva de dose</b> <span style="font-weight:400;color:var(--gp-text-3,#8a948e)">· log-logística de 4 parâmetros'+(a.r2!=null?(' · R² '+nf(a.r2,3)):'')+'</span></div>'+
    '<div class="av-scroll" style="margin-top:3px"><table class="av-table"><thead><tr><th>Dose efetiva</th><th>Estimativa</th><th>IC 95%</th></tr></thead><tbody>'+abs+rel+'</tbody></table></div>'+
    '<div style="font-size:10px;color:var(--gp-text-2,#728078);margin-top:2px">testemunha (d) '+nf(p.patamar_dose_zero_d,1)+' · dose alta (c) '+nf(p.patamar_dose_alta_c,1)+' · inclinação '+nf(p.inclinacao_b,2)+
      (cls&&cls.classe?(' · '+esc(cls.rotulo)):'')+'</div></div>';
}
/* O LOG DE DECISÃO, na tela e ao lado do número que ele justifica. Recolhido,
   porque no talhão o que importa é a letra; aberto, porque numa auditoria o
   que importa é por que aquele teste e não outro. */
function _bioestatDecisaoHtml(rel){
  /* O app manda o tipo da variável ao motor; "definido manualmente" dizia que
     alguém escolheu à mão (testadores 26/12, D8). Vira informação, não aviso. */
  var d=String((rel&&rel.decisao)||'').trim(), av=((rel&&rel.avisos)||[]).filter(Boolean).map(function(x){
    return String(x).replace(/^Tipo de resposta definido manualmente como '([^']+)' \(detecção automática sugeria '([^']+)'\)\.?$/,'Tipo de resposta pelo tipo da variável: $1 (a detecção automática sugeria $2).'); });
  var _tipoInfo=av.filter(function(x){ return /^Tipo de resposta pelo tipo da variável/.test(x); });
  av=av.filter(function(x){ return _tipoInfo.indexOf(x)<0; });
  if(_tipoInfo.length) d=(d?d+' ':'')+_tipoInfo.join(' ');
  if(!d&&!av.length) return '';
  return '<details style="margin-top:6px"><summary style="font-size:10px;color:var(--gp-text-2,#486053);cursor:pointer;user-select:none">Como esta análise foi decidida'+(av.length?(' · '+av.length+' aviso'+(av.length>1?'s':'')):'')+'</summary>'+
    (d?'<div style="font-size:10px;color:var(--gp-text-2,#5f6f66);line-height:1.55;margin-top:4px">'+esc(d)+'</div>':'')+
    (av.length?'<ul style="margin:4px 0 0;padding-left:16px;font-size:10px;color:var(--ag-warn,#8a6d18);line-height:1.5">'+av.map(function(x){return '<li>'+esc(String(x))+'</li>';}).join('')+'</ul>':'')+
  '</details>';
}
/* Nenhuma tela cabe o relatório inteiro, e quem confere um laudo precisa do que
   a tela resumiu. O objeto sai como o motor devolveu, com a assinatura dos
   dados que o produziram — sem ela o JSON não prova de qual grade ele veio. */
function _bioestatBaixarJson(qid,sid,jobKey){
  try{
    var c=_bioAutoCache[qid+'|'+sid], rel=c&&c.results&&c.results[jobKey];
    if(!rel){ alert('Este resultado ainda não está pronto.'); return; }
    var lim=function(s){ return String(s==null?'':s).replace(/[^\w.-]+/g,'_').slice(0,40); };
    _sinergistaSaveBlob(new Blob([JSON.stringify({
      quadra:qid, estudo:sid, jobKey:jobKey, assinatura:c.sig, motor:MOTOR_VERSAO,
      geradoEm:new Date().toISOString(), relatorio:rel
    },null,2)],{type:'application/json'}), 'agracta-estatistica-'+lim(sid)+'-'+lim(jobKey)+'.json');
  }catch(e){ alert('Não foi possível baixar o relatório: '+e); }
}
/* CV do ensaio pela tabela de Pimentel-Gomes (2009), a de uso corrente em
   experimentação agrícola no Brasil: < 10% baixo; 10–20% médio; 20–30% alto;
   > 30% muito alto. Dá ao número a leitura que quem revisa o laudo faz de cabeça. */
/* "p=0,656", "p<0,001": o sinal entre o p e o número nunca some */
function _pTxt(t){ t=String(t==null?'—':t); return /^([<>≤≥]|&[lg]t;)/.test(t)?('p'+t):('p='+t); }
function _cvClassePG(cv){
  if(cv==null||!isFinite(cv)) return '';
  return cv<10?'baixo':(cv<=20?'médio':(cv<=30?'alto':'muito alto'));
}
/* Parcela subdividida sem interação: as letras estão nos efeitos principais, e a
   tabela das combinações saía só com "—" (26/12/2026). */
function _bioestatSubdivididaHtml(sub,a,nf,previa){
  if(!sub||previa) return '';
  var h='<div style="font-size:10px;color:var(--gp-text-2,#728078);margin-top:4px">'+esc(sub.nota||'')+'</div>';
  if(sub.interacao_significativa) return h;
  var n=a&&a.fatores_nomes||{};
  [['efeito_parcela',n.F1||'Parcela principal'],['efeito_subparcela',n.F2||'Subparcela']].forEach(function(x){
    var e=sub[x[0]]; if(!e) return; var m=e.medias_exibicao||e.medias||{};
    h+='<div class="av-scroll" style="margin-top:5px"><table class="av-table"><thead><tr><th>'+esc(x[1])+'</th><th>Média</th><th>Grupo</th></tr></thead><tbody>'+
      (e.ordem||Object.keys(m)).map(function(t){ return '<tr><td class="av-tname">'+esc(t)+'</td><td>'+nf(m[t],Math.abs(m[t])<10?2:1)+'</td><td><b style="color:var(--marca-tinta,#1f6f43)">'+esc((e.letras||{})[t]||'—')+'</b></td></tr>'; }).join('')+'</tbody></table></div>';
  });
  return h;
}
/* Tratamento com todas as parcelas perdidas sumia da tabela sem aviso. */
function _bioestatSemParcelaHtml(qid,sid,desc){
  if(!desc||!Object.keys(desc).length) return '';
  var q=(typeof data!=='undefined'&&data&&data[qid])||{}, s=(q.estudos||[]).filter(function(x){return x&&x.id===sid;})[0];
  if(!s||s.desenho==='subdividida') return '';
  var ids=(s.tratamentos||[]).map(function(t){return String(t.id);});
  if(!ids.some(function(t){return desc[t];})) return '';
  var fora=ids.filter(function(t){return !desc[t];});
  return fora.length?'<div style="font-size:10px;color:var(--ag-warn,#b07d18);margin-top:3px">Sem parcela avaliada, fora da análise: '+esc(fora.join(', '))+'.</div>':'';
}
function _bioestatResumoCard(job,rel,qid,sid){
  /* a triagem forense não tem UMA data: é a variável inteira (datasTexto) */
  var _quando=(job.date&&(isoToBR(job.date)||job.date))||job.datasTexto||'';
  if(!rel||!rel.ok)return '<div style="padding:10px;border:1px solid var(--ag-err-line,#edc8c8);background:var(--ag-err-bg,#fff7f7);border-radius:9px;margin-top:7px"><b style="color:var(--ag-err,#a33)">'+esc(job.variavel)+(_quando?' · '+esc(_quando):'')+'</b><div style="font-size:11px;color:var(--ag-err,#8a4a4a);margin-top:3px">'+esc((rel&&rel.erro)||'Não foi possível analisar.')+'</div></div>';
  var a=rel.analise||{}, cm=rel.comparacao_medias||{};
  /* `controle` faltava nesta lista: com comparação contra testemunha o
     relatório traz só essa chave, então Dunnett/Dunn saía calculado e o cartão
     caía no ramo "sem comparação". */
  var cmp=cm.controle||(typeof _bioCmpEscolhido==='function'&&_bioCmpEscolhido(cm))||cm.ajustadas||cm.tukey||cm.scott_knott||cm.dunn||null;
  var nf=function(x,d){ d=(d==null?1:d); /* -0,0001 saía "-0" no cartão (Desfolha, 23/12) */ return (x==null||isNaN(x))?'—':(Math.round(Math.abs(Number(x))*Math.pow(10,d))===0?0:Number(Number(x).toPrecision(12))).toLocaleString('pt-BR',{maximumFractionDigits:d}); };
  var pf=function(x){ return x==null?'—':(x<0.001?'<0,001':Number(x).toLocaleString('pt-BR',{maximumFractionDigits:3})); };
  var ok=function(b){ return b?'<span style="color:var(--marca-tinta,#1f6f43)">✓</span>':'<span style="color:var(--ag-warn,#b07d18)">✗</span>'; };
  var metodoCmp=cmp&&cmp.metodo||'—';
  var descArr=rel.descritiva||[], desc={}; descArr.forEach(function(d){desc[d.tratamento]=d;});
  var letras=(cmp&&cmp.letras)||a.letras||{};
  var valsObj=(cmp&&(cmp.medias_exibicao||cmp.medias||cmp.medianas))||a.medias_estimadas||a.proporcoes_estimadas||null;
  var order=(cmp&&cmp.ordem)||a.ordem||descArr.map(function(d){return d.tratamento;});
  var ajustada=!!(cmp&&cmp.ajustadas&&!a.transformacao);
  var glm=!!(a.medias_estimadas||a.proporcoes_estimadas);
  var labelMedia=a.proporcoes_estimadas?'Proporção estimada':glm?'Média estimada':cm.dunn?'Mediana':(ajustada?'Média ajustada':'Média'), p=_bioestatP(rel);
  var labelErro=ajustada?'±EP':'±DP';
  /* CV% do ensaio = raiz(QM resíduo) / média geral × 100 */
  var mg=null, cv=null, sm=0, nn=0; descArr.forEach(function(d){ if(d.media!=null){var n=d.n||1;sm+=d.media*n;nn+=n;} }); if(nn){ mg=sm/nn; if(!a.transformacao&&a.mse!=null&&mg) cv=Math.sqrt(a.mse)/Math.abs(mg)*100; }
  /* QUANTO, e não só SE: o % de cada tratamento contra a testemunha, com o
     intervalo no mesmo critério das letras (Fieller; Tukey, Dunnett ou
     Bonferroni). Intervalo que exclui 0% = diferença detectada. */
  var relT={}, refT=null, et=(cmp&&cmp.efeito_testemunha)||a.efeito_testemunha||null;
  if(et&&et.tratamentos){ relT=et.tratamentos; refT=et.testemunha; }
  else{ var cc=(cmp&&cmp.contra_controle)?cmp:(a.contra_controle?a:null);
    if(cc){ refT=cc.controle; (cc.comparacoes||[]).forEach(function(c){ if(c&&c.relativo_pct!==undefined) relT[c.g2]=c; }); } }
  var comRel=Object.keys(relT).some(function(k){ return relT[k]&&relT[k].relativo_pct!=null; });
  /* prévia: sem letras nem "vs test." — a pergunta ali é se as parcelas partiram iguais */
  var _stR=null,_avR=null,_pvR=false,_cvR='';
  try{ _stR=(data[qid]&&(data[qid].estudos||[]).find(function(x){return x&&x.id===sid;}))||null;
       _avR=_stR&&job&&(_stR.avaliacoes||[]).find(function(x){return x&&x.id===job.avId;});
       _pvR=!!(_avR&&_avEhPrevia(_stR,_avR)); if(_avR) _cvR=_statCvAlerta(_stR,statDBC(_stR,_avR,job.variavel)); }catch(e){}
  if(_pvR) comRel=false;
  /* Dose-resposta binomial (probit/logit): o CV de parcela não é a medida do
     ajuste — a curva pondera pelo nº de indivíduos. O aviso "CV muito alto,
     confira a leitura" num probit só confundia (uso 2, #55). */
  if(a && (a.doses_letais || /probit|logit|dose.?resposta/i.test(String(a.tipo_analise||'')))) _cvR='';
  /* Na curva de dose o padrão positivo e a referência sem alvo ficam de fora
     (não têm dose). O cartão mostrava as médias sem eles e o aviso de CV da
     prévia, que conta todos — dois CVs no mesmo cartão (rodada 22/12). */
  var _foraTxt='';
  try{ if(_stR&&descArr.length){ var _fora=(_stR.tratamentos||[]).filter(function(t){ return t&&t.id&&!desc[t.id]&&(t.papelControle==='positivo'||t.papelControle==='sem_alvo'); });
    if(_fora.length){ _cvR=''; _foraTxt=_fora.map(function(t){ return t.id+' ('+(t.papelControle==='positivo'?'padrão positivo':'referência sem alvo')+')'; }).join(', ')+' fora da curva de dose.'; } } }catch(e){}
  var pctf=function(v){ return (v>0?'+':v<0?'−':'')+nf(Math.abs(v),1)+'%'; };
  /* Testemunha com média 0 (ou quase): % sobre ela não existe. Saía
     "+15.637.498.706.147.750%" na fitotoxicidade (estudo completo, 21/12). */
  var _refM=(function(){ var d=desc[refT]||{}, v=(valsObj&&valsObj[refT]!=null)?valsObj[refT]:d.media; return (v!=null&&isFinite(v))?v:null; })();
  var _refZero=_refM!==null&&Math.abs(_refM)<1e-6;
  var relCel=function(t){
    if(t===refT) return '<span style="color:var(--gp-text-3,#9aa69e)">ref.</span>';
    if(_refZero) return '—';
    var e=relT[t]; if(!e||e.relativo_pct==null||!isFinite(e.relativo_pct)) return '—';
    /* Fieller pode dar razão negativa; numa variável que não fica abaixo de
       zero (%, contagem, nota, n/N, ou dados todos ≥ 0) cair mais de 100% é
       impossível: o limite inferior é −100% ("−200,7%" saía na tela). */
    var inf=e.relativo_ic_inf; if(inf!=null && inf<-100 && _relNaoNegativo(job)) inf=-100;
    return pctf(e.relativo_pct)+(e.relativo_ic_inf!=null?' <span style="color:var(--gp-text-3,#9aa69e);white-space:nowrap">('+pctf(inf)+' a '+pctf(e.relativo_ic_sup)+')</span>':'');
  };
  /* Na curva de dose o motor chama cada tratamento pela dose ("0.0", "0.1",
     "10.0"): número com ponto ao lado do gráfico que diz "0,1". Sai em
     número brasileiro, e a dose zero é a testemunha. */
  var _keysDose=order.length>1 && order.every(function(k){ return /^\d+(\.\d+)?$/.test(String(k)); });
  var _tLbl=function(t){ if(!_keysDose) return String(t); var v=parseFloat(t); return v===0?'Testemunha':Number(v).toLocaleString('pt-BR',{maximumFractionDigits:4}); };
  // DP e erro muito pequenos mantêm uma casa extra para evitar ±0.
  var _casasM=2;
  var _casasE=function(e){ return e!==0 && Math.abs(e)<0.1?3:2; };
  var rows=''; order.forEach(function(t){ var d=desc[t]||{}, val=(valsObj&&valsObj[t]!=null)?valsObj[t]:d.media;
    var erro=glm?null:ajustada?(cmp.erros_padrao||{})[t]:d.dp;
    rows+='<tr><td class="av-tname">'+esc(_tLbl(t))+'</td><td>'+nf(val,_casasM)+'</td><td style="color:var(--gp-text-2,#7a877f)">'+(erro!=null?('±'+nf(erro,_casasE(erro))):'—')+'</td>'+(_pvR?'':'<td><b style="color:var(--marca-tinta,#1f6f43)">'+esc(letras[t]||'—')+'</b></td>')+(comRel?'<td>'+relCel(t)+'</td>':'')+'</tr>'; });
  var relNota=comRel?'<div style="font-size:10px;color:var(--gp-text-2,#728078);margin-top:2px">'+(_refZero
      ?'vs test.: testemunha ('+esc(refT)+') com média 0; sem % sobre ela.'
      :'vs test.: diferença da testemunha ('+esc(refT)+'), em %, com IC. IC sem 0% = diferença detectada.')+'</div>':'';
  var nr=a.normalidade||{}, hm=a.homogeneidade||{}, kr=a.kruskal||{};
  /* ω² parcial: a fração da variação que o termo explica, descontado o acaso */
  var comOmega=(a.tabela_anova||[]).some(function(r){ return r.omega2_parcial!=null; });
  var anova=(a.tabela_anova||[]).map(function(r){ return '<tr><td class="av-tname">'+esc(_bioestatFonte(r.fonte,a.fatores_nomes))+'</td><td>'+(r.gl!=null?r.gl:'—')+'</td><td>'+nf(r.sq,2)+'</td><td>'+nf(r.qm,3)+'</td><td>'+(r.F!=null?nf(r.F,1):'—')+'</td><td>'+pf(r.p)+'</td>'+(comOmega?'<td>'+(r.omega2_parcial!=null?nf(r.omega2_parcial,2):'—')+'</td>':'')+'</tr>'; }).join('');
  var _tst=_bioestatTestes(rel);
  var statTxt=p==null?'modelo calculado':_tst.length>1?_bioestatPTexto(rel):(_pTxt(_pNum(p))+(p<.05?' · significativo':' · ns'));
  var transf=a.transformacao? (typeof a.transformacao==='string'?a.transformacao:(a.transformacao.nome||a.transformacao.tipo||'aplicada')) : null;
  /* Pressuposto NÃO TESTADO não é pressuposto REPROVADO. Antes o ✗ aparecia
     sozinho nas rotas que nem chegam a testar normalidade (dose-resposta, GLM),
     e um ✗ vermelho na tela desqualifica um resultado que estava certo. */
  var press=[];
  if(nr.teste||nr.p!=null) press.push('normalidade '+ok(nr.normal)+' <span style="color:var(--gp-text-3,#9aa69e)">('+esc(nr.teste||'?')+' '+_pTxt(pf(nr.p))+')</span>');
  if(hm.homogenea==null&&/2 repeti/.test(String(hm.nota||''))) press.push('homogeneidade não testável com 2 repetições');
  else if(hm.teste||hm.p!=null) press.push('homogeneidade '+ok(hm.homogenea)+' <span style="color:var(--gp-text-3,#9aa69e)">('+esc(hm.teste||'?')+' '+_pTxt(pf(hm.p))+')</span>');
  var pressHtml=press.length?('<div style="font-size:10px;color:var(--gp-text-2,#728078);margin-top:1px">Pressupostos: '+press.join(' · ')+(a.pressupostos_ok===false?' <span style="color:var(--ag-warn,#b07d18)">· revisar pressupostos</span>':'')+'</div>'):'';
  var jsonBtn=(qid&&sid&&job&&job.jobKey)?('<button type="button" onclick="_bioestatBaixarJson('+esc(JSON.stringify(qid))+','+esc(JSON.stringify(sid))+','+esc(JSON.stringify(job.jobKey))+')" style="margin-top:6px;padding:4px 8px;border:1px solid var(--gp-line,#cfdfd5);background:var(--gp-s1,#fff);color:var(--gp-text-2,#486053);border-radius:7px;font:600 10px system-ui;cursor:pointer">Baixar relatório completo (JSON)</button>'):'';
  return '<div style="padding:10px;border:1px solid var(--gp-line,#d9e5dc);background:var(--gp-s1,#fbfdfb);border-radius:9px;margin-top:7px">'+
    '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><b style="color:var(--gp-text,#26352c)">'+esc(job.variavel)+' · '+esc(isoToBR(job.date)||job.date)+(_pvR?' · prévia':'')+'</b><span style="font-size:9px;padding:3px 6px;border-radius:999px;background:'+(p!=null&&p<.05&&!_pvR?'var(--ag-ok-bg,#e1f3e8)':'var(--gp-s2,#edf0ee)')+';color:var(--gp-text-2,#486053);white-space:nowrap">'+esc(statTxt)+'</span></div>'+
    '<div style="font-size:10px;color:var(--gp-text-2,#5f6f66);margin-top:5px;line-height:1.5"><b>'+esc(a.tipo_analise||'Análise')+'</b>'+(cv!=null?' · <span title="Pimentel-Gomes (2009): &lt; 10% baixo; 10–20% médio; 20–30% alto; &gt; 30% muito alto">CV residual '+nf(cv,2)+'%'+((typeof _cvClassePG==='function')?(' ('+_cvClassePG(cv)+')'):'')+'</span>':'')+(cmp?' · comparação <b>'+esc(metodoCmp)+'</b>':'')+(transf?' · transf. '+esc(transf):'')+'</div>'+
    pressHtml+
    (typeof _bioestatCovariavelHtml==='function'?_bioestatCovariavelHtml(a,nf,pf):'')+
    (_pvR?_statPreviaLeitura(p):(_avR?_statPreviaPergunta(_stR,_avR):''))+
    (!_pvR&&typeof _bioestatSemPar==='function'?_bioestatSemPar(p,letras,cmp):'')+
    (!_pvR&&cmp&&cmp.ajustadas&&cmp.balanceado===false&&a.transformacao&&!a.covariavel?'<div style="font-size:10px;color:var(--gp-text-2,#728078);margin-top:3px">Médias observadas. As letras comparam as médias ajustadas pela parcela perdida, em '+esc(a.transformacao)+'.</div>':'')+
    (_foraTxt?'<div class="stat-fora-serie" style="font-size:10px;color:var(--ag-warn,#b07d18);margin-top:3px">⚠ '+esc(_foraTxt)+'</div>':'')+
    (_cvR?'<div class="stat-cv-alerta" style="font-size:10px;color:var(--ag-warn,#b07d18);margin-top:3px">⚠ '+esc(_cvR)+'</div>':'')+
    (rows?'<div class="av-scroll" style="margin-top:7px"><table class="av-table"><thead><tr><th>Trat.</th><th>'+labelMedia+'</th><th>'+labelErro+'</th>'+(_pvR?'':'<th>Grupo</th>')+(comRel?'<th>vs test.</th>':'')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+relNota:'')+
    (typeof _bioestatSemParcelaHtml==='function'?_bioestatSemParcelaHtml(qid,sid,_keysDose?null:desc):'')+
    _bioestatSubdivididaHtml(cm.subdividida,a,nf,_pvR)+
    _bioestatDoseHtml(a,nf,pf)+
    (typeof _bioestatCurvaContinuaHtml==='function'?_bioestatCurvaContinuaHtml(a,nf,job&&job.variavel):'')+
    (anova?'<details style="margin-top:6px"><summary style="font-size:10px;color:var(--gp-text-2,#486053);cursor:pointer;user-select:none">Tabela ANOVA'+(kr.H!=null?' · Kruskal-Wallis H='+nf(kr.H,1)+' ('+_pTxt(pf(kr.p))+')':'')+'</summary><div class="av-scroll" style="margin-top:5px"><table class="av-table"><thead><tr><th>Fonte</th><th>GL</th><th>SQ</th><th>QM</th><th>F</th><th>p</th>'+(comOmega?'<th title="ω² parcial (Olejnik &amp; Algina, 2003)">ω²p</th>':'')+'</tr></thead><tbody>'+anova+'</tbody></table></div>'+(comOmega?'<div style="font-size:10px;color:var(--gp-text-2,#728078);margin-top:2px">ω²p: fração da variação que o termo explica, descontado o acaso (Olejnik &amp; Algina, 2003) — o tamanho do efeito, ao lado do p.</div>':'')+'</details>':'')+
    _bioestatDecisaoHtml(rel)+
    jsonBtn+
  '</div>';
}
/* F significativo e todas as letras iguais: os dois números estão certos, e sem
   uma frase a tela parecia se contradizer. */
function _bioestatSemPar(p,letras,cmp){
  var l=Object.keys(letras||{}).map(function(k){return String(letras[k]||'');});
  if(!(p!=null&&p<0.05)||l.length<2||!l[0]||l.some(function(x){return x!==l[0];})) return '';
  return '<div style="font-size:10px;color:var(--gp-text-2,#728078);margin-top:3px">O teste F indica diferença entre os tratamentos, mas '+esc(/scott/i.test(String(cmp&&cmp.metodo||''))?'o Scott-Knott':/snk/i.test(String(cmp&&cmp.metodo||''))?'o SNK':'o Tukey')+' não separa nenhum par.</div>';
}
/* O cartão da curva de sobrevivência. Fica ao lado dos de ANOVA, sem clique
   nenhum: é a análise que o bioensaio existe para produzir. */
function _bioestatTempoCard(job,rel,qid,sid){
  var un=job.unidade==='HAT'?'h':'d';
  if(!rel||!rel.ok) return '<div style="padding:10px;border:1px solid var(--ag-err-line,#edc8c8);background:var(--ag-err-bg,#fff7f7);border-radius:9px;margin-top:7px">'+
    '<b style="color:var(--ag-err,#a33)">'+esc(job.variavel)+' · sobrevivência no tempo</b>'+
    '<div style="font-size:11px;color:var(--ag-err,#8a4a4a);margin-top:3px">'+esc((rel&&rel.erro)||'Não foi possível analisar.')+'</div></div>';
  var nf=function(x,d){ d=(d==null?1:d); /* -0,0001 saía "-0" no cartão (Desfolha, 23/12) */ return (x==null||isNaN(x))?'—':(Math.round(Math.abs(Number(x))*Math.pow(10,d))===0?0:Number(Number(x).toPrecision(12))).toLocaleString('pt-BR',{maximumFractionDigits:d}); };
  var pf=function(x){ return x==null?'—':(x<0.001?'<0,001':Number(x).toLocaleString('pt-BR',{maximumFractionDigits:3})); };
  var km=rel.kaplan_meier||{}, curvas=km.curvas||[], lr=km.logrank||null;
  /* letras do ÚLTIMO tempo: é a leitura que fecha o ensaio */
  var lm=rel.letras_mortalidade||[], ult=lm.length?lm[lm.length-1]:null, letras=(ult&&ult.letras)||{};
  var linhas=curvas.map(function(c){
    return '<tr><td class="av-tname">'+esc(c.tratamento)+'</td>'+
      '<td>'+(c.LT50==null?'—':nf(c.LT50,1)+' '+un)+'</td>'+
      '<td>'+(c.LT90==null?'—':nf(c.LT90,1)+' '+un)+'</td>'+
      '<td style="color:var(--gp-text-2,#7a877f)">'+(c.mortes==null?'—':(c.mortes+'/'+c.n))+'</td>'+
      '<td><b style="color:var(--marca-tinta,#1f6f43)">'+esc(letras[c.tratamento]||'—')+'</b></td></tr>';
  }).join('');
  var statTxt=lr&&lr.p!=null?('log-rank '+_pTxt(pf(lr.p))+(lr.significativo?' · significativo':' · ns')):'curva ajustada';
  var meta=[];
  if(rel.controle) meta.push('controle '+esc(String(rel.controle)));
  if(rel.correcao) meta.push('correção '+esc(String(rel.correcao)));
  if((rel.tempos||[]).length) meta.push(rel.tempos.length+' tempos');
  /* O QA/QC do motor: sobrevivente que "ressuscita" entre leituras é erro de
     lançamento, e some se ninguém contar. */
  var qa=rel.qa_qc||{}, alertas=[];
  if(qa.impossiveis) alertas.push(qa.impossiveis+' '+_nP(qa.impossiveis,'linha','linhas')+' com contagem impossível');
  if(qa.duplicatas) alertas.push(qa.duplicatas+' '+_nP(qa.duplicatas,'duplicata','duplicatas')+'');
  if(qa.monotonicidade) alertas.push(qa.monotonicidade+' '+_nP(qa.monotonicidade,'vez','vezes')+' em que o nº de vivos AUMENTOU no tempo');
  (qa.controle||[]).forEach(function(x){
    if(x&&x.ok_mort===false) alertas.push('mortalidade do controle alta em '+nf(x.tempo,0)+' '+un+' ('+nf(x.mort_media,1)+'%)');
  });
  var jsonBtn=(qid&&sid)?('<button type="button" onclick="_bioestatBaixarJson('+esc(JSON.stringify(qid))+','+esc(JSON.stringify(sid))+','+esc(JSON.stringify(job.jobKey))+')" style="margin-top:6px;padding:4px 8px;border:1px solid var(--gp-line,#cfdfd5);background:var(--gp-s1,#fff);color:var(--gp-text-2,#486053);border-radius:7px;font:600 10px system-ui;cursor:pointer">Baixar relatório completo (JSON)</button>'):'';
  return '<div style="padding:10px;border:1px solid var(--gp-line,#d9e5dc);background:var(--gp-s1,#fbfdfb);border-radius:9px;margin-top:7px">'+
    '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><b style="color:var(--gp-text,#26352c)">'+esc(job.variavel)+' · sobrevivência no tempo</b>'+
    '<span style="font-size:9px;padding:3px 6px;border-radius:999px;background:'+(lr&&lr.significativo?'var(--ag-ok-bg,#e1f3e8)':'var(--gp-s2,#edf0ee)')+';color:var(--gp-text-2,#486053);white-space:nowrap">'+esc(statTxt)+'</span></div>'+
    '<div style="font-size:10px;color:var(--gp-text-2,#5f6f66);margin-top:5px;line-height:1.5"><b>'+esc(rel.tipo_analise||'Mortalidade no tempo')+'</b>'+(meta.length?' · '+esc(meta.join(' · ')):'')+'</div>'+
    (alertas.length?'<div style="font-size:10px;color:var(--ag-warn,#b07d18);margin-top:2px">⚠ '+esc(alertas.join(' · '))+'</div>':'')+
    (linhas?'<div class="av-scroll" style="margin-top:7px"><table class="av-table"><thead><tr><th>Trat.</th><th>TL50</th><th>TL90</th><th>mortes</th><th>Grupo</th></tr></thead><tbody>'+linhas+'</tbody></table></div>':'')+
    (lr&&lr.p!=null?'<div style="font-size:10px;color:var(--gp-text-2,#728078);margin-top:3px">'+(lr.por_arena?'Log-rank por arena F('+lr.gl+'; '+lr.gl_erro+')='+nf(lr.F,2):'Log-rank χ²('+lr.gl+')='+nf(lr.qui2,2))+' · '+_pTxt(pf(lr.p))+' — compara as curvas inteiras, não só o último ponto.'+(lr.por_arena===false?' Uma repetição por tratamento: a diferença entre arenas não entra na conta.':'')+'</div>':'')+
    _bioestatDecisaoHtml(rel)+jsonBtn+
  '</div>';
}
/* CV acima de 30% (muito alto, Pimentel-Gomes) com o NOME da parcela que mais
   pesa. Achado de uso (09/12/2026): um 45 digitado no lugar de 4,5 numa
   subamostra levou o CV a 46%, e a tela só dizia o número. */
function _statCvAlerta(study, st){
  if(!st||st.cv==null||!isFinite(st.cv)||st.cv<=30) return '';
  var mr=st.maiorResiduo, nf=function(x){ return Number(x).toLocaleString('pt-BR',{maximumFractionDigits:2}); };
  var h='CV de '+nf(st.cv)+'% (muito alto).';
  if(mr){
    var bl=mr.rep, cod=''; try{ bl=_repLetter(mr.rep); }catch(e){}
    try{ var ti=(study.tratamentos||[]).findIndex(function(t){ return t&&t.id===mr.tratId; }); if(ti>=0) cod=_campoCode(ti+1,mr.rep); }catch(e){}
    var rot=mr.tratId; try{ rot=mr.tratId+_repDisplay(mr.rep); }catch(e){}
    h+=' A parcela que mais pesa é '+rot+' (bloco '+bl+(cod?', campo '+cod:'')+'): '+nf(mr.valor)+' contra média '+nf(mr.mediaTrat)+' do tratamento'+
      (mr.pctErro!=null?(' — '+Math.round(mr.pctErro)+'% do erro'):'')+'. Confira a leitura e as subamostras dela.';
  }
  return h;
}
function _bioestatRapidoCard(job,study,pronto){
  var av=(study.avaliacoes||[]).find(function(x){return x&&x.id===job.avId;}),st=null;
  try{st=av&&statDBC(study,av,job.variavel);}catch(e){st=null;}
  /* Nulo não é mais vazio. Sumir o cartão deixava a pessoa sem saber se faltava
     dado, se o app falhou, ou se aquela avaliação não rendia análise mesmo. */
  if(pronto && !(st&&st.semResiduo)) return '';
  if(!st) return _bioestatPendenteCard(job,study,av);
  var nf=function(x,d){d=(d==null?2:d);return (x==null||!isFinite(x))?'—':(Math.round(Math.abs(Number(x))*Math.pow(10,d))===0?0:Number(Number(x).toPrecision(12))).toLocaleString('pt-BR',{maximumFractionDigits:d});};
  var pf=function(x){return x<.001?'<0,001':nf(x,3);};
  var _pv=false; try{ _pv=!!(av&&_avEhPrevia(study,av)); }catch(e){}
  var rows=(st.order||[]).map(function(tid){return '<tr><td class="av-tname">'+esc(tid)+'</td><td>'+nf(st.tMean[tid],2)+'</td>'+(_pv?'':'<td><b style="color:var(--marca-tinta,#1f6f43)">'+esc((st.letras||{})[tid]||'—')+'</b></td>')+'</tr>';}).join('');
  var _cvA=_statCvAlerta(study,st);
  /* Sem termo de erro nao ha teste: as MEDIAS ficam (elas estao certas), o
     p-valor e as letras nao aparecem, e o motivo ocupa o lugar deles. */
  var _meta = st.semResiduo
    ? '<div class="bio-fast-meta" style="color:var(--ag-warn,#fbbf24)">⚠ '+esc(st.semResiduo)+'</div>'
    : '<div class="bio-fast-meta">'+(st.rotuloAnova||'ANOVA-DBC')+' · F='+nf(st.F,2)+' · '+esc(_pTxt(pf(st.p)))+' · CV '+nf(st.cv,2)+'%'+(_pv?'':' · Tukey 5% · DMS '+nf(st.hsd,2))+'</div>';
  if(_pv) _meta+=_statPreviaLeitura(st.semResiduo?null:st.p);
  else _meta+=_statPreviaPergunta(study,av);
  if(_cvA) _meta+='<div class="bio-fast-meta stat-cv-alerta" style="color:var(--ag-warn,#b07d18)">⚠ '+esc(_cvA)+'</div>';
  return '<div class="bio-fast-card"><div class="bio-fast-top"><b>'+esc(job.variavel)+' · '+esc(isoToBR(job.date)||job.date)+(_pv?' · prévia':'')+'</b><span>'+(pronto?'sem teste F':'resultado imediato')+'</span></div>'+
    /* A DMS era calculada em todo cálculo e não aparecia em lugar nenhum. É ela
       que diz o que as letrinhas escondem: de quanto duas médias precisam
       diferir para serem diferentes de verdade. Sem ela, o leitor compara 12,1
       com 11,8 no olho e conclui o que quiser. */
    _meta+
    '<div class="av-scroll" style="margin-top:7px"><table class="av-table"><thead><tr><th>Trat.</th><th>Média</th>'+(_pv?'':'<th>Grupo</th>')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '</div>';
}
/* O cartão que ocupa o lugar do silêncio. Ele não inventa análise nenhuma: diz o
   que falta, com nome e bloco, para a pessoa fechar a grade e a análise nascer
   sozinha. */
function _bioestatPendenteCard(job,study,av){
  var p=null;
  try{ p=statPendencia(study, av||(study.avaliacoes||[]).find(function(x){return x&&x.id===job.avId;}), job.variavel); }catch(e){ p=null; }
  var txt=p?statPendenciaTexto(p):'';
  /* Grade completa sem resultado rápido: não é nota faltando. É parcela fora
     (perdida, não se aplica) deixando o DBC desbalanceado, ou delineamento que
     só a estatística completa calcula. Dizia "a grade não fecha" com 16 de 16
     notas (rodada de 21/12, B40). */
  /* A parcela perdida não é nota lançada nem nota faltando: contava como lançada
     quando também faltava nota ("11 de 12" com 10 valores). */
  var fora=0;
  if(p){
    try{
      var _av=av||(study.avaliacoes||[]).find(function(x){return x&&x.id===job.avId;});
      (study.tratamentos||[]).forEach(function(t){ for(var r=1;r<=Math.max(1,parseInt(study.numRepeticoes)||1);r++){
        if(typeof _avCelulaFora==='function'&&_avCelulaFora(study,_av,{key:_avRowKey(t.id,r),tratId:t.id,rep:r},job.variavel)) fora++; } });
    }catch(e){ fora=0; }
  }
  if(p&&p.ok){
    txt=fora?('Grade completa, com '+fora+' parcela'+(fora>1?'s':'')+' fora da análise. Resultado na estatística completa.')
            :'Grade completa. Resultado na estatística completa.';
  }
  if(!txt) txt='a grade desta avaliação ainda não fecha para análise.';
  var _cel=p&&p.celulas?(p.celulas-fora):0;
  var grade=(p&&p.celulas)?('<span style="color:var(--gp-text-3,#8a948e)"> · '+(_cel-p.total)+' de '+_cel+' notas lançadas'+(fora?' · '+fora+' '+_nP(fora,'parcela fora','parcelas fora'):'')+'</span>'):'';
  return '<div style="padding:9px 11px;border:1px solid var(--ag-warn-line,#6b531b);background:var(--ag-warn-bg,#2a210c);border-radius:9px;margin-top:7px;color:var(--ag-warn,#ffd98a)">'+
    '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">'+
      '<b>'+esc(job.variavel)+' · '+esc(isoToBR(job.date)||job.date)+'</b>'+
      '<span style="font-size:9px;padding:3px 6px;border-radius:999px;background:var(--ag-warn-bg,#3d3011);white-space:nowrap">'+(p&&p.ok?'aguardando cálculo':'sem análise ainda')+'</span></div>'+
    '<div style="font-size:11px;line-height:1.5;margin-top:4px">'+esc(txt)+grade+'</div></div>';
}
/* As avaliações que nem chegaram a virar job. `_bioestatJobs` descarta em
   silêncio tudo que não tem 2 grupos com 2+ registros; era o descarte mais caro
   dos três, porque some com o painel inteiro e não sobra nem um rastro. */
function _bioestatPendentes(qid,study){
  var jobs={}; try{ _bioestatJobs(qid,study).forEach(function(j){ jobs[j.jobKey]=1; }); }catch(e){}
  var out=[];
  (study.avaliacoes||[]).forEach(function(av){ (av.variaveis||[]).forEach(function(v){
    var k=(av.id||av.data)+'|'+v;
    if(jobs[k]) return;
    /* Variável que não se avalia nesta data (ou em parcela nenhuma dela): não é
       análise pendente. Saía "16 parcelas fora · 0 de 0 notas" e contava na
       finalização (rodada de 22/12). */
    if(typeof _protocoloNaoAvalia==='function' && _protocoloNaoAvalia(study,av,v)) return;
    var _alguma=false;
    (study.tratamentos||[]).some(function(t){ for(var r=1;r<=Math.max(1,parseInt(study.numRepeticoes)||1);r++){
      if(!(typeof _avCelulaFora==='function'&&_avCelulaFora(study,av,{key:_avRowKey(t.id,r),tratId:t.id,rep:r},v))){ _alguma=true; return true; } } return false; });
    if(!_alguma) return;
    out.push({jobKey:k, avId:av.id, date:av.data, variavel:v, av:av});
  }); });
  return out;
}
function _bioestatPendentesHtml(qid,study){
  var pend=_bioestatPendentes(qid,study);
  if(!pend.length) return '';
  /* Avaliação futura ainda sem nota não é pendência: uma linha para todas, sem
     um cartão laranja para cada variável de cada data. */
  var hoje=(typeof todayISO==='function')?todayISO():'', datas=[];
  var agora=pend.filter(function(j){
    if(!hoje||!(String(j.date||'')>hoje)) return true;
    var p=null; try{ p=statPendencia(study,j.av,j.variavel); }catch(e){ return true; }
    if(!p||!p.celulas||p.total<p.celulas) return true;
    var d=isoToBR(j.date)||j.date; if(datas.indexOf(d)<0) datas.push(d); return false; });
  return agora.map(function(j){ return _bioestatPendenteCard(j,study,j.av); }).join('')+
    (datas.length?'<p class="e-hint" style="margin:8px 0 0">Ainda sem notas: '+esc(datas.join(', '))+'.</p>':'');
}
function _bioestatForenseCard(job,rel){
  if(!rel||!rel.ok) return _bioestatResumoCard(job,rel);
  var v=rel.veredito||{}, flags=v.flags||0, watches=v.watches||0;
  /* SINAL e TESTE QUE NÃO RODOU são coisas diferentes (revisão da triagem).
     O cartão listava os dois juntos ("Blocos parecidos demais — Exige
     repetição… Não foi executado." ao lado de um sinal forte) e, bastando um
     teste inconclusivo, o selo dizia "Triagem parcial / inconclusiva" POR CIMA
     dos sinais fortes. Agora o selo conta os sinais e diz "parcial" depois; os
     testes que não rodaram ficam numa linha à parte, só com o nome. */
  var sinais=(rel.achados||[]).filter(function(a){ return a.severidade==='flag'||a.severidade==='watch'; });
  var naoRodaram=(rel.achados||[]).filter(function(a){ return a.executado===false||a.severidade==='na'; }).map(function(a){ return a.nome; });
  var parcial=(v.cobertura_suficiente===false);
  /* Cores do tema (cores-padrao.css): o cartão era branco fixo e acendia no
     tema escuro. */
  /* Poucos testes rodaram e nenhum acusou: não é "sem anomalias" em verde. */
  var poucos=parcial&&!flags&&!watches;
  var _k=flags?'err':((watches||poucos)?'warn':'ok');
  var cor='var(--ag-'+_k+')', bd='var(--ag-'+_k+'-line)', bg='var(--ag-'+_k+'-bg)', chipbg='var(--ag-'+_k+'-bg)';
  var rot=flags?(flags+' '+_nP(flags,'sinal forte','sinais fortes')):(watches?(watches+' '+_nP(watches,'ponto','pontos')+' de atenção'):(poucos?'poucos dados':'sem anomalias'));
  if(parcial&&!poucos) rot+=' · parcial';
  var lis=sinais.map(function(a){ return '<li style="margin:2px 0"><b>'+esc(a.severidade==='flag'?'Sinal forte':'Atenção')+':</b> '+esc(a.nome)+(a.leitura?' — '+esc(a.leitura):(a.estatistica?' — '+esc(a.estatistica):''))+(a.explicacao_inocente?' <i>Pode ser legítimo: '+esc(a.explicacao_inocente)+'</i>':'')+'</li>'; }).join('');
  /* O resumo do motor às vezes já lista o que não rodou; aí não repete. */
  if(/N[ãa]o rodaram|Fora do alcance/.test(String(v.resumo||''))) naoRodaram=[];
  var nr=naoRodaram.length?'<div style="font-size:10.5px;color:var(--gp-text-3,#8a948e);margin-top:5px">'+(parcial?'Triagem parcial, poucos dados ainda. ':'')+'Não '+(naoRodaram.length>1?'rodaram':'rodou')+' por falta de dados ou de desenho: '+esc(naoRodaram.join('; '))+'.</div>'
    :(parcial?'<div style="font-size:10.5px;color:var(--gp-text-3,#8a948e);margin-top:5px">Triagem parcial, poucos dados ainda.</div>':'');
  return '<div style="padding:9px 11px;border:1px solid '+bd+';background:'+bg+';border-radius:9px;margin-top:7px">'+
    '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><b style="color:'+cor+'">'+esc(job.variavel)+' · '+esc(job.datasTexto?(job.datasTexto+(job.datas>1?' ('+job.datas+' avaliações)':'')):(isoToBR(job.date)||job.date||''))+'</b>'+
    '<span style="font-size:9px;padding:3px 6px;border-radius:999px;background:'+chipbg+';color:'+cor+';white-space:nowrap">'+esc(rot)+'</span></div>'+
    (v.resumo?'<div style="font-size:11px;color:var(--gp-text-2,#6a766f);margin-top:3px">'+esc(v.resumo)+'</div>':'')+
    (lis?'<ul style="margin:6px 0 0;padding-left:18px;font-size:11px;color:var(--gp-text-2,#5a655e)">'+lis+'</ul>':'')+
    nr+
  '</div>';
}
/* A linha de status leva o estudo consigo (data-qid/sid) para ser reescrita no
   lugar a cada aviso do motor, sem repintar a ficha inteira. */
function _bioestatStatusDiv(qid,sid,s){
  return '<div id="bioAutoStatus" class="bio-engine-status" data-qid="'+esc(qid)+'" data-sid="'+esc(sid)+'">'+esc(s.txt)+(s.sub?'<small>'+esc(s.sub)+'</small>':'')+'</div>';
}
/* `html` já vem escapado por quem chama. */
function _bioestatFalhaHtml(qid,sid,html){
  return '<div style="padding:10px 11px;border:1px solid var(--ag-err-line,#edc8c8);background:var(--ag-err-bg,#fff7f7);border-radius:10px;margin-top:7px;color:var(--ag-err,#8a4a4a);font-size:11px;font-weight:600;line-height:1.45">'+html+
    '<button type="button" onclick="_bioestatRepetir('+esc(JSON.stringify(qid))+','+esc(JSON.stringify(sid))+')" style="display:block;margin-top:7px;padding:7px 12px;border:1px solid var(--ag-err-line,#d9a3a3);background:var(--gp-s1,#fff);color:var(--ag-err,#8a3a3a);border-radius:8px;font:700 11px system-ui;cursor:pointer">Tentar de novo</button></div>';
}
/* A variável não fica abaixo de zero? Pelo tipo, ou por todos os valores ≥ 0. */
function _relNaoNegativo(job){
  if(!job) return false;
  if(/^(pct|contagem|razao|escala)$/.test(String(job.tipo||''))) return true;
  var rows=(job.aoa||[]).slice(1), visto=false;
  for(var i=0;i<rows.length;i++){ var x=parseFloat(String(rows[i]&&rows[i][11]).replace(',','.')); if(!isFinite(x)) continue; if(x<0) return false; visto=true; }
  return visto;
}
function _bioestatIntegratedHtml(qid,sid,study){
  var jobs=_bioestatJobs(qid,study);
  var abrir=study.desenho==='faixas'?'':'<button class="bio-configurar" onclick="openBioestat('+esc(JSON.stringify(qid))+','+esc(JSON.stringify(sid))+')">Configurar análise <span>Testemunha, modelos mistos e evolução no tempo</span></button>';
  /* Mesmo protocolo em outros locais: modulos/analise-conjunta.js. */
  try{ if(typeof conjuntaBotaoHtml==='function') abrir+=conjuntaBotaoHtml(qid,sid,study); }catch(e){}
  /* Nenhum job NÃO é o mesmo que nada a dizer. Antes o painel inteiro sumia da
     tela do estudo — e sumir é a única resposta que a pessoa não consegue
     interpretar. Se há avaliação lançada, ela merece saber o que falta. */
  var _pendHtml=_bioestatPendentesHtml(qid,study);
  if(!jobs.length){
    if(!_pendHtml) return '';
    return '<div class="sd-section"><div class="sd-section-title">Análise estatística <span style="font-weight:400;color:var(--gp-text-3,#8a948e)">· motor Agracta</span></div>'+
      '<div style="font-size:11px;color:var(--gp-text-2,#728078);margin:-2px 0 7px">Nenhuma avaliação fecha a grade ainda. O que falta para a análise nascer sozinha:</div>'+
      abrir+_pendHtml+'</div>';
  }
  var key=qid+'|'+sid, sig=_bioestatSignature(study), c=_bioAutoCache[key];
  /* Estudo em andamento: o pedido é automático (tempo real). O botão fica só
     para o finalizado, que não recalcula sozinho. */
  if(_bioSolicitado[key]!==sig && !(c&&c.sig===sig&&c.manual) && !estudoFinalizado(study)){
    _bioSolicitado[key]=sig; _bioSolicitadoGravar();
  }
  if(_bioSolicitado[key]!==sig && !(c&&c.sig===sig&&c.manual)){
    var fhtml='';_bioestatJobsForense(qid,study,jobs).forEach(function(j){var r=c&&c.sig===sig&&c.results&&c.results[j.jobKey];if(r)fhtml+=_bioestatForenseCard(j,r);});
    return '<div class="sd-section"><div class="sd-section-title">Análise estatística</div>'+abrir+_bioBotaoCalcular(qid,sid)+
      /* Eram dois parágrafos soltos, em letra de título, numa seção cada:
         "calcule de novo" antes do primeiro cálculo e uma "Triagem forense"
         vazia. Uma linha diz o que o botão faz. */
      '<div class="e-hint" style="margin:6px 0 0">Calcula a análise e a triagem forense com os dados lançados até agora.</div></div>'+
      (fhtml?'<div class="sd-section"><div class="sd-section-title">Triagem forense automática</div>'+fhtml+'</div>':'');
  }
  var tot=(c&&c.sig===sig&&c.total)||(jobs.length+_bioestatJobsForense(qid,study,jobs).length), body='', fbody='';
  if(!c||c.sig!==sig){
    /* O pedido fica gravado no aparelho (agracta-bio-solicitado), mas o motor
       só andava no toque do botão: reabrir o app depois de pedir deixava
       "Preparando… 0 de N" para sempre, sem botão. Pedido feito e nada na
       mesa: retoma. Depois da 1ª volta c.sig===sig e não entra mais aqui. */
    if(_bioSolicitado[key]===sig && !estudoFinalizado(study) && typeof setTimeout==='function'){
      setTimeout(function(){ try{ var c2=_bioAutoCache[key]; if(c2&&c2.sig===sig) return; _bioestatEnsureStudy(qid,sid); _bioestatRefreshOpen(_bioAutoCache[key]); }catch(e){} },0);
    }
    jobs.forEach(function(j){body+=_bioestatRapidoCard(j,study);});
    /* Texto de partida: a linha é reescrita no lugar assim que o motor diz em
       que pé está (abrindo, baixando, carregando, calculando). */
    body+=_bioestatStatusDiv(qid,sid,{txt:'Preparando as verificações avançadas no aparelho… 0 de '+tot, sub:'No primeiro uso o módulo estatístico é baixado uma vez e depois funciona offline.'});
    fbody='<div class="bio-engine-status">Triagem forense aguardando o motor avançado…<small>Uma por variável, com todas as avaliações juntas. Ela verifica padrões atípicos sem alterar os dados originais.</small></div>';
  }
  /* "Repetições insuficientes" era o diagnóstico genérico para qualquer motivo.
     Quando a pendência tem endereço, ela vale mais que a frase. */
  else if(c.status==='empty'){ body=_pendHtml||'<div style="font-size:11px;color:var(--gp-text-2,#7c8a80)">Ainda não há repetições suficientes para análise automática.</div>'; }
  else if(c.status==='erro'){
    jobs.forEach(function(j){body+=_bioestatRapidoCard(j,study);});
    body+=_bioestatFalhaHtml(qid,sid,'As verificações avançadas não rodaram: '+esc(c.erro||'erro no preparo')+' A prévia acima continua valendo.');
  }
  else {
    /* Renderização PROGRESSIVA: mostra a análise de cada avaliação assim que o job dela termina,
       sem esperar a triagem forense (que no Pyodide frio pode demorar ~1 min). */
    var res=(c&&c.results)||{}, faltamAnalise=0, faltamForense=0;
    jobs.forEach(function(j){
      /* Sem variação residual é resultado, não erro: o quadro vermelho tirava as
         médias da tela e deixava só a frase do motor (27/12). */
      var _semV=_bioestatSemVariacao(res[j.jobKey])?_bioestatRapidoCard(j,study,true):'';
      if(_semV) body+=_semV;
      else if(res[j.jobKey]) body+=_bioestatResumoCard(j,res[j.jobKey],qid,sid); else {body+=_bioestatRapidoCard(j,study);faltamAnalise++;}
    });
    var _jobsF=_bioestatJobsForense(qid,study,jobs);
    _jobsF.forEach(function(j){
      if(res[j.jobKey]) fbody+=_bioestatForenseCard(j,res[j.jobKey]); else faltamForense++;
    });
    /* A curva de sobrevivência entra ANTES das análises por data: num
       bioensaio ela é a resposta, e as leituras avulsas são o caminho. */
    var _tHtml='';
    _bioestatJobsTempo(qid,study).forEach(function(j){
      if(res[j.jobKey]) _tHtml+=_bioestatTempoCard(j,res[j.jobKey],qid,sid);
      else _tHtml+='<div class="bio-engine-status">Curva de sobrevivência de <b>'+esc(j.variavel)+'</b> em segundo plano…<small>Ela usa as leituras de todas as datas juntas.</small></div>';
    });
    body=_tHtml+body;
    if(faltamAnalise>0) body+=_bioestatStatusDiv(qid,sid,(c.status==='loading'&&_bioestatStatusTexto(key))||{txt:'Verificações avançadas em segundo plano… '+(jobs.length-faltamAnalise)+' de '+jobs.length, sub:'A prévia acima já pode ser usada; ela será substituída pelo relatório completo.'});
    if(faltamForense>0) fbody+='<div class="bio-engine-status">Triagem forense em segundo plano… '+(_jobsF.length-faltamForense)+' de '+_jobsF.length+' variáve'+(_jobsF.length>1?'is':'l')+'<small>Uma triagem por variável, com todas as avaliações juntas.</small></div>';
    /* Terminou com erro? O motivo está em cada cartão; aqui fica o caminho de
       volta. Antes o erro ("tempo esgotado") ficava até fechar o app. */
    var _falhas=Object.keys(res).filter(function(k){ return res[k]&&res[k].ok!==true&&!_bioestatSemVariacao(res[k]); }).length;
    if(_falhas&&c.status!=='loading'&&!estudoFinalizado(study))
      body+=_bioestatFalhaHtml(qid,sid,_falhas+(_falhas>1?' verificações avançadas terminaram':' verificação avançada terminou')+' com erro — o motivo está no cartão. Se foi o motor (tempo, memória, internet), tente de novo.');
  }
  /* UMA folha por ALVO. Antes era um botão só, cravado na variável mais frequente —
     estudo com alvos diferentes (Mancha angular + Cercospora) só gerava a primeira. */
  var _diag=[]; try{ _diag=_pranchaDiag(qid,sid); }catch(e){}
  var _btnPrancha='';
  /* Bancada não tem área sob a curva de doença: é curva de mortalidade no tempo. */
  var _bancadaP=false; try{ _bancadaP=isQuadraLab(qid); }catch(e){}
  if(_diag.length){
    var _linhas=_diag.map(function(d){
      var det=d.ok
        ? ((_bancadaP?(d.datas+' '+_nP(d.datas,'leitura','leituras')+(d.datas>1?' · curva no tempo':'')):(d.datas+' data'+(d.datas>1?'s':'')+(d.datas>1?' · curva + AACPD':' · sem curva no tempo')))+(d.parciais?(' · '+d.parciais+' '+_nP(d.parciais,'incompleta','incompletas')+' de fora'):'')+(d.descritivo?(d.faixa?' · faixa única: descritivo, sem teste':' · 1 repetição: descritivo, sem teste'):''))
        : d.motivo;
      if(!d.ok) return '<div style="padding:8px 10px;border:1px dashed var(--gp-line,#d8dfd9);border-radius:8px;margin-top:5px;color:var(--gp-text-3,#8a948e);font-size:11px">'+
        '<b style="color:var(--gp-text-2,#6d7a72)">'+esc(d.variavel)+'</b> — '+esc(det)+'</div>';
      return '<button onclick="openPranchaEstudo(\''+_jsArg(qid)+'\',\''+_jsArg(sid)+'\','+esc(JSON.stringify(d.variavel))+')" '+
        'style="width:100%;text-align:left;padding:9px 11px;border:1px solid var(--gp-line,#bfd3c6);background:var(--gp-s2,#f4f9f6);color:var(--marca-tinta,#1f5136);border-radius:9px;font:700 12px system-ui;cursor:pointer;margin-top:5px">'+
        ''+esc(d.variavel)+'<div style="font-weight:400;font-size:10.5px;color:var(--gp-text-2,#6d8579);margin-top:2px">'+esc(det)+'</div></button>';
    }).join('');
    _btnPrancha='<div style="margin:8px 0 2px"><div style="font-size:11px;color:var(--gp-text-2,#728078);margin-bottom:2px">Folha de gráficos para o relatório — uma por alvo avaliado. Baixa em SVG ou PNG. As letras da folha vêm do Tukey em √(x+0,5) e podem diferir das desta análise, que escolhe a escala pelos dados.</div>'+_linhas+'</div>';
  }
  var sec='<div class="sd-section"><div class="sd-section-title">Análise estatística <span style="font-weight:400;color:var(--gp-text-3,#8a948e)">· motor Agracta</span></div>'+
    '<div style="font-size:11px;color:var(--gp-text-2,#728078);margin:-2px 0 7px">O motor escolhe a rota, verifica pressupostos e compara os tratamentos sem abrir outra tela.</div>'+
    /* As avaliações descartadas entram DEPOIS das analisadas. Um estudo com três
       datas em que só uma fecha mostrava uma análise e duas ausências mudas. */
    abrir+body+_pendHtml+_btnPrancha+'</div>';
  if(fbody) sec+='<div class="sd-section"><div class="sd-section-title">Triagem forense <span style="font-weight:400;color:var(--gp-text-3,#8a948e)">· integridade dos dados</span></div>'+
    '<div style="font-size:11px;color:var(--gp-text-2,#728078);margin:-2px 0 7px">Uma triagem por variável, com todas as avaliações juntas. Sinaliza padrões atípicos (dígitos, arredondamento, duplicatas, dispersão, gradiente de campo) para conferência — não é prova de fraude.</div>'+fbody+'</div>';
  return sec;
}
/* Re-renderiza o detalhe do estudo quando a análise fica pronta — usado tanto pelo handler de
   mensagem quanto pelo watchdog (antes só o handler atualizava, então um job que estourava o
   tempo deixava o spinner preso na tela mesmo com o cache 'ready'). Tolerante: dispara também se
   o spinner ainda estiver na tela, mesmo que a checagem do overlay falhe. */
/* A ficha deste estudo está na tela agora? Repintar em segundo plano (resultado
   da estatística, culturas do Agrofit) só pode acontecer com ela aberta: voltar
   para a quadra não limpa curSid, e o repintar reabria o estudo sozinho. */
function _estudoNaTela(qid,sid){
  var ov=document.getElementById('sdOvl');
  return !!(ov&&ov.classList.contains('open')&&curV===qid&&curSid===sid);
}
var _bioRefreshT=null, _bioRefreshFim=false, _bioRefreshUlt=0;
/* REPINTAR A FICHA INTEIRA É CARO (estudo completo, 21/12). Antes, cada análise
   pronta refazia a ficha 120 ms depois: com dezenas de análises na fila, a ficha
   era refeita sem parar, inclusive por baixo da grade de avaliação aberta, e o
   preenchimento ficava lento. Agora:
   - a linha de progresso do motor se atualiza a cada resultado (barato);
   - durante o cálculo, a ficha é refeita no máximo a cada 6 s;
   - ao terminar (pronto ou erro), refaz uma vez;
   - com a grade de avaliação aberta ou um campo da ficha em edição, espera. */
var _BIO_REPINTAR_MS=6000;
function _bioFichaOcupada(){
  if(window._avEditing) return true;
  try{
    var ae=document.activeElement, ov=document.getElementById('sdOvl');
    return !!(ae&&ov&&ov.contains(ae)&&/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName||''));
  }catch(e){ return false; }
}
function _bioRepintarFicha(c){
  _bioRefreshT=null;
  if(!_estudoNaTela(c.qid,c.sid)){ _bioRefreshFim=false; return; }
  if(_bioFichaOcupada()){ _bioRefreshT=setTimeout(function(){ _bioRepintarFicha(c); },1500); return; }
  _bioRefreshFim=false; _bioRefreshUlt=Date.now();
  openStudyDetail(c.qid,c.sid);
}
function _bioestatRefreshOpen(c){
  /* A grade de avaliação aberta deste estudo mostra a triagem forense ao vivo. */
  try{ if(c&&c.qid===curV&&c.sid===curSid&&typeof avForenseCompletaPintar==='function') avForenseCompletaPintar(); }catch(e){}
  if(c&&window.AgEstudoPagina&&window.AgEstudoPagina.atualizarAnalises)window.AgEstudoPagina.atualizarAnalises(c);
  try{ _bioestatStatusNaTela(); }catch(e){}
  /* #bioAutoStatus fica no DOM da ficha fechada: não prova que ela está aberta. */
  if(!c||!_estudoNaTela(c.qid,c.sid))return;
  var fim=(c.status==='ready'||c.status==='erro');
  if(fim){
    if(_bioRefreshFim&&_bioRefreshT) return;
    clearTimeout(_bioRefreshT); _bioRefreshFim=true;
    _bioRefreshT=setTimeout(function(){ _bioRepintarFicha(c); },120);
    return;
  }
  if(_bioRefreshT) return; /* já há uma repintura marcada: este resultado entra nela */
  _bioRefreshT=setTimeout(function(){ _bioRepintarFicha(c); },Math.max(120,_BIO_REPINTAR_MS-(Date.now()-_bioRefreshUlt)));
}

/* ===== Análise: testemunha selecionável, % de controle e AUDPC ===== */
/* Testemunha e papel do tratamento contam a mesma coisa. Regra única (a mesma
   do protocolo-avaliacoes.js): marcado como testemunha ⇔ papel ≠ experimental.
   A caixinha é o atalho: marcar sem papel vira "sem intervenção"; desmarcar
   volta a "experimental". Papel positivo/sem alvo continua marcado. */
function _tratAlinharPapel(t){
  if(!t) return t;
  var p=t.papelControle||'';
  if(t.testemunha && (!p || p==='experimental')) t.papelControle='sem_intervencao';
  else if(!t.testemunha && p && p!=='experimental') t.papelControle='experimental';
  return t;
}
function studyTestemunha(s){ /* base do % de controle: 1ª testemunha marcada (preserva a antiga se ainda marcada). */
  var ts=s.tratamentos||[];
  /* Controle positivo e referência sem alvo são "checks", mas não podem ser a
     base do % de controle quando existe uma testemunha de verdade marcada. */
  function _testemunhaPodeSerBase(t){ return !!(t && t.testemunha && t.papelControle!=='positivo' && t.papelControle!=='sem_alvo'); }
  var pt=s.testemunha ? ts.find(function(t){return t&&t.id===s.testemunha;}) : null;
  if(_testemunhaPodeSerBase(pt)) return s.testemunha;
  for(var j=0;j<ts.length;j++){ if(_testemunhaPodeSerBase(ts[j])) return ts[j].id; }
  /* sem testemunha "de verdade": comportamento antigo, intacto */
  if(pt&&pt.testemunha) return s.testemunha;
  for(var i=0;i<ts.length;i++){ if(ts[i]&&ts[i].testemunha) return ts[i].id; }
  /* Só o formato antigo não tinha uma escolha explícita por tratamento.
     Desmarcar a última caixa precisa limpar também a referência do estudo. */
  if(ts.some(function(t){ return t && typeof t.testemunha!=='undefined'; })) return '';
  return pt ? pt.id : (ts[0] && ts[0].id || '');
}
/* Conjunto de testemunhas/checks = referência primária (% controle) + as marcadas por tratamento */
function studyTestemunhas(s){ var set={}, ref=studyTestemunha(s); if(ref)set[ref]=true; (s.tratamentos||[]).forEach(function(t){ if(t&&t.testemunha)set[t.id]=true; }); return Object.keys(set); }
function isTestemunha(s,id){ return studyTestemunhas(s).indexOf(id)>=0; }
/* Rótulo curto do papel de controle. "Padrão (controle positivo)" e
   "Testemunha não infestada" continuam marcados como testemunha (regra única de
   _tratAlinharPapel), mas não são testemunha para quem lê: antes saíam como
   "(test.)" na Calc, nas exportações e no dossiê. */
function papelControleCurto(t){
  if(!t||!t.testemunha) return '';
  if(t.papelControle==='positivo') return 'padrão';
  if(t.papelControle==='sem_alvo') return 'sem alvo';
  return 'test.';
}
function papelControleRotulo(t){
  if(!t||!t.testemunha) return '';
  if(t.papelControle==='positivo') return 'Padrão (controle positivo)';
  if(t.papelControle==='sem_alvo') return 'Testemunha não infestada';
  return 'Testemunha';
}
function _papelMarca(s,id){
  if(!isTestemunha(s,id)) return '';
  var t=((s&&s.tratamentos)||[]).filter(function(x){ return x&&x.id===id; })[0];
  return ' ('+((t&&t.testemunha)?papelControleCurto(t):'test.')+')';
}
function _avMeans(study, av){
  if(av.duplaLeitura && AvaliacaoCore.emCegamento(study,av))return {};
  var rows=_avRowsForStudy(study,false), vars=(av.variaveis||[]), sum={}, cnt={};
  rows.forEach(function(rw){ vars.forEach(function(v){ var n=parseFloat(String(_avNota(av,rw,v,study)).replace(',','.')); if(!isNaN(n)){ var k=rw.tratId; (sum[k]=sum[k]||{}); (cnt[k]=cnt[k]||{}); sum[k][v]=(sum[k][v]||0)+n; cnt[k][v]=(cnt[k][v]||0)+1; } }); });
  var m={}; Object.keys(sum).forEach(function(k){ m[k]={}; vars.forEach(function(v){ if(cnt[k]&&cnt[k][v]) m[k][v]=sum[k][v]/cnt[k][v]; }); }); return m;
}
/* Mesmo valor, mesmo número em toda tela: 68,75 é 68,8 e -68,75 é -68,8 (o
   Math.round puro dava -68,7), e 68,7499999999 da conta também é 68,8. */
function _r1(x){ return AgractaDecimais.arredondar(x,1); }
/* O mesmo arredondamento, escrito para gente: vírgula decimal ("45,3", não "45.3"). */
/* Valor DERIVADO na grade (média das subamostras, n/N): só exibição, com vírgula. */
function _vBR(v){ return /^-?\d+\.\d+$/.test(String(v))?String(v).replace('.',','):String(v); }
function _r1t(x){ return AgractaDecimais.formatar(x,1,'pt'); }
function _avMediaTxt(x){ return AgractaDecimais.formatar(x,2,'pt'); }
function _pctCtrl(ref, val, sentido, tipo){
  /* % de controle vs testemunha, em duas famílias:

     sentido 'menor' (padrão — dano, severidade, incidência: a testemunha é a MAIOR)
       redução de Abbott: (test − tratado) / test × 100.
       Devolve null (→ "—") fora da faixa válida: testemunha ≤ 0 (divisão instável) ou
       resultado < -999% (testemunha quase zero). Entre -100 e -999 o número aparece:
       testemunha 10 e tratado 25 é -150%, e "—" se lia como falta de dado.

     sentido 'maior' (mortalidade e afins: a testemunha é a MENOR)
       mortalidade corrigida de Abbott: (tratado − test) / (100 − test) × 100.
       Só faz sentido em variável limitada a 100% (razão n/N e escala já são). */
  if(ref==null || val==null) return null;
  if(sentido==='maior'){
    /* A fórmula abaixo divide por (100 − test): ela SÓ vale se a variável for
       limitada a 100. 'razao' (n/N×100), 'escala' (McKinney) e 'pct' já saem
       assim de _avDerivar; 'contagem' NÃO — chega como número bruto de insetos.

       Antes isto passava: uma média de 5 mortos na testemunha e 40 no tratado
       (de 50 avaliados) dava (40−5)/(100−5)×100 = 36,8%, quando o Abbott certo
       sobre as porcentagens é (80−10)/(100−10)×100 = 77,8%. Subestimava 41
       pontos. Pior: testemunha 99 e tratado 198 imprimia 9.900% de eficácia,
       porque a única guarda barrava apenas testemunha ≥ 100.

       Contagem não tem denominador aqui — o N avaliado não é guardado nesse
       tipo. Então não há como corrigir a conta, só como recusá-la: devolve null
       e a célula mostra "—". Para ter eficácia de Abbott numa variável de
       mortalidade, a coluna precisa ser do tipo "razão n/N". */
    if(tipo==='contagem') return null;
    /* Medida livre (produtividade kg/ha, peso, estande): sem teto de 100, o
       Abbott daria "—". O que se lê é o ganho sobre a testemunha:
       (tratado − test) / test × 100. Colheita em campo, 12/2026. */
    if(tipo==='numero'){ if(!(ref>0)) return null; var g=(val-ref)/ref*100; return isFinite(g)?g:null; }
    if(!(ref<100) || ref<0) return null;
    var mc=(val-ref)/(100-ref)*100;
    if(!isFinite(mc) || mc < -999) return null;
    return mc;
  }
  if(!(ref>0)) return null;
  var e=(ref-val)/ref*100;
  if(!isFinite(e) || e < -999) return null;
  return e;
}
/* ===== EFICÁCIA: A FÓRMULA QUE A LITERATURA MANDA, ESCOLHIDA NUM LUGAR SÓ =======
   A tabela da avaliação, o ranking, as planilhas e o relatório do cliente
   calculavam cada um a sua com _pctCtrl — sempre a redução de Abbott, inclusive
   onde ela não se aplica:
     - CONTAGEM de indivíduos vivos com leitura ANTES da primeira aplicação (a
       prévia): as parcelas partem de populações diferentes, e a eficácia é a de
       Henderson & Tilton (1955), que desconta a partida e a variação da
       testemunha no tempo: (1 − Ta·Cb / Tb·Ca) × 100;
     - na própria PRÉVIA não há eficácia: nada foi aplicado ainda, e o "% de
       controle" que aparecia ali era diferença de partida lida como efeito.
   Mortalidade (sentido "maior") segue com Abbott (1925) / Schneider-Orelli
   (1947); severidade, incidência e contagem sem prévia, com a redução de Abbott,
   (1 − T/C) × 100. A prévia só é reconhecida com aplicação REGISTRADA: sem ela
   não há como saber o que veio antes. */
function _avBaseAplicacao(study){
  var b=null; try{ b=_pranchaBase(study); }catch(e){ b=null; }
  return (b&&b.fonte==='aplicacao'&&b.data)?b.data:null;
}
function _avDataDe(av){ try{ return pD(isoToBR(av&&av.data))||pD(av&&av.data)||null; }catch(e){ return null; } }
/* A hora em que a 1ª aplicação começou (▶ Iniciar ou "Hora de início"). Com
   duas aplicações no mesmo primeiro dia, vale a mais cedo. */
function _avHoraPrimeiraAplicacao(study, b){
  var h='';
  (study&&study.aplicacoes||[]).forEach(function(a){
    var d=_avDataDe(a); if(!d||+d!==+b) return;
    var x=String((a.inicio&&a.inicio.hora)||a.hora||'').slice(0,5);
    if(x && (!h || x<h)) h=x;
  });
  return h;
}
/* PRÉVIA: a leitura antes de qualquer produto. Achado de uso (09/12/2026): a
   prévia feita NO DIA da 1ª aplicação, de manhã, antes de pulverizar, saía com
   % de controle e letras de Tukey, como se fosse resultado. Agora é prévia:
     - a de data anterior à 1ª aplicação (como antes);
     - a do mesmo dia com hora anterior ao início da aplicação;
     - a marcada "Prévia" no tipo de avaliação, desde que não seja de data
       posterior à 1ª aplicação (aí já houve produto). Sem aplicação registrada
       ainda, a marcação basta: é o caso de quem faz a prévia antes de aplicar. */
function _avEhPrevia(study, av){
  var b=_avBaseAplicacao(study), d=_avDataDe(av), marcada=String(av&&av.tipo||'')==='Prévia';
  if(!b) return marcada;
  if(!d) return false;
  if(d<b) return true;
  if(+d!==+b) return false;
  if(marcada) return true;
  var hi=_avHoraPrimeiraAplicacao(study,b), ha=String(av&&av.hora||'').slice(0,5);
  return !!(hi && ha && ha<hi);
}
/* Leitura no DIA da 1ª aplicação, sem hora nem momento declarado: pode ser a
   prévia (de manhã, antes de pulverizar) ou um 0 DAA de verdade. O app não
   presume: pergunta, na lista e na folha da avaliação. */
function _avDiaAplicacaoSemHora(study, av){
  if(!av||String(av.tipo||'')==='Prévia'||av.hora) return false;
  var b=_avBaseAplicacao(study), d=_avDataDe(av);
  if(!b||!d||+d!==+b) return false;
  try{ var m=avMomento(av,0); if(m&&m.explicito) return false; }catch(e){}
  return true;
}
function _avPreviaDe(study, av, v){
  if(!_avBaseAplicacao(study)||!av||_avEhPrevia(study,av)) return null;
  var d=_avDataDe(av); if(!d) return null;
  var melhor=null, dm=null;
  (study.avaliacoes||[]).forEach(function(a){
    if(!a||a===av||(a.variaveis||[]).indexOf(v)<0||!_avEhPrevia(study,a)) return;
    var da=_avDataDe(a); if(!da||da>d) return;
    if(!melhor||da>dm||(+da===+dm&&String(a.hora||'')>String(melhor.hora||''))){ melhor=a; dm=da; }
  });
  return melhor;
}
/* Na prévia o teste continua, com outra pergunta: as parcelas partiram iguais?
   Letras de Tukey ali seriam lidas como resultado — e não há resultado ainda. */
function _statPreviaLeitura(p){
  var pf=(p==null||!isFinite(p))?null:(p<0.001?'&lt;0,001':Number(p).toLocaleString('pt-BR',{maximumFractionDigits:3}));
  var h='<div class="stat-previa" style="font-size:11px;line-height:1.45;margin-top:5px;padding:6px 8px;border-radius:8px;background:var(--gp-s2,#edf0ee);color:var(--gp-text-2,#486053)"><b>Prévia (antes da 1ª aplicação):</b> espera-se igualdade entre os tratamentos. ';
  if(pf==null) h+='Sem teste F calculável nesta leitura.';
  else if(p<0.05) h+='<span style="color:var(--ag-warn,#b07d18)">⚠ p='+pf+': as parcelas já partiram diferentes — a doença/praga não está distribuída por igual. Registre isso no relatório.</span>';
  else h+='✓ p='+pf+': partida homogênea entre os tratamentos.';
  return h+' Sem letras de comparação: nada foi aplicado ainda.</div>';
}
function _statPreviaPergunta(study, av){
  try{ if(!_avDiaAplicacaoSemHora(study,av)) return ''; }catch(e){ return ''; }
  return '<div class="stat-previa-q" style="font-size:10px;color:var(--ag-warn,#b07d18);margin-top:3px">⚠ Lida no dia da 1ª aplicação, sem hora. Se foi a prévia (antes de pulverizar), marque o tipo "Prévia" na avaliação: estas letras deixam de valer como resultado.</div>';
}
function _statPreviaTxt(p){
  if(p==null||!isFinite(p)) return 'prévia: sem teste F';
  return 'prévia: '+(p<0.05?'parcelas partiram diferentes (p<0,05)':'partida homogênea (p≥0,05)');
}
/* Contagem por área ("Pústulas/cm²", "Ovos por folha") é densidade de praga ou
   doença, não medida: o "cm" do nome fazia a variável cair em "diferença sobre
   a testemunha" e sair sem % de controle (rodada de 21/12). */
function _avEhDensidade(v){
  var x=String(v||'');
  return /p[úu]stula|les[ãaõo]|ovos?\b|ninfa|larva|inseto|esporo|col[ôo]nia|[áa]caro|pulg[ãaõo]|lagarta|percevejo|mosca|trips/i.test(x)
    && /\/\s*(?:cm|mm|m|dm)\s*[²2]?|\bpor\s+(?:cm|mm|m|dm|folha|planta|fol[íi]olo|ponteiro)/i.test(x);
}
function _avEhMedida(av, v){
  var t=_avTipo(av,v);
  /* Contagem com nome de medida (estande, stand, peso) também: Abbott parte de uma
     escala até 100, e (13 − 12) / (100 − 12) daria 1,1% para um estande 8% maior. */
  if(t!=='numero' && _avEhDensidade(v)) return false;
  return t==='numero' || ((t==='pct'||t==='contagem') && typeof _avEhMedidaLivre==='function' && _avEhMedidaLivre(v));
}
/* Diferença percentual sobre a testemunha, com sinal: +12 = 12% acima. */
function _avGanho(tm, mv){
  if(tm==null||mv==null||!(tm>0)) return null;
  var g=(mv-tm)/tm*100; return isFinite(g)?g:null;
}
function _avMetodoEficacia(study, av, v){
  var cfg=(av.varcfg||{})[v]||{};
  if(cfg.calculoControle==='nenhum'||(cfg.escalaModo==='nota'&&_avTipo(av,v)==='escala'))return {metodo:'nenhum',rotulo:'Sem cálculo de controle',curto:'',refs:[]};
  if(_avEhPrevia(study,av)) return {metodo:'previa', rotulo:'prévia (antes da 1ª aplicação)', curto:'prévia', refs:[]};
  var sent=_avSentido(av,v), tipo=_avTipo(av,v);
  /* MEDIDA (altura em cm, produtividade, peso, estande): não é dano nem praga,
     então não há "controle" nem "eficácia". O que se lê é quanto o tratado
     ficou acima (ou abaixo) da testemunha. Antes, a altura caía no Abbott e o
     ganho de altura saía no gráfico e no relatório como "% de controle". */
  /* Placa in vitro: o diâmetro da colônia é medida em mm, mas o que se lê é a
     inibição do crescimento micelial — a mesma do painel da bancada, sobre o
     crescimento (Ø − disco). Antes saía "−12,6%" de diferença aqui e "15%" de
     inibição lá, para a mesma placa. */
  if(String((study&&study.tipoEstudo)||'')==='Fungo in vitro' && window.BioensaioCore && BioensaioCore.papelDaVariavel('placa',v)==='diametro')
    return {metodo:'inibicao', rotulo:'Inibição do crescimento micelial (Vincent, 1947): (testemunha − tratado) ÷ (testemunha − disco) × 100', curto:'Inibição', refs:[]};
  if(_avEhMedida(av,v)) return {metodo:'ganho', rotulo:'Diferença sobre a testemunha: (tratado − testemunha) ÷ testemunha × 100', curto:'dif. test.', refs:[]};
  /* Seletividade e fitotoxicidade não têm alvo: não há o que controlar. O
     rótulo dizia "Abbott" sem número nenhum ao lado (CAMPO-05, 21/12). */
  if(/fitotox|seletiv/i.test(String(v||''))||String((study&&study.tipoEstudo)||'')==='Seletividade/Fitotoxicidade')
    return {metodo:'nenhum',rotulo:'Sem cálculo de controle (seletividade)',curto:'',refs:[]};
  if(sent==='maior') return {metodo:'abbott-mort', rotulo:'Abbott (1925) / Schneider-Orelli (1947)', curto:'Abbott', refs:['abbott','schneiderOrelli']};
  if(tipo==='contagem'){
    var p=_avPreviaDe(study,av,v);
    if(p) return {metodo:'ht', previa:p, rotulo:'Henderson & Tilton (1955)', curto:'H-T', refs:['hendersonTilton']};
  }
  return {metodo:'abbott', rotulo:'Abbott (1925)', curto:'Abbott', refs:['abbott']};
}
/* Eficácia de UM tratamento numa leitura. tm e mv são as médias que quem chama já
   tem (testemunha e tratamento): a fórmula muda, a chamada não. */
function _avEficacia(study, av, v, tratId, tm, mv, met){
  met=met||_avMetodoEficacia(study,av,v);
  if(met.metodo==='previa'||met.metodo==='nenhum') return null;
  var cfg=(av.varcfg||{})[v]||{}, tr=(study.tratamentos||[]).find(function(t){return t.id===tratId;});
  if(tr&&tr.papelControle==='sem_alvo')return null;
  if(cfg.referencia){var mm=_avMeans(study,av);tm=mm[cfg.referencia]&&mm[cfg.referencia][v];}
  if(met.metodo==='ganho') return _avGanho(tm,mv);
  if(met.metodo==='inibicao'){
    var _dk=0; try{ _dk=Number(BioensaioCore.protocolo(study,'placa').discoMm)||0; }catch(e){}
    tm=Number(tm); mv=Number(mv);
    if(!isFinite(tm)||!isFinite(mv)||tm-_dk<=0) return null;
    return (tm-mv)/(tm-_dk)*100;
  }
  if(met.metodo==='ht'){
    var test=((av.varcfg||{})[v]||{}).referencia||studyTestemunha(study), mp=_avMeans(study,met.previa);
    var Tb=mp[tratId]&&mp[tratId][v], Cb=mp[test]&&mp[test][v];
    var e=(window.BioensaioCore)?BioensaioCore.hendersonTilton(mv,Tb,tm,Cb):null;
    if(e==null||!isFinite(e)||e<-999) return null;
    return e;
  }
  return _pctCtrl(tm,mv,_avSentido(av,v),_avTipo(av,v));
}
/* Sentido da variável: 'maior' = quanto maior, melhor (mortalidade). Padrão 'menor'. */
function _avSentido(src,v){ var c=(src&&src.varcfg&&src.varcfg[v])||{}; return c.sentido==='maior'?'maior':'menor'; }
/* Última avaliação do estudo que define a variável — de onde sai a config dela nos resumos. */
function _avCfgDoEstudo(study,v){
  var out=null;
  ((study&&study.avaliacoes)||[]).forEach(function(a){ if((a.variaveis||[]).indexOf(v)>=0 && a.varcfg && a.varcfg[v]) out=a; });
  return out;
}
function avResultHtml(study, av){
  if(av.duplaLeitura && AvaliacaoCore.emCegamento(study,av)){
    return '<div class="e-hint">Resultado provisório. Notas e médias ocultas até o fim da leitura dupla.</div>';
  }
  var vars=(av.variaveis||[]); if(!vars.length) return '';
  var means=_avMeans(study,av); if(!Object.keys(means).length) return '';
  _avCss(); var test=studyTestemunha(study), ts=(study.tratamentos||[]), h='';
  if(typeof AvaliacaoCore!=='undefined' && !AvaliacaoCore.avaliacao(study,av).complete)h='<div class="e-hint">Resultado provisório. Avaliação incompleta.</div>';
  vars.forEach(function(v){
    var cfg=(av.varcfg||{})[v]||{};if(cfg.naoAvaliar||cfg.calculoControle==='nenhum')return;
    test=cfg.referencia||studyTestemunha(study);
    var tm=(means[test]&&means[test][v]);
    /* Em mortalidade o número de Abbott é a EFICÁCIA — chamar de "% controle"
       obriga quem lê o relatório a adivinhar qual das duas fórmulas rodou. */
    var _efic=(_avSentido(av,v)==='maior'), _met=_avMetodoEficacia(study,av,v);
    if(_met.metodo==='nenhum') return;
    var _gan=(_met.metodo==='ganho');
    var _col=(_met.metodo==='previa')?'prévia':(_met.metodo==='inibicao')?'% inib.':(_gan?'± test.':(_met.metodo==='ht'?'% efic (H-T)':(_efic?'% efic':'% ctrl')));
    var _tit=(_met.metodo==='previa')?'média · leitura antes da 1ª aplicação':(_met.metodo==='inibicao')?'média &amp; inibição do crescimento':(_gan?'média &amp; diferença sobre a testemunha':(_met.metodo==='ht'?'média &amp; eficácia (Henderson &amp; Tilton)':(_efic?'média &amp; eficácia (Abbott)':'média &amp; % controle')));
    h+='<div class="res-title">'+esc(v)+' · '+_tit+'</div><div class="av-scroll"><table class="av-table"><thead><tr><th>Trat.</th><th>Média</th><th title="'+esc(_met.rotulo)+'">'+_col+'</th></tr></thead><tbody>';
    ts.forEach(function(t){ var mv=means[t.id]&&means[t.id][v], ctrl;
      if(t.id===test) ctrl='<b>ref.</b>';
      else if(t.papelControle==='sem_alvo')ctrl='<span>sem alvo</span>';
      else if(_met.metodo==='previa') ctrl='<span style="color:var(--gp-text-3,#8a948e)">base</span>';
      else { var _c=_avEficacia(study,av,v,t.id,tm,mv,_met); ctrl=(_c!=null)?((_gan&&_c>0?'+':'')+_r1t(_c)+'%'):'—'; }
      /* Mesmo produto em dois tratamentos: só a dose os separa (rodada de 21/12). */
      var _dz=''; try{ if(t.produto&&ts.filter(function(x){ return x&&x.produto===t.produto; }).length>1) _dz=_tratDoseCurta(study,t.id)||''; }catch(e){ _dz=''; }
      h+='<tr><td class="av-tname">'+esc(t.id)+(_dz?' <span style="font-weight:400;color:var(--gp-text-3,#8a948e)">'+esc(_dz)+'</span>':'')+(t.id===test?' ●':'')+'</td><td>'+(mv!=null?_avMediaTxt(mv):'—')+'</td><td>'+ctrl+'</td></tr>'; });
    h+='</tbody></table></div>';
    if(_met.metodo==='previa') h+='<div class="e-hint" style="margin:2px 0 6px">Leitura prévia: base de comparação, sem eficácia.</div>';
    else if(_gan) h+='<div class="e-hint" style="margin:2px 0 6px">Medida, não dano: não há eficácia nem % de controle. A coluna diz quanto cada tratamento ficou acima (+) ou abaixo (−) da testemunha: (tratado − testemunha) ÷ testemunha × 100.</div>';
    else if(_met.metodo==='ht') h+='<div class="e-hint" style="margin:2px 0 6px">Eficácia de Henderson &amp; Tilton (1955): (1 − Ta·Cb ÷ Tb·Ca) × 100, com a contagem prévia de '+esc(isoToBR(_met.previa.data)||_met.previa.data||'')+' — desconta a população de partida de cada parcela e a variação da testemunha.</div>';
  });
  return h;
}
/* Agrupa avaliações na mesma data pela média antes de integrar a AACPD por trapézio. */
function _audpcPorDia(pts, v, tr){
  if(!pts||pts.length<2) return null;
  var porDia={}, ordem=[];
  for(var i=0;i<pts.length;i++){
    var dk=String(pts[i].date||'').slice(0,10);
    var mm=pts[i].m, y=mm&&mm[tr]&&mm[tr][v];
    if(y==null) return null;
    if(!porDia[dk]){ porDia[dk]={sum:0,n:0}; ordem.push(dk); }
    porDia[dk].sum+=Number(y); porDia[dk].n++;
  }
  ordem.sort();
  if(ordem.length<2) return null;
  var t0=new Date(ordem[0]), ss=0, prev=null, pt=null;
  for(var j=0;j<ordem.length;j++){
    var dk2=ordem[j], d=Math.max(0,Math.round((new Date(dk2)-t0)/864e5)), val=porDia[dk2].sum/porDia[dk2].n;
    if(prev!=null) ss+=(prev+val)/2*(d-pt);
    prev=val; pt=d;
  }
  return ss;
}
function studyAudpcHtml(study){
  /* A prévia é antes da 1ª aplicação: não entra na curva. A folha de gráficos
     (prancha) já a deixava de fora; a tabela dizia "5 datas" e a folha "4". */
  var avs=study.avaliacoes.slice().filter(function(a){return a.data && a.variaveis && a.variaveis.length && !(typeof _avEhPrevia==='function' && _avEhPrevia(study,a));}).sort(function(a,b){return (a.data||'').localeCompare(b.data||'');});
  var _audPrev=(study.avaliacoes||[]).some(function(a){return a&&a.data&&typeof _avEhPrevia==='function'&&_avEhPrevia(study,a);});
  if(avs.length<2) return '';
  /* Só datas com valor lançado: com duas avaliações ainda vazias, a tabela dizia
     "3 datas, 7 dias" e saía inteira em "—". */
  /* Data com a grade incompleta fica fora da curva, como na folha de gráficos;
     o título diz quantas ficaram de fora. */
  var byVar={}, foraVar={}; avs.forEach(function(av){ var m=_avMeans(study,av); (av.variaveis||[]).forEach(function(v){ if(!Object.keys(m).some(function(k){ return m[k]&&m[k][v]!=null; })) return;
    if(_avNotasFaltando(study,av,v)>0){ foraVar[v]=(foraVar[v]||0)+1; return; }
    (byVar[v]=byVar[v]||[]).push({date:av.data,m:m}); }); });
  var test=studyTestemunha(study), ts=(study.tratamentos||[]), h='';
  Object.keys(byVar).forEach(function(v){
    var pts=byVar[v]; if(pts.length<2) return;
    var unDatas=[]; pts.forEach(function(p){ var dk=String(p.date||'').slice(0,10); if(unDatas.indexOf(dk)<0) unDatas.push(dk); });
    unDatas.sort();
    if(unDatas.length<2) return;
    var _ac=_avCfgDoEstudo(study,v),_ar=(_ac&&_ac.varcfg||{})[v]||{};
    /* Nota de escala é ordinal: sem área sob a curva. O índice de McKinney (%)
       é contínuo e tem AACPD — sumir com ela em toda escala era regressão. */
    if(_ar.calculoControle==='nenhum'||(_avTipo(_ac,v)==='escala'&&_ar.escalaModo==='nota'))return;
    /* Altura, produtividade e outra medida não têm AACPD nem "% ctrl". */
    var _avV=_ac||avs.filter(function(a){ return (a.variaveis||[]).indexOf(v)>=0; }).pop();
    if(_avV&&_avEhMedida(_avV,v)) return;
    test=_ar.referencia||studyTestemunha(study);
    /* Bioensaio não tem AACPD. A área sob a curva de knockdown não é resultado
       de nada — mortalidade a 24 h é a leitura daquela hora, não um acumulado.
       Numa variável de sentido 'maior' a seção inteira sai de cena, e quem
       responde é o ranking de eficácia de Abbott, logo acima. */
    if(_avSentido(_avCfgDoEstudo(study,v),v)==='maior') return;
    /* Diâmetro de colônia em placa também não tem AACPD: o crescimento micelial
       se resume por inibição e IVCM, no painel do bioensaio. */
    if(study.tipoEstudo==='Fungo in vitro' && window.BioensaioCore && BioensaioCore.papelDaVariavel('placa',v)==='diametro') return;
    var diasTot=Math.max(0,Math.round((new Date(unDatas[unDatas.length-1])-new Date(unDatas[0]))/864e5));
    function audpc(tr){ return _audpcPorDia(pts, v, tr); }
    var ta=audpc(test);
    /* Só chega aqui variável de dano/doença — em 'maior' a seção já saiu acima.
       A conta é a redução de Abbott sobre a AACPD, que é o que ela sempre foi. */
    var _fora=foraVar[v]||0;
    var _mesmoDia=pts.length>unDatas.length?' (média no mesmo dia)':'';
    h+='<div class="res-title">'+esc(v)+' · '+unDatas.length+' datas, '+diasTot+' dias'+_mesmoDia+(_audPrev?' (sem a prévia)':'')+'</div>'+
      (_fora?'<div class="e-hint" style="margin:0 0 6px">'+_fora+' '+_nP(_fora,'avaliação incompleta ficou','avaliações incompletas ficaram')+' fora da AACPD. Complete as notas para ela entrar.</div>':'')+'<div class="av-scroll"><table class="av-table"><thead><tr><th>Trat.</th><th>AACPD</th><th>% ctrl</th></tr></thead><tbody>';
    ts.forEach(function(t){ var a=audpc(t.id), ctrl;
      if(t.id===test) ctrl='<b>test.</b>';
      else if(t.papelControle==='sem_alvo')ctrl='—';
      else { var _c=_pctCtrl(ta,a,'menor'); ctrl=(_c!=null)?(_r1t(_c)+'%'):'—'; }
      /* Mesmo produto em dois tratamentos: só a dose os separa (rodada de 21/12). */
      var _dz=''; try{ if(t.produto&&ts.filter(function(x){ return x&&x.produto===t.produto; }).length>1) _dz=_tratDoseCurta(study,t.id)||''; }catch(e){ _dz=''; }
      h+='<tr><td class="av-tname">'+esc(t.id)+(_dz?' <span style="font-weight:400;color:var(--gp-text-3,#8a948e)">'+esc(_dz)+'</span>':'')+(t.id===test?' ●':'')+'</td><td>'+(a!=null?Math.round(a):'—')+'</td><td>'+ctrl+'</td></tr>'; });
    h+='</tbody></table></div>';
  });
  if(!h) return '';
  return '<div class="sd-section"><div class="sd-section-title">AACPD / progresso no tempo <span style="font-weight:400;color:var(--gp-text-3,#8a948e)">(● testemunha)</span></div>'+h+'</div>';
}
function _chartPal(i){ var p=['#1f8a52','#2f85c9','#d69431','#9b59b6','#e0566b','#16a085','#c0392b','#5b7fa6','#f39c12','#27ae60','#8e44ad','#d35400']; return p[i%p.length]; }
/* Ranking do melhor para o pior, barra horizontal de 0 a 100% — o formato do
   plot_rank do pipeline de bioensaio. A ordem de cadastro dos tratamentos não
   responde a primeira pergunta que se faz a um ensaio ("qual funcionou melhor?");
   a ordenada responde. Uma cor por tratamento, para casar com a legenda. */
function _barsSvg(bars, livre){
  if(livre) return _barsSvgLivre(bars);
  var W=360,rowH=26,pad=8,n=bars.length,eixoH=16,Hh=n*rowH+pad*2+eixoH;
  /* A coluna do rótulo era fixa em 76 px, mas o texto é ancorado à DIREITA
     dela: nome de produto comprido crescia para a ESQUERDA, passava do x=0 e
     era cortado pelo viewBox — sumia a primeira letra e o leitor via "5 ·
     Picoxistro…" sem saber que era o T5. Agora a coluna nasce do rótulo mais
     comprido que existe, com teto para a barra não sumir. */
  var _lim=26;
  var _rot=function(b){
    var r=(b.nome&&b.nome!==b.label)?(b.label+' · '+b.nome):b.label;
    return r.length>_lim ? r.slice(0,_lim-1)+'…' : r;
  };
  var _maxCh=bars.reduce(function(m,b){ return Math.max(m,_rot(b).length); },0);
  var lblW=Math.min(190, Math.max(76, Math.round(_maxCh*6.3)+6));
  var barX=lblW+4,barW=W-barX-46;
  if(barW<90){ barW=90; W=barX+barW+46; }
  var h='<svg class="ag-chart" width="100%" viewBox="0 0 '+W+' '+Hh+'" preserveAspectRatio="xMinYMin meet" style="background:var(--gp-s1,#fff);border:1px solid var(--gp-line,#e2e8e3);border-radius:8px;max-width:420px;margin-top:2px">';
  /* grade de 0 a 100%: sem ela a barra mais longa vira "100%" aos olhos, seja
     ela 42% ou 97% — comparar entre figuras exige a escala fixa */
  [0,20,40,60,80,100].forEach(function(t){
    var gx=barX+barW*t/100;
    h+='<line x1="'+gx.toFixed(1)+'" y1="'+pad+'" x2="'+gx.toFixed(1)+'" y2="'+(pad+n*rowH)+'" stroke="'+(t===0?'#c9d4cc':'#eef2ee')+'" stroke-width="1"/>';
    h+='<text x="'+gx.toFixed(1)+'" y="'+(pad+n*rowH+12)+'" font-size="9" text-anchor="middle" fill="#8a948e">'+t+'%</text>';
  });
  bars.forEach(function(b,i){ var y=pad+i*rowH, v=(b.val==null?0:Math.max(0,Math.min(100,b.val))), w=barW*v/100;
    var rot=_rot(b);
    h+='<text x="'+lblW+'" y="'+(y+rowH/2+4)+'" text-anchor="end" font-size="10.5" font-weight="700" fill="#26312b">'+esc(rot)+'</text>';
    h+='<rect x="'+barX+'" y="'+(y+4)+'" width="'+Math.max(0.5,w).toFixed(1)+'" height="'+(rowH-11)+'" rx="3" fill="'+(b.cor||'#1f8a52')+'"/>';
    h+='<text x="'+(barX+barW+4)+'" y="'+(y+rowH/2+4)+'" font-size="11" fill="#26312b">'+(b.val==null?'—':_r1t(b.val)+'%')+'</text>'; });
  return h+'</svg>';
}
/* Barras com sinal (diferença sobre a testemunha em medida): a escala sai dos
   valores, com o zero marcado; a barra vai para a direita (+) ou esquerda (−). */
function _barsSvgLivre(bars){
  var W=360,rowH=26,pad=8,n=bars.length,eixoH=16,Hh=n*rowH+pad*2+eixoH;
  var rot=function(b){ var r=(b.nome&&b.nome!==b.label)?(b.label+' · '+b.nome):b.label; return r.length>26?r.slice(0,25)+'…':r; };
  var lblW=Math.min(190,Math.max(76,Math.round(bars.reduce(function(m,b){return Math.max(m,rot(b).length);},0)*6.3)+6));
  var barX=lblW+4, barW=Math.max(90,W-barX-52); W=barX+barW+52;
  var vals=bars.map(function(b){return b.val;}).filter(function(v){return v!=null&&isFinite(v);});
  var lo=Math.min(0,Math.min.apply(null,vals.concat([0]))), hi=Math.max(0,Math.max.apply(null,vals.concat([0])));
  var passo=[1,2,5,10,20,25,50,100,200,500].find(function(p){ return (hi-lo)/p<=5; })||1000;
  lo=Math.floor(lo/passo)*passo; hi=Math.ceil(hi/passo)*passo; if(hi===lo) hi=lo+passo;
  var X=function(v){ return barX+barW*(v-lo)/(hi-lo); }, f=function(v){ return (v>0?'+':'')+_r1t(v); };
  var h='<svg class="ag-chart" width="100%" viewBox="0 0 '+W+' '+Hh+'" preserveAspectRatio="xMinYMin meet" style="background:var(--gp-s1,#fff);border:1px solid var(--gp-line,#e2e8e3);border-radius:8px;max-width:420px;margin-top:2px">';
  for(var t=lo;t<=hi+1e-9;t+=passo){ var gx=X(t);
    h+='<line x1="'+gx.toFixed(1)+'" y1="'+pad+'" x2="'+gx.toFixed(1)+'" y2="'+(pad+n*rowH)+'" stroke="'+(Math.abs(t)<1e-9?'#9aa8a0':'#eef2ee')+'" stroke-width="1"/>'+
       '<text x="'+gx.toFixed(1)+'" y="'+(pad+n*rowH+12)+'" font-size="9" text-anchor="middle" fill="#8a948e">'+f(t)+'%</text>'; }
  bars.forEach(function(b,i){ var y=pad+i*rowH, ok=(b.val!=null&&isFinite(b.val)), x0=X(0), x1=ok?X(b.val):x0;
    h+='<text x="'+lblW+'" y="'+(y+rowH/2+4)+'" text-anchor="end" font-size="10.5" font-weight="700" fill="#26312b">'+esc(rot(b))+'</text>'+
       '<rect x="'+Math.min(x0,x1).toFixed(1)+'" y="'+(y+4)+'" width="'+Math.max(0.5,Math.abs(x1-x0)).toFixed(1)+'" height="'+(rowH-11)+'" rx="3" fill="'+(b.cor||'#1f8a52')+'"/>'+
       '<text x="'+(barX+barW+4)+'" y="'+(y+rowH/2+4)+'" font-size="11" fill="#26312b">'+(ok?f(b.val)+'%':'—')+'</text>'; });
  return h+'</svg>';
}
function _progressSvg(study,v,avs,test,ts){
  /* O eixo conta dias desde a 1ª aplicação (DAA), como a AACPD e a folha.
     Antes contava da 1ª leitura da variável: desfolha lida a partir de 7 DAA
     aparecia como "0d", e duas curvas do mesmo estudo tinham zeros diferentes. */
  var W=520,Hh=200,pad=34, _b=(typeof _pranchaBase==='function')?_pranchaBase(study).data:null, t0=_b?new Date(_b.getFullYear(),_b.getMonth(),_b.getDate()):new Date(avs[0].data+'T00:00:00');
  var days=avs.map(function(a){return Math.round((new Date(a.data+'T00:00:00')-t0)/864e5);}), minD=Math.min(0,days[0]), maxD=Math.max(minD+1,days[days.length-1]);
  var means=avs.map(function(a){return _avMeans(study,a);}), allv=[];
  ts.forEach(function(t){ means.forEach(function(m){ var y=m[t.id]&&m[t.id][v]; if(y!=null)allv.push(y); }); });
  var mx=allv.length?Math.max.apply(null,allv):1; if(mx<=0)mx=1;
  /* % e índice de escala param em 100 no eixo — nunca 105. */
  var _tp=_avTipo(avs[avs.length-1],v); if((_tp==='pct'&&!_avEhMedida(avs[avs.length-1],v))||_tp==='escala'){ mx=Math.min(100,Math.max(5,Math.ceil(mx/5)*5)); }
  function X(d){ return pad+(W-2*pad)*((d-minD)/(maxD-minD)); } function Y(y){ return Hh-pad-(Hh-2*pad)*(Math.min(y,mx)/mx); }
  var h='<svg class="ag-chart" width="100%" viewBox="0 0 '+W+' '+Hh+'" style="background:var(--gp-s1,#fff);border:1px solid var(--gp-line,#e2e8e3);border-radius:8px;margin-top:2px">';
  h+='<line x1="'+pad+'" y1="'+(Hh-pad)+'" x2="'+(W-pad)+'" y2="'+(Hh-pad)+'" stroke="#cdd6cf"/><line x1="'+pad+'" y1="'+pad+'" x2="'+pad+'" y2="'+(Hh-pad)+'" stroke="#cdd6cf"/>';
  h+='<text x="4" y="'+(pad+4)+'" font-size="9" fill="#8a948e">'+Math.round(mx)+'</text><text x="8" y="'+(Hh-pad)+'" font-size="9" fill="#8a948e">0</text>';
  /* As pontas do eixo têm o rótulo da lista (avRotuloMomento): a mesma leitura
     era "14 DAA" no gráfico e "7 DAA (APL 2)" na lista (rodada de confirmação,
     23/12). A posição continua em dias desde a 1ª aplicação, como a AACPD. */
  var _rotEixo=function(a,dd){ try{ if(typeof avRotuloMomento==='function'){ var r=avRotuloMomento(study,a); if(r) return r; } }catch(e){} return dd+' DAA'; };
  var _rIni=_rotEixo(avs[0],days[0]), _rFim=(maxD===days[days.length-1])?_rotEixo(avs[avs.length-1],maxD):(maxD+' DAA');
  /* "7 DAA → 7 DAA (APL 2)" lia como a mesma data: com a outra ponta numa
     aplicação seguinte, a primeira diz de qual é (rodada 5.9.9, N2). */
  if(/\(APL \d+\)$/.test(_rFim)&&/\d (DAA|DAT|HAT)$/.test(_rIni)) _rIni+=' (APL 1)';
  h+='<text x="'+pad+'" y="'+(Hh-6)+'" font-size="9" fill="#8a948e">'+esc(_rIni)+'</text><text x="'+(W-pad)+'" y="'+(Hh-6)+'" font-size="9" fill="#8a948e" text-anchor="end">'+esc(_rFim)+'</text>';
  var leg='';
  ts.forEach(function(t,ti){ var col=(t.id===test)?'#222':_chartPal(ti), pp=[]; avs.forEach(function(a,i){ var y=means[i][t.id]&&means[i][t.id][v]; if(y!=null)pp.push([X(days[i]),Y(y)]); });
    if(!pp.length)return; var d=pp.map(function(p,k){return (k?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1);}).join(' ');
    h+='<path d="'+d+'" fill="none" stroke="'+col+'" stroke-width="'+(t.id===test?2.6:1.8)+'"'+(t.id===test?' stroke-dasharray="5 3"':'')+'/>';
    pp.forEach(function(p){ h+='<circle cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="2.4" fill="'+col+'"/>'; });
    leg+='<span style="display:inline-flex;align-items:center;gap:4px;margin:0 8px 2px 0;font-size:10px;color:var(--gp-text,#26312b)"><span'+(t.id===test?' class="ag-chart-test"':'')+' style="width:12px;height:3px;background:'+col+';display:inline-block;border-radius:2px"></span>'+esc(t.id)+(t.id===test?' (test.)':'')+'</span>'; });
  return h+'</svg><div style="margin:4px 0 2px;line-height:1.8">'+leg+'</div>';
}
/* Como chamar o momento da avaliação num título: "24 HAT" quando ela declara o
   momento, a data quando não declara. Em bancada a data sozinha não identifica
   nada — 24 e 48 HAT podem cair no mesmo dia. */
function _momentoRotulo(av, study){
  /* Com o estudo, o rótulo diz de qual aplicação: "7 DAT (APL 2)" (22/12). */
  try{ if(av && av.momento){ var m=avMomento(av,null);
    if(m && m.explicito && study){ var d=pD(isoToBR(av.data))||pD(av.data), ap=_aplicacoesOrdem(study);
      if(d && ap.length) m=_momentoNaSerie(study, m, d, ap[0]); }
    if(m && m.explicito) return m.rotulo; } }catch(e){}
  return (typeof isoToBR==='function' && isoToBR(av&&av.data)) || (av&&av.data) || '';
}
function studyChartsHtml(study,qid){
  /* Bancada (Potter): leitura com a testemunha acima do limite não ranqueia —
     a tabela do bioensaio já risca essa eficácia. */
  var _invAv={}, _placaVar=null;
  if(qid){ try{ if(isQuadraLab(qid)){ var _ds=bioensaioDados(study,qid);
    if(_ds&&_ds.metodo==='potter'&&!_ds.vazio) BioensaioCore.resumo(_ds).leituras.forEach(function(L){ if(L.validade&&L.validade.estado==='invalido') _invAv[L.avId+'|'+_ds.variavel]=1; });
    /* Placa: o painel do ensaio já ranqueia pela inibição (crescimento sem o
       disco). Um segundo ranking do diâmetro dava outro número para a mesma coisa. */
    if(_ds&&_ds.metodo==='placa') _placaVar=_ds.variavel; } }catch(e){} }
  var avsR=study.avaliacoes.slice().filter(function(a){return a.data&&a.variaveis&&a.variaveis.length;}).sort(function(a,b){return (a.data||'').localeCompare(b.data||'');});
  if(!avsR.length) return '';
  var vars={}; avsR.forEach(function(a){ (a.variaveis||[]).forEach(function(v){ vars[v]=1; }); });
  var test=studyTestemunha(study), ts=study.tratamentos||[], H='';
  Object.keys(vars).forEach(function(v){
    /* Só conta avaliação com valor lançado para a variável. Com a grade já
       montada nas avaliações futuras, o ranking saía "em 10 DAT" — uma leitura
       ainda vazia — com todas as barras em "—", e a curva no tempo esticava o
       eixo até ela. */
    var _temV=function(a){ var mm=_avMeans(study,a); return Object.keys(mm).some(function(k){ return mm[k]&&mm[k][v]!=null; }); };
    /* O ranking usa a última leitura COMPLETA. A incompleta mais nova fica de
       fora e o título diz qual foi pulada; sem nenhuma completa, ranqueia a
       incompleta e avisa. */
    var lastAv=null,i,_pulada=null,_soIncompleta=false;
    for(i=avsR.length-1;i>=0;i--){ if((avsR[i].variaveis||[]).indexOf(v)>=0 && _temV(avsR[i])){
      if(_avNotasFaltando(study,avsR[i],v)>0){ if(!_pulada) _pulada=avsR[i]; continue; }
      lastAv=avsR[i]; break; } }
    if(!lastAv && _pulada){ lastAv=_pulada; _soIncompleta=true; _pulada=null; }
    /* Com parcela perdida o ranking usa a média das parcelas lidas e o quadro
       da análise a média ajustada: diz isso, para os dois números não
       parecerem conflitantes (rodada de confirmação 6.4.8, N3). */
    var _notaPerd='';
    try{ var _Cp=(typeof window!=='undefined'&&window.AvaliacaoCore)||null;
      if(_Cp && _Cp.perdida && (study.parcelasPerdidas||[]).some(function(p){ return p && _Cp.perdida(study,p.key,lastAv); }))
        _notaPerd='<div class="e-hint" style="margin:0 0 6px">Ranking pela média das parcelas lidas. Com parcela perdida, o quadro da análise usa a média ajustada, e a % pode diferir na casa decimal.</div>';
    }catch(_e){}
    var _notaInc=_soIncompleta?'<div class="e-hint" style="margin:0 0 6px">Leitura incompleta: '+(_avNotasFaltando(study,lastAv,v)===1?'falta ':'faltam ')+_avNotasFaltando(study,lastAv,v)+' '+_nP(_avNotasFaltando(study,lastAv,v),'nota','notas')+'. O ranking pode mudar quando ela for completada.</div>'
      :(_pulada?'<div class="e-hint" style="margin:0 0 6px">A leitura de '+esc(_momentoRotulo(_pulada,study))+' está incompleta ('+(_avNotasFaltando(study,_pulada,v)===1?'falta ':'faltam ')+_avNotasFaltando(study,_pulada,v)+' '+_nP(_avNotasFaltando(study,_pulada,v),'nota','notas')+') e ficou fora do ranking.</div>':'');
    if(lastAv){ var _cfgR=(lastAv.varcfg&&lastAv.varcfg[v])||{}; test=_cfgR.referencia||studyTestemunha(study);var _mai=(_avSentido(lastAv,v)==='maior'), _metR=_avMetodoEficacia(study,lastAv,v);
      var m=_avMeans(study,lastAv), tm=m[test]&&m[test][v], bars=[];
      ts.forEach(function(t,ti){ if(t.id===test||t.papelControle==='sem_alvo')return; var mv=m[t.id]&&m[t.id][v];
        /* Mesmo produto em vários tratamentos (curva de doses): a dose é a única
           diferença, e é ela que vai no rótulo. */
        var _mesmoProd=ts.filter(function(x){ return x&&x.produto&&x.produto===t.produto; }).length>1, _dc=_mesmoProd?_tratDoseCurta(study,t.id):'';
        /* Drone e costal no mesmo estudo: "T2 · 0,5 L/ha" e "T3 · 0,5 L/ha"
           não diziam qual é qual. O método entra no rótulo. */
        var _mt=''; try{ if(studyMetodosVariam(study,qid)) _mt=APLIC_METODOS_CURTO[tratMetodo(study,qid,t)]||''; }catch(e){}
        bars.push({label:t.id, nome:[(_dc||(typeof tratNomeExportado==='function'?tratNomeExportado(study,t):t.produto)||''),_mt].filter(Boolean).join(' · '), cor:_chartPal(ti), val:_avEficacia(study,lastAv,v,t.id,tm,mv,_metR)}); });
      /* Do melhor para o pior. É a leitura que o bioensaio pede primeiro, e a
         ordem de cadastro não a responde. Sem valor vai para o fim. */
      /* "Diferença sobre a testemunha" com menor = melhor explícito: o melhor é o mais negativo. */
      var _asc=(_metR.metodo==='ganho' && _cfgR.sentido==='menor');
      bars.sort(function(a,b){ if(a.val==null) return 1; if(b.val==null) return -1; return _asc?(a.val-b.val):(b.val-a.val); });
      if(_placaVar && v===_placaVar){}
      else if(bars.length && _invAv[lastAv.id+'|'+v]) H+='<div class="res-title">'+esc(v)+' — ranking em '+esc(_momentoRotulo(lastAv,study))+'</div><div class="e-hint" style="margin:0 0 6px">Sem ranking: a testemunha passou do limite e a leitura precisa ser repetida.</div>';
      else if(bars.length && _metR.metodo!=='previa' && _metR.metodo!=='nenhum') H+='<div class="res-title">'+esc(v)+' · '+(_metR.metodo==='ganho'?'diferença sobre a testemunha (%)':_metR.metodo==='ht'?'eficácia de Henderson & Tilton':(_mai?(_avTipo(lastAv,v)==='numero'?'ganho sobre a testemunha':'eficácia de Abbott'):'% de controle'))+
        ' — ranking em '+esc(_momentoRotulo(lastAv,study))+(_soIncompleta?' (incompleta)':'')+'</div>'+_notaInc+_notaPerd+_barsSvg(bars,_metR.metodo==='ganho');
    }
    var pts=avsR.filter(function(a){return (a.variaveis||[]).indexOf(v)>=0 && _temV(a);});
    /* Data incompleta fica fora da curva, como do ranking e da AACPD: a média
       de uma parcela só entrava na linha como se fosse a do tratamento. Sem
       duas datas completas, a curva sai com as que há e avisa. */
    var _ptsC=pts.filter(function(a){return !(_avNotasFaltando(study,a,v)>0);}), _ptsF=pts.length-_ptsC.length, _notaCurva='';
    if(_ptsF && _ptsC.length>=2){ pts=_ptsC; _notaCurva='<div class="e-hint" style="margin:0 0 6px">'+_ptsF+' '+_nP(_ptsF,'data incompleta ficou','datas incompletas ficaram')+' fora da curva.</div>'; }
    else if(_ptsF) _notaCurva='<div class="e-hint" style="margin:0 0 6px">Há data incompleta na curva; a linha pode mudar.</div>';
    /* "severidade × tempo" era cravado: numa mortalidade o título dizia a coisa
       errada em cima do gráfico certo. O eixo é a própria variável. */
    /* dizia "Severidade · progresso (severidade × tempo)" — o nome da variável
       duas vezes na mesma linha. O eixo já é ela; o título precisa dizer que
       isto é a variável AO LONGO DO TEMPO. */
    /* Placa: o painel do crescimento micelial já traz a curva × dias, com a
       borda da placa e os DAT certos. A segunda curva repetia os dados. */
    if(pts.length>=2 && !(_placaVar && v===_placaVar)) H+='<div class="res-title">'+esc(v)+' · ao longo do tempo</div>'+_notaCurva+_progressSvg(study,v,pts,test,ts);
  });
  if(!H) return '';
  return '<div class="sd-section"><div class="sd-section-title">Gráficos</div>'+H+'</div>';
}
