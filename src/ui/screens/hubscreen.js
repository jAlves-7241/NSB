(function (NSB) {
  'use strict';

  function getCompetitionStamp(nextFix, state) {
    var comp = (nextFix && nextFix.competition) || 'league';
    if (comp === 'cup') {
      var cupStages = ['QUARTOS', 'MEIAS', 'FINAL'];
      var stageLabel = (typeof nextFix.stageIndex === 'number' && cupStages[nextFix.stageIndex])
        ? cupStages[nextFix.stageIndex]
        : 'ELIMINATÓRIA';
      return 'TAÇA · ' + stageLabel;
    }
    if (comp === 'league_cup') {
      return 'TAÇA DA LIGA · ' + (nextFix.shortLabel || 'RONDA');
    }
    if (comp === 'supercup') {
      return 'SUPERTAÇA · FINAL';
    }
    if (comp === 'playoffs') {
      return 'PLAYOFFS · ' + (nextFix.shortLabel || 'RONDA');
    }
    if (comp === 'intl') {
      return 'SELEÇÃO · JOGO INT.';
    }
    return 'CAMPEONATO · JORNADA ' + (state.season.round + 1);
  }

  NSB.ui.screens.hub = {
    render: function (container, state) {
      var p = state.player;
      var div = NSB.data.getDivision(p.divisionId);
      var rank = NSB.systems.league.getTeamRank(state, p.teamId);
      var nextFix = NSB.systems.league.getPlayerNextFixture(state);
      var profile = NSB.core.getDynamicProfile(state);
      var dilemma = NSB.systems.event.getPendingDilemma(state);
      var sched = NSB.systems.calendar ? NSB.systems.calendar.getScheduleInfo(state) : null;
      var dateStamp = sched ? ('📅 ' + sched.dateLabel) : ('ÉPOCA ' + state.season.number);

      var avgPts = p.seasonStats.games ? (p.seasonStats.points / p.seasonStats.games).toFixed(1) : '0.0';
      var avgAst = p.seasonStats.games ? (p.seasonStats.assists / p.seasonStats.games).toFixed(1) : '0.0';
      var avgRat = p.seasonStats.games ? (p.seasonStats.ratingSum / p.seasonStats.games).toFixed(1) : '—';

      var html = '';

      // Breaking News Dilemma Ribbon
      if (dilemma) {
        html +=
          '<div class="breaking-ribbon">' +
            '<div style="min-width:0;font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
              '<span class="breaking-tag">BREAKING</span>' + dilemma.title +
            '</div>' +
            '<button class="btn btn-gold btn-sm" id="hub-open-dilemma" style="flex-shrink:0;">VER</button>' +
          '</div>';
      }

      // MAIN HUB GRID (2-Col Responsive: Matchday Ticket + KPIs & Relationships Summary)
      html += '<div class="grid-2-responsive">';

      // 1. Matchday Ticket Card OR End of Season Ticket
      if (state.season.finished) {
        html +=
          '<div class="card-cup">' +
            '<div class="ticket-strip">' +
              '<span class="ticket-stamp">FIM DA ÉPOCA ' + state.season.number + '</span>' +
              '<span class="pill pill-dark">' + rank + '.º LUGAR</span>' +
            '</div>' +
            '<div class="ticket-body">' +
              '<p style="font-size:12.5px;font-weight:600;margin:0 0 10px;">' +
                'A época regular terminou! Negocia propostas de contrato e escolhe o teu próximo passo na carreira.' +
              '</p>' +
              '<button id="hub-season-end-btn" class="btn btn-primary btn-lg btn-block">NEGOCIAR CONTRATOS</button>' +
            '</div>' +
          '</div>';
      } else if (nextFix) {
        var homeTeam = NSB.data.getTeamById(nextFix.homeId);
        var awayTeam = NSB.data.getTeamById(nextFix.awayId);
        var isCup = nextFix.competition === 'cup';
        var isIntl = nextFix.competition === 'intl';
        var homeMeta = isCup || isIntl ? ('OVR ' + homeTeam.rating + ' · CASA') : (NSB.systems.league.getTeamRank(state, homeTeam.id) + '.º · CASA');
        var awayMeta = isCup || isIntl ? ('OVR ' + awayTeam.rating + ' · FORA') : (NSB.systems.league.getTeamRank(state, awayTeam.id) + '.º · FORA');
        var cardCls = isCup ? 'card-cup' : (isIntl ? 'card-intl' : 'card-hardwood');
        var stampText = getCompetitionStamp(nextFix, state);

        html +=
          '<div class="' + cardCls + '">' +
            '<div class="ticket-strip">' +
              '<span class="ticket-stamp">' + stampText + '</span>' +
              '<span class="pill pill-dark">' + dateStamp + '</span>' +
            '</div>' +
            '<div class="ticket-body">' +
              '<div class="matchup-box">' +
                '<div class="matchup-team">' +
                  NSB.ui.icons.teamCrest(homeTeam, 42) +
                  '<div class="matchup-team-name">' + homeTeam.name + '</div>' +
                  '<div class="matchup-team-meta">' + homeMeta + '</div>' +
                '</div>' +
                '<div class="matchup-vs-wrap">' +
                  '<div class="matchup-vs"><span>VS</span></div>' +
                  '<div class="matchup-div-tag">' + (isCup ? 'TAÇA' : (isIntl ? 'POR' : div.shortName)) + '</div>' +
                '</div>' +
                '<div class="matchup-team">' +
                  NSB.ui.icons.teamCrest(awayTeam, 42) +
                  '<div class="matchup-team-name">' + awayTeam.name + '</div>' +
                  '<div class="matchup-team-meta">' + awayMeta + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="ticket-tear"></div>' +
              '<button id="hub-play-btn" class="btn btn-primary btn-lg btn-block">' +
                NSB.ui.icons.svg('play', 16) + '<span>ENTRAR EM CAMPO</span>' +
              '</button>' +
            '</div>' +
          '</div>';
      }

      // 2. Right Column: Big Broadcast KPIs + Relationships Summary (Pulso NSS)
      html += '<div style="display:flex;flex-direction:column;gap:9px;">';

      html +=
        '<div class="quick-stats-grid cols-3">' +
          '<div class="stat-tile"><div class="stat-val">' + avgPts + '</div><div class="stat-lbl">PTS / JOGO</div></div>' +
          '<div class="stat-tile"><div class="stat-val accent-blue">' + avgAst + '</div><div class="stat-lbl">AST / JOGO</div></div>' +
          '<div class="stat-tile"><div class="stat-val accent-green">' + avgRat + '</div><div class="stat-lbl">NOTA MÉD.</div></div>' +
        '</div>';

      html +=
        '<div class="card" style="margin-bottom:0;">' +
          '<div class="card-title-row">' +
            '<h3 class="card-title">Pulso NSS</h3>' +
            '<span class="pill pill-green">' + profile.easyChancePct + '% Jogadas Fáceis</span>' +
          '</div>' +
          '<div class="nss-pulse-grid">' +
            renderPulseItem('Treinador', p.relations.coach) +
            renderPulseItem('Equipa', p.relations.team) +
            renderPulseItem('Adeptos', p.relations.fans) +
            renderPulseItem(p.partner && p.partner.active ? p.partner.name : 'Pessoal', p.relations.personal) +
          '</div>' +
        '</div>';

      html += '</div>'; // end right column
      html += '</div>'; // end main 2-col grid

      container.innerHTML = html;

      var playBtn = container.querySelector('#hub-play-btn');
      if (playBtn) {
        playBtn.addEventListener('click', function () {
          if (NSB.core.audio) NSB.core.audio.click();
          NSB.ui.router.go('preMatch');
        });
      }
      var dilemmaBtn = container.querySelector('#hub-open-dilemma');
      if (dilemmaBtn) {
        dilemmaBtn.addEventListener('click', function () {
          NSB.ui.modals.event.openDilemma();
        });
      }
      var seasonBtn = container.querySelector('#hub-season-end-btn');
      if (seasonBtn) {
        seasonBtn.addEventListener('click', function () {
          NSB.ui.modals.event.openSeasonEnd();
        });
      }
    }
  };

  function renderPulseItem(label, val) {
    var color = val >= 65 ? 'var(--green)' : (val >= 35 ? 'var(--gold-dark)' : 'var(--red)');
    return (
      '<div class="nss-pulse-item">' +
        NSB.ui.icons.nssFace(val, 24) +
        '<div class="nss-pulse-body">' +
          '<div class="nss-pulse-head">' +
            '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + label + '</span>' +
            '<span style="color:' + color + ';">' + val + '%</span>' +
          '</div>' +
          '<div class="nss-pulse-bar">' +
            '<div class="nss-pulse-fill" style="width:' + val + '%;background:' + color + ';"></div>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }
})(window.NSB);
