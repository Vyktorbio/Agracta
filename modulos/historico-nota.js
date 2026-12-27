/* AGRACTA — HISTÓRICO POR NOTA NA GRADE DE AVALIAÇÃO
 *
 * Pedido de uso (14/12/2026): clicar numa nota e ver «15 → 18 · correção de
 * digitação», como no ODK, sem vasculhar a trilha inteira do estudo.
 *
 * A nota que já foi corrigida ganha uma marca no canto (↺ e quantas vezes
 * mudou). Tocar na marca abre o histórico dela: o valor lançado, cada troca
 * (antes → depois, motivo, quando e quem) e o que mudou nesta edição e ainda
 * não foi salvo. A marca é um <span>, não um <button>: na avaliação assinada a
 * grade fica dentro de um <fieldset disabled>, que desliga os botões, e é
 * justamente ali que o histórico mais interessa.
 *
 * Acima da grade, uma linha "N notas corrigidas nesta avaliação" abre a lista
 * de todas as correções desta avaliação.
 *
 * O dado vem da trilha do estudo, lida por vendor/historico-nota-core.js. Este
 * arquivo não grava nada. Ele envolve renderAvGrid (modulos/avaliacao.js): o
 * de sempre roda primeiro e as marcas entram depois, sem mudar a grade.
 *
 * Script clássico, carregado depois de modulos/avaliacao.js.
 */
(function(w,d){
  'use strict';
  var H=function(){ return w.HistoricoNotaCore; };
  /* Em leitura dupla, quem está com a prancheta (A ou B); fora dela, ninguém. */
  function _leitorDaVez(){ try{ var q=w.avQuemAtivo&&w.avQuemAtivo(); return (q==='A'||q==='B')?q:null; }catch(e){ return null; } }
  function esc2(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

  function css(){
    if(d.getElementById('hnCss')) return;
    var s=d.createElement('style'); s.id='hnCss';
    s.textContent=
      '.hn-cel{position:relative}'+
      '.hn-marca{position:absolute;top:-2px;right:-2px;min-width:22px;min-height:22px;padding:0 4px;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;'+
        'border-radius:11px;background:var(--gp-s2,#241a2a);border:1px solid var(--gp-line,#5a3a6b);color:var(--gp-text-3,#d8b6e6);font:700 10px/1 system-ui,sans-serif;cursor:pointer;z-index:2;user-select:none}'+
      '.hn-marca.hn-pend{border-style:dashed}'+
      '.hn-marca:focus-visible{outline:2px solid var(--accent,#37d684);outline-offset:1px}'+
      '.hn-resumo{display:flex;align-items:center;gap:8px;margin:0 0 8px;font-size:12px;color:var(--gp-text-3,#d8b6e6)}'+
      '.hn-resumo span[role=button]{text-decoration:underline;cursor:pointer}';
    (d.head||d.documentElement).appendChild(s);
  }

  /* A avaliação aberta no editor e o estudo dela. */
  function contexto(){
    var st=(typeof w._avStudy==='function')?w._avStudy():null;
    var avid=(typeof w.editingAvId!=='undefined')?w.editingAvId:null;
    if((!avid||avid==='__new__') && w._avBase && w._avBase.avid) avid=w._avBase.avid;
    var av=st&&(st.avaliacoes||[]).find(function(a){ return a&&a.id===avid; });
    return { st:st, avid:avid, av:av||null };
  }
  function grade(){ return w._avGrid||{notas:{},variaveis:[]}; }
  /* O que mudou nesta edição e ainda não foi salvo: a base de quando o editor
     abriu contra a grade. Em leitura dupla a grade é a leitura de um avaliador
     e a base é a consolidação: não dá para comparar, fica de fora. */
  function pendente(c, key, v){
    var b=w._avBase;
    if(!b||!c.avid||b.avid!==c.avid||b.nova) return null;
    try{ if(typeof w.avDupla==='function' && c.av && w.avDupla(c.av)) return null; }catch(e){}
    var de=((b.notas||{})[key]||{})[v], para=((grade().notas||{})[key]||{})[v];
    de=(de==null?'':String(de)); para=(para==null?'':String(para));
    if(de===para) return null;
    var reab=(w._avReopen&&w._avReopen.avid===c.avid)?w._avReopen.motivo:'';
    return { de:de, para:para, motivo:reab||'' };
  }
  function valorAtual(key,v){ var x=((grade().notas||{})[key]||{})[v]; return x==null?'':String(x); }

  function quando(ts){
    if(!ts) return '';
    try{ return (typeof w._agFormatDateTime==='function')?w._agFormatDateTime(new Date(ts),{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}):new Date(ts).toISOString(); }catch(e){ return ''; }
  }
  function quem(user,por){
    try{ if(typeof w._identidadeBPL==='function') return w._identidadeBPL(user,por).nome||''; }catch(e){}
    return user||por||'';
  }
  function rotuloParcela(c,key){
    try{
      var r=(w._avRowsForStudy(c.st,false)||[]).find(function(x){ return x.key===key; });
      if(r) return r.nome||((r.parcela?('Parcela '+r.parcela+' · '):'')+(r.label||key));
    }catch(e){}
    return key;
  }

  /* As linhas do histórico de uma nota, em texto. */
  function linhas(c,key,v){
    var hn=H().daNota(c.st,c.avid,key,v,{atual:valorAtual(key,v),pendente:pendente(c,key,v),leitor:_leitorDaVez()});
    var out=[];
    function cauda(x){
      if(x.pendente) return ' · nesta edição, ainda não salva';
      var p=[quando(x.ts), quem(x.user,x.por)].filter(Boolean).join(' · ');
      return (p?' · '+p:'')+(x.interrompida?' · gravação automática':'');
    }
    if(hn.lancamento) out.push('Lançada: '+H().valorBR(hn.lancamento.valor)+cauda(hn.lancamento));
    hn.mudancas.forEach(function(m){ out.push(H().rotulo(m)+cauda(m)); });
    if(!out.length) out.push('Nota ainda não lançada.');
    else if(!hn.mudancas.length) out.push('Sem correção desde o lançamento.');
    if(hn.incompleto) out.push('Atenção: uma edição desta avaliação mudou mais notas do que a trilha guardou em detalhe; esta nota pode ter mudado nela também (veja a trilha do estudo).');
    return out;
  }

  function abrir(key,v){
    var c=contexto(); if(!c.st||!H()) return;
    var sub=rotuloParcela(c,key)+' · '+v+(c.av&&c.av.data&&typeof w.isoToBR==='function'?' · avaliação de '+w.isoToBR(c.av.data):'');
    mostrar('Histórico da nota', sub, linhas(c,key,v).join('\n'));
  }
  function abrirTodas(){
    var c=contexto(); if(!c.st||!H()) return;
    var mud=marcas(c), ks=Object.keys(mud);
    var blocos=ks.map(function(k){
      var p=k.split('\u0001');
      return rotuloParcela(c,p[0])+' · '+p[1]+'\n'+linhas(c,p[0],p[1]).map(function(l){ return '– '+l; }).join('\n');
    });
    mostrar('Notas corrigidas', (c.av&&c.av.data&&typeof w.isoToBR==='function'?'Avaliação de '+w.isoToBR(c.av.data)+'. ':'')+'O motivo é pedido em toda correção de nota já lançada.',
      blocos.length?blocos.join('\n\n'):'Nenhuma nota corrigida nesta avaliação.');
  }
  function mostrar(titulo,sub,texto){
    if(typeof w._formulario==='function'){
      w._formulario({titulo:titulo, sub:sub, texto:texto, ok:'Fechar', semCancelar:true, campos:[]}, function(){ return ''; });
    } else { w.alert(titulo+'\n'+sub+'\n\n'+texto); }
  }

  /* Células com histórico: as corrigidas (trilha) e as mudadas nesta edição. */
  function marcas(c){
    var vs=(grade().variaveis||[]).slice(), out={};
    var salvas=c.avid?H().celulasMudadas(c.st,c.avid,vs,_leitorDaVez()):{};
    Object.keys(salvas).forEach(function(k){ out[k]={n:salvas[k],pend:false}; });
    var notas=grade().notas||{}, b=w._avBase, chaves={};
    if(b&&b.notas) Object.keys(b.notas).forEach(function(r){ chaves[r]=1; });
    Object.keys(notas).forEach(function(r){ chaves[r]=1; });
    Object.keys(chaves).forEach(function(r){
      vs.forEach(function(v){
        var p=pendente(c,r,v); if(!p||p.de==='') return; /* preencher vazio não é correção */
        var k=r+'\u0001'+v; out[k]={n:((out[k]&&out[k].n)||0)+1,pend:true};
      });
    });
    return out;
  }

  function chaveDe(el){
    var x=el.querySelector('[data-t][data-v]'); if(x) return [x.getAttribute('data-t'),x.getAttribute('data-v')];
    x=el.querySelector('[data-dt][data-dv]'); if(x) return [x.getAttribute('data-dt'),x.getAttribute('data-dv')];
    return null;
  }
  function decorar(){
    var wrap=d.getElementById('avGridWrap'); if(!wrap||!H()) return;
    var c=contexto(); if(!c.st) return;
    css();
    Array.prototype.forEach.call(wrap.querySelectorAll('.hn-marca,.hn-resumo'),function(e){ e.parentNode.removeChild(e); });
    var mud=marcas(c);
    var alvos=wrap.querySelectorAll('.av-table td, .av-ficha-var');
    Array.prototype.forEach.call(alvos,function(el){
      var kv=chaveDe(el); if(!kv) return;
      var m=mud[kv[0]+'\u0001'+kv[1]]; if(!m) return;
      el.classList.add('hn-cel');
      var s=d.createElement('span');
      s.className='hn-marca'+(m.pend?' hn-pend':'');
      s.setAttribute('role','button'); s.setAttribute('tabindex','0');
      s.setAttribute('data-hn-t',kv[0]); s.setAttribute('data-hn-v',kv[1]);
      s.setAttribute('aria-label','Ver o histórico desta nota ('+m.n+(m.n===1?' correção':' correções')+')');
      s.title='Ver o histórico desta nota';
      s.textContent='↺'+(m.n>1?m.n:'');
      el.appendChild(s);
    });
    var n=Object.keys(mud).length;
    if(n){
      var r=d.createElement('div'); r.className='hn-resumo';
      r.innerHTML=esc2(n+(n===1?' nota corrigida':' notas corrigidas')+' nesta avaliação')+' <span role="button" tabindex="0" data-hn-todas="1">ver histórico</span>';
      var antes=wrap.querySelector('.av-scroll');
      if(antes) antes.parentNode.insertBefore(r,antes); else wrap.appendChild(r);
    }
  }
  var _t=null;
  function decorarLogo(){ if(_t) clearTimeout(_t); _t=setTimeout(function(){ _t=null; try{ decorar(); }catch(e){} },120); }

  function ativar(e){
    var t=e.target; if(!t||!t.closest) return;
    var m=t.closest('.hn-marca');
    if(m){ e.preventDefault(); e.stopPropagation(); abrir(m.getAttribute('data-hn-t'),m.getAttribute('data-hn-v')); return; }
    if(t.closest('[data-hn-todas]')){ e.preventDefault(); abrirTodas(); }
  }
  function ligar(){
    d.addEventListener('click',ativar,true);
    d.addEventListener('keydown',function(e){ if((e.key==='Enter'||e.key===' ')&&e.target&&e.target.closest&&(e.target.closest('.hn-marca')||e.target.closest('[data-hn-todas]'))) ativar(e); },true);
    /* Uma nota trocada agora ganha a marca sem esperar a grade redesenhar. */
    d.addEventListener('focusout',function(e){ if(e.target&&e.target.closest&&e.target.closest('#avGridWrap')) decorarLogo(); },true);
  }
  function envolver(){
    var orig=w.renderAvGrid;
    if(typeof orig!=='function'||orig.__hn) return false;
    var env=function(){ var r=orig.apply(this,arguments); try{ decorar(); }catch(e){} return r; };
    env.__hn=true; env.original=orig;
    w.renderAvGrid=env;
    return true;
  }

  w.HistoricoNota={ abrir:abrir, abrirTodas:abrirTodas, decorar:decorar, linhas:function(key,v){ return linhas(contexto(),key,v); } };
  if(!envolver()) d.addEventListener('DOMContentLoaded',envolver);
  ligar();
})(window,document);
