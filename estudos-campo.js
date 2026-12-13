/* Catálogo operacional do local ativo. A edição, as permissões e a análise
   continuam nas respectivas telas do Agracta. Nenhum dado de campo é copiado. */
(function(w){
  'use strict';
  const byId=id=>document.getElementById(id);
  const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const html=x=>esc(String(x??''));
  const fotos=['soja','milho','algodao','cafe','trigo','cana','', 'arroz'];
  const links=[
    // Os mesmos ícones da barra do mapa: a barra não muda de cara ao abrir o catálogo.
    ['camadas','Mapa',()=>{}],['calendar','Agenda',()=>openToday()],
    ['leaf','Estudos',null],['sheet','Resultados',()=>byId('agResultados').click()],
    ['weather','Clima',()=>{if(byId('climaPanel')?.style.display!=='block')toggleClima();}],
    ['menu','Menu',()=>byId('agMenuBtn').click()]
  ];
  let root,rows=[],local,quadras=[],filtered=[];
  function photo(crop){
    const name=norm(crop);
    const i=fotos.findIndex(f=>f && (name===f||name.startsWith(f+' ')||name.startsWith(f+'-')));
    return i<0?8:i;
  }
  function banner(i){
    return '<span class="ec-image" aria-hidden="true" style="--x:'+i%3*50+'%;--y:'+Math.floor(i/3)*50+'%"></span>';
  }
  function areaOuCultura(qid,s){
    return isQuadraLab(qid)?(estudoLabTipo(qid,s)||'Laboratório'):studyCultura(s,data[qid]||{});
  }
  // A mesma identificação acompanha o estudo nas telas de coleta.
  w.contextoDeCampo=function(qid,s,ficha){
    const lab=isQuadraLab(qid);
    const crop=areaOuCultura(qid,s);
    // Na ficha o código já está no título e as avaliações na etapa 4: o banner diz só onde e o quê.
    const details=[ficha?'':s.codigo,crop,quadraNome(qid)].filter(Boolean);
    const tag=lab?'<span class="fc-lab">'+ic(labTipoIcone(crop),25)+'</span>':banner(photo(crop));
    const extra='';
    return '<div class="fc-context'+(ficha?' fc-banner':'')+'"><span class="fc-photo">'+tag+
      '</span><div><strong>'+details.map(html).join(' · ')+'</strong>'+extra+'</div></div>';
  };
  function record(qid,s){
    const crop=areaOuCultura(qid,s)||'Sem cultura';
    // Nematologia é fila de amostras: o andamento são as amostras entregues, não avaliações.
    const nem=isQuadraLab(qid)&&typeof quadraLabTipo==='function'&&quadraLabTipo(qid)==='Nematologia'&&typeof nemAmostras==='function';
    const amostras=nem?nemAmostras(s):[];
    const entradas=amostras.map(a=>String(a&&a.entrada||'')).filter(Boolean).sort();
    const year=String(s.dataInicio||entradas[0]||'').match(/\b(?:19|20)\d{2}\b/)?.[0]||'Sem data';
    const done=estudoFinalizado(s), evaluations=s.avaliacoes||[];
    const completed=nem?amostras.filter(a=>a&&a.entrega).length:evaluations.filter(a=>AvaliacaoCore.avaliacao(s,a).complete).length;
    const events=done?[]:studyEventsV2(s).filter(e=>!e.realizada&&!_agEstaDispensado(s,e));
    const due=events.some(e=>daysBetween(today0(),e.date)<0);
    const status=done?'Concluído':due?'Atrasado':(completed||s.aplicacoes?.length||entradas.length)?'Em andamento':'Planejado';
    const code=s.codigo||s.nome||s.id, field=quadraNome(qid), target=s.alvo||s.alvoSci||s.descricao||'';
    return {qid,id:s.id,code,crop,field,target,year,status,completed,total:nem?amostras.length:evaluations.length,
      unidade:nem?['amostra entregue','amostras entregues','Sem amostras']:['avaliação','avaliações','Sem avaliações'],
      upcoming:events.filter(e=>e.type==='eval'&&daysBetween(today0(),e.date)>=0),
      search:norm([code,crop,field,target,s.variedade].join(' '))};
  }
  function card(r,i){
    const lab=isQuadraLab(r.qid);
    const cover=lab?'<span class="fc-lab">'+ic(labTipoIcone(r.crop),46)+'</span>':banner(photo(r.crop));
    const pct=r.total?Math.round(100*r.completed/r.total):0;
    return '<button class="ec-card" data-study="'+i+'"><span class="ec-cover">'+cover+
      '<span class="ec-state" data-status="'+r.status+'">'+r.status+'</span></span>'+
      '<span class="ec-details"><strong>'+html(r.code)+' · '+html(r.crop)+'</strong>'+
      '<span class="ec-line">'+ic(lab?labTipoIcone(r.crop):'pin',15)+html(r.field)+'</span>'+
      (r.target?'<span class="ec-line">'+ic('leaf',15)+html(r.target)+'</span>':'')+
      '<span class="ec-progress">'+(r.total?r.completed+' de '+r.total+' '+(r.total===1?r.unidade[0]:r.unidade[1]):r.unidade[2])+
      (r.total?'<b>'+pct+'%</b>':'')+'</span><span class="ec-bar"><i style="width:'+pct+'%"></i></span></span></button>';
  }
  function summary(){
    const count=status=>filtered.filter(r=>r.status===status).length;
    const upcoming=filtered.flatMap((r,i)=>r.upcoming.map(e=>({i,r,date:e.date}))).sort((a,b)=>a.date-b.date);
    const stats=[['Estudos',filtered.length,'sheet'],['Em andamento',count('Em andamento'),'curve'],
      ['Avaliações em 7 dias',upcoming.filter(x=>daysBetween(today0(),x.date)<7).length,'calendar'],
      ['Concluídos',count('Concluído'),'archive']];
    return '<section><h3>Próximas avaliações</h3>'+ (upcoming.slice(0,5).map(x=>
      '<button data-study="'+x.i+'">'+ic('calendar',16)+'<b>'+html(x.date.toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}))+'</b><span>'+html(x.r.code)+'</span></button>').join('')||'<p>Nenhuma programada.</p>')+
      '<button data-action="agenda">Abrir agenda ›</button></section><section><h3>Resumo</h3><div class="ec-stats">'+
      stats.map(([label,n,icon])=>'<div>'+ic(icon,19)+'<strong>'+n+'</strong>'+label+'</div>').join('')+'</div></section>';
  }
  function paint(){
    const query=norm(byId('ec-search').value);
    const selects=Array.from(root.querySelectorAll('select'));
    filtered=rows.filter(r=>r.search.includes(query)&&selects.every(el=>!el.value||r[el.name]===el.value));
    byId('ec-grid').innerHTML=filtered.map(card).join('')||'<div class="ec-empty">'+
      (rows.length?'Nenhum estudo corresponde aos filtros.':'Ainda não há estudos neste local.')+'</div>';
    byId('ec-count').textContent=filtered.length+(filtered.length===1?' estudo':' estudos');
    byId('ec-clear').hidden=!(query||selects.some(el=>el.value));
    byId('ec-side').innerHTML=summary();
  }
  function choose(){
    byId('ec-picker').innerHTML='<div><button data-action="cancel">Voltar</button><h2>Novo estudo</h2>'+
      (quadras.length?'<p>Escolha a quadra ou o laboratório.</p>'+quadras.map((id,i)=>
        '<button data-field="'+i+'">'+ic(isQuadraLab(id)?'frasco':'pin',19)+html(quadraNome(id))+'</button>').join(''):
        '<p>Cadastre uma quadra no mapa antes de criar o primeiro estudo.</p><button data-nav="0">Abrir mapa</button>')+'</div>';
    byId('ec-picker').showModal();
  }
  function remember(){
    return {local,top:root.scrollTop,query:byId('ec-search').value,
      filters:Array.from(root.querySelectorAll('select'),el=>el.value)};
  }
  function close(){
    if(!root)return;
    const picker=byId('ec-picker');
    picker.onclose=null;
    if(picker.open)picker.close();
    root.remove();root=null;rows=[];filtered=[];quadras=[];
    byId('ec-launch')?.focus({preventScroll:true});
  }
  function act(ev){
    const b=ev.target.closest('button');
    if(!b)return;
    const d=b.dataset;
    if(d.action==='theme')return toggleTheme();
    if(d.action==='clear'){root.querySelectorAll('input,select').forEach(el=>el.value='');return paint();}
    if(d.action==='cancel')return byId('ec-picker').close();
    if(d.action==='new')return choose();
    if(d.nav==='2'){root.scrollTop=0;return;}
    const row=filtered[d.study],qid=quadras[d.field];
    if(row||qid){
      const id=qid||row.qid;
      if(local!==localAtivo||!quadrasAtivas().includes(id)||(row&&!data[id]?.estudos?.some(s=>s.id===row.id))){
        close();open();_stxToast('A lista mudou. Selecione novamente.');return;
      }
      const previous=remember();
      close();
      if(row){
        openStudyDetail(id,row.id,previous);
      }else{ w._origemNovoEstudo=previous; openStudyEdit(id,null); }
      return;
    }
    close();
    if(d.action==='agenda')toggleAgenda();
    else if(d.nav)links[d.nav][2]();
  }
  function open(previous){
    if(root)return;
    if(byId('todayOvl')?.classList.contains('open'))closeToday();
    local=localAtivo;
    quadras=quadrasAtivas();
    rows=quadras.flatMap(q=>(data[q]?.estudos||[]).filter(Boolean).map(s=>record(q,s)));
    const filters=[['crop','Cultura ou área'],['year','Ano de início'],['status','Situação']];
    root=document.createElement('div');
    root.id='estudosCampo';root.className='open';
    root.innerHTML='<nav aria-label="Navegação"><strong><img src="icon-192.png?v=3" alt="">Agracta</strong>'+
      links.map(([icon,name],i)=>'<button data-nav="'+i+'" '+(i===2?'aria-current="page"':'')+'>'+ic(icon,21)+name+'</button>').join('')+
      '<div class="ec-scene">'+banner(6)+'</div></nav><div class="ec-page"><div class="ec-head"><strong><img src="icon-192.png?v=3" alt="">Agracta</strong>'+
      '<label>'+ic('search',19)+'<input id="ec-search" type="search" placeholder="Buscar estudo, alvo, quadra ou área" aria-label="Buscar estudos"></label>'+
      '<button data-action="theme" aria-label="Alternar tema">'+ic('contrast',20)+'</button></div>'+
      '<div class="ec-body"><div class="ec-content"><div class="ec-title"><div><h1>Estudos</h1><span>'+html(LOCAIS[local]?.nome||'Local ativo')+'</span></div>'+
      '<button data-action="new">'+ic('plus',18)+' Novo estudo</button></div>'+
      '<div class="ec-filters">'+filters.map(([key,name])=>'<label>'+name+'<select name="'+key+'"><option value="">'+(key==='year'?'Todos':'Todas')+'</option>'+
        Array.from(new Set(rows.map(r=>r[key]))).sort().map(x=>'<option>'+html(x)+'</option>').join('')+'</select></label>').join('')+
      '</div><div class="ec-meta"><span id="ec-count" aria-live="polite"></span><button id="ec-clear" data-action="clear">Limpar filtros</button></div>'+
      '<div id="ec-grid"></div></div><aside id="ec-side"></aside></div></div><dialog id="ec-picker"></dialog>';
    document.body.appendChild(root);
    root.onclick=act;root.oninput=paint;
    if(previous && previous.local===local){
      byId('ec-search').value=previous.query;
      root.querySelectorAll('select').forEach((el,i)=>{
        if(Array.from(el.options).some(o=>o.value===previous.filters[i]))el.value=previous.filters[i];
      });
    }
    root.onkeydown=e=>{
      if(e.key!=='Escape'||byId('ec-picker').open)return;
      if(byId('ec-search').value){byId('ec-search').value='';paint();}
      else close();
    };
    paint();if(previous?.local===local)root.scrollTop=previous.top;
    root.querySelector('[aria-current]').focus({preventScroll:true});
  }
  // Releia ao receber dados de outro aparelho sem interromper a escolha de quadra.
  function refresh(){
    if(!root)return;
    const picker=byId('ec-picker');
    if(picker.open){
      picker.onclose=()=>{picker.onclose=null;refresh();};
      return;
    }
    const prev=remember(),focused=document.activeElement===byId('ec-search');
    close();open(prev);
    if(focused)byId('ec-search').focus({preventScroll:true});
  }
  w.addEventListener('agracta:cloud-ready',refresh);
  w.abrirEstudosCampo=open;
  w.fecharEstudosCampo=close;
})(window);
