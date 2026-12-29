(function (NSB) {
  'use strict';

  var selectedWorkRate = 'normal';
  var selectedPosture = 'balanced';
  var lastFixtureKey = '';

  var WR_META = {
    easy:   { label: 'Poupar', icon: 'paceEasy',   title: 'Poupar — menos desgaste' },
    normal: { label: 'Normal', icon: 'paceNormal', title: 'Normal — ritmo equilibrado' },
    hard:   { label: 'Máx.',   icon: 'paceHard',   title: 'Máximo — intensidade total' }
  };

  var PO_META = {
    collective: { label: 'Equipa',  icon: 'styleTeam',     title: 'Coletivo — mais passes e equipa' },
    balanced:   { label: 'Equil.',  icon: 'styleBalanced', title: 'Equilibrado — jogo natural' },
    star:       { label: 'Estrela', icon: 'styleStar',     title: 'Protagonista — mais bola e pontos' }
  };

  function clamp(v, min, max) {
    return NSB.core.clamp(v, min, max);
  }

  function escHtml(value) {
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

  function isEuroOrFibaComp(comp) {
    return comp === 'euroleague' || comp === 'eurocup' || comp === 'fiba_bcl' || comp === 'fiba_europe_cup' ||
      comp === 'fiba_windows' || comp === 'fiba_eurobasket' || comp === 'fiba_world_cup' || comp === 'fiba_olympics';
  }

  function isEuroOrFibaSummerComp(comp) {
    return comp === 'euroleague' || comp === 'eurocup' || comp === 'fiba_bcl' || comp === 'fiba_europe_cup' ||
      comp === 'fiba_eurobasket' || comp === 'fiba_world_cup' || comp === 'fiba_olympics';
  }

  function isEuroClubComp(comp) {
    return comp === 'euroleague' || comp === 'eurocup' || comp === 'fiba_bcl' || comp === 'fiba_europe_cup';
  }

  function isFibaComp(comp) {
    return comp === 'fiba_windows' || comp === 'fiba_eurobasket' || comp === 'fiba_world_cup' || comp === 'fiba_olympics';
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

  function getCompetitionStamp(fix, state) {
    fix = fix || {};
    var comp = fix.competition || 'league';
    if (comp === 'cup') {
      var legacyCupStages = ['QUARTOS', 'MEIAS', 'FINAL'];
      var stageName = (fix.stageName !== undefined && fix.stageName !== null && String(fix.stageName) !== '')
        ? String(fix.stageName)
        : ((typeof fix.stageIndex === 'number' && legacyCupStages[fix.stageIndex])
            ? legacyCupStages[fix.stageIndex]
            : 'ELIMINATÓRIA');
      return 'TAÇA · ' + stageName;
    }
    if (comp === 'league_cup') return 'TAÇA DA LIGA · ' + (fix.shortLabel || 'RONDA');
    if (comp === 'supercup') {
      var scStage = (fix.stageName !== undefined && fix.stageName !== null && String(fix.stageName) !== '')
        ? String(fix.stageName)
        : 'FINAL';
      return 'SUPERTAÇA · ' + scStage;
    }
    if (comp === 'playoffs') {
      var poLabel = (fix.stageName !== undefined && fix.stageName !== null && String(fix.stageName) !== '')
        ? String(fix.stageName)
        : ((fix.shortLabel !== undefined && fix.shortLabel !== null && String(fix.shortLabel) !== '')
            ? String(fix.shortLabel)
            : 'RONDA');
      var poBestOf = numOr(fix.bestOf, 1);
      if (poBestOf > 1) {
        poLabel += ' · J' + Math.floor(numOr(fix.gameNum, 1));
        if (fix.seriesScore !== undefined && fix.seriesScore !== null && String(fix.seriesScore) !== '') {
          poLabel += ' (' + String(fix.seriesScore) + ')';
        }
      }
      return 'PLAYOFFS · ' + poLabel;
    }
    if (comp === 'intl') return 'SELEÇÃO · JOGO INT.';
    if (comp === 'euroleague') return 'EUROLEAGUE · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'eurocup') return 'EUROCUP · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'fiba_bcl') return 'FIBA BCL · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'fiba_europe_cup') return 'FIBA EC · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'fiba_windows') return 'FIBA · QUALIFICAÇÃO';
    if (comp === 'fiba_eurobasket') return 'EUROBASKET · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'fiba_world_cup') return 'MUNDIAL FIBA · ' + stageLabelFromFix(fix, 'FASE');
    if (comp === 'fiba_olympics') return 'JOGOS OLÍMPICOS · ' + stageLabelFromFix(fix, 'FASE');
    var roundNum = numOr(state && state.season && state.season.round, 0) + 1;
    return 'CAMPEONATO · J' + roundNum;
  }

  function renderSeriesContextPill(fixture) {
    if (!fixture) return '';
    var comp = fixture.competition;
    var isPlayoffs = comp === 'playoffs';
    var isSupercup = comp === 'supercup';
    var isEuroSeries = isEuroOrFibaSummerComp(comp);
    if (!isPlayoffs && !isSupercup && !isEuroSeries) return '';
    var pills = [];
    var bo = numOr(fixture.bestOf, 1);
    var hasScore = fixture.seriesScore !== undefined && fixture.seriesScore !== null && String(fixture.seriesScore) !== '';
    var stageName = '';
    if (fixture.stageName !== undefined && fixture.stageName !== null && String(fixture.stageName).trim() !== '') {
      stageName = String(fixture.stageName).trim();
    } else if (fixture.stage !== undefined && fixture.stage !== null && String(fixture.stage).trim() !== '') {
      stageName = String(fixture.stage).trim();
    }
    var stageLow = stageName.toLowerCase();
    var isFinal = fixture.isFinal === true || fixture.isFinal === 1 || fixture.isFinal === '1' ||
      (stageLow !== '' && stageLow.indexOf('final') >= 0 && stageLow.indexOf('quart') < 0 &&
        stageLow.indexOf('quarter') < 0 && stageLow.indexOf('semi') < 0 &&
        stageLow.indexOf('meia') < 0 && stageLow.indexOf('four') < 0 && stageLow.indexOf('4') < 0);

    if (fixture.isElimination) {
      pills.push('<span class="pill pill-red">🔥 JOGO DE ELIMINAÇÃO</span>');
    }
    if (isSupercup) {
      var scStage = stageName || 'FINAL';
      pills.push('<span class="pill pill-gold">🏆 SUPERTAÇA · ' + escHtml(scStage) + '</span>');
    }
    if (isPlayoffs) {
      if (bo > 1 || hasScore) {
        var seriesTxt = 'SÉRIE';
        if (bo > 1) seriesTxt += ' Bo' + Math.floor(bo);
        if (hasScore) seriesTxt += ' · ' + String(fixture.seriesScore);
        pills.push('<span class="pill pill-orange">' + escHtml(seriesTxt) + '</span>');
      }
      if (!pills.length) {
        pills.push('<span class="pill pill-orange">PLAYOFFS</span>');
      }
      return pills.join(' ');
    }
    if (isEuroSeries) {
      if (bo > 1 || hasScore) {
        var seriesTxt2 = 'SÉRIE';
        if (bo > 1) seriesTxt2 += ' Bo' + Math.floor(bo);
        if (hasScore) seriesTxt2 += ' · ' + String(fixture.seriesScore);
        pills.push('<span class="pill pill-orange">' + escHtml(seriesTxt2) + '</span>');
      }
      if (isFinal) {
        pills.push('<span class="pill pill-gold">🏆 FINAL</span>');
      }
      if (!pills.length) return '';
      return pills.join(' ');
    }
    if (!pills.length) {
      pills.push('<span class="pill pill-orange">PLAYOFFS</span>');
    }
    return pills.join(' ');
  }

  function getTeamRecentForm(state, teamId, limit) {
    var fixtures = (state.season && state.season.fixtures) || [];
    var res = [];
    for (var r = fixtures.length - 1; r >= 0 && res.length < limit; r--) {
      var matches = fixtures[r] || [];
      for (var i = 0; i < matches.length; i++) {
        var m = matches[i];
        if (!m.played) continue;
        if (m.homeId === teamId) {
          res.push(m.homeScore >= m.awayScore ? 'W' : 'L');
          break;
        }
        if (m.awayId === teamId) {
          res.push(m.awayScore > m.homeScore ? 'W' : 'L');
          break;
        }
      }
    }
    return res.reverse();
  }

  function renderFormDots(form) {
    if (!form || !form.length) return '';
    return (
      '<div class="pm-form-row">' +
        form.map(function (r) {
          return '<span class="pm-form-dot ' + (r === 'W' ? 'is-w' : 'is-l') + '">' + (r === 'W' ? 'V' : 'D') + '</span>';
        }).join('') +
      '</div>'
    );
  }

  function getTeamOffDef(state, team, isLeague) {
    var standings = (state.season && state.season.standings) || [];
    var row = isLeague ? standings.find(function (s) { return s.teamId === team.id; }) : null;
    if (row && row.played > 0) {
      return {
        off: row.pf / row.played,
        def: row.pa / row.played,
        played: row.played,
        isEst: false
      };
    }
    var r = team ? team.rating : 60;
    return {
      off: 71 + (r - 50) * 0.52,
      def: 77 - (r - 50) * 0.28,
      played: 0,
      isEst: true
    };
  }

  function renderTapeCard(state, homeTeam, awayTeam, isLeague, fixture) {
    var h = getTeamOffDef(state, homeTeam, isLeague);
    var a = getTeamOffDef(state, awayTeam, isLeague);
    var tag = (h.isEst || a.isEst) ? 'Estimativa' : 'PTS / Jogo';
    var seriesPillHtml = renderSeriesContextPill(fixture);

    var hOffPct = clamp(Math.round(((h.off - 52) / 48) * 100), 16, 100);
    var aOffPct = clamp(Math.round(((a.off - 52) / 48) * 100), 16, 100);
    // Fewer points allowed = stronger defense = longer bar
    var hDefPct = clamp(Math.round(((100 - h.def) / 48) * 100), 16, 100);
    var aDefPct = clamp(Math.round(((100 - a.def) / 48) * 100), 16, 100);

    return (
      '<div class="card pm-mid-card">' +
        '<div class="pm-mid-head">' +
          '<h3 class="pm-mid-title">Comparação Direta</h3>' +
          '<span class="pm-mid-tag">' + tag + '</span>' +
        '</div>' +
        (seriesPillHtml
          ? '<div style="display:flex;flex-wrap:wrap;gap:5px;margin:-2px 0 8px;">' + seriesPillHtml + '</div>'
          : '') +
        '<div class="pm-tape">' +
          '<div class="pm-tape-row">' +
            '<div class="pm-tape-head">' +
              '<span>' + h.off.toFixed(1) + '</span>' +
              '<span class="pm-tape-lbl">Ataque</span>' +
              '<span>' + a.off.toFixed(1) + '</span>' +
            '</div>' +
            '<div class="pm-tape-bars">' +
              '<div class="pm-tape-track is-left"><div class="pm-tape-fill" style="width:' + hOffPct + '%;background:' + (h.off >= a.off ? 'var(--orange)' : '#9CA3AF') + ';"></div></div>' +
              '<div class="pm-tape-track"><div class="pm-tape-fill" style="width:' + aOffPct + '%;background:' + (a.off >= h.off ? 'var(--cyan)' : '#9CA3AF') + ';"></div></div>' +
            '</div>' +
          '</div>' +
          '<div class="pm-tape-row">' +
            '<div class="pm-tape-head">' +
              '<span>' + h.def.toFixed(1) + '</span>' +
              '<span class="pm-tape-lbl">Defesa</span>' +
              '<span>' + a.def.toFixed(1) + '</span>' +
            '</div>' +
            '<div class="pm-tape-bars">' +
              '<div class="pm-tape-track is-left"><div class="pm-tape-fill" style="width:' + hDefPct + '%;background:' + (h.def <= a.def ? 'var(--green)' : '#9CA3AF') + ';"></div></div>' +
              '<div class="pm-tape-track"><div class="pm-tape-fill" style="width:' + aDefPct + '%;background:' + (a.def <= h.def ? 'var(--green)' : '#9CA3AF') + ';"></div></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderLeagueMiniTable(state, fixture) {
    var standings = (state.season && state.season.standings) || [];
    if (!standings.length) return '';

    var pid = state.player.teamId;
    var oid = fixture.opponentId;
    var pIdx = standings.findIndex(function (s) { return s.teamId === pid; });
    var oIdx = standings.findIndex(function (s) { return s.teamId === oid; });
    if (pIdx < 0) pIdx = 0;
    if (oIdx < 0) oIdx = Math.min(standings.length - 1, 1);

    var lo = Math.min(pIdx, oIdx);
    var hi = Math.max(pIdx, oIdx);
    var indices = [];

    if (hi - lo <= 3) {
      var start = clamp(lo - 1, 0, Math.max(0, standings.length - 4));
      var end = Math.min(standings.length - 1, start + 3);
      for (var i = start; i <= end; i++) indices.push(i);
    } else {
      indices.push(lo);
      if (lo + 1 < hi) indices.push(lo + 1);
      indices.push(-1);
      if (hi - 1 > lo + 1) indices.push(hi - 1);
      indices.push(hi);
    }

    var div = NSB.data.getDivision(state.player.divisionId);
    return (
      '<div class="card pm-mid-card">' +
        '<div class="pm-mid-head">' +
          '<h3 class="pm-mid-title">Tabela · ' + escHtml(div.shortName) + '</h3>' +
          '<span class="pill pill-dark" style="font-size:9.5px;padding:1px 6px;">V-D · PTS</span>' +
        '</div>' +
        '<div class="pm-ladder">' +
          indices.map(function (idx) {
            if (idx === -1) return '<div class="pm-ladder-gap">⋮</div>';
            var row = standings[idx];
            var t = NSB.data.getTeamById(row.teamId);
            var cls = row.teamId === pid ? ' is-me' : (row.teamId === oid ? ' is-opp' : '');
            return (
              '<div class="pm-ladder-row' + cls + '">' +
                '<span class="pm-ladder-rank">' + (idx + 1) + '.º</span>' +
                '<span class="pm-ladder-name">' + escHtml(t.name) + '</span>' +
                '<span class="pm-ladder-num">' + row.wins + '-' + row.losses + '</span>' +
                '<span class="pm-ladder-pts">' + row.pts + '</span>' +
              '</div>'
            );
          }).join('') +
        '</div>' +
      '</div>'
    );
  }

  function renderPyramidCupMiniCard(state, cup, fixture, activeStage) {
    var pid = state.player && state.player.teamId;
    var stages = Array.isArray(cup.stages) ? cup.stages : [];
    var stageIndex = Math.floor(numOr(activeStage, numOr(cup.stageIndex, 0)));
    if (stageIndex < 0) stageIndex = 0;
    if (stages.length && stageIndex >= stages.length) stageIndex = stages.length - 1;
    var stageMatches = Array.isArray(stages[stageIndex]) ? stages[stageIndex] : [];

    var stageName = '';
    if (Array.isArray(cup.stageNames) && cup.stageNames[stageIndex] !== undefined && cup.stageNames[stageIndex] !== null && String(cup.stageNames[stageIndex]) !== '') {
      stageName = String(cup.stageNames[stageIndex]);
    } else if (fixture && fixture.stageName !== undefined && fixture.stageName !== null && String(fixture.stageName) !== '') {
      stageName = String(fixture.stageName);
    } else {
      stageName = 'Eliminatória ' + (stageIndex + 1);
    }

    var rowsHtml = '';
    for (var i = 0; i < stageMatches.length; i++) {
      var m = stageMatches[i];
      if (!m) continue;
      var ht = m.homeId !== undefined && m.homeId !== null && NSB.data && typeof NSB.data.getTeamById === 'function'
        ? NSB.data.getTeamById(m.homeId)
        : null;
      var at = m.awayId !== undefined && m.awayId !== null && NSB.data && typeof NSB.data.getTeamById === 'function'
        ? NSB.data.getTeamById(m.awayId)
        : null;
      var hName = ht && ht.name !== undefined && ht.name !== null ? String(ht.name) : 'Equipa';
      var aName = at && at.name !== undefined && at.name !== null ? String(at.name) : 'Equipa';
      var isMine = pid !== undefined && pid !== null &&
        (String(m.homeId) === String(pid) || String(m.awayId) === String(pid));
      rowsHtml +=
        '<div class="flex-between" style="padding:5px 6px;border-bottom:1px solid var(--border-subtle);gap:6px;' +
          (isMine ? 'background:#FFF1EB;border-left:3px solid var(--orange);font-weight:800;' : '') + '">' +
          '<span style="font-size:11.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
            escHtml(hName) + ' vs ' + escHtml(aName) +
          '</span>' +
          (m.played
            ? '<span class="pill pill-dark" style="flex-shrink:0;">' + escHtml(Math.floor(numOr(m.homeScore, 0))) + ' - ' + escHtml(Math.floor(numOr(m.awayScore, 0))) + '</span>'
            : '<span class="pill pill-orange" style="flex-shrink:0;">A JOGAR</span>') +
        '</div>';
    }
    if (!rowsHtml) {
      rowsHtml = '<div style="font-size:11.5px;color:var(--text-muted);padding:6px;">Sorteio ainda por realizar.</div>';
    }

    var stageCount = (Array.isArray(cup.stageNames) && cup.stageNames.length)
      ? cup.stageNames.length
      : stages.length;
    var stageCounter = stageCount > 0 ? ((stageIndex + 1) + '/' + stageCount) : 'Eliminatória';

    return (
      '<div class="card pm-mid-card">' +
        '<div class="pm-mid-head">' +
          '<h3 class="pm-mid-title">Quadro da Taça</h3>' +
          '<span class="pill pill-gold" style="font-size:9.5px;padding:1px 6px;">' + escHtml(stageCounter) + '</span>' +
        '</div>' +
        '<div style="font-family:var(--font-display);font-size:12.5px;font-weight:900;text-transform:uppercase;margin-bottom:4px;">' +
          escHtml(stageName) +
        '</div>' +
        '<div>' + rowsHtml + '</div>' +
      '</div>'
    );
  }

  function renderCupMiniBracket(state, fixture) {
    var cup = state.season && state.season.cup;
    if (!cup || !cup.stages || !cup.stages.length) return '';

    var pid = state.player.teamId;
    var activeStage = (fixture && typeof fixture.stageIndex === 'number') ? fixture.stageIndex : cup.stageIndex;
    var isPyramidCup = Boolean(cup.pyramidCup) || (Array.isArray(cup.stages) && cup.stages.length > 3);
    if (isPyramidCup) {
      return renderPyramidCupMiniCard(state, cup, fixture, activeStage);
    }

    function getMatchInfo(sIdx, mIdx) {
      var st = cup.stages[sIdx];
      var m = st && st[mIdx];
      if (!m) {
        return { hCode: '?', aCode: '?', score: '', isActive: false, isMine: false, played: false };
      }
      var ht = NSB.data.getTeamById(m.homeId);
      var at = NSB.data.getTeamById(m.awayId);
      var isMine = m.homeId === pid || m.awayId === pid;
      return {
        hCode: ht.short,
        aCode: at.short,
        score: m.played ? (m.homeScore + '-' + m.awayScore) : '',
        isActive: sIdx === activeStage && isMine && !m.played,
        isMine: isMine,
        played: Boolean(m.played)
      };
    }

    function drawBox(x, y, w, h, info) {
      var fill = info.isActive ? '#FFF1EB' : (info.isMine ? '#FEF9C3' : '#FFFFFF');
      var stroke = info.isActive ? '#F2541B' : (info.isMine ? '#D99B08' : '#12141A');
      var sw = info.isActive ? 2.4 : 1.5;
      var cls = info.isActive ? ' class="pm-bracket-active"' : '';
      var label = info.hCode + ' - ' + info.aCode;
      return (
        '<g' + cls + '>' +
          '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="2" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>' +
          '<text x="' + (x + w / 2) + '" y="' + (y + (info.score ? 10 : 13)) + '" text-anchor="middle" font-family="Barlow Condensed, Impact, sans-serif" font-weight="900" font-size="9.5" fill="#12141A">' + escHtml(label) + '</text>' +
          (info.score
            ? '<text x="' + (x + w / 2) + '" y="' + (y + 18) + '" text-anchor="middle" font-family="Barlow, sans-serif" font-weight="800" font-size="7.5" fill="#5C6370">' + info.score + '</text>'
            : '') +
        '</g>'
      );
    }

    var qfY = [15, 39, 63, 87];
    var sfY = [27, 75];
    var finY = 51;
    var boxW = 74;
    var boxH = 21;
    var qfX = 6;
    var sfX = 113;
    var finX = 220;

    var svg =
      '<svg class="pm-bracket-svg" viewBox="0 0 300 112" xmlns="http://www.w3.org/2000/svg">' +
        '<text x="' + (qfX + boxW / 2) + '" y="9.5" text-anchor="middle" font-family="Barlow Condensed, sans-serif" font-weight="900" font-size="9" fill="#5C6370">QUARTOS</text>' +
        '<text x="' + (sfX + boxW / 2) + '" y="9.5" text-anchor="middle" font-family="Barlow Condensed, sans-serif" font-weight="900" font-size="9" fill="#5C6370">MEIAS</text>' +
        '<text x="' + (finX + boxW / 2) + '" y="9.5" text-anchor="middle" font-family="Barlow Condensed, sans-serif" font-weight="900" font-size="9" fill="#D99B08">FINAL</text>' +
        '<path class="pm-bracket-line" d="M80 25.5 H96 V37.5 H113" fill="none" stroke="#12141A" stroke-width="1.5"/>' +
        '<path class="pm-bracket-line" d="M80 49.5 H96 V37.5" fill="none" stroke="#12141A" stroke-width="1.5"/>' +
        '<path class="pm-bracket-line" d="M80 73.5 H96 V85.5 H113" fill="none" stroke="#12141A" stroke-width="1.5"/>' +
        '<path class="pm-bracket-line" d="M80 97.5 H96 V85.5" fill="none" stroke="#12141A" stroke-width="1.5"/>' +
        '<path class="pm-bracket-line" style="animation-delay:0.18s;" d="M187 37.5 H203 V61.5 H220" fill="none" stroke="#12141A" stroke-width="1.6"/>' +
        '<path class="pm-bracket-line" style="animation-delay:0.18s;" d="M187 85.5 H203 V61.5" fill="none" stroke="#12141A" stroke-width="1.6"/>' +
        drawBox(qfX, qfY[0], boxW, boxH, getMatchInfo(0, 0)) +
        drawBox(qfX, qfY[1], boxW, boxH, getMatchInfo(0, 1)) +
        drawBox(qfX, qfY[2], boxW, boxH, getMatchInfo(0, 2)) +
        drawBox(qfX, qfY[3], boxW, boxH, getMatchInfo(0, 3)) +
        drawBox(sfX, sfY[0], boxW, boxH, getMatchInfo(1, 0)) +
        drawBox(sfX, sfY[1], boxW, boxH, getMatchInfo(1, 1)) +
        drawBox(finX, finY, boxW, boxH, getMatchInfo(2, 0)) +
      '</svg>';

    return (
      '<div class="card pm-mid-card">' +
        '<div class="pm-mid-head">' +
          '<h3 class="pm-mid-title">Quadro da Taça</h3>' +
          '<span class="pill pill-gold" style="font-size:9.5px;padding:1px 6px;">Eliminatória</span>' +
        '</div>' +
        '<div class="pm-bracket-wrap">' + svg + '</div>' +
      '</div>'
    );
  }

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

  function renderEuroClubContext(state, fixture, comp) {
    var info = getCompInfo(comp);
    var compName = (info.name !== undefined && info.name !== null && String(info.name) !== '')
      ? String(info.name)
      : getCompShortName(comp, COMP_FALLBACK_SHORT[comp]);
    var compShort = getCompShortName(comp, COMP_FALLBACK_SHORT[comp]);
    var compState = state.season && state.season.europe && state.season.europe[comp];
    var stageTxt = stageLabelFromFix(fixture, '');
    if (!stageTxt && compState && compState.phase) stageTxt = String(compState.phase);
    if (!stageTxt) stageTxt = 'Fase Regular';

    var pid = state.player.teamId;
    var oid = fixture.opponentId;
    var rowsToShow = [];
    var groupLabel = '';

    if (compState && Array.isArray(compState.standings) && compState.standings.length) {
      var stRows = compState.standings;
      stRows.forEach(function (r, idx) {
        if (!r) return;
        if (String(r.teamId) === String(pid) || String(r.teamId) === String(oid)) {
          rowsToShow.push({ idx: idx, row: r });
        }
      });
    } else if (compState) {
      var rawGroups = compState.groups || compState.groupStage || compState.roundOf16Groups || compState.round2Groups;
      var groupEntries = [];
      if (Array.isArray(rawGroups)) {
        rawGroups.forEach(function (g, gi) { groupEntries.push({ label: (g && (g.label || g.name)) || ('G' + (gi + 1)), rows: (g && (g.standings || g.rows)) || (Array.isArray(g) ? g : []) }); });
      } else if (rawGroups && typeof rawGroups === 'object') {
        Object.keys(rawGroups).forEach(function (k) {
          var g = rawGroups[k];
          groupEntries.push({ label: (g && (g.label || g.name)) || k, rows: (g && (g.standings || g.rows)) || (Array.isArray(g) ? g : []) });
        });
      }
      for (var gi = 0; gi < groupEntries.length && !rowsToShow.length; gi++) {
        var gRows = Array.isArray(groupEntries[gi].rows) ? groupEntries[gi].rows : [];
        var hasMine = gRows.some(function (r) { return r && String(r.teamId) === String(pid); });
        if (hasMine) {
          groupLabel = String(groupEntries[gi].label);
          gRows.forEach(function (r, idx) {
            if (r && (String(r.teamId) === String(pid) || String(r.teamId) === String(oid))) {
              rowsToShow.push({ idx: idx, row: r });
            }
          });
        }
      }
    }

    var ladderHtml = '';
    if (rowsToShow.length) {
      ladderHtml =
        '<div class="pm-ladder">' +
          rowsToShow.map(function (entry) {
            var r = entry.row;
            var t = NSB.data.getTeamById(r.teamId);
            var cls = String(r.teamId) === String(pid) ? ' is-me' : (String(r.teamId) === String(oid) ? ' is-opp' : '');
            return (
              '<div class="pm-ladder-row' + cls + '">' +
                '<span class="pm-ladder-rank">' + (entry.idx + 1) + '.º</span>' +
                '<span class="pm-ladder-name">' + escHtml(t ? t.name : 'Equipa') + '</span>' +
                '<span class="pm-ladder-num">' + numOr(r.wins, 0) + '-' + numOr(r.losses, 0) + '</span>' +
                '<span class="pm-ladder-pts">' + numOr(r.pts, 0) + '</span>' +
              '</div>'
            );
          }).join('') +
        '</div>';
    } else {
      ladderHtml =
        '<div style="font-size:11.5px;color:var(--text-muted);padding:2px 0;">' +
          'Competição europeia de clubes · ' + escHtml(stageTxt) +
        '</div>';
    }

    var tagText = groupLabel ? ('Grupo ' + groupLabel) : stageTxt;
    return (
      '<div class="card pm-mid-card">' +
        '<div class="pm-mid-head">' +
          '<h3 class="pm-mid-title">' + escHtml(compName) + '</h3>' +
          '<span class="pill pill-gold" style="font-size:9.5px;padding:1px 6px;">' + escHtml(compShort + ' · ' + tagText) + '</span>' +
        '</div>' +
        ladderHtml +
      '</div>'
    );
  }

  function renderPlayoffsContext(state, fixture) {
    var stageLabel = stageLabelFromFix(fixture, 'Eliminatória');
    var bo = numOr(fixture.bestOf, 1);
    var gameNum = Math.floor(numOr(fixture.gameNum, 1));
    var hasScore = fixture.seriesScore !== undefined && fixture.seriesScore !== null && String(fixture.seriesScore) !== '';
    var badge = bo > 1 ? ('Bo' + Math.floor(bo) + ' · J' + gameNum) : 'Jogo Único';
    var detail = hasScore
      ? ('Série: ' + String(fixture.seriesScore) + (fixture.isElimination ? ' · Jogo de eliminação!' : ''))
      : (bo > 1 ? ('Primeiro a ' + (Math.floor(bo / 2) + 1) + ' vitórias avança.') : 'Vence para seguir em frente!');
    return (
      '<div class="card pm-mid-card">' +
        '<div class="pm-mid-head">' +
          '<h3 class="pm-mid-title">Playoffs · ' + escHtml(stageLabel) + '</h3>' +
          '<span class="pill pill-orange" style="font-size:9.5px;padding:1px 6px;">' + escHtml(badge) + '</span>' +
        '</div>' +
        '<div style="font-size:11.5px;font-weight:600;color:var(--text-muted);padding:2px 0;">' + escHtml(detail) + '</div>' +
      '</div>'
    );
  }

  function renderSupercupContext(fixture) {
    var stageLabel = stageLabelFromFix(fixture, 'FINAL');
    return (
      '<div class="card pm-mid-card">' +
        '<div class="pm-mid-head">' +
          '<h3 class="pm-mid-title">🏆 Supertaça · ' + escHtml(stageLabel) + '</h3>' +
          '<span class="pill pill-gold" style="font-size:9.5px;padding:1px 6px;">Troféu</span>' +
        '</div>' +
        '<div style="font-size:11.5px;font-weight:600;color:var(--text-muted);padding:2px 0;">Decisão em jogo único entre os campeões da época anterior.</div>' +
      '</div>'
    );
  }

  function renderLeagueCupContext(fixture) {
    var stageLabel = stageLabelFromFix(fixture, 'Eliminatória');
    return (
      '<div class="card pm-mid-card">' +
        '<div class="pm-mid-head">' +
          '<h3 class="pm-mid-title">Taça da Liga · ' + escHtml(stageLabel) + '</h3>' +
          '<span class="pill pill-gold" style="font-size:9.5px;padding:1px 6px;">Eliminatória</span>' +
        '</div>' +
        '<div style="font-size:11.5px;font-weight:600;color:var(--text-muted);padding:2px 0;">Eliminatória nacional a jogo único.</div>' +
      '</div>'
    );
  }

  function renderIntlSpotlight(state) {
    var caps = (state.player.careerStats && state.player.careerStats.intlCaps) || 0;
    var intl = getIntlIdentity(state);
    return (
      '<div class="card pm-mid-card">' +
        '<div class="pm-intl-spotlight">' +
          '<span>' + escHtml(intl.flag) + ' Jogo Internacional pela Seleção</span>' +
          '<span class="pill pill-dark" style="font-size:10px;padding:1px 6px;">' + caps + ' Inter.</span>' +
        '</div>' +
      '</div>'
    );
  }

  function renderIconToggleGroup(label, activeKey, metaMap, attrName) {
    var keys = Object.keys(metaMap);
    var activeMeta = metaMap[activeKey] || metaMap[keys[0]];
    return (
      '<div class="pm-ctrl-group">' +
        '<div class="pm-ctrl-head">' +
          '<span>' + label + '</span>' +
          '<span class="pm-ctrl-val">' + activeMeta.label + '</span>' +
        '</div>' +
        '<div class="pm-icon-seg is-dark">' +
          keys.map(function (k) {
            var m = metaMap[k];
            var sel = k === activeKey;
            return (
              '<button type="button" class="pm-icon-btn' + (sel ? ' selected' : '') + '" ' + attrName + '="' + k + '" title="' + m.title + '" aria-label="' + m.title + '">' +
                NSB.ui.icons.svg(m.icon, 15) +
              '</button>'
            );
          }).join('') +
        '</div>' +
      '</div>'
    );
  }

  NSB.ui.screens.preMatch = {
    render: function (container, state) {
      var fixture = NSB.systems.league.getPlayerNextFixture(state);
      if (!fixture) {
        NSB.ui.router.go('hub');
        return;
      }

      var p = state.player;
      var home = NSB.data.getTeamById(fixture.homeId);
      var away = NSB.data.getTeamById(fixture.awayId);
      var div = NSB.data.getDivision(p.divisionId);
      var comp = fixture.competition || 'league';
      var isLeague = comp === 'league';
      var isDomesticCup = comp === 'cup';
      var isEuroClub = isEuroClubComp(comp);
      var isPlayoffs = comp === 'playoffs';
      var isSupercup = comp === 'supercup';
      var isLeagueCup = comp === 'league_cup';
      var isCup = isDomesticCup || isEuroClub || isPlayoffs || isSupercup || isLeagueCup;
      var isIntl = (comp === 'intl') || isFibaComp(comp);

      var fixKey = comp + '-' + fixture.homeId + '-' + fixture.awayId + '-' + state.season.round;
      if (fixKey !== lastFixtureKey) {
        lastFixtureKey = fixKey;
        selectedPosture = p.position === 'PG' ? 'collective' : 'balanced';
      }

      var sched = NSB.systems.calendar ? NSB.systems.calendar.getScheduleInfo(state) : null;
      var stampText = getCompetitionStamp(fixture, state);
      var dateStamp = sched ? sched.dateLabel : ('Época ' + state.season.number);
      var heroModCls = isCup ? ' is-cup' : (isIntl ? ' is-intl' : '');

      var homeMeta = isLeague
        ? (NSB.systems.league.getTeamRank(state, home.id) + '.º · CASA')
        : ('OVR ' + home.rating + ' · CASA');
      var awayMeta = isLeague
        ? (NSB.systems.league.getTeamRank(state, away.id) + '.º · FORA')
        : ('OVR ' + away.rating + ' · FORA');
      var homeForm = isLeague ? getTeamRecentForm(state, home.id, 4) : [];
      var awayForm = isLeague ? getTeamRecentForm(state, away.id, 4) : [];

      var energyPct = Math.round(p.energy);
      var energyCol = energyPct >= 70 ? 'var(--green)' : (energyPct >= 40 ? 'var(--gold)' : 'var(--red)');
      var readyTxt = energyPct >= 70 ? 'PRONTO' : (energyPct >= 40 ? 'MORNO' : 'CANSADO');
      var readyCls = energyPct >= 70 ? 'pill-green' : (energyPct >= 40 ? 'pill-gold' : 'pill-red');

      var inv = (p.inventory && p.inventory.consumables) || {};
      var totalDrinks = (inv['nrg-can'] || 0) + (inv['recovery-massage'] || 0) + (inv['protein-shake'] || 0);
      var activeMods = NSB.core.getActiveModifierSummaries ? NSB.core.getActiveModifierSummaries(state) : [];

      var contextHtml;
      if (isDomesticCup) {
        contextHtml = renderCupMiniBracket(state, fixture);
      } else if (isEuroClub) {
        contextHtml = renderEuroClubContext(state, fixture, comp);
      } else if (isPlayoffs) {
        contextHtml = renderPlayoffsContext(state, fixture);
      } else if (isSupercup) {
        contextHtml = renderSupercupContext(fixture);
      } else if (isLeagueCup) {
        contextHtml = renderLeagueCupContext(fixture);
      } else if (isIntl) {
        contextHtml = renderIntlSpotlight(state);
      } else {
        contextHtml = renderLeagueMiniTable(state, fixture);
      }

      var divBadge;
      if (isEuroOrFibaComp(comp)) divBadge = getCompShortName(comp);
      else if (isPlayoffs) divBadge = 'PLAYOFFS';
      else if (isSupercup) divBadge = 'SUPERTAÇA';
      else if (isLeagueCup) divBadge = 'TAÇA LIGA';
      else if (isDomesticCup) divBadge = 'TAÇA';
      else if (isIntl) divBadge = getIntlIdentity(state).short;
      else divBadge = div.shortName;

      var html =
        '<div class="pm-tunnel' + heroModCls + '">' +

          // 1. Dark Arena Hero (replaces topBar)
          '<header class="pm-tunnel-hero">' +
            '<div class="pm-tunnel-top">' +
              '<button type="button" class="pm-tunnel-back" id="pm-back">← HUB</button>' +
              '<span class="pm-tunnel-stamp">' + escHtml(stampText) + '</span>' +
              '<span class="pm-tunnel-date">' + escHtml(dateStamp) + '</span>' +
            '</div>' +
            '<div class="pm-tunnel-vs-grid">' +
              '<div class="pm-tunnel-team">' +
                NSB.ui.icons.teamCrest(home, 42) +
                '<div class="pm-tunnel-name">' + escHtml(home.name) + '</div>' +
                '<div class="pm-tunnel-meta is-home">' + homeMeta + '</div>' +
                renderFormDots(homeForm) +
              '</div>' +
              '<div class="pm-tunnel-center">' +
                '<div class="pm-tunnel-vs">VS</div>' +
                '<div class="pm-tunnel-div">' + escHtml(divBadge) + '</div>' +
              '</div>' +
              '<div class="pm-tunnel-team">' +
                NSB.ui.icons.teamCrest(away, 42) +
                '<div class="pm-tunnel-name">' + escHtml(away.name) + '</div>' +
                '<div class="pm-tunnel-meta is-away">' + awayMeta + '</div>' +
                renderFormDots(awayForm) +
              '</div>' +
            '</div>' +
          '</header>' +

          // 2. Clean Paper Middle (fits strictly with zero scroll)
          '<div class="pm-tunnel-mid">' +
            renderTapeCard(state, home, away, isLeague, fixture) +
            contextHtml +
            (activeMods.length
              ? '<div class="pm-mods-row">' +
                  activeMods.map(function (m) {
                    return '<span class="pill ' + (m.kind === 'buff' ? 'pill-green' : 'pill-orange') + '" style="font-size:10px;padding:1px 6px;">' + escHtml(m.emoji || '⚡') + ' ' + escHtml(m.label) + ' (' + m.gamesLeft + 'j)</span>';
                  }).join('') +
                '</div>'
              : '') +
          '</div>' +

          // 3. Fixed Dark Bottom Dock (replaces bottomNav)
          '<footer class="pm-tunnel-dock">' +
            '<div class="pm-controls-grid">' +
              renderIconToggleGroup('Ritmo', selectedWorkRate, WR_META, 'data-wr') +
              renderIconToggleGroup('Estilo', selectedPosture, PO_META, 'data-posture') +
            '</div>' +
            '<div class="pm-dock-energy">' +
              '<div class="pm-dock-energy-bar">' +
                '<div class="pm-dock-energy-head">' +
                  '<span>Energia</span>' +
                  '<span class="pill ' + readyCls + '" style="font-size:9.5px;padding:0 5px;border-width:1px;">' + readyTxt + '</span>' +
                '</div>' +
                '<div class="meter-track" data-pm-energy-shop="1" style="height:14px;cursor:pointer;border-color:#000;background:#272B36;" title="Abrir Loja (Energia)">' +
                  '<div class="meter-fill" style="width:' + energyPct + '%;background:' + energyCol + ';"></div>' +
                  '<div class="energy-bar-text" style="font-size:10px;">' + energyPct + '%</div>' +
                '</div>' +
              '</div>' +
              '<button type="button" class="btn btn-green btn-sm pm-nrg-btn" id="pm-drink-nrg" title="' + (totalDrinks > 0 ? ('Beber 1 bebida em stock (x' + totalDrinks + ')') : 'Sem bebidas em stock — compra na Loja') + '"' + (totalDrinks === 0 ? ' disabled' : '') + '>' +
                NSB.ui.icons.svg('nrg', 14) +
                '<span>x' + totalDrinks + '</span>' +
              '</button>' +
            '</div>' +
            '<button id="pm-tipoff-btn" class="btn btn-primary btn-block pm-tipoff-btn">' +
              NSB.ui.icons.svg('play', 16) + '<span>TIP-OFF</span>' +
            '</button>' +
          '</footer>' +

        '</div>';

      container.innerHTML = html;

      container.querySelector('#pm-back').addEventListener('click', function () {
        if (NSB.core.audio) NSB.core.audio.click();
        NSB.ui.router.go('hub');
      });

      container.querySelectorAll('[data-wr]').forEach(function (el) {
        el.addEventListener('click', function () {
          selectedWorkRate = el.getAttribute('data-wr');
          if (NSB.core.audio) NSB.core.audio.click();
          container.querySelectorAll('[data-wr]').forEach(function (b) {
            b.classList.toggle('selected', b.getAttribute('data-wr') === selectedWorkRate);
          });
          var grp = el.closest('.pm-ctrl-group');
          var lbl = grp && grp.querySelector('.pm-ctrl-val');
          if (lbl && WR_META[selectedWorkRate]) lbl.textContent = WR_META[selectedWorkRate].label;
        });
      });

      container.querySelectorAll('[data-posture]').forEach(function (el) {
        el.addEventListener('click', function () {
          selectedPosture = el.getAttribute('data-posture');
          if (NSB.core.audio) NSB.core.audio.click();
          container.querySelectorAll('[data-posture]').forEach(function (b) {
            b.classList.toggle('selected', b.getAttribute('data-posture') === selectedPosture);
          });
          var grp = el.closest('.pm-ctrl-group');
          var lbl = grp && grp.querySelector('.pm-ctrl-val');
          if (lbl && PO_META[selectedPosture]) lbl.textContent = PO_META[selectedPosture].label;
        });
      });

      var energyBar = container.querySelector('[data-pm-energy-shop]');
      if (energyBar) {
        energyBar.addEventListener('click', function () {
          if (NSB.core.audio) NSB.core.audio.click();
          NSB.ui.screens.shop.setSubTab('energy');
          NSB.ui.router.go('shop');
        });
      }

      container.querySelector('#pm-drink-nrg').addEventListener('click', function () {
        var st = NSB.core.store.getState();
        var curInv = (st.player.inventory && st.player.inventory.consumables) || {};
        var count = (curInv['nrg-can'] || 0) + (curInv['recovery-massage'] || 0) + (curInv['protein-shake'] || 0);
        if (count <= 0) {
          NSB.ui.router.toast('Sem bebidas em stock! Compra mais na Loja.', 'danger');
          return;
        }
        if (st.player.energy >= 100) {
          NSB.ui.router.toast('Energia já está no máximo (100%)!');
          return;
        }
        var res;
        NSB.core.store.update(function (draft) {
          res = NSB.systems.career.drinkQuickEnergy(draft);
        });
        if (res) NSB.ui.router.toast(res.msg, res.ok ? 'success' : 'danger');
      });

      container.querySelector('#pm-tipoff-btn').addEventListener('click', function () {
        NSB.ui.screens.match.start(fixture, {
          workRate: selectedWorkRate,
          posture: selectedPosture,
          loadManagement: false
        });
        NSB.ui.router.go('match');
      });
    }
  };
})(window.NSB);
