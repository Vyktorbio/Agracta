/* AGRACTA — O QUE FICA POR CIMA DO MAPA (6.1.0)
 *
 * Três peças pequenas da tela do mapa:
 *   1. a legenda das cores das quadras, só com os estados que estão na tela
 *      (as cores e os nomes saem de MascaraCore, como no painel da máscara);
 *   2. dois botões soltos: "Minha localização" e "Tela limpa";
 *   3. a "Tela limpa": só mapa, quadras e nomes, para tirar a figura do
 *      relatório. Um toque no mapa, Esc ou Voltar traz tudo de volta.
 */
(function (w, d) {
  'use strict';
  function svg(p) {
    return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }
  var GPS = '<path d="M2 12h3M19 12h3M12 2v3M12 19v3"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/>';
  var LIMPA = '<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/>';

  /* ---------------------------------------------------------------- legenda */
  /* estados: {estado: quantas quadras}. Chamada por render() (mapa-desenho.js).
     Com as quadras coloridas pelo índice de satélite, a cor é outra coisa e a
     legenda sai da tela. */
  w.agMapaLegenda = function (estados) {
    var el = d.getElementById('mapaLegenda'), C = w.MascaraCore && w.MascaraCore.CORES;
    if (!el) {
      if (!d.body) return;
      el = d.createElement('button'); el.type = 'button'; el.id = 'mapaLegenda'; el.hidden = true;
      el.onclick = function () { if (typeof w.agMascBar === 'function') w.agMascBar(true); };
      d.body.appendChild(el);
    }
    var ordem = ((w.MascaraCore && w.MascaraCore.ORDEM_ANDAMENTO) || []).filter(function (k) { return k !== 'selecionada' && estados && estados[k] && C && C[k]; });
    el.hidden = !ordem.length;
    el.innerHTML = ordem.map(function (k) {
      return '<span><i style="background:' + C[k].cor + '"></i>' + String(C[k].rotulo).split(' — ')[0] + '</span>';
    }).join('');
    el.setAttribute('aria-label', 'Cores das quadras: ' + ordem.map(function (k) { return C[k].rotulo; }).join(', ') + '. Toque para ajustar a opacidade.');
  };

  /* ----------------------------------------------------------- botões soltos */
  function botoes() {
    if (d.getElementById('mapaFlut') || !d.body) return;
    var g = d.createElement('div'); g.id = 'mapaFlut'; g.className = 'mapa-flut';
    g.innerHTML = '<button type="button" id="mapaFlutGps" aria-label="Minha localização" title="Minha localização" aria-pressed="false">' + svg(GPS) + '</button>' +
      '<button type="button" id="mapaFlutLimpa" aria-label="Tela limpa: só o mapa e as quadras" title="Tela limpa">' + svg(LIMPA) + '</button>';
    d.body.appendChild(g);
    d.getElementById('mapaFlutGps').onclick = function () { if (typeof w.agGps === 'function') w.agGps(); };
    d.getElementById('mapaFlutLimpa').onclick = function (e) { e.stopPropagation(); w.agTelaLimpa(true); };
    w.agMapaBotoes();
  }
  w.agMapaBotoes = function () {
    var b = d.getElementById('mapaFlutGps'); if (!b) return;
    var on = d.body.classList.contains('gps-manual-visible');
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
  };

  /* ------------------------------------------------------------- tela limpa */
  function medir() { setTimeout(function () { try { if (w._map) w._map.invalidateSize(); } catch (e) {} }, 60); }
  function ligada() { return d.body.classList.contains('map-full'); }
  w.agTelaLimpaLigada = ligada;
  w.agTelaLimpa = function (abrir) {
    var vai = abrir === undefined ? !ligada() : !!abrir;
    if (vai === ligada()) return;
    if (vai) {
      try { if (typeof w.agToggleDrawer === 'function') w.agToggleDrawer(false); if (typeof w.agMenu === 'function') w.agMenu(false); } catch (e) {}
      try { if (w._map) w._map.closePopup(); } catch (e) {}
      if (typeof w._stxToast === 'function') w._stxToast('Toque no mapa para voltar.', 1800);
    }
    d.body.classList.toggle('map-full', vai);
    medir();
  };
  /* Arrastar para enquadrar não é toque: só sai quem tocou sem andar. */
  var x0 = 0, y0 = 0;
  d.addEventListener('pointerdown', function (e) { x0 = e.clientX; y0 = e.clientY; }, true);
  d.addEventListener('click', function (e) {
    if (!ligada() || !e.target || !e.target.closest || !e.target.closest('#map')) return;
    e.stopPropagation(); e.preventDefault();   /* o toque é para voltar: não abre a quadra */
    if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 10) return;
    w.agTelaLimpa(false);
  }, true);
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ligada()) { e.stopPropagation(); w.agTelaLimpa(false); } }, true);

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', botoes); else botoes();
})(window, document);
