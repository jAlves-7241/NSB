(function (NSB) {
  'use strict';

  function esc(value) {
    if (NSB.ui && typeof NSB.ui.escapeHtml === 'function') return NSB.ui.escapeHtml(value);
    if (value === undefined || value === null) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  NSB.ui.components.topBar = {
    render: function (state) {
      var p = state.player;
      var team = NSB.data.getTeamById(p.teamId);
      var stars = NSB.core.getStarRating(state);
      var posLabel = NSB.data.getPositionLabel
        ? NSB.data.getPositionLabel(p.position)
        : p.position;
      var energyPct = Math.round(p.energy);
      var energyColor = energyPct >= 55 ? 'var(--green)' : (energyPct >= 30 ? 'var(--gold)' : 'var(--red)');
      var loadVal = Math.round(p.fatigueLoad || 0);
      var loadWarn = loadVal >= 50 ? ' · Carga ' + loadVal : '';
      var energyTitle = 'Energia: ' + energyPct + '%' + loadWarn + ' · Abrir Loja';

      var inv = (p.inventory && p.inventory.consumables) || {};
      var totalDrinks = (inv['nrg-can'] || 0) + (inv['recovery-massage'] || 0) + (inv['protein-shake'] || 0);
      var drinkTitle = totalDrinks > 0
        ? 'Beber 1 bebida em stock (x' + totalDrinks + ')'
        : 'Sem bebidas em stock — compra mais na Loja';

      return (
        '<header class="top-bar">' +
          '<div class="top-player-info">' +
            '<button type="button" class="top-home-btn" data-action="go-cover" title="Voltar ao Menu Inicial (Saves)" aria-label="Menu Inicial">' +
              NSB.ui.icons.svg('home', 18) +
            '</button>' +
            '<div class="top-identity">' +
              '<div class="top-name">' + esc(p.name) + '<span class="top-num">#' + esc(p.number) + '</span></div>' +
              '<div class="top-sub">' +
                '<span>' + esc(team.short) + ' · ' + esc(posLabel) + '</span>' +
                '<span class="star-pill">★ ' + stars.toFixed(1) + '</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="top-resources">' +
            '<div class="top-res-col">' +
              '<button type="button" class="cash-pill" data-action="open-shop" title="Abrir Loja & Patrocínios">€' + p.cash + '</button>' +
              '<button type="button" class="energy-hud" data-action="open-energy-shop" title="' + esc(energyTitle) + '" aria-label="' + esc(energyTitle) + '">' +
                '<span class="energy-bar-mini">' +
                  '<span class="energy-bar-fill" style="width:' + energyPct + '%;background:' + energyColor + ';"></span>' +
                '</span>' +
                '<span class="energy-pct-label" style="' + (loadVal >= 50 ? 'color:#FCA5A5;' : '') + '">' + energyPct + '%' + (loadVal >= 50 ? '!' : '') + '</span>' +
              '</button>' +
            '</div>' +
            '<button class="energy-plus energy-stock-btn' + (totalDrinks === 0 ? ' is-empty' : '') + '" type="button" data-action="drink-energy-stock" title="' + esc(drinkTitle) + '"' + (totalDrinks === 0 ? ' disabled' : '') + '>' +
              NSB.ui.icons.svg('nrg', 15) +
              '<span>x' + totalDrinks + '</span>' +
            '</button>' +
            '<button type="button" class="top-home-btn top-settings-btn" data-action="open-settings" title="Opções, Som & Save" aria-label="Opções">' +
              NSB.ui.icons.svg('settings', 17) +
            '</button>' +
          '</div>' +
        '</header>'
      );
    }
  };
})(window.NSB);
