(function (NSB) {
  'use strict';

  var subTab = 'table'; // 'table' | 'cup' | 'scorers' | 'career'
  var CUP_STAGE_NAMES = ['Quartos-de-Final', 'Meias-Finais', 'FINAL DA TAÇA'];

  NSB.ui.screens.league = {
    render: function (container, state) {
      var div = NSB.data.getDivision(state.player.divisionId);

      var html =
        '<div class="section-header">' +
          '<h2 class="section-title">' + div.name + '</h2>' +
          '<span class="section-tag">Época ' + state.season.number + '</span>' +
        '</div>' +

        '<div class="subtabs">' +
          subTabBtn('table', 'Tabela') +
          subTabBtn('cup', 'Taça') +
          subTabBtn('scorers', 'Pontos') +
          subTabBtn('career', 'Carreira') +
        '</div>';

      if (subTab === 'table') {
        html +=
          '<div class="card league-table-card">' +
            '<table class="league-table">' +
              '<thead><tr>' +
                '<th>#</th><th>Equipa</th><th class="num-col">J</th><th class="num-col">V</th><th class="num-col">D</th><th class="num-col">Dif</th><th class="num-col">PTS</th>' +
              '</tr></thead>' +
              '<tbody>' +
                state.season.standings.map(function (row, idx) {
                  var t = NSB.data.getTeamById(row.teamId);
                  var isMe = row.teamId === state.player.teamId;
                  var cls = [];
                  if (isMe) cls.push('row-player');
                  if (idx < 2 && state.player.divisionId > 1) cls.push('row-promo');
                  if (idx >= 6 && state.player.divisionId < 3) cls.push('row-releg');
                  var diff = row.pf - row.pa;
                  return (
                    '<tr class="' + cls.join(' ') + '">' +
                      '<td>' + (idx + 1) + '</td>' +
                      '<td>' + t.name + (isMe ? ' ★' : '') + '</td>' +
                      '<td class="num-col">' + row.played + '</td>' +
                      '<td class="num-col">' + row.wins + '</td>' +
                      '<td class="num-col">' + row.losses + '</td>' +
                      '<td class="num-col">' + (diff >= 0 ? '+' + diff : diff) + '</td>' +
                      '<td class="num-col"><strong>' + row.pts + '</strong></td>' +
                    '</tr>'
                  );
                }).join('') +
              '</tbody>' +
            '</table>' +
            '<div style="display:flex;gap:12px;font-size:10.5px;font-weight:700;color:var(--text-muted);padding:8px 10px;background:#F4F1EA;border-top:1.5px solid var(--border-ink);">' +
              (state.player.divisionId > 1 ? '<span style="color:var(--green-dark);">■ Top 2: Subida</span>' : '<span style="color:var(--gold-dark);">★ 1.º: Campeão Nacional</span>') +
              (state.player.divisionId < 3 ? '<span style="color:var(--red);">■ Últimos 2: Descida</span>' : '') +
            '</div>' +
          '</div>';

        // Compact upcoming fixtures below table (with Calendar dates & rest-day gaps!)
        var pid = state.player.teamId;
        var cal = NSB.systems.calendar ? NSB.systems.calendar.ensureCalendar(state) : null;
        html += '<div class="card"><div class="card-title-row"><h3 class="card-title">Calendário da Liga</h3>' +
          (cal ? '<span class="pill pill-dark">Hoje: ' + NSB.systems.calendar.formatShortDate(NSB.systems.calendar.getNextFixtureDay(state)) + '</span>' : '') +
          '</div>';
        if (state.season.pendingSpecialMatch && cal && typeof cal.specialMatchDay === 'number') {
          var sm = state.season.pendingSpecialMatch;
          var sh = NSB.data.getTeamById(sm.homeId);
          var sa = NSB.data.getTeamById(sm.awayId);
          html +=
            '<div class="flex-between" style="padding:6px 6px;border-bottom:1.5px solid var(--border-ink);background:#FEF3C7;border-left:3px solid var(--gold-dark);margin-bottom:2px;gap:6px;">' +
              '<span style="font-family:var(--font-display);font-size:12px;font-weight:900;color:var(--orange-dark);width:48px;">' + NSB.systems.calendar.formatShortDate(cal.specialMatchDay) + '</span>' +
              '<span style="font-size:12px;font-weight:800;flex:1;">' + (sm.competition === 'cup' ? '🏆 ' : '🇵🇹 ') + sh.short + ' vs ' + sa.short + '</span>' +
              '<span class="pill pill-orange">PRÓXIMO</span>' +
            '</div>';
        }
        state.season.fixtures.forEach(function (roundMatches, rIdx) {
          var myMatch = roundMatches.find(function (m) { return m.homeId === pid || m.awayId === pid; });
          if (!myMatch) return;
          var h = NSB.data.getTeamById(myMatch.homeId);
          var a = NSB.data.getTeamById(myMatch.awayId);
          var isNext = rIdx === state.season.round && !state.season.finished && !state.season.pendingSpecialMatch;
          var rDay = cal && cal.roundDays ? cal.roundDays[rIdx] : null;
          var prevDay = cal && cal.roundDays && rIdx > 0 ? cal.roundDays[rIdx - 1] : null;
          var restGap = (rDay !== null && prevDay !== null) ? Math.max(0, rDay - prevDay - 1) : null;
          var restMeta = restGap !== null && NSB.systems.calendar ? NSB.systems.calendar.getRestBadgeMeta(restGap) : null;
          html +=
            '<div class="flex-between" style="padding:6px 6px;border-bottom:1px solid var(--border-subtle);gap:6px;' + (isNext ? 'background:#FFF1EB;border-left:3px solid var(--orange);' : '') + '">' +
              '<span style="font-family:var(--font-display);font-size:12.5px;font-weight:900;color:var(--text-muted);width:26px;">J' + (rIdx + 1) + '</span>' +
              (rDay !== null ? '<span style="font-size:10.5px;font-weight:700;color:var(--text-muted);width:44px;">' + NSB.systems.calendar.formatShortDate(rDay) + '</span>' : '') +
              '<span style="font-size:12px;font-weight:700;flex:1;">' + h.short + ' vs ' + a.short + '</span>' +
              (restMeta && !myMatch.played ? '<span class="pill ' + restMeta.cls + '" style="font-size:9.5px;padding:1px 5px;">' + restMeta.short + '</span>' : '') +
              (myMatch.played
                ? '<span class="pill pill-dark">' + myMatch.homeScore + ' - ' + myMatch.awayScore + '</span>'
                : (isNext ? '<span class="pill pill-orange">PRÓX.</span>' : '')) +
            '</div>';
        });
        html += '</div>';
      } else if (subTab === 'cup') {
        var cup = state.season.cup;
        html +=
          '<div class="card-dark" style="margin-bottom:10px;">' +
            '<div class="flex-between">' +
              '<div>' +
                '<div style="font-family:var(--font-display);font-weight:900;font-size:18px;color:var(--gold);text-transform:uppercase;">Taça Nacional · Época ' + state.season.number + '</div>' +
                '<div style="font-size:11.5px;color:var(--text-light-muted);">Eliminatória com clubes de todas as divisões (Jornadas 3, 7 e 11).</div>' +
              '</div>' +
              '<span class="pill ' + (cup && cup.playerWonCup ? 'pill-gold' : (cup && cup.alive ? 'pill-green' : 'pill-red')) + '">' +
                (cup && cup.playerWonCup ? 'CAMPEÃO!' : (cup && cup.alive ? 'EM PROVA' : 'ELIMINADO')) +
              '</span>' +
            '</div>' +
          '</div>';

        if (cup && cup.stages) {
          cup.stages.forEach(function (stageMatches, sIdx) {
            html +=
              '<div class="card">' +
                '<h3 class="card-title mb-8">' + CUP_STAGE_NAMES[sIdx] + '</h3>' +
                stageMatches.map(function (m) {
                  var ht = NSB.data.getTeamById(m.homeId);
                  var at = NSB.data.getTeamById(m.awayId);
                  var isMe = m.homeId === state.player.teamId || m.awayId === state.player.teamId;
                  return (
                    '<div class="flex-between" style="padding:6px 6px;border-bottom:1px solid var(--border-subtle);' + (isMe ? 'background:#FFF1EB;border-left:3px solid var(--orange);font-weight:800;' : '') + '">' +
                      '<span style="font-size:12px;">' + ht.name + ' vs ' + at.name + '</span>' +
                      (m.played
                        ? '<span class="pill pill-dark">' + m.homeScore + ' - ' + m.awayScore + '</span>'
                        : '<span class="pill pill-orange">A JOGAR</span>') +
                    '</div>'
                  );
                }).join('') +
              '</div>';
          });
        }
      } else if (subTab === 'scorers') {
        var list = state.season.topScorers.slice();
        list.push({
          name: state.player.name + ' (TU)',
          teamId: state.player.teamId,
          points: state.player.seasonStats.points,
          games: state.player.seasonStats.games,
          isPlayer: true
        });
        list.sort(function (a, b) { return b.points - a.points; });

        html +=
          '<div class="card league-table-card">' +
            '<table class="league-table">' +
              '<thead><tr><th>#</th><th>Jogador</th><th>Clube</th><th class="num-col">PTS</th></tr></thead>' +
              '<tbody>' +
                list.map(function (sc, idx) {
                  var t = NSB.data.getTeamById(sc.teamId);
                  return (
                    '<tr class="' + (sc.isPlayer ? 'row-player' : '') + '">' +
                      '<td>' + (idx + 1) + '</td>' +
                      '<td>' + sc.name + '</td>' +
                      '<td>' + t.short + '</td>' +
                      '<td class="num-col"><strong>' + sc.points + '</strong></td>' +
                    '</tr>'
                  );
                }).join('') +
              '</tbody>' +
            '</table>' +
          '</div>';
      } else if (subTab === 'career') {
        var cs = state.player.careerStats;
        var avgRat = cs.games ? (cs.ratingSum / cs.games).toFixed(1) : '—';
        html +=
          '<div class="card">' +
            '<h3 class="card-title mb-8">Totais de Carreira</h3>' +
            '<div class="quick-stats-grid">' +
              '<div class="stat-tile"><div class="stat-val">' + cs.games + '</div><div class="stat-lbl">Jogos</div></div>' +
              '<div class="stat-tile"><div class="stat-val accent-green">' + cs.wins + '</div><div class="stat-lbl">Vitórias</div></div>' +
              '<div class="stat-tile"><div class="stat-val accent-orange">' + cs.points + '</div><div class="stat-lbl">Pontos</div></div>' +
              '<div class="stat-tile"><div class="stat-val accent-blue">' + cs.assists + '</div><div class="stat-lbl">Assist.</div></div>' +
            '</div>' +
            '<div class="quick-stats-grid mt-8">' +
              '<div class="stat-tile"><div class="stat-val">' + (cs.made3 || 0) + '</div><div class="stat-lbl">Triplos</div></div>' +
              '<div class="stat-tile"><div class="stat-val">' + (cs.steals + cs.rebounds) + '</div><div class="stat-lbl">Defesas</div></div>' +
              '<div class="stat-tile"><div class="stat-val">' + cs.mvps + '</div><div class="stat-lbl">MVPs</div></div>' +
              '<div class="stat-tile"><div class="stat-val accent-green">' + avgRat + '</div><div class="stat-lbl">Média</div></div>' +
            '</div>' +
            '<div class="divider"></div>' +
            '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Recorde Pontos num Jogo</span><strong>' + (cs.bestMatchPoints || 0) + ' PTS</strong></div>' +
            '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Recorde Assistências num Jogo</span><strong>' + (cs.bestMatchAssists || 0) + ' AST</strong></div>' +
            '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Duplos-Duplos / Triplos-Duplos</span><strong>' + (cs.doubleDoubles || 0) + ' DD · ' + (cs.tripleDoubles || 0) + ' TD</strong></div>' +
            '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Melhor Nota num Jogo</span><strong>' + (cs.bestMatchRating ? cs.bestMatchRating.toFixed(1) : '—') + '</strong></div>' +
            '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Maior Série de Vitórias</span><strong>' + (cs.bestWinStreak || 0) + ' jogos</strong></div>' +
            '<div class="flex-between" style="font-size:12px;"><span>Internacionalizações Seleção</span><strong>' + (cs.intlCaps || 0) + ' (' + (cs.intlPoints || 0) + ' PTS)</strong></div>' +
          '</div>' +

          '<div class="card-dark">' +
            '<div class="card-title-row">' +
              '<h3 class="card-title" style="color:var(--gold);">Sala de Troféus</h3>' +
              '<span class="pill pill-gold">' + cs.trophies + '</span>' +
            '</div>' +
            (state.player.trophyHistory && state.player.trophyHistory.length
              ? state.player.trophyHistory.map(function (tr) {
                  var t = NSB.data.getTeamById(tr.teamId);
                  return '<div class="flex-between" style="font-size:12px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08);"><span>' + tr.title + ' (' + t.short + ')</span><span style="color:var(--gold);">Época ' + tr.season + '</span></div>';
                }).join('')
              : '<div style="font-size:11.5px;color:var(--text-light-muted);">Ainda sem troféus. Vence a Liga ou a Taça Nacional!</div>') +
          '</div>' +

          '<div class="card">' +
            '<h3 class="card-title mb-8">Histórico de Clubes</h3>' +
            (state.player.clubHistory || []).map(function (ch) {
              var t = NSB.data.getTeamById(ch.teamId);
              var d = NSB.data.getDivision(ch.divisionId);
              return '<div class="flex-between" style="font-size:12px;padding:4px 0;border-bottom:1px solid var(--border-subtle);"><strong>' + t.name + '</strong><span class="text-muted">Ép. ' + ch.season + ' · ' + d.shortName + '</span></div>';
            }).join('') +
          '</div>';
      }

      container.innerHTML = html;

      container.querySelectorAll('[data-subtab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          subTab = btn.getAttribute('data-subtab');
          NSB.ui.screens.league.render(container, NSB.core.store.getState());
        });
      });
    }
  };

  function subTabBtn(id, label) {
    return '<button class="subtab-btn ' + (subTab === id ? 'active' : '') + '" data-subtab="' + id + '">' + label + '</button>';
  }
})(window.NSB);
