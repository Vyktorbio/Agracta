/* AGRACTA — NOTAS DE CAMPO (OBSERVAÇÕES NO MAPA)
 *
 * Tirado do app.js na versão 499, sem mudar o corpo de nenhuma função.
 * Aqui moram as observações de campo: ler e guardar a lista, a foto que
 * fica no aparelho (IndexedDB) e só a etiqueta que sincroniza, o modo
 * observação com toque no mapa ou GPS, o formulário único de criar e
 * editar, a lista e o balão no mapa, ir até a nota, marcar resolvida e
 * excluir.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções, os nomes dos
 * campos e das opções e variáveis vazias; não lê o aparelho (a lista é
 * lida quando alguém chama ensureNotas).
 */

/* ===== NOTAS DE CAMPO (Scouting) ===== */
var NOTAS_CAMPO_KEY="iracema-notas-v1", DELN_KEY="iracema-deln-v1";
var NOTAS_CAMPO=null, _delNotas=null;
var scoutingModeActive=false;
var _currentNoteCoords=null;
var _tempPhotoBase64=null;

function loadNotas(){
  try{
    var s=localStorage.getItem(NOTAS_CAMPO_KEY);
    NOTAS_CAMPO=s?JSON.parse(s):[];
  }catch(e){ NOTAS_CAMPO=[]; }
  try{
    var d=localStorage.getItem(DELN_KEY);
    _delNotas=d?JSON.parse(d):{};
  }catch(e){ _delNotas={}; }
  if(!Array.isArray(NOTAS_CAMPO)) NOTAS_CAMPO=[];
  if(!_delNotas || typeof _delNotas!=='object') _delNotas={};
}

function saveNotas(){
  try{
    localStorage.setItem(NOTAS_CAMPO_KEY, JSON.stringify(NOTAS_CAMPO));
    localStorage.setItem(DELN_KEY, JSON.stringify(_delNotas));
  }catch(e){ window._agractaLocalAtrasado=true; } /* sem espaço: o cofre offline fica sendo a cópia mais nova */
  if(typeof cloudSaveSoon==='function') cloudSaveSoon();
}

function ensureNotas(){
  if(!NOTAS_CAMPO || !_delNotas) loadNotas();
}

/* ---- Foto da observação: mora no aparelho (vendor/fotos-notas-core.js) ----
   A nota sincroniza só a etiqueta `fotoLocal:{nome, em}`; a imagem fica no
   IndexedDB deste aparelho e nunca vai para save() nem para a nuvem. Notas
   antigas, com a foto em base64 dentro do estado (ou chegando da coleção
   `media` do servidor), são migradas aqui: a foto é guardada no aparelho e só
   DEPOIS sai do estado. */
var _FOTO_NOTA={}, _fotosNotasPronto=false, _fotosNotasRodando=false, _fotosNotasBanco=null;
function _fotosNotasStore(){
  if(_fotosNotasBanco) return _fotosNotasBanco;
  try{ if(window.FotosNotasCore && window.indexedDB) _fotosNotasBanco=FotosNotasCore.criar(window.indexedDB); }catch(e){}
  return _fotosNotasBanco;
}
function _fotoNota(n){
  if(!n) return null;
  return (typeof n.foto==='string' && n.foto) ? n.foto : (_FOTO_NOTA[n.id]||null);
}
function _nomeFotoNota(n, tipo){
  var loc=null; try{ loc=(LOCAIS&&n.localId&&LOCAIS[n.localId])?LOCAIS[n.localId].nome:null; }catch(e){}
  var q=null; try{ q=n.quadraId?quadraNome(n.quadraId):null; }catch(e){}
  if(!window.FotosNotasCore) return 'Agracta_'+String(n.id||'foto')+'.jpg';
  return FotosNotasCore.nomeArquivo({local:loc, quadra:q, data:n.criadoEm, titulo:n.titulo, id:n.id, tipo:tipo});
}
function _fotoNotaGuardar(n, dataUrl){
  var st=_fotosNotasStore();
  if(!st) return Promise.reject(Error('este navegador não oferece armazenamento de fotos'));
  var meta={nome:_nomeFotoNota(n, FotosNotasCore.tipoDe(dataUrl)), em:new Date().toISOString()};
  return st.guardar(n.id, dataUrl, meta).then(function(){ _FOTO_NOTA[n.id]=dataUrl; return meta; });
}
/* Carrega as fotos do aparelho (uma vez) e migra o que ainda estiver no estado. */
function _fotosNotasVerificar(){
  if(_fotosNotasRodando) return;
  var st=_fotosNotasStore(); if(!st) return;
  ensureNotas();
  var pendentes=(NOTAS_CAMPO||[]).filter(function(n){ return n && typeof n.foto==='string' && n.foto; });
  var lixo=Object.keys(_FOTO_NOTA).filter(function(id){ return _delNotas && _delNotas[id]; });
  if(_fotosNotasPronto && !pendentes.length && !lixo.length) return;
  _fotosNotasRodando=true;
  var inicio=_fotosNotasPronto?Promise.resolve():st.todas().then(function(o){ Object.keys(o||{}).forEach(function(k){ _FOTO_NOTA[k]=o[k]; }); });
  inicio.then(function(){
    _fotosNotasPronto=true;
    var mudou=false;
    return pendentes.reduce(function(pr,n){
      return pr.then(function(){
        if(typeof n.foto!=='string' || !n.foto) return;
        var ja=_FOTO_NOTA[n.id];
        var passo=ja?Promise.resolve(n.fotoLocal||{nome:_nomeFotoNota(n, FotosNotasCore.tipoDe(ja)), em:new Date().toISOString()}):_fotoNotaGuardar(n, n.foto);
        return passo.then(function(meta){ if(!n.fotoLocal) n.fotoLocal=meta; delete n.foto; mudou=true; }, function(){ /* sem espaço: a foto fica no estado e tenta de novo depois */ });
      });
    }, Promise.resolve()).then(function(){
      Object.keys(_FOTO_NOTA).forEach(function(id){
        if(_delNotas && _delNotas[id]){ delete _FOTO_NOTA[id]; st.apagar(id).catch(function(){}); }
      });
      return mudou;
    });
  }).then(function(mudou){
    _fotosNotasRodando=false;
    if(mudou) saveNotas();
    try{ renderNotas(true); }catch(e){}
  }, function(){ _fotosNotasRodando=false; _fotosNotasPronto=true; });
}
function baixarFotoNota(noteId){
  ensureNotas();
  var n=(NOTAS_CAMPO||[]).find(function(x){ return x && x.id===noteId; });
  var foto=_fotoNota(n); if(!foto) return;
  var nome=(n.fotoLocal&&n.fotoLocal.nome)||_nomeFotoNota(n, window.FotosNotasCore?FotosNotasCore.tipoDe(foto):'image/jpeg');
  var a=document.createElement('a'); a.href=foto; a.download=nome; document.body.appendChild(a); a.click(); a.remove();
}

function toggleScoutingMode(forceState){
  var active=(forceState!==undefined)?forceState:!scoutingModeActive;
  scoutingModeActive=active;
  var btn=document.querySelector('.tool-note');
  var banner=document.getElementById('scoutingBanner');
  
  if(scoutingModeActive){
    if(typeof editMode!=='undefined' && (editMode || drawMode)){
      _stxToast("Conclua ou cancele a edição das quadras antes.");
      scoutingModeActive=false;
      return;
    }
    /* Os índices continuam ligados durante a observação: quem marca uma nota
       normalmente está olhando justamente a mancha do NDVI. A faixa de datas
       se afasta do banner por CSS, então não há sobreposição. */
    if(typeof toggleClima==='function' && document.getElementById('climaPanel') && document.getElementById('climaPanel').style.display==='block'){
      toggleClima();
    }
    if(typeof _measure!=='undefined' && _measure.open){
      toggleMeasure();
    }
    
    if(btn) btn.classList.add('on');
    if(banner) banner.style.display='flex';
    _map.getContainer().style.cursor='crosshair';
    _map.on('click', onMapClickScouting);
    render(); /* re-desenha as quadras NÃO-interativas: o toque vira só da nota (não abre mais a quadra) */
    /* ESC também sai do modo (além do ✕ e de tocar o pin de novo) */
    if(!window.__scoutEsc){ window.__scoutEsc=true;
      document.addEventListener('keydown', function(ev){ if(ev.key==='Escape' && scoutingModeActive) toggleScoutingMode(false); });
    }
  }else{
    if(btn) btn.classList.remove('on');
    if(banner) banner.style.display='none';
    if(_map) {
      _map.getContainer().style.cursor='';
      _map.off('click', onMapClickScouting);
      render(); /* devolve a interatividade das quadras */
    }
  }
}

function onMapClickScouting(e){
  if(!scoutingModeActive) return;
  var lat=e.latlng.lat;
  var lng=e.latlng.lng;
  openNoteModal(lat, lng);
}

function scoutingUseGPS(){
  _stxToast("Obtendo localização GPS de alta precisão…");
  gpsBest(
    {target:10, maxWait:8000, maxAcc:100},
    function(b){},
    function(b, err){
      if(err || !b){
        alert("Não foi possível obter a localização do GPS. Verifique a permissão do navegador.");
        return;
      }
      var lat=b.lat;
      var lng=b.lng;
      toggleScoutingMode(false);
      openNoteModal(lat, lng);
    }
  );
}

function findQuadraContaining(lat, lng){
  var found=null;
  ensureQGEO();
  if(!QGEO) return null;
  var ids=quadrasAtivas();
  for(var i=0;i<ids.length;i++){
    var id=ids[i];
    var ring=QGEO[id];
    if(!ring || ring.length<3) continue;
    var ringXY=ring.map(function(p){ return [p[1], p[0]]; });
    if(pointInRing(lng, lat, ringXY)){
      found=id;
      break;
    }
  }
  return found;
}

/* NOTA DE CAMPO: os mesmos campos, com os mesmos nomes, ao criar, editar e
   no balão do mapa. Antes criar dizia "Título / tópico", "Recomendação",
   "Descrição detalhada" e "Talhão", editar dizia "Título", "Ação" e
   "Descrição", e as opções vinham escritas de dois jeitos. */
var NOTA_CAMPOS={titulo:'Título',categoria:'Categoria',severidade:'Severidade',recomendacao:'Ação recomendada',descricao:'Descrição',foto:'Foto'};
var NOTA_CATEGORIAS=[
  {grupo:'Agronômico',opcoes:[['praga','Praga'],['doenca','Doença'],['daninha','Planta daninha'],['deficiencia','Deficiência nutricional']]},
  {grupo:'Manutenção / infraestrutura',opcoes:[['irrigacao','Irrigação'],['vazamento','Vazamento'],['buraco','Buraco / erosão'],['manutencao','Manutenção (geral)']]},
  {grupo:'',opcoes:[['outro','Outro / observação geral']]}];
var NOTA_SEVERIDADES=[['baixa','Baixa'],['media','Média'],['alta','Alta']];
var NOTA_ACOES=[['monitorar','Apenas monitorar'],['aplicar','Aplicar tratamento'],['nenhuma','Nenhuma ação']];
function _notaCategoriasPlanas(){ var o=[]; NOTA_CATEGORIAS.forEach(function(g){ o=o.concat(g.opcoes); }); return o; }
function _notaRotulo(lista,v){ for(var i=0;i<lista.length;i++){ if(lista[i][0]===v) return lista[i][1]; } return v||''; }
function _notaSelect(id,lista,grupos){
  var opt=function(o){ return '<option value="'+esc(o[0])+'">'+esc(o[1])+'</option>'; };
  var corpo=grupos?grupos.map(function(g){ return g.grupo?'<optgroup label="'+esc(g.grupo)+'">'+g.opcoes.map(opt).join('')+'</optgroup>':g.opcoes.map(opt).join(''); }).join(''):lista.map(opt).join('');
  return '<select id="'+id+'" class="e-inp" required style="background:var(--gp-s2,#060a06);color:var(--gp-text-2,#ddd);border:1px solid var(--gp-line,#1e2e1e);">'+corpo+'</select>';
}
/* Criar e editar usam ESTE formulário (antes a edição abria outro, num
   cartão no meio da tela, com outro desenho e sem a foto). Com noteId, abre
   preenchido com a nota; a foto atual aparece e pode ser trocada ou removida. */
var _editNoteId=null, _notaFotoRemovida=false, _notaOriginal='';
function _notaValores(){
  function v(id){ var e=document.getElementById(id); return e?String(e.value||''):''; }
  return JSON.stringify([v('noteTitle'),v('noteCategory'),v('noteSeverity'),v('noteRecommendation'),v('noteDescription'),!!_tempPhotoBase64,_notaFotoRemovida]);
}
/* Há algo para perder se fechar agora? (o voltar do Android pergunta) */
function notaMudou(){
  var ovl=document.getElementById('noteOvl'); if(!ovl||ovl.style.display==='none') return false;
  return _notaValores()!==_notaOriginal;
}
function openNoteModal(lat, lng, noteId){
  _tempPhotoBase64=null; _notaFotoRemovida=false;
  var nEd=null;
  if(noteId){ ensureNotas(); nEd=NOTAS_CAMPO.find(function(x){ return x&&x.id===noteId; })||null; if(!nEd) return; lat=nEd.lat; lng=nEd.lng; }
  _editNoteId=nEd?nEd.id:null;
  _currentNoteCoords={lat:lat, lng:lng};
  var qid=nEd?(nEd.quadraId||null):findQuadraContaining(lat, lng);
  /* O aviso "Toque no mapa…" ficava por cima do formulário, cobrindo a foto. */
  try{ var _sb=document.getElementById('scoutingBanner'); if(_sb) _sb.style.display='none'; }catch(e){}
  
  var h='<button class="panel-x-tr" onclick="closeNoteModal()" aria-label="Fechar" title="Fechar">✕</button>'+
        '<div class="edit-title">'+(nEd?'Editar nota de campo':'Nova nota de campo')+'</div>'+
        '<div class="edit-subtitle">'+lat.toFixed(6)+', '+lng.toFixed(6)+(qid?' &middot; Quadra: '+esc(quadraNome(qid)):'')+'</div>';
        
  h+='<form id="noteForm" onsubmit="saveNoteForm(event)">'+
     '<label class="e-lbl" for="noteTitle">'+NOTA_CAMPOS.titulo+'</label>'+
     '<input type="text" id="noteTitle" class="e-inp" required placeholder="Ex.: foco de lagarta, deficiência de N">'+
     '<label class="e-lbl" for="noteCategory">'+NOTA_CAMPOS.categoria+'</label>'+
     _notaSelect('noteCategory',null,NOTA_CATEGORIAS)+
     '<div class="e-row">'+
       '<div><label class="e-lbl" for="noteSeverity">'+NOTA_CAMPOS.severidade+'</label>'+_notaSelect('noteSeverity',NOTA_SEVERIDADES)+'</div>'+
       '<div><label class="e-lbl" for="noteRecommendation">'+NOTA_CAMPOS.recomendacao+'</label>'+_notaSelect('noteRecommendation',NOTA_ACOES)+'</div>'+
     '</div>'+
     '<label class="e-lbl" for="noteDescription">'+NOTA_CAMPOS.descricao+'</label>'+
     '<textarea id="noteDescription" class="e-inp" rows="4" placeholder="Sintomas, extensão, o que foi visto…" style="resize:vertical;font-family:inherit;"></textarea>'+
     /* A foto voltou: o caminho inteiro (redução, guarda no aparelho, balão)
        existia, mas o formulário tinha perdido o campo. */
     '<label class="e-lbl" for="notePhoto">'+NOTA_CAMPOS.foto+'</label>'+
     '<input type="file" id="notePhoto" class="e-inp" accept="image/*" capture="environment" onchange="handleNotePhoto(event)">'+
     '<div class="e-hint" id="notePhotoStatus" aria-live="polite">Nenhuma foto anexada</div>'+
     '<div id="notePhotoPreviewContainer" style="display:none;margin-top:6px">'+
       '<img id="notePhotoPreview" alt="Prévia da foto" style="max-width:100%;max-height:160px;border-radius:8px;display:block">'+
       '<button type="button" class="e-btn e-cancel" style="margin-top:6px" onclick="removeNotePhoto()">Remover foto</button>'+
     '</div>'+
     '<div class="e-btns">'+
       '<button type="submit" class="e-btn e-save">Salvar nota</button>'+
       '<button type="button" onclick="closeNoteModal()" class="e-btn e-cancel">Cancelar</button>'+
     '</div>'+
     '</form>';
     
  var _np=document.getElementById("notePnl"); _np.style.position="relative"; _np.innerHTML=h;
  if(nEd){
    var _put=function(id,v){ var e=document.getElementById(id); if(e) e.value=v; };
    _put('noteTitle',nEd.titulo||''); _put('noteCategory',nEd.categoria||'outro'); _put('noteSeverity',nEd.severidade||'baixa');
    _put('noteRecommendation',nEd.recomendacao||'monitorar'); _put('noteDescription',nEd.descricao||'');
    var _f=_fotoNota(nEd);
    if(_f){
      var _pc=document.getElementById('notePhotoPreviewContainer'), _pi=document.getElementById('notePhotoPreview'), _st=document.getElementById('notePhotoStatus');
      if(_pi) _pi.src=_f; if(_pc) _pc.style.display='block'; if(_st) _st.textContent='Foto atual · escolha outra para trocar';
    }else if(nEd.fotoLocal){
      var _st2=document.getElementById('notePhotoStatus'); if(_st2) _st2.textContent='A foto desta nota está em outro aparelho · escolha uma para pôr aqui';
    }
  }
  _notaOriginal=_notaValores();
  document.getElementById("noteOvl").style.display="flex";
}

function closeNoteModal(){
  document.getElementById("noteOvl").style.display="none";
  _currentNoteCoords=null;
  _tempPhotoBase64=null; _notaFotoRemovida=false; _editNoteId=null;
  try{ var _sb=document.getElementById('scoutingBanner'); if(_sb && typeof scoutingModeActive!=='undefined' && scoutingModeActive) _sb.style.display=''; }catch(e){}
}

function handleNotePhoto(event){
  var file=event.target.files[0];
  if(!file) return;
  
  var statusSpan=document.getElementById('notePhotoStatus');
  if(statusSpan) statusSpan.textContent='Processando imagem…';
  
  var reader=new FileReader();
  reader.onload=function(e){
    var base64=e.target.result;
    resizeImage(base64, 800, 800, 0.75, function(resizedBase64){
      _tempPhotoBase64=resizedBase64;
      if(statusSpan) statusSpan.textContent='Imagem anexada ('+Math.round(resizedBase64.length/1024)+' KB)';
      
      var previewContainer=document.getElementById('notePhotoPreviewContainer');
      var previewImg=document.getElementById('notePhotoPreview');
      if(previewContainer && previewImg){
        previewImg.src=resizedBase64;
        previewContainer.style.display='block';
      }
    });
  };
  reader.readAsDataURL(file);
}

function removeNotePhoto(){
  _tempPhotoBase64=null; _notaFotoRemovida=true;
  var statusSpan=document.getElementById('notePhotoStatus');
  if(statusSpan) statusSpan.textContent='Nenhuma foto anexada';
  
  var previewContainer=document.getElementById('notePhotoPreviewContainer');
  if(previewContainer) previewContainer.style.display='none';
  
  var fileInput=document.getElementById('notePhoto');
  if(fileInput) fileInput.value='';
}

function resizeImage(base64, maxWidth, maxHeight, quality, callback){
  var img=new Image();
  img.onload=function(){
    var width=img.width;
    var height=img.height;
    
    if(width>height){
      if(width>maxWidth){
        height=Math.round(height*maxWidth/width);
        width=maxWidth;
      }
    }else{
      if(height>maxHeight){
        width=Math.round(width*maxHeight/height);
        height=maxHeight;
      }
    }
    
    var canvas=document.createElement('canvas');
    canvas.width=width;
    canvas.height=height;
    
    var ctx=canvas.getContext('2d');
    ctx.drawImage(img,0,0,width,height);
    
    var resized=canvas.toDataURL('image/jpeg', quality);
    callback(resized);
  };
  img.src=base64;
}

function saveNoteForm(event){
  if(event) event.preventDefault();
  if(!_currentNoteCoords){ alert('Local da observação não definido — toque no mapa ou use "Usar GPS" e tente de novo.'); return; }

  var title=document.getElementById('noteTitle').value.trim();
  var category=document.getElementById('noteCategory').value;
  var severity=document.getElementById('noteSeverity').value;
  var recommendation=document.getElementById('noteRecommendation').value;
  var description=document.getElementById('noteDescription').value.trim();
  
  if(!title){
    alert("Por favor, preencha o título da nota.");
    return;
  }
  
  ensureNotas();
  if(_editNoteId){ _salvarNotaEditada(title,category,severity,recommendation,description); return; }
  var qid=findQuadraContaining(_currentNoteCoords.lat, _currentNoteCoords.lng);
  
  var foto=_tempPhotoBase64;
  var newNote={
    id:"note_"+uid(),
    lat:_currentNoteCoords.lat,
    lng:_currentNoteCoords.lng,
    localId:localAtivo,
    quadraId:qid,
    titulo:title,
    categoria:category,
    severidade:severity,
    recomendacao:recommendation,
    descricao:description,
    criadoEm:(typeof todayISO==='function'?todayISO():new Date().toISOString().split('T')[0]),
    /* hora e autor: a nota é um registro de campo, e sem eles não se sabe
       quando nem por quem a observação foi feita */
    criadoHora:(typeof _agNowHHMM==='function'&&_agNowHHMM())||(function(){ var d=new Date(); return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2); })(),
    autor:(typeof _currentUserName==='function'?(_currentUserName()||''):''),
    autorEmail:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'',
    resolvido:false,
    _ts:_agoraTS() /* carimbo: no merge, a edição mais nova vence */
  };
  
  function concluir(){
    NOTAS_CAMPO.push(newNote);
    saveNotas();
    closeNoteModal();
    toggleScoutingMode(false); /* salvou: sai do modo sozinho (sem caçar o Cancelar) */
    renderNotas(true);
    _stxToast(newNote.fotoLocal?"✓ Observação salva · foto guardada neste aparelho":"✓ Observação salva!");
  }
  if(!foto){ concluir(); return; }
  /* A foto vai para o aparelho ANTES da nota existir: nota com etiqueta de uma
     foto que não foi guardada seria promessa falsa. */
  _fotoNotaGuardar(newNote, foto).then(function(meta){ newNote.fotoLocal=meta; concluir(); }, function(err){
    var cheio=err && err.name==='QuotaExceededError';
    alert('A foto não pôde ser guardada neste aparelho'+(cheio?' — não há espaço livre':' ('+((err&&err.message)||'erro desconhecido')+')')+
      '.\n\nA observação ainda não foi salva. Libere espaço ou remova a foto e salve de novo.');
  });
}

function renderNotas(force){
  try{ _fotosNotasVerificar(); }catch(e){}
  if(!_map || !_notesLayer) return;
  /* não destrói um popup de nota ABERTO (senão o pin "fecha sozinho" quando o app salva/sincroniza).
     Só pula no redesenho ambiente (render/sync); ações de nota chamam renderNotas(true). */
  if(!force){ try{ var _aberto=false; _notesLayer.eachLayer(function(l){ if(l.isPopupOpen && l.isPopupOpen()) _aberto=true; }); if(_aberto) return; }catch(e){} }
  _notesLayer.clearLayers();
  
  ensureNotas();
  
  var activeNotes=NOTAS_CAMPO.filter(function(n){
    return (n.localId||HOME_LOCAL)===localAtivo;
  });
  
  activeNotes.forEach(function(n){
    var color='#26a69a';
    var iconSvg='';
    
    if(n.categoria==='praga'){
      color='#ef5350';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2M5 7l1.5 1.5M19 7l-1.5 1.5M9 18l-1.5 1.5M15 18l1.5 1.5M12 6a6 6 0 0 0-6 6v3a6 6 0 0 0 12 0v-3a6 6 0 0 0-6-6zM6 12h12M12 8v8"/></svg>';
    }else if(n.categoria==='doenca'){
      color='#ff9800';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 3.5 1 8a7.02 7.02 0 0 1-9 10z"/><path d="M19 2c-2.26 4.33-5.27 7.14-8 10"/></svg>';
    }else if(n.categoria==='daninha'){
      color='#ab47bc';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22V8M12 8c-2-2.5-5-2.5-7 .5 2 .5 4 1.5 7-1.5zM12 12c2.5-2 2.5-5-.5-7-.5 2-1.5 4 1 7z"/></svg>';
    }else if(n.categoria==='deficiencia'){
      color='#29b6f6';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01"/></svg>';
    }else if(n.categoria==='irrigacao'){
      color='#2196f3';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>';
    }else if(n.categoria==='vazamento'){
      color='#00acc1';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 4.8 7 3.5c-.29 1.3-1.14 2.63-2.29 3.56S3 11.09 3 12.25c0 2.22 1.8 4.05 4 4.05z"/><path d="M12.56 6.6A11 11 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"/></svg>';
    }else if(n.categoria==='buraco'){
      color='#8d6e63';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3z"/><path d="M12 9v4M12 17h.01"/></svg>';
    }else if(n.categoria==='manutencao'){
      color='#607d8b';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>';
    }else{
      color='#26a69a';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
    }
    
    if(n.resolvido){
      color='#90a4ae';
      iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';
    }
    
    var markerHtml='<div class="note-pin'+(n.resolvido?' resolved':'')+'" style="background-color: '+color+'; color: white;">'+
      iconSvg+
      '</div>';
      
    var icon=LF.divIcon({
      className:'custom-note-icon',
      html:markerHtml,
      iconSize:[32, 32],
      iconAnchor:[16, 32]
    });
    
    var marker=LF.marker([n.lat, n.lng], {icon:icon}).addTo(_notesLayer);
    marker.bindPopup(getNotePopupHtml(n), {maxWidth:300, className:'note-pop'});
  });
}

function getNotePopupHtml(n){
  var catColors={
    praga:'#ef5350',
    doenca:'#ff9800',
    daninha:'#ab47bc',
    deficiencia:'#29b6f6',
    irrigacao:'#2196f3',
    vazamento:'#00acc1',
    buraco:'#8d6e63',
    manutencao:'#607d8b',
    outro:'#26a69a'
  };
  
  var catName=_notaRotulo(_notaCategoriasPlanas(),n.categoria) || 'Outro';
  var catColor=catColors[n.categoria] || '#26a69a';
  
  var h='<div class="note-popup" style="font-family:-apple-system,system-ui,sans-serif;color:var(--text, #ddd);padding:2px;">'+
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;border-bottom:1px solid var(--border, rgba(255,255,255,0.08));padding-bottom:6px;">'+
            '<span style="font-size:10px;font-weight:700;color:'+catColor+';letter-spacing:1px;text-transform:uppercase;">'+esc(catName)+'</span>'+
            '<span style="font-size:10px;color:var(--text-3, #888);">'+esc((isoToBR(n.criadoEm)||n.criadoEm||'')+(n.criadoHora?' '+n.criadoHora:''))+'</span>'+
          '</div>'+
          '<h3 style="margin:0 0 6px 0;font-size:14px;font-weight:700;color:var(--text, #fff);line-height:1.2;">'+esc(n.titulo)+'</h3>';
          
  if(n.quadraId||n.autor){
    h+='<div style="font-size:11px;color:var(--text-2, #aaa);margin-bottom:8px;">'+(n.quadraId?'<b>Quadra:</b> '+esc(quadraNome(n.quadraId)):'')+(n.autor?(n.quadraId?' · ':'')+'<b>Por:</b> '+esc(n.autor):'')+(n.editadoEm?' · editada em '+esc(isoToBR(String(n.editadoEm).slice(0,10))):'')+'</div>';
  }
  
  if(n.severidade || n.recomendacao){
    h+='<div style="font-size:11px;color:var(--text-2, #aaa);margin-bottom:8px;display:flex;gap:12px;flex-wrap:wrap;">';
    if(n.severidade){
      h+='<span><b>'+NOTA_CAMPOS.severidade+':</b> '+esc(_notaRotulo(NOTA_SEVERIDADES,n.severidade))+'</span>';
    }
    if(n.recomendacao){
      h+='<span><b>'+NOTA_CAMPOS.recomendacao+':</b> '+esc(_notaRotulo(NOTA_ACOES,n.recomendacao))+'</span>';
    }
    h+='</div>';
  }
  
  if(n.descricao){
    h+='<p style="margin:0 0 8px 0;font-size:12px;color:var(--text-2, #bbb);line-height:1.4;white-space:pre-wrap;">'+esc(n.descricao)+'</p>';
  }
  
  var _foto=_fotoNota(n);
  if(_foto){
    h+='<div class="note-popup-img-container" style="margin-bottom:4px;border-radius:6px;overflow:hidden;border:1px solid var(--border, rgba(255,255,255,0.1));max-height:140px;cursor:pointer;" onclick="openFullPhoto(\''+_jsArg(n.id)+'\')">'+
         '<img src="'+esc(_foto)+'" style="width:100%;height:100%;object-fit:cover;" title="Clique para ampliar">'+
       '</div>'+
       '<button type="button" onclick="baixarFotoNota(\''+_jsArg(n.id)+'\')" style="display:block;margin:0 0 10px 0;background:none;border:0;padding:0;color:var(--accent, #8c8);font-size:11px;cursor:pointer;text-decoration:underline;" title="'+esc((n.fotoLocal&&n.fotoLocal.nome)||'')+'">Baixar foto</button>';
  }else if(n.fotoLocal){
    h+='<p style="margin:0 0 10px 0;font-size:11px;color:var(--text-3, #8aa88a);">A foto está guardada em outro aparelho: <b>'+esc(n.fotoLocal.nome||'')+'</b></p>';
  }
  
  h+='<div style="display:flex;gap:6px;margin-top:8px;">'+
         '<button onclick="toggleNoteResolved(\''+_jsArg(n.id)+'\')" style="flex:1;background:var(--accent-soft, #1e3a1e);color:var(--accent, #8c8);border:1px solid var(--accent, #3a5a3a);padding:5px 8px;border-radius:5px;cursor:pointer;font-size:11px;font-weight:bold;">'+ 
           (n.resolvido?'Reabrir':'Marcar resolvida')+ 
         '</button>'+
         '<button onclick="editarNota(\''+_jsArg(n.id)+'\')" style="background:none;color:var(--text, #ddd);border:1px solid var(--border, #3a4a3a);padding:5px 8px;border-radius:5px;cursor:pointer;font-size:11px;font-weight:bold;">Editar</button>'+
         '<button onclick="deleteNote(\''+_jsArg(n.id)+'\')" style="background:rgba(215,90,78,.15);color:var(--danger, #f88);border:1px solid var(--danger, #5a3a3a);padding:5px 8px;border-radius:5px;cursor:pointer;font-size:11px;font-weight:bold;">'+
           'Excluir'+
         '</button>'+
       '</div>'+
       '</div>';
       
  return h;
}

function openFullPhoto(noteId){
  ensureNotas();
  var n=null;
  for(var i=0;i<NOTAS_CAMPO.length;i++){
    if(NOTAS_CAMPO[i].id===noteId){
      n=NOTAS_CAMPO[i];
      break;
    }
  }
  var _foto=_fotoNota(n);
  if(!_foto) return;
  
  var modal=document.getElementById('photoFullOvl');
  if(!modal){
    modal=document.createElement('div');
    modal.id='photoFullOvl';
    modal.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,0.92);display:none;align-items:center;justify-content:center;z-index:9999;cursor:pointer;';
    modal.onclick=function(){ modal.style.display='none'; };
    
    var img=document.createElement('img');
    img.id='photoFullImg';
    img.style.cssText='max-width:95vw;max-height:95vh;object-fit:contain;border-radius:4px;box-shadow:0 8px 32px rgba(0,0,0,0.8);';
    modal.appendChild(img);
    
    document.body.appendChild(modal);
  }
  
  document.getElementById('photoFullImg').src=_foto;
  modal.style.display='flex';
}

/* Editar a nota: título, categoria, severidade, ação e descrição. A foto, a
   posição e a data de criação ficam; a edição ganha data e carimbo de merge. */
function editarNota(noteId){
  ensureNotas();
  var n=NOTAS_CAMPO.find(function(x){ return x&&x.id===noteId; }); if(!n) return;
  try{ _map.closePopup(); }catch(e){}
  openNoteModal(n.lat, n.lng, n.id);
}
function _salvarNotaEditada(title,category,severity,recommendation,description){
  var n=NOTAS_CAMPO.find(function(x){ return x&&x.id===_editNoteId; });
  if(!n){ closeNoteModal(); return; }
  var foto=_tempPhotoBase64, tirar=_notaFotoRemovida&&!foto;
  /* A conta pode mudar enquanto o IndexedDB guarda a foto. */
  var editor=typeof _currentUserName==='function'?(_currentUserName()||''):'';
  var emailEditor=(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'';
  function concluir(){
    n.titulo=title; n.categoria=category; n.severidade=severity; n.recomendacao=recommendation; n.descricao=description;
    n.editadoEm=new Date().toISOString(); n.editadoPor=editor; n.editadoPorEmail=emailEditor; n._ts=_agoraTS(n._ts);
    if(tirar){
      delete n.fotoLocal; delete n.foto; delete _FOTO_NOTA[n.id];
      try{ var st=_fotosNotasStore(); if(st) st.apagar(n.id).catch(function(){}); }catch(e){}
    }
    saveNotas(); closeNoteModal(); renderNotas(true);
    try{ var _to=document.getElementById('todayOvl'); if(_to&&_to.classList.contains('open')) renderToday(); }catch(e){}
    _stxToast(tirar?'✓ Nota atualizada · foto removida':(foto?'✓ Nota atualizada · foto guardada neste aparelho':'✓ Nota atualizada'));
  }
  if(!foto){ concluir(); return; }
  _fotoNotaGuardar(n, foto).then(function(meta){ n.fotoLocal=meta; delete n.foto; concluir(); }, function(err){
    var cheio=err && err.name==='QuotaExceededError';
    alert('A foto não pôde ser guardada neste aparelho'+(cheio?' — não há espaço livre':' ('+((err&&err.message)||'erro desconhecido')+')')+
      '.\n\nA nota ainda não foi atualizada. Libere espaço ou remova a foto e salve de novo.');
  });
}
/* Notas que pedem "Aplicar tratamento" e ainda estão abertas são trabalho:
   entram no Hoje. Antes só existiam no mapa. */
function _notasPedindoAcao(){
  try{ ensureNotas(); }catch(e){ return []; }
  return (NOTAS_CAMPO||[]).filter(function(n){
    return n && n.recomendacao==='aplicar' && !n.resolvido && !(typeof _delNotas!=='undefined'&&_delNotas&&_delNotas[n.id]);
  }).sort(function(a,b){ return String(a.criadoEm||'').localeCompare(String(b.criadoEm||'')); });
}
function irParaNota(noteId){
  ensureNotas();
  var n=NOTAS_CAMPO.find(function(x){ return x&&x.id===noteId; }); if(!n) return;
  try{ if(typeof closeToday==='function') closeToday(); }catch(e){}
  try{ if(n.localId&&n.localId!==localAtivo&&typeof setLocalAtivo==='function') setLocalAtivo(n.localId); }catch(e){}
  try{
    _map.setView([n.lat,n.lng], Math.max(_map.getZoom(),18));
    renderNotas(true);
    _notesLayer.eachLayer(function(l){ var p=l.getLatLng&&l.getLatLng(); if(p&&Math.abs(p.lat-n.lat)<1e-9&&Math.abs(p.lng-n.lng)<1e-9&&l.openPopup) l.openPopup(); });
  }catch(e){}
}
function toggleNoteResolved(noteId){
  ensureNotas();
  var idx=-1;
  for(var i=0;i<NOTAS_CAMPO.length;i++){
    if(NOTAS_CAMPO[i].id===noteId){
      idx=i;
      break;
    }
  }
  if(idx!==-1){
    NOTAS_CAMPO[idx].resolvido=!NOTAS_CAMPO[idx].resolvido;
    NOTAS_CAMPO[idx]._ts=_agoraTS(NOTAS_CAMPO[idx]._ts); /* carimbo: resolver/reabrir mais novo vence no merge */
    saveNotas();
    try{ _map.closePopup(); }catch(e){}
    renderNotas(true);
    _stxToast(NOTAS_CAMPO[idx].resolvido?"✓ Observação marcada como resolvida!":"Observação reaberta.");
  }
}

function deleteNote(noteId){
  if(!confirm("Tem certeza que deseja excluir esta observação de campo?")) return;
  
  ensureNotas();
  var idx=-1;
  for(var i=0;i<NOTAS_CAMPO.length;i++){
    if(NOTAS_CAMPO[i].id===noteId){
      idx=i;
      break;
    }
  }
  if(idx!==-1){
    /* A foto pode estar só no IndexedDB, ainda não carregada no cache. Antes
       de apagá-la, inclua o arquivo no retrato e confirme uma cópia gravada. */
    return _safetySnapshotPhotos(safetySnap()).then(function(snap){
      var done, archived=new Promise(function(resolve){done=resolve;});
      var local=safetyBackup('antes de excluir observação de campo',snap,done);
      return (local?Promise.resolve(true):archived).then(function(guardado){
        if(!guardado)throw Error('Não foi possível guardar a cópia de segurança.');
        var atual=NOTAS_CAMPO.findIndex(function(n){return n.id===noteId;});
        if(atual<0)return false;
        _delNotas[noteId]=_agoraTS(NOTAS_CAMPO[atual]._ts);
        NOTAS_CAMPO.splice(atual,1);
        saveNotas();
        delete _FOTO_NOTA[noteId];
        var apagada=Promise.resolve();
        try{var st=_fotosNotasStore();if(st)apagada=st.apagar(noteId).catch(function(){});}catch(e){}
        try{ _map.closePopup(); }catch(e){}
        renderNotas(true);
        _stxToast("Observação excluída.");
        return apagada.then(function(){return true;});
      });
    }).catch(function(e){alert('Não foi possível guardar a observação e sua foto antes de excluir. A observação foi mantida.\n\n'+e.message);return false;});
  }
}
