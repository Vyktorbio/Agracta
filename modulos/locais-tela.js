/* AGRACTA — TELA DO LOCAL E LOCALIDADES
 *
 * Tirado do app.js na versão 533, sem mudar o corpo de nenhuma função.
 * Aqui moram: o chip do local no topo e o aviso de palpite, o menu de lugares,
 * o diagnóstico e a fusão de lugares duplicados, excluir local, as
 * localidades (que agrupam locais já salvos sob um nome), gerenciar locais,
 * o novo local pela busca de endereço e renomear local.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções e valores
 * iniciais; não lê o aparelho nem a nuvem.
 */
/* ---- UI: chip do local + menu + modal "Novo local" (busca geocoder) ---- */
function _locCss(){ if(document.getElementById('locCss'))return; var s=document.createElement('style'); s.id='locCss';
  s.textContent='.loc-chip{display:inline-flex;align-items:center;gap:6px;margin-top:5px;background:var(--surface-3,#161e1a);border:1px solid var(--border,#26322b);color:var(--accent,#37d684);padding:5px 11px;border-radius:999px;font:600 11px/1 -apple-system,system-ui,sans-serif;cursor:pointer;max-width:78vw;white-space:nowrap;transition:background .15s,border-color .15s}.loc-chip:hover{background:#1d2721;border-color:#33453a}.loc-chip b{color:#eaf3ed;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:44vw}.loc-chip .car{color:var(--text-3,#6d7f73);font-size:9px}.loc-chip .sub{color:var(--text-3,#6d7f73);font-weight:600}'+
  '.loc-menu{position:fixed;z-index:1600;background:#0e120e;border:1px solid #2a3a2a;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.6);min-width:230px;max-width:86vw;overflow:hidden;font:13px system-ui,sans-serif}.loc-mi{padding:9px 12px;color:#cfe0cf;cursor:pointer;display:flex;justify-content:space-between;gap:8px;align-items:center}.loc-mi:hover{background:#16241a}.loc-mi.on{background:#15301a}.loc-mi .sub{color:#6a8a6a;font-size:11px;display:flex;align-items:center;gap:6px}.loc-sep{height:1px;background:#1e2e1e}.loc-new{color:var(--text);font-weight:700}.loc-x{color:#7a5a5a;font-size:13px;padding:0 3px;cursor:pointer}.loc-x:hover{color:#ff8a80}'+
  '.loc-modal{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:1700;display:none;align-items:center;justify-content:center;padding:16px}.loc-box{background:#0e120e;border:1px solid #2a3a2a;border-radius:14px;max-width:440px;width:100%;padding:16px;font:13px system-ui,sans-serif;color:#dfeadf;box-sizing:border-box}.loc-box h3{margin:0 0 6px;font-size:15px;color:#cfe6cf}.loc-box label{display:block;font-size:11px;color:#8aa88a;margin:10px 0 3px;font-weight:600;letter-spacing:.4px}.loc-box input{width:100%;box-sizing:border-box;background:#0a0e0a;border:1px solid #2a3a2a;border-radius:8px;color:#eaf0ea;padding:9px;font-size:14px}.loc-box .row{display:flex;gap:8px}.loc-btn{flex:1;border:none;border-radius:9px;padding:10px;font-weight:700;cursor:pointer;font-size:13px}.loc-ok{background:var(--acao-bg);color:var(--acao-ink)}.loc-ok:hover{background:#35373c}.loc-cancel{background:#222;color:#bbb}.loc-2nd{background:var(--surface);color:var(--text);border:1px solid var(--border)}.loc-res{margin-top:6px;max-height:168px;overflow:auto}.loc-ri{padding:8px;border:1px solid #1e2e1e;border-radius:8px;margin-top:5px;cursor:pointer;font-size:12px;color:#cfe0cf}.loc-ri:hover{background:#16241a}'+
  '.lm-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--border-soft,#1e2e1e)}.lm-info{display:flex;flex-direction:column;gap:2px;min-width:0}.lm-info b{color:var(--text,#eaf3ed);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lm-info span{font-size:11px;color:var(--text-3,#6a8a6a)}.lm-del{flex:none;background:rgba(216,75,67,.12);color:var(--danger,#d84b43);border:1px solid rgba(216,75,67,.42);border-radius:8px;padding:7px 13px;font-size:12px;font-weight:700;cursor:pointer}.lm-del:hover{background:rgba(216,75,67,.22)}'+
  '.lm-sec{flex:none;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:7px 11px;font-weight:700;cursor:pointer}.lm-grp{margin-top:12px;border:1px solid var(--border,#26322b);border-radius:10px;padding:0 10px}.lm-grp .lm-row:last-child{border-bottom:none}.lm-grp-h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0 8px;border-bottom:1px solid var(--border,#26322b)}.lm-in{flex-wrap:wrap}.lm-in .lm-info{flex:1 1 120px}'+
  '.lm-chks{max-height:46vh;overflow:auto}.loc-box .lm-chk{display:flex;align-items:center;gap:10px;margin:0;padding:9px 2px;border-bottom:1px solid var(--border-soft,#1e2e1e);cursor:pointer;color:var(--text,#eaf3ed);font-size:13px;font-weight:400;letter-spacing:0}.loc-box .lm-chk input{width:18px;height:18px;padding:0;margin:0;flex:none}.lm-chk span{display:flex;flex-direction:column;gap:2px;min-width:0}.lm-chk b{font-weight:700}.lm-chk i{font-style:normal;font-size:11px;color:var(--text-3,#6a8a6a)}'+
  '.loc-grp{padding:8px 12px 3px;font-size:11px;font-weight:700;color:#8aa88a}.loc-in{padding-left:24px}';
  document.head.appendChild(s);
}
/* Aviso de abertura por palpite: uma vez por sessão, e só quando havia escolha
   a fazer. Abrir no lugar errado sem dizer nada foi o relato duas vezes — a
   pessoa via o app noutro lugar e não tinha como saber por quê nem o que fazer.
   O toque no nome do lugar grava a preferência e o palpite nunca mais acontece. */
var _localAvisou=false;
function _localAvisaPalpite(){
  if(_localAvisou) return;
  if(_localMotivo!=='evidencia') return;
  if(!LOCAIS || Object.keys(LOCAIS).length<2) return;   /* um lugar só: não houve escolha */
  _localAvisou=true;
  var nome=(LOCAIS[localAtivo]&&LOCAIS[localAtivo].nome)||'—';
  try{ if(typeof _stxToast==='function')
    _stxToast('Abrindo em '+nome+' — onde você mexeu por último. Toque no nome do lugar para escolher outro e o app passa a abrir sempre nele.', 7000);
  }catch(e){}
}
function buildLocalChip(){
  _locCss(); ensureLocais();
  var host=document.querySelector('.top-bar > div:first-child'); if(!host) return;
  var chip=document.getElementById('localChip');
  if(!chip){ chip=document.createElement('div'); chip.id='localChip'; chip.className='loc-chip'; chip.onclick=toggleLocalMenu; host.appendChild(chip); }
  var nome=(LOCAIS[localAtivo]&&LOCAIS[localAtivo].nome)||'—';
  var _ld=(LOCAIS[localAtivo]&&LOCAIS[localAtivo].localidade)||'';
  if(_ld && _locNorm(nome).indexOf(_locNorm(_ld))<0) nome=_ld+' › '+nome;
  var n=quadrasDoLocal(localAtivo).length;
  chip.innerHTML='<b>'+esc(nome)+'</b> <span class="sub">'+n+' quadra'+(n===1?'':'s')+'</span> <span class="car">▾</span>';
  _localAvisaPalpite();
}
function closeLocalMenu(){ var m=document.getElementById('localMenu'); if(m) m.remove(); document.removeEventListener('click', _locMenuOutside, true); }
function _locMenuOutside(e){ var m=document.getElementById('localMenu'), c=document.getElementById('localChip'); if(m && !m.contains(e.target) && c && !c.contains(e.target)) closeLocalMenu(); }
/* ---------------------------------------- lugares duplicados ---------------
   O merge entre aparelhos pode criar duas entradas em LOCAIS para a MESMA
   estação (ids diferentes, mesmo nome) — foi o que fez Iracemápolis aparecer
   como duas localidades. Vínculo órfão o ensureLocais já resolve; isto aqui é
   o outro caso, que ele não vê porque as duas entradas são válidas. */
function _locNorm(s){
  return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
         .toLowerCase().replace(/\s+/g,' ').trim();
}
function diagnosticarLugares(){
  ensureLocais();
  var lugares=Object.keys(LOCAIS).map(function(id){
    return { id:id, nome:LOCAIS[id].nome||'(sem nome)',
             quadras:quadrasDoLocal(id).length, ativo:(id===localAtivo) };
  });
  var porNome={};
  lugares.forEach(function(l){ var k=_locNorm(l.nome); (porNome[k]=porNome[k]||[]).push(l); });
  var grupos=Object.keys(porNome).map(function(k){ return porNome[k]; })
              .filter(function(g){ return g.length>1; });
  return { lugares:lugares, duplicados:grupos };
}
/* Funde os de mesmo nome, mantendo o que tem mais quadras (empate: o ativo). */
function fundirLugaresDuplicados(silencioso){
  var d=diagnosticarLugares();
  if(!d.duplicados.length){
    if(!silencioso && typeof _stxToast==='function') _stxToast('Nenhum local duplicado.');
    return 0;
  }
  var movidas=0, apagados=[];
  d.duplicados.forEach(function(g){
    var alvo=g.slice().sort(function(a,b){
      if(b.quadras!==a.quadras) return b.quadras-a.quadras;
      return (b.ativo?1:0)-(a.ativo?1:0);
    })[0];
    g.forEach(function(l){
      if(l.id===alvo.id) return;
      /* Carimbo em cada quadra movida e lápide no local apagado: sem eles a
         próxima gravação mesclava com a nuvem, o local duplicado voltava e as
         quadras voltavam para ele (revisão do zero, 20/12). */
      quadrasDoLocal(l.id).forEach(function(q){ QLOCAL[q]=alvo.id; if(typeof _touchQLocal==='function') _touchQLocal(q); movidas++; });
      delete LOCAIS[l.id]; apagados.push(l.nome);
      if(typeof _delLocais==='object' && _delLocais && typeof _agoraTS==='function') _delLocais[l.id]=_agoraTS();
      if(localAtivo===l.id) localAtivo=alvo.id;
    });
  });
  saveQLocal(); saveLocais(); if(typeof saveDelTombs==='function') saveDelTombs();
  /* A fusão faz o id perdedor sumir. Se o usuário estava nele, a preferência tem
     de acompanhar -- id E nome --, senão a próxima abertura cai no palpite: era
     por aqui que o "Iracemápolis duplicado" virava "abriu no Picolini". */
  _localGravaPreferencia(localAtivo);
  if(typeof _touchGeoref==='function') _touchGeoref();
  if(typeof cloudSaveSoon==='function') cloudSaveSoon();
  try{ buildLocalChip(); }catch(e){}
  try{ render(); }catch(e){}
  if(!silencioso && typeof _stxToast==='function')
    _stxToast(apagados.length+' '+(apagados.length>1?'locais':'local')+' duplicado'+(apagados.length>1?'s':'')+' fundido'+(apagados.length>1?'s':'')+' · '+movidas+' quadras religadas');
  return apagados.length;
}
function toggleLocalMenu(){ if(document.getElementById('localMenu')){ closeLocalMenu(); } else { openLocalMenu(); } }
function openLocalMenu(){
  _locCss(); ensureLocais(); closeLocalMenu();
  var chip=document.getElementById('localChip'), r=chip?chip.getBoundingClientRect():{left:12,bottom:50};
  var m=document.createElement('div'); m.id='localMenu'; m.className='loc-menu';
  var html='';
  _localidadesBlocos().forEach(function(b){
    if(b.nome) html+='<div class="loc-grp">'+esc(b.nome)+'</div>';
    b.ids.forEach(function(id){ var Lc=LOCAIS[id], n=quadrasDoLocal(id).length, on=(id===localAtivo);
      html+='<div class="loc-mi'+(on?' on':'')+(b.nome?' loc-in':'')+'" data-go="'+id+'"><span>'+(on?'✓ ':'')+esc(Lc.nome)+'</span><span class="sub">'+n+'q</span></div>';
    });
  });
  var _dup=diagnosticarLugares().duplicados;
  if(_dup.length){
    html+='<div class="loc-sep"></div><div class="loc-mi" data-fundir="1" style="color:var(--ag-warn,#a8571e)">'+
          '&#9888; '+_dup.length+' '+(_dup.length>1?'locais':'local')+' repetido'+(_dup.length>1?'s':'')+' — juntar</div>';
  }
  html+='<div class="loc-sep"></div><div class="loc-mi loc-new" data-new="1">'+ic('plus',15)+' Novo local…</div>'+
        '<div class="loc-mi loc-manage" data-manage="1">'+ic('gear',15)+' Gerenciar locais</div>';
  m.innerHTML=html; document.body.appendChild(m);
  m.style.left=Math.max(8,Math.min(r.left, window.innerWidth-m.offsetWidth-8))+'px';
  m.style.top=((r.bottom||50)+6)+'px';
  m.addEventListener('click', function(e){
    var it=e.target.closest('.loc-mi'); if(!it) return;
    if(it.getAttribute('data-fundir')){
      var d=diagnosticarLugares();
      var txt=d.duplicados.map(function(g){
        return '• ' + g[0].nome + ' (' + g.map(function(x){ return x.quadras+'q'; }).join(' + ') + ')';
      }).join('\n');
      if(confirm('Estes locais têm o mesmo nome e são a mesma coisa:\n\n'+txt+
                 '\n\nJuntar num só? As quadras vão todas para o que tem mais, nenhuma é apagada.')){
        closeLocalMenu(); fundirLugaresDuplicados();
      }
      return;
    }
    if(it.getAttribute('data-new')){ closeLocalMenu(); abrirNovoLocal(); return; }
    if(it.getAttribute('data-manage')){ closeLocalMenu(); gerenciarLocais(); return; }
    var go=it.getAttribute('data-go'); if(go) setLocalAtivo(go);
  });
  setTimeout(function(){ document.addEventListener('click', _locMenuOutside, true); },0);
}
function excluirLocal(id){
  ensureLocais(); if(!LOCAIS[id]) return;
  if(Object.keys(LOCAIS).length<=1){ alert('Não é possível excluir o último local — precisa existir pelo menos um.'); return; }
  var qs=quadrasDoLocal(id), nome=LOCAIS[id].nome;
  var temEstudo=qs.some(_quadraTemEstudo);
  if(temEstudo && !_papelPermite('excluir')) return;
  var _apagar=function(){
    safetyBackup('antes de excluir local '+nome);
    qs.forEach(function(q){ delete QGEO[q]; if(data[q]) delete data[q]; delete QLOCAL[q]; if(QNOME) delete QNOME[q]; _delQuadras[q]=_agoraTS(); });
    delete LOCAIS[id];
    _delLocais[id]=_agoraTS(); saveDelTombs();
    var resto=Object.keys(LOCAIS);
    if(localAtivo===id) localAtivo=resto[0];
    _cloudAllowShrink=true; /* exclusão intencional (merge preserva adições de outros aparelhos) */
    saveQGEO(); save(); saveLocais(); saveQLocal(); saveQNome();
    if(typeof updateAgendaBadge==='function') updateAgendaBadge();
    setLocalAtivo(localAtivo);
    if(document.getElementById('locManage')) gerenciarLocais(); /* re-renderiza o painel se aberto */
  };
  var rotulo='Excluir o local "'+nome+'"'+(qs.length?(qs.length>1?(' e suas '+qs.length+' quadras.'):' e sua quadra.'):'.');
  /* Sem estudo dentro, a senha (que só a nuvem confere) não protege dado de
     ensaio nenhum — e quem trabalha só no aparelho ficava com o local de teste
     para sempre. Aí basta digitar o nome. Com estudo, a assinatura continua. */
  if(!temEstudo && !_nuvemConectada()){
    _formulario({titulo:'Excluir local', sub:rotulo+' Nenhum estudo neste local.', ok:'Excluir',
      campos:[{id:'nome', rotulo:'Para confirmar, digite o nome do local', obrigatorio:true, placeholder:nome}]},
      function(v){
        if(v.nome.toLowerCase()!==String(nome).trim().toLowerCase()) return 'O nome não confere. Nada foi excluído.';
        _apagar(); return '';
      });
    return;
  }
  requireDeletePassword(rotulo, _apagar);
}
/* Painel "Gerenciar locais" — excluir qualquer local (com confirmação forte) */
/* ---- Localidades: agrupam locais JÁ salvos sob um nome (ex.: as duas áreas do
   Bosqueiro). O nome fica no próprio local (LOCAIS[id].localidade), então vai
   para a nuvem junto com ele, sem coleção nova. Separar = tirar esse campo:
   o local e as quadras dele não mudam. */
var _locdChave='';
function _kq(k){ return encodeURIComponent(k).replace(/'/g,'%27'); }
function _localidadeDe(id){ var L=LOCAIS&&LOCAIS[id]; return (L&&L.localidade)||''; }
function _localidadesBlocos(){
  var blocos=[], porChave={};
  Object.keys(LOCAIS).forEach(function(id){
    var nm=_localidadeDe(id), k=nm?_locNorm(nm):'';
    if(!k){ blocos.push({nome:'', ids:[id]}); return; }
    if(!porChave[k]){ porChave[k]={nome:nm, ids:[]}; blocos.push(porChave[k]); }
    porChave[k].ids.push(id);
  });
  return blocos;
}
function _localidadesRefresh(msg){
  var m=document.getElementById('locModal'); if(m) m.style.display='none';
  try{ buildLocalChip(); }catch(e){}
  if(document.getElementById('locManage')) gerenciarLocais();
  if(msg && typeof _stxToast==='function') _stxToast(msg);
}
function abrirLocalidade(kEnc){
  _locCss(); ensureLocais();
  _locdChave=kEnc?decodeURIComponent(kEnc):'';
  var atual='', sel={}, ids=[];
  if(_locdChave) Object.keys(LOCAIS).forEach(function(id){ if(_locNorm(_localidadeDe(id))===_locdChave){ atual=_localidadeDe(id); sel[id]=1; } });
  _localidadesBlocos().forEach(function(b){ ids=ids.concat(b.ids); });
  var lista=ids.map(function(id){
    var Lc=LOCAIS[id], n=quadrasDoLocal(id).length, outra=_localidadeDe(id);
    var dica=(outra && !sel[id]) ? ' · está em '+esc(outra) : '';
    return '<label class="lm-chk"><input type="checkbox" value="'+id+'"'+(sel[id]?' checked':'')+'><span><b>'+esc(Lc.nome)+'</b><i>'+n+' quadra'+(n===1?'':'s')+dica+'</i></span></label>';
  }).join('');
  var m=document.getElementById('locModal');
  if(!m){ m=document.createElement('div'); m.id='locModal'; m.className='loc-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; }
  document.body.appendChild(m); /* por último no DOM: fica acima do painel Gerenciar locais */
  m.innerHTML='<div class="loc-box"><h3>'+(_locdChave?'Editar localidade':'Nova localidade')+'</h3>'+
    '<div style="font-size:11px;color:var(--gp-text-2,#6a8a6a);margin-bottom:2px">Junta locais já salvos sob um nome. Os locais e as quadras ficam como estão, e podem ser separados depois.</div>'+
    '<label>Nome da localidade</label><input id="locdNome" placeholder="Ex.: Fazenda Santa Rita" autocomplete="off" value="'+esc(atual)+'">'+
    '<label>Locais que entram nela</label><div class="lm-chks">'+lista+'</div>'+
    '<div class="row" style="margin-top:12px"><button class="loc-btn loc-ok" onclick="salvarLocalidade()">'+(_locdChave?'Salvar':'Criar localidade')+'</button><button class="loc-btn loc-cancel" onclick="document.getElementById(\'locModal\').style.display=\'none\'">Cancelar</button></div></div>';
  m.style.display='flex';
  setTimeout(function(){ var i=document.getElementById('locdNome'); if(i && !_locdChave) i.focus(); },60);
}
function salvarLocalidade(){
  ensureLocais();
  var nome=((document.getElementById('locdNome')||{}).value||'').trim();
  if(!nome){ alert('Dê um nome à localidade.'); return; }
  var marc={}, nMarc=0;
  document.querySelectorAll('#locModal .lm-chks input:checked').forEach(function(c){ marc[c.value]=1; nMarc++; });
  if(!nMarc){ alert('Marque pelo menos um local.'); return; }
  var k=_locNorm(nome), mudou=0;
  if(!_locdChave){ /* nova, mas já existe uma com esse nome: os locais entram nela, com o nome que ela já tem */
    Object.keys(LOCAIS).forEach(function(id){ var a=_localidadeDe(id); if(a && _locNorm(a)===k && !marc[id]) nome=a; });
  }
  Object.keys(LOCAIS).forEach(function(id){
    var L=LOCAIS[id], atual=L.localidade||'';
    if(marc[id]){ if(atual!==nome){ L.localidade=nome; _touchLocal(id); mudou++; } }
    else if(_locdChave && atual && _locNorm(atual)===_locdChave){ delete L.localidade; _touchLocal(id); mudou++; }
  });
  if(mudou) saveLocais();
  _localidadesRefresh(mudou ? 'Localidade "'+nome+'" · '+nMarc+' '+(nMarc===1?'local':'locais') : '');
}
function separarDaLocalidade(id){
  ensureLocais(); var L=LOCAIS[id]; if(!L||!L.localidade) return;
  var ld=L.localidade; delete L.localidade; _touchLocal(id); saveLocais();
  _localidadesRefresh('"'+L.nome+'" separado de '+ld);
}
function desfazerLocalidade(kEnc){
  ensureLocais();
  var k=decodeURIComponent(kEnc||''), ids=Object.keys(LOCAIS).filter(function(id){ return _locNorm(_localidadeDe(id))===k; });
  if(!ids.length) return;
  var nome=_localidadeDe(ids[0]);
  if(!confirm('Desfazer a localidade "'+nome+'"?\n\nOs '+ids.length+' '+(ids.length===1?'local':'locais')+' e as quadras continuam como estão; só deixam de ficar agrupados.')) return;
  ids.forEach(function(id){ delete LOCAIS[id].localidade; _touchLocal(id); });
  saveLocais();
  _localidadesRefresh('Localidade "'+nome+'" desfeita');
}
function gerenciarLocais(){
  _locCss(); ensureLocais();
  var m=document.getElementById('locManage');
  if(!m){ m=document.createElement('div'); m.id='locManage'; m.className='loc-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  function linha(id, dentro){ var Lc=LOCAIS[id], n=quadrasDoLocal(id).length;
    return '<div class="lm-row'+(dentro?' lm-in':'')+'"><div class="lm-info"><b>'+esc(Lc.nome)+'</b><span>'+n+' quadra'+(n===1?'':'s')+'</span></div>'+
      '<div class="lm-acts" style="display:flex;gap:6px">'+
      '<button class="lm-sec" onclick="renomearLocal(\''+id+'\')">Renomear</button>'+
      (dentro?'<button class="lm-sec" onclick="separarDaLocalidade(\''+id+'\')">Separar</button>':'')+
      '<button class="lm-del" onclick="excluirLocal(\''+id+'\')">Excluir</button></div></div>';
  }
  var rows=_localidadesBlocos().map(function(b){
    if(!b.nome) return linha(b.ids[0], false);
    var k=_kq(_locNorm(b.nome)), q=b.ids.length;
    return '<div class="lm-grp"><div class="lm-grp-h"><div class="lm-info"><b>'+esc(b.nome)+'</b><span>Localidade · '+q+' '+(q===1?'local':'locais')+'</span></div>'+
      '<div class="lm-acts" style="display:flex;gap:6px"><button class="lm-sec" onclick="abrirLocalidade(\''+k+'\')">Editar</button><button class="lm-sec" onclick="desfazerLocalidade(\''+k+'\')" title="Separa os locais de novo; as quadras não mudam">Desagrupar</button></div></div>'+
      b.ids.map(function(id){ return linha(id, true); }).join('')+'</div>';
  }).join('');
  m.innerHTML='<div class="loc-box" style="position:relative"><button class="panel-x-tr" onclick="document.getElementById(\'locManage\').style.display=\'none\'" aria-label="Fechar" title="Fechar">✕</button><h3>'+ic('gear',16)+' Gerenciar locais</h3>'+
    '<div style="font-size:11px;color:var(--gp-text-3,#8a948e);margin-bottom:8px">Excluir um local apaga também as quadras dele. Localidade agrupa locais, como duas áreas da mesma fazenda.</div>'+
    '<button class="loc-btn loc-2nd" style="width:100%;flex:none;display:flex;align-items:center;justify-content:center;gap:6px;margin-bottom:2px" onclick="abrirLocalidade(\'\')">'+ic('plus',15)+' Nova localidade</button>'+
    rows+
    '<div class="row" style="margin-top:12px"><button class="loc-btn loc-cancel" onclick="document.getElementById(\'locManage\').style.display=\'none\'">Fechar</button></div></div>';
  m.style.display='flex';
}
function abrirNovoLocal(){
  _locCss();
  var m=document.getElementById('locModal');
  if(!m){ m=document.createElement('div'); m.id='locModal'; m.className='loc-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  _locPick=null;
  m.innerHTML='<div class="loc-box">'+
    '<h3>Novo local</h3>'+
    '<div style="font-size:11px;color:var(--gp-text-2,#6a8a6a);margin-bottom:2px">Depois de criar o local, desenhe as quadras no mapa.</div>'+
    '<label>Nome do local</label><input id="locNome" placeholder="Ex.: Fazenda Cordeirópolis" autocomplete="off">'+
    '<label>Buscar endereço / cidade</label>'+
    '<div class="row"><input id="locBusca" placeholder="Ex.: Cordeirópolis SP" autocomplete="off"><button class="loc-btn loc-2nd" style="flex:none;padding:10px 14px" onclick="geocodeGo()">Buscar</button></div>'+
    '<div id="locRes" class="loc-res"></div>'+
    '<div style="font-size:11px;color:var(--gp-text-2,#6a8a6a);margin:10px 0 2px">…ou use o que está visível no mapa agora:</div>'+
    '<div class="row" style="margin-top:4px"><button class="loc-btn loc-ok" onclick="criarLocal()">Criar local</button><button class="loc-btn loc-cancel" onclick="document.getElementById(\'locModal\').style.display=\'none\'">Cancelar</button></div>'+
    '</div>';
  m.style.display='flex';
  setTimeout(function(){ var i=document.getElementById('locNome'); if(i) i.focus(); var bi=document.getElementById('locBusca'); if(bi) bi.onkeydown=function(e){ if(e.key==='Enter'){ e.preventDefault(); geocodeGo(); } }; },60);
}
function geocodeGo(){
  var q=((document.getElementById('locBusca')||{}).value||'').trim();
  var res=document.getElementById('locRes');
  /* "Buscar" vazio não fazia nada; sem internet esperava o erro da rede. Uso 6. */
  if(!q){ if(res) res.innerHTML='<div style="color:var(--gp-text-3,#8aa88a);font-size:12px;padding:6px">Digite um endereço ou cidade para buscar.</div>'; var _lb=document.getElementById('locBusca'); if(_lb&&_lb.focus) _lb.focus(); return; }
  if(navigator.onLine===false){ if(res) res.innerHTML='<div style="color:var(--ag-err,#c88);font-size:12px;padding:6px">Sem internet: a busca de endereço precisa de conexão. Use o que está visível no mapa agora.</div>'; return; }
  if(res) res.innerHTML='<div style="color:var(--gp-text-3,#8aa88a);font-size:12px;padding:6px">Buscando…</div>';
  fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=pt-BR&q='+encodeURIComponent(q))
    .then(function(r){return r.json();}).then(function(arr){
      if(!arr||!arr.length){ if(res) res.innerHTML='<div style="color:var(--ag-err,#c88);font-size:12px;padding:6px">Nada encontrado.</div>'; return; }
      if(res){ res.innerHTML=arr.map(function(o,i){ return '<div class="loc-ri" data-i="'+i+'">'+esc(o.display_name)+'</div>'; }).join('');
        res.querySelectorAll('.loc-ri').forEach(function(el){ el.onclick=function(){ var o=arr[+el.getAttribute('data-i')];
          _locPick={centro:[parseFloat(o.lat),parseFloat(o.lon)], zoom:16};
          if(_map) _map.setView(_locPick.centro,_locPick.zoom);
          res.querySelectorAll('.loc-ri').forEach(function(x){x.style.borderColor='#1e2e1e';}); el.style.borderColor='#3a7a3a';
          var nm=document.getElementById('locNome'); if(nm&&!nm.value) nm.value=(o.name||o.display_name.split(',')[0]);
        }; });
      }
    }).catch(function(){ if(res) res.innerHTML='<div style="color:var(--ag-err,#c88);font-size:12px;padding:6px">Erro na busca (sem internet?).</div>'; });
}
function criarLocal(){
  ensureLocais();
  var nome=((document.getElementById('locNome')||{}).value||'').trim();
  if(!nome){ alert('Dê um nome ao local.'); return; }
  var centro, zoom;
  if(_locPick){ centro=_locPick.centro; zoom=_locPick.zoom; }
  else if(_map){ var c=_map.getCenter(); centro=[c.lat,c.lng]; zoom=_map.getZoom(); }
  else { centro=ESTACAO_CENTER.slice(); zoom=ESTACAO_ZOOM; }
  var id=novoLocalId();
  LOCAIS[id]={nome:nome, centro:centro, zoom:zoom}; _touchLocal(id); saveLocais(); _locPick=null;
  var m=document.getElementById('locModal'); if(m) m.style.display='none';
  setLocalAtivo(id);
  /* Painel do app no lugar do alert(), e o caminho com os nomes de hoje: o
     botão "Ferramentas do mapa (camadas)" virou "Mapa" na barra de baixo. Uso 6. */
  setTimeout(function(){ _avisoApp('Local "'+nome+'" criado','Agora desenhe as quadras deste local: toque em Mapa (barra de baixo) → Editar quadras → ＋ Nova quadra.\n\nElas já ficam georreferenciadas e o NDVI funciona dentro delas.'); },180);
}

function renomearLocal(id){
  ensureLocais(); if(!LOCAIS[id]) return;
  _locCss();
  var m=document.getElementById('locModal');
  if(!m){ m=document.createElement('div'); m.id='locModal'; m.className='loc-modal'; m.onclick=function(e){ if(e.target===m) m.style.display='none'; }; document.body.appendChild(m); }
  m.innerHTML='<div class="loc-box"><h3>Renomear local</h3>'+
    '<label>Novo nome</label><input id="locRenInp" autocomplete="off" value="'+esc(LOCAIS[id].nome||'')+'">'+
    '<div class="row" style="margin-top:10px"><button class="loc-btn loc-ok" onclick="salvarRenomearLocal(\''+id+'\')">Salvar</button><button class="loc-btn loc-cancel" onclick="document.getElementById(\'locModal\').style.display=\'none\'">Cancelar</button></div></div>';
  m.style.display='flex';
  setTimeout(function(){ var i=document.getElementById('locRenInp'); if(i){ i.focus(); try{i.select();}catch(e){} i.onkeydown=function(e){ if(e.key==='Enter'){ e.preventDefault(); salvarRenomearLocal(id); } }; } },60);
}
function salvarRenomearLocal(id){
  ensureLocais(); if(!LOCAIS[id]) return;
  var nv=((document.getElementById('locRenInp')||{}).value||'').trim();
  if(!nv){ alert('Dê um nome ao local.'); return; }
  LOCAIS[id].nome=nv; _touchLocal(id); saveLocais();
  var m=document.getElementById('locModal'); if(m) m.style.display='none';
  if(typeof buildLocalChip==='function') buildLocalChip();
  try{ render(); }catch(e){}
  if(document.getElementById('locManage')) gerenciarLocais();
}
