/* AGRACTA — EXPORTAR O ESTUDO PARA PLANILHA
 *
 * Tirado do app.js na versão 496, sem mudar o corpo de nenhuma função.
 * Aqui mora o que tira o estudo do aplicativo em forma de planilha: o modelo
 * Agracta colável em A1 (modelo.xls), o segundo modelo de protocolo
 * (Sinergista), a pasta .xlsx com as abas de Estatística e Forense, a
 * planilha para colar no ARM (GDM Solutions) e a janela que oferece os
 * formatos.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho.
 */

/* A coluna do modelo diz "Dose (g/ha) (ml/ha)": sem a unidade na célula, 0,5 L/ha
   era lido como 0,5 g/ha. O adjuvante em "%" já traz a dele. */
function _dosePlanilha(s,raw){ return doseTextoDe(s,raw).replace(/%\s+(?:[mk]?g|m?L)\/ha/g,'%'); }
/* O delineamento que a análise usa, escrito para a planilha. O texto livre do
   estudo só vale quando diz o mesmo que ele. */
function _delineamentoPlanilha(s){
  var txt=s.delineamento||(s.protocolo||{}).delineamento||'', d=s.desenho||'dbc';
  if(d==='dbc'||_protoDesenho(txt)===d) return txt||'DBC';
  return {dic:'DIC',dql:'DQL',subdividida:'Parcelas subdivididas (DBC)',faixas:'Faixas'}[d];
}
/* ===== EXPORT NO LAYOUT DA PLANILHA DO USUÁRIO (modelo.xls) — colável em A1 ===== */
function buildStudyModelo(qid, s, opts){
  opts=opts||{}; var soDados=!!opts.soDados, paraColar=soDados||!!opts.paraColar;
  /* soDados: só VALORES (sem rótulos) p/ colar com "pular vazios" no Excel.
     paraColar: sem as seções extras (Cálculo de aplicação, rodapé estatístico) que não
     existem no modelo.xls — evita despejar lixo na planilha do usuário. */
  s=(typeof normalizeStudy==='function')?normalizeStudy(s):s;
  var q=data[qid]||{};
  var loc=(typeof LOCAIS!=='undefined' && typeof QLOCAL!=='undefined' && LOCAIS[QLOCAL[qid]])||{};
  var lx=loc.extras||loc||{};
  var ctr=(typeof quadraCenter==='function')?quadraCenter(qid):null;
  var parc=_parseParcelaDim((s.protocolo||{}).tamanhoParcela)||_calcParcelaDefault();
  var reps=Math.max(1,parseInt(s.numRepeticoes)||1);
  var trats=s.tratamentos||[];
  var test=(typeof studyTestemunha==='function')?studyTestemunha(s):null;
  var BR=function(d){ return d?((typeof isoToBR==='function'?isoToBR(d):d)||d):''; };
  var cells={}, maxR=0, maxC=10;
  /* O modelo.xls REAL tem 2 linhas em branco físicas: linha 0 (topo) e linha 14 (entre PROTOCOLO
     e DESCRIÇÃO). O conteúdo é indexado de forma compactada; _mr() mapeia p/ a linha FÍSICA do
     modelo (≤12 → +1; ≥13 → +2) pra colar exatamente nas células certas. */
  function _mr(r){ return r + (r<=12?1:2); }
  function put(r,c,v){ if(v==null||v==='')return; r=_mr(r); cells[r+'_'+c]=String(v).replace(/[\t\n\r]/g,' '); if(r>maxR)maxR=r; if(c>maxC)maxC=c; }
  /* Número no padrão do Excel em português: vírgula decimal. Com ponto, "32.5"
     colado vira texto e "10.5" vira data (10/mai). Só número puro muda; texto,
     data e letra do grupo ficam como estão. */
  function nbr(v){ if(typeof v==='number') return isFinite(v)?String(v).replace('.',','):''; var t=(v==null)?'':String(v).trim(); return /^-?\d+\.\d+$/.test(t)?t.replace('.',','):v; }
  function lbl(r,c,v){ if(soDados)return; r=_mr(r); cells[r+'_'+c]=v; if(r>maxR)maxR=r; if(c>maxC)maxC=c; }
  /* CABEÇALHO (rótulos cols 0/2/4/6 ; valores 1/3/5/7) — linhas 0–10, igual ao modelo.xls */
  lbl(0,0,'STATUS DO ESTUDO'); put(0,1,(s.aplicacoes&&s.aplicacoes.length)?'INSTALADO':'AGUARDANDO APLICAÇÃO');
  lbl(1,0,'OBJETIVO DO ESTUDO:'); put(1,1,s.objetivo||s.descricao||'');
  lbl(2,0,'Proposta Comercial:'); lbl(2,2,'RET ou Dispensa:'); lbl(2,4,'Cultivar:'); put(2,5,studyVariedade(s,q)); lbl(2,6,'Equipamento:');
  lbl(3,0,'Número de Estudo:'); put(3,1,s.codigo||s.nome||''); lbl(3,2,'Diretor de Estudo:'); lbl(3,4,'Data de Plantio:'); put(3,5,BR(studyPlantio(s,q))); lbl(3,6,'Pressão de trabalho:');
  lbl(4,0,'Município:'); put(4,1,lx.municipio||''); lbl(4,2,'Técnico de Campo:'); put(4,3,(typeof _currentUserName==='function'?_currentUserName():'')); lbl(4,4,'Data de Emergência:'); lbl(4,6,'Volume de calda:');
  lbl(5,0,'UF:'); put(5,1,lx.uf||''); lbl(5,2,'Cultura:'); put(5,3,studyCultura(s,q)); lbl(5,4,'Espaçamento de plantio:'); put(5,5,q.espacamento||''); lbl(5,6,'Ponta de pulverização:');
  lbl(6,0,'Latitude (S):'); put(6,1,ctr?ctr[0].toFixed(6):''); lbl(6,2,'Alvo:'); put(6,3,s.alvo||q.alvo||''); lbl(6,4,'Tamanho da Parcela'); put(6,5,parc?(parc.comprimento+'x'+parc.largura+' m'):''); lbl(6,6,'Nº de Bicos:');
  lbl(7,0,'Longitude (O):'); put(7,1,ctr?ctr[1].toFixed(6):''); lbl(7,2,'Data de Início (1ª aplicação):'); put(7,3,BR(s.dataInicio)); lbl(7,4,'População:'); lbl(7,6,'Distância bico-cultura:');
  lbl(8,0,'Altitude:'); lbl(8,2,'Data de Término:'); lbl(8,4,'Quadra:'); put(8,5,(typeof quadraNome==='function'?quadraNome(qid):qid)); lbl(8,6,'Delineamento estatístico'); put(8,7,_delineamentoPlanilha(s));
  lbl(9,0,'Estação Experimental:'); put(9,1,loc.nome||''); lbl(9,2,'Número de Tratamentos:'); put(9,3,trats.length); lbl(9,4,'Adjuvante Utilizado:');
  lbl(10,0,'Endereço:'); put(10,1,lx.endereco||''); lbl(10,2,'Número de Repetições:'); put(10,3,reps); lbl(10,4,'Classe de Solo:'); put(10,5,soloClasseRelatorio(qid,s.protocolo));
  lbl(12,0,'PROTOCOLO');
  /* TRATAMENTOS — DESCRIÇÃO linha 13, cabeçalho 14, dados 15+ (igual ao modelo.xls) */
  lbl(13,0,'DESCRIÇÃO DOS TRATAMENTOS');
  ['Nº','Tratamentos','Ingrediente Ativo','Concentração (g/kg) (g/l)','Dose (g/ha) (ml/ha)','Concentração de g i.a./ha','Nº de Aplicações','Intervalo de Aplicação (Dias)','Volume de Calda','Adjuvante'].forEach(function(h,c){ lbl(14,c,h); });
  trats.forEach(function(t,i){ var r=15+i, _ex=(typeof tratExportado==='function')?tratExportado(s,t):{nome:t.produto||'',ia:t.ia||''}; var nm=(_ex.nome||'').trim(); if(test===t.id) nm=nm?(/test|untreat|controle|check/i.test(nm)?nm:(nm+' (testemunha)')):'Testemunha'; put(r,0,i+1); put(r,1,nm); put(r,2,_ex.cego?_ex.ia:(t.ia||'')); put(r,4,_dosePlanilha(s,t.dose)); put(r,6,s.numAplicacoes||''); put(r,7,s.intervaloDias||''); put(r,8,t.volume||''); });
  /* CLIMA (rótulos col 11 ; aplicações cols 12+) — linhas 0–12, igual ao modelo.xls */
  lbl(0,11,'Dados climáticos relativos à aplicação');
  [[1,'Aplicação'],[2,'Data da aplicação'],[3,'Horário inicial'],[4,'Horário final'],[5,'T °C inicial'],[6,'T °C final'],[7,'UR (%) inicial'],[8,'UR (%) final'],[9,'Vento (km/h) inicial'],[10,'Vento (km/h) final'],[11,'Nebulosidade (%)'],[12,'Estádio fenológico']].forEach(function(p){ lbl(p[0],11,p[1]); });
  (s.aplicacoes||[]).slice().sort(function(a,b){return (a.data||'').localeCompare(b.data||'');}).slice(0,8).forEach(function(a,i){ var c=12+i;
    var ini=_aplClimaIni(a), fim=(a.fim&&a.fim.clima)||{};
    var hIni=(a.inicio&&a.inicio.hora)||((a.carimbo&&a.carimbo.clima&&a.carimbo.clima.hora)||''), hFim=(a.fim&&a.fim.hora)||'';
    put(1,c,i+1); put(2,c,BR(a.data));
    put(3,c,hIni); put(4,c,hFim);
    put(5,c, ini.temp!=null?nbr(ini.temp):''); put(6,c, fim.temp!=null?nbr(fim.temp):'');
    put(7,c, ini.umidade!=null?nbr(ini.umidade):''); put(8,c, fim.umidade!=null?nbr(fim.umidade):'');
    put(9,c, ini.vento!=null?nbr(ini.vento):''); put(10,c, fim.vento!=null?nbr(fim.vento):'');
    put(12,c,a.bbch||''); });
  /* GRADE DE AVALIAÇÕES (blocos de 8 colunas a partir da col 11) — Trat | a b c d | média | E% */
  var avs=(s.avaliacoes||[]).slice().sort(function(a,b){return (a.data||'').localeCompare(b.data||'');}).filter(function(a){return a.variaveis&&a.variaveis.length;});
  var blk=0;
  /* Repetições além de 4: a grade escrevia só a–d e a E e a F sumiam CALADAS da
     cópia (a média ainda usava as 6). Até 4 repetições o desenho é o do modelo
     (blocos de 8 colunas); acima disso o bloco cresce para caber todas.
     Estudo grande, uso 5. */
  var _nRp=Math.max(4,reps), _wBlk=_nRp+4;
  avs.forEach(function(a){ (a.variaveis||[]).forEach(function(v){
    if(blk>=20) return; var c0=11+_wBlk*blk; blk++;
    var be=(typeof _bioestatResumo==='function')?_bioestatResumo(qid,s,a,v):null; /* motor BioEstat: fonte preferida das letras */
    var st=(typeof statDBC==='function')?statDBC(s,a,v):null; /* reserva: ANOVA-DBC + Tukey */
    lbl(13,c0,'AVALIAÇÃO — '+v+' · '+BR(a.data));
    var _metP=_avMetodoEficacia(s,a,v);
    lbl(14,c0,'Trat.'); for(var _ri=0;_ri<_nRp;_ri++) lbl(14,c0+1+_ri,String.fromCharCode(97+_ri)); lbl(14,c0+_nRp+1,'média'); lbl(14,c0+_nRp+2,_metP.metodo==='nenhum'?'sem controle':_metP.metodo==='ht'?'E% (H-T)':(_metP.metodo==='previa'?'prévia':(_metP.metodo==='ganho'?'± % test.':(_metP.metodo==='inibicao'?'Inib. %':'E%')))); lbl(14,c0+_nRp+3,'grupo');
    function med(tid){ var vs=[]; for(var rp=1;rp<=reps;rp++){ var raw=_avNota(a,{key:_avRowKey(tid,rp),tratId:tid,rep:rp},v,s); if(raw!=null&&raw!==''){ var n=parseFloat(String(raw).replace(',','.')); if(!isNaN(n))vs.push(n);} } return vs.length?vs.reduce(function(x,y){return x+y;},0)/vs.length:null; }
    var tMed=test?med(test):null;
    trats.forEach(function(t,ti){ var r=15+ti; put(r,c0,ti+1);
      for(var rp=1;rp<=_nRp;rp++){ var raw=(rp<=reps)?_avNota(a,{key:_avRowKey(t.id,rp),tratId:t.id,rep:rp},v,s):null; put(r,c0+rp, raw==null?'':nbr(raw)); }
      var m=med(t.id); put(r,c0+_nRp+1, m!=null?nbr(Math.round(m*100)/100):'');
      if(test && t.id!==test){ var _ec=_avEficacia(s,a,v,t.id,tMed,m,_metP); if(_ec!=null) put(r,c0+_nRp+2, nbr(Math.round(_ec*10)/10)); }
      var letra=_avEhPrevia(s,a)?'':((be&&be.letras&&be.letras[t.id]!=null)?be.letras[t.id]:((st&&st.letras)?(st.letras[t.id]||''):''));
      if(letra) put(r,c0+_nRp+3, letra);
    });
    if(!paraColar){ var rf=15+trats.length;
      if(be){ lbl(rf,c0,(be.metodo||'comparação')+(be.p!=null?('  '+(be.pTexto||_pTxt(_pNum(be.p)))+(be.p<0.05?'  *':'  ns')):'')+'  · motor BioEstat'); }
      else if(st && st.semResiduo){ lbl(rf,c0,'Sem variação residual — teste F não calculável. '+st.semResiduo); }
      else if(st){ lbl(rf,c0,'F='+_r1t(st.F)+'  '+_pTxt(_pNum(st.p))+'  CV='+_r1t(st.cv)+'%'+(st.sig?'  *':'  ns')+'  · '+(st.rotuloAnova||'ANOVA-DBC')+' rápida'); }
    }
  }); });
  /* CÁLCULO DE APLICAÇÃO (motor BioCalculo) — calda/produto por tratamento. Só no download/cópia
     completa; OMITIDO em paraColar (não faz parte do modelo.xls do usuário). */
  /* `parc` já foi resolvida no cabeçalho: protocolo do estudo, senão o padrão
     salvo da calculadora (3×5) — nunca a quadra inteira. */
  if(!paraColar && window.BioCalculoCampo && parc){
    var crow=maxR+2;
    /* preparo de calda do cadastro do estudo — o export tem que bater com a calculadora */
    var _dead=Math.max(0,_numBR(s.volumeMorto,0)), _bot=Math.max(1,Math.round(_numBR(s.numFrascos,1))||1), _cap=Math.max(0,_numBR(s.capacidadeFrasco,0));
    var _cbr=function(n){ return String(n).replace('.',','); };
    lbl(crow,0,'CÁLCULO DE APLICAÇÃO  (parcela '+Math.round(parc.comprimento)+'×'+Math.round(parc.largura)+' m · '+reps+' '+_nP(reps,'parcela','parcelas')+'/trat'+(_dead>0?(' · vol. morto '+_cbr(_dead)+' mL'):'')+(_bot>1?(' · '+_bot+' frascos/preparo'):'')+(_cap>0?(' · frasco '+_cbr(_cap)+' L'):'')+')');
    var ch=crow+1;
    ['N°','Tratamento','Dose','V.Calda (L/ha)','Concentração','Calda/parcela','Calda total','Produto/parcela','Produto total','Avisos'].forEach(function(h,c){ lbl(ch,c,h); });
    var _cf=function(x,p){ return BioCalculoCampo.formatBR(x,p==null?2:p); };
    trats.forEach(function(t,i){
      var rr=ch+1+i;
      var _nmC=(typeof tratNomeExportado==='function'?tratNomeExportado(s,t):(t.produto||'')); put(rr,0,i+1); put(rr,1,(_nmC||t.id)+(test===t.id&&!/test|untreat|controle|check/i.test(_nmC||'')?' (test.)':'')); put(rr,2,(typeof doseTextoDe==='function')?doseTextoDe(s,t.dose):(t.dose||'')); put(rr,3,t.volume||'');
      var dval=(typeof _calcNum==='function')?_calcNum(t.dose):parseFloat(String(t.dose||'').replace(',','.'));
      var vol=(typeof _calcNum==='function')?_calcNum(t.volume):parseFloat(String(t.volume||'').replace(',','.'));
      /* unidade declarada no estudo quando a dose veio só com o número. 'ppm' não
         é dose por área e o motor de campo não sabe o que fazer com ela — esta
         planilha é a de campo, então cai no padrão. */
      var dunit=(typeof doseUnidadeDe==='function')?doseUnidadeDe(s,t.dose):'';
      if(dunit==='ppm') dunit=(typeof _calcDoseUnit==='function')?_calcDoseUnit(t.dose):'';
      /* Sem unidade declarada não se preenche coluna de conta nenhuma. Esta
         planilha vai impressa para a equipe de campo: um número plausível na
         coluna "Produto/parcela" é seguido sem conferência. O aviso ocupa o
         lugar da conta para que a falta seja vista, não deduzida do branco. */
      if(dval>0 && !dunit){
        put(rr,9,'⚠ Unidade da dose não declarada no estudo — sem unidade não há conta. '+
                 'Declare no cadastro do estudo (L/ha, mL/ha, g/ha, kg/ha ou mg/ha).');
      }else if(dval>0 && vol>0){
        /* Mistura também aqui: esta planilha é a que vai para a equipe de campo,
           e usava o motor de produto único — "1,5 L + 0,2%" saía como 1,5 L/ha e
           o adjuvante não aparecia em coluna nenhuma. Agora cada componente sai
           somado na sua base, e o veículo fecha o volume. */
        try{
          var _mix=BioCalculoCampo.parseComponents(t.produto,t.dose,dunit,{umProduto:!!(t.itemId||(t.loteRef&&t.loteRef.itemId))});
          var res=BioCalculoCampo.calculateMixture({components:_mix.components,carrier:(t.veiculo||'Água'),sprayVolume:vol,plotLength:parc.comprimento,plotWidth:parc.largura,numPlots:reps,numBottles:_bot,deadVolumeMl:_dead,bottleCapacity:_cap});
          put(rr,4,res.components.map(function(c){return _cf(c.concentration)+' '+c.concentrationUnit;}).join(' + '));
          put(rr,5,_cf(res.sprayPerPlotMl/1000)+' L');
          put(rr,6,_cf(res.sprayTotalMl/1000)+' L');
          put(rr,7,res.components.map(function(c){return _cf(c.perPlot)+' '+c.unit;}).join(' + '));
          put(rr,8,res.components.map(function(c){return _cf(c.total)+' '+c.unit;}).join(' + ')+
                   ' | '+res.carrier.nome+' '+_cf(res.carrier.total)+' mL');
          /* problema de leitura da dose não pode sumir numa planilha impressa */
          var _av=[].concat(_mix.problems||[], res.warnings||[]);
          if(_av.length) put(rr,9,'⚠ '+_av.join(' '));
        }catch(e){
          /* Antes era catch vazio: a conta falhava e as células ficavam em
             branco, e branco numa planilha lê-se como "não se aplica". */
          put(rr,4,'⚠ '+(e&&e.message?e.message:'falha no cálculo'));
        }
      }
    });
  }
  /* serializa em grade TSV (colar em A1) */
  var out=[]; for(var r=0;r<=maxR;r++){ var row=[]; for(var c=0;c<=maxC;c++){ row.push(cells[r+'_'+c]||''); } out.push(row.join('\t')); }
  while(out.length && !out[out.length-1].replace(/\t/g,'').length) out.pop(); /* tira linhas em branco do fim */
  return out.join('\n');
}
function copyStudyModelo(qid,sid){
  /* MODELO LIMPO: rótulos + dados, SEM as seções extras. Colar em A1 de uma cópia em branco
     do modelo (Excel ou Sheets). */
  try{ var q=data[qid]||{}; var s=(q.estudos||[]).find(function(x){return x.id===sid;}); if(!s){ _stxToast('Estudo não encontrado'); return; }
    var tsv=buildStudyModelo(qid,s,{paraColar:true});
    _stxCopy(tsv).then(function(ok){ _stxToast(ok?'✓ Modelo limpo copiado — cole em A1 de uma cópia EM BRANCO do modelo':'Selecione e copie'); });
  }catch(e){ _stxToast('Erro: '+e.message); }
}
function copyStudyDados(qid,sid){
  /* SÓ OS DADOS (valores nas células certas, sem rótulos). No Excel, use Colar Especial →
     "Pular células em branco" sobre o seu modelo já preenchido: preenche só os dados, sem apagar
     rótulos nem suas anotações. */
  try{ var q=data[qid]||{}; var s=(q.estudos||[]).find(function(x){return x.id===sid;}); if(!s){ _stxToast('Estudo não encontrado'); return; }
    var tsv=buildStudyModelo(qid,s,{soDados:true});
    _stxCopy(tsv).then(function(ok){ _stxToast(ok?'✓ Só os dados copiados — no Excel: Colar Especial → Ignorar em branco, em A1 do seu modelo':'Selecione e copie'); });
  }catch(e){ _stxToast('Erro: '+e.message); }
}

/* ===== SEGUNDO MODELO DE PROTOCOLO — SINERGISTA ==========================
   O modelo Agracta acima continua sendo a saída completa (clima, avaliações,
   Estatística e Forense). Este é OUTRO documento: o protocolo enxuto, em
   inglês, recebido do usuário. Os dois leem o mesmo estudo, mas não dividem
   posições de célula nem limites — mudar um não pode deslocar o outro. */
function _sinergistaStaticCells(){
  var c={
    B2:'PROTOCOL',B5:'CROP',H5:'PRODUCT',J5:'RET',B6:'TARGET',J6:'VAL',
    B7:'TRIAL PERFORMED BY',H7:'CLASS',J7:'RET PHASE',B8:'OBJECTIVE',
    B9:1,B10:2,B11:3,B12:'DESCRIPTION OF TREATMENTS',B23:'METHODOLOGY',
    B24:'STATISTICAL DESIGN:',G24:'PLOT SIZE:',J24:'REPLICATIONS',
    B25:'TIME OF FIRST APPLICATION:',B26:'MODE OF APPLICATION:',
    B27:'ASSESSMENTS',G27:'PARAMETERS ASSESSMENT',B28:'N°',
    C28:'Days after application',G28:'Efficiency',I28:'Phytotoxicity',K28:'Productivity'
  };
  ['N°','TREATMENTS','ACTIVE INGREDIENT','CONCENTRATION  (g/kg) (g/l)',
   'DOSAGE (ml, g/ha)','APPLICATION RATE  (g i.a./ha)',
   'NUMBER OF CONSECUTIVE APPLICATIONS','INTERVALS OF APPLICATIONS (Days)',
   'SPRAY VOLUME (L/ha)','Adjuvant'].forEach(function(v,i){c[String.fromCharCode(66+i)+'13']=v;});
  return c;
}
function _sinergistaNorm(v){
  var s=String(v==null?'':v).toLowerCase();
  try{s=s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');}catch(e){}
  return s;
}
function _sinergistaObjectiveLines(v){
  var txt=String(v||'').replace(/[\t\r\n]+/g,' ').replace(/\s+/g,' ').trim(), out=[];
  /* As três linhas são físicas no modelo. Quebrar só as duas primeiras mantém
     TODO o objetivo: a primeira é mais curta porque C9 termina em H; C10 e C11
     vão até K. Se for longo, o restante fica na terceira célula com wrap. */
  var limites=[82,122];
  while(txt && out.length<2 && txt.length>limites[out.length]){
    var lim=limites[out.length],cut=txt.lastIndexOf(' ',lim); if(cut<45)cut=lim;
    out.push(txt.slice(0,cut).trim()); txt=txt.slice(cut).trim();
  }
  if(txt)out.push(txt);
  return out.slice(0,3);
}
function _sinergistaTreatmentItems(t){
  var out=[];
  function add(it){if(it&&!out.some(function(x){return x.id===it.id;}))out.push(it);}
  try{if(typeof tratItem==='function')add(tratItem(t));}catch(e){}
  var comps=[];try{comps=(typeof tratComponentes==='function')?tratComponentes(t):(t.componentes||[]);}catch(e){comps=t.componentes||[];}
  (comps||[]).forEach(function(cp){try{if(typeof itemPorId==='function')add(itemPorId(cp.itemId));}catch(e){}});
  return out;
}
function _sinergistaStudyItem(s){
  var test=(typeof studyTestemunha==='function')?studyTestemunha(s):s.testemunha;
  var linked=[], fallback=null;
  (s.tratamentos||[]).forEach(function(t){
    if(!t || t.id===test || t.testemunha)return;
    if(!fallback)fallback={trat:t,item:null};
    _sinergistaTreatmentItems(t).forEach(function(it){linked.push({trat:t,item:it});});
  });
  return linked.filter(function(x){return x.item.tipo==='teste';})[0] || linked[0] || fallback || {trat:null,item:null};
}
function _sinergistaDesign(s){
  if(s.desenho==='faixas')return 'Strip design';
  if(s.desenho==='dql')return 'Latin Square Design';
  if(s.desenho==='subdividida')return 'Split-Plot Design (RCB)';
  var p=s.protocolo||{}, raw=String(s.delineamento||p.delineamento||'DBC').trim(), n=_sinergistaNorm(raw);
  if(/\bdic\b|completely randomized|inteiramente casualiz/.test(n))return 'Completely Randomized Design';
  if(/\bdbc\b|rcbd|blocos|randomized complete block/.test(n))return 'Randomized Complete Block Design';
  if(/faixa|strip/.test(n))return 'Strip design';
  return raw;
}
function _sinergistaMethod(s,qid){
  var en={tractor:'Tractor-mounted sprayer',co2:'CO₂-pressurized backpack sprayer',
    drone:'Drone',atomizer:'Motorized backpack atomizer',lab:'Potter Tower'};
  var met=[];
  try{
    if(typeof studyMetodosVariam==='function' && studyMetodosVariam(s,qid)){
      (s.tratamentos||[]).forEach(function(t){var m=tratMetodo(s,qid,t);if(m&&met.indexOf(m)<0)met.push(m);});
    }else met=[studyMetodo(s,qid)];
  }catch(e){met=[];}
  if(!met.length){
    var raw=(s.protocolo||{}).equipamento;
    return raw||'';
  }
  return met.map(function(m){return en[m]||m;}).join(' / ');
}
function _sinergistaFirstApplication(s){
  var a=(s.aplicacoes||[]).filter(function(x){return x&&x.data;}).slice()
    .sort(function(x,y){return String(x.data).localeCompare(String(y.data));})[0];
  var d=(a&&a.data)||s.dataInicio||'', br=d;
  try{br=(typeof isoToBR==='function'?isoToBR(d):d)||d;}catch(e){}
  var h=a&&((a.inicio&&a.inicio.hora)||a.hora)||'';
  return br+(h?(' '+String(h).slice(0,5)):'');
}
function _sinergistaDayDiff(a,b){
  var ma=String(a||'').match(/^(\d{4})-(\d{2})-(\d{2})/),mb=String(b||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!ma||!mb)return null;
  var da=Date.UTC(+ma[1],+ma[2]-1,+ma[3]),db=Date.UTC(+mb[1],+mb[2]-1,+mb[3]);
  return Math.round((db-da)/864e5);
}
function _sinergistaAssessments(s){
  var apps=(s.aplicacoes||[]).filter(function(x){return x&&x.data;}).slice()
    .sort(function(a,b){return String(a.data).localeCompare(String(b.data));});
  var base=(apps[0]&&apps[0].data)||s.dataInicio||'', by={}, all=[];
  /* Com várias aplicações, "7 DAT" conta da aplicação de referência da leitura
     (a mesma regra da folha de gráficos, _aplRefMomento): 7 DAT da APL 1 e 7 DAT
     da APL 2 viravam uma linha só (achados do Antigravity, 23/12). Depois da 1ª,
     o rótulo diz qual e os dias contam da 1ª aplicação. */
  var _apl=[]; try{ _apl=(typeof _aplicacoesOrdem==='function')?_aplicacoesOrdem(s):[]; }catch(e){ _apl=[]; }
  (s.avaliacoes||[]).forEach(function(a){
    if(!a)return;
    var m=a.momento, u=m&&(m.unidade==='HAT'||m.unidade==='DAT')?m.unidade:null;
    var v=u?parseFloat(String(m.valor).replace(',','.')):NaN, dias, label, key;
    if(u&&isFinite(v)){
      dias=u==='HAT'?v/24:v; label=u==='HAT'?((Math.round(v*100)/100)+' HAT'):v; key=u+':'+v;
      try{
        var _d=(typeof pD==='function')?(pD(isoToBR(a.data))||pD(a.data)):null, _ref=(_d&&_apl.length&&typeof _aplRefMomento==='function')?_aplRefMomento(_apl,_d,{unidade:u,valor:v}):-1;
        if(_ref>0){ dias+=daysBetween(_apl[0],_apl[_ref]); label=label+' (APL '+(_ref+1)+')'; key=key+'@'+_ref; }
      }catch(e){}
    }else{
      dias=_sinergistaDayDiff(base,a.data);
      label=dias==null?(a.data||''):dias; key=dias==null?('D:'+String(a.data||a.id||'')):('DAA:'+dias);
    }
    if(!key)return;
    if(!by[key]){by[key]={key:key,dias:dias==null?999999:dias,label:label,variaveis:[]};all.push(by[key]);}
    var vars=(a.variaveis||[]).slice();if(a.tipo)vars.push(a.tipo);
    vars.forEach(function(x){if(x&&by[key].variaveis.indexOf(x)<0)by[key].variaveis.push(x);});
  });
  /* Um protocolo recém-criado pode ter a programação, mas ainda não os objetos
     de avaliação. Nesse caso a lista de momentos também merece sair no arquivo. */
  if(!all.length && s.avalMomentos && typeof _parseMomentos==='function'){
    _parseMomentos(s.avalMomentos,s.avalUnidade).forEach(function(m){
      all.push({key:m.unidade+':'+m.valor,dias:m.dias,label:m.unidade==='HAT'?((Math.round(m.valor*100)/100)+' HAT'):m.valor,variaveis:[]});
    });
  }
  if(!all.length && parseInt(s.avalNum)>0){
    var n=parseInt(s.avalNum),iv=Math.max(0,parseInt(s.avalIntervalo)||0),off=_sinergistaDayDiff(base,s.avalInicio||base)||0;
    for(var i=0;i<n;i++)all.push({key:'PLAN:'+i,dias:off+i*iv,label:off+i*iv,variaveis:[]});
  }
  all.sort(function(a,b){return a.dias-b.dias || String(a.key).localeCompare(String(b.key));});
  var txt=[];all.forEach(function(a){txt=txt.concat(a.variaveis||[]);});
  var nrm=_sinergistaNorm(txt.join(' '));
  return {rows:all, params:{
    efficiency:/efic|effic|control|mortal|incid|sever|popul|praga|dano/.test(nrm),
    phytotoxicity:/fitotox|phytotox/.test(nrm),
    productivity:/produtiv|productiv|yield|producao|massa|peso/.test(nrm)
  }};
}
function _sinergistaDynamicCells(qid,s){
  s=(typeof normalizeStudy==='function')?normalizeStudy(s):s;
  var q=data[qid]||{},p=s.protocolo||{},c={},i,r,col;
  /* Começa limpando todas as posições variáveis. O arquivo recebido contém um
     exemplo real; sem esta limpeza, um estudo curto herdaria tratamentos e datas
     do exemplo nas linhas que não foram sobrescritas. */
  ['C5','I5','K5','C6','K6','C7','I7','K7','C9','C10','C11','D24','I24','K24','D25','D26','G29','I29','K29']
    .forEach(function(a){c[a]='';});
  for(r=14;r<=22;r++)for(col=66;col<=75;col++)c[String.fromCharCode(col)+r]='';
  for(r=29;r<=38;r++){c['B'+r]='';c['C'+r]='';}

  var lead=_sinergistaStudyItem(s),it=lead.item||{},tlead=lead.trat||{};
  c.C5=studyCultura(s,q); c.C6=s.alvo||p.alvo||q.alvo||'';
  c.I5=it.nome||it.codigo||tlead.produto||''; c.K5=it.registro||p.ret||'';
  c.K6=p.val||''; c.C7=p.executadoPor||p.empresa||'Plantec Laboratories';
  c.I7=it.formulacao||p.classe||''; c.K7=p.retFase||p.retPhase||'';
  _sinergistaObjectiveLines(s.objetivo||s.descricao||'').forEach(function(v,ix){c['C'+(9+ix)]=v;});

  var tr=s.tratamentos||[],test=(typeof studyTestemunha==='function')?studyTestemunha(s):s.testemunha;
  if(tr.length>9)throw new Error('O protocolo Sinergista possui espaço para até 9 tratamentos. Use “Copiar modelo” do Modelo Agracta, que leva todos os tratamentos.');
  tr.forEach(function(t,ix){
    var row=14+ix,tits=_sinergistaTreatmentItems(t);
    var witness=t.testemunha||t.id===test,nm='';
    if(witness)nm='UNTREATED';
    else try{nm=(typeof tratProdutoNome==='function'?tratProdutoNome(t,true):t.produto)||'';}catch(e){nm=t.produto||'';}
    if(!nm)nm=tits.map(function(x){return x.nome||x.codigo||'';}).filter(Boolean).join(' + ');
    var eq=null;try{eq=(typeof tratEquivalenteIA==='function')?tratEquivalenteIA(t,s):null;}catch(e){}
    c['B'+row]=ix+1;c['C'+row]=nm;
    c['D'+row]=t.ingredienteAtivo||t.ia||tits.map(function(x){return x.ativos||'';}).filter(Boolean).join(' + ');
    c['E'+row]=t.concentracao||tits.map(function(x){return x.concentracao||'';}).filter(Boolean).join(' + ');
    c['F'+row]=(typeof doseTextoDe==='function')?doseTextoDe(s,t.dose):(t.dose||'');
    /* equivalentesIA devolve UM item por ativo ({itens:[...]}); ler eq.valor deixava a coluna sempre vazia */
    c['G'+row]=t.concentracaoAtivo||((eq&&eq.itens&&eq.itens.length)?(eq.itens.length===1?Math.round(eq.itens[0].valor*1000)/1000:eq.itens.map(function(x){return String(Math.round(x.valor*1000)/1000).replace('.',',');}).join(' + ')):'');
    c['H'+row]=s.numAplicacoes||'';
    c['I'+row]=(parseInt(s.numAplicacoes)>1)?(s.intervaloDias||''):'';
    c['J'+row]=t.volume||p.volumeCalda||'';
    c['K'+row]=t.adjuvante||tits.filter(function(x){return x.tipo==='adjuvante';}).map(function(x){return x.nome||x.codigo||'';}).filter(Boolean).join(' + ');
  });

  c.D24=_sinergistaDesign(s);c.I24=p.tamanhoParcela||'';c.K24=Math.max(1,parseInt(s.numRepeticoes)||1);
  c.D25=_sinergistaFirstApplication(s);c.D26=_sinergistaMethod(s,qid);
  var av=_sinergistaAssessments(s);
  if(av.rows.length>10)throw new Error('O protocolo Sinergista possui espaço para até 10 avaliações. Reduza a programação ou use o modelo Agracta.');
  av.rows.forEach(function(a,ix){var row=29+ix;c['B'+row]=ix+1;c['C'+row]=a.label;});
  if(av.params.efficiency)c.G29='X';if(av.params.phytotoxicity)c.I29='X';if(av.params.productivity)c.K29='X';
  return c;
}
function buildStudySinergista(qid,s,opts){
  opts=opts||{};var cells=_sinergistaDynamicCells(qid,s),stat=_sinergistaStaticCells();
  if(!opts.soDados)Object.keys(stat).forEach(function(k){cells[k]=stat[k];});
  var out=[],last=1;
  Object.keys(cells).forEach(function(a){if(cells[a]!==''&&cells[a]!=null){var m=a.match(/\d+$/);if(m)last=Math.max(last,+m[0]);}});
  for(var r=1;r<=last;r++){
    var row=[];for(var col=0;col<=10;col++){
      var a=String.fromCharCode(65+col)+r,v=cells[a];
      row.push(v==null?'':String(v).replace(/[\t\r\n]+/g,' '));
    }
    out.push(row.join('\t'));
  }
  return out.join('\n');
}
function copyStudySinergistaModelo(qid,sid){
  try{var q=data[qid]||{},s=(q.estudos||[]).find(function(x){return x.id===sid;});if(!s)throw new Error('Estudo não encontrado.');
    _stxCopy(buildStudySinergista(qid,s)).then(function(ok){_stxToast(ok?'✓ Protocolo Sinergista copiado — cole em A1':'Selecione e copie');});
  }catch(e){_stxToast('Erro: '+e.message);}
}
function copyStudySinergistaDados(qid,sid){
  try{var q=data[qid]||{},s=(q.estudos||[]).find(function(x){return x.id===sid;});if(!s)throw new Error('Estudo não encontrado.');
    _stxCopy(buildStudySinergista(qid,s,{soDados:true})).then(function(ok){_stxToast(ok?'✓ Dados do Sinergista copiados — em A1, use Colar Especial → Ignorar em branco':'Selecione e copie');});
  }catch(e){_stxToast('Erro: '+e.message);}
}
function _sinergistaXmlEscape(v){return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function _sinergistaPatchCell(xml,addr,value){
  var re=new RegExp('<c\\b([^>]*\\br="'+addr+'"[^>]*)\\s*/>|<c\\b([^>]*\\br="'+addr+'"[^>]*)>([\\s\\S]*?)<\\/c>'),m=re.exec(xml);
  if(!m)throw new Error('O modelo Sinergista mudou: célula '+addr+' não foi encontrada.');
  var attrs=(m[1]||m[2]||'').replace(/\s+t=("[^"]*"|'[^']*')/g,'').replace(/\s*\/\s*$/,'');
  var novo;
  if(value==null||String(value)==='')novo='<c'+attrs+'/>';
  else if(typeof value==='number'&&isFinite(value))novo='<c'+attrs+'><v>'+value+'</v></c>';
  else novo='<c'+attrs+' t="inlineStr"><is><t xml:space="preserve">'+_sinergistaXmlEscape(value)+'</t></is></c>';
  return xml.slice(0,m.index)+novo+xml.slice(m.index+m[0].length);
}
function _sinergistaPatchSheetXml(xml,cells){
  Object.keys(cells).forEach(function(a){xml=_sinergistaPatchCell(xml,a,cells[a]);});
  return xml;
}
function _sinergistaSaveBlob(blob,nome){
  var u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=nome;document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(u);},60000);
}
async function downloadStudySinergista(qid,sid){
  try{
    var JSZip=await _libJSZip();
    var q=data[qid]||{},s=(q.estudos||[]).find(function(x){return x.id===sid;});if(!s)throw new Error('Estudo não encontrado.');
    s=normalizeStudy(s);var cells=_sinergistaDynamicCells(qid,s);
    _stxToast('Montando o protocolo Sinergista…');
    var resp=await fetch('modelos/protocolo-sinergista.xlsx');if(!resp.ok)throw new Error('Modelo Sinergista não encontrado.');
    var zip=await JSZip.loadAsync(await resp.arrayBuffer()),path='xl/worksheets/sheet1.xml',entry=zip.file(path);
    if(!entry)throw new Error('A folha do modelo Sinergista não foi encontrada.');
    zip.file(path,_sinergistaPatchSheetXml(await entry.async('string'),cells));
    /* Editar o XML dentro do arquivo, em vez de regravar a pasta pelo SheetJS,
       preserva a logo, os merges, a área de impressão e todos os estilos. */
    var blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:6},
      mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    var nome=(s.codigo||'estudo').replace(/[^\w.-]+/g,'_')+'-Protocolo-Sinergista.xlsx';
    _sinergistaSaveBlob(blob,nome);_stxToast('✓ Protocolo Sinergista baixado com o layout original');
  }catch(e){console.error(e);alert('Não foi possível gerar o protocolo Sinergista: '+e.message);}
}
function showStudyWorkbookFormats(qid,sid){
  var q=data[qid]||{},s=(q.estudos||[]).find(function(x){return x.id===sid;});if(!s)return;
  var m=document.getElementById('stxWorkbookModal');
  if(!m){m=document.createElement('div');m.id='stxWorkbookModal';m.className='ndvi-modal';m.onclick=function(e){if(e.target===m)m.style.display='none';};document.body.appendChild(m);}
  /* Estudo maior que o arquivo: o painel dizia "Até 7 tratamentos" e deixava
     tocar em Baixar para só então recusar — e o Sinergista mandava "usar o modelo
     Agracta", que também não cabia. Agora o cartão diz o que cabe e desliga o que
     não vai funcionar. Estudo grande (10 × 6), uso 5. */
  var _nT=(s.tratamentos||[]).length, _nR=parseInt(s.numRepeticoes)||0;
  var _agrNaoCabe=(_nT>7||_nR>4), _sinNaoCabe=(_nT>9);
  function _aviso(t){ return '<div class="ndvi-status" style="color:var(--ag-warn,#fbbf24);margin-top:4px">'+t+'</div>'; }
  function botoes(download,modelo,dados,semBaixar,semTudo){ var dis=' disabled style="flex:1 1 30%;opacity:.45" title="Não cabe neste modelo"';
    return '<div class="gr-btns" style="margin-top:8px;flex-wrap:wrap">'+
    '<button class="ndvi-ix"'+((semBaixar||semTudo)?dis:' style="flex:1 1 30%"')+' onclick="'+download+'">'+ic('download',13)+' Baixar</button>'+
    '<button class="ndvi-ix"'+(semTudo?dis:' style="flex:1 1 30%"')+' onclick="'+modelo+'">Copiar modelo</button>'+
    '<button class="ndvi-ix"'+(semTudo?dis:' style="flex:1 1 30%"')+' onclick="'+dados+'">Só dados</button></div>';}
  var qa="'"+_jsArg(qid)+"','"+_jsArg(sid)+"'";
  m.innerHTML='<div class="ndvi-modal-box" style="max-width:620px">'+
   '<div class="ndvi-modal-top"><b>Planilhas — '+esc(s.codigo||'(sem código)')+'</b><button onclick="document.getElementById(\'stxWorkbookModal\').style.display=\'none\'">✕</button></div>'+
   '<div style="padding:11px;border:1px solid var(--ag-ok-line,#31513a);border-radius:10px;margin-top:8px"><b>Modelo Agracta</b><div class="ndvi-status">Planilha completa com protocolo, clima, avaliações, Estatística e Forense. Até 7 tratamentos e 4 repetições.</div>'+(_agrNaoCabe?_aviso('Este estudo tem '+_nT+' '+_nP(_nT,'tratamento','tratamentos')+' e '+_nR+' '+_nP(_nR,'repetição','repetições')+': não cabe no arquivo. “Copiar modelo” e “Só dados” levam tudo.'):'')+botoes('downloadStudyWorkbook('+qa+')','copyStudyModelo('+qa+')','copyStudyDados('+qa+')',_agrNaoCabe,false)+'</div>'+
   '<div style="padding:11px;border:1px solid var(--ag-ok-line,#31513a);border-radius:10px;margin-top:10px"><b>Protocolo Sinergista</b><div class="ndvi-status">Layout original do protocolo Sinergista, em inglês, com a formatação e a logo. Até 9 tratamentos e 10 avaliações.</div>'+(_sinNaoCabe?_aviso('Este estudo tem '+_nT+' tratamentos: não cabe no protocolo Sinergista. Use o Modelo Agracta (“Copiar modelo”).'):'')+botoes('downloadStudySinergista('+qa+')','copyStudySinergistaModelo('+qa+')','copyStudySinergistaDados('+qa+')',false,_sinNaoCabe)+'</div>'+
   '<div style="padding:11px;border:1px solid var(--ag-ok-line,#31513a);border-radius:10px;margin-top:10px"><b>ARM (GDM) <span style="font-size:10px;color:var(--gp-text-3,#9fb1a5)">Novo</span></b><div class="ndvi-status">Planilha para colar no ARM pela coluna Plot: notas, cabeçalhos, randomização, tratamentos e aplicações. Sem limite de tratamentos.</div>'+
   '<div class="gr-btns" style="margin-top:8px"><button class="ndvi-ix" style="flex:1" onclick="downloadStudyARM('+qa+')">'+ic('download',13)+' Baixar para o ARM</button></div></div>'+
   '<div class="gr-btns" style="margin-top:10px"><button class="gr-cancel" style="flex:1" onclick="document.getElementById(\'stxWorkbookModal\').style.display=\'none\'">Fechar</button></div></div>';
  m.style.display='flex';
}
/* modo: 'medida' = nota ou coordenada, em que o ponto é sempre decimal (é assim
   que o app grava: "1.571"); 'texto' = identificação, que não vira número
   ("24.10", "007"). Sem modo, "1.000" digitado por alguém é ambíguo e sai como
   está escrito, em vez de virar 1 ou 1000. */
function _xlsPut(ws,r,c,v,modo){
  if(v==null||String(v).trim()==='')return;
  var addr=XLSX.utils.encode_cell({r:r,c:c}), old=ws[addr]||{}, t=String(v).trim(), numeric=typeof v==='number'||(modo!=='texto'&&/^[+-]?\d+(?:[.,]\d+)?$/.test(t)&&(modo==='medida'||!/^[+-]?[1-9]\d{0,2}\.\d{3}$/.test(t)));
  ws[addr]=Object.assign({},old,{t:numeric?'n':'s',v:numeric?(typeof v==='number'?v:Number(t.replace(',','.'))):String(v)});
  delete ws[addr].f; delete ws[addr].w;
}
/* Apaga somente o conteúdo, preservando bordas, preenchimento e demais estilos
   do modelo. Isso evita que fórmulas legadas de blocos não utilizados exportem
   #DIV/0!, zeros e grupos fictícios para o dossiê do estudo. */
function _xlsClearValue(ws,r,c){
  var addr=XLSX.utils.encode_cell({r:r,c:c}),old=ws[addr];
  if(!old)return;
  ws[addr]=Object.assign({},old,{t:'s',v:''});
  delete ws[addr].f;delete ws[addr].w;
}
/* As saídas rápidas (Copiar modelo, Registro) só usam o resultado do motor
   que foi calculado com os dados de AGORA. Sem esta conferência, uma nota
   mudada (outro aparelho, ou nos 1,5 s antes do recálculo) saía com médias
   novas e letras e p-valor da rodada anterior. O painel e o xlsx já conferiam. */
function _bioestatCacheAtual(qid,s){
  var c=_bioAutoCache[qid+'|'+s.id];
  if(!c||!c.results) return null;
  try{ if(typeof _bioestatSignature==='function' && c.sig!==_bioestatSignature(typeof normalizeStudy==='function'?normalizeStudy(s):s)) return null; }catch(e){ return null; }
  return c;
}
function _bioestatLetters(qid,s,av,v){
  var c=_bioestatCacheAtual(qid,s), rel=c&&c.results&&c.results[(av.id||av.data)+'|'+v]; if(!rel||!rel.ok)return {};
  var cm=rel.comparacao_medias||{}, cmp=(typeof _bioCmpEscolhido==='function'&&_bioCmpEscolhido(cm))||cm.ajustadas||cm.tukey||cm.scott_knott||cm.dunn;
  return (cmp&&cmp.letras)||(rel.analise&&rel.analise.letras)||{};
}
/* Resumo completo do resultado do motor BioEstat (cache) p/ as saídas rápidas usarem o MESMO motor do xls.
   Retorna {order, vals(médias), letras, p, metodo, tipo, transform} ou null se o motor ainda não rodou. */
function _bioestatResumo(qid,s,av,v){
  var c=_bioestatCacheAtual(qid,s), rel=c&&c.results&&c.results[(av.id||av.data)+'|'+v];
  if(!rel||!rel.ok) return null;
  var a=rel.analise||{}, cm=rel.comparacao_medias||{}, cmp=(typeof _bioCmpEscolhido==='function'&&_bioCmpEscolhido(cm))||cm.ajustadas||cm.tukey||cm.scott_knott||cm.dunn||null;
  var desc={}; (rel.descritiva||[]).forEach(function(d){ desc[d.tratamento]=(d.media!=null?d.media:d.proporcao); });
  var order=(cmp&&cmp.ordem)||a.ordem||Object.keys(desc);
  var vals=(cmp&&(cmp.medias_exibicao||cmp.medias||cmp.medianas))||a.medias_estimadas||a.proporcoes_estimadas||desc;
  var letras=(cmp&&cmp.letras)||a.letras||{};
  var metodo=cmp&&cmp.metodo|| (a.tabela_anova?'ANOVA':'GLM');
  var p=(typeof _bioestatP==='function')?_bioestatP(rel):null;
  return { order:order, vals:vals, letras:letras, p:p, pTexto:(typeof _bioestatPTexto==='function'?_bioestatPTexto(rel):''), metodo:metodo, tipo:(rel.deteccao&&rel.deteccao.tipo_resposta)||'', transform:a.transformacao||'' };
}
/* Abas auditáveis do dossiê. A primeira planilha-modelo continua intacta; estas
   duas folhas acrescentam a saída estruturada do MESMO resultado que aparece no
   painel. Cada resumo leva também o JSON completo, para nenhum campo novo do
   motor desaparecer silenciosamente de uma exportação futura. */
function _bioestatExcelJson(v){
  if(v==null)return '';
  try{return JSON.stringify(v,function(k,x){
    if(typeof x==='number'&&!isFinite(x))return String(x);
    return x;
  });}catch(e){return String(v);}
}
function _bioestatExportBase(qid,s,job){
  var loc='',qn=qid;
  try{loc=((LOCAIS&&QLOCAL&&LOCAIS[QLOCAL[qid]])||{}).nome||'';}catch(e){}
  try{qn=quadraNome(qid)||qid;}catch(e){}
  return {
    local:loc,quadra:qn,estudo:s.codigo||s.nome||s.id||'',
    avaliacao:job&&job.avId||'',data:job&&job.date||'',variavel:job&&job.variavel||'',
    exportadoEm:new Date().toISOString(),
    exportadoPor:(typeof _currentUserName==='function'?_currentUserName():''),
    exportadoPorEmail:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||''
  };
}
function _bioestatStatSheet(qid,s){
  var H=['Local','Quadra','Estudo','Avaliacao_ID','Data','Variavel','Status','Secao','Item','Tratamento','N','Media','DP','EP','Mediana','Min','Max','CV_pct','Grupo','Metodo','Tipo_resposta','Tipo_analise','Transformacao','Pressupostos_OK','Formula','Escala_usada','QME','GL_erro','Alfa','Dagostino_p','Bartlett_p','Assimetria','Curtose','Fonte','GL','SQ','QM','F','Estatistica','P_valor','Resultado','Interpretacao','Detalhes_JSON','Exportado_em','Exportado_por','Exportado_por_email'];
  var out=[H], jobs=(typeof _bioestatJobs==='function'?_bioestatJobs(qid,s):[]), cache=_bioAutoCache[qid+'|'+s.id], res=cache&&cache.results||{};
  function add(job,status,secao,item,x,det){
    x=x||{};var b=_bioestatExportBase(qid,s,job);
    out.push([b.local,b.quadra,b.estudo,b.avaliacao,b.data,b.variavel,status,secao,item,x.tratamento||'',x.n==null?'':x.n,x.media==null?'':x.media,x.dp==null?'':x.dp,x.ep==null?'':x.ep,x.mediana==null?'':x.mediana,x.min==null?'':x.min,x.max==null?'':x.max,x.cv==null?'':x.cv,x.grupo||'',x.metodo||'',x.tipoResposta||'',x.tipoAnalise||'',x.transformacao||'',x.pressupostos==null?'':(x.pressupostos?'sim':'não'),x.formula||'',x.escala||'',x.mse==null?'':x.mse,x.dfErro==null?'':x.dfErro,x.alfa==null?'':x.alfa,x.dagostino==null?'':x.dagostino,x.bartlett==null?'':x.bartlett,x.assimetria==null?'':x.assimetria,x.curtose==null?'':x.curtose,x.fonte||'',x.gl==null?'':x.gl,x.sq==null?'':x.sq,x.qm==null?'':x.qm,x.F==null?'':x.F,x.estatistica==null?'':x.estatistica,x.p==null?'':x.p,x.resultado==null?'':x.resultado,x.interpretacao||'',_bioestatExcelJson(det),b.exportadoEm,b.exportadoPor,b.exportadoPorEmail]);
  }
  /* Reserva imediata e determinística. O Python acrescenta diagnósticos e pode
     escolher outra rota, mas o usuário nunca recebe uma aba Estatística vazia
     só porque os ~115 MB do motor avançado ainda estão no primeiro download. */
  function addFast(job,erroAvancado,situacao){
    /* SEM_VARIACAO: notas iguais em todas as parcelas (ex.: fito 0). É resultado,
       não erro do motor; a aba dizia "Motor avançado: Sem variação…" como
       falha (achados do Antigravity, 23/12; o app já trata assim desde a 5.9.3). */
    var ST=situacao||'CONCLUIDO_RAPIDO';
    var av=(s.avaliacoes||[]).find(function(x){return x&&x.id===job.avId;}), st=null;
    try{st=av&&statDBC(s,av,job.variavel);}catch(e){st=null;}
    if(!st)return false;
    var _ta=st.rotuloAnova||'ANOVA-DBC';
    var aviso=(ST==='SEM_VARIACAO')?'Notas iguais em todas as parcelas: sem variação residual, sem teste F, CV, DMS nem letras. Médias valem.':erroAvancado?('Motor avançado: '+erroAvancado):'Diagnósticos avançados ainda em processamento; '+_ta+' e Tukey 5% calculados localmente.';
    add(job,ST,'Resumo','Resultado imediato',{metodo:st.semResiduo?'':'Tukey 5%',tipoAnalise:_ta,mse:st.MSe,dfErro:st.dfe,p:st.p,cv:st.cv,
      resultado:st.semResiduo?'teste não calculável':(st.sig?'significativo':'não significativo'),
      interpretacao:(ST==='SEM_VARIACAO'?aviso:(st.semResiduo||aviso))},st);
    [
      {fonte:'Tratamentos',gl:st.dft,sq:st.SSt,qm:st.MSt,F:st.F,p:st.p},
      (st.dfb||st.delineamento==='dql')?{fonte:st.delineamento==='dql'?'Linhas':'Blocos',gl:st.dfb,sq:st.SSb,qm:st.dfb?st.SSb/st.dfb:null}:null,
      st.delineamento==='dql'?{fonte:'Colunas',gl:st.dfc,sq:st.SSc,qm:st.dfc?st.SSc/st.dfc:null}:null,
      {fonte:'Resíduo',gl:st.dfe,sq:st.SSe,qm:st.MSe},
      {fonte:'Total',gl:st.N-1,sq:st.SStot}
    ].filter(Boolean).forEach(function(l){add(job,ST,'ANOVA',l.fonte,{fonte:l.fonte,gl:l.gl,sq:l.sq,qm:l.qm,F:l.F,p:l.p,tipoAnalise:_ta},l);});
    (st.order||[]).forEach(function(tid){
      var vals=[];for(var rp=1;rp<=st.r;rp++){var raw=_avNota(av,{key:_avRowKey(tid,rp),tratId:tid,rep:rp},job.variavel,s),n=parseFloat(String(raw==null?'':raw).replace(',','.'));if(isFinite(n))vals.push(n);}
      var mean=st.tMean[tid],ss=0;vals.forEach(function(n){ss+=Math.pow(n-mean,2);});var dp=vals.length>1?Math.sqrt(ss/(vals.length-1)):0;
      add(job,ST,'Descritiva','Tratamento '+tid,{tratamento:tid,n:vals.length,media:mean,dp:dp,ep:vals.length?dp/Math.sqrt(vals.length):'',min:vals.length?Math.min.apply(null,vals):'',max:vals.length?Math.max.apply(null,vals):'',cv:mean?dp/Math.abs(mean)*100:''},{valores:vals});
      add(job,ST,'Comparacao','Grupo de médias',{tratamento:tid,media:mean,grupo:(st.letras||{})[tid]||'',metodo:'Tukey 5%',alfa:.05},st);
    });
    return true;
  }
  if(!jobs.length){add(null,'SEM_DADOS','Resumo','Sem avaliação com dados suficientes',{},{motivo:'São necessários ao menos 2 tratamentos com 2 repetições válidas.'});return out;}
  jobs.forEach(function(job){
    var rel=res[job.jobKey];
    if(!rel){if(!addFast(job,''))add(job,'PENDENTE','Resumo','Análise ainda em processamento',{},{});return;}
    if(!rel.ok&&typeof _bioestatSemVariacao==='function'&&_bioestatSemVariacao(rel)){if(!addFast(job,'','SEM_VARIACAO'))add(job,'SEM_VARIACAO','Resumo','Notas iguais em todas as parcelas: sem teste',{},rel);return;}
    if(!rel.ok){if(!addFast(job,rel.erro||'análise não concluída'))add(job,'ERRO','Resumo',rel.erro||'Análise não concluída',{},rel);return;}
    var a=rel.analise||{}, det=rel.deteccao||{}, cm=rel.comparacao_medias||{};
    var p=(typeof _bioestatP==='function')?_bioestatP(rel):null;
    add(job,'CONCLUIDO','Resumo','Resultado completo',{
      metodo:Object.keys(cm).join(', '),tipoResposta:det.tipo_resposta||'',tipoAnalise:a.tipo_analise||rel.tipo_analise||'',
      transformacao:a.transformacao||'',pressupostos:a.pressupostos_ok,formula:a.formula||'',escala:a.escala_usada||'',mse:a.mse,dfErro:a.df_erro,p:p,
      resultado:rel.decisao||'',interpretacao:(rel.avisos||[]).join(' | ')
    },rel);
    if(a.normalidade)add(job,'CONCLUIDO','Diagnostico','Normalidade',{
      n:a.normalidade.n,metodo:a.normalidade.teste,estatistica:a.normalidade.estatistica,p:a.normalidade.p,dagostino:a.normalidade.dagostino_p,assimetria:a.normalidade.assimetria,curtose:a.normalidade.curtose,
      resultado:a.normalidade.normal==null?'inconclusivo':(a.normalidade.normal?'compatível':'não compatível'),
      interpretacao:a.normalidade.nota||a.normalidade.erro||''
    },a.normalidade);
    if(a.homogeneidade)add(job,'CONCLUIDO','Diagnostico','Homogeneidade de variâncias',{
      metodo:a.homogeneidade.teste,estatistica:a.homogeneidade.estatistica,p:a.homogeneidade.p,bartlett:a.homogeneidade.bartlett_p,
      resultado:a.homogeneidade.homogenea==null?'inconclusivo':(a.homogeneidade.homogenea?'homogêneas':'heterogêneas'),
      interpretacao:a.homogeneidade.nota||a.homogeneidade.erro||''
    },a.homogeneidade);
    (a.tabela_anova||[]).forEach(function(l){add(job,'CONCLUIDO','ANOVA',l.fonte||'',{
      fonte:l.fonte,gl:l.gl,sq:l.sq,qm:l.qm,F:l.F,p:l.p,tipoAnalise:a.tipo_analise||'',transformacao:a.transformacao||'',pressupostos:a.pressupostos_ok
    },l);});
    if(a.kruskal)add(job,'CONCLUIDO','Nao_parametrico','Kruskal-Wallis',{
      metodo:'Kruskal-Wallis',estatistica:a.kruskal.H,p:a.kruskal.p,resultado:a.kruskal.significativo?'significativo':'não significativo'
    },a.kruskal);
    (rel.descritiva||[]).forEach(function(d){add(job,'CONCLUIDO','Descritiva','Tratamento '+(d.tratamento||''),{
      tratamento:d.tratamento,n:d.n,media:(d.media!=null?d.media:d.proporcao),dp:d.dp,ep:d.ep,mediana:d.mediana,min:d.min,max:d.max,cv:d.cv
    },d);});
    Object.keys(cm).forEach(function(k){
      var cmp=cm[k]||{}, metodo=cmp.metodo||k, letras=cmp.letras||{}, medias=cmp.medias_exibicao||cmp.medias||cmp.medianas||{}, ordem=cmp.ordem||Object.keys(medias).concat(Object.keys(letras)).filter(function(x,i,a2){return a2.indexOf(x)===i;});
      ordem.forEach(function(t){add(job,'CONCLUIDO','Comparacao','Grupo de médias',{
        tratamento:t,media:medias[t],grupo:letras[t]||'',metodo:metodo,transformacao:cmp.escala_teste||'',alfa:cmp.alfa
      },{metodo:k,tratamento:t,media:medias[t],grupo:letras[t]||'',alfa:cmp.alfa,escala_teste:cmp.escala_teste});});
      (cmp.comparacoes||[]).forEach(function(c){add(job,'CONCLUIDO','Comparacao_pares',(c.g1||'')+' × '+(c.g2||''),{
        metodo:metodo,estatistica:c.diferenca,p:c.p,alfa:cmp.alfa,resultado:c.significativo?'diferem':'não diferem'
      },c);});
    });
    (rel.avisos||[]).forEach(function(av,i){add(job,'CONCLUIDO','Aviso','Aviso '+(i+1),{interpretacao:String(av)},av);});
  });
  return out;
}
function _bioestatForensicSheet(qid,s){
  var H=['Local','Quadra','Estudo','Avaliacao_ID','Data','Variavel','Status','Linha','Veredito','Classe','Modo','Flags','Alertas','Testes_previstos','Testes_executados','Inconclusivos','Cobertura_pct','Cobertura_suficiente','Tipo_dado','Controle','N_grupos','Segundo_conjunto','Achado','Severidade','Executado','Estatistica','Leitura','Explicacao_inocente','Resumo','Aviso','Detalhes_JSON','Exportado_em','Exportado_por','Exportado_por_email'];
  var out=[H],jobs=(typeof _bioestatJobsForense==='function'?_bioestatJobsForense(qid,s):[]),cache=_bioAutoCache[qid+'|'+s.id],res=cache&&cache.results||{};
  function add(job,status,linha,v,p,a,det){
    v=v||{};p=p||{};a=a||{};var b=_bioestatExportBase(qid,s,job);
    if(job&&job.datasTexto) b.data=job.datasTexto;   /* triagem por variável: o período, não uma data */
    out.push([b.local,b.quadra,b.estudo,b.avaliacao,b.data,b.variavel,status,linha,v.nivel||'',v.classe||'',v.modo||p.modo||'',v.flags==null?'':v.flags,v.watches==null?'':v.watches,v.testes_previstos==null?'':v.testes_previstos,v.testes_executados==null?'':v.testes_executados,v.testes_inconclusivos==null?'':v.testes_inconclusivos,v.cobertura==null?'':Math.round(v.cobertura*10000)/100,v.cobertura_suficiente==null?'':(v.cobertura_suficiente?'sim':'não'),p.tipo_dado||'',p.controle==null?'':p.controle,p.n_grupos==null?'':p.n_grupos,p.tem_segundo_conjunto==null?'':(p.tem_segundo_conjunto?'sim':'não'),a.nome||'',a.severidade||'',a.executado==null?'':(a.executado?'sim':'não'),a.estatistica||'',a.leitura||'',a.explicacao_inocente||'',v.resumo||'',det&&det.aviso||'',_bioestatExcelJson(det),b.exportadoEm,b.exportadoPor,b.exportadoPorEmail]);
  }
  /* Triagem local de contingência: entrega indicadores descritivos auditáveis
     mesmo no primeiro uso offline. Não substitui a forense avançada e não faz
     acusação; apenas torna explícitos repetição exata e arredondamento. */
  function addRapida(job,erro){
    /* As mesmas duas regras do motor (revisão da triagem): data em que todas as
       parcelas têm o mesmo valor (prévia T0 em zero) fica fora — dezesseis
       zeros SÃO repetição exata e múltiplos de 5 por construção —, e estimativa
       visual (%, escala de notas) não conta múltiplos de 5, que é o jeito normal
       de estimar a olho. */
    var porData={};(job&&job.aoa||[]).slice(1).forEach(function(r){var k=String(r[4]);(porData[k]=porData[k]||[]).push(r);});
    var rows=[],semVar=0;Object.keys(porData).forEach(function(k){var vs=porData[k].map(function(r){return parseFloat(String(r[11]).replace(',','.'));}).filter(isFinite);
      if(vs.length>1&&vs.every(function(x){return x===vs[0];})){semVar++;return;} rows=rows.concat(porData[k]);});
    var visual=false;try{visual=(typeof _bioestatForenseTipo==='function'&&_bioestatForenseTipo(job)==='pct');}catch(e){}
    var vals=rows.map(function(r){return parseFloat(String(r[11]).replace(',','.'));}).filter(isFinite),n=vals.length;
    if(!n){add(job,'SEM_DADOS','Resumo',{}, {}, {}, {aviso:'Sem valores numéricos para triagem.'});return;}
    var freq={},sum=0,inteiros=0,mult5=0,digitos={};
    vals.forEach(function(x){var k=String(Math.round(x*1000000)/1000000);freq[k]=(freq[k]||0)+1;sum+=x;if(Math.abs(x-Math.round(x))<1e-9)inteiros++;if(Math.abs(x/5-Math.round(x/5))<1e-9)mult5++;var d=Math.abs(Math.round(x))%10;digitos[d]=(digitos[d]||0)+1;});
    var distintos=Object.keys(freq).length,dup=n-distintos,media=sum/n,ss=0;vals.forEach(function(x){ss+=Math.pow(x-media,2);});var dp=n>1?Math.sqrt(ss/(n-1)):0;
    var ach=[];
    /* Nota inteira, em %, escala ou contagem repete valor em qualquer estudo honesto
       (a triagem marcava ATENÇÃO em 68 a 100% deles). Só conta em medida com casas
       decimais. Múltiplo de 5: de 10 para cima, senão zero e contagem baixa contam. */
    var _med=vals.filter(function(x){return x>=10;}),_m5=_med.filter(function(x){return Math.abs(x/5-Math.round(x/5))<1e-9;}).length;
    if(n>=12&&!visual&&inteiros/n<.5&&dup/n>=.5)ach.push({nome:'Repetição exata elevada',severidade:'watch',executado:true,estatistica:Math.round(dup/n*1000)/10+'%',leitura:dup+' de '+n+' observações repetem um valor já usado.',explicacao_inocente:'Escalas discretas, baixa incidência e limites 0/100 podem produzir muitas repetições legítimas.'});
    if(_med.length>=12&&!visual&&_m5/_med.length>=.7)ach.push({nome:'Concentração em múltiplos de 5',severidade:'watch',executado:true,estatistica:Math.round(_m5/_med.length*1000)/10+'%',leitura:'Muitos valores de 10 para cima terminam em 0 ou 5.',explicacao_inocente:'A escala de avaliação ou o treinamento do avaliador pode trabalhar naturalmente em passos de 5.'});
    var v={nivel:ach.length?'ATENÇÃO':'SEM SINAL FORTE',classe:'preliminar',modo:'local-rapido',flags:0,watches:ach.length,testes_previstos:2,testes_executados:2,testes_inconclusivos:0,cobertura:1,cobertura_suficiente:true,resumo:n+' observações · '+distintos+' valores distintos · média '+(Math.round(media*100)/100)+' · DP '+(Math.round(dp*100)/100)};
    var p={modo:'local-rapido',tipo_dado:'numérico',controle:studyTestemunha(s)||'',n_grupos:Object.keys(rows.reduce(function(o,r){o[r[7]]=1;return o;},{})).length,tem_segundo_conjunto:false};
    var det={aviso:(erro?('Motor avançado indisponível: '+erro+'. '):'')+'Triagem rápida incluída; baixe a planilha de novo após o motor avançado concluir para os testes completos.'+(semVar?(' '+semVar+' '+(semVar>1?'datas com todos os valores iguais ficaram':'data com todos os valores iguais ficou')+' fora (ex.: prévia T0 em zero).'):''),n:n,distintos:distintos,duplicados:dup,duplicados_pct:dup/n*100,inteiros_pct:inteiros/n*100,multiplos_5_pct:mult5/n*100,min:Math.min.apply(null,vals),max:Math.max.apply(null,vals),media:media,dp:dp,digito_final:digitos};
    add(job,'TRIAGEM_RAPIDA','Resumo',v,p,{},det);
    ach.forEach(function(a){add(job,'TRIAGEM_RAPIDA','Achado',v,p,a,{aviso:det.aviso,achado:a,indicadores:det});});
  }
  if(!jobs.length){add(null,'SEM_DADOS','Resumo',{}, {}, {}, {aviso:'Sem avaliação com dados suficientes para triagem.'});return out;}
  jobs.forEach(function(job){
    var rel=res[job.jobKey];
    if(!rel){addRapida(job,'');return;}
    if(!rel.ok){addRapida(job,rel.erro||'triagem não concluída');return;}
    var v=rel.veredito||{},p=rel.parametros||{};
    add(job,'CONCLUIDO','Veredito',v,p,{},rel);
    (rel.achados||[]).forEach(function(a){add(job,'CONCLUIDO','Achado',v,p,a,{aviso:rel.aviso,achado:a});});
  });
  return out;
}
function _bioestatAppendSheet(wb,nome,aoa){
  if(!window.XLSX||!wb||!aoa||!aoa.length)return;
  var ws=XLSX.utils.aoa_to_sheet(aoa), ncol=aoa[0].length;
  ws['!cols']=aoa[0].map(function(h,c){
    var mx=String(h||'').length;
    for(var r=1;r<Math.min(aoa.length,500);r++)mx=Math.max(mx,String(aoa[r][c]==null?'':aoa[r][c]).length);
    return {wch:Math.min(Math.max(mx+2,10),48)};
  });
  if(ncol)ws['!autofilter']={ref:'A1:'+XLSX.utils.encode_col(ncol-1)+aoa.length};
  var ix=wb.SheetNames.indexOf(nome);if(ix>=0){wb.SheetNames.splice(ix,1);delete wb.Sheets[nome];}
  XLSX.utils.book_append_sheet(wb,ws,nome);
}
async function downloadStudyWorkbook(qid,sid){
  try{
    await _libXLSX();
    var q=data[qid]||{}, s=(q.estudos||[]).find(function(x){return x.id===sid;}); if(!s)throw new Error('Estudo não encontrado.');
    s=normalizeStudy(s);
    if((s.tratamentos||[]).length>7)throw new Error('Este modelo possui espaço para até 7 tratamentos (o estudo tem '+(s.tratamentos||[]).length+'). Use “Copiar modelo” ou “Só dados”, que levam todos.');
    /* O arquivo tem 4 colunas de repetição: a 5ª e a 6ª saíam do arquivo sem aviso. */
    if((parseInt(s.numRepeticoes)||0)>4)throw new Error('Este modelo possui espaço para até 4 repetições (o estudo tem '+parseInt(s.numRepeticoes)+'). Use “Copiar modelo” ou “Só dados”, que levam todas.');
    _stxToast('Montando planilha; a análise avançada continua em segundo plano…');
    _bioestatEnsureStudy(qid,sid);
    /* A planilha agora é também o dossiê de análise: espera análise + forense.
       Se o limite for atingido, as abas ainda saem e marcam cada linha pendente. */
    var _aJobs=_bioestatManifesto(qid,s), _dossieOk=function(c){ return !!c && c.sig===_bioestatSignature(s) && _aJobs.length>0 && _aJobs.every(function(j){ return (typeof _bioestatConclusivo==='function')?_bioestatConclusivo(c.results&&c.results[j.jobKey]):_bioestatEstadoResultado(c.results&&c.results[j.jobKey])==='calculado'; }); };
    /* Exportar não pode prender o usuário por até 90 s esperando a triagem. O
       motor continua em segundo plano e a planilha já sabe marcar PENDENTE ou
       ERRO nas abas correspondentes. Quatro segundos preservam a resposta
       rápida; a ANOVA-DBC local já preenche a aba enquanto o motor avança. */
    var cache=_bioAutoCache[qid+'|'+sid], limite=Date.now()+4000;
    while(cache&&cache.status==='loading'&&!_dossieOk(cache)&&Date.now()<limite){await new Promise(function(ok){setTimeout(ok,500);});cache=_bioAutoCache[qid+'|'+sid];}
    var resp=await fetch('modelos/modelo-protocolo.xls'); if(!resp.ok)throw new Error('Modelo de planilha não encontrado.');
    var wb=XLSX.read(await resp.arrayBuffer(),{type:'array',cellFormula:true,cellStyles:true,cellDates:true}), ws=wb.Sheets[wb.SheetNames[0]];
    var p=s.protocolo||{}, loc=(LOCAIS&&QLOCAL&&LOCAIS[QLOCAL[qid]])||{}, lx=loc.extras||loc||{}, ctr=quadraCenter(qid);
    var parc=_parseParcelaDim(p.tamanhoParcela)||_calcParcelaDefault();
    var status=(s.aplicacoes&&s.aplicacoes.length)?'INSTALADO':'AGUARDANDO APLICAÇÃO', tech=(typeof _currentUserName==='function'?_currentUserName():'');
    var protoTech=String(p.tecnico||tech||'').trim();
    if(_identidadeEhEmail(protoTech)){var _tid=_identidadeBPL('',protoTech);protoTech=_tid.nome==='Não identificado'?(tech||''):_tid.nome;}
    /* Corrige também os rótulos do arquivo-modelo legado. Escrever aqui mantém
       o download certo mesmo antes de uma futura troca física do template. */
    _xlsPut(ws,4,4,'Data de Plantio:');
    _xlsPut(ws,9,6,'Delineamento estatístico');
    _xlsPut(ws,15,0,'DESCRIÇÃO DOS TRATAMENTOS');
    [[1,1,status],[2,1,s.objetivo||s.descricao],[3,1,p.proposta,'texto'],[3,3,p.ret,'texto'],[3,5,p.cultivar||studyVariedade(s,q)],[3,7,p.equipamento],
      [4,1,s.codigo,'texto'],[4,3,p.diretor],[4,5,isoToBR(p.plantio||studyPlantio(s,q))],[4,7,p.pressao],
      [5,1,p.municipio||lx.municipio],[5,3,protoTech],[5,5,isoToBR(p.emergencia)],[5,7,p.volumeCalda],
      [6,1,p.uf||lx.uf],[6,3,p.cultura||studyCultura(s,q)],[6,5,p.espacamento||q.espacamento],[6,7,p.ponta],
      [7,1,p.latitude||(ctr&&ctr[0].toFixed(6)),'medida'],[7,3,s.alvo||p.alvo],[7,5,p.tamanhoParcela||(parc&&(parc.comprimento+'x'+parc.largura+' m'))],[7,7,p.bicos],
      [8,1,p.longitude||(ctr&&ctr[1].toFixed(6)),'medida'],[8,3,isoToBR(s.dataInicio)],[8,5,p.populacao],[8,7,p.distanciaBico],
      [9,1,p.altitude],[9,3,isoToBR(p.termino)],[9,5,p.quadra||quadraNome(qid),'texto'],[9,7,_delineamentoPlanilha(s)],
      [10,1,p.estacao||loc.nome],[10,3,s.tratamentos.length],[10,5,p.adjuvante],
      [11,1,p.endereco||lx.endereco],[11,3,s.numRepeticoes],[11,5,soloClasseRelatorio(qid,p)]
    ].forEach(function(x){_xlsPut(ws,x[0],x[1],x[2],x[3]);});
    var test=studyTestemunha(s);
    (s.tratamentos||[]).forEach(function(t,i){var r=17+i,_ex=(typeof tratExportado==='function')?tratExportado(s,t):{nome:t.produto||'',ia:t.ingredienteAtivo,concentracao:t.concentracao,concentracaoAtivo:t.concentracaoAtivo},nm=_ex.nome||'';if(t.id===test)nm+=(nm?' (testemunha)':'Testemunha');
      [[0,i+1],[1,nm],[2,_ex.ia],[3,_ex.concentracao],[4,_dosePlanilha(s,t.dose)],[5,_ex.cego?'':t.concentracaoAtivo],[6,s.numAplicacoes],[7,s.intervaloDias],[8,t.volume],[9,t.adjuvante]].forEach(function(x){_xlsPut(ws,r,x[0],x[1]);});
    });
    (s.aplicacoes||[]).slice().sort(function(a,b){return (a.data||'').localeCompare(b.data||'');}).slice(0,8).forEach(function(a,i){
      var c=12+i, ini=_aplClimaIni(a), fim=(a.fim&&a.fim.clima)||{};
      [[2,i+1],[3,isoToBR(a.data)],[4,(a.inicio&&a.inicio.hora)||''],[5,(a.fim&&a.fim.hora)||''],[6,ini.temp],[7,fim.temp],[8,ini.umidade],[9,fim.umidade],[10,ini.vento],[11,fim.vento],[12,ini.nebulosidade],[13,a.bbch]].forEach(function(x){_xlsPut(ws,x[0],c,x[1],x[0]>=6&&x[0]<=12?'medida':'');});
    });
    /* O arquivo-base traz fórmulas prontas em 21 blocos. Limpa primeiro todas
       as linhas de dados; em seguida escreve apenas avaliações/tratamentos que
       realmente existem. Os estilos do modelo permanecem intactos. */
    for(var _bi=0;_bi<21;_bi++){
      var _bc=11+8*_bi;
      _xlsClearValue(ws,15,_bc);
      for(var _br=17;_br<24;_br++)for(var _bcol=0;_bcol<8;_bcol++)_xlsClearValue(ws,_br,_bc+_bcol);
    }
    var blk=0,reps=Math.max(1,parseInt(s.numRepeticoes)||1);
    (s.avaliacoes||[]).slice().sort(function(a,b){return (a.data||'').localeCompare(b.data||'');}).forEach(function(a){(a.variaveis||[]).forEach(function(v){
      if(blk>=21)return;var c0=11+8*blk++, letras=_bioestatLetters(qid,s,a,v), rapido=statDBC(s,a,v);
      if(!Object.keys(letras).length&&rapido&&rapido.letras)letras=rapido.letras;
      try{ if(_avEhPrevia(s,a)) letras={}; }catch(e){} /* prévia: sem letras, nada foi aplicado ainda */
      _xlsPut(ws,15,c0,'AVALIAÇÃO — '+v+' · '+isoToBR(a.data)); _xlsPut(ws,16,c0+7,'grupo');
      function media(tid){var vals=[];for(var rr=1;rr<=reps;rr++){var rv=_avNota(a,{key:_avRowKey(tid,rr),tratId:tid,rep:rr},v,s),nn=parseFloat(String(rv==null?'':rv).replace(',','.'));if(isFinite(nn))vals.push(nn);}return vals.length?vals.reduce(function(x,y){return x+y;},0)/vals.length:null;}
      var mediaTest=test?media(test):null, _metX=_avMetodoEficacia(s,a,v);
      if(_metX.metodo==='nenhum') _xlsPut(ws,16,c0+6,'sem controle'); else if(_metX.metodo==='ht') _xlsPut(ws,16,c0+6,'E% (H-T)'); else if(_metX.metodo==='previa') _xlsPut(ws,16,c0+6,'prévia'); else if(_metX.metodo==='ganho') _xlsPut(ws,16,c0+6,'± % test.'); else if(_metX.metodo==='inibicao') _xlsPut(ws,16,c0+6,'Inib. %');
      (s.tratamentos||[]).forEach(function(t,ti){var r=17+ti;_xlsPut(ws,r,c0,ti+1);
        for(var rp=1;rp<=Math.min(4,reps);rp++){var raw=_avNota(a,{key:_avRowKey(t.id,rp),tratId:t.id,rep:rp},v,s);_xlsPut(ws,r,c0+rp,raw,'medida');}
        var med=media(t.id);if(med!=null)_xlsPut(ws,r,c0+5,Math.round(med*100)/100);
        if(test&&t.id!==test){var ef=_avEficacia(s,a,v,t.id,mediaTest,med,_metX);if(ef!=null)_xlsPut(ws,r,c0+6,Math.round(ef*10)/10);}
        if(letras[t.id])_xlsPut(ws,r,c0+7,letras[t.id]);
      });
    });});
    _bioestatAppendSheet(wb,'Estatistica',_bioestatStatSheet(qid,s));
    _bioestatAppendSheet(wb,'Forense',_bioestatForensicSheet(qid,s));
    var nome=(s.codigo||'estudo').replace(/[^\w.-]+/g,'_')+'-Agracta.xlsx';
    XLSX.writeFile(wb,nome,{bookType:'xlsx',cellStyles:true});
    var _pend=_aJobs.filter(function(j){return !(cache&&cache.results&&cache.results[j.jobKey]);}).length;
    var _errs=0; if(cache&&cache.results)Object.keys(cache.results).forEach(function(k){if(cache.results[k]&&cache.results[k].ok===false&&!(typeof _bioestatSemVariacao==='function'&&_bioestatSemVariacao(cache.results[k])))_errs++;});
    _stxToast(_pend?'✓ Planilha baixada; estatística rápida incluída e '+_pend+' '+_nP(_pend,'triagem avançada identificada','triagens avançadas identificadas')+'':(_errs?'✓ Planilha baixada; revise '+_errs+' '+_nP(_errs,'resultado','resultados')+' com alerta':'✓ Planilha completa: dados + estatística + forense'));
  }catch(e){console.error(e);alert('Não foi possível gerar a planilha: '+e.message);}
}
/* ============ EXPORTAR PARA O ARM (GDM Solutions) ============
   O EDE não tem formato público (ver vendor/arm-core.js). Sai uma planilha no
   jeito que o ARM recebe: colar pela coluna Plot. Aqui só se LÊ o estudo e se
   entrega ao motor; o motor decide numeração, abas e sugestões. */
function _armEntrada(qid,s,eppo){
  var q=data[qid]||{}, p=s.protocolo||{}, loc=(typeof LOCAIS!=='undefined'&&typeof QLOCAL!=='undefined'&&LOCAIS&&QLOCAL&&LOCAIS[QLOCAL[qid]])||{}, lx=loc.extras||loc||{};
  var ctr=null; try{ ctr=quadraCenter(qid); }catch(e){}
  var cultura=studyCultura(s,q)||p.cultura||'', alvoSci=String(s.alvoSci||'').trim(), alvo=String(s.alvo||p.alvo||'').trim();
  var ef=function(n,t){ try{ return (eppo&&n)?(eppo(n,t)||''):''; }catch(e){ return ''; } };
  var rows=_avRowsForStudy(s,true), testIds={};
  (s.tratamentos||[]).forEach(function(t){ if(t&&t.testemunha) testIds[t.id]=1; });
  var tst=studyTestemunha(s); if(tst) testIds[tst]=1;
  var resp=String(p.tecnico||p.diretor||'').trim();
  if(resp && typeof _identidadeEhEmail==='function' && _identidadeEhEmail(resp)) resp='';
  return {
    estudo:{codigo:s.codigo||'', titulo:s.objetivo||s.descricao||'', cultura:cultura, culturaEppo:ef(cultura,'cultura'),
      variedade:studyVariedade(s,q)||p.cultivar||'', alvo:alvo, alvoSci:alvoSci, alvoEppo:ef(alvoSci,'alvo')||ef(alvo,'alvo'),
      desenho:s.desenho, reps:s.numRepeticoes, plantio:studyPlantio(s,q)||p.plantio||'', local:p.estacao||loc.nome||quadraNome(qid),
      municipio:p.municipio||lx.municipio||'', uf:p.uf||lx.uf||'', latitude:p.latitude||(ctr&&ctr[0]), longitude:p.longitude||(ctr&&ctr[1]),
      tamanhoParcela:p.tamanhoParcela||'', responsavel:resp, fatorA:(s.fatoresSub||{}).a, fatorB:(s.fatoresSub||{}).b,
      doseUnidade:s.doseUnidade||'', hoje:todayISO()},
    tratamentos:(s.tratamentos||[]).map(function(t,i){ var _ex=(typeof tratExportado==='function')?tratExportado(s,t):{nome:t.produto,ia:t.ingredienteAtivo,concentracao:t.concentracao}; return {num:i+1, id:t.id, produto:_ex.nome, ingredienteAtivo:_ex.ia,
      concentracao:_ex.concentracao, dose:t.dose, testemunha:!!testIds[t.id], nivelA:t.nivelA, nivelB:t.nivelB}; }),
    parcelas:rows.map(function(r){ var o=null; try{ o=(s.randomizado?(ensureStudyRandomizacao(s).ordem||[]):[]).find(function(x){ return x.tratId===r.tratId&&(parseInt(x.rep)||1)===r.rep; }); }catch(e){}
      return {key:r.key, tratId:r.tratId, tratNum:r.tratNum, rep:r.rep, campo:r.campo, colQL:o&&o.colQL!=null?o.colQL:null, parcelaPrincipal:o&&o.parcelaPrincipal!=null?o.parcelaPrincipal:null}; }),
    avaliacoes:(s.avaliacoes||[]).map(function(a){
      var prev=false; try{ prev=_avEhPrevia(s,a); }catch(e){}
      return {data:a.data||'', bbch:a.bbch||'', momento:a.momento||null, previa:prev,
        variaveis:(a.variaveis||[]).map(function(v){
          var cfg={}; try{ cfg=_avCfg(a,v); }catch(e){}
          var vals={}; rows.forEach(function(r){ vals[r.key]=_avNota(a,r,v,s); });
          var _fx=(a.varcfg&&a.varcfg[v]&&a.varcfg[v].formula)||'';
          return {nome:v, tipo:cfg.tipo||'pct', escalaMin:cfg.escalaMin, escalaMax:cfg.escalaMax, escalaModo:cfg.escalaModo, escalaNome:cfg.escalaNome, N:cfg.N, sub:cfg.sub, formula:_fx, valores:vals};
        })};
    }),
    aplicacoes:(s.aplicacoes||[]).map(function(a){ var c={}; try{ c=_aplClimaIni(a)||{}; }catch(e){}
      return {data:a.data||'', bbch:a.bbch||'', horaInicio:(a.inicio&&a.inicio.hora)||'', horaFim:(a.fim&&a.fim.hora)||'', temp:c.temp, umidade:c.umidade, vento:c.vento}; })
  };
}
function _armWorkbook(res){
  var wb=XLSX.utils.book_new();
  res.abas.forEach(function(aba){
    var ws=XLSX.utils.aoa_to_sheet(aba.aoa), ncol=0;
    aba.aoa.forEach(function(l){ if(l.length>ncol) ncol=l.length; });
    var cols=[]; for(var c=0;c<ncol;c++){ var mx=8; for(var r=0;r<Math.min(aba.aoa.length,300);r++){ var x=aba.aoa[r][c]; mx=Math.max(mx,String(x==null?'':(typeof x==='object'?'00/00/0000':x)).length); } cols.push({wch:Math.min(mx+2,aba.nome==='Leia-me'?140:44)}); }
    ws['!cols']=cols;
    XLSX.utils.book_append_sheet(wb,ws,aba.nome);
  });
  return wb;
}
async function downloadStudyARM(qid,sid){
  try{
    await _libXLSX();
    var q=data[qid]||{}, s=(q.estudos||[]).find(function(x){return x.id===sid;}); if(!s)throw new Error('Estudo não encontrado.');
    if(typeof ArmCore==='undefined')throw new Error('O módulo do ARM não carregou. Atualize o app e tente de novo.');
    s=normalizeStudy(s);
    /* Avaliação incompleta não vai para o ARM sem a pessoa saber (rodada da
       4.7.8): as notas que faltam saem em branco e o ARM calcula com o resto. */
    var _inc=[]; try{
      var _vs={}; (s.avaliacoes||[]).forEach(function(a){ (a&&a.variaveis||[]).forEach(function(v){ _vs[v]=1; }); });
      Object.keys(_vs).forEach(function(v){ _avIncompletas(s,v).forEach(function(a){
        _inc.push('• '+(_momentoRotulo(a,s)||a.data||'')+' · '+v+': '+(_avNotasFaltando(s,a,v)===1?'falta ':'faltam ')+_avNotasFaltando(s,a,v)+' '+_nP(_avNotasFaltando(s,a,v),'nota','notas')); }); });
    }catch(e){}
    if(_inc.length && !confirm('Há '+_inc.length+' '+_nP(_inc.length,'avaliação incompleta','avaliações incompletas')+' neste estudo:\n\n'+_inc.slice(0,8).join('\n')+(_inc.length>8?'\n• …':'')+
        '\n\nAs notas que faltam vão em branco para o ARM. Exportar assim mesmo?')) return;
    var eppo=null; try{ if(window.EppoCore) eppo=await EppoCore.carregar(); }catch(e){}
    var res=ArmCore.montar(_armEntrada(qid,s,eppo));
    var nome=(s.codigo||'estudo').replace(/[^\w.-]+/g,'_')+'-ARM.xlsx';
    XLSX.writeFile(_armWorkbook(res),nome,{bookType:'xlsx'});
    _stxToast('Planilha para o ARM baixada: '+res.colunas+' '+_nP(res.colunas,'coluna de avaliação','colunas de avaliação')+(res.avisos.length?'; veja os avisos no Leia-me':''));
  }catch(e){console.error(e);alert('Não foi possível gerar a planilha do ARM: '+e.message);}
}
function studyExport(qid,sid){
  var q=data[qid]||{}; var s=(q.estudos||[]).find(function(x){return x.id===sid;}); if(!s) return;
  s=normalizeStudy(s);
  var rec=buildStudyRecord(qid,s); _stxText=rec.text;
  _stxCopy(rec.text).then(function(ok){ _stxToast(ok?'✓ Registro copiado para a planilha':'Selecione no quadro e copie'); });
  showStudyExportModal(qid,s,rec.from,rec.to);
  var nb=document.getElementById('stxNdvi'); if(nb) nb.innerHTML='<div class="ndvi-status">Buscando NDVI do período ('+esc(isoToBR(rec.from))+' → '+esc(isoToBR(rec.to))+')…</div>';
  studyFetchNdvi(qid,rec.from,rec.to,function(arr,err){
    var b=document.getElementById('stxNdvi'); if(!b) return;
    if(err||!arr||!arr.length){ b.innerHTML='<div class="ndvi-status" style="color:var(--gp-text-3,#d9b)">NDVI: '+(err?esc(err):'sem dados no período (muita nuvem?)')+'</div>'; return; }
    var lines=['','NDVI DO PERÍODO (início → fim)','Data\tNDVI médio'];
    arr.forEach(function(d){ lines.push(d.date+'\t'+d.mean.toFixed(3)); });
    var f=arr[0], l=arr[arr.length-1], dv=l.mean-f.mean;
    lines.push('Variação\t'+(dv>=0?'+':'')+dv.toFixed(3)+' ('+f.mean.toFixed(2)+' → '+l.mean.toFixed(2)+')');
    _stxText=rec.text+'\n'+lines.join('\n');
    var ta=document.getElementById('stxText'); if(ta) ta.value=_stxText;
    b.innerHTML=serieSvg(arr)+'<div class="ndvi-status">NDVI '+f.mean.toFixed(2)+' → '+l.mean.toFixed(2)+' ('+(dv>=0?'+':'')+dv.toFixed(2)+') · '+arr.length+' datas no período</div>';
  });
}
function showStudyExportModal(qid,s,from,to){
  var m=document.getElementById('stxModal');
  if(!m){ m=document.createElement('div'); m.id='stxModal'; m.className='ndvi-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  var title=esc((s.codigo||'(sem código)')+' — '+quadraNome(qid));
  m.innerHTML='<div class="ndvi-modal-box" style="max-width:620px">'+
    '<div class="ndvi-modal-top"><b>'+title+'</b><button onclick="document.getElementById(\'stxModal\').style.display=\'none\'">✕</button></div>'+
    '<div class="ndvi-status"><b>Para a sua planilha (modelo.xls):</b> cabeçalho, tratamentos, clima e grade (a/b/c/d/média/E%/grupo) nas células certas — <b>sem rótulos nem seções extras</b>.<br>• <b>Modelo limpo</b>: cole em <b>A1</b> de uma cópia <b>em branco</b> do modelo (Excel ou Sheets).<br>• <b>Só dados</b>: no <b>Excel</b>, sobre o seu arquivo já preenchido — <b>Colar Especial → Ignorar em branco</b> em A1 (preenche só os dados, não apaga nada).</div>'+
    '<textarea id="stxText" readonly style="width:100%;height:148px;box-sizing:border-box;background:var(--surface-2);color:var(--text);border:1px solid var(--border);border-radius:8px;font:11px/1.45 ui-monospace,Menlo,monospace;padding:8px;white-space:pre;overflow:auto">'+esc(_stxText)+'</textarea>'+
    '<div id="stxNdvi" style="margin-top:8px"></div>'+
    '<div class="gr-btns" style="margin-top:10px;flex-wrap:wrap"><button class="ndvi-ix" style="flex:1 1 46%;background:var(--acao-bg);color:var(--acao-ink);border-color:var(--acao-bg)" onclick="copyStudyModelo(\''+_jsArg(qid)+'\',\''+_jsArg(s.id)+'\')">Copiar modelo Agracta</button><button class="ndvi-ix" style="flex:1 1 46%;background:var(--acao-bg);color:var(--acao-ink);border-color:var(--acao-bg)" onclick="copyStudyDados(\''+_jsArg(qid)+'\',\''+_jsArg(s.id)+'\')">Só dados Agracta</button><button class="ndvi-ix" style="flex:1 1 46%" onclick="showStudyWorkbookFormats(\''+_jsArg(qid)+'\',\''+_jsArg(s.id)+'\')">'+ic('download',13)+' Escolher planilha</button><button class="ndvi-ix" style="flex:1 1 46%" onclick="_stxCopy(document.getElementById(\'stxText\').value).then(function(ok){_stxToast(ok?\'✓ Copiado (registro + NDVI)\':\'Selecione e copie\');})">Copiar tudo (livre)</button></div>'+
    '<div style="margin-top:10px;padding:9px;border:1px solid var(--ag-ok-line,#31513a);border-radius:9px"><b style="font-size:12px">Protocolo Sinergista</b><div class="ndvi-status">Segundo formato, em inglês, sem substituir o modelo Agracta.</div><div class="gr-btns" style="margin-top:7px;flex-wrap:wrap"><button class="ndvi-ix" style="flex:1 1 30%" onclick="copyStudySinergistaModelo(\''+_jsArg(qid)+'\',\''+_jsArg(s.id)+'\')">Copiar modelo</button><button class="ndvi-ix" style="flex:1 1 30%" onclick="copyStudySinergistaDados(\''+_jsArg(qid)+'\',\''+_jsArg(s.id)+'\')">Só dados</button><button class="ndvi-ix" style="flex:1 1 30%" onclick="downloadStudySinergista(\''+_jsArg(qid)+'\',\''+_jsArg(s.id)+'\')">'+ic('download',13)+' Baixar</button></div></div>'+
    '<div class="gr-btns" style="margin-top:10px"><button class="gr-cancel" style="flex:1" onclick="document.getElementById(\'stxModal\').style.display=\'none\'">Fechar</button></div>'+
  '</div>';
  m.style.display='flex';
}
