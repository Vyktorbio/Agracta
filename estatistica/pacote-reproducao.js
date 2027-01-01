/* Pacote de reprodução da estatística do Agracta (ZIP no jeito do RO-Crate).

   O pacote de auditoria (JSON) prova O QUE foi calculado. Este ZIP leva junto o
   que é preciso para calcular DE NOVO fora do app e chegar à mesma tabela do
   relatório:

     ro-crate-metadata.json      descrição do pacote (RO-Crate 1.1)
     LEIA-ME.txt                 como abrir e conferir
     pacote_auditoria.json       o pacote de auditoria de sempre, sem mudança
     dados/dados_brutos.csv      a tabela que o motor recebeu, linha a linha, na ordem
     dados/ordem_parcelas.csv    o croqui do estudo (posição e código de campo), quando veio do Agracta
     resultado/anova.csv         a tabela da ANOVA do relatório
     resultado/medias.csv        médias, letras e erro padrão do relatório
     resultado/resultado_completo.json
     reproduzir/parametros.csv   papéis das colunas e opções, em texto simples
     reproduzir/reproduzir.R     R puro (sem pacotes): refaz ANOVA, médias e letras e compara
     reproduzir/reproduzir.py    roda o MESMO motor (cópia abaixo) e compara tudo
     reproduzir/bioengine/*.py   o motor exato que calculou, com os mesmos SHA-256
     sistema/versoes.json        versão do Agracta, do motor e das bibliotecas
     manifesto-sha256.txt        SHA-256 de cada arquivo

   O ZIP é montado aqui mesmo, sem biblioteca: arquivos guardados sem
   compressão ("store"), nomes em UTF-8. Tudo que é puro fica exposto para os
   testes em Node (module.exports). */
(function(raiz){
'use strict';

/* ------------------------------------------------------------------ ZIP */
var _crcTab = null;
function crc32(bytes){
  if(!_crcTab){
    _crcTab = new Uint32Array(256);
    for(var n=0;n<256;n++){
      var c=n;
      for(var k=0;k<8;k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      _crcTab[n]=c>>>0;
    }
  }
  var crc = 0xFFFFFFFF;
  for(var i=0;i<bytes.length;i++) crc = _crcTab[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function utf8(s){ return new TextEncoder().encode(String(s)); }
function bytesDe(conteudo){ return conteudo instanceof Uint8Array ? conteudo : utf8(conteudo); }
function _dos(d){
  d = d instanceof Date && !isNaN(d) ? d : new Date();
  var ano = Math.max(1980, d.getFullYear());
  return {
    hora: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() / 2) & 31),
    data: (((ano - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31)
  };
}
/* arquivos: [{nome, conteudo: string|Uint8Array}] -> Uint8Array do .zip */
function zipStore(arquivos, quando){
  var t = _dos(quando), partes = [], central = [], pos = 0;
  function u16(v){ return [v & 255, (v >>> 8) & 255]; }
  function u32(v){ return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
  arquivos.forEach(function(a){
    var nome = utf8(a.nome), dados = bytesDe(a.conteudo), crc = crc32(dados);
    var cab = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(t.hora), u16(t.data),
      u32(crc), u32(dados.length), u32(dados.length), u16(nome.length), u16(0));
    var local = new Uint8Array(cab.length + nome.length);
    local.set(cab, 0); local.set(nome, cab.length);
    partes.push(local, dados);
    var cc = [].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(t.hora), u16(t.data),
      u32(crc), u32(dados.length), u32(dados.length), u16(nome.length), u16(0), u16(0), u16(0), u16(0),
      u32(0), u32(pos));
    var ent = new Uint8Array(cc.length + nome.length);
    ent.set(cc, 0); ent.set(nome, cc.length);
    central.push(ent);
    pos += local.length + dados.length;
  });
  var tamCentral = central.reduce(function(s, e){ return s + e.length; }, 0);
  var fim = [].concat(u32(0x06054b50), u16(0), u16(0), u16(arquivos.length), u16(arquivos.length),
    u32(tamCentral), u32(pos), u16(0));
  var todas = partes.concat(central, [new Uint8Array(fim)]);
  var total = todas.reduce(function(s, p){ return s + p.length; }, 0), out = new Uint8Array(total), o = 0;
  todas.forEach(function(p){ out.set(p, o); o += p.length; });
  return out;
}

/* ------------------------------------------------------------------ CSV */
/* Número: a escrita mais curta que volta ao mesmo double (String do JS), com
   ponto decimal. É o que o R e o Python leem sem perder nada. */
function txt(v){
  if(v === null || v === undefined) return '';
  if(typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  if(typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return String(v);
}
function campo(v){
  var s = txt(v);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
/* BOM no começo para o Excel abrir acentos certos; R e Python leem com
   UTF-8-BOM / utf-8-sig. */
function csv(linhas){ return '\uFEFF' + linhas.map(function(l){ return l.map(campo).join(','); }).join('\n') + '\n'; }

/* ------------------------------------------------- tabelas do relatório */
/* A MESMA regra do reproduzir.py (função tabelas): mudar uma, mudar a outra. */
var ORDEM_COMPARACAO = ['tukey', 'ajustadas', 'misto', 'controle', 'equivalencia', 'dunn'];
function escolherComparacao(rel, opcoes){
  var cm = (rel && rel.comparacao_medias) || {};
  var pt = String((rel && rel.posteste) || (opcoes && opcoes.posteste) || '').toLowerCase();
  var ordem = (pt === 'snk' || pt === 'scott_knott') ? [pt].concat(ORDEM_COMPARACAO) : ORDEM_COMPARACAO;
  for(var i=0;i<ordem.length;i++){
    var b = cm[ordem[i]];
    if(b && typeof b === 'object') return {chave: ordem[i], bloco: b};
  }
  var a = (rel && rel.analise) || {};
  var est = a.medias_estimadas || a.proporcoes_estimadas;
  if(est && typeof est === 'object') return {chave: 'glm', bloco: {medias: est, ordem: a.ordem, letras: a.letras}};
  return null;
}
function termoDaFonte(f){ return /^Covari/.test(String(f)) ? 'covariavel' : String(f); }
function tabelasDoResultado(rel, papeis, opcoes){
  var a = (rel && rel.analise) || {}, fat = (papeis && papeis.fatores) || [];
  var nomeF = function(f){ return String(f).replace(/\bF(\d+)\b/g, function(m, k){ return fat[k-1] || m; }); };
  var anova = null;
  if(Array.isArray(a.tabela_anova)){
    anova = [['termo', 'fonte', 'gl', 'sq', 'qm', 'F', 'p']];
    a.tabela_anova.forEach(function(l){
      anova.push([termoDaFonte(l.fonte), nomeF(l.fonte), l.gl, l.sq, l.qm, l.F, l.p]);
    });
  }
  var esc = escolherComparacao(rel, opcoes), medias = null;
  if(esc){
    var b = esc.bloco, vals = b.medias_exibicao || b.medias || b.medianas || {};
    var ordem = Array.isArray(b.ordem) && b.ordem.length ? b.ordem : Object.keys(vals).sort();
    var letras = b.letras || {}, ep = b.erros_padrao || {};
    medias = [['tratamento', 'media', 'letra', 'erro_padrao']];
    ordem.forEach(function(t){
      medias.push([t, vals[t], letras[t] == null ? '' : letras[t], ep[t]]);
    });
  }
  return {anova: anova, medias: medias, comparacao: esc ? esc.chave : ''};
}

/* ------------------------------------------------------- parâmetros */
function codigoTransformacao(nome){
  var s = String(nome || '');
  if(!s) return 'nenhuma';
  if(/arcsen/.test(s)) return 'asin';
  if(/logit/.test(s)) return 'logit';
  if(/3\/8/.test(s)) return 'sqrt38';
  if(/0,5/.test(s)) return 'sqrt05';
  if(/log\(x\+1\)/.test(s)) return 'log1p';
  if(/log\(x\)/.test(s)) return 'log';
  if(/√|sqrt|raiz/i.test(s)) return 'sqrt';
  return 'desconhecida';
}
function parametros(pacote, comparacao){
  var p = pacote.papeis || {}, o = pacote.opcoes || {}, r = pacote.resultado || {}, a = r.analise || {};
  var linhas = [['chave', 'valor'],
    ['modo', (pacote.metadata || {}).modo || 'analise'],
    ['resposta', p.resposta || ''],
    ['fatores', (p.fatores || []).join('|')],
    ['bloco', p.bloco || ''],
    ['linha', p.linha || ''],
    ['coluna', p.coluna || ''],
    ['covariavel', p.covariavel || ''],
    ['n_total', p.n_total || ''],
    ['fora_do_erro', (a.fora_do_erro || []).join('|')],
    ['modo_erro', a.modo_erro || 'modelo'],
    ['fator_parcela', p.fator_parcela || ''],
    ['alfa', o.alfa != null ? o.alfa : 0.05],
    ['maior_melhor', o.maior_melhor === false ? 'FALSE' : 'TRUE'],
    ['posteste', r.posteste || o.posteste || 'tukey'],
    ['comparacao', comparacao || ''],
    ['tipo_analise', a.tipo_analise || ''],
    ['delineamento', a.delineamento || ''],
    ['transformacao', a.transformacao || ''],
    ['transformacao_codigo', codigoTransformacao(a.transformacao)],
    ['escala_proporcao', o.escala_proporcao != null ? o.escala_proporcao : '']];
  return linhas;
}

/* ------------------------------------------------------------ dados */
function _chaveParcela(t, r){ return String(t) + '\u0001' + String(r); }
function linhasDadosBrutos(pacote, parcelas){
  var dados = pacote.dados || {}, meta = pacote.metadata || {}, p = pacote.papeis || {};
  var nomes = ((meta.dados || {}).nomes_colunas || Object.keys(dados)).filter(function(n){ return Array.isArray(dados[n]); });
  var n = nomes.length ? dados[nomes[0]].length : 0;
  /* O código de campo da parcela (ex.: 101, 204) entra quando o Agracta mandou o
     croqui e a linha tem tratamento e repetição/bloco reconhecíveis. */
  var mapa = null;
  if(Array.isArray(parcelas) && parcelas.length){
    mapa = {};
    parcelas.forEach(function(q){ mapa[_chaveParcela(q.tratamento, q.repeticao)] = q; });
  }
  var colT = (p.fatores || []).indexOf('tratamento') >= 0 ? 'tratamento' : (p.rotulo || (p.fatores || [])[0]);
  var colR = p.bloco || p.linha || (dados.bloco ? 'bloco' : (dados.linha ? 'linha' : null));
  /* "T1 - Produto X" quando a tela juntou o produto ao rótulo: o código é o começo. */
  var acharParcela = function(t, r){
    if(t == null || r == null) return null;
    var q = mapa[_chaveParcela(t, r)];
    if(q) return q;
    var s = String(t), cut = s.indexOf(' - ');
    return cut > 0 ? (mapa[_chaveParcela(s.slice(0, cut), r)] || null) : null;
  };
  var cab = ['ordem'].concat(mapa ? ['parcela_campo', 'parcela_posicao'] : [], nomes);
  var linhas = [cab];
  for(var i=0;i<n;i++){
    var l = [i + 1];
    if(mapa){
      var q = colT && colR ? acharParcela(dados[colT] && dados[colT][i], dados[colR] && dados[colR][i]) : null;
      l.push(q ? q.campo : '', q ? q.posicao : '');
    }
    nomes.forEach(function(c){ l.push(dados[c][i]); });
    linhas.push(l);
  }
  return linhas;
}
function linhasOrdemParcelas(parcelas){
  if(!Array.isArray(parcelas) || !parcelas.length) return null;
  var ord = parcelas.slice().sort(function(a, b){
    return (Number(a.repeticao) - Number(b.repeticao)) || (Number(a.posicao) - Number(b.posicao));
  });
  return [['repeticao', 'posicao', 'parcela_campo', 'tratamento', 'coluna']].concat(ord.map(function(q){
    return [q.repeticao, q.posicao, q.campo, q.tratamento, q.coluna == null ? '' : q.coluna];
  }));
}

/* ------------------------------------------------------------ LEIA-ME */
function leiaMe(ctx, tem){
  var m = ctx.pacote.metadata || {}, ag = (ctx.versoes || {}).agracta || {};
  return [
    'Pacote de reprodução do Agracta',
    '================================',
    '',
    'Registro: ' + (m.record_id || ''),
    'Estudo: ' + ((m.identificacao || {}).estudo || '(não informado)'),
    'Análise feita em: ' + (m.concluido_em || m.iniciado_em || ''),
    'Agracta: ' + (ag.legivel ? 'versão ' + ag.legivel : 'versão não informada') + ' · motor estatístico ' + (m.engine_version || ''),
    '',
    'Este ZIP refaz, fora do Agracta, a tabela do relatório estatístico.',
    '',
    'Conferir com o R (sem instalar pacote nenhum):',
    '  1. Extraia o ZIP.',
    '  2. Abra o R ou o RStudio e rode:',
    '       source("CAMINHO/DA/PASTA/reproduzir/reproduzir.R")',
    '     ou, no terminal, dentro da pasta extraída:',
    '       Rscript reproduzir/reproduzir.R',
    '  3. O script refaz a ANOVA (soma de quadrados tipo II), as médias,',
    '     o Tukey e as letras, e compara com resultado/anova.csv e',
    '     resultado/medias.csv. No fim ele escreve "MESMA TABELA" ou',
    '     mostra a linha que diferiu.',
    '',
    'Conferir com o mesmo motor do app (Python 3 com numpy, scipy, pandas,',
    'patsy e statsmodels):',
    '       python3 reproduzir/reproduzir.py',
    '  Ele confere o SHA-256 de cada arquivo, roda o motor guardado em',
    '  reproduzir/bioengine (o mesmo que calculou no app) e compara as tabelas',
    '  e o resultado completo. As versões das bibliotecas usadas no app estão',
    '  em sistema/versoes.json.',
    '',
    'O que tem aqui:',
    '  dados/dados_brutos.csv      a tabela exata que entrou no motor; a coluna',
    '                              "ordem" é a ordem das linhas' + (tem.parcelas ? ', e' : ''),
    tem.parcelas ? '                              parcela_campo/parcela_posicao vêm do croqui' : null,
    tem.parcelas ? '  dados/ordem_parcelas.csv    o croqui do estudo: repetição, posição e código' : null,
    '  resultado/anova.csv         a tabela da ANOVA do relatório',
    '  resultado/medias.csv        médias, letras e erro padrão do relatório',
    '  resultado/resultado_completo.json  tudo o que o motor devolveu',
    '  pacote_auditoria.json       o pacote de auditoria (pode ser verificado',
    '                              no próprio Agracta, em Verificar pacote JSON)',
    '  ro-crate-metadata.json      descrição do pacote no padrão RO-Crate 1.1',
    '  manifesto-sha256.txt        SHA-256 de cada arquivo',
    '',
    'O script R cobre a rota mais comum do campo: ANOVA de um ou dois fatores,',
    'com ou sem blocos, quadrado latino e covariável, Tukey ou Tukey-Kramer',
    '(parcela perdida), inclusive com transformação. Para Scott-Knott e SNK ele confere a',
    'ANOVA e as médias, e as letras ficam com o reproduzir.py. Rotas como',
    'dose-resposta, parcela subdividida e modelos mistos são conferidas',
    'pelo reproduzir.py.',
    ''
  ].filter(function(l){ return l !== null; }).join('\n');
}

/* ------------------------------------------------------------ RO-Crate */
var DESCR = {
  'LEIA-ME.txt': ['Como abrir e conferir', 'text/plain'],
  'pacote_auditoria.json': ['Pacote de auditoria do Agracta (formato BioEnsaio audit package v2)', 'application/json'],
  'dados/dados_brutos.csv': ['Dados brutos que entraram no motor, na ordem das linhas', 'text/csv'],
  'dados/ordem_parcelas.csv': ['Croqui do estudo: repetição, posição e código de campo das parcelas', 'text/csv'],
  'resultado/anova.csv': ['Tabela da ANOVA do relatório', 'text/csv'],
  'resultado/medias.csv': ['Médias, letras e erro padrão do relatório', 'text/csv'],
  'resultado/resultado_completo.json': ['Resultado completo devolvido pelo motor estatístico', 'application/json'],
  'reproduzir/parametros.csv': ['Papéis das colunas e opções da análise', 'text/csv'],
  'reproduzir/reproduzir.R': ['Script R sem pacotes externos que refaz e compara a tabela do relatório', 'text/x-r'],
  'reproduzir/reproduzir.py': ['Script Python que roda o mesmo motor e compara o resultado', 'text/x-python'],
  'sistema/versoes.json': ['Versões do Agracta, do motor e das bibliotecas científicas', 'application/json']
};
function roCrate(ctx, arquivos, hashes){
  var m = ctx.pacote.metadata || {}, v = ctx.versoes || {}, ag = v.agracta || {}, id = m.identificacao || {};
  var grafo = [
    {'@id': 'ro-crate-metadata.json', '@type': 'CreativeWork',
     conformsTo: {'@id': 'https://w3id.org/ro/crate/1.1'}, about: {'@id': './'}},
    {'@id': './', '@type': 'Dataset',
     name: 'Reprodução da análise ' + (id.estudo || m.record_id || ''),
     description: 'Dados brutos, ordem das parcelas, versões e scripts para refazer fora do Agracta a tabela do relatório estatístico.',
     identifier: m.record_id || '',
     datePublished: ctx.geradoEm,
     hasPart: [], mentions: [{'@id': '#analise'}, {'@id': '#reproducao'}]},
    {'@id': '#agracta', '@type': 'SoftwareApplication', name: 'Agracta', url: 'https://agracta.com.br/',
     version: ag.legivel || (ag.numero != null ? String(ag.numero) : 'não informada')},
    {'@id': '#motor', '@type': 'SoftwareApplication', name: 'Agracta Estatística (motor bioengine)',
     version: m.engine_version || '', isPartOf: {'@id': '#agracta'},
     softwareRequirements: Object.keys(v.bibliotecas || {}).sort().map(function(b){ return b + ' ' + v.bibliotecas[b]; })},
    {'@id': '#r', '@type': 'ComputerLanguage', name: 'R', url: 'https://www.r-project.org/'},
    {'@id': '#python', '@type': 'ComputerLanguage', name: 'Python', url: 'https://www.python.org/'}
  ];
  var raiz = grafo[1], partes = {};
  arquivos.forEach(function(a){
    if(a.nome === 'ro-crate-metadata.json' || a.nome === 'manifesto-sha256.txt') return;
    var d = DESCR[a.nome], ent = {'@id': a.nome, '@type': 'File', contentSize: bytesDe(a.conteudo).length, sha256: hashes[a.nome]};
    if(/^reproduzir\/bioengine\//.test(a.nome)){
      ent['@type'] = ['File', 'SoftwareSourceCode'];
      ent.name = 'Motor estatístico: ' + a.nome.split('/').pop();
      ent.programmingLanguage = {'@id': '#python'}; ent.encodingFormat = 'text/x-python';
      ent.isPartOf = {'@id': '#motor'};
    }else{
      ent.name = d ? d[0] : a.nome; if(d) ent.encodingFormat = d[1];
      if(a.nome === 'reproduzir/reproduzir.R'){ ent['@type'] = ['File', 'SoftwareSourceCode']; ent.programmingLanguage = {'@id': '#r'}; }
      if(a.nome === 'reproduzir/reproduzir.py'){ ent['@type'] = ['File', 'SoftwareSourceCode']; ent.programmingLanguage = {'@id': '#python'}; }
    }
    partes[a.nome] = true;
    raiz.hasPart.push({'@id': a.nome});
    grafo.push(ent);
  });
  var ref = function(lista){ return lista.filter(function(n){ return partes[n]; }).map(function(n){ return {'@id': n}; }); };
  var analise = {'@id': '#analise', '@type': 'CreateAction', name: 'Análise estatística no Agracta',
    instrument: [{'@id': '#motor'}],
    object: ref(['dados/dados_brutos.csv', 'dados/ordem_parcelas.csv', 'reproduzir/parametros.csv']),
    result: ref(['resultado/anova.csv', 'resultado/medias.csv', 'resultado/resultado_completo.json', 'pacote_auditoria.json']),
    startTime: m.iniciado_em || undefined, endTime: m.concluido_em || undefined};
  if(id.responsavel){
    analise.agent = {'@id': '#responsavel'};
    grafo.push({'@id': '#responsavel', '@type': 'Person', name: String(id.responsavel)});
  }
  grafo.push(analise);
  grafo.push({'@id': '#reproducao', '@type': 'CreateAction', name: 'Reprodução fora do Agracta',
    description: 'Rodar reproduzir/reproduzir.R ou reproduzir/reproduzir.py refaz a tabela e compara com resultado/.',
    instrument: ref(['reproduzir/reproduzir.R', 'reproduzir/reproduzir.py']),
    object: ref(['dados/dados_brutos.csv', 'reproduzir/parametros.csv', 'pacote_auditoria.json'])});
  return {'@context': 'https://w3id.org/ro/crate/1.1/context', '@graph': grafo};
}

/* ------------------------------------------------------------ montagem */
/* ctx: {pacote, scripts:{R, py}, motor:{arquivo.py: texto}, versoes:{agracta, estatistica, bibliotecas},
         parcelas:[{tratamento, repeticao, posicao, campo, coluna}], geradoEm, sha256: async (Uint8Array|string)->hex} */
async function montarArquivos(ctx){
  var pacote = ctx.pacote, rel = pacote.resultado || {};
  var tab = tabelasDoResultado(rel, pacote.papeis, pacote.opcoes);
  var raizNome = String((pacote.metadata || {}).record_id || '')
    .replace(/[^\w.\-]+/g, '_')
    .replace(/\.{2,}/g, '_')
    .replace(/^[._\-]+|[._\-]+$/g, '') || 'agracta-reproducao';
  var tem = {parcelas: !!linhasOrdemParcelas(ctx.parcelas)};
  var arqs = [];
  var add = function(nome, conteudo){ if(conteudo != null) arqs.push({nome: nome, conteudo: conteudo}); };
  add('LEIA-ME.txt', leiaMe(ctx, tem));
  add('pacote_auditoria.json', JSON.stringify(pacote, null, 2));
  add('dados/dados_brutos.csv', csv(linhasDadosBrutos(pacote, ctx.parcelas)));
  if(tem.parcelas) add('dados/ordem_parcelas.csv', csv(linhasOrdemParcelas(ctx.parcelas)));
  if(tab.anova) add('resultado/anova.csv', csv(tab.anova));
  if(tab.medias) add('resultado/medias.csv', csv(tab.medias));
  add('resultado/resultado_completo.json', JSON.stringify(rel, null, 2));
  add('reproduzir/parametros.csv', csv(parametros(pacote, tab.comparacao)));
  add('reproduzir/reproduzir.R', (ctx.scripts || {}).R);
  add('reproduzir/reproduzir.py', (ctx.scripts || {}).py);
  Object.keys(ctx.motor || {}).sort().forEach(function(f){
    var seg = String(f).replace(/[^\w.\-]+/g, '_').replace(/\.{2,}/g, '_').replace(/^[.\-]+|[.\-]+$/g, '');
    if(seg && /[A-Za-z0-9]/.test(seg)) add('reproduzir/bioengine/' + seg, ctx.motor[f]);
  });
  add('sistema/versoes.json', JSON.stringify({
    agracta: (ctx.versoes || {}).agracta || null,
    estatistica: (ctx.versoes || {}).estatistica || null,
    motor: (pacote.metadata || {}).engine_version || null,
    bibliotecas_no_app: (ctx.versoes || {}).bibliotecas || {},
    formato_auditoria: (pacote.metadata || {}).formato || null,
    gerado_em: ctx.geradoEm
  }, null, 2));
  var hashes = {};
  for(var i=0;i<arqs.length;i++) hashes[arqs[i].nome] = await ctx.sha256(bytesDe(arqs[i].conteudo));
  arqs.push({nome: 'ro-crate-metadata.json', conteudo: JSON.stringify(roCrate(ctx, arqs, hashes), null, 2)});
  hashes['ro-crate-metadata.json'] = await ctx.sha256(bytesDe(arqs[arqs.length - 1].conteudo));
  arqs.push({nome: 'manifesto-sha256.txt', conteudo: arqs.map(function(a){ return hashes[a.nome] + '  ' + a.nome; }).join('\n') + '\n'});
  return {raiz: raizNome, arquivos: arqs.map(function(a){ return {nome: raizNome + '/' + a.nome, conteudo: a.conteudo}; })};
}
async function montarZip(ctx){
  var r = await montarArquivos(ctx);
  return {nome: r.raiz + '-reproducao.zip', bytes: zipStore(r.arquivos, new Date(ctx.geradoEm || Date.now())), arquivos: r.arquivos};
}
/* "agracta-app-v560" / 560 -> "5.6.0" */
function versaoLegivel(n){
  var s = String(n == null ? '' : n).replace(/\D/g, '');
  if(s.length < 3) return s;
  return s.slice(0, s.length - 2) + '.' + s.slice(-2, -1) + '.' + s.slice(-1);
}

var api = {crc32: crc32, zipStore: zipStore, csv: csv, tabelasDoResultado: tabelasDoResultado,
  escolherComparacao: escolherComparacao, codigoTransformacao: codigoTransformacao, parametros: parametros,
  linhasDadosBrutos: linhasDadosBrutos, linhasOrdemParcelas: linhasOrdemParcelas, roCrate: roCrate,
  montarArquivos: montarArquivos, montarZip: montarZip, versaoLegivel: versaoLegivel};
if(typeof module !== 'undefined' && module.exports) module.exports = api;
raiz.AgractaReproducao = api;
})(typeof window !== 'undefined' ? window : globalThis);
