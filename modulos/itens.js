/* AGRACTA — ITENS, DOSES E AGROFIT
 *
 * Tirado do app.js na versão 485, sem mudar o corpo de nenhuma função.
 * Aqui mora o banco de itens da organização (produtos, doses, lotes e seus
 * eventos), com carimbos e lápides próprios no aparelho, o histórico de um
 * item entre ensaios, o catálogo do Agrofit no cadastro, a ligação de itens
 * já cadastrados ao Agrofit, a migração dos produtos digitados para o banco e
 * a ligação de um tratamento a um item, dose e lote.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só lê o localStorage (as lápides de
 * itens apagados); o resto do app.js é usado quando as funções são chamadas.
 */

/* ===================== BANCO DE ITENS E DOSES ====================================
   Até aqui o produto de um tratamento era uma STRING digitada. "Sankari", "sankari",
   "SANKARI 500 SC" e "Sankari (lote novo)" eram quatro produtos diferentes para o
   app, e nenhum deles se ligava a nada: nem ao registro, nem à bula, nem ao mesmo
   produto num outro ensaio. Comparar dois estudos exigia um humano lembrando que os
   dois textos eram a mesma coisa.

   O catálogo dá IDENTIDADE ao item. Cadastra-se uma vez — o item do cliente chega,
   entra aqui — e ele passa a ser selecionável em qualquer protocolo. Daí em diante,
   "onde mais este item foi testado" vira uma pergunta que o app pode responder.

   TRÊS COISAS SÃO DIFERENTES, e confundi-las é o erro que este módulo evita:

     ITEM   — a identidade. O que o produto É.
     DOSE   — quanto se pretende usar, PARA QUAL cultura e alvo. Uma dose solta
              ("1 L/ha") não significa nada: 1 L/ha em soja contra ferrugem e 1 L/ha
              em milho contra lagarta são duas informações, não uma.
     LOTE   — o material fisico recebido. Cada entrada, consumo, movimentacao,
              ajuste e descarte entra num livro-razão somente de acrescimo, com
              data, responsavel e documento. O protocolo pode apontar para o lote,
              sem transformar dose planejada em consumo fisico inventado.

   ONDE MORA: coleção GLOBAL, como LOCAIS e RZLIB — não pendurada numa quadra. Um item
   é da organização, não de um talhão. Entra em cloudState() pelo mesmo caminho, com
   mapa de timestamps para o merge e lápides para exclusão.

   O QUE ESTE MÓDULO NÃO FAZ: recomendar. Ele guarda o que a bula diz e o que o
   patrocinador mandou, com a origem à vista. Escolher a dose continua sendo do
   pesquisador, e dose fora da indicação registrada é permitida — com justificativa,
   porque ensaio experimental existe para isso. ================================== */

var ITENS_KEY='agracta-itens-v1', ITENSTS_KEY='agracta-itens-ts-v1', DELITENS_KEY='agracta-itens-del-v1';
var ITENS=null, ITENS_TS=null;
var _delItens=(function(){ try{ return JSON.parse(localStorage.getItem(DELITENS_KEY)||'{}')||{}; }catch(e){ return {}; } })();

/* Os tipos que um ensaio precisa distinguir. Não é taxonomia de gosto: o tipo muda o
   que a tela pede e o que o relatório imprime. */
var ITEM_TIPOS=[
  ['teste',      'Item-teste experimental'],
  ['referencia', 'Referência / produto registrado'],
  ['adjuvante',  'Adjuvante'],
  ['fertilizante','Fertilizante ou nutricional'],
  ['biologico',  'Agente biológico'],
  ['padrao',     'Padrão analítico'],
  ['veiculo',    'Veículo, controle ou outro componente']
];
var ITEM_SITUACOES=[
  ['registrado','Registrado'], ['experimental','Experimental'], ['ret','RET'],
  ['cancelado','Cancelado'], ['na','Não aplicável']
];
/* De onde a dose veio. É o campo mais importante da dose: um número sem origem não
   se defende numa auditoria, e "0,8 L/ha" da bula e "0,8 L/ha porque o patrocinador
   pediu" são registros diferentes. */
var DOSE_ORIGENS=[
  ['bula',        'Indicação registrada (bula)'],
  ['patrocinador','Do patrocinador'],
  ['experimental','Hipótese experimental'],
  ['historica',   'Usada em ensaio anterior'],
  ['manual',      'Informada manualmente']
];
function itemTipoRotulo(k){ var x=ITEM_TIPOS.filter(function(t){return t[0]===k;})[0]; return x?x[1]:(k||''); }
function doseOrigemRotulo(k){ var x=DOSE_ORIGENS.filter(function(t){return t[0]===k;})[0]; return x?x[1]:(k||''); }

function ensureItens(){
  if(!ITENS){ try{ ITENS=JSON.parse(localStorage.getItem(ITENS_KEY)||'{}')||{}; }catch(e){ ITENS={}; } }
  if(!ITENS_TS){ try{ ITENS_TS=JSON.parse(localStorage.getItem(ITENSTS_KEY)||'{}')||{}; }catch(e){ ITENS_TS={}; } }
  return ITENS;
}
function saveItens(){
  try{ localStorage.setItem(ITENS_KEY, JSON.stringify(ITENS||{})); }catch(e){ window._agractaLocalAtrasado=true; }
  try{ localStorage.setItem(ITENSTS_KEY, JSON.stringify(ITENS_TS||{})); }catch(e){ window._agractaLocalAtrasado=true; }
  try{ localStorage.setItem(DELITENS_KEY, JSON.stringify(_delItens||{})); }catch(e){ window._agractaLocalAtrasado=true; }
}
function _touchItem(id){ ensureItens(); ITENS_TS[id]=(typeof _agoraTS==='function'?_agoraTS(ITENS_TS[id]):Date.now()); saveItens(); }

/* Chave de comparação para achar duplicata. Sem isto o catálogo vira lista de
   sinônimos em dois meses e para de ser identidade — que é a única coisa que ele
   tinha para oferecer. */
function _itemChave(nome){
  return normStr(nome).replace(/[^a-z0-9]+/g,' ').trim();
}
/* Itens cujo nome bate com este, ignorando caixa, acento e pontuação. Não funde
   sozinho: apenas mostra, para a pessoa decidir. Fusão automática de cadastro é
   como se perde dado sem ninguém notar. */
function itemPossiveisDuplicatas(nome, exceto){
  ensureItens();
  var k=_itemChave(nome); if(!k) return [];
  return Object.keys(ITENS).filter(function(id){
    if(id===exceto || _delItens[id]) return false;
    var it=ITENS[id]||{};
    if(_itemChave(it.nome)===k) return true;
    return (it.sinonimos||[]).some(function(s){ return _itemChave(s)===k; });
  }).map(function(id){ return ITENS[id]; });
}

function itensLista(){
  ensureItens();
  return Object.keys(ITENS).filter(function(id){ return !_delItens[id]; })
    .map(function(id){ return ITENS[id]; })
    .sort(function(a,b){ return String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'); });
}
function itemPorId(id){ ensureItens(); return (id&&!_delItens[id])?(ITENS[id]||null):null; }

function itemNovo(dados){
  ensureItens();
  dados=dados||{};
  var nome=String(dados.nome||'').trim();
  if(!nome) return null;
  var id=(dados.id||('it'+uid().slice(1)));
  delete _delItens[id];
  ITENS[id]={
    id:id,
    nome:nome,
    codigo:String(dados.codigo||'').trim(),        /* codigo experimental do patrocinador */
    sinonimos:Array.isArray(dados.sinonimos)?dados.sinonimos.slice():[],
    tipo:(ITEM_TIPOS.some(function(t){return t[0]===dados.tipo;})?dados.tipo:'teste'),
    situacao:(ITEM_SITUACOES.some(function(t){return t[0]===dados.situacao;})?dados.situacao:'experimental'),
    titular:String(dados.titular||'').trim(),      /* cliente / patrocinador / fabricante */
    registro:String(dados.registro||'').trim(),
    formulacao:String(dados.formulacao||'').trim(),
    concentracao:String(dados.concentracao||'').trim(),
    ativos:String(dados.ativos||'').trim(),
    armazenamento:String(dados.armazenamento||'').trim(),
    obs:String(dados.obs||'').trim(),
    /* Código cego: em ensaio de patrocinador o executor não pode ver a identidade.
       Guardar o campo desde o começo é barato; retroencaixá-lo depois de o item
       aparecer em relatório e exportação é caro. */
    codigoCego:String(dados.codigoCego||'').trim(),
    doses:Array.isArray(dados.doses)?dados.doses.slice():[],
    lotes:Array.isArray(dados.lotes)?dados.lotes.slice():[],
    /* Vínculos históricos preservam a identidade de estudos já assinados sem
       escrever dentro deles. É a conciliação auditável, externa ao registro
       congelado, que permite a matriz enxergar o passado. */
    vinculosHistoricos:Array.isArray(dados.vinculosHistoricos)?dados.vinculosHistoricos.slice():[],
    criadoEm:Date.now(),
    criadoPor:(typeof _currentUserName==='function'?(_currentUserName()||''):'')
  };
  _touchItem(id);
  try{ if(typeof save==='function') save(); }catch(e){}
  return ITENS[id];
}
function itemAtualizar(id, patch){
  var it=itemPorId(id); if(!it) return null;
  if(Object.prototype.hasOwnProperty.call(patch||{},'nome') && !String(patch.nome||'').trim()) return null;
  for(var k in patch){
    if(Object.prototype.hasOwnProperty.call(patch,k) && ['id','doses','lotes','vinculosHistoricos','criadoEm','criadoPor'].indexOf(k)<0) it[k]=patch[k];
  }
  it.revisadoEm=Date.now();
  _touchItem(id);
  try{ if(typeof save==='function') save(); }catch(e){}
  return it;
}
/* Exclusão por lápide, como quadras e locais: sem isso um aparelho que sincroniza
   depois ressuscita o item apagado. */
function itemExcluir(id){
  if(!itemPorId(id)) return false;
  _delItens[id]=(typeof _agoraTS==='function'?_agoraTS(ITENS_TS&&ITENS_TS[id]):Date.now());
  saveItens();
  try{ if(typeof save==='function') save(); }catch(e){}
  return true;
}

/* ---- Doses ----
   A dose PERTENCE ao item e é qualificada por cultura e alvo. "0,8 L/ha" sozinho não
   é informação: precisa dizer em quê e contra o quê. Tudo o mais é opcional — um
   cadastro que exige doze campos por dose não é preenchido, e aí o pesquisador volta
   a digitar o nome do produto à mão, que é exatamente o que o catálogo veio acabar. */
function itemDoses(id){ var it=itemPorId(id); return it?(it.doses||(it.doses=[])):[]; }

function itemDoseAdicionar(id, d){
  var it=itemPorId(id); if(!it) return null;
  if(!Array.isArray(it.doses)) it.doses=[];
  d=d||{};
  var valor=(d.valor===''||d.valor==null)?null:Number((typeof d.valor==='number'?String(d.valor):_numMilhar(d.valor)).replace(',','.'));
  var valorMax=(d.valorMax===''||d.valorMax==null)?null:Number((typeof d.valorMax==='number'?String(d.valorMax):_numMilhar(d.valorMax)).replace(',','.'));
  var aplicacoesMax=(d.aplicacoesMax===''||d.aplicacoesMax==null)?null:Number(d.aplicacoesMax);
  var intervaloDias=(d.intervaloDias===''||d.intervaloDias==null)?null:Number(d.intervaloDias);
  var unidade=String(d.unidade||'L/ha').trim(); if(unidade==='%') unidade='% v/v';
  if(!(valor>0) || !isFinite(valor)) return {erro:'Informe uma dose numérica maior que zero.'};
  if(valorMax!=null && (!isFinite(valorMax) || valorMax<valor)) return {erro:'O fim da faixa deve ser um número igual ou maior que a dose inicial.'};
  if(aplicacoesMax!=null && (!isFinite(aplicacoesMax) || aplicacoesMax<1 || Math.floor(aplicacoesMax)!==aplicacoesMax)) return {erro:'O número máximo de aplicações deve ser um inteiro maior que zero.'};
  if(intervaloDias!=null && (!isFinite(intervaloDias) || intervaloDias<0 || Math.floor(intervaloDias)!==intervaloDias)) return {erro:'O intervalo deve ser um número inteiro não negativo.'};
  if(window.DoseCore&&DoseCore.UNIDADES&&!DoseCore.UNIDADES[unidade]) return {erro:'Escolha uma unidade de dose válida.'};
  var dose={
    id:('ds'+uid().slice(1)),
    cultura:String(d.cultura||'').trim(),
    alvo:String(d.alvo||'').trim(),
    valor:valor,
    valorMax:valorMax,
    unidade:unidade,
    volumeCalda:String(d.volumeCalda||'').trim(),
    modalidade:String(d.modalidade||'').trim(),
    aplicacoesMax:aplicacoesMax,
    intervaloDias:intervaloDias,
    epoca:String(d.epoca||'').trim(),
    restricoes:String(d.restricoes||'').trim(),
    origem:(DOSE_ORIGENS.some(function(o){return o[0]===d.origem;})?d.origem:'manual'),
    documento:String(d.documento||'').trim(),      /* bula, ficha tecnica, e-mail do cliente */
    pagina:String(d.pagina||'').trim(),
    consultadoEm:String(d.consultadoEm||'').trim(),
    situacao:'ativa',
    criadaEm:Date.now()
  };
  it.doses.push(dose);
  _touchItem(id);
  try{ if(typeof save==='function') save(); }catch(e){}
  return dose;
}
/* Dose não se apaga: ela some da escolha mas continua existindo, porque um protocolo
   antigo pode tê-la usado e o registro daquele ensaio não pode ficar apontando para
   o nada. */
function itemDoseAposentar(id, doseId){
  var d=(itemDoses(id)||[]).filter(function(x){ return x.id===doseId; })[0];
  if(!d) return false;
  d.situacao='substituida';
  d.aposentadaEm=Date.now();
  _touchItem(id);
  try{ if(typeof save==='function') save(); }catch(e){}
  return true;
}

/* Doses que servem para ESTA cultura e ESTE alvo. Dose sem cultura declarada serve
   para qualquer uma — é o caso do adjuvante, que não é específico. */
/* Cultura da dose e cultura do estudo são DOIS campos de texto livre, escritos
   em momentos diferentes por pessoas diferentes. Comparar as duas letra a letra
   escondia a dose certa em silêncio: uma dose cadastrada para "Soja" não
   aparecia num estudo cadastrado como "Soybean" — e a pessoa concluía que nunca
   tinha cadastrado a dose.
   Esconder o que existe é pior que apontar o que não existe: o segundo se
   discute, o primeiro não se percebe. */
function _mesmaCultura(a, b){
  var na=normStr(a||''), nb=normStr(b||'');
  if(!na || !nb) return true;              /* sem declaração, serve para qualquer */
  if(na===nb) return true;
  var B=(typeof window!=='undefined')?window.BBCHCore:(typeof BBCHCore!=='undefined'?BBCHCore:null);
  if(!B || !B.canonica) return false;
  var ca=B.canonica(a), cb=B.canonica(b);
  /* Só quando AS DUAS resolvem. Se uma delas é cultura fora do vocabulário, a
     comparação volta a ser literal — assim uma dose cadastrada para cultura
     exótica não deixa de casar consigo mesma. */
  return !!(ca && cb && ca===cb);
}
function itemDosesPara(id, cultura, alvo){
  var a=normStr(alvo||'');
  return (itemDoses(id)||[]).filter(function(d){
    if(d.situacao!=='ativa') return false;
    if(!_mesmaCultura(d.cultura, cultura)) return false;
    /* O ALVO não passa por vocabulário: são nomes científicos de praga e doença,
       e não existe tabela canônica deles aqui. Inventar equivalência entre
       "Euschistus heros" e outra coisa seria adivinhar. Fica na comparação
       literal, sem acento e sem caixa. */
    if(d.alvo && a && normStr(d.alvo)!==a) return false;
    return true;
  });
}
/* Como a dose se lê numa linha. É este texto que vai para o seletor do protocolo. */
function doseTexto(d){
  if(!d) return '';
  function n(v){ return (v==null||!isFinite(v))?'':String(v).replace('.',','); }
  var faixa=n(d.valor)+((d.valorMax!=null&&isFinite(d.valorMax)&&d.valorMax!==d.valor)?('–'+n(d.valorMax)):'');
  var p=[];
  if(d.cultura) p.push(d.cultura);
  if(d.alvo) p.push(d.alvo);
  p.push(faixa+(d.unidade?(' '+d.unidade):''));
  return p.join(' · ');
}

/* ---- Lotes e cadeia de custodia ----
   O saldo nunca e digitado por cima. Ele e a soma de eventos imutaveis pelo app;
   quando houve erro, registra-se um AJUSTE com justificativa. Isso deixa a trilha
   entendivel numa auditoria e impede que uma edicao silenciosa apague o caminho do
   material entre recebimento, armazenamento e ensaio. */
var LOTE_EVENTOS=['recebimento','entrada','movimentacao','consumo','ajuste','descarte','devolucao'];
function itemLotes(id){
  var it=itemPorId(id); if(!it) return [];
  if(!Array.isArray(it.lotes)) it.lotes=[];
  return it.lotes;
}
function itemLotePorId(itemId,loteId){
  return itemLotes(itemId).filter(function(l){ return l&&l.id===loteId; })[0]||null;
}
function _itemNumero(v){
  if(v===''||v==null) return null;
  var n=(typeof v==='number')?v:Number(_numMilhar(v).replace(',','.')); /* "1.500 mL" é mil e quinhentos */
  return isFinite(n)?n:null;
}
function _loteImpacto(tipo,q){
  if(tipo==='recebimento'||tipo==='entrada') return q;
  if(tipo==='consumo'||tipo==='descarte'||tipo==='devolucao') return -q;
  if(tipo==='ajuste') return q;
  return 0;
}
function itemLoteSaldo(lote){
  if(!lote) return 0;
  var saldo=(lote.eventos||[]).reduce(function(s,e){
    if(!e) return s;
    var n=_itemNumero(e.impacto);
    if(n==null){
      var q=_itemNumero(e.quantidade)||0;
      n=_loteImpacto(e.tipo,q);
    }
    return s+n;
  },0);
  return Math.round(saldo*1000000)/1000000;
}
function itemLotesAtivos(itemId){
  return itemLotes(itemId).filter(function(l){ return l&&l.situacao!=='encerrado'&&itemLoteSaldo(l)>0; });
}
function _loteEventoMontar(lote,d){
  d=d||{};
  var tipo=String(d.tipo||'').trim();
  if(LOTE_EVENTOS.indexOf(tipo)<0) return {erro:'Tipo de movimentação inválido.'};
  var q=_itemNumero(d.quantidade);
  if(tipo==='ajuste'){
    if(q==null||q===0) return {erro:'O ajuste precisa informar uma quantidade diferente de zero.'};
    if(!String(d.obs||'').trim()) return {erro:'Explique o motivo do ajuste; ele não pode alterar o saldo em silêncio.'};
  }else if(!(q>0)) return {erro:'Informe uma quantidade maior que zero.'};
  var unidade=String(d.unidade||lote.unidade||'').trim();
  if(!unidade) return {erro:'Informe a unidade do lote.'};
  if(lote.unidade && normStr(unidade)!==normStr(lote.unidade)) return {erro:'A movimentação deve usar a mesma unidade do lote ('+lote.unidade+').'};
  var impacto=_loteImpacto(tipo,q);
  var saldo=itemLoteSaldo(lote)+impacto;
  if(saldo < -0.0000001) return {erro:'Saldo insuficiente: este evento deixaria o lote negativo.'};
  return {evento:{
    id:'ev'+uid().slice(1), tipo:tipo, em:String(d.em||(typeof todayISO==="function"?todayISO():new Date().toISOString().slice(0,10))),
    quantidade:q, unidade:unidade, impacto:impacto,
    origem:String(d.origem||'').trim(), destino:String(d.destino||'').trim(),
    estudoId:String(d.estudoId||'').trim(), tratamentoId:String(d.tratamentoId||'').trim(),
    /* Um consumo que não sabe de que aplicação saiu é meia trilha: o inventário
       fecha, mas "onde este material foi parar" volta a depender de memória
       humana. A aplicação e o componente vão gravados no evento. */
    aplicacaoId:String(d.aplicacaoId||'').trim(), componenteId:String(d.componenteId||'').trim(),
    origemRegistro:String(d.origemRegistro||'manual').trim(),
    documento:String(d.documento||'').trim(), responsavel:String(d.responsavel||
      (typeof _currentUserName==='function'?(_currentUserName()||''):'')).trim(),
    obs:String(d.obs||'').trim(), registradoEm:Date.now(), saldoApos:Math.max(0,Math.round(saldo*1000000)/1000000)
  }};
}
function itemLoteNovo(itemId,d){
  var it=itemPorId(itemId); if(!it) return {erro:'Item não encontrado.'};
  d=d||{};
  var codigo=String(d.codigo||'').trim(), unidade=String(d.unidade||'').trim();
  var q=_itemNumero(d.quantidade);
  if(!codigo) return {erro:'Informe o código do lote.'};
  if(itemLotes(itemId).some(function(l){ return normStr(l.codigo)===normStr(codigo); })) return {erro:'Já existe um lote com esse código neste item.'};
  if(!(q>0)) return {erro:'Informe a quantidade recebida, maior que zero.'};
  if(!unidade) return {erro:'Informe a unidade física do lote.'};
  var lote={
    id:'lt'+uid().slice(1), codigo:codigo, recebidoEm:String(d.recebidoEm||(typeof todayISO==="function"?todayISO():new Date().toISOString().slice(0,10))),
    quantidadeInicial:q, unidade:unidade, validade:String(d.validade||'').trim(),
    fabricante:String(d.fabricante||'').trim(), fornecedor:String(d.fornecedor||'').trim(),
    documento:String(d.documento||'').trim(), armazenamento:String(d.armazenamento||it.armazenamento||'').trim(),
    responsavel:String(d.responsavel||(typeof _currentUserName==='function'?(_currentUserName()||''):'')).trim(),
    situacao:'ativo', obs:String(d.obs||'').trim(), criadoEm:Date.now(), eventos:[]
  };
  var montado=_loteEventoMontar(lote,{tipo:'recebimento',quantidade:q,unidade:unidade,em:lote.recebidoEm,
    origem:lote.fornecedor,documento:lote.documento,responsavel:lote.responsavel,obs:lote.obs});
  if(montado.erro) return montado;
  lote.eventos.push(montado.evento); itemLotes(itemId).push(lote); _touchItem(itemId);
  try{ if(typeof save==='function') save(); }catch(e){}
  return lote;
}
function itemLoteEvento(itemId,loteId,d){
  var lote=itemLotePorId(itemId,loteId); if(!lote) return {erro:'Lote não encontrado.'};
  if(lote.situacao==='encerrado') return {erro:'Este lote está encerrado.'};
  if(!Array.isArray(lote.eventos)) lote.eventos=[];
  var r=_loteEventoMontar(lote,d); if(r.erro) return r;
  lote.eventos.push(r.evento);
  lote.situacao=(r.evento.saldoApos<=0)?'esgotado':'ativo';
  lote.revisadoEm=Date.now(); _touchItem(itemId);
  try{ if(typeof save==='function') save(); }catch(e){}
  return {evento:r.evento,saldo:r.evento.saldoApos,lote:lote};
}

/* Conciliação de estudo finalizado: o tratamento assinado fica byte por byte como
   estava. A confirmação vive no item, com referência suficiente para voltar à
   origem. Repetir a mesma migração não cria uma segunda ocorrência. */
function itemVinculosHistoricos(itemId){
  var it=itemPorId(itemId); if(!it) return [];
  if(!Array.isArray(it.vinculosHistoricos)) it.vinculosHistoricos=[];
  return it.vinculosHistoricos;
}
function _vinculoHistoricoChave(v){ return [v.qid,v.estudoId,v.tratamentoId,v.componenteId||''].join('|'); }
function itemVincularHistorico(itemId,d){
  var it=itemPorId(itemId); if(!it) return {erro:'Item não encontrado.'};
  d=d||{};
  if(!d.qid||!d.estudoId||!d.tratamentoId) return {erro:'O vínculo histórico precisa apontar para quadra, estudo e tratamento.'};
  var vs=itemVinculosHistoricos(itemId), chave=_vinculoHistoricoChave(d);
  var existe=vs.filter(function(v){ return _vinculoHistoricoChave(v)===chave; })[0];
  if(existe) return {vinculo:existe,criado:false};
  var v={id:'vh'+uid().slice(1),qid:String(d.qid),quadra:String(d.quadra||d.qid),
    estudoId:String(d.estudoId),estudo:String(d.estudo||d.estudoId),tratamentoId:String(d.tratamentoId),
    componenteId:String(d.componenteId||''),produtoOriginal:String(d.produtoOriginal||''),
    dose:String(d.dose||''),cultura:String(d.cultura||''),origem:String(d.origem||'historica'),
    finalizado:true,confirmadoEm:Date.now(),confirmadoPor:String(d.confirmadoPor||
      (typeof _currentUserName==='function'?(_currentUserName()||''):'')).trim()};
  vs.push(v); _touchItem(itemId);
  try{ if(typeof save==='function') save(); }catch(e){}
  return {vinculo:v,criado:true};
}
function itemHistoricoJaVinculado(qid,estudoId,tratamentoId,componenteId){
  ensureItens(); var chave=[qid,estudoId,tratamentoId,componenteId||''].join('|'), achou=false;
  Object.keys(ITENS||{}).some(function(id){
    if(_delItens[id]) return false;
    achou=(ITENS[id].vinculosHistoricos||[]).some(function(v){ return _vinculoHistoricoChave(v)===chave; });
    return achou;
  });
  return achou;
}


/* ---- Tratamento como RECEITA (compositor) ----
   Um tratamento raramente é um produto só: "Produto A + adjuvante" é o caso comum, e
   programa sequencial é o caso difícil. Até aqui isso morava numa string —
   "Sankari + Silwet" — que o motor de calda sabia partir, mas que nada mais entendia:
   o catálogo não via dois itens, a estatística não via dois componentes, e "onde este
   adjuvante foi usado" não tinha resposta.

   t.componentes[] é a receita estruturada. t.produto e t.dose continuam existindo e
   continuam mandando quando não há componentes — de novo, migrar sem migração.

   A TESTEMUNHA NÃO É UM ITEM. Cadastrar "testemunha" como produto no banco seria
   inventar um produto que não existe, e ele apareceria em "onde foi usado" como se
   alguém o tivesse aplicado. Ela continua sendo o que sempre foi: uma marca no
   tratamento. */

function tratComponentes(t){
  if(!t) return [];
  if(!Array.isArray(t.componentes)) t.componentes=[];
  return t.componentes;
}
function tratTemReceita(t){ return tratComponentes(t).length>0; }

function tratCompAdicionar(t, itemId, valor, unidade, doseId){
  if(!t) return null;
  var it=itemPorId(itemId);
  var c={
    id:('cp'+uid().slice(1)),
    itemId:(it?it.id:null),
    nome:(it?(it.nome||''):String(itemId||'').trim()),   /* texto livre continua aceito */
    valor:(valor===''||valor==null)?null:Number((typeof valor==='number'?String(valor):_numMilhar(valor)).replace(',','.')),
    unidade:String(unidade||'L/ha').trim(),
    doseRef:null
  };
  if(it && doseId){
    var d=(itemDoses(it.id)||[]).filter(function(x){ return x.id===doseId; })[0];
    if(d){
      c.valor=(d.valor!=null?d.valor:c.valor);
      c.unidade=(d.unidade||c.unidade);
      /* Mesmo congelamento da dose do tratamento: cópia, não referência. */
      c.doseRef={itemId:it.id, doseId:d.id, cultura:d.cultura, alvo:d.alvo,
                 valor:d.valor, valorMax:d.valorMax, unidade:d.unidade,
                 origem:d.origem, documento:d.documento, congeladoEm:Date.now()};
    }
  }
  tratComponentes(t).push(c);
  _tratSincronizaTexto(t);
  return c;
}
function tratCompRemover(t, compId){
  var cs=tratComponentes(t);
  var i=cs.map(function(c){return c.id;}).indexOf(compId);
  if(i<0) return false;
  cs.splice(i,1);
  _tratSincronizaTexto(t);
  return true;
}
/* O motor de calda (BioCalculoCampo.parseComponents) lê t.produto e t.dose como
   texto. Manter os dois em dia com a receita é o que permite a receita existir sem
   reescrever o motor — e sem que a tela e o cálculo discordem. */
function _tratSincronizaTexto(t){
  var cs=tratComponentes(t);
  if(!cs.length) return;
  t.produto=cs.map(function(c){ return c.nome||''; }).filter(Boolean).join(' + ');
  t.dose=cs.map(function(c){
    return (c.valor!=null?String(c.valor).replace('.',','):'')+(c.unidade?(' '+c.unidade):'');
  }).join(' + ');
}

/* ---- Escada de doses ----
   Ensaio de dose-resposta é quatro tratamentos que só diferem no multiplicador. Fazer
   as quatro contas à mão é onde se erra uma. */
function tratEscadaCriar(study, itemId, doseRef, unidade, multiplos, opts){
  var D=(typeof window!=='undefined')?window.DoseCore:null;
  if(!D) return {erro:'O motor de doses não carregou. Recarregue o app.'};
  if(!study) return {erro:'Sem estudo.'};
  opts=opts||{};
  var e=D.escada(doseRef, unidade, multiplos);
  if(e.erro) return e;
  var it=itemPorId(itemId);
  if(!it) return {erro:'Escolha um item do banco para montar a escada.'};

  if(!Array.isArray(study.tratamentos)) study.tratamentos=[];
  var criados=[];
  /* A testemunha entra PRIMEIRO e sem dose: ela é o zero da escada, e um ensaio de
     dose-resposta sem o zero não tem de onde partir. */
  if(opts.comTestemunha && !(study.tratamentos||[]).some(function(t){ return t.testemunha; })){
    var t0={id:_tratProximoId(study), produto:'Testemunha', dose:'0', testemunha:true, obs:''};
    study.tratamentos.push(t0); criados.push(t0);
  }
  e.degraus.forEach(function(g){
    var t={id:_tratProximoId(study), produto:'', dose:'', obs:'', componentes:[]};
    study.tratamentos.push(t);
    tratCompAdicionar(t, it.id, g.valor, g.unidade, null);
    t.escada={referencia:e.referencia, multiplo:g.multiplo, unidade:g.unidade, itemId:it.id};
    criados.push(t);
  });
  return {criados:criados, degraus:e.degraus};
}
/* T1, T2, T3… sem repetir o que já existe. */
function _tratProximoId(study){
  var usados={}; (study.tratamentos||[]).forEach(function(t){ if(t&&t.id) usados[String(t.id).toUpperCase()]=1; });
  for(var i=1;i<200;i++){ var c='T'+i; if(!usados[c]) return c; }
  return 'T'+((study.tratamentos||[]).length+1);
}

/* Equivalente em i.a. de um tratamento, quando o item declara concentração. Duas
   formulações a 1 L/ha não são a mesma dose se uma tem 250 g/L e a outra 500. */
/* Equivalente em i.a. do tratamento — UM POR ATIVO.
   Antes esta função pegava a PRIMEIRA concentração que achasse no texto. Num
   produto de dois ativos (2,4-D 406 g/L + picloram 103,6 g/L) ela devolvia 406 e
   calava sobre o resto: um número certo apresentado como se fosse a história
   inteira. Enquanto a concentração era digitada à mão isso era raro; com o
   catálogo do Agrofit, onde todo registro traz os ativos com a concentração
   embutida, passa a ser o caso comum.

   NÃO SE SOMA os ativos: gramas de 2,4-D e gramas de picloram não são a mesma
   grandeza, e um total único faria parecer que são. Sai uma linha por ativo. */
function tratEquivalenteIA(t, study){
  var D=(typeof window!=='undefined')?window.DoseCore:null;
  if(!D || !D.equivalentesIA) return null;
  var it=tratItem(t); if(!it || !it.concentracao) return null;
  /* A dose lida como foi ESCRITA, pelo mesmo núcleo da calculadora. _calcDoseUnit()
     mandava "0,5% v/v" e dose sem unidade para L/ha, e o "Equivalente" exibido saía
     na grandeza errada. % da calda não é dose por área (depende do volume) e dose
     sem unidade, num estudo que não declarou nenhuma, não tem conta: não se mostra. */
  var BC=(typeof window!=='undefined')?window.BioCalculoCampo:null, v, u;
  if(BC && BC.parseDose){
    var dd=BC.parseDose(t.dose, study?doseUnidadeDeclarada(study):'');
    if(!dd || dd.erro || doseUnidades().indexOf(dd.unidade)<0) return null;
    v=dd.valor; u=dd.unidade;
  } else { v=_calcNum(t.dose); u=_calcDoseUnit(t.dose); }
  if(!(v>0)) return null;
  var r=D.equivalentesIA(v, u, it.concentracao);
  return (r&&!r.erro&&r.itens&&r.itens.length)?r:null;
}
/* Uma linha por ativo, nomeando cada um quando o texto trouxe o nome. Produto de
   ativo único continua saindo exatamente como saía antes. */
/* ======================================================= HISTÓRICO ENTRE ENSAIOS
   "Eu já usei isto?" é a pergunta que quem monta um tratamento faz de cabeça,
   e o Agracta já tinha a resposta guardada — espalhada por um estudo de cada
   vez. Este bloco liga o índice de vendor/historico-core.js à tela.

   O QUE ELE DIZ: em quantos ensaios seus o ativo entrou, em que culturas,
   contra que alvos e em que doses. Com link para abrir cada um.

   O QUE ELE NUNCA DIZ: se funcionou. Ensaios diferentes têm delineamento,
   pressão de praga, ano e local diferentes; uma eficácia média entre eles
   seria um número que não corresponde a experimento nenhum. Quem quiser
   comparar abre os dois ensaios — e aí está comparando de olho aberto.

   Ver as quatro regras escritas em vendor/historico-core.js. */

/* O texto de ativos de um tratamento, na ordem em que a identidade é confiável:
   a receita estruturada manda, depois o item ligado, depois o campo livre. Nome
   comercial entra só como último recurso, e o motor marca que não resolveu. */
function _histIaDoTrat(t){
  if(!t) return '';
  var partes=[];
  try{
    tratComponentes(t).forEach(function(c){
      var it=c&&c.itemId?itemPorId(c.itemId):null;
      var a=(it&&it.ativos)||(c&&c.nome)||'';
      if(String(a).trim()) partes.push(String(a).trim());
    });
  }catch(e){}
  if(partes.length) return partes.join(' + ');
  try{ var it2=tratItem(t); if(it2&&String(it2.ativos||'').trim()) return String(it2.ativos).trim(); }catch(e){}
  var livre=String((t.ingredienteAtivo||t.ia||'')).trim();
  if(livre) return livre;
  return String(t.produto||'').trim();
}

/* Achata data{} no formato que o motor espera. A cultura do estudo herda a da
   quadra quando não foi declarada — é a mesma regra que a figura já usa. */
function _histAcervo(){
  var out=[];
  try{
    Object.keys(data||{}).forEach(function(qid){
      var q=data[qid]; if(!q||!Array.isArray(q.estudos)) return;
      q.estudos.forEach(function(st){
        if(!st||!st.id) return;
        out.push({
          qid:qid, sid:st.id, codigo:st.codigo||st.id,
          cultura:studyCultura(st,q), alvo:String(st.alvo||'').trim(),
          tipoEstudo:String(st.tipoEstudo||'').trim(),
          dataInicio:String(st.dataInicio||''),
          finalizado:estudoFinalizado(st),
          tratamentos:(st.tratamentos||[]).map(function(t){
            return { id:(t&&t.id)||'', produto:(t&&t.produto)||'', ia:_histIaDoTrat(t),
                     dose:(t&&t.dose)||'', testemunha:!!(t&&t.testemunha) };
          })
        });
      });
    });
  }catch(e){}
  return out;
}

/* O índice é caro o bastante para não refazer a cada tecla e barato o bastante
   para não virar cache eterno. O selo muda quando um estudo entra, sai ou é
   gravado — que é exatamente quando o histórico deixa de valer. */
var _histCache={selo:'', indice:null};
function _histSelo(){
  var n=0, ts=0;
  try{
    Object.keys(data||{}).forEach(function(qid){
      var q=data[qid]; if(!q||!Array.isArray(q.estudos)) return;
      q.estudos.forEach(function(st){ if(!st) return; n++; if(st._ts>ts) ts=st._ts; });
    });
  }catch(e){}
  return n+'|'+ts;
}
function _histDeps(){
  return { AtivosEN:(typeof window!=='undefined'?window.AtivosEN:null),
           DoseCore:(typeof window!=='undefined'?window.DoseCore:null) };
}
function _histIndice(){
  var H=(typeof window!=='undefined')?window.HistoricoCore:null;
  if(!H) return null;
  var selo=_histSelo();
  if(_histCache.indice && _histCache.selo===selo) return _histCache.indice;
  _histCache={selo:selo, indice:H.indexar(_histAcervo(), _histDeps())};
  return _histCache.indice;
}
function _histInvalida(){ _histCache={selo:'', indice:null}; }

/* Os ativos que este tratamento traz, já separados. Sem DoseCore, o texto
   inteiro conta como um nome só — o motor avisa isso em `resolvido`. */
function _histNomesDoTrat(t){
  var txt=_histIaDoTrat(t); if(!txt) return [];
  var D=(typeof window!=='undefined')?window.DoseCore:null;
  var nomes=[];
  if(D&&D.ativosDe){
    try{ (D.ativosDe(txt)||[]).forEach(function(a){ if(a&&String(a.ia||'').trim()) nomes.push(String(a.ia).trim()); }); }catch(e){}
  }
  if(!nomes.length) nomes=[txt];
  var visto={}, out=[];
  nomes.forEach(function(n){ var k=n.toLowerCase(); if(visto[k])return; visto[k]=1; out.push(n); });
  return out;
}

/* Qual ensaio está aberto agora — para ele não ser histórico de si mesmo. */
function _histSidAtual(){
  try{ if(typeof workingStudy!=='undefined' && workingStudy && workingStudy.id) return workingStudy.id; }catch(e){}
  return '';
}

var _histAbertos={};
function histToggle(chave){
  try{ if(document.getElementById('sePnl')) _seSyncTudo(); }catch(e){}
  _histAbertos[chave]=!_histAbertos[chave];
  try{ renderStudyEditModal(); }catch(e){}
}

/* A linha discreta abaixo do tratamento. Devolve '' quando não há histórico:
   "nenhum registro anterior" em todo tratamento novo ocupa espaço para não
   informar nada. */
function histTratHtml(t, cultura){
  var H=(typeof window!=='undefined')?window.HistoricoCore:null;
  if(!H||!t||t.testemunha) return '';
  var idx=_histIndice(); if(!idx) return '';
  var deps=_histDeps(), sid=_histSidAtual(), h='';
  _histNomesDoTrat(t).forEach(function(nome){
    var r=null;
    try{ r=H.consultar(idx, nome, {excluirSid:sid, cultura:cultura}, deps); }catch(e){ r=null; }
    if(!r) return;
    var frase=H.resumo(r);
    if(!frase) return;
    var aberto=!!_histAbertos[r.chave];
    h+='<div class="e-hint" style="margin:2px 0 0">'+
       'Já usado — <b>'+esc(r.rotulo)+'</b>: '+esc(frase)+
       ' <a href="javascript:void(0)" onclick="histToggle(\''+_jsArg(r.chave)+'\')" style="color:var(--marca-tinta,#8fbf8f)">'+
       (aberto?'ocultar':'ver os ensaios')+'</a>';
    if(!r.resolvido){
      /* Nome que a tabela ISO não conhece casou por texto literal. Dizer isso é
         a diferença entre "não achei mais nada" e "não sei procurar direito". */
      h+='<br><span style="color:var(--ag-warn,#fbbf24)">Achado pelo nome escrito: fora da tabela de nomes ISO, outra grafia escapa.</span>';
    }
    if(r.naCultura===0 && cultura){
      h+='<br><span style="color:var(--gp-text-3,#9fb1a5)">Nunca usado em '+esc(cultura)+'.</span>';
    }
    h+=' <button type="button" class="btn-sm" data-ag-conhecimento-busca="'+esc(r.rotulo)+'">Consultar resultados</button>';
    if(aberto) h+=_histListaHtml(r);
    h+='</div>';
  });
  return h;
}

/* AAAA-MM-DD em DD/MM/AAAA, sem passar por new Date(): data pura interpretada
   como UTC volta um dia atrás em fuso negativo, e o Brasil inteiro está em um. */
function _histData(iso){
  var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso||''));
  return m ? (m[3]+'/'+m[2]+'/'+m[1]) : String(iso||'');
}

function _histListaHtml(r){
  var h='<div style="border-left:2px solid var(--border);margin:5px 0 2px;padding:2px 0 2px 8px">';
  r.ensaios.forEach(function(e){
    var p=[];
    if(e.cultura) p.push(esc(e.cultura));
    if(e.alvo) p.push(esc(e.alvo));
    if(e.doses.length) p.push(esc(e.doses.join(' · ')));
    if(e.dataInicio) p.push(esc(_histData(e.dataInicio)));
    else p.push('<span style="color:var(--gp-text-3,#9fb1a5)">sem data de início</span>');
    h+='<div style="margin:2px 0">'+
       '<a href="javascript:void(0)" onclick="openStudyDetail(\''+_jsArg(e.qid)+'\',\''+_jsArg(e.sid)+'\')" style="color:var(--marca-tinta,#8fbf8f);font-weight:700">'+
       esc(e.codigo||e.sid)+'</a>'+
       (e.finalizado?' <span style="color:var(--gp-text-3,#9fb1a5)">· finalizado</span>':'')+
       ' <span style="color:var(--gp-text-3,#9fb1a5)">'+p.join(' · ')+'</span></div>';
  });
  /* O que este painel deliberadamente NÃO mostra: resultado. Ver regra 1. */
  h+='<div style="color:var(--gp-text-3,#9fb1a5);font-size:10.5px;margin-top:4px">Abra um ensaio para ver o resultado dele. O Agracta não combina resultados de ensaios diferentes.</div>';
  h+='</div>';
  return h;
}

/* O histórico do lote mostrava o id interno do estudo (rodada 22/12). */
function _loteEstudoCodigo(id){
  try{ var d=(typeof data!=='undefined'&&data)||{}; for(var q in d){ var ests=(d[q]&&d[q].estudos)||[]; for(var i=0;i<ests.length;i++) if(ests[i]&&ests[i].id===id) return ests[i].codigo||id; } }catch(e){}
  return id;
}
function tratEquivalenteIATexto(r){
  var D=(typeof window!=='undefined')?window.DoseCore:null;
  if(!r||!r.itens||!r.itens.length) return '';
  function n(v){ return D?D.formatar(v,''):String(v); }
  if(r.itens.length===1 && !r.itens[0].ia) return n(r.itens[0].valor)+' g i.a./ha';
  return r.itens.map(function(i){
    return (i.ia?(i.ia+' '):'')+n(i.valor)+' g i.a./ha';
  }).join(' + ');
}


/* ---- Migração: os estudos existentes não são recriados ----
   Trinta e tantos estudos já existem com o produto digitado à mão. Recriá-los para
   "modernizar" seria destruir dado real; deixá-los de fora seria fazer o relatório
   Item × Dose nascer vazio, porque o vínculo só existiria nos ensaios novos.

   Então: o Agracta VARRE o que foi digitado, agrupa os nomes iguais e PROPÕE ligar.
   Quem liga é a pessoa. Ligar sozinho seria adivinhar que "Sankari" e "Sankari 500"
   são o mesmo produto — e às vezes não são, porque uma formulação nova entra com o
   mesmo nome de campo.

   ESTUDO FINALIZADO NÃO SE TOCA. Ele foi congelado com assinatura e data; a
   identidade confirmada fica num vínculo histórico EXTERNO, dentro do item. Assim
   o registro assinado não muda, mas a matriz deixa de apagar o passado. */

/* Um nome digitado, com tudo o que se sabe sobre ele. Mistura vira DOIS candidatos:
   "Sankari + Silwet" são dois produtos, e tratá-los como um perderia o adjuvante. */
function migracaoCandidatos(){
  ensureItens();
  var mapa={}, finalizados=0;
  if(typeof data==='undefined'||!data) return {candidatos:[], finalizados:0};
  Object.keys(data).forEach(function(qid){
    if(qid==='__config') return;
    ((data[qid]||{}).estudos||[]).forEach(function(st){
      var fin=(typeof estudoFinalizado==='function')?estudoFinalizado(st):false;
      (st.tratamentos||[]).forEach(function(t){
        if(!t) return;
        if(t.itemId || tratTemReceita(t)) return;          /* já tem identidade */
        if(t.testemunha) return;                            /* testemunha não é item */
        if(fin && typeof itemHistoricoJaVinculado==='function' && itemHistoricoJaVinculado(qid,st.id,t.id,'')) return;
        var txt=String(t.produto||'').trim();
        if(!txt) return;
        /* Mesma separação que o motor de calda usa, para o que o app já sabe partir
           não ser agrupado de outro jeito aqui. */
        var partes=_partesMistura(txt);
        /* Um nome dentro de uma mistura conta separado do nome sozinho. Vincular
           "Sankari" quando o tratamento diz "Sankari + Silwet" trocaria uma mistura
           de dois produtos por um item so, perdendo o adjuvante: isso e trabalho do
           compositor de receita, nao de uma varredura. Contar junto faria a tela
           prometer "12 usos" e ligar 3 — o numero precisa ser honesto antes do clique. */
        var mistura=partes.length>1;
        partes.forEach(function(nome){
          var k=_itemChave(nome);
          if(!k) return;
          if(!mapa[k]) mapa[k]={chave:k, nome:nome, variantes:{}, ocorrencias:0, simples:0, emMistura:0,
                                finalizados:0, finalizadosSimples:0, finalizadosMistura:0,
                                estudos:{}, exemplos:[]};
          var c=mapa[k];
          c.variantes[nome]=(c.variantes[nome]||0)+1;
          c.ocorrencias++;
          if(fin){
            finalizados++; c.finalizados++;
            if(mistura) c.finalizadosMistura++; else c.finalizadosSimples++;
          }else if(mistura) c.emMistura++; else c.simples++;
          c.estudos[st.id]=1;
          if(c.exemplos.length<3) c.exemplos.push({qid:qid, estudo:(st.codigo||st.nome||st.id), trat:t.id,
                                                   dose:(t.dose||''), mistura:mistura, finalizado:fin});
        });
      });
    });
  });
  var out=Object.keys(mapa).map(function(k){
    var c=mapa[k];
    /* A grafia mais usada vira o nome proposto: é a que a equipe escreve de verdade. */
    var vs=Object.keys(c.variantes).sort(function(a,b){ return c.variantes[b]-c.variantes[a]; });
    c.nome=vs[0];
    c.grafias=vs;
    c.nEstudos=Object.keys(c.estudos).length;
    c.sugestoes=itemPossiveisDuplicatas(c.nome, null);
    return c;
  }).sort(function(a,b){
    /* O que da para ligar agora vem primeiro; o resto e leitura, nao trabalho. */
    var la=((a.simples+a.finalizadosSimples)>0?1:0), lb=((b.simples+b.finalizadosSimples)>0?1:0);
    if(la!==lb) return lb-la;
    return b.ocorrencias-a.ocorrencias;
  });
  return {candidatos:out, finalizados:finalizados,
          ligaveis:out.filter(function(c){ return (c.simples+c.finalizadosSimples)>0; }).length};
}

/* Liga TODOS os tratamentos abertos cujo produto bate com esta chave. Para um
   finalizado, cria a conciliação externa no item sem alterar o tratamento. */
function migracaoLigar(chave, itemId){
  var it=itemPorId(itemId); if(!it) return {erro:'Item não encontrado.'};
  var n=0, historicos=0, estudosTocados={};
  Object.keys(data||{}).forEach(function(qid){
    if(qid==='__config') return;
    ((data[qid]||{}).estudos||[]).forEach(function(st){
      var fin=(typeof estudoFinalizado==='function' && estudoFinalizado(st));
      (st.tratamentos||[]).forEach(function(t){
        if(!t || t.itemId || tratTemReceita(t) || t.testemunha) return;
        var partes=_partesMistura(String(t.produto||''));
        if(partes.length!==1) return;      /* mistura vira receita, não vínculo simples */
        if(_itemChave(partes[0])!==chave) return;
        if(fin){
          var vh=itemVincularHistorico(it.id,{qid:qid,quadra:(typeof quadraNome==='function'?quadraNome(qid):qid),
            estudoId:st.id,estudo:(st.codigo||st.nome||st.id),tratamentoId:t.id,
            produtoOriginal:partes[0],dose:(t.dose||''),
            cultura:(typeof studyCultura==='function'?studyCultura(st,data[qid]||{}):'')});
          if(vh&&vh.criado) historicos++;
          return;
        }
        tratLigarItem(t, it.id, null);
        /* A migração vai marcada: um vínculo criado por varredura não é a mesma coisa
           que um escolhido na hora de montar o protocolo. */
        t.itemMigrado={em:Date.now(), de:(t.produtoOriginal||partes[0]),
                       por:(typeof _currentUserName==='function'?(_currentUserName()||''):'')};
        n++; estudosTocados[st.id]=st;
      });
    });
  });
  Object.keys(estudosTocados).forEach(function(sid){
    try{
      if(typeof logStudyAuditInObject==='function')
        logStudyAuditInObject(estudosTocados[sid],'tratamento.item',
          'Produto digitado vinculado ao item "'+(it.nome||it.id)+'" do banco',
          {itemId:it.id, origem:'migracao'});
      estudosTocados[sid]._ts=_agoraTS(estudosTocados[sid]._ts); /* sem o carimbo o vínculo empatava com a nuvem e voltava (603) */
    }catch(e){}
  });
  try{ save(); }catch(e){}
  return {ligados:n, historicos:historicos, estudos:Object.keys(estudosTocados).length, item:it};
}

/* Cria o item a partir do que foi digitado e liga na mesma passada. É o caminho
   normal: quase todo nome digitado ainda não existe no banco. */
function migracaoCriarELigar(chave, nome, extra){
  var it=itemNovo(Object.assign({nome:nome}, extra||{}));
  if(!it) return {erro:'Informe o nome do item.',ligados:0,historicos:0};
  var r=migracaoLigar(chave, it.id);
  r.criado=true;
  return r;
}

/* ---- Telas ----
   A regra de tela é uma só: cadastrar um item tem de ser MAIS RÁPIDO que digitar o
   nome à mão. No instante em que não for, o pesquisador digita à mão e o catálogo
   morre. Por isso o cadastro pede quatro campos e o resto é opcional. */
var _itemAberto=null, _itemBusca='', _itemRascunho=null, _loteAberto=null;

function _itensCss(){
  if(document.getElementById('itensCss')) return;
  var s=document.createElement('style'); s.id='itensCss';
  s.textContent=
   '.it-ovl{position:fixed;inset:0;z-index:3400;background:rgba(0,0,0,.62);display:none;align-items:flex-start;justify-content:center;padding:14px;overflow:auto;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}'+
   '.it-box{width:100%;max-width:640px;background:var(--surface,#101613);border:1px solid var(--border,#26322b);border-radius:16px;box-shadow:0 24px 70px rgba(0,0,0,.55);color:var(--text,#e8efe9);font-family:var(--font,system-ui);padding:16px;margin:auto}'+
   '.it-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}'+
   '.it-t{font-size:16px;font-weight:900}.it-x{background:none;border:0;color:var(--text-3,#7f9085);font-size:22px;cursor:pointer;line-height:1}'+
   '.it-busca{width:100%;box-sizing:border-box;background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:10px;color:var(--text,#e8efe9);padding:10px 12px;font-size:14px;outline:none;margin-bottom:10px}'+
   '.it-lin{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:9px 10px;border-radius:10px;border:1px solid var(--border,#26322b);margin-bottom:6px;cursor:pointer;background:var(--surface-2,#0c1210)}'+
   '.it-lin:hover{border-color:#7ba7d0}'+
   '.it-nome{font-weight:800;font-size:13.5px}.it-sub{font-size:11px;color:var(--text-3,#7f9085);margin-top:2px}'+
   '.it-tag{font-size:9.5px;font-weight:800;text-transform:uppercase;letter-spacing:.4px;color:var(--ag-info);background:rgba(120,170,215,.13);border:1px solid rgba(120,170,215,.3);border-radius:5px;padding:1px 6px;white-space:nowrap}'+
   '.it-f{margin-bottom:9px}.it-f label{display:block;font-size:10px;letter-spacing:.7px;text-transform:uppercase;color:var(--text-3,#7f9085);font-weight:800;margin-bottom:4px}'+
   '.it-f input,.it-f select,.it-f textarea{width:100%;box-sizing:border-box;background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:9px;color:var(--text,#e8efe9);padding:9px 10px;font-size:14px;outline:none;font-family:inherit}'+
   '.it-row{display:flex;gap:9px}.it-row>*{flex:1;min-width:0}'+
   '.it-btn{background:var(--acao-bg);color:var(--acao-ink);border:0;border-radius:10px;padding:10px 14px;font-weight:800;cursor:pointer;font-family:inherit;font-size:13px}'+
   '.it-btn.alt{background:var(--surface-2,#0c1210);color:var(--text-2,#9fb1a5);border:1px solid var(--border,#26322b)}'+
   '.it-dup{background:rgba(251,191,36,.10);border:1px solid rgba(251,191,36,.32);color:var(--ag-warn);border-radius:9px;padding:8px 10px;font-size:11.5px;line-height:1.5;margin-bottom:9px}'+
   '.it-dose{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:7px 9px;border-radius:9px;border:1px solid var(--border,#26322b);margin-bottom:5px;font-size:12.5px}'+
   '.it-dose b{font-weight:800}.it-vazio{font-size:12px;color:var(--text-3,#7f9085);font-style:italic;padding:10px 0}'+
   /* Busca do Agrofit. A lista tem altura limitada e rola: doze resultados
      empurrando o formulário para fora da tela seria o oposto de ajudar. */
   '.it-hint{font-size:11px;color:var(--text-3,#7f9085);line-height:1.5;padding:6px 2px}'+
   '.it-agf-res{max-height:230px;overflow-y:auto;margin:-4px 0 9px}'+
   '.it-agf{display:block;width:100%;text-align:left;background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:10px;padding:8px 10px;margin-bottom:5px;cursor:pointer;font-family:inherit;color:inherit}'+
   '.it-agf:hover{border-color:#2f8f55}'+
   '.it-agf b{display:block;font-size:13px;font-weight:800}'+
   '.it-agf span{display:block;font-size:10.5px;color:var(--campo-icone);margin-top:1px}'+
   '.it-agf small{display:block;font-size:10px;color:var(--text-3,#7f9085);margin-top:2px;line-height:1.4}'+
   '.it-agf-sel{border:1px solid #2f6f48;background:rgba(47,111,72,.10);border-radius:11px;padding:9px 11px;margin-bottom:10px}'+
   '.it-agf-selh{display:flex;justify-content:space-between;align-items:center;margin-bottom:5px}'+
   '.it-agf-selh b{font-size:10px;letter-spacing:.7px;text-transform:uppercase;color:var(--campo-icone)}'+
   '.it-agf-selh button{background:transparent;border:0;color:var(--text-3,#7f9085);font-size:11px;cursor:pointer;text-decoration:underline;font-family:inherit}'+
   '.it-agf-sel>div{display:flex;justify-content:space-between;gap:10px;font-size:11px;padding:2px 0;border-top:1px solid rgba(47,111,72,.18)}'+
   '.it-agf-sel>div:first-of-type{border-top:0}'+
   '.it-agf-sel>div span{color:var(--text-3,#7f9085);flex:0 0 auto}'+
   '.it-agf-sel>div b{font-weight:700;text-align:right;min-width:0;word-break:break-word}';
  document.head.appendChild(s);
}
function _itOvl(){
  _itensCss();
  var o=document.getElementById('itensOvl');
  if(!o){ o=document.createElement('div'); o.id='itensOvl'; o.className='it-ovl';
    o.onclick=function(e){ if(e.target===o) fecharItens(); }; document.body.appendChild(o); }
  return o;
}
function fecharItens(){ var o=document.getElementById('itensOvl'); if(o) o.style.display='none'; _itNovoRascunho=null; _itemAberto=null; _itemRascunho=null; _loteAberto=null; _migAberta=false; }

function abrirItens(){
  if(typeof closeMainMenu==='function') closeMainMenu();
  ensureItens(); _itemAberto=null; _migAberta=false;
  /* Varre uma vez, na abertura. _itensPinta() roda a cada tecla da busca e a
     varredura passa por todos os estudos — refazer a cada letra seria desperdicio. */
  try{ _migPendentes=migracaoCandidatos().ligaveis; }catch(e){ _migPendentes=0; }
  var o=_itOvl(); o.style.display='flex'; _itensPinta();
}
function _itensBusca(v){ _itemBusca=v||''; _itensPinta(); }

/* O formulário de item novo é redesenhado inteiro por _itensPinta (escolher no
   Agrofit, descartar a escolha). Sem guardar o que estava nos campos, cada
   redesenho devolvia o formulário vazio: escolher um produto do Agrofit
   preenchia tudo e apagava em seguida. O rascunho guarda os campos antes do
   redesenho, e _itemNovoHtml os devolve. */
var _itNovoRascunho=null;
var _IT_NOVO_CAMPOS=['itNome','itNovoCodigo','itNovoTitular','itNovoAtivos','itNovoForm','itNovoRegistro','itNovoTipo','itNovoSituacao'];
function _itNovoGuardar(){
  if(_itemAberto!=='__novo__' || !document.getElementById('itNome')) return;
  var r={};
  _IT_NOVO_CAMPOS.forEach(function(id){ var e=document.getElementById(id); if(e) r[id]=String(e.value==null?'':e.value); });
  _itNovoRascunho=r;
}
function _itNovoVal(id){ return (_itNovoRascunho && _itNovoRascunho[id]!=null)?_itNovoRascunho[id]:''; }
function _itensPinta(){
  var o=document.getElementById('itensOvl'); if(!o) return;
  _itNovoGuardar();
  if(_migAberta){ o.innerHTML=_migracaoHtml(); return; }
  if(_itemAberto){ o.innerHTML=_itemFichaHtml(_itemAberto); return; }
  var q=normStr(_itemBusca), lista=itensLista().filter(function(it){
    if(!q) return true;
    return normStr(it.nome).indexOf(q)>=0 || normStr(it.codigo).indexOf(q)>=0 ||
           normStr(it.titular).indexOf(q)>=0 || normStr(it.ativos).indexOf(q)>=0;
  });
  var h='<div class="it-box"><div class="it-top"><div class="it-t">Banco de itens</div>'+
        '<button class="it-x" onclick="fecharItens()" aria-label="Fechar">×</button></div>';
  h+='<input class="it-busca" placeholder="Nome, código, patrocinador ou ingrediente" value="'+esc(_itemBusca)+'" oninput="_itensBusca(this.value)">';
  h+='<button class="it-btn" onclick="itemAbrirNovo()">+ Cadastrar item</button>';
  /* So aparece quando ha o que migrar. Um botao permanente para uma fila vazia e
     exatamente o tipo de ruido que a tela nao deve ter. */
  if(_migPendentes>0){
    h+='<button class="it-btn alt" onclick="migracaoAbrir()">'+_migPendentes+' produto'+(_migPendentes===1?'':'s')+
       ' já digitado'+(_migPendentes===1?'':'s')+' esperando cadastro</button>';
  }
  h+='<div style="margin-top:12px">';
  if(!lista.length){
    h+='<div class="it-vazio">'+(_itemBusca?'Nenhum item com esse termo.':'Nenhum item cadastrado ainda. Cadastre uma vez e ele fica disponível em todos os protocolos.')+'</div>';
  }
  lista.forEach(function(it){
    var nd=(it.doses||[]).filter(function(d){return d.situacao==='ativa';}).length;
    h+='<div class="it-lin" onclick="itemAbrir(\''+_jsArg(it.id)+'\')">'+
       '<div><div class="it-nome">'+esc(it.nome||'(sem nome)')+(it.codigo?(' <span style="opacity:.6;font-weight:600">'+esc(it.codigo)+'</span>'):'')+'</div>'+
       '<div class="it-sub">'+esc([itemTipoRotulo(it.tipo), it.titular, it.formulacao].filter(Boolean).join(' · '))+
       (nd?(' · '+nd+' dose'+(nd===1?'':'s')):' · sem dose')+'</div></div>'+
       '<span class="it-tag">'+esc(((ITEM_SITUACOES.find(function(x){return x[0]===it.situacao;})||[])[1])||it.situacao||'')+'</span></div>';
  });
  h+='</div></div>';
  o.innerHTML=h;
}

function itemAbrir(id){ _itemAberto=id; _itemRascunho=null; _loteAberto=null; _itensPinta(); }
function itemVoltar(){ _itNovoRascunho=null; _itemAberto=null; _itemRascunho=null; _loteAberto=null; _itensPinta(); }

function itemAbrirNovo(){
  /* Rascunho so existe na tela. Antes, abrir este formulario ja persistia um item
     sem nome e ele podia sincronizar antes de a pessoa preencher ou cancelar. */
  _itemRascunho={tipo:'teste',situacao:'experimental'};
  /* Formulário novo começa sem a busca anterior: reaproveitar o produto da
     última vez faria o item nascer com registro de outro. */
  _agrofitSel=null; _agrofitTermo=''; _agrofitErro=''; _itLeitura=null;
  _itNovoRascunho=null; _itemAberto='__novo__'; _itensPinta();
  setTimeout(function(){ var i=document.getElementById('itNome'); if(i) i.focus(); },50);
}

/* ================== CATÁLOGO DO AGROFIT NO CADASTRO DE ITEM ==================
   O item cadastrado à mão erra concentração, titular e número de registro — os
   três campos que a folha BPL leva para a auditoria. Aqui eles passam a vir da
   fonte que o próprio MAPA publica.

   O catálogo é CARREGADO SOB DEMANDA. São 520 KB: embarcar no arranque atrasaria
   a abertura do app para todo mundo por causa de uma tela que se usa de vez em
   quando. Depois de carregado uma vez, o service worker o guarda e ele funciona
   offline — que é o estado normal de quem está em campo.

   PREENCHE, NÃO SUBSTITUI: o que a pessoa já digitou não é sobrescrito em
   silêncio. Escolher um produto preenche os campos e mostra o que preencheu; o
   botão de salvar continua sendo o dela. */
var _agrofitCat=null, _agrofitCarregando=false, _agrofitSel=null, _agrofitErro='';

function _agrofitCarregar(cb){
  if(_agrofitCat){ cb&&cb(_agrofitCat); return; }
  if(_agrofitCarregando) return;
  /* SÓ A LISTA É REPINTADA AQUI. `_itensPinta()` reconstrói a caixa inteira com
     innerHTML — ela destrói o input em que a pessoa está digitando. Como o
     carregamento dispara na SEGUNDA letra, chamá-la aqui arrancava o campo
     debaixo dos dedos: o foco ia embora, as letras seguintes não chegavam a
     lugar nenhum, e o sintoma não era "carregando", era "não busca". */
  if(typeof AgrofitCore==='undefined'){ _agrofitErro='O motor do catálogo não carregou.'; _agrofitPintaLista(); return; }
  _agrofitCarregando=true; _agrofitErro=''; _agrofitPintaLista();
  fetch('data/agrofit.json?v=2').then(function(r){
    if(!r.ok) throw new Error('HTTP '+r.status);
    return r.json();
  }).then(function(j){
    _agrofitCat=AgrofitCore.carregar(j);
    _agrofitCarregando=false;
    if(!_agrofitCat) _agrofitErro='O catálogo veio num formato que não reconheço.';
    _agrofitPintaLista(); cb&&cb(_agrofitCat);
  }).catch(function(e){
    _agrofitCarregando=false;
    /* Sem rede e sem cache: dizer isso é melhor que um campo que não responde. */
    _agrofitErro='Não foi possível abrir o catálogo ('+(e&&e.message||'erro')+'). '+
                 'Ele é baixado uma vez e depois funciona offline.';
    _agrofitPintaLista();
  });
}
function agrofitBusca(){
  var i=document.getElementById('itAgrofitQ');
  _agrofitTermo=i?String(i.value||''):'';
  if(_agrofitTermo.trim().length>=2 && !_agrofitCat) _agrofitCarregar(function(){ _agrofitPintaLista(); });
  else _agrofitPintaLista();
}
var _agrofitTermo='';
/* Só a LISTA é repintada. Repintar a tela inteira a cada tecla tiraria o foco
   do campo e perderia o cursor no meio da palavra. */
function _agrofitPintaLista(){
  var box=document.getElementById('itAgrofitRes'); if(!box) return;
  box.innerHTML=_agrofitListaHtml();
}
function _agrofitListaHtml(){
  if(_agrofitErro) return '<div class="it-hint" style="color:var(--ag-warn,#b07d18)">'+esc(_agrofitErro)+'</div>';
  if(_agrofitCarregando) return '<div class="it-hint">Baixando o catálogo do MAPA (uma vez só)…</div>';
  var t=String(_agrofitTermo||'').trim();
  if(t.length<2) return '<div class="it-hint">Digite ao menos duas letras da marca, do ingrediente ativo ou o número de registro.</div>';
  if(!_agrofitCat) return '';
  var res=AgrofitCore.buscar(_agrofitCat,t,{limite:12});
  if(!res.length) return agrofitIdadeHtml()+'<div class="it-hint">Nada com "'+esc(t)+'" no Agrofit. Pode ser produto experimental — cadastre à mão.</div>';
  /* A idade do catálogo aparece junto do resultado, não escondida numa tela de
     configuração: é ali que ela muda a leitura do que se está vendo. */
  return agrofitIdadeHtml()+res.map(function(r){
    var p=r.produto;
    return '<button type="button" class="it-agf" onclick="agrofitEscolher('+esc(JSON.stringify(p.nr))+','+esc(JSON.stringify(r.marca))+')">'+
      '<b>'+esc(r.marca||p.nr)+'</b>'+
      '<span>'+esc([p.classe,p.formulacao].filter(Boolean).join(' · '))+'</span>'+
      '<small>'+esc(p.ativos)+'</small>'+
      '<small style="opacity:.75">reg. '+esc(p.nr)+' · '+esc(p.titular)+'</small></button>';
  }).join('');
}
function agrofitEscolher(nr, marca){
  if(!_agrofitCat) return;
  var p=AgrofitCore.porRegistro(_agrofitCat,nr);
  var m=AgrofitCore.paraItem(p,marca);
  /* O motor recusa quando não dá para saber a marca. A recusa vira texto na
     tela, não um preenchimento pela metade. */
  if(m.erro){ _agrofitErro=m.erro; _agrofitPintaLista(); return; }
  _agrofitSel=m;
  function põe(id,val){ var e=document.getElementById(id); if(e&&val!=null) e.value=val; }
  põe('itNome',m.nome); põe('itNovoTitular',m.titular);
  /* O que o catálogo traz vai para os CAMPOS, não para um estado invisível.
     Assim o que se salva é o que está na tela — e a pessoa pode corrigir
     qualquer coisa antes de gravar. */
  põe('itNovoAtivos',m.concentracao); põe('itNovoForm',m.formulacao); põe('itNovoRegistro',m.registro);
  try{ itemLerAtivos(); }catch(e){}
  var t=document.getElementById('itNovoTipo'); if(t) t.value=m.tipo;
  var s=document.getElementById('itNovoSituacao'); if(s) s.value=m.situacao;
  _itensPinta();
}
function agrofitLimpar(){ _agrofitSel=null; _agrofitTermo=''; _agrofitErro=''; _itensPinta(); }
/* O que foi trazido do catálogo, visível antes de salvar. Um preenchimento
   automático que não se mostra é indistinguível de um erro de digitação. */
function _agrofitSelHtml(){
  var m=_agrofitSel; if(!m) return '';
  var linhas=[['Registro MAPA',m.registro],['Titular',m.titular],
              ['Formulação',m.formulacao],['Ingrediente ativo',m.concentracao]];
  if(m.sinonimos&&m.sinonimos.length) linhas.push(['Outras marcas do mesmo registro',m.sinonimos.join(', ')]);
  var o=m.origem||{};
  if(o.classe) linhas.push(['Classe',o.classe]);
  if(o.toxicologica) linhas.push(['Classe toxicológica',o.toxicologica]);
  if(o.ambiental) linhas.push(['Classe ambiental',o.ambiental]);
  return '<div class="it-agf-sel"><div class="it-agf-selh"><b>Do Agrofit</b>'+
    '<button type="button" onclick="agrofitLimpar()">descartar</button></div>'+
    linhas.map(function(l){ return '<div><span>'+esc(l[0])+'</span><b>'+esc(l[1]||'—')+'</b></div>'; }).join('')+
    '</div>';
}
/* ===== O FORMULÁRIO LÊ O QUE SE DIGITA =====================================
   Cadastrar um produto era duas idas: preencher nome/código/titular, salvar,
   reabrir o item e só então preencher concentração, ativos e formulação. Num
   programa com dezenas de PTAs isso é dezenas de idas e voltas — e no fim o
   equivalente em i.a. não sai, porque o texto veio sem unidade e ninguém avisou.

   Agora o campo do ingrediente ativo existe no cadastro, e o que se digita é
   LIDO na hora:

     "Etiprole 70 + Bifentrina 45 + Acido Nonanoico 370 SE"
        → três ativos, formulação SE, e uma pergunta: 70 o quê?

   O que ele NUNCA faz é supor a unidade. Supor acertaria quase sempre e erraria
   calado quando fosse g/kg — o tipo de erro que ninguém revisa porque o número
   parece plausível. Então ele mostra o que entendeu e pergunta o que falta.

   E o que ele oferece, ninguém é obrigado a aceitar: os botões preenchem, a
   pessoa confere. */
var _itLeitura=null;

function itemLerAtivos(){
  var el=document.getElementById('itNovoAtivos');
  var D=(typeof window!=='undefined')?window.DoseCore:null;
  if(!el||!D||!D.lerConcentracaoLivre){ _itLeitura=null; return; }
  var txt=String(el.value||'');
  _itLeitura=txt.trim()?D.lerConcentracaoLivre(txt):null;
  /* Só a caixa de leitura é repintada. Repintar o formulário inteiro levaria
     embora o campo em que se está digitando — foi assim que a busca do Agrofit
     deixou de buscar na v185. */
  var box=document.getElementById('itNovoLeitura');
  if(box) box.innerHTML=_itLeituraHtml();
}
function _itLeituraHtml(){
  var r=_itLeitura;
  if(!r||!r.componentes.length) return '';
  var h='<div class="it-agf-sel" style="margin:-4px 0 9px">'+
        '<div class="it-agf-selh"><b>Li isto</b></div>';
  r.componentes.forEach(function(c){
    h+='<div><span>'+esc(c.nome||'(sem nome)')+'</span><b>'+
       (c.valor==null?'—':(String(c.valor).replace('.',',')+(c.unidade?(' '+esc(c.unidade)):' <span style="color:var(--ag-warn,#fbbf24)">?</span>')))+
       '</b></div>';
  });
  if(r.formulacao)
    h+='<div><span>Formulação</span><b>'+esc(r.formulacao)+
       ' <button type="button" class="it-btn alt" style="padding:2px 6px;font-size:10px" '+
       'onclick="itemUsarFormulacao()">usar</button></b></div>';
  if(r.semUnidade){
    /* A pergunta que evita o silêncio no fim: sem unidade, o equivalente em i.a.
       simplesmente não sai, e a pessoa só descobre isso muito depois. */
    h+='<div class="it-hint" style="color:var(--ag-warn,#fbbf24);padding:6px 0 2px">'+
       'Os números estão sem unidade — <b>'+esc(String((r.componentes[0]||{}).valor||''))+
       ' o quê?</b> Sem ela o equivalente em i.a. não é calculado. Se todos forem a mesma:</div>'+
       '<div style="display:flex;gap:6px">'+
       ['g/L','g/kg','%'].map(function(u){
         return '<button type="button" class="it-btn alt" style="flex:1;padding:5px;font-size:11px" '+
                'onclick="itemAplicarUnidade('+esc(JSON.stringify(u))+')">'+esc(u)+'</button>';
       }).join('')+'</div>';
  }
  return h+'</div>';
}
function itemUsarFormulacao(){
  var f=document.getElementById('itNovoForm');
  if(f&&_itLeitura&&_itLeitura.formulacao){ f.value=_itLeitura.formulacao; }
}
/* Reescreve o texto com a unidade escolhida, no formato que o resto do app já
   lê. Não é conversão de valor nenhum — é a mesma leitura, agora completa. */
function itemAplicarUnidade(un){
  var el=document.getElementById('itNovoAtivos');
  var D=(typeof window!=='undefined')?window.DoseCore:null;
  if(!el||!D||!D.concentracaoComUnidade) return;
  var novo=D.concentracaoComUnidade(el.value, un);
  if(!novo) return;
  el.value=novo;
  itemLerAtivos();
}

function _itemNovoHtml(){
  var h='<div class="it-box"><div class="it-top"><div class="it-t">Novo item</div>'+
        '<button class="it-x" onclick="fecharItens()" aria-label="Fechar">×</button></div>'+
        '<button class="it-btn alt" onclick="itemVoltar()">‹ Cancelar</button><div style="height:10px"></div>'+
        /* A busca vem ANTES do nome de propósito: se o produto é registrado, o
           caminho barato é achá-lo e deixar o MAPA preencher. Quem cadastra um
           item experimental ignora o campo e digita o nome, como sempre fez. */
        '<div class="it-f"><label>Buscar no Agrofit <span style="font-weight:400;opacity:.7">· catálogo do MAPA</span></label>'+
        '<input id="itAgrofitQ" placeholder="marca, ingrediente ativo ou nº de registro" '+
        'value="'+esc(_agrofitTermo||'')+'" oninput="agrofitBusca()" autocomplete="off"></div>'+
        '<div id="itAgrofitRes" class="it-agf-res">'+_agrofitListaHtml()+'</div>'+
        _agrofitSelHtml()+
        '<div class="it-f"><label>Nome *</label><input id="itNome" placeholder="como o patrocinador chama" value="'+esc(_itNovoVal('itNome'))+'"></div>'+
        '<div class="it-row"><div class="it-f"><label>Código experimental</label><input id="itNovoCodigo" placeholder="ex.: XYZ-2026-01" value="'+esc(_itNovoVal('itNovoCodigo'))+'"></div>'+
        '<div class="it-f"><label>Patrocinador / titular</label><input id="itNovoTitular" value="'+esc(_itNovoVal('itNovoTitular'))+'"></div></div>'+
        /* O ingrediente ativo passa a existir no CADASTRO, não só depois de
           salvar e reabrir. É o campo que mais custa numa leva de produtos. */
        '<div class="it-f"><label>Ingrediente(s) ativo(s) e concentração</label>'+
        '<input id="itNovoAtivos" placeholder="ex.: Etiprole 70 g/L + Bifentrina 45 g/L" '+
        'oninput="itemLerAtivos()" autocomplete="off" value="'+esc(_itNovoVal('itNovoAtivos'))+'"></div>'+
        '<div id="itNovoLeitura">'+_itLeituraHtml()+'</div>'+
        '<div class="it-row"><div class="it-f"><label>Formulação</label>'+
        '<input id="itNovoForm" placeholder="SC, WG, EC…" value="'+esc(_itNovoVal('itNovoForm'))+'"></div>'+
        '<div class="it-f"><label>Registro <span style="text-transform:none;letter-spacing:0;font-weight:600;opacity:.7">— se houver</span></label>'+
        '<input id="itNovoRegistro" placeholder="experimental não tem" value="'+esc(_itNovoVal('itNovoRegistro'))+'"></div></div>'+
        '<div class="it-row"><div class="it-f"><label>Tipo</label><select id="itNovoTipo">'+
        ITEM_TIPOS.map(function(t){return '<option value="'+t[0]+'"'+(t[0]===_itNovoVal('itNovoTipo')?' selected':'')+'>'+esc(t[1])+'</option>';}).join('')+'</select></div>'+
        '<div class="it-f"><label>Situação</label><select id="itNovoSituacao">'+
        ITEM_SITUACOES.map(function(t){return '<option value="'+t[0]+'"'+(t[0]===(_itNovoVal('itNovoSituacao')||'experimental')?' selected':'')+'>'+esc(t[1])+'</option>';}).join('')+
        '</select></div></div><button class="it-btn" onclick="itemNovoSalvar()">Salvar item</button></div>';
  return h;
}
/* "Ingrediente(s) ativo(s)" guarda os NOMES; o texto com números vai para a
   concentração. Antes os dois campos recebiam o mesmo texto e a ficha do item
   mostrava a concentração repetida como se fosse o nome do ativo. Se a leitura
   não acha nome com número, fica o texto digitado, como antes. */
function _itNomesAtivos(txt){
  txt=String(txt||'').trim(); if(!txt) return '';
  var D=(typeof window!=='undefined')?window.DoseCore:null, nomes=[];
  try{
    var r=(D&&D.lerConcentracaoLivre)?D.lerConcentracaoLivre(txt):null;
    ((r&&r.componentes)||[]).forEach(function(c){
      if(c && c.valor!=null){ var n=String(c.nome||'').trim(); if(n && nomes.indexOf(n)<0) nomes.push(n); }
    });
  }catch(e){}
  return nomes.length?nomes.join(' + '):txt;
}
function itemNovoSalvar(){
  function v(id){var e=document.getElementById(id);return e?String(e.value||'').trim():'';}
  var nome=v('itNome'); if(!nome){alert('Informe o nome do item.');return;}
  var dup=itemPossiveisDuplicatas(nome,null);
  if(dup.length && !confirm('Já existe '+(dup.length===1?'um item':'itens')+' com este nome: '+
    dup.map(function(x){return x.nome;}).join(', ')+'.\n\nCadastrar mesmo assim?')) return;
  var dados={nome:nome,codigo:v('itNovoCodigo'),titular:v('itNovoTitular'),
    tipo:v('itNovoTipo')||'teste',situacao:v('itNovoSituacao')||'experimental',
    ativos:_itNomesAtivos(v('itNovoAtivos')), concentracao:v('itNovoAtivos'),
    formulacao:v('itNovoForm'), registro:v('itNovoRegistro')};
  /* O que veio do Agrofit só entra se o NOME ainda for o que o catálogo trouxe.
     Se a pessoa reescreveu o nome, ela está cadastrando outra coisa, e herdar
     registro e concentração de um produto que ela abandonou seria pior que não
     preencher nada — sairia com cara de dado oficial. */
  /* Registro, formulação e concentração já vêm dos CAMPOS acima — o catálogo os
     preencheu à vista quando foi escolhido. Aqui sobra só o que não tem campo
     próprio: as outras marcas do mesmo registro. E elas só entram se o nome
     ainda for o que o catálogo trouxe; se a pessoa reescreveu o nome, está
     cadastrando outra coisa, e herdar os apelidos de um produto abandonado
     daria cara de dado oficial ao que não é. */
  var m=_agrofitSel;
  if(m && m.nome===nome){
    dados.sinonimos=(m.sinonimos||[]).slice();
  } else if(m && dados.registro && dados.registro===m.registro){
    /* O nome deixou de ser o do catálogo, mas o registro dele continua no campo.
       Antes isso era descartado em silêncio — com o campo cheio na tela, que é
       uma mentira de outro tipo. Agora pergunta: um item com nome próprio e o
       número de registro de outro produto é dado oficial errado, e ninguém
       revisa porque tem cara de certo. */
    if(!confirm('Você renomeou o item para "'+nome+'", mas o registro '+dados.registro+
                ' é do produto "'+m.nome+'" do Agrofit.\n\n'+
                'Manter esse número de registro?\n\n'+
                'Cancele para apagar o registro e cadastrar como produto próprio.')){
      dados.registro=''; dados.sinonimos=[];
    }
  }
  var it=itemNovo(dados);
  if(!it){alert('Não foi possível salvar o item.');return;}
  _agrofitSel=null; _agrofitTermo=''; _agrofitErro='';
  _itNovoRascunho=null; _itemRascunho=null;_itemAberto=it.id;_itensPinta();
}

/* ---- Migracao: os produtos que ja foram digitados ----
   Um banco de itens que comeca vazio, com estudos ja digitados atras, nao e
   identidade: e uma segunda planilha. O catalogo so vale se reconhecer o passado.

   A varredura PROPOE e a pessoa confirma. Ligar sozinho seria adivinhar que
   "Sankari" e "Sankari 500" sao o mesmo produto — e quando erra, erra calado,
   dentro de um estudo que ja foi a campo. */
var _migAberta=false, _migResumo=null, _migPendentes=0;

function migracaoAbrir(){
  _migAberta=true; _itemAberto=null; _migResumo=migracaoCandidatos();
  var o=_itOvl(); o.style.display='flex'; _itensPinta();
}
function migracaoVoltar(){ _migAberta=false; _migResumo=null; _itensPinta(); }
function _migracaoRecarrega(){
  _migResumo=migracaoCandidatos();
  _migPendentes=_migResumo.ligaveis;
  _itensPinta();
}

function migracaoAcaoCriar(chave){
  var c=((_migResumo||{}).candidatos||[]).filter(function(x){ return x.chave===chave; })[0];
  if(!c) return;
  var r=migracaoCriarELigar(chave, c.nome, {});
  if(r.erro){ alert(r.erro); return; }
  _migracaoRecarrega();
  if(typeof _stxToast==='function') _stxToast('✓ "'+c.nome+'" cadastrado · '+r.ligados+' aberto'+(r.ligados===1?'':'s')+
    (r.historicos?(' · '+r.historicos+' histórico'+(r.historicos===1?'':'s')):''));
}
function migracaoAcaoLigar(chave, sel){
  var itemId=(sel&&sel.value)||'';
  if(!itemId) return;
  var r=migracaoLigar(chave, itemId);
  if(r.erro){ alert(r.erro); return; }
  _migracaoRecarrega();
  if(typeof _stxToast==='function') _stxToast('✓ '+r.ligados+' tratamento'+(r.ligados===1?'':'s')+' aberto'+(r.ligados===1?'':'s')+
    (r.historicos?(' · '+r.historicos+' vínculo'+(r.historicos===1?'':'s')+' histórico'+(r.historicos===1?'':'s')):''));
}

function _migracaoHtml(){
  var r=_migResumo||{candidatos:[], finalizados:0, ligaveis:0};
  var h='<div class="it-box"><div class="it-top"><div class="it-t">Produtos já digitados</div>'+
        '<button class="it-x" onclick="fecharItens()" aria-label="Fechar">&times;</button></div>';
  h+='<button class="it-btn alt" onclick="migracaoVoltar()">&lsaquo; Banco de itens</button><div style="height:10px"></div>';

  if(!r.candidatos.length){
    h+='<div class="it-vazio">Nenhum produto digitado solto: todos os tratamentos já têm item, receita ou vínculo histórico confirmado.</div></div>';
    return h;
  }

  h+='<div class="it-dup" style="border-color:rgba(120,170,215,.3);color:var(--ag-info,#cfe0ef)">'+
     'Estes nomes foram digitados à mão nos estudos. Cadastrar cada um <b>uma vez</b> faz o'+
     ' produto virar identidade: a partir daí a dose, o registro e o histórico andam junto com ele.'+
     ' Nada é ligado sozinho — você confirma cada um.'+
     (r.finalizados?('<br><br>'+r.finalizados+' ocorrência'+(r.finalizados===1?'':'s')+
       ' em estudo finalizado. Ao confirmar, o Agracta cria um <b>vínculo histórico externo</b>: o estudo assinado não é alterado, mas passa a entrar no histórico e na matriz do item.'):'')+
     '</div>';

  var outros=(typeof itensLista==='function')?itensLista():[];

  r.candidatos.forEach(function(c){
    var pode=(c.simples+c.finalizadosSimples)>0;
    h+='<div class="it-lin" style="display:block;cursor:default">';
    h+='<div class="it-nome">'+esc(c.nome)+'</div>';

    var uso=c.ocorrencias+' uso'+(c.ocorrencias===1?'':'s')+' em '+c.nEstudos+' estudo'+(c.nEstudos===1?'':'s');
    h+='<div class="it-sub">'+esc(uso)+
       (c.grafias.length>1?(' &middot; escrito também como '+esc(c.grafias.slice(1).join(', '))):'')+'</div>';

    if(c.finalizadosSimples){
      h+='<div class="it-sub" style="color:var(--gp-text-3,#7ca88a)">'+c.finalizadosSimples+' uso'+(c.finalizadosSimples===1?'':'s')+
         ' finalizado'+(c.finalizadosSimples===1?'':'s')+' será'+(c.finalizadosSimples===1?'':'ão')+
         ' conciliado'+(c.finalizadosSimples===1?'':'s')+' externamente, sem reescrever o estudo.</div>';
    }

    /* O numero precisa ser honesto ANTES do clique: o que esta dentro de mistura
       nao vai ser ligado por aqui, e prometer o contrario seria mentir na tela. */
    if(c.emMistura){
      h+='<div class="it-sub" style="color:var(--ag-warn,#d8b26a)">'+c.emMistura+' desse'+(c.emMistura===1?'':'s')+
         ' uso'+(c.emMistura===1?' está':'s estão')+' dentro de uma mistura (ex.: "A + B"). '+
         (pode?('Serão ligados '+c.simples+', e a mistura continua como está até virar receita.')
              :'Nenhum pode ser ligado por aqui: monte a receita no tratamento, para o adjuvante não se perder.')+
         '</div>';
    }
    if(c.finalizadosMistura){
      h+='<div class="it-sub" style="color:var(--ag-warn,#d8b26a)">'+c.finalizadosMistura+' ocorrência'+(c.finalizadosMistura===1?'':'s')+
         ' finalizada'+(c.finalizadosMistura===1?'':'s')+' está'+(c.finalizadosMistura===1?'':'ão')+
         ' dentro de mistura e precisa ser conciliada como receita, componente por componente.</div>';
    }

    if(c.sugestoes && c.sugestoes.length){
      h+='<div class="it-sub" style="color:var(--ag-info,#8fb6d8)">Já existe algo parecido no banco: '+
         esc(c.sugestoes.map(function(x){ return x.nome; }).join(', '))+'</div>';
    }

    if(pode){
      h+='<div class="it-row" style="margin-top:8px;align-items:center">'+
         '<button class="it-btn" onclick="migracaoAcaoCriar(\''+_jsArg(c.chave)+'\')">+ Cadastrar &quot;'+esc(c.nome)+'&quot; e ligar</button>';
      if(outros.length){
        h+='<select class="it-busca" style="margin:0" onchange="migracaoAcaoLigar(\''+_jsArg(c.chave)+'\',this)">'+
           '<option value="">ou ligar a um item existente…</option>';
        outros.forEach(function(it){
          h+='<option value="'+esc(it.id)+'">'+esc(it.nome||'(sem nome)')+(it.codigo?(' · '+esc(it.codigo)):'')+'</option>';
        });
        h+='</select>';
      }
      h+='</div>';
    }
    h+='</div>';
  });

  h+='</div>';
  return h;
}

/* A matriz na tela. Ela vem ANTES da lista de usos porque responde a pergunta que
   se faz primeiro: "em que doses isso ja foi testado?". A lista continua embaixo,
   porque as vezes a pergunta e "em qual estudo, mesmo?". */
function _itemMatrizHtml(itemId){
  var m=itemMatrizDose(itemId);
  if(!m.blocos.length && !m.naoLidas.length) return '';
  var h='<div class="it-t" style="font-size:13px;margin:14px 0 6px">Doses já testadas</div>';

  /* Duas familias de dose no mesmo item nao formam uma escada. Dizer isso e o ponto
     do relatorio: sem o aviso, alguem le "0,4 a 1000" como uma faixa. */
  if(!m.comparavel){
    h+='<div class="it-dup">Este item foi usado em <b>escalas diferentes</b> ('+
       esc(m.blocos.map(function(b){ return b.rotulo; }).join(' e '))+
       '). Elas não se convertem uma na outra sem um número que aqui não existe, então'+
       ' aparecem separadas — comparar dose entre elas seria inventar uma série que não existe.</div>';
  }

  m.blocos.forEach(function(b){
    if(m.blocos.length>1) h+='<div class="it-sub" style="margin:8px 0 4px;font-weight:800;color:var(--ag-info,#8fb6d8)">Dose '+esc(b.rotulo)+'</div>';
    b.linhas.forEach(function(ln){
      var det=[ln.nEstudos+' estudo'+(ln.nEstudos===1?'':'s')];
      if(ln.culturasLista.length) det.push(ln.culturasLista.join(', '));
      if(ln.finalizados) det.push(ln.finalizados+' finalizado'+(ln.finalizados===1?'':'s'));
      h+='<div class="it-dose"><div><b>'+esc(ln.texto)+'</b>'+
         /* Grafias diferentes da MESMA dose ficam visiveis: e assim que se descobre
            que a equipe escreve "0,4 L/ha" e "400 mL/ha" para a mesma coisa. */
         (ln.grafiasLista.length>1?(' <span style="opacity:.6;font-weight:600">também escrita '+esc(ln.grafiasLista.slice(1).join(', '))+'</span>'):'')+
         '<div class="it-sub">'+esc(det.join(' · '))+'</div></div>'+
         '<span class="it-tag">'+ln.nUsos+'&times;</span></div>';
    });
  });

  if(m.naoLidas.length){
    /* Nunca some com o que nao foi lido: um numero que desaparece do relatorio e
       pior do que um numero que aparece marcado como ilegivel. */
    var motivos={};
    m.naoLidas.forEach(function(x){ motivos[x.motivo]=(motivos[x.motivo]||0)+1; });
    h+='<div class="it-sub" style="margin-top:8px;color:var(--ag-warn,#d8b26a)">'+m.naoLidas.length+' uso'+
       (m.naoLidas.length===1?'':'s')+' fora da matriz: '+
       esc(Object.keys(motivos).map(function(k){ return motivos[k]+' com '+k; }).join('; '))+'.</div>';
  }
  return h;
}

function _loteTipoRotulo(t){
  var m={recebimento:'Recebimento',entrada:'Entrada adicional',movimentacao:'Movimentação',
         consumo:'Consumo',ajuste:'Ajuste',descarte:'Descarte',devolucao:'Devolução'};
  return m[t]||t||'';
}
function _itemLotesHtml(it){
  var lotes=itemLotes(it.id), h='<div class="it-t" style="font-size:13px;margin:14px 0 6px">Lotes e cadeia de custódia</div>'+
    '<div class="it-sub" style="margin-bottom:8px">O saldo é calculado pelo histórico. Correções entram como novo ajuste justificado; eventos anteriores não são editados nem apagados.</div>';
  if(_loteAberto){
    var l=itemLotePorId(it.id,_loteAberto);
    if(!l){_loteAberto=null;}else{
      h+='<button class="it-btn alt" style="padding:6px 9px" onclick="itemLoteVoltar()">‹ Todos os lotes</button>'+
         '<div class="it-dose" style="margin-top:8px"><div><b>Lote '+esc(l.codigo)+'</b><div class="it-sub">Recebido em '+
         esc(isoToBR(l.recebidoEm)||l.recebidoEm||'—')+(l.validade?(' · validade '+esc(isoToBR(l.validade)||l.validade)):'')+(l.armazenamento?(' · '+esc(l.armazenamento)):'')+
         '</div></div><span class="it-tag">saldo '+esc(String(itemLoteSaldo(l)).replace('.',','))+' '+esc(l.unidade||'')+'</span></div>';
      (l.eventos||[]).slice().reverse().forEach(function(e){
        h+='<div class="it-dose"><div><b>'+esc(_loteTipoRotulo(e.tipo))+' · '+
           esc(String(e.quantidade).replace('.',','))+' '+esc(e.unidade||'')+'</b><div class="it-sub">'+
           esc([(isoToBR(String(e.em||'').slice(0,10))||e.em),e.responsavel,e.documento,e.destino,e.estudoId&&(function(c){ return [e.documento,e.destino,e.obs].some(function(x){ return x&&String(x).indexOf(c)>=0; })?'':'estudo '+c; })(_loteEstudoCodigo(e.estudoId)),e.tratamentoId&&('trat. '+e.tratamentoId),e.obs].filter(Boolean).join(' · '))+
           '</div></div><span class="it-tag">saldo '+esc(String(e.saldoApos).replace('.',','))+'</span></div>';
      });
      h+='<div class="it-row" style="margin-top:8px"><div class="it-f"><label>Evento</label><select id="ltEvTipo">'+
         ['entrada','movimentacao','consumo','ajuste','descarte','devolucao'].map(function(t){return '<option value="'+t+'">'+_loteTipoRotulo(t)+'</option>';}).join('')+
         '</select></div><div class="it-f"><label>Quantidade</label><input id="ltEvQtd" inputmode="decimal" placeholder="0,0"></div>'+
         '<div class="it-f"><label>Data</label><input id="ltEvData" type="date" value="'+(typeof todayISO==="function"?todayISO():new Date().toISOString().slice(0,10))+'"></div></div>'+
         '<div class="it-row"><div class="it-f"><label>Origem / destino</label><input id="ltEvDestino" placeholder="almoxarifado, laboratório…"></div>'+
         '<div class="it-f"><label>Documento</label><input id="ltEvDoc" placeholder="NF, ficha, OS…"></div></div>'+
         '<div class="it-row"><div class="it-f"><label>Estudo</label><input id="ltEvEstudo" placeholder="opcional"></div>'+
         '<div class="it-f"><label>Tratamento</label><input id="ltEvTrat" placeholder="opcional"></div></div>'+
         '<div class="it-f"><label>Observação / justificativa do ajuste</label><input id="ltEvObs" placeholder="obrigatória para ajuste"></div>'+
         '<button class="it-btn" onclick="itemLoteEventoUI(\''+_jsArg(it.id)+'\',\''+_jsArg(l.id)+'\')">Registrar evento</button>';
      return h;
    }
  }
  if(!lotes.length) h+='<div class="it-vazio">Nenhum lote recebido. Cadastre o material físico quando ele entrar.</div>';
  lotes.forEach(function(l){
    h+='<div class="it-lin" onclick="itemLoteAbrir(\''+_jsArg(l.id)+'\')"><div><div class="it-nome">'+esc(l.codigo)+'</div><div class="it-sub">'+
       esc([(isoToBR(l.recebidoEm)||l.recebidoEm),l.validade&&('validade '+(isoToBR(l.validade)||l.validade)),l.fornecedor,l.armazenamento].filter(Boolean).join(' · '))+
       '</div></div><span class="it-tag">'+esc(String(itemLoteSaldo(l)).replace('.',','))+' '+esc(l.unidade||'')+'</span></div>';
  });
  h+='<div class="it-row" style="margin-top:8px"><div class="it-f"><label>Código do lote *</label><input id="ltCodigo"></div>'+
     '<div class="it-f"><label>Recebido em *</label><input id="ltRecebido" type="date" value="'+(typeof todayISO==="function"?todayISO():new Date().toISOString().slice(0,10))+'"></div></div>'+
     '<div class="it-row"><div class="it-f"><label>Quantidade recebida *</label><input id="ltQtd" inputmode="decimal"></div>'+
     '<div class="it-f"><label>Unidade física *</label><input id="ltUnidade" placeholder="mL, L, g, kg, un"></div>'+
     '<div class="it-f"><label>Validade</label><input id="ltValidade" type="date"></div></div>'+
     '<div class="it-row"><div class="it-f"><label>Fornecedor</label><input id="ltFornecedor"></div>'+
     '<div class="it-f"><label>Documento</label><input id="ltDocumento" placeholder="NF, termo de recebimento…"></div></div>'+
     '<div class="it-f"><label>Armazenamento</label><input id="ltArmazenamento" value="'+esc(it.armazenamento||'')+'" placeholder="local e condição"></div>'+
     '<button class="it-btn" onclick="itemLoteNovoUI(\''+_jsArg(it.id)+'\')">+ Receber lote</button>';
  return h;
}

/* ===== LIGAR UM ITEM JÁ CADASTRADO AO AGROFIT ==============================
   A busca do catálogo existia só no formulário de item NOVO. Quem já tinha
   cadastro — que é todo mundo com base anterior à v185, e quem digita à mão —
   nunca podia ligar um item a um registro depois. E como o achado de "produto
   sem registro para esta cultura" só dispara em item COM registro, ele
   simplesmente não rodava em base nenhuma real. A verificação existia e não
   alcançava ninguém.

   AQUI A REGRA É DIFERENTE DA TELA DE ITEM NOVO. Lá o formulário estava em
   branco e preencher era ganho puro. Aqui já existe o que a pessoa digitou e
   conferiu, então NUNCA se grava por cima: o catálogo mostra o que traria, os
   campos VAZIOS podem ser preenchidos de uma vez, e cada campo que DIVERGE fica
   visível com um botão só dele. Divergência é informação — pode ser erro de
   digitação antigo, pode ser que o catálogo não descreva aquele item. Quem
   decide é quem conhece o produto. */
var _agLigTermo='', _agLigSel=null, _agLigItem=null;

function agrofitLigarToggle(itemId){
  _agLigItem=(_agLigItem===itemId)?null:itemId;
  _agLigSel=null; _agLigTermo='';
  if(_agLigItem) _agrofitCarregar(function(){ _agLigPintaLista(); });
  _itensPinta();
}
function agrofitLigarBusca(){
  var i=document.getElementById('itAgLigQ');
  _agLigTermo=i?String(i.value||''):'';
  if(_agLigTermo.trim().length>=2 && !_agrofitCat) _agrofitCarregar(function(){ _agLigPintaLista(); });
  else _agLigPintaLista();
}
/* Só a lista é repintada — a caixa inteira levaria embora o campo em que se
   está digitando. Foi assim que a busca do item novo deixou de buscar na v185. */
function _agLigPintaLista(){
  var box=document.getElementById('itAgLigRes'); if(!box) return;
  box.innerHTML=_agLigListaHtml();
}
function _agLigListaHtml(){
  if(_agrofitErro) return '<div class="it-hint" style="color:var(--ag-warn,#b07d18)">'+esc(_agrofitErro)+'</div>';
  if(_agrofitCarregando) return '<div class="it-hint">Baixando o catálogo do MAPA (uma vez só)…</div>';
  var t=String(_agLigTermo||'').trim();
  if(t.length<2) return '<div class="it-hint">Digite ao menos duas letras da marca, do ingrediente ativo ou o número de registro.</div>';
  if(!_agrofitCat) return '';
  var res=AgrofitCore.buscar(_agrofitCat,t,{limite:10});
  if(!res.length) return '<div class="it-hint">Nada com "'+esc(t)+'" no Agrofit. Produto experimental não tem registro — e não ter registro não é problema nenhum.</div>';
  return res.map(function(r){
    var p=r.produto;
    return '<button type="button" class="it-agf" onclick="agrofitLigarEscolher('+esc(JSON.stringify(p.nr))+','+esc(JSON.stringify(r.marca))+')">'+
      '<b>'+esc(r.marca||p.nr)+'</b><span>'+esc([p.classe,p.formulacao].filter(Boolean).join(' · '))+'</span>'+
      '<small>'+esc(p.ativos)+'</small>'+
      '<small style="opacity:.75">reg. '+esc(p.nr)+' · '+esc(p.titular)+'</small></button>';
  }).join('');
}
function agrofitLigarEscolher(nr, marca){
  if(!_agrofitCat) return;
  var m=AgrofitCore.paraItem(AgrofitCore.porRegistro(_agrofitCat,nr), marca);
  if(m.erro){ _agrofitErro=m.erro; _agLigPintaLista(); return; }
  _agLigSel=m; _itensPinta();
}
/* Os campos que o catálogo tem a dizer sobre este item, e como cada um está. */
function _agLigCampos(it, m){
  return [
    ['registro',    'Registro MAPA',      m.registro],
    ['titular',     'Titular',            m.titular],
    ['formulacao',  'Formulação',         m.formulacao],
    ['concentracao','Concentração',       m.concentracao],
    ['ativos',      'Ingrediente ativo',  m.ativos]
  ].map(function(c){
    var atual=String((it||{})[c[0]]||'').trim(), novo=String(c[2]||'').trim();
    return {campo:c[0], rotulo:c[1], atual:atual, novo:novo,
            vazio:(!atual && !!novo), diverge:(!!atual && !!novo && atual!==novo)};
  }).filter(function(c){ return c.novo; });
}
function agrofitLigarAplicar(itemId, campo){
  if(!_agLigSel) return;
  var c=_agLigCampos(itemPorId(itemId), _agLigSel).filter(function(x){ return x.campo===campo; })[0];
  if(!c) return;
  itemAtualizar(itemId, (function(){ var o={}; o[campo]=c.novo; return o; })());
  _itensPinta();
}
function agrofitLigarPreencherVazios(itemId){
  if(!_agLigSel) return;
  var it=itemPorId(itemId); if(!it) return;
  var patch={}, n=0;
  _agLigCampos(it,_agLigSel).forEach(function(c){ if(c.vazio){ patch[c.campo]=c.novo; n++; } });
  /* Os sinônimos só entram se o item ainda não tem nenhum: são as OUTRAS marcas
     do mesmo registro, e sobrescrever apelidos que a equipe usa seria perder
     informação que o catálogo não tem como conhecer. */
  if((_agLigSel.sinonimos||[]).length && !((it.sinonimos||[]).length)){
    patch.sinonimos=_agLigSel.sinonimos.slice(); n++;
  }
  if(!n){ alert('Não há campo vazio para preencher — o que diverge você aplica um a um.'); return; }
  itemAtualizar(itemId, patch);
  _itensPinta();
}
/* A IDADE DO CATÁLOGO. Ele é um retrato do dia em que foi destilado; um catálogo
   que envelhece calado acaba mentindo — produto cancelado pelo MAPA continua
   parecendo registrado. Então a data aparece, e depois de seis meses ela vira
   aviso: não bloqueia nada, só deixa de ser silêncio. */
function agrofitIdadeHtml(){
  var g=(_agrofitCat&&_agrofitCat.gerado)||'';
  if(!g) return '';
  var dias=null;
  try{ dias=Math.floor((Date.now()-new Date(g+'T00:00:00').getTime())/86400000); }catch(e){}
  var br=g; try{ br=isoToBR(g)||g; }catch(e){}
  var velho=(dias!=null && dias>180);
  return '<div class="it-hint" style="'+(velho?'color:#b07d18':'')+'">'+
    (velho?'⚠ ':'')+'Catálogo do Agrofit de '+esc(br)+
    (dias!=null?(' · '+dias+' dia'+(dias===1?'':'s')):'')+
    (velho?'. O MAPA atualiza todo dia; um catálogo antigo pode mostrar como registrado um produto já cancelado. Atualize o app; se a data não mudar, avise o administrador.':'.')+
    '</div>';
}
function _agLigHtml(it){
  if(_agLigItem!==it.id)
    return '<button class="it-btn alt" style="margin:2px 0 10px" onclick="agrofitLigarToggle('+esc(JSON.stringify(it.id))+')">'+
           (it.registro?'Conferir no Agrofit':'Ligar ao Agrofit')+'</button>';
  var h='<div class="it-agf-sel" style="margin-bottom:10px">'+
    '<div class="it-agf-selh"><b>Agrofit</b>'+
    '<button type="button" onclick="agrofitLigarToggle('+esc(JSON.stringify(it.id))+')">fechar</button></div>'+
    agrofitIdadeHtml()+
    '<div class="it-f" style="margin-top:6px"><input id="itAgLigQ" placeholder="marca, ingrediente ativo ou nº de registro" '+
    'value="'+esc(_agLigTermo||'')+'" oninput="agrofitLigarBusca()" autocomplete="off"></div>'+
    '<div id="itAgLigRes" class="it-agf-res">'+_agLigListaHtml()+'</div>';
  if(_agLigSel){
    var campos=_agLigCampos(it,_agLigSel);
    var vazios=campos.filter(function(c){ return c.vazio; }).length;
    var divs=campos.filter(function(c){ return c.diverge; });
    h+='<div style="border-top:1px solid rgba(47,111,72,.25);margin-top:6px;padding-top:6px">'+
       '<div style="font-size:11px;margin-bottom:4px"><b>'+esc(_agLigSel.nome)+'</b> · reg. '+esc(_agLigSel.registro)+'</div>';
    campos.forEach(function(c){
      var cor=c.diverge?'#fbbf24':(c.vazio?'#7fbf98':'#8a948e');
      h+='<div style="display:flex;justify-content:space-between;gap:8px;font-size:11px;padding:3px 0;border-top:1px solid rgba(255,255,255,.05)">'+
         '<span style="color:var(--gp-text-3,#8a948e);flex:0 0 34%">'+esc(c.rotulo)+'</span>'+
         '<span style="flex:1;min-width:0;text-align:right;color:'+cor+';word-break:break-word">'+esc(c.novo)+
         (c.diverge?('<br><span style="color:var(--gp-text-3,#8a948e)">atual: '+esc(c.atual)+'</span>'):'')+'</span>'+
         (c.diverge?('<button type="button" class="it-btn alt" style="padding:3px 7px;font-size:10px;flex:0 0 auto" onclick="agrofitLigarAplicar('+
            esc(JSON.stringify(it.id))+','+esc(JSON.stringify(c.campo))+')">usar</button>'):'')+
         '</div>';
    });
    if(divs.length)
      h+='<div class="it-hint" style="color:var(--ag-warn,#fbbf24)">'+divs.length+' '+_nP(divs.length,'campo difere','campos diferem')+' do que está cadastrado. Não sobrescrevo nada: aplique um a um se quiser.</div>';
    h+='<button class="it-btn" style="margin-top:7px;width:100%" onclick="agrofitLigarPreencherVazios('+esc(JSON.stringify(it.id))+')">'+
       'Preencher os '+vazios+' '+_nP(vazios,'campo vazio','campos vazios')+'</button>';
    h+='</div>';
  }
  return h+'</div>';
}

function _itemFichaHtml(id){
  if(id==='__novo__') return _itemNovoHtml();
  var it=itemPorId(id);
  if(!it) return '<div class="it-box"><div class="it-vazio">Item não encontrado.</div><button class="it-btn alt" onclick="itemVoltar()">Voltar</button></div>';
  var dup=itemPossiveisDuplicatas(it.nome, it.id);
  var h='<div class="it-box"><div class="it-top"><div class="it-t">'+esc(it.nome||'Novo item')+'</div>'+
        '<button class="it-x" onclick="fecharItens()" aria-label="Fechar">×</button></div>';
  h+='<button class="it-btn alt" onclick="itemVoltar()">‹ Todos os itens</button><div style="height:10px"></div>';
  h+='<button class="it-btn alt" data-ag-conhecimento-item="'+esc(it.id)+'">Resultados nos estudos</button>';
  h+=_agLigHtml(it);
  if(window.agFonteItemHtml)h+=agFonteItemHtml(it);

  /* Duplicata avisa, não funde. Fusão automática de cadastro é como se perde dado
     sem ninguém notar. */
  if(dup.length){
    h+='<div class="it-dup">⚠ Já existe '+(dup.length===1?'um item':'itens')+' com esse nome: '+
       esc(dup.map(function(d){return d.nome;}).join(', '))+
       '. Um mesmo produto cadastrado duas vezes deixa de ser identidade — confira antes de continuar.</div>';
  }

  h+='<div class="it-f"><label>Nome</label><input id="itNome" value="'+esc(it.nome||'')+'" placeholder="como o patrocinador chama" onchange="itemCampo(\''+_jsArg(it.id)+'\',\'nome\',this.value)"></div>';
  h+='<div class="it-row">'+
     '<div class="it-f"><label>Código experimental</label><input value="'+esc(it.codigo||'')+'" placeholder="ex.: XYZ-2026-01" onchange="itemCampo(\''+_jsArg(it.id)+'\',\'codigo\',this.value)"></div>'+
     '<div class="it-f"><label>Patrocinador / titular</label><input value="'+esc(it.titular||'')+'" onchange="itemCampo(\''+_jsArg(it.id)+'\',\'titular\',this.value)"></div>'+
     '</div>';
  h+='<div class="it-row">'+
     '<div class="it-f"><label>Tipo</label><select onchange="itemCampo(\''+_jsArg(it.id)+'\',\'tipo\',this.value)">'+
       ITEM_TIPOS.map(function(t){ return '<option value="'+t[0]+'"'+(t[0]===it.tipo?' selected':'')+'>'+esc(t[1])+'</option>'; }).join('')+'</select></div>'+
     '<div class="it-f"><label>Situação</label><select onchange="itemCampo(\''+_jsArg(it.id)+'\',\'situacao\',this.value)">'+
       ITEM_SITUACOES.map(function(t){ return '<option value="'+t[0]+'"'+(t[0]===it.situacao?' selected':'')+'>'+esc(t[1])+'</option>'; }).join('')+'</select></div>'+
     '</div>';
  h+='<div class="it-row">'+
     '<div class="it-f"><label>Formulação</label><input value="'+esc(it.formulacao||'')+'" placeholder="SC, WG, EC…" onchange="itemCampo(\''+_jsArg(it.id)+'\',\'formulacao\',this.value)"></div>'+
     '<div class="it-f"><label>Concentração</label><input value="'+esc(it.concentracao||'')+'" placeholder="ex.: 500 g/L" onchange="itemCampo(\''+_jsArg(it.id)+'\',\'concentracao\',this.value)"></div>'+
     '</div>';
  h+='<div class="it-row">'+
     '<div class="it-f"><label>Ingrediente(s) ativo(s)</label><input value="'+esc(it.ativos||'')+'" onchange="itemCampo(\''+_jsArg(it.id)+'\',\'ativos\',this.value)"></div>'+
     '<div class="it-f"><label>Registro (se houver)</label><input value="'+esc(it.registro||'')+'" onchange="itemCampo(\''+_jsArg(it.id)+'\',\'registro\',this.value)"></div>'+
     '</div>';
  /* Código cego: em ensaio de patrocinador o executor não pode ver a identidade. */
  h+='<div class="it-f"><label>Código cego <span style="text-transform:none;letter-spacing:0;font-weight:600;opacity:.7">— se preenchido, é ele que aparece no lugar do nome</span></label>'+
     '<input value="'+esc(it.codigoCego||'')+'" placeholder="ex.: T-04" onchange="itemCampo(\''+_jsArg(it.id)+'\',\'codigoCego\',this.value)"></div>';

  /* Doses */
  h+='<div class="it-t" style="font-size:13px;margin:14px 0 6px">Doses</div>';
  var ds=(it.doses||[]).filter(function(d){ return d.situacao==='ativa'; });
  if(!ds.length) h+='<div class="it-vazio">Nenhuma dose cadastrada. Sem dose, o item ainda pode ser escolhido — a dose se digita no protocolo.</div>';
  ds.forEach(function(d){
    h+='<div class="it-dose"><div><b>'+esc(doseTexto(d))+'</b>'+
       '<div class="it-sub">'+esc(doseOrigemRotulo(d.origem))+(d.documento?(' · '+esc(d.documento)):'')+'</div></div>'+
       '<button class="it-btn alt" style="padding:5px 9px;font-size:11px" onclick="itemDoseFora(\''+_jsArg(it.id)+'\',\''+_jsArg(d.id)+'\')">aposentar</button></div>';
  });
  h+='<div class="it-row" style="margin-top:8px">'+
     '<div class="it-f"><label>Cultura</label><input id="dsCultura" placeholder="qualquer, se em branco"></div>'+
     '<div class="it-f"><label>Alvo</label><input id="dsAlvo" placeholder="qualquer, se em branco"></div>'+
     '</div>';
  h+='<div class="it-row">'+
     '<div class="it-f"><label>Dose</label><input id="dsValor" inputmode="decimal" placeholder="0,8"></div>'+
     '<div class="it-f"><label>até (faixa)</label><input id="dsValorMax" inputmode="decimal" placeholder="opcional"></div>'+
     '<div class="it-f"><label>Unidade</label><select id="dsUnidade">'+_itemDoseUnidadeOptions(it.tipo==='adjuvante'?'% v/v':'L/ha')+'</select></div>'+
     '</div>';
  h+='<div class="it-row">'+
     '<div class="it-f"><label>Origem</label><select id="dsOrigem">'+
       DOSE_ORIGENS.map(function(o){ return '<option value="'+o[0]+'">'+esc(o[1])+'</option>'; }).join('')+'</select></div>'+
     '<div class="it-f"><label>Documento</label><input id="dsDoc" placeholder="bula, ficha técnica, e-mail do patrocinador"></div>'+
     '</div>';
  h+='<button class="it-btn" onclick="itemDoseNova(\''+_jsArg(it.id)+'\')">+ Adicionar dose</button>';

  h+=_itemLotesHtml(it);

  /* Onde este item já foi usado — a pergunta que o catálogo veio permitir. */
  var usos=itemOndeFoiUsado(it.id);
  if(usos.length){
    h+=_itemMatrizHtml(it.id);
    h+='<div class="it-t" style="font-size:13px;margin:14px 0 6px">Onde já foi usado ('+usos.length+')</div>';
    usos.forEach(function(u){
      h+='<div class="it-sub" style="padding:3px 0">'+esc(u.estudo+' · '+u.quadra+(u.cultura?(' · '+u.cultura):'')+' · '+u.tratamento+
         (u.componente?(' · componente '+u.componente):'')+(u.dose?(' · '+u.dose):'')+(u.lote?(' · lote '+u.lote):''))+
         (u.historico?' <span style="color:var(--ag-info,#8fb6d8)">vínculo histórico</span>':'')+
         (u.finalizado?' <span style="color:var(--gp-text-3,#7ca88a)">✓ finalizado</span>':'')+'</div>';
    });
  }

  h+='<div style="margin-top:14px;display:flex;gap:8px">'+
     '<button class="it-btn alt" onclick="itemVoltar()">Concluir</button>'+
     '<button class="it-btn alt" style="color:var(--ag-err,#d79a8a)" onclick="itemApagar(\''+_jsArg(it.id)+'\')">Excluir item</button></div>';
  return h+'</div>';
}

function itemCampo(id, campo, v){
  var val=String(v||'').trim();
  if(campo==='nome'&&!val){ alert('O item precisa ter um nome.'); _itensPinta(); return; }
  itemAtualizar(id, (function(){ var o={}; o[campo]=val; return o; })()); _itensPinta();
}
function itemDoseFora(id, doseId){ itemDoseAposentar(id, doseId); _itensPinta(); }
function itemApagar(id){
  var it=itemPorId(id); if(!it) return;
  var usos=itemOndeFoiUsado(id);
  if(usos.length){ alert('Este item está em '+usos.length+' '+_nP(usos.length,'tratamento','tratamentos')+' de estudo. Excluí-lo deixaria esses tratamentos sem identidade.\n\nDesligue-o desses tratamentos antes, ou marque a situação como "Cancelado".'); return; }
  if(!confirm('Excluir "'+(it.nome||id)+'" do banco de itens?')) return;
  itemExcluir(id); _itemAberto=null; _itensPinta();
}
function itemDoseNova(id){
  function v(x){ var el=document.getElementById(x); return el?String(el.value||'').trim():''; }
  if(!v('dsValor')){ alert('Informe a dose.'); return; }
  var r=itemDoseAdicionar(id, {cultura:v('dsCultura'), alvo:v('dsAlvo'), valor:v('dsValor'),
    valorMax:v('dsValorMax'), unidade:v('dsUnidade')||'L/ha',
    origem:v('dsOrigem')||'manual', documento:v('dsDoc')});
  if(!r||r.erro){ alert((r&&r.erro)||'Não foi possível adicionar a dose.'); return; }
  _itensPinta();
}
function itemLoteAbrir(loteId){ _loteAberto=loteId; _itensPinta(); }
function itemLoteVoltar(){ _loteAberto=null; _itensPinta(); }
function _itemCampoValor(id){var e=document.getElementById(id);return e?String(e.value||'').trim():'';}
function itemLoteNovoUI(itemId){
  var r=itemLoteNovo(itemId,{codigo:_itemCampoValor('ltCodigo'),recebidoEm:_itemCampoValor('ltRecebido'),
    quantidade:_itemCampoValor('ltQtd'),unidade:_itemCampoValor('ltUnidade'),validade:_itemCampoValor('ltValidade'),
    fornecedor:_itemCampoValor('ltFornecedor'),documento:_itemCampoValor('ltDocumento'),
    armazenamento:_itemCampoValor('ltArmazenamento')});
  if(!r||r.erro){alert((r&&r.erro)||'Não foi possível cadastrar o lote.');return;}
  _loteAberto=r.id;_itensPinta();
}
function itemLoteEventoUI(itemId,loteId){
  var tipo=_itemCampoValor('ltEvTipo'),destino=_itemCampoValor('ltEvDestino');
  var r=itemLoteEvento(itemId,loteId,{tipo:tipo,quantidade:_itemCampoValor('ltEvQtd'),
    em:_itemCampoValor('ltEvData'),documento:_itemCampoValor('ltEvDoc'),
    origem:(tipo==='entrada'?destino:''),destino:(tipo==='entrada'?'':destino),
    estudoId:_itemCampoValor('ltEvEstudo'),tratamentoId:_itemCampoValor('ltEvTrat'),obs:_itemCampoValor('ltEvObs')});
  if(!r||r.erro){alert((r&&r.erro)||'Não foi possível registrar o evento.');return;}
  _itensPinta();
}

/* ---- Ligação com o tratamento ----
   O tratamento continua tendo t.produto (texto) porque trinta e tantos estudos já
   existem com ele preenchido, e apagá-los para "modernizar" seria destruir dado real.
   O que entra é t.itemId ao lado: quando existe, MANDA; quando não, o texto continua
   valendo exatamente como sempre valeu.

   É essa convivência que permite migrar sem migração — o estudo antigo segue
   funcionando, e o novo ganha identidade. */
function tratItem(t){ return (t&&t.itemId)?itemPorId(t.itemId):null; }

/* O nome que aparece na tela. Item ligado manda; senão, o texto digitado. E código
   cego, quando existe, esconde a identidade de quem não deve vê-la. */
function _itemParaSigilo(id){
  try{ return (id&&typeof ITENS!=='undefined'&&ITENS&&ITENS[id])||null; }catch(e){ return null; }
}
function _itemVinculoTrat(s,t,c){
  try{
    if(!s||!s.id||!t||!t.id||typeof ITENS==='undefined'||!ITENS) return null;
    var norm=function(x){ return String(x||'').trim().toLowerCase(); };
    var cId=(c&&c.id)||'', cNome=norm(c&&(c.nome||c.produto)||(!c&&t.produto)||''), ks=Object.keys(ITENS), hit=null;
    ks.some(function(id){
      var it=ITENS[id]; if(!it||!Array.isArray(it.vinculosHistoricos)) return false;
      var v=it.vinculosHistoricos.some(function(x){
        if(!x||x.estudoId!==s.id||x.tratamentoId!==t.id) return false;
        if(cId) return (x.componenteId||'')===cId;
        if(!c) return !x.componenteId;
        return !x.componenteId && cNome && norm(it.nome)===cNome;
      });
      if(v){ hit=it; return true; }
      return false;
    });
    return hit;
  }catch(e){ return null; }
}
function tratProdutoNome(t, revelar){
  var it=tratItem(t);
  if(it){
    if(it.codigoCego && !revelar) return it.codigoCego;
    return it.nome||((t&&t.produto)||'');
  }
  if(Array.isArray(t&&t.componentes)&&t.componentes.length){
    var ns=t.componentes.map(function(c){
      if(!c) return '';
      var ci=null; try{ ci=c.itemId?itemPorId(c.itemId):null; }catch(e){}
      if(ci&&ci.codigoCego&&!revelar) return ci.codigoCego;
      return ci?(ci.nome||c.nome||c.produto||''):(c.nome||c.produto||'');
    }).filter(Boolean);
    if(ns.length) return ns.join(' + ');
  }
  return (t&&t.produto)||'';
}

/* NOME QUE SAI DO APP (planilha, ARM, gráficos, resumo): com item cego, o
   código cego, também em mistura, e sem ativo nem concentração. Estudo
   finalizado sai como foi entregue (escolha do Victor, 27/12). */
function tratExportado(s,t){
  var o={nome:(t&&t.produto)||'', ia:(t&&(t.ingredienteAtivo||t.ia))||'', concentracao:(t&&t.concentracao)||'', concentracaoAtivo:(t&&t.concentracaoAtivo)||'', cego:false};
  if(!t||(s&&s.finalizacao)) return o;
  var it=null; try{ it=tratItem(t)||_itemParaSigilo(t.itemId)||_itemVinculoTrat(s,t,null); }catch(e){}
  if(it&&it.codigoCego){ o.nome=it.codigoCego; o.cego=true; }
  else if(Array.isArray(t.componentes)&&t.componentes.length){
    var algum=false, ns=t.componentes.map(function(c){
      var ci=null; try{ ci=(c&&c.itemId?(itemPorId(c.itemId)||_itemParaSigilo(c.itemId)):null)||_itemVinculoTrat(s,t,c); }catch(e){}
      if(ci&&ci.codigoCego){ algum=true; return ci.codigoCego; }
      return (c&&(c.nome||c.produto))||'';
    });
    if(algum){ o.nome=ns.filter(Boolean).join(' + '); o.cego=true; }
  }
  if(o.cego){ o.ia='—'; o.concentracao=''; o.concentracaoAtivo=''; }
  return o;
}
function tratNomeExportado(s,t){ var x=tratExportado(s,t); return x.nome; }

/* Liga um tratamento a um item do catálogo. Guarda o texto original em
   produtoOriginal: se alguém ligou ao item errado, o que estava escrito no protocolo
   não se perdeu. */
function tratLigarItem(t, itemId, doseId){
  if(!t) return null;
  var it=itemPorId(itemId); if(!it) return null;
  if(t.itemId && t.itemId!==it.id) delete t.loteRef;
  if(t.produto && !t.produtoOriginal) t.produtoOriginal=t.produto;
  t.itemId=it.id;
  t.produto=it.nome||t.produto;
  if(doseId){
    var d=(itemDoses(it.id)||[]).filter(function(x){ return x.id===doseId; })[0];
    if(d){
      /* SNAPSHOT. A dose vai COPIADA para o tratamento, não referenciada: se a bula
         mudar no ano que vem, o ensaio antigo tem de continuar dizendo o que ele
         realmente usou. Referência viva reescreveria a história. */
      t.dose=(d.valor!=null?String(d.valor).replace('.',','):'')+(d.unidade?(' '+d.unidade):'');
      t.doseRef={
        itemId:it.id, doseId:d.id, cultura:d.cultura, alvo:d.alvo,
        valor:d.valor, valorMax:d.valorMax, unidade:d.unidade,
        origem:d.origem, documento:d.documento, pagina:d.pagina,
        congeladoEm:Date.now()
      };
    }
  }
  return t;
}
function tratDesligarItem(t){
  if(!t) return;
  delete t.itemId; delete t.doseRef; delete t.loteRef;
  if(t.produtoOriginal){ t.produto=t.produtoOriginal; delete t.produtoOriginal; }
}
function tratLigarLote(t,loteId){
  if(!t||!t.itemId) return null;
  if(!loteId){ delete t.loteRef; return t; }
  var lote=itemLotePorId(t.itemId,loteId); if(!lote) return null;
  t.loteRef={itemId:t.itemId,loteId:lote.id,codigo:lote.codigo,unidade:lote.unidade,
             selecionadoEm:Date.now()};
  return t;
}

/* A dose escolhida bate com o que a bula registra? Não bloqueia — ensaio
   experimental existe para sair da bula. Mas marca, e pede justificativa. */
function tratDoseForaDaBula(t, study){
  var r=t&&t.doseRef; if(!r || r.origem!=='bula') return false;
  var v=_calcNum(t.dose);
  if(!(v>0)) return false;
  var min=(r.valor!=null&&isFinite(r.valor))?r.valor:null;
  var max=(r.valorMax!=null&&isFinite(r.valorMax))?r.valorMax:min;
  if(min==null) return false;
  /* A faixa da bula está na unidade DELA. Com unidade por tratamento, a dose
     pode estar escrita noutra ("500 mL/ha" contra 0,5–0,8 L/ha): converte antes
     de comparar, senão a dose certa saía "fora da bula" e a errada passava. */
  var D=(typeof window!=='undefined')?window.DoseCore:null;
  var u=(typeof doseUnidadeDe==='function')?doseUnidadeDe(study||null, t.dose):'';
  if(!u && /[a-zA-Z%]/.test(String(t.dose||''))){
    var norm=String(t.dose||'').toLowerCase().replace(/\s+/g,'');
    if(D && typeof D.unidades==='function'){
      var us=D.unidades().slice().sort(function(a,b){ return b.length-a.length; });
      for(var i=0;i<us.length;i++){
        if(norm.indexOf(us[i].toLowerCase().replace(/\s+/g,''))>=0){ u=us[i]; break; }
      }
    } else if(r.unidade){
      var uNorm=String(r.unidade).toLowerCase().replace(/\s+/g,'');
      if(norm.indexOf(uNorm)>=0 && norm.slice(-uNorm.length)===uNorm) u=r.unidade;
    }
    if(!u) return true;
  }
  if(u && r.unidade && u!==r.unidade){
    if(!D || !D.converter) return true;
    var cv=D.converter(v, u, r.unidade);
    if(!cv || cv.erro || !isFinite(cv.valor)) return true;
    v=cv.valor;
  }
  return (v<min-1e-9 || v>max+1e-9);
}

/* Onde mais este item foi testado. É a pergunta que o catálogo veio permitir, e ela
   só é respondível porque o item tem ID — com texto livre, "Sankari" e "SANKARI
   500 SC" nunca se encontrariam. */
/* ---- Matriz Item x Dose ----
   "Onde foi usado" e uma lista; a pergunta de pesquisa e outra: EM QUE DOSES este
   item ja foi testado, e quantas vezes cada uma. So da para responder isso agora
   porque o item virou identidade — antes, "Sankari" e "sankari" eram dois produtos.

   A regra dura vem do motor de doses: 0,4 L/ha e 400 mL/ha sao a MESMA dose e tem
   de cair na mesma linha; 0,4 L/ha e 2 mL/L NAO sao comparaveis e nao podem cair na
   mesma escada. Empilhar as duas num grafico bonito seria inventar uma serie que
   nao existe. */

/* Le a dose como ela foi ESCRITA. _calcDoseUnit() forca tudo para unidade por area
   — o que serve ao calculo de calda de campo, mas aqui leria "2 mL/L" (concentracao
   na calda) como "2 mL/ha" (dose por hectare): coisas diferentes por tres ordens de
   grandeza. Aqui "nao sei qual e a unidade" e uma resposta valida, e melhor do que
   um palpite. */
function _doseLer(raw){
  var DC=window.DoseCore; if(!DC) return null;
  var s=String(raw==null?'':raw).trim();
  if(!s) return null;
  /* Dose de mistura ("0,5 L/ha + 0,2 % v/v"): o número vinha do primeiro
     componente e a unidade da mais longa achada na frase inteira, de outro, e
     a dose ia para a família errada. Sem saber de qual componente é, não lê. */
  if(s.indexOf('+')>=0) return null;
  var val=_calcNum(s);
  if(!(val>0)) return null;
  var norm=s.toLowerCase().replace(/\s+/g,'');
  /* Da unidade mais longa para a mais curta: senao "mL/ha" seria capturado por
     "L/ha" e "% v/v" viraria outra coisa. */
  var us=DC.unidades().slice().sort(function(a,b){ return b.length-a.length; });
  var achada=null;
  for(var i=0;i<us.length;i++){
    if(norm.indexOf(us[i].toLowerCase().replace(/\s+/g,''))>=0){ achada=us[i]; break; }
  }
  if(!achada) return null;
  var c=DC.canonico(val, achada);
  if(!c) return null;
  return {valor:val, unidade:achada, canonico:c, alvo:(DC.UNIDADES[achada].alvo||null)};
}

/* Por que uma dose nao entrou na matriz. Dizer "nao entendi" e pior do que dizer o
   que falta: com o motivo, a pessoa corrige o dado. */
function _doseMotivo(raw){
  var s=String(raw==null?'':raw).trim();
  if(!s) return 'sem dose registrada';
  if(s.indexOf('+')>=0) return 'dose de mistura: a dose de cada componente está na receita do tratamento';
  if(!(_calcNum(s)>0)) return 'sem número legível';
  if(/%/.test(s)) return '"%" sozinho não diz se é v/v (volume) ou m/v (massa) — são doses diferentes';
  return 'unidade não reconhecida';
}

function itemMatrizDose(itemId){
  var DC=window.DoseCore;
  var usos=(typeof itemOndeFoiUsado==='function')?itemOndeFoiUsado(itemId):[];
  var blocos={}, naoLidas=[];

  usos.forEach(function(u){
    /* "50" num estudo que declara mL/ha É 50 mL/ha: o número puro herda a
       unidade do estudo (uso 2, #70), como no cálculo e no relatório. */
    var dRaw=u.dose;
    try{ var _st=_estudoDe(u.qid,u.estudoId||u.sid); if(_st&&_st.doseUnidade&&/^\s*\d[\d.,]*\s*$/.test(String(dRaw||''))) dRaw=String(dRaw).trim()+' '+_st.doseUnidade; }catch(e){}
    var d=DC?_doseLer(dRaw):null;
    if(!d){ naoLidas.push({uso:u, motivo:_doseMotivo(dRaw)}); return; }
    /* "planta", "placa" e "vaso" compartilham a base mL/alvo, mas uma planta nao e
       uma placa: o alvo entra na chave, senao dose de casa de vegetacao se somaria
       com dose de bancada. */
    var bk=d.canonico.unidade+'@'+(d.alvo||'-');
    if(!blocos[bk]) blocos[bk]={chave:bk, familia:d.canonico.familia, base:d.canonico.unidade,
                                alvo:d.alvo, linhas:{}, usos:0};
    var b=blocos[bk];
    b.usos++;
    var lk=d.canonico.valor.toFixed(6);
    if(!b.linhas[lk]) b.linhas[lk]={valor:d.canonico.valor, base:d.canonico.unidade,
                                    grafias:{}, usos:[], estudos:{}, culturas:{}, finalizados:0};
    var ln=b.linhas[lk];
    ln.grafias[String(u.dose||'').trim()]=(ln.grafias[String(u.dose||'').trim()]||0)+1;
    ln.usos.push(u);
    ln.estudos[u.estudoId]=1;
    if(u.cultura) ln.culturas[u.cultura]=1;
    if(u.finalizado) ln.finalizados++;
  });

  var out=Object.keys(blocos).map(function(bk){
    var b=blocos[bk];
    b.linhas=Object.keys(b.linhas).map(function(lk){
      var ln=b.linhas[lk];
      var gs=Object.keys(ln.grafias).sort(function(a,c){ return ln.grafias[c]-ln.grafias[a]; });
      ln.texto=gs[0]||DC.formatar(ln.valor, ln.base);
      ln.grafiasLista=gs;
      ln.nUsos=ln.usos.length;
      ln.nEstudos=Object.keys(ln.estudos).length;
      ln.culturasLista=Object.keys(ln.culturas);
      return ln;
    }).sort(function(a,c){ return a.valor-c.valor; });   /* a escada, de baixo para cima */
    b.rotulo=(b.alvo?('por '+b.alvo):(b.familia==='area'?'por área':(b.familia==='calda'?'na calda':b.familia)));
    return b;
  }).sort(function(a,c){ return c.usos-a.usos; });

  return {blocos:out, naoLidas:naoLidas,
          /* Mais de um bloco significa que NAO existe uma escada unica. Quem ler o
             relatorio precisa saber disso antes de comparar dose com dose. */
          comparavel:(out.length<=1),
          nUsos:usos.length};
}

function itemOndeFoiUsado(itemId){
  var out=[],vistos={};
  if(typeof data==='undefined'||!data) return out;
  function incluir(u,chave){ if(vistos[chave])return; vistos[chave]=1; out.push(u); }
  Object.keys(data).forEach(function(qid){
    if(qid==='__config') return;
    ((data[qid]||{}).estudos||[]).forEach(function(st){
      (st.tratamentos||[]).forEach(function(t){
        if(!t) return;
        var base={qid:qid, quadra:(typeof quadraNome==='function'?quadraNome(qid):qid),
                  estudoId:st.id, estudo:(st.codigo||st.nome||st.id),
                  cultura:(typeof studyCultura==='function'?studyCultura(st,data[qid]||{}):''),
                  tratamento:t.id,
                  finalizado:(typeof estudoFinalizado==='function'?!!estudoFinalizado(st):false)};
        var cs=Array.isArray(t.componentes)?t.componentes:[];
        /* Receita estruturada manda sobre o item simples possivelmente deixado por
           uma versão antiga do editor. Cada componente leva SUA dose; usar t.dose
           aqui produziria "0,8 L/ha + 0,1 %" como se fosse a dose do adjuvante. */
        if(cs.length){
          cs.forEach(function(c){
            if(!c||c.itemId!==itemId)return;
            var dose=(c.valor!=null?String(c.valor).replace('.',','):'')+(c.unidade?(' '+c.unidade):'');
            incluir(Object.assign({},base,{dose:dose,origem:((c.doseRef&&c.doseRef.origem)||null),
              componente:(c.nome||''),componenteId:c.id,lote:((c.loteRef&&c.loteRef.codigo)||'')}),
              [qid,st.id,t.id,c.id||c.itemId].join('|'));
          });
        }else if(t.itemId===itemId){
          incluir(Object.assign({},base,{dose:(t.dose||''),origem:((t.doseRef&&t.doseRef.origem)||null),
            lote:((t.loteRef&&t.loteRef.codigo)||'')}),[qid,st.id,t.id,''].join('|'));
        }
      });
    });
  });
  /* Estudos finalizados conciliados externamente entram no mesmo relatório, sem
     que uma única propriedade do tratamento assinado tenha sido alterada. */
  var historicos=(typeof itemVinculosHistoricos==='function')?itemVinculosHistoricos(itemId):[];
  historicos.forEach(function(v){
    incluir({qid:v.qid,quadra:v.quadra||v.qid,estudoId:v.estudoId,estudo:v.estudo||v.estudoId,
      cultura:v.cultura||'',tratamento:v.tratamentoId,dose:v.dose||'',origem:v.origem||'historica',
      finalizado:true,historico:true,produtoOriginal:v.produtoOriginal||''},
      [v.qid,v.estudoId,v.tratamentoId,v.componenteId||''].join('|'));
  });
  return out;
}
