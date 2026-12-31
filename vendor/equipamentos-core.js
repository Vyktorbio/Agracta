/* ============================================================================
   EquipamentosCore — ficha de equipamento com calibração e manutenção
   ----------------------------------------------------------------------------
   A BPL pede que cada equipamento usado num estudo tenha registro de
   calibração, verificação e manutenção. Até aqui o Agracta só aprendia a
   configuração habitual de "costal" e "sider" (modulos/equipamento.js): não
   havia aparelho com nome, patrimônio, vencimento nem histórico.

   Este motor NÃO toca o DOM nem grava nada. Ele:
     - cria a ficha de um aparelho e edita os dados dela;
     - registra calibração, verificação, manutenção, ocorrência e mudança de
       situação, sempre com data, autor e hora;
     - anula um registro com motivo (nada se apaga);
     - calcula o vencimento de cada coisa e o estado do aparelho numa data;
     - junta duas cópias da mesma ficha (dois aparelhos offline);
     - acha em que aplicações o aparelho foi usado;
     - monta a ficha para imprimir.

   QUATRO REGRAS
   1. REGISTRO NÃO SE APAGA. Errou, anula com motivo e registra de novo. A
      junção de duas cópias UNE os registros por id: um aparelho offline não
      apaga a calibração que o outro registrou.
   2. A SITUAÇÃO VEM DOS REGISTROS. "Fora de uso" é um registro com data e
      motivo, não um campo que a última edição sobrescreve.
   3. O ESTADO É NA DATA. Uma aplicação de março é julgada pela calibração que
      valia em março, não pela de hoje.
   4. AVISA, NÃO TRAVA. Aparelho sem ficha, vencido ou não conforme nunca
      impede registrar aplicação: o app avisa e grava o estado junto.
   ============================================================================ */
(function (raiz) {
  'use strict';
  var VERSION = '1.0.0';

  /* Intervalos em dias: sugestão inicial. Quem manda é o POP do laboratório,
     e a ficha deixa mudar. 0 ou vazio = não exigido. */
  var TIPOS = [
    { id: 'pulverizador_co2', rotulo: 'Pulverizador costal a CO₂', calibracao: 30, verificacao: 0, manutencao: 180 },
    { id: 'pulverizador_trator', rotulo: 'Pulverizador tratorizado (sider)', calibracao: 30, verificacao: 0, manutencao: 180 },
    { id: 'drone', rotulo: 'Drone de pulverização', calibracao: 30, verificacao: 0, manutencao: 90 },
    { id: 'atomizador', rotulo: 'Atomizador', calibracao: 30, verificacao: 0, manutencao: 180 },
    { id: 'torre_potter', rotulo: 'Torre de Potter', calibracao: 30, verificacao: 0, manutencao: 180 },
    { id: 'balanca', rotulo: 'Balança', calibracao: 365, verificacao: 30, manutencao: 0 },
    { id: 'pipeta', rotulo: 'Pipeta / micropipeta', calibracao: 365, verificacao: 90, manutencao: 0 },
    { id: 'estacao', rotulo: 'Estação meteorológica', calibracao: 365, verificacao: 0, manutencao: 180 },
    { id: 'termohigrometro', rotulo: 'Termo-higrômetro / anemômetro', calibracao: 365, verificacao: 0, manutencao: 0 },
    { id: 'phmetro', rotulo: 'pHmetro / condutivímetro', calibracao: 365, verificacao: 30, manutencao: 0 },
    { id: 'camara', rotulo: 'Câmara climatizada / BOD', calibracao: 365, verificacao: 30, manutencao: 180 },
    { id: 'outro', rotulo: 'Outro', calibracao: 0, verificacao: 0, manutencao: 0 }
  ];
  var POR_TIPO = {};
  TIPOS.forEach(function (t) { POR_TIPO[t.id] = t; });

  var SITUACOES = { ativo: 'Em uso', manutencao: 'Em manutenção', fora: 'Fora de uso', baixado: 'Baixado' };
  var EVENTOS = {
    calibracao: 'Calibração', verificacao: 'Verificação intermediária', manutencao: 'Manutenção',
    ocorrencia: 'Ocorrência / defeito', situacao: 'Mudança de situação',
    cadastro: 'Cadastro', edicao: 'Edição da ficha'
  };
  var RESULTADOS = { conforme: 'Conforme', ajustado: 'Ajustado e conforme', nao_conforme: 'Não conforme' };
  var MANUTENCOES = { preventiva: 'Preventiva', corretiva: 'Corretiva' };
  var PRAZOS = ['calibracao', 'verificacao', 'manutencao'];
  var ROTULO_PRAZO = { calibracao: 'Calibração', verificacao: 'Verificação', manutencao: 'Manutenção' };
  var ESTADOS = { apto: 'Em dia', atencao: 'Vence em breve', nao_apto: 'Pendente', fora_de_uso: 'Fora de uso', manutencao: 'Em manutenção', baixado: 'Baixado' };
  /* Campos da ficha que a pessoa edita. O resto (id, registros) não. */
  var CAMPOS = [
    ['nome', 'Nome'], ['tipo', 'Tipo'], ['patrimonio', 'Patrimônio / código'], ['fabricante', 'Fabricante'],
    ['modelo', 'Modelo'], ['serie', 'Nº de série'], ['local', 'Onde fica'], ['responsavel', 'Responsável'],
    ['obs', 'Observações']
  ];
  var AVISO_DIAS = 15;

  function txt(v) { return v == null ? '' : String(v).trim(); }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function ehData(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')); }
  function dias(n) {
    if (n === '' || n == null) return 0;
    var v = Number(String(n).replace(',', '.'));
    if (!isFinite(v) || v < 0 || Math.round(v) !== v) return NaN;
    return v;
  }
  function somaDias(iso, n) {
    var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function diferenca(de, ate) { return Math.round((Date.parse(ate + 'T00:00:00Z') - Date.parse(de + 'T00:00:00Z')) / 86400000); }
  function novoId(p) { return (p || 'eq') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function autorDe(a) {
    a = a || {};
    return { por: txt(a.por) || null, nome: txt(a.nome) || null, ts: Number(a.ts) || Date.now() };
  }
  function brData(iso) { return ehData(iso) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : (iso || ''); }

  function tipoRotulo(id) { return (POR_TIPO[id] || {}).rotulo || id || ''; }
  function intervalosPadrao(tipo) {
    var t = POR_TIPO[tipo] || POR_TIPO.outro;
    return { calibracao: t.calibracao, verificacao: t.verificacao, manutencao: t.manutencao };
  }

  function lerIntervalos(d, base) {
    var out = {}, erro = '';
    PRAZOS.forEach(function (k) {
      var bruto = d && d.intervalos && Object.prototype.hasOwnProperty.call(d.intervalos, k) ? d.intervalos[k] : (base ? base[k] : 0);
      var v = dias(bruto);
      if (isNaN(v)) erro = erro || ('Intervalo de ' + ROTULO_PRAZO[k].toLowerCase() + ' precisa ser um número inteiro de dias.');
      out[k] = isNaN(v) ? 0 : v;
    });
    return { valor: out, erro: erro };
  }

  /* ---- ficha ------------------------------------------------------------ */
  function novo(d, autor) {
    d = d || {};
    var nome = txt(d.nome);
    if (!nome) throw new Error('Dê um nome ao equipamento.');
    var tipo = POR_TIPO[d.tipo] ? d.tipo : 'outro';
    var iv = lerIntervalos(d, intervalosPadrao(tipo));
    if (iv.erro) throw new Error(iv.erro);
    var a = autorDe(autor);
    var eq = { id: txt(d.id) || novoId('eq'), schema: 1, tipo: tipo, intervalos: iv.valor, eventos: [], _ts: a.ts };
    CAMPOS.forEach(function (c) { if (c[0] !== 'tipo') eq[c[0]] = txt(d[c[0]]); });
    eq.nome = nome;
    eq.eventos.push({ id: novoId('ev'), tipo: 'cadastro', data: brHoje(a.ts), por: a.por, nome: a.nome, ts: a.ts });
    return eq;
  }
  function brHoje(ts) { var d = new Date(ts || Date.now()); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }

  /* Devolve {eq, mudancas}. Sem mudança, eq volta igual e nenhum registro entra. */
  function atualizar(eq, patch, autor) {
    if (!eq) throw new Error('Equipamento não encontrado.');
    patch = patch || {};
    var out = clone(eq), mud = [];
    CAMPOS.forEach(function (c) {
      var k = c[0];
      if (!Object.prototype.hasOwnProperty.call(patch, k)) return;
      var v = txt(patch[k]);
      if (k === 'nome' && !v) throw new Error('Dê um nome ao equipamento.');
      if (k === 'tipo' && !POR_TIPO[v]) throw new Error('Tipo de equipamento desconhecido.');
      if (txt(out[k]) !== v) { mud.push({ campo: c[1], de: k === 'tipo' ? tipoRotulo(out[k]) : txt(out[k]), para: k === 'tipo' ? tipoRotulo(v) : v }); out[k] = v; }
    });
    if (patch.intervalos) {
      var iv = lerIntervalos(patch, out.intervalos || {});
      if (iv.erro) throw new Error(iv.erro);
      PRAZOS.forEach(function (k) {
        var de = (out.intervalos || {})[k] || 0;
        if (de !== iv.valor[k]) mud.push({ campo: 'Intervalo de ' + ROTULO_PRAZO[k].toLowerCase() + ' (dias)', de: String(de || '—'), para: String(iv.valor[k] || '—') });
      });
      out.intervalos = iv.valor;
    }
    if (!mud.length) return { eq: eq, mudancas: [] };
    var a = autorDe(autor);
    out.eventos = (out.eventos || []).concat([{ id: novoId('ev'), tipo: 'edicao', data: brHoje(a.ts), mudancas: mud, motivo: txt(patch.motivo) || null, por: a.por, nome: a.nome, ts: a.ts }]);
    out._ts = Math.max(Number(out._ts) || 0, a.ts);
    return { eq: out, mudancas: mud };
  }

  /* ---- registros -------------------------------------------------------- */
  function registrar(eq, ev, autor, hoje) {
    if (!eq) throw new Error('Equipamento não encontrado.');
    ev = ev || {};
    var tipo = ev.tipo;
    if (!EVENTOS[tipo] || tipo === 'cadastro' || tipo === 'edicao') throw new Error('Tipo de registro desconhecido.');
    var data = txt(ev.data);
    if (!ehData(data)) throw new Error('Informe a data.');
    if (hoje && data > hoje) throw new Error('A data ainda não chegou.');
    var r = { id: txt(ev.id) || novoId('ev'), tipo: tipo, data: data };
    if (tipo === 'calibracao' || tipo === 'verificacao') {
      if (!RESULTADOS[ev.resultado]) throw new Error('Informe o resultado.');
      r.resultado = ev.resultado;
    }
    if (tipo === 'manutencao') {
      r.natureza = MANUTENCOES[ev.natureza] ? ev.natureza : 'preventiva';
      if (!txt(ev.descricao)) throw new Error('Descreva o que foi feito.');
    }
    if (tipo === 'ocorrencia' && !txt(ev.descricao)) throw new Error('Descreva o que aconteceu.');
    if (tipo === 'situacao') {
      if (!SITUACOES[ev.situacao]) throw new Error('Escolha a nova situação.');
      if (!txt(ev.descricao)) throw new Error('Diga o motivo da mudança.');
      r.situacao = ev.situacao;
    }
    if (txt(ev.proxima)) {
      if (!ehData(txt(ev.proxima))) throw new Error('A próxima data não é uma data válida.');
      if (txt(ev.proxima) <= data) throw new Error('A próxima data precisa ser depois da data do registro.');
      r.proxima = txt(ev.proxima);
    }
    ['descricao', 'executante', 'certificado', 'padrao', 'incerteza'].forEach(function (k) { if (txt(ev[k])) r[k] = txt(ev[k]); });
    var a = autorDe(autor);
    r.por = a.por; r.nome = a.nome; r.ts = a.ts;
    var out = clone(eq);
    out.eventos = (out.eventos || []).concat([r]);
    /* Ocorrência que tira o aparelho de uso vira também mudança de situação. */
    if (tipo === 'ocorrencia' && SITUACOES[ev.situacao] && ev.situacao !== situacao(eq)) {
      out.eventos.push({ id: novoId('ev'), tipo: 'situacao', data: data, situacao: ev.situacao,
        descricao: 'Pela ocorrência: ' + txt(ev.descricao), origem: r.id, por: a.por, nome: a.nome, ts: a.ts + 1 });
    }
    out._ts = Math.max(Number(out._ts) || 0, a.ts);
    return { eq: out, evento: r };
  }

  function anular(eq, evId, motivo, autor) {
    if (!eq) throw new Error('Equipamento não encontrado.');
    motivo = txt(motivo);
    if (!motivo) throw new Error('Anular pede um motivo.');
    var out = clone(eq), achou = null;
    (out.eventos || []).forEach(function (e) { if (e.id === evId) achou = e; });
    if (!achou) throw new Error('Registro não encontrado.');
    if (achou.tipo === 'cadastro' || achou.tipo === 'edicao') throw new Error('Cadastro e edição ficam no histórico; corrija a ficha em vez de anular.');
    if (achou.anulado) throw new Error('Este registro já foi anulado.');
    var a = autorDe(autor);
    achou.anulado = { motivo: motivo, por: a.por, nome: a.nome, ts: a.ts };
    out._ts = Math.max(Number(out._ts) || 0, a.ts);
    return { eq: out, evento: achou };
  }

  function ordenar(evs) {
    return (evs || []).slice().sort(function (a, b) {
      if (a.data !== b.data) return String(b.data || '').localeCompare(String(a.data || ''));
      return (Number(b.ts) || 0) - (Number(a.ts) || 0);
    });
  }
  function validos(eq, tipo, ate) {
    return ordenar((eq && eq.eventos || []).filter(function (e) {
      return e && e.tipo === tipo && !e.anulado && (!ate || String(e.data) <= ate);
    }));
  }

  /* Situação numa data: o último registro de situação até ela. Sem nenhum, em uso. */
  function situacao(eq, ate) {
    var s = validos(eq, 'situacao', ate)[0];
    return s ? s.situacao : 'ativo';
  }

  /* Prazo de uma coisa (calibração, verificação, manutenção) numa data. */
  function prazo(eq, tipo, hoje) {
    var intervalo = Number((eq && eq.intervalos || {})[tipo]) || 0;
    var ultimo = validos(eq, tipo, hoje)[0] || null;
    var r = { tipo: tipo, rotulo: ROTULO_PRAZO[tipo], intervalo: intervalo, ultimo: ultimo, vence: null, dias: null };
    if (!ultimo) { r.status = intervalo ? 'sem_registro' : 'nao_exigido'; return r; }
    if (ultimo.resultado === 'nao_conforme') { r.status = 'nao_conforme'; return r; }
    r.vence = ultimo.proxima || (intervalo ? somaDias(ultimo.data, intervalo) : null);
    if (!r.vence) { r.status = 'registrada'; return r; }
    r.dias = diferenca(hoje, r.vence);
    if (!ehData(hoje) || !isFinite(r.dias)) { r.dias = null; r.status = 'indefinido'; return r; }
    r.status = r.dias < 0 ? 'vencida' : (r.dias <= Math.min(AVISO_DIAS, Math.max(1, Math.floor((intervalo || 60) / 4))) ? 'vence_logo' : 'em_dia');
    return r;
  }

  function estado(eq, hoje) {
    var sit = situacao(eq, hoje), prazos = {}, motivos = [], geral = 'apto';
    PRAZOS.forEach(function (k) { prazos[k] = prazo(eq, k, hoje); });
    if (sit !== 'ativo') {
      geral = sit === 'fora' ? 'fora_de_uso' : sit;
      motivos.push(SITUACOES[sit]);
    }
    PRAZOS.forEach(function (k) {
      var p = prazos[k], nome = ROTULO_PRAZO[k];
      if (p.status === 'sem_registro') motivos.push(nome + ' sem registro');
      else if (p.status === 'indefinido') motivos.push(nome + ': data de referência ausente');
      else if (p.status === 'nao_conforme') motivos.push(nome + ' não conforme em ' + brData(p.ultimo.data));
      else if (p.status === 'vencida') motivos.push(nome + ' vencida em ' + brData(p.vence));
      else if (p.status === 'vence_logo') motivos.push(nome + ' vence em ' + brData(p.vence));
      if (sit !== 'ativo') return;
      if (p.status === 'sem_registro' || p.status === 'indefinido' || p.status === 'nao_conforme' || p.status === 'vencida') geral = 'nao_apto';
      else if (p.status === 'vence_logo' && geral === 'apto') geral = 'atencao';
    });
    return { geral: geral, rotulo: ESTADOS[geral], situacao: sit, prazos: prazos, motivos: motivos };
  }

  /* O que vai gravado na aplicação: quem era o aparelho e como estava NAQUELA data. */
  function retrato(eq, dataISO) {
    if (!eq) return null;
    var e = estado(eq, dataISO), p = e.prazos;
    return {
      id: eq.id, nome: eq.nome, patrimonio: eq.patrimonio || null, tipo: eq.tipo,
      estado: e.geral, motivos: e.motivos.slice(), data: dataISO,
      calibracaoEm: p.calibracao.ultimo ? p.calibracao.ultimo.data : null,
      calibracaoAte: p.calibracao.vence || null,
      certificado: p.calibracao.ultimo && p.calibracao.ultimo.certificado || null
    };
  }

  function rotuloCurto(eq) { return eq ? (eq.nome + (eq.patrimonio ? ' (' + eq.patrimonio + ')' : '')) : ''; }

  /* ---- junção de duas cópias ------------------------------------------- */
  /* `b` é o lado da nuvem: no empate de _ts, a nuvem vence (como no resto do
     app). Registros se unem por id; um registro anulado em qualquer lado fica
     anulado. */
  function juntar(a, b) {
    if (!a) return clone(b); if (!b) return clone(a);
    var ta = Number(a._ts) || 0, tb = Number(b._ts) || 0;
    var base = ta > tb ? a : b, out = clone(base);
    var porId = {}, ordem = [];
    [a.eventos || [], b.eventos || []].forEach(function (lista) {
      lista.forEach(function (e) {
        if (!e || !e.id) return;
        var j = porId[e.id];
        if (!j) { porId[e.id] = clone(e); ordem.push(e.id); return; }
        if (e.anulado && (!j.anulado || (Number(e.anulado.ts) || 0) < (Number(j.anulado.ts) || 0))) j.anulado = clone(e.anulado);
      });
    });
    out.eventos = ordem.map(function (id) { return porId[id]; })
      .sort(function (x, y) { return (Number(x.ts) || 0) - (Number(y.ts) || 0) || String(x.id).localeCompare(String(y.id)); });
    out._ts = Math.max(ta, tb);
    return out;
  }

  /* Junta os mapas inteiros (aparelho e nuvem): id -> ficha, com carimbos e
     lápides. A lápide só apaga a versão anterior a ela. */
  function juntarMapa(local, nuvem, tsLocal, tsNuvem, lapides) {
    local = local || {}; nuvem = nuvem || {}; tsLocal = tsLocal || {}; tsNuvem = tsNuvem || {}; lapides = lapides || {};
    var map = {}, ts = {}, ids = {};
    Object.keys(local).forEach(function (k) { ids[k] = 1; });
    Object.keys(nuvem).forEach(function (k) { ids[k] = 1; });
    Object.keys(ids).forEach(function (id) {
      var l = local[id], n = nuvem[id];
      if (!(l && typeof l === 'object') && !(n && typeof n === 'object')) return;
      var t = Math.max(Number(tsLocal[id]) || 0, Number(tsNuvem[id]) || 0);
      if (lapides[id] && t <= Number(lapides[id])) return;
      map[id] = juntar(l && typeof l === 'object' ? l : null, n && typeof n === 'object' ? n : null);
      ts[id] = Math.max(t, Number(map[id]._ts) || 0);
    });
    return { map: map, ts: ts };
  }

  /* ---- uso nos estudos -------------------------------------------------- */
  /* `dados` é o `data` do app (quadras com estudos). */
  function usos(dados, eqId) {
    var out = [];
    Object.keys(dados || {}).forEach(function (qid) {
      if (qid === '__config') return;
      ((dados[qid] || {}).estudos || []).forEach(function (s) {
        (s && s.aplicacoes || []).forEach(function (ap) {
          var c = ap && ap.condicoes;
          if (!c || c.equipamentoId !== eqId) return;
          var b = ap.memoriaCalculo && ap.memoriaCalculo.barra, r = b && b.resultado || {};
          out.push({
            qid: qid, sid: s.id, estudo: s.codigo || s.nome || s.id, aplicacao: ap.id, data: ap.data || '',
            estado: (c.equipamentoFicha || {}).estado || null,
            barra: b ? { cvPct: r.cvPct != null ? r.cvPct : null, desvioPct: r.desvioPct != null ? r.desvioPct : null } : null
          });
        });
      });
    });
    return out.sort(function (x, y) { return String(y.data).localeCompare(String(x.data)); });
  }

  /* ---- ficha para imprimir ---------------------------------------------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function quem(e) { return e ? (e.nome || e.por || '') : ''; }
  function eventoTexto(e) {
    var p = [];
    if (e.tipo === 'manutencao') p.push(MANUTENCOES[e.natureza] || '');
    if (e.resultado) p.push(RESULTADOS[e.resultado]);
    if (e.situacao) p.push(SITUACOES[e.situacao]);
    if (e.descricao) p.push(e.descricao);
    if (e.mudancas) p.push(e.mudancas.map(function (m) { return m.campo + ': ' + (m.de || '—') + ' → ' + (m.para || '—'); }).join('; '));
    if (e.motivo) p.push('Motivo: ' + e.motivo);
    if (e.executante) p.push('Executante: ' + e.executante);
    if (e.certificado) p.push('Certificado: ' + e.certificado);
    if (e.padrao) p.push('Padrão: ' + e.padrao);
    if (e.incerteza) p.push('Incerteza: ' + e.incerteza);
    if (e.proxima) p.push('Próxima: ' + brData(e.proxima));
    return p.filter(Boolean).join(' · ');
  }
  function fichaHtml(eq, opt) {
    opt = opt || {};
    var hoje = opt.hoje, e = estado(eq, hoje), us = opt.usos || [];
    /* Volta {css, corpo}: a impressão é a do próprio app (como as etiquetas),
       porque no iPhone instalado abrir outra janela não imprime. */
    var css = '#eqPrintRoot{font:12px/1.45 system-ui,-apple-system,sans-serif;color:#111;background:#fff;padding:6mm}' +
      '#eqPrintRoot h1{font-size:18px;margin:0 0 2px}#eqPrintRoot h2{font-size:13px;margin:16px 0 6px;border-bottom:1px solid #999}' +
      '#eqPrintRoot table{border-collapse:collapse;width:100%}#eqPrintRoot td,#eqPrintRoot th{border:1px solid #bbb;padding:4px 6px;text-align:left;vertical-align:top}' +
      '#eqPrintRoot th{background:#eee}#eqPrintRoot .an{color:#777;text-decoration:line-through}#eqPrintRoot .sub{color:#555}';
    var h = '';
    h += '<h1>' + esc(eq.nome) + (eq.patrimonio ? ' · ' + esc(eq.patrimonio) : '') + '</h1>';
    h += '<div class="sub">Ficha de equipamento · ' + esc(tipoRotulo(eq.tipo)) + ' · estado em ' + esc(brData(hoje)) + ': <b>' + esc(e.rotulo) + '</b>' +
      (e.motivos.length ? ' (' + esc(e.motivos.join('; ')) + ')' : '') + '</div>';
    h += '<h2>Identificação</h2><table>';
    CAMPOS.forEach(function (c) {
      var v = c[0] === 'tipo' ? tipoRotulo(eq.tipo) : eq[c[0]];
      if (txt(v)) h += '<tr><th style="width:32%">' + esc(c[1]) + '</th><td>' + esc(v) + '</td></tr>';
    });
    PRAZOS.forEach(function (k) {
      var p = e.prazos[k];
      if (!p.intervalo && !p.ultimo) return;
      h += '<tr><th>' + esc(ROTULO_PRAZO[k]) + '</th><td>' + (p.intervalo ? 'a cada ' + p.intervalo + ' dias' : 'sem intervalo fixo') +
        (p.ultimo ? ' · última em ' + esc(brData(p.ultimo.data)) : ' · sem registro') + (p.vence ? ' · vence em ' + esc(brData(p.vence)) : '') + '</td></tr>';
    });
    h += '</table><h2>Registros</h2><table><tr><th>Data</th><th>Registro</th><th>Detalhes</th><th>Por</th></tr>';
    ordenar(eq.eventos).forEach(function (ev) {
      var cls = ev.anulado ? ' class="an"' : '';
      h += '<tr' + cls + '><td>' + esc(brData(ev.data)) + '</td><td>' + esc(EVENTOS[ev.tipo] || ev.tipo) + '</td><td>' + esc(eventoTexto(ev)) +
        (ev.anulado ? '<br><i>Anulado: ' + esc(ev.anulado.motivo) + ' (' + esc(quem(ev.anulado)) + ')</i>' : '') + '</td><td>' + esc(quem(ev)) + '</td></tr>';
    });
    h += '</table>';
    if (us.length) {
      h += '<h2>Uso em aplicações</h2><table><tr><th>Data</th><th>Estudo</th><th>Estado no dia</th><th>Calibração da barra</th></tr>';
      us.forEach(function (u) {
        var b = u.barra ? ('CV ' + (u.barra.cvPct != null ? Number(u.barra.cvPct).toFixed(1).replace('.', ',') + '%' : '—') +
          ' · desvio ' + (u.barra.desvioPct != null ? Number(u.barra.desvioPct).toFixed(1).replace('.', ',') + '%' : '—')) : '—';
        h += '<tr><td>' + esc(brData(u.data)) + '</td><td>' + esc(u.estudo) + '</td><td>' + esc(ESTADOS[u.estado] || '—') + '</td><td>' + esc(b) + '</td></tr>';
      });
      h += '</table>';
    }
    h += '<p class="sub" style="margin-top:14px">Gerado pelo Agracta em ' + esc(opt.geradoEm || '') + (opt.por ? ' por ' + esc(opt.por) : '') + '.</p>';
    return { css: css, corpo: h, titulo: 'Ficha de equipamento — ' + eq.nome };
  }

  var API = {
    VERSION: VERSION, TIPOS: TIPOS, SITUACOES: SITUACOES, EVENTOS: EVENTOS, RESULTADOS: RESULTADOS,
    MANUTENCOES: MANUTENCOES, PRAZOS: PRAZOS, ROTULO_PRAZO: ROTULO_PRAZO, ESTADOS: ESTADOS, CAMPOS: CAMPOS,
    tipoRotulo: tipoRotulo, intervalosPadrao: intervalosPadrao, novo: novo, atualizar: atualizar,
    registrar: registrar, anular: anular, ordenar: ordenar, validos: validos, situacao: situacao,
    prazo: prazo, estado: estado, retrato: retrato, rotuloCurto: rotuloCurto, juntar: juntar, juntarMapa: juntarMapa,
    usos: usos, eventoTexto: eventoTexto, fichaHtml: fichaHtml, brData: brData
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (raiz) raiz.EquipamentosCore = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
