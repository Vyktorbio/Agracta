/* AGRACTA — TELA DO CADASTRO DO ESTUDO
 *
 * Tirado do app.js na versão 523, sem mudar o corpo da função.
 * Aqui mora renderStudyEditModal: desenha a etapa do assistente em que a
 * pessoa está (Protocolo, Execução, Delineamento, Programação), com os
 * tratamentos e as misturas, o método, o desenho das parcelas, a janela do
 * protocolo, as avaliações programadas e os avisos de cada campo.
 *
 * Script clássico, carregado antes do app.js: continua global, com o mesmo
 * nome. Ao carregar, este arquivo só define a função; não lê o aparelho
 * nem a nuvem.
 */
function renderStudyEditModal(){
  var s=workingStudy;
  var q=data[curV]||{};

  var h='<div class="se-head"><h3>'+((data[curV].estudos||[]).find(function(x){return x.id===s.id})?'Editar protocolo e execução':'Novo estudo')+'</h3><button class="se-x" onclick="seFecharPerguntando()" aria-label="Fechar formulário do estudo" title="Fechar">×</button></div>';
  if(typeof contextoDeCampo==='function') h+=contextoDeCampo(curV,s);


  var po=s.protocoloOrigem||{}, pm=s.protocolo||{};
  h+=_seWizardNav();
  h+='<div class="se-step'+(studyEditStep===1?' is-active':'')+'" data-step="1">';
  h+='<div style="margin:0 0 14px;padding:14px;border:1px solid rgba(52,209,120,.25);border-radius:14px;background:var(--gp-s1,#141816)">'+
    '<div style="font-size:13px;font-weight:850;color:var(--gp-green,#34d178)">Protocolo da planilha</div>'+
    '<div style="font-size:10px;color:var(--gp-text-3,#727c75);line-height:1.45;margin:3px 0 9px">Abra o modelo preenchido ou cole a planilha abaixo. O que for reconhecido entra no estudo.</div>'+
    '<div style="display:flex;gap:7px;flex-wrap:wrap"><button type="button" onclick="document.getElementById(\'protoFile\').click()" style="background:var(--gp-green-deep,#1d7a44);color:#fff;border:1px solid rgba(255,255,255,.10);border-radius:10px;padding:9px 14px;font-weight:750;cursor:pointer">Abrir .xls/.xlsx</button>'+
    '<input id="protoFile" type="file" accept=".xls,.xlsx,.xlsm" onchange="importStudyProtocolFile(this)" style="display:none">'+
    '<button type="button" onclick="var x=document.getElementById(\'protoPasteBox\');x.style.display=x.style.display===\'none\'?\'block\':\'none\'" style="background:var(--gp-s2,#1a1f1c);color:var(--gp-text-2,#a7b0aa);border:1px solid var(--gp-line-2,rgba(255,255,255,.16));border-radius:10px;padding:9px 14px;font-weight:750;cursor:pointer">Copiar e colar</button></div>'+
    '<div id="protoPasteBox" style="display:none;margin-top:9px"><textarea id="protoPaste" rows="5" placeholder="No Excel/Sheets: selecione tudo a partir de A1, copie e cole aqui." style="width:100%;box-sizing:border-box;background:var(--gp-s2,#0f1211);color:var(--gp-text,#e9ede9);border:1px solid var(--gp-line-2,rgba(255,255,255,.16));border-radius:11px;padding:8px;font:11px/1.4 ui-monospace,Menlo,monospace"></textarea><button type="button" onclick="importStudyProtocolPaste()" style="width:100%;margin-top:6px;background:var(--gp-green-deep,#1d7a44);color:#fff;border:1px solid rgba(255,255,255,.10);border-radius:10px;padding:10px;font-weight:800;cursor:pointer">Ler e preencher o estudo</button></div>'+
    (po.nome?'<div style="margin-top:9px;padding-top:8px;border-top:1px solid var(--gp-line,rgba(255,255,255,.09));font-size:10px;color:var(--gp-text-3,#727c75)"><b style="color:var(--gp-text,#e9ede9)">'+esc(po.nome)+'</b> · '+(pm.cultura?esc(pm.cultura):'cultura não informada')+(pm.cultivar?' · '+esc(pm.cultivar):'')+' · '+s.tratamentos.length+' tratamentos · '+s.avaliacoes.length+' avaliações<br><span style="color:var(--gp-text-3,#727c75)">A quadra e o mapa não são alterados pela importação.</span></div>':'')+
    '</div>';

  h+='<div class="se-field"><label>Código do estudo <span class="req">*</span></label>';
  /* O exemplo fixo "EST-2026-0847" parecia um código já preenchido, e o
     Continuar recusava. Agora o estudo novo vem com o próximo número livre do
     ano, editável. */
  var _codSug=_codigoEstudoSugerido();
  if(!String(s.codigo||'').trim() && !(data[curV].estudos||[]).some(function(x){return x.id===s.id;}) && _codSug) s.codigo=_codSug;
  h+='<input type="text" id="seCodigo" value="'+esc(s.codigo)+'" placeholder="'+esc(_codSug||'EST-AAAA-0001')+'" class="se-codigo-input"></div>';


  if(isQuadraLab(curV)){
    /* LABORATÓRIO ÚNICO: uma lista só de ensaios. O ensaio escolhido decide o
       método (mortalidade × crescimento/severidade); "Folha destacada" existe
       com inseto e com fungo, e a opção diz qual. */
    var _area=estudoLabTipo(curV,s);
    h+='<div class="se-field"><label>Tipo de estudo</label><select id="seTipoEstudo" onchange="seTrocarTipoLab(this.value)"><option value="">—</option>';
    var _achou=false;
    LAB_TIPO_OPCOES.forEach(function(o){
      var v=o[0]+'|'+o[1], on=(s.tipoEstudo===o[0] && (!o[1] || o[1]===_area || TIPO_LAB_AREA[o[0]]));
      if(on && _achou) on=false; if(on) _achou=true;
      h+='<option value="'+esc(v)+'"'+(on?' selected':'')+'>'+esc(o[2])+'</option>';
    });
    if(s.tipoEstudo && !_achou) h+='<option value="'+esc(s.tipoEstudo+'|')+'" selected>'+esc(s.tipoEstudo)+'</option>';
  }else{
  h+='<div class="se-field"><label>Tipo de estudo</label><select id="seTipoEstudo"><option value="">—</option>';
  /* Ensaio de bancada (placa, folha destacada, arena, planta inoculada) não é
     tipo de campo: no campo a lista fica só com o que se faz em parcela. */
  var _tipos=TIPOS_ESTUDO.filter(function(t){ return !TIPO_LAB_AREA[t] && t!=='Folha destacada'; });
  if(s.tipoEstudo && _tipos.indexOf(s.tipoEstudo)<0) _tipos.push(s.tipoEstudo);
  _tipos.forEach(function(t){ h+='<option value="'+esc(t)+'"'+(t===s.tipoEstudo?' selected':'')+'>'+esc(t)+'</option>'; });
  }
  h+='</select><div class="e-hint">Põe primeiro as variáveis desse tipo de ensaio ao tocar em "+ coluna" na avaliação.</div></div>';

  h+='<div class="se-field"><label>Descrição / objetivo</label>';
  var _labD=false; try{ _labD=isQuadraLab(curV); }catch(e){}
  h+='<textarea id="seDescricao" placeholder="'+(_labD?'Ex.: Mortalidade de lagarta-do-cartucho exposta a concentrações crescentes do produto em Torre de Potter':'Ex.: Avaliação de eficácia de fungicidas sistêmicos no controle de ferrugem asiática')+'" rows="3">'+esc(s.descricao)+'</textarea></div>';

  /* TAMANHO DA PARCELA — fica na etapa PROTOCOLO, e não junto das repetições.
     Até aqui ele só existia vindo da planilha do protocolo importada; quem
     cadastrava o estudo na mão não tinha onde digitar, e o croqui no mapa
     recusava desenhar dizendo "falta o tamanho da parcela no protocolo" —
     mandando preencher num lugar que não existia.
     Está aqui porque foi aqui que o usuário veio procurar, e porque é aqui que
     o dado mora (protocolo.tamanhoParcela). É o MESMO campo que a calculadora
     e a planilha leem: um valor só, uma verdade só. */
  var _pDim=(typeof _parseParcelaDim==='function')?_parseParcelaDim((s.protocolo||{}).tamanhoParcela):null;
  /* Na bancada a parcela é o pote (descrito na arena): o campo fica no DOM,
     escondido, porque a sincronização do cadastro conta com ele — e assim o que
     já veio de uma planilha não se perde. */
  h+='<div class="se-field"'+(_labD?' style="display:none"':'')+'><label>Tamanho da parcela</label>'+
     '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">'+
     '<input type="text" inputmode="decimal" id="seParcelaComp" value="'+(_pDim?String(_pDim.comprimento).replace('.',','):'')+'" placeholder="comprimento" style="width:136px">'+
     '<span style="color:var(--gp-text-3,#8aa88a)">×</span>'+
     '<input type="text" inputmode="decimal" id="seParcelaLarg" value="'+(_pDim?String(_pDim.largura).replace('.',','):'')+'" placeholder="largura" style="width:136px">'+
     '<span style="color:var(--gp-text-3,#8aa88a)">m</span></div>'+
     '<div class="e-hint">O maior valor é o comprimento, no sentido do plantio.</div></div>';
  h+='</div><div class="se-step'+(studyEditStep===2?' is-active':'')+'" data-step="2">';
  var _execLoc=_studyPanelLocal(curV);
  h+='<div class="se-section-title">Primeira execução</div><div class="e-hint" style="margin:-2px 0 12px;padding:9px 10px;border:1px solid var(--gp-line,rgba(255,255,255,.09));border-radius:9px">Este protocolo será executado em <b>'+esc(_execLoc.nome)+'</b> · <b>'+esc(quadraNome(curV))+'</b>. Os campos abaixo caracterizam esta execução; o protocolo permanece identificado separadamente na etapa 1.</div>';

  /* IDENTIFICAÇÃO — o que aparece no rodapé de toda figura do relatório.
     Isto morava só na prancha, e ele redigitava a cada folha. É do ESTUDO:
     cultura, variedade e plantio vêm prontos da quadra e ficam editáveis (nem
     toda quadra tem tudo preenchido); alvo e nome científico não existem em
     lugar nenhum e passam a existir aqui. O que for salvo aqui é o que a
     prancha usa — lá sobra só o título da figura. */
  var _q0 = data[curV] || {};
  h+='<div class="se-section-title">Identificação (vai no rodapé das figuras)</div>';
  h+='<div class="se-row">';
  var _labI=false, _labT=''; try{ _labI=isQuadraLab(curV); _labT=estudoLabTipo(curV,s)||''; }catch(e){}
  /* O catálogo de alvos (alvos-catalogo.js) já sabe o binômio: o campo sugere
     pelo nome usado no campo e escolher um preenche o nome científico. */
  var _alvDl=''; try{ if(typeof window.alvosBuscar==='function'){ var _cAl=s.cultura||_q0.cultura||''; var _ch=window.alvosCultura&&window.alvosCultura(_cAl); var _base=_ch?window.ALVOS_POR_CULTURA[_ch]:window.ALVOS_TODOS; _alvDl='<datalist id="seAlvoDl">'+(_base||[]).slice(0,300).map(function(a){ return '<option value="'+esc(a.comum)+'">'+esc(a.cientifico)+'</option>'; }).join('')+'</datalist>'; } }catch(e){}
  h+='<div class="se-field"><label>Alvo</label><input type="text" id="seAlvo" list="seAlvoDl" oninput="seAlvoCatalogo()" onchange="seAlvoCatalogo()" value="'+esc(s.alvo||'')+'" placeholder="'+(_labI?(_labT==='Fitopatologia'?'Mofo-branco':'Lagarta-do-cartucho'):'Ferrugem asiática')+'">'+_alvDl+'</div>';
  h+='<div class="se-field"><label>Nome científico <span style="opacity:.6">itálico na figura</span></label><input type="text" id="seAlvoSci" value="'+esc(s.alvoSci||'')+'" placeholder="'+(_labI?(_labT==='Fitopatologia'?'Sclerotinia sclerotiorum':'Spodoptera frugiperda'):'Phakopsora pachyrhizi')+'"></div>';
  h+='</div>';
  h+='<div class="se-row">';
  h+='<div class="se-field"><label>Cultura</label><input type="text" id="seCultura" value="'+esc(s.cultura||'')+'" placeholder="'+esc(_q0.cultura||'Soja')+'"></div>';
  h+='<div class="se-field"><label>Variedade</label><input type="text" id="seVariedade" value="'+esc(s.variedade||'')+'" placeholder="'+esc(_q0.cultivar||'BMX Potência RR')+'"></div>';
  /* Plantio não existe na bancada; escondido (não removido) pelo mesmo motivo do tamanho da parcela. */
  h+='<div class="se-field"'+(_labI?' style="display:none"':'')+'><label>Plantio</label><input type="date" id="sePlantio" value="'+esc(_plantioISO(s.plantio))+'"></div>';
  h+='</div>';
  h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">'+
     /* Os três já chegam preenchidos com o que está na quadra; "em branco"
        descrevia uma tela que a pessoa não via. */
     ((_q0.cultura||_q0.cultivar||_q0.plantio)?('Vem da quadra ('+[_q0.cultura,_q0.cultivar,(_q0.plantio?isoToBR(_plantioISO(_q0.plantio)):'')].filter(Boolean).map(esc).join(' · ')+'). Mude só se este estudo for diferente.'):'Vazio, a figura usa o que estiver na quadra.')+'</div>';

  /* §7-bis. Na bancada isto não existe: o momento do tratamento é o "Dia do
     tratamento" logo abaixo, e deixar os dois no mesmo formulário criava duas
     noções concorrentes de quando o tratamento aconteceu. Os campos somem em vez
     de virem vazios — saveStudyV2 lê com if(x), então some é preserva. */
  if(isQuadraLab(curV)){
    h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">Bancada: o momento do tratamento é o <b>Dia do tratamento</b>, na programação de avaliações abaixo. Não há série de aplicações com intervalo em dias.</div>';
  }else{
    h+='<div class="se-row">';
    h+='<div class="se-field"><label>1ª aplicação</label><input type="date" id="seDataInicio" value="'+esc(s.dataInicio)+'"></div>';
    h+='<div class="se-field"><label>Nº aplicações</label><input type="number" inputmode="numeric" id="seNumAp" value="'+s.numAplicacoes+'" min="1" max="20"></div>';
    h+='<div class="se-field"><label>Intervalo (dias)</label><input type="number" inputmode="numeric" id="seIntervalo" value="'+s.intervaloDias+'" min="0" max="90"></div>';
    h+='</div>';
    h+='<div class="se-feriados" id="seAplFeriados" data-ini="seDataInicio" data-int="seIntervalo" data-num="seNumAp" data-tipo="Aplicação">'+_seFeriadosTexto(s.dataInicio,s.intervaloDias,s.numAplicacoes,'Aplicação')+'</div>';
    h+=janelaCampoHtml(s);
  }
  h+='</div><div class="se-step'+(studyEditStep===4?' is-active':'')+'" data-step="4">';

  /* Quadra de laboratório troca "Preparo de calda" por "Preparo no laboratório":
     os mesmos valores que a calculadora de diluição vai precisar. Em quadra de
     campo nada muda. */
  if(isQuadraLab(curV)){
    var _fo=s.labFonteTipo||'gL';
    /* Grânulo não se dilui: pesa-se por pote (mg e nº de pellets saem da arena,
       logo abaixo). Volume, fonte e solução-mãe ali eram perguntas sem uso. */
    var _gran=(s.metodoAplicacao==='granulado');
    if(!_gran){
    h+='<div class="se-section-title">Preparo no laboratório</div>';
    h+='<div class="se-row">';
    h+='<div class="se-field"><label>'+(s.tipoEstudo==='Fungo in vitro'?'Volume de meio (mL)':'Volume do pote (mL)')+'</label><input type="text" inputmode="decimal" id="seLabVol" value="'+(s.labVolumeMl||50)+'"></div>';
    h+='<div class="se-field"><label>Fonte do produto</label><select id="seLabFonte">'+
      ['gL','gkg','mae','puro'].map(function(k){
        var rot={gL:'Rótulo (g/L)',gkg:'Rótulo (g/kg)',mae:'Solução-mãe (ppm)',puro:'Reagente puro (100%)'}[k];
        return '<option value="'+k+'"'+(k===_fo?' selected':'')+'>'+rot+'</option>';
      }).join('')+'</select></div>';
    h+='<div class="se-field"><label>Valor da fonte</label><input type="text" id="seLabFonteValor" value="'+esc(s.labFonteValor==null?'':String(s.labFonteValor))+'" placeholder="ex.: 340" inputmode="decimal"'+(_fo==='puro'?' disabled':'')+'></div>';
    h+='</div>';
    h+='<div class="se-row">';
    h+='<div class="se-field"><label>Pureza (%) <span style="opacity:.6">opcional</span></label><input type="text" id="seLabPureza" value="'+esc(s.labPureza==null?'':String(s.labPureza))+'" placeholder="100" inputmode="decimal"></div>';
    h+='<div class="se-field"><label>Densidade (g/mL) <span style="opacity:.6">opcional</span></label><input type="text" id="seLabDens" value="'+esc(s.labDensidade==null?'':String(s.labDensidade))+'" placeholder="1,00" inputmode="decimal"></div>';
    h+='</div>';
    h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">Já vêm prontos na calculadora de laboratório deste estudo. '+(s.tipoEstudo==='Fungo in vitro'?'Volume de meio que recebe o produto antes de verter nas placas.':'O volume do pote costuma ser o do falcon (50 mL).')+' Densidade é obrigatória quando a fonte é g/kg.</div>';
    }
    /* Bioensaio de bancada: o protocolo (Torre de Potter ou placa) é escrito aqui,
       uma vez. A placa não tem arena de pote — a unidade é a própria placa. */
    var _bioM='';
    try{ _bioM=bioensaioMetodo(s,curV); h+=bioensaioEditorHtml(s); }catch(e){}
    if(_bioM!=='placa') h+=arenaEditorHtml(s);
  }else{
    h+='<div class="se-section-title">Preparo de calda</div>';
    h+='<div class="se-row">';
    h+='<div class="se-field"><label>Volume morto (mL)</label><input type="text" inputmode="decimal" id="seVolMorto" value="'+(s.volumeMorto||0)+'"></div>';
    h+='<div class="se-field"><label>Nº de frascos / preparo</label><input type="number" inputmode="numeric" id="seNumFrascos" value="'+(s.numFrascos||1)+'" min="1" step="1"></div>';
    /* O campo aceita a UNIDADE, e não só o número. Ele fica ao lado de "Volume
       morto (mL)", e digitar 200 pensando na unidade do vizinho é o erro natural —
       aconteceu, e virou "frasco 200 L" num preparo de 62 mL. Número puro continua
       significando litros, para não mudar nenhum estudo já cadastrado; quem
       escrever "200 mL" é entendido. E a dica embaixo diz o que foi entendido,
       porque um campo que interpreta sem mostrar o resultado troca uma armadilha
       por outra. */
    /* A unidade virou um seletor ao lado do número: com mL pré-escolhido para
       costal e bancada, "2000" é 2 L, e não 2000 L (achado de uso, 09/12/2026). */
    var _capU=_capFrascoUnidadeInicial(s, curV), _capLimR=_capFrascoLimiteL(s, curV);
    /* Linha própria: espremido em um terço da linha, o número não aparecia. */
    h+='</div><div class="se-row">';
    h+='<div class="se-field"><label>Capacidade do frasco</label><div style="display:flex;gap:6px;max-width:260px">'+
       '<input type="text" inputmode="decimal" id="seCapFrasco" placeholder="0 = não conferir" value="'+esc(_capFrascoNumero(s.capacidadeFrasco,_capU))+'" oninput="_seCapDica()" style="flex:1;min-width:0">'+
       '<select id="seCapUnid" onchange="_seCapDica()" style="width:76px" aria-label="Unidade da capacidade do frasco">'+
       ['mL','L'].map(function(u){ return '<option value="'+u+'"'+(u===_capU?' selected':'')+'>'+u+'</option>'; }).join('')+
       '</select></div><div class="e-hint" id="seCapDica" style="margin:2px 0 0">'+
       /* Estudo antigo com valor acima do que cabe no equipamento: o aviso já
          aparece ao abrir, não só depois de mexer no campo. */
       (s.capacidadeFrasco>_capLimR?'Gravado: <b>'+esc(String(s.capacidadeFrasco).replace('.',','))+' L</b> — <b style="color:var(--ag-warn,#b7791f)">acima de '+esc(String(_capLimR))+' L para este método: confira a unidade</b>':'')+
       '</div></div>';
    h+='</div>';
    h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">Já vêm prontos na calculadora de aplicação deste estudo. Volume morto = calda que sobra no equipamento. Capacidade 0 = não conferir se a calda cabe nos frascos.</div>';
  }

  h+='<div class="se-section-title">Avaliações (programação)</div>';
  /* CAMPO conta em dias e o intervalo é regular. BANCADA conta em HORAS e os
     momentos não são regulares — 2, 12, 24, 48, 72 h. Forçar "a cada X" ali
     obrigava a digitar avaliação por avaliação, e sem o momento declarado duas
     leituras do mesmo dia se engoliam. */
  /* Bioensaio: a contagem e os momentos têm padrão de método — a Torre de Potter
     lê em horas (24, 48, 72 h); a placa, em dias, até a testemunha chegar à borda. */
  var _bioMA=''; try{ _bioMA=bioensaioMetodo(s,curV); }catch(e){}
  var _emH=(s.avalUnidade==='horas')||(!s.avalUnidade && _bioMA==='potter'), _lab=isQuadraLab(curV);
  /* A sugestão segue a unidade escolhida: "Momentos (dias)" com "24, 48, 72"
     (que são horas) induzia a programar leituras para daqui a 72 dias. */
  var _momSug=_emH?((_bioMA==='potter')?'24, 48, 72':''):(_bioMA==='placa'?'1, 2, 3, 4, 5, 6, 7':(_bioMA==='potter'?'1, 2, 3':''));
  if(_lab){
    h+='<div class="se-field"><label>Contagem do tempo</label><select id="seAvalUnid" onchange="_seTrocaContagem()">'+
       '<option value="horas"'+(_emH?' selected':'')+'>Horas após o tratamento (HAT)</option>'+
       '<option value="dias"'+(_emH?'':' selected')+'>Dias após a aplicação (DAA)</option>'+
       '</select></div>';
  }
  h+='<div class="se-row">';
  h+='<div class="se-field"><label>'+(_lab?'Dia do tratamento':'1ª avaliação')+'</label><input type="date" id="seAvalInicio" value="'+esc(s.avalInicio||'')+'"></div>';
  if(_lab){
    /* Bancada programa por LISTA, nas duas unidades: em horas os momentos são
       2, 12, 24, 36, 72; em dias são DAT 1, DAT 3, DAT 7 — também irregulares.
       A grade "a cada X" é do campo e não descreve nem um nem outro. */
    h+='<div class="se-field"><label>Hora zero</label><input type="time" id="seAvalHora0" value="'+esc(s.avalHora0||'')+'" placeholder="08:00"></div>';
    h+='<div class="se-field"><label>Momentos ('+(_emH?'h':'dias')+')</label><input type="text" id="seAvalMom" value="'+esc(s.avalMomentos||'')+'" placeholder="'+(_momSug||(_emH?'2, 12, 24, 36, 72':'1, 3, 7'))+'" inputmode="decimal">'+
       ((_momSug&&!s.avalMomentos)?'<button type="button" class="btn-sm" style="margin-top:4px" onclick="var e=document.getElementById(\'seAvalMom\');if(e)e.value=\''+_momSug+'\'">usar '+_momSug+(_emH?' h':' dias')+'</button>':'')+'</div>';
  }else{
    h+='<div class="se-field"><label>A cada (dias)</label><input type="number" inputmode="numeric" id="seAvalInt" value="'+(s.avalIntervalo||7)+'" min="1" max="120"></div>';
    h+='<div class="se-field"><label>Nº avaliações</label><input type="number" inputmode="numeric" id="seAvalNum" value="'+(s.avalNum||0)+'" min="0" max="40" oninput="_seResumoVivo()"></div>';
  }
  h+='</div>';
  if(!_lab) h+='<div class="se-feriados" id="seAvalFeriados" data-ini="seAvalInicio" data-int="seAvalInt" data-num="seAvalNum" data-tipo="Avaliação">'+_seFeriadosTexto(s.avalInicio,s.avalIntervalo||7,s.avalNum||0,'Avaliação')+'</div>';
  h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">'+(_lab
     ? 'Separados por vírgula — ex.: '+(_emH?'2, 24, 48':'1, 3, 7')+'. Cada momento vira uma avaliação com data e hora. Para misturar unidades, use o sufixo: <b>2h, 1d, 3d</b> (meia hora: 0.5h).'
     : 'Ex.: de 7 em 7, 6 avaliações → o app cria as datas (aparecem na agenda e no estudo). Nº = 0 não gera. Cada data fica editável depois. Se em branco, usa a data da 1ª aplicação.')+'</div>';

  /* Como a dose é definida. Só o laboratório pode ser em ppm — ensaio de campo
     é sempre dose por área. A unidade escolhida é o padrão de quem não escrever
     a unidade na dose, e é ela que sai impressa no rótulo do gráfico e da tabela. */
  var _dm=(s.doseModo==='ppm')?'ppm':'campo';
  if(!isQuadraLab(curV)) _dm='campo';
  /* Placa in vitro: o produto vai no meio de cultura, a dose É a concentração.
     "Dose de campo (por área)" com L/ha não tem o que dizer ali. */
  var _placaVitro=isQuadraLab(curV) && s.tipoEstudo==='Fungo in vitro';
  if(_placaVitro) _dm='ppm';
  h+='</div><div class="se-step'+(studyEditStep===3?' is-active':'')+'" data-step="3">';
  h+='<div class="se-section-title">Dose dos tratamentos</div>';
  h+='<div class="se-row">';
  if(_placaVitro){
    h+='<div class="se-field"><label>Como a dose é definida</label><input type="hidden" id="seDoseModo" value="ppm"><div class="e-hint" style="margin-top:6px">Concentração no meio de cultura (ppm).</div></div>';
  }else if(isQuadraLab(curV)){
    h+='<div class="se-field"><label>Como a dose é definida</label><select id="seDoseModo" onchange="_seDoseModoSync()">'+
      '<option value="campo"'+(_dm==='campo'?' selected':'')+'>Dose de campo (por área)</option>'+
      '<option value="ppm"'+(_dm==='ppm'?' selected':'')+'>Concentração (ppm)</option>'+
      '</select></div>';
  }
  /* "Não declarada" é opção de verdade, e é o padrão de estudo novo. Antes a
     lista começava em L/ha e o estudo saía declarando uma unidade que ninguém
     escolheu. Quem não escolhe fica sem — e a calculadora pergunta na hora. */
  var _du=(typeof doseUnidadeDeclarada==='function')?doseUnidadeDeclarada(s):(s.doseUnidade||'');
  h+='<div class="se-field" id="seDoseUnidWrap"'+(_dm==='ppm'?' style="display:none"':'')+'><label>Unidade da dose</label><select id="seDoseUnid">'+
    '<option value=""'+(_du?'':' selected')+'>— não declarada —</option>'+
    doseUnidades().map(function(u){
      return '<option value="'+u+'"'+(u===_du?' selected':'')+'>'+u+'</option>';
    }).join('')+'</select></div>';
  h+='</div>';
  h+='<div id="seDoseUnidDica" style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px'+(_dm==='ppm'?';display:none':'')+'">Vale para os tratamentos sem unidade própria. Cada um pode ter a sua, ao lado da dose.</div>';
  /* Em ppm o campo "Unidade da dose" some: diz qual unidade passa a valer (papel 6, F3). */
  if(isQuadraLab(curV)) h+='<div id="seDosePpmDica" style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px'+(_dm==='ppm'?'':';display:none')+'">Doses em ppm (mg/L) no volume do pote. Escreva cada dose em ppm, ex.: 25 ppm.</div>';
  if(_dm!=='ppm' && typeof doseUnidadePendente==='function' && doseUnidadePendente(s)){
    h+='<div class="se-warn" style="font-size:11px;margin:-4px 0 8px;color:var(--ag-warn,#d08a3a)">⚠ Há dose sem unidade. Até declarar, o gráfico sai sem unidade e a calculadora não prepara.</div>';
  }

  /* Desenho experimental. Em faixas cada tratamento ocupa uma área própria,
     possivelmente em outra quadra — e aí a "repetição" passa a ser o trecho. */
  /* §7-bis. Faixa é arranjo de TERRENO: o aviso inteiro fala de solo, declive e
     bordadura. Não existe faixa numa bancada, então nem a pergunta se faz. */
  var _des=(s.desenho==='dic')?'dic':(isQuadraLab(curV)?'dbc':(['faixas','dql','subdividida'].indexOf(s.desenho)>=0?s.desenho:'dbc'));
  if(!isQuadraLab(curV)){
  h+='<div class="se-section-title">Desenho do ensaio</div>';
  h+='<div class="se-field"><label>Como os tratamentos estão no campo</label><select id="seDesenho" onchange="_seDesenhoSync()">'+
     '<option value="dbc"'+(_des==='dbc'?' selected':'')+'>Blocos ao acaso (DBC), tudo nesta quadra</option>'+
     '<option value="dic"'+(_des==='dic'?' selected':'')+'>Inteiramente casualizado (DIC), área homogênea</option>'+
     '<option value="dql"'+(_des==='dql'?' selected':'')+'>Quadrado latino (DQL), controle em linha e coluna</option>'+
     '<option value="subdividida"'+(_des==='subdividida'?' selected':'')+'>Parcelas subdivididas em blocos</option>'+
     '<option value="faixas"'+(_des==='faixas'?' selected':'')+'>Faixas — cada tratamento numa área/quadra</option>'+
     '</select></div>';
  h+='<div id="seDqlWrap" class="e-hint"'+(_des==='dql'?'':' style="display:none"')+' style="margin:-2px 0 8px">'+
     'Cada tratamento entra uma vez em cada linha e uma vez em cada coluna: o número de repetições acompanha o de tratamentos (3 a 12). O sorteio e o croqui seguem o quadrado.</div>';
  var _fsE=s.fatoresSub||{};
  h+='<div id="seSubWrap"'+(_des==='subdividida'?'':' style="display:none"')+'>'+
     '<div class="e-hint" style="margin:-2px 0 6px">O fator da parcela principal é sorteado dentro de cada bloco; o da subparcela, dentro de cada parcela principal. Em cada tratamento abaixo, informe o nível de cada fator.</div>'+
     '<div style="display:flex;gap:6px;margin-bottom:8px">'+
     '<div class="se-field" style="flex:1"><label>Parcela principal</label><input type="text" id="seSubA" placeholder="ex.: Cultivar" value="'+esc(_fsE.a&&_fsE.a!=='Parcela principal'?_fsE.a:'')+'"></div>'+
     '<div class="se-field" style="flex:1"><label>Subparcela</label><input type="text" id="seSubB" placeholder="ex.: Fungicida" value="'+esc(_fsE.b&&_fsE.b!=='Subparcela'?_fsE.b:'')+'"></div>'+
     '</div></div>';
  if(_des==='dql'||_des==='subdividida'){
    var _pendD=delineamentoPendencia(s);
    if(_pendD) h+='<div class="se-warn" style="font-size:11px;margin:-2px 0 8px;color:var(--ag-warn,#d08a3a)">⚠ '+esc(_pendD)+'</div>';
  }
  h+='<div id="seFaixasWrap"'+(_des==='faixas'?'':' style="display:none"')+'>';
  h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);line-height:1.55;margin:2px 0 8px;padding:8px 10px;border-radius:9px;background:var(--ag-warn-bg,#2a210c);border:1px solid var(--ag-warn-line,#6b531b);color:var(--ag-warn,#ffd98a)">'+
     '<b>Em faixas, cada tratamento aparece uma vez só.</b> Medir vários pontos na mesma faixa não cria repetições: são medidas do mesmo pedaço de terra.<br><br>'+
     'Os <b>trechos são subamostras</b>: ajudam a descrever cada faixa, mas não replicam o tratamento.<br><br>'+
     'O app entrega médias e diferenças descritivas. Para testar tratamentos, planeje unidades independentes e randomizadas em cada bloco.</div>';
  /* Agrupado por LOCAL. Nome de quadra repete entre locais de propósito — existe
     A1 em Iracemápolis e A1 em Anápolis —, então lista plana de nomes é ambígua:
     duas linhas "A1" e nenhuma pista de qual é qual. O local ativo vem primeiro,
     que é de onde sai quase todo estudo. */
  var _qOpts=_seQuadrasPorLocal();
  h+='<div id="seFaixasLista"></div>';
  h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:4px 0 8px">A quadra de cada tratamento é onde ele foi aplicado. A área serve para o relatório — não entra na estatística de severidade e mortalidade, que são proporções.</div>';
  h+='</div>';
  window._seQuadraOpts=_qOpts;
  }else{
    window._seQuadraOpts=[];
    /* Bancada: todo estudo nascia DBC. Com potes que rodam na bancada sob
       condição controlada, o DIC costuma ser o delineamento do protocolo (uso 2, #51). */
    h+='<div class="se-section-title">Delineamento</div>';
    h+='<div class="se-field"><label>Como '+((typeof estudoLabTipo==='function'&&estudoLabTipo(curV,s)==='Fitopatologia')?(s.tipoEstudo==='Fungo in vitro'?'as placas são casualizadas':'as unidades são casualizadas'):'os potes são casualizados')+'</label><select id="seDesenho" onchange="_seDesenhoSync()">'+
       '<option value="dbc"'+(_des!=='dic'?' selected':'')+'>Blocos ao acaso (DBC) — cada repetição é um bloco</option>'+
       '<option value="dic"'+(_des==='dic'?' selected':'')+'>Inteiramente casualizado (DIC) — sem blocos</option>'+
       '</select><div class="e-hint">A análise segue o que estiver aqui: no DIC o motor não desconta efeito de bloco.</div></div>';
  }

  h+=_seAnaliseEstatHtml(s);

  h+='<div class="se-section-title">Tratamentos</div>';
  var _lblRep=(_des==='faixas')?'Trechos por faixa (subamostras)':'Repetições por tratamento';
  h+='<div class="se-field"><label id="seRepsLbl">'+_lblRep+'</label><input type="number" inputmode="numeric" id="seReps" value="'+s.numRepeticoes+'" min="1" max="10" style="width:80px"></div>';
  h+='<div class="se-field"><label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;color:var(--gp-text-2,#c8d8c8);font-size:13px"><input type="checkbox" id="seRandomizado" '+(s.randomizado?'checked':'')+' style="width:auto"> Estudo randomizado</label><div class="e-hint">Usa automaticamente a ordem randomizada de parcelas para o número de tratamentos e repetições deste protocolo.</div></div>';

  /* §7.2 — MÉTODO DE APLICAÇÃO.
     Uma linha quando o estudo é de uma máquina só, que é o caso normal. A chave
     "métodos diferentes por tratamento" é a DECLARAÇÃO do override: sem ela, os
     selects por tratamento nem existem, e um método guardado numa edição anterior
     não volta a valer sozinho.
     Na bancada não há escolha nenhuma — Torre de Potter é o único método, então
     vira frase e não campo. */
  var _mets=aplicMetodosDe(curV), _metStudy=studyMetodo(s, curV);
  /* Fitopatologia não usa grânulo em arena; e no fungo in vitro o produto vai
     no meio de cultura — Torre de Potter ali era opção sem sentido. */
  var _fito=(typeof estudoLabTipo==='function'&&estudoLabTipo(curV,s)==='Fitopatologia');
  if(_fito) _mets=_mets.filter(function(k){ return k!=='granulado'; });
  h+='<div class="se-section-title">Método de aplicação</div>';
  if(_fito && s.tipoEstudo==='Fungo in vitro'){
    h+='<div class="e-hint" style="margin:2px 0 9px">Placa: o produto vai misturado no meio de cultura (meio envenenado).</div>';
  }else if(_mets.length===1){
    h+='<div class="e-hint" style="margin:2px 0 9px">Bancada: <b>'+esc(APLIC_METODOS[_mets[0]])+'</b>.</div>';
  }else{
    h+='<div class="se-field"><label>Como o estudo é aplicado</label><select id="seMetodo" onchange="_seMetodoSync()">'+
       _mets.map(function(k){ return '<option value="'+esc(k)+'"'+(k===_metStudy?' selected':'')+'>'+esc(APLIC_METODOS[k])+'</option>'; }).join('')+
       '</select></div>';
    if(!isQuadraLab(curV)) h+='<div class="se-field"><label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;color:var(--gp-text-2,#c8d8c8);font-size:13px"><input type="checkbox" id="seMetodoPorTrat" '+(s.metodoPorTratamento?'checked':'')+' onchange="_seMetodoSync()" style="width:auto"> Métodos diferentes por tratamento</label>'+
       '<div class="e-hint">Ligue só quando for verdade — ex.: T1 e T2 de drone, T3 de trator no mesmo estudo. Desligado, todos usam o método acima e a tela não repete o rótulo em cada tratamento.</div></div>';
  }

  h+='<div class="e-hint" style="margin:2px 0 9px">Marque <b>Testemunha</b> nos controles. A primeira marcada, a sem aplicação, é a base do % de controle'+(isQuadraLab(curV)?'':' e da AACPD')+'.</div>';
  h+='<div id="seTratList">';
  if(s.tratamentos.length===0){
    h+='<div class="se-empty">Nenhum tratamento. Toque em + para adicionar.</div>';
  }else{
    s.tratamentos.forEach(function(t,i){
      h+='<div class="se-trat" data-idx="'+i+'">';
      h+='<div class="se-trat-head"><span class="se-trat-id">'+esc(t.id)+'</span><button class="se-trat-del" onclick="removeTrat('+i+')">×</button></div>';
      /* Parcela subdividida: o tratamento é a combinação de um nível da
         parcela principal com um da subparcela. */
      if(s.desenho==='subdividida'){
        var _fs=s.fatoresSub||{};
        h+='<div style="display:flex;gap:6px;margin-bottom:6px">'+
           '<input type="text" data-f="nivelA" placeholder="'+esc(_fs.a||'Parcela principal')+'" title="Nível de '+esc(_fs.a||'Parcela principal')+'" value="'+esc(t.nivelA||'')+'" style="flex:1;min-width:0">'+
           '<input type="text" data-f="nivelB" placeholder="'+esc(_fs.b||'Subparcela')+'" title="Nível de '+esc(_fs.b||'Subparcela')+'" value="'+esc(t.nivelB||'')+'" style="flex:1;min-width:0">'+
           '</div>';
      }
      /* O produto vira SELETOR do banco, com o texto livre continuando disponível.
         Trocar o texto por um seletor obrigatório travaria quem tem o item na mão e
         ainda não o cadastrou — e travar quem está com pressa é como se ensina a
         contornar o cadastro. */
      var _cps=tratComponentes(t);
      var _itSel=tratItem(t);
      h+='<div style="display:flex;gap:6px;align-items:stretch">'+
         '<select data-f="__item" style="flex:1;min-width:0" onchange="seTratItem('+i+',this.value)"'+(_cps.length?' disabled title="A identidade agora está em cada componente da receita"':'')+'>'+
         '<option value="">— produto por texto livre —</option>'+
         itensLista().map(function(x){
           return '<option value="'+esc(x.id)+'"'+(_itSel&&_itSel.id===x.id?' selected':'')+'>'+esc(x.nome||x.id)+(x.codigo?(' · '+esc(x.codigo)):'')+'</option>';
         }).join('')+
         '</select>'+
         '<button type="button" class="btn-sm se-banco" onclick="abrirItens()" title="Abrir o banco de itens">'+ic('archive',16)+'</button>'+
         '</div>';
      h+='<input type="text" placeholder="Produto" data-f="produto" value="'+esc(t.produto)+'"'+((_itSel||_cps.length)?' readonly style="opacity:.7"':'')+'>';
      if(_itSel){
        var _dsc=itemDosesPara(_itSel.id, studyCultura(s,data[curV]||{}), '');
        if(_dsc.length){
          h+='<select data-f="__dose" onchange="seTratDose('+i+',this.value)"><option value="">— escolher dose cadastrada —</option>'+
             _dsc.map(function(d){ return '<option value="'+esc(d.id)+'"'+((t.doseRef&&t.doseRef.doseId===d.id)?' selected':'')+'>'+esc(doseTexto(d))+' · '+esc(doseOrigemRotulo(d.origem))+'</option>'; }).join('')+
             '</select>';
        }
        var _lts=itemLotes(_itSel.id).filter(function(l){ return l&&
          (itemLoteSaldo(l)>0 || (t.loteRef&&t.loteRef.loteId===l.id)); });
        if(_lts.length){
          h+='<select data-f="__lote" onchange="seTratLote('+i+',this.value)"><option value="">— lote físico (opcional) —</option>'+
             _lts.map(function(l){ var sl=itemLoteSaldo(l); return '<option value="'+esc(l.id)+'"'+
               ((t.loteRef&&t.loteRef.loteId===l.id)?' selected':'')+'>'+esc(l.codigo)+' · saldo '+
               esc(String(sl).replace('.',','))+' '+esc(l.unidade||'')+(sl<=0?' · esgotado':'')+'</option>'; }).join('')+
             '</select>';
        }
        if(t.doseRef) h+='<div class="e-hint" style="margin:2px 0 0">Dose de: <b>'+esc(doseOrigemRotulo(t.doseRef.origem))+'</b>'+(t.doseRef.documento?(' · '+esc(t.doseRef.documento)):'')+'</div>';
        /* Equivalente em i.a.: duas formulações a 1 L/ha não são a mesma dose se uma
           tem 250 g/L e a outra 500. */
        var _ia=null; try{ _ia=tratEquivalenteIA(t,s); }catch(e){}
        h+='<div class="e-hint se-eq-ia" data-eq-i="'+i+'" style="margin:2px 0 0'+(_ia?'':';display:none')+'">'+(_ia?seEqIAHtml(_ia):'')+'</div>';
        /* Dose fora da bula não bloqueia — ensaio experimental existe para isso — mas
           PEDE a justificativa, e o campo fica ali mesmo, não escondido em obs. */
        if(tratDoseForaDaBula(t,s)){
          h+='<div class="calc-warn">⚠ Dose fora da faixa registrada — uso experimental.</div>'+
             '<input type="text" data-f="justificativaDose" placeholder="Por que esta dose? (obrigatório para dose fora da bula)" value="'+esc(t.justificativaDose||'')+'"'+
             (t.justificativaDose?'':' style="border-color:var(--ag-warn-line,#6b531b)"')+'>';
        }
      }
      /* Unidade POR TRATAMENTO ao lado da dose (receita estruturada já tem a
         sua em cada componente; ppm é concentração, não dose por área). */
      var _uSel=(_cps.length||_dm==='ppm')?'':_seTratUnidadeSelect(i,t,s);
      h+='<div style="display:flex;gap:6px"><input type="text" placeholder="Dose" data-f="dose" value="'+esc(t.dose)+'" style="flex:1;min-width:0;'+(_cps.length?'opacity:.7':'')+'"'+(_cps.length?' readonly title="Edite a dose em cada componente abaixo"':(_uSel?' onchange="seTratDoseDigitada(this)"':''))+' oninput="seEqIAAtualiza(this,'+i+')">'+_uSel+'<input type="text"'+(/^[\s\d.,]*$/.test(String(t.volume==null?'':t.volume))?' inputmode="decimal"':'')+' placeholder="V. Calda" data-f="volume" value="'+esc(t.volume)+'" style="flex:1;min-width:0"></div>';
      /* Veículo = o que COMPLETA a calda, e que raramente é água em ensaio de
         drone: metade dos tratamentos fecha o volume com óleo de soja. Vazio
         continua significando água, então nada muda em estudo antigo. */
      h+='<input type="text" placeholder="Veículo — completa a calda (vazio = Água)" data-f="veiculo" list="seVeiculos" value="'+esc(t.veiculo||'')+'">';
      h+='<input type="text" placeholder="Observações (opcional)" data-f="obs" value="'+esc(t.obs)+'">';
      /* Histórico entre ensaios. Devolve '' quando não há nada anterior — a
         tela não escreve "nenhum registro" em todo tratamento novo. */
      try{ h+=histTratHtml(t, studyCultura(s, data[curV]||{})); }catch(e){}
      /* RECEITA: um tratamento raramente é um produto só. Cada componente vira uma
         linha própria — o catálogo passa a ver dois itens, e "onde este adjuvante foi
         usado" ganha resposta. */
      if(_cps.length){
        h+='<div class="e-hint" style="margin:1px 0 3px">Receita estruturada: edite a dose e a unidade em cada linha. Para adjuvante líquido, use <b>% v/v</b>.</div>';
        h+='<div class="tr-rec">';
        _cps.forEach(function(c){
          var _cu=_seCompUnidadeNormalizar(c.unidade)||c.unidade||'L/ha';
          h+='<div class="tr-cp" style="flex-wrap:wrap"><span title="'+esc(c.nome||'')+'">'+esc(c.nome||'(sem nome)')+'</span>'+
             '<input type="text" inputmode="decimal" aria-label="Dose de '+esc(c.nome||'componente')+'" value="'+esc(c.valor!=null?String(c.valor).replace('.',','):'')+'" '+
               'style="width:76px;flex:0 0 76px" onchange="seTratCompEditar('+i+',\''+_jsArg(c.id)+'\',\'valor\',this.value)">'+
             '<select aria-label="Unidade de '+esc(c.nome||'componente')+'" style="width:auto;max-width:165px;flex:0 0 auto" '+
               'onchange="seTratCompEditar('+i+',\''+_jsArg(c.id)+'\',\'unidade\',this.value)">'+_seCompUnidadeOptions(_cu)+'</select>'+
             '<button type="button" class="tr-x" onclick="seTratCompRemover('+i+',\''+_jsArg(c.id)+'\')" title="Remover componente">×</button></div>';
          if(c.itemId){
            var _clts=itemLotes(c.itemId).filter(function(l){return l&&(itemLoteSaldo(l)>0||(c.loteRef&&c.loteRef.loteId===l.id));});
            if(_clts.length) h+='<select style="margin:0 0 4px" onchange="seTratCompLote('+i+',\''+_jsArg(c.id)+'\',this.value)">'+
              '<option value="">— lote de '+esc(c.nome||'componente')+' (opcional) —</option>'+_clts.map(function(l){
                return '<option value="'+esc(l.id)+'"'+((c.loteRef&&c.loteRef.loteId===l.id)?' selected':'')+'>'+esc(l.codigo)+
                  ' · saldo '+esc(String(itemLoteSaldo(l)).replace('.',','))+' '+esc(l.unidade||'')+'</option>';}).join('')+'</select>';
          }
        });
        h+='</div>';
      }
      if(_seCompNovoIdx===i){
        var _ci=itensLista(), _cdu=_seCompUnidadePadrao('');
        h+='<div style="border:1px solid var(--gp-line,#2a3a2a);border-radius:9px;padding:9px;margin:4px 0 6px;background:var(--gp-s2,#101712)">'+
          '<div style="font-size:11px;font-weight:850;color:var(--gp-text,#e8efe9);margin-bottom:7px">ADICIONAR ITEM OU ADJUVANTE À RECEITA</div>'+
          '<div style="display:grid;grid-template-columns:minmax(0,1.4fr) minmax(68px,.55fr);gap:6px">'+
            '<select id="seCompItem'+i+'" aria-label="Item ou adjuvante" onchange="seTratCompItemMudou('+i+',this.value)">'+
              '<option value="">'+(_ci.length?'— escolha o item —':'— banco de itens vazio —')+'</option>'+_ci.map(function(it){return '<option value="'+esc(it.id)+'">'+esc(it.nome||it.id)+(it.tipo==='adjuvante'?' · adjuvante':'')+'</option>';}).join('')+
              '<option value="__novo__">+ Cadastrar novo item…</option>'+
            '</select>'+
            '<input id="seCompValor'+i+'" type="text" inputmode="decimal" aria-label="Dose do componente" placeholder="Dose, ex.: 0,1">'+
            '<select id="seCompUnidade'+i+'" aria-label="Unidade do componente" style="grid-column:1/-1">'+_seCompUnidadeOptions(_cdu)+'</select>'+
          '</div>'+
          (_seCompItemNovoIdx===i?
            '<div style="border:1px dashed var(--gp-line,#2a3a2a);border-radius:8px;padding:8px;margin:7px 0 2px">'+
              '<div style="font-size:10.5px;color:var(--gp-muted,#9fb1a5);line-height:1.45;margin-bottom:6px">'+
                (_ci.length?'Novo item no Banco de itens, sem sair do estudo.':'O Banco de itens está vazio. Cadastre o item aqui, sem sair do estudo.')+
                ' Registro, concentração e lote podem ser completados depois em Banco de itens.</div>'+
              '<div style="display:grid;grid-template-columns:minmax(0,1.4fr) minmax(90px,.8fr);gap:6px">'+
                '<input id="seCompNovoNome'+i+'" type="text" aria-label="Nome do novo item" placeholder="Nome, ex.: Óleo mineral">'+
                '<select id="seCompNovoTipo'+i+'" aria-label="Tipo do novo item">'+ITEM_TIPOS.map(function(tp){return '<option value="'+tp[0]+'"'+(tp[0]===(_ci.length?'adjuvante':'teste')?' selected':'')+'>'+esc(tp[1])+'</option>';}).join('')+'</select>'+
              '</div>'+
              '<div style="display:flex;gap:6px;margin-top:6px"><button type="button" class="btn-sm" style="flex:1" onclick="seTratCompItemNovoSalvar('+i+')">Cadastrar e usar</button>'+
              (_ci.length?'<button type="button" class="btn-sm" style="flex:0 0 auto" onclick="seTratCompItemNovoCancelar('+i+')">Voltar à lista</button>':'')+'</div>'+
            '</div>':'')+
          '<div style="font-size:10.5px;color:var(--gp-muted,#9fb1a5);line-height:1.45;margin:6px 0">Adjuvante líquido: escolha <b>% v/v</b>. A porcentagem será aplicada ao volume final de calda, depois da área e do volume morto.</div>'+
          '<div style="display:flex;gap:6px"><button type="button" class="btn-sm" style="flex:1" onclick="seTratCompConfirmar('+i+')">Adicionar à receita</button>'+
          '<button type="button" class="btn-sm" style="flex:0 0 auto" onclick="seTratCompCancelar()">Cancelar</button></div></div>';
      }
      h+='<button type="button" class="se-add-trat" style="margin:2px 0 4px;padding:6px 9px;font-size:11.5px" onclick="seTratCompNovo('+i+')">'+
         (_seCompNovoIdx===i?'Fechar compositor':'+ Item / adjuvante (mistura)')+'</button>';

      /* O select por tratamento só existe depois de declarado. Cinco selects
         mostrando o mesmo valor não seriam configuração: seriam ruído. */
      if(s.metodoPorTratamento && _mets.length>1){
        h+='<select data-f="metodo" style="margin-top:4px">'+
           _mets.map(function(k){ return '<option value="'+esc(k)+'"'+(k===tratMetodo(s,curV,t)?' selected':'')+'>'+esc(APLIC_METODOS[k])+'</option>'; }).join('')+
           '</select>';
      }
      h+='<label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--gp-text-3,#a8c4b0);text-transform:none;letter-spacing:0;margin-top:3px;cursor:pointer"><input type="checkbox" data-f="testemunha" '+(t.testemunha?'checked':'')+' style="width:auto"> Testemunha / check</label>';
      h+='</div>';
    });
  }
  h+='</div>';
  h+='<datalist id="seVeiculos"><option value="Água"><option value="Óleo de soja"><option value="Óleo mineral"><option value="Óleo vegetal"></datalist>';
  h+='<button class="se-add-trat" onclick="addTrat()">+ Adicionar tratamento</button>';
  /* Ensaio de dose-resposta é quatro tratamentos que só diferem no multiplicador.
     Fazer as quatro contas à mão é onde se erra uma. */
  h+='<button class="se-add-trat" onclick="seEscadaAbrir()">⤢ Escada de doses</button>';
  h+='</div>';

  if(studyEditStep===4) h+=_seWizardSummary(s);
  h+=_seWizardActions();

  document.getElementById("sePnl").innerHTML=h;
  try{ if(typeof _seDoseModoSync==='function') _seDoseModoSync(); }catch(e){}
  /* A lista de faixas é montada DEPOIS do innerHTML porque depende dos
     tratamentos já renderizados. addTrat/removeTrat redesenham o modal inteiro,
     então ela se refaz sozinha quando um tratamento entra ou sai. */
  try{ if((workingStudy||{}).desenho==='faixas') _seFaixasRender(); }catch(e){}
}


/* ===== ANÁLISE ESTATÍSTICA PLANEJADA (5.5.4) ==============================
   Teste de médias e covariável são decisões do protocolo: alguns
   patrocinadores pedem SNK no laudo, e a covariável (nota prévia, estande)
   baixa o CV quando a parcela já começa diferente. Ficam no cadastro, com o
   resto do protocolo, e não na tela do resultado: escolher o teste depois de
   ver as letras é o vício que a trilha de auditoria existe para mostrar.
   Gravado em estudo.estatisticaPlanejada = {posteste, covariavel}. */
function _seVariaveisDoEstudo(s){
  var vs=[], visto={};
  (s&&s.avaliacoes||[]).forEach(function(av){ (av&&av.variaveis||[]).forEach(function(v){
    var t=String(v||'').trim(); if(t&&!visto[t]){ visto[t]=1; vs.push(t); }
  }); });
  return vs;
}
function _seAnaliseEstatHtml(s){
  var ep=(s&&s.estatisticaPlanejada&&typeof s.estatisticaPlanejada==='object')?s.estatisticaPlanejada:{};
  var pt=(ep.posteste==='snk'||ep.posteste==='scott_knott')?ep.posteste:'tukey';
  var cv=ep.covariavel||null, cvVal=!cv?'':(cv.modo==='previa'?'previa':(cv.modo==='variavel'&&cv.variavel?'var:'+cv.variavel:''));
  var h='<div class="se-section-title">Análise estatística</div>';
  h+='<div class="se-field"><label>Teste de médias</label><select id="seTesteMedias">'+
     '<option value="tukey"'+(pt==='tukey'?' selected':'')+'>Tukey (padrão)</option>'+
     '<option value="snk"'+(pt==='snk'?' selected':'')+'>SNK (Student-Newman-Keuls)</option>'+
     '<option value="scott_knott"'+(pt==='scott_knott'?' selected':'')+'>Scott-Knott</option>'+
     '</select><div class="e-hint">Use o que o protocolo do patrocinador pede. O Tukey continua calculado junto, como referência.</div></div>';
  var vs=_seVariaveisDoEstudo(s);
  if(cv&&cv.modo==='variavel'&&cv.variavel&&vs.indexOf(cv.variavel)<0) vs.push(cv.variavel);
  h+='<div class="se-field"><label>Covariável (ANCOVA)</label><select id="seCovariavel">'+
     '<option value=""'+(cvVal===''?' selected':'')+'>Nenhuma</option>'+
     '<option value="previa"'+(cvVal==='previa'?' selected':'')+'>Leitura prévia da mesma variável</option>'+
     vs.map(function(v){ var k='var:'+v; return '<option value="'+esc(k)+'"'+(cvVal===k?' selected':'')+'>'+esc(v)+' (primeira leitura)</option>'; }).join('')+
     '</select><div class="e-hint">A covariável tira da comparação a diferença que a parcela já tinha antes do produto, e o CV cai. Use medida tomada antes da aplicação, ou que o produto não altera: um estande que o produto reduziu levaria junto parte do efeito dele.</div></div>';
  return h;
}
function _seAnaliseEstatLer(ws){
  var a=document.getElementById('seTesteMedias'), b=document.getElementById('seCovariavel');
  if(!a&&!b) return;
  var pt=a&&(a.value==='snk'||a.value==='scott_knott')?a.value:'tukey';
  var bv=b?String(b.value||''):'', cv=null;
  if(bv==='previa') cv={modo:'previa'};
  else if(bv.indexOf('var:')===0&&bv.length>4) cv={modo:'variavel', variavel:bv.slice(4)};
  if(pt==='tukey'&&!cv){ delete ws.estatisticaPlanejada; return; }
  ws.estatisticaPlanejada={posteste:pt, covariavel:cv};
}

/* "Equivalente … g i.a./ha" segue a dose enquanto se digita. Ficava com a dose
   anterior até a tela redesenhar (testadores 26/12, A12). */
function seEqIAHtml(ia){
  return 'Equivalente: <b>'+esc(tratEquivalenteIATexto(ia))+'</b>'+
    (ia.parcial?' <span style="color:var(--ag-warn,#fbbf24)">· um dos ativos não pôde ser convertido</span>':'');
}
function seEqIAAtualiza(inp,i){
  try{
    var box=document.querySelector('.se-eq-ia[data-eq-i="'+i+'"]'); if(!box||!workingStudy) return;
    var t=(workingStudy.tratamentos||[])[i]; if(!t) return;
    var row=inp.closest&&inp.closest('.se-trat'), sel=row&&row.querySelector('select[data-f="__doseUnid"]'), d=String(inp.value||'');
    if(sel&&sel.value&&typeof _seTratUnidadeAtual==='function'&&_seTratUnidadeAtual(d)===''&&/\d/.test(d)&&typeof _seTratDoseComUnidade==='function') d=_seTratDoseComUnidade(d,sel.value);
    var ia=tratEquivalenteIA(Object.assign({},t,{dose:d}),workingStudy);
    box.innerHTML=ia?seEqIAHtml(ia):''; box.style.display=ia?'':'none';
  }catch(e){}
}
