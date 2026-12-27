/* AGRACTA — AJUDANTES DA TELA DO CADASTRO DO ESTUDO
 *
 * Tirado do app.js na versão 525, sem mudar o corpo de nenhuma função.
 * Aqui moram: as quadras agrupadas por local (o local ativo primeiro), o
 * ensaio em faixas (amarrar cada tratamento a uma quadra, desenhar e ler),
 * as chaves de método por tratamento e de desenho das parcelas, o aviso de
 * feriados e fins de semana nas datas programadas e mostrar ou esconder a
 * unidade quando a dose é em ppm.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só define funções; não lê o
 * aparelho nem a nuvem. O ouvinte de digitação que refaz o aviso de
 * feriados continua no app.js.
 */
/* Quadras agrupadas por local, na ordem em que se procura: o local ativo
   primeiro, o resto em ordem alfabética. Devolve
   [{locId, local, quadras:[{id,nome}]}] — o `local` é o que vai no optgroup. */
function _seQuadrasPorLocal(){
  try{ ensureLocais(); }catch(e){}
  var grupos={};
  Object.keys(data||{}).forEach(function(q){
    if(q==='__config') return;
    if(typeof isQuadraLab==='function' && isQuadraLab(q)) return;
    var loc=(typeof QLOCAL!=='undefined' && QLOCAL && QLOCAL[q]) || localAtivo || '_';
    if(!grupos[loc]) grupos[loc]={ locId:loc,
      local:((typeof LOCAIS!=='undefined' && LOCAIS && LOCAIS[loc] && LOCAIS[loc].nome) || 'Sem local'),
      quadras:[] };
    grupos[loc].quadras.push({id:q, nome:quadraNome(q)});
  });
  var out=Object.keys(grupos).map(function(k){ return grupos[k]; });
  out.forEach(function(g){ g.quadras.sort(function(a,b){ return String(a.nome).localeCompare(String(b.nome)); }); });
  out.sort(function(a,b){
    if(a.locId===localAtivo) return -1;
    if(b.locId===localAtivo) return 1;
    return String(a.local).localeCompare(String(b.local));
  });
  return out;
}

/* ===== ENSAIO EM FAIXAS: amarrar cada tratamento a uma quadra ===============
   Redesenha a lista sempre que o desenho muda ou um tratamento entra/sai, para
   nunca sobrar faixa apontando para tratamento que não existe mais. */
function _seFaixasRender(){
  var wrap=document.getElementById('seFaixasLista'); if(!wrap) return;
  var s=workingStudy||{}; var trats=(s.tratamentos||[]).filter(function(t){ return t&&t.id; });
  if(!trats.length){ wrap.innerHTML='<div style="font-size:12px;color:var(--gp-text-3,#9a8)">Cadastre os tratamentos primeiro — cada um vai receber uma faixa.</div>'; return; }
  var porTrat={}; (s.faixas||[]).forEach(function(f){ if(f&&f.tratId) porTrat[f.tratId]=f; });
  var opts=window._seQuadraOpts||[];
  /* O optgroup resolve a ambiguidade com a lista ABERTA, mas fechado o select
     mostra só o texto da opção — e aí "A1" volta a não dizer de onde é. Por isso
     o nome do local entra no texto SÓ dos nomes que realmente repetem entre
     locais: quem é único continua curto. */
  var _cont={};
  opts.forEach(function(g){ g.quadras.forEach(function(o){ _cont[o.nome]=(_cont[o.nome]||0)+1; }); });
  var _rotulo=function(g,o){ return (_cont[o.nome]>1) ? (o.nome+' · '+g.local) : o.nome; };
  var h='<div style="display:flex;flex-direction:column;gap:6px">';
  trats.forEach(function(t){
    var f=porTrat[t.id]||{};
    h+='<div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap">'+
       '<span style="min-width:34px;font-weight:800;font-size:12px">'+esc(t.id)+'</span>'+
       '<span style="flex:1 1 130px;font-size:11px;color:var(--gp-text-3,#9fb1a5);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(t.produto||'—')+'</span>'+
       '<select data-faixa-q="'+esc(t.id)+'" style="flex:1 1 150px"><option value="">— quadra —</option>'+
         opts.map(function(g){
           if(!g.quadras.length) return '';
           /* optgroup: o navegador desenha o nome do local como cabeçalho não
              selecionável, então "A1" de Iracemápolis e "A1" de Anápolis deixam
              de ser duas linhas iguais. */
           return '<optgroup label="'+esc(g.local)+(g.locId===localAtivo?' (aqui)':'')+'">'+
             g.quadras.map(function(o){
               return '<option value="'+esc(o.id)+'"'+(f.qid===o.id?' selected':'')+'>'+esc(_rotulo(g,o))+'</option>';
             }).join('')+'</optgroup>';
         }).join('')+
       '</select>'+
       '<input type="text" data-faixa-a="'+esc(t.id)+'" inputmode="decimal" placeholder="ha" value="'+esc(f.areaHa!=null?String(f.areaHa):'')+'" style="width:74px">'+
       '</div>';
  });
  h+='</div>';
  wrap.innerHTML=h;
}
function _seFaixasLer(){
  if(!workingStudy) return;
  if(workingStudy.desenho!=='faixas'){ workingStudy.faixas=[]; return; }
  var out=[];
  (workingStudy.tratamentos||[]).forEach(function(t){
    if(!t||!t.id) return;
    var sq=document.querySelector('[data-faixa-q="'+t.id+'"]');
    var sa=document.querySelector('[data-faixa-a="'+t.id+'"]');
    var qid=sq?sq.value:'', a=sa?String(sa.value||'').trim():'';
    if(qid || a) out.push({tratId:t.id, qid:qid, areaHa:(a?_numBR(a,null):null)});
  });
  workingStudy.faixas=out;
}
/* Ligar/desligar a chave muda a ESTRUTURA da lista (aparecem ou somem os selects),
   então redesenha — depois de ler o que já estava digitado, para não perder nada. */
function _seMetodoSync(){
  try{ _seSyncTudo(); }catch(e){}
  var sel=document.getElementById('seMetodo');
  if(sel && workingStudy && APLIC_METODOS[sel.value]) workingStudy.metodoAplicacao=sel.value;
  var ck=document.getElementById('seMetodoPorTrat');
  if(ck && workingStudy) workingStudy.metodoPorTratamento=!!ck.checked;
  renderStudyEditModal();
}
function _seDesenhoSync(){
  var sel=document.getElementById('seDesenho'); if(!sel) return;
  var faixas=(sel.value==='faixas');
  var _antes=workingStudy&&workingStudy.desenho;
  if(workingStudy) workingStudy.desenho=['faixas','dic','dql','subdividida'].indexOf(sel.value)>=0?sel.value:'dbc';
  /* Quadrado latino e subdividida mudam a lista de tratamentos (níveis) e as
     repetições: redesenha o editor inteiro, guardando o que já foi digitado. */
  if(workingStudy && _antes!==workingStudy.desenho && (['dql','subdividida'].indexOf(_antes)>=0 || ['dql','subdividida'].indexOf(workingStudy.desenho)>=0)){
    var _nova=workingStudy.desenho;
    try{ _seSyncTudo(); }catch(e){}
    workingStudy.desenho=_nova;
    if(_nova==='dql'||_nova==='subdividida') workingStudy.randomizado=true;
    try{ renderStudyEditModal(); }catch(e){}
    return;
  }
  var w=document.getElementById('seFaixasWrap'); if(w) w.style.display=faixas?'':'none';
  var l=document.getElementById('seRepsLbl');
  if(l) l.textContent=faixas?'Trechos por faixa (subamostras)':'Repetições por tratamento';
  if(faixas) _seFaixasRender();
}
/* Mostra/esconde a unidade quando o estudo é declarado em ppm. */
/* Uso em campo (12/2026): "de 7 em 7, 6 avaliações" a partir de 27/11 caía
   em 25/12 e 01/01 sem aviso. A série que o app vai gerar é conferida aqui,
   ao digitar: feriado nacional e domingo aparecem com nome, antes de salvar. */
function _seFeriadosTexto(ini,intv,num,tipo){
  var A=window.AgendaCore; if(!A || !A.diaSemExpediente) return '';
  ini=String(ini||''); intv=parseInt(intv,10)||0; num=parseInt(num,10)||0;
  if(!A.valida(ini) || num<1) return '';
  var out=[];
  for(var i=0;i<Math.min(num,60);i++){
    var d=(i===0)?ini:(intv>0?A.somaDias(ini,intv*i):null); if(!d) break;
    var m=A.diaSemExpediente(d); if(m) out.push(tipo+' '+(i+1)+' em '+isoToBR(d)+' ('+m+')');
  }
  return out.length?('&#9888; '+esc(out.join(' · '))+'. Ajuste a data ou o intervalo, ou confirme que haverá equipe.'):'';
}
function _seFeriadosAtualizar(){
  ['seAplFeriados','seAvalFeriados'].forEach(function(id){
    var el=document.getElementById(id); if(!el) return;
    var v=function(k){ var x=document.getElementById(el.getAttribute(k)); return x?x.value:''; };
    el.innerHTML=_seFeriadosTexto(v('data-ini'),v('data-int'),v('data-num'),el.getAttribute('data-tipo'));
  });
}

function _seDoseModoSync(){
  var m=document.getElementById('seDoseModo'), w=document.getElementById('seDoseUnidWrap');
  if(w) w.style.display=(m && m.value==='ppm')?'none':'';
  var dk=document.getElementById('seDoseUnidDica'); if(dk) dk.style.display=(m && m.value==='ppm')?'none':'';
  var dp=document.getElementById('seDosePpmDica'); if(dp) dp.style.display=(m && m.value==='ppm')?'':'none';
  /* Em concentração (ppm) não há calda por hectare: "V. Calda" e "Veículo"
     somem dos tratamentos (o que já estava digitado continua gravado). */
  var o=document.getElementById('seOvl'); if(o&&o.classList) o.classList.toggle('se-ppm', !!(m && m.value==='ppm'));
}
