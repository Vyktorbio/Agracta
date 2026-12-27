/* AGRACTA — IMPORTAR O PROTOCOLO DA PLANILHA PARA UM ESTUDO NOVO
 *
 * Tirado do app.js na versão 519, sem mudar o corpo de nenhuma função.
 * Aqui mora a importação da planilha modelo (modelo.xls): colar a tabela
 * ou abrir o arquivo (.xls ou .xlsx), ler cada campo pelo rótulo (aguenta
 * linhas deslocadas), as datas, os tratamentos, a prévia do que foi lido e
 * criar o estudo na quadra escolhida.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ===================== IMPORTAR PROTOCOLO DA PLANILHA (modelo.xls) → ESTUDO =====================
   A planilha é a FONTE do protocolo. Lê por RÓTULO (robusto a deslocamento de linhas) — colar (TSV)
   ou arquivo (.xls/.xlsx via XLSX). Cria um estudo novo na quadra escolhida; o resto vai manual. */
function _impNorm(s){ return String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').replace(/[:：]\s*$/,'').trim(); }
function _impAoaFromText(txt){ return (typeof _clipToAoa==='function')?_clipToAoa(txt):String(txt||'').replace(/\r/g,'').split('\n').map(function(l){ return l.split('\t'); }); }
function _impFindVal(aoa, labels){
  for(var r=0;r<aoa.length;r++){ var row=aoa[r]||[];
    for(var c=0;c<row.length;c++){ var cell=_impNorm(row[c]); if(!cell) continue;
      for(var li=0;li<labels.length;li++){ var lab=labels[li];
        if(cell===lab || cell.indexOf(lab)===0){
          for(var k=c+1;k<Math.min(row.length,c+6);k++){ var v=row[k]; if(v!=null && String(v).trim()!=='') return (typeof _protoEhRotulo==='function'&&_protoEhRotulo(v))?'':String(v).trim(); }
          return '';
        }
      }
    }
  }
  return '';
}
function _impDateISO(v){
  v=String(v==null?'':v).trim(); if(!v) return '';
  var m=v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if(m){ var d=m[1].padStart(2,'0'), mo=m[2].padStart(2,'0'), y=m[3]; if(y.length===2) y='20'+y; return _protoDiaReal(y+'-'+mo+'-'+d); }
  if(/^\d{4}-\d{2}-\d{2}/.test(v)) return _protoDiaReal(v.slice(0,10));
  if(/^\d+(\.\d+)?$/.test(v)){ var n=parseFloat(v); if(n>20000&&n<80000){ var dt=new Date(Date.UTC(1899,11,30)+n*864e5); return dt.toISOString().slice(0,10); } }
  return '';
}
function _impTratamentos(aoa){
  var hr=-1, cols={};
  for(var r=0;r<aoa.length;r++){ var row=(aoa[r]||[]).map(_impNorm);
    if(row.indexOf('tratamentos')>=0 && row.some(function(x){return x.indexOf('dose')===0;})){
      hr=r;
      row.forEach(function(t,c){
        if(t==='tratamentos') cols.produto=c;
        else if(t.indexOf('concentracao de g')===0) cols.concIa=c;
        else if(t.indexOf('ingrediente ativo')===0) cols.ia=c;
        else if(t.indexOf('concentracao')===0) cols.conc=c;
        else if(t.indexOf('dose')===0) cols.dose=c;
        else if(t.indexOf('intervalo')===0) cols.intervalo=c;
        else if(t.indexOf('volume de calda')===0) cols.volume=c;
        else if(t.indexOf('adjuvante')===0) cols.adj=c;
        else if(t.indexOf('aplica')>=0) cols.numApl=c;
        else if(t==='n'||t==='no'||t==='n°'||t==='nº'||t==='n o') cols.num=c;
        else if(/^(produto|nome comercial|produto comercial)/.test(t)) cols.nome=c;
      });
      break;
    }
  }
  if(hr<0) return {rows:[], header:false};
  var numCol=(cols.num!=null?cols.num:0), out=[], ultN=0;
  /* Planilha comum (uso 7): a coluna "Tratamentos" traz T1, T2… e o produto vem
     noutra, "Nome comercial"/"Produto". Antes só o modelo da casa era lido (nº
     puro na 1ª coluna) e o estudo nascia com 0 tratamentos. */
  var idNaColTrat=false;
  var doseUn=(cols.dose!=null)?_protoDoseUnidade((aoa[hr]||[])[cols.dose]):'';
  if(cols.num==null && cols.produto!=null){
    for(var r1=hr+1;r1<aoa.length;r1++){ var v1=String((aoa[r1]||[])[cols.produto]||'').trim(); if(!v1) continue;
      /* "1, 2, 3" na coluna Tratamentos com o produto noutra coluna também é id. */
      if(/^t\s*\d+$/i.test(v1) || (cols.nome!=null && cols.nome!==cols.produto && /^\d+$/.test(v1))){ numCol=cols.produto; idNaColTrat=true; } break; }
  }
  for(var r2=hr+1;r2<aoa.length;r2++){ var row2=aoa[r2]||[];
    var ns=String(row2[numCol]==null?'':row2[numCol]).trim();
    var mNum=ns.match(/^t?\s*(\d+)$/i);
    if(!mNum){ if(out.length && !_protoLinhaPulada(aoa,r2,numCol,ultN)) break; else continue; }
    ns=mNum[1]; ultN=parseInt(ns);
    var traco=false;
    function g(c){ var v=c!=null?_protoCelula(row2[c]):''; if(/^[-–—]$/.test(v)){ traco=true; return ''; } return v; }
    var prod=idNaColTrat?g(cols.nome):(g(cols.produto)||g(cols.nome)), dose=g(cols.dose), vol=g(cols.volume);
    /* "Dose (L/ha)" no cabeçalho e só "0,5" na célula: a unidade vai junto. */
    dose=_protoDose(dose,doseUn);
    out.push({ id:'T'+ns, _n:ultN, _linha:r2-hr-1, _vazio:!prod&&!dose&&!traco, produto:prod, dose:dose, volume:vol,
      ia:g(cols.ia), conc:g(cols.conc), concIa:g(cols.concIa), adj:g(cols.adj),
      _numApl:g(cols.numApl), _intervalo:g(cols.intervalo) });
  }
  return {rows:out, header:true};
}
function _importParse(aoa){
  var f={
    codigo:_impFindVal(aoa,['numero de estudo','no de estudo','n de estudo','codigo do estudo']),
    objetivo:_impFindVal(aoa,['objetivo do estudo','objetivo']),
    cultura:_impFindVal(aoa,['cultura']),
    cultivar:_impFindVal(aoa,['cultivar']),
    plantio:_impFindVal(aoa,['data de planito','data de plantio']),
    dataInicio:_impFindVal(aoa,['data de inicio']),
    dataTermino:_impFindVal(aoa,['data de termino']),
    numRepeticoes:_impFindVal(aoa,['numero de repeticoes','n de repeticoes','no de repeticoes']),
    numTratamentos:_impFindVal(aoa,['numero de tratamentos','n de tratamentos','no de tratamentos']),
    delineamento:_impFindVal(aoa,['deliniamento estatistico','delineamento estatistico','delineamento']),
    volume:_impFindVal(aoa,['volume de calda']),
    parcela:_impFindVal(aoa,['tamanho da parcela']),
    alvo:_impFindVal(aoa,['alvo']),
    espacamento:_impFindVal(aoa,['espacamento de plantio','espacamento']),
    populacao:_impFindVal(aoa,['populacao']),
    adjuvante:_impFindVal(aoa,['adjuvante utilizado','adjuvante']),
    municipio:_impFindVal(aoa,['municipio']),
    uf:_impFindVal(aoa,['uf']),
    quadra:_impFindVal(aoa,['quadra']),
    tecnico:_impFindVal(aoa,['tecnico de campo']),
    diretor:_impFindVal(aoa,['diretor de estudo']),
    estacao:_impFindVal(aoa,['estacao experimental']),
    equipamento:_impFindVal(aoa,['equipamento']),
    pressao:_impFindVal(aoa,['pressao de trabalho']),
    ponta:_impFindVal(aoa,['ponta de pulverizacao']),
    proposta:_impFindVal(aoa,['proposta comercial']),
    ret:_impFindVal(aoa,['ret ou dispensa','ret']),
    emergencia:_impFindVal(aoa,['data de emergencia']),
    distancia:_impFindVal(aoa,['distancia entre o bico','distancia bico']),
    classeSolo:_impFindVal(aoa,['classe de solo']),
    endereco:_impFindVal(aoa,['endereco']),
    bicos:_impFindVal(aoa,['n de bicos','no de bicos','numero de bicos','bicos']),
    altitude:_impFindVal(aoa,['altitude']),
    latitude:_impFindVal(aoa,['latitude']),
    longitude:_impFindVal(aoa,['longitude'])
  };
  var tr=_impTratamentos(aoa);
  var nt=parseInt(f.numTratamentos)||0, erow=_protoLinhaAval(aoa);
  var num=_protoNumerar(tr.rows.map(function(t){ return {n:t._n, linha:t._linha, t:t,
      vazio:t._vazio && !(nt&&t._n<=nt) && !_protoTemNota(aoa,erow,t._n,t._linha)}; }),
    function(){ return {produto:'',dose:'',volume:'',ia:'',conc:'',concIa:'',adj:'',_numApl:'',_intervalo:''}; });
  var trats=num.lista.map(function(x){ return x.t; });
  if(!trats.length && tr.rows.length) trats=tr.rows; /* template em branco: mantém os numerados */
  var warnings=num.avisos.slice();
  try{ var _pg=parseStudyProtocolRows(aoa); if(_pg.avisoGrade) warnings.push(_pg.avisoGrade);
    _pg.avisos.forEach(function(x){ if(/^(Datas? que não|Avaliação sem data)/.test(x)) warnings.push(x); }); }catch(e){}
  var semUn=trats.filter(function(t){ return doseSemUnidade(t.dose) && !/^0+([.,]0+)?$/.test(t.dose); }).map(function(t){ return t.id; });
  if(semUn.length) warnings.push('Dose sem unidade na planilha: '+semUn.join(', ')+'. O estudo é criado sem ela. Declare a unidade no cadastro.');
  if(f.delineamento && !_protoDesenho(f.delineamento)) warnings.push('Delineamento não reconhecido: "'+f.delineamento+'". A análise segue como Blocos ao acaso (DBC).');
  if(!tr.header) warnings.push('Não achei a tabela "DESCRIÇÃO DOS TRATAMENTOS" (preciso de uma linha com "Tratamentos" e "Dose").');
  if(nt && trats.length && nt!==trats.length) warnings.push('Planilha diz '+nt+' tratamentos, mas li '+trats.length+'.');
  if(!f.codigo) warnings.push('Não achei o "Número de Estudo".');
  return { fields:f, tratamentos:trats, warnings:warnings };
}
var _impParsed=null, _impQid='';
/* A porta deste painel ficava na Central de ensaios, que saiu na limpeza 2/3;
   desde então ele não abria por nenhum botão (uso 7). Voltou como "PLANILHA",
   ao lado do "+ ADICIONAR" da quadra, já com a quadra escolhida. */
function openImportProtocolo(qid){
  _impQid=(typeof qid==='string'&&data&&data[qid])?qid:'';
  if(typeof closeMainMenu==='function') closeMainMenu();
  _impParsed=null; _calcCss();
  var ov=document.getElementById('impOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='impOvl'; ov.className='calc-ovl'; ov.onclick=function(e){ if(e.target===ov) closeImport(); }; document.body.appendChild(ov); }
  ov.style.display='flex';
  ov.innerHTML='<div class="calc-box">'+
    '<div class="calc-top"><div class="calc-title">Importar protocolo (planilha)</div><button class="calc-x" onclick="closeImport()" aria-label="Fechar">×</button></div>'+
    '<div class="calc-sub">Cole as células copiadas do Excel <b>ou</b> escolha o arquivo. Leio o que der; o resto você ajusta. A planilha é a fonte do protocolo.</div>'+
    '<input type="file" id="impFile" accept=".xls,.xlsx,.csv" class="calc-inp" style="padding:7px" onchange="_impFromFile(this)">'+
    '<textarea id="impText" class="calc-inp" rows="5" placeholder="…ou cole aqui as células copiadas da planilha (Ctrl+V)" style="margin-top:8px;font:12px ui-monospace,Menlo,monospace" oninput="_impTextChanged()"></textarea>'+
    '<div class="calc-actions" style="margin-top:8px"><button class="calc-copy" onclick="_impAnalyze()">Analisar planilha</button></div>'+
    '<div id="impPreview"></div>'+
  '</div>';
}
function closeImport(){ var ov=document.getElementById('impOvl'); if(ov) ov.style.display='none'; }
function _impTextChanged(){ /* placeholder p/ futura pré-análise ao vivo */ }
function _impFromFile(input){
  var file=input&&input.files&&input.files[0]; if(!file) return;
  _libXLSX().then(function(){ _impLerArquivo(file); },function(err){ alert(err.message); });
}
function _impLerArquivo(file){
  var fr=new FileReader();
  fr.onload=function(e){
    try{
      /* CSV: o texto é decodificado aqui. Lido como bytes, um CSV em UTF-8 perdia
         os acentos ("NÃºmero de Estudo") e os campos com acento não eram achados
         (uso 7). Excel no Brasil salva CSV em Windows-1252: é o recuo. */
      var u8=new Uint8Array(e.target.result), wb;
      if(/\.csv$/i.test(file.name||'') && typeof TextDecoder==='function'){
        var txt; try{ txt=new TextDecoder('utf-8',{fatal:true}).decode(u8); }catch(_e){ txt=new TextDecoder('windows-1252').decode(u8); }
        txt=txt.replace(/^\uFEFF/,'');
        var _l1=(txt.split('\n')[0]||''), _sep=(_l1.split(';').length>_l1.split(',').length)?';':',';
        /* raw: o SheetJS lê CSV como inglês (0,5 vira 5; 05/12 vira 12/05). Cru, cada
           célula chega como texto, igual ao colar (revisão do código 26/12). */
        wb=XLSX.read(txt,{type:'string',FS:_sep,raw:true});
      } else wb=XLSX.read(u8,{type:'array'});
      var ws=wb.Sheets[wb.SheetNames[0]];
      var aoa=XLSX.utils.sheet_to_json(ws,{header:1,blankrows:false,defval:''});
      _impRun(aoa);
    }catch(err){ alert('Não foi possível ler o arquivo: '+(err.message||err)); }
  };
  fr.readAsArrayBuffer(file);
}
function _impAnalyze(){
  var txt=(document.getElementById('impText')||{}).value||'';
  if(!txt.trim()){ alert('Cole as células da planilha ou escolha um arquivo.'); return; }
  _impRun(_impAoaFromText(txt));
}
var _impRawAoa=null;
function _impRun(aoa){
  _impRawAoa=aoa;
  _impParsed=_importParse(aoa);
  var box=document.getElementById('impPreview'); if(!box) return;
  var f=_impParsed.fields, tr=_impParsed.tratamentos;
  var qopts=_calcAllStudies?'' :''; /* placeholder */
  var quadrasHtml=Object.keys(data||{}).filter(function(q){return q.indexOf('__')!==0;}).map(function(q){ return '<option value="'+esc(q)+'">'+esc(quadraNome(q))+'</option>'; }).join('');
  var rowf=function(k,v){ return '<div class="calc-kv" style="grid-template-columns:130px 1fr"><span>'+k+'</span><b>'+esc(v||'—')+'</b></div>'; };
  var h='<div style="margin-top:10px;border-top:1px solid var(--border,#26322b);padding-top:10px">';
  if(_impParsed.warnings.length) h+='<div class="calc-warn" style="margin-bottom:8px">⚠ '+_impParsed.warnings.map(esc).join('<br>⚠ ')+'</div>';
  h+=rowf('Código', f.codigo)+rowf('Objetivo', f.objetivo)+rowf('Cultura', f.cultura+(f.cultivar?(' · '+f.cultivar):''))+
     rowf('Data início', f.dataInicio)+rowf('Repetições', f.numRepeticoes)+rowf('Delineamento', f.delineamento)+
     rowf('Volume calda', f.volume)+rowf('Tamanho parcela', f.parcela)+rowf('Alvo', f.alvo)+rowf('Município/UF', [f.municipio,f.uf].filter(Boolean).join('/'));
  h+='<div class="calc-sub" style="margin-top:8px"><b>'+tr.length+' '+_nP(tr.length,'tratamento','tratamentos')+':</b> '+esc(tr.slice(0,8).map(function(t){return t.id+(t.produto?(' '+t.produto):'')+(t.dose?(' '+t.dose):'');}).join(' | ')||'—')+'</div>';
  h+='<div class="calc-grid" style="margin-top:10px"><div class="calc-f full"><span class="calc-lab">Quadra de destino</span><select id="impQuadra" class="calc-sel"><option value="">— nova quadra (digite o nome) —</option>'+quadrasHtml+'</select></div>'+
     '<div class="calc-f full"><span class="calc-lab">Nome da nova quadra (se não escolheu acima)</span><input id="impNovaQuadra" class="calc-inp" placeholder="ex.: '+esc(f.quadra||'A1')+'" value="'+esc(f.quadra||'')+'"></div></div>';
  h+='<div class="calc-actions"><button class="calc-copy" onclick="_impCriar()">✓ Criar estudo</button><button class="calc-close" onclick="closeImport()">Cancelar</button></div>';
  h+='</div>';
  box.innerHTML=h;
  if(_impQid){ var _sq=document.getElementById('impQuadra'); if(_sq) _sq.value=_impQid; }
}
function _impCriar(){
  if(!_impParsed){ alert('Analise a planilha primeiro.'); return; }
  var f=_impParsed.fields, tr=_impParsed.tratamentos;
  /* Sem tratamento lido, o estudo nascia vazio e o aviso só vinha depois (uso 7). */
  if(!tr.length){ alert('Não li nenhum tratamento da planilha, então o estudo não foi criado. Confira se há uma linha de cabeçalho com "Tratamentos" e "Dose" e, abaixo dela, uma linha por tratamento (T1, T2… ou 1, 2…).'); return; }
  var _rep=f.codigo?codigoDeEstudoRepetido(f.codigo,null):null;
  if(_rep){ alert('O código "'+f.codigo+'" já é de outro estudo, na quadra '+quadraNome(_rep.qid)+'. Troque o código na planilha, ou abra esse estudo e importe nele. Nada foi criado.'); return; }
  var qsel=(document.getElementById('impQuadra')||{}).value||'';
  var novo=((document.getElementById('impNovaQuadra')||{}).value||'').trim();
  var qid;
  if(qsel){ qid=qsel; }
  else {
    if(!novo){ alert('Escolha uma quadra ou digite o nome de uma nova.'); return; }
    try{ ensureLocais(); }catch(e){}
    qid=(typeof uid==='function')?uid():('q'+Date.now());
    data[qid]={ cultura:f.cultura||'', cultivar:f.cultivar||'', plantio:_impDateISO(f.plantio)||'', area:null, culturas:(f.cultura?[{cultura:f.cultura,cultivar:f.cultivar||'',plantio:_impDateISO(f.plantio)||''}]:[]), estudos:[], _ts:_agoraTS() };
    QNOME[qid]=novo; try{ _touchQNome&&_touchQNome(qid); }catch(e){}
    QLOCAL[qid]=(typeof HOME_LOCAL!=='undefined'?HOME_LOCAL:Object.keys(LOCAIS||{})[0])||'iracemapolis'; try{ _touchQLocal&&_touchQLocal(qid); }catch(e){}
    try{ saveQNome(); saveQLocal(); }catch(e){}
  }
  if(!data[qid]) data[qid]={cultura:f.cultura||'',cultivar:f.cultivar||'',plantio:'',area:null,estudos:[]};
  if(!Array.isArray(data[qid].estudos)) data[qid].estudos=[];
  /* monta o estudo */
  var s=(typeof newStudy==='function')?newStudy():{id:(uid?uid():'s'+Date.now()),tratamentos:[],avaliacoes:[],aplicacoes:[],numRepeticoes:4};
  s.codigo=f.codigo||s.codigo||'';
  s.descricao=f.objetivo||'';
  s.dataInicio=_impDateISO(f.dataInicio)||'';
  /* O protocolo descreve o estudo, não apenas a quadra. Guardar este retrato
     evita que uma troca posterior de cultura na área reescreva o histórico. */
  s.cultura=f.cultura||s.cultura||'';
  s.variedade=f.cultivar||s.variedade||'';
  s.plantio=_impDateISO(f.plantio)||s.plantio||'';
  var nr=parseInt(f.numRepeticoes); if(nr>0) s.numRepeticoes=nr;
  s.delineamento=f.delineamento||'DBC';
  if(f.alvo){
    /* "Percevejo-marrom (Euschistus heros)": o nome científico tem campo próprio
       (sai em itálico nas figuras). */
    var _mA=String(f.alvo).match(/^(.+?)\s*\(\s*([A-Z][a-z]+(?:\s+[a-z][a-z.-]+){1,2})\s*\)\s*$/);
    if(_mA){ s.alvo=_mA[1].trim(); if(!s.alvoSci) s.alvoSci=_mA[2]; } else s.alvo=f.alvo;
  }
  s.tratamentos=tr.map(function(t){ return { id:t.id, produto:t.produto||'', dose:t.dose||'', volume:t.volume||f.volume||'',
    ingredienteAtivo:t.ia||'', concentracao:t.conc||'', concentracaoAtivo:t.concIa||'', adjuvante:t.adj||'',
    obs:'', testemunha:/testemunha|controle|check/i.test(t.produto||'') }; });
  _protoDosePpm(s);
  var na=tr.map(function(t){return parseInt(t._numApl);}).filter(function(x){return x>0;}); if(na.length) s.numAplicacoes=Math.max.apply(null,na);
  var iv=tr.map(function(t){return parseInt(t._intervalo);}).filter(function(x){return x>0;}); if(iv.length) s.intervaloDias=iv[0];
  /* GRADE DE AVALIAÇÕES (a/b/c/d) + PROGRAMAÇÃO + CLIMA: reaproveita o conteúdo colado/arquivo
     com o parser canônico, pra o estudo novo já nascer com a planilha inteira (não só cabeçalho+tratamentos). */
  var rel={}, avDes=[];
  try{
    if(_impRawAoa){
      var rich=parseStudyProtocolRows(_impRawAoa, (f.codigo?('protocolo '+f.codigo):'planilha modelo'));
      if(rich){
        if(rich.avaliacoes&&rich.avaliacoes.length) s.avaliacoes=_mergeProtocolAvaliacoes(s.avaliacoes||[],rich.avaliacoes,rel);
        if(rich.clima&&rich.clima.length) s.aplicacoes=_mergeProtocolClima(s.aplicacoes||[],rich.clima);
        if(rich.numAplicacoes && !(s.numAplicacoes>0)) s.numAplicacoes=rich.numAplicacoes;
        if(rich.intervaloDias!=null && !(s.intervaloDias>0)) s.intervaloDias=rich.intervaloDias;
      }
    }
  }catch(e){ console.warn('Enriquecimento do protocolo (grade/clima) falhou:', e); }
  /* PROTOCOLO COMPLETO (round-trip: a planilha é o início e o fim) — nomes que o downloadStudyWorkbook lê */
  var _pi=function(v){ return _impDateISO(v)||v||''; };
  s.protocolo={ proposta:f.proposta||'', ret:f.ret||'', cultivar:f.cultivar||'', equipamento:f.equipamento||'',
    diretor:f.diretor||'', plantio:_pi(f.plantio), pressao:f.pressao||'', municipio:f.municipio||'', tecnico:f.tecnico||'',
    emergencia:_pi(f.emergencia), volumeCalda:f.volume||'', uf:f.uf||'', cultura:f.cultura||'', espacamento:f.espacamento||'',
    ponta:f.ponta||'', latitude:f.latitude||'', alvo:f.alvo||'', tamanhoParcela:f.parcela||'', bicos:f.bicos||'',
    longitude:f.longitude||'', populacao:f.populacao||'', distanciaBico:f.distancia||'', altitude:f.altitude||'',
    termino:_pi(f.dataTermino), quadra:f.quadra||'', delineamento:f.delineamento||'', estacao:f.estacao||'',
    adjuvante:f.adjuvante||'', endereco:f.endereco||'', classeSolo:f.classeSolo||'' };
  avDes=_protoAplicarDesenho(s,f.delineamento,isQuadraLab(qid));
  try{ s.protocoloOrigem={ arquivo:'modelo-protocolo', importadoEm:new Date().toISOString(), campos:JSON.parse(JSON.stringify(f)) }; }catch(e){}
  try{ if(typeof logStudyAuditInObject==='function') logStudyAuditInObject(s, 'Protocolo importado da planilha', (s.codigo||'(sem código)')+' · '+s.tratamentos.length+' '+_nP(s.tratamentos.length,'tratamento','tratamentos')+'', {origem:'planilha-modelo'}); _protoTrilhaNotas(s,rel,''); }catch(e){}
  s._ts=_agoraTS(s._ts);
  data[qid].estudos.push(s);
  /* cultura na quadra, se vazia */
  if(f.cultura && !data[qid].cultura){ data[qid].cultura=f.cultura; if(f.cultivar) data[qid].cultivar=f.cultivar; data[qid]._ts=_agoraTS(data[qid]._ts); }
  save();
  try{ render&&render(); renderLeg&&renderLeg(); updateAgendaBadge&&updateAgendaBadge(); }catch(e){}
  closeImport();
  if(typeof openStudyDetail==='function') openStudyDetail(qid, s.id);
  setTimeout(function(){ var _m='Estudo "'+(s.codigo||s.id)+'" criado com '+s.tratamentos.length+' '+_nP(s.tratamentos.length,'tratamento','tratamentos')+'. Ajuste o que faltar (geometria da quadra, datas de avaliação) por aqui.'+(avDes.length?('\n\n• '+avDes.join('\n• ')):''); if(typeof _avisoApp==='function') _avisoApp('Protocolo importado',_m); else alert(_m); }, 120);
}
