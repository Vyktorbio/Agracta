/* Interface de conhecimento. Consome o acervo já autenticado do Agracta.
 * Nenhuma leitura deste arquivo normaliza, salva ou migra um estudo.
 */
/* Unidade escrita no nome da variável manda: "Percevejos/pano (nº)" é nº, não
   "contagem" ("2,8 contagem" no dossiê). Escala fica fora: em modo índice o valor
   guardado é o McKinney em %, e "(0–9)" é a faixa das notas, não a unidade do
   resultado. Estudo grande, uso 5. */
function _unNome(v,tipo){
  /* Razão n/N é guardada em %: "(n/N)" no nome diz como se lê, não a unidade. */
  if(tipo==='escala'||tipo==='razao') return '';
  var m=/\(([^()]{1,14})\)\s*$/.exec(String(v||'')); if(!m) return '';
  var u=m[1].trim();
  return /^\d/.test(u)?'':u;
}
(function(w){
  'use strict';
  var C=w.ConhecimentoCore, view=viewLimpa(), acervo=null, ultimoFoco=null;
  /* A aba Estudos tem filtro proprio de situacao: ele sobrevive a troca de
     aba e a ida-e-volta para a ficha, senao quem abre um estudo finalizado
     volta para a lista e nao o encontra mais. */
  function viewLimpa(){return {aba:'estudos',busca:'',filtro:{},selecionado:'',estudo:'',estadoEstudo:'todos',fEstudo:{ordem:'recente'}};}
  function e(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  /* casas: 3 por padrão; médias e DP com 2, porcentagens de controle com 1 (a exportação leva o valor inteiro) */
  function n(x,d){return x==null?'—':Number(Number(x).toPrecision(12)).toLocaleString('pt-BR',{maximumFractionDigits:(d==null?3:d)});}
  function dataBR(x){return /^\d{4}-\d{2}-\d{2}$/.test(String(x))?x.slice(8,10)+'/'+x.slice(5,7)+'/'+x.slice(0,4):e(x||'Sem data');}
  function lista(x){return C.lista(x);}
  function dinheiro(x){return x==null?'Sem preço':Number(x).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});}
  /* "Atualizado há" conta o que a pessoa fez no estudo — avaliação salva,
     aplicação registrada, edição — e não só a edição do cadastro (_ts). */
  function ultimaMudanca(st){var m=Number(st._ts)||0;lista(st.audit).forEach(function(a){var t=Number(a&&a.ts)||Date.parse(a&&a.iso||'')||0;if(t>m)m=t;});
    lista(st.avaliacoes).concat(lista(st.aplicacoes)).forEach(function(a){if(!a)return;[a._ts,a.salvoEm,a.atualizadoEm,a.carimbo&&a.carimbo.ts,a.carimbo&&a.carimbo.em].forEach(function(x){var t=typeof x==='number'?x:Date.parse(x||'')||0;if(t>m)m=t;});});
    return m||st._ts;}
  function isoTimestamp(x){var d=new Date(x);return x&&Number.isFinite(d.getTime())?d.toISOString():'';}
  function item(id,ctx){var its=ctx?ctx.itens:w.ITENS,del=ctx?ctx._deletedItens:w._delItens;return id&&its&&!(del||{})[id]?its[id]||null:null;}
  function itemParaSigilo(id,ctx){var its=ctx?ctx.itens:w.ITENS;return id&&its?its[id]||null:null;}
  function msg(t){var b=document.getElementById('conhecimentoAviso');if(b)b.textContent=t;else if(w._stxToast)w._stxToast(t);}
  function metodo(st,qid,t){
    var m=st.metodoAplicacao;
    if(st.metodoPorTratamento&&t&&t.aplicacao&&t.aplicacao.metodo)m=t.aplicacao.metodo;
    if(!m&&st.protocolo&&st.protocolo.equipamento)m=st.protocolo.equipamento;
    /* Bancada: "Laboratório" não diz como o produto chegou ao organismo. */
    if(typeof w.isQuadraLab==='function'&&w.isQuadraLab(qid)&&typeof w.bioensaioMetodo==='function'){
      var bm=''; try{ bm=w.bioensaioMetodo(st,qid); }catch(_e){}
      if(bm==='placa') return 'Meio envenenado';
      if(bm==='potter') return 'Torre de Potter';
      if(bm==='granulado') return 'Grânulos';
    }
    return ({tractor:'Trator / sider',co2:'Costal CO₂',drone:'Drone',atomizer:'Atomizador',lab:'Laboratório'})[m]||m||'Não informado';
  }
  function identidades(t,qid,sid,ctx){
    var ps=[],nomes=[],cs=lista(t.componentes),base=item(t.itemId,ctx)||((itemParaSigilo(t.itemId,ctx)||{}).codigoCego?itemParaSigilo(t.itemId,ctx):null);
    /* Testemunha sem produto não é produto: aparecia em Resultados > Produtos
       como "Testemunha" e "Testemunha sem aplicação". O controle positivo
       (padrão) tem produto e segue indexado. */
    if(!base&&!cs.length&&t.papelControle!=='positivo'&&(t.testemunha===true||/^testemunha\b/i.test(String(t.produto||'').trim())))
      return {ids:[],nome:String(t.produto||'').trim()||'Testemunha'};
    if(base&&base.codigoCego)return {ids:[{key:'item:'+base.id,nome:base.codigoCego,tipo:'produto',identificado:true}],nome:base.codigoCego};
    if(!cs.length)cs=[{itemId:t.itemId,nome:t.produto,ia:t.ia||t.ingredienteAtivo}];
    var itsObj=(ctx?ctx.itens:w.ITENS)||{}, vinculosSemComp=[];
    Object.keys(itsObj).forEach(function(id){
      var cand=item(id,ctx)||((itemParaSigilo(id,ctx)||{}).codigoCego?itemParaSigilo(id,ctx):null);
      if(!cand)return;
      if(lista(cand.vinculosHistoricos).some(function(v){return v&&v.qid===qid&&v.estudoId===sid&&v.tratamentoId===t.id&&!(v.componenteId||'');})){
        vinculosSemComp.push(cand);
      }
    });
    var cegosSemComp=vinculosSemComp.filter(function(x){return !!x.codigoCego;});
    var usadosSemComp=new Set();
    var resComps=cs.map(function(c){
      if(!c)return null;
      var it=item(c.itemId,ctx);
      if(!it&&c.itemId){ var ciDel=itemParaSigilo(c.itemId,ctx); if(ciDel&&ciDel.codigoCego)it=ciDel; }
      if(!it&&(c.id||cs.length===1))Object.keys(itsObj).some(function(id){
        var cand=item(id,ctx)||((itemParaSigilo(id,ctx)||{}).codigoCego?itemParaSigilo(id,ctx):null);
        if(!cand)return false;
        var vinculo=lista(cand.vinculosHistoricos).some(function(v){return v&&v.qid===qid&&v.estudoId===sid&&v.tratamentoId===t.id&&(v.componenteId||'')===(c.id||'');});
        if(vinculo)it=cand;return vinculo;
      });
      if(!it&&cs.length>1&&!c.id&&vinculosSemComp.length){
        var cn=C.normal(c.nome||''), cia=C.normal(c.ia||'');
        var matched=vinculosSemComp.find(function(cand){
          var inome=C.normal(cand.nome||''), iat=C.normal(cand.ativos||'');
          return (cn&&inome&&(inome===cn||inome.indexOf(cn)>=0||cn.indexOf(inome)>=0))||(cia&&iat&&iat.indexOf(cia)>=0);
        });
        if(matched){ it=matched; usadosSemComp.add(matched.id); }
      }
      return {c:c,it:it};
    });
    var cegoSemMatch=cegosSemComp.filter(function(x){return !usadosSemComp.has(x.id);});
    resComps.forEach(function(rc){
      if(!rc)return;
      var c=rc.c,it=rc.it;
      /* Fail-closed: mistura sem c.id com vínculo cego sem correspondência nominal
         não expõe nome nem ativo de componente não identificado. */
      if(!it&&cs.length>1&&!c.id&&cegoSemMatch.length){ it=cegoSemMatch[0]; }
      var nome=it?(it.codigoCego||it.nome):c.nome;
      if(!nome)return;
      if(nomes.indexOf(nome)<0)nomes.push(nome);
      ps.push({key:it?'item:'+it.id:'texto:'+C.normal(nome),nome:nome,tipo:'produto',identificado:!!it});
      // Cegamento acompanha a projeção: nem busca nem exportação levam o ativo.
      if(it&&it.codigoCego)return;
      var fonte=(it&&it.ativos)||c.ia||(!lista(t.componentes).length&&(t.ia||t.ingredienteAtivo))||'';
      if(fonte&&w.DoseCore&&w.DoseCore.ativosDe){
        w.DoseCore.ativosDe(fonte).forEach(function(a){
          var traduz=w.AtivosEN&&w.AtivosEN.emIngles?w.AtivosEN.emIngles(a.ia):null;
          var ativo=traduz&&traduz.traduzido?traduz.nome:a.ia;
          if(ativo)ps.push({key:'ativo:'+C.normal(ativo),nome:a.ia,tipo:'ativo',identificado:!!(traduz&&traduz.traduzido)});
        });
      }
    });
    // Um componente pode repetir o mesmo ativo numa mistura: indexa uma vez.
    var seen=new Set();ps=ps.filter(function(p){if(seen.has(p.key))return false;seen.add(p.key);return true;});
    return {ids:ps,nome:nomes.join(' + ')||(base&&base.codigoCego)||(cegoSemMatch[0]&&cegoSemMatch[0].codigoCego)||t.produto||'Sem produto'};
  }
  function clima(c){
    if(!c)return null;
    return {fonte:c.fonte||'Não informada',data:c.data||'',hora:c.hora||'',temp:C.numero(c.temp),ur:C.numero(c.umidade),vento:C.numero(c.vento),chuva:C.numero(c.chuva),vpd:C.numero(c.vpd),histor:!!c.histor,instante:!!c.instante,defasagem_s:C.numero(c.defasagem_s)};
  }
  function projetar(qid,st,q,ctx){
    var qlocal=ctx?ctx.qlocal:w.QLOCAL,locais=ctx?ctx.locais:w.LOCAIS;
    var lid=qlocal&&qlocal[qid],loc=lid&&locais&&locais[lid],p=st.protocolo||{};
    var lab=q.tipo==='lab';
    var out={key:C.chave(qid,st.id),qid:qid,sid:st.id,codigo:st.codigo||st.nome||st.id,
      cultura:st.cultura||q.cultura||'',alvo:st.alvo||p.alvo||'',tipoEstudo:st.tipoEstudo||'',
      local:loc&&loc.nome||'Sem local',quadra:typeof w.quadraNome==='function'?w.quadraNome(qid):qid,
      ambiente:lab?'laboratorio':'campo',labTipo:lab?String(st.tipoEstudo||''):'',amostras:Array.isArray(st.amostras)?st.amostras.length:0,inicio:st.dataInicio||'',finalizado:!!(st.finalizacao&&st.finalizacao.em),
      finalizadoEm:(st.finalizacao&&st.finalizacao.em)||'',finalizadoPor:(st.finalizacao&&(st.finalizacao.nome||st.finalizacao.por))||'',
      desenho:st.desenho==='faixas'?'Faixas / unidades registradas':st.desenho==='dbc'?'Blocos ao acaso':st.desenho==='dic'?'Inteiramente casualizado':st.desenho==='dql'?'Quadrado latino':st.desenho==='subdividida'?'Parcelas subdivididas':'Não informado',metodo:metodo(st,qid),
      tratamentos:[],resultados:[],aplicacoes:[],consumos:[],integracoes:st.integracoes||null,
      repeticoes:Math.max(1,parseInt(st.numRepeticoes,10)||1),avaliacoes:[],
      solo:q.solo||null,atualizadoEm:isoTimestamp(ultimaMudanca(st))};
    lista(st.tratamentos).forEach(function(t){if(!t)return;var ids=identidades(t,qid,st.id,ctx);
      out.tratamentos.push({id:t.id,produto:ids.nome,identidades:ids.ids,dose:((typeof w.doseTextoDe==='function'?w.doseTextoDe(st,t.dose):t.dose)||''),metodo:((typeof w._tratSemAplicacao==='function'&&w._tratSemAplicacao(t))?'—':metodo(st,qid,t)),testemunha:(t.papelControle==='positivo'||t.papelControle==='sem_alvo')?false:(t.testemunha===true||(!lista(st.tratamentos).some(function(x){return x&&x.testemunha;})&&st.testemunha===t.id))});
    });
    /* A base do % de controle é a mesma do resto do app (studyTestemunha): o
       controle positivo e a referência sem alvo não servem de base quando há
       testemunha de verdade. Antes o dossiê podia calcular o Abbott contra o
       padrão enquanto os cartões e as exportações usavam a testemunha. */
    var _baseId=(typeof w.studyTestemunha==='function')?(function(){ try{ return w.studyTestemunha(st); }catch(e){ return null; } })():null;
    var test=(_baseId&&out.tratamentos.find(function(t){return t.id===_baseId;}))||out.tratamentos.find(function(t){return t.testemunha&&t.id===st.testemunha;})||out.tratamentos.find(function(t){return t.testemunha;});
    var reps=Math.max(1,parseInt(st.numRepeticoes,10)||1);
    lista(st.avaliacoes).forEach(function(av,ai){
      if(!av||typeof av!=='object')return;
      var sums={};
      out.tratamentos.forEach(function(t){sums[t.id]={};lista(av.variaveis).forEach(function(v){
        var xs=[];for(var rep=1;rep<=reps;rep++){
          var row={key:String(t.id)+'R'+rep,tratId:t.id,rep:rep};
          xs.push(typeof w._avNota==='function'?w._avNota(av,row,v,st):((av.notas||{})[row.key]||{})[v]);
        }
        sums[t.id][v]=C.resumo(xs);
      });});
      var progresso=w.AvaliacaoCore.avaliacao(st,av);
      out.avaliacoes.push({id:av.id||'av-'+ai,data:av.data||'',lancada:progresso.started>0,
        completa:progresso.complete,progresso:progresso,variaveis:lista(av.variaveis).length});
    lista(av.variaveis).forEach(function(v){out.tratamentos.forEach(function(t){
        var s=sums[t.id][v];if(!s.n)return;
        var cfg=(av.varcfg||{})[v]||{},tipo=(av.tipos||{})[v]||'pct',sentido=cfg.sentido==='maior'?'maior':'menor';
        var testVar=cfg.referencia?out.tratamentos.find(function(t){return t.id===cfg.referencia;}):test;
        var ref=testVar&&sums[testVar.id]&&sums[testVar.id][v],ctrl=null,met=null;
        /* a mesma fórmula da tela: Henderson & Tilton com contagem prévia, nada na
           própria prévia, Abbott nos demais (ver _avMetodoEficacia no app.js) */
        try{ if(typeof w._avMetodoEficacia==='function') met=w._avMetodoEficacia(st,av,v); }catch(e){ met=null; }
        if(testVar&&t.id!==testVar.id&&ref&&ref.n){
          if(met&&typeof w._avEficacia==='function') ctrl=w._avEficacia(st,av,v,t.id,ref.media,s.media,met);
          else if(typeof w._pctCtrl==='function') ctrl=w._pctCtrl(ref.media,s.media,sentido,tipo);
        }
        var m=av.momento,momento=m&&C.numero(m.valor)!==null&&['HAT','DAT'].indexOf(m.unidade)>=0?n(C.numero(m.valor))+' '+m.unidade:'';
        /* Rótulo da tela ("7 DAA (APL 2)"): o dossiê dizia "7 DAT" e "14 DAA"
           para a mesma avaliação, sem dizer a aplicação (rodada 5.9.9, N6). */
        var _rotMom='';try{if(typeof w.avRotuloMomento==='function'){_rotMom=String(w.avRotuloMomento(st,av)||'');if(!/\d+\s*(?:DAA|DAT|HAT)/.test(_rotMom))_rotMom='';}}catch(x){_rotMom='';}
        /* Sem momento declarado, o DAA pela 1ª aplicação feita, como no topo do dossiê (rodada 22/12: "momento não declarado" em avaliação de 14 DAA). */
        var _daa=null;try{var _b='';(Array.isArray(st.aplicacoes)?st.aplicacoes:[]).forEach(function(x){var d=String(x&&x.data||'').slice(0,10);if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&(!_b||d<_b))_b=d;});var _q=String(av.data||'').slice(0,10);if(_b&&/^\d{4}-\d{2}-\d{2}$/.test(_q)&&_q>=_b)_daa=Math.round((Date.parse(_q+'T00:00:00Z')-Date.parse(_b+'T00:00:00Z'))/864e5);}catch(e){_daa=null;}
        out.resultados.push(Object.assign({},s,{avaliacao:av.id||'av-'+ai,tratamento:t.id,variavel:v,tipo:tipo,
          unidade:cfg.unidade||_unNome(v,tipo)||(tipo==='escala'&&cfg.escalaModo==='nota'?'nota':(['pct','razao','escala'].indexOf(tipo)>=0?'%':'')),sentido:sentido,controle:ctrl,eficacia:met?met.metodo:'',discoMm:(met&&met.metodo==='inibicao')?(function(){try{return Number(w.BioensaioCore.protocolo(st,'placa').discoMm)||0;}catch(e){return 0;}})():undefined,testemunha:!!(testVar&&t.id===testVar.id),
          momento:momento,daa:_daa,rotuloMomento:_rotMom,data:av.data||'',hora:av.hora||'',clima:clima(av.carimbo&&av.carimbo.clima),ndvi:av.carimbo&&av.carimbo.ndvi||null}));
      });});
    });
    lista(st.aplicacoes).forEach(function(a,ai){
      var car=a.carimbo||{},ini=a.inicio||{};
      /* As condições digitadas na folha (sem rede, a única medição que há) valem
         quando o carimbo do ▶ não trouxe clima. Antes o dossiê dizia "Sem valores
         · Não informada" com temperatura, UR e vento registrados. */
      var cond=a.condicoes||null,cIni=clima(ini.clima||car.clima),temC=function(c){return !!(c&&(c.temp!=null||c.ur!=null||c.vento!=null));};
      /* Rodada 5.9.9 (F1): temperatura, UR ou vento digitados pela pessoa são a
         medição da aplicação e valem sobre o modelo e a estação. O dossiê
         mostrava 22,7 °C do modelo com 26 °C medidos e gravados na trilha. O
         automático fica ao lado, identificado como referência. */
      var manual=!!cond&&['temp','umidade','vento'].some(function(k){return cond[k]!=null&&cond[k]!==''&&(!cond.fonte||!cond.fonte[k]||cond.fonte[k]==='manual');});
      if(manual){
        var auto=temC(cIni)?cIni:null;
        cIni=clima({fonte:'Medição manual',data:a.data||'',hora:a.hora||ini.hora||'',temp:cond.temp,umidade:cond.umidade,vento:cond.vento});
        if(auto)cIni.referencia=auto;
      }
      else if(!temC(cIni)&&cond&&(cond.temp!=null||cond.umidade!=null||cond.vento!=null)){
        var fs=cond.fonte||{},rot={estacao:'Estação',modelo:'Modelo meteorológico',manual:'Medição manual',anterior:'Da aplicação anterior',protocolo:'Do protocolo'};
        var f=fs.temp||fs.umidade||fs.vento||'manual';
        cIni=clima({fonte:rot[f]||f,temp:cond.temp,umidade:cond.umidade,vento:cond.vento});
      }
      var exe=null;if(cond){var ceu={limpo:'céu limpo',poucas:'poucas nuvens',parcial:'parcialmente nublado',nublado:'nublado',garoa:'garoa'};exe=[cond.ventoDir?'vento de '+cond.ventoDir:'',cond.ceu?(ceu[cond.ceu]||cond.ceu):'',cond.aplicador?'aplicador: '+cond.aplicador:'',cond.equipamento?'equipamento: '+cond.equipamento:'',cond.bicos?'bicos: '+cond.bicos:'',cond.pressao?'pressão: '+cond.pressao:''].filter(Boolean).join(' · ')||null;}
      out.aplicacoes.push({id:a.id||'ap-'+ai,data:a.data||'',hora:a.hora||ini.hora||'',clima:cIni,execucao:exe,ndvi:car.ndvi||null,pos:a.pos||null});
      lista(a.consumos).forEach(function(c,ci){
        var it=item(c.itemId,ctx),itSig=it||itemParaSigilo(c.itemId,ctx),cego=!!(itSig&&itSig.codigoCego);
        var lt=it&&lista(it.lotes).find(function(l){return l.id===c.loteId;});
        out.consumos.push({id:JSON.stringify([a.id||ai,c.eventoId||c.id||ci]),aplicacao:a.id||'',data:a.data||'',tratamento:c.tratamentoId||'',
          descricao:cego?itSig.codigoCego:(it?it.nome:(c.nome||c.produto||'Produto')),
          lote:cego?((lt&&lt.codigoCego)?lt.codigoCego:''):(lt&&lt.codigo||c.loteCodigo||''),
          quantidade:C.numero(c.quantidade),unidade:c.unidade||'',origem:c.origem==='derivada'?'Baixa derivada do preparo':'Baixa registrada'});
      });
    });
    return out;
  }
  function construir(){
    var todos=[];
    Object.keys(w.data||{}).forEach(function(qid){var q=w.data[qid];if(qid==='__config'||!q)return;
      lista(q.estudos).forEach(function(st){if(st&&st.id)todos.push(projetar(qid,st,q));});
    });
    acervo=C.construir(todos);return acervo;
  }
  function achar(key){return lista((acervo||construir()).estudos).find(function(s){return s.key===key;});}
  function abrir(op){
    if(document.documentElement.classList.contains('pre-auth'))return;
    construir();ultimoFoco=document.activeElement;
    view=viewLimpa();
    if(typeof op==='string'){view.selecionado='item:'+op;}
    else if(op){view.busca=op.busca||'';if(op.qid&&op.sid)view.estudo=C.chave(op.qid,op.sid);if(op.aba)view.aba=op.aba;}
    var ov=document.getElementById('conhecimentoOvl');
    if(!ov){ov=document.createElement('div');ov.id='conhecimentoOvl';ov.className='con-overlay';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Análise de resultados');document.body.appendChild(ov);}
    try{if(typeof w.closeToday==='function')w.closeToday();}catch(_){}
    ov.hidden=false;pintar();var b=ov.querySelector('[data-con="fechar"]');if(b)b.focus();
  }
  function fechar(){var ov=document.getElementById('conhecimentoOvl');if(ov)ov.hidden=true;if(ultimoFoco&&ultimoFoco.isConnected)ultimoFoco.focus();}
  function bot(acao,label,attrs,cls){return '<button type="button" class="con-btn '+(cls||'')+'" data-con="'+acao+'" '+(attrs||'')+'>'+label+'</button>';}
  function vazio(t){return '<p class="con-empty">'+e(t)+'</p>';}
  function filtros(estudos){
    function select(key,label,vs){var seen=Array.from(new Set(vs.filter(Boolean))).sort(function(a,b){return a.localeCompare(b,'pt-BR');});
      return '<label>'+label+'<select data-con-filtro="'+key+'"><option value="">Todos</option>'+seen.map(function(v){return '<option value="'+e(v)+'"'+(view.filtro[key]===v?' selected':'')+'>'+e(v)+'</option>';}).join('')+'</select></label>';}
    return '<div class="con-filtros">'+select('cultura','Cultura',estudos.map(function(s){return s.cultura;}))+
      select('local','Local',estudos.map(function(s){return s.local;}))+
      '<label>Ambiente<select data-con-filtro="ambiente"><option value="">Todos</option><option value="campo"'+(view.filtro.ambiente==='campo'?' selected':'')+'>Campo</option><option value="laboratorio"'+(view.filtro.ambiente==='laboratorio'?' selected':'')+'>Laboratório</option></select></label>'+
      select('variavel','Variável',estudos.flatMap(function(s){return s.resultados.map(function(r){return r.variavel;});}))+
      select('momento','Momento declarado',estudos.flatMap(function(s){return s.resultados.map(function(r){return r.momento;});}))+'</div>';
  }
  function tabela(linhas){
    if(!linhas.length)return vazio('Nenhum resultado lançado para esta seleção.');
    return '<div class="con-scroll"><table><caption>Resultados por estudo, avaliação e tratamento</caption><thead><tr><th>Estudo / tratamento</th><th>Produto e dose</th><th>Avaliação</th><th>n</th><th>Média</th><th>DP</th><th>Controle / ganho</th></tr></thead><tbody>'+linhas.map(function(r){
      return '<tr><td>'+bot('estudo',e(r.codigo),'data-key="'+e(r.estudo)+'"','link')+'<small>'+e(r.tratamento)+' · '+e(r.local)+'</small></td><td>'+e(r.produto)+'<small>'+e(r.dose)+' · '+e(r.metodo)+'</small></td><td>'+e(r.variavel)+'<small>'+dataBR(r.data)+(r.eficacia==='previa'?' · Prévia (antes da 1ª aplicação)':r.momento?' · '+e(r.momento):(r.daa!=null?' · '+r.daa+' DAA':''))+'</small></td><td>'+n(r.n)+'</td><td>'+n(r.media,2)+(r.unidade?' '+e(r.unidade):'')+'</td><td>'+n(r.dp,2)+'</td><td>'+(r.testemunha?'Testemunha':r.controle==null?'—':(r.sentido==='maior'?(r.controle>=0?'+':'')+n(r.controle,1)+'% sobre a testemunha':n(r.controle,1)+'%'))+'</td></tr>';
    }).join('')+'</tbody></table></div><p class="con-note">n = unidades com valor. DP = desvio-padrão. O controle é calculado contra a testemunha de cada estudo.</p>';
  }
  function dataHoraBR(x){var d=new Date(x);return x&&Number.isFinite(d.getTime())?d.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}):'data não registrada';}
  function selo(s){
    if(!s.finalizado)return '<span class="con-selo em-execucao">Em execução</span>';
    return '<span class="con-selo finalizado">Finalizado</span>';
  }
  function cartaoEstudo(s){
    var rodape=s.finalizado
      ? 'Finalizado em '+dataHoraBR(s.finalizadoEm)+(s.finalizadoPor?' por '+e(s.finalizadoPor):'')
      : e(s.local)+' · '+(s.ambiente==='laboratorio'?'Laboratório':'Campo')+' · '+s.resultados.length+(s.resultados.length===1?' resultado':' resultados');
    return bot('estudo','<b>'+e(s.codigo)+'</b><span>'+e(s.ambiente==='laboratorio'?(['Laboratório'+(s.labTipo?' · '+s.labTipo:''),s.alvo].filter(Boolean).join(' · ')):(s.cultura||'Cultura não informada')+' · '+(s.alvo||'Alvo não informado'))+'</span>'+selo(s)+
      '<small>'+rodape+'</small>','data-key="'+e(s.key)+'"','card');
  }
  /* Nenhuma destas acoes escreve daqui: cada uma chama a mesma funcao do
     Agracta que a ficha do estudo ja chama, com senha, rubrica e motivo.
     Duplicar o fluxo aqui seria criar uma segunda porta sem trilha. */
  function acoesEstudo(s){
    return '<div class="con-acoes">'+bot('estudo','Abrir','data-key="'+e(s.key)+'"')+
      (s.finalizado?bot('estReabrir','Reabrir','data-key="'+e(s.key)+'"')
                   :bot('estFinalizar','Finalizar','data-key="'+e(s.key)+'"'))+
      /* Excluir não fica ao lado de Abrir: um toque errado no cartão não pode ser o
         caminho mais curto para apagar um estudo. Mora no ⋯ (e continua pedindo senha). */
      '<details class="con-mais"><summary aria-label="Mais ações do estudo" title="Mais ações">⋯</summary>'+
      bot('estExcluir','Excluir estudo','data-key="'+e(s.key)+'"','perigo')+'</details></div>';
  }
  function listaEstudos(xs,op){
    if(!xs.length)return vazio((op&&op.vazio)||'Nenhum estudo corresponde aos filtros.');
    return '<div class="con-estudos">'+xs.map(function(s){
      return op&&op.acoes?'<div class="con-estudo">'+cartaoEstudo(s)+acoesEstudo(s)+'</div>':cartaoEstudo(s);
    }).join('')+'</div>';
  }
  var ESTADOS=[['todos','Todos'],['andamento','Em execução'],['finalizados','Finalizados']];
  function noEstado(s,estado){return estado==='todos'||(estado==='finalizados'?!!s.finalizado:!s.finalizado);}
  /* ---------------------------------------------------------- a aba Estudos ---
     Painel de trabalho: o que está atrasado, o que está pronto para assinar, e o
     que cada ensaio ainda deve. Tudo sai da projeção — a tela continua só lendo.
     Os números de progresso usam avaliação LANÇADA, não cadastrada: as duas
     coisas são diferentes, e confundi-las mostra progresso inventado. */
  /* O dia é o de Brasília: em UTC, das 21h à meia-noite a avaliação de hoje saía atrasada. */
  function hoje(){return typeof w.todayISO==='function'?w.todayISO():new Date().toISOString().slice(0,10);}
  function diasDe(iso){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(iso||'')))return null;
    var d=Date.parse(iso+'T00:00:00Z'), h=Date.parse(hoje()+'T00:00:00Z');
    return Number.isFinite(d)?Math.round((d-h)/86400000):null;
  }
  function desdeQuando(iso){
    var t=Date.parse(iso||'');if(!Number.isFinite(t))return 'sem registro de atualização';
    var min=Math.round((Date.now()-t)/60000);
    if(min<1)return 'agora mesmo';
    if(min<60)return 'há '+min+' min';
    if(min<1440)return 'há '+Math.round(min/60)+' h';
    return 'há '+Math.round(min/1440)+' dia'+(Math.round(min/1440)===1?'':'s');
  }
  /* Avaliação parcial continua pendente até completar os valores previstos. */
  function pendencia(s){
    var atrasadas=0, proxima=null;
    lista(s.avaliacoes).forEach(function(av){
      if(av.completa)return;
      var d=diasDe(av.data);if(d===null)return;
      if(d<0)atrasadas++;
      else if(proxima===null||d<proxima.dias)proxima={dias:d,av:av};
    });
    return {atrasadas:atrasadas,proxima:proxima};
  }
  function situacao(s){
    if(s.finalizado)return {chave:'finalizado',rot:'Finalizado'};
    var p=pendencia(s);
    if(p.atrasadas)return {chave:'atrasado',rot:p.atrasadas+' atrasada'+(p.atrasadas===1?'':'s')};
    return {chave:'em-execucao',rot:'Em execução'};
  }
  function progresso(s){
    var avs=lista(s.avaliacoes), feitas=avs.filter(function(a){return a.completa;}).length;
    return {feitas:feitas,total:avs.length,pct:avs.length?Math.round(feitas/avs.length*100):0};
  }
  /* Nome só é nome se for texto. Um objeto num campo de cultura — que acontece
     com dado vindo torto da sincronização — virava "[object Object]" no filtro e
     no cartão: a tela não tem como saber o que ele queria dizer, e fingir um
     rótulo é pior que admitir que não há. */
  function rotulo(v){return typeof v==='string'?v.trim():typeof v==='number'&&isFinite(v)?String(v):'';}
  function clienteDe(s){return rotulo(C.estado(s.integracoes).campos.cliente);}
  /* Faixa do cartão: a cultura vira cor por hash. Não há foto de lavoura no
     repositório, e enfeitar com imagem genérica faria o cartão prometer uma
     foto daquele ensaio que ele não tem. */
  function tomDaCultura(nome){
    var t=String(nome||'sem cultura').toLowerCase(), h=0;
    for(var i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))%360;
    return h;
  }
  /* Mini-curva da variável com mais registros: a forma da evolução, sem eixo e
     sem número. Serve para bater o olho, não para ler valor — por isso não tem
     rótulo e o texto alternativo diz o que ela é. */
  function faisca(s){
    var porVar={};
    lista(s.resultados).forEach(function(r){(porVar[r.variavel]=porVar[r.variavel]||[]).push(r);});
    var nomes=Object.keys(porVar);if(!nomes.length)return '';
    nomes.sort(function(a,b){return porVar[b].length-porVar[a].length;});
    var rs=porVar[nomes[0]], porAv={};
    rs.forEach(function(r){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(String(r.data||'')))return;
      (porAv[r.data]=porAv[r.data]||[]).push(r.media);
    });
    var datas=Object.keys(porAv).sort();
    if(datas.length<3)return '';
    var vals=datas.map(function(d){var a=porAv[d];return a.reduce(function(x,y){return x+y;},0)/a.length;});
    var lo=Math.min.apply(null,vals), hi=Math.max.apply(null,vals);
    if(hi===lo)hi=lo+1;
    var pts=vals.map(function(v,i){
      return (i/(vals.length-1)*68).toFixed(1)+','+(18-(v-lo)/(hi-lo)*16).toFixed(1);}).join(' ');
    var sobe=vals[vals.length-1]>=vals[0];
    return '<svg class="con-faisca" viewBox="0 0 68 20" role="img" aria-label="Forma da evolução de '+
      e(nomes[0])+' ao longo das avaliações. Os valores estão na página do estudo.">'+
      '<polyline points="'+pts+'" fill="none" stroke="'+(sobe?'#b3521a':'#176743')+'" stroke-width="2" '+
      'stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  /* Cartão grande da aba Estudos. O cartão simples (cartaoEstudo) continua
     servindo as listas embutidas — histórico da área, estudos do projeto —
     onde um painel deste tamanho afogaria a página. */
  function cartaoGrande(s){
    var st=situacao(s), pr=progresso(s), cli=clienteDe(s);
    /* Laboratório: o cartão dizia "24 parcelas" (são potes), "Cultura não
       informada" e não dizia qual laboratório. A faixa diz o ensaio. */
    var lab=s.ambiente==='laboratorio';
    var linhas=[lab?s.quadra:'',rotulo(s.local),cli,(function(){ /* Início real = 1ª aplicação registrada, como no dossiê; sem ela, a data planejada, dita como tal. Uso 6. */ var ds=lista(s.aplicacoes).map(function(a){return String(a&&a.data||'');}).filter(function(d){return /^\d{4}-\d{2}-\d{2}$/.test(d);}).sort(); return ds.length?'Início em '+dataBR(ds[0]):(s.inicio?'Início previsto em '+dataBR(s.inicio):''); })()].filter(Boolean);
    return '<article class="con-cartao">'+
      '<div class="con-cartao-faixa" style="--tom:'+tomDaCultura(s.cultura)+'">'+
        '<span class="con-cultura">'+e(rotulo(s.cultura)||(lab?('Laboratório'+(s.labTipo?' · '+s.labTipo:'')):'Cultura não informada'))+'</span>'+
        '<span class="con-selo '+st.chave+'">'+e(st.rot)+'</span></div>'+
      bot('estudo','<b>'+e(rotulo(s.codigo)||s.sid)+'</b><span>'+e(rotulo(s.alvo)||'Alvo não informado')+'</span>'+
        '<small>'+linhas.map(e).join('<br>')+'</small>','data-key="'+e(s.key)+'"','cartao-corpo')+
      '<div class="con-medidas">'+
        '<div><b>'+(s.tratamentos.length*s.repeticoes)+'</b><span>'+(lab?(s.tipoEstudo==='Fungo in vitro'?'placas':'potes'):'parcelas')+'</span></div>'+
        (pr.total?'<div><b>'+pr.feitas+' de '+pr.total+'</b><span>avaliações concluídas</span></div>':'<div><span>Sem avaliações cadastradas</span></div>')+
        faisca(s)+'</div>'+
      (pr.total?'<div class="con-barra" role="img" aria-label="'+pr.pct+'% das avaliações cadastradas estão completas">'+
        '<span style="width:'+pr.pct+'%"></span></div>':'')+
      /* Num estudo assinado o que importa é quando e por quem, não há quanto
         tempo alguém mexeu: o que valia mudar já não muda mais. */
      '<p class="con-cartao-pe">'+(s.finalizado
        ? 'Finalizado em '+dataHoraBR(s.finalizadoEm)+(s.finalizadoPor?' por '+e(s.finalizadoPor):'')
        : 'Atualizado '+e(desdeQuando(s.atualizadoEm)))+'</p>'+
      acoesEstudo(s)+'</article>';
  }

  function resumoGeral(todos){
    var emAndamento=todos.filter(function(s){return !s.finalizado;});
    var atrasados=emAndamento.filter(function(s){return pendencia(s).atrasadas;}).length;
    var proximas=0;
    emAndamento.forEach(function(s){
      lista(s.avaliacoes).forEach(function(av){
        if(av.completa)return;var d=diasDe(av.data);
        if(d!==null&&d>=0&&d<=7)proximas++;});
    });
    /* Planejado (nada aplicado nem avaliado) não está em execução. */
    var semInicio=emAndamento.filter(function(s){
      return s.iniciado===undefined?!lista(s.aplicacoes).length&&!lista(s.avaliacoes).some(function(av){return av.completa;}):!s.iniciado;});
    /* Sem início e já atrasado não é "planejado": a lista o chama de Atrasado
       (rodada de confirmação 6.4.8, N8). */
    var atrSI=semInicio.filter(function(s){ try{ return !!pendencia(s).atrasadas; }catch(e){ return false; } }).length;
    var planejados=semInicio.length, soPlan=planejados-atrSI;
    var _resto=[];
    if(soPlan) _resto.push(soPlan+(soPlan===1?' planejado':' planejados'));
    if(atrSI) _resto.push(atrSI+(atrSI===1?' atrasado sem início':' atrasados sem início'));
    var cartoes=[
      ['Em execução',emAndamento.length-planejados,'de '+todos.length+(todos.length===1?' estudo':' estudos')+(_resto.length?', '+_resto.join(', '):'')],
      ['Com avaliação atrasada',atrasados,atrasados?'precisam de campo':'nenhum atrasado'],
      ['Avaliações em 7 dias',proximas,'já cadastradas'],
      ['Finalizados',todos.length-emAndamento.length,'estatística congelada']
    ];
    return '<h3>Resumo geral</h3><div class="con-resumo">'+cartoes.map(function(c){
      return '<div'+(c[0]==='Com avaliação atrasada'&&c[1]?' class="alerta"':'')+
             '><strong>'+c[1]+'</strong><b>'+e(c[0])+'</b><span>'+e(c[2])+'</span></div>';
    }).join('')+'</div>';
  }

  function proximasAvaliacoes(todos){
    var itens=[];
    todos.forEach(function(s){
      if(s.finalizado)return;
      lista(s.avaliacoes).forEach(function(av){
        if(av.completa)return;var d=diasDe(av.data);
        if(d===null||d>14)return;
        itens.push({s:s,av:av,dias:d});});
    });
    itens.sort(function(a,b){return a.dias-b.dias;});
    function secao(titulo,grupo,nenhuma,restante){
      return '<h3>'+titulo+'</h3>'+(grupo.length?'<ul class="con-agenda">'+grupo.slice(0,8).map(function(x){
        var quando=x.dias<0?'atrasada '+Math.abs(x.dias)+' d':x.dias===0?'hoje':'em '+x.dias+' d';
        return '<li'+(x.dias<0?' class="atrasada"':'')+'>'+bot('avaliacao',
          '<b>'+e(rotulo(x.s.codigo)||x.s.sid)+'</b><span>'+e([rotulo(x.s.ambiente==='laboratorio'?(x.s.labTipo||'Laboratório'):x.s.cultura),dataBR(x.av.data)].filter(Boolean).join(' · '))+'</span>',
          'data-key="'+e(x.s.key)+'" data-av="'+e(x.av.id)+'"','link')+'<em>'+e(quando)+'</em></li>';
      }).join('')+'</ul>'+(grupo.length>8?'<p class="con-note">e mais '+(grupo.length-8)+' '+restante+'</p>':''):
      '<p class="con-note">'+nenhuma+'</p>');
    }
    return secao('Próximas avaliações',itens.filter(function(x){return x.dias>=0;}),
      'Nenhuma avaliação pendente para os próximos 14 dias.','nas próximas duas semanas.')+
      secao('Avaliações atrasadas',itens.filter(function(x){return x.dias<0;}),
      'Nenhuma avaliação atrasada.','avaliações atrasadas.');
  }

  function atividadeRecente(todos){
    var evs=[];
    todos.forEach(function(s){
      if(!s.atualizadoEm)return;
      evs.push({s:s,quando:s.atualizadoEm});
    });
    evs.sort(function(a,b){return String(b.quando).localeCompare(String(a.quando));});
    if(!evs.length)return '';
    /* ESTA LISTA NÃO TEM AVALIAÇÃO EM MÃOS, E POR ISSO ABRE O ESTUDO.
       "Próximas avaliações" percorre as avaliações e empilha {s,av,dias}, então
       lá o botão pode saltar direto para uma delas. Aqui a pergunta é outra —
       "em que ensaios eu mexi por último?" — e o que se empilha é {s,quando}:
       não há `av`, e `x.av.id` lançava TypeError. Não era um item quebrado na
       lista: era a tela inteira do Conhecimento que deixava de abrir, porque a
       exceção sobe antes de qualquer coisa ser pintada. */
    return '<h3>Mexido por último</h3><ul class="con-agenda">'+evs.slice(0,6).map(function(x){
      return '<li>'+bot('estudo','<b>'+e(rotulo(x.s.codigo)||x.s.sid)+'</b><span>'+e(rotulo(x.s.alvo)||rotulo(x.s.cultura))+'</span>',
        'data-key="'+e(x.s.key)+'"','link')+'<em>'+e(desdeQuando(x.quando))+'</em></li>';
    }).join('')+'</ul>';
  }

  function filtrosEstudo(todos){
    function sel(chave,rot,vs){
      var uniq=Array.from(new Set(vs.map(rotulo).filter(Boolean))).sort(function(a,b){return a.localeCompare(b,'pt-BR');});
      if(!uniq.length)return '';
      return '<label>'+rot+'<select data-con-festudo="'+chave+'"><option value="">Todos</option>'+
        uniq.map(function(v){return '<option value="'+e(v)+'"'+(view.fEstudo[chave]===v?' selected':'')+'>'+e(v)+'</option>';}).join('')+
        '</select></label>';
    }
    var ativos=['cultura','alvo','local','cliente'].filter(function(k){return view.fEstudo[k];}).length;
    /* No celular os quatro seletores empurravam a lista para fora da tela —
       justo o contrário do que quem está no campo precisa ver primeiro. Aqui
       ficam recolhidos.
       A decisão é no render, não no CSS: o navegador esconde o conteúdo de um
       <details> fechado por um caminho que `display` não sobrepõe, então um
       media query sozinho deixava o computador SEM filtro nenhum. */
    var largo=!(w.matchMedia&&w.matchMedia('(max-width:900px)').matches);
    return '<details class="con-filtro-caixa"'+(largo||ativos?' open':'')+'><summary>Filtrar e ordenar'+
      (ativos?' <b>'+ativos+'</b>':'')+'</summary><div class="con-filtros">'+
      sel('cultura','Cultura',todos.map(function(s){return s.cultura;}))+
      sel('alvo','Alvo',todos.map(function(s){return s.alvo;}))+
      sel('local','Local',todos.map(function(s){return s.local;}))+
      sel('cliente','Patrocinador',todos.map(clienteDe))+
      '<label>Ordenar por<select data-con-festudo="ordem">'+
        [['recente','Última atualização'],['codigo','Código'],['inicio','Início do estudo']]
        .map(function(o){return '<option value="'+o[0]+'"'+(view.fEstudo.ordem===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join('')+
      '</select></label></div></details>';
  }
  function passaFiltro(s){
    var f=view.fEstudo;
    return (!f.cultura||rotulo(s.cultura)===f.cultura)&&(!f.alvo||rotulo(s.alvo)===f.alvo)&&
           (!f.local||rotulo(s.local)===f.local)&&(!f.cliente||clienteDe(s)===f.cliente);
  }

  function painelEstudos(todos){
    return resumoGeral(todos)+proximasAvaliacoes(todos)+atividadeRecente(todos);
  }

  function abaEstudos(){
    var todos=lista(acervo.estudos);
    var conta=function(k){return todos.filter(function(s){return noEstado(s,k)&&passaFiltro(s);}).length;};
    var xs=todos.filter(function(s){return noEstado(s,view.estadoEstudo)&&passaFiltro(s);});
    var ordem=view.fEstudo.ordem||'recente';
    xs.sort(function(a,b){
      /* Em execução antes de finalizado, sempre: a lista é de trabalho pendente
         e o arquivo vem depois, seja qual for a ordenação escolhida. */
      if(!a.finalizado!==!b.finalizado)return a.finalizado?1:-1;
      if(ordem==='codigo')return String(a.codigo).localeCompare(String(b.codigo),'pt-BR');
      if(ordem==='inicio')return String(b.inicio||'').localeCompare(String(a.inicio||''));
      return String(b.atualizadoEm||'').localeCompare(String(a.atualizadoEm||''));
    });
    var grade=xs.length
      ? '<div class="con-cartoes">'+xs.map(cartaoGrande).join('')+'</div>'
      : vazio(view.estadoEstudo==='finalizados'?'Nenhum estudo finalizado nesta seleção.'
             :view.estadoEstudo==='andamento'?'Nenhum estudo em execução nesta seleção.'
             :'Nenhum estudo corresponde aos filtros.');
    return '<div class="con-pagina">'+
      '<div class="con-principal">'+
        filtrosEstudo(todos)+
        '<div class="con-estado" role="group" aria-label="Situação dos estudos">'+ESTADOS.map(function(p){
          return bot('estado',e(p[1])+' <b>'+conta(p[0])+'</b>','data-estado="'+p[0]+'" aria-pressed="'+(view.estadoEstudo===p[0])+'"',view.estadoEstudo===p[0]?'ativo':'');
        }).join('')+'</div>'+
        grade+
        '<p class="con-note">O progresso conta avaliações lançadas. Atrasada é a avaliação com data passada e sem nota.</p>'+
      '</div>'+
      '<aside class="con-lado">'+painelEstudos(todos)+'</aside>'+
      '</div>';
  }
  function selecao(){
    var idx=acervo[view.aba]||[],query=C.normal(view.busca),vis=idx.filter(function(x){return !query||C.normal(x.nome).indexOf(query)>=0;});
    if(!view.selecionado)return '<label class="con-busca">Buscar '+(view.aba==='produtos'?'produto ou ingrediente ativo':view.aba==='alvos'?'alvo':'projeto')+'<input id="conBusca" type="search" value="'+e(view.busca)+'" autocomplete="off" placeholder="Digite um nome ou código"></label>'+
      '<div id="conLista">'+(vis.length?'<div class="con-catalogo">'+vis.map(function(x){return bot('selecionar','<b>'+e(x.nome)+'</b><span>'+x.estudos.length+' estudo'+(x.estudos.length===1?'':'s')+(x.tipo?' · '+(x.tipo==='ativo'?'ingrediente ativo':x.identificado?'item cadastrado':'texto do protocolo'):'')+'</span>','data-key="'+e(x.key)+'"','card');}).join('')+'</div>':vazio(view.aba==='projetos'?'Associe os estudos a um mesmo projeto na ficha de contexto.':'Nenhum registro encontrado. Nomes livres permanecem separados até a confirmação da identidade.'))+'</div>';
    var selected=idx.find(function(x){return x.key===view.selecionado;}),op={};
    if(!selected)return vazio('Este registro não está mais disponível.');
    if(view.aba==='produtos')op.produto=selected.key;else if(view.aba==='alvos')op.alvo=selected.nome;else op.projeto=selected.nome;
    var base=C.selecionar(acervo,op),xs=C.selecionar(acervo,Object.assign({},op,view.filtro));
    return bot('voltar','‹ '+(view.aba==='produtos'?'Produtos':view.aba==='alvos'?'Alvos':'Projetos'))+'<h2>'+e(selected.nome)+'</h2>'+filtros(base)+listaEstudos(xs)+(w.AgEstudoPagina?xs.map(function(s){return w.AgEstudoPagina.comparar(s,C.resultados([s],Object.assign({},op,view.filtro)));}).join(''):'')+tabela(C.resultados(xs,Object.assign({},op,view.filtro)));
  }
  function climaHtml(c){
    if(!c)return '<span>Sem clima registrado</span>';
    var vs=[];[['temp','°C'],['ur','% UR'],['vento','km/h'],['chuva','mm'],['vpd','kPa VPD']].forEach(function(p){if(c[p[0]]!=null)vs.push(n(c[p[0]])+' '+p[1]);});
    var ref='';if(c.referencia){var r=c.referencia,rv=[];[['temp','°C'],['ur','% UR'],['vento','km/h'],['chuva','mm']].forEach(function(p){if(r[p[0]]!=null)rv.push(n(r[p[0]])+' '+p[1]);});
      if(rv.length)ref='<small>Referência, não medida na parcela: '+e(rv.join(' · '))+' · '+e(r.fonte||'Fonte não informada')+'</small>';}
    return e(vs.join(' · ')||'Sem valores')+'<small>'+e(c.fonte||'Fonte não informada')+(c.histor?(c.instante?' · leitura do instante':' · resumo diário'):'')+(c.defasagem_s>120?' · defasagem de '+n(c.defasagem_s/60)+' min':'')+'</small>'+ref;
  }
  function contextoHtml(s){
    var h='<h3>Aplicações, ambiente e avaliações</h3>',ev=C.ambiente(s);
    if(!ev.length)h+=vazio('Sem aplicações ou avaliações com resultados.');
    h+='<ol class="con-tempo">'+ev.map(function(a){
      var pos=a.pos,pg='';if(pos){pg='<div class="con-note">Chuva '+n(pos.chuvaMm)+' mm / '+n(pos.horas)+' h'+(pos.primeiraChuvaHoras!=null?' · primeira chuva em '+n(pos.primeiraChuvaHoras)+' h':'')+'. '+(!pos.horaConhecida?'Inclui o dia inteiro; hora da aplicação ausente. ':'')+(!pos.completa?'Janela parcial. ':'')+(pos.coberturaPct<100?'Cobertura '+n(pos.coberturaPct)+'%. ':'')+'</div>';}
      return '<li><b>'+dataBR(a.data)+(a.hora?' '+e(a.hora):'')+' · '+e(a.tipo)+(a.momento?' · '+e(a.momento):'')+'</b><div>'+climaHtml(a.clima)+'</div>'+(a.execucao?'<small>'+e(a.execucao)+'</small>':'')+pg+(a.ndvi&&a.ndvi.ndvi!=null?'<small>NDVI '+n(a.ndvi.ndvi)+' · imagem de '+dataBR(a.ndvi.data)+'. Leitura da área, respeitando a resolução do satélite.</small>':'')+'</li>';
    }).join('')+'</ol>';
    if(s.ambiente==='campo'){
      var solo=s.solo||{},a=C.soloNoInicio(solo.analises,s.inicio),cart=solo.cartografico||{},r=a&&a.resultados||{};
      h+='<h3>Solo e histórico da área</h3>'+(a?'<p>Laudo de '+dataBR(a.data)+' · '+e(a.laboratorio||'Laboratório não informado')+' · '+e(a.profundidade==null?'Não informada':a.profundidade)+' cm</p><div class="con-fatos">'+Object.keys(r).map(function(k){return '<span><b>'+e((lista(w.SOLO_ANALISE_CAMPOS).find(function(c){return c.k===k;})||{}).rot||k)+'</b> '+n(C.numero(r[k]))+' '+e((lista(w.SOLO_ANALISE_CAMPOS).find(function(c){return c.k===k;})||{}).un||'')+'</span>';}).join('')+'</div>':vazio('Sem análise de solo datada até o início deste estudo.'))+
        (cart.classe?'<p>Classe cartográfica: '+e(cart.classe)+'</p>':'')+'<p class="con-note">A análise vale para a área e a profundidade coletadas.</p>';
      var anteriores=acervo.estudos.filter(function(x){return x.qid===s.qid&&x.key!==s.key&&x.inicio&&s.inicio&&x.inicio<=s.inicio;});
      if(anteriores.length)h+='<h4>Estudos anteriores na mesma área</h4>'+listaEstudos(anteriores);
    }
    return h;
  }
  var campos=[['projeto','Projeto / linha de pesquisa'],['cliente','Patrocinador do estudo'],['materialBiologico','População, espécie ou isolado'],['origemBiologica','Origem do material biológico'],['loteBiologico','Lote / geração / passagem'],['metodoLaboratorio','Método de laboratório']];
  function integracoesHtml(s){
    var es=C.estado(s.integracoes),h='<h3>Ligação entre laboratório e campo</h3><p>Estudos da mesma investigação usam o mesmo projeto.</p><form id="conCampos" class="con-form">';
    campos.forEach(function(p){h+='<label>'+p[1]+'<input name="'+p[0]+'" value="'+e(es.campos[p[0]]||'')+'"'+(s.finalizado?' disabled':'')+'></label>';});
    h+='</form>'+(s.finalizado?'<p class="con-note">Estudo finalizado: o contexto registrado está em leitura.</p>':bot('salvarCampos','Salvar contexto','data-key="'+e(s.key)+'"'));
    var outros=es.campos.projeto?C.selecionar(acervo,{projeto:es.campos.projeto}).filter(function(x){return x.key!==s.key;}):[];
    if(outros.length)h+='<h4>Estudos ligados ao projeto</h4>'+listaEstudos(outros);
    return h;
  }
  function custosHtml(s){
    var c=C.custo(s.consumos,s.integracoes),h='<h3>Custo do estudo</h3><p><strong>'+dinheiro(c.total)+'</strong> '+(c.completo?'em registros com preço':c.semPreco?'· subtotal; '+c.semPreco+' registro(s) sem preço':'· nenhum custo registrado')+'</p>';
    if(c.linhas.length){
      [['tratamento','Por tratamento'],['aplicacao','Por aplicação']].forEach(function(p){
        h+='<h4>'+p[1]+'</h4><div class="con-fatos">'+C.agruparCustos(c,p[0]).map(function(g){var ap=p[0]==='aplicacao'&&s.aplicacoes.find(function(a){return a.id===g.nome;});return '<span><b>'+e(ap?'Aplicação '+dataBR(ap.data):g.nome)+'</b> '+dinheiro(g.total)+(g.semPreco?' · subtotal':'')+'</span>';}).join('')+'</div>';
      });
    }
    if(c.linhas.length)h+='<div class="con-scroll"><table><thead><tr><th>Origem</th><th>Quantidade</th><th>Preço unitário</th><th>Total</th><th>Ação</th></tr></thead><tbody>'+c.linhas.map(function(r){return '<tr><td>'+e(r.descricao)+'<small>'+e(r.categoria)+(r.origem?' · '+e(r.origem):'')+(r.lote?' · lote '+e(r.lote):'')+(r.tratamento?' · '+e(r.tratamento):'')+'</small></td><td>'+n(r.quantidade)+' '+e(r.unidade||'')+'</td><td>'+dinheiro(r.preco)+'</td><td>'+dinheiro(r.valor)+'</td><td>'+(s.finalizado?'':r.origem?bot('preco','Informar preço','data-key="'+e(s.key)+'" data-consumo="'+e(r.id)+'"'):bot('estornar','Estornar','data-key="'+e(s.key)+'" data-evento="'+e(r.id)+'"'))+'</td></tr>';}).join('')+'</tbody></table></div>';
    h+='<p class="con-note">Custo pelas quantidades baixadas dos lotes. Sem preço, o custo fica em aberto.</p>';
    if(!s.finalizado)h+='<details><summary>Adicionar horas ou despesa</summary><form id="conCusto" class="con-form"><label>Categoria<select name="categoria"><option>Equipe</option><option>Equipamento</option><option>Serviço</option><option>Outro</option></select></label><label>Descrição<input name="descricao" required maxlength="200"></label><label>Quantidade<input name="quantidade" inputmode="decimal" value="1" required></label><label>Unidade<input name="unidade" placeholder="hora, análise, diária…" required></label><label>Valor por unidade (R$)<input name="valorUnitario" inputmode="decimal" required></label><label>Data<input type="date" name="data" required value="'+e(typeof w.todayISO==='function'?w.todayISO():'')+'"></label></form>'+bot('salvarCusto','Registrar custo','data-key="'+e(s.key)+'"')+'</details>';
    return h;
  }
  function ficha(){
    var s=achar(view.estudo);if(!s)return vazio('O estudo não está disponível.');
    if(w.AgEstudoPagina)return w.AgEstudoPagina.render(s,{tabela:tabela(C.resultados([s],{})),contexto:contextoHtml(s),integracoes:integracoesHtml(s),custos:custosHtml(s)});
    /* O dossiê não carregou, e daqui para baixo é a ficha reduzida: sem
       gráficos, sem "Ver no campo", sem estatística. Isso descia CALADO — quem
       abria o estudo via uma tela pobre e concluía que os gráficos tinham
       sumido do aplicativo. Uma tela menor sem aviso é pior que um erro: some
       função e não deixa pista de por quê nem do que fazer. */
    return bot('voltar','‹ Resultados')+
      '<p class="con-empty">Ficha reduzida, sem gráficos: o dossiê completo deste estudo não carregou neste aparelho. Nada foi perdido. '+
      'Feche o app e abra de novo <b>com conexão</b>.</p>'+'<div class="con-titulo"><div><h2>'+e(s.codigo)+'</h2><p>'+e(s.ambiente==='laboratorio'?(['Laboratório'+(s.labTipo?' · '+s.labTipo:''),s.alvo].filter(Boolean).join(' · ')):(s.cultura||'Cultura não informada')+' · '+(s.alvo||'Alvo não informado'))+' · '+e(s.local)+' · '+e(s.quadra)+'</p></div>'+bot('original','Abrir estudo','data-key="'+e(s.key)+'"')+'</div><p class="con-note">'+e(s.desenho)+' · '+e(s.metodo)+' · '+(s.finalizado?'Finalizado':'Em execução')+'</p>'+tabela(C.resultados([s],{}))+
      contextoHtml(s)+integracoesHtml(s)+custosHtml(s);
  }
  function pintar(){
    var ov=document.getElementById('conhecimentoOvl');if(!ov||ov.hidden)return;
    ov.setAttribute('aria-label','Análise de resultados');
    /* Abas de outros módulos (ex.: conhecimento-canonico.js) entram aqui sem que
       este arquivo precise conhecê-las: {id, rotulo, html(acervo), acao(a,b)}.
       "Entre estudos" vira a aba Comparar; as demais são consultas a fontes de
       fora e ficam juntas em Consultas, com o próprio seletor. */
    var extras=lista(w.agConhecimentoAbas);
    var extra=extras.find(function(x){return x&&x.id===view.aba;});
    var consultas=[['fontes','Fontes oficiais']];
    var abas=[['estudos','Estudos'],['produtos','Produtos'],['alvos','Alvos'],['projetos','Projetos']];
    extras.forEach(function(x){if(!x||!x.id)return;if(x.id==='entre')abas.push([x.id,x.rotulo]);else consultas.push([x.id,x.rotulo]);});
    var emConsulta=consultas.some(function(c){return c[0]===view.aba;});
    abas.push([emConsulta?view.aba:(view.ultimaConsulta||'fontes'),'Consultas','consultas']);
    function seg(lista_,rotulo,cls){return '<nav class="con-seg'+(cls?' '+e(cls):'')+'" aria-label="'+e(rotulo)+'">'+lista_.map(function(a){var on=a[2]==='consultas'?emConsulta:view.aba===a[0];
      return '<button type="button" data-con="aba" data-aba="'+e(a[0])+'" aria-current="'+(on?'page':'false')+'"'+(on?' class="on"':'')+'>'+e(a[1])+'</button>';}).join('')+'</nav>';}
    ov.innerHTML='<section class="con-shell"><header class="con-head"><h1>Resultados</h1><button type="button" class="ag-close con-x" data-con="fechar" aria-label="Fechar Resultados" title="Fechar">✕</button></header>'+
      seg(abas,'Análise de resultados')+(emConsulta?seg(consultas,'Consultas','con-seg-sub'):'')+'<p id="conhecimentoAviso" role="status" aria-live="polite"></p><main>'+
      (view.estudo?ficha():extra?extra.html(acervo):view.aba==='estudos'?abaEstudos():view.aba==='fontes'?(w.agFontesHtml?w.agFontesHtml():vazio('Fontes indisponíveis.')):selecao())+'</main></section>';
    if(w.agNavegacao)w.agNavegacao(ov,3,fechar);
  }
  function adicionar(key,eventos){
    var s=achar(key);if(!s)throw Error('Estudo não encontrado.');
    var st=lista((w.data[s.qid]||{}).estudos).find(function(x){return x.id===s.sid;});
    if(!st||st.finalizacao&&st.finalizacao.em)throw Error('Este estudo está finalizado.');
    var por=typeof w._currentUserName==='function'?w._currentUserName():'Não identificado',ts=Date.now();
    var ev=eventos.map(function(x){return Object.assign({},x,{id:typeof w.uid==='function'?w.uid():crypto.randomUUID(),ts:ts,por:por});});
    st.integracoes=C.merge(st.integracoes,{eventos:ev});st._ts=ts;
    if(w.logStudyAuditInObject)w.logStudyAuditInObject(st,'integrações.registro',ev.map(function(x){return x.tipo+(x.chave?' · '+x.chave:'')+(x.descricao?' · '+x.descricao:'');}).join('; '));
    if(w.save()===false)throw Error('O registro foi mantido em memória, mas o armazenamento local falhou. Confira a sincronização.');
    construir();pintar();msg('Registro salvo com autoria e data.');
  }
  function form(id){var f=document.getElementById(id);if(!f)return {};var o={};new FormData(f).forEach(function(v,k){o[k]=String(v).trim();});return o;}
  async function acao(b){
    var a=b.dataset.con,key=b.dataset.key;
    if(a==='fechar')return fechar();
    if(a==='aba'){view.aba=b.dataset.aba;if(b.closest('.con-seg-sub'))view.ultimaConsulta=view.aba;view.estudo='';view.selecionado='';view.filtro={};view.busca='';pintar();return;}
    if(a==='voltar'){if(view.estudo)view.estudo='';else view.selecionado='';pintar();return;}
    if(a==='selecionar'){view.selecionado=key;view.filtro={};pintar();return;}
    if(a==='avaliacao'){
      var alvo=acervo.estudos.find(function(s){return s.key===key;});
      if(!alvo||typeof w.quickRegisterAvaliacao!=='function')return;
      fechar();w.quickRegisterAvaliacao(alvo.qid,alvo.sid,'',b.getAttribute('data-av'));return;
    }
    if(a==='estudo'){view.estudo=key;pintar();var ov=document.getElementById('conhecimentoOvl');if(ov)ov.scrollTop=0;return;}
    if(a==='original'){var st=achar(key);fechar();if(st)w.openStudyDetail(st.qid,st.sid);return;}
    if(a==='estado'){view.estadoEstudo=b.dataset.estado;pintar();return;}
    if(a==='estFinalizar'||a==='estReabrir'||a==='estExcluir'){
      var alvo=achar(key);if(!alvo)throw Error('Este estudo não está mais disponível.');
      var fn=w[{estFinalizar:'finalizarEstudo',estReabrir:'reabrirEstudo',estExcluir:'confirmDeleteStudy'}[a]];
      if(typeof fn!=='function')throw Error('Esta ação não está disponível nesta tela.');
      /* Fecha antes: senha, rubrica e a ficha do estudo vivem na tela do Agracta. */
      fechar();fn(alvo.qid,alvo.sid);return;
    }
    if(a==='salvarCampos'){
      var dados=form('conCampos'),at=C.estado(achar(key).integracoes).campos;
      var changes=campos.filter(function(p){return (dados[p[0]]||'')!==(at[p[0]]||'');}).map(function(p){return {tipo:'campo',chave:p[0],valor:dados[p[0]]||''};});
      if(changes.length)adicionar(key,changes);else msg('Nenhuma alteração.');return;
    }
    if(a==='salvarCusto'){
      var c=form('conCusto'),q=C.numero(c.quantidade),v=C.numero(c.valorUnitario);
      if(!c.descricao||!c.unidade||!c.data||q===null||q<=0||v===null||v<0)throw Error('Informe descrição, data, unidade, quantidade positiva e valor não negativo.');
      adicionar(key,[Object.assign({},c,{tipo:'custo',quantidade:q,valorUnitario:v})]);return;
    }
    if(a==='preco'){
      var consumo=achar(key).consumos.find(function(x){return x.id===b.dataset.consumo;});if(!consumo)return;
      /* Campo do app, não prompt() do navegador (validação 23/12). */
      if(typeof w._formulario==='function'){
        w._formulario({titulo:'Preço do consumo', sub:consumo.descricao+'. Fica registrado para este consumo.', ok:'Registrar',
          campos:[{id:'p', rotulo:'Preço em R$ por '+consumo.unidade, obrigatorio:true}]},
          function(v){ var pr=C.numero(v.p); if(pr===null||pr<0) return 'Informe um preço não negativo.';
            adicionar(key,[{tipo:'preco',chave:consumo.id,valor:pr,unidade:consumo.unidade}]); return ''; });
        return;
      }
      var raw=w.prompt('Preço em R$ por '+consumo.unidade+' de '+consumo.descricao+'. Fica registrado para este consumo.','');
      if(raw===null)return;var pr=C.numero(raw);if(pr===null||pr<0)throw Error('Informe um preço não negativo.');
      adicionar(key,[{tipo:'preco',chave:consumo.id,valor:pr,unidade:consumo.unidade}]);return;
    }
    if(a==='estornar'){if(w.confirm('Estornar este custo? O registro original permanecerá no histórico.'))adicionar(key,[{tipo:'estorno',alvo:b.dataset.evento}]);return;}
    if(a.indexOf('fonte')===0&&w.agFontesAcao)return w.agFontesAcao(a,b);
    var dono=lista(w.agConhecimentoAbas).find(function(x){return x&&x.acao&&a.indexOf(x.id)===0;});if(dono)return dono.acao(a,b);
  }
  document.addEventListener('click',function(ev){
    var target=ev.target.closest&&ev.target.closest('[data-ag-conhecimento-item],[data-ag-conhecimento-qid],[data-ag-conhecimento-busca]');
    if(target){
      if(target.dataset.agConhecimentoItem)abrir(target.dataset.agConhecimentoItem);
      else abrir({qid:target.dataset.agConhecimentoQid,sid:target.dataset.agConhecimentoSid,busca:target.dataset.agConhecimentoBusca});
      return;
    }
    var b=ev.target.closest&&ev.target.closest('#conhecimentoOvl [data-con]');if(b)Promise.resolve().then(function(){return acao(b);}).catch(function(err){msg(err.message||'Não foi possível concluir.');});
  });
  /* A barra de baixo fica à vista com Resultados aberto: tocar em outra aba dela
     fecha Resultados antes, senão a tela pedida abriria por baixo. */
  document.addEventListener('click',function(ev){
    var nb=ev.target.closest&&ev.target.closest('.top-bar-right button');
    if(!nb||nb.classList.contains('btn-studies'))return;
    var ov=document.getElementById('conhecimentoOvl');if(ov&&!ov.hidden)fechar();
  },true);
  document.addEventListener('input',function(ev){if(ev.target.id!=='conBusca')return;view.busca=ev.target.value;
    var old=document.getElementById('conLista'),tmp=document.createElement('div');tmp.innerHTML=selecao();var next=tmp.querySelector('#conLista');if(old&&next)old.innerHTML=next.innerHTML;
  });
  document.addEventListener('change',function(ev){
    var f=ev.target.dataset.conFiltro;if(f){view.filtro[f]=ev.target.value;pintar();return;}
    var g=ev.target.dataset.conFestudo;if(g){view.fEstudo[g]=ev.target.value;pintar();}
  });
  document.addEventListener('keydown',function(ev){
    var ov=document.getElementById('conhecimentoOvl');if(!ov||ov.hidden)return;
    if(ev.key==='Escape'){ev.preventDefault();fechar();}
    if(ev.key==='Tab'){var xs=Array.from(ov.querySelectorAll('button,input,select,summary,a[href]')).filter(function(x){return !x.disabled&&x.getClientRects().length;});
      if(!xs.length)return;var first=xs[0],last=xs[xs.length-1];if(ev.shiftKey&&document.activeElement===first){ev.preventDefault();last.focus();}else if(!ev.shiftKey&&document.activeElement===last){ev.preventDefault();first.focus();}}
  });
  w.abrirConhecimento=abrir;
  w.agConhecimento={painelEstudos:painelEstudos,ultimaMudanca:ultimaMudanca,construir:construir,projetar:projetar,pintar:pintar,adicionar:adicionar,esc:e,numero:n,dinheiro:dinheiro,msg:msg,bot:bot};
})(window);
