/* AGRACTA — CALCULADORA DE APLICAÇÃO
 *
 * Tirado do app.js na versão 486, sem mudar o corpo de nenhuma função.
 * Aqui mora a calculadora de calda que o app mostra: a de campo (motor
 * BioCalculo campo, vendor/biocalc-campo-core.js) e a de laboratório, com
 * abas, receita, volume de calda por estudo e por tratamento, as unidades de
 * dose (declarada, pendente, a que o motor entende) e o catálogo de métodos de
 * aplicação, do estudo e de cada tratamento.
 * As contas em si continuam nos núcleos de vendor/; aqui é a tela e a ligação
 * com o estudo. Equipamento, barra, memória de cálculo e o registro da
 * aplicação continuam no app.js por enquanto.
 *
 * Script clássico, carregado antes do app.js: tudo continua global, com o
 * mesmo nome. Ao carregar, este arquivo só lê o localStorage (detalhe aberto e
 * configuração aberta da calculadora); o resto do app.js é usado quando as
 * funções são chamadas.
 */

/* ===================== CALCULADORA DE APLICAÇÃO (motor BioCalculo campo, embutida) =====================
   Reusa vendor/biocalc-campo-core.js (window.BioCalculoCampo). Pré-preenche dose/volume dos tratamentos
   do estudo; o usuário ajusta tamanho da parcela / frascos. Sem identidade externa — tela nativa do Agracta. */
var _calcSel=null; /* {qid,sid} estudo selecionado na calculadora */
var _calcVolAmbiguo=null; /* volume de calda que o texto não resolve — a tela pergunta */
function _calcNum(v){
  if(typeof v==='number') return isFinite(v)?v:0;
  /* normaliza separador de milhar PT-BR (ponto antes de 3 dígitos seguido de não-dígito/fim) ANTES
     de parsear — senão "1.500 g/ha" virava 1,5 (dose 1000× menor). Mesma regra do import (_protoNum). */
  var s=String(v==null?'':v).replace(/\s/g,'').replace(/^([+-]?[1-9]\d{0,2}(?:\.\d{3})+)(?=,|[^\d.]|$)/,function(n){return n.replace(/\./g,'');});
  var BC=window.BioCalculoCampo;
  return BC?BC.parseNum(s):(parseFloat(s.replace(',','.'))||0);
}
function _calcVal(id){ var el=document.getElementById(id); return el?el.value:''; }
function _calcDoseUnit(raw){
  /* Não confundir densidade de semeadura ou concentração com volume por área. */
  /* Em uma mistura, o primeiro componente dá a unidade do produto.
     A concentração do adjuvante é interpretada separadamente. */
  var principal=String(raw||'').split('+')[0].trim().toLowerCase();
  var m=principal.match(/^(?:[\d.,]+\s*)?(m\s*l|k\s*g|m\s*g|g|gramas?|l|litros?)(?:\s*\/\s*ha)?$/);
  if(!m) return '';
  var u=m[1].replace(/\s/g,'');
  if(u==='ml') return 'mL/ha';
  if(u==='kg'||u==='mg') return u+'/ha';
  return u.charAt(0)==='g'?'g/ha':'L/ha';
}
/* A unidade que o ESTUDO declarou, ou '' se não declarou. Uma função só para
   que "não declarada" tenha um nome, em vez de ser o `else` de um if. */
/* Função e não constante: os testes recortam funções nomeadas do app.js para
   rodar sem navegador, e uma `var` no topo do arquivo não vai junto no recorte. */
function doseUnidades(){ return ['L/ha','mL/ha','g/ha','kg/ha','mg/ha']; }
function doseUnidadeDeclarada(study){
  var d=study&&study.doseUnidade;
  return (doseUnidades().indexOf(d)>=0)?d:'';
}
/* Dose escrita só com número: "10". Quem escreveu "10 g/ha" ou "0,2%" já disse
   a unidade e não depende do estudo. Mistura conta componente a componente:
   em "1,5 + 0,2%" o adjuvante se resolve sozinho e o produto NÃO — e é o
   produto que vai para a balança. */
function doseSemUnidade(raw){
  var s=String(raw==null?'':raw).trim();
  if(!s) return false;
  return s.split(/\s\+\s/).some(function(p){
    p=p.trim();
    return !!p && !/[a-zA-Z%]/.test(p);
  });
}
/* O estudo tem dose que só o número diz, e nenhuma unidade declarada para
   completá-la. Este é o estado em que o app ANTES chutava L/ha; agora é o
   estado em que ele pergunta. Testemunha sem dose não conta — não há o que
   calcular nela. */
/* Unidade da dose que o MOTOR imprime ao lado da CL50 e das doses letais. Antes
   pegava a 1ª dose não vazia — a testemunha "0" que a escada cria — e passava
   pelo leitor de texto, que devolve L/ha para número puro: bioensaio em ppm
   saía "CL50 9,891 L/ha". Agora: estudo em ppm é ppm; senão, a unidade escrita
   na dose de um tratamento (não testemunha) ou a declarada no estudo. */
function _doseUnidadeMotor(st){
  if(!st) return '';
  if(st.doseModo==='ppm') return 'ppm';
  var ts=(st.tratamentos||[]).filter(function(t){ return t && !t.testemunha && String(t.dose||'').trim() && !/^0+([.,]0+)?$/.test(String(t.dose).trim()); });
  for(var i=0;i<ts.length;i++){ if(/[a-zA-Zµ%]/.test(String(ts[i].dose))){ try{ var u=doseUnidadeDe(st, ts[i].dose); if(u) return u; }catch(e){} } }
  try{ return doseUnidadeDeclarada(st)||''; }catch(e){ return ''; }
}
function doseUnidadePendente(study){
  if(!study) return false;
  if(study.doseModo==='ppm') return false;      /* ppm é concentração, não dose por área */
  if(doseUnidadeDeclarada(study)) return false;
  return (study.tratamentos||[]).some(function(t){
    return t && !t.testemunha && doseSemUnidade(t.dose);
  });
}
/* Unidade que o RÓTULO deve mostrar para esta dose, neste estudo.
   Ordem: o que o usuário escreveu na dose > o que o estudo declarou > NADA.
   Estudo em ppm não tem unidade por área — a dose É a concentração.
   Devolver '' é resposta legítima e significa "não sei" — quem chama trata,
   ninguém inventa. */
function doseUnidadeDe(study, raw){
  if(study && study.doseModo==='ppm') return 'ppm';
  if(/[a-zA-Z]/.test(String(raw||''))) return _calcDoseUnit(raw);   /* usuário escreveu a unidade */
  return doseUnidadeDeclarada(study);
}
/* Dose pronta para impressão: "500 mL/ha". Dose que já vem com unidade sai como
   está. Mistura ("500 + 300") recebe a unidade em CADA componente — rotuloTratamento
   quebra o texto por " + " para casar com cada produto, e uma unidade solta no fim
   ficaria pendurada só no último. */
/* ACABAMENTO (achados de uso, 09/12/2026): o que a tela mostrava cru. */
/* "dbc" é chave interna; a ficha mostra o nome do delineamento. */
function rotuloDelineamento(v){
  var k=String(v==null?'':v).trim(), m={dbc:'Blocos ao acaso (DBC)', faixas:'Faixas', dic:'Inteiramente casualizado (DIC)', dql:'Quadrado latino (DQL)', subdividida:'Parcelas subdivididas (DBC)'};
  return m[k.toLowerCase()]||k||'Blocos ao acaso (DBC)';
}
/* Volume de calda: "150" é L/ha (é o que o protocolo pede); com unidade escrita, fica como está. */
function _volumeCaldaTexto(v){
  var x=String(v==null?'':v).trim();
  if(!x) return '';
  return /^\d+([.,]\d+)?$/.test(x)?(x.replace('.',',')+' L/ha'):x;
}
/* O volume do ESTUDO, a partir dos tratamentos: um valor só quando todos usam
   o mesmo; senão, a faixa. Testemunha sem aplicação não conta. */
function volumeCaldaDoEstudo(study){
  var vs=[];
  ((study&&study.tratamentos)||[]).forEach(function(t){ var v=String((t&&t.volume)||'').trim(); if(v && vs.indexOf(v)<0) vs.push(v); });
  if(!vs.length) return '';
  if(vs.length===1) return _volumeCaldaTexto(vs[0]);
  var ns=vs.map(function(v){ return parseFloat(v.replace(',','.')); });
  if(ns.every(function(n,i){ return isFinite(n) && /^\d+([.,]\d+)?$/.test(vs[i]); })){
    var mn=Math.min.apply(null,ns), mx=Math.max.apply(null,ns);
    return 'varia por tratamento ('+String(mn).replace('.',',')+' a '+String(mx).replace('.',',')+' L/ha)';
  }
  return 'varia por tratamento ('+vs.map(_volumeCaldaTexto).join('; ')+')';
}
function doseTextoDe(study, raw){
  var s=String(raw==null?'':raw).trim();
  if(!s) return '';
  var u=doseUnidadeDe(study, s);
  /* Sem unidade declarada, o rótulo sai com o NÚMERO CRU. Era aqui que "10"
     virava "10 L/ha" no eixo do gráfico e na tabela — uma unidade que ninguém
     escreveu, impressa com a mesma autoridade das que foram escolhidas. Número
     sem unidade é incômodo e é para ser: mostra que falta declarar. */
  /* O número sai como se lê no Brasil: "0.1" digitado ou importado vira
     "0,1" (o app já lê o ponto como decimal). */
  /* "1.000 mL/ha" é mil, como a calda lê (_calcNum): saía "1,000", que se lê 1.
     Em porcentagem o ponto é sempre decimal. */
  s=s.replace(/\d+(?:[.,]\d+)*(\s*%)?/g,function(n,pct){
    return (!pct && /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(n))?n:n.replace(/(\d)\.(\d)/g,'$1,$2');
  });
  if(!u) return s;
  return s.split(/\s\+\s/).map(function(p){
    p=p.trim();
    if(!p || /[a-zA-Z%]/.test(p)) return p; /* "0,2%" já tem unidade */
    return p+' '+u;
  }).join(' + ');
}
function _doseVirgula(s){ return doseTextoDe(null,s); }

function _calcAllStudies(){
  var out=[]; try{ ensureLocais(); }catch(e){}
  Object.keys(data||{}).forEach(function(qid){
    if(qid==='__config') return;
    ((data[qid]&&data[qid].estudos)||[]).forEach(function(s){
      out.push({qid:qid, sid:s.id, label:quadraNome(qid)+' · '+(s.codigo||s.nome||s.id)+' ('+(((s.tratamentos)||[]).length)+'t)'});
    });
  });
  return out;
}
function _calcCss(){
  if(document.getElementById('calcCss')) return;
  var s=document.createElement('style'); s.id='calcCss';
  s.textContent='.calc-ovl{position:fixed;inset:0;z-index:3500;background:rgba(0,0,0,.6);display:none;align-items:flex-start;justify-content:center;padding:20px 12px;overflow:auto;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}'+
  '.calc-box{width:100%;max-width:560px;background:var(--surface,#101613);border:1px solid var(--border,#26322b);border-radius:16px;box-shadow:0 24px 70px rgba(0,0,0,.55);padding:16px;color:var(--text,#e8efe9);font-family:var(--font,system-ui)}'+
  '.calc-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}.calc-title{font-size:16px;font-weight:900}.calc-x{background:none;border:none;color:var(--text-2,#9fb1a5);font-size:24px;cursor:pointer;line-height:1}'+
  '.calc-sub{font-size:11px;color:var(--text-2,#9fb1a5);margin:-4px 0 10px}'+
  '.calc-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}.calc-f{display:flex;flex-direction:column;gap:3px}.calc-f.full{grid-column:1 / -1}'+
  '.calc-lab{font-size:10px;letter-spacing:.5px;text-transform:uppercase;color:var(--text-3,#7c8a80);font-weight:800}'+
  '.calc-inp,.calc-sel{background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:9px;color:var(--text,#e8efe9);padding:9px;font-size:14px;outline:none;width:100%;box-sizing:border-box}'+
  '.calc-inp:focus{border-color:var(--skin-selection)}'+
  '.calc-t{font-size:11px;border-collapse:collapse;width:100%;margin-top:4px}.calc-t th,.calc-t td{padding:6px 5px;border-bottom:1px solid var(--border,#26322b);text-align:right}.calc-t th:first-child,.calc-t td:first-child{text-align:left}.calc-t th{color:var(--text-3,#7c8a80);font-size:10px;text-transform:uppercase;letter-spacing:.4px}'+
  '.calc-tname{color:var(--campo-icone);font-weight:700}.calc-terr{color:var(--ag-err);font-size:10px}.calc-empty{color:var(--text-3);font-size:12px;padding:10px 0;text-align:center}'+
  '.calc-card{background:var(--surface-2,#0c1210);border:1px solid var(--border,#26322b);border-radius:11px;padding:9px 11px;margin-bottom:8px}.calc-cardh{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px}.calc-kv{display:grid;grid-template-columns:1fr 1fr;gap:2px 12px;font-size:11px}.calc-kv span{color:var(--text-2,#9fb1a5)}.calc-kv b{color:var(--text,#e8efe9);font-weight:700}'+
  /* receita de preparo: uma linha por componente, veículo fechando o volume */
  '.calc-mix{margin:2px 0 7px;border:1px solid var(--border,#26322b);border-radius:9px;overflow:hidden}'+
  '.calc-mixh,.calc-mixr{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1fr);gap:6px;padding:5px 8px;font-size:11px;align-items:baseline}'+
  '.calc-mixh{background:var(--surface-3,#111a16);color:var(--text-2,#9fb1a5);font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:.04em}'+
  '.calc-mixr{border-top:1px solid var(--border,#26322b)}'+
  '.calc-mixr span{color:var(--text-2,#9fb1a5);overflow:hidden;text-overflow:ellipsis}'+
  '.calc-mixr b{color:var(--text,#e8efe9);font-weight:700;text-align:right}'+
  '.calc-mixr.carrier{background:rgba(120,200,150,.06)}.calc-mixr.carrier span:first-child{color:var(--text,#e8efe9);font-weight:600}'+
  /* Produto declarado sem dose: nome inteiro à vista, e no lugar da quantidade a
     palavra que impede de confundir a linha com uma medida. */
  '.calc-mixr.falta{background:rgba(251,191,36,.10)}.calc-mixr.falta span:first-child{color:var(--text,#e8efe9);font-weight:600}'+
  '.calc-mixr.falta b,.calc-mixr.falta span:not(:first-child){color:var(--ag-warn);font-weight:700}'+
  '.calc-prep{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap;margin:2px 0 7px;padding:7px 9px;border-radius:8px;background:rgba(74,170,105,.10);border:1px solid rgba(95,190,125,.24)}'+
  '.calc-prep span{font-size:9px;letter-spacing:.7px;font-weight:900;color:var(--text-2)}.calc-prep b{font-size:15px;color:var(--text,#e8efe9)}.calc-prep small{font-size:10px;color:var(--text-2,#9fb1a5)}'+
  '.calc-prep.bad{background:rgba(210,75,65,.10);border-color:rgba(230,100,85,.32)}.calc-prep.bad span{color:var(--ag-err)}'+
  '.calc-eq{display:block;font-style:normal;font-size:10px;color:var(--text-3,#7f9085);margin-top:1px}'+
  '.calc-warn{color:var(--ag-warn);font-size:13px;line-height:1.45;margin-top:4px}'+
  /* MODO PREPARO: configuração em uma linha, abas por tratamento, dose editável
     na própria receita, navegação entre tratamentos. */
  '.calc-cfg{border:1px solid var(--border,#26322b);border-radius:10px;margin:6px 0 8px;overflow:hidden}'+
  '.calc-cfgh{display:flex;align-items:center;gap:8px;padding:8px 10px;cursor:pointer;background:var(--surface-3,#111a16)}'+
  '.calc-cfgr{flex:1;min-width:0;font-size:11.5px;font-weight:700;color:var(--text,#e8efe9);overflow-wrap:anywhere;line-height:1.35}'+
  '.calc-cfgb{flex:0 0 auto;font-size:10.5px;font-weight:800;color:var(--text-2)}'+
  '.calc-cfg .calc-grid{padding:8px 10px}'+
  '.calc-abas{display:flex;gap:5px;overflow-x:auto;padding:1px 0 7px;-webkit-overflow-scrolling:touch}'+
  '.calc-aba{flex:0 0 auto;border:1px solid var(--border,#26322b);background:var(--surface-2,#0c1210);color:var(--text-2,#9fb1a5);border-radius:999px;padding:6px 13px;font:800 12px inherit;cursor:pointer}'+
  '.calc-aba i{font-style:normal;font-weight:600;opacity:.75;font-size:10px}'+
  '.calc-aba.on{background:rgba(74,170,105,.18);border-color:rgba(95,190,125,.5);color:var(--campo-icone)}'+
  '.calc-aba.todos{opacity:.85}'+
  '.calc-nav{display:flex;gap:8px;margin:2px 0 4px}'+
  '.calc-navb{flex:1;border:1px solid var(--border,#26322b);background:var(--surface-2,#0c1210);color:var(--text-2,#9fb1a5);border-radius:9px;padding:8px;font:800 12px inherit;cursor:pointer}'+
  '.calc-navb[disabled]{opacity:.35;cursor:default}'+
  '.calc-edit{display:flex;align-items:center;gap:4px;flex-wrap:wrap}'+
  '.calc-inpi{width:60px;flex:0 0 60px;background:var(--surface-3,#111a16);border:1px solid var(--border,#26322b);color:var(--text,#e8efe9);border-radius:6px;padding:3px 5px;font:700 11px inherit}'+
  '.calc-seli{flex:1;min-width:60px;max-width:118px;background:var(--surface-3,#111a16);border:1px solid var(--border,#26322b);color:var(--text,#e8efe9);border-radius:6px;padding:3px 4px;font:600 10.5px inherit}'+
  '.calc-mixr.ed{align-items:center}'+
  '.calc-actions{display:flex;gap:8px;margin-top:10px}.calc-actions button{flex:1;border:none;border-radius:10px;padding:10px;font-weight:800;cursor:pointer}.calc-copy{background:var(--acao-bg);color:var(--acao-ink)}.calc-close{background:var(--surface-3);color:var(--text-2)}';
    s.textContent+='.calc-mem{margin-top:12px;border-top:1px solid var(--border);padding-top:10px}'+
   '.calc-memh{font-size:10px;letter-spacing:.8px;color:var(--text-2,#9fb1a5);font-weight:700;margin-bottom:6px}'+
   '.calc-memrow{display:flex;gap:6px;flex-wrap:wrap;align-items:center}'+
   '.calc-memrow select{flex:1 1 160px;min-width:0;background:var(--surface);border:1px solid var(--linha-campo);color:var(--text);border-radius:7px;padding:7px 8px;font-size:12.5px;font-family:inherit}'+
   '.calc-memrow button{flex:none;background:var(--acao-bg);color:var(--acao-ink);border:none;border-radius:7px;padding:8px 13px;font-size:11.5px;font-weight:700;cursor:pointer}'+
   '.calc-memrow button:hover{background:#246a31}'+
   '.calc-memmsg{margin-top:6px;font-size:10.5px;color:var(--text-3,#7f8e84);line-height:1.5}';
  /* barra e calibracao */
  s.textContent+='.calc-barra{margin-top:12px;border-top:1px solid var(--border);padding-top:10px}'+
   '.calc-barrah{display:flex;justify-content:space-between;align-items:baseline;gap:8px;cursor:pointer;font-size:10px;letter-spacing:.8px;color:var(--text-2,#9fb1a5);font-weight:700}'+
   '.calc-barrares{font-size:10px;letter-spacing:0;color:var(--text-3,#7f8e84);font-weight:600;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
   '.calc-barrahint{font-size:10.5px;color:var(--text-3,#7f8e84);line-height:1.5;margin:6px 0}'+
   '.calc-barrainp{padding:5px 6px;font-size:12px;text-align:right}'+
   '.calc-ok{color:var(--campo-icone);font-size:13px;line-height:1.45;margin-top:4px}'+
   '.calc-perfil{min-height:40px;padding:6px 12px;border:1px solid var(--linha-campo);border-radius:10px;background:var(--surface);color:var(--ag-info);font:600 14px/1.2 inherit;cursor:pointer}'+
   '.calc-met{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:var(--ag-info);background:rgba(120,170,215,.13);border:1px solid rgba(120,170,215,.3);border-radius:5px;padding:1px 5px;margin-left:4px}';
  document.head.appendChild(s);
}
function openCalcAplicacao(qid,sid){
  if(!window.BioCalculoCampo){ alert('O motor de cálculo (BioCalculo) não carregou. Recarregue o app.'); return; }
  if(typeof closeMainMenu==='function') closeMainMenu();
  if(qid&&sid) _calcSel={qid:qid,sid:sid};
  else if(typeof curV!=='undefined'&&curV&&typeof curSid!=='undefined'&&curSid) _calcSel={qid:curV,sid:curSid};
  else { var all=_calcAllStudies(); _calcSel=all.length?{qid:all[0].qid,sid:all[0].sid}:null; }
  _calcCss();
  var ov=document.getElementById('calcOvl');
  if(!ov){ ov=document.createElement('div'); ov.id='calcOvl'; ov.className='calc-ovl'; ov.onclick=function(e){ if(e.target===ov) closeCalc(); }; document.body.appendChild(ov); }
  ov.style.display='flex';
  if(typeof _calcBarraReset==='function') _calcBarraReset();
  _calcRenderShell();
}
function closeCalc(){ var ov=document.getElementById('calcOvl'); if(ov) ov.style.display='none'; }

/* ===================== CALCULADORA DE LABORATÓRIO (motor BioCalculo lab) =====================
   Abre no lugar da calculadora de aplicação quando a quadra é do tipo 'lab'.
   Reusa vendor/biocalc-lab-core.js e o CSS .calc-* / .calclab-* — tela nativa
   do Agracta, sem identidade externa. As quatro abas do BioCalculo Laboratório:
     • Do campo  — a dose de campo do tratamento vira a receita do pote (o caminho normal daqui)
     • PPM       — concentração alvo direta, quando o ensaio é definido em ppm
     • Ajuste    — diluir um formulado concentrado (C1V1 = C2V2)
     • Série     — curva de doses, uma linha por concentração
   Os padrões vêm do cadastro do estudo (Preparo no laboratório) e continuam
   editáveis aqui, sem gravar de volta — igual à calculadora de campo. */
var _labSel=null, _labTab='campo';
function _labVal(id){ var el=document.getElementById(id); return el?el.value:''; }
function _labStudy(){
  var sel=_labSel; if(!sel) return null;
  var q=data[sel.qid]||{}; var s=(q.estudos||[]).find(function(x){return x.id===sel.sid;});
  return s?normalizeStudy(s):null;
}
function _labStudies(){
  var out=[]; try{ ensureLocais(); }catch(e){}
  Object.keys(data||{}).forEach(function(qid){
    if(qid==='__config'||!isQuadraLab(qid)) return;
    ((data[qid]&&data[qid].estudos)||[]).forEach(function(s){
      out.push({qid:qid, sid:s.id, label:quadraNome(qid)+' · '+(s.codigo||s.nome||s.id)+' ('+(((s.tratamentos)||[]).length)+'t)'});
    });
  });
  return out;
}
function openCalcLab(qid,sid){
  if(!window.BioCalculoLab){ alert('O motor de cálculo do laboratório não carregou. Recarregue o app.'); return; }
  if(typeof closeMainMenu==='function') closeMainMenu();
  if(qid&&sid) _labSel={qid:qid,sid:sid};
  else if(typeof curV!=='undefined'&&curV&&typeof curSid!=='undefined'&&curSid) _labSel={qid:curV,sid:curSid};
  else { var all=_labStudies(); _labSel=all.length?{qid:all[0].qid,sid:all[0].sid}:null; }
  _calcCss();
  var ov=document.getElementById('calcLabOvl');
  if(!ov){
    ov=document.createElement('div'); ov.id='calcLabOvl'; ov.className='calc-ovl';
    ov.onclick=function(e){ if(e.target===ov) closeCalcLab(); };
    document.body.appendChild(ov);
  }
  ov.style.display='flex';
  _labRenderShell();
}
function closeCalcLab(){ var ov=document.getElementById('calcLabOvl'); if(ov) ov.style.display='none'; }
function _labEscolherEstudo(v){ var p=String(v||'').split('|'); if(p.length===2){ _labSel={qid:p[0],sid:p[1]}; _labRenderShell(); } }
function _labSetTab(t){ _labTab=t; _labRenderShell(); }

/* Padrões do cadastro do estudo (seção "Preparo no laboratório") */
function _labDefs(){
  var s=_labStudy();
  return {
    vol:   s?(_numBR(s.labVolumeMl,50)||50):50,
    fonte: s?(s.labFonteTipo||'gL'):'gL',
    valor: s?(s.labFonteValor||''):'',
    pureza:s?(s.labPureza||''):'',
    dens:  s?(s.labDensidade||''):''
  };
}
function _labFonteSel(id,sel){
  var F=window.BioCalculoLab.FONTES;
  return '<select id="'+id+'" class="calc-sel" onchange="_labCompute()">'+
    ['gL','gkg','mae','puro'].map(function(k){
      return '<option value="'+k+'"'+(k===sel?' selected':'')+'>'+esc(F[k].rotulo)+'</option>';
    }).join('')+'</select>';
}
function _labRenderShell(){
  var ov=document.getElementById('calcLabOvl'); if(!ov) return;
  ov._labDrafts=ov._labDrafts||{};
  if(ov._labRenderKey) ov._labDrafts[ov._labRenderKey]=_calcRascunhoLer(ov.querySelectorAll('input,select'));
  var all=_labStudies(), d=_labDefs(), s=_labStudy();
  var selHtml='';
  if(all.length>1){
    selHtml='<div class="calc-f full"><span class="calc-lab">Estudo</span><select id="labStudy" class="calc-sel" onchange="_labEscolherEstudo(this.value)">'+
      all.map(function(o){ return '<option value="'+esc(o.qid+'|'+o.sid)+'"'+((_labSel&&_labSel.qid===o.qid&&_labSel.sid===o.sid)?' selected':'')+'>'+esc(o.label)+'</option>'; }).join('')+'</select></div>';
  }
  /* A receita do ensaio é UMA, e quem decide qual é o cadastro do estudo (dose de
     campo ou ppm) — não um menu que precisa ser acertado toda vez. "Série" saiu:
     os tratamentos do estudo já SÃO a curva de doses, e a aba fazia o usuário
     redigitar à mão o que já estava cadastrado. Sobra o ajuste de i.a., que é
     outra coisa: preparo de tanque, não tem a ver com os tratamentos deste estudo. */
  var _modo=(s&&s.doseModo==='ppm')?'ppm':'campo';
  if(_labTab!=='ia') _labTab=_modo;
  /* placa: o produto vai no meio de cultura, não num pote */
  var _labVolRot=(s&&s.tipoEstudo==='Fungo in vitro')?'Volume de meio (mL)':'Volume do pote (mL)';
  var renderKey=(_labSel?_labSel.qid+'|'+_labSel.sid:'avulso')+'|'+_labTab;
  var T=[[_modo, _modo==='ppm'?'Receita do ensaio (ppm)':'Receita do ensaio (dose de campo)'],
         ['ia','Ajuste de i.a.']];
  var tabs='<div class="calclab-tabs">'+T.map(function(t){
    return '<button class="calclab-tab'+(_labTab===t[0]?' on':'')+'" onclick="_labSetTab(\''+t[0]+'\')">'+t[1]+'</button>';
  }).join('')+'</div>';

  var campos='';
  if(_labTab==='campo'){
    campos='<div class="calclab-src">A dose e a vazão vêm do cadastro do estudo.</div>'+
      '<div class="calc-grid">'+
      '<div class="calc-f"><span class="calc-lab">'+_labVolRot+'</span><input id="labVol" class="calc-inp" inputmode="decimal" value="'+esc(String(d.vol))+'" oninput="_labCompute()"></div>'+
      '<div class="calc-f"><span class="calc-lab">Vazão padrão (L/ha)</span><input id="labVazao" class="calc-inp" inputmode="decimal" value="'+esc(String(_labVazaoDefault()))+'" oninput="_labCompute()"></div>'+
      '<div class="calc-f"><span class="calc-lab">Densidade (g/mL)</span><input id="labDens" class="calc-inp" inputmode="decimal" placeholder="1,00" value="'+esc(d.dens)+'" oninput="_labCompute()"></div>'+
      '</div>';
  } else if(_labTab==='ppm'){
    campos='<div class="calclab-src">A dose de cada tratamento é a concentração alvo, em mg/L (ppm) de ingrediente ativo.</div>'+
      '<div class="calc-grid">'+
      '<div class="calc-f"><span class="calc-lab">'+_labVolRot+'</span><input id="labPpmVol" class="calc-inp" inputmode="decimal" value="'+esc(String(d.vol))+'" oninput="_labCompute()"></div>'+
      '<div class="calc-f full"><span class="calc-lab">Fonte do produto</span>'+_labFonteSel('labPpmFonte',d.fonte)+'</div>'+
      '<div class="calc-f"><span class="calc-lab">Valor da fonte</span><input id="labPpmValor" class="calc-inp" inputmode="decimal" placeholder="340" value="'+esc(d.valor)+'" oninput="_labCompute()"></div>'+
      '<div class="calc-f"><span class="calc-lab">Pureza do reagente puro (%)</span><input id="labPpmPureza" class="calc-inp" inputmode="decimal" placeholder="100" value="'+esc(d.pureza)+'" oninput="_labCompute()"></div>'+
      '</div>';
  } else if(_labTab==='ia'){
    campos='<div class="calclab-src">Diluir um formulado concentrado até uma concentração menor (C1·V1 = C2·V2).</div>'+
      '<div class="calc-grid">'+
      '<div class="calc-f"><span class="calc-lab">Conc. atual</span><input id="labIaOrig" class="calc-inp" inputmode="decimal" value="650" oninput="_labCompute()"></div>'+
      '<div class="calc-f"><span class="calc-lab">Unidade</span>'+_labUnidSel('labIaOrigU','g/L')+'</div>'+
      '<div class="calc-f"><span class="calc-lab">Conc. desejada</span><input id="labIaAlvo" class="calc-inp" inputmode="decimal" value="400" oninput="_labCompute()"></div>'+
      '<div class="calc-f"><span class="calc-lab">Unidade</span>'+_labUnidSel('labIaAlvoU','g/L')+'</div>'+
      '<div class="calc-f"><span class="calc-lab">Volume final</span><input id="labIaVol" class="calc-inp" inputmode="decimal" value="'+esc(String(d.vol))+'" oninput="_labCompute()"></div>'+
      '<div class="calc-f"><span class="calc-lab">Unidade</span><select id="labIaVolU" class="calc-sel" onchange="_labCompute()"><option>mL</option><option>L</option></select></div>'+
      '<div class="calc-f full"><span class="calc-lab">Densidade do produto líquido (g/mL) — origem em g/kg</span><input id="labIaDens" class="calc-inp" inputmode="decimal" placeholder="1,00" value="'+esc(d.dens)+'" oninput="_labCompute()"></div>'+
      '<div class="calc-f full"><span class="calc-lab">Densidade da solução final (g/mL) — alvo em g/kg</span><input id="labIaDensAlvo" class="calc-inp" inputmode="decimal" placeholder="Informe se o alvo for em g/kg" oninput="_labCompute()"></div>'+
      '</div>';
  }

  ov.innerHTML='<div class="calc-box">'+
    '<div class="calc-top"><div class="calc-title">Calculadora de laboratório</div><button class="calc-x" onclick="closeCalcLab()" aria-label="Fechar">×</button></div>'+
    '<div class="calc-sub">'+esc(s?((s.codigo||s.nome||s.id)+(s.tipoEstudo?' · '+s.tipoEstudo:'')):'Nenhum estudo de laboratório cadastrado')+'</div>'+
    (selHtml?'<div class="calc-grid">'+selHtml+'</div>':'')+
    tabs+campos+
    '<div id="labOut" class="calclab-out">—</div>'+
    '<div class="calc-actions"><button class="calc-copy" onclick="_labCopiar()">Copiar</button><button class="calc-close" onclick="closeCalcLab()">Fechar</button></div>'+
    '</div>';
  _calcRascunhoRepor(ov.querySelectorAll('input,select'),ov._labDrafts[renderKey]);
  ov._labRenderKey=renderKey;
  _labCompute();
}
function _labUnidSel(id,sel){
  return '<select id="'+id+'" class="calc-sel" onchange="_labCompute()">'+
    ['g/L','mg/mL','g/kg','% m/v','mg/L','ppm'].map(function(u){ return '<option'+(u===sel?' selected':'')+'>'+u+'</option>'; }).join('')+'</select>';
}
/* Vazão padrão: a do protocolo; senão a do 1º tratamento que tenha uma. */
function _labVazaoDefault(){
  var s=_labStudy(),LB=window.BioCalculoLab;if(!s)return '';
  var raw=(s.protocolo||{}).volumeCalda;
  if(raw!=null&&String(raw).trim()!=='')return raw;
  var taxas=(s.tratamentos||[]).map(function(t){return LB.parseTaxa(t.volume);}).filter(function(v){return v>0;});
  return taxas.length&&taxas.every(function(v){return v===taxas[0];})?taxas[0]:'';
}
/* Texto do último cálculo, para o botão Copiar */
var _labTexto='';
function _labCopiar(){
  if(!_labTexto) return;
  try{ navigator.clipboard.writeText(_labTexto); }catch(e){}
  var b=document.querySelector('#calcLabOvl .calc-copy'); if(b){ var o=b.textContent; b.textContent='Copiado'; setTimeout(function(){ b.textContent=o; },1400); }
}
function _labAvisosHtml(r){
  var h='';
  (r.avisos||[]).forEach(function(a){ h+='<div class="calclab-av '+esc(a.nivel)+'">'+esc(a.msg)+'</div>'; });
  if(r.sugestaoMae) h+='<div class="calclab-av saida">'+esc(r.sugestaoMae.msg)+'</div>';
  return h;
}
function _labCompute(){
  var box=document.getElementById('labOut'); if(!box)return;
  var LB=window.BioCalculoLab,s=_labStudy(),F=LB.fmtVivo;
  _labTexto='';
  try{
    if(_labTab==='campo'||_labTab==='ppm'){
      var ppm=_labTab==='ppm';
      var purezaEl=document.getElementById(ppm?'labPpmPureza':'labPureza');
      if(purezaEl)purezaEl.disabled=!ppm||_labVal('labPpmFonte')!=='puro';
      var cfg={doseModo:_labTab,volumeMl:_labVal(ppm?'labPpmVol':'labVol'),
        vazaoLHa:_labVal('labVazao'),pureza:ppm?_labVal('labPpmPureza'):'',
        densidade:_labVal(ppm?'labPpmDens':'labDens'),
        fonteTipo:ppm?_labVal('labPpmFonte'):'',fonteValor:ppm?_labVal('labPpmValor'):''};
      var mem=calcMemoriaLab(s,cfg);
      _labTexto=calcMemoriaLabTexto(mem);
      if(mem.erro)throw new Error(mem.erro);
      box.innerHTML=mem.tratamentos.map(function(t){
        var head='<div class="calc-cardh"><span class="calc-tname">'+esc(t.id)+(t.produto?' · '+esc(t.produto):'')+
          (t.testemunha?' ('+esc(papelControleCurto(t))+')':'')+'</span><span>'+esc(t.dose==null?'':t.dose)+((ppm && String(t.dose==null?'':t.dose).trim() && !/[a-zA-Zµ%]/.test(String(t.dose)))?' mg/L':'')+'</span></div>';
        var body='';
        if(t.semPreparo)body='<div class="calc-kv"><span>Testemunha sem aplicação</span><b>não preparar</b></div>';
        else if(t.erro)body='<div class="calc-terr">⚠ '+esc(t.erro)+'</div>';
        else{
          body=t.componentes.map(function(c){
            return '<div class="calc-kv"><span>'+esc(c.nome)+' · '+(c.acao==='pesar'?'Pesar':'Pipetar')+'</span><b>'+
              (c.acao==='pesar'?F(c.massaMg)+' mg':F(c.produtoUl)+' µL')+'</b></div>'+_labAvisosHtml(c);
          }).join('');
          body+='<div class="calc-kv"><span>'+esc(t.veiculo)+' · completar até</span><b>'+F(t.volumePoteMl)+' mL</b></div>';
        }
        return '<div class="calc-card">'+head+body+'</div>';
      }).join('');
      return;
    }
    var r=LB.calcAjusteIA({origemValor:_labVal('labIaOrig'),origemUnid:_labVal('labIaOrigU'),
      alvoValor:_labVal('labIaAlvo'),alvoUnid:_labVal('labIaAlvoU'),
      volumeFinal:_labVal('labIaVol'),volumeUnid:_labVal('labIaVolU'),
      densidade:_labVal('labIaDens'),densidadeAlvo:_labVal('labIaDensAlvo')});
    _labTexto=LB.formatar(r,{titulo:s?(s.codigo||s.nome||s.id):''});
    box.innerHTML='<div style="white-space:pre-wrap">'+esc(_labTexto)+'</div>';
  }catch(e){box.innerHTML='<div class="calc-terr">⚠ '+esc(e.message||String(e))+'</div>';}
}
/* ===================== §7.9 — O ESSENCIAL, E O RESTO ATRÁS DE UM BOTÃO ===========
   A tela despejava tudo de uma vez: dose escrita, dose relida na outra unidade, por
   frasco, total, calda por parcela, calda total, concentração, calda por frasco. Tudo
   correto e tudo útil — para conferir. Para EXECUTAR, no meio da lavoura, com o
   celular numa mão, o que se lê é uma coisa só: quanto pôr no frasco.

   Então o padrão passa a ser o essencial, e o resto fica atrás de "Ver cálculo
   completo". A escolha é lembrada, porque quem confere confere sempre e quem aplica
   aplica sempre.

   UMA COISA NUNCA SE ESCONDE: aviso. Esconder alerta atrás de um botão é o oposto de
   simplificar — é deixar o operador confiante e errado. Erro, aviso e problema de
   mistura aparecem nos dois modos, sem exceção. ==================================== */
var CALC_DETALHE_KEY='agracta-calc-detalhe';
var _calcDetalhe=(function(){
  try{ return localStorage.getItem(CALC_DETALHE_KEY)==='1'; }catch(e){ return false; }
})();
function calcToggleDetalhe(){
  _calcDetalhe=!_calcDetalhe;
  try{ localStorage.setItem(CALC_DETALHE_KEY, _calcDetalhe?'1':'0'); }catch(e){}
  _calcRenderShell();
}

function _calcStudy(){
  var sel=_calcSel; if(!sel) return null;
  var q=data[sel.qid]||{}; var s=(q.estudos||[]).find(function(x){return x.id===sel.sid;});
  return s?normalizeStudy(s):null;
}
/* Tamanho de parcela da calculadora: preferência salva pelo usuário (padrão 10×5 m). */
function _calcParcelaDefault(){
  var p=null; try{ p=_parseParcelaDim(localStorage.getItem('iracema-calc-parcela')); }catch(e){}
  return p || {comprimento:5, largura:3}; /* padrão 3×5 m (15 m²) — o mais usado; protocolo e valor salvo sobrepõem */
}
function _calcSalvarParcela(){
  try{ var BC=window.BioCalculoCampo,l=BC.parseStrictNumber(_calcVal('calcLen'),true),w=BC.parseStrictNumber(_calcVal('calcWid'),true); if(l>0&&w>0) localStorage.setItem('iracema-calc-parcela', l+'x'+w); }catch(e){}
}
/* ===================== MODO PREPARO ==========================================
   A calculadora tinha sete campos sempre abertos e todos os tratamentos
   empilhados abaixo. Quem está na bancada quer saber duas coisas — QUANTO
   PREPARAR e QUANTO MEDIR de cada item — e estava rolando a tela para achá-las
   entre configurações que quase nunca mudam.

   A inversão: a configuração vira UMA LINHA que se abre quando precisa; os
   tratamentos viram ABAS, um por vez; e o resultado vem primeiro.

   O critério que governa cada decisão aqui é do autor: "as calculadoras precisam
   facilitar de verdade e não complicar mais". Se uma função adiciona um passo em
   vez de tirar, ela não entra.

   A ARITMÉTICA NÃO MUDOU uma linha: continua toda em vendor/biocalc-campo-core.js.
   Aqui só se decide o que mostrar e em que ordem. ============================ */

var _calcAba=null;        /* id do tratamento na aba, ou '__todos' */
var _calcCfgAberta=false; /* configuração expandida? padrão: fechada */
var CALC_CFG_KEY='agracta-calc-cfg-aberta';
try{ _calcCfgAberta=(localStorage.getItem(CALC_CFG_KEY)==='1'); }catch(e){}

/* A linha de configuração, do jeito que se lê de relance:
   "5×3 m · 4 parcelas · 3 L/ha · morto 300 mL · frasco 1,9 L".
   Omite o que não foi informado — um "· frasco 0 L" só ocuparia espaço, que é
   exatamente o problema que esta tela veio resolver. */
function calcCfgResumo(c){
  c=c||{};
  function n(v,casas){
    var x=Number(v); if(!isFinite(x)) return '';
    var s=x.toFixed(casas==null?1:casas);
    if(s.indexOf('.')>=0) s=s.replace(/0+$/,'').replace(/\.$/,'');
    return s.replace('.',',');
  }
  var p=[];
  if(c.len>0 && c.wid>0) p.push(n(c.len)+'×'+n(c.wid)+' m');
  if(c.plots>0) p.push(c.plots+' parcela'+(c.plots===1?'':'s'));
  if(c.vol>0) p.push(n(c.vol)+' L/ha');
  if(c.dead>0) p.push('morto '+n(c.dead)+' mL');
  if(c.bottles>1) p.push(c.bottles+' frascos');
  if(c.capL>0) p.push('frasco '+(c.capL<1?(n(c.capL*1000,0)+' mL'):(n(c.capL,2)+' L')));
  return p.join(' · ');
}

/* As abas: um tratamento por vez, mais "Todos" para quem quer a lista inteira.
   "Todos" existe porque a visão antiga é útil na hora de conferir o preparo do
   dia — tirá-la seria trocar um problema por outro. */
function calcAbas(study){
  var out=(((study||{}).tratamentos)||[]).filter(function(t){ return t&&t.id; })
    .map(function(t){ return {id:t.id, rotulo:t.id,
      /* Preparo não pode inventar testemunha. `studyTestemunha()` usa o primeiro
         tratamento como fallback para a análise estatística de estudos antigos;
         aqui esse fallback rotulava T1 como testemunha mesmo sem marcação. */
      testemunha:!!t.testemunha}; });
  if(out.length>1) out.push({id:'__todos', rotulo:'Todos', todos:true});
  return out;
}
/* Anterior/próximo NÃO dão a volta: numa bancada, o botão que retorna ao começo
   faz a pessoa perder a conta de onde estava. */
function calcAbaVizinha(abas, atual, dir){
  var reais=(abas||[]).filter(function(a){ return !a.todos; });
  if(!reais.length) return null;
  var i=reais.map(function(a){ return a.id; }).indexOf(atual);
  if(i<0) return reais[0].id;
  var j=i+(dir<0?-1:1);
  if(j<0||j>=reais.length) return null;
  return reais[j].id;
}
/* Qual aba mostrar. A escolha vale enquanto a tela está aberta; ao trocar de
   estudo, volta ao primeiro — manter "T7" de outro estudo mostraria uma aba que
   não existe. */
function calcAbaAtual(study){
  var abas=calcAbas(study);
  if(!abas.length) return null;
  if(_calcAba && abas.some(function(a){ return a.id===_calcAba; })) return _calcAba;
  return abas[0].id;
}
function calcAba(id){ _calcAba=id; try{ _calcRenderShell(); }catch(e){} }
function calcAbaPasso(dir){
  var st=_calcStudy(); if(!st) return;
  var alvo=calcAbaVizinha(calcAbas(st), calcAbaAtual(st), dir);
  if(alvo) calcAba(alvo);
}
function calcCfgToggle(){
  _calcCfgAberta=!_calcCfgAberta;
  try{ localStorage.setItem(CALC_CFG_KEY, _calcCfgAberta?'1':'0'); }catch(e){}
  try{ _calcRenderShell(); }catch(e){}
}
/* Editar a receita SEM sair da calculadora. Escreve no estudo de verdade (não há
   workingStudy aqui), ressincroniza o texto derivado, grava e recalcula.
   Estudo finalizado nunca entra — conferido antes de a linha virar campo, e de
   novo aqui, porque a tela pode estar aberta desde antes da finalização. */
/* Checagem SILENCIOSA: é chamada no desenho de cada tratamento e de cada
   componente — com o aviso de _bloqueadoPorFinalizacao, um estudo finalizado
   disparava um alert por linha a cada redesenho. O aviso fica só na ação de
   editar (calcCompEditar). */
function _calcFinalizado(){
  var sel=_calcSel; if(!sel) return false;
  try{ return !!(typeof estudoFinalizado==='function' && typeof _estudoDe==='function' && estudoFinalizado(_estudoDe(sel.qid, sel.sid))); }
  catch(e){ return false; }
}
function _calcFmtDose(v,u){ return (v==null||v===''?'—':String(v).replace('.',','))+(u?(' '+u):''); }
function calcCompEditar(tratId, compId, campo, valor){
  var st=_calcStudy(); if(!st) return;
  var sel=_calcSel;
  if(sel && typeof _bloqueadoPorFinalizacao==='function' && _bloqueadoPorFinalizacao(sel.qid, sel.sid)) return;
  var t=(st.tratamentos||[]).filter(function(x){ return x&&x.id===tratId; })[0]; if(!t) return;
  var c=tratComponentes(t).filter(function(x){ return x&&x.id===compId; })[0]; if(!c) return;
  var novoValor=c.valor, novaUn=c.unidade;
  if(campo==='valor'){
    var n=_seCompNumero(valor, c.unidade);
    if(!(n>0)){ if(typeof _stxToast==='function') _stxToast('A dose precisa ser maior que zero.'); _calcRenderShell(); return; }
    novoValor=n;
  }else if(campo==='unidade'){
    var u=_seCompUnidadeNormalizar(valor);
    if(!u){ if(typeof _stxToast==='function') _stxToast('Unidade não reconhecida.'); _calcRenderShell(); return; }
    novaUn=u;
  }else return;
  if(novoValor===c.valor && novaUn===c.unidade){ _calcRenderShell(); return; }
  /* Mudar a dose na calculadora é mudar o protocolo, como no cadastro
     (cadastro-salvar.js): aprovado vira EMENDA (papel + motivo + nova versão);
     com aplicação registrada pede motivo. Antes gravava direto, e a trilha só
     mostrava o valor novo. */
  var PV=window.ProtocoloVivoCore, aprovado=!!(PV && PV.info(st).aprovado);
  var nApl=(st.aplicacoes||[]).length;
  if(aprovado && !_papelPermite('emendar')){ _calcRenderShell(); return; }
  var antes=JSON.parse(JSON.stringify(st)), tAntes=JSON.parse(JSON.stringify(t));
  var de=_calcFmtDose(c.valor,c.unidade);
  c.valor=novoValor; c.unidade=novaUn;
  /* Editar à mão rompe a referência de dose do catálogo; item e lote seguem
     ligados. É a mesma regra do editor do protocolo — duas telas que mexem no
     mesmo dado não podem ter doutrinas diferentes. */
  delete c.doseRef;
  try{ _tratSincronizaTexto(t); }catch(e){}
  var para=_calcFmtDose(c.valor,c.unidade);
  function desfaz(){ Object.keys(t).forEach(function(k){ delete t[k]; }); Object.assign(t,tAntes); _calcRenderShell(); }
  var dif=aprovado?PV.diferencas(PV.retrato(antes), PV.retrato(st)):[];
  /* Motivo num campo do app, não no prompt() do navegador (validação 23/12). */
  if(aprovado && dif.length){
    var vAt=PV.info(st).versao;
    _formulario({titulo:'Emenda '+((st.emendas||[]).length+1)+' ao protocolo', ok:'Registrar emenda',
      sub:'Protocolo aprovado (versão '+vAt+'): passa à versão '+(vAt+1)+'. Se mudou só a execução, cancele e use "Registrar desvio".',
      texto:'Mudanças:\n• '+dif.slice(0,10).map(PV.textoDiferenca).join('\n• '),
      campos:[{id:'m', rotulo:'Motivo da emenda', tipo:'textarea', obrigatorio:true}], aoCancelar:desfaz},
      function(v){ _calcCompGravar(st,t,c,tratId,de,para,antes,aprovado,dif,v.m); return ''; });
    return;
  }else if(nApl){
    _formulario({titulo:'Dose com aplicação registrada', ok:'Salvar',
      sub:nApl+' '+(nApl===1?'aplicação registrada':'aplicações registradas')+'. '+tratId+' · '+(c.nome||'componente')+': '+de+' → '+para+'. O que já foi aplicado não muda. Se foi o campo que saiu diferente, cancele e use "Registrar desvio".',
      campos:[{id:'m', rotulo:'Motivo da alteração', tipo:'textarea', obrigatorio:true}], aoCancelar:desfaz},
      function(v){ _calcCompGravar(st,t,c,tratId,de,para,antes,aprovado,dif,v.m); return ''; });
    return;
  }
  _calcCompGravar(st,t,c,tratId,de,para,antes,aprovado,dif,'');
}
function _calcCompGravar(st,t,c,tratId,de,para,antes,aprovado,dif,motivo){
  var PV=window.ProtocoloVivoCore, em=null;
  if(aprovado && dif.length){
    em=PV.emendar(antes, st, motivo, {em:new Date().toISOString(),
      por:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'',
      nome:(typeof _nomeParaAssinatura==='function'?_nomeParaAssinatura():'')});
    if(em) try{ logStudyAuditInObject(st,'Emenda ao protocolo',
      'Emenda '+em.n+' — versão '+em.versaoDe+' → '+em.versaoPara+': '+em.mudancas.map(PV.textoDiferenca).join(' · '),
      {motivo:motivo, emenda:em.n, origem:'calculadora'}); }catch(e){}
  }
  try{ logStudyAuditInObject(st,'Dose editada no preparo',
    'Tratamento '+tratId+' · '+(c.nome||'componente')+': '+de+' → '+para,
    {origem:'calculadora', motivo:motivo||null, emenda:em?em.n:null,
     mudancas:[{campo:'Dose '+tratId+' · '+(c.nome||'componente'),de:de,para:para}], total_mudancas:1}); }catch(e){}
  st._ts=_agoraTS(st._ts);
  try{ save(); }catch(e){}
  try{ if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }catch(e){}
  _calcRenderShell();
}

var _calcInputDrafts=Object.create(null), _calcRenderKey=null;
/* O RASCUNHO NÃO VENCE O PROTOCOLO. As duas calculadoras guardavam todos os
   campos ao redesenhar, mesmo sem ninguém digitar, e os repunham por cima do
   estudo já editado: parcela, repetições e fonte antigas, dizendo "vindas do
   protocolo". Agora só fica guardado o que a pessoa mudou, junto com o valor
   que o protocolo dava; se esse valor mudou, vale o protocolo. Campos que só
   fazem sentido juntos (comprimento e largura, número e unidade) caem juntos. */
var _CALC_PARES={calcWid:'calcLen',calcCapUn:'calcCap',labPpmFonte:'labPpmValor',labPpmPureza:'labPpmValor',labIaVolU:'labIaVol'};
function _calcRascunhoLer(els){
  var r={valores:{},protocolo:{}};
  Array.prototype.forEach.call(els,function(el){
    if(!el.id||!el.hasAttribute('data-protocolo')) return;
    var p=el.getAttribute('data-protocolo'); r.protocolo[el.id]=p;
    if(el.value!==p) r.valores[el.id]=el.value;
  });
  return r;
}
function _calcRascunhoRepor(els,rasc){
  var mudou={};
  Array.prototype.forEach.call(els,function(el){
    if(!el.id||el.id==='labStudy') return;
    el.setAttribute('data-protocolo',el.value);
    if(rasc && rasc.protocolo[el.id]!==undefined && rasc.protocolo[el.id]!==el.value) mudou[_CALC_PARES[el.id]||el.id]=1;
  });
  if(rasc) Array.prototype.forEach.call(els,function(el){
    if(rasc.valores[el.id]!==undefined && !mudou[_CALC_PARES[el.id]||el.id]) el.value=rasc.valores[el.id];
  });
}
function _calcCamposGrade(){
  return ['calcLen','calcWid','calcPlots','calcVol','calcDead','calcBottles','calcCap','calcCapUn']
    .map(function(id){ var el=document.getElementById(id); return (el&&el.id===id)?el:null; }).filter(Boolean);
}
function _calcRememberInputs(){
  if(!_calcRenderKey) return;
  _calcInputDrafts[_calcRenderKey]=_calcRascunhoLer(_calcCamposGrade());
}
function _calcRenderShell(){
  var ov=document.getElementById('calcOvl'); if(!ov) return;
  _calcRememberInputs();
  _calcRenderKey=_calcSel?JSON.stringify([_calcSel.qid,_calcSel.sid]):null;
  var all=_calcAllStudies();
  var study=_calcStudy();
  /* Estudo sem dimensões pede preenchimento: preferências de outro ensaio
     não podem passar por dados deste protocolo. */
  var protoParc=study?_parseParcelaDim((study.protocolo||{}).tamanhoParcela):null;
  var dims=protoParc||(study?{comprimento:'',largura:''}:_calcParcelaDefault());
  var fromProto=!!protoParc;
  var defLen=dims.comprimento, defWid=dims.largura;
  var defReps=study?Math.max(1,parseInt(study.numRepeticoes)||1):4;
  /* volume padrão: 1º do tratamento; senão do volume de calda do protocolo */
  var defVol='', volsVariam=false; if(study){
    /* volume PADRÃO (fallback): nível do protocolo; senão, só se TODOS os tratamentos tiverem o
       mesmo volume. Se variam (ex.: 10/50/150 no mesmo protocolo), deixa em branco — cada
       tratamento já usa o SEU próprio volume no cálculo (_calcCompute lê t.volume). */
    var _vres=calcVolumeDoEstudo(study);
    var tvs=(study.tratamentos||[]).map(function(t){return _calcNum(t.volume);}).filter(function(n){return n>0;});
    var uniforme=tvs.length>0 && tvs.every(function(n){return n===tvs[0];});
    volsVariam = tvs.length>1 && !uniforme;
    /* Ambíguo NÃO vira número: o campo fica vazio e a tela pergunta. */
    defVol = (_vres.valor>0)?_vres.valor:'';
    _calcVolAmbiguo = _vres.ambiguo?_vres:null;
  }
  /* preparo de calda: vem do cadastro do estudo (editável aqui, sem gravar de volta) */
  var defDead=study?Math.max(0,_numBR(study.volumeMorto,0)):0;
  var defBottles=study?Math.max(1,Math.round(_numBR(study.numFrascos,1))||1):1;
  var defCap=study?Math.max(0,_numBR(study.capacidadeFrasco,0)):0;
  var selHtml='';
  if(all.length>1){
    selHtml='<div class="calc-f full"><span class="calc-lab">Estudo</span><select id="calcStudy" class="calc-sel" onchange="_calcPick(this.value)">'+
      all.map(function(o){ return '<option value="'+esc(o.qid+'|'+o.sid)+'"'+((_calcSel&&_calcSel.qid===o.qid&&_calcSel.sid===o.sid)?' selected':'')+'>'+esc(o.label)+'</option>'; }).join('')+'</select></div>';
  }

  /* A CONFIGURAÇÃO NASCE FECHADA. Ela quase nunca muda entre um preparo e o
     seguinte, e ocupava a tela inteira acima do que a pessoa veio ver. Fechada,
     é uma linha; aberta, é a grade de sempre — nada foi removido. */
  var resumo=calcCfgResumo({len:defLen, wid:defWid, plots:defReps, vol:_calcNum(defVol),
                            dead:defDead, bottles:defBottles, capL:defCap});
  var avisos=[];
  if(volsVariam) avisos.push('volumes diferentes por tratamento — cada um usa o seu');
  if(fromProto) avisos.push('dimensões da parcela vindas do protocolo');
  else if(study) avisos.push('informe as dimensões da parcela deste estudo antes de calcular');

  var cfgHtml='<div class="calc-cfg'+(_calcCfgAberta?' aberta':'')+'">'+
    '<button type="button" class="calc-cfgh" onclick="calcCfgToggle()" aria-expanded="'+_calcCfgAberta+'" title="Abrir ou fechar a configuração">'+
      '<span class="calc-cfgr">'+esc(resumo||'configuração incompleta')+'</span>'+
      '<span class="calc-cfgb">'+(_calcCfgAberta?'▾ fechar':'✎ ajustar')+'</span>'+
    '</button>'+
    /* A GRADE EXISTE SEMPRE, mesmo fechada — só fica oculta. `_calcCompute` lê os
       valores pelo id do input; tirá-los do DOM zeraria parcela, volume e morto,
       e a conta sairia errada por causa de um detalhe de layout. */
    '<div class="calc-grid"'+(_calcCfgAberta?'':' style="display:none"')+'>'+selHtml+
      '<div class="calc-f"><span class="calc-lab">Comprimento da parcela (m)</span><input id="calcLen" class="calc-inp" type="text" inputmode="decimal" value="'+defLen+'" oninput="_calcCompute()"></div>'+
      '<div class="calc-f"><span class="calc-lab">Largura da parcela (m)</span><input id="calcWid" class="calc-inp" type="text" inputmode="decimal" value="'+defWid+'" oninput="_calcCompute()"></div>'+
      '<div class="calc-f"><span class="calc-lab">Nº de parcelas / tratamento</span><input id="calcPlots" class="calc-inp" type="number" inputmode="numeric" step="1" value="'+defReps+'" oninput="_calcCompute()"></div>'+
      '<div class="calc-f"><span class="calc-lab">Volume de calda (L/ha)</span><input id="calcVol" class="calc-inp" type="text" inputmode="decimal" value="'+defVol+'" placeholder="se o trat. não tiver" oninput="_calcCompute()"></div>'+
      '<div class="calc-f"><span class="calc-lab">Volume morto (mL)</span><input id="calcDead" class="calc-inp" type="text" inputmode="decimal" value="'+defDead+'" oninput="_calcCompute()"></div>'+
      '<div class="calc-f"><span class="calc-lab">Nº de frascos / preparo</span><input id="calcBottles" class="calc-inp" type="number" inputmode="numeric" step="1" value="'+defBottles+'" oninput="_calcCompute()"></div>'+
      /* O frasco ganha SELETOR de unidade. O campo pedia litros ao lado de um
         campo em mL, e "1900" virou 1.900 L num preparo de 318 mL. Com a unidade
         explícita ao lado do número, o engano não tem por onde entrar. */
      '<div class="calc-f"><span class="calc-lab">Capacidade do frasco</span>'+
        '<div style="display:flex;gap:5px">'+
        '<input id="calcCap" class="calc-inp" type="text" inputmode="decimal" style="flex:1;min-width:0" value="'+
          esc(String(defCap>0?(defCap<1?Math.round(defCap*1000000)/1000:defCap):'').replace('.',','))+ /* "1.125" seria lido 1125 */
          '" placeholder="0 = ignorar" oninput="_calcCompute()">'+
        '<select id="calcCapUn" class="calc-sel" style="flex:0 0 74px" onchange="_calcCompute()">'+
          '<option value="mL"'+((defCap>0&&defCap<1)?' selected':'')+'>mL</option>'+
          '<option value="L"'+((defCap>=1||!defCap)?' selected':'')+'>L</option>'+
        '</select></div></div>'+
    '</div>'+
    (avisos.length?('<div class="calc-sub" style="margin:0 10px 8px">'+esc(avisos.join(' · '))+'</div>'):'')+
  '</div>';

  /* ABAS: um tratamento por vez. A lista inteira continua a um toque, em "Todos". */
  var abas=calcAbas(study), aba=calcAbaAtual(study), abasHtml='';
  if(abas.length>1){
    abasHtml='<div class="calc-abas">'+abas.map(function(a){
      return '<button class="calc-aba'+(a.id===aba?' on':'')+(a.todos?' todos':'')+'" onclick="calcAba(\''+
             _jsArg(a.id)+'\')">'+esc(a.rotulo)+(a.testemunha?' <i>test.</i>':'')+'</button>';
    }).join('')+'</div>';
  }

  ov.innerHTML='<div class="calc-box">'+
    '<div class="calc-top"><div class="calc-title">Preparo de aplicação</div><button class="calc-x" onclick="closeCalc()" aria-label="Fechar">×</button></div>'+
    '<div class="calc-sub">'+(study?esc((study.codigo||study.nome||study.id)+' · '+(_calcSel?quadraNome(_calcSel.qid):'')):'Nenhum estudo com tratamentos')+'</div>'+
    cfgHtml+
    (study&&typeof calcDroneHtml==='function'?calcDroneHtml(study):'')+
    abasHtml+
    '<div id="calcResults"></div>'+
    /* O ATALHO PARA O PROTOCOLO CONTINUA. A edição na linha resolve trocar dose e
       unidade de um componente que já existe — não resolve ACRESCENTAR item,
       remover componente, nem transformar texto livre em receita. Tirar o atalho
       deixaria esses casos sem caminho nenhum a partir daqui, que é o oposto de
       facilitar. Ele só desceu de lugar: agora vem depois do resultado, não antes. */
    (study?'<div class="calc-actions" style="margin-top:2px"><button class="calc-close" style="font-weight:700" onclick="calcEditarReceita()">✎ Itens, doses e adjuvante (% v/v)</button></div>':'')+
    ((abas.length>1 && aba!=='__todos')?('<div class="calc-nav">'+
      '<button class="calc-navb" onclick="calcAbaPasso(-1)"'+(calcAbaVizinha(abas,aba,-1)?'':' disabled')+'>‹ Anterior</button>'+
      '<button class="calc-navb" onclick="calcAbaPasso(1)"'+(calcAbaVizinha(abas,aba,1)?'':' disabled')+'>Próximo ›</button>'+
      '</div>'):'')+
    '<div id="calcBarraBox" class="calc-barra"></div>'+
    '<div id="calcMemBox" class="calc-mem"></div>'+
    '<div class="calc-actions"><button class="calc-copy" onclick="calcToggleDetalhe()">'+(_calcDetalhe?'Só o essencial':'Cálculo completo')+'</button><button class="calc-copy" onclick="_calcCopy()">Copiar cálculo</button><button class="calc-close" onclick="closeCalc()">Fechar</button></div>'+
  '</div>';
  _calcRascunhoRepor(_calcCamposGrade(),_calcInputDrafts[_calcRenderKey]);
  _calcCompute();
}
function _calcPick(v){ var p=String(v||'').split('|'); if(p.length===2){ _calcSel={qid:p[0],sid:p[1]}; if(typeof _calcBarraReset==='function') _calcBarraReset(); _calcRenderShell(); } }
function calcEditarReceita(){
  var sel=_calcSel; if(!sel) return;
  if(typeof _bloqueadoPorFinalizacao==='function'&&_bloqueadoPorFinalizacao(sel.qid,sel.sid)) return;
  closeCalc();
  openStudyEditV2(sel.qid,sel.sid);
  if(workingStudy){ studyEditStep=3; renderStudyEditModal(); }
}
/* VOLUME DE CALDA: número, não texto.
   ---------------------------------------------------------------------------
   O campo do protocolo é texto livre e alimentava a conta pelo primeiro número
   que aparecesse. O caso real foi "1,5 L ÁGUA (TOTAL 3,0 L/ha)": leu 1,5, o
   produto a 1,5 L/ha passou a ocupar 100% da calda, não sobrou espaço para água
   e a calculadora recusou preparar. O bloqueio estava certo — só recusava por um
   motivo invisível na tela.

   A ordem é: o volume CONFIRMADO (número), depois o texto quando ele é
   inequívoco, depois os tratamentos. Texto com mais de um número NÃO É
   INTERPRETADO: vira pergunta. Escolher outro número em silêncio não conserta o
   erro, só muda a vítima. O texto original nunca é apagado — ele continua no
   protocolo, e o número confirmado passa a viver ao lado. */
function calcVolumeDoEstudo(study){
  var D=(typeof window!=='undefined')?window.DoseCore:null;
  var vazio={valor:null};
  if(!study) return vazio;
  var proto=study.protocolo||{};

  /* Já confirmado alguma vez: número manda, e não se pergunta de novo. */
  var conf=_numBR(proto.volumeCaldaLHa, 0);
  if(conf>0) return {valor:conf, fonte:'confirmado', texto:(proto.volumeCalda||'')};

  if(D && D.volumeCalda && proto.volumeCalda!=null && String(proto.volumeCalda).trim()!==''){
    var r=D.volumeCalda(proto.volumeCalda);
    if(r.ambiguo) return {valor:null, ambiguo:true, texto:String(proto.volumeCalda),
                          candidatos:r.candidatos, sugestao:r.sugestao, motivo:r.motivo, fonte:'protocolo'};
    if(r.valor>0) return {valor:r.valor, fonte:'protocolo', texto:String(proto.volumeCalda)};
  }

  /* Sem protocolo: só vale se TODOS os tratamentos concordarem. */
  var tvs=(study.tratamentos||[]).map(function(t){ return _calcNum(t.volume); }).filter(function(n){ return n>0; });
  var uniforme=tvs.length>0 && tvs.every(function(n){ return n===tvs[0]; });
  return uniforme?{valor:tvs[0], fonte:'tratamentos'}:vazio;
}

/* Resolve o volume de UM tratamento sem voltar ao erro do "primeiro número".
   Se o texto do tratamento é ambíguo, a confirmação/declaração global só pode
   ser reutilizada quando coincide com o único valor que o próprio texto marca
   explicitamente em L/ha. Assim a pessoa confirma 3 L/ha uma vez, e T1..T4 com
   "... TOTAL 3,0 L/ha" não fazem a mesma pergunta quatro vezes. Divergência
   continua bloqueando o cartão. */
function calcVolumeDoTratamento(t, volDef){
  t=t||{};
  var confirmado=_numBR(t.volumeCaldaLHa,0);
  if(confirmado>0) return {valor:confirmado, fonte:'tratamento-confirmado'};
  var txt=(t.volume==null)?'':String(t.volume).trim();
  var D=(typeof window!=='undefined')?window.DoseCore:null;
  if(txt && D && D.volumeCalda){
    var r=D.volumeCalda(txt);
    if(r.ambiguo){
      if(volDef>0 && r.sugestao>0 && Math.abs(volDef-r.sugestao)<1e-9){
        return {valor:volDef, fonte:'protocolo', conciliado:true, texto:txt};
      }
      return {valor:null, ambiguo:true, texto:txt, candidatos:r.candidatos,
              sugestao:r.sugestao, motivo:r.motivo};
    }
    if(r.valor>0) return {valor:r.valor, fonte:'tratamento', texto:txt};
  }
  var legado=txt?_calcNum(txt):0;
  if(legado>0) return {valor:legado, fonte:'tratamento-legado', texto:txt};
  return volDef>0?{valor:volDef, fonte:'protocolo'}:{valor:null};
}

/* Volume e unidade da dose também são do protocolo (ProtocoloVivoCore guarda os
   dois no retrato). Confirmá-los por aqui num estudo finalizado, ou num
   protocolo aprovado sem emenda, mudava o protocolo sem versão nova e sem
   motivo; daí em diante antes e depois ficavam iguais e nada mais pegava.
   Devolve false quando a mudança não deve ser feita (e já desfez). */
function _calcMudarProtocolo(st, aplicar, seguir){
  var sel=(typeof _calcSel!=='undefined')?_calcSel:null;
  if(sel && typeof _bloqueadoPorFinalizacao==='function' && _bloqueadoPorFinalizacao(sel.qid, sel.sid)) return false;
  var PV=(typeof window!=='undefined'&&window)?window.ProtocoloVivoCore:null, aprovado=!!(PV && PV.info(st).aprovado);
  if(aprovado && typeof _papelPermite==='function' && !_papelPermite('emendar')) return false;
  var antes=aprovado?JSON.parse(JSON.stringify(st)):null;
  var guardado=JSON.parse(JSON.stringify({protocolo:st.protocolo||null, doseUnidade:st.doseUnidade}));
  aplicar();
  if(!aprovado) return true;
  var dif=PV.diferencas(PV.retrato(antes), PV.retrato(st));
  if(!dif.length) return true;
  function desfaz(){ st.protocolo=guardado.protocolo; if(guardado.doseUnidade===undefined) delete st.doseUnidade; else st.doseUnidade=guardado.doseUnidade; }
  var vAt=PV.info(st).versao;
  /* Protocolo aprovado: o motivo vem num campo do app. A mudança fica desfeita
     até o OK; com ele, emenda e segue (seguir). Devolve false agora. */
  desfaz();
  _formulario({titulo:'Emenda '+((st.emendas||[]).length+1)+' ao protocolo', ok:'Registrar emenda',
    sub:'Protocolo aprovado (versão '+vAt+'): passa à versão '+(vAt+1)+'.',
    texto:'Mudanças:\n• '+dif.slice(0,10).map(PV.textoDiferenca).join('\n• '),
    campos:[{id:'m', rotulo:'Motivo da emenda', tipo:'textarea', obrigatorio:true}],
    aoCancelar:function(){ try{ _calcRenderShell(); }catch(e){} }},
    function(v){
      aplicar();
      var em=PV.emendar(antes, st, v.m, {em:new Date().toISOString(),
        por:(typeof _authUser!=='undefined'&&_authUser&&_authUser.email)||'',
        nome:(typeof _nomeParaAssinatura==='function'?_nomeParaAssinatura():'')});
      if(em) try{ logStudyAuditInObject(st,'Emenda ao protocolo',
        'Emenda '+em.n+' — versão '+em.versaoDe+' → '+em.versaoPara+': '+em.mudancas.map(PV.textoDiferenca).join(' · '),
        {motivo:v.m, emenda:em.n, origem:'calculadora'}); }catch(e){}
      if(typeof seguir==='function') seguir();
      return '';
    });
  return false;
}
/* A pessoa confirma qual número é o volume. O texto original fica onde estava. */
function calcConfirmarVolume(valor){
  var st=_calcStudy(); if(!st) return;
  var v=_numBR(valor,0); if(!(v>0)) return;
  /* Protocolo aprovado: a gravação segue depois do OK da emenda (seguir).
     Antes, com o campo do app, a mudança aplicada não era salva. */
  if(_calcMudarProtocolo(st, function(){
    st.protocolo=st.protocolo||{};
    st.protocolo.volumeCaldaLHa=v;
  }, concluir)) concluir();
  else { try{ _calcRenderShell(); }catch(e){} }
  function concluir(){
  var campoVolume=document.getElementById('calcVol');
  if(campoVolume) campoVolume.value=String(v);
  try{
    logStudyAuditInObject(st,'Volume de calda confirmado',
      'O texto "'+String(st.protocolo.volumeCalda||'')+'" tinha mais de um número; '+
      'confirmado '+String(v).replace('.',',')+' L/ha como volume de calda.',
      {origem:'confirmada'});
  }catch(e){}
  st._ts=_agoraTS(st._ts);
  try{ save(); }catch(e){}
  try{ if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }catch(e){}
  try{ _calcRenderShell(); }catch(e){}
  }
}

/* A pessoa declara a unidade da dose do estudo. Mesma forma da confirmação de
   volume: escolha explícita, registrada na auditoria, e nada é calculado antes. */
function calcConfirmarUnidadeDose(u){
  var st=_calcStudy(); if(!st) return;
  if(doseUnidades().indexOf(u)<0) return;
  var antes=st.doseUnidade||'(não declarada)';
  if(_calcMudarProtocolo(st, function(){ st.doseUnidade=u; }, concluir)) concluir();
  else { try{ _calcRenderShell(); }catch(e){} }
  function concluir(){
  try{
    logStudyAuditInObject(st,'Unidade da dose declarada',
      'Os tratamentos traziam só o número. Unidade declarada como '+u+
      ' (antes: '+antes+'). É ela que passa a completar toda dose escrita sem unidade.',
      {origem:'confirmada'});
  }catch(e){}
  st._ts=_agoraTS(st._ts);
  try{ save(); }catch(e){}
  try{ if(typeof cloudSaveSoon==='function') cloudSaveSoon(); }catch(e){}
  try{ _calcRenderShell(); }catch(e){}
  }
}

/* O bloco que pergunta a unidade. SUBSTITUI a receita, pelo mesmo motivo do
   volume ambíguo: uma receita calculada com unidade adivinhada é pior que
   receita nenhuma, porque parece pronta. Aqui a diferença entre L/ha e g/ha
   não é de rótulo — é de mil vezes, e de líquido para sólido. */
function calcEstudoPpmHtml(study,qid){
  var lab=false; try{ lab=!!(qid && typeof isQuadraLab==='function' && isQuadraLab(qid)); }catch(e){}
  var h='<div class="calc-card"><div class="calc-prep bad"><span>Estudo em ppm: use a calculadora de laboratório</span>'+
        '<small>a dose deste estudo é concentração (mg/L), não dose por área — a calculadora de campo não calcula ppm</small></div>';
  if(lab && study && study.id && qid)
    h+='<div class="calc-actions"><button class="calc-close" onclick="closeCalc();openCalcLab(\''+_jsArg(qid)+'\',\''+_jsArg(study.id)+'\')">Abrir a calculadora de laboratório</button></div>';
  else
    h+='<div class="calc-warn" style="margin:0">A calculadora de laboratório abre pelos estudos das quadras de laboratório.</div>';
  return h+'</div>';
}
function calcUnidadeDosePendenteHtml(study){
  if(!doseUnidadePendente(study)) return '';
  var exemplos=(study.tratamentos||[]).filter(function(t){
    return t && !t.testemunha && doseSemUnidade(t.dose);
  }).slice(0,3).map(function(t){ return (t.produto||t.id||'?')+' = '+String(t.dose).trim(); });
  var h='<div class="calc-card"><div class="calc-prep bad"><span>Declare a unidade da dose</span>'+
        '<b>'+esc(exemplos.join(' · '))+'</b>'+
        '<small>a dose está só com o número, e o estudo não diz de que unidade é</small></div>';
  h+='<div class="calc-warn" style="margin:0 0 7px">Declare a unidade para liberar o cálculo. '+
     'Entre L/ha e g/ha há mil vezes de diferença.</div>';
  h+='<div class="calc-actions" style="flex-wrap:wrap">';
  doseUnidades().forEach(function(u){
    h+='<button class="calc-close" onclick="calcConfirmarUnidadeDose(\''+u+'\')">'+esc(u)+'</button>';
  });
  h+='</div>';
  h+='<div class="calc-eq" style="margin-top:6px">Vale para todo tratamento escrito só com o '+
     'número. Quem já traz a unidade na dose (ex.: "500 mL/ha") continua mandando na sua.</div>';
  return h+'</div>';
}

/* O bloco que pergunta. Ele SUBSTITUI a receita: enquanto o volume não estiver
   resolvido não existe conta a mostrar, e mostrar uma seria voltar ao erro. */
function calcVolumeAmbiguoHtml(amb){
  if(!amb||!amb.ambiguo) return '';
  var h='<div class="calc-card"><div class="calc-prep bad"><span>Confirme o volume</span>'+
        '<b>'+esc(amb.texto)+'</b><small>'+esc(amb.motivo||'')+'</small></div>';
  h+='<div class="calc-warn" style="margin:0 0 7px">Nada é calculado enquanto isto não for '+
     'resolvido. O texto acima continua guardado no protocolo — o que se confirma aqui é '+
     'apenas qual número é o volume de calda.</div>';
  h+='<div class="calc-actions" style="flex-wrap:wrap">';
  (amb.candidatos||[]).forEach(function(c){
    var sug=(amb.sugestao!=null && Math.abs(c.emLha-amb.sugestao)<1e-9);
    h+='<button class="'+(sug?'calc-copy':'calc-close')+'" onclick="calcConfirmarVolume('+c.emLha+')">'+
       esc(String(c.emLha).replace('.',',')+' L/ha')+(sug?' ✓':'')+'</button>';
  });
  h+='</div>';
  if(amb.sugestao!=null) h+='<div class="calc-eq" style="margin-top:6px">O ✓ marca o único número '+
     'que o texto qualifica por área. Confira antes de confirmar.</div>';
  return h+'</div>';
}
function _calcCompute(){
  var box=document.getElementById('calcResults'); if(!box) return;
  var study=_calcStudy();
  if(!study||!(study.tratamentos||[]).length){ box.innerHTML='<div class="calc-empty">Estudo sem tratamentos cadastrados.</div>'; return; }
  var BC=window.BioCalculoCampo;
  var len=BC.parseStrictNumber(_calcVal('calcLen'),true), wid=BC.parseStrictNumber(_calcVal('calcWid'),true);
  _calcSalvarParcela(); /* persiste o tamanho de parcela que o usuário deixar */
  var plots=BC.parseStrictNumber(_calcVal('calcPlots'),true);
  var volDef=BC.parseStrictNumber(_calcVal('calcVol'),true);
  /* Volume morto e capacidade sao os dois campos em mL que chegam aos MILHARES.
     Neles o ponto e separador de milhar: "1.500" e 1500 mL, nao 1,5 mL. Tamanho
     de parcela e volume de calda continuam decimais, porque ali 1.5 e o numero
     que o campo escreve. */
  var dead=BC.parseStrictNumber(_calcVal('calcDead')||'0',false);
  var bottles=BC.parseStrictNumber(_calcVal('calcBottles'),true);
  /* A capacidade vem com a unidade escolhida ao lado — foi assim que "1900"
     virou 1.900 L num preparo de 318 mL. */
  var cap=_calcCapAtualL();
  if(typeof document.querySelector==='function'){
    var resumoEl=document.querySelector('#calcOvl .calc-cfgr');
    if(resumoEl) resumoEl.textContent=calcCfgResumo({len:len,wid:wid,plots:plots,vol:volDef,dead:dead,bottles:bottles,capL:cap});
  }
  function f(v,p){ return BC.formatSmartBR?BC.formatSmartBR(v,p==null?3:p):BC.formatBR(v,p==null?2:p); }
  function a(v,u){ return BC.formatAmount?BC.formatAmount(v,u):(f(v)+' '+u); }
  var _metVariam=false;
  try{ _metVariam=studyMetodosVariam(study,(_calcSel||{}).qid); }catch(e){}
  var html='';
  /* Unidade da dose por declarar: vem ANTES do volume porque é mais fundo. Sem
     saber se "10" é litro ou grama não existe receita nenhuma para mostrar —
     nem errada por pouco: errada por mil, e sólido no lugar de líquido. */
  /* Estudo em ppm é de bancada: a dose é concentração, não dose por área.
     Esta calculadora tratava o número como L/ha e mostrava uma receita errada
     (100 ppm virava 1,2 L de produto). Aqui não há receita: aponta a de
     laboratório, que sabe calcular ppm. */
  if(study.doseModo==='ppm'){
    box.innerHTML=calcEstudoPpmHtml(study,(_calcSel||{}).qid);
    return;
  }
  if(doseUnidadePendente(study)){
    box.innerHTML=calcUnidadeDosePendenteHtml(study);
    return;
  }
  /* Volume de calda por resolver: a receita inteira depende dele, então não se
     mostra receita nenhuma. Meia conta na bancada é pior que conta nenhuma. */
  if(_calcVolAmbiguo && !(volDef>0)){
    box.innerHTML=calcVolumeAmbiguoHtml(_calcVolAmbiguo);
    return;
  }
  if(_metVariam) html+='<div class="calc-warn" style="margin-bottom:6px">• Este estudo usa mais de um método de aplicação. Cada tratamento mostra o seu; a calibração da barra abaixo vale só para os de barra.</div>';
  /* Um tratamento por vez, salvo em "Todos". A lista inteira continua existindo
     porque é útil para conferir o preparo do dia — o que mudou é que ela deixou
     de ser a única opção. */
  var _aba=calcAbaAtual(study);
  var _lista=(study.tratamentos||[]).filter(function(t){
    return (_aba==='__todos' || !_aba) ? true : (t && t.id===_aba);
  });
  _lista.forEach(function(t){
    var _isWitness=!!t.testemunha;
    /* doseUnidadeDe, não _calcDoseUnit: o parser de texto devolve 'L/ha' para
       qualquer coisa sem unidade escrita, e era ele que reintroduzia o chute
       aqui dentro mesmo com o estudo declarando outra. O portão acima garante
       que, nesta altura, a unidade existe. */
    var dunit=doseUnidadeDe(study,t.dose), dval=_calcNum(t.dose);
    /* ppm é concentração, não dose por área: esta é a calculadora de CAMPO, e
       o motor dela não sabe o que fazer com ppm. Mesma saída da planilha. */
    if(dunit==='ppm') dunit=_calcDoseUnit(t.dose);
    /* O mesmo cuidado no volume do TRATAMENTO: texto com mais de um número não
       vira conta. O cartão daquele tratamento diz o que falta, e só ele. */
    var _tv=calcVolumeDoTratamento(t,volDef);
    if(_tv.ambiguo){
      /* Cabeçalho próprio: o `head` normal ainda não existe aqui, e ele depende
         justamente do volume que não temos. */
      html+='<div class="calc-card"><div class="calc-cardh"><span class="calc-tname">'+esc(t.id)+
        (t.produto?' · '+esc(t.produto):'')+'</span></div>'+
        '<div class="calc-terr">⚠ O volume de calda deste tratamento está escrito como "'+
        esc(String(t.volume))+'", com mais de um número que não coincide com o volume geral confirmado. '+
        'Confira o protocolo ou informe um único volume para este tratamento.</div></div>';
      return;
    }
    var vol=(_tv.valor>0)?_tv.valor:volDef;
    /* §7.2 — o método só entra no cartão quando os tratamentos DIVERGEM. Repetir
       "costal CO₂" em cinco cartões idênticos não informa nada; a diferença, sim. */
    var _met=(_metVariam && typeof tratMetodo==='function')?tratMetodo(study,(_calcSel||{}).qid,t):null;
    var head='<div class="calc-cardh"><span class="calc-tname">'+esc(t.id)+(t.produto?' · '+esc(t.produto):'')+(_isWitness?' <span style="color:var(--ag-warn,#fbbf24)">('+esc(papelControleCurto(t))+')</span>':'')+(_met?' <span class="calc-met">'+esc(APLIC_METODOS_CURTO[_met]||_met)+'</span>':'')+'</span><span style="font-size:10px;color:var(--gp-text-3,#9fb1a5)">'+esc(((typeof doseTextoDe==='function'&&t.dose?doseTextoDe(study,t.dose):t.dose)||'—')+(vol?(' · calda '+f(vol,0)+' L/ha'):''))+'</span></div>';
    var _temDosePos=String(t.dose==null?'':t.dose).split('+').some(function(p){ return _calcNum(p)>0; }) ||
      (Array.isArray(t.componentes)&&t.componentes.some(function(c){ return c&&Number(c.valor)>0; }));
    if(_isWitness && !_temDosePos){
      html+='<div class="calc-card">'+head+'<div class="calc-kv"><span>Preparo</span><b>não preparar</b><span>Produto / calda</span><b>0 / 0</b></div><div class="calc-warn" style="color:var(--gp-text-3,#7ca88a)">Testemunha sem aplicação: nenhuma calda é necessária.</div></div>';
      return;
    }
    /* Mistura: o tratamento pode ter N componentes ("Sankari + Silwet") e cada um
       com a SUA base — L/ha no produto, % v/v no adjuvante. E o que completa a
       calda pode ser óleo. Produto único cai no mesmo número de sempre. */
    /* A receita estruturada (item, lote, dose e unidade próprios) é a fonte
       principal. As strings continuam como compatibilidade para estudos antigos. */
    /* QUEM COMPLETA O COMPONENTE SEM UNIDADE É O ESTUDO. `doseUnidadeDe` lê a
       unidade do texto INTEIRO da dose, e num texto de mistura basta um vizinho
       escrever a sua para o componente que não escreveu nenhuma herdar aquela:
       em "1,5 L + 0,2", num estudo declarado em g/ha, o "0,2" virava 0,2 L/ha —
       mil vezes, e líquido no lugar de sólido. A auditoria da declaração já diz
       o contrário: "é ela que passa a completar toda dose escrita sem unidade". */
    /* Nome igual ao de um produto do cadastro: um produto só, como na memória (D2, 26/12). */
    var _nomeDeItem=false, _itensConhecidos=[];
    try{ if(t.produto&&String(t.produto).indexOf('+')>=0&&typeof itensLista==='function'&&typeof _itemChave==='function'){
      var _kN=_itemChave(t.produto);
      var _itensPlus=itensLista().filter(function(it){ return it&&it.nome&&String(it.nome).indexOf('+')>=0; });
      _nomeDeItem=!!_kN&&_itensPlus.some(function(it){ return _itemChave(it.nome)===_kN; });
      _itensConhecidos=_itensPlus.map(function(it){ return String(it.nome).trim(); }); } }catch(e){ _nomeDeItem=false; }
    var _fbUnidade=doseUnidadeDeclarada(study)||dunit;
    var mix=(Array.isArray(t.componentes)&&t.componentes.length&&BC.parseStructuredComponents)
      ? BC.parseStructuredComponents(t.componentes,_fbUnidade)
      : BC.parseComponents(t.produto, t.dose, _fbUnidade, {umProduto:!!(t.itemId||(t.loteRef&&t.loteRef.itemId)||_nomeDeItem),itensConhecidos:_itensConhecidos});
    var _compsCalc=mix.components||[];
    if(_isWitness && _compsCalc.length>1 && _compsCalc.some(function(c){ return c&&c.valor===0; }) && _compsCalc.some(function(c){ return c&&c.valor>0; })){
      _compsCalc=_compsCalc.filter(function(c){ return !(c&&c.valor===0&&!c.erro); });
      if(Array.isArray(mix.problems)) mix.problems=mix.problems.filter(function(p){ return !/^Dose "0(?:[.,]0+)?[^"]*" não é um número maior que zero\.$/.test(p); });
    }
    var res=null, err='';
    try{ res=BC.calculateMixture({components:_compsCalc, carrier:(t.veiculo||'Água'), sprayVolume:vol, plotLength:len, plotWidth:wid, numPlots:plots, numBottles:bottles, deadVolumeMl:dead, bottleCapacity:cap,
      minimumOperatingMl:typeof calcDroneMinimum==='function'?calcDroneMinimum(study,t):0}); }
    catch(e){ err=e.message||String(e); }
    html+='<div class="calc-card">'+head;
    /* Volume próprio do tratamento vence o campo geral: mudar o campo mudava o
       topo e não a receita, sem dizer por quê (testadores 26/12, B7). */
    if(_tv.valor>0 && volDef>0 && Math.abs(_tv.valor-volDef)>1e-9)
      html+='<div class="calc-warn" style="color:var(--text-2,#9fb1a5)">Calda deste tratamento: '+esc(String(_tv.valor).replace('.',','))+' L/ha, do cadastro. O volume de calda acima vale para tratamento sem volume próprio.</div>';
    if(err){ html+='<div class="calc-terr">⚠ '+esc(err)+'</div></div>'; return; }
    var droneResult=typeof calcDroneResult==='function'?calcDroneResult(study,t,null,res.sprayTotalMl):null;
    if(droneResult&&droneResult.minimumOperatingMl===null){
      html+='<div class="calc-warn">Confirme a carga mínima inicial em Configuração de voo e preparo. Informe 0 se o equipamento não exigir mínimo.</div>'+calcDroneSummaryHtml(droneResult)+'</div>';
      return;
    }

    var _bloqueado=!!((mix.problems||[]).length||!res.canPrepare);
    var _prepDetalhe=a(res.sprayPerPlotMl,'mL')+' por parcela × '+plots;
    if(dead>0) _prepDetalhe+=' + '+a(dead,'mL')+' de volume morto';
    if(res.minimumAdditionMl>0) _prepDetalhe+=' + '+a(res.minimumAdditionMl,'mL')+' para atingir a carga mínima';
    if(bottles>1) _prepDetalhe+=' · '+a(res.sprayPerBottleMl,'mL')+' em cada frasco';
    html+='<div class="calc-prep'+(_bloqueado?' bad':'')+'"><span>'+(_bloqueado?'NÃO PREPARE':droneResult&&!droneResult.canApply?'CALDA PLANEJADA':'PREPARAR')+'</span><b>'+a(res.sprayTotalMl,'mL')+'</b><small>'+esc(_prepDetalhe)+'</small></div>';
    if(droneResult) html+='<div class="calc-kv"><span>Aplicar nas parcelas</span><b>'+a(res.appliedMl,'mL')+'</b><span>Residual previsto</span><b>'+a(res.residualMl,'mL')+'</b></div>'+calcDroneSummaryHtml(droneResult);

    /* Receita de preparo: uma linha por componente + o veículo fechando o volume.
       É esta tabela que vai para a bancada, então ela vem antes dos agregados. */
    /* No essencial a tabela tem duas colunas: o que pôr e quanto. A dose escrita, a
       dose relida na outra unidade e o total são conferência, não execução. */
    /* A COLUNA DA DOSE EDITÁVEL PRECISA EXISTIR NA GRADE. No essencial a grade
       era de DUAS colunas e a linha com dose editável tinha TRÊS células: o "por
       frasco" — o único número que se veio ler — caía para uma segunda linha,
       embaixo do nome do componente e fora da coluna que o cabeçalho anuncia.
       Quem confere lê a coluna; um número fora dela é um número de outra coisa.
       O cabeçalho da coluna do meio fica VAZIO de propósito: a dose escrita não
       volta ao essencial (ela já está no protocolo), e o que há ali é um campo,
       que se explica sozinho — com o nome do componente ao lado e o rótulo de
       leitura no próprio input. */
    var _edCard=(!_calcFinalizado() && tratTemReceita(t));
    var _colDose=(_calcDetalhe||_edCard);
    var _gc=_calcDetalhe?'':(' style="grid-template-columns:minmax(0,1.6fr) '+(_edCard?'minmax(0,1fr) ':'')+'minmax(0,1fr)"');
    html+='<div class="calc-mix"><div class="calc-mixh"'+_gc+'><span>Componente</span>'+
      (_calcDetalhe?'<span>Dose</span>':(_edCard?'<span></span>':''))+'<span>Por frasco</span>'+(_calcDetalhe?'<span>Total</span>':'')+'</div>';
    res.components.forEach(function(c){
      /* A dose escrita e a mesma dose lida do outro jeito. % só vira quantidade
         depois do volume — e é aí que 3 L/ha e 150 L/ha se separam 50×. */
      var eq='';
      if(c.unidade==='%') eq=a(c.perHa,c.unit)+'/ha';
      else if(c.pctCalda!=null) eq=f(c.pctCalda,3)+' %';
      /* A DOSE SE EDITA AQUI. Antes era preciso fechar a calculadora, abrir o
         editor do protocolo, rolar por delineamento, repetições e método, achar o
         tratamento na lista inteira aberta, corrigir e voltar — para mudar um
         número. Agora o campo é a própria linha da receita, e a quantidade ao
         lado se refaz na hora.
         Só em receita ESTRUTURADA e estudo não finalizado: em texto livre não há
         a qual componente atribuir a edição, e num estudo assinado não se edita. */
      var _ed=(!_calcFinalizado() && c.id && tratTemReceita(t));
      var _doseCel;
      if(_ed){
        _doseCel='<span class="calc-edit"><input type="text" inputmode="decimal" class="calc-inpi" '+
          'aria-label="Dose de '+esc(c.nome)+'" value="'+esc(String(c.dose).replace('.',','))+'" '+
          'onchange="calcCompEditar(\''+_jsArg(t.id)+'\',\''+_jsArg(c.id)+'\',\'valor\',this.value)">'+
          '<select class="calc-seli" aria-label="Unidade de '+esc(c.nome)+'" '+
          'onchange="calcCompEditar(\''+_jsArg(t.id)+'\',\''+_jsArg(c.id)+'\',\'unidade\',this.value)">'+
          _seCompUnidadeOptions(c.unidade)+'</select>'+
          /* A leitura dupla (1,5 L/ha ≡ 1 %) SÓ na conferência. No essencial ela
             confunde — "1,5" e "1" colidem, e foi isso que levantou a dúvida do
             autor numa folha real. A regra do modo essencial vale também aqui. */
          ((_calcDetalhe&&eq)?'<i class="calc-eq">'+eq+'</i>':'')+'</span>';
      }else{
        _doseCel='<span>'+f(c.dose,c.unidade==='%'?6:3)+' '+esc(BC.doseUnitLabel?BC.doseUnitLabel(c.unidade):c.unidade)+
          (eq?'<i class="calc-eq">'+eq+'</i>':'')+'</span>';
      }
      /* No modo essencial a dose aparece quando é editável: sem ela a linha vira
         um número sem o "de quê". A célula existe em TODA linha da tabela quando
         a coluna existe — uma linha com uma célula a menos empurra o resto para
         fora da coluna, que é o defeito que esta grade veio corrigir. */
      html+='<div class="calc-mixr'+(_ed?' ed':'')+'"'+_gc+'><span>'+esc(c.nome)+'</span>'+
        (_colDose?((_ed||_calcDetalhe)?_doseCel:'<span></span>'):'')+
        '<b>'+a(c.perBottle,c.unit)+'</b>'+
        (_calcDetalhe?('<b>'+a(c.total,c.unit)+'</b>'):'')+'</div>';
    });
    /* q.s.p. evita o erro operacional de medir o veículo como se volumes de
       formulações fossem perfeitamente aditivos: os itens entram primeiro e o
       veículo completa o volume FINAL marcado. */
    /* O que foi DECLARADO e ficou sem dose entra aqui, com nome inteiro e sem
       quantidade nenhuma. Antes ele simplesmente não existia nesta tabela: o
       tratamento dizia "A + B", a receita da bancada dizia "A", e nada na tela
       ligava uma coisa à outra. Some o produto, fica a metade — e quem lê
       prepara a metade achando que preparou tudo. */
    (mix.semDose||[]).forEach(function(nome){
      html+='<div class="calc-mixr falta"'+_gc+'><span>'+esc(nome)+'</span>'+
        (_calcDetalhe?'<span>sem dose</span>':(_edCard?'<span></span>':''))+'<b>não entra</b>'+
        (_calcDetalhe?'<b>—</b>':'')+'</div>';
    });
    html+='<div class="calc-mixr carrier"'+_gc+'><span>Completar com '+esc(res.carrier.nome)+' até</span>'+
      (_calcDetalhe?'<span>q.s.p.</span>':(_edCard?'<span></span>':''))+'<b>'+a(res.sprayPerBottleMl,'mL')+'</b>'+
      (_calcDetalhe?('<b>'+a(res.sprayTotalMl,'mL')+'</b>'):'')+'</div>';
    html+='</div>';

    html+='<div class="calc-kv">'+
      (_calcDetalhe?('<span>Calda / parcela</span><b>'+a(res.sprayPerPlotMl,'mL')+'</b>'):'')+
      '<span>Calda total</span><b>'+a(res.sprayTotalMl,'mL')+'</b>'+
      (_calcDetalhe?('<span>Concentração</span><b>'+res.components.map(function(c){return f(c.concentration)+' '+c.concentrationUnit;}).join(' · ')+'</b>'):'')+
      '<span>Calda / frasco</span><b>'+a(res.sprayPerBottleMl,'mL')+'</b>'+
      (_calcDetalhe?('<span>Líquidos na calda</span><b>'+a(res.liquidTotalMl,'mL')+' · '+f(res.liquidFractionPct,2)+'%</b>'):'')+
    '</div>';
    /* Nada de erro silencioso: se produto e dose não casam, isso aparece. */
    mix.problems.forEach(function(p){ html+='<div class="calc-terr calc-warn">⚠ '+esc(p)+'</div>'; });
    (res.warnings||[]).forEach(function(w){ html+='<div class="'+(!res.liquidFits?'calc-terr':'calc-warn')+'">⚠ '+esc(w)+'</div>'; });
    if(cap>0 && !res.bottleCapacityOk) html+='<div class="calc-terr">⚠ Calda total não cabe em '+bottles+' '+_nP(bottles,'frasco','frascos')+' de '+f(cap,2)+' L — use no mínimo '+res.minBottles+' '+_nP(res.minBottles,'frasco','frascos')+' ou aumente a capacidade.</div>';
    html+='</div>';
  });
  box.innerHTML=html||'<div class="calc-empty">—</div>';
  try{ _calcBarraSync(); }catch(e){}
  try{ _calcMemSync(); }catch(e){}
}
function _calcCopy(){
  /* Deriva da memória em vez de recalcular. Antes este laço era uma segunda
     implementação do mesmo cálculo, livre para divergir da tela. */
  var study=_calcStudy(); if(!study) return;
  var txt=calcMemoriaTexto(calcMemoria(study, _calcConfigAtual()));
  if(!txt){ if(typeof _stxToast==='function') _stxToast('Nada a copiar.'); return; }
  if(typeof _stxCopy==='function'){ _stxCopy(txt).then(function(ok){ if(typeof _stxToast==='function') _stxToast(ok?'✓ Copiado':'Não foi possível copiar'); }); }
  else { try{ navigator.clipboard.writeText(txt); alert('Copiado.'); }catch(e){ alert(txt); } }
}


/* ===================== MÉTODO DE APLICAÇÃO (roadmap §7.2) =========================
   Até aqui o método era uma frase solta no protocolo ("Pulverizador costal a CO2")
   que só a seção de barra lia. Um estudo que aplica T1 e T2 de drone e T3 de trator
   não tinha como dizer isso — e o cálculo de todos saía como se fossem a mesma
   máquina.

   Duas regras governam este catálogo:

   1. CATEGORIA. Bancada e campo não compartilham método. Numa quadra de laboratório
      o único método é a Torre de Potter; numa quadra de campo a Potter não existe.
      Oferecer sider numa bancada é o mesmo erro que oferecer BBCH num ensaio de
      placa — é a §7-bis vista do outro lado.

   2. DIVERGÊNCIA É QUE É INFORMAÇÃO. Enquanto todos os tratamentos usam o método do
      estudo, o método não vira tinta em lugar nenhum: repetir cinco vezes o mesmo
      rótulo não informa nada. Quando um tratamento diverge, TODOS passam a mostrar o
      seu, porque aí a diferença é o dado. É a mesma regra que o campo de volume da
      calculadora já seguia (volsVariam), levada ao método. ============================ */

var APLIC_METODOS={
  tractor:'Trator — sider',
  co2:'Costal pressurizado a CO₂',
  drone:'Drone',
  atomizer:'Atomizador costal motorizado',
  lab:'Torre de Potter — bancada',
  /* Arena: grânulo (isca, pellet) colocado à mão no pote. A dose oficial segue
     em kg/ha; ArenaCore traduz para mg e nº de pellets por pote. */
  granulado:'Grânulos à mão — arena'
};
/* Rótulo curto, para caber no cartão do tratamento sem empurrar o resto. */
var APLIC_METODOS_CURTO={tractor:'sider', co2:'costal CO₂', drone:'drone', atomizer:'atomizador', lab:'Potter', granulado:'grânulos'};

/* A regra de categoria, num lugar só. */
/* A ORDEM importa: o primeiro da lista é o que vale quando ninguém declarou nada, e
   nesta operação o padrão é o SIDER. Consequência a conhecer: no sider não se coleta
   bico a bico, então um estudo sem protocolo nasce com a leitura de barra inteira e
   sem a matriz por bico. É correto — quem usa costal declara o costal, e aí a matriz
   aparece. O que não pode é o app escolher a máquina errada e calcular calado. */
function aplicMetodosDe(qid){
  return (typeof isQuadraLab==='function' && isQuadraLab(qid)) ? ['lab','granulado'] : ['tractor','co2','drone','atomizer'];
}
function aplicMetodoValido(qid, m){ return aplicMetodosDe(qid).indexOf(m)>=0; }

/* O que a planilha escreveu por extenso -> chave do método. Devolve null quando não
   dá para dizer: chutar aqui faria um estudo de drone ser calculado como barra. */
function aplicMetodoDoTexto(txt){
  var s=String(txt||'').toLowerCase();
  if(!s.trim()) return null;
  if(/drone|agras|vant|aeronave/.test(s))    return 'drone';
  if(/potter|torre|bancada|laborat/.test(s)) return 'lab';
  if(/atomizad/.test(s))                     return 'atomizer';
  /* CO2 antes de sider: "costal CO2 sobre o sider" é costal. */
  if(/co\s*2|co₂|costal|pressuriz/.test(s))  return 'co2';
  if(/sider|trator|tratoriz|barra/.test(s))  return 'tractor';
  return null;
}

/* Método do ESTUDO. Ordem: o que foi declarado > o que o protocolo escreveu > o
   primeiro válido da categoria. A quadra de laboratório não negocia: é Potter. */
function studyMetodo(study, qid){
  if(typeof isQuadraLab==='function' && isQuadraLab(qid)) return (study&&study.metodoAplicacao==='granulado')?'granulado':'lab';
  if(study && aplicMetodoValido(qid, study.metodoAplicacao)) return study.metodoAplicacao;
  var doProto=aplicMetodoDoTexto((study&&study.protocolo&&study.protocolo.equipamento)||'');
  if(doProto && aplicMetodoValido(qid, doProto)) return doProto;
  return aplicMetodosDe(qid)[0];
}

/* Método de UM tratamento. O override só vale se tiver sido declarado — ligar a chave
   "métodos diferentes por tratamento" é a declaração. Sem ela, um método guardado numa
   edição anterior não pode voltar a valer sozinho. */
function tratMetodo(study, qid, t){
  var padrao=studyMetodo(study, qid);
  if(!study || !study.metodoPorTratamento) return padrao;
  var m=t&&t.aplicacao&&t.aplicacao.metodo;
  return aplicMetodoValido(qid, m)?m:padrao;
}

/* Os tratamentos divergem entre si? É esta pergunta, e não a chave ligada, que decide
   se o método aparece na tela. Quem ligou a chave e deixou tudo igual não ganha cinco
   rótulos repetidos. */
function studyMetodosVariam(study, qid){
  if(!study || !study.metodoPorTratamento) return false;
  var vistos={}, n=0;
  (study.tratamentos||[]).forEach(function(t){
    if(typeof _tratSemAplicacao==='function'&&_tratSemAplicacao(t)) return;
    var m=tratMetodo(study, qid, t);
    if(!vistos[m]){ vistos[m]=1; n++; }
  });
  return n>1;
}
/* Testemunha sem dose não é pulverizada: não tem método a mostrar. */
/* Partes de uma mistura "A + B": o "+" dentro de parênteses é a composição de
   UM produto ("Padrão (protioconazol + trifloxistrobina)"), não mistura. */
function _partesMistura(txt){
  if(typeof BioCalculoCampo!=='undefined'&&BioCalculoCampo.partesMistura) return BioCalculoCampo.partesMistura(txt);
  return String(txt==null?'':txt).split(/\s*\+\s*/).map(function(x){ return x.trim(); }).filter(Boolean);
}
function _tratSemAplicacao(t){
  if(!t || !t.testemunha) return false;
  if(Array.isArray(t.componentes) && t.componentes.length) return false;
  var temPos=String(t.dose==null?'':t.dose).split('+').some(function(p){
    var n=(typeof _calcNum==='function')?_calcNum(p):parseFloat(String(p).replace(',','.'));
    return n>0;
  });
  return !temPos;
}
/* Os métodos que o estudo de fato usa, na ordem do catálogo: "Drone + Costal
   pressurizado a CO₂". Vazio quando não há métodos por tratamento. */
function studyMetodosUsados(study, qid){
  if(!study || !study.metodoPorTratamento) return [];
  var vistos={};
  (study.tratamentos||[]).forEach(function(t){ if(!(typeof _tratSemAplicacao==='function'&&_tratSemAplicacao(t))) vistos[tratMetodo(study, qid, t)]=1; });
  return aplicMetodosDe(qid).filter(function(m){ return vistos[m]; });
}
