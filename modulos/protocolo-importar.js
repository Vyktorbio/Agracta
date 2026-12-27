/* AGRACTA — PROTOCOLO INTELIGENTE: PLANILHA VIRA ESTUDO
 *
 * Tirado do app.js na versão 509, sem mudar o corpo de nenhuma função.
 * Aqui mora a leitura do protocolo (modelo.xls ou texto colado do Excel e
 * do Sheets, respeitando aspas com TAB e quebra de linha): números, datas,
 * o calendário a partir da data e do intervalo, os títulos das variáveis,
 * o clima, a mescla com avaliações e clima já existentes, e aplicar o
 * protocolo no estudo aberto.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho nem a nuvem.
 */
/* ===== Protocolo inteligente: modelo.xls -> estudo Agracta =====
   Aceita arquivo .xls/.xlsx ou a grade copiada do Excel/Sheets. O parser lê
   rótulos, tratamentos, programação e também avaliações já preenchidas. */
function _protoNorm(v){
  return String(v==null?'':v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
}
function _protoEmpty(v){ return v==null || String(v).trim()===''; }
function _protoNum(v){
  if(typeof v==='number' && isFinite(v)) return v;
  /* Milhar só quando não começa por zero: "1.500" é mil e quinhentos, "0.125" é decimal. */
  var s=String(v==null?'':v).trim().replace(/\s/g,'').replace(/^(\D*[1-9]\d{0,2}(?:\.\d{3})+)(?=,|[^\d.]|$)/,function(n){ return n.replace(/\.(?=\d)/g,''); }).replace(',','.');
  var n=parseFloat(s.replace(/[^\d.+-]/g,'')); return isFinite(n)?n:null;
}
/* Número de célula como texto do app: 0.125 vira "0,125". Com ponto, "1.125"
   seria lido como milhar na dose. */
function _protoCelula(v){ return typeof v==='number'?String(v).replace('.',','):String(v==null?'':v).trim(); }
/* Nota colada como "1.234,5" é 1234,5; com o ponto ela virava 1,234 na conta. */
function _protoNota(v){ return (typeof v==='string' && /^\s*[+-]?[1-9]\d{0,2}(?:\.\d{3})+,\d+\s*$/.test(v))?_protoNum(v):v; }
/* Dia que existe no calendário: 31/02 e 12/25 (mês 25) entravam como data. */
function _protoDiaReal(iso){
  var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||''); if(!m) return '';
  var d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
  return (d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3])?iso:'';
}
/* As datas escritas na planilha que não existem, para o aviso. */
function _protoDatasRuins(rows){
  var out=[];
  (rows||[]).slice(0,80).forEach(function(r){ (r||[]).forEach(function(c){
    var s=String(c==null?'':c).trim();
    if(/^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}$/.test(s) && !_protoIso(s) && out.indexOf(s)<0) out.push(s);
  }); });
  return out;
}
function _protoIso(v){
  if(v instanceof Date && !isNaN(v)) return v.toISOString().slice(0,10);
  if(typeof v==='number' && v>20000 && v<90000){ var d0=new Date(Date.UTC(1899,11,30)+Math.round(v)*86400000); return d0.toISOString().slice(0,10); }
  var s=String(v==null?'':v).trim(), m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if(m){ var y=+m[3]; if(y<100)y+=2000; return _protoDiaReal(String(y).padStart(4,'0')+'-'+String(+m[2]).padStart(2,'0')+'-'+String(+m[1]).padStart(2,'0')); }
  if(/^\d{4}-\d{2}-\d{2}/.test(s)) return _protoDiaReal(s.slice(0,10));
  return '';
}
function _protoAddDays(iso,n){ if(!iso)return ''; var d=new Date(iso+'T12:00:00'); if(isNaN(d))return ''; d.setDate(d.getDate()+(parseInt(n)||0)); return d.toISOString().slice(0,10); }
/* Parser de área-de-transferência (Excel/Sheets): respeita campos entre aspas com TAB e
   QUEBRA DE LINHA internos (cabeçalhos multilinha tipo "Concentração\n(g/kg)"). Um split('\n')
   ingênuo quebrava esses campos em duas linhas e desalinhava a tabela inteira. */
function _clipToAoa(text){
  text=String(text==null?'':text).replace(/\r\n/g,'\n').replace(/\r/g,'\n');
  var rows=[], row=[], field='', inQ=false, started=false, i=0, n=text.length;
  function endField(){ row.push(field); field=''; started=false; }
  function endRow(){ endField(); rows.push(row); row=[]; }
  while(i<n){ var ch=text[i];
    if(inQ){
      if(ch==='"'){ if(text[i+1]==='"'){ field+='"'; i+=2; continue; } inQ=false; i++; continue; }
      field+=ch; i++; continue;
    }
    if(ch==='"' && !started){ inQ=true; started=true; i++; continue; }
    if(ch==='\t'){ endField(); i++; continue; }
    if(ch==='\n'){ endRow(); i++; continue; }
    field+=ch; started=true; i++;
  }
  if(started||field!==''||row.length){ endRow(); }
  return rows;
}
function _protoRowsText(text){ return _clipToAoa(text); }
/* A célula é outro rótulo do modelo, e não o valor do campo da esquerda. */
function _protoEhRotulo(v){
  return /:\s*$/.test(String(v==null?'':v)) ||
    /^(tamanho da parcela|delin[ei]amento estat|dados climaticos|aplicacao$|data d[ae] aplicacao|horario (inicial|final)|t\s*.?\s*c (inicial|final)|ur \(%\)|vento \(|nebulosidade|estadio fenologico)/.test(_protoNorm(v));
}
function _protoValue(rows,labels){
  labels=labels.map(_protoNorm);
  for(var r=0;r<rows.length;r++) for(var c=0;c<(rows[r]||[]).length;c++){
    var n=_protoNorm(rows[r][c]);
    if(!n)continue;
    for(var i=0;i<labels.length;i++) if(n===labels[i] || n.indexOf(labels[i])===0){
      /* Célula vazia na frente do rótulo: a próxima célula preenchida pode ser
         OUTRO rótulo ("Cultivar:" | "" | "Equipamento:") — esse não é valor. */
      for(var j=c+1;j<Math.min((rows[r]||[]).length,c+4);j++){
        if(_protoEmpty(rows[r][j])) continue;
        if(_protoEhRotulo(rows[r][j])) return '';
        return rows[r][j];
      }
      return '';
    }
  }
  return '';
}
/* "14 DAB" conta da aplicação B; DAT, da primeira; DAE e DAP, da emergência e do
   plantio. A letra só é aplicação até o número de aplicações do estudo: antes o
   T de DAT virava a 20ª aplicação e a avaliação caía meses depois. Sem a data de
   base, não há data. */
function _protoDataDA(n,letra,start,intervalo,base){
  base=base||{}; letra=String(letra||'').toUpperCase(); n=parseInt(n)||0;
  var i=letra.charCodeAt(0)-65, nAp=Math.max(1,parseInt(base.numAplicacoes)||1);
  if(i<nAp) return _protoAddDays(start,i*(parseInt(intervalo)||0)+n);
  if(letra==='T') return _protoAddDays(start,n);
  if(letra==='E') return _protoAddDays(base.emergencia,n);
  if(letra==='P') return _protoAddDays(base.plantio,n);
  return '';
}
function _protoSchedule(rows,start,intervalo,base){
  var txt='', limit=Math.min(rows.length,80);
  for(var r=0;r<limit;r++) for(var c=0;c<(rows[r]||[]).length;c++){
    var s=String(rows[r][c]||''); if(/\b\d+\s*DA[A-Z]\b/i.test(s)) txt+=' '+s;
  }
  var out=[], seen={}, re=/\b(\d+)\s*DA([A-Z])\b/gi, m;
  while((m=re.exec(txt))){
    var d=_protoDataDA(m[1],m[2],start,intervalo,base);
    if(d&&!seen[d]){seen[d]=1;out.push(d);}
  }
  return out.sort();
}
function _protoVariableTitle(title,idx){
  var s=String(title||'').replace(/AVALIA[CÇ][AÃ]O/ig,'').replace(/[—–]/g,'-').replace(/\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g,'').replace(/\b\d+\s*DA[A-Z](?:\s*-\s*[A-Za-z0-9]+)?\b/ig,'').replace(/m[eé]todo de avalia[cç][aã]o/ig,'').replace(/[·:]+/g,' ').replace(/(^|\s)\/+(?=\s|$)/g,' ').replace(/\s*-\s*-\s*/g,' ').replace(/\s+/g,' ').trim().replace(/^[-\s]+|[-\s]+$/g,'');
  if(!s || /^x$/i.test(s) || /-\s*x/i.test(s)) return 'Avaliação '+(idx+1);
  return s.replace(/^[-\s]+|[-\s]+$/g,'') || ('Avaliação '+(idx+1));
}
function _protoDateTitle(title,start,intervalo,fallback,base){
  var s=String(title||''), d=_protoIso((s.match(/\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/)||[])[0]||'');
  if(d)return d;
  var m=s.match(/\b(\d+)\s*DA([A-Z])\b/i);
  if(m){ var dd=_protoDataDA(m[1],m[2],start,intervalo,base); if(dd) return dd; }
  return fallback||'';
}
function _protoClima(rows){
  /* Bloco "Dados climáticos relativos à aplicação": rótulos numa coluna (onde está "Aplicação"),
     uma coluna por aplicação (1..8) à direita. Devolve registros na MESMA forma da aplicação
     do estudo (inicio/fim.clima.temp/umidade/vento, hora, bbch) — fecha o round-trip com o export. */
  var hr=-1, labCol=-1;
  for(var r=0;r<Math.min(rows.length,40)&&hr<0;r++){ var row=rows[r]||[];
    for(var c=10;c<row.length;c++){ if(_protoNorm(row[c])==='aplicacao'){ hr=r; labCol=c; break; } } }
  if(hr<0) return [];
  var appCols=[], hrow=rows[hr]||[];
  for(var c2=labCol+1;c2<hrow.length;c2++){ var n=_protoNum(hrow[c2]); if(n!=null&&n>0&&n<=20) appCols.push({n:Math.round(n),c:c2}); }
  if(!appCols.length) return [];
  function lus(v){ return _protoNorm(v).replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim(); }
  function findRow(labels){
    var L=labels.map(lus);
    for(var rr=hr;rr<Math.min(rows.length,hr+40);rr++){ var v=lus((rows[rr]||[])[labCol]);
      if(!v)continue; for(var i=0;i<L.length;i++) if(v===L[i]||v.indexOf(L[i])===0) return rr; }
    return -1;
  }
  var R={ data:findRow(['data da aplicacao','data de aplicacao']), hIni:findRow(['horario inicial']), hFim:findRow(['horario final']),
    tIni:findRow(['t c inicial','temperatura inicial']), tFim:findRow(['t c final','temperatura final']),
    urIni:findRow(['ur inicial','umidade inicial']), urFim:findRow(['ur final','umidade final']),
    vIni:findRow(['vento km h inicial','vento inicial']), vFim:findRow(['vento km h final','vento final']),
    neb:findRow(['nebulosidade']), bbch:findRow(['estadio fenologico','estadio']) };
  function cell(ri,col){ if(ri<0)return ''; var v=(rows[ri]||[])[col]; return _protoEmpty(v)?'':v; }
  var out=[];
  appCols.forEach(function(ac){
    var rec={ aplicacao:ac.n, data:_protoIso(cell(R.data,ac.c))||'', bbch:String(cell(R.bbch,ac.c)||'').trim(),
      inicio:{ hora:String(cell(R.hIni,ac.c)||'').trim(), clima:{ temp:_protoNum(cell(R.tIni,ac.c)), umidade:_protoNum(cell(R.urIni,ac.c)), vento:_protoNum(cell(R.vIni,ac.c)) } },
      fim:{ hora:String(cell(R.hFim,ac.c)||'').trim(), clima:{ temp:_protoNum(cell(R.tFim,ac.c)), umidade:_protoNum(cell(R.urFim,ac.c)), vento:_protoNum(cell(R.vFim,ac.c)) } },
      nebulosidade:_protoNum(cell(R.neb,ac.c)) };
    var temNum=[rec.inicio.clima.temp,rec.inicio.clima.umidade,rec.inicio.clima.vento,rec.fim.clima.temp,rec.fim.clima.umidade,rec.fim.clima.vento,rec.nebulosidade].some(function(x){return x!=null;});
    if(rec.data||rec.bbch||rec.inicio.hora||rec.fim.hora||temNum) out.push(rec);
  });
  return out;
}
/* "Dose (L/ha)" diz a unidade; "Dose (g/ha) (ml/ha)", do modelo da casa, não diz
   qual das duas: a dose fica sem unidade, e a pessoa declara. */
function _protoDoseUnidade(cab){
  var us=String(cab||'').match(/\(([^)]+)\)/g)||[], u=us.length===1?us[0].slice(1,-1).trim():'';
  return (/\sou\s|[,;]/i.test(u) || (u.match(/\/\s*ha/gi)||[]).length>1)?'':u;
}
function _protoDose(v,un){
  var d=_protoCelula(v);
  return (un && /^\d+(?:[.,]\d+)*$/.test(d))?d+' '+un:d;
}
/* Todas as doses em ppm: a definição da dose do estudo é ppm. */
function _protoDosePpm(s){
  var ts=(s.tratamentos||[]).filter(function(t){ return String(t.dose||'').trim(); });
  if(!ts.length || !ts.every(function(t){ return /^[\d.,]+\s*ppm$/i.test(String(t.dose).trim()); })) return;
  s.doseModo='ppm'; ts.forEach(function(t){ t.dose=String(t.dose).replace(/\s*ppm\s*$/i,'').trim(); });
}
/* Linha vazia no meio da tabela: a seguinte continua a numeração. */
function _protoLinhaPulada(rows,r,col,ultimo){
  if(!(ultimo>0) || (rows[r]||[]).slice(0,10).some(function(v){ return !_protoEmpty(v); })) return false;
  var m=String(((rows[r+1]||[])[col])==null?'':(rows[r+1]||[])[col]).trim().match(/^t?\s*(\d+)$/i);
  return !!m && parseInt(m[1])>ultimo;
}
/* Linha da tabela de tratamentos (0 = a primeira) -> linha da grade de notas. O
   número da coluna "Trat." manda; sem ele, vale a mesma posição da tabela. */
function _protoLinhaGrade(rows,erow,n,linha){
  var c0=11, achou=-1, vezes=0, total=0;
  for(var r=erow+2;r<rows.length;r++){
    var m=String(((rows[r]||[])[c0])==null?'':(rows[r]||[])[c0]).trim().match(/^t?\s*(\d+)$/i); if(!m) break;
    total++; if(parseInt(m[1])===n){ vezes++; if(achou<0) achou=r; }
  }
  return (total && vezes===1)?achou:erow+2+linha;
}
function _protoLinhaAval(rows){
  for(var er=0;er<Math.min(rows.length,80);er++)
    for(var ec=11;ec<(rows[er]||[]).length;ec++) if(_protoNorm(rows[er][ec]).indexOf('avaliacao')===0) return er;
  return -1;
}
/* A grade vem em blocos: Trat | a b c d | média | E% | letra. O modelo tem 21
   blocos de 4 repetições; a cópia do app alarga o bloco quando há mais (a, b, c,
   d, e, f). A largura sai do cabeçalho, não de um número fixo: com 6 repetições,
   a média e a E% entravam como nota de outra avaliação. */
function _protoBlocos(rows,erow){
  var h=(rows[erow+1]||[]), t=(rows[erow]||[]), c0=11, reps=0;
  while(_protoNorm(h[c0+1+reps])===String.fromCharCode(97+reps)) reps++;
  if(reps<4) reps=4;
  var larg=reps+4, n=21;
  for(var c=c0;c<Math.max(t.length,h.length);c+=larg) if(!_protoEmpty(t[c])) n=Math.max(n,Math.floor((c-c0)/larg)+1);
  return {n:n, reps:reps, larg:larg};
}
/* Nota da planilha pela mesma leitura da grade: texto ("NA", "-"), negativo e
   porcentagem acima de 100 não são nota. null = recusada. */
function _protoNotaLida(raw,variavel){
  var v=_protoNota(raw), n;
  if(typeof v==='number') n=v;
  else { var l=_avLerDigitado(v,false,[String(v).trim()]); if(l.erro||l.vazio) return null; n=l.n; }
  if(!isFinite(n)||n<0||(n>100&&_avEhPercentual(variavel)&&_avTetoPct(variavel))) return null;
  return v;
}
/* A linha tem alguma nota diferente de zero? O modelo em branco vem com zeros. */
function _protoTemNota(rows,erow,n,linha){ return erow>=0 && _protoNotasLinha(rows[_protoLinhaGrade(rows,erow,n,linha)],_protoBlocos(rows,erow)); }
function _protoNotasLinha(row,blc){
  row=row||[];
  for(var b=0;b<blc.n;b++) for(var rp=1;rp<=blc.reps;rp++){ var x=_protoNum(row[11+b*blc.larg+rp]); if(x!=null && Math.abs(x)>1e-12) return true; }
  return false;
}
/* O NÚMERO DA PLANILHA É O DO TRATAMENTO. Renumerar por ordem punha as notas do
   4 no T3 quando faltava o 3, e a testemunha com "-" sumia. Linha numerada sem
   produto no meio da tabela fica, com aviso; no fim, é linha do modelo não usada.
   Entra [{n, linha, vazio, t}] e sai na ordem, com o id em t.id. */
function _protoNumerar(ls,novo){
  var avisos=[], out=ls.slice(), visto={}, repete=false;
  if(!out.some(function(x){ return !x.vazio; })) return {lista:[], avisos:avisos};
  while(out[out.length-1].vazio) out.pop();
  var max=0; out.forEach(function(x){ if(visto[x.n]||!(x.n>0)) repete=true; visto[x.n]=1; max=Math.max(max,x.n); });
  if(repete || max>2*out.length){
    out.forEach(function(x,i){ x.t.id='T'+(i+1); });
    avisos.push('Numeração dos tratamentos repetida ou com saltos. Ficaram T1 a T'+out.length+', na ordem das linhas. Confira.');
  } else {
    for(var g=1;g<=max;g++) if(!visto[g]) out.push({n:g, linha:-1, vazio:true, t:novo(g)});
    out.sort(function(a,b){ return a.n-b.n; });
    out.forEach(function(x){ x.t.id='T'+x.n; });
  }
  var sem=out.filter(function(x){ return x.vazio || !String(x.t.produto||'').trim(); }).map(function(x){ return x.t.id; });
  if(sem.length) avisos.push(_nP(sem.length,'Tratamento','Tratamentos')+' sem produto na planilha: '+sem.join(', ')+'. Confira antes de usar.');
  return {lista:out, avisos:avisos};
}
/* O delineamento escrito na planilha, na chave que a análise usa. '' = não veio
   ou não foi reconhecido. */
function _protoDesenho(v){
  var n=_protoNorm(v);
  if(/subdividid|split.?plot/.test(n)) return 'subdividida';
  if(/\bdql\b|quadrado latino|latin square/.test(n)) return 'dql';
  if(/\bdic\b|inteiramente (casualizad|ao acaso)|completely random/.test(n)) return 'dic';
  if(/\bfaixas?\b|\bstrips?\b/.test(n)) return 'faixas';
  if(/\bdbc\b|\bblocos?\b|\brcbd?\b|complete block/.test(n)) return 'dbc';
  return '';
}
/* Põe no estudo o delineamento lido. Quadrado latino e subdividida com nota já
   têm ordem no campo, e a planilha não a traz: sortear agora inventaria a
   coluna de cada parcela. Fica marcada como faltando até a pessoa colar. */
function _protoAplicarDesenho(s,texto,lab){
  var d=_protoDesenho(texto), avisos=[];
  if(!String(texto||'').trim()) return avisos;
  if(!d){ d=s.desenho||'dbc'; avisos.push('Delineamento não reconhecido: "'+String(texto).trim()+'". A análise segue como '+rotuloDelineamento(d)+'.'); }
  else if(lab && d!=='dic') d='dbc';
  s.desenho=d;
  if(d==='dql'||d==='subdividida'){
    s.randomizado=true;
    var comNota=(s.avaliacoes||[]).some(function(a){ return a&&a.notas&&Object.keys(a.notas).length; });
    var ord=(s.randomizacao&&s.randomizacao.ordem)||[], tem=ord.length && (d!=='dql' || ord.every(function(p){ return p&&p.colQL; }));
    if(comNota && !tem){
      if(d==='dql') normalizeStudy(s);
      s.randomizacao=_rzSemCroqui(s);
    }
    if(d==='dql' && comNota && !tem) avisos.push('Quadrado latino: a planilha não traz a ordem das parcelas. Cole em Randomização a ordem do campo para liberar a análise.');
    if(d==='subdividida' && delineamentoPendencia(s)) avisos.push('Parcelas subdivididas: informe os níveis dos dois fatores em cada tratamento para liberar a análise.');
  }
  return avisos;
}
function parseStudyProtocolRows(rows,nomeArquivo){
  rows=(rows||[]).map(function(r){return Array.isArray(r)?r:[];});
  var meta={
    status:_protoValue(rows,['status do estudo']), objetivo:_protoValue(rows,['objetivo do estudo']),
    proposta:_protoValue(rows,['proposta comercial']), ret:_protoValue(rows,['ret ou dispensa']),
    cultivar:_protoValue(rows,['cultivar']), equipamento:_protoValue(rows,['equipamento']),
    codigo:_protoValue(rows,['numero de estudo','número de estudo']), diretor:_protoValue(rows,['diretor de estudo']),
    plantio:_protoIso(_protoValue(rows,['data de plantio','data de planito'])), pressao:_protoValue(rows,['pressao de trabalho']),
    municipio:_protoValue(rows,['municipio']), tecnico:_protoValue(rows,['tecnico de campo']),
    emergencia:_protoIso(_protoValue(rows,['data de emergencia'])), volumeCalda:_protoValue(rows,['volume de calda']),
    uf:_protoValue(rows,['uf']), cultura:_protoValue(rows,['cultura']), espacamento:_protoValue(rows,['espacamento de plantio']),
    ponta:_protoValue(rows,['ponta de pulverizacao']), latitude:_protoValue(rows,['latitude']), alvo:_protoValue(rows,['alvo']),
    tamanhoParcela:_protoValue(rows,['tamanho da parcela']), bicos:_protoValue(rows,['n° de bicos','n de bicos']),
    longitude:_protoValue(rows,['longitude']), inicio:_protoIso(_protoValue(rows,['data de inicio (1a aplicacao)','data de início (1ª aplicação)'])),
    populacao:_protoValue(rows,['populacao']), distanciaBico:_protoValue(rows,['distancia entre o bico','distancia bico-cultura']),
    altitude:_protoValue(rows,['altitude']), termino:_protoIso(_protoValue(rows,['data de termino'])),
    quadra:_protoValue(rows,['quadra']), delineamento:_protoValue(rows,['delineamento estatistico','deliniamento estatistico']),
    estacao:_protoValue(rows,['estacao experimental']), numTrat:_protoNum(_protoValue(rows,['numero de tratamentos'])),
    adjuvante:_protoValue(rows,['adjuvante utilizado']), endereco:_protoValue(rows,['endereco']),
    repeticoes:_protoNum(_protoValue(rows,['numero de repeticoes'])), classeSolo:_protoValue(rows,['classe de solo'])
  };
  var hrow=-1;
  for(var r=0;r<rows.length;r++){
    var nr=(rows[r]||[]).slice(0,12).map(_protoNorm);
    if(nr.some(function(x){return x==='tratamentos';}) && nr.some(function(x){return x.indexOf('dose')===0;})){hrow=r;break;}
  }
  var trats=[], linhas=[], avisos=[], avisoGrade='', ultN=0, erow=_protoLinhaAval(rows), maxTrat=Math.max(0,parseInt(meta.numTrat)||0), numAp=null, intAp=null;
  if(hrow>=0){
    var doseUn=_protoDoseUnidade((rows[hrow]||[])[4]);
    for(var rr=hrow+1;rr<Math.min(rows.length,hrow+80);rr++){
      var row=rows[rr]||[], n=parseInt(_protoNum(row[0]));
      if(!(n>0)){ if(_protoLinhaPulada(rows,rr,0,ultN))continue; break; }
      ultN=n;
      var tem=row.slice(1,10).some(function(v){return !_protoEmpty(v);}), lin=rr-hrow-1;
      var prod=/^\s*[-–—]\s*$/.test(String(row[1]||''))?'':String(row[1]||'').trim(), testemunha=/testemunha|controle|check/i.test(prod);
      linhas.push({n:n,linha:lin,vazio:!tem&&!(maxTrat&&n<=maxTrat)&&!_protoTemNota(rows,erow,n,lin),semDado:!tem,
        t:{id:'T'+n,produto:prod.replace(/\s*\((testemunha|controle|check)\)\s*/ig,'').trim(),
        ingredienteAtivo:String(row[2]||'').trim(),concentracao:_protoCelula(row[3]||''),dose:_protoDose(row[4]||'',doseUn),
        concentracaoAtivo:_protoCelula(row[5]||''),volume:_protoCelula(row[8]||''),adjuvante:String(row[9]||'').trim(),
        testemunha:testemunha,obs:''}});
      if(!tem)continue;
      var _na=_protoNum(row[6]); if(_na!=null&&_na>0&&(numAp==null||_na>numAp))numAp=_na; /* máx. de aplicações entre tratamentos: testemunha (0) não define o estudo */
      var _ia=_protoNum(row[7]); if(_ia!=null&&_ia>0&&intAp==null)intAp=_ia;
    }
    var num=_protoNumerar(linhas,newTratamento);
    linhas=num.lista; avisos=num.avisos; trats=linhas.map(function(x){return x.t;});
  }
  if(!trats.length && maxTrat) for(var ti=1;ti<=maxTrat;ti++)trats.push(newTratamento(ti));
  var numAplicacoes=Math.max(1,parseInt(numAp)||1), intervalo=Math.max(0,parseInt(intAp)||0);
  var baseDA={numAplicacoes:numAplicacoes,plantio:meta.plantio,emergencia:meta.emergencia}, recusadas=[], semData=[];
  var schedule=_protoSchedule(rows,meta.inicio,intervalo,baseDA), avals=[], byDate={};
  schedule.forEach(function(d){ var a={id:'auto_'+d,data:d,tipo:'',bbch:'',obs:'',variaveis:[],tipos:{},notas:{},auto:true,_ts:_agoraTS()}; avals.push(a);byDate[d]=a; }); /* _ts: lápide de exclusão antiga não engole a avaliação importada agora */
  if(erow>=0){
    /* Cada tratamento lê a sua linha da grade: a posição na lista não serve
       quando a tabela pula um número. Sem produto e só com zero, é modelo em branco. */
    var lg=trats.map(function(t,i){ var x=linhas[i]; if(!x) return erow+2+i;
      return (x.linha<0 || (x.semDado && !_protoTemNota(rows,erow,x.n,x.linha)))?-1:_protoLinhaGrade(rows,erow,x.n,x.linha); });
    /* Linha da grade com nota e sem tratamento correspondente: não entra calada. */
    var sobra=[], fimG=Math.min(rows.length,erow+2+trats.length+6);
    for(var rg=erow+2;rg<fimG;rg++) if(lg.indexOf(rg)<0 && _protoNotasLinha(rows[rg],_protoBlocos(rows,erow))) sobra.push(rg-erow-1);
    if(sobra.length) avisoGrade='Há notas em linha sem tratamento na planilha ('+_nP(sobra.length,'linha ','linhas ')+sobra.join(', ')+' da grade). Não entraram.';
    var blc=_protoBlocos(rows,erow);
    for(var b=0;b<blc.n;b++){
      var c0=11+b*blc.larg, title=(rows[erow]||[])[c0], vals=[], hasNonZero=false, hasAny=false;
      for(var tix=0;tix<trats.length;tix++) for(var rp=1;rp<=blc.reps;rp++){
        var raw=(rows[lg[tix]]||[])[c0+rp]; vals.push(raw);
        if(!_protoEmpty(raw)){hasAny=true;var nn=_protoNum(raw);if(nn!=null&&Math.abs(nn)>1e-12)hasNonZero=true;}
      }
      var customTitle=title && !/x daa-x|m[eé]todo de avalia[cç][aã]o\s*-\s*x/i.test(String(title));
      if(!hasAny || (!hasNonZero&&!customTitle))continue;
      var date=_protoDateTitle(title,meta.inicio,intervalo,schedule[b]||'',baseDA), variable=_protoVariableTitle(title,b);
      if(!date){ date=_protoAddDays(meta.inicio,b*7); semData.push(variable+' ('+((typeof isoToBR==='function'&&isoToBR(date))||date||'sem data')+')'); }
      var av=byDate[date]; if(!av){av={id:'xls_'+date,data:date,tipo:variable,bbch:'',obs:'',variaveis:[],tipos:{},notas:{},auto:false};byDate[date]=av;avals.push(av);}
      if(av.variaveis.indexOf(variable)<0)av.variaveis.push(variable);
      for(var tj=0;tj<trats.length;tj++) for(var rep=1;rep<=blc.reps;rep++){
        var rawv=(rows[lg[tj]]||[])[c0+rep]; if(_protoEmpty(rawv))continue;
        var key=trats[tj].id+'R'+rep, lida=_protoNotaLida(rawv,variable);
        if(lida===null){ recusadas.push(variable+' '+trats[tj].id+' R'+rep+': "'+String(rawv).trim()+'"'); continue; }
        (av.notas[key]=av.notas[key]||{})[variable]=lida;
      }
    }
  }
  avals.sort(function(a,b){return (a.data||'').localeCompare(b.data||'');});
  var ruins=_protoDatasRuins(rows), lista=function(x){ return x.slice(0,6).join('; ')+(x.length>6?'; e mais '+(x.length-6):''); };
  if(ruins.length) avisos.push(_nP(ruins.length,'Data que não existe','Datas que não existem')+' na planilha: '+lista(ruins)+'. Ficou sem data.');
  if(semData.length) avisos.push('Avaliação sem data na planilha, posta por semana: '+lista(semData)+'. Confira.');
  if(recusadas.length) avisoGrade=(avisoGrade?avisoGrade+' ':'')+_nP(recusadas.length,'Valor que não é nota','Valores que não são nota')+' ('+recusadas.length+'), fora da importação: '+lista(recusadas)+'.';
  return {meta:meta,tratamentos:trats,numAplicacoes:numAplicacoes,intervaloDias:intervalo,
    numRepeticoes:Math.max(1,parseInt(meta.repeticoes)||4),avaliacoes:avals,clima:_protoClima(rows),avisos:avisos.concat(avisoGrade||[]),avisoGrade:avisoGrade,
    origem:{nome:nomeArquivo||'conteúdo colado',importadoEm:new Date().toISOString(),formato:'modelo.xls Agracta'}};
}
/* rel (opcional) recebe o que entrou, para a trilha, e as avaliações assinadas
   que ficaram de fora: nota nova numa avaliação assinada derrubava a assinatura
   sem ninguém ter reaberto. */
function _mergeProtocolAvaliacoes(existing,incoming,rel){
  rel=rel||{}; rel.assinadas=[]; rel.entraram=[]; rel.separadas=[];
  var out=(existing||[]).map(function(a){return JSON.parse(JSON.stringify(a));});
  /* Na mesma data, entra na avaliação que não briga com a planilha. Com nota
     diferente na mesma parcela, vira outra avaliação (_avalBrigam). */
  (incoming||[]).forEach(function(a){
    var naData=a.data?out.filter(function(x){return x.data===a.data;}):[];
    var alvo=naData.filter(function(x){return !_avalBrigam(x,a);})[0]||null, notas={}, vars=[];
    if(!alvo&&naData.some(function(x){return x.carimbo&&(x.carimbo.rubrica||x.carimbo.assinatura);})){ if((a.variaveis||[]).length) rel.assinadas.push(a.data); return; }
    if(alvo){
      notas=JSON.parse(JSON.stringify(alvo.notas||{})); vars=(alvo.variaveis||[]).slice();
      _fundeAval(alvo,a);
    } else { alvo=a; out.push(a); if(naData.length) rel.separadas.push(a.data); }
    var mud=_avDiffCells(notas,alvo.notas||{}).filter(function(m){return m.para!=='';});
    var novas=(alvo.variaveis||[]).filter(function(v){return vars.indexOf(v)<0;});
    if(mud.length||novas.length) rel.entraram.push({avid:alvo.id,data:alvo.data||'',variaveis:novas,mudancas:mud});
  });
  return out.sort(function(a,b){return (a.data||'').localeCompare(b.data||'');});
}
/* Uma linha da trilha por avaliação que recebeu nota ou variável da planilha. */
function _protoTrilhaNotas(s,rel,arquivo){
  ((rel&&rel.entraram)||[]).forEach(function(e){
    var vs={}; e.mudancas.forEach(function(m){vs[m.variavel]=1;}); e.variaveis.forEach(function(v){vs[v]=1;});
    logStudyAuditInObject(s,'Notas importadas da planilha','Avaliação de '+(isoToBR(e.data)||'(sem data)')+': '+e.mudancas.length+' '+_nP(e.mudancas.length,'nota','notas')+
      ' ('+Object.keys(vs).join(', ')+')'+(e.variaveis.length?'. '+_nP(e.variaveis.length,'Variável nova','Variáveis novas')+': '+e.variaveis.join(', '):'')+(arquivo?'. Origem: '+arquivo:'')+'.',
      {avid:e.avid,mudancas:e.mudancas,total_mudancas:e.mudancas.length});
  });
}
function _protoAvisoAssinadas(rel){
  function dias(ds){ return ds.map(function(d){return isoToBR(d)||d;}).join(', '); }
  var as=(rel&&rel.assinadas)||[], sp=(rel&&rel.separadas)||[], av=[];
  if(as.length) av.push(_nP(as.length,'Avaliação assinada não recebeu','Avaliações assinadas não receberam')+' as notas da planilha: '+dias(as)+'. Para importar, reabra a avaliação.');
  if(sp.length) av.push('Nota da planilha diferente da lançada: '+dias(sp)+'. Entrou como outra avaliação da mesma data.');
  return av;
}
function _mergeProtocolClima(existing,clima){
  /* Mescla clima do protocolo nas aplicações do estudo sem clobberar dados já registrados em campo:
     casa por data; se não houver, casa por nº de aplicação importada antes; senão cria registro novo. */
  var out=(existing||[]).map(function(a){return JSON.parse(JSON.stringify(a));});
  function fillClima(dst,src){ dst.clima=dst.clima||{}; ['temp','umidade','vento'].forEach(function(k){ if((dst.clima[k]==null||dst.clima[k]==='')&&src.clima&&src.clima[k]!=null)dst.clima[k]=src.clima[k]; }); if(!dst.hora&&src.hora)dst.hora=src.hora; }
  (clima||[]).forEach(function(c){
    var m=null;
    if(c.data) m=out.find(function(a){return a.data===c.data;});
    if(!m) m=out.find(function(a){return a._fromProtocolo&&a.aplicacao===c.aplicacao;});
    if(m){
      if(!m.data&&c.data)m.data=c.data; if(!m.bbch&&c.bbch)m.bbch=c.bbch;
      m.inicio=m.inicio||{}; fillClima(m.inicio,c.inicio);
      m.fim=m.fim||{}; fillClima(m.fim,c.fim);
      if(m.nebulosidade==null&&c.nebulosidade!=null)m.nebulosidade=c.nebulosidade;
    } else {
      out.push({ id:(typeof uid==='function'?uid():'apl_'+c.aplicacao+'_'+Date.now()), data:c.data||'', bbch:c.bbch||'',
        aplicacao:c.aplicacao, inicio:c.inicio, fim:c.fim, nebulosidade:c.nebulosidade, _fromProtocolo:true });
    }
  });
  return out.sort(function(a,b){return (a.data||'').localeCompare(b.data||'');});
}
function applyStudyProtocol(parsed){
  if(!workingStudy||!parsed)return;
  var m=parsed.meta||{};
  if(m.codigo)workingStudy.codigo=String(m.codigo);
  if(m.objetivo)workingStudy.descricao=String(m.objetivo);
  if(m.inicio)workingStudy.dataInicio=m.inicio;
  if(m.cultura)workingStudy.cultura=String(m.cultura);
  if(m.cultivar)workingStudy.variedade=String(m.cultivar);
  if(m.plantio)workingStudy.plantio=_impDateISO(m.plantio)||String(m.plantio);
  workingStudy.numAplicacoes=parsed.numAplicacoes||workingStudy.numAplicacoes||1;
  workingStudy.intervaloDias=parsed.intervaloDias!=null?parsed.intervaloDias:workingStudy.intervaloDias;
  workingStudy.numRepeticoes=parsed.numRepeticoes||workingStudy.numRepeticoes||4;
  if(parsed.tratamentos&&parsed.tratamentos.length){workingStudy.tratamentos=parsed.tratamentos;_protoDosePpm(workingStudy);}
  var rel={}, avisos=(parsed.avisos||[]).slice(), desAntes=workingStudy.desenho||'dbc';
  if(parsed.avaliacoes&&parsed.avaliacoes.length)workingStudy.avaliacoes=_mergeProtocolAvaliacoes(workingStudy.avaliacoes,parsed.avaliacoes,rel);
  if(parsed.clima&&parsed.clima.length)workingStudy.aplicacoes=_mergeProtocolClima(workingStudy.aplicacoes,parsed.clima);
  workingStudy.objetivo=m.objetivo||workingStudy.objetivo||'';
  workingStudy.alvo=m.alvo||workingStudy.alvo||'';
  workingStudy.delineamento=m.delineamento||workingStudy.delineamento||'';
  if(/dbc|blocos/i.test(workingStudy.delineamento||''))workingStudy.randomizado=true;
  avisos=avisos.concat(_protoAplicarDesenho(workingStudy,m.delineamento,isQuadraLab(curV)),_protoAvisoAssinadas(rel));
  workingStudy.protocolo=m; workingStudy.protocoloOrigem=parsed.origem;
  var ft=(workingStudy.tratamentos||[]).find(function(t){return t.testemunha;}); if(ft)workingStudy.testemunha=ft.id;
  var _arq=(parsed.origem&&parsed.origem.nome)||'';
  if(workingStudy.desenho!==desAntes) logStudyAuditInObject(workingStudy,'Protocolo importado da planilha','Delineamento: '+rotuloDelineamento(desAntes)+' -> '+rotuloDelineamento(workingStudy.desenho)+(_arq?'. Origem: '+_arq:'')+'.');
  _protoTrilhaNotas(workingStudy,rel,_arq);
  renderStudyEditModal();
  var _nt=workingStudy.tratamentos.length, _na=workingStudy.avaliacoes.length;
  _stxToast('✓ Protocolo lido: '+_nt+(_nt===1?' tratamento':' tratamentos')+' e '+_na+(_na===1?' avaliação':' avaliações'));
  if(avisos.length) _avisoApp('Confira o protocolo lido','• '+avisos.join('\n• '));
}
function importStudyProtocolPaste(){
  var ta=document.getElementById('protoPaste'), text=ta?ta.value:'';
  if(!text.trim()){_stxToast('Cole a planilha começando em A1.');return;}
  try{applyStudyProtocol(parseStudyProtocolRows(_protoRowsText(text),'conteúdo colado'));}catch(e){console.error(e);alert('Não foi possível reconhecer este protocolo: '+e.message);}
}
function importStudyProtocolFile(inp){
  var file=inp&&inp.files&&inp.files[0]; if(!file)return;
  _libXLSX().then(function(){ _importStudyProtocolLer(inp,file); },function(e){ alert('Não foi possível ler a planilha: '+e.message); inp.value=''; });
}
function _importStudyProtocolLer(inp,file){
  var rd=new FileReader();
  rd.onload=function(){
    try{
      var wb=XLSX.read(rd.result,{type:'array',cellDates:true,cellFormula:true});
      var ws=wb.Sheets[wb.SheetNames[0]], rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
      applyStudyProtocol(parseStudyProtocolRows(rows,file.name));
    }catch(e){console.error(e);alert('Não foi possível ler a planilha: '+e.message);}
    inp.value='';
  };
  rd.readAsArrayBuffer(file);
}
