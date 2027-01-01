/* AGRACTA — PRANCHA DE GRÁFICOS DO ESTUDO
 *
 * Tirado do app.js na versão 512, sem mudar o corpo de nenhuma função.
 * Aqui moram: o nome do produto ou ativo em inglês (cada parte de uma
 * mistura traduzida por si), o número da aplicação para a prancha, o
 * pacote de dados do estudo que vai para prancha.html (tratamentos,
 * métodos quando variam, avaliações, estatística) e abrir a prancha.
 * A prancha do croqui do mapa continua no app.js.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e uma variável
 * de trabalho (_pranchaMetVaria, falsa); não lê o aparelho nem a nuvem.
 */
/* Nome do produto/ativo para a folha em inglês. Um tratamento pode ser mistura
   ("Produto A + Produto B"): cada parte é traduzida por si, e a que não estiver
   na tabela volta em português. */
function _pranchaNomeEN(nome){
  var T=(typeof window!=='undefined')?window.AtivosEN:null;
  var s=String(nome==null?'':nome).trim();
  if(!T || !s) return s;
  return s.split(/\s\+\s/).map(function(parte){
    var r=T.emIngles(parte.trim());
    return r.nome||parte.trim();
  }).join(' + ');
}
/* Número da aplicação para a prancha: vazio é null (a folha escreve "—"), e
   vento 0 (calmaria) continua 0 — antes "a.ventoIni||null" apagava o zero. */
function _pnum(v){ if(v==null||v==='') return null; var n=Number(String(v).replace(',','.')); return isFinite(n)?n:null; }
var _pranchaMetVaria=false;
/* Nome protegido do tratamento (mesma projeção do dossiê e do relatório),
   ou null quando não há código cego. */
function _pranchaNomeCego(qid,s,q,t){
  try{
    if(!t) return null;
    if(!(s&&s.finalizacao)&&typeof tratExportado==='function'){
      var ex=tratExportado(s,t);
      if(ex&&ex.cego) return ex.nome||t.id;
    }
    if(!window.agConhecimento||typeof window.agConhecimento.projetar!=='function') return null;
    var pj=window.agConhecimento.projetar(qid,s,q), pt=pj&&(pj.tratamentos||[]).find(function(x){return x&&x.id===t.id;});
    if(!pt) return null;
    if(pt.produto&&pt.produto!==t.produto) return pt.produto;
    var it=(t.itemId&&typeof ITENS!=='undefined'&&ITENS&&ITENS[t.itemId]);
    if(it&&it.codigoCego) return it.codigoCego;
    return null;
  }catch(e){ return null; }
}
function _pranchaMascararTexto(txt,qid,s,q){
  var out=String(txt==null?'':txt);
  if(!out||!s||s.finalizacao) return out;
  var pares=[], vistos={}, itMap=(typeof ITENS!=='undefined'&&ITENS)||{};
  function add(n,safe){
    if(typeof n!=='string'||typeof safe!=='string') return;
    var t=n.trim(); if(!t||t===safe) return;
    var k=t.toLowerCase(); if(vistos[k]) return;
    vistos[k]=1; pares.push([t,safe]);
  }
  (s.tratamentos||[]).forEach(function(t){
    var safe=_pranchaNomeCego(qid,s,q,t); if(!safe) return;
    add(t.produto,safe); add(t.produtoOriginal,safe); add(t.ia,safe); add(t.ingredienteAtivo,safe);
  });
  Object.keys(itMap).forEach(function(k){
    var it=itMap[k]; if(it&&it.codigoCego){ add(it.nome,it.codigoCego); add(it.ativos,it.codigoCego); }
  });
  pares.sort(function(a,b){ return b[0].length-a[0].length; });
  pares.forEach(function(p){
    var re=new RegExp(p[0].replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');
    out=out.replace(re,function(){ return p[1]; });
  });
  return out;
}
function _pranchaPayload(qid, sid, variavel){
  var q=data[qid]||{}, s=(q.estudos||[]).find(function(x){ return x && x.id===sid; });
  if(!s) return { erro:'Estudo não encontrado.' };
  s=(typeof normalizeStudy==='function')?normalizeStudy(s):s;
  /* FAIXA ÚNICA POR TRATAMENTO: a folha sai, descritiva. Até a 38ª ela
     recusava ("esta prancha exige replicação"), e o ensaio em faixa ficava
     sem figura nenhuma para o relatório. A recusa protegia uma coisa certa:
     os trechos são SUBAMOSTRAS da mesma faixa, não repetições — se entrassem
     como blocos, sairiam ANOVA, letras e barra de erro medindo a variação
     dentro de um pedaço de terra e chamando isso de efeito do produto.
     Então eles NÃO entram como blocos: cada tratamento vira UMA unidade, com
     a média dos trechos lidos naquela data. A folha cai exatamente no caminho
     de uma repetição (SEM_REP) — sem resíduo, sem teste — e diz, em cada
     legenda, que o valor é a média dos trechos de uma faixa única. */
  var faixa=(s.desenho==='faixas');

  var trats=(s.tratamentos||[]).filter(function(t){ return t && t.id; });
  var reps=Math.max(1, parseInt(s.numRepeticoes)||1);
  if(trats.length<2) return { erro:'A prancha precisa de ao menos 2 tratamentos.' };
  /* Uma repetição: a folha SAI, descritiva — sem ANOVA, letras nem barra de
     erro, porque sem repetição não há resíduo (ver SEM_REP na prancha). Antes
     ela recusava, e um ensaio demonstrativo ficava sem figura nenhuma. */

  if(!variavel){ var vs=_pranchaVariaveis(s); if(!vs.length) return { erro:'Nenhuma variável com nota lançada neste estudo.' }; variavel=vs[0]; }

  var base=_pranchaBase(s);
  var dts=_pranchaDatas(s, variavel, trats, reps, base.data);
  /* tratamento que não se avalia nesta variável sai da folha dela */
  if(dts.trats) trats=dts.trats;
  if(!dts.comData) return { erro:dts.cegamento?'Avaliações de "'+variavel+'" em leitura dupla em andamento: aguarde o fim da leitura dupla.':'Nenhuma avaliação datada com a variável "'+variavel+'".' };
  if(!dts.usadas.length){
    if(!dts.parciais.length) return { erro:'Nenhuma avaliação com data utilizável para "'+variavel+'".' };
    if(faixa) return { erro:'Nenhuma data de "'+variavel+'" tem trecho lido em todos os tratamentos, que é o mínimo para a folha:\n\n• '+
      dts.parciais.map(function(x){ return (isoToBR(x.av.data)||'')+' — '+x.faltam+' tratamento'+(x.faltam>1?'s':'')+' sem trecho'; }).join('\n• ')+
      '\n\nLance ao menos um trecho de cada faixa numa das datas.' };
    return { erro:'Nenhuma data de "'+variavel+'" está com a grade cheia (todo tratamento × bloco), que é o mínimo para a ANOVA:\n\n• '+
      dts.parciais.map(function(x){ return (isoToBR(x.av.data)||'')+' — '+_pranchaFaltaTxt(x.faltam,x.fora)+' (grade de '+(trats.length*reps)+')'; }).join('\n• ')+
      '\n\nComplete uma das datas ou remova os tratamentos que não foram avaliados.' };
  }
  if(dts.degenerado) return { erro:(dts.degenerado==='zero')
    ? ('Não há o que plotar para "'+variavel+'": todas as notas são zero (a ocorrência não aconteceu).')
    : ('Não há o que plotar para "'+variavel+'": a nota é igual em todas as parcelas, então não há variação para analisar.') };
  var avs=dts.usadas;
  /* avisos: a folha sai, mas o usuário precisa saber o que ficou de fora */
  var avisos=[];
  if(dts.cegamento) avisos.push(dts.cegamento+' '+_nP(dts.cegamento,'avaliação','avaliações')+' em leitura dupla em andamento ficaram fora da folha.');
  /* Abrir gráfico é leitura e não se interrompe com pergunta (ver
     openPranchaEstudo). Então a figura sai com a dose em número cru, e o aviso
     diz por quê — antes, o eixo estampava "10 L/ha" numa dose que ninguém
     declarou, e a figura ia para o relatório do cliente com essa autoridade. */
  if(doseUnidadePendente(s)) avisos.push('Unidade da dose não declarada no estudo: as doses saem '+
    'só com o número. Declare a unidade no cadastro do estudo (L/ha, mL/ha, g/ha, kg/ha ou mg/ha) '+
    'e gere a figura de novo.');
  if(dts.parciais.length) avisos.push(dts.parciais.length+' '+_nP(dts.parciais.length,'avaliação','avaliações')+' fora da folha por '+(faixa?'tratamento sem trecho lido':'grade incompleta')+': '+
    dts.parciais.map(function(x){ return (isoToBR(x.av.data)||'')+' ('+(faixa?((x.faltam===1?'falta ':'faltam ')+x.faltam+' tratamento'+(x.faltam>1?'s':'')):_pranchaFaltaTxt(x.faltam,x.fora))+')'; }).join(', '));
  if(dts.semAvaliar && dts.semAvaliar.length) avisos.push(dts.semAvaliar.join(', ')+' fora da folha: não se avalia nesta variável.');
  var _perdTxt=[];
  avs.forEach(function(x){ (x.perdidas||[]).forEach(function(c){ _perdTxt.push(trats[c[0]].id+' bloco '+(c[1]+1)+' em '+(isoToBR(x.av.data)||'')); }); });
  if(_perdTxt.length) avisos.push('Parcela perdida: '+_perdTxt.join(', ')+'. ANOVA sem a parcela e Tukey-Kramer; a média é a de mínimos quadrados.');
  if(dts.descartadasPreAplicacao) avisos.push(dts.descartadasPreAplicacao+' '+_nP(dts.descartadasPreAplicacao,'avaliação anterior à aplicação ficou','avaliações anteriores à aplicação ficaram')+' de fora (linha de base).');
  /* dito ANTES de abrir, como os outros: a figura vai para o relatório, e quem
     a leva precisa saber que ela não tem teste */
  if(faixa) avisos.push('Ensaio em faixas: cada tratamento é uma faixa única e os trechos são subamostras dela. A folha sai descritiva — média dos trechos, curva, AACPD e eficácia de Abbott, sem ANOVA, letras nem barra de erro.');
  else if(reps<2) avisos.push('Uma repetição por tratamento: a folha sai descritiva — valores das parcelas, curva, AACPD e eficácia de Abbott, sem ANOVA, letras nem barra de erro.');
  if(base.fonte==='avaliacao') avisos.push('Sem aplicação ou início registrados: os dias são contados a partir da 1ª avaliação.');
  else if(base.fonte==='inicio') avisos.push('Sem aplicação registrada: os dias são contados a partir do início programado do estudo.');

  /* cubo [trat][bloco][avaliação] — só datas completas chegam aqui.
     Em faixas: um "bloco" só, com a média dos trechos lidos em cada data, e a
     contagem de trechos de cada tratamento em cada data (vai para a folha). */
  var sev=[], trecos=null;
  if(faixa){
    trecos=[];
    trats.forEach(function(t){
      var serie=[], conta=[];
      avs.forEach(function(x){
        var soma=0, n=0;
        for(var r=1;r<=reps;r++){
          var raw=_avNota(x.av,{key:_avRowKey(t.id,r),tratId:t.id,rep:r},variavel,s);
          var v=parseFloat(String(raw==null?'':raw).replace(',','.'));
          if(isFinite(v)){ soma+=v; n++; }
        }
        serie.push(n?soma/n:NaN); conta.push(n);
      });
      sev.push([serie]); trecos.push(conta);
    });
  }
  else trats.forEach(function(t, ti){
    var porBloco=[];
    for(var r=1;r<=reps;r++){
      var serie=[];
      avs.forEach(function(x){
        /* parcela perdida vai sem valor, mesmo que tenha nota antiga */
        if((x.perdidas||[]).some(function(c){ return c[0]===ti && c[1]===r-1; })){ serie.push(null); return; }
        var raw=_avNota(x.av,{key:_avRowKey(t.id,r),tratId:t.id,rep:r},variavel,s);
        serie.push(parseFloat(String(raw==null?'':raw).replace(',','.')));
      });
      porBloco.push(serie);
    }
    sev.push(porBloco);
  });

  /* A MESMA testemunha da tela de resultados (studyTestemunha): antes era a 1ª
     marcada, que podia ser o padrão positivo ou a sem alvo, e a prancha
     mostrava outra eficácia. Sem nenhuma marcada, a prancha avisa. */
  var _semTest=!trats.some(function(t){ return !!t.testemunha; });
  var _idTest=studyTestemunha(s);
  var iTest=trats.findIndex(function(t){ return t.id===_idTest; });
  if(iTest<0) iTest=0;

  var loc=(typeof LOCAIS!=='undefined' && LOCAIS && typeof QLOCAL!=='undefined' && QLOCAL && LOCAIS[QLOCAL[qid]])||{};
  var dd=function(n){ return (n<10?'0':'')+n; };
  var hoje=new Date();
  var autorId=_autorBPL(s);
  var autor=(autorId.nome==='Não identificado'?'':autorId.nome);
  var titulo=s.nome||s.codigo||s.id;
  /* config da variável vem da avaliação mais recente que a define */
  var avRef=(_avCfgDoEstudo(s,variavel)||avs[avs.length-1].av);
  var _vc=_avCfg(avRef,variavel);
  var escalaTxt=(_vc.tipo==='escala')?(_vc.escalaNome||('Escala de notas '+(_vc.escalaMin||0)+'–'+_vc.escalaMax)):'';
  /* estimativa visual feita com escala diagramática: a legenda da figura diz qual */
  var _diag=(typeof EscalaDiagramatica!=='undefined')?EscalaDiagramatica.daConfig(((avRef&&avRef.varcfg)||{})[variavel]):null;
  if(_diag) escalaTxt=(escalaTxt?escalaTxt+'; ':'')+'Estimativa visual com a escala diagramática '+(_diag.id==='personalizada'?(_diag.ref?'de '+_diag.ref:'declarada no protocolo'):'de '+_diag.curto);
  /* cultura: o estudo manda, a quadra é o padrão */
  var _cultura=studyCultura(s,q);

  return {
    estudo:{
      codigo:(s.codigo||s.nome||s.id), autor:autor,
      data:{ pt:dd(hoje.getDate())+'/'+dd(hoje.getMonth()+1)+'/'+hoje.getFullYear(),
             en:hoje.getFullYear()+'-'+dd(hoje.getMonth()+1)+'-'+dd(hoje.getDate()) },
      delineamento:(function(){
        var d={ blocos:(faixa?1:reps), parcelaM2:null, parcela:'', caldaLha:null,
                /* DIC: a prancha rodava blocos ao acaso em todo estudo, e o
                   bioensaio inteiramente casualizado saía com linha de Blocos */
                dic:(!faixa && s.desenho==='dic'),
                /* DQL e subdividida: a folha mostra as médias; o teste é o da
                   estatística completa (erro de linha/coluna, erro a/b). */
                outro:((s.desenho==='dql'||s.desenho==='subdividida')?s.desenho:null) };
        if(faixa){
          var todos=[].concat.apply([], trecos);
          d.faixa={ trecosMin:Math.min.apply(null,todos), trecosMax:Math.max.apply(null,todos),
                    trecosPlanejados:reps, trecos:trecos };
        }
        return d;
      })(),
      /* alvo = a variável avaliada (Mancha angular, Cercospora...): a prancha já sabe
         usar em todas as legendas, e sem isso toda folha saía sem dizer o alvo.
         escala = a escala diagramática, quando a variável for do tipo escala. */
      /* O ALVO é o que se combate — "Ferrugem asiática", "Ácaro-da-leprose" —
         e não o nome da coluna medida. Vinha da variável por falta de campo
         próprio, e por isso saía "Alvo: Mortalidade" no rodapé. Agora vem do
         cadastro do estudo; sem preencher, cai na variável como antes. */
      alvo:((s.alvo||'').trim() || variavel),
      alvoSci:((s.alvoSci||'').trim()),
      tipoEstudo:(s.tipoEstudo||''),
      /* CAMPO ou BANCADA — dito, não deduzido. A folha vinha adivinhando o mundo
         pelo sentido da variável, e por isso um bioensaio saía intitulado "curva
         de progresso da doença". Quem sabe é a quadra. */
      contexto:((typeof isQuadraLab==='function' && isQuadraLab(qid))?'lab':'campo'),
      /* centro da quadra, para a prancha buscar o clima do período (só campo) */
      ll:(function(){ try{ if(typeof isQuadraLab==='function' && isQuadraLab(qid)) return null;
            var c=(typeof quadraCenter==='function')?quadraCenter(qid):null;
            return (c && isFinite(c[0]) && isFinite(c[1])) ? [+c[0],+c[1]] : null; }catch(e){ return null; } })(),
      labTipo:((typeof estudoLabTipo==='function' && estudoLabTipo(qid,s))||''),
      /* a contagem do tempo que o estudo declarou (horas na bancada) */
      tempoUnidade:(s.avalUnidade==='horas'?'horas':'dias'),
      /* N e sub: quantos INDIVÍDUOS a parcela tem. Num bioensaio "n = 4" são os
         potes; o que sustenta o resultado são os 4 × 10 = 40 ácaros. A figura
         precisa dos dois números para dizer a verdade sobre o tamanho amostral. */
      variavel:{ nome:variavel, tipo:_avTipo(avRef,variavel), sentido:_avSentido(avRef,variavel),
                 N:(_vc.N||0), sub:(_vc.sub||1),
                 /* altura, produtividade, peso: medida, não dano — a prancha
                    troca a eficácia de Abbott pela diferença sobre a testemunha */
                 medida:_avEhMedida(avRef,variavel) },
      /* Identificação: o ESTUDO manda, a QUADRA é o padrão. A quadra já sabe
         cultivar e plantio; o estudo pode discordar (mesma quadra, outro
         ensaio) ou completar o que a quadra não tem. */
      variedade:studyVariedade(s,q),
      plantio:studyPlantio(s,q),
      refDAA:base.fonte,
      pt:{ titulo:titulo, local:(loc.nome||''), cultura:_cultura, safra:'', escala:escalaTxt },
      en:{ titulo:titulo, local:(loc.nome||''), cultura:_cultura, safra:'', escala:escalaTxt }
    },
    semTestemunha: _semTest,
    tratamentos: (_pranchaMetVaria=(typeof studyMetodosVariam==='function'&&studyMetodosVariam(s,qid)), trats).map(function(t,i){
      /* Drone e costal no mesmo estudo: T2 e T3 têm o mesmo produto e a mesma
         dose, e na figura saíam idênticos — a diferença entre eles É o método.
         Quando os métodos variam, ele vai junto da dose em todas as vistas. */
      var _met=''; try{ if(_pranchaMetVaria && !_tratSemAplicacao(t)) _met=APLIC_METODOS_CURTO[tratMetodo(s,qid,t)]||''; }catch(e){}
      var _dTxt=doseTextoDe(s, t.dose);
      /* O campo `en` sempre existiu no contrato da prancha e sempre recebeu o
         nome em português — então o botão EN produzia uma figura em inglês com
         "tebuconazol" no eixo. Agora ele passa pela tabela de nomes ISO.
         Sem entrada na tabela, volta o português: nome não traduzido é
         visivelmente português, nome inventado passa por inglês. */
      /* Código cego: a prancha escrevia o nome inteiro do produto (testadores
         26/12, D1). Só o texto do nome muda; o desenho é o mesmo. */
      var _cego=_pranchaNomeCego(qid,s,q,t);
      var _isMist=/\+/.test(String(t.dose||''));
      if(_cego) return { id:t.id, pt:_cego, en:_cego, ia:'—', iaEn:'',
               dose:_isMist?null:(parseFloat(String(t.dose||'').replace(',','.'))||0),
               doseTxt:(_met?((_dTxt?_dTxt+' · ':'')+_met):_dTxt), metodo:_met,
               doseUnid:doseUnidadeDe(s, t.dose), gia:'', testemunha:(i===iTest) };
      return { id:t.id, pt:(t.produto||t.id), en:_pranchaNomeEN(t.produto||t.id),
               /* campos de hoje primeiro (ingredienteAtivo, concentracaoAtivo), os
                  antigos (ia, gia) só de reserva: a folha saía com "—" no estudo
                  cadastrado na versão atual (achados do Antigravity, 23/12) */
               ia:(t.ingredienteAtivo||t.ia||'—'), iaEn:_pranchaNomeEN(t.ingredienteAtivo||t.ia||''),
               dose:_isMist?null:(parseFloat(String(t.dose||'').replace(',','.'))||0),
               doseTxt:(_met?((_dTxt?_dTxt+' · ':'')+_met):_dTxt),   /* já com unidade; preserva mistura "500 + 300" */
               metodo:_met,
               doseUnid:doseUnidadeDe(s, t.dose),
               gia:(t.concentracaoAtivo||t.gia||''), testemunha:(i===iTest) };
    }),
    /* Eixo do tempo em DIAS (HAT vira fração) — a AACPD integra por trapézio
       sobre ele. `momentos` é só o rótulo: "2 HAT", "7 DAA". */
    daa: avs.map(function(x){ return x.mom?x.mom.dias:x.daa; }),
    momentos: avs.map(function(x){ return x.mom?x.mom.rotulo:(x.daa+' DAA'); }),
    blocos: Array.from({length:(faixa?1:reps)},function(_,i){ return i+1; }),
    sev: sev,
    /* [tratamento, bloco, avaliação] nos índices acima */
    perdidas: [].concat.apply([], avs.map(function(x, di){ return (x.perdidas||[]).map(function(c){ return [c[0], c[1], di]; }); })),
    avaliacoes: avs.map(function(x){
      return { daa:x.daa, data:{ pt:(isoToBR(x.av.data)||''), en:(x.av.data||'') } };
    }),
    aplicacoes: (s.aplicacoes||[]).map(function(a,i){
      /* clima do início da aplicação pelo mesmo caminho da ficha (_aplClimaIni:
         início, carimbo ou condições anotadas). tempIni/urIni/ventoIni são de
         estudo antigo e ficam de reserva; a folha saía sem clima (achados, 23/12). */
      var _ci={}; try{ _ci=(typeof _aplClimaIni==='function')?(_aplClimaIni(a)||{}):{}; }catch(e){ _ci={}; }
      var _ou=function(x,y){ var n=_pnum(x); return n!=null?n:_pnum(y); };
      return { n:i+1, data:{ pt:(isoToBR(a.data)||''), en:(a.data||'') },
               estadio:(a.bbch||''), vol:_pnum(a.volume), temp:_ou(_ci.temp,a.tempIni),
               ur:_ou(_ci.umidade,a.urIni), vento:_ou(_ci.vento,a.ventoIni), bico:(a.bico||'') };
    }),
    variavel: variavel,
    /* BPL: a folha forense precisa das duas datas de cada registro (quando o
       evento aconteceu × quando foi digitado), de onde e com que clima, de quem
       assinou, e da trilha de auditoria do estudo. Nada disso é derivável da
       matriz de notas — tem de viajar junto. */
    bpl: {
      /* Registros antigos podiam trazer o e-mail em `autor`. Resolve o nome no
         cadastro da MESMA conta e mantém o e-mail em campo técnico separado. */
      autor: autorId.nome,
      autorEmail: autorId.email,
      finalizado: !!(s.finalizado || s.finalizacao),
      finalizadoEm: (s.finalizadoEm || (s.finalizacao&&s.finalizacao.em) || null),
      registros: []
        .concat((s.aplicacoes||[]).map(function(a){ return _forenseDe(a,'APL'); }))
        .concat((s.avaliacoes||[]).filter(function(a){
          return !(a&&a.duplaLeitura&&typeof AvaliacaoCore!=='undefined'&&AvaliacaoCore.emCegamento(s,a));
        }).map(function(a){ return _forenseDe(a,'AV'); }))
        .filter(Boolean),
      /* Achados que não pertencem a um registro isolado: "avaliação antes da
         aplicação" só existe quando se olham os dois. Vão à parte, e a folha os
         mostra na mesma lista de achados. */
      achadosEstudo:(function(){ try{ return _forenseAchadosEstudo(s, qid); }catch(e){ return []; } })(),
      trilha: ((s.avaliacoes||[]).some(function(a){ return a&&a.duplaLeitura&&typeof AvaliacaoCore!=='undefined'&&AvaliacaoCore.emCegamento(s,a); })
        ? []
        : (s.audit||[]).map(function(e){
            var qd=new Date(e.ts||0);
            var id=_identidadeBPL(e.user,e.por);
            return { quando: (isNaN(qd) ? '' : _agFormatDateTime(qd,{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})),
                     quem: id.nome, email:id.email, acao: (e.action || ''), detalhe: _pranchaMascararTexto(e.details || '',qid,s,q) };
          }))
    },
    avisos: avisos
  };
}
function openPranchaEstudo(qid, sid, variavel, vista){
  var p;
  try{ p=_pranchaPayload(qid, sid, variavel); }
  catch(e){ alert('Não foi possível montar a prancha: '+e.message); return; }
  if(p && p.erro){ alert(p.erro); return; }
  /* o dossiê pode abrir a prancha já na folha certa (ex.: a do clima) */
  if(p && vista) p.vista=String(vista);
  /* Abrir um gráfico é leitura, não assinatura: nunca interromper a prancha com
     um prompt inesperado. Se faltar nome, a folha continua honesta (não usa o
     e-mail como pessoa) e orienta onde cadastrar. A rubrica/finalização ainda
     exige a identificação no momento do ato. */
  if(p&&p.bpl&&p.bpl.autor==='Não identificado'){
    var atualEmail=''; try{ atualEmail=String((typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'').toLowerCase(); }catch(e){}
    if(!p.bpl.autorEmail || (atualEmail&&String(p.bpl.autorEmail).toLowerCase()===atualEmail)){
      if(typeof _stxToast==='function') _stxToast('⚠ Responsável sem nome cadastrado. Use menu → Meu nome e assinatura.');
    }else if(typeof _stxToast==='function'){
      _stxToast('⚠ O responsável deste estudo ainda não tem nome cadastrado. O e-mail ficará apenas como ID técnico.');
    }
  }
  /* a folha sai, mas o que ficou de fora precisa ser dito ANTES — senão o gráfico
     parece completo e não é (o que vale relatório em BPL) */
  if(p && p.avisos && p.avisos.length && typeof _stxToast==='function'){ var _av='⚠ '+p.avisos.join(' · '); /* aviso longo some em 1,9 s antes de ser lido */ _stxToast(_av, Math.min(12000, Math.max(4000, _av.length*60))); }
  try{ localStorage.setItem('agracta-prancha-handoff', JSON.stringify(p)); }
  catch(e){ alert('Não foi possível preparar os dados da prancha.'); return; }
  _openPranchaFrame('prancha.html', 'Gráficos — '+(p.estudo.codigo||''));
}
