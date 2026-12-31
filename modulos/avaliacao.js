/* AGRACTA — TELA DE AVALIAÇÃO
 *
 * Tirado do app.js na versão 489, sem mudar o corpo de nenhuma função.
 * Aqui mora a avaliação de um estudo: os tipos de variável (%, medida,
 * contagem, razão n/N, escala), o catálogo de variáveis por tipo de estudo, a
 * grade tratamentos x variáveis com o croqui e a ficha por parcela, as
 * sub-amostras, a gravação no aparelho enquanto se digita, a busca de alvo
 * biológico e openStudyEditAvaliacao.
 * A triagem imediata e a forense completa da grade continuam no app.js por
 * enquanto.
 *
 * Os dois ouvintes de topo da avaliação (Enter e espelho na ficha; gravar ao
 * mandar o app para segundo plano) ficaram no app.js, no mesmo lugar, para a
 * ordem dos ouvintes não mudar.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define constantes, estado vazio e
 * funções; não lê o aparelho.
 */

/* ===================== TIPOS DE VARIÁVEL DE AVALIAÇÃO =====================
   pct      — % ou número digitado (severidade)                    [legado]
   contagem — inteiro, botões − / + (insetos, plantas)             [legado]
   razao    — n afetados / N avaliados → % derivado (mortalidade, incidência)
   escala   — nota de classe 0..máx → índice de McKinney derivado (%)

   Qualquer variável pode ter SUB-AMOSTRAS por parcela (ex.: 10 frutos). O dado
   BRUTO fica em av.bruto[parcela][variável] ({sub:[...]} ou {n,N}) e notas[][]
   continua guardando o número DERIVADO — que é o que a estatística, a AACPD, a
   prancha e o % de controle já consomem. Sub-amostra NÃO é repetição: entrar com
   10 frutos como 10 blocos é pseudorreplicação e infla o grau de liberdade, então
   a ANOVA recebe a média da parcela. */
var AV_TIPOS={pct:1,numero:1,contagem:1,razao:1,escala:1};
/* 'numero' = MEDIDA livre (altura, produtividade, diâmetro, peso): sem teto de 100 e com
   decimais. Antes dele, '% / número' era o único tipo digitável — medida com unidade batia
   no teto de 100 — e os modelos de medida usavam 'contagem', que TRUNCA decimais (12,5 mm
   virava 12) e manda a variável para análise de contagem. */
var AV_TIPO_LABEL={pct:'%',numero:'número',contagem:'contagem',razao:'razão n/N',escala:'escala'};
/* src = uma avaliação (av) ou o rascunho _avGrid — ambos têm .tipos e .varcfg */
function _avTipo(src,v){ var t=(src&&src.tipos&&src.tipos[v])||'pct'; return AV_TIPOS[t]?t:'pct'; }
/* "% / número" é o único tipo DIGITÁVEL para variável que não seja contagem, razão ou
   escala — então altura, produtividade e massa também caem nele. O teto de 100 é o
   contrato do tipo, mas numa MEDIDA com unidade ele destrói o dado: 110 cm ou 3500 kg/ha
   viravam 100 (no lançamento rápido, sem aviso). O teto só é dispensado quando o nome diz,
   sem dúvida, que é medida com unidade; na dúvida ("v1", "Sev"), vale o teto. */
function _avEhMedidaLivre(v){
  return /altura|produtiv|rendimento|peso|massa|di[âa]metro|comprimento|largura|biomassa|estande|\bstand\b|\((?:cm|mm|m|g|kg|t|sc|l|ml|m2|m²|cm2|cm²|kg\/ha|t\/ha|sc\/ha|g\/planta|g\/parcela)\)|\b(?:cm|mm|kg\/ha|t\/ha|sc\/ha|g\/planta)\b/i.test(String(v||''));
}
/* Dica dentro da célula vazia: "%" só para porcentagem de verdade. Altura (cm),
   produtividade (kg/ha) e outra medida mostram a unidade do nome — antes, a
   célula de "Altura (cm)" aparecia com "%" antes de ser preenchida. */
function _avPlaceholder(cfg, v){
  var t=(cfg&&cfg.tipo)||'pct';
  if(t==='pct' && _avTetoPct(v)) return '%';
  /* Só é unidade o parêntese que parece unidade (cm, kg/ha, g/planta, m²):
     "Altura cm (TESTE Claude)" mostrava "TESTE Claude" dentro da célula. */
  var m=/\(([^()]{1,12})\)\s*$/.exec(String(v||''));
  if(m && !/[–-]\s*\d|^\d/.test(m[1]) && /^[A-Za-zµ°%²³\/\.]{1,10}$/.test(m[1].trim())) return m[1].trim();
  var u=/\b(cm|mm|kg\/ha|t\/ha|sc\/ha|g\/planta|g\/parcela)\b/i.exec(String(v||''));
  return u?u[1]:'valor';
}
function _avTetoPct(v){ return !(typeof _avEhMedidaLivre==='function' && _avEhMedidaLivre(v)); }
/* Roteamento da triagem forense: estimativa visual percentual (severidade, incidência…) */
function _avEhPercentual(v){ return /sev|incid|%|percent|desfolh|efic|cobert|fitotox|dano|infest|propor|queima|mancha/i.test(String(v||'')); }
/* "Mancha-alvo (0–9)", "Nota (1-9)", "Fitotox 1 a 9": a faixa escrita no nome.
   Sem varcfg, a escala caía no padrão 0–4 mesmo com o nome dizendo 0–9 — a
   ficha mostrava "notas 0–4", recusava a nota 5 e o McKinney dividia por 4.
   Estudo grande, uso 5. */
function _avEscalaDoNome(v){
  var m=/(?:^|[\s(])(\d{1,2})\s*(?:[–—-]|a)\s*(\d{1,3})\s*\)?\s*$/i.exec(String(v||''));
  if(!m) return null;
  var mn=parseInt(m[1],10), mx=parseInt(m[2],10);
  return (mx>mn && mx<=100)?{min:mn,max:mx}:null;
}
function _avCfg(src,v){
  var c=(src&&src.varcfg&&src.varcfg[v])||{};
  var _dn=(c.escalaMax==null||c.escalaMax==='')&&typeof _avEscalaDoNome==='function'?_avEscalaDoNome(v):null;
  var _mxP=_dn?_dn.max:4, _mnP=(_dn&&(c.escalaMin==null||c.escalaMin===''))?_dn.min:0;
  return {
    tipo:_avTipo(src,v),
    sub:Math.max(1,Math.round(_numBR(c.sub,1))||1),
    N:Math.max(0,Math.round(_numBR(c.N,0))),
    escalaMax:Math.max(1,_numBR(c.escalaMax,_mxP)),
    /* Escalas da literatura nem sempre começam em 0: a EWRC de fitotoxicidade vai
       de 1 (sem sintoma) a 9. O índice mede a distância do MÍNIMO — sem isto uma
       parcela sem sintoma nenhum saía com 11%. */
    escalaMin:(function(){ var mn=Math.max(0,_numBR(c.escalaMin,_mnP)), mx=Math.max(1,_numBR(c.escalaMax,_mxP)); return (mn<mx)?mn:0; })(),
    escalaNome:c.escalaNome||'', escalaLegenda:c.escalaLegenda||c.escalaNome||'', escalaModo:c.escalaModo||'indice'
  };
}
/* ESCALA DA VARIÁVEL — o mínimo e o máximo em que o valor pode cair.
 *
 * Existe para qualquer tela que pinte cor por valor. Escala tirada do máximo
 * OBSERVADO no estudo faz o pior tratamento parecer vermelho sempre, mesmo num
 * estudo em que ninguém passou de 4% de severidade, e deixa dois estudos
 * incomparáveis entre si. A escala tem de vir da variável, não dos dados.
 *
 * Não há cadastro novo: o que já existe é em CAMADAS, e a resposta sai delas.
 *   1. varcfg[v] da avaliação — o que foi declarado ali (escalaMax já mora aqui)
 *   2. o TIPO da variável     — a escala natural de cada um
 *   3. CATALOGO_AVAL          — o cadastro central, que semeia 1 e 2 na criação
 * Um quarto lugar dessincronizaria, porque varcfg é o que a avaliação seguinte
 * herda (ver _avHerdar) e o que a sincronização funde.
 *
 * `definida:false` é resposta, não falha: contagem não tem teto, e a tela tem de
 * DIZER isso em vez de inventar um máximo.
 */
function _avEscala(src,v){
  var c=(src&&src.varcfg&&src.varcfg[v])||{}, cfg=_avCfg(src,v);
  var min=_numBR(c.escalaMin,NaN); if(!isFinite(min)) min=0;
  var max=_numBR(c.escalaMaxValor,NaN);   /* teto declarado à mão, p/ contagem */
  if(isFinite(max)&&max>min) return {min:min,max:max,definida:true,tipo:cfg.tipo,porque:'declarada na avaliação'};
  /* pct: 0 a 100 por definição. razão n/N e escala guardam PERCENTUAL em notas
     (ver _avDerivar: razão vira n/N×100 e escala vira o índice de McKinney),
     então as três caem na mesma escala, e não na escala da nota crua. */
  if(cfg.tipo==='escala'&&cfg.escalaModo==='nota')return {min:cfg.escalaMin,max:cfg.escalaMax,definida:true,tipo:'escala',porque:'notas da escala, sem conversão percentual'};
  if(cfg.tipo==='pct'||cfg.tipo==='razao'||cfg.tipo==='escala')
    return {min:0,max:100,definida:true,tipo:cfg.tipo,
            porque:cfg.tipo==='escala'?'índice de McKinney (0 a 100), derivado das notas de '+(cfg.escalaMin||0)+' a '+cfg.escalaMax
                  :cfg.tipo==='razao'?'razão n/N em porcentagem':'porcentagem'};
  /* contagem: não existe teto. Quem pinta cor precisa saber que não sabe. */
  return {min:min,max:null,definida:false,tipo:cfg.tipo,
          porque:'contagem não tem teto: declare o máximo na avaliação para haver escala de cor'};
}
/* Só as variáveis novas (razão/escala) e as com sub-amostra guardam bruto — pct e
   contagem simples continuam exatamente como antes, direto em notas[][]. */
function _avUsaBruto(cfg){ return cfg.tipo==='razao'||cfg.tipo==='escala'||cfg.sub>1; }
function _avCel(src,key,v,cria){
  if(!src) return null;
  if(!src.bruto||typeof src.bruto!=='object'){ if(!cria) return null; src.bruto={}; }
  if(!src.bruto[key]){ if(!cria) return null; src.bruto[key]={}; }
  var c=src.bruto[key][v];
  if(!c||typeof c!=='object'){ if(!cria) return null; c=src.bruto[key][v]={}; }
  return c;
}
function _avSubList(cel,n){
  var a=(cel&&Array.isArray(cel.sub))?cel.sub.slice():[];
  while(a.length<n) a.push('');
  return a.slice(0,Math.max(n,a.length));
}
function _avSubCheias(cel){
  return ((cel&&cel.sub)||[]).filter(function(x){ return x!=null&&String(x).trim()!==''; }).length;
}
/* Número derivado de uma célula a partir do bruto. '' quando ainda não dá para derivar. */
function _avDerivar(cfg,cel){
  if(!cel||!cfg) return '';
  if(cfg.tipo==='razao'){
    var n=_numBR(cel.n,NaN), N=_numBR(cel.N,NaN);
    if(!isFinite(n)||!isFinite(N)||!(N>0)) return '';
    if(n<0) n=0; if(n>N) n=N;
    return String(Math.round(n/N*1e4)/100);
  }
  var vals=((cel.sub)||[]).map(function(x){ return _numBR(x,NaN); }).filter(function(x){ return isFinite(x); });
  if(!vals.length) return '';
  var soma=vals.reduce(function(a,b){ return a+b; },0);
  if(cfg.tipo==='escala'&&cfg.escalaModo==='nota')return String(Math.round(soma/vals.length*100)/100);
  if(cfg.tipo==='escala'){
    /* índice de McKinney (1923) / Townsend & Heuberger (1943):
       Σ(nota − mínimo) / (nº avaliado × (máximo − mínimo)) × 100.
       Com o mínimo em 0 (o caso de sempre) é Σ nota / (n × máximo) × 100. */
    var mx=cfg.escalaMax, mn=cfg.escalaMin||0;
    if(!(mx>mn)) return '';
    var somaE=vals.reduce(function(a,b){ return a+(Math.max(mn,Math.min(mx,b))-mn); },0);
    return String(Math.round(somaE/(vals.length*(mx-mn))*1e4)/100);
  }
  return String(Math.round(soma/vals.length*100)/100);
}
/* A célula tem leitura bruta? O N da razão não conta: é o total, vem preenchido. */
function _avBrutoLancado(cfg,cel){
  if(!cel) return false;
  if(cfg&&cfg.tipo==='razao') return cel.n!=null&&String(cel.n).trim()!=='';
  return (cel.sub||[]).some(function(x){ return x!=null&&String(x).trim()!==''; });
}
/* Recalcula notas[key][v] a partir do bruto (no rascunho _avGrid). */
function _avRecalc(key,v){
  var cfg=_avCfg(_avGrid,v);
  if(!_avUsaBruto(cfg)) return null;
  var val=_avDerivar(cfg,(_avGrid.bruto[key]||{})[v]);
  if(!_avGrid.notas[key]) _avGrid.notas[key]={};
  if(String(_avGrid.notas[key][v]==null?'':_avGrid.notas[key][v])!==String(val)){
    _avGrid.notas[key][v]=val;
    _avTouchCell(key,v);
  }
  return val;
}
/* Texto do bruto p/ leitura e export (ex.: "3/20" ou "2; 3; 1; …") */
function _avBrutoTxt(src,key,v){
  var cfg=_avCfg(src,v); if(!_avUsaBruto(cfg)) return '';
  var cel=(src&&src.bruto&&src.bruto[key])?src.bruto[key][v]:null; if(!cel) return '';
  if(cfg.tipo==='razao'){
    var n=(cel.n==null||cel.n==='')?'':cel.n, N=(cel.N==null||cel.N==='')?'':cel.N;
    return (n===''&&N==='')?'':(n+'/'+N);
  }
  return ((cel.sub)||[]).filter(function(x){ return x!=null&&String(x).trim()!==''; }).join('; ');
}

/* ===== Catálogo de variáveis por tipo de estudo =====
   Sem isso a variável é texto livre e vira "Mortalidade" / "mortalidade" / "Mort."
   em avaliações diferentes — e aí a série da AACPD e da prancha não fecha. */
var TIPOS_ESTUDO=['Eficácia','Mortalidade','Fungo in vitro','Fungo in vivo','Folha destacada','Moluscicida em arena','Seletividade/Fitotoxicidade','Produtividade','Outro'];
/* CAMPO e LABORATÓRIO não são o mesmo mundo, e tratá-los como se fossem foi o
   que deixou um bioensaio de mortalidade sair rotulado como "curva de progresso
   da doença". No campo: severidade, incidência, fito, produtividade — e a AACPD
   faz sentido. Na bancada: mortalidade, inibição do crescimento in vitro, folha
   destacada — o tempo é em HORAS e não existe área sob a curva.
   Por isso a quadra de lab oferece SÓ os tipos de laboratório: escolher
   "severidade" ali era possível, e era a porta de entrada do erro.
*/
var TIPOS_POR_LAB={
  Entomologia:['Mortalidade','Folha destacada','Moluscicida em arena','Outro'],
  /* "Fungo in vivo" fica: na Fitopatologia dele é ensaio de bancada com planta
     inoculada, e mede severidade — não é tipo de campo que vazou. Saíram só os
     que não têm o que fazer numa bancada: "Eficácia" e "Seletividade". */
  Fitopatologia:['Fungo in vitro','Folha destacada','Fungo in vivo','Outro']
};
/* Tipos cuja variável principal é "quanto MAIOR, melhor" — a testemunha é a
   MENOR e a eficácia é a mortalidade corrigida de Abbott. É daqui que sai o
   sentido quando a variável foi criada à mão e ninguém o declarou. */
var TIPOS_SENTIDO_MAIOR={'Mortalidade':1};
/* O sentido da variável VINHA SÓ do que foi digitado na coluna da avaliação.
   Coluna criada à mão num estudo de mortalidade ficava sem sentido declarado, e
   'menor' é o padrão — daí saíam eficácia de −1431%, letra "a" na testemunha e
   a folha inteira falando em severidade e doença. Agora, quando o sentido NÃO
   foi declarado, ele vem do tipo do estudo e do catálogo daquele tipo. Escolha
   explícita do usuário nunca é sobrescrita: só se preenche o que está em branco.
   Roda no normalizeStudy, então conserta sozinho os estudos já gravados. */
function _sentidoDoTipo(s){
  try{
    var tipo=String((s&&s.tipoEstudo)||'').trim(); if(!tipo) return;
    var cat=(typeof CATALOGO_AVAL==='object'&&CATALOGO_AVAL[tipo])||null;
    var doTipo=!!TIPOS_SENTIDO_MAIOR[tipo];
    if(!cat && !doTipo) return;
    var porNome={};
    (cat||[]).forEach(function(c){ if(c&&c.nome) porNome[String(c.nome).toLowerCase()]=c.sentido||null; });
    /* O sentido entra no conteúdo assinado. Trocar o tipo do estudo o preenchia
       em avaliação já assinada, e a assinatura deixava de conferir. */
    if(s.finalizacao&&s.finalizacao.assinatura) return;
    (s.avaliacoes||[]).forEach(function(a){
      if(!a || !Array.isArray(a.variaveis)) return;
      if(a.carimbo&&a.carimbo.assinatura) return;
      a.variaveis.forEach(function(v){
        var cfg=(a.varcfg&&a.varcfg[v])||null;
        if(cfg && (cfg.sentido==='maior'||cfg.sentido==='menor')) return;   /* declarado: não toca */
        var sent=porNome[String(v).toLowerCase()];
        /* Sem entrada no catálogo, o tipo ainda decide: num estudo de
           Mortalidade, coluna com "morta"/"mortalidade" no nome é 'maior'. */
        if(!sent && doTipo && /mortalidad|mortos|morte/i.test(String(v))) sent='maior';
        if(!sent) return;
        if(!a.varcfg||typeof a.varcfg!=='object') a.varcfg={};
        a.varcfg[v]=Object.assign({}, a.varcfg[v], {sentido:sent, _sentidoDoTipo:true});
      });
    });
  }catch(e){}
}
var CATALOGO_AVAL={
  'Eficácia':[
    {nome:'Severidade',tipo:'pct',sub:10},
    {nome:'Incidência',tipo:'razao',N:20},
    {nome:'Nota de escala',tipo:'escala',escalaMax:4,sub:10},
    {nome:'Nº de lesões',tipo:'contagem',sub:10}
  ],
  'Mortalidade':[
    /* sentido 'maior': aqui a testemunha e a MENOR — o % de controle sai pela
       mortalidade corrigida de Abbott, nao pela reducao */
    {nome:'Mortalidade',tipo:'razao',N:20,sentido:'maior'},
    {nome:'Insetos vivos',tipo:'contagem'},
    {nome:'Insetos mortos',tipo:'contagem'}
  ],
  'Seletividade/Fitotoxicidade':[
    {nome:'Fitotoxicidade',tipo:'pct'},
    /* EWRC (1964): 1 = sem sintoma … 9 = morte total. Começa em 1 — o índice
       conta a partir do 1, senão a testemunha limpa sairia com 11%. */
    {nome:'Nota EWRC',tipo:'escala',escalaMin:1,escalaMax:9,escalaNome:'EWRC (1964): 1 sem sintoma · 5 médio · 9 morte total'},
    {nome:'Stand de plantas',tipo:'contagem'}
  ],
  /* FITOPATOLOGIA in vitro: mede-se a colônia em dois eixos perpendiculares e a
     média entra como diâmetro. A % de inibição do crescimento micelial sai contra
     a testemunha (fórmula de Abbott, que o estatistica.js já traz auditado) —
     por isso 'sentido:maior' NÃO se aplica: colônia menor = melhor controle. */
  'Fungo in vitro':[
    {nome:'Diâmetro da colônia (mm)',tipo:'numero',sub:2},
    {nome:'Crescimento micelial (mm/dia)',tipo:'numero'},
    {nome:'Esporulação (conídios/mL)',tipo:'contagem'}
  ],
  /* FOLHA DESTACADA: bancada, folha ou disco foliar em placa. Serve tanto para
     ácaro/inseto (mortalidade sobre a folha) quanto para fungo (lesão na folha
     destacada). As duas variáveis convivem porque o mesmo teste é usado pelos
     dois laboratórios — o sentido é que separa uma da outra. */
  'Folha destacada':[
    {nome:'Mortalidade',tipo:'razao',N:10,sentido:'maior'},
    {nome:'Severidade na folha',tipo:'pct'},
    {nome:'Diâmetro da lesão (mm)',tipo:'numero',sub:2},
    {nome:'Nº de indivíduos vivos',tipo:'contagem'}
  ],
  'Fungo in vivo':[
    {nome:'Severidade',tipo:'pct',sub:10},
    {nome:'Incidência',tipo:'razao',N:20},
    {nome:'Nº de lesões',tipo:'contagem',sub:10},
    {nome:'Nota de escala',tipo:'escala',escalaMax:4,sub:10}
  ],
  /* ARENA: pote = parcela, com planta e organismo. Dano na planta tem sentido
     'menor' (a testemunha infestada é a maior); morte da lesma e estado da lesma
     têm sentido 'maior'. Sim/não entra como razão n/N com N = 1: a média dos
     potes é a proporção, e a estatística a trata como tal. */
  /* Uma lesma por pote (10 lesmas/m² na arena): cada comportamento é sim/não
     por pote, gravado como razão n/1 — 0 não, 1 sim. "sentido maior" = o
     produto aumenta o valor (mortalidade, paralisação, muco). */
  'Moluscicida em arena':[
    {nome:'Consumo foliar (%)',tipo:'pct'},
    {nome:'Pellets íntegros',tipo:'contagem'},
    {nome:'Pellets mordidos',tipo:'contagem'},
    {nome:'Pellets desintegrados',tipo:'contagem'},
    {nome:'Lesma morta',tipo:'razao',N:1,sentido:'maior'},
    {nome:'Lesma ativa',tipo:'razao',N:1},
    {nome:'Lesma se alimentando',tipo:'razao',N:1},
    {nome:'Lesma paralisada',tipo:'razao',N:1,sentido:'maior'},
    {nome:'Muco (0–2)',tipo:'escala',escalaMax:2,sentido:'maior',escalaNome:'0 normal · 1 aumentado · 2 muito'}
  ],
  'Produtividade':[
    {nome:'Peso da parcela (g)',tipo:'numero'},
    {nome:'Nº de frutos',tipo:'contagem',sub:10},
    {nome:'Peso de 100 grãos (g)',tipo:'numero'}
  ]
};
function _avCatalogo(){
  var st=_avStudy(), t=(st&&st.tipoEstudo)||'';
  if(CATALOGO_AVAL[t]) return {tipo:t, itens:CATALOGO_AVAL[t]};
  var todas=[]; Object.keys(CATALOGO_AVAL).forEach(function(k){ todas=todas.concat(CATALOGO_AVAL[k]); });
  return {tipo:'', itens:todas};
}

/* ===== Grade de avaliação: tratamentos (linhas) × variáveis avaliadas (colunas dinâmicas) ===== */
var _avGrid={variaveis:[],notas:{},tipos:{},meta:{},varcfg:{},bruto:{}};
var _avAuto={on:false,pos:0};
function _avGridUser(){
  return (typeof _currentUserName==='function') ? _currentUserName() :
    ((_authUser&&(_authUser.displayName||_authUser.name||_authUser.email))||'Local/Offline');
}
function _avTouchCell(row,v){
  if(!_avGrid.meta||typeof _avGrid.meta!=='object') _avGrid.meta={};
  if(!_avGrid.meta[row]) _avGrid.meta[row]={};
  /* Depois do carimbo que substitui: a nota corrigida pode ter vindo de um
     celular adiantado (26/12). */
  var ant=_avGrid.meta[row][v], m={
    ts:_agoraTS(_celTs(ant)),
    user:_avGridUser(),
    por:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||null
  };
  /* Leitura dupla: a hora de cada avaliador nesta célula (sync-mescla.js, _celTsLeitor). */
  var q=(typeof avQuemAtivo==='function')?avQuemAtivo():null;
  if(ant&&ant.leit) m.leit=Object.assign({},ant.leit);
  if(q){ (m.leit=m.leit||{})[q]=m.ts; }
  _avGrid.meta[row][v]=m;
}
function _avCss(){ if(document.getElementById('avCss'))return; var s=document.createElement('style'); s.id='avCss';
  s.textContent='.av-ficha{margin:0 0 12px;border:1px solid var(--gp-green,#34d178);border-radius:13px;background:var(--gp-s2,#151a17);padding:11px 12px;scroll-margin-top:12px}'+
  '.av-ficha-head{display:flex;align-items:flex-start;gap:8px}.av-ficha-head>div{flex:1;min-width:0}.av-ficha-k{font-size:10px;font-weight:820;letter-spacing:.1em;text-transform:uppercase;color:var(--gp-text-3,#8e9991)}'+
  '.av-ficha-head b{font-size:22px;margin:0 4px}.av-ficha-pos{font-size:11px;color:var(--gp-text-3,#8e9991)}.av-ficha-sub{font-size:12px;color:var(--gp-text-2,#c8d1cb);margin-top:2px;overflow-wrap:anywhere}'+
  '.av-ficha-x{border:0;background:transparent;color:var(--gp-text-2,#c8d1cb);font-size:22px;line-height:1;padding:2px 6px;cursor:pointer}'+
  '.av-ficha-vars{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin:10px 0}.av-ficha-var{display:flex;flex-direction:column;gap:4px;min-width:0}'+
  '.av-ficha-nome{font-size:11px;font-weight:750;color:var(--gp-text-2,#c8d1cb);overflow-wrap:anywhere}.av-ficha-var .av-cell{width:100%;min-height:44px;font-size:16px;box-sizing:border-box}.av-ficha-var .av-cellwrap{display:flex;gap:4px;align-items:center}'+
  '.av-ficha-var .av-subbtn{min-height:44px;width:100%}.av-ficha-nav{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;margin-top:4px}'+
  '.av-ficha-nav button{min-height:44px;border-radius:10px;border:1px solid var(--gp-line-2,#3c4740);background:var(--gp-s3,#1b211d);color:var(--gp-text,#e9ede9);font:750 13px system-ui,sans-serif;cursor:pointer}.av-ficha-nav button:disabled{opacity:.35;cursor:default}'+
  '.av-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;margin-top:4px;padding-bottom:4px;position:relative}'+
  '.av-varlab{font-size:11px;font-weight:700;color:var(--text-2,#9ab39a);margin:8px 0 -2px}'+
  '.av-table{border-collapse:separate;border-spacing:0;font-size:12px;min-width:max-content}'+
  '.av-table th,.av-table td{border:1px solid var(--border,#2a3a2a);padding:4px 6px;text-align:center;white-space:nowrap}'+
  '.av-table th{background:var(--surface-2,#11210f);color:var(--text-2,#9ab39a);font-weight:700}'+
  /* A coluna fixa tem teto de largura, e com nowrap o texto que passava do teto
     era desenhado POR CIMA das colunas vizinhas ("T1 Testemunha não infestada."
     atravessava Dano final e AACPD). Aqui ele quebra linha dentro da própria
     coluna e nada escapa dela; o fundo é sólido para a rolagem lateral não
     aparecer através da coluna presa. */
  '.av-table th:first-child,.av-table td:first-child{position:sticky;left:0;z-index:2;min-width:58px;max-width:70px;white-space:normal;overflow-wrap:anywhere;overflow:hidden}'+
  '.av-table :where(td:first-child){background:var(--surface,#101613)}'+
  '.av-table th:first-child{z-index:3}'+
  '.av-tname{font-weight:800;color:var(--accent,#37d684);background:var(--surface-2,#11210f);font-size:11px;line-height:1.05}'+
  /* Tratamento com o produto embaixo: o id manda, o nome ajuda a ler. */
  '.av-table td.av-trat:first-child{min-width:76px;max-width:128px;text-align:left;line-height:1.2;padding:5px 7px}'+
  '.av-trat b{display:block;font-size:12px}'+
  '.av-trat small{display:block;margin-top:1px;font-size:10px;font-weight:500;opacity:.8}'+
  '.av-trat small.av-trat-tag{font-style:italic;opacity:.65}'+
  '.av-cellwrap{display:flex;align-items:center;gap:3px}'+
  '.av-step{flex:none;width:30px;height:32px;border:1px solid var(--border,#2a3a2a);background:var(--surface-2);color:var(--text);border-radius:7px;font-size:18px;font-weight:700;line-height:1;cursor:pointer;-webkit-user-select:none;user-select:none;touch-action:manipulation}'+
  '.av-step:active{background:rgba(127,170,127,.3)}'+
  '.av-cell{width:48px;box-sizing:border-box;background:var(--surface,#0a110a);border:1px solid var(--border,#2a3a2a);color:var(--text,#eaf3ed);border-radius:6px;padding:5px 3px;font-size:13px;text-align:center}'+
  '.av-cell-num{width:60px}'+
  '.av-hint{font-size:11px;color:var(--text-3);font-style:italic;margin:4px 0}.av-gridbtns{margin-top:6px}'+
  /* razão n/N, escala e sub-amostras */
  '.av-cell-sm{width:38px}.av-sep{color:#7c8a80;font-weight:800;padding:0 1px}'+
  '.av-der{font-size:10px;color:var(--campo-icone);font-weight:700;margin-top:2px;letter-spacing:.2px}'+
  '.av-der.vazio{color:#7c8a80;font-weight:400}'+
  '.av-subbtn{min-width:62px;background:var(--surface,#0a110a);border:1px solid var(--border,#2a3a2a);color:var(--text,#eaf3ed);border-radius:7px;padding:5px 6px;font-size:13px;font-weight:700;cursor:pointer;line-height:1.15}'+
  '.av-subbtn small{display:block;font-size:9px;font-weight:600;color:var(--text-3);letter-spacing:.3px}'+
  '.av-subbtn.cheia{border-color:rgba(55,214,132,.55)}.av-subbtn.cheia small{color:var(--campo-icone)}'+
  '.av-sub-ovl{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:3400;display:none;align-items:center;justify-content:center;padding:16px}'+
  '.av-sub-box{background:var(--surface,#0e150e);border:1px solid var(--border,#2a3a2a);border-radius:14px;max-width:400px;width:100%;padding:15px;box-sizing:border-box;color:var(--text,#eaf3ed);box-shadow:0 12px 40px rgba(0,0,0,.5)}'+
  '.av-sub-title{font-size:15px;font-weight:800;color:var(--text)}'+
  '.av-sub-sub{font-size:11px;color:var(--text-3);margin:2px 0 10px}'+
  '.av-sub-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(66px,1fr));gap:7px}'+
  '.av-sub-f{display:flex;flex-direction:column;gap:2px}.av-sub-f label{font-size:9px;color:var(--text-3);font-weight:700;text-transform:uppercase;letter-spacing:.4px}'+
  '.av-sub-inp{width:100%;box-sizing:border-box;background:var(--surface-2,#0a110a);border:1px solid var(--border,#2a3a2a);color:var(--text,#eaf3ed);border-radius:8px;padding:9px 4px;font-size:16px;text-align:center;font-weight:700}'+
  '.av-sub-inp:focus{border-color:var(--skin-selection);outline:none}'+
  '.av-sub-res{display:flex;justify-content:space-between;align-items:baseline;margin-top:11px;padding-top:9px;border-top:1px solid var(--border,#2a3a2a);font-size:12px;color:var(--text-2)}'+
  '.av-sub-res b{font-size:18px;color:var(--text,#eafaea)}'+ /* var(--text): a caixa segue o tema, texto fixo claro sumia no tema claro */
  '.av-sub-warn{font-size:10px;color:var(--ag-warn);margin-top:5px}'+
  '.av-sub-btns{display:flex;gap:8px;margin-top:12px}.av-sub-btns button{flex:1;border:none;border-radius:9px;padding:11px;font-weight:800;cursor:pointer}'+
  '.av-sub-ok{background:var(--acao-bg);color:var(--acao-ink)}.av-sub-clr{flex:none!important;background:var(--surface-3);color:var(--text-2);padding:11px 13px!important}'+
  '.avcol-ovl{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:3200;display:none;align-items:center;justify-content:center;padding:16px}'+
  '.avcol-box{background:var(--surface,#0e150e);border:1px solid var(--border,#2a3a2a);border-radius:14px;max-width:380px;width:100%;padding:16px;box-sizing:border-box;font:13px system-ui,sans-serif;color:var(--text,#eaf3ed);box-shadow:0 12px 40px rgba(0,0,0,.5)}'+
  '.avcol-title{font-size:15px;font-weight:700;color:var(--text);margin-bottom:6px}'+
  '.avcol-lab{display:block;font-size:11px;color:var(--text-3,#8aa88a);font-weight:600;letter-spacing:.3px;margin:10px 0 4px}'+
  '.avcol-inp{width:100%;box-sizing:border-box;background:var(--surface-2,#0a110a);border:1px solid var(--border,#2a3a2a);color:var(--text,#eaf3ed);border-radius:8px;padding:10px;font-size:15px}'+
  '.avcol-types{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:2px}'+
  '.avcol-chips{display:flex;flex-wrap:wrap;gap:6px}'+
  '.avcol-chip{background:var(--surface-2,#0a110a);border:1px solid var(--border,#2a3a2a);color:var(--text-2,#9ab39a);border-radius:999px;padding:6px 11px;font-size:12px;font-weight:700;cursor:pointer}'+
  '.avcol-chip:active,.avcol-chip:hover{border-color:var(--accent,#37d684);color:var(--accent,#37d684)}'+
  '.avcol-opts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:2px}'+
  '.avcol-note{font-size:10px;color:var(--text-3,#8aa88a);line-height:1.4;margin-top:7px}'+
  '.avcol-type{flex:1;display:flex;flex-direction:column;gap:2px;background:var(--surface-2,#0a110a);border:1px solid var(--border,#2a3a2a);color:var(--text,#eaf3ed);border-radius:9px;padding:9px;font-size:13px;font-weight:700;cursor:pointer;text-align:center}'+
  '.avcol-type small{font-weight:400;font-size:10px;color:var(--text-3,#8aa88a)}'+
  '.avcol-type.on{border-color:var(--skin-selection);background:var(--skin-selection);color:var(--skin-selection-ink)}'+
  '.avcol-type.on small{color:inherit;opacity:.75}'+
  '.avcol-btns{display:flex;gap:8px;margin-top:14px}'+
  '.avcol-ok{flex:1;background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:9px;padding:11px;font-weight:700;font-size:14px;cursor:pointer}'+
  '.avcol-cancel{background:var(--surface-3);color:var(--text-2);border:none;border-radius:9px;padding:11px 14px;font-weight:700;cursor:pointer}'+
  /* NÃO DIMINUI: a leitura abaixo da avaliação anterior sai em vermelho, sem
     travar nada. A cor é a de erro do padrão (cores-padrao.css), legível nos
     dois temas. */
  '.av-cell.av-queda,.av-auto-input.av-queda{color:var(--ag-err,#f87171);border-color:var(--ag-err,#f87171);font-weight:800;box-shadow:0 0 0 1px var(--ag-err,#f87171) inset}'+
  '.av-der.av-queda,.av-subbtn.av-queda{color:var(--ag-err,#f87171)}'+
  '.av-queda-msg{font-size:12px;font-weight:700;color:var(--ag-err,#f87171);margin-top:6px;line-height:1.35}.av-queda-msg:empty{display:none}'+
  ''+
  /* a caixa de triagem tem duas partes: a imediata (a cada tecla) e a do motor */
  '.av-tri-imed b,.av-tri-comp b{font-weight:800}.av-tri-comp{margin-top:7px;padding-top:7px;border-top:1px dashed rgba(101,77,23,.35)}.av-tri-comp:empty{display:none}'+
  '.av-tri-comp ul{margin:4px 0 0;padding-left:18px}.av-tri-comp li{margin:2px 0}.av-tri-comp small{display:block;opacity:.8;margin-top:3px}'+
  '.av-tri-q{color:#a33;font-weight:700}.av-tri-qd{font-weight:500;margin-top:4px}.av-tri-qd summary{cursor:pointer;font-weight:700}.av-tri-qd ul{margin:4px 0 0;padding-left:18px;max-height:160px;overflow:auto}.av-tri-comp button{margin-top:6px;padding:5px 10px;border:1px solid #c9a95a;background:#fff;color:#654d17;border-radius:7px;font:700 11px system-ui,sans-serif;cursor:pointer}';
  document.head.appendChild(s);
}

/* Grava um campo do BRUTO (n, N ou sub-amostra sN) e recalcula o derivado da célula.
   Devolve o valor já normalizado para devolver ao input. */
/* ===== O N DA PARCELA SOBREVIVE À AVALIAÇÃO ================================
   Numa razão n/N o N é o DENOMINADOR: quantos indivíduos aquela parcela tem.
   Em ensaio de coleta — um ramo por parcela, cada ramo com o seu número de
   insetos — esse número é propriedade DA PARCELA, não da leitura: vale para
   todas as avaliações seguintes.

   A grade nova herdava variáveis, tipos e varcfg da avaliação anterior, mas
   `bruto` nascia do `av.bruto` vazio — e o N por parcela mora exatamente ali.
   Sobrava só o N padrão da variável (varcfg.N), que a tela pintava em todas as
   linhas: quem lançou 17, 23 e 19 via os três virarem 20 na leitura seguinte,
   e o percentual saía sobre o denominador errado.

   Herda SÓ o N. O n (mortos/afetados) é a leitura desta avaliação e tem de ser
   lançado — repetir o n anterior seria inventar dado. A avaliação mais recente
   ganha, e nada é sobrescrito: N já preenchido nesta grade fica como está. */
function _avHerdarN(study, av, grid){
  if(!study||!grid||!grid.bruto) return;
  var todas=(study.avaliacoes||[]).filter(Boolean), alvo=todas.indexOf(av);
  var antes=todas.filter(function(x,i){
    if(x===av) return false;
    var dx=String(x.data||''), da=String((av&&av.data)||'');
    if(dx&&da&&dx!==da) return dx<da;
    return alvo<0||i<alvo;
  }).sort(function(a,b){ var x=String(a.data||''), y=String(b.data||''); return x<y?-1:x>y?1:todas.indexOf(a)-todas.indexOf(b); });
  if(!antes.length) return;
  (grid.variaveis||[]).forEach(function(v){
    if(_avTipo(grid,v)!=='razao') return;
    for(var i=antes.length-1;i>=0;i--){          /* da mais recente para trás */
      var fonte=antes[i].bruto||{};
      Object.keys(fonte).forEach(function(key){
        var cel=fonte[key]&&fonte[key][v];
        var N=cel&&cel.N;
        if(N==null||String(N).trim()==='') return;
        if(!grid.bruto[key]) grid.bruto[key]={};
        if(!grid.bruto[key][v]) grid.bruto[key][v]={};
        var atual=grid.bruto[key][v].N;
        if(atual==null||String(atual).trim()==='') grid.bruto[key][v].N=String(N);
      });
    }
  });
}
/* O QUE FOI DIGITADO NA GRADE, LIDO SEM ADIVINHAR.
   parseFloat aceitava qualquer coisa: "12a" virava 12, "1,5,3" virava 1,5 e uma
   contagem "1.200" virava 1,2 e depois 1 — calada. Agora:
     · só número de verdade (vírgula ou ponto decimal; espaço ignorado);
     · "1.200" (ponto de milhar) só vale onde o número é INTEIRO (contagem,
       n/N); numa porcentagem ou medida ele é ambíguo e volta com aviso;
     · inteiro esperado e veio decimal: recusa, não trunca.
   Devolve {n} ou {erro}. Quem chama mostra o erro e não grava. */
function _avLerDigitado(val, inteiro, aceitos){
  var s=String(val==null?'':val).trim().replace(/\s+/g,'');
  if(s==='') return {vazio:true};
  /* O próprio app grava 3,456 como "3.456". Relido, isso caía na regra do ponto
     de milhar e a nota sumia ao reabrir e salvar (revisão do código 26/12). O
     valor já gravado, ou o que o app acabou de escrever no campo, vale como está. */
  if(aceitos && /^\d+\.\d+$/.test(s) && String(Number(s))===s && aceitos.some(function(a){ return a!=null && String(a).trim()===s; })){
    var nA=Number(s);
    if(inteiro && nA!==Math.floor(nA)) return {erro:'Contagem é número inteiro: "'+s+'".'};
    return {n:nA};
  }
  if(/^\d{1,3}(\.\d{3})+$/.test(s)){
    if(!inteiro) return {erro:'"'+s+'" é ambíguo: use vírgula para decimal (ex.: 1,25).'};
    s=s.replace(/\./g,'');
  }
  if(/^-/.test(s)) return {erro:'Valor negativo não existe aqui: "'+String(val).trim()+'".'};
  if(s.includes('.') && s.includes(',')){
    var misto=_numBR(s,NaN);
    if(isFinite(misto)) s=String(misto);
  }
  if(!/^(\d+([.,]\d+)?|[.,]\d+)$/.test(s)) return {erro:'"'+String(val).trim()+'" não é um número.'};
  var n=Number(s.replace(',','.'));
  if(!isFinite(n)) return {erro:'Número inválido.'};
  if(inteiro && n!==Math.floor(n)) return {erro:'Contagem é número inteiro: "'+String(val).trim()+'".'};
  return {n:n};
}
function _avAviso(msg){ try{ if(typeof _stxToast==='function') _stxToast(msg); }catch(e){} }
function _avWriteBruto(key,v,campo,val,quieto){
  var cfg=_avCfg(_avGrid,v), cel=_avCel(_avGrid,key,v,true);
  var _brutoAntes=JSON.stringify(cel||{}), _vazioAntes=!_avBrutoLancado(cfg,cel);
  var _avAviso=quieto?function(){}:window._avAviso||function(){};
  var inteiro=(cfg.tipo==='razao' || (cfg.tipo==='contagem' && !(typeof _avEhMedidaLivre==='function' && _avEhMedidaLivre(v))));
  var lido=_avLerDigitado(val,inteiro,[cel&&cel[campo]]), num='';
  /* Fora da faixa NÃO vira o limite: nota 12 numa escala 0–9 não é 9, é erro de
     digitação — gravar 9 inventaria o máximo. Recusa com aviso e não grava. */
  if(lido.erro){ _avAviso(lido.erro); }
  else if(!lido.vazio){
    num=lido.n;
    if(cfg.tipo==='escala' && (num>cfg.escalaMax || num<(cfg.escalaMin||0))){ _avAviso(v+': nota '+num+' fora da escala ('+(cfg.escalaMin||0)+'–'+cfg.escalaMax+'). Confira.'); num=''; }
    else if(cfg.tipo==='pct' && num>100 && (typeof _avTetoPct!=='function' || _avTetoPct(v))){ _avAviso(v+': '+num+'% passa de 100%. Confira.'); num=''; }
  }
  var out=(num==='')?'':String(num);
  if(campo==='n'||campo==='N'){
    /* n maior que N virava 100% calado (o derivado corta n em N). É erro de
       digitação em um dos dois: o que acabou de entrar não é gravado. */
    var outro=(campo==='n')?_numBR(cel.N,NaN):_numBR(cel.n,NaN);
    if(out!=='' && isFinite(outro) && ((campo==='n'&&num>outro)||(campo==='N'&&outro>num))){
      _avAviso(v+': n ('+(campo==='n'?num:outro)+') maior que N ('+(campo==='N'?num:outro)+'). Confira.'); out='';
    }
    cel[campo]=out;
    /* A célula MOSTRA o N padrão da variável (varcfg.N — do catálogo ou do nº de
       organismos por arena do protocolo) enquanto ninguém digita outro. Gravar só
       o n deixava o N em branco: a tela dizia 5/20 e a porcentagem não saía. O
       que se vê é o que vale — o padrão passa a ser dado da parcela. */
    if(campo==='n' && out!=='' && (cel.N==null||String(cel.N).trim()==='') && cfg.N>0) cel.N=String(cfg.N);
  }
  else {
    var i=parseInt(String(campo).slice(1))||0;
    if(!Array.isArray(cel.sub)) cel.sub=[];
    while(cel.sub.length<=i) cel.sub.push('');
    cel.sub[i]=out;
  }
  /* SUB-AMOSTRA QUE NÃO MUDA A MÉDIA TAMBÉM É LANÇAMENTO (estudo completo,
     21/12). O carimbo da célula só vinha de _avRecalc, quando a nota derivada
     mudava: amostra 2 = 15 com a média seguindo 15 não carimbava, a mescla
     empatava e ficava com a nuvem, e a sub-amostra sumia segundos depois. */
  /* Sem leitura bruta antes nem agora não há o que derivar: a nota que já
     existe fica. Ao desligar a leitura dupla, a média dos dois avaliadores não
     tem bruto, e a primeira leitura da tela a apagava. */
  if(_vazioAntes && !_avBrutoLancado(cfg,cel)) return out;
  if(JSON.stringify(cel||{})!==_brutoAntes) _avTouchCell(key,v);
  _avRecalc(key,v);
  return out;
}
/* Atualiza só os rótulos derivados da grade (sem re-renderizar: não rouba o foco). */
function _avRefreshDer(){
  var w=document.getElementById('avGridWrap'); if(!w) return;
  Array.prototype.forEach.call(w.querySelectorAll('.av-der'), function(el){
    var k=el.getAttribute('data-dt'), v=el.getAttribute('data-dv'); if(!k||!v) return;
    var val=(_avGrid.notas[k]&&_avGrid.notas[k][v]!=null)?String(_avGrid.notas[k][v]):'';
    el.textContent=(val===''?'—':_vBR(val)+_avDerSuf(_avCfg(_avGrid,v)));
    el.classList.toggle('vazio', val==='');
  });
  Array.prototype.forEach.call(w.querySelectorAll('.av-subbtn'), function(el){
    var k=el.getAttribute('data-dt'), v=el.getAttribute('data-dv'); if(!k||!v) return;
    var cfg=_avCfg(_avGrid,v), val=(_avGrid.notas[k]&&_avGrid.notas[k][v]!=null)?String(_avGrid.notas[k][v]):'';
    var ch=_avSubCheias((_avGrid.bruto[k]||{})[v]);
    el.innerHTML=(val===''?'—':esc(_vBR(val)))+'<small>'+ch+'/'+cfg.sub+'</small>';
    el.classList.toggle('cheia', ch>=cfg.sub);
  });
}
function avValidateCell(inp){
  var v=inp.getAttribute('data-v'), t=inp.getAttribute('data-t'), b=inp.getAttribute('data-b');
  if(!v && inp.getAttribute && inp.getAttribute('data-auto-v')){
    v=inp.getAttribute('data-auto-v'); t=inp.getAttribute('data-auto-t'); b=inp.getAttribute('data-auto-b')||b;
  }
  if(!v) {
    var a= (typeof _avAutoState === 'function') ? _avAutoState() : null;
    if(a){ v=a.v; t=a.row.key; if(!b && a.campo) b=a.campo; }
  }
  if(!v) return;
  if(b && t){ /* célula com dado bruto (razão n/N, escala, sub-amostra) */
    inp.value=_avWriteBruto(t,v,b,inp.value);
    _avEspelhar(inp);
    _avRefreshDer();
    _avPersistNow();
    if(/^s\d+$/.test(b)){ try{ var _cfgO=_avCfg(_avGrid,v), _o=_avSubOutlierInfo(_avSubList(_avCel(_avGrid,t,v,true),_cfgO.sub));
      if(_o && 's'+_o.i===b && typeof _stxToast==='function') _stxToast(_o.msg); }catch(e){} }
    return;
  }
  var tp=(_avGrid.tipos&&_avGrid.tipos[v]==='contagem')?'contagem':'pct';
  var _tr=(typeof _avTipo==='function')?_avTipo(_avGrid,v):tp; /* 'numero' não tem teto de 100 */
  var val=inp.value.trim();
  if(val===''){ _avEspelhar(inp); return; }
  /* Recusa em vez de ajustar: "150" num % não é 100, "2,7" numa contagem não é
     2 — gravar o limite ou o truncado inventaria um dado com cara de lido. */
  var _inteiro=(tp!=='pct') && !(typeof _avEhMedidaLivre==='function' && _avEhMedidaLivre(v));
  var _gravado=((_avGrid.notas||{})[t]||{})[v];
  var lido=_avLerDigitado(val,_inteiro,[_gravado, inp.getAttribute&&inp.getAttribute('data-antes'), inp.getAttribute&&inp.getAttribute('data-lido')]), num=lido.n;
  if(!lido.erro && tp==='pct' && num>100 && _tr!=='numero' && (typeof _avTetoPct!=='function' || _avTetoPct(v)))
    lido={erro:v+': '+num+'% passa de 100%. Confira.'};
  if(lido.erro){
    /* Recusado, volta o que estava salvo: "150" sobre um 20 salvo apagava o 20
       (testadores 26/12, C4). No modo automático a cada tecla já gravou o que
       passava pela conferência ("1", "15"), então o anterior é o do foco. */
    var _antes=inp.getAttribute&&inp.hasAttribute&&inp.hasAttribute('data-antes')?inp.getAttribute('data-antes'):(((_avGrid.notas||{})[t]||{})[v]);
    _antes=(_antes==null?'':String(_antes));
    inp.value=_antes;
    if(t&&v){ try{ var _g=((_avGrid.notas||{})[t]||{})[v]; if(String(_g==null?'':_g)!==_antes) _avSetCell(t,v,_antes); }catch(e){} }
    _avEspelhar(inp);
    _stxToast(lido.erro+(_antes!==''?' Ficou o valor anterior ('+_antes+').':''));
    return;
  }
  try{ inp.removeAttribute('data-antes'); }catch(e){}
  inp.value=String(num);
  try{ inp.setAttribute('data-lido',String(num)); }catch(e){}
  _avEspelhar(inp);
  _avPersistNow(); /* autosave da grade manual no blur */
}

/* Croqui operacional da avaliação. A posição vem da ordem por bloco do
   delineamento/randomização; por isso ele serve para orientar o lançamento e
   não se apresenta como coordenada GPS da parcela. */
var _avCroquiOpen=true, _avCroquiKey=null;
/* Mesmo que _jsArg (agracta-util.js): \\ e ' sozinhos não bastavam — aspa
   dupla fechava o atributo e &#39; voltava a ser aspa antes do JS. */
function _avCroquiEscJs(v){ return String(v==null?'':v).replace(/[\\'"&<>\r\n\u2028\u2029]/g,function(c){ return '\\u'+('000'+c.charCodeAt(0).toString(16)).slice(-4); }); }
/* PARCELA PERDIDA — data de referência: a data na tela (vData) da avaliação
   aberta. Uma parcela perdida em 27/11 continua valendo nas leituras de antes. */
function _avRefPerda(){
  var el=document.getElementById('vData'), d=el&&el.value;
  if(!d){ var st=_avStudy(); var av=st&&(st.avaliacoes||[]).find(function(a){return a&&a.id===editingAvId;}); d=av&&av.data; }
  return {data:d||todayISO()};
}
function _avPerdida(rw){ return (AvaliacaoCore.perdida&&rw)?AvaliacaoCore.perdida(_avStudy(),rw,_avRefPerda()):null; }
function _avRowTemLeitura(key){
  var r=_avGrid.notas[key]||{}; for(var v in r){ if(r[v]!=null&&String(r[v]).trim()!=='') return true; }
  var b=_avGrid.bruto[key]||{}; for(var w in b){ var c=b[w]||{}; if(c.n!=null&&String(c.n).trim()!=='') return true; if((c.sub||[]).some(function(x){return x!=null&&String(x).trim()!=='';})) return true; }
  return false;
}
function avParcelaPerdida(key){
  var st=_avStudy(); if(!st) return;
  var _fs=document.getElementById('avFs'); if(_fs&&_fs.disabled){ _stxToast('Avaliação travada. Destrave para editar.'); return; }
  var row=_avRowsForStudy(st,false).find(function(r){return r.key===key;}); if(!row) return;
  var ref=_avRefPerda().data;
  /* Na bancada a unidade é o pote, e trator e estande não têm o que fazer lá. */
  var _lab=false; try{ _lab=isQuadraLab(curV); }catch(e){}
  var _un=_ueNome(st,(typeof curV!=='undefined'?curV:'')), _fem=(_un!=='pote'), _Un=_un.charAt(0).toUpperCase()+_un.slice(1);
  var nome=row.nome||(typeof _parcelaNome==='function'?_parcelaNome(row):(row.tratId+' · rep '+(row.repDisplay||row.rep)));
  _formulario({titulo:_Un+(_fem?' perdida':' perdido'), sub:nome+'. A partir da data abaixo '+(_fem?'ela':'ele')+' sai das pendências e entra na análise como dado ausente. As leituras de antes continuam valendo.', ok:_fem?'Marcar como perdida':'Marcar como perdido',
    campos:[{id:'motivo',rotulo:'Motivo',obrigatorio:true,placeholder:_lab?(_un==='placa'?'ex.: placa contaminada, trincada':'ex.: pote tombado, fuga dos insetos, contaminação'):'ex.: pisoteada pelo trator, alagamento, falha de estande'},
            {id:'desde',rotulo:_fem?'Perdida desde':'Perdido desde',tipo:'date',obrigatorio:true,valor:ref,dica:'Normalmente a data desta avaliação.'}]},
    function(v){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(v.desde)) return 'Informe a data.';
      if(v.desde<=ref && _avRowTemLeitura(key)) return 'Esta parcela tem leituras nesta avaliação. Apague-as antes ou use uma data posterior a '+isoToBR(ref)+'.';
      /* E nas OUTRAS avaliações desde a data: uma leitura no meio do caminho
         ficaria gravada numa parcela que a análise declara perdida. */
      var _comLeitura=(st.avaliacoes||[]).filter(function(a){
        if(!a||!a.data||a.data<v.desde||a.data===ref) return false;
        var n=(a.notas||{})[key]; if(!n) return false;
        return Object.keys(n).some(function(k){ return n[k]!=null&&String(n[k]).trim()!==''; });
      }).map(function(a){ return isoToBR(a.data); });
      if(_comLeitura.length) return 'Esta parcela tem leituras em '+_comLeitura.join(', ')+', depois de '+isoToBR(v.desde)+'. Apague-as antes ou use uma data posterior.';
      if(!Array.isArray(st.parcelasPerdidas)) st.parcelasPerdidas=[];
      var quem=(typeof _authUser!=='undefined'&&_authUser&&(_authUser.displayName||_authUser.email))||'';
      st.parcelasPerdidas.push({key:key,tratId:row.tratId,rep:row.rep,parcela:row.parcela||row.campo||null,desde:v.desde,motivo:v.motivo,por:quem,em:new Date().toISOString()});
      try{ logStudyAuditInObject(st,'parcela_perdida','Parcela '+nome+' perdida desde '+isoToBR(v.desde)+': '+v.motivo); }catch(e){}
      try{ save(); }catch(e){}
      if(_avAuto.on){ var stp=_avAutoSteps(); if(_avAuto.pos>=stp.length) _avAuto.pos=Math.max(0,stp.length-1); }
      renderAvGrid();
      _stxToast(_Un+(_fem?' marcada como perdida':' marcado como perdido')+' desde '+isoToBR(v.desde)+'.');
    });
}
function avParcelaRecuperar(key){
  var st=_avStudy(); if(!st) return;
  var p=AvaliacaoCore.perdida(st,{key:key},_avRefPerda()); if(!p) return;
  /* Mesmo nome da grade ("T4d (4D)") na trilha e no pedido de motivo (N6). */
  var _rw=null; try{ _rw=_avRowsForStudy(st,false).find(function(r){ return r&&r.key===key; })||null; }catch(e){}
  var _nmP=(_rw&&(_rw.nome||(typeof _parcelaNome==='function'?_parcelaNome(_rw):'')))||p.parcela||key;
  /* Outras avaliações desde a perda já a contam como perdida (e podem estar
     assinadas). Desfazer de vez deixava essas avaliações incompletas com selo
     ok (testes de estatística 26/12, item 34): a parcela volta a partir desta. */
  var R=_avRefPerda().data, antes=(st.avaliacoes||[]).filter(function(a){ return a&&a.data&&a.id!==editingAvId&&(!p.desde||String(a.data)>=String(p.desde))&&String(a.data)<String(R); });
  var _ls=antes.map(function(a){ return isoToBR(a.data)+((a.carimbo&&(a.carimbo.rubrica||a.carimbo.assinatura))?' (assinada)':''); }).join(', ');
  /* Como a perda, a volta pede o motivo (escolha 9 do Victor, 27/12). */
  _formulario({titulo:'Recuperar parcela', ok:'Recuperar',
    sub:'Parcela '+_nmP+', perdida desde '+isoToBR(p.desde)+': '+p.motivo+'. '+(antes.length
      ?('Volta ao ensaio a partir de '+isoToBR(R)+'. Em '+_ls+' continua perdida.')
      :'A perda é desfeita e ela volta às pendências.'),
    campos:[{id:'motivo',rotulo:'Motivo',tipo:'textarea',obrigatorio:true,placeholder:'ex.: marcada por engano, estande recuperado'}]},
    function(v){
      if(antes.length){
        p.ate=R;
        try{ logStudyAuditInObject(st,'parcela_recuperada','Parcela '+_nmP+' voltou ao ensaio em '+isoToBR(R)+' (perdida de '+isoToBR(p.desde)+' a '+isoToBR(R)+'; continua perdida em '+_ls+'): '+v.motivo,{motivo:v.motivo}); }catch(e){}
      } else {
        p.desfeitaEm=new Date().toISOString();
        try{ logStudyAuditInObject(st,'parcela_recuperada','Parcela '+_nmP+' voltou ao ensaio (perda de '+isoToBR(p.desde)+' desfeita): '+v.motivo,{motivo:v.motivo}); }catch(e){}
      }
      try{ save(); }catch(e){}
      renderAvGrid();
      return '';
    });
}
function _avCroquiStatus(row, vars){
  if(typeof _avPerdida==='function' && _avPerdida(row)) return 'perdida';
  return AvaliacaoCore.parcela(_avGrid,row,vars,true).state;
}
function avCroquiHtml(st, rows, vars){
  if(!st||!rows||!rows.length) return '';
  if(typeof curV!=='undefined'&&studyEhBancada(curV)) return bancadaAvaliacaoHtml(st,vars);
  if(window.AgractaParcelas){var fisico=window.AgractaParcelas.evaluation(st,rows,vars);if(fisico)return fisico;}
  var byRep={}, order=[];
  rows.forEach(function(row){ var rep=Number(row.rep)||1; if(!byRep[rep]){byRep[rep]=[];order.push(rep);} byRep[rep].push(row); });
  var complete=0, partial=0, empty=0, perdidas=0;
  /* Parcela perdida não é pendente: a legenda dizia "1 pendente" com tudo lançado (rodada 22/12). */
  rows.forEach(function(r){ var x=_avCroquiStatus(r,vars); if(x==='done')complete++; else if(x==='partial')partial++; else if(x==='perdida')perdidas++; else empty++; });
  var h='<div class="av-croqui"><div class="av-croqui-head"><span class="av-croqui-title">Croqui de parcelas</span><span class="av-croqui-sub">'+rows.length+' parcelas</span><button type="button" class="av-croqui-toggle" onclick="toggleAvCroqui()">'+(_avCroquiOpen?'Ocultar':'Mostrar')+'</button></div>';
  if(!_avCroquiOpen) return h+'</div>';
  h+='<div class="av-croqui-body">';
  order.forEach(function(rep){
    var set=byRep[rep], cols=Math.min(Math.max(set.length,1),6);
    h+='<div class="av-croqui-rep"><div class="av-croqui-rep-label">Bloco / repetição '+esc(_repDisplay(rep))+'</div><div class="av-croqui-grid" style="--croqui-cols:'+cols+';--croqui-cel:'+Math.min(cols,5)+'">';
    set.forEach(function(row){
      var state=_avCroquiStatus(row,vars), label=row.campo||row.label||row.key, _nmC=row.nome||(String(row.tratId||'')+(typeof _repDisplay==='function'?_repDisplay(row.rep):String(row.rep||'')));
      h+='<button type="button" class="av-croqui-parcela '+state+(_avCroquiKey===row.key?' selected':'')+'" onclick="avCroquiSelect(\''+_avCroquiEscJs(row.key)+'\')" title="'+esc((row.produto?row.produto+' · ':'')+label)+'">'+
        '<span class="n">'+esc(_nmC)+'</span><span class="p">'+esc(label!==_nmC?label:'')+'</span></button>';
    });
    h+='</div></div>';
  });
  h+='<div class="av-croqui-legend"><span><i class="empty"></i> '+empty+' pendente'+(empty===1?'':'s')+'</span><span><i class="partial"></i> '+partial+' parcia'+(partial===1?'l':'is')+'</span><span><i class="done"></i> '+complete+' concluída'+(complete===1?'':'s')+'</span>'+(perdidas?'<span>'+perdidas+' perdida'+(perdidas===1?'':'s')+'</span>':'')+'</div>'+
     '<div class="av-croqui-hint">Posicione o croqui no mapa para ver a disposição no campo.</div></div></div>';
  return h;
}
function toggleAvCroqui(){ _avCroquiOpen=!_avCroquiOpen; renderAvGrid(); }
function avCroquiSelect(key){
  /* Trocar de parcela não pode perder um valor ainda presente no input. */
  var fs=document.getElementById('avFs'),locked=fs&&fs.disabled;
  if(!locked&&typeof _avSyncInputs==='function')_avSyncInputs();
  _avCroquiKey=key;
  var st=_avStudy();
  if(_avAuto.on&&st){
    var steps=_avAutoSteps(), idx=-1;
    /* Continuar de onde parou: a primeira sub-amostra VAZIA da parcela, não a
       amostra 1 de uma parcela que já tem 3 de 5 leituras (uso em campo). */
    var vazio=-1;
    steps.forEach(function(s,i){ if(!(s.row&&s.row.key===key))return; if(idx<0)idx=i; if(vazio<0&&String(_avStepVal(s)).trim()==='')vazio=i; });
    if(vazio>=0) idx=vazio;
    if(idx>=0) _avAuto.pos=idx;
  }
  renderAvGrid();
  setTimeout(function(){
    var w=document.getElementById('avGridWrap'); if(!w)return;
    if(_avAuto.on){var auto=document.getElementById('avAutoInput');if(auto){auto.scrollIntoView({block:'center',behavior:'smooth'});if(!locked){auto.focus();auto.select&&auto.select();}return;}}
    var ficha=document.getElementById('avFicha');
    if(ficha){ ficha.scrollIntoView({block:'start',behavior:'smooth'}); var f0=ficha.querySelector('.av-cell'); if(f0&&!locked){ f0.focus({preventScroll:true}); f0.select&&f0.select(); } return; }
    var input=Array.prototype.find.call(w.querySelectorAll('.av-cell'),function(el){return el.getAttribute('data-t')===key;});
    if(input){ input.scrollIntoView({block:'center',inline:'center',behavior:'smooth'}); if(!locked){input.focus(); input.select&&input.select();} }
  },30);
}

/* Conteúdo de uma célula de lançamento. A tabela e a ficha da parcela usam o
   mesmo HTML, então os dois caminhos gravam pelo mesmo avValidateCell. */
function _avCellHtml(rw,v){
  var _pd=(typeof _avPerdida==='function')?_avPerdida(rw):null; if(_pd) return '<span class="av-na av-perdida" title="Parcela perdida desde '+esc(isoToBR(_pd.desde))+' — '+esc(_pd.motivo||'')+'">perdida</span>';
  if(AvaliacaoCore.naoAplicavel(_avGrid,rw,v))return '<span class="av-na" title="Não se aplica — definido no protocolo">—</span>';
  /* coluna calculada (modulos/formulas-avaliacao.js): só mostra, não se digita */
  if(typeof _avEhFormula==='function'&&_avEhFormula(_avGrid,v)) return _avFormulaCelHtml(rw,v);
  var row=_avGrid.notas[rw.key]||{}, old=(rw.rep===1&&_avGrid.notas[rw.tratId])?_avGrid.notas[rw.tratId]:{};
  var val=(row[v]!=null&&row[v]!=='')?row[v]:((old&&old[v]!=null)?old[v]:'');
  var cfg=_avCfg(_avGrid,v), k=esc(rw.key), ev=esc(v);
  if(cfg.tipo==='razao'){
    var cel=(_avGrid.bruto[rw.key]||{})[v]||{};
    var nv=(cel.n==null?'':cel.n), Nv=(cel.N==null||cel.N===''?(cfg.N||''):cel.N);
    return '<div class="av-cellwrap">'+
      '<input class="av-cell av-cell-sm" data-t="'+k+'" data-v="'+ev+'" data-b="n" value="'+esc(nv)+'" inputmode="numeric" onfocus="_avMarcaAntes(this)" onblur="avValidateCell(this)">'+
      '<span class="av-sep">/</span>'+
      '<input class="av-cell av-cell-sm" data-t="'+k+'" data-v="'+ev+'" data-b="N" value="'+esc(Nv)+'" inputmode="numeric" onfocus="_avMarcaAntes(this)" onblur="avValidateCell(this)">'+
      '</div><div class="av-der'+(val===''?' vazio':'')+'" data-dt="'+k+'" data-dv="'+ev+'">'+(val===''?'—':esc(_vBR(val))+_avDerSuf(cfg))+'</div>';
  } else if(cfg.sub>1){
    var celS=(_avGrid.bruto[rw.key]||{})[v]||{}, ch=_avSubCheias(celS);
    return '<button type="button" class="av-subbtn'+(ch>=cfg.sub?' cheia':'')+'" data-dt="'+k+'" data-dv="'+ev+'" onclick="avOpenSub(\''+_jsArg(rw.key)+'\',\''+_jsArg(v)+'\')">'+
      (val===''?'—':esc(_vBR(val)))+'<small>'+ch+'/'+cfg.sub+'</small></button>';
  } else if(cfg.tipo==='escala'){
    var celE=(_avGrid.bruto[rw.key]||{})[v]||{}, e0=((celE.sub||[])[0]);
    return '<input class="av-cell" data-t="'+k+'" data-v="'+ev+'" data-b="s0" value="'+esc(e0==null?'':e0)+'" inputmode="numeric" placeholder="'+(cfg.escalaMin||0)+'–'+cfg.escalaMax+'" onfocus="_avMarcaAntes(this)" onblur="avValidateCell(this)">'+
      '<div class="av-der'+(val===''?' vazio':'')+'" data-dt="'+k+'" data-dv="'+ev+'">'+(val===''?'—':esc(_vBR(val))+_avDerSuf(cfg))+'</div>';
  } else if(cfg.tipo==='contagem'){
    return '<div class="av-cellwrap"><button type="button" class="av-step" onclick="avBump(this,-1)">−</button><input class="av-cell" data-t="'+k+'" data-v="'+ev+'" value="'+esc(val)+'" inputmode="numeric" onfocus="_avMarcaAntes(this)" onblur="avValidateCell(this)"><button type="button" class="av-step" onclick="avBump(this,1)">+</button></div>';
  } else {
    return '<input class="av-cell av-cell-num" data-t="'+k+'" data-v="'+ev+'" value="'+esc(val)+'" inputmode="decimal" placeholder="'+esc(_avPlaceholder(cfg,v))+'" onfocus="_avMarcaAntes(this)" onblur="avValidateCell(this)">';
  }
}
/* Ficha da parcela: tocar numa parcela do croqui abre, logo abaixo dele, os
   campos de lançamento daquela parcela e o botão de foto. Os campos são os
   mesmos da tabela (mesmo data-t/data-v), espelhados por _avEspelhar, então
   gravam pelo caminho de sempre: carimbo por célula, leitura dupla e autosave.
   No modo automático a caixa dele já faz esse papel. */
function _avFichaHtml(rows,vs){
  if(_avAuto.on||!_avCroquiOpen||!_avCroquiKey||!rows||!rows.length) return '';
  var i=-1; rows.some(function(r,j){ if(r.key===_avCroquiKey){i=j;return true;} return false; });
  if(i<0) return '';
  var rw=rows[i], prev=rows[i-1], next=rows[i+1], nome=function(r){ return esc(r.nome||r.campo||r.label||r.key); };
  var h='<div class="av-ficha" id="avFicha" data-ficha="'+esc(rw.key)+'"><div class="av-ficha-head"><div><span class="av-ficha-k">Parcela</span><b>'+nome(rw)+'</b><span class="av-ficha-pos">'+(i+1)+' de '+rows.length+'</span>'+
    '<div class="av-ficha-sub">'+esc(rw.tratId+(rw.produto?' · '+rw.produto:'')+' · repetição '+(rw.repDisplay||rw.rep))+'</div></div>'+
    '<button type="button" class="av-ficha-x" onclick="avFichaFechar()" aria-label="Fechar a ficha da parcela">×</button></div>';
  if(vs.length){
    h+='<div class="av-ficha-vars">'+vs.map(function(v){
      var cfg=_avCfg(_avGrid,v), suf=cfg.tipo==='pct'?(/%/.test(v)?'':' %'):cfg.tipo==='razao'?' n/N':cfg.tipo==='escala'?' '+(cfg.escalaMin||0)+'–'+cfg.escalaMax:'';
      if(cfg.sub>1) suf+=' ×'+cfg.sub;
      if(typeof _avEhFormula==='function'&&_avEhFormula(_avGrid,v)) suf+=' ƒ';
      return '<div class="av-ficha-var"><span class="av-ficha-nome">'+esc(v)+(suf?'<small style="opacity:.65">'+esc(suf)+'</small>':'')+'</span>'+_avCellHtml(rw,v)+'</div>';
    }).join('')+'</div>'+
    /* a queda desta parcela, dita na própria ficha (quem lança no campo olha aqui) */
    '<div class="av-queda-msg" data-ficha-queda="'+esc(rw.key)+'" role="status" aria-live="polite"></div>'+
    /* a escala diagramática na própria ficha: quem estima no campo olha aqui */
    vs.map(function(v){ return (typeof avDiagramaticaFaixa==='function')?avDiagramaticaFaixa(_avGrid,v):''; }).join('');
  } else h+='<div class="av-hint" style="margin:10px 0">Adicione uma coluna na tabela abaixo para lançar valores nesta parcela.</div>';
  h+='<div class="av-ficha-nav"><button type="button" onclick="avFichaIr(-1)"'+(prev?' aria-label="Parcela anterior: '+nome(prev)+'"':' disabled')+'>‹ '+(prev?nome(prev):'')+'</button>'+
    '<span style="display:inline-flex;align-items:center;justify-content:center"><button type="button" class="av-photo-btn" data-av-photo="'+esc(rw.key)+'">Foto</button><button type="button" class="av-foto-n" data-av-fotos="'+esc(rw.key)+'" hidden></button></span>'+
    '<button type="button" onclick="avFichaIr(1)"'+(next?' aria-label="Próxima parcela: '+nome(next)+'"':' disabled')+'>'+(next?nome(next):'')+' ›</button></div></div>';
  return h;
}
function avFichaIr(delta){
  var st=_avStudy(); if(!st) return;
  var rows=_avRowsForStudy(st,true), i=-1;
  rows.some(function(r,j){ if(r.key===_avCroquiKey){i=j;return true;} return false; });
  var alvo=rows[i+delta]; if(alvo) avCroquiSelect(alvo.key);
}
function avFichaFechar(){
  var fs=document.getElementById('avFs'); if(!(fs&&fs.disabled)&&typeof _avSyncInputs==='function') _avSyncInputs();
  _avCroquiKey=null; renderAvGrid();
}
/* A mesma célula pode estar na ficha e na tabela. _avSyncInputs lê todos os
   campos em ordem; sem espelho, o da tabela (antigo) apagaria o da ficha. */
function _avEspelhar(inp){
  var w=document.getElementById('avGridWrap'); if(!w||!inp) return;
  var t=inp.getAttribute('data-t'), v=inp.getAttribute('data-v'), b=inp.getAttribute('data-b')||'';
  if(!t||!v) return;
  Array.prototype.forEach.call(w.querySelectorAll('.av-cell'), function(el){
    if(el!==inp&&el.getAttribute('data-t')===t&&el.getAttribute('data-v')===v&&(el.getAttribute('data-b')||'')===b) el.value=inp.value;
  });
  /* Nota digitada na grade com o modo automático aberto: o cartão de cima
     mostrava o campo vazio e "0 de 12 preenchidas" (rodada 6.5.0, A1). */
  var ai=document.getElementById('avAutoInput');
  if(ai&&ai!==inp&&ai.getAttribute('data-auto-t')===t&&ai.getAttribute('data-auto-v')===v&&(ai.getAttribute('data-auto-b')||'')===b) ai.value=inp.value;
  if(typeof _avAutoProgRefresh==='function') _avAutoProgRefresh();
}

function renderAvGrid(){
  _avCss(); var w=document.getElementById('avGridWrap'); if(!w) return;
  var st=_avStudy(), rows=_avRowsForStudy(st,false), croquiRows=_avRowsForStudy(st,true), ts=(st&&st.tratamentos)||[];
  if(!ts.length){ w.innerHTML='<div class="av-hint">Cadastre os tratamentos do estudo (botão EDITAR) para lançar notas por tratamento.</div>'; return; }
  var vs=_avGrid.variaveis;
  var html='';
  if(st){
    if(st.randomizado)ensureStudyRandomizacao(st);
    html+='<div class="av-auto-bar"><button type="button" class="av-auto-toggle '+(_avAuto.on?'':'off')+'" role="switch" aria-checked="'+_avAuto.on+'" onclick="avAutoToggle()"><i aria-hidden="true"></i>Modo automático</button><span class="av-auto-note">'+(st.randomizado?'Ordem randomizada salva':'Ordem de cadastro · sem randomização experimental')+'</span></div>';
    if(_avAuto.on)html+=renderAvAutoBox();
  }
  vs.forEach(function(v){html+=_avLegendaHtml(_avGrid,v);});
  /* figuras da escala diagramática ao lado das leituras (modulos/escala-diagramatica.js) */
  if(typeof avDiagramaticaHtml==='function') html+=avDiagramaticaHtml(_avGrid,vs);
  html+='<div id="avForenseLive" class="av-forense-live" role="status" aria-live="polite"></div>';
  var _acoes='';
  /* A tela de "fotos seguidas": tira a foto e a identificação já passa para a
     próxima parcela, sem voltar à grade (fotos-estudo.js, fotosEmSequencia). */
  if(croquiRows.length>1) _acoes+='<button type="button" class="av-linha" data-av-photo-seq="1">'+ic('foto',22)+'<span class="fp-tx"><b>Fotos em sequência</b><small>parcela por parcela</small></span>'+ic('seta',20)+'</button>';
  /* Ler a etiqueta QR da estaca ou do frasco abre a ficha da parcela (etiquetas-qr.js). */
  if(croquiRows.length&&typeof avLerQR==='function') _acoes+='<button type="button" class="av-linha" onclick="avLerQR()">'+ic('qr',22)+'<span class="fp-tx"><b>Ler QR</b><small>etiqueta da estaca ou do frasco</small></span>'+ic('seta',20)+'</button>';
  if(_acoes) html+='<div class="av-linhas">'+_acoes+'</div>';
  /* No modo automático a parcela da vez já está na caixa acima: croqui e grade
     ficam recolhidos, a um toque. Fora dele, abertos como sempre. */
  html+=_avDobra('croqui','Croqui de parcelas','map',avCroquiHtml(st,croquiRows,vs));
  html+=_avFichaHtml(croquiRows,vs);
  var _antesGrade=html; html='';
  html+='<div class="av-scroll"><table class="av-table"><thead><tr><th>Parc.</th>';
  vs.forEach(function(v){
    var cfg=_avCfg(_avGrid,v), suf='';
    if(cfg.tipo==='pct' && !/%/.test(v) && (typeof _avTetoPct!=='function' || _avTetoPct(v))) suf=' <small style="opacity:.6">%</small>'; /* 'Altura (cm) %' confundia */
    else if(cfg.tipo==='razao') suf=' <small style="opacity:.6">n/N</small>';
    else if(cfg.tipo==='escala') suf=' <small style="opacity:.6">'+(cfg.escalaMin||0)+'–'+cfg.escalaMax+'</small>';
    if(cfg.sub>1) suf+=' <small style="opacity:.6">×'+cfg.sub+'</small>';
    var _fx=(typeof _avEhFormula==='function')&&_avEhFormula(_avGrid,v);
    if(_fx) suf+=' <small style="opacity:.6" title="'+esc('Calculada: '+_avGrid.varcfg[v].formula)+'">ƒ</small>';
    var _vjs=_jsArg(v);
    /* ↗ = "não diminui": avisa quando a leitura fica menor que a da avaliação
       anterior na mesma parcela. Nasce ligado pelo nome (mortos, severidade…). */
    var _ac=(typeof _avAcumula==='function')?_avAcumula(v):false;
    /* Ações da coluna num menu: eram quatro sinais soltos (lápis, seta, # e ×). */
    html+='<th><div class="av-col"><span>'+esc(v)+suf+'</span><details class="fp-mais"><summary aria-label="Ações da coluna '+esc(v)+'" title="Ações da coluna">'+ic('pontos',18)+'</summary><div class="fp-mais-l">'+
      '<button type="button" class="av-delcol" title="Corrigir o nome desta coluna" onclick="avRenameCol(\''+_vjs+'\')">Corrigir o nome</button>'+
      '<button type="button" class="av-delcol av-acum'+(_ac?' on':'')+'" aria-pressed="'+_ac+'" title="'+(_ac
        ?'Não diminui: avisa (sem impedir) quando a leitura fica menor que na avaliação anterior. Tocar para desligar.'
        :'Pode diminuir: sem aviso de queda. Tocar para avisar quando a leitura ficar menor que na avaliação anterior.')+'" onclick="avAcumulaCol(\''+_vjs+'\')">Aviso de queda: '+(_ac?'ligado':'desligado')+'</button>'+
      (_fx?'<button type="button" class="av-delcol" title="Ver ou trocar a fórmula desta coluna" onclick="avFormulaEditar(\''+_vjs+'\')">Fórmula</button>':
      (cfg.tipo==='pct'||cfg.tipo==='contagem'||cfg.tipo==='numero')?'<button type="button" class="av-delcol" title="'+(cfg.tipo==='numero'?'Tipo: número — tocar para voltar a %':'Transformar em número (medida sem teto de 100, com decimais)')+'" onclick="avTipoCol(\''+_vjs+'\')">'+(cfg.tipo==='numero'?'Voltar a %':'Transformar em número')+'</button>':'')+
      '<button type="button" class="av-delcol perigo" title="Remover coluna" onclick="avDelCol(\''+_vjs+'\')">Remover coluna</button></div></details></div></th>';
  });
  html+='<th><button type="button" class="av-addcol" onclick="avAddCol()">+ coluna</button></th></tr></thead><tbody>';
  rows.forEach(function(rw){
    html+='<tr data-av-row="'+esc(rw.key)+'"'+((typeof _avPerdida==='function'&&_avPerdida(rw))?' class="av-row-perdida"':'')+'><td class="av-tname" title="'+esc((rw.produto||'')+(rw.parcela?' · parcela '+rw.parcela:''))+'">'+esc(rw.nome||rw.label)+'</td>';
    vs.forEach(function(v){ html+='<td>'+_avCellHtml(rw,v)+'</td>'; });
    var _pdr=(typeof _avPerdida==='function')?_avPerdida(rw):null, _kjs=_jsArg(rw.key);
    html+='<td style="white-space:nowrap"><button type="button" class="av-photo-btn" data-av-photo="'+esc(rw.key)+'">Foto</button><button type="button" class="av-foto-n" data-av-fotos="'+esc(rw.key)+'" hidden></button>'+
      (_pdr?'<button type="button" class="av-perda-btn" title="Desfazer a perda" onclick="avParcelaRecuperar(\''+_kjs+'\')">Recuperar</button>'
           :'<button type="button" class="av-perda-btn" title="Parcela perdida (trator, gado, alagamento…)" onclick="avParcelaPerdida(\''+_kjs+'\')">Perdida…</button>')+'</td></tr>';
  });
  html+='</tbody></table></div>';
  html=_antesGrade+_avDobra('grade','Grade de notas','sheet',html);
  if(!vs.length) html+='<div class="av-gridbtns"><button type="button" class="av-addcol" onclick="avAddCol()">+ coluna (ex.: Puccinia)</button>'+
    (((_avStudy()||{}).tipoEstudo==='Moluscicida em arena')?'<button type="button" class="av-addcol" onclick="avConjuntoArena()">+ variáveis do ensaio de arena</button>':'')+'</div>';
  w.innerHTML=html;
  /* A grade nasce já dizendo o que vê: quedas em vermelho e a triagem (imediata
     e a do motor) preenchida, sem esperar a primeira tecla. */
  try{ avTriagemImediata(); }catch(e){}
  try{ avForenseCompletaPintar(); avForenseCompletaAgendar(600); }catch(e){}
}

function _avSyncInputs(){
  var w=document.getElementById('avGridWrap');
  if(!w){ if(typeof _avFormulasRecalc==='function') _avFormulasRecalc(); return; }
  var _recusados=0;
  Array.prototype.forEach.call(w.querySelectorAll('.av-cell'), function(inp){
    var t=inp.getAttribute('data-t'), v=inp.getAttribute('data-v'), b=inp.getAttribute('data-b');
    if(b && t && v){ var _antes=String(inp.value||'').trim(); inp.value=_avWriteBruto(t,v,b,inp.value,true); if(_antes!==''&&inp.value==='')_recusados++; return; } /* razão / escala / sub-amostra */
    if(!_avGrid.notas[t]) _avGrid.notas[t]={};

    var val = inp.value.trim();
    var old=(_avGrid.notas[t][v]==null?'':String(_avGrid.notas[t][v]));
    if(val !== '') {
      var tp=(_avGrid.tipos&&_avGrid.tipos[v]==='contagem')?'contagem':'pct'; var _tr=(typeof _avTipo==='function')?_avTipo(_avGrid,v):tp;
      /* mesma leitura do avValidateCell: recusa, não ajusta */
      var _int=(tp!=='pct') && !(typeof _avEhMedidaLivre==='function' && _avEhMedidaLivre(v));
      var lido=_avLerDigitado(val,_int,[old, inp.getAttribute('data-lido')]);
      if(!lido.erro && tp==='pct' && lido.n>100 && _tr!=='numero' && (typeof _avTetoPct!=='function' || _avTetoPct(v))) lido={erro:'acima de 100%'};
      if(lido.erro) {
        /* Recusado: fica o que estava gravado, como no avValidateCell (C4). */
        val = old;
        inp.value = old;
        _recusados++;
      } else {
        val = String(lido.n);
        inp.value = val;
      }
    }

    if(old!==String(val)){
      _avGrid.notas[t][v]=val;
      _avTouchCell(t,v);
    }
  });
  if(_recusados) _avAviso(_recusados+(_recusados>1?' valores recusados':' valor recusado')+' (inválido ou fora da faixa). Ficou o valor anterior.');
  /* Colunas calculadas: refeitas a partir do que acabou de ser lido. Todo
     caminho de gravação da grade passa por aqui (autosave e Salvar). */
  if(typeof _avFormulasRecalc==='function') _avFormulasRecalc();
}

function avBump(el,delta){
  var inp=el.parentNode.querySelector('.av-cell'); if(!inp) return;
  var n=parseFloat(inp.value); if(isNaN(n)) n=0; n+=delta; if(n<0) n=0;
  inp.value=(n%1===0)?String(n):n.toFixed(1);
  avValidateCell(inp);
}

function _avAutoRows(){ return _avRowsForStudy(_avStudy(),true); }

/* ===== Sub-amostras de uma parcela (ex.: 10 frutos) ===== */
var _avSubCtx=null;
/* Pega erro de digitação AINDA no campo: uma amostra muito fora da mão das
   outras da MESMA parcela. Achado de uso (09/12/2026): "45" no lugar de "4,5"
   entre 4,1 e 4,6 passou calado. A regra antiga (média ± 2,5 desvios) nunca
   disparava com 3 a 8 amostras: o próprio valor errado infla o desvio, e com
   n amostras o maior desvio possível é (n−1)/√n. Agora a comparação é com a
   MEDIANA das outras: 5× maior e pelo menos 10 unidades (pontos percentuais,
   num %) acima. Só para cima: amostra sadia no meio de doentes é comum.
   Com muitas amostras, a regra antiga continua valendo nos dois sentidos. */
function _avSubMediana(a){ a=a.slice().sort(function(p,q){return p-q;}); var k=a.length>>1; return a.length%2?a[k]:(a[k-1]+a[k])/2; }
function _avSubBR(x){ return String(Math.round(x*100)/100).replace('.',','); }
function _avSubOutlierInfo(vals){
  var xs=[], idx=[];
  (vals||[]).forEach(function(x,i){ var n=_numBR(x,NaN); if(isFinite(n)){ xs.push(n); idx.push(i); } });
  if(xs.length<3) return null;
  var pior=-1, pd=0;
  for(var i=0;i<xs.length;i++){
    var outros=xs.filter(function(_,j){ return j!==i; }), mo=_avSubMediana(outros), dif=xs[i]-mo;
    if(dif>=10 && mo>0 && xs[i]>=5*mo && dif>pd){ pior=i; pd=dif; }
  }
  if(pior<0 && xs.length>=4){
    var m=xs.reduce(function(a,b){return a+b;},0)/xs.length;
    var sd=Math.sqrt(xs.reduce(function(a,b){return a+(b-m)*(b-m);},0)/(xs.length-1));
    /* Contagem com muitos zeros: com 9 zeros, um "1" fica a mais de 2,5 DP e o
       aviso interrompia o lançamento por um valor normal (achado de uso 2). A
       regra de reserva também exige a diferença mínima de 10 unidades frente à
       mediana das outras — a mesma régua da regra principal. */
    if(sd>0) for(var k=0;k<xs.length;k++){
      var _mo=_avSubMediana(xs.filter(function(_,j){ return j!==k; }));
      if(Math.abs(xs[k]-m)>2.5*sd && Math.abs(xs[k]-_mo)>=10){ pior=k; break; }
    }
  }
  if(pior<0) return null;
  var resto=xs.filter(function(_,j){ return j!==pior; }).map(_avSubBR);
  var lista=resto.length>4?(resto.slice(0,4).join(', ')+'…'):(resto.length>1?(resto.slice(0,-1).join(', ')+' e '+resto[resto.length-1]):resto.join(''));
  return { i:idx[pior], valor:xs[pior],
    msg:'⚠ Confira: '+_avSubBR(xs[pior])+' (amostra '+(idx[pior]+1)+') contra '+lista+' nesta parcela.' };
}
function _avSubOutlier(vals){ var o=_avSubOutlierInfo(vals); return o?o.msg:''; }
/* Não bloqueia: pede confirmação UMA vez por conjunto de valores. "OK" é
   "foi lido assim"; "Cancelar" volta para a amostra. */
var _avSubConferidos={};
function _avSubConfirma(key, v){
  var cfg=_avCfg(_avGrid,v); if(!_avUsaBruto(cfg)) return true;
  var vals=_avSubList(_avCel(_avGrid,key,v,true),cfg.sub), o=_avSubOutlierInfo(vals);
  if(!o) return true;
  var sig=key+'|'+v+'|'+JSON.stringify(vals);
  if(_avSubConferidos[sig]) return true;
  var ok=confirm(o.msg.replace(/^⚠\s*/,'')+'\n\nOK: o valor foi lido assim, manter.\nCancelar: voltar e corrigir.');
  if(ok) _avSubConferidos[sig]=1;
  return ok;
}
function avOpenSub(key,v){
  _avSyncInputs(); _avCss();
  var cfg=_avCfg(_avGrid,v); if(!_avUsaBruto(cfg)) return;
  _avSubCtx={key:key,v:v};
  var m=document.getElementById('avSubModal');
  if(!m){ m=document.createElement('div'); m.id='avSubModal'; m.className='av-sub-ovl';
    m.onclick=function(e){ if(e.target===m) avCloseSub(); }; document.body.appendChild(m); }
  m.style.display='flex';
  _avSubRender();
  setTimeout(function(){ var i=m.querySelector('.av-sub-inp'); if(i){ i.focus(); if(i.select)i.select(); } },60);
}
function _avSubRender(){
  var m=document.getElementById('avSubModal'); if(!m||!_avSubCtx) return;
  var key=_avSubCtx.key, v=_avSubCtx.v, cfg=_avCfg(_avGrid,v);
  var rows=_avRowsForStudy(_avStudy(),false), rw=null;
  rows.forEach(function(r){ if(r.key===key) rw=r; });
  if(!rw) rw={label:key,produto:''};
  var cel=_avCel(_avGrid,key,v,true), vals=_avSubList(cel,cfg.sub);
  var der=(_avGrid.notas[key]&&_avGrid.notas[key][v])||'';
  /* diâmetro da colônia numa placa: os campos são os dois EIXOS da cruz */
  var _pl=(typeof _avBioPlaca==='function')?_avBioPlaca(v):null, _cruz=!!(_pl&&cfg.sub===2);
  var h='<div class="av-sub-box"><div class="av-sub-title">'+esc(v)+'</div>'+
    '<div class="av-sub-sub">'+esc(rw.nome||rw.label||key)+(rw.produto?' · '+esc(rw.produto):'')+' — '+(_cruz?'diâmetro em cruz, placa de '+_pl.placaMm+' mm':(cfg.sub+' amostras'))+(cfg.tipo==='escala'?(' · escala '+(cfg.escalaMin||0)+'–'+cfg.escalaMax):'')+'</div>'+
    '<div class="av-sub-grid">';
  vals.slice(0,cfg.sub).forEach(function(x,i){
    h+='<div class="av-sub-f"><label>'+(_cruz?(i===0?'Eixo 1':'Eixo 2 ⟂'):(i+1))+'</label><input class="av-sub-inp" data-i="'+i+'" value="'+esc(x==null?'':x)+'" inputmode="'+((cfg.tipo==='pct'||cfg.tipo==='numero')?'decimal':'numeric')+'" oninput="avSubWrite(this)" onblur="avSubConfere(this)" onkeydown="if(event.key===\'Enter\'){event.preventDefault();avSubNext(this);}"></div>';
  });
  h+='</div>';
  h+='<div class="av-sub-res"><span>'+(cfg.tipo==='escala'?(cfg.escalaModo==='nota'?'Nota média':'Índice de McKinney'):(_cruz?'Diâmetro médio':'Média da parcela'))+'</span><b>'+(der===''?'—':esc(der)+(cfg.tipo==='escala'?_avDerSuf(cfg):''))+'</b></div>';
  if(_pl) h+='<div class="av-sub-cresc" style="font-size:11px;color:var(--gp-text-3,#8a948e);margin:-2px 0 6px">'+_avSubCrescTexto(der,_pl)+'</div>';
  var al=_avSubOutlier(vals)||_avSubPlacaAviso(vals,_pl); h+='<div class="av-sub-warn"'+(al?'':' style="display:none"')+'>'+esc(al)+'</div>';
  /* a placa é a régua: com o Ø no protocolo, a foto mede a cruz sozinha */
  if(_cruz&&_pl.placaMm>0&&typeof avSubMedirFoto==='function') h+='<div class="av-sub-btns" style="margin-bottom:6px"><button type="button" class="av-sub-ok" onclick="avSubMedirFoto()" style="flex:1">Medir por foto</button></div>';
  h+='<div class="av-sub-btns">'+(_pl&&_pl.placaMm>0?'<button type="button" class="av-sub-clr" onclick="avSubTomouPlaca()" title="A colônia cobriu a placa inteira">Tomou a placa ('+_pl.placaMm+' mm)</button>':'')+
     '<button type="button" class="av-sub-clr" onclick="avSubLimpar()">Limpar</button><button type="button" class="av-sub-ok" onclick="avCloseSub()">Pronto</button></div></div>';
  m.innerHTML=h;
}
/* Placa: o que a média da cruz significa — crescimento sem o disco. */
function _avSubCrescTexto(der, pl){
  var d=parseFloat(String(der==null?'':der).replace(',','.'));
  if(!isFinite(d)) return 'Crescimento = diâmetro médio − disco de '+pl.discoMm+' mm.';
  var c=Math.max(0,d-(pl.discoMm||0));
  return 'Crescimento: '+String(Math.round(c*10)/10).replace('.',',')+' mm (sem o disco de '+String(pl.discoMm).replace('.',',')+' mm)';
}
/* Aponta, não corta: diâmetro acima da placa costuma ser erro de leitura — ou o
   protocolo tem a placa errada. Quem decide é quem está com a placa na mão. */
function _avSubPlacaAviso(vals, pl){
  if(!pl||!(pl.placaMm>0)) return '';
  var fora=(vals||[]).map(function(x){ return parseFloat(String(x==null?'':x).replace(',','.')); })
    .filter(function(x){ return isFinite(x) && x>pl.placaMm+0.5; });
  var peq=(vals||[]).map(function(x){ return parseFloat(String(x==null?'':x).replace(',','.')); })
    .filter(function(x){ return isFinite(x) && x>0 && pl.discoMm>0 && x<pl.discoMm; });
  if(fora.length) return 'Diâmetro maior que a placa de '+pl.placaMm+' mm — confira a leitura (ou o Ø da placa no protocolo).';
  if(peq.length) return 'Menor que o disco de '+pl.discoMm+' mm — o diâmetro inclui o disco; confira.';
  return '';
}
function _avSubResumo(){
  var m=document.getElementById('avSubModal'); if(!m||!_avSubCtx) return;
  var cfg=_avCfg(_avGrid,_avSubCtx.v);
  var der=(_avGrid.notas[_avSubCtx.key]&&_avGrid.notas[_avSubCtx.key][_avSubCtx.v])||'';
  var b=m.querySelector('.av-sub-res b'); if(b) b.textContent=(der===''?'—':der+(cfg.tipo==='escala'?_avDerSuf(cfg):''));
  var pl=(typeof _avBioPlaca==='function')?_avBioPlaca(_avSubCtx.v):null;
  var cr=m.querySelector('.av-sub-cresc'); if(cr&&pl) cr.textContent=_avSubCrescTexto(der,pl);
  var w=m.querySelector('.av-sub-warn');
  if(w){ var vals=_avSubList(_avCel(_avGrid,_avSubCtx.key,_avSubCtx.v,true),cfg.sub);
    var txt=_avSubOutlier(vals)||_avSubPlacaAviso(vals,pl); w.textContent=txt; w.style.display=txt?'':'none'; }
}
function avSubWrite(inp){
  if(!_avSubCtx) return;
  /* a cada tecla: quieto ("1," é número pela metade); o aviso vem ao sair do campo */
  _avWriteBruto(_avSubCtx.key,_avSubCtx.v,'s'+(inp.getAttribute('data-i')||0),inp.value,true);
  _avSubResumo(); _avPersistNow();
}
function avSubConfere(inp){
  if(!_avSubCtx||String(inp.value||'').trim()==='') return;
  var out=_avWriteBruto(_avSubCtx.key,_avSubCtx.v,'s'+(inp.getAttribute('data-i')||0),inp.value);
  if(out===''){ inp.value=''; _avSubResumo(); _avPersistNow(); }
}
function avSubNext(inp){
  var m=document.getElementById('avSubModal'); if(!m) return;
  var all=Array.prototype.slice.call(m.querySelectorAll('.av-sub-inp'));
  var i=all.indexOf(inp);
  if(i>=0 && i<all.length-1){ all[i+1].focus(); if(all[i+1].select)all[i+1].select(); }
  else avCloseSub();
}
function avSubLimpar(){
  if(!_avSubCtx) return;
  var cel=_avCel(_avGrid,_avSubCtx.key,_avSubCtx.v,true);
  cel.sub=[];
  _avRecalc(_avSubCtx.key,_avSubCtx.v);
  _avPersistNow(); _avSubRender();
}
function avCloseSub(){
  var m=document.getElementById('avSubModal');
  if(_avSubCtx && m && m.style.display!=='none' && !_avSubConfirma(_avSubCtx.key,_avSubCtx.v)){
    var cfg=_avCfg(_avGrid,_avSubCtx.v), o=_avSubOutlierInfo(_avSubList(_avCel(_avGrid,_avSubCtx.key,_avSubCtx.v,true),cfg.sub));
    var inp=o&&m.querySelector('.av-sub-inp[data-i="'+o.i+'"]'); if(inp){ inp.focus(); if(inp.select)inp.select(); }
    return;
  }
  if(m) m.style.display='none';
  _avSubCtx=null; _avRefreshDer(); _avPersistNow();
}

/* Passos do modo automático: uma parada por parcela × variável × sub-amostra.
   Sem sub-amostra o passo é a célula inteira (comportamento antigo). */
function _avAutoSteps(){
  var rows=_avAutoRows(), vars=_avGrid.variaveis||[], steps=[];
  rows.forEach(function(rw,ri){
    /* parcela perdida (trator, gado, alagamento): sai do caminho do modo automático */
    if(AvaliacaoCore.perdida && typeof _avRefPerda==='function' && AvaliacaoCore.perdida(_avStudy(),rw,_avRefPerda()))return;
    vars.forEach(function(v,vi){
      if(AvaliacaoCore.naoAplicavel(_avGrid,rw,v))return;
      if(typeof _avEhFormula==='function'&&_avEhFormula(_avGrid,v))return; /* calculada: nada a digitar */
      var cfg=_avCfg(_avGrid,v);
      if(cfg.tipo==='razao') steps.push({row:rw,ri:ri,v:v,vi:vi,cfg:cfg,si:-1,campo:'n'});
      else if(_avUsaBruto(cfg)){ for(var i=0;i<cfg.sub;i++) steps.push({row:rw,ri:ri,v:v,vi:vi,cfg:cfg,si:i,campo:'s'+i}); }
      else steps.push({row:rw,ri:ri,v:v,vi:vi,cfg:cfg,si:-1,campo:null});
    });
  });
  return steps;
}
function _avStepVal(s){
  if(s.campo){
    var cel=(_avGrid.bruto[s.row.key]||{})[s.v]||{};
    if(s.campo==='n') return (cel.n==null)?'':cel.n;
    if(s.campo==='N') return (cel.N==null||cel.N==='')?'':cel.N;
    var i=parseInt(String(s.campo).slice(1))||0;
    var x=(cel.sub||[])[i];
    return (x==null)?'':x;
  }
  var n=_avGrid.notas[s.row.key];
  return (n&&n[s.v]!=null)?n[s.v]:'';
}
/* Passo de amostra conta como feito quando a parcela já tem a média lançada
   direto na grade, sem amostras: o modo automático mostrava "0 de 12" e o campo
   vazio para valor já digitado (rodada 22/12, R10). */
function _avStepFeito(s){
  var x=_avStepVal(s); if(x!=null&&String(x).trim()!=='') return true;
  if(s.campo && s.campo!=='n' && s.campo!=='N'){
    var cel=(_avGrid.bruto[s.row.key]||{})[s.v]||{};
    var temSub=(cel.sub||[]).some(function(y){ return y!=null&&String(y).trim()!==''; });
    var n=_avGrid.notas[s.row.key];
    if(!temSub && n && n[s.v]!=null && String(n[s.v]).trim()!=='') return true;
  }
  return false;
}
function _avAutoState(){
  var steps=_avAutoSteps(), total=steps.length;
  if(total<=0) return null;
  if(_avAuto.pos<0)_avAuto.pos=0;
  if(_avAuto.pos>=total)_avAuto.pos=total-1;
  var s=steps[_avAuto.pos];
  return {steps:steps,total:total,rows:_avAutoRows(),vars:(_avGrid.variaveis||[]),
    ri:s.ri,vi:s.vi,row:s.row,v:s.v,cfg:s.cfg,si:s.si,campo:s.campo,tipo:s.cfg.tipo};
}

/* AUTOSAVE da avaliação: comita o rascunho (_avGrid) na avaliação real + grava JÁ no localStorage
   (e nuvem, debounce) a cada célula — não perde se fechar/cair/acabar a bateria antes do SALVAR. */
var _avCloudTimer=null;
var _avGravaTimer=null;
var _avGravaGeracao=0;
function _avGravaLocal(){
  _avGravaTimer=null;
  var ok=false, savedAt=Date.now(), geracao=_avGravaGeracao;
  try{ if(typeof _tcCarimba==='function') _tcCarimba(); }catch(e){}
  try{ localStorage.setItem("iracema-v7", JSON.stringify(data)); ok=true; }catch(e){}
  window._agractaLocalSaveOk=ok;
  if(ok){
    window._agractaLocalSavedAt=savedAt;
    try{localStorage.setItem(AGR_LOCAL_STATE_TS_KEY,String(savedAt));}catch(e){}
  }
  try{ if(typeof _avBase!=='undefined' && _avBase && typeof _avPendMarcar==='function') _avPendMarcar(false); }catch(e){} /* a aba segue viva editando */
  /* Mesmo contrato de save(): o cofre recebe a edição ainda com a grade
     aberta, inclusive se a quota do armazenamento rápido acabou. Sem isso,
     fechar o processo antes de pagehide podia perder o último lançamento. */
  function informar(cofreOk){
    if(geracao!==_avGravaGeracao || document.visibilityState==='hidden')return;
    if(typeof cloudBadge!=='function')return;
    try{
    if(!ok&&!cofreOk)cloudBadge('error','=⚠ avaliação não salva neste aparelho · mantenha o app aberto e tente salvar novamente');
    else if(!cofreOk)cloudBadge('offline','=⌁ avaliação salva no armazenamento rápido · cópia no cofre não atualizada');
    else if(window._unsavedChanges)cloudBadge('offline','=⌁ avaliação salva neste aparelho · envio à nuvem pendente');
    else cloudBadge('saved');
    }catch(e){} /* A tela fechando não pode interromper a gravação. */
  }
  if(window.AgractaFirebase && typeof window.AgractaFirebase.flushLocal==='function'){
    return Promise.resolve().then(function(){return window.AgractaFirebase.flushLocal();}).then(function(saved){
      informar(saved===true);return ok||saved===true;
    },function(){informar(false);return ok;});
  }
  informar(false);
  return Promise.resolve(ok);
}
/* Espera de no máximo 4 s. O cronômetro recomeçava a cada tecla: quem lança
   com os atalhos (0, 1, 5, 10…) toca mais rápido que 0,7 s e o aparelho ficava
   minutos sem gravar — bateria acabando aí perdia tudo desde a última pausa
   (uso em campo, 12/2026: 65 valores digitados em sequência, nada no disco). */
var _avGravaDesde=0;
function _avGravaLocalLogo(){
  _avGravaGeracao++;
  try{if(typeof cloudBadge==='function')cloudBadge('offline','=↻ salvando avaliação neste aparelho…');}catch(e){}
  var agora=Date.now();
  if(!_avGravaTimer) _avGravaDesde=agora;
  if(_avGravaTimer) clearTimeout(_avGravaTimer);
  if(agora-_avGravaDesde>=4000){ _avGravaTimer=null; _avGravaDesde=0; return _avGravaLocal(); }
  _avGravaTimer=setTimeout(function(){ _avGravaDesde=0; _avGravaLocal(); },700);
}
/* Grava o que estiver pendente agora — app indo para segundo plano, avaliação
   fechando. Sem pendência, não faz nada (não serializa à toa). */
/* Campo da avaliação em foco na hora de sair da página: passa pela mesma
   conferência do sair do campo (avValidateCell), que grava. */
function _avGravaCampoAberto(){
  var el=(typeof document!=='undefined')?document.activeElement:null;
  if(!el||!el.classList) return false;
  if(!(el.classList.contains('av-cell')||el.id==='avAutoInput')) return false;
  avValidateCell(el); return true;
}
/* O que o campo tinha ao receber o foco: um valor recusado volta a ele. */
function _avMarcaAntes(inp){ try{ if(inp) inp.setAttribute('data-antes', inp.value); }catch(e){} }
function _avGravaLocalJa(){
  if(!_avGravaTimer) return;
  clearTimeout(_avGravaTimer);
  return _avGravaLocal();
}

/* Conteúdo gravável da avaliação, com as chaves em ordem: o que o carimbo protege.
   O CARIMBO É DO OBJETO, NÃO DO ID. A comparação guardava só a assinatura por
   id; a versão de outro aparelho chega num objeto novo, e a nota editada de
   volta ao valor que este aparelho tinha carimbado antes (A → B → A) era lida
   como "nada mudou": sem carimbo, a versão de B vencia na mescla e a edição se
   perdia. Agora a assinatura vale só para o mesmo objeto, e a base é tirada
   quando a avaliação abre (_avSigBase): sair do campo sem mudar nada não
   carimba, nem na primeira vez (achados do Antigravity, 23/12). */
var _avSigCarimbo={};
function _avSigTs(k,o){
  if(!o) return 0;
  var i=String(k||'').indexOf('|');
  if(i>=0){ var q=String(k).slice(i+1); return (o.avaliadores&&o.avaliadores[q]&&o.avaliadores[q]._ts)||0; }
  return o._ts||0;
}
function _avSigIgual(k,o,sig){ var c=_avSigCarimbo[k]; return !!(c && c.o===o && c.s===sig && c.t===_avSigTs(k,o)); }
function _avSigGuarda(k,o,sig){ _avSigCarimbo[k]={o:o,s:sig,t:_avSigTs(k,o)}; }
function _avSigBase(av){
  if(!av||!av.id) return;
  try{
    var c=_avSigCarimbo[av.id];
    if(!(c && c.o===av)){
      /* o que _avPersistNow escreve quando nada mudou: campo de texto ausente vira
         '' e mapa ausente vira {} — senão a 1ª saída de campo carimbaria só por isso */
      var x=JSON.parse(JSON.stringify(av));
      ['tipo','bbch','obs'].forEach(function(k){ if(x[k]==null) x[k]=''; });
      ['tipos','notasMeta','varcfg','bruto','notas'].forEach(function(k){ if(x[k]==null) x[k]={}; });
      if(!Array.isArray(x.variaveis)) x.variaveis=[];
      _avSigGuarda(av.id, av, _avSigPersist(x));
    }
    var L=av.avaliadores||{};
    Object.keys(L).forEach(function(q){ var k=av.id+'|'+q, cq=_avSigCarimbo[k];
      if(!(cq && cq.o===av)) _avSigGuarda(k, av, _avSigPersist({n:(L[q]||{}).notas,b:(L[q]||{}).bruto})); });
  }catch(e){}
}
/* ABRIR E PASSAR PELOS CAMPOS NÃO É EDIÇÃO (26/12). A grade nasce com valores
   que a avaliação ainda não tem (N herdado, N padrão do bioensaio, resultado das
   sub-amostras), e a primeira saída de campo, mesmo com a nota igual, carimbava
   e regravava a avaliação na nuvem. A base passa a ser o que a tela gravaria sem
   ninguém tocar em nada; esses valores sobem com a primeira mudança de verdade.
   Só na primeira abertura do objeto: reabrir no meio da edição mantém a base. */
function _avSigBaseTela(av){
  try{
    var x=JSON.parse(JSON.stringify(av)), g=JSON.parse(JSON.stringify(_avGrid));
    var val=function(id,k){ var el=document.getElementById(id); if(el) x[k]=(k==='obs')?String(el.value||'').trim():el.value; else if(x[k]==null) x[k]=''; };
    var d=document.getElementById('vData'); if(d&&d.value) x.data=d.value;
    val('vTipo','tipo'); val('vBBCH','bbch'); val('vObs','obs');
    x.variaveis=(g.variaveis||[]).slice(); x.tipos=g.tipos; x.notasMeta=g.meta||{}; x.varcfg=g.varcfg||{};
    var q=(typeof avQuemAtivo==='function')?avQuemAtivo():null;
    if(typeof avDupla==='function' && avDupla(av) && q){
      var L=avAvaliadores(x)[q]; L.notas=g.notas; L.bruto=g.bruto||{}; avConsolidar(x);
      _avSigGuarda(av.id+'|'+q, av, _avSigPersist({n:L.notas,b:L.bruto}));
    } else { x.notas=g.notas; x.bruto=g.bruto||{}; }
    _avSigGuarda(av.id, av, _avSigPersist(x));
  }catch(e){}
}
function _avSigPersist(av){
  function ord(x){ if(Array.isArray(x)) return x.map(ord); if(x&&typeof x==='object'){ var o={}; Object.keys(x).sort().forEach(function(k){ if(k!=='_ts') o[k]=ord(x[k]); }); return o; } return x; }
  try{ var c={}; Object.keys(av||{}).forEach(function(k){ if(k!=='_ts') c[k]=av[k]; }); return JSON.stringify(ord(c)); }catch(e){ return String(Math.random()); }
}
function _avPersistNow(){
  try{
    var q=data[curV]; if(!q) return;
    var study=(q.estudos||[]).find(function(s){return s.id===curSid;}); if(!study) return;
    if(typeof estudoFinalizado==='function' && estudoFinalizado(study)) return; /* estudo travado: nada grava */
    /* Avaliação assinada aberta só para leitura: nada grava. A janela de horário
       que fecha chama isto, e a releitura da grade normalizava e regravava as
       notas assinadas ("5.50" virava "5.5"). */
    var _fsL=document.getElementById('avFs'); if(_fsL && _fsL.disabled===true) return;
    var av;
    if(editingAvId==='__new__'){
      av=draftAv; if(!av) return;
      if(study.avaliacoes.indexOf(av)<0){ study.avaliacoes.push(av); editingAvId=av.id; if(av.duplaLeitura&&typeof _avDuplaTrilha==='function') _avDuplaTrilha(study,av); } /* a partir daqui é uma avaliação real (não some) */
    } else {
      var candidatas=study.avaliacoes.filter(function(a){return a.id===editingAvId;});
      if(candidatas.length!==1) return;
      av=candidatas[0];
    }
    /* CARIMBO SÓ QUANDO MUDA. Isto roda no blur de cada campo e quando a tela
       se refaz; carimbava _ts e o carimbo do avaliador mesmo sem mudança. Com a
       leitura dupla, a sincronização regravava a avaliação 7 vezes e parava
       ("Não converge: data._ts", rodada de 22/12 na 5.9.0). A comparação é
       com o que este aparelho carimbou por último: a grade e a avaliação
       dividem o mesmo objeto de notas, então "antes" já viria editado. */
    var vd=document.getElementById('vData'); if(vd&&vd.value) av.data=vd.value;
    var vt=document.getElementById('vTipo'); if(vt) av.tipo=vt.value;
    var vb=document.getElementById('vBBCH'); if(vb) av.bbch=vb.value;
    var vo=document.getElementById('vObs'); if(vo) av.obs=vo.value.trim();
    if(typeof _avSyncInputs==='function') _avSyncInputs();
    av.variaveis=(_avGrid.variaveis||[]).slice(); av.tipos=_avGrid.tipos; av.notasMeta=_avGrid.meta||{};
    var _q2=(typeof avQuemAtivo==='function')?avQuemAtivo():null;
    if(typeof avDupla==='function' && avDupla(av) && _q2){ avAvaliadores(av)[_q2].notas=_avGrid.notas; avAvaliadores(av)[_q2].bruto=_avGrid.bruto||{}; var _kL=av.id+'|'+_q2, _sL=_avSigPersist({n:av.avaliadores[_q2].notas,b:av.avaliadores[_q2].bruto}); if(!_avSigIgual(_kL,av,_sL) || !av.avaliadores[_q2]._ts){ avAvaliadores(av)[_q2]._ts=_agoraTS(avAvaliadores(av)[_q2]._ts); _avSigGuarda(_kL,av,_sL); } /* carimbo do avaliador: no merge o mapa dele mais novo vence inteiro (apagar/corrigir propaga) */ avConsolidar(av); }
    else av.notas=_avGrid.notas;
    /* Em leitura dupla o bruto é de cada avaliador (acima); o de cima não recebe
       o bruto de quem leu por último, senão a média consolidada é refeita com ele. */
    av.varcfg=_avGrid.varcfg||{}; if(!(typeof avDupla==='function' && avDupla(av) && _q2)) av.bruto=_avGrid.bruto||{};
    if(typeof avTriagemImediata==='function')avTriagemImediata();
    /* a triagem forense completa (motor) refaz quando a pessoa parar de digitar */
    if(typeof avForenseCompletaAgendar==='function')avForenseCompletaAgendar();
    var _sAv=_avSigPersist(av);
    if(_avSigIgual(av.id,av,_sAv) && av._ts) return; /* nada mudou desde o último carimbo neste objeto: sem carimbo, sem gravação */
    av._ts=_agoraTS(av._ts); /* carimbo: no merge, a edição mais nova vence */
    _avSigGuarda(av.id,av,_sAv);
    /* A GRAVAÇÃO NO APARELHO ESPERA A PESSOA PARAR DE DIGITAR. Antes era aqui,
       síncrona, a CADA TECLA do lançamento rápido (oninput) e a cada célula:
       JSON.stringify do `data` INTEIRO — todos os estudos, e as notas de campo
       com a foto em base64 dentro. Com alguns MB isso leva centenas de ms num
       Android, e a grade travava a cada número digitado. A avaliação em memória
       continua atualizada na hora (as linhas acima); só o disco espera ~0,7 s
       de silêncio, e é gravado JÁ se o app for para segundo plano ou fechar. */
    _avGravaLocalLogo();
    if(typeof setUnsavedChanges==='function') setUnsavedChanges(true);
    /* nuvem NÃO grava a cada célula (poupa bateria): sobe ao FECHAR a avaliação, no SALVAR, ou no botão "salvar na nuvem". O selo fica "pendente" até lá. */
  }catch(e){}
}
function _avSetCell(key,v,val){
  if(val !== '' && val != null) {
    var tp=(_avGrid.tipos&&_avGrid.tipos[v]==='contagem')?'contagem':'pct'; var _tr=(typeof _avTipo==='function')?_avTipo(_avGrid,v):tp;
    /* chamado a cada tecla (modo automático) e pelos atalhos: lê estrito e em
       silêncio — o que não é número válido não grava; o aviso vem no blur
       (avValidateCell), com o campo inteiro digitado */
    var _int=(tp!=='pct') && !(typeof _avEhMedidaLivre==='function' && _avEhMedidaLivre(v));
    var lido=_avLerDigitado(val,_int,[((_avGrid.notas||{})[key]||{})[v]]);
    if(lido.erro || lido.vazio || (tp==='pct' && lido.n>100 && _tr!=='numero' && (typeof _avTetoPct!=='function' || _avTetoPct(v)))) val='';
    else val=String(lido.n);
  }

  if(!_avGrid.notas[key]) _avGrid.notas[key]={};
  var old=(_avGrid.notas[key][v]==null?'':String(_avGrid.notas[key][v]));
  if(old!==String(val)){
    _avGrid.notas[key][v]=val;
    _avTouchCell(key,v);
  }
  var w=document.getElementById('avGridWrap');
  if(w) Array.prototype.forEach.call(w.querySelectorAll('.av-cell'), function(inp){
    if(inp.getAttribute('data-t')===key && inp.getAttribute('data-v')===v) inp.value=val;
  });
  _avPersistNow(); /* autosave a cada célula */
}

function renderAvAutoBox(){
  var st=_avStudy(), rows=_avAutoRows(), vars=_avGrid.variaveis||[];
  if(!vars.length) return '<div class="av-auto-box"><div class="av-hint">Adicione pelo menos uma coluna de avaliação para usar o modo automático.</div></div>';
  if(!rows.length) return '<div class="av-auto-box"><div class="av-hint">Cadastre tratamentos e repetições para usar o modo automático.</div></div>';
  var a=_avAutoState(); if(!a)return '<p>Não há campos aplicáveis para preencher nesta avaliação.</p>';
  /* o croqui logo abaixo marca a parcela do passo atual (antes ficava a última
     tocada, até de outra avaliação; rodada de 21/12) */
  _avCroquiKey=a.row.key;
  var val=_avStepVal(a);
  var prod=a.row.produto?(' · '+a.row.produto):'';
  var _unA=_ueNome(_avStudy(),(typeof curV!=='undefined'?curV:'')), locLabel=(a.row.parcela?(_unA.charAt(0).toUpperCase()+_unA.slice(1)+' '+a.row.parcela):(a.row.campo||a.row.label||a.row.tratId+_repDisplay(a.row.rep)));
  /* Nome da parcela em destaque ("T1a") e o rótulo do campo ao lado, como no
     resto do app (escolha 3 do Victor; rodada de confirmação 6.4.8, N6). */
  var _nmBase=a.row.tratId+(typeof _repDisplay==='function'?_repDisplay(a.row.rep):String(a.row.rep||''));
  var _campoRot=String(a.row.campo||a.row.parcela||'');
  var rowInfo=(_campoRot&&_campoRot.toLowerCase()!==_nmBase.toLowerCase())?('Parcela '+_campoRot):'';
  var enterK='onkeydown="if(event.key===\'Enter\'){event.preventDefault();avAutoStep(1);}"';
  /* O campo leva a célula DELE. Sem isto, o blur que chega depois de "Salvar e
     próximo" (o campo some da tela com o foco dentro) conferia e gravava o valor
     na parcela SEGUINTE: o Stand 12 virava "Incidência: n (12) maior que N". */
  var celAttr=' data-auto-v="'+esc(a.v)+'" data-auto-t="'+esc(a.row.key)+'"'+(a.campo?' data-auto-b="'+esc(a.campo)+'"':'');
  var conta=(a.tipo==='contagem'||a.tipo==='escala'||a.tipo==='razao');
  var input=conta
    ? '<div class="av-auto-count"><button type="button" onclick="avAutoBump(-1)">−</button><input id="avAutoInput" class="av-auto-input"'+celAttr+' value="'+esc(val)+'" inputmode="numeric" oninput="avAutoWrite(this.value)" '+enterK+' onfocus="_avMarcaAntes(this)" onblur="avValidateCell(this)"><button type="button" onclick="avAutoBump(1)">+</button></div>'
    : '<input id="avAutoInput" class="av-auto-input"'+celAttr+' value="'+esc(val)+'" inputmode="decimal" oninput="avAutoWrite(this.value)" '+enterK+' onfocus="_avMarcaAntes(this)" onblur="avValidateCell(this)" placeholder="'+esc(_avPlaceholder(a.cfg,a.v))+'">';
  /* razão: o passo é o "n"; o N fica ao lado, já preenchido com o padrão do estudo */
  if(a.tipo==='razao'){
    var celR=(_avGrid.bruto[a.row.key]||{})[a.v]||{};
    var Nv=(celR.N==null||celR.N==='')?(a.cfg.N||''):celR.N;
    input+='<div class="av-auto-sub" style="margin-top:6px;text-align:right">de <input class="av-cell av-cell-sm" data-t="'+esc(a.row.key)+'" data-v="'+esc(a.v)+'" data-b="N" value="'+esc(Nv)+'" inputmode="numeric" onfocus="_avMarcaAntes(this)" onblur="avValidateCell(this)" style="width:52px"> avaliados</div>';
  }
  /* progresso: passos (parcela × variável × sub-amostra) já preenchidos */
  var filled=0; a.steps.forEach(function(s){ if(_avStepFeito(s)) filled++; });
  var pctDone=a.total?Math.round(filled/a.total*100):0;
  /* atalhos de valor comum: tocar SALVA e já avança (um toque por amostra) */
  var presets;
  if(a.tipo==='escala'){ presets=[]; for(var pi=(a.cfg.escalaMin||0);pi<=a.cfg.escalaMax&&presets.length<10;pi++) presets.push(String(pi)); }
  else if(a.tipo==='razao'||a.tipo==='contagem') presets=['0','1','2','5','10'];
  /* medida livre (kg/ha, cm, g): atalho de % só atrapalha */
  else if(a.tipo==='numero') presets=[];
  else presets=['0','1','5','10','20','40','60','80','100'];
  var presetHtml=presets.map(function(pv){ return '<button type="button" class="av-auto-preset'+(String(val)===pv?' on':'')+'" onclick="avAutoPreset(\''+pv+'\')">'+pv+'</button>'; }).join('');
  /* rótulo do passo: mostra a sub-amostra e o derivado parcial da parcela */
  var passo=esc(a.v), der='';
  if(a.si>=0 && a.cfg.sub>1) passo+=' <small style="font-size:13px;opacity:.75">· amostra '+(a.si+1)+'/'+a.cfg.sub+'</small>';
  if(_avUsaBruto(a.cfg)){
    var d=(_avGrid.notas[a.row.key]&&_avGrid.notas[a.row.key][a.v])||'';
    var rot=(a.tipo==='escala')?(a.cfg.escalaModo==='nota'?'Nota média':'Índice'):((a.tipo==='razao')?'Resultado':'Média da parcela');
    var suf=(a.tipo==='razao'||(a.tipo==='escala'&&a.cfg.escalaModo!=='nota'))?'%':'';
    if(d!=='') der='<div class="av-auto-sub">'+rot+': <b style="color:var(--marca-tinta,#9fe0b6)">'+esc(d)+suf+'</b>'+(String(val).trim()===''&&_avStepFeito(a)?' · lançada na grade, sem amostras':'')+'</div>';
  }
  /* Variáveis da parcela: o que já tem nota, a da vez e o que falta. Coluna
     calculada não é passo: não entra. */
  var vv=vars.filter(function(x){ return !(typeof _avEhFormula==='function'&&_avEhFormula(_avGrid,x)); });
  var faixaV=vv.length>1?'<div class="av-auto-vars" style="--n:'+Math.min(vv.length,3)+'">'+vv.map(function(x){
    var nv=(_avGrid.notas[a.row.key]||{})[x], cf=_avCfg(_avGrid,x);
    return '<div'+(x===a.v?' class="on"':'')+'>'+esc(x)+'<b>'+(x===a.v?'agora':(nv==null||nv===''?'–':esc(nv)+(cf.tipo==='pct'&&(typeof _avTetoPct!=='function'||_avTetoPct(x))?' %':'')))+'</b></div>'; }).join('')+'</div>':'';
  var unTx=_unA.charAt(0).toUpperCase()+_unA.slice(1), kjs=_jsArg(a.row.key);
  return '<div class="av-auto-box">'+
    '<div class="av-auto-top"><div><span class="av-auto-parc">'+esc(_nmBase||a.row.campo||locLabel)+'</span><div class="av-auto-sub">'+esc((rowInfo+prod).replace(/^ · /,''))+'</div><small>'+esc((a.row.campo&&a.row.parcela&&String(a.row.parcela)!==String(a.ri+1))?locLabel+', ':'')+(a.ri+1)+' de '+rows.length+' '+esc(_ueNome(_avStudy(),(typeof curV!=='undefined'?curV:''),true))+'</small></div>'+_avMini(rows,vars,a.row.key)+'</div>'+
    faixaV+
    '<div class="av-auto-card'+(conta?' conta':'')+'"><div><div class="av-auto-main">'+passo+'</div>'+_avLegendaHtml(_avGrid,a.v)+der+'</div>'+input+'</div>'+
    /* leitura abaixo da anterior: dito aqui, embaixo do campo, por _avMarcarQuedas */
    '<div id="avAutoQueda" class="av-queda-msg" role="status" aria-live="polite"></div>'+
    (presetHtml?'<div class="av-auto-note">Tocar num valor grava e avança</div><div class="av-auto-presets">'+presetHtml+'</div>':'')+
    '<div class="av-auto-acoes"><button type="button" class="fp-bt" data-av-photo-auto="1">'+ic('foto',20)+'<span>Foto</span></button>'+
    '<button type="button" class="fp-bt" onclick="avParcelaPerdida(\''+kjs+'\')">'+ic('proibido',20)+'<span>'+esc(unTx)+(_unA==='pote'?' perdido':' perdida')+'</span></button></div>'+
    '<div class="av-auto-prog"><div class="av-auto-prog-fill" style="width:'+pctDone+'%"></div></div>'+
    '<div class="av-auto-progtxt">'+filled+' de '+a.total+' preenchidas'+(filled>=a.total?' ✓':'')+'</div>'+
    '<div class="av-auto-nav"><button type="button" onclick="avAutoStep(-1)" aria-label="Anterior" title="Anterior">'+ic('volta',24)+'</button><button type="button" onclick="avAutoStep(1)">'+(_avAuto.pos>=a.total-1?'Concluir':'Salvar e próximo')+'</button></div>'+
  '</div>';
}
/* Croqui em miniatura: onde está a parcela da vez e quanto falta. Só desenho. */
function _avMini(rows,vars,key){
  if(!rows.length||rows.length>80) return '';
  var reps={}, ordem=[]; rows.forEach(function(r){ var k=String(r.rep); if(!reps[k]){ reps[k]=[]; ordem.push(k); } reps[k].push(r); });
  var cols=Math.max.apply(null,ordem.map(function(k){ return reps[k].length; })); if(cols>12) return '';
  return '<div class="av-mini" aria-hidden="true">'+ordem.map(function(k){ return '<div>'+reps[k].map(function(r){ var s=''; try{ s=_avCroquiStatus(r,vars); }catch(e){} return '<i class="'+(r.key===key?'on':s)+'"></i>'; }).join('')+'</div>'; }).join('')+'</div>';
}
var _avDobras={croqui:false,grade:true};
function _avDobra(k,titulo,icone,html){
  if(!html) return '';
  if(!_avAuto.on) return html;
  return '<details class="av-dobra"'+(_avDobras[k]?' open':'')+' ontoggle="_avDobras.'+k+'=this.open"><summary>'+ic(icone,22)+'<span class="fp-tx"><b>'+esc(titulo)+'</b></span>'+ic('seta',20)+'</summary><div class="av-dobra-c">'+html+'</div></details>';
}
/* Cabeçalho das folhas de avaliação e de aplicação: título, estudo e quadra. */
function _folhaCab(titulo,study,qid,fechar){
  var loc=[study&&study.codigo,(typeof quadraNome==='function')?quadraNome(qid):''].filter(Boolean).join(', ');
  return '<div class="se-head"><div><h3>'+esc(titulo)+'</h3>'+(loc?'<p class="se-sub">'+esc(loc)+'</p>':'')+'</div><button class="se-x" onclick="closeEventEdit()" aria-label="'+esc(fechar)+'" title="Fechar">×</button></div>';
}
/* " 2": o mesmo número da lista da ficha e da agenda (segue a data). */
function _avNumero(study,av){
  try{ var ev=studyEventsV2(study).filter(function(e){ return e.type==='eval'&&e.id===av.id; })[0]; return ev?' '+ev.idx:''; }catch(e){ return ''; }
}
/* A linha que resume os dados da leitura; repinta a cada mudança de campo. */
function _avDadosPinta(){
  var el=document.getElementById('avDadosTx'); if(!el) return;
  var v=function(id){ var x=document.getElementById(id); return x?String(x.value||'').trim():''; };
  var data=v('vData'), hora=v('vHora'), mom=v('vMomVal'), un=v('vMomUn'), bb=v('vBBCH'), tipo=v('vTipo'), l1=isoToBR(data)||data||'Sem data', l2=[];
  if(hora) l1+=', '+hora;
  try{ if(mom) l2.push(mom+' '+(un==='HAT'?'HAT':'DAA')); else { var r=avRotuloMomento(_avStudy(),{data:data,hora:hora,tipo:tipo}); if(r&&r!==isoToBR(data)&&!/^Prévia/.test(r)) l2.push(r); } }catch(e){}
  if(tipo) l2.push(tipo);
  if(bb){ var sel=document.getElementById('vBBCH'); l2.push('BBCH '+bb+(sel&&sel.getAttribute('data-sugerido')===bb?' (sugerido)':'')); }
  try{ l2.push(document.querySelector('.av-dados .av-dupla')?'leitura dupla':'uma leitura'); }catch(e){}
  el.innerHTML='<b>'+esc(l1)+'</b><small>'+esc(l2.join(', '))+'</small>';
}
function avAutoToggle(){
  _avSyncInputs();
  _avAuto.on=!_avAuto.on; _avAuto.pos=0;
  renderAvGrid();
  setTimeout(function(){ var i=document.getElementById('avAutoInput'); if(i)i.focus(); },60);
}
/* O contador "30 de 87 preenchidas" só mudava ao trocar de passo: digitar na
   célula não o atualizava (rodada de 21/12). Refaz só o texto e a barra. */
function _avAutoProgRefresh(){
  try{
    var a=_avAutoState(); if(!a) return;
    var filled=0; a.steps.forEach(function(s){ if(_avStepFeito(s)) filled++; });
    var t=document.querySelector('.av-auto-progtxt'), f=document.querySelector('.av-auto-prog-fill');
    if(t) t.textContent=filled+' de '+a.total+' preenchidas'+(filled>=a.total?' ✓':'');
    if(f) f.style.width=(a.total?Math.round(filled/a.total*100):0)+'%';
  }catch(e){}
}
function avAutoWrite(val){
  var r=_avAutoWrite(val); _avAutoProgRefresh(); return r;
}
function _avAutoWrite(val){
  var a=_avAutoState(); if(!a)return;
  if(a.campo){
    var gravado=_avWriteBruto(a.row.key,a.v,a.campo,val,true);
    /* A persistência lê também ficha/tabela. Espelhar antes impede que um
       campo antigo apague o lançamento automático, inclusive nos atalhos. */
    _avEspelhar({value:gravado,getAttribute:function(k){return k==='data-t'?a.row.key:k==='data-v'?a.v:k==='data-b'?a.campo:null;}});
    _avRefreshDer();
    _avPersistNow();
    return gravado;
  }
  _avSetCell(a.row.key,a.v,val);
  var c=((_avGrid.notas||{})[a.row.key]||{})[a.v];
  return c==null?'':String(c);
}
function avAutoBump(delta){
  var a=_avAutoState(); if(!a)return;
  var cur=document.getElementById('avAutoInput'), n=parseFloat(cur&&cur.value); if(isNaN(n)) n=0;
  n+=delta; if(n<0)n=0;
  if(a.tipo==='escala'&&n>a.cfg.escalaMax) n=a.cfg.escalaMax;
  if(a.tipo==='escala'&&n<(a.cfg.escalaMin||0)) n=a.cfg.escalaMin||0;
  var val=(n%1===0)?String(n):n.toFixed(1);
  if(cur)cur.value=val;
  avAutoWrite(val);
}
/* Modo automático: ao deixar a última amostra de uma parcela, a mesma
   conferência do "Pronto". Cancelar leva de volta à amostra destoante. */
function _avAutoConfereSaida(a){
  if(!a||!a.campo||!/^s\d+$/.test(a.campo)||a.si!==a.cfg.sub-1) return true;
  if(_avSubConfirma(a.row.key,a.v)) return true;
  var o=_avSubOutlierInfo(_avSubList(_avCel(_avGrid,a.row.key,a.v,true),a.cfg.sub));
  if(o){ for(var i=0;i<a.steps.length;i++){ var st=a.steps[i]; if(st.row.key===a.row.key&&st.v===a.v&&st.si===o.i){ _avAuto.pos=i; break; } } }
  renderAvGrid();
  setTimeout(function(){ var el=document.getElementById('avAutoInput'); if(el){ el.focus(); el.select&&el.select(); } },60);
  return false;
}
function avAutoPreset(val){
  /* atalho de campo: toca no valor comum → SALVA e já avança pro próximo passo (1 toque) */
  var a=_avAutoState(); if(!a)return;
  avAutoWrite(val);
  if(!_avAutoConfereSaida(a)) return;
  if(_avAuto.pos<a.total-1) _avAuto.pos+=1; /* fica no último quando termina */
  renderAvGrid();
  setTimeout(function(){ var i=document.getElementById('avAutoInput'); if(i){ i.focus(); i.select&&i.select(); } },60);
}
function avAutoStep(delta){
  var cur=document.getElementById('avAutoInput'), _dig=cur?String(cur.value).trim():'', _grav=null;
  if(cur) _grav=avAutoWrite(cur.value);
  var a=_avAutoState(); if(!a)return;
  /* Valor recusado (n maior que N, nota fora da escala, texto) não é gravado.
     Seguir adiante deixava a parcela em branco sem ninguém perceber: o aviso
     aparecia e a tela já estava na próxima. Fica aqui até corrigir. */
  if(delta>0 && _dig!=='' && (_grav===''||_grav==null)){
    if(document.activeElement===cur) avValidateCell(cur);
    setTimeout(function(){ var i=document.getElementById('avAutoInput'); if(i){ i.focus(); i.select&&i.select(); } },60);
    return;
  }
  if(delta>0 && !_avAutoConfereSaida(a)) return;
  /* último passo: em vez de ficar parado, leva ao botão de salvar */
  if(delta>0 && _avAuto.pos>=a.total-1){ renderAvGrid(); var sv=document.querySelector('.se-actions .btn-save'); if(sv){ sv.scrollIntoView({block:'center',behavior:'smooth'}); sv.focus(); } return; }
  _avAuto.pos+=delta;
  if(_avAuto.pos<0)_avAuto.pos=0;
  if(_avAuto.pos>=a.total)_avAuto.pos=a.total-1;
  renderAvGrid();
  setTimeout(function(){ var i=document.getElementById('avAutoInput'); if(i){ i.focus(); i.select&&i.select(); } },60);
}
function avAddCol(){
  _avSyncInputs(); _avCss();
  var m=document.getElementById('avColModal');
  if(!m){ m=document.createElement('div'); m.id='avColModal'; m.className='avcol-ovl';
    m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  /* A grade de chips saiu. Ela oferecia TIPOS DE MEDIDA (Severidade, Incidência)
     e, ao tocar, escrevia por cima do que a pessoa já tinha digitado — o gesto
     de consultar destruía o trabalho. No lugar entra busca de ALVO BIOLÓGICO
     abaixo do próprio campo: nada é escrito sem um toque na sugestão, e o nome
     escolhido é sempre o mesmo entre datas, então o gráfico sai com um rótulo
     só em vez de "ferrugem", "Ferrugem" e "ferrugem asiatica". */
  var cat=_avCatalogo(); window._avColItens=cat.itens;
  m.innerHTML='<div class="avcol-box">'+
    '<div class="avcol-title">Nova coluna de avaliação</div>'+
    '<label class="avcol-lab">Nome da variável <span class="avcol-lab-dim">— doença, praga, daninha ou medida</span></label>'+
    '<input id="avColNome" class="avcol-inp" placeholder="ex.: Ferrugem, Severidade, Stand" autocomplete="off" oninput="_alvoRender();_avColSugereTipo();_avColLerOpts();_avColOptsRender()" onfocus="_alvoRender()" onkeydown="if(event.key===\'Enter\')avColConfirm()">'+
    '<div id="avColAlvos" class="alvo-lista"></div>'+
    '<label class="avcol-lab">Como você vai lançar?</label>'+
    '<div class="avcol-types">'+
      '<button type="button" class="avcol-type on" data-t="pct" onclick="_avColType(\'pct\',true)">%<small>0–100: severidade</small></button>'+
      '<button type="button" class="avcol-type" data-t="numero" onclick="_avColType(\'numero\',true)">Número<small>altura, peso, produtividade</small></button>'+
      '<button type="button" class="avcol-type" data-t="contagem" onclick="_avColType(\'contagem\',true)">Contagem<small>botões − / +</small></button>'+
      '<button type="button" class="avcol-type" data-t="razao" onclick="_avColType(\'razao\',true)">Razão n/N<small>mortalidade, incidência</small></button>'+
      '<button type="button" class="avcol-type" data-t="escala" onclick="_avColType(\'escala\',true)">Escala<small>nota de classe → índice</small></button>'+
      (typeof avFormulaNova==='function'?'<button type="button" class="avcol-type avcol-type-formula" onclick="avFormulaNova()">Calculada ƒ<small>produtividade corrigida, fórmula</small></button>':'')+
    '</div>'+
    '<div id="avColOpts"></div>'+
    '<div class="avcol-btns"><button type="button" class="avcol-ok" onclick="avColConfirm()">Adicionar</button>'+
      '<button type="button" class="avcol-cancel" onclick="document.getElementById(\'avColModal\').style.display=\'none\'">Cancelar</button></div>'+
  '</div>';
  /* A inteligência que morava nos chips não se perdeu: o tipo de estudo ainda
     decide como a coluna nasce (razão n/N com N=20 num ensaio de mortalidade,
     % num de eficácia). Só que agora ela vem pronta em vez de exigir um toque. */
  var padrao=(cat.itens&&cat.itens[0])||null;
  window._avColTipo=(padrao&&AV_TIPOS[padrao.tipo])?padrao.tipo:'pct';
  window._avColTipoEscolhido=false; window._avColSubTocado=false; window._avColSentidoTocado=false; window._avColEscTocada=false; window._avColTipoAntesDaSugestao=null;
  window._avColSentidoPadrao=(padrao&&padrao.sentido==='maior')?'maior':'menor';
  window._avColOpts={
    sub:Math.max(1,parseInt(padrao&&padrao.sub)||1),
    N:(padrao&&padrao.N!=null)?padrao.N:20,
    escalaMax:(padrao&&padrao.escalaMax!=null)?padrao.escalaMax:4,
    escalaMin:(padrao&&padrao.escalaMin!=null)?padrao.escalaMin:0,
    escalaNome:(padrao&&padrao.escalaNome)||'',
    sentido:(padrao&&padrao.sentido==='maior')?'maior':'menor'
  };
  m.style.display='flex';
  Array.prototype.forEach.call(m.querySelectorAll('.avcol-type'), function(b){
    b.classList.toggle('on', b.getAttribute('data-t')===window._avColTipo);
  });
  _avColOptsRender();
  _alvoRender();
  setTimeout(function(){ var i=document.getElementById('avColNome'); if(i) i.focus(); },60);
}
function _avColLerOpts(){
  var o=window._avColOpts||{sub:1,N:20,escalaMax:4};
  var s=document.getElementById('avColSub'); if(s) o.sub=Math.max(1,Math.round(_numBR(s.value,1))||1);
  var n=document.getElementById('avColN'); if(n) o.N=Math.max(0,Math.round(_numBR(n.value,0)));
  var e=document.getElementById('avColEsc'); if(e) o.escalaMax=Math.max(1,_numBR(e.value,4));
  var em=document.getElementById('avColEscMin'); if(em){ var mn=Math.max(0,Math.round(_numBR(em.value,0))); o.escalaMin=(mn<o.escalaMax)?mn:0; }
  var sd=document.getElementById('avColSentido'); if(sd) o.sentido=(sd.value==='maior')?'maior':'menor';
  window._avColOpts=o; return o;
}
function _avColOptsRender(){
  var box=document.getElementById('avColOpts'); if(!box) return;
  var t=window._avColTipo||'pct', o=window._avColOpts||{sub:1,N:20,escalaMax:4,sentido:'menor'}, h='<div class="avcol-opts">';
  if(t==='razao') h+='<div><label class="avcol-lab">N avaliados (padrão)</label><input id="avColN" class="avcol-inp" type="number" inputmode="numeric" min="0" step="1" value="'+o.N+'"></div>';
  else h+='<div><label class="avcol-lab">Subamostras / parcela</label><input id="avColSub" class="avcol-inp" type="number" inputmode="numeric" min="1" step="1" value="'+o.sub+'" oninput="window._avColSubTocado=true"></div>';
  if(t==='escala') h+='<div><label class="avcol-lab">Nota mínima</label><input id="avColEscMin" class="avcol-inp" type="number" inputmode="numeric" min="0" step="1" value="'+(o.escalaMin||0)+'"></div>'+
    '<div><label class="avcol-lab">Nota máxima da escala</label><input id="avColEsc" class="avcol-inp" type="number" inputmode="numeric" min="1" step="1" value="'+o.escalaMax+'" oninput="window._avColEscTocada=true"></div>';
  h+='</div>';
  h+='<label class="avcol-lab">No % de controle, o melhor resultado é</label>'+
     '<select id="avColSentido" class="avcol-inp" onchange="window._avColSentidoTocado=true;_avColLerOpts();_avColOptsRender();">'+
       '<option value="menor"'+(o.sentido!=='maior'?' selected':'')+'>o MENOR valor — dano, severidade, incidência</option>'+
       '<option value="maior"'+(o.sentido==='maior'?' selected':'')+'>o MAIOR valor — produtividade, mortalidade, eficácia</option>'+
     '</select>';
  var _nmCol=(document.getElementById('avColNome')||{}).value||'';
  if(o.sentido==='maior') h+=(t==='numero'||_avEhMedidaLivre(_nmCol))
    ?'<div class="avcol-note">A testemunha é a <b>menor</b>: o resultado sai como <b>ganho sobre a testemunha</b> — (tratado − testemunha) / testemunha.</div>'
    :'<div class="avcol-note">A testemunha é a <b>menor</b>: o % de controle sai pela <b>mortalidade corrigida de Abbott</b> — (tratado − testemunha) / (100 − testemunha).</div>';
  if(t==='razao') h+='<div class="avcol-note">Lança <b>n</b> (mortos/afetados) e <b>N</b> (avaliados) — o % sai sozinho. O N padrão já vem preenchido em toda parcela; só mude onde tiver fugido.</div>';
  else if(t==='escala') h+='<div class="avcol-note">Lança a <b>classe</b> ('+(o.escalaMin||0)+'–'+o.escalaMax+'). O derivado é o <b>índice de McKinney</b> em % (0% = todas na nota mínima), que é o que a estatística analisa.'+(o.escalaNome?(' <br>'+esc(o.escalaNome)):'')+'</div>';
  else h+='<div class="avcol-note">Com 2 ou mais subamostras o bruto de cada uma fica guardado e a parcela entra na análise pela <b>média</b> — subamostra não é repetição.</div>';
  box.innerHTML=h;
}
function avColPreset(i){
  var it=(window._avColItens||[])[i]; if(!it) return;
  var nome=document.getElementById('avColNome'); if(nome) nome.value=it.nome;
  window._avColSubTocado=true; window._avColSentidoTocado=true; /* sugestão do catálogo escolhida: vale o que ela traz */
  window._avColOpts={sub:Math.max(1,parseInt(it.sub)||1), N:(it.N!=null?it.N:20), escalaMax:(it.escalaMax!=null?it.escalaMax:4),
    escalaMin:(it.escalaMin!=null?it.escalaMin:0), escalaNome:(it.escalaNome||''), sentido:(it.sentido==='maior'?'maior':'menor')};
  var _quer=JSON.parse(JSON.stringify(window._avColOpts)); /* cópia: _avColLerOpts muda o objeto no lugar */
  window._avColSentidoPadrao=_quer.sentido;
  _avColType(it.tipo||'pct');
  /* _avColType relê a tela, onde o seletor ainda mostra o sentido do item
     anterior: o do catálogo tem de valer. */
  window._avColOpts=_quer; _avColOptsRender();
}
/* ===== Busca de alvo biológico (doença, praga, daninha) =====
   A cultura da quadra filtra a lista; sem cultura declarada, procura em todas.
   O binômio aparece na sugestão porque é ele que dá confiança de que o alvo é
   o certo — "mancha-alvo" e "mancha angular" só se distinguem pelo nome do
   patógeno quando a folha está na mão. */
function _alvoCultura(){
  try{ var q=(typeof data!=='undefined'&&typeof curV!=='undefined')?data[curV]:null; return (q&&q.cultura)||''; }
  catch(e){ return ''; }
}
function _alvoRender(){
  var box=document.getElementById('avColAlvos'); if(!box) return;
  if(typeof window.alvosBuscar!=='function'){ box.innerHTML=''; return; }
  var inp=document.getElementById('avColNome'), termo=(inp&&inp.value)||'';
  var cultura=_alvoCultura();
  var achados=window.alvosBuscar(cultura, termo, 8);
  window._alvoAchados=achados;
  if(!achados.length){ box.innerHTML=''; return; }
  /* Quando o campo bate exatamente com um alvo já escolhido, a lista some:
     ela é ajuda para achar, não decoração permanente. */
  if(achados.length===1 && String(termo).trim().toLowerCase()===achados[0].comum.toLowerCase()){ box.innerHTML=''; return; }
  /* O cabeçalho tem de dizer o que a lista É, não o que se gostaria que fosse.
     Ele escrevia "Alvos de Citros" em cima dos 99 alvos de todas as culturas,
     porque a busca caía calada na lista inteira quando não reconhecia a cultura.
     Agora pergunta se o filtro pegou: pegou, nomeia a cultura; não pegou, diz
     que não conhece a lista dela — e aí quem está com a folha na mão sabe que
     está vendo praga de outra cultura junto, em vez de confiar num filtro que
     não existiu. */
  var _cultOk=(typeof window.alvosCultura==='function')?window.alvosCultura(cultura):(cultura||null);
  var cab = _cultOk ? ('Alvos de '+esc(cultura))
          : (cultura ? ('Alvos de todas as culturas — não tenho lista própria para '+esc(cultura))
                     : 'Alvos (todas as culturas)');
  box.innerHTML='<div class="alvo-cab">'+cab+(termo?'':' · comece a digitar para filtrar')+'</div>'+
    achados.map(function(a,i){
      return '<button type="button" class="alvo-item" onclick="_alvoEscolher('+i+')">'+
        '<span class="alvo-g alvo-g-'+(a.grupo==='doença'?'d':(a.grupo==='praga'?'p':'w'))+'">'+esc(a.grupo)+'</span>'+
        '<span class="alvo-n">'+esc(a.comum)+'<i>'+esc(a.cientifico)+'</i></span>'+
      '</button>';
    }).join('');
}
function _alvoEscolher(i){
  var a=(window._alvoAchados||[])[i]; if(!a) return;
  var inp=document.getElementById('avColNome');
  if(inp){ inp.value=a.comum; inp.focus(); }
  var box=document.getElementById('avColAlvos'); if(box) box.innerHTML='';
}
/* Colheita em campo (12/2026): "Produtividade (kg/ha)" nascia com as 10
   sub-amostras da ferrugem do catálogo e com "melhor = MENOR valor". Medida
   livre começa com 1 sub-amostra; produção, peso e estande, com MAIOR melhor.
   O que a pessoa mexeu à mão não é desfeito. */
var _AV_MAIOR_MELHOR=/produtiv|rendimento|produ[cç][aã]o|peso|massa|gr[aã]os|vagens|estande|stand|sacas|kg\/ha|t\/ha|sc\/ha|vigor|efic[aá]cia|controle/i;
function _avColAjustaPadroes(){
  var o=window._avColOpts; if(!o) return;
  var i=document.getElementById('avColNome'), nome=i?i.value:'';
  if(window._avColTipo==='numero' && !window._avColSubTocado) o.sub=1;
  if(!window._avColSentidoTocado) o.sentido=_AV_MAIOR_MELHOR.test(nome)?'maior':(window._avColSentidoPadrao||'menor');
  /* "Fitotoxicidade (0-5)": o nome traz a escala. Seguia % (aceitando 20) e,
     escolhida Escala, a nota máxima vinha 4 (testadores 26/12, C7). */
  var _dn=_avEscalaDoNome(nome);
  if(_dn && window._avColTipo==='escala' && !window._avColEscTocada){ o.escalaMin=_dn.min; o.escalaMax=_dn.max; }
}
function _avColType(t, porClique){ if(document.getElementById('avColOpts')) _avColLerOpts();
  window._avColTipo=AV_TIPOS[t]?t:'pct';
  if(porClique) window._avColTipoEscolhido=true;
  _avColAjustaPadroes();
  Array.prototype.forEach.call(document.querySelectorAll('#avColModal .avcol-type'), function(b){ b.classList.toggle('on', b.getAttribute('data-t')===window._avColTipo); });
  _avColOptsRender();
}
/* Enquanto se digita: nome de MEDIDA com unidade e ninguém tocou num tipo -> o destaque
   vai para Número (e volta, se o nome deixar de ser de medida). Escolha explícita manda. */
function _avColSugereTipo(){
  if(window._avColTipoEscolhido){ var _s0=(window._avColOpts||{}).sentido; _avColLerOpts(); _avColAjustaPadroes(); if((window._avColOpts||{}).sentido!==_s0) _avColOptsRender(); return; }
  _avColLerOpts(); var _s1=(window._avColOpts||{}).sentido; _avColAjustaPadroes(); if((window._avColOpts||{}).sentido!==_s1) _avColOptsRender();
  var i=document.getElementById('avColNome'), nome=i?i.value:'';
  /* O tipo padrão é o do 1º item do catálogo do estudo. Na folha destacada isso
     é Mortalidade (n/N, maior = melhor): digitar "Severidade na folha" criava a
     coluna como razão com Abbott. Nome igual a um item do catálogo traz o que o
     item diz; nome de doença/dano fora dele volta para % com menor = melhor. */
  var _k=String(nome||'').trim().toLowerCase(), _its=window._avColItens||[], _ix=-1;
  for(var _j=0;_j<_its.length;_j++){ if(String(_its[_j].nome||'').toLowerCase()===_k){ _ix=_j; break; } }
  if(_ix>=0){ var _it=_its[_ix]; if(window._avColTipo!==(_it.tipo||'pct') || (window._avColOpts||{}).sentido!==(_it.sentido==='maior'?'maior':'menor')){ avColPreset(_ix); if(i) i.value=nome; } return; }
  if(/severidade|les[aã]o|les[oõ]es|dano|desfolha|doen[cç]a|mancha|ferrugem|o[ií]dio|antracnose/i.test(_k) && window._avColTipo==='razao' && (window._avColOpts||{}).sentido==='maior' && !window._avColSentidoTocado){
    window._avColOpts.sentido='menor'; _avColType('pct'); return;
  }
  var medida=(typeof _avEhMedidaLivre==='function') && _avEhMedidaLivre(nome);
  if(!medida && _avEscalaDoNome(nome) && window._avColTipo!=='escala'){ window._avColTipoAntesDaSugestao=window._avColTipo||'pct'; _avColType('escala'); return; }
  if(!medida && !_avEscalaDoNome(nome) && window._avColTipo==='escala' && window._avColTipoAntesDaSugestao){ _avColType(window._avColTipoAntesDaSugestao); window._avColTipoAntesDaSugestao=null; return; }
  if(medida && window._avColTipo!=='numero'){ window._avColTipoAntesDaSugestao=window._avColTipo||'pct'; _avColType('numero'); }
  else if(!medida && window._avColTipo==='numero' && window._avColTipoAntesDaSugestao){ _avColType(window._avColTipoAntesDaSugestao); window._avColTipoAntesDaSugestao=null; }
}
/* Chave de comparação do nome da variável: sem caixa, acento e espaços extras.
   "Severidade" e "severidade" viravam duas colunas (2ª rodada, QA-06/QA-22). */
function _avNomeChave(n){ return String(n||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase(); }
function _avNomeParecido(n, ignorar){
  var k=_avNomeChave(n), st=_avStudy(), todos=[].concat(_avGrid.variaveis||[]);
  ((st&&st.avaliacoes)||[]).forEach(function(a){ (a&&a.variaveis||[]).forEach(function(v){ todos.push(v); }); });
  for(var i=0;i<todos.length;i++){ var v=todos[i]; if(v!==n && v!==ignorar && _avNomeChave(v)===k) return v; }
  return null;
}
function avColConfirm(_motPronto){
  var i=document.getElementById('avColNome'); var name=(i?i.value:'').trim();
  if(!name){ if(i){ i.focus(); i.style.borderColor='#d84b43'; } return; }
  var t=window._avColTipo||'pct', o=_avColLerOpts();
  /* Ninguém escolheu o tipo e o nome é de MEDIDA com unidade ("Altura (cm)", "Peso de
     100 grãos (g)"): nasce como número, não como % com teto de 100. */
  if(t==='pct' && !window._avColTipoEscolhido && typeof _avEhMedidaLivre==='function' && _avEhMedidaLivre(name)) t='numero';
  /* Coluna nova em avaliação já concluída muda um registro fechado: pede o
     motivo e deixa na trilha (rodada de 21/12, B43). */
  var _nova=_avGrid.variaveis.indexOf(name)<0, _motCol='';
  var _par=_nova?_avNomeParecido(name):null;
  if(_par){
    if(typeof _stxToast==='function') _stxToast('Já existe a coluna "'+_par+'". Use o mesmo nome.');
    if(i){ i.focus(); i.style.borderColor='#d84b43'; }
    return;
  }
  if(_nova){
    try{
      var _st=_avStudy(), _avC=_st&&(_st.avaliacoes||[]).find(function(a){return a&&a.id===editingAvId;});
      var _pc=_avC&&AvaliacaoCore.avaliacao(_st,_avC);
      if(_pc&&_pc.complete){
        _motCol=String(_motPronto||'').trim();
        if(!_motCol){
          _formulario({titulo:'Coluna em avaliação concluída', sub:'O motivo fica na trilha.', ok:'Incluir coluna',
            campos:[{id:'m', rotulo:'Motivo para incluir "'+name+'"', tipo:'textarea', obrigatorio:true}]},
            function(v){ setTimeout(function(){ avColConfirm(v.m); },0); return ''; });
          return;
        }
        logStudyAuditInObject(_st,'Coluna nova em avaliação concluída','"'+name+'" em '+(isoToBR(_avC.data)||_avC.data),{avid:_avC.id,motivo:_motCol});
      }
    }catch(e){}
  }
  if(_avGrid.variaveis.indexOf(name)<0) _avGrid.variaveis.push(name);
  (_avGrid._varsAdd=_avGrid._varsAdd||{})[name]=_agoraTS();
  _avGrid.tipos[name]=t;
  if(!_avGrid.varcfg) _avGrid.varcfg={};
  var cfg={};
  if(t==='razao'){ if(o.N>0) cfg.N=o.N; }
  else if(o.sub>1) cfg.sub=o.sub;
  if(t==='escala'){ cfg.escalaMax=o.escalaMax; if(o.escalaMin>0) cfg.escalaMin=o.escalaMin; if(o.escalaNome) cfg.escalaNome=o.escalaNome;
    /* "Fitotoxicidade (nota 0-5)": nome com NOTA guarda a nota, não o índice % */
    if(/\bnotas?\b|fitotox/i.test(name)) cfg.escalaModo='nota'; }
  if(o.sentido==='maior') cfg.sentido='maior';
  _avGrid.varcfg[name]=cfg;
  var m=document.getElementById('avColModal'); if(m) m.style.display='none';
  renderAvGrid();
}
/* Renomear a coluna já criada — para quando o nome sai errado e só se percebe
   depois de lançar nota.

   O nome da variável NÃO é rótulo: é a CHAVE. Ele indexa notas, tipos, varcfg e
   bruto, e é por ele que a prancha junta a série no tempo. Renomear só nesta
   avaliação partiria o ensaio em duas variáveis com o mesmo significado — a
   curva perderia metade dos pontos, sem erro nenhum na tela. Por isso a troca
   percorre TODAS as avaliações do estudo, e fica na trilha de auditoria. */
/* Renomear ou trocar o tipo mexe em TODAS as avaliações do estudo. Avaliação
   assinada tem esses campos dentro do conteúdo assinado: mudar por aqui deixava
   a rubrica sobre dado alterado (o selo passava a dizer "conteúdo alterado").
   Com alguma assinada, a troca espera a reabertura com motivo. */
function _avColunaBloqueio(st,name){
  if(st && typeof estudoFinalizado==='function' && estudoFinalizado(st)) return 'Estudo finalizado: reabra o estudo para mudar a variável.';
  var abertaId=(_avReopen&&_avReopen.avid)||null;
  var assinadas=((st&&st.avaliacoes)||[]).filter(function(a){
    return a && a.id!==abertaId && a.carimbo && a.carimbo.rubrica && (a.variaveis||[]).indexOf(name)>=0;
  });
  if(assinadas.length) return '"'+name+'" está em '+assinadas.length+(assinadas.length===1?' avaliação assinada':' avaliações assinadas')+'. Reabra cada uma com o motivo antes de mudar a variável.';
  return '';
}
/* Nome e tipo da variável fazem parte das regras de avaliação do protocolo. Com
   o protocolo aprovado, mudar por aqui é emenda: papel, motivo e versão nova,
   como em "Protocolo: avaliações e controles". */
function _avColunaPedeEmenda(st,name){
  var PV=window.ProtocoloVivoCore;
  if(!st||!PV||!PV.info(st).aprovado) return false;
  return ((st.avaliacaoProtocolo&&st.avaliacaoProtocolo.variaveis)||[]).some(function(r){ return r&&r.nome===name; });
}
function _avColunaEmendar(antes,st,motivo){
  var PV=window.ProtocoloVivoCore;
  var em=PV.emendar(antes, st, motivo, {em:new Date().toISOString(),
    por:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'', nome:(typeof _nomeParaAssinatura==='function'?_nomeParaAssinatura():'')});
  if(em) logStudyAuditInObject(st,'Emenda ao protocolo',
    'Emenda '+em.n+' — versão '+em.versaoDe+' → '+em.versaoPara+': '+em.mudancas.map(PV.textoDiferenca).join(' · '), {motivo:motivo, emenda:em.n});
}
function avRenameCol(name,_novoPronto,_motivo){
  _avSyncInputs();
  var _bloq=_avColunaBloqueio(_avStudy(),name);
  if(_bloq){ if(typeof _stxToast==='function') _stxToast(_bloq); else alert(_bloq); return; }
  var _emd=_avColunaPedeEmenda(_avStudy(),name);
  if(_emd && !_papelPermite('emendar')) return;
  if(_novoPronto==null || (_emd && !_motivo)){
    _formulario({titulo:'Corrigir o nome da coluna', sub:'O nome é a chave da variável: a troca vale para todas as avaliações do estudo.'+(_emd?' Protocolo aprovado: a troca vira emenda.':''), ok:_emd?'Registrar emenda':'Renomear',
      campos:[{id:'n', rotulo:'Nome', valor:_novoPronto==null?name:_novoPronto, obrigatorio:true}].concat(_emd?[{id:'m', rotulo:'Motivo da emenda', tipo:'textarea', obrigatorio:true}]:[])},
      function(v){ avRenameCol(name, v.n, v.m); return ''; });
    return;
  }
  var novo=String(_novoPronto||'').trim();
  if(!novo || novo===name) return;
  var st=_avStudy();
  /* colisão: já existe coluna com o nome novo em alguma avaliação */
  var colide=(_avGrid.variaveis||[]).indexOf(novo)>=0
    || ((st&&st.avaliacoes)||[]).some(function(a){ return a && (a.variaveis||[]).indexOf(novo)>=0; })
    || !!_avNomeParecido(novo, name);
  if(colide){
    if(typeof _stxToast==='function') _stxToast('Já existe uma coluna "'+novo+'" — juntar as duas mudaria os dados.');
    else alert('Já existe uma coluna "'+novo+'".');
    return;
  }
  function trocaEm(o){
    if(!o) return 0;
    var mexeu=0;
    if(Array.isArray(o.variaveis)){
      var i=o.variaveis.indexOf(name);
      if(i>=0){ o.variaveis[i]=novo; mexeu=1; }
    }
    ['tipos','varcfg'].forEach(function(k){
      if(o[k] && Object.prototype.hasOwnProperty.call(o[k],name)){ o[k][novo]=o[k][name]; delete o[k][name]; mexeu=1; }
    });
    /* as fórmulas que usavam o nome antigo passam a usar o novo */
    if(typeof _avFormulasRenomear==='function' && _avFormulasRenomear(o,name,novo)) mexeu=1;
    /* notas, meta e bruto são por PARCELA: a variável é a segunda chave */
    function porParcela(m){
      if(!m) return;
      Object.keys(m).forEach(function(p){
        if(m[p] && Object.prototype.hasOwnProperty.call(m[p],name)){ m[p][novo]=m[p][name]; delete m[p][name]; mexeu=1; }
      });
    }
    ['notas','meta','notasMeta','bruto'].forEach(function(k){ porParcela(o[k]); });
    /* Leitura dupla: cada avaliador tem a própria grade, e a consolidação
       refaz av.notas a partir delas. Sem renomear lá, a coluna nova voltava
       vazia e a antiga reaparecia na próxima consolidação. */
    if(o.avaliadores && typeof o.avaliadores==='object'){
      Object.keys(o.avaliadores).forEach(function(k){ var x=o.avaliadores[k]; if(x){ porParcela(x.notas); porParcela(x.bruto); } });
    }
    return mexeu;
  }
  var _antesEmd=_emd?JSON.parse(JSON.stringify(st)):null;
  /* a troca é mais nova que qualquer avaliação que ela muda */
  var n=trocaEm(_avGrid), _tsRen=_agoraTS(((st&&st.avaliacoes)||[]).reduce(function(t,a){ return Math.max(t,Number(a&&a._ts)||0); },0));
  (_avGrid._varsDel=_avGrid._varsDel||{})[name]=_tsRen; (_avGrid._varsAdd=_avGrid._varsAdd||{})[novo]=_tsRen;
  ((st&&st.avaliacoes)||[]).forEach(function(a){
    if(trocaEm(a)){ n++; _varsMarca(a,'_varsDel',name,_tsRen); _varsMarca(a,'_varsAdd',novo,_tsRen); a._ts=_tsRen; }
  });
  /* O protocolo de avaliações do estudo também guarda a variável pelo NOME: sem
     renomear lá, a próxima avaliação nascia com o nome antigo e a regra da
     variável (datas, escala, referência) deixava de valer para o nome novo. */
  if(st && st.avaliacaoProtocolo && Array.isArray(st.avaliacaoProtocolo.variaveis)){
    st.avaliacaoProtocolo.variaveis.forEach(function(r){ if(r && r.nome===name){ r.nome=novo; n++; } });
  }
  if(_emd) _avColunaEmendar(_antesEmd,st,_motivo);
  if(st){
    try{ logStudyAuditInObject(st,'Correção do nome de variável','"'+name+'" -> "'+novo+'" (em todas as avaliações do estudo)'); }catch(e){}
    st._ts=_agoraTS(st._ts);
  }
  try{ save(); }catch(e){}
  renderAvGrid();
  if(typeof _stxToast==='function') _stxToast('Coluna renomeada para "'+novo+'"');
}
/* Trocar o TIPO de uma coluna já lançada, entre %, contagem e número. Só entre estes três:
   neles o valor da célula é o próprio número digitado — razão guarda n/N e escala guarda
   classes, e trocar exigiria relançar. Os valores gravados NÃO mudam; muda como são validados
   daqui em diante e como a estatística os trata (número entra como variável contínua).
   Vale para todas as avaliações do estudo, como o renomear, e vai para a trilha. */
function avTipoCol(name,_motivo){
  _avSyncInputs();
  var st=_avStudy(), atual=_avTipo(_avGrid,name);
  if(st && typeof estudoFinalizado==='function' && estudoFinalizado(st)){ if(typeof _stxToast==='function') _stxToast('Estudo finalizado: reabra para mudar o tipo da variável.'); return; }
  var _bloqT=_avColunaBloqueio(st,name); if(_bloqT){ if(typeof _stxToast==='function') _stxToast(_bloqT); else alert(_bloqT); return; }
  if(atual==='razao'||atual==='escala'){ alert('Razão n/N e escala guardam o dado de outro jeito (n e N, classes). Trocar o tipo exigiria relançar as notas.'); return; }
  if(typeof _avEhFormula==='function'&&_avEhFormula(_avGrid,name)){ if(typeof _stxToast==='function') _stxToast('"'+name+'" é calculada: para mudar a conta, toque em ƒ.'); return; }
  var _emd=_avColunaPedeEmenda(st,name);
  if(_emd && !_papelPermite('emendar')) return;
  var novo=(atual==='numero')?'pct':'numero';
  var msg=(novo==='numero')
    ? 'Transformar "'+name+'" em NÚMERO (medida livre: sem teto de 100 e com decimais)?\n\nVale para todas as avaliações deste estudo. Os valores já lançados não mudam; a estatística passa a tratar a variável como contínua.'
    : 'Voltar "'+name+'" para % (0 a 100)?\n\nVale para todas as avaliações deste estudo. Os valores já lançados não mudam; valores acima de 100 passam a ser limitados na digitação.';
  if(_emd && !_motivo){
    _formulario({titulo:'Emenda ao protocolo', sub:'Protocolo aprovado: trocar o tipo da variável vira emenda.', texto:msg, ok:'Registrar emenda',
      campos:[{id:'m', rotulo:'Motivo da emenda', tipo:'textarea', obrigatorio:true}]},
      function(v){ avTipoCol(name, v.m); return ''; });
    return;
  }
  if(!_emd && !confirm(msg)) return;
  var _antesEmd=_emd?JSON.parse(JSON.stringify(st)):null;
  function troca(o){ if(!o||!o.tipos) return 0; var tem=(o.variaveis||[]).indexOf(name)>=0 || Object.prototype.hasOwnProperty.call(o.tipos,name); if(!tem) return 0; o.tipos[name]=novo; return 1; }
  if(!_avGrid.tipos) _avGrid.tipos={};
  _avGrid.tipos[name]=novo;
  var n=1; ((st&&st.avaliacoes)||[]).forEach(function(a){ if(a && (a.variaveis||[]).indexOf(name)>=0){ if(!a.tipos) a.tipos={}; if(troca(a)){ n++; a._ts=_agoraTS(a._ts); } } }); /* sem a hora da avaliação, a mescla devolvia o tipo antigo */
  if(st && st.avaliacaoProtocolo && Array.isArray(st.avaliacaoProtocolo.variaveis)){
    st.avaliacaoProtocolo.variaveis.forEach(function(r){ if(r && r.nome===name) r.tipo=novo; });
  }
  if(_emd) _avColunaEmendar(_antesEmd,st,_motivo);
  if(st){
    try{ logStudyAuditInObject(st,'Tipo de variável','"'+name+'": '+(AV_TIPO_LABEL[atual]||atual)+' -> '+(AV_TIPO_LABEL[novo]||novo)+' (em todas as avaliações do estudo)'); }catch(e){}
    st._ts=_agoraTS(st._ts);
  }
  try{ save(); }catch(e){}
  renderAvGrid();
  if(typeof _stxToast==='function') _stxToast('"'+name+'" agora é '+(AV_TIPO_LABEL[novo]||novo));
}
/* Colheita: a leitura nova herda as colunas da anterior (doença, desfolha…).
   Marcar "Produção" numa grade ainda vazia oferece trocar tudo pela coluna de
   produtividade — senão a pessoa apaga coluna por coluna. Com valor lançado não
   mexe em nada. */
function _avTipoLeitura(tipo){
  if(tipo!=='Produção' || !_avGrid || !(_avGrid.variaveis||[]).length) return;
  _avSyncInputs();
  var temValor=Object.keys(_avGrid.notas||{}).some(function(t){ var o=_avGrid.notas[t]||{};
    return Object.keys(o).some(function(v){ var x=o[v]; return x!=null && x!=='' && !(Array.isArray(x)&&!x.filter(function(y){return y!=null&&y!=='';}).length); }); });
  if(temValor) return;
  var fora=_avGrid.variaveis.filter(function(v){ return !/produtiv|rendimento|peso|massa|gr[aã]os|sacas|kg\/ha|t\/ha|sc\/ha|umidade/i.test(v); });
  if(!fora.length) return;
  var st=_avStudy(), nome='';
  ((st&&st.avaliacoes)||[]).forEach(function(a){ (a.variaveis||[]).forEach(function(v){ if(!nome && /produtiv|rendimento/i.test(v)) nome=v; }); });
  nome=nome||'Produtividade (kg/ha)';
  if(!confirm('Leitura de colheita.\n\nTrocar as colunas herdadas ('+fora.join(', ')+') por "'+nome+'"?')) return;
  fora.forEach(function(v){
    (_avGrid._varsDel=_avGrid._varsDel||{})[v]=_agoraTS();
    _avGrid.variaveis=_avGrid.variaveis.filter(function(x){ return x!==v; });
    ['tipos','varcfg'].forEach(function(k){ if(_avGrid[k]) delete _avGrid[k][v]; });
    ['notas','meta','bruto'].forEach(function(k){ Object.keys(_avGrid[k]||{}).forEach(function(t){ if(_avGrid[k][t]) delete _avGrid[k][t][v]; }); });
  });
  if(_avGrid.variaveis.indexOf(nome)<0){
    _avGrid.variaveis.push(nome);
    (_avGrid._varsAdd=_avGrid._varsAdd||{})[nome]=_agoraTS();
    _avGrid.tipos[nome]='numero';
    if(!_avGrid.varcfg) _avGrid.varcfg={};
    _avGrid.varcfg[nome]={sentido:'maior'};
  }
  if(_avAuto) _avAuto.pos=0;
  renderAvGrid();
}
function avDelCol(name){
  _avSyncInputs();
  /* Coluna usada numa fórmula: a calculada fica vazia sem ela. Avisa antes. */
  var _usam=(typeof _avFormulasQueUsam==='function')?_avFormulasQueUsam(_avGrid,name):[];
  if(_usam.length && !confirm('"'+name+'" entra na fórmula de '+_usam.map(function(x){ return '"'+x+'"'; }).join(', ')+'.\n\nSem ela, '+(_usam.length>1?'essas colunas ficam vazias':'essa coluna fica vazia')+'. Remover mesmo assim?')) return;
  /* Um toque no × apagava a coluna lançada sem perguntar. */
  var _comNota=Object.keys(_avGrid.notas||{}).filter(function(t){ var x=(_avGrid.notas[t]||{})[name]; return x!=null&&String(x).trim()!==''; }).length;
  if(_comNota && !_usam.length && !confirm('Remover "'+name+'" desta avaliação?\n\n'+_comNota+' '+_nP(_comNota,'nota lançada será apagada','notas lançadas serão apagadas')+'.')) return;
  /* mais nova que toda célula da coluna, mesmo a de um celular adiantado */
  (_avGrid._varsDel=_avGrid._varsDel||{})[name]=_agoraTS(Object.keys(_avGrid.meta||{}).reduce(function(t,k){ return Math.max(t,_celTs((_avGrid.meta[k]||{})[name])); },0));
  _avGrid.variaveis=_avGrid.variaveis.filter(function(v){return v!==name;});
  if(_avGrid.tipos) delete _avGrid.tipos[name];
  if(_avGrid.varcfg) delete _avGrid.varcfg[name];
  Object.keys(_avGrid.notas).forEach(function(t){ if(_avGrid.notas[t]) delete _avGrid.notas[t][name]; });
  Object.keys(_avGrid.meta||{}).forEach(function(t){ if(_avGrid.meta[t]) delete _avGrid.meta[t][name]; });
  Object.keys(_avGrid.bruto||{}).forEach(function(t){ if(_avGrid.bruto[t]) delete _avGrid.bruto[t][name]; });
  renderAvGrid();
}
/* Grade read-only (no detalhe do estudo e no export) */
/* Grade read-only (no detalhe do estudo e no export).

   Saía UMA LINHA POR PARCELA: 5 tratamentos × 4 blocos = 20 linhas, numa coluna
   de 160 px, por avaliação. Com três avaliações eram 60 linhas de rolagem antes
   de chegar nos gráficos, e a página ficava vazia à direita.

   Um DBC se lê como MATRIZ — tratamento na linha, bloco na coluna. As mesmas 20
   notas viram 5 linhas, a média do tratamento aparece ao lado, e dá para varrer
   a linha com o olho e ver bloco fora do padrão, que é como se pega problema de
   bordadura ou de avaliador. Com mais de uma variável, cada uma ganha a sua. */
function avGridHtml(a){
  if(a.duplaLeitura && AvaliacaoCore.emCegamento(_avStudy(),a))return '';
  if(!a.variaveis||!a.variaveis.length) return '';
  var st=_avStudy(), rows=_avRowsForStudy(st,false); if(!rows.length) return '';
  _avCss();
  var reps=[], porTrat={}, ordemTrat=[];
  rows.forEach(function(rw){
    if(reps.indexOf(rw.rep)<0) reps.push(rw.rep);
    if(!porTrat[rw.tratId]){ porTrat[rw.tratId]={produto:rw.produto, cel:{}}; ordemTrat.push(rw.tratId); }
    porTrat[rw.tratId].cel[rw.rep]=rw;
  });
  reps.sort(function(x,y){ return x-y; });
  var h='';
  a.variaveis.forEach(function(v){
    var cfg=_avCfg(a,v), suf='';
    if(cfg.tipo==='razao') suf=' <small style="opacity:.6">%</small>';
    else if(cfg.tipo==='escala') suf=' <small style="opacity:.6">índice</small>';
    if(cfg.sub>1) suf+=' <small style="opacity:.6">×'+cfg.sub+'</small>';
    if(typeof _avEhFormula==='function'&&_avEhFormula(a,v)) suf+=' <small style="opacity:.6" title="'+esc('Calculada: '+a.varcfg[v].formula)+'">ƒ</small>';
    /* O canto da matriz é fixo em 70 px (coluna grudada na rolagem): "Severidade
       ×10" não cabe e transbordaria por cima da coluna do primeiro bloco. */
    if(a.variaveis.length>1) h+='<div class="av-varlab">'+esc(v)+suf+'</div>';
    else if(suf) h+='<div class="av-varlab">'+suf.replace(/<\/?small[^>]*>/g,'')+'</div>';
    h+='<div class="av-scroll"><table class="av-table"><thead><tr><th>Trat.</th>';
    reps.forEach(function(r){ h+='<th style="text-align:center">'+esc(_repDisplay(r))+'</th>'; });
    h+='<th style="text-align:center">Média</th></tr></thead><tbody>';
    ordemTrat.forEach(function(tid){
      // Na grade preservar a terceira casa de medições de alta precisão.
      var t=porTrat[tid], soma=0, n=0, casas=2;
      h+='<tr><td class="av-tname" title="'+esc(t.produto||'')+'">'+esc(tid)+'</td>';
      reps.forEach(function(r){
        var rw=t.cel[r];
        /* parcela perdida nesta data: a nota antiga não vale e não entra na média
           (a análise já a trata como ausente; achados do Antigravity, 23/12) */
        if(rw && AvaliacaoCore.perdida && AvaliacaoCore.perdida(st,rw,a)){ h+='<td style="text-align:center;opacity:.65" title="Parcela perdida"><small>perdida</small></td>'; return; }
        var val=rw?_avNota(a,rw,v):null;
        var br=rw?_avBrutoTxt(a,rw.key,v):'';
        var num=parseFloat(String(val==null?'':val).replace(',','.'));
        if(isFinite(num)){ soma+=num; n++; casas=Math.max(casas,Math.min(3,(String(val).split(/[.,]/)[1]||'').length)); }
        h+='<td style="text-align:center"'+(br?' title="'+esc(br)+'"':'')+'>'+(rw&&AvaliacaoCore.naoAplicavel(a,rw,v)?'<span title="Não se aplica">—</span>':esc(val==null||val===''?'':_vBR(val)))+'</td>';
      });
      h+='<td style="text-align:center;font-weight:700">'+(n?esc(AgractaDecimais.formatar(soma/n,casas,'pt')):'—')+'</td></tr>';
    });
    h+='</tbody></table></div>';
  });
  return h;
}
/* número no padrão do país, para a coluna de média da grade */
function _fmtBR(x){ return (x==null||!isFinite(x))?'—':String(x).replace('.',','); }
/* Testemunha, % de controle, eficácia, AUDPC e gráficos do estudo moram em
   modulos/estatistica-estudo.js. */

/* Duas observações escritas sem ver uma à outra (sync-mescla.js, obsConflito). */
function _obsConflitoResolve(junta){
  var s=_estudoDe(curV,curSid), av=s&&(s.avaliacoes||[]).find(function(a){ return a&&a.id===editingAvId; }), q=av&&av.obsConflito;
  if(!q||estudoFinalizado(s)) return;
  try{ _avPersistNow(); }catch(e){}
  if(junta){ av.obs=[av.obs,q.txt].filter(Boolean).join('\n'); var vo=document.getElementById('vObs'); if(vo) vo.value=av.obs; }
  delete av.obsConflito;
  av._ts=_agoraTS(av._ts);
  logStudyAuditInObject(s,'Observação em conflito',(junta?'Observações juntadas: "'+av.obs+'"':'Observação descartada: "'+q.txt+'"')+' (avaliação de '+(isoToBR(av.data)||av.data||'')+').',{avid:av.id});
  s._ts=_agoraTS(s._ts); save();
  if(typeof setUnsavedChanges==='function') setUnsavedChanges(true); if(typeof cloudSave==='function') cloudSave();
  openStudyEditAvaliacao(av.id,undefined,!!(_avReopen&&_avReopen.avid===av.id));
}
function openStudyEditAvaliacao(aid,tipoSugerido,forceUnlock,irParaParcela){
  editingAvId=aid;editingAplId=null;draftAp=null;
  var q=data[curV],study=(q.estudos||[]).find(function(s){return s.id===curSid});
  if(!study){draftAv=null;return;}
  var av;
  if(aid==="__new__"){
    av=draftAv||{id:uid(),data:todayISO(),tipo:tipoSugerido||"",bbch:"",obs:""};
    draftAv=av;
  }else{
    draftAv=null;
    var candidatas=study.avaliacoes.filter(function(a){return a.id===aid});
    if(candidatas.length>1){
      editingAvId=null;
      alert('Duas avaliações têm o mesmo identificador. Revise a agenda antes de editar para evitar sobrescrever uma leitura.');
      return;
    }
    av=candidatas[0];
  }
  if(!av)return;
  var _sigNova=aid!=='__new__' && !((_avSigCarimbo[av.id]||{}).o===av);
  _avSigBase(av); /* base do carimbo: o que está gravado agora (ver _avSigCarimbo) */
  /* Base da trilha: tirada na PRIMEIRA abertura desta avaliação. As reaberturas
     no meio da edição (trocar avaliador, leitura dupla, rascunho novo que a
     gravação automática já pôs no estudo) mantêm a base de antes. Outra
     avaliação abrindo por cima: o que ficou da anterior vai para a trilha. */
  if(_avBase && _avBase.avid!==av.id) _avTrilhaPendente();
  if(!_avBase){
    try{ _avTrilhaRecuperar(av.id); }catch(e){} /* o que ficou de uma sessão interrompida entra antes */
    _avBase=_avBaseDe(av, aid==="__new__", curV, curSid);
    _avBaseGuardar(_avBase);
  }else if(_avReopen && _avReopen.avid===av.id){
    /* REABRIR DEPOIS DE ABRIR. O caminho real é abrir a avaliação assinada
       (base guardada sem reabertura) e tocar "Reabrir para editar". A base fica
       a mesma, mas a reabertura precisa ir junto para o aparelho: se o app cair
       no meio da edição, a recuperação apaga a assinatura e grava o motivo. */
    _avBaseGuardar(_avBase);
  }
  /* Avaliações da mesma série medem, em geral, o mesmo conjunto de variáveis.
     Herdamos somente o ESQUEMA da leitura anterior — nunca os valores — para
     evitar recriar “Ferrugem”, tipo e escala em toda data da agenda. */
  var inheritedFrom=null, avVars=(av.variaveis||[]).slice(), avTipos=JSON.parse(JSON.stringify(av.tipos||{})), avCfg=JSON.parse(JSON.stringify(av.varcfg||{}));
  if(!avVars.length){
    var herdado=AvaliacaoCore.esquema(study,av);
    if((herdado.variaveis||[]).length){
      inheritedFrom=(study.avaliacoes||[]).find(function(a){return a.variaveis===herdado.variaveis;});
      avVars=herdado.variaveis.slice();avTipos=JSON.parse(JSON.stringify(herdado.tipos||{}));avCfg=JSON.parse(JSON.stringify(herdado.varcfg||{}));
    }
  }
  /* Bioensaio de bancada: sem leitura anterior de onde herdar, o esquema vem do
     PROTOCOLO — Mortalidade n/N com o N da arena (Potter) ou o diâmetro da colônia
     em cruz (placa). Ninguém cria coluna à mão numa leitura de bancada. */
  var _bioSem=null;
  if(!avVars.length){
    try{
      _bioSem=bioensaioSemente(study,curV);
      if(_bioSem){ avVars=_bioSem.variaveis.slice(); avTipos=JSON.parse(JSON.stringify(_bioSem.tipos)); avCfg=JSON.parse(JSON.stringify(_bioSem.varcfg)); }
    }catch(e){ _bioSem=null; }
  }
  /* §10 — em leitura dupla a grade carrega a leitura de QUEM está com a prancheta.
     É aqui que o cegamento acontece: os valores do outro avaliador nem entram no
     rascunho, então não há o que escurecer nem o que esconder na pintura. */
  try{ if(typeof avDupla==='function' && avDupla(av)){
    if(av.id!==_avQuemDe) avSetQuem(null);
    if(!avQuemAtivo()) avSetQuem(_avQuemPadrao(study,av));
    _avQuemDe=av.id;
  } }catch(e){}
  var _notasDaVez=(typeof avNotasVisiveis==='function')?avNotasVisiveis(av):(av.notas||{});
  _avGrid={
    variaveis:avVars,
    notas:JSON.parse(JSON.stringify(_notasDaVez||{})),
    tipos:avTipos,
    meta:JSON.parse(JSON.stringify(av.notasMeta||{})),
    varcfg:avCfg,
    bruto:JSON.parse(JSON.stringify(((typeof avBrutoVisivel==='function')?avBrutoVisivel(av):av.bruto)||{}))
  };
  _avHerdarN(study, av, _avGrid);
  try{ bioensaioPadraoN(study, curV, _avGrid); }catch(e){}
  if(study.randomizado) ensureStudyRandomizacao(study);
  _avAuto={on:!!study.randomizado,pos:0};
  var bbchList=bbchListDaQuadra(curV, studyCultura(study,q));

  var signed=!!(av.carimbo && av.carimbo.rubrica);
  var reopened=!!(_avReopen && _avReopen.avid===av.id);
  /* ESTUDO FINALIZADO NÃO SE EDITA POR AQUI. O editor só travava avaliação
     assinada: uma avaliação sem assinatura num estudo finalizado abria
     editável e a gravação automática mudava o dado travado (e a assinatura da
     finalização deixava de conferir). Para mudar, reabre-se o estudo. */
  var finalizado=(typeof estudoFinalizado==='function') && estudoFinalizado(study);
  var locked=finalizado || (signed && !forceUnlock && !reopened);
  /* Leitura lançada sem o resultado calculado (sub-amostras cheias, nota vazia):
     a célula fica pendente (AvaliacaoCore.celula) até o resultado existir. Ao
     abrir para editar, o resultado sai das próprias leituras; Salvar grava. */
  if(!locked){ try{ Object.keys(_avGrid.bruto||{}).forEach(function(k){ Object.keys(_avGrid.bruto[k]||{}).forEach(function(v){
    var nn=(_avGrid.notas[k]||{})[v];
    if((nn==null||nn==='')&&_avGrid.variaveis.indexOf(v)>=0) _avRecalc(k,v);
  }); }); }catch(e){} }
  var assinEm=''; try{ if(av.carimbo&&av.carimbo.rubricaEm){ var _dd=new Date(av.carimbo.rubricaEm); assinEm=isNaN(_dd)?'':_agFormatDateTime(_dd,{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}); } }catch(e){}
  var assinPor='';
  if(av.carimbo){ assinPor=_identidadeBPL(av.carimbo.rubricaNome,av.carimbo.rubricaPor).nome; }

  var h=_folhaCab(aid==="__new__"?'Avaliação (nova)':('Avaliação'+_avNumero(study,av)),study,curV,'Fechar avaliação');
  if(signed){ h+='<div style="margin:0 0 10px;padding:9px 11px;border-radius:10px;font-size:12px;line-height:1.45;'+(locked?'background:var(--ag-ok-bg);border:1px solid var(--ag-ok-line,#245a36);color:var(--marca-tinta,#9fe0b6)':'background:var(--ag-warn-bg);border:1px solid var(--ag-warn-line,#6b531b);color:var(--ag-warn,#ffd98a)')+'">'+(locked?ic('lock',12)+' ':ic('pencil',12)+' ')+'<b>Assinada</b>'+(assinEm?(' em '+esc(assinEm)):'')+(assinPor?(' por '+esc(assinPor)):'')+'.'+(locked?' Somente leitura — toque em “Reabrir para editar”.':' Reaberta — a alteração será registrada na trilha e exigirá nova assinatura.')+
    ((locked&&av.carimbo.assinatura&&window.AssinaturaCore)?_seloAssinatura(av.carimbo.assinatura,AssinaturaCore.conteudoAvaliacao(av)):'')+'</div>'; }
  else if(av.carimbo&&av.carimbo.assinaturaCaida&&!finalizado){ var _ac=av.carimbo.assinaturaCaida;
    h+='<div style="margin:0 0 10px;padding:9px 11px;border-radius:10px;font-size:12px;line-height:1.45;background:var(--ag-warn-bg);border:1px solid var(--ag-warn-line,#6b531b);color:var(--ag-warn,#ffd98a)"><b>Assinatura anulada.</b> '+
      esc(_identidadeBPL(_ac.nome,_ac.por).nome)+' assinou'+(_ac.em?' em '+esc(_agFormatDateTime(_ac.em)):'')+', e uma nota foi corrigida em outro aparelho. Vale a nota mais nova. Confira e assine de novo; os valores estão na trilha.</div>'; }
  if(av.obsConflito&&av.obsConflito.txt){ h+='<div data-obs-conflito="1" style="margin:0 0 10px;padding:9px 11px;border-radius:10px;font-size:12px;line-height:1.45;background:var(--ag-warn-bg);border:1px solid var(--ag-warn-line,#6b531b);color:var(--ag-warn,#ffd98a)"><b>Outra observação, escrita em outro aparelho:</b> '+esc(av.obsConflito.txt)+
    (locked?'':'<div style="margin-top:7px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn-sm" onclick="_obsConflitoResolve(true)">Juntar as duas</button><button type="button" class="btn-sm" onclick="_obsConflitoResolve(false)">Descartar esta</button></div>')+'</div>'; }
  if(reopened){ h+='<div style="margin:0 0 10px;padding:7px 10px;border-radius:9px;background:var(--gp-s2,#241a2a);border:1px solid var(--gp-line,#5a3a6b);color:var(--gp-text-3,#d8b6e6);font-size:11px">Motivo desta edição: <b>'+esc(_avReopen.motivo)+'</b></div>'; }
  if(inheritedFrom){h+='<div class="av-schema-inherited">✓ Campos herdados da avaliação de '+esc(isoToBR(inheritedFrom.data)||inheritedFrom.data||'data anterior')+'. A grade veio vazia para esta leitura.</div>';}
  else if(_bioSem){
    var _bioN=(_bioSem.varcfg[_bioSem.variaveis[0]]||{}).N;
    h+='<div class="av-schema-inherited">✓ Campos do protocolo ('+esc(BioensaioCore.METODOS[_bioSem.metodo].rotulo)+'): '+
      esc(_bioSem.variaveis.join(', '))+(_bioSem.metodo==='placa'?' — dois eixos em cruz por placa; a média sai sozinha.':(_bioN?(' — N = '+_bioN+' por arena, do protocolo.'):' — declare o nº de organismos por arena no estudo e o N vem pronto.'))+'</div>';
  }
  h+='<fieldset id="avFs"'+(locked?' disabled':'')+' style="border:0;padding:0;margin:0;min-width:0">';
  /* Data, momento, leitura, tipo e estádio ocupavam a primeira tela inteira antes
     da nota (visual 6.2.0). Preenchidos, viram uma linha com "Editar"; na
     avaliação nova já vêm abertos. Os campos continuam na página. */
  h+='<details class="av-dados"'+(aid==="__new__"?' open':'')+' onchange="_avDadosPinta()"><summary><span id="avDadosTx"></span><b>Editar</b></summary><div class="av-dados-c">';
  h+='<div class="se-field"><label>Data</label><input type="date" id="vData" value="'+esc(av.data)+'" onchange="_bbchSugAtualiza(\'vBBCH\',\'vData\',\'vBBCHSug\')"></div>';
  /* Momento explícito — OPCIONAL. Em branco, o app segue derivando o DAA da data,
     como sempre fez. Preenchido, é ele que identifica a avaliação: é o que permite
     1, 2, 4 e 24 HAT no mesmo dia sem uma engolir a outra. */
  var _mm=(av.momento&&(av.momento.unidade==='HAT'||av.momento.unidade==='DAT'))?av.momento:null;
  h+='<div class="se-row">';
  h+='<div class="se-field"><label>Momento <span style="opacity:.6">opcional</span></label>'+
     '<input type="text" id="vMomVal" inputmode="decimal" placeholder="em branco = pela data" value="'+esc(_mm?String(_mm.valor).replace('.',','):'')+'"></div>';
  h+='<div class="se-field"><label>Unidade</label><select id="vMomUn">'+
     '<option value="">—</option>'+
     '<option value="HAT"'+(_mm&&_mm.unidade==='HAT'?' selected':'')+'>HAT (horas)</option>'+
     '<option value="DAT"'+(_mm&&_mm.unidade==='DAT'?' selected':'')+'>DAA (dias)</option>'+
     '</select></div>';
  /* A hora da LEITURA é dado de bancada: 24 e 26 HAT são leituras diferentes, e
     o carimbo do clima também sai por ela. O botão evita digitar no meio do
     ensaio; salvar uma leitura de hoje sem hora preenche sozinho (ver saveAvaliacao). */
  /* min-width: no celular a hora + "agora" não cabiam no terço da linha e o botão saía da tela */
  h+='<div class="se-field" style="min-width:170px"><label>Hora <span style="opacity:.6">da leitura</span></label>'+
     '<div style="display:flex;gap:6px"><input type="time" id="vHora" value="'+esc(av.hora||'')+'" style="flex:1;min-width:0">'+
     '<button type="button" class="btn-sm" onclick="_avHoraAgora()" title="Carimbar a hora deste momento">agora</button></div></div>';
  h+='</div>';
  h+='<div style="font-size:11px;color:var(--gp-text-3,#9a8);margin:-2px 0 8px">Só quando houver mais de uma leitura no mesmo dia (ex.: 1, 2, 4 e 24 HAT).</div>';
  /* §10 — leitura dupla: a escolha de quem está com a prancheta vem ANTES da grade,
     porque é ela que decide qual leitura a grade carrega. */
  try{ h+=avDuplaHtml(study, av); }catch(e){}
  h+='<div class="se-field"><label>Tipo de avaliação</label><select id="vTipo" onchange="_avTipoLeitura(this.value)"><option value="">—</option>';
  /* Bancada não tem stand, altura nem produção: no lab a lista fica só com o
     que uma leitura de bancada mede (o tipo já gravado continua visível). */
  var _tiposAv=TIPOS_AVALIACAO;
  /* E na Fitopatologia não há inseto para contar: "População de insetos" sai. */
  try{ if(isQuadraLab(curV)){ var _okAv=(estudoLabTipo(curV,study)==='Fitopatologia')?['Incidência','Severidade','Eficácia','Outro']:['Incidência','Severidade','População de insetos','Eficácia','Outro']; _tiposAv=TIPOS_AVALIACAO.filter(function(t){ return _okAv.indexOf(t)>=0 || t===av.tipo; }); } }catch(e){}
  /* Tipo que veio da planilha ("Severidade (%)") fora da lista: sem a opção, o
     campo abria em branco e corrigir uma nota apagava o tipo (27/12). */
  if(av.tipo && _tiposAv.indexOf(av.tipo)<0) _tiposAv=_tiposAv.concat([av.tipo]);
  _tiposAv.forEach(function(t){
    h+='<option value="'+esc(t)+'"'+(t===av.tipo?' selected':'')+'>'+esc(t)+'</option>';
  });
  h+='</select></div>';
  var _avDicas='';
  try{
    if(_avEhPrevia(study,av)) _avDicas+='<div class="av-previa-dica">Prévia: leitura antes da 1ª aplicação. É a base da comparação — sem % de controle nem letras de Tukey.</div>';
    else if(_avDiaAplicacaoSemHora(study,av)) _avDicas+='<div class="av-previa-dica aviso">Leitura no dia da 1ª aplicação. Se foi ANTES de pulverizar, escolha "Prévia" acima (ou preencha a hora): sem isso ela sai com % de controle e letras, como resultado.</div>';
  }catch(e){}
  if(bbchList){
    h+=bbchAvisoHtml(studyCultura(study,q));
    /* Nova, ou agendada pela agenda e ainda sem nenhum valor lançado. */
    var _avVazia=(aid==="__new__") || (av.auto && !Object.keys(av.notas||{}).some(function(r){ return Object.keys((av.notas||{})[r]||{}).length; }));
    var _sgV=(_avVazia&&!av.bbch)?bbchSugeridoQuadra(curV,study,av.data||todayISO(),bbchList):null;
    h+='<div class="se-field"><label>Estádio BBCH no momento</label><select id="vBBCH"'+(_sgV?' data-sugerido="'+esc(_sgV.code)+'"':'')+'><option value="">—</option>';
    /* Estádio gravado que não é da lista desta cultura continua escolhido: em branco, salvar apagava. */
    if(av.bbch && !bbchList.some(function(b){ return b.code===av.bbch; })) h+='<option value="'+esc(av.bbch)+'" selected>'+esc(av.bbch)+'</option>';
    bbchList.forEach(function(b){
      h+='<option value="'+esc(b.code)+'"'+(b.code===(av.bbch||(_sgV&&_sgV.code))?' selected':'')+'>'+esc(b.label)+(b.equiv?' ('+esc(b.equiv)+')':'')+'</option>';
    });
    h+='</select><div id="vBBCHSug" class="bbch-sug"'+(_sgV?'':' style="display:none"')+'>'+(_sgV?esc(_sgV.texto):'')+'</div></div>';
  }
  h+='</div></details>'+_avDicas;
  /* Ensaio em faixas: avisa AQUI, que é quando a informação serve — na hora de
     digitar. Dizer depois, na folha, é tarde: o campo já foi embora. */
  if(study.desenho==='faixas'){
    var _fx=null; try{ _fx=estudoTemReplicacao(study, av, (av.variaveis||[])[0]||''); }catch(e){}
    var _okFx=!!(_fx&&_fx.ok);
    h+='<div style="margin:0 0 10px;padding:9px 11px;border-radius:10px;font-size:12px;line-height:1.5;'+
       (_okFx?'background:var(--ag-ok-bg);border:1px solid var(--ag-ok-line,#245a36);color:var(--marca-tinta,#9fe0b6)':'background:var(--ag-warn-bg);border:1px solid var(--ag-warn-line,#6b531b);color:var(--ag-warn,#ffd98a)')+'">'+
       (_okFx?'✓ ':'⚠ ')+'<b>Ensaio em faixas.</b> Cada linha da grade é um <b>trecho</b> da faixa, não uma repetição solta. '+
       (_okFx
         ? ('Com '+_fx.blocos+' trechos preenchidos em todos os tratamentos, esta avaliação gera estatística (blocos por posição).')
         : ('Preencha os mesmos trechos em todas as faixas; até lá, a folha sai <b>sem p-valor</b>.'))+
       '</div>';
  }
  h+='<div id="avGridWrap"></div>';
  h+='<div class="se-field"><label>Observações / Resultados</label><textarea id="vObs" rows="4" placeholder="Dados coletados, notas de campo...">'+esc(av.obs||"")+'</textarea></div>';
  h+='</fieldset>';
  if(locked && finalizado){ h+='<p style="margin:8px 0 0;font-size:12px;color:var(--text-2,#9fb1a5)">Estudo finalizado: as avaliações ficam só para leitura. Para corrigir, reabra o estudo.</p><div class="se-actions"><button class="btn-cancel" onclick="closeEventEdit()">Fechar</button></div>'; }
  else if(locked){ h+='<div class="se-actions"><button class="btn-save" onclick="reabrirAvaliacao(\''+_jsArg(av.id)+'\')">Reabrir para editar</button><button class="btn-cancel" onclick="closeEventEdit()">Fechar</button></div>'; }
  else { h+='<div class="se-actions"><button class="btn-save" onclick="saveAvaliacao()">Salvar avaliação</button><button class="btn-cancel" onclick="closeEventEdit()">Cancelar</button></div>'; }

  document.getElementById("eePnl").innerHTML=h;
  _avDadosPinta();
  _avDobras={croqui:false,grade:!_avAuto.on||(window.innerWidth||0)>900};   /* no computador a grade fica à vista */
  renderAvGrid();
  if(_sigNova && !locked) _avSigBaseTela(av);
  if(typeof fpTopo==="function") fpTopo(document.getElementById("eeOvl"),"");
  window._avEditing=true; document.getElementById("eeOvl").classList.add("open");
  /* Quem chegou aqui por uma pendência já disse QUAL parcela quer. `avCroquiSelect`
     é o mesmo caminho do toque no croqui: posiciona o modo automático, rola até a
     célula e põe o foco nela. Reusar evita uma segunda regra de "ir para a parcela". */
  if(irParaParcela){ setTimeout(function(){ try{ avCroquiSelect(irParaParcela); }catch(e){} },40); }
}
