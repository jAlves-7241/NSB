(function (NSB) {
  'use strict';

  function fmtDelta(val, suffix) {
    var sign = val > 0 ? '+' : '';
    var cls = val > 0 ? 'pill-green' : (val < 0 ? 'pill-red' : 'pill-dark');
    return '<span class="pill ' + cls + '">' + sign + val + (suffix || '') + '</span>';
  }

  NSB.ui.screens.postMatch = {
    render: function (container, state) {
      var s = state.lastMatchSummary;
      if (!s) {
        NSB.ui.router.go('hub');
        return;
      }

      var home = NSB.data.getTeamById(s.fixture.homeId);
      var away = NSB.data.getTeamById(s.fixture.awayId);
      var compPrefix = s.competition === 'cup' ? 'TAÇA · ' : (s.competition === 'intl' ? 'SELEÇÃO · ' : 'LIGA · ');
      var otTag = s.wentToOvertime ? ' (OT)' : '';
      var kickerText = compPrefix + (s.won ? 'VITÓRIA FINAL' : 'DERROTA FINAL') + otTag;

      var quote;
      if (s.didNotPlay) {
        quote = '"Decisão técnica: ' + state.player.name + ' não saiu do banco. É preciso subir o nível nos treinos ou procurar mais minutos noutro clube."';
      } else if (s.tripleDouble) {
        quote = '"HISTÓRICO!! TRIPLO-DUPLO de ' + state.player.name + ' (' + s.stats.points + ' PTS, ' + s.stats.assists + ' AST, ' + s.stats.rebounds + ' REB)!"';
      } else if (s.doubleDouble) {
        quote = '"DUPLO-DUPLO de categoria! ' + state.player.name + ' dominou a partida em ' + (s.stats.minutes || 0) + ' minutos!"';
      } else if (s.mvp) {
        quote = '"Exibição de gala! ' + state.player.name + ' carregou a equipa para o destaque da jornada!"';
      } else if (s.won) {
        quote = '"Triunfo sólido! ' + state.player.name + ' contribuiu com ' + s.stats.points + ' PTS e ' + s.stats.assists + ' AST em ' + (s.stats.minutes || 0) + ' min."';
      } else {
        quote = '"Noite difícil em campo, mas ainda há margem para dar a volta já na próxima jornada."';
      }

      var pm = typeof s.stats.plusMinus === 'number' ? s.stats.plusMinus : 0;
      var pmTxt = pm > 0 ? ('+' + pm) : String(pm);
      var pmCls = pm > 0 ? 'accent-green' : (pm < 0 ? 'accent-orange' : '');
      var fgTxt = (s.stats.fgm || 0) + '/' + (s.stats.fga || 0);

      var qTableHtml = '';
      if (s.quarterScores && s.quarterScores.home && s.quarterScores.home.length) {
        var qs = s.quarterScores;
        qTableHtml = '<div class="quarter-strip" style="margin-top:8px;border:1.5px solid #000;">';
        for (var q = 0; q < qs.home.length; q++) {
          var ql = q < 4 ? ('Q' + (q + 1)) : ('OT' + (q - 3));
          qTableHtml +=
            '<div class="q-cell">' +
              '<span class="q-lbl">' + ql + '</span>' +
              '<span class="q-val">' + qs.home[q] + '-' + qs.away[q] + '</span>' +
            '</div>';
        }
        qTableHtml += '</div>';
      }

      var badgesHtml = '';
      if (s.didNotPlay) badgesHtml += '<span class="pill pill-red">DNP · NÃO UTILIZADO</span> ';
      if (s.fouledOut) badgesHtml += '<span class="pill pill-red">EXCLUÍDO (5 FALTAS)</span> ';
      if (s.tripleDouble) badgesHtml += '<span class="pill pill-gold">👑 TRIPLO-DUPLO</span> ';
      else if (s.doubleDouble) badgesHtml += '<span class="pill pill-cyan">⭐ DUPLO-DUPLO</span> ';
      if (s.loadManagement) badgesHtml += '<span class="pill pill-green">🛡️ LOAD MGMT</span> ';
      if (s.stats.clutchPoints > 0) badgesHtml += '<span class="pill pill-orange">🔥 ' + s.stats.clutchPoints + ' PTS CLUTCH</span> ';

      var html =
        '<div class="post-hero ' + (s.won ? 'win' : 'loss') + '">' +
          '<div class="post-hero-top">' +
            '<div>' +
              '<div class="post-hero-kicker">' + kickerText + '</div>' +
              '<div class="post-hero-score">' + home.short + ' ' + s.homeScore + ' — ' + s.awayScore + ' ' + away.short + '</div>' +
            '</div>' +
            '<div class="post-rating-box">' +
              '<div class="post-rating-val">' + (s.didNotPlay ? 'DNP' : s.rating.toFixed(1)) + '</div>' +
              '<div class="post-rating-lbl">' + (s.didNotPlay ? 'BANCO' : (s.mvp ? '★ MVP' : 'NOTA')) + '</div>' +
            '</div>' +
          '</div>' +
          qTableHtml +
        '</div>' +

        '<div class="card">' +
          '<div class="editorial-quote">' + quote + '</div>' +
          (badgesHtml ? '<div style="margin-bottom:8px;display:flex;gap:5px;flex-wrap:wrap;">' + badgesHtml + '</div>' : '') +
          '<h3 class="card-title mb-8">Ficha de Jogo (Box Score)</h3>' +
          '<div class="quick-stats-grid">' +
            '<div class="stat-tile"><div class="stat-val">' + (s.stats.minutes || 0) + '\'</div><div class="stat-lbl">MIN</div></div>' +
            '<div class="stat-tile"><div class="stat-val">' + s.stats.points + '</div><div class="stat-lbl">PTS</div></div>' +
            '<div class="stat-tile"><div class="stat-val accent-blue">' + s.stats.assists + '</div><div class="stat-lbl">AST</div></div>' +
            '<div class="stat-tile"><div class="stat-val ' + pmCls + '">' + pmTxt + '</div><div class="stat-lbl">+/-</div></div>' +
          '</div>' +
          '<div class="quick-stats-grid mt-8">' +
            '<div class="stat-tile"><div class="stat-val accent-orange">' + s.stats.rebounds + '</div><div class="stat-lbl">REB</div></div>' +
            '<div class="stat-tile"><div class="stat-val accent-green">' + (s.stats.steals + (s.stats.blocks || 0)) + '</div><div class="stat-lbl">STL/BLK</div></div>' +
            '<div class="stat-tile"><div class="stat-val" style="font-size:17px;">' + fgTxt + '</div><div class="stat-lbl">FG</div></div>' +
            '<div class="stat-tile"><div class="stat-val">' + (s.stats.fouls || 0) + '</div><div class="stat-lbl">FALTAS</div></div>' +
          '</div>' +
          (s.skillGains.length
            ? '<div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap;">' +
                s.skillGains.map(function (g) {
                  var meta = NSB.systems.training.SKILL_META.find(function (m) { return m.key === g.key; });
                  return '<span class="pill pill-green">+' + g.delta + ' ' + (meta ? meta.label : g.key) + '</span>';
                }).join('') +
              '</div>'
            : '') +
        '</div>' +

        '<div class="grid-2-responsive mb-8">' +
          '<div class="card">' +
            '<h3 class="card-title mb-8">Prémios & Relações</h3>' +
            '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Salário de Jogo</span><strong>+€' + s.finance.baseWage + '</strong></div>' +
            (s.finance.winBonus ? '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Prémio de Vitória / Prova</span><strong>+€' + s.finance.winBonus + '</strong></div>' : '') +
            (s.finance.pointBonus ? '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Bónus por Pontos/Assist.</span><strong>+€' + s.finance.pointBonus + '</strong></div>' : '') +
            (s.finance.sponsorPay ? '<div class="flex-between" style="font-size:12px;margin-bottom:4px;"><span>Patrocinador</span><strong>+€' + s.finance.sponsorPay + '</strong></div>' : '') +
            (s.finance.staffFee ? '<div class="flex-between" style="font-size:12px;margin-bottom:4px;color:var(--red);"><span>Comissão Staff</span><strong>-€' + s.finance.staffFee + '</strong></div>' : '') +
            '<div class="divider"></div>' +
            '<div class="flex-between" style="font-size:14px;font-weight:800;margin-bottom:10px;"><span>Líquido Recebido</span><span style="color:var(--green-dark);">+€' + s.finance.total + '</span></div>' +

            '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;font-size:12px;font-weight:700;">' +
              '<div class="flex-between"><span>Treinador</span>' + fmtDelta(s.deltas.coach, '%') + '</div>' +
              '<div class="flex-between"><span>Equipa</span>' + fmtDelta(s.deltas.team, '%') + '</div>' +
              '<div class="flex-between"><span>Adeptos</span>' + fmtDelta(s.deltas.fans, '%') + '</div>' +
              '<div class="flex-between"><span>Energia</span>' + fmtDelta(s.deltas.energy, '%') + '</div>' +
            '</div>' +
          '</div>' +

          '<div class="card-dark">' +
            '<h3 class="card-title mb-8" style="color:var(--gold);">Resultados da Jornada</h3>' +
            s.roundLog.map(function (m) {
              var ht = NSB.data.getTeamById(m.homeId);
              var at = NSB.data.getTeamById(m.awayId);
              return (
                '<div class="flex-between" style="font-size:12.5px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08);' + (m.isPlayerMatch ? 'color:var(--gold);font-weight:800;' : '') + '">' +
                  '<span>' + ht.short + ' vs ' + at.short + '</span>' +
                  '<span style="font-family:var(--font-display);font-size:15px;font-weight:900;">' + m.homeScore + ' - ' + m.awayScore + '</span>' +
                '</div>'
              );
            }).join('') +
          '</div>' +
        '</div>' +

        renderEnergyRecoveryCard(s.energyReport) +

        '<button id="pm-continue-btn" class="btn btn-primary btn-lg btn-block">CONTINUAR CARREIRA →</button>';

      container.innerHTML = html;

      container.querySelector('#pm-continue-btn').addEventListener('click', function () {
        var st = NSB.core.store.getState();
        NSB.ui.router.go('hub');
        if (st.season.finished) {
          NSB.ui.modals.event.openSeasonEnd();
        } else if (st.pendingEvent) {
          NSB.ui.modals.event.openDilemma();
        }
      });
    }
  };

  function renderEnergyRecoveryCard(er) {
    if (!er) return '';
    var rr = er.restReport;
    var endCol = er.finalEnergy >= 60 ? 'var(--green)' : (er.finalEnergy >= 35 ? 'var(--gold)' : 'var(--red)');
    var loadTxt = er.matchLoadDelta > 0 ? ('+' + er.matchLoadDelta) : String(er.matchLoadDelta);
    return (
      '<div class="card" style="margin-bottom:10px;">' +
        '<div class="card-title-row">' +
          '<h3 class="card-title">Energia & Recuperação</h3>' +
          (rr && !rr.isSeasonDone
            ? '<span class="pill ' + rr.restMeta.cls + '">📅 ' + rr.nextDateLabel + ' · ' + rr.restMeta.short + '</span>'
            : '<span class="pill pill-gold">FIM DE ÉPOCA</span>') +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:4px;font-size:12px;">' +
          '<div class="flex-between"><span>Desgaste no Jogo (' + er.startEnergy + '% → ' + er.endEnergy + '%)</span><strong style="color:' + (er.matchDelta < 0 ? 'var(--red)' : 'var(--text-muted)') + ';">' + (er.matchDelta > 0 ? '+' : '') + er.matchDelta + '%⚡</strong></div>' +
          '<div class="flex-between"><span>Carga Física no Jogo</span><strong style="color:' + (er.matchLoadDelta > 0 ? 'var(--orange-dark)' : 'var(--green-dark)') + ';">' + loadTxt + ' Carga</strong></div>' +
          (rr && !rr.isSeasonDone
            ? '<div class="divider" style="margin:4px 0;"></div>' +
              '<div class="flex-between"><span>Descanso Natural (' + rr.restMeta.label + ')</span><strong style="color:var(--green-dark);">+' + rr.baseEnergy + '%⚡' + (rr.baseLoadClear > 0 ? ' · -' + rr.baseLoadClear + ' Carga' : (rr.b2bLoadPenalty > 0 ? ' · +' + rr.b2bLoadPenalty + ' Carga B2B' : '')) + '</strong></div>' +
              (rr.passiveEnergy > 0 || rr.passiveLoadClear > 0
                ? '<div class="flex-between"><span>Lifestyle & Preparador Físico</span><strong style="color:var(--cyan);">+' + rr.passiveEnergy + '%⚡' + (rr.passiveLoadClear > 0 ? ' · -' + rr.passiveLoadClear + ' Carga' : '') + '</strong></div>'
                : '') +
              '<div class="divider" style="margin:4px 0;"></div>' +
              '<div class="flex-between" style="font-weight:800;font-size:13px;">' +
                '<span>Pronto para o próximo jogo</span>' +
                '<span style="color:' + endCol + ';">' + er.finalEnergy + '%⚡ · Carga ' + er.finalLoad + '</span>' +
              '</div>'
            : '') +
        '</div>' +
      '</div>'
    );
  }
})(window.NSB);
