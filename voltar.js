/* BOTÃO VOLTAR (Android, PWA instalado). Sem histórico próprio, voltar com uma
   folha aberta SAÍA do app e levava o que estava sendo digitado (estudo em
   edição, nota de campo, aplicação ou avaliação em rascunho).

   Como funciona: uma entrada de "guarda" no histórico. Voltar consome a guarda;
   o popstate fecha a folha de CIMA (a primeira aberta desta lista, que vai da
   mais alta para a mais baixa) e repõe a guarda. Sem nenhuma folha aberta, o
   voltar segue o caminho normal e sai. Folha com rascunho pergunta antes. */
(function(w,d){
  'use strict';
  if(!w.history||typeof w.history.pushState!=='function')return;
  function el(id){return d.getElementById(id);}
  function visivel(id){var e=el(id);if(!e||e.hidden)return false;var cs=w.getComputedStyle?w.getComputedStyle(e):e.style;return cs.display!=='none'&&cs.visibility!=='hidden';}
  function aberta(id){var e=el(id);return !!(e&&(e.classList.contains('open')||e.classList.contains('on')));}
  function existe(id){return !!el(id);}
  function chama(nome){return function(){if(typeof w[nome]==='function')w[nome]();};}
  function confirma(texto,fechar){return function(){if(typeof w.confirm!=='function'||w.confirm(texto))fechar();else return false;};}
  function notaDigitada(){if(typeof w.notaMudou==='function')return w.notaMudou();var t=el('noteTitle'),x=el('noteDescription');return !!((t&&t.value.trim())||(x&&x.value.trim())||w._tempPhotoBase64);}
  var FOLHAS=[
    ['c3ExportOvl',visivel,function(){fecharDinamica('c3ExportOvl');}],
    ['campo3dOvl',visivel,function(){fecharDinamica('campo3dOvl');}],
    ['map',function(){return typeof w.agTelaLimpaLigada==='function'&&w.agTelaLimpaLigada();},function(){w.agTelaLimpa(false);}],
    ['mainMenu',existe,chama('closeMainMenu')],
    ['localMenu',existe,chama('closeLocalMenu')],
    ['avColModal',visivel,function(){el('avColModal').style.display='none';}],
    ['rzModal',visivel,chama('closeRandomizacaoModal')],
    ['prOvl',visivel,chama('closePrancha')],
    ['bioOvl',visivel,chama('closeBioestat')],
    ['conhecimentoOvl',visivel,function(){el('conhecimentoOvl').hidden=true;}],
    ['climaPaginaOvl',visivel,chama('fecharClimaPagina')],
    ['noteOvl',visivel,function(){
      if(notaDigitada()&&typeof w.confirm==='function'&&!w.confirm('Descartar a nota de campo que está sendo escrita?'))return false;
      chama('closeNoteModal')();}],
    ['eeOvl',aberta,chama('closeEventEdit')],
    ['seOvl',aberta,function(){ if(typeof w.seFecharPerguntando==='function') return w.seFecharPerguntando()===false?false:undefined; return confirma('Sair da edição do estudo? O que não foi salvo se perde.',chama('closeStudyEditV2'))(); }],
    ['studyParcelasOvl',visivel,chama('closeStudyParcelas')],
    ['calcLabOvl',visivel,chama('closeCalcLab')],
    ['impOvl',visivel,chama('closeImport')],
    ['adminDashboardModal',visivel,chama('closeAdminDashboard')],
    ['agDrawer',aberta,function(){if(typeof w.agToggleDrawer==='function')w.agToggleDrawer(false);}],
    ['eOvl',aberta,chama('closeEdit')],
    ['sdOvl',aberta,function(){w.closeStudyDetail(true);}],
    ['dOvl',aberta,chama('closeDetail')],
    ['searchOvl',aberta,chama('closeSearch')],
    ['todayOvl',aberta,chama('closeToday')],
    ['measurePanel',existe,function(){
      /* No meio de uma caminhada com o GPS, um voltar sem querer parava o registro. */
      var m=w._measure;
      if(m&&m.gpsWatch&&m.pts&&m.pts.length&&typeof w.confirm==='function'&&!w.confirm('O GPS está registrando o contorno. Parar e fechar a medição?'))return false;
      chama('closeMeasure')();}]
  ];
  /* Janelas criadas na hora (formulários curtos, calculadora, cópias, rubrica…):
     ficam por cima de tudo. Fechar = tocar no próprio botão de fechar delas,
     para que cada uma faça a limpeza de sempre. Antes não estavam na lista e o
     voltar saía do app com elas abertas (a Agenda também). */
  var DINAMICAS=['deletePwdModal','rubricaOvl','agFormOvl','avSubModal','photoFullOvl','bkpModal','chModal','avalRecModal',
    'armModal','integModal','ismsOvl','itensOvl','locModal','qtipoOvl','stxModal','stxWorkbookModal','ndviModal','calcOvl','croquiPanel','medirPanel',
    'equipOvl','gestaoOvl','abrirEmModal'];
  function botaoFechar(e){
    var bs=e.querySelectorAll('button,[role=button]');
    for(var i=0;i<bs.length;i++){var b=bs[i],t=(b.getAttribute('aria-label')||'')+'|'+(b.textContent||'').trim();
      if(/(^|\|)(✕|×|Fechar|Cancelar|Voltar)$/i.test(t)||/^Fechar\|/.test(t))return b;}
    return null;
  }
  function fecharDinamica(id){
    var e=el(id); if(!e)return;
    var b=botaoFechar(e); if(b){b.click();return;}
    if(e.parentNode)e.parentNode.removeChild(e);
  }
  var EXTRAS=[
    /* Faltava: com o Menu aberto, voltar saía do app ou fechava a tela de trás. */
    ['agMenuDrawer',aberta,function(){w.agMenu(false);}],
    ['estudosCampo',aberta,chama('fecharEstudosCampo')],
    ['agendaPanel',aberta,chama('toggleAgenda')],
    ['notasMapaPanel',visivel,function(){if(w.AgNotasLocal&&typeof w.AgNotasLocal.fechar==='function')w.AgNotasLocal.fechar();}],
    ['climaPanel',function(id){var e=el(id);return !!(e&&e.style.display==='block');},chama('toggleClima')],
    /* Sem estes, o voltar do Android saía do app com o editor de quadras, o
       "onde estou" do croqui (GPS ligado) ou a navegação abertos. */
    ['croquiEuHud',existe,chama('croquiEuDesligar')],
    ['navHud',existe,chama('navStop')],
    ['edPanel',function(id){return visivel(id)&&typeof w.editMode!=='undefined'&&!!w.editMode;},chama('toggleQuadraEdit')]
  ];
  function topo(){
    for(var j=0;j<DINAMICAS.length;j++){try{if(visivel(DINAMICAS[j]))return [DINAMICAS[j],visivel,function(id){return function(){fecharDinamica(id);};}(DINAMICAS[j])];}catch(e){}}
    for(var i=0;i<FOLHAS.length;i++){try{if(FOLHAS[i][1](FOLHAS[i][0]))return FOLHAS[i];}catch(e){}}
    for(var k=0;k<EXTRAS.length;k++){try{if(EXTRAS[k][1](EXTRAS[k][0]))return EXTRAS[k];}catch(e){}}
    return null;
  }
  function armar(){try{if(!(w.history.state&&w.history.state.agractaGuarda))w.history.pushState({agractaGuarda:1},'');}catch(e){}}
  w.addEventListener('popstate',function(){
    var f=topo();
    if(!f){try{w.history.back();}catch(e){}return;}   /* nada aberto: sai como antes */
    try{f[2]();}catch(e){}
    armar();
  });
  /* A guarda só faz sentido depois do primeiro toque (o Chrome ignora entradas
     de histórico criadas sem interação ao decidir o que o voltar faz). */
  function primeiraInteracao(){d.removeEventListener('pointerdown',primeiraInteracao,true);armar();}
  d.addEventListener('pointerdown',primeiraInteracao,true);
  w.AgractaVoltar={folhaDoTopo:function(){var f=topo();return f?f[0]:null;},armar:armar};
})(window,document);
