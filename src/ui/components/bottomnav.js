(function (NSB) {
  'use strict';

  var TABS = [
    { id: 'hub',    icon: 'hub',    label: 'Hub' },
    { id: 'life',   icon: 'heart',  label: 'Vida' },
    { id: 'play',   icon: 'play',   label: 'Jogar', isPlay: true },
    { id: 'skills', icon: 'target', label: 'Treino' },
    { id: 'league', icon: 'trophy', label: 'Liga' }
  ];

  NSB.ui.components.bottomNav = {
    render: function (activeTab, state) {
      var hasEvent = Boolean(state.pendingEvent);
      var trainCost = NSB.systems.training && NSB.systems.training.getTrainingEnergyCost
        ? NSB.systems.training.getTrainingEnergyCost(state)
        : 40;
      var canTrain = !state.player.trainedThisRound && !state.season.finished && state.player.energy >= trainCost + 5;

      return (
        '<nav class="bottom-nav">' +
          TABS.map(function (t) {
            var isActive = activeTab === t.id || (t.isPlay && activeTab === 'preMatch');
            var badge = '';
            if (t.id === 'hub' && hasEvent) {
              badge = '<span class="nav-badge">!</span>';
            } else if (t.id === 'skills' && canTrain) {
              badge = '<span class="nav-badge" style="background:var(--green);">+</span>';
            }
            var labelText = (t.isPlay && state.season.finished) ? 'Época' : t.label;
            return (
              '<button class="nav-btn ' + (t.isPlay ? 'nav-play-cta ' : '') + (isActive ? 'active' : '') + '" data-nav="' + t.id + '">' +
                badge +
                '<span class="nav-icon">' + NSB.ui.icons.svg(t.icon, 18) + '</span>' +
                '<span class="nav-label">' + labelText + '</span>' +
              '</button>'
            );
          }).join('') +
        '</nav>'
      );
    }
  };
})(window.NSB);
