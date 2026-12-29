(function (NSB) {
  'use strict';

  function esc(value) {
    if (value === undefined || value === null) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function numOr(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  function resolveTeam(teamId) {
    var team = null;
    if (teamId !== undefined && teamId !== null) {
      if (NSB.data && typeof NSB.data.getTeamById === 'function') {
        team = NSB.data.getTeamById(teamId);
      }
      if (!team && NSB.data && typeof NSB.data.getWorldClub === 'function') {
        team = NSB.data.getWorldClub(teamId);
      }
    }
    if (!team) {
      team = { id: teamId, name: 'Equipa', short: '—', rating: 0 };
    }
    return team;
  }

  function validPositiveNumber(value) {
    var n = Number(value);
    return value !== undefined && value !== null && value !== '' && isFinite(n) && n > 0 ? n : null;
  }

  var COMP_FALLBACK_SHORT = {
    euroleague: 'EL',
    eurocup: 'EC',
    fiba_bcl: 'BCL',
    fiba_europe_cup: 'FEC',
    fiba_windows: 'INT',
    fiba_eurobasket: 'EURO',
    fiba_world_cup: 'MUND',
    fiba_olympics: 'OLIM'
  };

  function getIntlIdentity(state) {
    var isWorld = Boolean(NSB.core && typeof NSB.core.isWorldSave === 'function' && NSB.core.isWorldSave(state));
    var p = (state && state.player) || {};
    var natId = p.nationality || p.countryId;
    var country = null;
    if (natId && NSB.data && typeof NSB.data.getCountry === 'function') {
      country = NSB.data.getCountry(natId);
    }
    if (!country && NSB.systems && NSB.systems.europe && typeof NSB.systems.europe.getPlayerNationalTeam === 'function') {
      var nt = null;
      try { nt = NSB.systems.europe.getPlayerNationalTeam(state); } catch (e) { nt = null; }
      if (nt) {
        if (nt.countryId && NSB.data && typeof NSB.data.getCountry === 'function') {
          country = NSB.data.getCountry(nt.countryId);
        }
        if (!country) {
          return { flag: nt.flag || '🌍', short: nt.short || 'INT' };
        }
      }
    }
    if (country) {
      return {
        flag: country.flag || (country.id === 'prt' ? '🇵🇹' : '🌍'),
        short: country.short || (country.id === 'prt' ? 'POR' : 'INT')
      };
    }
    if (!isWorld || p.countryId === 'prt') return { flag: '🇵🇹', short: 'POR' };
    return { flag: '🌍', short: 'INT' };
  }

  function getCompInfo(compId) {
    if (compId === undefined || compId === null || compId === '') return {};
    if (NSB.data && typeof NSB.data.getCompetition === 'function') {
      try {
        var raw = NSB.data.getCompetition(compId);
        if (raw && typeof raw === 'object') return raw;
        if (typeof raw === 'string' && raw !== '') return { name: raw };
      } catch (e) {
        return {};
      }
    }
    return {};
  }

  function getCompShortName(compId, fallback) {
    var info = getCompInfo(compId);
    var short = info.shortName !== undefined && info.shortName !== null && String(info.shortName) !== ''
      ? String(info.shortName)
      : (info.short !== undefined && info.short !== null && String(info.short) !== ''
        ? String(info.short)
        : (info.abbr !== undefined && info.abbr !== null && String(info.abbr) !== '' ? String(info.abbr) : ''));
    if (short) return short;
    return fallback || COMP_FALLBACK_SHORT[compId] || '—';
  }

  function stageLabelFromFix(fix, fallback) {
    if (!fix || typeof fix !== 'object') return fallback || 'FASE';
    var keys = ['stageName', 'stageLabel', 'roundName', 'roundLabel', 'stage', 'round', 'shortLabel', 'phase'];
    for (var i = 0; i < keys.length; i++) {
      var val = fix[keys[i]];
      if (val === undefined || val === null || val === '') continue;
      if (typeof val === 'object') continue;
      var text = String(val).trim();
      if (text) return text;
    }
    return fallback || 'FASE';
  }

  function getCompetitionStamp(nextFix, state) {
    var fix = nextFix || {};
    var comp = fix.competition || 'league';
    if (comp === 'cup') {
      var cupStages = ['QUARTOS', 'MEIAS', 'FINAL'];
      var cupStageName = (fix.stageName !== undefined && fix.stageName !== null && fix.stageName !== '')
        ? String(fix.stageName)
        : '';
      var stageLabel = cupStageName || ((typeof fix.stageIndex === 'number' && cupStages[fix.stageIndex])
        ? cupStages[fix.stageIndex]
        : 'ELIMINATÓRIA');
      return 'TAÇA · ' + stageLabel;
    }
    if (comp === 'league_cup') {
      return 'TAÇA DA LIGA · ' + (fix.shortLabel || 'RONDA');
    }
    if (comp === 'supercup') {
      var scStage = (fix.stageName !== undefined && fix.stageName !== null && fix.stageName !== '')
        ? String(fix.stageName)
        : 'FINAL';
      return 'SUPERTAÇA · ' + scStage;
    }
    if (comp === 'playoffs') {
      var poStage = (fix.stageName !== undefined && fix.stageName !== null && fix.stageName !== '')
        ? String(fix.stageName)
        : ((fix.shortLabel !== undefined && fix.shortLabel !== null && fix.shortLabel !== '')
          ? String(fix.shortLabel)
          : 'RONDA');
      var poText = 'PLAYOFFS · ' + poStage;
      var bo = Number(fix.bestOf);
      if (isFinite(bo) && bo > 1) {
        var gameNum = validPositiveNumber(fix.gameNum);
        var seriesScore = (fix.seriesScore !== undefined && fix.seriesScore !== null && fix.seriesScore !== '')
          ? String(fix.seriesScore)
          : '';
        if (gameNum !== null) poText += ' · J' + gameNum;
        if (seriesScore) poText += (gameNum !== null ? ' (' + seriesScore + ')' : ' · ' + seriesScore);
      }
      return poText;
    }
    if (comp === 'intl') {
      return 'SELEÇÃO · JOGO INT.';
    }
    if (comp === 'euroleague') return 'EUROLEAGUE · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'eurocup') return 'EUROCUP · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'fiba_bcl') return 'FIBA BCL · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'fiba_europe_cup') return 'FIBA EC · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'fiba_windows') return 'FIBA · QUALIFICAÇÃO';
    if (comp === 'fiba_eurobasket') return 'EUROBASKET · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'fiba_world_cup') return 'MUNDIAL FIBA · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'fiba_olympics') return 'JOGOS OLÍMPICOS · ' + stageLabelFromFix(fix, 'FASE');
    return 'CAMPEONATO · JORNADA ' + (numOr(state && state.season && state.season.round, 0) + 1);
  }

  var QUICK_SIM_STOP_INFO = {
    key_match: { toast: '🔥 O próximo jogo já é um Jogo Chave!', label: 'Jogo Chave' },
    low_energy: { toast: '⚡ Energia baixa (<35%) — recupera antes de simular.', label: 'Energia < 35%' },
    high_fatigue: { toast: '😓 Fadiga acumulada elevada — descansa antes de simular.', label: 'Fadiga Elevada' },
    pending_event: { toast: '📰 Resolve o dilema pendente primeiro.', label: 'Dilema Pendente' },
    dilemma: { toast: '📰 Resolve o dilema pendente primeiro.', label: 'Dilema Pendente' },
    knockout_locked: { toast: '🔒 Eliminatória apenas jogável.', label: 'Eliminatória' },
    season_finished: { toast: '🏁 Fim de Época — não há mais jogos para simular.', label: 'Fim de Época' },
    policy_disabled: { toast: '⛔ Simulação rápida desativada nas Opções.', label: 'Simulação Desativada' },
    no_fixture: { toast: '📅 Não há próximo jogo para simular.', label: 'Sem Próximo Jogo' },
    max_games: { toast: '⏭️ Limite de jogos consecutivos atingido.', label: 'Limite de Jogos' },
    sim_failed: { toast: '⚠️ Não foi possível simular o jogo.', label: 'Falha na Simulação' }
  };

  function normalizeQuickSimStopReason(reason) {
    var raw = (reason === undefined || reason === null) ? '' : String(reason).trim().toLowerCase();
    if (!raw) return 'sim_failed';
    if (QUICK_SIM_STOP_INFO[raw]) return raw;
    if (raw.indexOf('fatigue') !== -1 || raw.indexOf('fadiga') !== -1 || raw.indexOf('carga') !== -1) return 'high_fatigue';
    if (raw.indexOf('energy') !== -1 || raw.indexOf('energia') !== -1) return 'low_energy';
    if (raw.indexOf('dilemma') !== -1 || raw.indexOf('dilema') !== -1 || raw.indexOf('event') !== -1) return 'dilemma';
    if (raw.indexOf('knockout') !== -1 || raw.indexOf('eliminat') !== -1) return 'knockout_locked';
    if (raw.indexOf('key') !== -1 || raw.indexOf('chave') !== -1) return 'key_match';
    if (raw.indexOf('season') !== -1 || raw.indexOf('epoca') !== -1 || raw.indexOf('época') !== -1) return 'season_finished';
    if (raw.indexOf('policy') !== -1 || raw === 'off' || raw.indexOf('desativ') !== -1) return 'policy_disabled';
    if (raw.indexOf('fixture') !== -1 || raw.indexOf('jogo') !== -1) return 'no_fixture';
    if (raw.indexOf('max') !== -1 || raw.indexOf('limit') !== -1) return 'max_games';
    return 'sim_failed';
  }

  function quickSimStopInfo(reason) {
    return QUICK_SIM_STOP_INFO[normalizeQuickSimStopReason(reason)] || QUICK_SIM_STOP_INFO.sim_failed;
  }

  function firstFiniteNumber(values) {
    for (var i = 0; i < values.length; i++) {
      var v = values[i];
      if (v === undefined || v === null || v === '') continue;
      var n = Number(v);
      if (isFinite(n)) return n;
    }
    return null;
  }

  function firstNonEmptyString(values) {
    for (var i = 0; i < values.length; i++) {
      var v = values[i];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number' && isFinite(v)) return String(v);
    }
    return '';
  }

  function summarySideName(teamId, fallbackValues) {
    if (teamId !== undefined && teamId !== null && teamId !== '') {
      var team = resolveTeam(teamId);
      var label = firstNonEmptyString([team && team.short, team && team.name]);
      if (label) return label;
    }
    return firstNonEmptyString(fallbackValues) || '—';
  }

  function getQuickSimSummaryInfo(summary, myTeamId) {
    var m = (summary && typeof summary === 'object') ? summary : null;
    if (!m) return null;
    var fx = (m.fixture && typeof m.fixture === 'object') ? m.fixture : m;
    var homeObj = (fx.home && typeof fx.home === 'object') ? fx.home : null;
    var awayObj = (fx.away && typeof fx.away === 'object') ? fx.away : null;

    var homeId = fx.homeId;
    if (homeId === undefined || homeId === null) homeId = fx.homeTeamId;
    if ((homeId === undefined || homeId === null) && homeObj) homeId = homeObj.id;
    if ((homeId === undefined || homeId === null) && m.homeId !== undefined) homeId = m.homeId;

    var awayId = fx.awayId;
    if (awayId === undefined || awayId === null) awayId = fx.awayTeamId;
    if ((awayId === undefined || awayId === null) && awayObj) awayId = awayObj.id;
    if ((awayId === undefined || awayId === null) && m.awayId !== undefined) awayId = m.awayId;

    var homeName = summarySideName(homeId, [
      homeObj && homeObj.short, homeObj && homeObj.name,
      fx.homeShort, fx.homeName, m.homeShort, m.homeName,
      typeof fx.home === 'string' ? fx.home : ''
    ]);
    var awayName = summarySideName(awayId, [
      awayObj && awayObj.short, awayObj && awayObj.name,
      fx.awayShort, fx.awayName, m.awayShort, m.awayName,
      typeof fx.away === 'string' ? fx.away : ''
    ]);

    var scoreSources = [
      m, fx, m.result, m.matchResult, m.score,
      (m.result && typeof m.result === 'object') ? m.result.score : null,
      (m.result && typeof m.result === 'object') ? m.result.fixture : null
    ];
    var homeScore = null;
    var awayScore = null;
    for (var sIdx = 0; sIdx < scoreSources.length; sIdx++) {
      var src = scoreSources[sIdx];
      if (!src || typeof src !== 'object') continue;
      var h = firstFiniteNumber([src.homeScore, src.homePoints, src.homePts, src.scoreHome, src.home]);
      var a = firstFiniteNumber([src.awayScore, src.awayPoints, src.awayPts, src.scoreAway, src.away]);
      if (h !== null && a !== null) {
        homeScore = Math.round(h);
        awayScore = Math.round(a);
        break;
      }
    }

    var won = null;
    if (typeof m.won === 'boolean') won = m.won;
    else if (m.result && typeof m.result.won === 'boolean') won = m.result.won;
    else if (homeScore !== null && awayScore !== null && myTeamId !== undefined && myTeamId !== null) {
      if (homeId !== undefined && homeId !== null && String(homeId) === String(myTeamId)) won = homeScore > awayScore;
      else if (awayId !== undefined && awayId !== null && String(awayId) === String(myTeamId)) won = awayScore > homeScore;
    }

    var stats = (m.stats && typeof m.stats === 'object') ? m.stats : {};
    var pts = firstFiniteNumber([stats.points, m.points, m.pts]);

    var hasData = Boolean(
      (homeId !== undefined && homeId !== null) ||
      (awayId !== undefined && awayId !== null) ||
      homeName !== '—' || awayName !== '—' ||
      homeScore !== null || awayScore !== null ||
      pts !== null || won !== null
    );
    if (!hasData) return null;

    return {
      homeName: homeName,
      awayName: awayName,
      homeScore: homeScore,
      awayScore: awayScore,
      won: won,
      pts: pts
    };
  }

  function renderQuickSimMatchRow(summary, myTeamId) {
    var info = getQuickSimSummaryInfo(summary, myTeamId);
    if (!info) return '';
    var scoreTxt = (info.homeScore !== null && info.awayScore !== null)
      ? (info.homeScore + '-' + info.awayScore)
      : '—';
    var pillCls = info.won === true ? 'pill-green' : (info.won === false ? 'pill-red' : 'pill-dark');
    var pillTxt = info.won === true ? 'V' : (info.won === false ? 'D' : '•');
    var ptsHtml = info.pts !== null
      ? '<span style="color:var(--text-muted);font-size:10.5px;flex-shrink:0;">' + Math.round(info.pts) + ' PTS</span>'
      : '';
    return (
      '<div class="flex-between" style="padding:5px 8px;border-bottom:1px solid var(--border-subtle);gap:6px;">' +
        '<span style="font-size:11.5px;font-weight:700;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
          esc(info.homeName) + ' <span style="color:var(--text-muted);">vs</span> ' + esc(info.awayName) +
        '</span>' +
        '<span style="font-family:var(--font-display);font-size:12px;font-weight:900;flex-shrink:0;">' + esc(scoreTxt) + '</span>' +
        '<span class="pill ' + pillCls + '" style="font-size:9.5px;padding:1px 5px;flex-shrink:0;">' + pillTxt + '</span>' +
        ptsHtml +
      '</div>'
    );
  }

  function openQuickSimSummaryModal(batch, myTeamId) {
    var safeBatch = (batch && typeof batch === 'object') ? batch : {};
    var games = Math.max(0, Math.round(numOr(safeBatch.gamesSimmed, 0)));
    var wins = Math.max(0, Math.round(numOr(safeBatch.wins, 0)));
    var losses = Math.max(0, Math.round(numOr(safeBatch.losses, 0)));
    var avgPtsTxt = numOr(safeBatch.avgPts, 0).toFixed(1);
    var avgAstTxt = numOr(safeBatch.avgAst, 0).toFixed(1);
    var avgRebTxt = numOr(safeBatch.avgReb, 0).toFixed(1);
    var avgRatingTxt = numOr(safeBatch.avgRating, 0).toFixed(1);
    var cash = Math.round(numOr(safeBatch.cashEarned, 0));
    var startEnergy = Math.round(numOr(safeBatch.startEnergy, 0));
    var endEnergy = Math.round(numOr(safeBatch.endEnergy, 0));
    var stopInfo = quickSimStopInfo(safeBatch.stopReason);
    var matches = Array.isArray(safeBatch.matches) ? safeBatch.matches : [];

    var rowsHtml = '';
    for (var i = 0; i < matches.length; i++) {
      rowsHtml += renderQuickSimMatchRow(matches[i], myTeamId);
    }
    if (!rowsHtml) {
      rowsHtml = '<div style="font-size:11.5px;color:var(--text-muted);padding:6px 8px;">Sem registo detalhado dos jogos.</div>';
    }

    NSB.ui.router.showModal(function (modalEl, close) {
      modalEl.innerHTML =
        '<div class="modal-banner">⏩ RESUMO DE SIMULAÇÃO</div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">' +
          '<div style="font-size:12.5px;font-weight:700;">' + games + ' ' + (games === 1 ? 'jogo simulado' : 'jogos simulados') + '</div>' +
          '<span class="pill pill-dark">' + wins + 'V - ' + losses + 'D</span>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:8px;">' +
          '<div class="stat-tile"><div class="stat-val">' + esc(avgPtsTxt) + '</div><div class="stat-lbl">PTS</div></div>' +
          '<div class="stat-tile"><div class="stat-val accent-blue">' + esc(avgAstTxt) + '</div><div class="stat-lbl">AST</div></div>' +
          '<div class="stat-tile"><div class="stat-val accent-green">' + esc(avgRebTxt) + '</div><div class="stat-lbl">REB</div></div>' +
          '<div class="stat-tile"><div class="stat-val">' + esc(avgRatingTxt) + '</div><div class="stat-lbl">NOTA</div></div>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">' +
          '<span class="pill pill-green">💰 +€' + esc(cash) + '</span>' +
          '<span class="pill pill-dark">⚡ ' + esc(startEnergy + '% → ' + endEnergy + '%') + '</span>' +
          '<span class="pill pill-orange">📈 0.6× XP</span>' +
        '</div>' +
        '<div style="font-size:11.5px;margin-bottom:8px;padding:6px 8px;background:#F6F3EA;border-radius:8px;">' +
          '<strong>Paragem:</strong> ' + esc(stopInfo.label) +
        '</div>' +
        '<div style="border:1.5px solid #000;border-radius:10px;overflow:hidden;margin-bottom:10px;max-height:190px;overflow-y:auto;">' +
          rowsHtml +
        '</div>' +
        '<button class="btn btn-primary btn-block" id="sim-summary-continue">CONTINUAR</button>';

      var continueBtn = modalEl.querySelector('#sim-summary-continue');
      if (continueBtn) {
        continueBtn.addEventListener('click', function () {
          if (NSB.core.audio) NSB.core.audio.click();
          close();
          NSB.ui.router.go('hub');
        });
      }
    });
  }

  NSB.ui.screens.hub = {
    render: function (container, state) {
      var p = state.player;
      var isWorld = Boolean(typeof NSB.core.isWorldSave === 'function' && NSB.core.isWorldSave(state));
      var div = null;
      if (isWorld && NSB.data && typeof NSB.data.getWorldDivision === 'function') {
        div = NSB.data.getWorldDivision(p.divisionId);
      }
      if (!div && NSB.data && typeof NSB.data.getDivision === 'function') {
        div = NSB.data.getDivision(p.divisionId);
      }
      if (!div) div = { name: 'Liga', shortName: 'LIGA' };
      var country = (isWorld && p.countryId && NSB.data && typeof NSB.data.getCountry === 'function')
        ? NSB.data.getCountry(p.countryId)
        : null;
      var flagPrefix = country && country.flag ? String(country.flag) + ' ' : '';
      var divShort = (div.shortName !== undefined && div.shortName !== null && div.shortName !== '')
        ? String(div.shortName)
        : ((div.name !== undefined && div.name !== null && div.name !== '') ? String(div.name) : 'LIGA');
      var leagueBadge = (isWorld ? flagPrefix : '') + divShort;

      var rank = numOr(NSB.systems.league.getTeamRank(state, p.teamId), '—');
      var nextFix = NSB.systems.league.getPlayerNextFixture(state);
      var hubCanSim = null;
      var profile = NSB.core.getDynamicProfile(state) || {};
      var dilemma = NSB.systems.event.getPendingDilemma(state);
      var sched = NSB.systems.calendar ? NSB.systems.calendar.getScheduleInfo(state) : null;
      var dateStamp = (sched && sched.dateLabel)
        ? ('📅 ' + sched.dateLabel)
        : ('ÉPOCA ' + numOr(state.season && state.season.number, 1));

      var stats = p.seasonStats || {};
      var games = numOr(stats.games, 0);
      var avgPts = games ? (numOr(stats.points, 0) / games).toFixed(1) : '0.0';
      var avgAst = games ? (numOr(stats.assists, 0) / games).toFixed(1) : '0.0';
      var avgRat = games ? (numOr(stats.ratingSum, 0) / games).toFixed(1) : '—';

      var html = '';

      // Breaking News Dilemma Ribbon
      if (dilemma) {
        html +=
          '<div class="breaking-ribbon">' +
            '<div style="min-width:0;font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
              '<span class="breaking-tag">BREAKING</span>' + esc(dilemma.title) +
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
              '<span class="ticket-stamp">FIM DA ÉPOCA ' + esc(numOr(state.season.number, 1)) + '</span>' +
              '<span class="pill pill-dark">' + esc(rank) + '.º LUGAR</span>' +
            '</div>' +
            '<div class="ticket-body">' +
              '<p style="font-size:12.5px;font-weight:600;margin:0 0 10px;">' +
                'A época regular terminou! Negocia propostas de contrato e escolhe o teu próximo passo na carreira.' +
              '</p>' +
              '<button id="hub-season-end-btn" class="btn btn-primary btn-lg btn-block">NEGOCIAR CONTRATOS</button>' +
            '</div>' +
          '</div>';
      } else if (nextFix) {
        var homeTeam = resolveTeam(nextFix.homeId);
        var awayTeam = resolveTeam(nextFix.awayId);
        var compId = nextFix.competition || 'league';
        var isCup = compId === 'cup';
        var isIntl = compId === 'intl';
        var isPlayoffs = compId === 'playoffs';
        var isSupercup = compId === 'supercup';
        var isEuroComp = compId === 'euroleague' || compId === 'eurocup' || compId === 'fiba_bcl' || compId === 'fiba_europe_cup';
        var isFibaComp = compId === 'fiba_windows' || compId === 'fiba_eurobasket' || compId === 'fiba_world_cup' || compId === 'fiba_olympics';
        var isSpecial = isCup || isIntl || isPlayoffs || isSupercup || isEuroComp || isFibaComp;
        var homeTeamName = homeTeam.name !== undefined && homeTeam.name !== null ? String(homeTeam.name) : 'Equipa';
        var awayTeamName = awayTeam.name !== undefined && awayTeam.name !== null ? String(awayTeam.name) : 'Equipa';
        var homeRating = numOr(homeTeam.rating, null);
        var awayRating = numOr(awayTeam.rating, null);
        var homeMeta = isSpecial
          ? ('OVR ' + (homeRating === null ? '—' : homeRating) + ' · CASA')
          : (numOr(NSB.systems.league.getTeamRank(state, homeTeam.id), '—') + '.º · CASA');
        var awayMeta = isSpecial
          ? ('OVR ' + (awayRating === null ? '—' : awayRating) + ' · FORA')
          : (numOr(NSB.systems.league.getTeamRank(state, awayTeam.id), '—') + '.º · FORA');
        var cardCls = (isCup || isPlayoffs || isSupercup || isEuroComp)
          ? 'card-cup'
          : ((isIntl || isFibaComp) ? 'card-intl' : 'card-hardwood');
        var stampText = getCompetitionStamp(nextFix, state);
        var divTag;
        if (isPlayoffs) divTag = 'PLAYOFFS';
        else if (isSupercup) divTag = 'SUPERTAÇA';
        else if (isCup) divTag = 'TAÇA';
        else if (isIntl) divTag = getIntlIdentity(state).short;
        else if (isEuroComp || isFibaComp) divTag = getCompShortName(compId, COMP_FALLBACK_SHORT[compId]);
        else divTag = (isWorld ? flagPrefix : '') + divShort;

        var simControlsHtml = '';
        if (NSB.systems && NSB.systems.quickSim && nextFix && !state.season.finished) {
          var simRules = NSB.core.getScheduleRules ? NSB.core.getScheduleRules(state) : null;
          if (!simRules) simRules = { quickSimPolicy: 'regular_only' };
          if (simRules.quickSimPolicy !== 'off') {
            hubCanSim = NSB.systems.quickSim.canQuickSimFixture(state, nextFix) || { allowed: false };
            var simOneHtml = hubCanSim.allowed
              ? '<button id="hub-sim-one" class="btn btn-secondary btn-sm btn-block" title="Simular este jogo (0.6x XP, desempenho conservador)">⏩ SIMULAR</button>'
              : '<button id="hub-sim-one" class="btn btn-secondary btn-sm btn-block" disabled style="opacity:0.55;" title="Playoffs/Eliminatórias: apenas jogável (desbloqueável em Opções)">🔒 SÓ JOGÁVEL</button>';
            simControlsHtml =
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px;">' +
                simOneHtml +
                '<button id="hub-sim-key" class="btn btn-dark btn-sm btn-block" title="Simular jogos de rotina até ao próximo Jogo Chave (4★/5★, Taça, Europa, Playoffs ou Energia < 35%)">⏭️ ATÉ JOGO CHAVE</button>' +
              '</div>';
          }
        }

        html +=
          '<div class="' + cardCls + '">' +
            '<div class="ticket-strip">' +
              '<span class="ticket-stamp">' + esc(stampText) + '</span>' +
              '<span class="pill pill-dark">' + esc(dateStamp) + '</span>' +
            '</div>' +
            '<div class="ticket-body">' +
              '<div class="matchup-box">' +
                '<div class="matchup-team">' +
                  NSB.ui.icons.teamCrest(homeTeam, 42) +
                  '<div class="matchup-team-name">' + esc(homeTeamName) + '</div>' +
                  '<div class="matchup-team-meta">' + esc(homeMeta) + '</div>' +
                '</div>' +
                '<div class="matchup-vs-wrap">' +
                  '<div class="matchup-vs"><span>VS</span></div>' +
                  '<div class="matchup-div-tag">' + esc(divTag) + '</div>' +
                '</div>' +
                '<div class="matchup-team">' +
                  NSB.ui.icons.teamCrest(awayTeam, 42) +
                  '<div class="matchup-team-name">' + esc(awayTeamName) + '</div>' +
                  '<div class="matchup-team-meta">' + esc(awayMeta) + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="ticket-tear"></div>' +
              '<button id="hub-play-btn" class="btn btn-primary btn-lg btn-block">' +
                NSB.ui.icons.svg('play', 16) + '<span>ENTRAR EM CAMPO</span>' +
              '</button>' +
              simControlsHtml +
            '</div>' +
          '</div>';
      }

      // 2. Right Column: Big Broadcast KPIs + Relationships Summary (Pulso NSS)
      html += '<div style="display:flex;flex-direction:column;gap:9px;">';

      html +=
        '<div class="quick-stats-grid cols-3">' +
          '<div class="stat-tile"><div class="stat-val">' + esc(avgPts) + '</div><div class="stat-lbl">PTS / JOGO</div></div>' +
          '<div class="stat-tile"><div class="stat-val accent-blue">' + esc(avgAst) + '</div><div class="stat-lbl">AST / JOGO</div></div>' +
          '<div class="stat-tile"><div class="stat-val accent-green">' + esc(avgRat) + '</div><div class="stat-lbl">NOTA MÉD.</div></div>' +
        '</div>';

      var rel = p.relations || {};
      html +=
        '<div class="card" style="margin-bottom:0;">' +
          '<div class="card-title-row">' +
            '<h3 class="card-title">Pulso NSS</h3>' +
            '<span class="pill pill-green">' + esc(numOr(profile.easyChancePct, 0)) + '% Jogadas Fáceis</span>' +
          '</div>' +
          '<div class="nss-pulse-grid">' +
            renderPulseItem('Treinador', rel.coach) +
            renderPulseItem('Equipa', rel.team) +
            renderPulseItem('Adeptos', rel.fans) +
            renderPulseItem(p.partner && p.partner.active ? p.partner.name : 'Pessoal', rel.personal) +
          '</div>' +
        '</div>';

      html += '</div>'; // end right column
      html += '</div>'; // end main 2-col grid

      // 3. Compact Upcoming Fixtures Strip (World v3 & legacy compatible)
      var upcoming = [];
      if (!state.season.finished && NSB.systems.calendar && typeof NSB.systems.calendar.getUpcomingSchedule === 'function') {
        upcoming = NSB.systems.calendar.getUpcomingSchedule(state, 4) || [];
      }
      if (!state.season.finished && upcoming.length >= 1) {
        html +=
          '<div class="card" style="margin-top:10px;margin-bottom:0;">' +
            '<div class="card-title-row">' +
              '<h3 class="card-title">Calendário · Próximos Jogos</h3>' +
              '<span class="pill pill-dark">' + esc(leagueBadge) + '</span>' +
            '</div>';
        upcoming.forEach(function (entry, idx) {
          if (!entry) return;
          var shortDate = entry.shortDate !== undefined && entry.shortDate !== null ? String(entry.shortDate) : '';
          var entryLabel = entry.label !== undefined && entry.label !== null ? String(entry.label) : '';
          var isHome = typeof entry.isHome === 'boolean'
            ? entry.isHome
            : (String(entry.homeId) === String(p.teamId));
          var opponent = resolveTeam(entry.opponentId);
          var oppShort = opponent.short !== undefined && opponent.short !== null ? String(opponent.short) : '';
          var oppName = opponent.name !== undefined && opponent.name !== null ? String(opponent.name) : '';
          var oppDisplay = (oppShort && oppName && oppShort !== oppName)
            ? (esc(oppShort) + ' <span style="color:var(--text-muted);font-weight:600;">' + esc(oppName) + '</span>')
            : esc(oppName || oppShort || '—');
          var restHtml = '';
          if (entry.restDays !== null && entry.restDays !== undefined && entry.restMeta) {
            var rm = entry.restMeta;
            var rmCls = typeof rm === 'string' ? 'pill-dark' : (rm.cls || 'pill-dark');
            var rmShort = typeof rm === 'string' ? rm : (rm.short || '');
            if (rmShort) {
              restHtml = '<span class="pill ' + esc(rmCls) + '" style="font-size:9.5px;padding:1px 5px;">' + esc(rmShort) + '</span>';
            }
          }
          var rowStyle = 'padding:6px;border-bottom:1px solid var(--border-subtle);gap:6px;' +
            (entry.isNext ? 'background:#FFF1EB;border-left:3px solid var(--orange);' : '');
          html +=
            '<div class="flex-between" style="' + rowStyle + '">' +
              '<span style="font-family:var(--font-display);font-size:11px;font-weight:900;color:var(--text-muted);width:48px;flex-shrink:0;">' + esc(shortDate) + '</span>' +
              '<span class="pill pill-dark" style="font-size:9.5px;padding:1px 5px;flex-shrink:0;">' + esc(entryLabel) + '</span>' +
              '<span class="pill ' + (isHome ? 'pill-green' : 'pill-orange') + '" style="font-size:9.5px;padding:1px 5px;flex-shrink:0;">' + (isHome ? 'CASA' : 'FORA') + '</span>' +
              '<span style="font-size:12px;font-weight:700;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + oppDisplay + '</span>' +
              restHtml +
            '</div>';
        });
        html += '</div>';
      }

      container.innerHTML = html;

      var playBtn = container.querySelector('#hub-play-btn');
      if (playBtn) {
        playBtn.addEventListener('click', function () {
          if (NSB.core.audio) NSB.core.audio.click();
          NSB.ui.router.go('preMatch');
        });
      }

      var simOneBtn = container.querySelector('#hub-sim-one');
      if (simOneBtn && hubCanSim && hubCanSim.allowed) {
        simOneBtn.addEventListener('click', function () {
          if (NSB.core.audio) NSB.core.audio.click();
          function runSimOne() {
            var res = null;
            NSB.core.store.update(function (st) {
              res = NSB.systems.quickSim.simulatePlayerMatch(st, nextFix);
            });
            if (res && res.ok) {
              NSB.ui.router.go('postMatch');
            } else {
              var failReason = (res && res.reason) ? String(res.reason) : '';
              NSB.ui.router.toast('⚠️ Não foi possível simular este jogo' + (failReason ? ' (' + failReason + ').' : '.'), 'danger');
            }
          }

          if (hubCanSim.warnKnockout) {
            NSB.ui.router.showModal(function (modalEl, close) {
              modalEl.innerHTML =
                '<div class="modal-banner">⚠️ CONFIRMAR SIMULAÇÃO DE ELIMINATÓRIA</div>' +
                '<p style="font-size:13px;line-height:1.45;margin:0 0 12px;">Confirmar Simulação de Eliminatória — 0.6× XP e desempenho conservador; continuar?</p>' +
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
                  '<button class="btn btn-secondary btn-block" id="hub-sim-confirm-cancel">CANCELAR</button>' +
                  '<button class="btn btn-primary btn-block" id="hub-sim-confirm-ok">CONTINUAR</button>' +
                '</div>';
              var cancelBtn = modalEl.querySelector('#hub-sim-confirm-cancel');
              if (cancelBtn) {
                cancelBtn.addEventListener('click', function () { close(); });
              }
              var confirmBtn = modalEl.querySelector('#hub-sim-confirm-ok');
              if (confirmBtn) {
                confirmBtn.addEventListener('click', function () {
                  if (NSB.core.audio) NSB.core.audio.click();
                  close();
                  runSimOne();
                });
              }
            });
          } else {
            runSimOne();
          }
        });
      }

      var simKeyBtn = container.querySelector('#hub-sim-key');
      if (simKeyBtn) {
        simKeyBtn.addEventListener('click', function () {
          if (NSB.core.audio) NSB.core.audio.click();
          var batch = null;
          NSB.core.store.update(function (st) {
            batch = NSB.systems.quickSim.simToNextKeyMatch(st);
          });
          if (!batch || !(batch.gamesSimmed > 0)) {
            NSB.ui.router.toast(quickSimStopInfo(batch && batch.stopReason).toast);
            return;
          }
          openQuickSimSummaryModal(batch, state && state.player ? state.player.teamId : null);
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
    var value = Math.max(0, Math.min(100, numOr(val, 0)));
    var color = value >= 65 ? 'var(--green)' : (value >= 35 ? 'var(--gold-dark)' : 'var(--red)');
    return (
      '<div class="nss-pulse-item">' +
        NSB.ui.icons.nssFace(value, 24) +
        '<div class="nss-pulse-body">' +
          '<div class="nss-pulse-head">' +
            '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(label) + '</span>' +
            '<span style="color:' + color + ';">' + value + '%</span>' +
          '</div>' +
          '<div class="nss-pulse-bar">' +
            '<div class="nss-pulse-fill" style="width:' + value + '%;background:' + color + ';"></div>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }
})(window.NSB);
