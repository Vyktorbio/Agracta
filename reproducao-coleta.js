/* reproducao-coleta.js — reprodução da coleta no mapa do estudo.
 *
 * A regra mora em vendor/reproducao-core.js (visitas, sinais, CSV, desenho).
 * Aqui só a tela:
 *
 *   abrirReproducaoColeta(qid, sid, avId?)  botão "Reprodução da coleta" no
 *     cartão Planejamento da ficha (só estudo de campo) e no painel "Notas" do
 *     mapa. Escolhe a avaliação e, se quiser, a pessoa, e repassa a coleta
 *     parada por parada, na ordem em que as notas foram lançadas, no desenho do
 *     croqui posicionado (norte para cima): a parcela da vez acende em azul, o
 *     ponto do GPS aparece com a margem dele, e o caminho vai se formando.
 *     Mostra o resumo (início, fim, duração, dentro/perto/longe) e os pontos de
 *     atenção, e baixa o CSV (uma linha por nota) e o desenho em SVG para o
 *     dossiê da auditoria.
 *
 * Só lê. Usa as notas com local que notas-local.js já grava; nota antiga ou
 * lançada sem GPS fica de fora e é contada. NÃO lê o valor das notas: a
 * auditoria da coleta não precisa ver o resultado do ensaio.
 */
(function(w){
'use strict';
var d=w.document;
var VELOCIDADES=[{id:'lenta',ms:1600,txt:'Lenta'},{id:'normal',ms:800,txt:'Normal'},{id:'rapida',ms:300,txt:'Rápida'}];

function R(){ return w.ReproducaoCore; }
function escH(x){ return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function toast(msg){ try{ if(typeof w._stxToast==='function') w._stxToast(msg); else alert(msg); }catch(e){} }
function dados(){ try{ return (typeof data!=='undefined'&&data)?data:(w.data||{}); }catch(e){ return w.data||{}; } }
function estudoDe(qid,sid){
  var q=dados()[qid]; return ((q&&q.estudos)||[]).find(function(s){ return s&&s.id===sid; })||null;
}
function qidDoEstudo(sid){
  var dd=dados(), achado=null;
  Object.keys(dd).some(function(qid){ if(qid==='__config') return false; if(estudoDe(qid,sid)){ achado=qid; return true; } return false; });
  return achado;
}
function dataBR(iso){ try{ return (typeof isoToBR==='function'&&isoToBR(iso))||iso||''; }catch(e){ return iso||''; } }
function avaliacoes(st){
  return (st.avaliacoes||[]).slice().sort(function(a,b){ return String(a.data||'').localeCompare(String(b.data||''))||String(a.hora||'').localeCompare(String(b.hora||'')); });
}
function rotuloAv(av,i){
  var m=''; try{ var mm=typeof avMomento==='function'?avMomento(av,null):null; if(mm&&mm.explicito) m=mm.rotulo; }catch(e){}
  return 'Avaliação '+(i+1)+' · '+(dataBR(av.data)||'sem data')+(m?' · '+m:'');
}
function linhas(st){ try{ return _avRowsForStudy(JSON.parse(JSON.stringify(st)),true)||[]; }catch(e){ return []; } }
function codigo(r){ return (r.parcela!=null&&String(r.parcela)!=='')?String(r.parcela):String(r.campo||r.label||r.key); }
function versao(){ try{ var t=d.querySelector('script[src*="runtime-status.js"]'); var m=t&&/v=(\d+)/.exec(t.getAttribute('src')); if(m) return String(m[1]).replace(/^(\d+)(\d)(\d)$/,'$1.$2.$3'); }catch(e){} return ''; }

/* Notas sem local da avaliação: só as chaves do carimbo, nunca o valor. */
function contarSemLocal(av,quem){
  var n=0, metas=(av&&av.notasMeta)||{};
  Object.keys(metas).forEach(function(row){
    Object.keys(metas[row]||{}).forEach(function(v){
      var me=metas[row][v]; if(!me||me.loc||!me.ts) return; /* sem ts: parcela esvaziada na troca de tratamento */
      if(quem!=null&&String(me.user||me.por||'')!==quem) return;
      n++;
    });
  });
  return n;
}
function notasDaAvaliacao(qid,st,avId){
  if(!w.AgNotasLocal||!w.AgNotasLocal.notasDoEstudo) return [];
  return w.AgNotasLocal.notasDoEstudo(qid,st).filter(function(n){ return n.avId===avId; });
}

/* O desenho: o croqui posicionado, girado para o norte, em metros a partir
   da âncora; os pontos do GPS no mesmo quadro. Sem croqui, só os pontos. */
function geometria(st,rows){
  var g=null, rot={}, ordem={};
  rows.forEach(function(r){ rot[r.key]=codigo(r); });
  try{ g=(w.AgractaParcelas&&w.AgractaParcelas.layout)?w.AgractaParcelas.layout(st):null; }catch(e){ g=null; }
  var geo={parcelas:[], posicionado:false}, ref=null;
  if(g&&g.pos&&g.parcelas&&g.parcelas.length&&w.CroquiCore){
    ref=g.pos; geo.posicionado=true;
    var ang=g.pos.ang||0, ca=Math.cos(ang), sa=Math.sin(ang);
    var forma=w.CroquiCore.formaLocal||function(p){ return [[[p.x,p.y],[p.x+p.w,p.y],[p.x+p.w,p.y+p.h],[p.x,p.y+p.h]]]; };
    geo.parcelas=g.parcelas.map(function(p){
      if(p.ordem!=null) ordem[p.key]=p.ordem;
      return {chave:p.key, rotulo:rot[p.key]||'', aneis:forma(p).map(function(a){ return a.map(function(v){ return [v[0]*ca-v[1]*sa, v[0]*sa+v[1]*ca]; }); })};
    });
  }
  return {geo:geo, ordem:ordem, rot:rot, ref:ref};
}
/* Cada parada no mesmo quadro do desenho; sem croqui, a partir da primeira. */
function posicionar(vs,gm){
  var ref=gm.ref||(vs.length?{lat:vs[0].loc.lat, lng:vs[0].loc.lng}:null);
  vs.forEach(function(v){ v.pt=ref?R().projetar(v.loc.lat,v.loc.lng,ref):null; v.rotulo=gm.rot[v.chave]||v.rotulo||null; });
  return vs;
}

function css(){
  if(d.getElementById('rcUiCss')) return;
  var s=d.createElement('style'); s.id='rcUiCss';
  s.textContent=
    '.rc-corpo{flex:1;min-height:0;overflow:auto;padding:14px 16px 24px;display:flex;flex-direction:column;gap:12px}'+
    '.rc-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px 14px}'+
    '.rc-form label{display:flex;flex-direction:column;gap:4px;font-size:.86rem;font-weight:600}'+
    '.rc-form select{font:inherit;padding:8px;border-radius:8px;border:1px solid #9fb3a7;background:#fff;color:#15181a}'+
    '.rc-painel{background:#fff;color:#15181a;border-radius:12px;padding:10px;overflow:auto;border:1px solid #d8dad5}'+
    '.rc-painel h3{font-size:.95rem;margin:0 0 6px}'+
    '.rc-meta{font-size:.84rem;color:#4b5352;margin:0 0 6px}'+
    '.rc-ctl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0 4px}'+
    '.rc-ctl button,.rc-acoes button,.rc-atencao button{font:inherit;font-size:.86rem;padding:7px 11px;border-radius:8px;border:1px solid #183f2e;background:#fff;color:#183f2e;font-weight:600;min-height:38px}'+
    '.rc-ctl button.rc-play{background:#183f2e;color:#fff;min-width:96px}'+
    '.rc-ctl button:disabled{opacity:.45}'+
    '.rc-ctl input[type=range]{flex:1;min-width:140px}'+
    '.rc-ctl select{font:inherit;font-size:.86rem;padding:6px;border-radius:8px;border:1px solid #9fb3a7;background:#fff;color:#15181a}'+
    '.rc-passo{font-size:.92rem;line-height:1.45;min-height:3.2em;margin:4px 0 0}'+
    '.rc-passo .rc-sinal{color:#b91c1c;font-weight:600}'+
    '.rc-svg .rc-pt{cursor:pointer}.rc-svg .rc-pt:focus{outline:none}.rc-svg .rc-pt:focus circle{stroke:#e8a400;stroke-width:3}'+
    '.rc-num{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:6px 12px;font-size:.88rem;margin:0}'+
    '.rc-num div{display:flex;flex-direction:column}.rc-num span{color:#4b5352;font-size:.8rem}'+
    '.rc-atencao{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}'+
    '.rc-atencao li{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:.9rem}'+
    '.rc-acoes{display:flex;flex-wrap:wrap;gap:8px}'+
    '.rc-leg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:.8rem;color:#4b5352;margin:4px 0 0}.rc-leg i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px;vertical-align:-1px}'+
    '.rc-vazio{font-size:.95rem;padding:10px 2px}';
  d.head.appendChild(s);
}
function dialogo(id,titulo){
  var old=d.getElementById(id); if(old){ try{ old.close(); }catch(e){} old.remove(); }
  var dlg=d.createElement('dialog'); dlg.id=id; dlg.className='ep-photo-dialog';
  var head=d.createElement('div'); head.className='ep-photo-dialog-head';
  var t=d.createElement('strong'); t.textContent=titulo;
  var x=d.createElement('button'); x.type='button'; x.className='con-btn'; x.textContent='Fechar';
  x.onclick=function(){ dlg.close(); };
  head.append(t,x); dlg.appendChild(head);
  d.body.appendChild(dlg);
  return dlg;
}
function baixar(texto,nome,tipo){
  var blob=new Blob([texto],{type:tipo}), a=d.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=nome;
  d.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },1500);
}
function nomeArq(x){ return String(x||'estudo').replace(/[^\w.-]+/g,'-').replace(/^-+|-+$/g,'')||'estudo'; }
function horaCurta(ts){ var t=new Date(ts); return isFinite(t)?t.toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',second:'2-digit'}):''; }
function quando(ts){ var t=new Date(ts); return isFinite(t)?t.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):''; }

function textoVeredito(v){
  var ve=v.veredito||{};
  if(ve.nivel==='dentro') return 'dentro da parcela, GPS ±'+R().fmtM(v.loc.acc);
  if(ve.nivel==='perto') return ve.dist>0?'perto da parcela ('+R().fmtM(ve.dist)+', dentro da margem do GPS ±'+R().fmtM(v.loc.acc)+')':'compatível com a parcela (GPS ±'+R().fmtM(v.loc.acc)+', largo demais para confirmar)';
  if(ve.nivel==='longe') return 'a '+R().fmtM(ve.dist)+' da parcela avaliada (GPS ±'+R().fmtM(v.loc.acc)+')';
  return 'croqui não posicionado: sem conferência de parcela (GPS ±'+R().fmtM(v.loc.acc)+')';
}

function abrirReproducaoColeta(qid,sid,avId){
  if(!R()){ alert('A reprodução da coleta não carregou. Atualize o app e tente de novo.'); return; }
  if(!qid&&sid) qid=qidDoEstudo(sid);
  var st=estudoDe(qid,sid); if(!st){ toast('Estudo não encontrado.'); return; }
  var rows=linhas(st);
  var todas=avaliacoes(st);
  var avs=todas.filter(function(a){ return notasDaAvaliacao(qid,st,a.id).length; });
  css();
  var dlg=dialogo('rcDialog','Reprodução da coleta · '+(st.codigo||st.nome||st.id));
  var corpo=d.createElement('div'); corpo.className='rc-corpo';
  dlg.appendChild(corpo);
  var timer=null;
  function parar(){ if(timer){ clearInterval(timer); timer=null; } }
  dlg.addEventListener('close',function(){ parar(); setTimeout(function(){ dlg.remove(); },0); },{once:true});
  if(!avs.length){
    var semLoc=todas.reduce(function(s,a){ return s+contarSemLocal(a,null); },0);
    corpo.innerHTML='<p class="rc-vazio">Nenhuma nota deste estudo tem local gravado ainda.</p>'+
      '<p class="rc-meta">O local entra no carimbo de cada nota lançada com o GPS do celular ligado, de hoje em diante. Nota antiga, de laboratório ou lançada no computador fica sem local, e o Agracta não inventa um.'+
      (semLoc?' Este estudo tem '+semLoc+' nota'+(semLoc===1?'':'s')+' sem local.':'')+'</p>';
    dlg.showModal(); return;
  }
  corpo.innerHTML=
    '<div class="rc-form">'+
      '<label>Avaliação<select id="rcAv">'+avs.map(function(a){ return '<option value="'+escH(a.id)+'">'+escH(rotuloAv(a,todas.indexOf(a)))+'</option>'; }).join('')+'</select></label>'+
      '<label>Pessoa<select id="rcQuem"></select></label>'+
    '</div>'+
    '<div class="rc-painel"><h3>No mapa, na ordem</h3><p class="rc-meta" id="rcMeta"></p>'+
      '<div id="rcMapa"></div>'+
      '<div class="rc-leg"><span><i style="background:'+R().CORES.dentro+'"></i>dentro</span><span><i style="background:'+R().CORES.perto+'"></i>perto</span><span><i style="background:'+R().CORES.longe+'"></i>longe</span><span><i style="background:'+R().CORES['sem-croqui']+'"></i>sem croqui</span><span><i style="background:#9cd2ff;border-radius:2px"></i>parcela da vez</span></div>'+
      '<div class="rc-ctl">'+
        '<button type="button" id="rcIni" aria-label="Voltar ao início">Início</button>'+
        '<button type="button" id="rcAnt" aria-label="Parada anterior">Anterior</button>'+
        '<button type="button" id="rcPlay" class="rc-play">Reproduzir</button>'+
        '<button type="button" id="rcProx" aria-label="Próxima parada">Próxima</button>'+
        '<button type="button" id="rcFim" aria-label="Ir para o fim">Fim</button>'+
        '<select id="rcVel" aria-label="Velocidade">'+VELOCIDADES.map(function(v){ return '<option value="'+v.id+'"'+(v.id==='normal'?' selected':'')+'>'+v.txt+'</option>'; }).join('')+'</select>'+
      '</div>'+
      '<div class="rc-ctl"><input type="range" id="rcSlider" min="0" max="1" value="0" step="1" aria-label="Parada"></div>'+
      '<div class="rc-passo" id="rcPasso" role="status" aria-live="polite"></div>'+
    '</div>'+
    '<div class="rc-painel"><h3>Resumo da coleta</h3><div id="rcResumo"></div></div>'+
    '<div class="rc-painel"><h3>Pontos de atenção</h3><div id="rcAtencao"></div></div>'+
    '<div class="rc-acoes"><button type="button" id="rcCsv">Baixar CSV</button><button type="button" id="rcSvg">Baixar desenho (SVG)</button></div>'+
    '<p class="rc-meta">O valor das notas não aparece aqui. Cada parada junta as notas seguidas da mesma pessoa na mesma parcela; o ponto é a leitura do GPS mais precisa entre elas e a cor é a pior delas.</p>';
  var $=function(id){ return corpo.querySelector('#'+id); };
  var est={vs:[], passo:0, geo:null, res:null, av:null, quem:null};

  function av(){ var id=$('rcAv').value; return avs.find(function(a){ return a.id===id; }); }
  function preencherPessoas(){
    var ns=notasDaAvaliacao(qid,st,av().id), quem=[], atual=$('rcQuem').value;
    ns.forEach(function(n){ var q=String(n.quem||''); if(quem.indexOf(q)<0) quem.push(q); });
    quem.sort();
    $('rcQuem').innerHTML='<option value="">'+(quem.length>1?'Todas ('+quem.length+')':'Todas')+'</option>'+quem.map(function(q){ return '<option value="'+escH(q)+'">'+escH(q||'sem nome')+'</option>'; }).join('');
    $('rcQuem').value=(quem.indexOf(atual)>=0)?atual:'';
  }
  function montar(){
    parar();
    var a=av(), q=$('rcQuem').value, temQ=q!=='';
    var ns=notasDaAvaliacao(qid,st,a.id).filter(function(n){ return !temQ||String(n.quem||'')===q; });
    var gm=geometria(st,rows);
    var vs=posicionar(R().visitas(ns,{ordemCampo:gm.ordem}),gm);
    est={vs:vs, passo:vs.length, geo:gm.geo, av:a, quem:temQ?q:null, semLocal:contarSemLocal(a,temQ?q:null)};
    est.res=R().resumo(vs,est.semLocal);
    $('rcSlider').max=String(vs.length);
    $('rcMeta').textContent=(gm.geo.posicionado?'Desenho do croqui no mapa, norte para cima. ':'O croqui deste estudo não está posicionado no mapa: aparecem só os pontos, sem as parcelas. ')+
      vs.length+' parada'+(vs.length===1?'':'s')+' com '+est.res.notas+' nota'+(est.res.notas===1?'':'s')+' com local.';
    resumoHtml(); atencaoHtml();
    irPara(1);
  }
  function irPara(p){
    p=Math.max(0,Math.min(est.vs.length,p|0)); est.passo=p;
    $('rcSlider').value=String(p);
    $('rcMapa').innerHTML=R().svg(est.geo,est.vs,p,{largura:Math.min(640,Math.max(300,(corpo.clientWidth||360)-44))});
    var v=p>0?est.vs[p-1]:null;
    if(!v){ $('rcPasso').textContent='Antes da primeira nota. Toque em Reproduzir ou em Próxima.'; }
    else{
      var partes=['<b>Parada '+v.ordem+' de '+est.vs.length+'</b>'+(est.res.pessoas.length>1?' ('+v.ordemPessoa+'ª de '+escH(v.quem||'sem nome')+')':''),
        '<b>'+escH(v.rotulo||(v.tratId+' R'+v.rep))+'</b> · '+escH(v.tratId)+' · repetição '+escH(v.rep)+' · '+escH(v.variaveis.join(', '))];
      var t=escH(v.quem||'sem nome')+' · '+escH(quando(v.inicio))+(v.fim>v.inicio?' até '+escH(horaCurta(v.fim)):'');
      if(v.dtAnterior!=null) t+=' · '+escH(R().fmtS(v.dtAnterior))+' e '+escH(R().fmtM(v.distAnterior))+' depois da parada anterior';
      partes.push(t);
      partes.push(escH(textoVeredito(v)));
      /* "longe" já está na linha do veredito; aqui só o que ela não diz */
      var outros=v.sinais.filter(function(s){ return s.tipo!=='longe'; });
      if(outros.length) partes.push('<span class="rc-sinal">'+outros.map(function(s){ return escH(s.texto); }).join(' · ')+'</span>');
      $('rcPasso').innerHTML=partes.join('<br>');
    }
    $('rcIni').disabled=$('rcAnt').disabled=(p<=0);
    $('rcProx').disabled=$('rcFim').disabled=(p>=est.vs.length);
    if(p>=est.vs.length&&timer){ parar(); }
    $('rcPlay').textContent=timer?'Pausar':'Reproduzir';
  }
  function velocidade(){ var id=$('rcVel').value; return (VELOCIDADES.find(function(v){ return v.id===id; })||VELOCIDADES[1]).ms; }
  function tocar(){
    if(timer){ parar(); irPara(est.passo); return; }
    if(est.passo>=est.vs.length) est.passo=0;
    timer=setInterval(function(){ if(!dlg.isConnected){ parar(); return; } irPara(est.passo+1); },velocidade());
    irPara(est.passo+1);
  }
  function resumoHtml(){
    var r=est.res, it=function(t,v){ return '<div><span>'+escH(t)+'</span><b>'+escH(v)+'</b></div>'; };
    $('rcResumo').innerHTML='<div class="rc-num">'+
      it('Início',quando(r.inicio))+it('Fim',quando(r.fim))+it('Duração',R().fmtS(r.duracaoS))+
      it('Paradas',r.visitas)+it('Notas com local',r.notas)+it('Notas sem local',r.semLocal)+
      it('Dentro',r.dentro)+it('Perto',r.perto)+it('Longe',r.longe)+(r.semCroqui?it('Sem croqui',r.semCroqui):'')+
      it('Pessoas',r.pessoas.map(function(p){ return p||'sem nome'; }).join(', '))+
    '</div>'+
    (r.comOrdem?'<p class="rc-meta" style="margin-top:8px">'+(r.foraDaOrdem?r.foraDaOrdem+' de '+r.comOrdem+' passagens entre parcelas não seguiram a ordem de caminhada do croqui (vizinha da anterior). Isso pode ser normal, por exemplo ao avaliar uma variável por vez.':'Todas as passagens entre parcelas seguiram a ordem de caminhada do croqui.')+'</p>':'')+
    (r.semLocal?'<p class="rc-meta">As notas sem local ficam fora da reprodução. Elas foram lançadas com o GPS desligado ou sem sinal, ou antes de o Agracta gravar o local.</p>':'');
  }
  function atencaoHtml(){
    var lst=est.res.atencao;
    if(!lst.length){ $('rcAtencao').innerHTML='<p class="rc-meta">Nenhuma parada longe da parcela, nenhum salto e nenhuma volta.</p>'; return; }
    $('rcAtencao').innerHTML='<ul class="rc-atencao">'+lst.map(function(v){
      return '<li><span><b>'+v.ordem+'.</b> '+escH(v.rotulo||(v.tratId+' R'+v.rep))+' · '+escH(horaCurta(v.inicio))+' · '+escH(v.sinais.map(function(s){ return s.texto; }).join(' · '))+'</span>'+
        '<button type="button" data-rc-ir="'+v.ordem+'">Ver</button></li>';
    }).join('')+'</ul><p class="rc-meta">Salto: da parada anterior até esta, descontada a margem do GPS dos dois pontos, a pessoa teria andado mais de '+R().VEL_MAX+' m/s. Volta: a mesma pessoa voltou a uma parcela já visitada. Confira antes de concluir qualquer coisa.</p>';
  }
  function meta(){
    var a=est.av; return {estudo:(st.codigo||st.nome||st.id)+' · '+((typeof quadraNome==='function')?quadraNome(qid):qid),
      avaliacao:rotuloAv(a,todas.indexOf(a))+(est.quem!=null?' · '+est.quem:''), semLocal:est.semLocal, versao:versao(), agora:Date.now()};
  }
  corpo.addEventListener('click',function(ev){
    var b=ev.target.closest&&ev.target.closest('[data-rc-ir]'); if(b){ parar(); irPara(+b.getAttribute('data-rc-ir')); return; }
    var p=ev.target.closest&&ev.target.closest('[data-rc-passo]'); if(p){ parar(); irPara(+p.getAttribute('data-rc-passo')); }
  });
  corpo.addEventListener('keydown',function(ev){
    if(ev.key!=='Enter'&&ev.key!==' ') return;
    var p=ev.target.closest&&ev.target.closest('.rc-pt'); if(p){ ev.preventDefault(); parar(); irPara(+p.getAttribute('data-rc-passo')); }
  });
  $('rcIni').onclick=function(){ parar(); irPara(0); };
  $('rcAnt').onclick=function(){ parar(); irPara(est.passo-1); };
  $('rcProx').onclick=function(){ parar(); irPara(est.passo+1); };
  $('rcFim').onclick=function(){ parar(); irPara(est.vs.length); };
  $('rcPlay').onclick=tocar;
  $('rcVel').onchange=function(){ if(timer){ parar(); tocar(); } };
  $('rcSlider').oninput=function(){ parar(); irPara(+$('rcSlider').value); };
  $('rcAv').onchange=function(){ preencherPessoas(); montar(); };
  $('rcQuem').onchange=montar;
  $('rcCsv').onclick=function(){
    var m=meta();
    baixar(R().csv(est.vs,m),'Agracta-coleta-'+nomeArq(st.codigo||st.nome||st.id)+'-'+nomeArq(est.av.data||est.av.id)+'.csv','text/csv;charset=utf-8');
  };
  $('rcSvg').onclick=function(){
    var m=meta();
    baixar(R().svg(est.geo,est.vs,est.vs.length,{largura:900, titulo:'Coleta · '+m.estudo+' · '+m.avaliacao}),
      'Agracta-coleta-'+nomeArq(st.codigo||st.nome||st.id)+'-'+nomeArq(est.av.data||est.av.id)+'.svg','image/svg+xml');
  };
  if(avId&&avs.some(function(a){ return a.id===avId; })) $('rcAv').value=avId;
  else $('rcAv').value=avs[avs.length-1].id;
  preencherPessoas();
  dlg.showModal();
  montar();
}

w.abrirReproducaoColeta=abrirReproducaoColeta;
w.AgractaReproducao={abrir:abrirReproducaoColeta, contarSemLocal:contarSemLocal, geometria:geometria, posicionar:posicionar};
})(window);
