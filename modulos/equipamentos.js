/* AGRACTA — FICHAS DE EQUIPAMENTO (CALIBRAÇÃO E MANUTENÇÃO)
 *
 * A tela e o armazenamento das fichas (o motor é vendor/equipamentos-core.js):
 * um cadastro por aparelho, com patrimônio, intervalos e o histórico de
 * calibração, verificação, manutenção, ocorrências e situação. Menu → Dados →
 * Equipamentos.
 *
 * ONDE MORA: coleção GLOBAL `equipamentos`, como o banco de itens — o aparelho
 * é da organização, não de uma quadra. Um documento por aparelho na nuvem, com
 * mapa de carimbos e lápides para o merge (modulos/sync-mescla.js e
 * firebase-sync.js). Na junção, os registros de duas cópias se UNEM por id.
 *
 * NA APLICAÇÃO: o campo "Equipamento" das condições ganha a escolha de um
 * aparelho da ficha. A aplicação grava o id e um retrato do aparelho naquele
 * dia (calibração, vencimento, estado). Aparelho vencido, não conforme ou sem
 * ficha NUNCA impede o registro: o app avisa e o aviso fica gravado.
 *
 * Script clássico, carregado antes do app.js. Ao carregar, só lê do aparelho
 * as lápides; o resto roda quando as funções são chamadas.
 */

var EQUIP_KEY='agracta-equip-v1', EQUIPTS_KEY='agracta-equip-ts-v1', DELEQUIP_KEY='agracta-equip-del-v1';
var EQUIP=null, EQUIP_TS=null;
var _delEquip=(function(){ try{ return JSON.parse(localStorage.getItem(DELEQUIP_KEY)||'{}')||{}; }catch(e){ return {}; } })();

function ensureEquip(){
  if(!EQUIP){ try{ EQUIP=JSON.parse(localStorage.getItem(EQUIP_KEY)||'{}')||{}; }catch(e){ EQUIP={}; } }
  if(!EQUIP_TS){ try{ EQUIP_TS=JSON.parse(localStorage.getItem(EQUIPTS_KEY)||'{}')||{}; }catch(e){ EQUIP_TS={}; } }
  return EQUIP;
}
function saveEquip(){
  try{ localStorage.setItem(EQUIP_KEY, JSON.stringify(EQUIP||{})); }catch(e){ window._agractaLocalAtrasado=true; }
  try{ localStorage.setItem(EQUIPTS_KEY, JSON.stringify(EQUIP_TS||{})); }catch(e){ window._agractaLocalAtrasado=true; }
  try{ localStorage.setItem(DELEQUIP_KEY, JSON.stringify(_delEquip||{})); }catch(e){}
}
function equipLista(){
  ensureEquip();
  return Object.keys(EQUIP).filter(function(id){ return !_delEquip[id] && EQUIP[id]; })
    .map(function(id){ return EQUIP[id]; })
    .sort(function(a,b){ return String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'); });
}
function equipPorId(id){ ensureEquip(); return (id&&!_delEquip[id])?(EQUIP[id]||null):null; }
function _equipAgora(){ try{ return _agoraTS(); }catch(e){ return Date.now(); } }
function _equipHoje(){ try{ return todayISO(); }catch(e){ return new Date().toISOString().slice(0,10); } }
function _equipAutor(){
  var a={por:'',nome:''};
  try{ a=_pvAutor(); }catch(e){ try{ a.nome=_currentUserName()||''; }catch(_){} }
  return {por:a.por||'', nome:a.nome||'', ts:_equipAgora()};
}
function _equipGuardar(eq){
  ensureEquip();
  var _ant=Math.max(Number(EQUIP_TS[eq.id])||0, Number(_delEquip[eq.id])||0);
  delete _delEquip[eq.id];
  EQUIP[eq.id]=eq;
  EQUIP_TS[eq.id]=Math.max(Number(eq._ts)||0, _equipAgora(), _ant+1);
  saveEquip();
  try{ if(typeof save==='function') save(); }catch(e){}
  return eq;
}
/* Só sai da lista o cadastro que nunca teve registro nem uso: o resto vira
   "Baixado", que é registro com data e motivo. */
function equipPodeExcluir(id){
  var eq=equipPorId(id), C=window.EquipamentosCore; if(!eq||!C) return false;
  if((eq.eventos||[]).some(function(e){ return e.tipo!=='cadastro' && e.tipo!=='edicao'; })) return false;
  try{ if(C.usos((typeof data!=='undefined'?data:{}), id).length) return false; }catch(e){}
  return true;
}
function equipExcluir(id){
  if(!equipPodeExcluir(id)) return false;
  _delEquip[id]=Math.max(_equipAgora(), (Number(EQUIP_TS[id])||0)+1);
  saveEquip();
  try{ if(typeof save==='function') save(); }catch(e){}
  return true;
}

/* ===================== TELA ============================================ */
var _eqAberto=null, _eqBusca='', _eqSoPendentes=false;

function _eqOvl(){
  try{ _itensCss(); }catch(e){}
  _eqCss();
  var o=document.getElementById('equipOvl');
  if(!o){ o=document.createElement('div'); o.id='equipOvl'; o.className='it-ovl';
    o.onclick=function(e){ if(e.target===o) fecharEquipamentos(); }; document.body.appendChild(o); }
  return o;
}
function _eqCss(){
  if(document.getElementById('equipCss')) return;
  var s=document.createElement('style'); s.id='equipCss';
  s.textContent=
   '.eq-tag{font-size:10px;font-weight:800;border-radius:5px;padding:2px 7px;white-space:nowrap;border:1px solid}'+
   '.eq-apto{color:var(--ag-ok,#3f9a62);border-color:rgba(63,154,98,.4);background:rgba(63,154,98,.10)}'+
   '.eq-atencao{color:var(--ag-warn,#b07d18);border-color:rgba(176,125,24,.45);background:rgba(176,125,24,.10)}'+
   '.eq-nao_apto{color:var(--ag-bad,#c0392b);border-color:rgba(192,57,43,.45);background:rgba(192,57,43,.09)}'+
   '.eq-fora_de_uso,.eq-baixado,.eq-manutencao{color:var(--text-3,#7f9085);border-color:var(--border,#26322b)}'+
   '.eq-sec{font-size:10.5px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:var(--text-3,#7f9085);margin:14px 0 6px}'+
   '.eq-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:7px}'+
   '.eq-prazo{border:1px solid var(--border,#26322b);border-radius:10px;padding:8px 10px;background:var(--surface-2,#0c1210);font-size:12px;line-height:1.4}'+
   '.eq-prazo b{display:block;font-size:12.5px}'+
   '.eq-acoes{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.eq-acoes .it-btn{padding:8px 11px;font-size:12px}'+
   '.eq-ev{border-left:3px solid var(--border,#26322b);padding:5px 9px;margin-bottom:6px;font-size:12px;line-height:1.45}'+
   '.eq-ev.an{opacity:.55}.eq-ev.an .eq-evt{text-decoration:line-through}'+
   '.eq-ev small{color:var(--text-3,#7f9085)}.eq-ev button{background:none;border:0;color:var(--text-3,#7f9085);text-decoration:underline;cursor:pointer;font:inherit;font-size:11px;padding:0;margin-left:6px}'+
   '.eq-dados{width:100%;border-collapse:collapse;font-size:12px}.eq-dados td{padding:4px 6px;border-bottom:1px solid var(--border,#26322b);vertical-align:top}.eq-dados td:first-child{color:var(--text-3,#7f9085);width:38%}'+
   '.eq-aviso{font-size:11.5px;line-height:1.45;margin-top:5px;color:var(--ag-warn,#b07d18)}';
  document.head.appendChild(s);
}
function abrirEquipamentos(id){
  if(typeof closeMainMenu==='function') try{ closeMainMenu(); }catch(e){}
  if(!window.EquipamentosCore){ alert('O módulo de equipamentos não carregou. Atualize o app.'); return; }
  ensureEquip(); _eqAberto=(id&&equipPorId(id))?id:null;
  var o=_eqOvl(); o.style.display='flex'; _eqPinta();
}
function fecharEquipamentos(){ var o=document.getElementById('equipOvl'); if(o) o.style.display='none'; _eqAberto=null; }
function _eqBuscar(v){ _eqBusca=v||''; _eqPinta(); var b=document.getElementById('eqBusca'); if(b){ b.focus(); try{ b.setSelectionRange(b.value.length,b.value.length); }catch(e){} } }
function _eqFiltrar(){ _eqSoPendentes=!_eqSoPendentes; _eqPinta(); }
function equipAbrir(id){ _eqAberto=id; _eqPinta(); var o=document.getElementById('equipOvl'); if(o) o.scrollTop=0; }
function equipVoltar(){ _eqAberto=null; _eqPinta(); }
function _eqTag(e){ return '<span class="eq-tag eq-'+esc(e.geral)+'">'+esc(e.rotulo)+'</span>'; }

function _eqPinta(){
  var o=document.getElementById('equipOvl'); if(!o) return;
  if(_eqAberto && equipPorId(_eqAberto)){ o.innerHTML=_eqFichaHtml(equipPorId(_eqAberto)); return; }
  _eqAberto=null;
  var C=window.EquipamentosCore, hoje=_equipHoje(), todos=equipLista();
  var estados={}; todos.forEach(function(eq){ estados[eq.id]=C.estado(eq,hoje); });
  var pend=todos.filter(function(eq){ var g=estados[eq.id].geral; return g==='nao_apto'||g==='atencao'; }).length;
  var q=normStr(_eqBusca);
  var lista=todos.filter(function(eq){
    if(_eqSoPendentes){ var g=estados[eq.id].geral; if(g!=='nao_apto'&&g!=='atencao') return false; }
    if(!q) return true;
    return [eq.nome,eq.patrimonio,eq.fabricante,eq.modelo,eq.serie,eq.local,C.tipoRotulo(eq.tipo)].some(function(v){ return normStr(v).indexOf(q)>=0; });
  });
  var h='<div class="it-box"><div class="it-top"><div class="it-t">Equipamentos</div>'+
        '<button class="it-x" onclick="fecharEquipamentos()" aria-label="Fechar">×</button></div>';
  h+='<div class="it-hint" style="margin-top:-4px">Uma ficha por aparelho, com calibração, verificação e manutenção. Usar a ficha é opcional: nada aqui impede registrar uma aplicação.</div>';
  h+='<input class="it-busca" id="eqBusca" placeholder="Nome, patrimônio, modelo ou local" value="'+esc(_eqBusca)+'" oninput="_eqBuscar(this.value)">';
  h+='<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="it-btn" onclick="equipCadastrar()">+ Cadastrar equipamento</button>';
  if(todos.length) h+='<button class="it-btn alt" onclick="_eqFiltrar()">'+(_eqSoPendentes?'Mostrar todos':('Só pendentes ('+pend+')'))+'</button>';
  h+='</div><div style="margin-top:12px">';
  if(!lista.length){
    h+='<div class="it-vazio">'+(todos.length?'Nenhum equipamento com esse filtro.':'Nenhum equipamento cadastrado ainda. Cadastre balança, pulverizador, Potter, estação e drone para acompanhar calibração e manutenção.')+'</div>';
  }
  lista.forEach(function(eq){
    var e=estados[eq.id];
    h+='<div class="it-lin" data-eq="'+esc(eq.id)+'" onclick="equipAbrir(\''+_jsArg(eq.id)+'\')">'+
       '<div><div class="it-nome">'+esc(eq.nome)+(eq.patrimonio?(' <span style="opacity:.6;font-weight:600">'+esc(eq.patrimonio)+'</span>'):'')+'</div>'+
       '<div class="it-sub">'+esc([C.tipoRotulo(eq.tipo), eq.local].filter(Boolean).join(' · '))+
       (e.motivos.length?(' · '+esc(e.motivos.join('; '))):'')+'</div></div>'+_eqTag(e)+'</div>';
  });
  h+='</div></div>';
  o.innerHTML=h;
}

function _eqPrazoHtml(p){
  var C=window.EquipamentosCore, t;
  if(p.status==='nao_exigido') return '';
  if(p.status==='sem_registro') t='Sem registro · exigida a cada '+p.intervalo+' dias';
  else if(p.status==='nao_conforme') t='Não conforme em '+C.brData(p.ultimo.data);
  else if(p.status==='registrada') t='Última em '+C.brData(p.ultimo.data)+' · sem vencimento';
  else t='Última em '+C.brData(p.ultimo.data)+' · '+(p.dias<0?('vencida em '+C.brData(p.vence)):('vence em '+C.brData(p.vence)+(p.dias===0?' (hoje)':(' ('+p.dias+' '+_nP(p.dias,'dia','dias')+')'))));
  var cor={sem_registro:'nao_apto',nao_conforme:'nao_apto',vencida:'nao_apto',vence_logo:'atencao',em_dia:'apto',registrada:'apto'}[p.status]||'';
  return '<div class="eq-prazo"><b>'+esc(p.rotulo)+'</b><span class="eq-'+cor+'" style="border:0;background:none">'+esc(t)+'</span></div>';
}
function _eqEventoHtml(eq, ev){
  var C=window.EquipamentosCore, an=!!ev.anulado;
  var h='<div class="eq-ev'+(an?' an':'')+'" data-ev="'+esc(ev.id)+'"><div class="eq-evt"><b>'+esc(C.brData(ev.data))+' · '+esc(C.EVENTOS[ev.tipo]||ev.tipo)+'</b>';
  var det=C.eventoTexto(ev); if(det) h+=' — '+esc(det);
  h+='</div><small>'+esc(ev.nome||ev.por||'')+(ev.ts?(' · registrado em '+esc(_eqQuando(ev.ts))):'')+'</small>';
  if(an) h+='<div><small>Anulado: '+esc(ev.anulado.motivo)+' · '+esc(ev.anulado.nome||ev.anulado.por||'')+'</small></div>';
  else if(ev.tipo!=='cadastro'&&ev.tipo!=='edicao') h+='<button onclick="equipAnular(\''+_jsArg(eq.id)+'\',\''+_jsArg(ev.id)+'\')">anular</button>';
  return h+'</div>';
}
/* No fuso do Agracta, como a trilha do estudo (antes saía na hora do aparelho). */
function _eqQuando(ts){ try{ if(typeof _agFormatDateTime==='function') return _agFormatDateTime(new Date(ts)); return new Date(ts).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}); }catch(e){ return ''; } }
function _eqUsos(id){ try{ return window.EquipamentosCore.usos((typeof data!=='undefined'?data:{}), id); }catch(e){ return []; } }

function _eqFichaHtml(eq){
  var C=window.EquipamentosCore, hoje=_equipHoje(), e=C.estado(eq,hoje), a='\''+_jsArg(eq.id)+'\'';
  var h='<div class="it-box"><div class="it-top"><button class="it-btn alt" style="padding:6px 10px" onclick="equipVoltar()">&lsaquo; Equipamentos</button>'+
        '<button class="it-x" onclick="fecharEquipamentos()" aria-label="Fechar">×</button></div>';
  h+='<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><div class="it-t">'+esc(eq.nome)+'</div>'+
     '<div class="it-sub">'+esc([C.tipoRotulo(eq.tipo), eq.patrimonio].filter(Boolean).join(' · '))+'</div></div>'+_eqTag(e)+'</div>';
  if(e.motivos.length) h+='<div class="eq-aviso">'+esc(e.motivos.join(' · '))+'</div>';
  var prazos=C.PRAZOS.map(function(k){ return _eqPrazoHtml(e.prazos[k]); }).join('');
  if(prazos) h+='<div class="eq-sec">Prazos</div><div class="eq-grid">'+prazos+'</div>';
  h+='<div class="eq-acoes">'+
     '<button class="it-btn" onclick="equipRegistrar('+a+',\'calibracao\')">Registrar calibração</button>'+
     '<button class="it-btn alt" onclick="equipRegistrar('+a+',\'verificacao\')">Verificação</button>'+
     '<button class="it-btn alt" onclick="equipRegistrar('+a+',\'manutencao\')">Manutenção</button>'+
     '<button class="it-btn alt" onclick="equipRegistrar('+a+',\'ocorrencia\')">Ocorrência</button>'+
     '<button class="it-btn alt" onclick="equipRegistrar('+a+',\'situacao\')">Mudar situação</button></div>';
  h+='<div class="eq-sec">Dados</div><table class="eq-dados">';
  C.CAMPOS.forEach(function(c){
    var v=c[0]==='tipo'?C.tipoRotulo(eq.tipo):eq[c[0]];
    if(v) h+='<tr><td>'+esc(c[1])+'</td><td>'+esc(v)+'</td></tr>';
  });
  C.PRAZOS.forEach(function(k){ var n=(eq.intervalos||{})[k]; h+='<tr><td>'+esc(C.ROTULO_PRAZO[k])+'</td><td>'+(n?('a cada '+n+' dias'):'sem intervalo fixo')+'</td></tr>'; });
  h+='</table><div class="eq-acoes"><button class="it-btn alt" onclick="equipEditar('+a+')">Editar ficha</button>'+
     '<button class="it-btn alt" onclick="equipImprimir('+a+')">Imprimir ficha</button>'+
     (equipPodeExcluir(eq.id)?'<button class="it-btn alt" onclick="equipExcluirPerguntar('+a+')">Excluir cadastro</button>':'')+'</div>';
  h+='<div class="eq-sec">Registros</div>';
  var evs=C.ordenar(eq.eventos);
  h+=evs.length?evs.map(function(ev){ return _eqEventoHtml(eq,ev); }).join(''):'<div class="it-vazio">Nenhum registro.</div>';
  var us=_eqUsos(eq.id);
  h+='<div class="eq-sec">Uso em aplicações</div>';
  if(!us.length) h+='<div class="it-vazio">Nenhuma aplicação ligada a este equipamento ainda. A ligação se faz no campo Equipamento das condições da aplicação.</div>';
  us.slice(0,40).forEach(function(u){
    var b=u.barra?(' · CV '+(u.barra.cvPct!=null?String(Math.round(u.barra.cvPct*10)/10).replace('.',','):'—')+'%'):'';
    h+='<div class="it-lin" onclick="_eqAbrirEstudo(\''+_jsArg(u.qid)+'\',\''+_jsArg(u.sid)+'\')"><div><div class="it-nome">'+esc(u.estudo)+'</div>'+
       '<div class="it-sub">Aplicação de '+esc(C.brData(u.data))+b+'</div></div>'+(u.estado?('<span class="eq-tag eq-'+esc(u.estado)+'">'+esc(C.ESTADOS[u.estado]||u.estado)+'</span>'):'')+'</div>';
  });
  if(us.length>40) h+='<div class="it-hint">E mais '+(us.length-40)+'. A ficha impressa lista todas.</div>';
  return h+'</div>';
}
function _eqAbrirEstudo(qid,sid){
  fecharEquipamentos();
  try{ if(typeof openStudyDetail==='function') openStudyDetail(qid,sid); }catch(e){}
}

/* ---- formulários ------------------------------------------------------- */
function _eqTiposOpcoes(){ return window.EquipamentosCore.TIPOS.map(function(t){ return [t.id,t.rotulo]; }); }
function _eqCamposFicha(eq){
  var C=window.EquipamentosCore; eq=eq||{};
  var iv=eq.intervalos||null;
  var dicaIv=eq.id?'Em dias. Vazio ou 0 = não exigido. Siga o POP do laboratório.':'Em dias. Em branco = padrão do tipo (ex.: balança, calibração a cada 365 e verificação a cada 30). Siga o POP do laboratório.';
  return [
    {id:'nome', rotulo:'Nome', obrigatorio:true, valor:eq.nome||'', placeholder:'Ex.: Costal CO₂ 1'},
    {id:'tipo', rotulo:'Tipo', tipo:'select', obrigatorio:true, valor:eq.tipo||'pulverizador_co2', opcoes:_eqTiposOpcoes()},
    {id:'patrimonio', rotulo:'Patrimônio / código', valor:eq.patrimonio||''},
    {id:'fabricante', rotulo:'Fabricante', valor:eq.fabricante||''},
    {id:'modelo', rotulo:'Modelo', valor:eq.modelo||''},
    {id:'serie', rotulo:'Nº de série', valor:eq.serie||''},
    {id:'local', rotulo:'Onde fica', valor:eq.local||''},
    {id:'responsavel', rotulo:'Responsável', valor:eq.responsavel||''},
    {id:'ivCal', rotulo:'Calibração a cada (dias)', valor:iv?(iv.calibracao||''):'', dica:dicaIv},
    {id:'ivVer', rotulo:'Verificação intermediária a cada (dias)', valor:iv?(iv.verificacao||''):''},
    {id:'ivMan', rotulo:'Manutenção preventiva a cada (dias)', valor:iv?(iv.manutencao||''):''},
    {id:'obs', rotulo:'Observações', tipo:'textarea', valor:eq.obs||''}
  ];
}
function _eqIntervalosDe(v, completo){
  var out={}, mapa={ivCal:'calibracao', ivVer:'verificacao', ivMan:'manutencao'};
  Object.keys(mapa).forEach(function(k){ if(completo || String(v[k]||'').trim()!=='') out[mapa[k]]=String(v[k]||'').trim(); });
  return out;
}
function equipCadastrar(){
  var C=window.EquipamentosCore; if(!C) return;
  _formulario({titulo:'Cadastrar equipamento', sub:'Uma ficha por aparelho. Só o nome é obrigatório; o resto pode ficar para depois.', ok:'Cadastrar', campos:_eqCamposFicha(null)},
    function(v){
      var dup=equipLista().filter(function(e){ return v.patrimonio && normStr(e.patrimonio)===normStr(v.patrimonio); })[0];
      if(dup) return 'Já existe um equipamento com esse patrimônio: '+dup.nome+'.';
      var d={}; C.CAMPOS.forEach(function(c){ d[c[0]]=v[c[0]]; });
      d.intervalos=_eqIntervalosDe(v,false);
      var eq; try{ eq=C.novo(d,_equipAutor()); }catch(e){ return e.message; }
      _equipGuardar(eq);
      _stxToast('✓ Equipamento cadastrado');
      _eqAberto=eq.id; _eqPinta();
      return '';
    });
}
function equipEditar(id){
  var C=window.EquipamentosCore, eq=equipPorId(id); if(!C||!eq) return;
  var campos=_eqCamposFicha(eq).concat([{id:'motivo', rotulo:'Motivo da alteração', dica:'Fica no histórico da ficha.'}]);
  _formulario({titulo:'Editar ficha', sub:eq.nome, ok:'Salvar', campos:campos},
    function(v){
      var atual=equipPorId(id); if(!atual) return 'Equipamento não encontrado.';
      if(v.patrimonio){ var dup=equipLista().filter(function(e){ return e.id!==id && normStr(e.patrimonio)===normStr(v.patrimonio); })[0]; if(dup) return 'Já existe um equipamento com esse patrimônio: '+dup.nome+'.'; }
      var p={motivo:v.motivo, intervalos:_eqIntervalosDe(v,true)}; C.CAMPOS.forEach(function(c){ p[c[0]]=v[c[0]]; });
      var r; try{ r=C.atualizar(atual,p,_equipAutor()); }catch(e){ return e.message; }
      if(!r.mudancas.length){ _stxToast('Nada mudou'); return ''; }
      _equipGuardar(r.eq); _stxToast('✓ Ficha atualizada'); _eqPinta();
      return '';
    });
}
function _eqOpcoes(mapa){ return Object.keys(mapa).map(function(k){ return [k,mapa[k]]; }); }
function equipRegistrar(id, tipo){
  var C=window.EquipamentosCore, eq=equipPorId(id); if(!C||!eq) return;
  var hoje=_equipHoje(), campos=[{id:'data', rotulo:'Data', tipo:'date', valor:hoje, obrigatorio:true}], titulo=C.EVENTOS[tipo]||'Registro', sub=eq.nome;
  if(tipo==='calibracao'){
    campos.push({id:'resultado', rotulo:'Resultado', tipo:'select', obrigatorio:true, valor:'conforme', opcoes:_eqOpcoes(C.RESULTADOS)},
      {id:'executante', rotulo:'Quem calibrou', dica:'Laboratório externo ou pessoa da equipe.'},
      {id:'certificado', rotulo:'Nº do certificado'},
      {id:'padrao', rotulo:'Padrão usado', dica:'Ex.: massas padrão classe F1, proveta graduada.'},
      {id:'incerteza', rotulo:'Incerteza / erro encontrado'},
      {id:'proxima', rotulo:'Próxima calibração', tipo:'date', dica:(eq.intervalos&&eq.intervalos.calibracao)?('Em branco = '+eq.intervalos.calibracao+' dias depois, pelo intervalo da ficha.'):'A ficha não tem intervalo de calibração: sem data, ela não vence.'},
      {id:'descricao', rotulo:'Observações', tipo:'textarea'});
  }else if(tipo==='verificacao'){
    campos.push({id:'resultado', rotulo:'Resultado', tipo:'select', obrigatorio:true, valor:'conforme', opcoes:_eqOpcoes(C.RESULTADOS)},
      {id:'descricao', rotulo:'O que foi conferido', tipo:'textarea', dica:'Ex.: massa padrão de 100 g leu 100,02 g.'},
      {id:'executante', rotulo:'Quem verificou'},
      {id:'proxima', rotulo:'Próxima verificação', tipo:'date'});
  }else if(tipo==='manutencao'){
    campos.push({id:'natureza', rotulo:'Tipo', tipo:'select', valor:'preventiva', opcoes:_eqOpcoes(C.MANUTENCOES)},
      {id:'descricao', rotulo:'O que foi feito', tipo:'textarea', obrigatorio:true, dica:'Ex.: troca das pontas e do filtro, limpeza do tanque.'},
      {id:'executante', rotulo:'Quem fez'},
      {id:'proxima', rotulo:'Próxima manutenção', tipo:'date'});
  }else if(tipo==='ocorrencia'){
    campos.push({id:'descricao', rotulo:'O que aconteceu', tipo:'textarea', obrigatorio:true, dica:'Ex.: vazamento no regulador durante a aplicação.'},
      {id:'situacao', rotulo:'Situação depois disso', tipo:'select', valor:'', opcoes:[['','Continua como está']].concat(_eqOpcoes(C.SITUACOES))});
  }else if(tipo==='situacao'){
    titulo='Mudar situação'; sub=eq.nome+' · hoje: '+C.SITUACOES[C.situacao(eq,hoje)];
    campos.push({id:'situacao', rotulo:'Nova situação', tipo:'select', obrigatorio:true, valor:'ativo', opcoes:_eqOpcoes(C.SITUACOES)},
      {id:'descricao', rotulo:'Motivo', tipo:'textarea', obrigatorio:true});
  }else return;
  _formulario({titulo:titulo, sub:sub, ok:'Registrar', campos:campos},
    function(v){
      var atual=equipPorId(id); if(!atual) return 'Equipamento não encontrado.';
      v.tipo=tipo;
      var r; try{ r=C.registrar(atual,v,_equipAutor(),hoje); }catch(e){ return e.message; }
      _equipGuardar(r.eq); _stxToast('✓ Registro gravado na ficha'); _eqPinta();
      return '';
    });
}
function equipAnular(id, evId){
  var C=window.EquipamentosCore, eq=equipPorId(id); if(!C||!eq) return;
  var ev=(eq.eventos||[]).filter(function(e){ return e.id===evId; })[0]; if(!ev) return;
  _formulario({titulo:'Anular registro', sub:(C.EVENTOS[ev.tipo]||'')+' de '+C.brData(ev.data)+'. O registro continua na ficha, riscado, com o motivo.', ok:'Anular',
    campos:[{id:'motivo', rotulo:'Motivo', tipo:'textarea', obrigatorio:true, dica:'Ex.: data digitada errada; registro refeito com a data certa.'}]},
    function(v){
      var r; try{ r=C.anular(equipPorId(id),evId,v.motivo,_equipAutor()); }catch(e){ return e.message; }
      _equipGuardar(r.eq); _stxToast('Registro anulado'); _eqPinta();
      return '';
    });
}
function equipExcluirPerguntar(id){
  var eq=equipPorId(id); if(!eq) return;
  if(!equipPodeExcluir(id)){ alert('Este equipamento já tem registros ou uso. Para tirá-lo da lista de uso, mude a situação para "Baixado".'); return; }
  if(!confirm('Excluir o cadastro de "'+eq.nome+'"? Ele não tem registros nem uso.')) return;
  equipExcluir(id); _eqAberto=null; _eqPinta();
}
function equipImprimir(id){
  var C=window.EquipamentosCore, eq=equipPorId(id); if(!C||!eq) return;
  var quem=''; try{ quem=_equipAutor().nome||''; }catch(e){}
  var r=C.fichaHtml(eq,{hoje:_equipHoje(), usos:_eqUsos(id), geradoEm:_eqQuando(Date.now()), por:quem});
  var s=document.getElementById('eqPrintCss'); if(!s){ s=document.createElement('style'); s.id='eqPrintCss'; document.head.appendChild(s); }
  s.textContent=r.css+'@media screen{#eqPrintRoot{display:none}}'+
    '@media print{html,body{margin:0!important;padding:0!important;background:#fff!important;height:auto!important;overflow:visible!important;transform:none!important}'+
    'body>*:not(#eqPrintRoot){display:none!important}#eqPrintRoot{display:block!important}}';
  var root=document.getElementById('eqPrintRoot'); if(!root){ root=document.createElement('div'); root.id='eqPrintRoot'; document.body.appendChild(root); }
  root.innerHTML=r.corpo;
  setTimeout(function(){ try{ window.print(); }catch(e){ alert('Este aparelho não abriu a impressão.'); } },60);
}

/* ===================== NA APLICAÇÃO ===================================== */
/* A escolha do aparelho, logo abaixo do campo Equipamento das condições. Sem
   nenhum aparelho cadastrado, não aparece nada: o campo de texto segue como
   sempre foi, e nada é exigido. */
function _eqIdAnterior(study, ap){
  var c=ap&&ap.condicoes; if(c&&c.equipamentoId) return c.equipamentoId;
  if(c) return '';
  var ant=((study&&study.aplicacoes)||[]).filter(function(a){ return a&&a.id!==(ap&&ap.id)&&a.condicoes&&a.condicoes.equipamentoId; })
    .sort(function(a,b){ return String(b.data||'').localeCompare(String(a.data||'')); })[0];
  return ant?ant.condicoes.equipamentoId:'';
}
function equipSeletorHtml(study, ap){
  var C=window.EquipamentosCore; if(!C) return '';
  var lista=equipLista(); if(!lista.length) return '';
  var dia=(ap&&ap.data)||_equipHoje(), sel=_eqIdAnterior(study,ap);
  if(sel && !equipPorId(sel)) sel='';
  var h='<select id="aeEquipId" style="margin-top:6px" onchange="equipEscolher(this)" aria-label="Equipamento da ficha">'+
        '<option value="">Ficha do equipamento: não escolhida</option>';
  lista.forEach(function(eq){
    var e=C.estado(eq,dia); if(e.geral==='baixado'&&eq.id!==sel) return;
    h+='<option value="'+esc(eq.id)+'"'+(eq.id===sel?' selected':'')+'>'+esc(C.rotuloCurto(eq)+' · '+e.rotulo)+'</option>';
  });
  h+='</select><div id="aeEquipAviso" class="eq-aviso" style="font-size:11px;color:var(--ag-warn,#b07d18);margin-top:4px">'+_eqAvisoTexto(sel,dia)+'</div>';
  return h;
}
function _eqDiaDaTela(){ var d=document.getElementById('aeData'); return (d&&d.value)||_equipHoje(); }
function _eqAvisoTexto(id, dia){
  var C=window.EquipamentosCore, eq=id&&equipPorId(id); if(!C||!eq) return '';
  var e=C.estado(eq,dia);
  if(e.geral==='apto') return '';
  return esc('Aviso: '+e.motivos.join('; ')+'. O registro segue normalmente e esse estado fica gravado na aplicação.');
}
function equipEscolher(el){
  var id=el?el.value:'', eq=equipPorId(id), C=window.EquipamentosCore;
  var av=document.getElementById('aeEquipAviso'); if(av) av.innerHTML=_eqAvisoTexto(id,_eqDiaDaTela());
  var t=document.getElementById('aeCond_equipamento');
  if(t && eq && C){
    t.value=C.rotuloCurto(eq);
    try{ if(typeof APL_FONTE_ROT!=='undefined') APL_FONTE_ROT.ficha='da ficha do equipamento'; }catch(e){}
    t.setAttribute('data-fonte','ficha');
    var f=document.getElementById('aeCondF_equipamento'); if(f) f.textContent=' · da ficha do equipamento';
  }
}
/* Estado do equipamento escolhido na folha da aplicação, no dia da tela. */
function equipEstadoEscolhido(){
  var el=document.getElementById('aeEquipId'), C=window.EquipamentosCore; if(!el||!el.value||!C) return null;
  var eq=equipPorId(el.value); if(!eq) return null;
  var e=C.estado(eq,_eqDiaDaTela());
  return {geral:e.geral, rotulo:e.rotulo, motivos:e.motivos||[], nome:C.rotuloCurto(eq)};
}
/* Chamada de _aplCondLer: grava o id e o retrato do aparelho no dia da
   aplicação. Devolve true quando gravou algo. */
function equipCondLer(out, fonte){
  var el=document.getElementById('aeEquipId'); if(!el||!el.value||!out) return false;
  var eq=equipPorId(el.value), C=window.EquipamentosCore; if(!eq||!C) return false;
  out.equipamentoId=eq.id;
  out.equipamentoFicha=C.retrato(eq,_eqDiaDaTela());
  if(!out.equipamento){ out.equipamento=C.rotuloCurto(eq); if(fonte) fonte.equipamento='ficha'; }
  return true;
}
